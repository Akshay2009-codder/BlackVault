// Procedural Web Audio Engine — Zero external MP3 dependencies
// Master compressor-limited bus, adaptive music crossfade (menu/stealth/suspicious/chase),
// stance-aware footsteps, rotor sweep, tactile UI/pickup/elevator foley & safe autoplay unlock.

const AUDIO_BUFFER_SEC = 2.0;

let ctx = null;
let compressor = null;
let masterGain = null;
let musicBus = null;
let musicFilter = null;
let sfxBus = null;
let ambientGain = null;
let ambientFilter = null;
let ambientDroneOsc = null;
let ambientFifthOsc = null;
let ambientLfo = null;
let sharedNoiseBuf = null;
let sharedPinkBuf = null;

let heliGain = null;
let heliFilter = null;
let heliPulseOsc = null;
let heliTurbineOsc = null;
let heliTurbineGain = null;

let musicTimer = null;
let nextNoteTime = 0;
let musicMode = "off"; // off | menu | stealth | suspicious | chase
let muted = false;      // Master mute (HUD toggle)
let musicMuted = false; // Music & drone only (Settings checkbox)
let sfxMuted = false;   // SFX bus only (Settings checkbox)
let audioPaused = false;
let volume = 0.85;
let musicVolume = 0.55;
let sfxVolume = 0.85;
let voiceVolume = 0.70;
let beatStep = 0;
let unlockBound = false;

let _lastHeliActive = false;
let _lastHeliIntensity = -1;
let _lastHeliTs = 0;
let _lastFootstepTs = 0;
let _lastHoverTs = 0;
let _lastNoisePingTs = 0;
let _lastKeyTickTs = 0;

function getAudioCtor() {
  if (typeof window === "undefined") return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

function buildNoiseBuffers(ac) {
  const len = Math.floor(ac.sampleRate * AUDIO_BUFFER_SEC);
  const white = ac.createBuffer(1, len, ac.sampleRate);
  const wd = white.getChannelData(0);
  for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;

  // Paul Kellet pink-noise approximation for warm, non-fatiguing air/whoosh/rotor beds
  const pink = ac.createBuffer(1, len, ac.sampleRate);
  const pd = pink.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = wd[i];
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    pd[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.12));
    b6 = w * 0.115926;
  }
  sharedNoiseBuf = white;
  sharedPinkBuf = pink;
}

function bindUnlockListeners() {
  if (unlockBound || typeof window === "undefined") return;
  unlockBound = true;
  const unlock = () => {
    try {
      const ac = ensureCtx(false);
      if (ac && ac.state === "suspended") {
        ac.resume().catch(() => {});
      }
      if (ac && ac.state === "running") {
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("keydown", unlock);
        window.removeEventListener("touchstart", unlock);
      }
    } catch {}
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
  window.addEventListener("touchstart", unlock, { passive: true });
}

function ensureCtx(tryResume = true) {
  if (ctx) {
    if (tryResume && ctx.state === "suspended") {
      try { ctx.resume().catch(() => {}); } catch {}
    }
    return ctx;
  }
  const AC = getAudioCtor();
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    return null;
  }

  try {
    buildNoiseBuffers(ctx);

    // Master limiter / compressor prevents harsh clipping when footsteps, klaxon & music overlap
    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 12;
    compressor.ratio.value = 10;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;
    compressor.connect(ctx.destination);

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : volume;
    masterGain.connect(compressor);

    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = "lowpass";
    musicFilter.frequency.value = 18000;
    musicFilter.Q.value = 0.7;
    musicFilter.connect(masterGain);

    musicBus = ctx.createGain();
    musicBus.gain.value = 0.0;
    musicBus.connect(musicFilter);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = sfxMuted ? 0 : 0.95;
    sfxBus.connect(masterGain);

    // Persistent subtle corporate tower hum bed (filtered, breathing slowly via LFO)
    ambientGain = ctx.createGain();
    ambientGain.gain.value = 0.0;
    ambientGain.connect(musicFilter);

    ambientFilter = ctx.createBiquadFilter();
    ambientFilter.type = "lowpass";
    ambientFilter.frequency.value = 165;
    ambientFilter.Q.value = 1.1;
    ambientFilter.connect(ambientGain);

    ambientDroneOsc = ctx.createOscillator();
    ambientDroneOsc.type = "sine";
    ambientDroneOsc.frequency.value = 46.25;
    const dGain = ctx.createGain();
    dGain.gain.value = 0.11;
    ambientDroneOsc.connect(dGain);
    dGain.connect(ambientFilter);
    ambientDroneOsc.start();

    ambientFifthOsc = ctx.createOscillator();
    ambientFifthOsc.type = "triangle";
    ambientFifthOsc.frequency.value = 69.3;
    const fGain = ctx.createGain();
    fGain.gain.value = 0.042;
    ambientFifthOsc.connect(fGain);
    fGain.connect(ambientFilter);
    ambientFifthOsc.start();

    // Very soft air-conditioning / server room hush
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = sharedPinkBuf;
    airSrc.loop = true;
    const airBp = ctx.createBiquadFilter();
    airBp.type = "bandpass";
    airBp.frequency.value = 240;
    airBp.Q.value = 0.65;
    const airGain = ctx.createGain();
    airGain.gain.value = 0.055;
    airSrc.connect(airBp);
    airBp.connect(airGain);
    airGain.connect(ambientFilter);
    airSrc.start();

    ambientLfo = ctx.createOscillator();
    ambientLfo.type = "sine";
    ambientLfo.frequency.value = 0.11;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 42;
    ambientLfo.connect(lfoAmt);
    lfoAmt.connect(ambientFilter.frequency);
    ambientLfo.start();
  } catch {
    return null;
  }

  return ctx;
}

function canPlay(requireRunning = true) {
  if (muted || sfxMuted) return null;
  const ac = ensureCtx(true);
  if (!ac || !sfxBus) return null;
  if (requireRunning && ac.state !== "running") return null;
  return ac;
}

function makeSpatialOut(ac, pan = 0) {
  if (!ac.createStereoPanner || Math.abs(pan) < 0.04) return sfxBus;
  const p = ac.createStereoPanner();
  p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
  p.connect(sfxBus);
  return p;
}

function scheduleToneAt(ac, dest, t, { type = "sine", freq = 440, endFreq = null, attack = 0.008, dur = 0.2, gain = 0.08, filterFreq = null, filterType = "lowpass", q = 1 }) {
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
  }
  const env = ac.createGain();
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(gain, t + attack);
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  if (filterFreq) {
    const flt = ac.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, t);
    flt.Q.value = q;
    osc.connect(flt);
    flt.connect(env);
  } else {
    osc.connect(env);
  }
  env.connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

function scheduleNoiseAt(ac, dest, t, { buffer = null, offset = 0, dur = 0.08, filterType = "bandpass", freq = 800, endFreq = null, q = 1, gain = 0.05, attack = 0.004 }) {
  const buf = buffer || sharedNoiseBuf;
  if (!buf) return;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const flt = ac.createBiquadFilter();
  flt.type = filterType;
  flt.frequency.setValueAtTime(freq, t);
  if (endFreq !== null) {
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
  }
  flt.Q.value = q;
  const env = ac.createGain();
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(gain, t + attack);
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  src.connect(flt);
  flt.connect(env);
  env.connect(dest);
  const safeOffset = Math.max(0, Math.min(Math.max(0, buf.duration - dur - 0.02), offset));
  src.start(t, safeOffset, dur + 0.02);
}

function scheduleTone(ac, dest, { type = "sine", freq = 440, endFreq = null, delay = 0, attack = 0.008, dur = 0.2, gain = 0.08, filterFreq = null, filterType = "lowpass", q = 1 }) {
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
  }

  const env = ac.createGain();
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(gain, t + attack);
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  if (filterFreq) {
    const flt = ac.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, t);
    flt.Q.value = q;
    osc.connect(flt);
    flt.connect(env);
  } else {
    osc.connect(env);
  }
  env.connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

function scheduleNoise(ac, dest, { buffer = null, offset = 0, dur = 0.08, delay = 0, filterType = "bandpass", freq = 800, endFreq = null, q = 1, gain = 0.05, attack = 0.004 }) {
  const buf = buffer || sharedNoiseBuf;
  if (!buf) return;
  const t = ac.currentTime + delay;
  const src = ac.createBufferSource();
  src.buffer = buf;

  const flt = ac.createBiquadFilter();
  flt.type = filterType;
  flt.frequency.setValueAtTime(freq, t);
  if (endFreq !== null) {
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
  }
  flt.Q.value = q;

  const env = ac.createGain();
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(gain, t + attack);
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  src.connect(flt);
  flt.connect(env);
  env.connect(dest);
  const safeOffset = Math.max(0, Math.min(Math.max(0, buf.duration - dur - 0.02), offset));
  src.start(t, safeOffset, dur + 0.02);
}

function syncMusicGains() {
  if (!ctx || !musicBus || !ambientGain) return;
  const t = ctx.currentTime;
  const profile = MUSIC_PROFILES[musicMode];
  const off = !profile || muted || musicMuted || musicVolume <= 0.001;
  const duck = audioPaused ? 0.22 : 1.0;
  musicBus.gain.setTargetAtTime(off ? 0 : profile.busLevel * musicVolume * duck, t, 0.14);
  ambientGain.gain.setTargetAtTime(off ? 0 : profile.ambientLevel * Math.max(0.25, musicVolume) * duck, t, 0.25);
  if (musicFilter) {
    musicFilter.frequency.setTargetAtTime(audioPaused ? 480 : 18000, t, 0.16);
  }
  if (ambientFilter && profile) {
    ambientFilter.frequency.setTargetAtTime(profile.ambientCutoff, t, 0.35);
  }
}

export function initAudio(settings) {
  volume = Math.max(0, Math.min(1, settings?.masterVolume ?? 0.85));
  musicVolume = Math.max(0, Math.min(1, settings?.musicVolume ?? (settings?.musicEnabled === false ? 0 : 0.55)));
  sfxVolume = Math.max(0, Math.min(1, settings?.sfxVolume ?? (settings?.sfxEnabled === false ? 0 : 0.85)));
  voiceVolume = Math.max(0, Math.min(1, settings?.voiceVolume ?? 0.70));
  musicMuted = musicVolume <= 0.001 || settings?.musicEnabled === false;
  sfxMuted = sfxVolume <= 0.001 || settings?.sfxEnabled === false;
  muted = false;
  bindUnlockListeners();
  ensureCtx(false);
  setVolume(volume);
  if (sfxBus && ctx) sfxBus.gain.setTargetAtTime(sfxMuted ? 0 : 0.95 * sfxVolume, ctx.currentTime, 0.04);
  syncMusicGains();
}

export function setVolume(v) {
  volume = Math.max(0, Math.min(1, Number(v) || 0));
  if (masterGain && ctx) {
    masterGain.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.07);
  }
}

export function setMusicVolume(v) {
  musicVolume = Math.max(0, Math.min(1, Number(v) || 0));
  musicMuted = musicVolume <= 0.001;
  syncMusicGains();
  if (musicMuted) stopMusicTimer();
  else if (!muted && musicMode !== "off") startSequencer(musicMode);
}

export function setSfxVolume(v) {
  sfxVolume = Math.max(0, Math.min(1, Number(v) || 0));
  sfxMuted = sfxVolume <= 0.001;
  if (sfxBus && ctx) {
    sfxBus.gain.setTargetAtTime(sfxMuted ? 0 : 0.95 * sfxVolume, ctx.currentTime, 0.05);
  }
}

export function setVoiceVolume(v) {
  voiceVolume = Math.max(0, Math.min(1, Number(v) || 0));
}

export function getVoiceVolume() {
  return voiceVolume;
}

export function setMuted(m) {
  muted = Boolean(m);
  if (masterGain && ctx) {
    masterGain.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.06);
  }
  syncMusicGains();
  if (muted) stopMusicTimer();
  else if (!musicMuted && musicMode !== "off") startSequencer(musicMode);
}

export function setMusicMuted(m) {
  musicMuted = Boolean(m);
  syncMusicGains();
  if (musicMuted) stopMusicTimer();
  else if (!muted && musicMode !== "off") startSequencer(musicMode);
}

export function setSfxMuted(m) {
  sfxMuted = Boolean(m);
  if (sfxBus && ctx) {
    sfxBus.gain.setTargetAtTime(sfxMuted ? 0 : 0.95 * sfxVolume, ctx.currentTime, 0.05);
  }
}

export function setAudioPaused(p) {
  audioPaused = Boolean(p);
  syncMusicGains();
}

export function isMuted() {
  return muted;
}

export function isMusicMuted() {
  return musicMuted;
}

export function isSfxMuted() {
  return sfxMuted;
}

export function getMasterVolume() {
  return volume;
}

// ── Helicopter Rotor Loop (Arrival Cutscene — throttled to prevent AudioParam spam) ──
export function setHelicopterSound(active, intensity = 1.0) {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (active === _lastHeliActive && active && (Math.abs(intensity - _lastHeliIntensity) < 0.04 || now - _lastHeliTs < 100)) {
    return;
  }
  if (!active && !_lastHeliActive) return;
  _lastHeliActive = active;
  _lastHeliIntensity = intensity;
  _lastHeliTs = now;

  const ac = ensureCtx(true);
  if (!ac || !masterGain || !sharedNoiseBuf) return;
  const clamped = Math.max(0, Math.min(1.2, intensity));

  if (active && !heliGain) {
    heliGain = ac.createGain();
    heliGain.gain.value = 0;
    heliGain.connect(masterGain);

    // Low-pass filtered pink noise chopped at ~10.8 Hz for realistic rotor blade slap
    const noise = ac.createBufferSource();
    noise.buffer = sharedPinkBuf || sharedNoiseBuf;
    noise.loop = true;

    heliFilter = ac.createBiquadFilter();
    heliFilter.type = "lowpass";
    heliFilter.frequency.value = 170 + clamped * 260;
    heliFilter.Q.value = 1.9;

    const bladeGain = ac.createGain();
    bladeGain.gain.value = 0.28;

    heliPulseOsc = ac.createOscillator();
    heliPulseOsc.type = "sawtooth";
    heliPulseOsc.frequency.value = 10.6;
    const modAmt = ac.createGain();
    modAmt.gain.value = 0.22;
    heliPulseOsc.connect(modAmt);
    modAmt.connect(bladeGain.gain);
    heliPulseOsc.start();

    // Subtle turbine jet-wash shimmer above rotor thump
    heliTurbineOsc = ac.createOscillator();
    heliTurbineOsc.type = "triangle";
    heliTurbineOsc.frequency.value = 225;
    heliTurbineGain = ac.createGain();
    heliTurbineGain.gain.value = 0.014;
    const turbLp = ac.createBiquadFilter();
    turbLp.type = "bandpass";
    turbLp.frequency.value = 340;
    turbLp.Q.value = 1.2;
    heliTurbineOsc.connect(turbLp);
    turbLp.connect(heliTurbineGain);
    heliTurbineGain.connect(heliGain);
    heliTurbineOsc.start();

    noise.connect(heliFilter);
    heliFilter.connect(bladeGain);
    bladeGain.connect(heliGain);
    noise.start();
    heliGain._noise = noise;
  }

  if (heliGain) {
    const t = ac.currentTime;
    const target = active ? Math.max(0.02, Math.min(0.68, clamped * 0.56)) : 0;
    heliGain.gain.setTargetAtTime(target, t, active ? 0.16 : 0.42);
    if (heliFilter) {
      heliFilter.frequency.setTargetAtTime(160 + clamped * 320, t, 0.2);
    }
    if (heliPulseOsc) {
      heliPulseOsc.frequency.setTargetAtTime(10.1 + clamped * 1.4, t, 0.22);
    }
    if (heliTurbineOsc && heliTurbineGain) {
      heliTurbineOsc.frequency.setTargetAtTime(210 + clamped * 115, t, 0.24);
      heliTurbineGain.gain.setTargetAtTime(active ? 0.01 + clamped * 0.018 : 0, t, 0.22);
    }
    if (!active) {
      const oldGain = heliGain;
      const oldOsc = heliPulseOsc;
      const oldTurb = heliTurbineOsc;
      heliGain = null;
      heliFilter = null;
      heliPulseOsc = null;
      heliTurbineOsc = null;
      heliTurbineGain = null;
      setTimeout(() => {
        try {
          oldGain?._noise?.stop();
          oldOsc?.stop();
          oldTurb?.stop();
        } catch {}
      }, 950);
    }
  }
}

function stopMusicTimer() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}

// Adaptive music profiles: off | menu | stealth | suspicious | chase
const MUSIC_PROFILES = {
  menu: {
    stepMs: 920,
    ambientLevel: 0.24,
    ambientCutoff: 145,
    busLevel: 0.45,
    bassNotes: [73.42, 0, 55.0, 0, 65.41, 0, 58.27, 0], // D2 - A1 - C2 - Bb1
    arpNotes: [293.66, 0, 0, 220.0, 0, 261.63, 0, 0],
  },
  stealth: {
    stepMs: 490,
    ambientLevel: 0.28,
    ambientCutoff: 170,
    busLevel: 0.72,
    bassNotes: [73.42, 0, 73.42, 87.31, 65.41, 0, 69.3, 55.0],
    arpNotes: [0, 293.66, 0, 349.23, 0, 329.63, 0, 220.0],
  },
  suspicious: {
    stepMs: 310,
    ambientLevel: 0.34,
    ambientCutoff: 245,
    busLevel: 0.86,
    bassNotes: [73.42, 73.42, 0, 103.83, 73.42, 0, 82.41, 77.78], // tense tritone pull
    arpNotes: [293.66, 0, 415.3, 0, 293.66, 329.63, 0, 277.18],
  },
  chase: {
    stepMs: 182,
    ambientLevel: 0.26,
    ambientCutoff: 320,
    busLevel: 0.96,
    bassNotes: [73.42, 73.42, 87.31, 73.42, 98.0, 87.31, 82.41, 65.41],
    arpNotes: [293.66, 0, 349.23, 440.0, 523.25, 0, 440.0, 392.0],
  },
};

function startSequencer(mode) {
  stopMusicTimer();
  const profile = MUSIC_PROFILES[mode];
  if (!profile || muted || musicMuted) return;
  beatStep = 0;
  nextNoteTime = ctx ? ctx.currentTime + 0.05 : 0;

  // Jitter-free Web Audio lookahead scheduler (replaces raw per-beat setInterval!)
  const LOOKAHEAD_SEC = 0.14;
  musicTimer = setInterval(() => {
    if (!ctx || ctx.state !== "running" || muted || musicMuted || !musicBus) return;
    if (nextNoteTime < ctx.currentTime - 0.1) nextNoteTime = ctx.currentTime + 0.04;
    const stepSec = profile.stepMs / 1000;
    while (nextNoteTime < ctx.currentTime + LOOKAHEAD_SEC) {
      const t = nextNoteTime;
      const step = beatStep % profile.bassNotes.length;
      const bassFreq = profile.bassNotes[step];
      const arpFreq = profile.arpNotes[step];

      if (bassFreq > 0) {
        const isChase = mode === "chase";
        const isSusp = mode === "suspicious";
        scheduleToneAt(ctx, musicBus, t, {
          type: isChase ? "sawtooth" : isSusp ? "triangle" : "sine",
          freq: bassFreq,
          attack: isChase ? 0.008 : 0.022,
          dur: stepSec * (mode === "menu" ? 1.55 : isChase ? 0.85 : 1.05),
          gain: isChase ? 0.092 : isSusp ? 0.068 : mode === "menu" ? 0.045 : 0.052,
          filterFreq: isChase ? 620 : isSusp ? 340 : 210,
          filterType: "lowpass",
          q: isChase ? 2.2 : 1.1,
        });
      }

      if (arpFreq > 0) {
        scheduleToneAt(ctx, musicBus, t, {
          type: mode === "chase" ? "sawtooth" : "triangle",
          freq: arpFreq,
          attack: mode === "menu" ? 0.06 : 0.012,
          dur: mode === "menu" ? 1.15 : mode === "chase" ? 0.14 : 0.34,
          gain: mode === "chase" ? 0.028 : mode === "suspicious" ? 0.022 : 0.014,
          filterFreq: mode === "chase" ? 1600 : mode === "suspicious" ? 980 : 680,
          filterType: "lowpass",
        });
      }

      if ((mode === "stealth" && step % 4 === 2) || (mode === "suspicious" && step % 2 === 1) || mode === "chase") {
        scheduleNoiseAt(ctx, musicBus, t, {
          offset: Math.random() * 1.1,
          dur: mode === "chase" ? 0.032 : 0.045,
          filterType: "highpass",
          freq: mode === "chase" ? 5400 : 3800,
          q: 0.9,
          gain: mode === "chase" ? (step % 2 === 1 ? 0.026 : 0.012) : mode === "suspicious" ? 0.011 : 0.006,
        });
      }

      if ((mode === "chase" && step % 2 === 0) || (mode === "suspicious" && step === 0)) {
        scheduleToneAt(ctx, musicBus, t, {
          type: "sine",
          freq: mode === "chase" ? 132 : 96,
          endFreq: 38,
          attack: 0.003,
          dur: mode === "chase" ? 0.12 : 0.18,
          gain: mode === "chase" ? 0.16 : 0.075,
        });
      }

      nextNoteTime += stepSec;
      beatStep++;
    }
  }, 25);
}

// ── Dynamic Music Crossfade ("off" | "menu" | "stealth" | "suspicious" | "chase") ──
export function setMusicMode(mode) {
  const next = MUSIC_PROFILES[mode] ? mode : "off";
  if (next === musicMode) return;
  musicMode = next;
  stopMusicTimer();

  const ac = ensureCtx(false);
  if (!ac || !musicBus || !ambientGain) return;
  syncMusicGains();
  if (next !== "off" && !muted && !musicMuted) startSequencer(next);
}

// ── Tactical Foley & One-Shot SFX ───────────────────────────────────────────
export function playFootstep(mode = "walk", surface = "stone") {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (now - _lastFootstepTs < 95) return;
  _lastFootstepTs = now;

  const ac = canPlay(true);
  if (!ac) return;
  const jitter = 0.88 + Math.random() * 0.24;
  const isRun = mode === "run";
  const isCrouch = mode === "crouch";

  // Surface-tuned EQ & body (marble/stone, exec carpet, R&D metal deck, exterior asphalt)
  const surf = surface === "carpet"
    ? { fMul: 0.45, q: 0.9, gMul: 0.65, heel: 68 }
    : surface === "metal"
    ? { fMul: 1.48, q: 2.3, gMul: 1.05, heel: 128 }
    : surface === "asphalt"
    ? { fMul: 1.18, q: 0.8, gMul: 1.12, heel: 88 }
    : { fMul: 1.0, q: 1.2, gMul: 1.0, heel: 96 };

  scheduleNoise(ac, sfxBus, {
    offset: Math.random() * 1.4,
    dur: isRun ? 0.062 : isCrouch ? 0.036 : 0.048,
    filterType: "bandpass",
    freq: (isRun ? 640 : isCrouch ? 240 : 410) * surf.fMul * jitter,
    q: surf.q,
    gain: (isRun ? 0.088 : isCrouch ? 0.017 : 0.042) * surf.gMul * (0.9 + Math.random() * 0.2),
  });

  if (!isCrouch || Math.random() < 0.65) {
    scheduleTone(ac, sfxBus, {
      type: "sine",
      freq: (isRun ? surf.heel + 22 : isCrouch ? surf.heel - 18 : surf.heel) * jitter,
      endFreq: 42,
      attack: 0.004,
      dur: isRun ? 0.068 : 0.052,
      gain: (isRun ? 0.072 : isCrouch ? 0.012 : 0.032) * surf.gMul,
    });
  }
}

export function playLandThud(intensity = 1.0, surface = "stone") {
  const ac = canPlay(true);
  if (!ac) return;
  const k = Math.max(0.4, Math.min(1.4, intensity));
  const soft = surface === "carpet" ? 0.65 : surface === "metal" ? 1.15 : 1.0;
  scheduleTone(ac, sfxBus, {
    type: "sine",
    freq: 112 * soft,
    endFreq: 36,
    attack: 0.003,
    dur: 0.14,
    gain: 0.11 * k * soft,
  });
  scheduleNoise(ac, sfxBus, {
    offset: Math.random() * 1.2,
    dur: 0.075,
    filterType: "lowpass",
    freq: surface === "metal" ? 1100 : surface === "carpet" ? 260 : 520,
    q: 0.9,
    gain: 0.085 * k * soft,
  });
}

export function playUiHover() {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (now - _lastHoverTs < 65) return;
  _lastHoverTs = now;

  const ac = canPlay(true);
  if (!ac) return;
  scheduleTone(ac, sfxBus, {
    type: "triangle",
    freq: 1180 + Math.random() * 80,
    endFreq: 960,
    attack: 0.003,
    dur: 0.032,
    gain: 0.014,
  });
}

export function playUiClick() {
  const ac = canPlay(true);
  if (!ac) return;
  scheduleTone(ac, sfxBus, {
    type: "triangle",
    freq: 620,
    endFreq: 210,
    attack: 0.002,
    dur: 0.048,
    gain: 0.055,
  });
  scheduleNoise(ac, sfxBus, {
    offset: Math.random() * 1.2,
    dur: 0.018,
    filterType: "bandpass",
    freq: 2200,
    q: 2.0,
    gain: 0.024,
  });
}

export function playCollectTick() {
  const ac = canPlay(true);
  if (!ac) return;
  scheduleTone(ac, sfxBus, {
    type: "sine",
    freq: 880,
    endFreq: 1320,
    attack: 0.003,
    dur: 0.065,
    gain: 0.042,
  });
  scheduleTone(ac, sfxBus, {
    type: "triangle",
    freq: 1760,
    delay: 0.045,
    attack: 0.002,
    dur: 0.055,
    gain: 0.022,
  });
}

export function playDataExtract() {
  const ac = canPlay(true);
  if (!ac) return;
  // Crisp uplink chirp + ascending crystal triad shimmer
  scheduleNoise(ac, sfxBus, {
    offset: 0.2,
    dur: 0.06,
    filterType: "bandpass",
    freq: 2400,
    endFreq: 4200,
    q: 2.4,
    gain: 0.022,
  });
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    scheduleTone(ac, sfxBus, {
      type: i === 3 ? "triangle" : "sine",
      freq: f,
      delay: i * 0.06,
      attack: 0.008,
      dur: i === 3 ? 0.34 : 0.22,
      gain: i === 3 ? 0.065 : 0.075,
    });
  });
}

export function playSuspicious(pan = 0, gainScale = 1.0) {
  const ac = canPlay(true);
  if (!ac) return;
  const out = makeSpatialOut(ac, pan);
  const g = Math.max(0.2, Math.min(1.15, gainScale));
  scheduleTone(ac, out, {
    type: "triangle",
    freq: 311.13,
    endFreq: 440,
    attack: 0.015,
    dur: 0.2,
    gain: 0.078 * g,
    filterFreq: 1100,
  });
  scheduleTone(ac, out, {
    type: "sine",
    freq: 466.16,
    endFreq: 523.25,
    delay: 0.09,
    attack: 0.018,
    dur: 0.22,
    gain: 0.045 * g,
  });
}

// Explicit alias matching architectural brief naming
export function playGuardSuspicious(pan = 0, gainScale = 1.0) {
  playSuspicious(pan, gainScale);
}

export function playNoisePing(pan = 0, gainScale = 1.0) {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (now - _lastNoisePingTs < 240) return;
  _lastNoisePingTs = now;

  const ac = canPlay(true);
  if (!ac) return;
  const out = makeSpatialOut(ac, pan);
  const g = Math.max(0.25, Math.min(1.15, gainScale));
  scheduleTone(ac, out, {
    type: "sine",
    freq: 740,
    endFreq: 520,
    attack: 0.006,
    dur: 0.16,
    gain: 0.04 * g,
  });
  scheduleTone(ac, out, {
    type: "sine",
    freq: 1480,
    endFreq: 1220,
    attack: 0.005,
    dur: 0.09,
    gain: 0.016 * g,
  });
}

export function playAlertKlaxon(pan = 0, gainScale = 1.0) {
  const ac = canPlay(true);
  if (!ac) return;
  const out = makeSpatialOut(ac, pan);
  const g = Math.max(0.3, Math.min(1.15, gainScale));
  [0, 0.25].forEach((offset) => {
    scheduleTone(ac, out, {
      type: "sawtooth",
      freq: 520,
      endFreq: 340,
      delay: offset,
      attack: 0.01,
      dur: 0.22,
      gain: 0.095 * g,
      filterFreq: 920,
      filterType: "bandpass",
      q: 1.8,
    });
    scheduleTone(ac, out, {
      type: "triangle",
      freq: 165,
      endFreq: 98,
      delay: offset,
      attack: 0.008,
      dur: 0.2,
      gain: 0.09 * g,
    });
  });
}

export function playRadioChirp() {
  const ac = canPlay(true);
  if (!ac) return;
  scheduleNoise(ac, sfxBus, { offset: 0.1, dur: 0.045, filterType: "bandpass", freq: 2200, q: 3.2, gain: 0.028 });
  scheduleTone(ac, sfxBus, { type: "sine", freq: 1320, endFreq: 1760, delay: 0.02, attack: 0.004, dur: 0.045, gain: 0.022 });
}

export function playKeyTick() {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (now - _lastKeyTickTs < 38) return;
  _lastKeyTickTs = now;
  const ac = canPlay(true);
  if (!ac) return;
  scheduleNoise(ac, sfxBus, { offset: Math.random() * 1.2, dur: 0.014, filterType: "bandpass", freq: 2800 + Math.random() * 500, q: 2.2, gain: 0.016 });
}

export function playEmpPulse() {
  const ac = canPlay(true);
  if (!ac) return;
  scheduleTone(ac, sfxBus, { type: "sawtooth", freq: 920, endFreq: 75, attack: 0.008, dur: 0.42, gain: 0.12, filterFreq: 1400 });
  scheduleTone(ac, sfxBus, { type: "sine", freq: 220, endFreq: 42, attack: 0.006, dur: 0.48, gain: 0.16 });
  scheduleNoise(ac, sfxBus, { offset: 0.3, dur: 0.26, filterType: "bandpass", freq: 1900, endFreq: 380, q: 1.6, gain: 0.08 });
}

export function playMetalJaliSFX() {
  const ac = canPlay(true);
  if (!ac) return;
  [0, 0.24, 0.48].forEach((off, i) => {
    scheduleTone(ac, sfxBus, { type: "triangle", freq: 620 + i * 70, endFreq: 190, delay: off, attack: 0.004, dur: 0.08, gain: 0.085 });
  });
  scheduleNoise(ac, sfxBus, { offset: 0.2, delay: 0.8, dur: 0.65, filterType: "bandpass", freq: 980, endFreq: 420, q: 3.2, gain: 0.08 });
}

export function playRopeInstallSFX() {
  const ac = canPlay(true);
  if (!ac) return;
  scheduleTone(ac, sfxBus, { type: "sine", freq: 1480, endFreq: 840, attack: 0.004, dur: 0.16, gain: 0.075 });
  scheduleNoise(ac, sfxBus, { buffer: sharedPinkBuf || sharedNoiseBuf, offset: 0.2, delay: 0.12, dur: 0.56, filterType: "bandpass", freq: 680, endFreq: 340, q: 1.1, gain: 0.068 });
}

export function playRopeClimbSFX() {
  const ac = canPlay(true);
  if (!ac) return;
  scheduleNoise(ac, sfxBus, { buffer: sharedPinkBuf || sharedNoiseBuf, offset: Math.random() * 0.5, dur: 0.16, filterType: "bandpass", freq: 520 + Math.random() * 140, q: 1.4, gain: 0.052 });
}

export function playDoorSlideSFX() {
  const ac = canPlay(true);
  if (!ac) return;
  scheduleNoise(ac, sfxBus, { buffer: sharedPinkBuf || sharedNoiseBuf, offset: 0.1, dur: 0.52, filterType: "lowpass", freq: 640, endFreq: 180, q: 0.8, gain: 0.085 });
}

export function playAuthResult(granted) {
  const ac = canPlay(true);
  if (!ac) return;
  if (granted) {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      scheduleTone(ac, sfxBus, {
        type: i >= 2 ? "sine" : "triangle",
        freq: f,
        delay: i * 0.075,
        attack: 0.008,
        dur: i === 3 ? 0.45 : 0.28,
        gain: 0.078,
        filterFreq: 2400,
      });
    });
  } else {
    [220, 185, 146.83].forEach((f, i) => {
      scheduleTone(ac, sfxBus, {
        type: "sawtooth",
        freq: f,
        delay: i * 0.09,
        attack: 0.01,
        dur: 0.26,
        gain: 0.072,
        filterFreq: 520,
      });
    });
  }
}

export function playElevatorChime() {
  const ac = canPlay(true);
  if (!ac) return;
  // Warm dual-tone executive tower bell with soft metallic overtone
  [587.33, 440].forEach((f, i) => {
    const delay = i * 0.22;
    scheduleTone(ac, sfxBus, {
      type: "sine",
      freq: f,
      delay,
      attack: 0.01,
      dur: 0.65,
      gain: 0.088,
    });
    scheduleTone(ac, sfxBus, {
      type: "triangle",
      freq: f * 2.0,
      delay,
      attack: 0.006,
      dur: 0.26,
      gain: 0.018,
    });
  });
}

export function playElevatorWhoosh() {
  const ac = canPlay(true);
  if (!ac) return;
  scheduleNoise(ac, sfxBus, {
    buffer: sharedPinkBuf || sharedNoiseBuf,
    offset: Math.random() * 0.6,
    dur: 0.92,
    attack: 0.14,
    filterType: "bandpass",
    freq: 190,
    endFreq: 520,
    q: 0.9,
    gain: 0.11,
  });
  scheduleTone(ac, sfxBus, {
    type: "sine",
    freq: 64,
    endFreq: 112,
    attack: 0.12,
    dur: 0.85,
    gain: 0.068,
  });
}

export function playBoltClink() {
  const ac = canPlay(true);
  if (!ac) return;
  // Crisp metallic latch / jali grate release
  scheduleNoise(ac, sfxBus, {
    offset: Math.random() * 1.1,
    dur: 0.038,
    filterType: "highpass",
    freq: 2600,
    q: 1.4,
    gain: 0.065,
  });
  scheduleTone(ac, sfxBus, {
    type: "triangle",
    freq: 1480,
    endFreq: 1180,
    attack: 0.002,
    dur: 0.12,
    gain: 0.048,
  });
  scheduleTone(ac, sfxBus, {
    type: "sine",
    freq: 2920,
    delay: 0.012,
    attack: 0.002,
    dur: 0.18,
    gain: 0.028,
  });
}

export function playRopeSlide(duration = 0.85) {
  const ac = canPlay(true);
  if (!ac) return;
  const dur = Math.max(0.25, Math.min(2.0, duration));
  scheduleNoise(ac, sfxBus, {
    buffer: sharedPinkBuf || sharedNoiseBuf,
    offset: Math.random() * 0.4,
    dur,
    attack: 0.06,
    filterType: "bandpass",
    freq: 1350,
    endFreq: 680,
    q: 1.35,
    gain: 0.068,
  });
}

export function playVehicleEscape() {
  const ac = canPlay(true);
  if (!ac) return;
  const t = ac.currentTime;

  // Dual-oscillator SUV acceleration + upshift + brief tire chirp
  scheduleNoise(ac, sfxBus, {
    offset: 0.3,
    dur: 0.34,
    attack: 0.02,
    filterType: "bandpass",
    freq: 1450,
    endFreq: 980,
    q: 2.2,
    gain: 0.048,
  });

  [0, 1].forEach((layer) => {
    const osc = ac.createOscillator();
    osc.type = layer === 0 ? "sawtooth" : "triangle";
    const mult = layer === 0 ? 1 : 0.5;
    osc.frequency.setValueAtTime(54 * mult, t);
    osc.frequency.exponentialRampToValueAtTime(148 * mult, t + 1.15);
    osc.frequency.exponentialRampToValueAtTime(92 * mult, t + 1.32); // upshift drop
    osc.frequency.exponentialRampToValueAtTime(138 * mult, t + 2.45);
    osc.frequency.exponentialRampToValueAtTime(84 * mult, t + 3.2);

    const flt = ac.createBiquadFilter();
    flt.type = "lowpass";
    flt.frequency.setValueAtTime(210, t);
    flt.frequency.linearRampToValueAtTime(640, t + 1.15);
    flt.frequency.linearRampToValueAtTime(340, t + 3.2);

    const g = ac.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(layer === 0 ? 0.11 : 0.08, t + 0.38);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 3.25);

    osc.connect(flt);
    flt.connect(g);
    g.connect(sfxBus);
    osc.start(t);
    osc.stop(t + 3.3);
  });
}

export function playMissionComplete() {
  const ac = canPlay(true);
  if (!ac) return;
  // Warm victory chord fanfare with sustained shimmer tail
  [261.63, 329.63, 392.0, 523.25, 659.25].forEach((f, i) => {
    scheduleTone(ac, sfxBus, {
      type: "triangle",
      freq: f,
      delay: i * 0.105,
      attack: 0.014,
      dur: 1.35,
      gain: i === 4 ? 0.072 : 0.062,
      filterFreq: 2200,
    });
  });
  [523.25, 659.25, 783.99].forEach((f) => {
    scheduleTone(ac, sfxBus, {
      type: "sine",
      freq: f,
      delay: 0.45,
      attack: 0.18,
      dur: 1.65,
      gain: 0.028,
    });
  });
}

export function playJump() {
  const ac = canPlay(true);
  if (!ac) return;
  scheduleTone(ac, sfxBus, {
    type: "sine",
    freq: 145,
    endFreq: 310,
    attack: 0.006,
    dur: 0.13,
    gain: 0.055,
  });
  scheduleNoise(ac, sfxBus, {
    buffer: sharedPinkBuf || sharedNoiseBuf,
    offset: Math.random() * 1.1,
    dur: 0.11,
    attack: 0.01,
    filterType: "bandpass",
    freq: 780,
    endFreq: 1300,
    q: 1.0,
    gain: 0.026,
  });
}

export function playConfrontation() {
  const ac = canPlay(true);
  if (!ac) return;
  // Non-graphic cartoon/tactical scuffle thuds + bass drop
  [0, 0.34, 0.68, 1.08, 1.48].forEach((offset, i) => {
    scheduleTone(ac, sfxBus, {
      type: i % 2 === 0 ? "triangle" : "sawtooth",
      freq: 192 - (i % 2) * 34,
      endFreq: 46,
      delay: offset,
      attack: 0.005,
      dur: 0.21,
      gain: 0.13,
      filterFreq: 480,
    });
    scheduleNoise(ac, sfxBus, {
      offset: Math.random() * 1.0,
      dur: 0.075,
      delay: offset,
      filterType: "bandpass",
      freq: 620 + (i % 2) * 280,
      q: 1.3,
      gain: 0.065,
    });
  });
}

// ── Elevator Motion Hum, Door Slide, Brake Stop & Indoor/Outdoor Ambience ──
let _elvOsc = null;
let _elvGain = null;
export function setElevatorMotorSound(active, speedNorm = 0.0) {
  const ac = ensureCtx(false);
  if (!ac || !sfxBus || muted || sfxMuted || ac.state !== "running") return;
  if (!_elvOsc) {
    _elvOsc = ac.createOscillator();
    _elvOsc.type = "triangle";
    _elvOsc.frequency.value = 54;
    const flt = ac.createBiquadFilter();
    flt.type = "lowpass";
    flt.frequency.value = 170;
    _elvGain = ac.createGain();
    _elvGain.gain.value = 0.0;
    _elvOsc.connect(flt);
    flt.connect(_elvGain);
    _elvGain.connect(sfxBus);
    _elvOsc.start();
  }
  const t = ac.currentTime;
  const spd = Math.max(0, Math.min(1, speedNorm));
  _elvOsc.frequency.setTargetAtTime(50 + spd * 36, t, 0.08);
  _elvGain.gain.setTargetAtTime(active ? 0.028 + spd * 0.042 : 0.0, t, 0.12);
}

export function playElevatorBrakeStop() {
  const ac = canPlay(true);
  if (!ac) return;
  scheduleNoise(ac, sfxBus, { dur: 0.20, filterType: "bandpass", freq: 260, endFreq: 88, q: 1.4, gain: 0.13 });
  scheduleTone(ac, sfxBus, { type: "sine", freq: 108, endFreq: 48, dur: 0.24, gain: 0.13 });
}

let _windGain = null;
let _windFilter = null;
export function setEnvironmentAmbience(zone = "indoor") {
  const ac = ensureCtx(false);
  if (!ac || !masterGain || ac.state !== "running") return;
  if (!_windGain && sharedPinkBuf) {
    const src = ac.createBufferSource();
    src.buffer = sharedPinkBuf;
    src.loop = true;
    _windFilter = ac.createBiquadFilter();
    _windFilter.type = "bandpass";
    _windFilter.frequency.value = 380;
    _windFilter.Q.value = 0.55;
    _windGain = ac.createGain();
    _windGain.gain.value = 0.0;
    src.connect(_windFilter);
    _windFilter.connect(_windGain);
    _windGain.connect(masterGain);
    src.start();
  }
  if (_windGain) {
    const t = ac.currentTime;
    const outdoor = zone === "rooftop" || zone === "exterior";
    const tgt = (muted || musicMuted) ? 0.0 : outdoor ? 0.048 : 0.0;
    _windGain.gain.setTargetAtTime(tgt, t, 0.65);
    if (_windFilter) _windFilter.frequency.setTargetAtTime(zone === "rooftop" ? 480 : 300, t, 0.8);
  }
}
