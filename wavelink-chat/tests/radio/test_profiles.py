"""Speed-profile tests:  python -m tests.radio.test_profiles"""
import math
import time
import numpy as np

from wavelink.config import PhyConfig
from wavelink.modem import Modulator, Demodulator
from tests.radio.test_modem import channel, noise_for


def decode_cost(cfg, mod, m="bpsk"):
    """Receiver CPU for one maximum-size frame: detection, despreading, tracking, LDPC decoding."""
    x = mod.modulate(bytes(range(256)) * (cfg.max_phy_payload // 256), 3, m)
    x = np.concatenate([np.zeros(5000, np.complex64), x, np.zeros(8000, np.complex64)])
    rng = np.random.default_rng(0)
    x = x + 0.01 * (rng.standard_normal(x.size) + 1j * rng.standard_normal(x.size))
    best = 1e9
    for _ in range(3):
        got = []
        d = Demodulator(cfg, [3], on_frame=got.append)
        t = time.perf_counter()
        d.process(x.astype(np.complex64))
        best = min(best, time.perf_counter() - t)
        assert got, m
    return best, mod.burst_duration(cfg.max_phy_payload, m)


def sweep(cfg, mod, rng, ebn0s=(8, 10, 12), trials=8, m="bpsk"):
    res = []
    for eb in ebn0s:
        ok = 0
        for _ in range(trials):
            p = bytes(rng.integers(0, 256, cfg.max_phy_payload, dtype=np.uint8))
            x = mod.modulate(p, 3, m)
            rms = math.sqrt(np.mean(np.abs(x) ** 2))
            b = channel(x, cfg.samp_rate, cfo=rng.uniform(-12e3, 12e3), phase=rng.uniform(0, 6),
                        delay=int(rng.integers(100, 3000)), sco_ppm=20)
            b = np.concatenate([b, np.zeros(3000)])
            b = b + noise_for(cfg, eb, rms) / math.sqrt(2) * (rng.standard_normal(b.size) + 1j * rng.standard_normal(b.size))
            got = []
            d = Demodulator(cfg, [3, 0], on_frame=got.append)
            for i in range(0, b.size, 40000):
                d.process(b[i:i + 40000].astype(np.complex64))
            ok += any(g.payload == p for g in got)
        res.append(f"{eb} dB: {ok}/{trials}")
    return ", ".join(res)


def two_links(cfg, mod, rng, trials=6, m="bpsk", same_slot=False):
    """A 2nd equal-power burst on another code at the same time.  same_slot: from the same station,
    starting at the same chip (TD-CDMA); otherwise from another station at any code phase and
    carrier offset (spread ALOHA, which uses Gold codes)."""
    if not same_slot and cfg.codes != "gold":
        cfg = PhyConfig.from_profile(cfg.profile, codes="gold")
        mod = Modulator(cfg)
    ok = 0
    for _ in range(trials):
        pa = bytes(rng.integers(0, 256, cfg.max_phy_payload, dtype=np.uint8))
        pb = bytes(rng.integers(0, 256, cfg.max_phy_payload, dtype=np.uint8))
        xa, xb = mod.modulate(pa, 1, m), mod.modulate(pb, 2, m)
        rms = math.sqrt(np.mean(np.abs(xa) ** 2))
        a = channel(xa, cfg.samp_rate, cfo=2000, delay=500)
        if same_slot:
            b = channel(xb, cfg.samp_rate, cfo=2000, delay=500)
        else:
            b = channel(xb, cfg.samp_rate, cfo=-3000, delay=500 + int(rng.integers(10, 3000)))
        n = max(a.size, b.size) + 2000
        y = np.zeros(n, complex); y[:a.size] += a; y[:b.size] += b
        y += noise_for(cfg, 20, rms) / math.sqrt(2) * (rng.standard_normal(n) + 1j * rng.standard_normal(n))
        got = []
        d = Demodulator(cfg, [1, 0], on_frame=got.append)
        for i in range(0, n, 40000):
            d.process(y[i:i + 40000].astype(np.complex64))
        ok += any(g.payload == pa for g in got)
    return f"{ok}/{trials}"


def realtime(cfg, mod, rng, seconds=2.0, m="bpsk", es=18):
    """Back-to-back max-size frames for `seconds`: can one receiver keep up?"""
    frames, total = [], 0
    while total < seconds * cfg.samp_rate:
        p = bytes(rng.integers(0, 256, cfg.max_phy_payload, dtype=np.uint8))
        x = mod.modulate(p, 3, m)
        frames.append((p, x)); total += x.size
    sig = np.concatenate([x for _, x in frames])
    sig = channel(sig, cfg.samp_rate, cfo=4000, delay=777)
    rms = math.sqrt(np.mean(np.abs(frames[0][1]) ** 2))
    sig = (sig + noise_for(cfg, es, rms) / math.sqrt(2) * (rng.standard_normal(sig.size) + 1j * rng.standard_normal(sig.size))).astype(np.complex64)
    got = []
    d = Demodulator(cfg, [3, 0], on_frame=got.append)
    t = time.perf_counter()
    for i in range(0, sig.size, 32768):
        d.process(sig[i:i + 32768])
    cpu = time.perf_counter() - t
    ok = len({g.payload for g in got} & {p for p, _ in frames})
    air = sig.size / cfg.samp_rate
    return f"{ok}/{len(frames)} frames, {air:.1f} s of air decoded in {cpu:.1f} s CPU ({air/cpu:.1f}x real time)"


if __name__ == "__main__":
    import sys
    from wavelink.mac import MCS_BITS
    # noise_for() sets the per-symbol SNR (Es/N0) here: same symbol energy for every modulation
    PLAN = (("bpsk", (10, 12, 14)), ("qpsk", (12, 14, 16)), ("16qam", (18, 20, 22)),
            ("qpsk-1/2", (3, 4, 5)), ("qpsk-3/4", (5, 6, 7)), ("16qam-1/2", (8, 9, 10)),
            ("16qam-3/4", (11, 12, 13)), ("16qam-5/6", (12.5, 13.5, 14.5)),
            ("64qam-2/3", (14, 15, 16)), ("64qam-5/6", (17, 18, 19)), ("64qam", (25, 26, 27)))
    profiles = sys.argv[1:] or ("robust", "fast")
    for prof in profiles:
        cfg = PhyConfig.from_profile(prof)
        mod = Modulator(cfg)
        for m, eb in PLAN:
            rng = np.random.default_rng(3)
            dc, air = decode_cost(cfg, mod, m)
            hi = m.startswith("16qam")
            print(f"[{prof} {m}] {cfg.symbol_rate * MCS_BITS[m] / 1e3:.0f} kb/s, {cfg.max_phy_payload}-byte frames "
                  f"({air*1e3:.0f} ms on air), receive + decode {dc*1e3:.1f} ms")
            print(f"   Es/N0 sweep (CFO +/-12 kHz, 20 ppm clock): {sweep(cfg, mod, rng, eb, 6, m)}")
            print(f"   with a 2nd equal-power burst on another code (Es/N0 20 dB): from another station "
                  f"(spread ALOHA, Gold codes) {two_links(cfg, mod, rng, 4, m)}, in the same slot "
                  f"(TD-CDMA, {cfg.codes} codes) {two_links(cfg, mod, rng, 4, m, same_slot=True)}")
            es = {"16qam": 26, "64qam": 31}.get(m, 18) if "-" not in m else eb[-1] + 2
            print(f"   continuous traffic (Es/N0 {es} dB): {realtime(cfg, mod, rng, 1.5, m, es)}")
