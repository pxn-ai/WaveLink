// Walkable navigation grid shared by the runtime (Carthage AI routes) and the
// offline tower survey (tools/games/lyoko/build_lyoko_tower_sites.cjs). Cells test the same
// floor queries and capsule contacts used by gameplay physics.
const LY_NAV = {
  cell: 1.0,          // Carthage runtime cell size in game units
  surveyCell: 2.0,    // open-sector survey cell size
  step: 1.05,         // maximum floor change between neighbouring cells, per unit of distance
  hop: 1.7,           // ledges up to this height are crossed with a short hop
  trunk: 3.0,         // tower trunk (r 1.8) plus its base flare: never walkable, even inside the shell
  margin: .3,         // Carthage cells stay this far inside floor outlines
  radius: .46,        // warrior capsule radius
  height: 1.82,       // warrior capsule height
};

// A light-weight terrain view over the Carthage solid collision for segment tests.
function navSolidSets(st) {
  const sets = [];
  if (st.terrain) {
    sets.push({coords: st.terrain.walls, cells: st.terrain.wallCells});
    if (st.terrain.hull?.length) sets.push({coords: st.terrain.hull, cells: st.terrain.hullCells});
  }
  if (st.carthageSolid) sets.push(st.carthageSolid);
  return sets;
}

function navSegmentBlocked(st, a, b) {
  for (const set of navSolidSets(st)) {
    if (sectorWallHit({walls: set.coords, wallCells: set.cells}, a, b) < .995) return true;
  }
  if (!st.terrain && st.colliders?.length) return monsterLineBlocked({colliders: st.colliders}, a, b);
  return false;
}

// True when an upright warrior capsule fits at the given feet position.
function navStandClear(st, x, y, z, radius = LY_NAV.radius, height = LY_NAV.height, opts = {}) {
  const probe = {x, y: y + .03, z};
  const actor = {alive: true, inTower: false};
  // Tower roots are handled separately (navBlockTowers) with a step-over allowance.
  const saved = {warriors: st.warriors, monsters: st.monsters, pickups: st.pickups, allyAelita: st.allyAelita, orphans: st.orphans,
    towers: st.towers};
  st.warriors = []; st.monsters = []; st.pickups = []; st.allyAelita = null; st.orphans = [];
  if (!opts.withTowers) st.towers = [];
  try { worldContacts(st, probe, radius, height, actor); }
  finally { Object.assign(st, saved); }
  return Math.hypot(probe.x - x, probe.z - z) < (opts.slack ?? .3) && probe.y >= y - .05 && probe.y < y + .35;
}

function buildNavGrid(st, opts = {}) {
  const cell = opts.cell ?? (st.terrain ? LY_NAV.surveyCell : LY_NAV.cell);
  const reach = st.mapRadius ?? 140;
  const minX = opts.minX ?? -reach, maxX = opts.maxX ?? reach;
  const minZ = opts.minZ ?? -reach, maxZ = opts.maxZ ?? reach;
  const w = Math.max(1, Math.ceil((maxX - minX) / cell) + 1), h = Math.max(1, Math.ceil((maxZ - minZ) / cell) + 1);
  const heights = new Float32Array(w * h).fill(NaN);
  const floorY = (st.killY ?? -1e9) + .5;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = minX + i * cell, z = minZ + j * cell;
    const y = groundHeightAt(st, x, opts.top ?? 400, z, 0, true);
    if (y == null || y < floorY) continue;
    // Keep cells a little inside floor edges so a walker's continuous floor test agrees.
    const m = opts.margin ?? 0;
    if (m > 0 && [[m, 0], [-m, 0], [0, m], [0, -m]].some(([dx, dz]) => {
      const h = groundHeightAt(st, x + dx, y + .6, z + dz, 0, true);
      return h == null || Math.abs(h - y) > .6;
    })) continue;
    if (opts.capsule !== false && !navStandClear(st, x, y, z)) continue;
    heights[j * w + i] = y;
  }
  const grid = {cell, minX, minZ, w, h, heights, links: new Map(), comp: null};
  // Undirected 8-neighbour edges are evaluated lazily and cached per cell pair.
  grid.edge = new Map();
  if (opts.components !== false) navComponents(st, grid);
  return grid;
}

function navIndex(grid, x, z) {
  const i = Math.round((x - grid.minX) / grid.cell), j = Math.round((z - grid.minZ) / grid.cell);
  if (i < 0 || j < 0 || i >= grid.w || j >= grid.h) return -1;
  return j * grid.w + i;
}

function navPoint(grid, k) {
  const i = k % grid.w, j = (k - i) / grid.w;
  return {x: grid.minX + i * grid.cell, y: grid.heights[k], z: grid.minZ + j * grid.cell};
}

function navCanStep(st, grid, a, b) {
  const key = a < b ? a * 4294967296 + b : b * 4294967296 + a;
  const known = grid.edge.get(key);
  if (known !== undefined) return known;
  const p = navPoint(grid, a), q = navPoint(grid, b);
  const run = Math.hypot(q.x - p.x, q.z - p.z);
  const rise = Math.abs(q.y - p.y);
  let ok = Number.isFinite(p.y) && Number.isFinite(q.y) && rise <= LY_NAV.hop;
  if (ok) ok = navWalkLink(st, p, q, run) || (rise >= .3 && navHopLink(st, p, q));
  grid.edge.set(key, ok);
  return ok;
}

// Ordinary slopes: the midpoint is floored and the knee and chest lines are clear.
function navWalkLink(st, p, q, run) {
  if (Math.abs(q.y - p.y) > LY_NAV.step * run + .15) return false;
  const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2;
  const my = groundHeightAt(st, mx, Math.max(p.y, q.y) + .65, mz, 0, true);
  const tol = LY_NAV.step * run * .6 + .2;
  if (my == null || Math.abs(my - p.y) > tol || Math.abs(my - q.y) > tol) return false;
  for (const lift of [.55, 1.35]) {
    if (navSegmentBlocked(st, {x: p.x, y: p.y + lift, z: p.z}, {x: q.x, y: q.y + lift, z: q.z})) return false;
  }
  return true;
}

// A ledge, lip or skirt up to LY_NAV.hop is crossed with a short hop over it.
function navHopLink(st, p, q) {
  const top = Math.max(p.y, q.y), low = p.y < q.y ? p : q;
  for (const lift of [.45, 1.3]) {
    if (navSegmentBlocked(st, {x: p.x, y: top + lift, z: p.z}, {x: q.x, y: top + lift, z: q.z})) return false;
  }
  return !navSegmentBlocked(st, {x: low.x, y: low.y + .5, z: low.z}, {x: low.x, y: top + 2.2, z: low.z});
}

const LY_NAV_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function navNeighbours(st, grid, k, visit) {
  const i = k % grid.w, j = (k - i) / grid.w;
  for (const [di, dj] of LY_NAV_DIRS) {
    const ni = i + di, nj = j + dj;
    if (ni < 0 || nj < 0 || ni >= grid.w || nj >= grid.h) continue;
    const n = nj * grid.w + ni;
    if (!Number.isFinite(grid.heights[n])) {
      // Legacy Carthage uses a one-unit grid: one missing cell can be a
      // short hop. Skipping a two-unit surface cell yields a four-unit edge,
      // beyond the ground runner's gap jump; use the walkable detour instead.
      if (st.terrain) continue;
      const fi = i + 2 * di, fj = j + 2 * dj;
      if ((di && dj) || fi < 0 || fj < 0 || fi >= grid.w || fj >= grid.h) continue;
      const far = fj * grid.w + fi;
      if (Number.isFinite(grid.heights[far]) && Math.abs(grid.heights[far] - grid.heights[k]) > .3 && navCanStep(st, grid, k, far)) visit(far, 2 * grid.cell + .5);
      continue;
    }
    if (di && dj) {
      // Do not cut a corner past an unwalkable neighbour.
      if (!Number.isFinite(grid.heights[j * grid.w + ni]) || !Number.isFinite(grid.heights[nj * grid.w + i])) continue;
    }
    if (!navCanStep(st, grid, k, n)) continue;
    visit(n, (di && dj ? Math.SQRT2 : 1) * grid.cell);
  }
  for (const link of grid.links.get(k) || []) visit(link.to, link.cost);
}

function navComponents(st, grid) {
  const comp = new Int32Array(grid.w * grid.h).fill(-1);
  let next = 0;
  const sizes = [];
  for (let k = 0; k < comp.length; k++) {
    if (comp[k] >= 0 || !Number.isFinite(grid.heights[k])) continue;
    const queue = [k]; comp[k] = next; let n = 0;
    while (queue.length) {
      const c = queue.pop(); n++;
      navNeighbours(st, grid, c, m => { if (comp[m] < 0) { comp[m] = next; queue.push(m); } });
    }
    sizes.push(n); next++;
  }
  grid.comp = comp; grid.sizes = sizes;
  return comp;
}

// Binary heap keyed by f-score.
function navHeap() {
  const items = [], keys = [];
  return {
    get size() { return items.length; },
    push(item, key) {
      items.push(item); keys.push(key);
      let i = items.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (keys[p] <= keys[i]) break;
        [items[p], items[i]] = [items[i], items[p]]; [keys[p], keys[i]] = [keys[i], keys[p]];
        i = p;
      }
    },
    pop() {
      const top = items[0], last = items.pop(), lastKey = keys.pop();
      if (items.length) {
        items[0] = last; keys[0] = lastKey;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < items.length && keys[l] < keys[m]) m = l;
          if (r < items.length && keys[r] < keys[m]) m = r;
          if (m === i) break;
          [items[m], items[i]] = [items[i], items[m]]; [keys[m], keys[i]] = [keys[i], keys[m]];
          i = m;
        }
      }
      return top;
    },
  };
}

function navDistances(st, grid, starts) {
  const dist = new Float32Array(grid.w * grid.h).fill(Infinity);
  const heap = navHeap();
  for (const s of [].concat(starts)) if (s >= 0) { dist[s] = 0; heap.push(s, 0); }
  while (heap.size) {
    const k = heap.pop();
    navNeighbours(st, grid, k, (n, cost) => {
      const d = dist[k] + cost;
      if (d < dist[n]) { dist[n] = d; heap.push(n, d); }
    });
  }
  return dist;
}

function nearestWalkable(grid, x, z, maxRadius = 6, y = null, component = -1) {
  const centre = navIndex(grid, clamp(x, grid.minX, grid.minX + (grid.w - 1) * grid.cell), clamp(z, grid.minZ, grid.minZ + (grid.h - 1) * grid.cell));
  if (centre < 0) return -1;
  const ci = centre % grid.w, cj = (centre - ci) / grid.w;
  const span = Math.ceil(maxRadius / grid.cell);
  let best = -1, bestCost = Infinity;
  for (let dj = -span; dj <= span; dj++) for (let di = -span; di <= span; di++) {
    const i = ci + di, j = cj + dj;
    if (i < 0 || j < 0 || i >= grid.w || j >= grid.h) continue;
    const k = j * grid.w + i;
    if (!Number.isFinite(grid.heights[k]) || (component >= 0 && grid.comp?.[k] !== component)) continue;
    const p = navPoint(grid, k);
    const cost = Math.hypot(p.x - x, p.z - z) + (y == null ? 0 : Math.abs(p.y - y) * 2.5);
    if (cost < bestCost && Math.hypot(p.x - x, p.z - z) <= maxRadius) { best = k; bestCost = cost; }
  }
  return best;
}

function navLineWalkable(st, grid, a, b) {
  const p = navPoint(grid, a), q = navPoint(grid, b);
  const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / (grid.cell * .5)));
  let prev = a;
  for (let s = 1; s <= n; s++) {
    const k = navIndex(grid, lerp(p.x, q.x, s / n), lerp(p.z, q.z, s / n));
    if (k < 0 || !Number.isFinite(grid.heights[k])) return false;
    if (k !== prev) {
      const pi = prev % grid.w, pj = (prev - pi) / grid.w, ki = k % grid.w, kj = (k - ki) / grid.w;
      if (Math.abs(pi - ki) > 1 || Math.abs(pj - kj) > 1 || !navCanStep(st, grid, prev, k)) return false;
      prev = k;
    }
  }
  return true;
}

// A body-width corridor test: both capsule flanks, at knee and chest height, see no wall.
// String pulling uses it so smoothed routes never clip the corner they turn around.
function navLineClear(st, p, q) {
  const dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz);
  if (len < 1e-6) return true;
  const ox = -dz / len * LY_NAV.radius, oz = dx / len * LY_NAV.radius;
  for (const side of [-1, 1]) for (const lift of [.55, 1.35]) {
    if (navSegmentBlocked(st, {x: p.x + ox * side, y: p.y + lift, z: p.z + oz * side},
      {x: q.x + ox * side, y: q.y + lift, z: q.z + oz * side})) return false;
  }
  return true;
}

// A* between two world points. Returns smoothed waypoints (excluding the start) or null.
function navPath(st, grid, from, to, opts = {}) {
  if(grid.layered) return carthagePath(grid,from,to);
  const start = nearestWalkable(grid, from.x, from.z, opts.snap ?? 4, from.y);
  const goalCell = nearestWalkable(grid, to.x, to.z, opts.snap ?? 4, to.y, start >= 0 ? grid.comp?.[start] ?? -1 : -1);
  if (start < 0 || goalCell < 0) return null;
  const goal = navPoint(grid, goalCell);
  const g = new Map([[start, 0]]), parent = new Map([[start, -1]]);
  const heap = navHeap();
  heap.push(start, 0);
  let found = false, expanded = 0;
  const limit = opts.limit ?? 60000;
  while (heap.size && expanded < limit) {
    const k = heap.pop();
    if (k === goalCell) { found = true; break; }
    expanded++;
    const base = g.get(k);
    navNeighbours(st, grid, k, (n, cost) => {
      const d = base + cost;
      if (d < (g.get(n) ?? Infinity)) {
        g.set(n, d); parent.set(n, k);
        const p = navPoint(grid, n);
        heap.push(n, d + (grid.links.size ? 0 : Math.hypot(goal.x - p.x, goal.z - p.z)));
      }
    });
  }
  if (!found) return null;
  if(opts.costOnly) return {length:g.get(goalCell),goal};
  const cells = [];
  for (let k = goalCell; k !== -1; k = parent.get(k)) cells.push(k);
  cells.reverse();
  // String pulling: keep the farthest visible cell along the chain.
  const snappedStart=navPoint(grid,start);
  const out = opts.anchor && Math.hypot(from.x-snappedStart.x,from.z-snappedStart.z)>.55 ? [snappedStart] : [];
  let anchor = 0;
  while (anchor < cells.length - 1) {
    const transfer=(grid.links.get(cells[anchor])||[]).find(link=>link.to===cells[anchor+1]);
    if(transfer?.entry && transfer?.exit) {
      out.push({...transfer.entry,transfer:transfer.exit});
      anchor++;
      // A ring lands at the authored point, not its sampled grid cell. Join
      // that cell on foot before following a path smoothed from its center.
      const landing=navPoint(grid,cells[anchor]);
      if(Math.hypot(landing.x-transfer.exit.x,landing.z-transfer.exit.z)>.55) out.push(landing);
      continue;
    }
    let far = anchor + 1, boundary=cells.length-1;
    for(let i=anchor+1;i<boundary;i++) {
      if((grid.links.get(cells[i])||[]).some(link=>link.to===cells[i+1])) {boundary=i;break;}
    }
    for (let t = opts.noSmooth?anchor+1:boundary; t > anchor + 1; t--) {
      if (navLineWalkable(st, grid, cells[anchor], cells[t])
        && navLineClear(st, navPoint(grid, cells[anchor]), navPoint(grid, cells[t]))) { far = t; break; }
    }
    out.push(navPoint(grid, cells[far]));
    anchor = far;
  }
  return {points: out, length: g.get(goalCell), goal};
}

// Mark cells blocked by tower solids after the layout is known.
function navBlockTowers(st, grid, opts = {}) {
  if (!st.towerSolid) return;
  for (const site of st.towers || []) {
    for (let x = site.x - 19; x <= site.x + 10; x += grid.cell) for (let z = site.z - 9; z <= site.z + 15; z += grid.cell) {
      const k = navIndex(grid, x, z);
      if (k < 0 || !Number.isFinite(grid.heights[k])) continue;
      const p = navPoint(grid, k), probe = {x: p.x - site.x, y: p.y + .03 - site.y, z: p.z - site.z};
      // Cells inside the hollow trunk shell see no contact; the footprint rules them out.
      if (Math.hypot(probe.x, probe.z) < LY_NAV.trunk) { grid.heights[k] = NaN; continue; }
      meshContacts(probe, LY_NAV.radius, LY_NAV.height, st.towerSolid.coords, st.towerSolid.cells);
      // Low roots lift a walker (step-over); roots that push it aside, up past a hop, or down
      // (an arch or root overhead at head height) block the cell.
      const rise = probe.y - (p.y + .03 - site.y);
      if (Math.hypot(probe.x - (p.x - site.x), probe.z - (p.z - site.z)) > .25 || rise > .8 || rise < -.05) grid.heights[k] = NaN;
    }
  }
  if (opts.clearEdges !== false) grid.edge.clear();
  if (opts.components !== false) navComponents(st, grid);
}

// Runtime Carthage navigator: built once per match on the host when an AI first needs it.
function carthageNav(st) {
  if (st.sector !== 4) return null;
  if(st.carthage) return st.carthageNav??=carthageGraph(st);
  if (!st.carthageNav) {
    const grid = buildNavGrid(st, {cell: LY_NAV.cell, minX: -72, maxX: 132, minZ: -86, maxZ: 120, components: false, margin: LY_NAV.margin});
    navBlockTowers(st, grid);
    st.carthageNav = grid;
  }
  return st.carthageNav;
}

 // Surface sectors use the same floor and wall tests as the Carthage navigator.
 // Standard player transfer rings are directed links, not free flight.
function warriorNav(st) {
  if(st.sector===4) return carthageNav(st);
  if(!st.terrain) return null;
  if(!st.warriorNav) {
    const grid=buildNavGrid(st,{cell:2,components:false});
    navBlockTowers(st,grid,{components:false});
    const rings=st.transfers||[];
    for(let i=0;i<rings.length;i++) {
      const [x,y,z]=rings[i], [tx,ty,tz]=rings[(i+1)%rings.length];
      const a=nearestWalkable(grid,x,z,1.95,y), b=nearestWalkable(grid,tx,tz,1.95,ty);
      if(a>=0 && b>=0 && a!==b && Math.abs(grid.heights[a]-y)<1.9 && Math.abs(grid.heights[b]-ty)<1.9) (grid.links.get(a)||grid.links.set(a,[]).get(a)).push({
        to:b,cost:4,entry:{x,y,z},exit:{x:tx,y:ty,z:tz},
      });
    }
    st.warriorNav=grid;
  }
  return st.warriorNav;
}
