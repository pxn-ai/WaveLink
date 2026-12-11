// Co-op mission rules. The host owns the Scyphozoa, corruption, the player roster
// (respawn allowance, match-wide warrior registry, replacement requests), the AI
// warriors and the outcome. Ordinary players still own their movement and their
// incoming combat damage. Warrior entities are identified by character: every
// character is selected at most once per match, so a character ID names one entity.
const LY_PHASE={waiting:0,stalking:1,grabbing:2,possessed:3,reaching:4,returning:5};
const LY_ARRIVAL=20, LY_GRAB_TIME=3.5, LY_CODE_TIME=3;
const LY_STATUS={active:0,respawning:1,choosing:2,spectating:3,eliminated:4};
const LY_NO_CHAR=7;
// Gameplay parameters. Values are design choices, tuned in tests/lyoko-gameplay.cjs.
const LY_COOP={
  respawns:3,          // revirtualizations per human player per match (initial virtualization excluded)
  respawnDelay:3,      // s from devirtualization to revirtualization
  protect:2,           // s of spawn protection after any virtualization; attacks are disabled meanwhile
  virtTime:1.3,        // s of avatar assembly before the warrior is controllable
  reachTime:.6,        // s of visible tentacle reach before restraint is confirmed (not part of the 3.5 s window)
  release:.45,         // s to lower a released captive safely to the floor
  retreat:6,           // s the Scyphozoa withdraws after a capture or a rescue
  arrival:LY_ARRIVAL,  // s before the Scyphozoa first appears
  lift:.85,            // suspension height above the floor during a capture
};

function newLyokoMission() {
  return {phase:LY_PHASE.waiting,target:255,converted:[],divert:false,age:0,ageAt:0,sx:0,sy:0,sz:0,vx:0,vy:0,vz:0,
    retaliate:-1,anger:0,roster:null,outcomeT:0,arrived:false,heading:0};
}

// ------------------------------------------------------------------ entities
function missionEntities(st) {
  const out=[];
  for(const w of st.warriors) if(w) out.push(w);
  if(st.allyAelita) out.push(st.allyAelita);
  for(const o of st.orphans||[]) out.push(o);
  return out;
}

function entityByChar(st,c) {
  if(c==null || c<0 || c>4) return null;
  return missionEntities(st).find(e=>e.charId===c && !e.gone) || null;
}

function seatOfEntity(st,e) {
  return e && e.seat>=0 && e.seat<4 && st.warriors[e.seat]===e ? e.seat : -1;
}

function missionCaptive(st) {
  const m=st.mission;
  return m ? entityByChar(st,m.target) : null;
}

function isPossessed(st,w) { return !!(w && w.corrupt && !w.gone); }

function missionControlsWarrior(st,w) {
  const m=st.mission;
  if(!w || !m) return false;
  if(w.corrupt || w.recoverHold) return true;
  if(w.charId!==m.target) return false;
  return m.phase===LY_PHASE.grabbing || (m.phase===LY_PHASE.returning && missionAge(st)<LY_COOP.release);
}

// Phase age reconstructed locally from the last host snapshot.
function missionAge(st) {
  const m=st.mission;
  if(!m) return 0;
  return st.isHost ? m.age : m.age+Math.max(0,(st.elapsed||0)-(m.ageAt||0));
}

function makeMissionActors(st) {
  st.orphans=[];
  if (!st.warriors.some(w=>w.charId===1)) {
    const pad=st.spawnPads[st.warriors.length%st.spawnPads.length];
    st.allyAelita={...pad,seat:4,charId:1,name:"Aelita (AI)",ai:true,alive:true,hp:100,
      yaw:pad.yaw,pitch:0,vx:0,vy:0,vz:0,grounded:true,flags:3,vehicleT:0,abilityT:0,score:0,kills:0,deaths:0};
    if(st.webgl) loadEntityModel(st,st.allyAelita);
  }
  st.mission.roster=newRoster(st);
  if(st.webgl && typeof loadScyphozoa==="function") loadScyphozoa(st);
}

function loadEntityModel(st,w) {
  if(!st.webgl || typeof LYOKO==="undefined") return;
  const slug=LY_CHARS[w.charId]?.slug || "odd";
  LYOKO.loadModel(slug,{targetHeight:1.80}).then(res=>{
    if(LYOKO.state!==st || !st.scene || !res.root || w.gone || w.disposed) {disposeLyokoObject(res.root,st);return;}
    w.model=res;
    res.root.position.set(w.x,w.y,w.z);
    st.scene.add(res.root);
  });
}

function disposeEntityModel(st,w) {
  w.disposed=true;
  if(w.model?.root) {
    if(typeof clearAvatarEffects==="function") clearAvatarEffects(st,w);
    w.model.root.removeFromParent();
    disposeLyokoObject(w.model.root,st);
  }
  w.model=null;
}

// ------------------------------------------------------------------ roster (host-authoritative, replicated)
function newRoster(st) {
  let used=0;
  for(const w of st.warriors) used|=1<<w.charId;
  if(st.allyAelita) used|=2;
  return {used,ver:0,seats:st.warriors.map(w=>({char:w.charId,status:LY_STATUS.active,left:LY_COOP.respawns,
    deathsSeen:w.deaths||0,sawDown:false}))};
}

function rosterSeat(st,seat) { return st.mission?.roster?.seats[seat] || null; }

function availableChars(st) {
  const used=st.mission?.roster?.used ?? 0;
  return [0,1,2,3,4].filter(c=>!((used>>c)&1));
}

function packRosterSeat(rs) {
  return (rs.status&7) | ((Math.min(3,rs.left)&3)<<3) | ((rs.char&7)<<5);
}

function unpackRosterSeat(b) {
  return {status:b&7,left:(b>>3)&3,char:(b>>5)&7};
}

function bumpRoster(st) { if(st.mission?.roster) st.mission.roster.ver++; }

// Corruption itself never consumes a respawn. A loyal death consumes one if any remain.
function onLoyalDeath(st,seat) {
  const rs=rosterSeat(st,seat);
  if(!rs) return;
  if(rs.left>0) {rs.left--;rs.status=LY_STATUS.respawning;}
  else rs.status=LY_STATUS.eliminated;
  rs.sawDown=true;
  bumpRoster(st);
}

function rosterHostStep(st) {
  const r=st.mission.roster;
  if(!r) return;
  st.warriors.forEach((w,seat)=>{
    const rs=r.seats[seat];
    if(!rs || !w) return;
    const deaths=w.deaths||0;
    if(deaths>rs.deathsSeen) {
      rs.deathsSeen=deaths;
      if(rs.status===LY_STATUS.active && !w.corrupt) onLoyalDeath(st,seat);
    }
    if(!w.alive) {rs.sawDown=true;w.recoverHold=false;}
    if(rs.status===LY_STATUS.respawning && rs.sawDown && w.alive && !w.corrupt && !w.recoverHold) {
      rs.status=LY_STATUS.active;bumpRoster(st);
    }
  });
}

// Requests travel as "swap" events: tgt is the requested character or 255 to spectate.
function handleSwapRequest(st,seat,c) {
  const m=st.mission,r=m?.roster,rs=r?.seats[seat];
  if(!st.isHost || !rs || st.matchOver) return false;
  if(![LY_STATUS.choosing,LY_STATUS.spectating].includes(rs.status)) return false;
  if(c===255) {
    if(rs.status===LY_STATUS.choosing) {rs.status=LY_STATUS.spectating;bumpRoster(st);}
    return true;
  }
  if(!(c>=0 && c<=4) || (r.used>>c)&1) return false;
  r.used|=1<<c;
  Object.assign(rs,{char:c,status:LY_STATUS.active,sawDown:false});
  bumpRoster(st);
  syncSeatEntities(st);
  return true;
}

function requestSwap(st,c) {
  const me=st.warriors[st.meSeat];
  if(!me || st.spec || st.mode!==1) return;
  st.swapRequest={c,at:st.elapsed};
  if(st.isHost) handleSwapRequest(st,st.meSeat,c);
  else queueEv(st,{k:"swap",by:st.meSeat,tgt:c,a:0,b:0,c:0,v1:(st.swapNonce=(st.swapNonce||0)+1)&255,v2:0});
}

// Every station keeps one entity per seat for the seat's current character.
// A corrupted entity left behind by a replacement becomes an ownerless XANA warrior.
function syncSeatEntities(st) {
  const r=st.mission?.roster;
  if(!r) return;
  r.seats.forEach((rs,seat)=>{
    const cur=st.warriors[seat];
    if(!cur || rs.char===LY_NO_CHAR || cur.charId===rs.char) return;
    if(cur.corrupt && !cur.gone) {
      cur.seat=8+cur.charId;cur.orphan=true;cur.addr=null;
      (st.orphans??=[]).push(cur);
    } else disposeEntityModel(st,cur);
    const w=makeWarriorEntity(st,seat,rs.char,cur);
    st.warriors[seat]=w;
    if(seat===st.meSeat && !st.spec) beginReplacement(st,w,cur);
    else w.alive=false;    // remote replacement appears with its "virt" event or first live state
  });
}

function makeWarriorEntity(st,seat,charId,from) {
  const w={seat,addr:from?.addr,name:from?.name||`P${seat+1}`,charId,x:from?.x??0,y:from?.y??0,z:from?.z??0,
    vx:0,vy:0,vz:0,yaw:from?.yaw??0,pitch:0,hp:100,alive:true,respawnT:0,
    score:from?.score||0,kills:from?.kills||0,deaths:from?.deaths||0,flags:FLAG_ALIVE|FLAG_GROUNDED,grounded:true,
    vehicleT:0,vehicleHp:0,vehicleKind:OWN_VEHICLE[charId],shieldT:0,abilityT:0,attackT:0,cooldown:0,fireCd:0,
    remote:null,model:null};
  loadEntityModel(st,w);
  return w;
}

// The local player virtualizes the replacement on safe ground near the abandoned
// warrior or a loyal teammate.
function beginReplacement(st,w,old) {
  const anchors=[old,...loyalTargets(st).filter(q=>q!==w)].filter(Boolean);
  const spot=findSafeSpawn(st,anchors,{avoid:old});
  Object.assign(w,{x:spot.x,y:spot.y,z:spot.z,yaw:spot.yaw,alive:true,hp:100});
  startVirtualization(st,w,2);
  queueEv(st,{k:"virt",by:w.seat,tgt:w.charId,a:w.x,b:w.y,c:w.z,v1:2,v2:0});
}

// ------------------------------------------------------------------ safe spawning
function spawnSpotClear(st,x,y,z) {
  if(y==null || y<=(st.killY??-1e9)+1) return false;
  if(typeof navStandClear==="function" && !navStandClear(st,x,y,z,.55,1.9)) return false;
  for(const site of st.towers||[]) if(Math.hypot(x-site.x,z-site.z)<5) return false;
  for(const m of st.monsters||[]) if(m.alive && Math.hypot(m.x-x,m.z-z)<6) return false;
  for(const q of missionEntities(st)) if(q.alive && Math.hypot(q.x-x,q.z-z)<1.3 && Math.abs(q.y-y)<2) return false;
  return true;
}

function findSafeSpawn(st,anchors,opts={}) {
  const list=[].concat(anchors).filter(a=>a && Number.isFinite(a.x));
  for(const a of list) {
    if(a.inTower) continue;
    for(const r of [3,4.5,6,8,10]) for(let k=0;k<12;k++) {
      const ang=k*Math.PI/6+(a.yaw||0)+Math.PI;
      const x=a.x+Math.sin(ang)*r, z=a.z+Math.cos(ang)*r;
      const y=groundHeightAt(st,x,(a.y??0)+2.5,z,.3,true);
      if(y==null || Math.abs(y-(a.y??y))>4) continue;
      if(opts.avoid && Math.hypot(x-opts.avoid.x,z-opts.avoid.z)<2.5) continue;
      if(!spawnSpotClear(st,x,y,z)) continue;
      return {x,y,z,yaw:Math.atan2(x-a.x,z-a.z)};
    }
  }
  const pad=st.spawnPads[Math.max(0,list[0]?.seat??0)%st.spawnPads.length]||{x:0,y:0,z:0,yaw:0};
  return {x:pad.x,y:pad.y,z:pad.z,yaw:pad.yaw||0};
}

// ------------------------------------------------------------------ lifecycle hooks (visuals live in lyoko-avatar.js)
function startVirtualization(st,w,kind=0,delay=0) {
  w.virtT=LY_COOP.virtTime+delay;
  w.protectT=LY_COOP.protect+delay;
  w.alive=true;w.gone=false;w.devirtT=0;
  if(typeof beginAvatarTransition==="function") beginAvatarTransition(st,w,"virt",{kind,delay});
}

function startDevirtualization(st,w,opts={}) {
  if(typeof beginAvatarTransition==="function") beginAvatarTransition(st,w,"devirt",opts);
}

// ------------------------------------------------------------------ Scyphozoa targeting and capture (host)
function scyEligible(st,e) {
  return !!(e && e.alive && !e.gone && !e.corrupt && !e.inTower && !(e.virtT>0) && !(e.protectT>0) && !e.levitation);
}

function chooseScyTarget(st) {
  const m=st.mission;
  const aelita=missionEntities(st).find(e=>e.charId===1 && !e.corrupt && !e.gone);
  if(m.divert) {
    const current=entityByChar(st,m.target);
    if(current && current.charId!==1 && scyEligible(st,current)) return current;
    const others=missionEntities(st).filter(e=>e.charId!==1 && scyEligible(st,e));
    if(others.length) {
      const d=e=>Math.hypot(e.x-m.sx,e.y-m.sy,e.z-m.sz);
      return others.reduce((a,b)=>d(b)<d(a)?b:a);
    }
    m.divert=false;
  }
  return scyEligible(st,aelita)?aelita:null;
}

function beginStalk(st,w) {
  const m=st.mission;
  m.phase=LY_PHASE.stalking;m.age=0;m.target=w.charId;
  // First arrival: appear behind and above the victim, never on top of it.
  if(!m.arrived) {
    const spot=scyArrivalPoint(st,w);
    Object.assign(m,{sx:spot.x,sy:spot.y,sz:spot.z,vx:0,vy:0,vz:0,arrived:true,heading:Math.atan2(w.x-spot.x,w.z-spot.z)});
  }
}

function confirmRestraint(st,w) {
  const m=st.mission;
  m.phase=LY_PHASE.grabbing;m.age=0;
  Object.assign(w,{vehicleT:0,shieldT:0,abilityT:0,vx:0,vy:0,vz:0,levitation:null,liftTo:null});
  w.flags &= ~(FLAG_VEHICLE|FLAG_ABILITY|FLAG_SHIELD);
  w.capture={floor:w.y,x:w.x,z:w.z,lift:scyLiftClearance(st,w)};
}

function releaseCapture(st,interrupted) {
  const m=st.mission,w=missionCaptive(st);
  if(interrupted && w?.charId===1) {
    // Retreat, then try another loyal warrior before returning to Aelita.
    m.divert=missionEntities(st).some(e=>e.charId!==1 && scyEligible(st,e));
  } else if(interrupted) m.divert=false;
  m.phase=LY_PHASE.returning;m.age=0;
  if(w) w.releaseFrom=w.y;
}

function completeCorruption(st,w) {
  const m=st.mission;
  w.corrupt=true;
  Object.assign(w,{vehicleT:0,frozenT:0,venomT:0,shieldT:0,abilityT:0,levitation:null,gateRoute:null,
    flightLeg:null,cruiseY:null,navRoute:null,codeTime:0,landT:LY_COOP.release,releaseFrom:w.y});
  if(w.charId===1) {
    w.hp=Math.min(300,w.hp+200);
    m.phase=LY_PHASE.possessed;m.target=1;
  } else {
    if(!m.converted.includes(w.charId)) m.converted.push(w.charId);
    m.divert=false;m.phase=LY_PHASE.returning;
  }
  m.age=0;
  const seat=seatOfEntity(st,w),rs=rosterSeat(st,seat);
  if(rs) {
    rs.status=availableChars(st).length?LY_STATUS.choosing:LY_STATUS.spectating;
    bumpRoster(st);
  }
}

function stepScyphozoaHost(st,dt) {
  const m=st.mission,P=LY_PHASE;
  const captive=missionCaptive(st);
  if(m.phase===P.waiting) {
    if(m.age>=LY_COOP.arrival) {const t=chooseScyTarget(st);if(t) beginStalk(st,t);}
  } else if(m.phase===P.stalking) {
    const t=chooseScyTarget(st);
    if(!t) {hoverScyphozoa(st,dt);return;}
    m.target=t.charId;
    moveScyphozoa(st,t,dt,false);
    if(scyCanReach(st,t,1)) {m.phase=P.reaching;m.age=0;}
  } else if(m.phase===P.reaching) {
    if(!scyEligible(st,captive)) {m.phase=P.stalking;m.age=0;return;}
    moveScyphozoa(st,captive,dt,true);
    if(!scyCanReach(st,captive,1.3)) {m.phase=P.stalking;m.age=0;return;}
    if(m.age>=LY_COOP.reachTime) confirmRestraint(st,captive);
  } else if(m.phase===P.grabbing) {
    if(!captive?.alive || captive.inTower || captive.gone) {releaseCapture(st,false);return;}
    holdCaptive(st,captive,dt);
    if(m.age>=LY_GRAB_TIME) completeCorruption(st,captive);
  } else if(m.phase===P.returning) {
    if(captive && !captive.corrupt && m.age<LY_COOP.release+.05) lowerCaptive(st,captive);
    retreatScyphozoa(st,dt);
    if(m.age>=LY_COOP.retreat) {const t=chooseScyTarget(st);if(t) beginStalk(st,t);}
  } else if(m.phase===P.possessed) retreatScyphozoa(st,dt);
}

function holdCaptive(st,w,dt) {
  const c=w.capture||(w.capture={floor:w.y,x:w.x,z:w.z,lift:scyLiftClearance(st,w)});
  const k=clamp(st.mission.age/.5,0,1),ease=k*k*(3-2*k);
  w.x=c.x;w.z=c.z;w.y=c.floor+c.lift*ease;
  w.vx=w.vz=0;w.vy=0;w.grounded=false;
  moveScyphozoa(st,w,dt,true);
}

function lowerCaptive(st,w) {
  const c=w.capture;
  const t=clamp(st.mission.age/LY_COOP.release,0,1);
  const floor=c?.floor ?? groundHeightAt(st,w.x,w.y+.5,w.z,.3) ?? w.y;
  w.y=lerp(w.releaseFrom??w.y,floor,t*t);
  if(t>=1) {w.capture=null;w.grounded=true;}
}

// A captive cannot be lifted through a ceiling. Clamp the suspension under any overhang.
function scyLiftClearance(st,w) {
  let lift=LY_COOP.lift;
  const head={x:w.x,y:w.y+1.8,z:w.z},top={x:w.x,y:w.y+1.8+lift+.3,z:w.z};
  if(st.terrain) {
    const hit=sectorWallHit(st.terrain,head,top,true);
    if(hit<1) lift=Math.max(0,(top.y-head.y)*hit-.3);
  }
  for(const c of st.ceilings||[]) {
    if(w.x>c.minX && w.x<c.maxX && w.z>c.minZ && w.z<c.maxZ && c.minY>w.y) lift=Math.min(lift,Math.max(0,c.minY-w.y-2.15));
  }
  return lift;
}

// ------------------------------------------------------------------ the host's mission step
function stepMission(st,dt) {
  const m=st.mission;
  if(!m || !st.isHost || st.matchOver) return;
  m.age+=dt;
  rosterHostStep(st);
  m.anger=Math.max(0,m.anger-dt);
  for(const e of missionEntities(st)) if(e.corrupt && e.alive && !e.gone) stepPossessed(st,e,dt);
  stepScyphozoaHost(st,dt);
  const ally=st.allyAelita;
  if(ally?.alive && !ally.corrupt && !missionControlsWarrior(st,ally) && m.phase>0 && !(ally.virtT>0)) stepCodeRunner(st,ally,0,dt);
  m.outcomeT-=dt;
  if(m.outcomeT<=0) {m.outcomeT=.25;checkMissionOutcome(st);}
}

// Ends a match that no longer has a victory or recovery path.
function checkMissionOutcome(st) {
  const m=st.mission,r=m.roster;
  if(st.matchOver || !r) return;
  const aelitaSeat=st.warriors.findIndex(w=>w && w.charId===1 && !w.orphan);
  const aelita=missionEntities(st).find(e=>e.charId===1 && !e.gone);
  if(aelitaSeat>=0 && r.seats[aelitaSeat]?.status===LY_STATUS.eliminated && !aelita?.corrupt) {
    finishMatch(st,"X.A.N.A.","Aelita was permanently devirtualized");return;
  }
  if(!aelita) {finishMatch(st,"X.A.N.A.","No Aelita remains to enter Code Lyoko");return;}
  if(aelita.corrupt) {
    const free=availableChars(st).length>0;
    const fighters=r.seats.filter(rs=>[LY_STATUS.active,LY_STATUS.respawning].includes(rs.status) ||
      (free && [LY_STATUS.choosing,LY_STATUS.spectating].includes(rs.status)));
    if(!fighters.length) finishMatch(st,"X.A.N.A.","No loyal warriors remain to stop corrupted Aelita");
  }
}

// ------------------------------------------------------------------ AI walking and Code runs
// Local steering around bodies the navigation grid does not know about: teammates,
// monsters, corrupted warriors and parked vehicles. Returns a unit direction.
function aiSteerAround(st,w,dirX,dirZ) {
  let sx=0,sz=0;
  const consider=(x,y,z,r,h)=>{
    if(y>w.y+1.9 || y+h<w.y+.1) return;
    const ox=x-w.x,oz=z-w.z,d=Math.hypot(ox,oz),reach=r+.46+1.4;
    if(d<.01 || d>reach) return;
    const ahead=(ox*dirX+oz*dirZ)/d;
    if(ahead<.05) return;
    const cross=dirX*oz-dirZ*ox;
    if(Math.abs(cross)>.2) w.avoidSide=cross>0?1:-1;
    const side=w.avoidSide||1,weight=(1-d/reach)*(.4+ahead)*2;
    sx+=dirZ*side*weight;sz-=dirX*side*weight;
  };
  const actor=other=>{
    if(!other || other===w || !other.alive || other.gone || other.inTower) return;
    if(Math.abs(other.x-w.x)>5 || Math.abs(other.z-w.z)>5) return;
    visitActorBodies(other,(x,y,z,r,h)=>consider(other.x+x,other.y+y,other.z+z,r,h));
  };
  for(const o of st.warriors) actor(o);
  actor(st.allyAelita);
  for(const o of st.orphans||[]) actor(o);
  for(const o of st.monsters||[]) actor(o);
  for(const pk of st.pickups||[]) {
    if(pk.kind===3 || pk.cd>0 || OWN_VEHICLE[w.charId]===pk.kind || Math.abs(pk.x-w.x)>6 || Math.abs(pk.z-w.z)>6) continue;
    if(st.warriors.some(o=>o.vehicleT && OWN_VEHICLE[o.charId]===pk.kind)) continue;
    const a=Math.atan2(-pk.x,-pk.z),cs=Math.cos(a),sn=Math.sin(a);
    vehicleBodies(pk.kind,(x,y,z,r,h)=>consider(pk.x+cs*x+sn*z,pk.y+y+.18,pk.z+cs*z-sn*x,r,h));
  }
  const len=Math.hypot(dirX+sx,dirZ+sz);
  return len>1e-6?[(dirX+sx)/len,(dirZ+sz)/len]:[dirX,dirZ];
}

function stepAIWalk(st,w,target,dt,speed,fly=false) {
  const start=actorPosition(w),dx=target.x-w.x,dz=target.z-w.z,dy=target.y-w.y;
  if(isContained(st,w)) speed*=.42;
  const dist=Math.hypot(dx,dz,fly?dy:0),k=Math.min(1,speed*dt/Math.max(.001,dist));
  const flat=Math.hypot(dx,dz);
  if(!fly && !w.inTower && flat>.3) {
    const [ux,uz]=aiSteerAround(st,w,dx/flat,dz/flat),step=Math.min(flat,speed*dt);
    w.x+=ux*step;w.z+=uz*step;
  } else {w.x+=dx*k;w.z+=dz*k;}
  if(fly) w.y+=dy*k;
  else if(!w.inTower) {
    // A short hop takes the walker over a lip of up to LY_NAV.hop.
    const reach=start.y+(typeof LY_NAV!=="undefined"?LY_NAV.hop:1.1)-.6;
    let floor=groundHeightAt(st,w.x,reach,w.z,.4,true);
    if(floor==null) {
      // Slide along a floor edge rather than stopping dead.
      for(const [x,z] of [[w.x,start.z],[start.x,w.z]]) {
        const h=groundHeightAt(st,x,reach,z,.4,true);
        if(h!=null) {w.x=x;w.z=z;floor=h;break;}
      }
    }
    if(floor==null){w.x=start.x;w.z=start.z;} else w.y=floor>start.y+.45?lerp(start.y,floor,Math.min(1,dt*14)):floor;
  }
  resolveActorMotion(st,w,start);
  w.vx=(w.x-start.x)/dt;w.vy=(w.y-start.y)/dt;w.vz=(w.z-start.z)/dt;
  if(Math.hypot(w.vx,w.vz)>.05){w.facing=Math.atan2(w.vx,w.vz);w.yaw=w.facing-Math.PI;}
  w.grounded=!fly;w.abilityT=fly && w.charId===1?1:0;
}

// Follow a grid route in Carthage. Re-plan when the walker stops making progress.
function walkCarthageRoute(st,w,goal,dt,speed,key) {
  const nav=carthageNav(st);
  if(!nav) {stepAIWalk(st,w,goal,dt,speed);return;}
  w.routeAge=(w.routeAge||0)+dt;
  if(!w.navRoute || w.navKey!==key || w.routeAge>8) {
    const route=navPath(st,nav,w,goal,{snap:5});
    w.navRoute=route?route.points.slice():[];w.navKey=key;w.routeAge=0;
  }
  // Move on to the next waypoint once close, but only early when the way to it is clear.
  const wp=w.navRoute[0], close=wp?Math.hypot(w.x-wp.x,w.z-wp.z):Infinity;
  if(close<.35 || (close<.9 && (!w.navRoute[1] || navLineClear(st,{x:w.x,y:w.y,z:w.z},w.navRoute[1])))) w.navRoute.shift();
  const p=w.navRoute[0]||goal;
  const before=actorPosition(w);
  stepAIWalk(st,w,{x:p.x,y:p.y??w.y,z:p.z},dt,speed);
  aiProgress(st,w,before,dt);
}

// Stuck detection: no progress for 1.5 s forces a new route; repeated stalls add a
// short sidestep around whatever is blocking (no teleport, no vertical pop).
function aiProgress(st,w,before,dt) {
  const moved=Math.hypot(w.x-before.x,w.z-before.z);
  w.stuckT=moved<dt*.4?(w.stuckT||0)+dt:Math.max(0,(w.stuckT||0)-dt*2);
  if(w.sidestep?.t>0) {
    w.sidestep.t-=dt;
    const s=actorPosition(w);
    w.x+=w.sidestep.x*dt*3;w.z+=w.sidestep.z*dt*3;
    const floor=groundHeightAt(st,w.x,w.y+.6,w.z,.3,true);
    if(floor==null || Math.abs(floor-w.y)>1.2) {w.x=s.x;w.z=s.z;w.sidestep.t=0;}
    else {w.y=floor;resolveActorMotion(st,w,s);}
  }
  if(w.stuckT>1.5) {
    w.navRoute=null;w.stuckT=0;w.stuckCount=(w.stuckCount||0)+1;
    const h=bodyHeading(w),side=w.stuckCount%2?1:-1;
    w.sidestep={t:.5,x:Math.cos(h)*side,z:-Math.sin(h)*side};
  }
}

function towerDoor(site) { return {x:site.x,y:site.y,z:site.z+5.85}; }

function stepCodeRunner(st,w,index,dt) {
  const site=st.towers[index];
  if(!site) return;
  const door=towerDoor(site);
  if(!w.inTower) {
    if(Math.hypot(w.x-door.x,w.z-door.z)<1.5 && Math.abs(w.y-site.y)<2.6) {
      Object.assign(w,{inTower:true,towerIndex:index,x:0,y:LY_INTERIOR_Y,z:4.5,abilityT:0,vx:0,vy:0,vz:0,navRoute:null});
      w.codeTime=0;return;
    }
    if(st.sector===4) {
      walkCarthageRoute(st,w,{x:door.x,y:site.y,z:door.z+1.2},dt,4.6,"tower"+index);
    } else stepFlightToTower(st,w,site,door,dt);
    return;
  }
  const upper=LY_INTERIOR_Y+LY_LIFT_HEIGHT;
  if(w.y<upper-.03) {
    if(Math.hypot(w.x,w.z)>.35) stepAIWalk(st,w,{x:0,y:w.y,z:0},dt,4);
    else {w.liftTo=upper;w.y=Math.min(upper,w.y+dt*9);w.vy=9;}
  } else {
    w.liftTo=null;w.vy=0;
    if(Math.hypot(w.x,w.z+4)>.3) stepAIWalk(st,w,{x:0,y:upper,z:-4},dt,4);
    else {
      w.codeTime=(w.codeTime||0)+dt;
      if(w.codeTime>=LY_CODE_TIME) {
        if(index===1) finishMatch(st,"X.A.N.A.","Corrupted Aelita entered Code XANA");
        else triggerCodeLyoko(st,w);
      }
    }
  }
}

// Open sectors: climb above the terrain on the way, cross, then descend over the
// surveyed landing spot in front of the door. The cruise height rises until the
// straight crossing is clear of floors and walls.
function stepFlightToTower(st,w,site,door,dt) {
  const landing={x:door.x,y:site.y,z:site.z+8.4};
  const before=actorPosition(w);
  if(w.flightSite!==site) {w.flightSite=site;w.flightLeg=null;w.cruiseY=null;}
  if(w.cruiseY==null) {
    let y=Math.max(w.y,site.y)+24;
    const blocked=h=>st.terrain && (sectorWallHit(st.terrain,{x:w.x,y:h,z:w.z},{x:landing.x,y:h,z:landing.z},true)<1 ||
      sectorWallHit(st.terrain,{x:w.x,y:h,z:w.z},{x:landing.x,y:h,z:landing.z})<1);
    while(y<150 && blocked(y)) y+=8;
    w.cruiseY=y;
  }
  const d=Math.hypot(w.x-landing.x,w.z-landing.z);
  if(!w.flightLeg) w.flightLeg=d<4?"down":"up";
  if(w.flightLeg==="up" && w.y>=w.cruiseY-.4) w.flightLeg="across";
  if(w.flightLeg==="across" && d<.5) w.flightLeg="down";
  const target=w.flightLeg==="up"?{x:w.x,y:w.cruiseY,z:w.z}
    :w.flightLeg==="across"?{...landing,y:w.cruiseY}:{x:door.x,y:site.y,z:door.z};
  stepAIWalk(st,w,target,dt,6.2,w.flightLeg!=="down" || d>1.2 || w.y>site.y+1.2);
  if(w.flightLeg==="down" && w.y<=site.y+1.2) w.grounded=true;
  // A blocked climb or crossing raises the cruise height.
  const moved=Math.hypot(w.x-before.x,w.y-before.y,w.z-before.z);
  w.stuckT=moved<dt*.5?(w.stuckT||0)+dt:0;
  if(w.stuckT>1) {w.stuckT=0;w.cruiseY=Math.min(150,(w.cruiseY||w.y)+8);w.flightLeg="up";}
}

function loyalTargets(st,actor=null) {
  return missionEntities(st).filter(w=>w.alive && !w.gone && !w.corrupt && !(w.protectT>0) &&
    combatSpace(w)===combatSpace(actor));
}

function stepPossessed(st,w,dt) {
  const m=st.mission;
  if(w.landT>0) {
    // Lower a newly possessed warrior to the floor before XANA moves it.
    w.landT=Math.max(0,w.landT-dt);
    const floor=groundHeightAt(st,w.x,w.y+.5,w.z,.3,true) ?? w.y;
    w.y=lerp(w.releaseFrom??w.y,floor,1-w.landT/LY_COOP.release);
    if(!w.landT) w.grounded=true;
    return;
  }
  const targets=loyalTargets(st,w);
  w.xanaCd=Math.max(0,(w.xanaCd||0)-dt);
  const distance=q=>Math.hypot(w.x-q.x,w.y-q.y,w.z-q.z);
  const nearest=targets.reduce((best,q)=>!best||distance(q)<distance(best)?q:best,null);
  const target=w.charId===1 ? targets.find(q=>m.anger>0 && q.seat===m.retaliate) ||
    (nearest && distance(nearest)<2?nearest:null) : nearest;
  if(target) {
    const dx=target.x-w.x,dz=target.z-w.z,range=Math.hypot(dx,dz);
    const melee=w.charId===3;
    if(w.charId!==1 && range>(melee?1.35:8)) {
      if(st.sector===4 && !w.inTower) walkCarthageRoute(st,w,target,dt,5,"hunt"+(target.seat??0)+Math.round(target.x/6)+","+Math.round(target.z/6));
      else {const before=actorPosition(w);stepAIWalk(st,w,target,dt,5);aiProgress(st,w,before,dt);}
    }
    if(range<(melee?2.5:24) && w.xanaCd===0 && (melee || !monsterLineBlocked(st,{x:w.x,y:w.y+1.2,z:w.z},{x:target.x,y:target.y+.9,z:target.z}))) {
      w.yaw=Math.atan2(-dx,-dz);w.pitch=Math.atan2(target.y-w.y,Math.max(.1,range));
      w.facing=w.yaw+Math.PI;w.attackT=.3;
      firePossessedShot(st,w,w.yaw,w.pitch);
      queueEv(st,{k:"xana_fire",by:w.charId,tgt:target.seat??255,a:w.yaw,b:w.pitch,c:0,v1:0,v2:0});
      w.xanaCd=Math.max(.7,LY_CHARS[w.charId].rof);
    }
  }
  w.attackT=Math.max(0,(w.attackT||0)-dt);
  if(w.charId===1 && !(target && m.anger>0 && distance(target)<18)) stepCodeRunner(st,w,1,dt);
}

function firePossessedShot(st,w,yaw,pitch) {
  const p=performPrimary(st,w,yaw,pitch);
  p.possessed=true;
  if(p.mesh && typeof tintPossessedShot==="function") tintPossessedShot(st,p);
}

function damageCaptive(st,w,damage,by) {
  const m=st.mission;
  if(!st.isHost || !isPossessed(st,w) || !w.alive) return;
  w.hp=Math.max(0,w.hp-damage);
  if(w.charId===1) {m.anger=2.4;m.retaliate=by;w.codeTime=0;}
  if(w.hp>0) return;
  if(w.charId===1) {
    queueEv(st,{k:"edevirt",by:by&255,tgt:1,a:w.x,b:w.y,c:w.z,v1:2,v2:0});
    startDevirtualization(st,w,{permanent:true});
    w.alive=false;
    finishMatch(st,"Lyoko Warriors","Corrupted Aelita was defeated before Code XANA");
    return;
  }
  defeatCorrupted(st,w,by);
}

// A corrupted non-Aelita warrior at zero LP. Its original player either recovers it
// with a respawn (when they did not switch) or it is permanently devirtualized.
function defeatCorrupted(st,w,by) {
  const m=st.mission,seat=seatOfEntity(st,w),rs=rosterSeat(st,seat);
  m.converted=m.converted.filter(c=>c!==w.charId);
  let outcome=0;
  if(rs && [LY_STATUS.choosing,LY_STATUS.spectating].includes(rs.status) && rs.left>0) {
    rs.left--;rs.status=LY_STATUS.respawning;rs.sawDown=false;outcome=1;
    w.recoverHold=seat!==st.meSeat;
  } else if(rs) rs.status=LY_STATUS.eliminated;
  bumpRoster(st);
  queueEv(st,{k:"edevirt",by:by&255,tgt:w.charId,a:w.x,b:w.y,c:w.z,v1:outcome,v2:0});
  applyEntityDefeat(st,w,outcome,by);
}

// Shared by the host and by stations receiving an "edevirt" event.
function applyEntityDefeat(st,w,outcome,by) {
  if(!w || w.defeatSeen===st.elapsed) return;
  w.defeatSeen=st.elapsed;
  startDevirtualization(st,w,{permanent:outcome!==1});
  const at={x:w.x,y:w.y,z:w.z,yaw:w.yaw};
  w.corrupt=false;w.alive=false;w.hp=0;
  w.vehicleT=w.abilityT=w.shieldT=0;
  if(outcome===1) {w.respawnT=LY_COOP.respawnDelay;w.recoverAt=at;}
  else {
    w.gone=true;
    if(w.orphan) st.orphanRemoval=(st.orphanRemoval||[]).concat([{w,at:st.elapsed+1.6}]);
  }
  const killer=st.warriors[by];
  if(killer && by===st.meSeat && !st.spec) {killer.score+=40;killer.kills+=1;}
}

// ------------------------------------------------------------------ snapshot over RF
function missionSnapshot(st) {
  const m=st.mission,captive=missionCaptive(st),ally=st.allyAelita,r=m.roster;
  const flags=a=>a ? ((a.inTower?1:0)|(a.towerIndex?2:0)|(a.alive?4:0)|(a.abilityT>0?8:0)) : 0;
  const corrupted=missionEntities(st).filter(e=>e.corrupt && !e.gone && e.charId!==1);
  const aelita=entityByChar(st,1);
  return {phase:m.phase,target:m.target,age:Math.round(m.age*10),sx:m.sx,sy:m.sy,sz:m.sz,
    x:captive?.x||0,y:captive?.y||0,z:captive?.z||0,hp:captive?.hp||0,flags:flags(captive),
    diverted:m.divert?1:0,
    converted:corrupted.map(e=>({c:e.charId,o:seatOfEntity(st,e)>=0?e.seat:LY_NO_CHAR,x:e.x,y:e.y,z:e.z,hp:e.hp})),
    ax:ally?.x||0,ay:ally?.y||0,az:ally?.z||0,ahp:ally?.hp||0,aflags:flags(ally),
    used:(r?.used??0)|(ally?0x80:0),
    roster:(r?.seats||[]).map(packRosterSeat),
    code:Math.round(clamp((aelita?.corrupt && aelita.inTower && aelita.towerIndex===1 ? aelita.codeTime||0 : 0)*10,0,30))};
}

function applyMissionSnapshot(st,s,restoring=false) {
  const m=st.mission;if(!m || !s) return;
  const target=s.target ?? s.seat ?? 255;
  Object.assign(m,{phase:s.phase,target,divert:!!s.diverted,age:s.age/10,ageAt:st.elapsed||0,code:(s.code||0)/10});
  // The replica Scyphozoa eases toward the authoritative body position.
  if(Number.isFinite(s.sx) && Number.isFinite(s.sy) && Number.isFinite(s.sz)) {
    const net={x:s.sx,y:s.sy,z:s.sz,at:st.elapsed||0};
    if(m.net && net.at>m.net.at+.05) {
      const span=net.at-m.net.at;
      m.vx=clamp((net.x-m.net.x)/span,-12,12);m.vy=clamp((net.y-m.net.y)/span,-12,12);m.vz=clamp((net.z-m.net.z)/span,-12,12);
    }
    m.net=net;
    if(!m.replica || restoring || Math.hypot(m.sx-s.sx,m.sy-s.sy,m.sz-s.sz)>18 || st.isHost) {
      m.sx=s.sx;m.sy=s.sy;m.sz=s.sz;m.replica=true;
    }
  }
  if(Array.isArray(s.roster) && s.roster.length) applyRosterSnapshot(st,s);
  const corrupted=new Map((s.converted||[]).map(q=>[q.c ?? q.seat,q]));
  m.converted=[...corrupted.keys()];
  if(s.phase===LY_PHASE.possessed) corrupted.set(1,null);
  ensureOrphans(st,s.converted||[]);
  for(const e of missionEntities(st)) {
    const was=!!e.corrupt;
    e.corrupt=corrupted.has(e.charId) && !e.gone;
    if(was && !e.corrupt) onReplicaRecovered(st,e);
    if(!was && e.corrupt) {e.landT=0;e.capture=null;}
  }
  function place(actor,x,y,z,hp,flags) {
    if(!actor || actor.gone) return;
    const inside=!!(flags&1),tower=(flags&2)?1:0;
    if(st.isHost || !actor.missionPosition || !!actor.inTower!==inside || actor.towerIndex!==tower ||
       Math.hypot(x-actor.x,y-actor.y,z-actor.z)>12) Object.assign(actor,{x,y,z,vx:0,vy:0,vz:0});
    actor.missionPosition={x,y,z};
    Object.assign(actor,{hp,inTower:inside,towerIndex:tower,
      alive:!!(flags&4),abilityT:(flags&8)?1:0,grounded:!(flags&8),vehicleT:0});
  }
  const captive=missionCaptive(st);
  if(captive && missionControlsWarrior(st,captive)) place(captive,s.x,s.y,s.z,s.hp,s.flags);
  for(const actor of missionEntities(st)) if(!missionControlsWarrior(st,actor)) actor.missionPosition=null;
  for(const q of s.converted||[]) place(entityByChar(st,q.c ?? q.seat),q.x,q.y,q.z,q.hp,4);
  if(st.allyAelita) place(st.allyAelita,s.ax,s.ay,s.az,s.ahp,s.aflags);
}

function applyRosterSnapshot(st,s) {
  const r=st.mission.roster ?? (st.mission.roster=newRoster(st));
  r.used=(s.used??r.used)&31;
  s.roster.forEach((b,seat)=>{
    const rs=r.seats[seat];
    if(!rs) return;
    Object.assign(rs,unpackRosterSeat(b));
  });
  syncSeatEntities(st);
}

// Late joiners and spectators create ownerless corrupted warriors they have not seen.
function ensureOrphans(st,list) {
  for(const q of list) {
    const c=q.c ?? q.seat;
    if(q.o!==LY_NO_CHAR || entityByChar(st,c)) continue;
    const w={seat:8+c,charId:c,name:LY_CHARS[c].name+" (XANA)",orphan:true,corrupt:true,alive:true,hp:q.hp,
      x:q.x,y:q.y,z:q.z,vx:0,vy:0,vz:0,yaw:0,pitch:0,flags:FLAG_ALIVE,grounded:true,vehicleT:0,abilityT:0,
      shieldT:0,attackT:0,score:0,kills:0,deaths:0};
    (st.orphans??=[]).push(w);
    loadEntityModel(st,w);
  }
}

// A replica sees its entity leave the corrupted list without the defeat event.
function onReplicaRecovered(st,e) {
  if(e.defeatSeen!=null && (st.elapsed-e.defeatSeen)<4) return;
  const rs=rosterSeat(st,seatOfEntity(st,e));
  applyEntityDefeat(st,e,rs?.status===LY_STATUS.respawning?1:0,255);
}

function stepMissionReplicas(st,dt) {
  if(!st.mission || !(dt>0)) return;
  // Ownerless warriors whose deletion effect finished are removed.
  if(st.orphanRemoval?.length) {
    st.orphanRemoval=st.orphanRemoval.filter(({w,at})=>{
      if(st.elapsed<at) return true;
      st.orphans=(st.orphans||[]).filter(o=>o!==w);
      disposeEntityModel(st,w);
      return false;
    });
  }
  if(st.isHost) return;
  const m=st.mission,t=1-Math.exp(-dt*5);
  if(m.net) {
    // Extrapolate the replica body along its measured velocity, then ease toward it.
    const ahead=Math.min(1.2,(st.elapsed||0)-m.net.at);
    const gx=m.net.x+(m.vx||0)*ahead,gy=m.net.y+(m.vy||0)*ahead,gz=m.net.z+(m.vz||0)*ahead;
    const k=1-Math.exp(-dt*3.2);
    if([gx,gy,gz].every(Number.isFinite)) {m.sx+=(gx-m.sx)*k;m.sy+=(gy-m.sy)*k;m.sz+=(gz-m.sz)*k;}
  }
  for(const actor of missionEntities(st)) {
    const goal=actor?.missionPosition;
    if(!goal) continue;
    const dx=(goal.x-actor.x)*t,dy=(goal.y-actor.y)*t,dz=(goal.z-actor.z)*t;
    actor.x+=dx;actor.y+=dy;actor.z+=dz;
    actor.vx=dx/dt;actor.vy=dy/dt;actor.vz=dz/dt;
    if(Math.hypot(actor.vx,actor.vz)>.08) {
      actor.facing=Math.atan2(actor.vx,actor.vz);actor.yaw=actor.facing-Math.PI;
    }
  }
}

function combatSpace(w) {return w?.inTower?1+(w.towerIndex||0):0;}

function canFireInside(st,w) {
  return w.inTower && missionEntities(st).some(e=>e.corrupt && e.alive && combatSpace(e)===combatSpace(w));
}

function missionActor(st,seat) {return seat===4?st.allyAelita:st.warriors[seat];}

function isContained(st,w) {
  const m=st.mission;
  if(!w?.alive || w.inTower || m?.phase!==LY_PHASE.stalking || w.charId!==m.target) return false;
  return st.monsters.filter(q=>q.alive && Math.abs(monsterFeetY(q)-w.y)<3 && Math.hypot(q.x-w.x,q.z-w.z)<6.5).length>=2;
}

// Projectile contact with the Scyphozoa body (rescue), the AI ally and corrupted warriors.
function missionShotContact(st,p,start) {
  const m=st.mission;if(!m) return false;
  const ally=st.allyAelita;
  if(p.possessed) {
    if(!ally?.alive || ally.corrupt || combatSpace(ally)!==(p.space||0) || missionControlsWarrior(st,ally) || ally.protectT>0) return false;
    if(projectileDistance(p,start,{x:ally.x,y:ally.y+.9,z:ally.z})>p.rad+.55) return false;
    if(st.isHost) damageAIAlly(st,p.dmg);
    return true;
  }
  if(!p.space && (m.phase===LY_PHASE.grabbing || m.phase===LY_PHASE.reaching) &&
     projectileDistance(p,start,{x:m.sx,y:m.sy,z:m.sz})<scyHitRadius()+p.rad) {
    if(st.isHost) releaseCapture(st,true);
    st.rescueFx=st.elapsed;
    return true;
  }
  for(const w of missionEntities(st)) {
    if(!w.corrupt || !w.alive || w.gone || combatSpace(w)!==(p.space||0) || p.ownerSeat===w.seat) continue;
    if(projectileDistance(p,start,{x:w.x,y:w.y+.9,z:w.z})<=p.rad+.55) {
      if(st.isHost) damageCaptive(st,w,p.dmg,p.ownerSeat);
      return true;
    }
  }
  return false;
}

function damageAIAlly(st,amount) {
  const ally=st.allyAelita;
  if(!st.isHost || !ally?.alive || ally.corrupt || ally.inTower || missionControlsWarrior(st,ally) || ally.protectT>0) return;
  ally.hp=Math.max(0,ally.hp-amount);
  if(!ally.hp) {
    ally.alive=false;
    queueEv(st,{k:"edevirt",by:254,tgt:1,a:ally.x,b:ally.y,c:ally.z,v1:3,v2:0});
    startDevirtualization(st,ally,{permanent:true});
    finishMatch(st,"X.A.N.A.","AI Aelita was devirtualized");
  }
}
