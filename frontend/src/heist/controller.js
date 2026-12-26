// Player Third-Person PC Controller: Buttery camera-relative WASD, smooth acceleration/stop,
// diagonal normalization, multi-iteration wall-sliding, ray-clamped camera occlusion against
// outer wall + central core + partitions/ceiling, dynamic FOV, landing squash, footstep noise cadence,
// crouch toggle, interact face-target transition, and pointer-lock + seamless drag-look fallback.

import { CORE_R, OUTER_R, FLOOR_H, NOISE_RADII } from "./constants.js";
import { playFootstep, playJump, playLandThud } from "./audio.js";

const B = window.BABYLON;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Ray-vs-circle hit distance parameter t in [0..1] for camera collision against the central core. */
function rayCircleT(ax, az, bx, bz, r) {
  const dx = bx - ax;
  const dz = bz - az;
  const a = dx * dx + dz * dz;
  if (a < 1e-6) return 1;
  const b = 2 * (ax * dx + az * dz);
  const c = ax * ax + az * az - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return 1;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) / (2 * a);
  if (t1 >= 0.05 && t1 <= 1) return t1;
  return 1;
}

/** Ray-vs-AABB hit parameter t in [0..1] with wall padding for camera partition occlusion. */
function rayBoxT(ax, az, bx, bz, box, pad = 0.28) {
  const dx = bx - ax;
  const dz = bz - az;
  const minX = box.minX - pad, maxX = box.maxX + pad;
  const minZ = box.minZ - pad, maxZ = box.maxZ + pad;
  let tmin = 0;
  let tmax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (ax < minX || ax > maxX) return 1;
  } else {
    let t1 = (minX - ax) / dx;
    let t2 = (maxX - ax) / dx;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return 1;
  }

  if (Math.abs(dz) < 1e-6) {
    if (az < minZ || az > maxZ) return 1;
  } else {
    let t1 = (minZ - az) / dz;
    let t2 = (maxZ - az) / dz;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return 1;
  }

  return tmin > 0.04 ? tmin : 1;
}

export function createPlayerController(scene, canvas, playerRig, camera, callbacks = {}) {
  const keys = new Set();
  const pos = { x: 0, y: 0, z: -13.6 };
  let jumpY = 0;
  let jumpVel = 0;
  let jumpBuffer = 0;
  let velX = 0;
  let velZ = 0;
  let landingDip = 0;
  let yaw = 0;
  let prevYaw = 0;
  let camYaw = 0;
  let prevCamYaw = 0;
  let camRoll = 0;
  let camPitch = 0.27;
  let camDist = 6.0;
  let smoothedCamDist = 6.0;
  let dragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let stepAccum = 0;
  let bobPhase = 0;
  let noiseRadius = 0;
  let noisePulseTimer = 0;
  let shakeMag = 0;
  let shakeTime = 0;
  let enabled = false;
  let sensitivity = 1.0;
  let crouchToggled = false;
  let interactTimer = 0;
  let interactTarget = null;
  let wasPointerLocked = false;
  let pointerLockAllowed = false; // Opt-in toggle (Settings -> Pointer Lock)
  let padX = 0;
  let padZ = 0;
  let stamina = 100;
  let exhausted = false;
  let hasLookTarget = false;

  // Pre-allocated scratch vectors (zero per-frame allocations!)
  const _desiredCam = new B.Vector3();
  const _camTarget = new B.Vector3();
  const _smoothedTarget = new B.Vector3();
  const _colOut = { x: 0, z: 0 };

  function requestPointerLock() {
    if (!enabled || !pointerLockAllowed) return;
    try {
      if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
        const res = canvas.requestPointerLock();
        if (res && typeof res.catch === "function") res.catch(() => {});
      }
    } catch {
      // graceful fallback to drag look if blocked
    }
  }

  function releasePointerLock() {
    try {
      if (document.pointerLockElement === canvas && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  const onPointerLockChange = () => {
    const locked = document.pointerLockElement === canvas;
    if (wasPointerLocked && !locked && enabled) {
      callbacks.onPointerLockLost?.();
    }
    wasPointerLocked = locked;
  };
  const onPointerLockError = () => { /* graceful drag-look fallback, zero console noise */ };

  const clearHeldInputs = () => {
    keys.clear();
    dragging = false;
    padX = 0;
    padZ = 0;
  };
  const onBlur = () => clearHeldInputs();
  const onVisibilityChange = () => { if (document.hidden) clearHeldInputs(); };
  const onContextMenu = (e) => e.preventDefault();

  const onKeyDown = (e) => {
    if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code) && enabled) {
      e.preventDefault();
    }
    if (e.code === "KeyC" && !e.repeat && enabled) {
      crouchToggled = !crouchToggled;
    }
    if (e.code === "Space" && enabled && !e.repeat) {
      jumpBuffer = 0.14; // Responsive jump input buffering
    }
    keys.add(e.code);
  };
  const onKeyUp = (e) => keys.delete(e.code);

  const onMouseDown = (e) => {
    if (!enabled) return;
    if (pointerLockAllowed && document.pointerLockElement !== canvas) {
      requestPointerLock();
    }
    if (e.button === 0 || e.button === 1 || e.button === 2) {
      dragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    }
  };
  const onMouseUp = () => { dragging = false; };
  const onMouseMove = (e) => {
    if (!enabled) return;
    if (document.pointerLockElement === canvas) {
      camYaw += e.movementX * 0.0028 * sensitivity;
      camPitch = Math.max(-0.08, Math.min(0.84, camPitch + e.movementY * 0.0022 * sensitivity));
    } else if (dragging) {
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      camYaw += dx * 0.0052 * sensitivity;
      camPitch = Math.max(-0.08, Math.min(0.84, camPitch + dy * 0.0042 * sensitivity));
    }
  };
  const onWheel = (e) => {
    if (!enabled) return;
    e.preventDefault();
    // Standard scroll = smooth third-person camera zoom
    const delta = Math.max(-120, Math.min(120, e.deltaY));
    camDist = Math.max(3.4, Math.min(9.5, camDist + delta * 0.0085));
  };

  document.addEventListener("pointerlockchange", onPointerLockChange);
  document.addEventListener("pointerlockerror", onPointerLockError);
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("blur", onBlur);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("mousedown", onMouseDown);
  window.addEventListener("mouseup", onMouseUp);
  window.addEventListener("mousemove", onMouseMove);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onContextMenu);

  function placeOnFloor(floorId, spawn) {
    pos.x = spawn.x;
    pos.z = spawn.z;
    pos.y = floorId * FLOOR_H + 0.08;
    jumpY = 0;
    jumpVel = 0;
    jumpBuffer = 0;
    velX = 0;
    velZ = 0;
    landingDip = 0;
    yaw = spawn.yaw || 0;
    prevYaw = yaw;
    camYaw = yaw;
    prevCamYaw = yaw;
    camRoll = 0;
    smoothedCamDist = camDist;
    stepAccum = 0;
    bobPhase = 0;
    noiseRadius = 0;
    noisePulseTimer = 0;
    shakeMag = 0;
    crouchToggled = false;
    interactTimer = 0;
    interactTarget = null;
    stamina = 100;
    exhausted = false;
    hasLookTarget = false;
    playerRig.root.position.set(pos.x, pos.y, pos.z);
    playerRig.root.rotation.y = yaw;
    const cx = pos.x - Math.sin(camYaw) * Math.cos(camPitch) * camDist;
    const cz = pos.z - Math.cos(camYaw) * Math.cos(camPitch) * camDist;
    const cy = Math.min((floorId + 1) * FLOOR_H - 0.52, pos.y + 1.45 + Math.sin(camPitch) * camDist);
    camera.position.set(cx, cy, cz);
    _camTarget.set(pos.x, pos.y + 1.32, pos.z);
    _smoothedTarget.copyFrom(_camTarget);
    hasLookTarget = true;
    camera.setTarget(_smoothedTarget);
  }

  /** Multi-iteration smooth wall-sliding collision (prevents corner snagging & tunneling!). */
  function resolveCollisions(nx, nz, colliders, allowSouthExit) {
    const pad = 0.42;
    const rCore = CORE_R + 0.62;
    const rOut = OUTER_R - 0.68;

    for (let iter = 0; iter < 2; iter++) {
      // Round circular central elevator core pushout
      const r = Math.hypot(nx, nz);
      if (r < rCore) {
        const s = rCore / Math.max(0.001, r);
        nx *= s; nz *= s;
      }

      // Round circular outer glass curtain-wall containment + bounded exterior plaza exit corridor
      const inExitOpening = allowSouthExit && nz < -OUTER_R + 3.0 && Math.abs(nx) < 5.0;
      const inExteriorPlaza = allowSouthExit && nz <= -OUTER_R + 0.6;
      if (inExteriorPlaza) {
        // Clamp lateral escape corridor so player can NEVER run horizontally out-of-bounds!
        nx = Math.max(-7.4, Math.min(7.4, nx));
        nz = Math.max(-48.5, nz);
      } else if (!inExitOpening) {
        const r2 = Math.hypot(nx, nz);
        if (r2 > rOut) {
          const s = rOut / r2;
          nx *= s; nz *= s;
        }
      }

      for (let i = 0; i < colliders.length; i++) {
        const b = colliders[i];
        if (nx > b.minX - pad && nx < b.maxX + pad && nz > b.minZ - pad && nz < b.maxZ + pad) {
          const dL = Math.abs(nx - (b.minX - pad));
          const dR = Math.abs(b.maxX + pad - nx);
          const dD = Math.abs(nz - (b.minZ - pad));
          const dU = Math.abs(b.maxZ + pad - nz);
          const m = Math.min(dL, dR, dD, dU);
          if (m === dL) nx = b.minX - pad;
          else if (m === dR) nx = b.maxX + pad;
          else if (m === dD) nz = b.minZ - pad;
          else nz = b.maxZ + pad;
        }
      }
    }

    _colOut.x = nx;
    _colOut.z = nz;
    return _colOut;
  }

  function triggerCollectAnim(tx, tz, duration = 0.72) {
    interactTimer = duration;
    interactTarget = { x: tx, z: tz };
    crouchToggled = false;
  }

  function triggerShake(amount = 0.14) {
    shakeMag = Math.max(shakeMag, Math.min(0.32, amount));
  }

  function update(dt, floorId, colliders, coverBoxes, options = {}) {
    if (!enabled) return { moved: false, speed: 0, noiseRadius: 0, emittedNoise: 0, stepped: false, turnRate: 0, stamina, exhausted };

    const allowSouthExit = Boolean(options.allowSouthExit);
    const surface = options.surface || (allowSouthExit && pos.z < -OUTER_R ? "asphalt" : "stone");
    const floorBaseY = floorId * FLOOR_H + 0.08;

    // Buffered jump trigger
    if (jumpBuffer > 0) jumpBuffer = Math.max(0, jumpBuffer - dt);
    if (jumpBuffer > 0 && jumpY <= 0.01 && interactTimer <= 0) {
      jumpBuffer = 0;
      jumpVel = 6.9;
      crouchToggled = false;
      playerRig.triggerSquash?.(-0.14);
      playJump();
    }

    // Jump vertical arc physics with tactile landing squash/recovery + audible landing pulse
    let landedThisFrame = false;
    if (jumpY > 0 || jumpVel > 0) {
      jumpVel -= 18.5 * dt;
      jumpY += jumpVel * dt;
      if (jumpY <= 0) {
        const impact = Math.abs(jumpVel);
        jumpY = 0;
        jumpVel = 0;
        if (impact > 3.0) {
          landingDip = -0.17;
          playerRig.triggerSquash?.(Math.min(0.32, impact * 0.036));
          playLandThud(Math.min(1.3, impact / 6.2), surface);
          noiseRadius = Math.max(noiseRadius, NOISE_RADII.jumpLand);
          noisePulseTimer = 0.45;
          landedThisFrame = true;
        }
      }
    }
    landingDip *= Math.exp(-13 * dt);
    if (noisePulseTimer > 0) {
      noisePulseTimer = Math.max(0, noisePulseTimer - dt);
      if (noisePulseTimer === 0) noiseRadius = 0;
    }

    // Decay subtle impact shake
    if (shakeMag > 0.001) {
      shakeTime += dt;
      shakeMag *= Math.exp(-9.5 * dt);
    } else {
      shakeMag = 0;
    }

    // Smooth data-collection interact animation & face-target transition
    if (interactTimer > 0) {
      interactTimer -= dt;
      velX *= Math.exp(-18 * dt);
      velZ *= Math.exp(-18 * dt);
      if (interactTarget) {
        const ty = Math.atan2(interactTarget.x - pos.x, interactTarget.z - pos.z);
        yaw += wrapAngle(ty - yaw) * Math.min(1, dt * 15);
      }
      pos.y = floorBaseY + jumpY;
      playerRig.root.position.set(pos.x, pos.y, pos.z);
      playerRig.root.rotation.y = yaw;
      playerRig.animate(dt, "interact", 0, 0);

      // Keep camera gently framing player + target during extract
      const cx = pos.x - Math.sin(camYaw) * Math.cos(camPitch) * smoothedCamDist;
      const cz = pos.z - Math.cos(camYaw) * Math.cos(camPitch) * smoothedCamDist;
      const cy = Math.min((floorId + 1) * FLOOR_H - 0.52, pos.y + 1.32 + Math.sin(camPitch) * smoothedCamDist);
      _desiredCam.set(cx, cy, cz);
      B.Vector3.LerpToRef(camera.position, _desiredCam, 1 - Math.exp(-10 * dt), camera.position);
      _camTarget.set(
        interactTarget ? pos.x * 0.72 + interactTarget.x * 0.28 : pos.x,
        pos.y + 1.24,
        interactTarget ? pos.z * 0.72 + interactTarget.z * 0.28 : pos.z
      );
      camera.setTarget(_camTarget);
      return { moved: false, speed: 0, isCrouching: false, isRunning: false, isHidden: false, isCollecting: true, noiseRadius: 0, emittedNoise: 0, stepped: false, turnRate: 0, stamina, exhausted };
    }

    const padMag = Math.hypot(padX, padZ);
    const wantsShift = keys.has("ShiftLeft") || keys.has("ShiftRight") || padMag > 0.78;
    const isCrouching = (crouchToggled || keys.has("ControlLeft") || keys.has("ControlRight")) && jumpY <= 0.01 && !(wantsShift && !exhausted);
    if (wantsShift && !exhausted) crouchToggled = false;

    let fIn = padZ;
    let rIn = padX;
    if (keys.has("KeyW") || keys.has("ArrowUp")) fIn += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) fIn -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) rIn += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) rIn -= 1;
    const rawMag = Math.hypot(fIn, rIn);
    if (rawMag > 1) { fIn /= rawMag; rIn /= rawMag; }

    // Balanced sprint stamina so players can break LOS, NOT kite guards forever!
    const isSprintingNow = wantsShift && !isCrouching && !exhausted && rawMag > 0.05;
    if (isSprintingNow) {
      const drain = allowSouthExit ? 11.5 : 22.0;
      stamina = Math.max(0, stamina - drain * dt);
      if (stamina <= 0.01) exhausted = true;
    } else {
      const recharge = isCrouching ? 27.0 : rawMag < 0.05 ? 24.0 : 17.5;
      stamina = Math.min(100, stamina + recharge * dt);
      if (exhausted && stamina >= 28) exhausted = false;
    }
    const isRunning = isSprintingNow;

    const fwdX = Math.sin(camYaw);
    const fwdZ = Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);

    let mx = fwdX * fIn + rightX * rIn;
    let mz = fwdZ * fIn + rightZ * rIn;
    const mag = Math.hypot(mx, mz);
    let targetVX = 0;
    let targetVZ = 0;
    let targetSpd = 0;

    if (mag > 0.01) {
      mx /= mag; mz /= mag;
      // Player running speed (7.3 m/s, escape 8.1 m/s) stays faster than all floor guards (5.2–5.95 m/s)
      targetSpd = isCrouching ? 2.9 : isRunning ? (allowSouthExit ? 8.1 : 7.3) : 4.6;
      const inputStrength = Math.min(1, rawMag);
      targetVX = mx * targetSpd * inputStrength;
      targetVZ = mz * targetSpd * inputStrength;

      const targetYaw = Math.atan2(mx, mz);
      yaw += wrapAngle(targetYaw - yaw) * (1 - Math.exp(-15.5 * dt));
    }

    const turnRate = Math.max(-5.5, Math.min(5.5, wrapAngle(yaw - prevYaw) / Math.max(0.008, dt)));
    prevYaw = yaw;

    // Silky acceleration & snappy stop so stealth cornering never skates!
    const accelRate = mag > 0.01 ? 16.5 : 23.0;
    const alphaV = 1 - Math.exp(-accelRate * dt);
    velX += (targetVX - velX) * alphaV;
    velZ += (targetVZ - velZ) * alphaV;
    const speed = Math.hypot(velX, velZ);
    let animMode = jumpY > 0.05 ? "jump" : isCrouching ? "crouch" : "idle";
    let stepped = false;

    if (speed > 0.08) {
      const next = resolveCollisions(pos.x + velX * dt, pos.z + velZ * dt, colliders, allowSouthExit);
      pos.x = next.x;
      pos.z = next.z;

      animMode = jumpY > 0.05 ? "jump" : isCrouching ? "crouch" : isRunning ? "run" : "walk";
      bobPhase += dt * (isRunning ? 12.2 : isCrouching ? 5.6 : 8.4);

      if (jumpY <= 0.02) {
        const cadence = isRunning ? 3.0 : isCrouching ? 1.3 : 2.1;
        stepAccum += dt * cadence * Math.min(1.05, speed / Math.max(1, targetSpd || 4.6));
        if (stepAccum >= 1) {
          stepAccum = 0;
          stepped = true;
          playFootstep(animMode, surface);
          const nr = isCrouching ? NOISE_RADII.crouch : isRunning ? (allowSouthExit ? NOISE_RADII.escape : NOISE_RADII.run) : NOISE_RADII.walk;
          noiseRadius = nr;
          noisePulseTimer = nr > 0 ? 0.36 : 0;
          callbacks.onFootstep?.({ mode: animMode, x: pos.x, z: pos.z, noiseRadius: nr });
        }
      }
    } else if (mag <= 0.01) {
      velX = 0;
      velZ = 0;
    }

    // Cover proximity detection (player crouched near core or solid cover box -> HIDDEN!)
    let nearCover = Math.hypot(pos.x, pos.z) < CORE_R + 1.55;
    if (!nearCover) {
      for (let i = 0; i < coverBoxes.length; i++) {
        const b = coverBoxes[i];
        if (pos.x > b.minX - 1.2 && pos.x < b.maxX + 1.2 && pos.z > b.minZ - 1.2 && pos.z < b.maxZ + 1.2) {
          nearCover = true;
          break;
        }
      }
    }
    const isHidden = isCrouching && nearCover;

    pos.y = floorBaseY + jumpY;
    playerRig.root.position.set(pos.x, pos.y, pos.z);
    playerRig.root.rotation.y = yaw;
    playerRig.setRingMode?.(isHidden ? "hidden" : "default");
    playerRig.animate(dt, animMode, speed, turnRate);

    // Subtle dynamic FOV: wider during sprint/escape, tighter while sneaking crouched
    const targetFov = isRunning && speed > 4.2 ? (allowSouthExit ? 1.04 : 0.96) : isCrouching ? 0.85 : 0.89;
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-8.5 * dt));

    // Subtle yaw-turn banking roll
    const camYawRate = Math.max(-2.6, Math.min(2.6, wrapAngle(camYaw - prevCamYaw) / Math.max(0.008, dt)));
    prevCamYaw = camYaw;
    camRoll += (-camYawRate * 0.012 - camRoll) * (1 - Math.exp(-10 * dt));

    const crouchCamDrop = isCrouching ? -0.34 : 0;
    const headBob = speed > 0.35 && jumpY <= 0.02 ? Math.sin(bobPhase) * (isRunning ? 0.055 : 0.022) : 0;
    const lookAtY = floorBaseY + 1.24 + crouchCamDrop + jumpY * 0.45 + landingDip * 0.65;

    const effBaseDist = allowSouthExit ? Math.min(camDist, 7.6) : camDist;
    const dirX = -Math.sin(camYaw) * Math.cos(camPitch);
    const dirZ = -Math.cos(camYaw) * Math.cos(camPitch);
    const rawCX = pos.x + dirX * effBaseDist;
    const rawCZ = pos.z + dirZ * effBaseDist;

    // ── Camera Collision Clamping (outer glass wall + central core + room partitions!)
    let bestT = 1.0;
    if (!allowSouthExit || pos.z > -OUTER_R + 3.0) {
      // 1) Central circular elevator core occlusion
      bestT = Math.min(bestT, rayCircleT(pos.x, pos.z, rawCX, rawCZ, CORE_R + 0.48));
      // 2) Tall room partitions / racks / cover walls (skip low desks so camera can look over!)
      for (let i = 0; i < colliders.length; i++) {
        const b = colliders[i];
        if ((b.height || 0) >= 1.9) {
          bestT = Math.min(bestT, rayBoxT(pos.x, pos.z, rawCX, rawCZ, b, 0.28));
        }
      }
    }

    let safeDist = Math.max(1.85, effBaseDist * bestT);
    const minY = floorBaseY + 0.46;
    const maxY = (floorId + 1) * FLOOR_H - 0.52;
    const baseCamY = pos.y + 1.32 + crouchCamDrop + landingDip * 0.45 + headBob;
    const sinP = Math.sin(camPitch);
    // Pull camera distance IN smoothly when looking up against ceiling so camera never squashes onto Aria's head!
    if (sinP > 0.05 && baseCamY + sinP * safeDist > maxY) {
      const ceilDist = (maxY - baseCamY) / sinP;
      safeDist = Math.max(1.9, Math.min(safeDist, ceilDist));
    }

    // Asymmetric occlusion smoothing: pull IN fast (no wall clipping!), glide OUT gently
    const distRate = safeDist < smoothedCamDist ? 18.0 : 5.8;
    smoothedCamDist += (safeDist - smoothedCamDist) * (1 - Math.exp(-distRate * dt));

    let cx = pos.x + dirX * smoothedCamDist;
    let cz = pos.z + dirZ * smoothedCamDist;

    // Outer circular glass wall clamp (keeps camera neatly inside the round HQ unless escaping south!)
    if (!allowSouthExit && pos.z > -OUTER_R + 1.0) {
      const cr = Math.hypot(cx, cz);
      if (cr > OUTER_R - 0.92) {
        const s = (OUTER_R - 0.92) / cr;
        cx *= s; cz *= s;
      }
    }

    const rawCY = baseCamY + sinP * smoothedCamDist;
    const cy = Math.max(minY, Math.min(maxY, rawCY));

    const sx = shakeMag > 0 ? Math.sin(shakeTime * 54) * shakeMag : 0;
    const sy = shakeMag > 0 ? Math.cos(shakeTime * 46) * shakeMag * 0.65 : 0;

    const camAlpha = 1 - Math.exp(-14.5 * dt);
    _desiredCam.set(cx + sx, cy + sy, cz);
    B.Vector3.LerpToRef(camera.position, _desiredCam, camAlpha, camera.position);
    _camTarget.set(pos.x, lookAtY, pos.z);
    if (!hasLookTarget) { _smoothedTarget.copyFrom(_camTarget); hasLookTarget = true; }
    else B.Vector3.LerpToRef(_smoothedTarget, _camTarget, 1 - Math.exp(-20.0 * dt), _smoothedTarget);
    camera.setTarget(_smoothedTarget);
    camera.rotation.z = camRoll;

    return {
      moved: mag > 0.01,
      speed,
      isCrouching,
      isRunning,
      isJumping: jumpY > 0.05,
      isHidden,
      stepped,
      landed: landedThisFrame,
      noiseRadius,
      emittedNoise: noiseRadius > 0 ? Math.min(1, noiseRadius / NOISE_RADII.run) : 0,
      turnRate,
      stamina,
      exhausted,
    };
  }

  return {
    pos,
    getYaw: () => yaw,
    getCamYaw: () => camYaw,
    getNoiseRadius: () => noiseRadius,
    placeOnFloor,
    requestPointerLock,
    releasePointerLock,
    triggerCollectAnim,
    triggerShake,
    setPadVector(dx, dz) { padX = dx; padZ = dz; },
    triggerJump() {
      if (enabled && jumpY <= 0.01 && interactTimer <= 0) {
        jumpBuffer = 0.14;
      }
    },
    setPointerLockEnabled(v) {
      pointerLockAllowed = Boolean(v);
      if (!pointerLockAllowed) releasePointerLock();
      else requestPointerLock();
    },
    isPointerLockEnabled: () => pointerLockAllowed,
    isCollecting: () => interactTimer > 0,
    setEnabled(v) {
      enabled = v;
      if (!v) {
        keys.clear();
        dragging = false;
        velX = 0;
        velZ = 0;
        noiseRadius = 0;
        releasePointerLock();
      }
    },
    setSensitivity(s) { sensitivity = Math.max(0.3, Math.min(2.5, s)); },
    update,
    getStamina: () => stamina,
    isExhausted: () => exhausted,
    dispose() {
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      document.removeEventListener("pointerlockerror", onPointerLockError);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("mousemove", onMouseMove);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onContextMenu);
    },
  };
}
