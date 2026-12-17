// Run with node tests/games/lyoko/lyoko-way-tower-travel.cjs. No GPU or server required.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "../../../wavelink/web/static");

function makeElement(tag = "div") {
  const listeners = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    className: "",
    children: [],
    parentElement: null,
    dataset: {},
    style: {},
    hidden: false,
    _text: "",
    _html: "",
    attributes: new Map(),
    classList: {
      set: new Set(),
      add(...c) { c.forEach((x) => this.set.add(x)); },
      remove(...c) { c.forEach((x) => this.set.delete(x)); },
      toggle(c, on) { if (on === undefined) on = !this.set.has(c); if (on) this.set.add(c); else this.set.delete(c); },
      contains(c) { return this.set.has(c); },
    },
    setAttribute(k, v) { this.attributes.set(k, String(v)); if (k.startsWith("data-")) { const key = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()); this.dataset[key] = String(v); } },
    getContext() { return { fillStyle: "", beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {}, fillRect() {}, drawImage() {}, arc() {} }; },
    hasAttribute(k) { return this.attributes.has(k) || (k === "data-wt-sector" && "wtSector" in this.dataset); },
    addEventListener(k, fn) { if (!listeners.has(k)) listeners.set(k, []); listeners.get(k).push(fn); },
    append(...nodes) { for (const n of nodes) { if (n) { n.parentElement = this; this.children.push(n); } } },
    remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((c) => c !== this); this.parentElement = null; },
    querySelector(sel) {
      if (sel.startsWith(".")) {
        const cls = sel.slice(1);
        for (const ch of this.children) {
          if (ch.className.split(/\s+/).includes(cls)) return ch;
          const sub = ch.querySelector?.(sel);
          if (sub) return sub;
        }
      }
      if (sel.startsWith("[") && sel.endsWith("]")) {
        const attr = sel.slice(1, -1);
        for (const ch of this.children) {
          if (ch.hasAttribute?.(attr)) return ch;
          const sub = ch.querySelector?.(sel);
          if (sub) return sub;
        }
      }
      return null;
    },
    closest() { return null; },
    get textContent() { return this._text; },
    set textContent(v) { this._text = String(v); },
    get innerHTML() { return this._html; },
    set innerHTML(html) {
      this._html = String(html);
      // Lightweight parse of key child divs/buttons created by WayTowerTravelSequence
      if (html.includes("ly-warp")) {
        this.children = ["ly-warp", "ly-flight", "ly-exits"].map((cls) => {
          const c = makeElement("div");
          c.className = cls;
          return c;
        });
        this.children.forEach((c) => { c.parentElement = this; });
      } else if (html.includes("ly-way-flash")) {
        this.children = ["ly-way-flash", "ly-way-vignette", "ly-way-pill", "ly-way-panel", "ly-way-ready"].map((cls) => {
          const c = makeElement("div");
          c.className = cls;
          if (cls === "ly-way-ready") {
            for (const subCls of ["wt-dest", "wt-timer", "wt-fill"]) {
              const s = makeElement("div"); s.className = subCls; c.append(s);
            }
            for (const attr of ["data-wt-confirm", "data-wt-cancel"]) {
              const b = makeElement("button"); b.setAttribute(attr, ""); c.append(b);
            }
          }
          return c;
        });
        this.children.forEach((c) => { c.parentElement = this; });
      }
    },
  };
  return el;
}

global.location = { search: "" };
global.window = { addEventListener() {} };
global.esc = (s) => String(s ?? "");
global.document = {
  createElement: (tag) => makeElement(tag),
  pointerLockElement: null,
  exitPointerLock() {},
};
global.fetch = async (url) => new Response(fs.readFileSync(path.join(root, url.replace("/static/", ""))));

for (const name of [
  "lyoko-carthage", "lyoko-world", "lyoko-physics", "lyoko-nav", "lyoko-vehicles",
  "lyoko-encounters", "lyoko-director", "lyoko-mission", "lyoko-sector5",
  "lyoko-travel-fx", "lyoko-travel", "WayTowerTravelSequence",
  "lyoko-rides", "lyoko-scyphozoa", "lyoko-avatar", "lyoko"
]) {
  vm.runInThisContext(fs.readFileSync(path.join(root, name + ".js"), "utf8"), { filename: name });
}

function makeDom() {
  const roomEl = makeElement("div");
  const ids = ["wName", "lpWrap", "lpBar", "lpVal", "veh", "skillNm", "skillCd", "topPill",
    "codeBar", "codePct", "codeFill", "twrBar", "sub", "lives", "status", "alert", "banner",
    "board", "xanaBar", "xanaTxt", "xanaFill", "ride", "rideHint", "rideDecline", "ltCode",
    "sectorName", "sector5"];
  const dom = { roomEl };
  for (const id of ids) dom[id] = makeElement("div");
  return dom;
}

async function createState({ sector = 0, mode = 1, seats = [0], host = true, freeRoam = false, seed = 42 } = {}) {
  const warriors = seats.map((charId, idx) => ({
    name: idx === 0 ? "Host" : "Guest",
    addr: 10 + idx,
    charId,
    seat: idx,
    flags: FLAG_ALIVE | FLAG_GROUNDED,
    alive: true,
    grounded: true,
    hp: 82 - idx * 7,
    vx: 0, vy: 0, vz: 0,
    yaw: 0, pitch: 0,
    shieldT: 0, fireCd: 0, cooldown: 0, attackT: 0,
    vehicleT: 0, vehicleHp: 0, vehicleKind: OWN_VEHICLE[charId],
    abilityT: 0, score: 150 + idx * 40, kills: 3 + idx, deaths: 1,
    inTower: false, towerIndex: 0,
  }));
  const players = warriors.map((w) => w.addr);
  const st = {
    sector,
    mode,
    freeRoam,
    deactivated: freeRoam,
    wave: 2,
    seed,
    teamScore: 300,
    towerPct: 88,
    warriors,
    meSeat: host ? 0 : 1,
    isHost: host,
    room: { players, h: players[0], st: {} },
    rid: "wt-test",
    dom: makeDom(),
    joy: { x: 0, y: 0 },
    lookTouch: { pid: null, x: 0, y: 0 },
    touchBtns: {},
    monsters: [],
    projectiles: [],
    outEvents: [],
    resumed: true,
    elapsed: 1.0,
    evSeq: 1,
    matchOver: false,
  };
  LYOKO.state = st;
  await openLyokoWorld(st, {});
  return st;
}

function pressInteract(st, w) {
  LYOKO.keys.add("f");
  const out = handleTowerInteraction(st, w);
  LYOKO.keys.delete("f");
  handleTowerInteraction(st, w);
  return out;
}

(async () => {
  // 1. Tower classification & Eligibility across Surface Sectors & Sector 5
  for (const sec of [0, 1, 2, 3]) {
    const st = await createState({ sector: sec, mode: 1, seats: [0] });
    assert.equal(st.towers.length, 2, "Surface sector has 2 towers");
    assert.equal(st.towers[0].towerType, LY_TOWER_TYPES.TOWER, "Tower 0 is regular TOWER");
    assert.equal(st.towers[1].towerType, LY_TOWER_TYPES.WAY_TOWER, "Tower 1 on Surface Sector is WAY_TOWER");
    assert.equal(towerSmokeHex(st.towers[1], false), 0x00d4b4, "Way Tower smoke is teal #00D4B4");
    assert.equal(isWayTowerSite(st, 0), false);
    assert.equal(isWayTowerSite(st, 1), true);
  }
  {
    const s5 = await createState({ sector: 4, mode: 1, seats: [1] });
    assert.equal(s5.wayTravel, undefined, "Carthage does not initialize WayTowerTravelSequence");
    assert.equal(s5.towers.some((t) => t.towerType === LY_TOWER_TYPES.WAY_TOWER), false, "Carthage has no Way Towers");
    LYOKO.state = s5;
    assert.equal(window.playWayTowerTravel("FOREST"), false, "Way Tower travel rejected in Sector 5");
  }

  // 2. Always Open + Vehicle Support (Overboard, Overbike, Overwing) & Normal Tower exclusion
  for (const [charId, label] of [[0, "Overboard"], [3, "Overbike"], [2, "Overwing"]]) {
    const st = await createState({ sector: 0, mode: 1, seats: [charId], freeRoam: false });
    const me = st.warriors[0];
    assert.equal(st.mission.phase, LY_PHASE.waiting, "Starts inactive before Scyphozoa unlock");

    // Normal tower 0 is closed when inactive AND even when freeRoam=true it dismounts & never opens Way Tower travel
    const t0 = st.towers[0];
    Object.assign(me, { x: t0.x, y: t0.y, z: t0.z + 2.1, vehicleT: 1, vehicleKind: OWN_VEHICLE[charId], vehicleHp: VEHICLE_MAX_HP });
    assert.equal(towerInteraction(st, me), "", "Normal tower 0 closed when mission phase=0");
    st.deactivated = true; st.freeRoam = true;
    assert.equal(towerInteraction(st, me), "enter");
    pressInteract(st, me);
    assert.equal(me.inTower, true);
    assert.equal(me.towerIndex, 0);
    assert.equal(me.vehicleT, 0, "Standard TOWER dismounts vehicle on entry");
    Object.assign(me, { x: 3.2, z: -1.5, y: LY_INTERIOR_Y });
    assert.equal(towerInteraction(st, me), "", "Normal deactivated blue TOWER never opens wayTravel");
    Object.assign(me, { x: 0, z: 4.0 });
    pressInteract(st, me);
    assert.equal(me.inTower, false);

    // Way Tower 1 works even when mission.phase === 0 AND preserves mounted vehicle
    st.freeRoam = false; st.deactivated = false;
    const wt = st.towers[1];
    Object.assign(me, {
      x: wt.x, y: wt.y + 1.2, z: wt.z + 4.8,
      vehicleT: 1, vehicleKind: OWN_VEHICLE[charId], vehicleHp: 145,
      grounded: false,
    });
    assert.equal(towerInteraction(st, me), "enter");
    assert.equal(handleTowerInteraction(st, me), "Enter Way Tower");
    pressInteract(st, me);
    assert.equal(me.inTower, true, `${label} enters inactive Way Tower`);
    assert.equal(me.towerIndex, 1);
    assert.equal(me.vehicleT, 1, `${label} remains mounted inside Way Tower`);
    assert.equal(me.vehicleHp, 145, `${label} HP preserved inside Way Tower`);

    // Lower Eye of X.A.N.A. platform auto-opens selector & offers only the 3 other Surface Sectors
    Object.assign(me, { x: 0, y: LY_INTERIOR_Y, z: 2.0 });
    st.wayTravel.tick();
    st.wayTravel.menu(false);
    assert.equal(st.wayTravel.canUseWayTower(me), false);
    assert.equal(towerInteraction(st,me),"","Way Tower is a shelter before victory");
    st.wayTravel.request(WT_TRIP.select,2);
    assert.equal(st.wayTravel.state,"IDLE");
    assert.equal(window.playWayTowerTravel("ICE"),false);
    st.freeRoam=true;st.deactivated=true;
    st.wayTravel.tick();
    assert.equal(st.wayTravel.panel.hidden, false, `${label} stepping onto Eye platform auto-opens selector after victory`);
    assert.match(st.wayTravel.panel.innerHTML, /Desert/);
    assert.match(st.wayTravel.panel.innerHTML, /Ice/);
    assert.match(st.wayTravel.panel.innerHTML, /Mountain/);
    assert.equal(/Forest/.test(st.wayTravel.panel.innerHTML.replace(/Current: Forest/, "")), false, "Current sector excluded");
    assert.equal(/Carthage|Sector 5/i.test(st.wayTravel.panel.innerHTML), false, "Sector 5 excluded");

    // Near drop edge triggers "wayTravel"; upper terminal still says "Inactive Tower"
    st.wayTravel.menu(false);
    Object.assign(me, { x: 3.8, y: LY_INTERIOR_Y, z: -2.5 });
    assert.equal(towerInteraction(st, me), "wayTravel");
    assert.equal(handleTowerInteraction(st, me), "Way Tower · Choose Surface Sector");

    // Exit Way Tower still preserves vehicle
    Object.assign(me, { x: 0, y: LY_INTERIOR_Y, z: 4.1 });
    pressInteract(st, me);
    assert.equal(me.inTower, false);
    assert.equal(me.vehicleT, 1, `${label} remains mounted after exiting Way Tower`);
  }

  // Upper deck Aelita check matches existing "Inactive Tower" invariant
  {
    const st = await createState({ sector: 0, mode: 1, seats: [1] });
    const aelita = st.warriors[0];
    Object.assign(aelita, { inTower: true, towerIndex: 1, x: 0, y: LY_INTERIOR_Y + LY_LIFT_HEIGHT, z: -4.2 });
    assert.equal(towerInteraction(st, aelita), "terminal");
    assert.equal(handleTowerInteraction(st, aelita), "Inactive Tower");
  }

  // 3. Full 3-Stage Sequence + Vehicle & State Persistence via window.playWayTowerTravel('ICE')
  {
    const st = await createState({ sector: 0, mode: 1, seats: [0], freeRoam: true });
    LYOKO.state = st;
    const me = st.warriors[0];
    Object.assign(me, { hp: 64, score: 420, kills: 9, deaths: 2, vehicleT: 1, vehicleKind: 0, vehicleHp: 132 });
    assert.equal(window.playWayTowerTravel("FOREST"), false, "Rejects same-sector destination");
    assert.equal(window.playWayTowerTravel("CARTHAGE"), false, "Rejects Sector 5 destination");

    const ok = window.playWayTowerTravel("ICE");
    assert.equal(ok, true, "playWayTowerTravel('ICE') starts sequence");
    assert.equal(st.wayTravel.state, "WAY_TOWER_DROP");
    assert.equal(st.wayTravel.locked, true);
    assert.equal(st.wayTravel.bypassPlatformFloor, true);

    // Stage 1: Dive below LY_INTERIOR_Y
    st.elapsed += 1.25;
    st.wayTravel.tick();
    assert.ok(me.y < LY_INTERIOR_Y - 5, `Player plunges down data shaft (y=${me.y})`);
    assert.equal(me.vehicleT, 1, "Vehicle preserved during Stage 1 dive");

    // Advance into Stage 2: WAY_TOWER_STREAM (async sector load in background)
    st.elapsed += 0.35; // total drop = 1.6s -> transitions into WAY_TOWER_STREAM
    st.wayTravel.tick();
    assert.equal(st.wayTravel.state, "WAY_TOWER_STREAM");
    assert.equal(st.wayTravel.inStream, true);
    assert.equal(st.wayTravel.snapshot().world, 0);
    assert.equal(st.wayTravel.snapshot().targetSector, 2);

    // Wait for async openLyokoWorld(2) inside changeWorld
    while (st.wayTravel.loading) await new Promise((r) => setTimeout(r, 10));
    assert.equal(st.sector, 2, "Loaded Ice Sector in background during data stream");
    assert.equal(st.worldReady, true);

    // Finish 2.5s Stage 2 -> enter Stage 3 WAY_TOWER_ARRIVE
    st.elapsed += 2.6;
    st.wayTravel.tick();
    assert.equal(st.wayTravel.state, "WAY_TOWER_ARRIVE");
    assert.ok(me.y < LY_INTERIOR_Y, "Initial emergence rises from below LY_INTERIOR_Y");
    assert.equal(me.inTower, true);
    assert.equal(me.towerIndex, 1);

    // Finish 1.8s Stage 3 -> land cleanly facing open Way Tower exit (+Z, yaw=Math.PI)
    st.elapsed += 1.9;
    st.wayTravel.tick();
    assert.equal(st.wayTravel.state, "IDLE");
    assert.equal(st.wayTravel.locked, false);
    assert.equal(me.inTower, true);
    assert.equal(me.towerIndex, 1);
    assert.equal(Math.round(me.y * 100) / 100, LY_INTERIOR_Y);
    assert.ok(Math.abs(me.yaw - Math.PI) < 0.01, "Facing open Way Tower exit (+Z)");
    assert.equal(me.hp, 64, "HP persisted across sector switch");
    assert.equal(me.score, 420, "Score persisted across sector switch");
    assert.equal(me.kills, 9, "Kills persisted");
    assert.equal(me.deaths, 2, "Deaths persisted");
    assert.equal(me.vehicleT, 1, "Mounted Overboard persisted");
    assert.equal(me.vehicleHp, 132, "Vehicle HP persisted");
    assert.equal(st.freeRoam, true, "Free-Roam mode persisted");
    assert.equal(st.mission.phase, LY_PHASE.clear, "Cleared mission state persisted");
    assert.equal(st.towers[1].towerType, LY_TOWER_TYPES.WAY_TOWER);
  }

  // 4. Co-Op Multi-Player Ready Check (3s countdown) + Host -> Replica Synchronization
  {
    const hostSt = await createState({ sector: 1, mode: 1, seats: [0, 3], host: true, freeRoam: true });
    const guestSt = await createState({ sector: 1, mode: 1, seats: [0, 3], host: false, freeRoam: true });

    const hw0 = hostSt.warriors[0];
    const hw1 = hostSt.warriors[1];
    Object.assign(hw0, { inTower: true, towerIndex: 1, x: 0, y: LY_INTERIOR_Y, z: 1.5, vehicleT: 1, vehicleKind: 0, vehicleHp: 150 });
    Object.assign(hw1, { inTower: true, towerIndex: 1, x: 1, y: LY_INTERIOR_Y, z: 1.5, vehicleT: 1, vehicleKind: 1, vehicleHp: 120 });

    // Guest attempting spoofing from exterior is rejected
    hostSt.wayTravel.accept(hw1, { flags: FLAG_ALIVE, y: LY_INTERIOR_Y }, WT_TRIP.select, 3);
    assert.equal(hostSt.wayTravel.state, "IDLE", "Rejects guest Way Tower request while outside");

    // Valid host selection enters 3s Co-Op Ready Check (WAY_TOWER_SELECT)
    LYOKO.state = hostSt;
    hostSt.wayTravel.request(WT_TRIP.select, 3); // Mountain
    assert.equal(hostSt.wayTravel.state, "WAY_TOWER_SELECT", "Multi-player enters 3s Ready Check");
    assert.equal(hostSt.wayTravel.locked, false, "Controls remain unlocked during 3s Ready Check");

    // Broadcast WAY_TOWER_SELECT to guest
    const snapSelect = {
      t: 2000, wave: 2, tower_pct: 88, team_score: 300, flags: 16, mons: [],
      mission: missionSnapshot(hostSt),
    };
    assert.equal(snapSelect.mission.travel.state, "WAY_TOWER_SELECT");
    assert.equal(snapSelect.mission.travel.targetSector, 3);
    LYOKO.state = guestSt;
    LYOKO.applyMonSync(snapSelect);
    assert.equal(guestSt.wayTravel.state, "WAY_TOWER_SELECT");
    assert.equal(guestSt.wayTravel.targetSector, 3);

    // 3s elapse -> host & guest transition into WAY_TOWER_DROP
    hostSt.elapsed += 3.1;
    hostSt.wayTravel.tick();
    assert.equal(hostSt.wayTravel.state, "WAY_TOWER_DROP");

    LYOKO.state = guestSt;
    guestSt.elapsed += 3.1;
    LYOKO.applyMonSync({
      t: 5100, wave: 2, tower_pct: 88, team_score: 300, flags: 16, mons: [],
      mission: missionSnapshot(hostSt),
    });
    assert.equal(guestSt.wayTravel.state, "WAY_TOWER_DROP");
    assert.equal(guestSt.wayTravel.locked, true);

    // Advance host into WAY_TOWER_STREAM -> both load Mountain (3) in background
    LYOKO.state = hostSt;
    hostSt.elapsed += 1.6;
    hostSt.wayTravel.tick();
    assert.equal(hostSt.wayTravel.state, "WAY_TOWER_STREAM");
    while (hostSt.wayTravel.loading) await new Promise((r) => setTimeout(r, 10));
    assert.equal(hostSt.sector, 3);

    LYOKO.state = guestSt;
    LYOKO.applyMonSync({
      t: 6700, wave: 2, tower_pct: 88, team_score: 300, flags: 16, mons: [],
      mission: missionSnapshot(hostSt),
    });
    while (guestSt.wayTravel.loading) await new Promise((r) => setTimeout(r, 10));
    assert.equal(guestSt.sector, 3, "Guest preloads Mountain sector in parallel during data stream");

    // Advance host into WAY_TOWER_ARRIVE & finish
    LYOKO.state = hostSt;
    hostSt.elapsed += 2.6;
    hostSt.wayTravel.tick();
    assert.equal(hostSt.wayTravel.state, "WAY_TOWER_ARRIVE");

    LYOKO.state = guestSt;
    LYOKO.applyMonSync({
      t: 9300, wave: 2, tower_pct: 88, team_score: 300, flags: 16, mons: [],
      mission: missionSnapshot(hostSt),
    });
    assert.equal(guestSt.wayTravel.state, "WAY_TOWER_ARRIVE");

    LYOKO.state = hostSt;
    hostSt.elapsed += 1.9;
    hostSt.wayTravel.tick();
    assert.equal(hostSt.wayTravel.state, "IDLE");
    assert.equal(hw0.inTower, true);
    assert.equal(hw1.inTower, true);
    assert.equal(hw0.vehicleT, 1, "Host Overboard persisted in Co-Op");
    assert.equal(hw1.vehicleT, 1, "Teammate Overbike persisted in Co-Op");

    LYOKO.state = guestSt;
    guestSt.elapsed += 2.0;
    LYOKO.applyMonSync({
      t: 11200, wave: 2, tower_pct: 88, team_score: 300, flags: 16, mons: [],
      mission: missionSnapshot(hostSt),
    });
    assert.equal(guestSt.wayTravel.state, "IDLE", "Guest settles cleanly on host SURFACE transition");
    assert.equal(guestSt.warriors[1].inTower, true);
    assert.equal(guestSt.warriors[1].towerIndex, 1);

    const sequence=guestSt.wayTravel, seq=sequence.serial;
    const stale={mission:{travel:{state:"WAY_TOWER_STREAM",world:0,targetSector:2,serial:seq-1,age:200}}};
    assert.equal(sequence.onMonSync(stale),true,"obsolete travel packet is consumed");
    assert.equal(sequence.loading,false,"obsolete stream cannot start a fresh world load");
    assert.equal(guestSt.sector,3);
  }

  {
    const st = await createState({ sector: 1, mode: 1, seats: [0] });
    LYOKO.state = st;
    Object.assign(st.mission,{phase:LY_PHASE.clear,encounter:false,unlockAt:25});
    Object.assign(st.allyAelita,{cooldown:18,fireCd:.3});
    const oldTravel={state:"WAY_TOWER_STREAM",world:1,targetSector:2,serial:50,age:1200,origin:[0,220,0]};
    assert.equal(st.wayTravel.onMonSync({mission:{travel:oldTravel}}),true);
    st.wayTravel.receive(oldTravel,true);
    assert.equal(st.wayTravel.state,"IDLE","an old active-trip snapshot cannot reopen travel");
    assert.equal(window.playWayTowerTravel("ICE"),false);
    assert.equal(st.sector,1);
    assert.equal(st.mission.phase,LY_PHASE.clear);
    assert.equal(st.deactivated,false);
    assert(isTowerActivated(st,st.towers[0]),"quiet roll retains the activated red normal Tower");
  }

  // Each of the 12 directed pairs, using all five warrior loadouts both
  // after a mission finish. Aelita is the on-foot case.
  for(const from of WT_SURFACE_SECTORS) for(const dest of WT_SURFACE_SECTORS) {
    if(from===dest) continue;
    for(const charId of [0,1,2,3,4]) {
      const freeRoam=true;
      const st=await createState({sector:from,seats:[charId],freeRoam});
      const w=st.warriors[0],kind=OWN_VEHICLE[charId],tower=st.towers[1];
      const hasMount=kind!=null;
      Object.assign(w,{x:tower.x,y:tower.y,z:tower.z+4.4,hp:63,
        vehicleT:Number(hasMount),vehicleKind:kind,vehicleHp:hasMount?119:0});
      // F goes down and up before the simulation gets to its input pass.
      st.wayTravel.menu(false);st.travel.menu(false);
      assert.equal(LYOKO.onKey({key:"f",repeat:false}),true);
      LYOKO.keys.delete("f");
      handleTowerInteraction(st,w);
      assert(w.inTower && w.towerIndex===1,"one short tap enters");
      handleTowerInteraction(st,w);
      assert(w.inTower,"consumed tap never toggles the door on a second frame");
      Object.assign(w,{x:0,y:LY_INTERIOR_Y,z:2});
      st.wayTravel.request(WT_TRIP.select,dest);
      assert.equal(st.wayTravel.state,"WAY_TOWER_DROP");
      st.elapsed+=1.6;st.wayTravel.tick();
      assert.equal(st.wayTravel.state,"WAY_TOWER_STREAM");
      while(st.wayTravel.loading) await new Promise(r=>setTimeout(r,5));
      assert.equal(st.sector,dest);
      st.elapsed+=2.6;st.wayTravel.tick();
      st.elapsed+=1.9;st.wayTravel.tick();
      assert.equal(st.wayTravel.state,"IDLE");
      assert(w.inTower && w.towerIndex===1 && w.hp===63);
      assert.equal(w.vehicleT,Number(hasMount));
      assert.equal(w.vehicleHp,hasMount?119:0);
      assert.equal(st.freeRoam,freeRoam);
      Object.assign(w,{z:4.2});
      pressInteract(st,w);
      assert(!w.inTower,"arrival exit restores normal controls");
      assert(Number.isFinite(w.x+w.y+w.z));
    }
  }
  console.log("PASS all 12 directed surfaces × five warrior loadouts (60 travel cases)");

  assert(!wtApertureOpen("WAY_TOWER_DROP",0.2),"takeoff starts on intact platform");
  assert(wtApertureOpen("WAY_TOWER_DROP",0.74),"descent opens the opaque platform");
  assert(wtApertureOpen("WAY_TOWER_ARRIVE",0.79),"emergence opens the opaque platform");
  assert(!wtApertureOpen("WAY_TOWER_ARRIVE",1.3) && !wtApertureOpen("IDLE",20),
    "platform visibly closes for touchdown and ordinary walking");
  console.log("PASS Way Tower eligibility, mounted vehicle transit, 3-stage animation, state persistence, and Co-Op sync");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
