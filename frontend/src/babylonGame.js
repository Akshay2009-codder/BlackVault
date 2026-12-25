// BlackVault — Babylon.js 9 Edition (Modern AI Research HQ)
// Clean zero-grain PBR surfaces, smooth velocity/animation-blended Voxel Sukuna,
// rich architectural office props, static world-matrix freezing for smooth FPS,
// and a clear, structured Monaco Python problem-solving interface.

import { initAmbient, setRoomAmbient, playFootstepSFX, playDoorSlideSFX, playUISFX } from "./ambient.js";
import { createHallBreachSequence } from "./babylonHallSequence.js";
import { initGuardVoice, onPuzzlePassed, onPuzzleFailed } from "./guardVoice.js";
import { triggerFinale } from "./finale.js";
import { updateTimerRing, maybeShowAchievement } from "./hud.js";
import { ICON_STAR_FILLED, starSvgs } from "./icons.js";
import { buildBlackVaultExterior, sampleBuildingIntro } from "./babylonExterior.js";
import { buildFloorRoomSuites, updateRoomAnimations, getRoomLabelAt, makeFloorBiomeMaterial, makeWallBiomeMaterial } from "./babylonRooms.js";
import { synthPBRPack, applyBabylonPBR, attachFresnelRim, enableSubsurfaceScattering, createPlanarMirror, createHalfResSSAO, bvLoadAssetContainerAsync, bvImportMeshAsync, getBabylonVersionLabel } from "./pbrSynth.js";
import { applyFilmicColorGrading } from "./worldEngine.js";
import { applyBiomeHDRI, createCascadedDirectionalShadows } from "./lightingEngine.js";
import {
  createStudioEnvironment,
  makeLightShaftMaterial,
  makeMenuBoardTexture,
  makeRunnerTexture,
  makeContactShadowTexture,
  buildBotanicalPlanter,
  buildWalkwayPlinth,
  buildArcFloorLamp,
  buildCeilingBaffles,
  buildLightShafts,
  buildAtriumBranding,
  buildGalleryLight,
  buildAtriumMezzanine,
  buildSpawnMedallion,
  buildCableTray,
  buildPastryCloche,
  buildEspressoSteam,
  buildTableProps,
  buildFocusPod,
  buildAtriumChandelier,
  buildArchitecturalSkirting,
  buildEspressoBacksplash,
  makeCityWindowTexture,
  buildEntranceFeatureWall,
  buildWindowCurtainWall,
  buildGlassWhiteboard,
  buildFloorTree,
  buildWallSconce,
  buildWaterStation,
  buildPrinterCredenza,
  buildCeilingLightGrid,
  buildAtriumSkylight,
  buildMezzanineBridge,
  buildFeatureStaircase,
  buildSectorPortalArch,
  buildVaultCathedral,
  buildClusteringAmphitheater,
  buildTelemetryWall,
  mergeStaticMeshesByMaterial,
} from "./officeHQ.js";

const B = window.BABYLON;
const canvas = document.getElementById("scene");

// ── 5-Floor Vertical Tower Blueprint ──────────────────────────────────────
const TOWER_W = 28;
const TOWER_Z0 = -8;
const TOWER_Z1 = 30;
const LIFT_Z = 22.8;
const FLOOR_H = 8.4;
const FLOOR_Y = (floorNum) => (floorNum - 1) * FLOOR_H;

const ROOMS = [
  { key: "classification", floor: 1, code: "1F", label: "1F — Classification Lab", short: "1F CLASS", h: 8.4,  color: "#FFD400" },
  { key: "regression",     floor: 2, code: "2F", label: "2F — Regression Lab",     short: "2F REGR",  h: 8.4,  color: "#F59E0B" },
  { key: "clustering",     floor: 3, code: "3F", label: "3F — Clustering Hub",     short: "3F CLUST", h: 8.4,  color: "#38BDF8" },
  { key: "anomaly",        floor: 4, code: "4F", label: "4F — Anomaly Wing",       short: "4F ANOM",  h: 8.4,  color: "#F43F5E" },
  { key: "mystery",        floor: 5, code: "5F", label: "5F — The Vault",          short: "5F VAULT", h: 11.6, color: "#A855F7" },
];

// ── Game State ────────────────────────────────────────────────────────────
const state = {
  activeIdx: 0,
  currentFloor: 1,
  maxUnlockedFloor: 1,
  cleared: [],
  stars: {},
  times: {},
  xp: 0,
  intelByFloor: { 1: new Set(), 2: new Set(), 3: new Set(), 4: new Set(), 5: new Set() },
  gpuOverclocked: false,
  hintsUnlocked: {},
  cameraMode: "third-person",
  camDist: 4.1,
  isPaused: false,
  isTerminalOpen: false,
  isLiftOpen: false,
  isLiftTraveling: false,
  lockoutUntil: 0,
  maxZ: TOWER_Z1 - 1.15,
  yaw: 0,        // 0 = facing +Z straight into the floor
  pitch: 0.18,
  pos: new B.Vector3(0, 0, -2.8),
  velX: 0,
  velZ: 0,
  velY: 0,
  grounded: true,
  coyoteTimer: 0,
  jumpBufferTimer: 0,
  landTimer: 0,
  interactTimer: 0,
  waveTimer: 0,
  caffeineBoostTimer: 0,
  isSeated: false,
  activeSeat: null,
  seatReturnPos: null,
  victoryTimer: 0,
  doorFocusTimer: 0,
  doorFocusTarget: null,
  introActive: false,
  introU: 0,
  introDuration: 10.2,
  introElapsed: 0,
  landingDip: 0,
  landingDipVel: 0,
  camRoll: 0,
  prevYaw: 0,
  shakeTimer: 0,
  fovKick: 0,
  breachPhase: "jali_locked",
  backendOnline: false,
};
const activeShockwaves = [];
let hallBreach = null;

const moveKeys = { f: false, b: false, l: false, r: false, shift: false };
const doors = {};
let doorList = [];
const floorRoots = {};
const floorMirrors = {};
const collidersByFloor = { 1: [], 2: [], 3: [], 4: [], 5: [] };
let currentBuildFloor = 1;
const animSpinners = [];
const customRoomAnims = [];
const officeInteractables = []; // Tagged with .floor (1..5)
const shadowCastersStatic = new Set();
const matCache = new Map();
let sharedSoftTex = null;
let espressoSteamPS = null;
let dustBurstTimer = 0;
let lastPromptKey = "";
let objectiveDiamond = null;
let objectiveBaseY = 3.1;
let activeFloorPad = null;
let contactShadow = null;
let landingRing = null;
let landingRingLife = 0;

function addCollider(minX, maxX, minZ, maxZ) {
  (collidersByFloor[currentBuildFloor] || (collidersByFloor[currentBuildFloor] = [])).push({ minX, maxX, minZ, maxZ });
}

// Smooth axis-separated circle-vs-AABB sliding collision scoped to the active floor
function resolveColliders(curX, curZ, nextX, nextZ, r = 0.44) {
  const minBoundX = -TOWER_W / 2 + 1.05 + r;
  const maxBoundX =  TOWER_W / 2 - 1.05 - r;
  const minBoundZ = TOWER_Z0 + 1.15 + r;
  const maxBoundZ = TOWER_Z1 - 1.05 - r;
  const cols = collidersByFloor[state.currentFloor] || [];
  const room = ROOMS[state.currentFloor - 1];
  const liftDoor = room ? doors[room.key] : null;
  const liftBlocked = (px, pz) => liftDoor && !liftDoor.isOpen && Math.abs(px) < 2.65 && pz + r > LIFT_Z - 0.32 && pz - r < LIFT_Z + 0.32;

  let rx = Math.max(minBoundX, Math.min(maxBoundX, nextX));
  let rz = curZ;
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i];
    if (rx + r > c.minX && rx - r < c.maxX && rz + r > c.minZ && rz - r < c.maxZ) {
      if (curX <= c.minX) rx = c.minX - r;
      else if (curX >= c.maxX) rx = c.maxX + r;
      else rx = Math.abs(curX - c.minX) < Math.abs(curX - c.maxX) ? c.minX - r : c.maxX + r;
    }
  }
  if (liftBlocked(rx, rz)) rx = curX;

  rz = Math.max(minBoundZ, Math.min(maxBoundZ, nextZ));
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i];
    if (rx + r > c.minX && rx - r < c.maxX && rz + r > c.minZ && rz - r < c.maxZ) {
      if (curZ <= c.minZ) rz = c.minZ - r;
      else if (curZ >= c.maxZ) rz = c.maxZ + r;
      else rz = Math.abs(curZ - c.minZ) < Math.abs(curZ - c.maxZ) ? c.minZ - r : c.maxZ + r;
    }
  }
  if (liftBlocked(rx, rz)) rz = curZ;

  return { x: rx, z: rz };
}

// Player / PBR Animated Among Us GLB Crewmate Animation State
let playerRoot = null;
let charLeanPivot = null;
let auAnims = {};
let auCurrentAnim = null;
let auWeights = {};
let auAnimPhase = 0;
let activeAnimKey = "idle";
let walkStepTimer = 0;

// IDE state
let monacoEditor = null;
let monacoReady = false;
let activeDoorKey = null;
let timerInterval = null;
let timeRemaining = 600;
let attemptsRemaining = 3;
const drafts = {};

const bootStartMs = performance.now();
let bootTargetPct = 8;
let bootDisplayPct = 0;
let bootCtrl = null;

const BOOT_STAGE_LABELS = [
  "SECTOR 01 · ENGINE",
  "SECTOR 01 · LIGHTING",
  "SECTOR 01 · ARCHITECTURE",
  "SECTOR 01 · CREWMATE",
  "SECTOR 01 · READY",
];

function setBoot(pct, label, stageIdx = null) {
  bootTargetPct = Math.max(bootTargetPct, Math.min(100, pct));
  const status = document.getElementById("boot-status");
  if (status && label) status.textContent = label;
  if (stageIdx !== null) {
    const sl = document.getElementById("boot-stage-label");
    if (sl && BOOT_STAGE_LABELS[stageIdx]) sl.textContent = BOOT_STAGE_LABELS[stageIdx];
  }
}

function initInteractiveBoot() {
  const overlay = document.getElementById("boot-overlay");
  const bg = document.getElementById("boot-bg");
  const bar = document.getElementById("boot-bar");
  const pctEl = document.getElementById("boot-pct");
  const elapsedEl = document.getElementById("boot-elapsed");
  const tipBtn = document.getElementById("boot-tip-btn");
  const tipTag = document.getElementById("boot-tip-tag");
  const tipText = document.getElementById("boot-tip-text");

  const tips = [
    "Press E near the Espresso Bar for +18% sprint speed.",
    "Press E by any command chair or lounge sofa to sit down.",
    "Press V anytime to switch between 3rd-person and 1st-person.",
    "Write real Python in Monaco — Ctrl+Enter runs and unlocks doors.",
  ];
  let tipIdx = 0;
  const cycleTip = () => {
    tipIdx = (tipIdx + 1) % tips.length;
    if (tipTag) tipTag.textContent = `0${tipIdx + 1} / 0${tips.length}`;
    if (tipText) tipText.textContent = tips[tipIdx];
  };
  tipBtn?.addEventListener("click", cycleTip);

  let rafId = 0;
  let running = true;
  let lastTs = performance.now();

  // Lightweight GPU-only cursor parallax on hero backdrop (zero 2D canvas cost!)
  const onMove = (e) => {
    if (!bg) return;
    const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * -18;
    const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * -12;
    bg.style.transform = `translate3d(${nx.toFixed(1)}px, ${ny.toFixed(1)}px, 0)`;
  };
  const onKey = (e) => {
    if (running && (e.code === "ArrowRight" || e.code === "Space")) cycleTip();
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("keydown", onKey);

  const tick = (now) => {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastTs) * 0.001);
    lastTs = now;
    const ease = 1 - Math.exp(-12.0 * dt);
    bootDisplayPct += (bootTargetPct - bootDisplayPct) * ease;
    if (bootTargetPct === 100 && bootDisplayPct > 99.4) bootDisplayPct = 100;

    if (bar) bar.style.transform = `scaleX(${(bootDisplayPct / 100).toFixed(4)})`;
    if (pctEl) pctEl.textContent = String(Math.round(bootDisplayPct)).padStart(2, "0");
    if (elapsedEl) elapsedEl.textContent = `${((now - bootStartMs) * 0.001).toFixed(1)}s`;
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);

  return {
    finish() {
      setBoot(100, "Entering BlackVault HQ", 4);
      bootDisplayPct = 100;
      if (bar) bar.style.transform = "scaleX(1)";
      if (pctEl) pctEl.textContent = "100";
      if (elapsedEl) elapsedEl.textContent = `${((performance.now() - bootStartMs) * 0.001).toFixed(1)}s`;
      overlay?.classList.add("boot-done");
      setTimeout(() => {
        running = false;
        cancelAnimationFrame(rafId);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("keydown", onKey);
        tipBtn?.removeEventListener("click", cycleTip);
        overlay?.classList.add("boot-gone");
      }, 680);
    },
  };
}

// ── Clean Procedural Office & Material Textures (No Film Grain) ───────────
function makeFloorTexture(scene) {
  const tex = new B.DynamicTexture("floorTex", { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext();
  // Clean lifted architectural slate terrazzo (readable in every room)
  ctx.fillStyle = "#3E4753";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 1 + Math.random() * 2.5;
    const r = Math.random();
    ctx.fillStyle = r < 0.45 ? "rgba(255,255,255,0.06)" : "rgba(18,24,32,0.10)";
    ctx.fillRect(x, y, s, s);
  }
  ctx.strokeStyle = "rgba(20, 26, 34, 0.45)";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 508);
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(256, 0); ctx.lineTo(256, 512);
  ctx.moveTo(0, 256); ctx.lineTo(512, 256);
  ctx.stroke();
  tex.uScale = 7;
  tex.vScale = 44;
  tex.update();
  return tex;
}

function makeWoodTexture(scene) {
  const tex = new B.DynamicTexture("woodTex", { width: 1024, height: 512 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#5B3924";
  ctx.fillRect(0, 0, 1024, 512);
  for (let y = 0; y < 512; y += 4) {
    const s = Math.sin(y * 0.08) * 11 + (Math.random() - 0.5) * 6;
    ctx.fillStyle = `rgb(${(92 + s) | 0},${(58 + s * 0.65) | 0},${(36 + s * 0.45) | 0})`;
    ctx.fillRect(0, y, 1024, 4);
  }
  ctx.fillStyle = "rgba(22, 12, 6, 0.52)";
  for (let x = 0; x < 1024; x += 64) ctx.fillRect(x, 0, 5, 512);
  tex.uScale = 6;
  tex.vScale = 1;
  tex.anisotropicFilteringLevel = 8;
  tex.update();
  return tex;
}

function makeWoodBumpTexture(scene) {
  const tex = new B.DynamicTexture("woodBump", { width: 512, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#B0B0B0";
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = "#3A3A3A";
  for (let x = 0; x < 512; x += 32) ctx.fillRect(x, 0, 3, 256);
  tex.uScale = 6;
  tex.vScale = 1;
  tex.anisotropicFilteringLevel = 8;
  tex.update();
  return tex;
}

function makeWallPanelTexture(scene) {
  const tex = new B.DynamicTexture("wallPanel", { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#E4DFD5";
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = "rgba(28, 25, 22, 0.14)";
  ctx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(0, 256); ctx.lineTo(512, 256); ctx.stroke();
  // Subtle recessed horizontal architectural reveal shadow line
  ctx.fillStyle = "rgba(28, 25, 22, 0.06)";
  ctx.fillRect(0, 256, 512, 4);
  tex.uScale = 8;
  tex.vScale = 2;
  tex.update();
  return tex;
}

function makeRugTexture(scene) {
  const tex = new B.DynamicTexture("rugTex", { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#D4DCE5";
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? "rgba(15, 92, 86, 0.06)" : "rgba(255,255,255,0.12)";
    ctx.fillRect(0, y, 256, 3);
  }
  ctx.strokeStyle = "rgba(15, 92, 86, 0.45)";
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 232, 232);
  tex.update();
  return tex;
}

function makeCautionTexture(scene) {
  const tex = new B.DynamicTexture("cautionTex", { width: 256, height: 64 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#18202B";
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = "#D4A84F";
  for (let x = -64; x < 320; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 64); ctx.lineTo(x + 20, 64); ctx.lineTo(x + 52, 0); ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  tex.uScale = 2;
  tex.update();
  return tex;
}

function makeServerRackTexture(scene, accent = "#14B8A6") {
  const tex = new B.DynamicTexture("rack_" + accent, { width: 256, height: 512 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#101720";
  ctx.fillRect(0, 0, 256, 512);
  const colors = [accent, "#2DD4BF", "#FBBF24", "#38BDF8", "#34D399"];
  for (let y = 14; y < 500; y += 22) {
    ctx.fillStyle = "#182330";
    ctx.fillRect(14, y, 228, 16);
    for (let x = 22; x < 170; x += 14) {
      if (Math.random() > 0.32) {
        ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
        ctx.fillRect(x, y + 5, 7, 5);
      }
    }
    ctx.fillStyle = "#29384B";
    ctx.fillRect(184, y + 4, 48, 8);
  }
  tex.update();
  return tex;
}

function makeWallArtTexture(scene, variant = 0) {
  const tex = new B.DynamicTexture("art_" + variant, { width: 256, height: 320 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = variant === 0 ? "#101822" : "#F3F5F8";
  ctx.fillRect(0, 0, 256, 320);
  if (variant === 0) {
    ctx.fillStyle = "#14B8A6";
    ctx.beginPath(); ctx.arc(128, 145, 76, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(52, 222, 152, 18);
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(52, 198, 92, 10);
  } else {
    ctx.fillStyle = "#0F5C56";
    ctx.fillRect(28, 36, 94, 156);
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(136, 96, 92, 188);
    ctx.fillStyle = "#D4A84F";
    ctx.beginPath(); ctx.arc(150, 74, 34, 0, Math.PI * 2); ctx.fill();
  }
  tex.update();
  return tex;
}

function makeChartScreenTexture(scene, kind, accent) {
  const tex = new B.DynamicTexture("chart_" + kind, { width: 512, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#0A1119";
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  for (let x = 0; x < 512; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
  for (let y = 0; y < 256; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }

  ctx.fillStyle = accent;
  ctx.font = "bold 18px 'JetBrains Mono', monospace";
  ctx.fillText(`BLACKVAULT // ${kind.toUpperCase()}`, 22, 32);

  if (kind === "bars" || kind === "code") {
    if (kind === "code") {
      const lines = ["import numpy as np", "import pandas as pd", "from sklearn.ensemble import RF", "", "X = clean_data(df)", "model.fit(X_train, y_train)", "score = f1_score(y_val, preds)", ">> STATUS: READY [0.94]"];
      lines.forEach((l, i) => {
        ctx.fillStyle = i === lines.length - 1 ? "#34D399" : i < 3 ? "#F59E0B" : "#E2E8F0";
        ctx.font = "15px 'JetBrains Mono', monospace";
        ctx.fillText(l, 26, 70 + i * 22);
      });
    } else {
      for (let i = 0; i < 18; i++) {
        const h = 36 + Math.abs(Math.sin(i * 0.7)) * 140;
        ctx.fillStyle = i % 3 === 0 ? "#F59E0B" : accent;
        ctx.fillRect(28 + i * 25, 224 - h, 16, h);
      }
    }
  } else if (kind === "curve") {
    ctx.strokeStyle = accent; ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 20; x < 490; x += 8) {
      const y = 135 - Math.sin(x * 0.018) * 58 - Math.cos(x * 0.008) * 24;
      if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = "#F59E0B"; ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 20; x < 490; x += 8) {
      const y = 140 + Math.cos(x * 0.014) * 44;
      if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (kind === "cluster") {
    [[130, 125, "#14B8A6"], [270, 95, "#38BDF8"], [375, 165, "#F59E0B"]].forEach(([cx, cy, col]) => {
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 56);
      g.addColorStop(0, col); g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, 56, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 14; i++) {
        ctx.fillStyle = "#F8FAFC";
        ctx.beginPath(); ctx.arc(cx + (Math.random() - 0.5) * 56, cy + (Math.random() - 0.5) * 48, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    });
  } else {
    const nodes = [[90, 95], [90, 180], [235, 70], [235, 140], [235, 205], [395, 110], [395, 175]];
    ctx.strokeStyle = "rgba(45,212,191,0.55)"; ctx.lineWidth = 2;
    nodes.forEach((a, i) => nodes.forEach((b, j) => {
      if (j > i && Math.abs(a[0] - b[0]) > 80 && Math.abs(a[0] - b[0]) < 200) {
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
    }));
    nodes.forEach(([x, y]) => {
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
    });
  }
  tex.update();
  return tex;
}

function makeDoorSignTexture(scene, code, title, accent) {
  const tex = new B.DynamicTexture("sign_" + code, { width: 512, height: 128 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#080D14"; ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent; ctx.lineWidth = 5; ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = accent; ctx.font = "bold 22px 'JetBrains Mono', monospace"; ctx.textAlign = "center";
  ctx.fillText(code, 256, 46);
  ctx.fillStyle = "#F8FAFC"; ctx.font = "bold 34px 'Archivo', sans-serif";
  ctx.fillText(title, 256, 94);
  tex.update();
  return tex;
}

function makeSoftParticleTexture(scene) {
  const tex = new B.DynamicTexture("moteTex", { width: 64, height: 64 }, scene, true);
  const ctx = tex.getContext();
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

// ── Aurora GLSL Sky Window Shader ─────────────────────────────────────────
function createAuroraShader(scene) {
  B.Effect.ShadersStore["bvAuroraVertexShader"] = `
    precision highp float;
    attribute vec3 position;
    attribute vec2 uv;
    uniform mat4 worldViewProjection;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = worldViewProjection * vec4(position, 1.0);
    }
  `;
  B.Effect.ShadersStore["bvAuroraFragmentShader"] = `
    precision highp float;
    uniform float uTime;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    float vnoise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0; float a = 0.5;
      mat2 rot = mat2(0.877, 0.479, -0.479, 0.877);
      for (int i = 0; i < 4; i++) {
        v += a * vnoise(p);
        p = rot * p * 2.02 + vec2(17.13, 23.47);
        a *= 0.5;
      }
      return v;
    }
    void main() {
      vec3 top = vec3(0.03, 0.08, 0.16);
      vec3 bot = vec3(0.07, 0.22, 0.30);
      vec3 col = mix(bot, top, vUv.y);
      float t = uTime * 0.16;
      float n1 = fbm(vec2(vUv.x * 5.2 + t * 0.5, vUv.y * 2.4 + sin(t) * 0.2));
      float n2 = fbm(vec2(vUv.x * 4.1 - t * 0.4, vUv.y * 2.1 + cos(t * 0.7) * 0.25));
      float r1 = exp(-abs(sin(vUv.y * 3.8 + n1 * 3.1 + t)) * 4.2) * smoothstep(0.24, 0.78, n1);
      float r2 = exp(-abs(sin(vUv.y * 3.2 + n2 * 3.4 - t * 0.8)) * 4.8) * smoothstep(0.28, 0.80, n2);
      col += vec3(0.08, 0.82, 0.74) * r1 * 0.62;
      col += vec3(0.32, 0.54, 1.0) * r2 * 0.42;
      vec2 grid = vUv * vec2(80.0, 40.0);
      vec2 id = floor(grid);
      vec2 f = fract(grid) - 0.5;
      float h = hash(id);
      if (h > 0.94) {
        float d = length(f);
        float tw = 0.6 + 0.4 * sin(uTime * 1.5 + h * 40.0);
        col += vec3(0.92, 0.96, 1.0) * exp(-d * d * 48.0) * tw * 0.85;
      }
      gl_FragColor = vec4(col, 1.0);
    }
  `;
  const mat = new B.ShaderMaterial("auroraMat", scene, { vertex: "bvAurora", fragment: "bvAurora" }, { attributes: ["position", "uv"], uniforms: ["worldViewProjection", "uTime"] });
  mat.backFaceCulling = false;
  mat.setFloat("uTime", 0);
  return mat;
}

// ── Clean Shared Material Library ─────────────────────────────────────────
function createMaterials(scene) {
  const mk = (name, hex, rough = 0.55, metal = 0.08, emissive = null, ePower = 0) => {
    const m = new B.PBRMaterial(name, scene);
    m.albedoColor = B.Color3.FromHexString(hex);
    m.roughness = rough;
    m.metallic = metal;
    if (emissive) m.emissiveColor = B.Color3.FromHexString(emissive).scale(ePower);
    return m;
  };
  const floor = new B.PBRMaterial("floorMat", scene);
  applyBabylonPBR(scene, floor, synthPBRPack("tileGrid", { size: 256, baseHex: "#C9C3B8", groutHex: "#5B544B", tiles: 4, groutWidth: 0.014, veins: true, roughness: 0.34, metallic: 0.14, normalStrength: 2.0, seed: 601 }), { uScale: 6, vScale: 8, normalLevel: 0.46, aoStrength: 0.80, aniso: 4 });

  const wallStone = new B.PBRMaterial("wallStone", scene);
  applyBabylonPBR(scene, wallStone, synthPBRPack("concrete", { size: 128, baseHex: "#DDD7CC", tiles: 2, roughness: 0.82, metallic: 0.02, normalStrength: 1.6, seed: 602 }), { uScale: 8, vScale: 2, normalLevel: 0.42, aoStrength: 0.72, aniso: 4 });

  const walnut = new B.PBRMaterial("walnut", scene);
  applyBabylonPBR(scene, walnut, synthPBRPack("walnut", { size: 128, baseHex: "#623C25", slats: 8, roughness: 0.52, metallic: 0.04, normalStrength: 2.2, seed: 603 }), { uScale: 6, vScale: 1, normalLevel: 0.48, aoStrength: 0.72, aniso: 4 });

  const rug = new B.PBRMaterial("rugMat", scene);
  applyBabylonPBR(scene, rug, synthPBRPack("fabric", { size: 256, baseHex: "#D4DCE5", normalStrength: 3.6, seed: 604 }), { uScale: 2, vScale: 2, normalLevel: 0.80 });

  const caution = new B.PBRMaterial("cautionMat", scene);
  caution.albedoTexture = makeCautionTexture(scene);
  caution.roughness = 0.62;
  caution.metallic = 0.14;

  const glass = new B.PBRMaterial("glassMat", scene);
  glass.albedoColor = B.Color3.FromHexString("#99F6E4");
  glass.alpha = 0.18;
  glass.roughness = 0.06;
  glass.metallic = 0.25;
  glass.backFaceCulling = false;
  attachFresnelRim(glass, "#5EEAD4", 3.0, 0.38);

  const codeTex = makeChartScreenTexture(scene, "code", "#14B8A6");
  const codeScr = new B.StandardMaterial("codeScrMat", scene);
  codeScr.diffuseTexture = codeTex;
  codeScr.emissiveTexture = codeTex;
  codeScr.emissiveColor = new B.Color3(0.82, 0.82, 0.82);

  return {
    floor, wallStone, walnut, rug, caution, glass, codeScr,
    obsidian:   mk("obsidian",   "#161E29", 0.34, 0.42),
    deskTop:    mk("deskTop",    "#222B38", 0.40, 0.22),
    oakLight:   mk("oakLight",   "#9E7551", 0.58, 0.04),
    steel:      mk("steel",      "#263242", 0.36, 0.72),
    chrome:     mk("chrome",     "#CBD5E1", 0.18, 0.90),
    brass:      mk("brass",      "#D4A84F", 0.24, 0.88),
    leather:    mk("leather",    "#8F4F2D", 0.60, 0.04),
    fabric:     mk("fabric",     "#394B5E", 0.88, 0.02),
    ceramic:    mk("ceramic",    "#E5E7EB", 0.30, 0.05),
    leafDark:   mk("leafDark",   "#1F543D", 0.72, 0.02),
    leafBright: mk("leafBright", "#358560", 0.68, 0.02),
    ceiling:    mk("ceiling",    "#222B38", 0.85, 0.04),
    panelLight: mk("panelLight", "#F8FAFC", 0.20, 0.0, "#E2F1F8", 0.85),
    glowTeal:   mk("glowTeal",   "#2DD4BF", 0.20, 0.3, "#14B8A6", 1.25),
    glowAmber:  mk("glowAmber",  "#FBBF24", 0.20, 0.3, "#F59E0B", 1.25),
  };
}

// Placeholder arrays filled during buildTower; real GLB models mount in parallel!
const pcSetupPlacements = [];
const plantPlacements = [];
const plantAnimEntries = []; // { floor, groups } for active-floor-only animation!

function queueGamingSetup(floor, x, z, rotY = 0, scale = 1.12, isTerminal = false) {
  pcSetupPlacements.push({ floor, x, z, rotY, scale, isTerminal });
  addCollider(x - 0.85, x + 0.85, z - 0.72, z + 0.72);
}

function queueIndoorPlant(floor, x, z, scale = 1.0) {
  plantPlacements.push({ floor, x, z, scale });
  addCollider(x - 0.45 * scale, x + 0.45 * scale, z - 0.45 * scale, z + 0.45 * scale);
}

// ── Real Office Furniture & Architecture Builders (powered by gaming_setup_opt.glb!) ──
function buildOfficeDeskCluster(scene, mats, x, z, rotY = 0) {
  // Replace blocky procedural desks with sleek real gaming_setup_opt.glb computer rig!
  queueGamingSetup(currentBuildFloor, x, z, rotY, 1.18, false);
}

function buildCoffeeBar(scene, mats, x, z) {
  const g = new B.TransformNode("coffeeBar", scene);
  g.position.set(x, 0, z);
  // Counter base + light stone countertop
  const cab = B.MeshBuilder.CreateBox("cbCab", { width: 1.0, height: 0.96, depth: 4.4 }, scene);
  cab.position.y = 0.48; cab.material = mats.walnut; cab.parent = g;
  const top = B.MeshBuilder.CreateBox("cbTop", { width: 1.16, height: 0.08, depth: 4.56 }, scene);
  top.position.y = 0.98; top.material = mats.ceramic; top.parent = g;
  // Commercial espresso machine + menu board + floating mug shelf + pendant bulbs
  const mach = B.MeshBuilder.CreateBox("cbMach", { width: 0.52, height: 0.46, depth: 0.82 }, scene);
  mach.position.set(0.05, 1.24, -0.8); mach.material = mats.chrome; mach.parent = g;
  const cupStack = B.MeshBuilder.CreateCylinder("cbCup", { diameter: 0.12, height: 0.22 }, scene);
  cupStack.position.set(-0.1, 1.13, 0.3); cupStack.material = mats.ceramic; cupStack.parent = g;
  buildPastryCloche(scene, mats, x - 0.1, 1.02, z + 1.15);
  buildEspressoBacksplash(scene, mats, x, z);
  espressoSteamPS = buildEspressoSteam(scene, sharedSoftTex || (sharedSoftTex = makeSoftParticleTexture(scene)), x + 0.05, 1.50, z - 0.8);
  officeInteractables.push({
    id: "espresso",
    kind: "coffee",
    label: "Brew espresso (+18% sprint)",
    pos: new B.Vector3(x - 0.9, 0, z - 0.7),
    radius: 2.8,
  });
  const menu = B.MeshBuilder.CreatePlane("cbMenu", { width: 2.8, height: 1.4 }, scene);
  menu.position.set(1.42, 3.05, 0); menu.rotation.y = Math.PI / 2;
  const menuMat = new B.StandardMaterial("cbMenuMat", scene);
  const menuTex = makeMenuBoardTexture(scene);
  menuMat.diffuseTexture = menuTex; menuMat.emissiveTexture = menuTex;
  menuMat.emissiveColor = new B.Color3(0.84, 0.84, 0.84); menu.material = menuMat; menu.parent = g;
  const shelf = B.MeshBuilder.CreateBox("cbShelf", { width: 0.34, height: 0.06, depth: 3.4 }, scene);
  shelf.position.set(1.26, 2.05, 0); shelf.material = mats.walnut; shelf.parent = g;
  [-1.1, -0.5, 0.1, 0.7, 1.3].forEach((mz) => {
    const mug = B.MeshBuilder.CreateCylinder("cbMug", { diameter: 0.11, height: 0.14 }, scene);
    mug.position.set(1.24, 2.15, mz); mug.material = mats.ceramic; mug.parent = g;
    const bulb = B.MeshBuilder.CreateSphere("cbBulb", { diameter: 0.14 }, scene);
    bulb.position.set(-0.15, 2.95, mz * 0.9); bulb.material = mats.glowAmber; bulb.parent = g;
    const cord = B.MeshBuilder.CreateCylinder("cbCord", { diameter: 0.015, height: 1.6 }, scene);
    cord.position.set(-0.15, 3.78, mz * 0.9); cord.material = mats.obsidian; cord.parent = g;
  });
  // 3 bar stools
  [-1.3, 0, 1.3].forEach((sz) => {
    const seat = B.MeshBuilder.CreateCylinder("stSeat", { diameter: 0.42, height: 0.06 }, scene);
    seat.position.set(-0.98, 0.72, sz); seat.material = mats.leather; seat.parent = g;
    const leg = B.MeshBuilder.CreateCylinder("stLeg", { diameter: 0.05, height: 0.70 }, scene);
    leg.position.set(-0.98, 0.35, sz); leg.material = mats.steel; leg.parent = g;
  });
  addCollider(x - 1.25, x + 0.65, z - 2.35, z + 2.35);
}

function buildConferencePod(scene, mats, x, z, side = -1) {
  const g = new B.TransformNode("confPod", scene);
  g.position.set(x, 0, z);
  // Long walnut conference table + 4 fabric chairs
  const tbl = B.MeshBuilder.CreateBox("cfTbl", { width: 2.0, height: 0.08, depth: 4.8 }, scene);
  tbl.position.y = 0.76; tbl.material = mats.walnut; tbl.parent = g;
  [-1.7, 1.7].forEach((lz) => {
    const leg = B.MeshBuilder.CreateBox("cfLeg", { width: 1.2, height: 0.72, depth: 0.12 }, scene);
    leg.position.set(0, 0.36, lz); leg.material = mats.steel; leg.parent = g;
  });
  [-1.4, 0, 1.4].forEach((cz) => {
    const ch = B.MeshBuilder.CreateBox("cfCh", { width: 0.56, height: 0.52, depth: 0.56 }, scene);
    ch.position.set(side * -1.45, 0.42, cz); ch.material = mats.fabric; ch.parent = g;
  });
  // Framed briefing wall display
  const disp = B.MeshBuilder.CreatePlane("cfDisp", { width: 3.4, height: 1.6 }, scene);
  disp.position.set(side * 2.1, 2.2, 0);
  disp.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
  disp.material = mats.codeScr; disp.parent = g;

  // Low glass partition frame separating conference pod from corridor
  const part = B.MeshBuilder.CreateBox("cfPart", { width: 0.06, height: 2.6, depth: 5.6 }, scene);
  part.position.set(side * -2.35, 1.3, 0); part.material = mats.glass; part.parent = g;

  addCollider(x - 2.3, x + 2.3, z - 2.7, z + 2.7);
}

function buildWallArt(scene, mats, x, y, z, rotY, variant = 0) {
  const g = new B.TransformNode("wallArt", scene);
  g.position.set(x, y, z); g.rotation.y = rotY;
  const frame = B.MeshBuilder.CreateBox("waF", { width: 2.2, height: 2.8, depth: 0.08 }, scene);
  frame.material = mats.brass; frame.parent = g;
  const art = B.MeshBuilder.CreatePlane("waP", { width: 2.02, height: 2.62 }, scene);
  art.position.z = -0.05;
  const am = new B.StandardMaterial("waM_" + variant, scene);
  am.diffuseTexture = makeWallArtTexture(scene, variant);
  art.material = am; art.parent = g;
}

function buildBookshelf(scene, mats, x, z, rotY = 0) {
  const g = new B.TransformNode("bookshelf", scene);
  g.position.set(x, 0, z); g.rotation.y = rotY;
  const body = B.MeshBuilder.CreateBox("bsB", { width: 2.4, height: 2.2, depth: 0.42 }, scene);
  body.position.y = 1.1; body.material = mats.walnut; body.parent = g;
  [0.5, 1.0, 1.5, 2.0].forEach((sy) => {
    const shelf = B.MeshBuilder.CreateBox("bsS", { width: 2.28, height: 0.05, depth: 0.44 }, scene);
    shelf.position.y = sy; shelf.material = mats.obsidian; shelf.parent = g;
  });
  // Colorful binders & ceramic vase accents
  const cols = [mats.glowTeal, mats.brass, mats.ceramic, mats.fabric];
  for (let i = 0; i < 6; i++) {
    const b = B.MeshBuilder.CreateBox("bsBk", { width: 0.16, height: 0.34, depth: 0.24 }, scene);
    b.position.set(-0.82 + i * 0.32, 1.22, -0.04); b.material = cols[i % cols.length]; b.parent = g;
  }
  addCollider(x - 1.25, x + 1.25, z - 0.3, z + 0.3);
}

function buildHoloPedestal(scene, mats, shadowGen, x, z, accentHex = "#14B8A6") {
  const root = new B.TransformNode("holoPed", scene);
  root.position.set(x, 0, z);

  const b1 = B.MeshBuilder.CreateCylinder("hpB1", { diameterTop: 1.4, diameterBottom: 1.7, height: 0.28, tessellation: 6 }, scene);
  b1.position.y = 0.14; b1.material = mats.obsidian; b1.parent = root;
  const ring = B.MeshBuilder.CreateTorus("hpRing", { diameter: 1.42, thickness: 0.05, tessellation: 28 }, scene);
  ring.position.y = 0.29; ring.material = mats.glowTeal; ring.parent = root;
  const b2 = B.MeshBuilder.CreateCylinder("hpB2", { diameterTop: 1.05, diameterBottom: 1.25, height: 0.48, tessellation: 6 }, scene);
  b2.position.y = 0.52; b2.material = mats.walnut; b2.parent = root;
  const glass = B.MeshBuilder.CreateCylinder("hpGlass", { diameter: 0.96, height: 1.35, tessellation: 24, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
  glass.position.y = 1.45; glass.material = mats.glass; glass.parent = root;
  const cap = B.MeshBuilder.CreateCylinder("hpCap", { diameterTop: 1.1, diameterBottom: 1.0, height: 0.14, tessellation: 6 }, scene);
  cap.position.y = 2.18; cap.material = mats.steel; cap.parent = root;

  const corePivot = new B.TransformNode("hpPivot", scene);
  corePivot.position.y = 1.48; corePivot.parent = root;
  const cm = new B.PBRMaterial("hpCoreMat_" + x, scene);
  cm.albedoColor = B.Color3.FromHexString(accentHex);
  cm.emissiveColor = B.Color3.FromHexString(accentHex).scale(1.35);
  const oct = B.MeshBuilder.CreatePolyhedron("hpOct", { type: 1, size: 0.24 }, scene);
  oct.material = cm; oct.parent = corePivot;
  const orb1 = B.MeshBuilder.CreateTorus("hpOrb1", { diameter: 0.72, thickness: 0.025, tessellation: 28 }, scene);
  orb1.rotation.x = Math.PI / 3; orb1.material = mats.glowTeal; orb1.parent = corePivot;
  const orb2 = B.MeshBuilder.CreateTorus("hpOrb2", { diameter: 0.58, thickness: 0.022, tessellation: 28 }, scene);
  orb2.rotation.z = Math.PI / 3; orb2.material = mats.brass; orb2.parent = corePivot;

  animSpinners.push({ pivot: corePivot, oct, orb1, orb2, baseY: 1.48, phase: x * 0.7 + z * 0.3 });
  addCollider(x - 0.9, x + 0.9, z - 0.9, z + 0.9);
}

function buildPlanter(scene, mats, x, z, w = 2.8, d = 0.85) {
  const g = new B.TransformNode("planter", scene);
  g.position.set(x, 0, z);
  const box = B.MeshBuilder.CreateBox("plBox", { width: w, height: 0.72, depth: d }, scene);
  box.position.y = 0.36; box.material = mats.walnut; box.parent = g;
  const soil = B.MeshBuilder.CreateBox("plSoil", { width: w - 0.14, height: 0.08, depth: d - 0.14 }, scene);
  soil.position.y = 0.70; soil.material = mats.obsidian; soil.parent = g;
  const stems = Math.max(3, Math.floor(w * 1.5));
  for (let i = 0; i < stems; i++) {
    const px = -w * 0.38 + (i / Math.max(1, stems - 1)) * (w * 0.76);
    const h = 0.9 + Math.random() * 0.65;
    const stem = B.MeshBuilder.CreateCylinder("stem", { diameter: 0.05, height: h }, scene);
    stem.position.set(px, 0.72 + h / 2, (Math.random() - 0.5) * 0.18);
    stem.material = mats.leafDark; stem.parent = g;
    for (let l = 0; l < 4; l++) {
      const leaf = B.MeshBuilder.CreateSphere("leaf", { diameterX: 0.36, diameterY: 0.14, diameterZ: 0.24, segments: 6 }, scene);
      leaf.position.set(px + (Math.random() - 0.5) * 0.32, 0.95 + (l / 4) * h * 0.78, (Math.random() - 0.5) * 0.26);
      leaf.rotation.z = (Math.random() - 0.5) * 0.8;
      leaf.material = l % 2 === 0 ? mats.leafBright : mats.leafDark; leaf.parent = g;
    }
  }
  addCollider(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
}

function buildLounge(scene, mats, shadowGen, x, z) {
  const g = new B.TransformNode("lounge", scene);
  g.position.set(x, 0, z);
  const rug = B.MeshBuilder.CreateBox("rug", { width: 5.6, height: 0.03, depth: 5.0 }, scene);
  rug.position.y = 0.015; rug.material = mats.rug; rug.receiveShadows = true; rug.parent = g;
  const baseA = B.MeshBuilder.CreateBox("sofaA", { width: 3.4, height: 0.44, depth: 0.96 }, scene);
  baseA.position.set(0, 0.22, -1.6); baseA.material = mats.leather; baseA.parent = g;
  const backA = B.MeshBuilder.CreateBox("sofaAB", { width: 3.4, height: 0.54, depth: 0.24 }, scene);
  backA.position.set(0, 0.70, -1.96); backA.material = mats.leather; backA.parent = g;
  const baseB = B.MeshBuilder.CreateBox("sofaB", { width: 0.96, height: 0.44, depth: 2.5 }, scene);
  baseB.position.set(-1.22, 0.22, -0.35); baseB.material = mats.leather; baseB.parent = g;
  const backB = B.MeshBuilder.CreateBox("sofaBB", { width: 0.24, height: 0.54, depth: 2.5 }, scene);
  backB.position.set(-1.58, 0.70, -0.35); backB.material = mats.leather; backB.parent = g;
  // Accent throw pillows & brass arc floor lamp
  [[-0.95, -1.58, mats.glowTeal], [0.85, -1.58, mats.ceramic], [-1.18, 0.32, mats.brass]].forEach(([px, pz, pm]) => {
    const pil = B.MeshBuilder.CreateBox("pil", { width: 0.36, height: 0.28, depth: 0.14 }, scene);
    pil.position.set(px, 0.58, pz); pil.rotation.x = -0.25; pil.material = pm; pil.parent = g;
  });
  buildArcFloorLamp(scene, mats, x - 2.2, z - 1.85);
  // Glass & brass coffee table with ceramic centerpiece
  const tbl = B.MeshBuilder.CreateCylinder("tblB", { diameter: 1.5, height: 0.36, tessellation: 24 }, scene);
  tbl.position.set(0.35, 0.18, 0.15); tbl.material = mats.walnut; tbl.parent = g;
  const tblR = B.MeshBuilder.CreateTorus("tblR", { diameter: 1.75, thickness: 0.04, tessellation: 28 }, scene);
  tblR.position.set(0.35, 0.40, 0.15); tblR.material = mats.brass; tblR.parent = g;
  const tblG = B.MeshBuilder.CreateCylinder("tblG", { diameter: 1.72, height: 0.03, tessellation: 24 }, scene);
  tblG.position.set(0.35, 0.40, 0.15); tblG.material = mats.glass; tblG.parent = g;
  const vase = B.MeshBuilder.CreateCylinder("vase", { diameterTop: 0.14, diameterBottom: 0.22, height: 0.34 }, scene);
  vase.position.set(0.35, 0.58, 0.15); vase.material = mats.ceramic; vase.parent = g;
  buildTableProps(scene, mats, x + 0.35, 0.415, z + 0.15);
  shadowGen.addShadowCaster(baseA);
  shadowCastersStatic.add(baseA);
  addCollider(x - 1.8, x + 1.8, z - 2.15, z + 1.15);
  officeInteractables.push({
    id: "lounge_sofa",
    kind: "seat",
    label: "Sit on lounge sofa",
    pos: new B.Vector3(x, 0, z - 1.55),
    seatPos: new B.Vector3(x, 0.05, z - 1.55),
    returnPos: new B.Vector3(x, 0, z - 2.85),
    yaw: 0,
    radius: 2.9,
  });
}

function buildCommandIsland(scene, mats, shadowGen, x, z) {
  const g = new B.TransformNode("cmdIsland", scene);
  g.position.set(x, 0, z);
  const desk = B.MeshBuilder.CreateBox("cmdDesk", { width: 6.8, height: 0.10, depth: 1.4 }, scene);
  desk.position.y = 0.78; desk.material = mats.obsidian; desk.parent = g;
  shadowGen.addShadowCaster(desk);
  shadowCastersStatic.add(desk);
  const underGlow = B.MeshBuilder.CreateBox("cmdGlow", { width: 6.1, height: 0.03, depth: 0.05 }, scene);
  underGlow.position.set(0, 0.025, -0.52); underGlow.material = mats.glowAmber; underGlow.parent = g;
  const brass = B.MeshBuilder.CreateBox("cmdBrass", { width: 6.86, height: 0.04, depth: 1.46 }, scene);
  brass.position.y = 0.72; brass.material = mats.brass; brass.parent = g;
  const cab = B.MeshBuilder.CreateBox("cmdCab", { width: 6.2, height: 0.72, depth: 1.0 }, scene);
  cab.position.y = 0.36; cab.material = mats.steel; cab.parent = g;

  [
    { x: -2.4, ry: -0.22, kind: "bars",    accent: "#14B8A6" },
    { x: -0.8, ry: -0.06, kind: "curve",   accent: "#F59E0B" },
    { x:  0.8, ry:  0.06, kind: "cluster", accent: "#38BDF8" },
    { x:  2.4, ry:  0.22, kind: "net",     accent: "#A855F7" },
  ].forEach((cfg) => {
    const scr = B.MeshBuilder.CreatePlane("scr_" + cfg.kind, { width: 1.5, height: 0.76 }, scene);
    scr.position.set(cfg.x, 1.32, 0.15); scr.rotation.y = cfg.ry;
    const mat = new B.StandardMaterial("scrMat_" + cfg.kind, scene);
    const tex = makeChartScreenTexture(scene, cfg.kind, cfg.accent);
    mat.diffuseTexture = tex; mat.emissiveTexture = tex;
    mat.emissiveColor = new B.Color3(0.86, 0.86, 0.86); mat.backFaceCulling = false;
    scr.material = mat; scr.parent = g;
    const stand = B.MeshBuilder.CreateBox("stand", { width: 0.08, height: 0.44, depth: 0.08 }, scene);
    stand.position.set(cfg.x, 1.0, 0.18); stand.material = mats.chrome; stand.parent = g;
  });

  [-1.9, 0, 1.9].forEach((cx) => {
    const seat = B.MeshBuilder.CreateBox("seat", { width: 0.62, height: 0.10, depth: 0.58 }, scene);
    seat.position.set(cx, 0.48, -1.05); seat.material = mats.leather; seat.parent = g;
    const back = B.MeshBuilder.CreateBox("back", { width: 0.60, height: 0.68, depth: 0.10 }, scene);
    back.position.set(cx, 0.86, -1.32); back.material = mats.leather; back.parent = g;
    const stem = B.MeshBuilder.CreateCylinder("cStem", { diameter: 0.07, height: 0.44 }, scene);
    stem.position.set(cx, 0.22, -1.05); stem.material = mats.chrome; stem.parent = g;
    for (let sp = 0; sp < 5; sp++) {
      const a = (sp / 5) * Math.PI * 2;
      const spoke = B.MeshBuilder.CreateBox("cSpoke", { width: 0.34, height: 0.03, depth: 0.05 }, scene);
      spoke.position.set(cx + Math.cos(a) * 0.16, 0.055, -1.05 + Math.sin(a) * 0.16);
      spoke.rotation.y = -a; spoke.material = mats.steel; spoke.parent = g;
      const wheel = B.MeshBuilder.CreateCylinder("cWh", { diameter: 0.06, height: 0.032, tessellation: 10 }, scene);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(cx + Math.cos(a) * 0.32, 0.03, -1.05 + Math.sin(a) * 0.32);
      wheel.material = mats.obsidian; wheel.parent = g;
    }
    officeInteractables.push({
      id: `cmd_chair_${cx}`,
      kind: "seat",
      label: "Sit at command desk",
      pos: new B.Vector3(x + cx, 0, z - 1.7),
      seatPos: new B.Vector3(x + cx, 0.10, z - 1.02),
      returnPos: new B.Vector3(x + cx, 0, z - 2.88),
      yaw: 0,
      radius: 2.5,
    });
  });

  // Generous front-of-chair collider so Sukuna never overlaps chair backrests!
  addCollider(x - 3.7, x + 3.7, z - 2.35, z + 0.90);
}

function buildServerRow(scene, mats, tex, x, zStart, count, spacing = 2.6) {
  const cKey = "rackMat_" + tex.name;
  let fMat = matCache.get(cKey);
  if (!fMat) {
    fMat = new B.StandardMaterial(cKey, scene);
    fMat.diffuseTexture = tex; fMat.emissiveTexture = tex;
    fMat.emissiveColor = new B.Color3(0.76, 0.76, 0.76);
    matCache.set(cKey, fMat);
  }
  for (let i = 0; i < count; i++) {
    const r = B.MeshBuilder.CreateBox("rack", { width: 1.0, height: 2.8, depth: 1.6 }, scene);
    r.position.set(x, 1.4, zStart + i * spacing); r.material = mats.obsidian;
    const face = B.MeshBuilder.CreatePlane("rackFace", { width: 1.48, height: 2.6 }, scene);
    face.position.set(x > 0 ? x - 0.51 : x + 0.51, 1.4, zStart + i * spacing);
    face.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2;
    face.material = fMat;
  }
}

function buildDoorStation(scene, mats, shadowGen, room, idx, floorWallMat) {
  const z = LIFT_Z, h = room.h, doorW = 4.8, sideW = (TOWER_W - doorW) / 2;

  // Lift lobby divider walls separating active floor from the executive glass lift cab
  [-1, 1].forEach((side) => {
    const wall = B.MeshBuilder.CreateBox("dw", { width: sideW, height: h, depth: 0.6 }, scene);
    wall.position.set(side * (doorW / 2 + sideW / 2), h / 2, z);
    wall.material = floorWallMat || mats.wallStone; wall.receiveShadows = true;
    const wain = B.MeshBuilder.CreateBox("dwWain", { width: sideW, height: 2.2, depth: 0.66 }, scene);
    wain.position.set(side * (doorW / 2 + sideW / 2), 1.1, z);
    wain.material = mats.walnut;
  });
  addCollider(-TOWER_W / 2, -2.55, z - 0.35, z + 0.35);
  addCollider(2.55, TOWER_W / 2, z - 0.35, z + 0.35);

  const hdrH = h - 4.56;
  if (hdrH > 0) {
    const hdr = B.MeshBuilder.CreateBox("dh", { width: doorW + 0.36, height: hdrH, depth: 0.56 }, scene);
    hdr.position.set(0, 4.56 + hdrH / 2, z); hdr.material = mats.obsidian;
  }

  // Executive Lift Cab Interior (z = LIFT_Z..TOWER_Z1)
  const cabBack = B.MeshBuilder.CreateBox("liftBack", { width: 10.6, height: h, depth: 0.45 }, scene);
  cabBack.position.set(0, h / 2, TOWER_Z1 - 0.15); cabBack.material = mats.glass;
  const cabFloor = B.MeshBuilder.CreateBox("liftCabFl", { width: 10.2, height: 0.06, depth: 6.8 }, scene);
  cabFloor.position.set(0, 0.03, z + 3.6); cabFloor.material = mats.obsidian;
  const cabTrim = B.MeshBuilder.CreateBox("liftCabTrim", { width: 10.4, height: 0.08, depth: 7.0 }, scene);
  cabTrim.position.set(0, 0.04, z + 3.6); cabTrim.material = mats.brass;
  [-5.2, 5.2].forEach((lx) => {
    const lSide = B.MeshBuilder.CreateBox("liftSide", { width: 0.35, height: h, depth: 7.2 }, scene);
    lSide.position.set(lx, h / 2, z + 3.6); lSide.material = mats.obsidian;
    const rail = B.MeshBuilder.CreateBox("liftRail", { width: 0.08, height: 0.08, depth: 5.4 }, scene);
    rail.position.set(lx - Math.sign(lx) * 0.25, 1.05, z + 3.6); rail.material = mats.brass;
  });
  addCollider(-TOWER_W / 2, -5.0, z + 0.35, TOWER_Z1);
  addCollider(5.0, TOWER_W / 2, z + 0.35, TOWER_Z1);
  addCollider(-5.2, 5.2, TOWER_Z1 - 0.45, TOWER_Z1 + 0.4);

  // Lift floor display plaque right inside the cab facing out
  const cabSign = B.MeshBuilder.CreatePlane("liftCabSign_" + room.key, { width: 3.8, height: 0.95 }, scene);
  cabSign.position.set(0, 3.6, TOWER_Z1 - 0.52);
  const cabSignMat = new B.StandardMaterial("lCabSMat_" + room.key, scene);
  const csTex = makeDoorSignTexture(scene, `${room.code} LIFT LOBBY`, "SELECT FLOOR [E]", room.color);
  cabSignMat.diffuseTexture = csTex; cabSignMat.emissiveTexture = csTex;
  cabSignMat.emissiveColor = new B.Color3(0.92, 0.92, 0.92); cabSign.material = cabSignMat;

  const sign = B.MeshBuilder.CreatePlane("sign_" + room.key, { width: 5.2, height: 1.25 }, scene);
  sign.position.set(0, 5.25, z - 0.36);
  const signMat = new B.StandardMaterial("sMat_" + room.key, scene);
  const sTex = makeDoorSignTexture(scene, `${room.code} · LIFT ACCESS`, room.label.split("—")[1].trim().toUpperCase(), room.color);
  signMat.diffuseTexture = sTex; signMat.emissiveTexture = sTex;
  signMat.emissiveColor = new B.Color3(0.92, 0.92, 0.92); sign.material = signMat;

  const accentMat = new B.PBRMaterial("dAcc_" + room.key, scene);
  accentMat.albedoColor = B.Color3.FromHexString(room.color);
  accentMat.emissiveColor = B.Color3.FromHexString(room.color).scale(1.15);

  buildSectorPortalArch(scene, mats, accentMat, z, h);

  [-2.54, 2.54].forEach((px) => {
    const post = B.MeshBuilder.CreateBox("dPost", { width: 0.30, height: 4.50, depth: 0.78 }, scene);
    post.position.set(px, 2.25, z); post.material = mats.steel;
  });
  const topBar = B.MeshBuilder.CreateBox("dTop", { width: 5.38, height: 0.28, depth: 0.80 }, scene);
  topBar.position.set(0, 4.44, z); topBar.material = mats.steel;

  const leafMat = new B.PBRMaterial("leafMat_" + room.key, scene);
  leafMat.albedoColor = B.Color3.FromHexString("#161C26");
  leafMat.metallic = 0.72; leafMat.roughness = 0.28;
  leafMat.emissiveColor = B.Color3.FromHexString(room.color).scale(0.14);

  const leftLeaf = B.MeshBuilder.CreateBox("leafL_" + room.key, { width: doorW / 2 - 0.04, height: 4.35, depth: 0.24 }, scene);
  leftLeaf.position.set(-doorW / 4, 2.175, z); leftLeaf.material = leafMat;
  const rightLeaf = B.MeshBuilder.CreateBox("leafR_" + room.key, { width: doorW / 2 - 0.04, height: 4.35, depth: 0.24 }, scene);
  rightLeaf.position.set(doorW / 4, 2.175, z); rightLeaf.material = leafMat;

  [-0.55, 0.55].forEach((rx) => {
    const ribL = B.MeshBuilder.CreateBox("ribL", { width: 0.12, height: 3.9, depth: 0.28 }, scene);
    ribL.position.set(rx, 0, 0); ribL.material = mats.brass; ribL.parent = leftLeaf;
    const ribR = B.MeshBuilder.CreateBox("ribR", { width: 0.12, height: 3.9, depth: 0.28 }, scene);
    ribR.position.set(rx, 0, 0); ribR.material = mats.brass; ribR.parent = rightLeaf;
  });

  const sill = B.MeshBuilder.CreateBox("sill_" + room.key, { width: doorW + 0.5, height: 0.04, depth: 0.9 }, scene);
  sill.position.set(0, 0.02, z); sill.material = mats.caution;

  const seamMat = new B.PBRMaterial("seam_" + room.key, scene);
  seamMat.albedoColor = B.Color3.FromHexString("#F43F5E");
  seamMat.emissiveColor = B.Color3.FromHexString("#F43F5E").scale(1.15);
  const seam = B.MeshBuilder.CreateBox("seam", { width: 0.08, height: 4.2, depth: 0.28 }, scene);
  seam.position.set(0, 2.1, z); seam.material = seamMat;

  // Interactive Floor Call Strip above the sliding lift doors (switches RED -> GREEN when stage solved!)
  const ledBar = B.MeshBuilder.CreateBox("liftLed_" + room.key, { width: 4.8, height: 0.18, depth: 0.44 }, scene);
  ledBar.position.set(0, 4.18, z - 0.26); ledBar.material = seamMat;

  // Interactive Floor Terminal powered by real gaming_setup_opt.glb rig right beside the Lift Doors!
  const tx = 4.0, tz = z - 2.5;
  queueGamingSetup(room.floor, tx, tz, Math.PI, 1.12, true);
  // Crisp glowing floor ring marking this floor's challenge PC
  const tBaseRing = B.MeshBuilder.CreateTorus("tBaseRing_" + room.key, { diameter: 2.35, thickness: 0.045, tessellation: 32 }, scene);
  tBaseRing.position.set(tx, 0.03, tz); tBaseRing.material = accentMat;

  const floorY = FLOOR_Y(room.floor);
  doors[room.key] = {
    key: room.key, idx, floor: room.floor, floorY, z, h, room,
    leftLeaf, rightLeaf, leafMat, seam, seamMat, ledBar, accentMat,
    terminalPos: new B.Vector3(tx, floorY + 1.35, tz), isOpen: false, openProgress: 0,
  };
}

// Per-floor static mesh batcher so each floor renders independently in ~18 draw calls!
function mergeFloorMeshes(scene, startIdx, floorRoot, isDynamicMesh) {
  const buckets = new Map();
  for (let i = startIdx; i < scene.meshes.length; i++) {
    const m = scene.meshes[i];
    if (!m || !m.material || m.getTotalVertices() === 0) continue;
    if (isDynamicMesh(m) || shadowCastersStatic.has(m)) continue;
    if (m.material.getClassName && m.material.getClassName() === "ShaderMaterial") continue;
    if (!m.isVerticesDataPresent || !m.isVerticesDataPresent(B.VertexBuffer.UVKind)) continue;
    if (m.name === "floor" || m.name === "lobbyRunner" || m.name === "spawnMedallion" || m.name === "auroraWin" || m.name === "vaultSky" || m.name === "atriumSky") continue;
    let p = m.parent;
    const chain = [];
    while (p && p !== floorRoot) { chain.push(p); p = p.parent; }
    for (let k = chain.length - 1; k >= 0; k--) chain[k].computeWorldMatrix(true);
    m.computeWorldMatrix(true);
    const isTrans = (m.material.alpha !== undefined && m.material.alpha < 0.99) || m.material.alphaMode === B.Constants.ALPHA_ADD;
    const key = `${m.material.uniqueId}|${m.receiveShadows ? 1 : 0}|${isTrans ? 1 : 0}`;
    let list = buckets.get(key);
    if (!list) { list = []; buckets.set(key, list); }
    list.push(m);
  }
  let groups = 0, collapsed = 0;
  buckets.forEach((list) => {
    if (list.length < 2) return;
    const mat = list[0].material;
    const rxShadow = list[0].receiveShadows;
    for (let i = 0; i < list.length; i++) {
      if (list[i].parent) list[i].setParent(null);
      list[i].computeWorldMatrix(true);
    }
    try {
      const merged = B.Mesh.MergeMeshes(list, true, true, undefined, false, false);
      if (merged) {
        merged.name = `flMerged_${mat.name}`;
        merged.material = mat;
        merged.receiveShadows = rxShadow;
        merged.isPickable = false;
        merged.parent = floorRoot;
        merged.freezeWorldMatrix();
        groups++;
        collapsed += list.length - 1;
      }
    } catch {
      list.forEach((m) => { if (!m.parent) m.parent = floorRoot; });
    }
  });
  return { groups, collapsed };
}

function buildTower(scene, mats, shadowGen, auroraMat) {
  const floorLen = TOWER_Z1 - TOWER_Z0;
  const midZ = (TOWER_Z0 + TOWER_Z1) / 2;

  const cityTex = makeCityWindowTexture(scene);
  const cityMat = new B.StandardMaterial("cityWinMat", scene);
  cityMat.diffuseTexture = cityTex; cityMat.emissiveTexture = cityTex;
  cityMat.emissiveColor = new B.Color3(0.76, 0.78, 0.84);
  cityMat.backFaceCulling = false;

  const rackAmber = makeServerRackTexture(scene, "#F59E0B");
  const rackSky   = makeServerRackTexture(scene, "#38BDF8");
  const rackCoral = makeServerRackTexture(scene, "#F43F5E");

  const runnerMat = new B.PBRMaterial("runnerMat", scene);
  runnerMat.albedoTexture = makeRunnerTexture(scene);
  runnerMat.roughness = 0.88; runnerMat.metallic = 0.04;

  const tealShaftMat = makeLightShaftMaterial(scene, "#FFD400", 0.050);
  const amberShaftMat = makeLightShaftMaterial(scene, "#FDE68A", 0.055);
  const vaultShaftMat = makeLightShaftMaterial(scene, "#C084FC", 0.078);

  const isDynamicMesh = (m) =>
    m === objectiveDiamond || m === activeFloorPad || m === contactShadow || m === landingRing ||
    (m.parent && m.parent.name && m.parent.name.startsWith("anim")) ||
    /^(anim|ndBeam$|liftDot_|leafL_|leafR_|seam$|liftLed_|hpOct|hpOrb|vR|vCore$|cs$|ribL$|ribR$|scBar$|sbNeedle$|loCol$|eqBar_|fanBl_|fanHub$|lsOrb$|wrHalo$|wrGlow$|hlx|ag|af|gp|ct|rd|vcIn|vcG|ar|am|qt)/.test(m.name);

  let totalCollapsed = 0;

  ROOMS.forEach((room, idx) => {
    const f = room.floor;
    const fY = FLOOR_Y(f);
    currentBuildFloor = f;
    const startMeshes = scene.meshes.length;
    const startNodes = scene.transformNodes.length;
    const startInteracts = officeInteractables.length;
    const startSpinners = animSpinners.length;

    const floorRoot = new B.TransformNode(`floorRoot_${f}F`, scene);
    floorRoots[f] = floorRoot;

    // ── Floor Structural Shell (Bespoke Biome Floor Slab, Walls, Curtain Walls, Ceiling) ──
    const floorMat = makeFloorBiomeMaterial(scene, f);
    const wallMat = makeWallBiomeMaterial(scene, f);
    const slab = B.MeshBuilder.CreateGround("floor", { width: TOWER_W, height: floorLen }, scene);
    slab.position.set(0, 0, midZ); slab.material = floorMat; slab.receiveShadows = true;
    // Subtle floor-gated planar MirrorTexture on polished 1F limestone & 5F cathedral marble!
    if (f === 1 || f === 5) {
      const fm = createPlanarMirror(scene, floorMat, {
        name: `bvFloorMirror_${f}F`, resolution: 256, planeY: 0.0, level: f === 5 ? 0.10 : 0.08, blurKernel: 22, refreshRate: 0,
      });
      if (fm) floorMirrors[f] = fm;
    }

    const ceil = B.MeshBuilder.CreateBox("ceil_" + room.key, { width: TOWER_W, height: 0.40, depth: floorLen }, scene);
    ceil.position.set(0, room.h, midZ); ceil.material = mats.ceiling;

    [-1, 1].forEach((side) => {
      const x = side * (TOWER_W / 2);
      const upper = B.MeshBuilder.CreateBox("sideU", { width: 0.4, height: room.h + 0.4, depth: floorLen }, scene);
      upper.position.set(x, room.h / 2, midZ); upper.material = wallMat; upper.receiveShadows = true;
      const lower = B.MeshBuilder.CreateBox("sideL", { width: 0.48, height: 2.3, depth: floorLen }, scene);
      lower.position.set(x, 1.15, midZ); lower.material = mats.walnut;
      const rail = B.MeshBuilder.CreateBox("sideR", { width: 0.54, height: 0.08, depth: floorLen }, scene);
      rail.position.set(x, 2.32, midZ); rail.material = mats.brass;
      for (let pz = -4; pz < TOWER_Z1; pz += 11) {
        const col = B.MeshBuilder.CreateBox("pil", { width: 0.65, height: room.h, depth: 0.55 }, scene);
        col.position.set(x - side * 0.25, room.h / 2, pz); col.material = mats.steel;
        buildWallSconce(scene, mats, x - side * 0.64, 3.15, pz, side);
      }
      buildWindowCurtainWall(scene, mats, cityMat, side, -3.5, 20.5, 4.35, 2.55, 6.0, 9.6);
    });

    const backW = B.MeshBuilder.CreateBox("backW", { width: TOWER_W, height: room.h + 0.4, depth: 0.5 }, scene);
    backW.position.set(0, room.h / 2, TOWER_Z0); backW.material = mats.walnut;
    [-1.6, 1.6].forEach((gx) => {
      const strip = B.MeshBuilder.CreateBox("guide", { width: 0.06, height: 0.02, depth: LIFT_Z - TOWER_Z0 - 2.0 }, scene);
      strip.position.set(gx, 0.01, (TOWER_Z0 + LIFT_Z) / 2); strip.material = mats.brass;
    });

    // Subtle colored floor accent beam ceiling strips
    const lm = new B.PBRMaterial(`lm_${room.key}`, scene);
    lm.albedoColor = B.Color3.FromHexString(room.color);
    lm.emissiveColor = B.Color3.FromHexString(room.color).scale(1.0);
    for (let tz = -1; tz < LIFT_Z - 1; tz += 8.5) {
      const beam = B.MeshBuilder.CreateBox("beam", { width: TOWER_W - 0.6, height: 0.30, depth: 0.26 }, scene);
      beam.position.set(0, room.h - 0.30, tz); beam.material = mats.steel;
      const led = B.MeshBuilder.CreateBox("led", { width: 9.5, height: 0.06, depth: 0.14 }, scene);
      led.position.set(0, room.h - 0.46, tz); led.material = lm;
    }

    // ── Floor-Specific Multi-Room Architectural Suites (4 unique glass rooms + Grand Spine + Intel!) ──
    buildFloorRoomSuites(scene, mats, addCollider, customRoomAnims, f, room.color, room.h, officeInteractables);

    if (f === 1) {
      // 1F: Sunlit Flagship Corporate Atrium — 100% unobstructed 6m express walkway straight to the Lift!
      const runner = B.MeshBuilder.CreateBox("lobbyRunner", { width: 3.4, height: 0.02, depth: 27.6 }, scene);
      runner.position.set(0, 0.012, 7.6); runner.material = runnerMat; runner.receiveShadows = true;
      buildEntranceFeatureWall(scene, mats, addCollider, -7.65);
      // Coffered bright daylight sky ceiling above the grand central atrium spine
      const dayCeilMat = new B.StandardMaterial("dayAtriumSky", scene);
      dayCeilMat.emissiveColor = new B.Color3(0.84, 0.91, 0.98);
      dayCeilMat.diffuseColor = new B.Color3(0.76, 0.86, 0.96);
      const skylight = B.MeshBuilder.CreatePlane("atriumSky", { width: 8.6, height: 24.0 }, scene);
      skylight.rotation.x = Math.PI / 2; skylight.position.set(0, 8.12, 7.5); skylight.material = dayCeilMat;
      buildCeilingBaffles(scene, mats, -4.0, 20.0, 7.92, 3.4);
      buildCeilingLightGrid(scene, mats, -2.0, 21.0, 8.05, 7.2);
      buildAtriumChandelier(scene, mats, 0, 5.8, 4.6);
      buildSpawnMedallion(scene, mats, 0, -2.8);
      // Sleek flanking rigged indoor plants tucked well clear of the ±3.5m express Lift promenade
      queueIndoorPlant(f, -4.35, 8.1, 1.08);
      queueIndoorPlant(f,  4.35, 8.1, 1.08);
      officeInteractables.push(
        { id: "water_1", kind: "log", label: "Sip sparkling water", pos: new B.Vector3(11.6, 0, 12.2), radius: 2.4, note: "Hydrated! Walk straight down the sunlit atrium to the 1F terminal & Lift." }
      );
      // 4 Cleanly Arranged Dedicated Side Rooms:
      // SW: Executive Lounge | NW: Data Cleaning Lab | SE: Espresso Brew Bar | NE: Operations Command Suite
      buildLounge(scene, mats, shadowGen, -9.2, 2.2);
      buildCoffeeBar(scene, mats, 12.2, 4.2);
      buildOfficeDeskCluster(scene, mats, -9.6, 15.2, Math.PI / 2);
      buildOfficeDeskCluster(scene, mats, -9.6, 11.4, Math.PI / 2);
      buildOfficeDeskCluster(scene, mats,  9.6, 15.2, -Math.PI / 2);
      buildGlassWhiteboard(scene, mats, addCollider, -10.2, 19.8, 0, "clean");
      buildWaterStation(scene, mats, addCollider, 12.4, 12.2);
      buildPrinterCredenza(scene, mats, addCollider, 12.0, 19.6, 0);
      queueIndoorPlant(f, -12.2, 20.8, 0.96);
      queueIndoorPlant(f,  12.2, 20.8, 0.96);
      queueIndoorPlant(f, -12.2, -5.0, 0.92);
      queueIndoorPlant(f,  12.2, -5.0, 0.92);
      buildLightShafts(scene, amberShaftMat, [
        { x: 0, y: 4.1, z: 3.5, rx: -0.10, top: 2.4, bot: 6.2, h: 8.1 },
        { x: 0, y: 4.1, z: 14.5, rx: 0.08, top: 2.0, bot: 5.6, h: 8.1 },
      ]);
      // Sequential Physical Breach Sequence: Roof Jali Removal -> Rope (Rassi) Install -> Climb!
      hallBreach = createHallBreachSequence(scene, floorRoot, mats, shadowGen, {
        onNotice: (txt) => {
          const sub = document.getElementById("guard-subtitle");
          if (sub) {
            sub.textContent = txt; sub.classList.add("visible");
            clearTimeout(sub._bvTimer);
            sub._bvTimer = setTimeout(() => sub.classList.remove("visible"), 4400);
          }
        },
        onPhaseChange: (ph) => {
          state.breachPhase = ph;
          updateBreachStrip();
        },
        onKeyCollected: () => {
          state.xp += 200;
          spawnUnlockSparks(scene, new B.Vector3(1.35, 5.05, 11.4), "#FFD400");
          spawnShockwave(scene, new B.Vector3(0, 0, 11.4), "#FFD400", 5.2, 0.65);
          showXpPop("+200 XP · BREACH KEY", "#FFD400");
          updateHud();
        },
      });
      // Solid colliders for the 2 steel gantry legs anchoring the overhead Roof Jali bay
      addCollider(-3.58, -3.12, 12.42, 12.86);
      addCollider( 3.12,  3.58, 12.42, 12.86);
    } else if (f === 2) {
      // 2F: Open central Modeling Gallery — zero obstacles blocking path to Lift!
      buildCeilingBaffles(scene, mats, -3.5, 20.0, 8.02, 2.8);
      buildCeilingLightGrid(scene, mats, -2.0, 21.0, 8.15, 7.2);
      buildServerRow(scene, mats, rackAmber, -12.6, -4.2, 4, 3.2);
      buildCableTray(scene, mats, -12.6, -4.8, 6.2, 3.05);
      buildTelemetryWall(scene, mats, -13.52, 5.2, 1.0, -Math.PI / 2, "2F · GPU COMPUTE FARM");
      buildConferencePod(scene, mats, 9.6, 1.0, 1);
      buildOfficeDeskCluster(scene, mats, -9.6, 14.2, Math.PI / 2);
      buildOfficeDeskCluster(scene, mats, 10.6, 11.4, -Math.PI / 2);
      buildGlassWhiteboard(scene, mats, addCollider, -10.0, 19.8, 0, "gradient");
      buildHoloPedestal(scene, mats, shadowGen, 9.6, 14.6, "#F59E0B");
      buildPrinterCredenza(scene, mats, addCollider, 10.2, 19.4, 0);
      queueIndoorPlant(f, 8.8, 10.0, 0.92);
      queueIndoorPlant(f, -12.2, 20.8, 0.94);
      queueIndoorPlant(f,  12.2, 20.8, 0.94);
    } else if (f === 3) {
      // 3F: Open central promenade — K-Means sculpture suspended HIGH overhead so you walk right beneath!
      const clusterPivot = new B.TransformNode("clusterSculpt", scene);
      clusterPivot.position.set(0, 4.75, 7.5);
      [["#14B8A6", -1.9, 0.2, 0], ["#38BDF8", 1.9, -0.3, 1.1], ["#F59E0B", 0.2, 0.8, -1.6]].forEach(([col, cx, cy, cz]) => {
        const cm = new B.PBRMaterial("cm_" + col, scene);
        cm.albedoColor = B.Color3.FromHexString(col); cm.emissiveColor = B.Color3.FromHexString(col).scale(1.0);
        for (let i = 0; i < 6; i++) {
          const s = B.MeshBuilder.CreateSphere("cs", { diameter: 0.28 + Math.random() * 0.20 }, scene);
          s.position.set(cx + (Math.random() - 0.5) * 1.4, cy + (Math.random() - 0.5) * 1.2, cz + (Math.random() - 0.5) * 1.4);
          s.material = cm; s.parent = clusterPivot;
        }
      });
      animSpinners.push({ pivot: clusterPivot, oct: null, orb1: null, orb2: null, baseY: 4.75, phase: 1.0, isCluster: true, floor: f });
      const caRug = B.MeshBuilder.CreateCylinder("caRug", { diameter: 6.4, height: 0.02, tessellation: 36 }, scene);
      caRug.position.set(0, 0.01, 7.5); caRug.material = mats.rug;
      const caRing = B.MeshBuilder.CreateTorus("caRing", { diameter: 6.5, thickness: 0.05, tessellation: 36 }, scene);
      caRing.position.set(0, 0.02, 7.5); caRing.material = mats.brass;
      const caHalo = B.MeshBuilder.CreateTorus("caHalo", { diameter: 6.2, thickness: 0.16, tessellation: 36 }, scene);
      caHalo.position.set(0, 6.8, 7.5); caHalo.material = mats.glowTeal;
      buildCeilingLightGrid(scene, mats, -2.0, 21.0, 8.15, 7.2);
      buildServerRow(scene, mats, rackSky, 12.6, -4.2, 4, 3.2);
      buildCableTray(scene, mats, 12.6, -4.8, 6.2, 3.05);
      buildTelemetryWall(scene, mats, 13.52, 5.2, 1.0, Math.PI / 2, "3F · K-MEANS TELEMETRY");
      buildConferencePod(scene, mats, -9.6, 1.0, -1);
      buildGlassWhiteboard(scene, mats, addCollider, 9.8, 19.8, 0, "kmeans");
      buildWaterStation(scene, mats, addCollider, -12.2, 19.8);
      buildOfficeDeskCluster(scene, mats, 9.6, 14.2, -Math.PI / 2);
      queueIndoorPlant(f, -12.2, 20.8, 0.94);
      queueIndoorPlant(f,  12.2, 20.8, 0.94);
    } else if (f === 4) {
      // 4F: Open Cyber Defense Spine beneath steel arches — zero center obstacles!
      for (let az = 0; az <= 18; az += 9) {
        const arch = B.MeshBuilder.CreateTorus("anomArch", { diameter: 9.2, thickness: 0.24, tessellation: 32 }, scene);
        arch.position.set(0, 0.2, az); arch.material = mats.steel;
      }
      buildCeilingLightGrid(scene, mats, -2.0, 21.0, 8.15, 7.2);
      buildServerRow(scene, mats, rackCoral, -12.6, -4.2, 4, 3.2);
      buildServerRow(scene, mats, rackCoral,  12.6, -4.2, 4, 3.2);
      buildCableTray(scene, mats, -12.6, -4.8, 6.2, 3.05);
      buildCableTray(scene, mats,  12.6, -4.8, 6.2, 3.05);
      buildTelemetryWall(scene, mats, -13.52, 5.2, 1.0, -Math.PI / 2, "4F · ANOMALY MONITOR");
      buildHoloPedestal(scene, mats, shadowGen, -9.6, 19.2, "#F43F5E");
      buildOfficeDeskCluster(scene, mats, -9.6, 14.2, Math.PI / 2);
      buildPrinterCredenza(scene, mats, addCollider, -12.0, 19.8, 0);
      queueIndoorPlant(f, -12.2, 20.8, 0.94);
      queueIndoorPlant(f,  12.2, 20.8, 0.94);
    } else {
      // 5F: Vault Cathedral — Giant spinning astrolabe suspended majestically overhead, flush walkable floor!
      const vZ = 8.0;
      const tier1 = B.MeshBuilder.CreateCylinder("vcT1", { diameter: 7.4, height: 0.03, tessellation: 36 }, scene);
      tier1.position.set(0, 0.015, vZ); tier1.material = mats.obsidian;
      const rRing1 = B.MeshBuilder.CreateTorus("vcR1", { diameter: 7.5, thickness: 0.06, tessellation: 44 }, scene);
      rRing1.position.set(0, 0.03, vZ); rRing1.material = mats.brass;
      for (let ci = 0; ci < 6; ci++) {
        const a = (ci / 6) * Math.PI * 2 + Math.PI / 6;
        const px = Math.cos(a) * 4.45, pz = vZ + Math.sin(a) * 4.45;
        const col = B.MeshBuilder.CreateCylinder("vcCol", { diameterTop: 0.50, diameterBottom: 0.64, height: room.h - 0.5, tessellation: 10 }, scene);
        col.position.set(px, (room.h - 0.5) / 2, pz); col.material = mats.obsidian;
        const up = B.MeshBuilder.CreateTorus("vcUp", { diameter: 0.78, thickness: 0.04, tessellation: 16 }, scene);
        up.position.set(px, 0.08, pz); up.material = ci % 2 === 0 ? mats.glowAmber : mats.glowTeal;
      }
      const oculus = B.MeshBuilder.CreateTorus("vcOc", { diameter: 9.2, thickness: 0.34, tessellation: 40 }, scene);
      oculus.position.set(0, room.h - 0.45, vZ); oculus.material = mats.brass;

      const vaultPivot = new B.TransformNode("vaultCore", scene);
      vaultPivot.position.set(0, 5.4, vZ);
      const vCoreMat = new B.PBRMaterial("vCoreMat", scene);
      vCoreMat.albedoColor = B.Color3.FromHexString("#A855F7");
      vCoreMat.emissiveColor = B.Color3.FromHexString("#A855F7").scale(1.45);
      const vCore = B.MeshBuilder.CreatePolyhedron("vCore", { type: 2, size: 0.82 }, scene);
      vCore.material = vCoreMat; vCore.parent = vaultPivot;
      const vRing1 = B.MeshBuilder.CreateTorus("vR1", { diameter: 5.4, thickness: 0.14, tessellation: 52 }, scene);
      vRing1.rotation.x = Math.PI / 3; vRing1.material = mats.brass; vRing1.parent = vaultPivot;
      const vRing2 = B.MeshBuilder.CreateTorus("vR2", { diameter: 4.1, thickness: 0.10, tessellation: 44 }, scene);
      vRing2.rotation.z = Math.PI / 4; vRing2.material = mats.glowTeal; vRing2.parent = vaultPivot;
      const vRing3 = B.MeshBuilder.CreateTorus("vR3", { diameter: 2.7, thickness: 0.08, tessellation: 36 }, scene);
      vRing3.rotation.x = -Math.PI / 5; vRing3.material = mats.glowAmber; vRing3.parent = vaultPivot;
      animSpinners.push({ pivot: vaultPivot, oct: vCore, orb1: vRing1, orb2: vRing2, orb3: vRing3, baseY: 5.4, phase: 0, isVault: true, floor: f });

      buildBookshelf(scene, mats, -12.6, 1.0, Math.PI / 2);
      buildLounge(scene, mats, shadowGen, -8.8, 2.0);
      queueIndoorPlant(f, -9.8, 12.2, 1.0);
      buildOfficeDeskCluster(scene, mats, 9.6, 15.2, -Math.PI / 2);
      const sky = B.MeshBuilder.CreatePlane("vaultSky", { width: 12, height: 12 }, scene);
      sky.rotation.x = Math.PI / 2; sky.position.set(0, room.h - 0.25, vZ); sky.material = auroraMat;
      buildLightShafts(scene, vaultShaftMat, [{ x: 0, y: 5.8, z: vZ, rx: 0, top: 2.4, bot: 6.8, h: room.h - 0.4 }]);
      queueIndoorPlant(f, -12.2, 20.6, 1.02);
      queueIndoorPlant(f,  12.2, 20.6, 1.02);
    }

    // Build this floor's Elevator Lobby, Sliding Security Doors & Python Terminal
    buildDoorStation(scene, mats, shadowGen, room, idx, wallMat);

    // Stamp floor tag & vertical offset on newly created interactables & spinners
    for (let i = startInteracts; i < officeInteractables.length; i++) {
      const it = officeInteractables[i];
      it.floor = f;
      if (it.pos) it.pos.y += fY;
      if (it.seatPos) it.seatPos.y += fY;
      if (it.returnPos) it.returnPos.y += fY;
    }
    for (let i = startSpinners; i < animSpinners.length; i++) {
      animSpinners[i].floor = f;
    }

    // Merge all static meshes on this floor locally while floorRoot is at y = 0
    const res = mergeFloorMeshes(scene, startMeshes, floorRoot, isDynamicMesh);
    totalCollapsed += res.collapsed;

    // Parent every remaining unparented mesh / TransformNode created on this floor into floorRoot
    for (let i = startNodes; i < scene.transformNodes.length; i++) {
      const tn = scene.transformNodes[i];
      if (tn !== floorRoot && !tn.parent) tn.parent = floorRoot;
    }
    for (let i = startMeshes; i < scene.meshes.length; i++) {
      const m = scene.meshes[i];
      if (m && !m.parent) m.parent = floorRoot;
    }

    // Elevate the entire assembled floor into the vertical skyscraper!
    floorRoot.position.y = fY;
  });

  // Floating Waypoint Diamond + Active Terminal Floor Target Pad (world space, tracks active floor!)
  objectiveDiamond = B.MeshBuilder.CreatePolyhedron("objDiamond", { type: 1, size: 0.28 }, scene);
  objectiveDiamond.material = mats.glowAmber;
  activeFloorPad = B.MeshBuilder.CreateTorus("activePad", { diameter: 2.3, thickness: 0.06, tessellation: 40 }, scene);
  activeFloorPad.material = mats.glowAmber;
  positionObjectiveDiamond();
  doorList = Object.values(doors);

  console.log(`[BlackVault Perf] 5-Floor Vertical Tower built — ${totalCollapsed} static draw calls merged across 5 isolated floors.`);
  const dcEl = document.getElementById("mesh-count-readout");
  if (dcEl) dcEl.textContent = `5F · ${scene.meshes.length} meshes`;
}

function positionObjectiveDiamond() {
  const activeRoom = ROOMS[Math.min(state.activeIdx, ROOMS.length - 1)];
  const d = doors[activeRoom?.key];
  const fY = FLOOR_Y(state.currentFloor);
  if (objectiveDiamond && d) {
    objectiveDiamond.isVisible = (d.floor === state.currentFloor);
    objectiveDiamond.position.set(d.terminalPos.x, fY + 3.05, d.terminalPos.z);
    objectiveBaseY = fY + 3.05;
  }
  if (activeFloorPad && d) {
    activeFloorPad.isVisible = (d.floor === state.currentFloor);
    activeFloorPad.position.set(d.terminalPos.x, fY + 0.03, d.terminalPos.z - 1.35);
  }
}

// ── GPU Particles (Subtle Motes + Unlock Sparks) ──────────────────────────
function createAmbientMotes(scene) {
  const ps = new B.ParticleSystem("motes", 56, scene);
  ps.particleTexture = sharedSoftTex || (sharedSoftTex = makeSoftParticleTexture(scene));
  ps.emitter = new B.Vector3(0, 3.0, 10);
  ps.minEmitBox = new B.Vector3(-12, -2.0, -16);
  ps.maxEmitBox = new B.Vector3(12, 4.5, 16);
  ps.color1 = new B.Color4(1.0, 0.83, 0.0, 0.28);
  ps.color2 = new B.Color4(0.95, 0.93, 0.89, 0.18);
  ps.colorDead = new B.Color4(0.1, 0.1, 0.1, 0.0);
  ps.minSize = 0.05; ps.maxSize = 0.12;
  ps.minLifeTime = 5; ps.maxLifeTime = 10; ps.emitRate = 8;
  ps.direction1 = new B.Vector3(-0.05, 0.10, -0.05);
  ps.direction2 = new B.Vector3(0.05, 0.22, 0.05);
  ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
  ps.start();
  return ps;
}

function spawnFootDust(scene, pos, count = 12) {
  const ps = new B.ParticleSystem("footDust", count, scene);
  ps.particleTexture = sharedSoftTex || (sharedSoftTex = makeSoftParticleTexture(scene));
  ps.emitter = new B.Vector3(pos.x, 0.06, pos.z);
  ps.minEmitBox = new B.Vector3(-0.22, 0, -0.22);
  ps.maxEmitBox = new B.Vector3(0.22, 0.08, 0.22);
  ps.color1 = new B.Color4(0.95, 0.93, 0.88, 0.34);
  ps.color2 = new B.Color4(1.0, 0.83, 0.0, 0.16);
  ps.colorDead = new B.Color4(0.4, 0.4, 0.4, 0.0);
  ps.minSize = 0.09; ps.maxSize = 0.28;
  ps.minLifeTime = 0.22; ps.maxLifeTime = 0.48;
  ps.emitRate = count * 8;
  ps.direction1 = new B.Vector3(-0.65, 0.35, -0.65);
  ps.direction2 = new B.Vector3(0.65, 0.85, 0.65);
  ps.targetStopDuration = 0.12;
  ps.disposeOnStop = true;
  ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
  ps.start();
}

function spawnUnlockSparks(scene, pos, hexColor) {
  const ps = new B.ParticleSystem("sparks", 80, scene);
  ps.particleTexture = sharedSoftTex || (sharedSoftTex = makeSoftParticleTexture(scene));
  ps.emitter = pos.clone();
  ps.color1 = B.Color4.FromHexString(hexColor + "FF");
  ps.color2 = new B.Color4(1, 0.9, 0.5, 1);
  ps.colorDead = new B.Color4(0, 0, 0, 0);
  ps.minSize = 0.07; ps.maxSize = 0.18;
  ps.minLifeTime = 0.35; ps.maxLifeTime = 0.9;
  ps.emitRate = 220;
  ps.gravity = new B.Vector3(0, -9.8, 0);
  ps.createSphereEmitter(1.1);
  ps.minEmitPower = 2.4; ps.maxEmitPower = 6.0;
  ps.targetStopDuration = 0.30; ps.disposeOnStop = true;
  ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
  ps.start();
}

function spawnShockwave(scene, pos, hexColor = "#FFD400", maxScale = 4.6, dur = 0.55) {
  const mat = new B.PBRMaterial("swMat_" + Date.now(), scene);
  mat.albedoColor = B.Color3.FromHexString(hexColor);
  mat.emissiveColor = B.Color3.FromHexString(hexColor).scale(1.65);
  mat.alpha = 0.92;
  const ring = B.MeshBuilder.CreateTorus("shockRing", { diameter: 1.0, thickness: 0.08, tessellation: 32 }, scene);
  ring.position.set(pos.x, pos.y + 0.06, pos.z);
  ring.material = mat;
  ring.isPickable = false;
  activeShockwaves.push({ mesh: ring, mat, life: 0, dur, maxScale });
}

function showXpPop(text, hexColor = "#FFD400") {
  const layer = document.getElementById("bv-xp-layer");
  if (!layer) return;
  const el = document.createElement("div");
  el.className = "bv-xp-pop";
  el.style.setProperty("--xp-col", hexColor);
  el.textContent = text;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

// ── Perfect PBR Animated Model: among_us_perfect.glb ──────────────────────
// Built from the user's uploaded among-us-character.zip (source/1.fbx + 1K PBR
// albedo, metallic/roughness ORM, and normal maps) with 6 smooth looping
// skeletal clips: Idle, Walk (original FBX stride), Run, Jump, Sit, Victory!
async function loadSukuna(scene, shadowGen, onProgress) {
  playerRoot = new B.TransformNode("playerRoot", scene);
  playerRoot.position.set(0, 0, 0);

  charLeanPivot = new B.TransformNode("charLeanPivot", scene);
  charLeanPivot.parent = playerRoot;

  try {
    const res = await bvImportMeshAsync(
      B,
      "",
      "assets/models/",
      "among_us_perfect.glb",
      scene,
      {
        onProgress: (evt) => {
          if (onProgress && evt && evt.lengthComputable && evt.total > 0) {
            onProgress(evt.loaded / evt.total);
          }
        },
      }
    );
    const holder = new B.TransformNode("amongUsHolder", scene);
    holder.parent = charLeanPivot;

    let bodyMeshRef = null;
    const styledMats = new Set();

    res.meshes.forEach((m) => {
      if (!m.parent) m.parent = holder;
      if (m.getTotalVertices() > 0) {
        // NEVER frustum-cull skinned meshes mid-walk!
        m.alwaysSelectAsActiveMesh = true;
        m.isPickable = false;
        m.receiveShadows = true;
        shadowGen.addShadowCaster(m, true);
        bodyMeshRef = m;

        if (m.material && !styledMats.has(m.material)) {
          styledMats.add(m.material);
          m.material.backFaceCulling = true;
          // Crisp glossy vinyl & curved glass visor clearcoat sheen catching skylight reflections!
          if (m.material.albedoTexture) {
            m.material.emissiveTexture = m.material.albedoTexture;
            m.material.emissiveColor = new B.Color3(0.22, 0.22, 0.22);
          }
          if (m.material.clearCoat) {
            m.material.clearCoat.isEnabled = true;
            m.material.clearCoat.intensity = 0.20;
            m.material.clearCoat.roughness = 0.36;
          }
          attachFresnelRim(m.material, "#FFD400", 3.6, 0.16);
          enableSubsurfaceScattering(m.material, "#FF9E80", 0.12, { minThickness: 0.3, maxThickness: 1.2 });
          if ("environmentIntensity" in m.material) m.material.environmentIntensity = 0.65;
        }
      }
    });

    // Map all 6 named skeletal animations & start weighted blending cleanly
    auAnims = {};
    auWeights = {};
    res.animationGroups.forEach((g) => {
      g.stop();
      const key = g.name.toLowerCase();
      const norm = key.includes("walk") ? "walk"
        : key.includes("run") ? "run"
        : key.includes("jump") ? "jump"
        : key.includes("sit") ? "sit"
        : key.includes("victory") ? "victory"
        : key.includes("idle") ? "idle"
        : key;
      auAnims[norm] = g;
      auWeights[norm] = norm === "idle" ? 1.0 : 0.0;
      g.start(true, 1.0);
      g.setWeightForAllAnimatables(norm === "idle" ? 1.0 : 0.0);
    });
    auCurrentAnim = "idle";

    // Visor is -Z in glTF. Babylon GLTFLoader __root__ applies scale(1,1,-1) then rotY(PI),
    // which keeps the visor at (0,0,-1). Rotate holder by Math.PI so visor faces +Z (WASD forward)!
    holder.rotation.y = Math.PI;
    scene.render();
    holder.computeWorldMatrix(true);

    // Measure exact live posed height and scale uniformly to 1.66m grounded at y = 0
    let scale = 8.35;
    if (bodyMeshRef) {
      bodyMeshRef.refreshBoundingInfo(true);
      bodyMeshRef.computeWorldMatrix(true);
      const bi = bodyMeshRef.getBoundingInfo().boundingBox;
      const rawH = bi.maximumWorld.y - bi.minimumWorld.y;
      if (isFinite(rawH) && rawH > 0.02) {
        scale = 1.66 / rawH;
      }
    }
    holder.scaling.setAll(scale);
    holder.computeWorldMatrix(true);
    if (bodyMeshRef) {
      bodyMeshRef.refreshBoundingInfo(true);
      bodyMeshRef.computeWorldMatrix(true);
      const bi2 = bodyMeshRef.getBoundingInfo().boundingBox;
      const cx = (bi2.minimumWorld.x + bi2.maximumWorld.x) / 2;
      const cz = (bi2.minimumWorld.z + bi2.maximumWorld.z) / 2;
      const minY = bi2.minimumWorld.y;
      if (isFinite(cx) && isFinite(minY) && isFinite(cz)) {
        holder.position.set(-cx, -minY, -cz);
      }
    }
    console.log("[BlackVault] Perfect among_us_perfect.glb ready:", {
      scale: Number(scale.toFixed(4)),
      anims: Object.keys(auAnims),
      pos: holder.position.asArray().map((n) => Number(n.toFixed(3))),
    });
  } catch (err) {
    console.error("[BlackVault Babylon] among_us_perfect.glb load failed:", err);
  }

  playerRoot.position.copyFrom(state.pos);
}

// Smooth weighted cross-fade across all 6 real skeletal animations + subtle
// squash/stretch landing impact and velocity-matched stride playback!
function updateSukunaAnimations(dt, targetKey, curSpeed = 0) {
  activeAnimKey = targetKey;
  auAnimPhase += dt;

  // Map gameplay state -> closest skeletal clip
  const desiredClip = targetKey === "sprint" || targetKey === "run" ? "run"
    : targetKey === "walk" ? "walk"
    : targetKey === "jump" || targetKey === "fall" ? "jump"
    : targetKey === "sit" ? "sit"
    : targetKey === "victory" || targetKey === "wave" ? "victory"
    : "idle";
  const targetClip = auAnims[desiredClip] ? desiredClip : (auAnims.idle ? "idle" : Object.keys(auAnims)[0]);

  const blend = 1 - Math.exp(-12.0 * dt);
  for (const name of Object.keys(auAnims)) {
    const g = auAnims[name];
    const targetW = name === targetClip ? 1.0 : 0.0;
    const prevW = auWeights[name] ?? 0;
    const nextW = prevW + (targetW - prevW) * blend;
    auWeights[name] = nextW < 0.005 ? 0 : nextW > 0.995 ? 1 : nextW;
    g.setWeightForAllAnimatables(auWeights[name]);
    if (name === "walk") {
      g.speedRatio = Math.max(0.85, Math.min(1.65, curSpeed / 5.2));
    } else if (name === "run") {
      g.speedRatio = Math.max(0.95, Math.min(1.55, curSpeed / 8.8));
    } else {
      g.speedRatio = 1.0;
    }
  }
  auCurrentAnim = targetClip;

  if (!charLeanPivot) return;
  // Subtle secondary polish only (skeleton handles all leg/torso/backpack/hat animation!)
  let tPitch = 0, tRoll = 0, tY = 0, tScaleY = 1.0;
  if (targetKey === "idle") {
    tY = Math.sin(auAnimPhase * 2.1) * 0.018;
    tScaleY = 1.0 + Math.sin(auAnimPhase * 2.1) * 0.014;
  } else if (targetKey === "land") { tY = -0.06; tScaleY = 0.85; }
  else if (targetKey === "jump") { tScaleY = 1.07; tPitch = -0.05; }
  else if (targetKey === "fall") { tScaleY = 1.04; tPitch = 0.04; }
  else if (targetKey === "sit") { tY = 0.14; }
  else if (targetKey === "walk") { tPitch = 0.03; tRoll = Math.sin(auAnimPhase * 6.5) * 0.018; }
  else if (targetKey === "run") { tPitch = 0.06; tRoll = Math.sin(auAnimPhase * 9.5) * 0.024; }
  else if (targetKey === "sprint") { tPitch = 0.10; tRoll = Math.sin(auAnimPhase * 12.0) * 0.032; }
  const tScaleXZ = 1.0 / Math.sqrt(tScaleY);

  const k = 1 - Math.exp(-15.0 * dt);
  charLeanPivot.rotation.x += (tPitch - charLeanPivot.rotation.x) * k;
  charLeanPivot.rotation.z += (tRoll - charLeanPivot.rotation.z) * k;
  charLeanPivot.position.y += (tY - charLeanPivot.position.y) * k;
  charLeanPivot.scaling.x += (tScaleXZ - charLeanPivot.scaling.x) * k;
  charLeanPivot.scaling.y += (tScaleY - charLeanPivot.scaling.y) * k;
  charLeanPivot.scaling.z += (tScaleXZ - charLeanPivot.scaling.z) * k;
}

// ── Clear, Structured, Beginner-Friendly Python IDE Challenges ────────────
const TASKS = {
  classification: {
    badge: "Data Cleaning",
    title: "Clean Dirty Employee Records",
    summary: "Machine learning models fail on missing values and invalid numbers. Complete clean_data(records) to prepare the roster.",
    steps: [
      "Skip any entry in records where row is None.",
      "Clamp negative salary values (< 0) up to 0.",
      "Trim leading and trailing spaces from row['name'] with .strip().",
      "Return the new list of cleaned dictionaries.",
    ],
    checks: [
      (c) => /if\s+.*None/.test(c) || (c.includes("is not None")),
      (c) => (c.includes("max(") && c.includes("0")) || /<\s*0/.test(c),
      (c) => c.includes(".strip("),
      (c) => /return\s+\w+/.test(c),
    ],
    exampleIn:  `[{"name": " Bob ", "salary": -500}, None]`,
    exampleOut: `[{"name": "Bob", "salary": 0}]`,
    code: `# Room 1 — Data Cleaning Challenge
raw_records = [
    {"name": "  Alice  ", "salary": 75000, "dept": "Engineering"},
    None,
    {"name": "Bob",       "salary": -500,  "dept": "Finance"},
    {"name": "  Carol ",  "salary": 62000, "dept": "HR"},
]

def clean_data(records):
    cleaned = []
    # TODO: loop through records, skip None, fix salary < 0, strip name
    return cleaned
`,
    cols: ["name", "salary", "dept"],
    rows: [["  Alice  ", 75000, "Engineering"], ["None", "(skip)", "—"], ["Bob", -500, "Finance"], ["  Carol ", 62000, "HR"]],
    meta: "4 rows · 1 None · 1 negative salary · 2 padded names",
    hint: "Try: if row is None: continue  →  salary = max(0, row['salary'])  →  name = row['name'].strip()",
    diagnose: (c) => {
      const issues = [];
      if (!/for\s+\w+\s+in/.test(c) && !c.includes("[")) issues.push("Loop through `records` to inspect each row.");
      if (!c.includes("None")) issues.push("Filter out `None` entries (`if row is None: continue`).");
      if (!c.includes("0") && !c.includes("max(")) issues.push("Clamp negative salaries to `0`.");
      if (!c.includes(".strip(")) issues.push("Trim whitespace from names using `.strip()`.");
      if (!c.includes("return")) issues.push("Return your cleaned list at the end.");
      return issues;
    },
  },
  regression: {
    badge: "Feature Scaling",
    title: "Normalize Network Transfer Speeds",
    summary: "Scale raw throughput values into the standard [0.0, 1.0] range using Min-Max normalization.",
    steps: [
      "Compute min_val = np.min(data) and max_val = np.max(data).",
      "Apply formula: (data - min_val) / (max_val - min_val).",
      "Return the normalized NumPy array.",
    ],
    checks: [
      (c) => c.includes("min") && c.includes("max"),
      (c) => c.includes("/") || c.includes("MinMaxScaler"),
      (c) => /return\s+/.test(c),
    ],
    exampleIn:  `np.array([10.0, 30.0, 60.0, 100.0])`,
    exampleOut: `array([0.0, 0.22, 0.56, 1.0])`,
    code: `# Room 2 — Min-Max Feature Scaling
import numpy as np
raw_speeds = np.array([10.0, 30.0, 60.0, 100.0])

def normalize_features(data):
    # TODO: Return (data - np.min(data)) / (np.max(data) - np.min(data))
    pass
`,
    cols: ["packet_id", "raw_mbps", "expected"],
    rows: [[1, 10.0, 0.0], [2, 30.0, 0.22], [3, 60.0, 0.56], [4, 100.0, 1.0]],
    meta: "4 rows · range [10, 100] → [0.0, 1.0]",
    hint: "Use `return (data - np.min(data)) / (np.max(data) - np.min(data))`.",
    diagnose: (c) => {
      const issues = [];
      if (!c.includes("min") || !c.includes("max")) {
        if (!c.includes("MinMaxScaler")) issues.push("Use `np.min(data)` and `np.max(data)` (or `MinMaxScaler`).");
      }
      if (!c.includes("return")) issues.push("Return the scaled array.");
      return issues;
    },
  },
  clustering: {
    badge: "Threat Thresholding",
    title: "Classify Network Signal Threats",
    summary: "Convert continuous signal intensities into binary Threat (1) vs Safe (0) flags.",
    steps: [
      "Compare each value in signals against threshold (default 50).",
      "Return 1 where signal > threshold, otherwise 0.",
    ],
    checks: [
      (c) => c.includes(">"),
      (c) => /return\s+/.test(c),
    ],
    exampleIn:  `[15, 82, 45, 99]`,
    exampleOut: `[0, 1, 0, 1]`,
    code: `# Room 3 — Threat Thresholding
import numpy as np
signals = np.array([15, 82, 45, 99, 12, 67])

def classify_threats(signals, threshold=50):
    # TODO: Return (signals > threshold).astype(int)
    pass
`,
    cols: ["signal_id", "intensity", "label"],
    rows: [[101, 15, 0], [102, 82, 1], [103, 45, 0], [104, 99, 1]],
    meta: "4 rows · threshold = 50",
    hint: "One line works: `return (signals > threshold).astype(int)`.",
    diagnose: (c) => {
      const issues = [];
      if (!c.includes(">")) issues.push("Check `signals > threshold`.");
      if (!c.includes("return")) issues.push("Return the binary 0/1 array.");
      return issues;
    },
  },
  anomaly: {
    badge: "Anomaly Detection",
    title: "Catch Overheating Server Spikes",
    summary: "Filter sensor readings to isolate temperatures exceeding the safe ceiling of 80.0 °C.",
    steps: [
      "Keep only readings strictly greater than max_safe (80.0).",
      "Return the filtered array of overheating spikes.",
    ],
    checks: [
      (c) => c.includes(">"),
      (c) => /return\s+/.test(c),
    ],
    exampleIn:  `[42.0, 95.0, 43.2, 88.4]`,
    exampleOut: `[95.0, 88.4]`,
    code: `# Room 4 — Overheating Anomaly Filter
import numpy as np
temps = np.array([42.0, 45.5, 95.0, 43.2, 88.4, 41.0])

def detect_temperature_spikes(temps, max_safe=80.0):
    # TODO: Return temps[temps > max_safe]
    pass
`,
    cols: ["sensor", "temp_c", "status"],
    rows: [["S1", 42.0, "NORMAL"], ["S3", 95.0, "ANOMALY"], ["S5", 88.4, "ANOMALY"]],
    meta: "6 readings · 2 thermal anomalies (> 80°C)",
    hint: "Boolean indexing solves it: `return temps[temps > max_safe]`.",
    diagnose: (c) => {
      const issues = [];
      if (!c.includes(">")) issues.push("Filter values using `> max_safe`.");
      if (!c.includes("return")) issues.push("Return the filtered spikes.");
      return issues;
    },
  },
  mystery: {
    badge: "Model Evaluation",
    title: "Compute Master Vault Accuracy",
    summary: "Calculate the fraction of model predictions matching ground-truth security clearances.",
    steps: [
      "Compare y_true == y_pred element-wise.",
      "Compute and return the mean fraction as a float.",
    ],
    checks: [
      (c) => c.includes("==") || c.includes("accuracy_score"),
      (c) => /return\s+/.test(c),
    ],
    exampleIn:  `y_true=[1,0,1], y_pred=[1,1,1]`,
    exampleOut: `0.6667`,
    code: `# Room 5 — Master Vault Evaluation
import numpy as np
y_true = np.array([1, 0, 1, 1, 0, 1])
y_pred = np.array([1, 0, 1, 0, 0, 1])

def calculate_accuracy(y_true, y_pred):
    # TODO: Return np.mean(y_true == y_pred)
    pass
`,
    cols: ["sample", "y_true", "y_pred", "match"],
    rows: [[1, 1, 1, "MATCH"], [4, 1, 0, "DIFF"], [6, 1, 1, "MATCH"]],
    meta: "6 samples · 5 matches · expected 0.8333",
    hint: "Try: `return np.mean(y_true == y_pred)`.",
    diagnose: (c) => {
      const issues = [];
      if (!c.includes("==") && !c.includes("accuracy_score")) issues.push("Compare `y_true == y_pred` (or use `accuracy_score`).");
      if (!c.includes("return")) issues.push("Return the computed accuracy score.");
      return issues;
    },
  },
};

function initMonaco() {
  if (monacoReady) return Promise.resolve();
  return new Promise((resolve) => {
    if (typeof window.require === "undefined") { resolve(); return; }
    window.require.config({ paths: { vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs" } });
    window.require(["vs/editor/editor.main"], () => {
      window.monaco.editor.defineTheme("blackvault-obsidian", {
        base: "vs-dark", inherit: true,
        rules: [
          { token: "comment", foreground: "7C7C7C", fontStyle: "italic" },
          { token: "keyword", foreground: "FFD400", fontStyle: "bold" },
          { token: "string", foreground: "A3E635" },
          { token: "number", foreground: "FFBA42" },
          { token: "type", foreground: "FFD400" },
          { token: "identifier", foreground: "F2EDE4" },
        ],
        colors: {
          "editor.background": "#0E0E0E",
          "editor.foreground": "#F2EDE4",
          "editor.lineHighlightBackground": "#161616",
          "editorCursor.foreground": "#FFD400",
          "editor.selectionBackground": "#FFD40038",
        },
      });
      monacoReady = true;
      resolve();
    });
  });
}

function getEditorCode() {
  if (monacoEditor) return monacoEditor.getValue();
  const ta = document.getElementById("code-editor-textarea");
  return ta ? ta.value : "";
}

function setEditorCode(code) {
  if (monacoEditor) monacoEditor.setValue(code);
  else {
    const ta = document.getElementById("code-editor-textarea");
    if (ta) ta.value = code;
  }
}

function stripPyComments(src) {
  const noComments = String(src || "").replace(/#.*$/gm, "");
  const defIdx = noComments.indexOf("def ");
  return defIdx >= 0 ? noComments.slice(defIdx) : noComments;
}

function updateLiveChecklist(doorKey, code) {
  const task = TASKS[doorKey];
  if (!task || !task.checks) return;
  const cleanCode = stripPyComments(code);
  const items = document.querySelectorAll("#problem-statement .ps-list li");
  items.forEach((li, idx) => {
    const fn = task.checks[idx];
    const ok = typeof fn === "function" && fn(cleanCode);
    li.classList.toggle("done", ok);
  });
}

async function openTerminal(doorKey) {
  if (Date.now() < state.lockoutUntil) return;
  activeDoorKey = doorKey;
  state.isTerminalOpen = true;
  attemptsRemaining = 3;
  timeRemaining = 600;
  if (document.exitPointerLock) try { document.exitPointerLock(); } catch {}

  const ide = document.getElementById("pycharm-ide");
  if (ide) { ide.classList.remove("hidden"); ide.classList.add("waking-up"); }

  // Non-blocking FastAPI live backend status probe (never blocks IDE if offline!)
  const beTag = document.getElementById("ide-backend-status");
  if (beTag) beTag.textContent = "Checking FastAPI...";
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
  if (ac) setTimeout(() => ac.abort(), 1400);
  fetch("http://localhost:8000/api/health", ac ? { signal: ac.signal } : {})
    .then((r) => {
      state.backendOnline = r.ok;
      if (beTag) beTag.textContent = r.ok ? "FastAPI · Online" : "Local Sandbox";
    })
    .catch(() => {
      state.backendOnline = false;
      if (beTag) beTag.textContent = "Local Sandbox";
    });

  await initMonaco();
  const task = TASKS[doorKey] || TASKS.classification;

  document.getElementById("ide-tab-label").textContent = `${doorKey}_task.py`;
  document.getElementById("task-badge-label").textContent = task.badge;
  const psEl = document.getElementById("problem-statement");
  psEl.classList.add("structured");
  psEl.innerHTML = `<div class="ps-heading">${task.title}</div><p class="ps-summary">${task.summary}</p><ol class="ps-list">${task.steps.map((s) => `<li>${s}</li>`).join("")}</ol>`;
  const exEl = document.getElementById("terminal-example");
  if (exEl) {
    exEl.innerHTML = `<span class="ex-label">Example</span><div>In: <code>${task.exampleIn}</code></div><div class="ex-out">Out: <code>${task.exampleOut}</code></div>`;
    exEl.classList.remove("hidden");
  }
  const hintEl = document.getElementById("terminal-hint");
  if (hintEl) {
    hintEl.textContent = `Hint: ${task.hint}`;
    hintEl.classList.toggle("hidden", !state.hintsUnlocked[doorKey]);
  }

  document.getElementById("terminal-attempts").textContent = `Trials: 3 / 3`;
  document.getElementById("dataset-stats").textContent = task.meta;
  document.querySelector("#dataset-table thead").innerHTML = `<tr>${task.cols.map((c) => `<th>${c}</th>`).join("")}</tr>`;
  document.querySelector("#dataset-table tbody").innerHTML = task.rows.map((r) => `<tr>${r.map((v) => v === "None" || v === "ANOMALY" || (typeof v === "number" && v < 0) ? `<td><span class="nan-val">${v}</span></td>` : `<td>${v}</td>`).join("")}</tr>`).join("");
  document.getElementById("terminal-result").innerHTML = `<div class="console-line info"><span class="console-tag hint">READY</span>Read the steps on the left, finish the function, and press Ctrl+Enter.</div>`;

  const code = drafts[doorKey] ?? task.code;
  const container = document.getElementById("code-editor-container");
  if (monacoEditor) {
    monacoEditor.setValue(code);
    requestAnimationFrame(() => { monacoEditor.layout(); monacoEditor.focus(); });
  } else if (monacoReady && window.monaco) {
    container.innerHTML = "";
    monacoEditor = window.monaco.editor.create(container, {
      value: code, language: "python", theme: "blackvault-obsidian",
      fontSize: 14, lineHeight: 22, fontFamily: "'JetBrains Mono', monospace",
      minimap: { enabled: false }, scrollBeyondLastLine: false, padding: { top: 14 },
    });
    monacoEditor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyCode.Enter, () => submitCode());
    monacoEditor.onDidChangeModelContent(() => {
      if (activeDoorKey) updateLiveChecklist(activeDoorKey, monacoEditor.getValue());
    });
  } else {
    container.innerHTML = `<textarea id="code-editor-textarea" class="fallback-editor">${code}</textarea>`;
    document.getElementById("code-editor-textarea")?.addEventListener("input", (e) => {
      if (activeDoorKey) updateLiveChecklist(activeDoorKey, e.target.value);
    });
  }
  updateLiveChecklist(doorKey, code);

  updateTimerRing(1.0);
  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    timeRemaining = Math.max(0, timeRemaining - 1);
    const m = Math.floor(timeRemaining / 60), s = timeRemaining % 60;
    document.getElementById("terminal-timer").textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    updateTimerRing(timeRemaining / 600);
  }, 1000);
}

function closeTerminal() {
  if (activeDoorKey) drafts[activeDoorKey] = getEditorCode();
  state.isTerminalOpen = false;
  clearInterval(timerInterval);
  document.getElementById("pycharm-ide")?.classList.add("hidden");
}

function submitCode(scene) {
  if (!activeDoorKey) return;
  const task = TASKS[activeDoorKey];
  const code = getEditorCode();
  const out = document.getElementById("terminal-result");
  const issues = task.diagnose(stripPyComments(code));

  if (issues.length === 0) {
    const key = activeDoorKey;
    const d = doors[key];
    const stars = attemptsRemaining === 3 ? 3 : attemptsRemaining === 2 ? 2 : 1;
    out.innerHTML += `<div class="console-line success"><span class="console-tag ok">PASS</span>Verified with ${starSvgs(stars, 3)} Unlocking bulkhead door…</div>`;
    onPuzzlePassed(stars);
    maybeShowAchievement(key, stars);

    if (!state.cleared.includes(key)) {
      state.cleared.push(key);
      state.xp += stars * 150;
    }
    state.stars[key] = Math.max(state.stars[key] || 0, stars);
    state.times[key] = 600 - timeRemaining;
    // Turn this floor's animated guide chevrons emerald green pointing right into the open Lift!
    for (let ci = 0; ci < customRoomAnims.length; ci++) {
      const ca = customRoomAnims[ci];
      if (ca.kind === "chevrons" && ca.floor === d?.floor && ca.mat) {
        ca.mat.albedoColor = B.Color3.FromHexString("#22C55E");
        ca.mat.emissiveColor = B.Color3.FromHexString("#22C55E").scale(1.35);
      }
    }

    if (d && !d.isOpen) {
      d.isOpen = true;
      playDoorSlideSFX();
      d.seamMat.emissiveColor = B.Color3.FromHexString("#22C55E").scale(1.6);
      d.seamMat.albedoColor = B.Color3.FromHexString("#22C55E");
      if (scene) {
        spawnUnlockSparks(scene, new B.Vector3(-1.8, d.floorY + 2.0, LIFT_Z - 0.4), "#22C55E");
        spawnUnlockSparks(scene, new B.Vector3( 1.8, d.floorY + 2.0, LIFT_Z - 0.4), "#22C55E");
        spawnShockwave(scene, new B.Vector3(0, d.floorY, LIFT_Z - 0.5), "#22C55E", 9.5, 0.72);
        spawnShockwave(scene, new B.Vector3(0, d.floorY, LIFT_Z - 0.5), "#FFD400", 6.2, 0.50);
      }
      state.fovKick = 0.08;
      state.shakeTimer = 0.22;
      state.doorFocusTimer = 1.65;
      state.doorFocusTarget = new B.Vector3(0, d.floorY + 2.2, LIFT_Z);
    }
    showXpPop(`+${stars * 150} XP · LIFT OPEN`, "#22C55E");

    if (d && d.floor < 5) {
      state.maxUnlockedFloor = Math.max(state.maxUnlockedFloor, d.floor + 1);
    }
    const nextIdx = ROOMS.findIndex((r) => !state.cleared.includes(r.key));
    state.activeIdx = nextIdx === -1 ? ROOMS.length - 1 : nextIdx;
    positionObjectiveDiamond();
    updateHud();
    try { setRoomAmbient(ROOMS[state.currentFloor - 1].key); } catch {}
    state.victoryTimer = 2.8;

    setTimeout(() => {
      closeTerminal();
      const banner = document.getElementById("sector-cleared-banner");
      if (banner) {
        const nextFloor = Math.min(5, (d?.floor || 1) + 1);
        document.getElementById("cleared-title").textContent = d?.floor === 5
          ? `VAULT CLEARED — ${stars}/3 Stars`
          : `${d?.room?.code || ""} CLEARED — LIFT TO ${nextFloor}F OPEN!`;
        const descEl = document.getElementById("cleared-desc");
        if (descEl) descEl.textContent = d?.floor === 5
          ? "All 5 floors mastered. Launching rooftop celebration!"
          : `Head to the North Lift doors and press E to ride up to ${nextFloor}F.`;
        banner.classList.remove("hidden");
        setTimeout(() => banner.classList.add("hidden"), 4600);
      }
      if (state.cleared.length >= ROOMS.length) {
        setTimeout(() => triggerFinale(() => showCompleteModal()), 1600);
      }
    }, 350);
  } else {
    attemptsRemaining--;
    onPuzzleFailed();
    document.getElementById("terminal-attempts").textContent = `Trials: ${attemptsRemaining} / 3`;
    out.innerHTML += `<div class="console-line error"><span class="console-tag fail">FIX</span>${issues.join(" ")}</div>`;
    if (attemptsRemaining === 1) document.getElementById("terminal-hint")?.classList.remove("hidden");
    if (attemptsRemaining <= 0) { state.lockoutUntil = Date.now() + 4000; closeTerminal(); }
  }
}

function showCompleteModal() {
  const total = Object.values(state.stars).reduce((a, b) => a + b, 0);
  document.getElementById("level-complete-summary").textContent = `All 5 sectors cleared — ${total} / 15 stars earned.`;
  document.getElementById("level-results-grid").innerHTML = ROOMS.map((r) => {
    const s = state.stars[r.key] || 0;
    return `<div class="result-row"><span class="result-door">${r.key.toUpperCase()}</span><span class="result-stars">${starSvgs(s, 3)}</span></div>`;
  }).join("");
  document.getElementById("level-complete").classList.remove("hidden");
  document.getElementById("level-complete").classList.add("animate-in");
}

function updateBreachStrip() {
  const strip = document.getElementById("hud-breach-strip");
  if (!strip) return;
  strip.classList.toggle("hidden", state.currentFloor !== 1);
  const ph = state.breachPhase;
  const sJ = document.getElementById("hb-jali");
  const sR = document.getElementById("hb-rope");
  const sC = document.getElementById("hb-climb");
  if (sJ) {
    sJ.className = `hb-step ${ph === "jali_locked" || ph === "removing_jali" ? "active" : "done"}`;
  }
  if (sR) {
    sR.className = `hb-step ${ph === "jali_removed" || ph === "installing_rope" ? "active" : (ph === "rope_ready" || ph === "climbing_up" || ph === "on_loft" || ph === "climbing_down") ? "done" : ""}`;
  }
  if (sC) {
    sC.className = `hb-step ${hallBreach?.isKeyCollected?.() ? "done" : (ph === "rope_ready" || ph === "climbing_up" || ph === "on_loft") ? "active" : ""}`;
  }
}

function updateHud() {
  updateBreachStrip();
  const curRoom = ROOMS[state.currentFloor - 1] || ROOMS[0];
  const total = Object.values(state.stars).reduce((a, b) => a + b, 0);
  const rem = ROOMS.length - state.cleared.length;
  const pill = document.getElementById("hud-floor-pill");
  if (pill) pill.textContent = curRoom.code;
  const intelSet = state.intelByFloor[state.currentFloor];
  const intelPill = document.getElementById("hud-intel-pill");
  if (intelPill) intelPill.textContent = `${intelSet ? intelSet.size : 0}/2 INTEL`;
  const xpPill = document.getElementById("hud-xp-pill");
  if (xpPill) xpPill.textContent = `${state.xp} XP`;
  document.getElementById("level-label").textContent = curRoom.label;
  document.getElementById("stars-total").innerHTML = `${ICON_STAR_FILLED} ${total} / 15`;
  document.getElementById("doors-remaining").textContent = rem === 0 ? "All 5 floors cleared!" : `Floors left: ${rem}`;
  document.querySelectorAll("#hud-room-track .room-seg").forEach((seg) => {
    const k = seg.dataset.room;
    seg.classList.toggle("cleared", state.cleared.includes(k));
    seg.classList.toggle("active", k === curRoom.key);
  });
}

// ── Main Boot & Parallelized Babylon.js Engine Init ───────────────────────
(async () => {
  bootCtrl = initInteractiveBoot();
  const bjsVer = getBabylonVersionLabel(B);
  setBoot(14, `Initializing ${bjsVer} WebGL2 engine…`, 0);
  console.info(`[BlackVault] Runtime: ${bjsVer}`);
  const engine = new B.Engine(canvas, true, {
    preserveDrawingBuffer: false,
    stencil: false,
    antialias: true,
    powerPreference: "high-performance",
  });
  engine.setHardwareScalingLevel(1.0);
  engine.enableOfflineSupport = false;

  const scene = new B.Scene(engine);
  scene.skipPointerMovePicking = true;
  scene.performancePriority = B.ScenePerformancePriority ? B.ScenePerformancePriority.Intermediate : 1;
  scene.clearColor = new B.Color4(0.055, 0.055, 0.055, 1.0);
  scene.fogMode = B.Scene.FOGMODE_EXP2;
  scene.fogColor = new B.Color3(0.075, 0.075, 0.082);
  scene.fogDensity = 0.0036;
  applyBiomeHDRI(scene, 0, 128); // 128px float/HDR biome IBL with GI bounce lobes!

  const camera = new B.FreeCamera("mainCam", new B.Vector3(0, 2.55, -6.55), scene);
  camera.fov = 0.94; camera.minZ = 0.15; camera.maxZ = 560;

  setBoot(32, "Calibrating studio IBL & tight ACES shadows…", 1);
  const hemi = new B.HemisphericLight("hemi", new B.Vector3(0, 1, 0), scene);
  hemi.intensity = 0.82;
  hemi.diffuse = new B.Color3(0.95, 0.97, 1.0);
  hemi.groundColor = new B.Color3(0.30, 0.31, 0.35);

  const keyLight = new B.DirectionalLight("keyDir", new B.Vector3(-0.35, -0.82, 0.45), scene);
  keyLight.position.set(16, 26, 12); keyLight.intensity = 1.48;
  keyLight.diffuse = new B.Color3(1.0, 0.95, 0.86);

  // Stabilized 3-Cascade Shadow Maps (CSM: razor-sharp foreground + full-campus shadow coverage!)
  const shadowGen = createCascadedDirectionalShadows(keyLight, {
    mapSize: 1024,
    cascades: 3,
    lambda: 0.68,
    maxZ: 140,
    quality: B.ShadowGenerator.QUALITY_MEDIUM,
    darkness: 0.28,
    refreshRate: 2,
  });
  const sm = shadowGen.getShadowMap ? shadowGen.getShadowMap() : null;

  // Babylon.js Post-Processing Pipeline (Crisp FXAA + subtle Sharpen + selective Bloom!)
  let renderPipeline = null;
  try {
    if (B.DefaultRenderingPipeline) {
      renderPipeline = new B.DefaultRenderingPipeline("bvHqPipeline", false, scene, [camera]);
      renderPipeline.fxaaEnabled = true;
      renderPipeline.sharpenEnabled = true;
      renderPipeline.sharpen.edgeAmount = 0.16;
      renderPipeline.bloomEnabled = true;
      renderPipeline.bloomThreshold = 0.90;
      renderPipeline.bloomWeight = 0.14;
      renderPipeline.bloomKernel = 32;
      renderPipeline.bloomScale = 0.5;
      renderPipeline.imageProcessingEnabled = false;
    }
  } catch {
    renderPipeline = null;
  }

  // Quarter-res selective GlowLayer gives luminous AAA bloom on signage, holograms & LEDs at <0.5ms!
  const glowLayer = new B.GlowLayer("bvGlow", scene, { mainTextureRatio: 0.25, blurKernelSize: 28 });
  glowLayer.intensity = 0.44;

  // Real half-res SSAO2 Ambient Occlusion (linked to Pause Menu Render Quality toggle!)
  const ssaoPipeline = createHalfResSSAO(scene, camera, { ssaoRatio: 0.5, radius: 1.35, strength: 0.65, samples: 12 });

  // Low-range rim/specular fill following the crewmate so suit & visor always pop cinematically!
  const playerFill = new B.PointLight("playerFill", new B.Vector3(0, 3.0, -4.0), scene);
  playerFill.intensity = 0.62;
  playerFill.range = 9.0;
  playerFill.diffuse = new B.Color3(1.0, 0.96, 0.88);

  const FLOOR_MOODS = {
    0: { clear: [0.54, 0.72, 0.90], fog: [0.80, 0.87, 0.94], fogD: 0.0009, hemiD: [0.86, 0.93, 1.0], hemiG: [0.40, 0.39, 0.36], hemiI: 0.84, keyD: [1.0, 0.96, 0.88], keyI: 1.42, glow: 0.06 },
    1: { clear: [0.16, 0.20, 0.26], fog: [0.76, 0.80, 0.85], fogD: 0.0018, hemiD: [1.0, 0.98, 0.94], hemiG: [0.56, 0.54, 0.50], hemiI: 1.16, keyD: [1.0, 0.95, 0.86], keyI: 1.82, glow: 0.24 },
    2: { clear: [0.055, 0.038, 0.024], fog: [0.105, 0.072, 0.045], fogD: 0.0062, hemiD: [1.0, 0.82, 0.60], hemiG: [0.24, 0.16, 0.10], hemiI: 0.76, keyD: [1.0, 0.74, 0.36], keyI: 1.62, glow: 0.46 },
    3: { clear: [0.030, 0.058, 0.085], fog: [0.048, 0.090, 0.135], fogD: 0.0052, hemiD: [0.84, 0.96, 1.0], hemiG: [0.20, 0.30, 0.38], hemiI: 0.88, keyD: [0.68, 0.92, 1.0], keyI: 1.48, glow: 0.44 },
    4: { clear: [0.068, 0.024, 0.034], fog: [0.115, 0.038, 0.056], fogD: 0.0068, hemiD: [1.0, 0.74, 0.78], hemiG: [0.24, 0.10, 0.14], hemiI: 0.72, keyD: [1.0, 0.42, 0.50], keyI: 1.60, glow: 0.50 },
    5: { clear: [0.042, 0.028, 0.082], fog: [0.068, 0.044, 0.135], fogD: 0.0058, hemiD: [0.92, 0.82, 1.0], hemiG: [0.22, 0.14, 0.34], hemiI: 0.82, keyD: [0.80, 0.62, 1.0], keyI: 1.68, glow: 0.54 },
  };
  const applyFloorMood = (floorOrZero) => {
    const m = FLOOR_MOODS[floorOrZero] || FLOOR_MOODS[1];
    scene.clearColor.set(m.clear[0], m.clear[1], m.clear[2], 1.0);
    scene.fogColor.set(m.fog[0], m.fog[1], m.fog[2]);
    scene.fogDensity = m.fogD;
    hemi.diffuse.set(m.hemiD[0], m.hemiD[1], m.hemiD[2]);
    hemi.groundColor.set(m.hemiG[0], m.hemiG[1], m.hemiG[2]);
    hemi.intensity = m.hemiI;
    keyLight.diffuse.set(m.keyD[0], m.keyD[1], m.keyD[2]);
    keyLight.intensity = m.keyI;
    glowLayer.intensity = m.glow;
    playerFill.diffuse.set(m.keyD[0], m.keyD[1], m.keyD[2]);
    const accent = floorOrZero > 0 && ROOMS[floorOrZero - 1] ? ROOMS[floorOrZero - 1].color : "#FFD400";
    document.documentElement.style.setProperty("--bv-floor-accent", accent);
    applyBiomeHDRI(scene, floorOrZero, 128);
  };

  // Single-pass native ACES Filmic grading (keeps highlights rich & cinema crisp!)
  applyFilmicColorGrading(scene, "daylight");
  scene.imageProcessingConfiguration.exposure = 1.06;
  scene.imageProcessingConfiguration.contrast = 1.10;
  scene.imageProcessingConfiguration.applyByPostProcess = false;

  // START BOTH GLB DOWNLOADS IN PARALLEL while office geometry & exterior build!
  const avatarPromise = loadSukuna(scene, shadowGen, (frac) => {
    setBoot(52 + frac * 26, `Streaming animated crewmate… ${Math.round(frac * 100)}%`, 3);
  });
  const pcAssetPromise = bvLoadAssetContainerAsync(B, "assets/models/", "gaming_setup_opt.glb", scene)
    .catch((err) => {
      console.warn("[BlackVault] gaming_setup_opt.glb load skipped:", err);
      return null;
    });
  const plantAssetPromise = bvLoadAssetContainerAsync(B, "assets/models/", "indoor_plant.glb", scene)
    .catch((err) => {
      console.warn("[BlackVault] indoor_plant.glb load skipped:", err);
      return null;
    });

  setBoot(48, "Assembling skylight atrium & 5 HQ wings…", 2);
  const mats = createMaterials(scene);
  const auroraMat = createAuroraShader(scene);
  buildTower(scene, mats, shadowGen, auroraMat);
  const motesPS = createAmbientMotes(scene);

  const syncFloorVisibility = (activeFloorOrZero) => {
    for (let f = 1; f <= ROOMS.length; f++) {
      if (floorRoots[f]) floorRoots[f].setEnabled(activeFloorOrZero === f);
    }
    for (let i = 0; i < plantAnimEntries.length; i++) {
      const pe = plantAnimEntries[i];
      const active = pe.floor === activeFloorOrZero;
      pe.groups.forEach((g) => {
        if (active && !g.isPlaying) { g.speedRatio = pe.speed; g.play(true); }
        else if (!active && g.isPlaying) g.pause();
      });
    }
    const showHelpers = activeFloorOrZero > 0;
    if (contactShadow) contactShadow.setEnabled(showHelpers);
    if (landingRing) landingRing.setEnabled(showHelpers);
    if (motesPS) {
      if (showHelpers) {
        motesPS.emitter.y = FLOOR_Y(activeFloorOrZero) + 3.0;
        if (!motesPS.isStarted()) motesPS.start();
      } else if (motesPS.isStarted()) {
        motesPS.stop();
      }
    }
  };

  // Soft grounded contact shadow decal & subtle expanding landing floor ring
  const cShadowMat = new B.StandardMaterial("cShadowMat", scene);
  const cShadowTex = makeContactShadowTexture(scene);
  cShadowMat.diffuseTexture = cShadowTex;
  cShadowMat.opacityTexture = cShadowTex;
  cShadowMat.disableLighting = true;
  cShadowMat.zOffset = -2;
  contactShadow = B.MeshBuilder.CreatePlane("contactShadow", { size: 1.55 }, scene);
  contactShadow.rotation.x = Math.PI / 2;
  contactShadow.position.set(state.pos.x, 0.018, state.pos.z);
  contactShadow.material = cShadowMat;
  contactShadow.isPickable = false;

  const lRingMat = new B.PBRMaterial("lRingMat", scene);
  lRingMat.albedoColor = B.Color3.FromHexString("#FFD400");
  lRingMat.emissiveColor = B.Color3.FromHexString("#FFD400").scale(0.65);
  lRingMat.alpha = 0.0;
  landingRing = B.MeshBuilder.CreateTorus("landingRing", { diameter: 0.9, thickness: 0.035, tessellation: 28 }, scene);
  landingRing.position.set(state.pos.x, 0.025, state.pos.z);
  landingRing.material = lRingMat;
  landingRing.isPickable = false;

  // Build isolated exterior campus & corporate tower wrapper (disabled after intro -> 0 FPS cost!)
  const exterior = buildBlackVaultExterior(scene, mats);

  setBoot(72, "Mounting computers & rigged animated plants across 5 floors…", 3);
  const [, pcContainer, plantContainer] = await Promise.all([avatarPromise, pcAssetPromise, plantAssetPromise]);
  if (pcContainer) {
    // Apply live glowing BlackVault code texture onto the curved ultrawide Screen material (safe after mats init!)
    const codeTex = mats.codeScr.diffuseTexture;
    pcContainer.materials.forEach((m) => {
      if ((m.name || "").toLowerCase().includes("screen")) {
        if ("albedoTexture" in m) {
          m.albedoTexture = codeTex; m.emissiveTexture = codeTex;
          m.emissiveColor = new B.Color3(0.84, 0.88, 0.92); m.roughness = 0.14;
        } else if ("diffuseTexture" in m) {
          m.diffuseTexture = codeTex; m.emissiveTexture = codeTex;
          m.emissiveColor = new B.Color3(0.84, 0.88, 0.92);
        }
      }
    });
    pcSetupPlacements.forEach((cfg, idx) => {
      const fRoot = floorRoots[cfg.floor];
      if (!fRoot) return;
      const inst = pcContainer.instantiateModelsToScene((name) => `${name}_pc${idx}`, false, { doNotInstantiate: false });
      const holder = new B.TransformNode(`gamingRig_${cfg.floor}_${idx}`, scene);
      holder.parent = fRoot;
      holder.position.set(cfg.x, 0, cfg.z);
      holder.rotation.y = cfg.rotY;
      holder.scaling.setAll(cfg.scale);
      inst.rootNodes.forEach((rn) => {
        rn.parent = holder;
        rn.getChildMeshes(false).forEach((m) => {
          m.isPickable = false;
          m.receiveShadows = true;
          if (cfg.isTerminal) shadowGen.addShadowCaster(m, false);
        });
      });
    });
    console.log(`[BlackVault] Mounted ${pcSetupPlacements.length} instanced gaming_setup_opt.glb rigs across 5 floors!`);
  }
  if (plantContainer) {
    // Measure normalized height once from the container meshes so every plant stands ~2.2m tall at y = 0
    let pMinY = Infinity, pMaxY = -Infinity;
    plantContainer.meshes.forEach((m) => {
      if (m.getTotalVertices() > 0) {
        m.computeWorldMatrix(true);
        m.refreshBoundingInfo(true);
        const bb = m.getBoundingInfo().boundingBox;
        pMinY = Math.min(pMinY, bb.minimumWorld.y);
        pMaxY = Math.max(pMaxY, bb.maximumWorld.y);
      }
    });
    const rawH = pMaxY - pMinY;
    const baseScale = isFinite(rawH) && rawH > 0.1 ? 2.25 / rawH : 0.33;
    const baseOffsetY = isFinite(pMinY) ? -pMinY * baseScale : 0;
    plantContainer.meshes.forEach((pm) => {
      if (pm.material && /leaf|foliage|plant|green/i.test(pm.material.name || "")) {
        enableSubsurfaceScattering(pm.material, "#7DE07A", 0.72);
      }
    });

    plantPlacements.forEach((cfg, idx) => {
      const fRoot = floorRoots[cfg.floor];
      if (!fRoot) return;
      const inst = plantContainer.instantiateModelsToScene((name) => `${name}_pl${idx}`, false, { doNotInstantiate: true });
      const holder = new B.TransformNode(`indoorPlant_${cfg.floor}_${idx}`, scene);
      holder.parent = fRoot;
      const s = baseScale * cfg.scale;
      holder.position.set(cfg.x, baseOffsetY * cfg.scale, cfg.z);
      holder.rotation.y = (idx * 1.9) % (Math.PI * 2);
      holder.scaling.setAll(s);
      inst.rootNodes.forEach((rn) => {
        rn.parent = holder;
        rn.getChildMeshes(false).forEach((m) => {
          m.isPickable = false;
          m.receiveShadows = true;
          m.alwaysSelectAsActiveMesh = false;
        });
      });
      const speed = 0.55 + (idx % 4) * 0.10;
      const groups = inst.animationGroups || [];
      groups.forEach((g) => {
        g.start(true, speed);
        const span = Math.max(1, g.to - g.from);
        g.goToFrame(g.from + ((idx * 0.27) % 1) * span);
        g.pause();
      });
      plantAnimEntries.push({ floor: cfg.floor, speed, groups });
    });
    console.log(`[BlackVault] Mounted ${plantPlacements.length} rigged animated indoor_plant.glb plants across 5 floors!`);
  }

  setBoot(94, "Freezing static materials & lighting…", 4);
  updateHud();
  // Freeze all static materials for maximum FPS!
  scene.materials.forEach((m) => {
    const keepDynamic = m === auroraMat || m === lRingMat || m === exterior.skyMat || m.name.startsWith("seam_") || m.name.startsWith("chevMat_") || m.name.startsWith("anim") || m.name === "extBeaconDay";
    if (!keepDynamic && typeof m.freeze === "function") m.freeze();
  });
  scene.blockMaterialDirtyMechanism = true;
  document.addEventListener("click", () => { initAmbient(); setRoomAmbient("classification"); }, { once: true });

  // Cinematic building intro controls
  const introBar = document.getElementById("drone-intro-bar");
  const introProgressBar = document.getElementById("intro-progress-bar");
  const introVeil = document.getElementById("intro-transition-veil");
  const introKicker = document.getElementById("intro-kicker");
  const introTitle = document.getElementById("intro-title");
  const introAltEl = document.getElementById("intro-alt-readout");
  const introPosOut = new B.Vector3();
  const introLookOut = new B.Vector3();
  const INTERIOR_FOG_DENSITY = scene.fogDensity;
  let lastIntroChapter = -1;
  let lastIntroAlt = -1;

  const INTRO_CHAPTERS = [
    { u: 0.00, kicker: "SUNLIT RESEARCH CAMPUS",         title: 'BLACK<span class="bv-yellow">VAULT</span> HQ' },
    { u: 0.28, kicker: "FIVE VERTICAL SECTORS",          title: '1F ATRIUM <span class="bv-yellow">→</span> 5F VAULT' },
    { u: 0.56, kicker: "PANORAMA GLASS ELEVATOR",        title: 'EXPRESS ACCESS <span class="bv-yellow">EVERY</span> FLOOR' },
    { u: 0.82, kicker: "SECTOR 01 · FLAGSHIP LOBBY",     title: 'ENTERING <span class="bv-yellow">BLACKVAULT</span>' },
  ];

  const startBuildingIntro = () => {
    state.introActive = true;
    state.introU = 0;
    state.introElapsed = 0;
    state.isPaused = false;
    state.isLiftOpen = false;
    lastIntroChapter = -1;
    lastIntroAlt = -1;
    document.getElementById("bv-lift-overlay")?.classList.add("hidden");
    document.getElementById("pause-menu")?.classList.add("hidden");
    document.body.classList.add("drone-active");
    introBar?.classList.remove("hidden");
    if (introProgressBar) introProgressBar.style.transform = "scaleX(0)";
    if (introVeil) introVeil.style.opacity = "0";
    syncFloorVisibility(0);
    if (objectiveDiamond) objectiveDiamond.isVisible = false;
    if (activeFloorPad) activeFloorPad.isVisible = false;
    exterior.setEnabled(true);
    applyFloorMood(0);
    keyLight.position.set(42, 62, -40);
    const s0 = sampleBuildingIntro(0, introPosOut, introLookOut);
    camera.fov = s0.fov;
    camera.position.copyFrom(introPosOut);
    camera.setTarget(introLookOut);
    camera.rotation.z = 0;
  };

  const finishBuildingIntro = (instant = false) => {
    if (!state.introActive) return;
    state.introActive = false;
    state.introU = 1;
    exterior.setEnabled(false);
    syncFloorVisibility(state.currentFloor);
    positionObjectiveDiamond();
    applyFloorMood(state.currentFloor);
    document.body.classList.remove("drone-active");
    introBar?.classList.add("hidden");
    if (introProgressBar) introProgressBar.style.transform = "scaleX(1)";
    camera.fov = 0.94;
    camera.rotation.z = 0;
    camera.position.set(state.pos.x, state.pos.y + 3.05, state.pos.z - 5.2);
    camera.setTarget(new B.Vector3(state.pos.x, state.pos.y + 1.58, state.pos.z));
    if (playerRoot) playerRoot.setEnabled(true);
    keyLight.position.set(state.pos.x + 12, state.pos.y + 24, state.pos.z - 10);
    if (introVeil) {
      if (instant) {
        introVeil.style.opacity = "0";
      } else {
        introVeil.style.transition = "opacity 0.34s cubic-bezier(0.22, 1, 0.36, 1)";
        introVeil.style.opacity = "0";
        setTimeout(() => { if (introVeil) introVeil.style.transition = ""; }, 360);
      }
    }
  };

  // Defer Monaco IDE + WARDEN voice initialization off the critical boot path for instant entry!
  const warmBackground = () => {
    try { initGuardVoice(); } catch {}
    try { initMonaco(); } catch {}
  };
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(warmBackground, { timeout: 1200 });
  else setTimeout(warmBackground, 180);

  // ── 5-Floor Executive Lift Controls (Up & Down gated by stage clear) ──
  const liftOverlay = document.getElementById("bv-lift-overlay");
  const liftListEl = document.getElementById("bv-lift-list");
  const liftTransitEl = document.getElementById("bv-lift-transit");
  const liftTransitArrow = document.getElementById("bv-lt-arrow");
  const liftTransitLabel = document.getElementById("bv-lt-label");

  const playLiftChime = (goingUp) => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const notes = goingUp ? [440, 587.3, 659.2] : [587.3, 493.8, 392.0];
      notes.forEach((hz, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine"; osc.frequency.value = hz;
        const st = ctx.currentTime + i * 0.08;
        g.gain.setValueAtTime(0.06, st);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.22);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(st); osc.stop(st + 0.24);
      });
    } catch {}
  };

  const closeLiftPanel = () => {
    state.isLiftOpen = false;
    liftOverlay?.classList.add("hidden");
  };

  const travelToFloor = (targetFloor) => {
    if (state.isLiftTraveling) return;
    if (targetFloor === state.currentFloor) { closeLiftPanel(); return; }
    if (targetFloor > state.maxUnlockedFloor) {
      showQuickNotice(`Locked! Complete ${state.maxUnlockedFloor}F terminal challenge first to unlock ${targetFloor}F.`);
      return;
    }
    const fromFloor = state.currentFloor;
    const goingUp = targetFloor > fromFloor;
    const steps = Math.abs(targetFloor - fromFloor);
    const barEl = document.getElementById("bv-lt-bar");
    closeLiftPanel();
    state.isLiftTraveling = true;
    playLiftChime(goingUp);
    if (liftTransitArrow) liftTransitArrow.textContent = goingUp ? "▲" : "▼";
    if (liftTransitLabel) liftTransitLabel.textContent = `${fromFloor}F → ${targetFloor}F`;
    const streaksEl = document.getElementById("bv-lt-streaks");
    if (streaksEl) streaksEl.classList.toggle("down", !goingUp);
    if (barEl) barEl.style.transform = "scaleX(0.08)";
    liftTransitEl?.classList.remove("hidden");
    if (introVeil) {
      introVeil.style.transition = "opacity 0.24s cubic-bezier(0.22, 1, 0.36, 1)";
      introVeil.style.opacity = "0.95";
    }
    // Smoothly tick through each passed floor with ping animation!
    for (let s = 1; s <= steps; s++) {
      const midF = fromFloor + (goingUp ? s : -s);
      setTimeout(() => {
        if (liftTransitLabel) liftTransitLabel.textContent = s === steps ? `${targetFloor}F · ARRIVED` : `${midF}F`;
        if (barEl) barEl.style.transform = `scaleX(${(s / steps).toFixed(3)})`;
      }, s * 170);
    }
    const swapMs = Math.max(260, steps * 170 + 80);
    setTimeout(() => {
      state.currentFloor = targetFloor;
      const fY = FLOOR_Y(targetFloor);
      state.pos.set(0, fY, 17.6);
      state.velX = 0; state.velZ = 0; state.velY = 0; state.grounded = true;
      state.yaw = Math.PI; state.prevYaw = Math.PI; state.camRoll = 0; state.pitch = 0.16;
      if (playerRoot) { playerRoot.position.copyFrom(state.pos); playerRoot.rotation.y = Math.PI; }
      camera.position.set(0, fY + 2.85, 22.0);
      camera.setTarget(new B.Vector3(0, fY + 1.55, 16.0));
      keyLight.position.set(12, fY + 24, 10);
      syncFloorVisibility(targetFloor);
      positionObjectiveDiamond();
      applyFloorMood(targetFloor);
      updateHud();
      try { setRoomAmbient(ROOMS[targetFloor - 1].key); } catch {}
      setTimeout(() => {
        if (introVeil) introVeil.style.opacity = "0";
        liftTransitEl?.classList.add("hidden");
        if (barEl) barEl.style.transform = "scaleX(0)";
        state.isLiftTraveling = false;
        setTimeout(() => { if (introVeil) introVeil.style.transition = ""; }, 280);
        const rm = ROOMS[targetFloor - 1];
        showQuickNotice(`Arrived at ${rm.label}${state.cleared.includes(rm.key) ? " (Cleared)" : " — Solve terminal to unlock next floor!"}`, 3600);
      }, 280);
    }, swapMs);
  };

  const openLiftPanel = () => {
    if (state.isLiftTraveling) return;
    if (document.exitPointerLock) try { document.exitPointerLock(); } catch {}
    state.isLiftOpen = true;
    if (liftListEl) {
      liftListEl.innerHTML = [5, 4, 3, 2, 1].map((fl) => {
        const rm = ROOMS[fl - 1];
        const solved = state.cleared.includes(rm.key);
        const cur = fl === state.currentFloor;
        const locked = fl > state.maxUnlockedFloor;
        const badge = cur ? "HERE" : solved ? "OPEN" : locked ? "LOCKED" : "READY";
        return `<button type="button" class="lift-floor-btn ${cur ? "active" : ""} ${solved ? "is-solved" : ""} ${locked ? "is-locked" : ""}" data-floor="${fl}">
          <span class="lf-num">${rm.code}</span>
          <span class="lf-info"><strong>${rm.label.split("—")[1].trim()}</strong><small>${locked ? `Complete ${state.maxUnlockedFloor}F first` : solved ? "Cleared · Ride anytime" : "Current challenge"}</small></span>
          <span class="lf-badge">${badge}</span>
        </button>`;
      }).join("");
      liftListEl.querySelectorAll(".lift-floor-btn").forEach((b) => {
        b.addEventListener("click", () => travelToFloor(Number(b.dataset.floor)));
      });
    }
    liftOverlay?.classList.remove("hidden");
  };

  // Mouse orbit (drag works seamlessly everywhere)
  let dragging = false, lastX = 0, lastY = 0;
  canvas.addEventListener("pointerdown", (e) => {
    if (state.introActive || state.isLiftOpen || state.isLiftTraveling || state.isTerminalOpen || state.isPaused) return;
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    try { const p = canvas.requestPointerLock?.(); if (p?.catch) p.catch(() => {}); } catch {}
  });
  window.addEventListener("pointerup", () => { dragging = false; });
  window.addEventListener("pointermove", (e) => {
    if (state.introActive || state.isLiftOpen || state.isLiftTraveling || state.isTerminalOpen || state.isPaused) return;
    if (document.pointerLockElement === canvas) {
      state.yaw += e.movementX * 0.0026;
      state.pitch = Math.max(-0.2, Math.min(0.8, state.pitch + e.movementY * 0.0022));
    } else if (dragging) {
      state.yaw += (e.clientX - lastX) * 0.0046;
      state.pitch = Math.max(-0.2, Math.min(0.8, state.pitch + (e.clientY - lastY) * 0.0038));
      lastX = e.clientX; lastY = e.clientY;
    }
  });
  canvas.addEventListener("wheel", (e) => {
    if (state.introActive || state.isLiftOpen || state.isLiftTraveling || state.isTerminalOpen || state.isPaused || state.cameraMode !== "third-person") return;
    state.camDist = Math.max(3.2, Math.min(7.8, state.camDist + e.deltaY * 0.0035));
  }, { passive: true });

  // UI listeners
  document.getElementById("bv-lift-close")?.addEventListener("click", closeLiftPanel);
  document.getElementById("drone-skip-btn")?.addEventListener("click", () => finishBuildingIntro(true));
  document.getElementById("replay-drone-btn")?.addEventListener("click", startBuildingIntro);
  document.getElementById("terminal-close").addEventListener("click", closeTerminal);
  document.getElementById("submit-btn").addEventListener("click", () => submitCode(scene));
  document.getElementById("hint-toggle-btn").addEventListener("click", () => {
    document.getElementById("terminal-hint")?.classList.toggle("hidden");
  });
  document.getElementById("reset-code-btn").addEventListener("click", () => {
    if (activeDoorKey && TASKS[activeDoorKey]) {
      drafts[activeDoorKey] = TASKS[activeDoorKey].code;
      setEditorCode(TASKS[activeDoorKey].code);
    }
  });
  document.getElementById("resume-btn").addEventListener("click", () => togglePause(false));
  document.getElementById("restart-level-btn").addEventListener("click", () => window.location.reload());
  document.getElementById("next-sector-btn").addEventListener("click", () => window.location.reload());

  // 1-click Render Scale toggle inside Pause Menu (High FXAA / Max FPS / Ultra Crisp)
  const scaleBtn = document.getElementById("render-scale-btn");
  if (scaleBtn) {
    const modes = [
      { label: "High · FXAA (1.0x)", val: 1.0, fxaa: true, bloom: true },
      { label: "Max FPS (1.35x)", val: 1.35, fxaa: false, bloom: false },
      { label: "Ultra Crisp (0.85x)", val: 0.85, fxaa: true, bloom: true },
    ];
    let modeIdx = 0;
    scaleBtn.addEventListener("click", () => {
      playUISFX("click");
      modeIdx = (modeIdx + 1) % modes.length;
      const m = modes[modeIdx];
      engine.setHardwareScalingLevel(m.val);
      if (renderPipeline) {
        renderPipeline.fxaaEnabled = m.fxaa;
        renderPipeline.bloomEnabled = m.bloom;
        renderPipeline.sharpenEnabled = m.fxaa;
      }
      if (ssaoPipeline) {
        try {
          const mgr = scene.postProcessRenderPipelineManager;
          if (m.val > 1.2) {
            mgr.detachCamerasFromPipeline("bvSSAO2", camera);
          } else {
            mgr.attachCamerasToPipeline("bvSSAO2", camera);
            ssaoPipeline.totalStrength = m.val < 0.9 ? 0.85 : 0.62;
          }
        } catch {}
      }
      scaleBtn.textContent = m.label;
    });
  }
  document.addEventListener("click", (e) => {
    if (e.target && e.target.closest && e.target.closest("button, .lift-floor-btn")) playUISFX("click");
  });

  function togglePause(force) {
    state.isPaused = typeof force === "boolean" ? force : !state.isPaused;
    const pm = document.getElementById("pause-menu");
    if (pm) { pm.classList.toggle("hidden", !state.isPaused); pm.classList.toggle("animate-in", state.isPaused); }
  }

  const setMoveKey = (code, down) => {
    if (code === "KeyW" || code === "ArrowUp") moveKeys.f = down;
    if (code === "KeyS" || code === "ArrowDown") moveKeys.b = down;
    if (code === "KeyA" || code === "ArrowLeft") moveKeys.l = down;
    if (code === "KeyD" || code === "ArrowRight") moveKeys.r = down;
    if (code === "ShiftLeft" || code === "ShiftRight") moveKeys.shift = down;
  };
  const showQuickNotice = (text, ms = 3600) => {
    const sub = document.getElementById("guard-subtitle");
    if (!sub) return;
    sub.textContent = text;
    sub.classList.add("visible");
    clearTimeout(sub._bvTimer);
    sub._bvTimer = setTimeout(() => sub.classList.remove("visible"), ms);
  };

  const standUpFromSeat = () => {
    if (!state.isSeated) return;
    state.isSeated = false;
    if (state.seatReturnPos) state.pos.copyFrom(state.seatReturnPos);
    state.activeSeat = null;
    state.seatReturnPos = null;
    if (playerRoot) playerRoot.position.copyFrom(state.pos);
  };

  const getNearestOfficeInteractable = () => {
    let best = null, bestDist = 999;
    for (let i = 0; i < officeInteractables.length; i++) {
      const it = officeInteractables[i];
      if (it.floor !== state.currentFloor) continue;
      if ((it.kind === "intel_card" || it.kind === "floor_sys") && it.collected) continue;
      const dist = B.Vector3.Distance(state.pos, it.pos);
      if (dist < it.radius && dist < bestDist) { best = it; bestDist = dist; }
    }
    return best;
  };

  window.addEventListener("keydown", (e) => {
    if (state.introActive) {
      if (state.introElapsed > 0.35 && (e.code === "Space" || e.code === "Enter" || e.code === "Escape")) {
        e.preventDefault();
        finishBuildingIntro(true);
      }
      return;
    }
    if (e.code === "Escape") { if (state.isTerminalOpen) closeTerminal(); else if (state.isLiftOpen) closeLiftPanel(); else if (state.isSeated) standUpFromSeat(); else togglePause(); return; }
    if (state.isTerminalOpen) { if ((e.ctrlKey || e.metaKey) && e.code === "Enter") { e.preventDefault(); submitCode(scene); } return; }
    if (state.isLiftOpen || state.isLiftTraveling || state.isPaused) return;
    if (state.isSeated) {
      if (e.code === "KeyE" || e.code === "Space" || e.code === "KeyW" || e.code === "KeyS" || e.code === "KeyA" || e.code === "KeyD") {
        standUpFromSeat();
      }
      return;
    }
    setMoveKey(e.code, true);
    if (e.code === "KeyV") {
      state.cameraMode = state.cameraMode === "third-person" ? "first-person" : "third-person";
      const pill = document.getElementById("cam-mode-pill");
      if (pill) pill.textContent = state.cameraMode === "third-person" ? "3P" : "1P";
    }
    if (e.code === "KeyF" && state.grounded) {
      state.waveTimer = 1.65;
    }
    if (e.code === "Space") {
      state.jumpBufferTimer = 0.12;
    }
    if (e.code === "KeyE") {
      // Strictly sequential 1F Hall Breach (Jali -> Rope -> Climb/Descend)
      if (state.currentFloor === 1 && hallBreach && hallBreach.trigger(state.pos)) {
        return;
      }
      const curRoom = ROOMS[state.currentFloor - 1];
      const d = curRoom ? doors[curRoom.key] : null;
      if (d && B.Vector3.Distance(state.pos, d.terminalPos) < 4.2) { openTerminal(d.key); return; }
      const nearLift = Math.abs(state.pos.x) < 3.8 && state.pos.z > LIFT_Z - 3.6;
      if (nearLift) {
        if (d && !d.isOpen && state.currentFloor === 1) {
          showQuickNotice(`Lift locked! Solve the 1F terminal beside the doors first.`);
        }
        openLiftPanel();
        return;
      }
      const item = getNearestOfficeInteractable();
      if (item) {
        if (item.kind === "seat") {
          state.isSeated = true;
          state.activeSeat = item;
          state.seatReturnPos = item.returnPos.clone();
          state.pos.copyFrom(item.seatPos);
          state.velX = 0; state.velZ = 0; state.velY = 0;
          if (playerRoot) { playerRoot.position.copyFrom(state.pos); playerRoot.rotation.y = item.yaw; }
        } else if (item.kind === "coffee") {
          state.interactTimer = 1.1;
          state.caffeineBoostTimer = 12.0;
          playFootstepSFX(false);
          showQuickNotice("Fresh espresso brewed! +18% sprint boost for 12s.");
        } else if (item.kind === "log") {
          state.interactTimer = 1.0;
          showQuickNotice(item.note, 4800);
        } else if (item.kind === "intel_clue") {
          state.interactTimer = 1.0;
          const set = state.intelByFloor[state.currentFloor];
          if (set && !set.has("clue")) {
            set.add("clue");
            state.xp += 100;
            const rm = ROOMS[state.currentFloor - 1];
            if (rm) state.hintsUnlocked[rm.key] = true;
            if (item.tokenMesh) item.tokenMesh.setEnabled(false);
            if (item.beamMesh) item.beamMesh.setEnabled(false);
            spawnUnlockSparks(scene, item.pos.add(new B.Vector3(0, 1.3, 0)), "#38BDF8");
            spawnShockwave(scene, item.pos, "#38BDF8", 4.8, 0.55);
            state.fovKick = 0.04;
            showXpPop("+100 XP · HINT UNLOCKED", "#38BDF8");
            playLiftChime(true);
            updateHud();
          }
          showQuickNotice(`${item.note} (+100 XP · Hint unlocked in terminal!)`, 5200);
        } else if (item.kind === "intel_card") {
          if (item.collected) return;
          item.collected = true;
          state.interactTimer = 1.0;
          const set = state.intelByFloor[state.currentFloor];
          if (set) set.add("card");
          state.xp += 250;
          state.caffeineBoostTimer = Math.max(state.caffeineBoostTimer, 10.0);
          if (item.tokenMesh) item.tokenMesh.setEnabled(false);
          if (item.beamMesh) item.beamMesh.setEnabled(false);
          spawnUnlockSparks(scene, item.pos.add(new B.Vector3(0, 1.3, 0)), "#FFD400");
          spawnShockwave(scene, item.pos, "#FFD400", 5.8, 0.58);
          state.fovKick = 0.06;
          state.shakeTimer = 0.12;
          showXpPop("+250 XP · KEYCARD", "#FFD400");
          playLiftChime(true);
          updateHud();
          showQuickNotice(`Access Keycard collected! +250 XP & 10s sprint boost.`, 4200);
        } else if (item.kind === "floor_sys") {
          if (item.collected) { showQuickNotice(item.note, 3600); return; }
          item.collected = true;
          state.interactTimer = 1.1;
          const bonus = state.currentFloor === 5 ? 250 : 150;
          state.xp += bonus;
          state.caffeineBoostTimer = Math.max(state.caffeineBoostTimer, 12.0);
          if (item.tokenMesh) item.tokenMesh.setEnabled(false);
          if (item.beamMesh) item.beamMesh.setEnabled(false);
          spawnUnlockSparks(scene, item.pos.add(new B.Vector3(0, 1.3, 0)), ROOMS[state.currentFloor - 1]?.color || "#FFD400");
          spawnShockwave(scene, item.pos, ROOMS[state.currentFloor - 1]?.color || "#FFD400", 7.2, 0.65);
          state.fovKick = 0.07;
          state.shakeTimer = 0.18;
          showXpPop(`+${bonus} XP · OVERDRIVE`, ROOMS[state.currentFloor - 1]?.color || "#FFD400");
          playLiftChime(true);
          if (state.currentFloor === 2) {
            customRoomAnims.forEach((ca) => { if (ca.floor === 2 && ca.kind === "fan") ca.speed *= 2.5; });
          } else if (state.currentFloor === 4) {
            scene.fogDensity = 0.0030;
            scene.fogColor.set(0.055, 0.068, 0.088);
          }
          updateHud();
          showQuickNotice(item.note, 4800);
        }
      }
    }
  });
  window.addEventListener("keyup", (e) => setMoveKey(e.code, false));

  startBuildingIntro();
  scene.render();
  if (bootCtrl) bootCtrl.finish();
  else document.getElementById("boot-overlay")?.classList.add("boot-done");

  // Cached DOM refs + dirty-check vars for zero wasted layout writes
  const beaconEl = document.getElementById("objective-beacon");
  const beaconDistEl = document.getElementById("objective-beacon-dist");
  const hudDistEl = document.getElementById("hud-distance");
  const hudRoomEl = document.getElementById("hud-room-name");
  const mmArrow = document.getElementById("minimap-arrow");
  const mmLabel = document.getElementById("minimap-label");
  const promptEl = document.getElementById("interact-prompt");
  const crosshairEl = document.getElementById("crosshair");
  const speedLinesEl = document.getElementById("bv-speed-lines");
  const fpsEl = document.getElementById("fps-readout");
  let fpsTimer = 0, lastDist = "", lastDeg = -999, lastPrompt = false, lastRoomName = "", lastSpeedAlpha = -1;

  const camTarget = new B.Vector3();
  const desiredCam = new B.Vector3();
  const projPos = new B.Vector3();
  const beaconWorld = new B.Vector3();
  const identityMat = B.Matrix.Identity();

  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.033, Math.max(0.001, engine.getDeltaTime() * 0.001));
    const t = performance.now() * 0.001;
    auroraMat.setFloat("uTime", t);

    // Toggle espresso steam only on Floor 1 indoors
    if (espressoSteamPS) {
      const showSteam = !state.introActive && state.currentFloor === 1;
      if (showSteam && !espressoSteamPS.isStarted()) espressoSteamPS.start();
      else if (!showSteam && espressoSteamPS.isStarted()) espressoSteamPS.stop();
    }
    for (let i = 0; i < animSpinners.length; i++) {
      const s = animSpinners[i];
      if (state.introActive || s.floor !== state.currentFloor) continue;
      if (s.isCluster) {
        s.pivot.rotation.y += dt * 0.68;
        s.pivot.position.y = s.baseY + Math.sin(t * 1.9) * 0.28;
      } else if (s.isVault) {
        s.oct.rotation.y += dt * 1.15; s.oct.rotation.x += dt * 0.58;
        s.orb1.rotation.z += dt * 0.55; s.orb2.rotation.y -= dt * 0.85; s.orb3.rotation.x += dt * 1.12;
        s.pivot.position.y = s.baseY + Math.sin(t * 1.65) * 0.28;
      } else {
        s.pivot.position.y = s.baseY + Math.sin(t * 2.2 + s.phase) * 0.14;
        s.oct.rotation.y += dt * 1.45; s.orb1.rotation.z += dt * 1.10; s.orb2.rotation.x -= dt * 1.35;
      }
    }
    if (!state.introActive) {
      updateRoomAnimations(customRoomAnims, state.currentFloor, t, dt);
    }
    const breachRes = (!state.introActive && hallBreach) ? hallBreach.update(dt, t, state.currentFloor, state) : { active: false };
    // Expand & dispose active floor shockwave energy rings cleanly!
    for (let i = activeShockwaves.length - 1; i >= 0; i--) {
      const sw = activeShockwaves[i];
      sw.life += dt;
      const p = sw.life / sw.dur;
      if (p >= 1) {
        sw.mesh.dispose();
        sw.mat.dispose();
        activeShockwaves.splice(i, 1);
      } else {
        const easeOut = 1 - Math.pow(1 - p, 3);
        const sc = 0.6 + easeOut * sw.maxScale;
        sw.mesh.scaling.set(sc, 1, sc);
        sw.mat.alpha = (1 - p) * 0.88;
      }
    }
    if (objectiveDiamond) {
      const dDist = B.Vector3.Distance(state.pos, objectiveDiamond.position);
      const nearFlare = dDist < 6.5 ? 2.1 : 1.0;
      objectiveDiamond.rotation.y += dt * 2.6 * nearFlare;
      objectiveDiamond.position.y = objectiveBaseY + Math.sin(t * 3.4) * 0.18;
      const ds = (dDist < 6.5 ? 1.24 : 1.0) + Math.sin(t * 4.5) * 0.08;
      objectiveDiamond.scaling.setAll(ds);
    }
    if (activeFloorPad) {
      const pulse = 1 + Math.sin(t * 3.8) * 0.10;
      activeFloorPad.scaling.set(pulse, 1, pulse);
    }

    for (let i = 0; i < doorList.length; i++) {
      const d = doorList[i];
      if (d.isOpen && d.openProgress < 1) {
        d.openProgress = Math.min(1, d.openProgress + dt * 1.25);
        const ease = 1 - Math.pow(1 - d.openProgress, 3);
        d.leftLeaf.position.x = -1.25 - ease * 2.38;
        d.rightLeaf.position.x = 1.25 + ease * 2.38;
        d.seam.isVisible = false;
      }
    }

    if (state.introActive) {
      state.introElapsed += dt;
      state.introU += dt / state.introDuration;
      exterior.update(t, dt, camera.position);
      if (introProgressBar) {
        introProgressBar.style.transform = `scaleX(${Math.min(1, state.introU).toFixed(4)})`;
      }
      // Cross-fade chapter lower-thirds cleanly
      let chIdx = 0;
      for (let ci = 0; ci < INTRO_CHAPTERS.length; ci++) {
        if (state.introU >= INTRO_CHAPTERS[ci].u) chIdx = ci;
      }
      if (chIdx !== lastIntroChapter) {
        lastIntroChapter = chIdx;
        const ch = INTRO_CHAPTERS[chIdx];
        if (introKicker) introKicker.textContent = ch.kicker;
        if (introTitle) introTitle.innerHTML = ch.title;
      }
      if (introVeil) {
        const fade = state.introU > 0.90 ? Math.min(1, (state.introU - 0.90) / 0.10) : 0;
        introVeil.style.opacity = fade.toFixed(3);
      }
      if (state.introU >= 1.0) {
        finishBuildingIntro(false);
      } else {
        const shot = sampleBuildingIntro(state.introU, introPosOut, introLookOut);
        camera.position.copyFrom(introPosOut);
        camera.setTarget(introLookOut);
        camera.fov = shot.fov;
        camera.rotation.z = shot.bank;
        const altM = Math.max(3, Math.round(introPosOut.y));
        if (introAltEl && altM !== lastIntroAlt) {
          lastIntroAlt = altM;
          introAltEl.textContent = `ALT ${String(altM).padStart(2, "0")}m`;
        }
      }
    } else if (breachRes.active && playerRoot) {
      // Smooth sequential cutscene camera & character lock during Jali removal / Rope install / Climb
      if (breachRes.playerPos) {
        state.pos.copyFrom(breachRes.playerPos);
        playerRoot.position.copyFrom(state.pos);
      }
      if (typeof breachRes.playerYaw === "number") {
        playerRoot.rotation.y = breachRes.playerYaw;
      }
      playerRoot.setEnabled(true);
      updateSukunaAnimations(dt, breachRes.animKey || "interact", 0);
      if (breachRes.camPos) B.Vector3.LerpToRef(camera.position, breachRes.camPos, 1 - Math.exp(-6.5 * dt), camera.position);
      if (breachRes.camTarget) camera.setTarget(breachRes.camTarget);
      camera.rotation.z = 0;
    } else if (!state.isPaused && !state.isTerminalOpen && !state.isLiftOpen && !state.isLiftTraveling && playerRoot) {
      const curFloorY = FLOOR_Y(state.currentFloor);
      if (state.caffeineBoostTimer > 0) state.caffeineBoostTimer = Math.max(0, state.caffeineBoostTimer - dt);
      if (state.landTimer > 0) state.landTimer = Math.max(0, state.landTimer - dt);
      if (state.interactTimer > 0) state.interactTimer = Math.max(0, state.interactTimer - dt);
      if (state.waveTimer > 0) state.waveTimer = Math.max(0, state.waveTimer - dt);

      // Jump coyote time + input buffer
      if (state.grounded) state.coyoteTimer = 0.12;
      else state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
      if (state.jumpBufferTimer > 0) {
        state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
        if (!state.isSeated && state.coyoteTimer > 0) {
          state.velY = 8.4; state.grounded = false; state.coyoteTimer = 0; state.jumpBufferTimer = 0;
          spawnFootDust(scene, new B.Vector3(state.pos.x, curFloorY, state.pos.z), 8);
        }
      }

      let curSpeed = 0;
      if (state.isSeated) {
        state.velX = 0; state.velZ = 0;
        playerRoot.position.copyFrom(state.pos);
        updateSukunaAnimations(dt, "sit", 0);
      } else {
        const f = (moveKeys.f ? 1 : 0) - (moveKeys.b ? 1 : 0);
        const s = (moveKeys.r ? 1 : 0) - (moveKeys.l ? 1 : 0);
        const hasInput = f !== 0 || s !== 0;
        const boost = state.caffeineBoostTimer > 0 ? 1.18 : 1.0;
        const topSpeed = (moveKeys.shift ? 10.6 : 6.0) * boost;

        let tvx = 0, tvz = 0;
        if (hasInput) {
          const len = Math.hypot(f, s);
          const nf = f / len, ns = s / len;
          const sinY = Math.sin(state.yaw), cosY = Math.cos(state.yaw);
          tvx = (sinY * nf + cosY * ns) * topSpeed;
          tvz = (cosY * nf - sinY * ns) * topSpeed;
        }

        // Smooth exponential acceleration & deceleration (real AAA inertia!)
        const accel = hasInput ? 13.5 : 11.5;
        const k = 1 - Math.exp(-accel * dt);
        state.velX += (tvx - state.velX) * k;
        state.velZ += (tvz - state.velZ) * k;

        curSpeed = Math.hypot(state.velX, state.velZ);
        if (curSpeed > 0.04) {
          const res = resolveColliders(state.pos.x, state.pos.z, state.pos.x + state.velX * dt, state.pos.z + state.velZ * dt);
          state.pos.x = res.x;
          state.pos.z = res.z;

          const targetRot = Math.atan2(state.velX, state.velZ);
          let diff = targetRot - playerRoot.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          playerRoot.rotation.y += diff * (1 - Math.exp(-15.0 * dt));

          walkStepTimer += dt * (curSpeed > 8.0 ? 3.2 : curSpeed > 5.0 ? 2.4 : 1.9);
          if (walkStepTimer >= 1 && state.grounded) { walkStepTimer = 0; playFootstepSFX(curSpeed > 8.0); }
          // Energetic sprint dust + golden boost trail bursts for crisp AAA momentum!
          if ((curSpeed > 8.2 || state.caffeineBoostTimer > 0) && curSpeed > 4.5 && state.grounded) {
            dustBurstTimer -= dt;
            if (dustBurstTimer <= 0) {
              dustBurstTimer = state.caffeineBoostTimer > 0 ? 0.10 : 0.18;
              spawnFootDust(scene, state.pos, state.caffeineBoostTimer > 0 ? 10 : 6);
            }
          }
        } else {
          state.velX = 0; state.velZ = 0; walkStepTimer = 0;
        }

        // Gravity & 3-stage Jump -> Fall -> Land relative to active floor elevation
        if (!state.grounded) {
          state.velY -= 22 * dt;
          state.pos.y += state.velY * dt;
          if (state.pos.y <= curFloorY) {
            state.pos.y = curFloorY; state.velY = 0; state.grounded = true;
            state.landTimer = 0.22;
            state.landingDipVel = -1.75;
            state.shakeTimer = 0.14;
            playFootstepSFX(true);
            spawnFootDust(scene, new B.Vector3(state.pos.x, curFloorY, state.pos.z), 14);
            if (landingRing) {
              landingRing.position.set(state.pos.x, curFloorY + 0.025, state.pos.z);
              landingRingLife = 1.0;
            }
          }
        }

        playerRoot.position.copyFrom(state.pos);
        // Keep tight 36m shadow frustum + player rim fill centered on active floor!
        keyLight.position.set(state.pos.x + 12, curFloorY + 24, state.pos.z - 10);
        playerFill.position.set(state.pos.x - Math.sin(state.yaw) * 1.4, state.pos.y + 2.35, state.pos.z - Math.cos(state.yaw) * 1.4);
        // Gate planar floor reflections (every 4th frame on active floor; 0 ms on inactive floors!)
        [1, 5].forEach((mf) => {
          const mr = floorMirrors[mf];
          if (!mr) return;
          const active = state.currentFloor === mf && !state.introActive;
          mr.refreshRate = active ? 6 : 0;
          if (active && (!mr.renderList || mr.renderList.length === 0) && floorRoots[mf]) {
            mr.renderList = floorRoots[mf].getChildMeshes(false).filter((m) => !m.material?._isBvMirror && m.name !== "floor" && !m.name.startsWith("ceil_"));
          }
          if (active) mr.mirrorPlane.d = curFloorY;
        });

        let targetAnim = "idle";
        if (state.victoryTimer > 0) { state.victoryTimer -= dt; targetAnim = "victory"; }
        else if (state.interactTimer > 0) targetAnim = "interact";
        else if (state.waveTimer > 0 && curSpeed < 0.4) targetAnim = "wave";
        else if (!state.grounded) targetAnim = state.velY > -1.0 ? "jump" : "fall";
        else if (state.landTimer > 0 && curSpeed < 0.6) targetAnim = "land";
        else if (curSpeed > 9.0) targetAnim = "sprint";
        else if (curSpeed > 6.6) targetAnim = "run";
        else if (curSpeed > 0.35) targetAnim = "walk";
        updateSukunaAnimations(dt, targetAnim, curSpeed);
      }

      if (contactShadow) {
        contactShadow.position.set(state.pos.x, curFloorY + 0.018, state.pos.z);
        const sScale = Math.max(0.45, 1 - (state.pos.y - curFloorY) * 0.18);
        contactShadow.scaling.set(sScale, sScale, 1);
      }
      if (landingRing && landingRingLife > 0) {
        landingRingLife = Math.max(0, landingRingLife - dt * 2.4);
        const expand = 1 + (1 - landingRingLife) * 2.2;
        landingRing.scaling.set(expand, 1, expand);
        landingRing.material.alpha = landingRingLife * 0.48;
      }

      if (state.shakeTimer > 0) state.shakeTimer = Math.max(0, state.shakeTimer - dt);
      if (state.fovKick > 0) state.fovKick = Math.max(0, state.fovKick - dt * 0.22);
      const shakeY = state.shakeTimer > 0 ? Math.sin(t * 72) * state.shakeTimer * 0.42 : 0;

      // Dynamic radial speed-lines when sprinting or boosted!
      if (speedLinesEl) {
        const sAlpha = curSpeed > 8.4 ? Math.min(0.85, (curSpeed - 8.4) / 3.4) : 0;
        const rounded = Math.round(sAlpha * 20) / 20;
        if (rounded !== lastSpeedAlpha) {
          lastSpeedAlpha = rounded;
          speedLinesEl.style.opacity = String(rounded);
        }
      }

      // Dynamic FOV feel + silky landing spring dip + subtle turning micro-roll
      const springK = 140, dampK = 16;
      state.landingDipVel += (-state.landingDip * springK - state.landingDipVel * dampK) * dt;
      state.landingDip += state.landingDipVel * dt;
      const yawVel = Math.max(-4, Math.min(4, (state.yaw - state.prevYaw) / dt));
      state.prevYaw = state.yaw;
      const targetRoll = !state.isSeated ? Math.max(-0.028, Math.min(0.028, -yawVel * 0.009)) : 0;
      state.camRoll += (targetRoll - state.camRoll) * (1 - Math.exp(-10 * dt));

      const targetFov = (curSpeed > 8.6 && state.grounded ? 1.07 : 0.94) + state.fovKick;
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-8 * dt));

      // Smooth camera follow (zero per-frame Vector3 allocations!)
      if (state.doorFocusTimer > 0 && state.doorFocusTarget) {
        state.doorFocusTimer -= dt;
        desiredCam.set(0, curFloorY + 2.5, state.doorFocusTarget.z - 8.2);
        B.Vector3.LerpToRef(camera.position, desiredCam, 1 - Math.exp(-5 * dt), camera.position);
        camera.setTarget(state.doorFocusTarget);
        camera.rotation.z = 0;
      } else if (state.cameraMode === "third-person") {
        playerRoot.setEnabled(true);
        const dist = state.isSeated ? 3.2 : state.camDist;
        const bob = !state.isSeated && curSpeed > 0.6 && state.grounded ? Math.sin(t * (curSpeed > 7.8 ? 11.5 : 7.5)) * (curSpeed > 7.8 ? 0.055 : 0.028) : Math.sin(t * 1.4) * 0.012;
        const curLiftDoor = doors[ROOMS[state.currentFloor - 1]?.key];
        const maxCamZ = (curLiftDoor && !curLiftDoor.isOpen) ? LIFT_Z - 0.85 : TOWER_Z1 - 1.15;
        let camX = Math.max(-12.6, Math.min(12.6, state.pos.x - Math.sin(state.yaw) * dist));
        let camZ = Math.max(TOWER_Z0 + 1.45, Math.min(maxCamZ, state.pos.z - Math.cos(state.yaw) * dist));
        // Smart wall-collision camera pull-in so 3P camera never clips through glass partitions!
        const floorCols = collidersByFloor[state.currentFloor] || [];
        for (let step = 1; step <= 6; step++) {
          const frac = step / 6;
          const sx = state.pos.x + (camX - state.pos.x) * frac;
          const sz = state.pos.z + (camZ - state.pos.z) * frac;
          let blocked = false;
          for (let ci = 0; ci < floorCols.length; ci++) {
            const c = floorCols[ci];
            if (sx > c.minX - 0.18 && sx < c.maxX + 0.18 && sz > c.minZ - 0.18 && sz < c.maxZ + 0.18) {
              blocked = true; break;
            }
          }
          if (blocked) {
            const pull = Math.max(0.28, (step - 0.6) / 6);
            camX = state.pos.x + (camX - state.pos.x) * pull;
            camZ = state.pos.z + (camZ - state.pos.z) * pull;
            break;
          }
        }
        desiredCam.set(
          camX,
          state.pos.y + (state.isSeated ? 1.85 : 2.25) + bob + state.landingDip + shakeY + Math.sin(state.pitch) * 1.9,
          camZ
        );
        B.Vector3.LerpToRef(camera.position, desiredCam, 1 - Math.exp(-10 * dt), camera.position);
        camTarget.set(state.pos.x, state.pos.y + (state.isSeated ? 1.15 : 1.58) + state.landingDip * 0.45 + shakeY * 0.5, state.pos.z);
        camera.setTarget(camTarget);
        camera.rotation.z = state.camRoll;
      } else {
        playerRoot.setEnabled(false);
        const eyeY = (state.isSeated ? 1.18 : 1.65) + state.landingDip * 0.65;
        camera.position.set(state.pos.x, state.pos.y + eyeY, state.pos.z);
        camTarget.set(
          state.pos.x + Math.sin(state.yaw),
          state.pos.y + eyeY - Math.sin(state.pitch) * 0.85,
          state.pos.z + Math.cos(state.yaw)
        );
        camera.setTarget(camTarget);
        camera.rotation.z = state.camRoll * 0.6;
      }
    } else if (state.isTerminalOpen) {
      if (speedLinesEl && lastSpeedAlpha !== 0) { lastSpeedAlpha = 0; speedLinesEl.style.opacity = "0"; }
      updateSukunaAnimations(dt, "sit", 0);
    } else {
      if (speedLinesEl && lastSpeedAlpha !== 0) { lastSpeedAlpha = 0; speedLinesEl.style.opacity = "0"; }
      updateSukunaAnimations(dt, "idle", 0);
    }

    // Dirty-checked HUD telemetry + dynamic floor/lift interaction prompts
    const curRoom = ROOMS[state.currentFloor - 1] || ROOMS[0];
    const d = doors[curRoom?.key];
    if (d && !state.isTerminalOpen && !state.introActive && !state.isLiftOpen && !state.isLiftTraveling) {
      const targetX = d.isOpen ? 0 : d.terminalPos.x;
      const targetZ = d.isOpen ? LIFT_Z : d.terminalPos.z;
      const dx = targetX - state.pos.x, dz = targetZ - state.pos.z;
      const distStr = `${Math.round(Math.hypot(dx, dz))}m`;
      if (hudDistEl && distStr !== lastDist) { lastDist = distStr; hudDistEl.textContent = distStr; }
      const rName = getRoomLabelAt(state.currentFloor, state.pos.x, state.pos.z);
      if (hudRoomEl && rName !== lastRoomName) { lastRoomName = rName; hudRoomEl.textContent = rName; }
      if (mmLabel && mmLabel.textContent !== curRoom.short) mmLabel.textContent = curRoom.short;
      const deg = Math.round(((Math.atan2(dx, dz) - state.yaw) * 180) / Math.PI);
      if (mmArrow && deg !== lastDeg) { lastDeg = deg; mmArrow.style.transform = `rotate(${deg}deg)`; }

      const nearTerm = B.Vector3.Distance(state.pos, d.terminalPos) < 4.2;
      const nearLift = Math.abs(state.pos.x) < 3.8 && state.pos.z > LIFT_Z - 3.6;
      const breachPrompt = (state.currentFloor === 1 && hallBreach) ? hallBreach.getPrompt(state.pos) : null;
      const officeItem = !state.isSeated && !breachPrompt && !nearTerm && !nearLift ? getNearestOfficeInteractable() : null;
      const promptKey = state.isSeated ? "stand" : breachPrompt ? `breach:${state.breachPhase}` : nearTerm ? `term:${curRoom.key}` : nearLift ? `lift:${d.isOpen ? 1 : 0}` : officeItem ? officeItem.id : "";
      const promptLabel = state.isSeated ? "Stand up"
        : breachPrompt ? breachPrompt
        : nearTerm ? `Access ${curRoom.code} terminal${d.isOpen ? " (Solved)" : ""}`
        : nearLift ? (d.isOpen ? "Use Executive Lift (1F–5F)" : (state.currentFloor === 1 ? "Lift Locked — Clear 1F Terminal First" : "Open Lift (Lower Floors Available)"))
        : officeItem ? officeItem.label : "";

      if (crosshairEl) {
        const showReticle = state.cameraMode === "first-person" || nearTerm || nearLift || !!officeItem;
        crosshairEl.style.opacity = showReticle ? "" : "0";
      }
      if (promptKey !== lastPromptKey) {
        lastPromptKey = promptKey;
        if (promptKey) {
          promptEl.innerHTML = `<kbd>E</kbd><span>${promptLabel}</span>`;
          promptEl.classList.remove("hidden", "is-locked", "is-warning");
          if (nearLift && !d.isOpen && state.currentFloor === 1) promptEl.classList.add("is-locked");
          crosshairEl?.classList.toggle("targeting", nearTerm || nearLift || !!officeItem);
          if (nearTerm || (d.isOpen && nearLift)) beaconEl?.classList.add("hidden");
        } else {
          promptEl?.classList.add("hidden");
          crosshairEl?.classList.remove("targeting");
        }
      }
      if (!nearTerm && !(d.isOpen && nearLift) && beaconEl) {
        const vp = camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
        beaconWorld.set(targetX, d.floorY + 3.1, targetZ);
        B.Vector3.ProjectToRef(beaconWorld, identityMat, scene.getTransformMatrix(), vp, projPos);
        if (projPos.z >= 0 && projPos.z <= 1) {
          const sx = Math.max(48, Math.min(window.innerWidth - 48, (projPos.x / engine.getRenderWidth()) * window.innerWidth));
          const sy = Math.max(88, Math.min(window.innerHeight - 88, (projPos.y / engine.getRenderHeight()) * window.innerHeight));
          beaconEl.classList.remove("hidden");
          beaconEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -50%)`;
          if (beaconDistEl) beaconDistEl.textContent = distStr;
        } else {
          beaconEl.classList.add("hidden");
        }
      }
    }

    fpsTimer += dt;
    if (fpsTimer > 0.5 && fpsEl) { fpsTimer = 0; fpsEl.textContent = `${Math.round(engine.getFps())} FPS`; }
  });

  engine.runRenderLoop(() => scene.render());
  window.addEventListener("resize", () => engine.resize());
})();
