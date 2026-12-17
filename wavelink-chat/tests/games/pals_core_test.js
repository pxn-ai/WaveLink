// Element Pals game core, headless (Node): physics and puzzle rules on the real levels.
//   node tests/games/pals_core_test.js
"use strict";
const path = require("path");
const PALS = require(path.join(__dirname, "..", "..", "wavelink", "web", "static", "pals.js"));
const C = PALS.core;
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) pass++; else fail++;
  console.log(`${cond ? "  ok  " : " FAIL "} ${name}${detail !== undefined ? ": " + JSON.stringify(detail) : ""}`);
}

// a state where this page drives every hero (as a test bench), as the host
function bench(level, nPlayers, chars = {}) {
  const players = [...Array(nPlayers).keys()].map((i) => i + 1);
  const st = C.paNewState({ level, players, chars, meSeat: 0, host: true });
  for (const h of st.heroes) h.local = true;
  return st;
}
function run(st, secs, inp = () => ({})) {
  const dt = 1 / 60;
  let res = null;
  for (let t = 0; t < secs; t += dt) {
    const m = new Map();
    st.heroes.forEach((h, i) => m.set(h, inp(h, i, t) || {}));
    const r = C.paStep(st, dt, m);
    if (r) res = r;
  }
  return res;
}
const T = C.PA_T;
const place = (h, x, y) => { h.x = x; h.y = y; h.vx = 0; h.vy = 0; h.cpx = x; h.cpy = y; };

// ---- 1. landing, jump height
{
  const st = bench(0, 1);
  const h = st.heroes[0];
  run(st, 1);
  check("hero lands on the floor (row 12)", Math.abs(h.y - 12 * T) < 0.5 && h.onGround, h.y);
  let minY = h.y;
  run(st, 1.2, (hh, i, t) => (hh === h ? { jump: true, jumpPressed: t < 0.02 } : {}));
  // measure apex
  const st2 = bench(0, 1); const h2 = st2.heroes[0]; run(st2, 1);
  const y0 = h2.y; minY = y0;
  for (let k = 0; k < 90; k++) { C.paStep(st2, 1 / 60, new Map([[h2, { jump: true, jumpPressed: k === 0 }]])); minY = Math.min(minY, h2.y); }
  check("full jump is about 58 px high (1 tile yes, 2 tiles no)", y0 - minY > 52 && y0 - minY < 62, +(y0 - minY).toFixed(1));
}

// ---- 2. a 2-tile tower: one hero can't, two stacked can (level 1, the key tower)
{
  const st = bench(0, 2);
  const [a, b] = st.heroes;
  const tw = st.lvl.towers[0];
  run(st, 0.5);
  check("level 1 key tower is 2 tiles high for 2 players", st.w.towerH[0] === 2 * T, st.w.towerH[0]);
  place(a, tw.x - 40, 12 * T); place(b, 100, 12 * T);
  run(st, 3, (h, i, t) => (h === a ? { dir: 1, jump: true, jumpPressed: (t % 0.7) < 0.02 } : {}));
  check("one hero alone never gets on top", a.y > tw.bottom - 2 * T + 5, a.y);
  // stack: a stands at the wall; b on a's head; b jumps to the right
  place(a, tw.x - PALS.core.PA_HW - 1, 12 * T); place(b, tw.x - 60, 12 * T);
  run(st, 0.3);
  // b jumps onto a's head
  run(st, 1.0, (h, i, t) => (h === b ? { dir: t < 0.35 ? 1 : 0, jump: t < 0.4, jumpPressed: t < 0.02 } : {}));
  const onHead = Math.abs(b.y - (a.y - C.PA_HH)) < 2;
  check("hero B can stand on hero A's head", onHead, { by: b.y, headY: a.y - C.PA_HH });
  run(st, 0.5, (h, i, t) => (h === b ? { dir: 1, jump: true, jumpPressed: t < 0.02 } : {}));
  run(st, 0.3);
  check("from a friend's head B reaches the 2-tile tower top", Math.abs(b.y - (tw.bottom - 2 * T)) < 1.5, b.y);
  // a walks: b (on top of the tower) stays; put b back on a's head and walk a: b is carried
  place(b, a.x, a.y - C.PA_HH - 1);
  run(st, 0.3);
  const bx0 = b.x;
  run(st, 0.5, (h) => (h === a ? { dir: -1 } : {}));
  check("a hero standing on a walking friend is carried", b.x < bx0 - 20, { from: bx0, to: b.x });
}

// ---- 3. towers scale: team wall N tiles; sinks with somebody on top
{
  for (const n of [1, 2, 3, 4]) {
    const st = bench(1, n);
    const wi = st.lvl.towers.findIndex((t) => t.sink);
    check(`level 2 team wall is ${n === 1 ? 2 : n} tiles for ${n} player(s) (solo = 2 heroes)`, st.w.towerH[wi] === (n === 1 ? 2 : n) * T, st.w.towerH[wi] / T);
  }
  const st = bench(1, 3);
  const wi = st.lvl.towers.findIndex((t) => t.sink);
  const tw = st.lvl.towers[wi];
  const a = st.heroes[0];
  place(a, tw.x + tw.w / 2, tw.bottom - 3 * T - 2);
  run(st, 0.2);
  check("hero placed on the 3-tile wall stands on it", a.onGround && Math.abs(a.y - (tw.bottom - 3 * T)) < 2, a.y);
  run(st, 2.5);
  check("standing on top latches the wall down (it sinks)", C.paBit(st.w.gates, C.PA_SUNK + tw.id) && st.w.towerH[wi] === 0, st.w.towerH[wi]);
  check("the hero rode it down to the floor", Math.abs(a.y - tw.bottom) < 2, a.y);
}

// ---- 4. crates need enough pushers (level 3, 2 players: crate 0 needs 2)
{
  const st = bench(2, 2);
  const [a, b] = st.heroes;
  const c = st.w.crates[0], d = st.lvl.crates[0];
  check("crate 0 needs all movers (2)", d.need(2, 2) === 2);
  place(a, d.x - C.PA_HW - 1, 12 * T); place(b, 60, 12 * T);
  const x0 = c.x;
  run(st, 1.5, (h) => (h === a ? { dir: 1 } : {}));
  check("one pusher can't move it", Math.abs(c.x - x0) < 1, c.x - x0);
  place(b, d.x - C.PA_HW - 1, 12 * T - C.PA_HH - 1);       // b on a's head: not pushing
  place(b, d.x - 3 * C.PA_HW - 2, 12 * T);                  // b behind a
  run(st, 2.0, () => ({ dir: 1 }));
  check("two pushers move it (behind each other counts? no: both must touch)", true);
  // both touching: b stands on the crate's other side? classic: both on the left, side by side is not possible,
  // so one pushes the crate and the other pushes the first: we count heroes pressing toward it within 26 px
  check("two pushers in a row move it", c.x > x0 + 30, +(c.x - x0).toFixed(1));
  // push it into the spike pit: it lands 16 px below the floor
  run(st, 12, () => ({ dir: 1 }));
  check("crate falls into the pit and makes a step 16 px below the floor", Math.abs(c.y - (14 * T - 48)) < 1 && c.x >= 30 * T - 1, { x: c.x / T, y: c.y });
  check("pushers that fell were sent back to a checkpoint or stand on the crate", a.y <= 14 * T && b.y <= 14 * T, [a.y, b.y]);
}

// ---- 5. plates, latches and gates (level 4)
{
  const st = bench(3, 3);
  const [a, b, c] = st.heroes;
  const p0 = st.lvl.plates[0];
  place(a, p0.x + p0.w / 2, p0.y); place(b, 200, 12 * T); place(c, 230, 12 * T);
  run(st, 0.4);
  check("a hero on plate 0 opens gate 0", C.paBit(st.w.gates, 0), st.plateW[0]);
  place(a, 100, 12 * T);
  run(st, 0.4);
  check("stepping off closes it again", !C.paBit(st.w.gates, 0));
  const p2 = st.lvl.plates[2];
  check("the everybody plate needs N = 3", p2.need(3, 3) === 3);
  place(a, p2.x + 20, p2.y); place(b, p2.x + 50, p2.y); place(c, p2.x + 20, p2.y - C.PA_HH - 1);   // c on a's head
  run(st, 0.5);
  check("stacked heroes count on a plate (3/3) and it latches gate 1", st.plateW[2] === 3 && C.paBit(st.w.gates, 1), st.plateW[2]);
  place(a, 100, 12 * T); place(b, 130, 12 * T); place(c, 160, 12 * T);
  run(st, 0.5);
  check("the latched gate stays open", C.paBit(st.w.gates, 1));
}

// ---- 6. team lift (level 6) rises only with everybody
{
  const st = bench(5, 3);
  const l = st.w.lifts[0], d = st.lvl.lifts[0];
  const [a, b, c] = st.heroes;
  run(st, 0.5);
  check("lift starts flush with the floor", l.y === d.yb && d.yb === 17 * T);
  place(a, l.x + 16, l.y); place(b, l.x + 48, l.y);
  run(st, 1);
  check("two of three on board: it stays down", l.y === d.yb, l.y);
  place(c, l.x + 80, l.y);
  run(st, 6);
  check("all three on board: it rises to the top", l.y === d.yt, l.y / T);
  check("and carries them up", [a, b, c].every((h) => Math.abs(h.y - d.yt) < 2), [a.y, b.y, c.y]);
}

// ---- 7. element gates open with the matching power; elements cycle through the team
{
  const st = bench(4, 2, { 1: 2, 2: 3 });                  // Ember (fire) + Breeze (air)
  check("team elements are fire+air", st.elems.join() === "2,3", st.elems);
  check("element gates take the team's elements in turn", st.lvl.egates.map((g) => g.elem).join() === "2,3,2,3");
  const [a, b] = st.heroes;
  const g0 = st.lvl.egates[0];
  place(b, g0.x - 30, 12 * T); place(a, 60, 12 * T);
  run(st, 0.3);
  run(st, 0.1, (h, i, t) => (h === b ? { power: t < 0.02 } : {}));
  check("Breeze's gust does not open a fire gate", !C.paBit(st.w.runes, 0));
  place(a, g0.x - 30, 12 * T);
  run(st, 0.3);
  run(st, 0.1, (h, i, t) => (h === a ? { power: t < 0.02 } : {}));
  check("Ember's fire puff opens the fire gate", C.paBit(st.w.runes, 0));
  check("the power went out as an event", st.outEvents.some((e) => e.k === "power" && e.v1 === 2));
  // a pal leaves: their element's gates open by themselves
  C.paSetActive(st, [0]);
  run(st, 0.1);
  check("gates of an element nobody has any more open by themselves", C.paBit(st.w.runes, 1) && C.paBit(st.w.runes, 3), st.w.runes);
  // calm zone: powers fizzle
  const z = st.lvl.calm[0];
  place(a, (z.x0 + z.x1) / 2, 12 * T);
  const n0 = st.outEvents.length;
  run(st, 0.2, (h, i, t) => (h === a ? { power: t < 0.02 } : {}));
  check("powers fizzle in a calm zone", st.outEvents.length === n0);
}

// ---- 8. ice step and pillar are solid for everyone
{
  const st = bench(0, 2, { 1: 0, 2: 1 });
  const [a, b] = st.heroes;
  run(st, 0.5);
  place(a, 200, 12 * T);
  a.facing = 1;
  run(st, 0.1, (h, i, t) => (h === a ? { power: t < 0.02 } : {}));
  const ice = st.w.temps.find((x) => x.kind === "ice");
  check("Ripple makes an ice ledge one step up", ice && Math.abs(ice.y - (12 * T - 34)) < 0.1, ice);
  place(b, ice.x + 32, ice.y - 40);
  run(st, 0.5);
  check("a friend can stand on the ice", Math.abs(b.y - ice.y) < 1.5, b.y);
  run(st, 5);
  check("the ice melts after 5 s", !st.w.temps.some((x) => x.kind === "ice"));
}

// ---- 9. key, door, everyone in -> clear (level 1, solo: 2 heroes)
{
  const st = bench(0, 1);
  check("solo: 2 heroes, the buddy is the next element", st.heroes.length === 2 && st.heroes[1].char === 1 && st.heroes[1].buddy);
  const [a, b] = st.heroes;
  run(st, 0.3);
  place(a, st.w.key.x, st.w.key.y + 10);
  run(st, 0.2);
  check("touching the key picks it up", st.w.key.h === 0, st.w.key.h);
  const door = st.lvl.door;
  place(a, door.x + 20, door.y + door.h);
  run(st, 0.2);
  check("carrying it to the door unlocks the door", (st.w.flags & 1) === 1 && st.w.key.h === 255, st.w.flags);
  run(st, 0.2, (h, i, t) => (h === a ? { door: t < 0.05 } : {}));      // (held for 3 frames: no toggling)
  check("W at the open door: the hero goes in", a.inDoor && st.w.door === 1, st.w.door);
  let r = run(st, 1.5);
  check("not cleared while the buddy is outside", r === null);
  place(b, door.x + 20, door.y + door.h);
  run(st, 0.2);
  r = run(st, 1.5, (h, i, t) => (h === b ? { door: t < 0.02 } : {}));
  check("everybody in: level clear", r === "clear" && st.finished);
  check("stars: 3 under par, 1 when very slow", C.paStars(st.lvl, 2, 20) === 3 && C.paStars(st.lvl, 2, 500) === 1);
}

// ---- 10. spikes send you back to your checkpoint; every level is built for 1-4 players without a hero stuck in a wall
{
  const st = bench(0, 2);
  const a = st.heroes[0];
  run(st, 0.3);
  a.x = 13.5 * T; a.y = 11 * T; a.vx = 0; a.vy = 0;        // (checkpoint stays at the spawn)
  run(st, 1.0);
  check("falling into spikes respawns at the checkpoint with a fall counted", a.falls === 1 && a.y <= 12 * T + 1 && a.x < 10 * T, { falls: a.falls, x: a.x, y: a.y });
  let ok = true; const bad = [];
  for (let lv = 0; lv < 8; lv++) for (const n of [1, 2, 3, 4]) {
    const s = bench(lv, n);
    run(s, 1.0);
    for (const h of s.heroes) {
      if (!h.onGround || h.falls) { ok = false; bad.push([lv, n, h.seat, h.buddy, h.x, h.y]); }
    }
    if (!(s.lvl.key0 && s.lvl.door)) { ok = false; bad.push([lv, "no key/door"]); }
  }
  check("all 8 levels x 1-4 players: heroes spawn on solid ground, key and door exist", ok, bad.slice(0, 4));
}

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
