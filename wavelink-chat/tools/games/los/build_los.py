#!/usr/bin/env python3
"""Build wavelink/web/last-one-standing.zip: the upstream game with WaveLink's radio play.

    python3 tools/games/los/build_los.py [--src PATH] [--skip-tests]

Takes pxn-ai/last-one-standing at UPSTREAM (a clone at --src, or a fresh clone), applies
radio.patch beside this file, checks it (typecheck and the three-station radio test), builds the
client and packages it the way the upstream wavelink-client workflow does: one self-contained
index.html for the sandboxed frame, plus source-revision (the patched commit).  Needs git, Node 22
and npm, and the network for the clone and `npm ci`.  The station itself never needs either.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile

UPSTREAM = "36a3b1b15db0927b734205279ae0100777fa5eca"
REPO = "https://github.com/pxn-ai/last-one-standing.git"
HERE = Path(__file__).resolve().parent
PATCH = HERE / "radio.patch"
OUT = HERE.parents[2] / "wavelink" / "web" / "last-one-standing.zip"
# (a fixed committer, so the same patch always gives the same source-revision)
COMMITTER = {"GIT_COMMITTER_NAME": "WaveLink build", "GIT_COMMITTER_EMAIL": "wavelink@localhost",
             "GIT_COMMITTER_DATE": "2026-12-17T00:00:00Z"}


def run(cmd, cwd, env=None):
    print("+", " ".join(cmd), flush=True)
    subprocess.run(cmd, cwd=cwd, check=True, env={**os.environ, **(env or {})})


def inline(dist: Path) -> str:
    """The upstream workflow's packaging step: entry script, terrain worker and CSS in one page."""
    page = (dist / "index.html").read_text()
    assets = dist / "assets"
    (entry,), (style,), (worker,) = [list(assets.glob(p)) for p in
                                     ("index-*.js", "index-*.css", "chunk.worker-*.js")]
    # Sandboxed frames have an opaque origin: launch the terrain worker from a local blob.
    worker_js = json.dumps(worker.read_text()).replace("</", r"<\/")
    bootstrap = """
(() => {
  const source = new Blob([%s], {type:'text/javascript'});
  const terrain = URL.createObjectURL(source);
  window.Worker = class extends Worker {
    constructor(url, options) {
      if (!String(url).endsWith('/%s')) throw Error('Unexpected worker URL');
      super(terrain, options);
    }
  };
})();
""" % (worker_js, worker.name)
    script = bootstrap + entry.read_text()
    css = style.read_text()
    assert "</script" not in script.lower() and "</style" not in css.lower()
    page, n = re.subn(r'<script [^>]*src="[^"]+"[^>]*></script>',
                      lambda m: '<script type="module">' + script + "</script>", page)
    assert n == 1
    page, n = re.subn(r'<link [^>]*rel="stylesheet"[^>]*>', lambda m: "<style>" + css + "</style>", page)
    assert n == 1
    return page


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--src", type=Path, help="an existing clone of last-one-standing (default: clone it)")
    ap.add_argument("--skip-tests", action="store_true", help="skip the typecheck and the radio test")
    ap.add_argument("--out", type=Path, default=OUT)
    a = ap.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp) / "los"
        if a.src:
            run(["git", "worktree", "add", "--detach", str(work), UPSTREAM], cwd=a.src)
        else:
            run(["git", "clone", "-q", REPO, str(work)], cwd=tmp)
            run(["git", "checkout", "-q", "--detach", UPSTREAM], cwd=work)
        try:
            run(["git", "am", "-q", "--committer-date-is-author-date", str(PATCH)], cwd=work, env=COMMITTER)
            revision = subprocess.run(["git", "rev-parse", "HEAD"], cwd=work, check=True,
                                      capture_output=True, text=True).stdout.strip()
            run(["npm", "ci", "--no-audit", "--no-fund"], cwd=work)
            if not a.skip_tests:
                run(["npm", "run", "typecheck"], cwd=work)
                run(["npx", "vitest", "run", "tests/radio.test.ts"], cwd=work)
            run(["npm", "run", "build", "-w", "client", "--", "--base=./"], cwd=work)
            page = inline(work / "client" / "dist")
        finally:
            if a.src:
                shutil.rmtree(work, ignore_errors=True)
                subprocess.run(["git", "worktree", "prune"], cwd=a.src, check=False)
    assert re.fullmatch(r"[0-9a-f]{40}", revision)
    tmp_out = a.out.with_suffix(".tmp")
    with ZipFile(tmp_out, "w", ZIP_DEFLATED) as z:
        z.writestr("source-revision", revision + "\n")
        z.writestr("index.html", page)
    os.replace(tmp_out, a.out)
    print(f"{a.out}: {a.out.stat().st_size} bytes, revision {revision}")


if __name__ == "__main__":
    main()
