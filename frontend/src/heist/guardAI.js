// Guard Patrol AI — Exactly Two Among Us-Style Bodyguards Per Floor
// Simple, thrilling stealth loop: Patrol assigned route -> spot player -> IMMEDIATELY CHASE
// at a fair speed slightly slower than the player's running speed -> confront if caught!

import { CORE_R, OUTER_R } from "./constants.js";
import { buildHumanCharacter, createGuardVisionCone } from "./characters.js";

const B = window.BABYLON;

function segIntersectsAABB(x1, z1, x2, z2, b) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  let tmin = 0;
  let tmax = 1;
  if (Math.abs(dx) < 1e-6) {
    if (x1 < b.minX || x1 > b.maxX) return false;
  } else {
    let t1 = (b.minX - x1) / dx;
    let t2 = (b.maxX - x1) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  if (Math.abs(dz) < 1e-6) {
    if (z1 < b.minZ || z1 > b.maxZ) return false;
  } else {
    let t1 = (b.minZ - z1) / dz;
    let t2 = (b.maxZ - z1) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  return true;
}

function segIntersectsCore(x1, z1, x2, z2, radius = CORE_R - 0.15) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return false;
  const t = Math.max(0, Math.min(1, -(x1 * dx + z1 * dz) / lenSq));
  const cx = x1 + t * dx;
  const cz = z1 + t * dz;
  return cx * cx + cz * cz < radius * radius;
}

function hasLineOfSight(ax, az, bx, bz, coverBoxes) {
  if (segIntersectsCore(ax, az, bx, bz)) return false;
  for (let i = 0; i < coverBoxes.length; i++) {
    if (segIntersectsAABB(ax, az, bx, bz, coverBoxes[i])) return false;
  }
  return true;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createFloorGuards(scene, floorDef, floorGroup, shadowGen = null) {
  const list = [];
  // Enforce strictly EXACTLY TWO bodyguards per floor
  const defs = (floorDef.guards || []).slice(0, 2);

  defs.forEach((gd, i) => {
    const start = gd.route[0];
    const rig = buildHumanCharacter(scene, {
      name: `guard_${floorDef.id}_${i}`,
      coatHex: "#1E3A5F",
      pantsHex: "#1E293B",
      trimHex: "#E11D48",
      skinHex: i === 0 ? "#B88052" : "#C99163",
      hairHex: "#141010",
      isGuard: true,
    }, shadowGen);

    rig.root.position.set(start.x, 0.08, start.z);
    rig.root.rotation.y = start.look || 0;
    rig.root.parent = floorGroup;

    const cone = createGuardVisionCone(scene, rig.root, gd.range || 12, gd.fovDeg || 58);

    list.push({
      id: gd.name || `Guard ${i + 1}`,
      rig,
      cone,
      def: gd,
      x: start.x,
      z: start.z,
      yaw: start.look || 0,
      wpIndex: 1 % gd.route.length,
      pauseTimer: 0.05,
      aiState: "PATROL", // PATROL | CHASE
      suspicion: 0,      // 0..1 (jumps straight to 1 on sight for immediate chase)
      lastSeenPos: null,
      loseSightTimer: 0,
      speed: gd.speed || 2.4,
      chaseSpeed: gd.chaseSpeed || 5.4, // Always slower than player's 7.2 m/s run speed!
      range: gd.range || 12,
      halfFovRad: ((gd.fovDeg || 58) * Math.PI) / 360,
    });
  });

  function setConeColor(cone, aiState) {
    if (aiState === "CHASE" || aiState === "ALERT") {
      cone.mat.diffuseColor = B.Color3.FromHexString("#FCA5A5");
      cone.mat.emissiveColor = B.Color3.FromHexString("#EF4444");
      cone.mat.alpha = 0.34;
    } else {
      cone.mat.diffuseColor = B.Color3.FromHexString("#FDE68A");
      cone.mat.emissiveColor = B.Color3.FromHexString("#F59E0B");
      cone.mat.alpha = 0.20;
    }
  }

  function stepToward(g, tx, tz, spd, dt, colliders = []) {
    const dx = tx - g.x;
    const dz = tz - g.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.14) return 0;

    const targetYaw = Math.atan2(dx, dz);
    const diff = wrapAngle(targetYaw - g.yaw);
    g.yaw += diff * Math.min(1, dt * 8.0);

    const step = Math.min(dist, spd * dt);
    let nx = g.x + (dx / dist) * step;
    let nz = g.z + (dz / dist) * step;

    // Round circular core & outer curtain-wall containment with smooth obstacle sliding
    const r = Math.hypot(nx, nz);
    if (r < CORE_R + 0.72) {
      const s = (CORE_R + 0.72) / Math.max(0.01, r);
      nx *= s; nz *= s;
    }
    if (r > OUTER_R - 0.85) {
      const s = (OUTER_R - 0.85) / r;
      nx *= s; nz *= s;
    }
    const pad = 0.44;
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
    g.x = nx;
    g.z = nz;
    return spd;
  }

  function update(dt, playerPos, playerFlags, coverBoxes = [], colliders = []) {
    let anyChase = false;
    let caught = false;
    let catcherGuard = null;
    let nearestDist = Infinity;

    for (const g of list) {
      const dx = playerPos.x - g.x;
      const dz = playerPos.z - g.z;
      const dist = Math.hypot(dx, dz);
      if (dist < nearestDist) nearestDist = dist;

      const angleToPlayer = Math.atan2(dx, dz);
      const angleDiff = Math.abs(wrapAngle(angleToPlayer - g.yaw));

      const inCone = !playerFlags.graceActive && dist < g.range && angleDiff < g.halfFovRad;
      const seesPlayer = inCone && hasLineOfSight(g.x, g.z, playerPos.x, playerPos.z, coverBoxes);
      const closeBump = !playerFlags.graceActive && dist < 2.75 && hasLineOfSight(g.x, g.z, playerPos.x, playerPos.z, coverBoxes);

      // Core rule: If a guard sees the player -> IMMEDIATELY START CHASING!
      if (seesPlayer || closeBump) {
        g.aiState = "CHASE";
        g.suspicion = 1.0;
        g.lastSeenPos = { x: playerPos.x, z: playerPos.z };
        g.loseSightTimer = 4.6;
      } else if (g.aiState === "CHASE") {
        // Keep following last known trail briefly before giving up
        g.loseSightTimer -= dt;
        if (g.loseSightTimer > 0 && hasLineOfSight(g.x, g.z, playerPos.x, playerPos.z, coverBoxes) && dist < g.range * 1.35) {
          g.lastSeenPos = { x: playerPos.x, z: playerPos.z };
        }
        if (g.loseSightTimer <= 0) {
          g.aiState = "PATROL";
          g.suspicion = 0;
          g.lastSeenPos = null;
        }
      }

      let moveSpd = 0;
      let animMode = "idle";

      if (g.aiState === "CHASE") {
        anyChase = true;
        const target = seesPlayer || dist < 6.5 ? playerPos : (g.lastSeenPos || playerPos);
        moveSpd = stepToward(g, target.x, target.z, g.chaseSpeed, dt, colliders);
        animMode = "chase";
        if (dist < 1.50 && !playerFlags.graceActive) {
          caught = true;
          catcherGuard = g;
        }
      } else {
        const wp = g.def.route[g.wpIndex];
        const dWp = Math.hypot(wp.x - g.x, wp.z - g.z);
        if (dWp < 0.55) {
          if (g.pauseTimer > 0) {
            g.pauseTimer -= dt;
            if (typeof wp.look === "number") {
              g.yaw += wrapAngle(wp.look - g.yaw) * Math.min(1, dt * 2.5);
            }
            animMode = "scan";
          } else {
            g.wpIndex = (g.wpIndex + 1) % g.def.route.length;
            g.pauseTimer = g.def.route[g.wpIndex].pause ?? 0.1;
          }
        } else {
          moveSpd = stepToward(g, wp.x, wp.z, g.speed, dt, colliders);
          animMode = "walk";
        }
      }

      g.rig.root.position.set(g.x, 0.08, g.z);
      g.rig.root.rotation.y = g.yaw;
      g.rig.animate(dt, animMode, moveSpd);
      setConeColor(g.cone, g.aiState);
    }

    return {
      maxSusp: anyChase ? 1 : 0,
      anyAlert: anyChase,
      anySusp: false,
      securityStatus: anyChase ? "ALERT" : "NORMAL",
      caught,
      catcherGuard,
      nearestDist,
    };
  }

  function reset() {
    list.forEach((g, i) => {
      const start = g.def.route[0];
      g.x = start.x;
      g.z = start.z;
      g.yaw = start.look || 0;
      g.wpIndex = 1 % g.def.route.length;
      g.pauseTimer = 0.05;
      g.aiState = "PATROL";
      g.suspicion = 0;
      g.lastSeenPos = null;
      g.loseSightTimer = 0;
      g.rig.root.position.set(g.x, 0.08, g.z);
      g.rig.root.rotation.y = g.yaw;
      setConeColor(g.cone, "PATROL");
    });
  }

  function setVisible(v) {
    list.forEach((g) => g.rig.root.setEnabled(v));
  }

  return { guards: list, update, reset, setVisible };
}

// EXACTLY TWO chasing security guards for the Ground Floor Final Escape!
export function createEscapeChaseGuards(scene, floorGroup, shadowGen = null) {
  const spawns = [
    { x: -9.5, z: 8.6, speed: 6.25 }, // slightly slower than player's 8.0 m/s escape sprint
    { x:  9.5, z: 8.6, speed: 6.05 },
  ];
  const guards = spawns.map((sp, i) => {
    const rig = buildHumanCharacter(scene, {
      name: `escGuard_${i}`,
      coatHex: "#1E3A5F",
      pantsHex: "#1E293B",
      trimHex: "#E11D48",
      skinHex: i === 0 ? "#B88052" : "#C99163",
      hairHex: "#141010",
      isGuard: true,
    }, shadowGen);
    rig.root.position.set(sp.x, 0.08, sp.z);
    rig.root.parent = floorGroup;
    const cone = createGuardVisionCone(scene, rig.root, 10, 52);
    cone.mat.diffuseColor = B.Color3.FromHexString("#FCA5A5");
    cone.mat.emissiveColor = B.Color3.FromHexString("#EF4444");
    cone.mat.alpha = 0.30;
    return {
      id: `Escape Guard ${i + 1}`,
      rig, cone, x: sp.x, z: sp.z, speed: sp.speed, yaw: Math.PI, spawn: sp,
      aiState: "CHASE", range: 10, halfFovRad: 0.45,
    };
  });

  return {
    guards,
    reset() {
      guards.forEach((g) => {
        g.x = g.spawn.x;
        g.z = g.spawn.z;
        g.yaw = Math.PI;
        g.rig.root.position.set(g.x, 0.08, g.z);
      });
    },
    setVisible(v) {
      guards.forEach((g) => g.rig.root.setEnabled(v));
    },
    update(dt, playerPos) {
      let minDist = Infinity;
      let catcherGuard = null;
      guards.forEach((g) => {
        const dx = playerPos.x - g.x;
        const dz = playerPos.z - g.z;
        const dist = Math.hypot(dx, dz);
        if (dist < minDist) {
          minDist = dist;
          catcherGuard = g;
        }
        if (dist > 0.2) {
          g.yaw = Math.atan2(dx, dz);
          const step = Math.min(dist, g.speed * dt);
          let nx = g.x + (dx / dist) * step;
          let nz = g.z + (dz / dist) * step;
          const r = Math.hypot(nx, nz);
          if (r < CORE_R + 0.6) {
            const s = (CORE_R + 0.6) / Math.max(0.01, r);
            nx *= s; nz *= s;
          }
          g.x = nx; g.z = nz;
        }
        g.rig.root.position.set(g.x, 0.08, g.z);
        g.rig.root.rotation.y = g.yaw;
        g.rig.animate(dt, "chase", g.speed);
      });
      return { caught: minDist < 1.48, catcherGuard, minDist };
    },
  };
}
