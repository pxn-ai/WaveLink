"""Race latency, live, on one station: where the age of each car's updates goes.

    python3 tools/radio/race_latency.py                    # this PC's station (http://localhost:8080)
    python3 tools/radio/race_latency.py --every 2 --window 5 --csv race_latency_bob.csv

Run it on every station while a Slot Rush race is on.  Every few seconds it prints, for each car
this station hears, the age of its updates over the last few seconds, split into four parts
(medians, ms):

    built  the state was already this old when the sender's time slot was built (the browser
           posts the car 20 times a second: about 25 ms on average)
    lead   that slot, from being built to leaving the sender's antenna: the transmit pipeline
           (the time until the combiner makes it, plus the TX buffers)
    rx     from reaching our receive chain to the game hub having it: despreading, decoding, MAC
    rest   age - the three above: the receive radio's own buffers and the error of the game
           clocks' sync (it can be negative)

built + lead + rx is measured on each PC's own clock, so unlike the age it doesn't depend on the
clock sync.  Next to it, this station's transmit side (/api/radio): the transmit lead (how early a
slot is handed to the flowgraph) with its floor and spare, the slowest burst's way to the Burst Combiner
over the last 5 s (all bursts, and small ones like a car update), what the TX buffers hold, late bursts,
TX underruns, RX overflows, the cycle.  To compare with the lead before 8 Dec 2026, start WaveLink with
--tx-lead-min 120 --tx-lead-spare 80 (every station the same way: a car's lead is its sender's).

Every printout is also written to a CSV file, one row per car, to compare stations afterwards.
Needs only Python 3 (no packages).  Ctrl+C to stop.
"""
import argparse
import csv
import json
import os
import sys
import time
import urllib.error
import urllib.request

COLS = ["time", "station", "room", "car_seat", "car_station", "rate", "age_med", "age_p90", "built_med",
        "lead_med", "lead_p90", "rx_med", "rest_med", "sum_med", "lost", "seqs", "my_built_med", "my_lead_med",
        "my_lead_p90", "tx_lead_setting_ms", "tx_margin_ms", "tx_buffered_ms", "rx_queued_ms", "tx_late",
        "tx_underruns", "rx_overflows", "cycle_ms", "clock_synced", "clock_rtt_ms", "tx_buffer",
        "tx_lead_floor_ms", "tx_lead_spare_ms", "tx_transit_ms", "tx_transit_small_ms", "tx_lead_jumps", "game_mode",
        "slots_missed"]


def get(url: str, timeout: float = 3.0):
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return json.loads(r.read().decode())


def ms(v) -> str:
    return "  -" if v is None else f"{v * 1e3:4.0f}"


def num(v, digits=1):
    return "" if v is None else round(v, digits)


def find_race(snap: dict, want: str | None):
    for room in snap.get("rooms", []):
        if room.get("g") != "race":
            continue
        if want and room.get("r") != want:
            continue
        if room.get("state") in ("playing", "over"):
            return room
    return None


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--url", default="http://localhost:8080", help="this station's web address")
    ap.add_argument("--every", type=float, default=2.0, help="seconds between printouts")
    ap.add_argument("--window", type=float, default=5.0, help="statistics over the last N seconds")
    ap.add_argument("--room", default=None, help="race room id (default: the race being played)")
    ap.add_argument("--csv", default=None, help="CSV file (default: race_latency_<station>.csv here)")
    a = ap.parse_args()
    try:
        sys.stdout.reconfigure(line_buffering=True)     # (each line at once, also through a pipe or tee)
    except AttributeError:
        pass
    base = a.url.rstrip("/")
    writer, fh, waiting = None, None, False
    try:
        while True:
            try:
                snap = get(base + "/api/gc")
                room = find_race(snap, a.room)
                if room is None:
                    if not waiting:
                        print(f"waiting for a race on {base} (start Slot Rush, or check --url) ...")
                        waiting = True
                    time.sleep(a.every)
                    continue
                waiting = False
                rid, me = room["r"], snap.get("me")
                st = get(f"{base}/api/gc/stats?r={rid}&w={a.window:g}")
                radio = get(base + "/api/radio")
            except (urllib.error.URLError, OSError, ValueError) as e:
                print(f"no answer from {base}: {e}")
                time.sleep(a.every)
                continue
            r = radio.get("radio", {})
            tdma = radio.get("tdma") or {}
            plan = tdma.get("plan") or {}
            missed = (tdma.get("stats") or {}).get("slots_missed", 0)
            clk = room.get("clock") or {}
            players = room.get("players") or []
            names = room.get("names") or {}
            if writer is None:
                path = a.csv or f"race_latency_{names.get(str(me), me)}.csv"
                new = not os.path.exists(path)
                fh = open(path, "a", newline="")
                writer = csv.DictWriter(fh, fieldnames=COLS)
                if new:
                    writer.writeheader()
                print(f"writing {os.path.abspath(path)}")
            tx = (st.get("tx_lat") or {}).get("win") or st.get("tx_lat") or {}
            now = time.strftime("%H:%M:%S")
            if room.get("h") == me:
                clock = "this PC hosts the race (its clock is the reference)"
            else:
                rtt = clk.get("rtt_ms")
                clock = (f"clock {'synced' if clk.get('synced') else 'NOT synced yet'}"
                         + (f" (rtt {rtt:g} ms)" if rtt is not None else ""))
            print(f"\n{now}  station {me} ({names.get(str(me), '?')}) · race {rid} · last {a.window:g} s · "
                  f"cycle {plan.get('cycle_ms', '?')} ms{' (game mode)' if tdma.get('game') else ''} · {clock}")
            print(f"  my car: built {ms(tx.get('built_med'))} ms + lead {ms(tx.get('lead_med'))} ms "
                  f"(p90 {ms(tx.get('lead_p90'))})")
            print(f"  TX: lead {r.get('tx_lead_ms', '?')} ms (floor {r.get('tx_lead_floor_ms', '?')}, spare "
                  f"{r.get('tx_lead_spare_ms', '?')}) · slowest burst to the combiner {r.get('tx_transit_ms', '?')} ms "
                  f"(small ones {r.get('tx_transit_small_ms', '?')}) · buffers {r.get('tx_buffered_ms', '?')} ms "
                  f"({r.get('tx_buffer', '?')} samples each) · late {r.get('tx_late', 0)} · underruns "
                  f"{r.get('tx_underruns', 0)} · RX overflows {r.get('rx_overflow_chunks', 0)} · slots missed {missed}")
            print("  car  from          updates/s   age med  p90  =  built + lead +  rx  + rest   lost")
            for seat, v in sorted(st.get("rx", {}).items(), key=lambda kv: int(kv[0])):
                w = v.get("win") or {}
                src = players[int(seat)] if int(seat) < len(players) else None
                parts = [w.get(k) for k in ("built_med", "lead_med", "rx_med")]
                total = sum(parts) if all(x is not None for x in parts) else None
                print(f"  {seat:>3}  {str(names.get(str(src), src)):<12}  {w.get('rate', 0):>6}     "
                      f"{ms(w.get('age_med'))} {ms(w.get('age_p90'))}  = {ms(parts[0])} + {ms(parts[1])} + "
                      f"{ms(parts[2])} + {ms(w.get('rest_med'))}  {v.get('lost')}/{v.get('seqs')}")
                writer.writerow(dict(
                    time=now, station=me, room=rid, car_seat=seat, car_station=src, rate=w.get("rate"),
                    age_med=num(w.get("age_med"), 3), age_p90=num(w.get("age_p90"), 3),
                    built_med=num(w.get("built_med"), 3), lead_med=num(w.get("lead_med"), 3),
                    lead_p90=num(w.get("lead_p90"), 3), rx_med=num(w.get("rx_med"), 3),
                    rest_med=num(w.get("rest_med"), 3), sum_med=num(total, 3), lost=v.get("lost"),
                    seqs=v.get("seqs"), my_built_med=num(tx.get("built_med"), 3),
                    my_lead_med=num(tx.get("lead_med"), 3), my_lead_p90=num(tx.get("lead_p90"), 3),
                    tx_lead_setting_ms=r.get("tx_lead_ms"), tx_margin_ms=r.get("tx_margin_ms"),
                    tx_buffered_ms=r.get("tx_buffered_ms"), rx_queued_ms=r.get("rx_queued_ms"),
                    tx_late=r.get("tx_late"), tx_underruns=r.get("tx_underruns"),
                    rx_overflows=r.get("rx_overflow_chunks"), cycle_ms=plan.get("cycle_ms"),
                    clock_synced=clk.get("synced"), clock_rtt_ms=clk.get("rtt_ms"), tx_buffer=r.get("tx_buffer"),
                    tx_lead_floor_ms=r.get("tx_lead_floor_ms"), tx_lead_spare_ms=r.get("tx_lead_spare_ms"),
                    tx_transit_ms=r.get("tx_transit_ms"), tx_transit_small_ms=r.get("tx_transit_small_ms"),
                    tx_lead_jumps=r.get("tx_lead_jumps"), game_mode=bool(tdma.get("game")), slots_missed=missed))
            fh.flush()
            time.sleep(a.every)
    except KeyboardInterrupt:
        pass
    finally:
        if fh:
            fh.close()


if __name__ == "__main__":
    sys.exit(main())
