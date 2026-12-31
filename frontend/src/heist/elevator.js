// BlackVault — Physically Simulated Manually Controlled Elevator System
// State Machine:
//   IDLE -> DOORS_OPENING -> WAITING -> DOORS_CLOSING -> MOVING -> ARRIVING -> DOORS_OPENING -> IDLE
//   (+ EMERGENCY_STOP brake hold with smooth resume!)
// Mounts the real Blender 5.3.1 elevator_cabin.glb inside the central core shaft and rides smoothly
// between Ground (G / 0), 01, 02, 03, 04, and Rooftop (R / 5) with ZERO teleportation!

import { FLOOR_H, CORE_R, ROOF_Y } from "./constants.js";
import { bvLoadAssetContainerAsync } from "../pbrSynth.js";

const B = window.BABYLON;

export const ELEVATOR_STATES = {
  IDLE: "IDLE",
  DOORS_OPENING: "DOORS_OPENING",
  WAITING: "WAITING",
  DOORS_CLOSING: "DOORS_CLOSING",
  MOVING: "MOVING",
  ARRIVING: "ARRIVING",
  EMERGENCY_STOP: "EMERGENCY_STOP",
};

export const FLOOR_LABELS = { 0: "G", 1: "01", 2: "02", 3: "03", 4: "04", 5: "R" };

export function floorElevationY(floorId) {
  if (floorId >= 5) return ROOF_Y + 1.40; // Rooftop deck top (28.40m)
  return floorId * FLOOR_H + 0.10;         // Interior slab top
}

// Cabin sits inside the North face of the circular core shaft so its doorway opens flush at z = CORE_R + 0.14!
export const CABIN_CENTER_Z = CORE_R - 1.50; // 3.10m
export const CABIN_DOOR_Z   = CORE_R + 0.14; // 4.74m
export const CABIN_BOUNDS = { minX: -1.32, maxX: 1.32, minZ: 1.95, maxZ: 4.55 };

export function isInsideElevatorCabin(x, z) {
  return x >= CABIN_BOUNDS.minX - 0.18 && x <= CABIN_BOUNDS.maxX + 0.18 &&
         z >= CABIN_BOUNDS.minZ - 0.12 && z <= CABIN_BOUNDS.maxZ + 0.25;
}

export function isApproachingElevator(x, z) {
  return Math.abs(x) < 3.4 && z >= CORE_R + 0.15 && z <= CORE_R + 4.4;
}

function findNode(m, pattern) {
  let cur = m?._obj;
  let best = null;
  while (cur && cur.name !== "bvLHWorld") {
    if (pattern.test(cur.name || "")) best = cur;
    if (!cur.parent || cur.parent.name === "Scene" || /_holder$/.test(cur.parent.name || "")) break;
    cur = cur.parent;
  }
  return best || (pattern.test(m?.name || "") ? (m._obj || m) : null);
}

export function createElevatorSystem(scene, floors, hooks = {}) {
  const root = new B.TransformNode("bvElevatorCabinRoot", scene);
  let cabinY = floorElevationY(4);
  root.position.set(0, cabinY, CABIN_CENTER_Z);

  let cabDoorL = null;
  let cabDoorR = null;
  let cabBaseXL = -0.64;
  let cabBaseXR = 0.64;
  let loaded = false;

  // Warm soft architectural ceiling light strictly inside the cabin (lights walnut + brass + player!)
  const cabLight = new B.PointLight("bvCabinLight", new B.Vector3(0, cabinY + 2.75, CABIN_CENTER_Z), scene);
  cabLight.diffuse = B.Color3.FromHexString("#FFF0D8");
  cabLight.specular = B.Color3.FromHexString("#FFE2B8");
  cabLight.intensity = 0.85;
  cabLight.range = 6.2;

  // State machine fields
  let state = ELEVATOR_STATES.IDLE;
  let currentFloor = 4;
  let displayFloor = 4;
  let targetFloor = 4;
  let pendingFloor = null;
  let doorOpen = 0;         // 0 = closed, 1 = fully open
  let waitTimer = 0;
  let arriveTimer = 0;
  let moveSpeed = 0;        // signed m/s along Y
  let startY = cabinY;
  let destY = cabinY;
  let lastDir = 0;          // -1 down, +1 up, 0 stopped
  let pausedFromMoving = false;
  let playerInside = false;
  let lastActiveDoorFloor = 4;
  let statusMessage = "";
  let statusTimer = 0;

  // Stream real Blender 5.3.1 elevator_cabin.glb
  const loadPromise = bvLoadAssetContainerAsync(B, "/assets/models/architecture/", "elevator_cabin.glb", scene)
    .then((container) => {
      const inst = container.instantiateModelsToScene((n) => `blCab_${n}`, false);
      const holder = new B.TransformNode("blCab_holder", scene);
      holder.parent = root;
      inst.rootNodes.forEach((rn) => {
        rn.parent = holder;
        rn.getChildMeshes(false).forEach((m) => {
          m.isPickable = false;
          m.receiveShadows = true;
          const tm = m.material?._mat || m.material;
          if (tm) {
            const nm = String(tm.name || "").toLowerCase();
            if (nm.includes("mirror")) { tm.roughness = 0.10; tm.metalness = 0.94; tm.envMapIntensity = 1.25; }
            else if (nm.includes("steel") || nm.includes("brass")) { tm.envMapIntensity = 1.05; if (tm.normalScale) tm.normalScale.set(0.28, 0.28); }
            else if (nm.includes("ceil")) { tm.emissiveIntensity = 1.1; }
            else { tm.envMapIntensity = 0.72; }
            tm.needsUpdate = true;
          }
          if (!cabDoorL) cabDoorL = findNode(m, /cab_door_l/i);
          if (!cabDoorR) cabDoorR = findNode(m, /cab_door_r/i);
        });
      });
      if (cabDoorL) cabBaseXL = cabDoorL.position.x;
      if (cabDoorR) cabBaseXR = cabDoorR.position.x;
      loaded = true;
      applyDoorVisuals(currentFloor, doorOpen);
      console.log("[BlackVault Elevator] Mounted real Blender elevator_cabin.glb!", {
        doorL: cabDoorL?.name || null,
        doorR: cabDoorR?.name || null,
        baseXL: cabBaseXL,
        baseXR: cabBaseXR,
      });
      return true;
    })
    .catch((err) => {
      console.warn("[BlackVault Elevator] Could not load elevator_cabin.glb:", err);
      return false;
    });

  function setStatus(msg, dur = 2.6) {
    statusMessage = msg;
    statusTimer = dur;
    hooks.onStateChange?.(getSnapshot());
  }

  function applyDoorVisuals(floorId, frac) {
    const k = Math.max(0, Math.min(1, frac));
    // Smooth eased slide (feels heavy & damped like real hydraulic doors!)
    const e = k * k * (3 - 2 * k);
    if (cabDoorL) cabDoorL.position.x = cabBaseXL - e * 1.32;
    if (cabDoorR) cabDoorR.position.x = cabBaseXR + e * 1.32;

    const term = floors[floorId]?.elevatorTerminal;
    if (term && typeof term.setDoorOpen === "function") {
      term.setDoorOpen(e);
    }
    if (lastActiveDoorFloor !== floorId) {
      const prevTerm = floors[lastActiveDoorFloor]?.elevatorTerminal;
      if (prevTerm && typeof prevTerm.setDoorOpen === "function") prevTerm.setDoorOpen(0);
      lastActiveDoorFloor = floorId;
    }
  }

  function syncToFloor(floorId) {
    currentFloor = floorId;
    displayFloor = floorId;
    targetFloor = floorId;
    pendingFloor = null;
    cabinY = floorElevationY(floorId) - 0.04;
    root.position.y = cabinY;
    cabLight.position.set(0, cabinY + 2.75, CABIN_CENTER_Z);
    doorOpen = 0;
    state = ELEVATOR_STATES.IDLE;
    moveSpeed = 0;
    lastDir = 0;
    pausedFromMoving = false;
    applyDoorVisuals(floorId, 0);
    hooks.onStateChange?.(getSnapshot());
  }

  function requestOpenDoors() {
    if (state === ELEVATOR_STATES.MOVING || state === ELEVATOR_STATES.ARRIVING) {
      setStatus("Doors locked while moving", 2.0);
      return false;
    }
    if (state === ELEVATOR_STATES.EMERGENCY_STOP) {
      setStatus("Emergency stop active — resume first", 2.2);
      return false;
    }
    if (state === ELEVATOR_STATES.IDLE || state === ELEVATOR_STATES.DOORS_CLOSING) {
      state = ELEVATOR_STATES.DOORS_OPENING;
      hooks.onDoorOpen?.(currentFloor);
      hooks.onStateChange?.(getSnapshot());
      return true;
    }
    if (state === ELEVATOR_STATES.WAITING) {
      waitTimer = 6.5;
      return true;
    }
    return false;
  }

  function requestCloseDoors() {
    if (state === ELEVATOR_STATES.WAITING || state === ELEVATOR_STATES.DOORS_OPENING) {
      state = ELEVATOR_STATES.DOORS_CLOSING;
      hooks.onDoorClose?.(currentFloor);
      hooks.onStateChange?.(getSnapshot());
      return true;
    }
    return false;
  }

  function requestFloor(destFloor) {
    if (destFloor < 0 || destFloor > 5) return false;
    if (state === ELEVATOR_STATES.EMERGENCY_STOP) {
      setStatus("Release emergency stop to move", 2.2);
      return false;
    }
    // Check gameplay lock hook (e.g., Python/ML challenge gate)
    const access = hooks.checkFloorAccess ? hooks.checkFloorAccess(destFloor, currentFloor) : { allowed: true };
    if (!access.allowed) {
      setStatus(access.reason || "Floor restricted", 2.6);
      if (access.triggerOverride && typeof hooks.onLockedFloorClick === "function") {
        hooks.onLockedFloorClick(destFloor);
      }
      return false;
    }
    if (destFloor === currentFloor && state !== ELEVATOR_STATES.MOVING) {
      requestOpenDoors();
      return true;
    }
    if (!playerInside) {
      requestOpenDoors();
      setStatus("Step inside cabin to travel", 2.2);
      return false;
    }
    if (state === ELEVATOR_STATES.MOVING || state === ELEVATOR_STATES.ARRIVING) {
      setStatus("Elevator in transit", 1.6);
      return false;
    }

    pendingFloor = destFloor;
    targetFloor = destFloor;
    startY = cabinY;
    destY = floorElevationY(destFloor) - 0.04;
    lastDir = destY > startY ? 1 : -1;
    setStatus(`En route to ${FLOOR_LABELS[destFloor]}`, 2.5);

    if (doorOpen > 0.02 || state === ELEVATOR_STATES.WAITING || state === ELEVATOR_STATES.DOORS_OPENING) {
      state = ELEVATOR_STATES.DOORS_CLOSING;
      hooks.onDoorClose?.(currentFloor);
    } else {
      state = ELEVATOR_STATES.MOVING;
      moveSpeed = 0;
      hooks.onMoveStart?.(currentFloor, destFloor, lastDir);
    }
    hooks.onStateChange?.(getSnapshot());
    return true;
  }

  function toggleEmergencyStop() {
    if (state === ELEVATOR_STATES.EMERGENCY_STOP) {
      if (pausedFromMoving && pendingFloor !== null) {
        state = ELEVATOR_STATES.MOVING;
        pausedFromMoving = false;
        setStatus(`Resuming to ${FLOOR_LABELS[pendingFloor]}`, 2.2);
        hooks.onMoveStart?.(displayFloor, pendingFloor, lastDir);
      } else {
        state = ELEVATOR_STATES.IDLE;
        setStatus("Brake released", 2.0);
      }
      hooks.onStateChange?.(getSnapshot());
      return false;
    }
    if (state === ELEVATOR_STATES.MOVING || state === ELEVATOR_STATES.ARRIVING || state === ELEVATOR_STATES.DOORS_CLOSING) {
      pausedFromMoving = (state === ELEVATOR_STATES.MOVING || state === ELEVATOR_STATES.ARRIVING);
      moveSpeed = 0;
      state = ELEVATOR_STATES.EMERGENCY_STOP;
      setStatus("Emergency brake engaged", 4.0);
      hooks.onEmergencyStop?.();
      hooks.onStateChange?.(getSnapshot());
      return true;
    }
    setStatus("Cabin stationary", 1.6);
    return false;
  }

  function update(dt, playerPos) {
    if (statusTimer > 0) {
      statusTimer = Math.max(0, statusTimer - dt);
      if (statusTimer === 0) statusMessage = "";
    }

    const insideNow = Boolean(playerPos) && isInsideElevatorCabin(playerPos.x, playerPos.z);
    if (insideNow !== playerInside) {
      playerInside = insideNow;
      hooks.onPlayerCabinChange?.(playerInside, currentFloor);
    }

    // Keep waiting timer alive while player stands inside choosing a floor
    if (state === ELEVATOR_STATES.WAITING) {
      waitTimer = playerInside ? Math.max(waitTimer, 2.5) : waitTimer - dt;
      if (waitTimer <= 0) {
        state = ELEVATOR_STATES.DOORS_CLOSING;
        hooks.onDoorClose?.(currentFloor);
        hooks.onStateChange?.(getSnapshot());
      }
    } else if (state === ELEVATOR_STATES.DOORS_OPENING) {
      doorOpen = Math.min(1, doorOpen + dt * 1.45);
      applyDoorVisuals(currentFloor, doorOpen);
      if (doorOpen >= 1) {
        state = ELEVATOR_STATES.WAITING;
        waitTimer = 6.5;
        hooks.onStateChange?.(getSnapshot());
      }
    } else if (state === ELEVATOR_STATES.DOORS_CLOSING) {
      doorOpen = Math.max(0, doorOpen - dt * 1.55);
      applyDoorVisuals(currentFloor, doorOpen);
      if (doorOpen <= 0) {
        if (pendingFloor !== null && pendingFloor !== currentFloor) {
          state = ELEVATOR_STATES.MOVING;
          moveSpeed = 0;
          hooks.onMoveStart?.(currentFloor, pendingFloor, lastDir);
          hooks.onFloorVisibilitySwap?.(currentFloor, pendingFloor, 0);
        } else {
          state = ELEVATOR_STATES.IDLE;
          lastDir = 0;
        }
        hooks.onStateChange?.(getSnapshot());
      }
    } else if (state === ELEVATOR_STATES.MOVING) {
      const dist = destY - cabinY;
      const absD = Math.abs(dist);
      const dir = dist >= 0 ? 1 : -1;
      lastDir = dir;

      // Smooth S-curve acceleration (2.6 m/s²), cruise (3.8 m/s), deceleration ramp
      const maxCruise = 3.8;
      const decelCap = Math.sqrt(Math.max(0.05, 2 * 2.4 * absD));
      const targetSpd = Math.min(maxCruise, decelCap);
      const accel = absD < 1.8 ? 5.2 : 3.2;
      moveSpeed += (dir * targetSpd - moveSpeed) * (1 - Math.exp(-accel * dt));

      const step = moveSpeed * dt;
      if (Math.abs(step) >= absD || absD < 0.025) {
        cabinY = destY;
        moveSpeed = 0;
        state = ELEVATOR_STATES.ARRIVING;
        arriveTimer = 0.36;
        currentFloor = pendingFloor;
        displayFloor = pendingFloor;
        hooks.onFloorArrived?.(currentFloor);
        hooks.onStateChange?.(getSnapshot());
      } else {
        cabinY += step;
        // Live floor indicator updates naturally as cabin passes each floor height!
        const est = cabinY >= ROOF_Y - 0.5 ? 5 : Math.max(0, Math.min(4, Math.round((cabinY - 0.06) / FLOOR_H)));
        if (est !== displayFloor) {
          displayFloor = est;
          hooks.onFloorPass?.(est);
          hooks.onStateChange?.(getSnapshot());
        }
      }
      root.position.y = cabinY;
      cabLight.position.set(0, cabinY + 2.75, CABIN_CENTER_Z);
    } else if (state === ELEVATOR_STATES.ARRIVING) {
      arriveTimer -= dt;
      if (arriveTimer <= 0) {
        pendingFloor = null;
        lastDir = 0;
        state = ELEVATOR_STATES.DOORS_OPENING;
        hooks.onChime?.(currentFloor);
        hooks.onDoorOpen?.(currentFloor);
        hooks.onStateChange?.(getSnapshot());
      }
    }

    // Keep cabin lighting warm & luminous inside cabin so walnut + brass + mirror read crisply from lobby!
    const targetLit = (playerInside || state === ELEVATOR_STATES.MOVING || doorOpen > 0.12) ? 2.40 : 0.85;
    cabLight.intensity += (targetLit - cabLight.intensity) * Math.min(1, dt * 6);
  }

  function getSnapshot() {
    return {
      state,
      currentFloor,
      displayFloor,
      displayLabel: FLOOR_LABELS[displayFloor] || "04",
      targetFloor,
      doorOpen,
      moveSpeed,
      direction: lastDir,
      playerInside,
      cabinY,
      floorTopY: cabinY + 0.04,
      statusMessage,
      isDoorsPassable: doorOpen > 0.72,
      isLockedClosed: state === ELEVATOR_STATES.MOVING || state === ELEVATOR_STATES.ARRIVING || state === ELEVATOR_STATES.EMERGENCY_STOP || doorOpen <= 0.72,
      loaded,
    };
  }

  return {
    root,
    loadPromise,
    syncToFloor,
    requestOpenDoors,
    requestCloseDoors,
    requestFloor,
    toggleEmergencyStop,
    update,
    getSnapshot,
    setStatus,
    getDoorOpen: () => doorOpen,
    isMoving: () => state === ELEVATOR_STATES.MOVING || state === ELEVATOR_STATES.ARRIVING,
    isPlayerInside: () => playerInside,
  };
}
