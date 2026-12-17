"""TD-CDMA transmit lead (wavelink.grc_phy.TxLead) and the run options that set it (--low-latency,
--tx-lead-min, --tx-lead-spare, --tx-buffer).

    python3 -m tests.radio.test_tx_lead

The flowgraph is modelled by how long each burst takes from being handed over to reaching the Burst
Combiner (README: 62 ms idle, 70-102 ms loaded).  Bursts are handed over 20 times a second at the lead of
that moment; one whose way takes longer than that lead misses its start chip (late, dropped); its transit
is known when it arrives.
"""
import argparse
import collections
import time
import types

import numpy as np

from wavelink.__main__ import add_phy_args, set_tx_lead
from wavelink.grc_phy import CombinerCore, GrcPhyRadio, TxLead

results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(f"  {'ok  ' if ok else 'FAIL'} {name}" + (f": {detail}" if detail else ""))


def run(lead: TxLead, transit, seconds, start=0.0, per_s=20, measured=True, trace=None):
    """Hand over per_s bursts a second for `seconds` s; transit(t) s each.  measured=False: the old rule,
    steered only by the combiner's smallest slack over its last 64 bursts.  Returns the late bursts."""
    late, pending, slack = 0, [], collections.deque(maxlen=64)
    now, next_tick, end = start, int(start) + 1, start + seconds
    while now < end - 1e-9:
        for a in [p for p in pending if p[0] <= now]:
            pending.remove(a)
            slack.append(a[2] - a[1])
            if measured:
                lead.transit(a[1], a[0])
        if now >= next_tick - 1e-9:
            lead.tick(now, late, min(slack) if slack and not measured else None)
            next_tick += 1
            if trace is not None:
                trace.append(lead.s)
        tr = transit(now) if callable(transit) else transit
        if tr > lead.s:
            late += 1
        pending.append((now + tr, tr, lead.s))
        now = round(now + 1.0 / per_s, 9)
    return late


def ms(x):
    return round(x * 1e3, 1)


def main():
    print("1. the lead follows the slowest burst's way to the combiner")
    d = TxLead(0.12, 0.08)
    run(d, 0.062, 60)
    check("the old lead (--tx-lead-min 120 --tx-lead-spare 80), idle (62 ms): transit + 80 ms spare", ms(d.s) == 142, f"{ms(d.s)} ms")
    d = TxLead(0.12, 0.08)
    run(d, 0.102, 60)
    check("the old lead, loaded (102 ms): stays at 150 ms (48 ms to spare is enough)", ms(d.s) == 150, f"{ms(d.s)} ms")
    low = TxLead(TxLead.LOW_FLOOR, TxLead.LOW_SPARE)
    late = run(low, 0.062, 60)
    check("the default (= --low-latency), idle: transit + 30 ms, nothing late", ms(low.s) == 92 and late == 0,
          f"{ms(low.s)} ms, {late} late")
    low = TxLead(TxLead.LOW_FLOOR, TxLead.LOW_SPARE)
    late = run(low, 0.102, 60)
    check("the default, loaded: transit + 30 ms, nothing late", ms(low.s) == 132 and late == 0,
          f"{ms(low.s)} ms")

    print("2. a file transfer starts: the way to the combiner goes from 62 to 102 ms")
    step = lambda t: 0.062 if t < 60 else 0.102                     # noqa: E731
    new, tr_new = TxLead(TxLead.LOW_FLOOR, TxLead.LOW_SPARE), []
    late_new = run(new, step, 90, trace=tr_new)
    old, tr_old = TxLead(TxLead.LOW_FLOOR, TxLead.LOW_SPARE), []
    late_old = run(old, step, 90, measured=False, trace=tr_old)
    check("measured transits: only the bursts already on their way miss their slot, the lead jumps once",
          late_new <= 3 and ms(max(tr_new[60:])) == 132 == ms(tr_new[-1]),
          f"{late_new} late, lead {ms(max(tr_new[60:]))} ms at most, {ms(tr_new[-1])} ms 30 s later")
    print(f"     (the old rule at the same 30 ms spare: {late_old} late, the lead overshoots to "
          f"{ms(max(tr_old[60:]))} ms and is {ms(tr_old[-1])} ms 30 s later)")
    check("... and better than the old rule", late_new < late_old and max(tr_new[60:]) < max(tr_old[60:]))

    print("3. one slow burst (200 ms) in an idle flowgraph")
    low = TxLead(TxLead.LOW_FLOOR, TxLead.LOW_SPARE)
    trace = []
    late = run(low, lambda t: 0.2 if abs(t - 60) < 1e-6 else 0.062, 100, trace=trace)
    check("that one is late; the lead jumps to 230 ms, holds 5 s, then comes back down 5 ms a second",
          late == 1 and ms(trace[64]) >= 229 and ms(trace[-1]) <= 92, f"{late} late, {ms(trace[64])} ms at 65 s, "
          f"{ms(trace[-1])} ms at 100 s")

    print("4. limits and the old rule")
    low, d = TxLead(), TxLead(0.12, 0.08)
    run(low, 0.002, 40)
    run(d, 0.002, 40)
    check("never below the floor: 40 ms by default, 120 ms with --tx-lead-min 120", ms(low.s) == 40 and ms(d.s) == 120,
          f"{ms(low.s)} / {ms(d.s)} ms")
    d = TxLead()
    run(d, 0.6, 10)
    check("never above 450 ms", ms(d.s) == 450, f"{ms(d.s)} ms")
    x = TxLead(spare=0.0)
    check("a spare under the 15 ms 'too close' line is raised above it", x.spare > TxLead.TIGHT, f"{ms(x.spare)} ms")
    x = TxLead(floor=0.2)
    check("a floor above the start lifts the lead to it", ms(x.s) == 200, f"{ms(x.s)} ms")
    x = TxLead(0.12, 0.08)
    for k in range(10):
        x.tick(float(k), 0, 0.2)
    check("no transits measured: the combiner's slack steers it (5 ms less a second above the spare)",
          ms(x.s) == 120, f"{ms(x.s)} ms")
    x.tick(11.0, 3, 0.2)
    check("... and 30 ms more after late bursts", ms(x.s) == 150, f"{ms(x.s)} ms")
    x = TxLead()
    x.transit(0.05, 0.0)
    x.tick(1.0, 2)
    check("late bursts that no measured transit explains: 30 ms more too", ms(x.s) == 180, f"{ms(x.s)} ms")

    print("5. the radio measures each burst's way: handed over (send_at) -> reached the combiner")
    core = CombinerCore(2e6, 65536, 4e6)
    r = GrcPhyRadio.__new__(GrcPhyRadio)
    r.reg = {"mac_tx": types.SimpleNamespace(submit=lambda *a, **k: None), "combiner": core}
    r.cfg = types.SimpleNamespace(samp_rate=4e6, sps=2)
    r.counters = collections.Counter()
    r._burst_chips = lambda n, mod: 1000
    r.lead, r._lead_checked, r._sent = TxLead(), time.monotonic(), collections.OrderedDict()
    k = r.tx_count() + r.tx_lead()
    r.send_at(0, b"x" * 40, "qpsk-1/2", k)
    r.send_at(3, b"y" * 900, "64qam", k)
    check("send_at notes where the combiner was", len(r._sent) == 2, str(list(r._sent.items())))
    core.mixer.sample_count += int(0.02 * 2e6)
    core.push(0, np.zeros(1000, np.complex64), at=k // 2)          # the small one: 20 ms
    core.mixer.sample_count += int(0.12 * 2e6)
    core.push(3, np.zeros(1000, np.complex64), at=k // 2)          # the big one, same start chip: 140 ms
    r.tx_lead()
    now = time.monotonic()
    check("each arrival gives a transit, matched by start chip and code",
          ms(r.lead.slowest(now)) == 140 and ms(r.lead.slowest(now, small=True)) == 20,
          f"slowest {ms(r.lead.slowest(now))} ms, small ones {ms(r.lead.slowest(now, small=True))} ms")
    check("140 ms is within 15 ms of the 150 ms lead: it jumps to 140 + 30 at once", ms(r.lead.s) == 170,
          f"{ms(r.lead.s)} ms")

    print("6. the options")
    p = argparse.ArgumentParser()
    add_phy_args(p)

    def opts(*argv):
        a = p.parse_args(list(argv))
        rad = types.SimpleNamespace(lead=TxLead(), cfg=types.SimpleNamespace(samp_rate=4e6))
        line = set_tx_lead(rad, a)
        return a.tx_buffer, ms(rad.lead.floor), ms(rad.lead.spare), line

    got = opts()
    check("default: TX buffer 65536, lead 30 ms spare over 40 ms", got[:3] == (65536, 40, 30), str(got[:3]))
    got = opts("--low-latency")
    check("--low-latency: 30 ms spare over 40 ms, the TX buffer stays 65536", got[:3] == (65536, 40, 30),
          str(got[:3]))
    print("     " + got[3])
    got = opts("--low-latency", "--tx-buffer", "32768", "--tx-lead-spare", "50")
    check("explicit options win over --low-latency", got[:3] == (32768, 40, 50), str(got[:3]))
    got = opts("--tx-lead-min", "90")
    check("--tx-lead-min alone", got[:3] == (65536, 90, 30), str(got[:3]))
    got = opts("--tx-lead-min", "120", "--tx-lead-spare", "80")
    check("--tx-lead-min 120 --tx-lead-spare 80: the lead before 8 Dec 2026", got[:3] == (65536, 120, 80),
          str(got[:3]))

    ok = all(results)
    print(f"TX lead: {'PASS' if ok else 'FAIL'} ({sum(results)}/{len(results)} checks)")
    raise SystemExit(0 if ok else 1)


if __name__ == "__main__":
    main()
