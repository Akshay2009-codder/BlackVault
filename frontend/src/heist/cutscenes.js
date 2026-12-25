// Cinematic Cutscene Engine — Round HQ Rooftop Helicopter Landing ->
// Remove Metal ROOF JALI First -> Install ONE Braided Rope ("Rassi") ->
// All 4 Friends Descend Sequentially Down That Single Rope Straight Into Floor 04!
// NO post-landing orbit shot!

import { ROOF_Y, FLOOR_H, SHELL_R, TEAM_MEMBERS, EXTRACTION_SUV_POS } from "./constants.js";
import { setHelicopterSound, playVehicleEscape, playElevatorChime } from "./audio.js";
import { playMetalJaliSFX, playRopeInstallSFX, playRopeClimbSFX } from "../ambient.js";

const B = window.BABYLON;

const smooth = (t) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

const easeOutCubic = (t) => {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
};

export function createCutsceneController(scene, camera, heli, suv, teamRigs, uiHooks, breachPack = null) {
  let active = null; // intro | escapeOutro
  let elapsed = 0;
  let shownCards = new Set();
  let vehicleSfxPlayed = false;
  let jaliSfxPlayed = false;
  let ropeSfxPlayed = false;
  let climbSfxTimer = 0;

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
  const breachBadge = document.getElementById("cine-breach-strip");

  function setBreachBadge(step) {
    if (!breachBadge) return;
    if (!step) { breachBadge.classList.add("hidden"); return; }
    breachBadge.classList.remove("hidden");
    const j = document.getElementById("cb-jali");
    const r = document.getElementById("cb-rope");
    const d = document.getElementById("cb-drop");
    if (j) j.className = `hb-step ${step === "jali" ? "active" : "done"}`;
    if (r) r.className = `hb-step ${step === "rope" ? "active" : (step === "drop" ? "done" : "")}`;
    if (d) d.className = `hb-step ${step === "drop" ? "active" : ""}`;
  }

  function showCharCard(member) {
    if (!card || !member) return;
    card.style.borderLeftColor = member.accent;
    cardCallsign.textContent = `[ ${member.callsign} ]`;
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
    jaliSfxPlayed = false;
    ropeSfxPlayed = false;
    climbSfxTimer = 0;
    breachPack?.reset?.();
    overlay.classList.remove("hidden");
    hideCharCard();
    setBreachBadge("jali");

    heli.root.setEnabled(true);
    heli.root.position.set(-56, ROOF_Y + 30, 50);
    heli.root.rotation.set(0.16, 2.35, 0);

    Object.values(teamRigs).forEach((r) => {
      r.root.setEnabled(false);
      r.root.position.set(0, ROOF_Y + 1.56, 0);
    });

    setHelicopterSound(true, 0.35);
    subTitle.textContent = "BLACKVAULT ROUND HQ · HELICOPTER APPROACH";
  }

  function startEscapeOutro(onComplete) {
    active = { type: "escapeOutro", onComplete };
    elapsed = 0;
    vehicleSfxPlayed = false;
    overlay.classList.remove("hidden");
    hideCharCard();
    setBreachBadge(null);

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

    subTitle.textContent = "ROHAN (EXFIL-4): GET IN! HEADING OUT NOW!";
    uiHooks?.onRadio?.("devon", "Engine's running — everyone inside, let's roll!");
  }

  function skip() {
    if (!active) return;
    const cb = active.onComplete;
    const t = active.type;
    active = null;
    setHelicopterSound(false);
    setBreachBadge(null);
    overlay.classList.add("hidden");
    hideCharCard();
    if (t === "intro") {
      heli.root.position.set(0, ROOF_Y + 1.56, 0);
      heli.root.rotation.set(0, 0.5, 0);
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
    }, 2600);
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
      const hatchZ = breachPack ? breachPack.hatchZ : -SHELL_R + 0.15;
      const hatchY = breachPack ? breachPack.hatchY : ROOF_Y + 1.42;

      heli.spin(dt, elapsed < 4.8 ? 1.0 : Math.max(0.26, 1.0 - (elapsed - 4.8) * 0.16));

      // Phase 1 (0–4.6s): Realistic helicopter lands smoothly on circular rooftop helipad
      if (elapsed < 4.6) {
        const k = smooth(elapsed / 4.6);
        const hx = -56 * (1 - k);
        const hy = (ROOF_Y + 30) * (1 - k) + (ROOF_Y + 1.56) * k + Math.sin(elapsed * 2.1) * 0.2 * (1 - k);
        const hz = 50 * (1 - k);
        heli.root.position.set(hx, hy, hz);
        heli.root.rotation.set(0.14 * (1 - k), 2.35 - 1.85 * k, Math.sin(elapsed * 1.4) * 0.03 * (1 - k));
        setHelicopterSound(true, 0.35 + k * 0.45);

        camera.position.set(22 - k * 8, ROOF_Y + 14 - k * 5, -36 + k * 14);
        camera.setTarget(new B.Vector3(hx * 0.5, hy + 1.2, hz * 0.5));
        subTitle.textContent = elapsed < 2.2 ? "BLACKVAULT ROUND HQ · 10:42 HRS" : "LANDING ON ROOFTOP HELIPAD";
      }
      // Phase 2 (4.6–8.8s): 4 Indian friends exit heli & gather around the south Roof Jali hatch
      else if (elapsed < 8.8) {
        heli.root.position.set(0, ROOF_Y + 1.56, 0);
        heli.root.rotation.set(0, 0.5, 0);
        setHelicopterSound(true, 0.25);
        const subT = elapsed - 4.6;
        const memberIdx = Math.min(3, Math.floor(subT / 1.05));

        const gatherOffsets = [
          [0.0, 2.2], [-1.7, 2.6], [1.7, 2.6], [-3.2, 3.2],
        ];
        TEAM_MEMBERS.forEach((m, i) => {
          const rig = teamRigs[m.id];
          const appear = subT - i * 0.45;
          if (appear > 0) {
            rig.root.setEnabled(true);
            const walkK = Math.min(1, appear / 1.25);
            const tx = gatherOffsets[i][0];
            const tz = -1.5 + (hatchZ + gatherOffsets[i][1] + 1.5) * walkK;
            rig.root.position.set(tx * walkK, ROOF_Y + 1.56, tz);
            rig.root.rotation.y = Math.PI;
            rig.animate(dt, walkK < 1 ? "walk" : "idle", walkK < 1 ? 3.8 : 0);
          }
        });

        const activeM = TEAM_MEMBERS[memberIdx];
        if (!shownCards.has(activeM.id)) {
          shownCards.add(activeM.id);
          showCharCard(activeM);
        }
        const focus = teamRigs[activeM.id].root.position;
        camera.position.set(focus.x + 3.2, ROOF_Y + 4.1, focus.z - 5.4);
        camera.setTarget(new B.Vector3(focus.x, ROOF_Y + 2.3, focus.z));
        subTitle.textContent = "SQUAD ASSEMBLING AT ROOFTOP JALI HATCH";
      }
      // Phase 3 (8.8–12.4s): Remove bolted steel ROOF JALI FIRST (bolts unscrew -> hinge -> slide aside!)
      else if (elapsed < 12.4) {
        hideCharCard();
        setHelicopterSound(false);
        setBreachBadge("jali");
        if (!jaliSfxPlayed) {
          jaliSfxPlayed = true;
          playMetalJaliSFX();
        }
        const u = Math.min(1, (elapsed - 8.8) / 3.4);
        if (breachPack) {
          const restPos = new B.Vector3(3.1, hatchY + 0.36, hatchZ + 0.6);
          if (u < 0.34) {
            const bk = smooth(u / 0.34);
            breachPack.jaliBolts.forEach((b, idx) => {
              const lag = Math.max(0, Math.min(1, (bk - idx * 0.14) / 0.56));
              b.rotation.y = lag * Math.PI * 6;
              b.position.y = (b._baseY ?? 0.06) + lag * 0.28;
              b.isVisible = lag < 0.94;
            });
          } else if (u < 0.68) {
            const hk = easeOutCubic((u - 0.34) / 0.34);
            breachPack.jaliBolts.forEach((b) => { b.isVisible = false; });
            breachPack.jaliPivot.rotation.z = -hk * (Math.PI * 0.54);
          } else {
            const lk = smooth((u - 0.68) / 0.32);
            B.Vector3.LerpToRef(breachPack.jaliHome, restPos, lk, breachPack.jaliPivot.position);
            breachPack.jaliPivot.rotation.z = -Math.PI * 0.54 + lk * 0.26;
          }
        }
        teamRigs.aria.root.position.set(0, ROOF_Y + 1.56, hatchZ + 1.9);
        teamRigs.aria.animate(dt, "interact", 0);
        camera.position.set(-4.8, hatchY + 2.9, hatchZ - 4.6);
        camera.setTarget(new B.Vector3(0.7, hatchY + 0.4, hatchZ));
        subTitle.textContent = "STEP 1 / 3 · UNBOLTING & REMOVING ROOF JALI FIRST...";
      }
      // Phase 4 (12.4–15.4s): Hook & unspool ONE single braided rope ("rassi") down the round building!
      else if (elapsed < 15.4) {
        setBreachBadge("rope");
        if (!ropeSfxPlayed) {
          ropeSfxPlayed = true;
          playRopeInstallSFX();
        }
        const u = Math.min(1, (elapsed - 12.4) / 2.8);
        if (breachPack) {
          breachPack.ropeRoot.setEnabled(true);
          const count = breachPack.ropeSegments.length;
          const revealed = u * count;
          breachPack.ropeSegments.forEach((s, i) => {
            const local = Math.max(0, Math.min(1, revealed - i));
            const vis = local > 0.02;
            s.mesh.isVisible = vis;
            if (s.extraMeshes) s.extraMeshes.forEach((em) => { em.isVisible = vis; });
            s.node.scaling.y = Math.max(0.01, local);
            s.node.rotation.z = Math.sin(elapsed * 2.4 - i * 0.22) * 0.028 * u;
          });
        }
        teamRigs.aria.animate(dt, "interact", 0);
        camera.position.set(5.4, hatchY + 1.8 - u * 3.8, hatchZ - 7.8);
        camera.setTarget(new B.Vector3(0, hatchY - u * 4.5, hatchZ - 0.5));
        subTitle.textContent = "STEP 2 / 3 · SECURING ONE ROPE (RASSI) TO ANCHOR BAR...";
      }
      // Phase 5 (15.4–19.8s): Sequential single-rope descent straight down onto TOP FLOOR (Floor 04)!
      else if (elapsed < 19.8) {
        setBreachBadge("drop");
        climbSfxTimer += dt;
        if (climbSfxTimer > 0.65) { climbSfxTimer = 0; playRopeClimbSFX(); }
        const k = smooth((elapsed - 15.4) / 4.2);
        const targetFloorY = 4 * FLOOR_H + 0.15;
        const dropIds = ["aria", "marcus", "elena"];

        if (breachPack) {
          breachPack.ropeSegments.forEach((s, i) => {
            s.mesh.isVisible = true;
            if (s.extraMeshes) s.extraMeshes.forEach((em) => { em.isVisible = true; });
            s.node.scaling.y = 1;
            s.node.rotation.z = Math.sin(elapsed * 2.8 - i * 0.25) * 0.042;
          });
        }
        dropIds.forEach((id, i) => {
          const rig = teamRigs[id];
          rig.root.setEnabled(true);
          const stagger = Math.max(0, Math.min(1, (k - i * 0.16) / 0.68));
          const dropY = (ROOF_Y + 1.45) * (1 - stagger) + targetFloorY * stagger;
          rig.root.position.set(0, dropY, hatchZ - 0.65);
          rig.root.rotation.y = 0;
          rig.animate(dt, "rappel", 0);
        });
        // Rohan stays on roof/ground exfil duty — descends later to grab the SUV!
        teamRigs.devon.animate(dt, "idle", 0);

        const leadY = (ROOF_Y + 1.45) * (1 - k) + targetFloorY * k;
        camera.position.set(8.2, leadY + 2.2, hatchZ - 10.6);
        camera.setTarget(new B.Vector3(0, leadY + 0.6, hatchZ - 0.4));
        subTitle.textContent = "STEP 3 / 3 · DESCENDING ONE ROPE INTO FLOOR 04 (TOP FLOOR)...";
      } else {
        skip();
        return false;
      }
      return true;
    }

    if (active.type === "escapeOutro") {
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
        subTitle.textContent = "TEAM SPECTRE BOARDING EXTRACTION SUV";
      } else if (elapsed < 7.6) {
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
        subTitle.textContent = "OPERATION SUCCESSFUL · ESCAPING INTO THE CITY";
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
