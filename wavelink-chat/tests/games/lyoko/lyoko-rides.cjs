// Host-authoritative ride regression (no browser/WebGL/SDR needed).
const assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path"), vm=require("node:vm");
const root=path.resolve(__dirname,"../../../wavelink/web/static");
global.window={addEventListener(){}};
for(const file of ["lyoko-world.js","lyoko-physics.js","lyoko-nav.js","lyoko-vehicles.js","lyoko-encounters.js",
  "lyoko-director.js","lyoko-mission.js","lyoko-rides.js","lyoko.js"])
  vm.runInThisContext(fs.readFileSync(path.join(root,file),"utf8"),{filename:file});

function fixture(id=0,{ai=false,corrupt=false,isHost=true}={}) {
  const driver={charId:id,seat:0,alive:true,hp:86,vehicleT:1,vehicleHp:122,corrupt,x:0,y:0,z:0,facing:0,yaw:Math.PI,
    vx:0,vy:0,vz:0,grounded:true};
  const passenger={charId:1,seat:ai?4:1,alive:true,hp:78,ai,corrupt,x:1.1,y:0,z:-1.45,facing:0,yaw:Math.PI,
    abilityT:0,cooldown:15,vx:0,vy:0,vz:0,grounded:true};
  const st={isHost,mode:1,elapsed:10,meSeat:0,warriors:ai?[driver]:[driver,passenger],
    allyAelita:ai?passenger:null,orphans:[],monsters:[],pickups:[],towerY:0,killY:-10,
    colliders:[{kind:"plat",minX:-50,maxX:50,minY:-2,maxY:0,minZ:-50,maxZ:50}],
    towers:[{x:40,y:0,z:0},{x:-40,y:0,z:0}],mission:{phase:0,target:255}};
  return {st,driver,passenger};
}
const frame=(st,dt=1/60)=>{st.elapsed+=dt;stepRide(st,dt);};
function board(st,driver,passenger) {
  assert(rideRequest(st,driver,LY_RIDE.offer,driver.charId));
  assert(rideRequest(st,passenger,LY_RIDE.accept,driver.charId,st.ride.epoch));
  assert.equal(st.ride.stage,"boarding");
  for(let i=0;i<100 && st.ride?.stage==="boarding";i++) frame(st);
  assert.equal(st.ride.stage,"mounted");
}
for(const id of [0,2,3,4]) {
  const {st,driver,passenger}=fixture(id);
  board(st,driver,passenger);
  const initial=rideSocket(driver);
  assert(Math.hypot(passenger.x-initial.x,passenger.y-initial.y,passenger.z-initial.z)<1e-6);
  driver.x=7;driver.y=2;driver.z=3;driver.facing=Math.PI*.75;driver.vx=2;
  frame(st);
  const moved=rideSocket(driver);
  assert(Math.hypot(passenger.x-moved.x,passenger.y-moved.y,passenger.z-moved.z)<1e-6);
  assert.equal(passenger.facing,driver.facing);
  assert.equal(passenger.hp,78);assert.equal(driver.hp,86);assert.equal(driver.vehicleHp,122);
  assert(!activateWarriorAbility(st,passenger));
  tickWarriorAbility(passenger,1);assert.equal(passenger.cooldown,14);
  const peer=fixture(id,{isHost:false});
  assert(!rideRequest(peer.st,peer.driver,LY_RIDE.offer,id));
  const flags=rideSnapshot(st,7), epoch=st.ride.epoch;
  applyRideSnapshot(peer.st,flags,epoch);
  assert.equal(flags&15,7); assert.equal(peer.passenger.passengerOf,id);
  assert.equal(peer.st.ride.stage,"mounted");
  applyRideSnapshot(peer.st,flags,epoch);
  assert.equal(peer.passenger.passengerOf,id);
  applyRideSnapshot(peer.st,7);
  assert.equal(peer.passenger.passengerOf,null);
  assert(rideRequest(st,driver,LY_RIDE.dismount,id,epoch));
  assert.equal(passenger.passengerOf,null);
  assert.equal(st.ride,null);
  console.log("PASS host mounting, pose socket, movement, HP, replica and dismount:",LY_CHARS[id].name);
}
{
  const {st,driver,passenger}=fixture(0,{ai:true});
  assert(rideRequest(st,driver,LY_RIDE.offer,0));
  frame(st);
  assert.equal(st.ride.stage,"boarding");
  for(let i=0;i<90;i++) frame(st);
  assert.equal(st.ride.stage,"mounted");
  assert.equal(passenger.passengerOf,0);
  driver.vehicleHp=0;driver.y=15; // aerial destruction cannot teleport to ground
  passenger.y=15;
  frame(st);
  assert(passenger.rideFalling && passenger.y===15);
  const y=passenger.y;assert(rideAirRecovery(st,passenger,1/60));assert(passenger.y<y);
  console.log("PASS loyal AI accepts and uses falling physics on aerial breakup");
}
{
  const {st,driver,passenger}=fixture(0,{ai:true});
  // Former preference code rejected dangerously low hulls and near-tower rides.
  // An allied player's deliberate valid offer now comes before any wing decision.
  driver.vehicleHp=15;
  st.towers[0]={x:5,y:0,z:0};
  passenger.cooldown=0;
  assert(rideRequest(st,driver,LY_RIDE.offer,0));
  stepWarriorAI(st,passenger,1/60);
  assert.equal(st.ride.stage,"boarding");
  assert.equal(passenger.abilityT,0);
  assert.equal(passenger.cooldown,0);
  console.log("PASS valid player offer preempts a ready wing ability before the AI decision");
}
{
  const {st,driver,passenger}=fixture(3,{ai:true});
  passenger.y=1.65;
  passenger.abilityT=6;
  passenger.cooldown=30;
  passenger.grounded=false;
  passenger.aiFlight={legs:[{x:17,y:6,z:0}],end:{x:17,y:0,z:0}};
  assert(rideRequest(st,driver,LY_RIDE.offer,3));
  stepWarriorAI(st,passenger,1/60);
  assert(passenger.y<1.65 && passenger.y>1.45,"redirects the flight into a controlled descent");
  assert.equal(st.ride.stage,"offer");
  assert.equal(passenger.passengerOf,undefined);
  for(let i=0;i<135 && st.ride?.stage!=="mounted";i++) {
    stepWarriorAI(st,passenger,1/60);
    frame(st);
  }
  assert.equal(st.ride.stage,"mounted");
  assert.equal(passenger.passengerOf,3);
  assert.equal(passenger.abilityT,0);
  assert(passenger.cooldown>28 && passenger.cooldown<=30,"ride does not reset wing recharge");
  console.log("PASS airborne loyal AI lands beside an offering player, then boards without resetting recharge");
}
{
  const {st,driver,passenger}=fixture(0,{ai:true});
  st.colliders=[]; // no floor to land on
  passenger.y=1.65;passenger.abilityT=6;passenger.grounded=false;
  assert(!rideRequest(st,driver,LY_RIDE.offer,0));
  assert.equal(passenger.abilityT,6);
  assert.equal(passenger.passengerOf,undefined);
  console.log("PASS offers cannot make airborne Aelita cancel wings over a gap");
}
{
  const {st,driver,passenger}=fixture(4,{corrupt:true,ai:true});
  st.towers[1].x=-24;
  frame(st);
  assert(!st.ride,"corrupted Aelita declines a lift when she can walk");
  st.colliders[0].minX=-12;
  st.elapsed+=1;
  frame(st); // corrupted AI driver offers and corrupted Aelita accepts across a gap
  assert.equal(st.ride.stage,"boarding");
  for(let i=0;i<100;i++) frame(st);
  assert.equal(st.ride.stage,"mounted");
  driver.corrupt=false;
  frame(st);assert.equal(st.ride,null);assert.equal(passenger.passengerOf,null);
  console.log("PASS corrupted AI same-side offer/accept and allegiance-change invalidation");
}
{
  const {st,driver,passenger}=fixture();
  passenger.corrupt=true;assert(!rideRequest(st,driver,LY_RIDE.offer,0));
  passenger.corrupt=false;
  assert(rideRequest(st,driver,LY_RIDE.offer,0));
  const old=st.ride.epoch;
  assert(!rideRequest(st,driver,LY_RIDE.accept,0,old));
  assert(rideRequest(st,passenger,LY_RIDE.decline,0,old));
  st.elapsed+=3;assert(rideRequest(st,driver,LY_RIDE.offer,0));
  assert(!rideRequest(st,passenger,LY_RIDE.accept,0,old)); // delayed accept
  st.elapsed+=LY_RIDE.ttl+1;frame(st);assert.equal(st.ride,null);
  for(const stop of ["death","tower","capture"]) {
    st.elapsed+=3;
    driver.alive=true;driver.x=0;driver.z=0;driver.facing=0;
    passenger.x=1;passenger.y=0;passenger.z=-1.35;passenger.rideFalling=false;
    st.mission.phase=0;st.mission.target=255;
    board(st,driver,passenger);
    if(stop==="death") driver.alive=false;
    if(stop==="tower") {driver.x=st.towers[0].x;driver.z=st.towers[0].z+5.85;}
    if(stop==="capture") {st.mission.phase=LY_PHASE.grabbing;st.mission.target=1;}
    frame(st);assert.equal(st.ride,null);assert.equal(passenger.passengerOf,null);
  }
  console.log("PASS rejection, stale request, expiry, death, tower arrival and capture");
}

{
  const {st,driver,passenger}=fixture(0,{ai:true,corrupt:true});
  st.colliders[0].minX=-14; // no ground route to the destination
  driver.vehicleT=0;
  const p={kind:0,x:0,y:0,z:0,cd:0,space:2,hp:71,parked:true,ownerSeat:0};
  st.pickups=[p];
  aiRideVehicle(st,driver,{},1/60);
  assert(!driver.vehicleT,"parked hull in a different realm is not available");
  p.space=0;p.ownerSeat=1;
  aiRideVehicle(st,driver,{},1/60);
  assert(!driver.vehicleT,"possessed driver cannot bypass parked hull seat");
  p.ownerSeat=0;p.waitForOwnerExit=true;
  aiRideVehicle(st,driver,{},1/60);
  assert(!driver.vehicleT,"still needs to leave the pickup radius");
  driver.x=4;aiRideVehicle(st,driver,{},1/60);
  assert(!p.waitForOwnerExit);
  driver.x=0;aiRideVehicle(st,driver,{},1/60);
  assert(driver.vehicleT && driver.vehicleHp===71 && !p.parked,"authorized remount uses the damaged hull");
  st.warriors=[];st.orphans=[driver];p.cd=0;
  assert(!parkedVehicleVisible(st,p),"a mounted possessed orphan still occupies the hull slot");
  console.log("PASS possessed drivers respect ownership, realm and 71-LP parked hulls");
}
