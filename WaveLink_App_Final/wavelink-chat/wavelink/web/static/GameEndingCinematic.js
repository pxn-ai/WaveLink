"use strict";

// One instance per co-op round. All cues are sampled from the reliable result's
// host-clock timestamp, including after an asynchronous load or a suspended tab.
const LY_END_WIN="ENDING_CODE_LYOKO", LY_END_LOSS="ENDING_CODE_XANA";
const LY_S5_ENDINGS=Object.freeze({
  CORE_WIN:"ENDING_S5_CORE_WIN",
  KEY_WIN:"ENDING_S5_KEY_WIN",
  CORE_LOSS:"ENDING_S5_CORE_LOSS",
  MAZE_LOSS:"ENDING_S5_MAZE_LOSS",
  DRAIN_LOSS:"ENDING_S5_DRAIN_LOSS",
});
const LY_WIN_ENDINGS=new Set([LY_END_WIN,LY_S5_ENDINGS.CORE_WIN,LY_S5_ENDINGS.KEY_WIN]);
const LY_LOSS_ENDINGS=new Set([LY_END_LOSS,LY_S5_ENDINGS.CORE_LOSS,LY_S5_ENDINGS.MAZE_LOSS,LY_S5_ENDINGS.DRAIN_LOSS]);
const endUnit=x=>clamp(x,0,1);
function endEase(x) { const t=endUnit(x);return t*t*(3-2*t); }

class GameEndingCinematic {
  constructor(st) {
    this.st=st;
    this.active=false;
    GC.syncClock(st.rid);
  }

  async request(ending,res) {
    const st=this.st;
    this.lock();
    res.ending=ending;
    const isWin=LY_WIN_ENDINGS.has(ending);
    // Centimetres, in explicit detonation / camera order. Convert the separate
    // interior coordinate space back to the tower's exterior before the fall.
    let actors;
    if(isWin) {
      actors=st.monsters.filter(m=>m.alive).sort((a,b)=>a.id-b.id);
    } else if(ending===LY_S5_ENDINGS.DRAIN_LOSS) {
      const aelita=entityByChar(st,1);
      const others=st.warriors.filter(w=>w && w.alive && !w.gone && w!==aelita);
      actors=aelita?[aelita,...others]:others;
    } else {
      actors=st.warriors.filter(w=>w && w.alive && !w.gone).sort((a,b)=>Number(!!a.corrupt)-Number(!!b.corrupt));
      if(!actors.length && ending===LY_S5_ENDINGS.MAZE_LOSS) actors=st.warriors.filter(w=>w && !w.gone);
    }
    res.actors=actors.map(w=>{
      const site=w.inTower && st.towers?.[w.towerIndex||0];
      const {x,y,z}=site?{x:site.x,y:site.y+2,z:site.z+4}:w;
      return [w.id??w.seat,w.type??w.charId,...[x,y,z].map(v=>Math.round(v*100))];
    });
    try {
      const reply=await postLocalState(st,res);
      if(reply && reply.ok===false) throw Error("Round changed");
      if(!this.result && LYOKO.state===st && reply?.ok) await GC.load();
    } catch(error) {
      if(LYOKO.state!==st || this.result) return;
      this.active=st.matchOver=st.deactivated=false;
      st.dom.roomEl.classList.remove("ly-ending");
      LYOKO.syncTouchOverlay();
      flashAlert(st,"Could not confirm the ending. Try again.","warn");
    }
  }

  lock() {
    const st=this.st;
    this.active=st.matchOver=true;
    LYOKO.clearInputs();
    closeChoicePanel(st);
    st.dom.roomEl.classList.add("ly-ending");
    st.dom.modal.hidden=true;
    st.travel?.menu(false);
    if(document.pointerLockElement===st.cv) document.exitPointerLock?.();
    LYOKO.syncTouchOverlay();
  }

  receive(res) {
    if(this.result || this.st.freeRoam) return;
    this.lock();
    this.result=res;
    this.kind=res.ending;
    this.isS5=Object.values(LY_S5_ENDINGS).includes(res.ending);
    this.win=LY_WIN_ENDINGS.has(res.ending);
    this.received=performance.now()/1000;
    GC.syncClock(this.st.rid);
  }

  tick() {
    if(!this.result || this.done) return;
    const st=this.st;
    if(!this.site) this.prepare();
    const offset=GC.clocks[st.rid]?.off;
    const age=offset!=null && Number.isFinite(this.result.at) && Number.isFinite(st.room.t0) ?
      GC.now(st.rid)-st.room.t0-this.result.at : performance.now()/1000-this.received;
    const t=this.age=Math.max(this.age||0,age);
    if(st.webgl) {
      const time=(this.result.at??0)+t;
      if(st.seaMat?.uniforms?.uTime) st.seaMat.uniforms.uTime.value=time;
      if(st.carthage?.clock) st.carthage.clock.value=time;
      for(const tower of st.towerArt||[]) tower.auraMat.uniforms.uTime.value=time;
    }
    if(this.win) this.victory(t);
    else this.defeat(t);
    if(t>=this.duration) this.modal();
  }

  prepare() {
    const st=this.st;
    this.radius=-1;
    this.cast=[];
    this.duration=9;
    if(this.isS5) {
      this.site=this.kind===LY_S5_ENDINGS.KEY_WIN
        ? (st.carthage?.celestialInterface || {x:0,y:81.982,z:-79})
        : this.kind===LY_S5_ENDINGS.MAZE_LOSS
          ? {x:14,y:18,z:-44}
          : {x:0,y:-28,z:0};
      if(this.win) {
        const live=new Map(st.monsters.filter(m=>m.alive).map(m=>[m.id,m]));
        for(const [id,type,x,y,z] of this.result.actors||[]) {
          const pos={x:x/100,y:y/100,z:z/100};
          let m=live.get(id);
          if(m?.type===type) {Object.assign(m,pos);live.delete(id);}
          else m=addMonster(st,{id,type,...pos});
          this.cast.push({m,x:m.x,y:monsterFeetY(m)+(LY_MON_DEFS[type]?.h||1.4)*.5,z:m.z,at:2.35+.20*this.cast.length});
        }
        for(const m of live.values()) {m.alive=false;removeMonsterModel(st,m);}
        st.monsters=this.cast.map(c=>c.m);
        this.duration=Math.max(4.8,3.25+.20*this.cast.length);
        st.deactivated=true;
        if(st.sector5) {
          st.sector5.status="VICTORY";
          st.sector5.timerRunning=false;
          st.sector5.syncScene?.();
        }
        lyPlaySfx("win");
      } else {
        for(const [seat,,x,y,z] of this.result.actors||[]) {
          const w=missionActor(st,seat);
          if(w) this.cast.push({w,x:x/100,y:y/100,z:z/100,at:2.3});
        }
        if(this.kind===LY_S5_ENDINGS.DRAIN_LOSS) {
          const aelita=this.cast[0]?.w || entityByChar(st,1);
          if(aelita) this.site={x:aelita.x,y:aelita.y,z:aelita.z};
          if(!this.cast.length && aelita) this.cast.push({w:aelita,x:aelita.x,y:aelita.y,z:aelita.z,at:2.3});
          this.duration=5.8;
        } else if(this.kind===LY_S5_ENDINGS.MAZE_LOSS) {
          // The whole squad can retreat to the Arena before the timer ends.
          // The maze collapses in the Core Zone, not around an Arena player.
          const focus=this.cast.find(c=>c.z < -22.05 && c.y>=10 && c.y<=40);
          if(focus) this.site={x:focus.x,y:focus.y,z:focus.z};
          this.duration=5.6;
        } else {
          this.duration=6.4;
        }
        if(st.sector5) {
          st.sector5.status="DEFEAT";
          st.sector5.timerRunning=false;
          if(this.kind===LY_S5_ENDINGS.CORE_LOSS) st.sector5.coreLayers=[0,0,0];
          st.sector5.syncScene?.();
        }
      }
      clearLyokoCombatEffects(st);
      if(!st.webgl) return;
      this.fx=new CarthageEndingFX(st,this);
      for(const w of missionEntities(st)) {
        clearAvatarEffects(st,w);
        if(w.model?.fx) {
          const u=w.model.fx.uniforms;
          u.uLyReveal.value=1;
          u.uLyFlash.value=u.uLyFrame.value=u.uLyLine.value=0;
        }
        if(w.model) w.model.root.visible=!w.inTower && w.alive && !w.gone;
      }
      st.exterior.visible=true;
      if(st.interior) st.interior.visible=false;
      if(st.scene.fog && st.sectorInfo?.fogDensity) st.scene.fog.density=st.sectorInfo.fogDensity*.18;
      return;
    }

    this.site=st.towers[this.win?0:1];
    if(this.win) {
      // The last monster sync may be up to a second old. Keep matching models.
      const live=new Map(st.monsters.filter(m=>m.alive).map(m=>[m.id,m]));
      for(const [id,type,x,y,z] of this.result.actors||[]) {
        const pos={x:x/100,y:y/100,z:z/100};
        let m=live.get(id);
        if(m?.type===type) {Object.assign(m,pos);live.delete(id);}
        else m=addMonster(st,{id,type,...pos});
        this.cast.push({m,x:m.x,y:monsterFeetY(m)+LY_MON_DEFS[type].h*.5,z:m.z,at:2.72+.22*this.cast.length});
      }
      for(const m of live.values()) {m.alive=false;removeMonsterModel(st,m);}
      st.monsters=this.cast.map(c=>c.m);
      this.duration=3.55+.22*this.cast.length;
      st.deactivated=true;
      if(typeof syncTowerSmokeColors==="function") syncTowerSmokeColors(st);
      lyPlaySfx("win");
    } else {
      // Use surveyed floor vertices, not object centroids or the map origin.
      const a=st.terrain.coords, origin=this.site;
      let far=0, sx=0, sy=0, sz=0;
      for(let i=0;i<a.length;i+=3) {
        const x=a[i]/100,y=a[i+1]/100,z=a[i+2]/100;
        sx+=x;sy+=y;sz+=z;
        const r2=(x-origin.x)**2+(z-origin.z)**2;
        if(r2>far) {far=r2;this.lastFloor={x,y,z};}
      }
      const n=a.length/3;
      this.floorCenter={x:sx/n,y:sy/n,z:sz/n};
      this.range=Math.sqrt(far)+6;
      st.terrain.deletion=this;
      for(const [seat,,x,y,z] of this.result.actors||[]) {
        const w=st.warriors[seat];
        if(!w) continue;
        const at=2.5+4*endUnit(Math.hypot(x/100-origin.x,z/100-origin.z)/this.range);
        this.cast.push({w,x:x/100,y:y/100,z:z/100,at});
      }
    }
    clearLyokoCombatEffects(st);
    if(!st.webgl) return;
    this.fx=new LyokoEndingFX(st,this);
    for(const w of missionEntities(st)) {
      clearAvatarEffects(st,w);
      if(w.model?.fx) {
        const u=w.model.fx.uniforms;
        u.uLyReveal.value=1;
        u.uLyFlash.value=u.uLyFrame.value=u.uLyLine.value=0;
      }
      if(w.model) w.model.root.visible=!w.inTower && w.alive && !w.gone && this.win;
    }
    if(st.scyArt) st.scyArt.root.visible=false;
    st.exterior.visible=true;
    st.interior.visible=false;
    st.scene.fog.density=st.sectorInfo.fogDensity*.18;
  }

  victory(t) {
    const st=this.st;
    for(const c of this.cast) {
      const m=c.m;
      if(!m.alive) continue;
      if(t>=c.at) {
        m.alive=false;
        removeMonsterModel(st,m);
      } else if(m.mesh) {
        m.mesh.visible=true;
        m.mesh.position.set(m.x,m.model?.source==="glb"?monsterFeetY(m):m.y,m.z);
      }
    }
    st.monsters=st.monsters.filter(m=>m.alive);
    this.fx?.victory(t);
  }

  deleted(x,z) {
    return this.radius>=this.range || (this.radius>=0 && Math.hypot(x-this.site.x,z-this.site.z)<=this.radius);
  }

  vanished(site) {
    return site===this.site ? this.age>=2.5 : this.deleted(site.x,site.z);
  }

  defeat(t) {
    const st=this.st;
    if(this.isS5) {
      for(const m of st.monsters) if(m.mesh) m.mesh.visible=false;
      this.fx?.defeat(t);
      return;
    }
    this.radius=t<2.5?-1:this.range*endUnit((t-2.5)/4);
    for(const c of this.cast) {
      const w=c.w;
      const fall=endUnit((t-c.at)/(8.85-c.at));
      const distance=c.y-st.killY+1;
      Object.assign(w,{x:c.x,y:c.y-distance*fall*fall,z:c.z,inTower:false,vehicleT:0,abilityT:0,
        grounded:t<c.at,vy:-2*distance*fall/(8.85-c.at),flags:FLAG_ALIVE|(t<c.at?FLAG_GROUNDED:0)});
      if(w.model) {
        if(!c.posed && t>=c.at) {
          applyPoseLayer(w.model,{upperArmL:[.5,.4,-1.15],upperArmR:[-.35,-.3,1.3],
            thighL:[-.55,0,-.2],thighR:[.15,0,.24],shinL:[.77,0,0],shinR:[.38,0,0]},.9);
          c.posed=true;
        }
        w.model.root.visible=true;
        w.model.root.position.set(w.x,w.y,w.z);
        if(w.model.hover) w.model.hover.visible=false;
        if(w.model.wings) w.model.wings.visible=false;
        w.model.root.rotation.z=.35*fall*Math.sin(3*t+w.seat);
        w.model.root.rotation.x=-.52*fall;
      }
    }
    for(const m of st.monsters) if(m.mesh) m.mesh.visible=m.alive && !this.deleted(m.x,m.z);
    this.fx?.defeat(t);
  }

  modal() {
    this.done=true;
    const st=this.st, modal=st.dom.modal;
    const buttons=this.win?[["FREE_ROAM","Keep Exploring"],["REMATCH","Rematch"]]:
      [["REMATCH","Rematch"],["LOBBY","Return to Lobby"]];
    const copy={
      [LY_END_WIN]:["CODE: LYOKO","Victory","Tower deactivated","Explore together without enemies or mission timers."],
      [LY_END_LOSS]:["CODE: X.A.N.A.","Game Over","Sector Destroyed","The Way Tower has been deleted."],
      [LY_S5_ENDINGS.CORE_WIN]:["SECTOR 5 · VICTORY","Victory","Core of Lyoko Secured","Explore Sector 5 freely without enemies or mission timers."],
      [LY_S5_ENDINGS.KEY_WIN]:["SECTOR 5 · VICTORY","Victory","Celestial Interface Extracted","Explore Sector 5 freely without enemies or mission timers."],
      [LY_S5_ENDINGS.CORE_LOSS]:["FINAL ROUND · DEFEAT","Game Over","Core Destroyed","The Core shields shattered and Carthage fell into the Digital Sea."],
      [LY_S5_ENDINGS.MAZE_LOSS]:["CARTHAGE · DEFEAT","Game Over","Labyrinth Collapsed","The Sector 5 clock expired and the walls closed in."],
      [LY_S5_ENDINGS.DRAIN_LOSS]:["THE KEY · DEFEAT","Game Over","Carthage Powered Down","The Scyphozoa drained Aelita and Sector 5 went dark."],
    }[this.kind] || ["CODE: LYOKO",this.win?"Victory":"Game Over",this.win?"Mission Complete":"Defeat",this.result?.reason||""];
    const [verdict,title,headline,hostSub]=copy;
    modal.innerHTML=`<div class="box ${this.win?"won":"lost"}">
      <div class="ly-verdict">${verdict}</div>
      <h3 id="lyResultTitle">${title}</h3>
      <strong>${headline}</strong>
      <p class="sub">${st.isHost?hostSub:"Waiting for the host to choose."}</p>
      <div class="acts">${buttons.map(([action,label],i)=>`<button type="button" class="${i?"gc-ghost":"primary"}" data-ending="${action}" ${st.isHost?"":"disabled"}>${label}</button>`).join("")}
      ${st.spec?'<button type="button" class="gc-ghost" data-act="unwatch">Stop watching</button>':""}</div></div>`;
    if(st.spec) modal.querySelector("[data-act=unwatch]").dataset.r=st.rid;
    GC.wire(modal);
    const choices=modal.querySelectorAll("[data-ending]");
    for(const button of choices) button.onclick=async ()=>{
      if(!st.isHost || button.disabled) return;
      choices.forEach(el=>el.disabled=true);
      try {
        await GC.post({a:"lyoko_choice",r:st.rid,n:st.round,action:button.dataset.ending});
        await GC.load();
      } catch(error) {
        choices.forEach(el=>el.disabled=false);
        modal.querySelector(".sub").textContent=error.message;
      }
    };
    modal.hidden=false;
    modal.querySelector("button:enabled")?.focus();
  }

  explore() {
    const st=this.st;
    this.dispose();
    Object.assign(st,{freeRoam:true,deactivated:true,matchOver:false,viewSpectate:false,ride:null,
      towerHold:0,terminalCam:0,heldCam:0,interactionHeld:false,noticeState:null,outEvents:[],lastPost:-Infinity});
    if(typeof syncTowerSmokeColors==="function") syncTowerSmokeColors(st);
    if(st.worldReady) {
      for(const m of st.monsters) {m.alive=false;removeMonsterModel(st,m);}
      st.monsters=[];
      // Cinematics pause the simulator; do not resume old live shots in free-roam.
      clearLyokoCombatEffects(st);
      for(const w of st.orphans) disposeEntityModel(st,w);
      st.orphans=[];st.orphanRemoval=[];
      Object.assign(st.mission,{phase:LY_PHASE.clear,target:255,converted:[],code:0,arrived:false});
      if(st.carthage) st.carthage.unlocked.value=true;
      if(st.sector5) {
        st.sector5.status="VICTORY";
        st.sector5.timerRunning=false;
        st.sector5.syncScene?.();
      }
      for(const w of missionEntities(st)) {
        if(!w.alive || w.gone || w.corrupt || w.capture || w.recoverHold) {
          Object.assign(w,st.spawnPads[w.seat%st.spawnPads.length],{hp:100,alive:true,gone:false,
            inTower:false,vx:0,vy:0,vz:0,vehicleT:0,flags:FLAG_ALIVE|FLAG_GROUNDED});
          if(w.disposed) {w.disposed=false;loadEntityModel(st,w);}
        }
        Object.assign(w,{corrupt:false,capture:null,recoverHold:false,missionPosition:null,passengerOf:null,rideCarrying:null,rideFalling:false,
          remote:null,codeTime:0,frozenT:0,venomT:0,virtT:0,levitation:null});
      }
      st.mission.roster=newRoster(st);
    }
    st.dom.touch?.classList.remove("watching");
    if(st.dom.specCtl) st.dom.specCtl.hidden=true;
    LYOKO.clearInputs();
    LYOKO.syncTouchOverlay();
  }

  dispose() {
    this.active=false;
    this.fx?.dispose();
    this.fx=null;
    this.cast=[];
    const st=this.st;
    if(st.terrain?.deletion===this) delete st.terrain.deletion;
    st.dom.roomEl.classList.remove("ly-ending");
    st.dom.modal.hidden=true;
    st.dom.modal.replaceChildren();
  }
}

window.playSector5Ending=(kind="CORE_WIN")=>{
  const st=LYOKO.state;
  const map={
    CORE_WIN:[true,"All three waves cleared. Core secured.",LY_S5_ENDINGS.CORE_WIN],
    KEY_WIN:[true,"Celestial Interface data downloaded.",LY_S5_ENDINGS.KEY_WIN],
    CORE_LOSS:[false,"The Core of Lyoko was destroyed.",LY_S5_ENDINGS.CORE_LOSS],
    MAZE_LOSS:[false,"Time expired. The maze collapsed.",LY_S5_ENDINGS.MAZE_LOSS],
    DRAIN_LOSS:[false,"The Scyphozoa drained Aelita.",LY_S5_ENDINGS.DRAIN_LOSS],
  };
  const entry=map[kind] || Object.entries(LY_S5_ENDINGS).map(([k,v])=>v===kind?map[k]:null).find(Boolean);
  if(!entry || !st?.ending || !st.isHost || st.spec || !st.worldReady || !st.carthage || !st.sector5 ||
     st.matchOver || st.freeRoam || st.travel?.locked) return false;
  const [won,reason,ending]=entry;
  if(st.travel) st.travel.started=true;
  st.sector5.status=won?"VICTORY":"DEFEAT";
  st.sector5.timerRunning=false;
  if(ending===LY_S5_ENDINGS.CORE_LOSS) st.sector5.coreLayers=[0,0,0];
  if(ending===LY_S5_ENDINGS.MAZE_LOSS) st.sector5.timerSeconds=0;
  if(ending===LY_S5_ENDINGS.DRAIN_LOSS) st.sector5.aelitaDrain=100;
  st.sector5.syncScene?.();
  finishMatch(st,won?"Lyoko Warriors":"X.A.N.A.",reason,ending);
  return true;
};

// These exercise the same authoritative finish, radio delivery and reset as a
// terminal. A guest, spectator, travel transition or non-surface room cannot end it.
window.playEnding=code=>{
  const st=LYOKO.state;
  if(code && !["CODE_LYOKO","CODE_XANA"].includes(code)) return window.playSector5Ending(code);
  if(!st?.ending || !st.isHost || st.spec || !st.worldReady || !st.terrain || st.matchOver ||
     st.freeRoam || st.travel?.locked || st.wayTravel?.locked || !["CODE_LYOKO","CODE_XANA"].includes(code)) return false;
  if(code==="CODE_LYOKO") finishMatch(st,"Lyoko Warriors","Code Lyoko accepted. Tower deactivated.",LY_END_WIN);
  else finishMatch(st,"X.A.N.A.","Code XANA accepted. Sector destroyed.",LY_END_LOSS);
  return true;
};

// Use temporary material variants. The GLBs batch bridges, cliffs and props
// into shared draw calls, so the front is evaluated per fragment in world space.
class LyokoEndingFX {
  constructor(st,ending) {
    const T=THREE;
    this.st=st;
    this.end=ending;
    this.origin=new T.Vector3().copy(ending.site);
    this.root=new T.Group();
    st.scene.add(this.root);
    this.sky=st.scene.background.clone();
    this.deletionSky=new T.Color(0xfff1b5);
    this.fog=st.scene.fog.density;
    this.cam=st.cam.clone();
    this.red=new T.Color(ending.win?0xff2a3c:0xff1e2d);
    this.tower=st.towerArt[ending.win?0:1];
    this.blue=new T.Color(typeof towerSmokeHex==="function"?towerSmokeHex(this.tower?.site||ending.site,false):0x2b8cff);
    this.saved=[];
    this.variants=new Map();
    this.random=mulberry32(st.seed^0x14a7);
    this.dummy=new T.Object3D();
    this.uniforms=this.tower.auraMat.uniforms;
    this.initial=this.uniforms.uColor.value.clone();
    this.glow=makeGlowSprite(ending.win?0xbaffff:0xff1e2d,16);
    this.wave=this.shockwave(ending.win);
    this.root.add(this.glow,this.wave);
    if(!ending.win) this.wave.material.uniforms.tint.value.setHex(0xffdf87);
    this.column=this.particles(128,ending.win?0x8dfbff:0xff1e2d);
    if(ending.win) {
      // The show's luminous tower rings read much more clearly than one
      // exterior blast. Translate that motif to the game's exterior camera.
      this.signalBands=Array.from({length:3},(_,i)=>{
        const band=this.ring(i===1?0xf2fcff:0x9edbff);
        this.root.add(band);
        return band;
      });
      for(const c of ending.cast) {
        c.burst=new T.Group();
        c.burst.position.copy(c);
        this.root.add(c.burst);
        c.ring=this.ring(0x62faff);
        c.flash=makeGlowSprite(0xffeac0,8);
        c.shards=this.particles(32,0xffae57);
        c.burst.add(c.flash,c.ring,c.shards.mesh);
      }
    } else {
      this.front={value:-12};
      // Several layouts put both towers far from (0,0). Follow the remaining
      // land, looking over the front from the already deleted side.
      const last=new T.Vector3().copy(ending.lastFloor);
      this.sweep=new T.QuadraticBezierCurve3(this.origin,new T.Vector3().copy(ending.floorCenter),last);
      this.behind=this.origin.clone().sub(last).setY(0).normalize();
      this.streaks=this.particles(100,0x98ffff);
      this.patch(this.tower.shaft,true);
      this.props=[];
      for(const child of st.exterior.children) {
        if(child===this.tower.grp || child.material===st.seaMat || child===st.scyArt?.root ||
           child===st.travel?.art?.root) continue;
        this.patch(child,false);
        this.props.push([child,child.visible,st.pickups.some(p=>p.mesh===child)]);
      }
    }
  }

  patch(root,vertical) {
    const variant=mat=>{
      if(mat.isShaderMaterial || mat.isSpriteMaterial) return mat;
      const key=mat.uuid+vertical;
      if(this.variants.has(key)) return this.variants.get(key);
      const copy=mat.clone();
      this.variants.set(key,copy);
      copy.customProgramCacheKey=()=>vertical?"ly-tower-cut":"ly-sector-cut";
      copy.onBeforeCompile=shader=>{
        shader.uniforms.lyOrigin={value:this.origin};
        shader.uniforms.lyFront=vertical?this.uniforms.uCut:this.front;
        shader.vertexShader="varying vec3 lyWorld;\n"+shader.vertexShader.replace("#include <project_vertex>",
          "#include <project_vertex>\nlyWorld=(modelMatrix*vec4(transformed,1.)).xyz;");
        shader.fragmentShader=`varying vec3 lyWorld;
          uniform vec3 lyOrigin;
          uniform float lyFront;
          `+shader.fragmentShader.replace("#include <opaque_fragment>",`
            vec3 cell=lyWorld*${vertical?"vec3(4.,7.,4.)":"vec3(.55)"};
            float hash=fract(sin(dot(floor(cell),vec3(12.989,78.233,45.16)))*43758.54);
            float d=(${vertical?"lyWorld.y-lyOrigin.y":"length(lyWorld.xz-lyOrigin.xz)"}-lyFront)
                    /${vertical?"0.7":"5.0"};
            if(d<hash-.5) discard;
            vec3 edge=abs(fract(cell)-.5);
            float grid=smoothstep(.43,.5,max(max(edge.x,edge.y),edge.z));
            // EP54: a bright yellow-white erasure boundary retains some
            // terrain colour at the edge instead of turning the land red.
            vec3 tint=mix(vec3(1.32,1.03,.25),vec3(2.7,2.15,1.18),grid);
            outgoingLight=mix(outgoingLight,tint,.86*(1.-smoothstep(.4,1.8,d)));
            #include <opaque_fragment>`);
      };
      return copy;
    };
    root.traverse(o=>{
      if(!o.isMesh) return;
      this.saved.push([o,o.material,o.castShadow]);
      o.material=Array.isArray(o.material)?o.material.map(variant):variant(o.material);
      o.castShadow=false;
    });
  }

  shockwave(win) {
    const T=THREE;
    const mesh=new T.Mesh(new T.PlaneGeometry(2.2,2.2),new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{tint:{value:new T.Color(win?0x38eaff:0xff1e2d)},strength:{value:1}},
      vertexShader:`varying vec2 plane;
        void main() {
          plane=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec2 plane;
        uniform vec3 tint;
        uniform float strength;
        void main() {
          float r=length(plane);
          float d=abs(r-1.);
          float core=1.-smoothstep(.002,.009,d);
          float wake=exp(-d*17.)+.36*exp(-abs(r-.92)*170.);
          gl_FragColor=vec4(mix(tint,vec3(1.),core),strength*min(1.,core+.65*wake));
          #include <colorspace_fragment>
        }`
    }));
    mesh.rotation.x=-Math.PI/2;
    return mesh;
  }

  ring(color) {
    const mesh=new THREE.Mesh(new THREE.TorusGeometry(1,.013,6,128),
      new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,toneMapped:false}));
    mesh.rotation.x=Math.PI/2;
    return mesh;
  }

  particles(count,color) {
    const T=THREE,rng=this.random;
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({
      color,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}),count);
    mesh.frustumCulled=false;
    const seeds=Array.from({length:count},(_,i)=>{
      const angle=2*Math.PI*rng();
      mesh.setColorAt(i,new T.Color(i%3?0xffffff:0x80dfff));
      return {x:Math.cos(angle),z:Math.sin(angle),u:rng(),v:rng(),r:rng()};
    });
    this.root.add(mesh);
    return {mesh,seeds};
  }

  scatter(pool,pose) {
    pool.seeds.forEach((p,i)=>{
      pose(this.dummy,p);
      this.dummy.updateMatrix();
      pool.mesh.setMatrixAt(i,this.dummy.matrix);
    });
    pool.mesh.instanceMatrix.needsUpdate=true;
  }

  towerShot(t) {
    const win=this.end.win;
    const turn=.85-.37*t, pull=endEase(t/2.5);
    const dist=(win?21:17)+pull*13;
    this.look(this.origin,Math.sin(turn)*dist,win?19+pull*7:5+pull*14,Math.cos(turn)*dist,win?16-5*pull:10+3*pull);
    this.glow.position.copy(this.origin);
    this.glow.position.y+=win?20.9:Math.max(2,this.uniforms.uCut.value);
    this.glow.material.opacity=win?.92*(1-pull):.8;
    this.column.mesh.position.copy(this.origin);
    this.column.mesh.material.color.copy(this.uniforms.uColor.value);
    this.scatter(this.column,(o,p)=>{
      const f=(p.u+t*(.27+p.v*.35))%1,r=1.9+p.r*1.3;
      o.position.set(r*p.x,win?f*24:Math.max(0,this.uniforms.uCut.value)+f*7,r*p.z);
      o.rotation.set(0,0,0);
      o.scale.set(.045,(win?.28:1.45)*(1-f),.045);
    });
  }

  look(p,dx,dy,dz,height=0) {
    const cam=this.st.cam;
    cam.position.set(p.x+dx,p.y+dy,p.z+dz);
    cam.lookAt(p.x,p.y+height,p.z);
  }

  victory(t) {
    const {cast}=this.end, u=endUnit(t/2.5);
    this.uniforms.uColor.value.copy(this.red).lerp(this.blue,endEase(u));
    this.towerShot(t);
    this.signalBands.forEach((band,i)=>{
      const q=endUnit((t-.19-i*.23)/1.52);
      band.visible=q>0 && q<1;
      band.position.copy(this.origin);
      band.position.y+=2+20*endEase(q);
      band.scale.setScalar(2.3+1.15*Math.sin(q*Math.PI));
      band.material.opacity=.78*Math.sin(q*Math.PI);
    });
    this.wave.position.copy(this.glow.position);
    this.wave.scale.setScalar(.2+54*u*u);
    this.wave.material.uniforms.strength.value=1-endEase((u-.63)/.37);
    // Cut to the frozen group as the shockwave reaches it. Keep a steady
    // oblique shot across the formation so even widely separated bursts fit.
    if(t>2.45 && cast.length) {
      const center=this.center??=cast.reduce((v,p)=>v.add(p),new THREE.Vector3()).divideScalar(cast.length);
      const extent=this.extent??=Math.max(4,...cast.map(p=>center.distanceTo(p)+2));
      const dist=extent/Math.min(1,this.st.cam.aspect);
      this.look(center,dist*.38,dist*1.65,dist*(1.55-.13*(t-2.45)));
    }
    for(const c of cast) {
      const f=(t-c.at)/.82;
      c.burst.visible=f>=0 && f<1;
      if(!c.burst.visible) continue;
      c.flash.material.opacity=Math.max(0,1-3*f);
      c.ring.scale.setScalar(.1+4*f);
      c.ring.material.opacity=1-f;
      this.scatter(c.shards,(o,p)=>{
        const r=(1+4*p.r)*f;
        o.position.set(p.x*r,7*p.v*f-5*f*f,p.z*r);
        o.rotation.set(8*f,p.r*10,14*f*p.v);
        o.scale.set(.1,.12+.38*p.u,.09).multiplyScalar(1-f);
      });
    }
    this.st.dom.flash.style.opacity=String(.32*Math.exp(-(((t-2.45)/.14)**2)));
  }

  defeat(t) {
    const st=this.st, e=this.end, u=endUnit((t-2.5)/4);
    this.uniforms.uColor.value.copy(this.initial).lerp(this.red,endEase(t/.24));
    this.uniforms.uCut.value=lerp(-1,25,endUnit((t-.28)/2.22));
    this.tower.grp.visible=this.column.mesh.visible=this.glow.visible=t<2.5;
    this.streaks.mesh.visible=t>=6.5;
    this.wave.visible=t>=2.5 && t<6.5;
    if(t<2.5) {
      this.towerShot(t);
      st.dom.flash.style.opacity=String(.18*Math.exp(-(((t-2.34)/.23)**2)));
      return;
    }
    this.front.value=e.radius;
    this.wave.position.copy(this.origin);
    this.wave.position.y+=1;
    this.wave.scale.setScalar(Math.max(.01,e.radius));
    this.wave.material.uniforms.strength.value=.85*(1-u);
    st.towerMesh.grp.visible=!e.vanished(st.towers[0]);
    for(const [obj,,pickup] of this.props)
      if(pickup && e.deleted(obj.position.x,obj.position.z)) obj.visible=false;
    st.scene.background.copy(this.sky).lerp(this.deletionSky,.94*endEase(u));
    st.dom.flash.style.opacity=String(.16*Math.sin(Math.PI*u));
    if(t<6.5) {
      const d=lerp(38,e.range*.58,endEase(u*1.65));
      const target=this.sweep.getPoint(u,this.dummy.position);
      this.look(target,d*this.behind.x*.84,d*1.28,d*this.behind.z*.84);
      return;
    }
    for(const [obj] of this.props) obj.visible=false;
    const f=endUnit((t-6.5)/2.5), w=e.cast[0]?.w||this.origin;
    const spin=.45+f*1.65;
    this.look(w,Math.sin(spin)*4,2.2+2*f,Math.cos(spin)*4,.35);
    this.streaks.mesh.position.copy(w);
    this.scatter(this.streaks,(o,p)=>{
      const r=1.6+5*p.v;
      o.position.set(r*p.x,((p.r+f*(2+p.u*4))%1-.5)*16,r*p.z);
      o.rotation.set(0,0,0);
      o.scale.set(.014,.45+1.9*p.u,.014);
    });
    st.seaMat.uniforms.uBloom.value=endEase(f);
    st.dom.flash.style.opacity=String(.12+.88*endEase((f-.71)/.29));
  }

  dispose() {
    const st=this.st;
    this.root.removeFromParent();
    disposeLyokoObject(this.root,st);
    for(const [o,mat,shadow] of this.saved) {o.material=mat;o.castShadow=shadow;}
    for(const copy of this.variants.values()) copy.dispose();
    for(const [obj,visible] of this.props||[]) obj.visible=visible;
    this.tower.grp.visible=true;
    this.uniforms.uColor.value.copy(this.initial);
    this.uniforms.uCut.value=-10;
    st.seaMat.uniforms.uBloom.value=0;
    st.scene.background.copy(this.sky);
    st.scene.fog.density=this.fog;
    st.cam.position.copy(this.cam.position);
    st.cam.quaternion.copy(this.cam.quaternion);
    st.dom.flash.style.opacity="";
  }
}

class CarthageEndingFX {
  constructor(st,ending) {
    const T=THREE;
    this.st=st;
    this.end=ending;
    this.kind=ending.kind;
    this.origin=new T.Vector3().copy(ending.site);
    this.root=new T.Group();
    st.scene.add(this.root);
    this.cam=st.cam.clone();
    this.sky=st.scene.background?.clone() || new T.Color(0x000818);
    this.fog=st.scene.fog?.density ?? 0;
    this.random=mulberry32(st.seed^0x53c5);
    this.dummy=new T.Object3D();
    this.savedVis=[];
    this.c=st.carthage;
    this.savedMood=this.c?.mood?.value ? {x:this.c.mood.value.x,y:this.c.mood.value.y,z:this.c.mood.value.z,w:this.c.mood.value.w} : null;
    this.savedRooms=this.c?.cinematicRooms ?? null;
    const scy=st.scyArt?.root;
    this.savedScy=scy?{root:scy,visible:scy.visible,position:scy.position.clone(),rotation:scy.quaternion.clone()}:null;

    const proto=LyokoEndingFX.prototype;
    this.wave=proto.shockwave.call(this,ending.win);
    this.glow=makeGlowSprite(
      ending.win?0x9ff8ff:this.kind===LY_S5_ENDINGS.DRAIN_LOSS?0xff2e84:0xff2a3c,
      this.kind===LY_S5_ENDINGS.DRAIN_LOSS?10:18
    );
    this.glow.position.copy(this.origin);
    this.wave.position.copy(this.origin);
    this.root.add(this.glow,this.wave);

    this.stream=proto.particles.call(this,120,
      ending.win?0x66f0ff:this.kind===LY_S5_ENDINGS.DRAIN_LOSS?0xff2e84:0xff2a3c
    );
    this.stream.mesh.position.copy(this.origin);

    if(ending.win) {
      for(const c of ending.cast) {
        c.burst=new T.Group();
        c.burst.position.copy(c);
        this.root.add(c.burst);
        c.ring=proto.ring.call(this,0x62faff);
        c.flash=makeGlowSprite(0xffeac0,8);
        c.shards=proto.particles.call(this,32,0xffae57);
        c.burst.add(c.flash,c.ring,c.shards.mesh);
      }
      if(this.c) {
        this.c.cinematicRooms=this.kind===LY_S5_ENDINGS.CORE_WIN
          ? ["core"]
          : ["interface","dome","lift"];
      }
      if(st.scyArt) st.scyArt.root.visible=false;
    } else if(this.kind===LY_S5_ENDINGS.CORE_LOSS) {
      if(this.c) this.c.cinematicRooms=["core"];
      if(st.scyArt) st.scyArt.root.visible=false;
      this.coreMeshes=[];
      this.c?.rooms?.core?.traverse?.(o=>{
        if(!o.isMesh) return;
        this.savedVis.push([o,o.visible,o.scale.clone()]);
        const part=(o.userData?.part || o.name || "").toLowerCase();
        if(part.includes("shield") || part.includes("heart") || part.includes("nucleus") || part.includes("sector grid")) {
          this.coreMeshes.push(o);
        }
      });
      // EP65's heart blows out orange-white before the blackout. Use a
      // temporary light shell so the zero-LP gameplay mesh stays destroyed.
      this.failureHeart=new T.Mesh(new T.SphereGeometry(2.05,32,20),new T.MeshBasicMaterial({
        color:0xffc86e,transparent:true,opacity:0,depthWrite:false,toneMapped:false
      }));
      this.failureHeart.position.copy(this.origin);
      this.root.add(this.failureHeart);
      this.coreArcs=this.makeCoreArcs();
      this.wave.material.uniforms.tint.value.setHex(0xffd594);
      this.shards=proto.particles.call(this,180,0xffba71);
      this.shards.mesh.position.copy(this.origin);
      // Rising Digital Sea plane dissolving Core chamber from below
      this.seaPlane=new T.Mesh(
        new T.CircleGeometry(28,48),
        new T.MeshBasicMaterial({color:0x00c8ff,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,toneMapped:false})
      );
      this.seaPlane.rotation.x=-Math.PI/2;
      this.seaPlane.position.set(0,-42,0);
      this.root.add(this.seaPlane);
    } else if(this.kind===LY_S5_ENDINGS.MAZE_LOSS) {
      if(this.c) this.c.cinematicRooms=["arena","entry","zone","lift","dome"];
      if(st.scyArt) st.scyArt.root.visible=false;
      this.trapBlocks=[];
      const blockMat=new T.MeshStandardMaterial({color:0x1b2640,emissive:0xff2a3c,emissiveIntensity:.45,metalness:.65,roughness:.35});
      const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
      for(const [dx,dz] of dirs) {
        const block=new T.Mesh(new T.BoxGeometry(dx?3.4:10,9,dz?3.4:10),blockMat);
        block.position.set(this.origin.x+dx*10,this.origin.y+3.2,this.origin.z+dz*10);
        this.root.add(block);
        this.trapBlocks.push({mesh:block,dx,dz});
      }
      this.burstRing=proto.ring.call(this,0xff2a3c);
      this.burstRing.position.set(this.origin.x,this.origin.y+1.2,this.origin.z);
      this.root.add(this.burstRing);
    } else if(this.kind===LY_S5_ENDINGS.DRAIN_LOSS) {
      if(this.c) {
        this.c.cinematicRooms=this.origin.y>40
          ? ["interface","dome","lift"]
          : ["arena","entry","zone","lift","dome"];
      }
      this.drainRing=proto.ring.call(this,0xff2e84);
      this.drainRing.position.set(this.origin.x,this.origin.y+1.2,this.origin.z);
      this.root.add(this.drainRing);
      const aelita=ending.cast[0]?.w;
      if(aelita?.model?.root) {
        const root=aelita.model.root;
        const deck=groundHeightAt(st,this.origin.x,this.origin.y+.35,this.origin.z,.05,true);
        this.drainActor={root,position:root.position.clone(),rotation:root.quaternion.clone(),
          floor:deck??this.origin.y,visible:root.visible};
      }
      this.drainBands=[0xffbf77,0xff8799,0xffd08c].map(color=>{
        const ring=proto.ring.call(this,color);
        this.root.add(ring);
        return ring;
      });
      if(this.savedScy) {
        const {root,visible,position}=this.savedScy;
        root.visible=true;
        this.drainScyFrom=visible && position.distanceTo(this.origin)<11 ? position.clone() :
          this.origin.clone().add(new T.Vector3(1.25,3.25,2.1));
      }
    }
  }

  look(p,dx,dy,dz,height=0) {
    const cam=this.st.cam;
    cam.position.set(p.x+dx,p.y+dy,p.z+dz);
    cam.lookAt(p.x,p.y+height,p.z);
  }

  scatter(pool,pose) {
    LyokoEndingFX.prototype.scatter.call(this,pool,pose);
  }

  makeCoreArcs() {
    const T=THREE, segments=12, n=10;
    const positions=new Float32Array(n*segments*6);
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.BufferAttribute(positions,3));
    const arcs=new T.LineSegments(geo,new T.LineBasicMaterial({
      color:0xffc57f,transparent:true,opacity:0,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending
    }));
    arcs.position.copy(this.origin);
    arcs.frustumCulled=false;
    this.root.add(arcs);
    return {arcs,positions,segments,n};
  }

  poseCoreArcs(t,extent,opacity) {
    const {arcs,positions,segments,n}=this.coreArcs;
    arcs.visible=opacity>0.01;
    arcs.material.opacity=opacity;
    if(!arcs.visible) return;
    let at=0;
    for(let a=0;a<n;a++) {
      const angle=2*Math.PI*a/n+Math.sin(a*7.2)*.4;
      const slope=Math.sin(a*8.3)*.68;
      let x0=0,y0=0,z0=0;
      for(let j=0;j<=segments;j++) {
        const q=j/segments,d=extent*q;
        const wobble=Math.sin(j*11.6+a*3.24+Math.floor(t*22)*2.17)*.9*q;
        const x=Math.cos(angle)*d-Math.sin(angle)*wobble;
        const y=slope*d+wobble*.64;
        const z=Math.sin(angle)*d+Math.cos(angle)*wobble;
        if(j>0) {positions[at++]=x0;positions[at++]=y0;positions[at++]=z0;
          positions[at++]=x;positions[at++]=y;positions[at++]=z;}
        x0=x;y0=y;z0=z;
      }
    }
    arcs.geometry.attributes.position.needsUpdate=true;
  }

  setMood(r,g,b,a=0) {
    const v=this.c?.mood?.value;
    if(!v) return;
    if(v.set) v.set(r,g,b,a);
    else {v.x=r;v.y=g;v.z=b;v.w=a;}
  }

  victory(t) {
    const {cast}=this.end, isCore=this.kind===LY_S5_ENDINGS.CORE_WIN;
    const u=endUnit(t/2.6);
    const orbit=.55+.42*t;
    if(cast.length && t>2.1) {
      const c0=cast[0];
      const fBurst=endUnit((t-2.1)/.9);
      this.look(c0,Math.sin(orbit)*12,7+3*fBurst,Math.cos(orbit)*12,1.2);
    } else if(isCore) {
      this.look(this.origin,Math.sin(orbit)*(16+6*endEase(u)),4+5*endEase(u),Math.cos(orbit)*(16+6*endEase(u)),0);
    } else {
      // Keep the Interface visible from its terrace side, not behind the
      // hologram or through the hull.
      const deckAngle=.32+.70*endEase(u);
      this.look(this.origin,Math.sin(deckAngle)*(11+5*endEase(u)),5.5+3*endEase(u),
        Math.cos(deckAngle)*(11+5*endEase(u)),1.5);
    }
    this.glow.material.opacity=Math.max(0,1-.65*endUnit((t-2.2)/1.8));
    this.wave.scale.setScalar(.4+(isCore?34:46)*u*u);
    this.wave.material.uniforms.strength.value=1-endEase((u-.55)/.45);
    const pulse=Math.exp(-(((t-.95)/.40)**2));
    this.setMood(1+.07*pulse,1+.18*pulse,1+.35*pulse,0);
    this.scatter(this.stream,(o,p)=>{
      const f=(p.u+t*.55)%1, r=(isCore?3:5)+p.r*6;
      o.position.set(r*p.x,(f-.2)*14,r*p.z);
      o.rotation.set(0,0,0);
      o.scale.set(.05,.4*(1-f)+.06,.05);
    });
    for(const c of cast) {
      const f=(t-c.at)/.82;
      c.burst.visible=f>=0 && f<1;
      if(!c.burst.visible) continue;
      c.flash.material.opacity=Math.max(0,1-3*f);
      c.ring.scale.setScalar(.1+4*f);
      c.ring.material.opacity=1-f;
      this.scatter(c.shards,(o,p)=>{
        const r=(1+4*p.r)*f;
        o.position.set(p.x*r,7*p.v*f-5*f*f,p.z*r);
        o.rotation.set(8*f,p.r*10,14*f*p.v);
        o.scale.set(.1,.12+.38*p.u,.09).multiplyScalar(1-f);
      });
    }
    this.st.dom.flash.style.opacity=String(.28*Math.exp(-(((t-1.6)/.22)**2)));
  }

  defeat(t) {
    const st=this.st;
    if(this.kind===LY_S5_ENDINGS.CORE_LOSS) {
      const pre=endUnit(t/2.25);
      const post=endUnit((t-2.25)/4.1);
      const orbit=.4+.35*t;
      const shake=t<2.25?Math.sin(t*36)*.12*pre:Math.sin(t*30)*.22*(1-post);
      this.failureHeart.visible=t<2.29;
      this.failureHeart.scale.setScalar(.88+.22*pre+.035*Math.sin(t*31)*pre);
      this.failureHeart.material.opacity=.38+.60*endEase(pre);
      this.poseCoreArcs(t, t<2.25 ? 2.3+3.1*endEase(pre) : 6+22*endEase(post),
        t<2.25 ? .65*pre : .9*(1-endEase(post/.55)));
      this.look({x:this.origin.x+shake,y:this.origin.y+shake*.5,z:this.origin.z},
        Math.sin(orbit)*(15+8*endEase(post)),3+8*endEase(post),Math.cos(orbit)*(15+8*endEase(post)),0);
      if(t<2.25) {
        const alarm=.5+.5*Math.sin(t*20);
        this.setMood(.45+.95*pre,.59+.22*pre,.84-.31*pre,.12*alarm*pre);
        this.glow.material.color.setHex(0xffcf91);
        this.glow.material.opacity=.28+.67*pre;
        this.wave.visible=false;
        this.shards.mesh.visible=false;
      } else {
        // Core shatters; crimson emergency blackout transitions to Digital Sea dissolution.
        this.glow.material.opacity=Math.max(0,1-post*1.4);
        this.wave.visible=post<.7;
        this.wave.scale.setScalar(.5+38*post);
        this.wave.material.uniforms.strength.value=Math.max(0,.95*(1-post/.7));
        for(const o of this.coreMeshes) o.visible=false;
        this.shards.mesh.visible=true;
        this.scatter(this.shards,(o,p)=>{
          const r=(2+18*p.r)*endEase(post);
          o.position.set(p.x*r,6*p.v*post-9*post*post,p.z*r);
          o.rotation.set(post*9*p.u,post*6*p.r,post*11*p.v);
          o.scale.set(.25,.35,.22).multiplyScalar(Math.max(.01,1-post*.9));
        });
        const dark=1-endEase(post/.62);
        const alarm=post<.38?.12*(.5+.5*Math.sin(t*11)):0;
        this.setMood(.055+.42*dark,.045+.21*dark,.13+.20*dark,alarm);
        if(this.c?.dissolveFront) this.c.dissolveFront.value=post;
        this.seaPlane.position.y=lerp(-42,-31,endEase(post));
        this.seaPlane.material.opacity=.55*endEase((post-.25)/.75);
        st.scene.background?.copy(this.sky).multiplyScalar(.15+dark*.85);
      }
      this.scatter(this.stream,(o,p)=>{
        const f=(p.u+t*(t<2.25?.4:.9))%1, r=3+p.r*9;
        o.position.set(r*p.x,(f-.4)*16,r*p.z);
        o.scale.set(.05,.45*(1-f),.05);
      });
      st.dom.flash.style.opacity=String(.94*Math.exp(-(((t-2.25)/.23)**2)));
    } else if(this.kind===LY_S5_ENDINGS.MAZE_LOSS) {
      const alarm=.5+.5*Math.sin(t*13);
      this.setMood(.75+.45*alarm,.18,.22,.55*alarm);
      const crush=endUnit((t-1.4)/1.65);
      const ease=crush*crush;
      const orbit=.65+.22*t;
      this.look(this.origin,Math.sin(orbit)*18,10-3*endEase(crush),Math.cos(orbit)*18,2);
      for(const b of this.trapBlocks||[]) {
        const d=lerp(10,1.65,ease);
        b.mesh.position.set(this.origin.x+b.dx*d,this.origin.y+3.2,this.origin.z+b.dz*d);
        b.mesh.material.emissiveIntensity=.35+.9*alarm;
      }
      const hitT=endUnit((t-3.0)/1.4);
      this.burstRing.visible=t>=2.9;
      this.burstRing.scale.setScalar(.3+18*hitT);
      this.burstRing.material.opacity=Math.max(0,1-hitT);
      this.wave.visible=t>=2.95;
      this.wave.scale.setScalar(.4+24*hitT);
      this.wave.material.uniforms.strength.value=Math.max(0,1-hitT);
      for(const c of this.end.cast) {
        if(c.w?.model) {
          c.w.model.root.visible=t<3.15;
          if(t>=2.85 && c.w.model.fx) c.w.model.fx.uniforms.uLyFlash.value=1;
        }
      }
      this.scatter(this.stream,(o,p)=>{
        const f=hitT>0?hitT:(p.u+t*.3)%1, r=(hitT>0?2+10*hitT:2+p.r*4);
        o.position.set(r*p.x,1+4*p.v*f,r*p.z);
        o.scale.set(.08,.35,.08).multiplyScalar(hitT>0?1-hitT:.5);
      });
      st.dom.flash.style.opacity=String(.55*Math.exp(-(((t-3.05)/.16)**2)));
    } else {
      // EP52: close on the restrained Aelita, warm scans peel away, then
      // she comes down onto the floor. The subsequent Interface blackout
      // is the game's loss adaptation, not a literal episode event.
      const drain=endUnit(t/2.4);
      const black=endUnit((t-2.45)/2.9);
      const orbit=.35+.28*t;
      this.look(this.origin,Math.sin(orbit)*9,3.2+2.5*black,Math.cos(orbit)*9,1.3);
      const released=endEase((t-2.26)/.76);
      if(this.savedScy && this.drainScyFrom) {
        const root=this.savedScy.root;
        const depart=endEase((t-2.20)/1.34);
        root.visible=t<3.52;
        root.position.copy(this.drainScyFrom);
        root.position.y+=.09*Math.sin(t*3)+4.3*depart;
        root.position.z+=3.5*depart;
      }
      if(this.drainActor) {
        const {root,position,rotation,floor}=this.drainActor;
        root.visible=true;
        root.position.copy(position);
        root.position.y=lerp(this.origin.y,floor+.22,released);
        root.quaternion.copy(rotation);
        root.rotateX(-1.31*released);
        root.rotateZ(.19*released);
      }
      this.drainBands.forEach((band,i)=>{
        const scan=(t*.72+i/3)%1;
        band.position.set(this.origin.x,this.origin.y+.44+1.38*scan,this.origin.z);
        band.scale.setScalar(.62+.31*Math.sin(Math.PI*scan));
        band.material.opacity=.54*Math.sin(Math.PI*scan)*(1-released);
        band.visible=released<.96;
      });
      this.drainRing.visible=t>=2.2;
      const ringF=endUnit((t-2.2)/1.1);
      this.drainRing.scale.setScalar(.2+12*ringF);
      this.drainRing.material.opacity=Math.max(0,1-ringF);
      this.wave.visible=t>=2.3 && t<3.8;
      this.wave.scale.setScalar(.3+20*ringF);
      this.wave.material.uniforms.strength.value=Math.max(0,1-ringF);
      this.glow.material.opacity=t<2.4?.6*drain:Math.max(0,1-ringF);
      const aelita=this.end.cast[0]?.w;
      if(aelita?.model?.fx) {
        const u=aelita.model.fx.uniforms;
        u.uLyFlash.value=.48*Math.exp(-(((t-2.22)/.24)**2));
        // Keep the fallen silhouette; it disappears into the lighting
        // blackout, not by starting a second devirtualization effect.
        u.uLyReveal.value=1;
      }
      const pDown=1-endEase(black);
      const flicker=t>2.4 && t<3.0?.15*Math.sin(t*45):0;
      const mult=Math.max(.04,.04+.96*pDown+flicker);
      this.setMood(mult,mult*.92,mult*(1-.1*black),t<2.4?.28*drain:0);
      st.scene.background?.copy(this.sky).multiplyScalar(.08+.92*pDown);
      this.scatter(this.stream,(o,p)=>{
        const pull=t<2.4?(1-((p.u+t*.6)%1)):endUnit((t-2.4)/1.2);
        const r=t<2.4?(4*pull):(.5+8*pull);
        o.position.set(r*p.x,1+2.2*p.v,r*p.z);
        o.scale.set(.05,.25,.05).multiplyScalar(t<2.4?.8:Math.max(0,1-pull));
      });
      st.dom.flash.style.opacity=String(.48*Math.exp(-(((t-2.4)/.16)**2)));
    }
  }

  dispose() {
    const st=this.st;
    this.root.removeFromParent();
    disposeLyokoObject(this.root,st);
    for(const [o,vis,scale] of this.savedVis) {o.visible=vis;o.scale.copy(scale);}
    if(this.c) {
      if(this.savedMood) this.setMood(this.savedMood.x,this.savedMood.y,this.savedMood.z,this.savedMood.w);
      else this.setMood(1,1,1,0);
      if(this.c.dissolveFront) this.c.dissolveFront.value=-1;
      this.c.cinematicRooms=this.savedRooms;
    }
    for(const saved of [this.savedScy,this.drainActor]) if(saved) {
      saved.root.visible=saved.visible;
      saved.root.position.copy(saved.position);
      saved.root.quaternion.copy(saved.rotation);
    }
    if(st.scene.background) st.scene.background.copy(this.sky);
    if(st.scene.fog) st.scene.fog.density=this.fog;
    st.cam.position.copy(this.cam.position);
    st.cam.quaternion.copy(this.cam.quaternion);
    st.dom.flash.style.opacity="";
  }
}
