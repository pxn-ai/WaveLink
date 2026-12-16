"use strict";
// The upstream game owns its solo and WebSocket lobbies. Keep its canvas,
// workers, pointer lock and keyboard input inside a separate browsing context.
GC.mods.los = {
  frame: null,
  show(_room, box) {
    if (this.frame?.isConnected) return;
    box.innerHTML = `<div class="los-room">
      ${GC.bar("Last One Standing", `<button class="gc-ghost gc-back" data-act="home">${GC_NEXT} Game Picker</button>`)}
      <iframe title="Last One Standing" sandbox="allow-scripts allow-pointer-lock"
        allow="fullscreen; gamepad" referrerpolicy="no-referrer" src="/games/last-one-standing/"></iframe>
    </div>`;
    this.frame = box.querySelector("iframe");
    GC.wire(box);
  },
  unmount() {
    this.frame?.remove();
    this.frame = null;
  },
};
