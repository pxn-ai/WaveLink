"""Open each sector in WebGL and photograph its wide view from a staged camera."""
import os
from pathlib import Path
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import fixed_match_seed, launch

ROOT = Path(os.getenv("LYOKO_PLAYTEST_ART", "build/lyoko-landscape-scale"))
ROOT.mkdir(parents=True, exist_ok=True)
c = runpy.run_path("tests/browser/lyoko/lyoko-controls-browser.py")
suite = runpy.run_path("tests/games/test_lyoko.py")
_, nodes, temp = suite["make_stations"](1, seed=31)
port = suite["free_port"]()
srv = suite["serve"](nodes[0], "127.0.0.1", port)
try:
    with sync_playwright() as p, launch(p) as browser:
        for sector, name in enumerate(("forest", "desert", "ice", "mountain", "carthage")):
            page = browser.new_page(viewport={"width": 1200, "height": 720})
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            with fixed_match_seed((8, 1, 0, 8, 0)[sector]):
                c["start_ui"](page, f"http://127.0.0.1:{port}", [0, 1, 2, 3, 4][sector], sector,
                              "KEY_RUN" if sector == 4 else None)
            stats = page.evaluate("""() => {
                const s=LYOKO.state;
                const vista=s.exterior.getObjectByName("Distant surface landscape");
                return {terrain:!!s.terrain, vista:!!vista, far:s.cam.far,
                    range:vista ? Math.max(...vista.children.map(m=>m.position.length()))/s.mapRadius : 0,
                    nonPhysical:vista ? vista.children.every(m=>!s.colliders.includes(m)) : true};
            }""")
            if sector != 4:
                assert stats["terrain"] and stats["vista"] and stats["nonPhysical"] and stats["range"] > 2.2, stats
                page.evaluate("""() => {
                    const s=LYOKO.state,w=s.warriors[s.meSeat];
                    cancelAnimationFrame(s.animId);
                    // A show-matched production view: the warrior remains in frame
                    // on the local shelf, with other islands behind it.
                    s.cam.position.set(w.x+42,w.y+33,w.z+40);
                    s.cam.lookAt(w.x-44,w.y-7,w.z-80);
                    s.renderer.render(s.scene,s.cam);
                }""")
                page.screenshot(path=ROOT / f"wide-{name}.png")
            else:
                assert not stats["terrain"] and not stats["vista"] and stats["far"] == 2400, stats
            assert not errs, errs
            print(name, stats, flush=True)
            page.locator(".lyoko-room [data-act=leave]").first.click(timeout=5000)
            page.close()
finally:
    srv.shutdown()
    nodes[0].stop()
    shutil.rmtree(temp, ignore_errors=True)
