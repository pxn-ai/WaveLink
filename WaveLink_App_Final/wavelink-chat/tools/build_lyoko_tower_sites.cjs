// Survey the five Code Lyoko sectors for co-op tower layouts.
//   node tools/build_lyoko_tower_sites.cjs
// For each sector this builds the walkable grid used by gameplay (lyoko-nav.js),
// validates tower sites against the supplied terrain and the tower's own root
// collision, measures navigable separations and selects team arrival areas.
// Output: wavelink/web/static/models/lyoko/tower-sites.json (read by the game and the hub).
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const root = path.resolve(__dirname, "../wavelink/web/static");
const assets = path.join(root, "models/lyoko");
const context = {beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}};
global.window = {addEventListener() {}};
global.document = {createElement: () => ({getContext: () => context})};
global.fetch = async url => new Response(fs.readFileSync(path.join(assets, path.basename(url))));
global.api = async () => {};
for (const file of ["lyoko-world.js", "lyoko-physics.js", "lyoko-nav.js", "lyoko-vehicles.js", "lyoko-encounters.js", "lyoko-director.js", "lyoko-mission.js", "lyoko-scyphozoa.js", "lyoko-avatar.js", "lyoko.js"]) {
  vm.runInThisContext(fs.readFileSync(path.join(root, file), "utf8"), {filename: file});
}

const CFG = {
  separation: .65,          // minimum tower separation as a share of the practical diameter
  spawnRange: [.70, .90],   // preferred team distance from the corrupted tower
  flight: 1.25,             // open sectors: flight detour factor on the straight 3D distance
  maxSites: 8,
  minSiteGap: 22,           // minimum straight distance between two candidate sites
  transferGap: 9,           // keep rings free
  layoutsPerPair: 1,
};

const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;

function rootSupport(st, s) {
  let support = 0, total = 0;
  for (let dx = -16; dx <= 7; dx += 2) for (let dz = -6; dz <= 12; dz += 2) {
    total++;
    const y = groundHeightAt(st, s.x + dx, s.y + 1.2, s.z + dz, 0, true);
    if (y != null && y > s.y - 3.2) support++;
  }
  return support / total;
}

// Share of the tower's root and shaft collision edges that cross the sector's walls.
function rootClash(st, s) {
  const c = st.towerSolid.coords;
  let hits = 0, total = 0;
  const point = i => ({x: s.x + c[i] / 100, y: s.y + c[i + 1] / 100, z: s.z + c[i + 2] / 100});
  for (let i = 0; i < c.length; i += 9) {
    const a = point(i), b = point(i + 3), d = point(i + 6);
    for (const [p, q] of [[a, b], [b, d], [d, a]]) {
      total++;
      const raised = Math.min(p.y, q.y) > s.y + .4;
      let blocked = monsterLineBlocked({colliders: st.colliders || []}, p, q);
      if (!blocked && (st.terrain || raised)) blocked = navSegmentBlocked(st, p, q);
      if (blocked) hits++;
    }
  }
  return hits / Math.max(1, total);
}

function validateSite(st, grid, mainComp, s) {
  // Flat core: the column and the lower roots rest on the same floor.
  // The roots are 1-2 units tall, so gentle natural slopes are covered by the model.
  for (const [r, tol] of [[0, .4], [1.75, .9], [3.5, 1.8]]) for (let a = 0; a < 8; a++) {
    const x = s.x + Math.cos(a * Math.PI / 4) * r, z = s.z + Math.sin(a * Math.PI / 4) * r;
    const y = groundHeightAt(st, x, s.y + 1.6, z, 0, true);
    if (y == null || Math.abs(y - s.y) > tol) return null;
  }
  const support = rootSupport(st, s);
  if (support < (st.terrain ? .45 : .55)) return null;
  // Column clearance: no wall, overhang or chamber shell inside the shaft volume.
  // Probe off the cardinal axes so a seam between two panels cannot hide a surface.
  const probes = [[.13, .21], ...[.37, 1.94, 3.51, 5.08].map(a => [1.9 * Math.cos(a), 1.9 * Math.sin(a)])];
  for (const [dx, dz] of probes) {
    const a = {x: s.x + dx, y: s.y + .6, z: s.z + dz}, b = {x: s.x + dx, y: s.y + 21.5, z: s.z + dz};
    if (navSegmentBlocked(st, a, b)) return null;
    if (st.terrain && sectorWallHit(st.terrain, a, b, true) < .995) return null;
    if (!st.terrain && st.colliders.some(c => a.x > c.minX && a.x < c.maxX && a.z > c.minZ && a.z < c.maxZ && c.minY > s.y)) return null;
  }
  if (rootClash(st, s) > .03) return null;
  // Entrance: the door, the AI landing spot and the approach beyond it are walkable on the main floor.
  const door = {x: s.x, z: s.z + 5.85}, landing = {x: s.x, z: s.z + 8.4}, approach = {x: s.x, z: s.z + 11};
  for (const p of [door, landing, approach]) {
    const k = nearestWalkable(grid, p.x, p.z, grid.cell * .9, s.y, mainComp);
    if (k < 0) return null;
    const q = navPoint(grid, k);
    if (Math.abs(q.y - s.y) > 1.0) return null;
  }
  // A flying runner descends vertically above the landing spot.
  const top = {x: landing.x, y: s.y + 34, z: landing.z}, low = {x: landing.x, y: s.y + 1.2, z: landing.z};
  if (navSegmentBlocked(st, low, top)) return null;
  if (st.terrain && sectorWallHit(st.terrain, low, top, true) < .995) return null;
  if ((st.transfers || []).some(([x, , z]) => Math.hypot(x - s.x, z - s.z) < CFG.transferGap)) return null;
  return {support};
}

function practical(st, field, grid, from, to) {
  const k = nearestWalkable(grid, to.x, to.z, grid.cell * 1.5, to.y);
  const path = k >= 0 ? field[k] : Infinity;
  if (!st.terrain) return path;
  return Math.min(path, CFG.flight * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z));
}

function arrivalLayout(st, grid, comp, anchor, avoid) {
  const used = [];
  const place = (dx, dz, minGap) => {
    let best = null, bestCost = Infinity;
    for (let ox = -3; ox <= 3; ox += .5) for (let oz = -3; oz <= 3; oz += .5) {
      const x = anchor.x + dx + ox, z = anchor.z + dz + oz;
      const y = groundHeightAt(st, x, anchor.y + 2, z, 0, true);
      if (y == null || Math.abs(y - anchor.y) > 1.4) continue;
      const k = nearestWalkable(grid, x, z, grid.cell, y, comp);
      if (k < 0) continue;
      if (!navStandClear(st, x, y, z, .55, 1.9)) continue;
      if (used.some(p => Math.hypot(p[0] - x, p[2] - z) < minGap)) continue;
      if (avoid.some(p => Math.hypot(p.x - x, p.z - z) < 20)) continue;
      const cost = ox * ox + oz * oz + 3 * (y - anchor.y) ** 2;
      if (cost < bestCost) { bestCost = cost; best = [round(x, 2), round(y, 3), round(z, 2)]; }
    }
    if (best) used.push(best);
    return best;
  };
  const pads = [[-2, 0], [2, 0], [-2, 3.5], [2, 3.5]].map(([dx, dz]) => place(dx, dz, 2.2));
  const items = [[-5, -4], [0, -5], [5, -4], [7, 3], [-7, 3]].map(([dx, dz]) => place(dx, dz, 2.5));
  if (pads.some(p => !p) || items.some(p => !p)) return null;
  for (const pad of pads) for (const item of items) {
    const d = Math.hypot(item[0] - pad[0], item[2] - pad[2]);
    if (d <= 1.9 || d >= 15.5) return null;
  }
  return {pads, items};
}

async function survey(sector) {
  const t0 = Date.now();
  const st = {sector, seed: 67, mode: 1, wave: 1, meSeat: 0, dom: {}, joy: {x: 0, y: 0}, touchBtns: {},
    warriors: [], monsters: [], projectiles: [], outEvents: [], elapsed: 0, legacyLayout: true};
  LYOKO.state = st;
  await openLyokoWorld(st, {});
  const legacy = st.towers.map(t => ({...t}));
  st.towers = [];
  st.pickups = [];
  const grid = buildNavGrid(st, {cell: sector === 4 ? 1 : 2, components: false, margin: sector === 4 ? LY_NAV.margin : 0});
  // Transfer rings take a warrior to the next ring in the list.
  if (st.terrain) {
    const rings = st.transfers.map(([x, y, z]) => nearestWalkable(grid, x, z, 3, y));
    rings.forEach((a, i) => {
      const b = rings[(i + 1) % rings.length];
      if (a < 0 || b < 0) return;
      if (!grid.links.has(a)) grid.links.set(a, []);
      grid.links.get(a).push({to: b, cost: 4});
      if (!grid.links.has(b)) grid.links.set(b, []);
      grid.links.get(b).push({to: a, cost: 40});   // reverse travel needs the full ring loop or flight
    });
  }
  navComponents(st, grid);
  const mainComp = grid.sizes.indexOf(Math.max(...grid.sizes));
  const walkable = [];
  for (let k = 0; k < grid.comp.length; k++) if (grid.comp[k] === mainComp) walkable.push(k);
  // Candidate pool on a stride, then validate.
  const stride = 1;
  const pool = [];
  for (const k of walkable) {
    const i = k % grid.w, j = (k - i) / grid.w;
    if (i % stride || j % stride) continue;
    const s = navPoint(grid, k);
    const ok = validateSite(st, grid, mainComp, s);
    if (ok) pool.push({...s, k, support: ok.support});
  }
  // Always consider the historical sites so existing play remains available.
  for (const site of legacy) {
    const k = nearestWalkable(grid, site.x, site.z, 2.5, site.y, mainComp);
    if (k < 0) continue;
    const s = {...navPoint(grid, k), x: site.x, z: site.z, y: site.y};
    const ok = validateSite(st, grid, mainComp, s);
    if (ok && !pool.some(p => Math.hypot(p.x - s.x, p.z - s.z) < 1)) pool.push({...s, k, support: ok.support, legacy: true});
  }
  if (pool.length < 2) throw Error("not enough valid tower sites in sector " + sector);
  // A tower must not cut its own doorway off from the main floor, nor (in Carthage, which
  // is crossed on foot) wall off part of the sector by standing in a corridor mouth.
  // Edges do not depend on towers, so tower copies share the base grid's edge cache.
  const withTowers = list => {
    const copy = {...grid, heights: grid.heights.slice()};
    st.towers = list;
    navBlockTowers(st, copy, {clearEdges: false, components: false});
    st.towers = [];
    navComponents(st, copy);
    return copy;
  };
  const doorOpen = (g, site) => {
    const k = nearestWalkable(g, site.x, site.z + 8.4, g.cell * 1.5, site.y);
    const largest = g.sizes.indexOf(Math.max(...g.sizes));
    return k >= 0 && g.comp[k] === largest;
  };
  const mainSize = grid.sizes[mainComp];
  const cutOff = g => {
    let lost = 0;
    for (let k = 0; k < grid.heights.length; k++) if (grid.comp[k] === mainComp && !Number.isFinite(g.heights[k])) lost++;
    return mainSize - lost - Math.max(...g.sizes);
  };
  const splitLimit = Math.max(40, mainSize * .01);
  const verdict = new Map();
  const acceptable = p => {
    if (!verdict.has(p)) {
      const g = withTowers([p]);
      const open = doorOpen(g, p), cut = sector === 4 ? cutOff(g) : 0;
      if (process.env.SURVEY_DEBUG) console.log("  site", p.x, round(p.y, 2), p.z, "door", open, "cut", cut, "limit", Math.round(splitLimit));
      verdict.set(p, open && cut <= splitLimit);
    }
    return verdict.get(p);
  };
  // Spread the sites out: farthest-point sampling seeded by the best-supported legacy site,
  // testing each pick for the conditions above before it is taken.
  const seeds = [...pool.filter(p => p.legacy), ...pool.slice().sort((a, b) => b.support - a.support)];
  const first = seeds.find(acceptable);
  if (!first) throw Error("not enough reachable tower sites in sector " + sector);
  const sites = [first];
  while (sites.length < CFG.maxSites) {
    const scored = [];
    for (const p of pool) {
      if (verdict.get(p) === false) continue;
      const gap = Math.min(...sites.map(s => Math.hypot(s.x - p.x, s.z - p.z)));
      if (gap >= CFG.minSiteGap) scored.push([gap * (.8 + .2 * p.support), p]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    const best = scored.find(([, p]) => acceptable(p));
    if (!best) break;
    sites.push(best[1]);
  }
  for (const s of pool.filter(p => p.legacy)) {
    if (!sites.includes(s) && sites.length < CFG.maxSites + 2 && acceptable(s)) sites.push(s);
  }
  if (sites.length < 2) throw Error("not enough reachable tower sites in sector " + sector);
  // Navigable distance fields from each site's door approach.
  const doorCell = s => nearestWalkable(grid, s.x, s.z + 8.4, grid.cell * 1.5, s.y, mainComp);
  const fields = sites.map(s => navDistances(st, grid, doorCell(s)));
  // Practical diameter over a spread sample of the main floor.
  const sample = [];
  const sampleStride = Math.max(1, Math.floor(walkable.length / 160));
  for (let n = 0; n < walkable.length; n += sampleStride) sample.push(navPoint(grid, walkable[n]));
  let diameter = 0;
  sites.forEach((s, i) => {
    for (const p of sample) diameter = Math.max(diameter, practical(st, fields[i], grid, s, p));
  });
  // A second sweep from the sample point farthest from site 0 tightens the estimate.
  const far = sample.reduce((a, p) => (practical(st, fields[0], grid, sites[0], p) > practical(st, fields[0], grid, sites[0], a) ? p : a), sample[0]);
  const farField = navDistances(st, grid, nearestWalkable(grid, far.x, far.z, 3, far.y, mainComp));
  for (const p of sample) diameter = Math.max(diameter, practical(st, farField, grid, far, p));
  diameter = Math.min(diameter, 2 * (st.mapRadius || 140));
  // Ordered tower pairs, measured with both towers standing.
  const pairs = [];
  for (let a = 0; a < sites.length; a++) for (let b = 0; b < sites.length; b++) {
    if (a === b) continue;
    const g = withTowers([sites[a], sites[b]]);
    if (!doorOpen(g, sites[a]) || !doorOpen(g, sites[b])) continue;
    const field = navDistances(st, g, nearestWalkable(g, sites[a].x, sites[a].z + 8.4, g.cell * 1.5, sites[a].y));
    const sep = practical(st, field, g, sites[a], {...sites[b], z: sites[b].z + 8.4});
    if (Number.isFinite(sep)) pairs.push({a, b, sep, grid: g, field});
  }
  pairs.sort((p, q) => q.sep - p.sep);
  if (process.env.SURVEY_DEBUG) {
    console.log("  sites", sites.map(s => `(${s.x},${round(s.y, 1)},${s.z})`).join(" "), "diameter", round(diameter, 1));
    console.log("  pairs", pairs.map(p => `${p.a}>${p.b}:${Math.round(p.sep)}`).join(" "));
  }
  let threshold = CFG.separation * diameter;
  let chosen = pairs.filter(p => p.sep >= threshold);
  // Where the geography cannot provide enough widely separated pairs, relax only as far as
  // the fourth-best ordered pair (two site pairs, both ways round), never below 45% of the
  // diameter unless only two pairs exist.
  if (chosen.length < 4) {
    threshold = Math.max(.45 * diameter, pairs[Math.min(pairs.length - 1, 3)]?.sep ?? 0);
    chosen = pairs.filter(p => p.sep >= threshold);
  }
  if (chosen.length < 2) chosen = pairs.slice(0, 2);
  // Arrival areas for each pair.
  const layouts = [];
  for (const pair of chosen) {
    const corrupt = sites[pair.a], clean = sites[pair.b];
    const g = pair.grid, largest = g.sizes.indexOf(Math.max(...g.sizes));
    const cleanField = navDistances(st, g, nearestWalkable(g, clean.x, clean.z + 8.4, g.cell * 1.5, clean.y));
    const options = [];
    let tier = -1;
    for (const [lo, hi] of [CFG.spawnRange, [.6, .95], [.5, 1.0]]) {
      tier++;
      for (const p of sample.concat(walkable.filter((_, n) => n % Math.max(1, Math.floor(walkable.length / 1600)) === 0).map(k => navPoint(grid, k)))) {
        const kp = nearestWalkable(g, p.x, p.z, g.cell, p.y);
        if (kp < 0 || g.comp[kp] !== largest) continue;   // the arrival floor reaches both doors
        const d = practical(st, pair.field, g, corrupt, p);
        if (d < lo * diameter || d > hi * diameter) continue;
        const toClean = practical(st, cleanField, g, clean, p);
        if (toClean < Math.max(30, .25 * diameter)) continue;
        options.push({p, d, toClean, score: -Math.abs(d / diameter - .8) * 100 + Math.min(toClean, 120) * .05});
      }
      if (options.length) break;
    }
    options.sort((x, y) => y.score - x.score);
    for (const option of options.slice(0, 40)) {
      const anchor = option.p;
      const arrival = arrivalLayout(st, grid, mainComp, anchor, [corrupt, clean]);
      if (!arrival) continue;
      layouts.push({t: [pair.a, pair.b], sep: round(pair.sep, 1), spawn: round(option.d, 1), toClean: round(option.toClean, 1), tier, ...arrival});
      break;
    }
  }
  if (!layouts.length) throw Error("no layout in sector " + sector);
  // Arrivals outside the 70-90% band are kept only where the band yields fewer than two layouts.
  if (layouts.filter(l => l.tier === 0).length >= 2) {
    for (let i = layouts.length - 1; i >= 0; i--) if (layouts[i].tier !== 0) layouts.splice(i, 1);
  }
  for (const l of layouts) delete l.tier;
  const name = LY_SECTORS[sector].name;
  console.log(`${name}: ${pool.length} valid cells, ${sites.length} sites, diameter ${diameter.toFixed(1)}, ` +
    `${layouts.length} layouts (min sep ${Math.min(...layouts.map(l => l.sep)).toFixed(1)} = ${(Math.min(...layouts.map(l => l.sep)) / diameter * 100).toFixed(0)}%) ` +
    `in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return {
    name, diameter: round(diameter, 1), cell: grid.cell,
    sites: sites.map(s => [round(s.x, 2), round(s.y, 3), round(s.z, 2)]),
    support: sites.map(s => round(s.support, 2)),
    layouts,
  };
}

async function main() {
  const sectors = [];
  const only = process.env.SURVEY_ONLY != null ? +process.env.SURVEY_ONLY : -1;
  for (let sector = 0; sector < 5; sector++) if (only < 0 || only === sector) sectors.push(await survey(sector));
  if (only >= 0) { console.log("SURVEY_ONLY: not writing"); return; }
  const out = {version: 1, generator: "tools/build_lyoko_tower_sites.cjs", config: CFG, sectors};
  fs.writeFileSync(path.join(assets, "tower-sites.json"), JSON.stringify(out));
  console.log("wrote", path.join(assets, "tower-sites.json"));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
