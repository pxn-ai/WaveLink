// Survey the five Code Lyoko sectors for co-op tower layouts.
//   node tools/games/lyoko/build_lyoko_tower_sites.cjs
// For each sector this builds the walkable grid used by gameplay (lyoko-nav.js),
// validates tower sites against the supplied terrain and the tower's own root
// collision, measures navigable separations and selects team arrival areas.
// For a scale-only migration, set SURVEY_REBASE_FROM to a saved prior tower-sites.json.
// Output: wavelink/web/static/models/lyoko/tower-sites.json (read by the game and the hub).
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const root = path.resolve(__dirname, "../../../wavelink/web/static");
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
  separation: .65,          // unchanged Carthage survey target
  spawnRange: [.70, .90],   // preferred team distance from the corrupted tower
  maxSites: 14,            // broader surface candidates; Carthage keeps the old search
  minSiteGap: 18,
  transferGap: 9,           // keep rings free
  transferCost: 4,          // distance-equivalent cost of an explicit forward ring interaction
  surfacePercentile: .25,  // target the best quartile of valid, spawnable pairs
  surfaceMaxRatio: .83,    // target at least 75% of the longest validated route
  minPhysicalSep: [135, 150, 125, 135],      // towers in different regions, not opposite sides of one wall
  minSpawnRed: 48,         // includes margin for the spread of individual pads
  minSpawnClean: 33,
  minSpawnRoute: 34,       // route cost kept meaningful even if a ring is nearby
};

const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
const persistedSite=(x,y,z)=>({x:round(x,2),y:round(y,3),z:round(z,2)});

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

function surfaceAccessDistance(field, grid, to) {
  const k = nearestWalkable(grid, to.x, to.z, grid.cell * 1.5, to.y);
  return k >= 0 ? field[k] : Infinity;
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

async function survey(sector, previous) {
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
    const rings = st.transfers.map(([x, y, z]) => {
      const k = nearestWalkable(grid, x, z, 1.95, y);
      return k >= 0 && Math.abs(navPoint(grid, k).y - y) < 1.9 ? k : -1;
    });
    rings.forEach((a, i) => {
      const b = rings[(i + 1) % rings.length];
      if (a < 0 || b < 0) return;
      if (!grid.links.has(a)) grid.links.set(a, []);
      grid.links.get(a).push({to: b, cost: CFG.transferCost});
    });
  }
  navComponents(st, grid);
  const mainComp = grid.sizes.indexOf(Math.max(...grid.sizes));
  const backwards = g => {
    const links = new Map();
    for (const [from, outgoing] of g.links) for (const {to, cost} of outgoing) {
      if (!links.has(to)) links.set(to, []);
      links.get(to).push({to:from, cost});
    }
    return {...g, links};
  };
  const walkable = [];
  for (let k = 0; k < grid.comp.length; k++) if (grid.comp[k] === mainComp) walkable.push(k);
  if (st.terrain && previous) {
    // For a geometry-only resize retain site pairs and lobby layout indices. Repair
    // deployment points only when the new walk grid or pickup reach requires it.
    const ratio = LY_SURFACE_SCALE / (previous.worldScale ?? 1);
    const transform = point => point.map(v => Math.round(v * ratio * 10000) / 10000);
    const sites = previous.sites.map(transform);
    const doorCell = (g,[x,y,z]) => nearestWalkable(g,x,z+8.4,g.cell*1.5,y);
    let repaired=0;
    const layouts = previous.layouts.map((layout, index) => {
      const [red,clean] = layout.t.map(i=>sites[i]);
      const towers = [red,clean].map(([x,y,z])=>({x,y,z}));
      const g = {...grid, heights:grid.heights.slice(), edge:new Map(),links:new Map()};
      st.towers=towers;
      navBlockTowers(st,g,{components:false});
      st.towers=[];
      for (const [from, links] of grid.links) {
        if (!Number.isFinite(g.heights[from]) || links.some(({to})=>!Number.isFinite(g.heights[to]))) {
          throw Error(`Sector ${sector} layout ${index}: resized tower blocks a transfer`);
        }
        g.links.set(from,links);
      }
      for (const [x,y,z] of [red,clean]) {
        const floor=groundHeightAt(st,x,y+.8,z+5.85,0,true);
        if (floor==null || Math.abs(floor-y)>=1) throw Error(`Sector ${sector} layout ${index}: doorway left the floor`);
      }
      const a=doorCell(g,red), b=doorCell(g,clean);
      const da=navDistances(st,g,a)[b], db=navDistances(st,g,b)[a];
      if(!Number.isFinite(da)||!Number.isFinite(db)) throw Error(`Sector ${sector} layout ${index}: no two-way tower route`);
      const reverse=backwards(g);
      const toRed=navDistances(st,reverse,a),toClean=navDistances(st,reverse,b);
      const pointKey=([x,y,z])=>nearestWalkable(g,x,z,g.cell,y);
      const valid=arrival=>arrival && arrival.pads.every(point=>{
        const [x,y,z]=point,k=pointKey(point);
        return k>=0 && Math.abs(g.heights[k]-y)<1.65 && navStandClear(st,x,y,z,.55,1.9) &&
          Math.hypot(x-red[0],z-red[2])>=CFG.minSpawnRed &&
          Math.hypot(x-clean[0],z-clean[2])>=CFG.minSpawnClean &&
          Number.isFinite(toRed[k]) && Number.isFinite(toClean[k]) &&
          Math.min(toRed[k],toClean[k])>=CFG.minSpawnRoute-5 &&
          arrival.items.every(([px,,pz])=>{
            const d=Math.hypot(x-px,z-pz); return d>1.9 && d<15.5;
          });
      });
      let arrival={pads:layout.pads.map(transform),items:layout.items.map(transform)};
      if(!valid(arrival)) {
        repaired++;
        const [x,,z]=arrival.pads[0];
        const anchors=walkable.filter(k=>Number.isFinite(toRed[k]) && Number.isFinite(toClean[k]))
          .map(k=>navPoint(g,k)).sort((p,q)=>Math.hypot(p.x-x,p.z-z)-Math.hypot(q.x-x,q.z-z));
        arrival=null;
        for(const p of anchors.slice(0,100)) {
          const next=arrivalLayout(st,g,-1,p,towers);
          if(valid(next)){arrival=next;break;}
        }
        if(!arrival) throw Error(`Sector ${sector} layout ${index}: could not fit a reachable deployment near the old one`);
      }
      const pad=pointKey(arrival.pads[0]);
      return {t:layout.t,sep:round(Math.min(da,db),1),spawn:round(toRed[pad],1),toClean:round(toClean[pad],1),
        routeAB:round(da,1),routeBA:round(db,1),physicalSep:round(Math.hypot(red[0]-clean[0],red[2]-clean[2]),1),...arrival};
    });
    console.log(`${previous.name}: retained ${layouts.length} ordered tower pairs; adjusted ${repaired} deployment areas`);
    return {...previous,worldScale:LY_SURFACE_SCALE,diameter:round(previous.diameter*ratio,1),sites,layouts};
  }

  // Candidate pool on a stride, then validate.
  const stride = 1;
  const pool = [];
  const surveyed = new Set();
  for (const k of walkable) {
    const i = k % grid.w, j = (k - i) / grid.w;
    if (i % stride || j % stride) continue;
    const p = navPoint(grid, k);
    // A finer placement survey for the two narrow sectors; traversal still uses
    // the same two-unit grid, collision geometry, and transfer anchors.
    const offsets=st.terrain && (sector===0 || sector===3)
      ? [[0,0],[1,0],[0,1],[1,1]] : [[0,0]];
    for(const [dx,dz] of offsets) {
      const x=p.x+dx,z=p.z+dz,key=x+":"+z;
      if(surveyed.has(key)) continue;
      surveyed.add(key);
      const y=dx||dz?groundHeightAt(st,x,p.y+1.2,z,0,true):p.y;
      if(y==null || Math.abs(y-p.y)>.95) continue;
      const s=st.terrain?persistedSite(x,y,z):{x,y,z};
      const ok=validateSite(st,grid,mainComp,s);
      if(ok) pool.push({...s,k,support:ok.support});
    }
  }
  // Always consider the historical sites so existing play remains available.
  for (const site of legacy) {
    const k = nearestWalkable(grid, site.x, site.z, 2.5, site.y, mainComp);
    if (k < 0) continue;
    const s = st.terrain?persistedSite(site.x,site.y,site.z):{x:site.x,y:site.y,z:site.z};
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
    copy.ringsClear=[...grid.links].every(([from, edges])=>Number.isFinite(copy.heights[from])
      && edges.every(({to})=>Number.isFinite(copy.heights[to])));
    copy.links=new Map([...grid.links].filter(([from])=>Number.isFinite(copy.heights[from]))
      .map(([from,edges])=>[from,edges.filter(({to})=>Number.isFinite(copy.heights[to]))]));
    navComponents(st, copy);
    return copy;
  };
  const doorOpen = (g, site) => {
    const k = nearestWalkable(g, site.x, site.z + 8.4, g.cell * 1.5, site.y);
    const doorY=groundHeightAt(st,site.x,site.y+.8,site.z+5.85,0,true);
    if(doorY==null || Math.abs(doorY-site.y)>1) return false;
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
      verdict.set(p, open && cut <= splitLimit && g.ringsClear);
    }
    return verdict.get(p);
  };
  // Spread the sites out: farthest-point sampling seeded by the best-supported legacy site,
  // testing each pick for the conditions above before it is taken.
  const seeds = [...pool.filter(p => p.legacy), ...pool.slice().sort((a, b) => b.support - a.support)];
  const first = seeds.find(acceptable);
  if (!first) throw Error("not enough reachable tower sites in sector " + sector);
  const sites = [first];
  const siteCap = st.terrain ? CFG.maxSites : 8;
  while (sites.length < siteCap) {
    const scored = [];
    for (const p of pool) {
      if (verdict.get(p) === false) continue;
      const gap = Math.min(...sites.map(s => Math.hypot(s.x - p.x, s.z - p.z)));
      if (gap >= (st.terrain ? (sector===0 || sector===3 ? 12 : CFG.minSiteGap) : 22)) scored.push([gap * (.8 + .2 * p.support), p]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    const best = scored.find(([, p]) => acceptable(p));
    if (!best) break;
    sites.push(best[1]);
  }
  for (const s of pool.filter(p => p.legacy)) {
    if (!sites.includes(s) && sites.length < siteCap + 2 && acceptable(s)) sites.push(s);
  }
  if (sites.length < 2) throw Error("not enough reachable tower sites in sector " + sector);
  // Navigable distance fields from each site's door approach.
  const doorCellOn = (g,s,comp=-1) => nearestWalkable(g,s.x,s.z+8.4,g.cell*1.5,s.y,comp);
  const doorCell = s => doorCellOn(grid,s,mainComp);
  if (sector===3) {
    // Farthest-point sampling alone can pick both ends of a fast transfer shortcut.
    // Rank the denser Mountain pool by usable distance in both directions first.
    const metrics=pool.map(p=>({p, k:doorCell(p)})).filter(q=>q.k>=0);
    const distances=new Map();
    for(const {k} of metrics) if(!distances.has(k)) distances.set(k,navDistances(st,grid,k));
    const best=[];
    for(let i=0;i<metrics.length;i++) for(let j=0;j<i;j++) {
      const a=metrics[i],b=metrics[j],physical=Math.hypot(a.p.x-b.p.x,a.p.z-b.p.z);
      if(physical<CFG.minPhysicalSep[sector]) continue;
      const sep=Math.min(distances.get(a.k)[b.k],distances.get(b.k)[a.k]);
      if(Number.isFinite(sep)) best.push({a:a.p,b:b.p,sep,physical});
    }
    const accepted=[];
    const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
    for(const {a,b} of best.sort((u,v)=>v.sep-u.sep || v.physical-u.physical)) {
      if(accepted.some(([x,y])=>Math.min(Math.max(gap(x,a),gap(y,b)),Math.max(gap(x,b),gap(y,a)))<9)) continue;
      if(!acceptable(a) || !acceptable(b)) continue;
      accepted.push([a,b]);
      for(const p of [a,b]) if(!sites.includes(p)) sites.push(p);
      if(accepted.length===5) break;
    }
  }
  const fields = sites.map(s => navDistances(st, grid, doorCell(s)));
  // Practical diameter over a spread sample of the main floor.
  const sample = [];
  const sampleStride = Math.max(1, Math.floor(walkable.length / 160));
  for (let n = 0; n < walkable.length; n += sampleStride) sample.push(navPoint(grid, walkable[n]));
  let diameter = 0;
  sites.forEach((s, i) => {
    for (const p of sample) diameter = Math.max(diameter, surfaceAccessDistance(fields[i], grid, p));
  });
  // A second sweep from the sample point farthest from site 0 tightens the estimate.
  const far = sample.reduce((a, p) => (surfaceAccessDistance(fields[0], grid, p) > surfaceAccessDistance(fields[0], grid, a) ? p : a), sample[0]);
  const farField = navDistances(st, grid, nearestWalkable(grid, far.x, far.z, 3, far.y, mainComp));
  for (const p of sample) diameter = Math.max(diameter, surfaceAccessDistance(farField, grid, p));
  diameter = Math.min(diameter, 2 * (st.mapRadius || 140));
  // Ordered tower pairs, measured with both towers standing.
  const pairs = [];
  for (let a = 0; a < sites.length; a++) for (let b = 0; b < sites.length; b++) {
    if (a === b || (st.terrain && Math.hypot(sites[a].x-sites[b].x,sites[a].z-sites[b].z)<CFG.minPhysicalSep[sector])) continue;
    const g = withTowers([sites[a], sites[b]]);
    if (!g.ringsClear || !doorOpen(g, sites[a]) || !doorOpen(g, sites[b])) continue;
    const ka=doorCellOn(g,sites[a]), kb=doorCellOn(g,sites[b]);
    const field = navDistances(st, g, ka);
    const reverse = st.terrain ? backwards(g) : g;
    const fromSpawnToRed = st.terrain ? navDistances(st, reverse, ka) : field;
    const directionalSep = field[kb], reverseSep = fromSpawnToRed[kb];
    const sep = Math.min(directionalSep, reverseSep);
    if (Number.isFinite(sep)) pairs.push({a, b, sep, directionalSep, reverseSep, grid: g, reverse, field:fromSpawnToRed});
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
  // Evaluate arrival validity before imposing the surface percentile. A widely separated
  // pair that leaves no defensible point to deploy all four seats is not a valid layout.
  if (st.terrain) chosen=pairs;
  // Arrival areas for each pair.
  const layouts = [];
  for (const pair of chosen) {
    const corrupt = sites[pair.a], clean = sites[pair.b];
    const g = pair.grid, largest = g.sizes.indexOf(Math.max(...g.sizes));
    const cleanField = navDistances(st, pair.reverse, doorCellOn(g,clean));
    const options = [];
    let tier = -1;
    const bands=st.terrain?[[CFG.minSpawnRoute / diameter, Infinity]]:[CFG.spawnRange,[.6,.95],[.5,1.0]];
    for (const [lo, hi] of bands) {
      tier++;
      for (const p of sample.concat(walkable.filter((_, n) => n % Math.max(1, Math.floor(walkable.length / 1600)) === 0).map(k => navPoint(grid, k)))) {
        const kp = nearestWalkable(g, p.x, p.z, g.cell, p.y);
        if (kp < 0 || g.comp[kp] !== largest) continue;   // the arrival floor reaches both doors
        if (st.terrain && (Math.hypot(corrupt.x-p.x,corrupt.z-p.z)<CFG.minSpawnRed+5
          || Math.hypot(clean.x-p.x,clean.z-p.z)<CFG.minSpawnClean+5)) continue;
        const d = pair.field[kp];
        if (d < lo * diameter || d > hi * diameter) continue;
        const toClean = cleanField[kp];
        if (!Number.isFinite(toClean) || toClean < (st.terrain?CFG.minSpawnRoute:Math.max(30,.25*diameter))) continue;
        const target=Math.min(.8*diameter,Math.max(72,pair.sep*.92));
        options.push({p, d, toClean, score:st.terrain
          ? -Math.abs(d-target)*.55 + Math.min(toClean,180)*.28
          : -Math.abs(d/diameter-.8)*100+Math.min(toClean,120)*.05});
      }
      if (options.length) break;
    }
    // The nominated Forest deployment anchors completed both ground-only code
    // runs through actual movement/tower interactions, including near ledges.
    // They still undergo the normal geometry and spawn checks; scoring takes
    // over if the terrain changes and the anchors are no longer candidates.
    const preferred=sector===0 ? [
      {red:[2.17,-4.83], clean:[2.17,-170.83], x:17.17,z:-126.83},
      {red:[2.17,-170.83], clean:[-5.83,27.17], x:25.17,z:53.17},
    ].find(p=>Math.hypot(corrupt.x-p.red[0],corrupt.z-p.red[1])<.1 &&
      Math.hypot(clean.x-p.clean[0],clean.z-p.clean[1])<.1) : null;
    const pinned=p=>preferred && Math.hypot(p.x-preferred.x,p.z-preferred.z)<.1 ? 1 : 0;
    options.sort((x, y) => pinned(y.p)-pinned(x.p) || y.score-x.score);
    for (const option of options.slice(0, st.terrain?85:40)) {
      const anchor = option.p;
      const arrival = arrivalLayout(st, g, largest, anchor, [corrupt, clean]);
      if (!arrival) continue;
      const deploy = st.terrain ? arrival.pads.map(([x,y,z]) => ({
        red: Math.hypot(x-corrupt.x,z-corrupt.z), clean: Math.hypot(x-clean.x,z-clean.z),
        k: nearestWalkable(g, x, z, g.cell, y, largest),
      })) : [];
      if (deploy.some(({red,clean,k})=>red<CFG.minSpawnRed || clean<CFG.minSpawnClean ||
        k<0 || !Number.isFinite(pair.field[k]) || !Number.isFinite(cleanField[k]) ||
        pair.field[k]<CFG.minSpawnRoute-5 || cleanField[k]<CFG.minSpawnRoute-5)) continue;
      layouts.push({t: [pair.a, pair.b], sep: round(pair.sep, 1), spawn: round(option.d, 1), toClean: round(option.toClean, 1), tier,
        ...(st.terrain ? {routeAB:round(pair.directionalSep,1), routeBA:round(pair.reverseSep,1),
          physicalSep:round(Math.hypot(corrupt.x-clean.x,corrupt.z-clean.z),1)} : {}), ...arrival});
      break;
    }
  }
  if (!layouts.length) throw Error("no layout in sector " + sector);
  if (st.terrain) {
    // Choose the best quartile of distinct tower pairs. Preserve random tower assignment
    // in both orientations whenever safe, and prefer at least two distinct site pairs.
    const ranked=[...new Map(layouts.map(l=>[l.t.slice().sort((a,b)=>a-b).join(":"),l.sep]))]
      .sort((a,b)=>b[1]-a[1]);
    const top=ranked.slice(0,Math.min(4,Math.max(2,Math.ceil(ranked.length*CFG.surfacePercentile))));
    const eligible=top.filter(([,sep])=>sep>=ranked[0][1]*CFG.surfaceMaxRatio);
    const keep=new Set((eligible.length>=2?eligible:top.slice(0,2)).map(([key])=>key));
    for(let i=layouts.length-1;i>=0;i--) if(!keep.has(layouts[i].t.slice().sort((a,b)=>a-b).join(":"))) layouts.splice(i,1);
  }
  // Arrivals outside the 70-90% band are kept only where Carthage has too few alternatives.
  if (!st.terrain && layouts.filter(l => l.tier === 0).length >= 2) {
    for (let i = layouts.length - 1; i >= 0; i--) if (layouts[i].tier !== 0) layouts.splice(i, 1);
  }
  for (const l of layouts) delete l.tier;
  const name = LY_SECTORS[sector].name;
  console.log(`${name}: ${pool.length} valid cells, ${sites.length} sites, diameter ${diameter.toFixed(1)}, ` +
    `${layouts.length} layouts (min sep ${Math.min(...layouts.map(l => l.sep)).toFixed(1)} = ${(Math.min(...layouts.map(l => l.sep)) / diameter * 100).toFixed(0)}%) ` +
    `in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return {
    name, diameter: round(diameter, 1), cell: grid.cell,
    ...(st.terrain ? {worldScale: LY_SURFACE_SCALE} : {}),
    sites: sites.map(s => [round(s.x, 2), round(s.y, 3), round(s.z, 2)]),
    support: sites.map(s => round(s.support, 2)),
    layouts,
  };
}

async function main() {
  const file=path.join(assets,"tower-sites.json");
  const only = process.env.SURVEY_ONLY != null ? +process.env.SURVEY_ONLY : -1;
  const before=process.env.SURVEY_REBASE_FROM && JSON.parse(fs.readFileSync(process.env.SURVEY_REBASE_FROM,"utf8"));
  if(before && (before.version!==2 || before.sectors?.length!==5)) throw Error("Expected version-2 prior survey");
  const preserveCarthage=process.env.SURVEY_REBUILD_CARTHAGE!=="1";
  const existing=preserveCarthage && fs.existsSync(file)?JSON.parse(fs.readFileSync(file,"utf8")).sectors[4]:null;
  const sectors = [];
  for (let sector = 0; sector < 5; sector++) if (only < 0 || only === sector) {
    if(sector===4 && only<0 && existing) sectors.push(existing);
    else sectors.push(await survey(sector,before?.sectors[sector]));
  }
  if(only>=0 && process.env.SURVEY_WRITE!=="1") {console.log("SURVEY_ONLY: not writing");return;}
  const output={version:2,generator:"tools/games/lyoko/build_lyoko_tower_sites.cjs",config:CFG,sectors};
  if(only>=0) {
    const previous=JSON.parse(fs.readFileSync(file,"utf8"));
    if(previous.version!==output.version || previous.sectors.length!==5 || only>=5)
      throw Error("Partial survey requires existing version-2 data and a valid sector");
    output.sectors=previous.sectors.slice();
    output.sectors[only]=sectors[0];
  }
  const tmp=file+"."+process.pid+".tmp";
  fs.writeFileSync(tmp,JSON.stringify(output));
  fs.renameSync(tmp,file);
  console.log("wrote",file);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
