"""Disposable normal-controls parking regression. No game state writes or hardware."""
import math
import os
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch, fixed_match_seed

flow = runpy.run_path("tests/browser/lyoko/lyoko-controls-browser.py")
observe, wait, drive, start_ui = (flow[k] for k in ("observe", "wait", "drive", "start_ui"))
keyhold = flow["keyhold"]
suite = runpy.run_path("tests/games/test_lyoko.py")
_, nodes, temp = suite["make_stations"](1, seed=31)
port = suite["free_port"]()
server = suite["serve"](nodes[0], "127.0.0.1", port)
try:
    with sync_playwright() as p:
        browser = launch(p)
        page = browser.new_page(viewport={"width":960,"height":600})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        with fixed_match_seed(8):
            start_ui(page, f"http://127.0.0.1:{port}", 0, 0)
        home = observe(page,"s.pickups.find(p=>p.kind===0).home")
        assert drive(page,home["x"],home["z"],mounted_ok=True)
        wait(page,"w.vehicleT && w.vehicleHp===150")
        candidates = observe(page, """(()=>{
          const found=[];
          for(let r=5;r<=11;r++) for(let i=0;i<16;i++) {
            const x=w.x+r*Math.sin(i*Math.PI/8),z=w.z+r*Math.cos(i*Math.PI/8);
            const y=groundHeightAt(s,x,w.y+4,z,0);
            if(y==null||Math.abs(y-w.y)>.5) continue;
            if([[3,0],[-3,0],[0,3],[0,-3],[2,2],[-2,-2]].every(([dx,dz])=>{
              const gy=groundHeightAt(s,x+dx,w.y+4,z+dz,0);
              return gy!=null && Math.abs(gy-y)<.45;
            })) found.push([x,z]);
          }
          return found;
        })()""")
        assert candidates, "No flat approach fixtures in this layout"
        assert drive(page,*candidates[0],tolerance=1.15)
        page.keyboard.down("Shift")
        try:
            wait(page,"w.grounded")
        finally:
            page.keyboard.up("Shift")
        far = observe(page,"[w.x,w.y,w.z]")
        assert math.hypot(far[0]-home["x"],far[2]-home["z"])>3, far
        hp = observe(page,"w.vehicleHp")
        page.keyboard.press("g")
        wait(page,"!w.vehicleT && s.pickups.find(p=>p.kind===0).mesh.visible")
        parked = observe(page,"(()=>{const p=s.pickups.find(p=>p.kind===0);return [p.x,p.y,p.z,p.hp,p.mesh.position.x,p.mesh.position.y,p.mesh.position.z];})()")
        assert math.hypot(parked[0]-far[0],parked[2]-far[2])<.9, (far,parked)
        assert parked[3]==hp and parked[:3]==parked[4:], parked
        page.wait_for_timeout(1000)
        assert observe(page,"!w.vehicleT")
        if os.environ.get("LYOKO_PARK_PREVIEW"):
            page.screenshot(path=os.environ["LYOKO_PARK_PREVIEW"])
        # Choose a short clear walking ray from the actual parking spot rather
        # than holding a blind camera-relative key long enough to leave the island.
        path = observe(page,"""(()=>{
          const p=s.pickups.find(p=>p.kind===0), paths=[];
          for(let i=0;i<16;i++) {
            const dx=Math.cos(i*Math.PI/8),dz=Math.sin(i*Math.PI/8);
            if(![.55,1.1,1.65,2.2,2.9].every(r=>{
              const x=p.x+dx*r,z=p.z+dz*r,y=groundHeightAt(s,x,p.y+1,z,0);
              return y!=null && Math.abs(y-p.y)<.38 && navStandClear(s,x,y,z,.46,1.82,{withTowers:true});
            })) continue;
            const x=p.x+dx*2.9,z=p.z+dz*2.9;
            const danger=Math.min(99,...s.monsters.filter(m=>m.alive).map(m=>Math.hypot(x-m.x,z-m.z)));
            paths.push({x,z,danger});
          }
          return paths.sort((a,b)=>b.danger-a.danger)[0];
        })()""")
        assert path, ("no legal walk-back route near parked point", parked)
        assert drive(page,path["x"],path["z"],tolerance=.8,limit=7), ("walk off", path,flow["snapshot"](page))
        wait(page,"!s.pickups.find(p=>p.kind===0).waitForOwnerExit")
        assert drive(page,parked[0],parked[2],tolerance=.9,mounted_ok=True), ("return", parked,flow["snapshot"](page))
        print("return", parked, observe(page,"[w.x,w.y,w.z,w.vehicleT,w.vehicleHp,w.hp]"),flush=True)
        wait(page,f"w.vehicleT && w.vehicleHp==={hp} && !s.pickups.find(p=>p.kind===0).mesh.visible",5000)
        assert not errors, errors
        print("PASS: G left the real Overboard mesh in place; walking away and back remounted the same hull.")
        browser.close()
finally:
    server.shutdown()
    server.server_close()
    for node in nodes:
        node.stop()
    shutil.rmtree(temp,ignore_errors=True)
