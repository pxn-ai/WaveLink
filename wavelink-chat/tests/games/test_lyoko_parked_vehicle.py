"""Parking discriminator survives the real hub and simulated encrypted RF air."""
import json
import shutil
import unittest

from tests.games.test_lyoko import make_stations, wait


class ParkedVehicleAirTest(unittest.TestCase):
    def test_parked_hull_event_reaches_guest(self):
        _, nodes, tmp = make_stations(2, seed=31, ebn0=28, key="parking-test")
        host, guest = nodes
        try:
            room = host.hub.create("lyoko", [guest.addr], {"mode": 0, "sector": 0, "char": 0})
            self.assertTrue(wait(lambda: room in guest.hub.rooms, 8))
            guest.hub.answer(room, True)
            self.assertTrue(wait(lambda: host.hub.rooms[room]["st"][guest.addr] == "joined"
                                 and host.hub.rooms[room]["sync"].get(guest.addr), 10))
            host.hub.start_game(room)
            self.assertTrue(wait(lambda: guest.hub.rooms[room]["state"] == "playing", 8))
            sub = guest.subscribe()
            event = dict(k="pickup", seq=2, a=11.22, b=3.42, c=-6.73, by=0, tgt=123, v1=128, v2=0)
            state = dict(x=19, y=3, z=-5, char_id=0, flags=3, hp=100, vehicle_hp=77, t=25000)
            self.assertTrue(host.hub.lyoko_post(room, state, (event,)))
            matches = []

            def delivered():
                while not sub.empty():
                    packet = json.loads(sub.get_nowait())
                    if packet["ev"] == "lyoko":
                        d = packet["data"]
                        if d["r"] == room and any(e["k"] == "pickup" and e["v1"] == 128 for e in d["ev"]):
                            matches.append(d)
                return bool(matches)

            self.assertTrue(wait(delivered, 12))
            d = matches[0]
            hit = next(e for e in d["ev"] if e["k"] == "pickup" and e["v1"] == 128)
            self.assertEqual(d["state"]["vehicle_hp"], 77)
            self.assertEqual(d["s"], hit["by"])
            for k, v in event.items():
                if k in "abc":
                    self.assertAlmostEqual(hit[k], v, places=2)
                else:
                    self.assertEqual(hit[k], v)
        finally:
            for node in nodes:
                node.stop()
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
