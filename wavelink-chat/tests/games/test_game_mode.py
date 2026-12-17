"""Game mode (TD-CDMA, while a Slot Rush race is on): every slot is a header + one car update, and the cycle
is not padded to the 100 ms minimum - so each car updates about twice as often.  Simulated air, three
stations.

    python3 -m tests.games.test_game_mode
"""
import threading
import time

from tests.games.test_games import make_stations, run_race, wait
from wavelink.config import BROADCAST_ADDR

results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(f"  {'ok  ' if ok else 'FAIL'} {name}" + (f": {detail}" if detail else ""))


def cycles(nodes):
    return {nd.addr: round(nd.mac.tdma.cycle_ms() or 0, 2) for nd in nodes}


def heard(nodes, rid):
    """Car updates each station has heard so far (all other cars)."""
    return {nd.addr: sum(v.get("seqs", 0) for v in (nd.hub.race_stats(rid).get("rx") or {}).values()) for nd in nodes}


def main():
    air, nodes, tmp = make_stations(3, 25.0)
    lead = next(nd for nd in nodes if nd.mac.tdma.role == "lead")
    print(f"three stations on the simulated air, the lead is station {lead.addr}")
    out = {}
    received = {nd.addr: set() for nd in nodes}
    for nd in nodes:
        def capture(src, dst, blob, frame, addr=nd.addr, handle=nd.mac.on_datagram):
            if dst == BROADCAST_ADDR:
                received[addr].add(frame.code_idx)
            handle(src, dst, blob, frame)
        nd.mac.on_datagram = capture
    try:
        c0 = cycles(nodes)
        check("before the race: the normal cycle (padded to 100 ms)", all(99 <= c <= 101 for c in c0.values()), f"{c0} ms")

        th = threading.Thread(target=lambda: out.update(run_race(nodes, 40.0, finish_at={0: 36, 1: 37, 2: 38})),
                              daemon=True)
        th.start()
        assert wait(lambda: any(r["g"] == "race" and r["state"] == "playing" for r in nodes[0].hub.rooms.values()), 60)
        rid = next(r for r, room in nodes[0].hub.rooms.items() if room["g"] == "race")
        ok = wait(lambda: all(nd.mac.tdma.status()["game"] for nd in nodes)
                  and all(0 < c < 90 for c in cycles(nodes).values())
                  and all(codes == {5} for codes in received.values()), 30)
        cyc = cycles(nodes)
        racing = lead.mac.tdma.status()["racing"]
        check("in the race: game mode on every station, car updates beside the header on code 5, a shorter cycle",
              ok, f"cycle {cyc} ms, the lead sees racers {racing}")
        plan = lead.mac.tdma.tl.plan(lead.mac.tdma.next_n).describe()
        print("     plan: " + ", ".join(f"{'join' if d['owner'] == 0 else 'st ' + str(d['owner'])} {d['len_ms']:.2f} ms"
                                       for d in plan))

        # car updates per second of air (the simulator may run slower than real time)
        a0, h0 = lead.radio.now(), heard(nodes, rid)
        time.sleep(6)
        a1, h1 = lead.radio.now(), heard(nodes, rid)
        per_car = {a: round((h1[a] - h0[a]) / 2 / (a1 - a0), 1) for a in h0}
        want = 1000 / max(cyc.values())
        check(f"each car updates about once per cycle ({want:.1f}/s of air, was 10)",
              all(r >= 0.85 * want for r in per_car.values()), f"per car, at each station: {per_car}/s")

        # a short message still gets through beside the car updates
        rec = nodes[1].send(f"u:{nodes[2].addr}", "text", b"gg", text="gg")
        ok = wait(lambda: nodes[1].messages[rec["uid"]]["status"] in ("delivered", "read"), 30)
        check("a short message during the race is delivered", ok, nodes[1].messages[rec["uid"]]["status"])

        # A relay can repeat the plan beside its car update.
        relay = nodes[2].mac.tdma
        relay._relay_sync_needed = lambda now: True
        a0, h0 = lead.radio.now(), heard(nodes, rid)
        r0, s0 = relay.stats.get("plan_relayed", 0), relay.stats.get("plan_relay_skipped", 0)
        time.sleep(4)
        a1, h1 = lead.radio.now(), heard(nodes, rid)
        del relay._relay_sync_needed
        per_car = {a: round((h1[a] - h0[a]) / 2 / (a1 - a0), 1) for a in h0}
        relayed = relay.stats.get("plan_relayed", 0) - r0
        skipped = relay.stats.get("plan_relay_skipped", 0) - s0
        check("a station that must repeat the lead's plan still sends its car every cycle",
              all(r >= 0.85 * want for r in per_car.values()) and relayed > 0,
              f"car updates beside the header: plan repeated {relayed} times, "
              f"left out {skipped}; per car, at each station: {per_car}/s")

        # --game-mode off (the lead's switch): the normal plan comes back while the race goes on
        lead.mac.tdma.allow_game_mode = False
        ok = wait(lambda: all(99 <= c <= 101 for c in cycles(nodes).values())
                  and not any(nd.mac.tdma.status()["game"] for nd in nodes), 20)
        check("--game-mode off: back to the 100 ms cycle during the race", ok, f"{cycles(nodes)} ms")
        for codes in received.values():
            codes.clear()
        check("every receiver still hears cars only on code 5 with game mode off",
              wait(lambda: all(codes == {5} for codes in received.values()), 3), str(received))
        lead.mac.tdma.allow_game_mode = True
        ok = wait(lambda: all(0 < c < 90 for c in cycles(nodes).values()), 20)
        check("... and on again", ok, f"{cycles(nodes)} ms")

        th.join(timeout=120)
        check("the race: every event reached every station, none twice",
              out and not out.get("missing") and not out.get("dups"),
              f"{out.get('events')} events, missing {len(out.get('missing') or [])}, duplicates {out.get('dups')}")
        check("no car update used the ordinary broadcast code", all(v == {5} for v in received.values()))
        ok = wait(lambda: all(99 <= c <= 101 for c in cycles(nodes).values())
                  and not any(nd.mac.tdma.status()["game"] for nd in nodes), 30)
        check("after the race: game mode off, the normal cycle again", ok, f"{cycles(nodes)} ms")
    finally:
        for nd in nodes:
            nd.stop()
    ok = all(results)
    print(f"game mode: {'PASS' if ok else 'FAIL'} ({sum(results)}/{len(results)} checks)")
    raise SystemExit(0 if ok else 1)


if __name__ == "__main__":
    main()
