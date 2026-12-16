// Aelita can ride behind one driver. Only the host changes offer/attachment state;
// other stations consume the latest mission snapshot and derive the socket from the
// independently replicated driver. No per-frame passenger packet is necessary.
const LY_RIDE = {offer:1, accept:2, decline:3, dismount:4, range:5, ttl:7, boardTime:.55};
const LY_PASSENGER_SOCKETS = {
  0:{x:0,y:.205,z:-.57,stanceYaw:.49,roll:0}, // Overboard: narrow staggered stance, weight over the rear deck
  1:{x:0,y:.26,z:-.83,stanceYaw:0,roll:0},   // Overbike: pillion above swept tail, legs either side
  2:{x:0,y:.26,z:-.61,stanceYaw:0,roll:0},   // Overwing: both boots on the rear platter
  4:{x:0,y:.593,z:.42,stanceYaw:0,roll:0},    // Black Manta: low on the central hull, not the moving wings
};

function ridePassenger(st) { return entityByChar(st,1); }
function rideDriver(st) { return entityByChar(st,st.ride?.driver); }
function rideDistance(a,b) { return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z); }
function rideSameSide(a,b) { return !!a?.corrupt===!!b?.corrupt; }
function rideEligible(a) { return !!(a?.alive && !a.gone && !a.inTower && !a.virtT); }
function rideControlled(st,a) {
  return a?.charId===1 && (st.ride?.stage==="mounted" || st.ride?.stage==="boarding") && a.passengerOf!=null;
}
function rideInCapture(st,a) {
  return st.mission?.target===a?.charId && [LY_PHASE.grabbing,LY_PHASE.reaching].includes(st.mission.phase);
}
function ridePair(st,driver,a=ridePassenger(st)) {
  return rideEligible(driver) && rideEligible(a) && driver!==a && !rideInCapture(st,a) &&
    !rideInCapture(st,driver) && rideSameSide(driver,a) && driver.vehicleT>0 &&
    (driver.vehicleHp??VEHICLE_MAX_HP)>0 && LY_PASSENGER_SOCKETS[OWN_VEHICLE[driver.charId]]!=null;
}
function rideSocket(driver) {
  const h=bodyHeading(driver), socket=LY_PASSENGER_SOCKETS[OWN_VEHICLE[driver.charId]];
  if(!socket) return null;
  const c=Math.cos(h), s=Math.sin(h);
  return {x:driver.x+socket.x*c+socket.z*s,y:driver.y+socket.y,z:driver.z+socket.z*c-socket.x*s,
    facing:h, yaw:h-Math.PI, roll:socket.roll};
}
function rideClearBetween(st,a,b) {
  return !monsterLineBlocked(st,{x:a.x,y:a.y+.7,z:a.z},{x:b.x,y:b.y+.7,z:b.z});
}
function loyalRidePriority(a,driver) {return !!(a?.ai && !a.corrupt && !driver?.ai && !driver?.corrupt);}

function rideLanding(st,a,driver) {
  // Use a reachable patch beside the rider, never drop Aelita from the air
  // just to switch transport. All positions are in the same exterior space.
  const h=bodyHeading(driver), cs=Math.cos(h),sn=Math.sin(h);
  const probes=[[a.x,a.z],...[1.7,-1.7,2.4,-2.4].map(side=>[
    driver.x+cs*side-sn*1.2,driver.z-sn*side-cs*1.2,
  ])];
  let best=null,bestCost=Infinity;
  for(const [x,z] of probes) {
    const y=groundHeightAt(st,x,a.y+.1,z,0,true),p={x,y,z};
    if(y==null || y>a.y+.08 || y<=(st.killY??-Infinity)+.55 ||
       rideDistance(p,driver)>LY_RIDE.range-.35 || Math.abs(driver.y-y)>1.55 ||
       !navStandClear(st,x,y,z,.46,1.82,{withTowers:true}) || !rideClearBetween(st,p,driver)) continue;
    const trip=rideDistance(a,p);
    if(trip/LY_AI.flightSpeed+.15>=a.abilityT || trip>=bestCost) continue;
    if([.25,1.3].some(lift=>monsterLineBlocked(st,aiEye(a,lift),aiEye(p,lift),true))) continue;
    best=p;bestCost=trip;
  }
  return best;
}

function rideCanOffer(st,driver,a=ridePassenger(st)) {
  return st.mode===1 && !st.ride && ridePair(st,driver,a) &&
    rideDistance(a,driver)<=LY_RIDE.range && rideClearBetween(st,a,driver) &&
    (!(a.abilityT>0) || (loyalRidePriority(a,driver) && rideLanding(st,a,driver)!=null)) &&
    (st.elapsed??0)>=(st.rideOfferAfter??0);
}

// Called by the host's loyal-Aelita update before tactical work or wing activation.
function rideFirstForLoyalAI(st,a,dt) {
  const offer=st.ride,driver=rideDriver(st);
  if(!st.isHost || offer?.stage!=="offer" || !loyalRidePriority(a,driver) ||
     !ridePair(st,driver,a) || (st.elapsed??0)>offer.until ||
     rideDistance(a,driver)>LY_RIDE.range+.6 || !rideClearBetween(st,a,driver)) return false;
  if(a.abilityT>0) {
    const landing=rideLanding(st,a,driver);
    if(!landing) return false;
    a.aiFlight={legs:[landing],end:landing,ride:true};
    if(a.brain) a.brain.action="boarding-ride";
    stepAIFlight(st,a,dt);
    // On safe landing the same standard accept path validates the offer again.
    if(a.abilityT>0) return true;
  }
  if(!a.grounded) {
    stepAIWalk(st,a,a,dt,0);
    return true;
  }
  if(a.brain) a.brain.action="boarding-ride";
  return rideRequest(st,a,LY_RIDE.accept,driver.charId,offer.epoch);
}
function rideSpeedCap(st,w) {
  const r=st.ride;
  return r?.driver===w.charId && ["offer","boarding"].includes(r.stage) ? 1.05 : Infinity;
}
function rideDismount(st,reason,keepCapture=false) {
  const r=st.ride,a=ridePassenger(st), driver=rideDriver(st);
  st.ride=null;
  if(!r) return;
  if(driver) driver.rideCarrying=null;
  st.rideOfferAfter=(st.elapsed??0)+3;
  if(!a || a.passengerOf==null) return;
  a.passengerOf=null;
  if(!a.alive || a.inTower || keepCapture) return;
  const last={x:a.x,y:a.y,z:a.z}, heading=bodyHeading(driver||a);
  for(const side of [-1,1,-1.5,1.5]) {
    const x=last.x+Math.cos(heading)*side*1.4, z=last.z-Math.sin(heading)*side*1.4;
    const y=groundHeightAt(st,x,last.y+.5,z,.15,true);
    if(y==null || y<=(st.killY??-1e9)+.5 || Math.abs(y-last.y)>1.25 ||
       (typeof navStandClear==="function" && !navStandClear(st,x,y,z,.46,1.82,{withTowers:true})) ||
       !rideClearBetween(st,last,{x,y,z})) continue;
    Object.assign(a,{x,y,z,vx:0,vy:0,vz:0,grounded:true});
    return;
  }
  // No walkable floor within a safe step: fall from the vehicle, never teleport.
  Object.assign(a,{grounded:false,vy:Math.min(0,driver?.vy||0),rideFalling:true});
}
function rideRequest(st,actor,action,driverChar,epoch=null) {
  if(!st.isHost || st.mode!==1 || !actor?.alive || st.matchOver) return false;
  const a=ridePassenger(st), r=st.ride;
  if(action===LY_RIDE.offer && actor.charId===driverChar && rideCanOffer(st,actor,a)) {
    st.rideEpoch=((st.rideEpoch||0)+1)&15;
    st.ride={driver:driverChar,stage:"offer",until:(st.elapsed??0)+LY_RIDE.ttl,epoch:st.rideEpoch};
    return true;
  }
  if(!r || r.driver!==driverChar || (epoch!=null && r.epoch!==epoch)) return false;
  const driver=rideDriver(st);
  if(action===LY_RIDE.dismount && (actor===driver || actor===a) && r.stage!=="offer") {
    rideDismount(st,"voluntary");return true;
  }
  if(actor!==a || r.stage!=="offer" || (st.elapsed??0)>r.until) return false;
  if(action===LY_RIDE.decline) {rideDismount(st,"declined");return true;}
  if(action!==LY_RIDE.accept || !ridePair(st,driver,a) || a.abilityT>0 ||
     rideDistance(a,driver)>LY_RIDE.range || !rideClearBetween(st,a,driver)) return false;
  Object.assign(r,{stage:"boarding",age:0,from:{x:a.x,y:a.y,z:a.z},inRange:false});
  a.passengerOf=driverChar;
  return true;
}
function rideOptions(st,actor) {
  if(!rideEligible(actor) || st.mode!==1 || st.spec || st.viewSpectate) return null;
  const r=st.ride;
  if(r?.stage==="offer" && actor.charId===1 && !actor.corrupt)
    return {label:"Accept Ride",action:LY_RIDE.accept,driver:r.driver};
  if(r && r.stage!=="offer" && (actor.charId===1 || actor.charId===r.driver))
    return {label:actor.charId===1?"Dismount":"Let Aelita Off",action:LY_RIDE.dismount,driver:r.driver};
  if(rideCanOffer(st,actor)) return {label:"Offer Ride",action:LY_RIDE.offer,driver:actor.charId};
  return null;
}
function rideInput(st,decline=false) {
  const actor=st.warriors[st.meSeat], opt=rideOptions(st,actor);
  if(!opt || actor.corrupt || (decline && opt.action!==LY_RIDE.accept)) return false;
  const action=decline?LY_RIDE.decline:opt.action;
  if(st.isHost) return rideRequest(st,actor,action,opt.driver);
  if((st.elapsed??0)<(st.rideInputAfter??0)) return false;
  st.rideInputAfter=(st.elapsed??0)+.7;
  queueEv(st,{k:"ride",by:st.meSeat,tgt:opt.driver,v1:action,v2:actor.charId,a:st.ride?.epoch??0,b:0,c:0});
  return true;
}
function rideShouldAccept(st,driver,a) {
  if(loyalRidePriority(a,driver)) return true;
  if(a.corrupt && canWalkToCleanTower(st,a)) return false;
  const tower=st.towers?.[a.corrupt?1:0];
  const approach=tower?rideDistance(a,tower):Infinity;
  const heading=bodyHeading(driver), moving=Math.hypot(driver.vx||0,driver.vz||0);
  const wrongWay=tower && moving>1 && (Math.sin(heading)*(tower.x-driver.x)+Math.cos(heading)*(tower.z-driver.z))< -5;
  const danger=(st.monsters||[]).some(m=>!a.corrupt && m.alive && rideDistance(a,m)<7);
  return (driver.vehicleHp??VEHICLE_MAX_HP)>=25 && approach>9 &&
    (!wrongWay || !a.corrupt) && (a.hp<65 || danger || approach>22 || a.cooldown>0 || !a.corrupt);
}
function rideAtDestination(st,driver,a) {
  const site=st.towers?.[a.corrupt?1:0];
  if(!site) return false;
  const door={x:site.x,y:site.y,z:site.z+5.85};
  return rideDistance(driver,door)<6 && Math.hypot(driver.vx||0,driver.vz||0)<3;
}
function stepRide(st,dt) {
  if(st.mode!==1 || st.matchOver) return;
  const a=ridePassenger(st);
  if(!a) return;
  if(st.isHost && !st.ride && a.corrupt && a.passengerOf==null) {
    // Nearby corrupted riders can offer an escort without a local input device.
    const d=missionEntities(st).find(w=>w.corrupt && rideCanOffer(st,w,a) && rideShouldAccept(st,w,a));
    if(d) rideRequest(st,d,LY_RIDE.offer,d.charId);
  }
  const r=st.ride, driver=rideDriver(st);
  if(!r) return;
  if(!driver) {if(st.isHost) rideDismount(st,"driver gone");return;}
  if(st.isHost && (!ridePair(st,driver,a) || (r.stage==="offer" &&
      ((st.elapsed??0)>r.until || rideDistance(a,driver)>LY_RIDE.range+1.5 || !rideClearBetween(st,a,driver))))) {
    rideDismount(st,"invalid",rideInCapture(st,a));return;
  }
  if(r.stage==="offer") {
    if(st.isHost && (a.ai || a.corrupt) && (!loyalRidePriority(a,driver) || a.grounded) && rideShouldAccept(st,driver,a))
      rideRequest(st,a,LY_RIDE.accept,driver.charId);
    return;
  }
  if(!st.isHost && r.stage!=="offer" && driver.corrupt) {
    // The legacy corrupted-roster record has positions but no vehicle flag.
    driver.vehicleT=1;driver.vehicleKind=OWN_VEHICLE[driver.charId];
  }
  const socket=rideSocket(driver);
  if(!socket) return;
  if(st.isHost && r.stage==="mounted" && (rideAtDestination(st,driver,a) || driver.vehicleHp<=0)) {
    rideDismount(st,"destination");return;
  }
  if(st.isHost && r.stage==="boarding") {
    if(rideDistance(a,driver)>LY_RIDE.range+2 || !rideClearBetween(st,a,socket) ||
       (st.elapsed??0)>r.until+2) {rideDismount(st,"boarding cancelled");return;}
    // Approach at walking speed before the short animation into the moving socket.
    if(!r.inRange && rideDistance(a,socket)>1.45) {
      const d=rideDistance(a,socket), k=Math.min(1,dt*4/Math.max(.01,d));
      const x=lerp(a.x,socket.x,k),z=lerp(a.z,socket.z,k);
      const y=groundHeightAt(st,x,a.y+.6,z,.25,true);
      if(y==null || Math.abs(a.y-y)>1.3 || !rideClearBetween(st,a,{x,y,z})) { rideDismount(st,"unreachable"); return; }
      Object.assign(a,{vx:(x-a.x)/dt,vz:(z-a.z)/dt,x,y,z,grounded:true});
      return;
    }
    if(!r.inRange) {r.inRange=true;r.from={x:a.x,y:a.y,z:a.z};}
    r.age+=dt;
    const p=clamp(r.age/LY_RIDE.boardTime,0,1),k=p*p*(3-2*p);
    Object.assign(a,{x:lerp(r.from.x,socket.x,k),y:lerp(r.from.y,socket.y,k)+.16*Math.sin(p*Math.PI),
      z:lerp(r.from.z,socket.z,k),facing:socket.facing,grounded:false});
    if(p<1) return;
    r.stage="mounted";
  }
  if(r.stage!=="mounted" && st.isHost) return;
  if(r.stage==="mounted") driver.rideCarrying=LY_PASSENGER_SOCKETS[OWN_VEHICLE[driver.charId]];
  const k=st.isHost || r.stage==="mounted" ? 1 : 1-Math.exp(-4*dt);
  a.passengerOf=driver.charId;
  Object.assign(a,{x:lerp(a.x,socket.x,k),y:lerp(a.y,socket.y,k),z:lerp(a.z,socket.z,k),
    facing:socket.facing,yaw:socket.yaw,vx:driver.vx||0,vy:driver.vy||0,vz:driver.vz||0,
    grounded:false,rideRoll:socket.roll,abilityT:0,rideFalling:false});
}
// A corrupted AI still uses its own physical pickup. Use the existing ground
// route and occupancy tests rather than teleporting a vehicle to the warrior.
function aiRideVehicle(st,w,b,dt) {
  if(!st.isHost || !w.corrupt || w.charId===1 || w.inTower || w.frozenT>0) return false;
  const a=ridePassenger(st), type=OWN_VEHICLE[w.charId], r=st.ride;
  if(r?.driver===w.charId && r.stage!=="mounted") {
    stepAIWalk(st,w,w,dt,0);
    return true;
  }
  if(r?.driver===w.charId && r.stage==="mounted" && ridePair(st,w,a)) {
    const site=st.towers?.[1];
    if(site) {
      const goal={x:site.x,y:site.y,z:site.z+7.5};
      stepAIRoute(st,w,goal,dt,rideDistance(w,goal)<7?2:7.7,"passenger escort");
      return true;
    }
  }
  if(w.vehicleT || !rideEligible(a) || !a.corrupt || type==null || (r && r.driver!==w.charId) ||
     b.action==="guard-capture" || b.action==="evade" || rideDistance(a,w)>14) return false;
  if(canWalkToCleanTower(st,a)) return false;
  const p=(st.pickups||[]).find(p=>p.kind===type);
  if(!p || !parkedVehicleVisible(st,p) || (p.space||0)!==vehiclePickupSpace(w) ||
     (p.ownerSeat!=null && p.ownerSeat!==w.seat)) return false;
  if(p.waitForOwnerExit) {
    if(!vehiclePickupNear(p,w)) p.waitForOwnerExit=false;
    return false;
  }
  if(rideDistance(w,p)>=9 || !rideClearBetween(st,w,p)) return false;
  if(rideDistance(w,p)<1.65) {
    w.vehicleT=1;w.vehicleKind=type;w.vehicleHp=p.hp||VEHICLE_MAX_HP;
    p.parked=false;p.hp=0;p.cd=14;
    return false;
  }
  stepAIRoute(st,w,p,dt,4.8,"own escort vehicle");
  return true;
}

function passengerClip(kind) {
  const bike=kind===1, board=kind===0, manta=kind===4, tracks=[];
  const pose=(bone,x,y=0,z=0)=>{
    const v=new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)).toArray();
    tracks.push(new THREE.QuaternionKeyframeTrack(bone+".quaternion",[0,1],[...v,...v]));
  };
  // Lean from the spine so the feet and seated hips stay on their supports.
  pose("chest",bike?.51:board?.18:manta?.31:.36,board?-.42:0);
  pose("head",bike?-.42:board?-.14:manta?-.28:-.31,board?-.13:0);
  for(const [side,sign] of [["L",1],["R",-1]]) {
    pose("thigh"+side,bike?-1.03:manta?-.52:board?-.30:-.32,0,sign*(bike?.56:board?.145:.21));
    pose("shin"+side,bike?1.48:manta?.88:board?.58:.62);
    pose("foot"+side,bike?-.39:-.28);
    pose("upperArm"+side,bike?-.78:board?-.25-.12*sign:-.47,0,sign*(board?.58+.09*sign:bike?.12:.17));
    pose("forearm"+side,bike?-.49:board?-.26:-.49);
  }
  return new THREE.AnimationClip("Passenger"+kind,1,tracks);
}
// Fit the passenger's hands after BOTH mixers have run, irrespective of seat
// order. Solve in world space so turning and banking move the grips together.
function braceRidePassenger(st,dt) {
  const a=ridePassenger(st),d=rideDriver(st),rider=a?.model,driver=d?.model;
  if(!a?.alive || !d?.alive || a.passengerOf!==d.charId || !rider?.mixer || !driver?.root) return;
  const kind=OWN_VEHICLE[d.charId],socket=LY_PASSENGER_SOCKETS[kind];
  if(!socket || rider.activeAction!==rider.actions["passenger"+kind]) return;
  const T=THREE,find=(model,name)=>model.root.getObjectByName(name);
  const spine=find(driver,"chest"),head=find(driver,"head"),chest=find(rider,"chest");
  if(!spine || !head || !chest) return;

  // Use the same displayed frame as the vehicle, including the pivot of its roll.
  rider.root.quaternion.copy(driver.root.quaternion);
  rider.root.position.set(socket.x,socket.y,socket.z).applyQuaternion(driver.root.quaternion).add(driver.root.position);
  const speed=clamp(Math.hypot(d.vx||0,d.vz||0)/12,0,1);
  const lean=clamp((d.turnRate||0)*.045,-.105,.105);
  const grip=rider.grip??={lean:0,speed:0};
  grip.lean=lerp(grip.lean,lean,1-Math.exp(-dt*7));
  grip.speed=lerp(grip.speed,speed,1-Math.exp(-dt*6));
  const weight=rider.activeAction.getEffectiveWeight();
  savePoseBone(rider,chest);
  chest.rotateX(weight*(.095*grip.speed+.017*Math.sin(st.elapsed*3)));
  chest.rotateZ(weight*grip.lean);
  driver.root.updateMatrixWorld(true);rider.root.updateMatrixWorld(true);
  const world=bone=>new T.Vector3().setFromMatrixPosition(bone.matrixWorld);
  const back=world(spine).lerp(world(head),kind===0?.16:kind===1?.20:.63);
  const rotateToward=(bone,localAxis,direction)=>{
    const q=bone.getWorldQuaternion(new T.Quaternion());
    const axis=localAxis.clone().normalize().applyQuaternion(q);
    const turn=new T.Quaternion().setFromUnitVectors(axis,direction.normalize());
    const parent=bone.parent.getWorldQuaternion(new T.Quaternion()).invert();
    savePoseBone(rider,bone);
    bone.quaternion.slerp(parent.multiply(turn).multiply(q),weight);
    bone.updateMatrixWorld(true);
  };
  for(const [side,sign] of [["L",1],["R",-1]]) {
    const upper=find(rider,"upperArm"+side),lower=find(rider,"forearm"+side),hand=find(rider,"hand"+side);
    if(!upper || !lower || !hand) continue;
    const shoulder=world(upper);
    const offset=new T.Vector3(sign*(kind===0?.122:.132),0,kind===0?-.069:kind===1?-.058:-.098);
    const target=back.clone().add(offset.applyQuaternion(driver.root.quaternion));
    const reach=target.clone().sub(shoulder);
    // Two rigid links, including the distance from the wrist to the palm.
    const l1=lower.position.length(),l2=hand.position.length()+.055;
    const dist=clamp(reach.length(),Math.abs(l1-l2)+.001,l1+l2-.001);
    reach.normalize();
    const forward=(l1*l1-l2*l2+dist*dist)/(2*dist);
    const bend=new T.Vector3(.54*sign,-1,0).applyQuaternion(driver.root.quaternion);
    bend.addScaledVector(reach,-reach.dot(bend)).normalize();
    const elbow=reach.multiplyScalar(forward).addScaledVector(bend,Math.sqrt(Math.max(0,l1*l1-forward*forward)));
    rotateToward(upper,lower.position,elbow);
    rotateToward(lower,hand.position,target.sub(world(lower)));
  }
}

function rideAirRecovery(st,a,dt) {
  if(!a.rideFalling || a.passengerOf!=null) return false;
  if(a.abilityT>0 || a.inTower || rideInCapture(st,a)) {a.rideFalling=false;return false;}
  const old=a.y;
  a.vy=(a.vy||0)-22*dt;
  a.y+=a.vy*dt;
  const floor=groundHeightAt(st,a.x,old+.1,a.z,.2,true);
  if(floor!=null && floor>=a.y && floor<=old+.1) {
    Object.assign(a,{y:floor,vy:0,grounded:true,rideFalling:false});
  } else if(a.y<=(st.killY??-1e9)) {
    a.rideFalling=false;
    if(a.corrupt) damageCaptive(st,a,a.hp,254); else damageAIAlly(st,a.hp);
  }
  return true;
}
// The upper nibble of the existing mission ally-flags byte was reserved, even
// for human Aelita. Low nibble remains the original AI ally flags.
const LY_RIDE_OWNERS=[0,2,3,4];
const LY_RIDE_STAGES=["offer","boarding","mounted"];
function rideSnapshot(st,base) {
  const r=st.ride;
  if(!r) return base&15;
  return (base&15)|((1+LY_RIDE_OWNERS.indexOf(r.driver)+4*LY_RIDE_STAGES.indexOf(r.stage))<<4);
}
function applyRideSnapshot(st,flags,token=0) {
  const nibble=((flags>>4)&15)-1, driver=LY_RIDE_OWNERS[nibble&3],
    stage=LY_RIDE_STAGES[nibble>>2], a=ridePassenger(st);
  if(!a) return;
  if(!stage) {
    if(st.ride) rideDismount(st,"host",rideInCapture(st,a));
    return;
  }
  if(!st.ride || st.ride.driver!==driver || st.ride.stage!==stage || st.ride.epoch!==token) {
    st.rideEpoch=token;
    st.ride={driver,stage,epoch:token,age:0,from:{x:a.x,y:a.y,z:a.z},until:(st.elapsed??0)+LY_RIDE.ttl};
  }
  a.passengerOf=stage==="offer"?null:driver;
}
