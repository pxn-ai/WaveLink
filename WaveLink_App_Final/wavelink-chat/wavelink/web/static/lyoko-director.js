// Co-op encounter director (host only). XANA keeps a bounded threat budget in play
// and spawns monsters on valid ground around each group of loyal warriors, so the
// pursuit follows the team across the sector. Clients mirror the host's roster from
// the 1 Hz monster reconciliation packet (IDs are reused only after a cool-off).
const LY_THREAT = {0: 1, 6: 2, 2: 2, 1: 3, 7: 4, 4: 4, 5: 5, 3: 7};   // Kankrelat .. Megatank
const LY_DIRECTOR = {
  minDist: 15, maxDist: 30,       // spawn ring around a group
  maxMonsters: 10,                // matches MAX_MONS in the reconciliation packet
  heavy: 5,                       // threat at or above which a monster counts as heavy
  cadence: [1.3, 2.6],            // s between spawns while under budget
  opening: 2.5,                   // s before the first encounter
  base: 3, perPlayer: 2.5, ai: 1, ramp: 1 / 55, rampMax: 4.5, cap: 15,
  phaseScale: {0: 1, 1: .8, 2: .65, 3: 1.05, 4: .7, 5: .85},
  lowRespawns: .8,                // budget scale when the team is nearly out of respawns
  groupRadius: 25,
  despawnDist: 85, despawnAfter: 18,
  megatankAfter: 50,              // s before a Megatank can appear
  idCooloff: 12,                  // s before a monster ID is reused
};

function monsterThreat(type) { return LY_THREAT[type] ?? 2; }

function sectorSpecies(sector) {
  const set = new Set();
  for (let wave = 1; wave <= 5; wave++) for (const t of encounterRoster(sector, wave)) set.add(t);
  return [...set];
}

function directorState(st) {
  return st.director ??= {cool: LY_DIRECTOR.opening, recent: new Map(), groupTurn: 0, rng: mulberry32((st.seed || 1) ^ 0x5eed)};
}

function nextMonsterId(st) {
  const dir = directorState(st), live = new Set(st.monsters.map(m => m.id & 255));
  for (let k = 0; k < 255; k++) {
    dir.last = ((dir.last || 0) % 255) + 1;
    const used = dir.recent.get(dir.last);
    if (!live.has(dir.last) && !(used != null && st.elapsed - used < LY_DIRECTOR.idCooloff)) return dir.last;
  }
  return null;
}

function loyalGroups(st) {
  const anchors = missionEntities(st).filter(e => e.alive && !e.gone && !e.corrupt && !e.inTower);
  const groups = [];
  for (const a of anchors) {
    const g = groups.find(g => (!st.carthage || Math.abs(g.y-a.y)<7) &&
      Math.hypot(g.x - a.x, g.z - a.z) < LY_DIRECTOR.groupRadius);
    if (g) {
      g.members.push(a);
      g.x = g.members.reduce((s, q) => s + q.x, 0) / g.members.length;
      g.y = g.members.reduce((s, q) => s + q.y, 0) / g.members.length;
      g.z = g.members.reduce((s, q) => s + q.z, 0) / g.members.length;
    } else groups.push({x: a.x, y: a.y, z: a.z, members: [a]});
  }
  for (const g of groups) {
    let fx = 0, fz = 0;
    for (const q of g.members) { const h = bodyHeading(q); fx += Math.sin(h); fz += Math.cos(h); }
    g.facing = Math.atan2(fx, fz);
    g.threat = st.monsters.filter(m => m.alive && Math.hypot(m.x - g.x, m.z - g.z) < LY_DIRECTOR.maxDist + 10)
      .reduce((s, m) => s + monsterThreat(m.type), 0);
  }
  return groups;
}

function directorBudget(st, groups) {
  const r = st.mission?.roster;
  const humans = r ? r.seats.filter(rs => rs.status === LY_STATUS.active || rs.status === LY_STATUS.respawning).length
    : st.warriors.filter(w => w.alive).length;
  let budget = LY_DIRECTOR.base + LY_DIRECTOR.perPlayer * Math.max(0, humans - 1) +
    (st.allyAelita?.alive && !st.allyAelita.corrupt ? LY_DIRECTOR.ai : 0) + Math.min(LY_DIRECTOR.rampMax, st.elapsed * LY_DIRECTOR.ramp);
  budget *= LY_DIRECTOR.phaseScale[st.mission?.phase ?? 0] ?? 1;
  const left = r ? r.seats.filter(rs => rs.status === LY_STATUS.active).reduce((s, rs) => s + rs.left, 0) : 3;
  if (humans && left <= humans) budget *= LY_DIRECTOR.lowRespawns;
  // Corrupted teammates already pressure the team.
  budget -= .8 * missionEntities(st).filter(e => e.corrupt && e.alive && e.charId !== 1).length;
  if (groups.length > 1) budget *= 1 + .25 * (groups.length - 1);
  return clamp(budget, 1, LY_DIRECTOR.cap);
}

// Ground monsters need a standing spot on the group's floor; flyers need open air.
function monsterSpawnPoint(st, group, type, rng) {
  const def = LY_MON_DEFS[type], flyer = type === 2 || type === 7;
  const loyal = missionEntities(st).filter(e => e.alive && !e.gone && !e.corrupt);
  const behind = group.facing + Math.PI;
  for (let attempt = 0; attempt < 60; attempt++) {
    // Prefer the arc behind the group (outside the shared view), then widen.
    const spread = attempt < 14 ? 1.1 : attempt < 28 ? 2.2 : Math.PI;
    const a = behind + (rng() * 2 - 1) * spread;
    const far = attempt < 40 ? LY_DIRECTOR.maxDist : LY_DIRECTOR.maxDist + 8;
    const r = LY_DIRECTOR.minDist + rng() * (far - LY_DIRECTOR.minDist);
    const x = group.x + Math.sin(a) * r, z = group.z + Math.cos(a) * r;
    const floor = groundHeightAt(st, x, group.y + 9, z, def.r * .5, true);
    if (floor == null || floor <= (st.killY ?? -1e9) + 1 || Math.abs(floor - group.y) > 9) continue;
    if (loyal.some(e => Math.hypot(e.x - x, e.z - z) < LY_DIRECTOR.minDist - .5)) continue;
    if ((st.towers || []).some(s => Math.hypot(s.x - x, s.z - z) < 11)) continue;
    if (st.monsters.some(m => m.alive && Math.hypot(m.x - x, m.z - z) < LY_MON_DEFS[m.type].r + def.r + 1.2)) continue;
    let y = floor + def.yOff;
    if (flyer) {
      y = floor + def.yOff;
      const a1 = {x, y: y - def.h / 2, z}, a2 = {x, y: y + def.h / 2 + .5, z};
      if (navSegmentBlocked(st, a1, a2)) continue;
      if ((st.ceilings || []).some(c => x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ && c.minY > floor && c.minY < y + 1)) continue;
    } else {
      if (!navStandClear(st, x, floor, z, Math.max(.35, def.r * .8), Math.max(.6, def.h))) continue;
      // Reachable: the monster's own walking test succeeds along the way to the group.
      let ok = true, px = x, pz = z, prev = floor;
      const steps = Math.ceil((r - 2) / 1.2);
      for (let k = 1; k <= steps; k++) {
        const nx = lerp(x, group.x, k / (steps + 1)), nz = lerp(z, group.z, k / (steps + 1));
        const h = walkableStep(st, px, prev, pz, nx, nz);
        if (h == null) { ok = false; break; }
        px = nx; pz = nz; prev = h;
      }
      if (!ok) continue;
    }
    if (navSegmentBlocked(st, {x, y: y + .5, z}, {x, y: y + .5 + Math.max(.6, def.h * .8), z})) continue;
    return {x, y, z, yaw: Math.atan2(group.x - x, group.z - z)};
  }
  return null;
}

function chooseMonsterType(st, budgetLeft, rng) {
  const species = sectorSpecies(st.sector);
  const humans = st.warriors.filter(w => w.alive && !w.corrupt).length;
  const heavyLimit = humans >= 3 ? 2 : 1;
  const heavyAlive = st.monsters.filter(m => m.alive && monsterThreat(m.type) >= LY_DIRECTOR.heavy).length;
  const choices = species.filter(t => monsterThreat(t) <= budgetLeft &&
    !(monsterThreat(t) >= LY_DIRECTOR.heavy && heavyAlive >= heavyLimit) &&
    !(t === 3 && st.elapsed < LY_DIRECTOR.megatankAfter));
  if (!choices.length) return null;
  // Lighter species are more common early; heavier ones become likelier over time.
  const late = clamp(st.elapsed / 240, 0, 1);
  const weights = choices.map(t => {
    const th = monsterThreat(t);
    return (1.6 / th) * (1 - late) + (.3 + th * .12) * late;
  });
  let pick = rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < choices.length; i++) { pick -= weights[i]; if (pick <= 0) return choices[i]; }
  return choices[choices.length - 1];
}

function directorSpawn(st, groups) {
  const dir = directorState(st);
  if (st.monsters.filter(m => m.alive).length >= LY_DIRECTOR.maxMonsters || !groups.length) return false;
  const budget = directorBudget(st, groups);
  const threat = st.monsters.filter(m => m.alive).reduce((s, m) => s + monsterThreat(m.type), 0);
  if (threat >= budget - .5) return false;
  // Distribute pressure: the group with the least threat per member comes first.
  const order = [...groups].sort((a, b) => a.threat / a.members.length - b.threat / b.members.length);
  const group = order[dir.groupTurn++ % Math.min(order.length, 2)] || order[0];
  let type = chooseMonsterType(st, budget - threat, dir.rng);
  if (type == null) return false;
  let spot = monsterSpawnPoint(st, group, type, dir.rng);
  if (!spot) {
    // Rugged ground near the team: a flying species can still reach it.
    const flyer = sectorSpecies(st.sector).find(t => (t === 2 || t === 7) && monsterThreat(t) <= budget - threat);
    if (flyer != null && flyer !== type) { type = flyer; spot = monsterSpawnPoint(st, group, type, dir.rng); }
  }
  if (!spot) return false;
  const id = nextMonsterId(st);
  if (id == null) return false;
  addMonster(st, {id, type, ...spot, fresh: true});
  return true;
}

// Host-only role board. Roles change slowly; collision and each attack still
// run through the individual encounter simulation. Nothing is sent over RF.
const LY_MON_TACTICS = { interval: .7, supportRange: 24, threatRange: 28, searchTime: 2.2 };

function updateMonsterTactics(st, dt) {
  const dir=directorState(st);
  dir.tacticsT=(dir.tacticsT||0)-dt;
  if(dir.tacticsT>0) return;
  dir.tacticsT=LY_MON_TACTICS.interval;
  const actors=missionEntities(st).filter(w=>w.alive && !w.gone && !w.inTower);
  const aelita=actors.find(w=>w.charId===1);
  const ms=st.mission;
  const capture=[LY_PHASE.reaching,LY_PHASE.grabbing].includes(ms?.phase);
  const stalk=ms?.phase===LY_PHASE.stalking;
  const captive=capture || stalk ? missionCaptive(st) : null;
  const escorted=aelita?.corrupt?aelita:null;
  const loyal=loyalTargets(st).filter(w=>w!==captive);
  const guards=loyal.filter(w=>w.charId!==1);
  const team=guards.length?guards:loyal;
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const loads=new Map();
  const used={screen:0,contain:0};
  for(const m of st.monsters) {
    if(!m.alive) continue;
    const previous=m.tactic;
    const range=LY_MON_TACTICS.supportRange;
    const xwar=actors.find(w=>w.corrupt && w.charId!==1 && dist(w,m)<range &&
      (w.attackT>0 || team.some(q=>dist(w,q)<12)));
    const protectedActor=captive || escorted || xwar;
    const local=!!protectedActor && dist(m,protectedActor)<range;
    const ranged=[0,1,3,4,5].includes(m.type);
    const flank=[2,4,6,7].includes(m.type);
    let role="pressure";
    if(local && capture && ranged) role="cover";
    else if(local && stalk && !ranged && ![2,7].includes(m.type) && used.contain<2 &&
            dist(m,captive)<10) {role="contain";used.contain++;}
    else if(local && escorted && ranged && used.screen<2) {role="screen";used.screen++;}
    else if(local && flank) role="flank";
    else if(local && xwar && ranged) role="cover";
    const rank=w=>{
      const d=dist(m,w), near=protectedActor?dist(protectedActor,w):Infinity;
      const isVisible=d<LY_MON_TACTICS.threatRange &&
        !monsterLineBlocked(st,{x:m.x,y:m.y+.7,z:m.z},{x:w.x,y:w.y+.9,z:w.z},true);
      const rescuer=capture && near<18 && (w.attackT>0 || w.fireCd>0);
      const lastThreat=ms?.anger>0 && ms.retaliate===w.seat && local && near<16;
      return d+(loads.get(w)||0)*8+(isVisible?-4:3)-
        (local && near<14?8:0)-(rescuer?8:0)-(lastThreat?5:0)-(previous?.target===w?3:0);
    };
    let target=null,best=Infinity;
    for(const w of team) {
      const score=rank(w);
      if(score<best){best=score;target=w;}
    }
    if(target) loads.set(target,(loads.get(target)||0)+1);
    const side=role==="screen"? (used.screen%2?1:-1) : role==="contain"? (used.contain%2?1:-1) :
      (previous?.side || (m.id%2?1:-1));
    m.tactic={role,target,anchor:local?protectedActor:null,side};
  }
}

function stepDirector(st, dt) {
  if (st.mode !== 1 || !st.isHost || st.matchOver) return;
  const dir = directorState(st);
  for (const m of st.monsters) if (!m.alive && !m.retiredAt) { m.retiredAt = st.elapsed; dir.recent.set(m.id & 255, st.elapsed); }
  st.monsters = st.monsters.filter(m => m.alive || st.elapsed - (m.retiredAt || 0) < 2);
  const groups = loyalGroups(st);
  updateMonsterTactics(st,dt);
  // Recycle monsters stranded far from every warrior, unless they are engaged.
  for (const m of st.monsters) {
    if (!m.alive) continue;
    const near = groups.some(g => Math.hypot(g.x - m.x, g.z - m.z) < LY_DIRECTOR.despawnDist);
    m.farT = near || m.cast || (m.lastHitAt && st.elapsed - m.lastHitAt < 8) ? 0 : (m.farT || 0) + dt;
    if (m.farT > LY_DIRECTOR.despawnAfter) {
      spawnFxPulse(st, "scan", m.x, m.y, m.z, 0xff643d, .45);
      m.alive = false; m.hp = 0; removeMonsterModel(st, m);
    }
  }
  st.wave = clamp(1 + Math.floor(st.elapsed / 75), 1, 15);
  dir.cool -= dt;
  if (dir.cool > 0) return;
  const spawned = directorSpawn(st, groups);
  const [lo, hi] = LY_DIRECTOR.cadence;
  dir.cool = spawned ? lo + dir.rng() * (hi - lo) : .7;
}

// Opening encounter: fill most of the initial budget at once around the team.
function spawnOpeningEncounter(st) {
  if (st.mode !== 1 || !st.isHost) return;
  const groups = loyalGroups(st);
  const dir = directorState(st);
  for (let k = 0; k < 6 && directorSpawn(st, groups); k++) dir.cool = .4;
  dir.cool = LY_DIRECTOR.cadence[1];
}

// Shared by host spawns and client reconciliation.
function addMonster(st, src) {
  const def = LY_MON_DEFS[src.type];
  const mon = {id: src.id, type: src.type, x: src.x, y: src.y, z: src.z, yaw: src.yaw ?? 0,
    hp: src.hp ?? def.hp, maxHp: def.hp, alive: true, fireCd: 1.0 + ((src.id || 0) % 4) * .35, mesh: null, model: null,
    spawnedAt: st.elapsed};
  st.monsters.push(mon);
  const pending = st.pendingCasts?.get(mon.id & 255);
  if (pending && performance.now() - pending.received < 1800) {
    beginMonsterCast(mon, pending.attack, {x: pending.x, y: pending.y, z: pending.z}, pending.seat);
    st.pendingCasts.delete(mon.id & 255);
  }
  if (st.scene) {
    if (src.fresh || !st.isHost) spawnFxPulse(st, "scan", mon.x, mon.y + .4, mon.z, 0xff3b52, .55);
    LYOKO.loadModel(def.slug, {targetHeight: def.h}).then(res => {
      if (LYOKO.state !== st || !st.scene || !res.root || !mon.alive || !st.monsters.includes(mon)) {
        disposeLyokoObject(res.root, st);
        return;
      }
      mon.model = res; mon.mesh = res.root;
      prepareMonsterArt(res, mon);
      res.root.position.set(mon.x, res.source === "glb" ? monsterFeetY(mon) : mon.y, mon.z);
      st.scene.add(res.root);
    });
  }
  return mon;
}
