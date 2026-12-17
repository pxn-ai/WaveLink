// Each surface coordinate uses the same transform as its source GLB.
const LY_MAP_FILES = ["forest", "desert", "ice", "mountain"];
const LY_SURFACE_SCALE = 3;
const LY_SURFACE_VISTA_SCALE = 8;
// Stay inside the wide-format signed position range. Geometry itself tops out
// at about 754 units from the origin; there is space to fly past its edges.
const LY_SURFACE_MOVE_LIMIT = 800;
const LY_INTERIOR_Y = 220;
const LY_LIFT_HEIGHT = 23;
const LY_ASSET_DIR = "/static/models/lyoko/";
const LY_TOWER_TYPES = Object.freeze({ TOWER: "TOWER", WAY_TOWER: "WAY_TOWER" });
const LY_TOWER_SMOKE = Object.freeze({
  ACTIVATED: 0xff2a3c,
  DEACTIVATED_TOWER: 0x2b8cff,
  WAY_TOWER: 0x00d4b4,
});

function isCelestialTowerMarker(site) {
  return !!(site && (site.kind==="CELESTIAL_INTERFACE" || site.isCelestialInterface ||
    site.roomName==="08_Celestial_Interface" || site.name==="08_Celestial_Interface"));
}

function getTowerType(site) {
  if(isCelestialTowerMarker(site)) return null;
  return site?.towerType === LY_TOWER_TYPES.WAY_TOWER ? LY_TOWER_TYPES.WAY_TOWER : LY_TOWER_TYPES.TOWER;
}

function isWayTowerSite(st, index = 0) {
  return !!(st && st.sector < 4 && !st.carthage && getTowerType(st.towers?.[index]) === LY_TOWER_TYPES.WAY_TOWER);
}

// Only the host's accepted Keep Exploring choice unlocks sector changes.
// Waiting/quiet missions and a just-finished defeat are not Free-Roam.
function canTravelBetweenLyokoSectors(st) {
  return !!(st?.mode===1 && st.freeRoam && !st.matchOver);
}

function makeTowerSite(site, towerType = LY_TOWER_TYPES.TOWER, activated = false) {
  const fixedType = towerType === LY_TOWER_TYPES.WAY_TOWER ? LY_TOWER_TYPES.WAY_TOWER : LY_TOWER_TYPES.TOWER;
  const out = { x: site.x, y: site.y, z: site.z, activated: !!activated };
  Object.defineProperty(out, "towerType", {
    value: fixedType,
    writable: false,
    enumerable: true,
    configurable: false,
  });
  return out;
}

function isTowerActivated(st, site, index = 0) {
  if (!st || !site || isCelestialTowerMarker(site)) return false;
  if (st.carthage) return !!site.activated;
  if (typeof site.activated === "boolean") return site.activated && !st.deactivated && !st.freeRoam;
  return st.mode === 1 && index === 0 && !st.deactivated && !st.freeRoam;
}

function towerSmokeHex(site, activated = false) {
  if (isCelestialTowerMarker(site)) return null;
  if (activated) return LY_TOWER_SMOKE.ACTIVATED;
  return getTowerType(site) === LY_TOWER_TYPES.WAY_TOWER
    ? LY_TOWER_SMOKE.WAY_TOWER
    : LY_TOWER_SMOKE.DEACTIVATED_TOWER;
}

function towerKindLabel(site) {
  if (isCelestialTowerMarker(site)) return "Celestial Interface";
  return getTowerType(site) === LY_TOWER_TYPES.WAY_TOWER ? "Way Tower" : "Tower";
}

function syncTowerSmokeColors(st) {
  if (!st?.towerArt?.length) return;
  for (let i = 0; i < st.towerArt.length; i++) {
    const art = st.towerArt[i];
    const site = art?.site || st.towers?.[i];
    if (!art?.auraMat?.uniforms?.uColor?.value || !site || isCelestialTowerMarker(site)) continue;
    const active = isTowerActivated(st, site, i);
    site.activated = active;
    art.auraMat.uniforms.uColor.value.setHex(towerSmokeHex(site, active));
  }
}

function indexLyokoTerrain(buffer, worldScale = 1) {
  const headerSize = new DataView(buffer).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerSize)));
  const source = new Int16Array(buffer, 4 + headerSize);
  // Collision, radar, and every authored map point share the render transform.
  // Keep the original centimetre assets; expand without re-quantizing their triangles.
  const data = worldScale === 1 ? source : Float32Array.from(source, v => v * worldScale);
  if (worldScale !== 1) {
    for (const key of ["scale", "radius", "kill", "seaY"]) {
      if (Number.isFinite(meta[key])) meta[key] *= worldScale;
    }
    for (const key of ["pads", "monsters", "pickups", "transfers"]) {
      meta[key] = meta[key].map(point => point.map(v => v * worldScale));
    }
  }
  const wallEnd=meta.wallCount==null ? data.length : (meta.floorCount+meta.wallCount)*9;
  const coords=data.subarray(0,meta.floorCount*9), walls=data.subarray(meta.floorCount*9,wallEnd);
  const hull=data.subarray(wallEnd);
  meta.top=-Infinity;
  for(let i=1;i<coords.length;i+=3) meta.top=Math.max(meta.top,coords[i]/100);
  return {meta,coords,walls,hull,hullCells:terrainCells(hull),cells:terrainCells(coords),wallCells:terrainCells(walls)};
}

function terrainCells(coords) {
  const cells = new Map();
  for (let i = 0; i < coords.length; i += 9) {
    const xs = [coords[i], coords[i+3], coords[i+6]], zs = [coords[i+2], coords[i+5], coords[i+8]];
    for (let x = Math.floor(Math.min(...xs)/800); x <= Math.floor(Math.max(...xs)/800); x++) {
      for (let z = Math.floor(Math.min(...zs)/800); z <= Math.floor(Math.max(...zs)/800); z++) {
        const key = x + "," + z;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(i);
      }
    }
  }
  return cells;
}

function surfaceHeight(terrain, x, y, z) {
  if (terrain.deletion?.deleted(x,z)) return null;
  const a = terrain.coords;
  const bucket = terrain.cells.get(Math.floor(x/8) + "," + Math.floor(z/8));
  let best = null;
  for (const i of bucket || []) {
    const bx=a[i+3]-a[i], bz=a[i+5]-a[i+2], cx=a[i+6]-a[i], cz=a[i+8]-a[i+2];
    const dx=x*100-a[i], dz=z*100-a[i+2], det=bx*cz-bz*cx;
    if (!det) continue;
    const u=(dx*cz-dz*cx)/det, v=(bx*dz-bz*dx)/det;
    if (u < -0.0001 || v < -0.0001 || u+v > 1.0001) continue;
    const h=(a[i+1]+u*(a[i+4]-a[i+1])+v*(a[i+7]-a[i+1]))/100;
    if (h <= y+0.65 && (best === null || h > best)) best=h;
  }
  return best;
}

// Intersect a finite displacement with actual steep faces. The bucket walk also
// handles a camera boom crossing a cell boundary. Coordinates in the asset are cm.
function sectorWallHit(terrain, from, to, floors=false) {
  const cells=floors?terrain.cells:terrain.wallCells;
  const a=floors?terrain.coords:terrain.walls, dx=to.x-from.x, dy=to.y-from.y, dz=to.z-from.z;
  let limit=1;
  for (let x=Math.floor(Math.min(from.x,to.x)/8);x<=Math.floor(Math.max(from.x,to.x)/8);x++) {
    for(let z=Math.floor(Math.min(from.z,to.z)/8);z<=Math.floor(Math.max(from.z,to.z)/8);z++) {
      for(const i of cells.get(x+","+z)||[]) {
        const ax=a[i]/100,ay=a[i+1]/100,az=a[i+2]/100;
        const ux=a[i+3]/100-ax,uy=a[i+4]/100-ay,uz=a[i+5]/100-az;
        const vx=a[i+6]/100-ax,vy=a[i+7]/100-ay,vz=a[i+8]/100-az;
        const px=dy*vz-dz*vy,py=dz*vx-dx*vz,pz=dx*vy-dy*vx;
        const det=ux*px+uy*py+uz*pz;
        if(Math.abs(det)<1e-6) continue;
        const sx=from.x-ax,sy=from.y-ay,sz=from.z-az;
        const u=(sx*px+sy*py+sz*pz)/det;
        if(u<0||u>1) continue;
        const qx=sy*uz-sz*uy,qy=sz*ux-sx*uz,qz=sx*uy-sy*ux;
        const v=(dx*qx+dy*qy+dz*qz)/det;
        if(v<0 || u+v>1) continue;
        const t=(vx*qx+vy*qy+vz*qz)/det;
        if(t>=0 && t<limit) limit=t;
      }
    }
  }
  return limit;
}

async function loadWorldObject(name) {
  const result = await new THREE.GLTFLoader().loadAsync(LY_ASSET_DIR + name + ".glb");
  return result.scene;
}

function sectorFootprint(st) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 384;
  const ctx = canvas.getContext("2d");
  const scale = 190/st.mapRadius;
  ctx.fillStyle = "#407b84";
  const a=st.terrain.coords;
  ctx.beginPath();
  for (let i=0; i<a.length; i+=9) {
    ctx.moveTo(192+a[i]*scale/100,192+a[i+2]*scale/100);
    ctx.lineTo(192+a[i+3]*scale/100,192+a[i+5]*scale/100);
    ctx.lineTo(192+a[i+6]*scale/100,192+a[i+8]*scale/100);
    ctx.closePath();
  }
  ctx.fill();
  return canvas;
}

async function openLyokoWorld(st, room, sector=st.sector) {
  const changing=sector!==st.sector;
  const slug = LY_MAP_FILES[sector];
  const is3D = st.webgl;
  const modern=sector===4 && typeof loadCarthageAssets==="function" &&
    new URLSearchParams(window.location?.search||"").get("carthage")!=="legacy";
  const carthage=modern ? await loadCarthageAssets(is3D).catch(error=>{
    if(changing) throw error;
    console.warn("Carthage assets unavailable, using the procedural sector",error);
    return null;
  }) : null;
  if(LYOKO.state!==st) {if(carthage) releaseCarthageAssets(carthage);return;}
  const terrainPromise = slug ? fetch(LY_ASSET_DIR + slug + ".terrain").then(async r => {
    if (!r.ok) throw Error(slug + " terrain HTTP " + r.status);
    return indexLyokoTerrain(await r.arrayBuffer(), LY_SURFACE_SCALE);
  }) : Promise.resolve(null);
  const loadSolid=name=>fetch(LY_ASSET_DIR+name+"-solid.collision").then(async response=>{
    if (!response.ok) throw Error(name+" collision HTTP "+response.status);
    const coords=new Int16Array(await response.arrayBuffer());
    return {coords,cells:terrainCells(coords)};
  });
  // Surveyed co-op tower layouts (tools/games/lyoko/build_lyoko_tower_sites.cjs). Missing data keeps the legacy layout.
  const sitesPromise = !carthage && st.mode===1 && !st.legacyLayout
    ? fetch(LY_ASSET_DIR+"tower-sites.json").then(r=>r.ok?r.json():null).catch(()=>null) : Promise.resolve(null);
  const tasks = [terrainPromise,carthage ? null : loadSolid("tower"),(slug||carthage) ? null : loadSolid("carthage"),sitesPromise];
  if (is3D) tasks.push(slug ? loadWorldObject(slug+"-map") : null, carthage ? null : loadWorldObject("tower-outside"), loadWorldObject("tower-inside"));
  const [terrain, towerSolid, carthageSolid, siteData, map, tower, chamber] = await Promise.all(tasks);
  if (LYOKO.state !== st) {
    if(carthage) releaseCarthageAssets(carthage);
    for (const obj of [map,tower,chamber]) disposeLyokoObject(obj);
    return;
  }
  if(changing) {
    storeLocalVehicleParking(st);
    (st.wayTravel?.changingWorld ? st.wayTravel : st.travel).replaceWorld(sector);
  }
  const base=st.disposables?.length||0;
  st.towerSolid=towerSolid; st.carthageSolid=carthageSolid;
  st.sectorInfo = LY_SECTORS[st.sector];
  st.colliders=[]; st.jumpPads=[]; st.pickups=[]; st.terrainPolys=[];
  if (is3D) {
    st.exterior = new THREE.Group();
    st.scene.add(st.exterior);
  }
  if (carthage) {
    buildCarthageScene(st,carthage);
  } else if (terrain) {
    const m=terrain.meta;
    st.terrain=terrain;
    st.mapRadius=m.radius;
    st.killY=m.seaY ?? m.kill;
    const deployment=surfaceDeployment(terrain);
    st.spawnPads=deployment.pads.map(([x,y,z])=>({x,y:y+0.05,z,yaw:Math.atan2(x,z),pitch:0.08}));
    st.monSpawns=m.monsters.map(([x,,z])=>[x,z]);
    st.pickups=deployment.pickups.map(([x,y,z],id)=>({x,y,z,kind:id,id,cd:0}));
    st.transfers=m.transfers;
    st.footprint=sectorFootprint(st);
    if (map) {
      map.name = st.sectorInfo.name + " • entire supplied map";
      const wrapper = new THREE.Group();
      wrapper.position.fromArray(m.origin).multiplyScalar(-m.scale);
      wrapper.scale.setScalar(m.scale);
      wrapper.add(map);
      st.exterior.add(wrapper);
      buildDigitalSea(st);
      buildSurfaceVista(st);
    }
  } else {
    buildCarthageMap(st);
  }
  if (st.cam) {
    st.cam.far=terrain?5200:2400;
    st.cam.updateProjectionMatrix();
  }
  if (!carthage) {
    st.towerY=groundHeightAt(st,0,Infinity,0,0) ?? 0;
    st.towers=[makeTowerSite({x:0,y:st.towerY,z:0},LY_TOWER_TYPES.TOWER,st.mode===1 && !st.freeRoam)];
  }
  if (st.mode===1 && !carthage) {
    const layout=chooseTowerLayout(st,siteData);
    if (layout) {
      // Corrupted tower, uncorrupted tower and the team's arrival area from the survey.
      st.layout=layout;
      st.towers=layout.towers;
      st.towerY=st.towers[0].y;
      st.spawnPads=layout.pads.map(([x,y,z])=>({x,y:y+0.05,z,yaw:Math.atan2(st.towers[0].x-x,st.towers[0].z-z)+Math.PI,pitch:0.08}));
      st.pickups=layout.items.map(([x,y,z],id)=>({x,y,z,kind:id,id,cd:0}));
    } else {
      // Legacy layout: the red tower at the sector origin, a surveyed site for the clean Way Tower.
      const [x,z]=[[7,-65],[4,34],[-125,-23],[-59,-95],[-51,0]][st.sector]
        .map(v=>terrain ? v * LY_SURFACE_SCALE : v);
      st.towers.push(makeTowerSite({x,y:groundHeightAt(st,x,Infinity,z,0),z},st.sector < 4 ? LY_TOWER_TYPES.WAY_TOWER : LY_TOWER_TYPES.TOWER,false));
    }
  }
  if (st.mode===1) {
    st.carthageNav=null;
    st.mission=newLyokoMission(st.seed);
    if(st.freeRoam) {
      st.mission.phase=LY_PHASE.clear;
      if(st.carthage) st.carthage.unlocked.value=true;
    }
  }
  parkVehicles(st);
  if(st.mode===1) makeMissionActors(st,st.pendingMonSync?.mission || room.mon_sync?.mission);
  if (is3D) {
    if(!carthage) st.towerArt=[buildWayTower(st.exterior,tower,st.towers[0],st.mode===1 && !st.freeRoam)];
    st.towerMesh=st.towerArt[0];
    if (!carthage && (st.mode===1 || st.freeRoam) && st.towers[1]) st.towerArt.push(buildWayTower(st.exterior,tower.clone(true),st.towers[1],false));
    syncTowerSmokeColors(st);
    buildLyokoTowerInterior(st,chamber);
    for (const pk of st.pickups) {
      pk.mesh=buildPickupMesh(pk.kind,st.grad);
      pk.mesh.position.set(pk.x,pk.y+.9,pk.z);
      st.exterior.add(pk.mesh);
    }
    const ring = new THREE.TorusGeometry(1.25,.09,6,36);
    const mat = new THREE.MeshBasicMaterial({color:0x78fff1});
    for (const [x,y,z] of carthage ? [] : st.transfers || []) {
      const mesh=new THREE.Mesh(ring,mat);
      mesh.rotation.x=-Math.PI/2;
      mesh.position.set(x,y+.14,z);
      st.exterior.add(mesh);
    }
  }
  st.warriors.forEach((w,i)=>{
    if (i === st.meSeat && room.mine) {
      const flags=room.mine.flags;
      if (flags!==undefined) {
        w.inTower=st.mode===1 && !!(flags & FLAG_INTERIOR);
        w.towerIndex=w.inTower && (flags & FLAG_CLEAN_TOWER) ? 1 : 0;
        w.grounded=!!(flags & FLAG_GROUNDED);
        w.vehicleT=(!w.inTower || isWayTowerSite(st, w.towerIndex)) && OWN_VEHICLE[w.charId]!=null && (flags & FLAG_VEHICLE) ? 1 : 0;
        w.vehicleHp=room.mine.vehicle_hp ?? (w.vehicleT ? VEHICLE_MAX_HP : 0);
        w.alive=!!(flags & FLAG_ALIVE);
        if (!w.alive) w.respawnT=3;
        if (w.inTower && w.y>LY_INTERIOR_Y+2 && w.y<LY_INTERIOR_Y+LY_LIFT_HEIGHT-.6) {
          w.liftTo=LY_INTERIOR_Y+(room.mine.vy<0?0:LY_LIFT_HEIGHT);
        }
      }
      w.yaw=room.mine.yaw ?? w.yaw;
      w.pitch=room.mine.pitch ?? w.pitch;
    } else if (!w.remote) Object.assign(w,st.spawnPads[i%st.spawnPads.length]);
  });
  if(st.travel?.roster && st.mission) st.mission.roster=st.travel.roster;
  if(st.disposables) st.worldResources=st.disposables.slice(base);
  const sync=st.pendingMonSync||room.mon_sync;
  if(typeof Sector5TravelSequence!=="undefined" && (carthage || terrain) && (st.mode===1 || carthage))
    st.travel??=new Sector5TravelSequence(st);
  if (st.isHost && room.mon_sync) st.elapsed=Math.max(st.elapsed,room.mon_sync.t/1000);
  if (typeof WayTowerTravelSequence !== "undefined" && !carthage && (st.mode === 1 || st.freeRoam)) {
    st.wayTravel ??= new WayTowerTravelSequence(st);
  }
  if(!st.freeRoam && st.mode===1 && carthage && typeof Sector5CoopManager!=="undefined") {
    const saved=(st.pendingMonSync||room.mon_sync)?.mission?.sector5;
    st.sector5=new Sector5CoopManager(st,saved);
  } else if (!st.freeRoam && st.mode===1 && !room.mon_sync && !st.wayTravel?.changingWorld) spawnMonstersForWave(st,st.wave);
  if (st.wayTravel?.changingWorld) st.wayTravel.onWorldRebuilt();
  else st.travel?.mount(sync?.mission?.travel);
  if (!st.wayTravel?.changingWorld) st.wayTravel?.mount(sync?.mission?.travel);
  if(!changing) restoreLocalVehicleParking(st,st.warriors[st.meSeat]);
  st.worldReady=true;
  // The Carthage AI navigator (~0.3 s to build) is prepared while the team virtualizes,
  // rather than the first time an AI warrior needs a route.
  if (st.isHost && st.mode===1 && st.sector===4 && typeof carthageNav==="function") {
    setTimeout(()=>{ if (LYOKO.state===st && !st.carthageNav) carthageNav(st); },60);
  }
  if (st.pendingMonSync || room.mon_sync) LYOKO.applyMonSync(st.pendingMonSync || room.mon_sync,true);
  st.pendingMonSync=null;
  // Each warrior visibly virtualizes on its pad at the start of a match (not on a resume).
  if (!changing && !st.resumed && !st.matchOver && !st.travel?.locked && !st.wayTravel?.locked && typeof startVirtualization==="function") {
    const team=st.mode===1 ? missionEntities(st) : st.warriors;
    team.forEach((w,i)=>{ if (w.alive) startVirtualization(st,w,0,.08*i); });
  }
}

// Pick the host-selected layout for this sector (room option "layout").
function chooseTowerLayout(st, data) {
  const sector=data?.sectors?.[st.sector];
  if (!sector?.layouts?.length || st.legacyLayout) return null;
  // Never place a tower using a survey authored for older surface coordinates.
  if (LY_MAP_FILES[st.sector] && sector.worldScale !== LY_SURFACE_SCALE) return null;
  const index=Number.isInteger(st.layoutIndex) ? st.layoutIndex : Math.abs(st.seed|0);
  const layout=sector.layouts[index % sector.layouts.length];
  const site=([x,y,z],type=LY_TOWER_TYPES.TOWER,activated=false)=>makeTowerSite({x,y,z},type,activated);
  const secondType = st.sector < 4 ? LY_TOWER_TYPES.WAY_TOWER : LY_TOWER_TYPES.TOWER;
  return {index:index % sector.layouts.length, towers:[site(sector.sites[layout.t[0]],LY_TOWER_TYPES.TOWER,st.mode===1 && !st.freeRoam),site(sector.sites[layout.t[1]],secondType,false)],
    pads:layout.pads, items:layout.items, sep:layout.sep, spawn:layout.spawn, diameter:sector.diameter};
}

// The un-surveyed PvP/legacy deployment keeps squad/vehicle separation at
// character scale. Only the camp's location moves with the larger island.
function surfaceDeployment(terrain) {
  const {pads,pickups}=terrain.meta;
  const centre=pads[0], local=1.25/LY_SURFACE_SCALE;
  const place=point=>{
    const [x,y,z]=point.map((v,i)=>centre[i]+(v-centre[i])*local);
    const floor=surfaceHeight(terrain,x,y+5,z);
    return floor==null ? point : [x,floor,z];
  };
  return {pads:pads.map(place),pickups:pickups.map(place)};
}

// Wide establishing shots show several detached landforms behind the playable
// shelf. Reuse the sector's actual silhouette for distant low-detail islands;
// they are intentionally outside physics, navigation, radar and the flight box.
function buildSurfaceVista(st) {
  const T=THREE, {coords,walls,meta}=st.terrain, extent=meta.radius*LY_SURFACE_VISTA_SCALE/LY_SURFACE_SCALE;
  const clusterSize=.62*meta.radius, dist=extent-clusterSize*.55;
  const positions=[], colors=[];
  const sky=new T.Color(st.sectorInfo.fog), top=new T.Color(st.sectorInfo.plat), side=new T.Color(st.sectorInfo.cliff);
  const tone=new T.Color();
  const append=(tris,base)=>{
    for(let i=0;i<tris.length;i+=9) {
      // Art far from the window is atmospheric: give adjacent faces gentle
      // tonal variation without another collection of textured GLB draws.
      const y=tris[i+1]/100, shade=.12+.09*Math.sin(tris[i]*.003+tris[i+2]*.004)+.06*Math.cos(y*.3);
      const c=tone.copy(base).lerp(sky,.55+shade);
      for(let j=0;j<9;j+=3) {
        positions.push(tris[i+j]/100,tris[i+j+1]/100,tris[i+j+2]/100);
        colors.push(c.r,c.g,c.b);
      }
    }
  };
  append(coords,top);
  append(walls,side);
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geo.computeBoundingSphere();
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false});
  const art=new T.Group(); art.name="Distant surface landscape";
  const phase=[.36,.72,.04,1.03][st.sector];
  for(let i=0;i<5;i++) {
    const yaw=phase+i*2*Math.PI/5;
    const mesh=new T.Mesh(geo,mat);
    mesh.position.set(Math.cos(yaw)*dist,[-60,10,-80,35,-32][i],Math.sin(yaw)*dist);
    mesh.rotation.y=2.06+yaw+(i%2)*.55;
    mesh.scale.set(.58+(i%3)*.09,.75+(i%2)*.2,.63+(i%3)*.06);
    art.add(mesh);
  }
  st.exterior.add(art);
}

function buildDigitalSea(st) {
  const material=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uBloom:{value:0},uHorizon:{value:new THREE.Color(st.sectorInfo.horizon)}},
    vertexShader:`
      varying vec3 world;
      void main() {
        vec4 p=modelMatrix*vec4(position,1.);
        world=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform float uTime, uBloom;
      uniform vec3 uHorizon;
      varying vec3 world;
      void main() {
        vec2 uv=world.xz*.22;
        uv.y+=.17*sin(uv.x*1.6+uTime*.65);
        float wave=sin(uv.y*3.-uTime*.85+.7*sin(uv.x+uTime*.35));
        float range=length(cameraPosition-world);
        float detail=1.-smoothstep(80.,270.,range);
        vec3 deep=vec3(.035,.29,.48);
        vec3 crest=vec3(.27,.84,.87);
        gl_FragColor=vec4(mix(deep,crest,.22+.26*wave*detail+.28*smoothstep(.86,1.,wave)*detail),1.);
        gl_FragColor.rgb+=vec3(.08,.86,1.)*uBloom*(.25+exp(-range*.055));
        // Preserve the near sea and lose the distant plane edge in the
        // sector's atmosphere so the floating silhouettes carry the depth.
        gl_FragColor.rgb=mix(gl_FragColor.rgb,uHorizon,smoothstep(420.,1600.,range));
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(5200,5200),material);
  mesh.name="Digital Sea"; mesh.rotation.x=-Math.PI/2; mesh.position.y=st.killY;
  st.exterior.add(mesh); st.seaMat=material;
}

// Preserve the imported tower's alignment with the collision mesh and doorway.
// The soft aura spans the silhouette in camera-facing space. Normal blending
// keeps the red visible against the white sky in the Desert and Ice sectors.
function buildWayTower(world, model, site, corrupted) {
  const T=THREE, grp=new T.Group();
  grp.position.set(site.x,site.y,site.z);
  model.scale.setScalar(.025);
  const wrapper=new T.Group();
  wrapper.position.set(-.7,0,7.8);
  wrapper.add(model);
  grp.add(wrapper);
  const active=!!corrupted;
  if (site) site.activated=active;
  const auraMat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    uniforms:{uTime:{value:0},uColor:{value:new T.Color(towerSmokeHex(site,active))},uCut:{value:-10}},
    vertexShader:`
      varying vec2 vPlane;
      void main(){
        vec3 center=modelMatrix[3].xyz;
        vec2 front=cameraPosition.xz-center.xz;
        front/=max(length(front),.001);
        vec2 offset=vec2(front.y,-front.x)*position.x;
        vPlane=vec2(position.x,position.y+12.);
        gl_Position=projectionMatrix*viewMatrix*vec4(center+vec3(offset.x,position.y,offset.y),1.);
      }`,
    fragmentShader:`
      uniform float uTime;
      uniform float uCut;
      uniform vec3 uColor;
      varying vec2 vPlane;
      void main(){
        float x=vPlane.x, y=vPlane.y;
        if(y<uCut) discard;
        float flow=y*1.6-uTime*3.+sin(x*3.1-y*.8+uTime);
        float flicker=.5+.3*sin(flow)+.2*sin(2.6*flow+x*2.);
        float crown=max(0.,y-20.85);
        float edge=length(vec2(max(abs(x)-1.71,0.),crown*.58));
        float glow=exp(-edge*(1.9-.8*flicker));
        float mist=sin(x*19.+sin(flow)*.9+sin(y*1.3-uTime*2.));
        float wisps=pow(.5+.5*mist,4.)*flicker;
        float intensity=(glow*(.84+.25*wisps)+.11*wisps*exp(-edge*.48));
        intensity*=smoothstep(.2,4.8,y)*(1.-smoothstep(23.,25.,y))*(1.-smoothstep(4.,5.,abs(x)));
        vec3 tint=mix(uColor,vec3(1.),(.1+.42*wisps)*glow*glow);
        gl_FragColor=vec4(tint,clamp(intensity,0.,1.));
        #include <colorspace_fragment>
      }`
  });
  const aura=new T.Mesh(new T.PlaneGeometry(10,26),auraMat);
  aura.position.y=12;
  grp.add(aura);
  // The imported shaft is opaque. Tint just its grazing angles so the
  // exterior glow wraps over the edge instead of ending in a hard cut.
  const rim=new T.Mesh(new T.CylinderGeometry(1.81,1.81,18.94,64,1,true),new T.ShaderMaterial({
    uniforms:auraMat.uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      varying float vRim,vHeight;
      void main(){
        vHeight=position.y+11.44;
        vec4 p=modelViewMatrix*vec4(position,1.);
        vRim=pow(1.-max(0.,dot(normalMatrix*normal,normalize(-p.xyz))),1.65);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform vec3 uColor;
      uniform float uCut;
      varying float vRim,vHeight;
      void main(){
        if(vHeight<uCut) discard;
        float seam=1.-smoothstep(.025,.10,abs(mod(vHeight,3.12)-1.56));
        gl_FragColor=vec4(uColor*(1.+seam),.05+.81*vRim+.64*seam);
        #include <colorspace_fragment>
      }`
  }));
  rim.position.y=11.44;
  grp.add(rim);
  world.add(grp);
  return {grp,auraMat,shaft:wrapper,site};
}

function towerTexture(width,height,draw) {
  const canvas=document.createElement("canvas");
  canvas.width=width; canvas.height=height;
  draw(canvas.getContext("2d"));
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function drawTowerLift(c) {
  c.translate(512,512);
  const glass=c.createRadialGradient(0,0,0,0,0,512);
  glass.addColorStop(0,"#7389bd");
  glass.addColorStop(.85,"#485884");
  glass.addColorStop(.99,"#263466");
  glass.addColorStop(1,"#879fd6");
  c.fillStyle=glass; c.fillRect(-512,-512,1024,1024);
  c.shadowColor="#97cbff"; c.shadowBlur=38;
  c.strokeStyle=c.fillStyle="#e2efff";
  for(const angle of [Math.PI,0,.65,-.65]) {
    c.save();c.rotate(angle);
    c.fillRect(-49,362,98,150);
    c.restore();
  }
  for(const [radius,width] of [[386,72],[202,63],[46,38],[486,2]]) {
    c.beginPath();c.arc(0,0,radius,0,Math.PI*2);
    c.lineWidth=width;c.stroke();
  }
}

function drawXanaEyeEmblem(c, cx, cy, pulse = 1) {
  c.save();
  const red = "#ff2a3c", core = "#ffe5e9";
  c.strokeStyle = red;
  c.fillStyle = red;
  c.shadowColor = red;
  c.shadowBlur = 18 * pulse;
  c.lineCap = "round";
  // Outer eye contour arcs
  c.lineWidth = 6;
  c.beginPath();
  c.ellipse(cx, cy, 56, 36, 0, Math.PI * .14, Math.PI * .86);
  c.stroke();
  c.beginPath();
  c.ellipse(cx, cy, 56, 36, 0, Math.PI * 1.14, Math.PI * 1.86);
  c.stroke();
  // Inner iris ring
  c.lineWidth = 5;
  c.beginPath();
  c.arc(cx, cy, 20, 0, Math.PI * 2);
  c.stroke();
  // Upper crown rays
  for (const ang of [-2.28, -1.78, -1.36, -.86]) {
    c.beginPath();
    c.moveTo(cx + Math.cos(ang) * 44, cy + Math.sin(ang) * 32);
    c.lineTo(cx + Math.cos(ang) * 70, cy + Math.sin(ang) * 58);
    c.stroke();
  }
  // Lower fangs
  c.beginPath();
  c.moveTo(cx, cy + 37);
  c.lineTo(cx, cy + 84);
  c.moveTo(cx - 26, cy + 34);
  c.lineTo(cx - 42, cy + 70);
  c.moveTo(cx + 26, cy + 34);
  c.lineTo(cx + 42, cy + 70);
  c.stroke();
  // Luminous pupil center
  c.fillStyle = core;
  c.shadowColor = core;
  c.shadowBlur = 12;
  c.beginPath();
  c.arc(cx, cy, 7.5, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function drawTowerTerminalScreen(c, mode = "IDLE", chars = 99, cursorOn = false) {
  c.clearRect(0, 0, 512, 384);
  // Both codes use the same violet glass. Only the XANA glyphs switch to vermilion.
  const isXana = mode === "CODE_XANA";
  const fade = c.createLinearGradient(0, 0, 512, 384);
  fade.addColorStop(0, "rgba(158,178,255,.40)");
  fade.addColorStop(.5, "rgba(104,111,249,.50)");
  fade.addColorStop(1, "rgba(139,160,255,.33)");
  c.fillStyle = fade;
  c.fillRect(0, 0, 512, 384);
  c.strokeStyle = "rgba(204,228,255,.52)";
  c.lineWidth = 2;
  c.strokeRect(2, 2, 508, 380);

  if (mode === "IDLE") {
    drawXanaEyeEmblem(c, 256, 192);
    return;
  } else if (mode === "HI_AELITA") {
    const full = "Hi Aelita";
    const shown = full.slice(0, Math.max(0, chars)) + (chars < full.length && cursorOn ? "_" : "");
    c.save();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "700 54px 'Orbitron', 'JetBrains Mono', monospace, sans-serif";
    c.shadowColor = "#4ce2ff";
    c.shadowBlur = 18;
    c.fillStyle = "#e8fbff";
    c.fillText(shown, 256, 192);
    c.restore();
  } else if (mode === "CODE_LYOKO" || mode === "CODE_XANA") {
    const topFull = "CODE";
    const botFull = mode === "CODE_XANA" ? "XANA" : "LYOKO";
    const total = topFull.length + botFull.length;
    const clamped = Math.max(0, Math.min(total, chars));
    const topShown = topFull.slice(0, clamped) + (clamped <= topFull.length && clamped < total && cursorOn ? "_" : "");
    const botCount = Math.max(0, clamped - topFull.length);
    const botShown = botCount > 0 ? botFull.slice(0, botCount) + (clamped < total && cursorOn ? "_" : "") : "";
    c.save();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "900 80px 'Orbitron', 'JetBrains Mono', monospace";
    c.letterSpacing="6px";
    c.shadowColor = "#62d8ff";
    c.shadowBlur = 18;
    c.fillStyle = "#d6fbff";
    c.fillText(topShown, 256, 148);
    if (botShown) {
      c.fillStyle = isXana ? "#ff5534" : "#c9fbff";
      if (isXana) c.shadowColor = "#ff6141";
      c.fillText(botShown, 256, 236);
    }
    c.restore();
  }

  c.fillStyle = "rgba(205,222,255,.15)";
  for (let y = 0; y < 384; y += 6) c.fillRect(0, y, 512, 2);
}

function buildLyokoTowerInterior(st, walls) {
  const T=THREE,room=new T.Group();
  room.name="Tower interior";
  room.position.y=LY_INTERIOR_Y;
  const time={value:0}, energy={value:0}, release={value:0};
  // One atlas for all the data windows. Keep the GLB's curved panel rows,
  // but vary which rows light up and move their bits behind fixed borders.
  const bits=towerTexture(256,256,c=>{
    const rng=mulberry32(508);
    c.font="bold 13px monospace";
    c.fillStyle="#a5eeff";
    for (const y of [28,87,93,157,163,223]) c.fillRect(12,y,232,2);
    for(let y=0;y<17;y++) for(let x=0;x<23;x++){
      if ((y>=7 && y<=10 && x<18) || (y===3 && x>14)) continue;
      c.fillStyle=rng()>.4?"#c7f4ff":"#639ccc";
      c.fillText(rng()>.5?"0":"1",12+x*10,14+y*14);
    }
  });
  bits.wrapT=T.RepeatWrapping;
  st.disposables.push(bits);
  const windows=new T.ShaderMaterial({
    uniforms:{clock:time,bits:{value:bits},energy,release},side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 vUvPanel;
      varying vec3 vPos;
      void main(){
        vUvPanel=uv;
        vPos=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D bits;
      uniform float clock;
      uniform float energy;
      uniform float release;
      varying vec2 vUvPanel;
      varying vec3 vPos;
      void main(){
        vec2 p=vUvPanel;
        float light=.5+.5*sin(vPos.x*.78+vPos.y*.43+vPos.z*.83+clock*.82);
        float edge=max(abs(p.x-.5),abs(p.y-.5));
        float frame=smoothstep(.478,.497,edge);
        float header=(1.-smoothstep(.016,.026,abs(p.y-.91)))*step(.06,p.x)*step(p.x,.93);
        float digit=texture2D(bits,vec2(p.x,p.y+.018*clock)).a;
        float scanner=pow(max(0.,cos(vPos.y*.48+clock*2.5)),12.)*energy;
        vec3 col=mix(vec3(.006,.024,.105),vec3(.06,.57,.96),
          clamp(digit*.70+frame*.73+header*.52+scanner*.62,0.,1.));
        col=mix(col,vec3(.86,.95,1.),release*.78);
        gl_FragColor=vec4(col,.40+light*.47);
        #include <colorspace_fragment>
      }`
  });
  // A second, dimmer layer behind the model gives the gaps depth, including
  // the open shaft above and below the two stops.
  const midnight=new T.ShaderMaterial({
    uniforms:windows.uniforms,side:T.DoubleSide,
    vertexShader:windows.vertexShader,
    fragmentShader:`
      uniform sampler2D bits;
      uniform float clock;
      varying vec3 vPos;
      void main(){
        float angle=atan(vPos.x,vPos.z);
        vec2 cell=vec2(angle*6.3661977,vPos.y*.69-clock*.045);
        float light=.5+.5*sin(dot(floor(cell),vec2(13.4,19.8))+clock*.5);
        vec2 p=fract(cell)*1.44-.22;
        float edge=max(abs(p.x-.5),abs(p.y-.5));
        float frame=smoothstep(.462,.499,edge);
        float data=texture2D(bits,p).a;
        float haze=pow(.5+.5*cos(3.*angle+.2*clock),4.);
        vec3 col=vec3(.002,.006,.045)+haze*vec3(.009,.019,.12);
        col+=vec3(.03,.126,.29)*(.15+light*.46)*(.25+frame*.55+data*.67)*(1.-smoothstep(.49,.51,edge));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  });
  walls.traverse(part=>{
    if(!part.isMesh) return;
    part.material=part.material.name==="Material.001"?midnight:windows;
  });
  room.add(walls);
  // Close the open ends of the imported wall with a receding shaft.
  const shaft=new T.Mesh(new T.CylinderGeometry(12,12,156,64),midnight);
  shaft.position.y=12;room.add(shaft);
  const platformTex=towerTexture(1024,1024,drawTowerLift);
  st.disposables.push(platformTex);
  const surface=new T.MeshBasicMaterial({map:platformTex,color:0x8492c0,side:T.DoubleSide,toneMapped:false});
  const rim=new T.MeshBasicMaterial({color:0x354076,side:T.DoubleSide});
  const platform=new T.CircleGeometry(6.6,112);
  for (const y of [0,LY_LIFT_HEIGHT]) {
    const disk=new T.Mesh(platform,y?surface.clone():surface);
    disk.rotation.x=-Math.PI/2;disk.position.y=y;room.add(disk);
    const band=new T.Mesh(new T.CylinderGeometry(6.6,6.51,.24,112,1,true),rim);
    band.position.y=y-.12;room.add(band);
    if(y) {
      disk.material.transparent=true; disk.material.depthWrite=false; disk.renderOrder=1;
      st.upperDisk=disk;
    } else {
      // The ordinary platform stays solid; the Way Tower cinematic
      // swaps in an open annulus as the squad crosses the floor plane.
      st.lowerDisk=disk;
      st.lowerTravelDisk=new T.Mesh(new T.RingGeometry(5.85,6.6,112),surface);
      st.lowerTravelDisk.rotation.x=-Math.PI/2;
      st.lowerTravelDisk.visible=false;
      room.add(st.lowerTravelDisk);
    }
  }
  const rays=new T.Mesh(new T.CylinderGeometry(1.25,1.25,LY_LIFT_HEIGHT,48,1,true),
    new T.ShaderMaterial({
      uniforms:{clock:time,energy},side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        varying vec2 coord;
        void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`
        varying vec2 coord;
        uniform float clock;
        uniform float energy;
        void main(){
          float line=sin(coord.x*314.159+clock)*.5+.5;
          float wave=sin(coord.y*18.-clock*5.)*.5+.5;
          float ends=smoothstep(0.,.08,coord.y)*smoothstep(0.,.08,1.-coord.y);
          gl_FragColor=vec4(.20,.62,1.,energy*ends*(.035+.20*pow(line,9.)+.10*wave));
          #include <colorspace_fragment>
        }`
    }));
  rays.position.y=LY_LIFT_HEIGHT/2; room.add(rays);
  const canvas=document.createElement("canvas");
  canvas.width=512;canvas.height=384;
  const ctx=canvas.getContext("2d");
  drawTowerTerminalScreen(ctx,"IDLE",0,false);
  const screenTex=new T.CanvasTexture(canvas);
  screenTex.colorSpace=T.SRGBColorSpace;
  st.disposables.push(screenTex);
  const terminal=new T.Mesh(new T.PlaneGeometry(1.65,1.24),new T.MeshBasicMaterial({
    map:screenTex,side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false
  }));
  terminal.position.set(.72,LY_LIFT_HEIGHT+1.51,-4.85);
  terminal.renderOrder=3;
  terminal.rotation.x=-.19;
  terminal.material.opacity=.86;
  // Keep a detached progress node for test compatibility while leaving the screen clean.
  const progress=new T.Object3D();
  progress.visible=false;
  room.add(terminal);
  st.terminalDisplay={terminal,canvas,ctx,screenTex,progress,time,energy,release,state:"IDLE",greetAt:0,codeAt:0,lastKey:""};
  const light=new T.PointLight(0x94e5ff,32,45,1);
  light.position.y=16;room.add(light);
  room.visible=false;st.scene.add(room);st.interior=room;
}

const LY_TERMINAL_POSE={
  chest:[.05,-.08,0], head:[-.08,-.12,0],
  upperArmR:[-1.05,0,-.22], forearmR:[-.88,0,0], handR:[-.55,0,0],
  upperArmL:[-.61,0,.23], forearmL:[-1.02,0,0], handL:[-.31,0,0]
};
const LY_TOWER_ASCENT_POSE={
  chest:[-.08,0,0], head:[-.15,0,0],
  upperArmL:[-.16,0,.22], upperArmR:[-.16,0,-.22],
  forearmL:[-.17,0,0], forearmR:[-.17,0,0]
};

function towerAnimationFrame(elapsed, near, lifting, held, endingT) {
  const ease=t=>{ t=clamp(t,0,1);return t*t*(3-2*t); };
  const phase=(Math.max(0,held-.17)*5)%1;
  const tap=held>.17 ? ease(1-Math.abs(phase-.22)/.22) : 0;
  const contact=ease(held/.28);
  const appear=near==null ? 0 : ease((elapsed-near)/.32);
  const pulse=endingT==null ? 0 : ease(endingT/.12)*(1-ease((endingT-.12)/.58));
  return {tap,contact,appear,pulse,energy: lifting ? 1 : 0};
}

function applyTowerVisualPose(model,pose,weight) {
  if (!weight || !model?.root?.getObjectByName) return;
  for(const name of Object.keys(pose)) {
    const bone=model.root.getObjectByName(name);
    if(bone) savePoseBone(model,bone);
  }
  applyPoseLayer(model,pose,weight);
}

function resolveTerminalSequence(st, focus) {
  const disp = st.terminalDisplay;
  const coder = entityByChar(st, 1);
  const here = !!(coder?.alive && coder.inTower && coder.towerIndex === (focus?.towerIndex || 0));
  const upper = here && coder.y > LY_INTERIOR_Y + LY_LIFT_HEIGHT - 2;
  const nearConsole = upper && Math.hypot(coder.x, coder.z + 4.5) < 3.8;
  const held = here ? coder.codeTime || (focus?.towerIndex ? st.mission?.code : st.towerHold) || 0 : 0;
  const endingCode = st.ending?.result?.ending || (st.deactivated ? "ENDING_CODE_LYOKO" : "");
  const elapsed = st.elapsed || 0;
  // One interior mesh is reused by both tower instances; don't carry a
  // greeting or a partial code into another tower, role, or operator session.
  const index=focus?.towerIndex || 0;
  if(disp.operator!==coder || disp.tower!==index || disp.possessed!==!!coder?.corrupt) {
    Object.assign(disp,{operator:coder,tower:index,possessed:!!coder?.corrupt,greetAt:null,codeAt:null,appearedAt:null});
  }

  let mode = "IDLE", chars = 0;
  if (endingCode === "ENDING_CODE_XANA") {
    mode = "CODE_XANA"; chars = 8;
  } else if (endingCode === "ENDING_CODE_LYOKO") {
    mode = "CODE_LYOKO"; chars = 9;
  } else if (nearConsole && coder.corrupt && held > 0) {
    if (disp.codeAt==null) disp.codeAt = elapsed;
    const t = Math.max(held, elapsed - disp.codeAt);
    mode = "CODE_XANA";
    chars = Math.min(8, Math.floor(t * 14) + 1);
  } else if (nearConsole && !coder.corrupt) {
    if (disp.greetAt==null) disp.greetAt = elapsed;
    const greetElapsed = Math.max(0, elapsed - disp.greetAt);
    const enterCode = held > 0 && (greetElapsed >= .75 || held >= .75);
    if (!enterCode) {
      disp.codeAt = null;
      mode = "HI_AELITA";
      chars = Math.min(9, Math.floor(greetElapsed * 18) + 1);
    } else {
      if (disp.codeAt==null) disp.codeAt = elapsed;
      const codeElapsed = Math.max(held - .75, elapsed - disp.codeAt);
      mode = "CODE_LYOKO";
      chars = Math.min(9, Math.floor(codeElapsed * 12) + 1);
    }
  } else {
    disp.greetAt = null;
    disp.codeAt = null;
  }
  if (nearConsole) disp.appearedAt ??= elapsed;
  else disp.appearedAt = null;
  if (endingCode) disp.finishedAt ??= elapsed;
  else disp.finishedAt = null;
  disp.state = mode;
  return { coder, here, held, mode, chars, nearConsole };
}

function updateTowerInterior(st,focus) {
  const disp=st.terminalDisplay;
  if(!disp) return;
  const {terminal,maps,progress,time,ctx,screenTex}=disp;
  time.value=st.elapsed;
  let coder=entityByChar(st,1);
  let here=!!(coder?.alive && coder.inTower && coder.towerIndex===focus.towerIndex);
  let held=here ? coder.codeTime || (focus.towerIndex?st.mission?.code:st.towerHold) || 0 : 0;
  if (ctx && screenTex) {
    const seq=resolveTerminalSequence(st,focus);
    coder=seq.coder;here=seq.here;held=seq.held;
    const blink=seq.mode==="IDLE"?0:Math.floor((st.elapsed||0)*3)%2;
    const key=`${seq.mode}:${seq.chars}:${blink}`;
    if (key!==disp.lastKey) {
      disp.lastKey=key;
      drawTowerTerminalScreen(ctx,seq.mode,seq.chars,blink===0);
      screenTex.needsUpdate=true;
    }
  } else if (maps && terminal.material) {
    terminal.material.map=maps[focus.towerIndex||0];
  }
  const lifting=focus.liftTo!=null && focus.liftTo>focus.y;
  const frame=towerAnimationFrame(st.elapsed||0,disp.appearedAt,lifting,held,
    disp.finishedAt==null?null:(st.elapsed||0)-disp.finishedAt);
  if(disp.energy) disp.energy.value=frame.energy;
  if(disp.release) disp.release.value=frame.pulse;
  if(st.lowerDisk) {
    const bright=lifting || Math.hypot(focus.x||0,focus.z||0)<2.5;
    const charge=bright ? .83 : .36;
    st.lowerDisk.material.color.setRGB(charge,charge,bright?1:.56);
  }
  const {contact,appear,tap,pulse}=frame;
  // Present the floating pane in front of the operator; do not lock the camera or actor.
  terminal.position.x=lerp(.72,here?coder.x+.17:.72,appear);
  terminal.position.z=lerp(-4.85,here?coder.z-.73:-4.85,appear);
  if(terminal.material) terminal.material.opacity=.49+.42*appear+.08*pulse;
  if(terminal.scale) terminal.scale.set(1,.56+.44*appear,1);
  if(lifting) applyTowerVisualPose(focus.model,LY_TOWER_ASCENT_POSE,.84);
  if(contact && coder?.model?.root?.getObjectByName && !lifting) {
    const model=coder.model;
    model.root.rotation.y=lerpAngle(model.root.rotation.y,Math.PI,contact);
    const pose={...LY_TERMINAL_POSE,forearmR:[-.88+.30*tap,0,0],handR:[-.55-.28*tap,0,0]};
    applyTowerVisualPose(model,pose,contact);
  }
  if (progress) {
    progress.visible=held>0;
    progress.scale.x=clamp(held/LY_CODE_TIME,0,1);
    progress.position.x=.6*(progress.scale.x-1);
  }
  // Fade the upper surface only while the lift travels through it.
  const below=LY_INTERIOR_Y+LY_LIFT_HEIGHT-focus.y;
  st.upperDisk.material.opacity=focus.liftTo!=null ? .08+.92*clamp((below-2)/2,0,1) : 1;
}

function entranceTower(st,w) {
  return (st.towers||[]).findIndex(site=>{
    if (!site || isCelestialTowerMarker(site)) return false;
    if (st.carthage && typeof atCelestialInterface==="function" && atCelestialInterface(st,site)) return false;
    const dx=w.x-site.x,dz=w.z-site.z;
    const mountedWay = getTowerType(site)===LY_TOWER_TYPES.WAY_TOWER && w.vehicleT>0;
    const rad = mountedWay ? 4.1 : 3.5;
    const sideX = mountedWay ? 2.4 : 2;
    const doorZ = mountedWay ? 6.8 : 6.3;
    const maxY = mountedWay ? 4.5 : 3;
    return (Math.hypot(dx,dz)<rad || (Math.abs(dx)<sideX && dz>-0.4 && dz<doorZ)) && Math.abs(w.y-site.y)<maxY;
  });
}

function towerInteraction(st,w) {
  if (!w || !w.alive) return "";
  if (w.liftTo != null || w.carthageTrip || st.wayTravel?.locked || st.travel?.locked) return "";
  const r=Math.hypot(w.x,w.z);
  if (w.inTower) {
    const upper=w.y > LY_INTERIOR_Y+LY_LIFT_HEIGHT-2;
    if (!st.freeRoam && upper && Math.hypot(w.x,w.z+4.5)<2) return "terminal";
    if (!upper && isWayTowerSite(st,w.towerIndex)) {
      if (r < 1.35) return "ascend";
      if (w.z > 3.3) return "exit";
      if (!w.corrupt && !w.ai && st.wayTravel && canTravelBetweenLyokoSectors(st)) return "wayTravel";
    }
    if (r < 1.9) return upper ? "descend" : "ascend";
    if (!upper && w.z>3.3) return "exit";
  } else {
    if(st.carthage && carthageRecovery(w)) return "recover";
    const travel=st.travel?.action(w);
    if(travel==="ascent" || travel==="liftLocked") return travel;
    if(st.sector5) {
      const s=st.sector5;
      if(s.phase==="FIND_KEY" && s.atKey(w)) return "key";
      if(s.downloading && s.status==="ACTIVE" && s.atScreen(w)) return "download";
      if(travel==="extract") return travel;
      return carthageLink(st,w)>=0?"transfer":"";
    }
    // Free-Roam omits the Sector 5 objective manager, not the tunnel exit.
    // Active Key Run still gets first claim on the download interaction above.
    if(travel==="extract") return travel;
    if(st.carthage && typeof atCelestialInterface==="function" && atCelestialInterface(st,w)) return "";
    if(st.carthage && !st.carthage.unlocked.value && atCarthageKey(w)) return "key";
    const site=entranceTower(st,w);
    const entered=site>=0 ? st.towers?.[site] : null;
    if (entered && getTowerType(entered)===LY_TOWER_TYPES.WAY_TOWER && (st.mode===1 || st.freeRoam)) return "enter";
    if ((st.mode===1 || st.freeRoam) && (site===1 || (site===0 && (st.freeRoam || st.mission?.phase>0)))) return "enter";
    if(st.carthage) return carthageLink(st,w)>=0?"transfer":"";
    if (st.transfers?.some(([x,y,z])=>Math.hypot(w.x-x,w.z-z)<2 && Math.abs(y-w.y)<2)) return "transfer";
    if(travel==="scipio") return travel;
  }
  return "";
}

function canUseTowerTerminal(st, warrior) {
  return !st.freeRoam && st.mode===1 && warrior?.charId===1 && warrior.alive && warrior.inTower && !warrior.corrupt &&
    !warrior.towerIndex && st.mission?.phase>0 && !missionControlsWarrior(st,warrior) && !(warrior.virtT>0);
}

function handleTowerInteraction(st,w) {
  const action=missionControlsWarrior(st,w) || w?.virtT>0 || w?.gone || w?.passengerOf!=null ? "" : towerInteraction(st,w);
  const entrance=action==="enter" ? entranceTower(st,w) : null;
  const link=st.carthage && action==="transfer" ? carthageLink(st,w) : -1;
  const held=LYOKO.keys.has("f") || st.touchBtns.code;
  // One-shot actions survive a down/up between rendered frames; the two
  // objectives requiring a hold still use the live input, not this latch.
  const pressed=st.interactionTap || (held && !st.interactionHeld);
  st.interactionTap=false;
  if(st.sector5) st.sector5.input(w,held && action==="download");
  if (w && pressed && action && action!=="terminal" && action!=="download") {
    if(action==="scipio") st.travel.request(S5_TRIP.enter);
    else if(action==="ascent") st.travel.request(S5_TRIP.lift);
    else if(action==="extract") st.travel.menu(true);
    else if(action==="wayTravel") st.wayTravel?.openSelector(true);
    else if(action==="liftLocked") {st.interactionHeld=held;return "Elevator locked";}
    else if (action==="enter" || action==="exit") {
      if (action==="enter") w.towerIndex=entrance;
      const siteIndex=w.towerIndex||0;
      const site=st.towers[siteIndex];
      const keepVehicle=isWayTowerSite(st,siteIndex);
      const isManta=keepVehicle && w.vehicleT>0 && w.vehicleKind===4;
      if (!keepVehicle && w.vehicleT) dismountWarrior(st);
      w.inTower=action==="enter";
      w.x=w.inTower?0:site.x; w.z=w.inTower?(isManta?3.2:4.5):site.z+(isManta?7.2:5.9);
      w.y=w.inTower?LY_INTERIOR_Y:(groundHeightAt(st,w.x,site.y+.8,w.z,0)??site.y);
      w.abilityT=w.shieldT=0;
      w.flags &= ~(FLAG_ABILITY | FLAG_SHIELD);
      if (!keepVehicle) {
        w.vehicleT=0;
        w.flags &= ~FLAG_VEHICLE;
      }
      w.yaw=w.inTower?0:Math.PI; w.pitch=0;
      if (keepVehicle) {
        if (w.inTower) st.wayTravel?.onEnterWayTower(w);
        else st.wayTravel?.onExitWayTower(w);
      }
    } else if (action==="recover") {
      [w.x,w.y,w.z]=carthageRecovery(w);
      w.yaw=w.z>28?Math.PI:0;
    } else if (action==="key") {
      if(st.sector5) st.sector5.activateKey(w);
      else if(st.isHost || st.mode===0) st.carthage.unlocked.value=true;
      queueEv(st,{k:"sector_key",by:w.seat,tgt:255,a:w.x,b:w.y,c:w.z,v1:0,v2:0});
    } else if (link>=0) {
      startCarthageTrip(st,w,link);
    } else if (action==="transfer") {
      const i=st.transfers.findIndex(([x,y,z])=>Math.hypot(w.x-x,w.z-z)<2 && Math.abs(y-w.y)<2);
      [w.x,w.y,w.z]=st.transfers[(i+1)%st.transfers.length];
    } else {
      w.liftTo=LY_INTERIOR_Y+(action==="ascend"?LY_LIFT_HEIGHT:0);
      w.x=w.z=0;
    }
    resolveActorMotion(st,w,actorPosition(w));
    w.vx=w.vy=w.vz=0;
    w.flags=(w.flags & ~(FLAG_INTERIOR|FLAG_CLEAN_TOWER)) | (w.inTower?FLAG_INTERIOR:0) | (w.inTower&&w.towerIndex?FLAG_CLEAN_TOWER:0);
  }
  st.interactionHeld=held;
  st.interaction=action;
  const terminal=w?.towerIndex ? "Inactive Tower" : canUseTowerTerminal(st,w) ? "Hold to enter Code Lyoko" : "Only Aelita can enter Code Lyoko.";
  const canInteract=action && (action!=="terminal" || canUseTowerTerminal(st,w));
  const enteredSite = entrance >= 0 ? st.towers?.[entrance] : null;
  const enterLabel = getTowerType(enteredSite) === LY_TOWER_TYPES.WAY_TOWER
    ? "Enter Way Tower"
    : st.freeRoam || st.deactivated
      ? `Enter ${towerKindLabel(enteredSite)}`
      : entrance === 1
        ? "Enter Inactive Tower"
        : "Enter activated tower";
  const inWayTower = isWayTowerSite(st, w?.towerIndex);
  const labels = {
    enter: enterLabel, exit: inWayTower ? "Exit Way Tower" : "Exit tower", ascend: "Ride lift up", descend: "Ride lift down",
    wayTravel: "Way Tower · Choose Surface Sector",
    scipio:"SCIPIO · Transport team to Sector 5", ascent:"Ascend together",extract:"Choose Data Tunnel",
    liftLocked:st.sector5?.defense?"Secure the Core to unlock the lift":"Activate the Key to unlock the lift",
    recover:"Return to the walkway",
    download:"Hold to download", key:"Activate Key · lock the moving bridges", terminal, transfer: link>=0?st.carthage.labels[link]:"Transfer to next island",
  };
  if (st.dom.ltCode) {
    st.dom.ltCode.hidden=!canInteract;
    st.dom.ltCode.textContent=labels[action] || "";
  }
  return labels[action] || "";
}

function riderClip(kind) {
  const tracks=[];
  const pose=(bone,x,y=0,z=0)=>{
    const a=new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)).toArray();
    tracks.push(new THREE.QuaternionKeyframeTrack(bone+".quaternion",[0,1],[...a,...a]));
  };
  if (kind===4) {
    pose("chest",.12); pose("head",-.10);
    for (const [side,sign] of [["L",1],["R",-1]]) {
      pose("thigh"+side,-.35,0,sign*.38);
      pose("shin"+side,.67); pose("foot"+side,-.32,0,-sign*.30);
      pose("upperArm"+side,-.65,0,sign*.19); pose("forearm"+side,-.7);
    }
    return new THREE.AnimationClip("Ride",1,tracks);
  }
  const standing=kind===0;
  const bike=kind===1;
  pose("chest",standing?.11:bike?.32:.24,standing?-.45:0);
  pose("head",standing?-.08:-.18,standing?-.45:0);
  for (const [side,sign] of [["L",1],["R",-1]]) {
    pose("thigh"+side,standing?-.43:bike?-1.18:kind===2?-.29:-.83,0,sign*(standing?.28:.24));
    pose("shin"+side,standing?.80:bike?1.63:kind===2?.57:1.32);
    pose("foot"+side,standing?-.37:-.38);
    pose("upperArm"+side,standing?-.25:bike?-1.08:kind===2?-.40:-.64,0,sign*(standing?.8:kind===2?.08:bike?.13:.25));
    pose("forearm"+side,standing?-.28:bike?-.47:kind===2?-.66:-.58);
  }
  return new THREE.AnimationClip("Ride",1,tracks);
}

function makeMantaMount(group) {
  const st=LYOKO.state;
  if (!st) return;
  if (!st.mantaAsset) st.mantaAsset=loadWorldObject("black-manta").then(model=>{
    // Bake the supplied rest mesh into mount space. A cloned SkinnedMesh still
    // refers to bones in its original scene, which moves the rider without the mount.
    model.updateMatrixWorld(true);
    const template=new THREE.Group();
    model.traverse(part=>{
      if (!part.isMesh) return;
      const geo=part.geometry.clone().applyMatrix4(part.matrixWorld).rotateY(Math.PI/2);
      geo.deleteAttribute("skinIndex"); geo.deleteAttribute("skinWeight");
      const rest=geo.attributes.position, beat=rest.clone();
      for (let i=0;i<beat.count;i++) {
        const span=Math.max(0,(Math.abs(rest.getX(i))-.55)/2.9);
        beat.setY(i,rest.getY(i)+.85*span*span);
      }
      geo.morphAttributes.position=[beat];
      const mat=part.material;
      mat.color.setHex(0x484454); mat.roughness=.83;
      const mesh=new THREE.Mesh(geo,mat);
      template.add(mesh);
      (st.vehicleParts??=new WeakSet()).add(geo);
      part.geometry.dispose();
    });
    return template;
  });
  st.mantaAsset.then(model=>{
    if (st!==LYOKO.state) { disposeLyokoObject(model); return; }
    const mount=model.clone();
    mount.position.y=-.12;
    group.add(mount);
    group.userData.manta=mount;
  }).catch(e=>console.error("Black Manta",e));
}

function performPrimary(st,w,yaw,pitch) {
  const ch=w.charId, def=LY_CHARS[ch], dx=-Math.sin(yaw)*Math.cos(pitch), dz=-Math.cos(yaw)*Math.cos(pitch), dy=Math.sin(pitch);
  const speed=[38,26,21,9,24][ch], life=[1.5,1.5,1.35,.14,1.3][ch];
  const hand=ch===2 && st.projectiles.some(p=>p.ownerSeat===w.seat && p.hand==="TessenR")?"TessenL":"TessenR";
  const offset=ch===2 ? (hand==="TessenR"?.25:-.25) : 0;
  const projectile=spawnProjectile(st,w.seat,ch,w.x+dx*.85+Math.cos(yaw)*offset,w.y+1.22+dy*.5,w.z+dz*.85-Math.sin(yaw)*offset,dx*speed,dy*speed,dz*speed,def.dmg,life,[.42,.75,.5,.95,.72][ch]);
  projectile.space=combatSpace(w);
  if(ch===2) projectile.hand=hand;
  return projectile;
}

function telekinesisTarget(st,w) {
  let best=null, bestScore=-Infinity;
  for (const target of st.mode===1 ? st.monsters : st.warriors) {
    if (!target.alive || target===w || target.inTower) continue;
    const dx=target.x-w.x, dz=target.z-w.z, dy=target.y-w.y;
    const d=Math.hypot(dx,dy,dz);
    if (d<.2 || d>18) continue;
    const dot=(-Math.sin(w.yaw)*Math.cos(w.pitch)*dx+Math.sin(w.pitch)*dy-Math.cos(w.yaw)*Math.cos(w.pitch)*dz)/d;
    const score=dot-d*.009;
    if (dot<=.76 || score<=bestScore) continue;
    const from={x:w.x,y:w.y+1.2,z:w.z},to={x:target.x,y:target.y+.7,z:target.z};
    if (st.terrain && sectorWallHit(st.terrain,from,to)<1) continue;
    const end=clampCamRay(st,from,to);
    if (Math.hypot(end.x-to.x,end.y-to.y,end.z-to.z)>.25) continue;
    best=target; bestScore=score;
  }
  return best;
}

function liftTarget(w,yaw) {
  w.levitation={t:0,y:w.y,yaw};
}

function advanceLevitation(w,dt) {
  const k=w.levitation;
  if (!k) return false;
  k.t+=dt;
  if (k.t<.8) w.y=k.y+2.4*Math.sin(Math.min(1,k.t/.4)*Math.PI/2);
  else {
    const t=k.t-.8;
    w.x-=Math.sin(k.yaw)*8*dt;
    w.z-=Math.cos(k.yaw)*8*dt;
    w.y=k.y+2.4-9*t*t;
  }
  if (k.t>=1.32) {w.levitation=null; w.vy=-2;}
  return true;
}

// Carthage is built from the same floor outlines and elevations used by physics.
function buildCarthageMap(st) {
  const T=window.THREE, world=st.exterior;
  st.killY=-29; st.mapRadius=140;
  const circle=(x,z,r,n=48)=>Array.from({length:n},(_,i)=>{
    const a=i*2*Math.PI/n;
    return [x+r*Math.cos(a),z+r*Math.sin(a)];
  });
  let deck,edge,shell,trim;
  if (world) {
    world.name="Carthage";
    const tile=document.createElement("canvas");
    tile.width=tile.height=256;
    const c=tile.getContext("2d");
    c.fillStyle="#19457c"; c.fillRect(0,0,256,256);
    c.strokeStyle="#0a264d"; c.lineWidth=5; c.strokeRect(2,2,252,252);
    c.strokeStyle="#3878ad"; c.lineWidth=2; c.strokeRect(8,8,240,240);
    c.beginPath(); c.moveTo(24,48); c.lineTo(24,24); c.lineTo(92,24); c.stroke();
    const tex=new T.CanvasTexture(tile);
    tex.wrapS=tex.wrapT=T.RepeatWrapping; tex.repeat.set(.19,.19); tex.colorSpace=T.SRGBColorSpace;
    deck=new T.MeshStandardMaterial({map:tex,emissive:0x132a50,roughness:.78,side:T.DoubleSide});
    shell=new T.MeshStandardMaterial({color:0x24508d,emissive:0x0b2146,roughness:.65,side:T.DoubleSide});
    edge=new T.LineBasicMaterial({color:0x41c9ff});
    trim=new T.MeshBasicMaterial({color:0x70d7ff});
  }
  function floor(name,poly,height) {
    const yAt=typeof height==="function"?height:()=>height;
    const b=polyBounds(poly),ys=poly.map(([x,z])=>yAt(x,z));
    st.terrainPolys.push({poly,...b,minY:Math.min(...ys),maxY:Math.max(...ys),yAt});
    if (!world) return;
    const pts=poly.map(([x,z])=>new T.Vector3(x,yAt(x,z),z));
    const shape=poly.map(([x,z])=>new T.Vector2(x,z));
    const idx=T.ShapeUtils.triangulateShape(shape,[]).flat();
    const geo=new T.BufferGeometry().setFromPoints(pts);
    geo.setAttribute("uv",new T.Float32BufferAttribute(poly.flat(),2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,deck); mesh.name=name; mesh.receiveShadow=true; world.add(mesh);
    // A solid lip reads clearly against the void when looking back from the ramps.
    const skirt=[];
    for (let j=0;j<pts.length;j++) {
      const a=pts[j],b=pts[(j+1)%pts.length],c=a.clone(),d=b.clone();
      c.y-=1.25; d.y-=1.25;
      skirt.push(a,b,c,b,d,c);
    }
    const side=new T.BufferGeometry().setFromPoints(skirt); side.computeVertexNormals();
    world.add(new T.Mesh(side,shell));
    const rim=new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),edge);
    rim.position.y=.035; world.add(rim);
  }
  function path(name,ax,az,bx,bz,width,h0,h1=h0) {
    const dx=bx-ax,dz=bz-az,len2=dx*dx+dz*dz;
    floor(name,makeStripPoly(ax,az,bx,bz,width/2),(x,z)=>h0+(h1-h0)*clamp(((x-ax)*dx+(z-az)*dz)/len2,0,1));
  }
  function wall(x,z,sx,sz,base=0,height=7) {
    st.colliders.push({minX:x-sx/2,maxX:x+sx/2,minZ:z-sz/2,maxZ:z+sz/2,minY:base,maxY:base+height,kind:"wall"});
    if (!world) return;
    const mesh=new T.Mesh(new T.BoxGeometry(sx,height,sz),shell);
    mesh.position.set(x,base+height/2,z);world.add(mesh);
    const line=new T.Mesh(new T.BoxGeometry(sx+.035,.09,sz+.035),trim);
    line.position.set(x,base+height*.67,z);world.add(line);
  }
  st.ceilings=[];
  function ceiling(x,z,sx,sz,y) {
    const slab={minX:x-sx/2,maxX:x+sx/2,minZ:z-sz/2,maxZ:z+sz/2,minY:y,maxY:y+.45,kind:"ceiling"};
    st.ceilings.push(slab);
    st.colliders.push(slab);
    if (!world) return;
    const panel=new T.Mesh(new T.BoxGeometry(sx,.45,sz),shell);
    panel.name="Maintenance ceiling"; panel.position.set(x,y+.225,z);world.add(panel);
    for (const dz of [-sz*.32,0,sz*.32]) {
      const strip=new T.Mesh(new T.BoxGeometry(sx*.83,.035,.10),trim);
      strip.position.set(x,y-.018,z+dz);world.add(strip);
    }
  }
  function chamber(name,x,z,r) {
    if (!world) return;
    const group=new T.Group();group.name=name;group.position.set(x,3,z);world.add(group);
    const panels=[],outline=[];
    const point=(a,b)=>new T.Vector3(r*Math.cos(b)*Math.cos(a),r*Math.sin(b),r*Math.cos(b)*Math.sin(a));
    for (let row=0;row<12;row++) for(let col=0;col<32;col++) {
      const a=col*Math.PI/16, b=-Math.PI/2+row*Math.PI/12;
      const mid=a+Math.PI/32;
      // Open passages at the four cardinal points on the deck level.
      if (row>=5 && row<=7 && Math.min(Math.abs(Math.sin(mid)),Math.abs(Math.cos(mid)))<.24) continue;
      const p=point(a+.004,b+.006), q=point(a+Math.PI/16-.004,b+.006);
      const u=point(a+.004,b+Math.PI/12-.006),v=point(a+Math.PI/16-.004,b+Math.PI/12-.006);
      panels.push(p,q,u,q,v,u);
      if (row%2===0) outline.push(p,q);
    }
    const geo=new T.BufferGeometry().setFromPoints(panels);geo.computeVertexNormals();
    group.add(new T.Mesh(geo,shell),new T.LineSegments(new T.BufferGeometry().setFromPoints(outline),edge));
  }
  floor("Arrival arena",circle(0,0,22),0); chamber("Arena envelope",0,0,26);
  path("South access",0,18,0,47,7,0);
  floor("Southern crossing",makeRectPoly(0,51,12,6),0);
  path("Core access ramp",0,55,0,80,6,0,6);
  floor("Core balcony",circle(0,94,19),6); chamber("Core chamber",0,94,25);
  // The east gallery loops through the labyrinth and into the elevated interface.
  path("East gallery",18,0,48,0,7,0);
  floor("Labyrinth",makeRectPoly(62,0,19,20),0);
  wall(62,-19.8,38,.8); wall(62,19.8,38,.8);
  for (const x of [43.3,80.7]) {wall(x,-12,.8,15);wall(x,12,.8,15);}
  wall(52,-7,1,25);wall(61,7,1,25);wall(70,-7,1,25);
  ceiling(60,-8,20,12,6.8);
  path("Interface incline",79,0,101,0,6,0,7);
  floor("Celestial dome interface",circle(110,0,12),7); chamber("Interface dome",110,0,16);
  path("North passage",0,-19,0,-52,8,0,-3);
  floor("North landing",circle(0,-62,14),-3);
  path("Maintenance bridge",0,-67,-49,-67,5,-3,-3);
  floor("Maintenance junction",circle(-51,-67,8),-3);
  path("West return", -51,-67,-51,-9,6,-3,0);
  wall(-54.2,-49,.65,13,-3,7.5);wall(-47.8,-49,.65,13,-3,7.5);
  ceiling(-51,-49,7,13,4.45);
  floor("West vault",circle(-51,0,12),0);
  path("Arena return", -50,0,-18,0,7,0);
  const landingHeight=(x,z)=>groundHeightAt(st,x,Infinity,z,0,true);
  st.spawnPads=[[-49,-64],[-53,-64],[-49,-68],[-53,-68]].map(([x,z])=>({x,y:landingHeight(x,z),z,yaw:Math.atan2(x,z),pitch:.08}));
  st.pickups=[[-46,-67],[-51,-61],[-55,-70],[-51,-72],[-56,-66]].map(([x,z],id)=>({x,y:landingHeight(x,z),z,id,kind:id,cd:0}));
  st.monSpawns=[[-51,-49],[-50,-46],[-32,-67],[-28,-66],[-51,-43],[-25,-68],[-49,-40],[-22,-67],[-52,-37],[-19,-67]];
  st.transfers=[];
  if (!world) return;
  const core=new T.Group();core.name="Heart of Lyoko";core.position.set(0,13,94);world.add(core);
  const heart=new T.Mesh(new T.IcosahedronGeometry(2.6,2),new T.MeshBasicMaterial({color:0xdbffff}));
  heart.scale.y=1.25;core.add(heart);
  for(const [r,c] of [[4.3,0x36d6ff],[5.7,0x2579f3]]) {
    core.add(new T.Mesh(new T.IcosahedronGeometry(r,1),new T.MeshBasicMaterial({color:c,transparent:true,opacity:.13,depthWrite:false})));
    core.add(new T.LineSegments(new T.EdgesGeometry(new T.IcosahedronGeometry(r,1)),new T.LineBasicMaterial({color:c})));
  }
  st.carthageCore=core;
  for (let i=0;i<5;i++) {
    const a=(i-2)*.29;
    const screen=new T.Mesh(new T.PlaneGeometry(2.45,1.65),new T.MeshBasicMaterial({color:0x65e1ff,wireframe:i%2===1,side:T.DoubleSide}));
    screen.position.set(114+Math.cos(a)*2.8,8.8,Math.sin(a)*5);
    screen.rotation.y=-Math.PI/2-a;world.add(screen);
  }
}
