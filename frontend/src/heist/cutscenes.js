// Cinematic Cutscene Engine (Babylon.js)
// Sequence 1 (Intro): Helicopter night arrival -> Rooftop helipad landing -> 4 Team Members exit with intro cards
// Sequence 2 (HQ Showcase): Wide aerial -> Side -> Rooftop -> Circular orbit -> Entrance plaza -> Mission 01 fade-in
// Sequence 3 (Escape Outro): Team boards Devon's black SUV -> Headlights roar -> Drive off into city -> Mission Completed

import { ROOF_Y, SHELL_R, TEAM_MEMBERS, EXTRACTION_SUV_POS } from "./constants.js";
import { setHelicopterSound, playVehicleEscape, playElevatorChime } from "./audio.js";

const B = window.BABYLON;

const smooth = (t) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

export function createCutsceneController(scene, camera, heli, suv, teamRigs, uiHooks) {
  let active = null; // intro | escapeOutro
  let elapsed = 0;
  let shownCards = new Set();
  let vehicleSfxPlayed = false;

  const overlay = document.getElementById("cutscene-overlay");
  const card = document.getElementById("char-intro-card");
  const cardCallsign = document.getElementById("cic-callsign");
  const cardName = document.getElementById("cic-name");
  const cardRole = document.getElementById("cic-role");
  const cardBio = document.getElementById("cic-bio");
  const subTitle = document.getElementById("cutscene-subtitle");
  const titleFlash = document.getElementById("mission-title-flash");
  const elevOverlay = document.getElementById("elevator-transition");
  const elevText = document.getElementById("elevator-trans-label");

  function showCharCard(member) {
    if (!card || !member) return;
    card.style.borderLeftColor = member.accent;
    cardCallsign.textContent = member.callsign;
    cardCallsign.style.color = member.accent;
    cardName.textContent = member.name;
    cardRole.textContent = member.role;
    cardBio.textContent = member.bio;
    card.classList.remove("hidden");
  }

  function hideCharCard() {
    card?.classList.add("hidden");
  }

  function startIntro(onComplete) {
    active = { type: "intro", onComplete };
    elapsed = 0;
    shownCards.clear();
    overlay.classList.remove("hidden");
    hideCharCard();

    // Place helicopter approaching from distant North-West skyline
    heli.root.setEnabled(true);
    heli.root.position.set(-54, ROOF_Y + 32, 48);
    heli.root.rotation.set(0.18, 2.35, 0);

    // Hide team until landing sequence opens
    Object.values(teamRigs).forEach((r) => {
      r.root.setEnabled(false);
      r.root.position.set(0, ROOF_Y + 1.54, 0);
    });

    setHelicopterSound(true, 0.35);
    subTitle.textContent = "SECTOR 01 · NIGHTFALL OVER BLACKVAULT APEX HQ";
  }

  function startEscapeOutro(onComplete) {
    active = { type: "escapeOutro", onComplete };
    elapsed = 0;
    vehicleSfxPlayed = false;
    overlay.classList.remove("hidden");
    hideCharCard();

    // Place SUV facing south (-Z) ready for peel-out
    suv.root.position.set(EXTRACTION_SUV_POS.x, 0, EXTRACTION_SUV_POS.z);
    suv.root.rotation.y = 0;
    suv.marker.setEnabled(false);

    // Show team rushing south from lobby entrance toward waiting SUV
    ["aria", "marcus", "elena"].forEach((id, i) => {
      const r = teamRigs[id];
      r.root.setEnabled(true);
      r.root.position.set((i - 1) * 1.4, 0.08, -28 - i * 1.1);
      r.root.rotation.y = Math.PI;
    });
    teamRigs.devon.root.setEnabled(true);
    teamRigs.devon.root.position.set(1.9, 0.08, EXTRACTION_SUV_POS.z + 0.5);
    teamRigs.devon.root.rotation.y = 0;

    subTitle.textContent = "EXFIL-4: GET IN! WE'RE LEAVING NOW!";
    uiHooks?.onRadio?.("devon", "Engine's hot! Everybody inside — floor it!");
  }

  function skip() {
    if (!active) return;
    const cb = active.onComplete;
    const t = active.type;
    active = null;
    setHelicopterSound(false);
    overlay.classList.add("hidden");
    hideCharCard();
    if (t === "intro") {
      heli.root.position.set(0, ROOF_Y + 1.58, 0);
      heli.root.rotation.set(0, 0.5, 0);
      Object.values(teamRigs).forEach((r) => r.root.setEnabled(false));
      showMissionBanner();
    }
    cb?.();
  }

  function showMissionBanner(text = "MISSION 01: OPERATION DATA EXTRACTION") {
    if (!titleFlash) return;
    titleFlash.textContent = text;
    titleFlash.classList.remove("hidden");
    titleFlash.classList.add("show");
    setTimeout(() => {
      titleFlash.classList.remove("show");
      setTimeout(() => titleFlash.classList.add("hidden"), 450);
    }, 2800);
  }

  function playElevatorTransition(toLabel, onMid) {
    playElevatorChime();
    if (!elevOverlay) { onMid?.(); return; }
    elevText.textContent = toLabel;
    elevOverlay.classList.remove("hidden");
    setTimeout(() => onMid?.(), 520);
    setTimeout(() => elevOverlay.classList.add("hidden"), 1180);
  }

  function update(dt) {
    if (!active) return false;
    elapsed += dt;

    if (active.type === "intro") {
      // Total ~21 seconds — brisk, cinematic, skippable anytime with Space/Esc
      heli.spin(dt, elapsed < 7.0 ? 1.0 : Math.max(0.32, 1.0 - (elapsed - 7.0) * 0.14));

      // Phase 1 (0–5.8s): Helicopter approaches through night skyline & lands on rooftop helipad
      if (elapsed < 5.8) {
        const k = smooth(elapsed / 5.8);
        const hx = -54 * (1 - k);
        const hy = (ROOF_Y + 32) * (1 - k) + (ROOF_Y + 1.56) * k + Math.sin(elapsed * 2.1) * 0.25 * (1 - k);
        const hz = 48 * (1 - k);
        heli.root.position.set(hx, hy, hz);
        heli.root.rotation.set(0.16 * (1 - k), 2.35 - 1.85 * k, Math.sin(elapsed * 1.4) * 0.04 * (1 - k));
        setHelicopterSound(true, 0.35 + k * 0.55);

        camera.position.set(22 - k * 8, ROOF_Y + 16 - k * 6, -34 + k * 14);
        camera.setTarget(new B.Vector3(hx * 0.55, hy + 1.2, hz * 0.55));
        subTitle.textContent = elapsed < 2.8 ? "BLACKVAULT APEX HEADQUARTERS · 02:14 HRS" : "TEAM SPECTRE APPROACHING ROOFTOP HELIPAD";
      }
      // Phase 2 (5.8–12.6s): 4 Team Members exit helicopter & get lower-third character cards
      else if (elapsed < 12.6) {
        heli.root.position.set(0, ROOF_Y + 1.56, 0);
        heli.root.rotation.set(0, 0.5, 0);
        setHelicopterSound(true, 0.42);
        const subT = elapsed - 5.8;
        const memberIdx = Math.min(3, Math.floor(subT / 1.7));

        TEAM_MEMBERS.forEach((m, i) => {
          const rig = teamRigs[m.id];
          const appear = subT - i * 1.05;
          if (appear > 0) {
            rig.root.setEnabled(true);
            const walkK = Math.min(1, appear / 1.2);
            const tx = -4.2 + i * 2.6;
            const tz = -5.6 - (i % 2) * 0.8;
            rig.root.position.set(tx * walkK, ROOF_Y + 1.56, -1.2 + tz * walkK);
            rig.root.rotation.y = Math.PI;
            rig.animate(dt, walkK < 1 ? "walk" : "idle", walkK < 1 ? 3.2 : 0);
          }
        });

        const activeM = TEAM_MEMBERS[memberIdx];
        if (!shownCards.has(activeM.id)) {
          shownCards.add(activeM.id);
          showCharCard(activeM);
        }

        const focusRig = teamRigs[activeM.id].root.position;
        camera.position.set(focusRig.x + 2.4, ROOF_Y + 3.4, focusRig.z - 5.4);
        camera.setTarget(new B.Vector3(focusRig.x, ROOF_Y + 2.6, focusRig.z));
        subTitle.textContent = "INFILTRATION SQUAD ON ROOFTOP · BREACH AUTHORIZED";
      }
      // Phase 3 (12.6–21.0s): Sweeping Circular HQ Exterior Aerial Showcase
      else if (elapsed < 21.0) {
        hideCharCard();
        setHelicopterSound(false);
        const k = (elapsed - 12.6) / 8.4; // 0 -> 1
        // Full dramatic orbit showing side, rooftop, circular fins, & south main entrance plaza
        const angle = -Math.PI * 0.5 + k * Math.PI * 2.0;
        const radius = 56 - Math.sin(k * Math.PI) * 6;
        const camY = 38 - smooth(k) * 28;
        camera.position.set(Math.cos(angle) * radius, camY, Math.sin(angle) * radius);
        camera.setTarget(new B.Vector3(0, 14 - smooth(k) * 5, 0));

        if (k < 0.25) subTitle.textContent = "CIRCULAR HQ · 4 SECURED FLOORS · 15 DATA NODES";
        else if (k < 0.55) subTitle.textContent = "AVOID PATROLLING GUARDS · USE SHADOWS & COVER";
        else if (k < 0.82) subTitle.textContent = "BYPASS ELEVATOR LOCKS WITH REAL PYTHON & ML";
        else subTitle.textContent = "SOUTH PLAZA · EXTRACTION POINT ARMED";
      } else {
        skip();
        return false;
      }
      return true;
    }

    if (active.type === "escapeOutro") {
      // Phase 1 (0–3.2s): Team sprints to Devon's SUV & boards
      if (elapsed < 3.2) {
        const k = smooth(elapsed / 3.0);
        ["aria", "marcus", "elena"].forEach((id, i) => {
          const r = teamRigs[id];
          const sx = (i - 1) * 1.4;
          const sz = -28 - i * 1.1;
          const tz = EXTRACTION_SUV_POS.z + 0.8;
          r.root.position.set(sx * (1 - k * 0.7), 0.08, sz + (tz - sz) * k);
          r.root.rotation.y = Math.PI;
          r.animate(dt, "run", 7.4);
          if (k > 0.92) r.root.setEnabled(false);
        });
        if (k > 0.88) teamRigs.devon.root.setEnabled(false);

        camera.position.set(11.5, 4.2, EXTRACTION_SUV_POS.z + 8.5);
        camera.setTarget(new B.Vector3(0, 1.5, EXTRACTION_SUV_POS.z + 2));
        subTitle.textContent = "TEAM SPECTRE BOARDING EXTRACTION VEHICLE";
      }
      // Phase 2 (3.2–7.6s): Armored SUV rockets south down lit city avenue into night skyline!
      else if (elapsed < 7.6) {
        if (!vehicleSfxPlayed) {
          vehicleSfxPlayed = true;
          playVehicleEscape();
        }
        const driveT = elapsed - 3.2;
        const accel = driveT * driveT * 6.8 + driveT * 4.5;
        const z = EXTRACTION_SUV_POS.z - accel;
        suv.root.position.set(0, 0, z);
        suv.roll(dt, 6 + driveT * 10);

        camera.position.set(8.5, 6.5 + driveT * 4.2, EXTRACTION_SUV_POS.z + 12);
        camera.setTarget(new B.Vector3(0, 1.8, Math.min(z, EXTRACTION_SUV_POS.z - 6)));
        subTitle.textContent = "OPERATION SUCCESSFUL · DISAPPEARING INTO THE SKYLINE";
      } else {
        const cb = active.onComplete;
        active = null;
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
    skip,
    update,
    isActive: () => Boolean(active),
  };
}