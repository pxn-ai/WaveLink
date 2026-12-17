"""Binary air-packet codecs and constants for Element Pals (co-op puzzle platformer).

Each station is the authority for its own hero (and, in solo play, its buddy hero) and
broadcasts a compact state packet in its time slot, with recent events repeated across
``REPEATS`` packets (the same reliable-by-repetition scheme as Slot Rush and Code Lyoko).
The room host's browser is the authority for the shared puzzle objects (crates, plates,
gates, lift, key, door) and broadcasts a world sync packet.

Positions are world pixels scaled by 4 into signed 16-bit fields (+-8191 px, 0.25 px steps).
"""

from __future__ import annotations

import struct

KIND_STATE = 0x30
KIND_WORLD = 0x31

CHARS = ("Ripple", "Pebble", "Ember", "Breeze")       # water, earth, fire, air (original cast)
ELEMENTS = ("water", "earth", "fire", "air")
LEVELS = (
    "Meadow Hop",
    "Tower Together",
    "Heavy Crate",
    "Plate Party",
    "Element Gates",
    "Team Lift",
    "Sky Steps",
    "Grand Finale",
)

REPEATS = 4            # each event rides in this many consecutive state packets
MAX_EVENTS = 6
MAX_CRATES = 6
MAX_LIFTS = 4
POS_SCALE = 4.0

NO_KEY = 255           # key holder: free
BUDDY = 8              # key holder 8 + seat = that seat's buddy hero (solo)

EV_NAMES = {
    1: "power",        # x, y = where; v1 = char id; v2 = facing (0 right, 1 left)
    2: "swap",         # v1 = which hero is controlled now (0 main, 1 buddy)
    3: "respawn",      # x, y = respawn point; v1 = 0 main / 1 buddy
    4: "emote",        # v1 = emote id
}
EV_CODES = {name: code for code, name in EV_NAMES.items()}

FIELDS = ("x", "y", "vx", "vy", "char", "flags", "anim", "bx", "by", "bchar", "bflags")

# kind B, room 3s, seat B, seq H, t_ms i, char B, flags B, anim B,
# x h, y h, vx h, vy h, bx h, by h, bchar B, bflags B, nev B
HEAD = struct.Struct(">B3sBHiBBBhhhhhhBBB")
assert HEAD.size == 29

# seq B, kind B, x h, y h, v1 B, v2 B
EVENT = struct.Struct(">BBhhBB")
assert EVENT.size == 8

# kind B, room 3s, level B, nbody B, flags B, key_holder B, kx h, ky h,
# gates I, runes B, door_mask B, t_ms i, ncrate B, nlift B
WORLD_HEAD = struct.Struct(">B3sBBBBhhIBBiBB")
assert WORLD_HEAD.size == 24
CRATE = struct.Struct(">Bhhh")          # id, x, y, vx
assert CRATE.size == 7
LIFT = struct.Struct(">Bhh")            # id, x, y
assert LIFT.size == 5


def _p(v) -> int:
    """World px -> scaled i16."""
    return max(-32767, min(32767, round(float(v) * POS_SCALE)))


def _u8(v) -> int:
    return max(0, min(255, int(v)))


def pack_state(room3: bytes, seat: int, seq: int, t_ms: int, st: dict, events=()) -> bytes:
    evs = tuple(events)[:MAX_EVENTS]
    head = HEAD.pack(
        KIND_STATE,
        room3[:3].ljust(3, b"\x00"),
        seat & 3,
        seq & 0xFFFF,
        int(t_ms),
        max(0, min(len(CHARS) - 1, int(st.get("char", 0)))),
        _u8(st.get("flags", 0)),
        _u8(st.get("anim", 0)),
        _p(st.get("x", 0.0)), _p(st.get("y", 0.0)),
        _p(st.get("vx", 0.0)), _p(st.get("vy", 0.0)),
        _p(st.get("bx", 0.0)), _p(st.get("by", 0.0)),
        max(0, min(len(CHARS) - 1, int(st.get("bchar", 0)))),
        _u8(st.get("bflags", 0)),
        len(evs),
    )
    parts = [head]
    for e in evs:
        parts.append(EVENT.pack(
            _u8(e.get("seq", 0)),
            _u8(EV_CODES.get(e.get("k"), 0)),
            _p(e.get("x", 0.0)), _p(e.get("y", 0.0)),
            _u8(e.get("v1", 0)), _u8(e.get("v2", 0)),
        ))
    return b"".join(parts)


def unpack_state(data: bytes):
    if len(data) < HEAD.size or data[0] != KIND_STATE:
        return None
    (_, room3, seat, seq, t_ms, char, flags, anim,
     x, y, vx, vy, bx, by, bchar, bflags, nev) = HEAD.unpack_from(data, 0)
    if char >= len(CHARS) or bchar >= len(CHARS) or nev > MAX_EVENTS:
        return None
    if len(data) != HEAD.size + nev * EVENT.size:
        return None
    events = []
    off = HEAD.size
    for _ in range(nev):
        es, ek, ex, ey, v1, v2 = EVENT.unpack_from(data, off)
        off += EVENT.size
        k = EV_NAMES.get(ek)
        if k is not None:
            events.append({"seq": es, "k": k, "x": ex / POS_SCALE, "y": ey / POS_SCALE, "v1": v1, "v2": v2})
    return {
        "room": room3,
        "seat": seat,
        "seq": seq,
        "t": t_ms,
        "state": {
            "x": x / POS_SCALE, "y": y / POS_SCALE, "vx": vx / POS_SCALE, "vy": vy / POS_SCALE,
            "char": char, "flags": flags, "anim": anim,
            "bx": bx / POS_SCALE, "by": by / POS_SCALE, "bchar": bchar, "bflags": bflags,
        },
        "events": events,
    }


def pack_world(room3: bytes, w: dict) -> bytes:
    crates = tuple(w.get("crates") or ())[:MAX_CRATES]
    lifts = tuple(w.get("lifts") or ())[:MAX_LIFTS]
    parts = [WORLD_HEAD.pack(
        KIND_WORLD,
        room3[:3].ljust(3, b"\x00"),
        max(0, min(len(LEVELS) - 1, int(w.get("level", 0)))),
        max(1, min(8, int(w.get("nbody", 2)))),
        _u8(w.get("flags", 0)),
        _u8(w.get("key", NO_KEY)),
        _p(w.get("kx", 0.0)), _p(w.get("ky", 0.0)),
        int(w.get("gates", 0)) & 0xFFFFFFFF,
        _u8(w.get("runes", 0)),
        _u8(w.get("door", 0)),
        int(w.get("t", 0)),
        len(crates),
        len(lifts),
    )]
    for c in crates:
        parts.append(CRATE.pack(_u8(c.get("id", 0)), _p(c.get("x", 0.0)), _p(c.get("y", 0.0)), _p(c.get("vx", 0.0))))
    for li in lifts:
        parts.append(LIFT.pack(_u8(li.get("id", 0)), _p(li.get("x", 0.0)), _p(li.get("y", 0.0))))
    return b"".join(parts)


def unpack_world(data: bytes):
    if len(data) < WORLD_HEAD.size or data[0] != KIND_WORLD:
        return None
    (_, room3, level, nbody, flags, key, kx, ky, gates, runes, door, t_ms,
     ncrate, nlift) = WORLD_HEAD.unpack_from(data, 0)
    if level >= len(LEVELS) or ncrate > MAX_CRATES or nlift > MAX_LIFTS or not 1 <= nbody <= 8:
        return None
    if len(data) != WORLD_HEAD.size + ncrate * CRATE.size + nlift * LIFT.size:
        return None
    off = WORLD_HEAD.size
    crates, lifts = [], []
    for _ in range(ncrate):
        cid, x, y, vx = CRATE.unpack_from(data, off)
        off += CRATE.size
        crates.append({"id": cid, "x": x / POS_SCALE, "y": y / POS_SCALE, "vx": vx / POS_SCALE})
    for _ in range(nlift):
        lid, x, y = LIFT.unpack_from(data, off)
        off += LIFT.size
        lifts.append({"id": lid, "x": x / POS_SCALE, "y": y / POS_SCALE})
    return {
        "room": room3, "level": level, "nbody": nbody, "flags": flags, "key": key,
        "kx": kx / POS_SCALE, "ky": ky / POS_SCALE, "gates": gates, "runes": runes, "door": door,
        "t": t_ms, "crates": crates, "lifts": lifts,
    }


def clean_world(w) -> dict | None:
    """Validate a world sync posted by the host's browser (numbers only, in range), or None."""
    if not isinstance(w, dict):
        return None

    def num(v):
        return isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and abs(v) < 1e9

    def intv(k, lo, hi, default):
        v = w.get(k, default)
        return int(v) if type(v) is int and lo <= v <= hi else None

    level = intv("level", 0, len(LEVELS) - 1, 0)
    nbody = intv("nbody", 1, 8, 2)
    flags = intv("flags", 0, 255, 0)
    key = intv("key", 0, 255, NO_KEY)
    gates = intv("gates", 0, 0xFFFFFFFF, 0)
    runes = intv("runes", 0, 255, 0)
    door = intv("door", 0, 255, 0)
    if None in (level, nbody, flags, key, gates, runes, door):
        return None
    if not all(num(w.get(k, 0)) for k in ("kx", "ky", "t")):
        return None
    out = dict(level=level, nbody=nbody, flags=flags, key=key, gates=gates, runes=runes, door=door,
               kx=round(float(w.get("kx", 0)), 2), ky=round(float(w.get("ky", 0)), 2), t=int(w.get("t", 0)),
               crates=[], lifts=[])
    for name, lim, keys in (("crates", MAX_CRATES, ("x", "y", "vx")), ("lifts", MAX_LIFTS, ("x", "y"))):
        raw = w.get(name) or []
        if not isinstance(raw, (list, tuple)):
            return None
        for it in raw[:lim]:
            if not isinstance(it, dict) or type(it.get("id")) is not int or not 0 <= it["id"] <= 255:
                return None
            if not all(num(it.get(k, 0)) for k in keys):
                return None
            out[name].append(dict(id=it["id"], **{k: round(float(it.get(k, 0)), 2) for k in keys}))
    return out


def slot_period(node) -> float:
    mac = getattr(node, "mac", None)
    try:
        return max(0.05, len(mac.frame.slots) * mac.frame.slot_dur)
    except AttributeError:
        return 0.1


def smoke_verify() -> dict:
    r3 = b"\x12\x34\x56"
    st = {"x": 1234.25, "y": -40.5, "vx": 180.0, "vy": -396.0, "char": 3, "flags": 5, "anim": 2,
          "bx": 100.0, "by": 200.0, "bchar": 1, "bflags": 1}
    base = pack_state(r3, 2, 9, 4567, st)
    ev = [{"seq": 7, "k": "power", "x": 300.0, "y": 280.0, "v1": 0, "v2": 1}]
    pkt = pack_state(r3, 2, 10, 4600, st, ev)
    up = unpack_state(pkt)
    assert up and up["seat"] == 2 and up["state"]["x"] == 1234.25 and up["state"]["bchar"] == 1
    assert up["events"][0]["k"] == "power" and up["events"][0]["v2"] == 1
    w = {"level": 7, "nbody": 4, "flags": 1, "key": 9, "kx": 10.0, "ky": 20.0, "gates": 0b1011,
         "runes": 3, "door": 5, "t": 9999,
         "crates": [{"id": 0, "x": 64.0, "y": 96.0, "vx": -40.0}], "lifts": [{"id": 1, "x": 512.0, "y": 300.0}]}
    wp = pack_world(r3, w)
    uw = unpack_world(wp)
    assert uw and uw["key"] == 9 and uw["crates"][0]["vx"] == -40.0 and uw["lifts"][0]["y"] == 300.0
    return {"head_bytes": len(base), "ev_bytes": len(pkt), "world_bytes": len(wp)}
