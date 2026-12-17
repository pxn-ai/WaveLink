// Co-op mission rules. The host owns the Scyphozoa, corruption, the player roster
// (respawn allowance, match-wide warrior registry, replacement requests), the AI
// warriors and the outcome. Ordinary players still own their movement and their
// incoming combat damage. Warrior entities are identified by character: every
// character is selected at most once per match, so a character ID names one entity.
const LY_PHASE={waiting:0,stalking:1,grabbing:2,possessed:3,reaching:4,returning:5,clear:6};
const LY_GRAB_TIME=3.5, LY_CODE_TIME=3;
const LY_STATUS={active:0,respawning:1,choosing:2,spectating:3,eliminated:4};
const LY_NO_CHAR=7;
// Gameplay parameters. Values are design choices, tuned in tests/games/lyoko/lyoko-gameplay.cjs.
const LY_COOP={
  respawns:3,          // revirtualizations per human player per match (initial virtualization excluded)
  respawnDelay:3,      // s from devirtualization to revirtualization
  protect:2,           // s of spawn protection after any virtualization; attacks are disabled meanwhile
  virtTime:1.3,        // s of avatar assembly before the warrior is controllable
  reachTime:.6,        // s of visible tentacle reach before restraint is confirmed (not part of the 3.5 s window)
  release:.45,         // s to lower a released captive safely to the floor
  retreat:6,           // s the Scyphozoa withdraws after a capture or a rescue
  encounterChance:.7, earliest:15, latest:45, // seconds from virtualization to the tower unlock window
  lift:.85,            // suspension height above the floor during a capture
};

function newLyokoMission(seed=0) {
  // An independent stream from the existing match seed survives reconnects and
  // does not change when the director draws more random numbers.
  const random=mulberry32(seed ^ 0x534359);
  const encounter=random()<LY_COOP.encounterChance;
  const unlockAt=lerp(LY_COOP.earliest,LY_COOP.latest,random());
  return {encounter,unlockAt,phase:LY_PHASE.waiting,target:255,converted:[],divert:false,age:0,ageAt:0,sx:0,sy:0,sz:0,vx:0,vy:0,vz:0,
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
  return st.isHost || st.freeRoam ? m.age : m.age+Math.max(0,(st.elapsed||0)-(m.ageAt||0));
}

function makeMissionActors(st, snapshot) {
  st.orphans=[];
  if(st.allyAelita) disposeEntityModel(st,st.allyAelita);
  st.allyAelita=null;
  const hasAlly=snapshot?.roster?.length ? !!(snapshot.used&0x80) : !st.warriors.some(w=>w.charId===1);
  if(hasAlly) addMissionAlly(st);
  st.mission.roster=newRoster(st);
  if(st.webgl && typeof loadScyphozoa==="function") loadScyphozoa(st);
}

// A full four-player team can still need a fifth, AI-controlled warrior.
function addMissionAlly(st) {
  const pad=st.spawnPads[st.warriors.length] || findSafeSpawn(st,st.spawnPads,{reservePads:true});
  st.allyAelita={...pad,seat:4,charId:1,name:"AI Aelita",ai:true,alive:true,hp:100,
    yaw:pad.yaw,pitch:0,vx:0,vy:0,vz:0,grounded:true,flags:3,vehicleT:0,abilityT:0,score:0,kills:0,deaths:0};
  if(st.webgl) loadEntityModel(st,st.allyAelita);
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
    // Copy the station identity and stats before detaching its former avatar.
    const w=makeWarriorEntity(st,seat,rs.char,cur);
    if(cur.remote?.char_id===rs.char) w.remote=cur.remote;
    if(cur.corrupt && !cur.gone) {
      cur.seat=8+cur.charId;cur.orphan=true;cur.addr=null;cur.remote=null;
      (st.orphans??=[]).push(cur);
    } else disposeEntityModel(st,cur);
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
  for(const p of st.pickups||[]) {
    if(p.kind===3 || p.space || Math.abs(p.y-y)>4 || !parkedVehicleVisible(st,p)) continue;
    let blocked=false;
    // Leave room above the hull too, including on sloped terrain.
    visitParkedBodies(p,(px,py,pz,r)=>{
      if(Math.hypot(px-x,pz-z)<r+.58) blocked=true;
    });
    if(blocked) return false;
  }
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
      if(opts.reservePads && (Math.abs(y-a.y)>1.5 || st.spawnPads.some(p=>Math.hypot(x-p.x,z-p.z)<2))) continue;
      if(!spawnSpotClear(st,x,y,z)) continue;
      return {x,y,z,yaw:Math.atan2(x-a.x,z-a.z)};
    }
  }
  const pad=st.spawnPads.find(p=>spawnSpotClear(st,p.x,p.y,p.z)) ||
    st.spawnPads[Math.max(0,list[0]?.seat??0)%st.spawnPads.length]||{x:0,y:0,z:0,yaw:0};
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
  w.brain=null;w.navRoute=null;w.aiFlight=null;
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
    if(m.age<m.unlockAt) return;
    // An uneventful unlock is permanent. No phantom target or later reroll.
    if(!m.encounter) {m.phase=P.clear;m.age=0;return;}
    const t=chooseScyTarget(st);
    if(t) beginStalk(st,t);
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

function captureLiftFraction(age) {
  const k=clamp(age/.5,0,1);
  return k*k*(3-2*k);
}

function holdCaptive(st,w,dt) {
  const c=w.capture||(w.capture={floor:w.y,x:w.x,z:w.z,lift:scyLiftClearance(st,w)});
  w.x=c.x;w.z=c.z;w.y=c.floor+c.lift*captureLiftFraction(st.mission.age);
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
  if(ally?.alive && !ally.corrupt && !missionControlsWarrior(st,ally) && !(ally.virtT>0)) stepWarriorAI(st,ally,dt);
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
    if(!fighters.length) finishMatch(st,"X.A.N.A.","No loyal warriors remain.");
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
    if(pk.kind===3 || (pk.space||0)!==vehiclePickupSpace(w) || !parkedVehicleVisible(st,pk) ||
       (OWN_VEHICLE[w.charId]===pk.kind && (pk.ownerSeat==null || pk.ownerSeat===w.seat)) ||
       Math.abs(pk.x-w.x)>6 || Math.abs(pk.z-w.z)>6) continue;
    visitParkedBodies(pk,consider);
  }
  const len=Math.hypot(dirX+sx,dirZ+sz);
  return len>1e-6?[(dirX+sx)/len,(dirZ+sz)/len]:[dirX,dirZ];
}

function stepAIWalk(st,w,target,dt,speed,fly=false) {
  const start=actorPosition(w),dx=target.x-w.x,dz=target.z-w.z,dy=target.y-w.y;
  if(isContained(st,w)) speed*=.42;
  const dist=Math.hypot(dx,dz,fly?dy:0);
  const wanted=Math.min(speed,Math.sqrt(21*dist));
  w.aiSpeed=(w.aiSpeed||0)+clamp(wanted-(w.aiSpeed||0),-14*dt,9*dt);
  speed=w.aiSpeed;
  const k=Math.min(1,speed*dt/Math.max(.001,dist));
  const flat=Math.hypot(dx,dz);
  if(!fly && !w.inTower && flat>.3) {
    const [ux,uz]=aiSteerAround(st,w,dx/flat,dz/flat),step=Math.min(flat,speed*dt);
    w.x+=ux*step;w.z+=uz*step;
    // The same capsule traverses stairs/lips; a short real hop handles a ledge
    // rated by the nav grid instead of interpolating through its vertical face.
    if(!st.carthage && w.grounded && speed>.4) {
      for(const ahead of [.55,1.05,1.55]) {
        const h=groundHeightAt(st,start.x+ux*ahead,start.y+.95,start.z+uz*ahead,.22,true);
        if(h!=null && h>start.y+.32 && h<start.y+LY_NAV.hop) {
          w.vy=Math.sqrt(44*(h-start.y+.28));w.grounded=false;break;
        }
      }
    }
    if(w.grounded) {
      const floor=groundHeightAt(st,w.x,start.y+.42,w.z,.25,true);
      if(floor==null || floor<start.y-.75) {
        // A planned lip/gap can use the ordinary jump arc, never an unbounded fall.
        const safe=groundHeightAt(st,target.x,start.y+.95,target.z,.25,true);
        if(safe!=null && flat<2.65 && Math.abs(safe-start.y)<LY_NAV.hop) {w.vy=6.9;w.grounded=false;}
        else {w.x=start.x;w.z=start.z;}
      } else if(floor>start.y) w.y=floor;
    }
  } else {w.x+=dx*k;w.z+=dz*k;}
  if(fly) w.y+=dy*k;
  else if(!w.inTower) {
    const fall=(w.grounded?0:(w.vy||0))-22*dt;
    w.y+=fall*dt;
    const floor=groundHeightAt(st,w.x,Math.max(start.y,w.y),w.z,.32,true);
    if(floor!=null && fall<=0 && w.y<=floor+.055 && start.y>=floor-.3) w.y=floor;
  }
  resolveActorMotion(st,w,start);
  w.vx=(w.x-start.x)/dt;w.vy=(w.y-start.y)/dt;w.vz=(w.z-start.z)/dt;
  if(Math.hypot(w.vx,w.vz)>.05) {
    const want=Math.atan2(w.vx,w.vz);
    w.facing=aiTurn(bodyHeading(w),want,dt*7);
    if(!w.brain?.aiming) w.yaw=aiTurn(w.yaw,w.facing-Math.PI,dt*7);
  }
  w.grounded=!fly && (w.inTower || Math.abs(w.y-(groundHeightAt(st,w.x,w.y+.6,w.z,.3,true)??Infinity))<.16);
  if(!w.inTower && w.y<(st.killY??-Infinity)) {
    if(w.corrupt) damageCaptive(st,w,w.hp,255);
    else damageAIAlly(st,w.hp);
  }
}

function aiTurn(current,target,max) {
  const d=Math.atan2(Math.sin(target-current),Math.cos(target-current));
  const value=current+clamp(d,-max,max);
  return Math.atan2(Math.sin(value),Math.cos(value));
}
function aiDist(a,b) {return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);}
function aiGroundDirect(st,w,goal) {
  if(w.inTower) return true;
  const d=Math.hypot(w.x-goal.x,w.z-goal.z);
  if(d>36 || !navLineClear(st,w,goal) || monsterLineBlocked(st,aiEye(w,.85),aiEye(goal,.85))) return false;
  let floor=w.y;
  for(let i=1,n=Math.max(1,Math.ceil(d/1.5));i<=n;i++) {
    const t=i/n,x=lerp(w.x,goal.x,t),z=lerp(w.z,goal.z,t);
    const h=groundHeightAt(st,x,floor+.65,z,.25,true);
    if(h==null || Math.abs(h-floor)>LY_NAV.hop) return false;
    floor=h;
  }
  return Math.abs(floor-goal.y)<2.2;
}
function aiRoute(st,w,goal,key) {
  const now=st.elapsed||0;
  if(!w.navRoute || w.navKey!==key ||
      (!w.navRoute.length && now-(w.routeAt??-Infinity)>3) ||
      (aiDist(w.routeGoal||goal,goal)>5 && now-(w.routeAt??0)>1.25)) {
    const direct=!(w.stuckCount>1)&&aiGroundDirect(st,w,goal);
    const grid=direct?null:warriorNav(st);
    const route=grid&&navPath(st,grid,w,goal,{snap:5,noSmooth:w.stuckCount>1,anchor:w.stuckCount>1});
    w.navRoute=direct?[goal]:route?route.points.slice():[];
    w.routeLength=direct?aiDist(w,goal):route?route.length:Infinity;
    w.navKey=key;w.routeAt=now;w.routeGoal={x:goal.x,y:goal.y,z:goal.z};
  }
  return w.navRoute;
}

function walkCarthageRoute(st,w,goal,dt,speed,key) {
  if(w.detour && (st.elapsed||0)<w.detour.until) {
    stepAIWalk(st,w,w.detour.goal,dt,speed*.8);return;
  }
  if(w.detour) {w.detour=null;w.navRoute=null;}
  const route=aiRoute(st,w,goal,key);
  let wp=route[0];
  if(wp?.transfer && aiDist(w,wp)<1.65) {
    if(st.carthage) {
      if(!startCarthageTrip(st,w,carthageLink(st,w))) return;
    } else Object.assign(w,wp.transfer,{vx:0,vy:0,vz:0,aiSpeed:0});
    route.shift();return;
  }
  if(wp && !wp.transfer && (Math.hypot(w.x-wp.x,w.z-wp.z)<(route.length>1?.66:.52) ||
      (route.length>1 && aiDist(w,wp)<1.3 && missionEntities(st).some(a=>a!==w && a.alive && aiDist(a,wp)<.85) && aiGroundDirect(st,w,route[1])))) {
    route.shift();wp=route[0];
  }
  const p=wp||(aiGroundDirect(st,w,goal)?goal:w), before=actorPosition(w);
  if(st.carthage && waitForCarthageBridge(st,w,p)) {
    w.vx=w.vy=w.vz=w.aiSpeed=0;
    return;
  }
  stepAIWalk(st,w,p,dt,speed);
  if(p!==w) aiProgress(st,w,before,dt);
}
// Stuck detection: no progress for 1.5 s forces a new route; repeated stalls add a
// short sidestep around whatever is blocking (no teleport, no vertical pop).
function aiProgress(st,w,before,dt) {
  const moved=Math.hypot(w.x-before.x,w.z-before.z);
  w.stuckT=moved<dt*.4?(w.stuckT||0)+dt:Math.max(0,(w.stuckT||0)-dt*2);
  if(w.stuckT>1.2) {
    w.navRoute=null;w.stuckT=0;w.stuckCount=(w.stuckCount||0)+1;
    w.routeStalls=(st.elapsed-w.lastStallAt<6 ? w.routeStalls : 0)+1;
    w.lastStallAt=st.elapsed;
    const h=bodyHeading(w), options=[];
    for(const a of [Math.PI/2,-Math.PI/2,Math.PI*.72,-Math.PI*.72,Math.PI]) {
      const ang=h+a,x=w.x+Math.sin(ang)*2.2,z=w.z+Math.cos(ang)*2.2;
      const y=groundHeightAt(st,x,w.y+.65,z,.28,true),p={x,y,z};
      if(y!=null && aiGroundDirect(st,w,p) && navStandClear(st,x,y,z,.48,1.82,{withTowers:true}))
        options.push(p);
    }
    if(options.length) w.detour={goal:options[(w.stuckCount-1)%options.length],until:(st.elapsed||0)+.82};
  }
}

function towerDoor(site) { return {x:site.x,y:site.y,z:site.z+5.85}; }
function towerApron(site) { return {x:site.x,y:site.y,z:site.z+8.4}; }

// Used before accepting a ride. Don't replace the runner's current combat route
// with the tower route just to estimate whether the tower is walkable.
function routeBlocked(st,w) {return w.routeStalls>=3 && st.elapsed-w.lastStallAt<6;}
function canWalkToCleanTower(st,w) {
  const site=st.towers?.[1];
  if(!site || !w.grounded || routeBlocked(st,w)) return false;
  if(w.navKey==="tower1" && w.navRoute?.length) return true;
  const now=st.elapsed||0, cached=w.walkCheck;
  if(cached && now-cached.at<.8 && aiDist(w,cached)<3) return cached.ok;
  const goal=towerApron(site);
  const direct=aiGroundDirect(st,w,goal);
  const grid=!direct && warriorNav(st);
  const ok=direct || !!(grid && navPath(st,grid,w,goal,{snap:5,costOnly:true}));
  w.walkCheck={x:w.x,y:w.y,z:w.z,at:now,ok};
  return ok;
}

function stepExitWayTower(st, w, dt) {
  if (!w.inTower) return;
  if (w.y > LY_INTERIOR_Y + 2) {
    if (Math.hypot(w.x, w.z) > .35 && w.liftTo == null) stepAIWalk(st, w, {x: 0, y: w.y, z: 0}, dt, 3.4);
    else {
      w.liftTo = LY_INTERIOR_Y;
      w.y = Math.max(LY_INTERIOR_Y, w.y - dt * 9);
      w.vy = -9;
    }
    return;
  }
  w.liftTo = null; w.vy = 0;
  if (w.z < 3.6) {
    stepAIWalk(st, w, {x: 0, y: LY_INTERIOR_Y, z: 4.2}, dt, 3.6);
    return;
  }
  const site = st.towers?.[w.towerIndex || 0];
  if (!site) return;
  w.inTower = false;
  w.x = site.x;
  w.z = site.z + 5.9;
  w.y = groundHeightAt(st, w.x, site.y + .8, w.z, 0) ?? site.y;
  w.vx = w.vy = w.vz = w.aiSpeed = 0;
  w.yaw = Math.PI;
  w.navRoute = null;
}

function stepCodeRunner(st,w,index,dt) {
  if(w.carthageTrip) return;
  const site=st.towers[index];
  if(!site) return;
  const door=towerDoor(site);
  if (w.inTower && (w.towerIndex || 0) !== index) {
    stepExitWayTower(st, w, dt);
    return;
  }
  if(!w.inTower) {
    if(entranceTower(st,w)===index && Math.hypot(w.x-door.x,w.z-door.z)<1.5 && w.grounded) {
      w.aiSpeed=0;w.vx=w.vz=0;w.yaw=aiTurn(w.yaw,0,dt*7);
      w.towerPrep=(w.towerPrep||0)+dt;
      if(w.towerPrep<.27) return;
      Object.assign(w,{inTower:true,towerIndex:index,x:0,y:LY_INTERIOR_Y,z:4.5,abilityT:0,vx:0,vy:0,vz:0,navRoute:null,towerPrep:0});
      w.codeTime=0;return;
    }
    w.towerPrep=0;
    const apron=towerApron(site);
    if(aiDist(w,apron)<1.7 && Math.abs(w.y-site.y)<1.7) w.approachingTower=index;
    if(aiDist(w,door)>10) w.approachingTower=null;
    if(w.approachingTower===index && !(w.abilityT>0)) {
      stepAIWalk(st,w,door,dt,3.2);return;
    }
    stepAIRoute(st,w,apron,dt,4.9,"tower"+index,{allowFlight:!!w.corrupt || !w.brain?.leader,urgent:true});
    return;
  }
  const upper=LY_INTERIOR_Y+LY_LIFT_HEIGHT;
  if(w.y<upper-.03) {
    if(Math.hypot(w.x,w.z)>.35 && !w.liftTo) stepAIWalk(st,w,{x:0,y:w.y,z:0},dt,3.4);
    else {
      w.towerPrep=(w.towerPrep||0)+dt;w.vx=w.vz=0;
      if(w.towerPrep>.3) {
        w.liftTo=upper;w.y=Math.min(upper,w.y+dt*9);w.vy=9;w.aiSpeed=0;
      }
    }
  } else {
    if(w.liftTo) w.terminalPrep=0;
    w.liftTo=null;w.vy=0;
    if(Math.hypot(w.x,w.z+4)>.32) stepAIWalk(st,w,{x:0,y:upper,z:-4},dt,3.3);
    else {
      w.vx=w.vz=0;w.aiSpeed=0;w.yaw=aiTurn(w.yaw,0,dt*7);
      w.terminalPrep=(w.terminalPrep||0)+dt;
      if(w.terminalPrep<.32 || Math.abs(Math.sin(w.yaw/2))>.2) return;
      w.codeTime=(w.codeTime||0)+dt;
      if(w.codeTime>=LY_CODE_TIME) {
        if(index===1) finishMatch(st,"X.A.N.A.","Code XANA accepted. Sector destroyed.","ENDING_CODE_XANA");
        else triggerCodeLyoko(st,w);
      }
    }
  }
}

const LY_AI={groundRatio:1.75,flightSpeed:7,flightReserve:1.1,preferred:5,regroup:15,
  patience:10,range:36,near:4,memory:3.4,perception:.14,horizon:Math.cos(56*Math.PI/180),
  profiles:{easy:{reaction:[.29,.56],aim:.15,lead:.42,decision:.46},
    normal:{reaction:[.16,.42],aim:.085,lead:.74,decision:.31},
    hard:{reaction:[.14,.29],aim:.045,lead:.88,decision:.24}}};

function aiFlightPlan(st,w,goal) {
  const floor=groundHeightAt(st,goal.x,goal.y+.7,goal.z,.2,true);
  if(floor==null || Math.abs(floor-goal.y)>.5 || floor<(st.killY??-Infinity)+1) return null;
  const end={x:goal.x,y:floor,z:goal.z};
  const blocked=(a,b)=>[.3,1.25].some(h=>monsterLineBlocked(st,aiEye(a,h),aiEye(b,h),true));
  for(const rise of [2.1,3.8]) {
    const altitude=Math.max(w.y,floor)+rise;
    const up={x:w.x,y:altitude,z:w.z},across={x:end.x,y:altitude,z:end.z};
    if(blocked(w,up)||blocked(up,across)||blocked(across,end)) continue;
    const seconds=(aiDist(w,up)+aiDist(up,across)+aiDist(across,end))/LY_AI.flightSpeed+.4;
    return {legs:[up,across,end],end,seconds};
  }
  return null;
}
function stepAIFlight(st,w,dt) {
  const flight=w.aiFlight;
  if(!flight || !(w.abilityT>0) || w.inTower) {w.aiFlight=null;return false;}
  if(w.abilityT<LY_AI.flightReserve && aiDist(w,flight.end)>5) {
    const below=groundHeightAt(st,w.x,w.y+.3,w.z,0,true);
    if(below!=null && below>(st.killY??-Infinity)+1 && w.y-below<LY_AI.flightSpeed*w.abilityT) {
      const exit={x:w.x,y:below,z:w.z};
      if(!monsterLineBlocked(st,aiEye(w,.3),aiEye(exit,.3),true)) {
        flight.end=exit;flight.legs=[exit];
      }
    }
  }
  const leg=flight.legs[0];
  stepAIWalk(st,w,leg,dt,LY_AI.flightSpeed,true);
  if(aiDist(w,leg)<.22) {
    flight.legs.shift();
    if(!flight.legs.length) {w.abilityT=0;w.aiFlight=null;w.grounded=true;w.vy=0;}
  }
  return true;
}
function stepAIRoute(st,w,goal,dt,speed,key,opts={}) {
  if(stepAIFlight(st,w,dt)) return;
  const route=aiRoute(st,w,goal,key);
  const walkFirst=w.corrupt && w.charId===1 && route.length>0 && !routeBlocked(st,w);
  if(!walkFirst && w.charId===1 && opts.allowFlight && w.grounded && !(w.cooldown>0) && aiDist(w,goal)>4 &&
     (opts.escape || (opts.urgent && w.routeLength/speed>LY_AI.groundRatio*aiDist(w,goal)/LY_AI.flightSpeed))) {
    const flight=aiFlightPlan(st,w,goal);
    if(flight && flight.seconds+LY_AI.flightReserve<LY_ABILITY_TIMING[1].active &&
       (opts.escape || w.routeLength/speed>flight.seconds*LY_AI.groundRatio) &&
       activateWarriorAbility(st,w,null,false)) {
      w.aiFlight=flight;return;
    }
  }
  walkCarthageRoute(st,w,goal,dt,speed,key);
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
  stepWarriorAI(st,w,dt);
}

function firePossessedShot(st,w,yaw,pitch) {
  const p=performPrimary(st,w,yaw,pitch);
  p.possessed=true;
  if(p.mesh && typeof tintPossessedShot==="function") tintPossessedShot(st,p);
  return p;
}

// Host-only warrior brain. Perception and decisions run at their own cadence; the
// movement/aim controller runs on the game step. No memory or route is sent over RF.
const LY_AI_STYLE=[
  {range:22,preferred:12,speed:6.3}, {range:22,preferred:12,speed:5.9},
  {range:17,preferred:8,speed:6}, {range:2.35,preferred:1.6,speed:6.6},
  {range:18,preferred:5,speed:6.2},
];
function aiEye(e,lift=1.18) {return {x:e.x,y:e.y+lift,z:e.z};}
function aiTargetPoint(e) {return aiEye(e,Number.isInteger(e.type)?LY_MON_DEFS[e.type].h*.55:.95);}
function aiLOS(st,w,e) {
  return combatSpace(w)===combatSpace(e) &&
    (w.inTower || !monsterLineBlocked(st,aiEye(w),aiTargetPoint(e),true));
}
function aiInView(w,e) {
  const {x,y,z}=aiTargetPoint(e),dx=x-w.x,dy=y-w.y-1.18,dz=z-w.z,d=Math.hypot(dx,dy,dz);
  if(d<LY_AI.near) return true;
  if(d>LY_AI.range || Math.abs(Math.atan2(dy,Math.hypot(dx,dz)))>.72) return false;
  const heading=bodyHeading(w);
  return (Math.sin(heading)*dx+Math.cos(heading)*dz)/Math.max(.01,Math.hypot(dx,dz))>=LY_AI.horizon;
}
function aiIncoming(st,w) {
  for(const p of st.projectiles||[]) {
    if((p.space||0)!==combatSpace(w) || (w.corrupt ? p.isMon||p.possessed : !p.isMon&&!p.possessed)) continue;
    const dx=w.x-p.x,dy=w.y+1-p.y,dz=w.z-p.z,v2=p.vx*p.vx+p.vy*p.vy+p.vz*p.vz;
    if(v2<1 || dx*dx+dy*dy+dz*dz>19*19) continue;
    const t=(dx*p.vx+dy*p.vy+dz*p.vz)/v2;
    if(t>.12 && t<.65 && Math.hypot(dx-p.vx*t,dy-p.vy*t,dz-p.vz*t)<1.15 &&
       (w.inTower || !monsterLineBlocked(st,aiEye(w),p,true))) return p;
  }
  return null;
}
function aiSupport(st,w) {
  let support=0;
  for(const m of st.monsters||[]) {
    const d=aiDist(w,m);
    if(!m.alive || d>22 || !aiLOS(st,w,m)) continue;
    support+=(d<11?1:.65)*(m.cast||m.target!=null?1:.85)*clamp(m.hp/45,.25,1);
  }
  for(const a of missionEntities(st)) if(a!==w && a.alive && a.corrupt && aiDist(w,a)<15 && aiLOS(st,w,a))
    support+=clamp(a.hp/85,.25,1);
  return support;
}
function aiAggression(support) {
  return support>=6?.2:support>=3?.39:support>=1?.61:.79;
}
function aiPerceive(st,w,b,now) {
  const entities=w.corrupt?loyalTargets(st,w):
    [...(w.inTower?[]:st.monsters||[]),...missionEntities(st).filter(e=>e.corrupt)];
  const m=st.mission;
  if(!w.corrupt && !w.inTower && [LY_PHASE.grabbing,LY_PHASE.reaching].includes(m.phase) && m.target!==w.charId) {
    const scy=b.scy??={name:"Scyphozoa",hp:1,alive:true,scy:true};
    Object.assign(scy,{x:m.sx,y:m.sy-.8,z:m.sz});
    entities.push(scy);
  } else if(b.scy) b.mem.delete(b.scy);
  const previous=b.visible;
  b.visible=entities.filter(e=>e.alive && !e.gone && !(e.protectT>0) && aiInView(w,e) && aiLOS(st,w,e));
  for(const e of b.visible) b.mem.set(e,{x:e.x,y:e.y,z:e.z,until:now+LY_AI.memory});
  for(const [e,m] of b.mem) if(!e.alive || e.gone || m.until<=now) b.mem.delete(e);
  if(b.target && !b.visible.includes(b.target) && previous.includes(b.target)) b.aiming=false;
  b.incoming=aiIncoming(st,w);
  b.support=w.corrupt&&w.charId===1?aiSupport(st,w):0;
  b.aggression=aiAggression(b.support);
}
function aiTeamDistance(st,w,a,b,now) {
  const direct=aiDist(w,a);
  if(direct>35 || w.inTower || a.inTower) return direct;
  if(direct<6 && aiGroundDirect(st,w,a)) return direct;
  const cached=b.teamPaths?.get(a);
  if(cached && now<cached.until) return cached.length;
  const grid=aiGroundDirect(st,w,a)?null:warriorNav(st);
  const route=grid&&navPath(st,grid,w,a,{snap:4,limit:2500,costOnly:true});
  const length=grid?(route?.length ?? direct+14):direct;
  (b.teamPaths??=new Map()).set(a,{length,until:now+1.65});
  return length;
}
function aiLeader(st,w,b,now) {
  const list=st.warriors.filter(a=>a!==w && a.alive && !a.corrupt && !a.gone && !a.inTower);
  const cost=a=>aiTeamDistance(st,w,a,b,now)+(a.hp<35?3:0);
  const near=list.reduce((best,a)=>!best||cost(a)<cost(best)?a:best,null);
  return list.includes(b.leader) && near && cost(b.leader)<cost(near)+7?b.leader:near;
}
function aiManoeuvre(st,w,target,d,side=0) {
  const dx=w.x-target.x,dz=w.z-target.z,span=Math.max(.1,Math.hypot(dx,dz));
  const x=target.x+(dx*d+dz*side)/span,z=target.z+(dz*d-dx*side)/span;
  const y=groundHeightAt(st,x,w.y+1.1,z,.3,true);
  return y==null?null:{x,y,z};
}
function aiTarget(st,w,b,now) {
  const threat=e=>20-aiDist(w,e)*.49+(e.scy?12:e.cast?4:0)+(w.aiDamageFrom===e.seat&&now<(w.aiAlertUntil||0)?6:0)+
    (b.leader&&aiDist(b.leader,e)<7?5:0)+(e===b.target&&now<b.commit?5:0)-
    (w.corrupt && w.charId!==1 && e.charId===1?9:0);
  const best=b.visible.reduce((a,e)=>!a||threat(e)>threat(a)?e:a,null);
  if(best!==b.target) {
    b.commit=now+.8;b.acquired=now;b.correction=0;b.target=best;
    b.ready=now+lerp(...b.profile.reaction,b.random());
  }
  return best;
}
function aiDecide(st,w,b,now) {
  const style=LY_AI_STYLE[w.charId], aelita=w.charId===1, m=st.mission;
  if(!w.corrupt) b.leader=aiLeader(st,w,b,now);
  const target=aiTarget(st,w,b,now),dist=target?aiDist(w,target):Infinity;
  const leader=b.leader, gap=leader?aiTeamDistance(st,w,leader,b,now):0;
  const site=aelita?st.towers[w.corrupt?1:0]:null;
  const objective=!st.sector5 && !!site&&(w.corrupt||m.phase>0);
  if(objective && b.unlockedAt==null) b.unlockedAt=now;
  const sinceUnlock=now-(b.unlockedAt??now);
  const urgent=objective && (sinceUnlock>LY_AI.patience || aiDist(w,site)<13);
  const critical=objective && sinceUnlock>LY_AI.patience*2.6;
  const range=style.range;
  b.aiming=false;b.goal=null;b.speed=style.speed;b.flight=false;
  const set=(action,goal=null)=>{b.action=action;b.goal=goal;};
  const scy={x:m.sx,y:m.sy-.8,z:m.sz};
  const threat=m.phase===LY_PHASE.stalking && m.target===w.charId &&
    aiDist(w,scy)<10 && aiInView(w,scy) && aiLOS(st,w,scy);
  const health=(st.pickups||[]).filter(p=>p.kind===3 && p.cd<=0 && aiDist(w,p)<18)
    .sort((a,z)=>aiDist(w,a)-aiDist(w,z))[0];
  if(w.inTower && aelita) {
    if (!w.corrupt && isWayTowerSite(st, w.towerIndex)) {
      // Stay for a pending group jump, but not indefinitely after a quiet
      // unlock or an encounter starts while the team waits on this platform.
      const outside = st.warriors.some(a => a.alive && !a.corrupt && !a.gone && !a.inTower);
      const shouldExit = !st.wayTravel?.active && (outside || objective);
      set(shouldExit ? "exitWayTower" : "wait", null);
    } else set("terminal");
    return;
  }
  if(w.frozenT>0) {set("frozen");return;}
  if(b.incoming && now>=b.dodgeAt && b.random()<(b.profile===LY_AI.profiles.easy?.52:.72)) {
    b.dodgeAt=now+.85;
    const p=b.incoming, point=aiManoeuvre(st,w,{x:w.x-p.vx,y:w.y,z:w.z-p.vz},7,b.side*9);
    if(point) {set("evade",point);b.evading=now+.5;return;}
  }
  if(now<(b.evading||0) && b.evade) {set("evade",b.evade);return;}
  if(w.hp<38 && health && !(urgent && site && aiDist(w,site)<10)) {set("health",health);return;}
  if(threat && !w.corrupt && leader && gap>2.5) {
    set("regroup",leader);b.flight=gap>14;return;
  }
  if(!w.corrupt && leader && ((!critical && gap>26) || (gap>LY_AI.regroup && !urgent))) {set("regroup",leader);return;}
  if(w.hp<28 && target && dist<7 && !(urgent && aiDist(w,site)<11)) {
    const safe=aiManoeuvre(st,w,target,dist+6,b.side*1.8);
    if(safe) {set("retreat",safe);b.flight=aelita&&!leader;return;}
  }
  if(aelita && w.corrupt && objective) {
    if(urgent || !target || dist>range || (now>=(b.engagingUntil||0) && b.random()>b.aggression)) {
      set("objective");return;
    }
    if((b.engagingUntil||0)<=now) b.engagingUntil=now+.75;
  }
  const closeDanger=target && leader && aiDist(leader,target)<7 && (leader.hp<65 || target.cast);
  if(objective && !w.corrupt && (urgent || (!closeDanger && (!leader||gap<=8||aiDist(leader,site)<10)))) {
    const teamMoving=leader&&Math.hypot(leader.vx||0,leader.vz||0)>.65;
    if(critical || (urgent&&!closeDanger) || !leader || teamMoving || aiDist(leader,site)<14) {set("objective");return;}
  }
  if(target && (w.corrupt || dist<range || closeDanger) && (!leader||gap<20)) {
    const melee=w.charId===3, preferred=style.preferred;
    let goal=null;
    if(dist>preferred+3 || (melee && dist>range-.4)) goal=aiManoeuvre(st,w,target,preferred,(melee?2.4:1.7)*b.side)||target;
    else if(dist<preferred-3) goal=aiManoeuvre(st,w,target,preferred,b.side*2.5);
    else if(!melee && (now>b.ready || b.random()<.27)) goal=aiManoeuvre(st,w,target,Math.max(3,dist-1),b.side*4);
    if(leader && goal && aiDist(goal,leader)>13) goal=null;
    if(w.corrupt && aelita && b.support>1 && (dist<6 || w.hp<70)) {
      const screen=(st.monsters||[]).find(mo=>mo.alive && aiDist(w,mo)<9 && aiLOS(st,w,mo) && aiDist(target,mo)<dist);
      if(screen) goal=aiManoeuvre(st,screen,target,aiDist(screen,target)+2,b.side*2.1)||goal;
    }
    b.aiming=dist<=range;
    b.speed=b.aiming?style.speed*.66:style.speed;
    set(w.corrupt?(w.charId===3?"intercept":"cover-fire"):"assist",goal);
    if(b.random()<.16) b.side*=-1;
    return;
  }
  if(!w.corrupt && leader) {
    if(gap>LY_AI.preferred+1) {
      const motion=Math.hypot(leader.vx||0,leader.vz||0);
      const spot=aiManoeuvre(st,w,leader,4,b.side*1.4);
      set("follow",gap>12?leader:spot||leader);
      b.speed=Math.min(style.speed,Math.max(2.9,motion+(gap-5)*.5));return;
    }
    if(gap<2) {set("spacing",aiManoeuvre(st,w,leader,3.7,1.2*b.side));return;}
    set("hold");return;
  }
  if(objective) {set("objective");return;}
  if(w.corrupt) {
    const a=entityByChar(st,1),capturing=m.phase===LY_PHASE.grabbing || m.phase===LY_PHASE.reaching;
    const focus=capturing?{x:m.sx,y:m.sy,z:m.sz}:a;
    if(focus&&!w.inTower&&!a?.inTower) {
      const h=a?.facing||m.heading||0,offset=(w.charId%2?1:-1)*5, lead=w.charId===3?8:w.charId===4?5:-3;
      const p={x:focus.x+Math.sin(h)*lead+Math.cos(h)*offset,y:focus.y,z:focus.z+Math.cos(h)*lead-Math.sin(h)*offset};
      p.y=groundHeightAt(st,p.x,focus.y+.7,p.z,.3,true)??focus.y;
      set(capturing?"guard-capture":a?.corrupt?"escort":"screen",p);return;
    }
  }
  const remembered=b.mem.get(b.target) || [...b.mem.values()].at(-1);
  if(remembered && aiDist(w,remembered)>2) {set("search",remembered);return;}
  set("scan");
}
function aiFire(st,w,b,dt,now) {
  const e=b.target;
  if(!b.aiming || !e?.alive || !b.visible.includes(e) || attackLocked(w) ||
     w.frozenT>0 || (w.charId===4&&w.abilityT>0) || (w.inTower&&!canFireInside(st,w))) return;
  const dist=aiDist(w,e),q=aiTargetPoint(e),f=Math.min(.56,dist/[38,26,21,9,24][w.charId])*b.profile.lead;
  const x=q.x+(e.vx||0)*f-w.x,y=q.y+(e.vy||0)*f-w.y-1.18,z=q.z+(e.vz||0)*f-w.z;
  const yaw=Math.atan2(-x,-z),pitch=Math.atan2(y,Math.hypot(x,z));
  w.yaw=aiTurn(w.yaw,yaw,dt*5.3);w.pitch=aiTurn(w.pitch||0,pitch,dt*4.6);
  w.facing=aiTurn(bodyHeading(w),w.yaw+Math.PI,dt*6.3);
  if(w.fireCd>0 || now<b.ready || Math.abs(Math.sin((yaw-w.yaw)/2))>.085 ||
     dist>LY_AI_STYLE[w.charId].range || !aiLOS(st,w,e)) return;
  if(missionEntities(st).some(a=>a!==w && a!==e && a.alive && a.corrupt===w.corrupt &&
       combatSpace(a)===combatSpace(w) && aiDist(w,a)<dist &&
       projectileDistance({...q,vx:q.x-w.x,vz:q.z-w.z},aiEye(w),aiEye(a))<.7)) return;
  if(w.charId===2 && st.projectiles.filter(p=>p.ownerSeat===w.seat && p.kind===2&&!p.isMon).length>=2) return;
  const error=b.profile.aim*(1-Math.min(.55,b.correction*.13));
  const a=w.yaw+(b.random()-.5)*2*error, zPitch=w.pitch+(b.random()-.5)*error;
  const projectile=w.corrupt?firePossessedShot(st,w,a,zPitch):performPrimary(st,w,a,zPitch);
  if(!w.corrupt) projectile.aiAlly=true;
  w.fireCd=LY_CHARS[w.charId].rof+.12+b.random()*.22;w.attackT=.28;b.correction++;
  queueEv(st,{k:"xana_fire",by:w.charId,tgt:e.seat??255,a,b:zPitch,c:0,v1:w.corrupt?0:1,v2:0});
}
function stepWarriorAI(st,w,dt) {
  if(w.carthageTrip) return;
  if(!st.isHost || !w.alive || w.gone) return;
  tickWarriorAbility(w,dt);
  w.fireCd=Math.max(0,(w.fireCd||0)-dt);w.attackT=Math.max(0,(w.attackT||0)-dt);
  w.frozenT=Math.max(0,(w.frozenT||0)-dt);
  if(w.passengerOf!=null || attackLocked(w)) return;
  if(!w.corrupt && w.charId===1 && typeof rideFirstForLoyalAI==="function" && rideFirstForLoyalAI(st,w,dt)) return;
  if(typeof rideAirRecovery==="function" && rideAirRecovery(st,w,dt)) return;
  if(w.levitation) {advanceLevitation(w,dt);return;}
  const now=st.elapsed||0;
  const b=w.brain??={random:mulberry32((st.seed||0)+431*w.charId+17),mem:new Map(),visible:[],
    perceive:now,decide:now,side:w.charId%2?-1:1,dodgeAt:0,profile:LY_AI.profiles[st.aiDifficulty]||LY_AI.profiles.normal};
  if(now>=b.perceive) {b.perceive=now+LY_AI.perception+b.random()*.035;aiPerceive(st,w,b,now);}
  if(now>=b.decide) {b.decide=now+b.profile.decision+b.random()*.1;aiDecide(st,w,b,now);if(b.action==="evade") b.evade=b.goal;}
  if(w.corrupt && w.charId!==1 && !w.inTower && typeof aiRideVehicle==="function" && aiRideVehicle(st,w,b,dt)) return;
  if(w.cooldown<=0 && !(w.abilityT>0) && b.target && now>=b.ready) {
    const r=aiDist(w,b.target);
    if((w.charId===0 && b.incoming) || (w.charId===2 && r<13 && b.aiming && aiLOS(st,w,b.target)) ||
       (w.charId===3 && r>5 && r<15 && b.goal) || (w.charId===4 && b.incoming && b.goal))
      if(activateWarriorAbility(st,w,w.charId===2?b.target:null,false))
        queueEv(st,{k:"ability",by:w.charId,tgt:b.target?.charId??255,a:w.x,b:w.y,c:w.z,v1:w.charId,v2:2});
  }
  if(w.frozenT>0) {w.vx=w.vz=0;return;}
  if(stepAIFlight(st,w,dt)) {aiFire(st,w,b,dt,now);return;}
  if(b.action==="objective" || b.action==="terminal") stepCodeRunner(st,w,w.corrupt?1:0,dt);
  else if(b.action==="exitWayTower") stepExitWayTower(st,w,dt);
  else if(b.goal && !(w.frozenT>0)) {
    const speed=b.speed*(w.charId===3&&w.abilityT>0?1.8:w.charId===4&&w.abilityT>0?1.5:w.vehicleT?1.5:1);
    stepAIRoute(st,w,b.goal,dt,speed,b.action,{allowFlight:b.flight,escape:b.flight});
  } else {
    stepAIWalk(st,w,w,dt,0);
    const source=w.aiDamageFrom!=null&&now<(w.aiAlertUntil||0)?st.warriors[w.aiDamageFrom]:null;
    if(!b.aiming && !w.inTower) {
      const h=source?Math.atan2(source.x-w.x,source.z-w.z):bodyHeading(w)+dt*.8*b.side;
      w.facing=aiTurn(bodyHeading(w),h,dt*4);w.yaw=w.facing-Math.PI;
    }
  }
  if(!w.inTower && w.hp<(w.corrupt&&w.charId===1?300:100)) {
    const pickup=(st.pickups||[]).find(p=>p.kind===3 && p.cd<=0 && aiDist(w,p)<1.6);
    if(pickup) {
      pickup.cd=14;w.hp=Math.min(w.corrupt&&w.charId===1?300:100,w.hp+40);
      queueEv(st,{k:"pickup",by:w.seat,tgt:255,a:pickup.x,b:pickup.y,c:pickup.z,v1:pickup.id,v2:3});
    }
  }
  aiFire(st,w,b,dt,now);
}

function damageCaptive(st,w,damage,by) {
  const m=st.mission;
  if(!st.isHost || !isPossessed(st,w) || !w.alive) return;
  w.aiDamageFrom=by;w.aiAlertUntil=(st.elapsed||0)+2.6;
  if(w.charId===4 && w.shieldT>0) return;
  if(w.charId===0 && w.shieldT>0) {
    const source=st.warriors[by];
    if(source && Math.cos(Math.atan2(source.x-w.x,source.z-w.z)-bodyHeading(w))>.3) return;
  }
  if(w.vehicleT>0) {
    w.vehicleHp=Math.max(0,(w.vehicleHp??VEHICLE_MAX_HP)-damage);
    if(!w.vehicleHp) w.vehicleT=0;
    return;
  }
  w.hp=Math.max(0,w.hp-damage);
  if(w.charId===1) {m.anger=2.4;m.retaliate=by;w.codeTime=0;}
  if(w.hp>0) return;
  if(w.charId===1) {
    queueEv(st,{k:"edevirt",by:by&255,tgt:1,a:w.x,b:w.y,c:w.z,v1:2,v2:0});
    startDevirtualization(st,w,{permanent:true});
    w.alive=false;
    finishMatch(st,"Lyoko Warriors","Possessed Aelita has been defeated.");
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
  const reviving=outcome===1 || (outcome===3 && st.sector5 && w===st.allyAelita);
  startDevirtualization(st,w,{permanent:!reviving});
  const at={x:w.x,y:w.y,z:w.z,yaw:w.yaw};
  w.corrupt=false;w.alive=false;w.hp=0;w.brain=null;w.navRoute=null;
  w.vehicleT=w.abilityT=w.shieldT=0;
  if(reviving) {w.respawnT=LY_COOP.respawnDelay;w.recoverAt=at;}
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
    used:(r?.used??0)|(ally?0x80:0)|(st.carthage?.unlocked.value?0x20:0),
    roster:(r?.seats||[]).map(packRosterSeat),
    ...(st.wayTravel?.active?{travel:st.wayTravel.snapshot()}:st.travel?{travel:st.travel.snapshot()}:{}),
    ...(st.sector5?.scenario?{sector5:st.sector5.snapshot()}:{}),
    code:Math.round(clamp((aelita?.inTower ? (aelita.towerIndex===1 ? (aelita.corrupt ? aelita.codeTime||0 : 0) : (aelita.codeTime||st.towerHold||0)) : 0)*10,0,30))};
}

function applyMissionSnapshot(st,s,restoring=false) {
  const m=st.mission;if(!m || !s) return;
  if(s.travel) {
    if (String(s.travel.state || "").startsWith("WAY_TOWER_")) st.wayTravel?.receive(s.travel, restoring);
    else {
      st.wayTravel?.onSurfaceSync?.(s.travel);
      st.travel?.receive(s.travel, restoring);
    }
  }
  if(st.sector5 && s.sector5) st.sector5.restore(s.sector5,restoring);
  else if(st.carthage && (s.used&0x20)) st.carthage.unlocked.value=true;
  const target=s.target ?? s.seat ?? 255;
  Object.assign(m,{phase:s.phase,target,divert:!!s.diverted,age:s.age/10,ageAt:st.elapsed||0,code:(s.code||0)/10});
  m.arrived=s.phase!==LY_PHASE.waiting && s.phase!==LY_PHASE.clear;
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
  // Aelita has her own position and 16-bit HP field. She is never in converted[].
  if(s.phase===LY_PHASE.possessed && !entityByChar(st,1)) {
    ensureOrphans(st,[{c:1,o:LY_NO_CHAR,x:s.x,y:s.y,z:s.z,hp:s.hp}]);
  }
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
  if(captive && m.phase===LY_PHASE.grabbing) captive.grounded=false;
  if(restoring && st.isHost) {
    if(captive && m.phase===LY_PHASE.grabbing) {
      // The saved height already includes the lift. Account for low ceilings
      // without snapping an airborne victim down to terrain far below.
      const {x,y,z}=captive;
      const fraction=captureLiftFraction(m.age);
      const ground=groundHeightAt(st,x,y,z,.3,true);
      const lift=ground!=null && ground<=y && y-ground<=LY_COOP.lift+.1
        ? scyLiftClearance(st,{x,y:ground,z}) : LY_COOP.lift;
      captive.capture={x,z,lift,floor:y-lift*fraction};
    }
    if(captive?.corrupt && captive.charId===1) captive.codeTime=m.code;
    st.warriors.forEach((w,seat)=>{
      const rs=rosterSeat(st,seat);
      if(rs) rs.deathsSeen=w.remote?.deaths??w.deaths??0;
    });
  }
}

function applyRosterSnapshot(st,s) {
  const r=st.mission.roster ?? (st.mission.roster=newRoster(st));
  if(st.sector5 && (s.used&0x80)) st.sector5.ensureEscort();
  if(st.allyAelita && s.used!=null && !(s.used&0x80)) {
    disposeEntityModel(st,st.allyAelita);
    st.allyAelita=null;
  }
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
    const w={seat:8+c,charId:c,name:"Possessed "+LY_CHARS[c].name,orphan:true,corrupt:true,alive:true,hp:q.hp,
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
    const start=st.carthage && actorPosition(actor);
    actor.x+=dx;actor.y+=dy;actor.z+=dz;
    if(st.carthage) carthageReplica(st,actor,start);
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
  if(!p.space && (m.phase===LY_PHASE.grabbing || m.phase===LY_PHASE.reaching ||
      (st.sector5?.downloading && m.phase===LY_PHASE.stalking)) &&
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
    startDevirtualization(st,ally,{permanent:!st.sector5});
    if(st.sector5) st.sector5.reviveAt=st.elapsed+LY_COOP.respawnDelay;
    else finishMatch(st,"X.A.N.A.","AI Aelita was devirtualized");
  }
}

function showWarriorAIDebug(st) {
  if(!st.isHost || !st.aiDebugEnabled || !st.dom?.banner || !st.mission) return;
  if((st.elapsed||0)>=(st.aiDebugAt||0)) {
    st.aiDebugAt=st.elapsed+.35;
    st.aiDebugText=missionEntities(st).filter(w=>w.brain&&w.alive).map(w=>{
      const b=w.brain,target=b.target?.name||b.target?.id||"–";
      const meters=b.leader?aiDist(w,b.leader).toFixed(1):"–";
      const ground=Number.isFinite(w.routeLength)?w.routeLength.toFixed(1):"–";
      const action={health:"recover LP",terminal:"tower interface"}[b.action]||b.action;
      return (w.corrupt?"Possessed ":"")+LY_CHARS[w.charId].name+" "+action+" → "+target+
        " | FOV 112° · mem "+b.mem.size+" · team "+meters+"m · route "+ground+"m/"+(w.navRoute?.length||0)+
        " · support "+b.support.toFixed(1)+" · aggression "+Math.round(b.aggression*100)+"%"+
        " · speed "+Math.hypot(w.vx||0,w.vz||0).toFixed(1)+
        " · active "+(w.abilityT||0).toFixed(1)+" · recharge "+(w.cooldown||0).toFixed(1)+
        " · stalls "+(w.stuckCount||0);
    }).join(" / ");
  }
  if(st.aiDebugText && st.dom.sub) {st.dom.sub.textContent=st.aiDebugText;st.dom.sub.hidden=false;}
}
