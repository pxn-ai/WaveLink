"""Play both Carthage objectives from a normal Game Center spawn.
Uses the actual timer, path, Arena transfers, key and Interface buttons.
"""
import math
import os
import runpy
import shutil
import time

from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch, fixed_match_seed

c=runpy.run_path("tests/browser/lyoko/lyoko-controls-browser.py")
observe,wait,drive,hold,snapshot,start=(c[n] for n in ("observe","wait","drive","keyhold","snapshot","start_ui"))
aim=runpy.run_path("tests/browser/lyoko/lyoko-pvp-controls-browser.py")["aim"]
KEY_ROUTE=[(0,-24),(0,-35),(0,-47.5),(10,-48),(10,-56),(10,-58.65),(8,-59.5),(0,-59.5),(-2,-59.5),(-2,-53)]
LIFT_ROUTE=[(11,-46),(11,-52),(5,-52),(5,-49),(5,-41),(13.5,-41),(15,-48),(0,-48)]


def walk(page, route):
    for x,z in route:
        assert drive(page,x,z,tolerance=.85,limit=14), ((x,z),snapshot(page))
        print("Waypoint",(x,z),snapshot(page),flush=True)


def key_run(page):
    assert observe(page,"s.sector5.timerSeconds===150 && !s.sector5.timerRunning")
    staged_route=os.getenv("LYOKO_KEY_STAGE_ROUTE")=="1"
    if staged_route:
        # Optional capture fallback: stage only the initial position. The timer,
        # F-Key, lift, enemies, download and Scyphozoa decision remain live.
        page.evaluate("""() => {
          const s=LYOKO.state,w=s.warriors[s.meSeat];
          Object.assign(w,{x:25.4,y:26,z:-46,vx:0,vy:0,vz:0});
        }""")
        wait(page,"s.sector5.timerRunning")
    else:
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
    wait(page,"s.travel.state==='TERRACE' && s.carthage.trapsLocked")
    if os.getenv("LYOKO_KEY_EXTRACT")=="1":
        assert drive(page,0,-62,tolerance=.85,limit=7)
        assert observe(page,"towerInteraction(s,w)!=='extract'")
        page.keyboard.press("f")
        assert page.locator(".ly-exits").is_hidden()
        assert not page.evaluate("window.playSector5Stage('TUNNEL',3)")
        assert page.evaluate("window.playSector5Ending('KEY_WIN')")
        page.locator("[data-ending=FREE_ROAM]").wait_for(timeout=15000)
        page.locator("[data-ending=FREE_ROAM]").click()
        wait(page,"s.freeRoam && !s.matchOver")
        wait(page,"towerInteraction(s,w)==='extract'")
        page.keyboard.press("f")
        page.locator(".ly-exits [data-way='3']").click()
        wait(page,"s.sector===3 && s.worldReady && !s.travel.locked",25000)
        assert observe(page,"s.freeRoam && !s.monsters.length && !s.towers[0].activated && w.charId===1 && w.alive")
        if not observe(page,"towerInteraction(s,w)==='scipio'"):
            ledge=observe(page,"""(() => {
              for(let r=1.5;r<25;r+=1.5) for(let i=0;i<32;i++) {
                const a=i*Math.PI/16, dx=r*Math.cos(a), dz=r*Math.sin(a);
                let y=w.y, walkable=true;
                for(let d=.6;d<=r+.15;d+=.6) {
                  const t=Math.min(1,d/r),h=surfaceHeight(s.terrain,w.x+dx*t,y+.65,w.z+dz*t);
                  if(h==null || Math.abs(h-y)>.55) {walkable=false;break;}
                  y=h;
                }
                const p={...w,x:w.x+dx,y,z:w.z+dz};
                if(!walkable || towerInteraction(s,p)!=="scipio") continue;
                // The keyboard driver stops within a tolerance, not exactly at
                // the query point. Avoid a one-point-wide prompt at the edge.
                const near=[[-.30,0],[.30,0],[0,-.30],[0,.30]].every(([ox,oz])=>{
                  const x=p.x+ox,z=p.z+oz,g=surfaceHeight(s.terrain,x,p.y+.7,z);
                  return g!=null && Math.abs(g-p.y)<.55 &&
                    towerInteraction(s,{...p,x,y:g,z})==="scipio";
                });
                if(near) return [p.x,p.z];
              }
              return null;
            })()""")
            assert ledge and drive(page,*ledge,tolerance=.23,limit=10), (ledge,snapshot(page))
        try:
            wait(page,"towerInteraction(s,w)==='scipio'",5000)
        except Exception:
            print("SCIPIO return prompt was not in range",snapshot(page),flush=True)
            raise
        page.screenshot(path=c["ART"] / "key-victory-mountain.png")
        page.keyboard.press("f")
        wait(page,"s.sector===4 && s.worldReady && s.freeRoam && !s.sector5 && !s.travel.locked",30000)
        print("Data Tunnel rejected before victory; post-win Mountain and SCIPIO round trip passed",snapshot(page),flush=True)
        return
    assert drive(page,0,-75,tolerance=.85,limit=7)
    wait(page,"towerInteraction(s,w)==='download'")
    wait(page,"s.sector5.wave===3 && s.monsters.filter(m=>m.alive).length===3",6000)
    assert observe(page,"s.mission.phase===LY_PHASE.waiting && s.sector5.downloadProgress===0")
    hold(page,"f",2.0)
    assert observe(page,"s.mission.phase===LY_PHASE.waiting && s.sector5.downloadProgress>0 && s.sector5.downloadProgress<40")
    # Defend the download as a player would. No enemies or progress are set
    # by the test, and the observed targets only steer real mouse input.
    quiet=os.getenv("LYOKO_KEY_QUIET")=="1"
    page.mouse.click(475,315)
    page.wait_for_function("() => document.pointerLockElement===LYOKO.state.cv")
    first_scy=None
    capture_shot=False
    firing=False
    page.keyboard.down("f")
    try:
        deadline=time.monotonic()+27
        while time.monotonic()<deadline:
            phase,progress,over=observe(page,"[s.mission.phase,s.sector5.downloadProgress,s.matchOver]")
            if phase not in (0,6) and first_scy is None:
                first_scy=progress
                assert observe(page,"s.carthage.trapsLocked && !s.sector5.timerRunning")
                print("Scyphozoa revealed during live download",progress,phase,flush=True)
            if over: break
            if first_scy is not None:
                if not capture_shot and observe(page,"s.mission.phase===LY_PHASE.grabbing && s.scyArt?.fade>.8"):
                    capture_shot=True
                    page.screenshot(path=c["ART"] / "key-scyphozoa-grapple.png")
                if firing: page.mouse.up();firing=False
                page.wait_for_timeout(180)
                continue
            target=observe(page,"""(() => {
              const m=s.monsters.filter(q=>q.alive).sort((a,b)=>aiDist(a,w)-aiDist(b,w))[0];
              return m ? [m.x,m.y-.45,m.z] : null;
            })()""")
            if target is not None:
                aim(page,target)
                if not firing:
                    page.mouse.down()
                    firing=True
            elif firing:
                page.mouse.up()
                firing=False
            page.wait_for_timeout(180)
    finally:
        if firing: page.mouse.up()
        page.keyboard.up("f")
    print("First Scyphozoa progress",first_scy,"download",snapshot(page),flush=True)
    if not quiet:
        assert first_scy is not None and 40<=first_scy<67, (first_scy,snapshot(page))
    else:
        assert first_scy is None
    page.screenshot(path=c["ART"] / ("key-quiet-download.png" if quiet else "key-delayed-scyphozoa.png"))
    try:
        wait(page,"s.ending?.done && s.matchOver",30000)
    except Exception:
        print("Unfinished download",observe(page,"[s.mission.phase,s.mission.age,s.mission.sx,s.mission.sy,s.mission.sz,s.sector5.downloadProgress,s.sector5.aelitaDrain]"),snapshot(page),flush=True)
        raise
    if quiet:
        assert observe(page,"s.sector5.status==='VICTORY' && s.sector5.aelitaDrain===0 && s.mission.phase===LY_PHASE.waiting"),snapshot(page)
        assert page.locator("#lyResultTitle").inner_text()=="Victory"
    else:
        assert observe(page,"s.sector5.status==='VICTORY' || (s.sector5.aelitaDrain===100 && s.sector5.status==='DEFEAT')"),snapshot(page)
        assert page.locator("#lyResultTitle").inner_text() in ("Game Over","Victory")
    page.screenshot(path=c["ART"] / ("key-quiet-result.png" if quiet else "key-delayed-result.png"))
    page.click("[data-ending=REMATCH]")
    wait(page,"s?.round===2 && s.worldReady && !s.matchOver && !s.travel?.locked")
    assert observe(page,"s.sector5.phase==='FIND_KEY' && !s.sector5.timerRunning && s.sector5.timerSeconds===150 && s.sector5.downloadProgress===0 && s.sector5.aelitaDrain===0")
    print("Natural Key Run result and Rematch reset",snapshot(page),flush=True)


def core_defense(page):
    # The actual opening hunters must cast at the player in the Arena,
    # rather than merely existing alive below the map.
    opening=observe(page, "s.monsters.filter(m=>m.s5Role==='PLAYER_HUNTER').map(m=>m.id)")
    assert len(opening)==2
    wait(page,"s.monsters.some(m=>m.s5Role==='PLAYER_HUNTER' && m.cast?.seat===w.seat)",7000)
    print("Opening Arena hunter cast at player",snapshot(page),flush=True)
    # Use the left Arena transfer; real kit comes from the world pickup.
    assert drive(page,-10,-8,tolerance=1.1)
    wait(page,"towerInteraction(s,w)==='transfer'")
    page.keyboard.press("f")
    wait(page,"w.y<-30 && !w.carthageTrip")
    page.screenshot(path=c["ART"] / "core-balcony.png")
    assert observe(page,"s.sector5.coreLayers[0]>0")
    hit=observe(page,"s.sector5.coreLayers[0]")
    wait(page,f"s.sector5.coreLayers[0]<{hit}",20000)
    print("Core arrival",snapshot(page),flush=True)
    wait(page,"s.monsters.some(m=>m.alive && m.y<-5 && m.cast?.seat===w.seat && "+str(opening)+".includes(m.id))",25000)
    print("Opening hunter followed to Core and cast; Core Attackers dealt shield damage",snapshot(page),flush=True)


def clear_core(page):
    """Kill every wave using own projectiles; read state only for aim/navigation."""
    assert drive(page,-10,-8,tolerance=1.1),snapshot(page)
    wait(page,"towerInteraction(s,w)==='transfer'")
    page.keyboard.press("f")
    wait(page,"w.y<-30 && !w.carthageTrip")
    page.mouse.click(475,315)
    page.wait_for_function("() => document.pointerLockElement===LYOKO.state.cv")
    deadline=time.monotonic()+260
    waves=set()
    last=None
    while time.monotonic()<deadline:
        wave, layers, over, x,y,z, fighter, enemies=observe(page,"""[s.sector5.wave,s.sector5.coreLayers,s.matchOver,w.x,w.y,w.z,[w.charId,w.hp,w.abilityT,w.cooldown],
          s.monsters.filter(m=>m.alive).map(m=>{
            const y=monsterFeetY(m)+LY_MON_DEFS[m.type].h*.58;
            return [m.id,m.hp,m.x,m.y,m.z,m.type,m.s5Role,y,
              monsterLineBlocked(s,{x:w.x,y:w.y+1.22,z:w.z},{x:m.x,y,z:m.z},true)];
          })]""")
        if wave not in waves:
            waves.add(wave)
            print("Live Core wave",wave,"layers",layers,"monsters",enemies,flush=True)
            page.screenshot(path=c["ART"] / f"core-live-wave-{wave}.png")
        if over: break
        if not observe(page,"w.alive && !w.gone"):
            # If eliminated, do not seed shield damage or bypass the game.
            page.wait_for_timeout(350)
            continue
        if observe(page,"w.virtT || w.protectT || w.carthageTrip"):
            page.wait_for_timeout(150)
            continue
        if y>-5:
            if drive(page,-10,-8,tolerance=1.1,limit=9):
                if observe(page,"towerInteraction(s,w)==='transfer'"):
                    page.keyboard.press("f")
            continue
        if not enemies: continue
        char,hp,active,cooldown=fighter
        if char==0 and hp<85 and not active and not cooldown:
            page.keyboard.press("e")
        enemy=min(enemies,key=lambda e: (e[3]>-5, e[8], e[5]!=8, e[6]=="PLAYER_HUNTER", math.dist((x,y,z),e[2:5])))
        if enemy[3]>-5:
            # Let Arena hunters follow a Core defender and remain within the
            # reachable transfer landing instead of jumping between decks.
            page.wait_for_timeout(250)
            continue
        d=math.hypot(enemy[2]-x,enemy[4]-z)
        if (d>15 or enemy[8]) and z>11 and abs(enemy[2])<5:
            drive(page,max(-1.65,min(1.65,enemy[2])),max(13,min(27,enemy[4]+5)),tolerance=.9,limit=1.5)
        aim(page,[enemy[2],enemy[7]-.9,enemy[4]])
        page.mouse.click(475,315)
        page.wait_for_timeout(165)
        stamp=round(time.monotonic()/8)
        if stamp!=last:
            last=stamp
            print("Live Core progress",wave,layers,"player",[round(x,1),round(y,1),round(z,1)],"enemy",enemy,flush=True)
    wait(page,"s.ending?.done && s.matchOver",30000)
    ending=observe(page,"[s.sector5.status,s.sector5.coreLayers,s.sector5.wave]")
    print("Unstaged Core Defense result",ending,flush=True)
    expected=os.getenv("LYOKO_CORE_EXPECT","VICTORY")
    page.screenshot(path=c["ART"] / f"core-live-{ending[0].lower()}.png")
    assert ending[0]==expected, (ending,waves)
    if expected=="VICTORY":
        assert waves=={1,2,3} and page.locator("#lyResultTitle").inner_text()=="Victory"
    else:
        assert ending[1]==[0,0,0] and page.locator("#lyResultTitle").inner_text()=="Game Over"


if __name__=="__main__":
    c["ART"].mkdir(parents=True,exist_ok=True)
    m=runpy.run_path("tests/games/test_lyoko.py")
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
            if action=="KEY_RUN":
                seed=0 if os.getenv("LYOKO_KEY_QUIET")=="1" else 10
                with fixed_match_seed(seed):
                    start(page,url,1,4,action)
                assert observe(page,f"s.seed==={seed} && s.mission.encounter==={str(seed!=0).lower()}")
            else:
                start(page,url,int(os.getenv("LYOKO_CORE_CHAR","1")),4,action)
            (key_run if action=="KEY_RUN" else clear_core if os.getenv("LYOKO_CORE_LIVE")=="1" else core_defense)(page)
            assert not errors,errors
    finally:
        srv.shutdown()
        nodes[0].stop()
        shutil.rmtree(temp,ignore_errors=True)
