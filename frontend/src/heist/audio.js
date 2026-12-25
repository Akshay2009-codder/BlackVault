// Procedural Web Audio Engine — Zero external MP3 dependencies
// Synthesizes helicopter rotors, stealth ambient bed, chase tension pulse,
// footsteps, data extraction chimes, elevator sounds, guard alerts & SUV escape.

let ctx = null;
let masterGain = null;
let ambientGain = null;
let heliGain = null;
let heliPulseOsc = null;
let musicTimer = null;
let musicMode = "off"; // off | stealth | chase
let muted = false;
let volume = 0.85;
let beatStep = 0;

function ensureCtx() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  masterGain = ctx.createGain();
  masterGain.gain.value = muted ? 0 : volume;
  masterGain.connect(ctx.destination);

  ambientGain = ctx.createGain();
  ambientGain.gain.value = 0.28;
  ambientGain.connect(masterGain);

  // Persistent dark stealth drone bed
  const drone = ctx.createOscillator();
  drone.type = "sine";
  drone.frequency.value = 46;
  const dGain = ctx.createGain();
  dGain.gain.value = 0.08;
  drone.connect(dGain);
  dGain.connect(ambientGain);
  drone.start();

  const fifth = ctx.createOscillator();
  fifth.type = "triangle";
  fifth.frequency.value = 69.3;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 180;
  const fGain = ctx.createGain();
  fGain.gain.value = 0.032;
  fifth.connect(lp);
  lp.connect(fGain);
  fGain.connect(ambientGain);
  fifth.start();

  return ctx;
}

export function initAudio(settings) {
  volume = settings?.masterVolume ?? 0.85;
  muted = !(settings?.musicEnabled ?? true);
  ensureCtx();
  setVolume(volume);
}

export function setVolume(v) {
  volume = Math.max(0, Math.min(1, v));
  if (masterGain && ctx) {
    masterGain.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.08);
  }
}

export function setMuted(m) {
  muted = Boolean(m);
  if (masterGain && ctx) {
    masterGain.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.06);
  }
}

export function isMuted() {
  return muted;
}

let _lastHeliActive = false;
let _lastHeliIntensity = -1;
let _lastHeliTs = 0;

// ── Helicopter Rotor Loop (Active during Arrival Cutscene — throttled to prevent AudioParam spam!) ──
export function setHelicopterSound(active, intensity = 1.0) {
  const now = performance.now();
  // Skip redundant per-frame Web Audio timeline events (was stacking 60–120 events/sec!)
  if (active === _lastHeliActive && active && (Math.abs(intensity - _lastHeliIntensity) < 0.05 || now - _lastHeliTs < 120)) {
    return;
  }
  if (!active && !_lastHeliActive) return;
  _lastHeliActive = active;
  _lastHeliIntensity = intensity;
  _lastHeliTs = now;

  const ac = ensureCtx();
  if (!ac) return;
  if (active && !heliGain) {
    heliGain = ac.createGain();
    heliGain.gain.value = 0;
    heliGain.connect(masterGain);

    // Filtered noise modulated by rotor blade frequency (~11 Hz thump)
    const bufLen = ac.sampleRate * 2;
    const buf = ac.createBuffer(1, bufLen, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) d[i] = Math.random() * 2 - 1;
    const noise = ac.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 185;
    filter.Q.value = 1.8;

    const bladeGain = ac.createGain();
    bladeGain.gain.value = 0.25;

    heliPulseOsc = ac.createOscillator();
    heliPulseOsc.type = "sawtooth";
    heliPulseOsc.frequency.value = 10.5;
    const modAmt = ac.createGain();
    modAmt.gain.value = 0.22;
    heliPulseOsc.connect(modAmt);
    modAmt.connect(bladeGain.gain);
    heliPulseOsc.start();

    noise.connect(filter);
    filter.connect(bladeGain);
    bladeGain.connect(heliGain);
    noise.start();
    heliGain._noise = noise;
  }

  if (heliGain) {
    const target = active ? Math.max(0.02, Math.min(0.65, intensity * 0.55)) : 0;
    heliGain.gain.setTargetAtTime(target, ac.currentTime, active ? 0.18 : 0.45);
    if (!active) {
      const oldGain = heliGain;
      const oldOsc = heliPulseOsc;
      heliGain = null;
      heliPulseOsc = null;
      setTimeout(() => {
        try {
          oldGain?._noise?.stop();
          oldOsc?.stop();
        } catch {}
      }, 900);
    }
  }
}

// ── Dynamic Music Sequencer (Stealth Pulse vs High-Intensity Chase) ─────────
export function setMusicMode(mode) {
  if (mode === musicMode) return;
  musicMode = mode;
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
  const ac = ensureCtx();
  if (!ac || mode === "off") return;

  const stealthNotes = [55, 55, 65.4, 55, 49, 55, 61.7, 55];
  const chaseNotes = [110, 110, 130.8, 110, 146.8, 130.8, 123.5, 98];
  const stepMs = mode === "chase" ? 190 : 520;
  beatStep = 0;

  musicTimer = setInterval(() => {
    if (!ctx || ctx.state !== "running" || muted) return;
    const t = ctx.currentTime;
    const seq = mode === "chase" ? chaseNotes : stealthNotes;
    const freq = seq[beatStep % seq.length];

    const osc = ctx.createOscillator();
    osc.type = mode === "chase" ? "sawtooth" : "triangle";
    osc.frequency.setValueAtTime(freq, t);

    const flt = ctx.createBiquadFilter();
    flt.type = "lowpass";
    flt.frequency.setValueAtTime(mode === "chase" ? 540 : 210, t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(mode === "chase" ? 0.085 : 0.028, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + (mode === "chase" ? 0.16 : 0.42));

    osc.connect(flt);
    flt.connect(g);
    g.connect(ambientGain);
    osc.start(t);
    osc.stop(t + (mode === "chase" ? 0.18 : 0.45));

    if (mode === "chase" && beatStep % 2 === 0) {
      // Kick impact pulse during final escape
      const kick = ctx.createOscillator();
      kick.frequency.setValueAtTime(125, t);
      kick.frequency.exponentialRampToValueAtTime(38, t + 0.11);
      const kg = ctx.createGain();
      kg.gain.setValueAtTime(0.14, t);
      kg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      kick.connect(kg);
      kg.connect(masterGain);
      kick.start(t);
      kick.stop(t + 0.14);
    }
    beatStep++;
  }, stepMs);
}

// ── SFX One-Shots ───────────────────────────────────────────────────────────
export function playFootstep(mode = "walk") {
  const ac = ensureCtx();
  if (!ac || ac.state !== "running" || muted) return;
  const t = ac.currentTime;
  const dur = mode === "run" ? 0.055 : mode === "crouch" ? 0.032 : 0.045;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));

  const src = ac.createBufferSource();
  src.buffer = buf;
  const flt = ac.createBiquadFilter();
  flt.type = "lowpass";
  flt.frequency.value = (mode === "run" ? 480 : mode === "crouch" ? 190 : 320) + Math.random() * 60;
  const g = ac.createGain();
  g.gain.value = mode === "run" ? 0.08 : mode === "crouch" ? 0.018 : 0.042;
  src.connect(flt);
  flt.connect(g);
  g.connect(masterGain);
  src.start(t);
}

export function playDataExtract() {
  const ac = ensureCtx();
  if (!ac || muted) return;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const t = ac.currentTime + i * 0.065;
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f, t);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.24);
  });
}

export function playSuspicious() {
  const ac = ensureCtx();
  if (!ac || muted) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(340, t);
  osc.frequency.linearRampToValueAtTime(480, t + 0.14);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.075, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(t);
  osc.stop(t + 0.22);
}

export function playAlertKlaxon() {
  const ac = ensureCtx();
  if (!ac || muted) return;
  [0, 0.28].forEach((offset) => {
    const t = ac.currentTime + offset;
    const osc = ac.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.linearRampToValueAtTime(420, t + 0.22);
    const flt = ac.createBiquadFilter();
    flt.type = "bandpass";
    flt.frequency.value = 880;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(flt);
    flt.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.26);
  });
}

export function playAuthResult(granted) {
  const ac = ensureCtx();
  if (!ac || muted) return;
  const freqs = granted ? [440, 554.37, 659.25, 880] : [220, 196, 164.8];
  freqs.forEach((f, i) => {
    const t = ac.currentTime + i * 0.09;
    const osc = ac.createOscillator();
    osc.type = granted ? "triangle" : "sawtooth";
    osc.frequency.setValueAtTime(f, t);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.36);
  });
}

export function playElevatorChime() {
  const ac = ensureCtx();
  if (!ac || muted) return;
  [587.33, 440].forEach((f, i) => {
    const t = ac.currentTime + i * 0.22;
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f, t);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.48);
  });
}

export function playVehicleEscape() {
  const ac = ensureCtx();
  if (!ac || muted) return;
  const t = ac.currentTime;
  const eng = ac.createOscillator();
  eng.type = "sawtooth";
  eng.frequency.setValueAtTime(52, t);
  eng.frequency.exponentialRampToValueAtTime(145, t + 1.4);
  eng.frequency.exponentialRampToValueAtTime(88, t + 2.8);
  const flt = ac.createBiquadFilter();
  flt.type = "lowpass";
  flt.frequency.setValueAtTime(220, t);
  flt.frequency.linearRampToValueAtTime(620, t + 1.3);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(0.14, t + 0.4);
  g.gain.exponentialRampToValueAtTime(0.001, t + 3.2);
  eng.connect(flt);
  flt.connect(g);
  g.connect(masterGain);
  eng.start(t);
  eng.stop(t + 3.3);
}

export function playMissionComplete() {
  const ac = ensureCtx();
  if (!ac || muted) return;
  [261.63, 329.63, 392.0, 523.25, 659.25].forEach((f, i) => {
    const t = ac.currentTime + i * 0.11;
    const osc = ac.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(f, t);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + 1.25);
  });
}

export function playJump() {
  const ac = ensureCtx();
  if (!ac || muted) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(160, t);
  osc.frequency.exponentialRampToValueAtTime(340, t + 0.11);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.06, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(t);
  osc.stop(t + 0.16);
}

export function playConfrontation() {
  const ac = ensureCtx();
  if (!ac || muted) return;
  // Cartoon/tactical non-graphic scuffle thumps + alert hits
  [0, 0.36, 0.72, 1.15, 1.55].forEach((offset, i) => {
    const t = ac.currentTime + offset;
    const osc = ac.createOscillator();
    osc.type = i % 2 === 0 ? "triangle" : "sawtooth";
    osc.frequency.setValueAtTime(185 - (i % 2) * 35, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.18);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t);
    osc.stop(t + 0.24);
  });
}
