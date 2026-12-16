"use strict";
/* Element Pals: a cute co-op puzzle platformer for 1 to 4 stations, with an original cast of four
   chibi elemental kids (Ripple / water, Pebble / earth, Ember / fire, Breeze / air).

   Netcode.  Every station runs its own hero's physics (and, solo, its buddy hero's) and posts the
   state 20 times a second to /api/gc/pals; the hub broadcasts it in the station's time slot.  The
   room host's page also runs the shared puzzle objects (crates, plates, gates, towers, element
   gates, lift, key, door) and posts them as the world sync.  Other pages show the world from the
   sync and stand on remote heroes' heads (heroes are solid from above).

   This file has two halves: the game core (levels, physics, the host's world rules; no DOM, so
   tests can run it in Node) and the page (drawing, HUD, controls, networking).  It registers in
   GC.mods.pals.  Uses app.js / games.js globals ($, api, esc, toast, GC) only in the page half. */

const PALS = { state: null, keys: new Set(), touch: {} };

// ============================================================================ constants
const PA_T = 32;                        // tile (world px)
const PA_HW = 11, PA_HH = 30;           // hero half-width, height
const PA_G = 1400;                      // gravity px/s^2
const PA_JUMP = Math.sqrt(2 * PA_G * 58);   // jump: 58 px high (1 tile yes, 2 tiles no)
const PA_GUST = Math.sqrt(2 * PA_G * 34);   // Breeze's mid-air gust jump
const PA_RUN = 150, PA_ACC = 1500, PA_AIR_ACC = 1000, PA_FRICTION = 1900, PA_MAXFALL = 640;
const PA_PUSH_V = 55;                   // crate speed while pushed hard enough
const PA_LIFT_UP = 52, PA_LIFT_DOWN = 75;
const PA_OOB = 96;                      // below the level by this much = fell
const PA_NOKEY = 255;
// gates bitmask: bits 0-7 gate open, 8-15 latched plates, 16-23 sunk towers
const PA_LATCH = 8, PA_SUNK = 16;

const PA_CHARS = [
  { name: "Ripple", elem: "water", color: "#3b9cff", dark: "#1f5fb5", light: "#cfe8ff", hair: "#28509c",
    power: "Ice Step", what: "makes a short ice ledge", gate: "flame wall" },
  { name: "Pebble", elem: "earth", color: "#4caf50", dark: "#2e7d32", light: "#d4f2cc", hair: "#9aa0a8",
    power: "Stone Pillar", what: "raises a stone pillar", gate: "boulder" },
  { name: "Ember", elem: "fire", color: "#ff5a3c", dark: "#c23a1f", light: "#ffd9c9", hair: "#e8461f",
    power: "Fire Puff", what: "puffs a little flame", gate: "vine wall" },
  { name: "Breeze", elem: "air", color: "#ffb423", dark: "#c98410", light: "#fff1c9", hair: "#fff7ea",
    power: "Gust Jump", what: "jumps again in mid-air", gate: "pinwheel door" },
];
const PA_POWER_CD = [3.0, 3.0, 1.0, 0.35];

const PA_THEMES = [
  { sky: ["#8fd3ff", "#e3f6ff"], hill: ["#9be08b", "#6cc46a"], dirt: "#b77b4b", dirt2: "#9c6338", grass: "#5cc95a", grass2: "#86e37d" },
  { sky: ["#7cc6ff", "#fff3d6"], hill: ["#b8e88f", "#8fce6b"], dirt: "#a8744c", dirt2: "#8d5d38", grass: "#6dcf4f", grass2: "#9ae86f" },
  { sky: ["#ffc98f", "#fff0d9"], hill: ["#f0b980", "#d99a62"], dirt: "#d08a52", dirt2: "#b26f3d", grass: "#e2b35a", grass2: "#f3cf78" },
  { sky: ["#a7e3ff", "#f4fff0"], hill: ["#a6e3b0", "#78c98a"], dirt: "#9b6f53", dirt2: "#7f573f", grass: "#4fc078", grass2: "#7fdc98" },
  { sky: ["#b9a7ff", "#ffe2f3"], hill: ["#c3a8f0", "#a185dc"], dirt: "#8a6b8f", dirt2: "#6f5274", grass: "#8bd4a8", grass2: "#b5ecc8" },
  { sky: ["#ff9f80", "#ffe3b8"], hill: ["#e99a7a", "#cf7a5e"], dirt: "#9c5d45", dirt2: "#7d4534", grass: "#77c46a", grass2: "#a3df8a" },
  { sky: ["#ffc7e6", "#d6efff"], hill: ["#ffffff", "#e8f2ff"], dirt: "#b58ab8", dirt2: "#946b98", grass: "#ffd0ec", grass2: "#fff0fa" },
  { sky: ["#1d2a5c", "#5a4a8f"], hill: ["#34407a", "#28325f"], dirt: "#5d4a7a", dirt2: "#463861", grass: "#53c6a0", grass2: "#86e4c2" },
];

// ============================================================================ levels
// A level is built for the team: N = bodies (solo: 2 heroes), M = players moving at once.  Sizes
// below are in tiles; 'row' is the tile row whose top is the floor the object stands on.
function paBuilder(W, H) {
  const tiles = new Uint8Array(W * H);          // 0 air, 1 ground, 2 wooden ledge (one-way), 3 spikes
  const L = { W, H, tiles, spawns: [], flags: [], crates: [], plates: [], gates: [], bridges: [], towers: [],
    egates: [], lifts: [], calm: [], signs: [], key0: null, door: null };
  const set = (x, y, v) => { if (x >= 0 && x < W && y >= 0 && y < H) tiles[y * W + x] = v; };
  L.fill = (x0, y0, x1, y1, v = 1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, v); };
  L.ground = (x0, x1, top) => L.fill(x0, top, x1, H - 1, 1);
  L.ledge = (x0, x1, y) => L.fill(x0, y, x1, y, 2);
  L.spikes = (x0, x1, y) => L.fill(x0, y, x1, y, 3);
  L.spawn = (tx, row) => { for (let i = 0; i < 8; i++) L.spawns.push({ x: (tx + i * 0.9) * PA_T + 16, y: row * PA_T }); };
  L.flag = (tx, row) => L.flags.push({ x: tx * PA_T + 16, y: row * PA_T });
  L.key = (tx, row) => { L.key0 = { x: tx * PA_T + 16, y: row * PA_T - 14 }; };
  L.door = (tx, row) => { L.door = { x: tx * PA_T - 4, y: row * PA_T - 56, w: 40, h: 56 }; };
  L.crate = (id, tx, row, size, need) => L.crates.push({ id, x: tx * PA_T, y: row * PA_T - size, w: size, h: size, need });
  L.plate = (id, tx, row, wt, need, o = {}) => L.plates.push({ id, x: tx * PA_T + 2, y: row * PA_T, w: wt * PA_T - 4,
    need, latch: !!o.latch, opens: o.opens ?? -1 });
  L.gate = (id, tx, row, ht) => { L.gates.push({ id, x: tx * PA_T + 4, y: (row - ht) * PA_T, w: 24, h: ht * PA_T }); L.fill(tx, 0, tx, row - ht - 1); };
  L.bridge = (id, tx0, tx1, row) => L.bridges.push({ id, x: tx0 * PA_T, y: row * PA_T, w: (tx1 - tx0 + 1) * PA_T, h: 14 });
  L.tower = (id, tx, row, wt, hf, sink) => L.towers.push({ id, x: tx * PA_T, bottom: row * PA_T, w: wt * PA_T, hf, sink });
  L.egate = (i, tx, row, ht = 3) => { L.egates.push({ i, x: tx * PA_T + 2, y: (row - ht) * PA_T, w: 28, h: ht * PA_T }); L.fill(tx, 0, tx, row - ht - 1); };
  L.lift = (id, tx, row, wt, topRow, need) => {
    L.fill(tx, row, tx + wt - 1, row, 0);       // the lift rests in a one-tile slot, flush with the floor
    L.lifts.push({ id, x: tx * PA_T, w: wt * PA_T, h: PA_T, yb: row * PA_T, yt: topRow * PA_T, need });
  };
  L.calmZone = (tx0, tx1) => L.calm.push({ x0: tx0 * PA_T, x1: (tx1 + 1) * PA_T });
  L.sign = (tx, row, text) => L.signs.push({ x: tx * PA_T + 16, y: row * PA_T, text });
  return L;
}

const PA_LEVELS = [
  { name: "Meadow Hop", theme: 0, par: 35, build(B) {
    B.ground(0, 12, 12); B.ground(15, 45, 12);
    B.fill(13, 13, 14, 13, 3); B.fill(13, 14, 14, 14, 1);          // little spike pit
    B.fill(19, 11, 24, 11); B.fill(21, 10, 24, 10);                 // steps
    B.tower(0, 30, 12, 3, (N) => Math.min(N, 2), false);
    B.key(31, 10);
    B.calmZone(27, 34);
    B.flag(16, 12);
    B.door(41, 12);
    B.spawn(2, 12);
    B.sign(6, 12, "Arrows / A D to walk, W or Space to jump");
    B.sign(27, 12, (ctx) => ctx.solo ? "Too high? Q swaps hero: stack them!" : "Too high? Hop on a friend's head!");
    B.sign(37, 12, "Bring the key to the door, then everyone in (W)");
  } },
  { name: "Tower Together", theme: 1, par: 30, build(B) {
    B.ground(0, 43, 12);
    B.tower(1, 9, 12, 2, (N) => Math.min(N, 2), false);
    B.key(9.5, 10);
    B.calmZone(6, 13);
    B.tower(0, 22, 12, 2, (N) => N, true);
    B.calmZone(17, 28);
    B.door(37, 12);
    B.spawn(2, 12);
    B.sign(17, 12, "A tower as tall as the team! Stand on top to lower it");
  } },
  { name: "Heavy Crate", theme: 2, par: 60, build(B) {
    B.ground(0, 57, 12);
    B.fill(14, 0, 26, 9);                                           // tunnel roof
    B.crate(0, 9, 12, 48, (N, M) => M);
    B.fill(30, 12, 33, 13, 0); B.spikes(30, 33, 13);                // spike pit, 4 wide
    B.crate(1, 37, 12, 48, (N, M) => Math.min(2, M));
    B.fill(44, 9, 47, 11);                                          // high ledge with the key
    B.key(45.5, 9);
    B.door(52, 12);
    B.spawn(2, 12);
    B.sign(6, 12, (ctx) => ctx.M > 1 ? "Push the crate together (the number shows how many)" : "Push the crate into the pit");
    B.sign(35, 12, "Crates make good steps");
  } },
  { name: "Plate Party", theme: 3, par: 50, build(B) {
    B.ground(0, 57, 12);
    B.plate(0, 9, 12, 2, () => 1, { opens: 0 });
    B.gate(0, 15, 12, 4);
    B.plate(1, 19, 12, 2, (N) => Math.max(1, N - 1), { latch: true, opens: 0 });
    B.key(24, 12);
    B.plate(2, 28, 12, 3, (N) => N, { latch: true, opens: 1 });
    B.gate(1, 34, 12, 4);
    B.plate(3, 39, 12, 2, (N) => Math.max(1, Math.min(2, N - 1)), { opens: 2 });
    B.gate(2, 45, 12, 4);
    B.plate(4, 48, 12, 2, () => 1, { latch: true, opens: 2 });
    B.door(53, 12);
    B.spawn(2, 12);
    B.sign(6, 12, "Plates hold gates open. Stars stay pressed!");
    B.sign(26, 12, "Everybody on this one (stacking counts)");
  } },
  { name: "Element Gates", theme: 4, par: 45, build(B) {
    B.ground(0, 59, 12);
    B.egate(0, 12, 12);
    B.fill(17, 11, 18, 11);
    B.egate(1, 23, 12);
    B.tower(0, 28, 12, 2, (N) => Math.min(N, 2), false);
    B.key(28.5, 10);
    B.calmZone(25, 32);
    B.egate(2, 35, 12);
    B.fill(39, 12, 42, 13, 0); B.spikes(39, 42, 13); B.ledge(40, 41, 11);
    B.egate(3, 47, 12);
    B.door(54, 12);
    B.spawn(2, 12);
    B.sign(8, 12, "Element gate: use the matching pal's power (E) here");
  } },
  { name: "Team Lift", theme: 5, par: 35, H: 20, build(B) {
    B.ground(0, 41, 17);
    B.fill(6, 16, 6, 16);
    B.spikes(7, 12, 16);
    B.ledge(8, 9, 15); B.ledge(11, 12, 15);
    B.lift(0, 18, 17, 3, 8, (N) => N);
    B.fill(21, 8, 41, 9);
    B.key(27, 8);
    B.door(36, 8);
    B.spawn(1, 17);
    B.flag(14, 17);
    B.sign(15, 17, "The lift only rises with the whole team on it");
  } },
  { name: "Sky Steps", theme: 6, par: 70, build(B) {
    B.ground(0, 8, 12);
    B.fill(9, 14, 22, 14); B.spikes(9, 22, 13);
    B.ledge(11, 12, 11); B.ledge(15, 16, 10); B.ledge(19, 20, 11);
    B.ground(23, 30, 12);
    B.flag(24, 12);
    B.plate(0, 27, 12, 2, () => 1, { opens: 0 });
    B.fill(31, 14, 36, 14); B.spikes(31, 36, 13);
    B.bridge(0, 31, 36, 12);
    B.ground(37, 46, 12);
    B.plate(1, 38, 12, 2, () => 1, { latch: true, opens: 0 });
    B.tower(0, 42, 12, 2, (N) => N, true);
    B.calmZone(40, 46);
    B.fill(47, 14, 60, 14); B.spikes(47, 60, 13);
    B.ledge(49, 50, 11); B.ledge(53, 54, 10); B.ledge(57, 58, 11);
    B.ground(61, 73, 12);
    B.flag(62, 12);
    B.tower(1, 64, 12, 3, (N) => Math.min(N, 2), false);
    B.key(65, 10);
    B.calmZone(62, 68);
    B.door(70, 12);
    B.spawn(1, 12);
    B.sign(25, 12, "Hold the plate: a bridge appears");
  } },
  { name: "Grand Finale", theme: 7, par: 130, H: 20, build(B) {
    B.ground(0, 99, 17);
    B.crate(0, 8, 17, 48, (N, M) => M);
    B.fill(14, 17, 17, 18, 0); B.spikes(14, 17, 18);
    B.flag(19, 17);
    B.egate(0, 24, 17); B.egate(1, 31, 17);
    B.flag(33, 17);
    B.tower(0, 41, 17, 2, (N) => N, true);
    B.calmZone(37, 46);
    B.plate(0, 50, 17, 2, () => 1, { opens: 0 });
    B.gate(0, 55, 17, 4);
    B.plate(1, 58, 17, 2, (N) => Math.max(1, N - 1), { latch: true, opens: 0 });
    B.key(61, 17);
    B.flag(63, 17);
    B.lift(0, 70, 17, 3, 11, (N) => N);
    B.fill(73, 11, 99, 12);
    B.egate(2, 80, 11);
    B.door(90, 11);
    B.spawn(1, 17);
    B.sign(4, 17, "Everything you learned. Good luck, pals!");
  } },
];

// Build level idx for a team.  ctx: {N, M, solo, elems: team elements (char ids, sorted)}.
function paBuildLevel(idx, ctx) {
  const def = PA_LEVELS[Math.max(0, Math.min(PA_LEVELS.length - 1, idx | 0))];
  const B = paBuilder(def.W || (def.name === "Grand Finale" ? 100 : 74), def.H || 15);
  def.build(B);
  // trim the width to the rightmost tile used (levels are drawn to their own size)
  let maxX = 0;
  for (let y = 0; y < B.H; y++) for (let x = 0; x < B.W; x++) if (B.tiles[y * B.W + x]) maxX = Math.max(maxX, x);
  const W = maxX + 1;
  const tiles = new Uint8Array(W * B.H);
  for (let y = 0; y < B.H; y++) for (let x = 0; x < W; x++) tiles[y * W + x] = B.tiles[y * B.W + x];
  const elems = ctx.elems && ctx.elems.length ? ctx.elems : [0];
  const lvl = {
    idx, name: def.name, theme: def.theme, par: def.par, W, H: B.H, tiles, pw: W * PA_T, ph: B.H * PA_T,
    spawns: B.spawns, flags: B.flags, key0: B.key0, door: B.door, calm: B.calm,
    signs: B.signs.map((s) => ({ ...s, text: typeof s.text === "function" ? s.text(ctx) : s.text })),
    crates: B.crates, plates: B.plates, gates: B.gates, bridges: B.bridges, towers: B.towers, lifts: B.lifts,
    egates: B.egates.map((g) => ({ ...g, elem: elems[g.i % elems.length] })),
  };
  return lvl;
}

// ============================================================================ world (shared objects)
function paNewWorld(lvl, N) {
  return {
    nbody: N, gates: 0, runes: 0, flags: 0, door: 0, t: 0,
    key: { h: PA_NOKEY, x: lvl.key0.x, y: lvl.key0.y, vy: 0 },
    crates: lvl.crates.map((c) => ({ id: c.id, x: c.x, y: c.y, vx: 0, vy: 0, dx: 0, dy: 0, tx: c.x, ty: c.y })),
    lifts: lvl.lifts.map((l) => ({ id: l.id, x: l.x, y: l.yb, dx: 0, dy: 0, ty: l.yb })),
    towerH: lvl.towers.map((t) => t.hf(N) * PA_T),        // displayed heights (animated)
    gateF: lvl.gates.map(() => 0), bridgeF: lvl.bridges.map(() => 0), egateF: lvl.egates.map(() => 0),
    temps: [],                                              // ice steps / pillars: {kind,x,y,w,h,until,rise}
  };
}

const paBit = (m, b) => ((m >>> b) & 1) === 1;
const paOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const paHeroRect = (h) => ({ x: h.x - PA_HW, y: h.y - PA_HH, w: PA_HW * 2, h: PA_HH });
const paCrateDef = (st, id) => st.lvl.crates.find((c) => c.id === id);
const paLiftDef = (st, id) => st.lvl.lifts.find((l) => l.id === id);

function paTile(lvl, tx, ty) {
  if (tx < 0 || tx >= lvl.W) return 1;                    // the level's sides are walls
  if (ty < 0 || ty >= lvl.H) return 0;
  return lvl.tiles[ty * lvl.W + tx];
}

function paTowerRect(st, i) {
  const t = st.lvl.towers[i], h = st.w.towerH[i];
  return { x: t.x, y: t.bottom - h, w: t.w, h };
}

// every solid rect except tiles: {x,y,w,h,ow (one-way),ref (carries what stands on it)}
function paSolids(st, self, forCrate = false) {
  const out = [], w = st.w, lvl = st.lvl;
  lvl.gates.forEach((g, i) => {
    const hh = g.h * (1 - w.gateF[i]);
    if (hh > 1) out.push({ x: g.x, y: g.y, w: g.w, h: hh });
  });
  lvl.bridges.forEach((b, i) => { if (w.bridgeF[i] > 0.5) out.push({ x: b.x, y: b.y, w: b.w, h: b.h }); });
  lvl.egates.forEach((g, i) => {
    const hh = g.h * (1 - w.egateF[i]);
    if (hh > 1) out.push({ x: g.x, y: g.y + g.h - hh, w: g.w, h: hh });
  });
  lvl.towers.forEach((t, i) => { const r = paTowerRect(st, i); if (r.h > 0.5) out.push({ ...r, ref: { kind: "tower", i, dx: 0, dy: st.towerDy?.[i] || 0 } }); });
  w.lifts.forEach((l) => { const d = paLiftDef(st, l.id); out.push({ x: l.x, y: l.y, w: d.w, h: d.h, ref: l }); });
  w.crates.forEach((c) => {
    if (c === self) return;
    const d = paCrateDef(st, c.id);
    out.push({ x: c.x, y: c.y, w: d.w, h: d.h, ref: c, crate: c });
  });
  for (const tp of w.temps) out.push({ x: tp.x, y: tp.y, w: tp.w, h: tp.h, ow: tp.kind === "ice" });
  if (!forCrate) {
    for (const h of st.heroes) {
      if (h === self || !h.present || h.inDoor) continue;
      const r = paHeroRect(h);
      out.push({ x: r.x, y: r.y, w: r.w, h: 4, ow: true, ref: h, hero: h });   // heads are one-way platforms
    }
  }
  return out;
}

// tiles overlapping rect r as solid rects (ledges one-way)
function paTileSolids(lvl, r, out) {
  const x0 = Math.floor(r.x / PA_T), x1 = Math.floor((r.x + r.w - 0.001) / PA_T);
  const y0 = Math.floor(r.y / PA_T), y1 = Math.floor((r.y + r.h - 0.001) / PA_T);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const v = paTile(lvl, tx, ty);
    if (v === 1) out.push({ x: tx * PA_T, y: ty * PA_T, w: PA_T, h: PA_T });
    else if (v === 2) out.push({ x: tx * PA_T, y: ty * PA_T, w: PA_T, h: 10, ow: true });
  }
  return out;
}

// Move a box (x = left, y = top, w, h) by dx, dy against solids; returns {x,y,hitX,hitY,ground,wallL,wallR}
function paMoveBox(st, box, dx, dy, solids, prevBottom) {
  const res = { x: box.x, y: box.y, hitX: null, hitY: null, ground: null };
  // X
  if (dx !== 0) {
    res.x += dx;
    const r = { x: res.x, y: res.y, w: box.w, h: box.h };
    const cand = paTileSolids(st.lvl, r, []).concat(solids);
    for (const s of cand) {
      if (s.ow) continue;
      if (!paOverlap({ x: res.x, y: res.y + 0.5, w: box.w, h: box.h - 1 }, s)) continue;
      if (dx > 0) { res.x = Math.min(res.x, s.x - box.w); res.hitX = s; } else { res.x = Math.max(res.x, s.x + s.w); res.hitX = s; }
    }
  }
  // Y
  if (dy !== 0) {
    res.y += dy;
    const r = { x: res.x, y: res.y, w: box.w, h: box.h };
    const cand = paTileSolids(st.lvl, r, []).concat(solids);
    for (const s of cand) {
      if (!paOverlap({ x: res.x + 0.5, y: res.y, w: box.w - 1, h: box.h }, s)) continue;
      if (dy > 0) {
        if (s.ow && prevBottom > s.y + 1.5) continue;            // one-way: only from above
        if (res.y + box.h > s.y) { res.y = s.y - box.h; res.hitY = s; res.ground = s; }
      } else if (!s.ow) {
        res.y = Math.max(res.y, s.y + s.h); res.hitY = s;
      }
    }
  }
  return res;
}

// Push a box out of any solid it overlaps (something moved into it): the shortest way out.
function paUnstick(st, box, solids) {
  const cand = paTileSolids(st.lvl, box, []).concat(solids.filter((s) => !s.ow));
  for (let it = 0; it < 3; it++) {
    let moved = false;
    for (const s of cand) {
      const r = { x: box.x + 0.5, y: box.y + 0.5, w: box.w - 1, h: box.h - 1 };
      if (!paOverlap(r, s)) continue;
      const pushL = box.x + box.w - s.x, pushR = s.x + s.w - box.x, pushU = box.y + box.h - s.y, pushD = s.y + s.h - box.y;
      const m = Math.min(pushL, pushR, pushU, pushD);
      if (m === pushU) box.y -= pushU; else if (m === pushL) box.x -= pushL; else if (m === pushR) box.x += pushR; else box.y += pushD;
      moved = true;
    }
    if (!moved) break;
  }
  return box;
}

const paInCalm = (st, x) => st.lvl.calm.some((z) => x >= z.x0 && x <= z.x1);

function paHazard(st, h) {
  if (h.y > st.lvl.ph + PA_OOB) return true;
  const r = { x: h.x - PA_HW + 3, y: h.y - PA_HH + 6, w: PA_HW * 2 - 6, h: PA_HH - 6 };
  const x0 = Math.floor(r.x / PA_T), x1 = Math.floor((r.x + r.w) / PA_T);
  const y0 = Math.floor(r.y / PA_T), y1 = Math.floor((r.y + r.h) / PA_T);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (paTile(st.lvl, tx, ty) === 3 && paOverlap(r, { x: tx * PA_T + 3, y: ty * PA_T + 16, w: PA_T - 6, h: 16 })) return true;
  }
  return false;
}

// ---------------------------------------------------------------- heroes
function paNewHero(seat, buddy, char, sp, local) {
  return {
    seat, buddy, char, local, present: true, x: sp.x, y: sp.y, vx: 0, vy: 0, facing: 1, onGround: false,
    inDoor: false, pushing: false, ground: null, cpx: sp.x, cpy: sp.y, gustUsed: false, powerCd: 0,
    squash: 0, landT: 0, blinkT: 2 + Math.random() * 3, falls: 0, invuln: 0, anim: 0, cheer: 0,
    controlled: !buddy, dx: 0, dy: 0, emote: null, emoteT: 0, walkT: 0, coyote: 0, jumpBuf: 0,
    // remote smoothing
    tx: sp.x, ty: sp.y, tvx: 0, tvy: 0, rxAt: -1,
  };
}

// input: {dir: -1..1, jump: bool (held), jumpPressed: bool (edge), power: edge, door: edge}
function paStepHero(st, h, inp, dt) {
  h.dx = 0; h.dy = 0;
  h.doorCd = Math.max(0, (h.doorCd || 0) - dt);
  if (h.inDoor) {
    if (inp.door && st.w.flags & 1 && h.doorCd <= 0) { h.inDoor = false; h.doorCd = 0.4; h.vy = -120; st.fx?.("door", h); }
    return;
  }
  const x0 = h.x, y0 = h.y;
  // ride whatever we stand on
  const g = h.ground;
  if (g && (g.dx || g.dy)) {
    h.x += g.dx || 0;
    h.y += g.dy || 0;
  }
  h.invuln = Math.max(0, h.invuln - dt);
  h.powerCd = Math.max(0, h.powerCd - dt);
  h.coyote = h.onGround ? 0.09 : Math.max(0, h.coyote - dt);
  h.jumpBuf = inp.jumpPressed ? 0.11 : Math.max(0, h.jumpBuf - dt);
  // door
  if (inp.door && st.w.flags & 1 && h.doorCd <= 0 && paOverlap(paHeroRect(h), st.lvl.door) && h.onGround) {
    h.inDoor = true; h.doorCd = 0.4; h.vx = 0; h.vy = 0; h.ground = null;
    st.fx?.("door", h);
    return;
  }
  // horizontal
  const dir = inp.dir || 0;
  const acc = h.onGround ? PA_ACC : PA_AIR_ACC;
  if (dir) {
    h.vx += dir * acc * dt;
    h.vx = Math.max(-PA_RUN, Math.min(PA_RUN, h.vx));
    h.facing = dir;
  } else if (h.onGround) {
    const f = PA_FRICTION * dt;
    h.vx = Math.abs(h.vx) <= f ? 0 : h.vx - Math.sign(h.vx) * f;
  } else {
    h.vx *= Math.pow(0.2, dt);
  }
  // jump
  if (h.jumpBuf > 0 && (h.onGround || h.coyote > 0)) {
    h.vy = -PA_JUMP; h.onGround = false; h.coyote = 0; h.jumpBuf = 0; h.ground = null;
    h.squash = -0.18;
    st.fx?.("jump", h);
  }
  if (!inp.jump && h.vy < -PA_JUMP * 0.45) h.vy = -PA_JUMP * 0.45;     // short hop when released early
  // power
  if (inp.power && h.powerCd <= 0) paUsePower(st, h);
  h.vy = Math.min(PA_MAXFALL, h.vy + PA_G * dt);
  // move in sub-steps
  const solids = paSolids(st, h);
  let rem = dt, wasGround = h.onGround;
  h.onGround = false; h.ground = null; h.pushing = false;
  let pushRef = null;
  while (rem > 1e-6) {
    const s = Math.min(rem, 1 / 120);
    rem -= s;
    const box = { x: h.x - PA_HW, y: h.y - PA_HH, w: PA_HW * 2, h: PA_HH };
    const m = paMoveBox(st, box, h.vx * s, h.vy * s, solids, h.y);
    if (m.hitX) {
      if (m.hitX.crate && dir && Math.sign(dir) === Math.sign(h.vx)) pushRef = m.hitX.crate;
      h.vx = 0;
    }
    if (m.hitY) {
      if (h.vy > 0) {
        h.onGround = true; h.ground = m.ground?.ref || null;
        if (!wasGround && h.vy > 260) { h.squash = 0.22; st.fx?.("land", h); }
      }
      h.vy = 0;
    }
    h.x = m.x + PA_HW; h.y = m.y + PA_HH;
  }
  // still touching a crate we press against (we were stopped by it before this frame)
  if (!pushRef && dir && h.onGround) {
    const probe = { x: h.x - PA_HW + (dir > 0 ? 2 : -2), y: h.y - PA_HH + 2, w: PA_HW * 2, h: PA_HH - 4 };
    for (const s of solids) if (s.crate && paOverlap(probe, s)) pushRef = s.crate;
  }
  if (pushRef) { h.pushing = true; h.facing = dir; }
  // standing on something that is right under us even if we did not move down this frame
  if (!h.onGround && h.vy >= 0) {
    const probe = { x: h.x - PA_HW + 0.5, y: h.y, w: PA_HW * 2 - 1, h: 1.5 };
    const cand = paTileSolids(st.lvl, probe, []).concat(solids);
    for (const s of cand) if (paOverlap(probe, s) && Math.abs(s.y - h.y) < 1.6) { h.onGround = true; h.ground = s.ref || null; h.y = s.y; break; }
  }
  if (h.onGround) h.gustUsed = false;
  const fixed = paUnstick(st, { x: h.x - PA_HW, y: h.y - PA_HH, w: PA_HW * 2, h: PA_HH }, solids.filter((s) => !s.hero));
  h.x = fixed.x + PA_HW; h.y = fixed.y + PA_HH;
  h.x = Math.max(PA_HW, Math.min(st.lvl.pw - PA_HW, h.x));
  // checkpoints
  for (const f of st.lvl.flags) if (Math.abs(h.x - f.x) < 20 && Math.abs(h.y - f.y) < 40 && f.x > h.cpx) { h.cpx = f.x; h.cpy = f.y; st.fx?.("flag", h); }
  // hazards
  if (h.invuln <= 0 && paHazard(st, h)) paRespawn(st, h);
  // animation
  h.squash *= Math.pow(0.002, dt);
  h.walkT += Math.abs(h.vx) * dt * 0.09;
  h.anim = !h.onGround ? (h.vy < 0 ? 2 : 3) : Math.abs(h.vx) > 8 ? 1 : 0;
  h.dx = h.x - x0; h.dy = h.y - y0;
}

function paRespawn(st, h) {
  h.falls += 1;
  st.fx?.("fall", h);
  h.x = h.cpx; h.y = h.cpy - 2; h.vx = 0; h.vy = 0; h.invuln = 1.2; h.ground = null; h.inDoor = false;
  st.emit?.({ k: "respawn", x: h.x, y: h.y, v1: h.buddy ? 1 : 0 });
}

function paUsePower(st, h) {
  const ch = h.char;
  if (paInCalm(st, h.x)) { st.fx?.("fizzle", h); h.powerCd = 0.4; return; }
  let ev = null;
  if (ch === 0) {                                     // Ripple: ice ledge in front, a step up
    ev = { x: h.x + h.facing * 40, y: h.y - 34 };
  } else if (ch === 1) {                              // Pebble: a pillar from the ground in front
    const px = h.x + h.facing * 30;
    let gy = null;
    const tx = Math.floor(px / PA_T);
    for (let ty = Math.floor((h.y - 4) / PA_T); ty < st.lvl.H; ty++) {
      if (paTile(st.lvl, tx, ty) === 1) { gy = ty * PA_T; break; }
      if (ty * PA_T > h.y + 3 * PA_T) break;
    }
    if (gy === null) { st.fx?.("fizzle", h); h.powerCd = 0.4; return; }
    ev = { x: px, y: gy };
  } else if (ch === 2) {                              // Ember: a puff of flame
    ev = { x: h.x + h.facing * 30, y: h.y - 16 };
  } else {                                            // Breeze: gust jump (in the air), gust (on the ground)
    if (!h.onGround) {
      if (h.gustUsed) return;
      h.gustUsed = true;
      h.vy = -PA_GUST;
    }
    ev = { x: h.x, y: h.y - 10 };
  }
  h.powerCd = PA_POWER_CD[ch];
  const e = { k: "power", x: ev.x, y: ev.y, v1: ch, v2: h.facing < 0 ? 1 : 0 };
  paApplyPower(st, e, h.seat);
  st.emit?.(e);
}

// a power used by anybody (local, or heard over the air): its effect on everybody's world
function paApplyPower(st, e, seat) {
  const ch = e.v1, now = st.time;
  if (ch === 0) {
    st.w.temps.push({ kind: "ice", x: e.x - 32, y: e.y, w: 64, h: 12, until: now + 5, born: now });
  } else if (ch === 1) {
    st.w.temps.push({ kind: "pillar", x: e.x - 14, gy: e.y, y: e.y, w: 28, h: 0, until: now + 5, born: now });
  }
  st.fx?.("power", { x: e.x, y: e.y, char: ch, facing: e.v2 ? -1 : 1 });
  if (st.isHost) {
    st.lvl.egates.forEach((g, i) => {
      if (g.elem !== ch || paBit(st.w.runes, i)) return;
      const cx = g.x + g.w / 2, cy = g.y + g.h / 2;
      if (Math.abs(e.x - cx) < 110 && Math.abs(e.y - cy) < 110) { st.w.runes |= 1 << i; st.fx?.("rune", { x: cx, y: cy, char: ch }); }
    });
  }
  if (st.w.temps.length > 16) st.w.temps.shift();
}

// ---------------------------------------------------------------- weights (plates, lift, tower tops)
// bodies resting on a support rect, plus everyone stacked on them
function paBodies(st) {
  const out = [];
  for (const h of st.heroes) if (h.present && !h.inDoor && st.isActive(h)) out.push({ kind: "hero", h, x: h.x - PA_HW, w: PA_HW * 2, top: h.y - PA_HH, bottom: h.y });
  for (const c of st.w.crates) { const d = paCrateDef(st, c.id); out.push({ kind: "crate", c, x: c.x, w: d.w, top: c.y, bottom: c.y + d.h }); }
  return out;
}
function paWeightOn(bodies, x, w, top, tol = 4) {
  const on = new Set();
  for (const b of bodies) if (b.x < x + w && b.x + b.w > x && Math.abs(b.bottom - top) <= tol) on.add(b);
  let grew = true;
  while (grew) {
    grew = false;
    for (const b of bodies) {
      if (on.has(b)) continue;
      for (const s of on) if (b.x < s.x + s.w && b.x + b.w > s.x && Math.abs(b.bottom - s.top) <= tol) { on.add(b); grew = true; break; }
    }
  }
  return on.size;
}

function paPlateWeights(st, bodies) {
  return st.lvl.plates.map((p) => paWeightOn(bodies, p.x, p.w, p.y, 5));
}

// ---------------------------------------------------------------- host: shared objects
function paHostStep(st, dt) {
  const w = st.w, lvl = st.lvl, N = w.nbody, M = st.movers();
  const bodies = paBodies(st);
  st.plateW = paPlateWeights(st, bodies);
  // plates and latches -> gates
  let gates = w.gates & ~0xff;
  lvl.plates.forEach((p, i) => {
    const held = st.plateW[i] >= p.need(N, M);
    if (p.latch && held) gates |= 1 << (PA_LATCH + p.id);
    const on = held || (p.latch && paBit(gates, PA_LATCH + p.id));
    if (on && p.opens >= 0) gates |= 1 << p.opens;
  });
  // sinking towers: somebody on top for 0.35 s
  st.towerTop = st.towerTop || {};
  lvl.towers.forEach((t, i) => {
    if (!t.sink || paBit(gates, PA_SUNK + t.id)) return;
    const r = paTowerRect(st, i);
    const n = paWeightOn(bodies.filter((b) => b.kind === "hero"), r.x, r.w, r.y, 4);
    st.towerTop[i] = n > 0 ? (st.towerTop[i] || 0) + dt : 0;
    if (st.towerTop[i] > 0.35) { gates |= 1 << (PA_SUNK + t.id); st.fx?.("sink", { x: r.x + r.w / 2, y: r.y }); }
  });
  if (gates !== w.gates) { if ((gates & 0xff) & ~(w.gates & 0xff)) st.fx?.("gate"); w.gates = gates; }
  // element gates nobody on the team can open any more (that pal left): the spirits open them
  const present = new Set(st.heroes.filter((h) => h.present && st.isActive(h)).map((h) => h.char));
  lvl.egates.forEach((g, i) => { if (!paBit(w.runes, i) && !present.has(g.elem)) w.runes |= 1 << i; });
  // lifts
  for (const l of w.lifts) {
    const d = paLiftDef(st, l.id);
    const n = paWeightOn(bodies, l.x, d.w, l.y, 4);
    const y0 = l.y;
    if (n >= d.need(N, M)) l.y = Math.max(d.yt, l.y - PA_LIFT_UP * dt);
    else l.y = Math.min(d.yb, l.y + PA_LIFT_DOWN * dt);
    l.dy = l.y - y0; l.dx = 0; l.ty = l.y;
  }
  // crates
  for (const c of w.crates) {
    const d = paCrateDef(st, c.id);
    let pushL = 0, pushR = 0;
    for (const b of bodies) {
      if (b.kind !== "hero" || !b.h.pushing) continue;
      const h = b.h;
      if (!(h.y - PA_HH < c.y + d.h - 4 && h.y > c.y + 6)) continue;
      const gapR = c.x - (h.x + PA_HW), gapL = (h.x - PA_HW) - (c.x + d.w);
      if (h.facing > 0 && gapR > -6 && gapR < 26) pushR++;
      if (h.facing < 0 && gapL > -6 && gapL < 26) pushL++;
    }
    const need = Math.max(1, d.need(N, M));
    c.vx = pushR >= need && pushR > pushL ? PA_PUSH_V : pushL >= need && pushL > pushR ? -PA_PUSH_V : 0;
    c.need = need; c.pushers = Math.max(pushL, pushR);
    c.vy = Math.min(PA_MAXFALL, c.vy + PA_G * dt);
    const x0 = c.x, y0 = c.y;
    if (c.ground && (c.ground.dx || c.ground.dy)) { c.x += c.ground.dx || 0; c.y += c.ground.dy || 0; }
    const solids = paSolids(st, c, true);
    const m = paMoveBox(st, { x: c.x, y: c.y, w: d.w, h: d.h }, c.vx * dt, c.vy * dt, solids, c.y + d.h);
    c.x = m.x; c.y = m.y;
    c.ground = null;
    if (m.hitY && c.vy > 0) { c.ground = m.ground?.ref || null; if (c.vy > 300) st.fx?.("thud", { x: c.x + d.w / 2, y: c.y + d.h }); c.vy = 0; }
    else if (m.hitY) c.vy = 0;
    if (c.y > lvl.ph + PA_OOB) { c.x = d.x; c.y = d.y; c.vx = c.vy = 0; }          // fell out: back to start
    c.dx = c.x - x0; c.dy = c.y - y0; c.tx = c.x; c.ty = c.y;
  }
  // key
  const k = w.key;
  if (k.h === PA_NOKEY && !(w.flags & 2)) {
    for (const h of st.heroes) {
      if (!h.present || h.inDoor || !st.isActive(h)) continue;
      if (Math.abs(h.x - k.x) < 22 && h.y > k.y - 8 && h.y - PA_HH < k.y + 14) { k.h = h.seat + (h.buddy ? 8 : 0); st.fx?.("key", h); break; }
    }
    if (k.h === PA_NOKEY) {
      k.vy = Math.min(PA_MAXFALL, k.vy + PA_G * dt);
      const box = { x: k.x - 10, y: k.y - 10, w: 20, h: 20 };
      const m = paMoveBox(st, box, 0, k.vy * dt, paSolids(st, null, true), box.y + box.h);
      k.y = m.y + 10;
      if (m.hitY) k.vy = 0;
      if (k.y > lvl.ph + PA_OOB) { k.x = lvl.key0.x; k.y = lvl.key0.y; k.vy = 0; }
    }
  }
  if (k.h !== PA_NOKEY) {
    const holder = st.heroBy(k.h);
    if (!holder || !holder.present || !st.isActive(holder)) { k.h = PA_NOKEY; k.vy = 0; if (holder) { k.x = holder.x; k.y = holder.y - 16; } }
    else {
      k.x = holder.x; k.y = holder.y - PA_HH - 12;
      if (!(w.flags & 1) && paOverlap(paHeroRect(holder), lvl.door)) { w.flags |= 3; k.h = PA_NOKEY; st.fx?.("unlock", holder); }
    }
  }
  // door
  let door = 0;
  for (const h of st.heroes) if (h.present && h.inDoor) door |= 1 << (h.seat + (h.buddy ? 4 : 0));
  w.door = door;
}

// every station: animate gates / towers / temps toward the world state
function paAnimWorld(st, dt) {
  const w = st.w, lvl = st.lvl;
  const ease = (cur, target, speed) => (Math.abs(target - cur) < speed * dt ? target : cur + Math.sign(target - cur) * speed * dt);
  lvl.gates.forEach((g, i) => { w.gateF[i] = ease(w.gateF[i], paBit(w.gates, g.id) ? 1 : 0, 2.4); });
  lvl.bridges.forEach((b, i) => { w.bridgeF[i] = ease(w.bridgeF[i], paBit(w.gates, b.id) ? 1 : 0, 4); });
  lvl.egates.forEach((g, i) => { w.egateF[i] = ease(w.egateF[i], paBit(w.runes, i) ? 1 : 0, 1.2); });
  st.towerDy = st.towerDy || [];
  lvl.towers.forEach((t, i) => {
    const target = t.sink && paBit(w.gates, PA_SUNK + t.id) ? 0 : t.hf(w.nbody) * PA_T;
    const before = w.towerH[i];
    w.towerH[i] = ease(w.towerH[i], target, 70);
    st.towerDy[i] = before - w.towerH[i];         // the top moves down by this much
  });
  w.temps = w.temps.filter((tp) => tp.until > st.time);
  for (const tp of w.temps) {
    if (tp.kind === "pillar") {                    // rises out of the ground
      const f = Math.min(1, (st.time - tp.born) / 0.25);
      tp.h = 64 * f;
      tp.y = tp.gy - tp.h;
    }
  }
}

// ============================================================================ game state (no DOM)
// opts: {level, players: [addr], chars: {addr: char}, me: addr|null, host: bool, solo, spec}
function paTeamChars(players, chars, solo) {
  const list = players.map((a, s) => (chars[a] ?? chars[String(a)] ?? s % 4) | 0);
  const bodies = list.map((c, s) => ({ seat: s, buddy: false, char: c }));
  if (solo && list.length === 1) bodies.push({ seat: 0, buddy: true, char: (list[0] + 1) % 4 });
  return bodies;
}

function paNewState(opts) {
  const players = opts.players || [];
  const solo = players.length === 1;
  const bodies = paTeamChars(players, opts.chars || {}, solo);
  const elems = [...new Set(bodies.map((b) => b.char))].sort((a, b) => a - b);
  const N = Math.max(1, bodies.length), M = solo ? 1 : Math.max(1, players.length);
  const lvl = paBuildLevel(opts.level || 0, { N, M, solo, elems });
  const st = {
    lvl, level: opts.level || 0, solo, players, meSeat: opts.meSeat ?? null, isHost: !!opts.host, spec: !!opts.spec,
    time: 0, w: paNewWorld(lvl, N), heroes: [], elems, active: new Set(players.map((_, s) => s)),
    outEvents: [], evSeq: 0, plateW: lvl.plates.map(() => 0), doneT: 0, finished: false,
  };
  bodies.forEach((b, i) => {
    const sp = lvl.spawns[i] || lvl.spawns[0];
    const local = !st.spec && b.seat === st.meSeat;
    st.heroes.push(paNewHero(b.seat, b.buddy, b.char, sp, local));
  });
  for (const h of st.heroes) if (h.buddy) h.controlled = false;
  st.heroBy = (code) => st.heroes.find((h) => h.seat === (code & 7) && h.buddy === code >= 8) || null;
  st.isActive = (h) => st.active.has(h.seat);
  st.movers = () => (st.solo ? 1 : Math.max(1, st.active.size));
  st.bodiesActive = () => st.heroes.filter((h) => h.present && st.isActive(h)).length;
  st.emit = (e) => { st.evSeq = (st.evSeq + 1) & 255; st.outEvents.push({ seq: st.evSeq, ...e }); if (st.outEvents.length > 24) st.outEvents.shift(); };
  return st;
}

// recount the team (somebody left or came back): N changes, the scaled parts follow
function paSetActive(st, seats) {
  st.active = new Set(seats);
  if (st.isHost) {
    const n = Math.max(1, st.bodiesActive());
    st.w.nbody = n;
  }
}

// One frame of the core game (every station): local heroes, host world, animations.
// inputs: Map hero -> input.  Returns 'clear' when the host sees everyone through the door.
function paStep(st, dt, inputs) {
  st.time += dt;
  paAnimWorld(st, dt);
  if (st.isHost && !st.finished) paHostStep(st, dt);
  else if (!st.isHost) {
    const bodies = paBodies(st);
    st.plateW = paPlateWeights(st, bodies);
  }
  // local heroes, lower ones first (so one standing on another rides it the same frame)
  const locals = st.heroes.filter((h) => h.local).sort((a, b) => b.y - a.y);
  for (const h of locals) paStepHero(st, h, inputs.get(h) || {}, dt);
  if (st.isHost && !st.finished) {
    const need = st.bodiesActive();
    const inside = st.heroes.filter((h) => h.present && st.isActive(h) && h.inDoor).length;
    if (st.w.flags & 1 && need > 0 && inside >= need) {
      st.doneT += dt;
      if (st.doneT > 0.7) { st.finished = true; return "clear"; }
    } else st.doneT = 0;
  }
  return null;
}

function paStars(lvl, N, secs) {
  const par = lvl.par * (1 + 0.12 * Math.max(0, N - 2));
  return secs <= par ? 3 : secs <= par * 2 ? 2 : 1;
}

PALS.core = { PA_T, PA_HW, PA_HH, PA_JUMP, PA_LEVELS, PA_CHARS, paBuildLevel, paNewState, paStep, paSetActive,
  paStepHero, paHostStep, paApplyPower, paStars, paBit, PA_LATCH, PA_SUNK, paTile, paWeightOn, paBodies };
if (typeof module !== "undefined" && module.exports) module.exports = PALS;

// ============================================================================ the page
// (everything below runs only in the browser)
const PA_KEYS = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "up", KeyW: "up",
  Space: "jump", KeyE: "power", ShiftLeft: "power", ShiftRight: "power", KeyQ: "swap", Tab: "swap",
  KeyR: "respawn", Digit1: "emote1", Digit2: "emote2", Digit3: "emote3", ArrowDown: "down", KeyS: "down",
};
const PA_EMOTES = ["", "♥", "!", "★"];
PALS.pressed = new Set();               // key presses since the last frame (edges)

const paClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const paHash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function paRR(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
const paCirc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); };
const paEll = (c, x, y, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 6.2832); c.fill(); };
const paSfx = (name, opt) => { if (typeof SFX !== "undefined") SFX.play(name, opt); };

// ---------------------------------------------------------------- the pals (original chibi designs)
function paDrawPal(c, x, y, ch, o = {}) {
  const C = PA_CHARS[ch] || PA_CHARS[0];
  const t = o.t || 0, anim = o.anim || 0, run = anim === 1, air = anim === 2 || anim === 3;
  const sq = o.squash || 0;
  let sx = 1 + sq * 0.9, sy = 1 - sq;
  if (air && Math.abs(sq) < 0.05) { sy = anim === 2 ? 1.06 : 0.97; sx = 2 - sy; }
  const ph = run ? Math.sin((o.walk || 0) * 2.2) : 0;
  const bob = run ? -Math.abs(ph) * 2.2 : air ? 0 : Math.sin(t * 2.6 + (o.phase || 0)) * 0.7;
  c.save();
  c.globalAlpha = o.alpha ?? 1;
  c.translate(x, y);
  c.fillStyle = "rgba(20,10,30,.16)";
  if (!air) paEll(c, 0, 0, 11 * sx, 2.8);
  c.scale(o.facing < 0 ? -sx : sx, sy);
  c.translate(0, bob - (o.cheer ? Math.abs(Math.sin(t * 9)) * 4 : 0));
  const skin = "#ffe2cb", line = "rgba(60,30,40,.5)";
  c.lineWidth = 1;
  // feet
  c.fillStyle = C.dark;
  paEll(c, -4.5 + ph * 2.6, -2.3, 4.3, 2.7);
  paEll(c, 4.5 - ph * 2.6, -2.3, 4.3, 2.7);
  // Breeze's scarf tail flutters behind
  if (ch === 3) {
    const wave = Math.sin(t * 9 + (o.walk || 0)) * 2.5, len = 9 + Math.min(10, Math.abs(o.vx || 0) * 0.06);
    c.fillStyle = "#ff7a3d";
    c.beginPath();
    c.moveTo(-4, -14); c.quadraticCurveTo(-8 - len * 0.5, -15 + wave, -6 - len, -11 + wave * 1.4);
    c.lineTo(-6 - len + 1, -8 + wave * 1.4); c.quadraticCurveTo(-8 - len * 0.4, -11 + wave, -4, -10.5);
    c.closePath(); c.fill();
  }
  // body
  c.fillStyle = C.color;
  paRR(c, -8, -14.5, 16, 13, 5.5); c.fill(); c.strokeStyle = line; c.stroke();
  c.fillStyle = "rgba(255,255,255,.26)"; paEll(c, 1.8, -9, 4, 2.8);
  if (ch === 0) {                                   // wave trim
    c.fillStyle = "#ffffff";
    for (let i = -6; i <= 6; i += 4) { c.beginPath(); c.arc(i, -2.6, 1.7, Math.PI, 0); c.fill(); }
  } else if (ch === 1) {                            // leather belt
    c.fillStyle = "#8a5a35"; c.fillRect(-7.5, -6.5, 15, 2.2);
    c.fillStyle = "#e7c46a"; c.fillRect(-1.2, -6.9, 2.4, 3);
  } else if (ch === 2) {                            // sash with a tiny flame
    c.fillStyle = "#ffcf4a"; c.fillRect(-7.5, -6.5, 15, 2);
    c.beginPath(); c.moveTo(0, -12.5); c.quadraticCurveTo(2.6, -10, 0, -8.2); c.quadraticCurveTo(-2.6, -10, 0, -12.5); c.fill();
  } else {                                          // scarf
    c.fillStyle = "#ff7a3d"; paRR(c, -8.2, -15, 16.4, 3.8, 1.8); c.fill();
  }
  // arms
  c.fillStyle = skin;
  const up = o.cheer;
  paCirc(c, -8.8, up ? -18 : -8.3 + ph * 1.3, 2.6);
  paCirc(c, 8.8, up ? -18 : -8.3 - ph * 1.3, 2.6);
  // head
  c.fillStyle = skin; paCirc(c, 0, -21.5, 11.5); c.strokeStyle = line; c.beginPath(); c.arc(0, -21.5, 11.5, 0, 6.2832); c.stroke();
  paHair(c, ch, t);
  // face
  const fx = 1.5;
  if (o.blink) {
    c.strokeStyle = "#2a1a22"; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(-5.6 + fx, -20); c.lineTo(-2.4 + fx, -20); c.moveTo(2.8 + fx, -20); c.lineTo(6 + fx, -20); c.stroke();
  } else {
    c.fillStyle = "#2a1a22";
    paEll(c, -4 + fx, -20.2, 2.1, 2.9); paEll(c, 4.4 + fx, -20.2, 2.1, 2.9);
    c.fillStyle = "#fff";
    paCirc(c, -4.6 + fx, -21.3, 0.95); paCirc(c, 3.8 + fx, -21.3, 0.95);
    paCirc(c, -3.4 + fx, -19, 0.45); paCirc(c, 5 + fx, -19, 0.45);
  }
  c.fillStyle = "rgba(255,110,140,.42)";
  paEll(c, -6.4 + fx, -16.3, 2.5, 1.5); paEll(c, 7.4 + fx, -16.3, 2.5, 1.5);
  c.strokeStyle = "#8a3b44"; c.lineWidth = 1.1;
  if (o.cheer || o.happy) { c.fillStyle = "#8a3b44"; c.beginPath(); c.arc(0.4 + fx, -16.6, 2.1, 0, Math.PI); c.fill(); }
  else { c.beginPath(); c.arc(0.4 + fx, -17.2, 1.7, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke(); }
  c.restore();
}

function paHair(c, ch, t) {
  const C = PA_CHARS[ch];
  if (ch === 0) {                                   // Ripple: teardrop bun with a droplet clip
    c.fillStyle = C.hair;
    c.beginPath(); c.moveTo(0, -42); c.quadraticCurveTo(7.5, -34, 0, -30.5); c.quadraticCurveTo(-7.5, -34, 0, -42); c.fill();
    c.beginPath(); c.arc(0, -21.5, 12, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fill();
    for (let i = -8; i <= 8.1; i += 5.3) paCirc(c, i, -26, 3.6);
    paEll(c, -10.6, -18.5, 2.6, 5); paEll(c, 10.6, -18.5, 2.6, 5);
    c.fillStyle = "#9fd8ff";
    c.beginPath(); c.moveTo(6, -35); c.quadraticCurveTo(9, -31, 6, -29.5); c.quadraticCurveTo(3, -31, 6, -35); c.fill();
    c.fillStyle = "#fff"; paCirc(c, 5.4, -31, 0.7);
  } else if (ch === 1) {                            // Pebble: round stone hood with a sprout
    c.fillStyle = "#6fd36a";
    c.strokeStyle = "#3f8f3b"; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(0, -33.5); c.lineTo(0, -38.5); c.stroke();
    paEll(c, -3.2, -39.6, 3.4, 1.8, 0.5); paEll(c, 3.2, -39.6, 3.4, 1.8, -0.5);
    c.fillStyle = C.hair;
    c.beginPath(); c.arc(0, -22, 13.2, Math.PI * 0.82, Math.PI * 2.18); c.lineTo(9.5, -15); c.quadraticCurveTo(0, -31, -9.5, -15); c.closePath(); c.fill();
    c.fillStyle = "#7d838c";
    paCirc(c, -7, -29, 1.8); paCirc(c, 5, -31.5, 1.4); paCirc(c, 9.5, -24, 1.2); paCirc(c, -10.5, -21, 1.1);
    c.fillStyle = "#c98a5a";
    paCirc(c, -6.2, -18.2, 0.55); paCirc(c, -4.8, -17.3, 0.55); paCirc(c, 8.6, -18.2, 0.55); paCirc(c, 7.2, -17.3, 0.55);
  } else if (ch === 2) {                            // Ember: flame-shaped tuft and little goggles
    const fl = Math.sin(t * 12) * 0.8;
    c.fillStyle = C.hair;
    c.beginPath();
    c.moveTo(-11.5, -23); c.lineTo(-9, -34 + fl); c.lineTo(-4.5, -28.5); c.lineTo(-0.5, -40 - fl); c.lineTo(3.5, -28.5);
    c.lineTo(8.5, -35 + fl); c.lineTo(11.5, -23); c.arc(0, -21.5, 11.8, -0.12, Math.PI + 0.12, true); c.closePath(); c.fill();
    c.fillStyle = "#ffcf4a";
    c.beginPath(); c.moveTo(-1.8, -31); c.lineTo(-0.5, -37 - fl); c.lineTo(1.2, -31); c.fill();
    c.beginPath(); c.moveTo(-9.4, -27); c.lineTo(-8.6, -31.5 + fl); c.lineTo(-6.6, -27.6); c.fill();
    c.fillStyle = "#3a2b30"; paRR(c, -11.5, -29, 23, 3.4, 1.6); c.fill();
    c.fillStyle = "#ffd166"; paCirc(c, -4.2, -27.4, 2.9); paCirc(c, 4.2, -27.4, 2.9);
    c.fillStyle = "#fff"; paCirc(c, -5, -28.3, 0.8); paCirc(c, 3.4, -28.3, 0.8);
  } else {                                          // Breeze: fluffy cloud hair with a swirl
    c.fillStyle = C.hair;
    c.strokeStyle = "#e3d6c4"; c.lineWidth = 1;
    for (const [x, y, r] of [[-9, -27, 5.2], [-3.5, -31.5, 6], [3.5, -31.5, 6], [9, -27, 5.2], [0, -28, 7.5], [-11, -20.5, 3.6], [11, -20.5, 3.6]]) {
      c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); c.stroke();
    }
    c.fillStyle = C.hair;
    paCirc(c, 0, -27, 7);
    c.strokeStyle = "#8fd0ff"; c.lineWidth = 1.3;
    c.beginPath(); c.arc(4.5, -31.5, 2.6, 0, Math.PI * 1.6); c.stroke();
    c.beginPath(); c.arc(4.5, -31.5, 1.1, Math.PI, Math.PI * 2.4); c.stroke();
  }
}

// a small portrait for the HUD, lobby and results (canvas data URL, cached)
const PA_PORTRAITS = {};
PALS.portrait = function (ch, size = 40) {
  const key = ch + ":" + size;
  if (PA_PORTRAITS[key]) return PA_PORTRAITS[key];
  if (typeof document === "undefined") return "";
  const cv = document.createElement("canvas");
  const dpr = 2;
  cv.width = cv.height = size * dpr;
  const c = cv.getContext("2d");
  c.scale(dpr * size / 48, dpr * size / 48);
  paDrawPal(c, 24, 46, ch, { facing: 1, t: 0.4, happy: true });
  return (PA_PORTRAITS[key] = cv.toDataURL());
};

// ---------------------------------------------------------------- level art
function paTileCanvas(lvl) {
  const cv = document.createElement("canvas");
  cv.width = lvl.pw; cv.height = lvl.ph;
  const c = cv.getContext("2d"), th = PA_THEMES[lvl.theme] || PA_THEMES[0];
  const T = PA_T, tile = (x, y) => paTile(lvl, x, y);
  for (let ty = 0; ty < lvl.H; ty++) for (let tx = 0; tx < lvl.W; tx++) {
    const v = lvl.tiles[ty * lvl.W + tx], x = tx * T, y = ty * T;
    if (v === 1) {
      c.fillStyle = th.dirt; c.fillRect(x, y, T, T);
      c.fillStyle = th.dirt2;
      for (let k = 0; k < 3; k++) { const r = paHash(tx * 7 + k, ty * 13 + k); paCirc(c, x + 5 + r * 22, y + 6 + paHash(ty + k, tx) * 20, 1.6 + r * 1.6); }
      if (tile(tx, ty - 1) !== 1) {
        c.fillStyle = th.grass;
        paRR(c, x - 0.5, y - 2, T + 1, 11, 4); c.fill();
        c.fillStyle = th.grass2;
        for (let k = 0; k < 4; k++) paCirc(c, x + 4 + k * 8, y + 1, 2.6);
        if (paHash(tx, ty * 3) > 0.72) {                 // a little flower
          const fx = x + 8 + paHash(ty, tx) * 16;
          c.strokeStyle = "#3e9b44"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(fx, y - 1); c.lineTo(fx, y - 6); c.stroke();
          c.fillStyle = ["#ff8fb3", "#fff38f", "#ffffff", "#b9a2ff"][Math.floor(paHash(tx * 5, ty) * 4)];
          for (let p = 0; p < 5; p++) paCirc(c, fx + Math.cos(p * 1.26) * 2.2, y - 7 + Math.sin(p * 1.26) * 2.2, 1.5);
          c.fillStyle = "#ffcf4a"; paCirc(c, fx, y - 7, 1.1);
        }
      }
      if (tx > 0 && tile(tx - 1, ty) !== 1) { c.fillStyle = "rgba(0,0,0,.08)"; c.fillRect(x, y + 8, 3, T - 8); }
      if (tx < lvl.W - 1 && tile(tx + 1, ty) !== 1) { c.fillStyle = "rgba(255,255,255,.1)"; c.fillRect(x + T - 3, y + 8, 3, T - 8); }
    } else if (v === 2) {
      c.fillStyle = "#b9824f"; paRR(c, x, y, T, 10, 3); c.fill();
      c.fillStyle = "#9a6638"; c.fillRect(x, y + 7, T, 3);
      c.fillStyle = "#d9a36d"; c.fillRect(x + 2, y + 2, T - 4, 2);
      c.fillStyle = "#7d4f2b"; paCirc(c, x + 5, y + 5, 1.2); paCirc(c, x + T - 5, y + 5, 1.2);
    } else if (v === 3) {
      for (let k = 0; k < 4; k++) {
        const sx = x + k * 8;
        c.fillStyle = "#c9d1dc";
        c.beginPath(); c.moveTo(sx, y + T); c.lineTo(sx + 4, y + 15); c.lineTo(sx + 8, y + T); c.fill();
        c.fillStyle = "#eef3fa";
        c.beginPath(); c.moveTo(sx + 4, y + 15); c.lineTo(sx + 5.5, y + T); c.lineTo(sx + 4, y + T); c.fill();
      }
    }
  }
  return cv;
}

function paDrawSky(c, w, h, st, camX, camY) {
  const th = PA_THEMES[st.core.lvl.theme] || PA_THEMES[0], t = st.anim, night = st.core.lvl.theme === 7;
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  if (night) {                                      // festival night: stars
    c.fillStyle = "rgba(255,255,255,.8)";
    for (let i = 0; i < 70; i++) {
      const x = ((paHash(i, 3) * w * 1.5 - camX * 0.05) % w + w) % w, y = paHash(i, 9) * h * 0.6;
      c.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.3 + i));
      paCirc(c, x, y, paHash(i, 1) * 1.4 + 0.4);
    }
    c.globalAlpha = 1;
  } else {                                          // sun and clouds
    c.fillStyle = "rgba(255,250,220,.75)"; paCirc(c, w * 0.82, h * 0.16, Math.min(w, h) * 0.06);
    const span = w + 300;
    for (let i = 0; i < 6; i++) {
      const sp = 0.08 + paHash(i, 4) * 0.08;
      const x = (((paHash(i, 2) * span) - camX * sp + t * 8 * (1 + i % 3)) % span + span) % span - 150;
      const y = h * (0.08 + paHash(i, 7) * 0.32), s = 0.7 + paHash(i, 5) * 0.8;
      c.fillStyle = "rgba(255,255,255,.85)";
      paEll(c, x, y, 34 * s, 12 * s); paEll(c, x - 18 * s, y + 3 * s, 20 * s, 10 * s); paEll(c, x + 20 * s, y + 4 * s, 22 * s, 9 * s);
      paCirc(c, x - 4 * s, y - 8 * s, 14 * s);
    }
  }
  for (let layer = 0; layer < 2; layer++) {         // rolling hills
    const sp = layer ? 0.35 : 0.18, base = h * (layer ? 0.8 : 0.7);
    c.fillStyle = th.hill[layer];
    c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w + 20; x += 20) {
      const wx = x + camX * sp;
      c.lineTo(x, base - 34 * Math.sin(wx * 0.006 + layer * 2) - 18 * Math.sin(wx * 0.017 + layer));
    }
    c.lineTo(w, h); c.closePath(); c.fill();
  }
  if (night) {                                      // lanterns
    for (let i = 0; i < 9; i++) {
      const span = w + 200, x = ((i * 190 - camX * 0.4) % span + span) % span - 100, y = h * 0.3 + Math.sin(t + i) * 6;
      c.fillStyle = "rgba(255,180,90,.25)"; paCirc(c, x, y, 16);
      c.fillStyle = ["#ff7b6b", "#ffcf5c", "#7fd3ff"][i % 3]; paRR(c, x - 6, y - 8, 12, 16, 5); c.fill();
    }
  }
}

const PA_GATE_COL = ["#a78bfa", "#f472b6", "#34d399", "#fbbf24", "#60a5fa", "#fb7185", "#2dd4bf", "#f59e0b"];

function paFloorBelow(lvl, x, y0) {
  const tx = Math.floor(x / PA_T);
  for (let ty = Math.max(0, Math.floor(y0 / PA_T)); ty < lvl.H; ty++) if (paTile(lvl, tx, ty) === 1) return ty * PA_T;
  return lvl.ph;
}

function paLabel(c, text, x, y, bg = "rgba(20,20,40,.6)") {
  c.font = "bold 11px system-ui, sans-serif"; c.textAlign = "center";
  const w = c.measureText(text).width + 12;
  c.fillStyle = bg; paRR(c, x - w / 2, y - 11, w, 15, 7.5); c.fill();
  c.fillStyle = "#fff"; c.fillText(text, x, y);
}

function paDrawWorld(c, st, me) {
  const core = st.core, lvl = core.lvl, w = core.w, t = st.anim, N = w.nbody, M = core.movers();
  // calm zones
  for (const z of lvl.calm) {
    const fy = paFloorBelow(lvl, (z.x0 + z.x1) / 2, 0);
    c.fillStyle = "rgba(170,215,255,.2)";
    paRR(c, z.x0, fy - 4, z.x1 - z.x0, 7, 3.5); c.fill();
    c.strokeStyle = "rgba(130,190,255,.55)"; c.lineWidth = 1.2;
    for (let x = z.x0 + 14; x < z.x1 - 8; x += 26) {
      const yy = fy - 9 - Math.sin(t * 2 + x) * 2;
      c.beginPath(); c.arc(x, yy, 3, 0, Math.PI * 1.5); c.stroke();
    }
  }
  // signs
  for (const s of lvl.signs) {
    c.fillStyle = "#8a5a35"; c.fillRect(s.x - 2, s.y - 22, 4, 22);
    c.fillStyle = "#d9a36d"; paRR(c, s.x - 13, s.y - 33, 26, 15, 3); c.fill();
    c.fillStyle = "#8a5a35"; c.font = "bold 11px system-ui, sans-serif"; c.textAlign = "center"; c.fillText("?", s.x, s.y - 21.5);
  }
  // flags
  for (const f of lvl.flags) {
    const got = me && me.cpx >= f.x;
    c.fillStyle = "#7d6b5d"; c.fillRect(f.x - 1.5, f.y - 40, 3, 40);
    c.fillStyle = got ? "#ffcf4a" : "#e2e8f0";
    c.beginPath(); c.moveTo(f.x + 1.5, f.y - 40); c.lineTo(f.x + 20 + Math.sin(t * 5) * 2, f.y - 34); c.lineTo(f.x + 1.5, f.y - 28); c.fill();
  }
  // plates
  lvl.plates.forEach((p, i) => {
    const need = p.need(N, M), wgt = core.plateW[i] || 0, latched = p.latch && paBit(w.gates, PA_LATCH + p.id);
    const down = latched || wgt >= need;
    const col = p.opens >= 0 ? PA_GATE_COL[p.opens % 8] : "#94a3b8";
    c.fillStyle = "#5b5f6b"; paRR(c, p.x - 2, p.y - 4, p.w + 4, 5, 2); c.fill();
    c.fillStyle = col; paRR(c, p.x + 2, p.y - (down ? 5 : 9), p.w - 4, 6, 3); c.fill();
    c.fillStyle = "rgba(255,255,255,.45)"; c.fillRect(p.x + 5, p.y - (down ? 4 : 8), p.w - 10, 1.5);
    paLabel(c, latched ? "★ done" : (p.latch ? "★ " : "") + `${Math.min(wgt, need)}/${need}`, p.x + p.w / 2, p.y - 16);
  });
  // gates (bars slide up)
  lvl.gates.forEach((g, i) => {
    const hh = g.h * (1 - w.gateF[i]);
    c.fillStyle = "#4b4f5c"; c.fillRect(g.x - 2, g.y - 3, g.w + 4, 5);
    if (hh > 1) {
      c.fillStyle = "#6b7080"; c.fillRect(g.x, g.y, g.w, hh);
      c.fillStyle = "#858a9a";
      for (let x = g.x + 3; x < g.x + g.w - 2; x += 6) c.fillRect(x, g.y, 3, hh);
      c.fillStyle = PA_GATE_COL[g.id % 8]; paCirc(c, g.x + g.w / 2, g.y + Math.max(6, Math.min(hh - 8, 18)), 4.5);
    }
  });
  // bridges
  lvl.bridges.forEach((b, i) => {
    const f = w.bridgeF[i];
    if (f > 0.02) {
      c.globalAlpha = f;
      c.fillStyle = "#c08a55"; paRR(c, b.x, b.y, b.w, b.h, 4); c.fill();
      c.fillStyle = "#9a6638"; for (let x = b.x + 14; x < b.x + b.w; x += 16) c.fillRect(x, b.y + 1, 2, b.h - 2);
      c.globalAlpha = 1;
    }
    if (f < 0.98) {
      c.strokeStyle = PA_GATE_COL[b.id % 8]; c.setLineDash([6, 6]); c.lineWidth = 2;
      c.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2); c.setLineDash([]);
    }
  });
  // towers
  lvl.towers.forEach((tw, i) => {
    const h = w.towerH[i];
    if (h < 1) return;
    const x = tw.x, y = tw.bottom - h;
    if (tw.sink) {
      c.fillStyle = "#c9785a"; c.fillRect(x, y, tw.w, h);
      c.fillStyle = "#b0634a";
      for (let r = 0; r * 16 < h; r++) {
        const by = tw.bottom - (r + 1) * 16;
        for (let k = -1; k * 32 < tw.w; k++) {
          const bx0 = x + k * 32 + (r % 2) * 16, bx1 = Math.min(x + tw.w, bx0 + 30), bxa = Math.max(x, bx0 + 1);
          const top = Math.max(y, by + 1);
          if (bx1 > bxa && by + 15 > top) c.fillRect(bxa, top, bx1 - bxa, by + 15 - top);
        }
      }
      c.fillStyle = "rgba(255,255,255,.18)"; c.fillRect(x, y, 3, h);
      c.fillStyle = "#ffcf4a"; c.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 4 : 9; c.lineTo(x + tw.w / 2 + Math.cos(a) * r, y - 9 + Math.sin(a) * r); }
      c.fill();
      if (h > 20) { c.font = "bold 12px system-ui, sans-serif"; c.textAlign = "center"; c.fillStyle = "#fff"; c.fillText(`×${Math.round(tw.hf(N))}`, x + tw.w / 2, y + 16); }
    } else {
      const th = PA_THEMES[lvl.theme];
      c.fillStyle = th.dirt; c.fillRect(x, y, tw.w, h);
      c.fillStyle = th.dirt2; for (let k = 0; k < h / 12; k++) paCirc(c, x + 6 + paHash(i, k) * (tw.w - 12), y + 8 + k * 12, 2);
      c.fillStyle = th.grass; paRR(c, x - 1, y - 2, tw.w + 2, 10, 4); c.fill();
    }
  });
  // element gates
  lvl.egates.forEach((g, i) => {
    const f = w.egateF[i], hh = g.h * (1 - f);
    const C = PA_CHARS[g.elem];
    const x = g.x, y = g.y + g.h - hh, cx = g.x + g.w / 2;
    if (hh > 1) {
      c.save(); c.beginPath(); c.rect(x - 8, y, g.w + 16, hh); c.clip();
      if (g.elem === 0) {                           // flame wall (water douses it)
        for (let k = 0; k < 6; k++) {
          const fy = g.y + g.h - (k + 1) * g.h / 6, fl = Math.sin(t * 9 + k) * 3;
          c.fillStyle = k % 2 ? "#ff7a3d" : "#ffb03a";
          c.beginPath(); c.moveTo(x, fy + g.h / 6); c.quadraticCurveTo(cx + fl, fy - 10, x + g.w, fy + g.h / 6); c.fill();
          c.fillStyle = "#ffe08a"; paEll(c, cx + fl * 0.5, fy + g.h / 10, 5, 8);
        }
      } else if (g.elem === 1) {                    // boulders (earth rolls them away)
        for (let k = 0; k < 3; k++) { c.fillStyle = k % 2 ? "#8b8f99" : "#a0a5ae"; paCirc(c, cx + (k % 2 ? 3 : -3), g.y + g.h - 16 - k * 30, 16); c.fillStyle = "#7a7e88"; paCirc(c, cx - 4, g.y + g.h - 20 - k * 30, 3); }
      } else if (g.elem === 2) {                    // vine wall (fire burns it)
        c.fillStyle = "#3f8f3b"; c.fillRect(x + 4, g.y, g.w - 8, g.h);
        c.fillStyle = "#6fd36a";
        for (let k = 0; k < 9; k++) paEll(c, cx + (k % 2 ? 8 : -8), g.y + 8 + k * 10, 6, 3, k % 2 ? 0.6 : -0.6);
      } else {                                      // pinwheel door (air spins it open)
        c.fillStyle = "#b9824f"; paRR(c, x, g.y, g.w, g.h, 6); c.fill();
        c.fillStyle = "#9a6638"; for (let yy = g.y + 10; yy < g.y + g.h; yy += 14) c.fillRect(x + 2, yy, g.w - 4, 2);
        c.save(); c.translate(cx, g.y + g.h / 2); c.rotate(t * 1.5);
        for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.fillStyle = ["#ff8fb3", "#8fd0ff", "#ffe08a", "#a7f3a0"][k]; c.beginPath(); c.moveTo(0, 0); c.lineTo(12, -2); c.lineTo(0, -12); c.fill(); }
        c.restore();
      }
      c.restore();
    }
    if (f < 0.99) {                                 // which pal opens it
      c.fillStyle = "rgba(255,255,255,.92)"; paCirc(c, cx, g.y - 17, 12);
      c.strokeStyle = C.color; c.lineWidth = 2.5; c.beginPath(); c.arc(cx, g.y - 17, 12, 0, 6.283); c.stroke();
      c.save(); c.translate(cx, g.y - 4); c.scale(0.5, 0.5); paDrawPal(c, 0, 0, g.elem, { t, happy: true }); c.restore();
    }
  });
  // lifts
  const bodies = paBodies(core);
  for (const l of w.lifts) {
    const d = paLiftDef(core, l.id);
    c.strokeStyle = "#7d6b5d"; c.lineWidth = 2;
    c.beginPath(); c.moveTo(l.x + 6, d.yt - 40); c.lineTo(l.x + 6, l.y); c.moveTo(l.x + d.w - 6, d.yt - 40); c.lineTo(l.x + d.w - 6, l.y); c.stroke();
    c.fillStyle = "#c08a55"; paRR(c, l.x, l.y, d.w, 14, 4); c.fill();
    c.fillStyle = "#8d5d38"; c.fillRect(l.x, l.y + 12, d.w, d.h - 12);
    c.fillStyle = "#ffcf4a"; c.fillRect(l.x + 4, l.y + 3, d.w - 8, 2);
    const n = paWeightOn(bodies, l.x, d.w, l.y, 4), need = d.need(N, M);
    paLabel(c, `▲ ${Math.min(n, need)}/${need}`, l.x + d.w / 2, l.y + 27);
  }
  // crates
  for (const cr of w.crates) {
    const d = paCrateDef(core, cr.id), need = Math.max(1, d.need(N, M));
    c.fillStyle = "#c98f55"; paRR(c, cr.x, cr.y, d.w, d.h, 4); c.fill();
    c.strokeStyle = "#8d5d38"; c.lineWidth = 3;
    c.strokeRect(cr.x + 3, cr.y + 3, d.w - 6, d.h - 6);
    c.beginPath(); c.moveTo(cr.x + 5, cr.y + 5); c.lineTo(cr.x + d.w - 5, cr.y + d.h - 5); c.stroke();
    if (need > 1) {
      c.fillStyle = "rgba(255,255,255,.92)"; paCirc(c, cr.x + d.w / 2, cr.y + d.h / 2, 10);
      c.fillStyle = "#8d5d38"; c.font = "bold 12px system-ui, sans-serif"; c.textAlign = "center";
      c.fillText(String(need), cr.x + d.w / 2, cr.y + d.h / 2 + 4.5);
    }
  }
  // temporary ice / pillars
  for (const tp of w.temps) {
    const left = tp.until - core.time;
    c.globalAlpha = left < 1 ? 0.4 + 0.6 * Math.abs(Math.sin(left * 12)) : 1;
    if (tp.kind === "ice") {
      c.fillStyle = "rgba(170,225,255,.92)"; paRR(c, tp.x, tp.y, tp.w, tp.h, 5); c.fill();
      c.fillStyle = "rgba(255,255,255,.85)"; c.fillRect(tp.x + 6, tp.y + 2, tp.w - 20, 2);
    } else if (tp.h > 1) {
      c.fillStyle = "#9aa0a8"; paRR(c, tp.x, tp.y, tp.w, tp.h, 4); c.fill();
      c.fillStyle = "#7d838c"; for (let yy = tp.y + 10; yy < tp.y + tp.h; yy += 14) c.fillRect(tp.x + 3, yy, tp.w - 6, 2);
    }
    c.globalAlpha = 1;
  }
  // door
  const dr = lvl.door, open = w.flags & 1;
  c.fillStyle = "#7a4a2b"; paRR(c, dr.x - 5, dr.y - 6, dr.w + 10, dr.h + 6, 18); c.fill();
  if (open) {
    c.fillStyle = "rgba(255,240,180,.25)"; paCirc(c, dr.x + dr.w / 2, dr.y + dr.h / 2, 40 + Math.sin(t * 3) * 4);
    const gl = c.createLinearGradient(0, dr.y, 0, dr.y + dr.h);
    gl.addColorStop(0, "#fff7c2"); gl.addColorStop(1, "#ffc861");
    c.fillStyle = gl; paRR(c, dr.x, dr.y, dr.w, dr.h, 15); c.fill();
  } else {
    c.fillStyle = "#b9824f"; paRR(c, dr.x, dr.y, dr.w, dr.h, 15); c.fill();
    c.fillStyle = "#9a6638"; c.fillRect(dr.x + dr.w / 2 - 1, dr.y + 4, 2, dr.h - 4);
    c.fillStyle = "#ffcf4a"; paRR(c, dr.x + dr.w / 2 - 7, dr.y + 24, 14, 11, 3); c.fill();
    c.strokeStyle = "#ffcf4a"; c.lineWidth = 2.5; c.beginPath(); c.arc(dr.x + dr.w / 2, dr.y + 24, 5, Math.PI, 0); c.stroke();
  }
  if (open) {
    const total = core.bodiesActive(), inside = core.heroes.filter((h) => h.present && core.isActive(h) && h.inDoor).length;
    paLabel(c, `${inside}/${total} in`, dr.x + dr.w / 2, dr.y - 14);
  }
  // key (lying free)
  const k = w.key;
  if (k.h === PA_NOKEY && !(w.flags & 2)) paDrawKey(c, k.x, k.y + Math.sin(t * 3) * 2.5, t);
}

function paDrawKey(c, x, y, t) {
  c.save(); c.translate(x, y); c.rotate(Math.sin(t * 2) * 0.12);
  c.fillStyle = "rgba(255,220,90,.3)"; paCirc(c, 0, 0, 13);
  c.fillStyle = "#ffcf3a"; c.strokeStyle = "#c98f10"; c.lineWidth = 1.2;
  c.beginPath(); c.arc(-5, 0, 5.5, 0, 6.283); c.fill(); c.stroke();
  c.fillStyle = "#fff3b0"; paCirc(c, -5, 0, 2.2);
  c.fillStyle = "#ffcf3a"; c.fillRect(0, -1.6, 11, 3.2); c.fillRect(7, 1.4, 2.4, 3.4); c.fillRect(10, 1.4, 2, 2.6);
  c.fillStyle = "#fff"; c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 6); paCirc(c, 4, -5, 1.3);
  c.restore();
}

// ---------------------------------------------------------------- particles and sounds
function paFx(st, kind, a = {}) {
  const P = st.parts;
  const add = (n, f) => { for (let i = 0; i < n; i++) P.push(f(i)); if (P.length > 400) P.splice(0, P.length - 400); };
  const R = Math.random, local = a.local !== false;
  if (a.x === undefined && kind !== "gate") return;
  if (kind === "jump" || kind === "land") {
    add(kind === "land" ? 7 : 4, () => ({ x: a.x + (R() - 0.5) * 16, y: a.y - 1, vx: (R() - 0.5) * 70, vy: -R() * 40, life: 0.4, max: 0.4, col: "rgba(255,255,255,.85)", r: 2.5 + R() * 2 }));
    if (local) paSfx(kind === "jump" ? "paJump" : "paLand", { gap: 0.06 });
  } else if (kind === "power") {
    const ch = a.char;
    const cols = [["#bfe6ff", "#7cc4ff"], ["#a0a5ae", "#8b6b4e"], ["#ffcf4a", "#ff7a3d"], ["#ffffff", "#bfe6ff"]][ch] || ["#fff", "#fff"];
    add(ch === 2 ? 16 : 12, (i) => ({ x: a.x + (R() - 0.5) * 18, y: a.y + (R() - 0.5) * 14, vx: (R() - 0.5) * 120 + (ch === 2 ? (a.facing || 1) * 90 : 0),
      vy: ch === 3 ? 40 + R() * 40 : -R() * 120, life: 0.5 + R() * 0.3, max: 0.8, col: cols[i % 2], r: 2 + R() * 3, g: ch === 1 ? 500 : ch === 3 ? -40 : 80 }));
    paSfx("paPower" + ch, { gap: 0.05 });
  } else if (kind === "fizzle") {
    add(6, () => ({ x: a.x + (R() - 0.5) * 14, y: a.y - 18, vx: (R() - 0.5) * 30, vy: -20 - R() * 30, life: 0.5, max: 0.5, col: "rgba(170,215,255,.8)", r: 3 }));
    paSfx("paFizzle", { gap: 0.2 });
    PALS.toast("Calm zone: powers rest here. Build a pal tower!");
  } else if (kind === "key" || kind === "unlock" || kind === "rune" || kind === "sink") {
    add(kind === "unlock" ? 36 : 18, (i) => ({ x: a.x, y: a.y - 16, vx: Math.cos(i) * (60 + R() * 120), vy: Math.sin(i) * (60 + R() * 120) - 60, life: 0.9, max: 0.9,
      col: ["#ffcf4a", "#ff8fb3", "#8fd0ff", "#a7f3a0", "#ffffff"][i % 5], r: 2.5 + R() * 2, g: 260, star: true }));
    paSfx(kind === "key" ? "paKey" : kind === "unlock" ? "paUnlock" : "paGate", { gap: 0.15 });
  } else if (kind === "fall") {
    add(14, (i) => ({ x: a.x, y: a.y - 14, vx: Math.cos(i * 0.45) * 90, vy: Math.sin(i * 0.45) * 90, life: 0.6, max: 0.6, col: "#ffffff", r: 4 }));
    if (local) paSfx("paFall");
  } else if (kind === "door") {
    add(10, (i) => ({ x: a.x, y: a.y - 16, vx: Math.cos(i * 0.63) * 50, vy: Math.sin(i * 0.63) * 50, life: 0.6, max: 0.6, col: "#fff3b0", r: 2.5, star: true }));
    if (local) paSfx("paDoor");
  } else if (kind === "flag") {
    if (local) paSfx("paKey", { gap: 0.5 });
  } else if (kind === "gate") {
    paSfx("paGate", { gap: 0.25 });
  } else if (kind === "thud") {
    add(8, () => ({ x: a.x + (R() - 0.5) * 30, y: a.y, vx: (R() - 0.5) * 80, vy: -R() * 50, life: 0.5, max: 0.5, col: "rgba(200,170,130,.8)", r: 3 }));
  }
}

function paDrawParts(c, st, dt) {
  const P = st.parts;
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i];
    p.life -= dt;
    if (p.life <= 0) { P.splice(i, 1); continue; }
    p.vy += (p.g ?? 120) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    c.globalAlpha = Math.max(0, p.life / p.max);
    c.fillStyle = p.col;
    if (p.star) {
      c.beginPath();
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? p.r * 0.45 : p.r * 1.4; c.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); }
      c.fill();
    } else paCirc(c, p.x, p.y, p.r);
  }
  c.globalAlpha = 1;
}

// ---------------------------------------------------------------- mount
const PA_GOAL_KEY = "Find the key ★ and bring it to the door";
PALS.show = function (room, box) {
  const rnd = room.n || 1;
  const spec = !!room.spectator;
  const old = PALS.state;
  if (old && old.rid === room.r && old.spec === spec && old.round === rnd && old.box === box && old.box.contains(old.cv)) {
    PALS.updateRoomMeta(room);
    return;
  }
  PALS.unmount();
  const players = room.players || [];
  const level = Math.max(0, Math.min(PA_LEVELS.length - 1, (room.biome ?? room.o?.level ?? room.level ?? 0) | 0));
  const chars = room.o?.chars || room.chars || {};
  const meSeat = spec ? null : room.me_seat ?? null;
  const isHost = !spec && room.h === GC.me();
  const core = paNewState({ level, players, chars, meSeat, host: isHost, spec });
  const st = {
    rid: room.r, round: rnd, spec, room, box, core, isHost, meSeat, players, level, hostAddr: room.h,
    names: room.names || {}, parts: [], anim: 0, lastFrame: performance.now(), lastPost: 0, lastHud: 0,
    cam: { x: 0, y: 0, s: 1, init: false }, results: null, finSent: false, fin: null, falls: {}, lastT: 0,
    specT: 0, clockTimer: 0, signText: "", countLast: null, tileCv: null, raf: 0, dom: {}, toastT: 0,
  };
  core.fx = (kind, a) => paFx(st, kind, a ? { ...a } : {});
  PALS.state = st;
  const lvl = core.lvl;
  box.innerHTML = `<div class="pals-room${spec ? " is-spec" : ""}">
    <canvas class="pa-world"></canvas>
    ${GC.bar(
      `${spec ? '<span class="spec-badge">Spectator</span>' : ""}Element Pals · ${level + 1}. ${esc(lvl.name)}`,
      `${isHost ? `<button type="button" class="gc-ghost pa-levels" data-pa="levels" title="Restart or pick another level">Levels</button>` : ""}
       <button type="button" class="gc-ghost" data-act="${spec ? "unwatch" : "leave"}" data-r="${esc(room.r)}">${spec ? "Leave" : "Leave game"}</button>`,
      true,
    )}
    <div class="pa-hud">
      <div class="pa-tl"><div class="pa-card"><b>${level + 1}. ${esc(lvl.name)}</b><span id="paGoal">${esc(PA_GOAL_KEY)}</span></div></div>
      <div class="pa-tc"><div class="pa-time" id="paTime">0:00</div></div>
      <div class="pa-tr" id="paTeam"></div>
      <div class="pa-me" id="paMe" ${spec ? "hidden" : ""}></div>
      <div class="pa-sign" id="paSign" hidden></div>
      <div class="pa-count" id="paCount" hidden></div>
      <div class="pa-toast" id="paToast" hidden></div>
      <div class="pa-help">${spec ? "Watching the team" : `<kbd>←</kbd><kbd>→</kbd> walk · <kbd>Space</kbd> jump · <kbd>E</kbd> power · <kbd>W</kbd> door${core.solo ? " · <kbd>Q</kbd> swap hero" : ""} · <kbd>R</kbd> back to flag · <kbd>1</kbd>-<kbd>3</kbd> emotes`}</div>
    </div>
    ${spec ? "" : `<div class="pa-touch" id="paTouch">
      <div class="pa-pad"><button type="button" data-t="left" aria-label="Left">◀</button><button type="button" data-t="right" aria-label="Right">▶</button></div>
      <div class="pa-pad small">${core.solo ? '<button type="button" data-t="swap" aria-label="Swap hero">⇄</button>' : ""}<button type="button" data-t="respawn" aria-label="Back to flag">⟲</button><button type="button" data-t="up" aria-label="Door">🚪</button></div>
      <div class="pa-pad"><button type="button" data-t="power" class="pw" aria-label="Power">✦</button><button type="button" data-t="jump" class="jp" aria-label="Jump">⤒</button></div>
    </div>`}
    <div class="pa-modal" id="paModal" hidden></div>
  </div>`;
  const q = (s) => box.querySelector(s);
  st.cv = q("canvas.pa-world");
  st.ctx = st.cv.getContext("2d");
  st.dom = { goal: q("#paGoal"), time: q("#paTime"), team: q("#paTeam"), me: q("#paMe"), sign: q("#paSign"),
    count: q("#paCount"), toast: q("#paToast"), modal: q("#paModal"), touch: q("#paTouch") };
  st.tileCv = paTileCanvas(lvl);
  GC.wire(box);
  const lv = q('[data-pa="levels"]');
  if (lv) lv.onclick = () => PALS.levelPicker(true);
  // resume: my hero (page reload) and the last world we heard
  if (!spec && room.state === "playing" && room.mine) paResume(st, room.mine);
  if (room.world) PALS.applyWorld(room.world, true);
  for (const p of room.last_pals || []) PALS.onEvent("pals", { r: room.r, ...p });
  PALS.updateRoomMeta(room);
  paWireTouch(st);
  window.addEventListener("resize", paOnResize);
  window.addEventListener("blur", paOnBlur);
  if (!spec) { GC.syncClock(st.rid); st.clockTimer = setInterval(() => GC.syncClock(st.rid), 4000); }
  const loop = (now) => {
    if (PALS.state !== st) return;
    st.raf = requestAnimationFrame(loop);
    try { paFrame(st, now); } catch (e) { console.error("pals frame", e); }
  };
  st.raf = requestAnimationFrame(loop);
};

function paResume(st, m) {
  const me = st.core.heroes.find((h) => h.local && !h.buddy), bud = st.core.heroes.find((h) => h.local && h.buddy);
  if (me && typeof m.x === "number" && typeof m.y === "number") { me.x = m.x; me.y = m.y; me.cpx = Math.max(me.cpx, Math.min(m.x, me.cpx + 9999)); }
  if (bud && typeof m.bx === "number" && typeof m.by === "number" && (m.bflags & 1)) { bud.x = m.bx; bud.y = m.by; }
  if (me) { me.tx = me.x; me.ty = me.y; }
}

PALS.updateRoomMeta = function (room) {
  const st = PALS.state;
  if (!st) return;
  st.room = room;
  st.names = room.names || st.names;
  if (!st.spec) {
    const host = room.h === GC.me();
    if (host && !st.isHost) {                            // this page runs the world now
      if (room.h !== st.hostAddr) {                      // (the host left: we took over from its last sync)
        for (const c of st.core.w.crates) { c.x = c.tx; c.y = c.ty; c.vx = c.vy = 0; }
        for (const l of st.core.w.lifts) l.y = l.ty;
        PALS.toast("You host the world now");
      }
    }
    st.hostAddr = room.h;
    st.isHost = host; st.core.isHost = host;
    const lv = st.box.querySelector('[data-pa="levels"]');
    if (lv) lv.hidden = !host;
    else if (host) {
      const bar = st.box.querySelector(".gc-bar .gc-title");
      if (bar) {
        bar.insertAdjacentHTML("afterend", `<button type="button" class="gc-ghost pa-levels" data-pa="levels">Levels</button>`);
        st.box.querySelector('[data-pa="levels"]').onclick = () => PALS.levelPicker(true);
      }
    }
    if (room.t0 !== null && room.t0 !== undefined) st.t0 = room.t0;
    // who is still in the game (left / went off the air: their pals step aside)
    if (room.st) {
      const seats = st.players.map((a, s) => [a, s]).filter(([a]) => ["joined", "away"].includes(room.st[a] ?? room.st[String(a)])).map(([, s]) => s);
      if (st.meSeat !== null && !seats.includes(st.meSeat)) seats.push(st.meSeat);
      const same = seats.length === st.core.active.size && seats.every((s) => st.core.active.has(s));
      if (!same) {
        paSetActive(st.core, seats);
        for (const h of st.core.heroes) if (!st.core.isActive(h) && !h.local) h.present = false;
      }
    }
  } else if (room.t0 !== null && room.t0 !== undefined) st.t0 = room.t0;
  if (room.results && !st.results) PALS.showResults(room.results);
};

PALS.unmount = function () {
  const st = PALS.state;
  if (!st) return;
  cancelAnimationFrame(st.raf);
  clearInterval(st.clockTimer);
  window.removeEventListener("resize", paOnResize);
  window.removeEventListener("blur", paOnBlur);
  PALS.keys.clear(); PALS.pressed.clear(); PALS.touch = {};
  PALS.state = null;
};

function paOnResize() { /* the canvas is sized every frame */ }
function paOnBlur() {
  PALS.keys.clear();
  PALS.pressed.clear();
  PALS.touch = {};
  PALS.state?.dom.touch?.querySelectorAll(".on").forEach(b => b.classList.remove("on"));
}
PALS.clearInputs = paOnBlur;
PALS.syncTouchOverlay = function () {
  const st = PALS.state;
  if (st?.dom.touch) st.dom.touch.hidden = !!(st.spec || st.results || GCCHAT.open || S.dashOpen);
};

function paWireTouch(st) {
  const pad = st.dom.touch;
  if (!pad) return;
  pad.querySelectorAll("[data-t]").forEach((b) => {
    const t = b.dataset.t;
    const down = (e) => {
      e.preventDefault();
      try { b.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      PALS.touch[t] = true; PALS.pressed.add(t); b.classList.add("on");
    };
    const up = (e) => { e.preventDefault(); PALS.touch[t] = false; b.classList.remove("on"); };
    b.addEventListener("pointerdown", down);
    b.addEventListener("pointerup", up);
    b.addEventListener("pointercancel", up);
    b.addEventListener("lostpointercapture", up);
    b.addEventListener("contextmenu", (e) => e.preventDefault());
  });
}

PALS.onKey = function (e) {
  const st = PALS.state;
  if (!st || st.spec) return false;
  const act = PA_KEYS[e.code];
  if (!act) return false;
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  // Space / Enter on a focused button (Levels, Leave) would also press it: the game gets the key
  if (e.target && e.target.tagName === "BUTTON" && st.box.contains(e.target) && !e.target.closest(".pa-modal")) e.target.blur();
  if (!e.repeat) PALS.pressed.add(act);
  PALS.keys.add(act);
  return true;
};
if (typeof window !== "undefined") {
  window.addEventListener("keyup", (e) => { const a = PA_KEYS[e.code]; if (a) PALS.keys.delete(a); });
}

PALS.toast = function (msg) {
  const st = PALS.state;
  if (!st || !st.dom.toast) return;
  if (st.lastToast === msg && st.toastT > 0) return;
  st.lastToast = msg;
  st.dom.toast.textContent = msg;
  st.dom.toast.hidden = false;
  st.toastT = 2.6;
};

// ---------------------------------------------------------------- the frame
const paControlled = (st) => st.core.heroes.find((h) => h.local && h.controlled) || null;

// game clock (s since the go): the host's clock for players, the newest packet for spectators
function paClock(st) {
  if (st.spec) return st.specT;
  if (st.t0 === undefined || st.t0 === null || !GC.clocks[st.rid] || GC.clocks[st.rid].off === null) return null;
  return GC.now(st.rid) - st.t0;
}

function paFrame(st, now) {
  const dt = Math.min(0.05, Math.max(0, (now - st.lastFrame) / 1000));
  st.lastFrame = now;
  st.anim += dt;
  const core = st.core;
  const tg = paClock(st);
  if (st.spec) st.specT += dt;
  const running = st.spec ? true : tg !== null && tg >= 0;
  // remote heroes: glide toward the last state heard (a little prediction)
  const nowS = now / 1000;
  for (const h of core.heroes) {
    if (h.local) continue;
    const age = h.rxAt < 0 ? 0 : Math.min(0.15, nowS - h.rxAt);
    const tx = h.tx + h.tvx * age, ty = h.ty + h.tvy * age;
    const x0 = h.x, y0 = h.y;
    if (Math.abs(tx - h.x) > 160 || Math.abs(ty - h.y) > 160) { h.x = tx; h.y = ty; }
    else { const k = Math.min(1, dt * 14); h.x += (tx - h.x) * k; h.y += (ty - h.y) * k; }
    h.dx = h.x - x0; h.dy = h.y - y0;
    h.walkT += Math.abs(h.tvx) * dt * 0.09;
    h.squash *= Math.pow(0.002, dt);
  }
  // shared objects seen from a guest page: glide toward the host's world sync
  if (!core.isHost) {
    for (const c of core.w.crates) {
      const x0 = c.x, y0 = c.y;
      if (Math.abs(c.tx - c.x) > 96 || Math.abs(c.ty - c.y) > 96) { c.x = c.tx; c.y = c.ty; }
      else { const k = Math.min(1, dt * 10); c.x += (c.tx - c.x) * k + (c.vx || 0) * dt * 0.5; c.y += (c.ty - c.y) * k; }
      c.dx = c.x - x0; c.dy = c.y - y0;
    }
    for (const l of core.w.lifts) {
      const y0 = l.y, d = l.ty - l.y;
      l.y = Math.abs(d) > 80 ? l.ty : l.y + Math.sign(d) * Math.min(Math.abs(d), Math.max(PA_LIFT_DOWN, Math.abs(d) * 6) * dt);
      l.dy = l.y - y0; l.dx = 0;
    }
  }
  // inputs
  const inputs = new Map();
  const ctl = paControlled(st);
  const P = PALS.pressed, K = PALS.keys, T = PALS.touch;
  const blocked = !running || !!st.results || (typeof GCCHAT !== "undefined" && GCCHAT.open && document.activeElement?.closest?.("#gcChat"));
  if (ctl && !blocked) {
    const held = (a) => K.has(a) || !!T[a];
    const dir = (held("right") ? 1 : 0) - (held("left") ? 1 : 0);
    const atDoor = (core.w.flags & 1) && (ctl.inDoor || paOverlap(paHeroRect(ctl), core.lvl.door));
    const upP = P.has("up");
    const inp = {
      dir,
      jump: held("jump") || (!atDoor && held("up")),
      jumpPressed: P.has("jump") || (!atDoor && upP),
      power: P.has("power"),
      door: atDoor && (upP || P.has("down")),
    };
    inputs.set(ctl, inp);
    if (P.has("swap") && core.solo) {
      const other = core.heroes.find((h) => h.local && h !== ctl);
      if (other) {
        ctl.controlled = false; other.controlled = true;
        core.emit({ k: "swap", x: other.x, y: other.y, v1: other.buddy ? 1 : 0 });
        paFx(st, "door", { x: other.x, y: other.y, local: false });
        PALS.toast(`Now playing ${PA_CHARS[other.char].name}`);
      }
    }
    if (P.has("respawn") && !ctl.inDoor) paRespawn(core, ctl);
    for (let i = 1; i <= 3; i++) if (P.has("emote" + i)) {
      ctl.emote = PA_EMOTES[i]; ctl.emoteT = 2.2;
      core.emit({ k: "emote", x: ctl.x, y: ctl.y, v1: i, v2: ctl.buddy ? 1 : 0 });
    }
  }
  P.clear();
  // the step
  if (running) {
    const r = paStep(core, dt, inputs);
    if (r === "clear" && st.isHost && !st.finSent) paFinish(st, tg);
  } else {
    paAnimWorld(core, dt);
  }
  // non-host: the key follows its holder
  const k = core.w.key;
  if (!core.isHost && k.h !== PA_NOKEY) {
    const holder = core.heroBy(k.h);
    if (holder) { k.x = holder.x; k.y = holder.y - PA_HH - 12; }
  } else if (!core.isHost && k.tx !== undefined) {
    k.x += (k.tx - k.x) * Math.min(1, dt * 10); k.y += (k.ty - k.y) * Math.min(1, dt * 10);
  }
  for (const h of core.heroes) {
    h.blinkT -= dt;
    if (h.blinkT < -0.12) h.blinkT = 2 + Math.random() * 3;
    if (h.emoteT > 0) h.emoteT -= dt;
  }
  if (st.toastT > 0) { st.toastT -= dt; if (st.toastT <= 0 && st.dom.toast) st.dom.toast.hidden = true; }
  // network
  if (!st.spec && now - st.lastPost >= 50 && tg !== null) { st.lastPost = now; paPost(st, tg); }
  paRender(st, dt);
  if (now - st.lastHud > 150) { st.lastHud = now; paHud(st, tg); }
}

function paFinish(st, tg) {
  st.finSent = true;
  const core = st.core;
  const secs = Math.max(0, tg || core.time);
  const res = st.players.map((a, s) => {
    const mine = core.heroes.filter((h) => h.seat === s);
    const local = mine.some((h) => h.local);
    const falls = local ? mine.reduce((n, h) => n + h.falls, 0) : st.falls[s] || 0;
    return { s, a, name: GC.name(st.room, a), char: mine[0]?.char ?? 0, falls, gone: !core.active.has(s) };
  });
  st.fin = { level: core.level, time_ms: Math.round(secs * 1000), stars: paStars(core.lvl, core.w.nbody, secs), res };
}

function paHeroFlags(h) {
  return (h.present ? 1 : 0) | (h.facing < 0 ? 2 : 0) | (h.inDoor ? 4 : 0) | (h.pushing ? 8 : 0) | (h.onGround ? 16 : 0)
    | (h.controlled ? 32 : 0) | (h.invuln > 0 ? 64 : 0);
}

function paPost(st, tg) {
  const core = st.core;
  const me = core.heroes.find((h) => h.local && !h.buddy);
  if (!me) return;
  const bud = core.heroes.find((h) => h.local && h.buddy);
  const s = {
    t: Math.max(0, Math.round(tg * 1000)),
    x: +me.x.toFixed(2), y: +me.y.toFixed(2), vx: Math.round(me.vx), vy: Math.round(me.vy),
    char: me.char, flags: paHeroFlags(me), anim: me.anim,
    bx: bud ? +bud.x.toFixed(2) : 0, by: bud ? +bud.y.toFixed(2) : 0, bchar: bud ? bud.char : 0, bflags: bud ? paHeroFlags(bud) : 0,
  };
  const body = { r: st.rid, n: st.round, s, ev: core.outEvents.splice(0) };
  if (st.isHost) {
    const w = core.w;
    body.w = {
      level: core.level, nbody: w.nbody, flags: w.flags, key: w.key.h, kx: +w.key.x.toFixed(1), ky: +w.key.y.toFixed(1),
      gates: w.gates >>> 0, runes: w.runes & 255, door: w.door & 255, t: s.t,
      crates: w.crates.map((c) => ({ id: c.id, x: +c.x.toFixed(1), y: +c.y.toFixed(1), vx: Math.round(c.vx) })),
      lifts: w.lifts.map((l) => ({ id: l.id, x: +l.x.toFixed(1), y: +l.y.toFixed(1) })),
    };
    if (st.fin && !st.finPosted) { body.fin = st.fin; st.finPosted = true; }
  }
  api("/api/gc/pals", body).catch(() => { if (body.fin) st.finPosted = false; });
}

// ---------------------------------------------------------------- render
function paRender(st, dt) {
  const cv = st.cv, c = st.ctx, core = st.core, lvl = core.lvl;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = cv.clientWidth || 800, H = cv.clientHeight || 450;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  // camera: frame the whole team, favour my pal
  const team = core.heroes.filter((h) => h.present && core.isActive(h) && !h.inDoor);
  const mine = paControlled(st);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const h of team.length ? team : core.heroes) { x0 = Math.min(x0, h.x); x1 = Math.max(x1, h.x); y0 = Math.min(y0, h.y - 30); y1 = Math.max(y1, h.y); }
  if (!isFinite(x0)) { x0 = x1 = lvl.door.x; y0 = y1 = lvl.door.y; }
  const portrait = H > W * 1.15;                       // a phone held upright: fewer tiles across, bigger pals
  const base = Math.max(0.55, Math.min(2.2, H / (10.5 * PA_T), W / ((portrait ? 9 : 13) * PA_T)));
  const fit = Math.min(W / (x1 - x0 + 260), H / (y1 - y0 + 220));
  const s = Math.max(base * (portrait ? 0.8 : 0.55), Math.min(base, fit));
  let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 - 20;
  if (mine && !mine.inDoor) { cx = cx * 0.6 + mine.x * 0.4; cy = cy * 0.6 + (mine.y - 20) * 0.4; }
  const vw = W / s, vh = H / s;
  if (mine && !mine.inDoor) {                         // my pal always stays on screen (team-mates get arrows)
    const mx = Math.min(70, vw * 0.25), my = Math.min(90, vh * 0.25);
    cx = Math.max(mine.x - vw / 2 + mx, Math.min(mine.x + vw / 2 - mx, cx));
    cy = Math.max(mine.y - 30 - vh / 2 + my, Math.min(mine.y + vh / 2 - my, cy));
  }
  cx = lvl.pw <= vw ? lvl.pw / 2 : Math.max(vw / 2, Math.min(lvl.pw - vw / 2, cx));
  // a level shorter than the screen (a phone held upright): follow the team, with ground painted below the level
  cy = lvl.ph <= vh ? Math.max(lvl.ph - vh / 2, Math.min(vh / 2, cy + vh * 0.06)) : Math.max(vh / 2, Math.min(lvl.ph - vh / 2, cy));
  const cam = st.cam;
  if (!cam.init) { cam.x = cx; cam.y = cy; cam.s = s; cam.init = true; }
  const k = Math.min(1, dt * 5);
  cam.x += (cx - cam.x) * k; cam.y += (cy - cam.y) * k; cam.s += (s - cam.s) * Math.min(1, dt * 2.5);
  const camX = cam.x - W / 2 / cam.s, camY = cam.y - H / 2 / cam.s;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  paDrawSky(c, W, H, st, camX * cam.s, camY * cam.s);
  c.setTransform(dpr * cam.s, 0, 0, dpr * cam.s, -camX * cam.s * dpr, -camY * cam.s * dpr);
  c.drawImage(st.tileCv, 0, 0);
  const sw = W / cam.s, sh = H / cam.s;
  if (camY + sh > lvl.ph) { c.fillStyle = (PA_THEMES[lvl.theme] || PA_THEMES[0]).dirt; c.fillRect(camX - 10, lvl.ph - 0.5, sw + 20, camY + sh - lvl.ph + 20); }
  paDrawWorld(c, st, mine);
  // heroes (the one I play last, on top)
  const order = [...core.heroes].sort((a, b) => (a === mine) - (b === mine));
  const t = st.anim;
  for (const h of order) {
    if (!h.present) continue;
    if (!core.isActive(h) && !h.local) continue;
    if (h.inDoor) continue;
    const alpha = h.invuln > 0 ? 0.45 + 0.55 * Math.abs(Math.sin(t * 18)) : 1;
    paDrawPal(c, h.x, h.y, h.char, { t, anim: h.anim, facing: h.facing, walk: h.walkT, squash: h.squash, vx: h.vx || h.tvx,
      blink: h.blinkT < 0, alpha, phase: h.seat * 1.7 + (h.buddy ? 0.8 : 0), cheer: !!st.results, happy: h.emoteT > 0 });
  }
  // key over its holder
  const kk = core.w.key;
  if (kk.h !== PA_NOKEY && !(core.w.flags & 2)) {
    const holder = core.heroBy(kk.h);
    if (holder && !holder.inDoor) paDrawKey(c, holder.x, holder.y - PA_HH - 14 + Math.sin(t * 4) * 1.5, t);
  }
  paDrawParts(c, st, dt);
  // name tags and emotes
  c.textAlign = "center";
  for (const h of core.heroes) {
    if (!h.present || h.inDoor || (!core.isActive(h) && !h.local)) continue;
    // the tag goes above whoever stands on this pal's head (a pal tower), not through them
    let cur = h;
    for (let guard = 0; guard < 8; guard++) {
      const up = core.heroes.find((o) => o !== cur && o.present && !o.inDoor && Math.abs(o.x - cur.x) < PA_HW * 2
        && Math.abs(o.y - (cur.y - PA_HH)) < 6);
      if (!up) break;
      cur = up;
    }
    const top = cur.y - 48 - (cur === h ? 0 : 16);
    if (h === mine) {
      c.fillStyle = PA_CHARS[h.char].color; c.font = "bold 12px system-ui, sans-serif";
      c.fillText("▼", h.x, top - 2 + Math.sin(t * 5) * 1.5);
    } else if (!h.local) {
      const nm = h.buddy ? PA_CHARS[h.char].name : GC.name(st.room, st.players[h.seat]);
      paLabel(c, nm, h.x, top, "rgba(30,25,50,.5)");
    } else if (core.solo) paLabel(c, "Q", h.x, top, "rgba(30,25,50,.35)");
    if (h.emoteT > 0 && h.emote) {
      const bob = Math.sin(t * 6) * 2, y = top - 22 + bob;
      c.fillStyle = "#fff"; paRR(c, h.x - 14, y - 15, 28, 22, 10); c.fill();
      c.beginPath(); c.moveTo(h.x - 4, y + 6); c.lineTo(h.x, y + 12); c.lineTo(h.x + 4, y + 6); c.fill();
      c.fillStyle = h.emote === "♥" ? "#ff5f8f" : h.emote === "★" ? "#f6b800" : "#3b82f6";
      c.font = "bold 16px system-ui, sans-serif"; c.fillText(h.emote, h.x, y + 1.5);
    }
  }
  // arrows to team-mates off screen
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const h of core.heroes) {
    if (!h.present || h.inDoor || h === mine || (!core.isActive(h) && !h.local)) continue;
    const sx = (h.x - camX) * cam.s, sy = (h.y - 15 - camY) * cam.s;
    if (sx >= 0 && sx <= W && sy >= 0 && sy <= H) continue;
    const ax = Math.max(22, Math.min(W - 22, sx)), ay = Math.max(70, Math.min(H - 22, sy));
    const ang = Math.atan2(sy - ay, sx - ax);
    c.save(); c.translate(ax, ay);
    c.fillStyle = "rgba(255,255,255,.9)"; paCirc(c, 0, 0, 14);
    c.fillStyle = PA_CHARS[h.char].color; paCirc(c, 0, 0, 10);
    c.rotate(ang); c.fillStyle = "#fff"; c.beginPath(); c.moveTo(16, 0); c.lineTo(9, -5); c.lineTo(9, 5); c.fill();
    c.restore();
  }
}

const paFmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = Math.floor(s % 60); return `${m}:${String(r).padStart(2, "0")}`; };

function paHud(st, tg) {
  const core = st.core, w = core.w, d = st.dom;
  // countdown
  if (!st.spec) {
    let txt = null;
    if (tg === null) txt = "…";
    else if (tg < 0) txt = String(Math.ceil(-tg));
    else if (tg < 0.8) txt = "Go!";
    if (txt !== st.countLast) {
      st.countLast = txt;
      d.count.hidden = txt === null;
      d.count.textContent = txt || "";
      d.count.classList.toggle("go", txt === "Go!");
      if (txt === "Go!") paSfx("paGo"); else if (txt && txt !== "…") paSfx("paTick");
    }
  }
  const secs = st.results ? st.results.time_ms / 1000 : st.spec ? st.specT : Math.max(0, tg ?? 0);
  d.time.textContent = paFmt(secs);
  // goal
  const total = core.bodiesActive(), inside = core.heroes.filter((h) => h.present && core.isActive(h) && h.inDoor).length;
  const holder = w.key.h !== PA_NOKEY ? core.heroBy(w.key.h) : null;
  const goal = w.flags & 1 ? `Door open! Everyone in: ${inside}/${total} (W at the door)`
    : holder ? `${holder.local ? "You have" : (holder.buddy ? PA_CHARS[holder.char].name : GC.name(st.room, st.players[holder.seat])) + " has"} the key: to the door!`
      : PA_GOAL_KEY;
  if (d.goal.textContent !== goal) d.goal.textContent = goal;
  // team chips
  const chips = core.heroes.filter((h) => core.isActive(h) || h.local).map((h) => {
    const nm = h.buddy ? PA_CHARS[h.char].name : GC.name(st.room, st.players[h.seat]) || PA_CHARS[h.char].name;
    const state = h.inDoor ? "✓" : holder === h ? "🔑" : "";
    return `<div class="pa-chip${h.local && h.controlled ? " me" : ""}" style="--pc:${PA_CHARS[h.char].color}"><img src="${PALS.portrait(h.char, 28)}" alt=""><span>${esc(nm)}</span><b>${state}</b></div>`;
  }).join("");
  if (d.team.dataset.h !== chips) { d.team.innerHTML = chips; d.team.dataset.h = chips; }
  // my power
  const me = paControlled(st);
  if (me && d.me) {
    const C = PA_CHARS[me.char], cd = me.powerCd, calm = paInCalm(core, me.x);
    const html = `<img src="${PALS.portrait(me.char, 40)}" alt=""><div><b>${esc(C.name)}</b><span>${esc(C.power)}: ${esc(C.what)}</span>
      <i class="${calm ? "calm" : cd > 0 ? "cd" : "ready"}">${calm ? "calm zone" : cd > 0 ? cd.toFixed(1) + " s" : "E: ready"}</i></div>`;
    if (d.me.dataset.h !== html) { d.me.innerHTML = html; d.me.dataset.h = html; d.me.style.setProperty("--pc", C.color); }
  }
  // signs near me
  let sign = "";
  const ref = me || core.heroes[0];
  if (ref) for (const sg of core.lvl.signs) if (Math.abs(sg.x - ref.x) < 70 && Math.abs(sg.y - ref.y) < 80) sign = sg.text;
  if (sign !== st.signText) { st.signText = sign; d.sign.hidden = !sign; d.sign.textContent = sign; }
}

// ---------------------------------------------------------------- results and level picker
function paLevelGrid(cur) {
  return `<div class="pa-levels-grid">${PA_LEVELS.map((L, i) => `<button type="button" data-lv="${i}" class="${i === cur ? "cur" : ""}"
    style="--th:${PA_THEMES[L.theme].sky[0]};--th2:${PA_THEMES[L.theme].grass}"><b>${i + 1}</b><span>${esc(L.name)}</span></button>`).join("")}</div>`;
}

PALS.showResults = function (res) {
  const st = PALS.state;
  if (!st || !st.dom.modal || !res) return;
  st.results = res;
  PALS.keys.clear(); PALS.touch = {};
  if (st.dom.touch) st.dom.touch.hidden = true;
  paSfx("paClear");
  for (let i = 0; i < 4; i++) setTimeout(() => { if (PALS.state === st) { const h = paControlled(st) || st.core.heroes[0]; if (h) paFx(st, "unlock", { x: h.x + (Math.random() - 0.5) * 200, y: h.y - 60, local: false }); } }, i * 350);
  const stars = [1, 2, 3].map((i) => `<i class="${i <= res.stars ? "on" : ""}">★</i>`).join("");
  const rows = (res.res || []).map((r) => `<tr class="${r.gone ? "gone" : ""}"><td><img src="${PALS.portrait(r.char, 28)}" alt=""> ${esc(r.name)}
    <small>${esc(PA_CHARS[r.char]?.name || "")}</small></td><td>${r.falls}</td><td>${r.gone ? "left" : "✓"}</td></tr>`).join("");
  const next = Math.min(PA_LEVELS.length - 1, res.level + 1);
  const acts = st.spec
    ? `<button type="button" class="primary" data-act="unwatch" data-r="${esc(st.rid)}">Back to the game center</button>`
    : st.isHost
      ? `${res.level < PA_LEVELS.length - 1 ? `<button type="button" class="primary" data-lv="${next}">Next: ${esc(PA_LEVELS[next].name)}</button>` : ""}
         <button type="button" class="gc-ghost" data-lv="${res.level}">Play again</button>
         <button type="button" class="gc-ghost" data-act="leave" data-r="${esc(st.rid)}">Close room</button>`
      : `<button type="button" class="gc-ghost" data-act="leave" data-r="${esc(st.rid)}">Leave</button>`;
  st.dom.modal.innerHTML = `<div class="box">
    <h3>Level clear!</h3>
    <p class="sub">${res.level + 1}. ${esc(res.name || PA_LEVELS[res.level]?.name || "")} · ${paFmt(res.time_ms / 1000)}</p>
    <div class="pa-stars">${stars}</div>
    <table><thead><tr><th>Pal</th><th>Falls</th><th></th></tr></thead><tbody>${rows}</tbody></table>
    ${st.isHost && !st.spec ? `<p class="sub">Pick any level:</p>${paLevelGrid(res.level)}` : !st.spec ? `<p class="sub">${esc(GC.name(st.room, st.room.h))} picks the next level.</p>` : ""}
    <div class="acts">${acts}</div>
  </div>`;
  st.dom.modal.hidden = false;
  GC.wire(st.dom.modal);
  st.dom.modal.querySelectorAll("[data-lv]").forEach((b) => (b.onclick = () => PALS.pickLevel(+b.dataset.lv)));
};

// the host's level menu in the middle of a level (restart, or jump to any level)
PALS.levelPicker = function (open) {
  const st = PALS.state;
  if (!st || !st.dom.modal || st.results) return;
  if (!open) { st.dom.modal.hidden = true; return; }
  st.dom.modal.innerHTML = `<div class="box">
    <h3>Pick a level</h3>
    <p class="sub">All 8 are open. The team starts the one you pick right away.</p>
    ${paLevelGrid(st.level)}
    <div class="acts"><button type="button" class="primary" data-lv="${st.level}">Restart this level</button>
      <button type="button" class="gc-ghost" data-pa="close">Keep playing</button></div>
  </div>`;
  st.dom.modal.hidden = false;
  st.dom.modal.querySelectorAll("[data-lv]").forEach((b) => (b.onclick = () => PALS.pickLevel(+b.dataset.lv)));
  st.dom.modal.querySelector('[data-pa="close"]').onclick = () => PALS.levelPicker(false);
};

PALS.pickLevel = async function (lv) {
  const st = PALS.state;
  if (!st) return;
  try { await GC.post({ a: "start", r: st.rid, o: { level: lv } }); }
  catch (e) { toast(e.message, 4000); }
};

// ---------------------------------------------------------------- network in
PALS.applyWorld = function (w, force) {
  const st = PALS.state;
  if (!st || !w) return;
  const core = st.core;
  if ((w.level | 0) !== core.level) return;
  if (core.isHost && !force) return;                 // the host runs the world itself
  const W = core.w;
  if (!force && typeof w.t === "number" && w.t < (st.worldT ?? -1)) return;
  st.worldT = w.t;
  const flagsBefore = W.flags, gatesBefore = W.gates, runesBefore = W.runes;
  W.nbody = w.nbody || W.nbody;
  W.flags = w.flags | 0; W.gates = w.gates >>> 0; W.runes = w.runes | 0; W.door = w.door | 0;
  const k = W.key, held = k.h;
  k.h = w.key ?? PA_NOKEY;
  if (k.h === PA_NOKEY) { k.tx = w.kx; k.ty = w.ky; if (held !== PA_NOKEY || force) { k.x = w.kx; k.y = w.ky; } }
  else if (held === PA_NOKEY && !force) paFx(st, "key", { x: k.x, y: k.y, local: false });
  for (const c of w.crates || []) {
    const cr = W.crates.find((x) => x.id === c.id);
    if (cr) { cr.tx = c.x; cr.ty = c.y; cr.vx = c.vx || 0; if (force) { cr.x = c.x; cr.y = c.y; } }
  }
  for (const l of w.lifts || []) {
    const li = W.lifts.find((x) => x.id === l.id);
    if (li) { li.ty = l.y; if (force) li.y = l.y; }
  }
  if (force) {                                        // restoring (reload, late join): no replayed animations
    const L = core.lvl;
    L.gates.forEach((g, i) => { W.gateF[i] = paBit(W.gates, g.id) ? 1 : 0; });
    L.bridges.forEach((b, i) => { W.bridgeF[i] = paBit(W.gates, b.id) ? 1 : 0; });
    L.egates.forEach((g, i) => { W.egateF[i] = paBit(W.runes, i) ? 1 : 0; });
    L.towers.forEach((t, i) => { W.towerH[i] = t.sink && paBit(W.gates, PA_SUNK + t.id) ? 0 : t.hf(W.nbody) * PA_T; });
  }
  if (!force) {
    if ((W.flags & 1) && !(flagsBefore & 1)) paFx(st, "unlock", { x: core.lvl.door.x + 20, y: core.lvl.door.y + 40, local: false });
    if ((W.gates & 0xff & ~gatesBefore) || (W.gates >>> 16) & ~(gatesBefore >>> 16)) paFx(st, "gate", {});
    if (W.runes & ~runesBefore) {
      core.lvl.egates.forEach((g, i) => { if (paBit(W.runes, i) && !paBit(runesBefore, i)) paFx(st, "rune", { x: g.x + g.w / 2, y: g.y + g.h / 2, local: false }); });
    }
  }
};

function paApplyHero(st, h, x, y, flags, char, anim, vx, vy) {
  const wasPresent = h.present;
  h.present = !!(flags & 1);
  h.tx = x; h.ty = y; h.tvx = vx || 0; h.tvy = vy || 0; h.rxAt = performance.now() / 1000;
  if (!wasPresent && h.present) { h.x = x; h.y = y; }
  h.char = char | 0; h.anim = anim | 0;
  h.facing = flags & 2 ? -1 : 1;
  h.inDoor = !!(flags & 4); h.pushing = !!(flags & 8); h.onGround = !!(flags & 16);
  h.controlled = !!(flags & 32); h.invuln = flags & 64 ? 0.3 : 0;
  h.vx = vx || 0; h.vy = vy || 0;
}

PALS.onEvent = function (ev, data) {
  const st = PALS.state;
  if (!st || !data || data.r !== st.rid || (data.n != null && data.n !== st.round)) return false;
  if (ev === "palsover") {
    PALS.showResults(data.res);
    return true;
  }
  if (ev === "palsworld") { PALS.applyWorld(data, false); return true; }
  if (ev !== "pals") return false;
  const s = data.s, core = st.core;
  if (!st.spec && s === st.meSeat) return true;
  const p = data.state || {};
  const main = core.heroes.find((h) => h.seat === s && !h.buddy);
  if (main && typeof p.x === "number") paApplyHero(st, main, p.x, p.y, p.flags, p.char, p.anim, p.vx, p.vy);
  const bud = core.heroes.find((h) => h.seat === s && h.buddy);
  if (bud && typeof p.bx === "number") paApplyHero(st, bud, p.bx, p.by, p.bflags, p.bchar, 0, 0, 0);
  if (st.spec && typeof data.t === "number" && data.t / 1000 > st.specT) st.specT = data.t / 1000;
  for (const e of data.ev || []) {
    if (e.k === "power") paApplyPower(core, e, s);
    else if (e.k === "respawn") {
      st.falls[s] = (st.falls[s] || 0) + 1;
      paFx(st, "fall", { x: e.x, y: e.y, local: false });
      const h = core.heroes.find((x) => x.seat === s && x.buddy === !!e.v1);
      if (h) { h.x = h.tx = e.x; h.y = h.ty = e.y; }
    } else if (e.k === "emote") {
      const h = core.heroes.find((x) => x.seat === s && x.buddy === !!e.v2) || main;
      if (h) { h.emote = PA_EMOTES[e.v1] || "♥"; h.emoteT = 2.2; }
    } else if (e.k === "swap") paFx(st, "door", { x: e.x, y: e.y, local: false });
  }
  return true;
};

// ---------------------------------------------------------------- register
if (typeof GC !== "undefined") {
  GC.mods.pals = PALS;
  if (GC.open && GC.snap) GC.render();
}
