// Corporate Data Heist — Main Entry Point & Babylon.js Master Orchestrator
// Connects building, interiors, characters, helicopter, SUV, guard AI,
// safe Python/ML Monaco IDE, cutscenes, escape sequence, audio & persistence.

import { FLOOR_DEFS, TEAM_MEMBERS, EXTRACTION_SUV_POS, FLOOR_H } from "./constants.js";
import { createInitialState, persistProgress, hydrateFromSave, loadSaveData, clearSaveData, saveSettings } from "./state.js";
import { initAudio, setVolume, setMuted, setMusicMode, playDataExtract, playSuspicious, playAlertKlaxon, playMissionComplete, playConfrontation } from "./audio.js";
import { createNightEnvironment, createHeistMaterials } from "./materials.js";
import { buildHumanCharacter, loadAmongUsGLBTemplate, waitForCharacterRecolors } from "./characters.js";
import { buildCircularHQAndCity, buildHelicopter, buildExtractionSUV } from "./building.js";
import { buildAllFloors, getRoomNameAt } from "./floors.js";
import { loadAndMountGLBDecor } from "./hqDecor.js";
import { mountBlenderBreachGLBs, mountBlenderFurnitureGLBs } from "./blenderAssets.js";
import { createFloorGuards, createEscapeChaseGuards } from "./guardAI.js";
import { createPlayerController } from "./controller.js";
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
    isRunning: () => running,
    finish() {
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
    floorLightA.range = 56;
    floorLightB.range = 54;
    floorLightA.intensity = floorId === 1 ? 1.05 : 1.48;
    floorLightB.intensity = floorId === 1 ? 0.85 : 1.28;
    if (giBounce) {
      const bKelvin = floorId === 1 ? 3400 : floorId === 2 ? 4100 : floorId === 3 ? 6800 : floorId === 4 ? 2900 : 4400;
      const [br, bg, bb] = kelvinToRGB(bKelvin);
      giBounce.position.set(0, floorId * FLOOR_H + 1.4, -8.0);
      giBounce.diffuse.set(br, bg, bb);
      giBounce.intensity = floorId === 0 ? 0.48 : 0.42;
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

  const auTask = withTimeout(
    loadAmongUsGLBTemplate(scene, shadowGen)
      .then(async () => {
        await waitForCharacterRecolors();
        bumpAsset(9, "Crewmates & guard uniforms textured");
      }),
    18000,
    null
  );
  const breachTask = withTimeout(
    mountBlenderBreachGLBs(scene, world.breachPack, shadowGen)
      .then(() => bumpAsset(9, "Rooftop hatch, jali & braided rope mounted")),
    18000,
    null
  );
  const furnitureTask = withTimeout(
    mountBlenderFurnitureGLBs(scene, floors, shadowGen)
      .then(() => bumpAsset(9, "42U server racks & 16 data consoles mounted")),
    18000,
    null
  );
  const decorTask = withTimeout(
    loadAndMountGLBDecor(scene, mats, floors, pcPlacements, plantPlacements, shadowGen)
      .then((res) => {
        plantAnimEntries = res?.plantAnimEntries || [];
        bumpAsset(9, "Workstations & animated foliage mounted");
      }),
    18000,
    null
  );

  await Promise.allSettled([auTask, breachTask, furnitureTask, decorTask]);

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
    const baseY = state.currentFloor * FLOOR_H + 0.08;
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

  let menuOrbitAngle = -Math.PI * 0.52;
  let lastAlertAudioTs = 0;
  let lastSuspAudioTs = 0;
  let activePromptAction = null;
  let floorSpawnGrace = 0;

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

  function applyQuality(q) {
    const dprCur = Math.max(1.0, window.devicePixelRatio || 1.0);
    const scale = q === "performance" ? 1.35 : (dprCur > 1.5 ? 1.25 : 1.0);
    engine.setHardwareScalingLevel(scale);
    setPostFxForMode(state.mode);
  }
  applyQuality(state.settings.quality);

  let fpsReadout = 60;
  let lastFpsSample = 0;

  // Cooperative AI Teammates (Arjun & Priya) navigate cleanly through 4m room doorways!
  const aiMates = [
    { id: "marcus", label: "Arjun", color: "#38BDF8", x: -1.8, z: 10.6, yaw: Math.PI, targetNode: null, collectTimer: 0, speed: 3.55 },
    { id: "elena",  label: "Priya", color: "#F43F5E", x:  1.8, z: 10.6, yaw: Math.PI, targetNode: null, collectTimer: 0, speed: 3.40 },
  ];

  function resetTeammatesForFloor(floorId, spawn) {
    const y = floorId * FLOOR_H + 0.08;
    aiMates.forEach((m, i) => {
      m.x = spawn.x + (i === 0 ? -1.8 : 1.8);
      m.z = spawn.z + (floorId === 1 ? 1.4 : -1.4);
      m.yaw = spawn.yaw || 0;
      m.targetNode = null;
      m.collectTimer = 0;
      const rig = teamRigs[m.id];
      rig.root.position.set(m.x, y, m.z);
      rig.root.rotation.y = m.yaw;
      rig.root.setEnabled(floorId >= 0);
    });
  }

  function updateTeammates(dt, floorId, fObj) {
    if (floorId < 1 || floorId > 4) { window.__heistTeammates = []; return; }
    const baseY = floorId * FLOOR_H + 0.08;
    const youCount = fObj.dataNodes.filter((n) => state.playerCollectedIds.has(n.id)).length;
    const uncollected = fObj.dataNodes.filter((n) => !n.collected);

    // Always leave at least 1 data node free for Ananya (the player) if she hasn't collected hers yet!
    const claimed = new Set(aiMates.map((m) => m.targetNode?.id).filter(Boolean));
    const maxAiCanTake = youCount >= 1 ? uncollected.length : Math.max(0, uncollected.length - 1);
    let activeClaims = aiMates.filter((m) => m.targetNode && !m.targetNode.collected).length;

    aiMates.forEach((m) => {
      const rig = teamRigs[m.id];
      rig.root.setEnabled(true);

      if (m.targetNode && m.targetNode.collected) {
        m.targetNode = null;
        m.collectTimer = 0;
      }

      if (!m.targetNode && activeClaims < maxAiCanTake) {
        // Pick nearest unclaimed data node (leaving 1 if player still owes 1!)
        const candidates = uncollected.filter((n) => !claimed.has(n.id));
        if (candidates.length > 0 && (youCount >= 1 || candidates.length > 1 || uncollected.length > 1)) {
          candidates.sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z));
          const n = candidates[0];
          m.targetNode = n;
          // Build deterministic collision-free doorway waypoint queue for round-building rooms!
          const tSide = n.x < 0 ? -1 : 1;
          const tDoorZ = n.z < 0 ? -6.2 : 9.8;
          const curSide = m.x < 0 ? -1 : 1;
          const curDoorZ = m.z < 2.0 ? -6.2 : 9.8;
          const wp = [];
          if (Math.abs(m.x) > 7.6) wp.push({ x: curSide * 6.5, z: curDoorZ });
          if (Math.abs(m.z - tDoorZ) > 2.0 || curSide !== tSide) {
            if (curSide !== tSide && Math.abs(m.z) < 7.0) wp.push({ x: curSide * 6.5, z: tDoorZ });
            wp.push({ x: tSide * 6.5, z: tDoorZ });
          }
          wp.push({ x: tSide * 10.2, z: tDoorZ });
          wp.push({ x: n.x, z: n.z });
          m.waypoints = wp;
          claimed.add(m.targetNode.id);
          activeClaims++;
        }
      }

      let animMode = "idle";
      let moveSpd = 0;
      if (m.targetNode) {
        const dx = m.targetNode.x - m.x;
        const dz = m.targetNode.z - m.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.35) {
          m.yaw = Math.atan2(dx, dz);
          m.collectTimer += dt;
          animMode = "interact";
          if (m.collectTimer >= 1.6) {
            const node = m.targetNode;
            m.targetNode = null;
            m.waypoints = [];
            m.collectTimer = 0;
            if (!node.collected) {
              node.startCollect();
              state.collectedIds.add(node.id);
              playDataExtract();
              persistProgress(state);
              const left = fObj.dataNodes.filter((x) => !x.collected).length;
              const pDone = fObj.dataNodes.filter((x) => state.playerCollectedIds.has(x.id)).length;
              if (left === 0 && pDone >= 1) radio(m.id, `${m.label}: Got ${node.label}! All 4/4 done — hit the elevator!`);
              else if (pDone < 1 && left === 1) radio(m.id, `${m.label}: Secured ${node.label}! Grab the last file, Ananya!`);
              else radio(m.id, `${m.label}: Pulled ${node.label}. ${left} left on this floor.`);
            }
          }
        } else {
          // Advance cleanly through queued doorway waypoints
          if (m.waypoints && m.waypoints.length > 1) {
            const curWp = m.waypoints[0];
            if (Math.hypot(curWp.x - m.x, curWp.z - m.z) < 0.85) m.waypoints.shift();
          }
          const activeWp = (m.waypoints && m.waypoints.length > 0) ? m.waypoints[0] : m.targetNode;
          const gdx = activeWp.x - m.x;
          const gdz = activeWp.z - m.z;
          const gDist = Math.max(0.01, Math.hypot(gdx, gdz));
          let nx = m.x + (gdx / gDist) * m.speed * dt;
          let nz = m.z + (gdz / gDist) * m.speed * dt;
          const r = Math.hypot(nx, nz);
          if (r < 5.8) {
            nx *= 5.8 / Math.max(0.1, r);
            nz *= 5.8 / Math.max(0.1, r);
          }
          m.yaw = Math.atan2(nx - m.x, nz - m.z);
          m.x = nx; m.z = nz;
          moveSpd = m.speed;
          animMode = "walk";
        }
      } else {
        // Hold near player casually after completing team share
        const dx = playerCtrl.pos.x - m.x;
        const dz = playerCtrl.pos.z - m.z;
        const d = Math.hypot(dx, dz);
        if (d > 5.0) {
          m.yaw = Math.atan2(dx, dz);
          m.x += (dx / d) * 2.6 * dt;
          m.z += (dz / d) * 2.6 * dt;
          const r = Math.hypot(m.x, m.z);
          if (r < 5.8) { m.x *= 5.8 / Math.max(0.1, r); m.z *= 5.8 / Math.max(0.1, r); }
          moveSpd = 2.6;
          animMode = "walk";
        }
      }

      rig.root.position.set(m.x, baseY, m.z);
      rig.root.rotation.y = m.yaw;
      rig.animate(dt, animMode, moveSpd);
    });

    window.__heistTeammates = aiMates.map((m) => ({ x: m.x, z: m.z, color: m.color }));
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
    tintFloorLights(floorId);
    updateLightingRigForAct(scene, lightRig, floorId === 4 ? "interior-4" : "exterior-squad", floorId === 4 ? 1 : 0);
    contactShadow.setEnabled(true);
    teamRigs.aria.root.setEnabled(true);
    // Keep Arjun & Priya active on EVERY playable floor so they cooperatively collect data!
    teamRigs.marcus.root.setEnabled(true);
    teamRigs.elena.root.setEnabled(true);
    teamRigs.devon.root.setEnabled(floorId === 0);
    if (floorId === 0) {
      teamRigs.devon.root.position.set(1.9, 0.08, EXTRACTION_SUV_POS.z + 0.5);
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
      applyBiomeHDRI(scene, 0, 128);
      if (giBounce) giBounce.position.set(0, world.ROOF_Y + 2.4, -18);
    } else if (stage === "rooftop-breach" || stage === "rope-drop") {
      // Pre-stage ONLY Floor 04 so the rope drop enters seamlessly with zero pop-in or 1F–3F overhead!
      for (const id of [0, 1, 2, 3, 4]) {
        floors[id].setVisible(id === 4);
        if (floorGuards[id]) floorGuards[id].setVisible(false);
      }
      setRooftopRaysVisible(true);
      syncPlantAnims(4);
      applyBiomeHDRI(scene, stage === "rope-drop" ? 4 : 0, 128);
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
    ui.showRadio(memberId, msg, state.settings.voiceEnabled);
  }

  function enterFloor(floorId) {
    state.currentFloor = floorId;
    state.detectionMeter = 0;
    state.securityStatus = "NORMAL";
    floorSpawnGrace = 1.6;
    const def = FLOOR_DEFS[floorId];
    const fObj = floors[floorId];

    // Re-apply collected data nodes state cleanly
    fObj.dataNodes.forEach((n) => {
      if (state.collectedIds.has(n.id)) n.collect();
      else n.reset();
    });
    if (floorGuards[floorId]) floorGuards[floorId].reset();
    fObj.elevatorTerminal.setUnlocked(
      floorId === 0 || state.completedChallenges.has(def.challengeId)
    );

    const isEscape = floorId === 0;
    hideScuffleFx();
    confrontation = null;
    showOnlyFloorAndContext(floorId, isEscape);
    playerCtrl.placeOnFloor(floorId, def.spawn);
    resetTeammatesForFloor(floorId, def.spawn);
    playerCtrl.setEnabled(true);
    playerCtrl.requestPointerLock();

    if (isEscape) {
      state.mode = "escape";
      state.escapePhase = "running";
      escapeGuards.reset();
      teamRigs.marcus.root.position.set(-1.3, 0.08, def.spawn.z + 1.6);
      teamRigs.elena.root.position.set(1.3, 0.08, def.spawn.z + 1.8);
      setMusicMode("chase");
      playAlertKlaxon();
      radio("elena", "ALERTS TRIPPED! Sprint south with us — Rohan's waiting in the white SUV!");
      cutscenes.showMissionBanner("FINAL EXTRACTION: REACH THE SUV!");
    } else {
      state.mode = "playing";
      setMusicMode("stealth");
      if (floorId === 4) radio("elena", "Top Floor breached! Grab 1 data file from any room — Arjun & I pull the other 3!");
      else if (floorId === 3) radio("marcus", "AI Research Floor — enter the 4 rooms, pull 1 archive, then crack Pandas!");
      else if (floorId === 2) radio("elena", "R&D Labs ahead — 2 guards patrolling. Grab 1 file and hit the North lift!");
      else if (floorId === 1) radio("marcus", "Bottom heist floor! Pull 1 file, finish auth, then escape outside to Rohan's SUV!");
    }

    ui.showHUD();
    persistProgress(state);
  }

  function triggerMissionFail(reason) {
    hideScuffleFx();
    confrontation = null;
    state.mode = "failed";
    state.lastFailReason = reason;
    playerCtrl.setEnabled(false);
    playerCtrl.releasePointerLock();
    setMusicMode("off");
    playAlertKlaxon();
    ui.showFail(reason);
  }

  function handleChallengeSuccess(info) {
    state.completedChallenges.add(info.challengeId);
    state.authStats.push({ ...info, passed: true });
    persistProgress(state);

    const def = FLOOR_DEFS[state.currentFloor];
    // Floor 4 has a second lockdown challenge (Model Evaluation) right after ML Classification!
    if (def.bonusChallengeId && info.challengeId === def.challengeId && !state.completedChallenges.has(def.bonusChallengeId)) {
      radio("marcus", "Gate 1 cleared! Final Vault Evaluation override engaging — stay sharp!");
      setTimeout(() => {
        state.mode = "ide";
        ide.open(def.bonusChallengeId, 4, "anomaly");
      }, 650);
      return;
    }

    // Unlock elevator doors and DESCEND: 4 -> 3 -> 2 -> 1 -> Ground Escape (0)!
    floors[state.currentFloor].elevatorTerminal.setUnlocked(true);
    const nextFloor = state.currentFloor > 1 ? state.currentFloor - 1 : 0;
    state.highestUnlockedFloor = Math.min(state.highestUnlockedFloor, nextFloor || 1);
    persistProgress(state);

    const label = nextFloor === 0 ? "FINAL DESCENT · GROUND EXTRACTION" : `DESCENDING TO FLOOR 0${nextFloor}`;
    state.mode = "elevator";
    cutscenes.playElevatorTransition(label, () => enterFloor(nextFloor));
  }

  const ide = createIDEController({
    onSuccess: handleChallengeSuccess,
    onFail: triggerMissionFail,
    onClose: () => {
      if (state.mode === "ide") {
        state.mode = "playing";
        playerCtrl.setEnabled(true);
        playerCtrl.requestPointerLock();
      }
    },
    onRadio: radio,
  });

  const cutscenes = createCutsceneController(
    scene, camera, heli, suv, teamRigs,
    { onRadio: radio, onStageChange: setCutsceneStage },
    world.breachPack,
    { lightRig, heliShadow: world.heliShadow, heliShadowMat: world.heliShadowMat, heliSpot, hatchArea }
  );

  const ui = createUIController({
    onStartNew() {
      clearSaveData();
      Object.assign(state, createInitialState());
      state.missionStartTime = performance.now();
      state.settings = { ...state.settings };
      suv.root.position.set(EXTRACTION_SUV_POS.x, 0, EXTRACTION_SUV_POS.z);
      suv.marker.setEnabled(true);
      for (const id of [1, 2, 3, 4]) {
        floors[id].dataNodes.forEach((n) => n.reset());
        floors[id].elevatorTerminal.setUnlocked(false);
        floorGuards[id].reset();
      }
      document.getElementById("main-menu").classList.add("hidden");
      document.getElementById("mission-complete-modal").classList.add("hidden");
      document.getElementById("mission-failed-modal").classList.add("hidden");
      showAllFloorsForExterior();
      state.mode = "cutscene";
      setPostFxForMode("cutscene");
      floorLightA.intensity = 0; floorLightB.intensity = 0;
      playerCtrl.setEnabled(false);
      cutscenes.startIntro(() => { setPostFxForMode("playing"); enterFloor(4); });
    },
    onContinue() {
      const save = loadSaveData();
      if (!save) return;
      hydrateFromSave(state, save);
      state.missionStartTime = performance.now();
      enterFloor(state.currentFloor || 4);
    },
    onOpenSettings: () => ui.openSettings(state.settings),
    onSaveSettings(next) {
      state.settings = next;
      saveSettings(next);
      setVolume(next.masterVolume);
      setMuted(!next.musicEnabled);
      playerCtrl.setSensitivity(next.mouseSensitivity);
      applyQuality(next.quality);
    },
    onResume() {
      if (state.mode === "paused") {
        state.mode = state.escapePhase === "running" ? "escape" : "playing";
        playerCtrl.setEnabled(true);
        playerCtrl.requestPointerLock();
        ui.showPause(false);
      }
    },
    onRestart() {
      ui.showPause(false);
      // Reset current floor's collected nodes cleanly so you & teammates restart fresh!
      floors[state.currentFloor]?.dataNodes.forEach((n) => {
        state.collectedIds.delete(n.id);
        state.playerCollectedIds.delete(n.id);
      });
      enterFloor(state.currentFloor);
    },
    onRetryFloor() {
      floors[state.currentFloor]?.dataNodes.forEach((n) => {
        state.collectedIds.delete(n.id);
        state.playerCollectedIds.delete(n.id);
      });
      enterFloor(state.currentFloor);
    },
    onReplayIntro() {
      ui.showPause(false);
      ui.showMenu();
      document.getElementById("main-menu").classList.add("hidden");
      showAllFloorsForExterior();
      state.mode = "cutscene";
      setPostFxForMode("cutscene");
      floorLightA.intensity = 0; floorLightB.intensity = 0;
      playerCtrl.setEnabled(false);
      cutscenes.startIntro(() => { setPostFxForMode("playing"); enterFloor(state.currentFloor || 1); });
    },
    onReturnMenu() {
      playerCtrl.setEnabled(false);
      ide.close();
      setMusicMode("off");
      showAllFloorsForExterior();
      state.mode = "menu";
      ui.showMenu();
    },
    onSkipCutscene: () => cutscenes.skip(),
  });

  // Global keyboard shortcuts (E Interact, Esc Pause/Skip, Space Skip Cutscene)
  window.addEventListener("keydown", (e) => {
    if (bootCtrl.isRunning()) return;
    if (state.mode === "cutscene" && (e.code === "Space" || e.code === "Escape")) {
      e.preventDefault();
      cutscenes.skip();
      return;
    }
    if (e.code === "Escape") {
      if (state.mode === "ide") return; // handled by close btn
      if (state.mode === "playing" || state.mode === "escape") {
        state.mode = "paused";
        playerCtrl.setEnabled(false);
        ui.showPause(true);
      } else if (state.mode === "paused") {
        state.mode = state.escapePhase === "running" ? "escape" : "playing";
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
  heli.root.position.set(0, world.ROOF_Y + 1.56, 0);
  camera.position.set(Math.cos(menuOrbitAngle) * 58, 22, Math.sin(menuOrbitAngle) * 58);
  camera.setTarget(new B.Vector3(0, 12.5, 0));
  engine.resize();
  await withTimeout(document.fonts?.ready || Promise.resolve(), 1200, null);
  await withTimeout(scene.whenReadyAsync(true), 4500, null);
  bootCtrl.set(96, "Warming initial WebGL frames…", 4);
  try {
    scene.render();
    await nextPaint();
    scene.render();
  } catch {}
  ui.showMenu();
  bootCtrl.finish();

  let clock = 0;
  let lastTs = performance.now();

  engine.runRenderLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    if (state.mode === "menu") return;
    clock += dt;
    if (now - lastFpsSample > 450) {
      lastFpsSample = now;
      fpsReadout = engine.getFps() || 60;
    }

    // Live daylight sky clouds + rooftop helipad strobe blink + SUV beacon pulse
    world.skyMat.setFloat("uTime", clock);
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

      // Orbiting non-graphic cartoon impact puffs + alert shockwave ring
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

      // Dramatic face-off camera with gentle shake
      const sideX = -confrontation.nz;
      const sideZ = confrontation.nx;
      const shake = Math.sin(t * 42) * 0.08 * Math.max(0, 1 - t / confrontation.duration);
      camera.position.set(midX + sideX * 4.4 + shake, confrontation.baseY + 2.3 + shake, midZ + sideZ * 4.4);
      camera.setTarget(new B.Vector3(midX, confrontation.baseY + 0.95, midZ));

      if (t >= confrontation.duration) {
        triggerMissionFail(confrontation.reason);
      }
    } else if (state.mode === "playing" || state.mode === "escape") {
      state.elapsedMissionSec += dt;
      const fObj = floors[state.currentFloor];
      const def = FLOOR_DEFS[state.currentFloor];
      const isEscape = state.mode === "escape";

      // Animate floating data node crystals & rotating vitrine hero sculptures
      fObj.dataNodes.forEach((n) => n.tick(clock, dt));
      if (fObj.heroAnims) {
        for (let i = 0; i < fObj.heroAnims.length; i++) {
          const ha = fObj.heroAnims[i];
          ha.pivot.rotation.y += dt * 1.1;
          ha.pivot.position.y = ha.baseY + Math.sin(clock * 2.0 + i) * 0.12;
        }
      }

      const pRes = playerCtrl.update(dt, state.currentFloor, fObj.colliders, fObj.coverBoxes, {
        allowSouthExit: isEscape,
      });
      // Keep grounded radial contact shadow planted smoothly under Aria even while jumping!
      const hRel = Math.max(0, playerCtrl.pos.y - (state.currentFloor * FLOOR_H + 0.08));
      contactShadow.position.set(playerCtrl.pos.x, state.currentFloor * FLOOR_H + 0.11, playerCtrl.pos.z);
      const sFac = Math.max(0.45, 1.0 - hRel * 0.25);
      contactShadow.scaling.set(sFac, sFac, 1);
      // Track player with tight shadow frustum for razor-sharp local soft shadows
      moon.position.set(playerCtrl.pos.x - 24, state.currentFloor * FLOOR_H + 46, playerCtrl.pos.z + 24);
      state.isCrouching = Boolean(pRes.isCrouching);
      state.isRunning = Boolean(pRes.isRunning);
      state.isHidden = Boolean(pRes.isHidden);
      state.isJumping = Boolean(pRes.isJumping);

      activePromptAction = null;
      state.activePrompt = null;

      if (isEscape) {
        window.__heistTeammates = [];
        // Arjun & Priya sprint alongside Ananya down the corridor!
        ["marcus", "elena"].forEach((id, i) => {
          const rig = teamRigs[id];
          const side = i === 0 ? -1.45 : 1.45;
          const tx = playerCtrl.pos.x + side;
          const tz = playerCtrl.pos.z + 1.8 + i * 0.4;
          rig.root.position.x += (tx - rig.root.position.x) * Math.min(1, dt * 5.2);
          rig.root.position.z += (tz - rig.root.position.z) * Math.min(1, dt * 5.2);
          rig.root.position.y = 0.08;
          rig.root.rotation.y = Math.PI;
          rig.animate(dt, "run", 7.8);
        });

        const chase = escapeGuards.update(dt, playerCtrl.pos);
        state.securityStatus = "ALERT";
        state.detectionMeter = Math.min(100, Math.max(0, (1 - chase.minDist / 14) * 100));

        // Reached Devon's Extraction SUV!
        if (Math.hypot(playerCtrl.pos.x - EXTRACTION_SUV_POS.x, playerCtrl.pos.z - EXTRACTION_SUV_POS.z) < 9.5 || playerCtrl.pos.z < -26.8) {
          state.mode = "cutscene";
          state.escapePhase = "boarding";
          playerCtrl.setEnabled(false);
          escapeGuards.setVisible(false);
          cutscenes.startEscapeOutro(() => {
            state.mode = "victory";
            setMusicMode("off");
            playMissionComplete();
            clearSaveData();
            ui.showVictory(state);
          });
        } else if (chase.caught) {
          startConfrontation(chase.catcherGuard, "SECURITY GUARDS CAUGHT YOU!");
        }
        state.activePrompt = null;
        ui.updateHUD(state, fObj, playerCtrl.pos, playerCtrl.getYaw(), escapeGuards.guards, "Ground Extraction Lobby", fpsReadout);
      } else {
        // Update cooperative AI teammates (Arjun & Priya collect up to 3 nodes while leaving 1 for Ananya!)
        updateTeammates(dt, state.currentFloor, fObj);

        // Regular Stealth Floor Loop (brief 1.6s arrival grace prevents instant spawn detection)
        if (floorSpawnGrace > 0) floorSpawnGrace -= dt;
        const gRes = floorGuards[state.currentFloor].update(dt, playerCtrl.pos, {
          isCrouching: state.isCrouching,
          isRunning: state.isRunning,
          graceActive: floorSpawnGrace > 0,
        }, fObj.coverBoxes, fObj.colliders);

        if (floorSpawnGrace > 0) {
          state.securityStatus = "NORMAL";
          state.detectionMeter = 0;
        } else {
          state.securityStatus = gRes.securityStatus;
          state.detectionMeter = Math.round(gRes.maxSusp * 100);

          if (gRes.anySusp && now - lastSuspAudioTs > 3500) {
            lastSuspAudioTs = now;
            playSuspicious();
          }
          if (gRes.anyAlert && now - lastAlertAudioTs > 3200) {
            lastAlertAudioTs = now;
            state.timesSpotted++;
            playAlertKlaxon();
            radio("elena", "Security spotted you — run (Shift) and lose them behind cover!");
          }
          if (gRes.caught) {
            startConfrontation(gRes.catcherGuard, "SECURITY GUARDS CAUGHT YOU!");
          }
        }

        // Check nearby uncollected data node prompts
        for (const n of fObj.dataNodes) {
          if (n.collected) continue;
          const d = Math.hypot(playerCtrl.pos.x - n.x, playerCtrl.pos.z - n.z);
          if (d < 2.85) {
            state.activePrompt = `E – COLLECT DATA · ${n.label}`;
            activePromptAction = () => {
              if (n.collected || playerCtrl.isCollecting()) return;
              n.startCollect();
              playerCtrl.triggerCollectAnim(n.x, n.z, 0.72);
              state.collectedIds.add(n.id);
              state.playerCollectedIds.add(n.id);
              playDataExtract();
              persistProgress(state);
              const left = fObj.dataNodes.filter((x) => !x.collected).length;
              if (left === 0) radio("marcus", "All 4/4 files secured! Head to the North Elevator — Python gate ready.");
              else radio("aria", `Got ${n.label}! My part's done — Arjun & Priya are pulling the remaining ${left}.`);
            };
            break;
          }
        }

        // Check Elevator terminal interaction prompt
        if (!state.activePrompt) {
          const elv = fObj.elevatorTerminal;
          const dElv = Math.hypot(playerCtrl.pos.x - elv.x, playerCtrl.pos.z - elv.z);
          if (dElv < 3.1) {
            const left = fObj.dataNodes.filter((x) => !x.collected).length;
            const youDone = fObj.dataNodes.filter((x) => state.playerCollectedIds.has(x.id)).length;
            if (youDone < 1) {
              state.activePrompt = `Collect 1 data file yourself first (${left} left)`;
            } else if (left > 0) {
              state.activePrompt = `Wait for Arjun & Priya (${left} left) or collect it`;
            } else {
              state.activePrompt = `E – ELEVATOR AUTHENTICATION (${def.code})`;
              activePromptAction = () => {
                state.mode = "ide";
                playerCtrl.setEnabled(false);
                playerCtrl.releasePointerLock();
                ide.open(def.challengeId, state.currentFloor, def.doorType);
              };
            }
          }
        }

        ui.updateHUD(state, fObj, playerCtrl.pos, playerCtrl.getYaw(), floorGuards[state.currentFloor].guards, getRoomNameAt(state.currentFloor, playerCtrl.pos.x, playerCtrl.pos.z), fpsReadout);
      }
    }

    const isExterior = state.mode === "menu" || state.mode === "cutscene" || state.mode === "escape" || state.currentFloor === 0;
    if (state.mode !== "cutscene") {
      for (let i = 0; i < atriumGodRays.length; i++) if (atriumGodRays[i]) atriumGodRays[i].update(clock);
    }
    if (rooftopGodRays && isExterior) rooftopGodRays.update(clock);

    scene.render();
  });

  window.addEventListener("resize", () => engine.resize());
}

boot();