"""Integration checks for the picker, room protocols, and offline browser client.

Run with python3 -m unittest tests.games.test_game_picker.
"""

import io
import json
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

from tests.games.test_lyoko import make_stations, wait
from wavelink.games import lyoko
from wavelink.web import last_one_standing as los
from wavelink.web.server import _static_path, game_action, make_handler


class MemoryRequest:
    """Exercise the station's real HTTP handler without opening a TCP listener."""

    def __init__(self, url, body=None):
        self.reply = io.BytesIO()
        method = "GET" if body is None else "POST"
        data = b"" if body is None else json.dumps(body).encode()
        self.request = io.BytesIO(
            f"{method} {url} HTTP/1.0\r\nHost: localhost\r\nContent-Type: application/json\r\n"
            f"Content-Length: {len(data)}\r\n\r\n".encode() + data)

    def makefile(self, *args, **kwargs):
        return self.request

    def sendall(self, data):
        self.reply.write(data)

    def setsockopt(self, *args):
        pass

    def run(self, node=None):
        make_handler(node)(self, ("127.0.0.1", 1), None)
        return self.reply.getvalue().split(b"\r\n\r\n", 1)


class ClientTest(unittest.TestCase):
    def test_bundled_game(self):
        with patch.object(los, "client", los.Client(cache=Path("unused"))), \
             patch.dict("os.environ", WAVELINK_LOS_OFFLINE="1"):
            header, body = MemoryRequest("/games/last-one-standing/").run()
        self.assertIn(b"200 OK", header)
        self.assertIn(los.POLICY.encode(), header)
        self.assertNotIn(b"allow-same-origin", header)
        self.assertIn(b"Play solo vs bots", body)
        self.assertIn(b"radio", body)
        self.assertIn(b"window.Worker", body)
        self.assertNotIn(b'<script src=', body)
        self.assertIn(b"WebAssembly", body)

    def test_atomic_update(self):
        # Model the branch ref and the two verified files from one commit.
        revision = b"1" * 40 + b"\n"
        page = b'<!doctype html><html><script type="module">/* test */</script></html>'
        files = {"index.html": page, "source-revision": revision}
        tree = [{"type": "blob", "sha": los._blob_sha(data), "path": name} for name, data in files.items()]
        def fetch(url, limit):
            if "git/ref/heads" in url:
                return json.dumps({"object": {"sha": "a" * 40}}).encode()
            if "git/trees" in url:
                return json.dumps({"tree": tree}).encode()
            self.assertIn("/" + "a" * 40 + "/", url)
            return files[url.rsplit("/", 1)[1]]

        with tempfile.TemporaryDirectory() as tmp, patch.object(los, "_get", fetch), \
                patch.dict("os.environ", WAVELINK_LOS_UPDATE="1"):
            cache = Path(tmp) / "game.zip"
            client = los.Client(cache=cache)
            old, _ = client.read()
            self.assertEqual(los._refresh(old, cache), "1" * 40)
            self.assertEqual(client.read(), ("1" * 40, page))
            files["index.html"] = b"bad download"
            with self.assertRaises(ValueError):
                los._refresh(old, cache)
            self.assertEqual(client.read(), ("1" * 40, page))
            cache.write_bytes(b"truncated")
            self.assertEqual(client.read()[0], old)
        with tempfile.TemporaryDirectory() as tmp, patch.dict("os.environ", WAVELINK_LOS_UPDATE=""):
            cache = Path(tmp) / "game.zip"          # (updates off: the bundled radio build, always)
            client = los.Client(cache=cache)
            old, _ = client.read()
            files["index.html"] = page
            with patch.object(los, "_get", fetch):
                self.assertEqual(los._refresh(old, cache), "1" * 40)
            self.assertEqual(client.read()[0], old)
            with patch.object(los.threading, "Thread") as thread:
                client.check(old)
            thread.assert_not_called()

    def test_assets(self):
        for name in ("odd", "aelita", "yumi", "ulrich", "william", "tower", "megatank",
                     "blok", "krab", "creeper", "overboard", "desert_sector", "ice_sector", "mountain_sector"):
            asset = Path(_static_path("/static/models/arena/" + name + ".glb"))
            self.assertEqual(asset.parent, Path(__file__).resolve().parents[2] / "wavelink/web/static/models/arena")
            with asset.open("rb") as f:
                self.assertEqual(f.read(4), b"glTF")
        for name in ("../lyoko/odd.glb", "%2e%2e/odd.glb", "index.html", "nested/file.glb"):
            self.assertIsNone(_static_path("/static/models/arena/" + name))
        for file in ("game-picker.js", "lyoko-arena.js", "pals.js", "pals.css",
                     "last-one-standing.js", "sectors/last-one-standing.jpg", "sectors/Forest.png",
                     "sectors/Ice.webp", "sectors/Desert.webp", "sectors/Mountain.webp", "sectors/Carthage_Sector_5.webp"):
            headers, data = MemoryRequest("/static/" + file).run()
            self.assertIn(b"200 OK", headers)
            self.assertTrue(data)


class RoomTest(unittest.TestCase):
    def test_picker_modes(self):
        _, nodes, tmp = make_stations(3, seed=27)
        self.addCleanup(shutil.rmtree, tmp, ignore_errors=True)
        for nd in nodes:
            self.addCleanup(nd.stop)
        host, guest, observer = [nd.hub for nd in nodes]
        self.assertEqual(set(host.snapshot()["games"]), {"uno", "race", "lyoko", "pals", "los"})
        self.assertEqual(host.snapshot()["lyoko_modes"], {0: "PvP", 1: "XANA", 2: "Arena"})
        with self.assertRaises(ValueError):
            host.create("lyoko", [], {"mode": lyoko.MODE_PVP})
        with self.assertRaises(ValueError):           # (radio matches need another player; solo is local)
            host.create("los", [], {})

        rid = host.create("lyoko", [2], {"mode": lyoko.MODE_PVP})
        self.assertTrue(wait(lambda: rid in guest.rooms))
        guest.answer(rid, True)
        self.assertTrue(wait(lambda: host.rooms[rid]["sync"].get(2)))
        host.set_opts(rid, {"mode": lyoko.MODE_ARENA, "sector": 2})
        self.assertTrue(wait(lambda: guest.rooms[rid]["o"]["mode"] == 2))
        host.start_game(rid)
        self.assertTrue(wait(lambda: guest.rooms[rid]["state"] == "playing" and rid in observer.live))
        self.assertEqual(guest.rooms[rid]["biome"], 2)
        self.assertNotIn("layout", host.rooms[rid]["o"])
        self.assertEqual(observer.live[rid]["mode"], 2)
        observer.watch(rid)
        state = {"x": 1, "y": 0, "z": 235, "char_id": 0, "hp": 100, "t": 500}
        mon = {"wave": 1, "tower_pct": 87, "t": 500,
               "mons": [{"id": 1, "type": 3, "hp": 220, "x": 0, "y": 1, "z": -141}]}
        self.assertFalse(observer.lyoko_post(rid, state))
        self.assertTrue(guest.lyoko_post(rid, state, mon_sync=mon))
        self.assertFalse(guest.rt[rid].get("mon_sync"))
        result = MemoryRequest("/api/gc/lyoko", {"r": rid, "n": 1, "s": state, "mon": mon,
                                "ev": [{"k": "pickup", "v2": 1, "seq": 3}]}).run(nodes[0])
        self.assertTrue(json.loads(result[1])["ok"])
        self.assertTrue(wait(lambda: all((rt.get("mon_sync") or {}).get("tower_pct") == 87
                                         for rt in [guest.rt[rid], observer.spec_rt.get(rid, {})])))
        self.assertEqual(host.rt[rid]["vkind"]["0"], 1)
        self.assertFalse(lyoko.valid_pickup({"k": "pickup", "v2": 1}, 0, lyoko.MODE_COOP))
        host.lyoko_post(rid, state, finish={"winner": "Lyoko Warriors", "reason": "Way Tower"})
        self.assertTrue(wait(lambda: guest.rooms[rid]["state"] == "over"))
        host.start_game(rid)
        self.assertTrue(wait(lambda: guest.rooms[rid]["n"] == 2))
        self.assertFalse(host.lyoko_post(rid, state, round_no=1))
        observer.unwatch()
        host.leave(rid)

        solo = host.create("lyoko", [], {"mode": lyoko.MODE_ARENA, "sector": 4})
        host.start_game(solo)
        self.assertEqual(host.rooms[solo]["players"], [1])
        host.leave(solo)

        pals = game_action(host, {"a": "create", "game": "pals", "players": []})["r"]
        game_action(host, {"a": "char", "r": pals, "c": 3})
        game_action(host, {"a": "opts", "r": pals, "o": {"level": 7}})
        host.start_game(pals)
        self.assertEqual(host.rooms[pals]["biome"], 7)
        self.assertEqual(host._game_flags(), 2)
        msg = {"r": pals, "n": 1, "s": {"x": 1, "y": 2, "char": 3}}
        self.assertTrue(json.loads(MemoryRequest("/api/gc/pals", msg).run(nodes[0])[1])["ok"])
        host.start_game(pals, {"level": 3})
        self.assertFalse(host.pals_post(pals, msg["s"], world={"level": 7, "t": 600, "nbody": 2}))
        self.assertIsNone(host.rt[pals].get("world"))
        msg["fin"] = {"level": 7, "stars": 3}
        self.assertFalse(json.loads(MemoryRequest("/api/gc/pals", msg).run(nodes[0])[1])["ok"])
        self.assertEqual(host.rooms[pals]["state"], "playing")
        msg["n"] = 2
        host.pals_post(pals, msg["s"], finish=msg["fin"], round_no=2)
        self.assertEqual(host.rooms[pals]["state"], "playing")
        msg["fin"]["level"] = 3
        self.assertTrue(json.loads(MemoryRequest("/api/gc/pals", msg).run(nodes[0])[1])["ok"])
        self.assertEqual(host.rooms[pals]["state"], "over")
        host.leave(pals)


if __name__ == "__main__":
    unittest.main()
