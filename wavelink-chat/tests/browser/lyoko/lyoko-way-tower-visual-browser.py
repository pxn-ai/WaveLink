"""Freeze and inspect shipped Way Tower FX in six real WebGL frames."""
from pathlib import Path
import runpy
import shutil
from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch, fixed_match_seed

suite=runpy.run_path("tests/games/test_lyoko.py")
controls=runpy.run_path("tests/browser/lyoko/lyoko-controls-browser.py")
out=Path("build/lyoko-way-tower-choreography")
out.mkdir(parents=True,exist_ok=True)
_,nodes,tmp=suite["make_stations"](1,seed=31)
port=suite["free_port"]()
server=suite["serve"](nodes[0],"127.0.0.1",port)
try:
    with sync_playwright() as p, launch(p) as browser:
        page=browser.new_page(viewport={"width":1024,"height":620})
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.on("console",lambda m:errors.append(m.text) if m.type=="error" else None)
        with fixed_match_seed(8):
            controls["start_ui"](page,f"http://127.0.0.1:{port}",0,0)
        page.evaluate("""()=>{
          const s=LYOKO.state, route=s.wayTravel, w=s.warriors[s.meSeat];
          cancelAnimationFrame(s.animId);
          s.freeRoam=true;s.deactivated=true;
          Object.assign(w,{x:0,y:LY_INTERIOR_Y,z:1.9,inTower:true,towerIndex:1,vehicleT:1,
            vehicleKind:0,vehicleHp:97,flags:FLAG_ALIVE|FLAG_INTERIOR|FLAG_CLEAN_TOWER|FLAG_VEHICLE});
          stepVisuals(s,.016);
          updateCamera(s,.016,true);
          window.wtStage=(stage,age)=>{
            if(route.state!==stage) route.enter(stage,2,age);
            route.start=s.elapsed-age;
            route.pose();
            stepVisuals(s,.016);
            updateCamera(s,.016);
            route.display();
            s.renderer.render(s.scene,s.cam);
            const q=w.model.root.position.clone().project(s.cam);
            return {
              aperture:s.lowerTravelDisk.visible,
              feet:w.y,
              grounded:w.grounded,
              pitch:w.wayDivePitch,
              verticalAxis:Math.abs(route.art.curve.getTangentAt(.5).y),
              shader:route.art.streamExit.material.uniforms.uGlow.value,
              stream:route.art.streamRoot.visible,
              visible:[q.x,q.y,q.z].every(v=>Number.isFinite(v)&&Math.abs(v)<=1),
              frameError:s.renderer.getContext().getError(),
              hull:w.vehicleHp,
              fov:s.cam.fov
            };
          };
        }""")
        stages=[
            ("WAY_TOWER_DROP",.32,"Rim"),
            ("WAY_TOWER_DROP",.92,"Dive"),
            ("WAY_TOWER_STREAM",1.04,"Stream"),
            ("WAY_TOWER_STREAM",2.3,"Stream_Late"),
            ("WAY_TOWER_ARRIVE",.93,"Emergence"),
            ("IDLE",0,"Restored"),
        ]
        gain=[]
        feet={}
        for stage,age,name in stages:
            frame=page.evaluate("([stage,age])=>wtStage(stage,age)",[stage,age])
            assert not frame["frameError"] and frame["hull"]==97, (name,frame)
            feet[name]=frame["feet"]
            if name=="Rim":
                assert not frame["aperture"] and frame["grounded"] and frame["visible"], frame
            if name in ("Dive","Emergence"):
                assert frame["aperture"] and frame["visible"], (name,frame)
            if stage=="WAY_TOWER_STREAM":
                assert frame["stream"] and frame["visible"] and 59 <= frame["fov"] <= 75, (name,frame)
                assert frame["verticalAxis"]>.999 and abs(frame["pitch"])<.12, (name,frame)
                gain.append(frame["shader"])
            if name=="Restored":
                assert not frame["aperture"] and not frame["stream"], frame
            page.screenshot(path=out/f"WayTower_{name}.png")
            print(name,frame,flush=True)
        assert gain[0]<gain[1], gain
        assert feet["Dive"]<feet["Rim"] and feet["Stream_Late"]<feet["Stream"], feet
        assert abs(feet["Emergence"]-feet["Restored"])<.65, feet
        assert not errors,errors
finally:
    server.shutdown()
    for node in nodes:
        node.stop()
    shutil.rmtree(tmp,ignore_errors=True)
