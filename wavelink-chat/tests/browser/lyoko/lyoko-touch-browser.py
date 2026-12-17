"""Chromium touch inputs in an isolated Free-Roam practice fixture."""
import os
from pathlib import Path
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import fixed_match_seed, launch

controls=runpy.run_path("tests/browser/lyoko/lyoko-controls-browser.py")
start,wait,observe=(controls[k] for k in ("start_ui","wait","observe"))
suite=runpy.run_path("tests/games/test_lyoko.py")
out=Path(os.getenv("LYOKO_TOUCH_ART","build/lyoko-full-qa/touch"))
out.mkdir(parents=True,exist_ok=True)
_,nodes,tmp=suite["make_stations"](1,seed=31)
port=suite["free_port"]()
server=suite["serve"](nodes[0],"127.0.0.1",port)

try:
    with sync_playwright() as p, launch(p) as browser:
        ctx=browser.new_context(viewport={"width":844,"height":390},is_mobile=True,has_touch=True,
                                device_scale_factor=1)
        page=ctx.new_page()
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.on("console",lambda m:errors.append(m.text) if m.type=="error" else None)
        touch=ctx.new_cdp_session(page)
        with fixed_match_seed(8):
            page.goto(f"http://127.0.0.1:{port}")
            for sel in ("#gcBtn", ".current [data-act=lobby]", ".lobby.lyoko .go",
                        "[data-lobby-lymode='1']", "[data-lobby-lysec='0']", "[data-act=warriors]", "[data-lobby-lychar='1']", ".lobby.lyoko .primary"):
                page.click(sel,timeout=15000)
            # Stage a cleared round to isolate input from approaching monsters.
            page.wait_for_function("""() => {
              const s=LYOKO.state;
              if(!s?.worldReady) return false;
              s.freeRoam=true;s.deactivated=true;return true;
            }""")
        wait(page,"s.worldReady && s.webgl && w?.model?.source==='glb' && !w.virtT && !w.protectT && !s.dom.touch.hidden")
        assert observe(page,"s.touchMedia.matches && w.grounded")
        assert page.locator("#ltJoy").is_visible() and page.locator("#ltLook").is_visible()

        def box(selector):
            r=page.locator(selector).bounding_box()
            assert r,(selector,observe(page,"[s.elapsed,w.alive,w.abilityT,s.matchOver,s.viewSpectate,s.travel.state,s.dom.touch.hidden,s.touchMedia.matches,getComputedStyle(s.dom.touch).display]"))
            return r

        def centre(selector):
            r=box(selector)
            return r["x"]+r["width"]/2,r["y"]+r["height"]/2

        def event(kind,*pts):
            touch.send("Input.dispatchTouchEvent",{
                "type":"touch"+kind,
                "touchPoints":[{"x":x,"y":y,"id":i} for i,(x,y) in enumerate(pts)]})

        before=observe(page,"[w.x,w.z]")
        x,y=centre("#ltJoy")
        event("Start",(x,y));event("Move",(x,y-24))
        wait(page,f"Math.hypot(w.x-({before[0]}),w.z-({before[1]}))>.35")
        event("Cancel")
        wait(page,"s.joy.pid===null && s.joy.x===0 && s.joy.y===0")
        # Interrupt a genuine captured pointer, as happens when system UI
        # takes focus while a finger is still down.
        event("Start",(x,y));event("Move",(x+20,y))
        wait(page,"s.joy.pid!==null && s.joy.x>.1")
        page.evaluate("() => {const s=LYOKO.state,j=s.box.querySelector('#ltJoy');j.releasePointerCapture(s.joy.pid);}")
        event("Move",(x+22,y))
        wait(page,"s.joy.pid===null && s.joy.x===0 && s.joy.y===0",3000)
        event("End")
        print("Touch movement, cancel and lost capture passed",flush=True)
        shoulder=observe(page,"s.shoulder")
        page.touchscreen.tap(*centre("#ltCam"))
        assert observe(page,f"s.shoulder===-{shoulder}")
        yaw=observe(page,"w.yaw")
        r=box("#ltLook")
        x,y=r["x"]+r["width"]*.48,r["y"]+r["height"]*.38
        event("Start",(x,y));event("Move",(x+27,y+10));event("End")
        wait(page,f"Math.abs(w.yaw-({yaw}))>.095 && s.lookTouch.pid===null")
        page.touchscreen.tap(*centre("#ltSkill"))
        wait(page,"w.abilityT>0 && w.cooldown>0 && !s.dom.flyDown.hidden")
        page.locator("#ltDown").wait_for(state="visible",timeout=5000)
        y0=observe(page,"w.y")
        event("Start",centre("#ltJump"))
        wait(page,f"w.y>({y0})+.35")
        event("End")
        wait(page,"!s.touchBtns.jump")
        assert page.locator("#ltDown").is_visible(), observe(page,"[w.charId,w.abilityT,s.dom.flyDown.hidden,s.dom.touch.hidden,s.elapsed]")
        high=observe(page,"w.y")
        event("Start",centre("#ltDown"))
        wait(page,f"w.y<({high})-.25")
        event("End")
        wait(page,"!s.touchBtns.down")
        event("Start",centre("#ltFire"))
        wait(page,"w.fireCd>0 || w.attackT>0")
        event("Cancel")
        wait(page,"!s.touchBtns.fire")
        assert observe(page,"w.alive && s.renderer.getContext().getError()===0")
        page.screenshot(path=out/"03-mobile-after-fire.png")
        assert not errors,errors
        print("Touch joystick, cancel, aim drag, shoulder, wings, climb, descend and fire passed")
finally:
    server.shutdown()
    for node in nodes: node.stop()
    shutil.rmtree(tmp,ignore_errors=True)
