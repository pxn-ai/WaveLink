"use strict";

// One instance per co-op round. All cues are sampled from the reliable result's
// host-clock timestamp, including after an asynchronous load or a suspended tab.
const LY_END_WIN="ENDING_CODE_LYOKO", LY_END_LOSS="ENDING_CODE_XANA";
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
    // Centimetres, in explicit detonation / camera order. Convert the separate
    // interior coordinate space back to the tower's exterior before the fall.
    const actors=ending===LY_END_WIN ? st.monsters.filter(m=>m.alive).sort((a,b)=>a.id-b.id)
      : st.warriors.filter(w=>w.alive && !w.gone).sort((a,b)=>Number(!!a.corrupt)-Number(!!b.corrupt));
    res.actors=actors.map(w=>{
      const site=w.inTower && st.towers[w.towerIndex||0];
      const {x,y,z}=site?{x:site.x,y:site.y+2,z:site.z+4}:w;
      return [w.id??w.seat,w.type??w.charId,...[x,y,z].map(v=>Math.round(v*100))];
    });
    try {
      const reply=await postLocalState(st,res);
      if(!reply.ok) throw Error("Round changed");
      if(!this.result && LYOKO.state===st) await GC.load();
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
    this.win=res.ending===LY_END_WIN;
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
      st.seaMat.uniforms.uTime.value=time;
      for(const tower of st.towerArt) tower.auraMat.uniforms.uTime.value=time;
    }
    if(this.win) this.victory(t);
    else this.defeat(t);
    if(t>=this.duration) this.modal();
  }

  prepare() {
    const st=this.st;
    this.site=st.towers[this.win?0:1];
    this.radius=-1;
    this.cast=[];
    this.duration=9;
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
    for(const list of [st.projectiles,st.fxPulses,st.voxels]) {
      for(const item of list||[]) item.mesh?.removeFromParent();
      if(list) list.length=0;
    }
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
    modal.innerHTML=`<div class="box ${this.win?"won":"lost"}">
      <div class="ly-verdict">CODE: ${this.win?"LYOKO":"X.A.N.A."}</div>
      <h3 id="lyResultTitle">${this.win?"Victory":"Game Over"}</h3>
      <strong>${this.win?"Tower deactivated":"Sector Destroyed"}</strong>
      <p class="sub">${st.isHost?(this.win?"Explore together without enemies or mission timers.":"The Way Tower has been deleted."):"Waiting for the host to choose."}</p>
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
    if(st.worldReady) {
      for(const m of st.monsters) {m.alive=false;removeMonsterModel(st,m);}
      st.monsters=[];
      for(const w of st.orphans) disposeEntityModel(st,w);
      st.orphans=[];st.orphanRemoval=[];
      Object.assign(st.mission,{phase:LY_PHASE.clear,target:255,converted:[],code:0,arrived:false});
      for(const w of missionEntities(st)) {
        if(!w.alive || w.gone || w.corrupt || w.capture || w.recoverHold) {
          Object.assign(w,st.spawnPads[w.seat%st.spawnPads.length],{hp:100,alive:true,gone:false,
            inTower:false,vx:0,vy:0,vz:0,vehicleT:0,flags:FLAG_ALIVE|FLAG_GROUNDED});
          if(w.disposed) {w.disposed=false;loadEntityModel(st,w);}
        }
        Object.assign(w,{corrupt:false,capture:null,recoverHold:false,missionPosition:null,passengerOf:null,rideCarrying:null,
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

// These exercise the same authoritative finish, radio delivery and reset as a
// terminal. A guest, spectator, travel transition or non-surface room cannot end it.
window.playEnding=code=>{
  const st=LYOKO.state;
  if(!st?.ending || !st.isHost || st.spec || !st.worldReady || !st.terrain || st.matchOver ||
     st.freeRoam || st.travel?.locked || !["CODE_LYOKO","CODE_XANA"].includes(code)) return false;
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
    this.fog=st.scene.fog.density;
    this.cam=st.cam.clone();
    this.red=new T.Color(ending.win?0xff2a3c:0xff1e2d);
    this.blue=new T.Color(0x38b6ff);
    this.saved=[];
    this.variants=new Map();
    this.random=mulberry32(st.seed^0x14a7);
    this.dummy=new T.Object3D();
    this.tower=st.towerArt[ending.win?0:1];
    this.uniforms=this.tower.auraMat.uniforms;
    this.initial=this.uniforms.uColor.value.clone();
    this.glow=makeGlowSprite(ending.win?0xbaffff:0xff1e2d,16);
    this.wave=this.shockwave(ending.win);
    this.root.add(this.glow,this.wave);
    this.column=this.particles(128,ending.win?0x8dfbff:0xff1e2d);
    if(ending.win) {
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
            vec3 tint=mix(vec3(3.,.014,.06),vec3(.15,2.,3.),grid);
            outgoingLight=mix(outgoingLight,tint,1.-smoothstep(.4,1.8,d));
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
    st.scene.background.copy(this.sky).multiplyScalar(1-.91*endEase(u));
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
    st.dom.flash.style.opacity=String(endEase((f-.75)/.25));
  }

  dispose() {
    const st=this.st;
    this.root.removeFromParent();
    this.root.traverse(o=>{if(o.isInstancedMesh) o.dispose();});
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
