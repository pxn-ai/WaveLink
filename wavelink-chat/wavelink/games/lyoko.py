"""Binary air-packet codecs and constants for Code Lyoko 3D over RF datagrams.

Mirrors the compact binary framing and x4 event-repetition reliability of
``wavelink.games.race`` while supporting 3D coordinates, full-rotation look
angles, 5 Lyoko Warriors, PvP elimination, and Co-op X.A.N.A. wave sync.
"""

from __future__ import annotations

import json
import random
import struct
from pathlib import Path

KIND_STATE = 0x20
KIND_MON_SYNC = 0x21
# Wide-coordinate variants keep the original byte counts and leave velocities,
# aim, ride epochs and Sector 5 gameplay in their original units.
KIND_STATE_WIDE = 0x22
KIND_MON_SYNC_WIDE = 0x23
NARROW_POSITION = 100
WIDE_POSITION = 40  # 2.5 cm, ±819.175 world units
AXES = ("x", "y", "z")
EVENT_POSITIONS = frozenset({"devirt", "edevirt", "virt", "pickup", "mon_cast", "sector_trip"})


def position_scale(values):
    return WIDE_POSITION if any(abs(float(x)) > 327.67 for x in values) else NARROW_POSITION

MODES = ("PvP", "XANA", "Arena")
MODE_PVP = 0
MODE_COOP = 1
MODE_ARENA = 2
TEAM_MODES = (MODE_COOP, MODE_ARENA)

SECTORS = ("Forest", "Desert", "Ice", "Mountain", "Sector 5")
SECTOR_RANDOM = 255
CHARS = ("Odd", "Aelita", "Yumi", "Ulrich", "William")
MONSTERS = ("Kankrelat", "Blok", "Hornet", "Megatank", "Krab", "Tarantula", "Creeper", "Manta", "Possessed William")

REPEATS = 4            # send each recent event across this many consecutive packets
MAX_EVENTS = 6         # maximum event records carried by a single state packet
MAX_MONS = 10          # maximum monster records carried by a 1 Hz co-op sync packet

FIELDS = (
    "x", "y", "z",
    "vx", "vy", "vz",
    "yaw", "pitch",
    "hp", "char_id", "flags", "vehicle_hp",
    "score", "kills", "deaths",
)

VEHICLES = {0: 0, 2: 2, 3: 1, 4: 4}  # Odd, Yumi, Ulrich, William


def valid_pickup(event, char_id, mode=None):
    if mode == MODE_ARENA and event["k"] == "pickup":
        # Arena has shared vehicle pads and a life refill.
        return 0 <= event["v2"] <= 3
    return event["k"] != "pickup" or event["v2"] == 3 or event["v2"] == VEHICLES.get(char_id)


EV_NAMES = {
    1: "fire",         # a,b,c = dir/target scaled, v1 = weapon/proj kind
    2: "hit",          # by = attacker, tgt = victim, v1 = dmg, v2 = crit/flags
    3: "devirt",       # by = killer seat (254 = monster/sea), tgt = victim, a,b,c = xyz
    4: "ability",      # by = seat, v1 = char_id, v2 = phase
    5: "pickup",       # by = seat, v1 = pad_idx, v2 = pickup kind (3 = recharge, 4 = Black Manta)
    6: "tower_flip",   # by = owner seat (255 = neutral), v1 = tower pct
    7: "mon_hit",      # by = seat, tgt = mon_id, v1 = dmg, v2 = crit_eye
    8: "tower_deact",  # by = seat, v1 = wave
    10: "mon_cast",    # host starts a telegraph, a/b/c = aim point, tgt = monster ID, v1 = attack, v2 = target seat
    11: "xana_fire",   # host-fired attack from a possessed warrior
    9: "player_hurt",  # by = mon_id, tgt = victim seat, v1 = dmg
    12: "swap",        # co-op replacement request: by = seat, tgt = char_id (255 = spectate), v1 = nonce
    13: "virt",        # (re)virtualization: by = seat, tgt = char_id, a/b/c = landing point, v1 = kind
    18: "sector_trip",  # guest travel request, verified by host against player position
    17: "sector_hold",  # leased Interface input, validated by the host
    16: "sector_key",  # Carthage switch request, validated against the sender position
    15: "ride",        # request: a = offer epoch, by = authenticated seat, tgt = driver character, v1 = action, v2 = actor character
    14: "edevirt",     # host-resolved defeat of an entity: by = killer, tgt = char_id, a/b/c = xyz, v1 = outcome
}
EV_CODES = {name: code for code, name in EV_NAMES.items()}

# Header layout (34 bytes):
#   kind (B), room (3s), seat (B), seq (H), t_ms (i),
#   char_id (B), hp (B), flags (B),
#   x (h), y (h), z (h), vx (h), vy (h), vz (h),
#   yaw (H), pitch (b), score (H), kills (B), deaths (B), nev (B)
HEAD = struct.Struct(">B3sBHiBBBhhhhhhHbHBBB")
assert HEAD.size == 34

# Compact reliable-by-repetition event record (12 bytes):
#   seq (B), kind (B), a (h), b (h), c (h), by (B), tgt (B), v1 (B), v2 (B)
EVENT = struct.Struct(">BBhhhBBBB")
assert EVENT.size == 12

# After the events, current clients may send one vehicle HP byte (0..150).
# The optional 5-byte RTT marker always comes last.
LAT = struct.Struct(">Bi")
LAT_MARK = 0xA8

# Co-op X.A.N.A. monster reconciliation header (14 bytes) + 9-byte monster records
#   kind (B=0x21), room (3s), wave (B), tower_pct (B), flags (B), n_mons (B), team_score (H), t_ms (i)
MON_HEAD = struct.Struct(">B3sBBBBHi")
assert MON_HEAD.size == 14

# Monster record (9 bytes):
#   mon_id (B), mtype (B), x (h), y (h), z (h), hp (B)
MON_REC = struct.Struct(">BBhhhB")
assert MON_REC.size == 9

_TWO_PI = 6.283185307179586
_HALF_PI = 1.5707963267948966


def _i16(v: float, scale: float = 100.0) -> int:
    return max(-32767, min(32767, round(float(v) * scale)))


def _u8(v: int) -> int:
    return max(0, min(255, int(v)))


def _u16(v: int) -> int:
    return max(0, min(65535, int(v)))


# Surveyed co-op tower layouts (tools/games/lyoko/build_lyoko_tower_sites.cjs). The host picks one per match
# and every station loads the same file, so only the layout index travels with the start message.
TOWER_SITES = Path(__file__).resolve().parent.parent / "web" / "static" / "models" / "lyoko" / "tower-sites.json"
_layout_cache: dict | None = None


def tower_layouts() -> dict[int, list[tuple[int, int]]]:
    """Ordered (corrupted, clean) site pairs per sector; empty when the survey file is missing."""
    global _layout_cache
    if _layout_cache is None:
        try:
            data = json.loads(TOWER_SITES.read_text())
            _layout_cache = {i: [tuple(int(v) for v in lay["t"][:2]) for lay in sec.get("layouts") or ()]
                             for i, sec in enumerate(data.get("sectors") or ())}
        except (OSError, ValueError, TypeError, KeyError, AttributeError):
            _layout_cache = {}
    return _layout_cache


def choose_layout(sector: int, seed: int, previous: tuple[int, int] | None = None) -> int | None:
    """Seeded layout choice that avoids the previous match's tower pair (either way round)."""
    pairs = tower_layouts().get(sector) or []
    if not pairs:
        return None
    rng = random.Random((int(seed) * 2654435761 + 0x5EED + sector) & 0xFFFFFFFF)
    fresh = [i for i, p in enumerate(pairs) if previous is None or set(p) != set(previous)]
    other = [i for i, p in enumerate(pairs) if tuple(p) != tuple(previous or ())]
    return rng.choice(fresh or other or list(range(len(pairs))))


def unique_coop_chars(players: list[int], chars: dict[str, int]) -> dict[str, int]:
    """Co-op uses each warrior at most once: later duplicates take the first free warrior,
    keeping Aelita for last so the AI ally can fill her role."""
    out, taken = {}, set()
    for addr in players:
        c = chars.get(str(addr))
        if c is None or c in taken or c not in range(len(CHARS)):
            free = [x for x in (0, 2, 3, 4, 1) if x not in taken]
            c = free[0] if free else 0
        out[str(addr)] = c
        taken.add(c)
    return out


def resolve_sector(opt_sector: int, seed: int) -> int:
    """Resolve user-selected sector (or ``255`` Random) into ``0..4`` from ``seed``."""
    try:
        s = int(opt_sector)
    except (TypeError, ValueError):
        return int(seed) % len(SECTORS)
    if 0 <= s < len(SECTORS):
        return s
    return abs(int(seed)) % len(SECTORS)


def pack_state(
    room3: bytes,
    seat: int,
    seq: int,
    t_ms: int,
    st: dict,
    events=(),
    ping_ms=None,
) -> bytes:
    """Pack a 34-byte player state header plus up to ``MAX_EVENTS`` events and optional ping."""
    yaw_rad = float(st.get("yaw", 0.0)) % _TWO_PI
    yaw_u16 = round((yaw_rad / _TWO_PI) * 65535.0) & 0xFFFF
    pitch_rad = max(-_HALF_PI, min(_HALF_PI, float(st.get("pitch", 0.0))))
    pitch_i8 = max(-127, min(127, round((pitch_rad / _HALF_PI) * 127.0)))

    evs = tuple(events)[:MAX_EVENTS]
    char_id = max(0, min(len(CHARS) - 1, int(st.get("char_id", 0))))
    hp = max(0, min(300, int(st.get("hp", 100))))
    flags = _u8(st.get("flags", 1))
    score = _u16(st.get("score", 0))
    kills = _u8(st.get("kills", 0))
    deaths = _u8(st.get("deaths", 0))

    pos_scale = position_scale([st.get(k, 0) for k in AXES] + [
        e.get(k, 0) for e in evs if e.get("k") in EVENT_POSITIONS for k in ("a", "b", "c")
    ])
    head = HEAD.pack(
        KIND_STATE if pos_scale == NARROW_POSITION else KIND_STATE_WIDE,
        room3[:3].ljust(3, b"\x00"),
        seat & 3,
        seq & 0xFFFF,
        int(t_ms),
        char_id,
        min(hp, 255),
        flags,
        _i16(st.get("x", 0.0), pos_scale),
        _i16(st.get("y", 0.0), pos_scale),
        _i16(st.get("z", 0.0), pos_scale),
        _i16(st.get("vx", 0.0)),
        _i16(st.get("vy", 0.0)),
        _i16(st.get("vz", 0.0)),
        yaw_u16,
        pitch_i8,
        score,
        kills,
        deaths,
        len(evs),
    )
    parts = [head]
    for e in evs:
        ev_scale = pos_scale if e.get("k") in EVENT_POSITIONS else NARROW_POSITION
        parts.append(EVENT.pack(
            _u8(e.get("seq", 0)),
            _u8(EV_CODES.get(e.get("k"), 0)),
            _i16(e.get("a", 0.0), ev_scale),
            _i16(e.get("b", 0.0), ev_scale),
            _i16(e.get("c", 0.0), ev_scale),
            _u8(e.get("by", seat)),
            _u8(e.get("tgt", 255)),
            _u8(e.get("v1", 0)),
            _u8(e.get("v2", 0)),
        ))
    # Preserve the legacy header. Excess life points follow the vehicle byte.
    if "vehicle_hp" in st or hp > 255:
        parts.append(bytes([max(0, min(150, int(st.get("vehicle_hp", 0))))]))
    if hp > 255:
        parts.append(bytes([hp - 255]))
    if ping_ms is not None:
        parts.append(LAT.pack(LAT_MARK, int(ping_ms)))
    return b"".join(parts)


def unpack_state(data: bytes):
    """Unpack a broadcast ``KIND_STATE`` datagram, or return ``None`` if invalid."""
    if len(data) < HEAD.size or data[0] not in (KIND_STATE, KIND_STATE_WIDE):
        return None
    (
        _, room3, seat, seq, t_ms,
        char_id, hp, flags,
        x, y, z, vx, vy, vz,
        yaw_u16, pitch_i8, score, kills, deaths, nev,
    ) = HEAD.unpack_from(data, 0)
    pos_scale = WIDE_POSITION if data[0] == KIND_STATE_WIDE else NARROW_POSITION
    if char_id >= len(CHARS) or nev > MAX_EVENTS:
        return None
    need = HEAD.size + nev * EVENT.size
    extra = len(data) - need
    if extra not in (0, 1, 2, LAT.size, 1 + LAT.size, 2 + LAT.size):
        return None
    events = []
    off = HEAD.size
    for _ in range(nev):
        es, ek, a, b, c, by, tgt, v1, v2 = EVENT.unpack_from(data, off)
        off += EVENT.size
        k = EV_NAMES.get(ek)
        if k is not None:
            ev_scale = pos_scale if k in EVENT_POSITIONS else NARROW_POSITION
            events.append({
                "seq": es, "k": k,
                "a": a / ev_scale, "b": b / ev_scale, "c": c / ev_scale,
                "by": by, "tgt": tgt, "v1": v1, "v2": v2,
            })
    vehicle = {}
    if extra in (1, 2, 1 + LAT.size, 2 + LAT.size):
        if data[need] > 150:
            return None
        vehicle["vehicle_hp"] = data[need]
        need += 1
    if extra in (2, 2 + LAT.size):
        if hp != 255 or not 1 <= data[need] <= 45:
            return None
        hp += data[need]
        need += 1
    ping = None
    if len(data) == need + LAT.size:
        mark, ts = LAT.unpack_from(data, need)
        if mark != LAT_MARK:
            return None
        ping = ts
    return {
        "room": room3,
        "seat": seat,
        "seq": seq,
        "t": t_ms,
        "state": {
            "x": x / pos_scale, "y": y / pos_scale, "z": z / pos_scale,
            "vx": vx / 100.0, "vy": vy / 100.0, "vz": vz / 100.0,
            "yaw": round((yaw_u16 / 65535.0) * _TWO_PI, 4),
            "pitch": round((pitch_i8 / 127.0) * _HALF_PI, 4),
            **vehicle,
            "hp": hp,
            "char_id": char_id,
            "flags": flags,
            "score": score,
            "kills": kills,
            "deaths": deaths,
        },
        "events": events,
        "ping": ping,
    }


# Optional host mission snapshot, appended after the ordinary monster records (version 2, 36 bytes):
#   phase (B), target char_id (B, 255 = none), n_converted (B), diverted (B), phase age in tenths (H),
#   Scyphozoa, captive and AI-ally positions (9h, centimetres), captive HP (H), captive flags (B: high nibble ride epoch),
#   ally HP (H), ally flags (B: low nibble original flags, high nibble ride state), registry (B: bits 0..4 = characters, 0x20 = Sector 5 Key, 0x80 = AI ally),
#   roster (4B: status | respawns_left << 3 | char_id << 5 per seat, 0xFF = no seat),
#   corrupted-Aelita code progress in tenths of a second (B, 0..30).
# Each corrupted warrior follows as 8 bytes: char_id | owner_seat << 3 (7 = abandoned), x, y, z (h), HP (B).
MISSION = struct.Struct(">BBBBH9hHBHBB4BB")
assert MISSION.size == 36
# Version 1 (30 bytes, seat-addressed, no registry or roster) is still decoded.
MISSION_V1 = struct.Struct(">BBBBH9hHBHB")
CONVERTED = struct.Struct(">BhhhB")
MISSION_AXES = ("sx", "sy", "sz", "x", "y", "z", "ax", "ay", "az")
MISSION_PHASES = range(7)  # waiting, stalking, grabbing, possessed, reaching, returning, clear (no encounter)
NO_CHAR = 7
ROSTER_NONE = 0xFF


def _roster_byte(b) -> bool:
    return 0 <= b <= 255 and (b & 7) <= 4 and (b >> 5) in (0, 1, 2, 3, 4, NO_CHAR)


# Optional Sector 5 trailer. Phase also identifies the scenario. Centiseconds
# and hundredths of a percent fit in 16 bits without changing older missions.
SECTOR5 = struct.Struct(">BBBB6H")
S5_PHASES = ("DEFEND", "FIND_KEY", "INTERFACE_DOWNLOAD")
S5_STATUS = ("ACTIVE", "VICTORY", "DEFEAT")


# A tagged travel trailer follows the optional objective. Age is measured
# in host milliseconds and the SCIPIO pickup point uses signed centimetres.
TRAVEL = struct.Struct(">BBBBBHIhhh")
TRAVEL_STATES = ("SURFACE", "SCIPIO", "TRANSPORTER_IN", "ARENA_GATE_OPEN",
                 "ELEVATOR_ASCENT", "TERRACE", "TUNNEL_OPENING", "TUNNEL_EXIT", "SURFACE_ARRIVAL",
                 "WAY_TOWER_SELECT", "WAY_TOWER_DROP", "WAY_TOWER_STREAM", "WAY_TOWER_ARRIVE")
WAY_TOWER_STATES = ("WAY_TOWER_SELECT", "WAY_TOWER_DROP", "WAY_TOWER_STREAM", "WAY_TOWER_ARRIVE")
SURFACE_TRAVEL_STATES = ("SURFACE", "SCIPIO", "SURFACE_ARRIVAL", *WAY_TOWER_STATES)


def clean_travel(t):
    if not isinstance(t, dict):
        return None
    state, world, target = t.get("state"), t.get("world"), t.get("targetSector")
    if state not in TRAVEL_STATES or type(world) is not int or world not in range(5):
        return None
    if (world < 4) != (state in SURFACE_TRAVEL_STATES):
        return None
    if target is not None and (type(target) is not int or target not in range(5)):
        return None
    if state in ("TUNNEL_OPENING", "TUNNEL_EXIT"):
        if target not in range(4):
            return None
    elif state in ("WAY_TOWER_SELECT", "WAY_TOWER_DROP", "WAY_TOWER_STREAM"):
        if target not in range(4) or target == world:
            return None
    elif target != {"SCIPIO": 4, "SURFACE_ARRIVAL": world, "WAY_TOWER_ARRIVE": world}.get(state):
        return None
    serial, age, started, origin = (t.get(k) for k in ("serial", "age", "started", "origin"))
    if (type(serial) is not int or not 0 <= serial <= 65535 or type(started) is not bool
            or type(age) is not int or not 0 <= age < 1 << 32 or not isinstance(origin, (list, tuple))
            or len(origin) != 3 or any(type(x) not in (int, float) or not -32767 / WIDE_POSITION <= x <= 32767 / WIDE_POSITION for x in origin)):
        return None
    scale = position_scale(origin)
    return dict(state=state, world=world, targetSector=target, serial=serial, age=age,
                started=started, origin=[_i16(x, scale) / scale for x in origin])


def pack_travel(t):
    target = t["targetSector"]
    scale = position_scale(t["origin"])
    return TRAVEL.pack(0xA5 if scale == NARROW_POSITION else 0xA6, TRAVEL_STATES.index(t["state"]), t["world"], 255 if target is None else target,
                       t["started"], t["serial"], t["age"], *(_i16(x, scale) for x in t["origin"]))


def unpack_travel(data):
    tag, state, world, target, started, serial, age, *origin = TRAVEL.unpack(data)
    if tag not in (0xA5, 0xA6) or state >= len(TRAVEL_STATES) or started > 1:
        return None
    scale = WIDE_POSITION if tag == 0xA6 else NARROW_POSITION
    return clean_travel(dict(state=TRAVEL_STATES[state], world=world, targetSector=None if target == 255 else target,
                             started=bool(started), serial=serial, age=age, origin=[x/scale for x in origin]))


def clean_sector5(raw):
    if not isinstance(raw, dict):
        return None
    try:
        phase, status, running, wave = (raw[k] for k in ("phase", "status", "timerRunning", "wave"))
        scenario = "CORE_DEFENSE" if phase == "DEFEND" else "KEY_RUN"
        if (phase not in S5_PHASES or status not in S5_STATUS or raw["scenario"] != scenario
                or type(running) is not bool or (running and (phase != "FIND_KEY" or status != "ACTIVE"))
                or type(wave) is not int or wave not in (1, 2, 3)):
            return None
        layers = raw["coreLayers"]
        if (not isinstance(layers, (list, tuple)) or len(layers) != 3
                or any(type(v) is not int or not 0 <= v <= cap for v, cap in zip(layers, (1000, 1000, 500)))):
            return None
        result = dict(scenario=scenario, phase=phase, status=status, timerRunning=running,
                      wave=wave, coreLayers=list(layers))
        for key, maximum in (("timerSeconds", 150), ("downloadProgress", 100), ("aelitaDrain", 100)):
            v = raw[key]
            if type(v) not in (int, float) or not 0 <= v <= maximum:
                return None
            result[key] = round(v * 100) / 100
        return result
    except KeyError:
        return None


def pack_sector5(s):
    return SECTOR5.pack(S5_PHASES.index(s["phase"]), S5_STATUS.index(s["status"]),
                        s["timerRunning"], s["wave"], round(s["timerSeconds"] * 100),
                        *s["coreLayers"], round(s["downloadProgress"] * 100), round(s["aelitaDrain"] * 100))


def unpack_sector5(data):
    phase, status, running, wave, timer, outer, inner, core, progress, drain = SECTOR5.unpack(data)
    if phase >= len(S5_PHASES) or status >= len(S5_STATUS) or running > 1:
        return None
    return clean_sector5(dict(scenario="CORE_DEFENSE" if phase == 0 else "KEY_RUN",
                              phase=S5_PHASES[phase], status=S5_STATUS[status], timerRunning=bool(running),
                              wave=wave, timerSeconds=timer/100, coreLayers=[outer, inner, core],
                              downloadProgress=progress/100, aelitaDrain=drain/100))


def clean_mission(raw, scale=None):
    """Validate and normalise a co-op mission snapshot (current or legacy field names)."""
    if not isinstance(raw, dict):
        return None
    try:
        phase = int(raw["phase"])
        target = int(raw["target"] if raw.get("target") is not None else raw["seat"])
        converted = raw.get("converted", [])
        if (phase not in MISSION_PHASES or target not in (*range(len(CHARS)), 255)
                or not isinstance(converted, list) or len(converted) > len(CHARS) - 1):
            return None
        if scale is None:
            scale = position_scale([raw[k] for k in MISSION_AXES] + [q[k] for q in converted for k in AXES])
        allies = []
        for q in converted:
            char = int(q["c"] if q.get("c") is not None else q["seat"])
            owner = int(q["o"] if q.get("o") is not None else q.get("seat", NO_CHAR))
            if char not in range(len(CHARS)) or owner not in (0, 1, 2, 3, NO_CHAR) or any(a["c"] == char for a in allies):
                return None
            allies.append(dict(c=char, o=owner, hp=_u8(q["hp"]), **{k: _i16(q[k], scale) / scale for k in AXES}))
        roster = raw.get("roster") or []
        if not isinstance(roster, (list, tuple)) or len(roster) > 4:
            return None
        roster = [int(b) for b in roster]
        if not all(_roster_byte(b) for b in roster):
            return None
        used = int(raw.get("used", 0))
        code = int(raw.get("code", 0))
        if not 0 <= used <= 255 or not 0 <= code <= 255:
            return None
        extra = {}
        if "travel" in raw:
            extra["travel"] = clean_travel(raw["travel"])
            if extra["travel"] is None:
                return None
        if "sector5" in raw:
            extra["sector5"] = clean_sector5(raw["sector5"])
            if extra["sector5"] is None:
                return None
        return dict(**extra, phase=phase, target=target, converted=allies, diverted=int(bool(raw.get("diverted", 0))),
                    ahp=min(300, _u16(raw["ahp"])), aflags=_u8(raw["aflags"]), age=_u16(raw["age"]),
                    hp=min(300, _u16(raw["hp"])), flags=_u8(raw["flags"]), used=used & 0xBF,
                    roster=roster, code=min(30, code), **{k: _i16(raw[k], scale) / scale for k in MISSION_AXES})
    except (ValueError, OverflowError, TypeError, KeyError, AttributeError):
        return None


def pack_mission(objective, scale=NARROW_POSITION) -> bytes:
    roster = list(objective["roster"]) + [ROSTER_NONE] * (4 - len(objective["roster"]))
    parts = [MISSION.pack(objective["phase"], objective["target"], len(objective["converted"]), objective["diverted"],
                          objective["age"], *(_i16(objective[k], scale) for k in MISSION_AXES), objective["hp"],
                          objective["flags"], objective["ahp"], objective["aflags"], objective["used"],
                          *roster, objective["code"])]
    for q in objective["converted"]:
        parts.append(CONVERTED.pack(q["c"] | q["o"] << 3, _i16(q["x"], scale), _i16(q["y"], scale), _i16(q["z"], scale), q["hp"]))
    if "sector5" in objective:
        parts.append(pack_sector5(objective["sector5"]))
    if "travel" in objective:
        parts.append(pack_travel(objective["travel"]))
    return b"".join(parts)


def unpack_mission(data: bytes, off: int, scale=NARROW_POSITION):
    """Decode the snapshot at ``off`` (version by length); ``None`` if malformed."""
    rest = len(data) - off
    if rest < 3:
        return None
    n = data[off + 2]
    if n > len(CHARS) - 1:
        return None
    travel = None
    if rest - MISSION.size - n * CONVERTED.size in (TRAVEL.size, TRAVEL.size + SECTOR5.size):
        travel = unpack_travel(data[-TRAVEL.size:])
        if travel is None:
            return None
        data = data[:-TRAVEL.size]
        rest -= TRAVEL.size
    sector5 = None
    if rest == MISSION.size + n * CONVERTED.size + SECTOR5.size:
        sector5 = unpack_sector5(data[-SECTOR5.size:])
        if sector5 is None:
            return None
        data = data[:-SECTOR5.size]
        rest -= SECTOR5.size
    if rest == MISSION.size + n * CONVERTED.size:
        (phase, target, n, diverted, age, *vals) = MISSION.unpack_from(data, off)
        coords, (hp, bits, ahp, aflags, used, *roster), code = vals[:9], vals[9:-1], vals[-1]
        roster = list(roster)
        while roster and roster[-1] == ROSTER_NONE:
            roster.pop()
        converted = [dict(c=b & 7, o=(b >> 3) & 7, x=x / scale, y=y / scale, z=z / scale, hp=h)
                     for b, x, y, z, h in CONVERTED.iter_unpack(data[off + MISSION.size:])]
        raw = dict(phase=phase, target=target, converted=converted, diverted=diverted, age=age, hp=hp, flags=bits,
                   ahp=ahp, aflags=aflags, used=used, roster=roster, code=code)
    elif rest == MISSION_V1.size + n * CONVERTED.size:
        phase, seat, n, diverted, age, *coords, hp, bits, ahp, aflags = MISSION_V1.unpack_from(data, off)
        converted = [dict(seat=i, x=x / scale, y=y / scale, z=z / scale, hp=h)
                     for i, x, y, z, h in CONVERTED.iter_unpack(data[off + MISSION_V1.size:])]
        raw = dict(phase=phase, seat=seat, converted=converted, diverted=diverted, age=age, hp=hp, flags=bits,
                   ahp=ahp, aflags=aflags)
    else:
        return None
    if travel is not None:
        raw["travel"] = travel
    if sector5 is not None:
        raw["sector5"] = sector5
    raw.update(zip(MISSION_AXES, (v / scale for v in coords)))
    return clean_mission(raw, scale)


def pack_mon_sync(
    room3: bytes,
    wave: int,
    tower_pct: int,
    flags: int,
    team_score: int,
    t_ms: int,
    mons=(),
    mission=None,
) -> bytes:
    """Pack a lightweight 1 Hz Co-op X.A.N.A. monster reconciliation packet."""
    recs = tuple(mons)[:MAX_MONS]
    objective = clean_mission(mission)
    values = [m.get(k, 0) for m in recs for k in AXES]
    if objective is not None:
        values.extend(objective[k] for k in MISSION_AXES)
        values.extend(q[k] for q in objective["converted"] for k in AXES)
    pos_scale = position_scale(values)
    parts = [MON_HEAD.pack(
        KIND_MON_SYNC if pos_scale == NARROW_POSITION else KIND_MON_SYNC_WIDE,
        room3[:3].ljust(3, b"\x00"),
        max(1, min(15, int(wave))),
        max(0, min(100, int(tower_pct))),
        _u8(flags),
        len(recs),
        _u16(team_score),
        int(t_ms),
    )]
    for m in recs:
        parts.append(MON_REC.pack(
            _u8(m.get("id", 0)),
            max(0, min(len(MONSTERS) - 1, int(m.get("type", 0)))),
            _i16(m.get("x", 0.0), pos_scale),
            _i16(m.get("y", 0.0), pos_scale),
            _i16(m.get("z", 0.0), pos_scale),
            _u8(m.get("hp", 0)),
        ))
    if objective is not None:
        parts.append(pack_mission(objective, pos_scale))
    return b"".join(parts)


def unpack_mon_sync(data: bytes):
    """Unpack a Co-op ``KIND_MON_SYNC`` packet, or return ``None`` if invalid."""
    if len(data) < MON_HEAD.size or data[0] not in (KIND_MON_SYNC, KIND_MON_SYNC_WIDE):
        return None
    _, room3, wave, tower_pct, flags, n_mons, team_score, t_ms = MON_HEAD.unpack_from(data, 0)
    pos_scale = WIDE_POSITION if data[0] == KIND_MON_SYNC_WIDE else NARROW_POSITION
    end = MON_HEAD.size + n_mons * MON_REC.size
    if n_mons > MAX_MONS or len(data) < end:
        return None
    mons = []
    off = MON_HEAD.size
    for _ in range(n_mons):
        mid, mtype, x, y, z, hp = MON_REC.unpack_from(data, off)
        off += MON_REC.size
        if mtype < len(MONSTERS):
            mons.append({
                "id": mid,
                "type": mtype,
                "x": x / pos_scale,
                "y": y / pos_scale,
                "z": z / pos_scale,
                "hp": hp,
            })
    extra = {}
    if len(data) > end:
        objective = unpack_mission(data, end, pos_scale)
        if objective is None:
            return None
        extra["mission"] = objective
    return {
        **extra,
        "room": room3,
        "wave": wave,
        "tower_pct": min(100, tower_pct),
        "flags": flags,
        "team_score": team_score,
        "t": t_ms,
        "mons": mons,
    }


def slot_period(node) -> float:
    """Estimate TD-CDMA idle cycle duration from the active network node (or ~0.10 s)."""
    mac = getattr(node, "mac", None)
    if mac is None:
        return 0.1
    try:
        return max(0.05, len(mac.frame.slots) * mac.frame.slot_dur)
    except AttributeError:
        return 0.1


def smoke_verify() -> dict:
    """Self-test packet packing/unpacking sizes and round-trips."""
    r3 = b"\xab\xcd\xef"
    st = {
        "x": 12.34, "y": 4.5, "z": -18.2,
        "vx": 1.2, "vy": -0.5, "vz": 5.4,
        "yaw": 1.57, "pitch": -0.25,
        "hp": 85, "char_id": 2, "flags": 5,
        "score": 42, "kills": 3, "deaths": 1,
    }
    base = pack_state(r3, 1, 77, 12345, st)
    assert len(base) == 34, len(base)
    ev = [{"seq": 3, "k": "hit", "a": 1.0, "b": 2.0, "c": -3.0, "by": 1, "tgt": 0, "v1": 25, "v2": 1}]
    pkt = pack_state(r3, 1, 78, 12445, st, ev, ping_ms=12000)
    up = unpack_state(pkt)
    assert up is not None and up["seat"] == 1 and up["state"]["hp"] == 85
    assert up["events"] and up["events"][0]["k"] == "hit" and up["ping"] == 12000
    mon_pkt = pack_mon_sync(r3, 2, 60, 1, 150, 22000, [
        {"id": 1, "type": 0, "x": 5.0, "y": 1.0, "z": -6.0, "hp": 45},
        {"id": 2, "type": 3, "x": -10.0, "y": 1.0, "z": 12.0, "hp": 220},
    ])
    um = unpack_mon_sync(mon_pkt)
    assert um is not None and len(um["mons"]) == 2 and um["mons"][1]["type"] == 3
    # Mission snapshot v2: Aelita targeted, one abandoned corrupted warrior, a 2-seat roster.
    mission = dict.fromkeys(MISSION_AXES, 1.5)
    mission.update(phase=4, target=1, age=7, hp=100, flags=4, ahp=0, aflags=0, diverted=0, used=0x07, code=0,
                   roster=[0 | 3 << 3 | 0 << 5, 1 | 2 << 3 | 2 << 5],
                   converted=[{"c": 2, "o": NO_CHAR, "x": 3.0, "y": 0.5, "z": -2.0, "hp": 64}])
    mission_pkt = pack_mon_sync(r3, 2, 60, 1, 150, 22000, [], mission)
    um = unpack_mon_sync(mission_pkt)
    assert um is not None and um["mission"] == clean_mission(mission)
    assert len(mission_pkt) == MON_HEAD.size + MISSION.size + CONVERTED.size
    # Version 1 packets (seat-addressed) still decode.
    v1 = MON_HEAD.pack(KIND_MON_SYNC, r3, 1, 100, 0, 0, 0, 0) + MISSION_V1.pack(3, 0, 0, 0, 10, *([0] * 9), 100, 4, 0, 0)
    legacy = unpack_mon_sync(v1)
    assert legacy is not None and legacy["mission"]["target"] == 0 and legacy["mission"]["phase"] == 3
    return {"head_bytes": len(base), "ev_bytes": len(pkt), "mon_bytes": len(mon_pkt), "mission_bytes": len(mission_pkt)}
