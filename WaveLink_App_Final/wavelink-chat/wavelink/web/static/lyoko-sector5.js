// Sector 5 uses the normal Co-Op roster, encounter actors, cast events and
// host snapshots. Only the host advances objectives, even during a reconnect.
const S5_CORE={x:0,y:-28,z:0};
const S5_LAYERS=[1000,1000,500];
const S5_BOSS=8;
const S5_SCENARIOS=["CORE_DEFENSE","KEY_RUN"];
const S5_ROLE=Object.freeze({
  CORE_ATTACKER:"CORE_ATTACKER",
  PLAYER_HUNTER:"PLAYER_HUNTER",
  WILLIAM_BOSS:"WILLIAM_BOSS",
});
const S5_WM_STATE=Object.freeze({
  ATTACK_CORE:"ATTACK_CORE",
  CHASE_PLAYER:"CHASE_PLAYER",
  RETURN_TO_CORE:"RETURN_TO_CORE",
});
const S5_ENDINGS=Object.freeze({
  CORE_WIN:"ENDING_S5_CORE_WIN",
  KEY_WIN:"ENDING_S5_KEY_WIN",
  CORE_LOSS:"ENDING_S5_CORE_LOSS",
  MAZE_LOSS:"ENDING_S5_MAZE_LOSS",
  DRAIN_LOSS:"ENDING_S5_DRAIN_LOSS",
});
const S5_WM_CORE_POST={x:0,y:-32,z:11.4};
const S5_WM_FIRE_RANGE=14.5;
const S5_WM_AGGRO_RANGE=7.5;
const S5_WM_BLOCK_DIST=3.2;
const S5_WM_LEASH_RANGE=16.0;
const S5_WM_LEASH_GRACE=2.6;
const S5_KEY_SECONDS=150, S5_KEY_WAVE_DELAY=6.5;
// Keep the existing seeded 70% roll. In Key Run time the reveal to real
// download progress, not arrival at the terrace or a wall-clock wait.
function keyRunScyReveal(seed) { return 40+25*mulberry32(seed^0x5343594b)(); }
// Core Defense has only three finite waves. Give hunter identities a scoped
// band inside the existing uint8 id, so a Creeper retains its assignment after
// taking a transfer into the Core. No packet bytes or global spawn IDs change.
const S5_HUNTER_ID_BASE=64, S5_WAVE_ID_WIDTH=10;
// Surveyed, solid reinforcement entry points. Keep the Arena gateway and
// Core transfer landing clear, and do not spawn directly on a warrior.
const S5_HUNTER_ENTRY={
  arena:[[-9,6,-5],[9,6,-5],[10,6,-12],[-7,6,1],[7,6,1],[5,6,12],[-5,6,12]],
  core:[[-2,-32,28],[2,-32,28],[-2,-32,13],[2,-32,13]],
  zone:[[-10,14,-46],[10,14,-46],[0,14,-42],[0,14,-45]],
  key:[[5,26,-52],[-2,26,-53],[0,26,-59.5],[20,26,-42]],
  lift:[[5,32,-41],[15,38,-48]],
  interface:[[-5,81.982,-64],[5,81.982,-64],[-5,81.982,-69],[5,81.982,-69],
    [-6.5,81.982,-74],[6.5,81.982,-74],[-6.5,81.982,-77],[6.5,81.982,-77]],
  hangar:[[16,27.812,49],[-16,27.812,49],[16,27.812,31],[-16,27.812,31]],
};
function s5HunterRoom(w) {
  if(w.y<-5) return "core";
  if(w.y>60) return "interface";
  if(w.z>27 && w.y>22) return "hangar";
  if(w.z<-22) return w.y>30?"lift":w.y>21.5?"key":"zone";
  return "arena";
}
function isS5HunterId(id) {
  return id>=S5_HUNTER_ID_BASE && id<S5_HUNTER_ID_BASE+3*S5_WAVE_ID_WIDTH;
}

// A fall or travel to another Arena level is not the +Y gallery crossing.
// Blender +Y maps to -Z in the game. Beyond this edge lies the Core Zone.
function hasCrossedKeyGateway(w) {
  return !!(w?.alive && !w.gone && !w.corrupt && !w.inTower &&
    w.z<-22.05 && w.y>=5.5 && w.y<=39);
}

class Sector5CoopManager {
  constructor(st,saved) {
    this.st=st;
    this.key={x:28.26,y:26,z:-46};
    this.screen={x:0,y:81.982,z:-77.96};
    this.meshes=[];
    this.holds=new Map();
    this.phase="WAITING";
    this.status="ACTIVE";
    this.scenario=null;
    this.wave=1;
    this.coreLayers=S5_LAYERS.slice();
    this.timerRunning=false;
    this.timerSeconds=S5_KEY_SECONDS;
    this.downloadProgress=this.aelitaDrain=0;
    this.keyWaveDelay=null;
    this.restoringKeyRun=!!saved;
    this.waveSpawned=0;
    if(st.webgl) this.bindArt();
    if(saved) this.restore(saved,true);
    else if(st.isHost && !st.spec) {
      const override=new URLSearchParams(window.location?.search||"").get("sector5Scenario");
      // A dedicated stream keeps the draw independent of enemy and loot rolls.
      this.scenario=S5_SCENARIOS.includes(override) ? override :
        S5_SCENARIOS[Number(mulberry32(st.seed^0x53c00f)()>=.5)];
      this.phase=this.defense?"DEFEND":"FIND_KEY";
      st.wave=1;
      this.syncScene();
      if(!st.travel) {
        if(this.defense) this.spawnWave();
        else this.spawnKeyRunWave(1,"arena");
      }
    }
  }

  startMatch() {
    const st=this.st;
    if(!st.isHost || !this.scenario || this.status!=="ACTIVE" || st.travel?.started) return;
    if(st.travel) st.travel.started=true;
    if(this.defense) {
      if(!this.waveSpawned && !st.monsters.some(m=>m.alive)) this.spawnWave();
    } else {
      // The opening squad deploys at the first playable tick, not on the gateway.
      const team=st.warriors.filter(w=>w && !w.gone && w.alive && !w.inTower);
      if(!this.downloading && team.some(hasCrossedKeyGateway)) this.timerRunning=true;
    }
  }

  get reason() {
    return this.defense?"All three waves cleared. Core secured.":"Celestial Interface download complete.";
  }

  get defense() { return this.scenario==="CORE_DEFENSE"; }
  get downloading() { return this.phase==="INTERFACE_DOWNLOAD"; }
  get radius() { return this.coreLayers[0]>0?6.8:this.coreLayers[1]>0?5.5:2.2; }
  get coreDepleted() { return this.coreLayers.every(hp=>hp===0); }

  trapTime(seconds) {
    const n=Math.max(0,S5_KEY_SECONDS-this.timerSeconds);
    // Interpolate the replicated countdown between updates without ever arming
    // the trap before the host says the timer started.
    return !this.timerRunning ? 0 : this.st.isHost ? n :
      Math.min(S5_KEY_SECONDS,n+Math.max(0,seconds-(this.timerSampleAt??seconds)));
  }

  bindArt() {
    const c=this.st.carthage;
    const find=(room,name)=>{
      let found;
      // GLTFLoader sanitizes node names. The material names and extras.part survive.
      c.rooms[room]?.traverse(o=>{
        if(o.isMesh && (o.userData.part===name || o.name===name || o.userData.sourceMaterial===name)) found=o;
      });
      if(!found) console.warn("[Sector 5] Missing "+room+".glb binding: "+name);
      return found;
    };
    this.meshes=["Lyoko | Outer shield R6.8","Lyoko | Inner shield R5.5","Lyoko | Heart • white cyan"]
      .map(name=>find("core",name));
    const anchor=(o,point)=>{
      if(!o) return;
      const centre=new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
      // The button and screen are above eye level. Keep the deck's surveyed Y.
      if(Number.isFinite(centre.x+centre.z)) Object.assign(point,{x:centre.x,z:centre.z});
    };
    anchor(find("zone","keyButton"),this.key);
    anchor(find("interface","Interface | Holographic cyan • #5CEBFF"),this.screen);
    for(let i=1;i<=14;i++) {
      const id="Trap "+String(i).padStart(2,"0");
      if(!c.traps[id]?.parts.length || !c.traps[id].offsets?.length)
        console.warn("[Sector 5] Missing zone.glb or scene.json binding: "+id);
    }
  }

  snapshot() {
    const {scenario,phase,status,timerRunning,timerSeconds,wave,downloadProgress,aelitaDrain}=this;
    return {scenario,phase,status,timerRunning,timerSeconds,wave,coreLayers:this.coreLayers.slice(),
      downloadProgress,aelitaDrain};
  }

  restore(s,initial=false) {
    if(!S5_SCENARIOS.includes(s?.scenario) || !Array.isArray(s.coreLayers) ||
       s.coreLayers.length!==3 || (this.scenario && this.scenario!==s.scenario)) return;
    if(this.status!=="ACTIVE" && s.status==="ACTIVE") return;
    if(!initial && this.scenario) {
      const hit=s.coreLayers.findIndex((hp,i)=>hp<this.coreLayers[i]);
      if(hit>=0) this.flash(hit);
    }
    for(const key of Object.keys(this.snapshot())) this[key]=s[key];
    this.coreLayers=s.coreLayers.slice();
    this.timerSampleAt=this.st.elapsed;
    this.st.wave=s.wave;
    this.syncScene();
    this.rebindMonsters();
  }

  rebindMonsters() {
    for(const m of this.st.monsters||[]) {
      if(!m?.alive || m.s5Role) continue;
      if(m.type===S5_BOSS) {
        m.s5Role=S5_ROLE.WILLIAM_BOSS;
        m.wmState??=S5_WM_STATE.ATTACK_CORE;
        m.wmTargetSeat??=null;
        m.wmLeashTimer??=0;
      } else if(this.defense && isS5HunterId(m.id)) {
        m.s5Role=S5_ROLE.PLAYER_HUNTER;
      } else if(this.defense && m.y<-5 && (m.type===6 || m.type===7)) {
        m.s5Role=S5_ROLE.CORE_ATTACKER;
        m.s5Post??=m.type===7?{x:m.x,y:-26,z:m.z}:{x:Math.sign(m.x||1)*2.55,y:-32,z:11.4};
      } else {
        m.s5Role=S5_ROLE.PLAYER_HUNTER;
      }
    }
    if(this.defense && (this.st.monsters||[]).some(m=>m.alive)) this.waveSpawned=this.wave;
    // The durable wave number survives a checkpoint with zero survivors.
    // Only the pre-game transport snapshot can legitimately predate wave 1.
    if(!this.defense && this.restoringKeyRun && (this.wave>1 || this.downloading ||
        this.timerRunning || this.st.mission?.age>0 || this.st.monsters.some(m=>m.alive))) {
      this.waveSpawned=this.wave;
      this.restoringKeyRun=false;
    }
  }

  syncScene() {
    const c=this.st.carthage;
    c.coreRadius=this.radius;
    c.unlocked.value=this.defense || this.downloading;
    if(this.defense) c.keyAt=-10; // Initial parked pose, no switch animation.
    this.meshes.forEach((mesh,i)=>{if(mesh) mesh.visible=this.coreLayers[i]>0;});
  }

  flash(index) {
    const u=this.meshes[index]?.material.uniforms?.hitUntil;
    if(u) u.value=this.st.carthage.clock.value+.18;
  }

  hitCore(amount) {
    if(!this.st.isHost || !this.defense || this.status!=="ACTIVE" || !Number.isFinite(amount) || !(amount>0)) return;
    for(let i=0;i<3 && amount>0;i++) {
      if(!this.coreLayers[i]) continue;
      const lost=Math.min(this.coreLayers[i],amount);
      this.coreLayers[i]-=lost;
      amount-=lost;
      this.flash(i);
    }
    this.syncScene();
    if(this.coreDepleted) this.finish(false,"The Core of Lyoko was destroyed.",S5_ENDINGS.CORE_LOSS);
  }

  resolveEnding(won,reason="") {
    if(won) return this.defense ? S5_ENDINGS.CORE_WIN : S5_ENDINGS.KEY_WIN;
    if(this.defense) return S5_ENDINGS.CORE_LOSS;
    const text=String(reason).toLowerCase();
    if((this.timerSeconds<=0 && this.aelitaDrain<100) || text.includes("time") || text.includes("maze"))
      return S5_ENDINGS.MAZE_LOSS;
    return S5_ENDINGS.DRAIN_LOSS;
  }

  finish(won,reason,ending=null) {
    if(!this.st.isHost || this.status!=="ACTIVE" || this.st.matchOver) return;
    if(!won && this.defense && !this.coreDepleted) return;
    this.status=won?"VICTORY":"DEFEAT";
    this.timerRunning=false;
    const resolved=ending || this.resolveEnding(won,reason);
    finishMatch(this.st,won?"Lyoko Warriors":"X.A.N.A.",reason,resolved);
  }

  defenseMonsterId(role) {
    const st=this.st, dir=directorState(st);
    const base=(role===S5_ROLE.PLAYER_HUNTER?S5_HUNTER_ID_BASE:1)+
      (clamp(this.wave,1,3)-1)*S5_WAVE_ID_WIDTH;
    for(let id=base;id<base+S5_WAVE_ID_WIDTH;id++) {
      if(!st.monsters.some(m=>m.id===id && m.alive) &&
        st.elapsed-(dir.recent.get(id)??-Infinity)>=LY_DIRECTOR.idCooloff) return id;
    }
    return null;
  }

  spawn(type,x,y,z,role=S5_ROLE.CORE_ATTACKER,post=null,stableId=null) {
    const st=this.st;
    const id=stableId??(this.defense?this.defenseMonsterId(role):nextMonsterId(st));
    if(id==null) return;
    const m=addMonster(st,{id,type,x,y,z,fresh:true,yaw:Math.atan2(-x,-z)});
    if(!m) return null;
    m.s5Role=role;
    if(post) m.s5Post={...post};
    if(type===S5_BOSS || role===S5_ROLE.WILLIAM_BOSS) {
      m.s5Role=S5_ROLE.WILLIAM_BOSS;
      m.wmState=S5_WM_STATE.ATTACK_CORE;
      m.wmTargetSeat=null;
      m.wmLeashTimer=0;
      m.wmInterruptedBy=null;
      m.wmInterruptedAt=-Infinity;
      m.wmCooldownSeat=null;
      m.wmCooldownUntil=-Infinity;
    }
    directorState(st).recent.set(id,st.elapsed);
    return m;
  }

  hunterTarget(m) {
    // Aelita's AI can linger in the Arena after a human takes a transfer.
    // Keep hunters pursuing players, using an AI target only if none is available.
    const team=loyalTargets(this.st).filter(w=>!w.carthageTrip &&
      !([LY_PHASE.grabbing,LY_PHASE.reaching].includes(this.st.mission?.phase) && w===missionCaptive(this.st)));
    const humans=team.filter(w=>!w.ai);
    const room=s5HunterRoom(m);
    const score=w=>aiDist(m,w)+Math.abs(w.y-m.y)*.5+(s5HunterRoom(w)===room?0:12);
    return (humans.length?humans:team).reduce((best,w)=>!best || score(w)<score(best)?w:best,null);
  }

  hunterEntry(room,except=null,reserved=[]) {
    const st=this.st;
    const team=missionEntities(st).filter(w=>w.alive && !w.gone && !w.inTower);
    for(const [x,y,z] of S5_HUNTER_ENTRY[room]||[]) {
      const floor=groundHeightAt(st,x,y+.65,z,.12,true);
      if(floor===null || Math.abs(y-floor)>.4) continue;
      // Prefer the approach behind a runner and leave space at the tight Key
      // corridor. A correction must not materialize a squad in melee range.
      const clearance=except && !this.defense && room==="key"?10:6;
      if(team.some(w=>Math.abs(w.y-floor)<3 && Math.hypot(w.x-x,w.z-z)<clearance)) continue;
      if(except && Math.abs(except.y-floor)<2 && Math.hypot(except.x-x,except.z-z)<2.2) continue;
      if(reserved.some(p=>Math.abs(p.y-floor)<2 && Math.hypot(p.x-x,p.z-z)<2.2)) continue;
      if(st.monsters.some(m=>m.alive && Math.abs(m.y-floor)<2 &&
        Math.hypot(m.x-x,m.z-z)<2.2)) continue;
      return {x,y:floor,z};
    }
    return null;
  }

  spawnKeyRunWave(wave,room) {
    const st=this.st;
    if(st.monsters.some(m=>m.alive)) return false;
    const spots=[];
    const types=wave===1?[0,1,6]:wave===2?[0,6,6]:[6,6,6];
    for(let i=0;i<types.length;i++) {
      const entry=this.hunterEntry(room,null,spots) ||
        (room!=="interface" && this.hunterEntry("arena",null,spots));
      if(!entry) return false; // Never trickle out a partially placeable wave.
      spots.push(entry);
    }
    st.monsters=[];
    spots.forEach(({x,y,z},i)=>{
      const type=types[i];
      const m=this.spawn(type,x,y+LY_MON_DEFS[type].yOff,z,S5_ROLE.PLAYER_HUNTER,null,100+wave*10+i);
      // A wave arrives together, but its first telegraphs need not all fire
      // on top of one another while a player is approaching the Interface.
      if(m && wave===3) m.fireCd=1.5+i*2;
    });
    this.waveSpawned=this.wave=st.wave=wave;
    this.restoringKeyRun=false;
    this.keyWaveDelay=null;
    st.lastPost=-Infinity;
    return true;
  }

  stepKeyRunWaves(dt,team) {
    if(this.downloading) {
      // The Key retires the lower encounter. Start one terrace squad when a
      // defender arrives; do not refill slots as individual Creepers die.
      if(this.wave<3 && team.some(w=>w.alive && !w.ai && !w.carthageTrip && w.y>80 && w.z<-55))
        this.spawnKeyRunWave(3,"interface");
      return;
    }
    if(!this.waveSpawned) { this.spawnKeyRunWave(1,"arena");return; }
    if(!this.timerRunning || this.wave!==1 || this.st.monsters.some(m=>m.alive)) return;
    this.keyWaveDelay=(this.keyWaveDelay??S5_KEY_WAVE_DELAY)-dt;
    if(this.keyWaveDelay>0) return;
    const lead=team.find(w=>w.alive && !w.carthageTrip && hasCrossedKeyGateway(w));
    this.spawnKeyRunWave(2,lead?s5HunterRoom(lead):"arena");
  }

  spawnWave() {
    const st=this.st;
    st.monsters=st.monsters.filter(m=>m.alive);
    this.waveSpawned=this.wave;
    // Keep transfer pad [0,-32,21] clear while advancing Core Attackers into range.
    for(const side of [-1,1]) {
      const m=this.spawn(6,side*2.6,-32,15.2,S5_ROLE.CORE_ATTACKER,{x:side*2.55,y:-32,z:11.4});
      if(m && this.wave===1) m.fireCd+=(st.travel && !st.travel.started?7.5:4.5);
    }
    if(this.wave>=2) {
      for(const side of [-1,1]) this.spawn(7,side*10,-26,7.5,S5_ROLE.CORE_ATTACKER,{x:side*10,y:-26,z:7.5});
    }
    if(this.wave===3) {
      const wm=this.spawn(S5_BOSS,0,-32,16.0,S5_ROLE.WILLIAM_BOSS,S5_WM_CORE_POST);
      if(wm) wm.fireCd=1.4;
    }
    // Deploy both roles together; hunters are on a reachable combat deck,
    // not on the absent floor to either side of the lower Core Zone bridge.
    const team=st.warriors.filter(w=>w?.alive && !w.gone && !w.corrupt);
    const lead=team.find(w=>s5HunterRoom(w)==="core") || team[0];
    const room=lead?s5HunterRoom(lead):"arena";
    for(let i=0;i<2;i++) {
      const entry=this.hunterEntry(room) || this.hunterEntry("arena");
      if(entry) this.spawn(i===1?6:0,entry.x,entry.y,entry.z,S5_ROLE.PLAYER_HUNTER);
    }
  }

  onMonsterDamaged(m,bySeat) {
    if(!this.st.isHost || !m?.alive || (m.type!==S5_BOSS && m.s5Role!==S5_ROLE.WILLIAM_BOSS)) return;
    if(bySeat==null || bySeat<0 || bySeat>4) return;
    m.wmInterruptedBy=bySeat;
    m.wmInterruptedAt=this.st.elapsed;
  }

  findWilliamInterruption(m) {
    const st=this.st;
    const valid=w=>!!(w && w.alive && !w.gone && !w.corrupt && !w.inTower && !w.carthageTrip);
    if(m.wmInterruptedBy!=null && (st.elapsed-(m.wmInterruptedAt??-Infinity))<3.0) {
      const atk=missionActor(st,m.wmInterruptedBy);
      m.wmInterruptedBy=null;
      if(valid(atk) && Math.abs(atk.y-m.y)<12) return atk;
    }
    if(m.wmState===S5_WM_STATE.CHASE_PLAYER) return null;
    const candidates=[...st.warriors,st.allyAelita].filter(valid);
    let best=null,bestD=Infinity;
    const vx=S5_WM_CORE_POST.x-m.x, vz=S5_WM_CORE_POST.z-m.z;
    const segLen2=vx*vx+vz*vz;
    for(const w of candidates) {
      if(Math.abs(w.y-m.y)>6) continue;
      if(m.wmCooldownSeat===w.seat && st.elapsed<(m.wmCooldownUntil||0)) continue;
      const d=aiDist(m,w);
      let blocked=false;
      if(segLen2>1.44) {
        const t=clamp(((w.x-m.x)*vx+(w.z-m.z)*vz)/segLen2,0,1);
        blocked=Math.hypot(w.x-(m.x+vx*t),w.z-(m.z+vz*t))<=S5_WM_BLOCK_DIST;
      }
      if((d<=S5_WM_AGGRO_RANGE || blocked) && d<bestD &&
        !monsterLineBlocked(st,{x:m.x,y:m.y+1.1,z:m.z},{x:w.x,y:w.y+1,z:w.z},true)) {
        best=w;bestD=d;
      }
    }
    return best;
  }

  stepPossessedWilliam(m,dt) {
    const st=this.st;
    if(m.staggerT>0) {m.staggerT-=dt;return;}
    if(advanceLevitation(m,dt)) {m.cast=null;return;}
    m.wmState??=S5_WM_STATE.ATTACK_CORE;
    m.wmLeashTimer??=0;
    const valid=w=>!!(w && w.alive && !w.gone && !w.corrupt && !w.inTower && !w.carthageTrip);

    if(st.isHost) {
      const interrupter=this.findWilliamInterruption(m);
      if(interrupter && (m.wmState!==S5_WM_STATE.CHASE_PLAYER || m.wmTargetSeat!==interrupter.seat)) {
        m.wmState=S5_WM_STATE.CHASE_PLAYER;
        m.wmTargetSeat=interrupter.seat;
        m.wmLeashTimer=0;
        if(m.cast && m.cast.seat===255) {m.cast=null;m.fireCd=Math.min(m.fireCd||0,.35);}
      }
    }

    if(m.wmState===S5_WM_STATE.CHASE_PLAYER) {
      const tgt=missionActor(st,m.wmTargetSeat);
      const validTgt=valid(tgt);
      const dist=validTgt?aiDist(m,tgt):Infinity;
      const sameChamber=validTgt && Math.abs(m.y-tgt.y)<10;
      let reset=false;
      if(!validTgt) reset=true;
      else if(!sameChamber || dist>S5_WM_LEASH_RANGE) {
        m.wmLeashTimer+=dt;
        if(m.wmLeashTimer>=S5_WM_LEASH_GRACE) {
          m.wmCooldownSeat=tgt.seat;
          m.wmCooldownUntil=st.elapsed+1.5;
          reset=true;
        }
      } else {
        m.wmLeashTimer=0;
      }
      if(reset) {
        m.wmTargetSeat=null;
        m.wmLeashTimer=0;
        m.wmState=Math.hypot(m.x-S5_WM_CORE_POST.x,m.z-S5_WM_CORE_POST.z)<=2.4 && m.y<-5
          ? S5_WM_STATE.ATTACK_CORE : S5_WM_STATE.RETURN_TO_CORE;
        if(m.cast && m.cast.seat!==255) m.cast=null;
      } else if(tgt) {
        const aim=m.cast?.aim || tgt;
        m.yaw=lerpAngle(m.yaw,Math.atan2(aim.x-m.x,aim.z-m.z),1-Math.exp(-dt*7));
        if(m.cast) {updateMonsterCast(st,m,dt);return;}
        if(sameChamber && dist>3.2) advanceGroundMonster(st,m,tgt,LY_MON_DEFS[S5_BOSS].spd,dt);
        if(st.isHost && sameChamber && dist<=13.5 && (m.fireCd-=dt)<=0) {
          const target={x:tgt.x,y:tgt.y+.95,z:tgt.z};
          if(monsterLineBlocked(st,monsterMuzzle(m),target,true)) return;
          const attack=monsterAttackChoice(st,m,target,dist);
          beginMonsterCast(m,attack,target,tgt.seat);
          queueEv(st,{k:"mon_cast",by:254,tgt:m.id,v1:attack,v2:tgt.seat,a:target.x,b:target.y,c:target.z});
        }
        return;
      }
    }

    const dPost=Math.hypot(m.x-S5_WM_CORE_POST.x,m.z-S5_WM_CORE_POST.z);
    const inCoreRange=m.y<-5 && Math.hypot(m.x,m.z)<=S5_WM_FIRE_RANGE;
    if(m.wmState===S5_WM_STATE.RETURN_TO_CORE) {
      if(inCoreRange && dPost<=2.4) {
        m.wmState=S5_WM_STATE.ATTACK_CORE;
      } else {
        m.yaw=lerpAngle(m.yaw,Math.atan2(S5_WM_CORE_POST.x-m.x,S5_WM_CORE_POST.z-m.z),1-Math.exp(-dt*6));
        if(m.cast) {updateMonsterCast(st,m,dt);return;}
        advanceGroundMonster(st,m,S5_WM_CORE_POST,LY_MON_DEFS[S5_BOSS].spd*1.08,dt);
        return;
      }
    }

    if(dPost>1.8 && Math.hypot(m.x,m.z)>12.0) advanceGroundMonster(st,m,S5_WM_CORE_POST,LY_MON_DEFS[S5_BOSS].spd*.9,dt);
    const aim=m.cast?.aim||S5_CORE;
    m.yaw=lerpAngle(m.yaw,Math.atan2(aim.x-m.x,aim.z-m.z),1-Math.exp(-dt*6));
    if(m.cast) {updateMonsterCast(st,m,dt);return;}
    if(!st.isHost || !inCoreRange || (m.fireCd-=dt)>0) return;
    const attack=monsterAttackChoice(st,m,S5_CORE,12);
    beginMonsterCast(m,attack,S5_CORE,255);
    queueEv(st,{k:"mon_cast",by:254,tgt:m.id,v1:attack,v2:255,a:S5_CORE.x,b:S5_CORE.y,c:S5_CORE.z});
  }

  stepCoreAttacker(m,dt) {
    const st=this.st;
    if(m.staggerT>0) {m.staggerT-=dt;return;}
    if(advanceLevitation(m,dt)) {m.cast=null;return;}
    if(m.type===7) m.y=-26+Math.sin(st.elapsed*1.4+m.id)*1.2;
    const post=m.s5Post || {x:Math.sign(m.x||1)*2.55,y:m.y,z:11.4};
    if(m.type!==7 && Math.hypot(m.x-post.x,m.z-post.z)>1.35) {
      advanceGroundMonster(st,m,post,LY_MON_DEFS[m.type]?.spd||3.8,dt);
    }
    const aim=m.cast?.aim||S5_CORE;
    m.yaw=lerpAngle(m.yaw,Math.atan2(aim.x-m.x,aim.z-m.z),1-Math.exp(-dt*6));
    if(m.cast) {updateMonsterCast(st,m,dt);return;}
    if(!st.isHost || (m.fireCd-=dt)>0) return;
    const opponent=nearestWarrior(st,m);
    const harass=st.warriors.some(w=>w?.alive && !w.gone) &&
      (m.cycle||0)%3===2 && opponent && aiDist(m,opponent)<11;
    const target=harass?{x:opponent.x,y:opponent.y+.9,z:opponent.z}:S5_CORE;
    const seat=harass?opponent.seat:255;
    const attack=monsterAttackChoice(st,m,target,12);
    beginMonsterCast(m,attack,target,seat);
    queueEv(st,{k:"mon_cast",by:254,tgt:m.id,v1:attack,v2:seat,a:target.x,b:target.y,c:target.z});
  }

  stepCarthageHunter(m,dt) {
    const st=this.st;
    const tgt=this.hunterTarget(m);
    if(!tgt) { m.cast=null;return; }
    if(m.cast || m.staggerT>0 || m.levitation)
      return stepMonsterEncounter(st,m,dt,tgt);
    const def=LY_MON_DEFS[m.type];
    const dx=Math.hypot(m.x-tgt.x,m.z-tgt.z);
    const blocked=monsterLineBlocked(st,monsterMuzzle(m),{x:tgt.x,y:tgt.y+1,z:tgt.z},true);
    const routeNeeded=s5HunterRoom(m)!==s5HunterRoom(tgt) ||
      (blocked && (Math.abs(m.y-tgt.y)>2.2 || dx<24));
    if(!routeNeeded || m.type===7) {
      m.s5Route=m.s5Progress=null;
      return stepMonsterEncounter(st,m,dt,tgt);
    }
    if(!st.isHost || st.spec) return; // Transfers/reinforcements are host-authoritative.
    const now=st.elapsed;
    const last=m.s5Route;
    if(!last || last.seat!==tgt.seat || now>=last.at+.45 ||
        Math.hypot(last.x-tgt.x,last.y-tgt.y,last.z-tgt.z)>3) {
      const graph=carthageNav(st);
      const route=graph && carthagePath(graph,m,tgt);
      m.s5Route={seat:tgt.seat,at:now,x:tgt.x,y:tgt.y,z:tgt.z,points:route?.points||[]};
    }
    const points=m.s5Route.points;
    while(points.length>1 && !points[0].transfer &&
      Math.hypot(points[0].x-m.x,points[0].y-m.y,points[0].z-m.z)<.85) points.shift();
    const wp=points[0];
    if(wp?.transfer && Math.abs(wp.y-m.y)<1.6 && Math.hypot(m.x-wp.x,m.z-wp.z)<1.1) {
      Object.assign(m,wp.transfer,{vx:0,vy:0,vz:0,route:null,s5Route:null,s5Progress:null});
      return;
    }
    // A shortest-path graph can still attach a ground monster across a ledge,
    // or hit a solid moving trap. Only a lack of progress triggers a supported
    // reinforcement entry; a merely distant player does not get a teleport.
    m.s5Progress??={x:m.x,y:m.y,z:m.z,at:now};
    if(now-m.s5Progress.at>=3.5) {
      const p=m.s5Progress;
      const floor=groundHeightAt(st,m.x,monsterFeetY(m)+.7,m.z,.12,true);
      const stuck=!wp || floor===null || Math.hypot(m.x-p.x,m.y-p.y,m.z-p.z)<1.25;
      if(stuck && now>=(this.nextHunterEntry||0)) {
        const entry=this.hunterEntry(s5HunterRoom(tgt),m);
        if(entry) {
          this.nextHunterEntry=now+1.8;
          Object.assign(m,entry,{y:entry.y+def.yOff,vx:0,vy:0,vz:0,route:null,s5Route:null,lastVisible:null});
          m.fireCd=Math.max(m.fireCd||0,.8);
          if(st.scene) spawnFxPulse(st,"scan",m.x,m.y+.4,m.z,0xff3b52,.55);
        }
      }
      m.s5Progress={x:m.x,y:m.y,z:m.z,at:now};
      if(stuck) return;
    }
    if(wp) {
      advanceGroundMonster(st,m,wp,def.spd,dt);
      m.yaw=lerpAngle(m.yaw,Math.atan2(wp.x-m.x,wp.z-m.z),1-Math.exp(-dt*6));
    }
  }

  stepAttacker(m,dt) { return this.stepMonster(m,dt); }

  stepMonster(m,dt) {
    if(!m?.alive) return;
    if(!m.s5Role) this.rebindMonsters();
    if(m.type===S5_BOSS || m.s5Role===S5_ROLE.WILLIAM_BOSS) return this.stepPossessedWilliam(m,dt);
    if(m.s5Role===S5_ROLE.CORE_ATTACKER) return this.stepCoreAttacker(m,dt);
    return this.stepCarthageHunter(m,dt);
  }

  coreContact(p,start) {
    if(!this.defense || p.targetSeat!==255 || projectileDistance(p,start,S5_CORE)>this.radius+p.rad) return false;
    this.hitCore(p.dmg);
    return true;
  }

  atKey(w) {return Math.abs(w.y-this.key.y)<2 && Math.hypot(w.x-this.key.x,w.z-this.key.z)<3.55;}
  atScreen(w) {
    return w && !w.inTower && !w.carthageTrip && Math.abs(w.y-this.screen.y)<2 &&
      w.z>this.screen.z && Math.hypot(w.x-this.screen.x,w.z-this.screen.z)<5.3;
  }

  activateKey(w) {
    const alive=w?.alive ?? !!(w?.flags&FLAG_ALIVE);
    if(!this.st.isHost || this.phase!=="FIND_KEY" || this.status!=="ACTIVE" || this.timerSeconds<=0 ||
       !alive || w.gone || w.corrupt || w.inTower || (w.flags&FLAG_INTERIOR) || w.carthageTrip || !this.atKey(w)) return;
    this.startMatch();
    this.phase="INTERFACE_DOWNLOAD";
    this.timerRunning=false;
    for(const m of this.st.monsters) {
      if(m.alive && m.y<60) {m.alive=false;removeMonsterModel(this.st,m);}
    }
    this.st.monsters=this.st.monsters.filter(m=>m.alive);
    this.keyWaveDelay=null;
    this.syncScene();
    this.st.mission.age=0;
  }

  // The host validates proximity on receipt and again while filling. Short
  // leases allow key-up or a lost peer to stop the download without a stuck key.
  input(w,held) {
    const st=this.st;
    if(!w || !this.downloading || st.spec) return;
    const active=!!(held && w.alive && this.atScreen(w) && !missionControlsWarrior(st,w));
    if(st.isHost) {this.holds.set(w.seat,active?st.elapsed+.4:0);return;}
    if(active!==this.sending || (active && st.elapsed>=this.repeatAt)) {
      this.sending=active;this.repeatAt=st.elapsed+.24;
      queueEv(st,{k:"sector_hold",by:w.seat,tgt:255,v1:Number(active),v2:0,a:0,b:0,c:0});
    }
  }

  remoteInput(w,state,pressed) {
    if(!this.st.isHost || !this.downloading || !state || !w || state.char_id!==w.charId) return;
    const valid=pressed && (state.flags&FLAG_ALIVE) && !(state.flags&FLAG_INTERIOR) &&
      this.atScreen(state) && !missionControlsWarrior(this.st,w);
    this.holds.set(w.seat,valid?this.st.elapsed+.75:0);
  }

  // The existing mission ally flag also covers a player who leaves or runs
  // out of lives. Preserve the eliminated seat for the scoreboard.
  ensureEscort() {
    const st=this.st;
    const former=st.warriors.find(w=>w?.charId===1);
    if(former) Object.assign(former,{gone:true,alive:false,flags:0});
    if(!st.allyAelita) addMissionAlly(st);
  }

  stepEscort(a,dt) {
    const st=this.st,m=st.mission,P=LY_PHASE;
    // Physics caps a frame at 50 ms. Use elapsed time for timed objectives
    // but never award a whole download after a suspended tab resumes.
    const seconds=Math.min(.25,this.realDt??dt);
    if(!a?.alive || a.gone) return;
    // Key Run owns this AI tick instead of stepWarriorAI. Cooldown keeps
    // ticking on a vehicle, transfer pad, at the terminal, or while held.
    if(a.ai) tickWarriorAbility(a,dt);
    if(a.inTower || a.carthageTrip || a.virtT>0) return;
    if(a.passengerOf!=null) {
      const driver=typeof rideDriver==="function"?rideDriver(st):null;
      if(driver && this.atScreen(a) && Math.hypot(driver.vx||0,driver.vz||0)<3)
        rideDismount(st,"Celestial Interface");
      return;
    }
    if(a.ai && !missionControlsWarrior(st,a)) {
      if(typeof rideFirstForLoyalAI==="function" && rideFirstForLoyalAI(st,a,dt)) return;
      if(typeof rideAirRecovery==="function" && rideAirRecovery(st,a,dt)) return;
    }
    if(a.ai && !missionControlsWarrior(st,a) && (!this.atScreen(a) || a.aiFlight)) {
      const goal={x:1.35,y:81.982,z:-74.2};
      stepAIRoute(st,a,goal,dt,5,"interface",{allowFlight:true,urgent:true});
    }
    if(!a.alive || a.carthageTrip) return;
    const held=st.warriors.some(w=>w?.alive && !w.gone && !missionControlsWarrior(st,w) &&
      this.atScreen(w) && this.holds.get(w.seat)>st.elapsed);
    if(m.phase===P.waiting) {
      if(this.downloading && !this.timerRunning && st.carthage?.trapsLocked &&
          m.encounter && this.wave===3 && held && this.atScreen(a) &&
          this.downloadProgress>=keyRunScyReveal(st.seed) && scyEligible(st,a)) beginStalk(st,a);
    } else if(m.phase===P.grabbing) {
      holdCaptive(st,a,dt);
      this.aelitaDrain=Math.min(100,this.aelitaDrain+seconds*100/12);
      if(this.aelitaDrain>=100-1e-7) {
        this.aelitaDrain=100;
        this.finish(false,"The Scyphozoa fully drained Aelita.");
      }
    } else if(m.phase===P.returning) {
      if(m.age<LY_COOP.release+.05) lowerCaptive(st,a);
      retreatScyphozoa(st,dt);
      if(m.age>=LY_COOP.retreat) {m.phase=P.waiting;m.target=255;m.arrived=false;m.divert=false;}
    } else stepScyphozoaHost(st,dt);
    if(missionControlsWarrior(st,a) || !this.atScreen(a)) return;
    if(held) this.downloadProgress=Math.min(100,this.downloadProgress+seconds*100/15);
    if(this.downloadProgress>=100-1e-7) {
      this.downloadProgress=100;
      this.finish(true,"Celestial Interface download complete.");
    }
  }

  routeObjective(w,goal) {
    // A straight compass points through the walls and between stacked floors.
    // Re-use the surveyed walkway graph and report distance via the route.
    const last=this.guidance;
    if(last?.warrior===w && last.label===goal.label &&
       this.st.elapsed-last.at<.22 && aiDist(last.from,w)<2) return last.result;
    const route=carthagePath(carthageNav(this.st),w,goal);
    const next=route?.points.find(p=>p.transfer || aiDist(p,w)>2.3);
    const result=next && route.length>4 ? {...next,label:goal.label,range:route.length,near:1.5} : goal;
    this.guidance={warrior:w,label:goal.label,from:actorPosition(w),at:this.st.elapsed,result};
    return result;
  }

  destination(w) {
    if(!this.scenario || !w) return null;
    if(this.status==="VICTORY") {
      if(w.y<0) return {x:0,z:21,label:"Arena"};
      if(w.y>78) return {x:0,z:-70,label:"Data Tunnels"};
      return w.z> -22?{x:0,z:-22,label:"Gateway"}:{x:0,z:-48,label:"Elevator"};
    }
    const st=this.st;
    const pad=i=>{const [x,y,z]=st.transfers[i];return {x,y,z,label:this.st.carthage.labels[i]};};
    if(w.z>28 && w.y<50) return pad(3);
    if(w.y<0) return this.defense?null:pad(1);
    if(w.y>78) return this.downloading?{...this.screen,label:"Interface"}:pad(5);
    if(this.defense) return w.z< -22?{x:0,z:-21,label:"Arena"}:pad(0);
    if(w.z> -22 && w.y<13) return {x:0,z:-22,label:"Gateway"};
    if(this.downloading) return this.routeObjective(w,pad(4));
    return this.routeObjective(w,{...this.key,label:"Key"});
  }

  hud(focus,aelita) {
    const st=this.st,d=st.dom,box=d.sector5;
    if(!box) return;
    const m=st.mission,grabbing=m.phase===LY_PHASE.grabbing;
    // Retain the meter DOM between frames. Replacing the fill while its width
    // is changing restarts the transition on slower renderers.
    const layout=this.phase+(grabbing?"_drain":"");
    if(layout!==this.layout) {
      const track=(name,cls="")=>'<div class="s5-track '+cls+'" role="progressbar" aria-label="'+name+
        '" aria-valuemin="0"><i></i></div>';
      const labels=["Outer shield","Inner shield","Core"];
      box.innerHTML=this.defense?'<div class="s5-layers">'+labels.map((name,i)=>
        '<div>'+name+' · <span></span>'+track(name,i===2?"heart":"")+'</div>').join("")+'</div>':
        this.downloading?track("Interface download")+(grabbing?'<strong>Aelita drain · <span></span>%</strong>'+
          track("Aelita drain","s5-drain"):""):"";
      this.tracks=box.querySelectorAll(".s5-track");
      this.values=box.querySelectorAll("span");
      box.hidden=!this.tracks.length;
      this.layout=layout;
    }
    const fill=(i,value,max=100)=>{
      const track=this.tracks[i];
      const width=(value*100/max).toFixed(1)+"%";
      if(track.style.getPropertyValue("--progress")===width) return;
      track.style.setProperty("--progress",width);
      track.setAttribute("aria-valuemax",max);
      track.setAttribute("aria-valuenow",Math.floor(value));
    };
    let title="",task="";
    if(!this.scenario) {
      title="Sector 5";task="Waiting for the host…";
    } else if(this.defense) {
      title="Final Round · Wave "+this.wave+"/3";
      const boss=st.monsters.find(o=>o.type===S5_BOSS && o.alive);
      task=focus?.y<0?(boss?"Defeat Possessed William · "+boss.hp+" LP":"Defend the Core of Lyoko"):
        "Take the left Arena transfer to the Core";
      if(!st.warriors.some(w=>w?.alive && !w.gone)) task="All warriors down · The Core is still under attack";
      this.coreLayers.forEach((hp,i)=>{
        fill(i,hp,S5_LAYERS[i]);
        if(this.values[i].textContent!==String(hp)) this.values[i].textContent=hp;
      });
    } else if(!this.downloading) {
      const secs=Math.ceil(this.timerSeconds);
      title="The Key · "+String(Math.floor(secs/60)).padStart(2,"0")+":"+String(secs%60).padStart(2,"0");
      task=this.timerRunning?"Reach the Key Room and activate the pupil":"Leave the Arena to start the countdown";
    } else {
      title="The Key · Download "+Math.floor(this.downloadProgress)+"%";
      const danger=m.phase===LY_PHASE.stalking || m.phase===LY_PHASE.reaching;
      task=grabbing?"Free Aelita from the Scyphozoa":danger?"Repel the Scyphozoa":
        !this.atScreen(aelita)?"Escort Aelita to the Celestial Interface":
        this.atScreen(focus)?"Hold the action button to download":"Join Aelita at the Interface";
      fill(0,this.downloadProgress);
      if(grabbing) {
        fill(1,this.aelitaDrain);
        const percent=String(Math.floor(this.aelitaDrain));
        if(this.values[0].textContent!==percent) this.values[0].textContent=percent;
      }
    }
    if(this.status==="VICTORY") {
      title="VICTORY · "+this.reason;
      task=focus?.y>78?"Choose a Data Tunnel on the terrace":"Reach the Core Zone elevator for extraction";
    }
    if(d.topPill.textContent!==title) d.topPill.textContent=title;
    if(d.sub.textContent!==task) d.sub.textContent=task;
    d.sub.hidden=false;
    d.topPill.classList.toggle("s5-urgent",grabbing || (this.timerRunning && this.timerSeconds<=30));
  }

  step(dt) {
    const st=this.st;
    if(!st.isHost || st.spec || st.matchOver || this.status!=="ACTIVE" || !this.scenario) return;
    rosterHostStep(st);
    const team=st.warriors.filter(w=>w && !w.gone && !["gone","left"].includes(st.room?.st?.[w.addr]));
    const hasDefender=team.some(w=>w.alive);
    if(!hasDefender && !this.defense) {this.finish(false,"All warriors were devirtualized.");return;}
    st.mission.age+=dt;
    if(this.downloading && !st.allyAelita) {
      const human=team.find(w=>w.charId===1);
      if(!human || rosterSeat(st,human.seat)?.status===LY_STATUS.eliminated) {
        this.ensureEscort();
        Object.assign(st.mission,{phase:LY_PHASE.waiting,target:255,age:0,arrived:false,divert:false});
        st.allyAelita.alive=false;
      }
    }
    const ai=st.allyAelita;
    if(ai && !ai.alive) {
      this.reviveAt??=st.elapsed+LY_COOP.respawnDelay;
      if(st.elapsed>=this.reviveAt) {
        const anchor=team.find(w=>w.alive && !w.carthageTrip && w.grounded)||st.spawnPads[0];
        Object.assign(ai,findSafeSpawn(st,[anchor]),{hp:100,vx:0,vy:0,vz:0,navRoute:null,brain:null,flags:3});
        startVirtualization(st,ai,1);
        this.reviveAt=null;
      }
    }
    if(st.travel?.locked && !this.downloading) return;
    if(this.defense) {
      if(!this.waveSpawned) {
        this.spawnWave();
      } else if(!st.monsters.some(m=>m.alive)) {
        if(this.wave===3) {this.finish(true,"All three waves cleared. Core secured.",S5_ENDINGS.CORE_WIN);return;}
        st.wave=++this.wave;
        this.spawnWave();
      } else if(!hasDefender && !st.monsters.some(m=>m.alive &&
          (m.s5Role===S5_ROLE.CORE_ATTACKER || m.s5Role===S5_ROLE.WILLIAM_BOSS))) {
        // Hunters can wipe the squad after its last Core attacker is defeated.
        // Keep one actual shooter in that wave so this cannot strand a live
        // Core in a match with no attackers or defenders.
        this.spawn(6,-2.6,-32,15.2,S5_ROLE.CORE_ATTACKER,{x:-2.55,y:-32,z:11.4});
      }
    } else if(this.phase==="FIND_KEY") {
      if(!this.timerRunning && team.some(hasCrossedKeyGateway)) this.timerRunning=true;
      this.stepKeyRunWaves(dt,team);
      if(this.timerRunning) {
        this.timerSeconds=Math.max(0,this.timerSeconds-(this.realDt??dt));
        if(this.timerSeconds<1e-7) {
          this.timerSeconds=0;
          this.finish(false,"Time expired. The maze collapsed.",S5_ENDINGS.MAZE_LOSS);
        }
      }
    } else {
      this.stepKeyRunWaves(dt,team);
      this.stepEscort(entityByChar(st,1),dt);
    }
    if(!this.downloading && ai?.alive && !(ai.virtT>0)) {
      if(ai.carthageTrip) tickWarriorAbility(ai,dt);
      else stepWarriorAI(st,ai,dt);
    }
  }
}
