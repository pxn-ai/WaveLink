"use strict";
// The picker and invite list are local. Only the hub decides who's in a room,
// who can change options, and when a game starts.
const GC_TITLES = {
  lyoko: {
    title: "Code <em>Lyoko</em>", genre: "3D action", players: "1–4 players", extra: "5 sectors",
    copy: "Face off in PvP, take on XANA or race through Arena checkpoints with your team.",
  },
  race: {
    title: "Slot <em>Rush</em>", genre: "Combat racing", players: "2–4 players", extra: "5 locations",
    copy: "Race through neon streets and mountain passes. Grab a boost or jam a rival on the final lap.",
  },
  uno: {
    title: "UNO", genre: "Card game", players: "2–4 players", extra: "Classic rules",
    copy: "Match a colour or number, turn the tables with a Wild, and call UNO before your last card.",
  },
  pals: {
    title: "Element <em>Pals</em>", genre: "Co-op platformer", players: "1–4 players", extra: "8 levels",
    copy: "Stack up, combine elemental powers and carry the key to the door. Playing solo? Swap between two pals.",
  },
  los: {
    title: "Last One <em>Standing</em>", genre: "Battle royale", players: "1–4 players", extra: "Solo & radio",
    copy: "Glide onto a voxel island, gear up and stay ahead of the storm. Play against bots or invite up to three stations.",
  },
};
const GC_ORDER = Object.keys(GC_TITLES);
const GC_SECTOR_ART = ["Forest.png", "Desert.webp", "Ice.webp", "Mountain.webp", "Carthage_Sector_5.webp"];
const gcIcon = path => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path fill="none" d="${path}"/></svg>`;
const GC_NEXT = gcIcon("m9 5 7 7-7 7");
const GC_PLAYERS = gcIcon("M15 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1M8.5 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7M16 5a3 3 0 0 1 0 6m2 3q4 1 4 6");
const GC_PAD = gcIcon("M8 5h8q4 0 5 6l1 6q0 4-4 1l-3-3H9l-3 3q-4 3-4-1l1-6q1-6 5-6ZM6 10h4M8 8v4m7-1h.1M18 9h.1");

GC.home = function () {
  GC.focus = null;
  GC.localGame = null;
  GC.inviting = false;
  GC.warriorRoom = null;
  GC.render();
};
GC.choose = function (g) {
  GC.game = g;
  GC.localGame = null;
  GC.inviting = true;
  GC.render();
};

function gameArt(g, sector = 255, warrior = null) {
  if (g === "uno") return `<div class="gc-art velvet" aria-hidden="true"><div class="gc-fan">${UNO.fanHtml()}</div></div>`;
  if (g === "race") return `<div class="gc-art speedway" aria-hidden="true"><canvas></canvas></div>`;
  if (g === "pals") return '<div class="gc-art meadow" aria-hidden="true"><canvas></canvas></div>';
  if (g === "los") return '<div class="gc-art island" aria-hidden="true"></div>';
  const image = GC_SECTOR_ART[sector];
  return `<div class="gc-art cyberspace${image ? " landscape" : ""}" aria-hidden="true"
      ${image ? `style="background-image:url('/static/sectors/${image}')"` : ""}>
    ${warrior !== null ? '<div class="gc-model warrior"><span>Loading warrior…</span></div>'
      : image ? "" : '<div class="gc-model carthage"></div>'}</div>`;
}

GC.renderHome = function () {
  const body = $("#gcBody");
  if (!body.querySelector(".gc-home")) {
    if (GCCHAT.open) GCCHAT.close();
    body.innerHTML = `<div class="gc-home" role="region" aria-label="Game Picker" aria-roledescription="carousel">
      <header class="picker-head"><h1>${GC_PAD} Game Picker</h1><div class="gc-activity"></div>
        <button class="gc-close" data-act="close" aria-label="Back to chat" title="Back to chat (Esc)">${GC_X}</button>
      </header>
      <div class="gc-track">${GC_ORDER.map(g => {
        const t = GC_TITLES[g];
        return `<article class="gc-game p-${g}" data-game="${g}" aria-label="${esc(GC.snap.games[g])}">
          ${gameArt(g)}
          <div class="gc-copy">
            <div class="gc-genre">${t.genre}</div>
            <h2>${t.title}</h2>
            <div class="gc-facts">${GC_PLAYERS} ${t.players}<i></i>${t.extra}</div>
            <p>${t.copy}</p>
            <button type="button" class="gc-cta" data-act="lobby" data-g="${g}">Open lobby ${GC_NEXT}</button>
          </div>
        </article>`;
      }).join("")}
        <button class="gc-arrow prev" aria-label="Previous game">${GC_NEXT}</button>
        <button class="gc-arrow next" aria-label="Next game">${GC_NEXT}</button>
      </div>
      <nav class="gc-pages" aria-label="Choose a game">${GC_ORDER.map(g =>
        `<button data-page="${g}" aria-label="${esc(GC.snap.games[g])}"><i></i></button>`).join("")}</nav>
      <span class="gc-reader" aria-live="polite"></span>
    </div>`;
    GC.wire(body);
    const track = body.querySelector(".gc-track");
    track.querySelector(".prev").onclick = () => GC.slide(-1);
    track.querySelector(".next").onclick = () => GC.slide(1);
    body.querySelectorAll("[data-page]").forEach(b => b.onclick = () => GC.center(b.dataset.page));
    for (const card of track.querySelectorAll(".gc-game")) {
      card.onclick = e => {
        if (e.target.closest("button")) return;
        if (card.dataset.game === GC.game) GC.choose(GC.game);
        else GC.center(card.dataset.game);
      };
    }
    bindSwipe(track);
    GC.center(GC.game);
    body.querySelector(".current .gc-cta").focus({preventScroll:true});
  } else GC.preview(body.querySelector(".gc-game.current"), GC.game);

  // A single game-specific shortcut keeps incoming invitations discoverable
  // while the names and controls stay in the corresponding lobby.
  const activity = body.querySelector(".gc-activity");
  const html = GC_ORDER.map(g => {
    const rooms = GC.snap.rooms.filter(r => r.g === g);
    const status = rooms.some(r => r.state === "invited") ? "Invite"
      : rooms.some(r => r.state === "lobby") ? "Lobby"
      : GC.snap.live?.some(r => r.g === g) ? "Live" : "";
    return status ? `<button data-act="lobby" data-g="${g}">${esc(GC.snap.games[g])} · ${status}</button>` : "";
  }).join("");
  if (activity.innerHTML !== html) { activity.innerHTML = html; GC.wire(activity); }
};

GC.slide = function (step) {
  GC.center(GC_ORDER[(GC_ORDER.indexOf(GC.game) + step + GC_ORDER.length) % GC_ORDER.length]);
};
GC.center = function (game) {
  const home = $("#gcBody .gc-home");
  GC.game = game;
  home.dataset.current = game;
  const active = home.querySelector(`[data-game="${game}"]`);
  active.removeAttribute("aria-hidden");
  if (document.activeElement?.closest(".gc-game")) active.querySelector("button").focus({preventScroll:true});
  for (const card of home.querySelectorAll(".gc-game")) {
    const g = card.dataset.game;
    const offset = GC_ORDER.indexOf(g) - GC_ORDER.indexOf(game);
    const n = GC_ORDER.length;
    const pos = offset - n * Math.round(offset / n);
    // Recycle the far card behind the incoming and outgoing slides.
    card.classList.toggle("recycle", Math.abs(Number(card.dataset.pos) - pos) > n / 2);
    card.dataset.pos = pos;
    card.classList.toggle("current", pos === 0);
    card.setAttribute("aria-hidden", String(pos !== 0));
    card.querySelector("button").tabIndex = pos ? -1 : 0;
    home.querySelector(`[data-page="${g}"]`).setAttribute("aria-current", String(!pos));
  }
  home.querySelector(".gc-reader").textContent = GC.snap.games[game];
  GC.preview(active, game);
};

function bindSwipe(track) {
  let drag, moved, lastWheel = -Infinity, distance = 0, stepped = false;
  track.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    moved = false;
    if (e.target.closest(".gc-arrow")) return;
    drag = {x:e.clientX, y:e.clientY, id:e.pointerId};
  };
  track.onpointermove = e => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    if (!moved && Math.abs(dx) < Math.max(8, Math.abs(e.clientY - drag.y))) return;
    if (!moved) {
      moved = true;
      track.setPointerCapture(e.pointerId);
      track.classList.add("dragging");
    }
    const limit = track.clientWidth * .65;
    track.style.setProperty("--drag", Math.max(-limit, Math.min(limit, dx)) + "px");
  };
  track.onpointerup = track.onpointercancel = track.onlostpointercapture = e => {
    // Touch transfers implicit capture from a child to the track. The
    // child's lostpointercapture bubbles here before the swipe has ended.
    if (e.type === "lostpointercapture" && e.target !== track) return;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    drag = null;
    track.classList.remove("dragging");
    track.style.removeProperty("--drag");
    if (e.type === "pointerup" && moved && Math.abs(dx) > Math.min(65, track.clientWidth * .1)) GC.slide(dx < 0 ? 1 : -1);
  };
  track.addEventListener("click", e => {
    if (moved && e.detail) { e.preventDefault(); e.stopPropagation(); }
    moved = false;
  }, true);
  // A Mac trackpad emits a tail of wheel events long after the fingers lift.
  track.addEventListener("wheel", e => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.ctrlKey) return;
    e.preventDefault();
    if (e.timeStamp - lastWheel > 180) { distance = 0; stepped = false; }
    lastWheel = e.timeStamp;
    distance += e.deltaX * (e.deltaMode ? 16 : 1);
    if (!stepped && Math.abs(distance) > 38) { GC.slide(Math.sign(distance)); stepped = true; }
  }, {passive:false});
}

// Keep the artwork mounted across presence, seat and clock updates. Only
// replace a panel if its contents changed, preserving scroll and keyboard focus.
function setupScreen(g, step, panel, sector = 255, warrior = null) {
  const body = $("#gcBody");
  const screen = g + "-" + step;
  if (body.querySelector(".gc-setup")?.dataset.screen !== screen) {
    const back = step === "warrior" && GC.current()?.h === GC.me() ? "sectors" : "home";
    const label = back === "sectors" ? "Sector" : "Game Picker";
    body.innerHTML = `<div class="gc-setup p-${g} step-${step}" data-screen="${screen}">
      <div class="gc-scene"></div>
      ${GC.bar(`<button class="gc-ghost gc-back" data-act="${back}">${GC_NEXT} ${label}</button>`)}
      <div class="gc-stage">
        <div class="gc-caption"></div>
        <section class="lobby ${g}"></section>
      </div></div>`;
    GC.wire(body.querySelector(".gc-bar"));
  }
  const scene = body.querySelector(".gc-scene");
  const art = gameArt(g, sector, warrior);
  if (scene._art !== art) { scene.innerHTML = art; scene._art = art; }
  GC.preview(scene, g, sector, warrior);
  const caption = body.querySelector(".gc-caption");
  const name = warrior !== null ? GC.charName(warrior)
    : step === "race" ? GC.biomeName(sector) : step === "sector" ? GC.sectorName(sector) : GC.snap.games[g];
  const detail = warrior !== null ? (GC.current()?.o?.mode === GC_ARENA
    ? GC.mods.arena.loadout(warrior) : GC.lyokoLoadout(warrior))
    : step === "race" ? "Race location" : step === "sector" ? "Starting sector" : GC_TITLES[g].genre;
  const text = `<strong>${esc(name)}</strong><span>${esc(detail)}</span>`;
  if (caption.innerHTML !== text) caption.innerHTML = text;

  const box = body.querySelector(".lobby");
  if (box._html === panel) return;
  const entering = box._html === undefined;
  const focus = box.contains(document.activeElement) ? document.activeElement : null;
  const key = focus?.getAttributeNames().find(k => k.startsWith("data-"));
  const top = box.scrollTop;
  box.innerHTML = panel;
  box._html = panel;
  GC.wire(box);
  if (entering) {
    box.setAttribute("tabindex", "-1");
    box.focus({preventScroll:true});
  }
  if (key) {
    const next = Array.from(box.querySelectorAll(`[${key}]`)).find(b =>
      b.getAttribute(key) === focus.getAttribute(key) && b.value === focus.value && b.dataset.r === focus.dataset.r);
    next?.focus({preventScroll:true});
  }
  box.scrollTop = top;
}

GC.renderInvites = function () {
  const g = GC.game, contacts = GC.online(), selected = GC.pick[g];
  for (const a of selected) if (!contacts.some(c => c.addr === a)) selected.delete(a);
  const list = contacts.map(c => `<label>
    ${avatarHtml(c.addr, "gc-av")}<span>${esc(c.name)}</span>
    <input type="checkbox" value="${+c.addr}" data-contact="${+c.addr}" ${selected.has(c.addr) ? "checked" : ""}>
  </label>`).join("");
  const solo = !selected.size && (g === "lyoko" || g === "pals" || g === "los");
  const invites = GC.roomsHtml(g);
  const panel = `<div class="gc-genre">${esc(GC.snap.games[g])}</div><h3>Game Lobby</h3>
    ${invites ? `<div class="gc-rooms">${invites}</div>` : ""}
    <div class="gc-label">Invite players <span>${selected.size} / 3</span></div>
    <div class="pick">${list || '<p class="note">No other stations are online. Players will appear here when they connect.</p>'}</div>
    <button class="gc-cta go" data-act="invite" data-g="${g}" ${selected.size || solo ? "" : "disabled"}>
      ${solo ? "Play solo" : selected.size ? "Send invites" : "Select players"} ${GC_NEXT}</button>
    <p class="note">${g === "lyoko" ? "Play XANA or Arena solo. Invite players to unlock PvP." : g === "pals"
      ? "Play solo with a buddy or invite up to three players. Pick your pal and level next."
      : g === "los" ? "Play solo against bots, or invite up to three players to play over the radio."
      : "Invite one to three players to start a game."}</p>`;
  setupScreen(g, "invite", panel);
  $("#gcBody").querySelectorAll(".pick input").forEach(input => input.onchange = () => {
    if (!input.checked) selected.delete(+input.value);
    else if (selected.size < 3) selected.add(+input.value);
    else { input.checked = false; toast("Up to four players per game."); return; }
    GC.renderInvites();
  });
};

GC.invite = async function (g) {
  const players = [...GC.pick[g]];
  if (g === "los" && !players.length) {         // solo against bots runs in the browser alone
    GC.localGame = g;
    GC.inviting = false;
    GC.render();
    return;
  }
  const o = g === "lyoko" ? {mode:players.length ? 0 : 1, sector:255} : {};
  const {r} = await GC.post({a:"create", game:g, players, o});
  GC.pick[g].clear();
  GC.warriorRoom = null;
  GC.focus = r;
  await GC.load();
};

function choices(name, key, items, value, disabled = []) {
  const buttons = items.map(([id, label, col]) => {
    const tag = key === "lobby-pachar" ? `<img src="${PALS.portrait(id, 32)}" alt="" width="32" height="32">`
      : key === "lobby-lychar" ? `<i style="--wc:${col}"></i>` : "";
    return `<button data-${key}="${id}" aria-pressed="${id === value}" ${disabled.includes(id) ? "disabled" : ""}>${tag}${esc(label)}</button>`;
  }).join("");
  return `<div class="gc-label">${name}</div><div class="gc-options" role="group" aria-label="${name}">${buttons}</div>`;
}

function playerRoster(r) {
  return `<ul class="gc-roster">${r.seats.map(a => {
    const st = r.st[a] || "invited";
    const syncing = r.g !== "uno" && st === "joined" && a !== r.h && !r.sync?.[a];
    const state = syncing ? "Syncing…" : a === r.h ? "Host" : st === "joined" ? "Joined" : GC_STATUS[st] || st;
    const char = st !== "joined" ? "" : r.g === "lyoko" ? GC.charName(r.o.chars?.[a])
      : r.g === "pals" ? GC.palsCharName(r.o.chars?.[a]) : "";
    return `<li class="${esc(st)}">${avatarHtml(a, "gc-av")}
      <span>${esc(GC.name(r, a))}${a === GC.me() ? " (you)" : ""}</span>
      <small>${char} ${char ? "· " : ""}${esc(state)}</small></li>`;
  }).join("")}</ul>`;
}

GC.renderLobby = function (r) {
  const me = GC.me(), host = r.h === me, g = r.g, o = r.o || {};
  const joined = r.seats.filter(a => r.st[a] === "joined");
  const xana = g === "lyoko" && o.mode === 1;
  const minimum = xana || (g === "lyoko" && o.mode === GC_ARENA) || g === "pals" ? 1 : 2;
  const synced = g === "uno" || joined.every(a => a === r.h || r.sync?.[a]);
  const ready = joined.length >= minimum && synced;
  const sector = g === "race" ? o.biome ?? 255 : g === "pals" ? o.level ?? 0 : o.sector ?? 255;
  const rid = esc(r.r), tag = `data-r="${rid}"`;
  let title = esc(GC.snap.games[g]), step = g, content = "", warrior = null;
  let note = host ? (joined.length < minimum ? "Waiting for another player to join."
    : !synced ? "Waiting for the players’ clocks to sync."
    : joined.length < r.seats.length ? "Only players who have joined will start." : "")
    : `${GC.name(r, r.h)} will start the game.`;
  const end = `<button class="gc-exit" data-act="leave" ${tag}>${host ? "Close room" : "Leave room"}</button>`;
  let actions = (host ? `<button class="primary gc-cta" data-act="start" ${tag} ${ready ? "" : "disabled"}>
    Start ${g === "race" ? "race" : "game"} · ${joined.length} player${joined.length === 1 ? "" : "s"} ${GC_NEXT}</button>` : "") + end;

  if (r.state === "closed") {
    step = "closed";
    actions = `<button class="primary gc-cta" data-act="dismiss" ${tag}>Back to Game Picker</button>`;
    note = r.why || "This room is closed.";
  } else if (r.state === "invited") {
    step = "invited";
    actions = `<button class="gc-cta" data-act="join" ${tag}>Join</button><button class="gc-exit" data-act="decline" ${tag}>Not now</button>`;
    note = `${GC.name(r, r.h)} invited you to play.`;
  } else if (g === "race") {
    content = host
      ? choices("Location", "biome", GC_BIOMES.map(([id,,name]) => [id,name]), sector)
        + choices("Laps", "laps", [2,3,5].map(n => [n,String(n)]), o.laps)
      : `<p>${esc(GC.biomeName(sector))} · ${esc(o.laps)} laps</p>`;
  } else if (g === "pals") {
    const pal = o.chars?.[me] ?? 0;
    title = "Choose your pal";
    content = choices("Your pal", "lobby-pachar", PA_CHARS.map((c, i) => [i, c.name]), pal)
      + `<p class="note"><b>${esc(PA_CHARS[pal].power)}</b> · ${esc(PA_CHARS[pal].what)}</p>`
      + (host ? choices("Level", "lobby-palv", PA_LEVELS.map((level, i) => [i, GC.palsLevelName(i)]), sector)
        : `<p>Level ${esc(GC.palsLevelName(sector))}</p>`);
    if (joined.length === 1 && host && !note) note = "Press Q to swap between your two pals.";
  } else if (g === "lyoko" && host && GC.warriorRoom !== r.r) {
    title = "Choose a sector";
    step = "sector";
    const description = !o.mode ? "Last warrior standing wins. Towers are locked."
      : o.mode === GC_ARENA ? "Advance through checkpoints, defeat the citadel guards and hold F at the Way Tower before its stability runs out."
      : sector === 4 ? "Defend the Core or escort Aelita to the Interface."
      : sector === 255 ? "Take on XANA alone or with your team."
      : "Protect Aelita and escort her to the activated tower.";
    content = choices("Sector", "lobby-lysec", GC_LYOKO_SECTORS, sector)
      + (sector === 4 && o.mode !== GC_ARENA ? '<button class="gc-tour" data-act="tour" data-ly-tour>Tour Carthage · 20s</button>' : "")
      + choices("Mode", "lobby-lymode", GC_LYOKO_MODES, o.mode, r.seats.length === 1 ? [0] : [])
      + `<p class="note">${description}${r.seats.length === 1 ? " PvP needs another player." : ""}</p>`;
    actions = `<button class="gc-cta" data-act="warriors" ${tag}>Choose warrior ${GC_NEXT}</button>` + end;
    note = "";
  } else if (g === "lyoko") {
    title = "Choose a warrior";
    step = "warrior";
    warrior = o.chars?.[me] ?? 0;
    const taken = xana ? joined.filter(a => a !== me).map(a => o.chars?.[a]) : [];
    content = `<p class="gc-summary">${GC.lyokoModeName(o.mode)} · ${esc(GC.sectorName(sector))}</p>`
      + choices("Warrior", "lobby-lychar", GC_LYOKO_CHARS, warrior, taken);
    if (taken.includes(warrior)) {
      note = "This warrior is already on your team. Choose another to avoid reassignment.";
    }
  }
  const panel = `<div class="gc-genre">${g === "lyoko" && ["sector","warrior"].includes(step) ? "Code Lyoko" : "Game Lobby"}</div>
    <h3>${title}</h3>${content}${step === "closed" ? "" : playerRoster(r)}
    ${note ? `<p class="note" role="status">${esc(note)}</p>` : ""}
    <div class="acts">${actions}</div>`;
  setupScreen(g, step, panel, sector, warrior);

  const options = {biome:"biome",laps:"laps",lobbyLymode:"mode",lobbyLysec:"sector",lobbyLychar:"char",lobbyPachar:"char",lobbyPalv:"level"};
  $("#gcBody").querySelectorAll(".gc-options button").forEach(b => b.onclick = async () => {
    const [key, value] = Object.entries(b.dataset)[0];
    const field = options[key];
    if (b.getAttribute("aria-pressed") === "true" && !GC.saving) return;
    // Keep rapid changes in click order, including a Start immediately after
    // a warrior selection. The hub broadcasts the authoritative selection.
    const message = field === "char" ? {a:"char", r:r.r, c:+value} : {a:"opts", r:r.r, o:{[field]:+value}};
    const pending = (GC.saving || Promise.resolve()).then(() => GC.post(message));
    GC.saving = pending;
    try { await pending; }
    catch (e) { toast(e.message); }
    finally { if (GC.saving === pending) GC.saving = null; }
  });
};
