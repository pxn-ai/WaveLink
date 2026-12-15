"use strict";
/* Code Lyoko 3D third-person multiplayer arena & Co-op vs X.A.N.A. defense engine.
   Offline Three.js r160 + hybrid local .glb loader + cel-shaded procedural fallbacks,
   34-byte RF state sync, victim-side hit judgment, 3D Spectator Mode, and mobile touch controls.
   Registers in GC.mods.lyoko. */

const LY_CHARS = [
  { id: 0, slug: "odd", name: "Odd", color: 0xa855f7, hex: "#a855f7", accent: 0x38bdf8,
    weapon: "Laser Arrows", skill: "Shield", speed: 9.2, cd: 7.0, dmg: 16, rof: 0.22 },
  { id: 1, slug: "aelita", name: "Aelita", color: 0xff5fa2, hex: "#ff5fa2", accent: 0x9ef8ff,
    weapon: "Energy Fields", skill: "Angel Wings", speed: 8.8, cd: 8.0, dmg: 26, rof: 0.48 },
  { id: 2, slug: "yumi", name: "Yumi", color: 0xf43f5e, hex: "#f43f5e", accent: 0x1f2937,
    weapon: "Fans", skill: "Telekinesis", speed: 9.4, cd: 7.5, dmg: 20, rof: 0.34 },
  { id: 3, slug: "ulrich", name: "Ulrich", color: 0xeab308, hex: "#eab308", accent: 0x16a34a,
    weapon: "Sabers", skill: "Super Sprint", speed: 9.8, cd: 6.5, dmg: 28, rof: 0.32 },
  { id: 4, slug: "william", name: "William", color: 0x38bdf8, hex: "#38bdf8", accent: 0x1e293b,
    weapon: "Zweihänder", skill: "Super Smoke", speed: 8.6, cd: 8.0, dmg: 34, rof: 0.52 },
];

const LY_SECTORS = [
  {
    id: 0, name: "Forest Sector", friction: 0.86,
    sky: 0xe2d5ab, zenith: 0x747b58, mid: 0xb9be90, horizon: 0xe2d5ab,
    fog: 0xd4cfab, fogDensity: 0.011,
    plat: 0x4b9b60, cliff: 0x384b3b, edge: 0x34f5c5, accent: 0x6ee7b7,
    sunCol: 0xffedca, sunInt: 2.1, hemiSky: 0xe2e8cd, hemiGround: 0x555237,
    sunDir: [0.48, 0.62, 0.62],
  },
  {
    id: 1, name: "Desert Sector", friction: 0.86,
    sky: 0xffdfc1, zenith: 0x4c8ec2, mid: 0xd9c2b8, horizon: 0xffdfc1,
    fog: 0xf4cfb0, fogDensity: 0.0078,
    plat: 0xe3a862, cliff: 0x9e5329, edge: 0xffd166, accent: 0xfde68a,
    sunCol: 0xfff2d2, sunInt: 2.35, hemiSky: 0xffe9c6, hemiGround: 0x96552c,
    sunDir: [0.62, 0.64, 0.45],
  },
  {
    id: 2, name: "Ice Sector", friction: 0.965,
    sky: 0xcddfe8, zenith: 0x172b5c, mid: 0x5879ac, horizon: 0xcddfe8,
    fog: 0xcddfe8, fogDensity: 0.0082,
    plat: 0xa6ecff, cliff: 0x3b76a8, edge: 0x7ef9ff, accent: 0xe0f2fe,
    sunCol: 0xf0fbff, sunInt: 2.15, hemiSky: 0xdaf6ff, hemiGround: 0x2a567a,
    sunDir: [-0.45, 0.58, 0.68],
  },
  {
    id: 3, name: "Mountain Sector", friction: 0.86,
    sky: 0xe1d5d9, zenith: 0x89809b, mid: 0xb3a7bb, horizon: 0xe1d5d9,
    fog: 0xe1d5d9, fogDensity: 0.010,
    plat: 0x7d7098, cliff: 0x42385c, edge: 0xd8b4fe, accent: 0xf0abfc,
    sunCol: 0xfff0ff, sunInt: 2.1, hemiSky: 0xebd9ff, hemiGround: 0x3a2e52,
    sunDir: [0.35, 0.66, 0.66],
  },
  {
    id: 4, name: "Sector 5 (Carthage)", friction: 0.88,
    sky: 0x1055e8, zenith: 0x052096, mid: 0x0d45dd, horizon: 0x125af0,
    fog: 0x0e4ad4, fogDensity: 0.0054,
    plat: 0x184ed4, cliff: 0x0a216b, edge: 0x00f0ff, accent: 0x67e8f9,
    sunCol: 0xd6f5ff, sunInt: 2.05, hemiSky: 0x6ecbff, hemiGround: 0x081d5c,
    sunDir: [0.42, 0.72, 0.55],
  },
];

const LY_MON_DEFS = [
  { type: 0, slug: "kankrelat", name: "Kankrelat", hp: 16, r: .40, h: .57, yOff: 0, spd: 4.1, dmg: 10, rof: 2.2, pts: 20 },
  { type: 1, slug: "blok", name: "Blok", hp: 100, r: .82, h: 1.65, yOff: .82, spd: 3.8, dmg: 15, rof: 2.6, pts: 35 },
  { type: 2, slug: "hornet", name: "Hornet", hp: 55, r: .55, h: .95, yOff: 3.4, spd: 7.5, dmg: 20, rof: 2.5, pts: 30 },
  { type: 3, slug: "megatank", name: "Megatank", hp: 220, r: 1.2, h: 2.5, yOff: 1.25, spd: 9, dmg: 75, rof: 3.8, pts: 60 },
  { type: 4, slug: "krab", name: "Krab", hp: 125, r: 1.2, h: 2.45, yOff: 0, spd: 5.8, dmg: 22, rof: 2.3, pts: 45 },
  { type: 5, slug: "tarantula", name: "Tarantula", hp: 155, r: 1.1, h: 2.5, yOff: 0, spd: 5, dmg: 20, rof: 3.0, pts: 50 },
  { type: 6, slug: "creeper", name: "Creeper", hp: 65, r: .58, h: .95, yOff: 0, spd: 6.4, dmg: 24, rof: 2.1, pts: 35 },
  { type: 7, slug: "manta", name: "Manta", hp: 100, r: .9, h: .45, yOff: 5.5, spd: 8, dmg: 25, rof: 3.1, pts: 50 },
  { type: 8, slug: "william", name: "Possessed William", hp: 250, r: .54, h: 1.82, yOff: 0, spd: 5, dmg: 36, rof: 1.65, pts: 150 },
];

const LY_PICKUPS = ["Overboard", "Overbike", "Overwing", "Life Points recovery (+40 LP)", "Black Manta"];

const VEHICLE_MAX_HP = 150;
const FLAG_ALIVE = 1;
const FLAG_GROUNDED = 2;
const FLAG_VEHICLE = 4;
const FLAG_SHIELD = 8;
const FLAG_ABILITY = 16;
const FLAG_ATTACK = 32;
const OWN_VEHICLE = [0, null, 2, 1, 4];
const FLAG_INTERIOR = 64;
const FLAG_CLEAN_TOWER = 128;

const Y_KILL = -7.8;


const LYOKO = {
  state: null,
  keys: new Set(),
  _absCache: new Map(),
  _glbBufCache: new Map(),
};

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function lyPlaySfx(kind, arg) {
  if (typeof SFX === "undefined" || !SFX.play) return;
  lyRegisterSfx();
  try {
    if (kind === "fire") SFX.play("shoot");
    else if (kind === "hit") SFX.play("bump");
    else if (kind === "devirt") SFX.play("lyDevirt", { gap: 0.12 });
    else if (kind === "virt") SFX.play("lyVirt", { gap: 0.12 });
    else if (kind === "capture") SFX.play("lyCapture", { gap: 1 });
    else if (kind === "corrupt") SFX.play("lyCorrupt", { gap: 1 });
    else if (kind === "rescue") SFX.play("lyRescue", { gap: 0.5 });
    else if (kind === "switch") SFX.play("lySwitch", { gap: 0.4 });
    else if (kind === "warning") SFX.play("lyWarn", { gap: 2 });
    else if (kind === "xana") SFX.play("lyXana", { gap: 1.2 });
    else if (kind === "pickup") SFX.play("pickup");
    else if (kind === "ability") SFX.play("turbo");
    else if (kind === "tower") SFX.play("lap");
    else if (kind === "win") SFX.play("win");
  } catch (e) { /* audio not unlocked yet */ }
}

// Original synthesised cues for the co-op lifecycle (Web Audio, no sound files).
function lyRegisterSfx() {
  if (typeof SFX === "undefined" || !SFX.lib || SFX.lib.lyVirt) return;
  const N = (n) => 440 * Math.pow(2, (n - 69) / 12);
  Object.assign(SFX.lib, {
    lyVirt: (c, o, t) => {
      [79, 83, 86, 91].forEach((n, i) => SFX.tone(c, o, t + i * 0.07, N(n), 0.32, { type: "triangle", gain: 0.06 }));
      SFX.noise(c, o, t, 0.5, { f0: 2400, f1: 7000, gain: 0.05, q: 3 });
      SFX.tone(c, o, t + 0.55, N(96), 0.3, { gain: 0.07 });
    },
    lyDevirt: (c, o, t) => {
      SFX.noise(c, o, t, 0.6, { f0: 6000, f1: 500, gain: 0.12, q: 2.5 });
      [88, 84, 79, 72].forEach((n, i) => SFX.tone(c, o, t + i * 0.06, N(n), 0.14, { type: "square", gain: 0.035 }));
    },
    lyCapture: (c, o, t) => { SFX.tone(c, o, t, 110, 0.9, { type: "sawtooth", f1: 70, gain: 0.07 }); SFX.tone(c, o, t + 0.15, 165, 0.7, { type: "sine", f1: 98, gain: 0.06 }); },
    lyCorrupt: (c, o, t) => { SFX.tone(c, o, t, N(70), 0.7, { type: "sawtooth", f1: N(58), gain: 0.06 }); SFX.tone(c, o, t, N(71), 0.7, { type: "sawtooth", f1: N(59), gain: 0.05 }); },
    lyRescue: (c, o, t) => { [84, 91].forEach((n, i) => SFX.tone(c, o, t + i * 0.08, N(n), 0.25, { type: "triangle", gain: 0.1 })); },
    lySwitch: (c, o, t) => { SFX.tone(c, o, t, N(76), 0.12, { type: "triangle", gain: 0.09 }); SFX.tone(c, o, t + 0.09, N(83), 0.2, { type: "triangle", gain: 0.09 }); },
    lyWarn: (c, o, t) => { [0, 0.18].forEach((d) => SFX.tone(c, o, t + d, 880, 0.1, { type: "square", gain: 0.05 })); },
    lyXana: (c, o, t) => { SFX.tone(c, o, t, 196, 0.6, { type: "square", gain: 0.05 }); SFX.tone(c, o, t, 207.6, 0.6, { type: "square", gain: 0.04 }); },
  });
}

// ------------------------------------------------------------------ 2D Poster & Lobby Backdrop
LYOKO.backdrop = function (c, w, h, t, sectorOpt = 255) {
  const sec = LY_SECTORS[sectorOpt >= 0 && sectorOpt < 5 ? sectorOpt : 4];
  const grd = c.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, "#020814");
  grd.addColorStop(0.55, "#07162e");
  grd.addColorStop(1, "#03101e");
  c.fillStyle = grd;
  c.fillRect(0, 0, w, h);

  // Digital Sea perspective grid
  const hor = h * 0.62;
  const accent = "#" + sec.edge.toString(16).padStart(6, "0");
  c.save();
  c.strokeStyle = accent;
  c.globalAlpha = 0.22;
  c.lineWidth = 1;
  for (let i = -8; i <= 8; i++) {
    c.beginPath();
    c.moveTo(w * 0.5 + i * 16, hor);
    c.lineTo(w * 0.5 + i * 95, h);
    c.stroke();
  }
  const shift = (t * 0.55) % 1;
  for (let j = 0; j < 10; j++) {
    const p = (j + shift) / 10;
    const y = hor + p * p * (h - hor);
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }

  // Spinning Carthage wireframe core
  const cx = w * 0.52, cy = h * 0.34, rad = Math.min(w, h) * 0.24;
  c.translate(cx, cy);
  c.globalAlpha = 0.38;
  for (let r = 0; r < 5; r++) {
    c.beginPath();
    const ang = t * 0.35 + r * 0.62;
    c.ellipse(0, 0, Math.abs(Math.cos(ang)) * rad + 8, rad, r * 0.2, 0, Math.PI * 2);
    c.stroke();
  }
  c.globalAlpha = 0.72;
  c.fillStyle = accent;
  c.font = "700 11px monospace";
  for (let k = 0; k < 14; k++) {
    const bx = Math.sin(k * 7.3 + t * 0.4) * rad * 1.1;
    const by = ((k * 31 + t * 24) % (rad * 1.5)) - rad * 0.75;
    c.fillText((k + Math.floor(t * 3)) % 2 === 0 ? "10110" : "01001", bx, by);
  }
  c.restore();
};

// ------------------------------------------------------------------ Three.js Cel Materials, Shaders & Models
function makeToonGradient() {
  const T = window.THREE;
  const data = new Uint8Array([
    105, 105, 105, 255,
    185, 185, 185, 255,
    240, 240, 240, 255,
    255, 255, 255, 255,
  ]);
  const tex = new T.DataTexture(data, 4, 1, T.RGBAFormat);
  tex.minFilter = T.NearestFilter;
  tex.magFilter = T.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeGlowTexture() {
  const st = LYOKO.state;
  if (st && st.glowTex) return st.glowTex;
  const T = window.THREE;
  const cv = document.createElement("canvas");
  cv.width = 128; cv.height = 128;
  const c = cv.getContext("2d");
  const g = c.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, "rgba(255,255,255,1)");
  g.addColorStop(0.28, "rgba(255,255,255,0.75)");
  g.addColorStop(0.65, "rgba(255,255,255,0.18)");
  g.addColorStop(1.0, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(cv);
  if (st) {
    st.glowTex = tex;
    st.disposables.push(tex);
  }
  return tex;
}

function makeGlowSprite(colHex, size, opacity = 0.85) {
  const T = window.THREE;
  const sp = new T.Sprite(new T.SpriteMaterial({
    map: makeGlowTexture(),
    color: colHex,
    transparent: true,
    opacity,
    blending: T.AdditiveBlending,
    depthWrite: false,
  }));
  sp.scale.set(size, size, 1);
  return sp;
}

function normalizeLoadedModel(obj, targetH, riggedWarrior) {
  const T = window.THREE;
  const wrap = new T.Group();
  const modelSpace = new T.Group();
  modelSpace.add(obj);
  wrap.add(modelSpace);
  const box = new T.Box3();
  if (riggedWarrior) {
    obj.updateWorldMatrix(true, true);
    obj.traverse((part) => { if (part.isSkinnedMesh) box.expandByObject(part, true); });
  }
  if (box.isEmpty()) box.setFromObject(obj, true);
  const size = box.getSize(new T.Vector3());
  const center = box.getCenter(new T.Vector3());
  const scale = targetH / Math.max(0.05, size.y || size.x || size.z || 1);
  modelSpace.scale.setScalar(scale);
  modelSpace.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  obj.traverse((n) => {
    if (n.isMesh) {
      n.castShadow = true;
      n.receiveShadow = true;
      if (n.isSkinnedMesh) n.frustumCulled = false;
    }
  });
  wrap.updateMatrixWorld(true);
  return wrap;
}

LYOKO.clearModelCache = function () {
  LYOKO._absCache.clear();
  LYOKO._glbBufCache.clear();
};

function findAnimClip(clips, names) {
  if (!clips || !clips.length) return null;
  for (const pat of names) {
    const c = clips.find((cl) => (cl.name || "").toLowerCase().includes(pat));
    if (c) return c;
  }
  return null;
}

async function fetchModelBuffer(url) {
  const head = await fetch(url, { method: "HEAD", cache: "no-store" });
  if (head.status !== 200 || head.headers.get("X-Lyoko-Model") === "absent") return null;
  const response = await fetch(url, { cache: "no-store" });
  return response.ok ? response.arrayBuffer() : null;
}

LYOKO.loadModel = async function (name, opts = {}) {
  const clean = String(name || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const isMon = LY_MON_DEFS.find((m) => m.slug === clean);
  const charDef = LY_CHARS.find((c) => c.slug === clean) || LY_CHARS[0];
  const targetH = opts.targetHeight || (isMon ? isMon.h : 1.80);
  const url = `/static/models/lyoko/${clean}.glb`;
  const forceProbe = !!opts.forceProbe;

  if (typeof window.THREE !== "undefined" && typeof THREE.GLTFLoader === "function"
      && (!LYOKO._absCache.has(clean) || forceProbe)) {
    try {
      // A wave can spawn several copies of the same model in one frame.
      let request = forceProbe ? null : LYOKO._glbBufCache.get(clean);
      if (!request) {
        request = fetchModelBuffer(url);
        LYOKO._glbBufCache.set(clean, request);
      }
      const buf = await request;
      if (!buf) {
        LYOKO._absCache.set(clean, true);
      } else {
        LYOKO._absCache.delete(clean);
        const loader = new THREE.GLTFLoader();
        const gltf = await loader.parseAsync(buf, "");
        const riggedWarrior = gltf.parser.json.asset.extras?.wavelinkWarrior === clean;
        const root = normalizeLoadedModel(gltf.scene, targetH, riggedWarrior);
        const mixer = gltf.animations && gltf.animations.length ? new THREE.AnimationMixer(gltf.scene) : null;
        const actions = {};
        if (mixer) {
          const cIdle = findAnimClip(gltf.animations, ["idle", "stand", "breath"]) || gltf.animations[0];
          const cRun = findAnimClip(gltf.animations, ["run", "walk", "sprint", "move"]);
          const cJump = findAnimClip(gltf.animations, ["jump", "air", "fall"]);
          const cAtk = findAnimClip(gltf.animations, ["attack", "fire", "slash", "shoot"]);
          if (cIdle) actions.idle = mixer.clipAction(cIdle);
          if (cRun) actions.run = mixer.clipAction(cRun);
          if (cJump) actions.jump = mixer.clipAction(cJump);
          if (cAtk) actions.attack = mixer.clipAction(cAtk);
          if (riggedWarrior && OWN_VEHICLE[charDef.id]!=null) actions.ride=mixer.clipAction(riderClip(OWN_VEHICLE[charDef.id]));
          if (riggedWarrior && charDef.id===1 && typeof passengerClip==="function") {
            for(const kind of [0,1,2,4]) actions["passenger"+kind]=mixer.clipAction(passengerClip(kind));
          }
          if (actions.idle) actions.idle.play();
        }
        let wings = null;
        if (clean === "aelita") {
          wings = makeAngelWings();
          root.add(wings);
        }
        const equipment = [];
        gltf.scene.traverse((part) => {
          if (part.userData && part.userData.equipment) equipment.push(part);
        });
        const shield = clean === "odd" || clean === "william" ? makeShield(clean === "william") : null;
        if (shield) root.add(shield);
        const hover = riggedWarrior || wings ? makeHoverDeck(LYOKO.state?.grad,OWN_VEHICLE[charDef.id]) : null;
        const rider = hover ? new THREE.Group() : null;
        if (hover) {
          rider.add(...root.children.slice());
          root.add(rider, hover);
        }
        let roller = null;
        if (isMon?.type === 3 && !mixer) {
          roller = new THREE.Group();
          const shell = root.children[0];
          roller.position.y = targetH / 2;
          shell.position.y -= roller.position.y;
          roller.add(shell);
          root.add(roller);
        }
        return { root, source: "glb", name: clean, mixer, actions, activeAction: actions.idle || null, wings, equipment, shield, hover, rider, roller, rig: null };
      }
    } catch (e) {
      LYOKO._absCache.set(clean, true);
    }
  }

  // Fallback to upgraded procedural anime cel-shaded rig
  if (typeof window.THREE === "undefined") {
    return { root: null, source: "2d", name: clean, mixer: null, actions: {}, activeAction: null, rig: null };
  }
  const grad = LYOKO.state?.grad || makeToonGradient();
  const rig = isMon
    ? buildProceduralMonster(isMon.type, grad)
    : buildProceduralWarrior(charDef.id, grad);
  return { root: rig.root, source: "procedural", name: clean, mixer: null, actions: {}, activeAction: null, rig };
};

function toon(hex, grad, em, emInt) {
  const T = window.THREE;
  const mat = new T.MeshToonMaterial({
    color: hex,
    gradientMap: grad,
    emissive: em || 0x000000,
    emissiveIntensity: emInt || 0,
  });
  return mat;
}

function enableMeshShadows(obj) {
  obj.traverse((n) => {
    if (n.isMesh) {
      n.castShadow = true;
      n.receiveShadow = true;
    }
  });
}

function makeWingBladeGeo() {
  const T = window.THREE;
  const sh = new T.Shape();
  sh.moveTo(0, 0);
  sh.bezierCurveTo(0.32, 0.24, 0.72, 0.36, 1.18, 0.20);
  sh.bezierCurveTo(0.95, 0.04, 0.56, -0.09, 0.16, -0.11);
  sh.closePath();
  return new T.ShapeGeometry(sh, 14);
}

function makeAngelWings() {
  const T = window.THREE;
  const wings = new T.Group();
  wings.position.set(0, 1.24, -0.15);
  const bladeGeo = makeWingBladeGeo();
  const wOuterMat = new T.MeshBasicMaterial({ color: 0xff4c9b, transparent: true, opacity: 0.64, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false });
  const wInnerMat = new T.MeshBasicMaterial({ color: 0xffd6ec, transparent: true, opacity: 0.78, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false });
  const starGeo = new T.OctahedronGeometry(0.08, 0);
  const starMat = new T.MeshBasicMaterial({ color: 0xffe4f3, transparent: true, opacity: 0.92, blending: T.AdditiveBlending, depthWrite: false });
  for (const dir of [-1, 1]) {
    const wing = new T.Group();
    wing.scale.x = dir;
    wing.position.set(dir * 0.11, 0, 0);
    const star = new T.Mesh(starGeo, starMat);
    star.scale.set(0.85, 1.5, 0.35);
    wing.add(star);
    [0.82, 0.54, 0.27, 0.02, -0.20].forEach((rotZ, idx) => {
      const feather = new T.Mesh(bladeGeo, (idx === 1 || idx === 2) ? wInnerMat : wOuterMat);
      feather.scale.set(1.20 - idx * 0.13, 0.96 - idx * 0.08, 1);
      feather.rotation.z = rotZ;
      feather.rotation.y = -0.18 - idx * 0.04;
      wing.add(feather);
    });
    wings.add(wing);
  }
  wings.add(makeGlowSprite(0xff5fa2, 1.85, 0.58));
  wings.visible = false;
  return wings;
}

function makeShield(smoke) {
  const T = window.THREE;
  const shield = new T.Mesh(
    smoke ? new T.IcosahedronGeometry(0.79, 1) : new T.CylinderGeometry(0.85, 0.85, 0.06, 6),
    new T.MeshBasicMaterial({ color: smoke ? 0x272030 : 0xc084fc, transparent: true, opacity: 0.45, side: T.DoubleSide, blending: smoke ? T.NormalBlending : T.AdditiveBlending, depthWrite: false }),
  );
  shield.rotation.x = Math.PI / 2;
  shield.position.set(0, 1.05, smoke ? 0 : 0.78);
  if (smoke) shield.scale.y = 1.35;
  shield.visible = false;
  return shield;
}

function makeHoverDeck(grad,kind) {
  const T=THREE, hover=new T.Group(), vehicles=[];
  if (kind!=null) {
    vehicles[kind]=buildVehicleModel(kind,grad);
    hover.add(vehicles[kind]);
    if (kind===4) {
      const material=new T.MeshStandardMaterial({color:0x43344a,roughness:.85});
      for (const sign of [-1,1]) {
        const line=new T.CatmullRomCurve3([
          new T.Vector3(sign*.37,1.61,1.42), new T.Vector3(sign*.41,1.15,1.85),
          new T.Vector3(sign*.35,.78,2.54),
        ]);
        vehicles[kind].add(new T.Mesh(new T.TubeGeometry(line,14,.025,6,false),material));
      }
    }
  }
  const glow = makeGlowSprite(0x00f0ff, 1.55, 0.44);
  glow.position.y = 0.08;
  hover.add(glow);
  hover.userData.vehicles = vehicles;
  hover.visible = false;
  return hover;
}

function buildProceduralWarrior(charId, grad) {
  const T = window.THREE;
  const cd = LY_CHARS[charId] || LY_CHARS[0];
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);

  const suitMat = toon(cd.color, grad, cd.color, 0.18);
  const trimMat = toon(cd.accent, grad, cd.accent, 0.22);
  const skinMat = toon(0xfde1c8, grad);
  const darkMat = toon(0x161c28, grad);
  const bootMat = toon(charId === 1 ? 0xffffff : 0x1b2234, grad, charId === 1 ? 0xffb8dc : 0x000000, 0.1);
  const glowMat = new T.MeshBasicMaterial({ color: 0x00f0ff });
  const eyeWhiteMat = new T.MeshBasicMaterial({ color: 0xffffff });
  const eyePupilMat = new T.MeshBasicMaterial({ color: charId === 4 ? 0x38bdf8 : charId === 1 ? 0x10b981 : 0x4f46e5 });

  // Sleek articulated anime legs & boots
  const thighGeo = new T.CylinderGeometry(0.082, 0.068, 0.42, 10);
  const calfGeo = new T.CylinderGeometry(0.066, 0.056, 0.40, 10);
  const bootGeo = new T.BoxGeometry(0.11, 0.11, 0.22);

  function makeLeg(xOff) {
    const leg = new T.Group();
    leg.position.set(xOff, 0.80, 0);
    const thigh = new T.Mesh(thighGeo, charId === 1 ? skinMat : darkMat);
    thigh.position.y = -0.20;
    const calf = new T.Mesh(calfGeo, charId === 1 ? suitMat : darkMat);
    calf.position.y = -0.58;
    const boot = new T.Mesh(bootGeo, bootMat);
    boot.position.set(0, -0.75, 0.04);
    leg.add(thigh, calf, boot);
    return leg;
  }
  const legL = makeLeg(-0.12);
  const legR = makeLeg(0.12);
  body.add(legL, legR);

  // Sculpted tapered pelvis + waist + upper torso
  const hips = new T.Mesh(new T.CylinderGeometry(0.14, 0.18, 0.20, 12), trimMat);
  hips.position.y = 0.86;
  const waist = new T.Mesh(new T.CylinderGeometry(0.17, 0.13, 0.24, 12), suitMat);
  waist.position.y = 1.05;
  const chest = new T.Mesh(new T.CylinderGeometry(0.21, 0.16, 0.28, 12), suitMat);
  chest.scale.set(1.0, 1.0, 0.72);
  chest.position.y = 1.27;
  const collar = new T.Mesh(new T.TorusGeometry(0.11, 0.025, 6, 14), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.40;
  body.add(hips, waist, chest, collar);

  if (charId === 1 || charId === 2) { // Aelita & Yumi flared tunic skirt
    const skirt = new T.Mesh(new T.CylinderGeometry(0.15, 0.29, 0.26, 14), suitMat);
    skirt.position.y = 0.84;
    body.add(skirt);
  } else if (charId === 4) { // William armored coat tails
    const coat = new T.Mesh(new T.CylinderGeometry(0.16, 0.28, 0.34, 10, 1, true, Math.PI * 0.4, Math.PI * 1.2), darkMat);
    coat.material.side = T.DoubleSide;
    coat.position.y = 0.80;
    body.add(coat);
  } else if (charId === 0) { // Odd purple tail
    const tail = new T.Mesh(new T.CapsuleGeometry(0.026, 0.44, 4, 6), suitMat);
    tail.position.set(0, 0.78, -0.22);
    tail.rotation.x = -0.95;
    body.add(tail);
  }

  // Head + expressive anime eyes + sculpted hair per Warrior
  const neck = new T.Mesh(new T.CylinderGeometry(0.052, 0.058, 0.10, 8), skinMat);
  neck.position.y = 1.45;
  body.add(neck);

  const head = new T.Group();
  head.position.y = 1.62;
  body.add(head);

  const skull = new T.Mesh(new T.SphereGeometry(0.165, 16, 12), skinMat);
  skull.scale.set(0.94, 1.06, 0.94);
  head.add(skull);

  for (const sx of [-0.058, 0.058]) {
    const ew = new T.Mesh(new T.PlaneGeometry(0.056, 0.042), eyeWhiteMat);
    ew.position.set(sx, 0.01, 0.148);
    const ep = new T.Mesh(new T.PlaneGeometry(0.032, 0.036), eyePupilMat);
    ep.position.set(sx, 0.01, 0.151);
    head.add(ew, ep);
  }

  if (charId === 0) { // Odd: tall swept blonde spike + purple cat-ear tuft
    const hairMat = toon(0xfacc15, grad, 0xfacc15, 0.12);
    const cap = new T.Mesh(new T.SphereGeometry(0.178, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    cap.position.y = 0.02;
    const spike = new T.Mesh(new T.ConeGeometry(0.10, 0.34, 8), hairMat);
    spike.position.set(0, 0.21, 0.04); spike.rotation.x = -0.25;
    const tuft = new T.Mesh(new T.ConeGeometry(0.055, 0.14, 6), suitMat);
    tuft.position.set(0, 0.14, 0.12); tuft.rotation.x = 0.35;
    head.add(cap, spike, tuft);
  } else if (charId === 1) { // Aelita: sculpted pink bob + bangs + side locks + elf ears
    const hMat = toon(0xff6eb4, grad, 0xff5fa2, 0.14);
    const top = new T.Mesh(new T.SphereGeometry(0.184, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), hMat);
    top.position.y = 0.02;
    const bangs = new T.Mesh(new T.CylinderGeometry(0.175, 0.185, 0.09, 12, 1, false, -0.75, 1.5), hMat);
    bangs.position.set(0, 0.075, 0.01);
    const lockL = new T.Mesh(new T.CapsuleGeometry(0.042, 0.16, 4, 6), hMat); lockL.position.set(-0.15, -0.07, 0.06);
    const lockR = new T.Mesh(new T.CapsuleGeometry(0.042, 0.16, 4, 6), hMat); lockR.position.set(0.15, -0.07, 0.06);
    const earL = new T.Mesh(new T.ConeGeometry(0.03, 0.11, 5), skinMat); earL.position.set(-0.17, 0.0, 0); earL.rotation.z = 1.25;
    const earR = new T.Mesh(new T.ConeGeometry(0.03, 0.11, 5), skinMat); earR.position.set(0.17, 0.0, 0); earR.rotation.z = -1.25;
    head.add(top, bangs, lockL, lockR, earL, earR);
  } else if (charId === 2) { // Yumi: sleek dark raven bob + side locks
    const top = new T.Mesh(new T.SphereGeometry(0.184, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.72), darkMat);
    top.position.y = 0.02;
    const bobL = new T.Mesh(new T.BoxGeometry(0.07, 0.22, 0.18), darkMat); bobL.position.set(-0.15, -0.06, -0.02);
    const bobR = new T.Mesh(new T.BoxGeometry(0.07, 0.22, 0.18), darkMat); bobR.position.set(0.15, -0.06, -0.02);
    head.add(top, bobL, bobR);
  } else if (charId === 3) { // Ulrich: brown spiky anime hair + headband trim
    const hMat = toon(0x5b371e, grad);
    const cap = new T.Mesh(new T.SphereGeometry(0.18, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hMat);
    cap.position.y = 0.02;
    for (let i = 0; i < 4; i++) {
      const s = new T.Mesh(new T.ConeGeometry(0.06, 0.16, 6), hMat);
      s.position.set((i - 1.5) * 0.065, 0.15, 0.03);
      s.rotation.x = 0.3; s.rotation.z = (1.5 - i) * 0.2;
      head.add(s);
    }
    head.add(cap);
  } else { // William: dark swept anime spikes + cyan-crimson visor crest
    const cap = new T.Mesh(new T.SphereGeometry(0.184, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.60), darkMat);
    cap.position.y = 0.02;
    const crown = new T.Mesh(new T.ConeGeometry(0.14, 0.24, 7), darkMat);
    crown.position.set(0, 0.17, -0.02); crown.rotation.x = -0.35;
    head.add(cap, crown);
  }

  // Tapered anime arms + signature weapons
  const upArmGeo = new T.CylinderGeometry(0.056, 0.048, 0.26, 8);
  const lowArmGeo = new T.CylinderGeometry(0.048, 0.040, 0.26, 8);
  function makeArm(xOff) {
    const grp = new T.Group();
    grp.position.set(xOff, 1.35, 0);
    const up = new T.Mesh(upArmGeo, suitMat); up.position.y = -0.12;
    const low = new T.Mesh(lowArmGeo, charId === 0 ? suitMat : skinMat); low.position.y = -0.36;
    grp.add(up, low);
    return grp;
  }
  const armL = makeArm(-0.26);
  const armR = makeArm(0.26);

  if (charId === 0) {
    const gaunt = new T.Mesh(new T.CylinderGeometry(0.068, 0.058, 0.22, 8), toon(0xa855f7, grad, 0x38bdf8, 0.4));
    gaunt.position.set(0, -0.42, 0.06); gaunt.rotation.x = 0.25;
    armR.add(gaunt);
  } else if (charId === 1) {
    const orb = new T.Mesh(new T.SphereGeometry(0.09, 10, 8), new T.MeshBasicMaterial({ color: 0xff7eb9 }));
    orb.position.set(0, -0.48, 0.10);
    orb.add(makeGlowSprite(0xff5fa2, 0.45, 0.9));
    armR.add(orb);
  } else if (charId === 2) {
    for (const side of [armL, armR]) {
      const fan = new T.Mesh(new T.CylinderGeometry(0.22, 0.04, 0.025, 7, 1, false, 0, Math.PI), toon(0xf43f5e, grad, 0xf43f5e, 0.35));
      fan.position.set(0, -0.48, 0.14); fan.rotation.x = Math.PI / 2;
      side.add(fan);
    }
  } else if (charId === 3) {
    const hilt = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.22, 6), trimMat);
    hilt.rotation.x = Math.PI / 2; hilt.position.set(0, -0.48, 0.05);
    const blade = new T.Mesh(new T.BoxGeometry(0.03, 0.055, 1.05), glowMat);
    blade.position.set(0, -0.48, 0.62);
    armR.add(hilt, blade);
  } else {
    const blade = new T.Mesh(new T.BoxGeometry(0.11, 0.05, 1.45), toon(0x38bdf8, grad, 0x0ea5e9, 0.55));
    blade.position.set(0, -0.48, 0.74);
    armR.add(blade);
  }
  body.add(armL, armR);

  // Special overlays: Odd Shield, Aelita Translucent Holographic Layered Pink Angel Wings, Hover Vehicle
  const shield = makeShield(charId === 4);
  root.add(shield);

  const wings = makeAngelWings();
  body.add(wings);

  const hover = makeHoverDeck(grad,OWN_VEHICLE[charId]);
  root.add(hover);

  enableMeshShadows(root);
  return { root, body, legL, legR, armL, armR, shield, wings, hover, attackTimer: 0 };
}

function addXanaEye(parent, pos, scale, grad) {
  const T = window.THREE;
  const grp = new T.Group();
  grp.position.copy(pos);
  const ring = new T.Mesh(
    new T.SphereGeometry(0.18 * scale, 12, 10),
    new T.MeshBasicMaterial({ color: 0xff1e42 }),
  );
  ring.userData.isEye = true;
  const pupil = new T.Mesh(
    new T.SphereGeometry(0.08 * scale, 10, 8),
    new T.MeshBasicMaterial({ color: 0x08080a }),
  );
  pupil.position.z = 0.12 * scale;
  pupil.userData.isEye = true;
  grp.add(ring, pupil, makeGlowSprite(0xff1e42, 0.65 * scale, 0.72));
  grp.userData.isEye = true;
  parent.add(grp);
  return grp;
}

function buildProceduralMonster(mtype, grad) {
  const T = window.THREE;
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);
  const armor = toon(0x2a141c, grad, 0x3f101d, 0.25);
  const crimson = toon(0x9f1239, grad, 0xff1e42, 0.45);
  let eyeMesh = null;

  if (mtype === 0) { // Kankrelat
    const shell = new T.Mesh(new T.SphereGeometry(0.52, 10, 8), crimson);
    shell.scale.set(0.85, 0.55, 1.15);
    shell.position.y = 0.46;
    body.add(shell);
    for (const sx of [-0.42, 0.42]) {
      for (const sz of [-0.30, 0.30]) {
        const leg = new T.Mesh(new T.CylinderGeometry(0.05, 0.03, 0.46, 6), armor);
        leg.position.set(sx, 0.24, sz);
        leg.rotation.z = sx > 0 ? -0.35 : 0.35;
        body.add(leg);
      }
    }
    eyeMesh = addXanaEye(body, new T.Vector3(0, 0.64, 0.18), 1.0, grad);
  } else if (mtype === 1) { // Blok
    const cube = new T.Mesh(new T.BoxGeometry(1.18, 1.18, 1.18), armor);
    const band = new T.Mesh(new T.BoxGeometry(1.22, 0.26, 1.22), crimson);
    cube.add(band);
    body.add(cube);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const e = addXanaEye(cube, new T.Vector3(Math.sin(a) * 0.56, 0, Math.cos(a) * 0.56), 1.15, grad);
      e.rotation.y = a;
      if (i === 0) eyeMesh = e;
    }
  } else if (mtype === 2) { // Hornet
    const fuse = new T.Mesh(new T.ConeGeometry(0.32, 1.35, 8), armor);
    fuse.rotation.x = Math.PI / 2;
    body.add(fuse);
    const wMat = new T.MeshBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0.60, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false });
    const wingL = new T.Mesh(new T.BoxGeometry(1.3, 0.03, 0.35), wMat); wingL.position.set(-0.7, 0.14, 0);
    const wingR = new T.Mesh(new T.BoxGeometry(1.3, 0.03, 0.35), wMat); wingR.position.set(0.7, 0.14, 0);
    body.add(wingL, wingR);
    eyeMesh = addXanaEye(body, new T.Vector3(0, 0.16, 0.52), 1.1, grad);
  } else { // Megatank
    const sphere = new T.Mesh(new T.SphereGeometry(1.12, 16, 12), armor);
    const eq = new T.Mesh(new T.TorusGeometry(1.08, 0.12, 8, 24), new T.MeshBasicMaterial({ color: 0xff1e42 }));
    eq.rotation.x = Math.PI / 2;
    sphere.add(eq);
    body.add(sphere);
    eyeMesh = addXanaEye(body, new T.Vector3(0, 0.1, 1.02), 1.65, grad);
  }
  enableMeshShadows(root);
  return { root, body, eyeMesh, mtype };
}

// ------------------------------------------------------------------ Deterministic Sector World, Sky Dome & Digital Sea
function pointInPolyXZ(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x1, z1] = poly[i], [x2, z2] = poly[j];
    if ((z1 > z) !== (z2 > z) && x < x1 + (x2 - x1) * (z - z1) / (z2 - z1)) inside = !inside;
  }
  return inside;
}

function polyBounds(poly) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of poly) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}

function makeRectPoly(cx, cz, hw, hd) {
  return [[cx - hw, cz - hd], [cx + hw, cz - hd], [cx + hw, cz + hd], [cx - hw, cz + hd]];
}

function makeStripPoly(ax, az, bx, bz, halfW) {
  const dx = bx - ax, dz = bz - az;
  const len = Math.max(0.1, Math.hypot(dx, dz));
  const nx = (-dz / len) * halfW, nz = (dx / len) * halfW;
  return [
    [+(ax + nx).toFixed(2), +(az + nz).toFixed(2)],
    [+(bx + nx).toFixed(2), +(bz + nz).toFixed(2)],
    [+(bx - nx).toFixed(2), +(bz - nz).toFixed(2)],
    [+(ax - nx).toFixed(2), +(az - nz).toFixed(2)],
  ];
}

function buildPickupMesh(kind, grad) {
  const T = window.THREE;
  const g = new T.Group();
  const cols = [0xa855f7, 0x3b82f6, 0xef4444, 0x22c55e];
  const col = cols[kind] || 0x00e5ff;
  if (kind === 3) {
    const mat = toon(col, grad, col, 0.55);
    const box = new T.Mesh(new T.OctahedronGeometry(0.48, 0), mat);
    box.position.y = 0.18;
    box.castShadow = true;
    g.add(box);
    const cage = new T.Mesh(
      new T.OctahedronGeometry(0.64, 0),
      new T.MeshBasicMaterial({ color: 0x86efac, wireframe: true, transparent: true, opacity: 0.55 }),
    );
    cage.position.y = 0.18;
    g.add(cage);
  } else {
    g.add(buildVehicleModel(kind, grad));
  }
  const spr = makeGlowSprite(col, 1.85, 0.62);
  spr.position.y = 0.22;
  g.add(spr);
  return g;
}

function groundHeightAt(st, x, y, z, rad, platformsOnly = false) {
  if (st.terrain) return surfaceHeight(st.terrain,x,y,z);
  let best = null;
  for (const tp of (st.terrainPolys || [])) {
    if (x + rad * 0.2 < tp.minX || x - rad * 0.2 > tp.maxX || z + rad * 0.2 < tp.minZ || z - rad * 0.2 > tp.maxZ) continue;
    const hit = pointInPolyXZ(tp.poly, x, z)
      || (rad > 0 && (pointInPolyXZ(tp.poly, x + rad * 0.45, z) || pointInPolyXZ(tp.poly, x - rad * 0.45, z)
        || pointInPolyXZ(tp.poly, x, z + rad * 0.45) || pointInPolyXZ(tp.poly, x, z - rad * 0.45)));
    if (!hit) continue;
    const h = tp.yAt(x, z);
    if (y >= h - 0.95 && (best === null || h > best)) best = h;
  }
  for (const c of st.colliders) {
    if (platformsOnly && c.kind !== "plat") continue;
    if (x + rad > c.minX && x - rad < c.maxX && z + rad > c.minZ && z - rad < c.maxZ) {
      if (y >= c.maxY - 0.85 && (best === null || c.maxY > best)) {
        best = c.maxY;
      }
    }
  }
  return best;
}

function clampCamRay(st, from, to) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.2) return to;
  const steps = 10;
  let lastGood = to;
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    const px = from.x + dx * f, py = from.y + dy * f, pz = from.z + dz * f;
    let blocked = false;
    for (const c of st.colliders) {
      if (px > c.minX - 0.25 && px < c.maxX + 0.25
          && pz > c.minZ - 0.25 && pz < c.maxZ + 0.25
          && py > c.minY - 0.2 && py < c.maxY + 0.2) {
        blocked = true;
        break;
      }
    }
    if (blocked) {
      const prevF = Math.max(0.25, (i - 1) / steps);
      lastGood = { x: from.x + dx * prevF, y: from.y + dy * prevF, z: from.z + dz * prevF };
      break;
    }
  }
  return lastGood;
}

// ------------------------------------------------------------------ Mount, Loop & Lifecycle
LYOKO.show = function (room, box) {
  const rnd = room.n || 1;
  if (LYOKO.state && LYOKO.state.rid === room.r && LYOKO.state.spec === !!room.spectator
      && LYOKO.state.round === rnd) {
    LYOKO.updateRoomMeta(room);
    return;
  }
  LYOKO.unmount();

  const spec = !!room.spectator;
  const meSeat = room.me_seat ?? null;
  const mode = room.o?.mode ?? room.mode ?? 0;
  const sector = room.mon_sync?.mission?.travel?.world ?? room.biome ?? room.sector ?? 0;
  const seed = room.seed ?? 1337;
  const players = room.players || [];
  const names = room.names || {};
  const chars = room.o?.chars || room.chars || {};

  box.innerHTML = `<div class="lyoko-room${spec ? " is-spec" : ""}">
    <canvas class="ly-world"></canvas>
    <div class="ly-flash"></div>
    ${GC.bar(
      `${spec ? '<span class="spec-badge">Spectator</span>' : ""}<span class="ly-game-title">Code Lyoko · </span><span id="lySectorName">${esc(LY_SECTORS[sector]?.name || "Sector")}</span>`,
      `<button type="button" class="gc-ghost" data-act="${spec ? "unwatch" : "leave"}" data-r="${esc(room.r)}" aria-label="${spec ? "Leave" : "Leave mission"}">Leave${spec ? "" : '<span class="ly-leave-label">mission</span>'}</button>`,
      true,
    )}
    <div class="ly-hud">
      <div class="ly-tl">
        <div class="ly-card">
          <div class="ly-wname"><span id="lyWName">—</span><span id="lyModeTag">${mode === 1 ? "CO-OP" : "PVP"}</span></div>
          <div class="ly-lpbar" id="lyLpWrap" role="meter" aria-label="Life Points" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><i id="lyLpBar" style="width:100%"></i></div>
          <div class="ly-lptxt"><span title="Life Points"><b id="lyLpVal">100</b> LP</span><span id="lyVeh">—</span></div>
          <div id="lyRideHint" hidden></div>
          <div class="ly-skill" role="group" aria-label="Special power"><span id="lySkillNm">—</span><span id="lySkillCd" class="ready">READY</span></div>
          ${mode === 1 ? `<div class="ly-lives" id="lyLives" role="group" aria-label="Revirtualizations remaining"></div>` : ""}
        </div>
        ${mode === 1 ? `<div class="ly-status" id="lyStatus" hidden></div>` : ""}
      </div>
      <div class="ly-tc">
        <div class="ly-pill" id="lyTopPill">—</div>
        ${mode === 1 ? `<div class="ly-sub" id="lySub"></div>
        <div class="ly-s5" id="lySector5" hidden></div>
        <div class="ly-xanabar" id="lyXanaBar" hidden><span id="lyXanaTxt">Possessed Aelita</span><div><i id="lyXanaFill"></i></div></div>` : ""}
        <div class="ly-towerbar${mode === 1 ? " xana" : ""}" id="lyTwrBar"><i id="lyTwrFill" style="width:${mode === 1 ? 100 : 0}%"></i></div>
        <div class="ly-codebar" id="lyCodeBar" hidden>Code Lyoko <span id="lyCodePct">0%</span><div><i id="lyCodeFill" style="width:0%"></i></div></div>
        <div class="ly-arrow" id="lyArrow" hidden><i></i><span id="lyArrowTxt"></span></div>
        <div class="ly-banner" id="lyBanner" hidden></div>
        <div class="ly-alert" id="lyAlert" role="status" aria-atomic="true" hidden></div>
      </div>
      <div class="ly-tr">
        <div class="ly-board" id="lyBoard"></div>
        <canvas class="ly-radar" id="lyRadar" aria-label="Sector radar" width="124" height="124"></canvas>
      </div>
      <div class="ly-cross" id="lyCross" ${spec ? "hidden" : ""}></div>
      <div class="ly-keys">${spec
        ? "Drag: Orbit <kbd>1-4</kbd> Follow <kbd>0</kbd> Free Orbit · Scroll/Pinch: Zoom"
        : "<kbd>WASD</kbd> Move <kbd>Space</kbd> Jump <kbd>Click</kbd> Fire <kbd>E</kbd>/<kbd>RMB</kbd> Power <kbd>F</kbd> Interact <kbd>G</kbd> Dismount <kbd>R</kbd> Ride-along <kbd>B</kbd> Decline Ride <kbd>Space</kbd>/<kbd>Shift</kbd> Fly up/down <kbd>V</kbd> Shoulder"}</div>
    </div>
    ${spec ? `<div class="ly-spec-bar" id="lySpecBar">
      <button type="button" data-cam="-1" aria-pressed="true">Orbit</button>
      ${players.map((a, s) => `<button type="button" data-cam="${s}" aria-pressed="false">${esc(names[a] || `P${s + 1}`)}</button>`).join("")}
      <span class="ly-spec-hint">Read-only 3D view</span>
    </div>` : `<div class="lyoko-touch" id="lyTouch">
      <div class="lt-joy" id="ltJoy" role="group" aria-label="Move warrior"><div class="lt-knob" id="ltKnob"></div></div>
      <div class="lt-look" id="ltLook" role="group" aria-label="Look around"></div>
      <div class="lt-btns">
        <button type="button" class="lt-btn lt-code" id="ltCode" hidden>Hold to enter Code Lyoko</button>
        <button type="button" class="lt-btn" id="ltDismount" hidden>Dismount</button>
        <button type="button" class="lt-btn" id="ltRide" hidden>Ride-along</button>
        <button type="button" class="lt-btn" id="ltRideDecline" hidden>Decline Ride</button>
        <button type="button" class="lt-btn" id="ltCam" aria-label="Switch camera shoulder">CAM</button>
        <button type="button" class="lt-btn" id="ltDown" hidden>Down</button>
        <button type="button" class="lt-btn" id="ltJump">Jump</button>
        <button type="button" class="lt-btn" id="ltSkill">POWER</button>
        <button type="button" class="lt-btn lt-fire" id="ltFire">FIRE</button>
      </div>
    </div>`}
    ${!spec && mode === 1 ? `<div class="ly-choice" id="lyChoice" hidden role="dialog" aria-modal="false" aria-labelledby="lyChoiceTitle"></div>
    <div class="ly-specctl" id="lySpecCtl" hidden></div>` : ""}
    <div class="ly-modal" id="lyModal" role="dialog" aria-labelledby="lyResultTitle" hidden></div>
  </div>`;
  GC.wire(box);

  const cv = box.querySelector("canvas.ly-world");
  const st = {
    rid: room.r,
    round: rnd,
    room,
    spec,
    touchMedia: window.matchMedia?.("(hover: none) and (pointer: coarse)"),
    meSeat,
    isHost: !spec && room.h === GC.me(),
    mode,
    sector,
    seed,
    box,
    cv,
    dom: {
      roomEl: box.querySelector(".lyoko-room"),
      sectorName: box.querySelector("#lySectorName"),
      flash: box.querySelector(".ly-flash"),
      wName: box.querySelector("#lyWName"),
      lpWrap: box.querySelector("#lyLpWrap"),
      lpBar: box.querySelector("#lyLpBar"),
      lpVal: box.querySelector("#lyLpVal"),
      veh: box.querySelector("#lyVeh"),
      rideHint: box.querySelector("#lyRideHint"),
      power: box.querySelector("#ltSkill"),
      fire: box.querySelector("#ltFire"),
      skillNm: box.querySelector("#lySkillNm"),
      skillCd: box.querySelector("#lySkillCd"),
      topPill: box.querySelector("#lyTopPill"),
      twrBar: box.querySelector("#lyTwrBar"),
      twrFill: box.querySelector("#lyTwrFill"),
      codeBar: box.querySelector("#lyCodeBar"),
      codePct: box.querySelector("#lyCodePct"),
      codeFill: box.querySelector("#lyCodeFill"),
      board: box.querySelector("#lyBoard"),
      radar: box.querySelector("#lyRadar"),
      cross: box.querySelector("#lyCross"),
      banner: box.querySelector("#lyBanner"),
      modal: box.querySelector("#lyModal"),
      specBar: box.querySelector("#lySpecBar"),
      touch: box.querySelector("#lyTouch"),
      ltCode: box.querySelector("#ltCode"),
      dismount: box.querySelector("#ltDismount"),
      ride: box.querySelector("#ltRide"),
      rideDecline: box.querySelector("#ltRideDecline"),
      flyDown: box.querySelector("#ltDown"),
      jump: box.querySelector("#ltJump"),
      lives: box.querySelector("#lyLives"),
      status: box.querySelector("#lyStatus"),
      sub: box.querySelector("#lySub"),
      sector5: box.querySelector("#lySector5"),
      xanaBar: box.querySelector("#lyXanaBar"),
      xanaTxt: box.querySelector("#lyXanaTxt"),
      xanaFill: box.querySelector("#lyXanaFill"),
      arrow: box.querySelector("#lyArrow"),
      arrowTxt: box.querySelector("#lyArrowTxt"),
      alert: box.querySelector("#lyAlert"),
      choice: box.querySelector("#lyChoice"),
      specCtl: box.querySelector("#lySpecCtl"),
    },
    layoutIndex: room.o?.layout ?? room.layout ?? null,
    resumed: !!(room.mine || (room.last_lyoko && room.last_lyoko.length) || room.mon_sync),
    orphans: [],
    viewSpectate: false,
    warriors: [],
    pickups: [], jumpPads: [], colliders: [], spawnPads: [],
    monsters: [],
    projectiles: [],
    voxels: [],
    wave: 1,
    waveClearTimer: 0,
    towerPct: mode === 1 ? 100 : 0,
    towerHold: 0,
    freeRoam: !!room.o?.free_roam,
    deactivated: !!room.o?.free_roam,
    teamScore: 0,
    matchOver: false,
    elapsed: 0,
    simTick: 0,
    evSeq: 1,
    outEvents: [],
    fxPulses: [],
    vfx: null,
    shoulder: 1,
    specFollow: -1,
    specYaw: 0.7,
    specPitch: 0.45,
    specDist: 28,
    specTarget: { x: 0, y: 2.0, z: 0 },
    joy: { x: 0, y: 0, pid: null },
    lookTouch: { pid: null, x: 0, y: 0 },
    touchBtns: { fire: false, skill: false, jump: false, down: false, code: false },
    draggingLook: false,
    lastMouse: { x: 0, y: 0 },
    webgl: false,
    disposables: [],
    dpr: Math.min(1.5, window.devicePixelRatio || 1),
    frameTimes: [],
    lastFrame: performance.now(),
    lastPost: 0,
    animId: 0,
  };
  const aiOptions=new URLSearchParams(window.location?.search||"");
  st.aiDifficulty=aiOptions.get("lyokoAI")||"normal";
  st.aiDebugEnabled=aiOptions.get("lyokoDebug")==="1";
  LYOKO.state = st;
  if(mode===1) st.ending=new GameEndingCinematic(st);

  // Build Warriors from room players & Warrior selections

  for (let s = 0; s < players.length; s++) {
    const addr = players[s];
    const cid = clamp(Number(chars[addr] ?? chars[String(addr)] ?? s) || 0, 0, 4);
    const ang = (s / Math.max(1, players.length)) * Math.PI * 2;
    const rad = 24;
    const wx = Math.cos(ang) * rad, wz = Math.sin(ang) * rad;
    const w = {
      seat: s,
      addr,
      name: names[addr] || `P${s + 1}`,
      charId: cid,
      x: wx, y: 0.2, z: wz,
      vx: 0, vy: 0, vz: 0,
      yaw: Math.atan2(-wx, -wz),
      pitch: 0,
      hp: 100,
      alive: true,
      respawnT: 0,
      score: 0,
      kills: 0,
      deaths: 0,
      flags: FLAG_ALIVE | FLAG_GROUNDED,
      grounded: true,
      vehicleT: 0, vehicleHp: 0,
      vehicleKind: OWN_VEHICLE[cid],
      shieldT: 0,
      abilityT: 0,
      attackT: 0,
      cooldown: 0,
      fireCd: 0,
      remote: null,
      model: null,
    };
    if (s === meSeat && room.mine) {
      w.x = room.mine.x ?? w.x;
      w.y = room.mine.y ?? w.y;
      w.z = room.mine.z ?? w.z;
      w.hp = room.mine.hp ?? 100;
      w.score = room.mine.score ?? 0;
      w.kills = room.mine.kills ?? 0;
      w.deaths = room.mine.deaths ?? 0;
      // A reconnect may resume as a replacement warrior chosen earlier in the match.
      if (Number.isInteger(room.mine.char_id) && room.mine.char_id !== cid) {
        w.charId = clamp(room.mine.char_id, 0, 4);
        w.vehicleKind = OWN_VEHICLE[w.charId];
      }
    }
    st.warriors.push(w);
  }

  // Initialize WebGL renderer with ACES Filmic tone mapping, PCFSoft shadows & luminous lighting
  if (typeof window.THREE !== "undefined") {
    try {
      const T = window.THREE;
      const renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(st.dpr);
      renderer.setSize(cv.clientWidth || 640, cv.clientHeight || 400, false);
      if (T.SRGBColorSpace) renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;

      const sec = LY_SECTORS[sector] || LY_SECTORS[0];
      const scene = new T.Scene();
      scene.background = new T.Color(sec.horizon);
      scene.fog = new T.FogExp2(sec.fog, sec.fogDensity || 0.0058);

      const cam = new T.PerspectiveCamera(56, (cv.clientWidth || 640) / Math.max(1, cv.clientHeight || 400), 0.12, 2400);
      const hemi=new T.HemisphereLight(sec.hemiSky, sec.hemiGround, 1.05);
      scene.add(hemi);

      const gl = renderer.getContext();
      const dbgExt = gl && gl.getExtension && gl.getExtension("WEBGL_debug_renderer_info");
      const glName = dbgExt ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL)) : "";
      const isSwift = /swiftshader/i.test(glName);
      st.isSwiftShader = isSwift;
      if (isSwift) {
        st.dpr = Math.min(st.dpr, 0.85);
        renderer.setPixelRatio(st.dpr);
      }
      const shSize = isSwift ? 512 : 1024;

      const [sdx, sdy, sdz] = sec.sunDir || [0.5, 0.6, 0.6];
      const sun = new T.DirectionalLight(sec.sunCol, sec.sunInt);
      sun.position.set(sdx * 54, sdy * 54, sdz * 54);
      sun.castShadow = true;
      sun.shadow.mapSize.set(shSize, shSize);
      sun.shadow.camera.left = -40;
      sun.shadow.camera.right = 40;
      sun.shadow.camera.top = 40;
      sun.shadow.camera.bottom = -40;
      sun.shadow.camera.near = 5;
      sun.shadow.camera.far = 135;
      sun.shadow.bias = -0.0008;
      sun.shadow.normalBias = 0.045;
      scene.add(sun);

      const rim = new T.DirectionalLight(sec.edge, 0.58);
      rim.position.set(-sdx * 38, 22, -sdz * 38);
      scene.add(rim);
      st.worldLights=[hemi,sun,rim];

      st.renderer = renderer;
      st.scene = scene;
      st.cam = cam;
      st.grad = makeToonGradient();
      st.webgl = true;
      // Load Warriors asynchronously via hybrid .glb -> procedural fallback loader
      st.warriors.forEach(w => loadEntityModel(st,w));
    } catch (e) {
      st.webgl = false;
    }
  }
  st.worldReady=false;
  st.dom.banner.hidden=false;
  st.dom.banner.textContent="Virtualization in progress…";
  openLyokoWorld(st,room).catch(error=>{
    if (LYOKO.state!==st) return;
    console.error("Lyoko sector load failed",error);
    st.dom.banner.hidden=false;
    st.dom.banner.textContent="Sector failed to load. Leave and reopen the mission.";
  });
  if (room.last_lyoko) {
    for (const p of room.last_lyoko) LYOKO.onEvent("lyoko", p);
  }
  if (room.results) LYOKO.showResults(room.results);

  wireControls(st);
  LYOKO.syncTouchOverlay();
  resizeRenderer(st);
  window.addEventListener("resize", onWindowResize);
  window.addEventListener("blur", onWindowBlur);
  document.addEventListener("visibilitychange", onVisChange);

  const tickLoop = (now) => {
    if (LYOKO.state !== st) return;
    st.animId = requestAnimationFrame(tickLoop);
    stepFrame(st, now);
  };
  st.animId = requestAnimationFrame(tickLoop);
};

LYOKO.updateRoomMeta = function (room) {
  const st = LYOKO.state;
  if (!st) return;
  st.room = room;
  if (!st.spec) st.isHost = room.h === GC.me();
  if (room.o?.free_roam && !st.freeRoam) st.ending?.explore();
  if (room.results && (!st.matchOver || room.results.ending)) LYOKO.showResults(room.results);
};

// Shots and voxels borrow from the renderer lifetime pools; a pulse owns only
// its material. Endings and sector switches bypass the normal expiry step.
function clearLyokoCombatEffects(st) {
  for (const shot of st.projectiles || []) shot.mesh?.removeFromParent();
  for (const voxel of st.voxels || []) voxel.mesh?.removeFromParent();
  for (const pulse of st.fxPulses || []) {
    pulse.mesh?.removeFromParent();
    pulse.mat?.dispose();
  }
  Object.assign(st,{projectiles:[],voxels:[],fxPulses:[],pendingCasts:null});
}

function disposeLyokoObject(root, sharedState) {
  const resources = new Set();
  const bitmaps = new Set();
  root?.traverse((obj) => {
    // Hoverboards and Mantas share the cached vehicle's geometry, material and
    // ImageBitmap across player models, pickups and successive sector maps.
    if (root!==sharedState?.scene && sharedState?.vehicleParts?.has(obj.geometry)) return;
    if (obj.isInstancedMesh) resources.add(obj); // Instance buffers belong to the object.
    if (obj.geometry && !obj.isSprite) resources.add(obj.geometry);
    if (obj.skeleton) resources.add(obj.skeleton);
    if (!obj.material) return;
    for (const mat of [].concat(obj.material)) {
      resources.add(mat);
      for (const value of Object.values(mat)) {
        if (value?.isTexture && value !== sharedState?.grad && value !== sharedState?.glowTex) {
          resources.add(value);
          if (typeof value.image?.close === "function") bitmaps.add(value.image);
        }
      }
    }
  });
  resources.forEach((resource) => resource.dispose());
  bitmaps.forEach((bitmap) => bitmap.close());
}

LYOKO.unmount = function () {
  const st = LYOKO.state;
  if (!st) return;
  cancelAnimationFrame(st.animId);
  st.ending?.dispose();
  st.wayTravel?.dispose();
  window.removeEventListener("resize", onWindowResize);
  window.removeEventListener("blur", onWindowBlur);
  if(st.onMouseUp) window.removeEventListener("mouseup",st.onMouseUp);
  if(st.onPointerLockChange) document.removeEventListener("pointerlockchange",st.onPointerLockChange);
  document.removeEventListener("visibilitychange", onVisChange);
  LYOKO.clearInputs();
  if (document.pointerLockElement === st.cv && document.exitPointerLock) {
    try { document.exitPointerLock(); } catch (e) { /* ignore */ }
  }
  if (st.disposables) {
    for (const d of st.disposables) {
      try { d.dispose(); } catch (e) { /* ignore */ }
    }
  }
  if (st.renderer) {
    try {
      disposeLyokoObject(st.scene, st);
      st.renderer.dispose();
    } catch (e) { /* ignore */ }
  }
  LYOKO.state = null;
};

LYOKO.clearInputs = function () {
  LYOKO.keys.clear();
  const st = LYOKO.state;
  if (!st) return;
  st.joy.x = 0; st.joy.y = 0; st.joy.pid = null;
  st.lookTouch.pid = null;
  st.touchBtns.fire = false; st.touchBtns.skill = false;
  st.touchBtns.jump = false; st.touchBtns.code = false; st.touchBtns.down = false;
  st.interactionTap = false;
  st.draggingLook = false;
  st.mouseFire = false;
  const knob = st.box?.querySelector("#ltKnob");
  if (knob) knob.style.transform = "translate3d(0, 0, 0)";
  st.box?.querySelectorAll(".lt-btn.active").forEach((b) => b.classList.remove("active"));
};

LYOKO.syncTouchOverlay = function () {
  const st = LYOKO.state;
  if (!st || !st.dom.touch) return;
  const blocked = (typeof GCCHAT !== "undefined" && GCCHAT.open)
    || (typeof S !== "undefined" && S.dashOpen)
    || !!document.querySelector(".sheet");
  st.dom.touch.hidden = !!blocked || st.matchOver || isTravelLocked(st);
};

function onWindowResize() { if (LYOKO.state) resizeRenderer(LYOKO.state); }
function onWindowBlur() { LYOKO.clearInputs(); }
function onVisChange() { if (document.hidden) LYOKO.clearInputs(); }

function resizeRenderer(st) {
  const w = st.cv.clientWidth || 640;
  const h = st.cv.clientHeight || 400;
  if (st.renderer && st.cam) {
    st.renderer.setPixelRatio(st.dpr);
    st.renderer.setSize(w, h, false);
    st.cam.aspect = w / Math.max(1, h);
    st.cam.updateProjectionMatrix();
  } else {
    st.cv.width = Math.round(w);
    st.cv.height = Math.round(h);
  }
}

// ------------------------------------------------------------------ Input Wiring (Desktop + Multi-touch)
function wireControls(st) {
  const cv = st.cv;

  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("mousedown", (e) => {
    if (st.matchOver || isTravelLocked(st)) return;
    if (st.spec || st.viewSpectate) {
      st.draggingLook = true;
      st.lastMouse = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button === 0) {
      if (document.pointerLockElement !== cv && cv.requestPointerLock && !isTouchDevice()) {
        try { cv.requestPointerLock(); } catch (err) { /* headless/iframe ok */ }
      }
      firePrimary(st);
      st.mouseFire = true;
      st.draggingLook = true;
      st.lastMouse = { x: e.clientX, y: e.clientY };
    } else if (e.button === 2) {
      triggerAbility(st);
    }
  });
  st.onMouseUp=()=>{ st.mouseFire=false; st.draggingLook=false; };
  window.addEventListener("mouseup",st.onMouseUp);
  let hadPointerLock = document.pointerLockElement === cv;
  st.onPointerLockChange = () => {
    const locked = document.pointerLockElement === cv;
    // A browser may consume Escape itself rather than deliver a keydown.
    if (hadPointerLock && !locked && LYOKO.state === st) LYOKO.clearInputs();
    hadPointerLock = locked;
  };
  document.addEventListener("pointerlockchange", st.onPointerLockChange);
  cv.addEventListener("mousemove", (e) => {
    if (st.matchOver) return;
    if (st.spec || st.viewSpectate) {
      if (!st.draggingLook) return;
      const dx = e.clientX - st.lastMouse.x, dy = e.clientY - st.lastMouse.y;
      st.lastMouse = { x: e.clientX, y: e.clientY };
      st.specYaw -= dx * 0.006;
      st.specPitch = clamp(st.specPitch + dy * 0.005, 0.08, 1.35);
      return;
    }
    if (document.pointerLockElement === cv) {
      const me = st.warriors[st.meSeat];
      if (me && !missionControlsWarrior(st,me)) {
        me.yaw -= (e.movementX || 0) * 0.0026;
        me.pitch = clamp(me.pitch - (e.movementY || 0) * 0.0022, -1.25, 1.25);
      }
    } else if (st.draggingLook) {
      const dx = e.clientX - st.lastMouse.x, dy = e.clientY - st.lastMouse.y;
      st.lastMouse = { x: e.clientX, y: e.clientY };
      const me = st.warriors[st.meSeat];
      if (me && !missionControlsWarrior(st,me)) {
        me.yaw -= dx * 0.005;
        me.pitch = clamp(me.pitch - dy * 0.004, -1.25, 1.25);
      }
    }
  });

  if (st.spec) {
    cv.addEventListener("wheel", (e) => {
      e.preventDefault();
      st.specDist = clamp(st.specDist + Math.sign(e.deltaY) * 2.2, 8, 65);
    }, { passive: false });

    // Pinch + touch orbit for mobile Spectator
    const pts = new Map();
    let pinchD = null;
    cv.addEventListener("pointerdown", (e) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const a = [...pts.values()];
        pinchD = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      }
    });
    cv.addEventListener("pointermove", (e) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) {
        st.specYaw -= (e.clientX - prev.x) * 0.007;
        st.specPitch = clamp(st.specPitch + (e.clientY - prev.y) * 0.006, 0.08, 1.35);
      } else if (pts.size === 2) {
        const a = [...pts.values()];
        const nd = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        if (pinchD) st.specDist = clamp(st.specDist * (pinchD / Math.max(10, nd)), 8, 65);
        pinchD = nd;
      }
    });
    const dropPtr = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinchD = null; };
    cv.addEventListener("pointerup", dropPtr);
    cv.addEventListener("pointercancel", dropPtr);

    st.dom.specBar?.querySelectorAll("[data-cam]").forEach((b) => (b.onclick = () => setSpecCam(st, +b.dataset.cam)));
    st.dom.board?.addEventListener("click", (e) => {
      const row = e.target.closest("[data-seat]");
      if (row) setSpecCam(st, +row.dataset.seat);
    });
    return;
  }

  // Mobile Touch Controls (active player)
  const joy = st.box.querySelector("#ltJoy");
  const knob = st.box.querySelector("#ltKnob");
  const look = st.box.querySelector("#ltLook");
  if (joy && knob) {
    const updateJoy = (cx, cy) => {
      const r = joy.getBoundingClientRect();
      const maxR = Math.max(24, r.width * 0.38);
      let dx = cx - (r.left + r.width / 2);
      let dy = cy - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      st.joy.x = dx / maxR;
      st.joy.y = dy / maxR;
      knob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    };
    joy.addEventListener("pointerdown", (e) => {
      e.preventDefault(); st.joy.pid = e.pointerId;
      try { joy.setPointerCapture(e.pointerId); } catch (err) {}
      updateJoy(e.clientX, e.clientY);
    });
    joy.addEventListener("pointermove", (e) => {
      if (e.pointerId === st.joy.pid) updateJoy(e.clientX, e.clientY);
    });
    const endJoy = (e) => {
      if (e.pointerId !== st.joy.pid) return;
      st.joy.pid = null; st.joy.x = 0; st.joy.y = 0;
      knob.style.transform = "translate3d(0, 0, 0)";
    };
    joy.addEventListener("pointerup", endJoy);
    joy.addEventListener("pointercancel", endJoy);
    joy.addEventListener("lostpointercapture", endJoy);
  }
  if (look) {
    look.addEventListener("pointerdown", (e) => {
      e.preventDefault(); st.lookTouch.pid = e.pointerId;
      st.lookTouch.x = e.clientX; st.lookTouch.y = e.clientY;
      try { look.setPointerCapture(e.pointerId); } catch (err) {}
    });
    look.addEventListener("pointermove", (e) => {
      if (e.pointerId !== st.lookTouch.pid) return;
      const dx = e.clientX - st.lookTouch.x, dy = e.clientY - st.lookTouch.y;
      st.lookTouch.x = e.clientX; st.lookTouch.y = e.clientY;
      if (st.viewSpectate) {
        st.specYaw -= dx * 0.007;
        st.specPitch = clamp(st.specPitch + dy * 0.006, 0.08, 1.35);
        return;
      }
      const me = st.warriors[st.meSeat];
      if (me && !missionControlsWarrior(st,me)) {
        me.yaw -= dx * 0.0075;
        me.pitch = clamp(me.pitch - dy * 0.0055, -1.25, 1.25);
      }
    });
    const endLook = (e) => { if (e.pointerId === st.lookTouch.pid) st.lookTouch.pid = null; };
    look.addEventListener("pointerup", endLook);
    look.addEventListener("pointercancel", endLook);
    look.addEventListener("lostpointercapture", endLook);
  }
  const bindHold = (id, key, onDown) => {
    const el = st.box.querySelector(id);
    if (!el) return;
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      st.touchBtns[key] = true;
      if(key==="code") st.interactionTap=true;
      if(e.isTrusted) el.setPointerCapture?.(e.pointerId);
      el.classList.add("active");
      if (onDown) onDown();
    });
    const end = () => { st.touchBtns[key] = false; el.classList.remove("active"); };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("lostpointercapture", end);
    el.addEventListener("pointerleave", end);
  };
  bindHold("#ltFire", "fire", () => firePrimary(st));
  bindHold("#ltSkill", "skill", () => triggerAbility(st));
  bindHold("#ltJump", "jump", () => triggerJump(st));
  bindHold("#ltDown", "down", null);
  bindHold("#ltCode", "code", null);
  st.dom.dismount?.addEventListener("click",()=>dismountWarrior(st));
  st.dom.ride?.addEventListener("click",()=>rideInput(st));
  st.dom.rideDecline?.addEventListener("click",()=>rideInput(st,true));
  const camBtn = st.box.querySelector("#ltCam");
  if (camBtn) camBtn.onclick = () => { st.shoulder = -st.shoulder; };
}

function isTouchDevice() {
  return window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches;
}

function setSpecCam(st, s) {
  if (st.viewSpectate && !st.spec) {
    st.specFollowEntity = viewableEntities(st)[s] || null;
    st.specHtml = "";
    return;
  }
  st.specFollow = s;
  st.dom.specBar?.querySelectorAll("[data-cam]").forEach((b) =>
    b.setAttribute("aria-pressed", String(+b.dataset.cam === s)),
  );
  st.dom.board?.querySelectorAll(".row").forEach((r) =>
    r.classList.toggle("followed", +r.dataset.seat === s),
  );
}

LYOKO.onKey = function (e) {
  const st = LYOKO.state;
  if (!st) return false;
  const k = e.key.toLowerCase();
  if (k === "escape") {
    LYOKO.clearInputs();
    if (document.pointerLockElement === st.cv) document.exitPointerLock?.();
    else if (!st.matchOver) {
      // An open travel dialog already released the cursor; retain Cancel.
      st.wayTravel?.key(k) || st.travel?.key(k);
    }
    // Never fall through to Game Center's close shortcut in a Lyoko view.
    return true;
  }
  if (st.matchOver) return false;
  if(st.wayTravel?.key(k) || st.travel?.key(k)) return true;
  if (st.spec) {
    if (k === "0" || k === "f") { setSpecCam(st, -1); return true; }
    if (["1", "2", "3", "4"].includes(k)) {
      const idx = +k - 1;
      if (idx < st.warriors.length) setSpecCam(st, idx);
      return true;
    }
    return false;
  }
  if (st.viewSpectate) {
    // A player who chose to spectate (or ran out of respawns) follows any entity.
    if (k === "0") { setSpecCam(st,-1); return true; }
    if (["1", "2", "3", "4", "5", "6"].includes(k)) {
      const list = viewableEntities(st);
      if (+k - 1 < list.length) setSpecCam(st,+k-1);
      return true;
    }
    if (k === "c" && st.mode === 1) { openChoicePanel(st, true); return true; }
    return false;
  }
  if (k==="r" || k==="b") { if(!e.repeat && typeof rideInput==="function") rideInput(st,k==="b"); return true; }
  if (["w", "a", "s", "d", " ", "e", "q", "f", "g", "v", "shift", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
    if (LYOKO.keys.has(k)) return true;
    LYOKO.keys.add(k);
    if (k === "f" && !e.repeat) st.interactionTap=true;
    if (k === " ") triggerJump(st);
    if (k === "e" || k === "q") triggerAbility(st);
    if (k === "g") {
      if(st.warriors[st.meSeat]?.passengerOf!=null && typeof rideInput==="function") rideInput(st);
      else dismountWarrior(st);
    }
    if (k === "v") st.shoulder = -st.shoulder;
    return true;
  }
  return false;
};

window.addEventListener("keyup", (e) => {
  LYOKO.keys.delete(e.key.toLowerCase());
});

// ------------------------------------------------------------------ Actions & Combat
function queueEv(st, ev) {
  st.evSeq = (st.evSeq + 1) & 255;
  ev.seq = st.evSeq;
  if (st.outEvents.length < 16) st.outEvents.push(ev);
}

function dismountWarrior(st, destroyed=false) {
  const w=st.warriors[st.meSeat];
  if (!w?.vehicleT || !w.alive || w.carthageTrip || isTravelLocked(st) || missionControlsWarrior(st,w)) return;
  w.vehicleT=0; w.flags &= ~FLAG_VEHICLE;
  if (st.isHost && st.ride?.driver===w.charId) rideDismount(st,"driver");
  if (destroyed || !(w.vehicleHp>0)) {
    resetVehiclePickup(st,w);
    return;
  }
  const pk=st.pickups.find(p=>p.kind===OWN_VEHICLE[w.charId]);
  if (!pk) return;
  setParkedVehicle(pk,w.x,w.y,w.z,bodyHeading(w),vehiclePickupSpace(w),w.vehicleHp,w.seat);
  pk.waitForOwnerExit=true;
  pk.nextParkPost=st.elapsed+1;
  storeLocalVehicleParking(st,pk);
  queueEv(st,parkedVehicleEvent(st,pk,w.seat));
}

// Virtualizing warriors cannot act; spawn protection also disables attacks.
function lifeLocked(w) { return !!(w && (w.virtT > 0 || w.gone)); }
function attackLocked(w) { return !!(w && (w.virtT > 0 || w.protectT > 0 || w.gone)); }
function isTravelLocked(st) { return !!(st && (st.travel?.locked || st.wayTravel?.locked)); }

function triggerJump(st) {
  if(isTravelLocked(st)) return;
  const me = st.warriors[st.meSeat];
  if (!me || !me.alive || missionControlsWarrior(st,me) || me.carthageTrip || me.frozenT>0 || lifeLocked(me)) return;
  if (me.passengerOf!=null) return;
  if (me.grounded || (me.charId === 1 && me.abilityT > 0)) {
    me.vy = me.charId === 1 && me.abilityT > 0 ? 7.8 : 9.4;
    me.grounded = false;
  }
}

function firePrimary(st) {
  const me = st.warriors[st.meSeat];
  if (isTravelLocked(st) || !st.worldReady || !me || !me.alive || missionControlsWarrior(st,me) || me.frozenT>0 || attackLocked(me) || (me.inTower && !canFireInside(st,me)) || me.fireCd > 0 || (me.charId===4 && me.abilityT>0)) return;
  if (me.passengerOf!=null || me.carthageTrip) return;
  const cd = LY_CHARS[me.charId] || LY_CHARS[0];
  if (me.charId===2 && st.projectiles.filter(p=>p.ownerSeat===me.seat && p.kind===2 && !p.isMon).length>=2) return;
  me.fireCd = cd.rof;
  me.attackT = 0.25;
  lyPlaySfx("fire");

  performPrimary(st,me,me.yaw,me.pitch);
  queueEv(st, { k: "fire", a: me.yaw, b: me.pitch, c: 0, by: me.seat, tgt: 255, v1: me.charId, v2: 0 });
}

// Shared active and recharge timing, indexed by warrior ID.
const LY_ABILITY_TIMING = [
  {active:4, recharge:18}, {active:10, recharge:30}, {active:1.32, recharge:22},
  {active:4, recharge:18}, {active:5, recharge:25},
];

function tickWarriorAbility(w,dt) {
  const active=Math.max(0,w.abilityT||0);
  w.abilityT=Math.max(0,active-dt);
  // Hold recharge during the active portion, including a frame straddling expiry.
  const elapsed=w.charId===2?dt:Math.max(0,dt-active);
  w.cooldown=Math.max(0,(w.cooldown||0)-elapsed);
  w.shieldT=Math.max(0,(w.shieldT||0)-dt);
}

function activateWarriorAbility(st,w,target=null,broadcast=true) {
  if(!w?.alive || w.frozenT>0 || w.inTower || attackLocked(w) || w.abilityT>0 ||
     w.cooldown>0 || (w.charId===1 && (w.vehicleT>0 || w.passengerOf!=null))) return false;
  const timing=LY_ABILITY_TIMING[w.charId];
  if(!timing || (w.charId===2 && !target)) return false;
  w.abilityT=timing.active;w.cooldown=timing.recharge;
  if(w.charId===0 || w.charId===4) w.shieldT=w.abilityT;
  if(w.charId===1) {w.grounded=false;w.vy=5;}
  if(w.charId===2) {
    if(st.mode===1 || !target.vehicleT) liftTarget(target,w.yaw);
    if(st.mode===1 && Number.isInteger(target.type) &&
       (target.type!==3 || [LY_CAST.vertical,LY_CAST.horizontal].includes(target.cast?.name))) {
      damageMonster(st,target,18,false,w.seat,[1,4].includes(target.type));
    }
  }
  if(w.charId===4) {
    w.vx=(w.vx||0)-Math.sin(w.yaw)*18;
    w.vz=(w.vz||0)-Math.cos(w.yaw)*18;
  }
  spawnAbilityVfx(st,w.charId,w.x,w.y,w.z,w.yaw);
  if(broadcast) queueEv(st,{k:"ability",a:w.x,b:w.y,c:w.z,by:w.seat,
    tgt:target?(st.mode===1?target.id&255:target.seat):255,v1:w.charId,v2:1});
  return true;
}

function triggerAbility(st) {
  if(isTravelLocked(st)) return;
  const me=st.warriors[st.meSeat];
  if(!st.worldReady || !me?.alive || missionControlsWarrior(st,me) ||
     me.carthageTrip || me.frozenT>0 || me.inTower || attackLocked(me)) return;
  if(me.charId===1 && me.abilityT>0) {me.abilityT=0;return;}
  if(me.abilityT>0 || me.cooldown>0) return;
  if(me.charId===3 || me.charId===4) dismountWarrior(st);
  const target=me.charId===2?telekinesisTarget(st,me):null;
  if(activateWarriorAbility(st,me,target)) lyPlaySfx("ability");
}

function ensureVfxBank(st) {
  if (st.vfx) return st.vfx;
  if (!st.scene || typeof window.THREE === "undefined") return null;
  const T = window.THREE;
  const arrowGeo = new T.CylinderGeometry(0.025, 0.085, 0.90, 6);
  arrowGeo.rotateX(Math.PI / 2);
  const orbGeo = new T.SphereGeometry(0.25, 10, 8);
  const orbHaloGeo = new T.TorusGeometry(0.34, 0.03, 6, 16);
  const fanGeo = new T.CylinderGeometry(0.32, 0.05, 0.036, 8, 1, false, -Math.PI * 0.45, Math.PI * 0.9);
  const arcGeo = new T.TorusGeometry(0.72, 0.075, 6, 14, Math.PI * 0.82);
  arcGeo.rotateZ(Math.PI * 0.09);
  arcGeo.rotateX(Math.PI / 2);
  const cleaveGeo = new T.TorusGeometry(0.86, 0.095, 6, 14, Math.PI * 0.88);
  cleaveGeo.rotateZ(Math.PI * 0.06);
  cleaveGeo.rotateX(Math.PI / 2);
  const monBoltGeo = new T.CylinderGeometry(0.035, 0.075, 0.78, 6);
  monBoltGeo.rotateX(Math.PI / 2);
  const monRingGeo = new T.TorusGeometry(0.95, 0.09, 6, 22);
  monRingGeo.rotateX(Math.PI / 2);

  const impactRingGeo = new T.RingGeometry(0.20, 0.44, 18);
  impactRingGeo.rotateX(-Math.PI / 2);
  const teleRingGeo = new T.TorusGeometry(1.0, 0.024, 6, 32);
  teleRingGeo.rotateX(Math.PI / 2);
  const sprintEchoGeo = new T.CapsuleGeometry(0.22, 0.92, 4, 8);
  const smokePuffGeo = new T.IcosahedronGeometry(0.46, 1);
  const voxelGeo = new T.BoxGeometry(0.22, 0.22, 0.22);
  const scanColGeo = new T.CylinderGeometry(0.76, 0.76, 2.55, 22, 1, true);

  const geos = [
    arrowGeo, orbGeo, orbHaloGeo, fanGeo, arcGeo, cleaveGeo, monBoltGeo, monRingGeo,
    impactRingGeo, teleRingGeo, sprintEchoGeo, smokePuffGeo, voxelGeo, scanColGeo,
  ];
  const coreMat = new T.MeshBasicMaterial({ color: 0xffffff });
  const mats = {
    core: coreMat,
    0: new T.MeshBasicMaterial({ color: 0xd8b4fe }),
    1: new T.MeshBasicMaterial({ color: 0xff6eb4 }),
    2: new T.MeshBasicMaterial({ color: 0xf43f5e }),
    3: new T.MeshBasicMaterial({ color: 0x38bdf8 }),
    4: new T.MeshBasicMaterial({ color: 0x60a5fa }),
    mon: new T.MeshBasicMaterial({ color: 0xff1e42 }),
  };
  const tex = makeGlowTexture();
  const glowMats = {};
  const voxelMats = {};
  for (const hex of [0xc084fc, 0xff5fa2, 0xf43f5e, 0x38bdf8, 0x60a5fa, 0xff1e42, 0x00e5ff]) {
    glowMats[hex] = new T.SpriteMaterial({
      map: tex, color: hex, transparent: true, opacity: 0.92,
      blending: T.AdditiveBlending, depthWrite: false,
    });
    voxelMats[hex] = new T.MeshBasicMaterial({ color: hex });
  }
  st.disposables.push(...geos, ...Object.values(mats), ...Object.values(glowMats), ...Object.values(voxelMats));
  st.vfx = {
    geos: { arrowGeo, orbGeo, orbHaloGeo, fanGeo, arcGeo, cleaveGeo, monBoltGeo, monRingGeo, impactRingGeo, teleRingGeo, sprintEchoGeo, smokePuffGeo, voxelGeo, scanColGeo },
    mats, glowMats, voxelMats, tex,
  };
  return st.vfx;
}

function makeScanColMaterial(colHex) {
  const T = window.THREE;
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: {
      uColor: { value: new T.Color(colHex) },
      uProg: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uProg;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.35);
        float scan = smoothstep(0.15, 0.92, abs(sin((vUv.y - uProg * 1.8) * 34.0)));
        float cols = 0.55 + 0.45 * sin(vUv.x * 50.265);
        float edgeFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
        float alpha = (0.10 + 0.68 * fres) * (0.35 + 0.65 * scan) * cols * edgeFade * (1.0 - uProg);
        vec3 col = mix(uColor, vec3(0.92, 0.99, 1.0), 0.45 * fres + 0.25 * scan);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function getSharedGlowMat(bank, colHex) {
  if (!bank.glowMats[colHex]) {
    const m = new window.THREE.SpriteMaterial({
      map: bank.tex, color: colHex, transparent: true, opacity: 0.92,
      blending: window.THREE.AdditiveBlending, depthWrite: false,
    });
    bank.glowMats[colHex] = m;
    LYOKO.state?.disposables?.push(m);
  }
  return bank.glowMats[colHex];
}

function spawnFxPulse(st, kind, x, y, z, colHex, life = 0.45, yaw = 0) {
  const bank = ensureVfxBank(st);
  if (!bank) return;
  const T = window.THREE;
  let geo = bank.geos.impactRingGeo;
  let additive = true;
  let opacity = 0.85;
  if (kind === "tele") { geo = bank.geos.teleRingGeo; opacity = 0.64; }
  else if (kind === "echo") { geo = bank.geos.sprintEchoGeo; additive = false; opacity = 0.36; }
  else if (kind === "smoke") { geo = bank.geos.smokePuffGeo; additive = false; opacity = 0.65; }
  else if (kind === "scan") { geo = bank.geos.scanColGeo; }
  const mat = kind === "scan"
    ? makeScanColMaterial(colHex)
    : new T.MeshBasicMaterial({
      color: colHex,
      transparent: true,
      opacity,
      side: T.DoubleSide,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
      depthWrite: false,
    });
  const mesh = new T.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  st.scene.add(mesh);
  st.fxPulses.push({ kind, mesh, mat, life, maxLife: life, baseScale: kind === "tele" ? 0.8 : 1.0 });
}

function spawnAbilityVfx(st, charId, x, y, z, yaw = 0) {
  if (!st.scene || typeof window.THREE === "undefined") return;
  if (charId === 0) {
    spawnFxPulse(st, "impact", x, y + 0.95, z, 0xc084fc, 0.45, yaw);
  } else if (charId === 1) {
    spawnFxPulse(st, "impact", x, y + 0.35, z, 0xff5fa2, 0.50, yaw);
  } else if (charId === 2) {
    spawnFxPulse(st, "tele", x, y + 0.72, z, 0xe11d48, 0.55, yaw);
  } else if (charId === 3) {
    spawnFxPulse(st, "echo", x, y + 0.95, z, 0x06b6d4, 0.40, yaw);
  } else {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      spawnFxPulse(st, "smoke", x + Math.cos(a) * 0.5, y + 0.85, z + Math.sin(a) * 0.5, 0x2a183b, 0.52, yaw);
    }
  }
}

function spawnProjectile(st, ownerSeat, kind, x, y, z, vx, vy, vz, dmg, life, rad, isMon = false, monType = -1, attack = -1) {
  let mesh = null;
  let spinY = 0;
  const bank = ensureVfxBank(st);
  if (bank) {
    const T = window.THREE;
    const cols = [0xc084fc, 0xff5fa2, 0xf43f5e, 0x38bdf8, 0x60a5fa];
    const col = isMon ? (LY_ATTACKS[attack]?.[5] ?? 0xff1e42) : (cols[kind] || 0x00e5ff);
    let geo = bank.geos.arrowGeo;
    const mat = isMon ? bank.mats.mon : (bank.mats[kind] || bank.mats.core);
    if (isMon) {
      geo = monType === 3 ? bank.geos.monRingGeo : bank.geos.monBoltGeo;
    } else if (kind === 1) {
      geo = bank.geos.orbGeo;
    } else if (kind === 2) {
      geo = bank.geos.fanGeo;
      spinY = 18;
    } else if (kind === 3) {
      geo = bank.geos.arcGeo;
    } else if (kind === 4) {
      geo = bank.geos.cleaveGeo;
    }
    mesh = isMon && attack>=0 ? attackMesh(st,attack) : new T.Mesh(geo, mat);
    if (!isMon && kind === 1) {
      const halo = new T.Mesh(bank.geos.orbHaloGeo, bank.mats.core);
      mesh.add(halo);
    }
    const sp = new T.Sprite(getSharedGlowMat(bank, col));
    const gSize = Math.max(1.1, rad * (isMon && monType === 3 ? 3.4 : 2.6));
    sp.scale.set(gSize, gSize, 1);
    mesh.add(sp);
    mesh.position.set(x, y, z);
    mesh.lookAt(x + vx, y + vy, z + vz);
    st.scene.add(mesh);
  }
  const projectile={ ownerSeat, kind, isMon, monType, attack, spinY, x, y, z, vx, vy, vz, dmg, life, rad, mesh };
  if (kind===2 && !isMon) projectile.struck=new Set();
  st.projectiles.push(projectile);
  return projectile;
}

function spawnVoxelBurst(st, x, y, z, colHex, count = 14) {
  lyPlaySfx("devirt");
  const bank = ensureVfxBank(st);
  if (!bank) return;
  const T = window.THREE;
  // Season 4 digital vertical scan-line column around the devirtualizing entity
  spawnFxPulse(st, "scan", x, y + 1.15, z, colHex, 0.65, 0);
  if (!bank.voxelMats[colHex]) {
    bank.voxelMats[colHex] = new T.MeshBasicMaterial({ color: colHex });
    st.disposables.push(bank.voxelMats[colHex]);
  }
  const mat = bank.voxelMats[colHex];
  for (let i = 0; i < count; i++) {
    const m = new T.Mesh(bank.geos.voxelGeo, mat);
    m.position.set(x, y + 0.8, z);
    st.scene.add(m);
    const a = Math.random() * Math.PI * 2;
    const sp = 2.5 + Math.random() * 5.0;
    st.voxels.push({
      mesh: m,
      vx: Math.cos(a) * sp,
      vy: 3.5 + Math.random() * 6.5,
      vz: Math.sin(a) * sp,
      life: 0.9,
    });
  }
}

// ------------------------------------------------------------------ Co-op X.A.N.A. Monster Waves & AI
function removeMonsterModel(st, monster) {
  monster.mesh?.removeFromParent();
  disposeLyokoObject(monster.mesh, st);
  monster.mesh = null;
  monster.model = null;
}

// Network Y denotes the feet of a Kankrelat and the centre of the hovering
// or rolling enemies. Imported art is normalised to its lowest point.
function monsterFeetY(m) {
  const def = LY_MON_DEFS[m.type];
  return m.y - ([2,7].includes(m.type) ? def.h / 2 : def.yOff);
}

// Co-op monsters are spawned continuously by the encounter director (lyoko-director.js).
// This resets the roster and places the opening encounter around the team (host).
function spawnMonstersForWave(st, wave) {
  for (const m of st.monsters) removeMonsterModel(st, m);
  st.monsters = [];
  if (st.mode !== 1) return;
  st.wave = wave || 1;
  if (st.isHost) {
    st.director = null;
    spawnOpeningEncounter(st);
  }
}

function damageMonster(st, m, baseDmg, isCrit, bySeat, stagger=false) {
  if (!m || !m.alive) return;
  if(stagger) {m.staggerT=1.25;m.cast=null;}
  const dmg = isCrit ? Math.round(baseDmg * 2.0) : baseDmg;
  m.hp = Math.max(0, m.hp - dmg);
  m.lastHitAt = st.elapsed;
  st.sector5?.onMonsterDamaged?.(m, bySeat, dmg);
  const w = st.warriors[bySeat];
  if (w) {
    w.score += isCrit ? 12 : 6;
    if (m.hp === 0) {
      w.score += (LY_MON_DEFS[m.type]?.pts || 25) + (isCrit ? 15 : 0);
      w.kills += 1;
      st.teamScore += 25;
      if(bySeat===st.meSeat && st.dom?.alert?.hidden)
        flashAlert(st,(LY_MON_DEFS[m.type]?.name || "Monster")+" destroyed.","good");
    }
  }
  if (m.hp === 0) {
    m.alive = false;
    spawnVoxelBurst(st, m.x, m.y, m.z, 0xff1e42, 16);
    removeMonsterModel(st, m);
  }
  if (bySeat === st.meSeat) {
    queueEv(st, { k: "mon_hit", a: m.x, b: m.y, c: m.z, by: bySeat, tgt: m.id & 255, v1: dmg, v2: (isCrit ? 1 : 0) | (stagger ? 2 : 0) });
  }
}

// ------------------------------------------------------------------ Fixed Physics & Frame Step
function stepFrame(st, now) {
  const rawDt = (now - st.lastFrame) / 1000;
  st.lastFrame = now;
  const dt = clamp(rawDt, 0.001, 0.05);
  st.lastDt = dt;

  // Dynamic DPR scaling if frame times creep up
  st.frameTimes.push(rawDt * 1000);
  if (st.frameTimes.length >= 30) {
    const avg = st.frameTimes.reduce((a, b) => a + b, 0) / st.frameTimes.length;
    st.frameTimes.length = 0;
    if (avg > 28 && st.dpr > 0.72 && st.renderer) {
      st.dpr = st.dpr > 0.9 ? 0.85 : 0.70;
      resizeRenderer(st);
    }
  }

  if (!st.worldReady && !st.wayTravel?.inStream) return;
  if (!st.worldReady) {
    // Keep animating the 3D Way Tower data stream while target sector assets load asynchronously.
    st.elapsed += clamp(rawDt, .001, .25);
    st.wayTravel.pose();
    st.wayTravel.display();
    stepVisuals(st, dt);
    st.wayTravel.camera();
    if (st.renderer && st.scene && st.cam) st.renderer.render(st.scene, st.cam);
    return;
  }
  if (st.ending?.active) {
    st.ending.tick();
    if(st.renderer) {
      if(st.carthage && typeof drawCarthage==="function") drawCarthage(st);
      else st.renderer.render(st.scene,st.cam);
    }
    else draw2DFallback(st);
    return;
  }
  st.elapsed += isTravelLocked(st)?clamp(rawDt,.001,.25):dt;
  st.travel?.tick();
  st.wayTravel?.tick();
  if(!st.worldReady) return;
  if(st.sector5) st.sector5.realDt=Math.max(0,rawDt);
  if(st.carthage) updateCarthage(st,st.elapsed);
  if (st.skyMat) st.skyMat.uniforms.uTime.value = st.elapsed;
  if (st.seaMat) st.seaMat.uniforms.uTime.value = st.elapsed;

  tickLifeTimers(st, dt);
  if(!isTravelLocked(st)) stepLyokoSimulation(st,dt);
  if(st.ending?.active) return;
  stepVisuals(st, dt);
  updateCamera(st, dt);
  updateHud(st);
  drawRadar(st);
  st.travel?.display();
  st.wayTravel?.display();

  if (st.renderer && st.scene && st.cam) {
    if(st.carthage) drawCarthage(st);
    else st.renderer.render(st.scene, st.cam);
  } else {
    draw2DFallback(st);
  }
  if (!st.spec && st.meSeat !== null && !st.matchOver && now - st.lastPost >= 50) {
    st.lastPost = now;
    postLocalState(st);
  }
}

function stepLyokoSimulation(st,dt) {
  for(const pk of st.pickups) if(pk.cd>0) pk.cd=Math.max(0,pk.cd-dt);
  // Movement sweeps subdivide by distance so fast flight cannot skip thin surfaces.
  if (!st.spec && !st.matchOver && st.meSeat !== null) {
    stepLocalPlayer(st, dt);
  }
  interpolateRemotes(st, dt);
  stepMissionReplicas(st,dt);
  if(!st.isHost && st.mission) for(const w of missionEntities(st)) {
    if(w.corrupt && w.charId!==1) tickWarriorAbility(w,dt);
  }
  if(typeof stepRide==="function") stepRide(st,dt);
  stepProjectiles(st, dt);
  stepCoopMonsters(st, dt);
  stepModeRules(st, dt);
}

// Lifecycle timers for every warrior entity on this station.
function tickLifeTimers(st, dt) {
  for (const w of missionEntities(st)) {
    if (w.virtT > 0) w.virtT = Math.max(0, w.virtT - dt);
    if (w.protectT > 0) w.protectT = Math.max(0, w.protectT - dt);
  }
}

// Co-op revirtualization is granted by the host roster: the countdown starts at the
// defeat, and the warrior returns once the host confirms a respawn was available.
function stepRespawn(st, me, dt) {
  if (st.mode === 0) { me.flags = 0; return; }
  me.respawnT -= dt;
  const rs = rosterSeat(st, me.seat);
  if (rs?.status === LY_STATUS.eliminated) { me.gone = true; me.flags = 0; return; }
  if (me.respawnT > 0 || me.gone) { me.flags = 0; return; }
  if (!st.freeRoam && rs && rs.status !== LY_STATUS.respawning) { me.flags = 0; return; }   // awaiting the host's verdict
  const anchors = me.recoverAt ? [me.recoverAt] : [];
  for (const q of loyalTargets(st)) if (q !== me && !q.inTower) anchors.push(q);
  const home = st.spawnPads[me.seat % st.spawnPads.length];
  const pad = anchors.length ? findSafeSpawn(st, anchors) :
    home && spawnSpotClear(st,home.x,home.y,home.z) ? home : findSafeSpawn(st,home);
  Object.assign(me, {x: pad.x, y: pad.y, z: pad.z, vx: 0, vy: 0, vz: 0, yaw: pad.yaw || 0, hp: 100, alive: true,
    inTower: false, corrupt: false, recoverAt: null, frozenT: 0, venomT: 0, levitation: null});
  resolveActorMotion(st, me, actorPosition(me));
  const kind = me.recovering ? 3 : 1;
  me.recovering = false;
  startVirtualization(st, me, kind);
  queueEv(st, { k: "virt", by: me.seat, tgt: me.charId, a: me.x, b: me.y, c: me.z, v1: kind, v2: 0 });
  me.flags = FLAG_ALIVE;
}

function stepLocalPlayer(st, dt) {
  const me = st.warriors[st.meSeat];
  if (!me || missionControlsWarrior(st,me)) return;

  if (me.fireCd > 0) me.fireCd = Math.max(0, me.fireCd - dt);
  tickWarriorAbility(me,dt);
  if (me.attackT > 0) me.attackT = Math.max(0, me.attackT - dt);


  if (!me.alive) { stepRespawn(st, me, dt); return; }
  if (me.carthageTrip) return;
  if (me.virtT > 0) {
    // Assembling on Lyoko: hold the reserved spawn point until the avatar is ready.
    me.vx = me.vy = me.vz = 0; me.grounded = true;
    me.flags = FLAG_ALIVE | FLAG_GROUNDED;
    return;
  }

  if (me.venomT>0) {
    me.venomT-=dt;me.venomTick-=dt;
    if(me.venomTick<=0) {me.venomTick+=1;hurtLocalWarrior(st,4,254);}
    if(!me.alive) return;
  }
  if (me.frozenT>0) me.frozenT=Math.max(0,me.frozenT-dt);
  if(me.passengerOf!=null) {me.flags=FLAG_ALIVE;return;}
  me.rideFalling=false; // human passengers use the normal gravity path after dismount
  const start=actorPosition(me);
  if (advanceLevitation(me,dt)) {
    resolveActorMotion(st,me,start);
    if (!me.inTower && me.y<=st.killY) devirtualizeWarrior(st,me,254);
    return;
  }
  if (me.liftTo != null) {
    const delta=me.liftTo-me.y;
    me.vy=Math.sign(delta)*12;
    me.y+=Math.sign(delta)*Math.min(Math.abs(delta),dt*12);
    resolveActorMotion(st,me,start);
    if (Math.abs(me.y-me.liftTo)<.01) { me.liftTo=null; me.vy=0; }
    return;
  }
  if (st.mouseFire || st.touchBtns.fire) firePrimary(st);

  // Movement vector relative to camera yaw
  const keys = LYOKO.keys;
  let inF = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
  let inR = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
  inF -= st.joy.y;
  inR += st.joy.x;
  if(me.frozenT>0) {inR=0;inF=0;me.vx=me.vz=0;}
  const inMag = Math.hypot(inF, inR);
  if (inMag > 1) { inF /= inMag; inR /= inMag; }

  const cd = LY_CHARS[me.charId] || LY_CHARS[0];
  let topSpd = cd.speed;
  if (isContained(st,me)) topSpd*=.42;
  if (me.vehicleT > 0) topSpd *= 1.55;
  if (me.charId === 3 && me.abilityT > 0) topSpd *= 2.05; // Ulrich Super Sprint
  const rideCap=typeof rideSpeedCap==="function"?rideSpeedCap(st,me):Infinity;
  topSpd=Math.min(topSpd,rideCap);

  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  const rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  const smoke=me.charId===4 && me.abilityT>0;
  const flight=(me.charId===1 && me.abilityT>0) || me.vehicleT>0;
  if (smoke && !(me.frozenT>0)) { topSpd=22; if (inMag<.1) inF=1; }
  const tx = (fx * inF + rx * inR) * topSpd;
  const tz = (fz * inF + rz * inR) * topSpd;

  const fric = st.sectorInfo?.friction ?? 0.86;
  const accel = me.grounded ? clamp((1 - fric) * 45 + 3.0, 2.2, 16) : 5.5;
  me.vx = lerp(me.vx, tx, clamp(accel * dt, 0, 1));
  me.vz = lerp(me.vz, tz, clamp(accel * dt, 0, 1));

  if (flight || smoke) {
    const manualClimb=me.frozenT>0?0:(keys.has(" ") || st.touchBtns.jump)?1:(keys.has("shift") || st.touchBtns.down)?-1:null;
    const climb=manualClimb!==null?manualClimb:(me.inTower?(me.grounded?0:-0.35):Math.sin(me.pitch)*Math.min(1,Math.abs(inF)));
    me.vy=lerp(me.vy,climb*(smoke?12:Math.min(8,rideCap)),Math.min(1,dt*7));
    const maxY=me.inTower?(LY_INTERIOR_Y+LY_LIFT_HEIGHT+6):
      st.terrain ? Math.max(190,st.terrain.meta.top+38) : Math.min(190,(st.towerY||0)+75);
    if (me.y>maxY && me.vy>0) me.vy=0;
  } else me.vy-=22*dt;
  const previousY=me.y;
  const limit=st.terrain ? LY_SURFACE_MOVE_LIMIT : 320;
  me.x = clamp(me.x + me.vx*dt,-limit,limit);
  me.y += me.vy * dt;
  me.z = clamp(me.z + me.vz*dt,-limit,limit);

  let gY = me.inTower ? LY_INTERIOR_Y+(previousY>=LY_INTERIOR_Y+LY_LIFT_HEIGHT-.5?LY_LIFT_HEIGHT:0) : groundHeightAt(st, me.x, Math.max(previousY,me.y), me.z, 0.42);
  if(st.mode===1 && !me.inTower && me.vy<=.5) {
    for(const m of st.monsters) {
      if(!m.alive || (m.type!==1 && m.type!==4) || m.staggerT>0) continue;
      const def=LY_MON_DEFS[m.type],top=monsterFeetY(m)+def.h;
      if(previousY>=top-.12 && Math.hypot(me.x-m.x,me.z-m.z)<def.r*.78) {
        gY=Math.max(gY??-Infinity,top);
      }
    }
  }
  // A full-speed frame on the steepest Carthage stairs can rise by over 35 cm.
  const stride=st.carthage && me.grounded && !me.inTower ? Math.min(.94,.1+Math.hypot(me.x-start.x,me.z-start.z)) : 0;
  if (gY !== null && previousY>=gY-Math.max(me.grounded?.35:.08,stride) &&
      me.y <= gY + Math.max(.08,stride) && me.vy <= .5) {
    me.y = gY;
    me.vy = 0;
    me.grounded = true;
  } else {
    me.grounded = false;
  }

  turnWarrior(me,dt);
  resolveActorMotion(st,me,start);
  for (const [axis,v] of [["x","vx"],["z","vz"]]) {
    const actual=(me[axis]-start[axis])/dt;
    if (Math.abs(actual)<Math.abs(me[v])) me[v]=actual;
  }

  // Jump pads (Mountain & ramps)
  for (const jp of st.jumpPads) {
    if (Math.hypot(me.x - jp.x, me.z - jp.z) < jp.r && Math.abs(me.y - jp.y) < 1.2) {
      me.vy = 14.5;
      me.grounded = false;
      lyPlaySfx("ability");
    }
  }

  // Vehicle & Life Recharge Pickups
  for (const pk of st.pickups) {
    if (pk.cd>0) continue;
    if (pk.kind!==3 && (OWN_VEHICLE[me.charId]!==pk.kind || vehicleIsMounted(st,pk.kind) ||
        (pk.ownerSeat!=null && pk.ownerSeat!==me.seat))) continue;
    const near=vehiclePickupNear(pk,me);
    if(pk.waitForOwnerExit) {
      if(!near) pk.waitForOwnerExit=false;
      continue;
    }
    if (near) {
      if (pk.kind === 3) {
        pk.cd = 14;
        me.hp = Math.min(100, me.hp + 40);
      } else {
        me.vehicleHp = pk.hp || VEHICLE_MAX_HP;
        me.vehicleT = 1;
        me.vehicleKind = pk.kind;
        pk.parked=false;
        pk.hp=0;
        storeLocalVehicleParking(st);
        resolveActorMotion(st,me,actorPosition(me));
      }
      lyPlaySfx("pickup");
      queueEv(st, { k: "pickup", a: pk.x, b: pk.y, c: pk.z, by: me.seat, tgt: 255, v1: pk.id, v2: pk.kind });
    }
  }

  // Digital Sea instant devirtualization below y_kill
  if (!me.inTower && me.y <= (st.killY ?? Y_KILL)) {
    devirtualizeWarrior(st, me, 254);
  }

  me.flags = (me.alive ? FLAG_ALIVE : 0)
    | (me.grounded ? FLAG_GROUNDED : 0)
    | (me.vehicleT > 0 ? FLAG_VEHICLE : 0)
    | (me.shieldT > 0 ? FLAG_SHIELD : 0)
    | (me.abilityT > 0 ? FLAG_ABILITY : 0)
    | (me.attackT > 0 ? FLAG_ATTACK : 0)
    | (me.inTower ? FLAG_INTERIOR : 0)
    | (me.inTower && me.towerIndex===1 ? FLAG_CLEAN_TOWER : 0);
}

function devirtualizeWarrior(st, victim, killerSeat) {
  if (!victim.alive) return;
  // The deletion effect starts from the warrior's current appearance and pose.
  startDevirtualization(st, victim, {});
  if (victim.vehicleT) { victim.vehicleHp=0; resetVehiclePickup(st,victim); }
  victim.carthageTrip=null;
  victim.inTower=false; victim.liftTo=null; victim.levitation=null;
  victim.vehicleT=victim.abilityT=victim.shieldT=0;
  victim.frozenT=victim.venomT=0;
  victim.virtT=victim.protectT=0;
  victim.flags=0;
  victim.hp = 0;
  victim.alive = false;
  victim.deaths = (victim.deaths || 0) + 1;
  victim.respawnT = (st.mode === 1 ? LY_COOP.respawnDelay : 3.0);
  if (victim.seat === st.meSeat) {
    queueEv(st, { k: "devirt", a: victim.x, b: victim.y, c: victim.z, by: killerSeat, tgt: victim.seat, v1: 0, v2: 0 });
    // The host's roster decides whether this was the last life; the final-life warning is shown earlier.
    if (st.isHost && st.mode === 1 && !st.freeRoam) rosterHostStep(st);
  }
}

function hurtLocalWarrior(st, dmg, attackerSeat, projectile) {
  const me = st.warriors[st.meSeat];
  if (!me || !me.alive || missionControlsWarrior(st,me) || st.matchOver) return;
  if (me.virtT > 0 || me.protectT > 0) return;   // spawn protection
  if ((me.inTower && !(projectile?.possessed && projectile.space===combatSpace(me))) || (me.charId===4 && me.shieldT>0)) return;
  if (me.charId===0 && me.shieldT>0 && projectile && ![LY_CAST.vertical,LY_CAST.horizontal].includes(projectile.attack)) {
    const incoming=Math.hypot(projectile.vx,projectile.vz);
    if (incoming>0 && (Math.sin(me.yaw)*projectile.vx+Math.cos(me.yaw)*projectile.vz)/incoming>.3) {
      if(projectile.attack===LY_CAST.cannons) {
        me.shieldT=Math.max(0,me.shieldT-.65);me.abilityT=me.shieldT;
      }
      return;
    }
  }
  if (me.vehicleT) {
    me.vehicleHp=Math.max(0,(me.vehicleHp ?? VEHICLE_MAX_HP)-dmg);
    if (me.vehicleHp===0) {
      dismountWarrior(st,true);
    }
    lyPlaySfx("hit");
    return false;
  }
  me.hp = Math.max(0, me.hp - dmg);
  st.dom.cross?.classList.add("hit");
  setTimeout(() => st.dom.cross?.classList.remove("hit"), 120);
  lyPlaySfx("hit");
  if (me.hp === 0) {
    devirtualizeWarrior(st, me, attackerSeat);
  } else if (attackerSeat === 254) {
    queueEv(st, { k: "player_hurt", a: me.x, b: me.y, c: me.z, by: 254, tgt: me.seat, v1: dmg, v2: projectile?.attack===LY_CAST.freeze?1:0 });
  } else {
    queueEv(st, { k: "hit", a: me.x, b: me.y, c: me.z, by: attackerSeat, tgt: me.seat, v1: dmg, v2: 0 });
  }
  return true;
}

function interpolateRemotes(st, dt) {
  for (const w of st.warriors) {
    if (!w || (!st.spec && w.seat === st.meSeat) || missionControlsWarrior(st,w) || w.gone) continue;
    const r = w.remote;
    if (!r) continue;
    // A seat that switched warriors posts its new character; the roster swaps entities.
    if (r.char_id != null && r.char_id !== w.charId) continue;
    const wasAlive = !!w.alive, nowAlive = !!(r.flags & FLAG_ALIVE);
    if (wasAlive && !nowAlive && !avatarTransitionActive(w)) startDevirtualization(st, w, {});
    if (!wasAlive && nowAlive && !(w.virtT > 0) && !avatarTransitionActive(w)) {
      Object.assign(w, {x: r.x, y: r.y, z: r.z});
      startVirtualization(st, w, 1);
    }
    const inside=st.mode===1 && !!(r.flags & FLAG_INTERIOR);
    w.towerIndex=inside && (r.flags & FLAG_CLEAN_TOWER) ? 1 : 0;
    const start=actorPosition(w);
    const transfer=inside!==!!w.inTower || Math.hypot(r.x-w.x,r.y-w.y,r.z-w.z)>12 || !w.alive;
    const t=transfer ? 1 : clamp(dt*12,0,1);
    w.inTower=inside;
    const onLift=inside && Math.hypot(r.x,r.z)<1.9 && (Math.abs(r.vy)>8 ||
      (w.liftTo!=null && Math.abs(w.y-r.y)>.06));
    w.liftTo=onLift ? r.y : null;
    w.x = lerp(w.x, r.x, t);
    w.y = lerp(w.y, r.y, t);
    w.z = lerp(w.z, r.z, t);
    w.vx = r.vx; w.vy = r.vy; w.vz = r.vz;
    w.yaw = lerpAngle(w.yaw, r.yaw, t);
    w.pitch = lerp(w.pitch, r.pitch, t);
    w.hp = r.hp;
    w.flags = r.flags;
    w.grounded = !!(r.flags & FLAG_GROUNDED);
    w.attackT = r.flags & FLAG_ATTACK ? 1 : 0;
    w.alive = !!(r.flags & FLAG_ALIVE);
    w.vehicleKind=OWN_VEHICLE[w.charId];
    const wasMounted=w.vehicleT;
    w.vehicleT = (r.flags & FLAG_VEHICLE) && w.vehicleKind != null ? 1 : 0;
    w.vehicleHp = r.vehicle_hp ?? (w.vehicleT ? VEHICLE_MAX_HP : 0);
    if (wasMounted && !w.vehicleT && !w.vehicleHp && !isTravelLocked(st)) resetVehiclePickup(st,w);
    w.shieldT = (r.flags & FLAG_SHIELD) ? 1 : 0;
    w.abilityT = (r.flags & FLAG_ABILITY) ? 1 : 0;
    w.score = r.score;
    w.kills = r.kills;
    w.deaths = r.deaths;
    turnWarrior(w,dt);
    const riding=st.carthage && carthageReplica(st,w,start);
    resolveActorMotion(st,w,(transfer || riding) ? actorPosition(w) : start);
  }
}

function stepProjectiles(st, dt) {
  const me = !st.spec ? st.warriors[st.meSeat] : null;
  for (let i = st.projectiles.length - 1; i >= 0; i--) {
    const p = st.projectiles[i];
    const start={x:p.x,y:p.y,z:p.z};
    p.life -= dt;
    if (!p.isMon && p.kind===2 && p.life<.79) {
      const owner=st.warriors[p.ownerSeat];
      if (owner) {
        const dx=owner.x-p.x,dy=owner.y+1.2-p.y,dz=owner.z-p.z,d=Math.hypot(dx,dy,dz);
        if (d<1) p.life=0;
        else { p.vx=dx/d*30; p.vy=dy/d*30; p.vz=dz/d*30; }
      }
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    if (p.mesh) {
      p.mesh.visible=(p.space||0)===combatSpace(cameraWarrior(st));
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.spinY) p.mesh.rotation.y += p.spinY * dt;
    }

    let hit = p.life <= 0;
    let impacted = false;
    if (!hit && p.isMon && p.attack>=0) hit=stepMonsterShot(st,p,start,dt);
    if (!hit && !p.space && !p.isMon && monsterLineBlocked(st,start,p,true)) hit=true;
    if(!hit && !p.isMon && st.mode===1) hit=missionShotContact(st,p,start);
    // Check monster hits (when projectile belongs to a Warrior)
    if (!hit && !p.space && !p.isMon && !p.possessed && st.mode === 1) {
      let victim=null,contact=null;
      for(const m of st.monsters) {
        if(!m.alive || p.struck?.has(m.id)) continue;
        const impact=monsterImpact(m,p,start);
        if(impact && (!contact || impact.t<contact.t)) {victim=m;contact=impact;}
      }
      if(victim) {
        if(p.kind===2) {p.struck.add(victim.id);p.life=Math.min(p.life,.79);}
        else hit=true;
        impacted=true;
        if(p.ownerSeat===st.meSeat || (p.aiAlly && st.isHost)) {
          const damage=monsterWeakHit(victim,contact);
          const legHit=victim.type===4 && contact.y<monsterFeetY(victim)+LY_MON_DEFS[4].h*.38;
          const critical=damage===victim.hp && damage>p.dmg;
          if(damage>0) damageMonster(st,victim,critical?damage/2:damage,critical,p.ownerSeat,legHit);
        }
      }
    }

    // Victim-decided PvP or Monster hit against local player
    if (!hit && (!p.isMon || p.attack<0) && me && me.alive && (p.space||0)===combatSpace(me) && p.ownerSeat !== st.meSeat) {
      if (p.isMon || p.possessed || st.mode === 0) {
        const d = Math.hypot(p.x - me.x, p.y - (me.y + 0.9), p.z - me.z);
        if ((d <= p.rad + 0.55 || mountedShotContact(me,p,start)) && !p.struck?.has("player"+me.seat)) {
          if (!p.isMon && p.kind===2) {p.struck.add("player"+me.seat);p.life=Math.min(p.life,.79);}
          else hit=true;
          impacted = true;
          hurtLocalWarrior(st, p.dmg, p.isMon ? 254 : p.ownerSeat,p);
        }
      }
    }

    if (hit) {
      if (impacted) {
        const ic = p.isMon ? 0xff1e42 : (LY_CHARS[p.kind]?.color || 0x00e5ff);
        spawnFxPulse(st, "impact", p.x, p.y, p.z, ic, 0.28, 0);
      }
      if (p.mesh && st.scene) st.scene.remove(p.mesh);
      st.projectiles.splice(i, 1);
    }
  }
}

function stepCoopMonsters(st, dt) {
  if (st.mode !== 1 || st.matchOver || st.deactivated || st.freeRoam) return;
  for (const m of st.monsters) {
    if (!m.alive) continue;
    const start=actorPosition(m);
    if(st.sector5) st.sector5.stepMonster(m,dt);
    else stepMonsterEncounter(st,m,dt);
    const transferred=Math.hypot(m.x-start.x,m.z-start.z)>8;
    resolveActorMotion(st,m,transferred ? actorPosition(m) : start);
  }
  // Tower missions use continuous pressure. Carthage owns its waves and ambushes.
  if(!st.sector5) stepDirector(st, dt);
}

function stepModeRules(st, dt) {
  if (st.matchOver) return;
  const me = !st.spec ? st.warriors[st.meSeat] : null;
  st.actionHint=handleTowerInteraction(st,me);
  if(st.freeRoam) return;
  if(st.mode===0) {
    if(!st.isHost || st.warriors.length<2) return;
    const survivors=pvpSurvivors(st);
    st.endDelay=survivors.length<=1?(st.endDelay||0)+dt:0;
    if(st.endDelay>=.65) finishMatch(st,survivors[0]?.name || "Draw",survivors.length?"Last remaining warrior":"Simultaneous devirtualization");
    return;
  }
  if(st.sector5) {st.sector5.step(dt);return;}
  stepMission(st,dt);
  if(st.matchOver) return;
  if(st.interaction==="terminal" && st.interactionHeld && canUseTowerTerminal(st,me)) {
    st.towerHold=Math.min(LY_CODE_TIME,(st.towerHold||0)+dt);
    if(st.towerHold>=LY_CODE_TIME && (st.elapsed>=(st.nextCodeRequest||0))) {
      if(st.isHost) triggerCodeLyoko(st,me);
      else queueEv(st,{k:"tower_deact",by:me.seat,tgt:255,a:me.x,b:me.y,c:me.z,v1:0,v2:0});
      st.nextCodeRequest=st.elapsed+.8;
    }
  } else st.towerHold=0;
}

function pvpSurvivors(st) {
  return st.warriors.filter(w=>w.alive && !["gone","left"].includes(st.room?.st?.[w.addr]));
}

function triggerCodeLyoko(st,who) {
  const w=typeof who==="object" ? who : who===4?st.allyAelita:st.warriors[who];
  if(st.sector5 || !st.isHost || st.matchOver || !canUseTowerTerminal(st,w) || towerInteraction(st,w)!=="terminal") return;
  st.deactivated=true;
  if(typeof syncTowerSmokeColors==="function") syncTowerSmokeColors(st);
  finishMatch(st,"Lyoko Warriors","Code Lyoko accepted. Tower deactivated.","ENDING_CODE_LYOKO");
}

function finishMatch(st, winner, reason, ending) {
  if (st.matchOver || st.freeRoam) return;
  st.matchOver = true;
  const res = {
    winner,
    reason,
    wave: st.wave,
    ...(ending?{ending}:{}),
    ...(st.sector5?{sector5:st.sector5.snapshot()}:{}),
    res: [...st.warriors]
      .sort((a, b) => b.score - a.score)
      .map((w) => ({
        s: w.seat, a: w.addr, name: w.name, char_id: w.charId,
        score: Math.round(w.score), kills: w.kills, deaths: w.deaths,
      })),
  };
  if (ending && st.isHost && (st.terrain || st.carthage) && st.ending) {
    // The hub stamps the reliable finish. Even the host waits for that same timestamp.
    st.ending.request(ending,res);
    return;
  }
  LYOKO.showResults(res);
  if (st.isHost) {
    postLocalState(st, res);
  }
}

// Expand short, wire-safe result reasons here, including results from older hosts.
// A co-op loss can occur without a code being entered.
function lyResultCopy(st,res) {
  const {winner,reason=""}=res;
  if(st.mode===0) {
    if(/simultaneous/i.test(reason) || !winner || (winner==="Draw" && !reason))
      return {title:"Draw",detail:"The last warriors were devirtualized together."};
    const row=res.res?.find(r=>r.name===winner);
    const character=LY_CHARS[row?.char_id]?.name || winner;
    return {title:character+" wins!",detail:(row && winner!==character ? winner+" · " : "")+character+" is the last remaining warrior."};
  }
  const won=winner==="Lyoko Warriors";
  if(st.sector5 || res.sector5) return {title:won?"VICTORY":"DEFEAT",verdict:(res.sector5??st.sector5).scenario==="CORE_DEFENSE"?"Final Round":"The Key",detail:reason};
  const title=won?"MISSION COMPLETE":"MISSION FAILED";
  const verdict=won?"Lyoko Warriors win!":"X.A.N.A. wins!";
  let detail=reason;
  if(won && /Aelita.*defeated/i.test(reason))
    detail="Possessed Aelita has been defeated. X.A.N.A.'s objective has been prevented.";
  else if(won && /Code Lyoko/i.test(reason))
    detail="CODE LYOKO ACCEPTED · Tower deactivated.";
  else if(!won && /Code XANA/i.test(reason))
    detail="CODE XANA ACCEPTED · X.A.N.A. has activated the tower.";
  else if(/^No loyal warriors/.test(reason))
    detail="No loyal warriors remain to stop Possessed Aelita.";
  return {title,verdict,detail};
}

LYOKO.showResults = function (res) {
  const st = LYOKO.state;
  if(st?.sector5 && res?.sector5) st.sector5.restore(res.sector5);
  if (!st || !st.dom.modal || st.freeRoam) return;
  if (res.ending && st.ending) return st.ending.receive(res);
  st.matchOver = true;
  closeChoicePanel(st);
  if (st.dom.specCtl) st.dom.specCtl.hidden = true;
  LYOKO.syncTouchOverlay();
  if (document.pointerLockElement === st.cv && document.exitPointerLock) {
    try { document.exitPointerLock(); } catch (e) {}
  }
  const {title,verdict,detail}=lyResultCopy(st,res);
  const rows = (res.res || []).map((r) => `<tr>
    <td>${esc(r.name)} <small>(${esc(LY_CHARS[r.char_id]?.name || "Warrior")})</small></td>
    <td>${r.kills} / ${r.deaths}</td>
    <td>${r.score}</td>
  </tr>`).join("");
  const acts = st.spec
    ? `<button type="button" class="primary" data-act="unwatch" data-r="${esc(st.rid)}">Back to Game Center</button>`
    : st.isHost
      ? `<button type="button" class="primary" data-act="start" data-r="${esc(st.rid)}">Play Again</button>
         <button type="button" class="gc-ghost" data-act="home">Game Center</button>`
      : `<button type="button" class="gc-ghost" data-act="home">Game Center</button>`;
  st.dom.modal.innerHTML = `<div class="box">
    <h3 id="lyResultTitle">${esc(title)}</h3>
    ${verdict ? `<strong>${esc(verdict)}</strong>` : ""}
    <p class="sub">${esc(detail)}</p>
    <table><thead><tr><th>Warrior</th><th>Defeats / Times devirtualized</th><th>Score</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="acts">${acts}</div>
  </div>`;
  st.dom.modal.hidden = false;
  GC.wire(st.dom.modal);
};

// ------------------------------------------------------------------ Visual Animation & Camera
// The mixer skips unchanged tracks. Restore the sampled rotations before
// the next frame so a held grip or interrupted terminal pose cannot persist.
function savePoseBone(model,bone) {
  const saved=model.poseSamples??=[];
  const index=model.poseCount||0;
  const slot=saved[index]??={rotation:new THREE.Quaternion()};
  slot.bone=bone;
  slot.rotation.copy(bone.quaternion);
  model.poseCount=index+1;
}

function stepVisuals(st, dt) {
  const focus=cameraWarrior(st);
  const inStream=!!st.wayTravel?.inStream;
  const interior=!inStream && !!focus?.inTower;
  if (st.exterior) st.exterior.visible=!inStream && !interior;
  if (st.interior) st.interior.visible=!inStream && interior;
  if (st.skyMesh) st.skyMesh.visible=!inStream;
  if (st.forestCanopy) st.forestCanopy.visible=!inStream;
  if (st.scene?.fog && st.exterior) st.scene.fog.density=inStream?.002:interior?.008:st.sectorInfo.fogDensity*.4*(st.terrain?1.25/LY_SURFACE_SCALE:1);
  if (st.carthageCore) st.carthageCore.rotation.y+=dt*.32;
  animateScyphozoa(st,dt);
  for (const tower of st.towerArt||[]) tower.auraMat.uniforms.uTime.value=st.elapsed;
  if (typeof syncTowerSmokeColors==="function") syncTowerSmokeColors(st);
  // Update pickup spinners
  for (const pk of st.pickups) {
    if (!pk.mesh) continue;
    const parent=pk.space?st.interior:st.exterior;
    if(parent && pk.mesh.parent!==parent) parent.add(pk.mesh);
    pk.mesh.visible = (pk.kind===3 ? pk.cd<=0 : parkedVehicleVisible(st,pk)) &&
      (!pk.space || vehiclePickupSpace(focus)===pk.space);
    if(pk.kind===3) pk.mesh.rotation.y+=dt*1.8;
    else pk.mesh.rotation.y=pk.yaw;
    pk.mesh.position.set(pk.x, pk.y+(pk.parked?0:(pk.kind===3?.9:.18)+Math.sin(st.elapsed*2+pk.id)*.055), pk.z);
  }

  // Every warrior entity (players, replacements, the AI ally and XANA-held warriors)
  // shares one animation path. A unified render-state selector orders the layers:
  // lifecycle transition > capture restraint > corruption status > ordinary animation.
  updateAvatarTransitions(st, dt);
  for (const w of missionEntities(st)) {
    const mod = w.model;
    if (!mod || !mod.root) continue;
    if((st.spec || w.seat!==st.meSeat) && w.frozenT>0) w.frozenT=Math.max(0,w.frozenT-dt);
    if(w.frozenT>0 && !mod.ice) {
      mod.ice=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),
        new THREE.MeshStandardMaterial({color:0x94edff,transparent:true,opacity:.38,flatShading:true,depthWrite:false}));
      mod.ice.position.y=.9;mod.ice.scale.set(.57,1.01,.52);mod.root.add(mod.ice);
    }
    if(mod.ice) mod.ice.visible=w.frozenT>0 && w.alive;
    while(mod.poseCount>0) {
      const {bone,rotation}=mod.poseSamples[--mod.poseCount];
      bone.quaternion.copy(rotation);
    }
    const fxLive = avatarTransitionActive(w);
    const tr = w.transition;
    const waiting = tr && !tr.done && tr.kind === "virt" && st.elapsed < tr.start;
    mod.root.visible = (w.alive || fxLive) && !w.disposed && !waiting && (inStream ? !w.corrupt : (!!w.inTower===interior && (!interior || w.towerIndex===focus?.towerIndex)));
    // Optional accessibility marker for XANA-held warriors (the status effect is the main cue).
    if(isPossessed(st,w) && !mod.marker && st.markers !== false) {
      mod.marker=new THREE.Mesh(new THREE.OctahedronGeometry(.13,0),new THREE.MeshBasicMaterial({color:0xd16bff,transparent:true,opacity:.85,depthWrite:false}));
      mod.marker.position.y=2.12;mod.marker.scale.y=1.5;mod.root.add(mod.marker);
    }
    if(mod.marker) {mod.marker.visible=isPossessed(st,w) && w.alive;mod.marker.rotation.y+=dt*1.8;}
    if (!w.alive) {
      // A defeated warrior's model is a render-only proxy while its deletion plays.
      if (fxLive && tr.kind === "devirt") {
        mod.root.position.set(tr.at.x, tr.at.y, tr.at.z);
        if (mod.mixer) mod.mixer.update(0);
        updateAvatarPose(st, w);
      }
      continue;
    }
    mod.root.position.set(w.x, w.y + avatarRenderOffset(st, w) + (w.carthageTrip?.hover||0), w.z);
    const spd=Math.hypot(w.vx,w.vz);
    mod.root.rotation.y=bodyHeading(w);
    mod.root.rotation.x=w.wayDivePitch||0;
    const vk=OWN_VEHICLE[w.charId], mounted=vk!=null && w.vehicleT>0;
    const escape=st.travel?.locked?w.escapePassenger:null;
    const passenger=!!escape || (w.passengerOf!=null && st.ride?.stage==="mounted");
    const driver=escape?.driver || (passenger?entityByChar(st,w.passengerOf):null);
    const passengerKind=driver?OWN_VEHICLE[driver.charId]:null;
    const socket=driver?LY_PASSENGER_SOCKETS[passengerKind]:null;
    const leanSource=driver||w;
    const bank=(mounted||driver) && !leanSource.grounded && Math.hypot(leanSource.vx||0,leanSource.vz||0)>1
      ? clamp(-(leanSource.turnRate||0)*.095,-.23,.23) : 0;
    mod.root.rotation.z=lerp(mod.root.rotation.z,(st.travel?.locked && w.escapeBank) || bank,1-Math.exp(-7*dt));
    if(socket) {
      // Bank around the driver's vehicle origin, not around Aelita's feet;
      // this keeps the boots on the platform as it banks in a turn.
      const theta=mod.root.rotation.z, h=bodyHeading(driver);
      const right=socket.x*(Math.cos(theta)-1)-socket.y*Math.sin(theta);
      mod.root.position.x+=right*Math.cos(h);
      mod.root.position.z-=right*Math.sin(h);
      mod.root.position.y+=socket.x*Math.sin(theta)+socket.y*(Math.cos(theta)-1);
    }
    const smoke=w.charId===4 && w.abilityT>0;
    if (mod.rider) mod.rider.children[0].visible=!smoke;
    if (mod.rig?.body) mod.rig.body.visible=!smoke;
    if (mod.mixer && mod.actions) {
      const held = captureWeight(st, w) > 0 || (w.virtT > 0) || avatarTransitionActive(w);
      const want = held ? "idle" : passenger ? "passenger"+passengerKind : mounted ? "ride" : w.attackT > 0 ? "attack" : (!w.grounded ? "jump" : (spd > 0.6 ? "run" : "idle"));
      const nxt = mod.actions[want] || mod.actions.idle || null;
      if (nxt && nxt !== mod.activeAction) {
        if (mod.activeAction) mod.activeAction.fadeOut(0.15);
        nxt.reset().fadeIn(0.15).play();
        mod.activeAction = nxt;
      }
      if (want==="run" && nxt) nxt.timeScale=clamp(spd/LY_CHARS[w.charId].speed,.4,1.75);
      mod.mixer.update(dt);
    } else if (mod.rig) {
      const r = mod.rig;
      const swing = !mounted && !passenger && spd > 0.6 && w.grounded ? Math.sin(st.elapsed * 12) * 0.55 : 0;
      r.legL.rotation.x = mounted || passenger ? ((passengerKind??vk) === 1 ? -0.45 : -0.22) : swing;
      r.legR.rotation.x = mounted || passenger ? ((passengerKind??vk) === 1 ? -0.45 : 0.16) : -swing;
      r.armL.rotation.x = mounted ? (vk === 1 ? -0.75 : -0.25) : -swing * 0.7;
      r.armR.rotation.x = w.attackT > 0 ? -1.4 : (mounted ? (vk === 1 ? -0.75 : 0.15) : swing * 0.7);
      r.shield.visible = w.shieldT > 0;
      if (r.shield.visible && w.charId === 4) r.shield.rotation.y += dt * 4.2;
      r.hover.visible = mounted;
      if (r.hover.userData?.vehicles) {
        r.hover.userData.vehicles.forEach((vm, idx) => { vm.visible = idx === vk; });
      }
      r.body.position.y = mounted ? (vk===4?.626:vk===1?.23:vk===2?.26:.18) : 0;
      r.body.position.z=mounted ? (vk===1?-.42:vk===4?1.0:0) : 0;
      r.body.rotation.y = mounted && vk === 0 ? .97 : 0;
      r.body.rotation.x = mounted ? (vk === 2 ? 0.07 : vk === 1 ? 0.18 : 0) : 0;
    }
    // Pose layers over the locomotion clip: the restrained hold, then lifecycle poses.
    if(st.wayTravel?.locked) applyWayTowerBalance(st, w);
    applyCapturePose(st, w, dt);
    updateAvatarPose(st, w);
    for (const eq of mod.equipment || []) {
      eq.visible=!mounted && !st.projectiles.some(p=>p.ownerSeat===w.seat && p.hand===eq.name);
    }
    if (mounted && vk===4) {
      const manta=mod.hover?.userData.vehicles[4]?.userData.manta;
      for(const wing of manta?.children || []) wing.morphTargetInfluences[0]=.5+.45*Math.sin(st.elapsed*3.6);
    }
    if (mod.shield) {
      mod.shield.visible = w.shieldT > 0;
      if (mod.shield.visible && w.charId === 4) mod.shield.rotation.y += dt * 4.2;
    }
    const wheel=(mod.hover||mod.rig?.hover)?.userData.vehicles[vk]?.userData.wheel;
    if(mounted && wheel) wheel.rotation.z+=spd*dt/.51;
    if (mod.hover) {
      mod.hover.visible = mounted;
      if (mod.hover.userData?.vehicles) {
        mod.hover.userData.vehicles.forEach((vm, idx) => { vm.visible = idx === vk; });
      }
      if (mod.rider) {
        mod.rider.position.y = mounted ? (vk===4?.626:vk===1?.23:vk===2?.26:.18) : 0;
        mod.rider.position.z=mounted ? (vk===1?-.42:vk===4?1.0:0) : 0;
        mod.rider.rotation.y = mounted && vk === 0 ? .97 : passenger ? socket?.stanceYaw||0 : 0;
        mod.rider.rotation.x = mounted ? (vk === 2 ? 0.07 : vk === 1 ? 0.18 : 0) : 0;
      }
    }
    // Before the rider mounts, show their normal vehicle parked beside
    // them. The offset is visual-only and reset on every subsequent frame.
    const displayMount=mod.hover || mod.rig?.hover;
    if(displayMount) {
      const wait=st.travel?.locked?w.escapeMountOffset:null;
      if(displayMount.userData.escapePreview) {
        displayMount.position.set(0,0,0);
        displayMount.scale.setScalar(1);
        displayMount.userData.escapePreview=false;
      }
      if(wait && vk!=null) {
        displayMount.userData.escapePreview=true;
        const h=mod.root.rotation.y,cs=Math.cos(h),sn=Math.sin(h);
        displayMount.position.set(wait.x*cs-wait.z*sn,wait.y,wait.x*sn+wait.z*cs);
        displayMount.scale.setScalar(wait.scale);
        displayMount.visible=true;
        displayMount.userData.vehicles?.forEach((v,i)=>{if(v) v.visible=i===vk;});
      }
    }
    if (w.abilityT > 0) {
      w._trailCd = (w._trailCd || 0) - dt;
      if (w._trailCd <= 0) {
        if (w.charId === 3 && spd > 1.2) {
          spawnFxPulse(st, "echo", w.x, w.y + 0.95, w.z, 0x06b6d4, 0.34, w.yaw);
          w._trailCd = 0.085;
        } else if (w.charId === 4) {
          spawnFxPulse(st, "smoke", w.x + (Math.random() - 0.5) * 0.45, w.y + 0.85, w.z + (Math.random() - 0.5) * 0.45, 0x2a183b, 0.42, w.yaw);
          w._trailCd = 0.095;
        }
      }
    }
    const wings = mod.wings || mod.rig?.wings;
    if (w.charId === 1 && wings) {
      const deployed = w.abilityT > 0;
      const amount = clamp((wings.userData.open || 0) + dt * (deployed ? 4.5 : -5.5), 0, 1);
      wings.userData.open = amount;
      wings.visible = amount > 0;
      if (wings.visible) {
        const sweep = (1 - amount) * 1.30 + Math.sin(st.elapsed * 8) * 0.19;
        wings.scale.setScalar(0.25 + 0.75 * amount);
        wings.children[0].rotation.y = -sweep;
        wings.children[1].rotation.y = sweep;
      }
    }
  }

  if (interior && st.terminalDisplay) updateTowerInterior(st,focus);
  if(st.ride?.stage==="mounted") braceRidePassenger(st,dt);
  if(st.travel?.locked) {
    for(const a of missionEntities(st)) {
      const ride=a.escapePassenger,d=ride?.driver;
      const root=a.model?.root, base=d?.model?.root;
      const seat=d && LY_PASSENGER_SOCKETS[OWN_VEHICLE[d.charId]];
      if(!root || !base || !seat) continue;
      const attached=new THREE.Vector3(seat.x,seat.y,seat.z).applyQuaternion(base.quaternion).add(base.position);
      root.position.set(ride.from.x,ride.from.y,ride.from.z).lerp(attached,1-ride.blend);
      root.quaternion.slerp(base.quaternion,1-ride.blend);
    }
  }
  // Monsters (including GLB animations & spinning Blok)
  for (const m of st.monsters) {
    if (!m.mesh) continue;
    m.mesh.visible = m.alive && !interior;
    if (!m.alive) continue;
    const distance = Math.hypot(m.x - m.mesh.position.x, m.z - m.mesh.position.z);
    const imported = m.model?.source === "glb";
    m.mesh.position.set(m.x, imported ? monsterFeetY(m) : m.y, m.z);
    m.mesh.rotation.y = m.yaw;
    if (m.model?.mixer) m.model.mixer.update(m.type === 0 ? distance / LY_MON_DEFS[0].spd : dt);
    poseMonster(st,m,dt,distance);
    if (!imported && m.type === 1 && m.mesh.children[0]) m.mesh.children[0].rotation.y += dt * 0.6;
  }

  // Voxel devirtualization particles
  for (let i = st.voxels.length - 1; i >= 0; i--) {
    const v = st.voxels[i];
    v.life -= dt;
    v.vy -= 18 * dt;
    v.mesh.position.x += v.vx * dt;
    v.mesh.position.y += v.vy * dt;
    v.mesh.position.z += v.vz * dt;
    v.mesh.rotation.x += dt * 6;
    if (v.life <= 0) {
      st.scene?.remove(v.mesh);
      st.voxels.splice(i, 1);
    }
  }

  // Expanding FX pulses (impacts, Telekinesis rings, Super Sprint echoes, Super Smoke, Devirt scan column)
  for (let i = st.fxPulses.length - 1; i >= 0; i--) {
    const fx = st.fxPulses[i];
    fx.life -= dt;
    const p = 1 - clamp(fx.life / fx.maxLife, 0, 1);
    if (fx.kind === "tele") {
      const sc = fx.baseScale + p * 8.8;
      fx.mesh.scale.set(sc, 1, sc);
      fx.mat.opacity = 0.64 * (1 - p);
    } else if (fx.kind === "scan") {
      const rxz = 1.0 - p * 0.42;
      fx.mesh.scale.set(rxz, 1.0 + p * 0.48, rxz);
      if (fx.mat.uniforms?.uProg) fx.mat.uniforms.uProg.value = p;
      else fx.mat.opacity = 0.82 * (1 - p * p);
    } else if (fx.kind === "echo") {
      fx.mesh.scale.setScalar(1.0 + p * 0.14);
      fx.mat.opacity = 0.36 * (1 - p);
    } else if (fx.kind === "smoke") {
      fx.mesh.scale.setScalar(1.0 + p * 0.95);
      fx.mesh.position.y += dt * 0.6;
      fx.mat.opacity = 0.65 * (1 - p);
    } else {
      fx.mesh.scale.setScalar(1.0 + p * 2.2);
      fx.mat.opacity = 0.85 * (1 - p);
    }
    if (fx.life <= 0) {
      fx.mesh.removeFromParent();
      fx.mat.dispose();
      st.fxPulses.splice(i, 1);
    }
  }
}

function cameraWarrior(st) {
  if(st.spec) return st.warriors[st.specFollow];
  if(!st.viewSpectate) return st.warriors[st.meSeat];
  const target=st.specFollowEntity;
  return target?.alive && !target.gone ? target : null;
}

function updateCamera(st,dt,gameplayOnly=false) {
  if (!st.cam) return;
  if(!gameplayOnly && (st.wayTravel?.camera() || st.travel?.art?.camera())) return;
  const finishSky = () => {
    if (st.skyMesh) st.skyMesh.position.set(st.cam.position.x, 0, st.cam.position.z);
    if (st.forestCanopy) st.forestCanopy.position.set(st.cam.position.x, 0, st.cam.position.z);
  };
  if (st.spec) {
    if (st.specFollow >= 0 && st.warriors[st.specFollow]) {
      const tgt = st.warriors[st.specFollow];
      const backX = Math.sin(st.specYaw) * Math.cos(st.specPitch) * Math.min(12, st.specDist * 0.45);
      const backY = Math.sin(st.specPitch) * Math.min(10, st.specDist * 0.4) + 2.2;
      const backZ = Math.cos(st.specYaw) * Math.cos(st.specPitch) * Math.min(12, st.specDist * 0.45);
      st.cam.position.set(tgt.x + backX, tgt.y + backY, tgt.z + backZ);
      st.cam.lookAt(tgt.x, tgt.y + 1.2, tgt.z);
    } else {
      const cx = Math.sin(st.specYaw) * Math.cos(st.specPitch) * st.specDist;
      const cy = Math.sin(st.specPitch) * st.specDist + st.specTarget.y;
      const cz = Math.cos(st.specYaw) * Math.cos(st.specPitch) * st.specDist;
      st.cam.position.set(st.specTarget.x + cx, cy, st.specTarget.z + cz);
      st.cam.lookAt(st.specTarget.x, st.specTarget.y, st.specTarget.z);
    }
    finishSky();
    return;
  }
  if (st.viewSpectate) {
    // Player spectator view: follow a chosen warrior (or the Scyphozoa), or orbit the sector.
    const tgt=cameraWarrior(st);
    if (tgt) {
      const reach = Math.min(12, st.specDist * 0.45);
      const want = new THREE.Vector3(
        tgt.x + Math.sin(st.specYaw) * Math.cos(st.specPitch) * reach,
        tgt.y + Math.sin(st.specPitch) * Math.min(10, st.specDist * 0.4) + 2.2,
        tgt.z + Math.cos(st.specYaw) * Math.cos(st.specPitch) * reach);
      st.cam.position.lerp(want, 1 - Math.exp(-(st.lastDt || .016) * 6));
      st.cam.lookAt(tgt.x, tgt.y + 1.2, tgt.z);
    } else {
      const c = st.towers?.[0] || st.specTarget;
      st.cam.position.set(c.x + Math.sin(st.specYaw) * Math.cos(st.specPitch) * st.specDist,
        (c.y || 0) + Math.sin(st.specPitch) * st.specDist + 2, c.z + Math.cos(st.specYaw) * Math.cos(st.specPitch) * st.specDist);
      st.cam.lookAt(c.x, (c.y || 0) + 2, c.z);
    }
    finishSky();
    return;
  }
  const me = st.warriors[st.meSeat];
  if (!me) return;
  const wantFov = (!st.spec && (me.vehicleT > 0 || (me.charId === 3 && me.abilityT > 0))) ? 62 : 56;
  if (Math.abs(st.cam.fov - wantFov) > 0.1) {
    st.cam.fov = lerp(st.cam.fov, wantFov, 0.18);
    st.cam.updateProjectionMatrix();
  }
  const pivot = { x: me.x, y: me.y + 1.46, z: me.z };
  const cosP = Math.cos(me.pitch), sinP = Math.sin(me.pitch);
  const aimX = -Math.sin(me.yaw) * cosP;
  const aimY = sinP;
  const aimZ = -Math.cos(me.yaw) * cosP;
  const rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  // The creature approaches from behind. Once restrained, frame the pair from
  // the side so its body cannot sit between the camera and the captive.
  const held = st.mode === 1 && st.mission && me.charId === st.mission.target &&
    st.mission.phase === LY_PHASE.grabbing;
  if(held && !st.captureView) {
    const back=Math.atan2(st.mission.sx-me.x,st.mission.sz-me.z);
    const sideYaw=back+st.shoulder*Math.PI/2;
    st.captureView={x:Math.sin(sideYaw),z:Math.cos(sideYaw)};
  }
  st.heldCam = lerp(st.heldCam || 0, held ? 1 : 0, 1 - Math.exp(-(st.lastDt || .016) * 5));
  const dist = 5.35;
  const side = 0.72 * st.shoulder;
  const desired = {
    x: pivot.x - aimX * dist + rx * side,
    y: pivot.y - aimY * dist * 0.55 + 0.44,
    z: pivot.z - aimZ * dist + rz * side,
  };
  const look={x:me.x+aimX*26,y:me.y+1.32+aimY*26,z:me.z+aimZ*26};
  if(st.captureView) {
    const k=st.heldCam;
    const middleX=(me.x+st.mission.sx)*.5,middleZ=(me.z+st.mission.sz)*.5;
    desired.x=lerp(desired.x,middleX+st.captureView.x*8,k);
    desired.y=lerp(desired.y,me.y+2.6,k);
    desired.z=lerp(desired.z,middleZ+st.captureView.z*8,k);
    look.x=lerp(look.x,middleX,k);look.z=lerp(look.z,middleZ,k);
    look.y=lerp(look.y,me.y+2.9,k);
    if(!held && k<.001) st.captureView=null;
  }
  // Slide to a three-quarter view while code is being entered. From directly
  // behind the operator her hair otherwise hides the text and progress bar.
  const entering=me.inTower && me.charId===1 && (st.towerHold>0 || me.codeTime>0);
  st.terminalCam=me.inTower?lerp(st.terminalCam||0,entering?1:0,1-Math.exp(-(st.lastDt||.016)*7)):0;
  if(st.terminalCam>.001) {
    const k=st.terminalCam;
    desired.x=lerp(desired.x,me.x+2.15,k);
    desired.z=lerp(desired.z,me.z+2.36,k);
    desired.y=lerp(desired.y,me.y+1.76,k);
    look.x=lerp(look.x,me.x+.28,k);
    look.z=lerp(look.z,me.z-.31,k);
    look.y=lerp(look.y,me.y+1.36,k);
  }
  if(st.carthage) carthageCamera(st,me,desired,look);
  let safe=clampCamRay(st,pivot,desired);
  if ((st.terrain || st.carthage) && !me.inTower) {
    const hit=sectorWallHit(st.terrain || {walls:st.carthageSolid.coords,wallCells:st.carthageSolid.cells},pivot,safe);
    if(hit<1) {
      const f=Math.max(.05,hit-.045);
      safe={x:lerp(pivot.x,safe.x,f),y:lerp(pivot.y,safe.y,f),z:lerp(pivot.z,safe.z,f)};
    }
  }
  if (me.inTower && Math.hypot(safe.x,safe.z)>8.5) {
    const f=8.5/Math.hypot(safe.x,safe.z); safe={x:safe.x*f,y:safe.y,z:safe.z*f};
  }
  // Blend smoothly after control moves to a new warrior (replacement or revirtualization).
  if (st.camFrom !== me) {
    st.camBlend = st.camFrom ? 0 : 1;
    st.camFrom = me;
  }
  if (st.camBlend < 1 && !me.inTower) {
    st.camBlend = Math.min(1, st.camBlend + (st.lastDt || .016) / .6);
    const k = st.camBlend * st.camBlend * (3 - 2 * st.camBlend);
    st.cam.position.lerp(new THREE.Vector3(safe.x, safe.y, safe.z), k);
  } else st.cam.position.set(safe.x, safe.y, safe.z);
  st.cam.lookAt(look.x,look.y,look.z);
  finishSky();
}

// Entities a player-spectator can follow, in a stable order.
function viewableEntities(st) {
  return missionEntities(st).filter((e) => e.alive && !e.gone);
}

// ------------------------------------------------------------------ HUD, Radar & 2D Fallback
function lyWarriorName(w) {
  return LY_CHARS[w?.charId]?.name || "Warrior";
}

// Round up the last tenth so a live timer never displays 0.0 s.
function lySeconds(t) {
  return (Math.ceil(Math.max(0,t)*10)/10).toFixed(1)+" s";
}

function lyPowerState(w,remote) {
  if(!w.alive || w.gone) return "—";
  if(w.abilityT>0) return remote ? "ACTIVE" : "ACTIVE · "+lySeconds(w.abilityT);
  // Remote avatars replicate a power flag, not an authoritative recharge timer.
  if(remote) return "—";
  if(w.cooldown>0) {
    const progress=1-w.cooldown/LY_ABILITY_TIMING[w.charId].recharge;
    return "RECHARGING · "+lySeconds(w.cooldown)+" · "+Math.floor(clamp(progress,0,1)*100)+"%";
  }
  return "READY";
}

// Only observe the existing state. The same events can arrive via host simulation,
// local input or replicated snapshots. No notice is sent across the radio.
function updateLyokoNotices(st,me,focus) {
  const m=st.mission, P=LY_PHASE, prev=st.noticeState;
  const rs=me && rosterSeat(st,me.seat);
  const ride=st.ride, target=LY_CHARS[m?.target]?.name;
  const next={
    phase:m?.phase,target:m?.target,ride:ride?.stage,driver:ride?.driver,
    id:focus?.charId,lp:focus?.hp,hull:focus?.vehicleT?focus.vehicleHp:null,
    virtualizing:me?.virtT>0,
    returning:rs?.status===LY_STATUS.respawning || (me?.virtT>0 && !!prev?.returning),
    status:rs?.status,left:rs?.left,alive:0,possessed:0
  };
  // PvP permits duplicate characters. Only co-op has a unique identity per warrior.
  for(const w of missionEntities(st)) {
    if(w.gone) continue;
    const bit=1<<(m?w.charId:w.seat);
    if(w.alive) next.alive|=bit;
    if(w.corrupt) next.possessed|=bit;
  }
  st.noticeState=next;
  if(st.matchOver) return;
  if(!prev) {
    if(!st.sector5 && m?.phase===P.waiting && !st.spec && !st.room?.last_lyoko?.length)
      flashAlert(st,"A tower has been activated by X.A.N.A.","warn");
    return;
  }
  if(prev.virtualizing && !next.virtualizing && me?.alive) {
    flashAlert(st,prev.returning?"Revirtualization complete.":"Virtualization complete.","good");
  }
  if(focus?.alive && focus.charId===prev.id && !focus.corrupt && !focus.virtT) {
    if(focus.hp>prev.lp && prev.lp>0) flashAlert(st,"Life Points restored.","good");
    if(next.hull>0 && next.hull<=VEHICLE_MAX_HP/4 && prev.hull>VEHICLE_MAX_HP/4)
      flashAlert(st,"Vehicle LP critical!","warn");
    if(focus.hp>0 && ((focus.hp<=25 && prev.lp>25) || (focus.hp<=10 && prev.lp>10)))
      flashAlert(st,`Critical Life Points! ${lyWarriorName(focus)} has ${Math.round(focus.hp)} LP remaining!`,"warn");
  }
  if(next.ride!==prev.ride || next.driver!==prev.driver) {
    const driver=LY_CHARS[next.driver]?.name;
    if(next.ride==="boarding") flashAlert(st,me?.charId===next.driver?"Aelita accepted your ride.":"Aelita is boarding.");
    else if(next.ride==="mounted") flashAlert(st,`Aelita is riding with ${driver}.`,"good");
    else if(prev.ride==="mounted") flashAlert(st,"Aelita has dismounted.");
  }
  const lost=prev.alive & ~next.alive;
  for(const w of st.warriors) {
    if(!(lost & (1<<(m?w.charId:w.seat)))) continue;
    const permanent=rosterSeat(st,w.seat)?.status===LY_STATUS.eliminated;
    flashAlert(st,`${lyWarriorName(w)} has been ${permanent?"permanently ":""}devirtualized.`,"warn");
  }
  if(!m) return;
  if(next.status===LY_STATUS.eliminated && prev.status!==next.status)
    flashAlert(st,"No revirtualizations remaining. Spectator Mode activated.","warn");
  if(next.left===0 && next.status===LY_STATUS.active && (prev.left!==0 || prev.status!==next.status)) {
    lyPlaySfx("warning");
    flashAlert(st,"Final virtualization — no revirtualizations remaining.","warn");
  }
  const taken=next.possessed & ~prev.possessed;
  const freed=prev.possessed & ~next.possessed;
  for(const ch of LY_CHARS) {
    if(freed & (1<<ch.id)) {
      const recovered=entityByChar(st,ch.id);
      flashAlert(st,recovered ? `${ch.name} has been freed from X.A.N.A.'s control.` :
        `${ch.name} has been permanently devirtualized.`,recovered?"good":"warn");
    }
    if(taken & (1<<ch.id)) {
      lyPlaySfx("corrupt");
      flashAlert(st,ch.id===1 ? "Aelita is under X.A.N.A.'s control!" : ch.name+" has been possessed by X.A.N.A.!","xana");
    }
  }
  if(st.sector5 || taken || (prev.phase===next.phase && prev.target===next.target)) return;
  if(m.phase===P.clear) flashAlert(st,"The activated tower is now accessible.","good");
  if(m.phase===P.stalking && target) {
    if(prev.phase===P.waiting) flashAlert(st,"WARNING: Scyphozoa detected! The activated tower is now accessible.","warn");
    else if(prev.phase===P.returning || prev.target!==m.target) flashAlert(st,`The Scyphozoa is approaching ${target}!`,"warn");
  }
  if(m.phase===P.grabbing && target) {
    lyPlaySfx("capture");
    flashAlert(st,`${target} has been captured!`,"xana");
  }
  if(m.phase===P.returning && prev.phase===P.grabbing && target && missionCaptive(st)?.alive) {
    lyPlaySfx("rescue");
    flashAlert(st,`Possession interrupted! ${target} has been freed!`,"good");
  }
}

function updateHud(st) {
  const me = !st.spec ? st.warriors[st.meSeat] : null;
  const followed = st.viewSpectate ? cameraWarrior(st) : null;
  const focusW = st.spec
    ? (st.warriors[Math.max(0, st.specFollow)] || st.warriors[0])
    : followed || me;
  updateLyokoNotices(st,me,focusW);
  if (focusW) {
    const cd = LY_CHARS[focusW.charId] || LY_CHARS[0];
    const corrupt = isPossessed(st, focusW);
    const name=corrupt?"Possessed "+cd.name:focusW.ai?"AI Aelita":cd.name;
    st.dom.wName.textContent=(st.spec || followed) && !focusW.orphan && !focusW.ai ? `${focusW.name} · ${name}` : name;
    const maxLP=corrupt && focusW.charId===1?300:100;
    st.dom.lpBar.style.width=clamp(focusW.hp/maxLP*100,0,100)+"%";
    st.dom.lpWrap.setAttribute("aria-valuemax",maxLP);
    st.dom.lpWrap.setAttribute("aria-valuenow",Math.round(focusW.hp));
    st.dom.lpVal.textContent = Math.round(focusW.hp);
    st.dom.lpWrap.classList.toggle("low", focusW.hp <= 25);
    st.dom.lpWrap.classList.toggle("xana", corrupt);
    const canFly = focusW.vehicleT>0 || ([1,4].includes(focusW.charId) && focusW.abilityT>0);
    if (st.dom.flyDown) st.dom.flyDown.hidden=!canFly;
    if (st.dom.jump) st.dom.jump.textContent=canFly ? "Up" : "Jump";
    if (st.dom.dismount) st.dom.dismount.hidden=!focusW.vehicleT;
    const vehLabel=LY_PICKUPS[focusW.vehicleKind] || "Vehicle";
    st.dom.veh.textContent=st.mission?.phase===LY_PHASE.grabbing && st.mission.target===focusW.charId ? "Captured"
      : focusW.vehicleT ? `${vehLabel} · ${Math.round(focusW.vehicleHp)}/${VEHICLE_MAX_HP} LP`
      : focusW.passengerOf!=null ? (st.ride?.stage==="boarding"?"Boarding":"Ride-along · "+LY_CHARS[focusW.passengerOf].name)
      : !focusW.alive ? "Devirtualized" : focusW.virtT>0 ? "Virtualizing" : focusW.protectT>0 ? "Protected" : focusW.grounded ? "Grounded" : "Airborne";
    if(focusW.frozenT>0) st.dom.veh.textContent="Frozen";
    else if(focusW.venomT>0) st.dom.veh.textContent="Venom";
    st.dom.skillNm.textContent=cd.skill;
    const localPower=(focusW===me && !corrupt) || (st.isHost && (focusW.ai || corrupt));
    st.dom.skillCd.textContent=lyPowerState(focusW,!localPower);
    st.dom.skillCd.className=focusW.cooldown>0 && !(focusW.abilityT>0)?"cd":"ready";
    if(st.dom.power) st.dom.power.setAttribute("aria-label",cd.skill+" · "+st.dom.skillCd.textContent);
    if(st.dom.fire) st.dom.fire.setAttribute("aria-label","Fire · "+cd.weapon);
  }

  if(st.dom.ride && typeof rideOptions==="function") {
    const opt=rideOptions(st,me);
    st.dom.ride.hidden=!opt;
    if(opt) st.dom.ride.textContent=opt.label;
    st.dom.rideDecline.hidden=opt?.action!==LY_RIDE.accept;
    const hint=st.dom.rideHint;
    if(hint) {
      const driverName=LY_CHARS[st.ride?.driver]?.name;
      const offered=st.ride?.stage==="offer" && st.ride.driver===me?.charId;
      const boarding=st.ride?.stage==="boarding" && (me?.charId===1 || me?.charId===st.ride.driver);
      const accepting=opt?.action===LY_RIDE.accept;
      const label=boarding?"Aelita is boarding.":offered?"Ride offered":accepting?`${driverName} · R Accept Ride · B Decline Ride`:opt?"R · "+opt.label:"";
      hint.textContent=label;
      hint.hidden=!label;
    }
  }
  st.dom.twrBar.hidden=true;
  st.dom.codeBar.hidden=!(canUseTowerTerminal(st,focusW) && st.interaction==="terminal");
  const pct=Math.round(clamp((st.towerHold||0)/LY_CODE_TIME,0,1)*100);
  st.dom.codePct.textContent=pct+"%";st.dom.codeFill.style.width=pct+"%";
  let banner="";
  if(st.mode===1) {banner=updateCoopHud(st,me,focusW);showWarriorAIDebug(st);}
  else {
    st.dom.topPill.textContent=pvpSurvivors(st).length+" remaining · Last warrior standing";
    if(focusW && !focusW.alive) banner=lyWarriorName(focusW)+" has been devirtualized.";
  }
  if (!banner && !st.spec && !st.viewSpectate && focusW?.alive && !missionControlsWarrior(st,focusW) && !(focusW.virtT>0) && (st.actionHint || focusW.inTower)) {
    const hint=st.actionHint;
    const actionable=st.interaction!=="terminal" || canUseTowerTerminal(st,focusW);
    if(!hint) {
      banner=focusW.liftTo!=null ? "Tower lift" : !st.freeRoam && focusW.y>LY_INTERIOR_Y+15
        ? "Approach the tower interface or take the lift down" : "Walk to the central lift";
    } else if(!actionable) banner=hint;
    else if(!st.touchMedia?.matches) banner="[F] "+hint; // Touch already labels the action button.
  }
  st.dom.banner.textContent=banner;
  st.dom.banner.hidden=!banner;
  const sorted = [...st.warriors].sort((a, b) => b.score - a.score);
  const roster = st.mission?.roster;
  const html = sorted.map((w) => {
    const col = LY_CHARS[w.charId]?.hex || "#00e5ff";
    const cls = ["row", (!st.spec && w.seat === st.meSeat) ? "me" : "", (st.spec && w.seat === st.specFollow) ? "followed" : ""].filter(Boolean).join(" ");
    const rs = roster?.seats[w.seat];
    const tag=!rs?"":rs.status===LY_STATUS.eliminated?'<span class="tg out" title="Permanently Devirtualized">OUT</span>'
      : w.corrupt?'<span class="tg xana" title="Possessed">Possessed</span>'
      : rs.status===LY_STATUS.spectating?'<span class="tg" title="Spectator Mode">SPEC</span>'
      : `<span class="tg lives" title="Revirtualizations remaining: ${rs.left}">${"◆".repeat(rs.left)}${"◇".repeat(LY_COOP.respawns-rs.left)}</span>`;
    return `<div class="${cls}" data-seat="${w.seat}">
      <span class="sw" style="background:${col}"></span>
      <span class="nm">${esc(w.name)}</span>${tag}
      <span class="sc">${Math.round(w.score)}</span>
    </div>`;
  }).join("");
  if (html !== st.boardHtml) { st.dom.board.innerHTML = html; st.boardHtml = html; }
}

function lyStatusText(rs) {
  return ["Active", "Revirtualizing", "Possessed", "Spectator Mode", "Permanently Devirtualized"][rs?.status] || "";
}

// Co-op objective, condition and status read-outs. Returns the centre banner text.
function updateCoopHud(st, me, focusW) {
  if(st.freeRoam) {
    st.dom.topPill.textContent="Free-Roam";
    st.dom.sub.textContent=st.carthage?"Use the elevator to reach the Data Tunnels":"Explore the sector · SCIPIO at the edge";
    for(const el of [st.dom.lives,st.dom.status,st.dom.arrow,st.dom.xanaBar]) if(el) el.hidden=true;
    st.dom.cross.hidden=!!st.spec;
    return me && !me.alive?"Revirtualizing…":"";
  }
  const m = st.mission, P = LY_PHASE, r = m?.roster;
  const captive = missionCaptive(st);
  const aelita = missionEntities(st).find((e) => e.charId === 1 && !e.gone);
  const myRs = !st.spec ? rosterSeat(st, st.meSeat) : null;
  const age = missionAge(st);
  if(st.sector5) st.sector5.hud(focusW,aelita);
  else updateTowerObjective(st,me,m,P,captive,aelita);
  if (st.dom.lives && myRs) {
    const pips = "<i class='on'></i>".repeat(myRs.left)+"<i></i>".repeat(LY_COOP.respawns-myRs.left);
    const html = `<span>Revirtualizations · ${myRs.left}</span>${pips}`;
    if (html !== st.livesHtml) {
      st.dom.lives.innerHTML=html;st.livesHtml=html;
      st.dom.lives.setAttribute("aria-label","Revirtualizations remaining: "+myRs.left);
    }
  }
  if (st.dom.status) {
    const text = !myRs || myRs.status===LY_STATUS.active || st.viewSpectate ? "" : lyStatusText(myRs);
    st.dom.status.hidden = !text;
    st.dom.status.textContent = text;
    st.dom.status.className = "ly-status s" + (myRs?.status ?? 0);
  }
  syncChoicePanel(st, myRs);
  if(st.dom.cross) st.dom.cross.hidden=!!(st.spec || st.viewSpectate || missionControlsWarrior(st,me));
  // Destination arrow toward the tower that matters to this player.
  updateDestinationArrow(st, focusW, aelita);
  let banner = "";
  if(st.sector5 && m.phase===P.grabbing) banner=me===captive?"Grappled · Download paused":"Interrupt the grapple!";
  else if(m.phase===P.grabbing && captive) {
    const left=LY_GRAB_TIME-age;
    // A remote station may still be waiting for the next phase snapshot.
    banner=left>0 ? "Possession in "+lySeconds(left) : "Possession in progress…";
  }
  else if(me && !me.alive && myRs?.status===LY_STATUS.eliminated) banner=lyWarriorName(me)+" has been permanently devirtualized.";
  else if(me && !me.alive && !st.viewSpectate) {
    const seconds=Math.ceil(me.respawnT);
    banner=seconds>0 ? `Revirtualization in ${seconds} second${seconds===1?"":"s"}…` : "Awaiting revirtualization";
  } else if(me?.virtT>0) banner=st.noticeState?.returning ? "Revirtualizing…" : "Virtualization in progress…";
  else if(!st.viewSpectate && focusW && isPossessed(st,focusW) && focusW===me) banner="X.A.N.A. controls your warrior.";
  else if(focusW && isContained(st,focusW)) banner="Surrounded — break through the monster cordon";
  return banner;
}

function updateTowerObjective(st,me,m,P,captive,aelita) {
  const target=LY_CHARS[m.target]?.name;
  const isCaptive=!!captive && me===captive;
  let pill="Escort Aelita to the activated tower.";
  if(aelita?.corrupt) pill="Stop Aelita before she enters Code XANA!";
  else if(m.phase===P.grabbing && target)
    pill=isCaptive ? "X.A.N.A. possession in progress…" : `Shoot the Scyphozoa to free ${target}!`;
  else if(m.phase===P.reaching && target) pill=`The Scyphozoa is reaching for ${target}!`;
  else if(aelita?.inTower && !aelita.towerIndex) pill=me===aelita?"Enter Code Lyoko at the tower interface.":"Escort Aelita to the tower interface.";
  else if(me===aelita) pill="Locate the activated tower.";
  st.dom.topPill.textContent=pill;
  if(st.dom.sub) {
    const parts=[];
    if(aelita && !aelita.corrupt) {
      const state=!aelita.alive?"devirtualized":aelita.inTower?"inside tower":Math.round(aelita.hp)+" LP";
      parts.push((aelita.ai?"AI Aelita":"Aelita")+" · "+state);
      if(aelita.brain && aelita.alive && !aelita.inTower && aelita.passengerOf==null && m.phase!==P.grabbing) {
        const hints={regroup:"Regrouping",follow:"Following team",assist:"Covering team",retreat:"Seeking cover",
          health:"Seeking LP recovery",objective:"Approaching tower"};
        if(hints[aelita.brain.action]) parts.push(hints[aelita.brain.action]);
      }
    }
    if(m.phase===P.waiting) parts.push("The activated tower is currently inaccessible.");
    if(m.phase===P.clear && !aelita?.inTower) parts.push("Activated tower accessible");
    if(m.phase===P.stalking && target) parts.push(`The Scyphozoa is approaching ${target}!`);
    if(m.phase===P.grabbing && target && !isCaptive) parts.push("Possession in progress…");
    if(m.phase===P.returning) parts.push("The Scyphozoa is retreating!");
    if(aelita?.corrupt) {
      if(aelita.inTower) parts.push("Possessed Aelita is inside the tower.");
      else if(st.monsters.some(mon=>mon.alive && mon.tactic?.role==="screen" && mon.tactic.anchor===aelita))
        parts.push("X.A.N.A.'s monsters are protecting Possessed Aelita.");
      else parts.push("Possessed Aelita is heading to the inactive tower!");
    }
    const guard=missionEntities(st).find(w=>w.corrupt && w.alive && w.brain?.action==="guard-capture");
    if(guard) parts.push(`Possessed ${lyWarriorName(guard)} is defending the Scyphozoa.`);
    else if(m.converted.length) parts.push("Possessed "+m.converted.map(id=>LY_CHARS[id]?.name).join(", "));
    st.dom.sub.textContent=parts.join(" · ");
    st.dom.sub.hidden=false;
  }
  // Possessed Aelita's LP and Code XANA progress.
  if (st.dom.xanaBar) {
    const show = !!aelita?.corrupt;
    st.dom.xanaBar.hidden = !show;
    if (show) {
      const code = st.isHost ? (aelita.inTower && aelita.towerIndex === 1 ? aelita.codeTime || 0 : 0) : m.code || 0;
      st.dom.xanaTxt.textContent = code > 0 ? `CODE XANA ${Math.round(clamp(code / LY_CODE_TIME,0,1) * 100)}%` : `Possessed Aelita · ${Math.round(aelita.hp)} LP`;
      st.dom.xanaFill.style.width = `${code > 0 ? clamp(code / LY_CODE_TIME * 100, 0, 100) : clamp(aelita.hp / 3, 0, 100)}%`;
      st.dom.xanaBar.classList.toggle("code", code > 0);
      if (code > 0) lyPlaySfx("xana");
    }
  }
}

function flashAlert(st, text, tone = "") {
  if (!st.dom.alert) return;
  st.dom.alert.textContent = text;
  st.dom.alert.className = "ly-alert " + tone;
  st.dom.alert.hidden = false;
  clearTimeout(st.alertTimer);
  st.alertTimer = setTimeout(() => { if (st.dom.alert) st.dom.alert.hidden = true; }, 2600);
}

function updateDestinationArrow(st, focusW, aelita) {
  const el = st.dom.arrow;
  if (!el || !st.cam || !focusW || focusW.inTower || !st.towers?.length || st.mission?.phase===LY_PHASE.grabbing) { if (el) el.hidden = true; return; }
  const site = st.sector5 ? st.sector5.destination(focusW) : aelita?.corrupt ? st.towers[1] : st.towers[0];
  if (!site) { el.hidden = true; return; }
  const dx = site.x - focusW.x, dz = site.z - focusW.z, dist = Math.hypot(dx, dz);
  if (dist < (site.near??12)) { el.hidden = true; return; }
  const camYaw = Math.atan2(st.cam.position.x - focusW.x, st.cam.position.z - focusW.z);
  const ang = Math.atan2(dx, dz) - camYaw + Math.PI;
  el.hidden = false;
  el.style.setProperty("--a", `${-ang}rad`);
  el.classList.toggle("clean", !!aelita?.corrupt);
  st.dom.arrowTxt.textContent = `${site.label || (aelita?.corrupt ? "Inactive Tower" : "X.A.N.A.-activated Tower")} ${Math.round(site.range??dist)} m`;
}

// ------------------------------------------------------------------ possession choice and spectating
function syncChoicePanel(st, rs) {
  if (st.matchOver || st.spec || !st.dom.choice) return;
  const corrupt = rs?.status === LY_STATUS.choosing;
  const watching = rs?.status === LY_STATUS.spectating || rs?.status === LY_STATUS.eliminated;
  st.viewSpectate = watching || (rs?.status === LY_STATUS.choosing && st.choiceSpectate);
  if (!corrupt && !watching) {
    st.choiceDismissed=false;st.choiceSpectate=false;st.specFollowEntity=null;
  }
  if (corrupt && !st.choiceOpen && !st.choiceDismissed) openChoicePanel(st, false);
  if (!corrupt && !watching && st.choiceOpen) closeChoicePanel(st);
  if (st.choiceOpen) renderChoicePanel(st, rs);
  if (st.dom.specCtl) {
    st.dom.specCtl.hidden = !st.viewSpectate || st.choiceOpen;
    if (!st.dom.specCtl.hidden) renderSpecControls(st, rs);
  }
  if (st.dom.touch) st.dom.touch.classList.toggle("watching", !!st.viewSpectate);
}

function openChoicePanel(st, manual) {
  const rs = rosterSeat(st, st.meSeat);
  if (st.matchOver || !st.dom.choice || !rs || ![LY_STATUS.choosing, LY_STATUS.spectating].includes(rs.status)) return;
  st.choiceOpen = true; st.choiceDismissed = false; st.choicePick = null; st.choiceHtml = "";
  if (!manual) { lyPlaySfx("corrupt"); }
  if (document.pointerLockElement === st.cv && document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } }
  st.dom.choice.hidden = false;
  LYOKO.clearInputs();
  renderChoicePanel(st, rs);
}

function closeChoicePanel(st) {
  st.choiceOpen = false;
  st.choiceHtml = "";
  if (st.dom.choice) { st.dom.choice.hidden = true; st.dom.choice.innerHTML = ""; }
}

function charAvailability(st, c) {
  const r=st.mission?.roster;
  const e=entityByChar(st,c);
  if(!r) return {ok:false,state:"used",why:"Unavailable"};
  if(!((r.used>>c)&1)) return {ok:true,state:"free",why:"Available"};
  if(e?.corrupt) return {ok:false,state:"xana",why:"Possessed"};
  const seat=r.seats.findIndex(s=>s.char===c);
  const status=r.seats[seat]?.status;
  if(status===LY_STATUS.eliminated) return {ok:false,state:"out",why:"Permanently Devirtualized"};
  if(status===LY_STATUS.respawning) return {ok:false,state:"used",why:"Revirtualizing"};
  if(seat>=0 || e?.alive) {
    const owner=e?.ai?"AI":st.warriors[seat]?.name;
    return {ok:false,state:"used",why:owner?"Active · "+owner:"Active"};
  }
  return {ok:false,state:"used",why:"Previously Virtualized"};
}

function renderChoicePanel(st, rs) {
  const free = availableChars(st);
  if (st.choicePick != null && !free.includes(st.choicePick)) st.choicePick = null;
  if (st.choicePick == null && free.length) st.choicePick = free[0];
  const pending = st.swapRequest && st.elapsed - st.swapRequest.at < 3;
  const corrupted = rs.status === LY_STATUS.choosing;
  const choiceHint = "Your warrior is under X.A.N.A.'s control. Virtualize another available warrior or remain as a spectator.";
  const cards = LY_CHARS.map((ch) => {
    const a = charAvailability(st, ch.id);
    const state = a.state;
    return `<button type="button" class="ly-wcard ${state}" data-pick="${ch.id}" aria-pressed="${st.choicePick === ch.id}" ${a.ok ? "" : "disabled"}
      style="--wc:${ch.hex}" aria-label="${esc(ch.name)}: ${esc(a.why)}">
      <span class="pt"><i></i></span><b>${esc(ch.name)}</b><small>${esc(a.why)}</small></button>`;
  }).join("");
  const html = `<div class="box">
    <h3 id="lyChoiceTitle">${corrupted ? "X.A.N.A. POSSESSION" : "Character Selection"}</h3>
    <p class="sub">${corrupted ? choiceHint : "Virtualize an available warrior or continue as a spectator."}</p>
    <div class="ly-wgrid">${cards}</div>
    ${free.length ? `<p class="ly-loadout">${esc(GC.lyokoLoadout(st.choicePick))}</p>` : ""}
    <p class="ly-left">Revirtualizations remaining: <b>${rs.left}</b> of ${LY_COOP.respawns}${free.length ? "" : " · no warriors remain"}</p>
    <div class="acts">
      <button type="button" class="primary" data-choice="go" ${free.length && !pending ? "" : "disabled"}>${pending ? "Virtualizing…" : "Virtualize Warrior"}</button>
      <button type="button" class="gc-ghost" data-choice="spec">Continue as Spectator</button>
    </div>
  </div>`;
  if (html === st.choiceHtml) return;
  st.choiceHtml = html;
  st.dom.choice.innerHTML = html;
  st.dom.choice.querySelectorAll("[data-pick]").forEach((b) => { b.onclick = () => { st.choicePick = +b.dataset.pick; renderChoicePanel(st, rosterSeat(st, st.meSeat)); }; });
  st.dom.choice.querySelector("[data-choice='go']")?.addEventListener("click", () => {
    if (st.choicePick == null) return;
    lyPlaySfx("switch");
    requestSwap(st, st.choicePick);
    renderChoicePanel(st, rosterSeat(st, st.meSeat));
  });
  st.dom.choice.querySelector("[data-choice='spec']")?.addEventListener("click", () => {
    if (corrupted) requestSwap(st, 255);
    st.choiceSpectate = true;
    st.choiceDismissed = true;
    closeChoicePanel(st);
  });
}

function renderSpecControls(st, rs) {
  const list = viewableEntities(st);
  const free = availableChars(st).length;
  const html = `<span class="lbl">${esc(rs?.status===LY_STATUS.eliminated ? lyStatusText(rs) : "Spectator Mode")}</span>
    ${list.map((e, i) => `<button type="button" data-follow="${i}" aria-pressed="${st.specFollowEntity === e}">${i + 1} · ${esc(e.corrupt ? "Possessed "+lyWarriorName(e) : e.ai ? "AI Aelita" : e.name)}</button>`).join("")}
    <button type="button" data-follow="-1" aria-pressed="${!st.specFollowEntity}">Orbit</button>
    ${rs && rs.status !== LY_STATUS.eliminated && free ? `<button type="button" class="pick" data-choose="1">Select Warrior (C)</button>` : ""}`;
  if (html === st.specHtml) return;
  st.specHtml = html;
  st.dom.specCtl.innerHTML = html;
  st.dom.specCtl.querySelectorAll("[data-follow]").forEach((b) => {
    b.onclick = () => setSpecCam(st,+b.dataset.follow);
  });
  st.dom.specCtl.querySelector("[data-choose]")?.addEventListener("click", () => openChoicePanel(st, true));
}

function drawRadar(st) {
  const cv = st.dom.radar;
  if (!cv) return;
  const c = cv.getContext("2d");
  const w = cv.width, h = cv.height, cx = w / 2, cy = h / 2, r = w * 0.46;
  c.clearRect(0, 0, w, h);
  c.strokeStyle = "rgba(0,229,255,0.28)";
  c.lineWidth = 1;
  c.beginPath(); c.arc(cx, cy, r * 0.5, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
  const scale = r / (st.mapRadius || 38);
  // Faint sector geography footprint on radar
  c.strokeStyle = "rgba(0, 229, 255, 0.22)";
  c.lineWidth = 1;
  if (st.footprint) {
    c.drawImage(st.footprint,cx-r,cy-r,r*2,r*2);
  } else if (st.terrainPolys && st.terrainPolys.length) {
    for (const tp of st.terrainPolys) {
      c.beginPath();
      tp.poly.forEach(([x, z], idx) => (idx ? c.lineTo(cx + x * scale, cy + z * scale) : c.moveTo(cx + x * scale, cy + z * scale)));
      c.closePath();
      c.stroke();
    }
  }
  if(st.carthage) {
    const focusW=cameraWarrior(st);
    for(const [x,y,z] of st.transfers) {
      if(focusW && Math.abs(y-focusW.y)>7) continue;
      c.beginPath();
      c.strokeStyle="#aafff8";c.lineWidth=1.5;
      c.arc(cx+x*scale,cy+z*scale,3.2,0,Math.PI*2);c.stroke();
    }
    if(st.sector5) {
      const goal=st.sector5.destination(focusW);
      if(goal) {
        c.strokeStyle="#ffda6e";c.lineWidth=2;
        c.beginPath();c.arc(cx+goal.x*scale,cy+goal.z*scale,4,0,Math.PI*2);c.stroke();
      }
    } else if(!st.carthage.unlocked.value) {
      c.fillStyle="#ff6876";
      c.fillRect(cx+26*scale-2,cy-46*scale-2,4,4);
    }
  }
  // Towers at their actual sites: red for activated, teal for Way Towers, blue for deactivated Towers.
  if(!st.sector5) (st.towers || []).forEach((site, i) => {
    const x = cx + site.x * scale, y = cy + site.z * scale;
    const isWay = typeof getTowerType === "function" && getTowerType(site) === "WAY_TOWER";
    const active = typeof isTowerActivated === "function" ? isTowerActivated(st, site, i) : (st.mode === 1 && i === 0 && !st.deactivated && !st.freeRoam);
    if (active) { c.fillStyle = "#ff2a3c"; c.fillRect(x - 4, y - 4, 8, 8); }
    else if (isWay) { c.strokeStyle = "#00d4b4"; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 4.5, 0, Math.PI * 2); c.stroke(); c.lineWidth = 1; }
    else if (st.mode === 1) { c.strokeStyle = "#2b8cff"; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 4.5, 0, Math.PI * 2); c.stroke(); c.lineWidth = 1; }
    else { c.fillStyle = "#2b8cff"; c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill(); }
  });
  for (const m of st.monsters) {
    if (!m.alive) continue;
    c.fillStyle = "#ff4769";
    c.fillRect(cx + m.x * scale - 2, cy + m.z * scale - 2, 4, 4);
  }
  const ms = st.mission;
  if (ms && st.scyArt?.root?.visible) {
    // The Scyphozoa: a violet diamond.
    const x = cx + ms.sx * scale, y = cy + ms.sz * scale;
    c.fillStyle = "#b88bff"; c.beginPath(); c.moveTo(x, y - 5); c.lineTo(x + 4, y); c.lineTo(x, y + 5); c.lineTo(x - 4, y); c.closePath(); c.fill();
  }
  const focus=cameraWarrior(st);
  for(const pk of st.pickups) {
    if(!pk.parked || pk.ownerSeat!==focus?.seat || (pk.space||0)!==vehiclePickupSpace(focus) ||
        !parkedVehicleVisible(st,pk)) continue;
    c.strokeStyle="#7cfaf0";
    c.strokeRect(cx+pk.x*scale-3,cy+pk.z*scale-3,6,6);
  }
  for (const wr of missionEntities(st)) {
    if (!wr.alive || wr.gone) continue;
    const x = cx + wr.x * scale, y = cy + wr.z * scale;
    if (isPossessed(st, wr)) {
      // XANA-held warriors: hollow red triangles (shape as well as colour).
      c.strokeStyle = "#ff2841"; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(x, y - 4.5); c.lineTo(x + 4, y + 3.5); c.lineTo(x - 4, y + 3.5); c.closePath(); c.stroke();
      c.lineWidth = 1;
      continue;
    }
    c.fillStyle = LY_CHARS[wr.charId]?.hex || "#fff";
    c.beginPath();
    c.arc(x, y, wr.seat === st.meSeat ? 4 : 3, 0, Math.PI * 2);
    c.fill();
  }
}

function draw2DFallback(st) {
  const c = st.cv.getContext("2d");
  if (!c) return;
  const w = st.cv.width, h = st.cv.height, cx = w / 2, cy = h / 2, r=Math.min(w,h)*.47, sc=r/(st.mapRadius||38);
  c.fillStyle = st.terrain ? "#205e78" : "#040a18";
  c.fillRect(0, 0, w, h);
  c.strokeStyle = "#00e5ff";
  if (st.footprint) {
    c.drawImage(st.footprint,cx-r,cy-r,r*2,r*2);
  } else if (st.terrainPolys && st.terrainPolys.length) {
    for (const tp of st.terrainPolys) {
      c.beginPath();
      tp.poly.forEach(([x, z], idx) => (idx ? c.lineTo(cx + x * sc, cy + z * sc) : c.moveTo(cx + x * sc, cy + z * sc)));
      c.closePath();
      c.stroke();
    }
  } else {
    c.beginPath();
    c.arc(cx, cy, 13 * sc, 0, Math.PI * 2);
    c.stroke();
  }
  for(const [i,site] of (st.towers||[]).entries()) {
    if(st.terrain?.deletion?.vanished(site)) continue;
    const isWay = typeof getTowerType === "function" && getTowerType(site) === "WAY_TOWER";
    const active = typeof isTowerActivated === "function" ? isTowerActivated(st, site, i) : (st.mode===1 && !st.deactivated && !st.freeRoam && !i);
    c.fillStyle=active?"#ff2a3c":isWay?"#00d4b4":"#2b8cff";
    c.fillRect(cx+site.x*sc-4,cy+site.z*sc-4,8,8);
  }
  const m=st.mission;
  if(m && (m.phase===1 || m.phase===2)) {
    c.fillStyle="#844b92";c.beginPath();c.arc(cx+m.sx*sc,cy+m.sz*sc,5,0,Math.PI*2);c.fill();
  }
  const pickupSpace=vehiclePickupSpace(cameraWarrior(st));
  for(const pk of st.pickups) {
    if(pk.kind===3 || (pk.space||0)!==pickupSpace || !parkedVehicleVisible(st,pk)) continue;
    c.strokeStyle="#7cfaf0";
    c.strokeRect(cx+pk.x*sc-4,cy+pk.z*sc-4,8,8);
  }
  for (const wr of missionEntities(st)) {
    if (!wr.alive || wr.gone) continue;
    c.fillStyle = isPossessed(st,wr)?"#ff2841":LY_CHARS[wr.charId]?.hex || "#fff";
    c.beginPath(); c.arc(cx + wr.x * sc, cy + wr.z * sc, 8, 0, Math.PI * 2); c.fill();
  }
  for (const m of st.monsters) {
    if (!m.alive) continue;
    c.fillStyle = "#ff2a4b";
    c.fillRect(cx + m.x * sc - 6, cy + m.z * sc - 6, 12, 12);
  }
}

// ------------------------------------------------------------------ RF Networking (Player Post + Event Rx)
function postLocalState(st, finish = null) {
  const me = st.warriors[st.meSeat];
  if (!me || st.spec) return;
  // A low-rate reminder also lets late spectators learn the location while
  // the owning station is online, without adding any player-state bytes.
  if(!isTravelLocked(st) && !me.vehicleT && st.outEvents.length<6) {
    const pk=st.pickups.find(p=>p.parked && p.ownerSeat===me.seat && p.kind===OWN_VEHICLE[me.charId]);
    if(pk && st.elapsed>=(pk.nextParkPost??Infinity)) {
      pk.nextParkPost=st.elapsed+2;
      queueEv(st,parkedVehicleEvent(st,pk,me.seat));
    }
  }
  const payload = {
    r: st.rid, n: st.round,
    s: {
      t: Math.round(st.elapsed * 1000),
      x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2),
      vx: +me.vx.toFixed(2), vy: +me.vy.toFixed(2), vz: +me.vz.toFixed(2),
      yaw: +me.yaw.toFixed(3), pitch: +me.pitch.toFixed(3),
      hp: Math.round(me.hp), char_id: me.charId, flags: me.flags,
      vehicle_hp: Math.round(me.vehicleHp || 0),
      score: Math.round(me.score), kills: me.kills, deaths: me.deaths,
    },
    ev: st.outEvents.splice(0, 6),
  };
  if (st.isHost && st.mode === 1 && st.mission) {
    payload.mon = {
      wave: st.wave,
      tower_pct: Math.round(st.towerPct),
      flags: (st.deactivated ? 1 : 0) | (st.mission.phase<<1) | (st.freeRoam ? 16 : 0),
      mission: (()=>{const snap=missionSnapshot(st);if(typeof rideSnapshot==="function") {snap.aflags=rideSnapshot(st,snap.aflags);snap.flags=(snap.flags&15)|((st.ride?.epoch??0)<<4);}return snap;})(),
      team_score: Math.round(st.teamScore),
      t: Math.round(st.elapsed * 1000),
      // The packet carries the complete live roster (the director keeps at most ten).
      mons: st.monsters.filter((m) => m.alive).slice(0, 10).map((m) => ({
        id: m.id & 255, type: m.type,
        x: +m.x.toFixed(2), y: +m.y.toFixed(2), z: +m.z.toFixed(2),
        hp: Math.max(1, Math.round(m.hp)),
      })),
    };
  }
  if (finish && st.isHost) payload.fin = finish;
  const posted=api("/api/gc/lyoko", payload);
  if(finish?.ending) return posted;
  posted.catch(() => {});
}

LYOKO.onEvent = function (ev, data) {
  const st = LYOKO.state;
  if (!st || !data || data.r !== st.rid) return false;
  if(data.n!=null && data.n!==st.round) return false;
  if(st.ending?.active && ev==="lyoko") return true;
  if (ev === "lyoko") {
    const w = st.warriors[data.s];
    if (w && (st.spec || w.seat !== st.meSeat)) {
      // Never rewrite an entity's character from a state packet; a seat that changed
      // warrior is reconciled through the host roster (syncSeatEntities).
      w.remote = data.state;
      if (st.mode === 0 && Number.isInteger(data.state.char_id)) w.charId = data.state.char_id;
    }
    const fromHost = st.room.players[data.s] === st.room.h;
    if(st.carthage && !st.isHost && fromHost && Number.isFinite(data.t) && data.t>(st.carthage.hostT??-1)) {
      st.carthage.hostT=data.t;
      st.carthage.syncTarget=data.t/1000-st.elapsed;
    }
    for (const e of (data.ev || [])) {
      if(e.k==="ride" && st.isHost && st.mode===1 && e.by===data.s && w && !w.corrupt &&
          e.v2===w.charId && !missionControlsWarrior(st,w) && typeof rideRequest==="function") {
        if(Number.isInteger(e.a) && e.a>=0 && e.a<=15) rideRequest(st,w,e.v1,e.tgt,e.a);
      } else if (e.k==="xana_fire" && !st.isHost && fromHost) {
        const shooter=entityByChar(st,e.by&7);
        if(shooter && shooter.corrupt && !e.v1) firePossessedShot(st,shooter,e.a,e.b);
        else if(e.v1===1 && shooter===st.allyAelita && !shooter?.corrupt && shooter?.alive) {
          const p=performPrimary(st,shooter,e.a,e.b);p.aiAlly=true;
        }
      } else if (e.k === "fire" && w && !missionControlsWarrior(st,w) && (st.spec || w.seat !== st.meSeat) && data.state?.char_id === w.charId) {
        performPrimary(st,w,e.a,e.b);
      } else if(e.k==="ability" && e.v2===2 && fromHost && !st.isHost) {
        const aw=entityByChar(st,e.by),target=entityByChar(st,e.tgt);
        if(aw?.corrupt) {
          aw.abilityT=LY_ABILITY_TIMING[aw.charId].active;
          if([0,4].includes(aw.charId)) aw.shieldT=aw.abilityT;
          if(aw.charId===2 && target && target.seat===st.meSeat && !st.spec && !target.corrupt)
            liftTarget(target,aw.yaw);
          spawnAbilityVfx(st,aw.charId,e.a,e.b,e.c,aw.yaw);
        }
      } else if (e.k === "ability" && w && !missionControlsWarrior(st,w) && (st.spec || e.by !== st.meSeat)) {
        const aw = st.warriors[e.by];
        if (e.v1===2 && aw) {
          const target=st.mode===1?st.monsters.find(m=>(m.id&255)===e.tgt):st.warriors[e.tgt];
          if (target && (st.mode===1 || (!st.spec && target.seat===st.meSeat))) {
            if (st.mode===1 || hurtLocalWarrior(st,18,e.by)) liftTarget(target,aw.remote?.yaw ?? aw.yaw);
          }
        }
        spawnAbilityVfx(st, e.v1, e.a, e.b, e.c, aw?.yaw || 0);
      } else if (e.k === "mon_cast" && st.mode===1 && (st.spec || !st.isHost) && fromHost) {
        const m=st.monsters.find(m=>(m.id&255)===e.tgt && m.alive);
        if(m) beginMonsterCast(m,e.v1,{x:e.a,y:e.b,z:e.c},e.v2);
        else if(LY_ATTACKS[e.v1]) {
          // The monster may arrive with the next reconciliation packet.
          st.pendingCasts??=new Map();
          st.pendingCasts.set(e.tgt,{attack:e.v1,seat:e.v2,x:e.a,y:e.b,z:e.c,received:performance.now()});
        }
      } else if (e.k === "pickup") {
        if(e.by===st.meSeat && !st.spec) continue;
        if(e.v1&128) {
          acceptParkedVehicleEvent(st,e,w,data);
          continue;
        }
        const pw = st.warriors[e.by];
        if (e.by!==data.s || (e.v2 !== 3 && (!pw || OWN_VEHICLE[pw.charId] !== e.v2))) continue;
        const pk = st.pickups.find(p=>p.id===e.v1 && p.kind===e.v2);
        if(pk?.kind===3) pk.cd=14;
        else if(pk && (data.state?.flags&FLAG_VEHICLE) && (pk.ownerSeat==null || pk.ownerSeat===e.by)) {
          pk.parked=false;pk.hp=0;pk.waitForOwnerExit=false;pk.ownerSeat=e.by;
        }
      } else if (e.k==="player_hurt" && e.v2===1 && (st.spec || e.tgt!==st.meSeat)) {
        const victim=st.warriors[e.tgt];
        if(victim) victim.frozenT=1.7;
      } else if (e.k === "hit") {
        const att = st.warriors[e.by];
        if (att && e.by !== st.meSeat) att.score += 10;
      } else if (e.k === "devirt") {
        const vic = st.warriors[e.tgt];
        if (vic && vic.seat !== st.meSeat) {
          Object.assign(vic, {x: e.a, y: e.b, z: e.c});
          startDevirtualization(st, vic, {});
          vic.alive = false;
        }
        const att = st.warriors[e.by];
        if (att) { att.score += 15; att.kills += 1; }
      } else if (e.k === "virt" && st.mode === 1) {
        // A remote warrior (re)virtualizes: initial, respawn, replacement or recovery.
        const vw = e.by < 4 ? st.warriors[e.by] : null;
        if (vw && vw.seat !== st.meSeat) {
          if (vw.charId !== e.tgt) { st.pendingVirt ??= new Map(); st.pendingVirt.set(e.by, {...e, received: st.elapsed}); continue; }
          Object.assign(vw, {x: e.a, y: e.b, z: e.c, vx: 0, vy: 0, vz: 0, corrupt: false, gone: false});
          startVirtualization(st, vw, e.v1);
        }
      } else if (e.k === "edevirt" && st.mode === 1 && fromHost && !st.isHost) {
        const target = entityByChar(st, e.tgt);
        if (target) {
          Object.assign(target, {x: e.a, y: e.b, z: e.c});
          if (target === st.warriors[st.meSeat] && e.v1 === 1) target.recovering = true;
          applyEntityDefeat(st, target, e.v1, e.by);
        }
      } else if (e.k === "swap" && st.isHost && e.by === data.s && st.mode === 1) {
        handleSwapRequest(st, data.s, e.tgt);
      } else if (e.k === "mon_hit" && st.mode === 1) {
        const mon = st.monsters.find((m) => (m.id & 255) === e.tgt);
        if (mon && (st.spec || e.by !== st.meSeat)) damageMonster(st, mon, (e.v2 & 1) ? e.v1 / 2 : e.v1, !!(e.v2 & 1), e.by, !!(e.v2 & 2));
      } else if(e.k==="sector_trip" && st.isHost && st.mode===1 && e.by===data.s) {
        if (e.v1 >= 10) st.wayTravel?.accept(w, data.state, e.v1, e.v2);
        else st.travel?.accept(w, data.state, e.v1, e.v2);
      } else if(e.k==="sector_hold" && st.sector5 && w && e.by===data.s) {
        st.sector5.remoteInput(w,data.state,e.v1===1);
      } else if(e.k==="sector_key" && st.carthage && e.by===data.s && w && data.state &&
                (data.state.flags&FLAG_ALIVE) && !(data.state.flags&FLAG_INTERIOR) && (st.sector5?st.sector5.atKey(data.state):atCarthageKey(data.state)) &&
                (st.mode===0 || (st.isHost && !missionControlsWarrior(st,w)))) {
        if(st.sector5) st.sector5.activateKey(data.state);
        else st.carthage.unlocked.value=true;
      } else if(e.k==="tower_deact" && !st.sector5 && st.isHost && e.by===data.s && w && st.mode===1) {
        const r=data.state;
        if(r && r.char_id===1 && w.charId===1 && (r.flags&FLAG_ALIVE) && (r.flags&FLAG_INTERIOR) && !(r.flags&FLAG_CLEAN_TOWER) &&
            !missionControlsWarrior(st,w)) {
          const atTerminal={...w,x:r.x,y:r.y,z:r.z,inTower:true,towerIndex:0,alive:true};
          if(towerInteraction(st,atTerminal)==="terminal" && canUseTowerTerminal(st,atTerminal))
            triggerCodeLyoko(st,atTerminal);
        }
      }
    }
    return true;
  }
  if (ev === "lyokomon") {
    LYOKO.applyMonSync(data);
    return true;
  }
  if (ev === "lyokoover") {
    LYOKO.showResults(data.res);
    return true;
  }
  return false;
};

// Late "virt" events wait for the roster to swap the seat's entity.
function flushPendingVirt(st) {
  if (!st.pendingVirt?.size) return;
  for (const [seat, e] of st.pendingVirt) {
    const vw = st.warriors[seat];
    if (st.elapsed - e.received > 6) { st.pendingVirt.delete(seat); continue; }
    if (vw && vw.charId === e.tgt) {
      Object.assign(vw, {x: e.a, y: e.b, z: e.c, vx: 0, vy: 0, vz: 0, corrupt: false, gone: false});
      startVirtualization(st, vw, e.v1);
      st.pendingVirt.delete(seat);
    }
  }
}

LYOKO.applyMonSync = function (ms, restoring=false) {
  const st = LYOKO.state;
  if (!st || st.mode !== 1 || !ms || (st.isHost && !st.spec && !restoring)) return;
  if(st.ending?.active && !restoring) return;
  if(!!(ms.flags&16)!==!!st.freeRoam) return;
  if(!restoring && st.monSyncT!=null && ms.t<st.monSyncT) return;
  if (!st.worldReady) {
    if(!st.pendingMonSync || ms.t>=st.pendingMonSync.t) st.pendingMonSync=ms;
    return;
  }
  const trip=ms.mission?.travel;
  if(st.wayTravel && trip && String(trip.state||"").startsWith("WAY_TOWER_")) {
    if(st.wayTravel.onMonSync(ms, restoring)) return;
  } else if(st.travel && trip && trip.world!==st.sector) {
    if(trip.serial>st.travel.serial) return st.travel.changeWorld(trip.world,ms);
    return;
  }
  if(st.sector5 && !ms.mission?.sector5) return;
  if (ms.wave !== undefined) st.wave = ms.wave;
  if (ms.tower_pct !== undefined) st.towerPct = ms.tower_pct;
  if (ms.team_score !== undefined) st.teamScore = ms.team_score;
  if (ms.t !== undefined && Number.isFinite(ms.t)) {
    st.monSyncT = ms.t;
    if(st.carthage && !st.isHost && ms.t>(st.carthage.hostT??-1)) {
      st.carthage.hostT=ms.t;
      st.carthage.syncTarget=ms.t/1000-st.elapsed;
    }
  }
  if(ms.mission) {
    applyMissionSnapshot(st,ms.mission,restoring);
    if(typeof applyRideSnapshot==="function") applyRideSnapshot(st,ms.mission.aflags,(ms.mission.flags>>4)&15);
  }
  flushPendingVirt(st);
  if (st.isHost && restoring) st.director = null;
  // Mirror the host's live monster roster: create unknown IDs, remove absent ones.
  const byId = new Map((ms.mons || []).map((m) => [m.id, m]));
  for (const m of st.monsters) {
    const src = byId.get(m.id & 255);
    if (!src || src.type !== m.type) {
      if (m.alive) {
        if (st.scene) spawnFxPulse(st, "scan", m.x, m.y, m.z, 0xff3b52, .4);
        m.alive = false; m.hp = 0; removeMonsterModel(st, m);
      }
      continue;
    }
    byId.delete(m.id & 255);
    const start=actorPosition(m);
    const correction=restoring || Math.hypot(m.x-src.x,m.y-src.y,m.z-src.z)>10?1:.55;
    if(correction===1) {m.route=null;m.climb=null;m.cast=null;}
    m.x=lerp(m.x,src.x,correction);
    m.y=lerp(m.y,src.y,correction);
    m.z=lerp(m.z,src.z,correction);
    if (src.hp>0) resolveActorMotion(st,m,correction===1 ? actorPosition(m) : start);
    m.hp = src.hp;
    if (m.hp <= 0 && m.alive) {
      m.alive = false;
      removeMonsterModel(st, m);
    }
  }
  st.monsters = st.monsters.filter((m) => m.alive);
  for (const src of byId.values()) {
    if (src.hp > 0 && LY_MON_DEFS[src.type]) addMonster(st, {id: src.id, type: src.type, x: src.x, y: src.y, z: src.z, hp: src.hp, fresh: !restoring});
  }
  st.sector5?.rebindMonsters?.();
};

if (typeof GC !== "undefined") {
  GC.mods.lyoko = LYOKO;
  if (GC.open && GC.snap) GC.render();
}
