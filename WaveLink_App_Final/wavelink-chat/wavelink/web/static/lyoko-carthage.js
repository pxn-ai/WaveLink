// Blender (X,Y,Z) -> WaveLink (X,Z,-Y), one world unit per metre.
// The binary meshes, camera path, pre-bevel surfaces and sampled trap curves share this origin.
async function loadCarthageAssets(webgl, tour=false) {
  const root=LY_ASSET_DIR+"carthage/";
  async function read(file,binary=false,base=root) {
    const response=await fetch(base+file);
    if(!response.ok) throw Error(file+" HTTP "+response.status);
    return binary?response.arrayBuffer():response.json();
  }
  const meta=await read("scene.json");
  // A tour only needs art and camera samples. Limit simultaneous multi-MB
  // transfers from the local station, especially when entering after a preview.
  const assets={meta,groups:[]};
  const jobs=tour ? [async()=>{assets.frames=await read("tour.json");}] : [
    async()=>{assets.walls=await read("walls.collision",true);},
    async()=>{assets.roots=await read("tower-solid.collision",true,LY_ASSET_DIR);}
  ];
  if(webgl) {
    jobs.push(async()=>{assets.tower=await loadWorldObject("tower-outside");});
    for(const [key,file] of Object.entries({sky:"dome.jpg",packets:"packets.png",hologram:"hologram.png",grade:"agx.png"})) {
      jobs.push(async()=>{assets[key]=await new THREE.TextureLoader().loadAsync(root+file);});
    }
    meta.zones.forEach((zone,i)=>jobs.push(async()=>{assets.groups[i]=await loadWorldObject("carthage/"+zone);}));
  }
  for(let i=0;i<jobs.length;i+=3) {
    const loaded=await Promise.allSettled(jobs.slice(i,i+3).map(job=>job()));
    const bad=loaded.find(item=>item.status==="rejected");
    if(bad) {releaseCarthageAssets(assets);throw bad.reason;}
  }
  return assets;
}

function releaseCarthageAssets(assets) {
  for(const tex of [assets?.sky,assets?.packets,assets?.hologram,assets?.grade]) tex?.dispose();
  if(assets?.tower) disposeLyokoObject(assets.tower);
  for(const group of assets?.groups||[]) if(group) disposeLyokoObject(group);
}

// Keep the common tower shaft and door at full scale. Only taper the spreading
// roots to fit the 4.15 m landing, using the same function on art and collision.
function carthageRootScale(x,z) {
  const r=Math.hypot(x,z);
  return r<=2.4?1:(2.4+(r-2.4)/(1+(r-2.4)/1.85))/r;
}

function carthageSolids(assets,site) {
  const walls=new Int16Array(assets.walls),roots=new Int16Array(assets.roots);
  const coords=new Int16Array(walls.length+roots.length);
  coords.set(walls);
  for(let i=0;i<roots.length;i+=3) {
    const scale=carthageRootScale(roots[i]/100,roots[i+2]/100);
    coords[walls.length+i]=Math.round(site.x*100+roots[i]*scale);
    coords[walls.length+i+1]=Math.round(site.y*100+roots[i+1]);
    coords[walls.length+i+2]=Math.round(site.z*100+roots[i+2]*scale);
  }
  // The camera and navigation use the common XZ index. Subdivide it vertically
  // for moving bodies so the Arena needn't test the Core, shell and lift too.
  const cells=terrainCells(coords),levels=new Map();
  for(const [key,bucket] of cells) {
    const column=new Map();
    levels.set(key,column);
    for(const i of bucket) {
      const a=coords[i+1],b=coords[i+4],c=coords[i+7];
      for(let y=Math.floor(Math.min(a,b,c)/400);y<=Math.floor(Math.max(a,b,c)/400);y++) {
        if(!column.has(y)) column.set(y,[]);
        column.get(y).push(i);
      }
    }
  }
  return {coords,cells,levels};
}

function buildCarthageScene(st,assets) {
  const {meta}=assets;
  const moodVec = typeof THREE!=="undefined" ? new THREE.Vector4(1,1,1,0) : {x:1,y:1,z:1,w:0};
  const c=st.carthage={
    meta,traps:meta.traps||{},clock:{value:0},unlocked:{value:false},offset:0,
    mood:{value:moodVec},dissolveFront:{value:-1},cinematicRooms:null,
    celestialInterface:{x:0,y:81.982,z:-79,kind:"CELESTIAL_INTERFACE",roomName:"08_Celestial_Interface"},
  };
  st.mapRadius=86;
  st.killY=-47;
  st.towerY=13.94;
  const baseTower = typeof makeTowerSite==="function"
    ? makeTowerSite({x:-14.5,y:13.94,z:-60},LY_TOWER_TYPES.TOWER,false)
    : Object.defineProperty({x:-14.5,y:13.94,z:-60,activated:false},"towerType",{value:"TOWER",writable:false,enumerable:true,configurable:false});
  st.towers=[baseTower];
  if(assets.walls) st.carthageSolid=carthageSolids(assets,st.towers[0]);
  st.spawnPads=[[-4,13],[4,13],[-7,10],[7,10],[0,16]].map(([x,z])=>({x,y:6,z,yaw:Math.atan2(x,z+21),pitch:-.06}));
  st.monSpawns=[[-13,-10],[13,-10],[-9,-15],[9,-15],[-16,3],[16,3],[-6,-16],[6,-16]];
  st.pickups=[[-15,7],[15,7],[-16,-4],[0,-13],[16,-4]].map(([x,z],id)=>({x,z,y:6,kind:id,id,cd:0}));
  // Each pair is bidirectional. The last pair is the original Z38 lift and upper hatch.
  st.transfers=[[-10,6,-8],[0,-32,21],[10,6,-8],[13,27.812,31],[0,38,-48],[0,81.982,-52.3]];
  c.labels=["Visit Core balcony","Return to Arena","Visit Skid hangar","Return to Arena","Ascend to Interface","Descend to Core Zone"];
  const surface=(poly,yAt)=>{
    const x=poly.map(p=>p[0]),z=poly.map(p=>p[1]);
    st.terrainPolys.push({poly,minX:Math.min(...x),maxX:Math.max(...x),minZ:Math.min(...z),maxZ:Math.max(...z),yAt});
  };
  const deck=(a,b,d,e,y,fn)=>surface([[a,d],[b,d],[b,e],[a,e]],fn||(()=>y));
  function disk(x,y,z,r) {
    surface(Array.from({length:64},(_,i)=>[x+r*Math.cos(i*Math.PI/32),z+r*Math.sin(i*Math.PI/32)]),()=>y);
  }
  disk(0,6,0,22.03);
  deck(-2.5,2.5,-22.41,-21.6,6);
  for(const bounds of meta.decks) deck(...bounds);
  disk(-14.5,13.94,-60,4.15);
  deck(15.98,31.9,-54.5,-37.5,26);
  c.lift={kind:"plat",minX:-3.1,maxX:3.1,minZ:-50.575,maxZ:-45.425,minY:36.8,maxY:38};
  st.colliders.push(c.lift);
  deck(-2.8,2.8,-51.56,-50.575,81.982);
  // Follow the chamfered terrace outline, including the two narrow shoulders.
  surface([[-3.29,-51.56],[3.29,-51.56],[3.29,-62.5],[5.92,-62.5],[8.35,-64.95],
    [8.35,-77.45],[5.76,-80.04],[-5.76,-80.04],[-8.35,-77.45],[-8.35,-64.95],
    [-5.92,-62.5],[-3.29,-62.5]],()=>81.982);
  deck(-3.64,3.64,9.7,28,-32);
  deck(-21.7,21.7,28.5,63.8,12.4);
  deck(-18.8,18.8,29.49,32.91,27.812);
  for(const side of [-1,1]) deck(side*14.6,side*19.17,32.89,60.68,27.812);
  // A half-riser above the ramp follows the centres of the modeled tread tops.
  const ramp=(a,b,d,e,low,high,fn)=>deck(a,b,d,e,low,(x,z)=>{
    // Ease up over the last coping so the leading edge of the rounded foot
    // clears the landing, even at a slow walk on the steepest stairs.
    const y=fn(x,z);
    return clamp(y+.12+.16*carthageEase((y-high+.95)/.5),low,high);
  });
  ramp(-2.27,2.27,-34,-22.4,6,14,(x,z)=>6+(-z-22.4)*8/11.6);
  ramp(8.52,11.48,-58,-50,14,20,(x,z)=>14+(-z-50)*.75);
  ramp(0,8,-60.98,-58.02,20,26,x=>26-x*.75);
  ramp(3.52,6.48,-50.5,-42.5,26,32,(x,z)=>26+(z+50.5)*.75);
  ramp(7,13.5,-42.48,-39.52,32,38,x=>32+(x-7)*6/6.5);
  ramp(-.22,2.52,-57.48,-50,14,20.6,(x,z)=>14+(-z-50)*6.6/7.48);
  ramp(-6.75,-4.03,-57.48,-51,20.6,26,(x,z)=>20.6+(z+57.48)*5.4/6.48);
  for(const [name,t] of Object.entries(c.traps)) {
    if(!t.offsets?.length) {console.warn("[Sector 5] Missing trap samples: "+name);t.offsets=Array(120).fill(0);}
    t.parts=[];
    const n=Number(name.slice(-2));
    t.bridge=n<=4||n===11||n===12;
    t.box={kind:t.bridge?"plat":"moving",trap:true,axis:t.axis};
    st.colliders.push(t.box);
  }
  if(st.webgl) installCarthageArt(st,assets);
  updateCarthage(st,0);
}

function updateCarthage(st,seconds) {
  const c=st.carthage;
  if(c.syncTarget!=null) {
    const drift=c.syncTarget-c.offset;
    c.offset+=Math.abs(drift)>.45?drift:Math.max(-.004,Math.min(.004,drift));
  }
  const t=Math.max(0,seconds+c.offset);
  c.clock.value=t;
  if(c.grid) c.grid.rotation.y=2*Math.PI*Math.min(1,(t%5)*24/119);
  if(st.towerMesh) st.towerMesh.auraMat.uniforms.uTime.value=t;
  // Use the local monotonic clock for one-shot effects. Network correction only
  // shifts the repeating animation, never a passenger or a switch in progress.
  if(c.unlocked.value && c.keyAt==null) {
    c.keyAt=c.time??seconds;
    for(const trap of Object.values(c.traps)) trap.parkFrom=trap.d||0;
  }
  c.time=seconds;
  const timed=st.sector5, trapsMoving=timed?!!timed.timerRunning:true;
  const trapClock=timed && trapsMoving?timed.trapTime(seconds):t;
  const frame=(trapClock*24)%120;
  const i=Math.floor(frame);
  for(const trap of Object.values(c.traps)) {
    const {lo,hi,axis,box,offsets}=trap;
    const d=c.unlocked.value ? lerp(trap.parkFrom??offsets[0],offsets[0],carthageEase((seconds-c.keyAt)/.65))
      : trapsMoving?lerp(offsets[i],offsets[(i+1)%120],frame-i):offsets[0];
    trap.delta=trap.d==null?0:d-trap.d;
    trap.d=d;
    for(const {obj,base} of trap.parts) obj.position.setComponent(axis,base.getComponent(axis)+d);
    const dx=axis===0?d:0,dy=axis===1?d:0,dz=axis===2?d:0;
    Object.assign(box,{minX:lo[0]+dx,maxX:hi[0]+dx,minY:lo[1]+dy,maxY:hi[1]+dy,
      minZ:lo[2]+dz,maxZ:hi[2]+dz});
  }
  // Key activation stops the cycle immediately, but the geometry and
  // colliders still slide to the parked pose. Expose the settled state.
  c.trapsLocked=!!c.unlocked.value && Object.values(c.traps).every(trap=>
    Math.abs(trap.d-trap.offsets[0])<1e-7 && Math.abs(trap.delta)<1e-7);
  if(st.warriors && !st.travel?.locked) {
    const actors=missionEntities(st);
    updateCarthageTrips(st,actors);
    if(!st.matchOver && !c.unlocked.value && trapsMoving) carthageTrapHits(st,actors);
    if(c.pads) animateCarthageEffects(st);
  }
}

function carthageEase(t) {
  const x=clamp(t,0,1);
  return x*x*(3-2*x);
}

// Check moving faces once per simulation tick, independently of the number of
// capsule solver iterations, ray casts, AI clearance tests or render frames.
function carthageTrapHits(st,actors) {
  const c=st.carthage;
  for(const w of actors) {
    if(!w.alive || w.gone || w.inTower || w.carthageTrip || w.virtT>0 || w.protectT>0 ||
        w.y<10 || w.y>31 || w.z> -35 || w.z< -59 || w.trapSafeUntil>c.time) continue;
    const local=!st.spec && w===st.warriors[st.meSeat] && !missionControlsWarrior(st,w);
    if(!local && !(st.isHost && (w.corrupt || st.allyAelita===w))) continue;
    for(const {box:b,delta,axis,bridge} of Object.values(c.traps)) {
      if(Math.abs(delta)<.00001) continue;
      let hit=false;
      visitActorBodies(w,(dx,dy,dz,r,h)=>{
        const x=w.x+dx,y=w.y+dy,z=w.z+dz;
        if(!w.vehicleT) {r+=.08;h+=.08;}
        if(bridge && y>=b.maxY-.25) return;
        // Sweep the leading face from its previous position, ignoring receding faces.
        const lo=[b.minX,b.minY,b.minZ],hi=[b.maxX,b.maxY,b.maxZ];
        const a=[x-r,y,z-r],end=[x+r,y+h,z+r];
        if(delta>0) lo[axis]=hi[axis]-delta;
        else hi[axis]=lo[axis]-delta;
        if(a.every((v,i)=>v<hi[i] && end[i]>lo[i])) hit=true;
      });
      if(!hit) continue;
      const damage=axis===1?30:20;
      if(local) hurtLocalWarrior(st,damage,254);
      else if(w.corrupt) damageCaptive(st,w,damage,254);
      else damageAIAlly(st,damage);
      // The two halves of one crusher must not deal damage twice.
      w.trapSafeUntil=c.time+1;
      break;
    }
  }
}

function carthageContacts(st,p,r,h) {
  const {coords,levels}=st.carthageSolid;
  const minX=Math.floor((p.x-r)/8),maxX=Math.floor((p.x+r)/8);
  const minZ=Math.floor((p.z-r)/8),maxZ=Math.floor((p.z+r)/8);
  const minY=Math.floor(p.y/4),maxY=Math.floor((p.y+h)/4);
  for(let x=minX;x<=maxX;x++) for(let z=minZ;z<=maxZ;z++) {
    const column=levels.get(x+","+z);
    if(!column) continue;
    for(let y=minY;y<=maxY;y++) {
      const faces=column.get(y);
      if(faces) for(const i of faces) triangleContact(p,r,h,coords,i);
    }
  }
  // Closest point on the upright capsule axis to the outer Core shield.
  const dy=clamp(-28,p.y+r,p.y+Math.max(r,h-r))+28;
  const dist=Math.hypot(p.x,dy,p.z);
  const shield=st.carthage.coreRadius??6.8;
  if(dist<shield+r) {
    const scale=(shield+r-dist)/(dist||1);
    p.x+=p.x*scale;p.y+=dy*scale;p.z+=dist?p.z*scale:shield+r;
  }
  for(const b of st.colliders) {
    if(p.y>=b.maxY||p.y+h<=b.minY||p.x+r<=b.minX||p.x-r>=b.maxX||p.z+r<=b.minZ||p.z-r>=b.maxZ) continue;
    if(b.kind==="plat" && p.y>=b.maxY-.25) {p.y=b.maxY;continue;}
    let left=b.minX-r,right=b.maxX+r,front=b.minZ-r,back=b.maxZ+r;
    if(b.kind==="moving") {
      // Merge the exclusion intervals of adjacent low presses or paired walls
      // when the gap is narrower than the body. Exit by the nearest free face.
      let changed;
      do {
        changed=false;
        for(const n of st.colliders) {
          if(n===b || n.kind!=="moving" || n.axis!==b.axis || p.y>=n.maxY || p.y+h<=n.minY) continue;
          if(n.minX-r>=right || n.maxX+r<=left || n.minZ-r>=back || n.maxZ+r<=front) continue;
          if(n.minX-r<left) {left=n.minX-r;changed=true;}
          if(n.maxX+r>right) {right=n.maxX+r;changed=true;}
          if(n.minZ-r<front) {front=n.minZ-r;changed=true;}
          if(n.maxZ+r>back) {back=n.maxZ+r;changed=true;}
        }
      } while(changed);
    }
    const x=(p.x<(left+right)/2?left:right)-p.x;
    const z=(p.z<(front+back)/2?front:back)-p.z;
    const down=p.y+h-b.minY,up=b.maxY-p.y;
    const side=Math.min(Math.abs(x),Math.abs(z));
    if(up<side && up<=down) p.y=b.maxY;
    else if(down<side && (b.kind==="plat" || (groundHeightAt(st,p.x,p.y,p.z,0,true)??-Infinity)<=b.minY-h)) p.y=b.minY-h;
    else if(Math.abs(x)<Math.abs(z)) p.x+=x;
    else p.z+=z;
  }
}

function carthageLink(st,w) {
  return st.transfers.findIndex(([x,y,z],i)=>Math.hypot(w.x-x,w.z-z)<2 && Math.abs(w.y-y)<2 &&
    (i<4 || (!st.carthage.rider && (i===5 || (st.carthage.lift.maxY===38 && (!st.travel || st.travel.canAscend))))));
}

function startCarthageTrip(st,w,i) {
  const c=st.carthage;
  if(i===4 && st.travel && st.mode===1) return false; // The host boards the whole party together.
  if(i<0 || w.carthageTrip || (i>=4 && c.rider)) return false;
  const trip=w.carthageTrip={i,start:c.time,from:[w.x,w.y,w.z]};
  w.vx=w.vy=w.vz=w.aiSpeed=0;
  w.grounded=true;
  w.flags=(w.flags|FLAG_GROUNDED)&~FLAG_ATTACK;
  if(i>=4) {
    c.rider=w;
    trip.carY=c.lift.maxY;
    trip.wait=i===5?(81.982-trip.carY)/21:0;
    w.yaw=0;w.pitch=0;
  } else if(c.pads) {
    c.pads[i].pulseAt=c.time;
    c.pads[i^1].pulseAt=c.time+.46;
  }
  return true;
}

// Remote players already send their positions. Use the same landing pair and
// shaft centre to replay the effect without a second network event or clock.
function carthageReplica(st,w,start) {
  const c=st.carthage;
  if(w.inTower || !w.alive || w.gone) return false;
  if(c.pads && Math.abs(w.y-start.y)>16) {
    const to=carthageLink(st,w);
    if(to>=0 && to<4 && carthageLink(st,start)===(to^1)) {
      c.pads[to^1].pulseAt=c.time-.32;
      c.pads[to].pulseAt=c.time;
    }
  }
  if(!c.rider && w.grounded && Math.abs(w.x)<.1 && Math.abs(w.z+48)<.1 && w.y>=38 && w.y<=82) {
    setCarthageLift(c,clamp(w.y,38,81.982));
    c.returnAt=null;
    return true;
  }
  return false;
}

function setCarthageLift(c,y) {
  c.lift.maxY=y;c.lift.minY=y-1.2;
  for(const {obj,base} of c.liftParts||[]) obj.position.y=base+y-38;
  if(c.pads) c.pads[4].group.position.y=y+.065;
}

function updateCarthageTrips(st,actors) {
  const c=st.carthage;
  if(c.rider && (!c.rider.carthageTrip || !actors.includes(c.rider))) c.rider=null;
  for(const w of actors) {
    const trip=w.carthageTrip;
    if(!trip) continue;
    if(!w.alive || w.gone || w.inTower) {
      if(c.rider===w) c.rider=null;
      w.carthageTrip=null;continue;
    }
    const {i,from,wait,carY}=trip,age=c.time-trip.start;
    const dest=st.transfers[i^1];
    if(i<4) {
      // Discontinuous change of rooms only at the peak of the scan.
      trip.hover=.38*Math.sin(Math.PI*clamp(age/1.12,0,1))**2;
      if(age<.56) {
        const k=carthageEase(age/.52);
        w.x=lerp(from[0],st.transfers[i][0],k);
        w.z=lerp(from[2],st.transfers[i][2],k);
        continue;
      }
      [w.x,w.y,w.z]=dest;w.yaw=i===2?Math.PI:0;w.pitch=0;
      if(age<1.12) continue;
    } else {
      const up=i===4,board=up?.36:.65,travel=2.8;
      const t=age-wait;
      if(t<0) {
        setCarthageLift(c,lerp(carY,81.982,carthageEase(age/wait)));
        continue;
      }
      const enter=carthageEase(t/board),ride=carthageEase((t-board)/travel);
      const exit=carthageEase((t-board-travel)/.65);
      setCarthageLift(c,up?lerp(38,81.982,ride):lerp(81.982,38,ride));
      w.x=lerp(from[0],0,enter);
      w.z=lerp(from[2],-48,enter)-(up?4.3*exit:0);
      w.y=c.lift.maxY;
      if(t<board+travel+(up?.65:.12)) continue;
      c.rider=null;
      if(!up) {
        w.yaw=-Math.PI/2;
        if(st.travel) st.travel.holdBoard=true;
      }
    }
    [w.x,w.y,w.z]=dest;
    w.carthageTrip=null;
    resolveActorMotion(st,w,actorPosition(w));
  }
  // An unoccupied car returns to the lower walkway. A downward request can
  // recall it from any height.
  if(!c.rider) {
    const occupant=actors.find(w=>w.alive && !w.inTower && !w.gone && Math.abs(w.x)<2.9 &&
      Math.abs(w.z+48)<2.55 && Math.abs(w.y-c.lift.maxY)<.15);
    if(occupant) c.returnAt=null;
    else if(c.lift.maxY>38) {
      if(c.returnAt==null) {c.returnAt=c.time+1;c.returnY=c.lift.maxY;}
      setCarthageLift(c,lerp(c.returnY,38,carthageEase((c.time-c.returnAt)/2.4)));
    }
  } else c.returnAt=null;
}

function atCelestialInterface(st,w) {
  const ci=st?.carthage?.celestialInterface;
  if(!ci || !w) return false;
  return Math.hypot(w.x-ci.x,w.z-ci.z)<4.5 && Math.abs((w.y??ci.y)-ci.y)<3.5;
}

function atCarthageKey(w) {
  return Math.abs(w.y-26)<2 && Math.hypot(w.x-28.26,w.z+46)<3.5;
}

// A graph in metres, including level changes. A 2D height field loses the walkways
// directly beneath the lift and the balcony below the Arena.
function carthageGraph(st) {
  const nodes=[],edges=[];
  const point=([x,y,z])=>({x,y,z});
  function link(a,b,transfer=false) {
    const d=transfer?1:Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
    edges[a.id].push({other:b,d,transfer});
    edges[b.id].push({other:a,d,transfer});
  }
  function chain(...points) {
    let prev;
    for(const coords of points) {
      let n=nodes.find(p=>p.x===coords[0]&&p.y===coords[1]&&p.z===coords[2]);
      if(!n){n={...point(coords),id:nodes.length};nodes.push(n);edges.push([]);}
      if(prev) link(prev,n);
      prev=n;
    }
    return prev;
  }
  const arena=[0,6,-10],lower=[0,14,-48],junction=[-2,26,-52],upper=[5,26,-52];
  chain([0,6,11],[0,6,0],arena,[0,6,-21],[0,6,-22.4],[0,14,-34],[0,14,-38],[0,14,-46.5],lower,
    [-14.5,14,-48],[-14.5,14,-54.15]);
  chain(lower,[10,14,-48],[10,14,-50],[10,20,-58],[10,20,-59.5],[8,20,-59.5],[0,26,-59.5],[-2,26,-59.5],junction);
  chain(lower,[1,14,-50],[1,20.6,-57.48],[1,20.6,-59],[-5.4,20.6,-59],[-5.4,20.6,-57.48],
    [-5.4,26,-51],[-5.4,26,-49.5],[-2,26,-49.5],junction);
  chain(junction,upper,[11,26,-52],[11,26,-46],[17,26,-46],[26,26,-46]);
  chain(upper,[5,26,-50.5],[5,32,-42.5],[5,32,-41],[7,32,-41],[13.5,38,-41],[15,38,-41],[15,38,-48],st.transfers[4]);
  chain(st.transfers[4],[-18,38,-48],[-18,38,-37]);
  chain(st.transfers[5],[0,81.982,-62],[0,81.982,-73.15]);
  for(let i=0;i<6;i+=2) link(chain(st.transfers[i]),chain(st.transfers[i+1]),true);
  chain(st.transfers[0],arena,st.transfers[2]);
  chain(st.transfers[1],[0,-32,11]);
  chain([16,27.812,58],[16,27.812,31],st.transfers[3],[-16,27.812,31],[-16,27.812,58]);
  return {layered:true,nodes,edges};
}

function carthagePath(graph,from,to) {
  const {nodes,edges}=graph;
  const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
  const nearest=p=>nodes.reduce((best,n)=>dist(n,p)<dist(best,p)?n:best);
  const start=nearest(from),end=nearest(to);
  if(dist(end,to)>18||dist(start,from)>18) return null;
  const left=new Set(nodes),cost=nodes.map(()=>Infinity),parents=[];
  cost[start.id]=0;
  while(left.size) {
    const node=[...left].reduce((a,b)=>cost[a.id]<cost[b.id]?a:b);
    if(!Number.isFinite(cost[node.id])) return null;
    if(node===end) break;
    left.delete(node);
    for(const {other,d,transfer} of edges[node.id]) {
      if(cost[other.id]>cost[node.id]+d) {
        cost[other.id]=cost[node.id]+d;
        parents[other.id]={node,transfer};
      }
    }
  }
  const points=[{x:to.x,y:to.y,z:to.z}];
  let n=end;
  while(n!==start) {
    const {node,transfer}=parents[n.id];
    if(transfer) points.unshift({...node,transfer:{x:n.x,y:n.y,z:n.z}});
    else if(dist(n,points[0])>.05) points.unshift(n);
    n=node;
  }
  if(dist(start,points[0])>.05 && dist(start,from)>.5) points.unshift(start);
  return {points,length:dist(from,start)+cost[end.id]+dist(end,to)};
}

function carthageShot(camera,frame) {
  camera.position.fromArray(frame);
  camera.quaternion.fromArray(frame,3).normalize();
  camera.fov=360/Math.PI*Math.atan(Math.tan(frame[7]/2)/camera.aspect);
  camera.updateProjectionMatrix();
}

// Play before a match, so the tour cannot leave a warrior exposed in a live session.
async function previewCarthage() {
  const dialog=document.createElement("dialog");
  dialog.className="carthage-tour";
  dialog.setAttribute("aria-label","Carthage · Sector 5");
  dialog.innerHTML=`<canvas></canvas><div><span role="status">Loading Carthage…</span><button type="button">Skip</button></div>`;
  document.body.append(dialog);
  dialog.showModal();
  const button=dialog.querySelector("button"), status=dialog.querySelector("span");
  const st={webgl:true,mode:1,terrainPolys:[],colliders:[],disposables:[]};
  let raf,assets;
  button.onclick=()=>dialog.close();
  dialog.onclose=()=>{
    cancelAnimationFrame(raf);
    for(const obj of st.disposables) obj.dispose();
    if(st.scene) disposeLyokoObject(st.scene);
    else if(assets) releaseCarthageAssets(assets);
    st.renderer?.dispose();
    dialog.remove();
  };
  try {
    assets=await loadCarthageAssets(true,true);
    if(!dialog.open) {releaseCarthageAssets(assets);return;}
    const canvas=dialog.querySelector("canvas");
    st.renderer=new THREE.WebGLRenderer({canvas,antialias:true});
    const width=Math.max(480,Math.min(1440,Math.round(canvas.clientWidth*devicePixelRatio)));
    st.renderer.setSize(width,Math.round(width*9/16),false);
    st.scene=new THREE.Scene();
    st.exterior=new THREE.Group();
    st.scene.add(st.exterior);
    st.cam=new THREE.PerspectiveCamera(50,16/9,.15,1000);
    buildCarthageScene(st,assets);
    const select=document.createElement("select");
    select.setAttribute("aria-label","Carthage viewpoint");
    select.add(new Option("20-second tour",""));
    for(const [id,label] of Object.entries({Cam_Hero_Exterior:"Exterior",Cam_Arena:"Arena",
      Cam_CoreZone_Chasm:"Core Zone",Cam_Key_Room:"Key Room",Cam_Core_Chamber:"Core Chamber",
      Cam_Interface_Dome:"Interface",Cam_Skid_Hangar:"Hangar"})) select.add(new Option(label,id));
    status.before(select);
    select.onchange=()=>{
      const still=!!select.value;
      button.textContent=still?"Close":"Skip";
      canvas.classList.toggle("still",still);
      st.cam.aspect=still?4/3:16/9;
      st.renderer.setSize(still?Math.round(width*.75):width,Math.round(width*9/16),false);
      start=undefined;
    };
    const labels=["Celestial Dome","Arena","Core Zone","Key Room","Core Chamber","Skidbladnir Hangar"];
    let start;
    function tick(now) {
      start??=now;
      const time=(now-start)/1000;
      const still=assets.meta.cameras[select.value];
      if(!still && time>=20) {dialog.close();return;}
      const i=Math.floor(time*24);
      const camera=st.cam;
      carthageShot(camera,still||assets.frames[i]);
      updateCarthage(st,time);
      drawCarthage(st);
      status.textContent=still?"Live · Sector 5":labels[[95,175,266,285,385,480].findIndex(end=>i<end)]+" · "+Math.ceil(20-time)+"s";
      raf=requestAnimationFrame(tick);
    }
    // Compile the room shaders before starting the 20-second clock.
    carthageShot(st.cam,assets.frames[0]);
    if(st.renderer.compileAsync && st.renderer.extensions.has("KHR_parallel_shader_compile")) await st.renderer.compileAsync(st.scene,st.cam);
    else st.renderer.compile(st.scene,st.cam);
    if(!dialog.open) return;
    drawCarthage(st);
    raf=requestAnimationFrame(tick);
  } catch(error) {
    if(!dialog.open) return;
    console.warn("Carthage tour unavailable",error);
    status.textContent="Tour unavailable. Check local model files and WebGL.";
    button.textContent="Close";
  }
}

// Wait on the fixed deck for a complete crossing window. The switch parks all
// fourteen animated parts at sample zero, including the two retractable spans.
function waitForCarthageBridge(st,w,goal) {
  if(!goal || !w.grounded || st.carthage.unlocked.value) return false;
  const t=st.carthage.clock.value%5;
  const entry=Math.abs(w.y-14)<.15 && Math.abs(w.x)<2.4;
  const forward=entry && w.z< -35.25 && w.z> -36.6 && goal.z< -37;
  const back=entry && w.z> -48 && w.z< -46.1 && goal.z> -46;
  if(forward||back) return t<2.88 || t>3.38;
  const mid=Math.abs(w.y-26)<.16 && Math.abs(w.z+52)<1.6;
  const east=mid && w.x<-.4 && w.x>=-2.7 && goal.x>3;
  const west=mid && w.x>3.9 && w.x<6.2 && goal.x<0;
  return (east||west) && t>1 && t<4.45;
}

function carthageRecovery(w) {
  if(w.z< -33 && w.y<12.5 && w.y>0) return [0,14,-35];
  if(w.z>28 && w.y<17 && w.y>10) return [13,27.812,31];
  if(w.y< -33 && w.y> -47 && Math.abs(w.z)<28) return [0,-32,21];
  return null;
}
