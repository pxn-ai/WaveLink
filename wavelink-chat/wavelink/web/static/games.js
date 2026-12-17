"use strict";
/* Game center shell: picker, invitations, live spectators, and lobbies.  The games live in
   separate modules registered in GC.mods. Arena uses Lyoko rooms with its own renderer.
   Uses app.js globals ($, S, api, toast, esc, hue, contactName). */

const GC = {
  snap: null, open: false, focus: null, mods: {},
  game: "lyoko", inviting: false, warriorRoom: null,
  localGame: null, saving: null, pick: { uno: new Set(), race: new Set(), lyoko: new Set(), pals: new Set(), los: new Set() },
  clocks: {}, mounted: null,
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
const GC_ARENA = 2;
const GC_LYOKO_MODES = [
  [0, "PvP"],
  [1, "XANA"],
  [GC_ARENA, "Arena"],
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
GC.palsLevelName = level => `${level + 1}. ${PA_LEVELS[level]?.name || ""}`;
GC.palsCharName = id => PA_CHARS[id]?.name || "";
GC.lyokoModeName = (m) => (GC_LYOKO_MODES.find((x) => x[0] === m) || GC_LYOKO_MODES[0])[1];
GC.sectorName = (s) => (GC_LYOKO_SECTORS.find((x) => x[0] === s) || GC_LYOKO_SECTORS[0])[2];
// Read the game definitions at render time, after the Lyoko scripts load.
GC.lyokoLoadout = (id) => {
  const warrior=LY_CHARS[id];
  const transport=LY_PICKUPS[OWN_VEHICLE[id]] || "Ride-along";
  return [warrior.weapon,warrior.skill,transport].join(" · ");
};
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
  if (!open) {
    GC.stopPreview();
    GC.overlayChanged(true);
    GC.inviting = false;
    $("#gcBtn").focus({preventScroll:true});
  }
  GC.render();
  if (open) GC.overlayChanged(false);
};

GC.overlayChanged = function (open) {
  const game = GC.mods[GC.mounted?.g];
  if (open) game?.clearInputs?.();
  game?.syncTouchOverlay?.();
};

GC.unmount = function () {
  if (GC.mounted && GC.mods[GC.mounted.g]?.unmount) GC.mods[GC.mounted.g].unmount();
  GC.mounted = null;
};

GC.render = function () {
  const rooms = GC.snap?.rooms || [];
  const invites = rooms.filter((r) => r.state === "invited");
  $("#gcBtn .dot").hidden = !invites.length;
  if (!GC.open) return GC.renderChatBanner(invites);
  if (!GC.snap) return;
  const room = GC.current();
  const playing = room && room.me_seat !== null && (room.state === "playing" ||
    (room.state === "over" && ["race", "lyoko", "pals", "los"].includes(room.g)));
  const match = playing ? room : !room ? GC.watching() : null;
  if (room || match) GC.localGame = null;
  if (match || GC.localGame) {
    GC.inviting = false;
    GC.warriorRoom = null;
    const arena = match?.g === "lyoko" && (match.o?.mode ?? match.mode) === GC_ARENA;
    const g = arena ? "arena" : match?.g || GC.localGame;
    const spec = !!match?.spectator, r = match?.r ?? null;
    if (!GC.mods[g]) return;
    if (GC.mounted?.g !== g || GC.mounted.r !== r || GC.mounted.spec !== spec) {
      GC.unmount();
      GC.mounted = { r, g, spec };
      GC.stopPreview();
    }
    GC.mods[g].show(match, $("#gcBody"));
    return;
  }
  if (GC.mounted) GC.unmount();
  if (room) {
    GC.game = room.g;
    GC.inviting = false;
    GC.renderLobby(room);
  } else if (GC.inviting) GC.renderInvites();
  else GC.renderHome();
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
  const fromChat = root.id === "gameBanner";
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
        else if (a === "home") { GC.home(); }
        else if (a === "lobby") { GC.choose(b.dataset.g); }
        else if (a === "warriors") { GC.warriorRoom = rid; GC.render(); }
        else if (a === "sectors") { GC.warriorRoom = null; GC.render(); }
        else if (a === "tour") { previewCarthage(); }
        else if (a === "join" || a === "watch") {
          await GC.post(a === "join" ? { a: "answer", r: rid, ok: true } : { a: "watch", r: rid });
          GC.focus = a === "join" ? rid : null;
          await GC.load();
          if (fromChat && !GC.open) GC.show(true);
        }
        else if (a === "decline") {
          await GC.post({ a: "answer", r: rid, ok: false });
          await GC.post({ a: "dismiss", r: rid });
          if (GC.focus === rid) GC.focus = null;
          await GC.load();
        }
        else if (a === "open") { GC.focus = rid; GC.render(); }
        else if (a === "unwatch") { await GC.post({ a: "unwatch", r: rid || "" }); GC.focus = null; await GC.load(); }
        else if (a === "start") {
          if (GC.saving) await GC.saving;
          await GC.post({ a: "start", r: rid });
          await GC.load();
        }
        else if (a === "leave") { await GC.post({ a: "leave", r: rid }); await GC.load(); }
        else if (a === "dismiss") { await GC.post({ a: "dismiss", r: rid }); GC.focus = null; await GC.load(); }
        else if (a === "invite") {
          b.disabled = true;
          try { await GC.invite(b.dataset.g); } finally { b.disabled = false; }
        }
      } catch (e) { toast(e.message, 4000); }
    };
  });
};

// ------------------------------------------------------------------ invitations and spectators
// Show actionable rooms in chat without adding messages to the conversation.
GC.renderChatBanner = function (invites) {
  const banner = $("#gameBanner");
  const playing = GC.snap?.rooms.some(r => r.state === "playing" && r.me_seat !== null);
  const live = playing ? [] : (GC.snap?.live || []).filter(r => r.live_state !== "finished");
  const html = [...invites, ...live].map(r => {
    const invited = r.state === "invited", rid = esc(r.r);
    const detail = invited ? `Invite from ${GC.name(r, r.h)}`
      : (r.player_list || []).map(p => p.name).join(", ");
    const actions = invited
      ? `<button data-act="join" data-r="${rid}">Join</button><button data-act="decline" data-r="${rid}">Not now</button>`
      : `<button data-act="watch" data-r="${rid}">Watch</button>`;
    return `<div class="game-notice">
      ${invited ? GC_PAD : '<span class="game-live">Live</span>'}
      <div class="game-info"><strong>${esc(GC.snap.games[r.g] || r.g)}</strong>
        <small title="${esc(detail)}">${esc(detail)}</small></div>${actions}
    </div>`;
  }).join("");
  // Periodic live announcements shouldn't replace buttons under a user's finger.
  if (banner._html === html) return;
  const box = $("#msgs"), atBottom = S.cur && nearBottom(box);
  banner._html = html;
  banner.hidden = !html;
  banner.innerHTML = html;
  GC.wire(banner);
  if (atBottom) box.scrollTop = box.scrollHeight;
};

GC.online = () => [...S.contacts.values()].filter((c) => c.online && c.addr !== GC.me());
GC.roomsHtml = function (g) {
  const dock = GC.snap.rooms.filter((r) => r.g === g && (r.state !== "closed" || r.why)).map((r) => {
    const host = GC.name(r, r.h), game = GC.snap.games[r.g];
    if (r.state === "invited") {
      const extra = r.g === "race"
        ? `, ${esc(r.o.laps)} laps · ${esc(GC.biomeName(r.o.biome ?? 255))}`
        : r.g === "lyoko"
          ? ` · ${esc(GC.lyokoModeName(r.o.mode ?? 0))} · ${esc(GC.sectorName(r.o.sector ?? 255))}`
          : r.g === "pals" ? ` · Level ${esc(GC.palsLevelName(r.o.level ?? 0))}` : "";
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
  const liveRows = (GC.snap.live || []).filter((r) => r.g === g).map((r) => {
    const game = GC.snap.games[r.g] || r.g;
    const names = (r.player_list || []).map((p) => p.name).join(", ");
    const sub = r.g === "race"
      ? `${GC.biomeName(r.biome)} · ${r.o?.laps || 3} laps${r.live_state === "finished" ? " · finished" : ""}`
      : r.g === "lyoko"
        ? `${GC.lyokoModeName(r.mode ?? 0)} · ${GC.sectorName(r.sector ?? 0)}${r.live_state === "finished" ? " · finished" : ""}`
        : r.g === "pals" ? `${GC.palsLevelName(r.level ?? 0)}${r.live_state === "finished" ? " · cleared" : ""}`
        : (r.live_state === "finished" ? "round finished" : "live round");
    return `<div class="invite live-row"><span class="live-badge"><i class="live-dot" aria-hidden="true"></i>LIVE</span>
      <span class="who"><b>${esc(game)}</b> · ${esc(sub)}<small>${esc(names)}</small></span>
      <button class="watch" data-act="watch" data-r="${esc(r.r)}">Watch</button></div>`;
  }).join("");
  return dock + (liveRows ? `<div class="live-sec"><div class="live-hdr">Live Now</div>${liveRows}</div>` : "");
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
    if (GC.mods[GC.mounted?.g]?.onKey?.(e)) { e.preventDefault(); return; }
    if (document.querySelector(".carthage-tour[open]")) return;
    if (!GC.mounted && $("#gcBody .gc-home")) {
      if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        GC.slide(e.key === "ArrowLeft" ? -1 : 1);
        $("#gcBody .current .gc-cta").focus({preventScroll:true});
        e.preventDefault();
        return;
      }
      if (e.key === "Enter" && !e.repeat && !e.target.closest?.("#gc button")) {
        GC.choose(GC.game);
        e.preventDefault();
        return;
      }
    }
    if (e.key === "Escape") { GC.show(false); e.preventDefault(); }
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => GC.load());
  else GC.load();
})();

// app.js calls this when the station list changes: refresh the player pickers
GC.contactsChanged = function () {
  if (GC.open && GC.snap && !GC.mounted && GC.inviting) GC.render();
};
