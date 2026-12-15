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
const S5_KEY_SECONDS=150;
// Core Defense has only three finite waves. Give hunter identities a scoped
// band inside the existing uint8 id, so a Creeper retains its assignment after
// taking a transfer into the Core. No packet bytes or global spawn IDs change.
const S5_HUNTER_ID_BASE=64, S5_WAVE_ID_WIDTH=10;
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
    this.spawnIn=this.hunterCd=0;
    this.huntersSeeded=false;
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
        else {this.spawnKeyRunHunters();this.huntersSeeded=true;}
      }
    }
  }

  startMatch() {
    const st=this.st;
    if(!st.isHost || !this.scenario || this.status!=="ACTIVE" || st.travel?.started) return;
    if(st.travel) st.travel.started=true;
    if(this.defense) {
      if(!st.monsters.some(m=>m.alive)) this.spawnWave();
    } else {
      // Spawn opening arena hunters before crossing the gateway or starting the timer.
      if(!st.monsters.some(m=>m.alive)) this.spawnKeyRunHunters();
      this.huntersSeeded=true;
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
    if(!this.defense && (this.st.monsters||[]).some(m=>m.alive)) this.huntersSeeded=true;
    if(this.defense && (this.st.monsters||[]).some(m=>m.alive)) this.waveSpawned=this.wave;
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
    if(!this.st.isHost || !this.defense || this.status!=="ACTIVE" || !(amount>0)) return;
    for(let i=0;i<3 && amount>0;i++) {
      if(!this.coreLayers[i]) continue;
      const lost=Math.min(this.coreLayers[i],amount);
      this.coreLayers[i]-=lost;
      amount-=lost;
      this.flash(i);
    }
    this.syncScene();
    if(!this.coreLayers[2]) this.finish(false,"The Core of Lyoko was destroyed.",S5_ENDINGS.CORE_LOSS);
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

  spawn(type,x,y,z,role=S5_ROLE.CORE_ATTACKER,post=null) {
    const st=this.st;
    const id=this.defense?this.defenseMonsterId(role):nextMonsterId(st);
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

  spawnKeyRunHunters(count=3) {
    const st=this.st;
    st.monsters=st.monsters.filter(m=>m.alive);
    const living=st.warriors.filter(w=>w?.alive && !w.gone && !w.corrupt);
    const inArena=!living.length || living.some(w=>w.y>=0 && w.y<22 && Math.hypot(w.x,w.z)<=22.5);
    const spots=inArena
      ? [[-9,6,-5,0],[9,6,-5,1],[10,6,-12,6]]
      : [[-14,13.94,-46,0],[14,13.94,-46,6],[18,26,-42,1],[0,81.982,-64,6]];
    let needed=Math.max(0,count-st.monsters.length);
    for(const [x,y,z,type] of spots) {
      if(needed<=0) break;
      this.spawn(type,x,y,z,S5_ROLE.PLAYER_HUNTER);
      needed--;
    }
  }

  maintainKeyRunHunters(dt) {
    if(this.defense || this.phase!=="FIND_KEY" || this.status!=="ACTIVE") return;
    const alive=this.st.monsters.filter(m=>m.alive).length;
    const want=this.timerRunning?3:2;
    if(alive>=want) {this.hunterCd=0;return;}
    if((this.hunterCd=(this.hunterCd||0)-dt)<=0) {
      this.spawnKeyRunHunters(want);
      this.hunterCd=6.5;
    }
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
    // Dual-role pressure: spawn active Player Hunters from match start.
    const team=st.warriors.filter(w=>w?.alive && !w.gone && !w.corrupt);
    const inCore=team.some(w=>w.y<-5);
    const hunterSpots=inCore
      ? [[-6,-32,17.5,0],[6,-32,17.5,6]]
      : [[-4,13.94,-36,0],[4,13.94,-36,0]];
    for(const [x,y,z,type] of hunterSpots) this.spawn(type,x,y,z,S5_ROLE.PLAYER_HUNTER);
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
    const harass=(m.cycle||0)%3===2 && opponent && aiDist(m,opponent)<11;
    const target=harass?{x:opponent.x,y:opponent.y+.9,z:opponent.z}:S5_CORE;
    const seat=harass?opponent.seat:255;
    const attack=monsterAttackChoice(st,m,target,12);
    beginMonsterCast(m,attack,target,seat);
    queueEv(st,{k:"mon_cast",by:254,tgt:m.id,v1:attack,v2:seat,a:target.x,b:target.y,c:target.z});
  }

  stepCarthageHunter(m,dt) {
    const st=this.st;
    const tgt=nearestWarrior(st,m);
    if(!tgt) return stepMonsterEncounter(st,m,dt);
    if(m.type!==7 && Math.abs(m.y-tgt.y)>9) {
      if(m.cast) {updateMonsterCast(st,m,dt);return;}
      const graph=typeof carthageNav==="function"?carthageNav(st):null;
      const route=graph && typeof carthagePath==="function"?carthagePath(graph,m,tgt):null;
      const wp=route?.points?.[0];
      if(wp) {
        m.s5Relocate=0;
        if(wp.transfer && Math.hypot(m.x-wp.x,m.z-wp.z)<2.2) {
          m.x=wp.transfer.x;m.y=wp.transfer.y;m.z=wp.transfer.z;m.vy=0;
        } else {
          advanceGroundMonster(st,m,wp,LY_MON_DEFS[m.type]?.spd||4,dt);
          m.yaw=lerpAngle(m.yaw,Math.atan2(wp.x-m.x,wp.z-m.z),1-Math.exp(-dt*6));
        }
        return;
      }
      // Cross disconnected Sector 5 chambers cleanly when no bridge path exists.
      m.s5Relocate=(m.s5Relocate||0)+dt;
      if(st.isHost && m.s5Relocate>3.2) {
        m.s5Relocate=0;
        if(tgt.y<-5) {m.x=Math.sign(m.x||1)*4.5;m.y=-32;m.z=17.5;}
        else if(tgt.y>60) {m.x=Math.sign(m.x||1)*5;m.y=81.982;m.z=-64;}
        else if(tgt.y>20) {m.x=20;m.y=26;m.z=-42;}
        else if(tgt.z<-22) {m.x=Math.sign(m.x||1)*10;m.y=13.94;m.z=-46;}
        else {m.x=Math.sign(m.x||1)*7.5;m.y=6;m.z=-4;}
        m.vy=0;
      }
      return;
    }
    m.s5Relocate=0;
    return stepMonsterEncounter(st,m,dt);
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
    this.spawnIn=0;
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
    const onDeck=a.y>80 && a.z< -55;
    // An AI escort can arrive ahead of a human taking the stairs. Wait for
    // a defender on the terrace before starting the ambush.
    if(m.phase===P.waiting && (!onDeck || (a.ai && !st.warriors.some(w=>w.alive && w.y>80 && w.z< -52)))) return;
    if(onDeck && (this.spawnIn-=dt)<=0) {
      const live=st.monsters.filter(o=>o.alive);
      st.monsters=live;
      if(live.length<3) {
        const x=live.some(o=>o.x<0)?5.2:-5.2;
        this.spawn(6,x,81.982,-66);
      }
      this.spawnIn=5.5;
    }
    if(m.phase===P.waiting) {
      if(scyEligible(st,a)) beginStalk(st,a);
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
    const held=st.warriors.some(w=>w?.alive && !w.gone && !missionControlsWarrior(st,w) &&
      this.atScreen(w) && this.holds.get(w.seat)>st.elapsed);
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
    if(!team.some(w=>w.alive)) {this.finish(false,"All warriors were devirtualized.");return;}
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
      }
    } else if(this.phase==="FIND_KEY") {
      if(!this.huntersSeeded) {this.spawnKeyRunHunters();this.huntersSeeded=true;}
      this.maintainKeyRunHunters(dt);
      if(!this.timerRunning && team.some(hasCrossedKeyGateway)) this.timerRunning=true;
      if(this.timerRunning) {
        this.timerSeconds=Math.max(0,this.timerSeconds-(this.realDt??dt));
        if(this.timerSeconds<1e-7) {
          this.timerSeconds=0;
          this.finish(false,"Time expired. The maze collapsed.",S5_ENDINGS.MAZE_LOSS);
        }
      }
    } else this.stepEscort(entityByChar(st,1),dt);
    if(!this.downloading && ai?.alive && !(ai.virtT>0)) {
      if(ai.carthageTrip) tickWarriorAbility(ai,dt);
      else stepWarriorAI(st,ai,dt);
    }
  }
}
