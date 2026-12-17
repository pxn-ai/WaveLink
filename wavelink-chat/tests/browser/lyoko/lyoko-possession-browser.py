"""Render the shipped Scyphozoa and avatars through capture and possession on a disposable station."""
import os
from pathlib import Path
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch

ART=Path(os.getenv("LYOKO_POSSESSION_PREVIEWS","build/lyoko-possession"))


def check(page,url):
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.on("console",lambda message:errors.append(message.text) if message.type=="error" else None)
    page.goto(url)
    page.wait_for_function("typeof LYOKO!=='undefined' && typeof animateScyphozoa==='function'")
    await_art="""async () => {
      const T=THREE, scene=new T.Scene(), exterior=new T.Group();
      scene.background=new T.Color(0x202838);scene.add(exterior);
      scene.add(new T.HemisphereLight(0xeaf3ff,0x677895,2));
      const light=new T.DirectionalLight(0xfff5e7,2.5);light.position.set(-2,5,4);scene.add(light);
      const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
      renderer.setSize(720,420);document.body.replaceChildren(renderer.domElement);
      const f=1.15, faces=new T.OrthographicCamera(-f,f,f*420/720,-f*420/720,.01,20);
      faces.position.set(0,1.46,3);faces.lookAt(0,1.46,0);
      const full=new T.PerspectiveCamera(43,720/420,.05,40);
      full.position.set(3.4,2.7,7.4);full.lookAt(0,2.2,-.6);
      const st=LYOKO.state={scene,exterior,webgl:true,isHost:true,disposables:[],warriors:[],
        elapsed:1,mission:newLyokoMission(),grad:makeToonGradient()};
      for(let charId=0;charId<5;charId++){
        const model=await LYOKO.loadModel(LY_CHARS[charId].slug,{targetHeight:1.80});
        if(model.source!=="glb") throw Error("Missing deployed avatar");
        exterior.add(model.root);model.root.position.x=(charId-2)*.45;
        model.root.updateMatrixWorld(true);
        st.warriors.push({model,charId,seat:charId,alive:true,x:(charId-2)*.45,y:0,z:0,grounded:true,facing:0,yaw:Math.PI});
      }
      await loadScyphozoa(st);
      if(!st.scyArt) throw Error("Missing deployed Scyphozoa");
      const captive=st.warriors[1], P=LY_PHASE;
      function draw(cam){
        renderer.render(scene,cam);
        const err=renderer.getContext().getError();if(err) throw Error("WebGL "+err);
      }
      window.inspectPossession={
        portraits(corrupt){
          for(const w of st.warriors) {w.corrupt=corrupt;w.model.root.visible=true;}
          st.scyArt.root.visible=false;
          for(let i=0;i<75;i++) updateAvatarTransitions(st,1/60);
          draw(faces);
        },
        pose(kind){
          const frames={reach:[P.reaching,.50,0],contact:[P.grabbing,.28,.37],
            hold:[P.grabbing,1.55,.85],release:[P.possessed,.21,.34]};
          const [phase,age,height]=frames[kind];
          for(const w of st.warriors) {w.model.root.visible=w===captive;w.corrupt=w===captive && phase===P.possessed;}
          captive.x=0;captive.y=height;
          captive.model.root.position.set(0,height,0);
          Object.assign(st.mission,{target:captive.charId,phase,age,
            sx:0,sy:LY_COOP.lift+SCY.holdHeight,sz:-SCY.holdBack,heading:0});
          // Sample the same animation states deterministically without changing game timing.
          for(let i=0;i<40;i++){
            while(captive.model.poseCount>0) {
              const {bone,rotation}=captive.model.poseSamples[--captive.model.poseCount];bone.quaternion.copy(rotation);
            }
            st.elapsed+=1/60;
            applyCapturePose(st,captive,1/60);
            animateScyphozoa(st,1/60);
            updateAvatarTransitions(st,1/60);
          }
          if(kind==="contact" && !st.scyArt.flare?.every(o=>o.visible)) throw Error("Missing contact flare");
          if(kind==="hold" && !st.scyArt.pulses.some(p=>p.sprite.visible)) throw Error("Missing transfer pulse");
          if(kind==="release" && st.scyArt.pulses.some(p=>p.sprite.visible)) throw Error("Stale transfer on release");
          draw(full);
        }
      };
    }"""
    page.evaluate(await_art)
    canvas=page.locator("canvas")
    for enabled in (False,True):
        page.evaluate("v=>inspectPossession.portraits(v)",enabled)
        canvas.screenshot(path=ART/("portraits-possessed.png" if enabled else "portraits-loyal.png"))
    for name in ("reach","contact","hold","release"):
        page.evaluate("v=>inspectPossession.pose(v)",name)
        canvas.screenshot(path=ART/(name+".png"))
    assert not errors,errors
    print("Verified live GLB possession portraits and four Scyphozoa poses",flush=True)


if __name__=="__main__":
    ART.mkdir(parents=True,exist_ok=True)
    m=runpy.run_path("tests/games/test_lyoko.py")
    _,nodes,temp=m["make_stations"](1,seed=31)
    port=m["free_port"]()
    srv=m["serve"](nodes[0],"127.0.0.1",port)
    try:
        with sync_playwright() as p, launch(p) as browser:
            page=browser.new_page(viewport={"width":720,"height":420})
            check(page,f"http://127.0.0.1:{port}")
    finally:
        srv.shutdown()
        nodes[0].stop()
        shutil.rmtree(temp,ignore_errors=True)
