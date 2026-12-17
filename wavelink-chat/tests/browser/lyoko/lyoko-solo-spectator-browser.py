"""Watch a real solo Carthage lobby, then reload the game and the spectator."""
import os
from pathlib import Path
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch, fixed_match_seed

c=runpy.run_path("tests/browser/lyoko/lyoko-controls-browser.py")
suite=runpy.run_path("tests/games/test_lyoko.py")
out=Path(os.getenv("LYOKO_SOLO_SPEC_ART","build/lyoko-full-qa/solo-spectator"))
out.mkdir(parents=True,exist_ok=True)
_,nodes,tmp=suite["make_stations"](2,ebn0=28,seed=21)
servers=[]

try:
    with sync_playwright() as p, launch(p) as browser:
        pages=[];urls=[];errors=[]
        for node in nodes:
            port=suite["free_port"]()
            servers.append(suite["serve"](node,"127.0.0.1",port))
            page=browser.new_page(viewport={"width":900,"height":560})
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("console",lambda m:errors.append(m.text) if m.type=="error" else None)
            pages.append(page)
            urls.append(f"http://127.0.0.1:{port}")
        h,g=pages
        g.goto(urls[1]);g.click("#gcBtn")
        with fixed_match_seed(0):
            c["start_ui"](h,urls[0],1,4,"KEY_RUN")
        h.screenshot(path=out/"01-solo-host.png")
        g.bring_to_front()
        g.click(".gc-activity [data-g=lyoko]")
        g.locator(".live-row").filter(has_text="Code Lyoko").locator(".watch").click(timeout=30000)
        g.wait_for_function("""() => {
          const s=LYOKO.state;return s?.spec && s.worldReady && s.sector===4 && !!s.carthage &&
            s.warriors[0]?.model?.source==="glb" && s.renderer.getContext().getError()===0;
        }""",timeout=40000)
        g.click("#lySpecBar [data-cam='0']")
        assert c["observe"](g,"s.specFollow===0")
        g.screenshot(path=out/"02-follow.png")
        g.keyboard.press("0")
        assert c["observe"](g,"s.specFollow===-1")
        h.bring_to_front()
        h.reload()
        h.wait_for_function("() => LYOKO.state?.worldReady && LYOKO.state.sector===4",timeout=45000)
        assert c["observe"](h,"s.sector5?.scenario==='KEY_RUN' && !s.matchOver")
        g.bring_to_front()
        g.reload()
        g.wait_for_function("() => typeof LYOKO !== 'undefined'")
        if not g.evaluate("!!LYOKO.state?.spec"):
            g.click("#gcBtn")
            g.wait_for_function("""() => LYOKO.state?.spec ||
                !!document.querySelector('.gc-activity [data-g=lyoko]')""",timeout=30000)
            # A retained Watching session mounts directly on opening Game
            # Center; otherwise reopen its Live Now card.
            if not g.evaluate("!!LYOKO.state?.spec"):
                g.click(".gc-activity [data-g=lyoko]")
                g.locator(".live-row").filter(has_text="Code Lyoko").locator(".watch").click(timeout=30000)
        g.wait_for_function("() => LYOKO.state?.spec && LYOKO.state.worldReady && LYOKO.state.sector===4",timeout=40000)
        g.screenshot(path=out/"03-reopened-spectator.png")
        assert nodes[1].hub.stats.get("lyoko_tx",0)==0 and not errors,errors
        print("Solo Carthage discovery, follow/orbit, host reload and re-opened spectator passed",flush=True)
finally:
    for srv in servers:srv.shutdown()
    for node in nodes:node.stop()
    shutil.rmtree(tmp,ignore_errors=True)
