// Corporate Data Heist — Main Entry Point & Babylon.js Master Orchestrator
// Connects building, interiors, characters, helicopter, SUV, guard AI,
// safe Python/ML Monaco IDE, cutscenes, escape sequence, audio & persistence.

import { FLOOR_DEFS, TEAM_MEMBERS, EXTRACTION_SUV_POS, FLOOR_H, SCORE_VALUES } from "./constants.js";
import {
  createInitialState,
  persistProgress,
  hydrateFromSave,
  loadSaveData,
  clearSaveData,
  saveSettings,
  computeMissionRank,
  awardScore,
  recordFloorClear,
  captureFloorSnapshot,
  restoreFloorSnapshot,
  saveBestRecord,
} from "./state.js";
import * as audioMod from "./audio.js";
import {
  initAudio,
  setVolume,
  setMusicVolume,
  setSfxVolume,
  setVoiceVolume,
  setMuted,
  setMusicMuted,
  setSfxMuted,
  setAudioPaused,
  isMuted,
  setMusicMode,
  playDataExtract,
  playSuspicious,
  playAlertKlaxon,
  playMissionComplete,
  playConfrontation,
} from "./audio.js";

function callOptionalSfx(name, ...args) {
  const fn = audioMod[name];
  if (typeof fn === "function") fn(...args);
}
import { createNightEnvironment, createHeistMaterials } from "./materials.js";
import { buildHumanCharacter, loadAmongUsGLBTemplate, waitForCharacterRecolors } from "./characters.js";
import { buildCircularHQAndCity, buildHelicopter, buildExtractionSUV } from "./building.js";
import { buildAllFloors, getRoomNameAt } from "./floors.js";
import { loadAndMountGLBDecor } from "./hqDecor.js";
import { mountBlenderBreachGLBs, mountBlenderExteriorGLBs, mountBlenderFurnitureGLBs, mountBlenderHQAndCampus, mountBlenderVehicles } from "./blenderAssets.js";
import { createFloorGuards, createEscapeChaseGuards } from "./guardAI.js";
import { createPlayerController } from "./controller.js";
import { createInteractionSystem } from "./interactions.js";
import { createElevatorSystem, FLOOR_LABELS } from "./elevator.js";
import { createIDEController } from "./ideUI.js";
import { createCutsceneController } from "./cutscenes.js";
import { createUIController } from "./ui.js";
import { mountHeistUI } from "./uiMount.js";
import { getBabylonVersionLabel } from "../pbrSynth.js";
import { applyFilmicColorGrading } from "../worldEngine.js";
import {
  applyBiomeHDRI,
  createCascadedDirectionalShadows,
  buildVolumetricGodRaysBabylon,
  kelvinToRGB,
  photometricIntensity,
  createBounceLight,
  createHardSpotLight,
  createAreaSoftboxLight,
  updateLightingRigForAct,
} from "../lightingEngine.js";

const B = window.BABYLON;

const BOOT_STAGE_LABELS = [
  "HEIST · ENGINE",
  "HEIST · ARCHITECTURE",
  "HEIST · CREW & AI",
  "HEIST · 3D ASSETS",
  "HEIST · SHADERS",
  "HEIST · READY",
];

function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function withTimeout(promise, ms, fallback = null) {
  let timer = 0;
  return Promise.race([
    Promise.resolve(promise).catch(() => fallback),
    new Promise((resolve) => { timer = setTimeout(() => resolve(fallback), ms); }),
  ]).finally(() => clearTimeout(timer));
}

function initInteractiveBoot() {
  const bootStartMs = performance.now();
  let bootTargetPct = 6;
  let bootDisplayPct = 0;
  let running = true;
  let acceptingInput = false;
  let rafId = 0;
  let lastTs = performance.now();

  const overlay = document.getElementById("boot-overlay");
  const bg = document.getElementById("boot-bg");
  const bar = document.getElementById("boot-bar");
  const pctEl = document.getElementById("boot-pct");
  const elapsedEl = document.getElementById("boot-elapsed");
  const statusEl = document.getElementById("boot-status");
  const stageEl = document.getElementById("boot-stage-label");
  const tipBtn = document.getElementById("boot-tip-btn");
  const tipTag = document.getElementById("boot-tip-tag");
  const tipText = document.getElementById("boot-tip-text");

  const tips = [
    "Unbolt the rooftop jali, drop one braided rope, and breach Floor 04.",
    "Grab 1 data file yourself — Arjun & Priya pull the other 3 rooms.",
    "Crouch behind desks and server racks to break guard sightlines.",
    "Solve Python/ML elevator auth in Monaco (Ctrl+Enter) to descend to Rohan's SUV.",
  ];
  let tipIdx = 0;
  const cycleTip = () => {
    tipIdx = (tipIdx + 1) % tips.length;
    if (tipTag) tipTag.textContent = `0${tipIdx + 1} / 0${tips.length}`;
    if (tipText) tipText.textContent = tips[tipIdx];
  };
  tipBtn?.addEventListener("click", cycleTip);

  // Lightweight GPU-only cursor parallax on hero backdrop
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
    set(pct, label, stageIdx = null) {
      bootTargetPct = Math.max(bootTargetPct, Math.min(100, pct));
      if (statusEl && label) statusEl.textContent = label;
      if (stageIdx !== null && stageEl && BOOT_STAGE_LABELS[stageIdx]) {
        stageEl.textContent = BOOT_STAGE_LABELS[stageIdx];
      }
    },
    isRunning: () => running && !acceptingInput,
    finish() {
      acceptingInput = true;
      this.set(100, "Entering BlackVault Round HQ", 5);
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

async function boot() {
  const bootCtrl = initInteractiveBoot();
  mountHeistUI("heist-ui-root");
  const bjsVer = getBabylonVersionLabel(B);
  bootCtrl.set(8, `Initializing ${bjsVer} WebGL2 engine`, 0);
  console.info(`[BlackVault] Runtime: ${bjsVer}`);
  await nextPaint();

  const canvas = document.getElementById("scene");
  // preserveDrawingBuffer: false & stencil: false eliminate full-backbuffer GPU copies (huge 120 FPS win!)
  const engine = new B.Engine(canvas, true, { preserveDrawingBuffer: false, stencil: false, powerPreference: "high-performance" });
  // Cap extreme Retina overdraw smoothly while keeping crisp native 1080p/1440p sharpness
  const dpr = Math.max(1.0, window.devicePixelRatio || 1.0);
  engine.setHardwareScalingLevel(dpr > 1.5 ? 1.25 : 1.0);
  const scene = new B.Scene(engine);
  scene.autoClear = true;
  scene.skipPointerMovePicking = true;
  if (B.ScenePerformancePriority) scene.performancePriority = B.ScenePerformancePriority.Intermediate;
  // Crisp bright sunlit daylight sky backdrop & soft atmospheric haze
  scene.clearColor = new B.Color4(0.76, 0.87, 0.96, 1);
  scene.fogMode = B.Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0022;
  scene.fogColor = new B.Color3(0.84, 0.91, 0.97);

  // Clean bright ACES Filmic daylight tone mapping + ColorCurves grading + optical vignette
  applyFilmicColorGrading(scene, "heist");
  scene.imageProcessingConfiguration.exposure = 1.00;
  scene.imageProcessingConfiguration.contrast = 1.05;

  // Per-floor 128px float/HDR biome IBL with indirect GI bounce lobes (4 total scene lights)
  applyBiomeHDRI(scene, 0, 128);
  // Direct Illumination (Kelvin-calibrated sun key) + GI Hemisphere + Indirect Bounce Fill
  const [sr, sg, sb] = kelvinToRGB(4850);
  const moon = new B.DirectionalLight("sunKey", new B.Vector3(0.45, -0.78, -0.45), scene);
  moon.position = new B.Vector3(-42, 74, 42);
  moon.intensity = photometricIntensity(2450, 1600);
  moon.diffuse = new B.Color3(sr, sg, sb);

  const [kr, kg, kb] = kelvinToRGB(8000);
  const hemi = new B.HemisphericLight("dayHemi", new B.Vector3(0, 1, 0), scene);
  hemi.intensity = 1.00;
  hemi.diffuse = new B.Color3(0.72 + kr * 0.28, 0.74 + kg * 0.26, 0.78 + kb * 0.22);
  hemi.groundColor = new B.Color3(0.58, 0.56, 0.52);

  // Indirect GI Bounce Fill (tracks exterior rooftop or active floor biome!)
  const giBounce = createBounceLight(scene, "giBounceFill", [0, 30, -14], 4200, 520, 48);
  // Hard-edge helicopter searchlight SpotLight (active ONLY during H145 approach/landing!)
  const heliSpot = createHardSpotLight(scene, "heliSearchSpot", [-40, 40, 30], [0.5, -0.7, -0.5], {
    angle: 0.48, exponent: 14.0, kelvin: 5900, lumens: 2100, range: 58, enabled: false,
  });
  // Babylon.js 9 RectAreaLight (graceful softbox fallback) illuminating the rooftop breach hatch during Act 4!
  const hatchArea = createAreaSoftboxLight(scene, "hatchAreaSoftbox", [0, 33.4, -24.2], [0, -1, -0.15], {
    width: 5.2, height: 3.4, kelvin: 5400, lumens: 980, range: 22, enabled: false,
  });

  const floorLightA = new B.PointLight("activeFloorLightA", new B.Vector3(0, FLOOR_H + 4.3, -11.5), scene);
  floorLightA.intensity = 0.85;
  floorLightA.range = 52;
  floorLightA.diffuse = B.Color3.FromHexString("#FFFBF0");

  const floorLightB = new B.PointLight("activeFloorLightB", new B.Vector3(0, FLOOR_H + 4.3, 11.5), scene);
  floorLightB.intensity = 0.72;
  floorLightB.range = 48;
  floorLightB.diffuse = B.Color3.FromHexString("#F0FDFA");

  function tintFloorLights(floorId) {
    const colHex = floorId === 1 ? "#FFFBF0" : floorId === 2 ? "#FEF3C7" : floorId === 3 ? "#E0F2FE" : floorId === 4 ? "#FFE4E6" : "#FEE2E2";
    const col = B.Color3.FromHexString(colHex);
    const y = floorId * FLOOR_H + (FLOOR_H - 1.1);
    floorLightA.position.set(0, y, -11.5);
    floorLightB.position.set(0, y, 11.5);
    floorLightA.diffuse = col;
    floorLightB.diffuse = col;
    floorLightA.range = 54;
    floorLightB.range = 50;

    if (floorId === 0) {
      // Exterior golden-hour haze & sunlit lobby
      floorLightA.intensity = 0.92;
      floorLightB.intensity = 0.72;
      scene.clearColor.set(0.84, 0.79, 0.72, 1);
      scene.fogColor.set(0.84, 0.78, 0.70);
      scene.fogDensity = 0.0020;
      hemi.intensity = 0.88;
      hemi.groundColor.set(0.46, 0.44, 0.40);
      moon.intensity = 1.48;
      scene.environmentIntensity = 0.72;
      if (scene.imageProcessingConfiguration) {
        scene.imageProcessingConfiguration.exposure = 1.00;
        scene.imageProcessingConfiguration.contrast = 1.08;
      }
    } else {
      // Deep obsidian-slate interior stealth fog — ZERO milky golden washout inside rooms!
      const isVault = floorId === 4;
      const isAI = floorId === 3;
      const isRD = floorId === 2;
      floorLightA.intensity = isVault ? 0.88 : isAI ? 0.95 : isRD ? 0.98 : 1.02;
      floorLightB.intensity = isVault ? 0.72 : isAI ? 0.78 : isRD ? 0.80 : 0.86;
      scene.clearColor.set(0.04, 0.05, 0.075, 1);
      scene.fogColor.set(0.045, 0.058, 0.088);
      scene.fogDensity = 0.0042;
      hemi.intensity = isVault ? 0.34 : isAI ? 0.40 : isRD ? 0.44 : 0.50;
      hemi.groundColor.set(0.08, 0.09, 0.12);
      moon.intensity = isVault ? 0.65 : isAI ? 0.74 : 0.82;
      scene.environmentIntensity = isVault ? 0.42 : isAI ? 0.48 : isRD ? 0.50 : 0.54;
      if (scene.imageProcessingConfiguration) {
        scene.imageProcessingConfiguration.exposure = isVault ? 0.94 : isAI ? 0.96 : isRD ? 0.97 : 0.98;
        scene.imageProcessingConfiguration.contrast = isVault ? 1.12 : 1.10;
      }
    }

    if (giBounce) {
      const bKelvin = floorId === 1 ? 3400 : floorId === 2 ? 4100 : floorId === 3 ? 6800 : floorId === 4 ? 2900 : 4400;
      const [br, bg, bb] = kelvinToRGB(bKelvin);
      giBounce.position.set(0, floorId * FLOOR_H + 1.4, -8.0);
      giBounce.diffuse.set(br, bg, bb);
      giBounce.intensity = floorId === 0 ? 0.42 : floorId === 4 ? 0.22 : 0.28;
    }
    applyBiomeHDRI(scene, floorId, 128);
  }

  // Stabilized 2-Cascade Shadow Maps (512px = 4x faster shadow pass, crisp soft edges & tuned bias!)
  const shadowGen = createCascadedDirectionalShadows(moon, {
    mapSize: 512,
    cascades: 2,
    lambda: 0.72,
    maxZ: 120,
    quality: B.ShadowGenerator.QUALITY_LOW,
    darkness: 0.26,
    refreshRate: 6,
  });
  const sm = shadowGen.getShadowMap ? shadowGen.getShadowMap() : null;

  // Primary Camera
  const camera = new B.FreeCamera("heistCam", new B.Vector3(0, 26, -68), scene);
  camera.minZ = 0.2;
  camera.maxZ = 650;
  camera.fov = 0.88;

  // High-Craft Babylon.js Post-Processing Pipeline (FXAA + subtle Bloom + Sharpen)
  let pipeline = null;
  try {
    if (B.DefaultRenderingPipeline) {
      pipeline = new B.DefaultRenderingPipeline("bvOpticalPipeline", false, scene, [camera]);
      pipeline.fxaaEnabled = true;
      pipeline.bloomEnabled = true;
      pipeline.bloomThreshold = 0.90;
      pipeline.bloomWeight = 0.14;
      pipeline.bloomKernel = 16;
      pipeline.bloomScale = 0.5;
      pipeline.sharpenEnabled = true;
      pipeline.sharpen.edgeAmount = 0.16;
      pipeline.imageProcessingEnabled = false; // keep crisp ACES config on scene directly
    }
  } catch {
    pipeline = null;
  }

  // SSAO2 removed in Heist for max FPS & instant boot (keeps crisp ACES + FXAA)
  const ssaoPipeline = null;

  // World Geometry & Props
  bootCtrl.set(20, "Synthesizing PBR materials & round HQ architecture", 1);
  await nextPaint();
  const mats = createHeistMaterials(scene);
  // Subtle satin architectural floor polish (no wet mirror glare!)
  [mats.execFloor, mats.secFloor].forEach((fm) => {
    if (fm?.clearCoat) { fm.clearCoat.isEnabled = true; fm.clearCoat.intensity = 0.14; fm.clearCoat.roughness = 0.42; }
  });
  const world = buildCircularHQAndCity(scene, mats, shadowGen);
  const heli = buildHelicopter(scene, mats, shadowGen);
  const suv = buildExtractionSUV(scene, mats);
  const { floors, pcPlacements, plantPlacements } = buildAllFloors(scene, mats, shadowGen);

  // Freeze static architectural materials for huge FPS boost & cap simultaneous lights at 4!
  const _dynamicMatNames = new Set(["execFloorMat", "secFloorMat", "waterMat", "extLowEGlass", "rappelRope", "heistDaySkyMat"]);
  Object.values(mats).forEach((m) => {
    if (!m) return;
    if ("maxSimultaneousLights" in m) m.maxSimultaneousLights = 4;
    if (typeof m.freeze === "function" && !m._isBvMirror && !m._bvFresnelPlugin && !_dynamicMatNames.has(m.name)) {
      m.freeze();
    }
  });

  // Planar MirrorTexture passes removed for ultra-lean, lag-free 120 FPS rendering (materials stay matte-satin)

  // Soft grounded radial contact shadow decal under Aria Chen (64px compressed)
  const cShTex = new B.DynamicTexture("ariaContactSh", { width: 64, height: 64 }, scene, true);
  const cCtx = cShTex.getContext();
  const cGrad = cCtx.createRadialGradient(32, 32, 2, 32, 32, 31);
  cGrad.addColorStop(0.0, "rgba(0,0,0,0.55)");
  cGrad.addColorStop(0.55, "rgba(0,0,0,0.22)");
  cGrad.addColorStop(1.0, "rgba(0,0,0,0.0)");
  cCtx.fillStyle = cGrad; cCtx.fillRect(0, 0, 64, 64);
  cShTex.hasAlpha = true; cShTex.update();
  const cShMat = new B.StandardMaterial("ariaCShMat", scene);
  cShMat.diffuseTexture = cShTex; cShMat.opacityTexture = cShTex;
  cShMat.disableLighting = true; cShMat.zOffset = -2;
  const contactShadow = B.MeshBuilder.CreatePlane("ariaContactShadow", { size: 1.55 }, scene);
  contactShadow.rotation.x = Math.PI / 2;
  contactShadow.material = cShMat;
  contactShadow.isPickable = false;
  contactShadow.setEnabled(false);

  const atriumGodRays = [];
  if (floors[1]) {
    atriumGodRays.push(buildVolumetricGodRaysBabylon(scene, floors[1].group, [
      { x: -3.8, y: 2.3, z: -8.5, top: 1.2, bot: 3.8, h: 4.5, rx: 0.16, rz: -0.18 },
      { x:  3.8, y: 2.3, z: -8.5, top: 1.2, bot: 3.8, h: 4.5, rx: 0.16, rz:  0.18 },
    ], "#FFF0C2", 0.048));
  }
  if (floors[4]) {
    atriumGodRays.push(buildVolumetricGodRaysBabylon(scene, floors[4].group, [
      { x: -3.5, y: 2.3, z: 7.4, top: 1.1, bot: 3.4, h: 4.5, rx: -0.14, rz: -0.16 },
      { x:  3.5, y: 2.3, z: 7.4, top: 1.1, bot: 3.4, h: 4.5, rx: -0.14, rz:  0.16 },
    ], "#FDA4AF", 0.042));
  }
  // Golden-hour exterior volumetric sun shafts across the round HQ crown (visible ONLY during exterior/cutscene!)
  const rooftopGodRays = buildVolumetricGodRaysBabylon(scene, world.terrainRoot, [
    { x: -16, y: 24, z: -20, top: 3.4, bot: 10.5, h: 36, rx: 0.18, rz: -0.46 },
    { x:  14, y: 26, z: -18, top: 3.0, bot:  9.2, h: 38, rx: 0.16, rz: -0.44 },
  ], "#FFE8B8", 0.052);
  if (rooftopGodRays) rooftopGodRays._bvAlpha = 0.052;
  const lightRig = { sun: moon, hemi, bounce: giBounce, shadowGen, rooftopRays: rooftopGodRays };

  // Build Team Rigs & Guard AI before streaming GLBs so every actor attaches immediately!
  bootCtrl.set(42, "Deploying crew rigs, guards & tactical controllers", 2);
  let plantAnimEntries = [];

  function syncPlantAnims(activeFloor) {
    for (let i = 0; i < plantAnimEntries.length; i++) {
      const pe = plantAnimEntries[i];
      const on = pe.floor === activeFloor || (activeFloor === -1 && pe.floor === 1);
      pe.groups.forEach((gr) => {
        if (on && !gr.isPlaying) { gr.speedRatio = pe.speed; gr.play(true); }
        else if (!on && gr.isPlaying) gr.pause();
      });
    }
  }

  // 4 Team Members (Aria playable; Marcus, Elena, Devon scripted/AI)
  const teamRigs = {};
  TEAM_MEMBERS.forEach((m) => {
    teamRigs[m.id] = buildHumanCharacter(scene, m, shadowGen);
    teamRigs[m.id].root.setEnabled(false);
  });

  // Floor Guard AI Controllers (Floors 1–4) + Ground Escape Chase Guards
  const floorGuards = {};
  for (const id of [1, 2, 3, 4]) {
    floorGuards[id] = createFloorGuards(scene, FLOOR_DEFS[id], floors[id].group, shadowGen);
  }
  const escapeGuards = createEscapeChaseGuards(scene, floors[0].group, shadowGen);
  escapeGuards.setVisible(false);

  // Stream & mount ALL 3D GLBs + crewmate suit recolors INSIDE the iconic loading screen!
  bootCtrl.set(48, "Loading all 3D GLB assets, breach rig & office props…", 3);
  await nextPaint();
  let assetPct = 48;
  const bumpAsset = (step, msg) => {
    assetPct = Math.min(84, assetPct + step);
    bootCtrl.set(assetPct, msg, 3);
  };

  const hdriTask = withTimeout(
    window.BABYLON.loadHDRIEnvironment?.(scene, "/assets/hdri/qwantani_sunset_puresky_1k.hdr", {
      envIntensity: 0.90,
      bgIntensity: 0.88,
      bgBlur: 0.0,
      rotationY: 0.45,
    })?.then(() => bumpAsset(6, "Golden-hour HDRI skylight active")),
    15000,
    null
  );
  const hqShellTask = withTimeout(
    mountBlenderHQAndCampus(scene, world, shadowGen)
      .then(() => bumpAsset(8, "HQ architectural shell & granite campus plaza mounted")),
    25000,
    null
  );
  const auTask = withTimeout(
    loadAmongUsGLBTemplate(scene, shadowGen)
      .then(async () => {
        await waitForCharacterRecolors();
        bumpAsset(7, "Realistic human operatives & security guards ready");
      }),
    35000,
    null
  );
  const vehTask = withTimeout(
    mountBlenderVehicles(scene, heli, suv, shadowGen)
      .then(() => bumpAsset(7, "H145 helicopter & armored SUV mounted")),
    20000,
    null
  );
  const extTask = withTimeout(
    mountBlenderExteriorGLBs(scene, world, shadowGen)
      .then(() => bumpAsset(8, "Campus trees, skyline & rooftop equipment mounted")),
    25000,
    null
  );
  const breachTask = withTimeout(
    mountBlenderBreachGLBs(scene, world.breachPack, shadowGen)
      .then(() => bumpAsset(6, "Rooftop hatch, jali & braided rope mounted")),
    20000,
    null
  );
  const furnitureTask = withTimeout(
    mountBlenderFurnitureGLBs(scene, floors, shadowGen)
      .then(() => bumpAsset(8, "Portals, racks, consoles & interior props mounted")),
    25000,
    null
  );
  const decorTask = withTimeout(
    loadAndMountGLBDecor(scene, mats, floors, pcPlacements, plantPlacements, shadowGen)
      .then((res) => {
        plantAnimEntries = res?.plantAnimEntries || [];
        bumpAsset(5, "Workstations & animated foliage mounted");
      }),
    20000,
    null
  );

  await Promise.allSettled([hdriTask, hqShellTask, auTask, vehTask, extTask, breachTask, furnitureTask, decorTask]);

  // State & Controllers
  const state = createInitialState();
  initAudio(state.settings);

  const playerCtrl = createPlayerController(scene, canvas, teamRigs.aria, camera, {
    onPointerLockLost() {
      if (state.mode === "playing" || state.mode === "escape") {
        state.mode = "paused";
        playerCtrl.setEnabled(false);
        ui.showPause(true);
      }
    },
  });
  playerCtrl.setSensitivity(state.settings.mouseSensitivity);

  // ── Unified Interaction System + Real Manually Controlled Elevator State Machine ──
  const interactions = createInteractionSystem();
  const elvPanel = document.getElementById("elevator-panel");
  const elvDirEl = document.getElementById("elv-dir");
  const elvFloorEl = document.getElementById("elv-floor-display");
  const elvStateEl = document.getElementById("elv-state-label");
  const elvMsgEl = document.getElementById("elv-msg");
  const elvStopBtn = document.getElementById("elv-stop-btn");
  const elvBtns = Array.from(document.querySelectorAll("[data-elv-floor]"));
  let elvPanelPinned = false;

  function canAccessFloorFromElevator(destFloor) {
    if (destFloor === 5 || destFloor === 4) return { allowed: true };
    if (destFloor >= state.highestUnlockedFloor && destFloor > 0) return { allowed: true };
    const reqFloor = destFloor + 1;
    const reqDef = FLOOR_DEFS[reqFloor];
    if (reqDef?.challengeId && state.completedChallenges.has(reqDef.challengeId)) return { allowed: true };
    if (destFloor === 0 && state.completedChallenges.has(FLOOR_DEFS[1].challengeId)) return { allowed: true };
    // Allow launching Python/ML override directly if all 4 files on current floor are collected!
    if (destFloor === state.currentFloor - 1 && state.currentFloor >= 1 && state.currentFloor <= 4) {
      const fNodes = floors[state.currentFloor]?.dataNodes || [];
      const allDone = fNodes.every((n) => n.collected);
      const youDone = fNodes.some((n) => state.playerCollectedIds.has(n.id));
      if (allDone && youDone) return { allowed: false, triggerOverride: true, reason: `Override required for ${FLOOR_LABELS[destFloor]}` };
      if (!youDone) return { allowed: false, reason: "Collect 1 key file first" };
      return { allowed: false, reason: `Await remaining ${fNodes.filter((n) => !n.collected).length} files` };
    }
    return { allowed: false, reason: `${FLOOR_LABELS[destFloor]} locked · clear prior floor` };
  }

  function renderElevatorPanel(snap) {
    if (!elvPanel) return;
    const show = (state.mode === "playing" || state.mode === "escape") && (snap.playerInside || elvPanelPinned) && state.currentFloor !== 5;
    elvPanel.classList.toggle("hidden", !show);
    if (!show) return;
    if (elvFloorEl) elvFloorEl.textContent = snap.displayLabel;
    if (elvDirEl) elvDirEl.textContent = snap.direction > 0 ? "▲" : snap.direction < 0 ? "▼" : "—";
    if (elvStateEl) elvStateEl.textContent = snap.state === "EMERGENCY_STOP" ? "HALTED" : snap.state.replace("_", " ");
    if (elvMsgEl) elvMsgEl.textContent = snap.statusMessage || "";
    if (elvStopBtn) elvStopBtn.classList.toggle("is-engaged", snap.state === "EMERGENCY_STOP");
    elvBtns.forEach((btn) => {
      const f = Number(btn.dataset.elvFloor);
      const access = canAccessFloorFromElevator(f);
      btn.classList.toggle("is-current", f === snap.displayFloor && snap.state !== "MOVING");
      btn.classList.toggle("is-target", f === snap.targetFloor && snap.state === "MOVING");
      btn.classList.toggle("is-locked", !access.allowed);
    });
  }

  const elevator = createElevatorSystem(scene, floors, {
    checkFloorAccess: (dest) => canAccessFloorFromElevator(dest),
    onLockedFloorClick: () => {
      const def = FLOOR_DEFS[state.currentFloor];
      if (!def?.challengeId) return;
      elvPanelPinned = false;
      renderElevatorPanel(elevator.getSnapshot());
      setMode("ide");
      playerCtrl.setEnabled(false);
      playerCtrl.releasePointerLock();
      const submitLabel = def.challengeId === "ml_classification" ? "Submit & Next Lock" : "Submit & Unlock Elevator";
      ide.open(def.challengeId, state.currentFloor, def.doorType, { submitLabel });
    },
    onDoorOpen: () => callOptionalSfx("playDoorSlideSFX"),
    onDoorClose: () => callOptionalSfx("playDoorSlideSFX"),
    onMoveStart: (_from, _to, dir) => {
      callOptionalSfx("playDoorSlideSFX");
      callOptionalSfx("setElevatorMotorSound", true, dir !== 0 ? 0.5 : 0.2);
    },
    onFloorVisibilitySwap: (_from, to) => {
      if (to >= 0 && to <= 4 && floors[to]) {
        floors[to].setVisible(true);
      }
    },
    onFloorArrived: (arrivedFloor) => {
      callOptionalSfx("setElevatorMotorSound", false, 0);
      if (!elevator.isPlayerInside()) return;
      if (arrivedFloor === 5) {
        // Walk cleanly out of the North Rooftop Stairwell Pavilion onto the sunlit deck!
        elvPanelPinned = false;
        enterFloor(5, { fromElevator: true });
      } else {
        // Seamlessly swap active mission floor while doors slide open!
        const prev = state.currentFloor;
        state.currentFloor = arrivedFloor;
        for (const id of [0, 1, 2, 3, 4]) {
          floors[id].setVisible(id === arrivedFloor);
          if (floorGuards[id]) floorGuards[id].setVisible(id === arrivedFloor && arrivedFloor !== 0);
        }
        tintFloorLights(arrivedFloor);
        syncPlantAnims(arrivedFloor);
        callOptionalSfx("setEnvironmentAmbience", arrivedFloor === 0 ? "exterior" : "indoor");
        if (arrivedFloor === 0 && prev > 0) {
          setMode("escape");
          state.escapePhase = "running";
          if (suv?.marker) suv.marker.setEnabled(true);
          escapeGuards.reset(); escapeGuards.setVisible(true);
          setMusicMode("chase");
          playAlertKlaxon();
        } else if (arrivedFloor >= 1 && arrivedFloor <= 4) {
          resetTeammatesForFloor(arrivedFloor, { x: 0, z: 7.4, yaw: 0 });
          if (floorGuards[arrivedFloor]) floorGuards[arrivedFloor].reset();
          state.floorStartSnapshot = captureFloorSnapshot(state);
        }
        persistProgress(state);
      }
    },
    onChime: () => callOptionalSfx("playElevatorChime"),
    onEmergencyStop: () => {
      callOptionalSfx("setElevatorMotorSound", false, 0);
      callOptionalSfx("playElevatorBrakeStop");
      playerCtrl.triggerShake(0.14);
    },
    onPlayerCabinChange: (inside) => {
      if (!inside) elvPanelPinned = false;
      renderElevatorPanel(elevator.getSnapshot());
    },
    onStateChange: (snap) => renderElevatorPanel(snap),
  });

  // Wire Elevator Panel DOM Buttons
  elvBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      callOptionalSfx("playUiClick");
      elevator.requestFloor(Number(btn.dataset.elvFloor));
    });
  });
  document.getElementById("elv-open-btn")?.addEventListener("click", () => {
    callOptionalSfx("playUiClick");
    elevator.requestOpenDoors();
  });
  document.getElementById("elv-close-btn")?.addEventListener("click", () => {
    callOptionalSfx("playUiClick");
    elevator.requestCloseDoors();
  });
  elvStopBtn?.addEventListener("click", () => {
    callOptionalSfx("playUiClick");
    elevator.toggleEmergencyStop();
  });

  // Register reusable floor-independent rooftop stairwell return trigger
  interactions.register("rooftop_return_stairs", {
    floorId: 5,
    x: 0,
    z: 13.6,
    radius: 3.6,
    key: "E",
    label: "Descend to Floor 04",
    priority: 2,
    onInteract() {
      callOptionalSfx("playDoorSlideSFX");
      enterFloor(4, { fromRooftop: true });
    },
  });

  // Non-graphic cartoon confrontation state (when a guard catches Aria)
  let confrontation = null;
  const scufflePuffs = [];
  const puffMat = new B.StandardMaterial("scufflePuffMat", scene);
  puffMat.diffuseColor = B.Color3.FromHexString("#FEF3C7");
  puffMat.emissiveColor = B.Color3.FromHexString("#F59E0B");
  puffMat.alpha = 0.78;
  puffMat.disableLighting = true;
  for (let i = 0; i < 6; i++) {
    const p = B.MeshBuilder.CreateSphere(`scPuff_${i}`, { diameter: 0.42, segments: 8 }, scene);
    p.material = puffMat;
    p.isPickable = false;
    p.setEnabled(false);
    scufflePuffs.push(p);
  }
  const scuffleRing = B.MeshBuilder.CreateTorus("scRing", { diameter: 1.8, thickness: 0.09, tessellation: 20 }, scene);
  scuffleRing.material = mats.redGlow;
  scuffleRing.isPickable = false;
  scuffleRing.setEnabled(false);

  function hideScuffleFx() {
    scufflePuffs.forEach((p) => p.setEnabled(false));
    scuffleRing.setEnabled(false);
  }

  function startConfrontation(catcherGuard, reasonText) {
    if (state.mode === "confrontation" || state.mode === "failed") return;
    state.mode = "confrontation";
    playerCtrl.setEnabled(false);
    playerCtrl.releasePointerLock();
    setMusicMode("off");
    playConfrontation();
    const baseY = state.currentFloor * FLOOR_H + 0.10;
    const gObj = catcherGuard || { rig: null, x: playerCtrl.pos.x + 1.2, z: playerCtrl.pos.z };
    const dx = playerCtrl.pos.x - gObj.x;
    const dz = playerCtrl.pos.z - gObj.z;
    const d = Math.max(0.01, Math.hypot(dx, dz));
    const nx = dx / d;
    const nz = dz / d;
    // Place guard cleanly facing Aria ~1.35m away (slowing down for the face-off)
    const gx = playerCtrl.pos.x - nx * 1.35;
    const gz = playerCtrl.pos.z - nz * 1.35;
    confrontation = {
      timer: 0,
      duration: 2.25,
      reason: reasonText || "SECURITY GUARDS CAUGHT YOU!",
      guard: gObj,
      gx,
      gz,
      px: playerCtrl.pos.x,
      pz: playerCtrl.pos.z,
      baseY,
      nx,
      nz,
    };
    scuffleRing.setEnabled(true);
    scufflePuffs.forEach((p) => p.setEnabled(true));
    radio("elena", "Security caught you — hold on!");
  }

  // Pooled 3D Collectible Extraction Burst VFX (zero runtime allocations!)
  const collectBurstMat = new B.StandardMaterial("collectBurstMat", scene);
  collectBurstMat.diffuseColor = B.Color3.FromHexString("#FFD400");
  collectBurstMat.emissiveColor = B.Color3.FromHexString("#FFE066");
  collectBurstMat.alpha = 0.92;
  collectBurstMat.disableLighting = true;
  const collectBurstRing = B.MeshBuilder.CreateTorus("collectBurstRing", { diameter: 1.4, thickness: 0.08, tessellation: 28 }, scene);
  collectBurstRing.material = collectBurstMat;
  collectBurstRing.isPickable = false;
  collectBurstRing.setEnabled(false);
  const collectSparks = [];
  for (let i = 0; i < 10; i++) {
    const sp = B.MeshBuilder.CreatePolyhedron(`cSpark_${i}`, { type: 1, size: 0.11 }, scene);
    sp.material = collectBurstMat;
    sp.isPickable = false;
    sp.setEnabled(false);
    collectSparks.push(sp);
  }
  const collectBurst = { active: false, t: 0, dur: 0.65, x: 0, y: 0, z: 0 };
  function triggerCollectBurst(x, floorId, z) {
    collectBurst.active = true;
    collectBurst.t = 0;
    collectBurst.x = x;
    collectBurst.y = floorId * FLOOR_H + 1.05;
    collectBurst.z = z;
    collectBurstRing.setEnabled(true);
    for (let i = 0; i < collectSparks.length; i++) collectSparks[i].setEnabled(true);
  }
  function tickCollectBurst(dt) {
    if (!collectBurst.active) return;
    collectBurst.t += dt;
    const k = Math.min(1, collectBurst.t / collectBurst.dur);
    const eOut = 1 - (1 - k) * (1 - k);
    collectBurstRing.position.set(collectBurst.x, collectBurst.y - 0.8 + eOut * 0.5, collectBurst.z);
    const rs = 0.6 + eOut * 2.4;
    collectBurstRing.scaling.set(rs, 1, rs);
    collectBurstMat.alpha = Math.max(0.02, 0.92 * (1 - k));
    for (let i = 0; i < collectSparks.length; i++) {
      const a = (i / collectSparks.length) * Math.PI * 2 + k * 1.4;
      const rad = 0.35 + eOut * 1.9;
      collectSparks[i].position.set(
        collectBurst.x + Math.cos(a) * rad,
        collectBurst.y + Math.sin(k * Math.PI) * 1.15 + (i % 3) * 0.18,
        collectBurst.z + Math.sin(a) * rad
      );
      const ss = Math.max(0.01, 1 - k * 0.95);
      collectSparks[i].scaling.set(ss, ss, ss);
    }
    if (k >= 1) {
      collectBurst.active = false;
      collectBurstRing.setEnabled(false);
      for (let i = 0; i < collectSparks.length; i++) collectSparks[i].setEnabled(false);
    }
  }

  // Pre-allocated scratch objects for zero-GC main loop
  const _tmpCamTarget = new B.Vector3();
  const _tmpPromptWorld = new B.Vector3();
  const _tmpPromptScreen = new B.Vector3();
  const _identityMat = B.Matrix?.Identity ? B.Matrix.Identity() : null;
  const _promptScreenOut = { x: 0, y: 0 };
  const _teammateHudBuf = [
    { x: 0, z: 0, color: "#38BDF8" },
    { x: 0, z: 0, color: "#F43F5E" },
  ];
  const _emptyTeammates = [];
  const _promptWorldScratch = { x: 0, y: 0, z: 0 };

  let menuOrbitAngle = -Math.PI * 0.52;
  let menuRenderAccum = 0;
  let pausedRenderAccum = 0;
  let simAccum = 0;
  let hitstopTimer = 0;
  let empGraceTimer = 0;
  let bonusChallengeTimer = 0;
  let lastAlertAudioTs = 0;
  let lastSuspAudioTs = 0;
  let lastNoisePingTs = 0;
  let activePromptAction = null;
  let activePromptHasWorldPos = false;
  let floorSpawnGrace = 0;
  let hudAccum = 0;
  let lastHudKey = "";
  let prevRoomLabel = "";

  function setMode(nextMode) {
    state.mode = nextMode;
    document.body.dataset.bvMode = nextMode;
    setAudioPaused(nextMode === "paused" || nextMode === "ide");
  }

  function dimConsoleMesh(_floorObj, _nodeId) {
    // Handled natively by nd.attachScreenMats() -> nd.collect()/nd.reset() in floors.js + blenderAssets.js
  }

  function cancelBonusChallengeTimer() {
    if (bonusChallengeTimer) {
      clearTimeout(bonusChallengeTimer);
      bonusChallengeTimer = 0;
    }
  }

  function getSurfaceAt(floorId, x, z) {
    if (floorId === 0) return z < -25.0 ? "asphalt" : "stone";
    if (floorId === 1) {
      if ((x > -15.5 && x < -9.7 && z > -9.5 && z < -3.3) || (Math.abs(x) < 2.8 && z > -16.6 && z < -13.0)) return "carpet";
      return "stone";
    }
    if (floorId === 2) return "metal";
    return "stone";
  }

  function setQualityUI(q) {
    state.settings.quality = q;
    saveSettings(state.settings);
    applyQuality(q);
  }

  document.body.dataset.bvMode = "boot";

  function setPostFxForMode(mode) {
    const isCine = mode === "cutscene";
    const q = state.settings.quality;
    if (pipeline) {
      pipeline.fxaaEnabled = q !== "performance";
      pipeline.bloomEnabled = !isCine && q === "high";
      pipeline.sharpenEnabled = !isCine && q === "high";
    }
    if (ssaoPipeline) {
      const mgr = scene.postProcessRenderPipelineManager;
      try {
        if (!isCine && q === "high") mgr.attachCamerasToPipeline("bvSSAO2", camera);
        else mgr.detachCamerasFromPipeline("bvSSAO2", camera);
      } catch {}
    }
    // Freeze shadow map completely during cutscene (0 extra shadow passes/frame — heli uses dynamic heliShadow decal!)
    if (sm) sm.refreshRate = isCine ? 0 : (q === "high" ? 4 : q === "balanced" ? 6 : 0);
  }

  const isIntegratedGpu = (() => {
    try {
      const gl = canvas?.getContext?.("webgl2") || canvas?.getContext?.("webgl");
      const dbg = gl?.getExtension?.("WEBGL_debug_renderer_info");
      const r = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "") : "";
      return /intel.*(uhd|hd graphics|iris)|swiftshader|llvmpipe|software/i.test(r);
    } catch {
      return false;
    }
  })();

  let lastAppliedShadowSize = 0;
  function applyQuality(q) {
    if (typeof engine.setQualityTier === "function") {
      engine.setQualityTier(q);
    }
    // Keep Intel UHD 620 crisp at 1.0 DPR on balanced (zero compositor bloat/overdraw!)
    if (q === "balanced" && isIntegratedGpu) {
      engine.setMaxPixelRatio?.(1.0);
      engine.setHardwareScalingLevel(1.0);
    } else if (q === "balanced") {
      engine.setMaxPixelRatio?.(1.25);
      engine.setHardwareScalingLevel(1.0);
    } else if (q === "high") {
      engine.setMaxPixelRatio?.(isIntegratedGpu ? 1.25 : 1.75);
      engine.setHardwareScalingLevel(1.0);
    } else {
      engine.setMaxPixelRatio?.(1.0);
      engine.setHardwareScalingLevel(1.25);
    }
    const targetSh = q === "performance" ? 512 : 1024;
    if (targetSh !== lastAppliedShadowSize) {
      lastAppliedShadowSize = targetSh;
      shadowGen?.setShadowMapSize?.(targetSh);
    }
    document.body.classList.toggle("quality-performance", q === "performance");
    setPostFxForMode(state.mode);
  }
  applyQuality(state.settings.quality);
  playerCtrl.setPointerLockEnabled(Boolean(state.settings.pointerLockEnabled));

  let fpsReadout = 60;
  let lastFpsSample = 0;

  // Cooperative AI Teammates (Arjun & Priya) navigate cleanly through 4m room doorways & around desks!
  const aiMates = [
    { id: "marcus", label: "Arjun", color: "#38BDF8", x: -1.8, z: 10.6, yaw: Math.PI, targetNode: null, waypoints: [], collectTimer: 0, speed: 3.65, lastX: -1.8, lastZ: 10.6, stuckTimer: 0, bestNodeDist: Infinity },
    { id: "elena",  label: "Priya", color: "#F43F5E", x:  1.8, z: 10.6, yaw: Math.PI, targetNode: null, waypoints: [], collectTimer: 0, speed: 3.50, lastX:  1.8, lastZ: 10.6, stuckTimer: 0, bestNodeDist: Infinity },
  ];

  function resetTeammatesForFloor(floorId, spawn) {
    const y = floorId * FLOOR_H + 0.10;
    for (let i = 0; i < aiMates.length; i++) {
      const m = aiMates[i];
      m.x = spawn.x + (i === 0 ? -1.85 : 1.85);
      m.z = spawn.z + (floorId === 1 ? -0.9 : 0.9);
      m.lastX = m.x;
      m.lastZ = m.z;
      m.yaw = spawn.yaw || 0;
      m.targetNode = null;
      m.waypoints = [];
      m.collectTimer = 0;
      m.stuckTimer = 0;
      m.bestNodeDist = Infinity;
      const rig = teamRigs[m.id];
      rig.root.position.set(m.x, y, m.z);
      rig.root.rotation.y = m.yaw;
      rig.root.setEnabled(floorId >= 0);
    }
  }

  function slideTeammate(nx, nz, colliders) {
    const pad = 0.42;
    for (let iter = 0; iter < 2; iter++) {
      const r = Math.hypot(nx, nz);
      if (r < 5.5) {
        const s = 5.5 / Math.max(0.1, r);
        nx *= s; nz *= s;
      } else if (r > 23.6) {
        const s = 23.6 / r;
        nx *= s; nz *= s;
      }
      for (let i = 0; i < colliders.length; i++) {
        const b = colliders[i];
        if (nx > b.minX - pad && nx < b.maxX + pad && nz > b.minZ - pad && nz < b.maxZ + pad) {
          const dL = Math.abs(nx - (b.minX - pad));
          const dR = Math.abs(b.maxX + pad - nx);
          const dD = Math.abs(nz - (b.minZ - pad));
          const dU = Math.abs(b.maxZ + pad - nz);
          const minD = Math.min(dL, dR, dD, dU);
          if (minD === dL) nx = b.minX - pad;
          else if (minD === dR) nx = b.maxX + pad;
          else if (minD === dD) nz = b.minZ - pad;
          else nz = b.maxZ + pad;
        }
      }
    }
    return [nx, nz];
  }

  function updateTeammates(dt, floorId, fObj) {
    if (floorId < 1 || floorId > 4) return _emptyTeammates;
    const baseY = floorId * FLOOR_H + 0.10;
    const nodes = fObj.dataNodes;
    const guards = floorGuards[floorId]?.guards || [];
    let youCount = 0;
    let uncollectedCount = 0;
    for (let i = 0; i < nodes.length; i++) {
      if (state.playerCollectedIds.has(nodes[i].id)) youCount++;
      if (!nodes[i].collected) uncollectedCount++;
    }

    // Squad leaves at least 1 node for Ananya if she hasn't grabbed hers yet
    const maxAiCanTake = youCount >= 1 ? uncollectedCount : Math.max(0, uncollectedCount - 1);
    let activeClaims = 0;
    for (let i = 0; i < aiMates.length; i++) {
      if (aiMates[i].targetNode && !aiMates[i].targetNode.collected) activeClaims++;
    }

    for (let mi = 0; mi < aiMates.length; mi++) {
      const m = aiMates[mi];
      const rig = teamRigs[m.id];
      rig.root.setEnabled(true);

      // Guard-awareness: teammates duck crouched & pause instead of blindly sprinting through guard cones!
      let nearestGuardDist = Infinity;
      for (let gi = 0; gi < guards.length; gi++) {
        const g = guards[gi];
        const gd = Math.hypot(g.x - m.x, g.z - m.z);
        if (gd < nearestGuardDist) nearestGuardDist = gd;
      }
      const sneakingPastGuard = nearestGuardDist < 8.2;
      const freezingForGuard = nearestGuardDist < 4.6;

      if (m.targetNode && m.targetNode.collected) {
        m.targetNode = null;
        m.waypoints.length = 0;
        m.collectTimer = 0;
        m.stuckTimer = 0;
        m.bestNodeDist = Infinity;
      }

      if (!m.targetNode && activeClaims < maxAiCanTake && (youCount >= 1 || uncollectedCount > 1)) {
        let bestNode = null;
        let bestD = Infinity;
        for (let ni = 0; ni < nodes.length; ni++) {
          const n = nodes[ni];
          if (n.collected) continue;
          let isClaimed = false;
          for (let k = 0; k < aiMates.length; k++) {
            if (aiMates[k].targetNode === n) { isClaimed = true; break; }
          }
          if (isClaimed) continue;
          const d = Math.hypot(n.x - m.x, n.z - m.z);
          if (d < bestD) { bestD = d; bestNode = n; }
        }
        if (bestNode) {
          m.targetNode = bestNode;
          m.bestNodeDist = bestD;
          m.stuckTimer = 0;
          const tSide = bestNode.x < 0 ? -1 : 1;
          const tDoorZ = bestNode.z < 0 ? -6.2 : 9.8;
          const curSide = m.x < 0 ? -1 : 1;
          const curDoorZ = m.z < 2.0 ? -6.2 : 9.8;
          const wp = [];
          if (Math.abs(m.x) > 7.6) wp.push({ x: curSide * 6.4, z: curDoorZ });
          if (Math.abs(m.z - tDoorZ) > 2.2 || curSide !== tSide) {
            if (curSide !== tSide && Math.abs(m.z) < 7.0) wp.push({ x: curSide * 6.4, z: tDoorZ });
            wp.push({ x: tSide * 6.4, z: tDoorZ });
          }
          wp.push({ x: tSide * 9.8, z: tDoorZ });
          if (floorId === 1 && bestNode.id === "f1_d1") {
            wp.push({ x: -10.2, z: -3.5 });
            wp.push({ x: -13.8, z: -3.5 });
          }
          wp.push({ x: bestNode.x, z: bestNode.z });
          m.waypoints = wp;
          activeClaims++;
        }
      }

      let animMode = freezingForGuard ? "crouch" : "idle";
      let moveSpd = 0;
      let turnRate = 0;
      if (freezingForGuard) {
        rig.setRingMode?.("hidden");
      } else if (m.targetNode) {
        rig.setRingMode?.(sneakingPastGuard ? "hidden" : "default");
        const dx = m.targetNode.x - m.x;
        const dz = m.targetNode.z - m.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.55) {
          m.yaw = Math.atan2(dx, dz);
          m.collectTimer += dt;
          m.stuckTimer = 0;
          animMode = "interact";
          if (m.collectTimer >= 1.65) {
            const node = m.targetNode;
            m.targetNode = null;
            m.waypoints.length = 0;
            m.collectTimer = 0;
            if (!node.collected) {
              node.startCollect();
              dimConsoleMesh(fObj, node.id);
              state.collectedIds.add(node.id);
              awardScore(state, SCORE_VALUES.teammateNode);
              triggerCollectBurst(node.x, floorId, node.z);
              callOptionalSfx("playCollectTick");
              playDataExtract();
              persistProgress(state);
              let left = 0, pDone = 0;
              for (let k = 0; k < nodes.length; k++) {
                if (!nodes[k].collected) left++;
                if (state.playerCollectedIds.has(nodes[k].id)) pDone++;
              }
              if (left === 0 && pDone >= 1) radio(m.id, `${m.label}: Got ${node.label}! All 4/4 done — hit the North Elevator!`);
              else if (pDone < 1 && left === 1) radio(m.id, `${m.label}: Secured ${node.label}! Grab the last file, Ananya!`);
              else radio(m.id, `${m.label}: Pulled ${node.label}. ${left} left on this floor.`);
            }
          }
        } else {
          if (dist < m.bestNodeDist - 0.3) {
            m.bestNodeDist = dist;
            m.stuckTimer = 0;
          } else {
            m.stuckTimer += dt;
          }
          if (m.waypoints.length > 1) {
            const curWp = m.waypoints[0];
            if (Math.hypot(curWp.x - m.x, curWp.z - m.z) < 0.95) m.waypoints.shift();
          }
          // Non-cheating doorway re-routing on stall (NO teleport through walls!)
          if (m.stuckTimer > 2.6) {
            const curSide = m.x < 0 ? -1 : 1;
            const tSide = m.targetNode.x < 0 ? -1 : 1;
            const doorZ = m.targetNode.z < 0 ? -6.2 : 9.8;
            m.waypoints = [
              { x: curSide * 6.4, z: m.z < 2.0 ? -6.2 : 9.8 },
              { x: tSide * 6.4, z: doorZ },
              { x: tSide * 9.8, z: doorZ },
              { x: m.targetNode.x, z: m.targetNode.z },
            ];
            m.stuckTimer = 0;
            m.bestNodeDist = dist;
          }
          const activeWp = m.waypoints.length > 0 ? m.waypoints[0] : m.targetNode;
          const gdx = activeWp.x - m.x;
          const gdz = activeWp.z - m.z;
          const gDist = Math.max(0.01, Math.hypot(gdx, gdz));
          const effSpd = sneakingPastGuard ? 2.15 : m.speed;
          const stepX = m.x + (gdx / gDist) * effSpd * dt;
          const stepZ = m.z + (gdz / gDist) * effSpd * dt;
          const [nx, nz] = slideTeammate(stepX, stepZ, fObj.colliders);
          const prevYaw = m.yaw;
          m.yaw = Math.atan2(nx - m.x || gdx, nz - m.z || gdz);
          turnRate = Math.max(-4, Math.min(4, (m.yaw - prevYaw) / Math.max(0.01, dt)));
          m.lastX = m.x; m.lastZ = m.z;
          m.x = nx; m.z = nz;
          moveSpd = effSpd;
          animMode = sneakingPastGuard ? "crouch" : "walk";
        }
      } else {
        rig.setRingMode?.(sneakingPastGuard ? "hidden" : "default");
        const holdSide = mi === 0 ? -2.4 : 2.4;
        const holdX = Math.abs(playerCtrl.pos.z - 6.2) < 3.0 && Math.abs(playerCtrl.pos.x) < 3.0 ? holdSide : playerCtrl.pos.x + holdSide;
        const holdZ = playerCtrl.pos.z + 2.2;
        const dx = holdX - m.x;
        const dz = holdZ - m.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.2) {
          const effSpd = sneakingPastGuard ? 2.0 : 2.8;
          const [nx, nz] = slideTeammate(m.x + (dx / d) * effSpd * dt, m.z + (dz / d) * effSpd * dt, fObj.colliders);
          m.yaw = Math.atan2(nx - m.x || dx, nz - m.z || dz);
          m.x = nx; m.z = nz;
          moveSpd = effSpd;
          animMode = sneakingPastGuard ? "crouch" : "walk";
        }
      }

      rig.root.position.set(m.x, baseY, m.z);
      rig.root.rotation.y = m.yaw;
      rig.animate(dt, animMode, moveSpd, turnRate);
      _teammateHudBuf[mi].x = m.x;
      _teammateHudBuf[mi].z = m.z;
      _teammateHudBuf[mi].color = m.color;
    }

    // Teammate-to-teammate separation so Arjun & Priya never overlap!
    if (aiMates.length >= 2) {
      const a = aiMates[0], b = aiMates[1];
      const sdx = b.x - a.x, sdz = b.z - a.z;
      const sd = Math.hypot(sdx, sdz);
      if (sd > 0.001 && sd < 1.15) {
        const push = (1.15 - sd) * 0.5;
        const nx = sdx / sd, nz = sdz / sd;
        [a.x, a.z] = slideTeammate(a.x - nx * push, a.z - nz * push, fObj.colliders);
        [b.x, b.z] = slideTeammate(b.x + nx * push, b.z + nz * push, fObj.colliders);
        teamRigs[a.id].root.position.set(a.x, baseY, a.z);
        teamRigs[b.id].root.position.set(b.x, baseY, b.z);
      }
    }

    return _teammateHudBuf;
  }

  function setRooftopRaysVisible(on) {
    if (rooftopGodRays) rooftopGodRays.meshes.forEach((m) => m.setEnabled(on));
  }

  function showOnlyFloorAndContext(floorId, showEscapeSquad = false) {
    for (const id of [0, 1, 2, 3, 4]) {
      floors[id].setVisible(id === floorId);
      if (floorGuards[id]) floorGuards[id].setVisible(id === floorId);
    }
    setRooftopRaysVisible(floorId === 0);
    escapeGuards.setVisible(showEscapeSquad);
    syncPlantAnims(floorId);
    shadowGen?.setShadowFrustum?.(floorId === 0 ? 45 : 28);
    // Apply per-floor moody stealth contrast & obsidian indoor fog AFTER frustum setup (never clobbered by exterior preset!)
    tintFloorLights(floorId);
    contactShadow.setEnabled(true);
    teamRigs.aria.root.setEnabled(true);
    // Keep Arjun & Priya active on EVERY playable floor so they cooperatively collect data!
    teamRigs.marcus.root.setEnabled(true);
    teamRigs.elena.root.setEnabled(true);
    teamRigs.devon.root.setEnabled(floorId === 0);
    if (floorId === 0) {
      teamRigs.devon.root.position.set(1.9, 0.10, EXTRACTION_SUV_POS.z + 0.5);
      teamRigs.devon.root.rotation.y = 0;
    }
  }

  // Progressive cutscene staging — NEVER renders all 4 heavy interior floors behind glass at once!
  function setCutsceneStage(stage) {
    if (stage === "exterior-wide") {
      // Only ground lobby shell visible through open entrance; hide 1F–4F full interiors (huge FPS boost!)
      for (const id of [0, 1, 2, 3, 4]) {
        floors[id].setVisible(id === 0);
        if (floorGuards[id]) floorGuards[id].setVisible(false);
      }
      setRooftopRaysVisible(true);
      syncPlantAnims(-99);
      shadowGen?.setShadowFrustum?.(45);
      tintFloorLights(0);
      if (giBounce) giBounce.position.set(0, world.ROOF_Y + 2.4, -18);
    } else if (stage === "rooftop-breach" || stage === "rope-drop") {
      // Pre-stage ONLY Floor 04 so the rope drop enters seamlessly with zero pop-in or 1F–3F overhead!
      for (const id of [0, 1, 2, 3, 4]) {
        floors[id].setVisible(id === 4);
        if (floorGuards[id]) floorGuards[id].setVisible(false);
      }
      setRooftopRaysVisible(true);
      syncPlantAnims(4);
      if (stage === "rope-drop") tintFloorLights(4);
      else tintFloorLights(0);
      if (giBounce) giBounce.position.set(0, stage === "rope-drop" ? 4 * FLOOR_H + 1.6 : world.ROOF_Y + 2.2, -20);
    } else if (stage === "escape-outro") {
      for (const id of [0, 1, 2, 3, 4]) {
        floors[id].setVisible(id === 0);
        if (floorGuards[id]) floorGuards[id].setVisible(false);
      }
      setRooftopRaysVisible(true);
      syncPlantAnims(0);
      applyBiomeHDRI(scene, 0, 128);
    }
    escapeGuards.setVisible(false);
    contactShadow.setEnabled(false);
  }

  function showAllFloorsForExterior() {
    setCutsceneStage("exterior-wide");
  }

  function radio(memberId, msg) {
    callOptionalSfx("playRadioChirp");
    ui.showRadio(memberId, msg, state.settings.voiceEnabled);
  }

  function enterFloor(floorId, opts = {}) {
    cancelBonusChallengeTimer();
    const isRoof = floorId === 5;
    state.currentFloor = floorId;
    state.detectionMeter = 0;
    state.securityStatus = "NORMAL";
    state.noiseRadius = 0;
    state.threatAngleRad = null;
    state.promptScreenPos = null;
    state.floorStartSec = state.elapsedMissionSec;
    state.floorSpottedFlag = false;
    state.stamina = 100;
    state.exhausted = false;
    state.empCharges = state.empMaxCharges || 2;
    state.health = 100;
    state.muted = isMuted();
    empGraceTimer = 0;
    hitstopTimer = 0;
    simAccum = 0;
    floorSpawnGrace = 1.8;
    lastHudKey = "";
    hudAccum = 1;
    elvPanelPinned = false;
    const def = FLOOR_DEFS[floorId] || FLOOR_DEFS[4];
    const fObj = isRoof ? { dataNodes: [], colliders: [], coverBoxes: [], elevatorTerminal: { x: 0, z: 13.6, setUnlocked() {}, setDoorOpen() {} } } : floors[floorId];

    // Sync real elevator cabin position cleanly
    if (!opts.fromElevator) {
      elevator.syncToFloor(isRoof ? 4 : floorId);
    }

    if (!isRoof) {
      // Re-apply collected data nodes state cleanly
      fObj.dataNodes.forEach((n) => {
        if (state.collectedIds.has(n.id)) { n.collect(); dimConsoleMesh(fObj, n.id); }
        else n.reset();
      });
      if (floorGuards[floorId]) floorGuards[floorId].reset();
      fObj.elevatorTerminal.setUnlocked(
        floorId === 0 || state.completedChallenges.has(def.challengeId)
      );
      fObj.elevatorTerminal.setDoorOpen?.(0);
    }

    const isEscape = floorId === 0;
    hideScuffleFx();
    confrontation = null;
    if (isRoof) {
      for (const id of [0, 1, 2, 3, 4]) {
        floors[id].setVisible(id === 0);
        if (floorGuards[id]) floorGuards[id].setVisible(false);
      }
      setRooftopRaysVisible(true);
      syncPlantAnims(-99);
      shadowGen?.setShadowFrustum?.(45);
      tintFloorLights(0);
      escapeGuards.setVisible(false);
      contactShadow.setEnabled(true);
      teamRigs.aria.root.setEnabled(true);
      teamRigs.marcus.root.setEnabled(false);
      teamRigs.elena.root.setEnabled(false);
      teamRigs.devon.root.setEnabled(false);
      heli.root.position.set(0, world.ROOF_Y + 1.56, 0);
      heli.root.rotation.set(0, 0.5, 0);
    } else {
      showOnlyFloorAndContext(floorId, isEscape);
    }
    const spawn = opts.fromRooftop ? { x: 0, z: 6.8, yaw: 0 } : def.spawn;
    playerCtrl.placeOnFloor(floorId, spawn, !opts.smoothCamFromIntro);
    if (!isRoof) resetTeammatesForFloor(floorId, spawn);
    playerCtrl.setEnabled(true);
    playerCtrl.requestPointerLock();
    callOptionalSfx("setEnvironmentAmbience", isRoof ? "rooftop" : isEscape ? "exterior" : "indoor");
    callOptionalSfx("setElevatorMotorSound", false, 0);
    renderElevatorPanel(elevator.getSnapshot());

    if (isRoof) {
      setMode("playing");
      setMusicMode("off");
      radio("aria", "Clear view up here. Head back to the north stairwell to return to Floor 04.");
    } else if (isEscape) {
      setMode("escape");
      state.escapePhase = "running";
      if (suv?.marker) suv.marker.setEnabled(true);
      escapeGuards.reset();
      teamRigs.marcus.root.position.set(-1.3, 0.10, def.spawn.z + 1.6);
      teamRigs.elena.root.position.set(1.3, 0.10, def.spawn.z + 1.8);
      setMusicMode("chase");
      playAlertKlaxon();
      radio("elena", "ALERTS TRIPPED! Sprint south with us — Rohan's waiting in the white SUV!");
      cutscenes.showMissionBanner("FINAL EXTRACTION: REACH THE SUV!");
    } else {
      setMode("playing");
      setMusicMode("stealth");
      if (floorId === 4) radio("elena", "Security Vault breached! Grab 1 shard — Arjun & I pull the other 3!");
      else if (floorId === 3) radio("marcus", "AI Research Floor — clear 1 dataset, then crack NumPy at the North lift!");
      else if (floorId === 2) radio("elena", "R&D Labs ahead — 2 guards patrolling. Grab 1 file and filter Pandas!");
      else if (floorId === 1) radio("marcus", "Executive Suite — last heist floor! Clear both final ML locks to escape!");
    }

    // Snapshot AFTER entering so Retry/Restart restores cleanly (no score farming, fair Ghost recovery!)
    state.floorStartSnapshot = captureFloorSnapshot(state);
    ui.showHUD();
    persistProgress(state);
  }

  function triggerMissionFail(reason) {
    cancelBonusChallengeTimer();
    hideScuffleFx();
    confrontation = null;
    setMode("failed");
    state.lastFailReason = reason;
    playerCtrl.setEnabled(false);
    playerCtrl.releasePointerLock();
    setMusicMode("off");
    playAlertKlaxon();
    ui.showFail(reason);
  }

  function handleGuardContact(catcherGuard, reasonText) {
    if (empGraceTimer > 0 || confrontation || state.mode === "failed") return;
    if ((state.empCharges ?? 1) > 1) {
      // Tactical EMP Buffer absorbs first catch with surge stun & dramatic hitstop!
      state.empCharges = Math.max(0, state.empCharges - 1);
      state.health = Math.round((state.empCharges / (state.empMaxCharges || 2)) * 100);
      empGraceTimer = 2.6;
      hitstopTimer = 0.085;
      playerCtrl.triggerShake(0.30);
      callOptionalSfx("playEmpPulse");
      if (catcherGuard) {
        catcherGuard.stunTimer = 3.4;
        const dx = catcherGuard.x - playerCtrl.pos.x;
        const dz = catcherGuard.z - playerCtrl.pos.z;
        const d = Math.max(0.01, Math.hypot(dx, dz));
        catcherGuard.x += (dx / d) * 1.4;
        catcherGuard.z += (dz / d) * 1.4;
      }
      radio("elena", "EMP buffer triggered! Guard stunned — sprint behind cover! (1 charge left)");
      return;
    }
    state.empCharges = 0;
    state.health = 0;
    hitstopTimer = 0.11;
    playerCtrl.triggerShake(0.32);
    startConfrontation(catcherGuard, reasonText);
  }

  function handleChallengeSuccess(info) {
    state.completedChallenges.add(info.challengeId);
    state.authStats.push({ ...info, passed: true });
    awardScore(state, SCORE_VALUES.challengeClear + (Number(info.stars) || 0) * SCORE_VALUES.starBonus);
    persistProgress(state);

    const def = FLOOR_DEFS[state.currentFloor];
    // Final floor (F01) has the second lockdown challenge (Model Evaluation) right after ML Classification!
    if (def.bonusChallengeId && info.challengeId === def.challengeId && !state.completedChallenges.has(def.bonusChallengeId)) {
      radio("marcus", "Gate 1 cleared! Final Vault Evaluation override engaging — stay sharp!");
      cancelBonusChallengeTimer();
      bonusChallengeTimer = setTimeout(() => {
        bonusChallengeTimer = 0;
        if (state.mode === "menu" || state.mode === "paused" || state.mode === "failed" || state.mode === "victory") return;
        setMode("ide");
        ide.open(def.bonusChallengeId, state.currentFloor, "anomaly", { submitLabel: "Submit & Unlock Extraction" });
      }, 650);
      return;
    }

    // Record floor clear time & award ghost floor bonus if undetected!
    recordFloorClear(state, state.currentFloor, state.elapsedMissionSec - (state.floorStartSec || 0));

    // Unlock elevator, move player cleanly into cabin & ride smoothly DOWN (ZERO opaque overlay teleport!)
    floors[state.currentFloor].elevatorTerminal.setUnlocked(true);
    const nextFloor = state.currentFloor > 1 ? state.currentFloor - 1 : 0;
    state.highestUnlockedFloor = Math.min(state.highestUnlockedFloor, nextFloor || 1);
    persistProgress(state);

    setMode("playing");
    playerCtrl.setEnabled(true);
    elevator.syncToFloor(state.currentFloor);
    elevator.requestOpenDoors();
    elvPanelPinned = false;
    radio("marcus", `Access granted for ${FLOOR_LABELS[nextFloor]}! Step into the elevator and select ${FLOOR_LABELS[nextFloor]}.`);
  }

  const ide = createIDEController({
    onUiHover: () => callOptionalSfx("playUiHover"),
    onUiClick: () => callOptionalSfx("playUiClick"),
    onKeyTick: () => callOptionalSfx("playKeyTick"),
    onSuccess: handleChallengeSuccess,
    onFail: triggerMissionFail,
    onClose: () => {
      if (state.mode === "ide") {
        setMode("playing");
        playerCtrl.setEnabled(true);
        playerCtrl.requestPointerLock();
      }
    },
    onRadio: radio,
  });

  const cutscenes = createCutsceneController(
    scene, camera, heli, suv, teamRigs,
    {
      onRadio: radio,
      onStageChange: setCutsceneStage,
      getIntroBannerText: () => {
        const f = Number.isInteger(state.currentFloor) ? state.currentFloor : 4;
        return f === 0 ? "FINAL EXTRACTION: REACH THE SUV!" : `FLOOR 0${f} · ${FLOOR_DEFS[f]?.name?.toUpperCase() || "HEIST"}`;
      },
    },
    world.breachPack,
    { lightRig, heliShadow: world.heliShadow, heliShadowMat: world.heliShadowMat, heliSpot, hatchArea }
  );

  function applySettingsToRuntime(next) {
    state.settings = { ...state.settings, ...next };
    setVolume(state.settings.masterVolume);
    setMusicVolume(state.settings.musicVolume ?? (state.settings.musicEnabled === false ? 0 : 0.55));
    setSfxVolume(state.settings.sfxVolume ?? (state.settings.sfxEnabled === false ? 0 : 0.85));
    setVoiceVolume(state.settings.voiceVolume ?? 0.70);
    playerCtrl.setSensitivity(state.settings.mouseSensitivity);
    playerCtrl.setPointerLockEnabled(Boolean(state.settings.pointerLockEnabled));
    applyQuality(state.settings.quality);
  }

  const QUALITY_ORDER = ["performance", "balanced", "high"];

  const ui = createUIController({
    onUiHover: () => callOptionalSfx("playUiHover"),
    onUiClick: () => callOptionalSfx("playUiClick"),
    onToggleMute() {
      const next = !isMuted();
      setMuted(next);
      state.muted = next;
      ui.setMutedUI?.(next);
      return next;
    },
    onCycleQuality(nextQ) {
      const q = QUALITY_ORDER.includes(nextQ)
        ? nextQ
        : QUALITY_ORDER[(QUALITY_ORDER.indexOf(state.settings.quality) + 1) % QUALITY_ORDER.length];
      setQualityUI(q);
      ui.setQualityUI?.(q);
      return q;
    },
    onPreviewSettings(partial) {
      applySettingsToRuntime(partial);
    },
    onStartNew() {
      cancelBonusChallengeTimer();
      cutscenes.cancel?.();
      ide.cancelPending?.();
      ide.resetChallenge?.();
      ide.resetChallengeProgress?.();
      clearSaveData();
      const prevSettings = { ...state.settings };
      Object.assign(state, createInitialState());
      state.missionStartTime = performance.now();
      state.settings = prevSettings;
      suv.root.position.set(EXTRACTION_SUV_POS.x, 0, EXTRACTION_SUV_POS.z);
      suv.marker.setEnabled(false);
      for (const id of [1, 2, 3, 4]) {
        floors[id].dataNodes.forEach((n) => n.reset());
        floors[id].elevatorTerminal.setUnlocked(false);
        floorGuards[id].reset();
      }
      hideScuffleFx();
      confrontation = null;
      const menuEl = document.getElementById("main-menu");
      if (menuEl) {
        menuEl.classList.add("menu-fading");
        setTimeout(() => { menuEl.classList.add("hidden"); menuEl.classList.remove("menu-fading"); }, 540);
      }
      document.getElementById("mission-complete-modal")?.classList.add("hidden");
      document.getElementById("mission-failed-modal")?.classList.add("hidden");
      showAllFloorsForExterior();
      setMode("cutscene");
      setPostFxForMode("cutscene");
      setMusicMode("stealth");
      floorLightA.intensity = 0; floorLightB.intensity = 0;
      playerCtrl.setEnabled(false);
      cutscenes.startIntro((completedNaturally) => {
        setPostFxForMode("playing");
        enterFloor(4, { smoothCamFromIntro: Boolean(completedNaturally) });
      });
    },
    onContinue() {
      const save = loadSaveData();
      if (!save) return;
      hydrateFromSave(state, save);
      state.missionStartTime = performance.now();
      const targetFloor = Number.isInteger(state.currentFloor) ? state.currentFloor : 4;
      enterFloor(targetFloor);
    },
    onOpenSettings: () => ui.openSettings(state.settings),
    onSaveSettings(next) {
      applySettingsToRuntime(next);
      saveSettings(state.settings);
    },
    onResume() {
      if (state.mode === "paused") {
        setMode(state.escapePhase === "running" ? "escape" : "playing");
        playerCtrl.setEnabled(true);
        playerCtrl.requestPointerLock();
        ui.showPause(false);
      }
    },
    onRestart() {
      cancelBonusChallengeTimer();
      ide.cancelPending?.();
      ide.resetChallenge?.(FLOOR_DEFS[state.currentFloor]?.challengeId);
      ide.resetChallengeProgress?.(FLOOR_DEFS[state.currentFloor]?.challengeId);
      ui.showPause(false);
      restoreFloorSnapshot(state, state.floorStartSnapshot);
      enterFloor(state.currentFloor);
    },
    onRetryFloor() {
      cancelBonusChallengeTimer();
      ide.cancelPending?.();
      ide.resetChallenge?.(FLOOR_DEFS[state.currentFloor]?.challengeId);
      ide.resetChallengeProgress?.(FLOOR_DEFS[state.currentFloor]?.challengeId);
      restoreFloorSnapshot(state, state.floorStartSnapshot);
      enterFloor(state.currentFloor);
    },
    onReplayIntro() {
      cancelBonusChallengeTimer();
      cutscenes.cancel?.();
      ide.cancelPending?.();
      ui.showPause(false);
      document.getElementById("main-menu")?.classList.add("hidden");
      document.getElementById("mission-failed-modal")?.classList.add("hidden");
      document.getElementById("heist-hud")?.classList.add("hidden");
      const replayFloor = Number.isInteger(state.currentFloor) ? state.currentFloor : 4;
      showAllFloorsForExterior();
      setMode("cutscene");
      setPostFxForMode("cutscene");
      setMusicMode("off");
      floorLightA.intensity = 0; floorLightB.intensity = 0;
      playerCtrl.setEnabled(false);
      cutscenes.startIntro(() => { setPostFxForMode("playing"); enterFloor(replayFloor); });
    },
    onReturnMenu() {
      cancelBonusChallengeTimer();
      cutscenes.cancel?.();
      ide.cancelPending?.();
      ide.close();
      hideScuffleFx();
      confrontation = null;
      suv.marker.setEnabled(false);
      playerCtrl.setEnabled(false);
      try { window.speechSynthesis?.cancel?.(); } catch {}
      setMusicMode("menu");
      showAllFloorsForExterior();
      setMode("menu");
      ui.showMenu();
    },
    onSkipCutscene: () => cutscenes.skip(),
  });

  // Also let player close pinned elevator panel with Esc cleanly
  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape" && elvPanelPinned) {
      elvPanelPinned = false;
      renderElevatorPanel(elevator.getSnapshot());
    }
  });
  // Global keyboard shortcuts (E Interact, Esc modal stack/Pause/Skip, Space Skip Cutscene)
  window.addEventListener("keydown", (e) => {
    if (bootCtrl.isRunning()) return;
    if (state.mode === "cutscene" && (e.code === "Space" || e.code === "Escape")) {
      e.preventDefault();
      cutscenes.skip();
      return;
    }
    if (e.code === "Escape") {
      // Close top-most modal first (Settings / Controls) without dismissing Pause underneath!
      if (ui.isControlsOpen?.()) {
        e.preventDefault();
        ui.closeControls?.();
        return;
      }
      if (ui.isSettingsOpen?.()) {
        e.preventDefault();
        ui.closeSettings?.(true);
        return;
      }
      if (state.mode === "ide") return; // handled by ideUI
      if (state.mode === "playing" || state.mode === "escape") {
        setMode("paused");
        playerCtrl.setEnabled(false);
        try { window.speechSynthesis?.cancel?.(); } catch {}
        ui.showPause(true);
      } else if (state.mode === "paused") {
        setMode(state.escapePhase === "running" ? "escape" : "playing");
        playerCtrl.setEnabled(true);
        playerCtrl.requestPointerLock();
        ui.showPause(false);
      }
      return;
    }
    if (e.code === "KeyE" && state.mode === "playing" && activePromptAction) {
      activePromptAction();
    }
  });

  // Stage & warm up full scene (shaders, fonts, IBL & initial frames) before revealing menu!
  bootCtrl.set(88, "Compiling shaders, fonts & live round HQ view…", 4);
  showAllFloorsForExterior();
  if (suv?.marker) suv.marker.setEnabled(false);
  heli.root.position.set(0, world.ROOF_Y + 1.56, 0);
  // Hero establishing angle framing the ENTIRE round HQ, plaza, canopy & rooftop H145!
  camera.fov = 0.80;
  camera.position.set(Math.cos(menuOrbitAngle) * 76, 36, Math.sin(menuOrbitAngle) * 76);
  _tmpCamTarget.set(0, 14.0, -2);
  camera.setTarget(_tmpCamTarget);
  engine.resize();
  await withTimeout(document.fonts?.ready || Promise.resolve(), 1200, null);
  await withTimeout(scene.whenReadyAsync(true), 4500, null);
  bootCtrl.set(96, "Warming initial WebGL frames…", 4);
  try {
    scene.render();
    await nextPaint();
    scene.render();
  } catch {}
  setMode("menu");
  ui.setQualityUI?.(state.settings.quality);
  ui.setMutedUI?.(isMuted());
  ui.showMenu();
  setMusicMode("menu");
  bootCtrl.finish();

  let clock = 0;
  let lastTs = performance.now();
  let lastShX = -999, lastShZ = -999, lastShF = -1;
  const FIXED_DT = 1 / 60;

  engine.runRenderLoop(() => {
    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    if (now - lastFpsSample > 450) {
      lastFpsSample = now;
      fpsReadout = engine.getFps() || 60;
    }

    // Live slow-orbiting golden-hour HQ behind transparent Main Menu scrim (~20 Hz capped for lean GPU)
    if (state.mode === "menu") {
      clock += rawDt;
      menuOrbitAngle += rawDt * 0.11;
      menuRenderAccum += rawDt;
      if (menuRenderAccum >= 0.05) {
        menuRenderAccum = 0;
        if (sm) sm.refreshRate = 0;
        world.skyMat.setFloat("uTime", clock);
        heli.spin(0.05, 0.28);
        world.updateExterior?.(clock, 0.05);
        camera.fov = 0.80;
        camera.position.set(Math.cos(menuOrbitAngle) * 76, 36 + Math.sin(clock * 0.35) * 1.4, Math.sin(menuOrbitAngle) * 76);
        _tmpCamTarget.set(0, 14.0, -2);
        camera.setTarget(_tmpCamTarget);
        scene.render();
      }
      return;
    }

    // Throttle rendering while full-screen Pause / IDE modals cover the scene (saves GPU/battery!)
    if (state.mode === "paused" || state.mode === "ide") {
      pausedRenderAccum += rawDt;
      if (pausedRenderAccum >= 0.18) {
        pausedRenderAccum = 0;
        scene.render();
      }
      return;
    }

    const dt = rawDt;
    clock += dt;

    // Brief tactile hitstop freeze-frame on EMP surge / guard capture
    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - dt);
      scene.render();
      return;
    }
    if (empGraceTimer > 0) empGraceTimer = Math.max(0, empGraceTimer - dt);

    // Live daylight sky clouds + rooftop helipad strobe blink + SUV beacon pulse
    const isExterior = state.mode === "cutscene" || state.mode === "escape" || state.currentFloor === 0;
    if (isExterior) world.skyMat.setFloat("uTime", clock);
    tickCollectBurst(dt);
    world.rooftopBeacons.forEach((b, i) => {
      b.visibility = Math.sin(clock * 4.5 + i * 0.8) > -0.25 ? 1 : 0.25;
    });
    if (suv.marker.isEnabled()) {
      suv.marker.rotation.y = clock * 2.2;
      suv.marker.position.y = 3.6 + Math.sin(clock * 3.5) * 0.2;
    }

    if (state.mode === "cutscene") {
      cutscenes.update(dt);
    } else if (state.mode === "confrontation" && confrontation) {
      // Short animated non-graphic cartoon scuffle sequence before Game Over!
      confrontation.timer += dt;
      const t = confrontation.timer;
      const midX = (confrontation.px + confrontation.gx) / 2;
      const midZ = (confrontation.pz + confrontation.gz) / 2;
      const push = Math.sin(t * 14) * 0.14;

      teamRigs.aria.root.position.set(
        confrontation.px + confrontation.nx * push,
        confrontation.baseY,
        confrontation.pz + confrontation.nz * push
      );
      teamRigs.aria.root.rotation.y = Math.atan2(-confrontation.nx, -confrontation.nz);
      teamRigs.aria.animate(dt, "fight_player", 0);

      if (confrontation.guard?.rig) {
        confrontation.guard.rig.root.position.set(
          confrontation.gx - confrontation.nx * push * 0.7,
          confrontation.baseY,
          confrontation.gz - confrontation.nz * push * 0.7
        );
        confrontation.guard.rig.root.rotation.y = Math.atan2(confrontation.nx, confrontation.nz);
        confrontation.guard.rig.animate(dt, "fight_guard", 0);
      }

      scuffleRing.position.set(midX, confrontation.baseY + 0.12, midZ);
      const rs = 0.7 + ((t * 2.2) % 1.0) * 1.1;
      scuffleRing.scaling.set(rs, 1, rs);
      scufflePuffs.forEach((p, idx) => {
        const a = t * 7.5 + (idx / scufflePuffs.length) * Math.PI * 2;
        const rad = 0.45 + Math.sin(t * 12 + idx) * 0.25;
        p.position.set(midX + Math.cos(a) * rad, confrontation.baseY + 0.95 + Math.sin(t * 10 + idx) * 0.28, midZ + Math.sin(a) * rad);
        const s = 0.5 + 0.45 * Math.abs(Math.sin(t * 9 + idx));
        p.scaling.set(s, s, s);
      });

      const sideX = -confrontation.nz;
      const sideZ = confrontation.nx;
      const shake = Math.sin(t * 42) * 0.08 * Math.max(0, 1 - t / confrontation.duration);
      camera.position.set(midX + sideX * 4.4 + shake, confrontation.baseY + 2.3 + shake, midZ + sideZ * 4.4);
      _tmpCamTarget.set(midX, confrontation.baseY + 0.95, midZ);
      camera.setTarget(_tmpCamTarget);

      if (t >= confrontation.duration) {
        triggerMissionFail(confrontation.reason);
      }
    } else if (state.mode === "playing" || state.mode === "escape") {
      state.elapsedMissionSec += dt;
      const isRoof = state.currentFloor === 5;
      const fObj = isRoof
        ? { dataNodes: [], colliders: [], coverBoxes: [], elevatorTerminal: { x: 0, z: 13.6, setDoorOpen() {} } }
        : floors[state.currentFloor];
      const def = FLOOR_DEFS[state.currentFloor] || FLOOR_DEFS[4];
      const isEscape = state.mode === "escape";

      if (isRoof) {
        heli.spin(dt, 0.22);
        world.skyMat.setFloat("uTime", clock);
        world.updateExterior?.(clock, dt);
      } else {
        const fNodes = fObj.dataNodes;
        for (let i = 0; i < fNodes.length; i++) fNodes[i].tick(clock, dt);
        fObj.updateInteriors?.(clock, dt);
        fObj.update?.(clock, dt);
        if (fObj.heroAnims) {
          for (let i = 0; i < fObj.heroAnims.length; i++) {
            const ha = fObj.heroAnims[i];
            ha.pivot.rotation.y += dt * 1.1;
            ha.pivot.position.y = ha.baseY + Math.sin(clock * 2.0 + i) * 0.12;
          }
        }
        // Step real elevator state machine & speed-modulated motor hum
        elevator.update(dt, playerCtrl.pos);
        const eSnapLive = elevator.getSnapshot();
        callOptionalSfx("setElevatorMotorSound", eSnapLive.state === "MOVING", Math.min(1, Math.abs(eSnapLive.moveSpeed) / 3.8));
      }

      // Fixed-timestep accumulator (up to 3 substeps/frame) prevents tunneling at low FPS!
      simAccum += dt;
      let steps = 0;
      let pRes = null;
      let lastChase = null;
      let lastGRes = null;
      let liveTeammates = _emptyTeammates;
      const surface = isRoof ? "stone" : getSurfaceAt(state.currentFloor, playerCtrl.pos.x, playerCtrl.pos.z);

      while (simAccum >= FIXED_DT && steps < 3) {
        simAccum -= FIXED_DT;
        steps++;
        pRes = playerCtrl.update(FIXED_DT, state.currentFloor, fObj.colliders, fObj.coverBoxes, {
          allowSouthExit: isEscape,
          surface,
          elevator: isRoof ? null : elevator.getSnapshot(),
        });
        if (isRoof) {
          // Rooftop free exploration — no guards!
        } else if (isEscape) {
          // Collision-aware teammate escape sprint (no clipping through pillars/turnstiles!)
          for (let i = 0; i < 2; i++) {
            const id = i === 0 ? "marcus" : "elena";
            const rig = teamRigs[id];
            const side = i === 0 ? -1.45 : 1.45;
            const tx = playerCtrl.pos.x + side;
            const tz = playerCtrl.pos.z + 1.8 + i * 0.4;
            const curX = rig.root.position.x;
            const curZ = rig.root.position.z;
            const sx = curX + (tx - curX) * Math.min(1, FIXED_DT * 5.2);
            const sz = curZ + (tz - curZ) * Math.min(1, FIXED_DT * 5.2);
            const [nx, nz] = sz < -24.5
              ? [Math.max(-7.2, Math.min(7.2, sx)), Math.max(-47.0, sz)]
              : slideTeammate(sx, sz, fObj.colliders);
            rig.root.position.set(nx, 0.10, nz);
            rig.root.rotation.y = Math.PI;
            rig.animate(FIXED_DT, "run", 7.8);
          }
          lastChase = escapeGuards.update(FIXED_DT, playerCtrl.pos, fObj.colliders, camera.position, empGraceTimer > 0);
        } else {
          liveTeammates = updateTeammates(FIXED_DT, state.currentFloor, fObj);
          if (floorSpawnGrace > 0) floorSpawnGrace -= FIXED_DT;
          lastGRes = floorGuards[state.currentFloor].update(FIXED_DT, playerCtrl.pos, {
            isCrouching: Boolean(pRes.isCrouching),
            isHidden: Boolean(pRes.isHidden),
            isRunning: Boolean(pRes.isRunning),
            noiseRadius: Number(pRes.noiseRadius) || 0,
            camYaw: playerCtrl.getCamYaw(),
            camPos: camera.position,
            graceActive: floorSpawnGrace > 0 || empGraceTimer > 0,
          }, fObj.coverBoxes, fObj.colliders);
        }
      }
      if (!pRes) {
        pRes = playerCtrl.update(dt, state.currentFloor, fObj.colliders, fObj.coverBoxes, {
          allowSouthExit: isEscape,
          surface,
          elevator: isRoof ? null : elevator.getSnapshot(),
        });
        simAccum = 0;
      }

      const groundRefY = isRoof ? (Math.hypot(playerCtrl.pos.x, playerCtrl.pos.z) < 9.2 ? world.ROOF_Y + 1.55 : world.ROOF_Y + 1.40) : (pRes.insideCabin ? elevator.getSnapshot().floorTopY : state.currentFloor * FLOOR_H + 0.10);
      const hRel = Math.max(0, playerCtrl.pos.y - groundRefY);
      contactShadow.position.set(playerCtrl.pos.x, groundRefY + 0.006, playerCtrl.pos.z);
      const sFac = Math.max(0.45, 1.0 - hRel * 0.25);
      contactShadow.scaling.set(sFac, sFac, 1);
      if (typeof shadowGen?.followTarget === "function") {
        shadowGen.followTarget(playerCtrl.pos.x, isRoof ? world.ROOF_Y : state.currentFloor * FLOOR_H, playerCtrl.pos.z);
      } else {
        moon.position.set(playerCtrl.pos.x - 24, (isRoof ? world.ROOF_Y : state.currentFloor * FLOOR_H) + 46, playerCtrl.pos.z + 24);
      }
      if (state.currentFloor !== lastShF || Math.hypot(playerCtrl.pos.x - lastShX, playerCtrl.pos.z - lastShZ) > 1.2) {
        lastShF = state.currentFloor;
        lastShX = playerCtrl.pos.x;
        lastShZ = playerCtrl.pos.z;
        sm?.resetRefreshCounter?.();
      }
      state.isCrouching = Boolean(pRes.isCrouching);
      state.isRunning = Boolean(pRes.isRunning);
      state.isHidden = Boolean(pRes.isHidden);
      state.isJumping = Boolean(pRes.isJumping);
      state.noiseRadius = Number(pRes.noiseRadius) || 0;
      state.stamina = Math.round(pRes.stamina ?? 100);
      state.exhausted = Boolean(pRes.exhausted);

      if (pRes.stepped && pRes.noiseRadius >= 8.0 && !isEscape && now - lastNoisePingTs > 950) {
        lastNoisePingTs = now;
        callOptionalSfx("playNoisePing");
      }

      activePromptAction = null;
      activePromptHasWorldPos = false;
      state.activePrompt = null;
      state.promptScreenPos = null;

      if (isEscape) {
        const chase = lastChase || { caught: false, minDist: 20, catcherGuard: null };
        state.securityStatus = "ALERT";
        state.detectionMeter = Math.min(100, Math.max(0, (1 - chase.minDist / 14) * 100));
        state.threatAngleRad = null;

        // Player must physically sprint down the boulevard right to Rohan's SUV!
        if (Math.hypot(playerCtrl.pos.x - EXTRACTION_SUV_POS.x, playerCtrl.pos.z - EXTRACTION_SUV_POS.z) < 5.5 || playerCtrl.pos.z < -39.5) {
          awardScore(state, SCORE_VALUES.extractionBonus);
          const summary = computeMissionRank(state);
          state.missionRank = summary.rank;
          state.stealthRank = summary.rank;
          state.score = summary.score;
          state.ghostBonus = summary.ghostBonus;
          state.bestRecord = saveBestRecord(summary);
          state.personalBest = state.bestRecord;
          setMode("cutscene");
          state.escapePhase = "boarding";
          playerCtrl.setEnabled(false);
          escapeGuards.setVisible(false);
          cutscenes.startEscapeOutro(() => {
            setMode("victory");
            setMusicMode("off");
            playMissionComplete();
            clearSaveData();
            ui.showVictory(state, state.bestRecord);
          });
        } else if (chase.caught) {
          handleGuardContact(chase.catcherGuard, "SECURITY GUARDS CAUGHT YOU!");
        }
        state.activePrompt = null;
        hudAccum += dt;
        if (hudAccum >= 0.033) {
          hudAccum = 0;
          ui.updateHUD(state, fObj, playerCtrl.pos, playerCtrl.getYaw(), escapeGuards.guards, "Ground Extraction Lobby", fpsReadout, _emptyTeammates);
        }
      } else if (isRoof) {
        // Walkable Golden-Hour Rooftop Exploration + unified stairwell return prompt!
        state.securityStatus = "NORMAL";
        state.detectionMeter = 0;
        state.threatAngleRad = null;
        const hit = interactions.update(playerCtrl.pos.x, playerCtrl.pos.z, 5);
        if (hit) {
          state.activePrompt = hit.label;
          activePromptAction = () => interactions.trigger();
        }
        hudAccum += dt;
        if (hudAccum >= 0.05) {
          hudAccum = 0;
          ui.updateHUD(state, fObj, playerCtrl.pos, playerCtrl.getYaw(), [], "Helipad & Sky-Deck", fpsReadout, _emptyTeammates);
        }
      } else {
        const fNodes = fObj.dataNodes || [];
        const gRes = lastGRes || { maxSusp: 0, securityStatus: "NORMAL", threatAngleRad: null, threatPan: 0, threatGain: 1, newlySuspicious: false, newlyAlert: false, newlyLostSight: false, caught: false, catcherGuard: null };
        if (floorSpawnGrace > 0 || empGraceTimer > 0) {
          state.securityStatus = "NORMAL";
          state.detectionMeter = 0;
          state.threatAngleRad = null;
        } else {
          state.securityStatus = gRes.securityStatus;
          state.detectionMeter = Math.round(gRes.maxSusp * 100);
          state.threatAngleRad = gRes.threatAngleRad;

          const targetMusic = state.securityStatus === "ALERT" ? "chase" : state.securityStatus === "SUSPICIOUS" ? "suspicious" : "stealth";
          setMusicMode(targetMusic);

          if (gRes.newlySuspicious && now - lastSuspAudioTs > 2200) {
            lastSuspAudioTs = now;
            state.timesSuspicious++;
            awardScore(state, -SCORE_VALUES.suspiciousPenalty);
            if (typeof audioMod.playGuardSuspicious === "function") audioMod.playGuardSuspicious(gRes.threatPan, gRes.threatGain);
            else playSuspicious(gRes.threatPan, gRes.threatGain);
          }
          if (gRes.newlyAlert && now - lastAlertAudioTs > 2600) {
            lastAlertAudioTs = now;
            state.timesSpotted++;
            state.floorSpottedFlag = true;
            awardScore(state, -SCORE_VALUES.spottedPenalty);
            playerCtrl.triggerShake(0.22);
            playAlertKlaxon(gRes.threatPan, gRes.threatGain);
            radio("elena", "Security spotted you — sprint (Shift) and break sightline behind cover!");
          }
          if (gRes.newlyLostSight) {
            radio("marcus", "Sightline broken — stay low, they're sweeping your last position.");
          }
          if (gRes.caught) {
            handleGuardContact(gRes.catcherGuard, "SECURITY GUARDS CAUGHT YOU!");
          }
        }

        let floorLeft = 0;
        let youDone = 0;
        for (let i = 0; i < fNodes.length; i++) {
          const n = fNodes[i];
          if (!n.collected) floorLeft++;
          if (state.playerCollectedIds.has(n.id)) youDone++;
        }

        for (let i = 0; i < fNodes.length; i++) {
          const n = fNodes[i];
          if (n.collected) continue;
          const d = Math.hypot(playerCtrl.pos.x - n.x, playerCtrl.pos.z - n.z);
          if (d < 2.95) {
            state.activePrompt = `E – COLLECT DATA · ${n.label}`;
            _promptWorldScratch.x = n.x;
            _promptWorldScratch.y = state.currentFloor * FLOOR_H + 2.35;
            _promptWorldScratch.z = n.z;
            activePromptHasWorldPos = true;
            activePromptAction = () => {
              if (n.collected || playerCtrl.isCollecting()) return;
              n.startCollect();
              dimConsoleMesh(fObj, n.id);
              playerCtrl.triggerCollectAnim(n.x, n.z, 0.72);
              playerCtrl.triggerShake(0.08);
              triggerCollectBurst(n.x, state.currentFloor, n.z);
              state.collectedIds.add(n.id);
              state.playerCollectedIds.add(n.id);
              awardScore(state, SCORE_VALUES.playerNode);
              callOptionalSfx("playCollectTick");
              playDataExtract();
              persistProgress(state);
              let leftNow = 0;
              for (let k = 0; k < fNodes.length; k++) if (!fNodes[k].collected) leftNow++;
              if (leftNow === 0) radio("marcus", "All 4/4 files secured! Head to the North Elevator — Python gate ready.");
              else radio("aria", `Got ${n.label}! My part's done — Arjun & Priya are pulling the remaining ${leftNow}.`);
            };
            break;
          }
        }

        if (!state.activePrompt) {
          const eSnap = elevator.getSnapshot();
          const elv = fObj.elevatorTerminal;
          const dElv = Math.hypot(playerCtrl.pos.x - elv.x, playerCtrl.pos.z - elv.z);
          if (eSnap.playerInside) {
            state.activePrompt = eSnap.isMoving ? `Riding to ${FLOOR_LABELS[eSnap.targetFloor]}…` : "Select floor on Elevator Panel";
            activePromptAction = () => { elvPanelPinned = true; renderElevatorPanel(elevator.getSnapshot()); };
          } else if (dElv < 4.35) {
            _promptWorldScratch.x = elv.x;
            _promptWorldScratch.y = state.currentFloor * FLOOR_H + 2.6;
            _promptWorldScratch.z = elv.z;
            activePromptHasWorldPos = true;
            if (!eSnap.isDoorsPassable) {
              state.activePrompt = "Call Elevator";
              activePromptAction = () => { elevator.requestOpenDoors(); };
            } else {
              state.activePrompt = "Step inside elevator";
              activePromptAction = () => { elvPanelPinned = !elvPanelPinned; renderElevatorPanel(elevator.getSnapshot()); };
            }
          }
        }

        if (activePromptHasWorldPos && _identityMat && B.Vector3?.ProjectToRef && scene.getTransformMatrix && camera.viewport) {
          try {
            _tmpPromptWorld.set(_promptWorldScratch.x, _promptWorldScratch.y, _promptWorldScratch.z);
            const vp = camera.viewport.toGlobal(window.innerWidth || 1280, window.innerHeight || 720);
            B.Vector3.ProjectToRef(_tmpPromptWorld, _identityMat, scene.getTransformMatrix(), vp, _tmpPromptScreen);
            if (_tmpPromptScreen.z >= 0 && _tmpPromptScreen.z <= 1) {
              _promptScreenOut.x = _tmpPromptScreen.x;
              _promptScreenOut.y = _tmpPromptScreen.y;
              state.promptScreenPos = _promptScreenOut;
            }
          } catch {
            state.promptScreenPos = null;
          }
        }

        const roomLabel = getRoomNameAt(state.currentFloor, playerCtrl.pos.x, playerCtrl.pos.z);
        const hudKey = `${state.securityStatus}|${state.activePrompt || ""}|${state.collectedIds.size}|${youDone}|${state.isCrouching}|${state.isHidden}|${state.isRunning}|${state.isJumping}|${state.empCharges}|${roomLabel}`;
        hudAccum += dt;
        if (hudKey !== lastHudKey || hudAccum >= 0.033) {
          lastHudKey = hudKey;
          prevRoomLabel = roomLabel;
          hudAccum = 0;
          ui.updateHUD(state, fObj, playerCtrl.pos, playerCtrl.getYaw(), floorGuards[state.currentFloor].guards, prevRoomLabel, fpsReadout, liveTeammates);
        }
      }
    }

    if (isExterior) world.updateExterior?.(clock, dt);
    if (typeof world.updateInteriors === "function") world.updateInteriors(clock, dt);
    if (state.mode !== "cutscene") {
      for (let i = 0; i < atriumGodRays.length; i++) if (atriumGodRays[i]) atriumGodRays[i].update(clock);
    }
    if (rooftopGodRays && isExterior) rooftopGodRays.update(clock);

    scene.render();
  });

  window.addEventListener("resize", () => engine.resize());
}

window.__bvRetryBoot = () => location.reload();
boot().catch((err) => {
  console.error("[BlackVault] Boot error:", err);
  const el = document.getElementById("boot-status");
  if (el) el.textContent = `BOOT ERROR: ${err?.message || err}`;
  document.getElementById("boot-retry-btn")?.classList.remove("hidden");
  document.getElementById("boot-retry-btn")?.addEventListener("click", () => location.reload(), { once: true });
});