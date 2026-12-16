// Local +Z is the nose. Deck and saddle heights are measured from the hover plane.
function buildVehicleModel(kind, grad, scale = 1) {
  const T = THREE, vehicle = new T.Group();
  vehicle.scale.setScalar(scale);
  if (kind === 4) { makeMantaMount(vehicle); return vehicle; }
  if (kind === 0) {
    const st = LYOKO.state;
    if (!st) return vehicle;
    st.boardAsset ??= loadWorldObject("overboard").then(board => {
      const bounds = new T.Box3().setFromObject(board, true);
      const factor = 1.85 / (bounds.max.z - bounds.min.z);
      const origin = bounds.getCenter(new T.Vector3());
      board.scale.multiplyScalar(factor);
      const mount = new T.Group();
      board.position.sub(new T.Vector3(origin.x, bounds.min.y, origin.z).multiplyScalar(factor));
      mount.add(board);
      st.vehicleParts??=new WeakSet();
      board.traverse(o=>{if(o.isMesh) st.vehicleParts.add(o.geometry);});
      mount.position.y = .13;
      return mount;
    });
    st.boardAsset.then(board => {
      if (LYOKO.state === st) vehicle.add(board.clone());
      else disposeLyokoObject(board);
    }).catch(error => console.error("Overboard model", error));
    return vehicle;
  }
  const paint = color => new T.MeshStandardMaterial({ color, roughness: .62, metalness: .12 });
  const charcoal = paint(0x34352d), black = paint(0x171c20), olive = paint(0x575846);
  const ivory = paint(0xe5e1ad), lilac = paint(0xb7bdde), edge = paint(0x45445d);
  function oval(name, x, y, z, sx, sy, sz, material) {
    const mesh = new T.Mesh(new T.SphereGeometry(1, 32, 20), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    vehicle.add(mesh);
    return mesh;
  }
  function strut(a, b, radius, material) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b), dir = end.clone().sub(start);
    const bar = new T.Mesh(new T.CylinderGeometry(radius, radius, dir.length(), 10), material);
    bar.position.copy(start).lerp(end, .5);
    bar.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    vehicle.add(bar);
  }
  if (kind === 1) {
    // Octagonal cross-sections keep the front cowl and swept tail angular.
    function fairing(name,sections,material) {
      const points=[],faces=[];
      for(const [z,width,top,bottom] of sections) {
        const bevel=(top-bottom)*.22;
        for(const [x,y] of [[-.68*width,top],[.68*width,top],[width,top-bevel],
            [width,bottom+bevel],[.7*width,bottom],[-.7*width,bottom],
            [-width,bottom+bevel],[-width,top-bevel]]) points.push(x,y,z);
      }
      for(let i=0;i<sections.length-1;i++) for(let k=0;k<8;k++) {
        const a=i*8+k,b=i*8+(k+1)%8;
        faces.push(a,a+8,b,b,a+8,b+8);
      }
      const end=(sections.length-1)*8;
      for(let k=1;k<7;k++) faces.push(0,k,k+1,end,end+k+1,end+k);
      const geo=new T.BufferGeometry();
      geo.setAttribute("position",new T.Float32BufferAttribute(points,3));
      geo.setIndex(faces);
      const flat=geo.toNonIndexed();flat.computeVertexNormals();geo.dispose();
      const mesh=new T.Mesh(flat,material);mesh.name=name;vehicle.add(mesh);
    }
    const wheel = new T.Mesh(new T.TorusGeometry(.40, .115, 16, 48), black);
    wheel.name = "Single drive wheel";
    wheel.position.set(0, .55, .05); wheel.rotation.y = Math.PI / 2;
    vehicle.add(wheel);vehicle.userData.wheel=wheel;
    const tread=new T.SphereGeometry(.031,8,6);
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6,mark=new T.Mesh(tread,charcoal);
      mark.position.set(.50*Math.cos(a),.50*Math.sin(a),0);wheel.add(mark);
    }
    for (const side of [-1, 1]) {
      const disc = new T.Mesh(new T.CylinderGeometry(.38, .38, .06, 48), olive);
      disc.rotation.z = Math.PI/2; disc.position.set(side*.095, .55, .05); vehicle.add(disc);
      oval("Axle",side*.14,.55,.05,.05,.15,.15,charcoal);
      strut([side*.19,.57,.04],[side*.18,.96,.56],.045,charcoal);
      strut([side*.17,.7,-.12],[side*.32,.47,-.19],.045,olive);
      strut([side*.12,1.02,.37],[side*.36,1.12,.33],.035,black);
    }
    fairing("Engine fairing",[[-.32,.17,.88,.63],[.10,.29,1.04,.58],[.36,.34,1.18,.49],
      [.72,.32,1.02,.51],[.99,.25,.84,.62]],charcoal);
    fairing("Instrument cowl",[[.24,.10,1.28,1.12],[.36,.15,1.28,1.07],[.49,.16,1.12,1.06]],olive);
    oval("Saddle",0,.86,-.30,.205,.115,.39,black);
    fairing("Swept tail",[[-1.25,.075,1.18,1.15],[-.93,.19,1.03,.84],[-.55,.23,.94,.68],[-.22,.22,.87,.70]],olive);
    oval("Pale tail insert",0,.99,-.87,.115,.035,.26,ivory).rotation.x=.36;
    const green=new T.MeshBasicMaterial({color:0x20ba86}),rearLight=paint(0x9c302e);
    for(let row=0;row<3;row++) {
      const y=.66+row*.067,half=.18+row*.016;
      strut([-half,y,1.004],[half,y,1.004],.014,green);
      for(const side of [-1,1]) strut([side*half,y,1.004],[side*.307,y+.052,.80],.015,green);
    }
    for(const side of [-1,1]) {
      oval("Running light",side*.315,.65,.64,.033,.116,.085,rearLight);
      strut([side*.22,.84,-.81],[side*.28,.70,-.36],.012,green);
    }
    return vehicle;
  }
  // Yumi stands on a broad circular platter, holding the raised control sail.
  oval("Overwing deck rim",0,.19,0,.75,.115,1.17,edge);
  oval("Standing deck",0,.245,0,.72,.095,1.13,lilac);
  const ring = new T.Mesh(new T.TorusGeometry(.30,.021,8,40),edge);
  ring.rotation.x=-Math.PI/2; ring.position.set(0,.34,-.17); vehicle.add(ring);
  const stations = [
    [.30,.22,.96,.52],[.42,.23,1.01,.42],[.66,.20,.91,.33],
    [.88,.15,.70,.27],[1.05,.105,.53,.24],[1.14,.065,.36,.23]
  ];
  const positions=[], indices=[];
  for (const [y,width,front,back] of stations) for (let k=0;k<20;k++) {
    const a=k*Math.PI/10;
    positions.push(width*Math.sin(a),y,(front+back)/2+(front-back)*Math.cos(a)/2);
  }
  for(let j=0;j<stations.length-1;j++) for(let k=0;k<20;k++) {
    const a=j*20+k,b=j*20+(k+1)%20;
    indices.push(a,b,a+20,b,b+20,a+20);
  }
  const geo=new T.BufferGeometry(); geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  const sail=new T.Mesh(geo,lilac); sail.name="Curved control sail"; sail.material.side=T.DoubleSide; vehicle.add(sail);
  oval("Nose light",0,.36,1.02,.12,.09,.035,new T.MeshBasicMaterial({color:0xf14a40}));
  strut([-.34,1.17,.40],[.34,1.17,.40],.038,edge);
  strut([0,1.12,.30],[0,1.17,.40],.045,lilac);
  for (const side of [-1,1]) strut([side*.48,.28,.59],[side*.15,.52,.65],.028,edge);
  return vehicle;
}

// An owned hull uses the same pickup slot at its spawn, in use, and parked.
function vehiclePickupSpace(w) { return w?.inTower ? 1+(w.towerIndex||0) : 0; }
function vehiclePickupNear(pk,w) {
  return (pk.space||0)===vehiclePickupSpace(w) &&
    Math.hypot(w.x-pk.x,w.z-pk.z)<1.8 && Math.abs(w.y-pk.y)<1.8;
}
function vehicleIsMounted(st,kind) {
  const mounted=w=>w?.alive && !w.gone && w.vehicleT && OWN_VEHICLE[w.charId]===kind;
  return st.warriors.some(mounted) || (st.orphans||[]).some(mounted);
}
function parkedVehicleVisible(st,pk) { return pk.cd<=0 && !vehicleIsMounted(st,pk.kind); }

function setParkedVehicle(pk,x,y,z,yaw,space,hp,ownerSeat) {
  Object.assign(pk,{x,y,z,yaw,space,hp,ownerSeat,cd:0,parked:true});
}

function resetVehiclePickup(st,w) {
  const pk=st.pickups.find(p=>p.kind===OWN_VEHICLE[w.charId]);
  if(pk?.home) Object.assign(pk,pk.home,{parked:false,waitForOwnerExit:false,hp:0,space:0,cd:14,ownerSeat:null});
}

// Reuse the standard 12-byte pickup event: bit 7 marks parking, bits 3–5
// identify the sector and bit 6 identifies the Way Tower's separate scene.
function parkedVehicleEvent(st,pk,seat) {
  const phase=((pk.yaw/(2*Math.PI))%1+1)%1;
  return {k:"pickup",a:pk.x,b:pk.y,c:pk.z,by:seat,tgt:Math.round(phase*256)&255,
    v1:128|(pk.space?64:0)|(st.sector<<3)|pk.id,v2:pk.kind};
}
function acceptParkedVehicleEvent(st,e,w,data) {
  const r=data.state;
  if (!st.worldReady || isTravelLocked(st) || e.by!==data.s || !w || r?.char_id!==w.charId ||
      OWN_VEHICLE[w.charId]!==e.v2 || (r.flags&FLAG_VEHICLE) || !(r.vehicle_hp>0) ||
      ((e.v1>>3)&7)!==st.sector || ![e.a,e.b,e.c].every(Number.isFinite)) return false;
  const pk=st.pickups.find(p=>p.id===(e.v1&7) && p.kind===e.v2);
  const space=(e.v1&64)?2:0; // the Way Tower is site 1
  if (!pk || (pk.parked && pk.ownerSeat!==e.by) || (space && !isWayTowerSite(st,1))) return false;
  setParkedVehicle(pk,e.a,e.b,e.c,e.tgt*2*Math.PI/256,space,r.vehicle_hp,e.by);
  return true;
}

// A tab reload keeps the locally owned hull, not a second copy of vehicles
// owned by peers. Fresh rounds and sector transitions have new pickup slots.
function vehicleParkingKey(st) { return "lyoko:parked:"+st.rid; }
function storeLocalVehicleParking(st,pk=null) {
  try {
    if(!pk) { sessionStorage.removeItem(vehicleParkingKey(st)); return; }
    const {x,y,z,yaw,space,hp,kind}=pk;
    sessionStorage.setItem(vehicleParkingKey(st),JSON.stringify({round:st.round,sector:st.sector,kind,x,y,z,yaw,space,hp}));
  } catch { /* private browsing, disabled storage, or test harness */ }
}
function restoreLocalVehicleParking(st,w) {
  if(!w || st.spec || w.vehicleT) return;
  let saved;
  try { saved=JSON.parse(sessionStorage.getItem(vehicleParkingKey(st))); } catch { return; }
  if(!saved || saved.round!==st.round || saved.sector!==st.sector ||
      saved.kind!==OWN_VEHICLE[w.charId] || ![saved.x,saved.y,saved.z,saved.yaw,saved.hp].every(Number.isFinite) ||
      saved.hp<=0 || saved.hp>VEHICLE_MAX_HP || ![0,2].includes(saved.space) ||
      (saved.space && !isWayTowerSite(st,1))) return;
  const pk=st.pickups.find(p=>p.kind===saved.kind);
  if(!pk) return;
  setParkedVehicle(pk,saved.x,saved.y,saved.z,saved.yaw,saved.space,saved.hp,w.seat);
  w.vehicleHp=pk.hp;
  pk.waitForOwnerExit=vehiclePickupNear(pk,w);
  pk.nextParkPost=0;
}
