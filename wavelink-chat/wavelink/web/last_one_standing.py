"""Serve the bundled browser build offline. Never replace a running game.

The bundled build carries WaveLink's radio play (built by tools/games/los/build_los.py from the
upstream game and radio.patch).  The upstream wavelink-client branch has no radio play yet, so
checking it for updates is opt-in: set WAVELINK_LOS_UPDATE=1 to use the newest upstream build."""

from __future__ import annotations

import hashlib
from http.client import HTTPException
import json
import logging
import os
from pathlib import Path
import re
import tempfile
import threading
import time
from urllib.request import Request, urlopen
from zipfile import BadZipFile, ZIP_DEFLATED, ZipFile


REPO = "pxn-ai/last-one-standing"
BRANCH = "wavelink-client"
BUNDLED = Path(__file__).with_name("last-one-standing.zip")
CACHE = BUNDLED.parents[2] / "build" / BUNDLED.name
MAX_CLIENT = 16 * 1024 * 1024
SHA = re.compile(r"[a-f0-9]{40}")
# Match the iframe tested by the upstream workflow. Only this document can
# run the inline build and its WebAssembly. It has no station origin or API.
POLICY = ("sandbox allow-scripts allow-pointer-lock; default-src 'none'; "
          "script-src 'unsafe-inline' 'wasm-unsafe-eval'; worker-src blob:; "
          "style-src 'unsafe-inline'; img-src data: blob:; connect-src ws: wss:; frame-ancestors 'self'")


def _get(url: str, limit: int) -> bytes:
    request = Request(url, headers={"User-Agent": "WaveLink-GamePicker"})
    with urlopen(request, timeout=8) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Oversized Last One Standing response")
    return data


def _blob_sha(data: bytes) -> str:
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def _bundle(path: Path) -> tuple[str, bytes]:
    with ZipFile(path) as z:
        if z.getinfo("source-revision").file_size != 41 or z.getinfo("index.html").file_size > MAX_CLIENT:
            raise ValueError("Invalid client archive")
        revision = z.read("source-revision").decode("ascii").strip()
        page = z.read("index.html")
    if not SHA.fullmatch(revision) or b'<script type="module">' not in page or b'</html>' not in page:
        raise ValueError("Incomplete Last One Standing build")
    return revision, page


def _refresh(current: str, target: Path) -> str:
    """Pin downloads to one commit and verify both Git blobs before activation."""
    info = json.loads(_get(f"https://api.github.com/repos/{REPO}/git/ref/heads/{BRANCH}", 32_000))
    commit = info["object"]["sha"]
    if not SHA.fullmatch(commit):
        raise ValueError("Invalid build commit")
    tree = json.loads(_get(f"https://api.github.com/repos/{REPO}/git/trees/{commit}", 32_000))
    hashes = {f["path"]: f["sha"] for f in tree["tree"] if f["type"] == "blob"}

    def fetch(name, limit):
        data = _get(f"https://raw.githubusercontent.com/{REPO}/{commit}/{name}", limit)
        if _blob_sha(data) != hashes[name]:
            raise ValueError(f"Invalid {name} checksum")
        return data

    source = fetch("source-revision", 41)
    revision = source.decode("ascii").strip()
    if revision == current:
        return current
    page = fetch("index.html", MAX_CLIENT)
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as f:
        tmp = Path(f.name)
    try:
        with ZipFile(tmp, "w", ZIP_DEFLATED) as z:
            z.writestr("source-revision", source)
            z.writestr("index.html", page)
        _bundle(tmp)
        os.replace(tmp, target)
    finally:
        tmp.unlink(missing_ok=True)
    return revision


def updates() -> bool:
    """Whether to look for (and use) a newer upstream build.  Off by default: it has no radio play."""
    return os.environ.get("WAVELINK_LOS_UPDATE") == "1" and os.environ.get("WAVELINK_LOS_OFFLINE") != "1"


class Client:
    def __init__(self, bundled=BUNDLED, cache=CACHE):
        self.bundled = bundled
        self.cache = cache
        self.lock = threading.Lock()
        self.next_check = 0.0
        self.checking = False

    def read(self):
        try:
            if updates() and self.cache.is_file() and self.cache.stat().st_mtime >= self.bundled.stat().st_mtime:
                return _bundle(self.cache)
        except (OSError, BadZipFile, KeyError, ValueError):
            pass
        return _bundle(self.bundled)

    def check(self, current):
        if not updates():
            return
        with self.lock:
            if self.checking or time.monotonic() < self.next_check:
                return
            self.checking = True
            self.next_check = time.monotonic() + 300
        threading.Thread(target=self._update, args=(current,), name="los-update", daemon=True).start()

    def _update(self, revision):
        try:
            _refresh(revision, self.cache)
        except (OSError, HTTPException, ValueError, KeyError, TypeError, BadZipFile) as error:
            logging.getLogger(__name__).info("Keeping installed Last One Standing client: %s", error)
        finally:
            with self.lock:
                self.checking = False


client = Client()
