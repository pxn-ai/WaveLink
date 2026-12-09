"""The native radio engine (wavelink/native/engine.cpp) for the GNU Radio PHY: --native-io.

The flowgraph keeps encoding and decoding; its two radio blocks (gr-iio's FMCOMMS2/Pluto Sink and Source) are
replaced by the stand-ins below, which hand their samples to the engine, and the engine drives the ANTSDR
through libiio with small buffers, from threads of its own (real-time priority where the OS allows it).  The
car updates built at the last moment (grc_phy.LateTx) go straight into the engine's next device buffer.  See
engine.cpp for why.  Nothing on the radio changes: the same libiio calls gr-iio makes, at run time only.

    python3 -m wavelink build-native                 (once per PC: needs a C++ compiler)
    python3 -m wavelink run ... --native-io          (every other option as before)

The engine is optional: without --native-io, or when it can't be built or libiio can't be loaded, the station
runs gr-iio's blocks as before.  The same stand-ins work with the fake ANTSDRs (--uri fake:), through the
fake air's shared memory, which is how the tests run them.
"""
from __future__ import annotations

import collections
import ctypes
import ctypes.util
import glob
import os
import shutil
import subprocess
import sys
import threading
import types

import numpy as np

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "native")
SRC = os.path.join(HERE, "engine.cpp")
LIB = os.path.join(HERE, "libwavelink_native" + (".dylib" if sys.platform == "darwin" else ".so"))

# engine defaults (--native-tx-buffer, --native-kbuf, --native-ahead)
TX_N, RX_N, K_TX, K_RX, AHEAD_MS = 8192, 8192, 3, 4, 30.0
# samples per call of the stand-in blocks: they are Python blocks, and each call costs the flowgraph the GIL
# (at 8192 they took 0.2 cores between them).  The sink's chunks only set how the flowgraph's own bursts
# queue (the car updates skip them); the source's add 2 ms on average to receiving, as gr-iio's 32768-sample
# buffers added 4.
SINK_CHUNK, SOURCE_CHUNK = 32768, 16384

STATS = ("tx_buffers", "rx_buffers", "tx_gap_samples", "tx_gaps", "bulk_dropped", "late_queued", "late_missed",
         "late_mixed", "rx_overflows", "rx_lost_samples", "tx_errors", "rx_errors", "tx_clipped", "rt_tx", "rt_rx",
         "tx_push_max_us", "rx_refill_max_us", "bulk_lost", "tx_underruns", "rx_dev_overflows", "bulk_target",
         "tx_played", "reg_ok", "lock_wait_max_us", "tx_queue_min", "tx_gap_max_us")

_lib = None
# the engine's two threads ask for real-time priority (they are tiny and always block or sleep): macOS gives
# it to anyone (the time-constraint policy of audio threads), Linux where allowed (rtprio / root), else none
RT_PRIO = 50
_settings = dict(tx_n=TX_N, rx_n=RX_N, k_tx=K_TX, k_rx=K_RX, ahead_ms=AHEAD_MS, prio=RT_PRIO)
_engines: dict[str, "Engine"] = {}             # uri -> the engine of the newest flowgraph
_made: dict[str, collections.Counter] = {}     # uri -> radio blocks made, by kind (flowgraph generations)
_lock = threading.Lock()


# ============================================================================ build and load
def compilers() -> list[str]:
    """C++ compilers to try, best first.  On macOS Apple's own (Xcode's command line tools) comes first: a
    conda environment (radioconda) sets $CXX to conda's clang, whose linker may be older than the macOS SDK
    installed and fail on it.  WAVELINK_CXX forces one."""
    if os.environ.get("WAVELINK_CXX"):
        return [os.environ["WAVELINK_CXX"]]
    names = (["/usr/bin/clang++", "/usr/bin/c++", os.environ.get("CXX"), "clang++", "c++"] if sys.platform == "darwin"
             else [os.environ.get("CXX"), "c++", "g++", "clang++"])
    out = []
    for n in names:
        path = n and (n if os.path.isabs(n) and os.access(n, os.X_OK) else shutil.which(n))
        if path and path not in out:
            out.append(path)
    return out


def compiler() -> str | None:
    c = compilers()
    return c[0] if c else None


def build(verbose: bool = True) -> str:
    """Compile engine.cpp into the library next to it, with the first compiler that manages.  Returns the
    library's path; raises with the compilers' messages on failure."""
    cxxs = compilers()
    if not cxxs:
        hint = ("macOS: run  xcode-select --install  (Apple's command line tools)" if sys.platform == "darwin"
                else "Ubuntu: sudo apt install g++")
        raise RuntimeError(f"no C++ compiler found ({hint})")
    errors = []
    for cxx in cxxs:
        cmd = [cxx, "-dynamiclib" if sys.platform == "darwin" else "-shared", "-O2", "-std=c++17", "-fPIC",
               "-pthread", "-fvisibility=hidden", "-o", LIB + ".tmp", SRC]
        if sys.platform != "darwin":
            cmd.append("-ldl")
        if verbose:
            print(" ".join(f'"{c}"' if " " in c else c for c in cmd))
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode == 0:
            os.replace(LIB + ".tmp", LIB)          # (a running station keeps the old one it has loaded)
            return LIB
        msg = (r.stderr or r.stdout).strip().splitlines()
        errors.append(f"{cxx}:\n  " + "\n  ".join(msg[:6] + (["  ..."] if len(msg) > 6 else [])))
        if verbose:
            print(f"  {cxx} failed; trying the next compiler" if cxx != cxxs[-1] else f"  {cxx} failed")
    raise RuntimeError("the native engine did not build:\n" + "\n".join(errors))


def load():
    """The engine library (ctypes), building it first if it is missing or older than engine.cpp."""
    global _lib
    if _lib is not None:
        return _lib
    if not os.path.exists(LIB) or os.path.getmtime(LIB) < os.path.getmtime(SRC):
        build(verbose=False)
    lib = ctypes.CDLL(LIB)
    fp = ctypes.POINTER(ctypes.c_float)
    vp, ll, cp, i, d = ctypes.c_void_p, ctypes.c_longlong, ctypes.c_char_p, ctypes.c_int, ctypes.c_double
    sig = {
        "wl_version": (cp, []),
        "wl_probe": (i, [cp, cp, i]),
        "wl_open": (vp, [cp, cp, cp, d, i, i, i, i, ll, i, cp, i]),
        "wl_config": (i, [vp, cp, d, cp]),
        "wl_start": (i, [vp, cp, i]),
        "wl_stop": (None, [vp]),
        "wl_close": (None, [vp]),
        "wl_tx_write": (ll, [vp, fp, ll, ll, d]),
        "wl_tx_late": (i, [vp, ll, fp, ll]),
        "wl_tx_late_chips": (i, [vp, ll, fp, ll, fp, i, i, ctypes.c_float]),
        "wl_tx_position": (ll, [vp]),
        "wl_tx_written": (ll, [vp]),
        "wl_tx_played": (ll, [vp]),
        "wl_rx_read": (ll, [vp, fp, ll, ll, d, ctypes.POINTER(ll)]),
        "wl_rx_available": (ll, [vp]),
        "wl_stats": (i, [vp, ctypes.POINTER(ll), i]),
        "wl_error": (cp, [vp]),
        "wl_running": (i, [vp]),
    }
    for name, (res, args) in sig.items():
        f = getattr(lib, name)
        f.restype, f.argtypes = res, args
    _lib = lib
    return lib


def find_lib(names: list[str]) -> str:
    """A shared library by name: next to this Python (conda / radioconda), then the system's."""
    for p in dict.fromkeys([sys.prefix, os.path.dirname(os.path.dirname(sys.executable)),
                            os.environ.get("CONDA_PREFIX") or sys.prefix]):
        for n in names:
            for c in sorted(glob.glob(os.path.join(p, "lib", n))):
                return c
    for n in names:
        f = ctypes.util.find_library(n[3:].split(".")[0])
        if f:
            return f
    if sys.platform == "darwin" and os.path.exists("/Library/Frameworks/iio.framework/iio"):
        return "/Library/Frameworks/iio.framework/iio"
    return names[0]


def libiio_path() -> str:
    return find_lib(["libiio.so.0", "libiio.0.dylib", "libiio.dylib", "libiio.so"])


def libad9361_path() -> str:
    return find_lib(["libad9361.so.0", "libad9361.0.dylib", "libad9361.dylib", "libad9361.so"])


def probe(fake: bool = False) -> str:
    """Check that the engine runs here: builds it if needed, and (for a real radio) loads libiio 0.x.
    Returns a line for the console; raises with the reason when it can't."""
    lib = load()
    if fake:
        return f"native radio engine ({lib.wl_version().decode()}) on the fake air"
    err = ctypes.create_string_buffer(512)
    path = libiio_path()
    if lib.wl_probe(path.encode(), err, 512) != 0:
        raise RuntimeError(err.value.decode())
    return f"native radio engine ({lib.wl_version().decode()}), libiio {path}, libad9361 {libad9361_path()}"


def _fptr(x: np.ndarray):
    return x.ctypes.data_as(ctypes.POINTER(ctypes.c_float))


# ============================================================================ one engine per flowgraph
class Engine:
    """The native engine of one radio for one flowgraph (its sink and source stand-ins share it)."""

    def __init__(self, uri: str, fs: float):
        lib = load()
        self.lib = lib
        self.uri, self.fs = uri, float(fs)
        self.fake = uri.startswith("fake:")
        s = _settings
        self.tx_n, self.rx_n = int(s["tx_n"]), int(s["rx_n"])
        self.k_tx, self.k_rx = int(s["k_tx"]), int(s["k_rx"])
        self.ahead = int(float(s["ahead_ms"]) * 1e-3 * self.fs)
        self.link = None
        if self.fake:                                   # (attaches to the fake air: fresh rings)
            from . import fake_antsdr
            self.link = fake_antsdr._StationLink.get(uri)
            if self.link.epoch:                         # (an engine of an earlier flowgraph had it)
                self.link._attach()
            self.link.epoch += 1
            self.link.fs = int(self.fs)
            target = "fakeshm:" + fake_antsdr.shm_path(self.link.air, self.link.slot)
        else:
            target = uri
        err = ctypes.create_string_buffer(512)
        h = lib.wl_open(target.encode(), libiio_path().encode(), libad9361_path().encode(), self.fs,
                        self.tx_n, self.rx_n, self.k_tx, self.k_rx, self.ahead, int(s["prio"]), err, 512)
        if not h:
            raise RuntimeError(f"native engine: {err.value.decode() or 'cannot open ' + uri}")
        self.h = h
        self.started = False
        self.blocks = 0
        self.config_errors: dict[str, int] = {}
        self._rate = None
        self._mu = threading.Condition()
        self._users = 0
        self._first = ctypes.c_longlong(0)

    # ---- calls into the engine: counted, so that close() never frees it under a caller
    def _enter(self):
        with self._mu:
            if self.h is None:
                return None
            self._users += 1
            return self.h

    def _leave(self):
        with self._mu:
            self._users -= 1
            if not self._users:
                self._mu.notify_all()

    def _call(self, name: str, *args, default=None):
        h = self._enter()
        if h is None:
            return default
        try:
            return getattr(self.lib, name)(h, *args)
        finally:
            self._leave()

    def config(self, key: str, value: float = 0.0, svalue: str = ""):
        if key == "rate":                           # (sink and source both set it: the radio needs it once)
            if self._rate == (value, svalue):
                return
            self._rate = (value, svalue)
        r = self._call("wl_config", key.encode(), float(value), svalue.encode(), default=0)
        if r:
            self.config_errors[key] = int(r)
            print(f"native engine: setting {key} {svalue or value} failed ({r})", file=sys.stderr)

    def start(self):
        with self._mu:
            if self.started or self.h is None:
                return
            self.started = True
        err = ctypes.create_string_buffer(512)
        if self._call("wl_start", err, 512, default=-1) != 0:
            raise RuntimeError(f"native engine: {err.value.decode()}")

    def stop(self):
        with self._mu:
            if not self.started:
                return
            self.started = False
        self._call("wl_stop")

    def close(self):
        """Stop and free the engine (an older flowgraph's): waits for calls still inside it."""
        with self._mu:
            h, self.h = self.h, None
        if h is None:
            return
        self.lib.wl_stop(h)                         # (wakes the callers: they return -1)
        with self._mu:
            self._mu.wait_for(lambda: not self._users, timeout=10.0)
            if self._users:                         # (one is stuck in the driver: leak it rather than crash)
                return
        self.lib.wl_close(h)

    # ---- samples
    def tx_write(self, x: np.ndarray, min_take: int = 1, timeout: float = 0.2) -> int:
        x = np.ascontiguousarray(x, dtype=np.complex64)
        return int(self._call("wl_tx_write", _fptr(x), x.size, int(min_take), timeout, default=-1))

    def rx_read(self, out: np.ndarray, min_n: int = 1, timeout: float = 0.05) -> int:
        return int(self._call("wl_rx_read", _fptr(out), out.size, int(min_n), timeout, ctypes.byref(self._first),
                              default=-1))

    def tx_late(self, at: int, x: np.ndarray) -> bool:
        x = np.ascontiguousarray(x, dtype=np.complex64)
        return bool(self._call("wl_tx_late", int(at), _fptr(x), x.size, default=0))

    def tx_late_chips(self, at: int, chips: np.ndarray, taps: np.ndarray, sps: int, gain: float) -> bool:
        """A burst as chips, shaped in the engine as the flowgraph's transmit chain does (see engine.cpp)."""
        chips = np.ascontiguousarray(chips, dtype=np.complex64)
        taps = np.ascontiguousarray(taps, dtype=np.float32)
        return bool(self._call("wl_tx_late_chips", int(at), _fptr(chips), chips.size, _fptr(taps), taps.size,
                               int(sps), float(gain), default=0))

    def tx_position(self) -> int:
        """The first transmit sample not yet given to the device (a late burst must start at or after it)."""
        return int(self._call("wl_tx_position", default=0))

    def tx_played(self) -> int:
        """The transmit sample on the antenna now (estimated on a real radio)."""
        return int(self._call("wl_tx_played", default=0))

    def rx_waiting(self) -> int:
        return int(self._call("wl_rx_available", default=0))

    def running(self) -> bool:
        return bool(self._call("wl_running", default=0))

    def error(self) -> str:
        r = self._call("wl_error", default=b"")
        return (r or b"").decode()

    def counters(self) -> dict:
        arr = (ctypes.c_longlong * 64)()
        n = self._call("wl_stats", arr, 64, default=0)
        return {name: int(arr[i]) for i, name in enumerate(STATS[:n])}

    def slips(self) -> int:
        """Timing slips at the device: the DAC ran dry, the ADC lost samples."""
        c = self.counters()
        return c.get("tx_underruns", 0) + c.get("rx_dev_overflows", 0)

    def stats(self) -> dict:
        out = self.counters()
        fs = self.fs
        out.update(tx_n=self.tx_n, rx_n=self.rx_n, k_tx=self.k_tx, k_rx=self.k_rx,
                   ahead_ms=round(self.ahead / fs * 1e3, 1),
                   bulk_target_ms=round(out.get("bulk_target", 0) / fs * 1e3, 1),
                   tx_queue_ms=round((self.tx_position() - self.tx_played()) / fs * 1e3, 1),
                   rx_waiting_ms=round(self.rx_waiting() / fs * 1e3, 1))
        out.pop("bulk_target", None)
        out.pop("tx_played", None)
        if self.config_errors:
            out["config_errors"] = dict(self.config_errors)
        e = self.error()
        if e:
            out["error"] = e
        return out


def _new_block(uri: str, kind: str) -> int:
    """A radio block of this kind is being made: its flowgraph's generation (the first sink or source of a
    newer flowgraph - the radio watchdog starting the radio again - gets a new engine, as gr-iio's blocks
    get a new libiio context)."""
    with _lock:
        made = _made.setdefault(uri, collections.Counter())
        made[kind] += 1
        return made[kind]


def engine(uri: str, fs: float, gen: int) -> Engine:
    """The engine of flowgraph generation `gen` on this radio.  A newer generation stops the older engine
    first (its threads, its device buffers: the radio is free for the new one, and two never feed one fake
    slot), then frees it in the background."""
    with _lock:
        e = _engines.get(uri)
        if e is not None and getattr(e, "gen", 0) >= gen:
            return e
        old = e
        if old is not None:
            old.stop()
        e = Engine(uri, fs)
        e.gen = gen
        _engines[uri] = e
    if old is not None:
        threading.Thread(target=old.close, name="native-close", daemon=True).start()
    return e


def engine_for(uri: str | None = None) -> Engine | None:
    """The engine of the newest flowgraph on this radio (uri None: the only one there is)."""
    with _lock:
        if uri is not None:
            return _engines.get(uri)
        return next(iter(_engines.values())) if len(_engines) == 1 else None


# ============================================================================ the flowgraph's stand-ins
def _make_blocks():
    from gnuradio import gr

    class _Radio:
        def _setup(self, uri, kind):
            self.uri = uri
            self.fs = 4e6
            self.e = None
            self._pending = []                      # settings made before the sample rate is known
            self.gen = _new_block(uri, kind)

        def _eng(self) -> Engine:
            if self.e is None:
                self.e = engine(self.uri, self.fs, self.gen)
                self.e.blocks += 1
                for k, v, sv in self._pending:
                    self.e.config(k, v, sv)
                self._pending = []
            return self.e

        def _set(self, key, value=0.0, svalue=""):
            if self.e is None:
                self._pending.append((key, value, svalue))
            else:
                self.e.config(key, value, svalue)

        def set_len_tag_key(self, key=""):
            pass

        def set_samplerate(self, samplerate):
            self.fs = float(samplerate)
            self._eng()

        def set_filter_params(self, filter_source="Auto", *args):
            self._eng().config("rate", self.fs, str(filter_source))

        def start(self):
            self._eng().start()
            return True

        def stop(self):
            if self.e is not None:
                self.e.stop()
            return True

    class fmcomms2_sink_fc32(_Radio, gr.sync_block):
        """Stand-in for gr-iio's FMCOMMS2/Pluto Sink: the flowgraph's samples go to the native engine."""

        def __init__(self, uri, ch_en=(True, True), buffer_size=32768, cyclic=False):
            gr.sync_block.__init__(self, name="native_fmcomms2_sink", in_sig=[np.complex64], out_sig=None)
            self._setup(uri, "sink")
            self.set_output_multiple(SINK_CHUNK)

        def set_bandwidth(self, bandwidth):
            self._set("tx_bw", float(bandwidth))

        def set_frequency(self, frequency):
            self._set("tx_lo", float(frequency))

        def set_attenuation(self, chan, attenuation):
            if int(chan) == 0:
                self._set("tx_atten", float(attenuation))

        def work(self, input_items, output_items):
            return self._eng().tx_write(input_items[0], SINK_CHUNK)

    class fmcomms2_source_fc32(_Radio, gr.sync_block):
        """Stand-in for gr-iio's FMCOMMS2/Pluto Source: samples from the native engine's receive ring."""

        def __init__(self, uri, ch_en=(True, True), buffer_size=32768):
            gr.sync_block.__init__(self, name="native_fmcomms2_source", in_sig=None, out_sig=[np.complex64])
            self._setup(uri, "source")
            self.set_output_multiple(SOURCE_CHUNK)

        def set_frequency(self, frequency):
            self._set("rx_lo", float(frequency))

        def set_bandwidth(self, bandwidth):
            self._set("rx_bw", float(bandwidth))

        def set_gain_mode(self, chan, mode):
            if int(chan) == 0:
                self._set("rx_gain_mode", 0.0, str(mode))

        def set_gain(self, chan, gain):
            if int(chan) == 0:
                self._set("rx_gain", float(gain))

        def set_quadrature(self, on):
            self._set("quadrature", 1.0 if on else 0.0)

        def set_rfdc(self, on):
            self._set("rfdc", 1.0 if on else 0.0)

        def set_bbdc(self, on):
            self._set("bbdc", 1.0 if on else 0.0)

        def work(self, input_items, output_items):
            out = output_items[0]
            n = len(out) - len(out) % SOURCE_CHUNK
            return self._eng().rx_read(out[:n] if n else out, SOURCE_CHUNK)

    return fmcomms2_sink_fc32, fmcomms2_source_fc32


def install(tx_n: int | None = None, rx_n: int | None = None, k_tx: int | None = None, k_rx: int | None = None,
            ahead_ms: float | None = None, prio: int | None = None, fake_slot: int | None = None) -> str:
    """Make `from gnuradio import iio` give the native stand-ins (before the flowgraph is loaded).  With the
    fake ANTSDRs (fake_slot: this station's slot) they plug into the fake air instead of libiio.  Raises,
    changing nothing, when the engine can't run here; returns a line for the console."""
    import gnuradio
    for k, v in (("tx_n", tx_n), ("rx_n", rx_n), ("k_tx", k_tx), ("k_rx", k_rx), ("ahead_ms", ahead_ms),
                 ("prio", prio)):
        if v is not None:
            _settings[k] = v
    line = probe(fake=fake_slot is not None)
    sink, source = _make_blocks()
    mod = types.ModuleType("gnuradio.iio")
    mod.__doc__ = "WaveLink native radio engine (stand-ins for gr-iio's FMCOMMS2/Pluto blocks)"
    mod.fmcomms2_sink_fc32 = sink
    mod.fmcomms2_source_fc32 = source
    mod.pluto_sink = sink
    mod.pluto_source = source
    mod.NATIVE = True
    if fake_slot is not None:                       # (fake ANTSDRs: the air's clock is the radio clock)
        from . import fake_antsdr
        fake_antsdr._DEFAULT_SLOT[0] = int(fake_slot)
        mod.FAKE = True
        mod.get_pluto_uri = lambda: "fake:"
    else:
        mod.get_pluto_uri = lambda: "ip:192.168.1.10"
    sys.modules["gnuradio.iio"] = mod
    gnuradio.iio = mod
    s = _settings
    return (f"{line}: TX buffers {s['k_tx']} x {s['tx_n']}, RX buffers {s['k_rx']} x {s['rx_n']}, "
            f"flowgraph ahead {s['ahead_ms']:g} ms" + ("" if s["prio"] else ", no real-time priority"))


def installed() -> bool:
    return bool(getattr(sys.modules.get("gnuradio.iio"), "NATIVE", False))
