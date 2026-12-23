// First-person / third-person player controller with V-key camera toggle,
// WASD movement, mouse look, collision bounds, walking bob, and the
// "sit down at terminal" camera transition.
//
// The first-person arms are loaded from a Sketchfab GLTF character model
// (assets/models/fp_arms/scene.gltf). Only the arms mesh is shown; body,
// head, pants, hair, and weapon are hidden. Arm bones are driven
// procedurally (idle breathing + walk sway) since the model has no
// embedded animation clips. Falls back to procedural capsule-geometry
// arms if the GLTF fails to load.

import * as THREE from "three";
import { loadModel } from "./modelLoader.js";
import { setPlayerSittingState } from "./character.js";
import { getCollisionBoxes } from "./world.js";
import { playFootstepSFX } from "./ambient.js";

let camera = null;
let domElement = null;
let playerBodyMesh = null;

const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
const moveState = { forward: false, backward: false, left: false, right: false, shift: false };

let isLocked = false;
let euler = new THREE.Euler(0, 0, 0, "YXZ");
const WALK_SPEED = 7.0;
const RUN_SPEED = 12.0;
const EYE_HEIGHT = 1.7;

// --- Jump & Vertical Physics (with coyote time + jump buffer) ---
let posY = 0;
let velocityY = 0;
const GRAVITY = -23.0;
const JUMP_IMPULSE = 8.4;
let isGrounded = true;
let coyoteTimer = 0;
let jumpBufferTimer = 0;

// Studio room & facility boundaries (Scaled for 38m wide building)
const BOUND_MIN_X = -18.2;
const BOUND_MAX_X = 18.2;
const BOUND_MIN_Z = -7.5;
let BOUND_MAX_Z = 28.5; // Expands dynamically as security doors are unlocked

const PLAYER_RADIUS = 0.40;

function resolveCollisions(currentX, currentZ, deltaX, deltaZ) {
  let nextX = currentX + deltaX;
  let nextZ = currentZ + deltaZ;

  const boxes = typeof getCollisionBoxes === "function" ? getCollisionBoxes() : [];
  if (!boxes || boxes.length === 0) {
    nextX = Math.max(BOUND_MIN_X, Math.min(BOUND_MAX_X, nextX));
    nextZ = Math.max(BOUND_MIN_Z, Math.min(BOUND_MAX_Z, nextZ));
    return { x: nextX, z: nextZ };
  }

  // 1. Resolve X movement against active collision boxes
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (!b.active) continue;
    if (
      currentX < b.minX - 6.0 ||
      currentX > b.maxX + 6.0 ||
      currentZ < b.minZ - 6.0 ||
      currentZ > b.maxZ + 6.0
    ) {
      continue;
    }

    if (
      nextX + PLAYER_RADIUS > b.minX &&
      nextX - PLAYER_RADIUS < b.maxX &&
      currentZ + PLAYER_RADIUS > b.minZ &&
      currentZ - PLAYER_RADIUS < b.maxZ
    ) {
      const boxCenterX = (b.minX + b.maxX) / 2;
      if (currentX <= b.minX || (currentX < boxCenterX && deltaX > 0)) {
        nextX = b.minX - PLAYER_RADIUS;
      } else if (currentX >= b.maxX || (currentX >= boxCenterX && deltaX < 0)) {
        nextX = b.maxX + PLAYER_RADIUS;
      } else {
        nextX = currentX < boxCenterX ? b.minX - PLAYER_RADIUS : b.maxX + PLAYER_RADIUS;
      }
      velocity.x = 0;
    }
  }

  // 2. Resolve Z movement against active collision boxes
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (!b.active) continue;
    if (
      currentX < b.minX - 6.0 ||
      currentX > b.maxX + 6.0 ||
      currentZ < b.minZ - 6.0 ||
      currentZ > b.maxZ + 6.0
    ) {
      continue;
    }

    if (
      nextX + PLAYER_RADIUS > b.minX &&
      nextX - PLAYER_RADIUS < b.maxX &&
      nextZ + PLAYER_RADIUS > b.minZ &&
      nextZ - PLAYER_RADIUS < b.maxZ
    ) {
      const boxCenterZ = (b.minZ + b.maxZ) / 2;
      if (currentZ <= b.minZ || (currentZ < boxCenterZ && deltaZ > 0)) {
        nextZ = b.minZ - PLAYER_RADIUS;
      } else if (currentZ >= b.maxZ || (currentZ >= boxCenterZ && deltaZ < 0)) {
        nextZ = b.maxZ + PLAYER_RADIUS;
      } else {
        nextZ = currentZ < boxCenterZ ? b.minZ - PLAYER_RADIUS : b.maxZ + PLAYER_RADIUS;
      }
      velocity.z = 0;
    }
  }

  // 3. Room boundary clamps
  nextX = Math.max(BOUND_MIN_X, Math.min(BOUND_MAX_X, nextX));
  nextZ = Math.max(BOUND_MIN_Z, Math.min(BOUND_MAX_Z, nextZ));

  return { x: nextX, z: nextZ };
}

export function setMaxZBound(maxZ) {
  BOUND_MAX_Z = maxZ;
}

// --- Camera mode system ---
let cameraMode = "first-person"; // "first-person" | "third-person"
let tpCamDist = 3.9;
const TP_OFFSET = new THREE.Vector3(0, 1.35, 3.9); // behind + above
let tpTargetPos = new THREE.Vector3();
let characterYaw = Math.PI;
let isDraggingLook = false;
let lastPointerX = 0;
let lastPointerY = 0;

// --- Visible first-person body (arms) ---
let armsGroup = null;
let walkTime = 0;

// --- View-model state ---
let viewModelLoaded = false;  // true when GLTF arms are active
let armBones = {};            // named bone references for procedural animation
const VIEW_MODEL_PATH = "assets/models/fp_arms/scene.gltf";

// Bone names from the Sketchfab character rig
const BONE_NAMES = {
  upperArmL: "Skin_1:upperarm_l_06",
  lowerArmL: "Skin_1:lowerarm_l_07",
  handL:     "Skin_1:hand_l_08",
  twistLowerL: "Skin_1:lowerarm_twist_01_l_024",
  twistUpperL: "Skin_1:upperarm_twist_01_l_025",
  upperArmR: "Skin_1:upperarm_r_029",
  lowerArmR: "Skin_1:lowerarm_r_030",
  handR:     "Skin_1:hand_r_031",
  twistLowerR: "Skin_1:lowerarm_twist_01_r_047",
  twistUpperR: "Skin_1:upperarm_twist_01_r_048",
  clavicleL: "Skin_1:clavicle_l_05",
  clavicleR: "Skin_1:clavicle_r_028",
  spine3:    "Skin_1:spine_03_04",
};

// Meshes to keep visible (arms only)
const VISIBLE_MESHES = ["Skin_1Arms2"];

// Store rest-pose quaternions so we can animate relative to them
let restPoses = {};

// ── Procedural fallback arms (kept if GLTF is absent) ─────────────────

function buildProceduralArms() {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a679, roughness: 0.65 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x221c18, roughness: 0.5 });

  function makeArm(sign) {
    const arm = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.22, 4, 8), sleeveMat);
    upper.position.set(sign * 0.16, -0.22, -0.28);
    upper.rotation.z = sign * 0.25;
    upper.rotation.x = 0.35;
    upper.castShadow = true;
    arm.add(upper);

    const hand = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.09, 4, 8), skinMat);
    hand.position.set(sign * 0.21, -0.38, -0.46);
    hand.rotation.x = 0.6;
    hand.castShadow = true;
    arm.add(hand);

    const wristGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.015, 8),
      new THREE.MeshStandardMaterial({ color: 0xb8912f, emissive: 0xb8912f, emissiveIntensity: 0.6 })
    );
    wristGlow.position.set(sign * 0.19, -0.30, -0.38);
    wristGlow.rotation.x = 0.5;
    arm.add(wristGlow);

    return arm;
  }

  group.add(makeArm(1));
  group.add(makeArm(-1));
  group.position.set(0, 0, 0);
  return group;
}

// ── View-model loader ─────────────────────────────────────────────────

function loadViewModel() {
  return new Promise((resolve) => {
    loadModel(
      VIEW_MODEL_PATH,
      (result) => {
        const scene = result.scene;

        const allMeshNames = [];
        scene.traverse((child) => {
          if (child.isMesh || child.isGroup || child.isSkinnedMesh) {
            allMeshNames.push({ name: child.name, type: child.type });
          }
        });
        console.log("[ViewModel] All meshes/groups in GLTF:", allMeshNames);

        scene.traverse((child) => {
          if (child.isMesh) {
            let keepVisible = false;
            let node = child;
            while (node) {
              const n = node.name || "";
              if (n.includes("Arms") || n.includes("Arm") ||
                  VISIBLE_MESHES.some(v => n.includes(v))) {
                keepVisible = true;
                break;
              }
              node = node.parent;
            }

            if (keepVisible) {
              child.renderOrder = 999;
              if (child.material) {
                child.material = child.material.clone();
                child.material.depthTest = false;
              }
              child.frustumCulled = false;
              console.log("[ViewModel] Keeping mesh visible:", child.name);
            } else {
              child.visible = false;
            }
          }
        });

        const allBones = [];
        scene.traverse((child) => {
          if (child.isBone) {
            allBones.push(child.name);
          }
        });

        const boneIndex = new Map();
        scene.traverse((child) => {
          if (child.isBone && child.name) {
            boneIndex.set(child.name, child);
          }
        });

        for (const [key, boneName] of Object.entries(BONE_NAMES)) {
          let bone = boneIndex.get(boneName);
          if (!bone) {
            const sanitized = boneName.replace(/:/g, "_");
            bone = boneIndex.get(sanitized);
          }
          if (!bone) {
            const suffix = boneName.split(":").pop();
            for (const [name, b] of boneIndex) {
              if (name.includes(suffix)) {
                bone = b;
                break;
              }
            }
          }
          if (bone) {
            armBones[key] = bone;
            restPoses[key] = bone.quaternion.clone();
          } else {
            console.warn(`[ViewModel] Bone "${boneName}" not found`);
          }
        }

        const wrapper = new THREE.Group();
        wrapper.add(scene);

        wrapper.position.set(0, -1.55, -0.15);
        wrapper.scale.set(110, 110, 110);

        viewModelLoaded = true;
        armsGroup = wrapper;

        const boneCount = Object.keys(armBones).length;
        console.log(`[ViewModel] Loaded scene.gltf — showing arms only, ${boneCount} bones cached`);
        resolve(true);
      },
      (err) => {
        console.warn("[ViewModel] Could not load scene.gltf, using procedural fallback:", err);
        resolve(false);
      }
    );
  });
}

// ── Procedural bone animation (zero-allocation per frame) ─────────────

const _q = new THREE.Quaternion();
const _rotQ = new THREE.Quaternion();
const _axis = new THREE.Vector3();

function animateArmBones(delta, moving) {
  if (!viewModelLoaded) return;

  if (moving) {
    const mult = moveState.shift ? 1.6 : 1.0;
    const swing = Math.sin(walkTime * mult) * 0.18;
    const counterSwing = Math.sin(walkTime * mult + Math.PI) * 0.18;

    if (armBones.upperArmL && restPoses.upperArmL) {
      _q.copy(restPoses.upperArmL);
      _rotQ.setFromAxisAngle(_axis.set(1, 0, 0), swing);
      _q.multiply(_rotQ);
      armBones.upperArmL.quaternion.slerp(_q, 0.3);
    }
    if (armBones.upperArmR && restPoses.upperArmR) {
      _q.copy(restPoses.upperArmR);
      _rotQ.setFromAxisAngle(_axis.set(1, 0, 0), counterSwing);
      _q.multiply(_rotQ);
      armBones.upperArmR.quaternion.slerp(_q, 0.3);
    }

    const foreSwing = Math.abs(Math.sin(walkTime * mult)) * 0.10;
    if (armBones.lowerArmL && restPoses.lowerArmL) {
      _q.copy(restPoses.lowerArmL);
      _rotQ.setFromAxisAngle(_axis.set(1, 0, 0), -foreSwing);
      _q.multiply(_rotQ);
      armBones.lowerArmL.quaternion.slerp(_q, 0.3);
    }
    if (armBones.lowerArmR && restPoses.lowerArmR) {
      _q.copy(restPoses.lowerArmR);
      _rotQ.setFromAxisAngle(_axis.set(1, 0, 0), -foreSwing);
      _q.multiply(_rotQ);
      armBones.lowerArmR.quaternion.slerp(_q, 0.3);
    }

    const shoulderBob = Math.sin(walkTime * mult * 2) * 0.04;
    if (armBones.clavicleL && restPoses.clavicleL) {
      _q.copy(restPoses.clavicleL);
      _rotQ.setFromAxisAngle(_axis.set(0, 0, 1), shoulderBob);
      _q.multiply(_rotQ);
      armBones.clavicleL.quaternion.slerp(_q, 0.2);
    }
    if (armBones.clavicleR && restPoses.clavicleR) {
      _q.copy(restPoses.clavicleR);
      _rotQ.setFromAxisAngle(_axis.set(0, 0, 1), -shoulderBob);
      _q.multiply(_rotQ);
      armBones.clavicleR.quaternion.slerp(_q, 0.2);
    }

  } else {
    const idleTime = performance.now() * 0.001;
    const breathe = Math.sin(idleTime * 1.8) * 0.015;
    const drift = Math.sin(idleTime * 0.7) * 0.008;

    if (armBones.upperArmL && restPoses.upperArmL) {
      _q.copy(restPoses.upperArmL);
      _rotQ.setFromAxisAngle(_axis.set(1, 0, 0), breathe);
      _q.multiply(_rotQ);
      _rotQ.setFromAxisAngle(_axis.set(0, 0, 1), drift);
      _q.multiply(_rotQ);
      armBones.upperArmL.quaternion.slerp(_q, 0.15);
    }
    if (armBones.upperArmR && restPoses.upperArmR) {
      _q.copy(restPoses.upperArmR);
      _rotQ.setFromAxisAngle(_axis.set(1, 0, 0), breathe);
      _q.multiply(_rotQ);
      _rotQ.setFromAxisAngle(_axis.set(0, 0, 1), -drift);
      _q.multiply(_rotQ);
      armBones.upperArmR.quaternion.slerp(_q, 0.15);
    }

    if (armBones.lowerArmL && restPoses.lowerArmL) {
      armBones.lowerArmL.quaternion.slerp(restPoses.lowerArmL, 0.1);
    }
    if (armBones.lowerArmR && restPoses.lowerArmR) {
      armBones.lowerArmR.quaternion.slerp(restPoses.lowerArmR, 0.1);
    }

    if (armBones.clavicleL && restPoses.clavicleL) {
      armBones.clavicleL.quaternion.slerp(restPoses.clavicleL, 0.1);
    }
    if (armBones.clavicleR && restPoses.clavicleR) {
      armBones.clavicleR.quaternion.slerp(restPoses.clavicleR, 0.1);
    }
  }
}

// ── Init ──────────────────────────────────────────────────────────────

export async function initPlayer(cam, element = document.body, sceneRef = null) {
  camera = cam;
  domElement = element;

  if (sceneRef && cam && !cam.parent) {
    sceneRef.add(cam);
  }

  const loaded = await loadViewModel();
  if (!loaded) {
    armsGroup = buildProceduralArms();
  }
  camera.add(armsGroup);

  camera.position.set(0, EYE_HEIGHT, 0);
  euler.set(0, Math.PI, 0, "YXZ");
  camera.quaternion.setFromEuler(euler);

  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  document.addEventListener("mousemove", onMouseMove);

  element.addEventListener("click", () => {
    const terminal = document.getElementById("terminal");
    const pycharm = document.getElementById("pycharm-ide");
    const isModalOpen = (terminal && !terminal.classList.contains("hidden")) ||
                        (pycharm && !pycharm.classList.contains("hidden"));
    if (!isModalOpen && !movementLocked) {
      safeRequestPointerLock(element);
    }
  });

  // Smooth drag-to-look fallback when pointer lock is unavailable or released
  element.addEventListener("pointerdown", (e) => {
    if (movementLocked || isTerminalOrEditorActive()) return;
    isDraggingLook = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  });
  window.addEventListener("pointerup", () => {
    isDraggingLook = false;
  });
  element.addEventListener("wheel", (e) => {
    if (movementLocked || isTerminalOrEditorActive() || cameraMode !== "third-person") return;
    tpCamDist = Math.max(2.8, Math.min(7.2, tpCamDist + e.deltaY * 0.0032));
  }, { passive: true });

  document.addEventListener("pointerlockchange", () => {
    isLocked = document.pointerLockElement === element;
  });
  syncCamModeBadge();
}

function syncCamModeBadge() {
  const pill = document.getElementById("cam-mode-pill");
  if (pill) pill.textContent = cameraMode === "third-person" ? "3P" : "1P";
}

function isTerminalOrEditorActive() {
  const ide = document.getElementById("pycharm-ide");
  if (ide && !ide.classList.contains("hidden")) return true;
  const activeEl = document.activeElement;
  if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA" || (activeEl.closest && activeEl.closest(".monaco-editor")))) {
    return true;
  }
  return false;
}

function onKeyDown(e) {
  // CRITICAL: fully ignore all input while movement is locked or typing in terminal/editor
  // Without this guard, keystrokes in Monaco trigger jump/camera toggle/moveState corruption.
  if (movementLocked || isTerminalOrEditorActive()) {
    moveState.forward = false;
    moveState.backward = false;
    moveState.left = false;
    moveState.right = false;
    moveState.shift = false;
    return;
  }

  if (e.code === "KeyV") {
    toggleCameraMode();
    return;
  }

  if (e.code === "Space") {
    jumpBufferTimer = 0.12;
    return;
  }

  if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
    moveState.shift = true;
    return;
  }

  switch (e.code) {
    case "KeyW": case "ArrowUp": moveState.forward = true; break;
    case "KeyS": case "ArrowDown": moveState.backward = true; break;
    case "KeyA": case "ArrowLeft": moveState.left = true; break;
    case "KeyD": case "ArrowRight": moveState.right = true; break;
  }
}

function onKeyUp(e) {
  if (movementLocked || isTerminalOrEditorActive()) {
    moveState.forward = false;
    moveState.backward = false;
    moveState.left = false;
    moveState.right = false;
    moveState.shift = false;
    return;
  }

  if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
    moveState.shift = false;
    return;
  }

  switch (e.code) {
    case "KeyW": case "ArrowUp": moveState.forward = false; break;
    case "KeyS": case "ArrowDown": moveState.backward = false; break;
    case "KeyA": case "ArrowLeft": moveState.left = false; break;
    case "KeyD": case "ArrowRight": moveState.right = false; break;
  }
}

function onMouseMove(e) {
  if (!camera || movementLocked || isTerminalOrEditorActive()) return;

  let movementX = 0;
  let movementY = 0;
  let sens = 0.0022;
  if (isLocked) {
    movementX = e.movementX || 0;
    movementY = e.movementY || 0;
  } else if (isDraggingLook) {
    movementX = e.clientX - lastPointerX;
    movementY = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    sens = 0.0040;
  } else {
    return;
  }

  euler.setFromQuaternion(camera.quaternion);
  euler.y -= movementX * sens;
  euler.x -= movementY * sens;
  euler.x = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, euler.x));

  camera.quaternion.setFromEuler(euler);
}

function toggleCameraMode() {
  if (cameraMode === "first-person") {
    cameraMode = "third-person";
    if (armsGroup) armsGroup.visible = false;
    if (playerBodyMesh) playerBodyMesh.visible = true;
  } else {
    cameraMode = "first-person";
    if (armsGroup) armsGroup.visible = true;
    if (playerBodyMesh) playerBodyMesh.visible = false;
  }
  syncCamModeBadge();
}

export function getCameraMode() {
  return cameraMode;
}

export function getIsRunning() {
  return moveState.shift;
}

export function getIsGrounded() {
  return isGrounded;
}

// Reusable zero-allocation scratch vectors for 60 FPS update loop
const _playerWorldPos = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _tpOff = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

// AAA Camera Feel State
const BASE_FOV = 64;
const SPRINT_FOV = 70.5;
let currentFov = BASE_FOV;
let currentRoll = 0;
let landingDip = 0;
let lastStepSin = 0;

export function updatePlayer(delta) {
  if (!camera || movementLocked) {
    velocity.set(0, 0, 0);
    return;
  }

  // Vertical Jump, Coyote Time, Jump Buffer & Gravity Physics + Landing Camera Dip
  if (isGrounded) {
    coyoteTimer = 0.12;
  } else {
    coyoteTimer = Math.max(0, coyoteTimer - delta);
  }
  if (jumpBufferTimer > 0) {
    jumpBufferTimer = Math.max(0, jumpBufferTimer - delta);
    if (coyoteTimer > 0) {
      velocityY = JUMP_IMPULSE;
      isGrounded = false;
      coyoteTimer = 0;
      jumpBufferTimer = 0;
    }
  }

  if (!isGrounded) {
    velocityY += GRAVITY * delta;
    posY += velocityY * delta;
    if (posY <= 0) {
      posY = 0;
      landingDip = Math.min(0.16, Math.abs(velocityY) * 0.015);
      velocityY = 0;
      isGrounded = true;
      playFootstepSFX(true);
    }
  }
  if (landingDip > 0.001) {
    landingDip *= Math.exp(-10.0 * delta);
  } else {
    landingDip = 0;
  }

  direction.z = Number(moveState.forward) - Number(moveState.backward);
  direction.x = Number(moveState.right) - Number(moveState.left);
  direction.normalize();

  const isMoving = moveState.forward || moveState.backward || moveState.left || moveState.right;
  const isSprinting = isMoving && moveState.shift && isGrounded;
  const currentSpeed = moveState.shift ? RUN_SPEED : WALK_SPEED;

  // Dynamic Sprint FOV Kick (smooth exponential feel)
  const targetFov = isSprinting ? SPRINT_FOV : BASE_FOV;
  if (Math.abs(targetFov - currentFov) > 0.05) {
    currentFov += (targetFov - currentFov) * (1.0 - Math.exp(-8.5 * delta));
    camera.fov = currentFov;
    camera.updateProjectionMatrix();
  }

  // Frame-rate independent velocity interpolation
  const damp = 1.0 - Math.exp(-13.0 * delta);
  const targetVelX = direction.x * currentSpeed;
  const targetVelZ = -direction.z * currentSpeed;

  velocity.x += (targetVelX - velocity.x) * damp;
  velocity.z += (targetVelZ - velocity.z) * damp;

  _fwd.set(0, 0, -1).applyAxisAngle(_upAxis, euler.y);
  _right.set(1, 0, 0).applyAxisAngle(_upAxis, euler.y);

  const dx = _fwd.x * (-velocity.z * delta) + _right.x * (velocity.x * delta);
  const dz = _fwd.z * (-velocity.z * delta) + _right.z * (velocity.x * delta);

  // Subtle strafe camera roll banking (±1.0 deg) in first-person
  const targetRoll = cameraMode === "first-person" && isLocked
    ? -direction.x * (moveState.shift ? 0.022 : 0.015)
    : 0;
  currentRoll += (targetRoll - currentRoll) * (1.0 - Math.exp(-10.0 * delta));

  // Auto-hide center crosshair in 3rd-person unless targeting an interactive terminal
  const ch = document.getElementById("crosshair");
  if (ch) {
    const showReticle = cameraMode === "first-person" || ch.classList.contains("targeting");
    ch.style.opacity = showReticle ? "" : "0";
  }

  if (cameraMode === "first-person") {
    const resolved = resolveCollisions(camera.position.x, camera.position.z, dx, dz);
    camera.position.x = resolved.x;
    camera.position.z = resolved.z;

    const bobMult = moveState.shift ? 14 : 9;
    const bobAmp = moveState.shift ? 0.055 : 0.032;

    if (isMoving && isGrounded) {
      walkTime += delta * bobMult;
      const s = Math.sin(walkTime);
      // Trigger footstep audio on stride trough
      if (lastStepSin >= 0 && s < 0) playFootstepSFX(moveState.shift);
      lastStepSin = s;

      camera.position.y = EYE_HEIGHT + posY - landingDip + s * bobAmp;

      if (armsGroup) {
        const baseY = viewModelLoaded ? -1.55 : 0;
        armsGroup.position.y = baseY + Math.sin(walkTime * 2) * 0.015;
        armsGroup.rotation.z = s * 0.022;
      }
    } else {
      walkTime = 0;
      lastStepSin = 0;
      camera.position.y += (EYE_HEIGHT + posY - landingDip - camera.position.y) * Math.min(1, delta * 12);

      if (armsGroup) {
        const baseY = viewModelLoaded ? -1.55 : 0;
        armsGroup.position.y += (baseY - armsGroup.position.y) * Math.min(1, delta * 8);
        armsGroup.rotation.z += (0 - armsGroup.rotation.z) * Math.min(1, delta * 8);
      }
    }

    if (Math.abs(currentRoll) > 0.0002) {
      euler.z = currentRoll;
      camera.quaternion.setFromEuler(euler);
    } else if (euler.z !== 0) {
      euler.z = 0;
      camera.quaternion.setFromEuler(euler);
    }

    animateArmBones(delta, isMoving);

    _playerWorldPos.copy(camera.position);

    if (playerBodyMesh) {
      playerBodyMesh.position.set(camera.position.x, posY, camera.position.z);
      playerBodyMesh.rotation.y = euler.y;
      characterYaw = euler.y;
    }

  } else {
    // Third-person mode (smooth velocity-aligned turn + wall clamp + wheel zoom)
    if (playerBodyMesh) {
      const resolved = resolveCollisions(playerBodyMesh.position.x, playerBodyMesh.position.z, dx, dz);
      playerBodyMesh.position.x = resolved.x;
      playerBodyMesh.position.z = resolved.z;
      playerBodyMesh.position.y = posY;

      const worldSpeed = Math.hypot(dx, dz) / Math.max(0.001, delta);
      if (worldSpeed > 0.35) {
        // Model forward is -Z -> yaw = atan2(-vx, -vz)
        const targetYaw = Math.atan2(-dx, -dz);
        let diff = targetYaw - characterYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        characterYaw += diff * (1.0 - Math.exp(-12.5 * delta));
      }
      playerBodyMesh.rotation.y = characterYaw;

      if (isMoving && isGrounded) {
        walkTime += delta * (moveState.shift ? 12.5 : 8.5);
        const s = Math.sin(walkTime);
        if (lastStepSin >= 0 && s < 0) playFootstepSFX(moveState.shift);
        lastStepSin = s;
      } else {
        lastStepSin = 0;
      }

      TP_OFFSET.set(0, 1.35 + (tpCamDist - 3.9) * 0.25, tpCamDist);
      _tpOff.copy(TP_OFFSET).applyAxisAngle(_upAxis, euler.y);
      tpTargetPos.set(
        Math.max(BOUND_MIN_X + 0.6, Math.min(BOUND_MAX_X - 0.6, playerBodyMesh.position.x + _tpOff.x)),
        playerBodyMesh.position.y + EYE_HEIGHT + _tpOff.y - landingDip,
        Math.max(-5.1, Math.min(BOUND_MAX_Z - 0.4, playerBodyMesh.position.z + _tpOff.z))
      );

      camera.position.lerp(tpTargetPos, 1.0 - Math.exp(-11.0 * delta));

      _lookTarget.set(
        playerBodyMesh.position.x,
        playerBodyMesh.position.y + EYE_HEIGHT * 0.92,
        playerBodyMesh.position.z
      );
      camera.lookAt(_lookTarget);

      _playerWorldPos.copy(playerBodyMesh.position);
      _playerWorldPos.y = EYE_HEIGHT + posY;
    }
  }
}

export function getPlayerPosition() {
  return _playerWorldPos.length() > 0 ? _playerWorldPos : (camera ? camera.position : new THREE.Vector3());
}

export function setPlayerPosition(x, y, z, facingYaw = null) {
  const targetY = y || 0;
  if (camera) {
    camera.position.set(x, targetY + EYE_HEIGHT, z);
  }
  if (playerBodyMesh) {
    playerBodyMesh.position.set(x, targetY, z);
    if (facingYaw !== null) {
      playerBodyMesh.rotation.y = facingYaw;
    }
  }
  if (facingYaw !== null) {
    euler.y = facingYaw;
    euler.x = 0;
    characterYaw = facingYaw;
    if (camera) camera.quaternion.setFromEuler(euler);
  }
  _playerWorldPos.set(x, targetY + EYE_HEIGHT, z);
  velocity.set(0, 0, 0);
  velocityY = 0;
  posY = 0;
  isGrounded = true;
}

function safeRequestPointerLock(el) {
  if (!el || typeof el.requestPointerLock !== "function") return;
  try {
    const maybePromise = el.requestPointerLock();
    if (maybePromise && typeof maybePromise.catch === "function") {
      maybePromise.catch(() => {});
    }
  } catch {
    // Ignore pointer-lock errors in embedded webviews or non-fullscreen contexts
  }
}

export function getControls() {
  return {
    isLocked,
    lock: () => safeRequestPointerLock(domElement),
    unlock: () => document.exitPointerLock && document.exitPointerLock(),
  };
}

// --- Sit-at-terminal camera transition ---
let movementLocked = false;
let tweenHandle = null;
let standPosition = new THREE.Vector3(0, EYE_HEIGHT, 5.5);

export function isMovementLocked() {
  return movementLocked;
}

function tweenCamera(toPos, toLookAt, duration, onDone) {
  if (!camera) return;
  if (tweenHandle) cancelAnimationFrame(tweenHandle);
  const fromPos = camera.position.clone();
  const fromQuat = camera.quaternion.clone();

  const lookMatrix = new THREE.Matrix4().lookAt(toPos, toLookAt, camera.up);
  const toQuat = new THREE.Quaternion().setFromRotationMatrix(lookMatrix);

  const start = performance.now();
  function step(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    camera.position.lerpVectors(fromPos, toPos, eased);
    camera.quaternion.slerpQuaternions(fromQuat, toQuat, eased);
    if (armsGroup) {
      // Push arms slightly forward as the player sits down
      const baseZ = viewModelLoaded ? -0.15 : 0;
      armsGroup.position.z = baseZ + (-0.06 * eased);
    }
    if (t < 1) {
      tweenHandle = requestAnimationFrame(step);
    } else {
      tweenHandle = null;
      if (onDone) onDone();
    }
  }
  tweenHandle = requestAnimationFrame(step);
}

export function sitAt(seatPositionOrCam, seatLookAtOrPos, onSeatedOrLookAt, maybeCallback) {
  let pos, lookAt, cb;
  if (seatPositionOrCam && seatPositionOrCam.isCamera) {
    pos = seatLookAtOrPos;
    lookAt = onSeatedOrLookAt;
    cb = maybeCallback;
  } else {
    pos = seatPositionOrCam;
    lookAt = seatLookAtOrPos;
    cb = onSeatedOrLookAt;
  }

  // Lock movement FIRST, zero motion immediately
  movementLocked = true;
  velocity.set(0, 0, 0);
  velocityY = 0;
  posY = 0;
  isGrounded = true;
  moveState.forward = false;
  moveState.backward = false;
  moveState.left = false;
  moveState.right = false;
  moveState.shift = false;

  if (document.exitPointerLock) document.exitPointerLock();

  if (tweenHandle) {
    cancelAnimationFrame(tweenHandle);
    tweenHandle = null;
  }

  if (camera) {
    standPosition.copy(camera.position);
    standPosition.y = EYE_HEIGHT;
  }

  const currentPos = (cameraMode === "third-person" && playerBodyMesh)
    ? playerBodyMesh.position.clone()
    : (camera ? camera.position.clone() : pos.clone());

  const startX = currentPos.x;
  const startZ = currentPos.z;
  const targetX = pos.x;
  const targetZ = pos.z;

  const dx = targetX - startX;
  const dz = targetZ - startZ;
  const walkDist = Math.sqrt(dx * dx + dz * dz);
  const walkDuration = Math.min(650, Math.max(300, walkDist * 260));

  const startYaw = playerBodyMesh ? playerBodyMesh.rotation.y : euler.y;
  // Model forward is -Z, so facing vector (lookAt - pos) requires Math.atan2(pos.x - lookAt.x, pos.z - lookAt.z)
  const finalFacingYaw = Math.atan2(pos.x - lookAt.x, pos.z - lookAt.z);

  // ── Stage 1: Character walks to the chair ──────────────────────────────────
  const walkStart = performance.now();

  function walkStep(now) {
    const t = Math.min(1, (now - walkStart) / walkDuration);
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    const curX = THREE.MathUtils.lerp(startX, targetX, eased);
    const curZ = THREE.MathUtils.lerp(startZ, targetZ, eased);

    if (playerBodyMesh) {
      playerBodyMesh.position.set(curX, 0, curZ);
      playerBodyMesh.rotation.y = THREE.MathUtils.lerp(startYaw, finalFacingYaw, eased);
    }
    if (camera) {
      if (cameraMode === "first-person") {
        camera.position.set(curX, EYE_HEIGHT, curZ);
      }
    }

    if (t < 1) {
      tweenHandle = requestAnimationFrame(walkStep);
    } else {
      // ── Stage 2: Character is at chair; play full sitting animation ────────
      tweenHandle = null;
      if (playerBodyMesh) {
        playerBodyMesh.position.set(pos.x, 0, pos.z);
        playerBodyMesh.rotation.y = finalFacingYaw;
      }

      setPlayerSittingState(true);

      const sitDuration = 680;
      if (cameraMode === "third-person") {
        const seatFacing = lookAt.clone().sub(pos).normalize();
        // Camera positioned behind-and-to-the-side of seated character, looking towards desk & door
        const tpSeatCamPos = pos.clone().add(
          new THREE.Vector3(-seatFacing.z * 1.3 - seatFacing.x * 2.2, 1.45, seatFacing.x * 1.3 - seatFacing.z * 2.2)
        );
        const tpSeatLookAt = pos.clone().add(new THREE.Vector3(0, 0.95, 0)).addScaledVector(seatFacing, 0.9);
        tweenCamera(tpSeatCamPos, tpSeatLookAt, sitDuration, () => {
          // Sitting fully completed! Only now invoke callback to open editor
          if (cb) cb();
        });
      } else {
        const seatedCamPos = new THREE.Vector3(pos.x, 1.18, pos.z);
        tweenCamera(seatedCamPos, lookAt, sitDuration, () => {
          // Sitting fully completed! Only now invoke callback to open editor
          if (cb) cb();
        });
      }
    }
  }

  walkStep(walkStart);
}

export function standUp(onStood) {
  setPlayerSittingState(false);
  velocity.set(0, 0, 0);
  moveState.forward = false;
  moveState.backward = false;
  moveState.left = false;
  moveState.right = false;
  moveState.shift = false;

  const backTo = standPosition.clone();
  const lookAt = backTo.clone().add(new THREE.Vector3(0, 0, -1));
  tweenCamera(backTo, lookAt, 420, () => {
    if (camera) {
      camera.position.copy(backTo);
      euler.setFromQuaternion(camera.quaternion, "YXZ");
    }
    if (armsGroup) {
      const baseZ = viewModelLoaded ? -0.15 : 0;
      armsGroup.position.z = baseZ;
    }
    movementLocked = false;
    if (domElement) {
      domElement.requestPointerLock();
    }
    if (onStood) onStood();
  });
}

export function ejectPlayerFromDesk(onEjected) {
  setPlayerSittingState(false);
  velocity.set(0, 0, 0);
  moveState.forward = false;
  moveState.backward = false;
  moveState.left = false;
  moveState.right = false;
  moveState.shift = false;

  // Stand up and push back slightly from desk
  const backTo = standPosition.clone();
  // Apply a backward push relative to desk
  backTo.z -= 1.6;
  if (playerBodyMesh) {
    playerBodyMesh.position.set(backTo.x, 0, backTo.z);
  }

  const lookAt = backTo.clone().add(new THREE.Vector3(0, 0, 1));
  tweenCamera(backTo, lookAt, 450, () => {
    if (camera) {
      camera.position.copy(backTo);
      euler.setFromQuaternion(camera.quaternion, "YXZ");
    }
    if (armsGroup) {
      const baseZ = viewModelLoaded ? -0.15 : 0;
      armsGroup.position.z = baseZ;
    }
    movementLocked = false;
    if (domElement && !document.getElementById("pycharm-ide")?.classList.contains("hidden")) {
      // Don't lock pointer if modal somehow still visible
    } else if (domElement) {
      domElement.requestPointerLock();
    }
    if (onEjected) onEjected();
  });
}

// Compatibility exports
export const standPlayerUp = standUp;
export function setPlayerBodyMesh(mesh) {
  playerBodyMesh = mesh;
}
export function getPlayerFacingY() {
  return euler ? euler.y : 0;
}
export function getIsMoving() {
  return moveState.forward || moveState.backward || moveState.left || moveState.right;
}
export function getVelocity() {
  return velocity;
}
