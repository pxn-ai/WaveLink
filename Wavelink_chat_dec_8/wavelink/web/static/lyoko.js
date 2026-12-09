"use strict";
/* Code Lyoko 3D third-person multiplayer arena & Co-op vs X.A.N.A. defense engine.
   Offline Three.js r160 + hybrid local .glb loader (with KHR_materials_pbrSpecularGlossiness,
   parsed template caching, procedural motion & VFX sockets) + cel-shaded fallbacks,
   custom GLSL Digital Sea & Sky Dome shaders, 5 distinct Sectors, 34-byte RF state sync,
   victim-side hit judgment, 3D Spectator Mode, and mobile touch controls.
   Registers in GC.mods.lyoko. */

const LY_CHARS = [
  { id: 0, slug: "odd", name: "Odd", color: 0xa855f7, hex: "#a855f7", accent: 0x38bdf8,
    weapon: "Laser Arrows", skill: "Energy Shield", speed: 9.2, cd: 7.0, dmg: 16, rof: 0.22, targetH: 1.72 },
  { id: 1, slug: "aelita", name: "Aelita", color: 0xff5fa2, hex: "#ff5fa2", accent: 0x9ef8ff,
    weapon: "Energy Field", skill: "Angel Wings", speed: 8.8, cd: 8.0, dmg: 26, rof: 0.48, targetH: 1.72 },
  { id: 2, slug: "yumi", name: "Yumi", color: 0xf43f5e, hex: "#f43f5e", accent: 0x1f2937,
    weapon: "Tessen Fans", skill: "Telekinesis", speed: 9.4, cd: 7.5, dmg: 20, rof: 0.34, targetH: 1.75 },
  { id: 3, slug: "ulrich", name: "Ulrich", color: 0xeab308, hex: "#eab308", accent: 0x16a34a,
    weapon: "Sabre Slash", skill: "Super Sprint", speed: 9.8, cd: 6.5, dmg: 28, rof: 0.32, targetH: 1.76 },
  { id: 4, slug: "william", name: "William", color: 0x38bdf8, hex: "#38bdf8", accent: 0x1e293b,
    weapon: "Zweihander Wave", skill: "Super Smoke", speed: 8.6, cd: 8.0, dmg: 34, rof: 0.52, targetH: 1.84 },
];

const LY_SECTORS = [
  { id: 0, slug: "forest_sector", name: "Forest Sector",
    skyTop: 0x051a17, skyHor: 0x134e4a, skyBot: 0x031210, sky: 0x08221e, fog: 0x0c342d, fogDens: 0.0024,
    plat: 0x3b7a4f, platSub: 0x5c3d28, edge: 0x34d399, accent: 0x6ee7b7,
    seaDeep: 0x021b1a, seaGrid: 0x10b981, seaCrest: 0x6ee7b7,
    sunCol: 0xecfdf5, hemiSky: 0xa7f3d0, hemiGnd: 0x1c1917, rimCol: 0x34d399, friction: 0.86 },
  { id: 1, slug: "desert_sector", name: "Desert Sector",
    skyTop: 0x2b1206, skyHor: 0x9a4716, skyBot: 0x1c0a03, sky: 0x38190a, fog: 0x5c2b12, fogDens: 0.0019,
    plat: 0xd48742, platSub: 0x7c3a18, edge: 0xfbbf24, accent: 0xfde68a,
    seaDeep: 0x1f0d04, seaGrid: 0xf59e0b, seaCrest: 0xfef08a,
    sunCol: 0xfffbeb, hemiSky: 0xfde68a, hemiGnd: 0x3b1808, rimCol: 0xfbbf24, friction: 0.86 },
  { id: 2, slug: "ice_sector", name: "Ice Sector",
    skyTop: 0x041226, skyHor: 0x164e78, skyBot: 0x020b18, sky: 0x071d36, fog: 0x0e3358, fogDens: 0.0020,
    plat: 0x7dd3fc, platSub: 0x1e4e79, edge: 0xe0f2fe, accent: 0x38bdf8,
    seaDeep: 0x03152b, seaGrid: 0x38bdf8, seaCrest: 0xe0f2fe,
    sunCol: 0xf0f9ff, hemiSky: 0xbae6fd, hemiGnd: 0x082f49, rimCol: 0x7dd3fc, friction: 0.965 },
  { id: 3, slug: "mountain_sector", name: "Mountain Sector",
    skyTop: 0x140c24, skyHor: 0x4c2872, skyBot: 0x090512, sky: 0x1f1433, fog: 0x311e4d, fogDens: 0.0019,
    plat: 0x766589, platSub: 0x3b2e4d, edge: 0xc084fc, accent: 0xf0abfc,
    seaDeep: 0x0f0820, seaGrid: 0xa855f7, seaCrest: 0xf0abfc,
    sunCol: 0xfaf5ff, hemiSky: 0xe9d5ff, hemiGnd: 0x1e1b4b, rimCol: 0xc084fc, friction: 0.86 },
  { id: 4, slug: "carthage_sector", name: "Sector 5 (Carthage)",
    skyTop: 0x020917, skyHor: 0x0c3468, skyBot: 0x01050e, sky: 0x040e24, fog: 0x071c3d, fogDens: 0.0022,
    plat: 0x1e40af, platSub: 0x0b1938, edge: 0x00e5ff, accent: 0x67e8f9,
    seaDeep: 0x010c1f, seaGrid: 0x00e5ff, seaCrest: 0xa5f3fc,
    sunCol: 0xe0f7ff, hemiSky: 0x7dd3fc, hemiGnd: 0x061226, rimCol: 0x00e5ff, friction: 0.88 },
];

const LY_MON_DEFS = [
  { type: 0, slug: "kankrelat", name: "Kankrelat", hp: 45, r: 0.58, h: 1.05, yOff: 0.0, spd: 5.2, dmg: 9, rof: 1.4, pts: 20 },
  { type: 1, slug: "blok", name: "Blok", hp: 110, r: 0.88, h: 1.9, yOff: 1.15, spd: 3.1, dmg: 14, rof: 1.7, pts: 35 },
  { type: 2, slug: "hornet", name: "Hornet", hp: 70, r: 0.72, h: 1.4, yOff: 2.9, spd: 6.1, dmg: 11, rof: 1.25, pts: 30 },
  { type: 3, slug: "megatank", name: "Megatank", hp: 220, r: 1.15, h: 1.75, yOff: 1.05, spd: 4.2, dmg: 22, rof: 2.2, pts: 60 },
];

// Filename alias registry so user-dropped Sketchfab / Quest for Infinity .glb files work out of the box
const LY_MODEL_ALIASES = {
  odd: ["odd.glb", "code_lyoko_odd_3d_model.glb"],
  aelita: ["aelita.glb", "code_lyoko_aelita_model.glb"],
  yumi: ["yumi.glb", "code_lyoko_yumi_3d_model.glb"],
  ulrich: ["ulrich.glb", "code_lyoko_ulrich_model.glb"],
  william: ["william.glb"],
  kankrelat: ["kankrelat.glb"],
  blok: ["blok.glb"],
  krab: ["krab.glb", "code_lyoko_quest_for_infinity_krab.glb"],
  creeper: ["creeper.glb"],
  hornet: ["hornet.glb"],
  megatank: ["megatank.glb", "megatank__open.glb"],
  overboard: ["overboard.glb"],
  overbike: ["overbike.glb"],
  overwing: ["overwing.glb"],
  tower: ["tower.glb", "code_lyoko_-_tower.glb"],
  forest_sector: ["forest_sector.glb"],
  desert_sector: ["desert_sector.glb"],
  ice_sector: ["ice_sector.glb", "ice_sector_wip.glb"],
  mountain_sector: ["mountain_sector.glb", "lyoko_mountain_sector.glb"],
  carthage_sector: ["carthage_sector.glb"],
};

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
  debugSkeletons: false,
  _absCache: new Map(),
  _glbBufCache: new Map(),
  _glbTemplateCache: new Map(),
  _riggedCache: new Map(),
  _inflightLoads: new Map(),
};

LYOKO.toggleSkeletons = function (on) {
  LYOKO.debugSkeletons = typeof on === "boolean" ? on : !LYOKO.debugSkeletons;
  const st = LYOKO.state;
  if (!st || !st.scene || typeof window.THREE === "undefined") return LYOKO.debugSkeletons;
  const T = window.THREE;
  const ents = [...(st.warriors || []), ...(st.monsters || [])];
  for (const ent of ents) {
    const mod = ent.model;
    if (!mod || !mod.root) continue;
    if (LYOKO.debugSkeletons && mod.hasBones && !mod.skelHelper) {
      mod.skelHelper = new T.SkeletonHelper(mod.root);
      st.scene.add(mod.skelHelper);
    } else if (!LYOKO.debugSkeletons && mod.skelHelper) {
      st.scene.remove(mod.skelHelper);
      if (mod.skelHelper.dispose) mod.skelHelper.dispose();
      mod.skelHelper = null;
    }
  }
  return LYOKO.debugSkeletons;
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
function damp(a, b, lambda, dt) { return lerp(a, b, 1 - Math.exp(-lambda * dt)); }
function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
function dampAngle(a, b, lambda, dt) {
  return lerpAngle(a, b, 1 - Math.exp(-lambda * dt));
}

const LY_FIRE_SFX = ["ly_arrow", "ly_orb", "ly_fan", "ly_sabre", "ly_zwei"];
const LY_SKILL_SFX = ["ly_shield", "ly_wings", "ly_telek", "ly_sprint", "ly_smoke"];

function lyPlaySfx(kind, sub = 0) {
  if (typeof SFX === "undefined" || !SFX.play) return;
  try {
    if (kind === "fire") SFX.play(LY_FIRE_SFX[sub] || "shoot", { gap: 0.06 });
    else if (kind === "ability") SFX.play(LY_SKILL_SFX[sub] || "turbo", { gap: 0.08 });
    else if (kind === "jump") SFX.play("ly_jump", { gap: 0.08 });
    else if (kind === "pad") SFX.play("ly_pad", { gap: 0.12 });
    else if (kind === "step") SFX.play("ly_step", { gap: 0.16 });
    else if (kind === "land") SFX.play("ly_land", { gap: 0.12 });
    else if (kind === "hit") SFX.play("ly_hit", { gap: 0.06 });
    else if (kind === "deflect") SFX.play("ly_deflect", { gap: 0.07 });
    else if (kind === "mon_hit") SFX.play("ly_mon_hit", { gap: 0.05 });
    else if (kind === "crit") SFX.play("ly_crit", { gap: 0.06 });
    else if (kind === "mon_fire") SFX.play("ly_mon_fire", { gap: 0.11 });
    else if (kind === "mon_die") SFX.play("ly_mon_die", { gap: 0.08 });
    else if (kind === "virt") SFX.play("ly_virt", { gap: 0.18 });
    else if (kind === "devirt") SFX.play("ly_devirt", { gap: 0.10 });
    else if (kind === "wave") SFX.play("ly_wave", { gap: 0.3 });
    else if (kind === "pickup") SFX.play("pickup", { gap: 0.08 });
    else if (kind === "tower") SFX.play("ly_tower", { gap: 0.15 });
    else if (kind === "code_tick") SFX.play("ly_code_tick", { gap: 0.22 });
    else if (kind === "code_lyoko") SFX.play("ly_code_lyoko", { gap: 0.4 });
    else if (kind === "win") SFX.play("win");
  } catch (e) { /* audio not unlocked yet */ }
}

// ------------------------------------------------------------------ 2D Poster & Lobby Backdrop
LYOKO.backdrop = function (c, w, h, t, sectorOpt = 255) {
  const sec = LY_SECTORS[sectorOpt >= 0 && sectorOpt < 5 ? sectorOpt : 4];
  const accent = "#" + sec.edge.toString(16).padStart(6, "0");
  const topHex = "#" + sec.skyTop.toString(16).padStart(6, "0");
  const horHex = "#" + sec.skyHor.toString(16).padStart(6, "0");

  const grd = c.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, topHex);
  grd.addColorStop(0.58, horHex);
  grd.addColorStop(1, "#020712");
  c.fillStyle = grd;
  c.fillRect(0, 0, w, h);

  // Horizon atmospheric glow
  const hor = h * 0.62;
  const hGlow = c.createRadialGradient(w * 0.52, hor, 4, w * 0.52, hor, Math.max(w, h) * 0.55);
  hGlow.addColorStop(0, accent + "44");
  hGlow.addColorStop(1, "transparent");
  c.fillStyle = hGlow;
  c.fillRect(0, 0, w, h);

  // Digital Sea perspective wave grid
  c.save();
  c.strokeStyle = accent;
  c.lineWidth = 1.15;
  for (let i = -10; i <= 10; i++) {
    c.globalAlpha = 0.24 * (1 - Math.abs(i) / 12);
    c.beginPath();
    c.moveTo(w * 0.52 + i * 14, hor);
    c.lineTo(w * 0.52 + i * 96, h);
    c.stroke();
  }
  const shift = (t * 0.55) % 1;
  for (let j = 0; j < 11; j++) {
    const p = (j + shift) / 11;
    const y = hor + p * p * (h - hor);
    c.globalAlpha = 0.12 + p * 0.24;
    c.beginPath();
    for (let x = 0; x <= w; x += 24) {
      const wy = y + Math.sin(x * 0.03 + t * 2.4 + j) * (p * 3.5);
      if (x === 0) c.moveTo(x, wy); else c.lineTo(x, wy);
    }
    c.stroke();
  }

  // Spinning Carthage Celestial Core + X.A.N.A. / Lyoko Eye insignia
  const cx = w * 0.52, cy = h * 0.33, rad = Math.min(w, h) * 0.23;
  c.translate(cx, cy);
  c.globalAlpha = 0.34;
  for (let r = 0; r < 5; r++) {
    c.beginPath();
    const ang = t * 0.38 + r * 0.63;
    c.ellipse(0, 0, Math.abs(Math.cos(ang)) * rad + 8, rad, r * 0.22, 0, Math.PI * 2);
    c.stroke();
  }

  // Iconic multi-ring Eye emblem in the core
  const pulse = 1 + Math.sin(t * 2.8) * 0.05;
  c.save();
  c.scale(pulse, pulse);
  c.globalAlpha = 0.55;
  c.lineWidth = 2.2;
  c.beginPath(); c.arc(0, 0, rad * 0.36, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(0, 0, rad * 0.20, 0, Math.PI * 2); c.stroke();
  c.fillStyle = accent;
  c.beginPath(); c.arc(0, 0, rad * 0.08, 0, Math.PI * 2); c.fill();
  // Top bar & 3 lower prongs
  c.beginPath();
  c.moveTo(0, -rad * 0.36); c.lineTo(0, -rad * 0.60);
  c.moveTo(0, rad * 0.36); c.lineTo(0, rad * 0.62);
  c.moveTo(-rad * 0.22, rad * 0.30); c.lineTo(-rad * 0.38, rad * 0.52);
  c.moveTo(rad * 0.22, rad * 0.30); c.lineTo(rad * 0.38, rad * 0.52);
  c.stroke();
  c.restore();

  // Rising Supercomputer binary data streams
  c.globalAlpha = 0.65;
  c.fillStyle = accent;
  c.font = "700 10.5px monospace";
  for (let k = 0; k < 16; k++) {
    const bx = Math.sin(k * 7.3 + t * 0.25) * rad * 1.35;
    const by = rad * 0.85 - (((k * 37 + t * 28) % (rad * 1.75)));
    c.fillText((k + Math.floor(t * 3)) % 2 === 0 ? "10110" : "01001", bx, by);
  }
  c.restore();
};

// ------------------------------------------------------------------ Toon Gradients, Textures & Shaders
function makeToonGradient() {
  const T = window.THREE;
  const data = new Uint8Array([
    62, 68, 84, 255,
    126, 134, 152, 255,
    198, 206, 218, 255,
    255, 255, 255, 255,
  ]);
  const tex = new T.DataTexture(data, 4, 1, T.RGBAFormat);
  tex.minFilter = T.NearestFilter;
  tex.magFilter = T.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function makeBinaryTexture(accentHex = "#00e5ff") {
  const T = window.THREE;
  const cv = document.createElement("canvas");
  cv.width = 128; cv.height = 512;
  const c = cv.getContext("2d");
  c.fillStyle = "#030f1e";
  c.fillRect(0, 0, 128, 512);
  // Glowing vertical circuit channels
  c.strokeStyle = accentHex;
  c.globalAlpha = 0.28;
  c.lineWidth = 2;
  for (const x of [10, 64, 118]) {
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 512); c.stroke();
  }
  c.globalAlpha = 1.0;
  c.font = "700 20px monospace";
  c.textAlign = "center";
  for (let y = 20; y < 512; y += 24) {
    for (let x = 22; x < 120; x += 28) {
      const bit = ((x * 7 + y * 13) % 3 === 0) ? "1" : "0";
      c.fillStyle = bit === "1" ? "#b6fbff" : accentHex;
      c.globalAlpha = bit === "1" ? 0.92 : 0.48;
      c.fillText(bit, x, y);
    }
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function makePlatformTexture(sec) {
  const T = window.THREE;
  const cv = document.createElement("canvas");
  cv.width = 512; cv.height = 512;
  const c = cv.getContext("2d");
  const baseHex = "#" + sec.plat.toString(16).padStart(6, "0");
  const subHex = "#" + sec.platSub.toString(16).padStart(6, "0");
  const edgeHex = "#" + sec.edge.toString(16).padStart(6, "0");

  c.fillStyle = baseHex;
  c.fillRect(0, 0, 512, 512);

  const rng = mulberry32(101 + sec.id * 77);
  if (sec.id === 4) {
    // Sector 5 Carthage hexagonal & circuit floor tiles
    c.strokeStyle = subHex;
    c.lineWidth = 4;
    for (let i = 0; i <= 512; i += 64) {
      c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 512); c.stroke();
      c.beginPath(); c.moveTo(0, i); c.lineTo(512, i); c.stroke();
    }
    c.strokeStyle = edgeHex;
    c.globalAlpha = 0.42;
    c.lineWidth = 2;
    for (let k = 0; k < 18; k++) {
      const gx = Math.floor(rng() * 8) * 64;
      const gy = Math.floor(rng() * 8) * 64;
      c.strokeRect(gx + 8, gy + 8, 48, 48);
      c.beginPath();
      c.arc(gx + 32, gy + 32, 6, 0, Math.PI * 2);
      c.stroke();
    }
  } else if (sec.id === 2) {
    // Ice Sector crystalline glacier facets & frost veins
    for (let k = 0; k < 28; k++) {
      c.fillStyle = k % 2 === 0 ? "#bae6fd" : "#38bdf8";
      c.globalAlpha = 0.14;
      c.beginPath();
      const x = rng() * 512, y = rng() * 512;
      c.moveTo(x, y);
      c.lineTo(x + (rng() - 0.5) * 180, y + (rng() - 0.5) * 180);
      c.lineTo(x + (rng() - 0.5) * 180, y + (rng() - 0.5) * 180);
      c.closePath();
      c.fill();
    }
    c.strokeStyle = "#f0f9ff";
    c.globalAlpha = 0.35;
    c.lineWidth = 1.6;
    for (let k = 0; k < 16; k++) {
      c.beginPath();
      let x = rng() * 512, y = rng() * 512;
      c.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (rng() - 0.5) * 90;
        y += (rng() - 0.5) * 90;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  } else {
    // Forest moss/stone, Desert sandstone strata, or Mountain slate slabs + digital Lyoko grid seams
    for (let k = 0; k < 36; k++) {
      c.fillStyle = k % 3 === 0 ? edgeHex : subHex;
      c.globalAlpha = k % 3 === 0 ? 0.08 : 0.16;
      const rx = rng() * 480, ry = rng() * 480, rw = 36 + rng() * 96, rh = 28 + rng() * 86;
      c.fillRect(rx, ry, rw, rh);
    }
    c.strokeStyle = edgeHex;
    c.globalAlpha = 0.22;
    c.lineWidth = 1.5;
    for (let i = 0; i <= 512; i += 128) {
      c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 512); c.stroke();
      c.beginPath(); c.moveTo(0, i); c.lineTo(512, i); c.stroke();
    }
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function buildSkyDome(sec) {
  const T = window.THREE;
  const uniforms = {
    uTime: { value: 0 },
    uTop: { value: new T.Color(sec.skyTop) },
    uHor: { value: new T.Color(sec.skyHor) },
    uBot: { value: new T.Color(sec.skyBot) },
    uAccent: { value: new T.Color(sec.edge) },
    uAccent2: { value: new T.Color(sec.accent || sec.edge) },
  };
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTop;
      uniform vec3 uHor;
      uniform vec3 uBot;
      uniform vec3 uAccent;
      uniform vec3 uAccent2;
      varying vec3 vDir;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      void main() {
        float y = vDir.y;
        vec3 col = y >= 0.0
          ? mix(uHor, uTop, pow(clamp(y, 0.0, 1.0), 0.52))
          : mix(uHor, uBot, pow(clamp(-y * 2.2, 0.0, 1.0), 0.7));

        float ang = atan(vDir.z, vDir.x);

        // Volumetric cyber-nebula clouds drifting across upper hemisphere
        if (y > -0.08) {
          vec2 cuv = vec2(ang * 2.4 + uTime * 0.018, y * 4.2 - uTime * 0.012);
          float n1 = vnoise(cuv * 1.8);
          float n2 = vnoise(cuv * 3.9 + vec2(4.2, -uTime * 0.03));
          float neb = smoothstep(0.36, 0.86, n1 * 0.65 + n2 * 0.35);
          float nebMask = smoothstep(-0.04, 0.25, y) * smoothstep(0.95, 0.38, y);
          col += mix(uAccent, uAccent2, n2) * neb * nebMask * 0.22;
        }

        // Radiant horizon halo + subtle cyber latitude rings
        float hBand = exp(-abs(y + 0.015) * 16.0);
        col += uAccent * hBand * 0.36;
        float latRing = exp(-abs(y - 0.28) * 90.0) + exp(-abs(y - 0.56) * 110.0) * 0.6;
        col += uAccent2 * latRing * (0.10 + 0.06 * sin(ang * 8.0 + uTime * 1.2));

        // Vertical Supercomputer data aurora curtains
        float colIdx = floor((ang + 3.14159265) * 22.0);
        float speed = 0.35 + hash(vec2(colIdx, 1.0)) * 0.75;
        float stream = sin(y * 30.0 - uTime * speed * 3.2 + colIdx * 2.1);
        float mask = smoothstep(0.02, 0.42, y) * smoothstep(0.94, 0.32, y);
        float isLit = step(0.56, hash(vec2(colIdx, floor(uTime * 0.28 + hash(vec2(colIdx, 3.0)) * 6.0))));
        col += mix(uAccent, uAccent2, 0.4) * max(0.0, stream) * mask * (0.09 + isLit * 0.19);

        // Twinkling distant cyber-stars & floating data motes
        vec2 starUv = vec2(floor(ang * 110.0), floor(y * 110.0));
        float st = step(0.990, hash(starUv)) * smoothstep(0.06, 0.48, y);
        col += mix(vec3(1.0), uAccent2, 0.5) * st * (0.5 + 0.5 * sin(uTime * 2.8 + starUv.x));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new T.Mesh(new T.SphereGeometry(520, 36, 24), mat);
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

function buildDigitalSea(sec, isCoop) {
  const T = window.THREE;
  const uniforms = {
    uTime: { value: 0 },
    uDeep: { value: new T.Color(sec.seaDeep) },
    uGrid: { value: new T.Color(isCoop ? 0xff2a4b : sec.seaGrid) },
    uAccent: { value: new T.Color(sec.seaGrid) },
    uCrest: { value: new T.Color(sec.seaCrest) },
    uFog: { value: new T.Color(sec.fog) },
  };
  const mat = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    uniforms,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorld;
      varying float vWave;
      void main() {
        vec3 p = position;
        float d = length(p.xy);
        float w1 = sin(p.x * 0.11 + uTime * 1.55) * cos(p.y * 0.09 - uTime * 1.25);
        float w2 = sin((p.x + p.y) * 0.23 - uTime * 2.3) * 0.48;
        float w3 = cos((p.x - p.y * 1.3) * 0.36 + uTime * 3.1) * 0.22;
        float amp = smoothstep(380.0, 34.0, d) * 0.82;
        p.z += (w1 + w2 + w3) * amp;
        vWave = w1 + w2 + w3;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uGrid;
      uniform vec3 uAccent;
      uniform vec3 uCrest;
      uniform vec3 uFog;
      varying vec3 vWorld;
      varying float vWave;
      void main() {
        float dist = length(vWorld.xz);
        vec2 uv = vWorld.xz * 0.16;
        vec2 gv = abs(fract(uv + vec2(uTime * 0.07, uTime * 0.10)) - 0.5);
        float line1 = 1.0 - smoothstep(0.0, 0.048, min(gv.x, gv.y));

        vec2 uv2 = vWorld.xz * 0.042;
        vec2 gv2 = abs(fract(uv2 - vec2(0.0, uTime * 0.045)) - 0.5);
        float line2 = 1.0 - smoothstep(0.0, 0.032, min(gv2.x, gv2.y));

        // Outward Supercomputer / X.A.N.A. sonar wave rings from Way Tower core
        float sonar = pow(max(0.0, sin(dist * 0.18 - uTime * 2.8)), 10.0) * smoothstep(220.0, 18.0, dist);
        float pulse = 0.5 + 0.5 * sin(dist * 0.13 - uTime * 2.4);
        vec3 gridCol = mix(uAccent, uGrid, 0.45 + 0.42 * pulse);

        vec3 col = uDeep;
        col += gridCol * line1 * 0.58;
        col += uCrest * line2 * 0.46;
        col += mix(uGrid, uCrest, 0.5) * sonar * 0.38;
        col += uCrest * smoothstep(0.38, 1.32, vWave) * 0.34;

        float fogF = smoothstep(55.0, 340.0, dist);
        col = mix(col, uFog, fogF * 0.84);
        float alpha = mix(0.94, 0.0, smoothstep(225.0, 375.0, dist));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const geo = new T.PlaneGeometry(760, 760, 96, 96);
  const mesh = new T.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -8.5;
  return { mesh, uniforms };
}

function buildEnergyBridgeMaterial(sec) {
  const T = window.THREE;
  const uniforms = {
    uTime: { value: 0 },
    uCol: { value: new T.Color(sec.edge) },
    uGlow: { value: new T.Color(sec.accent || 0xffffff) },
  };
  const mat = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uCol;
      uniform vec3 uGlow;
      varying vec2 vUv;
      void main() {
        float x = abs(vUv.x - 0.5) * 2.0;
        float rail = smoothstep(0.72, 0.96, x);
        float chev = sin((vUv.y * 16.0 - x * 2.4) - uTime * 5.2);
        float chevBand = smoothstep(0.55, 0.96, chev) * (1.0 - rail * 0.5);
        float grid = 1.0 - smoothstep(0.0, 0.06, abs(fract(vUv.y * 12.0 - uTime * 0.8) - 0.5));
        vec3 col = mix(uCol, uGlow, rail * 0.6 + chevBand * 0.5);
        float alpha = 0.16 + rail * 0.56 + chevBand * 0.28 + grid * 0.10;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
  return { mat, uniforms };
}

// ------------------------------------------------------------------ GLTFLoader KHR_materials_pbrSpecularGlossiness & Caching
class GLTFSpecGlossExtension {
  constructor(parser) {
    this.parser = parser;
    this.name = "KHR_materials_pbrSpecularGlossiness";
  }
  getMaterialType(materialIndex) {
    const matDef = this.parser.json.materials?.[materialIndex];
    if (!matDef?.extensions?.[this.name]) return null;
    return window.THREE.MeshStandardMaterial;
  }
  extendMaterialParams(materialIndex, materialParams) {
    const T = window.THREE;
    const matDef = this.parser.json.materials?.[materialIndex];
    const ext = matDef?.extensions?.[this.name];
    if (!ext) return Promise.resolve();
    const pending = [];
    const df = ext.diffuseFactor || [1, 1, 1, 1];
    materialParams.color = new T.Color().setRGB(df[0], df[1], df[2], T.LinearSRGBColorSpace);
    materialParams.opacity = df[3] !== undefined ? df[3] : 1.0;
    if (materialParams.opacity < 0.995 || matDef.alphaMode === "BLEND") {
      materialParams.transparent = true;
      materialParams.depthWrite = materialParams.opacity > 0.75;
    } else if (matDef.alphaMode === "MASK") {
      materialParams.alphaTest = matDef.alphaCutoff !== undefined ? matDef.alphaCutoff : 0.5;
    }
    const gloss = ext.glossinessFactor !== undefined ? ext.glossinessFactor : 0.6;
    materialParams.roughness = clamp(1.0 - gloss * 0.62, 0.24, 0.88);
    materialParams.metalness = 0.06;
    if (ext.diffuseTexture !== undefined) {
      pending.push(this.parser.assignTexture(materialParams, "map", ext.diffuseTexture, T.SRGBColorSpace));
    }
    return Promise.all(pending);
  }
}

function createGltfLoader() {
  const loader = new window.THREE.GLTFLoader();
  if (typeof loader.register === "function") {
    loader.register((parser) => new GLTFSpecGlossExtension(parser));
  }
  return loader;
}

function markCachedTree(root) {
  root.traverse((n) => {
    if (n.geometry) n.geometry.userData._lyCached = true;
    if (n.material) {
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      for (const m of mats) {
        m.userData._lyCached = true;
        if (m.map) m.map.userData._lyCached = true;
        if (m.emissiveMap) m.emissiveMap.userData._lyCached = true;
        if (m.normalMap) m.normalMap.userData._lyCached = true;
        if (m.roughnessMap) m.roughnessMap.userData._lyCached = true;
        if (m.metalnessMap) m.metalnessMap.userData._lyCached = true;
      }
    }
  });
}

function cloneCachedScene(srcScene, cloneMats = true) {
  const T = window.THREE;
  const clone = srcScene.clone(true);
  const srcToDst = new Map();
  const srcSkinned = [];
  const dstSkinned = [];
  const walkPair = (a, b) => {
    srcToDst.set(a, b);
    if (a.isSkinnedMesh && b.isSkinnedMesh) {
      srcSkinned.push(a);
      dstSkinned.push(b);
    }
    const len = Math.min(a.children.length, b.children.length);
    for (let i = 0; i < len; i++) walkPair(a.children[i], b.children[i]);
  };
  walkPair(srcScene, clone);

  if (srcSkinned.length > 0) {
    const skelMap = new Map();
    for (let i = 0; i < srcSkinned.length; i++) {
      const sMesh = srcSkinned[i];
      const dMesh = dstSkinned[i];
      const sSkel = sMesh.skeleton;
      if (!sSkel) continue;
      let dSkel = skelMap.get(sSkel);
      if (!dSkel) {
        const dBones = sSkel.bones.map((b) => srcToDst.get(b) || b);
        const dInvs = sSkel.boneInverses.map((m) => m.clone());
        dSkel = new T.Skeleton(dBones, dInvs);
        skelMap.set(sSkel, dSkel);
      }
      dMesh.bind(dSkel, sMesh.bindMatrix.clone());
      dMesh.frustumCulled = false;
    }
  }

  if (cloneMats) {
    clone.traverse((n) => {
      if (n.isMesh && n.material) {
        if (Array.isArray(n.material)) {
          n.material = n.material.map((m) => m.clone());
        } else {
          n.material = n.material.clone();
        }
      }
    });
  }
  return clone;
}

function buildSectorEnvMap(renderer, sec) {
  const T = window.THREE;
  if (typeof T.PMREMGenerator !== "function") return null;
  try {
    const pmrem = new T.PMREMGenerator(renderer);
    const envScene = new T.Scene();
    envScene.background = new T.Color(sec.skyHor);
    const skyBox = new T.Mesh(
      new T.BoxGeometry(20, 20, 20),
      [
        new T.MeshBasicMaterial({ color: sec.skyHor, side: T.BackSide }),
        new T.MeshBasicMaterial({ color: sec.skyHor, side: T.BackSide }),
        new T.MeshBasicMaterial({ color: 0xffffff, side: T.BackSide }),
        new T.MeshBasicMaterial({ color: sec.plat, side: T.BackSide }),
        new T.MeshBasicMaterial({ color: sec.edge, side: T.BackSide }),
        new T.MeshBasicMaterial({ color: sec.skyTop, side: T.BackSide }),
      ],
    );
    envScene.add(skyBox);
    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    skyBox.geometry.dispose();
    skyBox.material.forEach((m) => m.dispose());
    return rt;
  } catch (e) {
    return null;
  }
}

function smoothstepJS(e0, e1, x) {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

// ------------------------------------------------------------------ Procedural Skeletal Auto-Rigger (THREE.Bone + SkinnedMesh + AnimationClip)
const _SKIN_PIDX = new Int32Array(16);
const _SKIN_PWGT = new Float32Array(16);

function assignTop4SkinWeightsBuf(skinIdx, skinWgt, vi, pLen) {
  let n = 0;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
  let w0 = 0, w1 = 0, w2 = 0, w3 = 0;
  for (let i = 0; i < pLen; i++) {
    const bi = _SKIN_PIDX[i];
    const wi = _SKIN_PWGT[i];
    if (wi <= 1e-5) continue;
    if (wi > w0) {
      b3 = b2; w3 = w2; b2 = b1; w2 = w1; b1 = b0; w1 = w0; b0 = bi; w0 = wi; n++;
    } else if (wi > w1) {
      b3 = b2; w3 = w2; b2 = b1; w2 = w1; b1 = bi; w1 = wi; n++;
    } else if (wi > w2) {
      b3 = b2; w3 = w2; b2 = bi; w2 = wi; n++;
    } else if (wi > w3) {
      b3 = bi; w3 = wi; n++;
    }
  }
  const sum = w0 + w1 + w2 + w3;
  const o = vi * 4;
  if (n === 0 || sum <= 1e-6) {
    skinIdx[o] = 0; skinIdx[o + 1] = 0; skinIdx[o + 2] = 0; skinIdx[o + 3] = 0;
    skinWgt[o] = 1; skinWgt[o + 1] = 0; skinWgt[o + 2] = 0; skinWgt[o + 3] = 0;
  } else {
    const inv = 1.0 / sum;
    skinIdx[o] = b0; skinIdx[o + 1] = b1; skinIdx[o + 2] = b2; skinIdx[o + 3] = b3;
    skinWgt[o] = w0 * inv; skinWgt[o + 1] = w1 * inv; skinWgt[o + 2] = w2 * inv; skinWgt[o + 3] = w3 * inv;
  }
}

function batchNormalizedMeshes(items) {
  const T = window.THREE;
  if (items.length <= 14) return items;
  const buckets = new Map();
  const passthrough = [];
  for (const it of items) {
    const g = it.geo;
    if (Array.isArray(it.mat) || (g.groups && g.groups.length > 0) || !g.attributes?.position) {
      passthrough.push(it);
      continue;
    }
    const uvSize = g.attributes.uv ? g.attributes.uv.itemSize : 0;
    const key = `${it.mat?.uuid || "m"}|${g.index ? "I" : "N"}|${uvSize}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(it);
  }
  const out = [...passthrough];
  for (const list of buckets.values()) {
    if (list.length === 1) { out.push(list[0]); continue; }
    let totalV = 0, totalI = 0;
    const hasIdx = !!list[0].geo.index;
    const uvSize = list[0].geo.attributes.uv ? list[0].geo.attributes.uv.itemSize : 0;
    for (const it of list) {
      totalV += it.geo.attributes.position.count;
      if (hasIdx) totalI += it.geo.index.count;
    }
    const posArr = new Float32Array(totalV * 3);
    const norArr = new Float32Array(totalV * 3);
    const uvArr = uvSize > 0 ? new Float32Array(totalV * uvSize) : null;
    const idxArr = hasIdx ? (totalV > 65535 ? new Uint32Array(totalI) : new Uint16Array(totalI)) : null;

    let vOff = 0, iOff = 0;
    for (const it of list) {
      const g = it.geo;
      const p = g.attributes.position;
      const n = g.attributes.normal;
      const u = g.attributes.uv;
      if (!p.isInterleavedBufferAttribute && p.itemSize === 3) {
        posArr.set(p.array.subarray(0, p.count * 3), vOff * 3);
      } else {
        for (let i = 0; i < p.count; i++) {
          const b3 = (vOff + i) * 3;
          posArr[b3] = p.getX(i); posArr[b3 + 1] = p.getY(i); posArr[b3 + 2] = p.getZ(i);
        }
      }
      if (n && !n.isInterleavedBufferAttribute && n.itemSize === 3) {
        norArr.set(n.array.subarray(0, p.count * 3), vOff * 3);
      } else {
        for (let i = 0; i < p.count; i++) {
          const b3 = (vOff + i) * 3;
          if (n) { norArr[b3] = n.getX(i); norArr[b3 + 1] = n.getY(i); norArr[b3 + 2] = n.getZ(i); }
          else { norArr[b3 + 1] = 1; }
        }
      }
      if (uvArr && u) {
        if (!u.isInterleavedBufferAttribute && u.itemSize === uvSize) {
          uvArr.set(u.array.subarray(0, p.count * uvSize), vOff * uvSize);
        } else {
          for (let i = 0; i < p.count; i++) {
            const bu = (vOff + i) * uvSize;
            uvArr[bu] = u.getX(i);
            if (uvSize > 1) uvArr[bu + 1] = u.getY(i);
          }
        }
      }
      if (hasIdx && g.index) {
        const idx = g.index;
        const ia = idx.array;
        for (let k = 0; k < idx.count; k++) idxArr[iOff + k] = ia[k] + vOff;
        iOff += idx.count;
      }
      vOff += p.count;
      g.dispose();
    }
    const merged = new T.BufferGeometry();
    merged.setAttribute("position", new T.BufferAttribute(posArr, 3));
    merged.setAttribute("normal", new T.BufferAttribute(norArr, 3));
    if (uvArr) merged.setAttribute("uv", new T.BufferAttribute(uvArr, uvSize));
    if (idxArr) merged.setIndex(new T.BufferAttribute(idxArr, 1));
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    out.push({ geo: merged, mat: list[0].mat });
  }
  return out;
}

function extractNormalizedMeshes(srcScene, targetH) {
  const T = window.THREE;
  srcScene.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(srcScene);
  const size = new T.Vector3();
  const center = new T.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const H0 = Math.max(0.05, size.y || size.x || size.z || 1.0);
  const sc = targetH / H0;
  const normMat = new T.Matrix4().makeScale(sc, sc, sc).setPosition(-center.x * sc, -box.min.y * sc, -center.z * sc);

  const rawItems = [];
  const mMat = new T.Matrix4();
  srcScene.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const g = n.geometry.clone();
    mMat.multiplyMatrices(normMat, n.matrixWorld);
    g.applyMatrix4(mMat);
    if (!g.attributes.normal) g.computeVertexNormals();
    const srcMat = n.material || new T.MeshStandardMaterial();
    rawItems.push({ geo: g, mat: srcMat });
  });
  const batched = batchNormalizedMeshes(rawItems).map((it) => ({
    geo: it.geo,
    mat: Array.isArray(it.mat) ? it.mat.map((m) => m.clone()) : it.mat.clone(),
  }));
  return {
    items: batched,
    aspect: (size.x || 0) / H0,
    depthAspect: (size.z || 0) / H0,
    H: targetH,
  };
}

function makeQuatTrack(boneName, times, eulerFrames) {
  const T = window.THREE;
  const vals = new Float32Array(times.length * 4);
  const e = new T.Euler(0, 0, 0, "XYZ");
  const q = new T.Quaternion();
  let px = 0, py = 0, pz = 0, pw = 1;
  for (let i = 0; i < times.length; i++) {
    const f = eulerFrames[i];
    e.set(f[0] || 0, f[1] || 0, f[2] || 0, f[3] || "XYZ");
    q.setFromEuler(e);
    if (i > 0 && (px * q.x + py * q.y + pz * q.z + pw * q.w) < 0) {
      q.set(-q.x, -q.y, -q.z, -q.w);
    }
    px = q.x; py = q.y; pz = q.z; pw = q.w;
    vals[i * 4] = q.x; vals[i * 4 + 1] = q.y; vals[i * 4 + 2] = q.z; vals[i * 4 + 3] = q.w;
  }
  return new T.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, vals);
}

function makePosTrack(boneName, times, posFrames) {
  const T = window.THREE;
  const vals = new Float32Array(times.length * 3);
  for (let i = 0; i < times.length; i++) {
    vals[i * 3] = posFrames[i][0];
    vals[i * 3 + 1] = posFrames[i][1];
    vals[i * 3 + 2] = posFrames[i][2];
  }
  return new T.VectorKeyframeTrack(`${boneName}.position`, times, vals);
}

function buildHumanoidAnimationClips(H, isTPose, slug) {
  const T = window.THREE;
  const hipY = 0.50 * H;
  // T-pose arms drop ~1.14 rad around Z so arms rest naturally at the warrior's sides
  const dropL = isTPose ? -1.14 : -0.06;
  const dropR = isTPose ? 1.14 : 0.06;
  const curlAxis = isTPose ? "Y" : "X";
  const fCurl = (amt, sideSign) => (curlAxis === "Y" ? [0, -sideSign * amt, 0] : [-amt, 0, 0]);

  // 1. IDLE (2.4s smooth breathing, combat-ready stance & subtle look)
  const stBias = slug === "ulrich" ? 0.12 : (slug === "odd" ? 0.08 : (slug === "william" ? -0.10 : 0.04));
  const tIdle = [0, 0.6, 1.2, 1.8, 2.4];
  const idleClip = new T.AnimationClip("idle", 2.4, [
    makePosTrack("Hips", tIdle, [
      [0, hipY, 0], [0.006 * H, hipY + 0.008 * H, 0], [0, hipY - 0.004 * H, 0], [-0.006 * H, hipY + 0.008 * H, 0], [0, hipY, 0],
    ]),
    makeQuatTrack("Hips", tIdle, [[0, stBias, 0], [0, stBias + 0.02, 0.018], [0, stBias, 0], [0, stBias - 0.02, -0.018], [0, stBias, 0]]),
    makeQuatTrack("Spine", tIdle, [[0.02, 0, 0], [0.035, -0.015, -0.01], [0.02, 0, 0], [0.035, 0.015, 0.01], [0.02, 0, 0]]),
    makeQuatTrack("Chest", tIdle, [[0.02, -stBias * 0.4, 0], [-0.015, -stBias * 0.4, 0], [0.025, -stBias * 0.4, 0], [-0.015, -stBias * 0.4, 0], [0.02, -stBias * 0.4, 0]]),
    makeQuatTrack("Head", tIdle, [[0, -stBias * 0.5, 0], [-0.02, -stBias * 0.5 + 0.05, 0], [0.01, -stBias * 0.5, 0], [-0.02, -stBias * 0.5 - 0.05, 0], [0, -stBias * 0.5, 0]]),
    makeQuatTrack("UpperArm_L", tIdle, [[-0.08, 0, dropL], [-0.12, 0, dropL - 0.03], [-0.08, 0, dropL], [-0.11, 0, dropL - 0.02], [-0.08, 0, dropL]]),
    makeQuatTrack("UpperArm_R", tIdle, [[-0.12, 0, dropR], [-0.08, 0, dropR + 0.03], [-0.12, 0, dropR], [-0.09, 0, dropR + 0.02], [-0.12, 0, dropR]]),
    makeQuatTrack("Forearm_L", tIdle, [fCurl(0.24, 1), fCurl(0.28, 1), fCurl(0.24, 1), fCurl(0.27, 1), fCurl(0.24, 1)]),
    makeQuatTrack("Forearm_R", tIdle, [fCurl(0.30, -1), fCurl(0.26, -1), fCurl(0.30, -1), fCurl(0.28, -1), fCurl(0.30, -1)]),
    makeQuatTrack("Thigh_L", tIdle, [[-0.05, 0, 0.02], [-0.07, 0, 0.02], [-0.05, 0, 0.02], [-0.06, 0, 0.02], [-0.05, 0, 0.02]]),
    makeQuatTrack("Thigh_R", tIdle, [[0.03, 0, -0.02], [0.04, 0, -0.02], [0.03, 0, -0.02], [0.04, 0, -0.02], [0.03, 0, -0.02]]),
    makeQuatTrack("Shin_L", tIdle, [[0.08, 0, 0], [0.11, 0, 0], [0.08, 0, 0], [0.10, 0, 0], [0.08, 0, 0]]),
    makeQuatTrack("Shin_R", tIdle, [[0.05, 0, 0], [0.07, 0, 0], [0.05, 0, 0], [0.06, 0, 0], [0.05, 0, 0]]),
  ]);

  // 2. RUN & 3. SPRINT (8-phase athletic gait cycle with full knee/elbow/ankle flexion & hip bounce)
  function makeGaitClip(clipName, dur, strideAmp, kneeMax, armAmp, lean, bounceH) {
    const N = 8;
    const times = [];
    const hipPos = [], hipQ = [], spineQ = [], chestQ = [], headQ = [];
    const uArmL = [], uArmR = [], fArmL = [], fArmR = [];
    const thL = [], thR = [], shL = [], shR = [], ftL = [], ftR = [];
    const armDropL = isTPose ? -1.06 : -0.05;
    const armDropR = isTPose ? 1.06 : 0.05;

    for (let i = 0; i <= N; i++) {
      const ph = (i / N) * Math.PI * 2;
      times.push((i / N) * dur);
      const sL = Math.sin(ph);        // +1: Left leg forward (+Z), Right arm forward
      const cL = Math.cos(ph);
      const bounce = Math.abs(Math.sin(ph)) * bounceH * H - bounceH * 0.35 * H;

      hipPos.push([Math.sin(ph) * 0.012 * H, hipY + bounce, 0]);
      hipQ.push([lean * 0.35, -sL * 0.11, cL * 0.045]);
      spineQ.push([lean * 0.55, sL * 0.12, -cL * 0.03]);
      chestQ.push([lean * 0.50, sL * 0.14, 0]);
      headQ.push([-lean * 0.75, -sL * 0.08, 0]);

      // Thighs: negative rx swings leg FORWARD (+Z), positive rx swings leg BACKWARD (-Z)
      const thLx = -sL * strideAmp;
      const thRx = sL * strideAmp;
      thL.push([thLx, 0, 0.02]);
      thR.push([thRx, 0, -0.02]);

      // Knees (Shins): bend backward (+rx) strongly during forward recovery swing & push-off
      const kneeL = clamp(0.14 + Math.max(0, -cL) * kneeMax + Math.max(0, -sL) * 0.25, 0.06, 1.45);
      const kneeR = clamp(0.14 + Math.max(0, cL) * kneeMax + Math.max(0, sL) * 0.25, 0.06, 1.45);
      shL.push([kneeL, 0, 0]);
      shR.push([kneeR, 0, 0]);

      // Ankles: dorsiflex on forward reach, plantarflex on push-off
      ftL.push([sL * -0.22 + Math.max(0, -sL) * 0.28, 0, 0]);
      ftR.push([-sL * -0.22 + Math.max(0, sL) * 0.28, 0, 0]);

      // Opposite arms swing counter to legs with athletic elbow curl
      const armLx = sL * armAmp;   // when Left leg is forward (sL>0), Left arm swings back (+rx)
      const armRx = -sL * armAmp;  // and Right arm swings forward (-rx)
      uArmL.push([armLx, 0, armDropL]);
      uArmR.push([armRx, 0, armDropR]);
      fArmL.push(fCurl(0.52 + Math.max(0, -armLx) * 0.48, 1));
      fArmR.push(fCurl(0.52 + Math.max(0, -armRx) * 0.48, -1));
    }
    return new T.AnimationClip(clipName, dur, [
      makePosTrack("Hips", times, hipPos),
      makeQuatTrack("Hips", times, hipQ),
      makeQuatTrack("Spine", times, spineQ),
      makeQuatTrack("Chest", times, chestQ),
      makeQuatTrack("Head", times, headQ),
      makeQuatTrack("UpperArm_L", times, uArmL),
      makeQuatTrack("UpperArm_R", times, uArmR),
      makeQuatTrack("Forearm_L", times, fArmL),
      makeQuatTrack("Forearm_R", times, fArmR),
      makeQuatTrack("Thigh_L", times, thL),
      makeQuatTrack("Thigh_R", times, thR),
      makeQuatTrack("Shin_L", times, shL),
      makeQuatTrack("Shin_R", times, shR),
      makeQuatTrack("Foot_L", times, ftL),
      makeQuatTrack("Foot_R", times, ftR),
    ]);
  }
  const runClip = makeGaitClip("run", 0.66, 0.68, 0.88, 0.62, 0.16, 0.036);
  const sprintClip = makeGaitClip("sprint", 0.46, 0.92, 1.16, 0.86, 0.32, 0.048);

  // 4. JUMP / AIRBORNE (dynamic knee-tuck & aerial arm balance)
  const tJmp = [0, 0.45, 0.9];
  const jumpDropL = isTPose ? -0.72 : 0.35;
  const jumpDropR = isTPose ? 0.72 : -0.35;
  const jumpClip = new T.AnimationClip("jump", 0.9, [
    makePosTrack("Hips", tJmp, [[0, hipY + 0.04 * H, 0], [0, hipY + 0.06 * H, 0], [0, hipY + 0.04 * H, 0]]),
    makeQuatTrack("Spine", tJmp, [[0.10, 0, 0], [0.06, 0, 0], [0.10, 0, 0]]),
    makeQuatTrack("Chest", tJmp, [[0.08, 0, 0], [0.04, 0, 0], [0.08, 0, 0]]),
    makeQuatTrack("Head", tJmp, [[-0.12, 0, 0], [-0.08, 0, 0], [-0.12, 0, 0]]),
    makeQuatTrack("UpperArm_L", tJmp, [[-0.32, 0, jumpDropL], [-0.42, 0, jumpDropL + 0.06], [-0.32, 0, jumpDropL]]),
    makeQuatTrack("UpperArm_R", tJmp, [[-0.24, 0, jumpDropR], [-0.34, 0, jumpDropR - 0.06], [-0.24, 0, jumpDropR]]),
    makeQuatTrack("Forearm_L", tJmp, [fCurl(0.55, 1), fCurl(0.62, 1), fCurl(0.55, 1)]),
    makeQuatTrack("Forearm_R", tJmp, [fCurl(0.48, -1), fCurl(0.56, -1), fCurl(0.48, -1)]),
    makeQuatTrack("Thigh_L", tJmp, [[-0.78, 0, 0.04], [-0.86, 0, 0.04], [-0.78, 0, 0.04]]),
    makeQuatTrack("Shin_L", tJmp, [[1.12, 0, 0], [1.20, 0, 0], [1.12, 0, 0]]),
    makeQuatTrack("Thigh_R", tJmp, [[0.18, 0, -0.04], [0.12, 0, -0.04], [0.18, 0, -0.04]]),
    makeQuatTrack("Shin_R", tJmp, [[0.56, 0, 0], [0.64, 0, 0], [0.56, 0, 0]]),
    makeQuatTrack("Foot_L", tJmp, [[0.24, 0, 0], [0.28, 0, 0], [0.24, 0, 0]]),
    makeQuatTrack("Foot_R", tJmp, [[0.32, 0, 0], [0.35, 0, 0], [0.32, 0, 0]]),
  ]);

  // 5. HOVERBOARD / VEHICLE SURF STANCE (crouched sideways snowboarder balance!)
  const tHov = [0, 0.7, 1.4];
  const surfArmL = isTPose ? -0.58 : 0.48;
  const surfArmR = isTPose ? 0.62 : -0.44;
  const hoverClip = new T.AnimationClip("hoverboard", 1.4, [
    makePosTrack("Hips", tHov, [[0, hipY - 0.08 * H, 0], [0, hipY - 0.095 * H, 0], [0, hipY - 0.08 * H, 0]]),
    makeQuatTrack("Hips", tHov, [[0.06, 0.52, -0.05], [0.08, 0.54, -0.03], [0.06, 0.52, -0.05]]),
    makeQuatTrack("Spine", tHov, [[0.12, -0.18, 0], [0.14, -0.20, 0], [0.12, -0.18, 0]]),
    makeQuatTrack("Chest", tHov, [[0.10, -0.22, 0], [0.12, -0.22, 0], [0.10, -0.22, 0]]),
    makeQuatTrack("Head", tHov, [[-0.14, -0.12, 0.04], [-0.16, -0.12, 0.04], [-0.14, -0.12, 0.04]]),
    makeQuatTrack("UpperArm_L", tHov, [[-0.45, 0.18, surfArmL], [-0.50, 0.20, surfArmL], [-0.45, 0.18, surfArmL]]),
    makeQuatTrack("UpperArm_R", tHov, [[0.35, -0.18, surfArmR], [0.40, -0.20, surfArmR], [0.35, -0.18, surfArmR]]),
    makeQuatTrack("Forearm_L", tHov, [fCurl(0.42, 1), fCurl(0.48, 1), fCurl(0.42, 1)]),
    makeQuatTrack("Forearm_R", tHov, [fCurl(0.38, -1), fCurl(0.44, -1), fCurl(0.38, -1)]),
    makeQuatTrack("Thigh_L", tHov, [[-0.52, 0.08, 0.14], [-0.58, 0.08, 0.14], [-0.52, 0.08, 0.14]]),
    makeQuatTrack("Shin_L", tHov, [[0.64, 0, 0], [0.72, 0, 0], [0.64, 0, 0]]),
    makeQuatTrack("Thigh_R", tHov, [[-0.44, -0.08, -0.14], [-0.50, -0.08, -0.14], [-0.44, -0.08, -0.14]]),
    makeQuatTrack("Shin_R", tHov, [[0.58, 0, 0], [0.66, 0, 0], [0.58, 0, 0]]),
  ]);

  // 6. CHARACTER-SPECIFIC ATTACK CLIP (0.32s crisp combat action)
  const tAtk = [0, 0.09, 0.19, 0.32];
  let atkTracks;
  if (slug === "ulrich" || slug === "william") {
    const hvy = slug === "william" ? 1.25 : 1.0;
    atkTracks = [
      makeQuatTrack("Spine", tAtk, [[0.05, 0, 0], [-0.08, -0.35 * hvy, 0], [0.22 * hvy, 0.48 * hvy, 0], [0.05, 0, 0]]),
      makeQuatTrack("Chest", tAtk, [[0.05, 0, 0], [-0.10, -0.38 * hvy, 0], [0.24 * hvy, 0.52 * hvy, 0], [0.05, 0, 0]]),
      makeQuatTrack("UpperArm_R", tAtk, [
        [-0.2, 0, dropR],
        [-1.65, -0.35, isTPose ? 0.35 : -0.75],
        [-0.85, 0.65, isTPose ? 0.75 : -0.25],
        [-0.2, 0, dropR],
      ]),
      makeQuatTrack("Forearm_R", tAtk, [fCurl(0.35, -1), fCurl(0.75, -1), fCurl(0.18, -1), fCurl(0.35, -1)]),
      makeQuatTrack("UpperArm_L", tAtk, [[-0.15, 0, dropL], [0.28, 0, dropL + 0.15], [-0.45, 0, dropL], [-0.15, 0, dropL]]),
    ];
  } else if (slug === "aelita") {
    // Dual-palm Energy Field thrust
    atkTracks = [
      makeQuatTrack("Chest", tAtk, [[0.02, 0, 0], [-0.08, 0, 0], [0.16, 0, 0], [0.02, 0, 0]]),
      makeQuatTrack("UpperArm_L", tAtk, [[-0.1, 0, dropL], [-0.95, 0.25, isTPose ? -0.45 : 0.35], [-1.38, -0.15, isTPose ? -0.85 : 0.05], [-0.1, 0, dropL]]),
      makeQuatTrack("UpperArm_R", tAtk, [[-0.1, 0, dropR], [-0.95, -0.25, isTPose ? 0.45 : -0.35], [-1.38, 0.15, isTPose ? 0.85 : -0.05], [-0.1, 0, dropR]]),
      makeQuatTrack("Forearm_L", tAtk, [fCurl(0.28, 1), fCurl(0.82, 1), fCurl(0.12, 1), fCurl(0.28, 1)]),
      makeQuatTrack("Forearm_R", tAtk, [fCurl(0.28, -1), fCurl(0.82, -1), fCurl(0.12, -1), fCurl(0.28, -1)]),
    ];
  } else if (slug === "yumi") {
    // Crossing Twin Tessen Fan throw
    atkTracks = [
      makeQuatTrack("Chest", tAtk, [[0.04, 0, 0], [-0.05, -0.28, 0], [0.18, 0.34, 0], [0.04, 0, 0]]),
      makeQuatTrack("UpperArm_L", tAtk, [[-0.1, 0, dropL], [-1.15, -0.4, isTPose ? -0.55 : 0.3], [-1.25, 0.55, isTPose ? -0.35 : 0.5], [-0.1, 0, dropL]]),
      makeQuatTrack("UpperArm_R", tAtk, [[-0.1, 0, dropR], [-1.15, 0.4, isTPose ? 0.55 : -0.3], [-1.25, -0.55, isTPose ? 0.35 : -0.5], [-0.1, 0, dropR]]),
      makeQuatTrack("Forearm_L", tAtk, [fCurl(0.3, 1), fCurl(0.85, 1), fCurl(0.10, 1), fCurl(0.3, 1)]),
      makeQuatTrack("Forearm_R", tAtk, [fCurl(0.3, -1), fCurl(0.85, -1), fCurl(0.10, -1), fCurl(0.3, -1)]),
    ];
  } else {
    // Odd Laser Arrow gauntlet aim + snappy wrist recoil
    atkTracks = [
      makeQuatTrack("Chest", tAtk, [[0.04, 0, 0], [0.10, 0.24, 0], [0.04, 0.16, 0], [0.04, 0, 0]]),
      makeQuatTrack("UpperArm_R", tAtk, [[-0.12, 0, dropR], [-1.42, 0.12, isTPose ? 0.92 : -0.1], [-1.62, 0.12, isTPose ? 0.92 : -0.1], [-0.12, 0, dropR]]),
      makeQuatTrack("Forearm_R", tAtk, [fCurl(0.30, -1), fCurl(0.12, -1), fCurl(0.46, -1), fCurl(0.30, -1)]),
    ];
  }
  const attackClip = new T.AnimationClip("attack", 0.32, atkTracks);

  // 7. SIGNATURE ABILITY CLIP
  const tAb = [0, 0.45, 0.9];
  const abArmL = slug === "aelita" ? (isTPose ? -0.42 : 0.62) : (isTPose ? -0.78 : 0.22);
  const abArmR = slug === "aelita" ? (isTPose ? 0.42 : -0.62) : (isTPose ? 0.78 : -0.22);
  const abilityClip = new T.AnimationClip("ability", 0.9, [
    makeQuatTrack("Chest", tAb, [[-0.08, 0, 0], [-0.14, 0, 0], [-0.08, 0, 0]]),
    makeQuatTrack("Head", tAb, [[-0.10, 0, 0], [-0.16, 0, 0], [-0.10, 0, 0]]),
    makeQuatTrack("UpperArm_L", tAb, [[-0.55, 0, abArmL], [-0.72, 0, abArmL + 0.08], [-0.55, 0, abArmL]]),
    makeQuatTrack("UpperArm_R", tAb, [[-0.55, 0, abArmR], [-0.72, 0, abArmR - 0.08], [-0.55, 0, abArmR]]),
    makeQuatTrack("Forearm_L", tAb, [fCurl(0.45, 1), fCurl(0.65, 1), fCurl(0.45, 1)]),
    makeQuatTrack("Forearm_R", tAb, [fCurl(0.45, -1), fCurl(0.65, -1), fCurl(0.45, -1)]),
  ]);

  return [idleClip, runClip, sprintClip, jumpClip, hoverClip, attackClip, abilityClip];
}

function autoRigHumanoidTemplate(srcScene, targetH, slug) {
  const T = window.THREE;
  const { items, aspect, H } = extractNormalizedMeshes(srcScene, targetH);
  if (!items.length) return null;
  const isTPose = aspect >= 0.65;

  // Measure shoulder Y centerline from outstretched arm vertices when in T-pose
  let ySh = 0.725 * H;
  if (isTPose) {
    let shSum = 0, shCnt = 0;
    for (const it of items) {
      const pos = it.geo.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 1200));
      for (let i = 0; i < pos.count; i += step) {
        const ax = Math.abs(pos.getX(i)) / H;
        const ny = pos.getY(i) / H;
        if (ax > 0.16 && ny > 0.54 && ny < 0.84) {
          shSum += pos.getY(i);
          shCnt++;
        }
      }
    }
    if (shCnt >= 10) ySh = shSum / shCnt;
  }

  // Build 17-bone anatomical hierarchy
  const rigRoot = new T.Group();
  const mkBone = (nm, parent, x, y, z) => {
    const b = new T.Bone();
    b.name = nm;
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  const bHips = mkBone("Hips", rigRoot, 0, 0.50 * H, 0);
  const bSpine = mkBone("Spine", bHips, 0, 0.09 * H, 0);
  const bChest = mkBone("Chest", bSpine, 0, 0.11 * H, 0);
  const bNeck = mkBone("Neck", bChest, 0, 0.08 * H, 0);
  const bHead = mkBone("Head", bNeck, 0, 0.05 * H, 0);

  const shOffY = ySh - 0.70 * H;
  const bUArmL = mkBone("UpperArm_L", bChest, 0.105 * H, shOffY, 0);
  const bFArmL = isTPose
    ? mkBone("Forearm_L", bUArmL, 0.14 * H, 0, 0)
    : mkBone("Forearm_L", bUArmL, 0.045 * H, -0.18 * H, 0);
  const bHandL = isTPose
    ? mkBone("Hand_L", bFArmL, 0.12 * H, 0, 0)
    : mkBone("Hand_L", bFArmL, 0.035 * H, -0.15 * H, 0);

  const bUArmR = mkBone("UpperArm_R", bChest, -0.105 * H, shOffY, 0);
  const bFArmR = isTPose
    ? mkBone("Forearm_R", bUArmR, -0.14 * H, 0, 0)
    : mkBone("Forearm_R", bUArmR, -0.045 * H, -0.18 * H, 0);
  const bHandR = isTPose
    ? mkBone("Hand_R", bFArmR, -0.12 * H, 0, 0)
    : mkBone("Hand_R", bFArmR, -0.035 * H, -0.15 * H, 0);

  const bThighL = mkBone("Thigh_L", bHips, 0.055 * H, -0.01 * H, 0);
  const bShinL = mkBone("Shin_L", bThighL, 0, -0.22 * H, 0);
  const bFootL = mkBone("Foot_L", bShinL, 0, -0.19 * H, 0);

  const bThighR = mkBone("Thigh_R", bHips, -0.055 * H, -0.01 * H, 0);
  const bShinR = mkBone("Shin_R", bThighR, 0, -0.22 * H, 0);
  const bFootR = mkBone("Foot_R", bShinR, 0, -0.19 * H, 0);

  const bones = [
    bHips, bSpine, bChest, bNeck, bHead,
    bUArmL, bFArmL, bHandL,
    bUArmR, bFArmR, bHandR,
    bThighL, bShinL, bFootL,
    bThighR, bShinR, bFootR,
  ];
  rigRoot.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(bones);

  // Compute smooth multi-bone skin weights across every normalized mesh (zero heap allocations in tight loop)
  const invH = 1.0 / H;
  items.forEach((it, idx) => {
    const g = it.geo;
    const pos = g.attributes.position;
    const count = pos.count;
    const skinIdx = new Uint16Array(count * 4);
    const skinWgt = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      const nx = pos.getX(i) * invH;
      const ny = pos.getY(i) * invH;
      const ax = nx < 0 ? -nx : nx;
      let pLen = 0;

      let wArm = 0, tElb = 0, tWri = 0;
      if (isTPose) {
        wArm = smoothstepJS(0.092, 0.145, ax)
          * smoothstepJS(0.51, 0.57, ny)
          * (1.0 - smoothstepJS(0.785, 0.835, ny));
        tElb = smoothstepJS(0.215, 0.275, ax);
        tWri = smoothstepJS(0.335, 0.385, ax);
      } else {
        const innerX = lerp(0.096, 0.112, smoothstepJS(0.30, 0.72, ny));
        wArm = smoothstepJS(innerX - 0.012, innerX + 0.028, ax)
          * smoothstepJS(0.26, 0.31, ny)
          * (1.0 - smoothstepJS(0.74, 0.79, ny));
        tElb = 1.0 - smoothstepJS(0.50, 0.58, ny);
        tWri = 1.0 - smoothstepJS(0.36, 0.42, ny);
      }

      if (wArm > 1e-4) {
        const baseArm = nx >= 0 ? 5 : 8;
        _SKIN_PIDX[pLen] = baseArm; _SKIN_PWGT[pLen++] = wArm * (1.0 - tElb);
        _SKIN_PIDX[pLen] = baseArm + 1; _SKIN_PWGT[pLen++] = wArm * tElb * (1.0 - tWri);
        _SKIN_PIDX[pLen] = baseArm + 2; _SKIN_PWGT[pLen++] = wArm * tElb * tWri;
      }

      const wBody = 1.0 - wArm;
      if (wBody > 1e-4) {
        const wLegTot = 1.0 - smoothstepJS(0.45, 0.53, ny);
        if (wLegTot > 1e-4) {
          const wLeft = smoothstepJS(-0.018, 0.018, nx);
          const tKnee = 1.0 - smoothstepJS(0.23, 0.31, ny);
          const tAnk = 1.0 - smoothstepJS(0.06, 0.11, ny);
          const lwL = wBody * wLegTot * wLeft;
          if (lwL > 1e-4) {
            _SKIN_PIDX[pLen] = 11; _SKIN_PWGT[pLen++] = lwL * (1.0 - tKnee);
            _SKIN_PIDX[pLen] = 12; _SKIN_PWGT[pLen++] = lwL * tKnee * (1.0 - tAnk);
            _SKIN_PIDX[pLen] = 13; _SKIN_PWGT[pLen++] = lwL * tKnee * tAnk;
          }
          const lwR = wBody * wLegTot * (1.0 - wLeft);
          if (lwR > 1e-4) {
            _SKIN_PIDX[pLen] = 14; _SKIN_PWGT[pLen++] = lwR * (1.0 - tKnee);
            _SKIN_PIDX[pLen] = 15; _SKIN_PWGT[pLen++] = lwR * tKnee * (1.0 - tAnk);
            _SKIN_PIDX[pLen] = 16; _SKIN_PWGT[pLen++] = lwR * tKnee * tAnk;
          }
        }
        const wTorso = wBody * (1.0 - wLegTot);
        if (wTorso > 1e-4) {
          const tSp = smoothstepJS(0.51, 0.59, ny);
          const tCh = smoothstepJS(0.61, 0.69, ny);
          const tNk = smoothstepJS(0.75, 0.80, ny);
          const tHd = smoothstepJS(0.80, 0.85, ny);
          _SKIN_PIDX[pLen] = 0; _SKIN_PWGT[pLen++] = wTorso * (1.0 - tSp);
          _SKIN_PIDX[pLen] = 1; _SKIN_PWGT[pLen++] = wTorso * tSp * (1.0 - tCh);
          _SKIN_PIDX[pLen] = 2; _SKIN_PWGT[pLen++] = wTorso * tSp * tCh * (1.0 - tNk);
          _SKIN_PIDX[pLen] = 3; _SKIN_PWGT[pLen++] = wTorso * tSp * tCh * tNk * (1.0 - tHd);
          _SKIN_PIDX[pLen] = 4; _SKIN_PWGT[pLen++] = wTorso * tSp * tCh * tNk * tHd;
        }
      }
      assignTop4SkinWeightsBuf(skinIdx, skinWgt, i, pLen);
    }

    g.setAttribute("skinIndex", new T.Uint16BufferAttribute(skinIdx, 4));
    g.setAttribute("skinWeight", new T.Float32BufferAttribute(skinWgt, 4));
    const sm = new T.SkinnedMesh(g, it.mat);
    sm.name = `_lySkin_${idx}`;
    sm.castShadow = true;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
    rigRoot.add(sm);
    sm.bind(skeleton, new T.Matrix4());
  });

  markCachedTree(rigRoot);
  const animations = buildHumanoidAnimationClips(H, isTPose, slug);
  return { scene: rigRoot, animations };
}

function autoRigMonsterTemplate(srcScene, targetH, slug) {
  const T = window.THREE;
  const { items, H } = extractNormalizedMeshes(srcScene, targetH);
  if (!items.length) return null;

  const rigRoot = new T.Group();
  const mkBone = (nm, parent, x, y, z) => {
    const b = new T.Bone();
    b.name = nm;
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  let bones = [];
  let animations = [];
  let weightFn;

  if (slug === "krab") {
    // 9-bone 4-legged spider skeleton for Quest for Infinity Krab
    const bBody = mkBone("Body", rigRoot, 0, 0.72 * H, 0);
    const bHipFL = mkBone("Hip_FL", bBody, 0.20 * H, -0.10 * H, 0.20 * H);
    const bKneeFL = mkBone("Knee_FL", bHipFL, 0.24 * H, -0.26 * H, 0.18 * H);
    const bHipFR = mkBone("Hip_FR", bBody, -0.20 * H, -0.10 * H, 0.20 * H);
    const bKneeFR = mkBone("Knee_FR", bHipFR, -0.24 * H, -0.26 * H, 0.18 * H);
    const bHipBL = mkBone("Hip_BL", bBody, 0.20 * H, -0.10 * H, -0.18 * H);
    const bKneeBL = mkBone("Knee_BL", bHipBL, 0.24 * H, -0.26 * H, -0.18 * H);
    const bHipBR = mkBone("Hip_BR", bBody, -0.20 * H, -0.10 * H, -0.18 * H);
    const bKneeBR = mkBone("Knee_BR", bHipBR, -0.24 * H, -0.26 * H, -0.18 * H);
    bones = [bBody, bHipFL, bKneeFL, bHipFR, bKneeFR, bHipBL, bKneeBL, bHipBR, bKneeBR];
    weightFn = (nx, ny, nz, pairs) => {
      const wDome = smoothstepJS(0.60, 0.72, ny);
      if (wDome > 1e-4) pairs.push([0, wDome]);
      const wLegs = 1.0 - wDome;
      if (wLegs > 1e-4) {
        const wL = smoothstepJS(-0.04, 0.04, nx);
        const wF = smoothstepJS(-0.04, 0.04, nz);
        const tLower = 1.0 - smoothstepJS(0.28, 0.42, ny);
        const quads = [[wL * wF, 1], [(1 - wL) * wF, 3], [wL * (1 - wF), 5], [(1 - wL) * (1 - wF), 7]];
        for (const [qw, bi] of quads) {
          if (qw > 1e-4) {
            pairs.push([bi, wLegs * qw * (1 - tLower)]);
            pairs.push([bi + 1, wLegs * qw * tLower]);
          }
        }
      }
    };
    const tRun = [0, 0.14, 0.28, 0.42, 0.56];
    const tIdl = [0, 0.7, 1.4];
    const tAtk = [0, 0.10, 0.24, 0.40];
    animations = [
      new T.AnimationClip("idle", 1.4, [
        makePosTrack("Body", tIdl, [[0, 0.72 * H, 0], [0, 0.69 * H, 0], [0, 0.72 * H, 0]]),
        makeQuatTrack("Body", tIdl, [[0, 0, 0], [0.03, 0.02, 0], [0, 0, 0]]),
        makeQuatTrack("Knee_FL", tIdl, [[0, 0, -0.06], [0, 0, 0.05], [0, 0, -0.06]]),
        makeQuatTrack("Knee_FR", tIdl, [[0, 0, 0.06], [0, 0, -0.05], [0, 0, 0.06]]),
      ]),
      new T.AnimationClip("run", 0.56, [
        makePosTrack("Body", tRun, [[0, 0.72 * H, 0], [0, 0.76 * H, 0], [0, 0.71 * H, 0], [0, 0.76 * H, 0], [0, 0.72 * H, 0]]),
        makeQuatTrack("Body", tRun, [[0.05, 0, 0.05], [0.05, 0.04, 0], [0.05, 0, -0.05], [0.05, -0.04, 0], [0.05, 0, 0.05]]),
        makeQuatTrack("Hip_FL", tRun, [[-0.28, 0.22, -0.18], [0, 0, -0.28], [0.28, -0.22, 0.05], [0, 0, 0.08], [-0.28, 0.22, -0.18]]),
        makeQuatTrack("Knee_FL", tRun, [[0.18, 0, -0.1], [0.28, 0, -0.24], [-0.1, 0, 0.12], [0.05, 0, 0.05], [0.18, 0, -0.1]]),
        makeQuatTrack("Hip_BR", tRun, [[-0.28, -0.22, 0.18], [0, 0, 0.28], [0.28, 0.22, -0.05], [0, 0, -0.08], [-0.28, -0.22, 0.18]]),
        makeQuatTrack("Knee_BR", tRun, [[0.18, 0, 0.1], [0.28, 0, 0.24], [-0.1, 0, -0.12], [0.05, 0, -0.05], [0.18, 0, 0.1]]),
        makeQuatTrack("Hip_FR", tRun, [[0.28, 0.22, -0.05], [0, 0, -0.08], [-0.28, -0.22, 0.18], [0, 0, 0.28], [0.28, 0.22, -0.05]]),
        makeQuatTrack("Knee_FR", tRun, [[-0.1, 0, -0.12], [0.05, 0, -0.05], [0.18, 0, 0.1], [0.28, 0, 0.24], [-0.1, 0, -0.12]]),
        makeQuatTrack("Hip_BL", tRun, [[0.28, -0.22, 0.05], [0, 0, 0.08], [-0.28, 0.22, -0.18], [0, 0, -0.28], [0.28, -0.22, 0.05]]),
        makeQuatTrack("Knee_BL", tRun, [[-0.1, 0, 0.12], [0.05, 0, 0.05], [0.18, 0, -0.1], [0.28, 0, -0.24], [-0.1, 0, 0.12]]),
      ]),
      new T.AnimationClip("attack", 0.40, [
        makeQuatTrack("Body", tAtk, [[0, 0, 0], [-0.24, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
      ]),
    ];
  } else if (slug === "creeper") {
    // 7-bone serpentine spine/tail + claw forelimbs for Sector 5 Creeper
    const bPel = mkBone("Pelvis", rigRoot, 0, 0.46 * H, 0);
    const bTor = mkBone("Torso", bPel, 0, 0.18 * H, 0.18 * H);
    const bHd = mkBone("Head", bTor, 0, 0.16 * H, 0.18 * H);
    const bArmL = mkBone("Arm_L", bTor, 0.22 * H, -0.06 * H, 0.04 * H);
    const bArmR = mkBone("Arm_R", bTor, -0.22 * H, -0.06 * H, 0.04 * H);
    const bTl1 = mkBone("Tail1", bPel, 0, -0.14 * H, -0.32 * H);
    const bTl2 = mkBone("Tail2", bTl1, 0, -0.12 * H, -0.46 * H);
    bones = [bPel, bTor, bHd, bArmL, bArmR, bTl1, bTl2];
    weightFn = (nx, ny, nz, pairs) => {
      const wTail = 1.0 - smoothstepJS(-0.35, -0.02, nz);
      if (wTail > 1e-4) {
        const tTip = 1.0 - smoothstepJS(-0.85, -0.45, nz);
        pairs.push([5, wTail * (1 - tTip)]);
        pairs.push([6, wTail * tTip]);
      }
      const wFront = 1.0 - wTail;
      if (wFront > 1e-4) {
        const ax = Math.abs(nx);
        const wArm = smoothstepJS(0.16, 0.26, ax) * (1.0 - smoothstepJS(0.75, 0.85, ny));
        if (wArm > 1e-4) pairs.push([nx >= 0 ? 3 : 4, wFront * wArm]);
        const wCore = wFront * (1.0 - wArm);
        const tTor = smoothstepJS(0.45, 0.62, ny);
        const tHead = smoothstepJS(0.74, 0.86, ny);
        pairs.push([0, wCore * (1 - tTor)]);
        pairs.push([1, wCore * tTor * (1 - tHead)]);
        pairs.push([2, wCore * tTor * tHead]);
      }
    };
    const tSl = [0, 0.18, 0.36, 0.54, 0.72];
    const tAtk = [0, 0.11, 0.24, 0.38];
    const slitherClip = (nm, amp) => new T.AnimationClip(nm, 0.72, [
      makeQuatTrack("Pelvis", tSl, [[0, amp * 0.22, 0], [0, 0, 0], [0, -amp * 0.22, 0], [0, 0, 0], [0, amp * 0.22, 0]]),
      makeQuatTrack("Torso", tSl, [[0.06, -amp * 0.18, 0], [0.10, 0, 0], [0.06, amp * 0.18, 0], [0.10, 0, 0], [0.06, -amp * 0.18, 0]]),
      makeQuatTrack("Head", tSl, [[-0.06, 0, 0], [-0.10, amp * 0.12, 0], [-0.06, 0, 0], [-0.10, -amp * 0.12, 0], [-0.06, 0, 0]]),
      makeQuatTrack("Arm_L", tSl, [[-amp * 0.7, 0, 0], [0, 0, -0.15], [amp * 0.6, 0, 0], [0, 0, 0], [-amp * 0.7, 0, 0]]),
      makeQuatTrack("Arm_R", tSl, [[amp * 0.6, 0, 0], [0, 0, 0], [-amp * 0.7, 0, 0], [0, 0, 0.15], [amp * 0.6, 0, 0]]),
      makeQuatTrack("Tail1", tSl, [[0, amp * 0.48, 0], [0.06, 0, 0], [0, -amp * 0.48, 0], [0.06, 0, 0], [0, amp * 0.48, 0]]),
      makeQuatTrack("Tail2", tSl, [[0, -amp * 0.35, 0], [0, amp * 0.62, 0], [0, amp * 0.35, 0], [0, -amp * 0.62, 0], [0, -amp * 0.35, 0]]),
    ]);
    animations = [
      slitherClip("idle", 0.32),
      slitherClip("run", 0.78),
      new T.AnimationClip("attack", 0.38, [
        makeQuatTrack("Torso", tAtk, [[0.06, 0, 0], [-0.36, 0, 0], [0.34, 0, 0], [0.06, 0, 0]]),
        makeQuatTrack("Head", tAtk, [[-0.06, 0, 0], [-0.25, 0, 0], [0.22, 0, 0], [-0.06, 0, 0]]),
      ]),
    ];
  } else if (slug === "blok") {
    // 6-bone independent rotating cube head + 4 scuttling underside legs
    const bBase = mkBone("Base", rigRoot, 0, 0.28 * H, 0);
    const bCube = mkBone("CubeHead", bBase, 0, 0.32 * H, 0);
    const bL0 = mkBone("Leg_FL", bBase, 0.18 * H, 0, 0.18 * H);
    const bL1 = mkBone("Leg_FR", bBase, -0.18 * H, 0, 0.18 * H);
    const bL2 = mkBone("Leg_BL", bBase, 0.18 * H, 0, -0.18 * H);
    const bL3 = mkBone("Leg_BR", bBase, -0.18 * H, 0, -0.18 * H);
    bones = [bBase, bCube, bL0, bL1, bL2, bL3];
    weightFn = (nx, ny, nz, pairs) => {
      const wCube = smoothstepJS(0.32, 0.42, ny);
      if (wCube > 1e-4) pairs.push([1, wCube]);
      const wLegs = 1.0 - wCube;
      if (wLegs > 1e-4) {
        const bi = nx >= 0 ? (nz >= 0 ? 2 : 4) : (nz >= 0 ? 3 : 5);
        pairs.push([bi, wLegs]);
      }
    };
    const tRun = [0, 0.15, 0.30, 0.45, 0.60];
    const tIdl = [0, 0.8, 1.6];
    const tAtk = [0, 0.10, 0.25, 0.40];
    animations = [
      new T.AnimationClip("idle", 1.6, [
        makeQuatTrack("CubeHead", tIdl, [[0, 0, 0], [0.03, 0.18, -0.02], [0, 0, 0]]),
      ]),
      new T.AnimationClip("run", 0.60, [
        makePosTrack("Base", tRun, [[0, 0.28 * H, 0], [0, 0.31 * H, 0], [0, 0.28 * H, 0], [0, 0.31 * H, 0], [0, 0.28 * H, 0]]),
        makeQuatTrack("CubeHead", tRun, [[0.05, 0, 0], [0.05, 0.08, 0.03], [0.05, 0, 0], [0.05, -0.08, -0.03], [0.05, 0, 0]]),
        makeQuatTrack("Leg_FL", tRun, [[-0.38, 0, 0], [0, 0, 0], [0.38, 0, 0], [0, 0, 0], [-0.38, 0, 0]]),
        makeQuatTrack("Leg_BR", tRun, [[-0.38, 0, 0], [0, 0, 0], [0.38, 0, 0], [0, 0, 0], [-0.38, 0, 0]]),
        makeQuatTrack("Leg_FR", tRun, [[0.38, 0, 0], [0, 0, 0], [-0.38, 0, 0], [0, 0, 0], [0.38, 0, 0]]),
        makeQuatTrack("Leg_BL", tRun, [[0.38, 0, 0], [0, 0, 0], [-0.38, 0, 0], [0, 0, 0], [0.38, 0, 0]]),
      ]),
      new T.AnimationClip("attack", 0.40, [
        makeQuatTrack("CubeHead", tAtk, [[0, 0, 0], [-0.22, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
      ]),
    ];
  } else {
    // Megatank (batched hemispheres + pulsing X.A.N.A. core)
    const bRoot = mkBone("Root", rigRoot, 0, 0.50 * H, 0);
    const bShL = mkBone("Shell_L", bRoot, 0.16 * H, 0, 0);
    const bShR = mkBone("Shell_R", bRoot, -0.16 * H, 0, 0);
    const bCore = mkBone("Core", bRoot, 0, 0, 0);
    bones = [bRoot, bShL, bShR, bCore];
    weightFn = (nx, ny, nz, pairs) => {
      const wL = smoothstepJS(0.08, 0.18, nx);
      const wR = smoothstepJS(0.08, 0.18, -nx);
      const wC = Math.max(0, 1.0 - wL - wR);
      if (wL > 1e-4) pairs.push([1, wL]);
      if (wR > 1e-4) pairs.push([2, wR]);
      if (wC > 1e-4) pairs.push([3, wC]);
    };
    const tIdl = [0, 0.7, 1.4];
    const tRun = [0, 0.25, 0.5, 0.75, 1.0];
    const tAtk = [0, 0.12, 0.26, 0.44];
    animations = [
      new T.AnimationClip("idle", 1.4, [
        makePosTrack("Shell_L", tIdl, [[0.16 * H, 0, 0], [0.19 * H, 0, 0], [0.16 * H, 0, 0]]),
        makePosTrack("Shell_R", tIdl, [[-0.16 * H, 0, 0], [-0.19 * H, 0, 0], [-0.16 * H, 0, 0]]),
        makeQuatTrack("Shell_L", tIdl, [[0, 0, 0], [0, 0.08, -0.05], [0, 0, 0]]),
        makeQuatTrack("Shell_R", tIdl, [[0, 0, 0], [0, -0.08, 0.05], [0, 0, 0]]),
        makeQuatTrack("Core", tIdl, [[0, 0, 0], [0.05, 0, 0.03], [0, 0, 0]]),
      ]),
      new T.AnimationClip("run", 1.0, [
        makeQuatTrack("Root", tRun, [[0.10, 0, 0.04], [0.14, 0, 0], [0.10, 0, -0.04], [0.14, 0, 0], [0.10, 0, 0.04]]),
        makePosTrack("Shell_L", tRun, [[0.15 * H, 0, 0], [0.18 * H, 0, 0], [0.15 * H, 0, 0], [0.18 * H, 0, 0], [0.15 * H, 0, 0]]),
        makePosTrack("Shell_R", tRun, [[-0.15 * H, 0, 0], [-0.18 * H, 0, 0], [-0.15 * H, 0, 0], [-0.18 * H, 0, 0], [-0.15 * H, 0, 0]]),
        makeQuatTrack("Shell_L", tRun, [[0, 0.04, -0.03], [0, 0.14, -0.09], [0, 0.04, -0.03], [0, 0.14, -0.09], [0, 0.04, -0.03]]),
        makeQuatTrack("Shell_R", tRun, [[0, -0.04, 0.03], [0, -0.14, 0.09], [0, -0.04, 0.03], [0, -0.14, 0.09], [0, -0.04, 0.03]]),
      ]),
      new T.AnimationClip("attack", 0.44, [
        makePosTrack("Shell_L", tAtk, [[0.16 * H, 0, 0], [0.25 * H, 0, 0], [0.22 * H, 0, 0], [0.16 * H, 0, 0]]),
        makePosTrack("Shell_R", tAtk, [[-0.16 * H, 0, 0], [-0.25 * H, 0, 0], [-0.22 * H, 0, 0], [-0.16 * H, 0, 0]]),
        makeQuatTrack("Shell_L", tAtk, [[0, 0, 0], [0, 0.24, -0.14], [0, 0.18, -0.10], [0, 0, 0]]),
        makeQuatTrack("Shell_R", tAtk, [[0, 0, 0], [0, -0.24, 0.14], [0, -0.18, 0.10], [0, 0, 0]]),
        makeQuatTrack("Core", tAtk, [[0, 0, 0], [-0.24, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
      ]),
    ];
  }

  rigRoot.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(bones);
  const invH = 1.0 / H;
  let mLen = 0;
  const pushPair = { push(arr) { _SKIN_PIDX[mLen] = arr[0]; _SKIN_PWGT[mLen++] = arr[1]; } };
  items.forEach((it, idx) => {
    const g = it.geo;
    const pos = g.attributes.position;
    const count = pos.count;
    const skinIdx = new Uint16Array(count * 4);
    const skinWgt = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      mLen = 0;
      weightFn(pos.getX(i) * invH, pos.getY(i) * invH, pos.getZ(i) * invH, pushPair);
      assignTop4SkinWeightsBuf(skinIdx, skinWgt, i, mLen);
    }
    g.setAttribute("skinIndex", new T.Uint16BufferAttribute(skinIdx, 4));
    g.setAttribute("skinWeight", new T.Float32BufferAttribute(skinWgt, 4));
    const sm = new T.SkinnedMesh(g, it.mat);
    sm.name = `_lyMonSkin_${idx}`;
    sm.castShadow = true;
    sm.receiveShadow = true;
    sm.frustumCulled = false;
    rigRoot.add(sm);
    sm.bind(skeleton, new T.Matrix4());
  });

  markCachedTree(rigRoot);
  return { scene: rigRoot, animations };
}

function collectHitMaterials(root) {
  const list = [];
  const seen = new Set();
  root.traverse((n) => {
    if (!n.isMesh || !n.material || n.userData?.isOverlay) return;
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    for (const m of mats) {
      if (!m || seen.has(m) || !m.emissive) continue;
      seen.add(m);
      list.push({ mat: m, baseHex: m.emissive.getHex(), baseInt: m.emissiveIntensity ?? 0 });
    }
  });
  return list;
}

function tuneLoadedMaterials(obj, opts = {}) {
  const T = window.THREE;
  const cast = opts.castShadow !== false;
  const receive = opts.receiveShadow !== false;
  obj.traverse((n) => {
    if (!n.isMesh) return;
    n.castShadow = cast;
    n.receiveShadow = receive;
    const hasUv1 = !!(n.geometry?.attributes?.uv1 || n.geometry?.attributes?.uv2);
    const mats = Array.isArray(n.material) ? n.material : (n.material ? [n.material] : []);
    for (const m of mats) {
      if (m.map && !m.map.colorSpace) m.map.colorSpace = T.SRGBColorSpace;
      if (m.aoMap && !hasUv1) m.aoMap = null;
      if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) {
        m.roughness = clamp(m.roughness ?? 0.60, 0.24, 0.85);
        m.metalness = Math.min(m.metalness ?? 0.08, 0.24);
        m.envMapIntensity = opts.isTower ? 0.85 : 0.54;
        if (opts.isTower) {
          m.aoMap = null;
          m.metalness = 0.14;
          m.roughness = 0.34;
          m.color = new T.Color(0xe8f4ff);
          m.emissive = new T.Color(0x1e40af);
          m.emissiveIntensity = 0.36;
        } else if (opts.charTint && (!m.emissive || (m.emissive.r === 0 && m.emissive.g === 0 && m.emissive.b === 0))) {
          m.emissive = new T.Color(opts.charTint);
          m.emissiveIntensity = 0.07;
        }
      }
    }
  });
}

function normalizeLoadedModel(obj, targetSize, opts = {}) {
  const T = window.THREE;
  const wrap = new T.Group();
  const pivot = new T.Group();
  wrap.add(pivot);
  pivot.add(obj);

  if (opts.alreadyNormalized) {
    if (opts.rotY) obj.rotation.y += opts.rotY;
    tuneLoadedMaterials(obj, opts);
    return { wrap, pivot, box: null };
  }

  obj.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(obj);
  const size = new T.Vector3();
  const center = new T.Vector3();
  box.getSize(size);
  box.getCenter(center);

  if (opts.fitMode === "tower") {
    // Align Way Tower by upper spire centroid so wide base skirt doesn't shift the tower off (0,0)
    const spireTop = box.max.y;
    const spireCut = box.min.y + (box.max.y - box.min.y) * 0.45;
    let sx = 0, sz = 0, cnt = 0;
    const vTmp = new T.Vector3();
    obj.traverse((n) => {
      if (!n.isMesh || !n.geometry?.attributes?.position) return;
      const pos = n.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 600));
      for (let i = 0; i < pos.count; i += step) {
        vTmp.fromBufferAttribute(pos, i).applyMatrix4(n.matrixWorld);
        if (vTmp.y >= spireCut) {
          sx += vTmp.x;
          sz += vTmp.z;
          cnt++;
        }
      }
    });
    const cx = cnt > 0 ? sx / cnt : center.x;
    const cz = cnt > 0 ? sz / cnt : center.z;
    const h = Math.max(0.1, spireTop - Math.max(0, box.min.y));
    const sc = targetSize / h;
    obj.scale.multiplyScalar(sc);
    obj.updateMatrixWorld(true);
    obj.position.set(-cx * sc, -0.58, -cz * sc);
    tuneLoadedMaterials(obj, { castShadow: true, receiveShadow: true, isTower: true });
    return { wrap, pivot, box };
  }

  const refDim = opts.fitAxis === "z"
    ? Math.max(0.05, size.z || size.x || size.y || 1.0)
    : opts.fitAxis === "maxXZ"
      ? Math.max(0.05, Math.max(size.x, size.z) || size.y || 1.0)
      : Math.max(0.05, size.y || size.x || size.z || 1.0);
  const sc = targetSize / refDim;
  obj.scale.multiplyScalar(sc);
  obj.updateMatrixWorld(true);

  const b2 = new T.Box3().setFromObject(obj);
  b2.getCenter(center);
  obj.position.set(-center.x, -b2.min.y, -center.z);
  if (opts.rotY) obj.rotation.y += opts.rotY;
  tuneLoadedMaterials(obj, opts);
  return { wrap, pivot, box: b2 };
}

LYOKO.clearModelCache = function () {
  LYOKO._absCache.clear();
  LYOKO._glbBufCache.clear();
  LYOKO._glbTemplateCache.clear();
  LYOKO._riggedCache.clear();
  LYOKO._inflightLoads.clear();
};

function findAnimAction(clips, names) {
  if (!clips || !clips.length) return null;
  for (const pat of names) {
    const c = clips.find((cl) => (cl.name || "").toLowerCase().includes(pat));
    if (c) return c;
  }
  return null;
}

async function fetchGlbTemplate(candidates, forceProbe) {
  for (const fileName of candidates) {
    const url = `/static/models/lyoko/${fileName}`;
    if (!forceProbe && LYOKO._glbTemplateCache.has(url)) {
      return LYOKO._glbTemplateCache.get(url);
    }
    if (!forceProbe && LYOKO._absCache.has(url)) {
      continue;
    }
    const inflightKey = forceProbe ? `force:${url}:${performance.now()}` : url;
    if (!forceProbe && LYOKO._inflightLoads.has(inflightKey)) {
      const res = await LYOKO._inflightLoads.get(inflightKey);
      if (res) return res;
      continue;
    }

    const job = (async () => {
      try {
        let buf = forceProbe ? null : LYOKO._glbBufCache.get(url);
        if (!buf) {
          const head = await fetch(url, { method: "HEAD", cache: "no-store" });
          if (head.status === 200 && head.headers.get("X-Lyoko-Model") !== "absent") {
            const get = await fetch(url, { cache: "no-store" });
            if (get.ok) {
              buf = await get.arrayBuffer();
              LYOKO._glbBufCache.set(url, buf);
              LYOKO._absCache.delete(url);
            } else {
              LYOKO._absCache.set(url, true);
              return null;
            }
          } else {
            LYOKO._absCache.set(url, true);
            return null;
          }
        }
        if (!buf) return null;
        const loader = createGltfLoader();
        const gltf = await new Promise((resolve, reject) => loader.parse(buf.slice(0), "", resolve, reject));
        markCachedTree(gltf.scene);
        const tpl = { scene: gltf.scene, animations: gltf.animations || [], url, fileName };
        LYOKO._glbTemplateCache.set(url, tpl);
        return tpl;
      } catch (err) {
        LYOKO._absCache.set(url, true);
        return null;
      }
    })();

    if (!forceProbe) LYOKO._inflightLoads.set(inflightKey, job);
    const out = await job;
    if (!forceProbe) LYOKO._inflightLoads.delete(inflightKey);
    if (out) return out;
  }
  return null;
}

function attachWarriorOverlays(root, pivot, cd, grad) {
  const T = window.THREE;
  const shadow = addContactShadow(root, 0.58);

  const auraRing = new T.Mesh(
    new T.RingGeometry(0.44, 0.54, 24),
    new T.MeshBasicMaterial({ color: cd.color, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.035;
  auraRing.userData.isOverlay = true;
  root.add(auraRing);

  // Odd Energy Shield hexagonal forward dome
  const shieldGrp = new T.Group();
  const shieldSpin = new T.Group();
  shieldSpin.rotation.x = Math.PI / 2;
  const shieldDome = new T.Mesh(
    new T.SphereGeometry(0.88, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.46),
    new T.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false }),
  );
  const shieldWire = new T.Mesh(
    new T.SphereGeometry(0.89, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.46),
    new T.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.58, depthWrite: false }),
  );
  shieldSpin.add(shieldDome, shieldWire);
  shieldGrp.add(shieldSpin);
  shieldGrp.position.set(0, 1.04, 0.36);
  shieldGrp.visible = false;
  shieldGrp.traverse((n) => { n.userData.isOverlay = true; });
  root.add(shieldGrp);

  // Aelita luminous feathered Angel Wings
  const wings = new T.Group();
  wings.position.set(0, 1.24, -0.16);
  const wMat = new T.MeshBasicMaterial({ color: 0x9ef8ff, transparent: true, opacity: 0.76, side: T.DoubleSide, depthWrite: false });
  const wCoreMat = new T.MeshBasicMaterial({ color: 0xff80bf, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false });
  const wingL = new T.Group();
  const wingR = new T.Group();
  for (let f = 0; f < 5; f++) {
    const len = 1.12 - f * 0.16;
    const featherL = new T.Mesh(new T.BoxGeometry(len, 0.13, 0.03), f % 2 === 0 ? wMat : wCoreMat);
    featherL.position.set(-0.20 - len * 0.45, 0.22 - f * 0.12, -0.04 * f);
    featherL.rotation.z = 0.28 - f * 0.12;
    wingL.add(featherL);

    const featherR = new T.Mesh(new T.BoxGeometry(len, 0.13, 0.03), f % 2 === 0 ? wMat : wCoreMat);
    featherR.position.set(0.20 + len * 0.45, 0.22 - f * 0.12, -0.04 * f);
    featherR.rotation.z = -0.28 + f * 0.12;
    wingR.add(featherR);
  }
  wingL.rotation.y = -0.26;
  wingR.rotation.y = 0.26;
  wings.add(wingL, wingR);
  wings.visible = false;
  wings.traverse((n) => { n.userData.isOverlay = true; });
  pivot.add(wings);

  // Ulrich Super Sprint lightning/speed aura + William Super Smoke cloud
  const sprintAura = new T.Mesh(
    new T.CylinderGeometry(0.45, 0.68, 1.55, 12, 1, true),
    new T.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.38, side: T.DoubleSide, wireframe: true, depthWrite: false }),
  );
  sprintAura.position.y = 0.85;
  sprintAura.visible = false;
  sprintAura.userData.isOverlay = true;
  pivot.add(sprintAura);

  const smokeGrp = new T.Group();
  const smMat = new T.MeshBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.65, depthWrite: false });
  const smRedMat = new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, depthWrite: false });
  for (let i = 0; i < 7; i++) {
    const puff = new T.Mesh(new T.SphereGeometry(0.28 + (i % 2) * 0.11, 8, 6), i % 3 === 0 ? smRedMat : smMat);
    const a = (i / 7) * Math.PI * 2;
    puff.position.set(Math.cos(a) * 0.38, 0.32 + (i % 3) * 0.32, Math.sin(a) * 0.38);
    smokeGrp.add(puff);
  }
  smokeGrp.visible = false;
  smokeGrp.traverse((n) => { n.userData.isOverlay = true; });
  root.add(smokeGrp);

  // All 3 Code Lyoko Hover Vehicles (0=Overboard, 1=Overbike, 2=Overwing) with plasma thrusters
  const gMap = grad || makeToonGradient();
  const hover = new T.Group();
  hover.position.y = 0.12;
  hover.visible = false;
  const hoverVariants = [
    buildProceduralVehicleMesh(0, gMap),
    buildProceduralVehicleMesh(1, gMap),
    buildProceduralVehicleMesh(2, gMap),
  ];
  const hoverThrusters = [];
  hoverVariants.forEach((vm, idx) => {
    vm.visible = idx === 0;
    const thr = new T.Mesh(
      new T.ConeGeometry(0.14, 0.62, 8),
      new T.MeshBasicMaterial({ color: idx === 1 ? 0xfbbf24 : 0x00e5ff, transparent: true, opacity: 0.82, depthWrite: false }),
    );
    thr.rotation.x = -Math.PI / 2;
    thr.position.set(0, idx === 1 ? 0.42 : 0.10, -0.88);
    vm.add(thr);
    hoverThrusters.push(thr);
    hover.add(vm);
  });
  hover.traverse((n) => { n.userData.isOverlay = true; });
  root.add(hover);

  // Async upgrade Overboard deck with overboard.glb if present
  fetchGlbTemplate(LY_MODEL_ALIASES.overboard, false).then((tpl) => {
    if (!tpl || !hover.parent) return;
    const v0 = hoverVariants[0];
    const cloned = cloneCachedScene(tpl.scene, false);
    const norm = normalizeLoadedModel(cloned, 1.72, { fitAxis: "z", castShadow: true, receiveShadow: true });
    while (v0.children.length > 0) v0.remove(v0.children[0]);
    v0.add(norm.wrap, hoverThrusters[0]);
  }).catch(() => {});

  return {
    shadow, auraRing, shield: shieldGrp, shieldDome, shieldWire,
    wings, wingL, wingR, sprintAura, smokeGrp, hover, hoverVariants, hoverThrusters,
  };
}

LYOKO.loadModel = async function (name, opts = {}) {
  const clean = String(name || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const isMon = LY_MON_DEFS.find((m) => m.slug === clean);
  const isExtraMon = clean === "krab" || clean === "creeper";
  const charDef = LY_CHARS.find((c) => c.slug === clean) || LY_CHARS[0];
  const targetH = opts.targetHeight || (isMon ? isMon.h : (isExtraMon ? 1.55 : (charDef.targetH || 1.75)));
  const forceProbe = !!opts.forceProbe;
  const candidates = opts.exactOnly
    ? [`${clean}.glb`]
    : (LY_MODEL_ALIASES[clean] || [`${clean}.glb`]);

  if (typeof window.THREE !== "undefined" && typeof THREE.GLTFLoader === "function") {
    const tpl = await fetchGlbTemplate(candidates, forceProbe);
    if (tpl) {
      const T = window.THREE;
      if (opts.rawScene) {
        const clonedRaw = cloneCachedScene(tpl.scene, !!opts.cloneMaterials);
        return { root: clonedRaw, source: "glb", name: clean, fileName: tpl.fileName, mixer: null, actions: {}, rig: null };
      }

      let useScene = tpl.scene;
      let useAnims = tpl.animations || [];
      let alreadyNormalized = false;

      // Auto-rig static Warriors & X.A.N.A. Monsters with a real THREE.Skeleton + SkinnedMesh + AnimationClips
      if (!opts.isProp && (!useAnims || useAnims.length === 0)) {
        const rigKey = `${tpl.url}|${clean}|${targetH.toFixed(2)}`;
        let rigged = !forceProbe ? LYOKO._riggedCache.get(rigKey) : null;
        if (!rigged) {
          try {
            rigged = (isMon || isExtraMon)
              ? autoRigMonsterTemplate(tpl.scene, targetH, clean)
              : autoRigHumanoidTemplate(tpl.scene, targetH, clean);
            if (rigged && !forceProbe) LYOKO._riggedCache.set(rigKey, rigged);
          } catch (e) {
            rigged = null;
          }
        }
        if (rigged) {
          useScene = rigged.scene;
          useAnims = rigged.animations;
          alreadyNormalized = true;
        }
      }

      const cloned = cloneCachedScene(useScene, true);
      const norm = normalizeLoadedModel(cloned, targetH, {
        alreadyNormalized,
        fitAxis: opts.fitAxis || "y",
        fitMode: opts.fitMode || null,
        rotY: opts.rotY || 0,
        charTint: (!isMon && !isExtraMon && !opts.isProp) ? charDef.color : 0x220810,
      });
      const root = norm.wrap;
      const pivot = norm.pivot;

      const bones = {};
      let hasBones = false;
      cloned.traverse((n) => {
        if (n.isBone && n.name) {
          bones[n.name] = n;
          hasBones = true;
        }
      });

      let mixer = null;
      const actions = {};
      if (useAnims && useAnims.length) {
        mixer = new T.AnimationMixer(cloned);
        const cIdle = findAnimAction(useAnims, ["idle", "stand"]);
        const cRun = findAnimAction(useAnims, ["run", "walk", "move"]);
        const cSprint = findAnimAction(useAnims, ["sprint", "dash"]);
        const cJump = findAnimAction(useAnims, ["jump", "air", "fall"]);
        const cHover = findAnimAction(useAnims, ["hoverboard", "surf", "hover"]);
        const cAtk = findAnimAction(useAnims, ["attack", "fire", "slash", "shoot"]);
        const cAbil = findAnimAction(useAnims, ["ability", "skill", "cast"]);
        if (cIdle) actions.idle = mixer.clipAction(cIdle);
        if (cRun) actions.run = mixer.clipAction(cRun);
        if (cSprint) actions.sprint = mixer.clipAction(cSprint);
        if (cJump) actions.jump = mixer.clipAction(cJump);
        if (cHover) actions.hoverboard = mixer.clipAction(cHover);
        if (cAtk) {
          actions.attack = mixer.clipAction(cAtk);
          actions.attack.setLoop(T.LoopOnce, 1);
          actions.attack.clampWhenFinished = false;
        }
        if (cAbil) actions.ability = mixer.clipAction(cAbil);
        if (actions.idle) actions.idle.play();
      }

      const hitMats = !opts.isProp ? collectHitMaterials(cloned) : [];

      let overlays = null;
      if (!isMon && !isExtraMon && !opts.isProp) {
        const grad = LYOKO.state?.grad || makeToonGradient();
        overlays = attachWarriorOverlays(root, pivot, charDef, grad);
      } else if ((isMon || isExtraMon) && !opts.isProp) {
        const sh = addContactShadow(root, isMon ? isMon.r * 0.95 : 0.7);
        sh.userData.isOverlay = true;
      }

      return {
        root,
        pivot,
        source: "glb",
        name: clean,
        fileName: tpl.fileName,
        mixer,
        actions,
        bones,
        hasBones,
        hitMats,
        wasFlashing: false,
        activeAnim: actions.idle ? "idle" : null,
        lastAtkTrig: 0,
        overlays,
        rig: null,
      };
    }
  }

  // Fallback to high-detail procedural cel-shaded rig
  if (typeof window.THREE === "undefined") {
    return { root: null, source: "2d", name: clean, mixer: null, actions: {}, rig: null };
  }
  const grad = LYOKO.state?.grad || makeToonGradient();
  if (opts.isProp) {
    return { root: null, source: "procedural", name: clean, mixer: null, actions: {}, rig: null };
  }
  const rig = isMon
    ? buildProceduralMonster(isMon.type, grad)
    : buildProceduralWarrior(charDef.id, grad);
  const hitMats = collectHitMaterials(rig.body);
  return {
    root: rig.root, pivot: rig.body, source: "procedural", name: clean,
    mixer: null, actions: {}, hitMats, wasFlashing: false, overlays: rig, rig,
  };
};

// ------------------------------------------------------------------ High-Detail Procedural Cel Rigs (Fallbacks & Monsters)
function toon(hex, grad, em, emInt) {
  const T = window.THREE;
  return new T.MeshToonMaterial({
    color: hex,
    gradientMap: grad,
    emissive: em || 0x000000,
    emissiveIntensity: emInt || 0,
  });
}

function addContactShadow(parent, radius) {
  const T = window.THREE;
  const m = new T.Mesh(
    new T.CircleGeometry(radius, 22),
    new T.MeshBasicMaterial({ color: 0x02060e, transparent: true, opacity: 0.48, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.025;
  m.userData.isOverlay = true;
  parent.add(m);
  return m;
}

function buildXanaEye(parent, pos, scale) {
  const T = window.THREE;
  const grp = new T.Group();
  grp.position.copy(pos);
  const redMat = new T.MeshBasicMaterial({ color: 0xff1e42 });
  const glowMat = new T.MeshBasicMaterial({ color: 0xff6b81 });
  const darkMat = new T.MeshBasicMaterial({ color: 0x09060a });

  const backing = new T.Mesh(new T.CircleGeometry(0.24 * scale, 20), darkMat);
  const outerRing = new T.Mesh(new T.RingGeometry(0.18 * scale, 0.225 * scale, 20), redMat);
  outerRing.position.z = 0.01 * scale;
  const innerRing = new T.Mesh(new T.RingGeometry(0.095 * scale, 0.13 * scale, 18), glowMat);
  innerRing.position.z = 0.015 * scale;
  const pupil = new T.Mesh(new T.CircleGeometry(0.052 * scale, 14), redMat);
  pupil.position.z = 0.02 * scale;

  // Top bar & 3 iconic X.A.N.A. lower prongs
  const topBar = new T.Mesh(new T.BoxGeometry(0.036 * scale, 0.14 * scale, 0.02 * scale), redMat);
  topBar.position.set(0, 0.28 * scale, 0.01 * scale);
  const midProng = new T.Mesh(new T.BoxGeometry(0.036 * scale, 0.16 * scale, 0.02 * scale), redMat);
  midProng.position.set(0, -0.29 * scale, 0.01 * scale);
  const leftProng = new T.Mesh(new T.BoxGeometry(0.032 * scale, 0.13 * scale, 0.02 * scale), redMat);
  leftProng.position.set(-0.14 * scale, -0.25 * scale, 0.01 * scale);
  leftProng.rotation.z = -0.52;
  const rightProng = new T.Mesh(new T.BoxGeometry(0.032 * scale, 0.13 * scale, 0.02 * scale), redMat);
  rightProng.position.set(0.14 * scale, -0.25 * scale, 0.01 * scale);
  rightProng.rotation.z = 0.52;

  grp.add(backing, outerRing, innerRing, pupil, topBar, midProng, leftProng, rightProng);
  grp.traverse((n) => { n.userData.isEye = true; });
  parent.add(grp);
  return grp;
}

function buildProceduralVehicleMesh(kind, grad) {
  const T = window.THREE;
  const g = new T.Group();
  if (kind === 0) {
    // Odd's Purple/Cyan Overboard
    const deckMat = toon(0x9333ea, grad, 0xa855f7, 0.28);
    const rimMat = toon(0x38bdf8, grad, 0x00e5ff, 0.65);
    const deck = new T.Mesh(new T.BoxGeometry(0.62, 0.09, 1.65), deckMat);
    deck.castShadow = true;
    const nose = new T.Mesh(new T.ConeGeometry(0.31, 0.42, 4), rimMat);
    nose.rotation.x = Math.PI / 2;
    nose.rotation.y = Math.PI / 4;
    nose.position.z = 0.96;
    const finL = new T.Mesh(new T.BoxGeometry(0.14, 0.18, 0.36), rimMat);
    finL.position.set(-0.34, 0.07, -0.68); finL.rotation.z = 0.35;
    const finR = finL.clone();
    finR.position.x = 0.34; finR.rotation.z = -0.35;
    g.add(deck, nose, finL, finR);
  } else if (kind === 1) {
    // Ulrich's Overbike (monowheel + thruster frame)
    const frameMat = toon(0xf59e0b, grad, 0xd97706, 0.25);
    const wheelMat = toon(0x1e293b, grad);
    const glowMat = new T.MeshBasicMaterial({ color: 0x38bdf8 });
    const wheel = new T.Mesh(new T.TorusGeometry(0.38, 0.11, 10, 22), wheelMat);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.y = 0.38;
    const rim = new T.Mesh(new T.TorusGeometry(0.30, 0.03, 8, 20), glowMat);
    rim.rotation.y = Math.PI / 2;
    rim.position.y = 0.38;
    const hull = new T.Mesh(new T.BoxGeometry(0.42, 0.28, 1.35), frameMat);
    hull.position.set(0, 0.56, -0.05);
    g.add(wheel, rim, hull);
  } else {
    // Yumi's Overwing (sleek crimson-cyan winged hover scooter)
    const wingMat = toon(0xf43f5e, grad, 0xe11d48, 0.3);
    const trimMat = toon(0x38bdf8, grad, 0x00e5ff, 0.6);
    const core = new T.Mesh(new T.CylinderGeometry(0.18, 0.22, 1.35, 10), wingMat);
    core.rotation.x = Math.PI / 2;
    core.position.y = 0.22;
    const wL = new T.Mesh(new T.BoxGeometry(0.85, 0.06, 0.48), trimMat);
    wL.position.set(-0.48, 0.24, -0.08); wL.rotation.y = -0.25;
    const wR = new T.Mesh(new T.BoxGeometry(0.85, 0.06, 0.48), trimMat);
    wR.position.set(0.48, 0.24, -0.08); wR.rotation.y = 0.25;
    g.add(core, wL, wR);
  }
  return g;
}

function buildProceduralWarrior(charId, grad) {
  const T = window.THREE;
  const cd = LY_CHARS[charId] || LY_CHARS[0];
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);

  const suitMat = toon(cd.color, grad, cd.color, 0.14);
  const trimMat = toon(cd.accent, grad, cd.accent, 0.24);
  const skinMat = toon(0xfde0c8, grad);
  const darkMat = toon(0x141923, grad);
  const glowMat = toon(0x00e5ff, grad, 0x00e5ff, 0.78);

  // Articulated two-segment legs (hip -> thigh -> knee -> shin/boot)
  const legL = new T.Group(); legL.position.set(-0.15, 0.76, 0);
  const legR = new T.Group(); legR.position.set(0.15, 0.76, 0);
  const shinL = new T.Group(); shinL.position.set(0, -0.36, 0);
  const shinR = new T.Group(); shinR.position.set(0, -0.36, 0);
  for (const [lg, sh] of [[legL, shinL], [legR, shinR]]) {
    const thigh = new T.Mesh(new T.CapsuleGeometry(0.095, 0.24, 5, 10), darkMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    const boot = new T.Mesh(new T.CylinderGeometry(0.095, 0.125, 0.38, 10), suitMat);
    boot.position.y = -0.20;
    boot.castShadow = true;
    sh.add(boot);
    lg.add(thigh, sh);
  }
  body.add(legL, legR);

  // Sculpted torso + belt + collar
  const torso = new T.Mesh(new T.CylinderGeometry(0.23, 0.17, 0.58, 10), suitMat);
  torso.position.y = 1.04;
  torso.castShadow = true;
  const chestPlate = new T.Mesh(new T.BoxGeometry(0.36, 0.28, 0.30), trimMat);
  chestPlate.position.y = 0.08;
  const belt = new T.Mesh(new T.CylinderGeometry(0.185, 0.19, 0.10, 10), trimMat);
  belt.position.y = -0.24;
  torso.add(chestPlate, belt);
  body.add(torso);

  // Anime Head + Eyes
  const head = new T.Mesh(new T.SphereGeometry(0.22, 16, 14), skinMat);
  head.position.y = 1.54;
  head.castShadow = true;
  const eyeMat = new T.MeshBasicMaterial({ color: 0x0f172a });
  const eyeHi = new T.MeshBasicMaterial({ color: 0xffffff });
  for (const sx of [-0.075, 0.075]) {
    const eye = new T.Mesh(new T.SphereGeometry(0.032, 8, 8), eyeMat);
    eye.position.set(sx, -0.01, 0.195);
    const spark = new T.Mesh(new T.SphereGeometry(0.012, 6, 6), eyeHi);
    spark.position.set(sx + 0.01, 0.005, 0.22);
    head.add(eye, spark);
  }
  body.add(head);

  if (charId === 0) { // Odd: tall blonde spike + purple cat ears + tail
    const hair = new T.Mesh(new T.ConeGeometry(0.20, 0.40, 8), toon(0xfacc15, grad));
    hair.position.set(0, 0.27, 0.02); hair.rotation.x = 0.15;
    const spikeF = new T.Mesh(new T.ConeGeometry(0.07, 0.22, 6), toon(0xa855f7, grad));
    spikeF.position.set(0, 0.24, 0.12); spikeF.rotation.x = 0.42;
    for (const sx of [-0.14, 0.14]) {
      const ear = new T.Mesh(new T.ConeGeometry(0.065, 0.16, 5), suitMat);
      ear.position.set(sx, 0.21, 0.02); ear.rotation.z = sx < 0 ? 0.35 : -0.35;
      head.add(ear);
    }
    head.add(hair, spikeF);
    const tail = new T.Mesh(new T.CylinderGeometry(0.035, 0.05, 0.65, 8), suitMat);
    tail.position.set(0, 0.80, -0.28); tail.rotation.x = -0.85;
    body.add(tail);
  } else if (charId === 1) { // Aelita: pink bob + elf ears + side Locks
    const hair = new T.Mesh(new T.SphereGeometry(0.245, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.68), suitMat);
    hair.position.y = 0.03;
    for (const sx of [-0.21, 0.21]) {
      const ear = new T.Mesh(new T.ConeGeometry(0.045, 0.14, 5), skinMat);
      ear.position.set(sx, 0.0, 0.02); ear.rotation.z = sx < 0 ? 1.15 : -1.15;
      head.add(ear);
    }
    head.add(hair);
  } else if (charId === 2) { // Yumi: sleek black bob + crimson kimono sash
    const hair = new T.Mesh(new T.SphereGeometry(0.245, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.72), darkMat);
    hair.position.y = 0.04;
    head.add(hair);
  } else if (charId === 3) { // Ulrich: layered brown hair + headband + back scabbard
    const hair = new T.Mesh(new T.SphereGeometry(0.24, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.66), toon(0x5c3a21, grad));
    hair.position.y = 0.04;
    const band = new T.Mesh(new T.TorusGeometry(0.215, 0.025, 6, 18), trimMat);
    band.rotation.x = Math.PI / 2; band.position.y = 0.08;
    head.add(hair, band);
  } else { // William: spiky dark hair + X.A.N.A./blue shoulder pauldron
    for (let s = -1; s <= 1; s++) {
      const sp = new T.Mesh(new T.ConeGeometry(0.13, 0.34, 6), darkMat);
      sp.position.set(s * 0.09, 0.22, -0.03);
      sp.rotation.z = -s * 0.28;
      head.add(sp);
    }
  }

  // Two-segment articulated arms (shoulder -> upperArm -> elbow -> forearm + signature weapons)
  const uArmGeo = new T.CapsuleGeometry(0.075, 0.18, 5, 10);
  const fArmGeo = new T.CapsuleGeometry(0.068, 0.18, 5, 10);
  const armL = new T.Group(); armL.position.set(-0.33, 1.28, 0);
  const uArmLM = new T.Mesh(uArmGeo, suitMat); uArmLM.position.y = -0.12; uArmLM.castShadow = true;
  const foreL = new T.Group(); foreL.position.set(0, -0.24, 0);
  const fArmLM = new T.Mesh(fArmGeo, suitMat); fArmLM.position.y = -0.12; fArmLM.castShadow = true;
  foreL.add(fArmLM); armL.add(uArmLM, foreL);

  const armR = new T.Group(); armR.position.set(0.33, 1.28, 0);
  const uArmRM = new T.Mesh(uArmGeo, suitMat); uArmRM.position.y = -0.12; uArmRM.castShadow = true;
  const foreR = new T.Group(); foreR.position.set(0, -0.24, 0);
  const fArmRM = new T.Mesh(fArmGeo, suitMat); fArmRM.position.y = -0.12; fArmRM.castShadow = true;
  foreR.add(fArmRM); armR.add(uArmRM, foreR);

  if (charId === 0) {
    const gauntlet = new T.Mesh(new T.CylinderGeometry(0.10, 0.12, 0.26, 8), glowMat);
    gauntlet.rotation.x = Math.PI / 2;
    gauntlet.position.set(0, -0.20, 0.10);
    foreR.add(gauntlet);
  } else if (charId === 1) {
    const orb = new T.Mesh(new T.SphereGeometry(0.13, 12, 10), toon(0xff7eb9, grad, 0xff5fa2, 0.95));
    orb.position.set(0, -0.24, 0.16);
    foreR.add(orb);
  } else if (charId === 2) {
    for (const side of [foreL, foreR]) {
      const fan = new T.Mesh(new T.CylinderGeometry(0.28, 0.04, 0.025, 10, 1, false, 0, Math.PI), toon(0xf43f5e, grad, 0xf43f5e, 0.4));
      fan.position.set(0, -0.22, 0.18); fan.rotation.x = Math.PI / 2;
      side.add(fan);
    }
  } else if (charId === 3) {
    const guard = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.03, 10), trimMat);
    guard.rotation.x = Math.PI / 2; guard.position.set(0, -0.22, 0.12);
    const blade = new T.Mesh(new T.BoxGeometry(0.035, 0.075, 1.18), glowMat);
    blade.position.set(0, -0.22, 0.72);
    foreR.add(guard, blade);
  } else {
    const blade = new T.Mesh(new T.BoxGeometry(0.18, 0.06, 1.56), toon(0x38bdf8, grad, 0x0284c7, 0.55));
    blade.position.set(0, -0.21, 0.80);
    const tip = new T.Mesh(new T.ConeGeometry(0.13, 0.28, 4), glowMat);
    tip.rotation.x = Math.PI / 2; tip.position.set(0, -0.21, 1.72);
    foreR.add(blade, tip);
  }
  body.add(armL, armR);

  const overlays = attachWarriorOverlays(root, body, cd, grad);
  return {
    root, body, torso, head, legL, legR, shinL, shinR, armL, armR, foreL, foreR,
    ...overlays,
    attackTimer: 0,
  };
}

function buildProceduralMonster(mtype, grad) {
  const T = window.THREE;
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);
  const armor = toon(0x2a1820, grad, 0x1a0b12, 0.2);
  const carapace = toon(0xd6bfa3, grad);
  const crimson = toon(0xbe123c, grad, 0xff1e42, 0.45);
  const darkMetal = toon(0x1f2937, grad);
  let eyeMesh = null;
  const legs = [];
  const wings = [];

  if (mtype === 0) { // Kankrelat: curved segmented roach-mech shell + 6 jointed legs + X.A.N.A. Eye
    addContactShadow(root, 0.62);
    const dome = new T.Mesh(new T.SphereGeometry(0.46, 14, 12), carapace);
    dome.scale.set(0.92, 0.62, 1.32);
    dome.position.set(0, 0.54, -0.05);
    dome.castShadow = true;
    const ridge = new T.Mesh(new T.BoxGeometry(0.32, 0.14, 0.95), armor);
    ridge.position.set(0, 0.76, -0.08);
    const muzzle = new T.Mesh(new T.ConeGeometry(0.10, 0.34, 8), crimson);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.38, 0.56);
    body.add(dome, ridge, muzzle);

    for (const sx of [-1, 1]) {
      for (let li = -1; li <= 1; li++) {
        const legGrp = new T.Group();
        legGrp.position.set(sx * 0.36, 0.42, li * 0.28);
        const upper = new T.Mesh(new T.CylinderGeometry(0.04, 0.035, 0.32, 6), darkMetal);
        upper.rotation.z = -sx * 0.72;
        upper.position.set(sx * 0.12, 0.04, 0);
        const lower = new T.Mesh(new T.CylinderGeometry(0.035, 0.02, 0.44, 6), armor);
        lower.position.set(sx * 0.24, -0.20, 0);
        lower.rotation.z = sx * 0.18;
        legGrp.add(upper, lower);
        body.add(legGrp);
        legs.push(legGrp);
      }
    }
    eyeMesh = buildXanaEye(body, new T.Vector3(0, 0.60, 0.54), 0.95);
  } else if (mtype === 1) { // Blok: beveled cyber-cube with 4 X.A.N.A. Eyes + 4 underside legs
    addContactShadow(root, 0.88);
    const cube = new T.Mesh(new T.BoxGeometry(1.18, 1.18, 1.18), carapace);
    cube.castShadow = true;
    const bandH = new T.Mesh(new T.BoxGeometry(1.22, 0.24, 1.22), armor);
    const bandV = new T.Mesh(new T.BoxGeometry(0.26, 1.22, 1.22), armor);
    cube.add(bandH, bandV);
    body.add(cube);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const e = buildXanaEye(cube, new T.Vector3(Math.sin(a) * 0.605, 0.04, Math.cos(a) * 0.605), 1.12);
      e.rotation.y = a;
      if (i === 0) eyeMesh = e;
    }
  } else if (mtype === 2) { // Hornet: bio-mech wasp fuselage + stinger + 4 buzzing holographic wings
    addContactShadow(root, 0.65);
    const thorax = new T.Mesh(new T.SphereGeometry(0.32, 12, 10), carapace);
    thorax.scale.set(0.95, 0.85, 1.35);
    thorax.castShadow = true;
    const abdomen = new T.Mesh(new T.ConeGeometry(0.28, 0.92, 10), armor);
    abdomen.rotation.x = -Math.PI * 0.62;
    abdomen.position.set(0, -0.14, -0.68);
    const proboscis = new T.Mesh(new T.CylinderGeometry(0.03, 0.06, 0.72, 8), darkMetal);
    proboscis.rotation.x = Math.PI / 2;
    proboscis.position.set(0, -0.05, 0.68);
    body.add(thorax, abdomen, proboscis);

    const wMat = new T.MeshBasicMaterial({ color: 0x9ef8ff, transparent: true, opacity: 0.52, side: T.DoubleSide, depthWrite: false });
    for (const sx of [-1, 1]) {
      for (const wz of [0.08, -0.18]) {
        const w = new T.Mesh(new T.BoxGeometry(1.22, 0.02, 0.28), wMat);
        w.position.set(sx * 0.66, 0.22, wz);
        w.rotation.y = sx * (wz > 0 ? 0.18 : -0.22);
        body.add(w);
        wings.push({ mesh: w, sx });
      }
    }
    eyeMesh = buildXanaEye(body, new T.Vector3(0, 0.15, 0.44), 0.95);
  } else { // Megatank: heavy dark-steel sphere + crimson firing slit + large X.A.N.A. core eye
    addContactShadow(root, 1.25);
    const sphere = new T.Mesh(new T.SphereGeometry(1.08, 20, 16), darkMetal);
    sphere.castShadow = true;
    const eq = new T.Mesh(new T.TorusGeometry(1.06, 0.11, 10, 28), crimson);
    eq.rotation.y = Math.PI / 2;
    sphere.add(eq);
    body.add(sphere);
    eyeMesh = buildXanaEye(body, new T.Vector3(0, 0.08, 1.08), 1.6);
  }
  return { root, body, eyeMesh, legs, wings, mtype };
}

// ------------------------------------------------------------------ Deterministic Sector World & Hybrid Vista Loader
function mountSectorGlbVista(st, sec) {
  if (!st.scene || ![1, 2, 3].includes(sec.id)) return;
  const candidates = LY_MODEL_ALIASES[sec.slug] || [`${sec.slug}.glb`];
  fetchGlbTemplate(candidates, false).then((tpl) => {
    if (!tpl || LYOKO.state !== st || !st.scene) return;
    const T = window.THREE;
    const vista = cloneCachedScene(tpl.scene, false);
    vista.updateMatrixWorld(true);

    const fullBox = new T.Box3().setFromObject(vista);
    const center = new T.Vector3();
    fullBox.getCenter(center);

    // Center the sector vista horizontally on (0, 0) and settle vertical horizon near arena level
    const wrap = new T.Group();
    vista.position.set(-center.x, -4.5, -center.z);
    wrap.add(vista);
    wrap.updateMatrixWorld(true);

    const mBox = new T.Box3();
    const mSize = new T.Vector3();
    const mCenter = new T.Vector3();
    let hasOwnSkyDome = false;

    vista.traverse((n) => {
      if (!n.isMesh) return;
      mBox.setFromObject(n);
      mBox.getSize(mSize);
      mBox.getCenter(mCenter);
      const maxXZ = Math.max(mSize.x, mSize.z);

      if (maxXZ > 260) {
        if (mSize.y > 110) {
          // Authentic Code Lyoko sector skybox / distant cloud ring
          hasOwnSkyDome = true;
          n.renderOrder = -8;
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          n.material = mats.map((m) => {
            const cm = m.clone();
            cm.fog = false;
            return cm;
          });
          if (n.material.length === 1) n.material = n.material[0];
        } else {
          // Hide static ripped flat sea plane so our animated GLSL Digital Sea shines cleanly
          n.visible = false;
        }
        return;
      }

      // Keep playable r < 40m combat arena clear of uncollidable ghost meshes
      const radialDist = Math.hypot(mCenter.x, mCenter.z);
      const innerEdge = radialDist - maxXZ * 0.5;
      if (innerEdge < 39.0) {
        if (radialDist < 12.0) {
          n.visible = false;
          return;
        }
        // Push inner scenic islands radially out to frame the playable perimeter
        const targetCenterR = 42.0 + maxXZ * 0.5;
        const push = targetCenterR - radialDist;
        const dirX = mCenter.x / radialDist;
        const dirZ = mCenter.z / radialDist;
        const parentInv = new T.Matrix4().copy(n.parent.matrixWorld).invert();
        const worldShift = new T.Vector3(dirX * push, 0, dirZ * push);
        const localShift = worldShift.transformDirection(parentInv);
        const parentScale = new T.Vector3();
        n.parent.matrixWorld.decompose(new T.Vector3(), new T.Quaternion(), parentScale);
        n.position.x += localShift.x * (push / Math.max(1e-4, parentScale.x));
        n.position.y += localShift.y * (push / Math.max(1e-4, parentScale.y));
        n.position.z += localShift.z * (push / Math.max(1e-4, parentScale.z));
      }
      n.receiveShadow = true;
    });

    if (hasOwnSkyDome && st.skyDome) {
      st.skyDome.mesh.visible = false;
    }
    st.scene.add(wrap);
  }).catch(() => {});
}

function buildCyberTree(T, grad, rng, scale = 1.0) {
  const g = new T.Group();
  const barkMat = toon(0xd6cbb8, grad);
  const leafMat1 = toon(0x10b981, grad, 0x059669, 0.22);
  const leafMat2 = toon(0x34d399, grad, 0x10b981, 0.28);

  const trunk = new T.Mesh(new T.CylinderGeometry(0.32 * scale, 0.56 * scale, 3.8 * scale, 8), barkMat);
  trunk.position.y = 1.9 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  // Branching limbs + hovering layered emerald foliage clusters
  for (let b = 0; b < 3; b++) {
    const ba = (b / 3) * Math.PI * 2 + rng() * 0.6;
    const limb = new T.Mesh(new T.CylinderGeometry(0.14 * scale, 0.24 * scale, 1.9 * scale, 7), barkMat);
    limb.position.set(Math.cos(ba) * 0.65 * scale, 3.4 * scale, Math.sin(ba) * 0.65 * scale);
    limb.rotation.z = -Math.cos(ba) * 0.52;
    limb.rotation.x = Math.sin(ba) * 0.52;
    g.add(limb);

    const pad = new T.Mesh(new T.CylinderGeometry(1.55 * scale, 1.15 * scale, 0.65 * scale, 9), b % 2 === 0 ? leafMat1 : leafMat2);
    pad.position.set(Math.cos(ba) * 1.35 * scale, (4.35 + b * 0.35) * scale, Math.sin(ba) * 1.35 * scale);
    pad.castShadow = true;
    g.add(pad);
  }
  const topCrown = new T.Mesh(new T.CylinderGeometry(1.9 * scale, 2.2 * scale, 0.85 * scale, 10), leafMat2);
  topCrown.position.y = 5.35 * scale;
  topCrown.castShadow = true;
  g.add(topCrown);
  return g;
}

function buildSectorWorld(st) {
  const T = window.THREE;
  const rng = mulberry32(st.seed);
  const sec = LY_SECTORS[st.sector] || LY_SECTORS[0];
  st.sectorInfo = sec;

  const world = new T.Group();
  st.scene.add(world);
  st.colliders = [];   // { minX, maxX, minY, maxY, minZ, maxZ, kind }
  st.jumpPads = [];    // { x, y, z, r, mesh, rings }
  st.pickups = [];     // { id, x, y, z, kind, cd, mesh }
  st.covers = [];
  st.carthageRings = [];
  st.animProps = [];
  const bridgeMatInfo = buildEnergyBridgeMaterial(sec);
  st.bridgeUniforms = bridgeMatInfo.uniforms;

  st.platTex = makePlatformTexture(sec);
  const platMat = new T.MeshStandardMaterial({
    map: st.platTex,
    roughness: sec.id === 2 ? 0.30 : 0.78,
    metalness: sec.id === 4 ? 0.12 : (sec.id === 2 ? 0.12 : 0.05),
    envMapIntensity: 0.24,
  });
  const underMat = toon(sec.platSub, st.grad);
  const edgeMat = new T.MeshStandardMaterial({
    color: sec.edge,
    emissive: sec.edge,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });

  function addPlatform(x, y, z, w, h, d, isTrim = true) {
    const topH = Math.min(0.85, h * 0.4);
    const mesh = new T.Mesh(new T.BoxGeometry(w, topH, d), platMat);
    mesh.position.set(x, y - topH / 2, z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    world.add(mesh);

    // Sculpted floating-island tapered rock/cyber underside
    const coneR = Math.hypot(w, d) * 0.46;
    const coneH = h * 1.45 + (w > 18 ? 3.4 : 1.3);
    const under = new T.Mesh(
      new T.CylinderGeometry(coneR, coneR * 0.22, coneH, sec.id === 4 ? 8 : 7),
      underMat,
    );
    under.position.set(x, y - topH - coneH / 2 + 0.08, z);
    under.rotation.y = (x + z) * 0.1 + Math.PI / 8;
    under.receiveShadow = true;
    world.add(under);

    if (isTrim) {
      const trim = new T.Mesh(new T.BoxGeometry(w + 0.20, 0.16, d + 0.20), edgeMat);
      trim.position.set(x, y - 0.08, z);
      world.add(trim);
    }

    st.colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minY: y - h, maxY: y,
      minZ: z - d / 2, maxZ: z + d / 2,
      kind: "plat",
    });
  }

  function addEnergyBridge(x1, y1, z1, x2, y2, z2, width = 2.8) {
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.5) return;
    const bGrp = new T.Group();
    bGrp.position.set((x1 + x2) / 2, (y1 + y2) / 2 - 0.03, (z1 + z2) / 2);
    bGrp.lookAt(x2, y2 - 0.03, z2);
    const deck = new T.Mesh(new T.PlaneGeometry(width, len), bridgeMatInfo.mat);
    deck.rotation.x = -Math.PI / 2;
    bGrp.add(deck);
    world.add(bGrp);
  }

  function addCover(x, y, z, w, h, d, colHex, visualMesh = null) {
    if (visualMesh) {
      visualMesh.position.set(x, y, z);
      world.add(visualMesh);
      st.covers.push(visualMesh);
    } else {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), toon(colHex || sec.edge, st.grad));
      m.position.set(x, y + h / 2, z);
      m.castShadow = true;
      m.receiveShadow = true;
      world.add(m);
      st.covers.push(m);
    }
    st.colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minY: y, maxY: y + h,
      minZ: z - d / 2, maxZ: z + d / 2,
      kind: "cover",
    });
  }

  // Sky Dome
  st.skyDome = buildSkyDome(sec);
  world.add(st.skyDome.mesh);

  // Central arena plateau around Way Tower
  addPlatform(0, 0, 0, 26, 3.2, 26);

  // Iconic Way Tower at (0, 0, 0) + hybrid code_lyoko_-_tower.glb loader
  const edgeHexStr = "#" + (st.mode === 1 ? 0xff2a4b : sec.edge).toString(16).padStart(6, "0");
  st.binTex = makeBinaryTexture(edgeHexStr);
  const towerGrp = new T.Group();
  const procSpire = new T.Group();

  // Procedural multi-tiered monolithic Way Tower (visible immediately; enhanced/overridden by tower.glb)
  const monolithMat = new T.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.18, emissive: 0x1e3a5f, emissiveIntensity: 0.18 });
  const darkTechMat = new T.MeshStandardMaterial({ color: 0x1e3658, roughness: 0.38, metalness: 0.20, emissive: sec.edge, emissiveIntensity: 0.10 });
  const tier1 = new T.Mesh(new T.CylinderGeometry(2.05, 2.45, 7.5, 8), monolithMat);
  tier1.position.y = 3.75; tier1.castShadow = true; tier1.receiveShadow = true;
  const tier2 = new T.Mesh(new T.CylinderGeometry(1.65, 2.0, 7.5, 8), darkTechMat);
  tier2.position.y = 11.25; tier2.castShadow = true;
  const tier3 = new T.Mesh(new T.CylinderGeometry(1.15, 1.6, 6.5, 8), monolithMat);
  tier3.position.y = 18.25; tier3.castShadow = true;
  const spireCrown = new T.Mesh(new T.ConeGeometry(1.3, 3.2, 8), edgeMat);
  spireCrown.position.y = 23.1;
  procSpire.add(tier1, tier2, tier3, spireCrown);

  // Scrolling binary core sleeve wrapping outside the Way Tower
  const towerCol = new T.Mesh(
    new T.CylinderGeometry(2.38, 2.82, 20.5, 16, 1, true),
    new T.MeshBasicMaterial({ map: st.binTex, transparent: true, opacity: 0.46, side: T.DoubleSide, depthWrite: false }),
  );
  towerCol.position.y = 10.2;

  const initTowerCol = st.mode === 1 ? 0xff2a4b : 0x38bdf8;
  const baseRingMat = new T.MeshBasicMaterial({ color: initTowerCol, transparent: true, opacity: 0.78, side: T.DoubleSide, depthWrite: false });
  const towerRing = new T.Mesh(new T.RingGeometry(4.2, 4.95, 40), baseRingMat);
  towerRing.rotation.x = -Math.PI / 2;
  towerRing.position.y = 0.05;
  const innerRing = new T.Mesh(new T.RingGeometry(2.55, 2.85, 32), baseRingMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.055;

  const haloMat = new T.MeshBasicMaterial({ color: initTowerCol });
  const towerHalo = new T.Mesh(new T.TorusGeometry(3.35, 0.14, 10, 36), haloMat);
  towerHalo.rotation.x = Math.PI / 2;
  towerHalo.position.y = 6.2;

  const towerHalo2 = new T.Mesh(new T.TorusGeometry(2.85, 0.11, 8, 32), haloMat);
  towerHalo2.rotation.x = Math.PI / 2.2;
  towerHalo2.position.y = 13.4;

  // Sky-piercing translucent energy beacon beam + rising helical scanner rings
  const beamMat = new T.MeshBasicMaterial({ color: initTowerCol, transparent: true, opacity: 0.19, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending });
  const skyBeam = new T.Mesh(new T.CylinderGeometry(0.75, 1.95, 95, 20, 1, true), beamMat);
  skyBeam.position.y = 48.0;
  const helixRing1 = new T.Mesh(new T.TorusGeometry(2.65, 0.06, 8, 32), haloMat);
  helixRing1.rotation.x = Math.PI / 2;
  const helixRing2 = new T.Mesh(new T.TorusGeometry(2.45, 0.05, 8, 32), haloMat);
  helixRing2.rotation.x = Math.PI / 2;

  // Exterior Way Tower illumination lights so tower spire gleams from all angles
  const towerLight = new T.PointLight(initTowerCol, 3.5, 36);
  towerLight.position.set(0, 6.5, 4.8);
  const towerLightBack = new T.PointLight(initTowerCol, 2.8, 32);
  towerLightBack.position.set(0, 11.5, -4.8);

  towerGrp.add(procSpire, towerCol, towerRing, innerRing, towerHalo, towerHalo2, helixRing1, helixRing2, skyBeam, towerLight, towerLightBack);
  world.add(towerGrp);
  st.towerMesh = {
    grp: towerGrp, procSpire, ringMat: baseRingMat, haloMat, beamMat,
    ring: towerRing, innerRing, halo: towerHalo, halo2: towerHalo2,
    helix1: helixRing1, helix2: helixRing2,
    light: towerLight, lightBack: towerLightBack,
    glbMaterials: [],
  };

  // Asynchronously replace procedural spire with code_lyoko_-_tower.glb if available
  LYOKO.loadModel("tower", { targetHeight: 23.0, fitMode: "tower", isProp: true }).then((res) => {
    if (!res || res.source !== "glb" || !res.root || LYOKO.state !== st) return;
    procSpire.visible = false;
    res.root.traverse((n) => {
      if (n.isMesh && n.material) {
        const ms = Array.isArray(n.material) ? n.material : [n.material];
        for (const m of ms) if (m.emissive) st.towerMesh.glbMaterials.push(m);
      }
    });
    towerGrp.add(res.root);
  }).catch(() => {});

  // Core pillar collider
  st.colliders.push({
    minX: -1.1, maxX: 1.1, minY: 0, maxY: 16, minZ: -1.1, maxZ: 1.1, kind: "cover",
  });

  // 4 cardinal bridges & 8 outer platforms
  const outerCount = 8;
  st.spawnPads = [];
  for (let i = 0; i < outerCount; i++) {
    const ang = (i / outerCount) * Math.PI * 2;
    const dist = 24 + (i % 2 === 0 ? 2 : 5);
    const py = sec.id === 3 ? (i % 2 === 0 ? 1.8 : 3.4) : (rng() > 0.55 ? 1.4 : 0.0);
    const px = Math.cos(ang) * dist;
    const pz = Math.sin(ang) * dist;
    const pw = 10 + Math.floor(rng() * 3) * 2;
    addPlatform(px, py, pz, pw, 2.6, pw);

    // Stepping pad inward + holographic light bridge connectors
    const bx = Math.cos(ang) * 16.5;
    const bz = Math.sin(ang) * 16.5;
    const by = py * 0.5;
    const bw = i % 2 === 0 ? 5.2 : 4.2;
    addPlatform(bx, by, bz, bw, 1.4, bw, true);
    addEnergyBridge(Math.cos(ang) * 12.6, 0, Math.sin(ang) * 12.6, bx, by, bz, 2.4);
    addEnergyBridge(bx, by, bz, px - Math.cos(ang) * (pw * 0.45), py, pz - Math.sin(ang) * (pw * 0.45), 2.4);

    if (i % 2 === 0) {
      st.spawnPads.push({ x: px, y: py + 0.1, z: pz, yaw: Math.atan2(px, pz) });
    } else {
      const pkind = (i - 1) >> 1; // 0..3
      const pmesh = buildPickupMesh(pkind, st.grad);
      pmesh.position.set(px, py + 1.0, pz);
      world.add(pmesh);
      st.pickups.push({ id: pkind, x: px, y: py, z: pz, kind: pkind, cd: 0, mesh: pmesh });
    }

    // Sector-themed sculpted props on outer islands
    if (sec.id === 0) { // Forest cyber-tree (gently sways in digital breeze)
      const tree = buildCyberTree(T, st.grad, rng, 1.0);
      addCover(px + 2.6, py, pz + 2.6, 1.1, 3.4, 1.1, 0x7c4a2d, tree);
      st.animProps.push({ obj: tree, kind: "tree", phase: i * 1.3 });
    } else if (sec.id === 1) { // Desert stratified sandstone obelisk with levitating golden apex
      const obGrp = new T.Group();
      const obBase = new T.Mesh(new T.CylinderGeometry(0.85, 1.05, 2.6, 6), toon(0xd97706, st.grad));
      obBase.position.y = 1.3; obBase.castShadow = true;
      const obTip = new T.Mesh(new T.ConeGeometry(0.85, 0.9, 6), toon(0xfbbf24, st.grad, 0xf59e0b, 0.32));
      obTip.position.y = 3.15; obTip.castShadow = true;
      obGrp.add(obBase, obTip);
      addCover(px - 2.4, py, pz + 1.8, 1.6, 2.8, 1.6, 0xd97706, obGrp);
      st.animProps.push({ obj: obTip, kind: "float", baseY: 3.15, phase: i * 1.1 });
    } else if (sec.id === 2) { // Ice faceted crystal cluster
      const cryGrp = new T.Group();
      const iceMat = new T.MeshStandardMaterial({
        color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.40,
        roughness: 0.12, metalness: 0.18, transparent: true, opacity: 0.88,
      });
      const mainSpire = new T.Mesh(new T.ConeGeometry(0.75, 3.2, 6), iceMat);
      mainSpire.position.y = 1.6; mainSpire.castShadow = true;
      const sideSpire = new T.Mesh(new T.ConeGeometry(0.45, 2.0, 5), iceMat);
      sideSpire.position.set(0.42, 0.95, 0.25); sideSpire.rotation.z = -0.28;
      cryGrp.add(mainSpire, sideSpire);
      addCover(px + 2.2, py, pz - 2.2, 1.4, 2.6, 1.4, 0x38bdf8, cryGrp);
      st.animProps.push({ obj: iceMat, kind: "pulse", phase: i * 0.9 });
    } else if (sec.id === 3) { // Mountain tiered rock crag + glowing updraft jump pad with vortex column
      const crag = new T.Group();
      const rkMat = toon(0x6d597a, st.grad);
      const rk1 = new T.Mesh(new T.DodecahedronGeometry(0.98, 0), rkMat);
      rk1.position.y = 0.85; rk1.scale.set(1.0, 1.35, 1.0); rk1.castShadow = true;
      const rk2 = new T.Mesh(new T.DodecahedronGeometry(0.65, 0), toon(0xa855f7, st.grad, 0x9333ea, 0.22));
      rk2.position.set(0.15, 2.0, -0.1); rk2.castShadow = true;
      crag.add(rk1, rk2);
      addCover(px - 2.2, py, pz - 2.2, 1.6, 2.2, 1.6, 0x9333ea, crag);

      const padGrp = new T.Group();
      const padBase = new T.Mesh(new T.CylinderGeometry(1.15, 1.28, 0.22, 20), darkTechMat);
      const padGlow = new T.Mesh(new T.CylinderGeometry(0.95, 0.95, 0.26, 20), new T.MeshBasicMaterial({ color: 0x00e5ff }));
      const padRing = new T.Mesh(new T.TorusGeometry(1.05, 0.05, 8, 24), new T.MeshBasicMaterial({ color: 0xf0abfc, transparent: true, opacity: 0.85 }));
      padRing.rotation.x = Math.PI / 2; padRing.position.y = 0.35;
      const padCone = new T.Mesh(
        new T.CylinderGeometry(0.65, 1.05, 2.6, 16, 1, true),
        new T.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.18, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }),
      );
      padCone.position.y = 1.4;
      padGrp.add(padBase, padGlow, padRing, padCone);
      padGrp.position.set(bx, by + 0.12, bz);
      world.add(padGrp);
      st.jumpPads.push({ x: bx, y: by, z: bz, r: 1.5, mesh: padGrp, ring: padRing });
    } else { // Sector 5 Carthage glowing data terminal pylon
      const pyGrp = new T.Group();
      const corePylon = new T.Mesh(new T.BoxGeometry(1.35, 2.4, 1.35), darkTechMat);
      corePylon.position.y = 1.2; corePylon.castShadow = true;
      const strip = new T.Mesh(new T.BoxGeometry(1.42, 0.22, 1.42), edgeMat);
      strip.position.y = 1.65;
      const holoCube = new T.Mesh(new T.OctahedronGeometry(0.46, 0), new T.MeshBasicMaterial({ color: 0x00e5ff, wireframe: true }));
      holoCube.position.y = 2.95;
      pyGrp.add(corePylon, strip, holoCube);
      addCover(px + 2.2, py, pz + 2.2, 1.5, 2.2, 1.5, 0x2563eb, pyGrp);
      st.animProps.push({ obj: holoCube, kind: "holo", baseY: 2.95, phase: i * 1.2 });
    }
  }

  // Tactical cover pillars inside central plateau
  for (let c = 0; c < 4; c++) {
    const ca = (c * Math.PI) / 2 + Math.PI / 4;
    const cx = Math.cos(ca) * 8.2, cz = Math.sin(ca) * 8.2;
    const pilGrp = new T.Group();
    const pil = new T.Mesh(new T.CylinderGeometry(0.78, 0.92, 2.2, 6), platMat);
    pil.position.y = 1.1; pil.castShadow = true; pil.receiveShadow = true;
    const cap = new T.Mesh(new T.CylinderGeometry(0.86, 0.86, 0.16, 6), edgeMat);
    cap.position.y = 2.18;
    pilGrp.add(pil, cap);
    addCover(cx, 0, cz, 1.6, 2.2, 1.6, sec.plat, pilGrp);
  }

  // Outer 360-degree Scenic Vistas per Sector
  if ([1, 2, 3].includes(sec.id)) {
    // Load authentic Desert, Ice, or Mountain Sector .glb Vista
    mountSectorGlbVista(st, sec);
  } else if (sec.id === 0) {
    // Forest Sector outer floating sanctuary islets & giant canopy trees
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.2;
      const r = 52 + (k % 3) * 18;
      const ix = Math.cos(a) * r, iz = Math.sin(a) * r, iy = (k % 2 === 0 ? 2.5 : -1.5);
      const isle = new T.Mesh(new T.CylinderGeometry(7.5, 1.8, 11, 7), underMat);
      isle.position.set(ix, iy - 5.5, iz);
      const top = new T.Mesh(new T.CylinderGeometry(7.8, 7.5, 0.9, 7), platMat);
      top.position.set(ix, iy, iz);
      const bigTree = buildCyberTree(T, st.grad, rng, 1.65);
      bigTree.position.set(ix, iy + 0.4, iz);
      world.add(isle, top, bigTree);
    }
  } else if (sec.id === 4) {
    // Sector 5 Carthage Celestial Dome, Gyroscopic Rings & Towering Data Monoliths
    const dome = new T.Mesh(
      new T.SphereGeometry(96, 24, 16),
      new T.MeshBasicMaterial({ color: 0x0ea5e9, wireframe: true, transparent: true, opacity: 0.13 }),
    );
    world.add(dome);
    for (let r = 0; r < 3; r++) {
      const gyro = new T.Mesh(
        new T.TorusGeometry(68 + r * 8, 0.42, 8, 64),
        new T.MeshBasicMaterial({ color: r === 1 ? 0x38bdf8 : 0x00e5ff, transparent: true, opacity: 0.42 }),
      );
      gyro.rotation.set(r * 0.65, r * 0.9, 0.3);
      world.add(gyro);
      st.carthageRings.push(gyro);
    }
    for (let m = 0; m < 12; m++) {
      const a = (m / 12) * Math.PI * 2;
      const dist = 56 + (m % 2) * 14;
      const mh = 24 + (m % 3) * 10;
      const mono = new T.Mesh(new T.BoxGeometry(5.5, mh, 5.5), darkTechMat);
      mono.position.set(Math.cos(a) * dist, (m % 2 === 0 ? 4 : -2), Math.sin(a) * dist);
      const vein = new T.Mesh(
        new T.BoxGeometry(5.65, mh * 0.85, 0.65),
        new T.MeshBasicMaterial({ map: st.binTex, color: 0x00e5ff }),
      );
      mono.add(vein);
      mono.lookAt(0, mono.position.y, 0);
      world.add(mono);
    }
  }

  // Ambient Floating 3D Sector Particles (spores, dust, frost, mist, data motes)
  const pCount = 200;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (rng() - 0.5) * 90;
    pPos[i * 3 + 1] = -3 + rng() * 24;
    pPos[i * 3 + 2] = (rng() - 0.5) * 90;
  }
  const pGeo = new T.BufferGeometry();
  pGeo.setAttribute("position", new T.BufferAttribute(pPos, 3));
  const pMat = new T.PointsMaterial({
    color: sec.accent,
    size: sec.id === 2 ? 0.30 : 0.24,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  st.ambientParticles = new T.Points(pGeo, pMat);
  world.add(st.ambientParticles);

  // Animated GLSL Digital Sea
  st.digitalSea = buildDigitalSea(sec, st.mode === 1);
  world.add(st.digitalSea.mesh);
  st.seaMesh = st.digitalSea.mesh;
}

function buildPickupMesh(kind, grad) {
  const T = window.THREE;
  const g = new T.Group();
  const cols = [0xa855f7, 0xf97316, 0x38bdf8, 0x22c55e];
  const col = cols[kind] || 0x00e5ff;

  const baseHolo = new T.Mesh(
    new T.RingGeometry(0.65, 0.85, 24),
    new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, side: T.DoubleSide, depthWrite: false }),
  );
  baseHolo.rotation.x = -Math.PI / 2;
  baseHolo.position.y = -0.55;
  g.add(baseHolo);

  if (kind === 3) {
    // Glowing green Lyoko Life +40 Holo-Cross Crystal
    const mat = toon(0x22c55e, grad, 0x10b981, 0.55);
    const b1 = new T.Mesh(new T.BoxGeometry(0.28, 0.88, 0.28), mat);
    const b2 = new T.Mesh(new T.BoxGeometry(0.88, 0.28, 0.28), mat);
    const b3 = new T.Mesh(new T.BoxGeometry(0.28, 0.28, 0.88), mat);
    g.add(b1, b2, b3);
  } else {
    const veh = buildProceduralVehicleMesh(kind, grad);
    veh.scale.setScalar(0.85);
    g.add(veh);
    if (kind === 0) {
      fetchGlbTemplate(LY_MODEL_ALIASES.overboard, false).then((tpl) => {
        if (!tpl || !veh.parent) return;
        const cloned = cloneCachedScene(tpl.scene, false);
        const norm = normalizeLoadedModel(cloned, 1.35, { fitAxis: "z", castShadow: true });
        while (veh.children.length > 0) veh.remove(veh.children[0]);
        veh.add(norm.wrap);
      }).catch(() => {});
    }
  }
  return g;
}

function groundHeightAt(st, x, y, z, rad) {
  let best = null;
  for (const c of st.colliders) {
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
  const steps = 12;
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
          <div class="ly-wsub" id="lyWWeapon">—</div>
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
      <div class="ly-cross" id="lyCross" ${spec ? "hidden" : ""}><i></i></div>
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
  const maxDpr = Math.min(1.75, window.devicePixelRatio || 1);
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
      wWeapon: box.querySelector("#lyWWeapon"),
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
    fxRings: [],
    virtBeams: [],
    trails: [],
    sparks: [],
    wave: 1,
    waveClearTimer: 0,
    towerPct: mode === 1 ? 100 : 0,
    towerOwner: 255,
    towerHold: 0,
    lastCodeTick: 0,
    deactivated: false,
    teamScore: 0,
    matchOver: false,
    elapsed: 0,
    simTick: 0,
    evSeq: 1,
    outEvents: [],
    shoulder: 1,
    shoulderSmooth: 1,
    camPos: null,
    camLook: null,
    camShake: 0,
    camRoll: 0,
    camLandDip: 0,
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
    maxDpr,
    dpr: maxDpr,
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
      yaw: Math.atan2(wx, wz),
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
      vehicleKind: 0,
      shieldT: 0,
      abilityT: 0,
      attackT: 0,
      attackSeq: 0,
      hitFlashT: 0,
      walkPhase: s * 1.5,
      stepAcc: 0,
      animSpd: 0,
      prevYaw: Math.atan2(wx, wz),
      turnRate: 0,
      cooldown: 0,
      fireCd: 0,
      remote: null,
      remoteAge: 0,
      netPos: null,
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

  // Initialize crisp WebGL renderer with MSAA, ACES tone mapping & soft shadows
  if (typeof window.THREE !== "undefined") {
    try {
      const T = window.THREE;
      const renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" });
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.setPixelRatio(st.dpr);
      renderer.setSize(cv.clientWidth || 640, cv.clientHeight || 400, false);

      const sec = LY_SECTORS[sector] || LY_SECTORS[0];
      const scene = new T.Scene();
      scene.background = new T.Color(sec.sky);
      scene.fog = new T.FogExp2(sec.fog, sec.fogDens || 0.0022);
      st.envRT = buildSectorEnvMap(renderer, sec);
      if (st.envRT) scene.environment = st.envRT.texture;

      const cam = new T.PerspectiveCamera(62, (cv.clientWidth || 640) / Math.max(1, cv.clientHeight || 400), 0.2, 1200);

      // 3-point sector lighting
      scene.add(new T.HemisphereLight(sec.hemiSky, sec.hemiGnd, 1.05));
      const sun = new T.DirectionalLight(sec.sunCol, 1.55);
      sun.position.set(26, 46, 28);
      sun.castShadow = true;
      sun.shadow.mapSize.width = isTouchDevice() ? 1024 : 2048;
      sun.shadow.mapSize.height = isTouchDevice() ? 1024 : 2048;
      sun.shadow.camera.near = 4;
      sun.shadow.camera.far = 135;
      sun.shadow.camera.left = -42;
      sun.shadow.camera.right = 42;
      sun.shadow.camera.top = 42;
      sun.shadow.camera.bottom = -42;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.025;
      scene.add(sun);

      const rimLight = new T.DirectionalLight(sec.rimCol, 0.72);
      rimLight.position.set(-24, 18, -28);
      scene.add(rimLight);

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
          w.prevYaw = pad.yaw;
        }
        spawnVirtualizationBeam(st, w.x, w.y, w.z, LY_CHARS[w.charId]?.color || 0x00e5ff);
      });
      spawnMonstersForWave(st, st.wave);

      // Load Warriors asynchronously via hybrid .glb -> procedural fallback loader
      st.warriors.forEach((w) => {
        const cd = LY_CHARS[w.charId] || LY_CHARS[0];
        LYOKO.loadModel(cd.slug, { targetHeight: cd.targetH || 1.75 }).then((res) => {
          if (LYOKO.state !== st || !st.scene || !res.root) return;
          w.model = res;
          res.root.position.set(w.x, w.y, w.z);
          st.scene.add(res.root);
          if (LYOKO.debugSkeletons && res.hasBones && !res.skelHelper) {
            res.skelHelper = new T.SkeletonHelper(res.root);
            st.scene.add(res.skelHelper);
          }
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

LYOKO.unmount = function () {
  const st = LYOKO.state;
  if (!st) return;
  cancelAnimationFrame(st.animId);
  window.removeEventListener("resize", onWindowResize);
  window.removeEventListener("blur", onWindowBlur);
  document.removeEventListener("visibilitychange", onVisChange);
  LYOKO.clearInputs();
  if (typeof SFX !== "undefined" && SFX.lyokoStop) SFX.lyokoStop();
  if (document.pointerLockElement === st.cv && document.exitPointerLock) {
    try { document.exitPointerLock(); } catch (e) { /* ignore */ }
  }
  if (st.renderer) {
    try {
      st.scene?.traverse((obj) => {
        if (obj.isSkinnedMesh && obj.skeleton && obj.skeleton.dispose) {
          obj.skeleton.dispose();
        }
        if (obj.geometry && !obj.geometry.userData?._lyCached) {
          obj.geometry.dispose();
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m.userData?._lyCached) continue;
            if (m.map && !m.map.userData?._lyCached) m.map.dispose();
            m.dispose();
          }
        }
      });
      if (st.envRT) st.envRT.dispose();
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
        try {
          const lk = cv.requestPointerLock();
          if (lk && typeof lk.catch === "function") lk.catch(() => {});
        } catch (err) { /* headless/iframe ok */ }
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
      st.specDist = clamp(st.specDist + Math.sign(e.deltaY) * 2.2, 8, 72);
    }, { passive: false });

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
        if (pinchD) st.specDist = clamp(st.specDist * (pinchD / Math.max(10, nd)), 8, 72);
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

// ------------------------------------------------------------------ Actions, Projectiles & Signature Combat VFX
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
    lyPlaySfx("jump");
    spawnShockwaveRing(st, me.x, me.y + 0.08, me.z, LY_CHARS[me.charId]?.color || 0x00e5ff, 1.45, 0.28);
  }
}

function firePrimary(st) {
  const me = st.warriors[st.meSeat];
  if (!me || !me.alive || me.fireCd > 0) return;
  const cd = LY_CHARS[me.charId] || LY_CHARS[0];
  me.fireCd = cd.rof;
  me.attackT = 0.30;
  me.attackSeq = (me.attackSeq || 0) + 1;
  lyPlaySfx("fire", me.charId);

  st.dom.cross?.classList.add("firing");
  setTimeout(() => st.dom.cross?.classList.remove("firing"), 90);

  const dx = -Math.sin(me.yaw) * Math.cos(me.pitch);
  const dy = Math.sin(me.pitch);
  const dz = -Math.cos(me.yaw) * Math.cos(me.pitch);
  spawnMuzzleFlash(st, me.x + dx * 0.72, me.y + 1.24 + dy * 0.4, me.z + dz * 0.72, cd.color);

  if (me.charId === 3) {
    // Ulrich Katana crescent slash wave
    spawnProjectile(st, me.seat, me.charId, me.x + dx * 0.9, me.y + 1.22 + dy * 0.5, me.z + dz * 0.9,
      dx * 30, dy * 30, dz * 30, cd.dmg, 0.45, 0.95);
  } else if (me.charId === 2) {
    // Yumi Twin spinning 3D Tessen Fans
    for (const off of [-0.07, 0.07]) {
      const a = me.yaw + off;
      const sx = -Math.sin(a) * Math.cos(me.pitch), sz = -Math.cos(a) * Math.cos(me.pitch);
      spawnProjectile(st, me.seat, me.charId, me.x + sx * 0.7, me.y + 1.25, me.z + sz * 0.7,
        sx * 26, dy * 26, sz * 26, cd.dmg, 1.35, 0.52);
    }
  } else {
    const spd = me.charId === 0 ? 38 : me.charId === 1 ? 26 : 24;
    spawnProjectile(st, me.seat, me.charId, me.x + dx * 0.7, me.y + 1.28 + dy * 0.4, me.z + dz * 0.7,
      dx * spd, dy * spd, dz * spd, cd.dmg, 1.5, me.charId === 1 ? 0.85 : 0.48);
  }
  queueEv(st, { k: "fire", a: me.yaw, b: me.pitch, c: 0, by: me.seat, tgt: 255, v1: me.charId, v2: 0 });
}

function triggerAbility(st) {
  const me = st.warriors[st.meSeat];
  if (!me || !me.alive || me.cooldown > 0) return;
  const cd = LY_CHARS[me.charId] || LY_CHARS[0];
  me.cooldown = cd.cd;
  lyPlaySfx("ability", me.charId);

  if (me.charId === 0) { // Odd Energy Shield
    me.shieldT = 3.0;
    me.abilityT = 3.0;
    spawnShockwaveRing(st, me.x, me.y + 0.9, me.z, 0xc084fc, 2.4, 0.35);
  } else if (me.charId === 1) { // Aelita Angel Wings
    me.abilityT = 4.2;
    me.vy = Math.max(me.vy, 7.5);
    spawnShockwaveRing(st, me.x, me.y + 0.4, me.z, 0xff7eb9, 3.0, 0.45);
  } else if (me.charId === 2) { // Yumi Telekinesis AoE knockback
    me.abilityT = 0.9;
    spawnShockwaveRing(st, me.x, me.y + 0.5, me.z, 0xf43f5e, 9.5, 0.55);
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
    spawnShockwaveRing(st, me.x, me.y + 0.2, me.z, 0xfacc15, 2.8, 0.35);
  } else { // William Super Smoke Dash
    me.abilityT = 1.6;
    me.shieldT = 1.2;
    me.vx += -Math.sin(me.yaw) * 18;
    me.vz += -Math.cos(me.yaw) * 18;
    spawnShockwaveRing(st, me.x, me.y + 0.4, me.z, 0x38bdf8, 3.2, 0.42);
  }
  queueEv(st, { k: "ability", a: me.x, b: me.y, c: me.z, by: me.seat, tgt: 255, v1: me.charId, v2: 1 });
}

function buildProjectileVisual(T, kind, isMon) {
  const grp = new T.Group();
  if (isMon) {
    // Menacing crimson-white X.A.N.A. laser bolt
    const core = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 1.15, 8), new T.MeshBasicMaterial({ color: 0xffffff }));
    core.rotation.x = Math.PI / 2;
    const halo = new T.Mesh(
      new T.CylinderGeometry(0.15, 0.15, 1.28, 8),
      new T.MeshBasicMaterial({ color: 0xff1e42, transparent: true, opacity: 0.65, depthWrite: false }),
    );
    halo.rotation.x = Math.PI / 2;
    grp.add(core, halo);
    return grp;
  }
  if (kind === 0) {
    // Odd Laser Arrow: glowing cyan-purple dart + fletching streak
    const shaft = new T.Mesh(new T.CylinderGeometry(0.04, 0.06, 1.1, 8), new T.MeshBasicMaterial({ color: 0xe9d5ff }));
    shaft.rotation.x = Math.PI / 2;
    const tip = new T.Mesh(new T.ConeGeometry(0.12, 0.32, 6), new T.MeshBasicMaterial({ color: 0x38bdf8 }));
    tip.rotation.x = Math.PI / 2; tip.position.z = 0.62;
    const glow = new T.Mesh(
      new T.CylinderGeometry(0.13, 0.03, 1.4, 8),
      new T.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    glow.rotation.x = Math.PI / 2; glow.position.z = -0.15;
    grp.add(shaft, tip, glow);
  } else if (kind === 1) {
    // Aelita Energy Field: luminous pink plasma orb + orbiting ring
    const core = new T.Mesh(new T.SphereGeometry(0.22, 12, 10), new T.MeshBasicMaterial({ color: 0xffffff }));
    const corona = new T.Mesh(
      new T.SphereGeometry(0.36, 12, 10),
      new T.MeshBasicMaterial({ color: 0xff5fa2, transparent: true, opacity: 0.62, depthWrite: false }),
    );
    const ring = new T.Mesh(
      new T.TorusGeometry(0.42, 0.03, 6, 18),
      new T.MeshBasicMaterial({ color: 0x9ef8ff, transparent: true, opacity: 0.75 }),
    );
    grp.add(core, corona, ring);
    grp.userData.spinRing = ring;
  } else if (kind === 2) {
    // Yumi Tessen Fan: spinning crimson-steel crescent fan disc
    const fan = new T.Mesh(
      new T.CylinderGeometry(0.38, 0.05, 0.03, 12, 1, false, 0, Math.PI * 1.25),
      new T.MeshBasicMaterial({ color: 0xf43f5e, side: T.DoubleSide }),
    );
    const rim = new T.Mesh(
      new T.TorusGeometry(0.38, 0.025, 6, 16, Math.PI * 1.25),
      new T.MeshBasicMaterial({ color: 0xfecdd3 }),
    );
    rim.rotation.x = Math.PI / 2;
    grp.add(fan, rim);
    grp.userData.spinY = 26;
  } else if (kind === 3) {
    // Ulrich Sabre Slash: golden-emerald crescent sword-wave
    const arc = new T.Mesh(
      new T.TorusGeometry(0.68, 0.075, 8, 20, Math.PI * 0.95),
      new T.MeshBasicMaterial({ color: 0xfacc15 }),
    );
    arc.rotation.x = Math.PI / 2;
    arc.rotation.z = -Math.PI * 0.48;
    const aura = new T.Mesh(
      new T.TorusGeometry(0.70, 0.15, 8, 20, Math.PI * 0.95),
      new T.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    aura.rotation.copy(arc.rotation);
    grp.add(arc, aura);
  } else {
    // William Zweihander Wave: heavy cyan-obsidian shockwave crescent
    const arc = new T.Mesh(
      new T.TorusGeometry(0.86, 0.10, 8, 22, Math.PI * 1.05),
      new T.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    arc.rotation.x = Math.PI / 2;
    arc.rotation.z = -Math.PI * 0.52;
    const core = new T.Mesh(
      new T.TorusGeometry(0.84, 0.18, 8, 22, Math.PI * 1.05),
      new T.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.48, depthWrite: false }),
    );
    core.rotation.copy(arc.rotation);
    grp.add(arc, core);
  }
  return grp;
}

function getSharedFxGeos(T) {
  if (!LYOKO._fxGeos) {
    const spark = new T.SphereGeometry(1, 6, 5);
    spark.userData._lyCached = true;
    const voxel = new T.BoxGeometry(0.22, 0.22, 0.22);
    voxel.userData._lyCached = true;
    const ring = new T.RingGeometry(0.32, 0.52, 28);
    ring.userData._lyCached = true;
    LYOKO._fxGeos = { spark, voxel, ring };
  }
  return LYOKO._fxGeos;
}

function spawnMuzzleFlash(st, x, y, z, colHex) {
  if (!st.scene || typeof window.THREE === "undefined") return;
  const T = window.THREE;
  const geos = getSharedFxGeos(T);
  const mat = new T.MeshBasicMaterial({
    color: colHex || 0x00e5ff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const mesh = new T.Mesh(geos.spark, mat);
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(0.26);
  st.scene.add(mesh);
  st.trails.push({ mesh, mat, age: 0, dur: 0.14, r0: 0.28, r1: 0.04 });
}

function spawnTrailNode(st, x, y, z, colHex, radius = 0.13, dur = 0.22) {
  if (!st.scene || typeof window.THREE === "undefined" || st.trails.length > 140) return;
  const T = window.THREE;
  const geos = getSharedFxGeos(T);
  const mat = new T.MeshBasicMaterial({
    color: colHex,
    transparent: true,
    opacity: 0.66,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const mesh = new T.Mesh(geos.spark, mat);
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(radius);
  st.scene.add(mesh);
  st.trails.push({ mesh, mat, age: 0, dur, r0: radius, r1: radius * 0.15 });
}

function spawnHitSparks(st, x, y, z, colHex, count = 10) {
  if (!st.scene || typeof window.THREE === "undefined") return;
  const T = window.THREE;
  const geos = getSharedFxGeos(T);
  for (let i = 0; i < count; i++) {
    const mat = new T.MeshBasicMaterial({
      color: i % 3 === 0 ? 0xffffff : colHex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const m = new T.Mesh(geos.spark, mat);
    m.position.set(x, y, z);
    m.scale.setScalar(0.08 + Math.random() * 0.06);
    st.scene.add(m);
    const a = Math.random() * Math.PI * 2;
    const sp = 3.2 + Math.random() * 6.8;
    st.sparks.push({
      mesh: m,
      mat,
      vx: Math.cos(a) * sp,
      vy: 1.5 + Math.random() * 5.2,
      vz: Math.sin(a) * sp,
      life: 0.34 + Math.random() * 0.16,
      maxLife: 0.5,
    });
  }
}

const LY_PROJ_TRAIL_COLS = [0xa855f7, 0xff7eb9, 0xf43f5e, 0xfacc15, 0x38bdf8];

function spawnProjectile(st, ownerSeat, kind, x, y, z, vx, vy, vz, dmg, life, rad, isMon = false) {
  let mesh = null;
  if (st.scene && typeof window.THREE !== "undefined") {
    const T = window.THREE;
    mesh = buildProjectileVisual(T, kind, isMon);
    mesh.position.set(x, y, z);
    mesh.lookAt(x + vx, y + vy, z + vz);
    st.scene.add(mesh);
  }
  const trailCol = isMon ? 0xff1e42 : (LY_PROJ_TRAIL_COLS[kind] || 0x00e5ff);
  st.projectiles.push({ ownerSeat, kind, isMon, x, y, z, vx, vy, vz, dmg, life, rad, mesh, trailCol, trailAcc: 0 });
}

function spawnShockwaveRing(st, x, y, z, colHex, maxRadius = 3.0, duration = 0.4) {
  if (!st.scene || typeof window.THREE === "undefined") return;
  const T = window.THREE;
  const geos = getSharedFxGeos(T);
  const mat = new T.MeshBasicMaterial({
    color: colHex, transparent: true, opacity: 0.82, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending,
  });
  const mesh = new T.Mesh(geos.ring, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  st.scene.add(mesh);
  st.fxRings.push({ mesh, mat, maxR: maxRadius, age: 0, dur: duration, sharedGeo: true });
}

function spawnVirtualizationBeam(st, x, y, z, colHex, playAudio = true) {
  if (playAudio && st.elapsed > 0.05) lyPlaySfx("virt");
  if (!st.scene || typeof window.THREE === "undefined") return;
  const T = window.THREE;
  const grp = new T.Group();
  grp.position.set(x, y, z);
  const mat = new T.MeshBasicMaterial({
    color: colHex || 0x00e5ff, transparent: true, opacity: 0.56, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending,
  });
  const col = new T.Mesh(new T.CylinderGeometry(0.70, 0.70, 12, 18, 1, true), mat);
  col.position.y = 6.0;
  const ringMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false });
  const ring = new T.Mesh(new T.TorusGeometry(0.76, 0.055, 8, 24), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.2;
  const ringTop = new T.Mesh(new T.TorusGeometry(0.68, 0.045, 8, 24), ringMat);
  ringTop.rotation.x = Math.PI / 2;
  ringTop.position.y = 4.2;
  grp.add(col, ring, ringTop);
  st.scene.add(grp);
  st.virtBeams.push({ grp, mat, ring, ringTop, age: 0, dur: 1.1 });
}

function spawnVoxelBurst(st, x, y, z, colHex, count = 16, isMon = false) {
  lyPlaySfx(isMon ? "mon_die" : "devirt");
  spawnShockwaveRing(st, x, y + 0.5, z, colHex, 3.1, 0.44);
  spawnHitSparks(st, x, y + 0.85, z, colHex, 12);
  if (!st.scene || typeof window.THREE === "undefined") return;
  const T = window.THREE;
  const geos = getSharedFxGeos(T);
  const mat = new T.MeshBasicMaterial({ color: colHex });
  for (let i = 0; i < count; i++) {
    const m = new T.Mesh(geos.voxel, mat);
    m.position.set(x, y + 0.8, z);
    st.scene.add(m);
    const a = Math.random() * Math.PI * 2;
    const sp = 2.5 + Math.random() * 5.6;
    st.voxels.push({
      mesh: m,
      vx: Math.cos(a) * sp,
      vy: 3.5 + Math.random() * 6.8,
      vz: Math.sin(a) * sp,
      life: 0.92,
    });
  }
}

// ------------------------------------------------------------------ Co-op X.A.N.A. Monster Waves, HP Bars & AI
function createMonsterHpBar(T) {
  const grp = new T.Group();
  const bg = new T.Mesh(
    new T.PlaneGeometry(1.25, 0.14),
    new T.MeshBasicMaterial({ color: 0x050b14, transparent: true, opacity: 0.75, side: T.DoubleSide, depthWrite: false }),
  );
  const fill = new T.Mesh(
    new T.PlaneGeometry(1.19, 0.09),
    new T.MeshBasicMaterial({ color: 0xff2a4b, side: T.DoubleSide, depthWrite: false }),
  );
  fill.position.z = 0.01;
  grp.add(bg, fill);
  return { grp, fill };
}

function resolveMonsterVisualSlug(st, mtype, monId, wave) {
  // Deterministically showcase all user-supplied monster .glb models (blok, megatank, krab, creeper)
  if (mtype === 0 && st.sector === 4) return "creeper";
  if (mtype === 1 && wave >= 2 && (monId % 2 === 1)) return "krab";
  return LY_MON_DEFS[mtype]?.slug || "kankrelat";
}

function spawnMonstersForWave(st, wave) {
  for (const m of st.monsters) {
    if (m.mesh && st.scene) st.scene.remove(m.mesh);
    if (m.hpBar && st.scene) st.scene.remove(m.hpBar.grp);
  }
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
    const monId = wave * 16 + idx;
    const visSlug = resolveMonsterVisualSlug(st, mtype, monId, wave);
    const visYOff = visSlug === "krab" ? 0.0 : (visSlug === "creeper" ? 0.0 : def.yOff);
    const visTargetH = visSlug === "krab" ? 2.15 : (visSlug === "creeper" ? 1.35 : def.h);

    const mon = {
      id: monId,
      type: mtype,
      visSlug,
      x: mx,
      y: visYOff + 0.1,
      baseY: visYOff,
      z: mz,
      netX: null,
      netY: null,
      netZ: null,
      moving: false,
      attackT: 0,
      attackSeq: 0,
      yaw: Math.atan2(-mx, -mz),
      hp: def.hp,
      maxHp: def.hp,
      alive: true,
      fireCd: 1.0 + (idx * 0.35),
      hitFlashT: 0,
      mesh: null,
      model: null,
      hpBar: null,
    };
    st.monsters.push(mon);
    if (st.scene && typeof window.THREE !== "undefined") {
      const T = window.THREE;
      const hpBar = createMonsterHpBar(T);
      hpBar.grp.visible = false;
      st.scene.add(hpBar.grp);
      mon.hpBar = hpBar;

      spawnVirtualizationBeam(st, mx, 0, mz, 0xff1e42, idx === 0);
      LYOKO.loadModel(visSlug, { targetHeight: visTargetH }).then((res) => {
        if (LYOKO.state !== st || !st.scene || !res.root || !mon.alive) return;
        mon.model = res;
        mon.mesh = res.root;
        res.root.position.set(mon.x, mon.y, mon.z);
        st.scene.add(res.root);
        if (LYOKO.debugSkeletons && res.hasBones && !res.skelHelper) {
          res.skelHelper = new T.SkeletonHelper(res.root);
          st.scene.add(res.skelHelper);
        }
      });
    }
  });
}

function damageMonster(st, m, baseDmg, isCrit, bySeat) {
  if (!m || !m.alive) return;
  const dmg = isCrit ? Math.round(baseDmg * 2.0) : baseDmg;
  m.hp = Math.max(0, m.hp - dmg);
  m.hitFlashT = 0.18;
  lyPlaySfx(isCrit ? "crit" : "mon_hit");
  spawnShockwaveRing(st, m.x, m.y + 0.7, m.z, isCrit ? 0xfacc15 : 0xff4769, isCrit ? 1.95 : 1.15, 0.22);
  spawnHitSparks(st, m.x, m.y + 0.75, m.z, isCrit ? 0xfacc15 : 0xff4769, isCrit ? 12 : 7);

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
    spawnVoxelBurst(st, m.x, m.y, m.z, 0xff1e42, 18, true);
    if (m.model?.skelHelper && st.scene) st.scene.remove(m.model.skelHelper);
    if (m.mesh && st.scene) st.scene.remove(m.mesh);
    if (m.hpBar && st.scene) st.scene.remove(m.hpBar.grp);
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

  st.elapsed += dt;

  // Adaptive DPR scaling with recovery (ignores initial 2.5 s of .glb parsing/shader compile)
  if (st.elapsed > 2.5 && st.renderer) {
    st.frameTimes.push(rawDt * 1000);
    if (st.frameTimes.length >= 60) {
      const avg = st.frameTimes.reduce((a, b) => a + b, 0) / st.frameTimes.length;
      st.frameTimes.length = 0;
      if (avg > 34 && st.dpr > 0.85) {
        st.dpr = Math.max(0.85, +(st.dpr - 0.25).toFixed(2));
        resizeRenderer(st);
      } else if (avg < 14 && st.dpr < st.maxDpr) {
        st.dpr = Math.min(st.maxDpr, +(st.dpr + 0.2).toFixed(2));
        resizeRenderer(st);
      }
    }
  }

  if (st.binTex) st.binTex.offset.y -= dt * 0.65;
  if (st.skyDome) st.skyDome.uniforms.uTime.value = st.elapsed;
  if (st.digitalSea) st.digitalSea.uniforms.uTime.value = st.elapsed;
  if (st.bridgeUniforms) st.bridgeUniforms.uTime.value = st.elapsed;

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
      me.yaw = pad.yaw || 0; me.hp = 100; me.alive = true;
      spawnVirtualizationBeam(st, me.x, pad.y, me.z, LY_CHARS[me.charId]?.color || 0x00e5ff);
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

  const wasGrounded = me.grounded;
  const preLandVy = me.vy;
  const gY = groundHeightAt(st, me.x, me.y, me.z, 0.42);
  if (gY !== null && me.y <= gY + 0.08 && me.vy <= 0.5) {
    me.y = gY;
    me.vy = 0;
    me.grounded = true;
    if (!wasGrounded && preLandVy < -3.8) {
      lyPlaySfx("land");
      st.camLandDip = Math.min(0.24, -preLandVy * 0.017);
      spawnShockwaveRing(st, me.x, me.y + 0.04, me.z, LY_CHARS[me.charId]?.color || 0x00e5ff, 1.15, 0.22);
    }
  } else {
    me.grounded = false;
  }

  const curSpd = Math.hypot(me.vx, me.vz);
  if (me.grounded && me.vehicleT <= 0 && curSpd > 1.6) {
    me.stepAcc = (me.stepAcc || 0) + dt * (1.7 + curSpd * 0.28);
    if (me.stepAcc >= 1.0) {
      me.stepAcc -= 1.0;
      lyPlaySfx("step");
    }
  }
  if (typeof SFX !== "undefined" && SFX.lyokoSet) {
    SFX.lyokoSet(curSpd / 12.0, me.vehicleT > 0, Math.hypot(me.x, me.z) < 5.0);
  }

  // Jump pads (Mountain & ramps)
  for (const jp of st.jumpPads) {
    if (Math.hypot(me.x - jp.x, me.z - jp.z) < jp.r && Math.abs(me.y - jp.y) < 1.2) {
      me.vy = 14.5;
      me.grounded = false;
      lyPlaySfx("pad");
      spawnShockwaveRing(st, jp.x, jp.y + 0.25, jp.z, 0x00e5ff, 2.6, 0.38);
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
        me.vehicleKind = pk.kind;
      }
      lyPlaySfx("pickup");
      spawnShockwaveRing(st, pk.x, pk.y + 0.3, pk.z, 0x22c55e, 2.2, 0.35);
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
  if (me.shieldT > 0) {
    lyPlaySfx("deflect");
    spawnShockwaveRing(st, me.x, me.y + 1.0, me.z, 0x38bdf8, 1.6, 0.22);
    spawnHitSparks(st, me.x, me.y + 1.05, me.z, 0x38bdf8, 8);
    return; // Energy Shield / Super Smoke blocks hit
  }
  me.hp = Math.max(0, me.hp - dmg);
  me.hitFlashT = 0.20;
  st.camShake = Math.min(0.35, st.camShake + 0.18);
  st.dom.cross?.classList.add("hit");
  setTimeout(() => st.dom.cross?.classList.remove("hit"), 120);
  lyPlaySfx("hit");
  spawnHitSparks(st, me.x, me.y + 1.0, me.z, 0xff4769, 9);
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
    const wasAlive = w.alive;
    const nextAlive = !!(r.flags & FLAG_ALIVE);

    if (!w.netPos) {
      w.netPos = { x: r.x, y: r.y, z: r.z };
    }
    w.remoteAge = (w.remoteAge || 0) + dt;
    // Ant SDR E200 TD-CDMA predictive dead-reckoning between 34-byte RF bursts (capped at 220 ms)
    if (nextAlive && w.remoteAge < 0.22) {
      w.netPos.x += (r.vx || 0) * dt;
      w.netPos.y += (r.vy || 0) * dt;
      w.netPos.z += (r.vz || 0) * dt;
      if (r.flags & FLAG_GROUNDED) {
        const gY = groundHeightAt(st, w.netPos.x, w.netPos.y + 0.35, w.netPos.z, 0.38);
        if (gY !== null) w.netPos.y = gY;
      }
    }

    const prevX = w.x, prevZ = w.z;
    const gap = Math.hypot(w.netPos.x - w.x, w.netPos.z - w.z);
    if ((!wasAlive && nextAlive) || gap > 11.0) {
      w.x = w.netPos.x; w.y = w.netPos.y; w.z = w.netPos.z;
      w.yaw = r.yaw; w.pitch = r.pitch;
    } else {
      w.x = damp(w.x, w.netPos.x, 16, dt);
      w.y = damp(w.y, w.netPos.y, 18, dt);
      w.z = damp(w.z, w.netPos.z, 16, dt);
      w.yaw = dampAngle(w.yaw, r.yaw, 16, dt);
      w.pitch = damp(w.pitch, r.pitch, 16, dt);
    }

    const frameSpd = Math.hypot(w.x - prevX, w.z - prevZ) / Math.max(0.004, dt);
    const pktSpd = Math.hypot(r.vx || 0, r.vz || 0);
    w.animSpd = damp(w.animSpd || 0, Math.max(pktSpd, Math.min(22, frameSpd)), 14, dt);
    w.vx = r.vx; w.vy = r.vy; w.vz = r.vz;
    w.hp = r.hp;
    w.flags = r.flags;
    w.alive = nextAlive;
    if (!wasAlive && w.alive) {
      spawnVirtualizationBeam(st, w.x, w.y, w.z, LY_CHARS[w.charId]?.color || 0x00e5ff);
    }
    w.grounded = !!(r.flags & FLAG_GROUNDED);
    w.vehicleT = (r.flags & FLAG_VEHICLE) ? 1 : 0;
    w.shieldT = (r.flags & FLAG_SHIELD) ? 1 : 0;
    w.abilityT = (r.flags & FLAG_ABILITY) ? 1 : 0;
    if ((r.flags & FLAG_ATTACK) && w.attackT <= 0.02) {
      w.attackT = 0.24;
      w.attackSeq = (w.attackSeq || 0) + 1;
    }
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
    p.trailAcc = (p.trailAcc || 0) + dt;
    if (p.trailAcc >= 0.022) {
      p.trailAcc = 0;
      spawnTrailNode(st, p.x, p.y, p.z, p.trailCol || 0x00e5ff, p.kind === 3 || p.kind === 4 ? 0.18 : 0.11, 0.20);
    }
    if (p.mesh) {
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.mesh.userData.spinY) p.mesh.rotation.y += dt * p.mesh.userData.spinY;
      if (p.mesh.userData.spinRing) {
        p.mesh.userData.spinRing.rotation.x += dt * 9;
        p.mesh.userData.spinRing.rotation.y += dt * 7;
      }
    }

    let hit = p.life <= 0;
    if (!hit && !p.isMon && st.mode === 1) {
      for (const m of st.monsters) {
        if (!m.alive) continue;
        const def = LY_MON_DEFS[m.type];
        const centerY = m.y + (def.h * 0.45);
        const dist = Math.hypot(p.x - m.x, p.y - centerY, p.z - m.z);
        if (dist <= def.r + p.rad) {
          hit = true;
          if (p.ownerSeat === st.meSeat) {
            const toHitX = p.x - m.x, toHitZ = p.z - m.z;
            const fwdX = Math.sin(m.yaw), fwdZ = Math.cos(m.yaw);
            const dot = toHitX * fwdX + toHitZ * fwdZ;
            const crit = dot > 0 || p.y > centerY + def.r * 0.25;
            damageMonster(st, m, p.dmg, crit, p.ownerSeat);
          } else {
            spawnHitSparks(st, p.x, p.y, p.z, p.trailCol || 0xff4769, 6);
          }
          break;
        }
      }
    }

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
    if (m.attackT > 0) m.attackT = Math.max(0, m.attackT - dt);
    const def = LY_MON_DEFS[m.type];
    const prevMx = m.x, prevMz = m.z;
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
    m.yaw = dampAngle(m.yaw, Math.atan2(dx, dz), 9, dt);
    if (dist > (m.type === 1 ? 6.5 : 4.2)) {
      m.x += (dx / dist) * def.spd * dt;
      m.z += (dz / dist) * def.spd * dt;
    }
    // Smoothly reconcile guest/spectator monsters toward host 1 Hz RF sync target
    if ((!st.isHost || st.spec) && m.netX !== null) {
      m.x = damp(m.x, m.netX, 7, dt);
      m.z = damp(m.z, m.netZ, 7, dt);
    }
    if (m.type === 2) {
      m.y = def.yOff + Math.sin(st.elapsed * 3.2 + m.id) * 0.45;
    } else if (m.type === 1 && m.visSlug === "blok") {
      m.y = m.baseY + Math.sin(st.elapsed * 2.4 + m.id) * 0.14;
    }
    m.moving = Math.hypot(m.x - prevMx, m.z - prevMz) > dt * 0.45;
    if (Math.hypot(m.x, m.z) < 5.6 && (st.isHost || st.warriors.length === 1)) {
      st.towerPct = Math.max(0, st.towerPct - dt * 1.4);
    }
    m.fireCd -= dt;
    if (m.fireCd <= 0) {
      m.fireCd = def.rof;
      let targetW = null, bestD = 22;
      for (const w of st.warriors) {
        if (!w.alive) continue;
        const d = Math.hypot(w.x - m.x, w.z - m.z);
        if (d < bestD) { bestD = d; targetW = w; }
      }
      if (targetW) {
        m.attackT = 0.36;
        m.attackSeq = (m.attackSeq || 0) + 1;
        lyPlaySfx("mon_fire");
        const vx = targetW.x - m.x, vy = (targetW.y + 0.9) - (m.y + 0.45), vz = targetW.z - m.z;
        const n = Math.max(0.1, Math.hypot(vx, vy, vz));
        spawnMuzzleFlash(st, m.x + (vx / n) * 0.6, m.y + 0.45, m.z + (vz / n) * 0.6, 0xff1e42);
        spawnProjectile(st, 254, 4, m.x, m.y + 0.45, m.z, (vx / n) * 18, (vy / n) * 18, (vz / n) * 18, def.dmg, 1.5, 0.55, true);
      }
    }
  }

  if ((st.isHost || (st.spec === false && st.warriors.length === 1)) && aliveCount === 0 && !st.deactivated) {
    if (st.wave < 5) {
      st.waveClearTimer += dt;
      if (st.waveClearTimer >= 2.2) {
        st.waveClearTimer = 0;
        st.wave += 1;
        lyPlaySfx("wave");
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
        spawnShockwaveRing(st, 0, 0.25, 0, LY_CHARS[me.charId]?.color || 0x00e5ff, 5.2, 0.55);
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
    const canDeactivate = !st.deactivated && ((st.wave >= 5 && aliveMons === 0) || (st.wave >= 4 && aliveMons <= 1));
    const inTower = me && me.alive && Math.hypot(me.x, me.z) < 4.8 && Math.abs(me.y) < 3.0;
    if (st.dom.ltCode) st.dom.ltCode.hidden = !(canDeactivate && inTower);
    const holdingCode = inTower && (LYOKO.keys.has("f") || st.touchBtns.code);
    if (canDeactivate && holdingCode) {
      st.towerHold = Math.min(3.0, st.towerHold + dt);
      if (st.elapsed - (st.lastCodeTick || 0) >= 0.28) {
        st.lastCodeTick = st.elapsed;
        lyPlaySfx("code_tick");
      }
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
  lyPlaySfx("code_lyoko");
  spawnShockwaveRing(st, 0, 0.4, 0, 0xffffff, 24.0, 1.1);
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
  if (typeof SFX !== "undefined" && SFX.lyokoStop) SFX.lyokoStop();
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

// ------------------------------------------------------------------ Visual Animation, Procedural Motion & Camera
function updateGlbClipState(mod, desired, fadeSec = 0.16) {
  if (!mod.mixer || !mod.actions) return false;
  const targetKey = mod.actions[desired] ? desired : (mod.actions.idle ? "idle" : null);
  if (!targetKey) return false;
  const act = mod.actions[targetKey];
  if (mod.activeAnim !== targetKey) {
    const prev = mod.activeAnim ? mod.actions[mod.activeAnim] : null;
    if (prev && prev !== act) prev.fadeOut(fadeSec);
    act.reset().setEffectiveWeight(1.0).fadeIn(fadeSec).play();
    mod.activeAnim = targetKey;
  }
  return true;
}

function applyEntityHitFlash(mod, flashT, flashHex = 0xff4769) {
  if (!mod || !mod.hitMats || !mod.hitMats.length) return;
  if (flashT > 0) {
    mod.wasFlashing = true;
    const p = clamp(flashT / 0.18, 0, 1);
    for (const hm of mod.hitMats) {
      hm.mat.emissive.setHex(flashHex);
      hm.mat.emissiveIntensity = hm.baseInt + p * 0.85;
    }
  } else if (mod.wasFlashing) {
    mod.wasFlashing = false;
    for (const hm of mod.hitMats) {
      hm.mat.emissive.setHex(hm.baseHex);
      hm.mat.emissiveIntensity = hm.baseInt;
    }
  }
}

function stepVisuals(st, dt) {
  // Pickup hover spinners
  for (const pk of st.pickups) {
    if (!pk.mesh) continue;
    pk.mesh.visible = pk.cd <= 0;
    pk.mesh.rotation.y += dt * 1.85;
    pk.mesh.position.y = pk.y + 0.92 + Math.sin(st.elapsed * 3.0 + pk.id) * 0.16;
  }

  // Animated Sector World Props (swaying forest trees, levitating obelisk tips, pulsing ice crystals, Carthage holo-cubes)
  if (st.animProps) {
    for (const ap of st.animProps) {
      if (ap.kind === "tree") {
        ap.obj.rotation.z = Math.sin(st.elapsed * 1.35 + ap.phase) * 0.032;
        ap.obj.rotation.x = Math.cos(st.elapsed * 1.05 + ap.phase) * 0.024;
      } else if (ap.kind === "float") {
        ap.obj.position.y = ap.baseY + Math.sin(st.elapsed * 2.2 + ap.phase) * 0.14;
        ap.obj.rotation.y += dt * 0.85;
      } else if (ap.kind === "pulse") {
        ap.obj.emissiveIntensity = 0.30 + 0.22 * (0.5 + 0.5 * Math.sin(st.elapsed * 2.6 + ap.phase));
      } else if (ap.kind === "holo") {
        ap.obj.position.y = ap.baseY + Math.sin(st.elapsed * 2.8 + ap.phase) * 0.12;
        ap.obj.rotation.y += dt * 1.9;
        ap.obj.rotation.x += dt * 1.1;
      }
    }
  }

  // Jump pad rising vortex rings
  for (const jp of st.jumpPads) {
    if (jp.ring) {
      const cyc = (st.elapsed * 1.5 + jp.x * 0.1) % 1;
      jp.ring.position.y = 0.25 + cyc * 2.1;
      jp.ring.scale.setScalar(1.0 - cyc * 0.32);
      jp.ring.material.opacity = (1.0 - cyc) * 0.88;
    }
  }

  // Carthage Sector 5 celestial gyroscopic rings
  if (st.carthageRings) {
    st.carthageRings.forEach((ring, idx) => {
      ring.rotation.z += dt * (0.09 + idx * 0.045) * (idx % 2 === 0 ? 1 : -1);
      ring.rotation.y += dt * 0.06;
    });
  }

  // Ambient floating particles gentle drift
  if (st.ambientParticles) {
    st.ambientParticles.rotation.y += dt * 0.03;
    st.ambientParticles.position.y = Math.sin(st.elapsed * 0.65) * 0.72;
  }

  // Way Tower state color, helical scanner rings & core light
  if (st.towerMesh) {
    let col = 0x38bdf8;
    if (st.deactivated) col = 0xffffff;
    else if (st.mode === 1) col = 0xff2a4b;
    else if (st.towerOwner < st.warriors.length) col = LY_CHARS[st.warriors[st.towerOwner]?.charId || 0]?.color || 0x00e5ff;
    st.towerMesh.haloMat.color.setHex(col);
    st.towerMesh.ringMat.color.setHex(col);
    st.towerMesh.beamMat.color.setHex(col);
    if (st.towerMesh.light) {
      st.towerMesh.light.color.setHex(col);
      st.towerMesh.light.intensity = 3.1 + Math.sin(st.elapsed * 4.0) * 0.6;
    }
    if (st.towerMesh.lightBack) {
      st.towerMesh.lightBack.color.setHex(col);
    }
    if (st.towerMesh.glbMaterials) {
      for (const gm of st.towerMesh.glbMaterials) gm.emissive.setHex(col);
    }
    st.towerMesh.halo.rotation.z += dt * 1.4;
    if (st.towerMesh.halo2) st.towerMesh.halo2.rotation.z -= dt * 1.05;
    st.towerMesh.ring.rotation.z -= dt * 0.6;
    if (st.towerMesh.helix1 && st.towerMesh.helix2) {
      const h1 = (st.elapsed * 0.35) % 1;
      const h2 = (st.elapsed * 0.35 + 0.5) % 1;
      st.towerMesh.helix1.position.y = 1.0 + h1 * 18.5;
      st.towerMesh.helix2.position.y = 1.0 + h2 * 18.5;
      st.towerMesh.helix1.scale.setScalar(1.08 - h1 * 0.35);
      st.towerMesh.helix2.scale.setScalar(1.08 - h2 * 0.35);
    }
  }

  // Warriors (17-bone SkinnedMesh .glb & articulated 2-segment procedural rigs)
  for (const w of st.warriors) {
    if (w.attackT > 0 && w.seat !== st.meSeat) w.attackT = Math.max(0, w.attackT - dt);
    if (w.hitFlashT > 0) w.hitFlashT = Math.max(0, w.hitFlashT - dt);

    const mod = w.model;
    if (!mod || !mod.root) continue;
    mod.root.visible = w.alive;
    if (mod.skelHelper) mod.skelHelper.visible = w.alive && LYOKO.debugSkeletons;
    if (!w.alive) continue;

    applyEntityHitFlash(mod, w.hitFlashT, 0xff5a7a);

    mod.root.position.set(w.x, w.y, w.z);
    mod.root.rotation.y = w.yaw + Math.PI;

    let yawDelta = ((w.yaw - (w.prevYaw ?? w.yaw) + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    w.prevYaw = w.yaw;
    w.turnRate = damp(w.turnRate || 0, clamp(yawDelta / Math.max(0.005, dt), -6, 6), 10, dt);

    const isRemote = st.spec || w.seat !== st.meSeat;
    const spd = isRemote ? (w.animSpd ?? Math.hypot(w.vx, w.vz)) : Math.hypot(w.vx, w.vz);
    if (spd > 0.35 && w.grounded && w.vehicleT <= 0) {
      w.walkPhase += dt * (7.5 + spd * 0.85);
    }

    // Terrain-projected contact shadow, aura ring, ability FX & matching 3D Hover Vehicle
    const ov = mod.overlays;
    if (ov) {
      const gY = groundHeightAt(st, w.x, w.y + 0.2, w.z, 0.35);
      const alt = gY !== null ? Math.max(0, w.y - gY) : 3.0;
      const dropY = gY !== null ? (gY - w.y) + 0.03 : -100;
      if (ov.shadow) {
        ov.shadow.visible = gY !== null && alt < 8.0;
        ov.shadow.position.y = dropY;
        const sScale = clamp(1 - alt * 0.1, 0.35, 1.0);
        ov.shadow.scale.setScalar(sScale);
      }
      if (ov.auraRing) {
        ov.auraRing.visible = gY !== null && alt < 4.5;
        ov.auraRing.position.y = dropY + 0.008;
        ov.auraRing.rotation.z += dt * 1.5;
      }
      if (ov.shield) {
        ov.shield.visible = w.shieldT > 0 && w.charId === 0;
        if (ov.shieldDome) ov.shieldDome.rotation.y += dt * 2.5;
        if (ov.shieldWire) ov.shieldWire.rotation.y -= dt * 2.2;
      }
      if (ov.wings) {
        ov.wings.visible = w.charId === 1 && w.abilityT > 0;
        if (ov.wings.visible) {
          const flap = Math.sin(st.elapsed * 11) * 0.36;
          if (ov.wingL && ov.wingR) {
            ov.wingL.rotation.y = -0.26 + flap;
            ov.wingR.rotation.y = 0.26 - flap;
          } else {
            ov.wings.rotation.x = flap * 0.6;
          }
        }
      }
      if (ov.sprintAura) {
        ov.sprintAura.visible = w.charId === 3 && w.abilityT > 0;
        ov.sprintAura.rotation.y += dt * 14;
      }
      if (ov.smokeGrp) {
        ov.smokeGrp.visible = w.charId === 4 && w.abilityT > 0;
        ov.smokeGrp.rotation.y += dt * 9;
      }
      if (ov.hover) {
        ov.hover.visible = w.vehicleT > 0;
        if (ov.hover.visible && ov.hoverVariants) {
          const vk = clamp(w.vehicleKind || 0, 0, 2);
          ov.hoverVariants.forEach((vm, vi) => { vm.visible = vi === vk; });
          if (ov.hoverThrusters && ov.hoverThrusters[vk]) {
            ov.hoverThrusters[vk].scale.y = 0.8 + Math.sin(st.elapsed * 28) * 0.22 + clamp(spd * 0.06, 0, 0.7);
          }
        }
        ov.hover.rotation.z = damp(ov.hover.rotation.z, clamp(-w.turnRate * 0.09, -0.38, 0.38), 14, dt);
        ov.hover.position.y = 0.10 + Math.sin(st.elapsed * 5.0 + w.seat) * 0.04;
      }
    }

    const onVeh = w.vehicleT > 0;
    const isSprint = (w.charId === 3 && w.abilityT > 0) || spd > 11.2;
    const locoClip = (onVeh && mod.actions.hoverboard)
      ? "hoverboard"
      : (!w.grounded ? "jump" : (spd > 0.55 ? (isSprint && mod.actions.sprint ? "sprint" : "run") : "idle"));
    const hasSkeletal = updateGlbClipState(mod, locoClip, 0.16);

    if (hasSkeletal) {
      if (mod.activeAnim === "run" && mod.actions.run) {
        mod.actions.run.timeScale = clamp(spd / 7.8, 0.65, 1.48);
      } else if (mod.activeAnim === "sprint" && mod.actions.sprint) {
        mod.actions.sprint.timeScale = clamp(spd / 13.5, 0.75, 1.45);
      }
      // Layer non-blocking upper-body Attack & Ability actions over locomotion
      if (w.attackT > 0 && mod.actions.attack && mod.lastAtkTrig !== w.attackSeq) {
        mod.lastAtkTrig = w.attackSeq;
        mod.actions.attack.reset().setEffectiveTimeScale(1.06).setEffectiveWeight(0.92).fadeIn(0.05).play();
      }
      if (mod.actions.ability) {
        if (w.abilityT > 0 && (w.charId === 1 || w.charId === 0 || w.charId === 2)) {
          if (!mod.actions.ability.isRunning()) {
            mod.actions.ability.reset().setEffectiveWeight(0.58).fadeIn(0.14).play();
          }
        } else if (mod.actions.ability.isRunning()) {
          mod.actions.ability.fadeOut(0.16);
        }
      }
      mod.mixer.update(dt);

      // Dynamic vertical aim-pitch tracking on Chest & Head bones + smooth turn banking on pivot
      if (mod.bones) {
        const aimP = clamp(-w.pitch * 0.32, -0.42, 0.42);
        if (mod.bones.Chest) mod.bones.Chest.rotation.x += aimP * 0.55;
        if (mod.bones.Head) mod.bones.Head.rotation.x += aimP * 0.45;
      }
      if (mod.pivot) {
        const targetLift = onVeh ? (0.28 + Math.sin(st.elapsed * 5.0 + w.seat) * 0.04) : 0;
        const targetBank = clamp(-w.turnRate * (onVeh ? 0.08 : 0.045), -0.32, 0.32);
        mod.pivot.position.y = damp(mod.pivot.position.y, targetLift, 16, dt);
        mod.pivot.rotation.z = damp(mod.pivot.rotation.z, targetBank, 14, dt);
      }
    } else if (mod.rig) {
      // Articulated 2-segment procedural Warrior rig (hips, knees, shoulders, elbows)
      const r = mod.rig;
      const moving = spd > 0.55 && w.grounded && !onVeh;
      const ph = w.walkPhase;
      const swing = moving ? Math.sin(ph) * 0.68 : 0;
      const cSwing = moving ? Math.cos(ph) : 0;
      if (onVeh) {
        r.legL.rotation.x = -0.48; r.legR.rotation.x = -0.42;
        if (r.shinL) r.shinL.rotation.x = 0.65;
        if (r.shinR) r.shinR.rotation.x = 0.60;
        r.armL.rotation.x = -0.45; r.armR.rotation.x = w.attackT > 0 ? -1.45 : 0.32;
        if (r.foreL) r.foreL.rotation.x = -0.38;
        if (r.foreR) r.foreR.rotation.x = w.attackT > 0 ? -0.25 : -0.35;
        r.body.position.y = 0.28 + Math.sin(st.elapsed * 5.0 + w.seat) * 0.04;
        r.body.rotation.y = 0.48;
      } else if (!w.grounded) {
        r.legL.rotation.x = -0.72; r.legR.rotation.x = 0.18;
        if (r.shinL) r.shinL.rotation.x = 1.05;
        if (r.shinR) r.shinR.rotation.x = 0.52;
        r.armL.rotation.x = -0.38; r.armR.rotation.x = w.attackT > 0 ? -1.48 : -0.32;
        if (r.foreL) r.foreL.rotation.x = -0.45;
        if (r.foreR) r.foreR.rotation.x = -0.42;
        r.body.position.y = 0.04;
        r.body.rotation.y = 0;
      } else {
        r.legL.rotation.x = -swing;
        r.legR.rotation.x = swing;
        if (r.shinL) r.shinL.rotation.x = moving ? clamp(0.12 + Math.max(0, -cSwing) * 0.88, 0.06, 1.2) : 0.06;
        if (r.shinR) r.shinR.rotation.x = moving ? clamp(0.12 + Math.max(0, cSwing) * 0.88, 0.06, 1.2) : 0.06;
        r.armL.rotation.x = swing * 0.72;
        r.armR.rotation.x = w.attackT > 0 ? -1.48 : -swing * 0.72;
        if (r.foreL) r.foreL.rotation.x = moving ? -(0.38 + Math.max(0, -swing) * 0.45) : -0.22;
        if (r.foreR) r.foreR.rotation.x = w.attackT > 0 ? -0.20 : (moving ? -(0.38 + Math.max(0, swing) * 0.45) : -0.24);
        r.body.position.y = moving ? Math.abs(Math.sin(ph)) * 0.065 : Math.sin(st.elapsed * 2.4 + w.seat) * 0.015;
        r.body.rotation.y = moving ? Math.sin(ph) * 0.08 : 0;
      }
      r.body.rotation.x = damp(r.body.rotation.x, clamp(spd * 0.018, 0, 0.22), 14, dt);
      r.body.rotation.z = damp(r.body.rotation.z, clamp(-w.turnRate * 0.05, -0.24, 0.24), 14, dt);
      if (r.head) r.head.rotation.x = clamp(-w.pitch * 0.45, -0.45, 0.45);
    }
  }

  // Monsters (Skeletal .glb rigs, procedural rigs & floating 3D HP bars)
  for (const m of st.monsters) {
    if (m.hitFlashT > 0) m.hitFlashT = Math.max(0, m.hitFlashT - dt);
    if (m.hpBar) {
      const showHp = m.alive && m.hp < m.maxHp;
      m.hpBar.grp.visible = showHp;
      if (showHp && st.cam) {
        const def = LY_MON_DEFS[m.type];
        m.hpBar.grp.position.set(m.x, m.y + (def.h || 1.6) + 0.45, m.z);
        m.hpBar.grp.quaternion.copy(st.cam.quaternion);
        const pct = clamp(m.hp / Math.max(1, m.maxHp), 0.02, 1);
        m.hpBar.fill.scale.x = pct;
        m.hpBar.fill.position.x = -(1 - pct) * 0.595;
      }
    }
    if (!m.mesh) continue;
    m.mesh.visible = m.alive;
    if (m.model?.skelHelper) m.model.skelHelper.visible = m.alive && LYOKO.debugSkeletons;
    if (!m.alive) continue;

    applyEntityHitFlash(m.model, m.hitFlashT, 0xffffff);
    m.mesh.position.set(m.x, m.y, m.z);
    m.mesh.rotation.y = m.yaw;

    const mod = m.model;
    const rig = mod?.rig;
    const piv = mod?.pivot;
    if (mod && mod.mixer) {
      updateGlbClipState(mod, m.moving ? "run" : "idle", 0.16);
      if (m.attackT > 0 && mod.actions.attack && mod.lastAtkTrig !== m.attackSeq) {
        mod.lastAtkTrig = m.attackSeq;
        mod.actions.attack.reset().setEffectiveWeight(0.95).fadeIn(0.05).play();
      }
      mod.mixer.update(dt);
    } else if (rig) {
      if (rig.legs && rig.legs.length) {
        rig.legs.forEach((lg, idx) => {
          lg.rotation.x = Math.sin(st.elapsed * 16 + idx * 1.4) * 0.38;
        });
      }
      if (rig.wings && rig.wings.length) {
        const buzz = Math.sin(st.elapsed * 46) * 0.44;
        rig.wings.forEach((wObj) => {
          wObj.mesh.rotation.z = wObj.sx * buzz;
        });
      }
      if (rig.body && m.attackT > 0) {
        rig.body.position.z = -Math.sin((m.attackT / 0.36) * Math.PI) * 0.18;
      } else if (rig.body) {
        rig.body.position.z = 0;
      }
    } else if (piv) {
      if (m.visSlug === "blok") {
        piv.rotation.y += dt * 0.55;
      }
    }
  }

  // Projectile trails & muzzle flashes
  for (let i = st.trails.length - 1; i >= 0; i--) {
    const tr = st.trails[i];
    tr.age += dt;
    const p = clamp(tr.age / tr.dur, 0, 1);
    tr.mesh.scale.setScalar(lerp(tr.r0, tr.r1, p));
    tr.mat.opacity = (1 - p) * 0.72;
    if (tr.age >= tr.dur) {
      st.scene?.remove(tr.mesh);
      tr.mat.dispose();
      st.trails.splice(i, 1);
    }
  }

  // Directional hit sparks
  for (let i = st.sparks.length - 1; i >= 0; i--) {
    const sp = st.sparks[i];
    sp.life -= dt;
    sp.vy -= 16 * dt;
    sp.mesh.position.x += sp.vx * dt;
    sp.mesh.position.y += sp.vy * dt;
    sp.mesh.position.z += sp.vz * dt;
    sp.mat.opacity = clamp(sp.life / sp.maxLife, 0, 1);
    if (sp.life <= 0) {
      st.scene?.remove(sp.mesh);
      sp.mat.dispose();
      st.sparks.splice(i, 1);
    }
  }

  // Shockwave rings
  for (let i = st.fxRings.length - 1; i >= 0; i--) {
    const fx = st.fxRings[i];
    fx.age += dt;
    const p = clamp(fx.age / fx.dur, 0, 1);
    const sc = 0.25 + p * fx.maxR;
    fx.mesh.scale.set(sc, sc, 1);
    fx.mat.opacity = (1 - p) * 0.78;
    if (fx.age >= fx.dur) {
      st.scene?.remove(fx.mesh);
      if (!fx.sharedGeo) fx.mesh.geometry.dispose();
      fx.mat.dispose();
      st.fxRings.splice(i, 1);
    }
  }

  // Dual-ring Scanner Virtualization light columns
  for (let i = st.virtBeams.length - 1; i >= 0; i--) {
    const vb = st.virtBeams[i];
    vb.age += dt;
    const p = clamp(vb.age / vb.dur, 0, 1);
    vb.ring.position.y = p * 5.2;
    vb.ring.scale.setScalar(1 + p * 0.4);
    if (vb.ringTop) {
      vb.ringTop.position.y = 4.5 - p * 4.3;
      vb.ringTop.scale.setScalar(0.85 + (1 - p) * 0.35);
    }
    vb.mat.opacity = (1 - p) * 0.56;
    vb.grp.scale.set(1 - p * 0.35, 1, 1 - p * 0.35);
    if (vb.age >= vb.dur) {
      st.scene?.remove(vb.grp);
      st.virtBeams.splice(i, 1);
    }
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
    v.mesh.scale.setScalar(clamp(v.life * 1.1, 0.05, 1));
    if (v.life <= 0) {
      st.scene?.remove(v.mesh);
      st.voxels.splice(i, 1);
    }
  }
}

function updateCamera(st, dt = 0.016) {
  if (!st.cam) return;
  if (st.camShake > 0) st.camShake = Math.max(0, st.camShake - dt * 1.4);
  if (st.camLandDip > 0) st.camLandDip = damp(st.camLandDip, 0, 10, dt);

  if (st.spec) {
    st.cam.up.set(0, 1, 0);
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
    return;
  }

  const me = st.warriors[st.meSeat];
  if (!me) return;

  // Dynamic speed FOV boost during Super Sprint / Vehicles / Super Smoke
  const spd = Math.hypot(me.vx, me.vz);
  const fastMode = me.vehicleT > 0 || ((me.charId === 3 || me.charId === 4) && me.abilityT > 0);
  const targetFov = (fastMode ? 69 : 62) + clamp(spd * 0.22, 0, 3.2);
  if (Math.abs(st.cam.fov - targetFov) > 0.08) {
    st.cam.fov = damp(st.cam.fov, targetFov, 8, dt);
    st.cam.updateProjectionMatrix();
  }

  st.shoulderSmooth = damp(st.shoulderSmooth ?? st.shoulder, st.shoulder, 12, dt);
  const pivot = { x: me.x, y: me.y + 1.48 - (st.camLandDip || 0), z: me.z };
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  const rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  const dist = fastMode ? 5.15 : 4.55;
  const side = 0.68 * st.shoulderSmooth;
  const desired = {
    x: pivot.x - fx * dist * Math.cos(me.pitch * 0.6) + rx * side,
    y: pivot.y - Math.sin(me.pitch) * dist * 0.6 + 0.58,
    z: pivot.z - fz * dist * Math.cos(me.pitch * 0.6) + rz * side,
  };
  const safe = clampCamRay(st, pivot, desired);
  if (!st.camPos) {
    st.camPos = { x: safe.x, y: safe.y, z: safe.z };
  } else {
    st.camPos.x = damp(st.camPos.x, safe.x, 22, dt);
    st.camPos.y = damp(st.camPos.y, safe.y, 18, dt);
    st.camPos.z = damp(st.camPos.z, safe.z, 22, dt);
  }
  const shakeX = st.camShake > 0 ? (Math.random() - 0.5) * st.camShake : 0;
  const shakeY = st.camShake > 0 ? (Math.random() - 0.5) * st.camShake : 0;

  // Subtle turn-banking horizon roll during high-speed hoverboard / sprint turns
  const targetRoll = clamp((me.turnRate || 0) * (fastMode ? 0.014 : 0.006), -0.065, 0.065);
  st.camRoll = damp(st.camRoll || 0, targetRoll, 10, dt);
  st.cam.up.set(rx * Math.sin(st.camRoll), Math.cos(st.camRoll), rz * Math.sin(st.camRoll));

  st.cam.position.set(st.camPos.x + shakeX, st.camPos.y + shakeY, st.camPos.z);
  st.cam.lookAt(pivot.x + fx * 12, pivot.y + Math.sin(me.pitch) * 12, pivot.z + fz * 12);
}

// ------------------------------------------------------------------ HUD, Radar & 2D Fallback
function updateHud(st) {
  const focusW = st.spec
    ? (st.warriors[Math.max(0, st.specFollow)] || st.warriors[0])
    : st.warriors[st.meSeat];
  if (focusW) {
    const cd = LY_CHARS[focusW.charId] || LY_CHARS[0];
    st.dom.wName.textContent = st.spec ? `${focusW.name} (${cd.name})` : cd.name;
    if (st.dom.wWeapon) st.dom.wWeapon.textContent = cd.weapon;
    st.dom.lpBar.style.width = `${clamp(focusW.hp, 0, 100)}%`;
    st.dom.lpVal.textContent = Math.round(focusW.hp);
    st.dom.lpWrap.classList.toggle("low", focusW.hp <= 25);
    const vehLabel = LY_PICKUPS[focusW.vehicleKind || 0] || "OVERBOARD";
    st.dom.veh.textContent = focusW.vehicleT > 0 ? `${vehLabel.toUpperCase()} ACTIVE` : (focusW.alive ? "VIRTUALIZED" : "DEVIRTUALIZED");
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
    st.dom.topPill.innerHTML = `<span class="t-red">WAVE ${st.wave}/5</span> · ${aliveM} X.A.N.A. · Tower ${Math.round(st.towerPct)}%`;
    st.dom.twrFill.style.width = `${clamp(st.towerPct, 0, 100)}%`;
    const canDeact = (st.wave >= 5 && aliveM === 0) || (st.wave >= 4 && aliveM <= 1);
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

  // Supercomputer radar grid & sweep line
  c.strokeStyle = "rgba(0,229,255,0.22)";
  c.lineWidth = 1;
  c.beginPath(); c.arc(cx, cy, r * 0.5, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.moveTo(cx - r, cy); c.lineTo(cx + r, cy); c.stroke();
  c.beginPath(); c.moveTo(cx, cy - r); c.lineTo(cx, cy + r); c.stroke();

  const sweepA = (st.elapsed * 1.8) % (Math.PI * 2);
  c.save();
  c.translate(cx, cy);
  c.rotate(sweepA);
  const sGrd = c.createLinearGradient(0, 0, r, 0);
  sGrd.addColorStop(0, "rgba(0,229,255,0.35)");
  sGrd.addColorStop(1, "rgba(0,229,255,0.0)");
  c.strokeStyle = sGrd;
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(r, 0); c.stroke();
  c.restore();

  // Way Tower dot
  c.fillStyle = st.deactivated ? "#ffffff" : (st.mode === 1 ? "#ff2a4b" : "#00e5ff");
  c.beginPath(); c.arc(cx, cy, 4.2, 0, Math.PI * 2); c.fill();

  const scale = r / 38;
  for (const m of st.monsters) {
    if (!m.alive) continue;
    c.fillStyle = "#ff4769";
    c.fillRect(cx + m.x * scale - 2.2, cy + m.z * scale - 2.2, 4.4, 4.4);
  }
  for (const wr of st.warriors) {
    if (!wr.alive) continue;
    const wx = cx + wr.x * scale, wz = cy + wr.z * scale;
    c.fillStyle = LY_CHARS[wr.charId]?.hex || "#fff";
    c.beginPath();
    c.arc(wx, wz, wr.seat === st.meSeat ? 4.2 : 3.2, 0, Math.PI * 2);
    c.fill();
    if (wr.seat === st.meSeat) {
      c.strokeStyle = "#ffffff";
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(wx, wz);
      c.lineTo(wx - Math.sin(wr.yaw) * 8, wz - Math.cos(wr.yaw) * 8);
      c.stroke();
    }
  }
}

function draw2DFallback(st) {
  const c = st.cv.getContext("2d");
  if (!c) return;
  const w = st.cv.width, h = st.cv.height, cx = w / 2, cy = h / 2, sc = Math.min(w, h) / 76;
  c.fillStyle = "#040a18";
  c.fillRect(0, 0, w, h);
  c.strokeStyle = "#00e5ff";
  c.beginPath(); c.arc(cx, cy, 13 * sc, 0, Math.PI * 2); c.stroke();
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
      w.remoteAge = 0;
      w.netPos = { x: data.state.x, y: data.state.y, z: data.state.z };
      w.charId = data.state.char_id ?? w.charId;
    }
    for (const e of (data.ev || [])) {
      if (e.k === "fire" && w && (st.spec || w.seat !== st.meSeat)) {
        const yaw = e.a, pitch = e.b, ch = e.v1;
        const dx = -Math.sin(yaw) * Math.cos(pitch);
        const dy = Math.sin(pitch);
        const dz = -Math.cos(yaw) * Math.cos(pitch);
        w.attackT = 0.28;
        w.attackSeq = (w.attackSeq || 0) + 1;
        lyPlaySfx("fire", ch);
        spawnMuzzleFlash(st, w.x + dx * 0.72, w.y + 1.24 + dy * 0.4, w.z + dz * 0.72, LY_CHARS[ch]?.color || 0x00e5ff);
        if (ch === 2) {
          for (const off of [-0.07, 0.07]) {
            const a = yaw + off;
            const sx = -Math.sin(a) * Math.cos(pitch), sz = -Math.cos(a) * Math.cos(pitch);
            spawnProjectile(st, w.seat, ch, w.x + sx * 0.7, w.y + 1.25, w.z + sz * 0.7, sx * 26, dy * 26, sz * 26, LY_CHARS[ch]?.dmg || 20, 1.35, 0.52);
          }
        } else {
          const spd = ch === 0 ? 38 : (ch === 3 ? 30 : 26);
          spawnProjectile(st, w.seat, ch, w.x + dx * 0.7, w.y + 1.25, w.z + dz * 0.7, dx * spd, dy * spd, dz * spd, LY_CHARS[ch]?.dmg || 16, ch === 3 ? 0.45 : 1.4, ch === 3 ? 0.95 : 0.5);
        }
      } else if (e.k === "ability" && w && (st.spec || w.seat !== st.meSeat)) {
        lyPlaySfx("ability", e.v1);
        spawnShockwaveRing(st, e.a, e.b + 0.5, e.c, LY_CHARS[e.v1]?.color || 0x00e5ff, e.v1 === 2 ? 9.0 : 3.0, 0.45);
      } else if (e.k === "pickup" && w && (st.spec || w.seat !== st.meSeat)) {
        if (e.v2 < 3) w.vehicleKind = e.v2;
      } else if (e.k === "hit") {
        const vic = st.warriors[e.tgt];
        if (vic && vic.seat !== st.meSeat) {
          vic.hitFlashT = 0.18;
          spawnHitSparks(st, e.a, e.b + 0.9, e.c, 0xff4769, 7);
        }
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
    lyPlaySfx("wave");
    spawnMonstersForWave(st, st.wave);
  }
  if (ms.tower_pct !== undefined) st.towerPct = ms.tower_pct;
  if (ms.team_score !== undefined) st.teamScore = ms.team_score;
  if ((ms.flags & 1) && !st.deactivated) triggerCodeLyoko(st, 0);
  const byId = new Map((ms.mons || []).map((m) => [m.id, m]));
  for (const m of st.monsters) {
    const src = byId.get(m.id & 255);
    if (!src) continue;
    m.netX = src.x;
    m.netY = src.y;
    m.netZ = src.z;
    if (Math.hypot(src.x - m.x, src.z - m.z) > 10.0) {
      m.x = src.x; m.y = src.y; m.z = src.z;
    }
    m.hp = src.hp;
    if (m.hp <= 0 && m.alive) {
      m.alive = false;
      spawnVoxelBurst(st, m.x, m.y, m.z, 0xff1e42, 16, true);
      if (m.model?.skelHelper && st.scene) st.scene.remove(m.model.skelHelper);
      if (m.mesh && st.scene) st.scene.remove(m.mesh);
      if (m.hpBar && st.scene) st.scene.remove(m.hpBar.grp);
    }
  }
};

if (typeof GC !== "undefined") {
  GC.mods.lyoko = LYOKO;
  if (GC.open && GC.snap) GC.render();
}
