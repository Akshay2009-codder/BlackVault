// Player Third-Person PC Controller: Pointer Lock Mouse Look, WASD, Shift Run,
// Space Jump, Optional Crouch (C/Ctrl), E Interact Animation & Sliding Collisions.

import { CORE_R, OUTER_R, FLOOR_H } from "./constants.js";
import { playFootstep, playJump } from "./audio.js";

const B = window.BABYLON;

export function createPlayerController(scene, canvas, playerRig, camera, callbacks = {}) {
  const keys = new Set();
  const pos = { x: 0, y: 0, z: -13.6 };
  let jumpY = 0;
  let jumpVel = 0;
  let velX = 0;
  let velZ = 0;
  let landingDip = 0;
  let yaw = 0;
  let camYaw = 0;
  let prevCamYaw = 0;
  let camRoll = 0;
  let camPitch = 0.26;
  let camDist = 6.0;
  let dragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let stepAccum = 0;
  let enabled = false;
  let sensitivity = 1.0;
  let crouchToggled = false;
  let interactTimer = 0;
  let interactTarget = null;
  let wasPointerLocked = false;
  let pointerLockAllowed = false; // Opt-in toggle so laptop trackpad users aren't trapped!
  let padX = 0;
  let padZ = 0;
  let scrollMoveX = 0;
  let scrollMoveZ = 0;
  let scrollDecay = 0;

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
      // User pressed Esc to exit pointer lock -> trigger pause cleanly
      callbacks.onPointerLockLost?.();
    }
    wasPointerLocked = locked;
  };

  const onKeyDown = (e) => {
    if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    if (e.code === "KeyC" && !e.repeat && enabled) {
      crouchToggled = !crouchToggled;
    }
    if (e.code === "Space" && enabled && jumpY <= 0.01 && interactTimer <= 0) {
      e.preventDefault();
      jumpVel = 6.8;
      crouchToggled = false;
      playJump();
    }
    keys.add(e.code);
  };
  const onKeyUp = (e) => keys.delete(e.code);

  const onMouseDown = (e) => {
    if (!enabled) return;
    if (document.pointerLockElement !== canvas) {
      requestPointerLock();
    }
    if (e.button === 0 || e.button === 2) {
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
      camPitch = Math.max(-0.10, Math.min(0.86, camPitch + e.movementY * 0.0022 * sensitivity));
    } else if (dragging) {
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      camYaw += dx * 0.0052 * sensitivity;
      camPitch = Math.max(-0.10, Math.min(0.86, camPitch + dy * 0.0042 * sensitivity));
    }
  };
  const onWheel = (e) => {
    if (!enabled) return;
    if (e.ctrlKey) {
      e.preventDefault();
      camDist = Math.max(3.6, Math.min(10.5, camDist + e.deltaY * 0.01));
    } else {
      // Two-finger laptop trackpad scroll moves player smoothly like WASD!
      e.preventDefault();
      scrollMoveZ = Math.max(-1, Math.min(1, -e.deltaY / 55));
      scrollMoveX = Math.max(-1, Math.min(1, e.deltaX / 55));
      scrollDecay = 0.24;
    }
  };

  document.addEventListener("pointerlockchange", onPointerLockChange);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("mousedown", onMouseDown);
  window.addEventListener("mouseup", onMouseUp);
  window.addEventListener("mousemove", onMouseMove);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  function placeOnFloor(floorId, spawn) {
    pos.x = spawn.x;
    pos.z = spawn.z;
    pos.y = floorId * FLOOR_H + 0.08;
    jumpY = 0;
    jumpVel = 0;
    velX = 0;
    velZ = 0;
    landingDip = 0;
    yaw = spawn.yaw || 0;
    camYaw = yaw;
    prevCamYaw = yaw;
    camRoll = 0;
    crouchToggled = false;
    interactTimer = 0;
    interactTarget = null;
    playerRig.root.position.set(pos.x, pos.y, pos.z);
    playerRig.root.rotation.y = yaw;
    const cx = pos.x - Math.sin(camYaw) * Math.cos(camPitch) * camDist;
    const cz = pos.z - Math.cos(camYaw) * Math.cos(camPitch) * camDist;
    const cy = Math.min((floorId + 1) * FLOOR_H - 0.52, pos.y + 1.45 + Math.sin(camPitch) * camDist);
    camera.position.set(cx, cy, cz);
    camera.setTarget(new B.Vector3(pos.x, pos.y + 1.35, pos.z));
  }

  function resolveCollisions(nx, nz, colliders, allowSouthExit) {
    // Round circular central elevator core pushout
    const rCore = CORE_R + 0.62;
    const r = Math.hypot(nx, nz);
    if (r < rCore) {
      const s = rCore / Math.max(0.001, r);
      nx *= s; nz *= s;
    }

    // Round circular outer glass curtain-wall containment (with south escape gap on ground floor)
    const inExitGap = allowSouthExit && nz < -OUTER_R + 3.0 && Math.abs(nx) < 5.2;
    if (!inExitGap) {
      const rOut = OUTER_R - 0.68;
      const r2 = Math.hypot(nx, nz);
      if (r2 > rOut) {
        const s = rOut / r2;
        nx *= s; nz *= s;
      }
    } else if (nz < -50) {
      nz = -50;
    }

    const pad = 0.42;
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
    return { x: nx, z: nz };
  }

  function triggerCollectAnim(tx, tz, duration = 0.72) {
    interactTimer = duration;
    interactTarget = { x: tx, z: tz };
  }

  function update(dt, floorId, colliders, coverBoxes, options = {}) {
    if (!enabled) return { moved: false, speed: 0 };

    // Jump vertical arc physics with subtle landing cushion dip
    if (jumpY > 0 || jumpVel > 0) {
      jumpVel -= 18.0 * dt;
      jumpY += jumpVel * dt;
      if (jumpY <= 0) {
        jumpY = 0;
        if (jumpVel < -3.0) landingDip = -0.14;
        jumpVel = 0;
      }
    }
    landingDip *= Math.exp(-12 * dt);

    // Short data-collection animation freeze
    if (interactTimer > 0) {
      interactTimer -= dt;
      if (interactTarget) {
        const ty = Math.atan2(interactTarget.x - pos.x, interactTarget.z - pos.z);
        let d = ty - yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        yaw += d * Math.min(1, dt * 14);
      }
      pos.y = floorId * FLOOR_H + 0.08 + jumpY;
      playerRig.root.position.set(pos.x, pos.y, pos.z);
      playerRig.root.rotation.y = yaw;
      playerRig.animate(dt, "interact", 0);
      return { moved: false, speed: 0, isCrouching: false, isRunning: false, isHidden: false, isCollecting: true };
    }

    const allowSouthExit = Boolean(options.allowSouthExit);
    const padMag = Math.hypot(padX, padZ);
    const holdingShift = keys.has("ShiftLeft") || keys.has("ShiftRight") || padMag > 0.78;
    if (holdingShift) crouchToggled = false;
    const isCrouching = (crouchToggled || keys.has("ControlLeft") || keys.has("ControlRight")) && jumpY <= 0.01;
    const isRunning = holdingShift && !isCrouching;

    if (scrollDecay > 0) {
      scrollDecay -= dt;
      if (scrollDecay <= 0) { scrollMoveX = 0; scrollMoveZ = 0; }
    }

    let fIn = padZ + scrollMoveZ;
    let rIn = padX + scrollMoveX;
    if (keys.has("KeyW") || keys.has("ArrowUp")) fIn += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) fIn -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) rIn += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) rIn -= 1;
    const clampedMag = Math.hypot(fIn, rIn);
    if (clampedMag > 1) { fIn /= clampedMag; rIn /= clampedMag; }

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
      // Player running speed (7.2 m/s, escape 8.0 m/s) stays faster than all floor guards (5.15–6.25 m/s)
      targetSpd = isCrouching ? 2.8 : isRunning ? (allowSouthExit ? 8.0 : 7.2) : 4.6;
      targetVX = mx * targetSpd;
      targetVZ = mz * targetSpd;

      const targetYaw = Math.atan2(mx, mz);
      let diff = targetYaw - yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      yaw += diff * (1 - Math.exp(-14 * dt));
    }

    // Silky frame-rate-independent velocity acceleration & deceleration
    const accel = 1 - Math.exp(-(mag > 0.01 ? 14 : 18) * dt);
    velX += (targetVX - velX) * accel;
    velZ += (targetVZ - velZ) * accel;
    const speed = Math.hypot(velX, velZ);
    let animMode = jumpY > 0.05 ? "jump" : isCrouching ? "crouch" : "idle";

    if (speed > 0.08) {
      const next = resolveCollisions(pos.x + velX * dt, pos.z + velZ * dt, colliders, allowSouthExit);
      pos.x = next.x;
      pos.z = next.z;

      animMode = jumpY > 0.05 ? "jump" : isCrouching ? "crouch" : isRunning ? "run" : "walk";
      if (jumpY <= 0.02) {
        stepAccum += dt * (isRunning ? 2.9 : isCrouching ? 1.25 : 2.1) * Math.min(1, speed / Math.max(1, targetSpd || 4.6));
        if (stepAccum >= 1) {
          stepAccum = 0;
          playFootstep(animMode);
        }
      }
    }

    let nearCover = Math.hypot(pos.x, pos.z) < CORE_R + 1.5;
    if (!nearCover) {
      for (let i = 0; i < coverBoxes.length; i++) {
        const b = coverBoxes[i];
        if (pos.x > b.minX - 1.15 && pos.x < b.maxX + 1.15 && pos.z > b.minZ - 1.15 && pos.z < b.maxZ + 1.15) {
          nearCover = true;
          break;
        }
      }
    }

    pos.y = floorId * FLOOR_H + 0.08 + jumpY;
    playerRig.root.position.set(pos.x, pos.y, pos.z);
    playerRig.root.rotation.y = yaw;
    playerRig.animate(dt, animMode, speed);

    const targetFov = isRunning ? (allowSouthExit ? 1.05 : 0.97) : 0.89;
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-8 * dt));

    // Subtle silky yaw-turn camera roll banking
    const yawRate = Math.max(-2.5, Math.min(2.5, (camYaw - prevCamYaw) / Math.max(0.008, dt)));
    prevCamYaw = camYaw;
    const targetRoll = -yawRate * 0.014;
    camRoll += (targetRoll - camRoll) * (1 - Math.exp(-10 * dt));

    const lookAtY = (floorId * FLOOR_H + 0.08) + 1.25 + jumpY * 0.45 + landingDip * 0.65;
    const effDist = allowSouthExit ? Math.min(camDist, 7.6) : camDist;
    let cx = pos.x - Math.sin(camYaw) * Math.cos(camPitch) * effDist;
    let cz = pos.z - Math.cos(camYaw) * Math.cos(camPitch) * effDist;
    const cy = pos.y + 1.35 + Math.sin(camPitch) * effDist + landingDip * 0.45;

    if (!allowSouthExit && pos.z > -OUTER_R + 1) {
      const cr = Math.hypot(cx, cz);
      if (cr > OUTER_R - 0.9) {
        const s = (OUTER_R - 0.9) / cr;
        cx *= s; cz *= s;
      }
    }
    const maxY = (floorId + 1) * FLOOR_H - 0.52;
    const desiredCam = new B.Vector3(cx, Math.min(cy, maxY), cz);
    B.Vector3.LerpToRef(camera.position, desiredCam, 1 - Math.exp(-12 * dt), camera.position);
    camera.setTarget(new B.Vector3(pos.x, lookAtY, pos.z));
    camera.rotation.z = camRoll;

    return {
      moved: mag > 0.01,
      speed,
      isCrouching,
      isRunning,
      isJumping: jumpY > 0.05,
      isHidden: isCrouching && nearCover,
    };
  }

  return {
    pos,
    getYaw: () => yaw,
    getCamYaw: () => camYaw,
    placeOnFloor,
    requestPointerLock,
    releasePointerLock,
    triggerCollectAnim,
    setPadVector(dx, dz) { padX = dx; padZ = dz; },
    triggerJump() {
      if (enabled && jumpY <= 0.01 && interactTimer <= 0) {
        jumpVel = 6.8; crouchToggled = false; playJump();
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
        releasePointerLock();
      }
    },
    setSensitivity(s) { sensitivity = Math.max(0.3, Math.min(2.5, s)); },
    update,
    dispose() {
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("mousemove", onMouseMove);
      canvas.removeEventListener("wheel", onWheel);
    },
  };
}
