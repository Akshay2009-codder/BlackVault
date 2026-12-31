// Centralized Game State, Settings, Scoring/Rank & Save/Continue Persistence

import { SAVE_KEY, SETTINGS_KEY, TOTAL_DATA_COUNT, SCORE_VALUES } from "./constants.js";

export const BEST_KEY = "bv_heist_best_v1";

const DEFAULT_SETTINGS = {
  masterVolume: 0.85,
  musicVolume: 0.55,
  sfxVolume: 0.85,
  voiceVolume: 0.70,
  musicEnabled: true,
  sfxEnabled: true,
  voiceEnabled: false,
  mouseSensitivity: 1.0,
  pointerLockEnabled: false,
  quality: "balanced", // high | balanced | performance
};

const RANK_ORDER = { C: 1, B: 2, A: 3, S: 4 };

export function detectDefaultQuality() {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return "balanced";
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "") : "";
    if (/intel.*(uhd|hd graphics|iris)/i.test(renderer) || /swiftshader|llvmpipe|software/i.test(renderer)) {
      return "balanced";
    }
    if (/rtx|radeon rx|apple m[1-9]/i.test(renderer)) return "high";
    return "balanced";
  } catch {
    return "balanced";
  }
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const base = { ...DEFAULT_SETTINGS, quality: detectDefaultQuality() };
    return raw ? { ...base, ...JSON.parse(raw) } : base;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function loadBestRecord() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      bestScore: Math.max(0, Number(parsed.bestScore) || 0),
      bestRank: RANK_ORDER[parsed.bestRank] ? parsed.bestRank : "C",
      bestTimeSec: Number.isFinite(Number(parsed.bestTimeSec)) ? Number(parsed.bestTimeSec) : null,
      clears: Math.max(0, Number(parsed.clears) || 0),
    };
  } catch {
    return null;
  }
}

export function saveBestRecord(summary) {
  try {
    const prev = loadBestRecord();
    const curScore = Math.max(0, Number(summary?.score) || 0);
    const curRank = RANK_ORDER[summary?.rank] ? summary.rank : "C";
    const curTime = Number.isFinite(Number(summary?.timeSec)) ? Number(summary.timeSec) : null;
    const next = {
      bestScore: Math.max(prev?.bestScore ?? 0, curScore),
      bestRank: (RANK_ORDER[curRank] > (RANK_ORDER[prev?.bestRank] ?? 0)) ? curRank : (prev?.bestRank || curRank),
      bestTimeSec: prev?.bestTimeSec == null
        ? curTime
        : (curTime == null ? prev.bestTimeSec : Math.min(prev.bestTimeSec, curTime)),
      clears: (prev?.clears ?? 0) + 1,
    };
    localStorage.setItem(BEST_KEY, JSON.stringify(next));
    return next;
  } catch {
    return loadBestRecord();
  }
}

export function loadSaveData() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function hasMeaningfulSave(save) {
  if (!save || typeof save !== "object") return false;
  const f = Number(save.currentFloor);
  const validFloor = Number.isInteger(f) && f >= 0 && f <= 4;
  if (!validFloor) return false;
  return (
    (Array.isArray(save.collectedIds) && save.collectedIds.length > 0) ||
    (Array.isArray(save.completedChallenges) && save.completedChallenges.length > 0) ||
    f < 4
  );
}

export function clearSaveData() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

export function computeMissionRank(state) {
  const timeSec = Math.max(0, Number(state.elapsedMissionSec) || 0);
  const spotted = Math.max(0, Number(state.timesSpotted) || 0);
  const suspicious = Math.max(0, Number(state.timesSuspicious) || 0);
  const stars = Array.isArray(state.authStats)
    ? state.authStats.reduce((sum, a) => sum + (Number(a.stars) || 0), 0)
    : 0;
  const maxStars = 15;
  const ghostBonus = spotted === 0;

  let rank = "C";
  if (spotted === 0 && suspicious <= 3 && timeSec <= 420 && stars >= 10) rank = "S";
  else if (spotted <= 1 && timeSec <= 540 && stars >= 6) rank = "A";
  else if (spotted <= 3) rank = "B";

  // Floor-time speed bonus capped sensibly
  const speedBonus = Math.max(0, Math.round((600 - timeSec) * 3));
  const baseScore = Number(state.score) || 0;
  const totalScore = Math.max(0, baseScore + speedBonus + (ghostBonus ? 1200 : 0));

  return {
    rank,
    score: totalScore,
    stars,
    maxStars,
    ghostBonus,
    timeSec,
    detections: spotted,
    suspicious,
  };
}

export function awardScore(state, delta) {
  state.score = Math.max(0, (Number(state.score) || 0) + Math.round(delta));
  const info = computeMissionRank(state);
  state.stealthRank = info.rank;
  state.missionRank = info.rank;
  state.ghostBonus = info.ghostBonus;
  return state.score;
}

export function recordFloorClear(state, floorId, elapsedSec) {
  if (!state.floorClearTimes) state.floorClearTimes = {};
  state.floorClearTimes[floorId] = Math.round(elapsedSec * 10) / 10;
  if (!state.floorSpottedFlag) {
    awardScore(state, SCORE_VALUES.ghostFloorBonus);
  }
  state.floorSpottedFlag = false;
}

export function createInitialState() {
  return {
    mode: "menu", // menu | cutscene | playing | ide | elevator | escape | confrontation | failed | victory | paused
    currentFloor: 4, // Start at TOP Floor (04) -> 03 -> 02 -> 01 -> Ground Escape (0)
    highestUnlockedFloor: 4,
    collectedIds: new Set(),
    playerCollectedIds: new Set(), // Player must personally collect >= 1 node per floor!
    completedChallenges: new Set(),
    authStats: [], // { challengeId, passed, attemptsUsed, timeRemaining, stars }
    securityStatus: "NORMAL", // NORMAL | SUSPICIOUS | ALERT
    detectionMeter: 0, // 0..100
    alertGraceTimer: 0,
    isCrouching: false,
    isHidden: false,
    isRunning: false,
    isJumping: false,
    isInteracting: false,
    noiseRadius: 0, // live footstep/action noise pulse radius (meters) for radar & HUD
    stamina: 100, // 0..100 sprint stamina
    exhausted: false,
    empMaxCharges: 2, // real 2-charge Tactical EMP Buffer (100 = 2, 50 = 1, 0 = caught)
    empCharges: 2,
    health: 100,
    missionStartTime: performance.now(),
    floorStartSec: 0,
    elapsedMissionSec: 0,
    timesSpotted: 0,
    timesSuspicious: 0,
    floorSpottedFlag: false,
    score: 0,
    // Keep both missionRank (ui_craft contract) and stealthRank in sync
    missionRank: "S",
    stealthRank: "S",
    threatAngleRad: null,
    promptScreenPos: null,
    ghostBonus: true,
    floorClearTimes: {},
    activePrompt: null,
    settings: loadSettings(),
    bestRecord: loadBestRecord(),
    totalDataTarget: TOTAL_DATA_COUNT,
    lastFailReason: "",
    escapePhase: "none", // none | running | boarding | driving | done
    floorStartSnapshot: null,
  };
}

/** Snapshot mission metrics on entering a floor so Retry/Restart cannot farm score or lock out Ghost Bonus. */
export function captureFloorSnapshot(state) {
  return {
    collectedIds: [...state.collectedIds],
    playerCollectedIds: [...state.playerCollectedIds],
    completedChallenges: [...state.completedChallenges],
    authStats: state.authStats.map((a) => ({ ...a })),
    elapsedMissionSec: state.elapsedMissionSec,
    timesSpotted: state.timesSpotted,
    timesSuspicious: state.timesSuspicious,
    score: state.score,
    floorClearTimes: { ...state.floorClearTimes },
    empCharges: state.empMaxCharges || 2,
  };
}

export function restoreFloorSnapshot(state, snap) {
  if (!snap) return;
  state.collectedIds = new Set(snap.collectedIds);
  state.playerCollectedIds = new Set(snap.playerCollectedIds);
  state.completedChallenges = new Set(snap.completedChallenges);
  state.authStats = snap.authStats.map((a) => ({ ...a }));
  state.elapsedMissionSec = snap.elapsedMissionSec;
  state.timesSpotted = snap.timesSpotted;
  state.timesSuspicious = snap.timesSuspicious;
  state.score = snap.score;
  state.floorClearTimes = { ...snap.floorClearTimes };
  state.empCharges = snap.empCharges ?? 2;
  state.health = Math.round((state.empCharges / (state.empMaxCharges || 2)) * 100);
  state.stamina = 100;
  state.exhausted = false;
  state.floorSpottedFlag = false;
  const info = computeMissionRank(state);
  state.stealthRank = info.rank;
  state.missionRank = info.rank;
  state.ghostBonus = info.ghostBonus;
}

export function persistProgress(state) {
  try {
    const data = {
      currentFloor: state.currentFloor,
      highestUnlockedFloor: state.highestUnlockedFloor,
      collectedIds: [...state.collectedIds],
      playerCollectedIds: [...(state.playerCollectedIds || [])],
      completedChallenges: [...state.completedChallenges],
      authStats: state.authStats,
      elapsedMissionSec: state.elapsedMissionSec,
      timesSpotted: state.timesSpotted,
      timesSuspicious: state.timesSuspicious || 0,
      score: state.score || 0,
      floorClearTimes: state.floorClearTimes || {},
      empCharges: state.empCharges ?? 2,
      escapePhase: state.mode === "escape" ? "running" : "none",
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function hydrateFromSave(state, save) {
  if (!save) return false;
  const rawFloor = save.currentFloor;
  const parsedFloor = (rawFloor === 0 || rawFloor === "0") ? 0 : Number(rawFloor);
  state.currentFloor = Number.isInteger(parsedFloor) && parsedFloor >= 0 && parsedFloor <= 4 ? parsedFloor : 4;
  const rawHi = save.highestUnlockedFloor;
  const parsedHi = Number(rawHi);
  state.highestUnlockedFloor = Number.isInteger(parsedHi) && parsedHi >= 1 && parsedHi <= 4 ? parsedHi : 4;
  state.collectedIds = new Set(Array.isArray(save.collectedIds) ? save.collectedIds : []);
  state.playerCollectedIds = new Set(Array.isArray(save.playerCollectedIds) ? save.playerCollectedIds : []);
  state.completedChallenges = new Set(Array.isArray(save.completedChallenges) ? save.completedChallenges : []);
  state.authStats = Array.isArray(save.authStats) ? save.authStats : [];
  state.elapsedMissionSec = Number(save.elapsedMissionSec) || 0;
  state.timesSpotted = Number(save.timesSpotted) || 0;
  state.timesSuspicious = Number(save.timesSuspicious) || 0;
  state.score = Number(save.score) || 0;
  state.floorClearTimes = save.floorClearTimes && typeof save.floorClearTimes === "object" ? { ...save.floorClearTimes } : {};
  state.empCharges = Number.isFinite(Number(save.empCharges))
    ? Math.max(1, Math.min(state.empMaxCharges || 2, Math.round(Number(save.empCharges))))
    : (state.empMaxCharges || 2);
  state.health = Math.round((state.empCharges / (state.empMaxCharges || 2)) * 100);
  state.bestRecord = loadBestRecord();
  const info = computeMissionRank(state);
  state.stealthRank = info.rank;
  state.missionRank = info.rank;
  state.ghostBonus = info.ghostBonus;
  return true;
}
