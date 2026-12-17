"""GNU Radio Companion physical layer (the .grc flowgraph *is* the PHY).

How it fits together (Option 5: the app runs the flowgraph)::

    grc/cdma_phy.grc  --grcc-->  build/grc/cdma_phy.py  --import-->  top_block
                                                                        |
    app (MAC, web UI)  <--- registry of interface blocks (by node id) ----+
         | submit(frame, code, mcs)                   ^ frames (bytes + metadata)
         v                                            |
    [MAC -> PHY] -> CRC32 -> LDPC Encoder -> Framer -> code lanes -> Combiner -> RRC -> Pluto sink
    [PHY -> MAC] <- CRC32 check <- LDPC Decoder <- Constellation Soft Decoder (x3) <- Despreader
                                                                        <- RRC <- Pluto source

The seven Embedded Python blocks in the .grc are thin wrappers around the classes
here (LdpcEncoderCore, FramerCore, CombinerCore, DespreaderCore, LdpcDecoderCore)
and register themselves in REGISTRY[node_id] so the app can find them after it has
built the flowgraph.  Everything else in the flowgraph is stock GNU Radio blocks.
"""
from __future__ import annotations

import collections
import contextlib
import heapq
import importlib.util
import os
import shutil
import subprocess
import sys
import threading
import time
import zlib
from dataclasses import dataclass, field

import numpy as np

from .config import PhyConfig, GAME_CODE, receive_codes_for
from . import ldpc
from .modem import (Modulator, Demodulator, BITS_PER_SYM, SYMBOL_TABLE, frame_symbols, split_mcs)
from .codes import spreading_codes
from .radio_base import TxMixer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GRC_DIR = os.path.join(ROOT, "grc")
BUILD_DIR = os.path.join(ROOT, "build", "grc")
PHY_CRC_LEN = 4                         # stock CRC32 blocks in the flowgraph

# node_id -> {"mac_tx": blk, "mac_rx": blk, "framer": core, "combiner": core, "despreader": core}
REGISTRY: dict[int, dict] = collections.defaultdict(dict)


def register(node_id: int, role: str, obj):
    REGISTRY[int(node_id)][role] = obj


def phy_config(samp_rate: float, sps: int, gold_degree: int = 5, preamble_bits: int = 48,
               max_payload: int = 1024, center_freq: float = 2.5e9, codes: str = "gold") -> PhyConfig:
    """The PhyConfig matching the flowgraph's variables (codes: its code_family parameter; a
    flowgraph without one is from before the Walsh codes, so Gold)."""
    return PhyConfig(samp_rate=float(samp_rate), sps=int(sps), gold_degree=int(gold_degree),
                     preamble_bits=int(preamble_bits), max_phy_payload=int(max_payload),
                     center_freq=float(center_freq), rf_bandwidth=float(samp_rate), profile="grc",
                     codes=str(codes))


# ============================================================================ block cores
class LdpcEncoderCore:
    """MAC frame + CRC-32 -> the bits that go on air: the LDPC codeword (5G NR base graph 1,
    rate-matched to the requested code rate, interleaved for the modulation), or the plain
    bits of an uncoded frame."""

    def __init__(self, cfg: PhyConfig):
        self.mod = Modulator(cfg)
        self.frames = 0

    def encode(self, frame: bytes, mcs: str):
        mod, rate = split_mcs(mcs)
        if mod == "bpsk":
            mod = "bpskc"             # the GNU Radio PHY sends BPSK coherently (stock soft decoder)
        bits = self.mod.payload_bits(frame, mod, rate)
        self.frames += 1
        return bits.astype(np.uint8), mod, rate


class LdpcDecoderCore:
    """Soft bits from a stock Constellation Soft Decoder -> frame bytes (+ CRC-32 for the
    stock check block).  GNU Radio's soft bits are log P(1)/P(0); the decoder here uses the
    opposite sign.  Layered normalised min-sum, early stop (wavelink.ldpc)."""

    def __init__(self, max_iter: int = 20):
        self.max_iter = int(max_iter)
        self.stats = collections.Counter()
        self.busy_s = 0.0

    def decode(self, soft: np.ndarray, length: int, mod: str, rate: int):
        """Never raises (it runs in the LDPC Decoder block's message handler: an exception there would
        end that block's thread in GNU Radio).  On an error the frame comes out as zeros, which the
        CRC-32 check drops like any frame the code could not correct."""
        try:
            return self._decode(soft, length, mod, rate)
        except Exception as e:
            self.stats["fec_errors"] += 1
            if self.stats["fec_errors"] <= 5:
                print("LDPC decoder error:", repr(e), file=sys.stderr)
            return bytes(max(0, int(length))), False, 0

    def _decode(self, soft: np.ndarray, length: int, mod: str, rate: int):
        bps = BITS_PER_SYM[mod]
        t = time.perf_counter()
        if rate:
            data, ok, it = ldpc.decode_frame(-np.asarray(soft, dtype=np.float32), length, rate, bps,
                                             max_iter=self.max_iter)
        else:
            bits = (np.asarray(soft[:8 * length]) > 0).astype(np.uint8)
            data, ok, it = np.packbits(bits).tobytes(), True, 0
        self.busy_s += time.perf_counter() - t
        self.stats["fec_frames" if rate else "uncoded_frames"] += 1
        if rate:
            self.stats["fec_iters"] += it
            if not ok:
                self.stats["fec_fail"] += 1
        return data, ok, it


class FramerCore:
    """Payload bits -> symbol indices: preamble | Golay-coded header | payload
    (BPSK/QPSK/16-QAM/64-QAM).

    The stock Chunks-to-Symbols block maps the indices through the combined
    constellation table [BPSK | QPSK | 16-QAM | 64-QAM] (see modem.SYMBOL_TABLE)."""

    def __init__(self, cfg: PhyConfig):
        self.mod = Modulator(cfg)

    PAD = 16       # burst length is padded to a multiple of 16 symbols (see below)

    def indices(self, bits: np.ndarray, length: int, code: int, mod: str, rate: int) -> np.ndarray:
        idx = self.mod.burst_indices(bits, length, code, mod, rate)
        # Pad with idle symbols so every burst is a multiple of 16 symbols (= 16 x sf
        # chips).  Stock blocks such as Multiply process in multiples of their SIMD
        # alignment and would otherwise hold the last few chips of a burst back until
        # the next burst arrives.  The receiver stops at the length in the header.
        extra = (-idx.size) % self.PAD
        if extra:
            idx = np.concatenate([idx, np.zeros(extra, dtype=np.uint8)])
        return idx


class LateTx:
    """Bursts built at the last moment (a racing car's state, tdma.LateDgram): the link layer keeps room in
    its slot, and this thread asks for the bytes just before the Burst Combiner gets to the burst's start
    chip, encodes them in numpy exactly as the flowgraph does (CRC-32, LDPC Encoder, Framer, Chunks to
    Symbols, Repeat x code: see tests/radio/test_grc_cores.py) and puts the chips straight into the combiner.
    The burst skips the flowgraph's encoder chain and the TX lead that covers its transit: its state is
    that much younger when it goes on air.

    When: as soon as the combiner is within one of its output chunks (it makes 8192 chips at a time) plus
    `margin` of the start chip.  The margin follows what the last 5 s needed (this thread waking late,
    building and encoding while the combiner moved on) plus SAFETY, never below FLOOR, and shrinks by DOWN
    a second; a burst that missed its chip anyway is not sent (its events go out with the next one) and
    adds BUMP.

    With the native radio engine (--native-io) the burst skips the rest of the flowgraph too: its chips go
    through the flowgraph's RRC interpolator and TX scale here, in numpy (the same filter, sample for
    sample), and straight into the engine's next device buffer, so it is built about one device buffer
    plus `margin` before it goes on air."""
    START, FLOOR, CEIL, SAFETY, BUMP, DOWN, WINDOW = 0.02, 0.006, 0.06, 0.004, 0.01, 0.001, 5.0

    def __init__(self, radio):
        self.radio = radio
        self.cv = threading.Condition()
        self.jobs: list = []                   # heap: (start chip, seq, code, mod, gain_db, build)
        self._seq = 0
        self.margin = self.START
        self._need = collections.deque()       # (when, margin this burst needed)
        self._down_t = time.monotonic()
        self.counters = collections.Counter()
        self.ahead = collections.deque(maxlen=256)   # ms between the push and the burst's start chip
        self.build_ms = collections.deque(maxlen=256)
        self._thread = None
        self._stop = False
        self._enc = None
        self._shape = None                     # (flowgraph, RRC taps, TX scale, sps) for the native engine
        self.last_error = None

    def add(self, chip: int, code: int, mod: str, gain_db: float, build):
        with self.cv:
            heapq.heappush(self.jobs, (int(chip), self._seq, int(code), mod, float(gain_db), build))
            self._seq += 1
            if self._thread is None or not self._thread.is_alive():
                self._stop = False
                self._thread = threading.Thread(target=self._run, name=f"late-tx{self.radio.addr}", daemon=True)
                self._thread.start()
            self.cv.notify()

    def clear(self):
        """A new flowgraph: the queued bursts' chips belong to the old one."""
        with self.cv:
            self.counters["dropped"] += len(self.jobs)
            self.jobs = []

    def stop(self):
        with self.cv:
            self._stop = True
            self.jobs = []
            self.cv.notify()

    def encode(self, body: bytes, code: int, mod: str) -> np.ndarray:
        """A MAC frame -> the chips the flowgraph's code lane would make of it."""
        if self._enc is None:
            cfg = self.radio.cfg
            self._enc = (LdpcEncoderCore(cfg), FramerCore(cfg), spreading_codes(cfg))
        enc, framer, codes = self._enc
        frame = body + zlib.crc32(body).to_bytes(4, "little")      # (the flowgraph's CRC32 block)
        bits, m, rate = enc.encode(frame, mod)
        idx = framer.indices(bits, len(frame), code, m, rate)
        return (SYMBOL_TABLE[idx][:, None] * codes[code][None, :]).ravel().astype(np.complex64)

    def shaping(self, gain_db: float = 0.0) -> tuple:
        """(RRC taps, sps, gain): how the flowgraph's transmit chain turns a burst's chips into samples - its
        gain on the burst (combiner), RRC interpolator (Interpolating FIR Filter, sps, rrc_taps: the zero-
        stuffed chips convolved with the taps, sample for sample the block's output) and TX scale (Multiply
        Const).  Read from the running flowgraph's variables."""
        fg = self.radio.fg
        if self._shape is None or self._shape[0] is not fg:
            tb = getattr(fg, "tb", None)
            taps, scale = getattr(tb, "rrc_taps", None), getattr(tb, "tx_scale", None)
            if taps is None or scale is None:
                raise RuntimeError("the flowgraph has no rrc_taps / tx_scale variables to shape bursts with")
            self._shape = (fg, np.asarray(taps, np.float32), float(scale), int(self.radio.cfg.sps))
        _, taps, scale, sps = self._shape
        return taps, sps, scale * 10 ** (min(0.0, float(gain_db)) / 20)

    def shape(self, chips: np.ndarray, gain_db: float = 0.0) -> np.ndarray:
        """Chips -> the transmit samples the flowgraph would make of them (numpy; the engine does the same
        in C++, see wl_tx_late_chips)."""
        taps, sps, g = self.shaping(gain_db)
        u = np.zeros(len(chips) * sps, np.complex64)
        u[::sps] = chips
        return np.convolve(u, taps * np.float32(g)).astype(np.complex64, copy=False)

    def _run(self):
        while True:
            with self.cv:
                if self._stop:
                    return
                if not self.jobs:
                    self.cv.wait(0.1)
                    continue
                chip = self.jobs[0][0]
            try:
                core = self.radio.reg["combiner"]
                eng = self.radio.native
            except Exception:
                time.sleep(0.01)
                continue
            if eng is not None:                # native engine: samples, up to its next device buffer
                rate = self.radio.cfg.samp_rate
                ahead = chip * self.radio.cfg.sps - eng.tx_position()
                thr = eng.tx_n + self.margin * rate
            else:                              # combiner: chips, up to its next output chunk
                rate = core.chip_rate
                ahead = chip - core.mixer.sample_count
                thr = core.max_read + self.margin * rate
            if ahead > thr:
                with self.cv:                  # (a new, earlier burst wakes us)
                    self.cv.wait(min(0.02, max(0.0005, (ahead - thr) / rate)))
                continue
            with self.cv:
                if not self.jobs or self.jobs[0][0] != chip:
                    continue
                job = heapq.heappop(self.jobs)
            try:
                if eng is not None:
                    self._send_native(eng, job, thr)
                else:
                    self._send(core, job, thr)
            except Exception as e:             # (never let the thread die)
                self.counters["errors"] += 1
                self.last_error = repr(e)

    def _send(self, core, job, thr: float):
        chip, _, code, mod, gain_db, build = job
        rate = core.chip_rate
        m = core.mixer
        if chip <= m.sample_count:
            self.counters["late"] += 1
            self.margin = min(self.CEIL, self.margin + self.BUMP)
            return
        t0 = time.perf_counter()
        r = build(m.sample_count * self.radio.cfg.sps + self.radio._b.tx_off)
        if r is None:
            self.counters["empty"] += 1
            return
        body, on_sent = r
        chips = self.encode(body, code, mod)
        left = chip - m.sample_count
        ok = core.push_late(code, chips, gain_db, chip)
        self.build_ms.append(round((time.perf_counter() - t0) * 1e3, 2))
        if not ok:
            self.counters["late"] += 1
            self.margin = min(self.CEIL, self.margin + self.BUMP)
            return
        self._made_it(left, rate, thr, core.max_read, on_sent)

    def _send_native(self, eng, job, thr: float):
        """The burst as samples, straight into the native engine (see the class docstring)."""
        chip, _, code, mod, gain_db, build = job
        cfg = self.radio.cfg
        rate, at = cfg.samp_rate, chip * cfg.sps
        if at < eng.tx_position():
            self.counters["late"] += 1
            self.margin = min(self.CEIL, self.margin + self.BUMP)
            return
        t0 = time.perf_counter()
        r = build(self.radio.tx_count())
        if r is None:
            self.counters["empty"] += 1
            return
        body, on_sent = r
        chips = self.encode(body, code, mod)
        taps, sps, g = self.shaping(gain_db)
        left = at - eng.tx_position()
        ok = eng.tx_late_chips(at, chips, taps, sps, g)      # (shaped in C++, without the GIL)
        self.build_ms.append(round((time.perf_counter() - t0) * 1e3, 2))
        if not ok:
            self.counters["late"] += 1
            self.margin = min(self.CEIL, self.margin + self.BUMP)
            return
        self.counters["native"] += 1
        self._made_it(left, rate, thr, eng.tx_n, on_sent)

    def _made_it(self, left: float, rate: float, thr: float, chunk: float, on_sent):
        """A burst made it, `left` units (chips or samples, `rate` a second) before the point of no return."""
        now = time.monotonic()
        self.counters["sent"] += 1
        self.ahead.append(round(left / rate * 1e3, 1))
        if on_sent is not None:
            on_sent()
        # the margin this burst needed: what was used of the threshold, less the chunk it allows for
        need = (thr - left - chunk) / rate + self.SAFETY
        q = self._need
        q.append((now, need))
        while q and now - q[0][0] > self.WINDOW:
            q.popleft()
        want = min(self.CEIL, max(self.FLOOR, max(n for _, n in q)))
        if want > self.margin:
            self.margin = want
        else:
            self.margin = max(want, self.margin - self.DOWN * (now - self._down_t))
        self._down_t = now

    def status(self) -> dict:
        a = sorted(self.ahead)
        b = sorted(self.build_ms)
        out = dict(self.counters)
        out.update(margin_ms=round(self.margin * 1e3, 1), queued=len(self.jobs))
        if a:
            out.update(ahead_min_ms=a[0], ahead_med_ms=a[len(a) // 2])
        if b:
            out.update(build_med_ms=b[len(b) // 2], build_max_ms=b[-1])
        if self.last_error:
            out["last_error"] = self.last_error
        return out


class TxLead:
    """TD-CDMA transmit lead: how far ahead of the Burst Combiner's output a slot is handed to the flowgraph.

    A timed burst must reach the combiner before its start chip.  Its way there (handed over -> reached the
    combiner: the message-driven LDPC Encoder and Framer, then a code lane; README: 62 ms idle, 70-102 ms
    loaded) is measured for every burst, and the lead follows the slowest of the last 5 s: as soon as one
    comes within 15 ms of the lead, the lead jumps to that transit + `spare` at once; while the lead is more
    than `spare` above the slowest, it shrinks 5 ms a second down to the slowest + `spare`, never below
    `floor`.  The car updates of the
    game go out in these slots: every millisecond of lead is a millisecond of their age.  30 ms spare over a
    40 ms floor (--tx-lead-spare, --tx-lead-min): the default since 8 Dec 2026, when it made car updates ~75 ms
    younger on the ANTSDRs with no late burst; before, 80 ms over 120 ms (--tx-lead-min 120 --tx-lead-spare 80).
    Without transit measurements (none yet, or a flowgraph that can't) the combiner's smallest recent slack
    and its late bursts steer it as before: 30 ms more after a late burst or under 15 ms of slack, 5 ms less
    a second while the slack is above `spare`."""
    START, CEIL, TIGHT, UP, DOWN, WINDOW = 0.15, 0.45, 0.015, 0.03, 0.005, 5.0
    FLOOR, SPARE = 0.04, 0.03                      # the defaults (until 8 Dec 2026: 0.12, 0.08)
    LOW_FLOOR, LOW_SPARE = 0.04, 0.03              # --low-latency (now the same as the defaults)
    SMALL = 128                                    # bytes: a burst up to this long is a small one (a car update)

    def __init__(self, floor: float = FLOOR, spare: float = SPARE):
        self.s = self.START
        self.floor, self.spare = self.FLOOR, self.SPARE
        self.seen = collections.deque(maxlen=4096)  # (when, transit s, small burst?)
        self.jumps = 0
        self._late_seen = self._jumps_seen = 0
        self.set(floor, spare)

    def set(self, floor: float | None = None, spare: float | None = None):
        if floor is not None:
            self.floor = min(self.CEIL, max(0.0, float(floor)))
        if spare is not None:
            self.spare = max(self.TIGHT + 0.005, float(spare))
        self.s = max(self.s, self.floor)

    def new_flowgraph(self):
        """A flowgraph started again: its combiner counts late bursts from 0."""
        self._late_seen = 0

    def transit(self, t: float, now: float, small: bool = False):
        """One burst's way from being handed over to reaching the combiner (s)."""
        self.seen.append((now, float(t), bool(small)))
        if t > self.s - self.TIGHT:
            self.s = min(self.CEIL, max(self.floor, t + self.spare))
            self.jumps += 1

    def slowest(self, now: float, small: bool | None = None) -> float | None:
        """The slowest transit of the last WINDOW seconds (small=True / False: of small / bigger bursts only)."""
        while self.seen and now - self.seen[0][0] > self.WINDOW:
            self.seen.popleft()
        xs = [t for _, t, sm in self.seen if small is None or sm == small]
        return max(xs) if xs else None

    def tick(self, now: float, late: int, margin: float | None = None) -> float:
        """Once a second.  late: the combiner's late bursts so far; margin: its smallest recent slack (s)."""
        need = self.slowest(now)
        if need is None:
            if late > self._late_seen or (margin is not None and margin < self.TIGHT):
                self.s = min(self.CEIL, self.s + self.UP)
            elif margin is not None and margin > self.spare and self.s > self.floor:
                self.s = max(self.floor, self.s - self.DOWN)
        elif late > self._late_seen and self.jumps == self._jumps_seen:
            self.s = min(self.CEIL, self.s + self.UP)     # late bursts that no measured transit explains
        elif self.s - need > self.spare and self.s > self.floor:
            self.s = max(self.floor, need + self.spare, self.s - self.DOWN)
        self._late_seen, self._jumps_seen = late, self.jumps
        return self.s


class CombinerCore:
    """Bursts of chips from the code lanes -> one continuous chip stream.

    One FIFO per spreading code: bursts on different codes are summed (multi-code
    CDMA from one transmitter), bursts on the same code follow each other, and
    zeros are sent when idle so the radio always has samples."""

    def __init__(self, chip_rate: float, tx_buffer_samples: int, samp_rate: float):
        # chips of unit amplitude; lanes are summed without clipping (the RRC
        # filter and the TX gain block after the combiner set the level)
        self.mixer = TxMixer(PhyConfig(), clip=None)
        self.clock = time.monotonic                   # (fake ANTSDRs: the air's sample clock)
        self.chip_rate = chip_rate
        self.slack_chips = 0.25 * tx_buffer_samples * chip_rate / samp_rate
        self._t0 = None
        self.made = 0
        self.underruns = 0
        self.bursts = 0
        self.timed = 0
        self.slack = collections.deque(maxlen=64)     # chips between arrival and start of timed bursts
        self.arrivals = collections.deque(maxlen=1024)  # (start chip, code, chips made then): see TxLead
        self.min_slack_s = None
        self.max_read = 0                              # most chips made in one go (the block's output chunks)

    def push(self, code: int, chips: np.ndarray, gain_db: float = 0.0, at: int | None = None):
        """gain_db: the burst's power relative to full power (transmit power control; from the
        'pwr' tag the MAC -> PHY block's metadata becomes at 'PDU to Tagged Stream').
        at: start the burst exactly at this chip of the output stream (TD-CDMA slots); if that chip
        has been produced already, the burst is dropped (mixer.late counts it)."""
        x = np.asarray(chips, dtype=np.complex64)
        if gain_db:
            x = x * np.float32(10 ** (min(0.0, float(gain_db)) / 20))
        if at is None:
            self.mixer.enqueue(int(code), x)
        else:
            self.slack.append(int(at) - self.mixer.sample_count)
            self.arrivals.append((int(at), int(code), self.mixer.sample_count))
            self.mixer.enqueue_at(int(at), x)
            self.timed += 1
        self.bursts += 1

    def push_late(self, code: int, chips: np.ndarray, gain_db: float, at: int) -> bool:
        """A burst built at the last moment (LateTx): queued to start at chip `at` if the combiner hasn't made
        that chip yet (checked and queued at once: read_into can't slip in between), else not sent - False.
        Kept out of `late`, `slack` and `arrivals`: those steer the TX lead of the flowgraph's bursts."""
        x = np.asarray(chips, dtype=np.complex64)
        if gain_db:
            x = x * np.float32(10 ** (min(0.0, float(gain_db)) / 20))
        m = self.mixer
        with m.lock:
            if int(at) <= m.sample_count:
                return False
            m.timed.append([x, int(at)])
        self.bursts += 1
        self.timed += 1
        return True

    def lead_margin_s(self) -> float | None:
        """Smallest recent time (s) between a timed burst reaching the combiner and its start chip
        (negative: it came too late).  The link layer hands bursts over earlier when this gets small."""
        return min(self.slack) / self.chip_rate if self.slack else None

    def read_into(self, out: np.ndarray):
        """Fill the block's output buffer; idle fast path writes zeros directly."""
        m = self.mixer
        n = len(out)
        if n > self.max_read:
            self.max_read = n
        with m.lock:                                   # (push_late checks the count under the same lock)
            idle = m.idle()
            if idle:
                m.sample_count += n
        if idle:
            out[:] = 0
            self._account(n)
        else:
            out[:] = self.read(n)

    def _account(self, n: int):
        now = self.clock()
        if self._t0 is None:
            self._t0 = now
        self.made += n
        behind = (now - self._t0) * self.chip_rate - self.made
        if behind > self.slack_chips:
            self.underruns += 1
            self._t0 = now - self.made / self.chip_rate

    def read(self, n: int) -> np.ndarray:
        x, _ = self.mixer.read(n)
        now = self.clock()
        if self._t0 is None:
            self._t0 = now
        self.made += n
        # the DAC consumes chip_rate chips/s; if we fell behind by more than the
        # driver buffer can hide, the radio transmitted silence (underrun)
        behind = (now - self._t0) * self.chip_rate - self.made
        if behind > self.slack_chips:
            self.underruns += 1
            self._t0 = now - self.made / self.chip_rate
        return x

    def backlog(self, code: int) -> int:
        return self.mixer.backlog(int(code))

    def ahead_chips(self) -> float:
        """Chips made that the DAC has not played yet: how far the combiner runs ahead of the sample clock,
        which (once the transmit chain's buffers have filled) is what those buffers hold."""
        if self._t0 is None:
            return 0.0
        return max(0.0, self.made - (self.clock() - self._t0) * self.chip_rate)


class DespreaderCore:
    """Matched-filtered samples -> despread, phase-corrected payload symbols per frame.

    Code acquisition (code-specific preamble correlators for this node's code and
    both broadcast codes), CFO estimate, timing tracking (DLL) and carrier tracking
    run in a worker thread so the GNU Radio scheduler never waits for Python DSP.
    Each detected frame is published with its modulation and code rate, so the
    flowgraph can route it to the matching stock Constellation Soft Decoder and the
    LDPC Decoder knows how to decode it."""

    def __init__(self, cfg: PhyConfig, node_id: int, publish, chunk: int = 16384):
        self.cfg = cfg
        self.node_id = int(node_id)
        self.publish = publish                         # callable(frame)
        codes = receive_codes_for(self.node_id)
        # decode=False: the LDPC Decoder block downstream does the decoding
        self.demod = Demodulator(cfg, codes, on_frame=self._frame, matched_filter=False, decode=False)
        self.q: collections.deque = collections.deque()
        self.q_samples = 0                                  # samples waiting in q
        self.q_max = int(3.0 * cfg.samp_rate)               # up to 3 s of backlog
        self.pushed = 0                                     # samples the radio has delivered (watchdog)
        self.counters = collections.Counter()
        self.last_frame = None
        self._spec = np.zeros(0, dtype=np.complex64)
        self._spec_t = 0.0
        self._lock = threading.Lock()
        self._run = False

    def push(self, x: np.ndarray):
        self.pushed += len(x)
        if self.q_samples < self.q_max:
            self.q.append(np.array(x, dtype=np.complex64, copy=True))
            self.q_samples += len(x)
        else:                                          # PC too slow: drop, but keep time
            self.counters["rx_overflow_chunks"] += 1
            self.q.append(len(x))

    def start(self):
        if not self._run:
            self._run = True
            threading.Thread(target=self._worker, name=f"despread{self.node_id}", daemon=True).start()

    def stop(self):
        self._run = False

    def _worker(self):
        """Process queued samples in large batches: GNU Radio hands over ~4k samples at
        a time, and per-call numpy overhead would dominate at that size."""
        q = self.q
        batch = max(16384, int(0.02 * self.cfg.samp_rate))   # ~20 ms: big enough, low latency
        while self._run:
            if not q:
                time.sleep(0.004)
                continue
            parts, n = [], 0
            while q and n < batch:
                x = q.popleft()
                if isinstance(x, int):                 # dropped samples: flush, then skip
                    if parts:
                        q.appendleft(x)
                        break
                    self.demod.skip(x)
                    continue
                parts.append(x)
                n += x.size
                self.q_samples -= x.size
            if not parts:
                continue
            x = parts[0] if len(parts) == 1 else np.concatenate(parts)
            t = time.monotonic()
            if t - self._spec_t > 0.25 and x.size >= 4096:
                with self._lock:
                    self._spec = x[-4096:].copy()
                    self._spec_t = t
            try:
                self.demod.process(x)
            except Exception as e:                      # never kill the receiver
                self.counters["rx_errors"] += 1
                print("despreader error:", repr(e), file=sys.stderr)

    def _frame(self, f):
        self.last_frame = f
        self.counters["frames"] += 1
        self.publish(f)

    def spectrum_snapshot(self) -> np.ndarray:
        with self._lock:
            return self._spec


# ============================================================================ compile + load
def find_grcc() -> str:
    # An explicit Radioconda Python can be used without activating its shell environment.
    exe = shutil.which("grcc", path=os.path.dirname(sys.executable)) or shutil.which("grcc")
    if not exe:
        raise RuntimeError("grcc (GNU Radio Companion compiler) not found. Install GNU Radio 3.10 "
                           "(sudo apt install gnuradio) or use --phy numpy / the 'sim' command.")
    return exe


def grcc_command() -> list:
    """grcc is a Python script: run it with this interpreter (the one that has GNU Radio's modules), so
    a `python3` on the PATH or in its first line that points to another Python doesn't matter."""
    exe = find_grcc()
    try:
        with open(exe, "rb") as f:
            first = f.readline(200)
        if first.startswith(b"#!") and b"python" in first:
            return [sys.executable, exe]
    except OSError:
        pass
    return [exe]


def grc_id(grc_file: str) -> str:
    import yaml
    with open(grc_file) as f:
        return yaml.safe_load(f)["options"]["parameters"]["id"]


def compile_grc(grc_file: str, out_dir: str = BUILD_DIR, log=print) -> str:
    """Compile the .grc with grcc (always, so edits made in GRC take effect)."""
    grc_file = os.path.abspath(grc_file)
    os.makedirs(out_dir, exist_ok=True)
    t0 = time.time()
    r = subprocess.run(grcc_command() + ["-o", out_dir, grc_file], capture_output=True, text=True)
    out = os.path.join(out_dir, grc_id(grc_file) + ".py")
    if r.returncode != 0 or not os.path.exists(out):
        raise RuntimeError(f"grcc failed for {grc_file}:\n{r.stdout}\n{r.stderr}")
    log(f"compiled {os.path.relpath(grc_file, ROOT)} -> {os.path.relpath(out, ROOT)} "
        f"({time.time() - t0:.1f} s)")
    return out


def load_top_block(py_file: str, **params):
    """Import the generated flowgraph module and instantiate its top_block."""
    d = os.path.dirname(os.path.abspath(py_file))
    if d not in sys.path:
        sys.path.insert(0, d)                          # generated epy block modules live here
    name = os.path.splitext(os.path.basename(py_file))[0]
    for mod in [m for m in sys.modules if m == name or m.startswith(name + "_epy_block")]:
        del sys.modules[mod]                           # fresh import after a recompile
    spec = importlib.util.spec_from_file_location(name, py_file)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    cls = getattr(module, name)
    # pass only the parameters this flowgraph declares (it may have been edited in GRC)
    import inspect
    accepted = inspect.signature(cls.__init__).parameters
    return cls(**{k: v for k, v in params.items() if k in accepted and v is not None})


# ============================================================================ radio adapter
@dataclass
class GrcFrame:
    """What the MAC needs from a received frame (built from the PDU metadata)."""
    payload: bytes
    code_idx: int
    snr_db: float
    esn0_db: float
    chip_snr_db: float
    cfo_hz: float
    metric: float
    mod: str
    mcs: str = ""
    fec_iters: int = 0
    rx_time: float = field(default_factory=time.time)
    constellation: np.ndarray = field(repr=False, default=None)
    sample_index: int | None = None      # receive sample of the preamble (None: older flowgraph)


class GrcFlowgraph:
    """Owns one running top_block shared by one or more stations."""

    def __init__(self, tb, log=print):
        self.tb = tb
        self.log = log
        self._started = False
        self._lock = threading.Lock()

    def start(self):
        with self._lock:
            if not self._started:
                self._started = True
                self.tb.start()
                self.log("GNU Radio flowgraph running")

    def stop(self):
        with self._lock:
            if self._started:
                self._started = False
                self.tb.stop()
                self.tb.wait()


STALL_S = 1.0              # no samples from (or to) the radio for this long: it is not responding
REOPEN_S = 6.0             # still none after this long: build and start the flowgraph again (libiio gives up on
                           # a network link after 5 s, and a radio block that has given up never runs again)
RETRY_S = 3.0              # a radio that can't be reached yet: try again after this long


class _Bind:
    """The interface blocks of the flowgraph in use, and where its sample counts begin in the station's own
    sample counts, which carry on across a restarted flowgraph (whose counts start at 0 again)."""
    __slots__ = ("fg", "reg", "tx_off", "rx_off", "native")

    def __init__(self, fg, reg, tx_off: int = 0, rx_off: int = 0):
        self.fg, self.reg, self.tx_off, self.rx_off = fg, reg, int(tx_off), int(rx_off)
        self.native = None                     # the native radio engine of this flowgraph (--native-io)


class GrcPhyRadio:
    """Radio interface for the link layer, backed by the .grc flowgraph.

    Radio watchdog: when the samples stop (the ANTSDR's cable or power, a hung driver), the station says so
    after STALL_S (link state 'down', on_link_state); a stream that resumes by itself was only a timing
    slip.  When nothing has come for REOPEN_S the flowgraph is built and started again, every RETRY_S until
    the radio answers ('reconnecting').  The app carries on meanwhile - chats, queued and held messages,
    the time-slot state: sample counts continue across the restart, and the time-slot layer measures the
    TX -> RX offset again as after any timing slip."""

    name = "grc"
    provides_crc = True                    # the flowgraph's stock CRC32 blocks append/check

    def __init__(self, fg: GrcFlowgraph, node_id: int, cfg: PhyConfig, tx_buffer: int = 65536,
                 simulated: bool = False):
        self.addr = int(node_id)
        self.cfg = cfg
        self.simulated = simulated             # grc/cdma_phy_sim.grc: no radio, see tx_rx_guess()
        reg = REGISTRY.get(self.addr, {})
        self._check_reg(reg)
        self.on_frame = lambda f: None
        self.on_reject = lambda reason, code: None
        self.last_frame = None
        self.counters = collections.Counter()
        self.tx_buffer = int(tx_buffer)
        self.latency = 2 * tx_buffer / cfg.samp_rate + 0.01
        self.busy_until: dict[int, float] = collections.defaultdict(float)
        self._lock = threading.Lock()
        # TD-CDMA: a timed burst must reach the combiner before its start chip (see TxLead)
        self.lead = TxLead()
        self._lead_checked = time.monotonic()
        self._sent = collections.OrderedDict()     # (start chip, code) -> (combiner chips made then, bytes)
        self._late = None                          # LateTx: bursts built at the last moment (send_late)
        # fake ANTSDRs (--uri fake:): timers run on the air's sample clock, which may be slower than
        # real time when the PC can't run all its stations at full speed (see fake_antsdr.py)
        self._clock = time.monotonic
        fake = sys.modules.get("wavelink.fake_antsdr")
        self._fake = fake if fake is not None and fake.installed() else None
        if self._fake is not None:
            self._clock = self._fake.radio_time
        # radio watchdog (see the class docstring)
        self.reopen = None                     # () -> a new GrcFlowgraph (set by the app; None: only watch)
        self.sync_lock = None                  # the link layer's lock: a new flowgraph is swapped in under it
        self.on_link_state = None              # callable(dict): the radio stopped / is reconnecting / is back
        self.link = dict(state="ok", detail="", since=time.time(), down_s=0.0, attempts=0, reconnects=0)
        self._down_t = time.time()
        self._swaps = 0                        # flowgraphs swapped in (each one a timing fault)
        self._detect_fn = None
        self._under_base = self._late_base = self._frames_base = 0
        self._watching = False
        self._b = _Bind(fg, reg)
        self._bind_blocks(self._b)

    def _check_reg(self, reg: dict):
        missing = {"mac_tx", "mac_rx", "combiner", "despreader"} - set(reg)
        if missing:
            raise RuntimeError(f"flowgraph has no {sorted(missing)} block for node {self.addr}; "
                               f"check the node_id parameters of the CDMA blocks in the .grc")

    @property
    def reg(self) -> dict:
        """The interface blocks of the flowgraph in use (by role)."""
        return self._b.reg

    @reg.setter
    def reg(self, value: dict):                # (tests build a radio around bare blocks)
        b = self.__dict__.get("_b")
        self._b = _Bind(b.fg if b is not None else None, value)

    @property
    def fg(self) -> GrcFlowgraph:
        return self._b.fg

    @property
    def native(self):
        """The native radio engine the flowgraph's radio blocks use (--native-io), or None (gr-iio)."""
        return self._b.native

    def _bind_blocks(self, b: _Bind):
        """Hook the app into a flowgraph's interface blocks."""
        nat = sys.modules.get("wavelink.native_io")
        if nat is not None and nat.installed() and b.fg is not None and not self.simulated:
            b.native = nat.engine_for(getattr(getattr(b.fg, "tb", None), "uri", None)) or nat.engine_for()
        b.reg["mac_rx"].handler = self._rx_pdu
        if self._fake is not None:
            b.reg["combiner"].clock = self._fake.radio_time
            b.reg["combiner"]._t0 = None
        if self._detect_fn is not None:
            self._apply_detect_filter(b)
        if getattr(self, "_rx_extra", None):
            self._apply_rx_codes(b)

    # ---------------------------------------------------------------- link-layer API
    def now(self) -> float:
        return self._clock()

    def airtime(self, n_bytes: int, mod: str = "qpsk-1/2") -> float:
        """Seconds on air of a frame of n_bytes at modulation-and-coding 'mod'."""
        nsym = frame_symbols(self.cfg, n_bytes + PHY_CRC_LEN, mod)
        nsym += (-nsym) % FramerCore.PAD
        return nsym * self.cfg.sf / self.cfg.chip_rate

    timed_tx = False                       # bursts leave as soon as the combiner gets them
    supports_urgent = False                # code lanes are first-in first-out

    @property
    def supports_tx_gain(self) -> bool:
        """A flowgraph built from the current .grc carries each burst's power to the combiner
        (an older one has a MAC -> PHY block without the gain argument)."""
        if not hasattr(self, "_gain_ok"):
            import inspect
            try:
                self._gain_ok = "gain_db" in inspect.signature(self.reg["mac_tx"].submit).parameters
            except (TypeError, ValueError, KeyError):
                self._gain_ok = False
        return self._gain_ok

    def send(self, code_idx: int, payload: bytes, urgent: bool = False, mod: str = "qpsk-1/2",
             at: float | None = None, latest: float | None = None, gain_db: float = 0.0) -> float:
        """Hand one MAC frame to the flowgraph; returns when it should have left the antenna.
        'at'/'latest' are ignored: the caller sends at the right moment (real-time clock).
        gain_db: the burst's power relative to full power (transmit power control)."""
        air = self.airtime(len(payload), mod)
        now = self.now()
        with self._lock:
            start = max(now, self.busy_until[code_idx])
            self.busy_until[code_idx] = start + air
            done = start + air
        if code_idx == GAME_CODE:
            # Spread ALOHA has no slot clock. Use the same encoder as Slot Rush and
            # queue the chips directly, bypassing the flowgraph's fixed lanes 0..4.
            chips = self._game_encoder().encode(payload, code_idx, mod)
            self.reg["combiner"].push(code_idx, chips, gain_db)
        elif gain_db and self.supports_tx_gain:
            self.reg["mac_tx"].submit(payload, int(code_idx), mod, gain_db=float(gain_db))
        else:
            self.reg["mac_tx"].submit(payload, int(code_idx), mod)
        self.counters["tx_bursts"] += 1
        self.counters["tx_bytes"] += len(payload)
        return done + self.latency

    # ---------------------------------------------------------------- sample-exact timing (TD-CDMA)
    @property
    def fs(self) -> float:
        return self.cfg.samp_rate

    @property
    def supports_send_at(self) -> bool:
        """The flowgraph carries a burst's start chip from 'MAC -> PHY' to the combiner (built from the
        current .grc; an older one has no 'at' argument)."""
        if not hasattr(self, "_at_ok"):
            import inspect
            try:
                self._at_ok = "at" in inspect.signature(self.reg["mac_tx"].submit).parameters
            except (TypeError, ValueError, KeyError):
                self._at_ok = False
        return self._at_ok

    def tx_count(self) -> int:
        """Transmit samples produced so far (the combiner works in chips: sps samples each)."""
        b = self._b
        return b.reg["combiner"].mixer.sample_count * self.cfg.sps + b.tx_off

    def tx_lead(self) -> int:
        self._adapt_lead()
        return int(self.lead.s * self.cfg.samp_rate)

    def _adapt_lead(self):
        """Follow the bursts' way to the combiner (TxLead): each transit as soon as the burst arrived there,
        the rest once a second."""
        now = time.monotonic()
        core = self.reg["combiner"]
        arr, sent = getattr(core, "arrivals", None), self.__dict__.get("_sent")
        if arr and sent is not None:
            while arr:
                at, code, made = arr.popleft()
                h = sent.get((at, code))
                if h is not None:
                    self.lead.transit((made - h[0]) / core.chip_rate, now, h[1] <= TxLead.SMALL)
        if now - self._lead_checked < 1.0:
            return
        self._lead_checked = now
        self.lead.tick(now, core.mixer.late, core.lead_margin_s())

    def rx_count(self) -> int:
        b = self._b
        d = b.reg["despreader"].demod
        return d.buf_start + d.buf.size + b.rx_off

    def tx_buffered_s(self) -> float:
        """How long a burst waits in the transmit chain's buffers after the combiner made it (chips made
        that the DAC has not played yet; latency measurements)."""
        if self.simulated:
            return 0.0
        try:
            return self._tx_ahead() / self.cfg.samp_rate
        except Exception:
            return 0.0

    def _tx_ahead(self) -> float:
        """Transmit samples the combiner has made that are not on the antenna yet.  Native engine: the
        engine knows where the DAC is; gr-iio: the combiner's lead over the sample clock."""
        b = self._b
        core = b.reg["combiner"]
        if b.native is not None:
            return max(0.0, float(core.mixer.sample_count * self.cfg.sps - b.native.tx_played()))
        return core.ahead_chips() * self.cfg.sps

    def rx_queued_s(self) -> float:
        """Receive samples waiting for the despreader, in seconds (latency measurements)."""
        try:
            n = self.reg["despreader"].q_samples
            if self._b.native is not None:
                n += self._b.native.rx_waiting()
            return n / self.cfg.samp_rate
        except Exception:
            return 0.0

    def tx_rx_guess(self) -> int:
        """The TX -> RX offset D before the station has heard itself: the transmit samples the chain holds
        ahead of the antenna (the combiner's lead over the sample clock) plus the receive samples not yet
        processed (the despreader's queue, about half a radio buffer).  rx_count - tx_count alone is ~0.1 s
        short, which sent a newcomer's first join request into the next cycle's lead slot.

        The simulated flowgraph has no radio and no sample clock: every transmit stream and every receive
        stream start together and the channel has no delay, so a burst put at transmit sample k arrives
        at receive sample k + the two RRC filters' delay.  (The combiner's lead over the wall clock means
        nothing there: after a slow start the graph runs faster than real time until its throttle has
        caught up, and the guess came out seconds off - newcomers then never heard their probes.)"""
        if self.simulated:
            return int(self.cfg.rrc_span * self.cfg.sps)
        ahead = self._tx_ahead()
        waiting = self.reg["despreader"].q_samples
        if self._b.native is not None:                 # (its receive ring, and half a small device buffer)
            return int(self.rx_count() - self.tx_count() + ahead + waiting + self._b.native.rx_waiting()
                       + self._b.native.rx_n // 2)
        return int(self.rx_count() - self.tx_count() + ahead + waiting + 16384)

    def _burst_chips(self, n_bytes: int, mod: str) -> int:
        nsym = frame_symbols(self.cfg, n_bytes + PHY_CRC_LEN, mod)
        return (nsym + (-nsym) % FramerCore.PAD) * self.cfg.sf

    def burst_len(self, n_bytes: int, mod: str = "qpsk-1/2") -> int:
        return self._burst_chips(n_bytes, mod) * self.cfg.sps

    def send_at(self, code_idx: int, payload: bytes, mod: str, start: int, gain_db: float = 0.0) -> int | None:
        """Hand a burst to the flowgraph to start at transmit sample `start` (rounded down to a chip).
        Returns the sample after its end.  Whether it made it in time shows in late_bursts()."""
        b = self._b
        chip = (int(start) - b.tx_off) // self.cfg.sps
        if code_idx == GAME_CODE:
            # Ready-made game frames (including reliable fragments) take the same
            # combiner/native path as the car states built at the last moment.
            self.send_late(code_idx, mod, start, gain_db, lambda tx_now: (payload, None))
            return (chip + self._burst_chips(len(payload), mod)) * self.cfg.sps + b.tx_off
        kw = {"at": chip}
        if gain_db and self.supports_tx_gain:
            kw["gain_db"] = float(gain_db)
        sent = self.__dict__.get("_sent")
        core = b.reg.get("combiner") if sent is not None else None
        if core is not None:                       # (for its transit to the combiner: TxLead)
            sent[(chip, int(code_idx))] = (core.mixer.sample_count, len(payload))
            while len(sent) > 2048:
                sent.popitem(last=False)
        b.reg["mac_tx"].submit(payload, int(code_idx), mod, **kw)
        self.counters["tx_bursts"] += 1
        self.counters["tx_bytes"] += len(payload)
        return (chip + self._burst_chips(len(payload), mod)) * self.cfg.sps + b.tx_off

    def late_bursts(self) -> int:
        return self._late_base + self._b.reg["combiner"].mixer.late

    def set_extra_rx_codes(self, codes):
        """Search additional codes alongside the station and both broadcast codes."""
        self._rx_extra = [int(c) for c in codes]
        self._apply_rx_codes(self._b)

    def _apply_rx_codes(self, b):
        base = receive_codes_for(self.addr)
        b.reg["despreader"].demod.set_codes(base + [c for c in getattr(self, "_rx_extra", ()) if c not in base])

    def _game_encoder(self) -> LateTx:
        if self._late is None:
            self._late = LateTx(self)
        return self._late

    def send_late(self, code_idx: int, mod: str, start: int, gain_db: float, build):
        """A burst to start at transmit sample `start` whose bytes are made at the last moment (LateTx):
        build(tx_now) returns (MAC frame, on_sent) or None.  Nothing is returned: the burst may still miss
        its chip (LateTx counts it), and on_sent tells when it made it."""
        b = self._b
        chip = (int(start) - b.tx_off) // self.cfg.sps
        self._game_encoder().add(chip, int(code_idx), mod, float(gain_db), build)

    def blank_rx(self, start: int, end: int):
        b = self._b
        b.reg["despreader"].demod.blank(int(start) - b.rx_off, int(end) - b.rx_off)

    @property
    def tx_quantum(self) -> int:
        return self.cfg.sps                # the combiner places bursts on whole chips

    def set_detect_filter(self, fn):
        self._detect_fn = fn
        self._apply_detect_filter(self._b)

    def _apply_detect_filter(self, b: _Bind):
        fn, off = self._detect_fn, b.rx_off
        b.reg["despreader"].demod.detect_filter = fn if fn is None or not off else (lambda code, t: fn(code, t + off))

    def set_search_windows(self, windows, until: int = 0):
        b = self._b
        off = b.rx_off
        if off:
            if windows:
                windows = [(w[0] - off, w[1] - off) + tuple(w[2:]) for w in windows]
            if until:
                until = int(until) - off
        b.reg["despreader"].demod.set_windows(windows, until)

    def timing_faults(self) -> int:
        """TX underruns: each may have moved the TX -> RX offset; so has a flowgraph started again.  (Samples
        the despreader drops when the PC falls behind don't count: it skips them and keeps its sample count
        right, so the offset stays.  Counting them made a slow PC recalibrate, search everywhere, fall further
        behind and drop more.)"""
        return self._under_base + self._swaps + self._slips(self._b)

    @staticmethod
    def _slips(b: _Bind) -> int:
        """Timing slips of one flowgraph's radio.  Native engine: the device's own (the DAC ran dry, the
        ADC lost samples); a flowgraph falling behind the engine loses samples but no timing.  gr-iio: the
        combiner falling behind the sample clock (its buffers ran dry)."""
        if b.native is not None:
            try:
                return b.native.slips()
            except Exception:
                return 0
        return b.reg["combiner"].underruns

    def tx_backlog(self, code_idx: int) -> float:
        return max(0.0, self.busy_until[code_idx] - self.now())

    def tx_busy(self) -> bool:
        return any(v > self.now() for v in self.busy_until.values())

    def rx_busy(self) -> bool:
        return self.reg["despreader"].demod.busy()

    # ---------------------------------------------------------------- RX path
    def _rx_pdu(self, meta: dict, data: bytes):
        """The PHY -> MAC block's handler.  Never raises: an exception would end that block's thread in
        GNU Radio, and the station would hear nothing until restarted."""
        try:
            self._rx_pdu_frame(meta, data)
        except Exception as e:
            self.counters["rx_handler_errors"] += 1
            if self.counters["rx_handler_errors"] <= 5:
                print("PHY -> MAC error:", repr(e), file=sys.stderr)

    def _rx_pdu_frame(self, meta: dict, data: bytes):
        b = self._b
        d = b.reg["despreader"]
        es = float(meta.get("esn0_db", meta.get("snr_db", 0.0)))
        si = meta.get("sample_index")
        f = GrcFrame(payload=data, code_idx=int(meta.get("code", -1)), snr_db=float(meta.get("snr_db", 0.0)),
                     esn0_db=es, chip_snr_db=es - 10 * np.log10(self.cfg.sf),
                     cfo_hz=float(meta.get("cfo_hz", 0.0)), metric=float(meta.get("metric", 0.0)),
                     mod=str(meta.get("mod", "bpsk")), mcs=str(meta.get("mcs", meta.get("mod", ""))),
                     fec_iters=int(meta.get("fec_iters", 0)),
                     constellation=(d.last_frame.constellation if d.last_frame is not None else None),
                     sample_index=(int(si) + b.rx_off if si is not None else None))
        self.counters["rx_frames"] += 1
        self.on_frame(f)

    # ---------------------------------------------------------------- lifecycle
    def start(self):
        self.fg.start()
        if not self.simulated and not self._watching:
            self._watching = True
            threading.Thread(target=self._watch, name=f"radio{self.addr}-watch", daemon=True).start()

    def stop(self):
        self._watching = False
        if self._late is not None:
            self._late.stop()
        self.fg.stop()

    # ---------------------------------------------------------------- radio watchdog
    @property
    def link_ok(self) -> bool:
        """The radio is streaming (False while it doesn't respond or is being started again)."""
        return self.link["state"] == "ok"

    def _set_link(self, state: str, detail: str = "", **kw):
        st = self.link
        if state != st["state"]:
            st["since"] = time.time()
        st.update(state=state, detail=detail, **kw)
        if state != "ok":
            st["down_since"] = self._down_t        # (wall clock: when its samples stopped)
        fn = self.on_link_state
        if fn is None:
            print(f"radio {self.addr}: {state}{' - ' + detail if detail else ''}", file=sys.stderr)
            return
        try:
            fn(dict(st))
        except Exception as e:                 # (the app's handler must not stop the watchdog)
            print("radio link handler error:", repr(e), file=sys.stderr)

    @staticmethod
    def _seen(b: _Bind) -> tuple:
        """Samples the radio has delivered so far, and chips the transmit chain has handed it."""
        return b.reg["despreader"].pushed, b.reg["combiner"].made

    def _watch(self):
        b = self._b
        last = self._seen(b)
        t_rx = t_tx = None                     # radio time each count last moved (None: not streaming yet)
        while self._watching:
            time.sleep(0.2)
            if not self._watching:
                return
            now = self.now()
            rx, tx = self._seen(b)
            if rx != last[0]:
                t_rx = now
            if tx != last[1]:
                t_tx = now
            last = (rx, tx)
            if t_rx is None or t_tx is None:
                continue                       # (starting up: watched once both streams have run)
            quiet = now - min(t_rx, t_tx)
            state = self.link["state"]
            if quiet < STALL_S:
                if state != "ok":
                    down = time.time() - self._down_t
                    self._set_link("ok", f"back after {down:.0f} s", down_s=round(down, 1), attempts=0)
                continue
            if state == "ok":
                self._down_t = time.time() - quiet
                what = "no samples from the radio" if now - t_rx >= STALL_S else "the radio takes no samples"
                self._set_link("down", what)
            if quiet >= REOPEN_S and self.reopen is not None:
                anchor = (self.tx_count(), t_tx, self.rx_count(), t_rx)
                if not self._reconnect(anchor):
                    return
                b = self._b
                last = self._seen(b)
                t_rx = t_tx = self.now()       # (one that doesn't stream either is started again in turn)

    @staticmethod
    def _stop_quietly(fg):
        try:
            fg.stop()                          # (may wait for a radio block stuck in the driver)
        except Exception:
            pass

    def _reconnect(self, anchor) -> bool:
        """Build and start the flowgraph again until the radio answers.  False: the station is stopping."""
        tx_a, t_tx, rx_a, t_rx = anchor
        old = self._b
        old.reg["mac_rx"].handler = None       # (anything the old one still decodes is dropped)
        try:
            old.reg["despreader"].stop()
        except Exception:
            pass
        if old.fg is not None:
            th = threading.Thread(target=self._stop_quietly, args=(old.fg,), name=f"radio{self.addr}-stop",
                                  daemon=True)
            th.start()
            th.join(8.0)                       # (its radio blocks let go of the radio first, if they will)
        self._under_base += self._slips(old)
        self._late_base += old.reg["combiner"].mixer.late
        self._frames_base += old.reg["despreader"].counters["frames"]
        # (a flowgraph started again that never streamed: the attempts carry on from there)
        n = int(self.link.get("attempts") or 0) if self.link["state"] == "reconnecting" else 0
        while self._watching:
            n += 1
            self._set_link("reconnecting", f"starting the radio again (attempt {n})", attempts=n)
            fg = None
            try:
                fg = self.reopen()
                reg = REGISTRY.get(self.addr, {})
                self._check_reg(reg)
                fs, sps, t0 = self.cfg.samp_rate, self.cfg.sps, self.now()
                b = _Bind(fg, reg, int(tx_a + (t0 - t_tx) * fs) // sps * sps, int(rx_a + (t0 - t_rx) * fs))
                lk = self.sync_lock
                with (lk if lk is not None else contextlib.nullcontext()):
                    self._b = b
                    self._swaps += 1
                    self.lead.new_flowgraph()
                    self._sent.clear()
                    if self._late is not None:
                        self._late.clear()
                    self.busy_until.clear()
                    self._bind_blocks(b)
                fg.start()
                if not self._watching:         # (the station stopped meanwhile: stop() saw the old one)
                    self._stop_quietly(fg)
                    return False
            except Exception as e:
                if fg is not None:             # (a flowgraph half started lets go of the radio)
                    threading.Thread(target=self._stop_quietly, args=(fg,), daemon=True).start()
                self._set_link("reconnecting", f"attempt {n} failed: {str(e) or type(e).__name__}", attempts=n)
                t_end = time.monotonic() + RETRY_S
                while self._watching and time.monotonic() < t_end:
                    time.sleep(0.1)
                continue
            self.link["reconnects"] += 1
            return True
        return False

    # ---------------------------------------------------------------- dashboard
    def spectrum(self, nfft: int = 256) -> dict:
        x = self.reg["despreader"].spectrum_snapshot()
        if x.size < nfft:
            return dict(freqs=[], psd=[])
        segs = x[: (x.size // nfft) * nfft].reshape(-1, nfft)
        w = np.hanning(nfft).astype(np.float32)
        P = np.mean(np.abs(np.fft.fft(segs * w, axis=1)) ** 2, axis=0) / np.sum(w ** 2)
        P = np.fft.fftshift(10 * np.log10(P + 1e-12))
        f = np.fft.fftshift(np.fft.fftfreq(nfft, 1 / self.cfg.samp_rate))
        return dict(freqs=(f / 1e3).round(1).tolist(), psd=P.round(1).tolist())

    def status(self) -> dict:
        b = self._b
        d = b.reg["despreader"]
        c = b.reg["combiner"]
        out = dict(d.demod.stats)
        out.update(d.counters)
        out.update(self.counters)
        out["tx_underruns"] = self._under_base + self._slips(b)
        out["tx_active_codes"] = c.mixer.active_codes()
        out["tx_late"] = self.late_bursts()
        out["tx_timed"] = c.timed
        m = c.lead_margin_s()
        out["tx_lead_ms"] = round(self.lead.s * 1e3)
        out["tx_lead_floor_ms"] = round(self.lead.floor * 1e3)
        out["tx_lead_spare_ms"] = round(self.lead.spare * 1e3)
        out["tx_buffer"] = self.tx_buffer
        out["tx_lead_jumps"] = self.lead.jumps
        now = time.monotonic()
        for key, small in (("tx_transit_ms", None), ("tx_transit_small_ms", True)):
            t = self.lead.slowest(now, small)
            if t is not None:
                out[key] = round(t * 1e3, 1)
        out["tx_buffered_ms"] = round(self.tx_buffered_s() * 1e3, 1)
        out["rx_queued_ms"] = round(self.rx_queued_s() * 1e3, 1)
        if self._late is not None:
            out["late_tx"] = self._late.status()
        if b.native is not None:
            try:
                out["native_io"] = b.native.stats()
            except Exception as e:
                out["native_io"] = dict(error=repr(e))
        if m is not None:
            out["tx_margin_ms"] = round(m * 1e3, 1)
        dec = b.reg.get("ldpc_decoder")
        if dec is not None:
            out.update(dec.stats)
            out["fec_busy_s"] = round(dec.busy_s, 2)
        # frames the despreader found but the stock CRC32 check dropped (approx.)
        out["crc_drops"] = max(0, self._frames_base + d.counters["frames"] - self.counters["rx_frames"])
        out["radio_link"] = dict(self.link)
        out["radio_reconnects"] = self.link["reconnects"]
        fake = sys.modules.get("wavelink.fake_antsdr")
        if fake is not None and fake.installed():
            out["fake_sdr"] = fake.station_status()
        lf = self.last_frame
        if lf is not None:
            out.update(last_snr_db=round(lf.snr_db, 1), last_chip_snr_db=round(lf.chip_snr_db, 1),
                       last_mod=lf.mcs or lf.mod, last_esn0_db=round(lf.esn0_db, 1),
                       last_cfo_hz=round(lf.cfo_hz), last_metric=round(lf.metric, 2))
            if lf.constellation is not None:
                out["constellation"] = [[round(float(z.real), 2), round(float(z.imag), 2)]
                                        for z in lf.constellation[-160:]]
        return out


def gr_log_warnings_only():
    """GNU Radio logs at INFO level that it set the minimum output buffer of every block that asks for
    one ("set_min_output_buffer on block 7 to 32768": about 50 lines for cdma_phy_sim.grc).  Show its
    warnings and errors only; WAVELINK_GR_LOG=info (or debug) brings the rest back."""
    try:
        from gnuradio import gr
        gr.logging().set_default_level(getattr(gr.log_levels, os.environ.get("WAVELINK_GR_LOG", "warn")))
    except (ImportError, AttributeError):
        pass                                           # (an older GNU Radio: its own default)


def open_flowgraph(grc_file: str, params: dict, log=print, recompile: bool = True) -> GrcFlowgraph:
    """Compile + instantiate a .grc; its CDMA blocks register themselves in REGISTRY.  (Locked: two
    stations started at once on one PC would otherwise rewrite build/grc while the other imports it.)
    recompile=False: use the flowgraph compiled before, if there is one (the radio watchdog starting
    the radio again)."""
    import fcntl
    REGISTRY.clear()
    gr_log_warnings_only()                             # (before the blocks and their loggers exist)
    os.makedirs(BUILD_DIR, exist_ok=True)
    with open(os.path.join(BUILD_DIR, ".lock"), "w") as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)
        try:
            py = os.path.join(BUILD_DIR, grc_id(os.path.abspath(grc_file)) + ".py")
            if recompile or not os.path.exists(py):
                py = compile_grc(grc_file, log=log)
            tb = load_top_block(py, **params)
        finally:
            fcntl.flock(lk, fcntl.LOCK_UN)
    return GrcFlowgraph(tb, log=log)
