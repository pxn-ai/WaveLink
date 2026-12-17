"""Check the spreading codes of actual MAC frames, including mixed traffic in one slot."""
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

import numpy as np

from wavelink.config import BROADCAST_ADDR, PhyConfig
from wavelink.grc_phy import CombinerCore, DespreaderCore, GrcPhyRadio, REGISTRY
from wavelink.mac import HDR, T_BEACON, T_DATA, T_DGRAM, T_SLOT, check_crc
from wavelink.modem import Demodulator
from wavelink.node import Node
from wavelink.radio_sim import SimAir
from wavelink.tdma import LateDgram, Plan
from tests.games.test_games import wait


class BroadcastTest(unittest.TestCase):
    def station(self, mode="tdcdma", addr=1):
        cfg = PhyConfig.from_profile("fast", codes="gold" if mode == "aloha" else "walsh")
        radio = SimAir(cfg).add_node(addr)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        node = Node(radio, addr, "test", folder.name, mac=mode, log=lambda *args: None)
        td = node.mac.tdma
        if td:
            td._become_lead(0)
            td.tl.add_plan(1, Plan.build(2, [(a, 1000) for a in range(1, 6)], 50))
            td.members = {a: {} for a in range(1, 6) if a != addr}
        return node

    def test_station_five_and_spectators_listen_before_game_start(self):
        for addr in range(1, 6):
            node = self.station(addr=addr)
            node.radio.set_extra_rx_codes([])
            for d in (node.radio.demod, DespreaderCore(node.radio.cfg, addr, None).demod):
                self.assertCountEqual([s.code_idx for s in d.states], {addr, 0, 5})

    def test_shared_slot(self):
        node = self.station()
        mac, td = node.mac, node.mac.tdma
        td.allow_game_mode = False
        mac.send_beacon(b"beacon")
        chat = mac.send(BROADCAST_ADDR, b"everyone")
        direct = node.send_gc(5, {"t": "uv"})
        invite = node.send_gc(3, {"t": "inv"})
        public = node.hub._bcast_gc({"t": "uno_pub"})
        live = node.hub._bcast_gc({"t": "live"})
        mac.add_slot_source(lambda: [(BROADCAST_ADDR, b"state"), (2, b"clock"),
                                     (BROADCAST_ADDR, LateDgram(lambda ctx: (b"race", None), 4, game=True))],
                            game=True)
        node.send_datagram(BROADCAST_ADDR, b"queued game")
        mac.send_datagram(BROADCAST_ADDR, b"ordinary")
        with patch.object(node.radio, "send_at", wraps=node.radio.send_at) as send:
            td._build_slot(1, 5000, 1_005_000)
        routes, dgrams, ends = {}, [], {}
        for call in send.call_args_list:
            code, frame, mcs, start = call.args
            body = check_crc(frame)
            kind, _, dst, _, mid = HDR.unpack_from(body)
            self.assertGreaterEqual(start, ends.get(code, 0))
            ends[code] = start + td._blen(len(body), mcs)
            if kind == T_DATA:
                routes[mid] = (dst, code)
            elif kind == T_DGRAM:
                dgrams.append((body[HDR.size:], dst, code))
            elif kind in (T_SLOT, T_BEACON):
                self.assertEqual(code, 0)
        self.assertEqual(routes, {chat.msg_id: (255, 0), direct.msg_id: (5, 5), invite.msg_id: (3, 3),
                                  public.msg_id: (255, 5), live.msg_id: (255, 5)})
        self.assertCountEqual(dgrams, [(b"state", 255, 5), (b"clock", 2, 2), (b"race", 255, 5),
                                       (node.crypto.seal(b"queued game", 1, 255), 255, 5),
                                       (b"ordinary", 255, 0)])

    def test_aloha_keeps_unicast_and_beacons_separate(self):
        node = self.station("aloha")
        with patch.object(node.radio, "send", wraps=node.radio.send) as send:
            node.hub._bcast_gc({"t": "live"})
            node.hub._dgram(BROADCAST_ADDR, b"state")
            node.hub._dgram(2, b"sync")
            node.mac.send_beacon(b"beacon")
            node.mac.send(BROADCAST_ADDR, b"ordinary")
        self.assertEqual([c.args[0] for c in send.call_args_list], [5, 5, 2, 0, 0])

    def test_grc_game_path_bypasses_fixed_lanes(self):
        # The shipped flowgraph has PDU filters only for codes 0..4. Exercise
        # the real late encoder, mixer, pulse shaping and receiver without a radio.
        for family in ("walsh", "gold"):
            cfg = PhyConfig.from_profile("fast", codes=family)
            comb = CombinerCore(cfg.chip_rate, 65536, cfg.samp_rate)
            reg = dict(mac_tx=Mock(), mac_rx=SimpleNamespace(), combiner=comb,
                       despreader=DespreaderCore(cfg, 1, None))
            with patch.dict(REGISTRY, {1: reg}):
                r = GrcPhyRadio(Mock(), 1, cfg, simulated=True)
            try:
                data = b"game frame" * 6
                if family == "walsh":
                    end = r.send_at(5, data, "qpsk-1/2", 4096)
                    self.assertEqual(end, 4096 + r.burst_len(len(data)))
                    self.assertTrue(wait(lambda: comb.timed == 1, 2))
                else:
                    r.send(5, data, mod="qpsk-1/2")
                reg["mac_tx"].submit.assert_not_called()
                chips = comb.read(48000)
                got = []
                rx = Demodulator(cfg, [0, 5], got.append)
                up = np.zeros(len(chips) * cfg.sps, np.complex64)
                up[::cfg.sps] = chips
                rx.process(np.convolve(up, rx.h))
                self.assertEqual([(f.code_idx, check_crc(f.payload)) for f in got], [(5, data)])
            finally:
                r.stop()
