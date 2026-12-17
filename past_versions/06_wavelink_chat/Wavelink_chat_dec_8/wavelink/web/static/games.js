"use strict";
/* Game center shell: posters, invitations, live spectators, and lobbies.  The games live in
   uno.js (UNO), race.js (Slot Rush), lyoko.js (Code Lyoko) and pals.js (Element Pals); they register in GC.mods.
   Uses app.js globals ($, S, api, toast, esc, hue, contactName). */

const GC = {
  snap: null, open: false, focus: null, mods: {}, laps: 3, biome: 255,
  lyokoMode: 1, lyokoSector: 255, lyokoChar: 0, palsLevel: 0, palsChar: 0,
  pick: { uno: new Set(), race: new Set(), lyoko: new Set(), pals: new Set() },
  clocks: {}, anim: 0, lyokoAnim: 0, mounted: null,
};
const GC_BIOMES = [
  [255, "Random", "Random"],
  [0, "Neon Rain City (Classic)", "Neon Rain City"],
  [1, "PCB Speedway", "PCB Speedway"],
  [2, "AWGN Desert", "AWGN Desert"],
  [3, "Carrier Peak", "Carrier Peak"],
  [4, "Sunset Coast", "Sunset Coast"],
];
GC.biomeName = (b) => (GC_BIOMES.find((x) => x[0] === b) || GC_BIOMES[0])[2];
const GC_LYOKO_MODES = [
  [0, "PvP + Tower"],
  [1, "X.A.N.A. Co-op"],
];
const GC_LYOKO_SECTORS = [
  [255, "Random", "Random"],
  [0, "Forest", "Forest Sector"],
  [1, "Desert", "Desert Sector"],
  [2, "Ice", "Ice Sector"],
  [3, "Mountain", "Mountain Sector"],
  [4, "Sector 5", "Sector 5 (Carthage)"],
];
const GC_LYOKO_CHARS = [
  [0, "Odd", "#a855f7"],
  [1, "Aelita", "#ff5fa2"],
  [2, "Yumi", "#f43f5e"],
  [3, "Ulrich", "#eab308"],
  [4, "William", "#38bdf8"],
];
// Element Pals: the cast (original chibi elemental kids) and the 8 levels, all open from the start
const GC_PALS_CHARS = [
  [0, "Ripple", "#3b9cff", "water"],
  [1, "Pebble", "#4caf50", "earth"],
  [2, "Ember", "#ff5a3c", "fire"],
  [3, "Breeze", "#ffb423", "air"],
];
const GC_PALS_LEVELS = ["Meadow Hop", "Tower Together", "Heavy Crate", "Plate Party", "Element Gates", "Team Lift", "Sky Steps", "Grand Finale"];
GC.palsLevelName = (l) => `${(l | 0) + 1}. ${GC_PALS_LEVELS[l | 0] || GC_PALS_LEVELS[0]}`;
GC.palsCharName = (c) => (GC_PALS_CHARS[c | 0] || GC_PALS_CHARS[0])[1];
GC.palsFace = (c, size = 26) => (typeof PALS !== "undefined" && PALS.portrait ? `<img class="pa-face" src="${PALS.portrait(c | 0, size)}" alt="" width="${size}" height="${size}">` : "");
GC.palsCharsHtml = (cur, attr) => GC_PALS_CHARS.map(([id, lbl, col, el]) =>
  `<button type="button" ${attr}="${id}" aria-pressed="${cur === id}" style="--pc:${col}" title="${esc(lbl)} (${el})">${GC.palsFace(id)}<span>${esc(lbl)}</span></button>`).join("");
GC.palsLevelsHtml = (cur, attr) => GC_PALS_LEVELS.map((nm, i) =>
  `<button type="button" ${attr}="${i}" aria-pressed="${cur === i}"><b>${i + 1}</b>${esc(nm)}</button>`).join("");
GC.lyokoModeName = (m) => (GC_LYOKO_MODES.find((x) => x[0] === m) || GC_LYOKO_MODES[0])[1];
GC.sectorName = (s) => (GC_LYOKO_SECTORS.find((x) => x[0] === s) || GC_LYOKO_SECTORS[0])[2];
GC.charName = (c) => (GC_LYOKO_CHARS.find((x) => x[0] === c) || GC_LYOKO_CHARS[0])[1];
const GC_STATUS = {
  invited: "invited", joined: "in", declined: "said no", left: "left", missed: "didn't answer", gone: "went off the air",
};
const GC_RADIO = '<svg viewBox="0 0 24 24"><path d="M4 18h2V9H4zm4 0h2V5H8zm4 0h2v-6h-2zm4 0h2V8h-2zm4 0h2v-3h-2z"/></svg>';
const GC_X = '<svg viewBox="0 0 24 24"><path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6z"/></svg>';

GC.post = (body) => api("/api/gc", body);

GC.load = async function () {
  const first = !GC.snap;
  try { GC.snap = await api("/api/gc"); } catch (e) { return; }
  if (first) GC.autoOpen(null, GC.snap);       // the page reloaded in the middle of a game: straight back in
  GC.render();
};

GC.onEvent = function (ev, data) {
  if (ev === "gc") {
    const before = GC.snap;
    GC.snap = data;
    GC.autoOpen(before, data);
    GC.render();
    return true;
  }
  for (const m of Object.values(GC.mods)) if (m.onEvent && m.onEvent(ev, data)) return true;
  return false;
};

GC.room = (rid) => GC.snap?.rooms.find((r) => r.r === rid) || null;
GC.watching = () => {
  const w = GC.snap?.watching;
  return w ? (GC.snap?.live || []).find((x) => x.r === w) || null : null;
};
GC.me = () => S.me?.addr;
GC.name = (room, a) => room?.names?.[a] || contactName(a);

// a game I joined has started: open it (the host pressed Start somewhere else)
GC.autoOpen = function (before, now) {
  for (const r of now.rooms) {
    const old = before?.rooms.find((x) => x.r === r.r);
    if (r.state === "playing" && r.me_seat !== null && (!old || old.state !== "playing")) {
      GC.focus = r.r;
      if (now.watching) GC.post({ a: "unwatch" }).catch(() => {});
      if (!GC.open) GC.show(true);
    }
  }
};

GC.current = function () {
  const rooms = GC.snap?.rooms || [];
  let r = GC.focus && rooms.find((x) => x.r === GC.focus);
  if (r) return r;
  r = rooms.find((x) => x.state === "playing" && x.me_seat !== null);
  return r || null;
};

GC.show = function (open) {
  GC.open = open;
  $("#gc").hidden = !open;
  document.documentElement.toggleAttribute("data-gc-open", open);   // the chat's lights rest behind a game
  if (typeof NAV !== "undefined") NAV.mark();
  if (!open && typeof GCCHAT !== "undefined") GCCHAT.hidePopups();
  // a running game stays mounted behind the chat (the race keeps your car where it is)
  if (!open) { cancelAnimationFrame(GC.anim); cancelAnimationFrame(GC.lyokoAnim); return; }
  GC.render();
};

GC.unmount = function () {
  if (GC.mounted && GC.mods[GC.mounted.g]?.unmount) GC.mods[GC.mounted.g].unmount();
  GC.mounted = null;
};

GC.render = function () {
  const rooms = GC.snap?.rooms || [];
  const invites = rooms.filter((r) => r.state === "invited").length;
  $("#gcBtn .dot").hidden = !invites;
  if (!GC.open || !GC.snap) return;
  const room = GC.current();
  const inGame = room && room.me_seat !== null && (room.state === "playing" || (room.state === "over" && (room.g === "race" || room.g === "lyoko" || room.g === "pals")));
  if (inGame) {
    if (!GC.mods[room.g]) return;
    if (GC.mounted?.r !== room.r || GC.mounted?.spec) { GC.unmount(); GC.mounted = { r: room.r, g: room.g, spec: false }; cancelAnimationFrame(GC.anim); }
    GC.mods[room.g].show(room, $("#gcBody"));
    return;
  }
  const watchRoom = !room ? GC.watching() : null;
  if (watchRoom) {
    if (!GC.mods[watchRoom.g]) return;
    if (GC.mounted?.r !== watchRoom.r || !GC.mounted?.spec) { GC.unmount(); GC.mounted = { r: watchRoom.r, g: watchRoom.g, spec: true }; cancelAnimationFrame(GC.anim); }
    GC.mods[watchRoom.g].show(watchRoom, $("#gcBody"));
    return;
  }
  if (GC.mounted) GC.unmount();
  if (room) GC.renderLobby(room); else GC.renderHome();
};

// ------------------------------------------------------------------ top bar
GC.bar = function (title, extra = "", over = false) {
  return `<header class="gc-bar${over ? " over" : ""}"><span class="gc-title">${title}</span>${extra}
    ${GC.radioButton()}${typeof GCCHAT !== "undefined" ? GCCHAT.button() : ""}<button class="gc-close" data-act="close" title="Back to the chat (Esc)" aria-label="Back to the chat">${GC_X}</button></header>`;
};
// the radio dashboard over the game (the game keeps running underneath); its light pulses with frames heard
GC.radioButton = () => `<button class="gc-ghost gc-radiobtn" data-act="radio" title="Radio dashboard: links, constellation, spectrum, queue"
  aria-label="Radio dashboard" aria-expanded="${!!S.dashOpen}">${GC_RADIO}<span>Radio</span><b class="livedot${$("#liveDot")?.classList.contains("on") ? " on" : ""}"><i></i></b></button>`;
GC.narrow = () => matchMedia("(max-width: 760px)").matches;
GC.markRadio = () => document.querySelectorAll(".gc-radiobtn").forEach((b) => b.setAttribute("aria-expanded", String(!!S.dashOpen)));

// Keys go to the game unless they are meant for something on top of it: a text field, the chat panel,
// the radio dashboard, or a photo / camera sheet.
GC.keysToGame = function (e) {
  const t = e.target;
  if (document.querySelector(".sheet")) return false;
  if (!t || !t.closest) return true;
  if (t.tagName === "TEXTAREA" || t.isContentEditable) return false;
  if (t.tagName === "INPUT" && !["checkbox", "radio", "button"].includes(t.type)) return false;
  return !t.closest("#gcChat, #dash");
};

GC.wire = function (root) {
  root.querySelectorAll("[data-act]").forEach((b) => {
    b.onclick = async () => {
      const a = b.dataset.act, rid = b.dataset.r;
      try {
        if (a === "close") GC.show(false);
        else if (a === "chat") GCCHAT.toggle();
        else if (a === "radio") {
          // on a phone the dashboard and the chat panel share the bottom of the screen: one at a time
          if (!S.dashOpen && GC.narrow() && GCCHAT.open) GCCHAT.close();
          showDash(!S.dashOpen); b.blur();
        }
        else if (a === "home") { GC.focus = null; GC.render(); }
        else if (a === "join") { await GC.post({ a: "answer", r: rid, ok: true }); GC.focus = rid; }
        else if (a === "decline") { await GC.post({ a: "answer", r: rid, ok: false }); await GC.post({ a: "dismiss", r: rid }); GC.focus = null; }
        else if (a === "open") { GC.focus = rid; GC.render(); }
        else if (a === "watch") { GC.focus = null; await GC.post({ a: "watch", r: rid }); }
        else if (a === "unwatch") { await GC.post({ a: "unwatch", r: rid || "" }); GC.focus = null; }
        else if (a === "start") await GC.post({ a: "start", r: rid });
        else if (a === "leave") { await GC.post({ a: "leave", r: rid }); }
        else if (a === "dismiss") { await GC.post({ a: "dismiss", r: rid }); GC.focus = null; }
        else if (a === "invite") await GC.invite(b.dataset.g);
      } catch (e) { toast(e.message, 4000); }
    };
  });
};

// ------------------------------------------------------------------ home: posters
GC.online = () => [...S.contacts.values()].filter((c) => c.online && c.addr !== GC.me());

GC.pickHtml = function (g) {
  const on = GC.online();
  for (const a of [...GC.pick[g]]) if (!on.some((c) => c.addr === a)) GC.pick[g].delete(a);
  if (!on.length) return `<span class="none">No other station on the air yet. Stations appear when their beacons are heard.</span>`;
  return on.map((c) => `<label><input type="checkbox" data-g="${g}" value="${c.addr}" ${GC.pick[g].has(c.addr) ? "checked" : ""}>
    ${avatarHtml(c.addr, "gc-av")}<span>${esc(c.name)}</span></label>`).join("");
};

GC.renderHome = function () {
  const rooms = GC.snap.rooms;
  const dock = rooms.filter((r) => r.state !== "closed" || r.why).map((r) => {
    const host = GC.name(r, r.h), game = GC.snap.games[r.g];
    if (r.state === "invited") {
      const extra = r.g === "race"
        ? `, ${esc(r.o.laps)} laps · ${esc(GC.biomeName(r.o.biome ?? 255))}`
        : r.g === "lyoko"
          ? ` · ${esc(GC.lyokoModeName(r.o.mode ?? 0))} · ${esc(GC.sectorName(r.o.sector ?? 255))}`
          : r.g === "pals"
            ? ` · level ${esc(GC.palsLevelName(r.o.level ?? 0))}`
            : "";
      return `<div class="invite"><span class="who"><b>${esc(host)}</b> invites you to ${esc(game)}
        <small>${esc(r.seats.length)} players${extra}</small></span>
        <button class="yes" data-act="join" data-r="${esc(r.r)}">Join</button><button class="no" data-act="decline" data-r="${esc(r.r)}">Not now</button></div>`;
    }
    if (r.state === "closed") return `<div class="invite"><span class="who">${esc(game)}: ${esc(r.why || "room closed")}</span>
        <button class="no" data-act="dismiss" data-r="${esc(r.r)}">OK</button></div>`;
    const others = r.seats.filter((a) => a !== GC.me()).map((a) => GC.name(r, a)).join(", ");
    return `<div class="invite"><span class="who">${esc(game)}${others ? ` with ${esc(others)}` : " (Solo)"}
        <small>${r.state === "lobby" ? "waiting in the lobby" : "running"}</small></span>
        <button class="open" data-act="open" data-r="${esc(r.r)}">Open</button></div>`;
  }).join("");
  const liveRows = (GC.snap.live || []).map((r) => {
    const game = GC.snap.games[r.g] || r.g;
    const names = (r.player_list || []).map((p) => p.name).join(", ");
    const sub = r.g === "race"
      ? `${GC.biomeName(r.biome)} · ${r.o?.laps || 3} laps${r.live_state === "finished" ? " · finished" : ""}`
      : r.g === "lyoko"
        ? `${GC.lyokoModeName(r.mode ?? 0)} · ${GC.sectorName(r.sector ?? 0)}${r.live_state === "finished" ? " · finished" : ""}`
        : r.g === "pals"
          ? `${GC.palsLevelName(r.level ?? 0)}${r.live_state === "finished" ? " · cleared" : ""}`
          : (r.live_state === "finished" ? "round finished" : "live round");
    return `<div class="invite live-row"><span class="live-badge"><i class="live-dot" aria-hidden="true"></i>LIVE</span>
      <span class="who"><b>${esc(game)}</b> · ${esc(sub)}<small>${esc(names)}</small></span>
      <button class="watch" data-act="watch" data-r="${esc(r.r)}">Watch</button></div>`;
  }).join("");
  const liveSec = liveRows ? `<div class="live-sec"><div class="live-hdr">Live Now</div>${liveRows}</div>` : "";
  const n = (g) => GC.pick[g].size;
  const lyDisabled = GC.lyokoMode === 0 && n("lyoko") === 0;
  const paBtnLabel = n("pals") ? `Invite ${n("pals")} to play` : "Play solo";
  const lyBtnLabel = n("lyoko") ? `Invite ${n("lyoko")} to Lyoko` : (GC.lyokoMode === 1 ? "Solo Co-op" : "Invite");
  $("#gcBody").innerHTML = `${GC.bar("Game center", "", true)}
    <div class="gc-dock">${dock}${liveSec}</div>
    <div class="gc-home">
      <section class="poster p-uno">
        <div class="fan" aria-hidden="true">${typeof UNO !== "undefined" ? UNO.fanHtml() : ""}</div>
        <h2>UNO</h2>
        <p class="tag">Standard rules for 2 to 4 players. Your hand stays on your screen: the host's station shuffles, deals and checks every move.</p>
        <div class="pick">${GC.pickHtml("uno")}</div>
        <div class="row"><button class="go" data-act="invite" data-g="uno" ${n("uno") ? "" : "disabled"}>Invite ${n("uno") ? n("uno") + " to UNO" : ""}</button>
          <span class="hint">Pick 1 to 3 stations</span></div>
      </section>
      <section class="poster p-race">
        <canvas class="bg" aria-hidden="true"></canvas>
        <h2>Slot <em>Rush</em></h2>
        <p class="tag">Top-down combat racing across 5 locations, with carrier seekers, ISI mines, RF jammers, Walsh shields and 64-QAM overdrive. Every car is on the air 15 times a second.</p>
        <div class="pick">${GC.pickHtml("race")}</div>
        <div class="biomes" role="group" aria-label="Location">${GC_BIOMES.map(([id, lbl]) =>
          `<button type="button" data-biome="${id}" aria-pressed="${GC.biome === id}">${esc(lbl)}</button>`).join("")}</div>
        <div class="row"><span class="laps" role="group" aria-label="Laps">${[2, 3, 5].map((l) =>
          `<button data-laps="${l}" aria-pressed="${GC.laps === l}">${l} laps</button>`).join("")}</span>
          <button class="go" data-act="invite" data-g="race" ${n("race") ? "" : "disabled"}>Invite ${n("race") ? n("race") + " to race" : ""}</button></div>
      </section>
      <section class="poster p-lyoko">
        <canvas class="bg" aria-hidden="true"></canvas>
        <h2>Code <em>Lyoko</em></h2>
        <p class="tag">3D virtual expedition across 5 Sectors. Start together at the Scanner Sanctuary, battle X.A.N.A. monsters across branching crossroads, and unlock the distant Way Tower.</p>
        <div class="pick">${GC.pickHtml("lyoko")}</div>
        <div class="ly-opts">
          <div class="ly-modes" role="group" aria-label="Mode">${GC_LYOKO_MODES.map(([id, lbl]) =>
            `<button type="button" data-lymode="${id}" aria-pressed="${GC.lyokoMode === id}">${esc(lbl)}</button>`).join("")}</div>
          <div class="ly-chars" role="group" aria-label="Warrior">${GC_LYOKO_CHARS.map(([id, lbl, col]) =>
            `<button type="button" data-lychar="${id}" aria-pressed="${GC.lyokoChar === id}"><i style="--wc:${col}"></i>${esc(lbl)}</button>`).join("")}</div>
          <div class="ly-sectors" role="group" aria-label="Sector">${GC_LYOKO_SECTORS.map(([id, lbl]) =>
            `<button type="button" data-lysec="${id}" aria-pressed="${GC.lyokoSector === id}">${esc(lbl)}</button>`).join("")}</div>
        </div>
        <div class="row"><button class="go" data-act="invite" data-g="lyoko" ${lyDisabled ? "disabled" : ""}>${esc(lyBtnLabel)}</button>
          <span class="hint">${GC.lyokoMode === 1 ? "Solo or 1 to 3 stations" : "Pick 1 to 3 stations"}</span></div>
      </section>
      <section class="poster p-pals">
        <div class="pa-poster-cast" aria-hidden="true">${GC_PALS_CHARS.map(([id]) => GC.palsFace(id, 64)).join("")}</div>
        <h2>Element <em>Pals</em></h2>
        <p class="tag">Cute co-op puzzle platformer for 1 to 4. Stack up, push together, hold the plates and open the element gates: every level grows with your team.</p>
        <div class="pick">${GC.pickHtml("pals")}</div>
        <div class="pa-opts">
          <div class="pa-chars" role="group" aria-label="Your pal">${GC.palsCharsHtml(GC.palsChar, "data-pachar")}</div>
          <div class="pa-lvls" role="group" aria-label="Level">${GC.palsLevelsHtml(GC.palsLevel, "data-palv")}</div>
        </div>
        <div class="row"><button class="go" data-act="invite" data-g="pals">${esc(paBtnLabel)}</button>
          <span class="hint">Solo (two pals, swap with Q) or 1 to 3 stations</span></div>
      </section>
    </div>`;
  const body = $("#gcBody");
  GC.wire(body);
  body.querySelectorAll(".pick input").forEach((i) => (i.onchange = () => {
    const set = GC.pick[i.dataset.g];
    if (i.checked) { if (set.size >= 3) { i.checked = false; toast("Up to 3 other stations: 4 players in all"); return; } set.add(+i.value); }
    else set.delete(+i.value);
    GC.renderHome();
  }));
  body.querySelectorAll(".biomes button").forEach((b) => (b.onclick = () => { GC.biome = +b.dataset.biome; GC.renderHome(); }));
  body.querySelectorAll(".laps button").forEach((b) => (b.onclick = () => { GC.laps = +b.dataset.laps; GC.renderHome(); }));
  body.querySelectorAll("[data-lymode]").forEach((b) => (b.onclick = () => { GC.lyokoMode = +b.dataset.lymode; GC.renderHome(); }));
  body.querySelectorAll("[data-lychar]").forEach((b) => (b.onclick = () => { GC.lyokoChar = +b.dataset.lychar; GC.renderHome(); }));
  body.querySelectorAll("[data-lysec]").forEach((b) => (b.onclick = () => { GC.lyokoSector = +b.dataset.lysec; GC.renderHome(); }));
  body.querySelectorAll("[data-pachar]").forEach((b) => (b.onclick = () => { GC.palsChar = +b.dataset.pachar; GC.renderHome(); }));
  body.querySelectorAll("[data-palv]").forEach((b) => (b.onclick = () => { GC.palsLevel = +b.dataset.palv; GC.renderHome(); }));
  GC.backdrop(body.querySelector(".poster.p-race canvas.bg"), GC.biome);
  GC.lyokoBackdrop(body.querySelector(".poster.p-lyoko canvas.bg"), GC.lyokoSector);
};

GC.invite = async function (g) {
  const players = [...GC.pick[g]];
  const o = g === "race"
    ? { laps: GC.laps, biome: GC.biome }
    : g === "lyoko"
      ? { mode: GC.lyokoMode, sector: GC.lyokoSector, char: GC.lyokoChar }
      : g === "pals"
        ? { level: GC.palsLevel, char: GC.palsChar }
        : {};
  const j = await GC.post({ a: "create", game: g, players, o });
  GC.pick[g].clear();
  GC.focus = j.r;
  GC.render();
};

// animated biome backdrop behind the race poster / lobby (drawn by race.js)
GC.backdrop = function (cv, biomeOpt = 0) {
  cancelAnimationFrame(GC.anim);
  if (!cv || typeof RACE === "undefined") return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frame = (t) => {
    if (!cv.isConnected) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    RACE.backdrop(c, w, h, t / 1000, biomeOpt);
    if (!still) GC.anim = requestAnimationFrame(frame);
  };
  GC.anim = requestAnimationFrame(frame);
};

// animated Supercomputer / Carthage grid backdrop behind the Code Lyoko poster & lobby
GC.lyokoBackdrop = function (cv, sectorOpt = 255) {
  cancelAnimationFrame(GC.lyokoAnim);
  if (!cv || typeof LYOKO === "undefined" || !LYOKO.backdrop) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frame = (t) => {
    if (!cv.isConnected) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (w && h && (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr))) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    const c = cv.getContext("2d");
    if (c && w && h) {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      LYOKO.backdrop(c, w, h, t / 1000, sectorOpt);
    }
    if (!still) GC.lyokoAnim = requestAnimationFrame(frame);
  };
  GC.lyokoAnim = requestAnimationFrame(frame);
};

// ------------------------------------------------------------------ lobby
GC.renderLobby = function (r) {
  const me = GC.me(), host = r.h === me, game = GC.snap.games[r.g];
  const needsSync = r.g === "race" || r.g === "lyoko" || r.g === "pals";
  const synced = (a) => !needsSync || a === r.h || r.sync?.[a];
  const chars = r.o?.chars || {};
  const rows = r.seats.map((a) => {
    const st = r.st[a] || "invited";
    let txt = a === r.h ? "host" : GC_STATUS[st] || st;
    if (needsSync && st === "joined" && a !== r.h) txt = synced(a) ? "in, clock synced" : "in, syncing clock…";
    const cBadge = r.g === "lyoko" ? `<span class="ly-wtag" style="--wc:${(GC_LYOKO_CHARS.find((x) => x[0] === (chars[a] ?? 0)) || GC_LYOKO_CHARS[0])[2]}">${esc(GC.charName(chars[a] ?? 0))}</span>`
      : r.g === "pals" && chars[a] !== undefined ? `<span class="pa-tag" style="--pc:${(GC_PALS_CHARS[chars[a] | 0] || GC_PALS_CHARS[0])[2]}">${GC.palsFace(chars[a], 20)}${esc(GC.palsCharName(chars[a]))}</span>` : "";
    return `<li class="${st}"><span class="dot"></span><span class="nm">${esc(GC.name(r, a))}${a === me ? " (you)" : ""}${cBadge}</span><span class="st">${esc(txt)}</span></li>`;
  }).join("");
  const joined = r.seats.filter((a) => r.st[a] === "joined");
  const minP = ((r.g === "lyoko" && r.o?.mode === 1) || r.g === "pals") ? 1 : 2;
  const ready = joined.length >= minP && joined.every(synced);
  let acts = "", note = "";
  if (r.state === "closed") {
    acts = `<button class="primary" data-act="dismiss" data-r="${esc(r.r)}">Back to the game center</button>`;
    note = r.why || "This room is closed.";
  } else if (r.state === "invited") {
    acts = `<button class="primary" data-act="join" data-r="${esc(r.r)}">Join</button><button class="gc-ghost" data-act="decline" data-r="${esc(r.r)}">Not now</button>`;
  } else if (host) {
    const verb = r.g === "lyoko" ? `Virtualize (${joined.length})`
      : r.g === "pals" ? (joined.length === 1 ? `Play level ${(r.o?.level ?? 0) + 1} solo` : `Play level ${(r.o?.level ?? 0) + 1} with ${joined.length} pals`)
        : `Start with ${joined.length} players`;
    acts = `<button class="primary" data-act="start" data-r="${esc(r.r)}" ${ready ? "" : "disabled"}>${esc(verb)}</button>
      <button class="gc-ghost" data-act="leave" data-r="${esc(r.r)}">Close room</button>`;
    note = joined.length < minP ? "Start becomes available when someone joins. Stations that haven't answered stay out."
      : !ready ? "Waiting for the clock sync (a few pings over the air)."
        : r.g === "pals" ? "Pick the level and your pal. Everyone can change pals until you start." : "Choose your Warrior below before virtualizing.";
  } else {
    acts = `<button class="gc-ghost" data-act="leave" data-r="${esc(r.r)}">Leave</button>`;
    note = `${GC.name(r, r.h)} starts the game. Pick your ${r.g === "pals" ? "pal" : "Warrior"} above.`;
  }
  const activeBiome = r.biome !== null && r.biome !== undefined ? r.biome : (r.g === "lyoko" ? (r.o?.sector ?? 255) : (r.o?.biome ?? 255));
  const loc = r.g === "lyoko" ? GC.sectorName(activeBiome) : GC.biomeName(activeBiome);
  const sub = r.state === "closed" ? "Room closed"
    : r.g === "race" ? `${r.o.laps} laps · ${loc}, ${GC.name(r, r.h)} is hosting`
      : r.g === "lyoko" ? `${GC.lyokoModeName(r.o?.mode ?? 0)} · ${loc}, ${GC.name(r, r.h)} is hosting`
      : r.g === "pals" ? `Level ${GC.palsLevelName(r.o?.level ?? 0)}, ${GC.name(r, r.h)} is hosting`
        : `${GC.name(r, r.h)} is hosting and deals`;
  let locPick = "";
  if (host && r.g === "race" && r.state === "lobby") {
    locPick = `<div class="biomes lobby-biomes" role="group" aria-label="Location">${GC_BIOMES.map(([id, lbl]) =>
      `<button type="button" data-biome="${id}" aria-pressed="${(r.o?.biome ?? 255) === id}">${esc(lbl)}</button>`).join("")}</div>`;
  } else if (r.g === "lyoko" && r.state === "lobby") {
    const myChar = chars[me] ?? 0;
    const hostPick = host ? `<div class="ly-modes" role="group" aria-label="Mode">${GC_LYOKO_MODES.map(([id, lbl]) =>
        `<button type="button" data-lobby-lymode="${id}" aria-pressed="${(r.o?.mode ?? 0) === id}">${esc(lbl)}</button>`).join("")}</div>
      <div class="ly-sectors" role="group" aria-label="Sector">${GC_LYOKO_SECTORS.map(([id, lbl]) =>
        `<button type="button" data-lobby-lysec="${id}" aria-pressed="${(r.o?.sector ?? 255) === id}">${esc(lbl)}</button>`).join("")}</div>` : "";
    const charPick = r.st[me] === "joined"
      ? `<div class="ly-chars" role="group" aria-label="Your Warrior">${GC_LYOKO_CHARS.map(([id, lbl, col]) =>
        `<button type="button" data-lobby-lychar="${id}" aria-pressed="${myChar === id}"><i style="--wc:${col}"></i>${esc(lbl)}</button>`).join("")}</div>` : "";
    locPick = `<div class="ly-opts lobby-lyopts">${hostPick}${charPick}</div>`;
  } else if (r.g === "pals" && r.state === "lobby") {
    const hostPick = host ? `<div class="pa-lvls" role="group" aria-label="Level">${GC.palsLevelsHtml(r.o?.level ?? 0, "data-lobby-palv")}</div>` : "";
    const charPick = r.st[me] === "joined"
      ? `<div class="pa-chars" role="group" aria-label="Your pal">${GC.palsCharsHtml(chars[me] ?? (r.seats.indexOf(me) % 4), "data-lobby-pachar")}</div>` : "";
    locPick = `<div class="pa-opts lobby-paopts">${hostPick}${charPick}</div>`;
  }
  const hasBg = r.g === "race" || r.g === "lyoko";        // (Element Pals: a CSS sky)
  $("#gcBody").innerHTML = `<div class="lobby-bg ${r.g}">${hasBg ? "<canvas></canvas>" : ""}</div>
    ${GC.bar(`<button class="gc-ghost" data-act="home">Game center</button>`)}
    <div class="lobby ${r.g}"><h3>${esc(game)}</h3><p class="sub">${esc(sub)}</p>${locPick}<ul>${rows}</ul>
      <div class="acts">${acts}</div>${note ? `<p class="note">${esc(note)}</p>` : ""}</div>`;
  GC.wire($("#gcBody"));
  $("#gcBody").querySelectorAll(".lobby-biomes button").forEach((b) => (b.onclick = () =>
    GC.post({ a: "opts", r: r.r, o: { biome: +b.dataset.biome } }).catch((e) => toast(e.message))));
  $("#gcBody").querySelectorAll("[data-lobby-lymode]").forEach((b) => (b.onclick = () =>
    GC.post({ a: "opts", r: r.r, o: { mode: +b.dataset.lobbyLymode } }).catch((e) => toast(e.message))));
  $("#gcBody").querySelectorAll("[data-lobby-lysec]").forEach((b) => (b.onclick = () =>
    GC.post({ a: "opts", r: r.r, o: { sector: +b.dataset.lobbyLysec } }).catch((e) => toast(e.message))));
  $("#gcBody").querySelectorAll("[data-lobby-lychar]").forEach((b) => (b.onclick = () =>
    GC.post({ a: "char", r: r.r, c: +b.dataset.lobbyLychar }).catch((e) => toast(e.message))));
  $("#gcBody").querySelectorAll("[data-lobby-palv]").forEach((b) => (b.onclick = () =>
    GC.post({ a: "opts", r: r.r, o: { level: +b.dataset.lobbyPalv } }).catch((e) => toast(e.message))));
  $("#gcBody").querySelectorAll("[data-lobby-pachar]").forEach((b) => (b.onclick = () => {
    GC.palsChar = +b.dataset.lobbyPachar;
    GC.post({ a: "char", r: r.r, c: +b.dataset.lobbyPachar }).catch((e) => toast(e.message));
  }));
  if (r.g === "race") GC.backdrop($("#gcBody .lobby-bg canvas"), activeBiome);
  if (r.g === "lyoko") GC.lyokoBackdrop($("#gcBody .lobby-bg canvas"), activeBiome);
};

// ------------------------------------------------------------------ game clock (host's clock), for the race
GC.syncClock = async function (rid) {
  const c = GC.clocks[rid] || (GC.clocks[rid] = { s: [], off: null });
  const t1 = performance.now();
  let j;
  try { j = await api(`/api/gc/clock?r=${encodeURIComponent(rid)}`); } catch (e) { return; }
  const t2 = performance.now();
  c.s.push({ rtt: t2 - t1, off: j.t - (t1 + t2) / 2000, at: t2 });
  c.s = c.s.filter((x) => t2 - x.at < 20000).slice(-12);
  c.off = c.s.reduce((a, b) => (b.rtt < a.rtt ? b : a)).off;
};
GC.now = (rid) => performance.now() / 1000 + (GC.clocks[rid]?.off ?? 0);

// ------------------------------------------------------------------ wiring
(function () {
  $("#gcBtn").onclick = () => GC.show(!GC.open);
  document.addEventListener("keydown", (e) => {
    if (!GC.open || !GC.keysToGame(e)) return;
    const active = GC.current() || GC.watching();
    if (GC.mounted && active && GC.mods[active.g]?.onKey && GC.mods[active.g].onKey(e)) { e.preventDefault(); return; }
    if (e.key === "Escape") { GC.show(false); e.preventDefault(); }
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => GC.load());
  else GC.load();
})();

// app.js calls this when the station list changes: refresh the player pickers
GC.contactsChanged = function () {
  if (GC.open && GC.snap && !GC.mounted && !GC.current() && !GC.watching()) GC.renderHome();
};
