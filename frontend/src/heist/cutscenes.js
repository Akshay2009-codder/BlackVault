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
const INTRO_DURATION = 31.5;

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

  const ACT_ORDER = ["intro", "land", "squad", "jali", "rope", "drop"];
  const ACT_IDS = { intro: "cb-intro", land: "cb-land", squad: "cb-squad", jali: "cb-jali", rope: "cb-rope", drop: "cb-drop" };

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
    setActBadge("intro");
    setStage("exterior-wide");
    if (fxRig?.lightRig) updateLightingRigForAct(scene, fxRig.lightRig, "exterior-golden", 1);

    heli.root.setEnabled(true);
    heli.root.position.set(-76, ROOF_Y + 34, 62);
    heli.root.rotation.set(0.18, 2.38, -0.06);
    Object.values(teamRigs).forEach((r) => {
      r.root.setEnabled(false);
      r.root.position.set(0, ROOF_Y + 1.56, 0);
    });
    if (fxRig?.hatchArea) fxRig.hatchArea.intensity = 0;
    if (fxRig?.heliSpot) fxRig.heliSpot.intensity = 0;
    if (suv?.marker) suv.marker.setEnabled(false);
    if (progFill) progFill.style.transform = "scaleX(0)";
    if (timeCode) timeCode.textContent = `00:00 / ${fmtSec(INTRO_DURATION)}`;
    setHelicopterSound(true, 0.24);
    setSub("BLACKVAULT ROUND HQ · 06:48 HRS · SECTOR 04");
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
    active = null;
    lastStage = null;
    setHelicopterSound(false);
    setActBadge(null);
    cleanupFX();
    hideCharCard(true);
    overlay.classList.add("hidden");
    if (t === "intro") {
      heli.root.position.set(0, ROOF_Y + 1.56, 0);
      heli.root.rotation.set(0, 0.5, 0);
      const bText = typeof bannerOverride === "string"
        ? bannerOverride
        : (uiHooks?.getIntroBannerText?.() || "FLOOR 04 · SECURITY VAULT BREACH");
      showMissionBanner(bText, 1900);
    }
    cb?.();
  }

  function cancel() {
    active = null;
    lastStage = null;
    clearTimeout(elevMidTimer);
    clearTimeout(elevEndTimer);
    clearMissionBanner();
    setHelicopterSound(false);
    setActBadge(null);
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

      // Smooth rotor spool-up / cool-down profile
      const rotorPower = elapsed < 10.6 ? 1.0 : Math.max(0.24, 1.0 - (elapsed - 10.6) * 0.14);
      heli.spin(dt, rotorPower);

      // ── Act 1 (0.0–5.2s): Wide Golden-Hour Establishing Sweep & Entrance Canopy Reveal
      if (elapsed < 5.2) {
        if (lastAct !== "intro") { lastAct = "intro"; setActBadge("intro"); setStage("exterior-wide"); uiHooks?.onRadio?.("marcus", "Visual on BlackVault Round HQ. Clean air — moving to rooftop drop."); }
        tickLighting("exterior-golden", dt);
        const k = smoother(elapsed / 5.2);
        const hx = -76 + 22 * k;
        const hy = ROOF_Y + 34 - 11 * k + Math.sin(elapsed * 1.4) * 0.25;
        const hz = 62 - 20 * k;
        heli.root.position.set(hx, hy, hz);
        heli.root.rotation.set(0.16, 2.38 - 0.35 * k, -0.05 * (1 - k));
        updateHeliFX(true, hx, hy, hz, hatchZ);
        setHelicopterSound(true, 0.22 + k * 0.20);

        const ang = -Math.PI * 0.72 + k * 0.58;
        const rad = 64 - k * 10;
        setCameraGoal(
          Math.cos(ang) * rad, 10 + k * 21, Math.sin(ang) * rad,
          0, 11.5 + k * 12.5, -6,
          0.90 - k * 0.08, dt, 3.8,
          Math.sin(k * Math.PI) * 0.032
        );
        setSub(elapsed < 2.6 ? "BLACKVAULT ROUND HQ · 06:48 HRS · SECTOR 04" : "GOLDEN-HOUR APPROACH · AIRSPACE CLEAR");
      }
      // ── Act 2 (5.2–10.6s): Helicopter Swoop, Searchlight Lock & Helipad Touchdown
      else if (elapsed < 10.6) {
        if (lastAct !== "land") { lastAct = "land"; setActBadge("land"); setStage("exterior-wide"); }
        tickLighting("exterior-land", dt);
        const k = smoother((elapsed - 5.2) / 5.4);
        const flare = Math.sin(k * Math.PI) * 0.14;
        const hx = -54 * (1 - k);
        const hy = (ROOF_Y + 23) * (1 - k) + (ROOF_Y + 1.56) * k + Math.sin(elapsed * 2.0) * 0.18 * (1 - k);
        const hz = 42 * (1 - k);
        heli.root.position.set(hx, hy, hz);
        heli.root.rotation.set(0.14 * (1 - k) - flare, 2.03 - 1.53 * k, Math.sin(elapsed * 1.5) * 0.05 * (1 - k));
        updateHeliFX(true, hx, hy, hz, hatchZ);
        setHelicopterSound(true, 0.42 + (1 - k) * 0.34);
        if (k > 0.86 && k < 0.94) shakeMag = Math.max(shakeMag, 0.24);

        setCameraGoal(
          22 - k * 9.5, ROOF_Y + 14.5 - k * 7.2, -37 + k * 13.5,
          hx * 0.45, Math.max(ROOF_Y + 2.4, hy * 0.9 + 1.2), hz * 0.45,
          0.84 - k * 0.06, dt, 4.4,
          -Math.sin(k * Math.PI) * 0.028
        );
        setSub(k < 0.72 ? "H145 ON FINAL · SEARCHLIGHT LOCKED ON PAD" : "TOUCHDOWN CONFIRMED · STANDING BY");
      }
      // ── Act 3 (10.6–17.2s): 4 Friends Exit & Smooth Character Intro Cards (facing camera!)
      else if (elapsed < 17.2) {
        if (lastAct !== "squad") { lastAct = "squad"; setActBadge("squad"); setStage("exterior-wide"); }
        tickLighting("exterior-squad", dt);
        heli.root.position.set(0, ROOF_Y + 1.56, 0);
        heli.root.rotation.set(0, 0.5, 0);
        updateHeliFX(true, 0, ROOF_Y + 1.56, 0, hatchZ);
        setHelicopterSound(true, 0.22);

        const subT = elapsed - 10.6;
        const memberIdx = Math.min(3, Math.floor(subT / 1.65));
        const gatherOffsets = [[0.0, 2.2], [-1.75, 2.65], [1.75, 2.65], [-3.25, 3.25]];
        TEAM_MEMBERS.forEach((m, i) => {
          const rig = teamRigs[m.id];
          const appear = subT - i * 0.45;
          if (appear > 0) {
            rig.root.setEnabled(true);
            const walkK = smooth(appear / 1.35);
            const tx = gatherOffsets[i][0];
            const tz = -1.5 + (hatchZ + gatherOffsets[i][1] + 1.5) * walkK;
            rig.root.position.set(tx * walkK, ROOF_Y + 1.56, tz);
            rig.root.rotation.y = 0; // PRESERVED: faces camera in Act 3!
            rig.animate(dt, walkK < 0.99 ? "walk" : "idle", walkK < 0.99 ? 3.8 : 0);
          }
        });

        const activeM = TEAM_MEMBERS[memberIdx];
        if (!shownCards.has(activeM.id)) {
          shownCards.add(activeM.id);
          showCharCard(activeM);
        }
        const focus = teamRigs[activeM.id].root.position;
        const orbitSide = (memberIdx % 2 === 0 ? 1 : -1) * 3.6;
        const pan = Math.sin(subT * 0.65) * 0.65;
        const cGoalX = focus.x + orbitSide + pan;
        const cGoalZ = focus.z - 5.2;
        // Turn every visible squad member cleanly so their VISOR faces straight toward the camera!
        TEAM_MEMBERS.forEach((m, i) => {
          if (subT - i * 0.45 > 0) {
            const rig = teamRigs[m.id];
            rig.root.rotation.y = Math.atan2(cGoalX - rig.root.position.x, cGoalZ - rig.root.position.z);
          }
        });
        setCameraGoal(
          cGoalX, ROOF_Y + 3.65, cGoalZ,
          focus.x, ROOF_Y + 2.35, focus.z,
          0.73, dt, 4.0,
          orbitSide > 0 ? 0.016 : -0.016
        );
        setSub(`SQUAD DEPLOYED · ${activeM.callsign} (${activeM.name.toUpperCase()})`);
      }
      // ── Act 4 (17.2–21.4s): Unobstructed Rooftop Jali Unbolt + Area Softbox Fill
      else if (elapsed < 21.4) {
        if (lastAct !== "jali") {
          lastAct = "jali";
          hideCharCard();
          setHelicopterSound(false);
          setActBadge("jali");
          setStage("rooftop-breach");
          if (fxRig?.hatchArea) fxRig.hatchArea.intensity = 0.85;
        }
        tickLighting("rooftop-breach", dt);
        if (!jaliSfxPlayed) { jaliSfxPlayed = true; playMetalJaliSFX(); }

        const u = clamp01((elapsed - 17.2) / 3.9);
        if (breachPack) {
          _tmpRestPos.set(3.15, hatchY + 0.36, hatchZ + 0.62);
          if (u < 0.36) {
            const bk = smooth(u / 0.36);
            breachPack.jaliBolts.forEach((b, idx) => {
              const lag = clamp01((bk - idx * 0.14) / 0.56);
              b.rotation.y = lag * Math.PI * 6;
              b.position.y = (b._baseY ?? 0.06) + lag * 0.30;
              b.isVisible = lag < 0.94;
              if (lag >= 0.94 && idx > lastBoltIdx) { lastBoltIdx = idx; shakeMag = Math.max(shakeMag, 0.12); audioMod.playBoltClink?.(); }
            });
          } else if (u < 0.70) {
            const hk = easeOutCubic((u - 0.36) / 0.34);
            breachPack.jaliBolts.forEach((b) => { b.isVisible = false; });
            breachPack.jaliPivot.rotation.z = -hk * (Math.PI * 0.54);
          } else {
            const lk = smooth((u - 0.70) / 0.30);
            B.Vector3.LerpToRef(breachPack.jaliHome, _tmpRestPos, lk, breachPack.jaliPivot.position);
            breachPack.jaliPivot.rotation.z = -Math.PI * 0.54 + lk * 0.26;
          }
        }
        teamRigs.aria.root.position.set(0, ROOF_Y + 1.56, hatchZ + 1.9);
        const jCamX = -5.0 + u * 2.1, jCamZ = hatchZ - 4.7;
        teamRigs.aria.root.rotation.y = Math.atan2(jCamX - 0, jCamZ - (hatchZ + 1.9));
        teamRigs.aria.animate(dt, "interact", 0);
        setCameraGoal(
          jCamX, hatchY + 3.05, jCamZ,
          0.65, hatchY + 0.42, hatchZ + 0.15,
          0.76 - u * 0.03, dt, 4.6,
          0.012
        );
        setSub("STEP 1 / 3 · UNBOLTING & REMOVING ROOF JALI...");
      }
      // ── Act 5 (21.4–25.4s): Single Braided Rope ("Rassi") Unspools Down Curved Facade
      else if (elapsed < 25.4) {
        if (lastAct !== "rope") { lastAct = "rope"; setActBadge("rope"); setStage("rooftop-breach"); }
        tickLighting("rooftop-breach", dt);
        if (!ropeSfxPlayed) { ropeSfxPlayed = true; playRopeInstallSFX(); }

        const u = smoother((elapsed - 21.4) / 3.7);
        if (breachPack) {
          breachPack.ropeRoot.setEnabled(true);
          const count = breachPack.ropeSegments.length;
          const revealed = u * count;
          breachPack.ropeSegments.forEach((s, i) => {
            const local = clamp01(revealed - i);
            const vis = local > 0.02;
            s.mesh.isVisible = vis;
            if (s.extraMeshes) s.extraMeshes.forEach((em) => { em.isVisible = vis; });
            s.node.scaling.y = Math.max(0.01, local);
            s.node.rotation.z = Math.sin(elapsed * 2.4 - i * 0.22) * 0.026 * u;
          });
        }
        teamRigs.aria.root.rotation.y = Math.atan2(5.8 - teamRigs.aria.root.position.x, (hatchZ - 8.4) - teamRigs.aria.root.position.z);
        teamRigs.aria.animate(dt, "interact", 0);
        setCameraGoal(
          5.8, hatchY + 1.9 - u * 4.4, hatchZ - 8.4,
          0, hatchY - u * 4.8, hatchZ - 0.5,
          0.83, dt, 4.0
        );
        setSub("STEP 2 / 3 · SECURING BRAIDED ROPE (RASSI) TO ANCHOR BAR...");
      }
      // ── Act 6 (25.4–31.5s): Sequential Single-Rope Rappel Straight Into Pre-Staged Floor 04!
      else if (elapsed < INTRO_DURATION) {
        if (lastAct !== "drop") {
          lastAct = "drop";
          setActBadge("drop");
          setStage("rope-drop");
          if (fxRig?.hatchArea) fxRig.hatchArea.intensity = 0;
          uiHooks?.onRadio?.("devon", "Taking the service lift down to the south SUV — ping when you clear Floor 01!");
        }
        tickLighting("rope-drop", dt);
        climbSfxTimer += dt;
        if (climbSfxTimer > 0.65) { climbSfxTimer = 0; playRopeClimbSFX(); audioMod.playRopeSlide?.(0.55); }
        const k = smoother((elapsed - 25.4) / 5.7);
        const targetFloorY = 4 * FLOOR_H + 0.15;
        const dropIds = ["aria", "marcus", "elena"];

        if (breachPack) {
          breachPack.ropeRoot.setEnabled(true);
          breachPack.ropeSegments.forEach((s, i) => {
            s.mesh.isVisible = true;
            if (s.extraMeshes) s.extraMeshes.forEach((em) => { em.isVisible = true; });
            s.node.scaling.y = 1;
            s.node.rotation.z = Math.sin(elapsed * 2.8 - i * 0.25) * 0.04;
          });
        }
        dropIds.forEach((id, i) => {
          const rig = teamRigs[id];
          rig.root.setEnabled(true);
          const stagger = clamp01((k - i * 0.16) / 0.68);
          const dropY = (ROOF_Y + 1.45) * (1 - stagger) + targetFloorY * stagger;
          rig.root.position.set(0, dropY, hatchZ - 0.85);
          rig.root.rotation.y = Math.PI;
          rig.animate(dt, "rappel", 0);
        });
        teamRigs.devon.animate(dt, "idle", 0);

        const leadY = (ROOF_Y + 1.45) * (1 - k) + targetFloorY * k;
        const dCamX = 8.8 - k * 2.2, dCamZ = hatchZ - 11.4;
        dropIds.forEach((id) => {
          teamRigs[id].root.rotation.y = Math.atan2(dCamX - teamRigs[id].root.position.x, dCamZ - teamRigs[id].root.position.z);
        });
        setCameraGoal(
          dCamX, leadY + 2.6, dCamZ,
          0, leadY + 0.50, hatchZ - 0.4,
          0.88 + Math.sin(k * Math.PI) * 0.08, dt, 4.2,
          -0.025 * (1 - k * 0.5)
        );
        setSub("STEP 3 / 3 · RAPPELLING INTO FLOOR 04 (SECURITY VAULT)...");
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
