// Presentation regression tests. Use the same HUD observer for host and replica state.
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const root = path.resolve(__dirname, "../../../wavelink/web/static");
global.window = {addEventListener() {}};
global.esc = String;
for (const file of ["lyoko-world", "lyoko-physics", "lyoko-nav", "lyoko-vehicles",
  "lyoko-encounters", "lyoko-director", "lyoko-mission", "lyoko-rides", "lyoko"]) {
  vm.runInThisContext(fs.readFileSync(path.join(root, file + ".js"), "utf8"), {filename:file});
}

function fixture(mode=1) {
  const dom = {};
  for (const id of ["wName","lpWrap","lpBar","lpVal","veh","skillNm","skillCd","topPill",
    "codeBar","codePct","codeFill","twrBar","sub","lives","status","alert","banner","board",
    "xanaBar","xanaTxt","xanaFill","ride","rideHint","rideDecline"]) {
    dom[id]={style:{}, classList:{toggle() {}}, setAttribute(k,v) {this[k]=v;}};
  }
  const warriors=[1,2,4].map((charId,seat)=>({charId,seat,name:"Station "+seat,
    alive:true,hp:100,score:0,x:seat,y:0,z:0,vehicleKind:OWN_VEHICLE[charId]}));
  const st={dom,mode,warriors,meSeat:0,isHost:true,elapsed:4,monsters:[],orphans:[],colliders:[]};
  if (mode) {
    st.mission=newLyokoMission(77);
    st.mission.roster=newRoster(st);
  }
  function refresh() {
    dom.alert.textContent="";
    updateHud(st);
    clearTimeout(st.alertTimer);
    return dom.alert.textContent;
  }
  return {st,dom,refresh,m:st.mission,rs:st.mission?.roster.seats[0],a:warriors[0],y:warriors[1]};
}

{
  const {st,dom,refresh,m,a,y}=fixture();
  assert.match(refresh(), /activated by X\.A\.N\.A\./);
  Object.assign(m,{phase:LY_PHASE.stalking,target:y.charId});
  assert.match(refresh(), /Scyphozoa detected/);
  assert.match(dom.sub.textContent,/approaching Yumi/);
  Object.assign(m,{phase:LY_PHASE.grabbing,age:1.1});
  assert.equal(refresh(),"Yumi has been captured!");
  assert.equal(dom.banner.textContent,"Possession in 2.4 s");
  assert.match(dom.topPill.textContent,/free Yumi/);
  releaseCapture(st,true);
  assert.match(refresh(),/Possession interrupted! Yumi has been freed!/);
  m.phase=LY_PHASE.grabbing;
  refresh();
  completeCorruption(st,y);
  assert.match(refresh(),/^Yumi has been possessed/);
  assert.equal(charAvailability(st,2).why,"Possessed");
  assert.equal(charAvailability(st,0).why,"Available");
  assert.match(charAvailability(st,4).why,/^Active/);
  assert.deepEqual(availableChars(st),[0,3]);
  y.corrupt=false;
  m.converted=[];
  assert.match(refresh(),/Yumi has been freed from X\.A\.N\.A\./);
  Object.assign(m,{phase:LY_PHASE.grabbing,target:1,age:3.49});
  assert.equal(refresh(),"Aelita has been captured!");
  assert.match(dom.topPill.textContent,/possession in progress/);
  assert.equal(dom.banner.textContent,"Possession in 0.1 s");
  st.isHost=false;
  m.ageAt=st.elapsed-.2;
  refresh();
  assert.equal(dom.banner.textContent,"Possession in progress…");
  st.isHost=true;
  a.hp=66;
  completeCorruption(st,a);
  assert.match(refresh(),/Aelita is under X\.A\.N\.A\.'s control/);
  assert.equal(dom.xanaTxt.textContent,"Possessed Aelita · 266 LP");
  assert.equal(dom.lpWrap["aria-valuemax"],300);
  assert.match(dom.topPill.textContent,/Code XANA/);
  Object.assign(a,{inTower:true,towerIndex:1,codeTime:1.5});
  refresh();
  assert.equal(dom.xanaTxt.textContent,"CODE XANA 50%");
}
{
  const {st,dom,refresh,a,rs}=fixture();
  a.virtT=1;
  refresh();
  a.virtT=0;
  assert.equal(refresh(),"Virtualization complete.");
  a.hp=9;
  assert.match(refresh(),/Aelita has 9 LP remaining/);
  a.hp=82;
  assert.equal(refresh(),"Life Points restored.");
  Object.assign(a,{alive:false,hp:0,respawnT:2.2});
  Object.assign(rs,{left:2,status:LY_STATUS.respawning});
  assert.equal(refresh(),"Aelita has been devirtualized.");
  assert.equal(dom.banner.textContent,"Revirtualization in 3 seconds…");
  assert.equal(dom.lives["aria-label"],"Revirtualizations remaining: 2");
  a.respawnT=.05;
  refresh();
  assert.equal(dom.banner.textContent,"Revirtualization in 1 second…");
  Object.assign(a,{alive:true,hp:100,virtT:1});
  rs.status=LY_STATUS.active;
  refresh();
  assert.equal(dom.banner.textContent,"Revirtualizing…");
  a.virtT=0;
  assert.equal(refresh(),"Revirtualization complete.");
  rs.left=0;
  assert.match(refresh(),/Final virtualization/);
  a.alive=false;
  rs.status=LY_STATUS.eliminated;
  assert.match(refresh(),/Spectator Mode activated/);
  assert.equal(charAvailability(st,1).why,"Permanently Devirtualized");
  assert.match(dom.banner.textContent,/permanently devirtualized/);
}
{
  const {st,dom,refresh,a}=fixture();
  refresh();
  st.ride={stage:"offer",driver:4};
  refresh();
  assert.equal(dom.ride.textContent,"Accept Ride");
  assert.equal(dom.rideDecline.hidden,false);
  st.ride.stage="boarding";
  assert.equal(refresh(),"Aelita is boarding.");
  st.ride.stage="mounted";
  a.passengerOf=4;
  assert.equal(refresh(),"Aelita is riding with William.");
  assert.equal(dom.veh.textContent,"Ride-along · William");
  a.passengerOf=null;
  st.ride=null;
  assert.equal(refresh(),"Aelita has dismounted.");
  st.meSeat=2;
  const driver=st.warriors[2];
  Object.assign(driver,{vehicleT:1,vehicleHp:150});
  refresh();
  assert.equal(dom.veh.textContent,"Black Manta · 150/150 LP");
  driver.vehicleHp=28;
  assert.equal(refresh(),"Vehicle LP critical!");
  st.ride={stage:"boarding",driver:4};
  assert.equal(refresh(),"Aelita accepted your ride.");
  assert.equal(lyPowerState(driver,false),"READY");
  driver.cooldown=12.5;
  assert.equal(lyPowerState(driver,false),"RECHARGING · 12.5 s · 50%");
  assert.equal(lyPowerState(driver,true),"—");
  driver.abilityT=.01;
  assert.equal(lyPowerState(driver,false),"ACTIVE · 0.1 s");
  assert.equal(lyPowerState(driver,true),"ACTIVE");
}
{
  const {st,dom,refresh,m,a,y}=fixture();
  st.touchBtns={};
  dom.ltCode={};
  m.phase=LY_PHASE.clear;
  for(const w of [a,y]) Object.assign(w,{x:0,y:LY_INTERIOR_Y+LY_LIFT_HEIGHT,z:-4.5,inTower:true,towerIndex:0});
  assert.equal(handleTowerInteraction(st,y),"Only Aelita can enter Code Lyoko.");
  assert.equal(dom.ltCode.hidden,true);
  st.actionHint=handleTowerInteraction(st,a);
  assert.equal(dom.ltCode.hidden,false);
  st.towerHold=LY_CODE_TIME/2;
  refresh();
  assert.equal(dom.banner.textContent,"[F] Hold to enter Code Lyoko");
  assert.equal(dom.codePct.textContent,"50%");
  st.touchMedia={matches:true};
  refresh();
  assert.equal(dom.banner.hidden,true);
  assert.equal(dom.ltCode.textContent,"Hold to enter Code Lyoko");
  a.towerIndex=1;
  assert.equal(handleTowerInteraction(st,a),"Inactive Tower");
  assert.equal(dom.ltCode.hidden,true);
}
{
  const {st,dom,refresh,y}=fixture(0);
  refresh();
  y.alive=false;
  assert.equal(refresh(),"Yumi has been devirtualized.");
  assert.match(dom.topPill.textContent,/2 remaining/);
  const result=lyResultCopy(st,{winner:"Alice",res:[{name:"Alice",char_id:4}]});
  assert.equal(result.title,"William wins!");
  assert.match(result.detail,/William is the last remaining warrior/);
  assert.equal(lyResultCopy(st,{winner:"Draw",reason:"Simultaneous elimination"}).title,"Draw");
  const outcome=(winner,reason)=>lyResultCopy({mode:1},{winner,reason});
  const team="Lyoko Warriors",enemy="X.A.N.A.";
  assert.equal(outcome(team,"Code Lyoko accepted. Tower deactivated.").detail,"CODE LYOKO ACCEPTED · Tower deactivated.");
  assert.match(outcome(enemy,"Code XANA accepted. Tower activated.").detail,/^CODE XANA ACCEPTED/);
  assert.equal(outcome(enemy,"No loyal warriors remain.").detail,"No loyal warriors remain to stop Possessed Aelita.");
  assert.equal(outcome(enemy,"AI Aelita was devirtualized").detail,"AI Aelita was devirtualized");
  // Results from a host running the previous build must keep their outcome.
  assert.match(outcome(team,"Corrupted Aelita was defeated before Code XANA").detail,/^Possessed Aelita has been defeated/);
  assert.match(outcome(team,"Aelita entered Code Lyoko in the corrupted tower").detail,/^CODE LYOKO ACCEPTED/);
  assert.match(outcome(enemy,"Corrupted Aelita entered Code XANA").detail,/^CODE XANA ACCEPTED/);
}
{
  // Fix #4: immutable tower classification & exact smoke hex colors
  const {st,dom,refresh,a}=fixture(1);
  const t0=makeTowerSite({x:0,y:0,z:0},LY_TOWER_TYPES.TOWER,true);
  const w0=makeTowerSite({x:20,y:0,z:20},LY_TOWER_TYPES.WAY_TOWER,false);
  try{t0.towerType="WAY_TOWER";}catch(_){}
  assert.equal(t0.towerType,"TOWER");
  assert.equal(w0.towerType,"WAY_TOWER");
  const interfaceMarker={roomName:"08_Celestial_Interface",x:0,y:81.982,z:-79};
  assert.equal(getTowerType(interfaceMarker),null);
  assert.equal(towerSmokeHex(interfaceMarker,true),null);
  assert.equal(towerKindLabel(interfaceMarker),"Celestial Interface");
  assert.equal(entranceTower({towers:[interfaceMarker]},interfaceMarker),-1);
  assert.equal(towerSmokeHex(t0,true),0xff2a3c);
  assert.equal(towerSmokeHex(t0,false),0x2b8cff);
  assert.equal(towerSmokeHex(w0,false),0x00d4b4);
  st.towers=[t0,w0];
  st.touchBtns={};
  st.deactivated=true;
  st.freeRoam=true;
  Object.assign(a,{x:t0.x,y:t0.y,z:t0.z+2,inTower:false});
  assert.equal(handleTowerInteraction(st,a),"Enter Tower");
  Object.assign(a,{x:w0.x,y:w0.y,z:w0.z+2,inTower:false});
  assert.equal(handleTowerInteraction(st,a),"Enter Way Tower");

  // Tower animation is a presentation layer; the preview follows elapsed/held input.
  const dark=towerAnimationFrame(1,null,false,0,null);
  assert.deepEqual(dark,{tap:0,contact:0,appear:0,pulse:0,energy:0});
  const ascend=towerAnimationFrame(1,null,true,0,null);
  assert.equal(ascend.energy,1);
  const typing=towerAnimationFrame(2,1,false,.214,.12);
  assert.equal(typing.appear,1);
  assert.ok(typing.contact>0 && typing.tap>.99 && typing.pulse>.99);
  const settled=towerAnimationFrame(3,1,false,.8,.8);
  assert.equal(settled.contact,1);
  assert.equal(settled.pulse,0);
  // Both codes share the same screen appearance; only terminal glyphs differ.
  function paintTerminal(mode) {
    const text=[], stops=[];
    const c={clearRect(){},createLinearGradient(){return {addColorStop:(...x)=>stops.push(x)};},
      fillRect(){},strokeRect(){},save(){},restore(){},fillText(t){text.push([t,this.fillStyle]);}};
    drawTowerTerminalScreen(c,mode);
    return {text,stops};
  }
  const lyokoScreen=paintTerminal("CODE_LYOKO"),xanaScreen=paintTerminal("CODE_XANA");
  assert.deepEqual(lyokoScreen.stops,xanaScreen.stops);
  assert.deepEqual(lyokoScreen.text,[["CODE","#d6fbff"],["LYOKO","#c9fbff"]]);
  assert.deepEqual(xanaScreen.text,[["CODE","#d6fbff"],["XANA","#ff5534"]]);

  // Fix #5: show-accurate terminal sequence (IDLE Eye -> HI_AELITA -> CODE_LYOKO / CODE_XANA)
  st.freeRoam=false;st.deactivated=false;
  st.terminalDisplay={terminal:{position:{x:0,z:0}},progress:{scale:{x:0},position:{x:0},visible:false},time:{value:0},state:"IDLE",greetAt:0,codeAt:0,lastKey:""};
  st.elapsed=1;
  assert.equal(resolveTerminalSequence(st,{towerIndex:0,y:LY_INTERIOR_Y}).mode,"IDLE");
  Object.assign(a,{inTower:true,towerIndex:0,x:0,y:LY_INTERIOR_Y+LY_LIFT_HEIGHT,z:-4.2,corrupt:false,codeTime:0});
  assert.equal(resolveTerminalSequence(st,{towerIndex:0,y:LY_INTERIOR_Y}).mode,"HI_AELITA");
  st.elapsed=2.2;
  a.codeTime=1.1;
  assert.equal(resolveTerminalSequence(st,{towerIndex:0,y:LY_INTERIOR_Y}).mode,"CODE_LYOKO");
  Object.assign(a,{towerIndex:1,corrupt:true,codeTime:0});
  assert.equal(resolveTerminalSequence(st,{towerIndex:1,y:LY_INTERIOR_Y}).mode,"IDLE","approaching while possessed does not enter a code");
  a.codeTime=.6;
  assert.equal(resolveTerminalSequence(st,{towerIndex:1,y:LY_INTERIOR_Y}).mode,"CODE_XANA");
  a.codeTime=0;
  assert.equal(resolveTerminalSequence(st,{towerIndex:1,y:LY_INTERIOR_Y}).mode,"IDLE","interrupting code clears the terminal");
  Object.assign(a,{towerIndex:0,corrupt:false,codeTime:0});
  assert.equal(resolveTerminalSequence(st,{towerIndex:0,y:LY_INTERIOR_Y}).chars,1,"a new tower visit starts a fresh greeting");
}
console.log("Lyoko terminology, HUD transitions and result compatibility passed.");
