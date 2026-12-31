// BlackVault — Realistic Third-Person Player Controller & 8-Mode Contextual Camera
// Smooth human inertia (natural accel/decel, zero skating, foot-sync speedRatio, turn damping),
// physical elevator cabin entry/exit/ride collision, walkable rooftop containment,
// and seamless cinematic camera transitions across ALL 8 contexts without fighting player control:
//   NORMAL | CORRIDOR | BUILDING_ENTRY | ELEVATOR_APPROACH | ELEVATOR_INSIDE | ELEVATOR_MOVING | ELEVATOR_EXIT | ROOFTOP

import { CORE_R, OUTER_R, FLOOR_H, ROOF_Y, NOISE_RADII } from "./constants.js";
import { playFootstep, playJump, playLandThud } from "./audio.js";
import { CABIN_BOUNDS, CABIN_DOOR_Z, isInsideElevatorCabin, isApproachingElevator } from "./elevator.js";

const B = window.BABYLON;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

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
  return t1 >= 0.05 && t1 <= 1 ? t1 : 1;
}

function rayBoxT(ax, az, bx, bz, box, pad = 0.28) {
  const dx = bx - ax;
  const dz = bz - az;
  const minX = box.minX - pad, maxX = box.maxX + pad;
  const minZ = box.minZ - pad, maxZ = box.maxZ + pad;
  let tmin = 0, tmax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (ax < minX || ax > maxX) return 1;
  } else {
    let t1 = (minX - ax) / dx, t2 = (maxX - ax) / dx;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return 1;
  }
  if (Math.abs(dz) < 1e-6) {
    if (az < minZ || az > maxZ) return 1;
  } else {
    let t1 = (minZ - az) / dz, t2 = (maxZ - az) / dz;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return 1;
  }
  return tmin > 0.04 ? tmin : 1;
}

const CAMERA_PROFILES = {
  NORMAL:            { dist: 5.5, pitch: 0.19, fov: 0.84, shOff: 0.34, lookY: 1.44, damp: 9.0 },
  CORRIDOR:          { dist: 4.5, pitch: 0.16, fov: 0.82, shOff: 0.28, lookY: 1.44, damp: 8.0 },
  BUILDING_ENTRY:    { dist: 6.9, pitch: 0.17, fov: 0.88, shOff: 0.26, lookY: 1.50, damp: 5.5 },
  ELEVATOR_APPROACH: { dist: 4.9, pitch: 0.14, fov: 0.80, shOff: 0.14, lookY: 1.46, damp: 6.5 },
  ELEVATOR_INSIDE:   { dist: 2.35, pitch: 0.08, fov: 0.92, shOff: 0.10, lookY: 1.42, damp: 10.5 },
  ELEVATOR_MOVING:   { dist: 2.45, pitch: 0.07, fov: 0.90, shOff: 0.08, lookY: 1.40, damp: 8.0 },
  ELEVATOR_EXIT:     { dist: 5.4, pitch: 0.18, fov: 0.85, shOff: 0.30, lookY: 1.44, damp: 6.5 },
  ROOFTOP:           { dist: 7.4, pitch: 0.25, fov: 0.90, shOff: 0.28, lookY: 1.48, damp: 5.5 },
};

function surfaceHeightAt(floorId, x, z, cabinY = null) {
  if (cabinY !== null && isInsideElevatorCabin(x, z)) return cabinY;
  if (floorId >= 5) {
    // Rooftop helipad is raised 0.15m above outer deck!
    return Math.hypot(x, z) < 9.2 ? ROOF_Y + 1.55 : ROOF_Y + 1.40;
  }
  return floorId * FLOOR_H + 0.10;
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
  let camPitch = 0.19;
  let userZoomOffset = 0;
  let smoothedCamDist = 5.5;
  let curProfile = { ...CAMERA_PROFILES.NORMAL };
  let cameraMode = "NORMAL";
  let exitTimer = 0;
  let wasInsideCabin = false;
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
  let pointerLockAllowed = false;
  let padX = 0;
  let padZ = 0;
  let stamina = 100;
  let exhausted = false;
  let hasLookTarget = false;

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
    } catch {}
  }

  function releasePointerLock() {
    try {
      if (document.pointerLockElement === canvas && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {}
  }

  const onPointerLockChange = () => {
    const locked = document.pointerLockElement === canvas;
    if (wasPointerLocked && !locked && enabled) callbacks.onPointerLockLost?.();
    wasPointerLocked = locked;
  };
  const onPointerLockError = () => {};
  const clearHeldInputs = () => { keys.clear(); dragging = false; padX = 0; padZ = 0; };
  const onBlur = () => clearHeldInputs();
  const onVisibilityChange = () => { if (document.hidden) clearHeldInputs(); };
  const onContextMenu = (e) => e.preventDefault();

  const onKeyDown = (e) => {
    if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code) && enabled) e.preventDefault();
    if (e.code === "KeyC" && !e.repeat && enabled) crouchToggled = !crouchToggled;
    if (e.code === "Space" && enabled && !e.repeat) jumpBuffer = 0.14;
    keys.add(e.code);
  };
  const onKeyUp = (e) => keys.delete(e.code);

  const onPointerDown = (e) => {
    if (!enabled) return;
    if (pointerLockAllowed && document.pointerLockElement !== canvas) requestPointerLock();
    if (e.button === 0 || e.button === 1 || e.button === 2 || e.pointerType === "touch") {
      dragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    }
  };
  const onPointerUp = () => { dragging = false; };
  const onPointerMove = (e) => {
    if (!enabled) return;
    if (document.pointerLockElement === canvas) {
      camYaw += e.movementX * 0.0026 * sensitivity;
      camPitch = Math.max(-0.08, Math.min(0.80, camPitch + e.movementY * 0.0020 * sensitivity));
    } else if (dragging) {
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      camYaw += dx * 0.0048 * sensitivity;
      camPitch = Math.max(-0.08, Math.min(0.80, camPitch + dy * 0.0038 * sensitivity));
    }
  };
  const onWheel = (e) => {
    if (!enabled) return;
    e.preventDefault();
    const dx = Math.max(-140, Math.min(140, e.deltaX || 0));
    const dy = Math.max(-140, Math.min(140, e.deltaY || 0));
    if (!e.ctrlKey && (e.shiftKey || Math.abs(dx) > Math.abs(dy) * 0.45)) {
      camYaw += dx * 0.0044 * sensitivity;
      camPitch = Math.max(-0.08, Math.min(0.80, camPitch + dy * 0.0026 * sensitivity));
    } else {
      userZoomOffset = Math.max(-2.0, Math.min(3.8, userZoomOffset + dy * 0.008));
    }
  };

  if (canvas?.style) canvas.style.touchAction = "none";
  document.addEventListener("pointerlockchange", onPointerLockChange);
  document.addEventListener("pointerlockerror", onPointerLockError);
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("blur", onBlur);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onContextMenu);

  function placeOnFloor(floorId, spawn, snapCam = true) {
    pos.x = spawn.x;
    pos.z = spawn.z;
    pos.y = surfaceHeightAt(floorId, pos.x, pos.z);
    jumpY = 0; jumpVel = 0; jumpBuffer = 0;
    velX = 0; velZ = 0; landingDip = 0;
    yaw = spawn.yaw || 0; prevYaw = yaw;
    camYaw = yaw; prevCamYaw = yaw;
    camRoll = 0;
    wasInsideCabin = isInsideElevatorCabin(pos.x, pos.z);
    cameraMode = floorId >= 5 ? "ROOFTOP" : "NORMAL";
    curProfile = { ...CAMERA_PROFILES[cameraMode] };
    camPitch = curProfile.pitch;
    smoothedCamDist = curProfile.dist;
    stepAccum = 0; bobPhase = 0; noiseRadius = 0; noisePulseTimer = 0;
    shakeMag = 0; crouchToggled = false; interactTimer = 0; interactTarget = null;
    stamina = 100; exhausted = false;
    playerRig.root.position.set(pos.x, pos.y, pos.z);
    playerRig.root.rotation.y = yaw;
    if (snapCam) {
      const cx = pos.x - Math.sin(camYaw) * Math.cos(camPitch) * curProfile.dist;
      const cz = pos.z - Math.cos(camYaw) * Math.cos(camPitch) * curProfile.dist;
      const cy = pos.y + 1.40 + Math.sin(camPitch) * curProfile.dist;
      camera.position.set(cx, floorId >= 5 ? cy : Math.min((floorId + 1) * FLOOR_H - 0.52, cy), cz);
      _camTarget.set(pos.x, pos.y + curProfile.lookY, pos.z);
      _smoothedTarget.copyFrom(_camTarget);
      hasLookTarget = true;
      camera.setTarget(_smoothedTarget);
      camera.fov = curProfile.fov;
    }
  }

  /** Smooth multi-iteration collision with real elevator cabin entry/door lock & rooftop containment! */
  function resolveCollisions(nx, nz, floorId, colliders, allowSouthExit, elev) {
    const pad = 0.40;
    const doorsOpen = Boolean(elev?.isDoorsPassable);
    const insideNow = isInsideElevatorCabin(pos.x, pos.z);
    const inDoorSlot = Math.abs(nx) < 1.24;

    for (let iter = 0; iter < 2; iter++) {
      // 1) If player is INSIDE the elevator cabin, contain cleanly to cabin interior walls!
      if (insideNow) {
        nx = Math.max(CABIN_BOUNDS.minX, Math.min(CABIN_BOUNDS.maxX, nx));
        nz = Math.max(CABIN_BOUNDS.minZ, nz);
        if (!doorsOpen || !inDoorSlot) {
          nz = Math.min(CABIN_BOUNDS.maxZ - 0.08, nz);
        }
        continue;
      }

      // 2) If outside and doors are OPEN right at the North shaft portal, allow stepping IN seamlessly!
      const steppingIn = doorsOpen && inDoorSlot && nz > 1.60 && nz < CORE_R + 1.4;
      if (!steppingIn) {
        // Central circular elevator core pushout (skips rooftop if player steps out of pavilion at North side)
        const coreRad = floorId >= 5 ? 0 : CORE_R + 0.62;
        if (coreRad > 0) {
          const r = Math.hypot(nx, nz);
          if (r < coreRad) {
            const s = coreRad / Math.max(0.001, r);
            nx *= s; nz *= s;
          }
        }
      }

      // 3) Outer circular glass curtain wall / rooftop parapet containment
      const inExitOpening = floorId === 0 && allowSouthExit && nz < -OUTER_R + 3.0 && Math.abs(nx) < 5.0;
      const inExteriorPlaza = floorId === 0 && allowSouthExit && nz <= -OUTER_R + 0.6;
      if (inExteriorPlaza) {
        nx = Math.max(-7.4, Math.min(7.4, nx));
        nz = Math.max(-48.5, nz);
      } else if (!inExitOpening) {
        const rOut = floorId >= 5 ? OUTER_R - 0.95 : OUTER_R - 0.68;
        const r2 = Math.hypot(nx, nz);
        if (r2 > rOut) {
          const s = rOut / r2;
          nx *= s; nz *= s;
        }
      }

      // 4) Rooftop H145 parked helicopter keep-out + bulkhead pavilion
      if (floorId >= 5) {
        const hr = Math.hypot(nx, nz);
        if (hr < 3.6) {
          const s = 3.6 / Math.max(0.01, hr);
          nx *= s; nz *= s;
        }
      }

      // 5) Interior solid props/furniture/walls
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

  function detectCameraMode(floorId, insideCabin, elev) {
    if (insideCabin) {
      return elev?.isMoving ? "ELEVATOR_MOVING" : "ELEVATOR_INSIDE";
    }
    if (exitTimer > 0) return "ELEVATOR_EXIT";
    if (floorId >= 5) return "ROOFTOP";
    if (floorId === 0 && pos.z < -OUTER_R + 7.5) return "BUILDING_ENTRY";
    if (isApproachingElevator(pos.x, pos.z) && elev?.doorOpen > 0.05) return "ELEVATOR_APPROACH";
    if (isApproachingElevator(pos.x, pos.z)) return "ELEVATOR_APPROACH";
    if (Math.abs(pos.x) > 8.4) return "CORRIDOR";
    return "NORMAL";
  }

  function triggerCollectAnim(tx, tz, duration = 0.72) {
    interactTimer = duration;
    interactTarget = { x: tx, z: tz };
    crouchToggled = false;
  }

  function triggerShake(amount = 0.14) {
    shakeMag = Math.max(shakeMag, Math.min(0.28, amount));
  }

  function update(dt, floorId, colliders, coverBoxes, options = {}) {
    if (!enabled) return { moved: false, speed: 0, noiseRadius: 0, emittedNoise: 0, stepped: false, turnRate: 0, stamina, exhausted, cameraMode };

    const allowSouthExit = Boolean(options.allowSouthExit);
    const elev = options.elevator || null;
    const insideCabin = isInsideElevatorCabin(pos.x, pos.z);
    if (wasInsideCabin && !insideCabin) exitTimer = 1.4;
    wasInsideCabin = insideCabin;
    if (exitTimer > 0) exitTimer = Math.max(0, exitTimer - dt);

    const surface = insideCabin ? "stone" : (options.surface || (allowSouthExit && pos.z < -OUTER_R ? "asphalt" : "stone"));
    const floorBaseY = surfaceHeightAt(floorId, pos.x, pos.z, elev?.floorTopY ?? null);

    // Trackpad-friendly Q / R gentle orbit
    if (keys.has("KeyQ")) camYaw -= 1.75 * sensitivity * dt;
    if (keys.has("KeyR")) camYaw += 1.75 * sensitivity * dt;

    if (jumpBuffer > 0) jumpBuffer = Math.max(0, jumpBuffer - dt);
    if (jumpBuffer > 0 && jumpY <= 0.01 && !insideCabin && interactTimer <= 0) {
      jumpBuffer = 0;
      jumpVel = 6.6;
      crouchToggled = false;
      playerRig.triggerSquash?.(-0.10);
      playJump();
    }

    let landedThisFrame = false;
    if (jumpY > 0 || jumpVel > 0) {
      jumpVel -= 18.5 * dt;
      jumpY += jumpVel * dt;
      if (jumpY <= 0) {
        const impact = Math.abs(jumpVel);
        jumpY = 0; jumpVel = 0;
        if (impact > 3.0) {
          landingDip = -0.14;
          playerRig.triggerSquash?.(Math.min(0.24, impact * 0.028));
          playLandThud(Math.min(1.1, impact / 6.4), surface);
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
    if (shakeMag > 0.001) { shakeTime += dt; shakeMag *= Math.exp(-9.5 * dt); } else shakeMag = 0;

    // Smooth interact face-target transition
    if (interactTimer > 0) {
      interactTimer -= dt;
      velX *= Math.exp(-18 * dt);
      velZ *= Math.exp(-18 * dt);
      if (interactTarget) {
        const ty = Math.atan2(interactTarget.x - pos.x, interactTarget.z - pos.z);
        yaw += wrapAngle(ty - yaw) * Math.min(1, dt * 12);
      }
      pos.y = floorBaseY + jumpY;
      playerRig.root.position.set(pos.x, pos.y, pos.z);
      playerRig.root.rotation.y = yaw;
      playerRig.animate(dt, "interact", 0, 0);
      return { moved: false, speed: 0, isCrouching: false, isRunning: false, isHidden: false, isCollecting: true, noiseRadius: 0, emittedNoise: 0, stepped: false, turnRate: 0, stamina, exhausted, cameraMode };
    }

    const padMag = Math.hypot(padX, padZ);
    const wantsShift = keys.has("ShiftLeft") || keys.has("ShiftRight") || padMag > 0.78;
    const isCrouching = (crouchToggled || keys.has("ControlLeft") || keys.has("ControlRight")) && jumpY <= 0.01 && !(wantsShift && !exhausted);
    if (wantsShift && !exhausted) crouchToggled = false;

    let fIn = padZ, rIn = padX;
    if (keys.has("KeyW") || keys.has("ArrowUp")) fIn += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) fIn -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) rIn += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) rIn -= 1;
    const rawMag = Math.hypot(fIn, rIn);
    if (rawMag > 1) { fIn /= rawMag; rIn /= rawMag; }

    // Freeze lateral movement gently only if cabin is mid-transit (no wall-clipping during lift!)
    const canWalk = !(insideCabin && elev?.isMoving);
    const isSprintingNow = canWalk && wantsShift && !isCrouching && !exhausted && !insideCabin && rawMag > 0.05;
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

    const fwdX = Math.sin(camYaw), fwdZ = Math.cos(camYaw);
    const rightX = Math.cos(camYaw), rightZ = -Math.sin(camYaw);
    let mx = fwdX * fIn + rightX * rIn;
    let mz = fwdZ * fIn + rightZ * rIn;
    const mag = Math.hypot(mx, mz);
    let targetVX = 0, targetVZ = 0, targetSpd = 0;

    if (canWalk && mag > 0.01) {
      mx /= mag; mz /= mag;
      targetSpd = isCrouching ? 2.4 : isRunning ? (allowSouthExit ? 7.6 : 6.4) : (insideCabin ? 2.2 : 3.5);
      const inputStrength = Math.min(1, rawMag);
      targetVX = mx * targetSpd * inputStrength;
      targetVZ = mz * targetSpd * inputStrength;
      const targetYaw = Math.atan2(mx, mz);
      yaw += wrapAngle(targetYaw - yaw) * (1 - Math.exp(-11.5 * dt));
    }

    const turnRate = Math.max(-4.5, Math.min(4.5, wrapAngle(yaw - prevYaw) / Math.max(0.008, dt)));
    prevYaw = yaw;

    // Grounded human acceleration / deceleration (no robotic snapping, no ice-skating!)
    const accelRate = mag > 0.01 && canWalk ? 10.5 : 13.5;
    const alphaV = 1 - Math.exp(-accelRate * dt);
    velX += (targetVX - velX) * alphaV;
    velZ += (targetVZ - velZ) * alphaV;
    const speed = Math.hypot(velX, velZ);
    let animMode = jumpY > 0.05 ? "jump" : isCrouching ? "crouch" : "idle";
    let stepped = false;

    if (speed > 0.06) {
      const next = resolveCollisions(pos.x + velX * dt, pos.z + velZ * dt, floorId, colliders, allowSouthExit, elev);
      pos.x = next.x;
      pos.z = next.z;
      animMode = jumpY > 0.05 ? "jump" : isCrouching ? "crouch" : (speed > 4.4 && isRunning) ? "run" : "walk";
      bobPhase += dt * (isRunning ? 10.8 : isCrouching ? 5.2 : 7.4);

      if (jumpY <= 0.02) {
        const cadence = isRunning ? 2.75 : isCrouching ? 1.25 : 1.95;
        stepAccum += dt * cadence * Math.min(1.05, speed / Math.max(1, targetSpd || 3.5));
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
      velX = 0; velZ = 0;
    }

    let nearCover = !insideCabin && floorId < 5 && Math.hypot(pos.x, pos.z) < CORE_R + 1.55;
    if (!nearCover && !insideCabin && floorId < 5) {
      for (let i = 0; i < coverBoxes.length; i++) {
        const b = coverBoxes[i];
        if (pos.x > b.minX - 1.2 && pos.x < b.maxX + 1.2 && pos.z > b.minZ - 1.2 && pos.z < b.maxZ + 1.2) {
          nearCover = true; break;
        }
      }
    }
    const isHidden = isCrouching && nearCover;

    pos.y = floorBaseY + jumpY;
    playerRig.root.position.set(pos.x, pos.y, pos.z);
    playerRig.root.rotation.y = yaw;
    playerRig.setRingMode?.(isHidden ? "hidden" : "default");
    playerRig.animate(dt, animMode, speed, turnRate);

    // ── 8-Mode Contextual Camera Blending (smooth, zero clipping, never fights user look!) ──
    cameraMode = detectCameraMode(floorId, insideCabin, elev);
    const goal = CAMERA_PROFILES[cameraMode] || CAMERA_PROFILES.NORMAL;
    const pAlpha = 1 - Math.exp(-goal.damp * dt);
    curProfile.dist += (goal.dist - curProfile.dist) * pAlpha;
    curProfile.fov += (goal.fov - curProfile.fov) * pAlpha;
    curProfile.shOff += (goal.shOff - curProfile.shOff) * pAlpha;
    curProfile.lookY += (goal.lookY - curProfile.lookY) * pAlpha;

    const dynFov = curProfile.fov + (isRunning && speed > 4.0 ? 0.05 : isCrouching ? -0.025 : 0);
    camera.fov += (dynFov - camera.fov) * (1 - Math.exp(-7.5 * dt));

    const camYawRate = Math.max(-2.2, Math.min(2.2, wrapAngle(camYaw - prevCamYaw) / Math.max(0.008, dt)));
    prevCamYaw = camYaw;
    camRoll += (-camYawRate * 0.009 - camRoll) * (1 - Math.exp(-9 * dt));

    const crouchDrop = isCrouching ? -0.32 : 0;
    const headBob = speed > 0.3 && jumpY <= 0.02 ? Math.sin(bobPhase) * (isRunning ? 0.042 : 0.016) : 0;
    const lookAtY = pos.y + curProfile.lookY + crouchDrop + jumpY * 0.45 + landingDip * 0.5;
    const tgtX = pos.x + rightX * curProfile.shOff;
    const tgtZ = pos.z + rightZ * curProfile.shOff;

    const desiredDist = insideCabin
      ? curProfile.dist
      : Math.max(2.6, Math.min(10.2, curProfile.dist + userZoomOffset));
    const dirX = -Math.sin(camYaw) * Math.cos(camPitch);
    const dirZ = -Math.cos(camYaw) * Math.cos(camPitch);
    const rawCX = tgtX + dirX * desiredDist;
    const rawCZ = tgtZ + dirZ * desiredDist;

    let bestT = 1.0;
    if (insideCabin) {
      // Tight ray clamp strictly inside the 3.6×3.3m walnut elevator cabin (ZERO clipping!)
      bestT = Math.min(bestT, rayBoxT(tgtX, tgtZ, rawCX, rawCZ, { minX: -1.62, maxX: 1.62, minZ: 1.56, maxZ: 4.55 }, -0.02));
      if (rawCX < -1.55 || rawCX > 1.55 || rawCZ < 1.65 || rawCZ > 4.48) bestT = Math.min(bestT, 0.72);
    } else if (floorId < 5 && (!allowSouthExit || pos.z > -OUTER_R + 3.0)) {
      bestT = Math.min(bestT, rayCircleT(tgtX, tgtZ, rawCX, rawCZ, CORE_R + 0.50));
      for (let i = 0; i < colliders.length; i++) {
        const b = colliders[i];
        if ((b.height || 0) >= 1.9) bestT = Math.min(bestT, rayBoxT(tgtX, tgtZ, rawCX, rawCZ, b, 0.28));
      }
    }

    let safeDist = Math.max(insideCabin ? 1.45 : 1.85, desiredDist * bestT);
    const minY = floorBaseY + 0.48;
    const maxY = insideCabin ? (floorBaseY + 2.68) : (floorId >= 5 ? ROOF_Y + 28.0 : (floorId + 1) * FLOOR_H - 0.50);
    const baseCamY = pos.y + 1.38 + crouchDrop + landingDip * 0.4 + headBob;
    const sinP = Math.sin(camPitch);
    if (floorId < 5 && sinP > 0.05 && baseCamY + sinP * safeDist > maxY) {
      safeDist = Math.max(1.65, Math.min(safeDist, (maxY - baseCamY) / sinP));
    }

    const distRate = safeDist < smoothedCamDist ? 18.0 : 5.5;
    smoothedCamDist += (safeDist - smoothedCamDist) * (1 - Math.exp(-distRate * dt));

    let cx = tgtX + dirX * smoothedCamDist;
    let cz = tgtZ + dirZ * smoothedCamDist;
    if (insideCabin) {
      cx = Math.max(-1.46, Math.min(1.46, cx));
      cz = Math.max(1.76, Math.min(elev?.isDoorsPassable ? 5.2 : 4.44, cz));
    } else if (floorId < 5 && !allowSouthExit && pos.z > -OUTER_R + 1.0) {
      const cr = Math.hypot(cx, cz);
      if (cr > OUTER_R - 0.90) { const s = (OUTER_R - 0.90) / cr; cx *= s; cz *= s; }
    }

    const cy = Math.max(minY, Math.min(maxY, baseCamY + sinP * smoothedCamDist));
    const sx = shakeMag > 0 ? Math.sin(shakeTime * 54) * shakeMag : 0;
    const sy = shakeMag > 0 ? Math.cos(shakeTime * 46) * shakeMag * 0.6 : 0;

    // Slightly firmer vertical lock inside moving elevator so camera glides smoothly with the cab!
    const camAlpha = 1 - Math.exp(-(insideCabin && elev?.isMoving ? 24.0 : 12.5) * dt);
    _desiredCam.set(cx + sx, cy + sy, cz);
    B.Vector3.LerpToRef(camera.position, _desiredCam, camAlpha, camera.position);
    _camTarget.set(tgtX, lookAtY, tgtZ);
    if (!hasLookTarget) { _smoothedTarget.copyFrom(_camTarget); hasLookTarget = true; }
    else B.Vector3.LerpToRef(_smoothedTarget, _camTarget, 1 - Math.exp(-(insideCabin && elev?.isMoving ? 28.0 : 18.0) * dt), _smoothedTarget);
    camera.setTarget(_smoothedTarget);
    camera.rotation.z = camRoll;

    return {
      moved: mag > 0.01 && canWalk,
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
      cameraMode,
      insideCabin,
    };
  }

  return {
    pos,
    getYaw: () => yaw,
    getCamYaw: () => camYaw,
    getCameraMode: () => cameraMode,
    getNoiseRadius: () => noiseRadius,
    placeOnFloor,
    requestPointerLock,
    releasePointerLock,
    triggerCollectAnim,
    triggerShake,
    setPadVector(dx, dz) { padX = dx; padZ = dz; },
    triggerJump() { if (enabled && jumpY <= 0.01 && interactTimer <= 0) jumpBuffer = 0.14; },
    setPointerLockEnabled(v) { pointerLockAllowed = Boolean(v); if (!pointerLockAllowed) releasePointerLock(); else requestPointerLock(); },
    isPointerLockEnabled: () => pointerLockAllowed,
    isCollecting: () => interactTimer > 0,
    setEnabled(v) { enabled = v; if (!v) { keys.clear(); dragging = false; velX = 0; velZ = 0; noiseRadius = 0; releasePointerLock(); } },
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
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onContextMenu);
    },
  };
}
