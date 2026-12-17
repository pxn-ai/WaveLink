// Run with node tests/games/lyoko/lyoko-carthage.cjs. No GPU or station required.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"../../../wavelink/web/static");
global.location={search:""};
global.window={addEventListener(){}};
global.document={};
global.fetch=async url=>new Response(fs.readFileSync(path.join(root,url.replace("/static/",""))));
for(const name of ["lyoko-carthage","lyoko-world","lyoko-physics","lyoko-nav","lyoko-vehicles",
  "lyoko-encounters","lyoko-director","lyoko-mission","lyoko-sector5","lyoko-rides","lyoko-scyphozoa","lyoko-avatar","lyoko"]) {
  vm.runInThisContext(fs.readFileSync(path.join(root,name+".js"),"utf8"),{filename:name});
}
async function state(scenario="KEY_RUN",host=true,charId=1,snapshot=null,seed=10) {
  window.location={search:scenario?"?sector5Scenario="+scenario:""};
  const w={name:"Test",charId,seat:0,flags:3,alive:true,grounded:true,hp:100,
    vx:0,vy:0,vz:0,shieldT:0,fireCd:0,cooldown:0,attackT:0,vehicleT:0,abilityT:0};
  const s=LYOKO.state={sector:4,mode:1,wave:1,seed,warriors:[w],meSeat:0,dom:{},joy:{x:0,y:0},
    touchBtns:{},monsters:[],projectiles:[],outEvents:[],resumed:true,elapsed:0,evSeq:1};
  Object.assign(s,{isHost:host,teamScore:0,towerPct:100,room:{players:[2],h:2},rid:"trial"});
  Object.assign(w,{score:0,deaths:0,kills:0});
  await openLyokoWorld(s,{mon_sync:snapshot});
  assert(s.carthage);
  return [s,w];
}
function interact(s,w) {
  LYOKO.keys.add("f");
  handleTowerInteraction(s,w);
  LYOKO.keys.delete("f");
  handleTowerInteraction(s,w);
}
async function runner(index,startAt=0,unlocked=false) {
  const [s,w]=await state();
  s.carthage.unlocked.value=unlocked;
  s.elapsed=startAt;
  const isInterface=index==="interface";
  if(isInterface && !unlocked) {
    s.sector5.timerRunning=true;
    s.sector5.trapTime=t=>t;
  }
  const done=()=>isInterface ? atCelestialInterface(s,w) : (w.inTower&&w.towerIndex===index);
  for(let i=0;i<60*62&&!done();i++) {
    s.elapsed+=1/60;
    updateCarthage(s,s.elapsed);
    if(isInterface) walkCarthageRoute(s,w,s.carthage.celestialInterface,1/60,4.9,"interface");
    else stepCodeRunner(s,w,index,1/60);
    if(process.env.TRACE && i%120===0)
      console.log(index,i/60,...[w.x,w.y,w.z].map(x=>x.toFixed(2)),w.navRoute?.[0],w.grounded);
    if(!w.alive) break;
  }
  assert(done(),"route "+index+" stalled at "+[w.x,w.y,w.z]+" t="+s.elapsed);
  if(isInterface) assert(!w.inTower,"Celestial Interface must not enter a tower interior");
  console.log("AI completed site",index,"in",(s.elapsed-startAt).toFixed(2),"seconds");
}
function sweep(s,w,from,delta) {
  [w.x,w.y,w.z]=from;
  const start=actorPosition(w);
  w.x+=delta[0];w.y+=delta[1];w.z+=delta[2];
  resolveActorMotion(s,w,start);
}

function checkSolids(s,w) {
  for(const [label,x,y,z,ceiling] of [
      ["Entry deck",0,10,-36,13.32],["Lift",0,33,-48,36.8],
      ["Gallery",16,24,42,26.79],["Balcony",0,-36,17,-33.08],
      ["Arena floor",0,1,10,5.7],["Key Room",22,22,-40,25],
      ["Arena ceiling",0,18,0,23.12],["Bridge",0,10,-40,13.37]]) {
    sweep(s,w,[x,y,z],[0,7,0]);
    assert(w.y+1.89<=ceiling+.01,label+" underside at "+w.y);
  }
  sweep(s,w,[0,82,-74],[0,0,-6]);
  assert(w.z> -76,"interface controls");
  sweep(s,w,[0,85,-74],[0,0,-6]);
  assert(w.z> -77.5,"hologram");
  sweep(s,w,[0,-28,9],[0,0,-7]);
  assert(w.z>7.1,"outer Core shield");
  sweep(s,w,[-14.5,25,-54],[0,0,-9]);
  assert(w.z> -58,"common tower shaft");
  sweep(s,w,[12,23,46.9],[-8,0,0]);
  assert(w.x>8,"docked pod outside the old cylindrical hull");
  sweep(s,w,[24,26,-46],[8,0,0]);
  assert(w.x<28.4,"monolith");
  sweep(s,w,[10,7,0],[15,0,0]);
  assert(w.x<21.5,"Arena wall");
  sweep(s,w,[0,38,-48],[0,44,0]);
  assert(w.y>=81.98,"clear elevator shaft");
  for(const spot of s.transfers) {
    sweep(s,w,spot,[0,0,0]);
    assert(Math.hypot(w.x-spot[0],w.y-spot[1],w.z-spot[2])<.02,"clear landing "+spot);
  }
}

function checkTraps(s,w) {
  let time=0;
  for(const [name,x,y,z,hp] of [["opposed walls",0,14,-37.75,80],["press",2.6,14,-48,70],
    ["gallery jaws",8,26,-52,80],["bridge edge",4.4,12,-40,80],
    ["bridge surface",0,14.025,-40,100],["clear deck",0,14,-35,100]]) {
    Object.assign(w,{x,y,z,hp:100,protectT:0,trapSafeUntil:0});
    for(let i=0;i<300;i++) {
      updateCarthage(s,time+=1/60);
      resolveActorMotion(s,w,actorPosition(w));
      for(const trap of Object.values(s.carthage.traps)) {
        const b=trap.box;
        assert(w.y>=b.maxY-.001 || w.y+1.89<=b.minY || w.x+.53<=b.minX || w.x-.53>=b.maxX ||
          w.z+.53<=b.minZ || w.z-.53>=b.maxZ,name+" trapped inside moving box at "+time);
      }
    }
    assert.equal(w.hp,hp,name+" damage over one cycle");
  }

  // Only the seat owner applies player damage. The host owns AI damage.
  const ally=s.allyAelita={...w,seat:4,ai:true,x:2.6,y:14,z:-48,hp:100,trapSafeUntil:0};
  const remote={...w,seat:1,x:0,y:14,z:-37.75,hp:100};
  s.warriors.push(remote);
  Object.assign(w,{x:8,y:26,z:-52,protectT:4});
  for(let f=0;f<300;f++) {
    updateCarthage(s,time+=1/60);
    resolveActorMotion(s,ally,actorPosition(ally));
  }
  assert.equal(ally.hp,70);
  assert.equal(remote.hp,100);
  assert.equal(w.hp,100,"spawn protection");
  s.allyAelita=null;
  s.warriors.pop();
  w.protectT=0;
}

// Sweep starting positions across the entry, the staggered presses and both
// sides of the upper passage. A second press may close while the first is down.
function checkCrushClearance(s,w) {
  for(const dt of [1/60,1/24,.05]) for(let i=0;i<=10;i++) {
    const x=i*.34-1.7,press=1.45+i*.77;
    for(const [px,y,z] of [[x,14,-37.75],[x,14,-38.25],[press,14,-48],[press,14,-46.6],[8,26,-53.35+i*.27]]) {
      Object.assign(w,{x:px,y,z,hp:100,trapSafeUntil:0,grounded:true,vx:0,vy:0,vz:0,yaw:0});
      for(let t=0;t<4.5;t+=dt) {
        updateCarthage(s,t);
        stepLocalPlayer(s,dt);
        for(const {box:b} of Object.values(s.carthage.traps)) {
          assert(w.y>=b.maxY-.01 || w.y+1.86<=b.minY || w.x+.5<=b.minX || w.x-.5>=b.maxX ||
            w.z+.5<=b.minZ || w.z-.5>=b.maxZ,"crush at "+[px,y,z,t,dt]);
        }
      }
    }
  }
}

async function checkSector5Missions() {
  let sent;
  global.api=async (url,payload)=>{sent=payload;};
  const dt=1/30;
  function tick(st,frames) {
    for(let i=0;i<frames && !st.matchOver;i++) {
      st.elapsed+=dt;
      updateCarthage(st,st.elapsed);
      stepProjectiles(st,dt);
      stepCoopMonsters(st,dt);
      stepModeRules(st,dt);
    }
  }
  // The lift is directly west but cannot be reached by crossing the void.
  // Guide the player to the accessible corner first.
  const [keyGuide,guideWalker]=await state("KEY_RUN");
  Object.assign(guideWalker,{x:11,y:26,z:-46,alive:true});
  keyGuide.sector5.phase="INTERFACE_DOWNLOAD";
  const next=keyGuide.sector5.destination(guideWalker);
  assert.equal(next.label,"Ascend to Interface");
  assert.equal(next.x,11);
  assert.equal(next.z,-52);
  assert(next.range>30 && next.near<3);
  // Known match seeds on opposite sides of the independent 50% draw.
  assert.equal((await state(null,true,1,null,0))[0].sector5.scenario,"KEY_RUN");
  assert.equal((await state(null,true,1,null,1))[0].sector5.scenario,"CORE_DEFENSE");
  const [s,corePlayer]=await state("CORE_DEFENSE");
  corePlayer.hp=500; // Observe several attacks against a live warrior.
  const o=s.sector5;
  assert.deepEqual(o.coreLayers,[1000,1000,500]);
  assert(s.carthage.unlocked.value);
  assert(s.monsters.some(m=>m.s5Role===S5_ROLE.CORE_ATTACKER) &&
    s.monsters.some(m=>m.s5Role===S5_ROLE.PLAYER_HUNTER),"both roles spawn before first combat tick");
  const hunters=s.monsters.filter(m=>m.s5Role===S5_ROLE.PLAYER_HUNTER);
  const hunterStarts=Object.fromEntries(hunters.map(m=>[m.id,{x:m.x,z:m.z}]));
  assert(hunters.every(m=>groundHeightAt(s,m.x,monsterFeetY(m)+.7,m.z,.12,true)!==null));
  tick(s,150);
  assert(hunters.every(m=>Math.hypot(m.x-hunterStarts[m.id].x,m.z-hunterStarts[m.id].z)>2),
    "Core Defense hunters pursue the still-in-Arena player");
  assert(hunters.every(m=>s.outEvents.some(e=>e.k==="mon_cast" && e.tgt===m.id && e.v2===corePlayer.seat)),
    "Both Core Defense hunters cast independently of the Core Attackers");
  assert(corePlayer.hp<500,"a real hunter projectile can hit in the Arena");
  tick(s,300);
  assert(o.coreLayers[0]<1000,"attacks actually reach the Core");
  assert(Object.values(s.carthage.traps).every(t=>t.d===0 && Number.isFinite(t.box.minX+t.box.minY+t.box.minZ)));
  o.hitCore(o.coreLayers[0]+60);
  assert.deepEqual(o.coreLayers,[0,940,500]);
  assert.equal(s.carthage.coreRadius,5.5);
  postLocalState(s);
  const snapshot=sent.mon;
  const [peer]=await state("KEY_RUN",false);
  assert.equal(peer.sector5.scenario,null,"a non-host URL never rolls the mission");
  LYOKO.applyMonSync(snapshot);
  const synced=peer.sector5.snapshot();
  assert.deepEqual(synced,o.snapshot());
  peer.sector5.hitCore(500);
  tick(peer,18);
  assert.deepEqual(peer.sector5.snapshot(),synced);
  const [restored,restoredPlayer]=await state("KEY_RUN",true,1,snapshot);
  restoredPlayer.hp=500;
  assert.deepEqual(restored.sector5.snapshot(),synced);
  assert.equal(restored.monsters.length,4);
  assert(restored.monsters.some(m=>m.s5Role==="CORE_ATTACKER") && restored.monsters.some(m=>m.s5Role==="PLAYER_HUNTER"));
  // Once a hunter crosses the transfer pad, its type and altitude can be
  // identical to a Core Attacker. Preserve the role in the existing packet ID.
  const hunter=o.spawn(6,4,-32,17,S5_ROLE.PLAYER_HUNTER);
  const attacker=s.monsters.find(m=>m.type===6 && m.s5Role===S5_ROLE.CORE_ATTACKER);
  assert(hunter && attacker && isS5HunterId(hunter.id) && !isS5HunterId(attacker.id));
  postLocalState(s);
  for (const host of [false,true]) {
    const [restoredRole]=await state("KEY_RUN",host,1,sent.mon);
    assert.equal(restoredRole.monsters.find(m=>m.id===hunter.id)?.s5Role,S5_ROLE.PLAYER_HUNTER);
    assert.equal(restoredRole.monsters.find(m=>m.id===attacker.id)?.s5Role,S5_ROLE.CORE_ATTACKER);
  }
  const [coreChase,coreRunner]=await state("CORE_DEFENSE",true,0);
  coreRunner.hp=500;
  coreChase.allyAelita={...coreRunner,seat:4,charId:1,ai:true,virtT:60};
  coreChase.allyAelita.x=0;
  coreChase.allyAelita.z=1;
  const chasing=coreChase.monsters.filter(m=>m.s5Role===S5_ROLE.PLAYER_HUNTER);
  tick(coreChase,45);
  const [cx,cy,cz]=coreChase.transfers[1];
  Object.assign(coreRunner,{x:cx,y:cy,z:cz});
  tick(coreChase,435);
  assert(chasing.every(m=>m.alive && m.y<-5),"existing Arena hunters follow onto the Core balcony");
  assert(chasing.some(m=>coreChase.outEvents.some(e=>e.k==="mon_cast" && e.tgt===m.id && e.v2===coreRunner.seat && e.b<-5)),
    "hunters launch a real attack after following through a chamber change");
  postLocalState(coreChase);
  const [resumedChase,resumedRunner]=await state("CORE_DEFENSE",true,0,sent.mon);
  Object.assign(resumedRunner,{x:cx,y:cy,z:cz,hp:500});
  tick(resumedChase,240);
  assert(resumedChase.outEvents.some(e=>e.k==="mon_cast" && isS5HunterId(e.tgt) && e.v2===resumedRunner.seat && e.b<-5),
    "restored hunters resume player attacks and do not retarget the Core");
  const clear=()=>{
    for(const m of restored.monsters) damageMonster(restored,m,255,false,0);
    restored.sector5.step(dt);
  };
  clear();
  assert.equal(restored.wave,2);
  assert(restored.monsters.some(m=>m.type===7));
  clear();
  const boss=restored.monsters.find(m=>m.type===8);
  assert(boss && boss.hp===250 && boss.wmState==="ATTACK_CORE");
  // Possessed William aggro state machine: ATTACK_CORE -> damage interrupt -> CHASE_PLAYER -> devirt/leash -> ATTACK_CORE
  const [wmState,defender]=await state("CORE_DEFENSE");
  for(let k=0;k<2;k++) { for(const m of wmState.monsters) damageMonster(wmState,m,255,false,0); wmState.sector5.step(dt); }
  const wm=wmState.monsters.find(m=>m.type===8);
  assert(wm && wm.wmState==="ATTACK_CORE");
  const initialBoss={x:wm.x,y:wm.y,z:wm.z};
  Object.assign(wm,{x:0,y:-32,z:24});
  Object.assign(defender,{x:0,y:-32,z:14,alive:true,gone:false});
  assert(aiDist(wm,defender)>S5_WM_AGGRO_RANGE);
  assert.equal(wmState.sector5.findWilliamInterruption(wm),defender,"blocking Core approach outside melee range");
  Object.assign(defender,{x:6,y:-32,z:24});
  assert.equal(wmState.sector5.findWilliamInterruption(wm),defender,"close side approach interrupts William");
  let wall={kind:"wall",minX:2,maxX:3,minY:-33,maxY:-28,minZ:22,maxZ:26};
  wmState.colliders.push(wall);
  assert.equal(wmState.sector5.findWilliamInterruption(wm),null,"thick wall blocks proximity-only aggro");
  wmState.colliders.pop();
  Object.assign(wm,initialBoss);
  Object.assign(defender,{x:0,y:-32,z:19,alive:true,gone:false});
  damageMonster(wmState,wm,10,false,defender.seat);
  tick(wmState,2);
  assert.equal(wm.wmState,"CHASE_PLAYER");
  assert.equal(wm.wmTargetSeat,defender.seat);
  Object.assign(defender,{x:0,y:-32,z:50});
  for(let f=0;f<105;f++) tick(wmState,1);
  assert(wm.wmState==="RETURN_TO_CORE" || wm.wmState==="ATTACK_CORE");
  for(let f=0;f<120;f++) tick(wmState,1);
  assert.equal(wm.wmState,"ATTACK_CORE");
  Object.assign(defender,{x:0,y:-32,z:19,alive:true,gone:false});
  damageMonster(wmState,wm,10,false,defender.seat);
  tick(wmState,2);
  assert.equal(wm.wmState,"CHASE_PLAYER");
  defender.alive=false;
  tick(wmState,2);
  assert(wm.wmState==="RETURN_TO_CORE" || wm.wmState==="ATTACK_CORE");

  // KEY_RUN opens with active hunters inside Arena before crossing gateway or starting timer
  const [kr,krPlayer]=await state("KEY_RUN");
  const first=kr.monsters.map(m=>[m.id,m.x,m.z]);
  assert(!kr.sector5.timerRunning && kr.monsters.some(m=>m.alive && m.s5Role==="PLAYER_HUNTER"));
  assert(krPlayer.x!==undefined);
  tick(kr,81);
  assert(!kr.sector5.timerRunning && kr.mission.phase===LY_PHASE.waiting);
  assert(kr.monsters.some(m=>first.some(([id,x,z])=>id===m.id && Math.hypot(x-m.x,z-m.z)>.3)),
    "Arena hunters pursue before the timer");
  assert(kr.outEvents.some(e=>e.k==="mon_cast"),"Arena hunters can attack before the timer");
  const [keyChase,keyRunner]=await state("KEY_RUN");
  Object.assign(keyRunner,{x:22,y:26,z:-46,hp:500});
  const openingIds=new Set(keyChase.monsters.map(m=>m.id));
  tick(keyChase,525);
  assert(keyRunner.hp<500 && keyChase.outEvents.some(e=>e.k==="mon_cast" && openingIds.has(e.tgt) && e.b>25),
    "opening hunters catch and hit the runner on the upper Key Room deck");
  const [interfaceChase,earlyDefender]=await state("KEY_RUN",true,0);
  Object.assign(earlyDefender,{x:26,y:26,z:-46});
  interfaceChase.sector5.activateKey(earlyDefender);
  Object.assign(earlyDefender,{x:0,y:81.982,z:-74,hp:500});
  // The Key clears the lower encounter. A missing / lagging Aelita must
  // not suppress the terrace wave once a defender arrives.
  const beforeInterface=new Set(interfaceChase.monsters.map(m=>m.id));
  tick(interfaceChase,105);
  const reinforcement=interfaceChase.monsters.find(m=>m.y>80 && !beforeInterface.has(m.id));
  assert(reinforcement?.type===6 && reinforcement.s5Role===S5_ROLE.PLAYER_HUNTER);
  assert(interfaceChase.outEvents.some(e=>e.k==="mon_cast" && e.tgt===reinforcement.id && e.v2===earlyDefender.seat),
    "a new terrace Creeper attacks before the rest of the squad reaches the Interface");
  assert.equal(interfaceChase.sector5.wave,3);
  const terraceIds=interfaceChase.monsters.filter(m=>m.alive).map(m=>m.id);
  assert.equal(terraceIds.length,3,"terrace wave spawns together");
  damageMonster(interfaceChase,reinforcement,255,false,0);
  tick(interfaceChase,235);
  assert.deepEqual(interfaceChase.monsters.filter(m=>m.alive).map(m=>m.id),
    terraceIds.filter(id=>id!==reinforcement.id),"a dead Creeper is not replaced individually");

  const [batch,batchRunner]=await state("KEY_RUN");
  batchRunner.hp=800;
  Object.assign(batchRunner,{x:0,y:14,z:-35});
  const batchIds=batch.monsters.map(m=>m.id);
  assert.equal(batchIds.length,3);
  damageMonster(batch,batch.monsters[0],255,false,0);
  tick(batch,220);
  assert.equal(batch.sector5.wave,1);
  assert.deepEqual(batch.monsters.filter(m=>m.alive).map(m=>m.id),batchIds.slice(1));
  for(const m of batch.monsters) damageMonster(batch,m,255,false,0);
  tick(batch,30);
  assert.equal(batch.monsters.filter(m=>m.alive).length,0,"breather after clearing the whole squad");
  postLocalState(batch);
  const [resumedBatch,batchReplayRunner]=await state("KEY_RUN",true,1,sent.mon);
  Object.assign(batchReplayRunner,{x:0,y:14,z:-35,hp:800});
  tick(resumedBatch,210);
  assert.equal(resumedBatch.sector5.wave,2,"reload between waves resumes, not respawns wave 1");
  assert.equal(resumedBatch.monsters.filter(m=>m.alive).length,3);
  assert(resumedBatch.monsters.every(m=>!batchIds.includes(m.id)));
  Object.assign(krPlayer,{x:28,y:11,z:0});
  tick(kr,2);
  assert(!kr.sector5.timerRunning,"side exit cannot start the +Y gateway countdown");
  Object.assign(krPlayer,{x:0,y:24,z:-9});
  tick(kr,2);
  assert(!kr.sector5.timerRunning,"climbing over the Arena cannot start the countdown");
  assert(Object.values(kr.carthage.traps).every(t=>t.d===t.offsets[0]),"traps stay parked before the gateway");
  tick(restored,90);
  assert(restored.sector5.coreLayers[1]<940);
  clear();
  assert.equal(sent.fin.sector5.status,"VICTORY");
  assert.equal(sent.fin.ending,"ENDING_S5_CORE_WIN");
  assert.match(sent.fin.reason,/three waves/);
  o.hitCore(940);
  assert.equal(s.carthage.coreRadius,2.2);
  o.hitCore(500);
  assert.equal(sent.fin.sector5.status,"DEFEAT");
  assert.match(sent.fin.reason,/destroyed/);

  // Even a ready download at the reveal threshold cannot summon the
  // Scyphozoa on the Key press or while moving plates return to their lock.
  const [lockRun,lockAelita]=await state("KEY_RUN",true,1,null,10);
  const lockKey=lockRun.sector5;
  Object.assign(lockAelita,{x:0,y:14,z:-35,hp:500});
  tick(lockRun,31);
  assert(lockKey.timerRunning && !lockRun.carthage.trapsLocked);
  assert(Object.values(lockRun.carthage.traps).some(t=>Math.abs(t.d-t.offsets[0])>.05));
  Object.assign(lockAelita,{x:26,y:26,z:-46});
  interact(lockRun,lockAelita);
  assert(lockKey.downloading && !lockKey.timerRunning && !lockRun.carthage.trapsLocked);
  Object.assign(lockAelita,{x:0,y:81.982,z:-74});
  lockKey.downloadProgress=keyRunScyReveal(lockRun.seed)+.1;
  LYOKO.keys.add("f");
  tick(lockRun,4);
  assert.equal(lockKey.wave,3);
  assert(!lockRun.carthage.trapsLocked);
  assert.equal(lockRun.mission.phase,LY_PHASE.waiting);
  assert(!lockRun.mission.arrived);
  tick(lockRun,22);
  LYOKO.keys.delete("f");
  assert(lockRun.carthage.trapsLocked);
  assert.equal(lockRun.mission.phase,LY_PHASE.stalking);
  console.log("Key Run waits for every trap and collider to park before Scyphozoa reveals");
  // Latest Core Defense rule: a wiped roster cannot bypass the shields.
  // Let every actual attack/cast/projectile play, without assigning shield LP.
  const [unattended,lastWarrior]=await state("CORE_DEFENSE");
  Object.assign(lastWarrior,{alive:false,hp:0});
  const protectedCore=unattended.sector5;
  protectedCore.finish(false,"Premature defeat");
  assert.equal(protectedCore.status,"ACTIVE","No positive-LP defeat even if an ending is requested");
  tick(unattended,1);
  assert(!unattended.matchOver && lastWarrior.alive===false);
  assert.deepEqual(protectedCore.coreLayers,[1000,1000,500]);
  let outerChanged,outerGone,innerGone;
  for(let i=0;i<6000 && !unattended.matchOver;i++) {
    tick(unattended,1);
    const [outer,inner,heart]=protectedCore.coreLayers;
    if(outer>0) assert(inner===1000 && heart===500,"outer drains before inner");
    if(inner>0) assert.equal(heart,500,"inner drains before exposed Core");
    if(outer<1000 && outer>0 && !outerChanged) outerChanged=protectedCore.snapshot();
    if(outer===0 && inner>0 && !outerGone) outerGone=protectedCore.snapshot();
    if(inner===0 && heart>0 && !innerGone) innerGone=protectedCore.snapshot();
    if(outer+inner+heart>0) assert.equal(protectedCore.status,"ACTIVE");
  }
  assert(outerChanged && outerGone && innerGone,"all three visible stages occurred");
  assert(unattended.outEvents.some(e=>e.k==="mon_cast" && e.v2===255),"real Core-targeted cast");
  assert.deepEqual(protectedCore.coreLayers,[0,0,0]);
  assert.equal(protectedCore.status,"DEFEAT");
  assert.equal(sent.fin.ending,"ENDING_S5_CORE_LOSS");
  assert.deepEqual(sent.fin.sector5.coreLayers,[0,0,0],"final host payload contains actual zero LP");
  const [coreObserver]=await state("CORE_DEFENSE",false);
  for(const [stage,radius] of [[outerChanged,6.8],[outerGone,5.5],[innerGone,2.2]]) {
    coreObserver.sector5.restore(stage);
    assert.equal(coreObserver.carthage.coreRadius,radius);
    assert.deepEqual(coreObserver.sector5.snapshot(),stage);
  }
  coreObserver.sector5.restore(sent.fin.sector5);
  assert.equal(coreObserver.sector5.status,"DEFEAT");
  assert.deepEqual(coreObserver.sector5.coreLayers,[0,0,0]);

  const [huntersOnly,eliminated]=await state("CORE_DEFENSE");
  Object.assign(eliminated,{alive:false,hp:0});
  for(const m of huntersOnly.monsters) if(m.s5Role===S5_ROLE.CORE_ATTACKER)
    damageMonster(huntersOnly,m,255,false,0);
  tick(huntersOnly,240);
  assert.equal(huntersOnly.sector5.wave,1,"does not skip the still-active hunters' wave");
  assert.equal(huntersOnly.monsters.filter(m=>m.alive && m.s5Role===S5_ROLE.CORE_ATTACKER).length,1);
  assert(huntersOnly.sector5.coreLayers[0]<1000 && !huntersOnly.matchOver,"support Creeper resumes actual damage instead of softlocking");

  const [keyWipe,lastKeyWarrior]=await state("KEY_RUN");
  Object.assign(lastKeyWarrior,{alive:false,hp:0});
  tick(keyWipe,1);
  assert.equal(keyWipe.sector5.status,"DEFEAT","Key Run retains its team-wipe condition");
  assert.match(sent.fin.reason,/devirtualized/);

  const [maze,a]=await state();
  const key=maze.sector5;
  tick(maze,30);
  assert(!key.timerRunning && key.timerSeconds===150);
  Object.assign(a,{x:0,y:14,z:-35});
  tick(maze,30);
  assert(key.timerRunning && Math.abs(key.timerSeconds-149)<1e-6);
  assert(Object.values(maze.carthage.traps).some(t=>t.d));
  key.activateKey(a);
  assert.equal(key.phase,"FIND_KEY","reject out-of-range activation");
  Object.assign(a,{x:26,y:26,z:-46});
  interact(maze,a);
  const stopped=key.timerSeconds;
  tick(maze,30);
  assert(key.downloading && !key.timerRunning && key.timerSeconds===stopped);
  assert(Object.values(maze.carthage.traps).every(t=>!t.d));
  Object.assign(a,{x:0,y:81.982,z:-74});
  assert.equal(towerInteraction(maze,a),"download");
  a.hp=800;
  tick(maze,240);
  assert.equal(key.downloadProgress,0);
  assert.equal(maze.mission.phase,LY_PHASE.waiting,"waiting on the terrace never triggers Scyphozoa");
  LYOKO.keys.add("f");
  tick(maze,30);
  assert(maze.monsters.some(m=>m.type===6));
  assert.equal(maze.mission.phase,LY_PHASE.waiting,"download gets a head start");
  key.downloadProgress=keyRunScyReveal(maze.seed)-.2;
  tick(maze,2);
  assert(maze.mission.phase===LY_PHASE.stalking);
  assert(key.downloadProgress>=40 && key.downloadProgress<66);
  // Interrupt approaching grapples, exactly as a defender's hit does.
  const rescue=()=>missionShotContact(maze,{space:0,rad:.15,vx:0,vz:-1,x:maze.mission.sx,y:maze.mission.sy,z:maze.mission.sz},
    {x:maze.mission.sx,y:maze.mission.sy,z:maze.mission.sz+.2});
  assert(rescue());
  LYOKO.keys.delete("f");
  const partial=key.downloadProgress;
  tick(maze,15);
  assert.equal(key.downloadProgress,partial);
  LYOKO.keys.add("f");
  for(let i=0;i<500 && !maze.matchOver;i++) {
    if(maze.mission.phase===LY_PHASE.stalking) rescue();
    if(i%25===0) for(const m of maze.monsters) if(m.alive) damageMonster(maze,m,100,false,0);
    tick(maze,1);
  }
  LYOKO.keys.delete("f");
  assert.equal(key.downloadProgress,100);
  assert.equal(sent.fin.sector5.status,"VICTORY");
  assert.match(sent.fin.reason,/download complete/);

  const [loss,captive]=await state();
  Object.assign(captive,{x:26,y:26,z:-46});interact(loss,captive);
  Object.assign(captive,{x:0,y:81.982,z:-74,hp:800});
  loss.sector5.downloadProgress=keyRunScyReveal(loss.seed)-.1;
  LYOKO.keys.add("f");
  tick(loss,240);
  LYOKO.keys.delete("f");
  assert.equal(loss.mission.phase,LY_PHASE.grabbing);
  while(loss.sector5.aelitaDrain<98 && !loss.matchOver) tick(loss,3);
  assert(!loss.matchOver && loss.mission.age>11.7);
  tick(loss,15);
  assert.equal(loss.sector5.aelitaDrain,100);
  assert.match(sent.fin.reason,/drained/);
  const [quiet,quietAelita]=await state("KEY_RUN",true,1,null,0);
  assert(!quiet.mission.encounter);
  Object.assign(quietAelita,{x:26,y:26,z:-46});interact(quiet,quietAelita);
  Object.assign(quietAelita,{x:0,y:81.982,z:-74,hp:800});
  LYOKO.keys.add("f");
  tick(quiet,470);
  LYOKO.keys.delete("f");
  assert.equal(quiet.sector5.status,"VICTORY");
  assert.equal(quiet.mission.phase,LY_PHASE.waiting,"quiet seed wins without any Scyphozoa");
  const [timeout,runner]=await state();
  timeout.sector5.timerSeconds=.1;
  Object.assign(runner,{x:0,y:14,z:-35});
  tick(timeout,3);
  assert.match(sent.fin.reason,/collapsed/);
  // Run the same two-player requests a peer posts to the host. A local
  // override must never change the host's scenario or advance a peer clock.
  const [network,host]=await state("KEY_RUN");
  const guest=makeWarriorEntity(network,1,0,host);
  network.room.players.push(3);
  network.warriors.push(guest);
  network.mission.roster=newRoster(network);
  const send=(k,v1)=>LYOKO.onEvent("lyoko",{r:network.rid,s:1,
    state:{x:guest.x,y:guest.y,z:guest.z,flags:guest.flags,char_id:guest.charId},ev:[{k,by:1,v1}]});
  send("sector_key",0);
  assert(!network.sector5.downloading);
  Object.assign(guest,{x:26,y:26,z:-46});
  send("sector_key",0);
  assert(network.sector5.downloading);
  Object.assign(guest,{x:1,y:81.982,z:-74});
  send("sector_hold",1);
  tick(network,3);
  assert.equal(network.sector5.downloadProgress,0,"the remote holder still needs Aelita");
  Object.assign(host,{x:-1,y:81.982,z:-74});
  tick(network,26);
  const filled=network.sector5.downloadProgress;
  assert(filled>0 && filled<5);
  tick(network,4);
  assert.equal(network.sector5.downloadProgress,filled,"lost hold packets cannot continue the download");
  postLocalState(network);
  const [follower]=await state("CORE_DEFENSE",false);
  LYOKO.applyMonSync(sent.mon);
  assert.deepEqual(follower.sector5.snapshot(),network.sector5.snapshot());
  assert(follower.carthage.unlocked.value);
  LYOKO.applyMonSync({...sent.mon,t:0,mission:{...sent.mon.mission,sector5:{...sent.mon.mission.sector5,phase:"FIND_KEY"}}});
  assert(follower.sector5.downloading,"stale snapshots cannot restore the countdown");
  const [takeover,former]=await state("KEY_RUN");
  takeover.warriors.push(makeWarriorEntity(takeover,1,0,former));
  takeover.mission.roster=newRoster(takeover);
  Object.assign(former,{x:26,y:26,z:-46});interact(takeover,former);
  former.alive=false;
  rosterSeat(takeover,0).status=LY_STATUS.eliminated;
  tick(takeover,Math.ceil(LY_COOP.respawnDelay*30)+3);
  assert(!takeover.matchOver && takeover.allyAelita?.alive);
  const [observer]=await state(null,false);
  applyMissionSnapshot(observer,missionSnapshot(takeover));
  assert(observer.allyAelita?.alive && entityByChar(observer,1)===observer.allyAelita);
  applyEntityDefeat(observer,observer.allyAelita,3,254);
  applyMissionSnapshot(observer,missionSnapshot(takeover));
  assert(observer.allyAelita?.alive && !observer.allyAelita.gone);
  const [rideEscort,driver]=await state("KEY_RUN",true,0);
  Object.assign(driver,{x:26,y:26,z:-46});interact(rideEscort,driver);
  const rider=rideEscort.allyAelita;
  Object.assign(driver,{x:0,y:6,z:9,vehicleT:1,vehicleKind:0,vehicleHp:150});
  Object.assign(rider,{x:1.2,y:6,z:8,grounded:true,abilityT:0,cooldown:10});
  assert(rideRequest(rideEscort,driver,LY_RIDE.offer,driver.charId));
  rideEscort.sector5.stepEscort(rider,dt);
  assert.equal(rideEscort.ride?.stage,"boarding","Key Run AI boards a worthwhile offer before routing");
  assert(!rider.aiFlight,"wings are not triggered instead of an offered ride");
  const cooldownAfterBoarding=rider.cooldown;
  rideEscort.sector5.stepEscort(rider,dt);
  assert(cooldownAfterBoarding>rider.cooldown,"AI cooldown continues through boarding");
  rideDismount(rideEscort,"fixture");
  rider.carthageTrip={};
  const cooldownBeforeTransfer=rider.cooldown;
  rideEscort.sector5.stepEscort(rider,dt);
  delete rider.carthageTrip;
  assert(cooldownBeforeTransfer>rider.cooldown,"AI cooldown continues through transfers");
  const [escort,player]=await state("KEY_RUN",true,0);
  Object.assign(player,{x:26,y:26,z:-46});interact(escort,player);
  tick(escort,45*30);
  assert(escort.sector5.atScreen(escort.allyAelita) && !escort.matchOver,"AI reaches the Interface");
  const remote={char_id:player.charId,flags:FLAG_ALIVE,x:26,y:26,z:-46};
  escort.sector5.remoteInput(player,remote,true);
  assert(!escort.sector5.holds.get(player.seat),"ignore remote hold from the Key Room");
  Object.assign(remote,{x:0,y:81.982,z:-74});
  escort.sector5.remoteInput(player,remote,true);
  const expires=escort.sector5.holds.get(player.seat);
  assert(expires>escort.elapsed && expires<escort.elapsed+1);
  escort.sector5.remoteInput(player,remote,false);
  assert(!escort.sector5.holds.get(player.seat));
  console.log("Sector 5 host roll, restore, waves, shield hits, Key, escort, download, grapple and all outcomes passed");
}

async function test() {
  await checkSector5Missions();
  const [s,w]=await state();
  const c=s.carthage;
  const tour=JSON.parse(fs.readFileSync(path.join(root,"models/lyoko/carthage/tour.json")));
  const preview=await loadCarthageAssets(false,true);
  assert(!preview.walls && !preview.roots && preview.frames.length===480);
  assert.equal(tour.length,480);
  assert(tour.every(row=>row.length===8&&row.every(Number.isFinite)));
  assert.equal(Object.keys(c.meta.cameras).length,7);
  assert.equal(Object.keys(c.traps).length,14);
  assert.equal(c.meta.zones.length,8);
  for(const p of [...s.spawnPads,...s.pickups]) assert.equal(groundHeightAt(s,p.x,p.y,p.z,.1),p.y);
  for(const [x,y,z] of s.transfers) assert.equal(groundHeightAt(s,x,y,z,.1),y);
  const ground=y=>groundHeightAt(s,0,y,-48,.1,true);
  assert.equal(ground(15),14);
  assert.equal(ground(39),38);
  assert.equal(groundHeightAt(s,0,-31,15,.1,true),-32);
  assert.equal(groundHeightAt(s,0,6,15,.1,true),6);
  assert.equal(groundHeightAt(s,0,11,-28.2,.1,true),10.12);
  checkSolids(s,w);
  // Isolate the trap collision cycle from the (separately tested) mission clock.
  s.sector5.timerRunning=true;
  s.sector5.trapTime=t=>t;
  checkTraps(s,w);
  checkCrushClearance(s,w);
  const bridge=()=>groundHeightAt(s,0,14,-39.8,.1,true);
  assert(bridge()>13.9);
  updateCarthage(s,1.1);
  assert.equal(bridge(),null);
  updateCarthage(s,5);
  assert(bridge()>13.9);
  for(let i=0;i<s.transfers.length;i++) {
    [w.x,w.y,w.z]=s.transfers[i];
    interact(s,w);
    assert.equal(w.carthageTrip.i,i);
    assert.equal(towerInteraction(s,w),"");
    const begin=c.time;
    updateCarthage(s,begin+(i<4?.4:i===4?1.76:2.05));
    if(i<4) {
      assert(w.carthageTrip.hover>0 && w.y===s.transfers[i][1]);
      updateCarthage(s,begin+.65);
      assert.equal(w.y,s.transfers[i^1][1]);
    } else {
      assert(Math.abs(w.y-59.991)<.01 && w.y===c.lift.maxY);
      assert.equal(groundHeightAt(s,0,w.y,-48,.1,true),w.y);
      assert.equal(ground(39),14,"no invisible platform");
    }
    updateCarthage(s,begin+4);
    assert(!w.carthageTrip);
    const [x,y,z]=s.transfers[i^1];
    assert(Math.hypot(w.x-x,w.y-y,w.z-z)<.1,"Transfer "+i+" reached "+[w.x,w.y,w.z]);
  }
  // Test a late descent request after the empty car has already returned.
  [w.x,w.y,w.z]=s.transfers[5];
  const called=c.time;
  interact(s,w);
  updateCarthage(s,called+1);
  assert(c.lift.maxY>38 && c.lift.maxY<80 && w.y===81.982,"wait on the terrace");
  updateCarthage(s,called+6);
  assert.equal(w.y,38);
  assert(!c.rider && !w.carthageTrip);
  Object.assign(w,{x:26,y:26,z:-46});
  updateCarthage(s,36.1);
  assert.equal(bridge(),null);
  assert.equal(towerInteraction(s,w),"key");
  interact(s,w);
  assert(c.unlocked.value);
  updateCarthage(s,36.1);
  assert.equal(bridge(),null,"the Key must not snap the bridge");
  updateCarthage(s,36.9);
  assert(bridge()>13.9);
  Object.assign(w,{x:2.6,y:14,z:-48,hp:100});
  for(let i=0;i<150;i++) updateCarthage(s,37+i/30);
  assert.equal(w.hp,100,"parked traps are safe");
  Object.assign(w,{x:0,z:-16,y:6,yaw:0});
  LYOKO.keys.add("w");
  for(let i=0;i<270 && w.z> -47.5;i++) stepLocalPlayer(s,1/60);
  LYOKO.keys.delete("w");
  assert(w.z< -47.4&&Math.abs(w.y-14)<.1,"walk up the gateway stairs and across the locked spans");
  for(const dt of [1/60,1/24,.05]) {
    const flights=[
      [[0,6,-22],[0,14,-34.5]],[[10,14,-49.5],[10,20,-58.6]],
      [[8.5,20,-59.5],[-.6,26,-59.5]],[[5,26,-51],[5,32,-42]],
      [[6.5,32,-41],[14,38,-41]],[[1,14,-49.5],[1,20.6,-58]],[[-5.4,20.6,-58],[-5.4,26,-50.5]]
    ];
    for(const [a,b] of flights) for(const [[x,y,z],[tx,ty,tz]] of [[a,b],[b,a]]) {
      Object.assign(w,{x,y,z,yaw:Math.atan2(x-tx,z-tz),grounded:true,vx:0,vy:0,vz:0});
      LYOKO.keys.add("w");
      for(let i=0;i<2.6/dt && Math.hypot(w.x-tx,w.z-tz)>.32;i++) stepLocalPlayer(s,dt);
      LYOKO.keys.delete("w");
      assert(Math.hypot(w.x-tx,w.z-tz)<.33 && Math.abs(w.y-ty)<.08,"stairs "+[a,b,dt]);
    }
  }
  const snap=missionSnapshot(s);
  const [client]=await state();
  applyMissionSnapshot(client,snap,true);
  assert(client.carthage.unlocked.value);
  console.log("Layered collision, transfers, Key and trap sync passed");
  assert.equal(s.towers.length,1);
  assert.equal(s.towers[0].towerType,"TOWER");
  assert.equal(towerInteraction(s,{...w,...s.carthage.celestialInterface,inTower:false}),"","Celestial Interface must never trigger Tower enter");
  await runner(0);
  await runner("interface",1,true);
  for(const phase of [0,1,2,2.5,3,4]) await runner("interface",phase);
  const [danger,victim]=await state();
  danger.sector5.timerRunning=true;
  danger.sector5.trapTime=t=>t;
  Object.assign(victim,{x:2.6,y:14,z:-48,hp:25,protectT:0,virtT:0});
  for(let f=1;f<=150;f++) {
    danger.elapsed=f/60;
    updateCarthage(danger,danger.elapsed);
    resolveActorMotion(danger,victim,actorPosition(victim));
  }
  assert(!victim.alive && victim.hp===0 && victim.deaths===1);
  assert.equal(danger.outEvents.filter(e=>e.k==="devirt").length,1);
  console.log("Press, moving edge and wall damage, safe decks and single lethal hit passed");
  const trigger=await state();
  const host=trigger[0],remote=trigger[1];
  host.room={players:[2],h:2};host.rid="trial";
  const request=(seq,x)=>LYOKO.onEvent("lyoko",{s:0,r:"trial",ev:[{k:"sector_key",by:0,seq}],
    state:{x,y:26,z:-46,flags:FLAG_ALIVE,char_id:remote.charId}});
  request(1,0);
  assert(!host.carthage.unlocked.value,"out-of-range Key request");
  request(2,26);
  assert(host.carthage.unlocked.value,"valid Key request");
  window.location={search:"?carthage=legacy"};
  const legacy=LYOKO.state={...host,carthage:null,isHost:false,mode:0,warriors:[remote],webgl:false};
  await openLyokoWorld(legacy,{});
  assert(!legacy.carthage && legacy.worldReady && legacy.terrainPolys.length>0);
  console.log("Key validation and procedural fallback passed");
}
async function checkTravel() {
  vm.runInThisContext(fs.readFileSync(path.join(root,"lyoko-travel.js"),"utf8"),{filename:"lyoko-travel"});
  const [peer,guest]=await state("KEY_RUN",false);
  const [s,w]=await state();
  const tr=s.travel;
  const advance=async age=>{
    s.elapsed=tr.start+age;
    await tr.tick();
    if(s.carthage) updateCarthage(s,s.elapsed);
  };
  const copy=()=>{
    peer.travel.receive(tr.snapshot());
    peer.travel.tick();
  };
  assert(window.playSector5Stage("TRANSPORTER"));
  await advance(1.7);
  assert(w.y>6 && w.y<18 && tr.locked && !tr.started);
  await advance(4.4);
  assert(!tr.locked && tr.gate===0);
  sweep(s,w,[0,6,-20],[0,0,-2.7]);
  assert(w.z> -21.58,"closed door blocks the Arena exit");
  await advance(6.1);
  assert.equal(tr.gate,1);
  sweep(s,w,[0,6,-20],[0,0,-2.7]);
  assert(w.z< -22.05,"stairs are accessible");
  tr.tick();
  assert(tr.started && s.sector5.timerRunning);
  Object.assign(w,{x:0,y:38,z:-48});
  interact(s,w);
  assert.equal(tr.action(w),"liftLocked");
  Object.assign(w,{x:26,y:26,z:-46});
  interact(s,w);
  assert(tr.canAscend && !s.sector5.timerRunning);
  tr.request(S5_TRIP.lift);
  assert.equal(tr.state,"ARENA_GATE_OPEN","no remote boarding away from car");
  Object.assign(w,{x:0,y:38,z:-48});
  tr.tick();
  s.elapsed+=.6;tr.tick();
  assert.equal(tr.state,"ELEVATOR_ASCENT","all players aboard");
  await advance(2.105);
  copy();
  assert.equal(guest.y,w.y);
  assert(Math.abs(w.y-59.991)<.01);
  assert(!peer.travel.debug("TUNNEL",0));
  const old=tr.snapshot();
  await advance(4.9);
  copy();
  peer.travel.receive(old);
  assert.equal(peer.travel.state,"TERRACE");
  assert.equal(guest.y,81.982);
  assert.equal(w.y,81.982);
  interact(s,w);
  assert.equal(w.carthageTrip?.i,5);
  await advance(4.5);
  await advance(5.5);
  assert(w.y===38 && !tr.locked,"descending does not trigger automatic ascent");
  interact(s,w);
  assert.equal(tr.state,"ELEVATOR_ASCENT");
  await advance(4.8);
  Object.assign(w,{x:0,y:81.982,z:-70});
  Object.assign(guest,{x:0,y:81.982,z:-70});
  assert.equal(tr.action(w),"","no Data Tunnel action during an active Key Run");
  const before=peer.outEvents.length;
  peer.travel.request(S5_TRIP.exit,2);
  assert.equal(peer.outEvents.length,before,"guest does not transmit before victory");
  const bridged={x:0,y:81.982,z:-70,flags:FLAG_ALIVE,char_id:w.charId};
  tr.accept(w,bridged,S5_TRIP.exit,2);
  assert.equal(tr.state,"TERRACE","host denies a valid-position guest request before victory");
  assert.equal(tr.debug("TUNNEL",2),false);
  s.freeRoam=peer.freeRoam=true;
  s.deactivated=peer.deactivated=true;
  peer.travel.request(S5_TRIP.exit,2);
  const ev=peer.outEvents.at(-1);
  assert.equal(ev.k,"sector_trip");
  assert.equal(peer.travel.state,"TERRACE","guest waits for host");
  const pos={x:0,y:81.982,z:-70,flags:FLAG_ALIVE,char_id:w.charId};
  tr.accept(w,{...pos,y:26},ev.v1,ev.v2);
  assert.equal(tr.state,"TERRACE");
  tr.accept(w,pos,ev.v1,ev.v2);
  await advance(.94);
  copy();
  assert.equal(peer.travel.state,"TUNNEL_OPENING");
  assert.equal(peer.travel.targetSector,2);
  assert(Math.abs(peer.travel.opening-tr.opening)<.0005,"progress matches to within one radio millisecond");
  assert.equal(s5EscapeBeat(tr.age),"BOARD");
  assert.equal(tr.opening,0,"the current stays on before boarding completes");
  await advance((S5_ESCAPE_BOARD+S5_ESCAPE_CLEAR)/2);
  copy();
  assert(tr.opening>0 && tr.opening<1,"flow clears after the vehicles are boarded");
  assert(w.y>81 && w.abilityT>0,"Aelita deploys wings on the Terrace when she has no driver");
  await advance((S5_ESCAPE_CLEAR+S5_ESCAPE_DIVE)/2);
  copy();
  assert.equal(tr.opening,1);
  assert.equal(s5EscapeBeat(peer.travel.age),"HOLD");
  assert(w.y>81 && w.abilityT>0,"crew holds still on the Terrace until the dive");
  for(let route=0;route<4;route++) {
    const [dx,dz]=S5_TUNNELS[route],atMouth=s5EscapeDive(route,S5_ESCAPE_OPEN);
    assert(Math.hypot(atMouth.x-dx*111.8,atMouth.z-dz*111.8)<.001 && Math.abs(atMouth.y+1.1)<.001);
    const mid=s5EscapeDive(route,(S5_ESCAPE_DIVE+S5_ESCAPE_OPEN)/2);
    assert(Math.hypot(mid.x,mid.y,mid.z)>110,"dive arcs outside the Carthage hull");
  }
  await advance(S5_ESCAPE_OPEN+.75);
  copy();
  assert.equal(tr.state,"TUNNEL_EXIT");
  assert(guest.z< -110 && Math.abs(guest.z-w.z)<.01,"Blender +Y maps to Three -Z");
  document.createElement=()=>({getContext:()=>({beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}})});
  const packet=()=>({t:Math.round(s.elapsed*1000),wave:1,flags:16,mission:missionSnapshot(s),mons:[]});
  const lastFlight=packet();
  s.teamScore=235;
  await advance(3.6);
  assert.equal(s.sector,2);
  assert.equal(s.teamScore,235);
  assert.equal(tr.state,"SURFACE_ARRIVAL");
  LYOKO.state=peer;
  await LYOKO.applyMonSync(packet());
  assert(peer.worldReady && peer.terrain && !peer.carthage && peer.sector===2);
  assert.deepEqual(peer.spawnPads,s.spawnPads);
  assert.equal(peer.travel.state,"SURFACE_ARRIVAL");
  await advance(2.4);
  LYOKO.applyMonSync(packet());
  LYOKO.applyMonSync(lastFlight);
  assert.equal(peer.travel.state,"SURFACE");
  assert.equal(guest.y,w.y);
  assert.equal(guest.z,w.z);
  LYOKO.state=s;
  const edge=s.transfers.flatMap(([x,y,z])=>[
    [x+2.6,y,z],[x-2.6,y,z],[x,y,z+2.6],[x,y,z-2.6]
  ]).map(([x,y,z])=>({x,y:surfaceHeight(s.terrain,x,y+1,z),z})).find(e=>e.y!=null && tr.atEdge(e));
  assert(edge);
  Object.assign(w,edge);
  s.freeRoam=false;
  assert.equal(tr.action(w),"");
  tr.accept(w,w,S5_TRIP.enter,0);
  assert.equal(tr.state,"SURFACE");
  assert.equal(tr.debug("TRANSPORTER"),false);
  s.freeRoam=true;
  assert.equal(tr.action(w),"scipio");
  tr.accept(w,w,S5_TRIP.enter,0);
  assert.equal(tr.state,"SCIPIO");
  await advance(1.6);
  assert.equal(s.sector,4);
  LYOKO.state=peer;
  await LYOKO.applyMonSync(packet());
  assert.equal(peer.travel.state,"TRANSPORTER_IN");
  assert(!peer.sector5 && !s.sector5,"same victorious Free-Roam retained into Carthage");
  assert(!peer.travel.started && peer.carthage && !peer.terrain);
  console.log("Travel gate, objective, boarding, descent, guest requests and synchronized Ice flight passed");
  // Free-Roam restores the current world but does not create a Sector 5
  // objective manager. The normal action, not just the debug hook, must
  // still open the tunnel destination selector.
  const [explore, explorer]=await state();
  Object.assign(explore,{freeRoam:true,deactivated:true,sector5:null,monsters:[]});
  explore.mission.phase=LY_PHASE.clear;
  explore.carthage.unlocked.value=true;
  const travel=explore.travel;
  travel.enter("ARENA_GATE_OPEN",null,2);
  Object.assign(explorer,{x:0,y:38,z:-48,virtT:0});
  interact(explore,explorer);
  assert.equal(travel.state,"ELEVATOR_ASCENT");
  explore.elapsed=travel.start+4.8;
  await travel.tick();
  assert.equal(travel.state,"TERRACE");
  Object.assign(explorer,{x:0,y:81.982,z:-70});
  let opened=false;
  travel.menu=open=>{if(open) opened=true;};
  assert.equal(towerInteraction(explore,explorer),"extract","Free-Roam deck exposes the tunnel action");
  interact(explore,explorer);
  assert(opened,"normal F opens the Free-Roam tunnel menu");
  travel.request(S5_TRIP.exit,2);
  explore.elapsed=travel.start+S5_ESCAPE_OPEN+.1; await travel.tick();
  explore.elapsed=travel.start+3.6; await travel.tick();
  assert.equal(explore.sector,2);
  assert(explore.freeRoam && explore.deactivated && !explore.sector5 && !explore.monsters.length);
  assert.equal(explore.mission.phase,LY_PHASE.clear);
  console.log("Free-Roam elevator, normal F tunnel selector, and quiet surface arrival passed");

  const pads=[{x:0,y:9,z:0,yaw:.6},{x:-16,y:14,z:4,yaw:.6},{x:11,y:11,z:-12,yaw:-1},
    {x:13,y:13,z:10,yaw:0},{x:-20,y:12,z:10,yaw:2}];
  const gate=s5SkyGate({spawnPads:pads});
  for(const [seat,pad] of pads.entries()) {
    const start=s5SkyApproach(pad,gate,0,seat),end=s5SkyApproach(pad,gate,1.65,seat);
    assert(Math.hypot(start.x-gate.x,start.y-gate.y,start.z-gate.z)<2,"every seat emerges through the same portal");
    assert.deepEqual([end.x,end.y,end.z,end.grounded],[pad.x,pad.y,pad.z,true]);
  }
  const [aborted, survivor]=await state();
  const [reader, readerSurvivor]=await state("KEY_RUN",false);
  for(const a of [aborted,reader]) {
    Object.assign(a,{freeRoam:true,deactivated:true,sector5:null});
    a.travel.enter("TUNNEL_EXIT",0);
  }
  const beforeAbort=aborted.travel.snapshot();
  const down={...survivor,seat:1,charId:0,alive:false,flags:0,escapePassenger:{},escapeMountOffset:{}};
  aborted.warriors.push(down);
  const launch=aborted.travel.serial;
  const open=openLyokoWorld;
  openLyokoWorld=async()=>{throw Error("Injected destination-load failure");};
  LYOKO.state=aborted;
  try {await aborted.travel.changeWorld(0);}
  finally {openLyokoWorld=open;}
  assert.equal(aborted.travel.state,"TERRACE");
  assert(aborted.travel.serial>launch && aborted.worldReady && !aborted.travel.locked);
  assert.equal(survivor.y,S5_ESCAPE_DECK);
  assert(!down.alive && !(down.flags&FLAG_ALIVE) && !down.escapePassenger && !down.escapeMountOffset);
  reader.travel.receive(aborted.travel.snapshot());
  reader.travel.receive(beforeAbort);
  assert.equal(reader.travel.state,"TERRACE");
  assert.equal(readerSurvivor.y,S5_ESCAPE_DECK);
  console.log("Shared sky aperture, exact five pads, and failed-load host/guest rollback passed");

}
test().then(checkTravel).catch(e=>{console.error(e);process.exitCode=1;});
