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
  { id: 0, name: "Forest Sector", sky: 0x092421, fog: 0x0a2e28, plat: 0x2f6b47, edge: 0x34d399, accent: 0x6ee7b7, friction: 0.86 },
  { id: 1, name: "Desert Sector", sky: 0x2a1409, fog: 0x38190b, plat: 0xc27838, edge: 0xfbbf24, accent: 0xfde68a, friction: 0.86 },
  { id: 2, name: "Ice Sector", sky: 0x071b30, fog: 0x0b2540, plat: 0x7dd3fc, edge: 0xe0f2fe, accent: 0xbae6fd, friction: 0.965 },
  { id: 3, name: "Mountain Sector", sky: 0x1e132c, fog: 0x28193b, plat: 0x6b5b7b, edge: 0xc084fc, accent: 0xf0abfc, friction: 0.86 },
  { id: 4, name: "Sector 5 (Carthage)", sky: 0x030c1f, fog: 0x061533, plat: 0x1d4ed8, edge: 0x00e5ff, accent: 0x67e8f9, friction: 0.88 },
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

// ------------------------------------------------------------------ Three.js Cel Materials & Models
function makeToonGradient() {
  const T = window.THREE;
  const data = new Uint8Array([
    88, 88, 88, 255,
    176, 176, 176, 255,
    255, 255, 255, 255,
  ]);
  const tex = new T.DataTexture(data, 3, 1, T.RGBAFormat);
  tex.minFilter = T.NearestFilter;
  tex.magFilter = T.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeBinaryTexture() {
  const T = window.THREE;
  const cv = document.createElement("canvas");
  cv.width = 128; cv.height = 512;
  const c = cv.getContext("2d");
  c.fillStyle = "#041628";
  c.fillRect(0, 0, 128, 512);
  c.font = "700 22px monospace";
  c.textAlign = "center";
  for (let y = 20; y < 512; y += 26) {
    for (let x = 18; x < 128; x += 28) {
      const bit = ((x * 7 + y * 13) % 3 === 0) ? "1" : "0";
      c.fillStyle = bit === "1" ? "#7ef9ff" : "#18a8d8";
      c.fillText(bit, x, y);
    }
  }
  const tex = new T.CanvasTexture(cv);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(3, 4);
  return tex;
}

function makeSeaTexture() {
  const T = window.THREE;
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 256;
  const c = cv.getContext("2d");
  c.fillStyle = "#031a30";
  c.fillRect(0, 0, 256, 256);
  c.strokeStyle = "#00e5ff";
  c.lineWidth = 2;
  for (let i = 0; i < 256; i += 32) {
    c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.stroke();
    c.beginPath(); c.moveTo(0, i); c.lineTo(256, i); c.stroke();
  }
  const tex = new T.CanvasTexture(cv);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(22, 22);
  return tex;
}

function normalizeLoadedModel(obj, targetH) {
  const T = window.THREE;
  const wrap = new T.Group();
  wrap.add(obj);
  obj.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(obj);
  const size = new T.Vector3();
  const center = new T.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const h = Math.max(0.05, size.y || size.x || size.z || 1.0);
  const sc = targetH / h;
  obj.scale.multiplyScalar(sc);
  obj.updateMatrixWorld(true);
  const b2 = new T.Box3().setFromObject(obj);
  b2.getCenter(center);
  obj.position.set(-center.x, -b2.min.y, -center.z);
  obj.traverse((n) => {
    if (n.isMesh) {
      n.castShadow = false;
      n.receiveShadow = false;
    }
  });
  return wrap;
}

LYOKO.clearModelCache = function () {
  LYOKO._absCache.clear();
  LYOKO._glbBufCache.clear();
};

function findAnimAction(clips, names) {
  if (!clips || !clips.length) return null;
  for (const pat of names) {
    const c = clips.find((cl) => (cl.name || "").toLowerCase().includes(pat));
    if (c) return c;
  }
  return null;
}

LYOKO.loadModel = async function (name, opts = {}) {
  const clean = String(name || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const isMon = LY_MON_DEFS.find((m) => m.slug === clean);
  const charDef = LY_CHARS.find((c) => c.slug === clean) || LY_CHARS[0];
  const targetH = opts.targetHeight || (isMon ? isMon.h : 1.75);
  const url = `/static/models/lyoko/${clean}.glb`;
  const forceProbe = !!opts.forceProbe;

  if (typeof window.THREE !== "undefined" && typeof THREE.GLTFLoader === "function"
      && (!LYOKO._absCache.has(clean) || forceProbe)) {
    try {
      let buf = forceProbe ? null : LYOKO._glbBufCache.get(clean);
      if (!buf) {
        const head = await fetch(url, { method: "HEAD", cache: "no-store" });
        if (head.status === 200 && head.headers.get("X-Lyoko-Model") !== "absent") {
          const get = await fetch(url, { cache: "no-store" });
          if (get.ok) {
            buf = await get.arrayBuffer();
            LYOKO._glbBufCache.set(clean, buf);
            LYOKO._absCache.delete(clean);
          } else {
            LYOKO._absCache.set(clean, true);
          }
        } else {
          LYOKO._absCache.set(clean, true);
        }
      }
      if (buf) {
        const loader = new THREE.GLTFLoader();
        const gltf = await new Promise((resolve, reject) => loader.parse(buf.slice(0), "", resolve, reject));
        const root = normalizeLoadedModel(gltf.scene, targetH);
        const mixer = gltf.animations && gltf.animations.length ? new THREE.AnimationMixer(gltf.scene) : null;
        const actions = mixer ? {
          idle: findAnimAction(gltf.animations, ["idle"]),
          run: findAnimAction(gltf.animations, ["run", "walk", "move"]),
          jump: findAnimAction(gltf.animations, ["jump"]),
          attack: findAnimAction(gltf.animations, ["attack", "fire", "slash"]),
        } : {};
        return { root, source: "glb", name: clean, mixer, actions, rig: null };
      }
    } catch (e) {
      LYOKO._absCache.set(clean, true);
    }
  }

  // Fallback to procedural cel-shaded rig
  if (typeof window.THREE === "undefined") {
    return { root: null, source: "2d", name: clean, mixer: null, actions: {}, rig: null };
  }
  const grad = LYOKO.state?.grad || makeToonGradient();
  const rig = isMon
    ? buildProceduralMonster(isMon.type, grad)
    : buildProceduralWarrior(charDef.id, grad);
  return { root: rig.root, source: "procedural", name: clean, mixer: null, actions: {}, rig };
};

function toon(hex, grad, em, emInt) {
  const T = window.THREE;
  return new T.MeshToonMaterial({
    color: hex,
    gradientMap: grad,
    emissive: em || 0x000000,
    emissiveIntensity: emInt || 0,
  });
}

function addContactShadow(parent, radius, grad) {
  const T = window.THREE;
  const m = new T.Mesh(
    new T.CircleGeometry(radius, 18),
    new T.MeshBasicMaterial({ color: 0x02060e, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  parent.add(m);
  return m;
}

function buildProceduralWarrior(charId, grad) {
  const T = window.THREE;
  const cd = LY_CHARS[charId] || LY_CHARS[0];
  const root = new T.Group();
  addContactShadow(root, 0.55, grad);

  const body = new T.Group();
  root.add(body);

  const suitMat = toon(cd.color, grad, cd.color, 0.14);
  const trimMat = toon(cd.accent, grad, cd.accent, 0.2);
  const skinMat = toon(0xfcd5b5, grad);
  const darkMat = toon(0x161b26, grad);
  const glowMat = toon(0x00e5ff, grad, 0x00e5ff, 0.75);

  // Legs
  const legGeo = new T.CapsuleGeometry(0.11, 0.46, 4, 8);
  const legL = new T.Mesh(legGeo, darkMat); legL.position.set(-0.15, 0.36, 0);
  const legR = new T.Mesh(legGeo, darkMat); legR.position.set(0.15, 0.36, 0);
  body.add(legL, legR);

  // Torso
  const torso = new T.Mesh(new T.BoxGeometry(0.48, 0.62, 0.28), suitMat);
  torso.position.y = 1.02;
  const chestStripe = new T.Mesh(new T.BoxGeometry(0.32, 0.32, 0.31), trimMat);
  torso.add(chestStripe);
  body.add(torso);

  // Head + characteristic hair/ears silhouette
  const head = new T.Mesh(new T.SphereGeometry(0.22, 12, 10), skinMat);
  head.position.y = 1.54;
  body.add(head);

  if (charId === 0) { // Odd: spiky blonde hair + purple cat ears
    const hair = new T.Mesh(new T.ConeGeometry(0.19, 0.32, 7), toon(0xfacc15, grad));
    hair.position.set(0, 0.24, 0.02); hair.rotation.x = 0.2;
    head.add(hair);
  } else if (charId === 1) { // Aelita: pink bob + angel wings mount
    const hair = new T.Mesh(new T.SphereGeometry(0.24, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.68), suitMat);
    hair.position.y = 0.03;
    head.add(hair);
  } else if (charId === 2) { // Yumi: dark hair + red kimono obi
    const hair = new T.Mesh(new T.SphereGeometry(0.24, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.7), darkMat);
    hair.position.y = 0.04;
    head.add(hair);
  } else if (charId === 3) { // Ulrich: brown hair + glowing katana scabbard
    const hair = new T.Mesh(new T.BoxGeometry(0.38, 0.18, 0.38), toon(0x5c3a21, grad));
    hair.position.set(0, 0.17, 0);
    head.add(hair);
  } else { // William: spiked black hair + eye-mask visor
    const hair = new T.Mesh(new T.ConeGeometry(0.23, 0.34, 6), darkMat);
    hair.position.y = 0.2;
    head.add(hair);
  }

  // Arms + Weapon
  const armGeo = new T.CapsuleGeometry(0.08, 0.42, 4, 8);
  const armL = new T.Group(); armL.position.set(-0.34, 1.24, 0);
  const armLMesh = new T.Mesh(armGeo, suitMat); armLMesh.position.y = -0.22; armL.add(armLMesh);

  const armR = new T.Group(); armR.position.set(0.34, 1.24, 0);
  const armRMesh = new T.Mesh(armGeo, suitMat); armRMesh.position.y = -0.22; armR.add(armRMesh);

  if (charId === 0) {
    const gauntlet = new T.Mesh(new T.BoxGeometry(0.16, 0.16, 0.28), glowMat);
    gauntlet.position.set(0, -0.44, 0.12);
    armR.add(gauntlet);
  } else if (charId === 1) {
    const orb = new T.Mesh(new T.SphereGeometry(0.13, 10, 8), toon(0xff7eb9, grad, 0xff5fa2, 0.85));
    orb.position.set(0, -0.46, 0.16);
    armR.add(orb);
  } else if (charId === 2) {
    for (const side of [armL, armR]) {
      const fan = new T.Mesh(new T.CylinderGeometry(0.24, 0.04, 0.03, 6, 1, false, 0, Math.PI), toon(0xf43f5e, grad, 0xf43f5e, 0.3));
      fan.position.set(0, -0.46, 0.18); fan.rotation.x = Math.PI / 2;
      side.add(fan);
    }
  } else if (charId === 3) {
    const blade = new T.Mesh(new T.BoxGeometry(0.05, 0.08, 1.15), glowMat);
    blade.position.set(0, -0.45, 0.62);
    armR.add(blade);
  } else {
    const blade = new T.Mesh(new T.BoxGeometry(0.14, 0.08, 1.48), toon(0x38bdf8, grad, 0x0ea5e9, 0.45));
    blade.position.set(0, -0.44, 0.72);
    armR.add(blade);
  }
  body.add(armL, armR);

  // Special overlays: Shield (Odd), Angel Wings (Aelita), Hover Vehicle mesh
  const shield = new T.Mesh(
    new T.CylinderGeometry(0.85, 0.85, 0.06, 6),
    new T.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.42, side: T.DoubleSide }),
  );
  shield.rotation.x = Math.PI / 2;
  shield.position.set(0, 1.05, 0.78);
  shield.visible = false;
  root.add(shield);

  const wings = new T.Group();
  wings.position.set(0, 1.25, -0.2);
  const wMat = new T.MeshBasicMaterial({ color: 0x9ef8ff, transparent: true, opacity: 0.55, side: T.DoubleSide });
  const wL = new T.Mesh(new T.BoxGeometry(0.95, 0.42, 0.04), wMat);
  wL.position.set(-0.56, 0.12, -0.1); wL.rotation.z = 0.28; wL.rotation.y = -0.3;
  const wR = new T.Mesh(new T.BoxGeometry(0.95, 0.42, 0.04), wMat);
  wR.position.set(0.56, 0.12, -0.1); wR.rotation.z = -0.28; wR.rotation.y = 0.3;
  wings.add(wL, wR);
  wings.visible = false;
  body.add(wings);

  const hover = new T.Group();
  const hDeck = new T.Mesh(new T.BoxGeometry(0.65, 0.12, 1.85), glowMat);
  hDeck.position.y = 0.16;
  hover.add(hDeck);
  hover.visible = false;
  root.add(hover);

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
  grp.add(ring, pupil);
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
  const metal = toon(0x1f2937, grad);
  let eyeMesh = null;

  if (mtype === 0) { // Kankrelat
    addContactShadow(root, 0.6, grad);
    const shell = new T.Mesh(new T.BoxGeometry(0.82, 0.42, 1.05), crimson);
    shell.position.y = 0.48;
    body.add(shell);
    for (const sx of [-0.46, 0.46]) {
      for (const sz of [-0.32, 0.32]) {
        const leg = new T.Mesh(new T.BoxGeometry(0.12, 0.46, 0.12), armor);
        leg.position.set(sx, 0.24, sz);
        body.add(leg);
      }
    }
    eyeMesh = addXanaEye(body, new T.Vector3(0, 0.68, 0.18), 1.0, grad);
  } else if (mtype === 1) { // Blok
    addContactShadow(root, 0.85, grad);
    const cube = new T.Mesh(new T.BoxGeometry(1.18, 1.18, 1.18), armor);
    cube.position.y = 0.0;
    const band = new T.Mesh(new T.BoxGeometry(1.22, 0.28, 1.22), crimson);
    cube.add(band);
    body.add(cube);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const e = addXanaEye(cube, new T.Vector3(Math.sin(a) * 0.56, 0, Math.cos(a) * 0.56), 1.15, grad);
      e.rotation.y = a;
      if (i === 0) eyeMesh = e;
    }
  } else if (mtype === 2) { // Hornet
    addContactShadow(root, 0.65, grad);
    const fuse = new T.Mesh(new T.ConeGeometry(0.32, 1.35, 8), armor);
    fuse.rotation.x = Math.PI / 2;
    body.add(fuse);
    const wMat = new T.MeshBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0.55, side: T.DoubleSide });
    const wingL = new T.Mesh(new T.BoxGeometry(1.3, 0.03, 0.35), wMat); wingL.position.set(-0.7, 0.14, 0);
    const wingR = new T.Mesh(new T.BoxGeometry(1.3, 0.03, 0.35), wMat); wingR.position.set(0.7, 0.14, 0);
    body.add(wingL, wingR);
    eyeMesh = addXanaEye(body, new T.Vector3(0, 0.16, 0.52), 1.1, grad);
  } else { // Megatank
    addContactShadow(root, 1.25, grad);
    const sphere = new T.Mesh(new T.SphereGeometry(1.12, 16, 12), armor);
    const eq = new T.Mesh(new T.TorusGeometry(1.08, 0.12, 8, 24), new T.MeshBasicMaterial({ color: 0xff1e42 }));
    eq.rotation.x = Math.PI / 2;
    sphere.add(eq);
    body.add(sphere);
    eyeMesh = addXanaEye(body, new T.Vector3(0, 0.1, 1.02), 1.65, grad);
  }
  return { root, body, eyeMesh, mtype };
}

// ------------------------------------------------------------------ Deterministic Sector Geometry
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

  const platMat = toon(sec.plat, st.grad);
  const edgeMat = toon(sec.edge, st.grad, sec.edge, 0.25);
  const darkBaseMat = toon(0x0b1628, st.grad);

  function addPlatform(x, y, z, w, h, d, isTrim = true) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), platMat);
    mesh.position.set(x, y - h / 2, z);
    world.add(mesh);
    if (isTrim) {
      const trim = new T.Mesh(new T.BoxGeometry(w + 0.22, 0.22, d + 0.22), edgeMat);
      trim.position.set(x, y - 0.11, z);
      world.add(trim);
    }
    st.colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minY: y - h, maxY: y,
      minZ: z - d / 2, maxZ: z + d / 2,
      kind: "plat",
    });
  }

  function addCover(x, y, z, w, h, d, colHex) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), toon(colHex || sec.edge, st.grad));
    m.position.set(x, y + h / 2, z);
    world.add(m);
    st.covers.push(m);
    st.colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minY: y, maxY: y + h,
      minZ: z - d / 2, maxZ: z + d / 2,
      kind: "cover",
    });
  }

  // Central arena plateau around Way Tower
  addPlatform(0, 0, 0, 26, 3.2, 26);

  // Way Tower at (0, 0, 0)
  st.binTex = makeBinaryTexture();
  const towerGrp = new T.Group();
  const towerCol = new T.Mesh(
    new T.CylinderGeometry(2.15, 2.35, 18, 12, 1, true),
    new T.MeshBasicMaterial({ map: st.binTex, side: T.DoubleSide }),
  );
  towerCol.position.y = 9.0;
  const towerCap = new T.Mesh(new T.CylinderGeometry(2.5, 2.5, 0.5, 12), edgeMat);
  towerCap.position.y = 18.0;
  const baseRingMat = new T.MeshBasicMaterial({ color: st.mode === 1 ? 0xff2a4b : 0x38bdf8, transparent: true, opacity: 0.72, side: T.DoubleSide });
  const towerRing = new T.Mesh(new T.RingGeometry(4.2, 4.9, 32), baseRingMat);
  towerRing.rotation.x = -Math.PI / 2;
  towerRing.position.y = 0.06;
  const haloMat = new T.MeshBasicMaterial({ color: st.mode === 1 ? 0xff2a4b : 0x38bdf8 });
  const towerHalo = new T.Mesh(new T.TorusGeometry(3.2, 0.18, 8, 32), haloMat);
  towerHalo.rotation.x = Math.PI / 2;
  towerHalo.position.y = 6.2;
  towerGrp.add(towerCol, towerCap, towerRing, towerHalo);
  world.add(towerGrp);
  st.towerMesh = { grp: towerGrp, ringMat: baseRingMat, haloMat, ring: towerRing, halo: towerHalo };
  // Core pillar collider (passable doorway threshold at r < 2.2 triggers Code Lyoko; thin inner core collider 1.1m keeps players around doorway clean)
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

    // Bridge or stepping pad inward toward central plateau
    const bx = Math.cos(ang) * 16.5;
    const bz = Math.sin(ang) * 16.5;
    const by = py * 0.5;
    addPlatform(bx, by, bz, i % 2 === 0 ? 5.2 : 4.2, 1.4, i % 2 === 0 ? 5.2 : 4.2, true);

    if (i % 2 === 0) {
      st.spawnPads.push({ x: px, y: py + 0.1, z: pz, yaw: Math.atan2(-px, -pz) });
    } else {
      // Pickup pad (vehicles & Life Recharge)
      const pkind = (i - 1) >> 1; // 0..3
      const pmesh = buildPickupMesh(pkind, st.grad);
      pmesh.position.set(px, py + 1.0, pz);
      world.add(pmesh);
      st.pickups.push({ id: pkind, x: px, y: py, z: pz, kind: pkind, cd: 0, mesh: pmesh });
    }

    // Sector-themed cover & props
    if (sec.id === 0) { // Forest cyber-tree
      addCover(px + 2.6, py, pz + 2.6, 1.1, 3.4, 1.1, 0x7c4a2d);
      const crown = new T.Mesh(new T.ConeGeometry(2.3, 3.2, 7), toon(0x10b981, st.grad, 0x34d399, 0.25));
      crown.position.set(px + 2.6, py + 4.8, pz + 2.6);
      world.add(crown);
    } else if (sec.id === 1) { // Desert sandstone monolith
      addCover(px - 2.4, py, pz + 1.8, 1.6, 2.8, 1.6, 0xd97706);
    } else if (sec.id === 2) { // Ice spire crystal
      addCover(px + 2.2, py, pz - 2.2, 1.4, 2.6, 1.4, 0x38bdf8);
    } else if (sec.id === 3) { // Mountain jump pad + spire
      addCover(px - 2.2, py, pz - 2.2, 1.6, 2.2, 1.6, 0x9333ea);
      const padMesh = new T.Mesh(new T.CylinderGeometry(1.1, 1.2, 0.25, 16), new T.MeshBasicMaterial({ color: 0x00e5ff }));
      padMesh.position.set(bx, by + 0.15, bz);
      world.add(padMesh);
      st.jumpPads.push({ x: bx, y: by, z: bz, r: 1.5, mesh: padMesh });
    } else { // Sector 5 tech node cover
      addCover(px + 2.2, py, pz + 2.2, 1.5, 2.2, 1.5, 0x2563eb);
    }
  }

  // Cover pillars inside central plateau so PvP & Co-op have tactical cover
  for (let c = 0; c < 4; c++) {
    const ca = (c * Math.PI) / 2 + Math.PI / 4;
    addCover(Math.cos(ca) * 8.2, 0, Math.sin(ca) * 8.2, 1.6, 2.2, 1.6, sec.plat);
  }

  // Carthage Sector 5 dome shell framing sky
  if (sec.id === 4) {
    const dome = new T.Mesh(
      new T.SphereGeometry(58, 18, 12),
      new T.MeshBasicMaterial({ color: 0x0ea5e9, wireframe: true, transparent: true, opacity: 0.14 }),
    );
    world.add(dome);
  }

  // Digital Sea plane
  st.seaTex = makeSeaTexture();
  const sea = new T.Mesh(
    new T.PlaneGeometry(180, 180, 1, 1),
    new T.MeshBasicMaterial({ map: st.seaTex, color: 0x00b4d8, transparent: true, opacity: 0.78 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -8.5;
  world.add(sea);
  st.seaMesh = sea;
}

function buildPickupMesh(kind, grad) {
  const T = window.THREE;
  const g = new T.Group();
  const cols = [0xa855f7, 0xf97316, 0x38bdf8, 0x22c55e];
  const mat = toon(cols[kind] || 0x00e5ff, grad, cols[kind] || 0x00e5ff, 0.5);
  if (kind === 3) {
    const box = new T.Mesh(new T.BoxGeometry(0.75, 0.75, 0.75), mat);
    g.add(box);
  } else {
    const board = new T.Mesh(new T.BoxGeometry(0.7, 0.18, 1.35), mat);
    g.add(board);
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

  // Initialize WebGL renderer gracefully with 2D fallback
  if (typeof window.THREE !== "undefined") {
    try {
      const T = window.THREE;
      const renderer = new T.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: "high-performance" });
      renderer.setPixelRatio(st.dpr);
      renderer.setSize(cv.clientWidth || 640, cv.clientHeight || 400, false);
      const sec = LY_SECTORS[sector] || LY_SECTORS[0];
      const scene = new T.Scene();
      scene.background = new T.Color(sec.sky);
      scene.fog = new T.FogExp2(sec.fog, 0.011);

      const cam = new T.PerspectiveCamera(62, (cv.clientWidth || 640) / Math.max(1, cv.clientHeight || 400), 0.2, 220);
      scene.add(new T.HemisphereLight(0xdbf4ff, 0x0b1628, 1.15));
      const sun = new T.DirectionalLight(0xffffff, 1.35);
      sun.position.set(18, 34, 22);
      scene.add(sun);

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
        }
      });
      spawnMonstersForWave(st, st.wave);

      // Load Warriors asynchronously via hybrid .glb -> procedural fallback loader
      st.warriors.forEach((w) => {
        const slug = LY_CHARS[w.charId]?.slug || "odd";
        LYOKO.loadModel(slug, { targetHeight: 1.75 }).then((res) => {
          if (LYOKO.state !== st || !st.scene || !res.root) return;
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
  if (document.pointerLockElement === st.cv && document.exitPointerLock) {
    try { document.exitPointerLock(); } catch (e) { /* ignore */ }
  }
  if (st.renderer) {
    try {
      st.scene?.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m.map) m.map.dispose();
            m.dispose();
          }
        }
      });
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
      kind === 1 ? new T.SphereGeometry(0.28, 8, 6) : new T.BoxGeometry(0.16, 0.16, 0.65),
      new T.MeshBasicMaterial({ color: col }),
    );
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
function spawnMonstersForWave(st, wave) {
  for (const m of st.monsters) {
    if (m.mesh && st.scene) st.scene.remove(m.mesh);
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
    const mon = {
      id: wave * 16 + idx,
      type: mtype,
      x: mx,
      y: def.yOff + 0.1,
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
        if (LYOKO.state !== st || !st.scene || !res.root || !mon.alive) return;
        mon.model = res;
        mon.mesh = res.root;
        res.root.position.set(mon.x, mon.y, mon.z);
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
    if (m.mesh && st.scene) st.scene.remove(m.mesh);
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
  if (st.binTex) st.binTex.offset.y -= dt * 0.65;
  if (st.seaTex) { st.seaTex.offset.x += dt * 0.08; st.seaTex.offset.y += dt * 0.11; }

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
    if (m.type === 2) {
      m.y = def.yOff + Math.sin(st.elapsed * 3.0 + m.id) * 0.45;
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
        const vx = targetW.x - m.x, vy = (targetW.y + 0.9) - m.y, vz = targetW.z - m.z;
        const n = Math.max(0.1, Math.hypot(vx, vy, vz));
        spawnProjectile(st, 254, 4, m.x, m.y + 0.4, m.z, (vx / n) * 18, (vy / n) * 18, (vz / n) * 18, def.dmg, 1.5, 0.55, true);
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

  // Way Tower state color
  if (st.towerMesh) {
    let col = 0x38bdf8;
    if (st.deactivated) col = 0xffffff;
    else if (st.mode === 1) col = 0xff2a4b;
    else if (st.towerOwner < st.warriors.length) col = LY_CHARS[st.warriors[st.towerOwner]?.charId || 0]?.color || 0x00e5ff;
    st.towerMesh.haloMat.color.setHex(col);
    st.towerMesh.ringMat.color.setHex(col);
    st.towerMesh.halo.rotation.z += dt * 1.4;
  }

  // Warriors
  for (const w of st.warriors) {
    const mod = w.model;
    if (!mod || !mod.root) continue;
    mod.root.visible = w.alive;
    if (!w.alive) continue;
    mod.root.position.set(w.x, w.y, w.z);
    mod.root.rotation.y = w.yaw + Math.PI;
    const spd = Math.hypot(w.vx, w.vz);
    if (mod.mixer && mod.actions) {
      mod.mixer.update(dt);
    } else if (mod.rig) {
      const r = mod.rig;
      const swing = spd > 0.6 && w.grounded ? Math.sin(st.elapsed * 12) * 0.55 : 0;
      r.legL.rotation.x = swing;
      r.legR.rotation.x = -swing;
      r.armL.rotation.x = -swing * 0.7;
      r.armR.rotation.x = w.attackT > 0 ? -1.4 : swing * 0.7;
      r.shield.visible = w.shieldT > 0;
      r.wings.visible = w.charId === 1 && w.abilityT > 0;
      r.hover.visible = w.vehicleT > 0;
      if (r.wings.visible) r.wings.rotation.x = Math.sin(st.elapsed * 10) * 0.25;
      r.body.position.y = w.vehicleT > 0 ? 0.32 : 0;
    }
  }

  // Monsters
  for (const m of st.monsters) {
    if (!m.mesh) continue;
    m.mesh.visible = m.alive;
    if (!m.alive) continue;
    m.mesh.position.set(m.x, m.y, m.z);
    m.mesh.rotation.y = m.yaw;
    if (m.type === 1) m.mesh.children[0].rotation.y += dt * 0.6;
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
    st.dom.veh.textContent = focusW.vehicleT > 0 ? "OVERBOARD ACTIVE" : (focusW.alive ? "GROUNDED" : "DEVIRTUALIZED");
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
      if (m.mesh && st.scene) st.scene.remove(m.mesh);
    }
  }
};

if (typeof GC !== "undefined") {
  GC.mods.lyoko = LYOKO;
  if (GC.open && GC.snap) GC.render();
}
