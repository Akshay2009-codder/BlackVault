// Game UI Manager: Live-Scene Menu, Zero-Thrash Responsive HUD, DPR Radar,
// Safe Prompt Clamping, Radio Comms, Focus-Trapped Modal Stack & Debrief.

import { FLOOR_DEFS, TEAM_MEMBERS, OUTER_R, CORE_R } from "./constants.js";
import { loadSaveData, computeMissionRank } from "./state.js";

const RADIO_BADGES = {
  aria: "SP",
  marcus: "CI",
  elena: "WD",
  devon: "EX",
};

const QUALITY_ORDER = ["high", "balanced", "performance"];
const QUALITY_SHORT = { high: "HI", balanced: "BA", performance: "PF" };
const QUALITY_HINTS = {
  high: "Sharpest lighting, bloom, and shadow refresh.",
  balanced: "Recommended — crisp anti-aliasing with smooth frame pacing.",
  performance: "Maximum FPS — lighter shadows, no bloom or modal blur.",
};

const ROOM_RECTS = [
  [-17.2, -10.8, -8.2, -1.6],
  [  8.2, -10.8, 17.2, -1.6],
  [-17.2,   5.2, -8.2, 14.4],
  [  8.2,   5.2, 17.2, 14.4],
];

const FOCUSABLE_SEL = 'button:not([disabled]):not(.hidden), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const MUTE_ICON_ON = '<path d="M2.5 6H5l3.5-3v10L5 10H2.5V6z"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5M13 3.5a6.2 6.2 0 0 1 0 9"/>';
const MUTE_ICON_OFF = '<path d="M2.5 6H5l3.5-3v10L5 10H2.5V6z"/><path d="M11 6l3.5 4M14.5 6L11 10"/>';

function fmtDuration(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function parsePromptParts(raw) {
  const m = /^\s*\[?\s*([A-Z])\s*\]?\s*[–—:\-]\s*(.+)$/.exec(raw);
  if (m) return { key: m[1], label: m[2].trim() };
  const m2 = /^\s*\[\s*([A-Z])\s*\]\s+(.+)$/.exec(raw);
  if (m2) return { key: m2[1], label: m2[2].trim() };
  return { key: "", label: raw.trim() };
}

function rectsOverlap(ax0, ay0, ax1, ay1, b) {
  return !(ax1 < b.left - 8 || ax0 > b.right + 8 || ay1 < b.top - 8 || ay0 > b.bottom + 8);
}

export function createUIController(callbacks = {}) {
  const mainMenu = document.getElementById("main-menu");
  const continueBtn = document.getElementById("btn-continue");
  const hud = document.getElementById("heist-hud");
  const pauseMenu = document.getElementById("pause-menu");
  const settingsModal = document.getElementById("settings-modal");
  const controlsModal = document.getElementById("controls-modal");
  const failModal = document.getElementById("mission-failed-modal");
  const victoryModal = document.getElementById("mission-complete-modal");
  const alertVignette = document.getElementById("alert-vignette");
  const threatArc = document.getElementById("threat-arc");

  // Cached HUD readouts (zero per-frame querySelector!)
  const hudTlEl = hud?.querySelector(".hud-tl");
  const hudTrEl = hud?.querySelector(".hud-tr-col");
  const hudBlEl = hud?.querySelector(".hud-bl");
  const hudFloor = document.getElementById("hud-floor");
  const hudYou = document.getElementById("hud-you");
  const hudEmp = document.getElementById("hud-emp");
  const hudFloorName = document.getElementById("hud-floor-name");
  const hudData = document.getElementById("hud-data");
  const hudSecurity = document.getElementById("hud-security");
  const hudSecLabel = document.getElementById("hud-sec-label");
  const hudSecDot = document.getElementById("hud-sec-dot");
  const hudObjective = document.getElementById("hud-objective");
  const hudStance = document.getElementById("hud-stance");
  const hudHealthBar = document.getElementById("hud-health-bar");
  const hudStaminaWrap = document.getElementById("hud-stamina-wrap");
  const hudStaminaBar = document.getElementById("hud-stamina-bar");
  const hudDetectWrap = document.getElementById("hud-detect-wrap");
  const hudDetectGlyph = document.getElementById("hud-detect-glyph");
  const hudDetectTitle = document.getElementById("hud-detect-title");
  const hudDetectPct = document.getElementById("hud-detect-pct");
  const hudDetectFill = document.getElementById("hud-detect-fill");
  const radarFloorEl = document.getElementById("radar-floor");
  const fpsEl = document.getElementById("hud-fps");
  const promptEl = document.getElementById("interact-prompt");
  const promptKeyEl = document.getElementById("prompt-key");
  const promptLabelEl = document.getElementById("prompt-label");
  const hudMuteBtn = document.getElementById("hud-mute-btn");
  const hudMuteIcon = document.getElementById("hud-mute-icon");
  const hudQualityBtn = document.getElementById("hud-quality-btn");
  const hudQualityLabel = document.getElementById("hud-quality-label");
  const hudHelpBtn = document.getElementById("hud-help-btn");

  // Debrief elements
  const failReasonEl = document.getElementById("fail-reason");
  const vicDataEl = document.getElementById("vic-data");
  const vicTimeEl = document.getElementById("vic-time");
  const vicStarsEl = document.getElementById("vic-stars");
  const vicAlertsEl = document.getElementById("vic-alerts");
  const vicRankEl = document.getElementById("vic-rank");
  const vicScoreEl = document.getElementById("vic-score");
  const vicGhostPill = document.getElementById("vic-ghost-pill");
  const vicBestPill = document.getElementById("vic-best-pill");
  const vicBreakdown = document.getElementById("vic-breakdown");
  const vicBreakdownRows = document.getElementById("vic-breakdown-rows");

  const floorSegs = Array.from(document.querySelectorAll("#hud-floor-track .room-seg")).map((el) => ({
    el,
    floor: Number(el.getAttribute("data-floor")),
    state: "",
  }));

  const kbItems = {
    crouch: document.querySelector('.hud-bl .kb-item[data-kb="crouch"]'),
    run: document.querySelector('.hud-bl .kb-item[data-kb="run"]'),
    jump: document.querySelector('.hud-bl .kb-item[data-kb="jump"]'),
    interact: document.querySelector('.hud-bl .kb-item[data-kb="interact"]'),
  };

  // Radio comms toast
  const radioToast = document.getElementById("radio-toast");
  const radioBadge = document.getElementById("radio-badge");
  const radioSender = document.getElementById("radio-sender");
  const radioText = document.getElementById("radio-text");
  let radioTimer = null;
  let radioHideTimer = null;

  // High-DPI Minimap radar canvas (adapts cleanly to responsive CSS diameter!)
  const radarCanvas = document.getElementById("radar-canvas");
  const radarCtx = radarCanvas ? radarCanvas.getContext("2d") : null;
  let radarDpr = 0;
  let radarCssSize = 168;
  let lastRadarDrawMs = 0;

  function ensureRadarDPR() {
    if (!radarCanvas || !radarCtx) return;
    const measured = Math.round(radarCanvas.clientWidth || 168);
    const cssSize = measured >= 64 ? measured : 168;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    if (dpr === radarDpr && cssSize === radarCssSize) return;
    radarDpr = dpr;
    radarCssSize = cssSize;
    radarCanvas.width = Math.round(cssSize * dpr);
    radarCanvas.height = Math.round(cssSize * dpr);
    radarCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  ensureRadarDPR();

  // Settings inputs + live readouts
  const volSlider = document.getElementById("set-volume");
  const volVal = document.getElementById("set-volume-val");
  const musicVolSlider = document.getElementById("set-music-vol");
  const musicVolVal = document.getElementById("set-music-vol-val");
  const sfxVolSlider = document.getElementById("set-sfx-vol");
  const sfxVolVal = document.getElementById("set-sfx-vol-val");
  const voiceVolSlider = document.getElementById("set-voice-vol");
  const voiceVolVal = document.getElementById("set-voice-vol-val");
  const sensSlider = document.getElementById("set-sens");
  const sensVal = document.getElementById("set-sens-val");
  const ptrLockChk = document.getElementById("set-pointer-lock");
  const qualSel = document.getElementById("set-quality");
  const qualHint = document.getElementById("set-quality-hint");

  // Modal focus & state tracking
  let settingsSnapshot = null;
  let settingsReturnFocus = null;
  let controlsReturnFocus = null;
  let isMutedLocal = false;
  let currentQuality = "high";
  let currentMasterVolume = 0.85;

  const cache = {
    floorCode: "",
    floorName: "",
    radarFloor: "",
    fpsText: "",
    dataText: "",
    youText: "",
    youCls: "",
    empText: "",
    secText: "",
    secCls: "",
    secDotCls: "",
    objText: "",
    stanceText: "",
    stanceCls: "",
    healthScale: -1,
    staminaScale: -1,
    staminaVis: null,
    staminaLow: null,
    detectVis: null,
    detectAlert: null,
    detectScale: -1,
    detectPctText: "",
    vigRgb: "",
    vigOpacity: "",
    threatVis: null,
    threatAlert: null,
    threatRot: "",
    promptVis: null,
    promptRaw: "",
    promptTransform: "",
    kbCrouch: null,
    kbRun: null,
    kbJump: null,
    kbInteract: null,
  };

  function isVisible(el) {
    return Boolean(el && !el.classList.contains("hidden"));
  }

  function isSettingsOpen() { return isVisible(settingsModal); }
  function isControlsOpen() { return isVisible(controlsModal); }

  function getTopModal() {
    if (isVisible(controlsModal)) return controlsModal;
    if (isVisible(settingsModal)) return settingsModal;
    if (isVisible(victoryModal)) return victoryModal;
    if (isVisible(failModal)) return failModal;
    if (isVisible(pauseMenu)) return pauseMenu;
    return null;
  }

  function focusFirstIn(modalEl) {
    if (!modalEl) return;
    requestAnimationFrame(() => {
      const target = modalEl.querySelector(FOCUSABLE_SEL);
      target?.focus?.({ preventScroll: true });
    });
  }

  // Global modal Tab focus trap + top-modal Esc handling + Enter on Fail/Victory
  window.addEventListener("keydown", (e) => {
    const top = getTopModal();
    if (!top) return;

    if (e.key === "Tab") {
      const focusables = Array.from(top.querySelectorAll(FOCUSABLE_SEL)).filter((el) => el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === first || !top.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !top.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
      return;
    }

    if (e.key === "Escape") {
      if (top === controlsModal) {
        e.preventDefault();
        e.stopPropagation();
        closeControls();
      } else if (top === settingsModal) {
        e.preventDefault();
        e.stopPropagation();
        closeSettings(true);
      }
    }
  }, true);

  function cancelSpeech() {
    try {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    } catch {}
  }

  function readSettingsForm() {
    const musicVolume = Number(musicVolSlider?.value ?? 55) / 100;
    const sfxVolume = Number(sfxVolSlider?.value ?? 85) / 100;
    const voiceVolume = Number(voiceVolSlider?.value ?? 70) / 100;
    return {
      masterVolume: Number(volSlider?.value ?? 85) / 100,
      musicVolume,
      sfxVolume,
      voiceVolume,
      sfxEnabled: sfxVolume > 0.001,
      musicEnabled: musicVolume > 0.001,
      voiceEnabled: false, // Robotic browser TTS permanently disabled
      mouseSensitivity: Number(sensSlider?.value ?? 100) / 100,
      pointerLockEnabled: ptrLockChk ? ptrLockChk.checked : false,
      quality: qualSel?.value || "high",
    };
  }

  function syncSettingsReadouts() {
    if (volVal && volSlider) volVal.textContent = `${volSlider.value}%`;
    if (musicVolVal && musicVolSlider) musicVolVal.textContent = `${musicVolSlider.value}%`;
    if (sfxVolVal && sfxVolSlider) sfxVolVal.textContent = `${sfxVolSlider.value}%`;
    if (voiceVolVal && voiceVolSlider) voiceVolVal.textContent = `${voiceVolSlider.value}%`;
    if (sensVal && sensSlider) sensVal.textContent = `${(Number(sensSlider.value) / 100).toFixed(2)}x`;
    if (qualHint && qualSel) qualHint.textContent = QUALITY_HINTS[qualSel.value] || QUALITY_HINTS.high;
  }

  function previewCurrentSettings() {
    syncSettingsReadouts();
    const draft = readSettingsForm();
    currentMasterVolume = draft.masterVolume;
    setQualityUI(draft.quality);
    if (callbacks.onPreviewSettings) callbacks.onPreviewSettings(draft);
  }

  function setMutedUI(muted) {
    isMutedLocal = Boolean(muted);
    if (hudMuteBtn) hudMuteBtn.setAttribute("aria-pressed", isMutedLocal ? "true" : "false");
    if (hudMuteIcon) hudMuteIcon.innerHTML = isMutedLocal ? MUTE_ICON_OFF : MUTE_ICON_ON;
    if (isMutedLocal) cancelSpeech();
  }

  function setQualityUI(q) {
    const valid = QUALITY_ORDER.includes(q) ? q : "high";
    currentQuality = valid;
    if (hudQualityLabel) hudQualityLabel.textContent = QUALITY_SHORT[valid] || "HI";
    document.body.classList.toggle("quality-performance", valid === "performance");
  }

  function setStamina(frac) {
    if (!hudStaminaWrap || !hudStaminaBar) return;
    const clamped = Math.max(0, Math.min(1, Number(frac)));
    const vis = clamped < 0.99;
    const low = clamped < 0.26;
    if (cache.staminaVis !== vis) {
      cache.staminaVis = vis;
      hudStaminaWrap.classList.toggle("active", vis);
    }
    if (cache.staminaLow !== low) {
      cache.staminaLow = low;
      hudStaminaWrap.classList.toggle("low", low);
    }
    if (Math.abs(cache.staminaScale - clamped) > 0.008) {
      cache.staminaScale = clamped;
      hudStaminaBar.style.transform = `scaleX(${clamped.toFixed(3)})`;
    }
  }

  function showBootError(message, onRetry = null) {
    const statusEl = document.getElementById("boot-status");
    const errRow = document.getElementById("boot-error-row");
    const retryBtn = document.getElementById("boot-retry-btn");
    if (statusEl) {
      statusEl.textContent = message || "Unable to load BlackVault assets.";
      statusEl.classList.add("is-error");
    }
    if (errRow) errRow.classList.remove("hidden");
    if (retryBtn) {
      retryBtn.onclick = () => {
        if (onRetry) onRetry();
        else window.location.reload();
      };
    }
  }

  function refreshContinueButton() {
    const save = loadSaveData();
    if (continueBtn) {
      const hasProgress = save && (
        (save.collectedIds?.length || 0) > 0 ||
        (save.completedChallenges?.length || 0) > 0 ||
        (typeof save.currentFloor === "number" && save.currentFloor < 4)
      );
      if (hasProgress) {
        continueBtn.classList.remove("hidden");
        const labelEl = continueBtn.querySelector(".menu-item-label");
        if (labelEl) labelEl.textContent = "Continue";
        else continueBtn.textContent = "Continue";
      } else {
        continueBtn.classList.add("hidden");
      }
    }
  }

  function showRadio(memberId, message) {
    if (!radioToast) return;
    const m = TEAM_MEMBERS.find((t) => t.id === memberId) || TEAM_MEMBERS[1];
    radioToast.style.setProperty("--radio-accent", m.accent);
    if (radioBadge) radioBadge.textContent = RADIO_BADGES[m.id] || m.callsign.slice(0, 2);
    if (radioSender) radioSender.textContent = `${m.callsign} · ${m.name}`;
    if (radioText) radioText.textContent = message;

    clearTimeout(radioTimer);
    clearTimeout(radioHideTimer);
    radioToast.classList.remove("hidden");
    requestAnimationFrame(() => radioToast.classList.add("radio-visible"));
    radioTimer = setTimeout(() => {
      radioToast.classList.remove("radio-visible");
      radioHideTimer = setTimeout(() => radioToast.classList.add("hidden"), 280);
    }, 4800);
    // Robotic SpeechSynthesis narration intentionally removed — clean text storytelling only.
  }

  function updateHUD(state, floorObj, playerPos, playerYaw, guards = [], roomLabel = "", fps = 0, teammates = null) {
    const def = FLOOR_DEFS[state.currentFloor];
    if (!def || !floorObj) return;

    if (typeof state.muted === "boolean" && state.muted !== isMutedLocal) {
      setMutedUI(state.muted);
    }

    // Floor code & room name
    if (hudFloor && cache.floorCode !== def.code) {
      cache.floorCode = def.code;
      hudFloor.textContent = def.code;
    }
    const nextFloorName = roomLabel ? `${def.name} · ${roomLabel}` : def.name;
    if (hudFloorName && cache.floorName !== nextFloorName) {
      cache.floorName = nextFloorName;
      hudFloorName.textContent = nextFloorName;
    }
    const nextRadarFloor = state.currentFloor === 0 ? "G" : state.currentFloor === 5 ? "R" : `${state.currentFloor}F`;
    if (radarFloorEl && cache.radarFloor !== nextRadarFloor) {
      cache.radarFloor = nextRadarFloor;
      radarFloorEl.textContent = nextRadarFloor;
    }
    if (fpsEl && fps > 0) {
      const nextFps = `${Math.round(fps)} FPS`;
      if (cache.fpsText !== nextFps) {
        cache.fpsText = nextFps;
        fpsEl.textContent = nextFps;
      }
    }

    // Floor progression pips (4F -> 3F -> 2F -> 1F)
    for (let i = 0; i < floorSegs.length; i++) {
      const seg = floorSegs[i];
      const nextState =
        seg.floor === state.currentFloor
          ? "active"
          : state.currentFloor === 0 || (seg.floor > state.currentFloor && state.currentFloor > 0)
          ? "done"
          : "";
      if (seg.state !== nextState) {
        seg.state = nextState;
        seg.el.classList.toggle("active", nextState === "active");
        seg.el.classList.toggle("done", nextState === "done");
      }
    }

    // Data counts
    const nodes = floorObj.dataNodes || [];
    const fTotal = nodes.length;
    let fDone = 0;
    let youDone = 0;
    for (let i = 0; i < fTotal; i++) {
      const n = nodes[i];
      if (n.collected) fDone++;
      if (state.playerCollectedIds?.has(n.id)) youDone++;
    }

    let nextDataText, nextYouText, nextYouCls;
    if (state.mode === "escape") {
      nextDataText = `TOTAL: ${state.collectedIds.size}/${state.totalDataTarget}`;
      nextYouText = "EXFIL";
      nextYouCls = "hud-you-pill ok";
    } else {
      nextDataText = `DATA: ${fDone}/${fTotal}`;
      nextYouText = youDone >= 1 ? "YOU: 1/1 DONE" : "YOU: 0/1";
      nextYouCls = youDone >= 1 ? "hud-you-pill ok" : "hud-you-pill";
    }
    if (hudData && cache.dataText !== nextDataText) {
      cache.dataText = nextDataText;
      hudData.textContent = nextDataText;
    }
    if (hudYou) {
      if (cache.youText !== nextYouText) {
        cache.youText = nextYouText;
        hudYou.textContent = nextYouText;
      }
      if (cache.youCls !== nextYouCls) {
        cache.youCls = nextYouCls;
        hudYou.className = nextYouCls;
      }
    }

    // 2-charge Tactical EMP Buffer readout
    const hp = Math.max(0, Math.min(100, Number(state.health ?? 100)));
    const empCharges = hp >= 75 ? 2 : hp >= 25 ? 1 : 0;
    const nextEmpText = `EMP ${empCharges}/2`;
    if (hudEmp && cache.empText !== nextEmpText) {
      cache.empText = nextEmpText;
      hudEmp.textContent = nextEmpText;
    }

    // Stealth status pill
    let secText = "CLEAR";
    let secCls = "hud-sec sec-normal";
    let secDotCls = "live-dot sage";
    if (state.securityStatus === "ALERT") {
      secText = "ALERT";
      secCls = "hud-sec sec-alert";
      secDotCls = "live-dot crimson";
    } else if (state.securityStatus === "SUSPICIOUS") {
      secText = "SUSPICIOUS";
      secCls = "hud-sec sec-suspicious";
      secDotCls = "live-dot amber";
    } else if (state.isHidden) {
      secText = "HIDDEN";
      secCls = "hud-sec sec-hidden";
      secDotCls = "live-dot cyan";
    }
    if (hudSecLabel && cache.secText !== secText) {
      cache.secText = secText;
      hudSecLabel.textContent = secText;
    }
    if (hudSecurity && cache.secCls !== secCls) {
      cache.secCls = secCls;
      hudSecurity.className = secCls;
      hudSecurity.setAttribute("data-status", secText);
    }
    if (hudSecDot && cache.secDotCls !== secDotCls) {
      cache.secDotCls = secDotCls;
      hudSecDot.className = secDotCls;
    }

    // Objective readout
    const floorRemaining = fTotal - fDone;
    let objText;
    if (state.mode === "escape") {
      objText = "Sprint south with Arjun & Priya to Rohan's white SUV.";
    } else if (youDone < 1 && floorRemaining === 1) {
      objText = "Grab the last data file yourself to unlock the North Elevator.";
    } else if (youDone < 1) {
      objText = `Collect 1 file yourself (squad pulls the other ${Math.max(0, floorRemaining - 1)}).`;
    } else if (floorRemaining > 0) {
      objText = `Your file secured. Wait for squad (${floorRemaining} left) or collect it.`;
    } else {
      objText = "All 4/4 secured. Head to the North Elevator for Python auth.";
    }
    if (hudObjective && cache.objText !== objText) {
      cache.objText = objText;
      hudObjective.textContent = objText;
    }

    // Stance badge + active keybind highlight
    const stanceText = state.isJumping
      ? "JUMP"
      : state.isHidden
      ? "HIDDEN"
      : state.isCrouching
      ? "CROUCH"
      : state.isRunning
      ? "RUN"
      : "STAND";
    const stanceCls = state.isJumping
      ? "hud-stance st-jump"
      : state.isHidden
      ? "hud-stance st-hidden"
      : state.isCrouching
      ? "hud-stance st-crouch"
      : state.isRunning
      ? "hud-stance st-run"
      : "hud-stance";
    if (hudStance) {
      if (cache.stanceText !== stanceText) {
        cache.stanceText = stanceText;
        hudStance.textContent = stanceText;
      }
      if (cache.stanceCls !== stanceCls) {
        cache.stanceCls = stanceCls;
        hudStance.className = stanceCls;
      }
    }

    const kbCrouch = Boolean(state.isCrouching);
    const kbRun = Boolean(state.isRunning);
    const kbJump = Boolean(state.isJumping);
    const kbInteract = Boolean(state.activePrompt);
    if (kbItems.crouch && cache.kbCrouch !== kbCrouch) { cache.kbCrouch = kbCrouch; kbItems.crouch.classList.toggle("active", kbCrouch); }
    if (kbItems.run && cache.kbRun !== kbRun) { cache.kbRun = kbRun; kbItems.run.classList.toggle("active", kbRun); }
    if (kbItems.jump && cache.kbJump !== kbJump) { cache.kbJump = kbJump; kbItems.jump.classList.toggle("active", kbJump); }
    if (kbItems.interact && cache.kbInteract !== kbInteract) { cache.kbInteract = kbInteract; kbItems.interact.classList.toggle("active", kbInteract); }

    // GPU-scaled EMP charge bar
    const healthScale = hp / 100;
    if (hudHealthBar && Math.abs(cache.healthScale - healthScale) > 0.005) {
      cache.healthScale = healthScale;
      hudHealthBar.style.transform = `scaleX(${healthScale.toFixed(3)})`;
      hudHealthBar.style.backgroundColor = empCharges <= 1 ? "#F43F5E" : "#FFD400";
    }

    // Optional stamina meter (supports 0..1 or 0..100)
    if (typeof state.stamina === "number" && Number.isFinite(state.stamina)) {
      const sFrac = state.stamina > 1.05 ? state.stamina / 100 : state.stamina;
      setStamina(sFrac);
    }

    // Detection bar + threat state glyph
    const meterVal = Math.max(0, Math.min(100, Number(state.detectionMeter) || 0));
    const detectVis = meterVal > 3 || state.securityStatus === "SUSPICIOUS" || state.securityStatus === "ALERT";
    const detectAlert = meterVal > 72 || state.securityStatus === "ALERT";
    if (hudDetectWrap) {
      if (cache.detectVis !== detectVis) {
        cache.detectVis = detectVis;
        hudDetectWrap.classList.toggle("visible", detectVis);
      }
      if (cache.detectAlert !== detectAlert) {
        cache.detectAlert = detectAlert;
        hudDetectWrap.classList.toggle("alert", detectAlert);
        if (hudDetectGlyph) hudDetectGlyph.textContent = detectAlert ? "!" : "?";
        if (hudDetectTitle) hudDetectTitle.textContent = detectAlert ? "ALERT" : "SUSPICION";
      }
      const dScale = meterVal / 100;
      if (hudDetectFill && Math.abs(cache.detectScale - dScale) > 0.008) {
        cache.detectScale = dScale;
        hudDetectFill.style.transform = `scaleX(${dScale.toFixed(3)})`;
        hudDetectFill.style.backgroundColor = detectAlert ? "#F43F5E" : "#FFD400";
      }
      const dPctText = `${Math.round(meterVal)}%`;
      if (hudDetectPct && cache.detectPctText !== dPctText) {
        cache.detectPctText = dPctText;
        hudDetectPct.textContent = dPctText;
      }
    }

    // Peripheral threat vignette
    if (alertVignette) {
      const isAlertVig = detectAlert || state.mode === "escape";
      const vigRgb = isAlertVig ? "244, 63, 94" : "255, 212, 0";
      const rawAlpha = state.mode === "escape" ? 0.34 : detectVis ? Math.min(0.46, 0.1 + (meterVal / 100) * 0.36) : 0;
      const vigOp = rawAlpha.toFixed(2);
      if (cache.vigRgb !== vigRgb) {
        cache.vigRgb = vigRgb;
        alertVignette.style.setProperty("--vig-rgb", vigRgb);
      }
      if (cache.vigOpacity !== vigOp) {
        cache.vigOpacity = vigOp;
        alertVignette.style.setProperty("--vig-opacity", vigOp);
      }
    }

    // Directional threat arc
    if (threatArc) {
      const hasAngle = typeof state.threatAngleRad === "number" && Number.isFinite(state.threatAngleRad);
      const tVis = hasAngle && (detectVis || state.mode === "escape");
      if (cache.threatVis !== tVis) {
        cache.threatVis = tVis;
        threatArc.classList.toggle("visible", tVis);
      }
      if (cache.threatAlert !== detectAlert) {
        cache.threatAlert = detectAlert;
        threatArc.classList.toggle("alert", detectAlert);
      }
      if (tVis) {
        const deg = `${Math.round((state.threatAngleRad * 180) / Math.PI)}deg`;
        if (cache.threatRot !== deg) {
          cache.threatRot = deg;
          threatArc.style.setProperty("--threat-rot", deg);
        }
      }
    }

    // Contextual [E] interaction prompt (world-projected clamped OUTSIDE HUD corner rects!)
    if (promptEl) {
      const rawPrompt = state.activePrompt || "";
      const pVis = rawPrompt.length > 0;
      if (pVis) {
        if (cache.promptRaw !== rawPrompt) {
          cache.promptRaw = rawPrompt;
          const parts = parsePromptParts(rawPrompt);
          if (promptKeyEl) {
            promptKeyEl.textContent = parts.key;
            promptKeyEl.classList.toggle("hidden", !parts.key);
          }
          if (promptLabelEl) promptLabelEl.textContent = parts.label;
        }
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 720;
        const dockX = vw * 0.5;
        const dockY = vh - 78;
        let px = dockX;
        let py = dockY;
        const sp = state.promptScreenPos;
        if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.y)) {
          const halfW = 135;
          const h = 40;
          const candX = Math.max(halfW + 12, Math.min(vw - halfW - 12, sp.x));
          const candY = Math.max(68, Math.min(vh - 76, sp.y));
          const x0 = candX - halfW, x1 = candX + halfW, y0 = candY - h, y1 = candY;
          const hitHud =
            (hudTlEl && rectsOverlap(x0, y0, x1, y1, hudTlEl.getBoundingClientRect())) ||
            (hudTrEl && rectsOverlap(x0, y0, x1, y1, hudTrEl.getBoundingClientRect())) ||
            (hudBlEl && rectsOverlap(x0, y0, x1, y1, hudBlEl.getBoundingClientRect()));
          if (!hitHud) {
            px = candX;
            py = candY;
          }
        }
        const tf = `translate3d(${Math.round(px)}px, ${Math.round(py)}px, 0) translate(-50%, -100%) scale(1)`;
        if (cache.promptTransform !== tf) {
          cache.promptTransform = tf;
          promptEl.style.transform = tf;
        }
      }
      if (cache.promptVis !== pVis) {
        cache.promptVis = pVis;
        if (pVis) {
          promptEl.classList.remove("hidden");
          requestAnimationFrame(() => {
            if (cache.promptVis) promptEl.classList.add("prompt-visible");
          });
        } else {
          promptEl.classList.remove("prompt-visible");
          promptEl.classList.add("hidden");
        }
      }
    }

    // Cap radar 2D canvas redraw at ~60Hz max
    const nowMs = performance.now();
    if (nowMs - lastRadarDrawMs >= 16) {
      lastRadarDrawMs = nowMs;
      const matesList = Array.isArray(teammates) ? teammates : (Array.isArray(window.__heistTeammates) ? window.__heistTeammates : []);
      drawRadar(floorObj, playerPos, playerYaw, guards, state, nowMs * 0.001, matesList);
    }
  }

  function drawRadar(floorObj, playerPos, playerYaw, guards, state, tSec, matesList) {
    if (!radarCtx || !radarCanvas) return;
    ensureRadarDPR();
    const isEscape = state.mode === "escape";
    const size = radarCssSize;
    const cx = size / 2;
    const cy = size / 2;
    const scale = (size * 0.44) / OUTER_R;

    radarCtx.clearRect(0, 0, size, size);
    radarCtx.save();
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, size * 0.485, 0, Math.PI * 2);
    radarCtx.clip();

    radarCtx.fillStyle = "#080808";
    radarCtx.fillRect(0, 0, size, size);

    radarCtx.strokeStyle = "rgba(242,237,228,0.08)";
    radarCtx.lineWidth = 1;
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, OUTER_R * scale * 0.56, 0, Math.PI * 2);
    radarCtx.stroke();
    radarCtx.beginPath();
    radarCtx.moveTo(cx, 6); radarCtx.lineTo(cx, size - 6);
    radarCtx.moveTo(6, cy); radarCtx.lineTo(size - 6, cy);
    radarCtx.stroke();

    const sweepA = (tSec * 1.1) % (Math.PI * 2);
    radarCtx.fillStyle = isEscape ? "rgba(244,63,94,0.07)" : "rgba(255,212,0,0.05)";
    radarCtx.beginPath();
    radarCtx.moveTo(cx, cy);
    radarCtx.arc(cx, cy, OUTER_R * scale, sweepA, sweepA + 0.55);
    radarCtx.closePath();
    radarCtx.fill();

    const toPx = (wx, wz) => [cx + wx * scale, cy - wz * scale];

    radarCtx.strokeStyle = isEscape ? "rgba(244,63,94,0.82)" : "rgba(255,212,0,0.68)";
    radarCtx.lineWidth = 1.6;
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, OUTER_R * scale, 0, Math.PI * 2);
    radarCtx.stroke();

    if (!isEscape) {
      radarCtx.strokeStyle = "rgba(242,237,228,0.16)";
      radarCtx.lineWidth = 1;
      for (let i = 0; i < ROOM_RECTS.length; i++) {
        const [x0, z0, x1, z1] = ROOM_RECTS[i];
        const [px, py] = toPx(x0, z1);
        radarCtx.strokeRect(px, py, (x1 - x0) * scale, (z1 - z0) * scale);
      }
    }

    radarCtx.fillStyle = "#141414";
    radarCtx.beginPath();
    radarCtx.arc(cx, cy, CORE_R * scale, 0, Math.PI * 2);
    radarCtx.fill();
    radarCtx.strokeStyle = "rgba(255,212,0,0.44)";
    radarCtx.lineWidth = 1;
    radarCtx.stroke();

    radarCtx.fillStyle = "rgba(163,163,163,0.34)";
    const coverBoxes = floorObj.coverBoxes || [];
    for (let i = 0; i < coverBoxes.length; i++) {
      const b = coverBoxes[i];
      const [x1, y1] = toPx(b.minX, b.maxZ);
      radarCtx.fillRect(x1, y1, Math.max(2, (b.maxX - b.minX) * scale), Math.max(2, (b.maxZ - b.minZ) * scale));
    }

    if (isEscape) {
      const [ex, ey] = toPx(0, -OUTER_R + 1.2);
      const pulse = 1 + Math.sin(tSec * 6) * 0.14;
      radarCtx.fillStyle = "#22C55E";
      radarCtx.beginPath();
      radarCtx.moveTo(ex, ey + 5.5 * pulse);
      radarCtx.lineTo(ex - 5 * pulse, ey - 3.5);
      radarCtx.lineTo(ex + 5 * pulse, ey - 3.5);
      radarCtx.closePath();
      radarCtx.fill();
    } else if (floorObj.elevatorTerminal) {
      const [ex, ey] = toPx(floorObj.elevatorTerminal.x, floorObj.elevatorTerminal.z);
      const unlocked = Boolean(floorObj.elevatorTerminal.isUnlocked?.());
      radarCtx.fillStyle = unlocked ? "#22C55E" : "#FFD400";
      radarCtx.fillRect(ex - 4.5, ey - 4.5, 9, 9);
      radarCtx.fillStyle = "#080808";
      radarCtx.fillRect(ex - 0.6, ey - 3, 1.2, 6);
    }

    const pulseAmt = 0.5 + 0.5 * Math.sin(tSec * 4.5);
    const nodes = floorObj.dataNodes || [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.collected) continue;
      const [nx, ny] = toPx(n.x, n.z);
      radarCtx.strokeStyle = `rgba(255,212,0,${(0.22 + pulseAmt * 0.45).toFixed(2)})`;
      radarCtx.lineWidth = 1;
      radarCtx.beginPath();
      radarCtx.arc(nx, ny, 4 + pulseAmt * 2.8, 0, Math.PI * 2);
      radarCtx.stroke();

      radarCtx.save();
      radarCtx.translate(nx, ny);
      radarCtx.rotate(Math.PI / 4);
      radarCtx.fillStyle = "#FFD400";
      radarCtx.fillRect(-3, -3, 6, 6);
      radarCtx.fillStyle = "#080808";
      radarCtx.fillRect(-1, -1, 2, 2);
      radarCtx.restore();
    }

    for (let i = 0; i < guards.length; i++) {
      const g = guards[i];
      const [gx, gy] = toPx(g.x, g.z);
      const coneLen = (g.range || 12) * scale;
      const half = g.halfFovRad || 0.5;
      const ang = -Math.PI / 2 + g.yaw;
      const isAlert = g.aiState === "ALERT" || g.aiState === "CHASE";
      const isSusp = g.aiState === "SUSPICIOUS" || (!isAlert && (g.suspicion || 0) > 0.15);

      if (g.lastKnownPos && (isSusp || isAlert)) {
        const [lx, ly] = toPx(g.lastKnownPos.x, g.lastKnownPos.z);
        radarCtx.strokeStyle = isAlert ? "rgba(244,63,94,0.65)" : "rgba(255,212,0,0.6)";
        radarCtx.lineWidth = 1;
        radarCtx.setLineDash([2, 2]);
        radarCtx.beginPath();
        radarCtx.arc(lx, ly, 4 + pulseAmt * 2, 0, Math.PI * 2);
        radarCtx.stroke();
        radarCtx.setLineDash([]);
      }

      radarCtx.fillStyle = isAlert
        ? "rgba(244,63,94,0.34)"
        : isSusp
        ? "rgba(255,212,0,0.28)"
        : "rgba(56,189,248,0.16)";
      radarCtx.strokeStyle = isAlert
        ? "rgba(244,63,94,0.72)"
        : isSusp
        ? "rgba(255,212,0,0.6)"
        : "rgba(56,189,248,0.34)";
      radarCtx.lineWidth = 0.8;
      radarCtx.beginPath();
      radarCtx.moveTo(gx, gy);
      radarCtx.arc(gx, gy, coneLen, ang - half, ang + half);
      radarCtx.closePath();
      radarCtx.fill();
      radarCtx.stroke();

      radarCtx.fillStyle = isAlert ? "#F43F5E" : isSusp ? "#FFD400" : "#38BDF8";
      radarCtx.beginPath();
      radarCtx.arc(gx, gy, 3.2, 0, Math.PI * 2);
      radarCtx.fill();
      radarCtx.strokeStyle = "#080808";
      radarCtx.lineWidth = 1;
      radarCtx.stroke();

      if (isAlert || isSusp) {
        radarCtx.font = "bold 9px 'JetBrains Mono', monospace";
        radarCtx.textAlign = "center";
        radarCtx.textBaseline = "bottom";
        radarCtx.fillStyle = isAlert ? "#F43F5E" : "#FFD400";
        radarCtx.fillText(isAlert ? "!" : "?", gx, gy - 4.5);
      }
    }

    for (let i = 0; i < matesList.length; i++) {
      const tm = matesList[i];
      const [tx, ty] = toPx(tm.x, tm.z);
      radarCtx.fillStyle = "#080808";
      radarCtx.beginPath();
      radarCtx.arc(tx, ty, 4.4, 0, Math.PI * 2);
      radarCtx.fill();
      radarCtx.strokeStyle = tm.color || "#38BDF8";
      radarCtx.lineWidth = 1.6;
      radarCtx.stroke();
      radarCtx.fillStyle = tm.color || "#38BDF8";
      radarCtx.beginPath();
      radarCtx.arc(tx, ty, 1.8, 0, Math.PI * 2);
      radarCtx.fill();
    }

    const [px, py] = toPx(playerPos.x, playerPos.z);
    const explicitNoise = typeof state.noiseRadius === "number" ? state.noiseRadius : null;
    const noiseM = explicitNoise !== null ? explicitNoise : state.isRunning ? 9.5 : 0;
    if (noiseM > 0.5) {
      const wave = (tSec * 1.9) % 1;
      const rad = Math.max(6, noiseM * scale * (0.35 + wave * 0.65));
      radarCtx.strokeStyle = `rgba(255,212,0,${((1 - wave) * 0.52).toFixed(2)})`;
      radarCtx.lineWidth = 1.2;
      radarCtx.beginPath();
      radarCtx.arc(px, py, rad, 0, Math.PI * 2);
      radarCtx.stroke();
    } else if (state.isCrouching || state.isHidden) {
      radarCtx.strokeStyle = state.isHidden ? "rgba(34,197,94,0.65)" : "rgba(242,237,228,0.45)";
      radarCtx.lineWidth = 1;
      radarCtx.setLineDash([2, 2]);
      radarCtx.beginPath();
      radarCtx.arc(px, py, 8.5, 0, Math.PI * 2);
      radarCtx.stroke();
      radarCtx.setLineDash([]);
    }

    radarCtx.save();
    radarCtx.translate(px, py);
    radarCtx.rotate(playerYaw);
    radarCtx.fillStyle = "rgba(255,212,0,0.12)";
    radarCtx.beginPath();
    radarCtx.moveTo(0, 0);
    radarCtx.arc(0, 0, 20, -Math.PI / 2 - 0.52, -Math.PI / 2 + 0.52);
    radarCtx.closePath();
    radarCtx.fill();

    radarCtx.fillStyle = "#FFD400";
    radarCtx.beginPath();
    radarCtx.moveTo(0, -6);
    radarCtx.lineTo(4.4, 4.6);
    radarCtx.lineTo(0, 2.0);
    radarCtx.lineTo(-4.4, 4.6);
    radarCtx.closePath();
    radarCtx.fill();
    radarCtx.restore();

    radarCtx.restore();
  }

  function showMenu() {
    cancelSpeech();
    refreshContinueButton();
    document.body.dataset.bvMode = "menu";
    mainMenu?.classList.remove("hidden", "menu-fading");
    hud?.classList.add("hidden");
    pauseMenu?.classList.add("hidden");
    failModal?.classList.add("hidden");
    victoryModal?.classList.add("hidden");
    settingsModal?.classList.add("hidden");
    controlsModal?.classList.add("hidden");
    settingsSnapshot = null;
  }

  function showHUD() {
    mainMenu?.classList.add("hidden");
    pauseMenu?.classList.add("hidden");
    failModal?.classList.add("hidden");
    victoryModal?.classList.add("hidden");
    hud?.classList.remove("hidden");
    ensureRadarDPR();
  }

  function showPause(on) {
    if (on) {
      cancelSpeech();
      document.body.dataset.bvMode = "paused";
      pauseMenu?.classList.remove("hidden");
      focusFirstIn(pauseMenu);
    } else {
      pauseMenu?.classList.add("hidden");
      closeSettings(true);
      closeControls();
    }
  }

  function showFail(reason) {
    cancelSpeech();
    document.body.dataset.bvMode = "failed";
    hud?.classList.add("hidden");
    if (failReasonEl) failReasonEl.textContent = reason || "SECURITY GUARDS CAUGHT YOU!";
    failModal?.classList.remove("hidden");
    focusFirstIn(failModal);
  }

  function showVictory(state, bestRecord = null) {
    cancelSpeech();
    document.body.dataset.bvMode = "victory";
    hud?.classList.add("hidden");
    const info = computeMissionRank(state);
    const files = typeof state.filesExtracted === "number" ? state.filesExtracted : (state.collectedIds?.size ?? 0);
    const clearTime = typeof state.clearTimeSec === "number" ? state.clearTimeSec : info.timeSec;
    const detections = typeof state.detections === "number" ? state.detections : info.detections;
    const stars = info.stars;
    const rank = state.missionRank || state.rank || info.rank;
    const score = typeof state.score === "number" ? state.score : info.score;
    const best = bestRecord || state.bestRecord || state.personalBest || null;

    if (vicDataEl) vicDataEl.textContent = `${files} / ${state.totalDataTarget}`;
    if (vicTimeEl) vicTimeEl.textContent = fmtDuration(clearTime);
    if (vicStarsEl) vicStarsEl.textContent = `${stars} / 15`;
    if (vicAlertsEl) vicAlertsEl.textContent = String(detections);
    if (vicRankEl) vicRankEl.textContent = rank;
    if (vicScoreEl) vicScoreEl.textContent = Number(score || 0).toLocaleString();
    if (vicGhostPill) vicGhostPill.classList.toggle("hidden", !(state.ghostBonus ?? info.ghostBonus));
    if (vicBestPill) {
      if (best && (best.bestScore > 0 || best.bestRank)) {
        vicBestPill.textContent = `BEST: ${Number(best.bestScore || 0).toLocaleString()} (${best.bestRank || rank})`;
        vicBestPill.classList.remove("hidden");
      } else {
        vicBestPill.classList.add("hidden");
      }
    }

    if (vicBreakdown && vicBreakdownRows) {
      const fTimes = state.floorClearTimes || {};
      const floorList = [4, 3, 2, 1].filter((f) => typeof fTimes[f] === "number");
      if (floorList.length) {
        vicBreakdownRows.innerHTML = floorList
          .map((f) => {
            const def = FLOOR_DEFS[f];
            const stat = (state.authStats || []).find((a) => a.challengeId === def?.challengeId);
            const starTxt = stat ? `${stat.stars || 0}/3` : "—";
            return `<div class="vic-floor-row"><b>0${f}F</b><span>${def?.name || `Floor ${f}`}</span><span>${fmtDuration(fTimes[f])} · ${starTxt}</span></div>`;
          })
          .join("");
        vicBreakdown.classList.remove("hidden");
      } else {
        vicBreakdown.classList.add("hidden");
      }
    }

    victoryModal?.classList.remove("hidden");
    focusFirstIn(victoryModal);
  }

  function openSettings(settings) {
    settingsReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    settingsSnapshot = {
      masterVolume: settings.masterVolume ?? 0.85,
      musicVolume: settings.musicVolume ?? (settings.musicEnabled === false ? 0 : 0.55),
      sfxVolume: settings.sfxVolume ?? (settings.sfxEnabled === false ? 0 : 0.85),
      voiceVolume: settings.voiceVolume ?? 0.70,
      sfxEnabled: settings.sfxEnabled !== false,
      musicEnabled: settings.musicEnabled !== false,
      voiceEnabled: false,
      mouseSensitivity: settings.mouseSensitivity ?? 1.0,
      pointerLockEnabled: Boolean(settings.pointerLockEnabled),
      quality: settings.quality || "high",
    };
    currentMasterVolume = settingsSnapshot.masterVolume;

    if (volSlider) volSlider.value = String(Math.round(settingsSnapshot.masterVolume * 100));
    if (musicVolSlider) musicVolSlider.value = String(Math.round(settingsSnapshot.musicVolume * 100));
    if (sfxVolSlider) sfxVolSlider.value = String(Math.round(settingsSnapshot.sfxVolume * 100));
    if (voiceVolSlider) voiceVolSlider.value = String(Math.round(settingsSnapshot.voiceVolume * 100));
    if (sensSlider) sensSlider.value = String(Math.round(settingsSnapshot.mouseSensitivity * 100));
    if (ptrLockChk) ptrLockChk.checked = settingsSnapshot.pointerLockEnabled;
    if (qualSel) qualSel.value = settingsSnapshot.quality;
    syncSettingsReadouts();
    setQualityUI(settingsSnapshot.quality);
    settingsModal?.classList.remove("hidden");
    focusFirstIn(settingsModal);
  }

  function closeSettings(revert = true) {
    if (!isSettingsOpen()) return;
    if (revert && settingsSnapshot) {
      currentMasterVolume = settingsSnapshot.masterVolume;
      setQualityUI(settingsSnapshot.quality);
      if (callbacks.onPreviewSettings) callbacks.onPreviewSettings(settingsSnapshot);
    }
    settingsSnapshot = null;
    settingsModal?.classList.add("hidden");
    settingsReturnFocus?.focus?.({ preventScroll: true });
    settingsReturnFocus = null;
  }

  function openControls() {
    controlsReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    controlsModal?.classList.remove("hidden");
    focusFirstIn(controlsModal);
  }

  function closeControls() {
    if (!isControlsOpen()) return;
    controlsModal?.classList.add("hidden");
    controlsReturnFocus?.focus?.({ preventScroll: true });
    controlsReturnFocus = null;
  }

  function bindUiAudio(el) {
    if (!el) return;
    el.addEventListener("pointerenter", () => callbacks.onUiHover?.(), { passive: true });
    el.addEventListener("click", () => callbacks.onUiClick?.());
  }

  [
    "btn-start", "btn-continue", "btn-settings", "btn-controls", "btn-exit",
    "pause-resume-btn", "pause-restart-btn", "pause-replay-btn", "pause-settings-btn", "pause-controls-btn", "pause-menu-btn",
    "fail-retry-btn", "fail-replay-btn", "fail-menu-btn", "vic-replay-btn", "vic-menu-btn",
    "settings-close-btn", "settings-cancel-btn", "settings-x-btn",
    "controls-close-btn", "controls-x-btn",
    "cutscene-skip-btn", "hud-mute-btn", "hud-quality-btn", "hud-help-btn", "hud-pause-btn",
  ].forEach((id) => bindUiAudio(document.getElementById(id)));

  document.getElementById("btn-start")?.addEventListener("click", () => callbacks.onStartNew?.());
  continueBtn?.addEventListener("click", () => callbacks.onContinue?.());
  document.getElementById("btn-settings")?.addEventListener("click", () => callbacks.onOpenSettings?.());
  document.getElementById("btn-controls")?.addEventListener("click", openControls);
  document.getElementById("btn-exit")?.addEventListener("click", () => { window.location.href = "index.html"; });

  document.getElementById("pause-resume-btn")?.addEventListener("click", () => callbacks.onResume?.());
  document.getElementById("pause-restart-btn")?.addEventListener("click", () => callbacks.onRestart?.());
  document.getElementById("pause-replay-btn")?.addEventListener("click", () => callbacks.onReplayIntro?.());
  document.getElementById("pause-settings-btn")?.addEventListener("click", () => callbacks.onOpenSettings?.());
  document.getElementById("pause-controls-btn")?.addEventListener("click", openControls);
  document.getElementById("pause-menu-btn")?.addEventListener("click", () => callbacks.onReturnMenu?.());

  document.getElementById("fail-retry-btn")?.addEventListener("click", () => callbacks.onRetryFloor?.());
  document.getElementById("fail-replay-btn")?.addEventListener("click", () => callbacks.onReplayIntro?.());
  document.getElementById("fail-menu-btn")?.addEventListener("click", () => callbacks.onReturnMenu?.());
  document.getElementById("vic-replay-btn")?.addEventListener("click", () => callbacks.onStartNew?.());
  document.getElementById("vic-menu-btn")?.addEventListener("click", () => callbacks.onReturnMenu?.());

  volSlider?.addEventListener("input", previewCurrentSettings);
  musicVolSlider?.addEventListener("input", previewCurrentSettings);
  sfxVolSlider?.addEventListener("input", previewCurrentSettings);
  voiceVolSlider?.addEventListener("input", previewCurrentSettings);
  sensSlider?.addEventListener("input", previewCurrentSettings);
  ptrLockChk?.addEventListener("change", previewCurrentSettings);
  qualSel?.addEventListener("change", previewCurrentSettings);

  document.getElementById("settings-close-btn")?.addEventListener("click", () => {
    const updated = readSettingsForm();
    currentMasterVolume = updated.masterVolume;
    setQualityUI(updated.quality);
    callbacks.onSaveSettings?.(updated);
    closeSettings(false);
  });
  document.getElementById("settings-cancel-btn")?.addEventListener("click", () => closeSettings(true));
  document.getElementById("settings-x-btn")?.addEventListener("click", () => closeSettings(true));

  document.getElementById("controls-close-btn")?.addEventListener("click", closeControls);
  document.getElementById("controls-x-btn")?.addEventListener("click", closeControls);

  hudMuteBtn?.addEventListener("click", () => {
    const res = callbacks.onToggleMute?.();
    if (typeof res === "boolean") setMutedUI(res);
    else setMutedUI(!isMutedLocal);
  });
  hudQualityBtn?.addEventListener("click", () => {
    const nextIdx = (QUALITY_ORDER.indexOf(currentQuality) + 1) % QUALITY_ORDER.length;
    const nextQ = QUALITY_ORDER[nextIdx];
    setQualityUI(nextQ);
    callbacks.onCycleQuality?.(nextQ);
  });
  hudHelpBtn?.addEventListener("click", openControls);
  document.getElementById("hud-pause-btn")?.addEventListener("click", () => {
    if (callbacks.onPause) callbacks.onPause();
    else window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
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
    closeSettings,
    isSettingsOpen,
    openControls,
    closeControls,
    isControlsOpen,
    setMutedUI,
    setQualityUI,
    setStamina,
    showBootError,
    showRadio,
    updateHUD,
  };
}
