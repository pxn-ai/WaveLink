// Run with node tests/games/lyoko/lyoko-gameplay.cjs. WebGL coverage is in test_lyoko.py.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "../../../wavelink/web/static");
const assets = path.join(root, "models/lyoko");
const context = { beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {} };

let result;
global.api=async (url,body)=>{if(body.fin) result=body.fin;};
global.window = { addEventListener() {} };
global.document = { createElement: () => ({ getContext: () => context }) };
global.fetch = async url => new Response(fs.readFileSync(path.join(assets, path.basename(url))));
for (const file of ["lyoko-world.js", "lyoko-physics.js", "lyoko-nav.js", "lyoko-vehicles.js", "lyoko-encounters.js", "lyoko-director.js", "lyoko-mission.js", "lyoko-rides.js", "lyoko-scyphozoa.js", "lyoko-avatar.js", "lyoko.js"]) {
  vm.runInThisContext(fs.readFileSync(path.join(root, file), "utf8"), { filename: file });
}

function warrior(charId, seat = 0) {
  return {
    charId, seat, name: LY_CHARS[charId].name, alive: true, hp: 100, grounded: true,
    x: 0, y: 0, z: 10, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0,
    cooldown: 0, fireCd: 0, shieldT: 0, abilityT: 0, attackT: 0, vehicleT: 0, flags: 3, score: 0, kills: 0, deaths: 0,
  };
}

async function sectorState(sector,mode=0,chars=[0],legacy=true,layout=null) {
  const st = {
    sector, seed: 67, mode, wave: 1, meSeat: 0, dom: {}, joy: { x: 0, y: 0 },
    touchBtns: {}, warriors: chars.map((id,i)=>warrior(id,i)), monsters: [], projectiles: [], outEvents: [], elapsed: 0,
    resumed: true, legacyLayout: legacy, layoutIndex: layout,
  };
  LYOKO.state = st;
  LYOKO.keys.clear();
  await openLyokoWorld(st, {});
  return st;
}

function advance(st, frames) {
  for (let i = 0; i < frames; i++) stepLocalPlayer(st, 1 / 60);
}

function interact(st, w) {
  LYOKO.keys.add("f");
  handleTowerInteraction(st, w);
  LYOKO.keys.delete("f");
  handleTowerInteraction(st, w);
}

async function checkMap(sector) {
  const st = await sectorState(sector,1,[1]);
  const w = st.warriors[0];
  for (const { x, y, z } of [...st.spawnPads, ...st.pickups]) {
    const height = groundHeightAt(st, x, y + .1, z, 0);
    assert(height !== null && Math.abs(height - y) < .12, "pad must rest on terrain");
  }
  if (st.terrain) {
    assert(st.transfers.some(([x, , z]) => Math.hypot(x, z) > 40));
    for (const [x, y, z] of st.transfers) {
      const height = surfaceHeight(st.terrain, x, y, z);
      assert(height !== null && Math.abs(height - y) < .15, "transfer arrival needs a floor");
    }
    [w.x, w.y, w.z] = st.transfers[0];
    interact(st, w);
    const [x,y,z]=st.transfers[1];
    assert(Math.hypot(w.x-x,w.y-y,w.z-z)<.12,"transfer places feet on the destination");
  } else {
    for (let z = 0; z <= 94; z++) assert.notEqual(groundHeightAt(st, 0, 7, z, 0), null);
    assert.equal(groundHeightAt(st, 0, 7, 94, 0), 6, "core balcony");
    assert.equal(groundHeightAt(st, 110, 8, 0, 0), 7, "interface balcony");
    assert.equal(groundHeightAt(st, 105, 0, 80, 0), null, "void");
  }

  Object.assign(w, { x: 0, y: st.towerY, z: 2.5 });
  assert.equal(towerInteraction(st,w),"","red tower locked before arrival");
  st.mission.phase=LY_PHASE.stalking;
  interact(st, w);
  assert(w.inTower && (w.flags & FLAG_INTERIOR));
  w.z = 0;
  interact(st, w);
  advance(st, 125);
  assert.equal(w.y, LY_INTERIOR_Y + LY_LIFT_HEIGHT);
  w.z = -4.5;
  assert.equal(towerInteraction(st, w), "terminal");
  LYOKO.keys.add("f");
  stepModeRules(st, 1 / 60);
  assert(canUseTowerTerminal(st,w));
  w.charId=3;stepModeRules(st,1/60);assert.equal(st.towerHold,0);
  w.charId=1;st.isHost=true;
  for(let i=0;i<185;i++) stepModeRules(st,1/60);
  assert.equal(result.winner,"Lyoko Warriors");
  st.isHost=false;
  LYOKO.keys.clear();
  handleTowerInteraction(st, w);
  w.z = 0;
  interact(st, w);
  advance(st, 125);
  w.z = 4.5;
  interact(st, w);
  assert(!w.inTower && !(w.flags & FLAG_INTERIOR));
  console.log("PASS", LY_SECTORS[sector].name, "terrain, tower and terminal");
}

function checkVehicles(st, w) {
  for (let id = 0; id < 5; id++) {
    for (const pad of st.pickups.filter(p => p.kind !== 3)) {
      Object.assign(w, warrior(id), { x: pad.x, y: pad.y, z: pad.z });
      pad.cd = 0;
      advance(st, 1);
      const owned = pad.kind === OWN_VEHICLE[id];
      assert.equal(w.vehicleT > 0, owned);
      assert.equal(parkedVehicleVisible(st,pad), !owned);
      if (!owned) continue;
      st.touchBtns.jump = true;
      advance(st, 70);
      st.touchBtns.jump = false;
      const apex = w.y;
      st.touchBtns.down = true;
      advance(st, 40);
      st.touchBtns.down = false;
      assert(apex > pad.y + 4 && w.y < apex - 1);
      dismountWarrior(st);
      assert.equal(w.vehicleT, 0);
    }
  }
}

function checkPowers(st, w) {
  Object.assign(w, warrior(0));
  triggerAbility(st);
  hurtLocalWarrior(st, 10, 1, { vx: 0, vz: 1 });
  assert.equal(w.hp, 100);
  hurtLocalWarrior(st, 10, 1, { vx: 0, vz: -1 });
  assert.equal(w.hp, 90);

  Object.assign(w, warrior(1));
  triggerAbility(st);
  st.touchBtns.jump = true;
  advance(st, 65);
  assert(w.y > 5);
  st.touchBtns.jump = false;
  triggerAbility(st);
  assert.equal(w.abilityT, 0);

  Object.assign(w, warrior(2));
  const forward = Object.assign(warrior(0, 1), { z: 5 });
  const behind = Object.assign(warrior(3, 2), { z: 13 });
  st.warriors = [w, forward, behind];
  triggerAbility(st);
  assert(forward.levitation && !behind.levitation);
  advanceLevitation(forward, .4);
  assert(forward.y > 2);
  firePrimary(st);
  w.fireCd = 0;
  firePrimary(st);
  assert.deepEqual(st.projectiles.map(p => p.hand), ["TessenR", "TessenL"]);
  for (let i = 0; i < 100; i++) stepProjectiles(st, 1 / 60);
  assert.equal(st.projectiles.length, 0);

  Object.assign(w, warrior(3), {x:12});
  triggerAbility(st);
  LYOKO.keys.add("w");
  advance(st, 30);
  LYOKO.keys.clear();
  assert(Math.hypot(w.vx, w.vz) > LY_CHARS[3].speed * 1.5);
  firePrimary(st);
  const slash = st.projectiles.pop();
  assert(Math.hypot(slash.vx, slash.vz) * slash.life < 2);

  Object.assign(w, warrior(4), {x:12});
  triggerAbility(st);
  advance(st, 20);
  assert(w.z < 7 && w.shieldT > 0);
  firePrimary(st);
  assert.equal(st.projectiles.length, 0);
}

async function checkDeployment(sector) {
  const st=await sectorState(sector);
  Object.assign(st,{mode:1,isHost:true,evSeq:0});
  for(const pad of st.spawnPads) {
    assert(Math.hypot(pad.x,pad.z)>55,"warrior virtualizes away from the tower");
    for(const item of st.pickups) {
      const d=Math.hypot(item.x-pad.x,item.z-pad.z);
      assert(d>1.8 && d<16,"each vehicle is reachable from every seat without mounting on spawn");
    }
  }
  const w=st.warriors[0];
  spawnMonstersForWave(st,1);
  const distance=m=>Math.hypot(m.x-w.x,m.z-w.z);
  const positions=st.monsters.map(m=>[m.x,m.y,m.z]);
  const average=()=>st.monsters.reduce((sum,m)=>sum+distance(m),0)/st.monsters.length;
  const initial=average();
  for(const m of st.monsters) {
    assert.equal(nearestWarrior(st,m),w);
    stepMonsterEncounter(st,m,1/60);
  }
  assert(st.monsters.every((m,i)=>Math.hypot(m.x-positions[i][0],m.y-positions[i][1],m.z-positions[i][2])>0),
    "every monster moves on the opening frame");
  assert(st.monsters.length>=1 && st.monsters.every(m=>distance(m)>=LY_DIRECTOR.minDist-.6),"the opening encounter spawns outside the team's combat space");
  for(let i=0;i<360;i++) {
    st.elapsed+=1/60;
    stepCoopMonsters(st,1/60);
  }
  assert(average()<initial-1 && st.outEvents.some(e=>e.k==="mon_cast"),"the opening encounter closes in and attacks");
  w.inTower=true;
  assert(st.monsters.every(m=>nearestWarrior(st,m)===null),"tower interior is protected");
  const roster=new Set([1,2,3,4,5].flatMap(wave=>encounterRoster(sector,wave)));
  assert.deepEqual([...roster].sort(),sector===4?[6,7]:[0,1,2,3,4,5]);
  console.log("PASS",LY_SECTORS[sector].name,"deployment, vehicles and immediate pursuit");
}

async function checkEncounters() {
  const st=await sectorState(4),w=st.warriors[0],A=LY_CAST;
  Object.assign(st,{mode:1,isHost:true,teamScore:0,evSeq:0});
  Object.assign(w,warrior(0),{x:0,y:0,z:0});
  const monster=(type,x=0,z=10)=>({type,id:16+type,hp:LY_MON_DEFS[type].hp,
    alive:true,x,y:LY_MON_DEFS[type].yOff,z,yaw:Math.PI,fireCd:0});
  const aim={x:0,y:.9,z:0},tank=monster(3);
  const eye={x:0,y:1.2,z:9.8,dmg:24};
  assert.equal(monsterWeakHit(tank,eye),0);
  beginMonsterCast(tank,A.vertical,aim,0);
  updateMonsterCast(st,tank,.7);
  assert.equal(st.projectiles.length,0,"no sweep before the shell opens");
  assert.equal(monsterWeakHit(tank,eye),tank.hp);
  updateMonsterCast(st,tank,.65);
  assert.deepEqual(st.projectiles.map(p=>p.attack),[A.vertical]);
  st.projectiles=[];
  for(const [type,id,count] of [[0,A.bolt,1],[1,A.burst,3],[1,A.freeze,1],[1,A.ring,1],
      [2,A.sting,1],[2,A.venom,1],[4,A.krabLaser,3],[4,A.belly,1],[5,A.cannons,8],[6,A.mouth,1],[7,A.mine,1]]) {
    const m=monster(type);
    beginMonsterCast(m,id,aim,0);
    for(let i=0;i<150 && m.cast;i++) updateMonsterCast(st,m,1/60);
    assert.equal(st.projectiles.length,count,LY_MON_DEFS[type].name+" volley");
    if(id===A.cannons) assert.notEqual(st.projectiles[0].x,st.projectiles[1].x);
    if(id===A.belly) assert(st.projectiles[0].vy<0 && st.projectiles[0].vx===0);
    st.projectiles=[];
  }
  assert.equal(monsterAttackChoice(st,monster(4),w,.6),A.belly);
  assert.equal(monsterAttackChoice(st,monster(4),w,2),A.stomp);
  assert.equal(monsterAttackChoice(st,monster(6),w,9),A.mouth);
  assert.equal(monsterWeakHit(monster(1),{x:1,y:1.1,z:10,dmg:20}),100,"Blok control face");
  const bolt=(id,x=0,y=.88)=>({attack:id,x,y,z:-1,vx:0,vy:0,vz:-25,rad:LY_ATTACKS[id][4],
    dmg:LY_ATTACKS[id][3],life:2,isMon:true,monType:1});
  const from={x:0,y:.88,z:1};
  assert(stepMonsterShot(st,bolt(A.freeze),from,1/60));
  assert.equal(w.hp,90);assert(w.frozenT>1);
  const p=bolt(A.venom);stepMonsterShot(st,p,from,1/60);advance(st,65);
  assert(w.hp<85 && w.venomT>0);
  w.hp=100;
  assert(!stepMonsterShot(st,bolt(A.vertical,2),{...from,x:2},1/60),"sidestep a vertical sweep");
  assert(stepMonsterShot(st,bolt(A.horizontal,2),{...from,x:2},1/60),"horizontal sweep catches the same sidestep");
  w.y=3;
  assert(!stepMonsterShot(st,bolt(A.horizontal),from,1/60),"jump clears the horizontal sweep");
  w.y=0;
  const corridor={...st,sector:4,colliders:[{minX:-1,maxX:1,minY:0,maxY:2,minZ:-.1,maxZ:.1,kind:"wall"}]};
  const laser=bolt(A.burst);
  assert(stepMonsterShot(corridor,laser,from,1/60) && w.hp===25,"wall stops a laser before damage");
  const mine=bolt(A.mine,8,3);
  stepMonsterShot(st,mine,{x:8,y:3,z:-1},1/60);assert(mine.vx<0 && mine.vy<0);
  const creeper=monster(6,-51,-49);creeper.y=groundHeightAt(st,-51,0,-49,0,true);
  Object.assign(w,{x:-49,z:-64,y:-3});
  const phases=new Set();
  for(let i=0;i<520;i++) {climbCarthage(st,creeper,w,1/60);if(creeper.climb) phases.add(creeper.climb.phase);}
  assert.deepEqual(phases,new Set(["approach","wall","ceiling","return","descend"]));
  const ice=monster(0,0,10);
  Object.assign(ice,{vx:2,vz:0});
  coastOnIce({...st,sector:2},ice,.1);
  assert(ice.x>0 && ice.vx>0 && ice.vx<2,"Kankrelat slides while braking on ice");
  const blok=monster(1,0,10);st.monsters=[blok];
  Object.assign(w,warrior(0),{x:0,y:1.70,z:10,vy:-1});
  advance(st,15);assert(w.grounded && Math.abs(w.y-LY_MON_DEFS[1].h)<.01,"Blok supports a warrior on its cube");
  assert(!monsterImpact(blok,{x:0,y:5,z:12,rad:.1,dmg:10},{x:0,y:5,z:8}));
  const front=monsterImpact(blok,{x:0,y:1.2,z:12,rad:.1,dmg:10},{x:0,y:1.2,z:8});
  assert(front && front.z<blok.z,"weak spot uses the point where a fast shot entered the model");
  const radioMonster=monster(7);
  Object.assign(st,{room:{h:12,players:[12,13]},isHost:false,rid:"abc",monsters:[radioMonster]});
  const evt={k:"mon_cast",tgt:radioMonster.id,v1:A.mine,v2:0,a:-49,b:-2.1,c:-64};
  LYOKO.onEvent("lyoko",{r:"abc",s:1,ev:[evt]});assert(!radioMonster.cast);
  LYOKO.onEvent("lyoko",{r:"abc",s:0,ev:[evt]});assert.equal(radioMonster.cast.name,A.mine);
  console.log("PASS telegraphs, volleys, weak spots, cover, status effects, dodges, ceiling traversal and host casts");
}

async function checkSolidContacts() {
  const st=await sectorState(4), w=st.warriors[0];
  const move=(from,to)=>{
    Object.assign(w,from,to);
    resolveActorMotion(st,w,from);
  };
  move({x:48,y:1,z:-4},{x:56,y:1,z:-4});
  assert(w.x<51.1 && w.x>50.9,"fast movement stops before the thin labyrinth wall");
  move({x:57,y:1,z:-8},{x:57,y:9,z:-8});
  assert(w.y+1.82<=6.81 && w.y>4.8,"head stops against the underside of a ceiling");
  Object.assign(w,{charId:3,vehicleT:1,vehicleKind:1,facing:0,x:50.52,y:2,z:-4});
  const beforeTurn=actorPosition(w);
  w.facing=Math.PI/2;resolveActorMotion(st,w,beforeTurn);
  visitActorBodies(w,(x,y,z,r)=>assert(w.x+x+r<=51.51,"a turning Overbike clears the wall"));
  Object.assign(w,{vehicleT:0,facing:0});
  move({x:5,y:12,z:0},{x:-5,y:12,z:0});
  assert(w.x>1.9,"cannot fly through the supplied tower shaft");
  const other=Object.assign(warrior(1,1),{x:10,y:0,z:-12});
  st.warriors.push(other);
  move({x:8,y:0,z:-12},{x:12,y:0,z:-12});
  assert(w.x<=9.081 && w.x>9,"another warrior blocks the entire sweep");
  other.inTower=true;
  move({x:8,y:0,z:-12},{x:12,y:0,z:-12});
  assert(Math.abs(w.x-12)<.001,"interior and exterior actors occupy separate spaces");
  st.monsters=[{type:1,alive:true,x:10,y:.82,z:-12,yaw:0}];
  move({x:7,y:0,z:-12},{x:13,y:0,z:-12});
  assert(w.x<8.58,"warrior cannot walk into a Blok "+JSON.stringify(actorPosition(w)));
  const m=st.monsters[0],start=actorPosition(m);
  m.x=7;resolveActorMotion(st,m,start);
  assert(m.x-w.x>=1.439,"monster pursuit cannot move through the warrior");
  for(let sector=0;sector<4;sector++) {
    const map=await sectorState(sector,1,[1]),actor=map.warriors[0];
    map.mission.phase=LY_PHASE.stalking;
    map.monsters=[];
    assert.equal(map.killY,map.terrain.meta.seaY);
    Object.assign(actor,{x:0,y:map.towerY,z:9,yaw:0});
    LYOKO.keys.add("w");
    for(let i=0;i<150 && towerInteraction(map,actor)!=="enter";i++) advance(map,1);
    LYOKO.keys.delete("w");
    assert.equal(towerInteraction(map,actor),"enter","tower entrance remains reachable on foot");
    Object.assign(actor,{x:319,z:319,y:map.killY+.50,vy:0,grounded:false});
    advance(map,1);assert(actor.alive);
    advance(map,25);assert(!actor.alive,"contact with this sector's sea devirtualizes");
  }
  console.log("PASS swept walls, ceiling, tower, warriors, monsters and four sea levels");
}

async function checkVehicleShield() {
  const st=await sectorState(4),w=st.warriors[0],pad=st.pickups[0];
  Object.assign(w,{x:pad.x,y:pad.y,z:pad.z,hp:68});
  advance(st,1);
  assert.equal(w.vehicleHp,150);
  hurtLocalWarrior(st,53,254);
  assert.equal(w.hp,68);assert.equal(w.vehicleHp,97);
  // Drive the same hull away from the old spawn slot before dismounting.
  Object.assign(w,{x:pad.x+4});
  dismountWarrior(st);advance(st,1);
  assert(!w.vehicleT && pad.parked && pad.hp===97,"the hull parks without immediately reboarding");
  w.x=pad.x+3;advance(st,1);
  Object.assign(w,{x:pad.x,y:pad.y,z:pad.z});advance(st,1);
  assert(w.vehicleT && w.vehicleHp===97,"reboarding retains damage");
  hurtLocalWarrior(st,120,1);
  assert(!w.vehicleT && w.vehicleHp===0 && w.hp===68 && pad.cd>0);
  advance(st,1);hurtLocalWarrior(st,10,254);
  assert.equal(w.hp,58,"next hit damages the dismounted warrior");
  Object.assign(w,{x:pad.x,y:pad.y,z:pad.z});
  pad.cd=0;advance(st,1);assert.equal(w.vehicleHp,150,"replacement hull is new");
  // Legacy and current reconnects, and a live spectator receiving an HP update.
  await openLyokoWorld(st,{mine:{flags:7,vehicle_hp:43}});
  assert(w.vehicleT && w.vehicleHp===43);
  st.spec=true;w.remote={...w,flags:7,char_id:0,vehicle_hp:32};
  interpolateRemotes(st,1/60);assert.equal(w.vehicleHp,32);
  await openLyokoWorld(st,{mine:{flags:7}});
  assert.equal(w.vehicleHp,150);
  Object.assign(w,{charId:4,vehicleT:1,vehicleHp:150,vehicleKind:4,facing:0,x:22,y:12,z:10});
  st.spec=false;
  const shot={x:24,y:12.6,z:11.7,vx:0,vy:0,vz:25,attack:LY_CAST.freeze,dmg:10,rad:.2};
  assert(stepMonsterShot(st,shot,{x:24,y:12.6,z:9},1/60));
  assert(w.vehicleHp===140 && w.hp===58 && !w.frozenT,"a hit on the Manta wing damages only the hull");
  console.log("PASS vehicle absorption, destruction, reboarding, replacement, reconnect and spectator HP");
}

async function checkMissionRules() {
  const arena=await sectorState(1,0,[0,1,3]);arena.isHost=true;
  const [odd,aelita,ulrich]=arena.warriors;
  Object.assign(odd,{x:0,y:arena.towerY,z:3});interact(arena,odd);assert(!odd.inTower);
  odd.score=999;arena.elapsed=999;stepModeRules(arena,.8);assert(!arena.matchOver);
  devirtualizeWarrior(arena,odd,1);advance(arena,240);
  assert(!odd.alive && !arena.matchOver,"PvP has no respawn");devirtualizeWarrior(arena,aelita,2);
  stepModeRules(arena,.8);assert.equal(result.winner,ulrich.name);
  console.log("PASS PvP last-warrior-standing and no respawns");

  let encounters=0;
  const times=new Set();
  for(let seed=0;seed<10000;seed++) {
    const m=newLyokoMission(seed), repeat=newLyokoMission(seed);
    assert.equal(m.encounter,repeat.encounter);
    assert.equal(m.unlockAt,repeat.unlockAt);
    assert(m.unlockAt>=15 && m.unlockAt<=45);
    if(m.encounter) {encounters++;times.add(Math.floor(m.unlockAt));}
  }
  assert(encounters>6800 && encounters<7200 && times.size===30);
  const quiet=await sectorState(1,1,[1]);quiet.isHost=true;
  const q=quiet.mission, quietRunner=quiet.warriors[0];
  q.encounter=false;
  Object.assign(quietRunner,towerDoor(quiet.towers[0]));
  q.age=q.unlockAt-.01;stepScyphozoaHost(quiet,.01);
  assert.equal(towerInteraction(quiet,quietRunner),"");
  q.age=q.unlockAt;stepScyphozoaHost(quiet,.01);
  assert.equal(q.phase,LY_PHASE.clear);assert.equal(towerInteraction(quiet,quietRunner),"enter");
  q.age=1000;stepScyphozoaHost(quiet,.01);assert.equal(q.target,255);
  const copy=await sectorState(1,1,[1]);applyMissionSnapshot(copy,missionSnapshot(quiet),true);
  assert(!copy.mission.arrived && copy.mission.phase===LY_PHASE.clear);
  const coder=copy.warriors[0];Object.assign(coder,{inTower:true,towerIndex:0});
  assert(canUseTowerTerminal(copy,coder));
  copy.isHost=true;
  Object.assign(coder,{x:0,y:LY_INTERIOR_Y+LY_LIFT_HEIGHT,z:-4.5});
  LYOKO.keys.add("f");
  for(let i=0;i<185 && !copy.matchOver;i++) stepModeRules(copy,1/60);
  LYOKO.keys.clear();
  assert.equal(copy.mission.phase,LY_PHASE.clear);
  assert(copy.matchOver && result.winner==="Lyoko Warriors");
  console.log("PASS randomized co-op schedule",encounters,"of 10000, quiet unlock, replication and Code Lyoko victory");

  // --- Scyphozoa targets Aelita first even when she is AI-controlled.
  const ai=await sectorState(1,1,[0,2]);ai.isHost=true;ai.monsters=[];
  ai.mission.encounter=true;
  assert(ai.allyAelita && ai.allyAelita.charId===1,"AI Aelita joins a team without Aelita");
  assert.equal(chooseScyTarget(ai),ai.allyAelita,"the AI Aelita is the first target, not a human warrior");
  assert.equal(ai.mission.roster.used,(1<<0)|(1<<2)|(1<<1),"registry holds both humans and the AI Aelita");
  assert(!availableChars(ai).includes(1),"Aelita is never offered while AI Aelita exists");
  // Isolate targeting and restraint from the runners' navigation and combat.
  const progressGrab=()=>{
    for(let i=0;i<90*30 && ai.mission.phase!==LY_PHASE.grabbing;i++) {
      ai.mission.age+=1/30;stepScyphozoaHost(ai,1/30);
    }
    assert.equal(ai.mission.phase,LY_PHASE.grabbing);
    return missionCaptive(ai);
  };
  assert.equal(progressGrab(),ai.allyAelita);
  releaseCapture(ai,true);
  const decoy=progressGrab();
  assert(ai.warriors.includes(decoy),"rescuing AI Aelita redirects the next grab to a player");
  ai.mission.age=LY_GRAB_TIME;stepScyphozoaHost(ai,1/30);
  assert(decoy.corrupt && !ai.allyAelita.corrupt);
  assert.equal(progressGrab(),ai.allyAelita);
  ai.allyAelita.hp=73;
  ai.mission.age=LY_GRAB_TIME;stepScyphozoaHost(ai,1/30);
  assert(ai.allyAelita.corrupt && ai.allyAelita.hp===273 && decoy.corrupt);
  const late=await sectorState(1,1,[0,2]);late.spec=true;late.meSeat=null;
  applyMissionSnapshot(late,missionSnapshot(ai));
  assert(late.allyAelita.corrupt && late.allyAelita.hp===273 && late.warriors[decoy.seat].corrupt,
    "a late spectator sees both the diverted player and AI Aelita under XANA control");

  // --- Full capture cycle with a human Aelita and two teammates.
  const st=await sectorState(1,1,[1,0,3]);st.isHost=true;st.monsters=[];
  const [pink,friend,third]=st.warriors,m=st.mission;
  const until=(condition,seconds=40,label="")=>{
    for(let i=0;i<seconds*30 && !condition() && !st.matchOver;i++){st.elapsed+=1/30;tickLifeTimers(st,1/30);stepMission(st,1/30);}
    assert(condition(),"expected mission transition "+label+", phase="+m.phase+" target="+m.target+" age="+m.age.toFixed(2));
  };
  assert.equal(chooseScyTarget(st),pink);
  m.encounter=true;
  until(()=>m.phase===LY_PHASE.stalking,LY_COOP.latest+1,"arrival");
  const victimAt=Math.hypot(m.sx-pink.x,m.sz-pink.z);
  assert(victimAt>=8,"the Scyphozoa never appears on top of its victim ("+victimAt.toFixed(1)+")");
  assert(m.sy>pink.y+3,"it arrives above the victim");
  until(()=>m.phase===LY_PHASE.reaching,40,"reach");
  assert(!missionControlsWarrior(st,pink),"a reaching grab is still escapable");
  until(()=>m.phase===LY_PHASE.grabbing,5,"restraint");
  assert(missionControlsWarrior(st,pink) && pink.capture,"restraint confirmed");
  const restrainAt=m.age;
  for(let i=0;i<20;i++){st.elapsed+=1/30;stepMission(st,1/30);}
  assert(pink.y>pink.capture.floor+.3,"the captive is lifted clear of the floor");
  assert(pink.y<=pink.capture.floor+LY_COOP.lift+.01,"lift stays within the configured clearance");
  const restored=await sectorState(1,1,[1,0,3]);restored.isHost=true;
  applyMissionSnapshot(restored,missionSnapshot(st),true);
  const suspended=restored.warriors[0];
  assert(!suspended.grounded);
  stepMission(restored,1/30);
  assert(Math.abs(suspended.y-pink.y)<.01,"a host reconnect cannot lift a captive twice");
  releaseCapture(restored,true);
  for(let i=0;i<15;i++) stepMission(restored,1/30);
  assert(suspended.grounded && Math.abs(suspended.y-pink.capture.floor)<.1 && restored.mission.divert,
    "a restored grab can still be interrupted and divert to another warrior");
  LYOKO.state=st;
  // Rescue: a shot through the body hitbox during the hold.
  const shot={x:m.sx,y:m.sy,z:m.sz,vx:0,vy:0,vz:10,dmg:10,rad:.2,ownerSeat:friend.seat};
  assert(missionShotContact(st,shot,{...shot,z:shot.z-1}),"a shot at the body interrupts the capture");
  assert.equal(m.phase,LY_PHASE.returning);assert(m.divert,"the Scyphozoa diverts to another warrior");
  assert(!pink.corrupt,"no corruption after a rescue");
  until(()=>!missionControlsWarrior(st,pink),2,"release");
  assert(Math.abs(pink.y-pink.capture?.floor ?? pink.y)<.05 || pink.grounded,"the rescued captive is lowered safely");
  // Diversion: the next capture targets a non-Aelita warrior, then returns to Aelita.
  until(()=>m.phase===LY_PHASE.grabbing && m.target!==1,60,"diverted capture");
  const diverted=entityByChar(st,m.target);
  assert(diverted && diverted.charId!==1);
  until(()=>diverted.corrupt,6,"diverted corruption");
  assert(m.converted.includes(diverted.charId) && !m.divert,"after a conversion it returns to Aelita");
  const rs=rosterSeat(st,diverted.seat);
  assert.equal(rs.status,LY_STATUS.choosing,"the corrupted player is offered a choice");
  assert.equal(rs.left,LY_COOP.respawns,"corruption does not consume a respawn");
  until(()=>m.phase===LY_PHASE.stalking && m.target===1,30,"back to Aelita");

  // --- Replacement: the corrupted warrior stays, a new entity joins the seat.
  const seat=diverted.seat,used=m.roster.used;
  const free=availableChars(st);
  assert(free.length===2 && !free.includes(diverted.charId));
  assert(!handleSwapRequest(st,seat,pink.charId),"an active character cannot be selected");
  assert(handleSwapRequest(st,seat,free[0]),"replacement granted");
  assert(!handleSwapRequest(st,third.seat,free[0]),"a simultaneous request for the same character is refused");
  const replacement=st.warriors[seat];
  assert.equal(replacement.charId,free[0]);assert(replacement!==diverted);
  assert(st.orphans.includes(diverted) && diverted.corrupt && diverted.orphan,"the corrupted warrior remains a separate XANA entity");
  assert.equal(entityByChar(st,diverted.charId),diverted,"its character was not overwritten");
  assert.equal(m.roster.used,used|(1<<free[0]));
  assert.equal(rosterSeat(st,seat).status,LY_STATUS.active);
  assert.equal(rosterSeat(st,seat).left,LY_COOP.respawns,"switching keeps the respawn allowance");
  // The orphan is permanently devirtualized when defeated; the replacement is unaffected.
  damageCaptive(st,diverted,500,third.seat);
  assert(diverted.gone && !diverted.alive,"an abandoned corrupted warrior is permanently devirtualized");
  assert.equal(st.warriors[seat],replacement);assert.equal(rosterSeat(st,seat).left,LY_COOP.respawns);
  assert(st.outEvents.some(e=>e.k==="edevirt" && e.tgt===diverted.charId && e.v1===0));

  // --- Spectating owner recovers with a respawn, or is eliminated without one.
  const rec=await sectorState(2,1,[1,0,3]);rec.isHost=true;rec.monsters=[];
  const [, odd2, ulrich2]=rec.warriors;
  odd2.corrupt=true;rec.mission.converted.push(0);rosterSeat(rec,1).status=LY_STATUS.choosing;
  handleSwapRequest(rec,1,255);assert.equal(rosterSeat(rec,1).status,LY_STATUS.spectating);
  damageCaptive(rec,odd2,500,2);
  assert.equal(rosterSeat(rec,1).status,LY_STATUS.respawning);assert.equal(rosterSeat(rec,1).left,2,"recovery consumes one respawn");
  assert(!odd2.corrupt && !odd2.alive && !odd2.gone && rec.warriors[1]===odd2,"the original warrior recovers");
  ulrich2.corrupt=true;rec.mission.converted.push(3);Object.assign(rosterSeat(rec,2),{status:LY_STATUS.spectating,left:0});
  damageCaptive(rec,ulrich2,500,1);
  assert(ulrich2.gone && rosterSeat(rec,2).status===LY_STATUS.eliminated,"no respawns: permanently devirtualized");

  // --- Respawn allowance: three revirtualizations, then permanent elimination.
  const life=await sectorState(0,1,[0,1]);life.isHost=true;life.monsters=[];
  const runner=life.warriors[0];
  for(let n=0;n<4;n++) {
    Object.assign(runner,{alive:true,hp:100,virtT:0,protectT:0});
    devirtualizeWarrior(life,runner,254);rosterHostStep(life);
    const s=rosterSeat(life,0);
    if(n<3) {
      assert.equal(s.status,LY_STATUS.respawning);assert.equal(s.left,2-n);
      for(let i=0;i<200 && !runner.alive;i++) {life.elapsed+=1/60;stepLocalPlayer(life,1/60);}
      assert(runner.alive && runner.virtT>0,"revirtualizes after the delay");
      rosterHostStep(life);assert.equal(s.status,LY_STATUS.active);
    } else {
      assert.equal(s.status,LY_STATUS.eliminated,"the fourth defeat is permanent");
      for(let i=0;i<240;i++) {life.elapsed+=1/60;stepLocalPlayer(life,1/60);}
      assert(!runner.alive,"no respawn beyond the allowance");
    }
  }
  // Human Aelita out of respawns ends the match for XANA.
  const pinkOut=life.warriors[1];
  Object.assign(rosterSeat(life,1),{left:0});devirtualizeWarrior(life,pinkOut,254);rosterHostStep(life);
  checkMissionOutcome(life);assert.equal(result.winner,"X.A.N.A.");assert.match(result.reason,/permanently/);
  console.log("PASS Aelita-first targeting, reach, restraint, lift, rescue, diversion, conversion, replacement, registry, recovery and respawn limits");

  // --- Snapshot over RF: roster, corruption and orphans replicate.
  const guest=await sectorState(1,1,[1,0,3]);
  const snap=missionSnapshot(st);
  applyMissionSnapshot(guest,snap);
  assert.equal(guest.warriors[seat].charId,replacement.charId,"the guest swaps the seat's entity");
  assert.equal(guest.mission.roster.used,m.roster.used&31);
  assert.equal(rosterSeat(guest,seat).status,LY_STATUS.active);
  const frame={...missionSnapshot(st),sx:m.sx+40};
  applyMissionSnapshot(guest,frame);stepMissionReplicas(guest,.05);
  assert([guest.mission.sx,guest.mission.sy,guest.mission.sz].every(Number.isFinite),"replica interpolation stays finite");
  stepMissionReplicas(guest,undefined);stepMissionReplicas(guest,0);
  assert([guest.mission.sx,guest.mission.sy,guest.mission.sz].every(Number.isFinite),"missing dt is ignored, not propagated as NaN");

  // --- Corrupted Aelita: +200 LP capped at 300; defeat wins for the warriors.
  const pos=await sectorState(2,1,[0,2]);pos.isHost=true;pos.monsters=[];
  for(const [hp,want] of [[100,300],[73,273],[60,260],[20,220]]) {
    const a=pos.allyAelita;Object.assign(a,{hp,corrupt:false,alive:true,gone:false});
    Object.assign(pos.mission,{phase:LY_PHASE.grabbing,target:1,age:3.49});a.capture=null;
    stepMission(pos,.05);
    assert(a.corrupt && a.hp===want,`corrupted Aelita ${hp} LP becomes ${want}`);
  }
  damageCaptive(pos,pos.allyAelita,400,0);
  assert.equal(result.winner,"Lyoko Warriors");
  // Corrupted Aelita with no loyal fighters left ends for XANA instead of stalling.
  const stall=await sectorState(2,1,[0]);stall.isHost=true;stall.monsters=[];
  stall.allyAelita.corrupt=true;stall.mission.phase=LY_PHASE.possessed;stall.mission.target=1;
  Object.assign(rosterSeat(stall,0),{status:LY_STATUS.eliminated});
  checkMissionOutcome(stall);assert.match(result.reason,/No loyal warriors/);
  console.log("PASS corrupted Aelita HP, defeat victory, stall prevention and snapshot replication");
}

async function checkCorruptedReplacement() {
  const host=await sectorState(1,1,[1]);host.isHost=true;
  const aelita=host.warriors[0];
  Object.assign(aelita,{addr:1,hp:40,deaths:1});
  completeCorruption(host,aelita);
  assert(handleSwapRequest(host,0,0));
  assert.equal(host.warriors[0].addr,1,"replacement keeps its station for the result table");
  assert.equal(aelita.addr,null);
  Object.assign(aelita,{inTower:true,towerIndex:1,x:0,y:LY_INTERIOR_Y+LY_LIFT_HEIGHT,z:-4,codeTime:1.7});
  const snapshot=missionSnapshot(host);
  for(const restoringHost of [false,true]) {
    const st=await sectorState(1,1,restoringHost?[0]:[1]);
    st.isHost=restoringHost;st.spec=!restoringHost;
    const odd=st.warriors[0];
    odd.deaths=1;
    if(st.spec) odd.remote={char_id:0,flags:3,deaths:1};
    await openLyokoWorld(st,{mon_sync:{t:53000,wave:1,mission:snapshot,mons:[]}});
    const enemy=entityByChar(st,1);
    assert(enemy?.corrupt && enemy.orphan && enemy.inTower && enemy.hp===240);
    assert(!st.allyAelita && missionEntities(st).length===2,"one Aelita after restoring a swap");
    assert.equal(st.warriors[0].charId,0);
    if(st.spec) {
      assert.equal(st.warriors[0].remote?.char_id,0,"keep a new character frame received before the roster");
    } else {
      assert.equal(enemy.codeTime,1.7);
      rosterHostStep(st);assert.equal(rosterSeat(st,0).left,3,"restoring prior deaths does not consume another life");
      st.viewSpectate=true;
      setSpecCam(st,1);assert.equal(cameraWarrior(st),enemy);
      LYOKO.onKey({key:"0"});assert.equal(cameraWarrior(st),null);
      st.viewSpectate=false;
      const defender=st.warriors[0];
      Object.assign(defender,{inTower:true,towerIndex:1});
      const shot={x:0,y:enemy.y+.9,z:-4,vx:0,vy:0,vz:-10,dmg:240,rad:.4,ownerSeat:0,space:1};
      assert(!missionShotContact(st,shot,shot),"a shot from the other tower cannot hit Aelita");
      shot.space=combatSpace(defender);
      assert(missionShotContact(st,shot,shot));
      assert(st.matchOver && result.winner==="Lyoko Warriors");
    }
  }
  console.log("PASS station identity, late spectator, host rejoin, orbit and stopping Code XANA inside the clean tower");
}

async function checkLayouts() {
  const data=JSON.parse(fs.readFileSync(path.join(assets,"tower-sites.json"),"utf8"));
  for(let sector=0;sector<5;sector++) {
    const s=data.sectors[sector];
    // Four to eight where the geography permits; the rugged Mountain Sector yields three.
    assert(s.sites.length>=(sector===3?3:4),"validated sites in "+s.name);
    const pairs=new Set();
    for(let index=0;index<s.layouts.length;index++) {
      const st=await sectorState(sector,1,[0],false,index);st.isHost=true;st.monsters=[];
      const full=await sectorState(sector,1,[0,2,3,4],false,index);
      assert(full.allyAelita && full.spawnPads.every(p=>Math.hypot(p.x-full.allyAelita.x,p.z-full.allyAelita.z)>=2),
        "AI Aelita gets her own spot with four players in "+s.name+" layout "+index);
      for(const p of [...full.spawnPads,full.allyAelita]) for(const pk of full.pickups) {
        if(pk.kind===3) continue;
        visitParkedBodies(pk,(x,y,z,r)=>assert(Math.hypot(x-p.x,z-p.z)>=r+.46,
          "parked vehicle overlaps a spawn in "+s.name+" layout "+index));
      }
      LYOKO.state=st;
      const [red,clean]=st.towers;
      pairs.add(red.x+","+red.z+">"+clean.x+","+clean.z);
      assert(Math.hypot(red.x-clean.x,red.z-clean.z)>30,"towers are far apart");
      assert(st.layout && st.layout.index===index);
      for(const pad of st.spawnPads) {
        const h=groundHeightAt(st,pad.x,pad.y+.1,pad.z,0);
        assert(h!==null && Math.abs(h-pad.y)<.2,"pad rests on terrain");
        assert(Math.hypot(pad.x-red.x,pad.z-red.z)>40,"the team arrives far from the corrupted tower");
        for(const item of st.pickups) {
          const d=Math.hypot(item.x-pad.x,item.z-pad.z);
          assert(d>1.8 && d<16,"vehicles are reachable from every pad");
        }
      }
      // Tower entrances are reachable at both sites.
      for(const [i,site] of st.towers.entries()) {
        const w=st.warriors[0];
        Object.assign(w,warrior(0),{x:site.x,y:site.y+.05,z:site.z+5.5});
        resolveActorMotion(st,w,actorPosition(w));
        assert.equal(towerInteraction(st,w)==="enter" || entranceTower(st,w)===i,true,"entrance "+i+" reachable in "+s.name+" layout "+index);
      }
      // AI runners complete both codes at these sites.
      for(const index2 of [0,1]) {
        const run=await sectorState(sector,1,index2?[1]:[0],false,index);run.isHost=true;run.monsters=[];
        const runner=index2?run.warriors[0]:run.allyAelita;
        if(index2) {runner.corrupt=true;run.mission.phase=LY_PHASE.possessed;run.mission.target=1;}
        else run.mission.phase=LY_PHASE.stalking;
        run.mission.age=-1e9;
        runner.cooldown=index2?0:Infinity; // Corrupted Aelita must choose ground even with wings available.
        for(let i=0;i<5000 && !run.matchOver;i++) {run.elapsed+=.05;stepCodeRunner(run,runner,index2,.05);}
        if(index2) assert.equal(runner.cooldown,0,"corrupted Aelita used wings on a walkable layout");
        assert(run.matchOver,`${index2?"corrupted":"loyal"} runner reaches tower ${index2} in ${s.name} layout ${index}`);
        assert.equal(result.winner,index2?"X.A.N.A.":"Lyoko Warriors");
      }
    }
    console.log(`PASS ${s.name}: ${s.layouts.length} layouts (${pairs.size} ordered pairs), spawns, vehicles, entrances and both AI code runs`);
  }
}

async function checkLifecycle() {
  const st=await sectorState(1,1,[0,1],false,0);st.isHost=true;st.monsters=[];st.resumed=false;
  Object.assign(st,{rid:"abc",room:{h:12,players:[12,13]}});
  const w=st.warriors[0];
  startVirtualization(st,w,0);
  assert(w.virtT>0 && w.protectT>=w.virtT,"virtualizing with spawn protection");
  const at=actorPosition(w);
  LYOKO.keys.add("w");advance(st,30);LYOKO.keys.clear();
  assert.deepEqual([w.x,w.z],[at.x,at.z],"cannot move while virtualizing");
  firePrimary(st);triggerAbility(st);assert.equal(st.projectiles.length,0,"cannot attack while virtualizing");
  assert.equal(hurtLocalWarrior(st,50,254),undefined);assert.equal(w.hp,100,"spawn protection blocks damage");
  assert(!scyEligible(st,w),"a virtualizing warrior cannot be captured");
  for(let i=0;i<200;i++) {st.elapsed+=1/60;tickLifeTimers(st,1/60);}
  assert(!(w.virtT>0) && !(w.protectT>0));
  LYOKO.keys.add("w");advance(st,30);LYOKO.keys.clear();
  assert(Math.hypot(w.x-at.x,w.z-at.z)>1,"control returns after virtualization");
  hurtLocalWarrior(st,30,254);assert.equal(w.hp,70);
  // Devirtualization registers once and creates a render-only transition.
  devirtualizeWarrior(st,w,254);devirtualizeWarrior(st,w,254);
  assert.equal(w.deaths,1,"defeat registered exactly once");
  assert(!w.alive && w.transition?.kind==="devirt");
  assert.equal(st.outEvents.filter(e=>e.k==="devirt").length,1);
  // Events: duplicate virt events do not restart the transition.
  const other=st.warriors[1];
  LYOKO.onEvent("lyoko",{r:st.rid,s:1,state:{...other,char_id:1,flags:1},ev:[{k:"virt",by:1,tgt:1,a:3,b:0,c:4,v1:1,v2:0}]});
  const first=other.transition;
  LYOKO.onEvent("lyoko",{r:st.rid,s:1,state:{...other,char_id:1,flags:1},ev:[{k:"virt",by:1,tgt:1,a:3,b:0,c:4,v1:1,v2:0}]});
  assert.equal(other.transition,first,"a retransmitted lifecycle event is idempotent");
  console.log("PASS virtualization lock, spawn protection, single defeat registration and idempotent lifecycle events");
}

async function checkDirector() {
  for(const sector of [0,1,2,3,4]) {
    const st=await sectorState(sector,1,[0,2,3],false,0);st.isHost=true;st.resumed=true;
    for(const w of st.warriors) {Object.assign(w,st.spawnPads[w.seat],{alive:true});}
    st.monsters=[];st.director=null;
    let peak=0,kills=0;
    for(let i=0;i<60*90;i++) {
      st.elapsed+=1/60;
      stepCoopMonsters(st,1/60);
      const live=st.monsters.filter(m=>m.alive);
      peak=Math.max(peak,live.length);
      assert(live.length<=LY_DIRECTOR.maxMonsters,"population stays bounded");
      for(const m of live) {
        if(m.spawnedAt===st.elapsed) {
          for(const w of st.warriors.filter(q=>q.alive)) assert(Math.hypot(m.x-w.x,m.z-w.z)>=LY_DIRECTOR.minDist-.6,"no spawn inside the team's combat space "+JSON.stringify({sector,type:m.type,m:[m.x,m.z],w:[w.x,w.z,w.alive,w.seat]}));
          for(const t of st.towers) assert(Math.hypot(m.x-t.x,m.z-t.z)>=10,"no spawn inside a tower footprint");
          assert(m.y>st.killY,"no spawn in the Digital Sea");
        }
      }
      // Clear the field every 20 s: new monsters must keep arriving.
      if(i%1200===1199) for(const m of live) {m.alive=false;m.hp=0;kills++;}
    }
    const species=new Set(st.monsters.map(m=>m.type));
    assert(peak>=2 && kills>0,"continuous spawning in "+LY_SECTORS[sector].name);
    if(sector===4) assert([...species].every(t=>t===6||t===7),"Carthage keeps Creepers and Mantas");
    const ids=new Set(st.monsters.filter(m=>m.alive).map(m=>m.id&255));
    assert.equal(ids.size,st.monsters.filter(m=>m.alive).length,"monster IDs are unique");
    // Monsters never pick a corrupted warrior.
    st.warriors[1].corrupt=true;
    for(const m of st.monsters.filter(m=>m.alive)) assert.notEqual(nearestWarrior(st,m),st.warriors[1]);
    st.warriors[1].corrupt=false;
  }
  const threat=t=>monsterThreat(t);
  assert.deepEqual([0,6,2,1,7,4,5,3].map(threat),[1,2,2,3,4,4,5,7]);
  console.log("PASS encounter director: bounded threat budget, safe spawn rings, continuous pressure and sector species");
}

async function checkWarriorTactics() {
  const st=await sectorState(4,1,[0]);
  st.isHost=true;st.monsters=[];st.mission.phase=LY_PHASE.waiting;
  const w=st.allyAelita,leader=st.warriors[0];
  Object.assign(w,{x:0,y:groundHeightAt(st,0,9,30,0),z:30,yaw:Math.PI,facing:0});
  Object.assign(leader,{x:0,y:groundHeightAt(st,0,9,39,0),z:39,yaw:Math.PI});
  const advanceAI=seconds=>{
    for(let i=0;i<seconds*60;i++) {st.elapsed+=1/60;stepWarriorAI(st,w,1/60);}
  };
  const initial=aiDist(w,leader);
  advanceAI(2);
  assert(aiDist(w,leader)<initial-1,"loyal AI follows before the tower unlocks");
  assert(w.abilityT===0,"following a ground-accessible team does not activate wings");
  assert(w.brain.leader===leader,"valid loyal leader is retained");
  const behind={...w,x:w.x-12*Math.sin(bodyHeading(w)),z:w.z-12*Math.cos(bodyHeading(w))};
  assert(!aiInView(w,behind),"rear enemy at range is not seen");
  const front={...w,x:w.x+12*Math.sin(bodyHeading(w)),z:w.z+12*Math.cos(bodyHeading(w))};
  assert(aiInView(w,front),"front enemy at range is seen");
  assert(aiAggression(0)>aiAggression(2) && aiAggression(2)>aiAggression(5) && aiAggression(5)>aiAggression(7));
  const sparse=aiSupport(st,w);
  st.monsters.push({type:0,id:88,hp:50,alive:true,x:w.x+300,y:w.y,z:w.z,cast:{}});
  assert.equal(aiSupport(st,w),sparse,"distant monsters cannot count as local support");
  // Same valid opportunity, seeds and geometry; vary only effective support.
  const rates=[0,2,4,8].map(support=>{
    let attacks=0;
    for(let seed=0;seed<120;seed++) {
      const target={...leader,x:w.x,y:w.y,z:w.z+12};
      const brain={visible:[target],mem:new Map(),random:mulberry32(seed),
        profile:LY_AI.profiles.normal,side:1,aggression:aiAggression(support),dodgeAt:0};
      w.corrupt=true;w.hp=100;st.mission.phase=LY_PHASE.possessed;
      st.towers[1]={x:w.x+48,y:w.y,z:w.z+48};
      aiDecide(st,w,brain,0);
      if(brain.action==="cover-fire") attacks++;
    }
    return attacks;
  });
  assert(rates[0]>rates[1] && rates[1]>rates[2] && rates[2]>rates[3],"attack choices decrease as local support rises: "+rates);
  console.log("PASS corrupted Aelita opportunistic attack decisions, 120 seeds per support tier:",rates);
  const t=warrior(1);
  assert(activateWarriorAbility(st,t,null,false));
  tickWarriorAbility(t,4);
  assert.equal(t.abilityT,6);assert.equal(t.cooldown,30);
  assert(!activateWarriorAbility(st,t,null,false));
  t.abilityT=0;tickWarriorAbility(t,1);
  assert.equal(t.cooldown,29);assert(!activateWarriorAbility(st,t,null,false));
  tickWarriorAbility(t,29);assert(activateWarriorAbility(st,t,null,false));
  // Explicit escape flight on an open floor, with the real timer and physics.
  const flightSt={sector:0,elapsed:0,warriors:[],pickups:[],monsters:[],towers:[],orphans:[],
    colliders:[],killY:-15,
    terrainPolys:[{minX:-25,maxX:25,minZ:-25,maxZ:25,poly:[[-25,-25],[25,-25],[25,25],[-25,25]],yAt:()=>0}]};
  const flyer=warrior(1);Object.assign(flyer,{x:0,y:0,z:0});
  const landing={x:0,y:0,z:8};
  stepAIRoute(flightSt,flyer,landing,.05,4.8,"escape",{allowFlight:true,escape:true});
  assert(flyer.aiFlight && flyer.abilityT===10,"clear emergency route activates wings");
  let peak=0,frames=0;
  for(;flyer.aiFlight && frames<200;frames++) {
    flightSt.elapsed+=.05;tickWarriorAbility(flyer,.05);stepAIFlight(flightSt,flyer,.05);
    peak=Math.max(peak,flyer.y);
  }
  assert(peak>1 && aiDist(flyer,landing)<.23 && !flyer.abilityT && flyer.cooldown===30,"bounded flight takes off, lands and recharges");
  console.log("PASS loyal cohesion before unlock, ground preference, FOV, local support and shared ability recharge");
}

async function checkAIWayTowerExit() {
  const st=await sectorState(0,1,[0],false);
  st.isHost=true;
  st.monsters=[];
  const ally=st.allyAelita, leader=st.warriors[0];
  Object.assign(leader,{inTower:true,towerIndex:1,x:2.4,y:LY_INTERIOR_Y,z:0});
  Object.assign(ally,{inTower:true,towerIndex:1,x:0,y:LY_INTERIOR_Y,z:1.7});
  st.mission.phase=LY_PHASE.waiting;
  const decide=()=> {
    const brain={visible:[],mem:new Map(),random:mulberry32(1),profile:LY_AI.profiles.normal};
    aiDecide(st,ally,brain,st.elapsed);
    return brain.action;
  };
  assert.equal(decide(),"wait","AI waits with a team inside a Way Tower while the objective is locked");
  st.mission.phase=LY_PHASE.clear;
  st.wayTravel={active:true};
  assert.equal(decide(),"wait","AI stays with the team during Way Tower gathering");
  st.wayTravel.active=false;
  assert.equal(decide(),"exitWayTower","unlocked normal Tower takes priority even when the human has stayed behind");
  for(let i=0;i<180 && ally.inTower;i++) {st.elapsed+=1/60;stepWarriorAI(st,ally,1/60);}
  assert(!ally.inTower,"AI takes the actual lower-platform doorway");
  assert(Math.abs(ally.z-st.towers[1].z-5.9)<.1);
  console.log("PASS AI Way Tower gathering and unlocked objective escape");
}

function checkTransitionDisposal() {
  let detached=0, pulseDisposals=0, pooledDisposals=0, gone=0;
  const pooled={dispose(){pooledDisposals++;}};
  const mesh={removeFromParent(){detached++;},material:pooled};
  const st={projectiles:[{mesh}],voxels:[{mesh}],fxPulses:[{mesh,mat:{dispose(){pulseDisposals++;}}}],
     pendingCasts:[{}]};
  clearLyokoCombatEffects(st);
  clearLyokoCombatEffects(st);
  assert.deepEqual([detached,pulseDisposals,pooledDisposals],[3,1,0]);
  assert(!st.projectiles.length && !st.voxels.length && !st.fxPulses.length && st.pendingCasts===null);
  const inst={isInstancedMesh:true,geometry:pooled,dispose(){gone++;}};
  disposeLyokoObject({traverse(use){use(inst);use(inst);}});
  assert.deepEqual([gone,pooledDisposals],[1,1],"release instance buffers separately from geometry");
  console.log("PASS transition cleanup releases owned resources without disposing borrowed pools");
}

async function main() {
  for (let sector = 0; sector < 5; sector++) await checkMap(sector);
  for(let sector=0;sector<5;sector++) await checkDeployment(sector);
  await checkSolidContacts();
  await checkVehicleShield();
  await checkEncounters();
  await checkMissionRules();
  await checkCorruptedReplacement();
  await checkLifecycle();
  await checkDirector();
  await checkWarriorTactics();
  await checkAIWayTowerExit();
  checkTransitionDisposal();
  await checkLayouts();
  const st = await sectorState(4);
  const w = st.warriors[0];
  checkVehicles(st, w);
  checkPowers(st, w);
  console.log("PASS all vehicle ownership combinations, touch flight, dismount and five equipped powers");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
