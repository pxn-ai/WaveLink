"""The native radio engine (--native-io): wavelink/native/engine.cpp and wavelink/native_io.py.

    python3 -m tests.radio.test_native_io                  (all; the Python that has GNU Radio)
    python3 -m tests.radio.test_native_io 2 3              (some)
    python3 -m tests.radio.test_native_io 6 --speed 0.5    (stations on a slower air, for a PC with 2 cores)

1. It builds and loads, and says why when libiio can't be loaded.
2. A late burst is shaped as the flowgraph's transmit chain shapes its own: numpy (LateTx.shape) = GNU Radio's
   Interpolating FIR Filter, and the engine's C++ (wl_tx_late_chips) = numpy, through the fake air.
3. Timing: a burst through the flowgraph's path (wl_tx_write) and one put in at the last moment (wl_tx_late)
   arrive with the same TX -> RX offset; a late burst whose time has passed is refused; a newer flowgraph
   gets a new engine and the old one is closed.
4. A flowgraph that falls behind loses those samples, not its timing: what it writes next lands on its own
   index, and a burst of its that was lost raises its lead.
5. A reader that falls more than the receive ring behind gets zeros for what was lost: counts stay right.
6. Two stations with --native-io on the fake air: one network, a message each way, a race whose car updates
   go straight into the engine, at most a stray underrun.
"""
import os
import subprocess
import sys
import threading
import time

import numpy as np

RESULTS = []
SPEED = 1.0
for _i, _a in enumerate(sys.argv):
    if _a == "--speed" and _i + 1 < len(sys.argv):
        SPEED = float(sys.argv[_i + 1])
FS = 4e6


def check(name, ok, detail=""):
    RESULTS.append(bool(ok))
    print(f"  {'ok  ' if ok else 'FAIL'} {name}" + (f": {detail}" if detail else ""), flush=True)
    return ok


class Air:
    """A fake air in its own process (as `python3 -m wavelink fake-air`), quiet: no LO error, high SNR."""

    def __init__(self, name, esn0=60.0):
        self.name = name
        self.p = subprocess.Popen([sys.executable, "-m", "wavelink", "fake-air", "--name", name, "--slots", "2",
                                   "--lo-ppm", "0", "--esn0", str(esn0), "--every", "1000"],
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        from wavelink import fake_antsdr
        path = fake_antsdr.shm_path(name, 1)
        t_end = time.time() + 20
        while not os.path.exists(path) and time.time() < t_end:
            time.sleep(0.1)
        time.sleep(0.5)

    def close(self):
        self.p.terminate()
        try:
            self.p.wait(10)
        except subprocess.TimeoutExpired:
            self.p.kill()


def rrc(sps=2):
    from gnuradio.filter import firdes
    return np.asarray(firdes.root_raised_cosine(sps, sps, 1.0, 0.35, 8 * sps + 1), np.float32)


def qpsk(n, seed):
    r = np.random.default_rng(seed)
    return (((r.integers(0, 2, n) * 2 - 1) + 1j * (r.integers(0, 2, n) * 2 - 1)) * 0.5).astype(np.complex64)


def pump(e, secs, jobs=(), write=True, stall=None):
    """Run the engine for `secs` of air: bulk zeros as the flowgraph would write them (with the bursts in
    `jobs` of kind 'bulk' at their index), late bursts handed in when within 12 ms of their index, all
    received samples collected.  stall=(t0, t1): no writes between those seconds.  Returns the samples."""
    rx, firsts = [], []
    out = np.empty(1 << 16, np.complex64)
    written, t0 = 0, time.time()
    pending = [j for j in jobs if j[0] != "bulk"]
    bulk = [j for j in jobs if j[0] == "bulk"]
    C = 16384                                     # (the writer must run faster than the air, as GNU Radio does)
    while time.time() - t0 < secs:
        el = time.time() - t0
        if write and not (stall and stall[0] <= el < stall[1]):
            chunk = np.zeros(C, np.complex64)
            for _, k, x in bulk:
                a, b = max(written, k), min(written + C, k + x.size)
                if a < b:
                    chunk[a - written:b - written] = x[a - k:b - k]
            n = e.tx_write(chunk, 1, 0.002)
            if n > 0:
                written += n
        for j in list(pending):
            kind, k, x = j[:3]
            if k - e.tx_position() < 0.012 * FS:
                pending.remove(j)
                ok = e.tx_late(k, x) if kind == "late" else e.tx_late_chips(k, x, *j[3])
                j[-1].append(ok)
        m = e.rx_read(out, 1, 0.0)
        if m > 0:
            firsts.append((int(e._first.value), m))
            rx.append(out[:m].copy())
        if not write or (stall and stall[0] <= el < stall[1]):
            time.sleep(0.001)
    return (np.concatenate(rx) if rx else np.zeros(0, np.complex64)), firsts


def peak(y, x):
    """Index of the strongest match of x in y (FFT correlation)."""
    nf = 1 << int(np.ceil(np.log2(y.size + x.size)))
    c = np.abs(np.fft.ifft(np.fft.fft(y, nf) * np.conj(np.fft.fft(x, nf))))[: max(1, y.size - x.size + 1)]
    return int(np.argmax(c))


W = 40000      # (a stream's TX -> RX offset depends on where its first buffers fall on the air's blocks)


def offset(y, x, k):
    """Where x, sent at transmit sample k, was received, relative to k; and how well it matched (0..1)."""
    lo = max(0, k - W)
    o = peak(y[lo:k + x.size + W], x) + lo - k
    z = y[k + o:k + o + x.size]
    m = float(abs(np.vdot(z, x)) / np.sqrt(max(1e-30, np.vdot(z, z).real * np.vdot(x, x).real))) if z.size == x.size else 0.0
    return o, m


def n1_build():
    print("1. build and load")
    from wavelink import native_io
    import ctypes
    if native_io.compiler():
        try:
            path = native_io.build(verbose=False)
            check("engine.cpp builds", os.path.exists(path), path)
        except RuntimeError as e:
            check("engine.cpp builds", False, str(e)[:300])
    else:
        print("  (no C++ compiler here: not built)")
    lib = native_io.load()
    check("the library loads", lib.wl_version().decode().startswith("wavelink-native"), lib.wl_version().decode())
    err = ctypes.create_string_buffer(512)
    r = lib.wl_probe(b"/nonexistent/libiio.so.0", err, 512)
    check("a missing libiio is reported, not a crash", r == -1 and "libiio" in err.value.decode(), err.value.decode())
    try:
        line = native_io.probe(fake=False)
        print(f"  (libiio here: {line})")
    except Exception as e:
        print(f"  (no libiio 0.x here: {e}; --native-io runs on the fake air only)")


def n2_shaping():
    print("2. a late burst is shaped as the flowgraph's transmit chain shapes its own")
    from gnuradio import gr, blocks, filter as grfilter
    from wavelink import native_io
    from wavelink.grc_phy import LateTx
    taps, sps, g = rrc(), 2, 0.37
    chips = qpsk(3000, 1)
    tb = gr.top_block()
    src = blocks.vector_source_c((chips * g).tolist() + [0] * 20, False)
    f = grfilter.interp_fir_filter_ccf(sps, taps.tolist())
    snk = blocks.vector_sink_c()
    tb.connect(src, f, snk)
    tb.run()
    ref = np.array(snk.data(), np.complex64)[: chips.size * sps + taps.size - 1]
    lt = LateTx.__new__(LateTx)
    lt._shape = None
    lt.radio = type("R", (), {"fg": type("F", (), {"tb": type("T", (), {"rrc_taps": taps, "tx_scale": g})()})(),
                              "cfg": type("C", (), {"sps": sps})()})()
    mine = lt.shape(chips, 0.0)
    err = float(np.max(np.abs(mine - ref)))
    check("numpy (LateTx.shape) = GNU Radio's Interpolating FIR Filter x TX scale", err < 1e-5, f"max error {err:.1e}")
    mine6 = lt.shape(chips, -6.0)
    check("a burst's power (gain_db) scales it as the combiner does", np.allclose(mine6, mine * 10 ** (-6 / 20), atol=1e-6))
    air = Air(f"nio2x{os.getpid()}")
    try:
        e = native_io.Engine(f"fake:{air.name}/1", FS)
        e.start()
        kA, kB = int(0.30 * FS), int(0.40 * FS)
        okA, okB = [], []
        y, _ = pump(e, 0.7, [("late", kA, mine, okA), ("chips", kB, chips, (taps, sps, g), okB)])
        slips = e.slips()
        e.stop()
        e.close()
        (oA, _), (oB, _) = offset(y, mine, kA), offset(y, mine, kB)
        a, b = y[kA + oA:kA + oA + mine.size], y[kB + oB:kB + oB + mine.size]
        sim = float(abs(np.vdot(a, b)) / np.sqrt(max(1e-30, np.vdot(a, a).real * np.vdot(b, b).real)))
        check("C++ (wl_tx_late_chips) = numpy, through the fake air", okA == [True] and okB == [True] and sim > 0.999
              and (oA == oB or slips), f"queued {okA + okB}, similarity {sim:.5f}, offsets {oA} {oB}"
              + (f", {slips} slips at the radio" if slips else ""))
    finally:
        air.close()


def n3_timing():
    print("3. timing: the flowgraph's bursts and late ones on the same sample clock")
    from wavelink import native_io
    air = Air(f"nio3x{os.getpid()}")
    try:
        uri = f"fake:{air.name}/1"
        e = native_io.engine(uri, FS, 1)
        e.start()
        x = qpsk(4000, 2)
        kA, kB, kC = int(0.30 * FS), int(0.45 * FS), int(0.60 * FS)
        okB = []
        y, firsts = pump(e, 0.8, [("bulk", kA, x), ("late", kB, x, okB), ("bulk", kC, x)])
        (oA, mA), (oB, mB), (oC, mC) = (offset(y, x, k) for k in (kA, kB, kC))
        check("a burst through the flowgraph's path and a late one: the same TX -> RX offset",
              okB == [True] and oA == oB == oC and min(mA, mB, mC) > 0.9,
              f"offsets {oA} {oB} {oC} samples, matches {mA:.3f} {mB:.3f} {mC:.3f} (late queued {okB})")
        cont = all(f2 == f1 + n1 for (f1, n1), (f2, _) in zip(firsts, firsts[1:]))
        check("received samples come with their indices, gap-free", cont and firsts[0][0] == 0, f"{len(firsts)} reads")
        pos = e.tx_position()
        late = e.tx_late(pos - 1000, x)
        c = e.counters()
        check("a late burst whose time has passed is refused", not late and c["late_missed"] == 1, f"late_missed {c['late_missed']}")
        check("no underruns, nothing lost", c["tx_underruns"] == 0 and c["rx_overflows"] == 0 and c["bulk_lost"] == 0,
              f"underruns {c['tx_underruns']}, rx overflows {c['rx_overflows']}, bursts lost {c['bulk_lost']}")
        e2 = native_io.engine(uri, FS, 2)
        time.sleep(0.5)
        check("a newer flowgraph gets a new engine; the old one is closed", e2 is not e and e.h is None and e2.h is not None)
        e2.start()
        okL = []
        y2, _ = pump(e2, 0.45, [("bulk", int(0.15 * FS), x), ("late", int(0.3 * FS), x, okL)])
        (o1, m1), (o2, m2) = offset(y2, x, int(0.15 * FS)), offset(y2, x, int(0.3 * FS))
        check("... which starts its streams afresh, both paths on one clock again", okL == [True] and o1 == o2
              and min(m1, m2) > 0.9, f"offsets {o1} {o2} samples, matches {m1:.3f} {m2:.3f}")
        e2.stop()
        e2.close()
    finally:
        air.close()


def n4_behind():
    print("4. a flowgraph that falls behind loses samples, not its timing")
    from wavelink import native_io
    air = Air(f"nio4x{os.getpid()}")
    try:
        e = native_io.Engine(f"fake:{air.name}/1", FS)
        e.start()
        x = qpsk(4000, 3)
        # a burst before the stall (the stream's TX -> RX offset), one it is late with, one after
        kRef, kLost, kAfter = int(0.15 * FS), int(0.42 * FS), int(0.80 * FS)
        y, _ = pump(e, 1.1, [("bulk", kRef, x), ("bulk", kLost, x), ("bulk", kAfter, x)], stall=(0.3, 0.45))
        c = e.counters()
        (oRef, _), (oAft, mAft) = offset(y, x, kRef), offset(y, x, kAfter)
        o = oAft - oRef
        check("stalled 150 ms: the samples it was late with are kept off the air", c["bulk_dropped"] > 0.1 * FS,
              f"{c['bulk_dropped']} samples dropped")
        slips = c["tx_underruns"] + c["rx_dev_overflows"]
        check("what it writes next lands on its own index (unless the radio reports the slip that moved it)",
              o == 0 or slips > 0, f"offset {o}" + (f", {slips} slips reported" if slips else ""))
        lost = y[kLost + oRef:kLost + oRef + x.size]
        check("the burst it was late with is not on the air (and counted)", c["bulk_lost"] >= 1 and float(np.max(np.abs(lost))) < 0.05,
              f"bursts lost {c['bulk_lost']}")
        st = e.stats()
        check("its lead grew (10 ms per lost burst, from the 30 ms floor)", st["bulk_target_ms"] >= 40, f"{st['bulk_target_ms']} ms")
        if slips:
            print(f"  (a slip at the radio while this PC was busy: underruns {c['tx_underruns']}, rx overflows "
                  f"{c['rx_dev_overflows']})")
        e.stop()
        e.close()
    finally:
        air.close()


def n5_rx_behind():
    print("5. a reader more than the receive ring behind")
    from wavelink import native_io
    air = Air(f"nio5x{os.getpid()}")
    try:
        e = native_io.Engine(f"fake:{air.name}/1", FS)
        e.start()
        out = np.empty(1 << 16, np.complex64)
        time.sleep(1.4)                                   # (the ring holds 1 s at 4 MS/s)
        got, firsts = 0, []
        t_end = time.time() + 0.5
        while time.time() < t_end:
            m = e.rx_read(out, 1, 0.005)
            if m > 0:
                firsts.append((int(e._first.value), m))
                got += m
        c = e.counters()
        cont = all(f2 == f1 + n1 for (f1, n1), (f2, _) in zip(firsts, firsts[1:])) and firsts[0][0] == 0
        check("the oldest samples are lost and counted", c["rx_overflows"] >= 1 and c["rx_lost_samples"] > 0.3 * FS,
              f"overflows {c['rx_overflows']}, lost {c['rx_lost_samples'] / FS:.2f} s")
        check("the reader gets zeros in their place: indices from 0, gap-free", cont, f"{got / FS:.2f} s read in {len(firsts)} reads")
        e.stop()
        e.close()
    finally:
        air.close()


def n6_stations():
    print(f"6. two stations with --native-io on the fake air (air speed {SPEED})")
    sys.path.insert(0, os.getcwd())
    from tests.radio.test_fake_antsdr import Lab, send_text, wait_done
    lab = Lab((1, 2), seed=37, speed=SPEED, extra={1: ("--native-io",), 2: ("--native-io",)}, stagger=1.0)
    stop = threading.Event()
    try:
        ok = lab.wait(lambda: lab.one_network(), 60)
        check("one network", ok, f"{lab.roles()}")
        r = lab.st[1].radio() or {}
        nat = (r.get("radio") or {}).get("native_io")
        check("the flowgraph's radio blocks are the native engine's", bool(nat),
              f"{nat and {k: nat.get(k) for k in ('tx_n', 'k_tx', 'tx_queue_ms', 'rt_tx', 'rt_rx')}}")
        u1, u2 = send_text(lab.st[1], 2, "hello from 1"), send_text(lab.st[2], 1, "hello from 2")
        d1, d2 = wait_done(lab, lab.st[1], [u1], 40)[u1], wait_done(lab, lab.st[2], [u2], 40)[u2]
        check("a message each way", d1.get("status") in ("delivered", "read") and d2.get("status") in ("delivered", "read"),
              f"{d1.get('status')}, {d2.get('status')}")
        s1, s2 = lab.st[1], lab.st[2]

        def room(s, rid):
            return next((x for x in s.get("/api/gc")["rooms"] if x["r"] == rid), None)
        rid = s1.post("/api/gc", {"a": "create", "game": "race", "players": [2], "o": {"laps": 5}})["r"]
        lab.wait(lambda: room(s2, rid) is not None, 30)
        s2.post("/api/gc", {"a": "answer", "r": rid, "ok": True})
        synced = lab.wait(lambda: any((room(s1, rid)["sync"] or {}).get(k) for k in ("2", 2)), 90)

        def start():
            try:
                s1.post("/api/gc", {"a": "start", "r": rid})
                return True
            except OSError:                       # (the host refuses until every player's clock is synced)
                return False
        started = lab.wait(start, 60, poll=1.0)
        playing = lab.wait(lambda: all((room(s, rid) or {}).get("state") == "playing" for s in (s1, s2)), 30)
        check("a race starts", synced and started and playing, f"synced {synced}, started {started}, playing {playing}")

        def drive(s):                              # (as the browser: the car's state in the host's game time)
            r0 = room(s, rid) or {}
            seat, t0 = r0.get("me_seat") or 0, r0.get("t0") or 0
            th, tw = s.get(f"/api/gc/clock?r={rid}")["t"], time.monotonic()
            while not stop.is_set():
                tg = th + (time.monotonic() - tw) - t0
                a = 0.3 * tg + seat
                st = dict(t=tg * 1000, x=1500 + 900 * np.cos(a), y=1200 + 700 * np.sin(a), h=a + np.pi / 2,
                          vx=-270 * np.sin(a), vy=210 * np.cos(a), w=0.3, d=max(0.0, 250 * tg), fl=0, it=0)
                try:
                    ans = s.post("/api/gc/race", {"r": rid, "s": st, "ev": []})
                    if ans.get("t") is not None:
                        th, tw = ans["t"], time.monotonic()
                except (OSError, ValueError, KeyError, TypeError):
                    pass
                time.sleep(1 / 30)
        f0 = lab.faults()
        for s in (s1, s2):
            threading.Thread(target=drive, args=(s,), daemon=True).start()
        lab.run(15.0)
        lt = {i: ((s.radio() or {}).get("radio") or {}).get("late_tx") or {} for i, s in ((1, s1), (2, s2))}
        st = {i: s.get(f"/api/gc/stats?r={rid}&w=10") for i, s in ((1, s1), (2, s2))}
        rates = {i: [round(((v.get("win") or v).get("rate") or 0), 1) for v in (x.get("rx") or {}).values()] for i, x in st.items()}
        check("car updates go straight into the engine", all(v.get("native", 0) > 20 for v in lt.values()),
              f"{ {i: (v.get('native'), v.get('late')) for i, v in lt.items()} } (sent, missed)")
        ages = {i: [round(((v.get("win") or v).get("age_med") or 0) * 1e3) for v in (x.get("rx") or {}).values()]
                for i, x in st.items()}
        heard = check("each station hears the other's car", all(r and r[0] > 3 * SPEED for r in rates.values()),
                      f"updates/s (wall) {rates}, age (ms) {ages}")
        if not heard:                              # (what each station's game mode was doing)
            for i, s in ((1, s1), (2, s2)):
                t = (s.radio() or {}).get("tdma") or {}
                print(f"    station {i}: game {({k: t.get(k) for k in ('game_mode', 'game_code_on', 'game_qam', 'cycle_ms')})}"
                      f" stats {st[i]}")
        f1 = lab.faults()
        under = {i: f1[i]["u"] - f0[i]["u"] for i in f1 if i in f0}
        nat = {i: ((s.radio() or {}).get("radio") or {}).get("native_io") or {} for i, s in ((1, s1), (2, s2))}
        diag = {i: {k: v.get(k) for k in ("lock_wait_max_us", "tx_queue_min", "tx_gap_max_us", "tx_underruns")}
                for i, v in nat.items()}
        # (the fake air is a process too, and on a PC with 2 cores it sometimes stalls long enough for one;
        # a TX thread that can't keep up gives dozens)
        check("no more than a stray underrun during the race (at most 1 per station in 15 s)",
              all(v <= 1 for v in under.values()), f"{under}; {diag}")
    finally:
        stop.set()
        lab.close()


TESTS = {1: n1_build, 2: n2_shaping, 3: n3_timing, 4: n4_behind, 5: n5_rx_behind, 6: n6_stations}


def main():
    nums = [int(a) for a in sys.argv[1:] if a.isdigit() and int(a) in TESTS] or list(TESTS)
    t0 = time.time()
    for k in nums:
        t1 = time.time()
        try:
            TESTS[k]()
        except Exception as e:  # noqa: BLE001 - one broken test must not hide the others
            import traceback
            traceback.print_exc()
            check(f"test {k} ran", False, repr(e))
        print(f"    ({time.time() - t1:.0f} s)")
    print(f"\n{sum(RESULTS)}/{len(RESULTS)} checks passed ({time.time() - t0:.0f} s)")
    sys.exit(0 if all(RESULTS) else 1)


if __name__ == "__main__":
    main()
