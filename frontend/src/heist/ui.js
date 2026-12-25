// Game UI Manager: Main Menu, Minimal Tactical HUD, Radar Minimap Canvas,
// Team Radio Comms (+ optional speechSynthesis), Pause, Settings, Fail & Victory Screens.

import { FLOOR_DEFS, TEAM_MEMBERS, OUTER_R, CORE_R } from "./constants.js";
import { loadSaveData } from "./state.js";

function fmtDuration(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function createUIController(callbacks) {
  const mainMenu = document.getElementById("main-menu");
  const continueBtn = document.getElementById("btn-continue");
  const hud = document.getElementById("heist-hud");
  const pauseMenu = document.getElementById("pause-menu");
  const settingsModal = document.getElementById("settings-modal");
  const failModal = document.getElementById("mission-failed-modal");
  const victoryModal = document.getElementById("mission-complete-modal");
  const alertVignette = document.getElementById("alert-vignette");

  // HUD readouts
  const hudFloor = document.getElementById("hud-floor");
  const hudYou = document.getElementById("hud-you");
  const hudFloorName = document.getElementById("hud-floor-name");
  const hudData = document.getElementById("hud-data");
  const hudSecurity = document.getElementById("hud-security");
  const hudObjective = document.getElementById("hud-objective");
  const hudStance = document.getElementById("hud-stance");
  const hudHealthBar = document.getElementById("hud-health-bar");
  const hudDetectWrap = document.getElementById("hud-detect-wrap");
  const hudDetectFill = document.getElementById("hud-detect-fill");
  const promptEl = document.getElementById("interact-prompt");

  // Radio comms toast
  const radioToast = document.getElementById("radio-toast");
  const radioSender = document.getElementById("radio-sender");
  const radioText = document.getElementById("radio-text");
  let radioTimer = null;

  // Minimap radar canvas
  const radarCanvas = document.getElementById("radar-canvas");
  const radarCtx = radarCanvas ? radarCanvas.getContext("2d") : null;

  // Settings inputs
  const volSlider = document.getElementById("set-volume");
  const musicChk = document.getElementById("set-music");
  const voiceChk = document.getElementById("set-voice");
  const sensSlider = document.getElementById("set-sens");
  const qualSel = document.getElementById("set-quality");

  function refreshContinueButton() {
    const save = loadSaveData();
    if (continueBtn) {
      if (save && (save.collectedIds?.length > 0 || save.currentFloor > 1)) {
        continueBtn.classList.remove("hidden");
        continueBtn.textContent = `Continue · Floor ${String(save.currentFloor).padStart(2, "0")}`;
      } else {
        continueBtn.classList.add("hidden");
      }
    }
  }

  function showRadio(memberId, message, voiceEnabled = true) {
    const m = TEAM_MEMBERS.find((t) => t.id === memberId) || TEAM_MEMBERS[1];
    radioToast.style.borderLeftColor = m.accent;
    radioSender.textContent = `${m.callsign} · ${m.name}`;
    radioSender.style.color = m.accent;
    radioText.textContent = message;
    radioToast.classList.remove("hidden");
    clearTimeout(radioTimer);
    radioTimer = setTimeout(() => radioToast.classList.add("hidden"), 4800);

    if (voiceEnabled && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(message);
        u.rate = 1.04;
        u.pitch = m.id === "elena" ? 1.15 : m.id === "aria" ? 1.18 : 0.92;
        u.volume = 0.6;
        window.speechSynthesis.speak(u);
      } catch {}
    }
  }

  function updateHUD(state, floorObj, playerPos, playerYaw, guards = [], roomLabel = "", fps = 0) {
    const def = FLOOR_DEFS[state.currentFloor];
    hudFloor.textContent = def.code;
    hudFloorName.textContent = roomLabel ? `${def.name} · ${roomLabel}` : def.name;
    const radarFloorEl = document.getElementById("radar-floor");
    if (radarFloorEl) radarFloorEl.textContent = state.currentFloor === 0 ? "G" : `${state.currentFloor}F`;
    const fpsEl = document.getElementById("hud-fps");
    if (fpsEl && fps > 0) fpsEl.textContent = `${Math.round(fps)} FPS`;
    const secDot = document.getElementById("hud-sec-dot");
    if (secDot) {
      secDot.className = `live-dot ${state.securityStatus === "ALERT" ? "" : state.securityStatus === "SUSPICIOUS" ? "amber" : "sage"}`;
    }
    // Update Yashraj-style 4F -> 3F -> 2F -> 1F downward progress segments
    document.querySelectorAll("#hud-floor-track .room-seg").forEach((seg) => {
      const sf = Number(seg.getAttribute("data-floor"));
      seg.classList.toggle("active", sf === state.currentFloor);
      seg.classList.toggle("done", state.currentFloor === 0 || (sf > state.currentFloor && state.currentFloor > 0));
    });
    const fTotal = floorObj.dataNodes.length;
    const fDone = floorObj.dataNodes.filter((n) => n.collected).length;
    const youDone = floorObj.dataNodes.filter((n) => state.playerCollectedIds?.has(n.id)).length;
    if (state.mode === "escape") {
      hudData.textContent = `TOTAL: ${state.collectedIds.size}/${state.totalDataTarget}`;
      if (hudYou) hudYou.textContent = "EXFIL";
    } else {
      hudData.textContent = `DATA COLLECTED: ${fDone}/${fTotal}`;
      if (hudYou) {
        hudYou.textContent = youDone >= 1 ? "YOU: 1/1 ✓" : "YOU: 0/1";
        hudYou.className = youDone >= 1 ? "hud-you-pill ok" : "hud-you-pill";
      }
    }

    hudSecurity.textContent = state.securityStatus;
    hudSecurity.className = `hud-sec sec-${state.securityStatus.toLowerCase()}`;

    const floorRemaining = fTotal - fDone;
    if (state.mode === "escape") {
      hudObjective.textContent = "Sprint south with Arjun & Priya to Rohan's white SUV!";
    } else if (youDone < 1 && floorRemaining === 1) {
      hudObjective.textContent = `Grab the last data file yourself to unlock the North Elevator!`;
    } else if (youDone < 1) {
      hudObjective.textContent = `Collect 1 data file yourself (Arjun & Priya grab the other ${floorRemaining - 1}).`;
    } else if (floorRemaining > 0) {
      hudObjective.textContent = `Your file secured! Wait for Arjun & Priya (${floorRemaining} left) or grab it yourself.`;
    } else {
      hudObjective.textContent = `All 4/4 files collected! Head to North Elevator for Python auth.`;
    }

    hudStance.textContent = state.isJumping
      ? "JUMP"
      : state.isHidden
      ? "HIDDEN"
      : state.isCrouching
      ? "CROUCH"
      : state.isRunning
      ? "RUN"
      : "STAND";
    hudStance.className = `hud-stance ${state.isHidden ? "st-hidden" : state.isCrouching ? "st-crouch" : ""}`;

    if (hudHealthBar) hudHealthBar.style.width = `${Math.max(0, Math.min(100, state.health))}%`;

    // Detection meter + red alert screen edge vignette
    if (state.detectionMeter > 3) {
      hudDetectWrap.classList.remove("hidden");
      hudDetectFill.style.width = `${Math.min(100, state.detectionMeter)}%`;
      hudDetectFill.style.background = state.detectionMeter > 75 ? "#EF4444" : "#F59E0B";
    } else {
      hudDetectWrap.classList.add("hidden");
    }

    if (alertVignette) {
      const alpha = state.mode === "escape" ? 0.34 : Math.min(0.45, (state.detectionMeter / 100) * 0.42);
      alertVignette.style.opacity = String(alpha);
    }

    if (state.activePrompt) {
      promptEl.textContent = state.activePrompt;
      promptEl.classList.remove("hidden");
    } else {
      promptEl.classList.add("hidden");
    }

    drawRadar(floorObj, playerPos, playerYaw, guards, state.mode === "escape");
  }

  function drawRadar(floorObj, playerPos, playerYaw, guards, isEscape) {
    if (!radarCtx || !radarCanvas) return;
    const w = radarCanvas.width;
    const h = radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = (w * 0.44) / OUTER_R;

    radarCtx.clearRect(0, 0, w, h);
    radarCtx.save();
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, w * 0.48, 0, Math.PI * 2);
    radarCtx.clip();

    radarCtx.fillStyle = "#0E0E0E";
    radarCtx.fillRect(0, 0, w, h);

    // Subtle concentric grid ring (BlackVault Alert Yellow dial)
    radarCtx.strokeStyle = "rgba(242,237,228,0.10)";
    radarCtx.lineWidth = 1.0;
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, OUTER_R * scale * 0.52, 0, Math.PI * 2);
    radarCtx.stroke();

    // Map world (x, z) -> canvas (dx, dy) with North (+Z) up, South (-Z) down
    const toPx = (wx, wz) => [cx + wx * scale, cy - wz * scale];

    // ROUND corporate building outline (BlackVault Alert Yellow!)
    radarCtx.strokeStyle = isEscape ? "rgba(244,63,94,0.85)" : "rgba(255,212,0,0.75)";
    radarCtx.lineWidth = 1.8;
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, OUTER_R * scale, 0, Math.PI * 2);
    radarCtx.stroke();

    // Faint room suite boundaries on floors 1-4 matching the 4 real enclosed rooms
    if (!isEscape) {
      radarCtx.strokeStyle = "rgba(242,237,228,0.18)";
      radarCtx.lineWidth = 1.0;
      [
        [-17.2, -10.8, -8.2, -1.6],
        [  8.2, -10.8, 17.2, -1.6],
        [-17.2,   5.2, -8.2, 14.4],
        [  8.2,   5.2, 17.2, 14.4],
      ].forEach(([x0, z0, x1, z1]) => {
        const [px, py] = toPx(x0, z1);
        radarCtx.strokeRect(px, py, (x1 - x0) * scale, (z1 - z0) * scale);
      });
    }

    // Round central elevator core
    radarCtx.fillStyle = "#141414";
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, CORE_R * scale, 0, Math.PI * 2);
    radarCtx.fill();
    radarCtx.strokeStyle = "rgba(255,212,0,0.45)";
    radarCtx.lineWidth = 1.0;
    radarCtx.stroke();

    // Cover boxes
    radarCtx.fillStyle = "rgba(100,116,139,0.42)";
    floorObj.coverBoxes.forEach((b) => {
      const [x1, y1] = toPx(b.minX, b.maxZ);
      radarCtx.fillRect(x1, y1, Math.max(2, (b.maxX - b.minX) * scale), Math.max(2, (b.maxZ - b.minZ) * scale));
    });

    // Elevator marker (cyan square or green south exit arrow on escape)
    if (isEscape) {
      const [ex, ey] = toPx(0, -OUTER_R + 1.0);
      radarCtx.fillStyle = "#22C55E";
      radarCtx.fillRect(ex - 5, ey - 4, 10, 8);
    } else {
      const [ex, ey] = toPx(floorObj.elevatorTerminal.x, floorObj.elevatorTerminal.z);
      radarCtx.fillStyle = floorObj.elevatorTerminal.isUnlocked() ? "#22C55E" : "#FFD400";
      radarCtx.fillRect(ex - 4, ey - 4, 8, 8);
    }

    // Remaining confidential data nodes (pulsing gold diamonds)
    floorObj.dataNodes.forEach((n) => {
      if (n.collected) return;
      const [nx, ny] = toPx(n.x, n.z);
      radarCtx.fillStyle = "#F59E0B";
      radarCtx.beginPath();
      radarCtx.arc(nx, ny, 3.8, 0, Math.PI * 2);
      radarCtx.fill();
    });

    // Guard positions + vision wedges
    guards.forEach((g) => {
      const [gx, gy] = toPx(g.x, g.z);
      const coneLen = (g.range || 12) * scale;
      const half = g.halfFovRad || 0.5;
      // Babylon yaw=0 faces +Z (canvas angle -PI/2); yaw increases clockwise
      const ang = -Math.PI / 2 + g.yaw;
      radarCtx.fillStyle =
        g.aiState === "ALERT" || g.aiState === "CHASE"
          ? "rgba(239,68,68,0.42)"
          : g.aiState === "SUSPICIOUS"
          ? "rgba(249,115,22,0.34)"
          : "rgba(245,158,11,0.22)";
      radarCtx.beginPath();
      radarCtx.moveTo(gx, gy);
      radarCtx.arc(gx, gy, coneLen, ang - half, ang + half);
      radarCtx.closePath();
      radarCtx.fill();

      radarCtx.fillStyle = g.aiState === "ALERT" || g.aiState === "CHASE" ? "#EF4444" : "#FBBF24";
      radarCtx.beginPath();
      radarCtx.arc(gx, gy, 3.1, 0, Math.PI * 2);
      radarCtx.fill();
    });

    // Draw cooperative AI teammates (Arjun = cyan dot, Priya = amber dot)
    if (Array.isArray(window.__heistTeammates)) {
      window.__heistTeammates.forEach((tm) => {
        const [tx, ty] = toPx(tm.x, tm.z);
        radarCtx.fillStyle = tm.color;
        radarCtx.beginPath();
        radarCtx.arc(tx, ty, 3.6, 0, Math.PI * 2);
        radarCtx.fill();
      });
    }

    // Player chevron (BlackVault Alert Yellow #FFD400)
    const [px, py] = toPx(playerPos.x, playerPos.z);
    radarCtx.translate(px, py);
    radarCtx.rotate(playerYaw);
    radarCtx.fillStyle = "#FFD400";
    radarCtx.beginPath();
    radarCtx.moveTo(0, -6);
    radarCtx.lineTo(4.5, 5);
    radarCtx.lineTo(0, 2.5);
    radarCtx.lineTo(-4.5, 5);
    radarCtx.closePath();
    radarCtx.fill();

    radarCtx.restore();
  }

  function showMenu() {
    refreshContinueButton();
    mainMenu.classList.remove("hidden");
    hud.classList.add("hidden");
    pauseMenu.classList.add("hidden");
    failModal.classList.add("hidden");
    victoryModal.classList.add("hidden");
    settingsModal.classList.add("hidden");
  }

  function showHUD() {
    mainMenu.classList.add("hidden");
    pauseMenu.classList.add("hidden");
    failModal.classList.add("hidden");
    victoryModal.classList.add("hidden");
    hud.classList.remove("hidden");
  }

  function showPause(on) {
    pauseMenu.classList.toggle("hidden", !on);
  }

  function showFail(reason) {
    hud.classList.add("hidden");
    document.getElementById("fail-reason").textContent = reason || "SECURITY GUARDS CAUGHT YOU!";
    failModal.classList.remove("hidden");
  }

  function showVictory(state) {
    hud.classList.add("hidden");
    document.getElementById("vic-data").textContent = `${state.collectedIds.size} / ${state.totalDataTarget}`;
    document.getElementById("vic-time").textContent = fmtDuration(state.elapsedMissionSec);
    document.getElementById("vic-stars").textContent = `${state.authStats.reduce((s, a) => s + (a.stars || 0), 0)} / 15 ★`;
    document.getElementById("vic-alerts").textContent = String(state.timesSpotted);
    victoryModal.classList.remove("hidden");
  }

  function openSettings(settings) {
    volSlider.value = String(Math.round((settings.masterVolume ?? 0.85) * 100));
    musicChk.checked = settings.musicEnabled !== false;
    voiceChk.checked = settings.voiceEnabled !== false;
    sensSlider.value = String(Math.round((settings.mouseSensitivity ?? 1.0) * 100));
    qualSel.value = settings.quality || "high";
    settingsModal.classList.remove("hidden");
  }

  // Bind buttons
  document.getElementById("btn-start").addEventListener("click", () => callbacks.onStartNew?.());
  continueBtn?.addEventListener("click", () => callbacks.onContinue?.());
  document.getElementById("btn-settings").addEventListener("click", () => callbacks.onOpenSettings?.());
  document.getElementById("btn-exit").addEventListener("click", () => { window.location.href = "index.html"; });

  document.getElementById("pause-resume-btn").addEventListener("click", () => callbacks.onResume?.());
  document.getElementById("pause-restart-btn").addEventListener("click", () => callbacks.onRestart?.());
  document.getElementById("pause-replay-btn").addEventListener("click", () => callbacks.onReplayIntro?.());
  document.getElementById("pause-settings-btn").addEventListener("click", () => callbacks.onOpenSettings?.());
  document.getElementById("pause-menu-btn").addEventListener("click", () => callbacks.onReturnMenu?.());

  document.getElementById("fail-retry-btn").addEventListener("click", () => callbacks.onRetryFloor?.());
  document.getElementById("fail-menu-btn").addEventListener("click", () => callbacks.onReturnMenu?.());
  document.getElementById("vic-replay-btn").addEventListener("click", () => callbacks.onStartNew?.());
  document.getElementById("vic-menu-btn").addEventListener("click", () => callbacks.onReturnMenu?.());

  document.getElementById("settings-close-btn").addEventListener("click", () => {
    const updated = {
      masterVolume: Number(volSlider.value) / 100,
      musicEnabled: musicChk.checked,
      voiceEnabled: voiceChk.checked,
      mouseSensitivity: Number(sensSlider.value) / 100,
      quality: qualSel.value,
    };
    callbacks.onSaveSettings?.(updated);
    settingsModal.classList.add("hidden");
  });

  document.getElementById("cutscene-skip-btn")?.addEventListener("click", () => callbacks.onSkipCutscene?.());

  return {
    refreshContinueButton,
    showMenu,
    showHUD,
    showPause,
    showFail,
    showVictory,
    openSettings,
    showRadio,
    updateHUD,
  };
}