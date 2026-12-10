// Run with node tests/lyoko-gameplay.cjs. WebGL coverage is in test_lyoko.py.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "../wavelink/web/static");
const assets = path.join(root, "models/lyoko");
const context = { beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {} };

global.window = { addEventListener() {} };
global.document = { createElement: () => ({ getContext: () => context }) };
global.fetch = async url => new Response(fs.readFileSync(path.join(assets, path.basename(url))));
for (const file of ["lyoko-world.js", "lyoko.js"]) {
  vm.runInThisContext(fs.readFileSync(path.join(root, file), "utf8"), { filename: file });
}

function warrior(charId, seat = 0) {
  return {
    charId, seat, name: LY_CHARS[charId].name, alive: true, hp: 100, grounded: true,
    x: 0, y: 0, z: 10, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0,
    cooldown: 0, fireCd: 0, shieldT: 0, abilityT: 0, attackT: 0, vehicleT: 0, flags: 3, score: 0,
  };
}

async function sectorState(sector) {
  const st = {
    sector, seed: 67, mode: 0, wave: 1, meSeat: 0, dom: {}, joy: { x: 0, y: 0 },
    touchBtns: {}, warriors: [warrior(0)], monsters: [], projectiles: [], outEvents: [], elapsed: 0,
  };
  LYOKO.state = st;
  LYOKO.keys.clear();
  await openLyokoWorld(st, {});
  return st;
}

function advance(st, frames) {
  for (let i = 0; i < frames; i++) stepLocalPlayer(st, 1 / 60);
}

function interact(st, w) {
  LYOKO.keys.add("f");
  handleTowerInteraction(st, w);
  LYOKO.keys.delete("f");
  handleTowerInteraction(st, w);
}

async function checkMap(sector) {
  const st = await sectorState(sector);
  const w = st.warriors[0];
  for (const { x, y, z } of [...st.spawnPads, ...st.pickups]) {
    const height = groundHeightAt(st, x, y + .1, z, 0);
    assert(height !== null && Math.abs(height - y) < .12, "pad must rest on terrain");
  }
  if (st.terrain) {
    assert(st.transfers.some(([x, , z]) => Math.hypot(x, z) > 40));
    for (const [x, y, z] of st.transfers) {
      const height = surfaceHeight(st.terrain, x, y, z);
      assert(height !== null && Math.abs(height - y) < .15, "transfer arrival needs a floor");
    }
    [w.x, w.y, w.z] = st.transfers[0];
    interact(st, w);
    assert.deepEqual([w.x, w.y, w.z], st.transfers[1]);
  } else {
    for (let z = 0; z <= 94; z++) assert.notEqual(groundHeightAt(st, 0, 7, z, 0), null);
    assert.equal(groundHeightAt(st, 0, 7, 94, 0), 6, "core balcony");
    assert.equal(groundHeightAt(st, 110, 8, 0, 0), 7, "interface balcony");
    assert.equal(groundHeightAt(st, 105, 0, 80, 0), null, "void");
  }

  Object.assign(w, { x: 0, y: st.towerY, z: 2.5 });
  interact(st, w);
  assert(w.inTower && (w.flags & FLAG_INTERIOR));
  w.z = 0;
  interact(st, w);
  advance(st, 125);
  assert.equal(w.y, LY_INTERIOR_Y + LY_LIFT_HEIGHT);
  w.z = -4.5;
  assert.equal(towerInteraction(st, w), "terminal");
  LYOKO.keys.add("f");
  stepModeRules(st, 1 / 60);
  assert.equal(st.towerOwner, w.seat);
  Object.assign(st, { mode: 1, wave: 5, towerHold: 0 });
  st.warriors.push(warrior(1, 1));
  stepModeRules(st, 1 / 60);
  assert.equal(st.towerHold, 0, "Aelita enters the code when she is on the team");
  st.warriors.pop();
  for (let i = 0; i < 185; i++) stepModeRules(st, 1 / 60);
  assert(st.deactivated);
  assert.equal(st.outEvents.filter(e => e.k === "tower_deact").length, 1);
  LYOKO.keys.clear();
  handleTowerInteraction(st, w);
  w.z = 0;
  interact(st, w);
  advance(st, 125);
  w.z = 4.5;
  interact(st, w);
  assert(!w.inTower && !(w.flags & FLAG_INTERIOR));
  console.log("PASS", LY_SECTORS[sector].name, "terrain, tower and terminal");
}

function checkVehicles(st, w) {
  for (let id = 0; id < 5; id++) {
    for (const pad of st.pickups.filter(p => p.kind !== 3)) {
      Object.assign(w, warrior(id), { x: pad.x, y: pad.y, z: pad.z });
      pad.cd = 0;
      advance(st, 1);
      const owned = pad.kind === OWN_VEHICLE[id];
      assert.equal(w.vehicleT > 0, owned);
      assert.equal(pad.cd > 0, owned);
      if (!owned) continue;
      st.touchBtns.jump = true;
      advance(st, 70);
      st.touchBtns.jump = false;
      const apex = w.y;
      st.touchBtns.down = true;
      advance(st, 40);
      st.touchBtns.down = false;
      assert(apex > pad.y + 4 && w.y < apex - 1);
      dismountWarrior(st);
      assert.equal(w.vehicleT, 0);
    }
  }
}

function checkPowers(st, w) {
  Object.assign(w, warrior(0));
  triggerAbility(st);
  hurtLocalWarrior(st, 10, 1, { vx: 0, vz: 1 });
  assert.equal(w.hp, 100);
  hurtLocalWarrior(st, 10, 1, { vx: 0, vz: -1 });
  assert.equal(w.hp, 90);

  Object.assign(w, warrior(1));
  triggerAbility(st);
  st.touchBtns.jump = true;
  advance(st, 65);
  assert(w.y > 5);
  st.touchBtns.jump = false;
  triggerAbility(st);
  assert.equal(w.abilityT, 0);

  Object.assign(w, warrior(2));
  const forward = Object.assign(warrior(0, 1), { z: 5 });
  const behind = Object.assign(warrior(3, 2), { z: 13 });
  st.warriors = [w, forward, behind];
  triggerAbility(st);
  assert(forward.levitation && !behind.levitation);
  advanceLevitation(forward, .4);
  assert(forward.y > 2);
  firePrimary(st);
  w.fireCd = 0;
  firePrimary(st);
  assert.deepEqual(st.projectiles.map(p => p.hand), ["TessenR", "TessenL"]);
  for (let i = 0; i < 100; i++) stepProjectiles(st, 1 / 60);
  assert.equal(st.projectiles.length, 0);

  Object.assign(w, warrior(3));
  triggerAbility(st);
  LYOKO.keys.add("w");
  advance(st, 30);
  LYOKO.keys.clear();
  assert(Math.hypot(w.vx, w.vz) > LY_CHARS[3].speed * 1.5);
  firePrimary(st);
  const slash = st.projectiles.pop();
  assert(Math.hypot(slash.vx, slash.vz) * slash.life < 2);

  Object.assign(w, warrior(4));
  triggerAbility(st);
  advance(st, 20);
  assert(w.z < 7 && w.shieldT > 0);
  firePrimary(st);
  assert.equal(st.projectiles.length, 0);
}

async function main() {
  for (let sector = 0; sector < 5; sector++) await checkMap(sector);
  const st = await sectorState(4);
  const w = st.warriors[0];
  checkVehicles(st, w);
  checkPowers(st, w);
  console.log("PASS all vehicle ownership combinations, touch flight, dismount and five equipped powers");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
