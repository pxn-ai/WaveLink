"""Local-only Carthage verification with a simulated station and no physical radio."""
import base64
import os
from pathlib import Path
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch


def check_mission(page, scenario, out):
    page.click(".poster.p-lyoko .go")
    page.click(".lobby.lyoko .primary")
    page.wait_for_function("() => LYOKO.state?.worldReady && LYOKO.state.travel?.gate===1", timeout=90000)
    actual = page.evaluate("() => LYOKO.state.sector5?.scenario")
    assert actual == scenario, actual
    page.screenshot(path=str(out / f"{scenario}_start.png"))
    if scenario == "CORE_DEFENSE":
        page.evaluate("""() => {
          const s=LYOKO.state,w=s.warriors[s.meSeat];
          devirtualizeWarrior(s,w,254);
        }""")
        page.wait_for_function("""() => {
          const s=LYOKO.state;
          return !s.warriors[s.meSeat].alive && !s.matchOver && s.sector5.status==="ACTIVE" &&
            document.querySelector("#lySub").textContent.includes("still under attack");
        }""", timeout=15000)
        # Speed up the screenshot fixture by softening only the exposed layer.
        # Leave its final 1 LP for a live Core Attacker's actual projectile to hit.
        for layer in range(3):
            page.evaluate("""i => {
              const o=LYOKO.state.sector5;
              if(o.coreLayers.slice(0,i).some(hp=>hp>0)) throw Error("Previous layer still alive");
              if(o.coreLayers.slice(i+1).some((hp,j)=>hp!==S5_LAYERS[i+1+j])) throw Error("Damage skipped a layer");
              if(o.coreLayers[i]>1) o.hitCore(o.coreLayers[i]-1);
            }""", layer)
            page.wait_for_function("""i => {
              const s=LYOKO.state,o=s.sector5;
              return o.coreLayers[i]===0 && !o.meshes[i].visible &&
                (i===2 ? o.status==="DEFEAT" && o.coreLayers.every(hp=>hp===0) :
                  !s.matchOver && o.status==="ACTIVE" && o.meshes[i+1].visible &&
                  !!document.querySelector("#lySector5 .s5-layers [role='progressbar'][aria-valuenow='0']"));
            }""", arg=layer, timeout=30000)
        page.evaluate("""() => {
          window._origNow=GC.now;
          window._frameAt=0;
          GC.now=()=>LYOKO.state.room.t0+(LYOKO.state.ending?.result?.at??0)+window._frameAt;
        }""")
        page.wait_for_function("() => LYOKO.state.ending?.active && LYOKO.state.ending?.result", timeout=15000)
        for t in (1.2, 3.2, 7.0):
            page.evaluate("t => window._frameAt=t", t)
            page.wait_for_function("t => LYOKO.state.ending.age>=t-.01", arg=t, timeout=15000)
            assert page.evaluate("LYOKO.state.renderer.getContext().getError()===0")
            if t == 3.2:
                assert page.evaluate("LYOKO.state.carthage.dissolveFront.value>0 && LYOKO.state.carthage.mood.value.x<0.5")
                assert page.evaluate("""() => {const fx=LYOKO.state.ending.fx;
                  return !fx.failureHeart.visible && !!fx.coreArcs && fx.wave.material.uniforms.tint.value.getHex()===0xffd594;
                }""")
                page.screenshot(path=str(out / "Sector5_Core_Loss.png"), timeout=60000)
        page.wait_for_function("() => LYOKO.state.ending?.done && !LYOKO.state.dom.modal.hidden", timeout=15000)
        assert page.inner_text("#lyResultTitle") == "Game Over"
        page.click("[data-ending=REMATCH]")
        page.evaluate("() => { if(window._origNow) GC.now=window._origNow; }")
        page.wait_for_function("""() => LYOKO.state?.worldReady && LYOKO.state.round===2
          && LYOKO.state.travel?.gate===1 && !LYOKO.state.matchOver
          && LYOKO.state.carthage?.mood?.value?.x===1 && LYOKO.state.carthage?.dissolveFront?.value===-1
          && LYOKO.state.sector5?.coreLayers?.[2]===500 && LYOKO.state.renderer.getContext().getError()===0""", timeout=60000)
        frames = page.evaluate("""() => {
          const s=LYOKO.state, o=s.sector5, c=s.carthage;
          if(s.travel.started) throw Error("Expected match-start active AI before Core entry");
          if(s.monsters.length!==4) throw Error("Expected 4 dual-role Wave 1 monsters at match start, got "+s.monsters.length);
          Object.assign(s.warriors[0],{x:0,y:-32,z:19});s.travel.tick();
          if(!s.travel.started || s.monsters.length!==4) throw Error("Core transfer failed to start mission");
          if(Object.values(c.traps).some(t=>t.d!==0 || !Number.isFinite(t.box.minY)))
            throw Error("Invalid parked traps");
          if(!o.meshes.every(Boolean) || !c.unlocked.value ||
             !s.monsters.some(m=>m.type===6 && m.s5Role==="CORE_ATTACKER") ||
             !s.monsters.some(m=>m.s5Role==="PLAYER_HUNTER"))
            throw Error("Unbound Core or incorrect dual-role wave");
          const prev=s.cam.clone();
          carthageShot(s.cam,c.meta.cameras.Cam_Core_Chamber);
          const render=()=>{drawCarthage(s);return s.renderer.domElement.toDataURL();};
          const normal=render();
          o.hitCore(25);
          const red=render();
          if(red===normal) throw Error("Missing Core flash");
          updateCarthage(s,s.elapsed+.2);
          o.hitCore(o.coreLayers[0]);
          if(o.meshes[0].visible || !o.meshes[1].visible) throw Error("Shield visibility");
          s.cam.copy(prev);
          for(let wave=1;wave<=2;wave++){
            for (const m of s.monsters) damageMonster(s,m,255,false,0);
            o.step(.01);
          }
          return [normal,red];
        }""")
        for name, frame in zip(("Core", "Flash"), frames):
            (out / f"Sector5_{name}.png").write_bytes(base64.b64decode(frame.split(",")[1]))
        page.wait_for_function("() => LYOKO.state.monsters.some(m=>m.type===8 && m.mesh)", timeout=30000)
        page.evaluate("""() => {
          const s=LYOKO.state,w=s.warriors[0];
          Object.assign(w,{x:0,y:-32,z:19,yaw:0,pitch:.06});
        }""")
        page.wait_for_function("() => document.querySelector('#lyTopPill').textContent.includes('3/3')")
        page.wait_for_function("""() => {
          const layers=document.querySelectorAll("#lySector5 .s5-layers i");
          return layers.length===3 && layers[0].offsetWidth===0 && layers[1].offsetWidth>0;
        }""")
        # Allow the previous wave's destruction effects to clear the balcony.
        page.wait_for_function("time => LYOKO.state.elapsed > time + 1.3",
                               arg=page.evaluate("LYOKO.state.elapsed"), timeout=120000)
        assert "Possessed William" in page.locator("#lySub").inner_text()
        page.screenshot(path=str(out / "Sector5_Boss.png"))
        page.evaluate("""() => {
          const s=LYOKO.state;
          window._origNow=GC.now;
          GC.now=()=>s.room.t0+(s.ending.result?.at||0)+6;
          for(const m of s.monsters) damageMonster(s,m,255,false,0);
          s.sector5.step(.01);
        }""")
        page.wait_for_function("() => LYOKO.state.ending?.done && !LYOKO.state.dom.modal.hidden", timeout=30000)
        assert page.inner_text("#lyResultTitle") == "Victory"
        assert page.locator("[data-ending=FREE_ROAM]").is_visible()
        assert page.locator("[data-ending=REMATCH]").is_visible()
        page.click("[data-ending=FREE_ROAM]")
        page.wait_for_function("() => LYOKO.state.freeRoam && !LYOKO.state.matchOver && LYOKO.state.travel.canAscend && LYOKO.state.dom.modal.hidden", timeout=30000)
        page.evaluate("() => { if(window._origNow) GC.now=window._origNow; }")
    else:
        # gate===1 can be reached before the first objective simulation tick.
        # Wait for the actual spawned roster instead of depending on screenshot latency.
        page.wait_for_function("""() => {
          const s=LYOKO.state;
          const w=s.warriors[s.meSeat];
          return w?.alive && !w.virtT && !w.protectT && s.monsters.some(m=>m.alive && m.s5Role==="PLAYER_HUNTER");
        }""", timeout=30_000)
        page.evaluate("""() => {
          const s=LYOKO.state,w=s.warriors[0],o=s.sector5;
          if(s.towers.length!==1 || s.towers[0].towerType!=="TOWER") throw Error("Expected single Tower in Sector 5");
          const ciProbe={...w,...s.carthage.celestialInterface,inTower:false};
          if(entranceTower(s,ciProbe)>=0 || towerInteraction(s,ciProbe)==="enter")
            throw Error("Celestial Interface misclassified as Tower");
          s.travel.tick();
          if(!s.monsters.some(m=>m.alive && m.s5Role==="PLAYER_HUNTER") || o.timerRunning ||
             Object.values(s.carthage.traps).some(t=>t.d!==t.offsets[0]))
            throw Error("KEY_RUN hunters should start with the timer and traps parked");
          Object.assign(w,{x:26,y:26,z:-46});
        }""")
        page.wait_for_function("""() => {
          const o=LYOKO.state.sector5;
          return o.timerRunning && o.timerSeconds<150;
        }""", timeout=15_000)
        page.evaluate("""() => {
          const s=LYOKO.state,w=s.warriors[0],o=s.sector5;
          LYOKO.keys.add("f");handleTowerInteraction(s,w);
          LYOKO.keys.delete("f");handleTowerInteraction(s,w);
          if(!o.downloading || o.timerRunning) throw Error("Key failed");
          const a=entityByChar(s,1);
          Object.assign(w,{x:-1,y:81.982,z:-74,yaw:0,pitch:.21});
          Object.assign(a,{x:1,y:81.982,z:-74,aiFlight:null,virtT:0});
          LYOKO.keys.add("f");handleTowerInteraction(s,w);
          o.step(.05);
          LYOKO.keys.delete("f");handleTowerInteraction(s,w);
          if(!(o.downloadProgress>0) || o.holds.get(w.seat)) throw Error("Interface hold failed");
          Object.assign(w,{z:-68.8});
          o.downloadProgress=43;
          beginStalk(s,a);confirmRestraint(s,a);
          Object.assign(s.mission,{sx:a.x,sy:a.y+LY_COOP.lift+SCY.holdHeight,sz:a.z+SCY.holdBack,age:3});
          holdCaptive(s,a,.016);
          o.aelitaDrain=32;
        }""")
        page.wait_for_function("""() => {
          const tracks=[...document.querySelectorAll('#lySector5 .s5-track')];
          return LYOKO.state.scyArt?.fade>.8 && tracks.length===2 &&
            tracks.every(t=>Math.abs(t.firstElementChild.offsetWidth/t.offsetWidth*100-Number(t.ariaValueNow))<4);
        }""", timeout=30000)
        page.screenshot(path=str(out / "Sector5_Drain.png"))
        page.evaluate("""() => {
          const s=LYOKO.state;
          window._origNow=GC.now;
          GC.now=()=>s.room.t0+(s.ending.result?.at||0)+6.5;
          s.sector5.aelitaDrain=99.99;
          s.sector5.step(.04);
        }""")
        page.wait_for_function("() => LYOKO.state.ending?.done && !LYOKO.state.dom.modal.hidden", timeout=30000)
        assert page.inner_text("#lyResultTitle") == "Game Over"
        assert page.locator("[data-ending=REMATCH]").is_visible()
        assert page.locator("[data-ending=LOBBY]").is_visible()
        page.screenshot(path=str(out / "Sector5_Drain_Loss.png"))
        page.click("[data-ending=REMATCH]")
        page.wait_for_function("() => LYOKO.state?.worldReady && LYOKO.state.round===2 && !LYOKO.state.matchOver && LYOKO.state.carthage?.mood?.value?.x===1", timeout=45000)
        page.evaluate("() => { if(window._origNow) GC.now=window._origNow; }")
        page.wait_for_function("() => LYOKO.state.travel?.gate===1", timeout=60000)
        assert page.evaluate("""() => {
          window._origNow=GC.now;
          window._frameAt=0;
          GC.now=()=>LYOKO.state.room.t0+(LYOKO.state.ending?.result?.at??0)+window._frameAt;
          return window.playSector5Ending("MAZE_LOSS");
        }""")
        page.wait_for_function("() => LYOKO.state.ending?.active && LYOKO.state.ending?.result", timeout=15000)
        page.evaluate("() => window._frameAt=2.8")
        page.wait_for_function("() => LYOKO.state.ending.age>=2.79 && LYOKO.state.renderer.getContext().getError()===0", timeout=15000)
        page.screenshot(path=str(out / "Sector5_Maze_Loss.png"))
        page.evaluate("() => window._frameAt=6.2")
        page.wait_for_function("() => LYOKO.state.ending?.done && !LYOKO.state.dom.modal.hidden", timeout=15000)
        assert page.inner_text("#lyResultTitle") == "Game Over"
        page.click("[data-ending=REMATCH]")
        page.evaluate("() => { if(window._origNow) GC.now=window._origNow; }")
        page.wait_for_function("() => LYOKO.state?.worldReady && LYOKO.state.round===3 && !LYOKO.state.matchOver && LYOKO.state.carthage?.mood?.value?.x===1 && LYOKO.state.travel?.gate===1 && !LYOKO.state.travel.locked", timeout=90000)
        assert page.evaluate("""() => {
          window._origNow=GC.now;
          window._frameAt=0;
          GC.now=()=>LYOKO.state.room.t0+(LYOKO.state.ending?.result?.at??0)+window._frameAt;
          return window.playSector5Ending("KEY_WIN");
        }""")
        page.wait_for_function("() => LYOKO.state.ending?.active && LYOKO.state.ending?.result", timeout=15000)
        page.evaluate("() => window._frameAt=5.5")
        page.wait_for_function("() => LYOKO.state.ending?.done && !LYOKO.state.dom.modal.hidden", timeout=15000)
        assert page.inner_text("#lyResultTitle") == "Victory"
        page.screenshot(path=str(out / "Sector5_Key_Win.png"))
        page.click("[data-ending=FREE_ROAM]")
        page.wait_for_function("() => LYOKO.state.freeRoam && !LYOKO.state.matchOver && LYOKO.state.dom.modal.hidden", timeout=30000)
        page.evaluate("() => { if(window._origNow) GC.now=window._origNow; }")
    page.screenshot(path=str(out / f"{scenario}_result.png"))
    print("Verified", scenario, flush=True)


def check_travel(page, out):
    page.click(".poster.p-lyoko .go")
    page.click(".lobby.lyoko .primary")
    page.wait_for_function("() => LYOKO.state?.worldReady", timeout=75000)
    page.evaluate("""() => {
      const s=LYOKO.state, tr=s.travel, w=s.warriors[0];
      cancelAnimationFrame(s.animId);
      if(!tr || tr.state!=="TRANSPORTER_IN") throw Error("Missing arrival");
      window.trial={s,tr,w,art:tr.art,car:s.carthage,frame:async age=>{
        tr.start=s.elapsed-age;
        await tr.tick();
        updateCarthageIfNeeded();
        stepVisuals(s,.016);
        updateCamera(s,.016);
        updateHud(s);
        tr.display();
        if(s.carthage) drawCarthage(s);else s.renderer.render(s.scene,s.cam);
        if(s.renderer.getContext().getError()) throw Error('WebGL error');
      }};
      function updateCarthageIfNeeded(){if(s.carthage) updateCarthage(s,s.elapsed);}
    }""")
    def capture(name, age):
        page.evaluate("age=>trial.frame(age)", age)
        page.screenshot(path=str(out / ("Travel_" + name + ".png")))
        print("Verified", name, flush=True)
    capture("Transporter", 1.83)
    capture("Touchdown", 3.71)
    capture("Gate", 5.46)
    page.evaluate("""async () => {
      const {s,tr,w,frame,car}=trial;
      if(!(tr.gate>0 && tr.gate<1)) throw Error("Gate timing");
      await frame(1.3);
      Object.assign(w,{x:0,y:7,z:-23});
      tr.tick();
      if(!s.sector5.timerRunning) throw Error("No objective");
      Object.assign(w,{x:0,y:38,z:-48});
      if(tr.action(w)!=="liftLocked") throw Error("Early ascent");
      Object.assign(w,{x:26,y:26,z:-46});s.sector5.activateKey(w);
      Object.assign(w,{x:0,y:38,z:-48});tr.request(1);
      if(tr.state!=="ELEVATOR_ASCENT") throw Error("No lift");
    }""")
    capture("Ascent", 2.14)
    page.evaluate("""() => {
      const {s,tr,w,car}=trial;
      if(w.y!==car.lift.maxY || w.y<55 || !missionEntities(s).every(a=>a.y===w.y)) throw Error("Split party");
    }""")
    capture("Hatch", 3.41)
    await_terrace = """async () => {
      const {s,tr,w,frame}=trial;
      await frame(4.45);await frame(4.7);
      if(tr.state!=="TERRACE" || w.y!==81.982) throw Error("Hatch");
      Object.assign(w,{x:0,y:81.982,z:-70});
      if(tr.action(w)==="extract" || window.playSector5Stage("TUNNEL",0)) throw Error("Pre-win exit");
      // Flight/camera capture only. The controls test uses the real victory choice.
      Object.assign(s,{freeRoam:true,deactivated:true});
      LYOKO.keys.add("f");handleTowerInteraction(s,w);LYOKO.keys.delete("f");
      if(tr.panel.hidden) throw Error("No destination picker");
    }"""
    page.evaluate(await_terrace)
    page.screenshot(path=str(out / "Travel_Destinations.png"))
    page.click("[data-way='0']")
    def party_is_framed():
        return page.evaluate("""() => {
          const {s}=trial;
          return missionEntities(s).filter(w=>w.alive && !w.gone && w.model).every(w=>{
            const q=w.model.root.position.clone().add(new THREE.Vector3(0,.85,0)).project(s.cam);
            return Math.abs(q.x)<.96 && Math.abs(q.y)<.90 && q.z>-1 && q.z<1;
          });
        }""")
    capture("01_Board", .72)
    assert party_is_framed(), "Boarding dropped a rider from the frame"
    assert page.evaluate("""() => {
      const {w,tr}=trial;
      return !w.vehicleT && !!w.escapeMountOffset && w.model.hover.visible
        && tr.opening===0 && w.y>81 && s5EscapeBeat(tr.age)==="BOARD";
    }""")
    capture("02_Mounted", 1.58)
    assert party_is_framed(), "Mounted pose dropped a rider from the frame"
    assert page.evaluate("""() => {
      const {s,w,tr}=trial, a=missionEntities(s).find(a=>a.charId===1);
      return w.vehicleT && !w.escapeMountOffset && w.y>81 && tr.opening===0
        && (!a || (a.escapePassenger?.driver===w && !a.abilityT && s.ride===null));
    }""")
    capture("03_Clear", 2.12)
    assert page.evaluate("""() => {
      const {w,tr}=trial;
      return tr.opening>0 && tr.opening<1 && tr.art.mouthSweep.visible && w.y>81;
    }""")
    capture("04_Quiet", 2.80)
    assert page.evaluate("""() => {
      const {w,tr}=trial;
      return tr.opening===1 && !tr.art.mouthSweep.visible && w.y>81 && s5EscapeBeat(tr.age)==="HOLD";
    }""")
    capture("05_Dive", 4.65)
    assert party_is_framed(), "Exterior dive dropped a rider from the frame"
    assert page.evaluate("() => trial.w.x>70 && trial.w.y<80 && !trial.w.grounded")
    capture("06_Mouth", 5.16)
    assert page.evaluate("() => trial.w.x>109 && trial.w.y<7")
    page.evaluate("() => trial.frame(S5_ESCAPE_OPEN+.01)")
    capture("Flight", 2.41)
    capture("Tunnel", 2.46)
    page.evaluate("""async () => {
      const {s,tr,w,frame}=trial;
      if(tr.state!=="TUNNEL_EXIT" || Math.abs(s.cam.fov-76)>.1 || !(w.x>160)) throw Error("Invalid flight");
      await frame(3.5);
      if(s.sector!==0 || !s.terrain || s.carthage || tr.state!=="SURFACE_ARRIVAL") throw Error("World handoff");
    }""")
    capture("Sky_Gate", .04)
    assert page.evaluate("""() => {
      const {s,tr}=trial, gate=tr.art.skyExit.position;
      return missionEntities(s).filter(w=>w.alive && !w.gone).every(w=>
        Math.hypot(w.x-gate.x,w.y-gate.y,w.z-gate.z)<2.35);
    }""")
    capture("Sky_Exit", .27)
    assert page.evaluate("""() => {
      const {s,tr,w}=trial, pad=s.spawnPads[w.seat];
      return w.y>pad.y+12 && !w.grounded && w.vehicleT && tr.art.skyExit.visible;
    }""")
    capture("Forest", 1.14)
    capture("Landing", 1.72)
    assert page.evaluate("""() => {
      const {s,tr}=trial;
      return !tr.art.skyExit.visible && missionEntities(s).filter(a=>a.alive && !a.gone).every(a=>{
        const pad=s.spawnPads[a.seat]||a.travelFrom||s.spawnPads[0];
        return a.grounded && !a.vehicleT && !a.abilityT && Math.hypot(a.x-pad.x,a.y-pad.y,a.z-pad.z)<.001;
      });
    }""")
    page.evaluate("""async () => {
      const {s,tr,w,frame}=trial;
      await frame(2.3);
      // Use a real ledge beside a ring. The ring itself has a different F action.
      let edge=false;
      for(const [x,y,z] of s.transfers) {
        for(let i=0;i<24 && !edge;i++) {
          const u=x+2.6*Math.cos(i*Math.PI/12),v=z+2.6*Math.sin(i*Math.PI/12);
          const h=surfaceHeight(s.terrain,u,y+1,v);
          if(h==null || Math.abs(y-h)>2) continue;
          Object.assign(w,{x:u,y:h,z:v});
          edge=towerInteraction(s,w)==="scipio";
        }
        if(edge) break;
      }
      if(!edge) throw Error("No edge on Forest map");
      LYOKO.keys.add("f");handleTowerInteraction(s,w);LYOKO.keys.delete("f");
      if(tr.state!=="SCIPIO") throw Error("Pickup");
    }""")
    capture("Scipio", .86)
    page.evaluate("""async () => {
      const {s,tr,frame}=trial;
      await frame(1.5);
      if(s.sector!==4 || !s.carthage || s.terrain || tr.state!=="TRANSPORTER_IN") throw Error("Return to Sector 5");
      if(!window.playSector5Stage("ELEVATOR") || !window.playSector5Stage("TUNNEL",3)) throw Error("Debug controls");
    }""")
    capture("MountainTunnel", 1.54)
    for target, name in ((3, "Mountain"), (1, "Desert"), (2, "Ice")):
        page.evaluate("""async index=>{
          const {s,tr,frame}=trial;
          if(index!==3) {
            if(!window.playSector5Stage('TUNNEL',index)) throw Error('Cannot open tunnel');
          }
          await frame(S5_ESCAPE_OPEN+.01);await frame(3.4);
          if(s.sector!==index || !s.terrain || s.carthage || tr.state!=='SURFACE_ARRIVAL') throw Error('Surface '+index);
        }""", target)
        capture(name, .95)
        page.evaluate("""async index=>{
          const {s,tr,w,frame}=trial;
          await frame(1.85);await frame(2.27);
          if(tr.locked || !s.worldReady || !Number.isFinite(w.y)) throw Error('Stuck on surface');
          stepLyokoSimulation(s,.02);
          if(index===2) return;
          window.playSector5Stage('TRANSPORTER');
          await frame(1.45);
          if(s.sector!==4 || !s.carthage || s.terrain) throw Error('Re-entry');
        }""", target)
    print("Verified TRAVEL", flush=True)


def check(browser, port):
    width,height=map(int,os.getenv("CARTHAGE_VIEWPORT","1120x760").split("x"))
    page = browser.new_page(viewport={"width":width,"height":height})
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: errors.append(msg.text[:500]) if msg.type == "error"
            or msg.text.startswith("[Sector 5] Missing") else None)
    page.on("console", lambda msg: print(msg.type, msg.text[:1600], flush=True)
            if msg.type in ("error", "warning") else None)
    scenario = os.environ.get("CARTHAGE_SCENARIO")
    override = scenario if scenario in ("KEY_RUN", "CORE_DEFENSE") else "KEY_RUN"
    page.goto(f"http://127.0.0.1:{port}/?sector5Scenario={override}")
    for selector in ("#gcBtn", ".poster.p-lyoko [data-lymode='1']", ".poster.p-lyoko [data-lychar='0']",
                     ".poster.p-lyoko [data-lysec='4']"):
        page.click(selector)
    if scenario:
        out = Path(os.environ.get("CARTHAGE_PREVIEWS", "/tmp"))
        if scenario == "TRAVEL":
            check_travel(page, out)
        else:
            check_mission(page, scenario, out)
        assert not errors, errors
        return
    result = page.evaluate("""async () => {
        const a=await loadCarthageAssets(true,true);
        const s=window.inspection={webgl:true,mode:1,terrainPolys:[],colliders:[],disposables:[],
          renderer:new THREE.WebGLRenderer({antialias:true}),scene:new THREE.Scene(),exterior:new THREE.Group(),
          cam:new THREE.PerspectiveCamera(50,4/3,.15,1000),frames:a.frames};
        s.scene.add(s.exterior);
        buildCarthageScene(s,a);
        return Object.keys(a.meta.cameras);
    }""")
    out = Path(os.environ.get("CARTHAGE_PREVIEWS", "/tmp"))
    width = int(os.environ.get("CARTHAGE_WIDTH", "672"))
    for name in result + ["Tour_230", "Tour_440"]:
        shot = page.evaluate("""([name,width])=>{
          const s=window.inspection,tour=name.startsWith('Tour_'),idx=Number(name.slice(5))-1;
          s.cam.aspect=tour?16/9:4/3;
          s.renderer.setSize(width,Math.round(width/s.cam.aspect));
          carthageShot(s.cam,tour?s.frames[idx]:s.carthage.meta.cameras[name]);
          updateCarthage(s,tour?idx/24:0);
          drawCarthage(s);
          if(s.renderer.getContext().getError()) throw Error("WebGL error");
          return s.renderer.domElement.toDataURL();
        }""", [name, width])
        (out/f"WaveLink_{name}.png").write_bytes(base64.b64decode(shot.split(",")[1]))
        print(name, flush=True)
    # Check rendered changes, including the glass itself and the long cyan pipes.
    output = page.evaluate("""() => {
      const s=window.inspection,c=s.carthage;
      s.renderer.setSize(480,360);s.cam.aspect=4/3;
      const sample=(id,t)=>{
        carthageShot(s.cam,c.meta.cameras[id]);
        updateCarthage(s,t);
        drawCarthage(s);
        const gl=s.renderer.getContext(), pixels=new Uint8Array(480*360*4);
        gl.readPixels(0,0,480,360,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels;
      };
      const difference=(a,b,x0,y0,x1,y1)=>{
        let sum=0;
        for(let x=x0;x<x1;x++)for(let y=y0;y<y1;y++){
          const i=4*(x+y*480);
          if(Math.abs(a[i+1]-b[i+1])>3) sum++;
        }
        return sum;
      };
      const test=(id,box)=>{
        const before=sample(id,0);
        return [difference(before,sample(id,.71),...box),difference(before,sample(id,5),...box)];
      };
      return {tunnels:test('Cam_Hero_Exterior',[0,100,95,180]),
        hologram:test('Cam_Interface_Dome',[275,174,396,252])};
    }""")
    print("Moved pixels and five-second loop differences",output,flush=True)
    for moved, reset in output.values():
        assert moved > 30 and reset == 0
    page.evaluate("""() => {
      const s=window.inspection;
      s.disposables.forEach(o=>o.dispose());disposeLyokoObject(s.scene);s.renderer.dispose();
      delete window.inspection;
    }""")
    if os.environ.get("CARTHAGE_ART_ONLY"):
        assert not errors, errors
        return
    page.click("[data-ly-tour]")
    page.wait_for_function("() => document.querySelector('.carthage-tour span')?.textContent.includes(' · ')", timeout=60000)
    page.select_option(".carthage-tour select", "Cam_Interface_Dome")
    page.wait_for_function("() => document.querySelector('.carthage-tour span')?.textContent.startsWith('Live')")
    page.click(".carthage-tour button")
    page.wait_for_selector(".carthage-tour", state="detached")
    page.click(".poster.p-lyoko .go")
    page.click(".lobby.lyoko .primary")
    page.wait_for_function("() => LYOKO.state?.worldReady", timeout=60000)
    print("MATCH", page.evaluate("""() => {
      const s=LYOKO.state;
      if(!s.carthage || !s.webgl || s.towers.length!==1 || s.towers[0].towerType!=="TOWER") throw Error("Wrong sector");
      return [s.warriors[0].y,s.carthage.clock.value,s.monsters.length,s.carthage.unlocked.value];
    }"""), flush=True)
    page.wait_for_function("() => LYOKO.state.elapsed>1", timeout=60000)
    page.screenshot(path=str(out/"WaveLink_match.png"))
    page.wait_for_function("() => LYOKO.state.travel?.gate===1", timeout=60000)
    # Run interactions on the live match in a single event turn to sample exact phases.
    shots = page.evaluate("""() => {
      const s=LYOKO.state,c=s.carthage,w=s.warriors[s.meSeat],shots={};
      if(s.towerArt.length!==1 || !c.liftParts.length || !c.buttonParts.length) throw Error("Missing animated parts");
      const advance=dt=>{
        s.elapsed+=dt;s.travel.tick();updateCarthage(s,s.elapsed);
        stepVisuals(s,1/60);updateCamera(s,1/60);
      };
      const capture=name=>{
        drawCarthage(s);
        if(s.renderer.getContext().getError()) throw Error(name+" WebGL error");
        shots[name]=s.renderer.domElement.toDataURL();
      };
      const activate=(pos,yaw=0)=>{
        [w.x,w.y,w.z]=pos;
        Object.assign(w,{vx:0,vy:0,vz:0,yaw,pitch:0,facing:yaw+Math.PI,grounded:true});
        LYOKO.keys.add("f");handleTowerInteraction(s,w);
        LYOKO.keys.delete("f");handleTowerInteraction(s,w);
      };
      activate(s.transfers[0]);
      advance(.37);
      if(!c.pads[0].scan.visible || w.carthageTrip?.hover<=0) throw Error("Missing transfer scan");
      capture("Transfer");
      advance(.4);
      if(!c.pads[1].scan.visible || w.y!==-32) throw Error("Missing arrival");
      capture("Arrival");
      advance(.5);
      activate([26,26,-46],-Math.PI/2);
      advance(.4);
      if(!c.keyWave.visible || c.buttonParts[0].obj.position.x<=c.buttonParts[0].base) throw Error("Key press");
      capture("Key");
      advance(1.2);
      activate(s.transfers[4]);
      advance(2.105);
      if(Math.abs(w.y-59.991)>.01 || c.lift.maxY!==w.y || c.liftParts.some(p=>Math.abs(p.obj.position.y-p.base-w.y+38)>.001))
        throw Error("Elevator and passenger out of sync");
      capture("Elevator");
      advance(2.32);
      advance(.32);
      if(w.carthageTrip || w.y!==81.982) throw Error("Incomplete trip");
      capture("Terrace");
      Object.assign(w,{x:-14.5,y:14,z:-49,pitch:.38});
      advance(.1);
      capture("Tower");
      return shots;
    }""")
    for name, shot in shots.items():
        (out/f"WaveLink_{name}.png").write_bytes(base64.b64decode(shot.split(",")[1]))
        print(name, flush=True)
    assert not errors, errors


if __name__ == "__main__":
    m = runpy.run_path("tests/test_lyoko.py")
    air, nodes, tmp = m["make_stations"](1, ebn0=28, key="lyoko-carthage", seed=31)
    port = m["free_port"]()
    srv = m["serve"](nodes[0], "127.0.0.1", port)
    try:
        with sync_playwright() as p:
            browser = launch(p)
            try:
                check(browser, port)
            finally:
                browser.close()
    finally:
        srv.shutdown()
        for node in nodes:
            node.stop()
        shutil.rmtree(tmp, ignore_errors=True)
