"use strict";
// The game runs in a separate browsing context (its canvas, workers, pointer lock and keyboard
// input stay inside the sandboxed frame). Opened from the picker on its own, it plays solo against
// bots. In a WaveLink room it plays over the radio: every station runs its own copy of the match
// from the room's seed, and this page carries the frame's player updates to the hub (which sends
// them in our game-mode slot on Walsh code 5, like a Slot Rush car) and the other stations'
// updates back into the frame.
GC.mods.los = {
  frame: null, room: null, rid: null, ready: false, clockT: null, onMessage: null,
  gone: new Set(), over: false,

  show(room, box) {
    const rid = room?.r ?? null;
    if (this.frame?.isConnected && this.rid === rid) {
      if (room) this.update(room);
      return;
    }
    this.unmount();
    this.rid = rid;
    this.room = room;
    const src = room ? "/games/last-one-standing/?radio=1" : "/games/last-one-standing/";
    const back = room ? "" : `<button class="gc-ghost gc-back" data-act="home">${GC_NEXT} Game Picker</button>`;
    box.innerHTML = `<div class="los-room">
      ${GC.bar("Last One Standing", back)}
      <iframe title="Last One Standing" sandbox="allow-scripts allow-pointer-lock"
        allow="fullscreen; gamepad" referrerpolicy="no-referrer" src="${src}"></iframe>
    </div>`;
    this.frame = box.querySelector("iframe");
    GC.wire(box);
    if (!room) return;
    this.gone = new Set();
    this.over = false;
    this.onMessage = (e) => { if (e.source === this.frame?.contentWindow) this.fromFrame(e.data); };
    window.addEventListener("message", this.onMessage);
    // the match clock is the host's (like the race's green light): keep the frame's in step
    GC.syncClock(rid);
    for (let k = 1; k < 5; k++) setTimeout(() => GC.syncClock(rid), k * 120);
    this.clockT = setInterval(async () => {
      await GC.syncClock(rid);
      if (this.ready) this.toFrame({ t: "clock", clock: this.clock() });
    }, 2000);
  },

  clock() { return GC.now(this.rid) - (this.room?.t0 ?? 0); },
  toFrame(m) { this.frame?.contentWindow?.postMessage(m, "*"); },

  // the room changed: tell the game who left and how the match ended
  update(room) {
    this.room = room;
    if (!this.ready) return;
    (room.players || []).forEach((a, s) => {
      if (s !== room.me_seat && ["left", "gone"].includes(room.st?.[a]) && !this.gone.has(s)) {
        this.gone.add(s);
        this.toFrame({ t: "gone", s });
      }
    });
    if (room.state === "over" && Array.isArray(room.results) && !this.over) {
      this.over = true;
      this.toFrame({ t: "over", res: room.results });
    }
  },

  fromFrame(d) {
    if (!d || typeof d !== "object") return;
    const rid = this.rid, room = this.room;
    if (d.t === "ready" && room) {
      this.ready = true;
      this.toFrame({
        t: "init", seed: room.seed >>> 0, me: room.me_seat,
        seats: (room.players || []).map((a) => ({ name: GC.name(room, a) })),
        clock: this.clock(),
      });
      this.update(room);
    } else if (d.t === "post" && typeof d.b === "string") {
      fetch("/api/gc/los", { method: "POST",
        body: JSON.stringify({ r: rid, t: d.t_ms, b: d.b, ev: Array.isArray(d.ev) ? d.ev : [] }) }).catch(() => {});
    } else if (d.t === "msg" && d.m && typeof d.m === "object") {
      GC.post({ a: "losmsg", r: rid, m: d.m }).catch((e) => console.warn("Last One Standing message", e));
    } else if (d.t === "leave") {
      this.leave();
    }
  },

  async leave() {
    const room = GC.room(this.rid);
    // the host's station carries the room: leaving mid-match would end it for everyone
    if (room && room.h === GC.me() && room.state === "playing") {
      toast("The match keeps running for the others. Your station carries it until it ends.", 4000);
      GC.show(false);
      return;
    }
    try {
      await GC.post({ a: "leave", r: this.rid });
      await GC.post({ a: "dismiss", r: this.rid });
    } catch (e) { /* already closed */ }
    GC.focus = null;
    await GC.load();
  },

  onEvent(ev, data) {
    if (!["los", "losmsg", "losover"].includes(ev)) return false;
    if (!this.ready || !data || data.r !== this.rid) return true;
    if (ev === "los") this.toFrame({ t: "state", s: data.s, t_ms: data.t, b: data.b, ev: data.ev || [] });
    else if (ev === "losmsg") this.toFrame({ t: "msg", s: data.s, m: data.m });
    else if (!this.over) { this.over = true; this.toFrame({ t: "over", res: data.res }); }
    return true;
  },

  unmount() {
    if (this.onMessage) window.removeEventListener("message", this.onMessage);
    clearInterval(this.clockT);
    this.frame?.remove();
    Object.assign(this, { frame: null, room: null, rid: null, ready: false, clockT: null, onMessage: null, over: false });
  },
};
