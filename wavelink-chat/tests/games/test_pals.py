"""Element Pals (co-op puzzle platformer) over the simulated air, without a browser.

    python -m tests.games.test_pals

1. Binary codecs: state + events, world sync, rejects, world validation.
2. Room options: level and character validation, solo rooms, options surviving the radio.
3. Three encrypted TD-CDMA stations: invite, join, pick pals, clock sync, start; hero states and
   events between stations (x4 repeats delivered once); the host's world sync reaching the
   others (and only the host's); level clear reaching everyone; next level with another level;
   a spectator discovering the game read-only; solo start.
"""
import json
import os
import shutil
import sys
import tempfile
import time

from wavelink.config import PhyConfig
from wavelink.games import pals as PL
from wavelink.games.hub import GameHub
from wavelink.node import Node
from wavelink.radio_sim import SimAir

RESULTS = []


def check(name, cond, detail=""):
    RESULTS.append(bool(cond))
    print(f"{'  ok  ' if cond else ' FAIL '} {name}" + (f": {detail}" if detail != "" else ""))
    return bool(cond)


def wait(cond, timeout=12.0, step=0.05):
    t_end = time.time() + timeout
    while time.time() < t_end:
        if cond():
            return True
        time.sleep(step)
    return False


def make_stations(n=3, ebn0=28, key="pals-secret", seed=21):
    cfg = PhyConfig.from_profile("fast")
    air = SimAir(cfg, ebn0_db=ebn0, seed=seed)
    tmp = tempfile.mkdtemp(prefix="pals-test-")
    nodes = []
    for i in range(1, n + 1):
        r = air.add_node(i)
        nodes.append(Node(r, i, ["Alice", "Bob", "Carol", "Dave"][i - 1], os.path.join(tmp, f"n{i}"), key,
                          mode="sim", log=lambda *a: None, mac="tdcdma"))
    for nd in nodes:
        nd.start()
    if not wait(lambda: all(sum(c.get("online", False) for c in nd.contacts.values()) == n - 1 for nd in nodes), 25.0):
        raise RuntimeError("stations did not discover each other on the simulated air")
    return air, nodes, tmp


# ============================================================================ 1. codecs
def part1_codecs():
    print("1. Element Pals binary codecs")
    res = PL.smoke_verify()
    check("29-byte state header, 8-byte events, world sync round trips", res["head_bytes"] == 29
          and res["ev_bytes"] == 37 and res["world_bytes"] == 24 + 7 + 5, res)
    r3 = b"\x01\x02\x03"
    good = PL.pack_state(r3, 1, 5, 100, {"x": 10, "y": 20, "char": 2})
    check("state with a bad character id is rejected", PL.unpack_state(good[:11] + b"\x09" + good[12:]) is None)
    check("truncated state is rejected", PL.unpack_state(good[:-1]) is None)
    check("state with a wrong event count is rejected", PL.unpack_state(good[:-1] + b"\x02") is None)
    w = PL.pack_world(r3, {"level": 3, "nbody": 2, "crates": [{"id": 1, "x": 5, "y": 6, "vx": 0}]})
    check("world with a bad level is rejected", PL.unpack_world(w[:4] + b"\x09" + w[5:]) is None)
    check("truncated world is rejected", PL.unpack_world(w[:-2]) is None)
    pos = PL.unpack_state(PL.pack_state(r3, 0, 1, 0, {"x": -5000.25, "y": 8000.0}))["state"]
    check("positions keep 0.25 px precision over +-8000 px", pos["x"] == -5000.25 and pos["y"] == 8000.0, pos)
    check("clean_world rejects NaN, bad ids and wrong types",
          PL.clean_world({"kx": float("nan")}) is None
          and PL.clean_world({"crates": [{"id": 999, "x": 1, "y": 1}]}) is None
          and PL.clean_world({"level": "3"}) is None
          and PL.clean_world({"gates": -1}) is None)
    cw = PL.clean_world({"level": 7, "nbody": 4, "key": 2, "kx": 1.234, "ky": 5, "gates": 6, "t": 50,
                         "crates": [{"id": 0, "x": 1, "y": 2, "vx": 3}] * 9, "lifts": [{"id": 0, "x": 1, "y": 2}]})
    check("clean_world keeps valid fields and caps crates at 6",
          cw is not None and len(cw["crates"]) == 6 and cw["level"] == 7 and cw["kx"] == 1.23, cw and cw["level"])


# ============================================================================ 2 + 3. over the air
def part2_air():
    print("2. Element Pals over the simulated air (3 stations, AES-256-GCM, TD-CDMA)")
    air, nodes, tmp = make_stations(3)
    alice, bob, carol = nodes
    try:
        # ---- option validation
        for bad in ({"level": 8}, {"level": -1}, {"level": "2"}, {"char": 4}, {"char": True}):
            try:
                alice.hub.create("pals", [bob.addr], bad)
                ok = False
            except ValueError:
                ok = True
            check(f"create refuses {bad}", ok)

        # ---- room with Bob; Carol stays out (she will spectate)
        rid = alice.hub.create("pals", [bob.addr], {"level": 6, "char": 2})
        room_a = alice.hub.rooms[rid]
        check("host's pal and a different default for the guest",
              room_a["o"]["chars"] == {"1": 2, "2": 0} and room_a["o"]["level"] == 6, room_a["o"])
        check("invitation with level 6 reaches Bob (level survives the radio)",
              wait(lambda: rid in bob.hub.rooms, 8.0) and bob.hub.rooms[rid]["o"].get("level") == 6,
              bob.hub.rooms.get(rid, {}).get("o"))
        bob.hub.answer(rid, True)
        check("Bob joins and syncs his clock",
              wait(lambda: room_a["st"][bob.addr] == "joined" and room_a["sync"].get(bob.addr), 12.0))
        bob.hub.set_char(rid, 3)
        check("Bob's pal choice reaches the host",
              wait(lambda: room_a["o"]["chars"].get("2") == 3, 8.0), room_a["o"]["chars"])
        try:
            bob.hub.set_char(rid, 4)
            ok = False
        except ValueError:
            ok = True
        check("pal 4 (does not exist) is refused", ok)
        alice.hub.set_opts(rid, {"level": 7})
        check("host's level change reaches Bob's lobby",
              wait(lambda: bob.hub.rooms[rid]["o"].get("level") == 7, 8.0))
        try:
            bob.hub.set_opts(rid, {"level": 1})
            ok = False
        except ValueError:
            ok = True
        check("only the host changes the level", ok)

        alice.hub.start_game(rid)
        check("Bob's station starts the same level 7 with the same seed",
              wait(lambda: bob.hub.rooms[rid]["state"] == "playing", 8.0)
              and bob.hub.rooms[rid]["biome"] == 7 == room_a["biome"]
              and bob.hub.rooms[rid]["seed"] == room_a["seed"],
              (bob.hub.rooms[rid].get("biome"), room_a["biome"]))
        check("snapshot lists the 4 pals and 8 levels",
              len(alice.hub.snapshot()["pals_chars"]) == 4 and len(alice.hub.snapshot()["pals_levels"]) == 8)

        qa, qb, qc = alice.subscribe(), bob.subscribe(), carol.subscribe()
        got = {"a": [], "b": [], "c": []}

        def drain():
            for q, tag in ((qa, "a"), (qb, "b"), (qc, "c")):
                while not q.empty():
                    m = json.loads(q.get_nowait())
                    if m["data"] and isinstance(m["data"], dict) and m["data"].get("r") in (rid, solo.get("r")):
                        got[tag].append((m["ev"], m["data"]))
            return True

        solo = {}

        # ---- Carol finds the game in Live Now and watches
        check("Carol discovers the game in Live Now with its level",
              wait(lambda: any(x["r"] == rid and x.get("level") == 7 for x in carol.hub.snapshot()["live"]), 12.0),
              [(x["r"], x.get("level")) for x in carol.hub.snapshot()["live"]])
        carol.hub.watch(rid)
        check("a spectator cannot post a hero state", carol.hub.pals_post(rid, {"x": 1, "y": 2}) is False)

        # ---- states + events
        alice.hub.pals_post(rid, {"t": 100, "x": 96.0, "y": 300.0, "vx": 0, "vy": 0, "char": 2, "flags": 1},
                            events=[{"seq": 11, "k": "power", "x": 120.0, "y": 300.0, "v1": 2, "v2": 0}],
                            world={"level": 7, "nbody": 2, "key": 255, "kx": 400.0, "ky": 200.0, "gates": 1,
                                   "t": 100, "crates": [{"id": 0, "x": 300.0, "y": 320.0, "vx": 0.0}],
                                   "lifts": [{"id": 0, "x": 600.0, "y": 280.0}]})
        bob.hub.pals_post(rid, {"t": 120, "x": 160.0, "y": 300.0, "char": 3, "flags": 1},
                          events=[{"seq": 4, "k": "emote", "x": 160.0, "y": 300.0, "v1": 1}],
                          world={"level": 7, "nbody": 2, "gates": 255, "t": 999})   # (not the host: ignored)

        def b_has_power():
            drain()
            return any(ev == "pals" and d["s"] == 0 and any(e["k"] == "power" and e["seq"] == 11 for e in d["ev"])
                       for ev, d in got["b"])
        check("Bob hears Alice's hero and her power event", wait(b_has_power, 10.0))
        check("Alice hears Bob's hero",
              wait(lambda: drain() and any(ev == "pals" and d["s"] == 1 and d["state"]["char"] == 3
                                           for ev, d in got["a"]), 10.0))
        check("Bob receives the host's world sync (crate, lift, gates)",
              wait(lambda: drain() and any(ev == "palsworld" and d["gates"] == 1 and d["crates"][0]["x"] == 300.0
                                           and d["lifts"][0]["y"] == 280.0 for ev, d in got["b"]), 10.0))
        time.sleep(1.2)                                             # all 4 repeats on the air
        drain()
        n_power = sum(1 for ev, d in got["b"] if ev == "pals" for e in d["ev"] if e["k"] == "power" and e["seq"] == 11)
        check("the power event repeated 4x reaches Bob once", n_power == 1, n_power)
        check("a world sync from a non-host is never sent or accepted",
              not any(ev == "palsworld" and d["gates"] == 255 for ev, d in got["a"] + got["b"] + got["c"])
              and bob.hub.stats.get("pals_world_tx", 0) == 0)
        check("the spectator receives states and the world sync read-only",
              any(ev == "pals" for ev, _ in got["c"]) and any(ev == "palsworld" for ev, _ in got["c"])
              and carol.hub.stats.get("pals_tx", 0) == 0)

        # ---- level clear
        fin = {"level": 7, "time_ms": 83500, "stars": 3,
               "res": [{"s": 0, "a": 1, "name": "Alice", "char": 2, "falls": 1},
                       {"s": 1, "a": 2, "name": "Bob", "char": 3, "falls": 0}]}
        bob.hub.pals_post(rid, {"x": 1, "y": 1}, finish=fin)          # (not the host: ignored)
        time.sleep(0.3)
        check("a guest cannot end the level", room_a["state"] == "playing")
        alice.hub.pals_post(rid, {"x": 1, "y": 1}, finish=fin)
        check("level clear reaches Bob reliably with time and stars",
              wait(lambda: bob.hub.rooms[rid]["state"] == "over"
                   and (bob.hub.rooms[rid]["results"] or {}).get("stars") == 3, 8.0),
              bob.hub.rooms[rid].get("results"))
        check("results are cleaned (level name, falls)",
              room_a["results"]["name"] == "Grand Finale" and room_a["results"]["res"][0]["falls"] == 1)
        check("the spectator gets the result too",
              wait(lambda: drain() and any(ev == "palsover" for ev, _ in got["c"]), 10.0))

        # ---- next level, picked by the host (all levels unlocked)
        alice.hub.start_game(rid, {"level": 0})
        check("next level (level 1 after level 8) starts on both stations as round 2",
              wait(lambda: bob.hub.rooms[rid]["n"] == 2 and bob.hub.rooms[rid]["state"] == "playing"
                   and bob.hub.rooms[rid]["biome"] == 0, 8.0),
              (bob.hub.rooms[rid]["n"], bob.hub.rooms[rid]["biome"]))
        # ---- the host restarts / switches level in the middle of one (the in-game Levels menu)
        try:
            alice.hub.start_game(rid, {"level": 4})
            ok = True
        except ValueError as e:
            ok = str(e)
        check("the host can switch level mid-level (round 3, level 5 on Bob)",
              ok is True and wait(lambda: bob.hub.rooms[rid]["n"] == 3 and bob.hub.rooms[rid]["state"] == "playing"
                                  and bob.hub.rooms[rid]["biome"] == 4, 8.0),
              (ok, bob.hub.rooms[rid]["n"], bob.hub.rooms[rid]["biome"]))
        try:
            bob.hub.start_game(rid, {"level": 1})
            ok = False
        except ValueError:
            ok = True
        check("a guest cannot restart the level", ok)
        try:
            alice.hub.pals_post(rid, {"x": 1, "y": 1}, finish={"level": 0, "stars": 2, "res": []})
            alice.hub.start_game(rid, {"level": 9})
            ok = False
        except ValueError:
            ok = True
        check("a level outside 1-8 is refused", ok)
        alice.hub.leave(rid)
        check("Bob is told when the host closes the room",
              wait(lambda: bob.hub.rooms[rid]["state"] == "closed", 8.0))
        carol.hub.unwatch(rid)

        # ---- solo
        srid = alice.hub.create("pals", [], {"level": 2, "char": 1})
        solo["r"] = srid
        alice.hub.start_game(srid)
        sr = alice.hub.rooms[srid]
        check("solo room starts at once with 1 player", sr["state"] == "playing" and sr["players"] == [alice.addr]
              and sr["biome"] == 2)
        ok = alice.hub.pals_post(srid, {"t": 10, "x": 50, "y": 60, "char": 1, "bx": 80, "by": 60, "bchar": 2, "bflags": 1},
                                 world={"level": 2, "nbody": 2, "t": 10})
        check("solo hero + buddy state accepted", ok)
        check("Carol discovers the solo game",
              wait(lambda: any(x["r"] == srid for x in carol.hub.snapshot()["live"]), 12.0))
        carol.hub.watch(srid)
        check("the spectator sees the solo buddy hero",
              wait(lambda: drain() and any(ev == "pals" and d["r"] == srid and d["state"]["bchar"] == 2
                                           and d["state"]["bx"] == 80 for ev, d in got["c"]), 10.0))
        alice.hub.leave(srid)
    finally:
        for nd in nodes:
            nd.stop()
        shutil.rmtree(tmp, ignore_errors=True)


def part3_hub_unit():
    print("3. Hub option cleaning (no radio)")

    class _Mac:
        tdma = None
        last_heard = {}

    class _Node:
        addr = 1
        name = "A"
        contacts = {}
        mac = _Mac()

        def publish(self, *a):
            pass

    hub = GameHub(_Node(), log=lambda *a: None)
    o = {"t": "lobby", "r": "abcdef", "g": "pals", "o": {"level": 5, "chars": {"1": 3, "2": 0}, "junk": 1}}
    seen = []
    hub._on_lobby = lambda src, oo: seen.append(oo)
    hub._handle(2, o)
    check("radio cleaning keeps level and chars, drops unknown keys",
          seen and seen[0]["o"] == {"level": 5, "chars": {"1": 3, "2": 0}}, seen and seen[0]["o"])
    seen.clear()
    hub._handle(2, {"t": "lobby", "r": "abcdef", "g": "pals", "o": {"level": 12}})
    check("radio cleaning drops a level out of range", seen and "level" not in seen[0]["o"])
    seen.clear()
    hub._handle(2, {"t": "lobby", "r": "abcdef", "g": "pals", "o": {"chars": {"1": 4}}})
    check("a Lyoko warrior outside the four pals is rejected", seen and "chars" not in seen[0]["o"])
    seen.clear()
    hub._on_start = lambda src, oo: seen.append(oo)
    hub._handle(2, {"t": "start", "r": "abcdef", "g": "pals", "biome": 7, "o": {"level": 7}})
    check("an Element Pals start keeps biome 7 (= level 8)", seen and seen[0].get("biome") == 7)


def main():
    t0 = time.time()
    part1_codecs()
    part3_hub_unit()
    part2_air()
    n_ok = sum(RESULTS)
    print(f"\n{n_ok}/{len(RESULTS)} checks passed in {time.time() - t0:.1f} s")
    return 0 if n_ok == len(RESULTS) else 1


if __name__ == "__main__":
    sys.exit(main())
