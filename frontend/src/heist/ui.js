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

  function updateHUD(state, floorObj, playerPos, playerYaw, guards = []) {
    const def = FLOOR_DEFS[state.currentFloor];
    hudFloor.textContent = def.code;
    hudFloorName.textContent = def.name;
    const fTotal = floorObj.dataNodes.length;
    const fDone = floorObj.dataNodes.filter((n) => n.collected).length;
    if (state.mode === "escape") {
      hudData.textContent = `TOTAL: ${state.collectedIds.size}/${state.totalDataTarget}`;
    } else {
      hudData.textContent = `DATA COLLECTED: ${fDone}/${fTotal}`;
    }

    hudSecurity.textContent = state.securityStatus;
    hudSecurity.className = `hud-sec sec-${state.securityStatus.toLowerCase()}`;

    const floorRemaining = fTotal - fDone;
    if (state.mode === "escape") {
      hudObjective.textContent = "Run south through the lobby doors to Devon's black SUV!";
    } else if (floorRemaining > 0) {
      hudObjective.textContent = `Collect ${floorRemaining} more data file${floorRemaining > 1 ? "s" : ""} on Floor ${def.code}.`;
    } else {
      hudObjective.textContent = `All data collected! Head to Elevator (North) & crack Python lock.`;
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

    radarCtx.fillStyle = "rgba(8, 12, 20, 0.88)";
    radarCtx.fillRect(0, 0, w, h);

    // Subtle concentric grid + building outline
    radarCtx.strokeStyle = isEscape ? "rgba(239,68,68,0.45)" : "rgba(56,189,248,0.35)";
    radarCtx.lineWidth = 1.5;
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, OUTER_R * scale, 0, Math.PI * 2);
    radarCtx.stroke();

    // Central service core
    radarCtx.fillStyle = "rgba(30,41,59,0.95)";
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, CORE_R * scale, 0, Math.PI * 2);
    radarCtx.fill();

    // Map world (x, z) -> canvas (dx, dy) with North (+Z) up, South (-Z) down
    const toPx = (wx, wz) => [cx + wx * scale, cy - wz * scale];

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
      radarCtx.fillStyle = floorObj.elevatorTerminal.isUnlocked() ? "#22C55E" : "#38BDF8";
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

    // Player chevron
    const [px, py] = toPx(playerPos.x, playerPos.z);
    radarCtx.translate(px, py);
    radarCtx.rotate(playerYaw);
    radarCtx.fillStyle = "#38BDF8";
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