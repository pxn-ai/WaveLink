// The host owns Scyphozoa, possession, both AI warriors and the outcome.
// Ordinary players still own their movement and incoming combat damage.
const LY_PHASE={waiting:0,stalking:1,grabbing:2,possessed:3,returning:5};
const LY_ARRIVAL=20, LY_GRAB_TIME=3.5, LY_CODE_TIME=3;

function newLyokoMission() {
  return {phase:LY_PHASE.waiting,seat:255,converted:[],diverted:false,age:0,sx:0,sy:0,sz:0,retaliate:-1,anger:0};
}

function missionControlsWarrior(st,w) {
  const m=st.mission;
  return !!(w && m && (isPossessed(st,w) || (w.seat===m.seat && m.phase===LY_PHASE.grabbing)));
}

function isPossessed(st,w) {
  const m=st.mission;
  return !!(w && m && (m.converted.includes(w.seat) || (m.phase===LY_PHASE.possessed && m.seat===w.seat)));
}

function makeMissionActors(st) {
  if (!st.warriors.some(w=>w.charId===1)) {
    const pad=st.spawnPads[st.warriors.length%st.spawnPads.length];
    const ally=st.allyAelita={...pad,seat:4,charId:1,name:"Aelita (AI)",alive:true,hp:100,
      yaw:pad.yaw,pitch:0,vx:0,vy:0,vz:0,grounded:true,flags:3,vehicleT:0,abilityT:0};
    if(st.webgl) LYOKO.loadModel("aelita").then(model=>{
      if(LYOKO.state!==st){disposeLyokoObject(model.root,st);return;}
      ally.model=model;st.scene.add(model.root);
    });
  }
  if(st.webgl) return loadWorldObject("scyphozoa").then(scene=>{
    if(LYOKO.state!==st){disposeLyokoObject(scene);return;}
    const root=normalizeLoadedModel(scene,5.1,false),bones=[];
    root.traverse(b=>{
      if(b.isBone && /Tentacle|Claw/.test(b.name)) bones.push({b,rest:b.rotation.z});
    });
    root.visible=false; st.exterior.add(root);st.scyArt={root,bones};
  }).catch(error=>console.error("Scyphozoa model",error));
}

function animateScyphozoa(st,dt) {
  if(!st.scyArt) return;
  const m=st.mission,{root,bones}=st.scyArt;
  const wasVisible=root.visible;
  root.visible=m.phase===1 || m.phase===2 || (m.phase>=3 && m.age<3);
  if(!root.visible) return;
  const w=missionActor(st,m.seat),grabbing=m.phase===2;
  const t=st.isHost || !wasVisible?1:1-Math.exp(-dt*5);
  root.position.set(lerp(root.position.x,m.sx,t),lerp(root.position.y,m.sy+.13*Math.sin(st.elapsed*1.8),t),lerp(root.position.z,m.sz,t));
  if(w) root.rotation.y=Math.atan2(w.x-m.sx,w.z-m.sz);
  for(const [i,{b,rest}] of bones.entries()) {
    const side=b.name.includes("L")?1:-1;
    b.rotation.z=rest+.065*Math.sin(st.elapsed*2.4+i*.53)+(grabbing?side*.09:0);
  }
}

function beginStalk(st,w) {
  const m=st.mission;
  m.phase=LY_PHASE.stalking;m.age=0;m.seat=w.seat;
  // Approach from the rear at canopy height. The tower opens without announcing the creature.
  const returning=m.converted.length>0 || m.diverted;
  const gap=returning?12:22;
  m.sx=w.x+Math.sin(w.yaw)*gap;m.sz=w.z+Math.cos(w.yaw)*gap;m.sy=w.y+(returning?4:7);
}

function missionTarget(st) {
  const m=st.mission, aelita=st.warriors.find(w=>w.charId===1);
  const outside=w=>w?.alive && !w.inTower && !isPossessed(st,w);
  if(m.diverted) {
    const other=st.warriors.find(w=>w.charId!==1 && outside(w));
    if(other) return other;
  }
  if(aelita || m.converted.length || m.seat===4) {
    const target=aelita||st.allyAelita;
    return outside(target)?target:null;
  }
  return st.warriors.find(outside) || (outside(st.allyAelita)?st.allyAelita:null);
}

function moveScyphozoa(st,w,dt) {
  const m=st.mission, dx=w.x-m.sx,dz=w.z-m.sz,dy=w.y+.65-m.sy;
  const d=Math.hypot(dx,dy,dz),step=Math.min(1,dt*(m.converted.length?8.4:5.3)/Math.max(.01,d));
  const actor={scyphozoa:true,alive:true,x:m.sx,y:m.sy,z:m.sz,yaw:0};
  const start=actorPosition(actor);
  actor.x+=dx*step;actor.z+=dz*step;actor.y+=dy*step;
  resolveActorMotion(st,actor,start);
  // Skirt a blocked approach by rising over the obstacle.
  if(d>2 && Math.hypot(actor.x-start.x,actor.y-start.y,actor.z-start.z)<dt*.8) {
    const below=actorPosition(actor);actor.y+=dt*2;resolveActorMotion(st,actor,below);
  }
  m.sx=actor.x;m.sy=actor.y;m.sz=actor.z;
  if(d<1.15 && !monsterLineBlocked(st,{x:m.sx,y:m.sy+1,z:m.sz},{x:w.x,y:w.y+1,z:w.z})) {
    m.phase=LY_PHASE.grabbing;m.age=0;
    w.vehicleT=w.shieldT=w.abilityT=0;w.vx=w.vy=w.vz=0;w.levitation=null;
    w.flags &= ~(FLAG_VEHICLE|FLAG_ABILITY|FLAG_SHIELD);
  }
}

// Carthage has enclosed rooms and cardinal doors. Follow its connected corridors
// before approaching the tower. On the open sectors Aelita uses her wings.
const LY_CART_ROUTES=[
  [-51,-67],[-51,-9],[-51,0],[-18,0],[0,0],[0,-19],[0,-62],[0,-67],
  [0,18],[0,51],[0,80],[0,94],[18,0],[48,0],[48,8],[57,8],[57,-9],[66,-9],[66,8],[76,8],[80,0],[110,0],
];
const LY_CART_LINKS=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,0],[4,8],[8,9],[9,10],[10,11],[4,12],[12,13],[13,14],[14,15],[15,16],[16,17],[17,18],[18,19],[19,20],[20,21]];

function carthageWaypoints(w,goal) {
  const closest=(x,z)=>LY_CART_ROUTES.reduce((best,p,i,all)=>
    Math.hypot(p[0]-x,p[1]-z)<Math.hypot(all[best][0]-x,all[best][1]-z)?i:best,0);
  const start=closest(w.x,w.z),last=closest(goal.x,goal.z),queue=[start],prev=new Map([[start,null]]);
  for(let i=0;i<queue.length && !prev.has(last);i++) for(const [a,b] of LY_CART_LINKS) {
    const next=a===queue[i]?b:b===queue[i]?a:null;
    if(next!==null && !prev.has(next)){prev.set(next,queue[i]);queue.push(next);}
  }
  const pts=[];
  for(let i=last;i!=null;i=prev.get(i)) pts.unshift(LY_CART_ROUTES[i]);
  // Approach the origin tower from its southern doorway.
  if(last===4) {
    pts.pop();
    if(pts.some(([x,z])=>x===-51 && z===0)) {
      const vault=pts.findIndex(([x,z])=>x===-51 && z===0);
      pts.splice(vault,1,[-43,-6],[-41,0]);
    }
    const west=w.x<0;
    pts.push([west?-16:16,6],[west?-10:10,13],[0,9]);
  } else if(last===2) {
    pts.pop();pts.push([-43,-6],[-43,7],[-51,8]);
  }
  return pts;
}

function stepAIWalk(st,w,target,dt,speed,fly=false) {
  const start=actorPosition(w),dx=target.x-w.x,dz=target.z-w.z,dy=target.y-w.y;
  if(isContained(st,w)) speed*=.42;
  const dist=Math.hypot(dx,dz,fly?dy:0),k=Math.min(1,speed*dt/Math.max(.001,dist));
  w.x+=dx*k;w.z+=dz*k;
  if(fly) w.y+=dy*k;
  else if(!w.inTower) {
    const floor=groundHeightAt(st,w.x,start.y+.45,w.z,.4,true);
    if(floor==null){w.x=start.x;w.z=start.z;} else w.y=floor;
  }
  resolveActorMotion(st,w,start);
  w.vx=(w.x-start.x)/dt;w.vy=(w.y-start.y)/dt;w.vz=(w.z-start.z)/dt;
  if(Math.hypot(w.vx,w.vz)>.05){w.facing=Math.atan2(w.vx,w.vz);w.yaw=w.facing-Math.PI;}
  w.grounded=!fly;w.abilityT=fly && w.charId===1?1:0;
}

function stepCodeRunner(st,w,index,dt) {
  const site=st.towers[index],door={x:site.x,y:site.y,z:site.z+5.85};
  if(!w.inTower) {
    if(Math.hypot(w.x-door.x,w.z-door.z)<1.5 && Math.abs(w.y-site.y)<2.6) {
      Object.assign(w,{inTower:true,towerIndex:index,x:0,y:LY_INTERIOR_Y,z:4.5,abilityT:0,vx:0,vy:0,vz:0});
      w.codeTime=0;return;
    }
    if(st.sector===4) {
      w.gateRoute??=carthageWaypoints(w,door);
      if(w.gateRoute.length && Math.hypot(w.x-w.gateRoute[0][0],w.z-w.gateRoute[0][1])<1.45) w.gateRoute.shift();
      const p=w.gateRoute[0],target=p?{x:p[0],z:p[1],y:w.y}:door;
      stepAIWalk(st,w,target,dt,4.6);
    } else {
      // Ascend before crossing a gap, then descend outside the tower roots.
      const landing={...door,z:site.z+8.4};
      w.cruiseY??=Math.max(w.y,site.y)+28;
      const d=Math.hypot(w.x-landing.x,w.z-landing.z);
      if(!w.flightLeg) w.flightLeg=d<4?"down":"up";
      if(w.flightLeg==="up" && w.y>=w.cruiseY-.4) w.flightLeg="across";
      if(w.flightLeg==="across" && d<.5) w.flightLeg="down";
      const target=w.flightLeg==="up"?{x:w.x,y:w.cruiseY,z:w.z}
        :w.flightLeg==="across"?{...landing,y:w.cruiseY}:door;
      stepAIWalk(st,w,target,dt,6.2,true);
    }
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
        else triggerCodeLyoko(st,w.seat);
      }
    }
  }
}

function loyalTargets(st,actor=null) {
  return [...st.warriors,...(st.allyAelita?[st.allyAelita]:[])].filter(w=>w.alive && combatSpace(w)===combatSpace(actor) && !isPossessed(st,w));
}

function stepPossessed(st,w,dt) {
  const m=st.mission,targets=loyalTargets(st,w);
  w.xanaCd=Math.max(0,(w.xanaCd||0)-dt);if(w.charId===1) m.anger=Math.max(0,m.anger-dt);
  const distance=q=>Math.hypot(w.x-q.x,w.y-q.y,w.z-q.z);
  const nearest=targets.reduce((best,q)=>!best||distance(q)<distance(best)?q:best,null);
  const target=w.charId===1 ? targets.find(q=>m.anger>0 && q.seat===m.retaliate) ||
    (nearest && distance(nearest)<2?nearest:null) : nearest;
  if(target) {
    const dx=target.x-w.x,dz=target.z-w.z,range=Math.hypot(dx,dz);
    const melee=w.charId===3;
    if(w.charId!==1 && range>(melee?1.35:8)) stepAIWalk(st,w,target,dt,5);
    if(range<(melee?2.5:24) && w.xanaCd===0) {
      w.yaw=Math.atan2(-dx,-dz);w.pitch=Math.atan2(target.y-w.y,Math.max(.1,range));
      w.facing=w.yaw+Math.PI;w.attackT=.3;
      firePossessedShot(st,w,w.yaw,w.pitch);
      queueEv(st,{k:"xana_fire",by:w.seat,tgt:target.seat,a:w.yaw,b:w.pitch,c:0,v1:0,v2:0});
      w.xanaCd=Math.max(.7,LY_CHARS[w.charId].rof);
    }
  }
  w.attackT=Math.max(0,(w.attackT||0)-dt);
  if(w.charId===1 && !(target && m.anger>0 && distance(target)<18)) stepCodeRunner(st,w,1,dt);
}

function firePossessedShot(st,w,yaw,pitch) {
  performPrimary(st,w,yaw,pitch).possessed=true;
}

function damageCaptive(st,w,damage,by) {
  const m=st.mission;
  if(!st.isHost || !isPossessed(st,w)) return;
  w.hp=Math.max(0,w.hp-damage);
  if(w.charId===1) {
    m.anger=2.4;m.retaliate=by;w.codeTime=0;
  }
  if(w.hp>0) return;
  if(w.charId===1) {finishMatch(st,"Lyoko Warriors","Corrupted Aelita was defeated before Code XANA");return;}
  m.converted=m.converted.filter(seat=>seat!==w.seat);
  if(m.seat===w.seat) {m.phase=LY_PHASE.returning;m.seat=255;m.age=0;}
  m.diverted=false;w.hp=100;w.attackT=0;
}

function stepMission(st,dt) {
  const m=st.mission;
  if(!m || !st.isHost || st.matchOver || st.deactivated) return;
  m.age+=dt;
  const w=missionActor(st,m.seat);
  for(const seat of m.converted) {
    const warrior=st.warriors[seat];
    if(warrior?.alive) stepPossessed(st,warrior,dt);
  }
  if(m.phase===LY_PHASE.waiting) {
    const target=missionTarget(st);
    if(m.age>=LY_ARRIVAL && target) beginStalk(st,target);
  } else if(m.phase===LY_PHASE.stalking) {
    const target=missionTarget(st);
    if(target){m.seat=target.seat;moveScyphozoa(st,target,dt);}
  } else if(m.phase===LY_PHASE.grabbing) {
    if(!w?.alive || w.inTower){m.phase=LY_PHASE.stalking;m.age=0;}
    else if(m.age>=LY_GRAB_TIME) {
      m.phase=w.charId===1?LY_PHASE.possessed:LY_PHASE.returning;m.age=0;
      if(w.charId!==1) {m.converted.push(w.seat);m.diverted=false;}
      Object.assign(w,{hp:w.charId===1?Math.min(300,w.hp+200):w.hp,vehicleT:0,frozenT:0,venomT:0,shieldT:0,abilityT:0,levitation:null,gateRoute:null,flightLeg:null,cruiseY:null});
    }
  } else if(m.phase===LY_PHASE.returning) {
    if(m.age<3){m.sy+=dt*3;m.sz+=dt*2;}
    const next=m.diverted?missionTarget(st):(st.warriors.find(q=>q.charId===1)||st.allyAelita);
    if(m.age>=6 && next?.alive && !next.inTower) beginStalk(st,next);
  } else if(m.phase===LY_PHASE.possessed && w) {
    if(m.age<3){m.sy+=dt*3;m.sz+=dt*2;}
    stepPossessed(st,w,dt);
  }
  if(st.allyAelita?.alive && !missionControlsWarrior(st,st.allyAelita) && m.phase>0 && !st.matchOver) stepCodeRunner(st,st.allyAelita,0,dt);
}

function missionSnapshot(st) {
  const m=st.mission,w=missionActor(st,m.seat),ally=st.allyAelita;
  const flags=a=>a ? ((a.inTower?1:0)|(a.towerIndex?2:0)|(a.alive?4:0)|(a.abilityT>0?8:0)) : 0;
  return {phase:m.phase,seat:m.seat,age:Math.round(m.age*10),sx:m.sx,sy:m.sy,sz:m.sz,
    x:w?.x||0,y:w?.y||0,z:w?.z||0,hp:w?.hp||0,flags:flags(w),
    diverted:m.diverted?1:0,converted:m.converted.map(seat=>{
      const {x,y,z,hp}=st.warriors[seat];return {seat,x,y,z,hp};
    }),
    ax:ally?.x||0,ay:ally?.y||0,az:ally?.z||0,ahp:ally?.hp||0,aflags:flags(ally)};
}

function applyMissionSnapshot(st,s) {
  const m=st.mission;if(!m || !s) return;
  const previous=m.converted;
  Object.assign(m,{phase:s.phase,seat:s.seat,converted:s.converted.map(w=>w.seat).filter(seat=>st.warriors[seat]),diverted:!!s.diverted,age:s.age/10,sx:s.sx,sy:s.sy,sz:s.sz});
  const w=missionActor(st,m.seat);
  function place(actor,x,y,z,hp,flags) {
    if(!actor) return;
    const inside=!!(flags&1),tower=(flags&2)?1:0;
    if(st.isHost || !actor.missionPosition || !!actor.inTower!==inside || actor.towerIndex!==tower ||
       Math.hypot(x-actor.x,y-actor.y,z-actor.z)>12) Object.assign(actor,{x,y,z,vx:0,vy:0,vz:0});
    actor.missionPosition={x,y,z};
    Object.assign(actor,{hp,inTower:inside,towerIndex:tower,
      alive:!!(flags&4),abilityT:(flags&8)?1:0,grounded:!(flags&8),vehicleT:0});
  }
  if(missionControlsWarrior(st,w))
    place(w,s.x,s.y,s.z,s.hp,s.flags);
  for(const actor of st.warriors) {
    if(!missionControlsWarrior(st,actor)) actor.missionPosition=null;
    if(previous.includes(actor.seat) && !m.converted.includes(actor.seat)) actor.hp=100;
  }
  for(const q of s.converted) place(st.warriors[q.seat],q.x,q.y,q.z,q.hp,4);
  if(st.allyAelita) place(st.allyAelita,s.ax,s.ay,s.az,s.ahp,s.aflags);
}

function stepMissionReplicas(st,dt) {
  if(st.isHost || !st.mission || dt<=0) return;
  const t=1-Math.exp(-dt*5);
  for(const actor of [...st.warriors,st.allyAelita]) {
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
  const captive=missionActor(st,st.mission?.seat);
  return w.inTower && isPossessed(st,captive) && combatSpace(w)===combatSpace(captive);
}

function missionActor(st,seat) {return seat===4?st.allyAelita:st.warriors[seat];}

function isContained(st,w) {
  if(!w?.alive || w.inTower || st.mission?.phase!==LY_PHASE.stalking || w.seat!==st.mission.seat) return false;
  return st.monsters.filter(m=>m.alive && Math.abs(monsterFeetY(m)-w.y)<3 && Math.hypot(m.x-w.x,m.z-w.z)<6.5).length>=2;
}

function missionShotContact(st,p,start) {
  const m=st.mission;if(!m) return false;
  const ally=st.allyAelita;
  if(p.possessed) {
    if(!ally?.alive || combatSpace(ally)!==(p.space||0) || missionControlsWarrior(st,ally)) return false;
    if(projectileDistance(p,start,{x:ally.x,y:ally.y+.9,z:ally.z})>p.rad+.55) return false;
    if(st.isHost) damageAIAlly(st,p.dmg);
    return true;
  }
  if(!p.space && m.phase===LY_PHASE.grabbing &&
     projectileDistance(p,start,{x:m.sx,y:m.sy+2.8,z:m.sz})<1.25+p.rad) {
    if(st.isHost) {
      const held=missionActor(st,m.seat);
      const alternate=held?.charId===1 && st.warriors.find(w=>w!==held && w.charId!==1 && w.alive && !w.inTower && !isPossessed(st,w));
      const next=alternate||held;
      if(alternate) m.diverted=true;
      if(next) {
        m.phase=LY_PHASE.returning;m.seat=next.seat;m.age=0;
      }
    }
    return true;
  }
  for(const seat of [...m.converted,m.seat]) {
    const w=missionActor(st,seat);
    if(!isPossessed(st,w) || combatSpace(w)!==(p.space||0) || p.ownerSeat===seat) continue;
    if(projectileDistance(p,start,{x:w.x,y:w.y+.9,z:w.z})<=p.rad+.55) {
      if(st.isHost) damageCaptive(st,w,p.dmg,p.ownerSeat);
      return true;
    }
  }
  return false;
}

function damageAIAlly(st,amount) {
  const ally=st.allyAelita;
  if(!st.isHost || !ally?.alive || ally.inTower || missionControlsWarrior(st,ally)) return;
  ally.hp=Math.max(0,ally.hp-amount);
  if(!ally.hp) {ally.alive=false;finishMatch(st,"X.A.N.A.","AI Aelita was devirtualized");}
}
