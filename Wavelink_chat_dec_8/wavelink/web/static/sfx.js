"use strict";
/* Sound effects for the chat and the games, synthesised with Web Audio (no sound files, works
   offline).  Settings: pref("sound") on/off, pref("vol") 0..1.  Browsers start audio only after a
   click or a key press, so the context is created on the first one. */

const SFX = { ctx: null, master: null, engine: null, lyoko: null, last: {} };

SFX.ensure = function () {
  if (!SFX.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    SFX.ctx = new AC();
    SFX.master = SFX.ctx.createGain();
    SFX.master.connect(SFX.ctx.destination);
  }
  SFX.master.gain.value = Math.max(0, Math.min(1, pref("vol"))) * 0.8;
  if (SFX.ctx.state === "suspended") SFX.ctx.resume().catch(() => {});
  return SFX.ctx;
};

// play a named effect; 'gap' (s) stops the same sound from piling up
SFX.play = function (name, opt = {}) {
  if (!pref("sound") || !SFX.lib[name]) return;
  // before the first click or key press a browser keeps audio off (and warns about it): stay quiet
  if (!SFX.ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  const now = performance.now() / 1000;
  if (opt.gap && now - (SFX.last[name] || 0) < opt.gap) return;
  SFX.last[name] = now;
  try {
    const ctx = SFX.ensure();
    if (ctx) SFX.lib[name](ctx, SFX.master, ctx.currentTime + 0.005, opt);
  } catch (e) { /* audio is a nicety */ }
};

// ------------------------------------------------------------------ building blocks
SFX.tone = function (ctx, out, t, f0, dur, { type = "sine", gain = 0.25, f1 = null, att = 0.005, rel = null } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + att);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (rel ?? dur));
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + (rel ?? dur) + 0.05);
};

SFX.noiseBuf = null;
SFX.noise = function (ctx, out, t, dur, { gain = 0.3, type = "bandpass", f0 = 1200, f1 = null, q = 1.2 } = {}) {
  if (!SFX.noiseBuf) {
    const n = ctx.sampleRate;
    SFX.noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = SFX.noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = SFX.noiseBuf;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
};

const N = (n) => 440 * Math.pow(2, (n - 69) / 12);       // MIDI note -> Hz

SFX.lib = {
  // chat
  send: (c, o, t) => { SFX.tone(c, o, t, 520, 0.11, { f1: 920, gain: 0.16 }); },
  receive: (c, o, t) => { SFX.tone(c, o, t, N(79), 0.16, { type: "triangle", gain: 0.2 }); SFX.tone(c, o, t + 0.1, N(84), 0.28, { type: "triangle", gain: 0.18 }); },
  urgent: (c, o, t) => { [76, 81, 88].forEach((n, i) => SFX.tone(c, o, t + i * 0.08, N(n), 0.14, { type: "square", gain: 0.07 })); },
  delivered: (c, o, t) => { SFX.tone(c, o, t, N(91), 0.07, { gain: 0.06 }); },
  error: (c, o, t) => { SFX.tone(c, o, t, 196, 0.18, { type: "square", gain: 0.06 }); SFX.tone(c, o, t + 0.12, 165, 0.22, { type: "square", gain: 0.05 }); },
  rec: (c, o, t) => { SFX.tone(c, o, t, 1200, 0.04, { type: "square", gain: 0.05 }); },
  pop: (c, o, t) => { SFX.tone(c, o, t, 660, 0.07, { f1: 990, gain: 0.08 }); },
  // UNO
  card: (c, o, t) => { SFX.noise(c, o, t, 0.09, { f0: 2400, f1: 900, gain: 0.35, q: 0.8 }); SFX.tone(c, o, t + 0.05, 140, 0.06, { gain: 0.12 }); },
  draw: (c, o, t) => { SFX.noise(c, o, t, 0.16, { f0: 900, f1: 3000, gain: 0.22, q: 0.7 }); },
  turn: (c, o, t) => { SFX.tone(c, o, t, N(81), 0.5, { gain: 0.14 }); SFX.tone(c, o, t, N(88), 0.4, { gain: 0.06 }); },
  uno: (c, o, t) => { [72, 76, 79, 84].forEach((n, i) => SFX.tone(c, o, t + i * 0.06, N(n), 0.3, { type: "triangle", gain: 0.16 })); },
  caught: (c, o, t) => { SFX.tone(c, o, t, 520, 0.4, { type: "sawtooth", f1: 130, gain: 0.08 }); },
  win: (c, o, t) => { [72, 76, 79, 84, 88].forEach((n, i) => SFX.tone(c, o, t + i * 0.09, N(n), 0.35, { type: "triangle", gain: 0.16 })); },
  lose: (c, o, t) => { SFX.tone(c, o, t, N(67), 0.3, { type: "triangle", gain: 0.14 }); SFX.tone(c, o, t + 0.22, N(62), 0.45, { type: "triangle", gain: 0.12 }); },
  nope: (c, o, t) => { SFX.tone(c, o, t, 220, 0.12, { type: "square", gain: 0.05 }); },
  // race
  beep: (c, o, t) => { SFX.tone(c, o, t, 440, 0.16, { type: "square", gain: 0.09 }); },
  go: (c, o, t) => { SFX.tone(c, o, t, 880, 0.45, { type: "square", gain: 0.1 }); },
  pickup: (c, o, t) => { [88, 93, 100].forEach((n, i) => SFX.tone(c, o, t + i * 0.045, N(n), 0.12, { gain: 0.1 })); },
  missile: (c, o, t) => { SFX.noise(c, o, t, 0.45, { f0: 400, f1: 3200, gain: 0.3, q: 2 }); },
  mine: (c, o, t) => { SFX.tone(c, o, t, 300, 0.12, { type: "square", f1: 160, gain: 0.08 }); },
  boom: (c, o, t) => { SFX.noise(c, o, t, 0.8, { type: "lowpass", f0: 1800, f1: 120, gain: 0.55, q: 0.5 }); SFX.tone(c, o, t, 110, 0.5, { f1: 40, gain: 0.3 }); },
  emp: (c, o, t) => { SFX.tone(c, o, t, 1400, 0.6, { type: "sawtooth", f1: 70, gain: 0.09 }); SFX.noise(c, o, t, 0.4, { f0: 5000, gain: 0.08, q: 4 }); },
  shield: (c, o, t) => { SFX.tone(c, o, t, N(84), 0.5, { gain: 0.08 }); SFX.tone(c, o, t, N(84) * 1.01, 0.5, { gain: 0.08 }); },
  boost: (c, o, t) => { SFX.tone(c, o, t, 180, 0.5, { type: "sawtooth", f1: 720, gain: 0.07 }); },
  wall: (c, o, t) => { SFX.tone(c, o, t, 90, 0.14, { gain: 0.25 }); SFX.noise(c, o, t, 0.12, { type: "lowpass", f0: 900, gain: 0.25 }); },
  lap: (c, o, t) => { SFX.tone(c, o, t, N(84), 0.22, { type: "triangle", gain: 0.14 }); SFX.tone(c, o, t + 0.12, N(91), 0.35, { type: "triangle", gain: 0.12 }); },
  finish: (c, o, t) => { [67, 72, 76, 79, 84].forEach((n, i) => SFX.tone(c, o, t + i * 0.11, N(n), 0.4, { type: "square", gain: 0.06 })); },
  // Element Pals: soft, bouncy and cute
  paJump: (c, o, t) => { SFX.tone(c, o, t, 330, 0.13, { type: "triangle", f1: 660, gain: 0.09 }); },
  paLand: (c, o, t) => { SFX.tone(c, o, t, 160, 0.07, { f1: 90, gain: 0.1 }); },
  paKey: (c, o, t) => { [84, 88, 91, 96].forEach((n, i) => SFX.tone(c, o, t + i * 0.06, N(n), 0.18, { type: "triangle", gain: 0.08 })); },
  paUnlock: (c, o, t) => { [72, 76, 79, 84, 88].forEach((n, i) => SFX.tone(c, o, t + i * 0.07, N(n), 0.32, { type: "triangle", gain: 0.09 })); SFX.tone(c, o, t + 0.36, N(91), 0.5, { gain: 0.07 }); },
  paDoor: (c, o, t) => { SFX.tone(c, o, t, N(79), 0.12, { type: "triangle", gain: 0.08 }); SFX.tone(c, o, t + 0.07, N(84), 0.18, { type: "triangle", gain: 0.08 }); },
  paPower0: (c, o, t) => { SFX.tone(c, o, t, N(88), 0.25, { f1: N(96), gain: 0.07 }); SFX.noise(c, o, t, 0.2, { f0: 5200, gain: 0.05, q: 5 }); },
  paPower1: (c, o, t) => { SFX.tone(c, o, t, 140, 0.22, { type: "triangle", f1: 70, gain: 0.18 }); SFX.noise(c, o, t, 0.2, { type: "lowpass", f0: 700, gain: 0.2 }); },
  paPower2: (c, o, t) => { SFX.noise(c, o, t, 0.28, { f0: 900, f1: 2600, gain: 0.16, q: 1.4 }); SFX.tone(c, o, t, 220, 0.15, { type: "sawtooth", f1: 440, gain: 0.04 }); },
  paPower3: (c, o, t) => { SFX.noise(c, o, t, 0.3, { f0: 1500, f1: 4200, gain: 0.13, q: 2.2 }); SFX.tone(c, o, t, 500, 0.2, { f1: 1000, gain: 0.05 }); },
  paFall: (c, o, t) => { SFX.tone(c, o, t, 620, 0.35, { type: "triangle", f1: 160, gain: 0.08 }); },
  paFizzle: (c, o, t) => { SFX.tone(c, o, t, 300, 0.14, { f1: 220, gain: 0.05 }); },
  paGate: (c, o, t) => { SFX.tone(c, o, t, N(67), 0.18, { type: "triangle", gain: 0.08 }); SFX.tone(c, o, t + 0.09, N(74), 0.26, { type: "triangle", gain: 0.08 }); },
  paClear: (c, o, t) => { [72, 76, 79, 84, 79, 84, 88].forEach((n, i) => SFX.tone(c, o, t + i * 0.1, N(n), 0.34, { type: "triangle", gain: 0.08 })); },
  paTick: (c, o, t) => { SFX.tone(c, o, t, N(76), 0.12, { type: "triangle", gain: 0.09 }); },
  paGo: (c, o, t) => { SFX.tone(c, o, t, N(84), 0.3, { type: "triangle", gain: 0.1 }); SFX.tone(c, o, t, N(88), 0.3, { gain: 0.06 }); },
  // Code Lyoko 3D — weapons, abilities, combat, virtualization & tower
  shoot: (c, o, t) => { SFX.tone(c, o, t, 1520, 0.13, { type: "sawtooth", f1: 360, gain: 0.11 }); SFX.noise(c, o, t, 0.06, { f0: 3200, f1: 900, gain: 0.12, q: 2.2 }); },
  bump: (c, o, t) => { SFX.tone(c, o, t, 260, 0.16, { type: "sawtooth", f1: 68, gain: 0.18 }); SFX.noise(c, o, t, 0.12, { type: "lowpass", f0: 1400, f1: 240, gain: 0.22 }); },
  turbo: (c, o, t) => { SFX.tone(c, o, t, 210, 0.42, { type: "sawtooth", f1: 960, gain: 0.09 }); SFX.noise(c, o, t, 0.34, { f0: 800, f1: 2800, gain: 0.14, q: 1.8 }); },
  ly_arrow: (c, o, t) => {
    SFX.tone(c, o, t, 1760, 0.12, { type: "sawtooth", f1: 420, gain: 0.10 });
    SFX.tone(c, o, t, 2640, 0.09, { type: "sine", f1: 880, gain: 0.09 });
    SFX.noise(c, o, t, 0.05, { f0: 3800, f1: 1200, gain: 0.11, q: 2.6 });
  },
  ly_orb: (c, o, t) => {
    SFX.tone(c, o, t, N(79), 0.26, { type: "triangle", f1: N(84), gain: 0.14, att: 0.012 });
    SFX.tone(c, o, t + 0.02, N(86) * 1.006, 0.28, { type: "sine", f1: N(91), gain: 0.11, att: 0.015 });
    SFX.noise(c, o, t, 0.18, { f0: 1800, f1: 3600, gain: 0.08, q: 3.0 });
  },
  ly_fan: (c, o, t) => {
    SFX.noise(c, o, t, 0.17, { f0: 1500, f1: 4400, gain: 0.19, q: 3.2 });
    SFX.tone(c, o, t, 1980, 0.13, { type: "triangle", f1: 1180, gain: 0.08 });
  },
  ly_sabre: (c, o, t) => {
    SFX.noise(c, o, t, 0.16, { f0: 3800, f1: 820, gain: 0.24, q: 1.9 });
    SFX.tone(c, o, t, 1240, 0.15, { type: "sawtooth", f1: 340, gain: 0.09 });
    SFX.tone(c, o, t + 0.015, 220, 0.11, { type: "triangle", f1: 85, gain: 0.14 });
  },
  ly_zwei: (c, o, t) => {
    SFX.noise(c, o, t, 0.26, { type: "lowpass", f0: 2100, f1: 240, gain: 0.28, q: 1.1 });
    SFX.tone(c, o, t, 360, 0.24, { type: "sawtooth", f1: 74, gain: 0.13 });
    SFX.tone(c, o, t + 0.02, 820, 0.18, { type: "triangle", f1: 240, gain: 0.09 });
  },
  ly_shield: (c, o, t) => {
    [72, 79, 84].forEach((n, i) => {
      SFX.tone(c, o, t + i * 0.035, N(n), 0.42, { type: "triangle", gain: 0.09, att: 0.015 });
      SFX.tone(c, o, t + i * 0.035, N(n) * 1.008, 0.42, { type: "sine", gain: 0.06, att: 0.015 });
    });
  },
  ly_wings: (c, o, t) => {
    [76, 80, 83, 88, 92].forEach((n, i) => SFX.tone(c, o, t + i * 0.045, N(n), 0.44, { type: "triangle", gain: 0.10, att: 0.015 }));
    SFX.noise(c, o, t, 0.35, { f0: 1200, f1: 3400, gain: 0.09, q: 2.0 });
  },
  ly_telek: (c, o, t) => {
    SFX.tone(c, o, t, 220, 0.45, { type: "sawtooth", f1: 880, gain: 0.09, att: 0.02 });
    SFX.tone(c, o, t + 0.06, 660, 0.42, { type: "sine", f1: 165, gain: 0.13 });
    SFX.noise(c, o, t, 0.38, { f0: 500, f1: 2600, gain: 0.18, q: 1.5 });
  },
  ly_sprint: (c, o, t) => {
    SFX.tone(c, o, t, 190, 0.36, { type: "sawtooth", f1: 1480, gain: 0.09 });
    SFX.noise(c, o, t, 0.32, { f0: 900, f1: 4200, gain: 0.20, q: 2.2 });
  },
  ly_smoke: (c, o, t) => {
    SFX.noise(c, o, t, 0.44, { f0: 780, f1: 240, gain: 0.26, q: 1.4 });
    SFX.tone(c, o, t, 150, 0.38, { type: "triangle", f1: 48, gain: 0.20 });
  },
  ly_jump: (c, o, t) => {
    SFX.tone(c, o, t, 195, 0.14, { type: "triangle", f1: 560, gain: 0.12 });
    SFX.noise(c, o, t, 0.08, { f0: 1200, f1: 2600, gain: 0.08, q: 1.5 });
  },
  ly_pad: (c, o, t) => {
    SFX.tone(c, o, t, 240, 0.38, { type: "sawtooth", f1: 1320, gain: 0.10 });
    SFX.tone(c, o, t + 0.04, 480, 0.36, { type: "triangle", f1: 1760, gain: 0.10 });
    SFX.noise(c, o, t, 0.30, { f0: 700, f1: 3500, gain: 0.16, q: 1.8 });
  },
  ly_step: (c, o, t) => {
    SFX.noise(c, o, t, 0.038, { f0: 1700, f1: 750, gain: 0.055, q: 1.6 });
    SFX.tone(c, o, t, 135, 0.035, { type: "sine", f1: 72, gain: 0.045 });
  },
  ly_land: (c, o, t) => {
    SFX.tone(c, o, t, 128, 0.11, { type: "triangle", f1: 48, gain: 0.15 });
    SFX.noise(c, o, t, 0.07, { type: "lowpass", f0: 950, f1: 240, gain: 0.12 });
  },
  ly_hit: (c, o, t) => {
    SFX.tone(c, o, t, 310, 0.18, { type: "sawtooth", f1: 68, gain: 0.17 });
    SFX.noise(c, o, t, 0.13, { type: "lowpass", f0: 1800, f1: 260, gain: 0.22 });
  },
  ly_deflect: (c, o, t) => {
    SFX.tone(c, o, t, 2150, 0.16, { type: "triangle", f1: 3400, gain: 0.11 });
    SFX.tone(c, o, t + 0.03, N(91), 0.20, { type: "sine", gain: 0.09 });
  },
  ly_mon_hit: (c, o, t) => {
    SFX.tone(c, o, t, 460, 0.10, { type: "square", f1: 145, gain: 0.07 });
    SFX.noise(c, o, t, 0.08, { f0: 2100, f1: 650, gain: 0.13, q: 1.8 });
  },
  ly_crit: (c, o, t) => {
    SFX.tone(c, o, t, N(88), 0.14, { type: "triangle", gain: 0.15 });
    SFX.tone(c, o, t + 0.045, N(95), 0.22, { type: "triangle", gain: 0.14 });
    SFX.noise(c, o, t, 0.08, { f0: 3200, f1: 1100, gain: 0.13, q: 2.2 });
  },
  ly_mon_fire: (c, o, t) => {
    SFX.tone(c, o, t, 960, 0.15, { type: "sawtooth", f1: 190, gain: 0.075 });
  },
  ly_mon_die: (c, o, t) => {
    SFX.noise(c, o, t, 0.48, { type: "lowpass", f0: 2200, f1: 140, gain: 0.34, q: 0.7 });
    SFX.tone(c, o, t, 145, 0.36, { type: "sawtooth", f1: 44, gain: 0.20 });
    [84, 79, 74, 67].forEach((n, i) => SFX.tone(c, o, t + i * 0.04, N(n), 0.11, { type: "square", gain: 0.055 }));
  },
  ly_virt: (c, o, t) => {
    SFX.tone(c, o, t, 220, 0.55, { type: "sine", f1: 1120, gain: 0.10, att: 0.03 });
    [72, 79, 84, 91].forEach((n, i) => SFX.tone(c, o, t + 0.06 + i * 0.065, N(n), 0.32, { type: "triangle", gain: 0.09 }));
  },
  ly_devirt: (c, o, t) => {
    SFX.tone(c, o, t, 820, 0.52, { type: "sawtooth", f1: 72, gain: 0.12 });
    [83, 78, 72, 66, 60].forEach((n, i) => SFX.tone(c, o, t + i * 0.055, N(n), 0.14, { type: "square", gain: 0.06 }));
    SFX.noise(c, o, t, 0.42, { f0: 2600, f1: 220, gain: 0.22, q: 1.5 });
  },
  ly_wave: (c, o, t) => {
    SFX.tone(c, o, t, N(57), 0.28, { type: "sawtooth", gain: 0.08, att: 0.02 });
    SFX.tone(c, o, t + 0.24, N(56), 0.42, { type: "sawtooth", gain: 0.09, att: 0.02 });
  },
  ly_tower: (c, o, t) => {
    [74, 79, 83, 86, 91].forEach((n, i) => SFX.tone(c, o, t + i * 0.055, N(n), 0.38, { type: "triangle", gain: 0.12 }));
  },
  ly_code_tick: (c, o, t) => {
    SFX.tone(c, o, t, N(86), 0.055, { type: "sine", gain: 0.07 });
  },
  ly_code_lyoko: (c, o, t) => {
    [60, 67, 72, 76, 79, 86, 91].forEach((n, i) => {
      SFX.tone(c, o, t + i * 0.075, N(n), 0.75, { type: "triangle", gain: 0.13, att: 0.02 });
      SFX.tone(c, o, t + i * 0.075, N(n) * 1.004, 0.75, { type: "sine", gain: 0.08, att: 0.02 });
    });
    SFX.noise(c, o, t, 0.7, { f0: 900, f1: 4800, gain: 0.14, q: 1.6 });
  },
};

// ------------------------------------------------------------------ Code Lyoko continuous ambient & hover-vehicle hum
SFX.lyokoStart = function () {
  if (!pref("sound") || SFX.lyoko) return;
  if (!SFX.ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  const c = SFX.ensure();
  if (!c) return;
  // Subtle digital sector pad + dynamic hoverboard/sprint turbine
  const pad1 = c.createOscillator(), pad2 = c.createOscillator(), padF = c.createBiquadFilter(), padG = c.createGain();
  pad1.type = "sine"; pad2.type = "triangle";
  pad1.frequency.value = 110; pad2.frequency.value = 165.4;
  padF.type = "lowpass"; padF.frequency.value = 340; padF.Q.value = 1.2;
  padG.gain.value = 0.0001;
  pad1.connect(padF); pad2.connect(padF); padF.connect(padG).connect(SFX.master);

  const hv1 = c.createOscillator(), hv2 = c.createOscillator(), hvF = c.createBiquadFilter(), hvG = c.createGain();
  hv1.type = "sawtooth"; hv2.type = "triangle";
  hv1.frequency.value = 92; hv2.frequency.value = 184.8;
  hvF.type = "bandpass"; hvF.frequency.value = 460; hvF.Q.value = 2.4;
  hvG.gain.value = 0.0001;
  hv1.connect(hvF); hv2.connect(hvF); hvF.connect(hvG).connect(SFX.master);

  pad1.start(); pad2.start(); hv1.start(); hv2.start();
  SFX.lyoko = { pad1, pad2, padF, padG, hv1, hv2, hvF, hvG };
};
SFX.lyokoSet = function (speed01, onVehicle, inTower) {
  if (!pref("sound")) { if (SFX.lyoko) SFX.lyokoStop(); return; }
  if (!SFX.lyoko) SFX.lyokoStart();
  const l = SFX.lyoko;
  if (!l || !SFX.ctx) return;
  const t = SFX.ctx.currentTime;
  const s = Math.max(0, Math.min(1.5, speed01 || 0));
  l.pad1.frequency.setTargetAtTime(inTower ? 130.8 : 110, t, 0.25);
  l.pad2.frequency.setTargetAtTime(inTower ? 196.4 : 165.4, t, 0.25);
  l.padF.frequency.setTargetAtTime(inTower ? 560 : 320 + s * 140, t, 0.2);
  l.padG.gain.setTargetAtTime(inTower ? 0.022 : 0.012, t, 0.25);

  const hf = 88 + s * 115 + (onVehicle ? 26 : 0);
  l.hv1.frequency.setTargetAtTime(hf, t, 0.07);
  l.hv2.frequency.setTargetAtTime(hf * 2.008, t, 0.07);
  l.hvF.frequency.setTargetAtTime(360 + s * 1150, t, 0.09);
  l.hvG.gain.setTargetAtTime(onVehicle ? (0.024 + 0.032 * Math.min(1, s)) : (s > 0.85 ? 0.012 : 0.0001), t, 0.09);
};
SFX.lyokoStop = function () {
  const l = SFX.lyoko;
  if (!l) return;
  SFX.lyoko = null;
  if (!SFX.ctx) return;
  const t = SFX.ctx.currentTime;
  l.padG.gain.setTargetAtTime(0.0001, t, 0.06);
  l.hvG.gain.setTargetAtTime(0.0001, t, 0.05);
  [l.pad1, l.pad2, l.hv1, l.hv2].forEach((o) => { try { o.stop(t + 0.35); } catch (e) {} });
};

// ------------------------------------------------------------------ the race car's engine (continuous)
SFX.engineStart = function () {
  if (!pref("sound") || SFX.engine) return;
  const c = SFX.ensure();
  if (!c) return;
  const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
  o1.type = "sawtooth"; o2.type = "sawtooth";
  o1.frequency.value = 45; o2.frequency.value = 45.7;
  f.type = "lowpass"; f.frequency.value = 380; f.Q.value = 3;
  g.gain.value = 0.0001;
  o1.connect(f); o2.connect(f); f.connect(g).connect(SFX.master);
  o1.start(); o2.start();
  SFX.engine = { o1, o2, f, g };
};
SFX.engineSet = function (speed01, throttle) {
  const e = SFX.engine;
  if (!e) return;
  const t = SFX.ctx.currentTime, f = 42 + 150 * speed01 + (throttle ? 12 : 0);
  e.o1.frequency.setTargetAtTime(f, t, 0.08);
  e.o2.frequency.setTargetAtTime(f * 1.012, t, 0.08);
  e.f.frequency.setTargetAtTime(300 + 1400 * speed01 + (throttle ? 250 : 0), t, 0.1);
  e.g.gain.setTargetAtTime(pref("sound") ? 0.035 + 0.05 * speed01 : 0.0001, t, 0.1);
};
SFX.engineStop = function () {
  const e = SFX.engine;
  if (!e) return;
  SFX.engine = null;
  const t = SFX.ctx.currentTime;
  e.g.gain.setTargetAtTime(0.0001, t, 0.05);
  e.o1.stop(t + 0.3); e.o2.stop(t + 0.3);
};

// browsers allow audio after the first gesture
["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, () => { if (pref("sound")) SFX.ensure(); }, { once: true, capture: true }));
