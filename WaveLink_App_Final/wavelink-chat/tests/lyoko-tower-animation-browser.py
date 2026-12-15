"""Render tower footsteps, ascent and terminal poses with a simulated Co-Op lobby."""
import os
from pathlib import Path
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch


def run_test(browser, url):
    pg = browser.new_page(viewport={"width": 930, "height": 620})
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    pg.add_init_script("""const originalRAF = window.requestAnimationFrame;
    window.requestAnimationFrame = f => originalRAF.call(window, t => { if (!window.qaFreeze) f(t); });""")
    pg.goto(url)
    pg.wait_for_function("() => LYOKO.state?.worldReady && entityByChar(LYOKO.state,1)?.model?.root && !entityByChar(LYOKO.state,1)?.virtT", timeout=45000)
    pg.evaluate("window.qaFreeze = true")
    out = os.getenv("LYOKO_TOWER_SHOTS")
    if out:
        Path(out).mkdir(parents=True, exist_ok=True)

    for stage in ["arrive", "rings", "ascent", "idle", "greeting", "codeLyoko", "codeXana", "release"]:
        result = pg.evaluate("""stage => {
          const s=LYOKO.state, a=entityByChar(s,1), upper=LY_INTERIOR_Y+LY_LIFT_HEIGHT,
            ascending=stage==='ascent', lower=stage==='arrive'||stage==='rings',
            xanastage=stage==='codeXana'||stage==='release';
          s.interior.visible=true;
          for (const mesh of s.zoneMeshes||[]) mesh.visible=false;
          s.elapsed+=.5;
          Object.assign(a,{inTower:true,alive:true,towerIndex:xanastage?1:0,
              x:lower && stage==='arrive'?3.7:0, y:lower?LY_INTERIOR_Y:ascending?upper-12:upper,
              z:lower && stage==='arrive'?2:lower||ascending?0:-4.4,
              corrupt:xanastage||stage==='idle', liftTo:ascending?upper:null,
              codeTime:stage.startsWith('code')?1.6:0});
          if(stage==='release') s.ending={result:{ending:'ENDING_CODE_XANA'}};
          if(stage==='greeting') a.corrupt=false;
          for (const w of s.warriors) if(w.model) w.model.root.visible=(w===a);
          a.model.root.position.set(a.x,a.y,a.z);
          a.model.root.rotation.y=Math.PI;
          updateTowerInterior(s,a);
          s.elapsed+=.13;
          updateTowerInterior(s,a);
          s.cam.position.set(a.x+3.0,a.y+(lower?3.1:1.5),a.z+(lower?3.4:1.9));
          s.cam.lookAt(a.x,a.y+(lower?.6:1.1),a.z-.32);
          s.renderer.render(s.scene,s.cam);
          return [s.terminalDisplay.state,s.terminalDisplay.energy.value,
              s.terminalDisplay.release.value,s.renderer.getContext().getError(),
              s.lowerDisk.material.color.r];
        }""", stage)
        state, energy, release, gl_error, floor = result
        expected = {"greeting": "HI_AELITA", "codeLyoko": "CODE_LYOKO", "codeXana": "CODE_XANA", "release": "CODE_XANA"}
        assert state == expected.get(stage, "IDLE"), (stage, result)
        assert energy == (1 if stage == "ascent" else 0), (stage, result)
        assert (release > .9) == (stage == "release"), (stage, result)
        if stage in ("arrive", "rings"):
            assert floor == (.36 if stage == "arrive" else .83), (stage, result)
        assert gl_error == 0 and not errors, (stage, result, errors)
        if out:
            # Copy the current framebuffer immediately: Chromium can discard an
            # ordinary WebGL buffer between the evaluate and screenshot calls.
            shot = pg.evaluate("""() => {
              const s=LYOKO.state; s.renderer.render(s.scene,s.cam);
              return s.renderer.domElement.toDataURL().split(',')[1];
            }""")
            import base64
            (Path(out) / (stage + ".png")).write_bytes(base64.b64decode(shot))
    print("Tower arrival, ring light, ascent, terminal states and release rendered without WebGL errors.")


if __name__ == "__main__":
    m = runpy.run_path("tests/test_lyoko.py")
    air, nodes, tmp = m["make_stations"](2)
    services = []
    try:
        host, guest = [node.hub for node in nodes]
        rid = host.create("lyoko", [guest.addr], {"mode": 1, "sector": 0, "char": 1})
        assert m["wait"](lambda: rid in guest.rooms)
        guest.answer(rid, True)
        assert m["wait"](lambda: host.rooms[rid]["sync"].get(guest.addr))
        host.start_game(rid)
        assert m["wait"](lambda: guest.rooms[rid]["state"] == "playing")
        urls = []
        for node in nodes:
            port = m["free_port"]()
            services.append(m["serve"](node, "127.0.0.1", port))
            urls.append(f"http://127.0.0.1:{port}")
        with sync_playwright() as p:
            browser = launch(p)
            try:
                run_test(browser, urls[0])
            finally:
                browser.close()
    finally:
        for srv in services:
            srv.shutdown()
        for node in nodes:
            node.stop()
        shutil.rmtree(tmp, ignore_errors=True)
