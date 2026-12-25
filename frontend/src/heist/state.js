// Centralized Game State, Settings & Save/Continue Persistence

import { SAVE_KEY, SETTINGS_KEY, TOTAL_DATA_COUNT } from "./constants.js";

const DEFAULT_SETTINGS = {
  masterVolume: 0.85,
  musicEnabled: true,
  voiceEnabled: true,
  mouseSensitivity: 1.0,
  quality: "high", // high | balanced | performance
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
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

export function loadSaveData() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearSaveData() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

export function createInitialState() {
  return {
    mode: "menu", // menu | cutscene | playing | ide | elevator | escape | failed | victory | paused
    currentFloor: 4, // Start at TOP Floor (04) -> 03 -> 02 -> 01 -> Ground Escape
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
    isInteracting: false,
    missionStartTime: performance.now(),
    elapsedMissionSec: 0,
    timesSpotted: 0,
    activePrompt: null,
    settings: loadSettings(),
    totalDataTarget: TOTAL_DATA_COUNT,
    lastFailReason: "",
    escapePhase: "none", // none | running | boarding | driving | done
    health: 100,
  };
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
      escapePhase: state.mode === "escape" ? "running" : "none",
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function hydrateFromSave(state, save) {
  if (!save) return false;
  state.currentFloor = Math.max(0, Math.min(4, Number(save.currentFloor) || 4));
  state.highestUnlockedFloor = Math.max(1, Math.min(4, Number(save.highestUnlockedFloor) || 4));
  state.collectedIds = new Set(Array.isArray(save.collectedIds) ? save.collectedIds : []);
  state.playerCollectedIds = new Set(Array.isArray(save.playerCollectedIds) ? save.playerCollectedIds : []);
  state.completedChallenges = new Set(Array.isArray(save.completedChallenges) ? save.completedChallenges : []);
  state.authStats = Array.isArray(save.authStats) ? save.authStats : [];
  state.elapsedMissionSec = Number(save.elapsedMissionSec) || 0;
  state.timesSpotted = Number(save.timesSpotted) || 0;
  return true;
}
