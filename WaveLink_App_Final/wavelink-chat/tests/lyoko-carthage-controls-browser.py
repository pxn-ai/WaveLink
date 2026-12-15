"""Play both Carthage objectives from a normal Game Center spawn.
Uses the actual timer, path, Arena transfers, key and Interface buttons.
"""
import os
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch, fixed_match_seed

c=runpy.run_path("tests/lyoko-controls-browser.py")
observe,wait,drive,hold,snapshot,start=(c[n] for n in ("observe","wait","drive","keyhold","snapshot","start_ui"))
KEY_ROUTE=[(0,-24),(0,-35),(0,-47.5),(10,-48),(10,-59),(8,-59.5),(0,-59.5),(-2,-59.5),(-2,-53)]
LIFT_ROUTE=[(11,-46),(11,-52),(5,-52),(5,-49),(5,-41),(13.5,-41),(15,-48),(0,-48)]


def walk(page, route):
    for x,z in route:
        assert drive(page,x,z,tolerance=.85,limit=7), ((x,z),snapshot(page))
        print("Waypoint",(x,z),snapshot(page),flush=True)


def key_run(page):
    assert observe(page,"s.sector5.timerSeconds===150 && !s.sector5.timerRunning")
    walk(page,KEY_ROUTE)
    wait(page,"s.sector5.timerRunning")
    # Wings are a normal Aelita ability. Use them to cross the moving upper bridge.
    page.keyboard.press("e")
    wait(page,"w.abilityT>0")
    hold(page,["Space"],.68)
    walk(page,[(11,-52),(11,-46)])
    page.keyboard.press("e")
    wait(page,"w.grounded && w.y>25 && w.y<27",5000)
    walk(page,[(17,-46),(26,-46)])
    wait(page,"s.sector5.atKey(w) && w.grounded")
    page.keyboard.press("f")
    wait(page,"s.sector5.downloading && !s.sector5.timerRunning && s.carthage.unlocked.value")
    page.screenshot(path=c["ART"] / "key-secured.png")
    print("Key secured by F, traps stopped",snapshot(page),flush=True)
    walk(page,LIFT_ROUTE)
    wait(page,"s.travel.state==='TERRACE'")
    if os.getenv("LYOKO_KEY_EXTRACT")=="1":
        assert drive(page,0,-62,tolerance=.85,limit=7)
        wait(page,"towerInteraction(s,w)==='extract'")
        page.keyboard.press("f")
        page.locator(".ly-exits [data-way='3']").click()
        wait(page,"s.sector===3 && s.worldReady && !s.travel.locked",25000)
        assert observe(page,"!s.freeRoam && s.towers[0].activated && w.charId===1 && w.alive")
        page.screenshot(path=c["ART"] / "scipio-key-mountain.png")
        print("SCIPIO → Key → elevator → Data Tunnel → active Mountain mission",snapshot(page),flush=True)
        return
    assert drive(page,0,-75,tolerance=.85,limit=7)
    wait(page,"towerInteraction(s,w)==='download'")
    hold(page,"f",16.0)
    value=observe(page,"[s.sector5.downloadProgress,s.sector5.aelitaDrain,s.sector5.status]")
    print("Download",value,snapshot(page),flush=True)
    assert value[0]>0
    page.screenshot(path=c["ART"] / "key-download.png")
    wait(page,"s.ending?.done && s.matchOver",30000)
    assert observe(page,"s.sector5.aelitaDrain===100 && s.sector5.status==='DEFEAT'")
    assert page.locator("#lyResultTitle").inner_text()=="Game Over"
    page.screenshot(path=c["ART"] / "key-natural-drain-loss.png")
    page.click("[data-ending=REMATCH]")
    wait(page,"s?.round===2 && s.worldReady && !s.matchOver && !s.travel?.locked")
    assert observe(page,"s.sector5.phase==='FIND_KEY' && !s.sector5.timerRunning && s.sector5.timerSeconds===150 && s.sector5.downloadProgress===0 && s.sector5.aelitaDrain===0")
    print("Natural Scyphozoa drain defeat and Rematch reset",snapshot(page),flush=True)


def core_defense(page):
    # Use the left Arena transfer; real kit comes from the world pickup.
    assert drive(page,-10,-8,tolerance=1.1)
    wait(page,"towerInteraction(s,w)==='transfer'")
    page.keyboard.press("f")
    wait(page,"w.y<-30 && !w.carthageTrip")
    page.screenshot(path=c["ART"] / "core-balcony.png")
    assert observe(page,"s.sector5.coreLayers[0]>0")
    hit=observe(page,"s.sector5.coreLayers[0]")
    wait(page,f"s.sector5.coreLayers[0]<{hit}",20000)
    print("Core defended area reached; live monsters dealt shield damage",snapshot(page),flush=True)


if __name__=="__main__":
    c["ART"].mkdir(parents=True,exist_ok=True)
    m=runpy.run_path("tests/test_lyoko.py")
    _,nodes,temp=m["make_stations"](1,seed=31)
    port=m["free_port"]()
    srv=m["serve"](nodes[0],"127.0.0.1",port)
    action=os.getenv("LYOKO_SCENARIO","KEY_RUN")
    try:
        with sync_playwright() as p, launch(p) as browser:
            page=browser.new_page(viewport={"width":960,"height":600})
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("console",lambda m:errors.append(m.text) if m.type=="error" else None)
            url=f"http://127.0.0.1:{port}"
            if os.getenv("LYOKO_KEY_EXTRACT")=="1":
                with fixed_match_seed(0):
                    start(page,url,1,2,"KEY_RUN")
                wait(page,"towerInteraction(s,w)==='scipio'")
                page.keyboard.press("f")
                wait(page,"s.sector===4 && s.worldReady && !s.travel.locked && s.sector5?.scenario==='KEY_RUN'",30000)
            else:
                start(page,url,1 if action=="KEY_RUN" else 0,4,action)
            (key_run if action=="KEY_RUN" else core_defense)(page)
            assert not errors,errors
    finally:
        srv.shutdown()
        nodes[0].stop()
        shutil.rmtree(temp,ignore_errors=True)
