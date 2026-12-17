// Avatar lifecycle visuals: virtualization (assembly from a vector framework and
// data fragments), devirtualization (surface deletion, exposed framework, final
// erasure) and the corruption status effect. Every effect runs on the warrior's
// own loaded model with per-entity material clones, so one warrior's transition or
// corruption never changes another warrior or a cached asset.
const LY_FX = {
  virt: {frame: .2, rebuild: .65, land: .45},              // s: framework, surface reconstruction, landing
  devirt: {react: .15, breakup: .42, vector: .25, erase: .15},
  hover: .7,               // assembly height above the landing point when headroom permits
  cell: .055,              // patch size of the surface mask, avatar units
  crease: 38,              // degrees: framework lines follow creases and open edges
  fragments: 96,           // per transition (desktop); reduced devices use fewer
  pool: 640,
  glow: 0xb8e9ff, line: 0xdff6ff,
  fragmentColors: [0xf3fcff, 0xb8e9ff, 0x64bdeb],
  // Retain the shipped costumes. Possession reads in the eyes first, with
  // only a restrained residual shadow at normal gameplay camera distance.
  corrupt: {rim: 0x995366, tint: 0xa49199, shot: 0x8f2c9e},
  corruptProfiles: {0: 1, 1: .7, 2: 1, 3: 1, 4: 1},          // per-character overlay intensity
};

// Eye positions measured on the shipped 1.8 m bind meshes (+Z is forward).
// Aelita has separate eye meshes. The other four have baked eyes on their
// head meshes, so the glyph is masked to each pupil rather than floating in 3D.
const LY_POSSESSION_EYES=[
  [.073,1.469,.026], [.082,1.509,.027], [.067,1.554,.021],
  [.066,1.504,.021], [.067,1.531,.022],
];

function lyReducedMotion() {
  try {
    if (localStorage.getItem("ly-reduced-motion") === "1") return true;
  } catch (e) { /* storage unavailable */ }
  return !!(typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

const LY_FX_PARS = `
uniform float uLyReveal;
uniform float uLyFrame;
uniform float uLyEdge;
uniform float uLyCorrupt;
uniform float uLyPossessionSeal;
uniform float uLyPossessionShock;
uniform vec3 uLyEyeFit;
uniform float uLyTime;
uniform float uLyFlash;
uniform float uLyLine;
uniform vec3 uLyGlow;
uniform vec3 uLyRim;
uniform vec3 uLyTint;
uniform vec3 uLyCenter;
uniform float uLySpan;
uniform float uLyCell;
varying vec3 vLyPos;
varying vec3 vLyBind;
float lyHash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float lyOrder() {
  vec3 d = vLyPos - uLyCenter;
  float radial = clamp(length(d * vec3(1.0, .82, 1.0)) / uLySpan, 0.0, 1.0);
  return clamp(mix(radial, lyHash(floor(vLyPos / uLyCell)), .42), 0.0, 1.0);
}
`;

// ------------------------------------------------------------------ per-entity materials
function ensureAvatarFx(st, w) {
  const mod = w.model;
  if (!mod?.root || typeof THREE === "undefined") return null;
  if (mod.fx) return mod.fx;
  const T = THREE;
  const uniforms = {
    uLyReveal: {value: 1}, uLyFrame: {value: 0}, uLyEdge: {value: .07}, uLyCorrupt: {value: 0},
    uLyTime: {value: 0}, uLyFlash: {value: 0}, uLyLine: {value: 0},
    uLyPossessionSeal: {value: 0}, uLyPossessionShock: {value: 0},
    uLyEyeFit: {value: new T.Vector3(...(LY_POSSESSION_EYES[w.charId]||LY_POSSESSION_EYES[0]))},
    uLyGlow: {value: new T.Color(LY_FX.glow)}, uLyRim: {value: new T.Color(LY_FX.corrupt.rim)},
    uLyTint: {value: new T.Color(LY_FX.corrupt.tint)},
    uLyCenter: {value: new T.Vector3(0, 1.1, 0)}, uLySpan: {value: 1.15}, uLyCell: {value: LY_FX.cell},
    uLyAvatarInv: {value: new T.Matrix4()},
  };
  const fx = {uniforms, meshes: [], lines: [], originals: []};
  mod.root.traverse(n => {
    if (!n.isMesh || n.isSprite || n.userData.lyFx === false) return;
    // Wings, shields, vehicles and glow cards keep their own materials.
    if (mod.wings && isDescendant(n, mod.wings)) return;
    if (mod.shield === n || (mod.hover && isDescendant(n, mod.hover)) || n === mod.ice || n === mod.marker) return;
    const mats = [].concat(n.material);
    if (mats.some(mat => mat.blending === T.AdditiveBlending)) return;
    fx.originals.push({mesh: n, material: n.material});
    const role=n.name.toLowerCase().replace(/[^a-z]/g,"");
    const eyeMesh=mod.source==="glb" && (w.charId===1 ? ["lefteye","righteye"].includes(role) : role==="headandhair");
    const clones = mats.map(mat => patchAvatarMaterial(mat.clone(), uniforms, eyeMesh));
    n.material = Array.isArray(n.material) ? clones : clones[0];
    fx.meshes.push(n);
  });
  mod.fx = fx;
  return fx;
}

function isDescendant(node, root) {
  for (let p = node; p; p = p.parent) if (p === root) return true;
  return false;
}

function patchAvatarMaterial(mat, uniforms, eyeMesh=false) {
  const rim = !mat.isMeshBasicMaterial;
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 uLyAvatarInv;\nvarying vec3 vLyPos;\nvarying vec3 vLyBind;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvLyPos = (uLyAvatarInv * modelMatrix * vec4(transformed, 1.0)).xyz; vLyBind = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + LY_FX_PARS)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        float lyO = lyOrder();
        if (uLyReveal < .999 && lyO > uLyReveal) discard;
        float lyGlowEdge = uLyReveal < .999 ? 1.0 - smoothstep(0.0, uLyEdge, uLyReveal - lyO) : 0.0;`)
      .replace("#include <opaque_fragment>", `#include <opaque_fragment>
        vec3 lyCol = gl_FragColor.rgb;
        if (uLyCorrupt > .001) {
          float lyG = dot(lyCol, vec3(.299, .587, .114));
          lyCol = mix(lyCol, vec3(lyG), .15 * uLyCorrupt) * mix(1.0, .84, uLyCorrupt);
          lyCol = mix(lyCol, lyCol * uLyTint * 1.35, .15 * uLyCorrupt);
          ${rim ? "float lyF = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.4); lyCol += uLyRim * lyF * .23 * uLyCorrupt;" : ""}
        }
        // A short warm sweep at the conversion, not persistent violet neon.
        lyCol += vec3(.6, .14, .035) * uLyPossessionShock *
          exp(-38.0 * abs(vLyBind.y - mix(.98, 1.54, 1.0-uLyPossessionShock)));
        ${eyeMesh ? `
        if(uLyPossessionSeal>.001 && vLyBind.z>.043) {
          vec2 mark=(vec2(abs(vLyBind.x),vLyBind.y) - uLyEyeFit.xy)/uLyEyeFit.z;
          float ry=mark.y*1.13;
          float ring=1.0-smoothstep(.09,.17,abs(length(vec2(mark.x,ry))-.56));
          float pupil=1.0-smoothstep(.14,.23,length(mark));
          float stem=(1.0-smoothstep(.085,.15,abs(mark.x))) * smoothstep(.31,.46,abs(mark.y)) *
            (1.0-smoothstep(.82,.98,abs(mark.y)));
          float cross=(1.0-smoothstep(.075,.14,abs(mark.y))) * smoothstep(.46,.52,abs(mark.x)) *
            (1.0-smoothstep(.78,.95,abs(mark.x)));
          float eye=max(max(pupil,ring),max(stem,cross));
          lyCol=mix(lyCol,vec3(.025,.008,.016),eye*uLyPossessionSeal);
        }` : ""}
        lyCol = mix(lyCol, uLyGlow, lyGlowEdge * .9) + uLyGlow * uLyFlash;
        gl_FragColor.rgb = lyCol;`);
  };
  mat.customProgramCacheKey = () => "lyfx2" + (rim ? "r" : "b") + (eyeMesh ? "eyes" : "body");
  mat.needsUpdate = true;
  return mat;
}

// ------------------------------------------------------------------ vector framework (skinned feature lines)
function featureEdgeIndex(geometry, creaseDeg = LY_FX.crease) {
  if (geometry.userData.lyEdges) return geometry.userData.lyEdges;
  const pos = geometry.attributes.position, index = geometry.index;
  const count = index ? index.count : pos.count;
  const vid = i => (index ? index.getX(i) : i);
  // Weld coincident vertices (texture seams) by quantized position.
  const weld = new Map(), canon = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const key = Math.round(pos.getX(i) * 2e3) + "," + Math.round(pos.getY(i) * 2e3) + "," + Math.round(pos.getZ(i) * 2e3);
    let id = weld.get(key);
    if (id === undefined) { id = weld.size; weld.set(key, id); }
    canon[i] = id;
  }
  const cos = Math.cos(creaseDeg * Math.PI / 180), edges = new Map(), out = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const n = weld.size;
  for (let t = 0; t + 2 < count; t += 3) {
    const v = [vid(t), vid(t + 1), vid(t + 2)];
    a.fromBufferAttribute(pos, v[0]); b.fromBufferAttribute(pos, v[1]); c.fromBufferAttribute(pos, v[2]);
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    if (normal.lengthSq() < 1e-14) continue;
    normal.normalize();
    for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
      const ci = canon[v[i]], cj = canon[v[j]];
      if (ci === cj) continue;
      const key = ci < cj ? ci * n + cj : cj * n + ci;
      const seen = edges.get(key);
      if (!seen) edges.set(key, {normal, a: v[i], b: v[j], shared: false});
      else if (!seen.shared) {
        seen.shared = true;
        if (seen.normal.dot(normal) < cos) out.push(seen.a, seen.b);
      }
    }
  }
  for (const e of edges.values()) if (!e.shared) out.push(e.a, e.b);   // open edges and silhouettes of separate parts
  const result = new Uint32Array(out);
  geometry.userData.lyEdges = result;
  return result;
}

function ensureFramework(st, w) {
  const fx = ensureAvatarFx(st, w);
  if (!fx || fx.lines.length) return fx;
  const T = THREE;
  for (const mesh of fx.meshes) {
    const edgeIndex = featureEdgeIndex(mesh.geometry);
    if (!edgeIndex.length) continue;
    const geo = new T.BufferGeometry();
    for (const name of ["position", "skinIndex", "skinWeight"]) {
      if (mesh.geometry.attributes[name]) geo.setAttribute(name, mesh.geometry.attributes[name]);
    }
    geo.setIndex(new T.BufferAttribute(edgeIndex, 1));
    const skinned = !!mesh.isSkinnedMesh;
    const uniforms = {...fx.uniforms,
      bindMatrix: {value: skinned ? mesh.bindMatrix : new T.Matrix4()},
      bindMatrixInverse: {value: skinned ? mesh.bindMatrixInverse : new T.Matrix4()},
      boneTexture: {value: null}};
    const mat = new T.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      defines: skinned ? {USE_SKINNING: ""} : {},
      vertexShader: `#include <common>
        #include <skinning_pars_vertex>
        uniform mat4 uLyAvatarInv;
        varying vec3 vLyPos;
        void main() {
          #include <skinbase_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          #include <project_vertex>
          vLyPos = (uLyAvatarInv * modelMatrix * vec4(transformed, 1.0)).xyz;
        }`,
      fragmentShader: LY_FX_PARS + `
        void main() {
          float o = lyOrder();
          // Lines show where the body is framed but its surface is absent.
          if (o > uLyFrame || o < uLyReveal - uLyEdge * .35) discard;
          gl_FragColor = vec4(uLyGlow * 1.15, .9 * uLyLine);
        }`,
    });
    const lines = new T.LineSegments(geo, mat);
    lines.frustumCulled = false;
    lines.visible = false;
    lines.renderOrder = 5;
    lines.userData.lyFx = false;
    lines.userData.source = mesh;
    mesh.add(lines);
    fx.lines.push(lines);
  }
  return fx;
}

// ------------------------------------------------------------------ data fragments (pooled instances)
function ensureFragmentPool(st) {
  if (st.fragPool || !st.scene) return st.fragPool;
  const T = THREE;
  const size = (st.isSwiftShader || isTouchDevice?.()) ? 240 : LY_FX.pool;
  const geo = new T.BoxGeometry(1, 1, 1);
  const mat = new T.MeshBasicMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false});
  const mesh = new T.InstancedMesh(geo, mat, size);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(size * 3), 3);
  mesh.frustumCulled = false;
  mesh.count = size;
  const zero = new T.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < size; i++) mesh.setMatrixAt(i, zero);
  mesh.instanceMatrix.needsUpdate = true;
  st.scene.add(mesh);
  st.disposables.push(geo, mat);
  st.fragPool = {mesh, size, items: Array.from({length: size}, () => ({live: false})), zero, m: new T.Matrix4(),
    q: new T.Quaternion(), s: new T.Vector3(), p: new T.Vector3(), c: new T.Color()};
  return st.fragPool;
}

function claimFragments(pool, n) {
  const out = [];
  for (let i = 0; i < pool.size && out.length < n; i++) if (!pool.items[i].live) { pool.items[i].live = true; pool.items[i].slot = i; out.push(pool.items[i]); }
  return out;
}

function sampleAvatarSurface(w, n, rng) {
  const T = THREE, pts = [], mod = w.model, meshes = mod?.fx?.meshes || [];
  if (!meshes.length) return pts;
  mod.root.updateMatrixWorld(true);
  const v = new T.Vector3();
  for (let k = 0; k < n; k++) {
    const mesh = meshes[Math.floor(rng() * meshes.length)];
    const count = mesh.geometry.attributes.position.count;
    const i = Math.floor(rng() * count);
    if (mesh.isSkinnedMesh) mesh.getVertexPosition(i, v); else v.fromBufferAttribute(mesh.geometry.attributes.position, i);
    v.applyMatrix4(mesh.matrixWorld);
    if ([v.x, v.y, v.z].every(Number.isFinite)) pts.push(v.clone());
  }
  return pts;
}

// ------------------------------------------------------------------ transitions
function avatarTransitionActive(w) { return !!(w.transition && !w.transition.done); }

function beginAvatarTransition(st, w, kind, opts = {}) {
  const prev = w.transition;
  if (prev && !prev.done && prev.kind === kind && st.elapsed - prev.start < .5) return;   // duplicate event
  if (prev) endTransitionFragments(st, prev);
  const timing = kind === "virt" ? LY_FX.virt : LY_FX.devirt;
  const duration = Object.values(timing).reduce((a, b) => a + b, 0);
  const seed = ((w.charId + 1) * 7919 + (kind === "virt" ? 17 : 91) + Math.round((st.seed || 1) % 100003)) >>> 0;
  w.transition = {kind, start: st.elapsed + (opts.delay || 0), duration, timing, seed, permanent: !!opts.permanent,
    at: {x: w.x, y: w.y, z: w.z, yaw: bodyHeading(w)}, done: false, fragments: null, kindCode: opts.kind ?? 0};
  if (kind === "virt") {
    // Assemble above the landing point when there is headroom, at floor level otherwise.
    const head = {x: w.x, y: w.y + 1.9, z: w.z}, top = {x: w.x, y: w.y + 1.9 + LY_FX.hover + .2, z: w.z};
    let room = LY_FX.hover;
    if (w.inTower || (st.terrain && sectorWallHit(st.terrain, head, top, true) < 1)) room = 0;
    for (const c of st.ceilings || []) if (w.x > c.minX && w.x < c.maxX && w.z > c.minZ && w.z < c.maxZ && c.minY > w.y) room = Math.min(room, Math.max(0, c.minY - w.y - 2.2));
    w.transition.hover = room;
    lyPlaySfx("virt");
  } else lyPlaySfx("devirt");
}

function endTransitionFragments(st, tr) {
  const pool = st.fragPool;
  if (!pool || !tr.fragments) return;
  for (const f of tr.fragments) { f.live = false; pool.mesh.setMatrixAt(f.slot, pool.zero); }
  pool.mesh.instanceMatrix.needsUpdate = true;
  tr.fragments = null;
}

function clearAvatarEffects(st, w) {
  if (w.transition) endTransitionFragments(st, w.transition);
  w.transition = null;
  const fx = w.model?.fx;
  if (!fx) return;
  for (const line of fx.lines) { line.removeFromParent(); line.geometry.dispose(); line.material.dispose(); }
  fx.lines = [];
}

// Transition progress values for a time t (s) since the start.
function transitionState(tr, t) {
  const T = tr.timing;
  if (tr.kind === "virt") {
    const frame = clamp(t / T.frame, 0, 1);
    const rebuild = clamp((t - T.frame) / T.rebuild, 0, 1);
    const land = clamp((t - T.frame - T.rebuild) / T.land, 0, 1);
    return {frame: Math.min(1, frame * 1.05), reveal: rebuild <= 0 ? 0 : rebuild, line: frame * (1 - land), land,
      flash: land > 0 ? Math.max(0, .55 - land * 2.2) : 0};
  }
  const react = clamp(t / T.react, 0, 1);
  const breakup = clamp((t - T.react) / T.breakup, 0, 1);
  const vector = clamp((t - T.react - T.breakup) / T.vector, 0, 1);
  const erase = clamp((t - T.react - T.breakup - T.vector) / T.erase, 0, 1);
  return {react, reveal: 1 - breakup, frame: 1 - erase, line: Math.min(1, breakup * 2) * (1 - erase), erase, vector, flash: 0};
}

function possessionArtState(st,w,reduced) {
  if(!w.corrupt || !w.alive) return {seal:0,shock:0};
  const m=st.mission;
  // Replicas can first see the possessed flag well after the transition.
  // Only run the flash during the actual authoritative release window.
  const reveal=m?.target===w.charId && (m.phase===LY_PHASE.possessed || m.phase===LY_PHASE.returning)
    ? Math.max(0,missionAge(st)) : Infinity;
  return {seal:reduced?1:clamp((reveal-.12)/.21,0,1),
    shock:reduced?0:clamp(1-reveal/.33,0,1)*clamp(reveal/.07,0,1)};
}

function updateAvatarTransitions(st, dt) {
  const pool = ensureFragmentPool(st);
  const reduced = lyReducedMotion();
  let dirty = false;
  for (const w of missionEntities(st)) {
    const mod = w.model;
    if (!mod?.root) continue;
    const fx = mod.fx || (w.corrupt ? ensureAvatarFx(st,w) : null);
    if (fx) {
      fx.uniforms.uLyTime.value = st.elapsed;
      mod.root.updateMatrixWorld(true);
      fx.uniforms.uLyAvatarInv.value.copy(mod.root.matrixWorld).invert();
      // Corruption status effect eases in and out with the authoritative state.
      const want = w.corrupt ? (LY_FX.corruptProfiles[w.charId] ?? 1) : 0;
      // The pupil mark follows the latched state exactly; the shading can ease out.
      const {seal,shock}=possessionArtState(st,w,reduced);
      fx.uniforms.uLyPossessionSeal.value=seal;
      fx.uniforms.uLyPossessionShock.value=shock;
      const cur = fx.uniforms.uLyCorrupt.value;
      fx.uniforms.uLyCorrupt.value = cur + (want - cur) * (1 - Math.exp(-dt * (want > cur ? 4.2 : 6)));
    }
    const tr = w.transition;
    if (!tr || tr.done) continue;
    const t = st.elapsed - tr.start;
    if (t < 0) { if (fx) fx.uniforms.uLyReveal.value = tr.kind === "virt" ? 0 : 1; mod.root.visible = tr.kind !== "virt" && mod.root.visible; continue; }
    const f = ensureFramework(st, w);
    if (!f) continue;
    const s = transitionState(tr, t);
    const u = f.uniforms;
    u.uLyReveal.value = s.reveal; u.uLyFrame.value = s.frame; u.uLyLine.value = s.line;
    u.uLyFlash.value = reduced ? 0 : s.flash;
    for (const line of f.lines) {
      line.visible = s.line > .01;
      const src = line.userData.source;
      if (src.isSkinnedMesh && src.skeleton) {
        if (!src.skeleton.boneTexture && src.skeleton.computeBoneTexture) src.skeleton.computeBoneTexture();
        line.material.uniforms.boneTexture.value = src.skeleton.boneTexture;
      }
    }
    for (const mesh of f.meshes) mesh.castShadow = tr.kind === "virt" ? s.reveal > .8 : s.reveal > .85;
    // Fragments: inward during assembly, outward and upward during deletion.
    if (pool && !tr.fragments && t >= 0) {
      const rng = mulberry32(tr.seed);
      const n = Math.round((reduced || pool.size < LY_FX.pool ? .45 : 1) * LY_FX.fragments);
      const pts = sampleAvatarSurface(w, n, rng);
      const chest = new THREE.Vector3(tr.at.x, tr.at.y + 1.1 + (tr.hover || 0), tr.at.z);
      tr.fragments = claimFragments(pool, pts.length).map((frag, i) => {
        const p = pts[i], out = p.clone().sub(chest);
        out.y *= .6; out.normalize();
        out.x += (rng() - .5) * .5; out.y += (rng() - .5) * .5; out.z += (rng() - .5) * .5;
        const radial = clamp(p.distanceTo(chest) / 1.15, 0, 1), order = clamp(.58 * radial + .42 * rng(), 0, 1);
        return Object.assign(frag, {p, out: out.normalize(), order, size: (.018 + rng() * .08) * (reduced ? .8 : 1),
          color: LY_FX.fragmentColors[Math.floor(rng() * 3)], spin: rng() * 6, dist: .35 + rng() * .55});
      });
    }
    if (pool && tr.fragments) {
      for (const frag of tr.fragments) {
        let alpha = 0, pos;
        if (tr.kind === "virt") {
          const arrive = tr.timing.frame + frag.order * tr.timing.rebuild;
          const k = clamp((t - .05) / Math.max(.05, arrive - .05), 0, 1), ease = 1 - (1 - k) * (1 - k);
          pos = pool.p.copy(frag.p).addScaledVector(frag.out, frag.dist * (1 - ease));
          alpha = t > arrive ? 0 : Math.min(1, t * 6) * (.6 + .4 * k);
        } else {
          const emit = tr.timing.react + (1 - frag.order) * tr.timing.breakup;
          const life = clamp((t - emit) / .55, 0, 1);
          pos = pool.p.copy(frag.p).addScaledVector(frag.out, life * frag.dist * 1.6);
          pos.y += life * life * .6;
          alpha = t < emit ? 0 : (1 - life);
        }
        pool.c.setHex(frag.color).multiplyScalar(alpha);
        pool.mesh.setColorAt(frag.slot, pool.c);
        pool.q.setFromAxisAngle(pool.s.set(.3, 1, .2).normalize(), frag.spin + t * 3);
        pool.mesh.setMatrixAt(frag.slot, pool.m.compose(pos, pool.q, pool.s.setScalar(alpha > .01 ? frag.size : 0)));
      }
      dirty = true;
    }
    if (t >= tr.duration) {
      tr.done = true;
      endTransitionFragments(st, tr);
      u.uLyReveal.value = tr.kind === "virt" ? 1 : 0;
      u.uLyLine.value = 0; u.uLyFlash.value = 0;
      for (const line of f.lines) line.visible = false;
      for (const mesh of f.meshes) mesh.castShadow = true;
    }
  }
  if (dirty && pool) {
    pool.mesh.instanceMatrix.needsUpdate = true;
    if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
  }
}

// Visual root offset for the assembly hover and landing.
function avatarRenderOffset(st, w) {
  const tr = w.transition;
  if (!tr || tr.done || tr.kind !== "virt" || !tr.hover) return 0;
  const t = st.elapsed - tr.start;
  if (t < 0) return tr.hover;
  const s = transitionState(tr, t);
  const k = clamp(s.land * 1.25, 0, 1);
  return tr.hover * (1 - k * k);
}

// Assembly, landing and defeat poses layered over the animation mixer.
const LY_ASSEMBLY_POSE = {chest: [0, 0, 0], head: [0, 0, 0], upperArmL: [.04, 0, -.36], upperArmR: [.04, 0, .36],
  forearmL: [-.12, 0, 0], forearmR: [-.12, 0, 0], thighL: [-.06, 0, .04], thighR: [-.06, 0, -.04], shinL: [.12, 0, 0], shinR: [.12, 0, 0]};
const LY_LANDING_POSE = {chest: [.16, 0, 0], thighL: [-.55, 0, .06], thighR: [-.55, 0, -.06], shinL: [.95, 0, 0], shinR: [.95, 0, 0],
  footL: [-.35, 0, 0], footR: [-.35, 0, 0], upperArmL: [-.2, 0, -.28], upperArmR: [-.2, 0, .28]};
const LY_DEFEAT_POSE = {chest: [-.28, 0, 0], head: [.18, 0, 0], upperArmL: [.1, 0, -.42], upperArmR: [.1, 0, .42],
  thighL: [.08, 0, .05], thighR: [-.12, 0, -.05], shinL: [.25, 0, 0], shinR: [.18, 0, 0]};

function applyPoseLayer(mod, pose, weight) {
  if (!(weight > 0) || !mod?.root?.getObjectByName) return;
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const [name, [x, y, z]] of Object.entries(pose)) {
    const bone = mod.root.getObjectByName(name);
    if (!bone) continue;
    bone.quaternion.slerp(q.setFromEuler(e.set(x, y, z)), clamp(weight, 0, 1));
  }
}

function updateAvatarPose(st, w) {
  const tr = w.transition, mod = w.model;
  if (!tr || tr.done || !mod) return;
  const t = st.elapsed - tr.start;
  if (tr.kind === "virt") {
    const s = transitionState(tr, Math.max(0, t));
    applyPoseLayer(mod, LY_ASSEMBLY_POSE, 1 - s.land);
    const touch = tr.hover ? clamp((s.land - .55) / .2, 0, 1) * (1 - clamp((s.land - .75) / .25, 0, 1)) : Math.sin(Math.PI * s.land) * .5;
    applyPoseLayer(mod, LY_LANDING_POSE, touch);
  } else {
    const s = transitionState(tr, Math.max(0, t));
    applyPoseLayer(mod, LY_DEFEAT_POSE, s.react);
  }
}

// Shots fired by corrupted warriors carry the same violet accent.
function tintPossessedShot(st, p) {
  st.possessedShotMat ??= new THREE.MeshBasicMaterial({color: LY_FX.corrupt.shot});
  if (!st.disposables.includes(st.possessedShotMat)) st.disposables.push(st.possessedShotMat);
  if (p.mesh?.isMesh) p.mesh.material = st.possessedShotMat;
  // One tinted copy per source glow material, shared by every possessed shot.
  st.possessedSpriteMats ??= new Map();
  for (const child of p.mesh?.children || []) {
    if (!child.isSprite) continue;
    let mat = st.possessedSpriteMats.get(child.material);
    if (!mat) {
      mat = child.material.clone();
      mat.color.setHex(LY_FX.corrupt.rim);
      st.possessedSpriteMats.set(child.material, mat);
      st.disposables.push(mat);
    }
    child.material = mat;
  }
}
