// Raycasts from the camera each frame to detect when the player is looking
// at a door within interaction range, shows the "Press E" prompt, and opens
// the terminal for that door type. Also owns pointer-lock lifecycle so the
// terminal (a normal DOM overlay) can release/reacquire the mouse cleanly.

import * as THREE from "three";
import { getDoorRegistry, getExitDoor, setMasterSFXVolume } from "./world.js";
import { getPlayerPosition, getControls, sitAt } from "./player.js";
import * as hud from "./hud.js";
import * as levelManager from "./levelManager.js";
import { isTerminalLockedOut, getLockoutRemainingSeconds, isTerminalOpen, isEditorFocused } from "./puzzleTerminal.js";

const INTERACT_RANGE = 5.5;
const raycaster = new THREE.Raycaster();
const forward = new THREE.Vector3();
const _toDoor = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _cross = new THREE.Vector3();
const _proj = new THREE.Vector3();

// Dirty-check caches to avoid 60 DOM writes/second
let lastPromptKey = "";
let lastMinimapDeg = null;
let lastMinimapLabel = "";
let lastDistText = "";
let lastBeaconKey = "";
let beaconEl = null;
let beaconDistEl = null;
let hudDistEl = null;
let crosshairEl = null;
let minimapArrowEl = null;
let minimapLabelEl = null;

let camera = null;
let openTerminalCallback = null;
let targetedDoorType = null;
let targetedIsExit = false;
let isPaused = false;

export function initInteractions(cam, onOpenDoor) {
  camera = cam;
  openTerminalCallback = onOpenDoor;
  document.addEventListener("keydown", onKeyDown);
  
  // Bind pause menu UI
  const resumeBtn = document.getElementById("resume-btn");
  if (resumeBtn) resumeBtn.addEventListener("click", togglePauseMenu);
  
  const restartBtn = document.getElementById("restart-level-btn");
  if (restartBtn) restartBtn.addEventListener("click", () => {
    // Basic restart: reload page
    window.location.reload();
  });
  
  // We can attach volume slider listener here if we want, or in ambient.js
  const sfxSlider = document.getElementById("sfx-volume-slider");
  if (sfxSlider) {
    sfxSlider.addEventListener("input", (e) => {
      setMasterSFXVolume(parseFloat(e.target.value));
    });
  }
}

export function togglePauseMenu() {
  const pauseMenu = document.getElementById("pause-menu");
  if (!pauseMenu) return;
  
  isPaused = !isPaused;
  if (isPaused) {
    unlockPointer();
    pauseMenu.classList.remove("hidden");
    pauseMenu.classList.add("animate-in");
  } else {
    lockPointer();
    pauseMenu.classList.add("hidden");
    pauseMenu.classList.remove("animate-in");
  }
}

function onKeyDown(e) {
  if (e.code === "Escape") {
    // If terminal is open, puzzleTerminal.js handles closing it.
    // If not open, we toggle pause menu.
    if (!isTerminalOpen || !isTerminalOpen()) {
      togglePauseMenu();
    }
    return;
  }
  
  if (isPaused) return;

  if (e.code !== "KeyE") return;

  // CRITICAL: Ignore interaction key completely if terminal is already open or typing in editor
  if (isTerminalOpen && isTerminalOpen()) return;
  if (isEditorFocused && isEditorFocused()) return;
  const activeEl = document.activeElement;
  if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA" || (activeEl.closest && activeEl.closest(".monaco-editor")))) {
    return;
  }

  if (!targetedDoorType) return;
  if (targetedIsExit) {
    if (levelManager.isLevelComplete && levelManager.isLevelComplete()) {
      if (levelManager.advanceLevel) levelManager.advanceLevel();
    }
  } else {
    if (isTerminalLockedOut && isTerminalLockedOut()) {
      return;
    }
    if (levelManager.isDoorActive && !levelManager.isDoorActive(targetedDoorType)) {
      return;
    }
    const entry = getDoorRegistry()[targetedDoorType];
    if (!entry || !entry.seatPosition) {
      if (openTerminalCallback) openTerminalCallback(targetedDoorType, entry?.roomIndex);
      return;
    }
    sitAt(entry.seatPosition, entry.seatLookAt, () => {
      if (openTerminalCallback) openTerminalCallback(targetedDoorType, entry.roomIndex);
    });
  }
}

export function updateInteractions() {
  if (!camera) return;

  if (!crosshairEl) crosshairEl = document.getElementById("crosshair");
  if (!beaconEl) beaconEl = document.getElementById("objective-beacon");
  if (!beaconDistEl) beaconDistEl = document.getElementById("objective-beacon-dist");
  if (!hudDistEl) hudDistEl = document.getElementById("hud-distance");

  targetedDoorType = null;
  targetedIsExit = false;

  // If terminal is open, hide prompt & waypoint cleanly
  if (isTerminalOpen && isTerminalOpen()) {
    if (lastPromptKey !== "HIDDEN") {
      hud.hideInteractPrompt();
      lastPromptKey = "HIDDEN";
    }
    if (crosshairEl) crosshairEl.classList.remove("targeting");
    if (beaconEl && lastBeaconKey !== "HIDE") {
      beaconEl.classList.add("hidden");
      lastBeaconKey = "HIDE";
    }
    return;
  }

  const playerPos = getPlayerPosition();
  camera.getWorldDirection(forward);
  raycaster.set(camera.position, forward);

  const doors = getDoorRegistry();
  let closest = { dist: Infinity, doorType: null, isExit: false };

  for (const [doorType, entry] of Object.entries(doors)) {
    const dist = playerPos.distanceTo(entry.position);
    if (dist > INTERACT_RANGE) continue;
    _toDoor.copy(entry.position).sub(camera.position).normalize();
    const angle = forward.angleTo(_toDoor);
    if (angle < 0.75 && dist < closest.dist) {
      closest = { dist, doorType, isExit: false };
    }
  }

  const exitDoor = getExitDoor();
  if (exitDoor) {
    const dist = playerPos.distanceTo(exitDoor.position);
    if (dist <= INTERACT_RANGE) {
      _toDoor.copy(exitDoor.position).sub(camera.position).normalize();
      const angle = forward.angleTo(_toDoor);
      if (angle < 0.5 && dist < closest.dist) {
        closest = { dist, doorType: "exit", isExit: true };
      }
    }
  }

  let promptText = null;
  let promptMode = "active";
  let isTargeting = false;

  if (closest.doorType) {
    targetedDoorType = closest.doorType;
    targetedIsExit = closest.isExit;
    if (closest.isExit) {
      if (levelManager.isLevelComplete && levelManager.isLevelComplete()) {
        isTargeting = true;
        promptText = "Press E to advance to the next level";
      } else {
        promptText = "DOOR LOCKED — Complete all 5 sector terminals first";
        promptMode = "locked";
      }
    } else {
      if (isTerminalLockedOut && isTerminalLockedOut()) {
        const rem = getLockoutRemainingSeconds ? getLockoutRemainingSeconds() : 3;
        promptText = `LOCKOUT ACTIVE — Retry in ${rem}s`;
        promptMode = "warning";
      } else {
        const isActive = levelManager.isDoorActive ? levelManager.isDoorActive(closest.doorType) : true;
        if (isActive) {
          isTargeting = true;
          promptText = `Press E to access ${closest.doorType} terminal`;
        } else {
          const activeDoor = levelManager.getActiveDoor ? levelManager.getActiveDoor() : "active";
          promptText = `DOOR LOCKED — Complete ${activeDoor} terminal first`;
          promptMode = "locked";
        }
      }
    }
  }

  // Dirty-checked DOM updates (zero wasted style/layout writes)
  const nextPromptKey = promptText ? `${promptMode}:${promptText}` : "HIDDEN";
  if (nextPromptKey !== lastPromptKey) {
    lastPromptKey = nextPromptKey;
    if (promptText) {
      hud.showInteractPrompt(promptText, promptMode);
    } else {
      hud.hideInteractPrompt();
    }
    if (crosshairEl) crosshairEl.classList.toggle("targeting", isTargeting);
  }

  // --- Minimap / Compass + 3D Objective Beacon Update ---
  updateMinimapAndBeacon(playerPos);
}

const SHORT_NAMES = {
  classification: "CLASS",
  regression: "REGR",
  clustering: "CLUST",
  anomaly: "ANOM",
  mystery: "VAULT",
  exit: "EXIT",
};

function updateMinimapAndBeacon(playerPos) {
  if (!minimapArrowEl) minimapArrowEl = document.getElementById("minimap-arrow");
  if (!minimapLabelEl) minimapLabelEl = document.getElementById("minimap-label");
  if (!camera) return;

  const activeDoorType = levelManager.getActiveDoor ? levelManager.getActiveDoor() : null;
  if (!activeDoorType) return;

  const label = SHORT_NAMES[activeDoorType] || "TARGET";
  if (minimapLabelEl && label !== lastMinimapLabel) {
    lastMinimapLabel = label;
    minimapLabelEl.textContent = label;
  }

  let targetPos = null;
  if (activeDoorType === "exit") {
    const exitDoor = getExitDoor();
    if (exitDoor) targetPos = exitDoor.position;
  } else {
    const doors = getDoorRegistry();
    if (doors[activeDoorType]) {
      targetPos = doors[activeDoorType].position;
    }
  }

  if (!targetPos) return;

  const dx = targetPos.x - playerPos.x;
  const dz = targetPos.z - playerPos.z;
  const distM = Math.max(0, Math.round(Math.hypot(dx, dz)));

  const distText = `${distM}m`;
  if (hudDistEl && distText !== lastDistText) {
    lastDistText = distText;
    hudDistEl.textContent = distText;
  }

  // Zero-alloc signed yaw angle between camera forward and target on XZ plane
  if (minimapArrowEl) {
    _toTarget.set(dx, 0, dz);
    if (_toTarget.lengthSq() > 0.001) {
      _toTarget.normalize();
      camera.getWorldDirection(_camDir);
      _camDir.y = 0;
      _camDir.normalize();
      _cross.crossVectors(_camDir, _toTarget);
      const degrees = Math.round(Math.atan2(_cross.y, _camDir.dot(_toTarget)) * (180 / Math.PI));
      if (degrees !== lastMinimapDeg) {
        lastMinimapDeg = degrees;
        minimapArrowEl.style.transform = `rotate(${degrees}deg)`;
      }
    }
  }

  // Screen-space projected floating objective diamond beacon
  if (beaconEl) {
    if (distM < 5) {
      if (lastBeaconKey !== "HIDE") {
        beaconEl.classList.add("hidden");
        lastBeaconKey = "HIDE";
      }
      return;
    }
    _proj.set(targetPos.x, 3.05, targetPos.z);
    _proj.project(camera);

    const w = window.innerWidth;
    const h = window.innerHeight;
    let sx = (_proj.x * 0.5 + 0.5) * w;
    let sy = (-_proj.y * 0.5 + 0.5) * h;

    // If behind camera, hide cleanly instead of inverting
    if (_proj.z > 1.0) {
      if (lastBeaconKey !== "HIDE") {
        beaconEl.classList.add("hidden");
        lastBeaconKey = "HIDE";
      }
      return;
    }

    // Clamp cleanly inside viewport margin
    sx = Math.round(Math.max(44, Math.min(w - 44, sx)));
    sy = Math.round(Math.max(88, Math.min(h - 90, sy)));

    const key = `${sx},${sy},${distText}`;
    if (key !== lastBeaconKey) {
      lastBeaconKey = key;
      beaconEl.classList.remove("hidden");
      beaconEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%)`;
      if (beaconDistEl) beaconDistEl.textContent = distText;
    }
  }
}

export function unlockPointer() {
  const controls = getControls();
  if (controls && controls.isLocked) controls.unlock();
}

export function lockPointer() {
  const controls = getControls();
  if (controls) controls.lock();
}
