// Run with node tests/lyoko-gameplay.cjs. WebGL coverage is in test_lyoko.py.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "../wavelink/web/static");
const assets = path.join(root, "models/lyoko");
const context = { beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {} };

let result;
global.api=async (url,body)=>{if(body.fin) result=body.fin;};
global.window = { addEventListener() {} };
global.document = { createElement: () => ({ getContext: () => context }) };
global.fetch = async url => new Response(fs.readFileSync(path.join(assets, path.basename(url))));
for (const file of ["lyoko-world.js", "lyoko-physics.js", "lyoko-vehicles.js", "lyoko-encounters.js", "lyoko-mission.js", "lyoko.js"]) {
  vm.runInThisContext(fs.readFileSync(path.join(root, file), "utf8"), { filename: file });
}

function warrior(charId, seat = 0) {
  return {
    charId, seat, name: LY_CHARS[charId].name, alive: true, hp: 100, grounded: true,
    x: 0, y: 0, z: 10, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0,
    cooldown: 0, fireCd: 0, shieldT: 0, abilityT: 0, attackT: 0, vehicleT: 0, flags: 3, score: 0,
  };
}

async function sectorState(sector,mode=0,chars=[0]) {
  const st = {
    sector, seed: 67, mode, wave: 1, meSeat: 0, dom: {}, joy: { x: 0, y: 0 },
    touchBtns: {}, warriors: chars.map((id,i)=>warrior(id,i)), monsters: [], projectiles: [], outEvents: [], elapsed: 0,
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
      assert.equal(pad.cd > 0, owned);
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
  for(let i=0;i<120;i++) {
    st.elapsed+=1/60;
    stepCoopMonsters(st,1/60);
  }
  assert(average()<initial-1 && st.outEvents.some(e=>e.k==="mon_cast"),"the first wave closes in and attacks");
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
  dismountWarrior(st);pad.cd=0;advance(st,1);
  assert(w.vehicleT && w.vehicleHp===97,"reboarding retains damage");
  hurtLocalWarrior(st,120,1);
  assert(!w.vehicleT && w.vehicleHp===0 && w.hp===68 && pad.cd>0);
  advance(st,1);hurtLocalWarrior(st,10,254);
  assert.equal(w.hp,58,"next hit damages the dismounted warrior");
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
  assert(!odd.alive && !arena.matchOver);devirtualizeWarrior(arena,aelita,2);
  stepModeRules(arena,.8);assert.equal(result.winner,ulrich.name);

  const st=await sectorState(1,1,[1,0,3]);st.isHost=true;st.monsters=[];
  const [pink,friend,third]=st.warriors,m=st.mission;
  const until=(condition,seconds=30)=>{
    for(let i=0;i<seconds*30 && !condition();i++){st.elapsed+=1/30;stepMission(st,1/30);}
    assert(condition(),"expected mission transition, phase="+m.phase+" seat="+m.seat);
  };
  assert.equal(nearestWarrior(st,{x:pink.x,y:pink.y,z:pink.z}).charId===1,false);
  until(()=>m.phase===LY_PHASE.grabbing);
  assert.equal(m.seat,pink.seat);
  const shot={x:m.sx,y:m.sy+2.8,z:m.sz,vx:0,vy:0,vz:10,dmg:10,rad:.2,ownerSeat:friend.seat};
  assert(missionShotContact(st,shot,{...shot,z:shot.z-1}));
  assert(!missionControlsWarrior(st,pink));
  until(()=>m.phase===LY_PHASE.grabbing && m.seat===friend.seat);
  until(()=>m.converted.includes(friend.seat));
  assert(isPossessed(st,friend) && !isPossessed(st,pink));
  pink.hp=73;
  until(()=>isPossessed(st,pink),45);
  assert.equal(pink.hp,273);
  assert(isPossessed(st,friend) && !isPossessed(st,third));
  st.meSeat=pink.seat;
  const xyz=actorPosition(pink),n=st.projectiles.length;
  LYOKO.keys.add("w");advance(st,20);triggerJump(st);firePrimary(st);triggerAbility(st);LYOKO.keys.clear();
  assert.deepEqual(actorPosition(pink),xyz);assert.equal(st.projectiles.length,n);
  const guest=await sectorState(1,1,[1,0,3]);
  applyMissionSnapshot(guest,missionSnapshot(st));
  assert.equal(guest.warriors[0].hp,273);assert(isPossessed(guest,guest.warriors[1]));
  const before=guest.warriors[0].x;
  const frame={...missionSnapshot(st),x:before+3};
  applyMissionSnapshot(guest,frame);stepMissionReplicas(guest,.05);
  assert(guest.warriors[0].x>before && guest.warriors[0].x<frame.x);
  LYOKO.state=st;
  Object.assign(pink,{inTower:true,towerIndex:1,x:0,y:LY_INTERIOR_Y+LY_LIFT_HEIGHT,z:-4,codeTime:2.95});
  const intercept={vx:0,vy:0,vz:-9,dmg:300,ownerSeat:third.seat,x:pink.x,y:pink.y+.9,z:pink.z,rad:.4,space:1};
  assert(!missionShotContact(st,intercept,intercept),"other tower has an independent interior");
  Object.assign(third,{inTower:true,towerIndex:1,x:0,y:pink.y,z:-2});
  assert(canFireInside(st,third));
  intercept.space=combatSpace(third);
  assert(missionShotContact(st,intercept,intercept));
  assert.equal(result.winner,"Lyoko Warriors");

  for(let sector=0;sector<5;sector++) {
    for(const index of [0,1]) {
      const mission=await sectorState(sector,1,index?[1]:[0]);
      mission.isHost=true;mission.monsters=[];
      const runner=index?mission.warriors[0]:mission.allyAelita;
      assert.equal(runner.charId,1);
      mission.mission.phase=index?LY_PHASE.possessed:LY_PHASE.stalking;
      mission.mission.seat=index?0:255;
      assert.equal(mission.towers.length,2);
      for(let i=0;i<2000 && !mission.matchOver;i++) stepCodeRunner(mission,runner,index,.05);
      assert(mission.matchOver,"runner reaches terminal in "+sector);
      assert.equal(result.winner,index?"X.A.N.A.":"Lyoko Warriors");
    }
  }
  const ai=await sectorState(2,1,[0,2]);ai.isHost=true;ai.monsters=[];
  assert.equal(missionTarget(ai),ai.warriors[0]);
  Object.assign(ai.mission,{phase:LY_PHASE.grabbing,converted:[0],seat:4,age:3.49});
  ai.allyAelita.hp=100;stepMission(ai,.05);
  assert(isPossessed(ai,ai.allyAelita) && isPossessed(ai,ai.warriors[0]));
  assert.equal(ai.allyAelita.hp,300);
  damageCaptive(ai,ai.allyAelita,300,1);
  assert.equal(result.winner,"Lyoko Warriors");
  console.log("PASS elimination, rescue, two simultaneous possessions, both AI code routes in five sectors and AI Aelita corruption");
}

async function main() {
  for (let sector = 0; sector < 5; sector++) await checkMap(sector);
  for(let sector=0;sector<5;sector++) await checkDeployment(sector);
  await checkSolidContacts();
  await checkVehicleShield();
  await checkEncounters();
  await checkMissionRules();
  const st = await sectorState(4);
  const w = st.warriors[0];
  checkVehicles(st, w);
  checkPowers(st, w);
  console.log("PASS all vehicle ownership combinations, touch flight, dismount and five equipped powers");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
