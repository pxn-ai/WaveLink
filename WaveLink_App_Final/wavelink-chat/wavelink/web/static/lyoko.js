"use strict";
/* Code Lyoko 3D third-person multiplayer arena & Co-op vs X.A.N.A. defense engine.
   Offline Three.js r160 + hybrid local .glb loader + cel-shaded procedural fallbacks,
   34-byte RF state sync, victim-side hit judgment, 3D Spectator Mode, and mobile touch controls.
   Registers in GC.mods.lyoko. */

const LY_CHARS = [
  { id: 0, slug: "odd", name: "Odd", color: 0xa855f7, hex: "#a855f7", accent: 0x38bdf8,
    weapon: "Laser Arrows", skill: "Energy Shield", speed: 9.2, cd: 7.0, dmg: 16, rof: 0.22 },
  { id: 1, slug: "aelita", name: "Aelita", color: 0xff5fa2, hex: "#ff5fa2", accent: 0x9ef8ff,
    weapon: "Energy Field", skill: "Angel Wings", speed: 8.8, cd: 8.0, dmg: 26, rof: 0.48 },
  { id: 2, slug: "yumi", name: "Yumi", color: 0xf43f5e, hex: "#f43f5e", accent: 0x1f2937,
    weapon: "Tessen Fans", skill: "Telekinesis", speed: 9.4, cd: 7.5, dmg: 20, rof: 0.34 },
  { id: 3, slug: "ulrich", name: "Ulrich", color: 0xeab308, hex: "#eab308", accent: 0x16a34a,
    weapon: "Sabre Slash", skill: "Super Sprint", speed: 9.8, cd: 6.5, dmg: 28, rof: 0.32 },
  { id: 4, slug: "william", name: "William", color: 0x38bdf8, hex: "#38bdf8", accent: 0x1e293b,
    weapon: "Zweihander Wave", skill: "Super Smoke", speed: 8.6, cd: 8.0, dmg: 34, rof: 0.52 },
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
  { type: 0, slug: "kankrelat", name: "Kankrelat", hp: 45, r: 0.58, h: 0.95, yOff: 0.0, spd: 5.2, dmg: 9, rof: 1.4, pts: 20 },
  { type: 1, slug: "blok", name: "Blok", hp: 110, r: 0.88, h: 1.85, yOff: 1.25, spd: 3.1, dmg: 14, rof: 1.7, pts: 35 },
  { type: 2, slug: "hornet", name: "Hornet", hp: 70, r: 0.72, h: 1.35, yOff: 2.9, spd: 6.1, dmg: 11, rof: 1.25, pts: 30 },
  { type: 3, slug: "megatank", name: "Megatank", hp: 220, r: 1.15, h: 2.2, yOff: 1.15, spd: 4.2, dmg: 22, rof: 2.2, pts: 60 },
];

const LY_PICKUPS = ["Overboard", "Overbike", "Overwing", "Life +40", "Black Manta"];

const FLAG_ALIVE = 1;
const FLAG_GROUNDED = 2;
const FLAG_VEHICLE = 4;
const FLAG_SHIELD = 8;
const FLAG_ABILITY = 16;
const FLAG_ATTACK = 32;
const OWN_VEHICLE = [0, null, 2, 1, 4];
const FLAG_INTERIOR = 64;
const FLAG_TOWER = 128;

const Y_KILL = -7.8;
const PVP_TARGET_SCORE = 100;
const PVP_MAX_TIME_S = 180;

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
  try {
    if (kind === "fire") SFX.play("shoot");
    else if (kind === "hit") SFX.play("bump");
    else if (kind === "devirt") SFX.play("mine");
    else if (kind === "pickup") SFX.play("pickup");
    else if (kind === "ability") SFX.play("turbo");
    else if (kind === "tower") SFX.play("lap");
    else if (kind === "win") SFX.play("win");
  } catch (e) { /* audio not unlocked yet */ }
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

function makeWayTowerTexture() {
  const T = window.THREE;
  const cv = document.createElement("canvas");
  cv.width = 512; cv.height = 1024;
  const c = cv.getContext("2d");

  // Pearlescent pale-white / silver-grey base gradient
  const bg = c.createLinearGradient(0, 0, 512, 0);
  bg.addColorStop(0.0, "#dce8f6");
  bg.addColorStop(0.25, "#f5f9ff");
  bg.addColorStop(0.5, "#ffffff");
  bg.addColorStop(0.75, "#edf4fc");
  bg.addColorStop(1.0, "#dce8f6");
  c.fillStyle = bg;
  c.fillRect(0, 0, 512, 1024);

  // Delicate horizontal silver-cyan circuit bands
  c.strokeStyle = "rgba(120, 185, 235, 0.36)";
  c.lineWidth = 2;
  for (let y = 32; y < 1024; y += 64) {
    c.beginPath(); c.moveTo(0, y); c.lineTo(512, y); c.stroke();
  }
  c.strokeStyle = "rgba(80, 150, 210, 0.25)";
  c.lineWidth = 1;
  for (let x = 0; x < 512; x += 64) {
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 1024); c.stroke();
  }

  // Fine crisp vertical binary code columns (0 / 1)
  c.font = "700 13px monospace";
  c.textAlign = "center";
  for (let col = 16; col < 512; col += 32) {
    for (let row = 14; row < 1024; row += 16) {
      const hash = ((col * 31 + row * 17) ^ (col >> 1)) & 15;
      if (hash < 4) continue;
      const bit = (hash & 1) ? "1" : "0";
      c.fillStyle = hash > 11 ? "rgba(0, 175, 240, 0.72)" : "rgba(95, 145, 200, 0.42)";
      c.fillText(bit, col, row);
    }
  }

  const tex = new T.CanvasTexture(cv);
  if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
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

function buildVehicleModel(vKind, grad, scale = 1.0) {
  const T = window.THREE;
  const g = new T.Group();
  const silver = toon(0xe2e8f0, grad, 0x334155, 0.18);
  const dark = toon(0x1e293b, grad, 0x0f172a, 0.1);
  const glowCyan = new T.MeshBasicMaterial({ color: 0x38f8ff });

  if (vKind===4) { makeMantaMount(g); } else if (vKind === 1) {
    // Overbike: deep cobalt & silver single-rider hovercycle with glowing front/rear gyro rings
    const blue = toon(0x1d4ed8, grad, 0x1e40af, 0.28);
    const hull = new T.Mesh(new T.BoxGeometry(0.32, 0.26, 1.42), blue);
    hull.position.set(0, 0.30, 0.02);
    g.add(hull);
    const cowl = new T.Mesh(new T.ConeGeometry(0.20, 0.62, 6), silver);
    cowl.rotation.x = Math.PI * 0.44;
    cowl.position.set(0, 0.38, 0.72);
    g.add(cowl);
    const seat = new T.Mesh(new T.BoxGeometry(0.26, 0.10, 0.56), dark);
    seat.position.set(0, 0.46, -0.14);
    g.add(seat);
    const bar = new T.Mesh(new T.BoxGeometry(0.56, 0.05, 0.06), silver);
    bar.position.set(0, 0.62, 0.38);
    g.add(bar);
    const frontWheel = new T.Mesh(new T.TorusGeometry(0.23, 0.045, 8, 18), glowCyan);
    frontWheel.rotation.y = Math.PI * 0.5;
    frontWheel.position.set(0, 0.24, 0.78);
    g.add(frontWheel);
    const rearWheel = new T.Mesh(new T.TorusGeometry(0.19, 0.04, 8, 16), glowCyan);
    rearWheel.rotation.y = Math.PI * 0.5;
    rearWheel.position.set(0, 0.23, -0.68);
    g.add(rearWheel);
    const fin = new T.Mesh(new T.BoxGeometry(0.06, 0.26, 0.34), blue);
    fin.position.set(0, 0.46, -0.58);
    g.add(fin);
  } else if (vKind === 2) {
    // Overwing: sleek silver/crimson manta air-glider with iconic red emblem
    const body = new T.Mesh(new T.BoxGeometry(0.42, 0.13, 1.38), silver);
    body.position.set(0, 0.22, -0.02);
    g.add(body);
    const nose = new T.Mesh(new T.ConeGeometry(0.21, 0.56, 6), silver);
    nose.rotation.x = Math.PI * 0.5;
    nose.position.set(0, 0.22, 0.88);
    g.add(nose);
    const crimson = toon(0xef4444, grad, 0x991b1b, 0.35);
    const emblem = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 0.04, 16), crimson);
    emblem.position.set(0, 0.29, 0.24);
    g.add(emblem);
    const wingGeo = new T.BoxGeometry(0.92, 0.06, 0.64);
    for (const side of [-1, 1]) {
      const wing = new T.Mesh(wingGeo, silver);
      wing.position.set(side * 0.54, 0.23, -0.10);
      wing.rotation.set(0, side * -0.44, side * 0.12);
      g.add(wing);
      const edge = new T.Mesh(new T.BoxGeometry(0.90, 0.05, 0.08), glowCyan);
      edge.position.set(side * 0.54, 0.24, 0.16);
      edge.rotation.set(0, side * -0.44, side * 0.12);
      g.add(edge);
      const pod = new T.Mesh(new T.CylinderGeometry(0.08, 0.10, 0.32, 8), dark);
      pod.rotation.x = Math.PI * 0.5;
      pod.position.set(side * 0.26, 0.14, -0.46);
      g.add(pod);
    }
  } else {
    // Overboard: violet hoverboard with metallic center spine & feline cat-ear prow
    const violet = toon(0x7e22ce, grad, 0x6b21a8, 0.35);
    const deck = new T.Mesh(new T.BoxGeometry(0.56, 0.10, 1.56), violet);
    deck.position.set(0, 0.18, 0);
    g.add(deck);
    const spine = new T.Mesh(new T.BoxGeometry(0.18, 0.12, 1.38), silver);
    spine.position.set(0, 0.19, 0);
    g.add(spine);
    const prow = new T.Mesh(new T.ConeGeometry(0.28, 0.44, 4), violet);
    prow.rotation.set(Math.PI * 0.45, Math.PI * 0.25, 0);
    prow.position.set(0, 0.24, 0.88);
    g.add(prow);
    const earGeo = new T.ConeGeometry(0.08, 0.24, 4);
    for (const side of [-1, 1]) {
      const ear = new T.Mesh(earGeo, violet);
      ear.position.set(side * 0.16, 0.35, 0.82);
      ear.rotation.set(0.28, 0, -side * 0.32);
      g.add(ear);
      const eye = new T.Mesh(new T.BoxGeometry(0.07, 0.03, 0.04), glowCyan);
      eye.position.set(side * 0.10, 0.28, 0.94);
      g.add(eye);
      const jet = new T.Mesh(new T.CylinderGeometry(0.11, 0.13, 0.08, 10), glowCyan);
      jet.position.set(side * 0.14, 0.11, -0.36);
      g.add(jet);
    }
  }
  if (scale !== 1.0) g.scale.setScalar(scale);
  return g;
}

function makeHoverDeck(grad,kind) {
  const T=THREE, hover=new T.Group(), vehicles=[];
  if (kind!=null) {
    vehicles[kind]=buildVehicleModel(kind,grad);
    hover.add(vehicles[kind]);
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
function buildWayTower(st, world, rng) {
  const T = window.THREE;
  st.binTex = makeWayTowerTexture();
  const towerGrp = new T.Group();

  // Sleek pearlescent white / silver-grey cylinder + scrolling vertical binary digits
  const towerMat = new T.MeshStandardMaterial({
    map: st.binTex,
    color: 0xffffff,
    emissive: new T.Color(0xd0e8ff),
    emissiveMap: st.binTex,
    emissiveIntensity: 0.42,
    roughness: 0.26,
    metalness: 0.18,
  });
  const towerCol = new T.Mesh(new T.CylinderGeometry(1.88, 2.28, 21.5, 32, 1, false), towerMat);
  towerCol.position.y = 10.75;
  towerCol.castShadow = true;
  towerCol.receiveShadow = true;
  const facade = new T.Group();
  towerGrp.add(facade);
  facade.add(towerCol);

  // Pearlescent upper crown spire
  const crownMat = new T.MeshStandardMaterial({ color: 0xf4f9ff, emissive: 0x99dcff, emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.35 });
  const towerCap = new T.Mesh(new T.CylinderGeometry(0.65, 2.02, 3.0, 24), crownMat);
  towerCap.position.y = 22.8;
  towerCap.castShadow = true;
  facade.add(towerCap);

  // Sculpted glowing entrance alcoves (+Z & -Z)
  const portalMat = new T.MeshBasicMaterial({ color: 0x99f6ff, transparent: true, opacity: 0.78 });
  for (const sz of [-2.12, 2.12]) {
    const door = new T.Mesh(new T.BoxGeometry(1.3, 3.0, 0.16), portalMat);
    door.position.set(0, 1.5, sz);
    facade.add(door);
  }

  // Translucent additive outer aura shell (pulsing crimson for X.A.N.A., ice-cyan/white when neutral/deactivated)
  const initCol = st.mode === 1 ? 0xff1e42 : 0x5ce1ff;
  const auraMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new T.Color(initCol) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalW = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.1);
        float band = 0.55 + 0.45 * sin(vUv.y * 28.0 - uTime * 3.4);
        float vertFade = smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
        float alpha = (0.14 + 0.52 * fres) * (0.65 + 0.35 * band) * vertFade;
        gl_FragColor = vec4(uColor * (0.9 + 0.5 * fres), alpha);
      }
    `,
  });
  const auraMesh = new T.Mesh(new T.CylinderGeometry(2.22, 2.72, 22.0, 32, 1, true), auraMat);
  auraMesh.position.y = 11.0;
  towerGrp.add(auraMesh);

  // Soft skyward light beam extending cleanly into the clouds/dome
  const beamMat = new T.MeshBasicMaterial({
    color: initCol,
    transparent: true,
    opacity: 0.20,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const beamMesh = new T.Mesh(new T.CylinderGeometry(0.42, 1.65, 48.0, 24, 1, true), beamMat);
  beamMesh.position.y = 43.0;
  towerGrp.add(beamMesh);

  // Flat concentric glowing floor halo rings (zero opaque torus hoops!)
  const ringMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new T.Color(initCol) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.0 || r < 0.38) discard;
        float ring1 = exp(-pow((r - 0.88) * 26.0, 2.0));
        float ring2 = exp(-pow((r - 0.68) * 32.0, 2.0));
        float pulse = 0.7 + 0.3 * sin(uTime * 3.0 - r * 10.0);
        float alpha = (ring1 * 0.72 + ring2 * 0.45 + 0.10 * (1.0 - r)) * pulse;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const ringMesh = new T.Mesh(new T.CircleGeometry(5.6, 48), ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.035;
  towerGrp.add(ringMesh);

  // Delicate Lyoko Wire radial conduits on the central plateau converging on the Way Tower
  const radColor = st.sectorInfo?.edge || 0x00f0ff;
  const lineMat = new T.LineBasicMaterial({ color: radColor, transparent: true, opacity: 0.45 });
  for (let c = 0; c < 4; c++) {
    const ang = (c * Math.PI) / 2;
    const pts = [
      new T.Vector3(Math.cos(ang) * 4.8, 0.025, Math.sin(ang) * 4.8),
      new T.Vector3(Math.cos(ang) * 12.2, 0.025, Math.sin(ang) * 12.2),
    ];
    towerGrp.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), lineMat));
  }

  // Concentric ascending binary code rings activated during CODE: LYOKO channeling
  const codeRingGeo = new T.TorusGeometry(2.68, 0.055, 8, 36);
  const codeRingMat = new T.MeshBasicMaterial({
    color: 0xe0faff,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const codeRings = [];
  for (let r = 0; r < 3; r++) {
    const cr = new T.Mesh(codeRingGeo, codeRingMat);
    cr.rotation.x = Math.PI / 2;
    cr.visible = false;
    towerGrp.add(cr);
    codeRings.push(cr);
  }

  world.add(towerGrp);
  st.towerMesh = {
    grp: towerGrp, facade, auraMesh, beamMesh, ringMesh,
    auraMat,
    ringMat,
    beamMat,
    haloMat: auraMat.uniforms.uColor.value, // compatibility alias if needed
    portalMat,
    codeRings,
    codeRingMat,
  };
}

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
    const mini = buildVehicleModel(kind, grad, 0.72);
    mini.rotation.set(0.14, 0.35, 0.08);
    g.add(mini);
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

function pushOutWalls(st, pos, rad, height) {
  for (const c of st.colliders) {
    if (pos.y + height <= c.minY + 0.1 || pos.y >= c.maxY - 0.15) continue;
    const cx = clamp(pos.x, c.minX, c.maxX);
    const cz = clamp(pos.z, c.minZ, c.maxZ);
    const dx = pos.x - cx, dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < rad * rad) {
      const d = Math.sqrt(d2);
      if (d > 1e-4) {
        const push = rad - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
      } else {
        const dl = Math.abs(pos.x - c.minX), dr = Math.abs(c.maxX - pos.x);
        const dt = Math.abs(pos.z - c.minZ), db = Math.abs(c.maxZ - pos.z);
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) pos.x = c.minX - rad;
        else if (m === dr) pos.x = c.maxX + rad;
        else if (m === dt) pos.z = c.minZ - rad;
        else pos.z = c.maxZ + rad;
      }
    }
  }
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
  const sector = (room.biome !== null && room.biome !== undefined) ? room.biome : (room.sector ?? 0);
  const seed = room.seed ?? 1337;
  const players = room.players || [];
  const names = room.names || {};
  const chars = room.o?.chars || room.chars || {};

  box.innerHTML = `<div class="lyoko-room${spec ? " is-spec" : ""}">
    <canvas class="ly-world"></canvas>
    <div class="ly-flash"></div>
    ${GC.bar(
      `${spec ? '<span class="spec-badge">Spectator</span>' : ""}Code Lyoko · ${esc(LY_SECTORS[sector]?.name || "Sector")}`,
      `<button type="button" class="gc-ghost" data-act="${spec ? "unwatch" : "leave"}" data-r="${esc(room.r)}">${spec ? "Leave" : "Leave mission"}</button>`,
      true,
    )}
    <div class="ly-hud">
      <div class="ly-tl">
        <div class="ly-card">
          <div class="ly-wname"><span id="lyWName">—</span><span id="lyModeTag">${mode === 1 ? "CO-OP" : "PVP"}</span></div>
          <div class="ly-lpbar" id="lyLpWrap"><i id="lyLpBar" style="width:100%"></i></div>
          <div class="ly-lptxt"><span>LP <b id="lyLpVal">100</b></span><span id="lyVeh">—</span></div>
          <div class="ly-skill"><span id="lySkillNm">—</span><span id="lySkillCd" class="ready">READY</span></div>
        </div>
      </div>
      <div class="ly-tc">
        <div class="ly-pill" id="lyTopPill">—</div>
        <div class="ly-towerbar${mode === 1 ? " xana" : ""}" id="lyTwrBar"><i id="lyTwrFill" style="width:${mode === 1 ? 100 : 0}%"></i></div>
        <div class="ly-codebar" id="lyCodeBar" hidden>CODE: LYOKO <span id="lyCodePct">0%</span><div><i id="lyCodeFill" style="width:0%"></i></div></div>
      </div>
      <div class="ly-tr">
        <div class="ly-board" id="lyBoard"></div>
        <canvas class="ly-radar" id="lyRadar" width="124" height="124"></canvas>
      </div>
      <div class="ly-cross" id="lyCross" ${spec ? "hidden" : ""}></div>
      <div class="ly-banner" id="lyBanner" hidden></div>
      <div class="ly-keys">${spec
        ? "Drag: Orbit <kbd>1-4</kbd> Follow <kbd>0</kbd> Free Orbit · Scroll/Pinch: Zoom"
        : "<kbd>WASD</kbd> Move <kbd>Space</kbd> Jump <kbd>Click</kbd> Fire <kbd>E</kbd>/<kbd>RMB</kbd> Ability <kbd>F</kbd> Interact <kbd>G</kbd> Dismount <kbd>Space</kbd>/<kbd>Shift</kbd> Fly up/down <kbd>V</kbd> Shoulder"}</div>
    </div>
    ${spec ? `<div class="ly-spec-bar" id="lySpecBar">
      <button type="button" data-cam="-1" aria-pressed="true">Orbit</button>
      ${players.map((a, s) => `<button type="button" data-cam="${s}" aria-pressed="false">${esc(names[a] || `P${s + 1}`)}</button>`).join("")}
      <span class="ly-spec-hint">Read-only 3D view</span>
    </div>` : `<div class="lyoko-touch" id="lyTouch">
      <div class="lt-joy" id="ltJoy"><div class="lt-knob" id="ltKnob"></div></div>
      <div class="lt-look" id="ltLook"></div>
      <div class="lt-btns">
        <button type="button" class="lt-btn lt-code" id="ltCode" hidden>HOLD CODE: LYOKO</button>
        <button type="button" class="lt-btn" id="ltDismount" hidden>Dismount</button>
        <button type="button" class="lt-btn" id="ltCam">CAM</button>
        <button type="button" class="lt-btn" id="ltDown" hidden>Down</button>
        <button type="button" class="lt-btn" id="ltJump">Jump</button>
        <button type="button" class="lt-btn" id="ltSkill">SKILL</button>
        <button type="button" class="lt-btn lt-fire" id="ltFire">FIRE</button>
      </div>
    </div>`}
    <div class="ly-modal" id="lyModal" hidden></div>
  </div>`;
  GC.wire(box);

  const cv = box.querySelector("canvas.ly-world");
  const st = {
    rid: room.r,
    round: rnd,
    room,
    spec,
    meSeat,
    isHost: !spec && room.h === GC.me(),
    mode,
    sector,
    seed,
    box,
    cv,
    dom: {
      roomEl: box.querySelector(".lyoko-room"),
      flash: box.querySelector(".ly-flash"),
      wName: box.querySelector("#lyWName"),
      lpWrap: box.querySelector("#lyLpWrap"),
      lpBar: box.querySelector("#lyLpBar"),
      lpVal: box.querySelector("#lyLpVal"),
      veh: box.querySelector("#lyVeh"),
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
      flyDown: box.querySelector("#ltDown"),
      jump: box.querySelector("#ltJump"),
    },
    warriors: [],
    pickups: [], jumpPads: [], colliders: [], spawnPads: [],
    monsters: [],
    projectiles: [],
    voxels: [],
    wave: 1,
    waveClearTimer: 0,
    towerPct: mode === 1 ? 100 : 0,
    towerOwner: 255,
    towerHold: 0,
    deactivated: false,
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
  LYOKO.state = st;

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
      vehicleT: 0,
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
      scene.add(new T.HemisphereLight(sec.hemiSky, sec.hemiGround, 1.05));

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

      st.renderer = renderer;
      st.scene = scene;
      st.cam = cam;
      st.grad = makeToonGradient();
      st.webgl = true;
      // Load Warriors asynchronously via hybrid .glb -> procedural fallback loader
      st.warriors.forEach((w) => {
        const slug = LY_CHARS[w.charId]?.slug || "odd";
        LYOKO.loadModel(slug, { targetHeight: 1.80 }).then((res) => {
          if (LYOKO.state !== st || !st.scene || !res.root) {
            disposeLyokoObject(res.root);
            return;
          }
          w.model = res;
          res.root.position.set(w.x, w.y, w.z);
          st.scene.add(res.root);
        });
      });
    } catch (e) {
      st.webgl = false;
    }
  }
  st.worldReady=false;
  st.dom.banner.hidden=false;
  st.dom.banner.textContent="Virtualizing sector…";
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
  if (room.results && !st.matchOver) LYOKO.showResults(room.results);
};

function disposeLyokoObject(root, sharedState) {
  const resources = new Set();
  const bitmaps = new Set();
  root?.traverse((obj) => {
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
  window.removeEventListener("resize", onWindowResize);
  window.removeEventListener("blur", onWindowBlur);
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
  st.draggingLook = false;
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
  st.dom.touch.hidden = !!blocked || st.matchOver;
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
    if (st.matchOver) return;
    if (st.spec) {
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
  window.addEventListener("mouseup", () => {
    if (LYOKO.state === st) { st.mouseFire = false; st.draggingLook = false; }
  });
  cv.addEventListener("mousemove", (e) => {
    if (st.matchOver) return;
    if (st.spec) {
      if (!st.draggingLook) return;
      const dx = e.clientX - st.lastMouse.x, dy = e.clientY - st.lastMouse.y;
      st.lastMouse = { x: e.clientX, y: e.clientY };
      st.specYaw -= dx * 0.006;
      st.specPitch = clamp(st.specPitch + dy * 0.005, 0.08, 1.35);
      return;
    }
    if (document.pointerLockElement === cv) {
      const me = st.warriors[st.meSeat];
      if (me) {
        me.yaw -= (e.movementX || 0) * 0.0026;
        me.pitch = clamp(me.pitch - (e.movementY || 0) * 0.0022, -1.25, 1.25);
      }
    } else if (st.draggingLook) {
      const dx = e.clientX - st.lastMouse.x, dy = e.clientY - st.lastMouse.y;
      st.lastMouse = { x: e.clientX, y: e.clientY };
      const me = st.warriors[st.meSeat];
      if (me) {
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
  }
  if (look) {
    look.addEventListener("pointerdown", (e) => {
      e.preventDefault(); st.lookTouch.pid = e.pointerId;
      st.lookTouch.x = e.clientX; st.lookTouch.y = e.clientY;
    });
    look.addEventListener("pointermove", (e) => {
      if (e.pointerId !== st.lookTouch.pid) return;
      const dx = e.clientX - st.lookTouch.x, dy = e.clientY - st.lookTouch.y;
      st.lookTouch.x = e.clientX; st.lookTouch.y = e.clientY;
      const me = st.warriors[st.meSeat];
      if (me) {
        me.yaw -= dx * 0.0075;
        me.pitch = clamp(me.pitch - dy * 0.0055, -1.25, 1.25);
      }
    });
    const endLook = (e) => { if (e.pointerId === st.lookTouch.pid) st.lookTouch.pid = null; };
    look.addEventListener("pointerup", endLook);
    look.addEventListener("pointercancel", endLook);
  }
  const bindHold = (id, key, onDown) => {
    const el = st.box.querySelector(id);
    if (!el) return;
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      st.touchBtns[key] = true;
      el.classList.add("active");
      if (onDown) onDown();
    });
    const end = () => { st.touchBtns[key] = false; el.classList.remove("active"); };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("pointerleave", end);
  };
  bindHold("#ltFire", "fire", () => firePrimary(st));
  bindHold("#ltSkill", "skill", () => triggerAbility(st));
  bindHold("#ltJump", "jump", () => triggerJump(st));
  bindHold("#ltDown", "down", null);
  bindHold("#ltCode", "code", null);
  st.dom.dismount?.addEventListener("click",()=>dismountWarrior(st));
  const camBtn = st.box.querySelector("#ltCam");
  if (camBtn) camBtn.onclick = () => { st.shoulder = -st.shoulder; };
}

function isTouchDevice() {
  return window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches;
}

function setSpecCam(st, s) {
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
  if (!st || st.matchOver) return false;
  const k = e.key.toLowerCase();
  if (st.spec) {
    if (k === "0" || k === "f") { setSpecCam(st, -1); return true; }
    if (["1", "2", "3", "4"].includes(k)) {
      const idx = +k - 1;
      if (idx < st.warriors.length) setSpecCam(st, idx);
      return true;
    }
    return false;
  }
  if (["w", "a", "s", "d", " ", "e", "q", "f", "g", "v", "shift", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
    if (LYOKO.keys.has(k)) return true;
    LYOKO.keys.add(k);
    if (k === " ") triggerJump(st);
    if (k === "e" || k === "q") triggerAbility(st);
    if (k === "g") dismountWarrior(st);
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

function dismountWarrior(st) {
  const w=st.warriors[st.meSeat];
  if (!w || !w.vehicleT) return;
  w.vehicleT=0;
  for(const p of st.pickups) {
    if (p.kind===w.vehicleKind && Math.hypot(w.x-p.x,w.z-p.z)<2) p.cd=Math.max(p.cd,2.5);
  }
}

function triggerJump(st) {
  const me = st.warriors[st.meSeat];
  if (!me || !me.alive) return;
  if (me.grounded || (me.charId === 1 && me.abilityT > 0)) {
    me.vy = me.charId === 1 && me.abilityT > 0 ? 7.8 : 9.4;
    me.grounded = false;
  }
}

function firePrimary(st) {
  const me = st.warriors[st.meSeat];
  if (!st.worldReady || !me || !me.alive || me.inTower || me.fireCd > 0 || (me.charId===4 && me.abilityT>0)) return;
  const cd = LY_CHARS[me.charId] || LY_CHARS[0];
  if (me.charId===2 && st.projectiles.filter(p=>p.ownerSeat===me.seat && p.kind===2 && !p.isMon).length>=2) return;
  me.fireCd = cd.rof;
  me.attackT = 0.25;
  lyPlaySfx("fire");

  performPrimary(st,me,me.yaw,me.pitch);
  queueEv(st, { k: "fire", a: me.yaw, b: me.pitch, c: 0, by: me.seat, tgt: 255, v1: me.charId, v2: 0 });
}

function triggerAbility(st) {
  const me = st.warriors[st.meSeat];
  if (!st.worldReady || !me || !me.alive || me.inTower) return;
  if (me.charId===1 && me.abilityT>0) { me.abilityT=0; return; }
  if (me.cooldown>0) return;
  const target=me.charId===2?telekinesisTarget(st,me):null;
  if (me.charId===2 && !target) return;
  const cd = LY_CHARS[me.charId] || LY_CHARS[0];
  if (me.charId===3 || me.charId===4) me.vehicleT=0;
  me.cooldown = cd.cd;
  lyPlaySfx("ability");

  if (me.charId === 0) { // Odd Energy Shield
    me.shieldT = 3.0;
    me.abilityT = 3.0;
  } else if (me.charId === 1) { // Aelita Angel Wings
    me.abilityT = 7;
    me.grounded=false;
    me.vy=5;
  } else if (me.charId === 2) {
    me.abilityT=1.32;
    liftTarget(target,me.yaw);
    if (st.mode===1) damageMonster(st,target,18,false,me.seat);
  } else if (me.charId === 3) { // Ulrich Super Sprint
    me.abilityT = 3.2;
  } else { // William Super Smoke Dash
    me.abilityT = 1.6;
    me.shieldT = me.abilityT;
    me.vx += -Math.sin(me.yaw) * 18;
    me.vz += -Math.cos(me.yaw) * 18;
  }
  spawnAbilityVfx(st, me.charId, me.x, me.y, me.z, me.yaw);
  queueEv(st, { k: "ability", a: me.x, b: me.y, c: me.z, by: me.seat, tgt: target ? (st.mode===1 ? target.id & 255 : target.seat) : 255, v1: me.charId, v2: 1 });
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

function spawnProjectile(st, ownerSeat, kind, x, y, z, vx, vy, vz, dmg, life, rad, isMon = false, monType = -1) {
  let mesh = null;
  let spinY = 0;
  const bank = ensureVfxBank(st);
  if (bank) {
    const T = window.THREE;
    const cols = [0xc084fc, 0xff5fa2, 0xf43f5e, 0x38bdf8, 0x60a5fa];
    const col = isMon ? 0xff1e42 : (cols[kind] || 0x00e5ff);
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
    mesh = new T.Mesh(geo, mat);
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
  const projectile={ ownerSeat, kind, isMon, monType, spinY, x, y, z, vx, vy, vz, dmg, life, rad, mesh };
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
  return m.y - (m.type === 2 ? def.h / 2 : def.yOff);
}

function spawnMonstersForWave(st, wave) {
  for (const m of st.monsters) removeMonsterModel(st, m);
  st.monsters = [];
  if (st.mode !== 1) return;

  const layouts = {
    1: [0, 0, 0, 1],
    2: [0, 0, 1, 1, 2],
    3: [0, 0, 1, 1, 2, 2],
    4: [1, 1, 2, 2, 3],
    5: [0, 0, 1, 1, 2, 2, 3, 3],
  };
  const list = layouts[clamp(wave, 1, 5)] || layouts[1];
  const rng = mulberry32(st.seed + wave * 997);

  list.forEach((mtype, idx) => {
    const def = LY_MON_DEFS[mtype];
    let mx, mz;
    if (st.monSpawns && st.monSpawns.length && mtype !== 2) {
      const pt = st.monSpawns[idx % st.monSpawns.length];
      mx = pt[0];
      mz = pt[1];
    } else {
      const ang = (idx / list.length) * Math.PI * 2 + rng() * 0.4;
      const dist = 18 + (idx % 2) * 4;
      mx = Math.cos(ang) * dist;
      mz = Math.sin(ang) * dist;
    }
    const floor = groundHeightAt(st, mx, Infinity, mz, def.r, true);
    if (floor === null && mtype !== 2) { mx = 0; mz = 8.5 * (idx % 2 ? 1 : -1); }
    const startFloor = groundHeightAt(st, mx, Infinity, mz, def.r, true) ?? 0;
    const mon = {
      id: wave * 16 + idx,
      type: mtype,
      x: mx,
      y: def.yOff + startFloor,
      z: mz,
      yaw: Math.atan2(-mx, -mz),
      hp: def.hp,
      maxHp: def.hp,
      alive: true,
      fireCd: 1.0 + (idx * 0.35),
      mesh: null,
      model: null,
    };
    st.monsters.push(mon);
    if (st.scene) {
      LYOKO.loadModel(def.slug, { targetHeight: def.h }).then((res) => {
        if (LYOKO.state !== st || !st.scene || !res.root || !mon.alive || !st.monsters.includes(mon)) {
          disposeLyokoObject(res.root, st);
          return;
        }
        mon.model = res;
        mon.mesh = res.root;
        res.root.position.set(mon.x, res.source === "glb" ? monsterFeetY(mon) : mon.y, mon.z);
        st.scene.add(res.root);
      });
    }
  });
}

function damageMonster(st, m, baseDmg, isCrit, bySeat) {
  if (!m || !m.alive) return;
  const dmg = isCrit ? Math.round(baseDmg * 2.0) : baseDmg;
  m.hp = Math.max(0, m.hp - dmg);
  const w = st.warriors[bySeat];
  if (w) {
    w.score += isCrit ? 12 : 6;
    if (m.hp === 0) {
      w.score += (LY_MON_DEFS[m.type]?.pts || 25) + (isCrit ? 15 : 0);
      w.kills += 1;
      st.teamScore += 25;
    }
  }
  if (m.hp === 0) {
    m.alive = false;
    spawnVoxelBurst(st, m.x, m.y, m.z, 0xff1e42, 16);
    removeMonsterModel(st, m);
  }
  if (bySeat === st.meSeat) {
    queueEv(st, { k: "mon_hit", a: m.x, b: m.y, c: m.z, by: bySeat, tgt: m.id & 255, v1: dmg, v2: isCrit ? 1 : 0 });
  }
}

// ------------------------------------------------------------------ Fixed Physics & Frame Step
function stepFrame(st, now) {
  const rawDt = (now - st.lastFrame) / 1000;
  st.lastFrame = now;
  const dt = clamp(rawDt, 0.001, 0.05);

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

  if (!st.worldReady) return;
  st.elapsed += dt;
  if (st.binTex) st.binTex.offset.y -= dt * 0.36;
  if (st.skyMat) st.skyMat.uniforms.uTime.value = st.elapsed;
  if (st.seaMat) st.seaMat.uniforms.uTime.value = st.elapsed;
  if (st.towerMesh?.auraMat) st.towerMesh.auraMat.uniforms.uTime.value = st.elapsed;
  if (st.towerMesh?.ringMat) st.towerMesh.ringMat.uniforms.uTime.value = st.elapsed;

  // Sub-step active player physics at <= 1/60 s
  if (!st.spec && !st.matchOver && st.meSeat !== null) {
    stepLocalPlayer(st, dt);
  }
  interpolateRemotes(st, dt);
  stepProjectiles(st, dt);
  stepCoopMonsters(st, dt);
  stepModeRules(st, dt);
  stepVisuals(st, dt);
  updateCamera(st, dt);
  updateHud(st);
  drawRadar(st);

  if (st.renderer && st.scene && st.cam) {
    st.renderer.render(st.scene, st.cam);
  } else {
    draw2DFallback(st);
  }

  // Post local state at ~20 Hz (hub broadcasts 34B DGRAM on TD-CDMA cycle)
  if (!st.spec && st.meSeat !== null && !st.matchOver && now - st.lastPost >= 50) {
    st.lastPost = now;
    postLocalState(st);
  }
}

function stepLocalPlayer(st, dt) {
  const me = st.warriors[st.meSeat];
  if (!me) return;

  if (me.fireCd > 0) me.fireCd = Math.max(0, me.fireCd - dt);
  if (me.cooldown > 0) me.cooldown = Math.max(0, me.cooldown - dt);
  if (me.shieldT > 0) me.shieldT = Math.max(0, me.shieldT - dt);
  if (me.abilityT > 0) me.abilityT = Math.max(0, me.abilityT - dt);
  if (me.attackT > 0) me.attackT = Math.max(0, me.attackT - dt);


  if (!me.alive) {
    me.respawnT -= dt;
    if (me.respawnT <= 0) {
      const pad = st.spawnPads[me.seat % Math.max(1, st.spawnPads.length)] || { x: 0, y: 0.2, z: 10, yaw: Math.PI };
      me.x = pad.x; me.y = pad.y + 0.5; me.z = pad.z;
      me.vx = 0; me.vy = 0; me.vz = 0;
      me.pitch = pad.pitch ?? me.pitch;
      me.yaw = pad.yaw || 0; me.hp = 100; me.alive = true;
    }
    me.flags = (me.alive ? FLAG_ALIVE : 0);
    return;
  }

  if (advanceLevitation(me,dt)) return;
  if (me.liftTo != null) {
    const delta=me.liftTo-me.y;
    me.vy=Math.sign(delta)*12;
    me.y+=Math.sign(delta)*Math.min(Math.abs(delta),dt*12);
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
  const inMag = Math.hypot(inF, inR);
  if (inMag > 1) { inF /= inMag; inR /= inMag; }

  const cd = LY_CHARS[me.charId] || LY_CHARS[0];
  let topSpd = cd.speed;
  if (me.vehicleT > 0) topSpd *= 1.55;
  if (me.charId === 3 && me.abilityT > 0) topSpd *= 2.05; // Ulrich Super Sprint

  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  const rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  const smoke=me.charId===4 && me.abilityT>0;
  const flight=(me.charId===1 && me.abilityT>0) || me.vehicleT>0;
  if (smoke) { topSpd=22; if (inMag<.1) inF=1; }
  const tx = (fx * inF + rx * inR) * topSpd;
  const tz = (fz * inF + rz * inR) * topSpd;

  const fric = st.sectorInfo?.friction ?? 0.86;
  const accel = me.grounded ? clamp((1 - fric) * 45 + 3.0, 2.2, 16) : 5.5;
  me.vx = lerp(me.vx, tx, clamp(accel * dt, 0, 1));
  me.vz = lerp(me.vz, tz, clamp(accel * dt, 0, 1));

  if (flight || smoke) {
    const climb=(keys.has(" ") || st.touchBtns.jump)?1:(keys.has("shift") || st.touchBtns.down)?-1:Math.sin(me.pitch)*Math.min(1,Math.abs(inF));
    me.vy=lerp(me.vy,climb*(smoke?12:8),Math.min(1,dt*7));
    if (me.y>Math.min(190,(st.towerY||0)+75) && me.vy>0) me.vy=0;
  } else me.vy-=22*dt;
  const previousY=me.y;
  if (st.terrain && !me.inTower) {
    const from={x:me.x,y:me.y+.85,z:me.z};
    const dx=me.vx*dt,dz=me.vz*dt,len=Math.hypot(dx,dz);
    if (len>.001) {
      const reach=1+.32/len;
      const check=(x,z)=>sectorWallHit(st.terrain,from,{x:from.x+x*reach,y:from.y,z:from.z+z*reach});
      if(check(dx,dz)<1) {
        if(check(dx,0)===1) me.vz=0;
        else if(check(0,dz)===1) me.vx=0;
        else me.vx=me.vz=0;
      }
    }
  }

  me.x = clamp(me.x + me.vx*dt,-320,320);
  me.y += me.vy * dt;
  me.z = clamp(me.z + me.vz*dt,-320,320);

  if (me.inTower) {
    const r=Math.hypot(me.x,me.z);
    if (r>6.25) { me.x*=6.25/r; me.z*=6.25/r; }
  } else pushOutWalls(st, me, 0.45, 1.75);

  const gY = me.inTower ? LY_INTERIOR_Y+(previousY>=LY_INTERIOR_Y+LY_LIFT_HEIGHT-.5?LY_LIFT_HEIGHT:0) : groundHeightAt(st, me.x, Math.max(previousY,me.y), me.z, 0.42);
  if (gY !== null && me.y <= gY + 0.08 && me.vy <= 0.5) {
    me.y = gY;
    me.vy = 0;
    me.grounded = true;
  } else {
    me.grounded = false;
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
    if (pk.cd > 0) { pk.cd = Math.max(0, pk.cd - dt); continue; }
    if (pk.kind!==3 && (me.vehicleT>0 || OWN_VEHICLE[me.charId]!==pk.kind)) continue;
    if (Math.hypot(me.x - pk.x, me.z - pk.z) < 1.8 && Math.abs(me.y - pk.y) < 1.8) {
      pk.cd = 14.0;
      if (pk.kind === 3) {
        me.hp = Math.min(100, me.hp + 40);
      } else {
        me.vehicleT = 1;
        me.vehicleKind = pk.kind;
      }
      lyPlaySfx("pickup");
      queueEv(st, { k: "pickup", a: pk.x, b: pk.y, c: pk.z, by: me.seat, tgt: 255, v1: pk.id, v2: pk.kind });
    }
  }

  // Digital Sea instant devirtualization below y_kill
  if (me.y < (st.killY ?? Y_KILL)) {
    devirtualizeWarrior(st, me, 254);
  }

  me.flags = (me.alive ? FLAG_ALIVE : 0)
    | (me.grounded ? FLAG_GROUNDED : 0)
    | (me.vehicleT > 0 ? FLAG_VEHICLE : 0)
    | (me.shieldT > 0 ? FLAG_SHIELD : 0)
    | (me.abilityT > 0 ? FLAG_ABILITY : 0)
    | (me.attackT > 0 ? FLAG_ATTACK : 0)
    | (me.inTower ? FLAG_INTERIOR : 0)
    | (st.towerHold > 0 ? FLAG_TOWER : 0);
}

function devirtualizeWarrior(st, victim, killerSeat) {
  if (!victim.alive) return;
  victim.inTower=false; victim.liftTo=null; victim.levitation=null;
  victim.vehicleT=victim.abilityT=victim.shieldT=0;
  victim.hp = 0;
  victim.alive = false;
  victim.deaths += 1;
  victim.respawnT = 3.0;
  spawnVoxelBurst(st, victim.x, Math.max(-4, victim.y), victim.z, LY_CHARS[victim.charId]?.color || 0x00e5ff, 22);
  if (victim.seat === st.meSeat) {
    queueEv(st, { k: "devirt", a: victim.x, b: victim.y, c: victim.z, by: killerSeat, tgt: victim.seat, v1: 0, v2: 0 });
  }
}

function hurtLocalWarrior(st, dmg, attackerSeat, projectile) {
  const me = st.warriors[st.meSeat];
  if (!me || !me.alive || st.matchOver) return;
  if (me.inTower || (me.charId===4 && me.shieldT>0)) return;
  if (me.charId===0 && me.shieldT>0 && projectile) {
    const incoming=Math.hypot(projectile.vx,projectile.vz);
    if (incoming>0 && (Math.sin(me.yaw)*projectile.vx+Math.cos(me.yaw)*projectile.vz)/incoming>.3) return;
  }
  me.hp = Math.max(0, me.hp - dmg);
  st.dom.cross?.classList.add("hit");
  setTimeout(() => st.dom.cross?.classList.remove("hit"), 120);
  lyPlaySfx("hit");
  if (me.hp === 0) {
    devirtualizeWarrior(st, me, attackerSeat);
  } else if (attackerSeat === 254) {
    queueEv(st, { k: "player_hurt", a: me.x, b: me.y, c: me.z, by: 254, tgt: me.seat, v1: dmg, v2: 0 });
  } else {
    queueEv(st, { k: "hit", a: me.x, b: me.y, c: me.z, by: attackerSeat, tgt: me.seat, v1: dmg, v2: 0 });
  }
}

function interpolateRemotes(st, dt) {
  for (const w of st.warriors) {
    if (!st.spec && w.seat === st.meSeat) continue;
    const r = w.remote;
    if (!r) continue;
    const inside=!!(r.flags & FLAG_INTERIOR);
    const t = inside!==!!w.inTower || Math.hypot(r.x-w.x,r.z-w.z)>12 ? 1 : clamp(dt * 12, 0, 1);
    w.inTower=inside;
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
    w.vehicleT = (r.flags & FLAG_VEHICLE) && w.vehicleKind != null ? 1 : 0;
    w.shieldT = (r.flags & FLAG_SHIELD) ? 1 : 0;
    w.abilityT = (r.flags & FLAG_ABILITY) ? 1 : 0;
    w.score = r.score;
    w.kills = r.kills;
    w.deaths = r.deaths;
  }
}

function stepProjectiles(st, dt) {
  const me = !st.spec ? st.warriors[st.meSeat] : null;
  for (let i = st.projectiles.length - 1; i >= 0; i--) {
    const p = st.projectiles[i];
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
      p.mesh.visible=!st.warriors[st.spec?st.specFollow:st.meSeat]?.inTower;
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.spinY) p.mesh.rotation.y += p.spinY * dt;
    }

    let hit = p.life <= 0;
    let impacted = false;
    // Check monster hits (when projectile belongs to a Warrior)
    if (!hit && !p.isMon && st.mode === 1) {
      for (const m of st.monsters) {
        if (!m.alive || p.struck?.has(m.id)) continue;
        const def = LY_MON_DEFS[m.type];
        const centerY = monsterFeetY(m) + def.h * 0.50;
        const dist = Math.hypot(p.x - m.x, p.y - centerY, p.z - m.z);
        if (dist <= def.r + p.rad) {
          if (p.kind===2) {p.struck.add(m.id);p.life=Math.min(p.life,.79);}
          else hit=true;
          impacted = true;
          if (p.ownerSeat === st.meSeat) {
            const toHitX = p.x - m.x, toHitZ = p.z - m.z;
            const fwdX = Math.sin(m.yaw), fwdZ = Math.cos(m.yaw);
            const dot = toHitX * fwdX + toHitZ * fwdZ;
            const crit = dot > 0 || p.y > centerY + def.r * 0.25;
            damageMonster(st, m, p.dmg, crit, p.ownerSeat);
          }
          break;
        }
      }
    }

    // Victim-decided PvP or Monster hit against local player
    if (!hit && me && me.alive && p.ownerSeat !== st.meSeat) {
      if (p.isMon || st.mode === 0) {
        const d = Math.hypot(p.x - me.x, p.y - (me.y + 0.9), p.z - me.z);
        if (d <= p.rad + 0.55 && !p.struck?.has("player"+me.seat)) {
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
  if (st.mode !== 1 || st.matchOver || st.deactivated) return;
  let aliveCount = 0;
  for (const m of st.monsters) {
    if (!m.alive) continue;
    aliveCount++;
    if (advanceLevitation(m,dt)) continue;
    const def = LY_MON_DEFS[m.type];
    // Deterministic target: closest alive Warrior if within 16m, else central Way Tower (0, 0)
    let tx = 0, tz = 0, tDist = Math.hypot(m.x, m.z);
    for (const w of st.warriors) {
      if (!w.alive || w.inTower) continue;
      const wd = Math.hypot(w.x - m.x, w.z - m.z);
      if (wd < 16 && wd < tDist + 4) {
        tx = w.x; tz = w.z; tDist = wd;
      }
    }
    const dx = tx - m.x, dz = tz - m.z;
    const dist = Math.hypot(dx, dz);
    const goalYaw = Math.atan2(dx, dz);
    m.yaw = goalYaw;
    if (dist > (m.type === 1 ? 6.5 : 4.2)) {
      const stepLen = def.spd * dt;
      if (m.type === 2) {
        m.x += (dx / dist) * stepLen;
        m.z += (dz / dist) * stepLen;
      } else {
        // Keep ground monsters on valid islands/ramps; steer along connecting bridges if ahead is a chasm.
        const probes = [0, 0.55, -0.55, 1.05, -1.05, 1.48, -1.48];
        for (const off of probes) {
          const a = goalYaw + off;
          const sx = m.x + Math.sin(a) * stepLen, sz = m.z + Math.cos(a) * stepLen;
          const aheadX = m.x + Math.sin(a) * Math.max(0.85, stepLen), aheadZ = m.z + Math.cos(a) * Math.max(0.85, stepLen);
          if (groundHeightAt(st, aheadX, m.y + 1.35, aheadZ, def.r * 0.5, true) !== null) {
            m.x = sx; m.z = sz; m.yaw = a; break;
          }
        }
      }
    }
    const floor = groundHeightAt(st, m.x, m.type === 2 ? Infinity : (m.y + 1.35), m.z, def.r, true);
    if (m.type === 2) {
      m.y = (floor ?? 0) + def.yOff + Math.sin(st.elapsed * 3 + m.id) * 0.45;
    } else if (floor !== null) {
      m.y = lerp(m.y, floor + def.yOff, Math.min(1, dt * 18));
    }
    if (Math.hypot(m.x, m.z) < 5.6 && (st.isHost || st.warriors.length === 1)) {
      st.towerPct = Math.max(0, st.towerPct - dt * 1.4);
    }
    m.fireCd -= dt;
    if (m.fireCd <= 0) {
      m.fireCd = def.rof;
      // Fire at nearest alive Warrior within range
      let targetW = null, bestD = 22;
      for (const w of st.warriors) {
        if (!w.alive || w.inTower) continue;
        const d = Math.hypot(w.x - m.x, w.z - m.z);
        if (d < bestD) { bestD = d; targetW = w; }
      }
      if (targetW) {
        const muzzleY = monsterFeetY(m) + def.h * 0.6;
        const vx = targetW.x - m.x, vy = (targetW.y + 0.9) - muzzleY, vz = targetW.z - m.z;
        const n = Math.max(0.1, Math.hypot(vx, vy, vz));
        spawnProjectile(st, 254, 4, m.x, muzzleY, m.z, (vx / n) * 18, (vy / n) * 18, (vz / n) * 18, def.dmg, 1.5, m.type === 3 ? 0.95 : 0.55, true, m.type);
      }
    }
  }

  // Wave progression (host authoritative; solo co-op is host)
  if ((st.isHost || st.spec === false && st.warriors.length === 1) && aliveCount === 0 && !st.deactivated) {
    if (st.wave < 5) {
      st.waveClearTimer += dt;
      if (st.waveClearTimer >= 2.2) {
        st.waveClearTimer = 0;
        st.wave += 1;
        spawnMonstersForWave(st, st.wave);
      }
    }
  }
}

function stepModeRules(st, dt) {
  if (st.matchOver) return;
  const me = !st.spec ? st.warriors[st.meSeat] : null;
  const aliveMons = st.monsters.filter((m) => m.alive).length;

  st.actionHint=handleTowerInteraction(st,me);
  if (st.mode === 0) { // PvP + Tower Control
    if (me?.alive && st.interaction==="terminal" && st.interactionHeld) {
      if (st.towerOwner !== me.seat) {
        st.towerOwner = me.seat;
        lyPlaySfx("tower");
        queueEv(st, { k: "tower_flip", a: 0, b: 0, c: 0, by: me.seat, tgt: 255, v1: 100, v2: 0 });
      }
      st.towerPct = 100;
    }
    if (st.towerOwner < st.warriors.length && st.warriors[st.towerOwner]) {
      st.warriors[st.towerOwner].score += 3.0 * dt;
    }
    if (st.isHost) {
      const top = [...st.warriors].sort((a, b) => b.score - a.score)[0];
      if ((top && top.score >= PVP_TARGET_SCORE) || st.elapsed >= PVP_MAX_TIME_S) {
        finishMatch(st, top ? top.name : "Draw", top && top.score >= PVP_TARGET_SCORE ? "Target score reached" : "Time limit reached");
      }
    }
  } else { // Co-op: Way Tower Deactivation ("Code: Lyoko") & X.A.N.A. failure
    const canDeactivate = !st.deactivated && (st.wave >= 5 && aliveMons === 0 || (st.wave >= 4 && aliveMons <= 1));
    const holdingCode=st.interaction==="terminal" && st.interactionHeld && canUseTowerTerminal(st,me);
    if (canDeactivate && holdingCode) {
      st.towerHold = Math.min(3.0, st.towerHold + dt);
      if (st.towerHold >= 3.0 && !st.deactivated) {
        triggerCodeLyoko(st, st.meSeat);
      }
    } else {
      st.towerHold = Math.max(0, st.towerHold - dt * 1.5);
    }
    if (st.isHost && st.towerPct <= 0 && !st.deactivated) {
      finishMatch(st, "X.A.N.A.", "Way Tower corrupted by X.A.N.A.");
    }
  }
}

function triggerCodeLyoko(st, bySeat) {
  if (st.deactivated) return;
  st.deactivated = true;
  st.towerPct = 100;
  lyPlaySfx("win");
  st.dom.flash?.classList.add("on");
  setTimeout(() => st.dom.flash?.classList.remove("on"), 950);
  if (bySeat === st.meSeat) {
    queueEv(st, { k: "tower_deact", a: 0, b: 0, c: 0, by: bySeat, tgt: 255, v1: st.wave, v2: 0 });
  }
  if (st.isHost) {
    setTimeout(() => {
      if (LYOKO.state === st && !st.matchOver) {
        finishMatch(st, "Lyoko Warriors", "CODE: LYOKO — Return to the Past!");
      }
    }, 900);
  }
}

function finishMatch(st, winner, reason) {
  if (st.matchOver) return;
  st.matchOver = true;
  const res = {
    winner,
    reason,
    wave: st.wave,
    res: [...st.warriors]
      .sort((a, b) => b.score - a.score)
      .map((w) => ({
        s: w.seat, a: w.addr, name: w.name, char_id: w.charId,
        score: Math.round(w.score), kills: w.kills, deaths: w.deaths,
      })),
  };
  LYOKO.showResults(res);
  if (st.isHost) {
    postLocalState(st, res);
  }
}

LYOKO.showResults = function (res) {
  const st = LYOKO.state;
  if (!st || !st.dom.modal) return;
  st.matchOver = true;
  LYOKO.syncTouchOverlay();
  if (document.pointerLockElement === st.cv && document.exitPointerLock) {
    try { document.exitPointerLock(); } catch (e) {}
  }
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
    <h3>${esc(res.winner || "Mission Complete")}</h3>
    <p class="sub">${esc(res.reason || "")}</p>
    <table><thead><tr><th>Warrior</th><th>K / D</th><th>Score</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="acts">${acts}</div>
  </div>`;
  st.dom.modal.hidden = false;
  GC.wire(st.dom.modal);
};

// ------------------------------------------------------------------ Visual Animation & Camera
function stepVisuals(st, dt) {
  const focus=st.warriors[st.spec?st.specFollow:st.meSeat];
  const interior=!!focus?.inTower;
  if (st.exterior) st.exterior.visible=!interior;
  if (st.interior) st.interior.visible=interior;
  if (st.scene?.fog && st.exterior) st.scene.fog.density=interior?.008:st.sectorInfo.fogDensity*.4;
  if (st.carthageCore) st.carthageCore.rotation.y+=dt*.32;
  if (interior && st.panelData) st.panelData.offset.y=(st.panelData.offset.y+dt*.09)%1;
  // Update pickup spinners
  for (const pk of st.pickups) {
    if (!pk.mesh) continue;
    pk.mesh.visible = pk.cd <= 0;
    pk.mesh.rotation.y += dt * 1.8;
    pk.mesh.position.y = pk.y + 0.9 + Math.sin(st.elapsed * 3.0 + pk.id) * 0.18;
  }

  // Way Tower state color (additive outer aura, floor concentric halo rings, sky beam, portal)
  if (st.towerMesh) {
    let col = 0x5ce1ff;
    if (st.deactivated) col = 0xffffff;
    else if (st.mode === 1) col = 0xff1e42;
    else if (st.towerOwner < st.warriors.length) col = LY_CHARS[st.warriors[st.towerOwner]?.charId || 0]?.color || 0x00f0ff;
    const tw = st.towerMesh;
    tw.auraMat.uniforms.uColor.value.setHex(col);
    tw.ringMat.uniforms.uColor.value.setHex(col);
    tw.beamMat.color.setHex(col);
    tw.beamMat.opacity = (tw.facade.visible ? 0.16 : 0.07) + 0.04 * Math.sin(st.elapsed * 3.0);
    tw.portalMat.color.setHex(col);
    if (tw.codeRings) {
      const ch = st.deactivated ? 1.0 : (st.towerHold > 0 ? clamp(st.towerHold / 3.0, 0.05, 1) : 0);
      tw.codeRingMat.opacity = st.deactivated ? 0.85 : (ch > 0 ? 0.52 + 0.32 * ch : 0);
      tw.codeRingMat.color.setHex(st.deactivated ? 0xffffff : 0x99f6ff);
      tw.codeRings.forEach((cr, idx) => {
        cr.visible = ch > 0;
        if (!cr.visible) return;
        const cyc = ((st.elapsed * 0.72 + idx / 3) % 1);
        cr.position.y = 0.8 + cyc * (18.5 * Math.max(0.25, ch));
        cr.scale.setScalar(1.0 + 0.24 * Math.sin(cyc * Math.PI));
      });
    }
  }

  // Warriors (embedded GLB animation playback + upgraded anime procedural rigs)
  for (const w of st.warriors) {
    const mod = w.model;
    if (!mod || !mod.root) continue;
    mod.root.visible = w.alive && !!w.inTower===interior;
    if (!w.alive) continue;
    mod.root.position.set(w.x, w.y, w.z);
    const spd=Math.hypot(w.vx,w.vz);
    const aiming=w.attackT>0 || (w.charId===0 && w.shieldT>0);
    const target=aiming?w.yaw+Math.PI:spd>.38?Math.atan2(w.vx,w.vz):(w.facing??w.yaw+Math.PI);
    const previousFacing=w.facing??target;
    w.facing=lerpAngle(previousFacing,target,1-Math.exp(-dt*(aiming?17:12)));
    mod.root.rotation.y=w.facing;
    const vk=OWN_VEHICLE[w.charId], mounted=vk!=null && w.vehicleT>0;
    const turn=Math.atan2(Math.sin(w.facing-previousFacing),Math.cos(w.facing-previousFacing));
    const bank=mounted && spd>1 ? clamp(-turn/Math.max(.001,dt)*.095,-.23,.23) : 0;
    mod.root.rotation.z=lerp(mod.root.rotation.z,bank,1-Math.exp(-7*dt));
    const smoke=w.charId===4 && w.abilityT>0;
    if (mod.rider) mod.rider.children[0].visible=!smoke;
    if (mod.rig?.body) mod.rig.body.visible=!smoke;
    if (mod.mixer && mod.actions) {
      const want = mounted ? "ride" : w.attackT > 0 ? "attack" : (!w.grounded ? "jump" : (spd > 0.6 ? "run" : "idle"));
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
      const swing = !mounted && spd > 0.6 && w.grounded ? Math.sin(st.elapsed * 12) * 0.55 : 0;
      r.legL.rotation.x = mounted ? (vk === 1 ? -0.45 : -0.22) : swing;
      r.legR.rotation.x = mounted ? (vk === 1 ? -0.45 : 0.16) : -swing;
      r.armL.rotation.x = mounted ? (vk === 1 ? -0.75 : -0.25) : -swing * 0.7;
      r.armR.rotation.x = w.attackT > 0 ? -1.4 : (mounted ? (vk === 1 ? -0.75 : 0.15) : swing * 0.7);
      r.shield.visible = w.shieldT > 0;
      if (r.shield.visible && w.charId === 4) r.shield.rotation.y += dt * 4.2;
      r.hover.visible = mounted;
      if (r.hover.userData?.vehicles) {
        r.hover.userData.vehicles.forEach((vm, idx) => { vm.visible = idx === vk; });
      }
      r.body.position.y = mounted ? (vk===4?.72:vk===1?-.10:vk===2?.04:.22) : 0;
      r.body.rotation.y = mounted && vk === 0 ? .97 : 0;
      r.body.rotation.x = mounted ? (vk === 2 ? 0.24 : vk === 1 ? 0.14 : 0) : 0;
    }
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
    if (mod.hover) {
      mod.hover.visible = mounted;
      if (mod.hover.userData?.vehicles) {
        mod.hover.userData.vehicles.forEach((vm, idx) => { vm.visible = idx === vk; });
      }
      if (mod.rider) {
        mod.rider.position.y = mounted ? (vk===4?.72:vk===1?-.10:vk===2?.04:.22) : 0;
        mod.rider.rotation.y = mounted && vk === 0 ? .97 : 0;
        mod.rider.rotation.x = mounted ? (vk === 2 ? 0.24 : vk === 1 ? 0.14 : 0) : 0;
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
    if (m.model?.roller) m.model.roller.rotation.x += distance / (LY_MON_DEFS[m.type].h * 0.5);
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

function updateCamera(st) {
  if (!st.cam) return;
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
  const dist = 5.35;
  const side = 0.72 * st.shoulder;
  const desired = {
    x: pivot.x - aimX * dist + rx * side,
    y: pivot.y - aimY * dist * 0.55 + 0.44,
    z: pivot.z - aimZ * dist + rz * side,
  };
  let safe=clampCamRay(st,pivot,desired);
  if (st.terrain && !me.inTower) {
    const hit=sectorWallHit(st.terrain,pivot,safe);
    if(hit<1) {
      const f=Math.max(.05,hit-.045);
      safe={x:lerp(pivot.x,safe.x,f),y:lerp(pivot.y,safe.y,f),z:lerp(pivot.z,safe.z,f)};
    }
  }
  if (me.inTower && Math.hypot(safe.x,safe.z)>8.5) {
    const f=8.5/Math.hypot(safe.x,safe.z); safe={x:safe.x*f,y:safe.y,z:safe.z*f};
  }
  st.cam.position.set(safe.x, safe.y, safe.z);
  st.cam.lookAt(me.x + aimX * 26, (me.y + 1.32) + aimY * 26, me.z + aimZ * 26);
  finishSky();
}

// ------------------------------------------------------------------ HUD, Radar & 2D Fallback
function updateHud(st) {
  const focusW = st.spec
    ? (st.warriors[Math.max(0, st.specFollow)] || st.warriors[0])
    : st.warriors[st.meSeat];
  if (focusW) {
    const cd = LY_CHARS[focusW.charId] || LY_CHARS[0];
    st.dom.wName.textContent = st.spec ? `${focusW.name} (${cd.name})` : cd.name;
    st.dom.lpBar.style.width = `${clamp(focusW.hp, 0, 100)}%`;
    st.dom.lpVal.textContent = Math.round(focusW.hp);
    st.dom.lpWrap.classList.toggle("low", focusW.hp <= 25);
    const canFly = focusW.vehicleT>0 || ([1,4].includes(focusW.charId) && focusW.abilityT>0);
    if (st.dom.flyDown) st.dom.flyDown.hidden=!canFly;
    if (st.dom.jump) st.dom.jump.textContent=canFly ? "Up" : "Jump";
    if (st.dom.dismount) st.dom.dismount.hidden=!focusW.vehicleT;
    const vehLabel = (LY_PICKUPS[focusW.vehicleKind] || "").toUpperCase()+" ACTIVE";
    st.dom.veh.textContent = focusW.vehicleT > 0 ? vehLabel : (!focusW.alive ? "DEVIRTUALIZED" : focusW.grounded ? "GROUNDED" : "AIRBORNE");
    st.dom.skillNm.textContent = cd.skill;
    if (focusW.cooldown > 0) {
      st.dom.skillCd.textContent = `${focusW.cooldown.toFixed(1)}s`;
      st.dom.skillCd.className = "cd";
    } else {
      st.dom.skillCd.textContent = "READY";
      st.dom.skillCd.className = "ready";
    }
  }

  if (st.mode === 1) {
    const aliveM = st.monsters.filter((m) => m.alive).length;
    st.dom.topPill.innerHTML = `<span class="t-red">WAVE ${st.wave}/5</span> · ${aliveM} Monsters · Tower ${Math.round(st.towerPct)}%`;
    st.dom.twrFill.style.width = `${clamp(st.towerPct, 0, 100)}%`;
    const canDeact = st.wave >= 5 && aliveM === 0 || (st.wave >= 4 && aliveM <= 1);
    const showCode=canDeact && st.interaction==="terminal" && canUseTowerTerminal(st,focusW);
    st.dom.codeBar.hidden = !showCode && st.towerHold <= 0;
    const pct = Math.round((st.towerHold / 3.0) * 100);
    st.dom.codePct.textContent = `${pct}%`;
    st.dom.codeFill.style.width = `${pct}%`;
    if (canDeact && !st.deactivated) {
      st.dom.banner.textContent = "Way Tower vulnerable · Reach the upper terminal";
      st.dom.banner.hidden = false;
    } else if (focusW && !focusW.alive) {
      st.dom.banner.textContent = `DEVIRTUALIZED — RESPAWNING (${Math.ceil(focusW.respawnT)}s)`;
      st.dom.banner.hidden = false;
    } else {
      st.dom.banner.hidden = true;
    }
  } else {
    const left = Math.max(0, Math.ceil(PVP_MAX_TIME_S - st.elapsed));
    const ow = st.towerOwner < st.warriors.length ? st.warriors[st.towerOwner].name : "Neutral";
    st.dom.topPill.innerHTML = `<span class="t-cyan">${esc(ow)}</span> · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    st.dom.twrFill.style.width = st.towerOwner < 4 ? "100%" : "0%";
    st.dom.banner.hidden = !focusW || focusW.alive;
    if (focusW && !focusW.alive) st.dom.banner.textContent = `DEVIRTUALIZED (${Math.ceil(focusW.respawnT)}s)`;
  }

  if (!st.spec && focusW?.alive && (st.actionHint || focusW.inTower)) {
    st.dom.banner.hidden=false;
    st.dom.banner.textContent=st.actionHint ? "[F] "+st.actionHint : focusW.liftTo!=null?"Tower lift":focusW.y>LY_INTERIOR_Y+15?"Approach the terminal or take the lift down":"Walk to the central lift";
  }
  const sorted = [...st.warriors].sort((a, b) => b.score - a.score);
  st.dom.board.innerHTML = sorted.map((w) => {
    const col = LY_CHARS[w.charId]?.hex || "#00e5ff";
    const cls = ["row", (!st.spec && w.seat === st.meSeat) ? "me" : "", (st.spec && w.seat === st.specFollow) ? "followed" : ""].filter(Boolean).join(" ");
    return `<div class="${cls}" data-seat="${w.seat}">
      <span class="sw" style="background:${col}"></span>
      <span class="nm">${esc(w.name)}</span>
      <span class="sc">${Math.round(w.score)}</span>
    </div>`;
  }).join("");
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
  // Way Tower dot
  c.fillStyle = st.mode === 1 ? "#ff2a4b" : "#00e5ff";
  c.beginPath(); c.arc(cx, cy, 4, 0, Math.PI * 2); c.fill();
  for (const m of st.monsters) {
    if (!m.alive) continue;
    c.fillStyle = "#ff4769";
    c.fillRect(cx + m.x * scale - 2, cy + m.z * scale - 2, 4, 4);
  }
  for (const wr of st.warriors) {
    if (!wr.alive) continue;
    c.fillStyle = LY_CHARS[wr.charId]?.hex || "#fff";
    c.beginPath();
    c.arc(cx + wr.x * scale, cy + wr.z * scale, wr.seat === st.meSeat ? 4 : 3, 0, Math.PI * 2);
    c.fill();
  }
}

function draw2DFallback(st) {
  const c = st.cv.getContext("2d");
  if (!c) return;
  const w = st.cv.width, h = st.cv.height, cx = w / 2, cy = h / 2, r=Math.min(w,h)*.47, sc=r/(st.mapRadius||38);
  c.fillStyle = "#040a18";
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
  for (const wr of st.warriors) {
    if (!wr.alive) continue;
    c.fillStyle = LY_CHARS[wr.charId]?.hex || "#fff";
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
  const payload = {
    r: st.rid,
    s: {
      t: Math.round(st.elapsed * 1000),
      x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2),
      vx: +me.vx.toFixed(2), vy: +me.vy.toFixed(2), vz: +me.vz.toFixed(2),
      yaw: +me.yaw.toFixed(3), pitch: +me.pitch.toFixed(3),
      hp: Math.round(me.hp), char_id: me.charId, flags: me.flags,
      score: Math.round(me.score), kills: me.kills, deaths: me.deaths,
    },
    ev: st.outEvents.splice(0, 6),
  };
  if (st.isHost && st.mode === 1) {
    payload.mon = {
      wave: st.wave,
      tower_pct: Math.round(st.towerPct),
      flags: st.deactivated ? 1 : 0,
      team_score: Math.round(st.teamScore),
      t: Math.round(st.elapsed * 1000),
      mons: st.monsters.slice(0, 10).map((m) => ({
        id: m.id & 255, type: m.type,
        x: +m.x.toFixed(2), y: +m.y.toFixed(2), z: +m.z.toFixed(2),
        hp: m.alive ? Math.round(m.hp) : 0,
      })),
    };
  }
  if (finish && st.isHost) payload.fin = finish;
  api("/api/gc/lyoko", payload).catch(() => {});
}

LYOKO.onEvent = function (ev, data) {
  const st = LYOKO.state;
  if (!st || !data || data.r !== st.rid) return false;
  if (ev === "lyoko") {
    const w = st.warriors[data.s];
    if (w && (st.spec || w.seat !== st.meSeat)) {
      w.remote = data.state;
      w.charId = data.state.char_id ?? w.charId;
    }
    for (const e of (data.ev || [])) {
      if (e.k === "fire" && w && (st.spec || w.seat !== st.meSeat)) {
        performPrimary(st,w,e.a,e.b);
      } else if (e.k === "ability" && (st.spec || e.by !== st.meSeat)) {
        const aw = st.warriors[e.by];
        if (e.v1===2 && aw) {
          const target=st.mode===1?st.monsters.find(m=>(m.id&255)===e.tgt):st.warriors[e.tgt];
          if (target && (st.mode===1 || (!st.spec && target.seat===st.meSeat))) {
            liftTarget(target,aw.remote?.yaw ?? aw.yaw);
            if (st.mode===0) hurtLocalWarrior(st,18,e.by);
          }
        }
        spawnAbilityVfx(st, e.v1, e.a, e.b, e.c, aw?.yaw || 0);
      } else if (e.k === "pickup") {
        const pw = st.warriors[e.by];
        if (e.v2 !== 3 && (!pw || OWN_VEHICLE[pw.charId] !== e.v2)) continue;
        const pk = st.pickups.find((p) => p.id === e.v1);
        if (pk && e.by !== st.meSeat) pk.cd = 14.0;
      } else if (e.k === "hit") {
        const att = st.warriors[e.by];
        if (att && e.by !== st.meSeat) att.score += 10;
      } else if (e.k === "devirt") {
        const vic = st.warriors[e.tgt];
        if (vic && vic.seat !== st.meSeat) {
          spawnVoxelBurst(st, e.a, e.b, e.c, LY_CHARS[vic.charId]?.color || 0x00e5ff, 20);
        }
        const att = st.warriors[e.by];
        if (att) { att.score += 15; att.kills += 1; }
      } else if (e.k === "mon_hit" && st.mode === 1) {
        const mon = st.monsters.find((m) => (m.id & 255) === e.tgt);
        if (mon && (st.spec || e.by !== st.meSeat)) damageMonster(st, mon, e.v2 ? e.v1 / 2 : e.v1, !!e.v2, e.by);
      } else if (e.k === "tower_flip" && st.mode === 0) {
        st.towerOwner = e.by;
        lyPlaySfx("tower");
      } else if (e.k === "tower_deact" && st.mode === 1) {
        triggerCodeLyoko(st, e.by);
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

LYOKO.applyMonSync = function (ms) {
  const st = LYOKO.state;
  if (!st || st.mode !== 1 || !ms || (st.isHost && !st.spec)) return;
  if (!st.worldReady) { st.pendingMonSync=ms; return; }
  if (ms.wave !== undefined && ms.wave !== st.wave) {
    st.wave = ms.wave;
    spawnMonstersForWave(st, st.wave);
  }
  if (ms.tower_pct !== undefined) st.towerPct = ms.tower_pct;
  if (ms.team_score !== undefined) st.teamScore = ms.team_score;
  if ((ms.flags & 1) && !st.deactivated) triggerCodeLyoko(st, 0);
  const byId = new Map((ms.mons || []).map((m) => [m.id, m]));
  for (const m of st.monsters) {
    const src = byId.get(m.id & 255);
    if (!src) continue;
    m.x = lerp(m.x, src.x, 0.55);
    m.y = lerp(m.y, src.y, 0.55);
    m.z = lerp(m.z, src.z, 0.55);
    m.hp = src.hp;
    if (m.hp <= 0 && m.alive) {
      m.alive = false;
      removeMonsterModel(st, m);
    }
  }
};

if (typeof GC !== "undefined") {
  GC.mods.lyoko = LYOKO;
  if (GC.open && GC.snap) GC.render();
}
