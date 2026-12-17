"""Extended coordinates retain packet lengths and cross encrypted simulated air."""
import json
import shutil

import math
from wavelink.games import lyoko as L
from tests.games.test_lyoko import make_stations, wait

ROOM = b"map"
ORIGIN = [-749.875, 12.5, 502.575]
PARK = dict(k="pickup", seq=2, by=0, tgt=123, v1=128 | (1 << 3), v2=0,
            **dict(zip(("a", "b", "c"), ORIGIN)))
AIM = dict(k="fire", seq=3, by=0, tgt=255, v1=0, v2=0, a=1.23, b=-0.54, c=0)
ACTOR = dict(char_id=0, flags=3, hp=100, vehicle_hp=77, vx=1.34, vy=0, vz=0.58,
             **dict(zip(L.AXES, ORIGIN)))
TRAVEL = dict(state="SCIPIO", world=1, targetSector=4, serial=2, age=5, started=True, origin=ORIGIN)
MISSION = dict.fromkeys(L.MISSION_AXES, 0)
MISSION.update(phase=1, target=1, age=200, hp=79, flags=0, ahp=90, aflags=0,
               sx=ORIGIN[0], az=ORIGIN[2], travel=TRAVEL,
               converted=[dict(c=2, o=7, x=ORIGIN[0], y=ORIGIN[1], z=ORIGIN[2], hp=91)])
MON = dict(id=2, type=0, hp=16, **dict(zip(L.AXES, ORIGIN)))


def test_extended_surface_codec_keeps_legacy_sizes_and_aim_precision():
    old = L.pack_state(ROOM, 0, 1, 30, dict(ACTOR, x=0, z=0), [dict(PARK, a=0, c=0), AIM], 11)
    wide = L.pack_state(ROOM, 0, 1, 30, ACTOR, [PARK, AIM], 11)
    assert old[0] == L.KIND_STATE and wide[0] == L.KIND_STATE_WIDE
    assert len(old) == len(wide)
    decoded = L.unpack_state(wide)
    assert decoded["ping"] == 11
    assert decoded["events"] == [PARK, AIM]
    for k in ACTOR:
        assert decoded["state"][k] == ACTOR[k]
    # A replicated event can be wide even if the player has since moved away.
    msg = L.pack_state(ROOM, 0, 1, 30, dict(ACTOR, x=0, z=0), [PARK])
    assert msg[0] == L.KIND_STATE_WIDE and L.unpack_state(msg)["events"] == [PARK]


def test_extended_surface_monsters_and_waypoints():
    wide = L.pack_mon_sync(ROOM, 1, 100, 0, 0, 30, [MON], MISSION)
    assert wide[0] == L.KIND_MON_SYNC_WIDE
    assert len(wide) == L.MON_HEAD.size+L.MON_REC.size+L.MISSION.size+L.CONVERTED.size+L.TRAVEL.size
    decoded = L.unpack_mon_sync(wide)
    assert decoded["mons"] == [MON] and decoded["mission"] == L.clean_mission(MISSION)
    assert L.unpack_travel(L.pack_travel(TRAVEL)) == TRAVEL
    local = dict(TRAVEL, origin=[0.01, 1.23, 4.56])
    assert L.pack_travel(local)[0] == 0xA5
    assert L.unpack_travel(L.pack_travel(local)) == local


def test_extended_surface_state_and_monsters_reach_other_station():
    _, nodes, tmp = make_stations(2, seed=23, ebn0=28, key="expanded-surface-test")
    host, guest = nodes
    try:
        room = host.hub.create("lyoko", [guest.addr], {"mode": 1, "sector": 1, "char": 0})
        assert wait(lambda: room in guest.hub.rooms)
        guest.hub.answer(room, True)
        assert wait(lambda: host.hub.rooms[room]["st"][guest.addr] == "joined"
                    and host.hub.rooms[room]["sync"].get(guest.addr))
        host.hub.start_game(room)
        assert wait(lambda: guest.hub.rooms[room]["state"] == "playing")
        inbox = guest.subscribe()
        mission = dict(MISSION, travel=dict(TRAVEL, state="SURFACE", targetSector=None, started=False))
        assert host.hub.lyoko_post(room, dict(ACTOR, t=3000), [PARK],
            dict(wave=1, tower_pct=100, flags=0, team_score=0, t=3000, mons=[MON], mission=mission))
        seen = set()

        def delivered():
            while not inbox.empty():
                msg = json.loads(inbox.get_nowait())
                d = msg["data"]
                if not isinstance(d, dict) or d.get("r") != room:
                    continue
                if msg["ev"] == "lyoko" and math.isclose(d["state"]["x"], ORIGIN[0], abs_tol=.03):
                    assert math.isclose(d["state"]["z"], ORIGIN[2], abs_tol=.03)
                    if any(e["k"] == "pickup" and math.isclose(e["a"], ORIGIN[0], abs_tol=.03) for e in d["ev"]):
                        seen.add("state")
                if msg["ev"] == "lyokomon" and d["mons"]:
                    assert math.isclose(d["mons"][0]["x"], ORIGIN[0], abs_tol=.03)
                    assert all(math.isclose(got, want, abs_tol=.03) for got, want in zip(d["mission"]["travel"]["origin"], ORIGIN))
                    seen.add("monster")
            return seen == {"state", "monster"}

        assert wait(delivered, 14), seen
    finally:
        for n in nodes:
            n.stop()
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    test_extended_surface_codec_keeps_legacy_sizes_and_aim_precision()
    test_extended_surface_monsters_and_waypoints()
    test_extended_surface_state_and_monsters_reach_other_station()
    print("Wide packed positions, legacy widths, and two-station delivery passed.")
