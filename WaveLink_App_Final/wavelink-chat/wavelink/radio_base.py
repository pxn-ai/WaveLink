"""Radio abstraction shared by the GNU Radio (ANTSDR) backend and the simulator.

The link layer only needs four things from a radio:
    send(code_idx, payload, urgent) -> estimated time the burst leaves the antenna
    now()                           -> clock used for ARQ timers
    rx_busy()                       -> True while a burst for us is being received
    on_frame callback               -> every decoded PHY frame

Time slots (TD-CDMA) work in samples, not seconds:
    tx_count()                      -> index of the next sample the transmitter will produce
    tx_lead()                       -> how far ahead of tx_count() a burst handed over now can start
    send_at(code, payload, mod, k)  -> the burst starts exactly at transmit sample k (None: too late)
    frame.sample_index              -> receive sample index at which a burst was detected
A station hears its own bursts, so (receive index of its own burst) - (transmit sample it was put
at) is a constant D of that radio (TX and RX share one sample clock): the TX -> RX offset that
turns receive-side slot times into transmit samples.  It changes only after a TX underrun or a
lost RX buffer, and the link layer measures it again in every slot.
"""
from __future__ import annotations

import collections
import threading
import time
import numpy as np

from .config import PhyConfig, BROADCAST_CODE, code_index_for
from .modem import Modulator, Demodulator, RxFrame


class TxMixer:
    """Code-division multiplexer for the transmit side.

    One FIFO per spreading code.  Bursts on *different* codes are summed and
    transmitted simultaneously (multi-code CDMA), bursts on the same code are
    serialised.  Urgent bursts (ACKs, high-priority messages) go ahead of the others
    on their code, first-in first-out among themselves (a message's fragments must
    leave in order: the receiver's ACKs are judged against the order they were sent).
    """

    def __init__(self, cfg: PhyConfig, clip: float | None = 1.0):
        self.cfg = cfg
        self.clip = clip                           # DAC full scale; None = no clipping
        self.lock = threading.Lock()
        self.queues: dict[int, collections.deque] = collections.defaultdict(collections.deque)
        self.n_urgent: collections.Counter = collections.Counter()   # urgent bursts at a queue's head
        self.active: dict[int, list] = {}          # code -> [samples, pos]
        self.timed: list[list] = []                # [samples, start sample]: bursts with a start time
        self.late = 0                              # timed bursts dropped: their start had passed
        self.sample_count = 0                      # samples emitted so far
        self.bursts_sent = 0
        self.busy_samples = 0
        self.clipped = 0

    def enqueue(self, code: int, samples: np.ndarray, urgent: bool = False) -> int:
        """Queue a burst; returns the sample index at which it will be finished."""
        with self.lock:
            q = self.queues[code]
            if urgent:
                k = self.n_urgent[code]
                q.insert(k, samples)
                self.n_urgent[code] = k + 1
                ahead = [q[i] for i in range(k + 1)]
            else:
                q.append(samples)
                ahead = list(q)
            rem = 0
            if code in self.active:
                s, pos = self.active[code]
                rem = s.size - pos
            return self.sample_count + rem + sum(a.size for a in ahead)

    def enqueue_at(self, start: int, samples: np.ndarray, latest: int | None = None) -> int | None:
        """Queue a burst to start exactly at sample index `start` (time slots).
        If `start` has passed it starts at once, provided that is no later than `latest`.
        Returns the sample index at which it ends, or None (dropped)."""
        with self.lock:
            if start < self.sample_count:
                if latest is None or self.sample_count > latest:
                    self.late += 1
                    return None
                start = self.sample_count
            self.timed.append([samples, int(start)])
            return int(start) + samples.size

    def timed_backlog(self) -> int:
        """Samples of timed bursts not yet (completely) produced."""
        with self.lock:
            return sum(max(0, st + x.size - self.sample_count) for x, st in self.timed)

    def backlog(self, code: int) -> int:
        with self.lock:
            n = sum(b.size for b in self.queues.get(code, ()))
            if code in self.active:
                s, pos = self.active[code]
                n += s.size - pos
            return n

    def pending(self) -> bool:
        with self.lock:
            return bool(self.active) or any(self.queues.values()) or bool(self.timed)

    def active_codes(self) -> list[int]:
        with self.lock:
            return list(self.active.keys())

    def idle(self) -> bool:
        """Nothing queued, playing or scheduled (the fast path may emit plain zeros)."""
        return not self.active and not any(self.queues.values()) and not self.timed

    def _pop(self, code: int) -> np.ndarray:
        if self.n_urgent[code]:
            self.n_urgent[code] -= 1
        return self.queues[code].popleft()

    def _mix_timed(self, out: np.ndarray, n: int) -> bool:
        """Add the parts of timed bursts that fall into the next n samples."""
        if not self.timed:
            return False
        lo, hi = self.sample_count, self.sample_count + n
        keep, on = [], False
        for item in self.timed:
            x, st = item
            if st >= hi:
                keep.append(item)
                continue
            a, b = max(st, lo), min(st + x.size, hi)
            if b > a:
                out[a - lo:b - lo] += x[a - st:b - st]
                on = True
            if lo <= st < hi:
                self.bursts_sent += 1
            if st + x.size > hi:
                keep.append(item)
        self.timed = keep
        return on

    def read(self, n: int) -> tuple[np.ndarray, bool]:
        """Produce n output samples.  Returns (samples, any_signal)."""
        out = np.zeros(n, dtype=np.complex64)
        with self.lock:
            # start new bursts on idle codes
            for code, q in self.queues.items():
                if code not in self.active and q:
                    self.active[code] = [self._pop(code), 0]
                    self.bursts_sent += 1
            timed_on = self._mix_timed(out, n)
            if not self.active:
                if timed_on:
                    self._clip(out)
                    self.busy_samples += n
                self.sample_count += n
                return out, timed_on
            nstreams = 0
            for code in list(self.active):
                written = 0
                while written < n:
                    if code not in self.active:
                        q = self.queues.get(code)
                        if q:
                            self.active[code] = [self._pop(code), 0]
                            self.bursts_sent += 1
                        else:
                            break
                    s, pos = self.active[code]
                    k = min(n - written, s.size - pos)
                    out[written:written + k] += s[pos:pos + k]
                    written += k
                    pos += k
                    if pos >= s.size:
                        del self.active[code]
                    else:
                        self.active[code][1] = pos
                nstreams += 1
            # Fixed scaling: rescaling by the number of active streams would change a
            # burst's amplitude mid-frame (fatal for 16-QAM).  The per-stream level
            # (PhyConfig.amplitude; in a TD-CDMA slot 1/sqrt(codes in the slot), set by the link
            # layer) leaves headroom for overlapping streams; the rare peaks beyond DAC full
            # scale are clipped and counted.
            self._clip(out)
            self.sample_count += n
            self.busy_samples += n
            return out, True

    def _clip(self, out: np.ndarray):
        if self.clip is None:
            return
        mag = np.abs(out)
        over = mag > self.clip
        if over.any():
            out[over] *= self.clip / mag[over]
            self.clipped += int(over.sum())


class RadioBase:
    """Common bookkeeping: modulator, demodulator, mixer, stats, spectrum."""

    name = "radio"

    def __init__(self, cfg: PhyConfig, node_addr: int):
        self.cfg = cfg
        self.addr = node_addr
        self.mod = Modulator(cfg)
        self.mixer = TxMixer(cfg)
        self.on_frame = lambda f: None
        self.on_reject = lambda reason, code: None
        self._rx_base = [code_index_for(node_addr), BROADCAST_CODE]
        self.demod = Demodulator(cfg, [code_index_for(node_addr), BROADCAST_CODE],
                                 on_frame=self._frame, on_reject=self._reject)
        self._spec_lock = threading.Lock()
        self._spec_snap = np.zeros(0, dtype=np.complex64)
        self._spec_t = 0.0
        self.last_frame: RxFrame | None = None
        self.counters = collections.Counter()

    # ---------------------------------------------------------------- link-layer API
    def now(self) -> float:
        return time.monotonic()

    timed_tx = True                       # send(at=...) starts a burst on an exact sample
    supports_tx_gain = True               # send(gain_db=...) scales the burst (power control)

    def send(self, code_idx: int, payload: bytes, urgent: bool = False, mod: str = "qpsk-1/2",
             at: float | None = None, latest: float | None = None, gain_db: float = 0.0) -> float | None:
        """mod: modulation and coding, e.g. 'qpsk-1/2', '16qam-3/4', '16qam' (uncoded).
        at: start the burst at this radio-clock time (None = as soon as the code is free);
        if that has passed, start at once unless it is later than 'latest'.
        gain_db: this burst's power relative to full power (<= 0, transmit power control).
        Returns when the burst should have left the antenna (None: too late, dropped)."""
        burst = self.mod.modulate(payload, code_idx, mod)
        if gain_db:
            burst = (burst * np.float32(10 ** (min(0.0, gain_db) / 20))).astype(np.complex64)
        if at is not None:
            done = self.mixer.enqueue_at(self.sample_at(at), burst,
                                         None if latest is None else self.sample_at(latest))
            if done is None:
                self.counters["tx_late"] += 1
                return None
        else:
            done = self.mixer.enqueue(code_idx, burst, urgent)
        self.counters["tx_bursts"] += 1
        self.counters["tx_bytes"] += len(payload)
        return self._sample_to_time(done)

    def sample_at(self, t: float) -> int:
        """Transmit-stream sample index that goes out at radio-clock time t."""
        return self.mixer.sample_count + int(round((t - self.now()) * self.cfg.samp_rate))

    # ---------------------------------------------------------------- sample-exact timing (TD-CDMA)
    @property
    def fs(self) -> float:
        return self.cfg.samp_rate

    def tx_count(self) -> int:
        """Index of the next sample the transmitter produces."""
        return self.mixer.sample_count

    def tx_lead(self) -> int:
        """A burst handed over now can start no earlier than tx_count() + tx_lead() samples (the
        numpy PHY puts it straight into its mixer; a little slack for the thread that reads it)."""
        return int(0.004 * self.cfg.samp_rate)

    def rx_count(self) -> int:
        """Receive samples processed so far (the receive sample index 'now')."""
        d = self.demod
        return d.buf_start + d.buf.size

    def burst_len(self, n_bytes: int, mod: str = "qpsk-1/2") -> int:
        """Samples one burst of n_bytes occupies (filter tails included)."""
        return int(round(self.airtime(n_bytes, mod) * self.cfg.samp_rate)) + self.mod.h.size - 1

    def send_at(self, code_idx: int, payload: bytes, mod: str, start: int, gain_db: float = 0.0) -> int | None:
        """Put one burst on the air starting exactly at transmit sample `start`.  Returns the sample
        after its end, or None if `start` has already passed (the burst is dropped: a late burst
        would land in another station's time slot)."""
        burst = self.mod.modulate(payload, code_idx, mod)
        if gain_db:
            burst = (burst * np.float32(10 ** (min(0.0, gain_db) / 20))).astype(np.complex64)
        end = self.mixer.enqueue_at(int(start), burst)
        if end is None:
            self.counters["tx_late"] += 1
            return None
        self.counters["tx_bursts"] += 1
        self.counters["tx_bytes"] += len(payload)
        return end

    def late_bursts(self) -> int:
        return self.mixer.late

    def blank_rx(self, start: int, end: int):
        """No burst can start in [start, end) (receive samples): don't search there (own time slot)."""
        self.demod.blank(start, end)

    tx_quantum = 1                        # bursts start on any sample

    def set_detect_filter(self, fn):
        """fn(code, receive index) -> True: the link layer knows this burst already (don't decode it)."""
        self.demod.detect_filter = fn

    def set_extra_rx_codes(self, codes):
        """Search these codes too, besides ours and the broadcast code (game mode: GAME_CODE)."""
        self.demod.set_codes(self._rx_base + [int(c) for c in codes if int(c) not in self._rx_base])

    def set_search_windows(self, windows, until: int = 0):
        """Slot-aware search (see Demodulator.set_windows); None: search everywhere."""
        self.demod.set_windows(windows, until)

    def timing_faults(self) -> int:
        """TX underruns so far: each may have moved the TX -> RX offset.  (RX chunks dropped because the PC
        is behind are skipped with the sample count kept right: the offset stays, see GrcPhyRadio.)"""
        return self.counters.get("tx_underruns", 0)

    def rx_busy(self) -> bool:
        return self.demod.busy()

    def tx_busy(self) -> bool:
        return self.mixer.pending()

    def airtime(self, n_bytes: int, mod: str = "qpsk-1/2") -> float:
        return self.mod.burst_duration(n_bytes, mod)

    def tx_backlog(self, code_idx: int) -> float:
        """Seconds of signal still waiting to be transmitted on this code."""
        return self.mixer.backlog(code_idx) / self.cfg.samp_rate

    # ---------------------------------------------------------------- hooks for backends
    def _sample_to_time(self, sample_idx: int) -> float:
        return self.now() + (sample_idx - self.mixer.sample_count) / self.cfg.samp_rate

    def _frame(self, f: RxFrame):
        self.counters["rx_frames"] += 1
        self.on_frame(f)

    def _reject(self, reason: str, code: int):
        self.counters["rx_" + reason] += 1
        self.on_reject(reason, code)

    def _rx_samples(self, x: np.ndarray):
        """Backends call this with every received chunk."""
        t = time.monotonic()
        if t - self._spec_t > 0.25 and x.size >= 4096:
            with self._spec_lock:
                self._spec_snap = x[-4096:].copy()
                self._spec_t = t
        self.demod.process(x)

    # ---------------------------------------------------------------- dashboard data
    def spectrum(self, nfft: int = 256) -> dict:
        with self._spec_lock:
            x = self._spec_snap
        if x.size < nfft:
            return dict(freqs=[], psd=[])
        segs = x[: (x.size // nfft) * nfft].reshape(-1, nfft)
        w = np.hanning(nfft).astype(np.float32)
        P = np.mean(np.abs(np.fft.fft(segs * w, axis=1)) ** 2, axis=0) / np.sum(w ** 2)
        P = np.fft.fftshift(10 * np.log10(P + 1e-12))
        f = np.fft.fftshift(np.fft.fftfreq(nfft, 1 / self.cfg.samp_rate))
        return dict(freqs=(f / 1e3).round(1).tolist(), psd=P.round(1).tolist())

    def status(self) -> dict:
        d = dict(self.demod.stats)
        d.update(self.counters)
        d["tx_active_codes"] = self.mixer.active_codes()
        d["tx_late"] = self.mixer.late
        d["tx_clipped"] = self.mixer.clipped
        lf = self.last_frame
        if lf is not None:
            d.update(last_snr_db=round(lf.snr_db, 1), last_chip_snr_db=round(lf.chip_snr_db, 1),
                     last_mod=lf.mcs, last_esn0_db=round(getattr(lf, "esn0_db", lf.snr_db), 1),
                     last_cfo_hz=round(lf.cfo_hz), last_metric=round(lf.metric, 2),
                     constellation=[[round(float(c.real), 2), round(float(c.imag), 2)]
                                    for c in lf.constellation[-160:]])
        return d

    # ---------------------------------------------------------------- lifecycle
    def start(self):
        raise NotImplementedError

    def stop(self):
        pass


class StreamingRadio(RadioBase):
    """A radio fed by an external sample pump (a GNU Radio flowgraph).

    The flowgraph's TX block calls tx_read(n) and its RX block calls rx_push(x);
    demodulation runs in a worker thread so the GNU Radio scheduler never waits
    for Python DSP.  Used by both the command-line flowgraph (radio_gr.GrRadio)
    (the built-in Python PHY driven from GNU Radio, --phy numpy).
    """

    def __init__(self, cfg: PhyConfig, addr: int, rx_chunk: int = 32768, tx_buffer: int = 65536):
        super().__init__(cfg, addr)
        # TX driver buffer.  Must cover the longest time Python may be busy
        # elsewhere (decoding a frame, GC, the web server ...); if it runs dry
        # mid-burst the frame goes out with a hole -> CRC-32 failure.  65536 samples (16 ms at
        # 4 MS/s): no underruns in the measurements, half the latency of 131072.
        self.tx_buffer = tx_buffer
        self.tx_latency = 2 * tx_buffer / cfg.samp_rate + 0.01
        self._rxq: collections.deque = collections.deque()
        self.rx_queue_max = max(50, int(2.0 * cfg.samp_rate / rx_chunk))      # ~2 s of backlog
        self._tx_t0 = None
        self._tx_made = 0
        self._tx_last_active = 0.0
        self._worker_running = False

    # MAC timers: wall clock + the TX pipeline latency for "burst on air" estimates
    def _sample_to_time(self, sample_idx: int) -> float:
        return super()._sample_to_time(sample_idx) + self.tx_latency

    def tx_lead(self) -> int:
        """GNU Radio asks the source block for up to a whole buffer at a time: a burst must be in the
        mixer before the call that produces its first sample."""
        return int(self.tx_buffer + 0.012 * self.cfg.samp_rate)

    # ---------------------------------------------------------------- called by GR blocks
    def tx_read(self, n: int) -> np.ndarray:
        x, on = self.mixer.read(n)
        now = time.monotonic()
        if on:
            self._tx_last_active = now
        # Underrun watch: the DAC consumes fs samples/s.  If we have produced fewer
        # samples than wall-clock time requires, the device ran dry and sent silence.
        if self._tx_t0 is None:
            self._tx_t0 = now
        self._tx_made += n
        behind = (now - self._tx_t0) * self.cfg.samp_rate - self._tx_made
        if behind > 0.25 * self.tx_buffer:
            self.counters["tx_underruns"] += 1
            self._tx_t0 = now - self._tx_made / self.cfg.samp_rate
        return x

    def rx_push(self, x: np.ndarray):
        if len(self._rxq) < self.rx_queue_max:
            self._rxq.append(np.array(x, dtype=np.complex64, copy=True))
        else:
            # can't keep up: drop the samples but tell the demodulator how many, so
            # it doesn't splice two pieces of signal into one corrupted frame
            self.counters["rx_overflow_chunks"] += 1
            self._rxq.append(len(x))

    # ---------------------------------------------------------------- worker
    def start_worker(self):
        if self._worker_running:
            return
        self._worker_running = True
        threading.Thread(target=self._rx_worker, name=f"rx{self.addr}", daemon=True).start()

    def stop_worker(self):
        self._worker_running = False

    def _rx_worker(self):
        q = self._rxq
        while self._worker_running:
            if not q:
                time.sleep(0.002)
                continue
            x = q.popleft()
            if isinstance(x, int):          # samples dropped at the sink -> discontinuity
                self.demod.skip(x)
                continue
            self._rx_samples(x)
