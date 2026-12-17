"""Measure the project's LDPC code on an AWGN channel, for the README's LDPC section.

    python3 docs/readme/measure_ldpc.py          (from the repository root; about a minute on 4 cores)

Uses only the project's own code: wavelink/ldpc.py (encoder, max-log demapper, layered min-sum decoder) and
wavelink/modem.py (Gray-mapped constellations). Each point sends up to 150 random 1024-byte frames (one LDPC
codeword each) at one Es/N0 and stops early after 40 frame errors. A frame counts as delivered only if every byte
is right. Perfect synchronisation: this is the code and the demapper alone, not the whole receiver.
Writes docs/readme/data/ldpc_measured.json as rows [mcs, Es/N0 dB, frame error rate, mean iterations, frames].
"""
import json
import os
import sys
import time
from multiprocessing import Pool

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "wavelink-chat"))
from wavelink import ldpc, mac, modem  # noqa: E402

NB = 1024


def run(args):
    mcs, esn0, n = args
    mod, rate = modem.split_mcs(mcs)
    bps = modem.BITS_PER_SYM[mod]
    rng = np.random.default_rng(abs(hash((mcs, esn0))) % 2 ** 32)
    n0 = 10 ** (-esn0 / 10)
    pts = modem.POINTS[mod]
    errs = its = done = 0
    for _ in range(n):
        data = rng.integers(0, 256, NB, dtype=np.uint8).tobytes()
        c = ldpc.encode_frame(data, rate, bps)
        c2 = np.concatenate([c, np.zeros((-c.size) % bps, np.uint8)])
        s = pts[modem.bits_to_index(c2, mod)]
        y = s + np.sqrt(n0 / 2) * (rng.normal(size=s.size) + 1j * rng.normal(size=s.size))
        llr = ldpc.demap_maxlog(y.astype(np.complex64), pts, bps, n0)
        out, ok, it = ldpc.decode_frame(llr, NB, rate, bps)
        done += 1
        its += it
        errs += out != data
        if errs >= 40:
            break
    return mcs, esn0, errs / done, its / done, done


if __name__ == "__main__":
    jobs = []
    for m in mac.AUTO_LADDER + ["qpsk", "16qam"]:
        t = mac.MCS_THRESH[m]
        for e in np.arange(t - 9, t + 1.01, 0.5):
            if e >= -2:
                jobs.append((m, round(float(e), 2), 150))
    t0 = time.time()
    with Pool() as p:
        res = p.map(run, jobs, chunksize=1)
    out = os.path.join(ROOT, "docs", "readme", "data", "ldpc_measured.json")
    json.dump(res, open(out, "w"))
    print(len(res), "points in %.0fs" % (time.time() - t0), "->", out)
