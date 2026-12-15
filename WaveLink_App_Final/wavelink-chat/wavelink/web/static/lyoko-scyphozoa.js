// Scyphozoa: measured transform, host steering, layered tentacle motion and the
// IK-driven capture. Uses the shipped scyphozoa.glb (CC BY 4.0, lolo_ivens) as-is;
// runtime materials and smooth strands follow the supplied skeleton.
//
// Measured from the shipped asset (model units, rest pose, skinned):
//   bounds 3.977 x 8.942 x 5.455 (x, y, z); lowest point y 0.081, top y 9.023
//   body axis (spine bones) at x 1.065, z 0; head mass between y 4 and 9, widest 3.98 x 3.69
//   eight tentacle chains, 7 bones each: centreline 5.50-5.58 joint-to-joint, ~6.29-6.36 with the tip
//   four claw chains, 6 bones each: ~2.04-2.13 with the tip
//   front of the creature faces -X in the asset (claws and front tentacles at lower x)
const SCY = {
  axisX: 1.065, axisZ: 0,        // body axis in model units (measured)
  bodyY: 6.5,                    // centre of the head mass (measured)
  rootY: 5.95,                   // mean tentacle root height (measured)
  headRadius: 1.85,              // half-width of the head mass (measured)
  tentacleModel: 6.355,          // longest measured tentacle centreline, model units
  // Runtime parameters (design choices, configurable):
  tentacleLength: 4.0,           // game units; sets the uniform runtime scale from the measured centreline
  hover: 4.7,                    // body centre above the target's feet while stalking
  strikeHeight: 3.6,             // body centre above the target's feet when it reaches for a grab
  strikeBack: 1.3,               // and its distance behind the target
  holdHeight: 3.55,              // body centre above the suspended victim's feet
  holdBack: 1.05,                // body centre behind the victim while holding
  speed: 5.3, fastSpeed: 8.4,    // cruise speeds (fast once a teammate has been converted)
  accel: 2.4,                    // velocity smoothing rate
  reachShare: .82,               // share of the tentacle length usable for a grab
  pulseEvery: .32,               // s between transfer pulses
};
SCY.scale = SCY.tentacleLength / SCY.tentacleModel;

function scyHitRadius() { return SCY.headRadius * SCY.scale; }
function scyReach() { return SCY.tentacleLength * SCY.reachShare; }
function scyRootOffset() { return (SCY.rootY - SCY.bodyY) * SCY.scale; }

// ------------------------------------------------------------------ host steering
function scyBlocked(st, a, b) {
  if (typeof navSegmentBlocked === "function" && navSegmentBlocked(st, a, b)) return true;
  if (st.terrain && sectorWallHit(st.terrain, a, b, true) < .995) return true;
  return false;
}

function scyArrivalPoint(st, w) {
  const facing = bodyHeading(w);
  for (const turn of [0, .5, -.5, 1, -1, 1.6, -1.6, Math.PI]) {
    const a = facing + Math.PI + turn;
    for (const [r, up] of [[20, 8], [14, 7], [9, 6.5]]) {
      const p = {x: w.x + Math.sin(a) * r, y: w.y + up, z: w.z + Math.cos(a) * r};
      const floor = groundHeightAt(st, p.x, p.y, p.z, 0, true);
      if (floor != null && p.y - floor < 3.5) continue;
      if (scyBlocked(st, p, {x: w.x, y: w.y + up, z: w.z}) || scyBlocked(st, {x: p.x, y: p.y - 1.4, z: p.z}, {x: p.x, y: p.y + 1.4, z: p.z})) continue;
      return p;
    }
  }
  return {x: w.x, y: w.y + 12, z: w.z + 3};
}

function scyCanReach(st, w, slack = 1) {
  const m = st.mission;
  if (!w) return false;
  const root = {x: m.sx, y: m.sy + scyRootOffset(), z: m.sz}, torso = {x: w.x, y: w.y + 1.05, z: w.z};
  const d = Math.hypot(root.x - torso.x, root.y - torso.y, root.z - torso.z);
  if (!(d <= scyReach() * slack) || m.sy < w.y + 2.1) return false;
  return !scyBlocked(st, root, torso);
}

function scyIntegrate(st, desired, dt, maxSpeed) {
  const m = st.mission;
  let dx = desired.x - m.sx, dy = desired.y - m.sy, dz = desired.z - m.sz;
  const dist = Math.hypot(dx, dy, dz);
  // Arrive smoothly: speed scales down inside 4 units.
  const speed = Math.min(maxSpeed, dist * 1.4);
  let tvx = dist > .001 ? dx / dist * speed : 0, tvy = dist > .001 ? dy / dist * speed : 0, tvz = dist > .001 ? dz / dist * speed : 0;
  // Probe ahead for walls, chamber shells and overhangs; steer around or above them.
  const here = {x: m.sx, y: m.sy, z: m.sz};
  const probe = v => ({x: m.sx + v[0] * .9, y: m.sy + v[1] * .9, z: m.sz + v[2] * .9});
  if (speed > .2 && scyBlocked(st, here, probe([tvx, tvy, tvz]))) {
    let found = false;
    for (const turn of [.7, -.7, 1.4, -1.4]) {
      const c = Math.cos(turn), s = Math.sin(turn);
      const v = [tvx * c + tvz * s, tvy, tvz * c - tvx * s];
      if (!scyBlocked(st, here, probe(v))) { [tvx, tvy, tvz] = v; found = true; break; }
    }
    if (!found) { tvx *= .2; tvz *= .2; tvy = Math.max(tvy, maxSpeed * .6); }
  }
  const k = Math.min(1, SCY.accel * dt);
  m.vx = lerp(m.vx || 0, tvx, k); m.vy = lerp(m.vy || 0, tvy, k); m.vz = lerp(m.vz || 0, tvz, k);
  const actor = {scyphozoa: true, alive: true, x: m.sx, y: m.sy, z: m.sz, yaw: 0};
  const start = actorPosition(actor);
  actor.x += m.vx * dt; actor.y += m.vy * dt; actor.z += m.vz * dt;
  resolveActorMotion(st, actor, start);
  if ([actor.x, actor.y, actor.z].every(Number.isFinite)) { m.sx = actor.x; m.sy = actor.y; m.sz = actor.z; }
  else { m.vx = m.vy = m.vz = 0; }
}

function moveScyphozoa(st, w, dt, close) {
  const m = st.mission;
  const facing = bodyHeading(w);
  const bx = -Math.sin(facing), bz = -Math.cos(facing);   // behind the victim
  const flat = Math.hypot(w.x - m.sx, w.z - m.sz);
  let desired;
  if (close) {
    const lift = w.capture ? w.y - w.capture.floor : 0;
    desired = {x: w.x + bx * SCY.holdBack, y: w.y - lift + LY_COOP.lift + SCY.holdHeight, z: w.z + bz * SCY.holdBack};
  } else if (flat > 14) {
    // Approach from above and behind, staying high until close.
    desired = {x: w.x + bx * 7, y: w.y + SCY.hover + 3.5, z: w.z + bz * 7};
  } else if (flat > 6) desired = {x: w.x + bx * 2.4, y: w.y + SCY.hover, z: w.z + bz * 2.4};
  // Strike position: close behind and above, with the tentacle roots inside reach of the torso.
  else desired = {x: w.x + bx * SCY.strikeBack, y: w.y + SCY.strikeHeight, z: w.z + bz * SCY.strikeBack};
  // Never descend into terrain beneath the body.
  const floor = groundHeightAt(st, m.sx, m.sy, m.sz, 0, true);
  if (floor != null) desired.y = Math.max(desired.y, floor + 3.7);
  const fast = st.mission.converted.length ? SCY.fastSpeed : SCY.speed;
  scyIntegrate(st, desired, dt, close ? fast * 1.3 : fast);
  const want = Math.atan2(w.x - m.sx, w.z - m.sz);
  if (flat > .3) m.heading = lerpAngle(m.heading || 0, want, 1 - Math.exp(-dt * 3));
}

function hoverScyphozoa(st, dt) {
  const m = st.mission;
  m.hoverAt ??= {x: m.sx, y: m.sy, z: m.sz};
  scyIntegrate(st, m.hoverAt, dt, 2);
}

function retreatScyphozoa(st, dt) {
  const m = st.mission;
  const from = missionCaptive(st);
  if (missionAge(st) < 3) {
    const ax = from ? m.sx - from.x : Math.sin(m.heading || 0), az = from ? m.sz - from.z : Math.cos(m.heading || 0);
    const len = Math.max(.1, Math.hypot(ax, az));
    scyIntegrate(st, {x: m.sx + ax / len * 4, y: m.sy + 2.4, z: m.sz + az / len * 4}, dt, 4.5);
    m.hoverAt = null;
  } else hoverScyphozoa(st, dt);
}

// ------------------------------------------------------------------ asset loading and rig discovery
function loadScyphozoa(st) {
  const world=st.exterior;
  return loadWorldObject("scyphozoa").then(scene => {
    if (LYOKO.state !== st || st.exterior!==world) { disposeLyokoObject(scene); return; }
    st.scyArt = buildScyphozoaArt(scene);
    st.scyArt.root.visible = false;
    st.exterior.add(st.scyArt.root);
  }).catch(error => console.error("Scyphozoa model", error));
}

// The GLB packs glass, neural tissue and opaque armour into a single atlas.
// Classify using the authored alpha, independent of the arrival/departure fade.
function styleScyShell(mat) {
  mat.transparent=true;
  mat.roughness=.34;
  mat.metalness=.04;
  mat.customProgramCacheKey=()=>"scy-shell-v1";
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
      float mask=diffuseColor.a/max(.001,opacity);
      vec3 viewDir=normalize(vViewPosition);
      float rim=pow(1.-abs(dot(normal,viewDir)),2.);
      vec3 reflected=reflect(-viewDir,normal);
      float key=max(0.,dot(reflected,normalize(vec3(-.58,.62,.54))));
      float fill=max(0.,dot(reflected,normalize(vec3(.74,.51,.37))));
      float shine=pow(key,46.)+.6*pow(fill,82.);
      if(mask<.265) {
        float glint=1.6*shine+.48*pow(key,9.)+.24*pow(fill,10.);
        outgoingLight=mix(vec3(.015,.65,.51),vec3(.75,1.,.95),min(1.,1.95*rim))+vec3(glint);
        diffuseColor.a=opacity*min(.96,.29+.77*rim+glint);
      } else if(mask<.74) {
        outgoingLight=vec3(.48,.16,.98)+.55*diffuseColor.rgb+vec3(.55,.66,.55)*rim;
        diffuseColor.a=.94*opacity;
      } else {
        outgoingLight=.76*outgoingLight+.38*diffuseColor.rgb+vec3(.085,.055,.095)*rim+.32*shine;
      }
      #include <opaque_fragment>
    `);
  };
}

// The transfer pulse moves along the skinned strands as the hold tightens.
function styleScyTentacle(mat) {
  mat.transparent=true;
  mat.depthWrite=false;
  mat.opacity*=.86;
  const transfer=mat.userData.transfer={value:0};
  const clock=mat.userData.clock={value:0};
  mat.customProgramCacheKey=()=>"scy-strand-transfer-v2";
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{transfer,clock});
    shader.fragmentShader="uniform float transfer, clock;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
      float scyStrandFacing=abs(dot(normalize(vViewPosition),normal));
      float wave=pow(.5+.5*sin(vMapUv.y*22.-clock*8.),5.);
      vec3 charge=mix(vec3(1.,.38,.13),vec3(.97,.12,.6),vMapUv.x);
      vec3 strand=mix(vec3(.105,.68,.9),charge,transfer);
      outgoingLight=mix(strand,vec3(1.,.24,.69),transfer*wave)+vec3(.46)*pow(scyStrandFacing,6.);
      diffuseColor.a=opacity*(.28+.61*smoothstep(.07,.84,scyStrandFacing)+.09*wave);
      #include <opaque_fragment>
    `);
  };
}

// Render a continuous tube through each of the GLB's seven-bone chains.
// All eight share one dynamic buffer. The endpoints are the same joints used
// for capture, so interpolation changes neither reach nor contact timing.
function buildScyStrands(root,chains,source) {
  const T=THREE, steps=35, sides=7;
  const count=chains.length*(steps+1)*sides, geometry=new T.BufferGeometry();
  const attribute=(size,dynamic=false)=>{
    const attr=new T.BufferAttribute(new Float32Array(count*size),size);
    if(dynamic) attr.setUsage(T.DynamicDrawUsage);
    return attr;
  };
  const position=attribute(3,true),normal=attribute(3,true),uv=attribute(2),indices=[];
  const circle=Array.from({length:sides},(_,k)=>[Math.cos(k*2*Math.PI/sides),Math.sin(k*2*Math.PI/sides)]);
  const curves=chains.map((chain,i)=>{
    for(let j=0;j<=steps;j++) {
      const base=(i*(steps+1)+j)*sides;
      for(let k=0;k<sides;k++) {
        uv.setXY(base+k,chain.role==="head"?1:0,j/steps);
        if(j===steps) continue;
        const a=base+k,b=base+(k+1)%sides;
        indices.push(a,b,a+sides,b,b+sides,a+sides);
      }
    }
    return new T.CatmullRomCurve3(chain.joints.map(()=>new T.Vector3()),false,"catmullrom",.47);
  });
  geometry.setAttribute("position",position);geometry.setAttribute("normal",normal);
  geometry.setAttribute("uv",uv);geometry.setIndex(indices);
  const mesh=new T.Mesh(geometry,source.material);
  mesh.name="Scyphozoa strands";mesh.renderOrder=source.renderOrder;
  mesh.frustumCulled=false; source.visible=false;
  root.add(mesh);
  const inverse=new T.Matrix4(),points=Array.from({length:steps+1},()=>new T.Vector3());
  const axis=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),n=new T.Vector3();
  return function update() {
    inverse.copy(root.matrixWorld).invert();
    let index=0;
    for(let i=0;i<chains.length;i++) {
      const chain=chains[i],curve=curves[i];
      readChainJoints(chain);
      curve.points.forEach((p,j)=>p.copy(chain.joints[j]).applyMatrix4(inverse));
      for(let j=0;j<=steps;j++) curve.getPoint(j/steps,points[j]);
      u.set(1,0,0);
      for(let j=0;j<=steps;j++) {
        const p=points[j];
        axis.subVectors(points[Math.min(steps,j+1)],points[Math.max(0,j-1)]).normalize();
        if(Math.abs(axis.dot(u))>.99) u.set(0,1,0);
        v.crossVectors(axis,u).normalize();u.crossVectors(v,axis).normalize();
        const t=j/steps, radius=.028-.009*t+.012*Math.exp(-((t-.955)**2)*550);
        for(const [x,y] of circle) {
          n.copy(u).multiplyScalar(x).addScaledVector(v,y);
          normal.setXYZ(index,n.x,n.y,n.z);
          position.setXYZ(index++,p.x+radius*n.x,p.y+radius*n.y,p.z+radius*n.z);
        }
      }
    }
    position.needsUpdate=normal.needsUpdate=true;
  };
}

function buildScyphozoaArt(scene) {
  const T = THREE;
  const root = new T.Group(), holder = new T.Group();
  root.name = "Scyphozoa";
  holder.rotation.y = Math.PI / 2;      // the asset faces -X; the game faces +Z
  holder.scale.setScalar(SCY.scale);
  scene.position.set(-SCY.axisX, -SCY.bodyY, -SCY.axisZ);
  holder.add(scene); root.add(holder);
  const materials = [];
  let strands;
  scene.traverse(n => {
    if (!n.isMesh) return;
    n.castShadow = true; n.receiveShadow = false; n.frustumCulled = false;
    // One material per mesh so draw order and fades stay independent.
    n.material = n.material.clone();
    const tentacles = /Object_11/.test(n.name), claws = /Object_9/.test(n.name);
    n.renderOrder = tentacles ? 1 : claws ? 2 : 3;
    if (tentacles) {strands=n;styleScyTentacle(n.material);}
    else styleScyShell(n.material);
    n.material.userData.baseOpacity = n.material.opacity ?? 1;
    materials.push(n.material);
  });
  // Bone chains: Tentacle_<Front|Mid|MidB|Back>_<n>.<L|R> and Claw_<Front|Back>_<n>.<L|R>.
  const chains = new Map();
  scene.traverse(b => {
    if (!b.isBone) return;
    const m = /^(Tentacle|Claw)_([A-Za-z]+)_(\d+)\.?([LR])/.exec(b.name);
    if (!m) return;
    const key = `${m[1]}_${m[2]}.${m[4]}`;
    if (!chains.has(key)) chains.set(key, {key, kind: m[1], part: m[2], side: m[4], bones: []});
    chains.get(key).bones.push({index: +m[3], bone: b});
  });
  const list = [...chains.values()].map(c => {
    c.bones.sort((a, b) => a.index - b.index);
    c.bones = c.bones.map(x => x.bone);
    c.rest = c.bones.map(b => b.quaternion.clone());
    return c;
  });
  const tentacles = list.filter(c => c.kind === "Tentacle");
  if (tentacles.length !== 8) console.warn("Scyphozoa rig: expected 8 tentacle chains, found", tentacles.length);
  root.updateMatrixWorld(true);
  const p = new T.Vector3(), q = new T.Vector3();
  for (const c of list) {
    c.lengths = [];
    for (let i = 0; i + 1 < c.bones.length; i++) {
      c.bones[i].getWorldPosition(p); c.bones[i + 1].getWorldPosition(q);
      c.lengths.push(p.distanceTo(q));
    }
    c.lengths.push(c.lengths[c.lengths.length - 1] * .9);   // leaf bone: tip estimate
    c.total = c.lengths.reduce((a, b) => a + b, 0);
    // Each pair has a distinct wave offset (the old name-length seed
    // synchronized Front/MidB and gave the drape a mechanical look).
    c.phase = ({Front:.35, Mid:1.6, MidB:3.15, Back:4.7}[c.part] ?? 0) + (c.side === "L" ? .78 : 0);
    c.lag = new T.Vector2(); c.lagV = new T.Vector2();
    c.joints = c.bones.map(() => new T.Vector3()); c.joints.push(new T.Vector3());
    c.weight = 0;
  }
  // Roles during a capture: two contacts at the temples, two waist wraps, two upper
  // torso and arm restraints, two hip supports. Claws close beside the face.
  const role = {Front: "head", Mid: "waist", MidB: "arms", Back: "hips"};
  for (const c of tentacles) c.role = role[c.part] || "hang";
  for (const c of list) if (c.kind === "Claw") c.role = "claw";
  const updateStrands=strands && tentacles.length===8 ? buildScyStrands(root,tentacles,strands) : null;
  return {root, holder, chains: list, tentacles, materials, updateStrands, fade: 0, pulses: [], pulseT: 0, prevHeading: 0, prevV: new T.Vector3()};
}

// ------------------------------------------------------------------ IK helpers
const _scyV = typeof THREE !== "undefined" ? {
  a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(),
  q: new THREE.Quaternion(), pq: new THREE.Quaternion(), r: new THREE.Quaternion(), y: new THREE.Vector3(0, 1, 0),
} : null;

// FABRIK with the root pinned. joints: Vector3[], lengths: number[] (len = joints-1).
function fabrik(joints, lengths, target, iterations = 8) {
  const n = joints.length, base = joints[0].clone();
  const total = lengths.reduce((a, b) => a + b, 0);
  if (base.distanceTo(target) >= total) {
    // Out of reach: extend straight toward the target without stretching.
    const dir = target.clone().sub(base).normalize();
    for (let i = 1; i < n; i++) joints[i].copy(joints[i - 1]).addScaledVector(dir, lengths[i - 1]);
    return false;
  }
  for (let it = 0; it < iterations; it++) {
    joints[n - 1].copy(target);
    for (let i = n - 2; i >= 0; i--) {
      const d = joints[i].clone().sub(joints[i + 1]).normalize();
      joints[i].copy(joints[i + 1]).addScaledVector(d, lengths[i]);
    }
    joints[0].copy(base);
    for (let i = 1; i < n; i++) {
      const d = joints[i].clone().sub(joints[i - 1]).normalize();
      joints[i].copy(joints[i - 1]).addScaledVector(d, lengths[i - 1]);
    }
    if (joints[n - 1].distanceTo(target) < .01) break;
  }
  return true;
}

// Keep the chain outside the victim's body: a vertical capsule around the spine.
function pushOutsideBody(joints, body, from = 1) {
  for (let i = from; i < joints.length; i++) {
    const p = joints[i];
    if (p.y < body.y0 - .1 || p.y > body.y1 + .15) continue;
    const dx = p.x - body.x, dz = p.z - body.z, r = Math.hypot(dx, dz);
    const need = (p.y > body.headY - .12 ? body.headR : body.r) + .045;
    if (r < need) {
      const s = r > 1e-4 ? need / r : 1;
      p.x = body.x + (r > 1e-4 ? dx * s : need); p.z = body.z + (r > 1e-4 ? dz * s : 0);
    }
  }
}

// Convert world joint positions to local bone rotations, root to tip.
function applyChainPose(chain, weight) {
  if (!_scyV) return;
  const {a, b, q, pq, r, y} = _scyV;
  const bones = chain.bones;
  bones[0].parent.updateWorldMatrix(true, false);
  bones[0].parent.getWorldQuaternion(pq);
  for (let i = 0; i < bones.length; i++) {
    const bone = bones[i];
    // Rest world orientation under the current parent.
    q.copy(pq).multiply(chain.rest[i]);
    a.copy(y).applyQuaternion(q);
    b.copy(chain.joints[i + 1]).sub(chain.joints[i]);
    if (b.lengthSq() < 1e-10) { pq.copy(q); continue; }
    b.normalize();
    r.setFromUnitVectors(a, b);
    const world = r.multiply(q);                   // desired world orientation
    const local = pq.clone().invert().multiply(world);
    const free = bone.quaternion.clone();
    bone.quaternion.copy(free).slerp(local, weight);
    pq.multiply(bone.quaternion);
  }
}

// Read the chain's current joint world positions (after forward kinematics).
function readChainJoints(chain) {
  const bones = chain.bones;
  for (let i = 0; i < bones.length; i++) bones[i].getWorldPosition(chain.joints[i]);
  const last = bones[bones.length - 1];
  const dir = _scyV.y.clone().applyQuaternion(last.getWorldQuaternion(_scyV.q));
  chain.joints[bones.length].copy(chain.joints[bones.length - 1]).addScaledVector(dir, chain.lengths[chain.lengths.length - 1]);
}

// ------------------------------------------------------------------ capture anchors on the victim's skeleton
function victimAnchors(st, w) {
  const T = THREE, out = {}, mod = w.model;
  const feet = new T.Vector3(w.x, w.y, w.z);
  const bone = name => mod?.root?.getObjectByName?.(name);
  const pos = (name, fallbackY) => {
    const b = bone(name);
    if (b) return b.getWorldPosition(new T.Vector3());
    return feet.clone().add(new T.Vector3(0, fallbackY, 0));
  };
  mod?.root?.updateMatrixWorld?.(true);
  out.head = pos("head", 1.62).add(new T.Vector3(0, .09, 0));
  out.chest = pos("chest", 1.27);
  out.hips = pos("hips", .9);
  out.armL = pos("upperArmL", 1.32); out.armR = pos("upperArmR", 1.32);
  out.thighL = pos("thighL", .78); out.thighR = pos("thighR", .78);
  const heading = bodyHeading(w);
  out.right = new T.Vector3(Math.cos(heading), 0, -Math.sin(heading));
  out.forward = new T.Vector3(Math.sin(heading), 0, Math.cos(heading));
  out.body = {x: w.x, z: w.z, y0: w.y + .1, y1: out.head.y + .14, headY: out.head.y - .2, r: .23, headR: .17};
  return out;
}

function captureTargets(chain, anchors, scyRoot) {
  const T = THREE, side = chain.side === "L" ? -1 : 1;
  const ring = (centre, radius, angle) => new T.Vector3(
    centre.x + Math.cos(angle) * radius, centre.y, centre.z + Math.sin(angle) * radius);
  const toward = Math.atan2(scyRoot.z - anchors.hips.z, scyRoot.x - anchors.hips.x);
  if (chain.role === "head") {
    // Gentle contact at the temple: outside the hair silhouette, never over the face.
    return {tip: anchors.head.clone().addScaledVector(anchors.right, side * .15).addScaledVector(anchors.forward, -.02)};
  }
  if (chain.role === "waist") {
    const c = anchors.hips.clone().lerp(anchors.chest, .35);
    return {tip: ring(c, .27, toward + side * 2.6), via: ring(c, .3, toward + side * 1.4)};
  }
  if (chain.role === "arms") {
    const arm = side < 0 ? anchors.armL : anchors.armR;
    const c = anchors.chest.clone().lerp(arm, .55);
    return {tip: ring(c, .25, toward + side * 2.2), via: ring(c, .31, toward + side * 1.2)};
  }
  if (chain.role === "hips") {
    const thigh = side < 0 ? anchors.thighL : anchors.thighR;
    return {tip: ring(thigh, .2, toward + side * 2.3), via: ring(anchors.hips, .32, toward + side * 1.5)};
  }
  return null;
}

// ------------------------------------------------------------------ per-frame animation (all stations)
function animateScyphozoa(st, dt) {
  const art = st.scyArt;
  if (!art || !st.mission) return;
  if (!(dt > 0) || !Number.isFinite(dt)) dt = 1 / 60;
  const m = st.mission, P = LY_PHASE, age = missionAge(st);
  const present = m.phase === P.stalking || m.phase === P.reaching || m.phase === P.grabbing || m.phase === P.returning ||
    (m.phase === P.possessed && age < 4);
  art.fade = clamp(art.fade + dt * (present ? 1.2 : -1.0), 0, 1);
  art.root.visible = art.fade > 0.001 && [m.sx, m.sy, m.sz].every(Number.isFinite);
  if (!art.root.visible) { art.pulses.forEach(p => { p.sprite.visible = false; }); return; }
  for (const mat of art.materials) {
    mat.opacity = mat.userData.baseOpacity * art.fade;
    mat.transparent = true;
  }
  // Low-frequency hover and small banking on top of the authoritative position.
  const t = st.elapsed;
  const bob = .12 * Math.sin(t * 1.15) + .05 * Math.sin(t * 2.3 + 1.1);
  art.root.position.set(m.sx, m.sy + bob, m.sz);
  const heading = Number.isFinite(m.heading) ? m.heading : 0;
  art.root.rotation.y = lerpAngle(art.root.rotation.y, heading, 1 - Math.exp(-dt * 4));
  const turn = Math.atan2(Math.sin(heading - art.prevHeading), Math.cos(heading - art.prevHeading)) / dt;
  art.prevHeading = heading;
  const vel = new THREE.Vector3(m.vx || 0, m.vy || 0, m.vz || 0);
  if (!vel.toArray().every(Number.isFinite)) vel.set(0, 0, 0);
  const accel = vel.clone().sub(art.prevV).divideScalar(dt);
  art.prevV.copy(vel);
  art.root.rotation.z = lerp(art.root.rotation.z, clamp(-turn * .05, -.12, .12), 1 - Math.exp(-dt * 3));
  art.root.rotation.x = lerp(art.root.rotation.x, clamp(vel.length() * .018, 0, .1), 1 - Math.exp(-dt * 3));
  art.root.updateMatrixWorld(true);
  // Inertia: the tentacles trail against the body's acceleration in its own frame.
  const inv = art.root.quaternion.clone().invert();
  const localAcc = accel.clone().applyQuaternion(inv), localV = vel.clone().applyQuaternion(inv);
  const captive = missionCaptive(st);
  const holding = (m.phase === P.reaching || m.phase === P.grabbing) && captive?.alive;
  const releasing = (m.phase === P.returning || m.phase === P.possessed) &&
    captive?.alive && age < LY_COOP.release;
  const spread = m.phase === P.reaching ? Math.sin(Math.PI * clamp(age / LY_COOP.reachTime,0,1)) : 0;
  const contact = m.phase === P.reaching ? clamp((age / LY_COOP.reachTime-.30)/.70,0,1) :
    m.phase === P.grabbing ? 1 : releasing ? 1-clamp(age/LY_COOP.release,0,1) : 0;
  const target=contact*contact*(3-2*contact);
  const keyDrain=!!st.sector5?.downloading;
  for(const {userData} of art.materials) if(userData.transfer) {
    userData.clock.value=t;
    userData.transfer.value=lerp(userData.transfer.value,target,1-Math.exp(-dt*6));
  }
  const anchors = (holding || releasing) && captive ? victimAnchors(st, captive) : null;
  const rootWorld = new THREE.Vector3(m.sx, m.sy + scyRootOffset(), m.sz);
  animateCaptureFlare(art,anchors,m.phase===P.grabbing?age:-1);
  for (const c of art.chains) {
    // Spring-damped lag per chain.
    const k = 14, damp = 5.5;
    c.lagV.x += (-localAcc.x * .012 - localV.x * .09 - c.lag.x * k - c.lagV.x * damp) * dt;
    c.lagV.y += (-localAcc.z * .012 - localV.z * .13 - c.lag.y * k - c.lagV.y * damp) * dt;
    c.lag.addScaledVector(c.lagV, dt);
    c.lag.clampLength(0, .35);
    const n = c.bones.length;
    const claw = c.kind === "Claw";
    for (let i = 0; i < n; i++) {
      const along = (i + 1) / n;
      const free=1-target;
      const amp = claw ? .05 : (.035 + .19*along*along + free*(.06+.04*along*along));
      const wave = amp * Math.sin(t * (claw ? 1.4 : 1.05) + c.phase - i * .55) + amp * .45 * Math.sin(t * 1.9 + c.phase * 1.7 - i * .8);
      const sway = amp * .6 * Math.sin(t * .8 + c.phase * .6 - i * .4);
      // Spread the free ends in alternating arcs instead of a single rigid skirt.
      const curl=claw?0:(free*Math.cos(along*Math.PI)*.125 + spread*.21*Math.sin(along*Math.PI))*(c.side==="L"?1:-1);
      const e = new THREE.Euler(wave + c.lag.y * along, 0, curl+sway + c.lag.x * along);
      c.bones[i].quaternion.copy(c.rest[i]).multiply(new THREE.Quaternion().setFromEuler(e));
    }
    c.weight = lerp(c.weight, target, 1 - Math.exp(-dt * 9));
    if (c.weight < .002 || !anchors || !c.role || c.role === "hang") continue;
    if (c.role === "claw") {
      // Claws curl toward the victim's shoulders during the hold.
      for (let i = 0; i < n; i++) c.bones[i].quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.35 * c.weight * (i + 1) / n, 0, 0)));
      continue;
    }
    art.root.updateMatrixWorld(true);
    readChainJoints(c);
    const goal = captureTargets(c, anchors, rootWorld);
    if (!goal) continue;
    // Staged reach: waist wraps first, then the torso and arms, contacts at the head last.
    const order = {waist: 0, arms: .12, hips: .20, head: .34}[c.role] ?? 0;
    const stage = m.phase === P.grabbing ? clamp((age + .48 - order) / .48, 0, 1) :
      m.phase === P.reaching ? clamp((age / LY_COOP.reachTime-.20)*1.23 - order, 0, 1) :
      // Let the temple lines peel away before the waist instead of dropping all contacts together.
      1-clamp(age/LY_COOP.release + order*.7,0,1);
    const w = c.weight * stage;
    if (w < .002) continue;
    if (goal.via) {
      // Bend through a point beside the body so the wrap stays outside the torso.
      const mid = Math.max(1, c.joints.length - 3);
      fabrik(c.joints.slice(0, mid + 1), c.lengths.slice(0, mid), goal.via, 6);
    }
    fabrik(c.joints, c.lengths, goal.tip, 10);
    pushOutsideBody(c.joints, anchors.body, 2);
    fabrik(c.joints, c.lengths, c.joints[c.joints.length - 1].clone(), 4);
    applyChainPose(c, w);
  }
  art.root.updateMatrixWorld(true);
  if(art.updateStrands) art.updateStrands();
  updateTransferPulses(st, art, dt, m.phase === P.grabbing && age > .56 ? age : -1,
    keyDrain?(st.sector5.aelitaDrain||0)/100:age/LY_GRAB_TIME);
}

// Low-profile waist/shoulder bands at the moment the tether grabs. They are
// procedural, not a billboard that obscures the captive's face.
function animateCaptureFlare(art,anchors,age) {
  const pulse=anchors && age>=0 && age<.64 &&
    !(typeof lyReducedMotion==="function" && lyReducedMotion()) ? Math.sin(Math.PI*age/.64) : 0;
  if(!art.flare && pulse>.005) {
    art.flare=[0,1].map(i=>{
      const m=new THREE.Mesh(new THREE.TorusGeometry(i?.305:.31,.013,6,38,Math.PI*1.86),
        new THREE.MeshBasicMaterial({color:i?0xff5338:0xffa255,transparent:true,opacity:0,
          blending:THREE.AdditiveBlending,depthWrite:false}));
      m.name="Scyphozoa capture flare";
      art.root.add(m);
      return m;
    });
  }
  art.flare?.forEach((r,i)=>{
    r.visible=pulse>.005;
    if(!r.visible) return;
    r.position.copy(art.root.worldToLocal(anchors.hips.clone().lerp(anchors.chest,i?.90:.27)));
    r.rotation.set(Math.PI*.46, i?.32:-.28, i?1.2:.35);
    r.scale.setScalar(1+age*.42);
    r.material.opacity=pulse*(i?.47:.66)*art.fade;
  });
}

// Pale gold-to-magenta energy traces travel toward the head contacts during the hold.
function updateTransferPulses(st, art, dt, age, progress=0) {
  const T = THREE;
  const heads = art.tentacles.filter(c => c.role === "head" && c.weight > .5);
  if (age >= 0 && heads.length) {
    art.pulseT -= dt * (progress>.90 ? 1.65 : 1);
    if (art.pulseT <= 0) {
      art.pulseT = SCY.pulseEvery;
      for (const chain of heads) {
        let pulse = art.pulses.find(p => !p.active);
        if (!pulse) {
          const sprite = makeGlowSprite(0xffc1a3, .26, .85);
          sprite.material = sprite.material.clone();
          st.disposables.push(sprite.material);
          art.root.parent?.add(sprite);
          pulse = {sprite};
          art.pulses.push(pulse);
        }
        Object.assign(pulse, {active: true, chain, u: 0});
      }
    }
  }
  const pink = new T.Color(0xf891da), gold = new T.Color(0xffcfaa);
  for (const p of art.pulses) {
    if (!p.active) { p.sprite.visible = false; continue; }
    p.u += dt * 1.35;
    if (p.u >= 1 || age < 0) { p.active = false; p.sprite.visible = false; continue; }
    readChainJoints(p.chain);
    const joints = p.chain.joints, f = p.u * (joints.length - 1), i = Math.min(joints.length - 2, Math.floor(f));
    p.sprite.position.copy(joints[i]).lerp(joints[i + 1], f - i);
    p.sprite.material.color.copy(pink).lerp(gold, p.u);
    p.sprite.material.opacity = .75 * Math.sin(Math.PI * p.u) * art.fade;
    p.sprite.scale.setScalar(.16 + .10 * Math.sin(Math.PI * p.u));
    p.sprite.visible = true;
  }
}

// ------------------------------------------------------------------ the captive's restrained pose
// Absolute limb rotations follow the conventions of riderClip() in lyoko-world.js.
const LY_CAPTURE_POSE = {
  chest: [-.12, 0, 0], head: [.20, 0, 0],
  thighL: [-.13, 0, .06], thighR: [-.18, 0, -.06], shinL: [.42, 0, 0], shinR: [.34, 0, 0],
  footL: [.27, 0, 0], footR: [.26, 0, 0],
  upperArmL: [.14, 0, -.16], upperArmR: [.12, 0, .17], forearmL: [-.40, 0, 0], forearmR: [-.37, 0, 0],
};
const LY_CAPTURE_BRACE = {
  chest: [-.23,0,0],head:[-.12,0,0],
  thighL:[-.25,0,.14],thighR:[-.14,0,-.12],shinL:[.48,0,0],shinR:[.29,0,0],
  upperArmL:[-.31,0,-.57],upperArmR:[-.22,0,.49],forearmL:[-.96,0,0],forearmR:[-.81,0,0],
};

function captureWeight(st, w) {
  const m = st.mission;
  if (!m || w.charId !== m.target || !w.alive) return 0;
  const age = missionAge(st), P=LY_PHASE;
  // The reach is visual: the gameplay lift/lock begins only on grabbing.
  if(m.phase===P.reaching) return .43*clamp((age/LY_COOP.reachTime-.36)/.64,0,1);
  if(m.phase===P.grabbing) return lerp(.43,1,clamp(age/.29,0,1));
  if(m.phase===P.returning || (m.phase===P.possessed && w.corrupt))
    return 1-clamp(age/LY_COOP.release,0,1);
  return 0;
}

function applyCapturePose(st, w, dt) {
  const weight=captureWeight(st,w),mod=w.model;
  if(!mod || weight<=0) return;
  const age=missionAge(st),phase=st.mission.phase,P=LY_PHASE;
  const bracing=phase===P.reaching?1:phase===P.grabbing?1-clamp(age/.65,0,1):0;
  const falling=(phase===P.returning || phase===P.possessed) ?
    Math.sin(Math.PI*clamp(age/LY_COOP.release,0,1)) : 0;
  const reduced=typeof lyReducedMotion==="function" && lyReducedMotion();
  const reflex=reduced?0:bracing*.18;
  const q=new THREE.Quaternion(),e=new THREE.Euler();
  if(mod.root?.getObjectByName) {
    for(const [name,settled] of Object.entries(LY_CAPTURE_POSE)) {
      const bone=mod.root.getObjectByName(name);
      if(!bone?.isBone) continue;
      const open=LY_CAPTURE_BRACE[name]||settled;
      const [x,y,z]=settled.map((v,i)=>lerp(v,open[i],bracing));
      const side=name.endsWith("R")?1:-1;
      const pulse=name.startsWith("thigh") || name.startsWith("upperArm") ?
        reflex*Math.sin(age*15+side*1.3) : 0;
      // On release, shoulders/chin drop and knees yield; the gameplay foot
      // altitude remains entirely owned by lowerCaptive / landT.
      const slump=name==="chest"?.33*falling:name==="head"?.27*falling:
        name.startsWith("shin")?.20*falling:0;
      if(typeof savePoseBone==="function") savePoseBone(mod,bone);
      q.setFromEuler(e.set(x+pulse+slump,y,z));
      bone.quaternion.slerp(q,weight);
    }
  }
  if(mod.rig) {
    const r=mod.rig, swing=reflex*Math.sin(age*15);
    r.legL.rotation.x=lerp(r.legL.rotation.x,-.15+swing,weight);
    r.legR.rotation.x=lerp(r.legR.rotation.x,-.15-swing,weight);
    r.armL.rotation.x=lerp(r.armL.rotation.x,-bracing*.31,weight);
    r.armR.rotation.x=lerp(r.armR.rotation.x,-bracing*.22,weight);
  }
}
