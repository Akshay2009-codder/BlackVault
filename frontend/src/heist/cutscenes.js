// Cinematic 6-Act Cutscene Engine — BlackVault Round HQ (31.5s, silky-smooth damped dolly!)
//   Act 1 ( 0.0– 5.2s) INTRO: Wide golden-hour establishing sweep + Entrance Canopy reveal
//   Act 2 ( 5.2–10.6s) LAND:  H145 swoop, hard-edge searchlight lock, dynamic skid contact shadow & touchdown
//   Act 3 (10.6–17.2s) SQUAD: 4 teammates exit & gather at breach hatch facing camera with smooth intro cards
//   Act 4 (17.2–21.4s) JALI:  Area softbox lights hatch; 4 hex bolts unscrew, grate hinges & slides aside
//   Act 5 (21.4–25.4s) RASSI: 14-link braided rope hooks onto forged anchor bar & unspools down facade
//   Act 6 (25.4–31.5s) DROP:  Sequential single-rope rappel straight into pre-staged Floor 04!
// All 20 photometric lighting cues update smoothly per act; non-visible interior floors stay culled.

import { ROOF_Y, FLOOR_H, SHELL_R, TEAM_MEMBERS, EXTRACTION_SUV_POS } from "./constants.js";
import * as audioMod from "./audio.js";
import { setHelicopterSound, playVehicleEscape, playElevatorChime, playMetalJaliSFX, playRopeInstallSFX, playRopeClimbSFX } from "./audio.js";
import { updateLightingRigForAct } from "../lightingEngine.js";

const B = window.BABYLON;
const INTRO_DURATION = 19.6;

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smooth = (t) => { const c = clamp01(t); return c * c * (3 - 2 * c); };
const smoother = (t) => { const c = clamp01(t); return c * c * c * (c * (c * 6 - 15) + 10); };
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);

function fmtSec(s) {
  const n = Math.max(0, Math.floor(s));
  return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
}

export function createCutsceneController(scene, camera, heli, suv, teamRigs, uiHooks, breachPack = null, fxRig = null) {
  let active = null; // intro | escapeOutro
  let elapsed = 0;
  let lastStage = null;
  let lastAct = null;
  let shownCards = new Set();
  let currentCardId = null;
  let cardHideTimer = null;
  let bannerShowTimer = null;
  let bannerHideTimer = null;
  let elevMidTimer = null;
  let elevEndTimer = null;
  let vehicleSfxPlayed = false;
  let jaliSfxPlayed = false;
  let ropeSfxPlayed = false;
  let climbSfxTimer = 0;

  // Pre-allocated scratch vectors (zero per-frame GC stalls at 120 FPS!)
  const camGoalPos = new B.Vector3(0, ROOF_Y + 14, -40);
  const camGoalTgt = new B.Vector3(0, ROOF_Y, 0);
  const camCurTgt = new B.Vector3(0, ROOF_Y, 0);
  const _tmpDir = new B.Vector3();
  const _tmpRestPos = new B.Vector3();
  let camGoalFov = 0.84;
  let camGoalRoll = 0;
  let camSnapNext = true;
  let shakeMag = 0;
  let lastBoltIdx = -1;
  let lastTimeSec = -1;
  let lastProg = -1;
  let lastSub = "";

  const overlay = document.getElementById("cutscene-overlay");
  const titleCard = document.getElementById("cine-title-card");
  const card = document.getElementById("char-intro-card");
  const cardCallsign = document.getElementById("cic-callsign");
  const cardName = document.getElementById("cic-name");
  const cardRole = document.getElementById("cic-role");
  const cardBio = document.getElementById("cic-bio");
  const subTitle = document.getElementById("cutscene-subtitle");
  const timeCode = document.getElementById("cutscene-timecode");
  const progFill = document.getElementById("cine-progress-fill");
  const titleFlash = document.getElementById("mission-title-flash");
  const elevOverlay = document.getElementById("elevator-transition");
  const elevText = document.getElementById("elevator-trans-label");
  const breachBadge = document.getElementById("cine-breach-strip");

  const ACT_ORDER = ["s1", "s2", "s3", "s4"];
  const ACT_IDS = { s1: "cb-s1", s2: "cb-s2", s3: "cb-s3", s4: "cb-s4" };

  function setTitleCardVisible(on) {
    if (!titleCard) return;
    if (on) {
      titleCard.classList.remove("hidden");
      requestAnimationFrame(() => titleCard.classList.add("title-visible"));
    } else {
      titleCard.classList.remove("title-visible");
      titleCard.classList.add("hidden");
    }
  }

  function setActBadge(step) {
    if (!breachBadge) return;
    if (!step) { breachBadge.classList.add("hidden"); return; }
    breachBadge.classList.remove("hidden");
    const curIdx = ACT_ORDER.indexOf(step);
    ACT_ORDER.forEach((key, idx) => {
      const el = document.getElementById(ACT_IDS[key]);
      if (!el) return;
      el.className = `hb-step ${idx < curIdx ? "done" : idx === curIdx ? "active" : ""}`;
    });
  }

  function setStage(stage) {
    if (stage === lastStage) return;
    lastStage = stage;
    uiHooks?.onStageChange?.(stage);
  }

  function showCharCard(member) {
    if (!card || !member || currentCardId === member.id) return;
    clearTimeout(cardHideTimer);
    currentCardId = member.id;
    card.style.borderLeftColor = member.accent;
    cardCallsign.textContent = `[ ${member.callsign} ]`;
    cardCallsign.style.color = member.accent;
    cardName.textContent = member.name;
    cardRole.textContent = member.role;
    cardBio.textContent = member.bio;
    card.classList.remove("hidden");
    requestAnimationFrame(() => {
      if (currentCardId === member.id) card.classList.add("card-visible");
    });
  }

  function hideCharCard(immediate = false) {
    currentCardId = null;
    clearTimeout(cardHideTimer);
    if (!card) return;
    card.classList.remove("card-visible");
    if (immediate) {
      card.classList.add("hidden");
    } else {
      cardHideTimer = setTimeout(() => { if (!currentCardId) card.classList.add("hidden"); }, 280);
    }
  }

  function clearMissionBanner() {
    clearTimeout(bannerShowTimer);
    clearTimeout(bannerHideTimer);
    if (titleFlash) {
      titleFlash.classList.remove("show");
      titleFlash.classList.add("hidden");
    }
  }

  function setCameraGoal(px, py, pz, tx, ty, tz, fov = 0.84, dt = 0.016, damp = 4.5, roll = 0) {
    camGoalPos.set(px, py, pz);
    camGoalTgt.set(tx, ty, tz);
    camGoalFov = fov;
    camGoalRoll = roll;
    if (shakeMag > 0.001) shakeMag = Math.max(0, shakeMag - dt * 2.2);
    const sx = shakeMag > 0 ? Math.sin(elapsed * 68.0) * shakeMag : 0;
    const sy = shakeMag > 0 ? Math.cos(elapsed * 54.0) * shakeMag * 0.7 : 0;
    if (camSnapNext) {
      camera.position.copyFrom(camGoalPos);
      camCurTgt.copyFrom(camGoalTgt);
      camera.fov = camGoalFov;
      camSnapNext = false;
    } else {
      const alpha = 1 - Math.exp(-damp * Math.max(0.001, dt));
      B.Vector3.LerpToRef(camera.position, camGoalPos, alpha, camera.position);
      B.Vector3.LerpToRef(camCurTgt, camGoalTgt, alpha, camCurTgt);
      camera.fov += (camGoalFov - camera.fov) * alpha;
    }
    camera.position.x += sx;
    camera.position.y += sy;
    camera.setTarget(camCurTgt);
    // Apply cinematic banking roll AFTER setTarget (lookAt overwrites rotation quaternion!)
    camera.rotation.z = camGoalRoll;
  }

  function updateHeliFX(enabled, hx, hy, hz, hatchZ) {
    const alt = Math.max(0, hy - (ROOF_Y + 1.56));
    if (fxRig?.heliShadow && fxRig?.heliShadowMat) {
      fxRig.heliShadow.setEnabled(enabled);
      if (enabled) {
        const sc = 0.92 + Math.min(1.6, alt * 0.055);
        fxRig.heliShadow.position.set(hx * 0.95, ROOF_Y + 1.545, hz * 0.95);
        fxRig.heliShadow.scaling.set(sc, sc, 1);
        fxRig.heliShadowMat.alpha = Math.max(0.08, Math.min(0.85, 0.86 - alt * 0.025));
      }
    }
    if (heli?.beam && heli?.beamMat) {
      const showBeam = enabled && alt > 1.2;
      heli.beam.setEnabled(showBeam);
      if (showBeam) {
        heli.beam.rotation.z = Math.sin(elapsed * 1.15) * 0.22;
        heli.beamMat.alpha = Math.min(0.18, 0.06 + alt * 0.006);
      }
    }
    if (heli?.washRing && heli?.washMat) {
      const showWash = enabled && alt < 16.0;
      heli.washRing.setEnabled(showWash);
      if (showWash) {
        const closeness = Math.max(0, 1 - alt / 16.0);
        const pulse = 1.0 + closeness * 0.55 + Math.sin(elapsed * 12.0) * 0.08;
        heli.washRing.position.y = (ROOF_Y + 1.62) - hy;
        heli.washRing.scaling.set(pulse, pulse, 1);
        heli.washMat.alpha = alt < 0.35 ? 0.06 : closeness * 0.26;
      }
    }
    if (fxRig?.heliSpot) {
      const useSpot = enabled && hy > ROOF_Y + 2.2;
      fxRig.heliSpot.intensity = useSpot ? Math.min(2.1, 0.85 + Math.max(0, hy - ROOF_Y) * 0.04) : 0;
      if (useSpot) {
        fxRig.heliSpot.position.set(hx, hy + 0.55, hz + 0.8);
        _tmpDir.set(-hx * 0.72, (ROOF_Y + 1.45) - (hy + 0.55), hatchZ * 0.45 - hz).normalize();
        fxRig.heliSpot.direction.copyFrom(_tmpDir);
      }
    }
  }

  function setSub(txt) {
    if (subTitle && txt !== lastSub) { lastSub = txt; subTitle.textContent = txt; }
  }

  function cleanupFX() {
    if (fxRig?.heliShadow) fxRig.heliShadow.setEnabled(false);
    if (fxRig?.heliSpot) fxRig.heliSpot.intensity = 0;
    if (fxRig?.hatchArea) fxRig.hatchArea.intensity = 0;
    if (heli?.beam) heli.beam.setEnabled(false);
    if (heli?.washRing) heli.washRing.setEnabled(false);
    shakeMag = 0;
    camera.rotation.z = 0;
    camera.fov = 0.89;
  }

  function startIntro(onComplete) {
    clearMissionBanner();
    active = { type: "intro", onComplete };
    elapsed = 0;
    lastStage = null;
    lastAct = null;
    lastTimeSec = -1;
    lastProg = -1;
    lastSub = "";
    camSnapNext = true;
    shownCards.clear();
    hideCharCard(true);
    jaliSfxPlayed = false;
    ropeSfxPlayed = false;
    climbSfxTimer = 0;
    shakeMag = 0;
    lastBoltIdx = -1;
    breachPack?.reset?.();
    overlay.classList.remove("hidden");
    setTitleCardVisible(false);
    setActBadge("s1");
    setStage("exterior-wide");
    if (fxRig?.lightRig) updateLightingRigForAct(scene, fxRig.lightRig, "exterior-golden", 1);

    heli.root.setEnabled(true);
    heli.root.position.set(0, ROOF_Y + 1.56, 0);
    heli.root.rotation.set(0, 0.5, 0);
    Object.values(teamRigs).forEach((r) => {
      r.root.setEnabled(false);
      r.root.position.set(0, ROOF_Y + 1.56, 0);
    });
    if (fxRig?.hatchArea) fxRig.hatchArea.intensity = 0;
    if (fxRig?.heliSpot) fxRig.heliSpot.intensity = 0;
    if (suv?.marker) suv.marker.setEnabled(false);
    if (progFill) progFill.style.transform = "scaleX(0)";
    if (timeCode) timeCode.textContent = `00:00 / ${fmtSec(INTRO_DURATION)}`;
    setHelicopterSound(false);
    setSub("Four floors of encrypted archives lie beneath BlackVault HQ.");
  }

  function startEscapeOutro(onComplete) {
    clearMissionBanner();
    active = { type: "escapeOutro", onComplete };
    elapsed = 0;
    lastStage = null;
    lastTimeSec = -1;
    lastProg = -1;
    lastSub = "";
    camSnapNext = true;
    vehicleSfxPlayed = false;
    overlay.classList.remove("hidden");
    hideCharCard(true);
    setActBadge(null);
    setStage("escape-outro");

    if (progFill) progFill.style.transform = "scaleX(0)";
    if (timeCode) timeCode.textContent = "00:00 / 00:08";

    suv.root.position.set(EXTRACTION_SUV_POS.x, 0, EXTRACTION_SUV_POS.z);
    suv.root.rotation.y = 0;
    suv.marker.setEnabled(false);

    ["aria", "marcus", "elena"].forEach((id, i) => {
      const r = teamRigs[id];
      r.root.setEnabled(true);
      r.root.position.set((i - 1) * 1.4, 0.08, -28 - i * 1.1);
      r.root.rotation.y = Math.PI;
    });
    teamRigs.devon.root.setEnabled(true);
    teamRigs.devon.root.position.set(1.9, 0.08, EXTRACTION_SUV_POS.z + 0.5);
    teamRigs.devon.root.rotation.y = 0;

    setSub("ROHAN (EXFIL-4): GET IN! HEADING OUT NOW!");
    uiHooks?.onRadio?.("devon", "Engine's running — everyone inside, let's roll!");
  }

  function skip(bannerOverride = null) {
    if (!active) return;
    const cb = active.onComplete;
    const t = active.type;
    const completedNaturally = elapsed >= INTRO_DURATION - 0.5;
    active = null;
    lastStage = null;
    setHelicopterSound(false);
    setActBadge(null);
    setTitleCardVisible(false);
    cleanupFX();
    hideCharCard(true);
    overlay.classList.add("hidden");
    if (t === "intro") {
      heli.root.position.set(0, ROOF_Y + 1.56, 0);
      heli.root.rotation.set(0, 0.5, 0);
      const bText = typeof bannerOverride === "string"
        ? bannerOverride
        : (uiHooks?.getIntroBannerText?.() || "FLOOR 04 · SECURITY VAULT");
      showMissionBanner(bText, 1800);
    }
    cb?.(completedNaturally);
  }

  function cancel() {
    active = null;
    lastStage = null;
    clearTimeout(elevMidTimer);
    clearTimeout(elevEndTimer);
    clearMissionBanner();
    setHelicopterSound(false);
    setActBadge(null);
    setTitleCardVisible(false);
    cleanupFX();
    hideCharCard(true);
    overlay?.classList.add("hidden");
    elevOverlay?.classList.add("hidden");
  }

  function showMissionBanner(text = "MISSION 01: OPERATION DATA EXTRACTION", durationMs = 2000) {
    if (!titleFlash) return;
    clearMissionBanner();
    titleFlash.textContent = text;
    titleFlash.classList.remove("hidden");
    requestAnimationFrame(() => titleFlash.classList.add("show"));
    bannerShowTimer = setTimeout(() => {
      titleFlash.classList.remove("show");
      bannerHideTimer = setTimeout(() => titleFlash.classList.add("hidden"), 420);
    }, durationMs);
  }

  function playElevatorTransition(toLabel, onMid) {
    playElevatorChime();
    clearTimeout(elevMidTimer);
    clearTimeout(elevEndTimer);
    if (!elevOverlay) { onMid?.(); return; }
    elevText.textContent = toLabel;
    elevOverlay.classList.remove("hidden");
    elevMidTimer = setTimeout(() => onMid?.(), 480);
    elevEndTimer = setTimeout(() => elevOverlay.classList.add("hidden"), 1120);
  }

  let lastLightTick = 0;
  let lastLightAct = "";
  function tickLighting(presetKey, dt) {
    if (!fxRig?.lightRig) return;
    lastLightTick += dt;
    // Only blend lighting uniforms at ~10 Hz (zero per-frame uniform buffer churn!)
    if (presetKey === lastLightAct && lastLightTick < 0.095) return;
    lastLightAct = presetKey;
    const step = Math.min(1, 1 - Math.exp(-3.6 * Math.max(dt, lastLightTick)));
    lastLightTick = 0;
    updateLightingRigForAct(scene, fxRig.lightRig, presetKey, step);
  }

  function update(dt) {
    if (!active) return false;
    elapsed += dt;

    if (active.type === "intro") {
      const hatchZ = breachPack ? breachPack.hatchZ : -SHELL_R + 0.15;
      const hatchY = breachPack ? breachPack.hatchY : ROOF_Y + 1.42;

      const curP = clamp01(elapsed / INTRO_DURATION);
      if (progFill && Math.abs(curP - lastProg) > 0.002) {
        lastProg = curP;
        progFill.style.transform = `scaleX(${curP.toFixed(3)})`;
      }
      const curSec = Math.floor(Math.min(elapsed, INTRO_DURATION));
      if (timeCode && curSec !== lastTimeSec) {
        lastTimeSec = curSec;
        timeCode.textContent = `${fmtSec(curSec)} / ${fmtSec(INTRO_DURATION)}`;
      }

      // ── 4-Scene Cinematic Story Introduction (19.6s, minimal text storytelling, ZERO robotic voice!) ──
      heli.spin(dt, 0.24);
      const fy4 = 4 * FLOOR_H + 0.10;
      const pX = 0;
      const pZ = 10.6;

      // Scene 1 (0.0–5.2s): Wide Golden-Hour Establishing Shot + minimal BLACKVAULT title card
      if (elapsed < 5.2) {
        if (lastAct !== "s1") {
          lastAct = "s1";
          setActBadge("s1");
          setStage("exterior-wide");
          hideCharCard(true);
          setTitleCardVisible(true);
        }
        if (elapsed > 4.2 && titleCard?.classList.contains("title-visible")) {
          titleCard.classList.remove("title-visible");
        }
        tickLighting("exterior-golden", dt);
        const k = smoother(elapsed / 5.2);
        heli.root.position.set(0, ROOF_Y + 1.56, 0);
        heli.root.rotation.set(0, 0.5, 0);
        updateHeliFX(false, 0, ROOF_Y + 1.56, 0, hatchZ);
        const ang = -Math.PI * 0.72 + k * 0.34;
        const rad = 78 - k * 16;
        setCameraGoal(
          Math.cos(ang) * rad, 20 + k * 8, Math.sin(ang) * rad,
          0, 14.0 + k * 2.5, -2,
          0.82 - k * 0.03, dt, 3.0
        );
        setSub("Four floors of encrypted archives lie beneath BlackVault HQ.");
      }
      // Scene 2 (5.2–10.2s): Building Introduction — plaza, portico canopy, glass facade & rooftop helipad
      else if (elapsed < 10.2) {
        if (lastAct !== "s2") {
          lastAct = "s2";
          setActBadge("s2");
          setStage("exterior-wide");
          setTitleCardVisible(false);
        }
        tickLighting("exterior-squad", dt);
        updateHeliFX(false, 0, ROOF_Y + 1.56, 0, hatchZ);
        const k = smoother((elapsed - 5.2) / 5.0);
        const ang = -Math.PI * 0.38 + k * 0.56;
        const rad = 52 - k * 10;
        setCameraGoal(
          Math.cos(ang) * rad, 11 + k * 19, Math.sin(ang) * rad,
          0, 7 + k * 16, -8 + k * 8,
          0.80, dt, 2.8
        );
        setSub("Security patrols every wing. One central elevator connects the entire tower.");
      }
      // Scene 3 (10.2–15.2s): Player Introduction — Ananya Sharma in natural idle stance inside Floor 04
      else if (elapsed < 15.2) {
        if (lastAct !== "s3") {
          lastAct = "s3";
          setActBadge("s3");
          setStage("rope-drop");
          setTitleCardVisible(false);
          camSnapNext = true; // Clean cinematic cut from exterior tower to interior vault
          const ariaMem = TEAM_MEMBERS.find((m) => m.id === "aria");
          showCharCard({ ...ariaMem, role: "Field Operative · Floor 04 Infiltration", bio: "" });
        }
        tickLighting("interior-4", dt);
        const k = smoother((elapsed - 10.2) / 5.0);
        teamRigs.aria.root.setEnabled(true);
        teamRigs.aria.root.position.set(pX, fy4, pZ);
        teamRigs.aria.root.rotation.y = Math.PI;
        teamRigs.aria.animate(dt, "idle", 0, 0);
        // Smooth three-quarter arc framing Ananya cleanly at eye/waist height
        const a = -0.65 + k * 0.78;
        const dist = 3.4 + k * 0.55;
        setCameraGoal(
          pX + Math.sin(a) * dist, fy4 + 1.56 + k * 0.16, pZ - Math.cos(a) * dist,
          pX, fy4 + 1.38, pZ,
          0.74, dt, 3.6
        );
        setSub("You are Ananya. Recover one vault shard while your squad sweeps the rest.");
      }
      // Scene 4 (15.2–19.6s): Seamless Gameplay Transition behind Ananya's shoulder (0.00m jump!)
      else if (elapsed < INTRO_DURATION) {
        if (lastAct !== "s4") {
          lastAct = "s4";
          setActBadge("s4");
          hideCharCard(false);
        }
        tickLighting("interior-4", dt);
        const k = smoother((elapsed - 15.2) / 4.4);
        teamRigs.aria.root.setEnabled(true);
        teamRigs.aria.root.position.set(pX, fy4, pZ);
        teamRigs.aria.root.rotation.y = Math.PI;
        teamRigs.aria.animate(dt, "idle", 0, 0);
        // Exact match to controller.js NORMAL profile behind yaw=PI (facing South toward elevator)
        const goalX = -0.34;
        const goalY = fy4 + 1.38 + Math.sin(0.19) * 5.5;
        const goalZ = pZ + Math.cos(0.19) * 5.5;
        setCameraGoal(
          goalX * k + Math.sin((1 - k) * 0.65) * 2.2 * (1 - k),
          fy4 + 1.72 + (goalY - (fy4 + 1.72)) * k,
          pZ - 3.9 + (goalZ - (pZ - 3.9)) * k,
          goalX * k, fy4 + 1.38 + 0.06 * k, pZ,
          0.74 + (0.84 - 0.74) * k, dt, 4.0
        );
        setSub("Unlock the north elevator and descend to extraction.");
      } else {
        skip();
        return false;
      }
      return true;
    }

    if (active.type === "escapeOutro") {
      const outroDur = 8.2;
      const curP = clamp01(elapsed / outroDur);
      if (progFill && Math.abs(curP - lastProg) > 0.004) {
        lastProg = curP;
        progFill.style.transform = `scaleX(${curP.toFixed(3)})`;
      }
      const curSec = Math.floor(Math.min(elapsed, outroDur));
      if (timeCode && curSec !== lastTimeSec) {
        lastTimeSec = curSec;
        timeCode.textContent = `${fmtSec(curSec)} / 00:08`;
      }

      if (elapsed < 3.4) {
        const k = smoother(elapsed / 3.2);
        ["aria", "marcus", "elena"].forEach((id, i) => {
          const r = teamRigs[id];
          const sx = (i - 1) * 1.4;
          const sz = -28 - i * 1.1;
          const tz = EXTRACTION_SUV_POS.z + 0.8;
          r.root.position.set(sx * (1 - k * 0.72), 0.08, sz + (tz - sz) * k);
          r.root.rotation.y = Math.PI;
          r.animate(dt, "run", 7.6);
          if (k > 0.92) r.root.setEnabled(false);
        });
        if (k > 0.88) teamRigs.devon.root.setEnabled(false);
        setCameraGoal(11.5 - k * 1.8, 4.3, EXTRACTION_SUV_POS.z + 9.2, 0, 1.5, EXTRACTION_SUV_POS.z + 2, 0.84, dt, 4.0, 0.015 * (1 - k));
        setSub("TEAM SPECTRE BOARDING EXTRACTION SUV");
      } else if (elapsed < outroDur) {
        if (!vehicleSfxPlayed) { vehicleSfxPlayed = true; playVehicleEscape(); }
        const driveT = elapsed - 3.4;
        const accel = driveT * driveT * 6.8 + driveT * 4.5;
        const z = EXTRACTION_SUV_POS.z - accel;
        suv.root.position.set(0, 0, z);
        suv.roll(dt, 6 + driveT * 10);
        setCameraGoal(8.5 + driveT * 0.8, 6.2 + driveT * 4.4, EXTRACTION_SUV_POS.z + 12.5, 0, 1.8, Math.min(z, EXTRACTION_SUV_POS.z - 6), 0.86 + Math.min(0.08, driveT * 0.02), dt, 3.6, -0.02);
        setSub("OPERATION SUCCESSFUL · ESCAPING INTO THE CITY");
      } else {
        const cb = active.onComplete;
        active = null;
        cleanupFX();
        hideCharCard(true);
        overlay.classList.add("hidden");
        cb?.();
        return false;
      }
      return true;
    }

    return false;
  }

  return {
    startIntro,
    startEscapeOutro,
    playElevatorTransition,
    showMissionBanner,
    clearMissionBanner,
    skip,
    cancel,
    update,
    isActive: () => Boolean(active),
  };
}
