// Blender +Y is Three.js -Z. The order also matches LY_SECTORS and the radio IDs.
const S5_TUNNELS=[[1,0],[-1,0],[0,-1],[0,1]];
const S5_TRIP={enter:0,lift:1,exit:2};
const S5_DROP=3.45, S5_GATE=S5_DROP+1.5, S5_FLIGHT=3.35;
const S5_FORMATION=[[0,.87],[-1.38,-.55],[1.38,-.55],[-1.55,1.05],[1.55,1.05]];

// One host stage and its age drive all four shots; no extra wire state.
const S5_ESCAPE_BOARD=1.65, S5_ESCAPE_CLEAR=2.62, S5_ESCAPE_DIVE=3.02, S5_ESCAPE_OPEN=5.22;
const S5_ESCAPE_DECK=81.982;
function s5EscapeBeat(t) {
  return t<S5_ESCAPE_BOARD?"BOARD":t<S5_ESCAPE_CLEAR?"CLEAR":t<S5_ESCAPE_DIVE?"HOLD":"DIVE";
}
function s5EscapeDeck(lane=0,trail=0) {
  return {x:lane*2.65,y:S5_ESCAPE_DECK,z:-68+trail*3.9};
}
// Arc from the terrace up and over the sphere, fighting neither its geometry
// nor the network simulation, then meet the clear mouth on its actual axis.
function s5EscapeDive(target,t,lane=0,trail=0,upper=false) {
  const [dx,dz]=S5_TUNNELS[target],start=s5EscapeDeck();
  const u=clamp((t-S5_ESCAPE_DIVE)/(S5_ESCAPE_OPEN-S5_ESCAPE_DIVE),0,1);
  const k=u*u*(2.1-1.1*u);
  const x=dx*k,y=lerp(start.y+.20,-1.1,k),z=lerp(start.z,dz*111.8,k);
  const radialX=x*111.8, norm=Math.hypot(radialX,y,z);
  const radius=lerp(Math.hypot(start.y+.20,start.z),Math.hypot(111.8,1.1),k)+43*Math.sin(Math.PI*k);
  const fade=carthageEase(k/.24), depth=trail*1.7;
  const ox=lerp(lane*2.65,-dz*lane*1.94+dx*depth,fade);
  const oz=lerp(trail*3.9,dx*lane*1.94+dz*depth,fade);
  return {x:radialX*radius/norm+ox,y:y*radius/norm+(upper?2*fade:0),z:z*radius/norm+oz,
    pitch:.50*Math.sin(Math.PI*k),heading:fade*Math.atan2(-dx,-dz)};
}
function s5EscapeFlight(t,lane=0,trail=0,upper=false) {
  const u=clamp(t/S5_FLIGHT,0,1);
  return {
    distance:111.8+188.2*(.24*u+.76*u*u)+trail*1.7,
    lateral:lane*(1.94+.32*Math.sin(u*Math.PI))+.55*Math.sin(u*Math.PI)*Math.sin(u*Math.PI*2),
    y:-1.1+(upper?2:0)+.63*Math.sin(u*Math.PI*2),
    pitch:-.14*Math.sin(u*Math.PI*2),
    heading:Math.atan2(-.14*Math.sin(u*Math.PI*2),1),
  };
}
// The whole team comes through one aperture before peeling toward its pads.
function s5SkyGate(st) {
  const pad=st.spawnPads[0],yaw=pad.yaw||0;
  const y=Math.max(...st.spawnPads.map(p=>p.y))+26;
  return {x:pad.x+Math.sin(yaw)*9,y,z:pad.z+Math.cos(yaw)*9,yaw};
}
function s5SkyApproach(pad,gate,t,seat=0) {
  const u=clamp(t/1.65,0,1),fan=carthageEase((u-.12)/.63);
  const drop=clamp((u-.08)/.92,0,1),[lane,trail]=S5_FORMATION[seat]||[0,0];
  const sn=Math.sin(gate.yaw),cs=Math.cos(gate.yaw),out=3.7*carthageEase(u/.28)+trail*.75;
  return {
    x:lerp(gate.x+cs*lane*.83-sn*out,pad.x,fan),
    y:lerp(pad.y,gate.y+trail*.64,(1-drop)**2),
    z:lerp(gate.z-sn*lane*.83-cs*out,pad.z,fan),
    pitch:.38*Math.sin(Math.PI*u),grounded:u>=1
  };
}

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
  get opening() {return this.state==="TUNNEL_OPENING"?carthageEase((this.age-S5_ESCAPE_BOARD)/(S5_ESCAPE_CLEAR-S5_ESCAPE_BOARD)):this.state==="TUNNEL_EXIT"?1:0;}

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
    if(!canTravelBetweenLyokoSectors(this.st) && ["SCIPIO","TUNNEL_OPENING","TUNNEL_EXIT","SURFACE_ARRIVAL"].includes(s.state)) return;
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
    const backToTerrace=state==="TERRACE" && ["TUNNEL_OPENING","TUNNEL_EXIT"].includes(this.state);
    // A delayed host packet may skip the final frame of a ride or landing.
    if((this.state==="ELEVATOR_ASCENT" && state==="TERRACE") ||
       (this.state==="SURFACE_ARRIVAL" && state==="SURFACE") ||
       (this.state==="TRANSPORTER_IN" && state==="ARENA_GATE_OPEN" && this.locked))
      this.pose(true);
    this.state=state;this.targetSector=target;this.serial=serial;this.start=st.elapsed-age;
    this.menu(false);
    this.boardedAt=null;
    if(backToTerrace) this.restoreAfterAbort(true);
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
    const mayTravel=canTravelBetweenLyokoSectors(this.st);
    if(this.st.sector!==4) return mayTravel && this.atEdge(w)?"scipio":"";
    if(this.onCar(w)) return this.canAscend?"ascent":"liftLocked";
    if(mayTravel && this.onDeck(w)) return "extract";
    return "";
  }
  request(kind,target=0) {
    const st=this.st,w=st.warriors[st.meSeat];
    if(st.spec || !w?.alive || this.locked || (kind!==S5_TRIP.lift && !canTravelBetweenLyokoSectors(st))) return;
    this.menu(false);
    if(this.ownsClock) this.accept(w,w,kind,target);
    else queueEv(st,{k:"sector_trip",by:w.seat,tgt:255,v1:kind,v2:target,a:w.x,b:w.y,c:w.z});
  }
  accept(w,p,kind,target) {
    const st=this.st;
    if(st.mode!==1 || !this.ownsClock || this.locked || st.matchOver || !w?.alive || w.gone || !p ||
       w.inTower || w.carthageTrip || missionControlsWarrior(st,w) ||
       (p!==w && (p.char_id!==w.charId || !(p.flags&FLAG_ALIVE) || (p.flags&FLAG_INTERIOR)))) return;
    if(kind===S5_TRIP.enter && canTravelBetweenLyokoSectors(st) && this.state==="SURFACE" && this.atEdge(p) &&
       !missionEntities(st).some(a=>a.corrupt || missionControlsWarrior(st,a))) {
      this.origin=[p.x,p.y,p.z];
      this.started=false;
      this.enter("SCIPIO",4);
    } else if(kind===S5_TRIP.lift && st.carthage && this.canAscend && this.onCar(p) && st.carthage.lift.maxY===38) {
      this.enter("ELEVATOR_ASCENT");
    } else if(kind===S5_TRIP.exit && canTravelBetweenLyokoSectors(st) && st.carthage && this.onDeck(p) && S5_TUNNELS[target]) {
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
      else if(this.state==="TUNNEL_OPENING" && t>=S5_ESCAPE_OPEN) this.enter("TUNNEL_EXIT",this.targetSector,t-S5_ESCAPE_OPEN);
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
    const tunnel=this.state==="TUNNEL_OPENING" || this.state==="TUNNEL_EXIT";
    const arriving=this.state==="SURFACE_ARRIVAL";
    const escaping=tunnel || arriving;
    const skyGate=arriving?s5SkyGate(st):null;
    const aelita=escaping && team.find(w=>w.charId===1 && !w.corrupt);
    const pilot=aelita && (team.find(w=>w.charId===2 && !w.corrupt)
      || team.find(w=>OWN_VEHICLE[w.charId]!=null && !w.corrupt));
    const up=this.state==="ELEVATOR_ASCENT";
    if(up) setCarthageLift(c,lerp(38,81.982,carthageEase((t-.58)/3.05)));
    for(const w of team) {
      const [dx,dz]=S5_FORMATION[w.seat]||[0,0],from=w.travelFrom||w;
      const single=team.length===1, x=single?0:dx,z=single?0:dz;
      // Old movement packets must not pull passengers back off the platform.
      Object.assign(w,{remote:null,vx:0,vy:0,vz:0,grounded:true,flags:FLAG_ALIVE|FLAG_GROUNDED,yaw:0,pitch:0,wayDivePitch:0,escapeBank:0,escapeMountOffset:null,escapePassenger:null,facing:Math.PI});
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
      } else if(tunnel) {
        const [u,v]=S5_TUNNELS[this.targetSector],own=OWN_VEHICLE[w.charId]!=null;
        if(this.state==="TUNNEL_OPENING" && t<S5_ESCAPE_DIVE) {
          const [px,pz]=S5_FORMATION[pilot?.seat]||[0,0];
          const deck=s5EscapeDeck(x,z);
          const seat=w===aelita && pilot?s5EscapeDeck(px,pz):deck;
          const back=w===aelita && pilot ? .71 : 0;
          const normalStart=this.onDeck(from);
          const walk=carthageEase((t-.12)/.94), hop=clamp((t-.82)/.50,0,1);
          w.x=lerp(normalStart?from.x:deck.x+(w.seat%2?1:-1)*1.65,seat.x,walk);
          w.z=lerp(normalStart?from.z:deck.z+2.2,seat.z+back,walk);
          w.y=lerp(normalStart?from.y:deck.y,deck.y,walk)+.56*Math.sin(Math.PI*hop);
          w.vz=walk>0 && walk<1?-3.8:0;
          w.grounded=hop<=0 || hop>=1;
          if(!w.grounded) w.flags&=~FLAG_GROUNDED;
          const docked=t>=1.34;
          this.escapeRide(w,docked && own);
          if(own && t>.27 && !docked) w.escapeMountOffset={x:deck.x-w.x,y:deck.y-w.y,z:deck.z-w.z,
            scale:.08+.92*carthageEase((t-.27)/.33)};
          if(t>=1.34) {
            w.y+=.20*carthageEase((t-1.34)/.22);
            if(!own && !pilot) this.escapeRide(w,true);
          }
        } else {
          if(this.state==="TUNNEL_OPENING") {
            const p=s5EscapeDive(this.targetSector,t,x,z,w.seat>2);
            Object.assign(w,{x:p.x,y:p.y,z:p.z,pitch:p.pitch,yaw:p.heading});
            w.escapeBank=.22*Math.sin(Math.PI*clamp((t-S5_ESCAPE_DIVE)/(S5_ESCAPE_OPEN-S5_ESCAPE_DIVE),0,1));
          } else {
            const p=s5EscapeFlight(t,x,z,w.seat>2);
            w.x=u*p.distance-v*p.lateral;w.z=v*p.distance+u*p.lateral;w.y=p.y;
            w.yaw=Math.atan2(-u,-v)+p.heading;w.pitch=p.pitch;
            w.escapeBank=.18*Math.sin(Math.PI*2*t/S5_FLIGHT);
          }
          w.facing=w.yaw+Math.PI;w.wayDivePitch=w.pitch;w.grounded=false;w.flags=FLAG_ALIVE;
          this.escapeRide(w,w!==aelita || !pilot);
        }
      } else if(this.state==="SURFACE_ARRIVAL") {
        const pad=st.spawnPads[w.seat]||w.travelFrom||st.spawnPads[0];
        const p=s5SkyApproach(pad,skyGate,t,w.seat);
        Object.assign(w,pad,{x:p.x,y:p.y,z:p.z,grounded:p.grounded,wayDivePitch:p.pitch});
        w.facing=w.yaw+Math.PI;
        w.flags=FLAG_ALIVE|(p.grounded?FLAG_GROUNDED:0);
        this.escapeRide(w,!p.grounded && (w!==aelita || !pilot));
      }
    }
    // Display-only passenger. It uses the production pose and socket but
    // never creates a gameplay ride, detaches a pickup or sends an offer.
    if(pilot && pilot.vehicleT && (this.state!=="TUNNEL_OPENING" || t>=1.34)) {
      const seat=rideSocket(pilot);
      if(seat) {
        const blend=this.state==="SURFACE_ARRIVAL" ? carthageEase((t-1.08)/.57) : 0;
        if(blend<1) {
          aelita.escapePassenger={driver:pilot,blend,from:{x:aelita.x,y:aelita.y,z:aelita.z}};
          aelita.x=lerp(seat.x,aelita.x,blend);aelita.y=lerp(seat.y,aelita.y,blend);aelita.z=lerp(seat.z,aelita.z,blend);
          aelita.facing=seat.facing;aelita.yaw=seat.yaw;aelita.wayDivePitch=pilot.wayDivePitch;
          aelita.grounded=false;aelita.flags&=~FLAG_GROUNDED;
        }
      }
    }
  }


  escapeRide(w,on) {
    // These are cinematic-only mounts: no pickup slot is consumed and no
    // parked hull is left when the party lands on the mission's spawn pads.
    w.vehicleT=0;w.abilityT=0;
    if(!on) return;
    if(OWN_VEHICLE[w.charId]!=null) {
      w.vehicleKind=OWN_VEHICLE[w.charId];w.vehicleT=1;
      if(!(w.vehicleHp>0)) w.vehicleHp=VEHICLE_MAX_HP;
      w.flags|=FLAG_VEHICLE;
    } else {w.abilityT=1;w.flags|=FLAG_ABILITY;}
  }

  async changeWorld(sector,packet) {
    const st=this.st;
    if(this.loading || sector===st.sector || !canTravelBetweenLyokoSectors(st)) return;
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
        // A cancellation is a newer stage, so a delayed flight snapshot
        // cannot restart the aborted take on another station.
        this.enter(st.carthage?"TERRACE":"SURFACE");
        if(!st.carthage) this.restoreAfterAbort(false);
      }
      if(st.dom.banner) {
        st.dom.banner.hidden=false;
        st.dom.banner.textContent=st.worldReady?"Sector transfer failed. Try again.":"Reopen the mission to reconnect.";
      }
    }
  }

  restoreAfterAbort(onTerrace) {
    const st=this.st;
    for(const w of missionEntities(st)) {
      Object.assign(w,{escapePassenger:null,escapeMountOffset:null,escapeBank:0,wayDivePitch:0});
      if(!w.alive || w.gone) continue;
      const [lane,trail]=S5_FORMATION[w.seat]||[0,0];
      const dest=onTerrace?s5EscapeDeck(lane,trail):st.spawnPads[w.seat]||st.spawnPads[0];
      Object.assign(w,dest,{grounded:true,remote:null,vx:0,vy:0,vz:0,vehicleT:0,abilityT:0,
        flags:FLAG_ALIVE|FLAG_GROUNDED});
    }
  }

  // Keep the renderer, player models, score, roster and radio clock. Only
  // retire the previous sector once all replacement assets are available.
  replaceWorld(sector) {
    const st=this.st;
    this.roster=st.mission?.roster;
    this.art=null;
    for(const m of st.monsters) removeMonsterModel(st,m);
    clearLyokoCombatEffects(st);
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
      '<h3>Choose a Data Tunnel</h3>'+
      ["＋X","−X","＋Y","−Y"].map((axis,i)=>
        '<button type="button" data-way="'+i+'"><b>'+(i+1)+'</b>'+LY_SECTORS[i].name+'<small>'+axis+'</small></button>').join("")+
      '<button type="button" data-close>Cancel</button></div>';
    st.dom.roomEl.append(el);
    this.warp=el.children[0];this.label=el.children[1];this.panel=el.children[2];
    this.panel.onclick=e=>{
      const b=e.target.closest("button");
      if(!b) return;
      if(b.hasAttribute("data-way")) this.request(S5_TRIP.exit,+b.dataset.way);
      else this.menu(false);
    };
  }

  menu(show) {
    if(!this.panel) return;
    show=show && canTravelBetweenLyokoSectors(this.st);
    this.panel.hidden=!show;
    if(show) {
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
      TUNNEL_OPENING:({BOARD:"Board vehicles",CLEAR:"Clearing data flow",HOLD:"Tunnel clear",DIVE:"Dive"})[s5EscapeBeat(t)]+"  /  "+target,TUNNEL_EXIT:target,SURFACE_ARRIVAL:target}[this.state];
    if(this.label) {
      this.label.hidden=!this.locked;
      if(this.label.textContent!==name && name) this.label.textContent=name;
      st.dom.roomEl.classList.toggle("is-travelling",!!this.locked);
    }
    let flash=0;
    if(this.state==="SCIPIO") flash=carthageEase((t-.85)/.45);
    if(this.recall) flash+=1-carthageEase(t/.46);
    if(this.state==="TRANSPORTER_IN") flash=(st.sector===4 && this.serial>1?1-carthageEase(t/.48):0)+
      .15*Math.exp(-(((t-1.05)/.18)**2))+.19*Math.exp(-(((t-S5_DROP)/.13)**2));
    if(this.state==="TUNNEL_OPENING") flash=.08*(1-carthageEase(t/.34));
    if(this.state==="TUNNEL_EXIT") flash=carthageEase((t-S5_FLIGHT+.33)/.3);
    if(this.state==="SURFACE_ARRIVAL") flash=.48*(1-carthageEase(t/.47));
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
        if(!canTravelBetweenLyokoSectors(st)) return false;
        const w=st.warriors[st.meSeat];
        if(!w?.alive) return false;
        this.origin=[w.x,w.y,w.z];
        this.enter("SCIPIO",4);
      }
    } else if(st.carthage && stage==="ELEVATOR") this.enter("ELEVATOR_ASCENT");
    else if(st.carthage && stage==="TUNNEL" && canTravelBetweenLyokoSectors(st)) this.enter("TUNNEL_OPENING",target);
    else return false;
    return true;
  }
}

window.playSector5Stage=(stage,target)=>LYOKO.state?.travel?.debug(stage,target)??false;
