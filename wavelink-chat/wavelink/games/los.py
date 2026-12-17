"""Last One Standing: the battle royale's datagram format over the radio.

Like Slot Rush, every station runs the match itself (the same seed, so the same island, loot
and storm) and is the authority on its own player.  In each of its time slots it broadcasts
its player's newest state as one unacknowledged datagram on the game broadcast code (Walsh
code 5, GAME_CODE), like every game's broadcasts.  Events (a hit on another player, loot taken, an item dropped or
thrown, a vehicle hit, a barricade) ride in the same packets and are repeated in the next
REPEATS packets, so one lost packet loses nothing.

The hub does not look inside the player state or the events: the game packs them (see
client/src/net/radio.ts in the game's source) and the hub frames, repeats, de-duplicates and
times them.  That keeps the packet within one game-mode slot (Slot Rush's car update size).

Packet (big-endian)::

    0  kind 0x40        1-3  room id        4  seat          5  sequence number
    6  t: ms since the match clock's start (host clock, uint24)
    9  body length (low 5 bits) | number of events << 5
    10 body (player state, <= MAX_BODY bytes)
       events: kind (uint8), id (uint8), payload (EVENT_PAYLOAD bytes)
       latency trailer (optional, as Slot Rush's): 0xA7, built (uint16 ms), lead (uint16 ms)
"""
from __future__ import annotations

import struct

KIND_STATE = 0x40
HEAD = struct.Struct(">B3sBB3sB")
assert HEAD.size == 10
MAX_BODY = 31                     # 5 bits of length
EVENT_PAYLOAD = 10
EVENT_SIZE = 2 + EVENT_PAYLOAD
MAX_EVENTS = 7                    # 3 bits of count (the most a receiver takes)
REPEATS = 3                       # each event is sent in 1 + REPEATS packets
SLOT_BYTES = 59                   # what a game-mode slot keeps for one update (Slot Rush's car update)
LAT = struct.Struct(">BHH")
LAT_MARK = 0xA7
EV_KINDS = range(1, 32)           # the game's own event codes


def _u16(v: float) -> int:
    return max(0, min(65535, int(round(v))))


def slot_events(body_len: int, with_lat: bool = True) -> int:
    """How many events fit beside a body of body_len bytes in one game-mode slot."""
    room = SLOT_BYTES - HEAD.size - body_len - (LAT.size if with_lat else 0)
    return max(0, min(MAX_EVENTS, room // EVENT_SIZE))


def pack_state(rid: bytes, seat: int, seq: int, t_ms: int, body: bytes, events=(), lat=None) -> bytes:
    """body: the game's packed player state.  events: (kind, id, payload bytes) tuples.
    lat: (built, lead) in ms for the latency trailer, or None."""
    if len(body) > MAX_BODY:
        raise ValueError("player state too long")
    events = list(events)[:MAX_EVENTS]
    t = max(0, min((1 << 24) - 1, int(t_ms)))
    head = HEAD.pack(KIND_STATE, rid, seat & 0xFF, seq & 0xFF, t.to_bytes(3, "big"),
                     len(body) | (len(events) << 5))
    evs = b"".join(bytes((int(k) & 0xFF, int(i) & 0xFF)) + bytes(p).ljust(EVENT_PAYLOAD, b"\0")[:EVENT_PAYLOAD]
                   for k, i, p in events)
    tail = LAT.pack(LAT_MARK, _u16(lat[0]), _u16(lat[1])) if lat is not None else b""
    return head + bytes(body) + evs + tail


def unpack_state(b: bytes) -> dict | None:
    if len(b) < HEAD.size or b[0] != KIND_STATE:
        return None
    _, rid, seat, seq, t3, info = HEAD.unpack_from(b)
    blen, nev = info & 0x1F, info >> 5
    off = HEAD.size
    if off + blen + nev * EVENT_SIZE > len(b):
        return None
    out = dict(rid=rid, seat=seat, seq=seq, t=int.from_bytes(t3, "big"), b=bytes(b[off:off + blen]), ev=[])
    off += blen
    for _ in range(nev):
        out["ev"].append(dict(k=b[off], id=b[off + 1], p=bytes(b[off + 2:off + EVENT_SIZE])))
        off += EVENT_SIZE
    if off + LAT.size <= len(b) and b[off] == LAT_MARK:
        _, built, lead = LAT.unpack_from(b, off)
        out["lat"] = (built, lead)
    return out
