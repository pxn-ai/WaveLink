"""Play an actual two-station PvP duel in Carthage via the shipped game UI."""
import math
import os
from pathlib import Path
import time
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch

controls=runpy.run_path("tests/browser/lyoko/lyoko-controls-browser.py")
observe,wait,keyhold=(controls[n] for n in ("observe","wait","keyhold"))


def aim(page, victim):
    x,y,z,yaw,pitch=observe(page,"[w.x,w.y,w.z,w.yaw,w.pitch]")
    vx,vy,vz=victim[:3]
    angle=math.atan2(x-vx,z-vz)
    delta=(angle-yaw+math.pi)%(2*math.pi)-math.pi
    elevation=math.atan2(vy-y-.32, math.hypot(vx-x,vz-z))
    # Feed relative mouse coordinates to the game's own pointer-lock input.
    page.locator("canvas.ly-world").dispatch_event("mousemove",{"movementX":round(-delta/.0026),
                                                               "movementY":round((pitch-elevation)/.0022)})


def main():
    suite=runpy.run_path("tests/games/test_lyoko.py")
    _,nodes,temp=suite["make_stations"](3,seed=21)
    servers=[]
    pages=[]
    out=Path(os.getenv("LYOKO_PVP_ART","build/lyoko-full-qa/pvp"))
    out.mkdir(parents=True,exist_ok=True)
    try:
        with sync_playwright() as p, launch(p) as browser:
            errors=[]
            for node in nodes:
                port=suite["free_port"]()
                servers.append(suite["serve"](node,"127.0.0.1",port))
                page=browser.new_page(viewport={"width":900,"height":560})
                page.on("pageerror",lambda e:errors.append(str(e)))
                page.on("console",lambda m:errors.append(m.text) if m.type=="error" else None)
                page.goto(f"http://127.0.0.1:{port}")
                page.click("#gcBtn")
                pages.append(page)
            a,b,c=pages
            a.click(".current [data-act=lobby]")
            a.locator(".lobby.lyoko .pick label").filter(has_text="Bob").click()
            a.click(".lobby.lyoko .go")
            for sel in ("[data-lobby-lymode='0']", "[data-lobby-lysec='4']", "[data-act=warriors]", "[data-lobby-lychar='2']"):
                a.click(sel)
                if sel.startswith("[data-lobby-"):
                    a.wait_for_selector(sel+"[aria-pressed=true]")
            b.click(".gc-activity [data-g=lyoko]")
            b.locator(".invite",has_text="Code Lyoko").locator(".yes").click()
            b.click("[data-lobby-lychar='0']")
            b.wait_for_selector("[data-lobby-lychar='0'][aria-pressed=true]")
            a.wait_for_function("() => GC.current()?.o.chars[2] === 0")
            a.click(".lobby.lyoko .primary[data-act=start]",timeout=20000)
            for page in (a,b):
                wait(page,"s?.worldReady && s.mode===0 && s.sector===4 && !s.travel?.locked && w?.grounded && !w.virtT && w.model?.source==='glb'",45000)
                assert observe(page,"!s.sector5 && !s.allyAelita && !s.monsters.length && !s.freeRoam && s.renderer.getContext().getError()===0")
                assert page.locator("#lyArrow").is_hidden(), page.locator("#lyArrowTxt").text_content()
            a.screenshot(path=out/"01-start.png")
            print("PvP through Game Lobby, Join, warrior selection and Start game",flush=True)
            print("Positions",*[observe(pg,"s.warriors.map(q=>[q.charId,q.x,q.y,q.z,q.hp])") for pg in (a,b)],flush=True)
            c.click(".gc-activity [data-g=lyoko]")
            c.locator(".live-row").filter(has_text="Code Lyoko").locator(".watch").click()
            c.wait_for_function("() => LYOKO.state?.spec && LYOKO.state?.worldReady",timeout=30000)
            c.click("#lySpecBar [data-cam='0']")
            assert observe(c,"s.specFollow===0") and nodes[2].hub.stats.get("lyoko_tx",0)==0
            # Move off the pad and let a regular remote snapshot arrive.
            b.bring_to_front()
            keyhold(b,"s",.28)
            a.bring_to_front()
            target=observe(b,"[w.x,w.y,w.z]")
            wait(a,f"s.warriors.every(q=>q.alive) && Math.hypot(s.warriors[1].x-({target[0]}),s.warriors[1].z-({target[2]}))<.7")
            a.mouse.click(450,310)
            a.wait_for_function("() => document.pointerLockElement===LYOKO.state.cv")
            target=observe(a,"[s.warriors[1].x,s.warriors[1].y,s.warriors[1].z]")
            aim(a,target)
            print("Aim", target, observe(a,"[w.yaw,w.pitch,w.cooldown,telekinesisTarget(s,w)?.seat]"),flush=True)
            assert observe(a,"telekinesisTarget(s,w)?.seat===1")
            a.keyboard.press("e")
            print("Ability input",observe(a,"[w.cooldown,w.abilityT]"),flush=True)
            wait(b,"!!w.levitation || w.y>7.0",5000)
            b.screenshot(path=out/"02-telekinesis.png")
            wait(b,"w.y<6.5 && !w.levitation",6000)
            a.bring_to_front()
            if not a.evaluate("document.pointerLockElement===LYOKO.state.cv"):
                a.mouse.click(450,310)
                a.wait_for_function("() => document.pointerLockElement===LYOKO.state.cv")
            target=observe(b,"[w.x,w.y,w.z]")
            aim(a,target)
            a.mouse.down()
            try:
                # Projectiles and hit reactions can move the target. Keep
                # aiming through the same pointer input a player would use.
                deadline=time.monotonic()+17
                while time.monotonic()<deadline and observe(b,"w.alive"):
                    victim=observe(a,"[s.warriors[1].x,s.warriors[1].y,s.warriors[1].z]")
                    aim(a,victim)
                    gap=observe(a,"Math.hypot(w.x-s.warriors[1].x,w.z-s.warriors[1].z)")
                    if gap>5:
                        keyhold(a,"w",.18)
                    else:
                        a.wait_for_timeout(170)
                assert not observe(b,"w.alive"), observe(b,"[w.hp,w.x,w.y,w.z]")
            finally:
                a.mouse.up()
            for page in pages:
                page.wait_for_selector("#lyResultTitle",state="visible",timeout=15000)
                assert page.locator("#lyResultTitle").inner_text()=="Yumi wins!"
            for i,page in enumerate(pages):
                page.screenshot(path=out/f"03-result-{i}.png")
            print("Telekinesis, PvP damage and devirtualization, identical winner for host/guest/spectator",flush=True)
            assert not errors,errors
    finally:
        for srv in servers: srv.shutdown()
        for node in nodes: node.stop()
        shutil.rmtree(temp,ignore_errors=True)


if __name__=="__main__":
    main()
