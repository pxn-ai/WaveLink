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
    sky: 0xffdfc1, zenith: 0x508fbe, mid: 0xd2bdba, horizon: 0xffdfc1,
    fog: 0xf3cfae, fogDensity: 0.0085,
    plat: 0xe09d54, cliff: 0x9c5126, edge: 0xffd166, accent: 0xfde68a,
    sunCol: 0xfff0cc, sunInt: 2.45, hemiSky: 0xffe8bf, hemiGround: 0x8f4e28,
    sunDir: [0.55, 0.52, -0.65],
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

const LY_PICKUPS = ["Overboard", "Overbike", "Overwing", "Life +40"];

const FLAG_ALIVE = 1;
const FLAG_GROUNDED = 2;
const FLAG_VEHICLE = 4;
const FLAG_SHIELD = 8;
const FLAG_ABILITY = 16;
const FLAG_ATTACK = 32;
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

function makeSectorTextures(sec, seed) {
  const T = window.THREE;
  const size = 512;
  const dif = document.createElement("canvas");
  dif.width = size; dif.height = size;
  const dc = dif.getContext("2d");

  const bmp = document.createElement("canvas");
  bmp.width = size; bmp.height = size;
  const bc = bmp.getContext("2d");

  const rng = mulberry32(seed + sec.id * 4099 + 77);
  const baseHex = "#" + sec.plat.toString(16).padStart(6, "0");
  dc.fillStyle = baseHex;
  dc.fillRect(0, 0, size, size);
  bc.fillStyle = "#808080";
  bc.fillRect(0, 0, size, size);

  if (sec.id === 1) { // Desert: cracked sunlit sandstone & wind ripples
    for (let y = 0; y < size; y += 8) {
      dc.fillStyle = y % 16 === 0 ? "rgba(255, 224, 170, 0.14)" : "rgba(155, 76, 30, 0.10)";
      dc.fillRect(0, y, size, 4);
      bc.fillStyle = y % 16 === 0 ? "rgba(210,210,210,0.18)" : "rgba(85,85,85,0.16)";
      bc.fillRect(0, y, size, 4);
    }
    for (let i = 0; i < 65; i++) {
      const px = rng() * size, py = rng() * size, rad = 18 + rng() * 54;
      dc.fillStyle = rng() > 0.5 ? "rgba(255,212,148,0.12)" : "rgba(145,68,26,0.12)";
      dc.beginPath(); dc.arc(px, py, rad, 0, Math.PI * 2); dc.fill();
    }
    // Sandstone plate fracture lines
    dc.strokeStyle = "rgba(110, 48, 16, 0.34)";
    bc.strokeStyle = "rgba(35, 35, 35, 0.55)";
    dc.lineWidth = 2; bc.lineWidth = 2.5;
    for (let i = 0; i < 24; i++) {
      let x = rng() * size, y = rng() * size;
      dc.beginPath(); bc.beginPath();
      dc.moveTo(x, y); bc.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (rng() - 0.5) * 90; y += (rng() - 0.5) * 90;
        dc.lineTo(x, y); bc.lineTo(x, y);
      }
      dc.stroke(); bc.stroke();
    }
  } else if (sec.id === 0) { // Forest: lush emerald turf & mossy stone veins
    for (let i = 0; i < 95; i++) {
      const x = rng() * size, y = rng() * size, r = 12 + rng() * 42;
      dc.fillStyle = rng() > 0.45 ? "rgba(110, 231, 183, 0.14)" : "rgba(22, 68, 42, 0.16)";
      dc.beginPath(); dc.arc(x, y, r, 0, Math.PI * 2); dc.fill();
      bc.fillStyle = rng() > 0.5 ? "rgba(215,215,215,0.14)" : "rgba(75,75,75,0.14)";
      bc.beginPath(); bc.arc(x, y, r * 0.7, 0, Math.PI * 2); bc.fill();
    }
    dc.strokeStyle = "rgba(16, 185, 129, 0.25)";
    dc.lineWidth = 1.5;
    for (let i = 0; i < 512; i += 64) {
      dc.strokeRect(i + 2, 2, 60, size - 4);
    }
  } else if (sec.id === 2) { // Ice: faceted crystalline fractures & frost sheen
    for (let i = 0; i < 42; i++) {
      const x = rng() * size, y = rng() * size, s = 26 + rng() * 64;
      dc.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.22)" : "rgba(56,189,248,0.18)";
      dc.beginPath();
      dc.moveTo(x, y);
      dc.lineTo(x + s, y + (rng() - 0.5) * s * 0.6);
      dc.lineTo(x + s * 0.5, y + s);
      dc.closePath();
      dc.fill();
      bc.fillStyle = rng() > 0.5 ? "#c8c8c8" : "#686868";
      bc.beginPath(); bc.moveTo(x, y); bc.lineTo(x + s, y + 12); bc.lineTo(x + s * 0.5, y + s); bc.closePath(); bc.fill();
    }
  } else if (sec.id === 3) { // Mountain: layered dark-violet slate slabs
    for (let y = 0; y < size; y += 16) {
      dc.fillStyle = y % 32 === 0 ? "rgba(216, 180, 254, 0.14)" : "rgba(38, 25, 66, 0.18)";
      dc.fillRect(0, y, size, 8);
      bc.fillStyle = y % 32 === 0 ? "#b8b8b8" : "#585858";
      bc.fillRect(0, y, size, 8);
    }
    dc.strokeStyle = "rgba(232, 204, 255, 0.22)";
    for (let i = 0; i < 18; i++) {
      const x = rng() * size, y = rng() * size;
      dc.beginPath(); dc.moveTo(x, y); dc.lineTo(x + 80, y + (rng() - 0.5) * 40); dc.stroke();
    }
  } else { // Sector 5 (Carthage): electric royal-blue cyber panels & neon trace grid
    dc.fillStyle = "#1442c4";
    dc.fillRect(0, 0, size, size);
    dc.strokeStyle = "#00f0ff";
    dc.lineWidth = 2;
    bc.strokeStyle = "#ffffff";
    bc.lineWidth = 3;
    for (let p = 0; p < size; p += 64) {
      dc.strokeStyle = p % 128 === 0 ? "rgba(0, 240, 255, 0.58)" : "rgba(103, 232, 249, 0.24)";
      dc.strokeRect(p + 3, 3, 58, size - 6);
      dc.beginPath(); dc.moveTo(0, p); dc.lineTo(size, p); dc.stroke();
      bc.strokeRect(p + 4, 4, 56, 56);
    }
    for (let x = 32; x < size; x += 64) {
      for (let y = 32; y < size; y += 64) {
        dc.fillStyle = "rgba(0, 240, 255, 0.45)";
        dc.fillRect(x - 4, y - 4, 8, 8);
      }
    }
  }

  const diffTex = new T.CanvasTexture(dif);
  if (T.SRGBColorSpace) diffTex.colorSpace = T.SRGBColorSpace;
  diffTex.wrapS = T.RepeatWrapping; diffTex.wrapT = T.RepeatWrapping;

  const bumpTex = new T.CanvasTexture(bmp);
  bumpTex.wrapS = T.RepeatWrapping; bumpTex.wrapT = T.RepeatWrapping;
  return { diffTex, bumpTex };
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
          if (actions.idle) actions.idle.play();
        }
        let wings = null;
        if (clean === "aelita") {
          wings = makeAngelWings();
          root.add(wings);
        }
        const shield = clean === "odd" || clean === "william" ? makeShield(clean === "william") : null;
        if (shield) root.add(shield);
        const hover = riggedWarrior || wings ? makeHoverDeck(LYOKO.state?.grad) : null;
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
        return { root, source: "glb", name: clean, mixer, actions, activeAction: actions.idle || null, wings, shield, hover, rider, roller, rig: null };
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
  sh.quadraticCurveTo(0.45, 0.32, 1.05, 0.16);
  sh.quadraticCurveTo(0.75, -0.08, 0.25, -0.14);
  sh.closePath();
  return new T.ShapeGeometry(sh, 10);
}

function makeAngelWings() {
  const T = window.THREE;
  const wings = new T.Group();
  wings.position.set(0, 1.24, -0.14);
  const bladeGeo = makeWingBladeGeo();
  const wOuterMat = new T.MeshBasicMaterial({ color: 0xff5fa2, transparent: true, opacity: 0.62, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false });
  const wInnerMat = new T.MeshBasicMaterial({ color: 0xffcce6, transparent: true, opacity: 0.72, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false });
  for (const dir of [-1, 1]) {
    const wing = new T.Group();
    wing.scale.x = dir;
    wing.position.set(dir * 0.10, 0, 0);
    [0.68, 0.39, 0.11].forEach((rotZ, idx) => {
      const feather = new T.Mesh(bladeGeo, idx === 1 ? wInnerMat : wOuterMat);
      feather.scale.set(1.18 - idx * 0.16, 1.0 - idx * 0.12, 1);
      feather.rotation.z = rotZ;
      feather.rotation.y = -0.22 - idx * 0.05;
      wing.add(feather);
    });
    wings.add(wing);
  }
  wings.add(makeGlowSprite(0xff5fa2, 1.6, 0.55));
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

function makeHoverDeck(grad) {
  const T = window.THREE;
  const hover = new T.Group();
  const hDeck = new T.Mesh(new T.BoxGeometry(0.62, 0.11, 1.85), toon(0x38bdf8, grad, 0x00f0ff, 0.5));
  hDeck.position.y = 0.16;
  hover.add(hDeck);
  hover.add(makeGlowSprite(0x00f0ff, 1.4, 0.45));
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

  const hover = makeHoverDeck(grad);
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
function buildSkyDome(st, world, sec) {
  const T = window.THREE;
  const sunDir = new T.Vector3(...(sec.sunDir || [0.5, 0.6, 0.6])).normalize();
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSector: { value: sec.id },
      uZenith: { value: new T.Color(sec.zenith) },
      uMid: { value: new T.Color(sec.mid) },
      uHorizon: { value: new T.Color(sec.horizon) },
      uAccent: { value: new T.Color(sec.edge) },
      uSunDir: { value: sunDir },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSector;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uAccent;
      uniform vec3 uSunDir;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float y = d.y;
        float tUp = clamp(y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.26, tUp));
        col = mix(col, uZenith, smoothstep(0.20, 0.85, tUp));

        // Lower hemisphere fades smoothly into horizon mist / ocean reflection (never black void)
        vec3 lowerCol = mix(uHorizon, mix(uHorizon, uAccent * 0.45, 0.35), smoothstep(0.0, -0.55, y));
        col = mix(lowerCol, col, smoothstep(-0.06, 0.02, y));

        // Sun disc + atmospheric bloom halo
        float sDot = max(dot(d, normalize(uSunDir)), 0.0);
        if (abs(uSector - 4.0) > 0.2) {
          float corona = pow(sDot, 10.0) * 0.38 + pow(sDot, 48.0) * 0.45;
          float disc = smoothstep(0.9965, 0.9990, sDot) * 1.15;
          vec3 sunTint = abs(uSector - 1.0) < 0.2 ? vec3(1.0, 0.94, 0.72) : vec3(1.0, 0.99, 0.94);
          col += sunTint * (corona + disc);
        }

        float az = atan(d.z, d.x);

        // Desert: hazy distant sunlit canyon / mesa silhouettes
        if (abs(uSector - 1.0) < 0.2) {
          float mesaA = 0.045 + 0.032 * sin(az * 7.0 + 1.1) + 0.018 * step(0.2, sin(az * 13.0));
          float mesaB = 0.028 + 0.020 * sin(az * 11.0 - 0.8) + 0.012 * cos(az * 5.0);
          float inMesaA = 1.0 - smoothstep(mesaA - 0.008, mesaA + 0.008, y);
          float inMesaB = 1.0 - smoothstep(mesaB - 0.006, mesaB + 0.006, y);
          float aboveLow = smoothstep(-0.05, 0.0, y);
          col = mix(col, vec3(0.84, 0.48, 0.26) * 0.85 + uHorizon * 0.25, inMesaA * aboveLow * 0.42);
          col = mix(col, vec3(0.75, 0.39, 0.20) * 0.78 + uHorizon * 0.30, inMesaB * aboveLow * 0.52);
        }

        // Forest: soft misty volumetric horizon veil
        if (abs(uSector) < 0.2) {
          float mist = sin(az * 5.0 + uTime * 0.14) * 0.5 + 0.5;
          float band = smoothstep(0.26, 0.0, abs(y - 0.04));
          col = mix(col, uHorizon, band * (0.25 + 0.2 * mist));
        }

        // Ice: shimmering polar aurora ribbons
        if (abs(uSector - 2.0) < 0.2) {
          float wave = sin(az * 6.0 + uTime * 0.35 + d.y * 8.0) * 0.5 + 0.5;
          float cur = smoothstep(0.14, 0.52, y) * (1.0 - smoothstep(0.55, 0.92, y));
          vec3 aur = mix(vec3(0.15, 0.95, 0.82), vec3(0.45, 0.55, 1.0), wave);
          col += aur * pow(wave, 2.2) * cur * 0.12;
        }

        // Mountain: soft cloud deck layers below horizon rim
        if (abs(uSector - 3.0) < 0.2) {
          float cld = sin(az * 8.0 - uTime * 0.12) * 0.5 + 0.5;
          float cBand = smoothstep(0.22, -0.04, y) * smoothstep(-0.22, 0.02, y);
          col = mix(col, vec3(0.94, 0.89, 1.0), cBand * (0.32 + 0.22 * cld));
        }

        // Sector 5 (Carthage): electric royal-blue spherical grid & traveling data veins
        if (abs(uSector - 4.0) < 0.2) {
          float lon = abs(fract(az / 6.2831853 * 24.0) - 0.5);
          float lat = abs(fract((y + 1.0) * 9.0) - 0.5);
          float grid = max(smoothstep(0.455, 0.49, 0.5 - lon), smoothstep(0.455, 0.49, 0.5 - lat));
          float pulse = 0.55 + 0.45 * sin(uTime * 2.2 + y * 10.0 + az * 4.0);
          col += vec3(0.0, 0.90, 1.0) * grid * pulse * 0.58;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new T.Mesh(new T.SphereGeometry(210, 40, 28), mat);
  mesh.renderOrder = -10;
  world.add(mesh);
  st.skyMesh = mesh;
  st.skyMat = mat;
}

function createFloatingPlateau(T, w, d, skirtDepth, rng, topMat, cliffMat, wireColor, yBias = 0) {
  const grp = new T.Group();
  grp.position.y = yBias;
  const hw = w * 0.5, hd = d * 0.5;
  const chX = Math.min(hw * 0.24, 1.8);
  const chZ = Math.min(hd * 0.24, 1.8);

  // 8-vertex chamfered octagonal perimeter covering the walkable [w, d] footprint
  const pts2D = [
    [-hw + chX, -hd],
    [hw - chX, -hd],
    [hw, -hd + chZ],
    [hw, hd - chZ],
    [hw - chX, hd],
    [-hw + chX, hd],
    [-hw, hd - chZ],
    [-hw, -hd + chZ],
  ];

  // Top walkable cap built on XY shape rotated cleanly to XZ with max.y = 0
  const sh = new T.Shape();
  sh.moveTo(pts2D[0][0], pts2D[0][1]);
  for (let i = 1; i < pts2D.length; i++) sh.lineTo(pts2D[i][0], pts2D[i][1]);
  sh.closePath();

  const topGeo = new T.ExtrudeGeometry(sh, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.16,
    bevelSegments: 1,
    curveSegments: 1,
  });
  topGeo.rotateX(Math.PI / 2);
  topGeo.computeBoundingBox();
  topGeo.translate(0, -topGeo.boundingBox.max.y, 0);

  // Clean planar world-scale UVs on top & side bevels so sandstone/moss/ice/circuits tile sharply
  const posAttr = topGeo.getAttribute("position");
  const uvAttr = topGeo.getAttribute("uv");
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i), py = posAttr.getY(i), pz = posAttr.getZ(i);
    uvAttr.setXY(i, (px + hw) / 7.5 + py * 0.12, (pz + hd) / 7.5 - py * 0.12);
  }
  uvAttr.needsUpdate = true;
  topGeo.computeVertexNormals();

  const topMesh = new T.Mesh(topGeo, topMat);
  topMesh.castShadow = true;
  topMesh.receiveShadow = true;
  grp.add(topMesh);

  // Multi-ring tapered jagged cliff underside hanging down below the top cap
  const ringFrac = [
    { scale: 1.0, y: -0.28, jitter: 0.0 },
    { scale: 0.84, y: -skirtDepth * 0.36, jitter: 0.12 },
    { scale: 0.50, y: -skirtDepth * 0.72, jitter: 0.16 },
  ];
  const rings = ringFrac.map((rf) => pts2D.map(([px, pz]) => {
    const j = 1.0 + (rng() - 0.5) * rf.jitter;
    const vy = rf.y + (rng() - 0.5) * (rf.jitter * 1.8);
    return [px * rf.scale * j, vy, pz * rf.scale * j];
  }));
  const apex = [(rng() - 0.5) * hw * 0.22, -skirtDepth, (rng() - 0.5) * hd * 0.22];

  const cVerts = [];
  const cUVs = [];
  const pushTri = (a, b, c) => {
    cVerts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    cUVs.push((a[0] + hw) / 8, (a[1] + skirtDepth) / 8, (b[0] + hw) / 8, (b[1] + skirtDepth) / 8, (c[0] + hw) / 8, (c[1] + skirtDepth) / 8);
  };
  const N = pts2D.length;
  for (let r = 0; r < rings.length - 1; r++) {
    const cur = rings[r], nxt = rings[r + 1];
    for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N;
      pushTri(cur[i], nxt[i], cur[i2]);
      pushTri(cur[i2], nxt[i], nxt[i2]);
    }
  }
  const lastRing = rings[rings.length - 1];
  for (let i = 0; i < N; i++) {
    pushTri(lastRing[i], apex, lastRing[(i + 1) % N]);
  }
  const cliffGeo = new T.BufferGeometry();
  cliffGeo.setAttribute("position", new T.Float32BufferAttribute(cVerts, 3));
  cliffGeo.setAttribute("uv", new T.Float32BufferAttribute(cUVs, 2));
  cliffGeo.computeVertexNormals();
  const cliffMesh = new T.Mesh(cliffGeo, cliffMat);
  cliffMesh.castShadow = true;
  cliffMesh.receiveShadow = true;
  grp.add(cliffMesh);

  // Delicate glowing Lyoko Wire rim tracing the chamfered plateau edge
  const wirePts = pts2D.map(([px, pz]) => new T.Vector3(px * 0.99, 0.025, pz * 0.99));
  const wireGeo = new T.BufferGeometry().setFromPoints(wirePts);
  const wireMat = new T.LineBasicMaterial({ color: wireColor, transparent: true, opacity: 0.72 });
  grp.add(new T.LineLoop(wireGeo, wireMat));

  return grp;
}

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

  world.add(towerGrp);
  st.towerMesh = {
    grp: towerGrp, facade, auraMesh, beamMesh, ringMesh,
    auraMat,
    ringMat,
    beamMat,
    haloMat: auraMat.uniforms.uColor.value, // compatibility alias if needed
    portalMat,
  };
}

function buildDigitalSea(st, world, sec) {
  const T = window.THREE;
  const mat = new T.ShaderMaterial({
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new T.Color(sec.fog) },
      uFogDensity: { value: sec.fogDensity || 0.0058 },
      uAccent: { value: new T.Color(sec.id === 1 ? 0x00d4ff : sec.edge) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vElev;
      void main() {
        vec3 p = position;
        float w1 = sin(p.x * 0.14 + uTime * 1.45) * cos(p.y * 0.12 - uTime * 1.15);
        float w2 = sin((p.x + p.y) * 0.22 - uTime * 2.1) * 0.45;
        float elev = (w1 + w2) * 0.55;
        p.z += elev;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vElev = elev;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uAccent;
      varying vec3 vWorldPos;
      varying float vElev;
      void main() {
        vec2 uv = vWorldPos.xz * 0.12;
        float gX = abs(fract(uv.x) - 0.5);
        float gZ = abs(fract(uv.y - uTime * 0.18) - 0.5);
        float grid = max(smoothstep(0.45, 0.495, gX), smoothstep(0.45, 0.495, gZ));
        float crest = smoothstep(-0.3, 0.75, vElev);

        vec3 deepSea = vec3(0.015, 0.075, 0.25);
        vec3 midSea = vec3(0.03, 0.26, 0.62);
        vec3 crestSea = mix(vec3(0.0, 0.88, 1.0), uAccent, 0.22);

        vec3 col = mix(deepSea, midSea, crest * 0.75);
        col = mix(col, crestSea, smoothstep(0.62, 1.0, crest) * 0.65);
        col += crestSea * grid * (0.38 + 0.32 * sin(uTime * 2.5 + vWorldPos.x * 0.1));

        float dist = length(vWorldPos.xz);
        float fogAmt = 1.0 - exp(-pow(dist * uFogDensity * 0.68, 2.0));
        col = mix(col, uFogColor, clamp(fogAmt, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sea = new T.Mesh(new T.PlaneGeometry(440, 440, 88, 88), mat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -15.5;
  world.add(sea);
  st.seaMesh = sea;
  st.seaMat = mat;
}

// Boundary of the flat, walkable cap in desert-tower.glb, in game metres.
// Physics uses the same outline before textures arrive and in the 2D fallback.
const DESERT_RIM = [
  [-21.34, -31.84], [-17.67, -35.85], [-9.99, -38.91], [3.59, -37.21],
  [22.15, -28.91], [29.44, -22.81], [34.37, -16.91], [39.92, -1.76],
  [29.24, 26.24], [21.69, 31.8], [12.12, 35.86], [-9.77, 36.11],
  [-19.22, 33.99], [-28.27, 28.17], [-35.17, 20.31], [-38.93, 15.34],
  [-40.12, -6.85], [-36.05, -14.67], [-20.75, -26.25], [-21.35, -29.08],
];

function onDesertPlateau(x, z) {
  let inside = false;
  for (let i = 0, j = DESERT_RIM.length - 1; i < DESERT_RIM.length; j = i++) {
    const [x1, z1] = DESERT_RIM[i], [x2, z2] = DESERT_RIM[j];
    if ((z1 > z) !== (z2 > z) && x < x1 + (x2 - x1) * (z - z1) / (z2 - z1)) inside = !inside;
  }
  return inside;
}

function setDesertLayout(st) {
  st.spawnPads = [[-24, 7], [7, 24], [24, -5], [-5, -24]].map(([x, z]) => ({
    x, z, y: 0.1, yaw: Math.atan2(x, z), pitch: 0.12,
  }));
  st.pickups = [[-15, -14], [15, -17], [19, 14], [-18, 16]].map(([x, z], id) => ({
    id, kind: id, x, y: 0, z, cd: 0,
  }));
  st.jumpPads = [];
  st.colliders = [
    { minX: -1.78, maxX: 1.78, minZ: -1.78, maxZ: 1.78, minY: 0, maxY: 20.94, kind: "cover" },
    { minX: -14.55, maxX: -11.45, minZ: 8.55, maxZ: 11.45, minY: 0, maxY: 3.1, kind: "cover" },
    { minX: 12.25, maxX: 15.75, minZ: -11.05, maxZ: -6.95, minY: 0, maxY: 3.55, kind: "cover" },
    { minX: 4.85, maxX: 7.15, minZ: 17.95, maxZ: 20.05, minY: 0, maxY: 2.29, kind: "cover" },
  ];
}

function buildDesertScene(st, world) {
  setDesertLayout(st);
  const rim = new THREE.Shape(DESERT_RIM.map(([x, z]) => new THREE.Vector2(x, -z)));
  const terrain = new THREE.Mesh(
    new THREE.ExtrudeGeometry(rim, { depth: 9, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: 0xe3b38e, roughness: 1 }),
  );
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.y = -9;
  terrain.receiveShadow = true;
  const placeholder = new THREE.Group();
  placeholder.add(terrain);
  for (const rock of st.colliders.slice(1)) {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1), terrain.material);
    mesh.scale.set((rock.maxX - rock.minX) / 2, rock.maxY, (rock.maxZ - rock.minZ) / 2);
    mesh.position.set((rock.minX + rock.maxX) / 2, 0, (rock.minZ + rock.maxZ) / 2);
    placeholder.add(mesh);
  }
  world.add(placeholder);
  buildWayTower(st, world);
  for (const pk of st.pickups) {
    pk.mesh = buildPickupMesh(pk.kind, st.grad);
    pk.mesh.position.set(pk.x, 0.9, pk.z);
    world.add(pk.mesh);
  }

  new THREE.GLTFLoader().load("/static/models/lyoko/desert-tower.glb", ({ scene }) => {
    if (LYOKO.state !== st) {
      disposeLyokoObject(scene);
      return;
    }
    scene.name = "Desert sector";
    scene.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.receiveShadow = true;
      obj.castShadow = !obj.name.startsWith("Horizon");
    });
    world.add(scene);
    world.remove(placeholder);
    disposeLyokoObject(placeholder);
    useModelledTower(st);
  }, undefined, () => { /* The matching local plateau and tower remain playable. */ });
}

function useModelledTower(st) {
  const tower = st.towerMesh;
  tower.facade.visible = false;
  tower.beamMesh.visible = false;
  tower.ringMesh.visible = false;
  tower.auraMesh.scale.set(0.88, 0.95, 0.88);
  tower.auraMesh.position.y = 10.45;
}

async function loadSectorScenery(st, world, slug, topMat, cliffMat) {
  try {
    const { scene, parser } = await new THREE.GLTFLoader().loadAsync(`/static/models/lyoko/${slug}-scenery.glb`);
    const [floor, cliff] = await Promise.all([
      parser.getDependency("material", scene.userData.floorMaterial),
      parser.getDependency("material", scene.userData.cliffMaterial),
    ]);
    if (LYOKO.state !== st) {
      disposeLyokoObject(scene);
      return;
    }
    const landmark = scene.getObjectByName("Landmark");
    const horizon = scene.getObjectByName("Horizon");
    scene.traverse((obj) => {
      if (obj.isMesh) { obj.receiveShadow = true; obj.castShadow = true; }
    });
    horizon.traverse((obj) => { obj.castShadow = false; });
    const canopy = scene.getObjectByName("ForestCanopy");
    if (canopy) {
      const painted = canopy.material;
      canopy.material = new THREE.MeshBasicMaterial({
        map: painted.map, side: THREE.DoubleSide, depthWrite: false, fog: false,
      });
      canopy.castShadow = canopy.receiveShadow = false;
      canopy.renderOrder = -9;
      st.forestCanopy = canopy;
      painted.dispose();
    }
    landmark.visible = false;
    for (const cover of st.covers) {
      for (const part of cover.children) part.visible = false;
      const prop = landmark.clone();
      prop.visible = true;
      prop.scale.copy(cover.userData.artSize);
      cover.add(prop);
    }
    // Both materials are shared by every playable platform and bridge.
    topMat.map = floor.map;
    cliffMat.map = cliff.map;
    cliffMat.color.setHex(0xffffff);
    topMat.needsUpdate = cliffMat.needsUpdate = true;
    // Some source maps appear only on the playing surface.
    st.disposables.push(floor, cliff, floor.map, cliff.map);
    scene.name = st.sectorInfo.name;
    world.add(scene);
    useModelledTower(st);
  } catch (error) {
    console.warn("Lyoko sector scenery could not load", slug, error);
  }
}

function buildCarthageChamber(world) {
  const T = window.THREE;
  const segments = 28, rows = 9, radius = 58;
  const wall = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.60, metalness: 0.22 });
  const light = new T.MeshBasicMaterial({ color: 0x70b9f5 });
  const panel = new T.BoxGeometry();
  const tiles = new T.InstancedMesh(panel, wall, segments * rows);
  const strips = new T.InstancedMesh(panel, light, segments * rows);
  const frame = new T.Object3D();
  const tint = new T.Color();
  const shades = [0x24518f, 0x244782, 0x2b5a9e, 0x325f9d, 0x3868a5];
  for (let row = 0; row < rows; row++) {
    const lat = -0.74 + row * 0.255;
    const r = radius * Math.cos(lat);
    for (let col = 0; col < segments; col++) {
      const idx = row * segments + col;
      const a = (col + 0.5 * (row % 2)) * Math.PI * 2 / segments;
      const width = 2 * r * Math.tan(Math.PI / segments);
      frame.position.set(r * Math.sin(a), 6 + radius * Math.sin(lat), r * Math.cos(a));
      frame.rotation.set(-lat, a, 0, "YXZ");
      frame.scale.set(width * 0.987, 14.58, 1.1);
      frame.updateMatrix();
      tiles.setMatrixAt(idx, frame.matrix);
      tiles.setColorAt(idx, tint.setHex(shades[(col * 7 + row * 3) % shades.length]));
      frame.translateZ(-0.60);
      frame.translateY(row % 2 ? -4.8 : 4.8);
      frame.scale.set(width * (col % 4 ? 0.61 : 0.88), 0.09, 0.035);
      frame.updateMatrix();
      strips.setMatrixAt(idx, frame.matrix);
    }
  }
  tiles.name = "Carthage chamber";
  world.add(tiles, strips);
}

function buildSectorWorld(st) {
  const T = window.THREE;
  const rng = mulberry32(st.seed);
  const sec = LY_SECTORS[st.sector] || LY_SECTORS[0];
  st.sectorInfo = sec;

  const world = new T.Group();
  st.scene.add(world);
  st.colliders = [];   // { minX, maxX, minY, maxY, minZ, maxZ, kind }
  st.jumpPads = [];    // { x, y, z, r, mesh }
  st.pickups = [];     // { id, x, y, z, kind, cd, mesh }
  st.covers = [];

  buildSkyDome(st, world, sec);

  if (sec.id === 1) {
    buildDesertScene(st, world);
    buildDigitalSea(st, world, sec);
    return;
  }

  const { diffTex, bumpTex } = makeSectorTextures(sec, st.seed);
  st.disposables.push(diffTex, bumpTex);

  const topMat = new T.MeshStandardMaterial({
    map: diffTex,
    bumpMap: bumpTex,
    bumpScale: sec.id === 2 ? 0.08 : 0.20,
    roughness: sec.id === 2 ? 0.24 : sec.id === 4 ? 0.32 : 0.78,
    metalness: sec.id === 4 ? 0.42 : sec.id === 2 ? 0.18 : 0.05,
    emissive: sec.id === 4 ? new T.Color(0x06206e) : new T.Color(0x000000),
    emissiveIntensity: sec.id === 4 ? 0.45 : 0.0,
  });
  const cliffMat = new T.MeshStandardMaterial({
    color: sec.cliff,
    bumpMap: bumpTex,
    bumpScale: 0.25,
    roughness: sec.id === 2 ? 0.35 : 0.88,
    metalness: sec.id === 4 ? 0.35 : 0.05,
    flatShading: true,
  });

  function addPlatform(x, y, z, w, h, d, yVisBias = 0) {
    const skirtDepth = Math.max(h + 1.8, Math.min(w, d) * 0.56);
    const plat = createFloatingPlateau(T, w, d, skirtDepth, rng, topMat, cliffMat, sec.edge, yVisBias);
    plat.position.set(x, y + yVisBias, z);
    world.add(plat);
    st.colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minY: y - h, maxY: y,
      minZ: z - d / 2, maxZ: z + d / 2,
      kind: "plat",
    });
  }

  function addRockSpireVisual(grp, h, baseW, mat, spireCount = 3) {
    for (let k = 0; k < spireCount; k++) {
      const kh = h * (0.65 + rng() * 0.48);
      const rTop = Math.max(0.14, baseW * (0.12 + rng() * 0.16));
      const rBot = baseW * (0.36 + rng() * 0.24);
      const spire = new T.Mesh(new T.CylinderGeometry(rTop, rBot, kh, 6), mat);
      spire.position.set((k - (spireCount - 1) * 0.5) * 0.36, kh * 0.5, (rng() - 0.5) * 0.35);
      spire.rotation.set((rng() - 0.5) * 0.18, rng() * Math.PI, (rng() - 0.5) * 0.20);
      spire.castShadow = true;
      spire.receiveShadow = true;
      grp.add(spire);
    }
    // Natural base boulders
    for (let b = 0; b < 2; b++) {
      const rad = baseW * (0.28 + rng() * 0.18);
      const bdr = new T.Mesh(new T.DodecahedronGeometry(rad, 0), mat);
      bdr.position.set((b === 0 ? -0.45 : 0.48) * baseW, rad * 0.55, (rng() - 0.5) * 0.5);
      bdr.rotation.set(rng() * 2, rng() * 2, 0);
      bdr.castShadow = true;
      bdr.receiveShadow = true;
      grp.add(bdr);
    }
  }

  function addCover(x, y, z, w, h, d, style = "auto", isArch = false) {
    const grp = new T.Group();
    grp.position.set(x, y, z);

    if (sec.id === 0 && style !== "pillar") { // Forest sculpted gnarled trunk + lush canopy
      const trunkMat = toon(0x6e472b, st.grad);
      const bark = new T.Mesh(new T.CylinderGeometry(0.32, 0.62, h, 7), trunkMat);
      bark.position.y = h * 0.5;
      bark.castShadow = true; bark.receiveShadow = true;
      grp.add(bark);
      const leafMat = toon(0x16a34a, st.grad, 0x34d399, 0.15);
      for (const [ox, oy, oz, rr] of [[0, h + 1.0, 0, 2.0], [-0.9, h + 0.5, 0.5, 1.35], [0.85, h + 0.4, -0.5, 1.3]]) {
        const crown = new T.Mesh(new T.IcosahedronGeometry(rr, 1), leafMat);
        crown.position.set(ox, oy, oz);
        crown.castShadow = true; crown.receiveShadow = true;
        grp.add(crown);
      }
    } else if (sec.id === 1) { // Desert tapered jagged sandstone spires, boulders & natural arches
      const sandMat = new T.MeshStandardMaterial({
        color: 0xd48442,
        bumpMap: bumpTex,
        bumpScale: 0.25,
        roughness: 0.88,
        flatShading: true,
      });
      if (isArch) {
        for (const side of [-0.95, 0.95]) {
          const leg = new T.Mesh(new T.CylinderGeometry(0.38, 0.62, h, 6), sandMat);
          leg.position.set(side, h * 0.5, 0);
          leg.rotation.z = side > 0 ? 0.18 : -0.18;
          leg.castShadow = true; leg.receiveShadow = true;
          grp.add(leg);
        }
        const span = new T.Mesh(new T.DodecahedronGeometry(0.85, 0), sandMat);
        span.scale.set(1.75, 0.52, 0.85);
        span.position.set(0, h * 0.92, 0);
        span.castShadow = true; span.receiveShadow = true;
        grp.add(span);
      } else {
        addRockSpireVisual(grp, h * 1.15, Math.max(w, d) * 0.62, sandMat, 3);
      }
    } else if (sec.id === 2) { // Ice translucent faceted crystal shards
      const iceMat = new T.MeshStandardMaterial({
        color: 0xa5f3fc,
        emissive: 0x0891b2,
        emissiveIntensity: 0.22,
        roughness: 0.14,
        metalness: 0.18,
        transparent: true,
        opacity: 0.88,
        flatShading: true,
      });
      addRockSpireVisual(grp, h * 1.2, Math.max(w, d) * 0.58, iceMat, 3);
    } else if (sec.id === 3) { // Mountain stratified slate spires
      addRockSpireVisual(grp, h * 1.15, Math.max(w, d) * 0.60, cliffMat, 2);
    } else { // Sector 5 (Carthage) glowing cyber pylons
      const pylonMat = new T.MeshStandardMaterial({ color: 0x1642b8, emissive: 0x0ea5e9, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.5 });
      const cyl = new T.Mesh(new T.CylinderGeometry(0.42, 0.72, h, 6), pylonMat);
      cyl.position.y = h * 0.5;
      cyl.castShadow = true; cyl.receiveShadow = true;
      const ring = new T.Mesh(new T.TorusGeometry(0.68, 0.06, 6, 18), new T.MeshBasicMaterial({ color: 0x00f0ff }));
      ring.rotation.x = Math.PI / 2; ring.position.y = h * 0.72;
      grp.add(cyl, ring);
    }

    const forestHeight = sec.id === 0 ? h * 5.4 : h;
    grp.userData.artSize = new T.Vector3(w, forestHeight, d);
    world.add(grp);
    st.covers.push(grp);
    st.colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minY: y, maxY: y + forestHeight,
      minZ: z - d / 2, maxZ: z + d / 2,
      kind: "cover",
    });
  }

  // Central sculpted floating arena around Way Tower
  addPlatform(0, 0, 0, 26, 3.2, 26);
  buildWayTower(st, world, rng);

  // Inner Way Tower collider
  st.colliders.push({
    minX: -1.1, maxX: 1.1, minY: 0, maxY: 16, minZ: -1.1, maxZ: 1.1, kind: "cover",
  });

  // 4 cardinal bridges & 8 sculpted outer platforms (zero Z-fighting bias)
  const outerCount = 8;
  st.spawnPads = [];
  for (let i = 0; i < outerCount; i++) {
    const ang = (i / outerCount) * Math.PI * 2;
    const dist = 24 + (i % 2 === 0 ? 2 : 5);
    const py = sec.id === 3 ? (i % 2 === 0 ? 1.8 : 3.4) : (rng() > 0.55 ? 1.4 : 0.0);
    const px = Math.cos(ang) * dist;
    const pz = Math.sin(ang) * dist;
    const pw = 10 + Math.floor(rng() * 3) * 2;
    addPlatform(px, py, pz, pw, 2.6, pw, 0.0);

    // Bridge or stepping pad inward toward central plateau (visual +0.025m prevents Z-fighting)
    const bx = Math.cos(ang) * 16.5;
    const bz = Math.sin(ang) * 16.5;
    const by = py * 0.5;
    addPlatform(bx, by, bz, i % 2 === 0 ? 5.2 : 4.2, 1.4, i % 2 === 0 ? 5.2 : 4.2, 0.025);

    if (i % 2 === 0) {
      st.spawnPads.push({ x: px, y: py + 0.1, z: pz, yaw: Math.atan2(px, pz), pitch: 0.12 });
    } else {
      const pkind = (i - 1) >> 1;
      const pmesh = buildPickupMesh(pkind, st.grad);
      pmesh.position.set(px, py + 1.0, pz);
      world.add(pmesh);
      st.pickups.push({ id: pkind, x: px, y: py, z: pz, kind: pkind, cd: 0, mesh: pmesh });
    }

    // Sector-themed cover & landmarks
    if (sec.id === 0) {
      addCover(px + 2.6, py, pz + 2.6, 1.2, 3.4, 1.2, "tree");
    } else if (sec.id === 1) {
      addCover(px - 2.4, py, pz + 1.8, 1.7, 2.9, 1.7, "rock", i % 2 === 1);
    } else if (sec.id === 2) {
      addCover(px + 2.2, py, pz - 2.2, 1.5, 2.8, 1.5, "ice");
    } else if (sec.id === 3) {
      addCover(px - 2.2, py, pz - 2.2, 1.6, 2.5, 1.6, "spire");
      const padMesh = new T.Mesh(new T.CylinderGeometry(1.15, 1.25, 0.22, 18), new T.MeshBasicMaterial({ color: 0x00f0ff }));
      padMesh.position.set(bx, by + 0.14, bz);
      padMesh.add(makeGlowSprite(0x00f0ff, 2.8, 0.55));
      world.add(padMesh);
      st.jumpPads.push({ x: bx, y: by, z: bz, r: 1.5, mesh: padMesh });
    } else {
      addCover(px + 2.2, py, pz + 2.2, 1.5, 2.4, 1.5, "pylon");
    }
  }

  // Cover landmarks inside central plateau around Way Tower
  for (let c = 0; c < 4; c++) {
    const ca = (c * Math.PI) / 2 + Math.PI / 4;
    addCover(Math.cos(ca) * 8.2, 0, Math.sin(ca) * 8.2, 1.6, 2.5, 1.6, "pillar", sec.id === 1 && c % 2 === 0);
  }

  if (sec.id === 4) {
    buildCarthageChamber(world);
  } else {
    const slug = { 0: "forest", 2: "ice", 3: "mountain" }[sec.id];
    loadSectorScenery(st, world, slug, topMat, cliffMat);
  }

  // Custom GLSL animated Digital Sea far below the floating plateaus
  buildDigitalSea(st, world, sec);
}

function buildPickupMesh(kind, grad) {
  const T = window.THREE;
  const g = new T.Group();
  const cols = [0xa855f7, 0xf97316, 0x38bdf8, 0x22c55e];
  const col = cols[kind] || 0x00e5ff;
  const mat = toon(col, grad, col, 0.55);
  if (kind === 3) {
    const box = new T.Mesh(new T.OctahedronGeometry(0.55, 0), mat);
    box.castShadow = true;
    g.add(box);
  } else {
    const board = new T.Mesh(new T.BoxGeometry(0.68, 0.16, 1.38), mat);
    board.castShadow = true;
    g.add(board);
  }
  g.add(makeGlowSprite(col, 1.8, 0.62));
  return g;
}

function groundHeightAt(st, x, y, z, rad, platformsOnly = false) {
  let best = st.sector === 1 && y >= -0.85 && onDesertPlateau(x, z) ? 0 : null;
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
        : "<kbd>WASD</kbd> Move <kbd>Space</kbd> Jump <kbd>Click</kbd> Fire <kbd>E</kbd>/<kbd>RMB</kbd> Ability <kbd>F</kbd> Code:Lyoko <kbd>V</kbd> Shoulder"}</div>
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
        <button type="button" class="lt-btn" id="ltCam">CAM</button>
        <button type="button" class="lt-btn" id="ltJump">JUMP</button>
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
    },
    warriors: [],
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
    shoulder: 1,
    specFollow: -1,
    specYaw: 0.7,
    specPitch: 0.45,
    specDist: 28,
    specTarget: { x: 0, y: 2.0, z: 0 },
    joy: { x: 0, y: 0, pid: null },
    lookTouch: { pid: null, x: 0, y: 0 },
    touchBtns: { fire: false, skill: false, jump: false, code: false },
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

      const cam = new T.PerspectiveCamera(62, (cv.clientWidth || 640) / Math.max(1, cv.clientHeight || 400), 0.2, 380);
      scene.add(new T.HemisphereLight(sec.hemiSky, sec.hemiGround, 1.05));

      const gl = renderer.getContext();
      const dbgExt = gl && gl.getExtension && gl.getExtension("WEBGL_debug_renderer_info");
      const glName = dbgExt ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL)) : "";
      const shSize = /swiftshader/i.test(glName) ? 512 : 1024;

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
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.025;
      scene.add(sun);

      const rim = new T.DirectionalLight(sec.edge, 0.58);
      rim.position.set(-sdx * 38, 22, -sdz * 38);
      scene.add(rim);

      st.renderer = renderer;
      st.scene = scene;
      st.cam = cam;
      st.grad = makeToonGradient();
      st.webgl = true;
      buildSectorWorld(st);
      st.warriors.forEach((w, idx) => {
        if (!(idx === meSeat && room.mine) && st.spawnPads.length) {
          const pad = st.spawnPads[idx % st.spawnPads.length];
          w.x = pad.x;
          w.y = pad.y;
          w.z = pad.z;
          w.yaw = pad.yaw;
          w.pitch = pad.pitch ?? w.pitch;
        }
      });
      spawnMonstersForWave(st, st.wave);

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
  if (!st.webgl) {
    // Headless/no-WebGL deterministic fallback geometry & Co-op waves still run!
    st.colliders = [{ minX: -13, maxX: 13, minY: -3.2, maxY: 0, minZ: -13, maxZ: 13, kind: "plat" }];
    st.jumpPads = [];
    st.pickups = [];
    st.spawnPads = st.warriors.map((w, i) => ({ x: Math.cos(i) * 8, y: 0.1, z: Math.sin(i) * 8, yaw: 0 }));
    if (sector === 1) {
      setDesertLayout(st);
      st.warriors.forEach((w, index) => {
        if (index === meSeat && room.mine) return;
        Object.assign(w, st.spawnPads[index % st.spawnPads.length]);
      });
    }
    if (st.mode === 1) spawnMonstersForWave(st, st.wave);
  }

  // Apply existing spectator / co-op snapshot if present
  if (room.mon_sync) LYOKO.applyMonSync(room.mon_sync);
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
      disposeLyokoObject(st.scene);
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
  st.touchBtns.jump = false; st.touchBtns.code = false;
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
  bindHold("#ltCode", "code", null);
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
  if (["w", "a", "s", "d", " ", "e", "q", "f", "v", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
    LYOKO.keys.add(k);
    if (k === " ") triggerJump(st);
    if (k === "e" || k === "q") triggerAbility(st);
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
  if (!me || !me.alive || me.fireCd > 0) return;
  const cd = LY_CHARS[me.charId] || LY_CHARS[0];
  me.fireCd = cd.rof;
  me.attackT = 0.25;
  lyPlaySfx("fire");

  const dx = -Math.sin(me.yaw) * Math.cos(me.pitch);
  const dy = Math.sin(me.pitch);
  const dz = -Math.cos(me.yaw) * Math.cos(me.pitch);

  // Spawn projectile(s)
  if (me.charId === 3) {
    // Ulrich Katana slash arc (immediate short-range wave + fast energy crescent)
    spawnProjectile(st, me.seat, me.charId, me.x + dx * 0.9, me.y + 1.25 + dy * 0.5, me.z + dz * 0.9,
      dx * 30, dy * 30, dz * 30, cd.dmg, 0.45, 0.95);
  } else if (me.charId === 2) {
    // Yumi Twin Tessen Fans slight spread
    for (const off of [-0.07, 0.07]) {
      const a = me.yaw + off;
      const sx = -Math.sin(a) * Math.cos(me.pitch), sz = -Math.cos(a) * Math.cos(me.pitch);
      spawnProjectile(st, me.seat, me.charId, me.x + sx * 0.7, me.y + 1.25, me.z + sz * 0.7,
        sx * 26, dy * 26, sz * 26, cd.dmg, 1.35, 0.52);
    }
  } else {
    const spd = me.charId === 0 ? 38 : me.charId === 1 ? 26 : 24;
    spawnProjectile(st, me.seat, me.charId, me.x + dx * 0.7, me.y + 1.28 + dy * 0.4, me.z + dz * 0.7,
      dx * spd, dy * spd, dz * spd, cd.dmg, 1.5, me.charId === 1 ? 0.85 : 0.45);
  }
  queueEv(st, { k: "fire", a: me.yaw, b: me.pitch, c: 0, by: me.seat, tgt: 255, v1: me.charId, v2: 0 });
}

function triggerAbility(st) {
  const me = st.warriors[st.meSeat];
  if (!me || !me.alive || me.cooldown > 0) return;
  const cd = LY_CHARS[me.charId] || LY_CHARS[0];
  me.cooldown = cd.cd;
  lyPlaySfx("ability");

  if (me.charId === 0) { // Odd Energy Shield
    me.shieldT = 3.0;
    me.abilityT = 3.0;
  } else if (me.charId === 1) { // Aelita Angel Wings
    me.abilityT = 4.2;
    me.vy = Math.max(me.vy, 7.5);
  } else if (me.charId === 2) { // Yumi Telekinesis AoE knockback
    me.abilityT = 0.8;
    for (const m of st.monsters) {
      if (!m.alive) continue;
      const dx = m.x - me.x, dz = m.z - me.z, d = Math.hypot(dx, dz);
      if (d < 9.5) {
        damageMonster(st, m, 18, false, me.seat);
        if (d > 0.1) { m.x += (dx / d) * 3.5; m.z += (dz / d) * 3.5; }
      }
    }
  } else if (me.charId === 3) { // Ulrich Super Sprint
    me.abilityT = 3.2;
  } else { // William Super Smoke Dash
    me.abilityT = 1.6;
    me.shieldT = 1.2;
    me.vx += -Math.sin(me.yaw) * 18;
    me.vz += -Math.cos(me.yaw) * 18;
  }
  queueEv(st, { k: "ability", a: me.x, b: me.y, c: me.z, by: me.seat, tgt: 255, v1: me.charId, v2: 1 });
}

function spawnProjectile(st, ownerSeat, kind, x, y, z, vx, vy, vz, dmg, life, rad, isMon = false) {
  let mesh = null;
  if (st.scene && typeof window.THREE !== "undefined") {
    const T = window.THREE;
    const cols = [0xc084fc, 0xff5fa2, 0xf43f5e, 0x38bdf8, 0x60a5fa];
    const col = isMon ? 0xff1e42 : (cols[kind] || 0x00e5ff);
    mesh = new T.Mesh(
      kind === 1 ? new T.SphereGeometry(0.26, 10, 8) : new T.BoxGeometry(0.14, 0.14, 0.72),
      new T.MeshBasicMaterial({ color: 0xffffff }),
    );
    mesh.add(makeGlowSprite(col, Math.max(1.1, rad * 2.8), 0.92));
    mesh.position.set(x, y, z);
    mesh.lookAt(x + vx, y + vy, z + vz);
    st.scene.add(mesh);
  }
  st.projectiles.push({ ownerSeat, kind, isMon, x, y, z, vx, vy, vz, dmg, life, rad, mesh });
}

function spawnVoxelBurst(st, x, y, z, colHex, count = 14) {
  lyPlaySfx("devirt");
  if (!st.scene || typeof window.THREE === "undefined") return;
  const T = window.THREE;
  const geo = new T.BoxGeometry(0.24, 0.24, 0.24);
  const mat = new T.MeshBasicMaterial({ color: colHex });
  for (let i = 0; i < count; i++) {
    const m = new T.Mesh(geo, mat);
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
    const ang = (idx / list.length) * Math.PI * 2 + rng() * 0.4;
    const dist = 20 + (idx % 2) * 5;
    const mx = Math.cos(ang) * dist;
    const mz = Math.sin(ang) * dist;
    const mon = {
      id: wave * 16 + idx,
      type: mtype,
      x: mx,
      y: def.yOff + (groundHeightAt(st, mx, Infinity, mz, def.r, true) ?? 0),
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
  if (me.vehicleT > 0) me.vehicleT = Math.max(0, me.vehicleT - dt);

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
  const tx = (fx * inF + rx * inR) * topSpd;
  const tz = (fz * inF + rz * inR) * topSpd;

  const fric = st.sectorInfo?.friction ?? 0.86;
  const accel = me.grounded ? clamp((1 - fric) * 45 + 3.0, 2.2, 16) : 5.5;
  me.vx = lerp(me.vx, tx, clamp(accel * dt, 0, 1));
  me.vz = lerp(me.vz, tz, clamp(accel * dt, 0, 1));

  // Gravity & Angel Wings glide
  const grav = (me.charId === 1 && me.abilityT > 0 && me.vy < 0) ? 5.5 : 22.0;
  me.vy -= grav * dt;

  me.x += me.vx * dt;
  me.y += me.vy * dt;
  me.z += me.vz * dt;

  pushOutWalls(st, me, 0.45, 1.75);

  const gY = groundHeightAt(st, me.x, me.y, me.z, 0.42);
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
    if (Math.hypot(me.x - pk.x, me.z - pk.z) < 1.8 && Math.abs(me.y - pk.y) < 1.8) {
      pk.cd = 14.0;
      if (pk.kind === 3) {
        me.hp = Math.min(100, me.hp + 40);
      } else {
        me.vehicleT = 12.0;
      }
      lyPlaySfx("pickup");
      queueEv(st, { k: "pickup", a: pk.x, b: pk.y, c: pk.z, by: me.seat, tgt: 255, v1: pk.id, v2: pk.kind });
    }
  }

  // Digital Sea instant devirtualization below y_kill
  if (me.y < Y_KILL) {
    devirtualizeWarrior(st, me, 254);
  }

  me.flags = (me.alive ? FLAG_ALIVE : 0)
    | (me.grounded ? FLAG_GROUNDED : 0)
    | (me.vehicleT > 0 ? FLAG_VEHICLE : 0)
    | (me.shieldT > 0 ? FLAG_SHIELD : 0)
    | (me.abilityT > 0 ? FLAG_ABILITY : 0)
    | (me.attackT > 0 ? FLAG_ATTACK : 0)
    | (st.towerHold > 0 ? FLAG_TOWER : 0);
}

function devirtualizeWarrior(st, victim, killerSeat) {
  if (!victim.alive) return;
  victim.hp = 0;
  victim.alive = false;
  victim.deaths += 1;
  victim.respawnT = 3.0;
  spawnVoxelBurst(st, victim.x, Math.max(-4, victim.y), victim.z, LY_CHARS[victim.charId]?.color || 0x00e5ff, 22);
  if (victim.seat === st.meSeat) {
    queueEv(st, { k: "devirt", a: victim.x, b: victim.y, c: victim.z, by: killerSeat, tgt: victim.seat, v1: 0, v2: 0 });
  }
}

function hurtLocalWarrior(st, dmg, attackerSeat) {
  const me = st.warriors[st.meSeat];
  if (!me || !me.alive || st.matchOver) return;
  if (me.shieldT > 0) return; // Energy Shield / Super Smoke blocks hit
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
    const t = clamp(dt * 12, 0, 1);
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
    w.vehicleT = (r.flags & FLAG_VEHICLE) ? 1 : 0;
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
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    if (p.mesh) p.mesh.position.set(p.x, p.y, p.z);

    let hit = p.life <= 0;
    // Check monster hits (when projectile belongs to a Warrior)
    if (!hit && !p.isMon && st.mode === 1) {
      for (const m of st.monsters) {
        if (!m.alive) continue;
        const def = LY_MON_DEFS[m.type];
        const centerY = monsterFeetY(m) + def.h * 0.50;
        const dist = Math.hypot(p.x - m.x, p.y - centerY, p.z - m.z);
        if (dist <= def.r + p.rad) {
          hit = true;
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
        if (d <= p.rad + 0.55) {
          hit = true;
          hurtLocalWarrior(st, p.dmg, p.isMon ? 254 : p.ownerSeat);
        }
      }
    }

    if (hit) {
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
    const def = LY_MON_DEFS[m.type];
    // Deterministic target: closest alive Warrior if within 16m, else central Way Tower (0, 0)
    let tx = 0, tz = 0, tDist = Math.hypot(m.x, m.z);
    for (const w of st.warriors) {
      if (!w.alive) continue;
      const wd = Math.hypot(w.x - m.x, w.z - m.z);
      if (wd < 16 && wd < tDist + 4) {
        tx = w.x; tz = w.z; tDist = wd;
      }
    }
    const dx = tx - m.x, dz = tz - m.z;
    const dist = Math.hypot(dx, dz);
    m.yaw = Math.atan2(dx, dz);
    if (dist > (m.type === 1 ? 6.5 : 4.2)) {
      m.x += (dx / dist) * def.spd * dt;
      m.z += (dz / dist) * def.spd * dt;
    }
    const floor = groundHeightAt(st, m.x, Infinity, m.z, def.r, true);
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
        if (!w.alive) continue;
        const d = Math.hypot(w.x - m.x, w.z - m.z);
        if (d < bestD) { bestD = d; targetW = w; }
      }
      if (targetW) {
        const muzzleY = monsterFeetY(m) + def.h * 0.6;
        const vx = targetW.x - m.x, vy = (targetW.y + 0.9) - muzzleY, vz = targetW.z - m.z;
        const n = Math.max(0.1, Math.hypot(vx, vy, vz));
        spawnProjectile(st, 254, 4, m.x, muzzleY, m.z, (vx / n) * 18, (vy / n) * 18, (vz / n) * 18, def.dmg, 1.5, 0.55, true);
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

  if (st.mode === 0) { // PvP + Tower Control
    if (me && me.alive && Math.hypot(me.x, me.z) < 4.9 && Math.abs(me.y) < 3.0) {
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
    const inTower = me && me.alive && Math.hypot(me.x, me.z) < 4.8 && Math.abs(me.y) < 3.0;
    if (st.dom.ltCode) st.dom.ltCode.hidden = !(canDeactivate && inTower);
    const holdingCode = inTower && (LYOKO.keys.has("f") || st.touchBtns.code);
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
    tw.beamMat.opacity = 0.16 + 0.07 * Math.sin(st.elapsed * 3.0);
    tw.portalMat.color.setHex(col);
  }

  // Warriors (embedded GLB animation playback + upgraded anime procedural rigs)
  for (const w of st.warriors) {
    const mod = w.model;
    if (!mod || !mod.root) continue;
    mod.root.visible = w.alive;
    if (!w.alive) continue;
    mod.root.position.set(w.x, w.y, w.z);
    mod.root.rotation.y = w.yaw + Math.PI;
    const spd = Math.hypot(w.vx, w.vz);
    if (mod.mixer && mod.actions) {
      const want = w.attackT > 0 ? "attack" : (!w.grounded ? "jump" : (spd > 0.6 ? "run" : "idle"));
      const nxt = mod.actions[want] || mod.actions.idle || null;
      if (nxt && nxt !== mod.activeAction) {
        if (mod.activeAction) mod.activeAction.fadeOut(0.15);
        nxt.reset().fadeIn(0.15).play();
        mod.activeAction = nxt;
      }
      mod.mixer.update(dt);
    } else if (mod.rig) {
      const r = mod.rig;
      const swing = spd > 0.6 && w.grounded ? Math.sin(st.elapsed * 12) * 0.55 : 0;
      r.legL.rotation.x = swing;
      r.legR.rotation.x = -swing;
      r.armL.rotation.x = -swing * 0.7;
      r.armR.rotation.x = w.attackT > 0 ? -1.4 : swing * 0.7;
      r.shield.visible = w.shieldT > 0;
      r.hover.visible = w.vehicleT > 0;
      r.body.position.y = w.vehicleT > 0 ? 0.32 : 0;
    }
    if (mod.shield) mod.shield.visible = w.shieldT > 0;
    if (mod.hover) {
      mod.hover.visible = w.vehicleT > 0;
      mod.rider.position.y = mod.hover.visible ? 0.32 : 0;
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
    m.mesh.visible = m.alive;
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
  const pivot = { x: me.x, y: me.y + 1.45, z: me.z };
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  const rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  const dist = 4.6;
  const side = 0.65 * st.shoulder;
  const desired = {
    x: pivot.x - fx * dist * Math.cos(me.pitch * 0.6) + rx * side,
    y: pivot.y - Math.sin(me.pitch) * dist * 0.6 + 0.55,
    z: pivot.z - fz * dist * Math.cos(me.pitch * 0.6) + rz * side,
  };
  const safe = clampCamRay(st, pivot, desired);
  st.cam.position.set(safe.x, safe.y, safe.z);
  st.cam.lookAt(pivot.x + fx * 10, pivot.y + Math.sin(me.pitch) * 10, pivot.z + fz * 10);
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
    st.dom.veh.textContent = focusW.vehicleT > 0 ? "OVERBOARD ACTIVE" : (!focusW.alive ? "DEVIRTUALIZED" : focusW.grounded ? "GROUNDED" : "AIRBORNE");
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
    const showCode = !st.spec && focusW?.alive && Math.hypot(focusW.x, focusW.z) < 5.0 && canDeact;
    st.dom.codeBar.hidden = !showCode && st.towerHold <= 0;
    const pct = Math.round((st.towerHold / 3.0) * 100);
    st.dom.codePct.textContent = `${pct}%`;
    st.dom.codeFill.style.width = `${pct}%`;
    if (canDeact && !st.deactivated) {
      st.dom.banner.textContent = "WAY TOWER VULNERABLE — HOLD [F] FOR CODE: LYOKO";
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
  // Way Tower dot
  c.fillStyle = st.mode === 1 ? "#ff2a4b" : "#00e5ff";
  c.beginPath(); c.arc(cx, cy, 4, 0, Math.PI * 2); c.fill();
  const scale = r / 38;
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
  const w = st.cv.width, h = st.cv.height, cx = w / 2, cy = h / 2, sc = Math.min(w, h) / 76;
  c.fillStyle = "#040a18";
  c.fillRect(0, 0, w, h);
  c.strokeStyle = "#00e5ff";
  c.beginPath();
  if (st.sector === 1) {
    for (const [x, z] of DESERT_RIM) c.lineTo(cx + x * sc, cy + z * sc);
    c.closePath();
  } else {
    c.arc(cx, cy, 13 * sc, 0, Math.PI * 2);
  }
  c.stroke();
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
        const yaw = e.a, pitch = e.b, ch = e.v1;
        const dx = -Math.sin(yaw) * Math.cos(pitch);
        const dy = Math.sin(pitch);
        const dz = -Math.cos(yaw) * Math.cos(pitch);
        spawnProjectile(st, w.seat, ch, w.x + dx * 0.7, w.y + 1.25, w.z + dz * 0.7, dx * 28, dy * 28, dz * 28, LY_CHARS[ch]?.dmg || 16, 1.3, 0.5);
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
        if (mon && e.by !== st.meSeat) damageMonster(st, mon, e.v1, !!e.v2, e.by);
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
