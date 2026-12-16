const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict");
const read=name=>fs.readFileSync("wavelink/web/static/"+name,"utf8");
const core=read("lyoko.js");
const storage=new Map();
const ctx=vm.createContext({
  sessionStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  FLAG_VEHICLE:4,VEHICLE_MAX_HP:150,OWN_VEHICLE:{0:0,2:2,3:1,4:4},
  isWayTowerSite:(st,i)=>i===1 && st.sector<4, isTravelLocked:st=>!!st.locked,
  missionControlsWarrior:(_,w)=>!!w.corrupt, bodyHeading:w=>w.heading,
  rideDismount:(st)=>{st.ride=null;st.passenger.passengerOf=null;},
  resolveActorMotion:()=>{}, actorPosition:()=>{}, lyPlaySfx:()=>{},
  queueEv:(st,e)=>st.events.push(e),
});
vm.runInContext(read("lyoko-vehicles.js")+core.slice(core.indexOf("function dismountWarrior"),core.indexOf("// Virtualizing warriors")),ctx);
ctx.grab=vm.runInContext("(st,me)=>{"+core.slice(core.indexOf("  // Vehicle & Life Recharge Pickups"),core.indexOf("  // Digital Sea instant devirtualization below y_kill"))+"}",ctx);
function make() {
  const home={x:-3,y:1,z:1,yaw:0};
  const pk={kind:0,id:0,...home,home,cd:0};
  const w={charId:0,seat:0,alive:true,flags:5,vehicleT:1,vehicleHp:77,x:20,y:9,z:-5,heading:-.38};
  return {st:{sector:2,rid:"game",round:3,warriors:[w],meSeat:0,worldReady:true,pickups:[pk],events:[],elapsed:5,isHost:true},w,pk,home};
}
const {st,w,pk,home}=make();
const foreign={charId:2,seat:1,alive:true,x:w.x,y:w.y,z:w.z};
st.ride={driver:0};
st.passenger={passengerOf:0};
ctx.dismountWarrior(st);
assert.equal(st.passenger.passengerOf,null);
assert.equal(w.vehicleT,0);
assert.ok(ctx.parkedVehicleVisible(st,pk));
assert.deepEqual([pk.x,pk.y,pk.z,pk.yaw,pk.hp],[20,9,-5,-.38,77]);
ctx.grab(st,w);
ctx.grab(st,foreign);
const duplicate={...foreign,charId:0};
ctx.grab(st,duplicate);
assert.ok(!duplicate.vehicleT,"a second PvP warrior with the same character cannot take the parked hull");
assert.ok(!w.vehicleT && !foreign.vehicleT && pk.waitForOwnerExit);
w.x+=3; ctx.grab(st,w);
w.x-=3; ctx.grab(st,w);
assert.equal(w.vehicleT,1);
assert.equal(w.vehicleHp,77);
assert.ok(!pk.parked && !ctx.parkedVehicleVisible(st,pk));
w.inTower=true;w.towerIndex=1;
ctx.dismountWarrior(st);
const e=st.events.at(-1);
const remote=make();
const packet={s:0,state:{char_id:0,flags:1,vehicle_hp:77}};
assert.ok(ctx.acceptParkedVehicleEvent(remote.st,e,remote.w,packet));
assert.deepEqual([remote.pk.x,remote.pk.y,remote.pk.z,remote.pk.hp,remote.pk.space],[20,9,-5,77,2]);
assert.ok(!ctx.vehiclePickupNear(remote.pk,remote.w));
remote.st.sector=1;
assert.ok(!ctx.acceptParkedVehicleEvent(remote.st,e,remote.w,packet));
remote.st.sector=2;remote.st.locked=true;
assert.ok(!ctx.acceptParkedVehicleEvent(remote.st,e,remote.w,packet));
remote.st.locked=false;packet.s=1;
assert.ok(!ctx.acceptParkedVehicleEvent(remote.st,e,remote.w,packet));
packet.s=0;packet.state.flags=5;
assert.ok(!ctx.acceptParkedVehicleEvent(remote.st,e,remote.w,packet));
const reload=make();
reload.w.vehicleT=0;reload.w.vehicleHp=0;
ctx.restoreLocalVehicleParking(reload.st,reload.w);
assert.equal(reload.w.vehicleHp,77);
assert.equal(reload.pk.space,2);
assert.ok(reload.pk.parked);
const rematch=make();
rematch.st.round++;rematch.w.vehicleT=0;
ctx.restoreLocalVehicleParking(rematch.st,rematch.w);
assert.ok(!rematch.pk.parked);
w.vehicleT=1;w.vehicleHp=0;
ctx.dismountWarrior(st,true);
assert.deepEqual([pk.x,pk.y,pk.z,pk.hp,pk.cd],[home.x,home.y,home.z,0,14]);
console.log("PASS: parking pose/LP, owner-only walk-off/re-entry, passenger release, current-sector/spatial RF validation, reload, rematch, destruction.");
