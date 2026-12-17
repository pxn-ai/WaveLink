"""Play a Way Tower trip using normal controls; stage only the victory outcome."""
import os
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch, fixed_match_seed

c=runpy.run_path("tests/browser/lyoko/lyoko-controls-browser.py")
observe,wait,drive,hold,snapshot,start=(c[n] for n in ("observe","wait","drive","keyhold","snapshot","start_ui"))


def play(page, root):
    touch=os.getenv("LYOKO_TOUCH")=="1"
    def choose(selector,timeout):
        control=page.locator(selector)
        (control.tap if touch else control.click)(timeout=timeout)
    with fixed_match_seed(8):
        start(page,root,0,0)
    pickup=observe(page,"s.pickups.find(p=>p.kind===OWN_VEHICLE[w.charId])")
    if not observe(page,"w.vehicleT>0"):
        assert drive(page,pickup["x"],pickup["z"],mounted_ok=True),snapshot(page)
    wait(page,"w.vehicleT>0")
    tower=observe(page,"s.towers[1]")
    print("Boarded", snapshot(page),"Way Tower",tower,flush=True)
    hold(page,["Space"],1.1)
    assert drive(page,tower["x"],tower["z"]+5,tolerance=1.2),snapshot(page)
    # Land under the fixed-size Way Tower door. The longer approach on the
    # enlarged map lets the sustained mount climb reach a different altitude.
    for _ in range(7):
        if observe(page,"towerInteraction(s,w)==='enter'"):
            break
        if observe(page,"w.y>s.towers[1].y+2"):
            hold(page,["Shift"],.30)
        else:
            assert drive(page,tower["x"],tower["z"]+5.65,tolerance=.48,limit=4),snapshot(page)
    assert observe(page,"towerInteraction(s,w)==='enter'"), snapshot(page)
    old_hp=observe(page,"w.hp")
    if touch: choose("#ltCode",3000)
    else: page.keyboard.press("f")
    page.wait_for_timeout(160)
    if not observe(page,"w.inTower"):
        hold(page,"f",.14)
        assert observe(page,"w.inTower"), ("Way Tower approach changed",snapshot(page))
        raise AssertionError("The Way Tower ignored a real quick F tap; a longer hold entered.")
    print("Entered with one F tap",snapshot(page),flush=True)
    # The wheelbase fits through the Way Tower's lower door; go inside to its selector.
    wait(page,"w.inTower")
    assert drive(page,0,2.3,tolerance=.55,limit=6),snapshot(page)
    assert page.locator(".ly-way-panel").is_hidden()
    page.keyboard.press("f")
    assert page.locator(".ly-way-panel").is_hidden()
    assert not page.evaluate("window.playWayTowerTravel('ICE')")
    assert page.evaluate("window.playEnding('CODE_LYOKO')")
    page.locator("[data-ending=FREE_ROAM]").wait_for(timeout=15000)
    assert not page.evaluate("canTravelBetweenLyokoSectors(LYOKO.state)")
    choose("[data-ending=FREE_ROAM]",6000)
    wait(page,"s.freeRoam && !s.matchOver")
    old_hp=observe(page,"w.hp")
    if page.locator(".ly-way-panel").is_hidden():
        if touch: choose("#ltCode",3000)
        else: page.keyboard.press("f")
    choose(".ly-way-panel [data-wt-sector='2']",5000)
    # A solo trip starts immediately; only a multi-station trip asks for confirmation.
    wait(page,"s.wayTravel?.locked",5000)
    wait(page,"s.sector===2 && s.worldReady && s.wayTravel?.state==='IDLE' && w.inTower",25000)
    assert observe(page,f"w.vehicleT>0 && w.hp==={old_hp} && w.towerIndex===1")
    # Leave the destination lower chamber by moving towards its open door.
    assert drive(page,0,3.95,tolerance=.4,limit=6),snapshot(page)
    if touch: choose("#ltCode",3000)
    else: hold(page,"f",.14)
    wait(page,"!w.inTower",5000)
    assert observe(page,"s.renderer.getContext().getError()===0")
    print("Completed Forest to Ice on the Overboard, and exited the destination on it",snapshot(page),flush=True)
    page.screenshot(path=c["ART"] / ("forest-to-ice-way-tower-touch.png" if os.getenv("LYOKO_TOUCH")=="1" else "forest-to-ice-way-tower.png"))


if __name__=="__main__":
    c["ART"].mkdir(parents=True,exist_ok=True)
    m=runpy.run_path("tests/games/test_lyoko.py")
    _,nodes,temp=m["make_stations"](1,seed=31)
    port=m["free_port"]()
    srv=m["serve"](nodes[0],"127.0.0.1",port)
    try:
        with sync_playwright() as p, launch(p) as browser:
            page=browser.new_page(viewport={"width":960,"height":600},has_touch=os.getenv("LYOKO_TOUCH")=="1")
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("console",lambda m:errors.append(m.text) if m.type=="error" else None)
            play(page,f"http://127.0.0.1:{port}")
            assert not errors,errors
    finally:
        srv.shutdown()
        nodes[0].stop()
        shutil.rmtree(temp,ignore_errors=True)
