// Blender +Y is Three.js -Z. The order also matches LY_SECTORS and the radio IDs.
const S5_TUNNELS=[[1,0],[-1,0],[0,-1],[0,1]];
const S5_TRIP={enter:0,lift:1,exit:2};
const S5_DROP=3.45, S5_GATE=S5_DROP+1.5, S5_FLIGHT=3.35;
const S5_FORMATION=[[0,.87],[-1.38,-.55],[1.38,-.55],[-1.55,1.05],[1.55,1.05]];

class Sector5TravelSequence {
  constructor(st) {
    this.st=st;
    this.serial=0;
    this.state="SURFACE";
    this.targetSector=null;
    this.origin=[0,0,0];
    this.start=st.elapsed;
    this.started=false;
    this.makeOverlay();
  }

  get age() {return Math.max(0,this.st.elapsed-this.start);}
  get ownsClock() {return !this.st.spec && (this.st.isHost || this.st.mode===0);}
  get locked() {
    return this.loading || this.state==="SCIPIO" || this.state==="TRANSPORTER_IN" && this.age<S5_DROP+.68 ||
      this.state==="ELEVATOR_ASCENT" || this.state==="TUNNEL_OPENING" || this.state==="TUNNEL_EXIT" ||
      this.state==="SURFACE_ARRIVAL";
  }
  get canAscend() {
    const o=this.st.sector5;
    return !o || (o.defense?o.status==="VICTORY":o.downloading);
  }
  get gate() {return this.state==="TRANSPORTER_IN"?0:this.state==="ARENA_GATE_OPEN"?carthageEase(this.age/1.1):1;}
  get opening() {return this.state==="TUNNEL_OPENING"?clamp(this.age/2,0,1):this.state==="TUNNEL_EXIT"?1:0;}

  // Reconciliation carries the host's stage time, including while a spectator
  // or reconnecting player is asynchronously loading a different world.
  snapshot() {
    return {state:this.state,world:this.st.sector,targetSector:this.targetSector,serial:this.serial,
      age:Math.round(this.age*1000),started:this.started,origin:this.origin.slice()};
  }

  mount(saved) {
    const st=this.st;
    if(st.carthage) {
      this.doors=[-1,1].map(()=>({kind:"wall",minY:6,maxY:13,minZ:-22.13,maxZ:-21.58}));
      st.colliders.push(...this.doors);
    } else this.doors=null;
    if(st.webgl) this.art=new Sector5TravelFX(this);
    if(saved) this.receive(saved,true);
    else if(st.carthage && this.ownsClock && (!st.resumed || this.loading)) this.enter("TRANSPORTER_IN");
    else if(!st.carthage && this.loading && this.ownsClock) this.enter("SURFACE_ARRIVAL",st.sector);
    else if(st.carthage) {
      this.state=st.resumed?"ARENA_GATE_OPEN":"TRANSPORTER_IN";
      this.start=st.elapsed-(st.resumed?2:0);
    }
    this.pose();
  }

  receive(s,force=false) {
    if(!s || (!force && (this.ownsClock || s.serial<this.serial))) return;
    if(String(s.state||"").startsWith("WAY_TOWER_")) {
      this.serial=Math.max(this.serial,s.serial||0);
      this.state="SURFACE";
      this.targetSector=null;
      return;
    }
    if(s.world!==this.st.sector) return;
    const changed=force || s.serial!==this.serial || s.state!==this.state;
    this.started=s.started;
    this.origin=s.origin.slice();
    if(changed) this.enter(s.state,s.targetSector,s.age/1000,s.serial);
    else if(Math.abs(this.age-s.age/1000)>.12) this.start=this.st.elapsed-s.age/1000;
  }

  enter(state,target=null,age=0,serial=this.serial+1) {
    const st=this.st;
    // A delayed host packet may skip the final frame of a ride or landing.
    if((this.state==="ELEVATOR_ASCENT" && state==="TERRACE") ||
       (this.state==="SURFACE_ARRIVAL" && state==="SURFACE") ||
       (this.state==="TRANSPORTER_IN" && state==="ARENA_GATE_OPEN" && this.locked))
      this.pose(true);
    this.state=state;this.targetSector=target;this.serial=serial;this.start=st.elapsed-age;
    this.menu(false);
    this.boardedAt=null;
    if(this.locked) {
      if(st===LYOKO.state && st.box) LYOKO.clearInputs();
      st.ride=null;st.interactionHeld=false;st.actionHint="";
      if(st.carthage) {st.carthage.rider=null;st.carthage.returnAt=null;}
      for(const w of missionEntities(st)) {
        w.travelFrom=actorPosition(w);
        Object.assign(w,{carthageTrip:null,passengerOf:null,rideCarrying:null,rideFalling:false,levitation:null,liftTo:null,aiFlight:null,
          inTower:false,vx:0,vy:0,vz:0,aiSpeed:0,vehicleT:0,abilityT:0,attackT:0,shieldT:0,navRoute:null});
      }
      const viewer=st.warriors[st.meSeat];
      this.recall=state==="ELEVATOR_ASCENT" && (!viewer || !this.onCar(viewer)) ||
        state==="SCIPIO" && viewer && Math.hypot(viewer.x-this.origin[0],viewer.z-this.origin[2])>14;
      if(st.cam) this.cameraFrom=this.recall?null:st.cam.clone();
    }
    if(st.dom.touch) LYOKO.syncTouchOverlay();
    if(st.isHost && st.mode===1) st.lastPost=-Infinity;
  }

  // Survey the actual adjacent terrain. A large map can have many smaller
  // islands, so a radial threshold alone would miss most walkable edges.
  atEdge(w) {
    const st=this.st;
    if(!st.terrain || !w || w.inTower || w.y<=st.killY+2) return false;
    const floor=surfaceHeight(st.terrain,w.x,w.y+.8,w.z);
    if(floor==null || Math.abs(floor-w.y)>2.8) return false;
    for(const [dx,dz] of S5_TUNNELS) {
      const y=surfaceHeight(st.terrain,w.x+dx*3.4,w.y+1.2,w.z+dz*3.4);
      if(y==null || y<w.y-6) return true;
    }
    return false;
  }
  onCar(w) {return Math.abs(w.y-38)<.55 && Math.abs(w.x)<2.85 && Math.abs(w.z+48)<2.36;}
  onDeck(w) {
    return w && Math.abs(w.y-81.982)<1.7 && Math.abs(w.x)<12 && w.z< -54 && w.z> -81 &&
      groundHeightAt(this.st,w.x,82.2,w.z,.1,true)>80;
  }
  action(w) {
    if(this.st.mode!==1 || this.locked || !w || w.inTower || w.carthageTrip || !w.alive || w.gone) return "";
    if(this.st.sector!==4) return this.atEdge(w)?"scipio":"";
    if(this.onCar(w)) return this.canAscend?"ascent":"liftLocked";
    if(this.onDeck(w)) return "extract";
    return "";
  }
  request(kind,target=0) {
    const st=this.st,w=st.warriors[st.meSeat];
    if(st.spec || !w?.alive || this.locked) return;
    this.menu(false);
    if(this.ownsClock) this.accept(w,w,kind,target);
    else queueEv(st,{k:"sector_trip",by:w.seat,tgt:255,v1:kind,v2:target,a:w.x,b:w.y,c:w.z});
  }
  accept(w,p,kind,target) {
    const st=this.st;
    if(st.mode!==1 || !this.ownsClock || this.locked || st.matchOver || !w?.alive || w.gone || !p ||
       w.inTower || w.carthageTrip || missionControlsWarrior(st,w) ||
       (p!==w && (p.char_id!==w.charId || !(p.flags&FLAG_ALIVE) || (p.flags&FLAG_INTERIOR)))) return;
    if(kind===S5_TRIP.enter && this.state==="SURFACE" && this.atEdge(p) &&
       !missionEntities(st).some(a=>a.corrupt || missionControlsWarrior(st,a))) {
      this.origin=[p.x,p.y,p.z];
      this.started=false;
      this.enter("SCIPIO",4);
    } else if(kind===S5_TRIP.lift && st.carthage && this.canAscend && this.onCar(p) && st.carthage.lift.maxY===38) {
      this.enter("ELEVATOR_ASCENT");
    } else if(kind===S5_TRIP.exit && st.carthage && this.onDeck(p) && S5_TUNNELS[target]) {
      this.enter("TUNNEL_OPENING",target);
    }
  }

  tick() {
    const st=this.st,t=this.age,host=this.ownsClock;
    if(this.loading || st.matchOver) return;
    if(host) {
      if(this.state==="SCIPIO" && t>=1.35) return this.changeWorld(4);
      if(this.state==="TRANSPORTER_IN" && t>=S5_GATE) this.enter("ARENA_GATE_OPEN",null,t-S5_GATE);
      else if(this.state==="ELEVATOR_ASCENT" && t>=4.65) this.enter("TERRACE");
      else if(this.state==="TUNNEL_OPENING" && t>=2) this.enter("TUNNEL_EXIT",this.targetSector,t-2);
      else if(this.state==="TUNNEL_EXIT" && t>=S5_FLIGHT) return this.changeWorld(this.targetSector);
      else if(this.state==="SURFACE_ARRIVAL" && t>=2.2) this.enter("SURFACE");
    }
    this.pose();
    if(!host || this.locked || !st.carthage) return;
    const live=st.warriors.filter(w=>w.alive && !w.gone && !["gone","left"].includes(st.room?.st?.[w.addr]));
    if(st.sector5 && !this.started && live.some(w=>(w.z< -22.05 && w.y<55) || w.y<0))
      st.sector5.startMatch();
    if(!live.some(w=>this.onCar(w))) this.holdBoard=false;
    if(!this.holdBoard && st.mode===1 && this.canAscend && st.carthage.lift.maxY===38 && live.length &&
        live.every(w=>this.onCar(w) && !w.carthageTrip && !w.inTower)) {
      this.boardedAt??=st.elapsed;
      if(st.elapsed-this.boardedAt>.5) this.accept(live[0],live[0],S5_TRIP.lift,0);
    } else this.boardedAt=null;
  }

  pose(settle=false) {
    const st=this.st,t=settle?5:this.age,c=st.carthage;
    if(this.doors) this.doors.forEach((b,i)=>{
      b.minX=(i?0:-2.6)+(i?1:-1)*this.gate*2.75;b.maxX=b.minX+2.6;
    });
    if((!settle && !this.locked) || this.loading) return;
    const team=missionEntities(st).filter(w=>w.alive && !w.gone);
    const up=this.state==="ELEVATOR_ASCENT";
    if(up) setCarthageLift(c,lerp(38,81.982,carthageEase((t-.58)/3.05)));
    for(const w of team) {
      const [dx,dz]=S5_FORMATION[w.seat]||[0,0],from=w.travelFrom||w;
      const single=team.length===1, x=single?0:dx,z=single?0:dz;
      // Old movement packets must not pull passengers back off the platform.
      Object.assign(w,{remote:null,vx:0,vy:0,vz:0,grounded:true,flags:FLAG_ALIVE|FLAG_GROUNDED,yaw:0,pitch:0,facing:Math.PI});
      if(this.state==="SCIPIO") {
        const nearby=Math.hypot(from.x-this.origin[0],from.z-this.origin[2])<14;
        const k=nearby?carthageEase((t-.25)/.64):1;
        w.x=lerp(from.x,this.origin[0]+x,k);w.y=lerp(from.y,this.origin[1]+.9,k);w.z=lerp(from.z,this.origin[2]+z,k);
      } else if(this.state==="TRANSPORTER_IN") {
        const drop=clamp((t-1.25)/2.2,0,1);
        w.x=x;w.z=z;w.y=6+11.75*(1-drop)**2+.85*(1-carthageEase((t-S5_DROP+.09)/.38));
        w.grounded=t>=S5_DROP+.29;
      } else if(up) {
        const local=Math.abs(from.y-38)<2 && Math.hypot(from.x,from.z+48)<4;
        const k=carthageEase(t/.55),off=carthageEase((t-3.63)/.72);
        w.x=lerp(local?from.x:x,x,k);w.y=c.lift.maxY;
        w.z=lerp(local?from.z:-48+z,-48+z,k)-off*5.25;
      } else if(this.state==="TUNNEL_OPENING" || this.state==="TUNNEL_EXIT") {
        const [u,v]=S5_TUNNELS[this.targetSector];
        const f=this.state==="TUNNEL_EXIT"?clamp(t/S5_FLIGHT,0,1):0;
        const distance=111.8+188.2*(.24*f+.76*f*f)+z*1.7-
          (this.state==="TUNNEL_OPENING"?3.4*(1-carthageEase((t-1.42)/.58)):0);
        w.x=u*distance-v*x*1.94;w.z=v*distance+u*x*1.94;w.y=-1.1+(w.seat>2?2:0);
        w.yaw=Math.atan2(-u,-v);w.facing=Math.atan2(u,v);w.grounded=false;
        w.flags=FLAG_ALIVE;
        if(OWN_VEHICLE[w.charId]!=null) {
          w.vehicleKind=OWN_VEHICLE[w.charId];w.vehicleT=1;w.vehicleHp=VEHICLE_MAX_HP;w.flags|=FLAG_VEHICLE;
        } else {w.abilityT=1;w.flags|=FLAG_ABILITY;}
      } else if(this.state==="SURFACE_ARRIVAL") {
        const pad=st.spawnPads[w.seat]||w.travelFrom||st.spawnPads[0];
        Object.assign(w,pad);w.y+=12*(1-clamp(t/1.65,0,1))**2;w.facing=w.yaw+Math.PI;
      }
    }
  }


  async changeWorld(sector,packet) {
    const st=this.st;
    if(this.loading || sector===st.sector) return;
    this.loading=true;
    st.worldReady=false;
    st.pendingMonSync=packet||null;
    this.flash(1);
    try {
      await openLyokoWorld(st,{},sector);
      if(st!==LYOKO.state) return;
      this.loading=false;
      this.pose();
      st.lastFrame=performance.now();
      st.lastPost=-Infinity;
    } catch(error) {
      if(st!==LYOKO.state) return;
      this.loading=false;
      console.warn("[Sector 5] Travel load failed",error);
      this.flash(0);
      if(st.sector!==sector) {
        st.worldReady=true;
        st.pendingMonSync=null;
        this.enter(st.carthage?"TERRACE":"SURFACE",null,0,this.serial);
        for(const w of missionEntities(st)) {
          const dest=st.carthage?{x:0,y:81.982,z:-61}:st.spawnPads[w.seat]||st.spawnPads[0];
          Object.assign(w,dest,{vehicleT:0,abilityT:0,flags:FLAG_ALIVE|FLAG_GROUNDED});
        }
      }
      if(st.dom.banner) {
        st.dom.banner.hidden=false;
        st.dom.banner.textContent=st.worldReady?"Sector transfer failed. Try again.":"Reopen the mission to reconnect.";
      }
    }
  }

  // Keep the renderer, player models, score, roster and radio clock. Only
  // retire the previous sector once all replacement assets are available.
  replaceWorld(sector) {
    const st=this.st;
    this.roster=st.mission?.roster;
    this.art=null;
    for(const m of st.monsters) removeMonsterModel(st,m);
    for(const group of [st.projectiles,st.fxPulses,st.voxels])
      for(const item of group||[]) item.mesh?.removeFromParent();
    for(const obj of [st.exterior,st.interior]) {
      if(obj) {obj.removeFromParent();disposeLyokoObject(obj,st);}
    }
    for(const d of st.worldResources||[]) d.dispose();
    st.disposables=st.disposables?.filter(d=>!st.worldResources?.includes(d))||[];
    for(const w of st.orphans||[]) disposeEntityModel(st,w);
    Object.assign(st,{sector,sector5:null,carthage:null,terrain:null,layout:null,layoutIndex:null,
      carthageNav:null,warriorNav:null,seaMat:null,footprint:null,scyArt:null,ride:null,
      towerMesh:null,towerArt:[],interior:null,exterior:null,director:null,monsters:[],projectiles:[],
      fxPulses:[],voxels:[],pendingCasts:null,wave:1,noticeState:null,actionHint:"",interaction:"",
      camFrom:null,captureView:null,heldCam:0,terminalCam:0,outEvents:[],deactivated:!!st.freeRoam});
    for(const w of st.warriors) {
      Object.assign(w,{remote:null,vehicleT:0,abilityT:0,vehicleHp:0,capture:null,passengerOf:null,rideCarrying:null,rideFalling:false,
        inTower:false,missionPosition:null,carthageTrip:null,navRoute:null,brain:null,corrupt:false});
    }
    const sec=LY_SECTORS[sector];
    if(st.scene) {
      const [hemi,sun,rim]=st.worldLights;
      hemi.color.setHex(sec.hemiSky);hemi.groundColor.setHex(sec.hemiGround);
      sun.color.setHex(sec.sunCol);sun.intensity=sec.sunInt;
      const [x,y,z]=sec.sunDir;
      sun.position.set(54*x,54*y,54*z);rim.position.set(-38*x,22,-38*z);rim.color.setHex(sec.edge);
      st.scene.background.setHex(sec.horizon);st.scene.fog.color.setHex(sec.fog);st.scene.fog.density=sec.fogDensity;
    }
    if(st.dom.sector5) st.dom.sector5.hidden=true;
    if(st.dom.topPill) st.dom.topPill.classList.remove("s5-urgent");
    if(st.dom.sectorName) st.dom.sectorName.textContent=sec.name;
    this.started=false;
  }

  makeOverlay() {
    const st=this.st;
    if(!st.dom?.roomEl) return;
    const el=document.createElement("div");
    el.className="ly-transit";
    el.innerHTML='<div class="ly-warp"></div><div class="ly-flight" hidden aria-live="polite"></div>'+
      '<div class="ly-exits" hidden role="dialog" aria-label="Data Tunnel destination">'+
      '<h3>Choose a Data Tunnel</h3><p>Extracting now ends the unfinished objective for everyone.</p>'+
      ["＋X","−X","＋Y","−Y"].map((axis,i)=>
        '<button type="button" data-way="'+i+'"><b>'+(i+1)+'</b>'+LY_SECTORS[i].name+'<small>'+axis+'</small></button>').join("")+
      '<button type="button" data-finish hidden>End mission</button><button type="button" data-close>Cancel</button></div>';
    st.dom.roomEl.append(el);
    this.warp=el.children[0];this.label=el.children[1];this.panel=el.children[2];
    this.panel.onclick=e=>{
      const b=e.target.closest("button");
      if(!b) return;
      if(b.hasAttribute("data-way")) this.request(S5_TRIP.exit,+b.dataset.way);
      else if(b.hasAttribute("data-finish") && st.isHost && st.sector5?.status==="VICTORY") {
        this.menu(false);
        finishMatch(st,"Lyoko Warriors",st.sector5.reason);
      } else this.menu(false);
    };
  }

  menu(show) {
    if(!this.panel) return;
    this.panel.hidden=!show;
    if(show) {
      this.panel.querySelector("p").hidden=this.st.sector5?.status!=="ACTIVE";
      this.panel.querySelector("[data-finish]").hidden=!this.st.isHost||this.st.sector5?.status!=="VICTORY";
      if(document.pointerLockElement===this.st.cv) document.exitPointerLock?.();
      LYOKO.clearInputs();
    }
  }

  key(k) {
    if(this.panel && !this.panel.hidden) {
      if(/^[1-4]$/.test(k)) this.request(S5_TRIP.exit,Number(k)-1);
      if(k==="escape" || k==="f") this.menu(false);
      return true;
    }
    return this.locked && k!=="escape";
  }
  flash(k) {
    if(this.warp) this.warp.style.opacity=clamp(k,0,1);
  }
  display() {
    const st=this.st,t=this.age;
    if(this.panel && !this.panel.hidden && !this.onDeck(st.warriors[st.meSeat])) this.menu(false);
    const target=LY_SECTORS[this.targetSector]?.name;
    const name={SCIPIO:"SCIPIO",TRANSPORTER_IN:"SCIPIO  /  Arena",ELEVATOR_ASCENT:"Celestial Interface",
      TUNNEL_OPENING:"Opening  /  "+target,TUNNEL_EXIT:target,SURFACE_ARRIVAL:target}[this.state];
    if(this.label) {
      this.label.hidden=!this.locked;
      if(this.label.textContent!==name && name) this.label.textContent=name;
      st.dom.roomEl.classList.toggle("is-travelling",!!this.locked);
    }
    let flash=0;
    if(this.state==="SCIPIO") flash=carthageEase((t-.85)/.45);
    if(this.recall) flash+=1-carthageEase(t/.46);
    if(this.state==="TRANSPORTER_IN") flash=(st.sector===4 && this.serial>1?1-carthageEase(t/.48):0)+
      .88*Math.exp(-(((t-1.05)/.16)**2))+.36*Math.exp(-(((t-S5_DROP)/.13)**2));
    if(this.state==="TUNNEL_OPENING") flash=.9*(1-carthageEase(t/.34))+carthageEase((t-1.77)/.23);
    if(this.state==="TUNNEL_EXIT") flash=1-carthageEase(t/.3)+carthageEase((t-S5_FLIGHT+.48)/.42);
    if(this.state==="SURFACE_ARRIVAL") flash=1-carthageEase(t/.65);
    this.flash(this.loading?1:flash);
    if(st.dom.touch && this.wasLocked!==this.locked) LYOKO.syncTouchOverlay();
    this.wasLocked=this.locked;
    this.art?.update();
  }

  debug(stage,target=0) {
    const st=this.st;
    if(!this.ownsClock || !st.worldReady || st.matchOver || !Number.isInteger(target) || !S5_TUNNELS[target]) return false;
    if(stage==="TRANSPORTER") {
      if(st.carthage) this.enter("TRANSPORTER_IN");
      else {
        const w=st.warriors[st.meSeat];
        this.origin=[w.x,w.y,w.z];
        this.enter("SCIPIO",4);
      }
    } else if(st.carthage && stage==="ELEVATOR") this.enter("ELEVATOR_ASCENT");
    else if(st.carthage && stage==="TUNNEL") this.enter("TUNNEL_OPENING",target);
    else return false;
    return true;
  }
}

window.playSector5Stage=(stage,target)=>LYOKO.state?.travel?.debug(stage,target)??false;
