// Coordinates in the collision assets are centimetres. A body is an upright
// capsule with a shorter cap for low, wide objects such as a hovering board.
function triangleContact(p, radius, height, a, i) {
  const cap=Math.min(radius,height/2), scale=radius/cap;
  const lo=p.y+cap, hi=p.y+height-cap;
  const ax=a[i]/100, ay=a[i+1]/100, az=a[i+2]/100;
  const bx=a[i+3]/100, by=a[i+4]/100, bz=a[i+5]/100;
  const cx=a[i+6]/100, cy=a[i+7]/100, cz=a[i+8]/100;
  if (p.x+radius<Math.min(ax,bx,cx) || p.x-radius>Math.max(ax,bx,cx)
      || p.z+radius<Math.min(az,bz,cz) || p.z-radius>Math.max(az,bz,cz)
      || p.y+height<=Math.min(ay,by,cy) || p.y>=Math.max(ay,by,cy)) return;

  const ux=bx-ax, uy=(by-ay)*scale, uz=bz-az;
  const vx=cx-ax, vy=(cy-ay)*scale, vz=cz-az;
  let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
  const norm=Math.hypot(nx,ny,nz);
  if (norm<.000001) return;
  nx/=norm; ny/=norm; nz/=norm;
  const bottom=(p.x-ax)*nx+(lo-ay)*scale*ny+(p.z-az)*nz;
  const axis=(hi-lo)*scale;
  const lift=ny===0?0:clamp(-bottom/ny,0,axis);
  const signed=bottom+ny*lift;
  if (Math.abs(signed)>=radius) return;
  const qx=p.x-ax-nx*signed, qy=(lo-ay)*scale+lift-ny*signed, qz=p.z-az-nz*signed;
  const s=((qy*vz-qz*vy)*nx+(qz*vx-qx*vz)*ny+(qx*vy-qy*vx)*nz)/norm;
  const t=((uy*qz-uz*qy)*nx+(uz*qx-ux*qz)*ny+(ux*qy-uy*qx)*nz)/norm;
  let dx,dy,dz,distance;
  if (s>=0 && t>=0 && s+t<=1) {
    const side=signed===0 ? (bottom>=0?1:-1) : Math.sign(signed);
    dx=nx*side; dy=ny*side; dz=nz*side; distance=Math.abs(signed);
  } else {
    let best=radius*radius;
    // Closest points between the vertical capsule axis and each triangle edge.
    const edge=(x,y,z,ex,ey,ez)=>{
      const rx=p.x-x, ry=(lo-y)*scale, rz=p.z-z;
      const flat=ex*ex+ez*ez, length=flat+ey*ey;
      if (!length) return;
      let u=flat ? clamp((rx*ex+rz*ez)/flat,0,1) : 0;
      const h=clamp(u*ey-ry,0,axis);
      u=clamp((rx*ex+(ry+h)*ey+rz*ez)/length,0,1);
      const xgap=rx-ex*u, ygap=ry+clamp(u*ey-ry,0,axis)-ey*u, zgap=rz-ez*u;
      const d=xgap*xgap+ygap*ygap+zgap*zgap;
      if (d<best) {best=d; dx=xgap;dy=ygap;dz=zgap;}
    };
    edge(ax,ay,az,ux,uy,uz); edge(ax,ay,az,vx,vy,vz);
    edge(bx,by,bz,vx-ux,vy-uy,vz-uz);
    if (dx===undefined) return;
    distance=Math.sqrt(best);
    if (distance>.000001) {dx/=distance;dy/=distance;dz/=distance;}
    else {dx=nx;dy=ny;dz=nz;}
  }
  const push=radius-distance;
  p.x+=dx*push; p.y+=dy*push/scale; p.z+=dz*push;
}

function meshContacts(p,r,h,coords,cells) {
  if (!cells) return;
  const left=Math.floor((p.x-r)/8), right=Math.floor((p.x+r)/8);
  const near=Math.floor((p.z-r)/8), far=Math.floor((p.z+r)/8);
  for (let x=left;x<=right;x++) for (let z=near;z<=far;z++) {
    const bucket=cells.get(x+","+z);
    if (bucket) for (const i of bucket) triangleContact(p,r,h,coords,i);
  }
}

// Flat-topped bodies can support a landing. The smallest separating distance
// selects the top, underside or side, including two actors at the same X/Z.
function bodyContact(p,r,h,x,y,z,otherR,otherH) {
  const up=y+otherH-p.y, down=p.y+h-y;
  if (up<=0 || down<=0) return;
  const dx=p.x-x,dz=p.z-z,dist=Math.hypot(dx,dz),overlap=r+otherR-dist;
  if (overlap<=0) return;
  if (up<overlap && up<=down) p.y+=up;
  else if (down<overlap) p.y-=down;
  else if (dist>.000001) {p.x+=dx*overlap/dist;p.z+=dz*overlap/dist;}
  else p.x+=overlap;
}

// Rest-pose dimensions measured from the shipped enemy meshes. Split the
// long-legged enemies so a warrior can still get under a Krab's belly cannon.
function monsterBodies(type,visit) {
  const d=LY_MON_DEFS[type];
  if (type===4 || type===5) {
    const krab=type===4;
    visit(0,krab?1.83:1.45,0,krab?1.08:1.35,krab?.62:1.05);
    for (const side of [-1,1]) for (const front of [-1,1]) {
      const footX=krab?(front>0?1.48:.94):(front>0?1.45:1.67);
      const footZ=krab?1.10:(front>0?1.35:1.67);
      visit(side*footX,0,front*footZ,krab?.40:.45,1.03);
      visit(side*footX*.73,.88,front*footZ*.73,krab?.48:.57,1.08);
    }
  } else if (type===7) {
    visit(0,0,0,1.13,d.h);
    visit(0,.08,-1.55,.92,.26);
    visit(0,.08,1.55,.92,.26);
    for (const side of [-1,1]) visit(side*1.12,.05,0,.66,.4);
  } else {
    const r=[.40,.98,.92,1.85,0,0,.98,0,.54][type];
    visit(0,0,0,r,d.h);
  }
}

// Three overlapping sections follow the vehicle's heading. A Manta also has wings.
function vehicleBodies(kind,visit) {
  if (kind===4) {
    visit(0,.24,1.1,1.05,.62);
    visit(0,.34,2.45,.99,.50);
    visit(0,.37,-.65,.9,.35);
    visit(0,.40,-2.23,1.15,.26);
    for (const side of [-1,1]) visit(side*1.55,.40,1.25,.9,.65);
  } else {
    const radius=kind===1?.46:.52, height=kind===1?1.12:kind===2?.85:.31;
    for (const z of [-.63,0,.63]) visit(0,0,z,radius,height);
  }
}

// Rendering, collision, respawns and steering must agree on the parked hull.
function visitParkedBodies(pk,visit,yaw=pk.yaw ?? Math.atan2(-pk.x,-pk.z)) {
  const cs=Math.cos(yaw),sn=Math.sin(yaw);
  vehicleBodies(pk.kind,(x,y,z,r,h)=>visit(pk.x+cs*x+sn*z,pk.y+y+(pk.parked?0:.18),pk.z+cs*z-sn*x,r,h));
}

function parkVehicles(st) {
  for(const pk of st.pickups) pk.yaw=Math.atan2(-pk.x,-pk.z);
  const manta=st.pickups.find(pk=>pk.kind===4);
  if(!manta) {
    for(const pk of st.pickups) if(pk.kind!==3) pk.home={x:pk.x,y:pk.y,z:pk.z,yaw:pk.yaw};
    return;
  }
  const obstacles=st.spawnPads.map(p=>({x:p.x,z:p.z,r:.46}));
  for(const pk of st.pickups) if(pk.kind<3) {
    visitParkedBodies(pk,(x,y,z,r)=>obstacles.push({x,z,r}));
  }
  // Keep the surveyed pickup position. Try the smallest turns first.
  const start=manta.yaw;
  let best=-Infinity;
  for(let i=0;i<36;i++) {
    const yaw=start+(i%2 ? 1 : -1)*Math.ceil(i/2)*Math.PI/18;
    let gap=Infinity;
    visitParkedBodies(manta,(x,y,z,r)=>{
      for(const p of obstacles) gap=Math.min(gap,Math.hypot(p.x-x,p.z-z)-p.r-r);
    },yaw);
    if(gap>best) {best=gap;manta.yaw=yaw;}
    if(gap>=.12) break;
  }
  for(const pk of st.pickups) if(pk.kind!==3) pk.home={x:pk.x,y:pk.y,z:pk.z,yaw:pk.yaw};
}

function bodyHeading(actor) {
  return actor.type!=null ? (actor.yaw||0) : actor.facing??((actor.yaw||0)+Math.PI);
}

function visitActorBodies(actor,visit,heading=bodyHeading(actor)) {
  // The Scyphozoa's origin is its body centre; its collision capsule wraps the head mass.
  if(actor.scyphozoa) {visit(0,-1.25,0,1.15,2.5);return;}
  const monster=actor.type!=null;
  const sn=Math.sin(heading||0),cs=Math.cos(heading||0);
  const base=monster?monsterFeetY(actor)-actor.y:0;
  const oriented=(x,y,z,r,h)=>visit(x*cs+z*sn,base+y,z*cs-x*sn,r,h);
  if (monster) {monsterBodies(actor.type,oriented);return;}
  const manta=actor.vehicleT && actor.charId===4;
  oriented(0,manta?.62:0,manta?1:0,.46,actor.vehicleT?2.12:1.82);
  if (actor.vehicleT) vehicleBodies(OWN_VEHICLE[actor.charId],oriented);
}

function mountedShotContact(actor,shot,start,stretchX=1,stretchY=1) {
  if (!actor.vehicleT) return false;
  let hit=false;
  visitActorBodies(actor,(x,y,z,r,h)=>{
    // Transform the shot and hull together so a wide wing has its actual thickness.
    const center={x:actor.x+x,y:actor.y+y+h/2,z:actor.z+z};
    const vertical=(h/2+shot.rad)/(r+shot.rad);
    if (projectileDistance(shot,start,center,stretchX,vertical*stretchY)<=r+shot.rad) hit=true;
  });
  return hit;
}

function worldContacts(st,p,r,h,actor) {
  if (actor.inTower) {
    if (!st.wayTravel?.bypassPlatformFloor) {
      const d=Math.hypot(p.x,p.z),edge=6.6-r;
      if (d>edge) {p.x*=edge/d;p.z*=edge/d;}
      if (p.y<LY_INTERIOR_Y) p.y=LY_INTERIOR_Y;
    }
    if (p.y<LY_INTERIOR_Y+LY_LIFT_HEIGHT && actor.liftTo==null &&
        p.y+h>LY_INTERIOR_Y+LY_LIFT_HEIGHT-.26 && !st.wayTravel?.bypassPlatformFloor) {
      if (p.y>LY_INTERIOR_Y+LY_LIFT_HEIGHT-.25) p.y=LY_INTERIOR_Y+LY_LIFT_HEIGHT;
      else p.y=LY_INTERIOR_Y+LY_LIFT_HEIGHT-.26-h;
    }
    const tx=clamp(p.x,-1.275,1.275);
    bodyContact(p,r,h,tx,LY_INTERIOR_Y+LY_LIFT_HEIGHT+.91,-4.6,.025,1.28);
  } else {
    const t=st.terrain;
    if(t?.deletion?.deleted(p.x,p.z)) return;
    if (t) {
      meshContacts(p,r,h,t.coords,t.cells);
      meshContacts(p,r,h,t.walls,t.wallCells);
      meshContacts(p,r,h,t.hull,t.hullCells);
    }
    if (st.carthage) {
      const margin=actor.type==null && !actor.vehicleT && !actor.scyphozoa ? .08 : 0;
      carthageContacts(st,p,r+margin,h+margin);
    } else if (st.carthageSolid) meshContacts(p,r,h,st.carthageSolid.coords,st.carthageSolid.cells);
    for (const site of st.towers || []) {
      if(t?.deletion?.vanished(site)) continue;
      if (!st.towerSolid || Math.abs(p.x-site.x)>19+r || Math.abs(p.z-site.z)>15+r) continue;
      p.x-=site.x;p.y-=site.y;p.z-=site.z;
      meshContacts(p,r,h,st.towerSolid.coords,st.towerSolid.cells);
      p.x+=site.x;p.y+=site.y;p.z+=site.z;
    }
  }
  for (const pk of st.pickups || []) {
    if (pk.kind===3 || pk.cd>0 || (pk.space||0)!==(actor.inTower?1+(actor.towerIndex||0):0) ||
        (!actor.vehicleT && OWN_VEHICLE[actor.charId]===pk.kind && (pk.ownerSeat==null || actor.seat===pk.ownerSeat)) ||
        st.warriors.some(w=>w.alive && !w.gone && w.vehicleT && OWN_VEHICLE[w.charId]===pk.kind) ||
        Math.abs(p.x-pk.x)>5+r || Math.abs(p.z-pk.z)>5+r) continue;
    visitParkedBodies(pk,(x,y,z,pr,ph)=>bodyContact(p,r,h,x,y,z,pr,ph));
  }
  const collide=other=>{
    if (!other || other===actor || !other.alive || other.gone || !!actor.inTower!==!!other.inTower || (actor.inTower && actor.towerIndex!==other.towerIndex)
        || Math.abs(p.x-other.x)>5+r || Math.abs(p.z-other.z)>5+r) return;
    if ((actor.passengerOf!=null && actor.passengerOf===other.charId) ||
        (other.passengerOf!=null && other.passengerOf===actor.charId)) return;
    visitActorBodies(other,(x,y,z,pr,ph)=>bodyContact(p,r,h,other.x+x,other.y+y,other.z+z,pr,ph));
  };
  for (const other of st.warriors) collide(other);
  if(st.allyAelita) collide(st.allyAelita);
  for (const other of st.orphans || []) collide(other);
  for (const other of st.monsters || []) collide(other);
}

function actorPosition(actor) {
  return {x:actor.x,y:actor.y,z:actor.z,heading:bodyHeading(actor)};
}

function turnWarrior(w,dt) {
  const aiming=w.attackT>0 || (w.charId===0 && w.shieldT>0);
  const moving=Math.hypot(w.vx,w.vz)>.38;
  const heading=bodyHeading(w);
  const target=aiming?w.yaw+Math.PI:moving?Math.atan2(w.vx,w.vz):heading;
  w.facing=lerpAngle(heading,target,1-Math.exp(-dt*(aiming?17:12)));
  w.turnRate=Math.atan2(Math.sin(w.facing-heading),Math.cos(w.facing-heading))/dt;
}

function resolveActorMotion(st,actor,start) {
  if (!actor.alive) return;
  const dx=actor.x-start.x,dy=actor.y-start.y,dz=actor.z-start.z;
  const heading=bodyHeading(actor),oldHeading=start.heading??heading;
  const turn=Math.atan2(Math.sin(heading-oldHeading),Math.cos(heading-oldHeading));
  const reach=actor.vehicleT?3.5:actor.type!=null?2.6:0;
  const count=Math.max(1,Math.ceil((Math.hypot(dx,dy,dz)+reach*Math.abs(turn))/.16));
  actor.x=start.x;actor.y=start.y;actor.z=start.z;
  let grounded=false;
  const parts=[];
  for (let step=0;step<count;step++) {
    if (!step || (reach>0 && turn)) {
      parts.length=0;
      const h=oldHeading+turn*(step+1)/count;
      visitActorBodies(actor,(x,y,z,r,h)=>parts.push({x,y,z,r,h}),h);
      // Sweep the passenger's extra clearance with the vehicle. This capsule is
      // not used by mountedShotContact: hits on Aelita still affect her own HP.
      const seat=actor.vehicleT && actor.rideCarrying;
      if(seat) parts.push({x:seat.x*Math.cos(h)+seat.z*Math.sin(h),y:seat.y,
        z:seat.z*Math.cos(h)-seat.x*Math.sin(h),r:.45,h:1.55});
    }
    const previousY=actor.y;
    actor.x+=dx/count;actor.y+=dy/count;actor.z+=dz/count;
    const intendedY=actor.y;
    for (let pass=0;pass<4;pass++) {
      let correction=0;
      for (const b of parts) {
        const x=actor.x+b.x,y=actor.y+b.y,z=actor.z+b.z;
        const p={x,y,z}; worldContacts(st,p,b.r,b.h,actor);
        actor.x+=p.x-x; actor.y+=p.y-y; actor.z+=p.z-z;
        correction+=Math.abs(p.x-x)+Math.abs(p.y-y)+Math.abs(p.z-z);
        if (p.y>y+.00001 && dy<=0) grounded=true;
        if ((p.y-y)*actor.vy<0) actor.vy=0;
      }
      // Overlapping roots or several actors in a corner can push down as well
      // as sideways. Preserve the supporting surface when resolving that squeeze.
      if (!actor.inTower && actor.type==null && actor.y<intendedY-.001) {
        const floor=groundHeightAt(st,actor.x,previousY,actor.z,0);
        if (floor!==null && previousY>=floor-.015 && actor.y<floor) {
          actor.y=floor; grounded=true;
        }
      }
      if (correction<.0001) break;
    }
  }
  if (grounded && actor.type==null) actor.grounded=true;
}
