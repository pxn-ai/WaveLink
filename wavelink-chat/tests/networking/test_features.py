"""Station features over the simulated air, without a browser: profile pictures travel with the
beacons, a file transfer can be cancelled by its sender or its receiver, and clock offsets are
estimated so late messages can be placed by send time.  Then three stations, 1 and 3 out of each
other's range: the relay passes on the far station's name and picture in its beacon, and beacons stay
valid JSON within 200 bytes with long names in multi-byte scripts.

    python3 -m tests.networking.test_features
"""
import os
import shutil
import sys
import tempfile
import time

from wavelink.config import PhyConfig
from wavelink.node import Node
from wavelink.radio_sim import SimAir


def wait(cond, timeout, step=0.05):
    t_end = time.time() + timeout
    while time.time() < t_end:
        if cond():
            return True
        time.sleep(step)
    return False


def main():
    cfg = PhyConfig.from_profile("fast")
    air = SimAir(cfg, ebn0_db=25, seed=4)
    tmp = tempfile.mkdtemp(prefix="feat-")
    nodes = [Node(air.add_node(i), i, n, os.path.join(tmp, f"n{i}"), None, beacon_period=1.0, log=lambda *a: None)
             for i, n in ((1, "Alice"), (2, "Bob"))]
    a, b = nodes
    for n in nodes:
        n.start()
    ok = True
    try:
        assert wait(lambda: b.contacts.get(1, {}).get("online") and a.contacts.get(2, {}).get("online"), 20)

        # ---- emoji avatar: carried in the beacon
        a.update_profile(avatar={"kind": "emoji", "emoji": "🦊", "hue": 30})
        got = wait(lambda: (b.contacts[1].get("av") or {}).get("emoji") == "🦊", 10)
        print(f"  emoji avatar seen by Bob: {got}")
        ok &= got

        # ---- photo avatar: beacon carries the hash, Bob asks for the photo once
        photo = os.urandom(3000)                       # stands in for a 160 px WebP
        a.set_avatar_photo(photo, "image/webp")
        h = a.profile["avatar"]["hash"]
        got = wait(lambda: (b.contacts[1].get("av") or {}).get("hash") == h, 15)
        f = b.avatar_file("1")
        same = got and f and open(f, "rb").read() == photo
        print(f"  photo avatar fetched by Bob: {bool(same)} ({b.contacts[1]['av'].get('url')})")
        ok &= bool(same)

        # ---- emoji again, then back to the photo without uploading it again
        a.update_profile(avatar={"kind": "emoji", "emoji": "🐙", "hue": 200})
        a.update_profile(avatar={"kind": "photo"})
        back = a.avatar_tag() == f"p:{h}" and a.profile_public()["has_photo"]
        print(f"  back to the kept photo: {back}")
        ok &= back

        # ---- wallpaper: the edited picture, the original kept beside it for the editor; an edit keeps
        #      the original, a new picture drops it (and the edit settings)
        a.set_wallpaper(b"edited-1", "image/webp")
        a.set_wallpaper(b"original", "image/jpeg", src=True)
        a.update_profile(prefs={"wallEdit": {"rot": 90}})
        a.set_wallpaper(b"edited-2", "image/webp", keep_src=True)
        p1 = a.profile_public()
        kept = (open(a.wallpaper_file(), "rb").read() == b"edited-2" and open(a.wallpaper_file(src=True), "rb").read() == b"original"
                and p1["wallpaper_src_url"] and p1["prefs"].get("wallEdit") == {"rot": 90} and p1["prefs"]["wall"] == "custom")
        a.set_wallpaper(b"another", "image/png")
        p2 = a.profile_public()
        dropped = p2["wallpaper_src_url"] is None and "wallEdit" not in p2["prefs"] and a.wallpaper_file().endswith(".png") \
            and not any(f.startswith("wallsrc.") for f in os.listdir(a.data_dir))
        print(f"  wallpaper original kept through an edit: {bool(kept)}, dropped with a new picture: {dropped}")
        ok &= bool(kept) and dropped

        # ---- the sender cancels a file mid-transfer
        rec = a.send("u:2", "file", os.urandom(400_000), name="big.bin", mime="application/octet-stream")
        wait(lambda: b.mac.incoming_progress() and b.mac.incoming_progress()[0]["have"] > 20, 30)
        have = b.mac.incoming_progress()[0]["have"] if b.mac.incoming_progress() else 0
        a.cancel_send(rec["uid"])
        dropped = wait(lambda: not b.mac.incoming_progress(), 10)
        time.sleep(1.0)
        late = b.mac.stats.get("dropped_frames", 0)
        print(f"  sender cancel after {have} fragments: Alice shows '{a.messages[rec['uid']]['status']}', "
              f"Bob dropped the partial file: {dropped} (ignored {late} frames still in flight)")
        ok &= dropped and a.messages[rec["uid"]]["status"] == "cancelled"

        # ---- the receiver cancels an incoming file
        rec = a.send("u:2", "file", os.urandom(400_000), name="big2.bin", mime="application/octet-stream")
        wait(lambda: b.mac.incoming_progress() and b.mac.incoming_progress()[0]["have"] > 20, 30)
        inc = b.mac.incoming_progress()[0]
        b.cancel_incoming(inc["src"], inc["id"])
        stopped = wait(lambda: a.messages[rec["uid"]]["status"] == "cancelled", 10)
        print(f"  receiver cancel: Alice's transfer stopped: {stopped} "
              f"(recipient status {a.messages[rec['uid']]['recip']})")
        ok &= stopped and not b.mac.incoming_progress()

        # ---- after a cancel, the link still works
        r2 = a.send("u:2", "text", b"still here", text="still here")
        delivered = wait(lambda: a.messages[r2["uid"]]["status"] in ("delivered", "read"), 10)
        print(f"  a text after the cancels is delivered: {delivered}")
        ok &= delivered

        # ---- clock offsets (one process: all stations share the clock, so close to 0)
        off = b.clock_offset(1)
        print(f"  Bob's estimate of Alice's clock offset: {off * 1000:.0f} ms (true 0 ms + delivery time)")
        ok &= -0.05 < off < 1.0
    finally:
        for n in nodes:
            n.stop()
        shutil.rmtree(tmp, ignore_errors=True)
    ok &= relayed_names()
    print("station features:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


def relayed_names() -> bool:
    import json
    from tests.networking.test_edge import Stations
    st = Stations((1, 2, 3), seed=7, relay=True, cut=[(1, 3)])
    ok = True
    try:
        st.nodes[3].update_profile(avatar={"kind": "emoji", "emoji": "🦉", "hue": 120})
        up = st.wait(lambda: st.online(1, 3) and st.online(3, 1), 40)
        print(f"  1 and 3 out of range, online through 2: {up} (via {st.nodes[1].contacts.get(3, {}).get('via')})")
        ok &= up
        named = st.wait(lambda: st.nodes[1].contacts.get(3, {}).get("name") == "Carol"
                        and st.nodes[3].contacts.get(1, {}).get("name") == "Alice", 40)
        print(f"  names passed on by the relay: {named} ({st.nodes[1].contacts.get(3, {}).get('name')!r}, "
              f"{st.nodes[3].contacts.get(1, {}).get('name')!r})")
        ok &= named
        pic = st.wait(lambda: (st.nodes[1].contacts.get(3, {}).get("av") or {}).get("emoji") == "🦉", 30)
        print(f"  ... and the far station's picture: {pic}")
        ok &= pic
        st.nodes[1].set_name("名前" * 16)                  # 32 characters, 96 bytes of UTF-8
        st.nodes[3].set_name("ಕನ್ನಡ" * 7)
        heard = st.wait(lambda: (st.nodes[2].contacts.get(1, {}).get("name") or "").startswith("名前名前")
                        and (st.nodes[2].contacts.get(3, {}).get("name") or "").startswith("ಕನ್ನಡ"), 40)
        sizes = []
        for nd in st.nodes.values():
            b = nd._beacon_info()
            json.loads(b.decode())
            sizes.append(len(b))
        fit = heard and all(n <= st.nodes[1].BEACON_MAX for n in sizes)
        print(f"  long multi-byte names: beacons valid JSON of {sizes} bytes (at most 200): {fit}")
        ok &= fit
        far = st.wait(lambda: (st.nodes[1].contacts.get(3, {}).get("name") or "").startswith("ಕನ್ನಡ"), 40)
        print(f"  ... still passed on, shortened if need be: {far}")
        ok &= far
        st.air.set_link(1, 3, cut=False)
        st.nodes[3].set_name("Carol B")
        own = st.wait(lambda: st.nodes[1].contacts.get(3, {}).get("name") == "Carol B", 40)
        print(f"  in range again, the station's own beacon wins: {own}")
        ok &= own
    finally:
        st.stop()
    return ok


if __name__ == "__main__":
    sys.exit(main())
