"""Exercise both reliable finishes over encrypted simulated air, with two real WebGL clients."""
import os
from pathlib import Path
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch


def check(browser, urls, host, guest, rid):
    pages = [browser.new_page(viewport={"width": 800, "height": 520}) for _ in urls]
    errors = []
    for pg, url in zip(pages, urls):
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.goto(url)
    a, b = pages

    def both(condition):
        for page in pages:
            page.bring_to_front()
            try:
                page.wait_for_function("() => " + condition, timeout=45000)
            except Exception:
                print(errors[:3], page.evaluate("""() => {
                  const s=LYOKO.state;
                  return [s?.round,s?.worldReady,s?.ending?.age,s?.ending?.result,s?.freeRoam,
                    document.querySelector('#lyModal')?.textContent];
                }"""))
                raise
        assert not errors, errors[:3]

    def ready(n):
        both(f"LYOKO.state?.round==={n} && LYOKO.state?.worldReady && LYOKO.state.warriors.every(w=>w.model && !w.virtT)")
        both("""(() => {
          const s=LYOKO.state,w=s.warriors[0];
          return !s.matchOver && !s.freeRoam && s.monsters.length && s.towerArt.every(t=>t.grp.visible)
            && s.towerMesh.auraMat.uniforms.uColor.value.getHex()===0xff2a3c && !s.terrain.deletion
            && groundHeightAt(s,w.x,w.y+1,w.z,0)!=null && s.dom.modal.hidden;
        })()""")

    def preview(code):
        # Hold just this renderer's clock for frame checks on slow SwiftShader.
        # The second station and the actual terminal runs use normal time.
        assert a.evaluate("""code => {
          window.clock=GC.now;
          window.frameAt=0;
          GC.now=rid=>LYOKO.state.room.t0+LYOKO.state.ending.result.at+frameAt;
          return window.playEnding(code);
        }""", code)

    def shot(name, t):
        a.evaluate("t=>window.frameAt=t", t)
        a.wait_for_function("t=>LYOKO.state.ending.age>=t-.001", arg=t)
        if os.getenv("ENDING_PREVIEWS"):
            a.screenshot(path=str(Path(os.environ["ENDING_PREVIEWS"]) / f"{name}.png"))

    def results(title):
        both("LYOKO.state.ending.done && !LYOKO.state.dom.modal.hidden")
        for page in pages:
            assert page.inner_text("#lyResultTitle") == title
        assert b.is_disabled("[data-ending=REMATCH]")
        assert host.rooms[rid]["results"] == guest.rooms[rid]["results"]
        assert a.evaluate("LYOKO.state.ending.result.at") == b.evaluate("LYOKO.state.ending.result.at")
        assert not a.evaluate("window.playEnding('CODE_XANA')")

    ready(1)
    assert not b.evaluate("window.playEnding('CODE_XANA')")
    preview("CODE_XANA")
    shot("tower", 1.18)
    assert a.evaluate("LYOKO.state.towerArt[1].auraMat.uniforms.uCut.value>6")
    shot("sector", 4.1)
    assert a.evaluate("""() => {
      const s=LYOKO.state,e=s.ending;
      return !s.towerArt[1].grp.visible && e.deleted(e.site.x,e.site.z) &&
        !e.deleted(e.site.x+e.range,e.site.z) && e.fx.wave.material.uniforms.tint.value.getHex()===0xffdf87;
    }""")
    shot("sea", 7.35)
    a.evaluate("GC.now=clock")
    results("Game Over")
    both("""(() => {
      const s=LYOKO.state,w=s.warriors[0];
      return s.towerArt.every(t=>!t.grp.visible) && !w.grounded && w.y<s.killY
        && groundHeightAt(s,w.x,Infinity,w.z,0)===null && s.renderer.getContext().getError()===0;
    })()""")
    a.click("[data-ending=REMATCH]")
    ready(2)
    print("Sector deletion, fall and fresh terrain on both stations passed", flush=True)
    preview("CODE_LYOKO")
    shot("wave", 1.45)
    assert a.evaluate("LYOKO.state.ending.fx.signalBands.some(b=>b.visible && b.material.opacity>0.1)")
    shot("wipe", 2.85)
    assert a.evaluate("LYOKO.state.monsters.length===LYOKO.state.ending.cast.length-1")
    a.evaluate("GC.now=clock")
    results("Victory")
    both("!LYOKO.state.monsters.length && LYOKO.state.towerMesh.auraMat.uniforms.uColor.value.getHex()===0x2b8cff && LYOKO.state.towers[0].towerType==='TOWER'")
    a.click("[data-ending=REMATCH]")
    ready(3)
    print("Victory wipe and rematch passed", flush=True)
    a.evaluate("""() => {
      const s=LYOKO.state,w=s.warriors[0];
      Object.assign(s.mission,{phase:LY_PHASE.possessed,target:1});
      Object.assign(w,{corrupt:true,inTower:true,towerIndex:1,x:0,y:LY_INTERIOR_Y+LY_LIFT_HEIGHT,
        z:-4,yaw:0,terminalPrep:1,codeTime:LY_CODE_TIME-.01});
      stepCodeRunner(s,w,1,.02);
    }""")
    results("Game Over")
    a.click("[data-ending=LOBBY]")
    both("!LYOKO.state && document.querySelector('.lobby.lyoko')")
    a.click("[data-act=warriors]")
    a.click(".lobby.lyoko .primary")
    ready(4)
    print("Possessed terminal and return to lobby passed", flush=True)
    a.evaluate("""() => {
      const s=LYOKO.state,w=s.warriors[0];
      s.mission.phase=LY_PHASE.clear;
      Object.assign(w,{inTower:true,towerIndex:0,x:0,y:LY_INTERIOR_Y+LY_LIFT_HEIGHT,z:-4.5});
      triggerCodeLyoko(s,w);
    }""")
    results("Victory")
    a.click("[data-ending=FREE_ROAM]")
    both("LYOKO.state.freeRoam && !LYOKO.state.matchOver && LYOKO.state.dom.modal.hidden")
    for page in pages:
        assert page.evaluate("""() => {
          const s=LYOKO.state,w=s.warriors[s.meSeat], age=s.mission.age;
          for(let i=0;i<150;i++) stepLyokoSimulation(s,.02);
          return !s.monsters.length && age===s.mission.age && !missionControlsWarrior(s,w)
            && towerInteraction(s,{...w,...s.towers[1],inTower:false})==='enter'
            && s.travel.canAscend && !canUseTowerTerminal(s,w);
        }""")
    assert not errors, errors[:3]
    print("Host terminal and synchronized Free-Roam passed", flush=True)
    assert a.evaluate("window.playSector5Stage('TRANSPORTER')")
    both("""LYOKO.state.sector===4 && LYOKO.state.worldReady && !LYOKO.state.travel.locked &&
        LYOKO.state.freeRoam && LYOKO.state.travel.canAscend && !LYOKO.state.sector5 &&
        !LYOKO.state.monsters.length && LYOKO.state.carthage.unlocked.value""")
    print("Free-Roam Sector 5 transfer passed", flush=True)


if __name__ == "__main__":
    m = runpy.run_path("tests/games/test_lyoko.py")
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
                check(browser, urls, host, guest, rid)
            finally:
                browser.close()
    finally:
        for srv in services:
            srv.shutdown()
        for node in nodes:
            node.stop()
        shutil.rmtree(tmp, ignore_errors=True)
