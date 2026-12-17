"""Automated verification suite for Code Lyoko 3D game & netcode.

Tests:
  1. Binary codecs (`lyoko.py` 34B state header, 12B event records, 1 Hz Co-op monster sync)
  2. Simulated RF air with `--key` AES-256-GCM encryption:
     - PvP last warrior standing (warrior selection, x4 event deduplication, match finish + rematch)
     - Solo Co-op (1-player start) & multi-station Co-op monster sync
     - Read-only 3D Spectator discovery, live state/monster reception, 0-DGRAM isolation, non-seated rejection
  3. Playwright Desktop (1280x800) + Mobile (390x844 touch):
     - Zero external CDN requests, zero page errors, zero 404 console errors
     - Game Picker, XANA WebGL render & HUD, Spectator Follow/Orbit
     - Hybrid `.glb` loader (absent procedural fallback + live temporary valid `.glb` load)
     - Mobile touch controls (>= 44 px, auto-hide & input zeroing on Chat/Radio open)

Run:
    http_proxy="" https_proxy="" HTTP_PROXY="" HTTPS_PROXY="" \
        /Volumes/Pasan_s_SSD/radioconda/bin/python3 -m tests.games.test_lyoko
"""

import asyncio
import json
import os
import shutil
import socket
import struct
import sys
import tempfile
import threading
import time

from wavelink.config import PhyConfig
from wavelink.games import lyoko as L
from wavelink.node import Node
from wavelink.radio_sim import SimAir
from wavelink.web.server import serve

RESULTS = []


def check(name, cond, detail=""):
    RESULTS.append(bool(cond))
    tag = "  ok  " if cond else " FAIL "
    print(f"{tag} {name}" + (f": {detail}" if detail != "" else ""))
    return bool(cond)


def wait(cond, timeout=12.0, step=0.05):
    t_end = time.time() + timeout
    while time.time() < t_end:
        if cond():
            return True
        time.sleep(step)
    return False


def make_stations(n=3, ebn0=28, key="lyoko-secret-key", seed=11):
    cfg = PhyConfig.from_profile("fast")
    air = SimAir(cfg, ebn0_db=ebn0, seed=seed)
    tmp = tempfile.mkdtemp(prefix="lyoko-test-")
    nodes = []
    for i in range(1, n + 1):
        r = air.add_node(i)
        nd = Node(r, i, ["Alice", "Bob", "Carol", "Dave"][i - 1],
                  os.path.join(tmp, f"n{i}"), key, mode="sim", log=lambda *a: None, mac="tdcdma")
        nodes.append(nd)
    for nd in nodes:
        nd.start()
    ok = wait(lambda: all(sum(c.get("online", False) for c in nd.contacts.values()) == n - 1 for nd in nodes), 25.0)
    if not ok:
        for node in nodes:
            node.stop()
        shutil.rmtree(tmp,ignore_errors=True)
        raise RuntimeError("stations did not discover each other on simulated air")
    return air, nodes, tmp


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def build_minimal_glb() -> bytes:
    """Construct a valid minimal glTF 2.0 binary (.glb) containing one 3D triangle."""
    # 3 vertices * 3 floats = 36 bytes
    pos_bytes = struct.pack(
        "<9f",
        -0.5, 0.0, 0.0,
        0.5, 0.0, 0.0,
        0.0, 1.5, 0.0,
    )
    bin_pad = (4 - len(pos_bytes) % 4) % 4
    bin_chunk_data = pos_bytes + b"\x00" * bin_pad

    gltf = {
        "asset": {"version": "2.0"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": "TestTriangle"}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}}]}],
        "buffers": [{"byteLength": len(pos_bytes)}],
        "bufferViews": [{"buffer": 0, "byteOffset": 0, "byteLength": len(pos_bytes), "target": 34962}],
        "accessors": [{
            "bufferView": 0,
            "componentType": 5126,
            "count": 3,
            "type": "VEC3",
            "min": [-0.5, 0.0, 0.0],
            "max": [0.5, 1.5, 0.0],
        }],
    }
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_pad = (4 - len(json_bytes) % 4) % 4
    json_chunk_data = json_bytes + b" " * json_pad

    total_len = 12 + 8 + len(json_chunk_data) + 8 + len(bin_chunk_data)
    header = struct.pack("<III", 0x46546C67, 2, total_len)
    json_hdr = struct.pack("<II", len(json_chunk_data), 0x4E4F534A)
    bin_hdr = struct.pack("<II", len(bin_chunk_data), 0x004E4942)
    return header + json_hdr + json_chunk_data + bin_hdr + bin_chunk_data


# ============================================================================ 1. Binary Codecs
def part1_codecs():
    print("1. Code Lyoko binary codecs & sector resolver")
    res = L.smoke_verify()
    sector_key = dict(seq=15, k="sector_key", by=1, tgt=255, a=26., b=26., c=-46., v1=0, v2=0)
    decoded_key = L.unpack_state(L.pack_state(b"abc", 1, 4, 320, {}, [sector_key]))
    check("Sector 5 Key round trips through a normal event record", decoded_key["events"] == [sector_key])
    check("34-byte player state header + round-trip codecs pass",
          res["head_bytes"] == 34 and res["ev_bytes"] == 51 and res["mon_bytes"] == 32, res)
    check("resolve_sector keeps explicit 0..4 and maps 255 deterministically",
          L.resolve_sector(3, 999) == 3 and 0 <= L.resolve_sector(255, 123456) <= 4
          and L.resolve_sector(255, 123456) == L.resolve_sector(255, 123456))
    cast = {"seq": 49, "k": "mon_cast", "by": 254, "tgt": 33, "v1": 17, "v2": 1,
            "a": -51.0, "b": -2.1, "c": -67.0}
    received = L.unpack_state(L.pack_state(b"abc", 0, 12, 900, {}, [cast]))["events"][0]
    check("monster attack ID, target seat and world aim survive the radio codec",
          all(received[k] == v for k, v in cast.items() if k != "b") and abs(received["b"] - cast["b"]) < .02)
    for hp in (0, 1, 149, 150):
        for ping in (None, 123):
            decoded = L.unpack_state(L.pack_state(b"abc", 0, 1, 10, {"vehicle_hp": hp}, [cast], ping))
            assert decoded["state"]["vehicle_hp"] == hp and decoded["ping"] == ping
    for hp in (201, 255, 256, 273, 300):
        for ping in (None, 1234):
            packet = L.pack_state(b"abc", 0, 1, 500, {"hp":hp,"vehicle_hp":0}, [cast], ping)
            decoded = L.unpack_state(packet)
            assert decoded["state"]["hp"] == hp and decoded["ping"] == ping
    pkt_bad = b"\x20" + b"\x00" * 32 + bytes([L.MAX_EVENTS + 1])
    check("unpack_state rejects invalid event count", L.unpack_state(pkt_bad) is None)
    check("mission snapshot v2 (36 bytes + 8 per corrupted warrior) round-trips; v1 still decodes",
          res["mission_bytes"] == 14 + 36 + 8, res)
    for kind, fields in (("swap", {"by": 2, "tgt": 255, "v1": 9}), ("virt", {"by": 1, "tgt": 3, "v1": 1}),
                         ("sector_hold", {"by": 1, "tgt": 255, "v1": 1}),
                         ("sector_trip", {"by": 1, "tgt": 255, "v1": 2}),
                         ("edevirt", {"by": 254, "tgt": 2, "v1": 3})):
        ev = dict(seq=7, k=kind, a=-41.5, b=6.05, c=109.0, v2=0, **fields)
        got = L.unpack_state(L.pack_state(b"abc", 1, 3, 77, {}, [ev]))["events"][0]
        check(f"co-op lifecycle event '{kind}' survives the radio codec",
              all(got[k] == v for k, v in ev.items() if k not in ("a", "b", "c"))
              and all(abs(got[k] - ev[k]) < .01 for k in ("a", "b", "c")))
    full = dict.fromkeys(L.MISSION_AXES, -12.5)
    full.update(phase=3, target=1, age=300, hp=300, flags=7, ahp=0, aflags=0, diverted=1, used=0x1F, code=30,
                roster=[b for b in (0 | 3 << 3 | 0 << 5, 2 | 0 << 3 | 2 << 5, 3 | 0 << 3 | 7 << 5, 4 | 0 << 3 | 7 << 5)],
                converted=[{"c": c, "o": o, "x": 1.0 * c, "y": 0.0, "z": -1.0, "hp": 100} for c, o in ((0, 0), (2, 7), (3, 1), (4, 7))])
    pkt = L.pack_mon_sync(b"abc", 15, 0, 3, 999, 123456, [{"id": i + 1, "type": i % 8, "x": 0, "y": 0, "z": 0, "hp": 9}
                                                           for i in range(L.MAX_MONS)], full)
    check("largest co-op sync (10 monsters, 4 corrupted warriors, full roster) fits one 1024-byte frame and round-trips",
          len(pkt) == 14 + 90 + 36 + 32 and len(pkt) < 1024 and L.unpack_mon_sync(pkt)["mission"] == L.clean_mission(full),
          len(pkt))
    bad = dict(full, roster=[0xE7])                       # status 7 is not a roster state
    check("mission cleaner rejects malformed roster, duplicate corrupted warriors and unknown phases",
          L.clean_mission(bad) is None
          and L.clean_mission(dict(full, converted=full["converted"][:1] * 2)) is None
          and L.clean_mission(dict(full, phase=9)) is None)
    check("co-op warriors are unique; Aelita is kept for the AI ally when possible",
          L.unique_coop_chars([10, 11, 12], {"10": 0, "11": 0, "12": 0}) == {"10": 0, "11": 2, "12": 3})
    layouts = L.tower_layouts()
    check("every sector has surveyed co-op tower layouts", all(len(layouts.get(s, [])) >= 2 for s in range(5)),
          {k: len(v) for k, v in layouts.items()})
    prev, repeats = None, 0
    for seed in range(200):
        i = L.choose_layout(1, seed, prev)
        repeats += prev is not None and set(layouts[1][i]) == set(prev)
        prev = layouts[1][i]
    check("seeded layout choice never repeats the previous tower pair where alternatives exist",
          repeats == 0 and L.choose_layout(1, 42) == L.choose_layout(1, 42))

    key_run = dict(scenario="KEY_RUN", phase="INTERFACE_DOWNLOAD", status="ACTIVE", wave=1,
                   timerRunning=False, timerSeconds=42.68, coreLayers=[1000, 1000, 500],
                   downloadProgress=61.37, aelitaDrain=32.25)
    s5 = L.pack_mon_sync(b"abc", 1, 100, 0, 0, 340, [], dict(full, sector5=key_run))
    check("Sector 5 timer, download and drain round-trip in a 16-byte extension",
          L.unpack_mon_sync(s5)["mission"]["sector5"] == key_run and L.SECTOR5.size == 16)
    check("Malformed Sector 5 trailer and invalid layers rejected",
          L.unpack_mon_sync(s5[:-1]) is None and L.unpack_mon_sync(s5[:-16] + b"\xff" * 16) is None
          and L.clean_sector5(dict(key_run, coreLayers=[9000, 1000, 500])) is None)
    for i, stage in enumerate(L.TRAVEL_STATES):
        surface = stage in L.SURFACE_TRAVEL_STATES
        way = stage in L.WAY_TOWER_STATES
        target = dict(SCIPIO=4, TUNNEL_OPENING=0, TUNNEL_EXIT=3, SURFACE_ARRIVAL=1,
                      WAY_TOWER_SELECT=2, WAY_TOWER_DROP=3, WAY_TOWER_STREAM=0, WAY_TOWER_ARRIVE=1).get(stage)
        trip = dict(state=stage, world=1 if surface else 4, targetSector=target, serial=i,
                    age=678, started=not surface or way, origin=[-31.68, 7.32, 117.0])
        objective = dict(full, travel=trip)
        if not surface:
            objective["sector5"] = key_run
        packet = L.pack_mon_sync(b"abc", 1, 100, 0, 0, 400, [], objective)
        check(f"Travel stage {stage} round-trips", L.unpack_mon_sync(packet)["mission"]["travel"] == trip)
    check("Reject damaged travel tag, invalid destination and impossible travel world",
          L.unpack_mon_sync(packet[:-17] + b"\x00" + packet[-16:]) is None
          and L.clean_travel(dict(trip, targetSector=4)) is None
          and L.clean_travel(dict(trip, world=4)) is None
          and L.clean_travel(dict(trip, state="WAY_TOWER_SELECT", world=1, targetSector=4)) is None
          and L.clean_travel(dict(trip, state="WAY_TOWER_DROP", world=2, targetSector=2)) is None)


# ============================================================================ 2. Simulated RF Air
def part2_rf_air():
    print("2. Simulated RF air (--key encrypted TD-CDMA): PvP, Co-op & 3D Spectator")
    air, nodes, tmp = make_stations(3, ebn0=28, key="lyoko-test-key")
    alice, bob, carol = nodes
    try:
        # PvP room between Alice & Bob while Carol watches as spectator
        rid = alice.hub.create("lyoko", [bob.addr], {"mode": 0, "sector": 255, "char": 0})
        check("PvP invitation received by Bob", wait(lambda: rid in bob.hub.rooms, 8.0))
        bob.hub.answer(rid, True)
        wait(lambda: alice.hub.rooms[rid]["st"][bob.addr] == "joined" and alice.hub.rooms[rid]["sync"].get(bob.addr), 10.0)

        # Bob switches Warrior to Ulrich (3) in lobby
        bob.hub.set_char(rid, 3)
        wait(lambda: alice.hub.rooms[rid]["o"]["chars"].get(str(bob.addr)) == 3, 8.0)
        check("lobby Warrior selection syncs from guest to host",
              alice.hub.rooms[rid]["o"]["chars"].get(str(bob.addr)) == 3,
              alice.hub.rooms[rid]["o"]["chars"])

        alice.hub.start_game(rid)
        wait(lambda: bob.hub.rooms.get(rid, {}).get("state") == "playing", 8.0)
        sec_a = alice.hub.rooms[rid]["biome"]
        sec_b = bob.hub.rooms[rid]["biome"]
        check("both stations resolve identical deterministic sector 0..4",
              sec_a == sec_b and isinstance(sec_a, int) and 0 <= sec_a <= 4, (sec_a, sec_b))

        bob_q = bob.subscribe()
        carol_q = carol.subscribe()
        bob_evs = []
        carol_evs = []
        over_evs = []

        def drain():
            for src_q, tag in ((bob_q, "bob"), (carol_q, "carol")):
                while not src_q.empty():
                    msg = json.loads(src_q.get_nowait())
                    ev, data = msg["ev"], msg["data"]
                    if ev == "lyoko" and data.get("r") == rid:
                        if tag == "bob":
                            for e in data.get("ev", []):
                                bob_evs.append((data["s"], e["k"], e["seq"]))
                        else:
                            carol_evs.append(data)
                    elif ev == "lyokoover" and data.get("r") == rid:
                        over_evs.append((tag, data))

        # Carol discovers Live Now and enters 3D Spectator Mode
        check("Carol discovers Code Lyoko PvP in Live Now",
              wait(lambda: any(x["r"] == rid for x in carol.hub.snapshot()["live"]), 10.0),
              carol.hub.snapshot()["live"])
        carol.hub.watch(rid)
        check("Carol snapshot reports spectating active Code Lyoko room",
              carol.hub.snapshot()["watching"] == rid)

        # Verify Carol cannot post or switch Warrior
        rej_caught = False
        try:
            carol.hub.set_char(rid, 1)
        except ValueError:
            rej_caught = True
        check("spectator rejected on lyoko_post and set_char",
              rej_caught and carol.hub.lyoko_post(rid, {"x": 1, "y": 0, "z": 1}) is False)

        # Alice posts state + fire event (repeated x4 over RF); Bob posts state
        alice.hub.lyoko_post(
            rid,
            {"t": 100, "x": 3.5, "y": 0.0, "z": -4.2, "vx": 1.0, "vy": 0.0, "vz": 0.5,
             "yaw": 1.2, "pitch": 0.1, "hp": 95, "char_id": 0, "flags": 3, "score": 20, "kills": 1, "deaths": 0},
            events=[{"seq": 42, "k": "fire", "a": 1.2, "b": 0.1, "c": 0.0, "by": 0, "tgt": 255, "v1": 0, "v2": 0}],
        )
        bob.hub.lyoko_post(
            rid,
            {"t": 120, "x": -5.0, "y": 0.0, "z": 2.0, "vx": 0.0, "vy": 0.0, "vz": 0.0,
             "yaw": 2.1, "pitch": 0.0, "hp": 100, "char_id": 3, "flags": 3, "score": 10, "kills": 0, "deaths": 0},
        )
        ok_rx = wait(lambda: (drain(), any(x[0] == 0 and x[2] == 42 for x in bob_evs) and len(carol_evs) >= 2)[1], 10.0)
        time.sleep(0.8)  # allow all 4 event repeats to arrive
        drain()
        fire_42_count = sum(1 for x in bob_evs if x == (0, "fire", 42))
        check("34B player state + deduped x4 event delivered to player and read-only spectator",
              ok_rx and fire_42_count == 1 and carol.hub.stats.get("lyoko_tx", 0) == 0,
              {"fire_42_count": fire_42_count, "carol_events": len(carol_evs),
               "carol_tx": carol.hub.stats.get("lyoko_tx", 0)})

        # Odd can only claim the Overboard (0). Send the wrong mount first, then the correct one.
        # The selected mount propagates to host, player, and late spectator
        alice.hub.lyoko_post(
            rid,
            {"t": 140, "x": 3.5, "y": 0.0, "z": -4.2, "vx": 0.0, "vy": 0.0, "vz": 0.0,
             "yaw": 1.2, "pitch": 0.0, "hp": 95, "char_id": 0, "flags": 7, "vehicle_hp": 73, "score": 20, "kills": 1, "deaths": 0},
            events=[{"seq": 44, "k": "pickup", "v2": 1}, {"seq": 43, "k": "pickup", "a": 2.0, "b": 0.0, "c": 2.0, "by": 0, "tgt": 255, "v1": 0, "v2": 0}],
        )
        ok_vk = wait(lambda: (
            drain(),
            any(x["r"] == rid and x.get("vkind", {}).get("0") == 0 for x in alice.hub.snapshot()["rooms"])
            and any(x["r"] == rid and x.get("vkind", {}).get("0") == 0 for x in bob.hub.snapshot()["rooms"])
            and any(x["r"] == rid and x.get("vkind", {}).get("0") == 0 for x in carol.hub.snapshot()["live"]),
        )[1], 8.0)
        check("pickup vkind propagates over RF to host, player, and live spectator discovery",
              ok_vk,
              {"alice": [x.get("vkind") for x in alice.hub.snapshot()["rooms"] if x["r"] == rid],
               "live": [x.get("vkind") for x in carol.hub.snapshot()["live"] if x["r"] == rid]})

        check("spectator receives mounted HP independently of rider HP",
              any(frame.get("state", {}).get("vehicle_hp") == 73 and frame["state"]["hp"] == 95
                  for frame in carol_evs))
        for station, group in ((bob, "rooms"), (carol, "live")):
            snapshot = next(x for x in station.hub.snapshot()[group] if x["r"] == rid)
            frames = snapshot["last_lyoko"]
            check("reopening receives current warriors without replaying old actions",
                  any(f["s"] == 0 and f["state"].get("vehicle_hp") == 73 for f in frames)
                  and all(f["ev"] == [] for f in frames))

        # Host finishes match -> over & rematch
        fin = {"winner": "Alice", "reason": "Last warrior standing", "wave": 1,
               "res": [{"s": 0, "a": 1, "name": "Alice", "char_id": 0, "score": 100, "kills": 4, "deaths": 0},
                       {"s": 1, "a": 2, "name": "Bob", "char_id": 3, "score": 40, "kills": 1, "deaths": 2}]}
        alice.hub.lyoko_post(rid, {"x": 3.5, "y": 0, "z": -4.2}, finish=fin)
        check("match finish propagates reliably to Bob and Spectator",
              wait(lambda: (drain(), bob.hub.rooms[rid]["state"] == "over" and len(over_evs) >= 2)[1], 8.0))
        alice.hub.start_game(rid)
        check("rematch cleanly restarts room with n == 2 and clears vkind",
              wait(lambda: alice.hub.rooms[rid]["n"] == 2 and bob.hub.rooms[rid]["n"] == 2, 8.0)
              and not any(x["r"] == rid and x.get("vkind") for x in alice.hub.snapshot()["rooms"]))
        alice.hub.leave(rid)
        carol.hub.unwatch(rid)

        # Solo Co-op + 1 Hz Monster Sync + Spectator live discovery
        carol_mons = []
        carol_casts = []
        coop_rid = alice.hub.create("lyoko", [], {"mode": 1, "sector": 4, "char": 1})
        alice.hub.start_game(coop_rid)
        check("Solo 1-player Co-op starts immediately in Sector 5 (Carthage)",
              alice.hub.rooms[coop_rid]["state"] == "playing"
              and alice.hub.rooms[coop_rid]["biome"] == 4
              and len(alice.hub.rooms[coop_rid]["players"]) == 1)
        check("Co-op start carries a surveyed tower layout for the resolved sector",
              type(alice.hub.rooms[coop_rid]["o"].get("layout")) is int
              and 0 <= alice.hub.rooms[coop_rid]["o"]["layout"] < len(L.tower_layouts()[4]))
        mission = dict.fromkeys(L.MISSION_AXES, 2.25)
        mission.update(phase=3, target=1, converted=[dict(c=0, o=7, x=1., y=2., z=3., hp=70)], diverted=0, age=55,
                       hp=273, flags=4, ahp=273, aflags=4, used=0xA3, roster=[1 | 2 << 3 | 2 << 5], code=12)
        mission["sector5"] = dict(scenario="CORE_DEFENSE", phase="DEFEND", status="ACTIVE", wave=2,
                                  timerRunning=False, timerSeconds=150, coreLayers=[0, 610, 500],
                                  downloadProgress=0, aelitaDrain=0)
        mission = L.clean_mission(mission)
        check("Co-op restore preserves the Sector 5 Key bit", mission["used"] == 0xA3)
        alice.hub.lyoko_post(
            coop_rid,
            {"t": 500, "x": 0.0, "y": 0.0, "z": 8.0, "yaw": 0.0, "pitch": 0.0, "hp": 100, "char_id": 1},
            mon_sync={"mission":mission, "wave": 2, "tower_pct": 88, "flags": 0, "team_score": 140, "t": 500,
                      "mons": [{"id": 32, "type": 7, "x": 5.0, "y": 1.2, "z": -6.0, "hp": 90}]},
        )
        discovered=wait(lambda: any(x["r"] == coop_rid for x in carol.hub.snapshot()["live"]), 20.0)
        check("Carol discovers solo Co-op room in Live Now",discovered,
              {"host_live_tx":alice.hub.stats.get("live_tx",0),
               "guest_bad_live":carol.hub.stats.get("gc_bad_live",0)})
        if not discovered:
            return
        carol.hub.watch(coop_rid)

        def drain_mons():
            while not carol_q.empty():
                m = json.loads(carol_q.get_nowait())
                if m["ev"] == "lyokomon" and m["data"].get("r") == coop_rid:
                    carol_mons.append(m["data"])
                if m["ev"] == "lyoko" and m["data"].get("r") == coop_rid:
                    carol_casts.extend(e for e in m["data"].get("ev", []) if e["k"] == "mon_cast")

        check("Spectator receives Co-op monster reconciliation over RF while keeping 0 TX",
              wait(lambda: (drain_mons(), len(carol_mons) >= 1 and carol_mons[-1]["wave"] == 2 and carol_mons[-1]["mons"][0]["type"] == 7)[1], 10.0)
              and carol_mons[-1].get("mission") == mission and carol.hub.stats.get("lyoko_tx", 0) == 0,
              carol_mons[:1])
        alice.hub.lyoko_post(
            coop_rid, {"t": 640, "x": -49.0, "y": -3.0, "z": -64.0},
            events=[{"seq": 51, "k": "mon_cast", "by": 254, "tgt": 32, "v1": 17,
                     "v2": 0, "a": -49.0, "b": -2.1, "c": -64.0}])
        check("host telegraph reaches the spectator with Manta mine and aim intact",
              wait(lambda: (drain_mons(), any(e["v1"] == 17 and e["tgt"] == 32 and e["c"] == -64.0
                                              for e in carol_casts))[1], 8.0))
        final = dict(mission["sector5"], wave=3, coreLayers=[0, 0, 324])
        alice.hub.lyoko_post(coop_rid, {"t": 2200, "x": 0, "y": -32, "z": 19},
                             mon_sync=dict(mission=dict(mission, sector5=final), wave=3, t=2200,
                                           mons=[dict(id=38, type=8, x=0, y=-32, z=13.4, hp=250)]))
        check("Spectator advances to the boss wave with the same Core health",
              wait(lambda: (drain_mons(), carol_mons[-1]["mission"]["sector5"] == final)[1], 8.0)
              and carol_mons[-1]["mons"][0]["type"] == 8)
        trip = dict(state="TUNNEL_OPENING", world=4, targetSector=2, serial=9, age=675,
                    started=True, origin=[0.0, 0.0, 0.0])

        def send_trip(data, t):
            alice.hub.lyoko_post(coop_rid, {"t": t, "x": 0, "y": 6, "z": 0}, mon_sync=dict(
                mission=dict(mission, sector5=final, travel=data), wave=3 if data["world"] == 4 else 1, t=t, mons=[]))

        def received_trip(data):
            drain_mons()
            return carol_mons[-1]["mission"].get("travel") == data

        send_trip(trip, 3000)
        check("Spectator receives the host's tunnel choice and animation age", wait(lambda: received_trip(trip), 8.0))
        landed = dict(trip, state="SURFACE_ARRIVAL", world=2, serial=11, started=False)
        send_trip(landed, 9000)
        send_trip(trip, 3100)
        check("Surface landing updates the existing room and ignores delayed Core packets",
              wait(lambda: received_trip(landed), 8.0) and carol.hub.live[coop_rid]["sector"] == 2
              and "sector5" not in carol_mons[-1]["mission"] and alice.hub.rooms[coop_rid]["biome"] == 2)
        arena = dict(trip, state="TRANSPORTER_IN", targetSector=None, serial=14, started=False)
        send_trip(arena, 12000)
        check("Return to Carthage updates spectators", wait(lambda: received_trip(arena), 8.0))
        reason = "All three waves cleared. Core secured."
        final = dict(final, status="VICTORY")
        alice.hub.lyoko_post(coop_rid, {}, finish=dict(winner="Lyoko Warriors", wave=3,
                                                        sector5=final, reason=reason, res=[]))
        check("The reliable finish preserves the Sector 5 outcome and reason for spectators",
              wait(lambda: (carol.hub.live.get(coop_rid, {}).get("results") or {}).get("sector5") == final, 8.0)
              and carol.hub.live[coop_rid]["results"]["reason"] == reason)
        alice.hub.leave(coop_rid)
        carol.hub.unwatch(coop_rid)
    finally:
        for nd in nodes:
            nd.stop()
        shutil.rmtree(tmp, ignore_errors=True)


# ============================================================================ 3. Playwright Desktop + Mobile + GLB
async def _start_solo(page, sector, warrior):
    await page.click(".current [data-act=lobby]")
    await page.click(".lobby.lyoko .go")
    await page.wait_for_selector("[data-lobby-lymode='1'][aria-pressed=true]")
    assert await page.is_disabled("[data-lobby-lymode='0']")
    await page.click(f"[data-lobby-lysec='{sector}']")
    await page.wait_for_selector(f"[data-lobby-lysec='{sector}'][aria-pressed=true]")
    await page.wait_for_selector(".gc-scene .landscape")
    await page.click("[data-act=warriors]")
    await page.click(f"[data-lobby-lychar='{warrior}']")
    await page.wait_for_selector(f"[data-lobby-lychar='{warrior}'][aria-pressed=true]")
    await page.wait_for_selector(".warrior.ready canvas")
    await page.click(".lobby.lyoko .primary")


async def _browser_checks(base_a, base_b, base_c, alice, bob, carol):
    from playwright.async_api import async_playwright

    ext_requests = []
    bad_http = []
    page_errors = []

    def track_page(pg, label):
        pg.on("pageerror", lambda e: page_errors.append(f"{label} pageerror: {e}"))
        pg.on("console", lambda m: page_errors.append(f"{label} console.error: {m.text}")
              if m.type == "error" else None)
        pg.on("request", lambda req: ext_requests.append((label, req.url))
              if not (req.url.startswith("http://127.0.0.1:") or req.url.startswith("data:") or req.url.startswith("blob:")) else None)
        pg.on("response", lambda resp: bad_http.append((label, resp.status, resp.url))
              if resp.status >= 400 else None)

    async with async_playwright() as p:
        # LYOKO_CHROME selects a system Chrome/Chromium when Playwright's own browser is not installed.
        browser = await p.chromium.launch(
            headless=True,
            executable_path=os.environ.get("LYOKO_CHROME") or None,
            channel="chromium" if os.getenv("LYOKO_BROWSER_ANGLE","swiftshader")!="swiftshader" else None,
            args=["--use-gl=angle", "--use-angle="+os.getenv("LYOKO_BROWSER_ANGLE","swiftshader"),
                  "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
                  "--enable-webgl", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
        )
        try:
            # --- Desktop non-touch contexts (distinct contexts mirror independent stations) ---
            dctx = await browser.new_context(viewport={"width": 1280, "height": 800}, has_touch=False, is_mobile=False)
            dctx_c = await browser.new_context(viewport={"width": 1280, "height": 800}, has_touch=False, is_mobile=False)
            da = await dctx.new_page()
            dc = await dctx_c.new_page()
            track_page(da, "desk-a")
            track_page(dc, "desk-c")

            await da.goto(base_a)
            await dc.goto(base_c)
            await da.wait_for_function("() => typeof LYOKO !== 'undefined' && typeof THREE !== 'undefined' && typeof THREE.GLTFLoader === 'function'", timeout=15000)
            three_rev = await da.evaluate("THREE.REVISION")
            check("Three.js r160 + GLTFLoader loaded offline in browser", three_rev == "160", three_rev)

            await da.click("#gcBtn")
            await da.wait_for_selector(".gc-game.current .carthage.ready canvas")
            widths = await da.evaluate("""Array.from(document.querySelectorAll('.gc-game'), game => {
                const b = game.getBoundingClientRect();
                return (Math.min(innerWidth,b.right)-Math.max(0,b.left))/innerWidth;
            }).sort((a,b) => a-b)""")
            check("Picker shows one game and two narrow previews", len(widths) == 3
                  and 0 < widths[0] <= widths[1] < .12 and widths[2] > .75, widths)
            check("Picker keeps invitations and options out of view",
                  await da.locator(".pick, .gc-options, .invite, .gc-radiobtn").count() == 0)
            for key, game in [("ArrowRight", "race"), ("ArrowRight", "uno"), ("ArrowRight", "lyoko")]:
                await da.keyboard.press(key)
                await da.wait_for_selector(f".current[data-game={game}]")

            # Solo Co-op launch with Aelita + Desert Sector (verifies bright sky + sandstone spires/arches)
            await _start_solo(da, sector=1, warrior=1)
            await da.wait_for_function("() => !!LYOKO.state && document.querySelectorAll('#lyWName').length === 1", timeout=15000)
            await da.wait_for_function("""() => {
              const st = LYOKO.state;
              return st.worldReady && st.terrain && st.interior && st.warriors[0].model?.source === "glb";
            }""", timeout=20000)

            desk_hud = await da.evaluate("""(() => {
              const t = document.querySelector('#lyTouch');
              const st = LYOKO.state;
              let skySample = null;
              if (st?.renderer && st.scene && st.cam) {
                st.renderer.render(st.scene, st.cam);
                const gl = st.renderer.getContext();
                const w = st.cv.width, h = st.cv.height;
                const px = new Uint8Array(4 * 5);
                let rSum = 0, gSum = 0, bSum = 0;
                for (let k = 0; k < 5; k++) {
                  const buf = new Uint8Array(4);
                  gl.readPixels(Math.floor(w * (0.2 + k * 0.15)), Math.floor(h * 0.82), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
                  rSum += buf[0]; gSum += buf[1]; bSum += buf[2];
                }
                skySample = { avgR: Math.round(rSum / 5), avgG: Math.round(gSum / 5), avgB: Math.round(bSum / 5) };
              }
              return {
                wname: document.querySelector('#lyWName')?.textContent,
                lp: document.querySelector('#lyLpVal')?.textContent,
                touchDisplay: t ? getComputedStyle(t).display : 'missing',
                cw: document.querySelector('canvas.ly-world')?.width,
                ch: document.querySelector('canvas.ly-world')?.height,
                source: st?.warriors[0]?.model?.source || 'pending',
                shadowsOn: !!st?.renderer?.shadowMap?.enabled,
                toneACES: st?.renderer?.toneMapping === THREE.ACESFilmicToneMapping,
                hasFullMap: !!st?.exterior?.getObjectByName("Desert Sector • entire supplied map"),
                hasChamber: !!st?.interior,
                hasTowerAura: !!st?.towerMesh?.auraMat?.isShaderMaterial,
                killY: st?.killY,
                skySample,
              };
            })()""")
            check("Desktop Desert Co-op renders sunlit ACES + PCFSoft shaders (no black void)",
                  desk_hud["wname"] == "Aelita" and desk_hud["lp"] == "100"
                  and desk_hud["touchDisplay"] == "none"
                  and desk_hud["cw"] > 300 and desk_hud["ch"] > 200
                  and desk_hud["shadowsOn"] and desk_hud["toneACES"]
                  and desk_hud["hasFullMap"] and desk_hud["hasChamber"] and desk_hud["hasTowerAura"]
                  and desk_hud["killY"] <= -15
                  and desk_hud["skySample"] and desk_hud["skySample"]["avgR"] >= 120 and desk_hud["skySample"]["avgG"] >= 70,
                  desk_hud)

            # Co-op opens with the virtualization sequence: input is locked until the avatar has assembled.
            virt0 = await da.evaluate("(() => { const w = LYOKO.state.warriors[0]; return {virtT: w.virtT, protectT: w.protectT, kind: w.transition?.kind}; })()")
            await da.wait_for_function("() => !(LYOKO.state.warriors[0].virtT > 0) && LYOKO.state.warriors[0].transition?.done", timeout=30000)
            check("Co-op start virtualizes the warrior with an input lock and spawn protection",
                  virt0["kind"] == "virt" and (virt0["virtT"] or 0) > 0 and (virt0["protectT"] or 0) >= (virt0["virtT"] or 0), virt0)
            # Test Warrior movement + Angel Wings ability + Fire
            x0, z0 = await da.evaluate("[LYOKO.state.warriors[0].x, LYOKO.state.warriors[0].z]")
            await da.keyboard.down("w")
            await da.wait_for_function(
                f"() => Math.hypot(LYOKO.state.warriors[0].x - ({x0}), LYOKO.state.warriors[0].z - ({z0})) > 0.25",
                timeout=15000,
            )
            await da.wait_for_function("""() => {
              const model = LYOKO.state.warriors[0].model;
              return model.activeAction === model.actions.run;
            }""")
            await da.keyboard.up("w")
            # Spawn protection disables attacks and abilities for its ~2 s (brief: no exploitation).
            await da.wait_for_function("() => !(LYOKO.state.warriors[0].protectT > 0)", timeout=30000)
            await da.keyboard.press("e")
            await da.wait_for_function("() => LYOKO.state.warriors[0].model.wings.userData.open > 0.9")
            await da.wait_for_function(
                "() => LYOKO.state.warriors[0].cooldown > 0 && document.querySelector('#lySkillCd')?.textContent !== 'READY'",
                timeout=5000,
            )
            x1, z1, cd_txt = await da.evaluate("[LYOKO.state.warriors[0].x, LYOKO.state.warriors[0].z, document.querySelector('#lySkillCd')?.textContent]")
            moved = ((x1 - x0) ** 2 + (z1 - z0) ** 2) ** 0.5
            check("WASD movement and E Angel Wings ability respond immediately",
                  moved > 0.2 and cd_txt != "READY", {"moved": round(moved, 2), "cd": cd_txt})

            # Spectator watches Alice's Co-op room in 3D from Carol's desktop page
            await da.evaluate("cancelAnimationFrame(LYOKO.state.animId)")
            await dc.click("#gcBtn")
            await dc.click(".gc-activity [data-g=lyoko]")
            await dc.wait_for_selector(".live-row .watch", timeout=15000)
            await dc.click(".live-row .watch")
            await dc.wait_for_function("() => !!LYOKO.state && LYOKO.state.spec === true && LYOKO.state.worldReady", timeout=60000, polling=100)
            await dc.click("#lySpecBar [data-cam='0']")
            follow_0 = await dc.evaluate("LYOKO.state.specFollow")
            await dc.keyboard.press("0")
            follow_free = await dc.evaluate("LYOKO.state.specFollow")
            check("3D Spectator supports Follow Cam and Orbit Cam without DGRAM TX",
                  follow_0 == 0 and follow_free == -1 and carol.hub.stats.get("lyoko_tx", 0) == 0,
                  {"follow_0": follow_0, "follow_free": follow_free, "carol_tx": carol.hub.stats.get("lyoko_tx", 0)})

            # Ensure that a missing source or a broken attachment cannot silently
            # replace one of the bundled warriors or monsters with a procedural rig.
            assets = await da.evaluate("""async () => {
              const result = {};
              for (const def of [...LY_CHARS, ...LY_MON_DEFS]) {
                const m = await LYOKO.loadModel(def.slug);
                const held = [];
                m.root?.traverse(part => {
                  if (part.userData.equipment && part.parent?.isBone) held.push(part.name);
                });
                result[def.type !== undefined ? "mon:" + def.type : def.slug] = { source: m.source, clips: Object.keys(m.actions), held };
                disposeLyokoObject(m.root, LYOKO.state);
              }
              return result;
            }""")
            motion = {"idle", "run", "jump", "attack"}
            passenger = {"passenger0", "passenger1", "passenger2", "passenger4"}
            check("five animated warriors and eight monster models load from bundled assets",
                  len(assets) == 5 + len(L.MONSTERS) and all(a["source"] == "glb" for a in assets.values())
                  and all(set(assets[name]["clips"]) == motion | (passenger if name == "aelita" else {"ride"})
                          for name in ("odd", "aelita", "yumi", "ulrich", "william"))
                  and [len(assets[name]["held"]) for name in ("yumi", "ulrich", "william")] == [2, 2, 1])

            # Probe a test-only name without changing any installed artwork.
            probe_url = "**/static/models/lyoko/loaderprobe.glb"
            absent_res = await da.evaluate("LYOKO.loadModel('loaderprobe', { forceProbe: true }).then(r => ({ source: r.source, hasRoot: !!r.root }))")
            fixture = build_minimal_glb()
            await da.route(probe_url, lambda route: route.fulfill(
                status=200, content_type="model/gltf-binary",
                body=b"" if route.request.method == "HEAD" else fixture,
            ))
            try:
                glb_res = await da.evaluate("""(async () => {
                  LYOKO.clearModelCache();
                  const r = await LYOKO.loadModel('loaderprobe', { forceProbe: true });
                  let hasShadow = false;
                  r.root?.traverse((n) => { if (n.isMesh && n.castShadow) hasShadow = true; });
                  const b = r.root ? new THREE.Box3().setFromObject(r.root) : null;
                  const h = b ? (b.max.y - b.min.y) : 0;
                  return { source: r.source, children: r.root ? r.root.children.length : 0, hasShadow, height: +h.toFixed(2) };
                })()""")
            finally:
                await da.unroute(probe_url)
            check("hybrid loader falls back to procedural when .glb absent and loads/scales valid .glb override with shadows",
                  absent_res["source"] == "procedural" and absent_res["hasRoot"]
                  and glb_res["source"] == "glb" and glb_res["children"] >= 1
                  and glb_res["hasShadow"] and abs(glb_res["height"] - 1.80) < 0.05,
                  {"absent": absent_res, "glb": glb_res})

            # All source-sector arrivals must land on actual mesh triangles.
            surfaces = await da.evaluate("""async () => {
              const reports=[];
              for (const slug of LY_MAP_FILES) {
                const t=indexLyokoTerrain(await (await fetch(LY_ASSET_DIR+slug+".terrain")).arrayBuffer());
                const sites=[...t.meta.pads,...t.meta.pickups,...t.meta.transfers];
                reports.push(sites.every(([x,y,z])=>Math.abs((surfaceHeight(t,x,y+.2,z)??-999)-y)<.2)
                             && t.meta.transfers.some(([x,y,z])=>Math.hypot(x,z)>40));
              }
              return reports;
            }""")
            check("four full-sector collision maps support every arrival and remote islands", all(surfaces))
            m4_res = await da.evaluate("""(() => {
              const st = LYOKO.state;
              const me = st.warriors[st.meSeat];
              cancelAnimationFrame(st.animId);
              const vehStates = [];
              for (const pk of st.pickups.filter(p=>p.kind!==3)) {
                Object.assign(me,{x:pk.x,y:pk.y,z:pk.z,vehicleT:0});
                stepLocalPlayer(st,.016);
                vehStates.push(me.vehicleT===0 && pk.cd===0);
              }
              ensureVfxBank(st);
              for (let c = 0; c <= 4; c++) {
                spawnProjectile(st, 0, c, 0, 1.5, 4.0, 0, 0, -4, 10, 0.2, 0.5);
                spawnAbilityVfx(st, c, 0, 1.0, 4.0, 0);
              }
              spawnProjectile(st, 254, 4, 0, 1.5, 4.0, 0, 0, -4, 10, 0.2, 0.5, true, 0);
              spawnProjectile(st, 254, 4, 0, 1.5, 4.0, 0, 0, -4, 10, 0.2, 0.95, true, 3);
              spawnVoxelBurst(st, 0, 0, 4.0, 0x00e5ff, 6);
              stepVisuals(st, 0.016);
              if (st.renderer.compile) st.renderer.compile(st.scene, st.cam);
              st.renderer.render(st.scene, st.cam);
              while (st.projectiles.length) { const p = st.projectiles.pop(); p.mesh?.removeFromParent(); }
              while (st.voxels.length) { const v = st.voxels.pop(); v.mesh?.removeFromParent(); }
              while (st.fxPulses.length) { const fx = st.fxPulses.pop(); fx.mesh?.removeFromParent(); fx.mat?.dispose(); }
              st.renderer.render(st.scene, st.cam);
              const memBefore = { ...st.renderer.info.memory };
              for (let c = 0; c <= 4; c++) {
                spawnProjectile(st, 0, c, 0, 1.5, 4.0, 0, 0, -4, 10, 0.25, 0.5);
                spawnAbilityVfx(st, c, 0, 1.0, 4.0, 0);
              }
              spawnProjectile(st, 254, 4, 0, 1.5, 4.0, 0, 0, -4, 10, 0.25, 0.95, true, 3);
              spawnVoxelBurst(st, 0, 0, 4.0, 0x00e5ff, 8);
              for (let k = 0; k < 60; k++) {
                stepProjectiles(st, 0.025);
                stepVisuals(st, 0.025);
                st.renderer.render(st.scene, st.cam);
              }
              const memAfter = { ...st.renderer.info.memory };
              return {
                vehStates,
                geoDelta: memAfter.geometries - memBefore.geometries,
                texDelta: memAfter.textures - memBefore.textures,
              };
            })()""")
            check("Aelita leaves reserved mounts on their pads and VFX resources stay stable",
                  all(m4_res["vehStates"]) and m4_res["geoDelta"] == 0 and m4_res["texDelta"] == 0,
                  m4_res)

            # Exit Co-op room cleanly before mobile check
            await da.click("[data-act='leave']")
            await asyncio.sleep(0.3)
            await dc.click(".gc-close")
            await dctx_c.close()
            await dctx.close()

            # --- Mobile portrait touch context ---
            mctx = await browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
            mb = await mctx.new_page()
            track_page(mb, "mob-b")
            await mb.goto(base_b)
            await mb.click("#gcBtn")
            await mb.wait_for_selector(".current[data-game=lyoko]")
            # A swipe beginning on a child element should move one game without opening a lobby.
            for start, end, expected in [(285, 90, "race"), (90, 285, "lyoko")]:
                await mb.mouse.move(start, 450)
                await mb.mouse.down()
                await mb.mouse.move(end, 450, steps=8)
                await mb.mouse.up()
                await mb.wait_for_selector(f".current[data-game={expected}]")
            await _start_solo(mb, sector=4, warrior=0)
            await mb.wait_for_function("() => LYOKO.state?.worldReady && !LYOKO.state.travel?.locked && !!document.querySelector('#lyTouch')", timeout=60000, polling=100)

            mob_check = await mb.evaluate("""(() => {
              const t = document.querySelector('#lyTouch');
              const fire = document.querySelector('#ltFire')?.getBoundingClientRect();
              const skill = document.querySelector('#ltSkill')?.getBoundingClientRect();
              const jump = document.querySelector('#ltJump')?.getBoundingClientRect();
              return {
                display: getComputedStyle(t).display,
                hidden: t.hidden,
                fireOk: fire && fire.width >= 44 && fire.height >= 44,
                skillOk: skill && skill.width >= 44 && skill.height >= 44,
                jumpOk: jump && jump.width >= 44 && jump.height >= 44,
              };
            })()""")
            # Open Game Chat -> verify mobile touch overlay auto-hides, then closes cleanly
            await mb.click("[data-act='chat']")
            hidden_in_chat = await mb.evaluate("document.querySelector('#lyTouch').hidden")
            await mb.click(".gcc-x")
            restored_after_chat = await mb.evaluate("document.querySelector('#lyTouch').hidden")
            check("Mobile touch controls visible >=44px and auto-hide when Game Chat opens",
                  mob_check["display"] != "none" and not mob_check["hidden"]
                  and mob_check["fireOk"] and mob_check["skillOk"] and mob_check["jumpOk"]
                  and hidden_in_chat is True and restored_after_chat is False,
                  {"mob": mob_check, "hidden_in_chat": hidden_in_chat, "restored": restored_after_chat})
            await mctx.close()
        finally:
            await browser.close()

    check("zero external CDN/internet requests made by browser", len(ext_requests) == 0, ext_requests)
    check("zero browser page errors", len(page_errors) == 0, page_errors)
    check("zero HTTP >=400 errors during Code Lyoko flow", len(bad_http) == 0, bad_http)


def part3_playwright_browser():
    print("3. Playwright Desktop + Mobile + Hybrid GLB verification")
    air, nodes, tmp = make_stations(3, ebn0=28, key="lyoko-web-key", seed=21)
    alice, bob, carol = nodes
    p_a, p_b, p_c = free_port(), free_port(), free_port()
    srv_a = serve(alice, "127.0.0.1", p_a)
    srv_b = serve(bob, "127.0.0.1", p_b)
    srv_c = serve(carol, "127.0.0.1", p_c)
    try:
        asyncio.run(_browser_checks(
            f"http://127.0.0.1:{p_a}", f"http://127.0.0.1:{p_b}", f"http://127.0.0.1:{p_c}",
            alice, bob, carol,
        ))
    finally:
        for srv in (srv_a, srv_b, srv_c):
            srv.shutdown()
        for nd in nodes:
            nd.stop()
        shutil.rmtree(tmp, ignore_errors=True)


# ============================================================================ 4. Co-op overhaul in the real renderer
async def _coop_overhaul_checks(base):
    """Drive one solo co-op match through capture, possession and replacement in WebGL."""
    from playwright.async_api import async_playwright
    errors = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True, executable_path=os.environ.get("LYOKO_CHROME") or None,
            channel="chromium" if os.getenv("LYOKO_BROWSER_ANGLE","swiftshader")!="swiftshader" else None,
            args=["--use-gl=angle", "--use-angle="+os.getenv("LYOKO_BROWSER_ANGLE","swiftshader"),
                  "--enable-webgl", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        try:
            ctx = await browser.new_context(viewport={"width": 1280, "height": 800}, has_touch=False, is_mobile=False)
            pg = await ctx.new_page()
            pg.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            pg.on("console", lambda m: errors.append(f"console.error: {m.text}") if m.type == "error" else None)
            await pg.goto(base)
            await pg.wait_for_function("() => typeof LYOKO !== 'undefined'", timeout=15000)
            await pg.click("#gcBtn")
            await _start_solo(pg, sector=0, warrior=1)
            await pg.wait_for_function("""() => { const st = LYOKO.state;
              return st && st.worldReady && st.warriors[0].model?.source === "glb" && st.warriors[0].transition?.done; }""",
                                       timeout=60000)
            start = await pg.evaluate("""(() => { const st = LYOKO.state, w = st.warriors[0];
              const room = GC?.rooms?.find?.(r => r.r === st.rid) || null;
              return {layout: st.layout?.index, roomLayout: st.room?.o?.layout ?? null, towers: st.towers.map(t => [t.x, t.z]),
                pips: document.querySelectorAll('#lyLives i.on').length, sub: document.querySelector('#lySub')?.textContent || '',
                arrow: !document.querySelector('#lyArrow').hidden, ally: !!st.allyAelita, used: st.mission.roster.used,
                scyLoaded: !!st.scyArt, tentacles: st.scyArt?.tentacles.length}; })()""")
            check("co-op match uses the host's surveyed tower layout and shows lives, objective line and tower arrow",
                  start["layout"] is not None and start["layout"] == start["roomLayout"] and start["pips"] == 3
                  and "Aelita" in start["sub"] and start["arrow"] and not start["ally"] and start["used"] == 2
                  and start["scyLoaded"] and start["tentacles"] == 8, start)
            # Bring the Scyphozoa to its strike point behind the player and let the host logic run.
            await pg.evaluate("""(() => { const st = LYOKO.state, w = st.warriors[0], m = st.mission, f = bodyHeading(w);
              st.monsters.forEach(mo => { mo.hp = 0; mo.alive = false; });
              Object.assign(m, {phase: LY_PHASE.stalking, age: 0, target: 1, sx: w.x - Math.sin(f) * SCY.strikeBack,
                sy: w.y + SCY.strikeHeight, sz: w.z - Math.cos(f) * SCY.strikeBack, vx: 0, vy: 0, vz: 0}); })()""")
            await pg.wait_for_function("() => LYOKO.state.mission.phase === LY_PHASE.grabbing && LYOKO.state.mission.age > 1.6",
                                       timeout=90000, polling=100)
            hold = await pg.evaluate("""(() => { const st = LYOKO.state, w = st.warriors[0], art = st.scyArt;
              return {visible: art.root.visible, weights: art.tentacles.map(c => +c.weight.toFixed(2)),
                lifted: +(w.y - (w.capture?.floor ?? w.y)).toFixed(2), pulses: art.pulses.filter(p => p.sprite.visible).length,
                objective: document.querySelector('#lyTopPill')?.textContent || '', banner: document.querySelector('#lyBanner')?.textContent || '',
                finite: art.chains.every(c => c.bones.every(b => [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w].every(Number.isFinite)))}; })()""")
            hold.update(await pg.evaluate("""(() => { const st = LYOKO.state, gl = st.renderer.getContext();
              st.renderer.render(st.scene, st.cam);
              const px = new Uint8Array(4); let lit = 0;
              for (let k = 0; k < 9; k++) { gl.readPixels(Math.floor(st.cv.width * (.1 + k * .1)), Math.floor(st.cv.height * .5), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); lit += px[0] + px[1] + px[2] > 30; }
              const progs = st.renderer.info.programs || [];
              return {lit, programs: progs.length, glError: gl.getError()}; })()"""))
            check("capture renders the IK hold: all eight tentacles engaged, victim lifted, transfer pulses, HUD warning",
                  hold["visible"] and min(hold["weights"]) > .6 and hold["lifted"] > .3 and hold["pulses"] > 0
                  and hold["finite"] and hold["banner"].startswith("Possession in ") and "possession in progress" in hold["objective"]
                  and hold["lit"] >= 5 and hold["glError"] == 0, hold)
            await pg.wait_for_function("() => LYOKO.state.warriors[0].corrupt === true", timeout=90000, polling=100)
            await pg.wait_for_function("() => (LYOKO.state.warriors[0].model?.fx?.uniforms.uLyCorrupt.value || 0) > .6",
                                       timeout=60000, polling=100)
            corrupt = await pg.evaluate("""(() => { const st = LYOKO.state, w = st.warriors[0], rs = st.mission.roster.seats[0];
              const cards = [...document.querySelectorAll('#lyChoice .ly-wcard')].map(c => c.className.replace('ly-wcard ', ''));
              return {hp: w.hp, status: rs.status, choice: !document.querySelector('#lyChoice').hidden, cards,
                phase: st.mission.phase, others: st.scene.children.length}; })()""")
            check("Possessed Aelita gains +200 LP (300) and the player gets the warrior choice with Aelita marked",
                  corrupt["hp"] == 300 and corrupt["status"] == 2 and corrupt["choice"]
                  and len(corrupt["cards"]) == 5 and corrupt["cards"][1] == "xana"
                  and all(c == "free" for i, c in enumerate(corrupt["cards"]) if i != 1), corrupt)
            await pg.click("#lyChoice [data-pick='2']")
            await pg.click("#lyChoice [data-choice='go']")
            await pg.wait_for_function("""() => { const st = LYOKO.state, w = st.warriors[0];
              return w.charId === 2 && w.transition?.kind === 'virt' && !w.transition.done && w.model; }""", timeout=60000, polling=100)
            await pg.wait_for_function("() => (LYOKO.state.warriors[0].model?.fx?.uniforms.uLyReveal.value ?? 0) > .35",
                                       timeout=30000, polling=50)
            swap = await pg.evaluate("""(() => { const st = LYOKO.state, w = st.warriors[0], rs = st.mission.roster.seats[0];
              const orphan = (st.orphans || []).find(o => o.charId === 1);
              return {char: w.charId, status: rs.status, used: st.mission.roster.used, virtT: w.virtT, protectT: w.protectT,
                orphan: !!orphan && orphan.corrupt && !orphan.gone, choice: !document.querySelector('#lyChoice').hidden,
                avail: availableChars(st), aelitaHp: orphan?.hp,
                sameModel: orphan && orphan.model && w.model && orphan.model.root === w.model.root}; })()""")
            check("Yumi virtualizes with protection while Possessed Aelita remains under X.A.N.A. control",
                  swap["char"] == 2 and swap["status"] == 0 and swap["used"] & 0b111 == 0b110 and swap["orphan"]
                  and swap["virtT"] > 0 and swap["protectT"] >= swap["virtT"] and not swap["choice"]
                  and swap["avail"] == [0, 3, 4] and not swap["sameModel"], swap)
            await pg.wait_for_function("() => LYOKO.state.warriors[0].transition?.done", timeout=60000, polling=100)
            await pg.click("[data-act='leave']")
            await ctx.close()
        finally:
            await browser.close()
    check("zero browser page errors during the co-op overhaul flow", not errors, errors[:6])


def part4_coop_overhaul_browser():
    print("4. Co-op overhaul in the WebGL renderer: capture, possession, replacement")
    air, nodes, tmp = make_stations(1, ebn0=28, key="lyoko-coop-key", seed=31)
    port = free_port()
    srv = serve(nodes[0], "127.0.0.1", port)
    try:
        asyncio.run(_coop_overhaul_checks(f"http://127.0.0.1:{port}"))
    finally:
        srv.shutdown()
        for nd in nodes:
            nd.stop()
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    selected=os.getenv("LYOKO_TEST_PARTS","1234")
    for i,run in enumerate((part1_codecs,part2_rf_air,part3_playwright_browser,part4_coop_overhaul_browser),1):
        if str(i) in selected:
            run()
    n = sum(RESULTS)
    print(f"Code Lyoko test suite: {'PASS' if all(RESULTS) else 'FAIL'} ({n}/{len(RESULTS)} checks)")
    return 0 if all(RESULTS) else 1


if __name__ == "__main__":
    sys.exit(main())
