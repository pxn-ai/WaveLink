"""Last One Standing over the radio, without a browser.

    python3 -m unittest tests.games.test_los          # the packet format, then a match on the simulated air

The match: three stations on the simulated air (TD-CDMA).  A stand-in for each station's game frame posts
its player's packed state 20 times a second and a few events a second (hits, loot taken), the way the game
does.  Checked: game mode comes on with every update beside the slot header on Walsh code 5, each player is
heard about once per cycle, every event reaches every other station exactly once, a death message arrives,
and the result ends the match on every station.
"""
import collections
import os
import random
import shutil
import threading
import time
import unittest

from wavelink.games import los as LS
from wavelink.games import race as R


class PacketTest(unittest.TestCase):
    def test_round_trip(self):
        body = bytes(range(19))
        evs = [(1, 7, b"\x01\x02\x03"), (2, 255, bytes(10))]
        pkt = LS.pack_state(b"\xab\xcd\xef", 2, 300, 123456, body, evs, lat=(12.4, 3.6))
        p = LS.unpack_state(pkt)
        self.assertEqual(p["rid"], b"\xab\xcd\xef")
        self.assertEqual((p["seat"], p["seq"], p["t"], p["b"]), (2, 300 & 0xFF, 123456, body))
        self.assertEqual([(e["k"], e["id"], e["p"]) for e in p["ev"]],
                         [(1, 7, b"\x01\x02\x03" + bytes(7)), (2, 255, bytes(10))])
        self.assertEqual(p["lat"], (12, 4))
        self.assertIsNone(LS.unpack_state(pkt[:20]))
        self.assertIsNone(LS.unpack_state(b"\x10" + pkt[1:]))

    def test_fits_a_game_mode_slot(self):
        # a game-mode slot keeps room for one Slot Rush car update: on foot (19 bytes) two events and the
        # latency trailer fit, driving (30 bytes) one event and the trailer
        self.assertEqual(LS.SLOT_BYTES, R.HEAD.size + R.SLOT_EVENTS * R.EVENT.size + R.LAT.size)
        for blen, n in ((19, 2), (30, 1)):
            self.assertEqual(LS.slot_events(blen), n)
            pkt = LS.pack_state(b"abc", 0, 0, 0, bytes(blen), [(1, 1, bytes(10))] * n, lat=(1, 1))
            self.assertLessEqual(len(pkt), LS.SLOT_BYTES)


class MatchTest(unittest.TestCase):
    def test_match_on_the_air(self):
        from tests.games.test_games import make_stations, room_lobby, wait
        air, nodes, tmp = make_stations(3, 25.0)
        self.addCleanup(shutil.rmtree, tmp, ignore_errors=True)
        for nd in nodes:
            self.addCleanup(nd.stop)
        host = nodes[0]
        rid = room_lobby(nodes, "los")
        self.assertTrue(wait(lambda: all(host.hub.rooms[rid]["sync"].get(nd.addr) for nd in nodes), 30),
                        "clock sync did not complete")
        host.hub.start_game(rid)
        self.assertTrue(wait(lambda: all(nd.hub.rooms[rid]["state"] == "playing" for nd in nodes), 10))
        room = host.hub.rooms[rid]
        seats = {nd.addr: room["players"].index(nd.addr) for nd in nodes}
        self.assertEqual(len({nd.hub.rooms[rid]["seed"] for nd in nodes}), 1, "every station has the seed")

        got = collections.defaultdict(list)        # (receiver, sender seat, event) -> times heard
        bodies = collections.defaultdict(int)      # (receiver, sender seat) -> bodies that matched the sender
        msgs, over = {}, {}
        lock = threading.Lock()

        def listener_for(nd):
            def fn(ev, data):
                if data.get("r") != rid if isinstance(data, dict) else True:
                    return
                with lock:
                    if ev == "los":
                        if bytes.fromhex(data["b"])[0] == data["s"]:
                            bodies[(nd.addr, data["s"])] += 1
                        for e in data["ev"]:
                            got[(nd.addr, data["s"], e["k"], e["p"])].append(time.time())
                    elif ev == "losmsg":
                        msgs[nd.addr] = data
                    elif ev == "losover":
                        over[nd.addr] = data["res"]
            return fn

        for nd in nodes:
            nd.hub.listeners.append(listener_for(nd))
        sent = collections.defaultdict(set)
        stop = threading.Event()

        def frame(nd):
            hub, seat = nd.hub, seats[nd.addr]
            rng = random.Random(seat)
            n, next_ev = 0, 1.0 + 0.3 * seat
            t0 = hub.rooms[rid]["t0"]
            while not stop.is_set():
                tg = hub.host_now(rid) - t0
                driving = int(tg) % 10 >= 7                       # 30-byte state while driving
                body = bytes([seat]) + os.urandom(29 if driving else 18)
                evs = []
                if tg > next_ev:                                  # about 4 events a second
                    n += 1
                    p = bytes([seat, n & 0xFF, n >> 8]) + os.urandom(7)
                    evs.append(dict(k=rng.choice((1, 2, 3)), id=n & 0xFF, p=p.hex()))
                    with lock:
                        sent[seat].add((evs[0]["k"], p.hex()))
                    next_ev = tg + rng.uniform(0.1, 0.4)
                self.assertTrue(hub.los_post(rid, max(0, tg * 1000), body.hex(), evs))
                time.sleep(0.05)

        threads = [threading.Thread(target=frame, args=(nd,), daemon=True) for nd in nodes]
        for th in threads:
            th.start()
        self.addCleanup(stop.set)
        lead = next(nd for nd in nodes if nd.mac.tdma.role == "lead")
        ok = wait(lambda: all(nd.mac.tdma.status()["game"] for nd in nodes)
                  and all(nd.mac.tdma.game_code_on for nd in nodes)
                  and all(0 < (nd.mac.tdma.cycle_ms() or 0) < 90 for nd in nodes), 40)
        cyc = max(nd.mac.tdma.cycle_ms() or 0 for nd in nodes)
        self.assertTrue(ok, f"game mode with updates beside the header on code 5 (cycle {cyc} ms)")

        def heard():
            return {nd.addr: sum(v["seqs"] for v in nd.hub.race_stats(rid)["rx"].values()) for nd in nodes}
        a0, h0 = lead.radio.now(), heard()
        time.sleep(8)
        a1, h1 = lead.radio.now(), heard()
        per_player = {a: round((h1[a] - h0[a]) / 2 / (a1 - a0), 1) for a in h0}
        want = 1000 / cyc
        print(f"\n  cycle {cyc:.1f} ms; player updates heard per second of air, at each station: {per_player} "
              f"(one per cycle is {want:.1f})")
        self.assertTrue(all(r >= 0.8 * want for r in per_player.values()), per_player)

        # a death goes to every player as a reliable message
        nodes[1].hub.los_msg(rid, dict(k="dead", by=0, crate=[[3, 1, 30]]))
        self.assertTrue(wait(lambda: nodes[0].addr in msgs and nodes[2].addr in msgs, 20))
        self.assertEqual(msgs[nodes[2].addr]["m"]["k"], "dead")
        self.assertEqual(msgs[nodes[2].addr]["s"], seats[nodes[1].addr])

        time.sleep(3)
        stop.set()
        for th in threads:
            th.join()
        time.sleep(2)                                  # the last events' repeats
        missing, dups, total = [], 0, 0
        for nd in nodes:
            for seat, evs in sent.items():
                if seat == seats[nd.addr]:
                    continue
                for k, p in evs:
                    total += 1
                    c = len(got.get((nd.addr, seat, k, p), []))
                    if c == 0:
                        missing.append((nd.addr, seat, k, p))
                    dups += max(0, c - 1)
        print(f"  {sum(map(len, sent.values()))} events sent, {total} deliveries expected: "
              f"missing {len(missing)}, duplicates {dups}")
        self.assertFalse(missing)
        self.assertEqual(dups, 0)
        for nd in nodes:
            for seat in seats.values():
                if seat != seats[nd.addr]:
                    self.assertGreater(bodies[(nd.addr, seat)], 0)

        # the result: a guest's frame reports it, the host ends the match everywhere
        res = [dict(s=seats[nodes[2].addr], place=1, kills=2), dict(s=seats[nodes[0].addr], place=2, kills=0),
               dict(s=seats[nodes[1].addr], place=3, kills=0)]
        nodes[2].hub.los_msg(rid, dict(k="end", res=res))
        self.assertTrue(wait(lambda: all(nd.hub.rooms[rid]["state"] == "over" for nd in nodes), 20))
        self.assertEqual([r["s"] for r in host.hub.rooms[rid]["results"]], [r["s"] for r in res])
        self.assertTrue(wait(lambda: len(over) == 3, 10), over)
        self.assertTrue(wait(lambda: not any(nd.mac.tdma.status()["game"] for nd in nodes), 30),
                        "game mode off after the match")


if __name__ == "__main__":
    unittest.main()
