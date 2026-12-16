"""Shared Lyoko rides use the existing packet sizes and preserve legacy flags."""

import unittest

from wavelink.games import lyoko as L


class RideWireTests(unittest.TestCase):
    def test_quiet_tower_unlock_round_trip(self):
        mission = dict.fromkeys(L.MISSION_AXES, 0)
        mission.update(phase=6, target=255, age=0, hp=0, ahp=100, flags=0, aflags=4, converted=[], used=0, roster=[], code=0)
        packet = L.pack_mon_sync(b"abc", 1, 0, 0, 0, 1000, [], mission)
        self.assertEqual(len(packet), L.MON_HEAD.size + L.MISSION.size)
        decoded = L.unpack_mon_sync(packet)["mission"]
        self.assertEqual((decoded["phase"], decoded["target"]), (6, 255))

    def test_request_fits_one_existing_event(self):
        request = dict(seq=29, k="ride", a=15, b=0, c=0, by=1, tgt=4, v1=2, v2=1)
        packet = L.pack_state(b"abc", 1, 10, 1000, {"hp": 78}, [request])
        self.assertEqual(len(packet), L.HEAD.size + L.EVENT.size)
        self.assertEqual(L.unpack_state(packet)["events"], [request])

    def test_offer_board_mount_and_clear_keep_mission_size(self):
        base = dict.fromkeys(L.MISSION_AXES, 0)
        base.update(phase=3, target=1, age=1, hp=250, ahp=78, converted=[], used=0x80, roster=[], code=0)
        # The twelve possible driver/stage values coexist with all low-nibble life/ability bits.
        for nibble in range(13):
            with self.subTest(nibble=nibble):
                snapshot = dict(base, flags=((15 if nibble else 0) << 4) | 4, aflags=(nibble << 4) | 12)
                packet = L.pack_mon_sync(b"abc", 1, 0, 0, 0, 1000, [], snapshot)
                self.assertEqual(len(packet), L.MON_HEAD.size + L.MISSION.size)
                decoded = L.unpack_mon_sync(packet)["mission"]
                self.assertEqual(decoded["flags"], snapshot["flags"])
                self.assertEqual(decoded["aflags"], snapshot["aflags"])


if __name__ == "__main__":
    unittest.main()
