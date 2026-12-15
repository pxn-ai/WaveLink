// Attack IDs travel in the existing event envelope. Only the host selects attacks.
const LY_CAST = {
  bolt: 0, burst: 1, freeze: 2, ring: 3, sting: 4, venom: 5, dive: 6,
  vertical: 7, horizontal: 8, crush: 9, krabLaser: 10, belly: 11, stomp: 12,
  cannons: 13, rush: 14, mouth: 15, mantaLaser: 16, mine: 17,
};
// Windup, recovery, projectile speed, damage, radius, color.
const LY_ATTACKS = [
  [.68,.32,25,10,.15,0xff303a], [.45,.45,28,15,.16,0xff303a],
  [.85,.60,35,10,.27,0x79faff], [.85,.65,14,28,.88,0xff911c],
  [.50,.32,30,20,.14,0xff3430], [.65,.55,12,5,.46,0x9de342],
  [.38,.78,16,17,.78,0xef6344], [1.28,1.05,20,75,.18,0xff5545],
  [1.28,1.05,20,75,.18,0xff5545], [.35,.80,15,52,1.35,0xf49162],
  [.50,.45,27,22,.18,0xff4145], [.46,.48,27,35,.38,0xff3349],
  [.38,.50,0,26,1.25,0xff6740], [.86,.85,31,20,.16,0xff303a],
  [.48,.72,13,25,1.0,0xe7653b], [.48,.45,30,24,.15,0xff3438],
  [.47,.35,30,25,.18,0xf73c44], [.66,.6,1.5,35,1.65,0xf79faf],
];

function encounterRoster(sector, wave) {
  const surface = [
    [0,0,0,0,1], [0,0,0,1,1,2,2,2], [2,2,2,4,4,1],
    [5,5,0,0,0,3], [1,1,4,4,5,5,3,2,2,2],
  ];
  if(sector===3) {surface[0]=[0,0,0,2,2,2];surface[2]=[2,2,2,2,4,4,1];}
  const carthage = [[6,6,6,7,7], [6,6,7,7,7], [6,6,6,6,7,7],
    [6,6,6,7,7,7], [6,6,6,6,7,7,7]];
  return (sector === 4 ? carthage : surface)[clamp(wave,1,5)-1];
}

function nearestWarrior(st, m) {
  let best=null, distance=Infinity;
  const targets=loyalTargets(st);
  const guards=targets.filter(w=>w.charId!==1);
  const interrupted=st.mission?.anger>0 && targets.find(w=>w.seat===st.mission.retaliate);
  if(interrupted) return interrupted;
  // During a capture, monsters harass the rescuers near the captive rather than the captive.
  const ms=st.mission,captive=ms && (ms.phase===LY_PHASE.grabbing || ms.phase===LY_PHASE.reaching) ? missionCaptive(st) : null;
  const rescuers=captive ? guards.filter(w=>w!==captive && Math.hypot(w.x-captive.x,w.z-captive.z)<22) : [];
  for (const w of rescuers.length?rescuers:guards.length?guards:targets) {
    const d=Math.hypot(w.x-m.x,w.z-m.z,w.y+.8-m.y);
    if (d<distance) { best=w; distance=d; }
  }
  return best;
}

function monsterLineBlocked(st,a,b,includeFloors=false) {
  if(st.carthage && sectorWallHit({walls:st.carthageSolid.coords,wallCells:st.carthageSolid.cells},a,b)<.995) return true;
  if(st.terrain) return sectorWallHit(st.terrain,a,b)<.995 || (includeFloors && sectorWallHit(st.terrain,a,b,true)<.995);
  if(includeFloors) for(const floor of st.terrainPolys || []) {
    if(Math.max(a.x,b.x)<floor.minX || Math.min(a.x,b.x)>floor.maxX ||
       Math.max(a.z,b.z)<floor.minZ || Math.min(a.z,b.z)>floor.maxZ) continue;
    const da=a.y-floor.yAt(a.x,a.z),db=b.y-floor.yAt(b.x,b.z);
    if(da*db>0 || Math.abs(da-db)<.0001) continue;
    const t=da/(da-db);
    if(t>.001 && t<.999 && pointInPolyXZ(floor.poly,lerp(a.x,b.x,t),lerp(a.z,b.z,t))) return true;
  }
  // Segment/AABB intersection also catches thin gallery walls between samples.
  return st.colliders.some(box=>{
    let enter=0,exit=1;
    for(const [axis,min,max] of [["x","minX","maxX"],["y","minY","maxY"],["z","minZ","maxZ"]]) {
      const d=b[axis]-a[axis];
      if(Math.abs(d)<1e-7) {
        if(a[axis]<box[min] || a[axis]>box[max]) return false;
      } else {
        const t0=(box[min]-a[axis])/d,t1=(box[max]-a[axis])/d;
        enter=Math.max(enter,Math.min(t0,t1));exit=Math.min(exit,Math.max(t0,t1));
        if(enter>exit) return false;
      }
    }
    return true;
  });
}

function walkableStep(st,x,y,z,nx,nz) {
  const floor=groundHeightAt(st,nx,y+.65,nz,.2,true);
  if (floor===null || Math.abs(floor-y)>1.55) return null;
  const a={x,y:y+.55,z}, b={x:nx,y:floor+.55,z:nz};
  if (monsterLineBlocked(st,a,b)) return null;
  return floor;
}

// A short grid search is used only when the direct route is obstructed. Keeping
// the best reachable node lets a patrol start rounding a ravine before it sees the goal.
function patrolPath(st,m,target) {
  const stride=2.25, feet=monsterFeetY(m), open=[], seen=new Map();
  const push=(i,j,y,g,parent)=>{
    const x=m.x+i*stride,z=m.z+j*stride,key=i+","+j;
    const previous=seen.get(key);
    if (previous && previous.g<=g) return;
    const h=Math.hypot(target.x-x,target.z-z);
    const node={i,j,x,y,z,g,h,f:g+h,parent};
    seen.set(key,node);open.push(node);
  };
  push(0,0,feet,0,null);
  let best=open[0];
  for (let n=0;open.length && n<210;n++) {
    let k=0;
    for(let j=1;j<open.length;j++) if(open[j].f<open[k].f) k=j;
    const q=open.splice(k,1)[0];
    if(q.h<best.h) best=q;
    if(q.h<stride) break;
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nx=q.x+di*stride,nz=q.z+dj*stride;
      const mid=walkableStep(st,q.x,q.y,q.z,(q.x+nx)/2,(q.z+nz)/2);
      if(mid===null) continue;
      const y=walkableStep(st,(q.x+nx)/2,mid,(q.z+nz)/2,nx,nz);
      if(y!==null) push(q.i+di,q.j+dj,y,q.g+Math.hypot(di,dj)*stride,q);
    }
  }
  const route=[];
  for(let q=best;q.parent;q=q.parent) route.push([q.x,q.z]);
  return route.reverse();
}

function advanceGroundMonster(st,m,target,speed,dt) {
  const feet=monsterFeetY(m);
  m.routeT=(m.routeT||0)-dt;
  if(m.route?.length && Math.hypot(m.x-m.route[0][0],m.z-m.route[0][1])<.85) m.route.shift();
  let tx=target.x,tz=target.z;
  if (m.route?.length && m.routeT>0) [tx,tz]=m.route[0];
  let dx=tx-m.x,dz=tz-m.z,dist=Math.hypot(dx,dz);
  if(dist<.05 || !speed) return;
  let ux=dx/dist,uz=dz/dist;
  if(walkableStep(st,m.x,feet,m.z,m.x+ux*1.2,m.z+uz*1.2)===null && m.routeT<=0) {
    m.route=patrolPath(st,m,target);m.routeT=m.route.length?2.8:.9;
    if(m.route.length) {
      dx=m.route[0][0]-m.x; dz=m.route[0][1]-m.z; dist=Math.hypot(dx,dz);
      ux=dx/dist; uz=dz/dist;
    }
  }
  const slide=m.type===0 && st.sector===2;
  const alpha=1-Math.exp(-dt*(slide?1.35:10));
  m.vx=lerp(m.vx||0,ux*speed,alpha);m.vz=lerp(m.vz||0,uz*speed,alpha);
  for(const other of st.monsters) {
    if(other===m || !other.alive || Math.abs(other.y-m.y)>2) continue;
    const sx=m.x-other.x,sz=m.z-other.z,sep=Math.hypot(sx,sz);
    if(sep>.001 && sep<(LY_MON_DEFS[m.type].r+LY_MON_DEFS[other.type].r)*.94) {
      m.vx+=sx/sep*dt*16;m.vz+=sz/sep*dt*16;
    }
  }
  const nx=m.x+m.vx*dt,nz=m.z+m.vz*dt;
  const floor=walkableStep(st,m.x,feet,m.z,nx,nz);
  if(floor!==null) {m.x=nx;m.z=nz;m.y=floor+LY_MON_DEFS[m.type].yOff;}
  else {m.vx*=.4;m.vz*=.4;}
}

function coastOnIce(st,m,dt) {
  if(st.sector!==2 || m.type!==0 || Math.hypot(m.vx||0,m.vz||0)<.1) return;
  const nx=m.x+m.vx*dt,nz=m.z+m.vz*dt;
  const floor=walkableStep(st,m.x,monsterFeetY(m),m.z,nx,nz);
  if(floor===null) {m.vx=m.vz=0;return;}
  m.x=nx;m.z=nz;m.y=floor;
  const drag=Math.exp(-1.5*dt);m.vx*=drag;m.vz*=drag;
}

function advanceFlyer(st,m,w,dt) {
  const def=LY_MON_DEFS[m.type],dx=w.x-m.x,dz=w.z-m.z;
  const d=Math.max(.1,Math.hypot(dx,dz)),turn=m.id%2?1:-1;
  const orbit=m.type===7?10:7;
  const radial=clamp((d-orbit)/5,-.7,1);
  const tangent=turn*(d>orbit+7?.25:.82);
  const ux=(dx*radial-dz*tangent)/d,uz=(dz*radial+dx*tangent)/d;
  const pace=m.cast?.name===LY_CAST.dive?2.4:m.cast?.stage==="charge"?.22:1;
  const desiredY=w.y+def.yOff+Math.sin(st.elapsed*2.4+m.id)*.8;
  const y=lerp(m.y,desiredY,1-Math.exp(-dt*2.4));
  for(const angle of [0,turn*.8,-turn*.85,turn*1.48]) {
    const vx=ux*Math.cos(angle)-uz*Math.sin(angle),vz=uz*Math.cos(angle)+ux*Math.sin(angle);
    const next={x:m.x+vx*def.spd*pace*dt,y,z:m.z+vz*def.spd*pace*dt};
    const ahead={x:m.x+vx*1.2,y,z:m.z+vz*1.2};
    if(!monsterLineBlocked(st,m,ahead)) {Object.assign(m,next);return;}
  }
  m.y+=dt*def.spd*.65;
}

function climbCarthage(st,m,w,dt) {
  if(st.sector!==4 || m.type!==6) return false;
  if(!m.climb) {
    if(m.climbCd>0) {m.climbCd-=dt;return false;}
    let closest=4.6;
    for(const c of st.colliders) {
      if(c.kind!=="wall" || c.maxY-c.minY<4) continue;
      const x=clamp(m.x,c.minX,c.maxX),z=clamp(m.z,c.minZ,c.maxZ);
      const dx=m.x-x,dz=m.z-z,d=Math.hypot(dx,dz);
      if(d<.02 || d>=closest || Math.hypot(w.x-x,w.z-z)>24) continue;
      const nx=dx/d,nz=dz/d;
      closest=d;
      m.climb={c,nx,nz,x:x+1.02*nx,z:z+1.02*nz,phase:"approach",time:0};
    }
  }
  const climb=m.climb;
  if(!climb) return false;
  const atAnchor=()=>{
    const dx=climb.x-m.x,dz=climb.z-m.z,d=Math.hypot(dx,dz);
    if(d<.05) return true;
    const step=Math.min(dt*4.5,d);
    m.x+=dx/d*step;m.z+=dz/d*step;
    return step>=d;
  };
  if(climb.phase==="approach") {
    if(atAnchor()) climb.phase="wall";
    else m.y=groundHeightAt(st,m.x,m.y+.7,m.z,.15,true)??m.y;
    return true;
  }
  const panel=st.ceilings.find(p=>climb.x>=p.minX && climb.x<=p.maxX && climb.z>=p.minZ && climb.z<=p.maxZ);
  const top=(panel?panel.minY:climb.c.maxY)-LY_MON_DEFS[6].h;
  if(climb.phase==="wall") {
    m.y=Math.min(top,m.y+dt*3.8);
    if(m.y>=top) climb.phase=panel?"ceiling":"descend";
  } else if(climb.phase==="ceiling") {
    const dx=w.x-m.x,dz=w.z-m.z,d=Math.max(.1,Math.hypot(dx,dz));
    m.x=clamp(m.x+dx/d*dt*3,panel.minX+.5,panel.maxX-.5);
    m.z=clamp(m.z+dz/d*dt*3,panel.minZ+.5,panel.maxZ-.5);
    climb.time+=dt;
    if(climb.time>1.8) climb.phase="return";
  } else if(climb.phase==="return") {
    if(atAnchor()) climb.phase="descend";
  } else {
    const floor=groundHeightAt(st,m.x,climb.c.minY+2,m.z,.1,true)??climb.c.minY;
    m.y=Math.max(floor,m.y-dt*4.8);
    if(m.y<=floor) {m.climb=null;m.climbCd=4;}
  }
  return true;
}

function monsterAttackChoice(st,m,w,d) {
  const A=LY_CAST,n=m.cycle||0;
  switch(m.type) {
    case 0:return A.bolt;
    case 1:return (st.sector===2?[A.freeze,A.burst,A.freeze,A.ring]:[A.burst,A.freeze,A.ring])[n%(st.sector===2?4:3)];
    case 2:return (st.sector===3||st.sector===0?[A.venom,A.dive,A.sting]:[A.sting,A.venom,A.dive])[n%3];
    case 3:return d<7 && n%2===0?A.crush:((n+(st.sector===1?1:0))%2?A.horizontal:A.vertical);
    case 4:return d<1.3 && w.y<=m.y+.85?A.belly:d<2.6?A.stomp:A.krabLaser;
    case 5:return n%3===2?A.rush:A.cannons;
    case 6:return A.mouth;
    case 7:return st.sector5?.defense?A.mantaLaser:n%2?A.mine:A.mantaLaser;
    case 8:return A.burst;
  }
}

function beginMonsterCast(m,name,aim,seat) {
  if (!LY_ATTACKS[name]) return;
  m.cast={name,aim,seat,time:0,stage:"charge",shots:0};
  m.cycle=(m.cycle||0)+1;
}

function monsterMuzzle(m, side=0) {
  const def=LY_MON_DEFS[m.type];
  // Cannon coordinates were measured at full extension on the mounted foreleg joints.
  // Use the same simulated muzzle on every station, including a peer still loading its GLB.
  const height=[.39,.62,.09,.50,.70,.76,.78,.30,.69][m.type];
  const forward=[.30,.71,.33,1.02,1.2,1.6,.68,1.75,.48][m.type];
  return {x:m.x+Math.sin(m.yaw)*forward+Math.cos(m.yaw)*side,
    y:monsterFeetY(m)+def.h*height,z:m.z+Math.cos(m.yaw)*forward-Math.sin(m.yaw)*side};
}

function releaseMonsterShot(st,m) {
  const cast=m.cast,id=cast.name,A=LY_CAST;
  if ([A.crush,A.rush,A.dive,A.stomp].includes(id)) return;
  const [,,speed,dmg,rad]=LY_ATTACKS[id];
  for(const side of id===A.cannons?[-1.45,1.45]:[0]) {
    let start=monsterMuzzle(m,side);
    const aim=cast.aim;
    let dx=aim.x-start.x,dy=aim.y-start.y,dz=aim.z-start.z;
    if(id===A.belly) {start={x:m.x,y:m.y+1.7,z:m.z};dx=dz=0;dy=-1;}
    if(id===A.mine) {start.y-=.3;dy=-.18;dx=Math.sin(m.yaw);dz=Math.cos(m.yaw);}
    if(id===A.venom) dy+=.12*Math.hypot(dx,dz);
    const len=Math.max(.01,Math.hypot(dx,dy,dz));
    const p=spawnProjectile(st,254,4,start.x,start.y,start.z,dx/len*speed,dy/len*speed,dz/len*speed,dmg,
      id===A.mine?5:id===A.belly?.16:2.4,rad,true,m.type,id);
    p.sourceId=m.id;p.targetSeat=cast.seat;
    if(m.type===8) p.dmg=LY_MON_DEFS[8].dmg;
    if(id===A.freeze) p.origin=start;
    if(id===A.belly) p.rad=.78;
  }
}

function updateMonsterCast(st,m,dt) {
  const cast=m.cast,A=LY_CAST,profile=LY_ATTACKS[cast.name];
  cast.time+=dt;
  const name=cast.name,windup=profile[0];
  if(cast.time<windup) return;
  cast.stage="release";
  const since=cast.time-windup;
  const count=name===A.cannons?4:name===A.burst||name===A.krabLaser?3:1;
  while(cast.shots<count && since>=cast.shots*.14) {releaseMonsterShot(st,m);cast.shots++;}
  if([A.crush,A.rush,A.dive,A.stomp].includes(name)) {
    const w=missionActor(st,cast.seat),me=!st.spec?st.warriors[st.meSeat]:null;
    if(w && name!==A.stomp) {
      if(name===A.dive) {
        const h=cast.aim.y-m.y,dx=cast.aim.x-m.x,dz=cast.aim.z-m.z,len=Math.max(.1,Math.hypot(dx,h,dz));
        const step=Math.min(len,dt*profile[2]);
        const to={x:m.x+dx/len*step,y:m.y+h/len*step,z:m.z+dz/len*step};
        if(!monsterLineBlocked(st,m,to)) Object.assign(m,to);
      } else advanceGroundMonster(st,m,cast.aim,profile[2],dt);
    }
    const touches=actor=>actor?.alive && !actor.inTower && !missionControlsWarrior(st,actor) &&
      Math.hypot(m.x-actor.x,m.z-actor.z)<Math.max(profile[4],name===A.crush?1.85:0)+.62 &&
      Math.abs(monsterFeetY(m)+LY_MON_DEFS[m.type].h*.5-actor.y-.85)<1.7;
    if(st.isHost && !cast.allyContact && touches(st.allyAelita)) {
      damageAIAlly(st,profile[3]);
      cast.allyContact=true;
    }
    if(!cast.contact && touches(me)) {
      if(hurtLocalWarrior(st,profile[3],254)) {
        me.vx+=Math.sin(m.yaw)*8;me.vz+=Math.cos(m.yaw)*8;me.vy=3;
      }
      cast.contact=true;
    }
  }
  if(since>profile[1]) {m.cast=null;m.fireCd=LY_MON_DEFS[m.type].rof+.12*(m.id%4);}
}

function transferStrandedPatrol(st,m,w,d,dt) {
  // On split islands the warrior can fly or transfer across an impassable gap.
  // Revirtualize a stranded ground patrol outside melee range after it has tried the route.
  if(!st.isHost || !st.terrain || d<35 || m.pursuitSeat!==w.seat) {
    m.pursuitSeat=w.seat;m.bestDistance=d;m.blockedTime=0;return;
  }
  if(d<m.bestDistance-2) {m.bestDistance=d;m.blockedTime=0;return;}
  m.blockedTime=(m.blockedTime||0)+dt;
  if(m.blockedTime<7) return;
  m.bestDistance=d;m.blockedTime=0;
  for(let k=0;k<16;k++) {
    const a=(m.id*.618+k/16)*Math.PI*2,x=w.x+Math.sin(a)*18,z=w.z+Math.cos(a)*18;
    const floor=groundHeightAt(st,x,w.y+1.2,z,0,true);
    if(floor===null || Math.abs(w.y-floor)>6) continue;
    if(walkableStep(st,x,floor,z,x+Math.sin(a)*.7,z+Math.cos(a)*.7)===null) continue;
    if(monsterLineBlocked(st,{x,y:floor+.8,z},{x:w.x,y:w.y+.9,z:w.z})) continue;
    spawnFxPulse(st,"scan",m.x,m.y,m.z,0xff643d,.45);
    m.x=x;m.y=floor+LY_MON_DEFS[m.type].yOff;m.z=z;m.vx=m.vz=0;
    m.route=null;m.routeT=0;m.fireCd=1.3;
    spawnFxPulse(st,"scan",m.x,m.y,m.z,0xff643d,.55);
    return;
  }
}

function monsterTacticalPosition(st,m,w,d) {
  const order=st.isHost?m.tactic:null, a=order?.anchor;
  if(!a?.alive || a.gone || a.inTower) return null;
  const dx=w.x-a.x,dz=w.z-a.z,n=Math.max(1,Math.hypot(dx,dz)), side=order.side;
  let x,z;
  if(order.role==="contain") {
    // Two approaches, outside the tentacles; leave open angles for rescue.
    const h=bodyHeading(a);
    x=a.x+Math.sin(h+side*1.05)*4.6;z=a.z+Math.cos(h+side*1.05)*4.6;
  } else if(order.role==="screen" && Math.hypot(dx,dz)>5 && d>5) {
    x=a.x+dx/n*4.5+dz/n*side*3.1;z=a.z+dz/n*4.5-dx/n*side*3.1;
  } else if(order.role==="flank" && d>5) {
    const k=Math.min(5,d*.3);
    x=w.x+dz/n*side*k;z=w.z-dx/n*side*k;
  } else return null;
  if([2,7].includes(m.type)) return {...w,x,z};
  const floor=groundHeightAt(st,x,Math.max(w.y,a.y)+3,z,.15,true);
  return floor!=null && Math.abs(floor-monsterFeetY(m))<4?{x,y:floor,z}:null;
}

function stepMonsterEncounter(st,m,dt,forcedTarget=null) {
  if(advanceLevitation(m,dt)) {m.cast=null;m.climb=null;return;}
  if(![2,7].includes(m.type) && !m.climb) {
    const feet=monsterFeetY(m),floor=groundHeightAt(st,m.x,feet+1,m.z,.12,true);
    if(floor===null || feet>floor+.3) {
      m.vy=(m.vy||0)-18*dt;
      m.y=Math.max(floor===null?-Infinity:floor+LY_MON_DEFS[m.type].yOff,m.y+m.vy*dt);
      if(monsterFeetY(m)>st.killY) return;
    } else {m.vy=0;m.y=floor+LY_MON_DEFS[m.type].yOff;}
  }
  if(monsterFeetY(m)<=st.killY) {m.alive=false;m.hp=0;removeMonsterModel(st,m);return;}
  const order=st.isHost?m.tactic:null;
  const picked=order?.target;
  const w=forcedTarget || (picked?.alive && !picked.corrupt && !picked.gone && !picked.inTower &&
    !(picked.protectT>0) && picked!==missionCaptive(st)?picked:nearestWarrior(st,m));
  const ms=st.mission;
  const captive=ms && [LY_PHASE.grabbing,LY_PHASE.reaching].includes(ms.phase)?missionCaptive(st):null;
  if(!w || w===captive) {m.cast=null;return;}
  if(m.staggerT>0) {m.staggerT-=dt;m.cast=null;return;}
  if(m.type===1) {
    const face=m.cast?.name===LY_CAST.freeze?1:m.cast?.name===LY_CAST.ring?2:0;
    m.faceYaw=lerpAngle(m.faceYaw||0,face*Math.PI/2,1-Math.exp(-dt*8));
  }
  const airborne=m.type===2 || m.type===7;
  const dx=w.x-m.x,dz=w.z-m.z,d=Math.hypot(dx,dz);
  const tactical=!m.cast && monsterTacticalPosition(st,m,w,d);
  const aim=m.cast?.aim||w, angle=Math.atan2(aim.x-m.x,aim.z-m.z);
  m.yaw=lerpAngle(m.yaw,angle,1-Math.exp(-dt*(m.type===3?4:9)));
  const climbing=m.climb && m.cast?.name===LY_CAST.mouth && m.climb.phase==="wall" ? true : climbCarthage(st,m,w,dt);
  if(m.cast) {
    coastOnIce(st,m,dt);
    if(airborne && m.cast.name!==LY_CAST.dive) advanceFlyer(st,m,w,dt*.42);
    updateMonsterCast(st,m,dt); return;
  }
  const def=LY_MON_DEFS[m.type];
  if(airborne) advanceFlyer(st,m,tactical||w,dt);
  else if(!climbing) {
    if(!tactical) transferStrandedPatrol(st,m,w,d,dt);
    const stand=[5,9,0,6,4,10,5,0][m.type];
    if(d<=stand) coastOnIce(st,m,dt);
    if(tactical) {
      if(Math.hypot(m.x-tactical.x,m.z-tactical.z)>1) advanceGroundMonster(st,m,tactical,def.spd,dt);
      else coastOnIce(st,m,dt);
    }
    else if(d>stand || m.type===1 || m.type===4) {
      const flank=(m.type===1||m.type===4)?(m.id%2?1:-1)*Math.min(5,d*.32):0;
      const target={x:w.x+dz/Math.max(.1,d)*flank,z:w.z-dx/Math.max(.1,d)*flank};
      if(d>stand || Math.hypot(m.x-target.x,m.z-target.z)>stand) advanceGroundMonster(st,m,target,def.spd*(m.type===3 && st.sector===1?1.25:1),dt);
    }
  }
  m.fireCd-=dt;
  if(!st.isHost || st.spec || m.fireCd>0 || d>24) return;
  const muzzle=monsterMuzzle(m);
  let target={x:w.x,y:w.y+.9,z:w.z};
  if(m.type===1 && target.y-muzzle.y>Math.max(.65,d*.95)) return;
  const id=monsterAttackChoice(st,m,w,d);
  const occluded=monsterLineBlocked(st,muzzle,target,true);
  if(!occluded) m.lastVisible={w,aim:target,t:st.elapsed||0};
  // Sweeps/rush retain their set-piece cover bypass, but coordination cannot
  // reveal fresh targets to special attacks from behind solid obstacles.
  if(occluded && (![LY_CAST.vertical,LY_CAST.horizontal,LY_CAST.rush].includes(id) ||
      m.lastVisible?.w!==w || (st.elapsed||0)-m.lastVisible.t>LY_MON_TACTICS.searchTime)) return;
  if(occluded) target=m.lastVisible.aim;
  beginMonsterCast(m,id,target,w.seat);
  queueEv(st,{k:"mon_cast",by:254,tgt:m.id&255,v1:id,v2:w.seat,a:target.x,b:target.y,c:target.z});
}

function prepareMonsterArt(model,m) {
  const T=THREE;
  model.root.rotation.order="YXZ";
  m.parts={legs:[],morphs:[],shells:[],cannons:[]};
  model.root.traverse(part=>{
    if (!part.isMesh) return;
    if (m.type===2 && part.name==="Armour") {
      part.material.color.setHex(0xffde87);
      const rest=part.geometry.attributes.position,curled=rest.clone();
      for(let i=0;i<rest.count;i++) {
        const z=rest.getZ(i),y=rest.getY(i),angle=clamp((-z-.18)/.8,0,1)*1.65;
        // Rotate successive abdomen segments underneath the head.
        const tail=z+.18;
        curled.setXYZ(i,rest.getX(i),y*Math.cos(angle)+tail*Math.sin(angle),-.18+tail*Math.cos(angle)-y*Math.sin(angle));
      }
      part.geometry.morphAttributes.position=[curled];part.updateMorphTargets();m.parts.abdomen=part;
    }
    if (part.name.startsWith("Leg")) m.parts.legs.push(part);
    if (part.name==="Turret") m.parts.turret=part;
    if (part.name==="Core") m.parts.core=part;
    if (part.name.startsWith("Shell")) {
      part.userData.closedX=part.position.x;
      m.parts.shells.push(part);
    }
    if (part.morphTargetInfluences?.length) m.parts.morphs.push(part);
  });
  if(m.type===8) {
    model.root.traverse(o=>{
      if(!o.isMesh || !o.material?.emissive) return;
      o.material=o.material.clone();
      o.material.emissive.setHex(0xff2a3c);
      o.material.emissiveIntensity=.095;
    });
  }
  const sig=new T.Group();
  const mat=new T.MeshBasicMaterial({color:0xff4336,transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide});
  if(m.type<=1) {
    sig.add(new T.Mesh(new T.TorusGeometry(.11,.012,8,32),mat));
    if(m.type===0) for(const rot of [0,Math.PI/2]) {
      const line=new T.Mesh(new T.BoxGeometry(.27,.012,.01),mat);
      line.rotation.z=rot;sig.add(line);
    }
  } else {
    const glow=new T.SphereGeometry(m.type===2||m.type===6?.043:.062,12,8);
    const side=m.type===5?1.04:m.type===3?.28:0;
    for(const x of side?[-side,side]:[0]) {
      const spark=new T.Mesh(glow,mat);spark.position.x=x;sig.add(spark);
    }
  }
  sig.visible=false;model.root.add(sig);m.parts.charge=sig;
  if(m.type===5) {
    // The tips move with the front legs when the body rears. Attach the flashes
    // and projectile origins to the same points on the supplied mesh.
    const forelegs=m.parts.legs.filter(p=>p.name.endsWith("F")).sort((a,b)=>a.name.localeCompare(b.name));
    forelegs.forEach((leg,idx)=>{
      const attr=leg.geometry.attributes.position,tip=new T.Vector3();let count=0;
      leg.geometry.computeBoundingBox();
      for(let i=0;i<attr.count;i++) if(attr.getY(i)<leg.geometry.boundingBox.min.y+.08) {
        tip.x+=attr.getX(i);tip.y+=attr.getY(i);tip.z+=attr.getZ(i);count++;
      }
      if(!count) return;
      const socket=new T.Group();socket.position.copy(tip.divideScalar(count));
      const spark=sig.children[0];socket.add(spark);spark.position.set(0,0,0);
      socket.visible=false;leg.add(socket);m.parts.cannons[idx]=socket;
    });
  }
}

function poseMonster(st,m,dt,travel) {
  const def=LY_MON_DEFS[m.type], parts=m.parts, cast=m.cast;
  if (!parts) return;
  const windup=cast?LY_ATTACKS[cast.name][0]:1;
  const t=cast?clamp(cast.time/windup,0,1):0;
  const opening=cast && [LY_CAST.horizontal,LY_CAST.vertical].includes(cast.name);
  const gait=m.gait=(m.gait||0)+travel/(def.r+.15)*4;
  for (const leg of parts.legs) {
    const phase=(leg.name==="LegLF" || leg.name==="LegRB")?0:Math.PI;
    const walking=Math.min(1,travel/Math.max(.0001,dt)/def.spd);
    leg.rotation.x=.27*Math.sin(gait+phase)*walking;
    if(m.type===5 && cast?.name===LY_CAST.cannons && leg.name.endsWith("F")) leg.rotation.x-=.58*t;
  }
  if(parts.turret) parts.turret.rotation.y=m.faceYaw||0;
  if(m.model.roller) {
    if(opening) m.model.roller.rotation.x=lerpAngle(m.model.roller.rotation.x,0,Math.min(1,dt*9));
    else m.model.roller.rotation.x+=travel/(def.h*.5);
  }
  if(parts.core) parts.core.visible=!!opening;
  for(const half of parts.shells) half.position.x=half.userData.closedX+(half.name==="ShellL"?-1:1)*(opening?.76*t:0);
  for(const mesh of parts.morphs) {
    if(mesh===parts.abdomen) mesh.morphTargetInfluences[0]=cast && cast.name!==LY_CAST.dive?t:0;
    else {
      mesh.morphTargetInfluences[0]=.5+.48*Math.sin(st.elapsed*(m.type===7?3.4:7)+m.id);
      if(m.type===6 && mesh.morphTargetInfluences.length>1) {
        const crawling=!cast && (travel>.001 || !!m.climb);
        mesh.morphTargetInfluences[1]=crawling?.5+.5*Math.sin(st.elapsed*10+m.id):.5;
      }
    }
  }
  const rear=m.type===5 && cast?.name===LY_CAST.cannons;
  const flying=m.type===2 || m.type===7;
  let pitch=rear?-.53*t:0, roll=flying?.14*Math.sin(st.elapsed*2+m.id):0;
  if(m.staggerT>0) roll=1.05;
  if(m.type===2 && cast) pitch=cast.name===LY_CAST.dive?.52:.32*t;
  if(m.climb && m.climb.phase!=="approach") {
    if(["ceiling","return"].includes(m.climb.phase)) {
      roll=Math.PI;
      m.mesh.position.y=m.y+def.h;
    }
    else {
      m.mesh.rotation.y=Math.atan2(-m.climb.nx,-m.climb.nz);
      pitch=-Math.PI*.46;
    }
  }
  m.mesh.rotation.x=lerpAngle(m.mesh.rotation.x,pitch,Math.min(1,dt*8));
  m.mesh.rotation.z=lerpAngle(m.mesh.rotation.z,roll,Math.min(1,dt*7));
  const sig=parts.charge;
  sig.visible=cast?.stage==="charge";
  for(const socket of parts.cannons) {
    socket.visible=!!sig.visible && cast.name===LY_CAST.cannons;
    socket.children[0].scale.setScalar(.45+t);
  }
  if(sig.visible && sig.children.length) {
    const muzzle=monsterMuzzle(m);
    sig.position.set(0,muzzle.y-monsterFeetY(m),Math.hypot(muzzle.x-m.x,muzzle.z-m.z));
    if(m.type<=1) {
      sig.scale.setScalar((m.type===0?.46:.94)*(.55+t));
      sig.rotation.z=st.elapsed*12;
    } else for(const spark of sig.children) spark.scale.setScalar(.45+t);
    sig.children[0].material.color.setHex(LY_ATTACKS[cast.name][5]);
  }
}

function attackMesh(st,id) {
  const T=THREE,A=LY_CAST;
  st.attackMeshes??=new Map();
  if(!st.attackMeshes.has(id)) {
    const mat=new T.MeshBasicMaterial({color:LY_ATTACKS[id][5],transparent:true,opacity:.92,side:T.DoubleSide});
    let geo;
    if(id===A.ring) geo=new T.TorusGeometry(.76,.10,8,40);
    else if(id===A.vertical || id===A.horizontal) {
      // The plane travels edge-first. Its broad axis determines the dodge direction.
      geo=new T.SphereGeometry(1,36,16);
      geo.scale(id===A.horizontal?3.75:.13,id===A.vertical?3.75:.13,1.05);
    } else if(id===A.mine) geo=new T.IcosahedronGeometry(.47,1);
    else if(id===A.venom) geo=new T.SphereGeometry(.24,12,8);
    else {
      geo=new T.CylinderGeometry(id===A.freeze?.10:.055,id===A.freeze?.14:.055,id===A.freeze?1.7:.85,10);
      geo.rotateX(Math.PI/2);
    }
    st.attackMeshes.set(id,{geo,mat});
    st.disposables.push(geo,mat);
  }
  const {geo,mat}=st.attackMeshes.get(id);
  return new T.Mesh(geo,mat);
}

function monsterImpact(m,p,from) {
  // Intersect the entire frame segment with the hit volume and evaluate the
  // actual impact location. A bolt can cross a small enemy within one frame.
  const def=LY_MON_DEFS[m.type],cy=monsterFeetY(m)+def.h*.5;
  const width=def.r+p.rad,height=def.h*.5+p.rad;
  const ox=(from.x-m.x)/width,oy=(from.y-cy)/height,oz=(from.z-m.z)/width;
  const dx=(p.x-from.x)/width,dy=(p.y-from.y)/height,dz=(p.z-from.z)/width;
  const c=ox*ox+oy*oy+oz*oz-1,a=dx*dx+dy*dy+dz*dz,b=ox*dx+oy*dy+oz*dz;
  let t=0;
  if(c>0) {
    const disc=b*b-a*c;
    if(a<1e-9 || disc<0) return null;
    t=(-b-Math.sqrt(disc))/a;
    if(t<0 || t>1) return null;
  }
  return {x:lerp(from.x,p.x,t),y:lerp(from.y,p.y,t),z:lerp(from.z,p.z,t),dmg:p.dmg,t};
}

function monsterWeakHit(m,p) {
  if(m.type===8) return p.dmg;
  const def=LY_MON_DEFS[m.type],dx=p.x-m.x,dz=p.z-m.z;
  const height=(p.y-monsterFeetY(m))/def.h;
  const lateral=(dx*Math.cos(m.yaw)-dz*Math.sin(m.yaw))/def.r;
  const forward=(dx*Math.sin(m.yaw)+dz*Math.cos(m.yaw))/def.r;
  if(m.type===3) {
    const open=m.cast && [LY_CAST.horizontal,LY_CAST.vertical].includes(m.cast.name)
      && m.cast.time>LY_ATTACKS[m.cast.name][0]*.35;
    return open && Math.abs(lateral)<.56 && height>.24 && height<.79 ? m.hp : 0;
  }
  if(m.type===1) {
    const bearing=Math.atan2(dx,dz)-m.yaw-(m.faceYaw||0);
    return height>.92 || (height>.43 && Math.sin(bearing)<-.69) ? m.hp : Math.max(1,Math.round(p.dmg*.28));
  }
  if(m.type===4 || m.type===7) return height>.78 && Math.abs(lateral)<.6 ? m.hp : p.dmg;
  if(m.type===2 && Math.abs(lateral)>.67 && height>.48) return m.hp;
  return height>.5 && Math.abs(lateral)<.58 && forward>.25 ? m.hp : p.dmg;
}

// Segment tests keep fast projectiles from skipping small targets between frames.
function projectileDistance(p,q,point,stretchX=1,stretchY=1) {
  const yaw=Math.atan2(p.vx,p.vz),c=Math.cos(yaw),s=Math.sin(yaw);
  const local=(x,y,z)=>[(x*c-z*s)/stretchX,y/stretchY,x*s+z*c];
  const [x,y,z]=local(point.x-q.x,point.y-q.y,point.z-q.z);
  const [dx,dy,dz]=local(p.x-q.x,p.y-q.y,p.z-q.z);
  const t=clamp((x*dx+y*dy+z*dz)/Math.max(.00001,dx*dx+dy*dy+dz*dz),0,1);
  return Math.hypot(x-t*dx,y-t*dy,z-t*dz);
}

function stepMonsterShot(st,p,start,dt) {
  const A=LY_CAST, id=p.attack, me=!st.spec?st.warriors[st.meSeat]:null;
  if(id===A.freeze && p.mesh && p.origin) {
    const o=p.origin;
    p.mesh.position.set((o.x+p.x)/2,(o.y+p.y)/2,(o.z+p.z)/2);
    p.mesh.scale.z=Math.max(.1,Math.hypot(p.x-o.x,p.y-o.y,p.z-o.z)/1.7);
  }
  if(id===A.mine) {
    if(p.mesh) p.mesh.scale.setScalar(1+.12*Math.sin(st.elapsed*9));
    const w=nearestWarrior(st,p);
    if(w) {
      const d=Math.max(.1,Math.hypot(w.x-p.x,w.y+.9-p.y,w.z-p.z));
      p.vx=1.8*(w.x-p.x)/d;p.vy=1.8*(w.y+.9-p.y)/d;p.vz=1.8*(w.z-p.z)/d;
    }
  }
  if(id===A.venom && !p.pool) {
    p.vy-=8*dt;
    const floor=groundHeightAt(st,p.x,start.y,p.z,.1,true);
    if(floor!==null && p.y<=floor+.16) {
      p.y=floor+.07;p.vx=p.vy=p.vz=0;p.pool=true;p.life=3.6;p.rad=1.35;
      if(p.mesh) p.mesh.scale.set(5.5,.35,5.5);
    }
  }
  const sweep=id===A.vertical || id===A.horizontal;
  if(!sweep && !p.pool && monsterLineBlocked(st,start,p,true)) return true;
  if(st.sector5?.coreContact(p,start)) return true;
  if(sweep) {
    for(const other of st.projectiles) {
      if(!other.isMon && projectileDistance(p,start,other,id===A.horizontal?5:1,id===A.vertical?5:1)<.74) other.life=0;
    }
  }
  if(st.isHost && p.monType===0 && id===A.bolt) {
    for(const m of st.monsters) {
      if(m.alive && m.id!==p.sourceId && m.type===0 &&
        projectileDistance(p,start,{x:m.x,y:monsterFeetY(m)+.29,z:m.z})<.36) {
        m.hp=Math.max(0,m.hp-p.dmg);
        if(!m.hp) {m.alive=false;removeMonsterModel(st,m);}
        return true;
      }
    }
  }
  const ally=st.allyAelita;
  if(st.isHost && ally?.alive && !ally.inTower && !missionControlsWarrior(st,ally)
      && projectileDistance(p,start,{x:ally.x,y:ally.y+.85,z:ally.z},id===A.horizontal?5.1:1,id===A.vertical?5.1:1)<=p.rad+.55
      && !(p.pool && p.allyTick>st.elapsed)) {
    damageAIAlly(st,p.dmg);
    if(!p.pool) return true;
    p.allyTick=st.elapsed+.85;
  }
  if(!me?.alive || me.inTower || missionControlsWarrior(st,me)) return false;
  const distance=projectileDistance(p,start,{x:me.x,y:me.y+(p.pool?.18:.88),z:me.z},
    id===A.horizontal?5.1:1,id===A.vertical?5.1:1);
  if ((distance>p.rad+.55 && !mountedShotContact(me,p,start,id===A.horizontal?5.1:1,id===A.vertical?5.1:1))
      || (p.pool && p.nextTick>st.elapsed)) return false;
  if(hurtLocalWarrior(st,p.dmg,254,p)) {
    if(id===A.freeze) {me.frozenT=1.7;me.vx=me.vz=0;}
    if(id===A.venom && !p.pool) {me.venomT=3;me.venomTick=1;}
  }
  if(p.pool) {p.nextTick=st.elapsed+.85;return false;}
  if(id===A.mine) spawnFxPulse(st,"impact",p.x,p.y,p.z,0xffb4d4,.45);
  return true;
}
