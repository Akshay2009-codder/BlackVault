// Corporate Data Heist — Main Entry Point & Babylon.js Master Orchestrator
// Connects building, interiors, characters, helicopter, SUV, guard AI,
// safe Python/ML Monaco IDE, cutscenes, escape sequence, audio & persistence.

import { FLOOR_DEFS, TEAM_MEMBERS, EXTRACTION_SUV_POS, FLOOR_H } from "./constants.js";
import { createInitialState, persistProgress, hydrateFromSave, loadSaveData, clearSaveData, saveSettings } from "./state.js";
import { initAudio, setVolume, setMuted, setMusicMode, playDataExtract, playSuspicious, playAlertKlaxon, playMissionComplete, playConfrontation } from "./audio.js";
import { createNightEnvironment, createHeistMaterials } from "./materials.js";
import { buildHumanCharacter } from "./characters.js";
import { buildCircularHQAndCity, buildHelicopter, buildExtractionSUV } from "./building.js";
import { buildAllFloors } from "./floors.js";
import { loadAndMountGLBDecor } from "./hqDecor.js";
import { createFloorGuards, createEscapeChaseGuards } from "./guardAI.js";
import { createPlayerController } from "./controller.js";
import { createIDEController } from "./ideUI.js";
import { createCutsceneController } from "./cutscenes.js";
import { createUIController } from "./ui.js";

const B = window.BABYLON;

async function boot() {
  const canvas = document.getElementById("scene");
  const engine = new B.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, powerPreference: "high-performance" });
  const scene = new B.Scene(engine);
  scene.clearColor = new B.Color4(0.03, 0.05, 0.10, 1);
  scene.fogMode = B.Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0042;
  scene.fogColor = new B.Color3(0.05, 0.08, 0.15);

  // Subtle ACES Filmic cinematic tone mapping
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
  scene.imageProcessingConfiguration.exposure = 1.15;
  scene.imageProcessingConfiguration.contrast = 1.08;

  // Lighting & Shadows
  createNightEnvironment(scene);
  const hemi = new B.HemisphericLight("nightHemi", new B.Vector3(0, 1, 0), scene);
  hemi.intensity = 0.62;
  hemi.diffuse = new B.Color3(0.68, 0.78, 0.96);
  hemi.groundColor = new B.Color3(0.18, 0.20, 0.26);

  const moon = new B.DirectionalLight("moonKey", new B.Vector3(0.45, -0.78, -0.45), scene);
  moon.position = new B.Vector3(-42, 68, 42);
  moon.intensity = 1.05;
  moon.diffuse = new B.Color3(0.84, 0.91, 1.0);

  const shadowGen = new B.ShadowGenerator(1024, moon);
  shadowGen.useBlurExponentialShadowMap = true;
  shadowGen.blurKernel = 16;

  // Primary Camera
  const camera = new B.FreeCamera("heistCam", new B.Vector3(0, 26, -68), scene);
  camera.minZ = 0.2;
  camera.maxZ = 650;
  camera.fov = 0.88;

  // World Geometry & Props
  const mats = createHeistMaterials(scene);
  // Subtle architectural clearcoat floor sheen matching Yashraj HQ polish
  [mats.execFloor, mats.secFloor].forEach((fm) => {
    if (fm?.clearCoat) { fm.clearCoat.isEnabled = true; fm.clearCoat.intensity = 0.45; fm.clearCoat.roughness = 0.16; }
  });
  const world = buildCircularHQAndCity(scene, mats, shadowGen);
  const heli = buildHelicopter(scene, mats, shadowGen);
  const suv = buildExtractionSUV(scene, mats);
  const { floors, pcPlacements, plantPlacements } = buildAllFloors(scene, mats, shadowGen);

  // Soft grounded radial contact shadow decal under Aria Chen for physical floor planting
  const cShTex = new B.DynamicTexture("ariaContactSh", { width: 128, height: 128 }, scene, true);
  const cCtx = cShTex.getContext();
  const cGrad = cCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  cGrad.addColorStop(0.0, "rgba(0,0,0,0.55)");
  cGrad.addColorStop(0.55, "rgba(0,0,0,0.22)");
  cGrad.addColorStop(1.0, "rgba(0,0,0,0.0)");
  cCtx.fillStyle = cGrad; cCtx.fillRect(0, 0, 128, 128);
  cShTex.hasAlpha = true; cShTex.update();
  const cShMat = new B.StandardMaterial("ariaCShMat", scene);
  cShMat.diffuseTexture = cShTex; cShMat.opacityTexture = cShTex;
  cShMat.disableLighting = true; cShMat.zOffset = -2;
  const contactShadow = B.MeshBuilder.CreatePlane("ariaContactShadow", { size: 1.55 }, scene);
  contactShadow.rotation.x = Math.PI / 2;
  contactShadow.material = cShMat;
  contactShadow.isPickable = false;
  contactShadow.setEnabled(false);

  // Parallel-load Yashraj's real 3D gaming_setup_opt.glb rigs & rigged animated indoor_plant.glb plants!
  let plantAnimEntries = [];
  loadAndMountGLBDecor(scene, mats, floors, pcPlacements, plantPlacements, shadowGen).then((res) => {
    plantAnimEntries = res.plantAnimEntries || [];
    syncPlantAnims(state.mode === "playing" || state.mode === "escape" ? state.currentFloor : -1);
  });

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

  function applyQuality(q) {
    const scale = q === "performance" ? 1.5 : q === "balanced" ? 1.15 : 1.0;
    engine.setHardwareScalingLevel(scale);
  }
  applyQuality(state.settings.quality);

  function showOnlyFloorAndContext(floorId, showEscapeSquad = false) {
    for (const id of [0, 1, 2, 3, 4]) {
      const vis = id === floorId || (floorId === 0 && id === 0);
      floors[id].setVisible(vis);
      if (floorGuards[id]) floorGuards[id].setVisible(id === floorId);
    }
    // Keep subtle floor slab glow visible inside exterior glass? Only keep active floor details crisp + Ground floor lobby visible outside
    if (floorId !== 0) floors[0].setVisible(true);
    escapeGuards.setVisible(showEscapeSquad);
    syncPlantAnims(floorId);
    contactShadow.setEnabled(true);
    teamRigs.aria.root.setEnabled(true);
    teamRigs.marcus.root.setEnabled(showEscapeSquad);
    teamRigs.elena.root.setEnabled(showEscapeSquad);
    teamRigs.devon.root.setEnabled(floorId === 0);
    if (floorId === 0) {
      teamRigs.devon.root.position.set(1.9, 0.08, EXTRACTION_SUV_POS.z + 0.5);
      teamRigs.devon.root.rotation.y = 0;
    }
  }

  function showAllFloorsForExterior() {
    for (const id of [0, 1, 2, 3, 4]) {
      floors[id].setVisible(true);
      if (floorGuards[id]) floorGuards[id].setVisible(false);
    }
    escapeGuards.setVisible(false);
    contactShadow.setEnabled(false);
    syncPlantAnims(-1);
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
      radio("elena", "ALERTS TRIPPED! Sprint straight south through the lobby — Devon's outside!");
      cutscenes.showMissionBanner("FINAL EXTRACTION: REACH THE SUV!");
    } else {
      state.mode = "playing";
      setMusicMode("stealth");
      if (floorId === 1) radio("elena", "Two guards patrolling this floor. Run (Shift) or jump (Space) to stay clear!");
      else if (floorId === 2) radio("marcus", "R&D labs ahead. Collect all 4 data files, then hack the NumPy elevator gate.");
      else if (floorId === 3) radio("elena", "AI Wing — 2 fast security guards. Use the neural display walls to lose them.");
      else if (floorId === 4) radio("marcus", "Central Data Vault. 4 master shards, then TWO final Python locks before extraction!");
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

    // Unlock elevator doors visually and advance!
    floors[state.currentFloor].elevatorTerminal.setUnlocked(true);
    const nextFloor = state.currentFloor < 4 ? state.currentFloor + 1 : 0;
    state.highestUnlockedFloor = Math.max(state.highestUnlockedFloor, nextFloor);
    persistProgress(state);

    const label = nextFloor === 0 ? "EXPRESS DESCENT · GROUND LOBBY" : `ASCENDING TO FLOOR 0${nextFloor}`;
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

  const cutscenes = createCutsceneController(scene, camera, heli, suv, teamRigs, { onRadio: radio });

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
      playerCtrl.setEnabled(false);
      cutscenes.startIntro(() => enterFloor(1));
    },
    onContinue() {
      const save = loadSaveData();
      if (!save) return;
      hydrateFromSave(state, save);
      state.missionStartTime = performance.now();
      enterFloor(state.currentFloor || 1);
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
      enterFloor(state.currentFloor);
    },
    onRetryFloor() {
      enterFloor(state.currentFloor);
    },
    onReplayIntro() {
      ui.showPause(false);
      ui.showMenu();
      document.getElementById("main-menu").classList.add("hidden");
      showAllFloorsForExterior();
      state.mode = "cutscene";
      playerCtrl.setEnabled(false);
      cutscenes.startIntro(() => enterFloor(state.currentFloor || 1));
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

  // Boot onto Live Orbiting Main Menu
  showAllFloorsForExterior();
  heli.root.position.set(0, world.ROOF_Y + 1.56, 0);
  ui.showMenu();

  // Hide initial loading bar once scene is compiled
  const bootEl = document.getElementById("loading-screen");
  if (bootEl) {
    bootEl.style.opacity = "0";
    setTimeout(() => bootEl.classList.add("hidden"), 350);
  }

  let clock = 0;
  let lastTs = performance.now();

  engine.runRenderLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    clock += dt;

    // Live night sky clouds + rooftop helipad strobe blink + SUV beacon pulse
    world.skyMat.setFloat("uTime", clock);
    world.rooftopBeacons.forEach((b, i) => {
      b.visibility = Math.sin(clock * 4.5 + i * 0.8) > -0.25 ? 1 : 0.25;
    });
    if (suv.marker.isEnabled()) {
      suv.marker.rotation.y = clock * 2.2;
      suv.marker.position.y = 3.6 + Math.sin(clock * 3.5) * 0.2;
    }

    if (state.mode === "menu") {
      menuOrbitAngle += dt * 0.14;
      camera.position.set(Math.cos(menuOrbitAngle) * 58, 22 + Math.sin(clock * 0.25) * 3.5, Math.sin(menuOrbitAngle) * 58);
      camera.setTarget(new B.Vector3(0, 12.5, 0));
      heli.spin(dt, 0.25);
    } else if (state.mode === "cutscene") {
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
      state.isCrouching = Boolean(pRes.isCrouching);
      state.isRunning = Boolean(pRes.isRunning);
      state.isHidden = Boolean(pRes.isHidden);
      state.isJumping = Boolean(pRes.isJumping);

      activePromptAction = null;
      state.activePrompt = null;

      if (isEscape) {
        // Marcus & Elena sprint alongside Aria down the corridor!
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
        ui.updateHUD(state, fObj, playerCtrl.pos, playerCtrl.getYaw(), escapeGuards.guards);
      } else {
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
              playDataExtract();
              persistProgress(state);
              const left = fObj.dataNodes.filter((x) => !x.collected).length;
              if (left === 0) radio("marcus", "All data collected! Head to the North Elevator — Python gate unlocked.");
              else radio("aria", `Collected ${n.label}. ${left} remaining on this floor.`);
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
            if (left > 0) {
              state.activePrompt = `Collect ${left} remaining data file${left > 1 ? "s" : ""} first`;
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

        ui.updateHUD(state, fObj, playerCtrl.pos, playerCtrl.getYaw(), floorGuards[state.currentFloor].guards);
      }
    }

    scene.render();
  });

  window.addEventListener("resize", () => engine.resize());
}

boot();