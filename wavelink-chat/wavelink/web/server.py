"""Zero-dependency web server: REST + Server-Sent Events for one station."""
from __future__ import annotations

import ipaddress
import json
import re
import mimetypes
import os
import queue
import socket
import threading
import urllib.parse
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

from . import last_one_standing as los

STATIC = os.path.join(os.path.dirname(__file__), "static")
_STATIC_REAL = os.path.realpath(STATIC)
MAX_UPLOAD = 70_000_000      # 64 MB files + envelope
CTYPES = {
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".js": "text/javascript",
    ".css": "text/css",
    ".txt": "text/plain; charset=utf-8",
    ".glb": "model/gltf-binary",
    ".gltf": "model/gltf+json",
}


# Arena uses the original expedition meshes bundled with this installation.
_ARENA_DIR = os.path.join(_STATIC_REAL, "models", "arena")
_ARENA_ALIASES = {
    "odd.glb": "code_lyoko_odd_3d_model.glb", "aelita.glb": "code_lyoko_aelita_model.glb",
    "yumi.glb": "code_lyoko_yumi_3d_model.glb", "ulrich.glb": "code_lyoko_ulrich_model.glb",
    "krab.glb": "code_lyoko_quest_for_infinity_krab.glb", "megatank.glb": "megatank__open.glb",
    "ice_sector.glb": "ice_sector_wip.glb", "mountain_sector.glb": "lyoko_mountain_sector.glb",
    "tower.glb": "code_lyoko_-_tower.glb",
}
_ARENA_LOCAL = {"tower.glb": "tower-outside.glb", "ice_sector.glb": "ice-map.glb",
                "mountain_sector.glb": "mountain-map.glb", "desert_sector.glb": "desert-map.glb"}


def _static_path(url_path: str) -> str | None:
    """Resolve a /static/... path safely inside STATIC (up to 4 clean path segments)."""
    if not url_path.startswith("/static/"):
        return None
    rel = urllib.parse.unquote(url_path[len("/static/"):])
    if not rel or "\\" in rel or "\x00" in rel:
        return None
    parts = rel.split("/")
    if len(parts) > 4 or any(not p or p in (".", "..") for p in parts):
        return None
    if parts[:2] == ["models", "arena"]:
        if len(parts) != 3 or not re.fullmatch(r"[a-zA-Z0-9_-]+\.glb", parts[2]):
            return None
        name = parts[2]
        original = os.path.realpath(os.path.join(_ARENA_DIR, _ARENA_ALIASES.get(name, name)))
        if os.path.dirname(original) == _ARENA_DIR and os.path.isfile(original):
            return original
        parts = ["models", "lyoko", _ARENA_LOCAL.get(name, name)]
    cand = os.path.realpath(os.path.join(_STATIC_REAL, *parts))
    if cand == _STATIC_REAL or os.path.commonpath([_STATIC_REAL, cand]) != _STATIC_REAL:
        return None
    return cand
# The page runs only its own script files: text from other stations that slips into the HTML can't
# run as script.  Files received from other stations never run as a page of ours (an .html or .svg
# file opened in its own tab would otherwise have this station's API at its disposal).
PAGE_CSP = "script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
MEDIA_CSP = "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'"


def _local_names() -> set:
    names = {"localhost"}
    n = (socket.gethostname() or "").lower().rstrip(".")
    if n:
        short = n.split(".")[0]
        names.update({n, short, short + ".local"})
    return names


LOCAL_NAMES = _local_names()


def host_allowed(host: str | None) -> bool:
    """The browser must name this station by an IP address, localhost or this PC's own name.  A web
    page that points a domain name of its own at us (DNS rebinding) is refused."""
    if not host:
        return True                       # (HTTP/1.0 clients, scripts)
    try:
        h = (urllib.parse.urlsplit("//" + host).hostname or "").lower().rstrip(".")
    except ValueError:
        return False
    if h in LOCAL_NAMES or h.endswith(".localhost"):
        return True
    try:
        ipaddress.ip_address(h)
        return True
    except ValueError:
        return False


def make_handler(node):
    class H(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        # TCP_NODELAY: a response is two writes (headers, body) and an event stream many small ones; with
        # Nagle's algorithm each waited for the browser's delayed ACK of the one before (~40 ms): the race
        # page's posts and every car update pushed to the page sat that long on localhost.
        disable_nagle_algorithm = True

        def log_message(self, *a):
            pass

        # ------------------------------------------------------------ helpers
        def _send(self, code: int, body: bytes, ctype: str, extra=None):
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            if not (extra and "Cache-Control" in extra):
                self.send_header("Cache-Control", "no-store")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        def _json(self, obj, code=200):
            self._send(code, json.dumps(obj).encode(), "application/json")

        def _err(self, msg, code=400):
            self._json({"error": str(msg)}, code)

        def _body(self) -> bytes:
            n = int(self.headers.get("Content-Length") or 0)
            if n > MAX_UPLOAD:
                raise ValueError(f"upload too large ({n} bytes, max {MAX_UPLOAD})")
            buf = bytearray()
            while len(buf) < n:                       # large uploads arrive in pieces
                chunk = self.rfile.read(min(1 << 20, n - len(buf)))
                if not chunk:
                    break
                buf += chunk
            return bytes(buf)

        def _allowed(self) -> bool:
            if host_allowed(self.headers.get("Host")):
                return True
            self.close_connection = True
            self._err("unknown host name: open the station as localhost or by its IP address", 403)
            return False

        def _file(self, path, cache=False, headers=None, media=False):
            if not os.path.isfile(path):
                return self._err("not found", 404)
            with open(path, "rb") as f:
                data = f.read()
            ctype = CTYPES.get(os.path.splitext(path)[1]) or mimetypes.guess_type(path)[0] \
                or "application/octet-stream"
            if path.endswith(".webm"):
                ctype = "audio/webm"
            # fonts, logo, and local vendored Three.js libs don't change while a station runs
            in_static_root = os.path.dirname(os.path.abspath(path)) == os.path.abspath(STATIC)
            in_vendor = os.path.dirname(os.path.realpath(path)) == os.path.realpath(os.path.join(STATIC, "vendor"))
            extra = {"Cache-Control": "max-age=86400"} if cache or path.endswith((".woff", ".woff2")) or \
                in_vendor or (path.endswith(".png") and in_static_root) else None
            extra = dict(extra or {}, **(headers or {}))
            if media:                             # (a file from another station: see MEDIA_CSP)
                extra["Content-Security-Policy"] = MEDIA_CSP
                extra["X-Content-Type-Options"] = "nosniff"
                if not ctype.startswith(("image/", "audio/", "video/")) or ctype.startswith("image/svg"):
                    extra["Content-Disposition"] = "attachment"
            # byte ranges, so audio players can seek and loop without fetching the whole file again
            rng = self.headers.get("Range", "")
            m = re.match(r"bytes=(\d*)-(\d*)$", rng.strip())
            if m and (m.group(1) or m.group(2)):
                n = len(data)
                if m.group(1):
                    a, b = int(m.group(1)), int(m.group(2)) if m.group(2) else n - 1
                else:
                    a, b = max(0, n - int(m.group(2))), n - 1
                if a >= n or a > b:
                    return self._send(416, b"", ctype, {"Content-Range": f"bytes */{n}"})
                b = min(b, n - 1)
                hdr = dict(extra or {}, **{"Content-Range": f"bytes {a}-{b}/{n}", "Accept-Ranges": "bytes"})
                return self._send(206, data[a:b + 1], ctype, hdr)
            self._send(200, data, ctype, dict(extra or {}, **{"Accept-Ranges": "bytes"}))

        # ------------------------------------------------------------ HEAD / GET
        def do_HEAD(self):
            if not self._allowed():
                return
            p = urllib.parse.urlparse(self.path).path
            if p.startswith(("/static/models/lyoko/", "/static/models/arena/")):
                sp = _static_path(p)
                if sp is None:
                    return self._send(404, b"", "text/plain")
                if not os.path.isfile(sp):
                    return self._send(204, b"", "model/gltf-binary", {"X-Lyoko-Model": "absent"})
            self.do_GET()

        def do_GET(self):
            if not self._allowed():
                return
            u = urllib.parse.urlparse(self.path)
            p = u.path
            if p == "/games/last-one-standing/":
                revision, page = los.client.read()
                los.client.check(revision)
                return self._send(200, page, "text/html; charset=utf-8", {
                    "Content-Security-Policy": los.POLICY, "X-Content-Type-Options": "nosniff",
                    "Referrer-Policy": "no-referrer", "X-Game-Revision": revision,
                })
            if p in ("/", "/index.html"):
                return self._file(os.path.join(STATIC, "index.html"), headers={"Content-Security-Policy": PAGE_CSP})
            if p.startswith("/static/"):
                sp = _static_path(p)
                return self._file(sp) if sp else self._err("not found", 404)
            if p.startswith("/media/"):
                return self._file(os.path.join(node.media_dir, os.path.basename(p)), media=True)
            if p.startswith("/avatar/"):
                f = node.avatar_file(os.path.basename(p))
                return self._file(f) if f else self._err("no photo", 404)
            if p in ("/wallpaper", "/wallpaper-src"):
                f = node.wallpaper_file(src=p.endswith("-src"))
                return self._file(f) if f else self._err("no wallpaper", 404)
            if p == "/music":
                f = node.music_file()
                return self._file(f, cache=True) if f else self._err("no music", 404)
            if p == "/api/profile":
                return self._json(node.profile_public())
            if p == "/api/state":
                return self._json(node.state())
            if p == "/api/radio":
                return self._json(node.radio_status())
            if p == "/api/events":
                return self._sse()
            if p == "/api/gc":
                return self._json(node.hub.snapshot())
            if p == "/api/gc/clock":
                q = urllib.parse.parse_qs(u.query)
                return self._json({"t": node.hub.host_now(q.get("r", [None])[0])})
            if p == "/api/gc/stats":
                q = urllib.parse.parse_qs(u.query)
                try:
                    w = float(q.get("w", ["0"])[0]) or None
                except ValueError:
                    w = None
                return self._json(node.hub.race_stats(q.get("r", [""])[0], w))
            self._err("not found", 404)

        def _sse(self):
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "keep-alive")
            self.end_headers()
            q = node.subscribe()
            try:
                self.wfile.write(b"retry: 1500\n\n")
                self.wfile.flush()
                while True:
                    try:
                        msg = q.get(timeout=15)
                        self.wfile.write(b"data: " + msg.encode() + b"\n\n")
                    except queue.Empty:
                        self.wfile.write(b": keepalive\n\n")
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, OSError):
                pass
            finally:
                node.unsubscribe(q)
                self.close_connection = True

        # ------------------------------------------------------------ POST
        def do_POST(self):
            if not self._allowed():
                return
            # another web site open in the browser can't make this station send or change anything:
            # browsers name the page a POST comes from (Origin); scripts and curl send none
            origin = self.headers.get("Origin")
            if origin is not None and urllib.parse.urlsplit(origin).netloc.lower() != (self.headers.get("Host") or "").lower():
                self.close_connection = True
                return self._err("request from another web page refused", 403)
            u = urllib.parse.urlparse(self.path)
            qs = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
            try:
                body = self._body()
                if u.path == "/api/send":
                    j = json.loads(body or b"{}")
                    text = (j.get("text") or "").strip()
                    if not text:
                        return self._err("empty message")
                    rec = node.send(j["to"], "text", text.encode(), urgent=bool(j.get("urgent")), text=text)
                    return self._json(rec)
                if u.path == "/api/upload":
                    kind = qs.get("kind", "file")
                    if kind not in ("image", "audio", "file"):
                        return self._err("bad kind")
                    if len(body) > node.mac.max_message_bytes() - 4096:
                        return self._err("file too large for the link")
                    rec = node.send(qs["to"], kind, body, name=qs.get("name", ""),
                                    mime=qs.get("mime", ""), urgent=qs.get("urgent") == "1",
                                    extra={"dur": float(qs["dur"])} if qs.get("dur") else None)
                    return self._json(rec)
                if u.path == "/api/game":
                    j = json.loads(body)
                    rec = node.send(j["to"], "game", b"", extra=j["state"])
                    return self._json(rec)
                if u.path == "/api/gc/race":
                    j = json.loads(body)
                    ok = node.hub.race_post(j["r"], j["s"], j.get("ev") or ())
                    return self._json({"ok": ok, "t": node.hub.host_now(j["r"])})
                if u.path == "/api/gc/los":
                    j = json.loads(body)
                    ok = node.hub.los_post(j["r"], j.get("t"), j.get("b"), j.get("ev") or ())
                    return self._json({"ok": ok, "t": node.hub.host_now(j["r"])})
                if u.path == "/api/gc/lyoko":
                    j = json.loads(body)
                    ok = node.hub.lyoko_post(
                        j["r"], j.get("s") or {}, j.get("ev") or (),
                        mon_sync=j.get("mon"), finish=j.get("fin"), round_no=j.get("n"),
                    )
                    return self._json({"ok": ok, "t": node.hub.host_now(j["r"])})
                if u.path == "/api/gc/pals":
                    j = json.loads(body)
                    ok = node.hub.pals_post(j["r"], j.get("s") or {}, j.get("ev") or (),
                                            world=j.get("w"), finish=j.get("fin"), round_no=j.get("n"))
                    return self._json({"ok": ok, "t": node.hub.host_now(j["r"])})
                if u.path == "/api/gc":
                    return self._json(game_action(node.hub, json.loads(body)))
                if u.path == "/api/read":
                    j = json.loads(body)
                    node.send_receipts(j["chat"])
                    return self._json({"ok": True})
                if u.path == "/api/name":
                    j = json.loads(body)
                    node.set_name(j.get("name", ""))
                    return self._json({"ok": True, "name": node.name})
                if u.path == "/api/profile":
                    j = json.loads(body)
                    return self._json(node.update_profile(j.get("name"), j.get("avatar"), j.get("prefs")))
                if u.path == "/api/avatar":
                    return self._json(node.set_avatar_photo(body, qs.get("mime", "")))
                if u.path == "/api/wallpaper":
                    return self._json(node.set_wallpaper(body, qs.get("mime", ""), src=qs.get("src") == "1",
                                                         keep_src=qs.get("keep_src") == "1"))
                if u.path == "/api/music":
                    return self._json(node.set_music(body, qs.get("mime", ""), qs.get("name", "")))
                if u.path == "/api/cancel":
                    j = json.loads(body)
                    return self._json(node.cancel_send(j["uid"]))
                if u.path == "/api/cancel_in":
                    j = json.loads(body)
                    node.cancel_incoming(int(j["src"]), int(j["id"]))
                    return self._json({"ok": True})
                if u.path == "/api/clear":
                    node.clear_history()
                    return self._json({"ok": True})
                if u.path == "/api/power":
                    j = json.loads(body or b"{}")
                    return self._json(node.set_power_control(j.get("on"), j.get("target")))
                if u.path == "/api/relay":
                    j = json.loads(body or b"{}")
                    return self._json(node.set_relay(bool(j.get("on"))))
                if u.path == "/api/sim":
                    air = getattr(node.radio, "air", None)
                    if air is None:
                        return self._err("not in simulation mode")
                    j = json.loads(body)
                    air.set_ebn0(float(j["ebn0_db"]))
                    return self._json({"ok": True, "ebn0_db": air.ebn0_db})
                self._err("not found", 404)
            except (ValueError, KeyError) as e:
                self._err(e)
            except Exception as e:      # keep the server alive
                node.log("web error", repr(e))
                self._err(repr(e), 500)

    return H


def game_action(hub, j: dict) -> dict:
    """POST /api/gc  {a: action, ...}"""
    a = j.get("a")
    if a == "create":
        return {"r": hub.create(j["game"], j.get("players") or [], j.get("o") or {})}
    if a == "unwatch":
        hub.unwatch(j.get("r"))
        return {"ok": True}
    rid = j["r"]
    if a == "watch":
        hub.watch(rid)
    elif a == "answer":
        hub.answer(rid, bool(j.get("ok")))
    elif a == "opts":
        hub.set_opts(rid, j.get("o") or {})
    elif a == "char":
        hub.set_char(rid, j.get("c"))
    elif a == "start":
        hub.start_game(rid, j.get("o"))
    elif a == "lyoko_choice":
        hub.lyoko_choice(rid, j.get("action"), j.get("n"))
    elif a == "leave":
        hub.leave(rid)
    elif a == "dismiss":
        hub.dismiss(rid)
    elif a == "uno":
        n = hub.uno_action(rid, j["m"], c=j.get("c"), col=j.get("col"), uno=j.get("uno") or None)
        return {"ok": True, "n": n}
    elif a == "next":
        hub.uno_next(rid)
    elif a == "losmsg":
        hub.los_msg(rid, j.get("m"))
    else:
        raise ValueError("unknown action")
    return {"ok": True}


def serve(node, host: str = "0.0.0.0", port: int = 8080) -> ThreadingHTTPServer:
    srv = ThreadingHTTPServer((host, port), make_handler(node))
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, name=f"web{port}", daemon=True).start()
    return srv
