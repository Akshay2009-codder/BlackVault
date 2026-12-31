// Real Stealth-Heist Guard AI — Strictly 2 Bodyguards Per Floor
// Believable 3-state machine:
//   PATROL     (teal cone)    -> follows route, sweeps vision cone during corner pauses
//   SUSPICIOUS (amber cone/?) -> gradual sighting or sprinting footstep noise -> sweeps, investigates last-known pos
//   CHASE      (red cone/!)   -> fast pursuit -> if player breaks LOS behind cover, searches then cools to SUSPICIOUS -> PATROL!

import { CORE_R, OUTER_R } from "./constants.js";
import { buildHumanCharacter, createGuardVisionCone } from "./characters.js";

const B = window.BABYLON;

// Pre-allocated subtle architectural vision cones (no loud cartoon neon!)
const CONE_PATROL = {
  fill: B.Color3.FromHexString("#3F9992"),
  em: B.Color3.FromHexString("#205A56"),
  alpha: 0.11,
  edge: B.Color3.FromHexString("#5EB5AD"),
  edgeAlpha: 0.30,
};
const CONE_SUSP = {
  fill: B.Color3.FromHexString("#D9B25A"),
  em: B.Color3.FromHexString("#9A7426"),
  alpha: 0.19,
  edge: B.Color3.FromHexString("#E8C46D"),
  edgeAlpha: 0.52,
};
const CONE_CHASE = {
  fill: B.Color3.FromHexString("#C8525E"),
  em: B.Color3.FromHexString("#8A2430"),
  alpha: 0.25,
  edge: B.Color3.FromHexString("#DF6672"),
  edgeAlpha: 0.68,
};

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
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return false;
  }
  if (Math.abs(dz) < 1e-6) {
    if (z1 < b.minZ || z1 > b.maxZ) return false;
  } else {
    let t1 = (b.minZ - z1) / dz;
    let t2 = (b.maxZ - z1) / dz;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return false;
  }
  return true;
}

function segIntersectsCore(x1, z1, x2, z2, radius = CORE_R + 0.05) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return false;
  const t = Math.max(0, Math.min(1, -(x1 * dx + z1 * dz) / lenSq));
  const cx = x1 + t * dx;
  const cz = z1 + t * dz;
  return cx * cx + cz * cz < radius * radius;
}

/** Real LOS occlusion check against central core, coverBoxes AND solid tall colliders! */
function hasLineOfSight(ax, az, bx, bz, coverBoxes, colliders, isCrouching = false) {
  if (segIntersectsCore(ax, az, bx, bz, CORE_R + 0.04)) return false;
  for (let i = 0; i < coverBoxes.length; i++) {
    if (segIntersectsAABB(ax, az, bx, bz, coverBoxes[i])) return false;
  }
  const minH = isCrouching ? 0.65 : 1.15;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if ((c.height || 0) >= minH && segIntersectsAABB(ax, az, bx, bz, c)) return false;
  }
  return true;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Builds lightweight overhead `?` / `!` badge mesh with cached canvas textures. */
const _alertTexCache = new Map();
function getAlertTexture(scene, symbol) {
  if (_alertTexCache.has(symbol)) return _alertTexCache.get(symbol);
  const dt = new B.DynamicTexture(`guardBadge_${symbol}`, { width: 128, height: 128 }, scene, false);
  const ctx = dt.getContext();
  ctx.clearRect(0, 0, 128, 128);

  const isAlert = symbol === "!";
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fillStyle = isAlert ? "#0E0E0E" : "#0E0E0E";
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.strokeStyle = isAlert ? "#EF4444" : "#FFD400";
  ctx.stroke();

  ctx.fillStyle = isAlert ? "#EF4444" : "#FFD400";
  ctx.font = "900 76px 'Archivo', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(symbol, 64, 68);
  dt.hasAlpha = true;
  dt.update(false);
  _alertTexCache.set(symbol, dt);
  return dt;
}

function createOverheadBadge(scene, parent, name) {
  const mat = new B.StandardMaterial(`gBadgeMat_${name}`, scene);
  const texQ = getAlertTexture(scene, "?");
  const texA = getAlertTexture(scene, "!");
  mat.diffuseTexture = texQ;
  mat.emissiveTexture = texQ;
  mat.opacityTexture = texQ;
  mat.emissiveColor = new B.Color3(1, 1, 1);
  mat.disableLighting = true;
  mat.backFaceCulling = false;

  const disc = B.MeshBuilder.CreatePlane(`gBadge_${name}`, { size: 0.72 }, scene);
  disc.position.set(0, 2.38, 0);
  disc.billboardMode = 7; // BILLBOARDMODE_ALL in Babylon/adapter
  disc.material = mat;
  disc.isPickable = false;
  disc.parent = parent;
  disc.setEnabled(false);

  let mode = "none";
  return {
    mesh: disc,
    setMode(next) {
      if (next === mode) return;
      mode = next;
      if (next === "none") {
        disc.setEnabled(false);
        return;
      }
      const tex = next === "alert" ? texA : texQ;
      mat.diffuseTexture = tex;
      mat.emissiveTexture = tex;
      mat.opacityTexture = tex;
      mat.markDirty?.();
      disc.setEnabled(true);
    },
    pulse(t, strength = 1, gx = 0, gz = 0, guardYaw = 0, camPos = null) {
      if (mode === "none") return;
      const bounce = mode === "alert" ? 1.12 + Math.sin(t * 14) * 0.1 : 0.96 + Math.sin(t * 7) * 0.08 * strength;
      disc.scaling.set(bounce, bounce, 1);
      disc.position.y = 2.36 + Math.sin(t * (mode === "alert" ? 10 : 5)) * 0.06;
      // Manually billboard toward active camera (handles both yaw and camera pitch cleanly!)
      if (camPos) {
        const dx = camPos.x - gx;
        const dy = camPos.y - 2.4;
        const dz = camPos.z - gz;
        const horiz = Math.max(0.01, Math.hypot(dx, dz));
        disc.rotation.y = Math.atan2(dx, dz) - guardYaw;
        disc.rotation.x = Math.max(-0.55, Math.min(0.55, -Math.atan2(dy, horiz) * 0.45));
      }
    },
  };
}

export function createFloorGuards(scene, floorDef, floorGroup, shadowGen = null) {
  const list = [];
  // Enforce strictly EXACTLY TWO bodyguards per floor
  const defs = (floorDef.guards || []).slice(0, 2);
  let simClock = 0;

  defs.forEach((gd, i) => {
    const start = gd.route[0];
    const rig = buildHumanCharacter(scene, {
      name: `guard_${floorDef.id}_${i}`,
      memberId: `guard_${(floorDef.id + i) % 3}`,
      guardVariant: (floorDef.id + i) % 3,
      coatHex: "#1E3A5F",
      pantsHex: "#1E293B",
      trimHex: "#2DD4BF",
      skinHex: i === 0 ? "#B88052" : "#C99163",
      hairHex: "#141010",
      isGuard: true,
    }, shadowGen);

    rig.root.position.set(start.x, 0.10, start.z);
    rig.root.rotation.y = start.look || 0;
    rig.root.parent = floorGroup;

    const cone = createGuardVisionCone(scene, rig.root, gd.range || 12, gd.fovDeg || 58);
    const badge = createOverheadBadge(scene, rig.root, `${floorDef.id}_${i}`);

    const guard = {
      id: gd.name || `Guard ${i + 1}`,
      rig,
      cone,
      badge,
      def: gd,
      x: start.x,
      z: start.z,
      yaw: start.look || 0,
      baseYaw: start.look || 0,
      wpIndex: 1 % gd.route.length,
      pauseTimer: 0.25,
      aiState: "PATROL", // PATROL | SUSPICIOUS | CHASE
      _visualState: "",
      suspicion: 0,      // 0..1
      lastSeenPos: null,
      get lastKnownPos() { return this.lastSeenPos; },
      loseSightTimer: 0,
      investigateTimer: 0,
      stuckTimer: 0,
      stunTimer: 0,
      lastX: start.x,
      lastZ: start.z,
      _coneX: -999,
      _coneZ: -999,
      _coneYaw: -999,
      detourSide: i % 2 === 0 ? 1 : -1,
      speed: gd.speed || 2.95,
      investigateSpeed: gd.investigateSpeed || ((gd.speed || 2.95) + 0.65),
      chaseSpeed: gd.chaseSpeed || 5.5, // Always slower than player's 7.3 m/s run speed!
      range: gd.range || 12,
      halfFovRad: ((gd.fovDeg || 58) * Math.PI) / 360,
    };
    applyConeVisual(guard, "PATROL");
    list.push(guard);
  });

  function applyConeVisual(g, aiState) {
    if (g._visualState === aiState) return;
    g._visualState = aiState;
    const p = aiState === "CHASE" || aiState === "ALERT"
      ? CONE_CHASE
      : aiState === "SUSPICIOUS"
      ? CONE_SUSP
      : CONE_PATROL;
    g.cone.mat.diffuseColor.copyFrom(p.fill);
    g.cone.mat.emissiveColor.copyFrom(p.em);
    g.cone.mat.alpha = p.alpha;
    g.cone.mat.markDirty?.();
    if (g.cone.edgeMat) {
      g.cone.edgeMat.diffuseColor.copyFrom(p.edge);
      g.cone.edgeMat.emissiveColor.copyFrom(p.em);
      g.cone.edgeMat.alpha = p.edgeAlpha;
      g.cone.edgeMat.markDirty?.();
    }
    g.rig.setRingMode?.(aiState === "CHASE" ? "alert" : aiState === "SUSPICIOUS" ? "suspicious" : "patrol");
    g.badge.setMode(aiState === "CHASE" ? "alert" : aiState === "SUSPICIOUS" ? "suspicious" : "none");
  }

  function clampGuardPos(nx, nz, colliders) {
    const pad = 0.44;
    for (let iter = 0; iter < 2; iter++) {
      const r = Math.hypot(nx, nz);
      if (r < CORE_R + 0.72) {
        const s = (CORE_R + 0.72) / Math.max(0.01, r);
        nx *= s; nz *= s;
      }
      if (r > OUTER_R - 0.85) {
        const s = (OUTER_R - 0.85) / r;
        nx *= s; nz *= s;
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
    return [nx, nz];
  }

  function stepToward(g, tx, tz, spd, dt, colliders = []) {
    // Doorway-aware steering when crossing between glass suite rooms (|x| > 8.2) and central corridor
    let goalX = tx;
    let goalZ = tz;
    const gInRoom = Math.abs(g.x) > 8.3 && ((g.z > -10.8 && g.z < -1.6) || (g.z > 5.2 && g.z < 14.4));
    const tInRoom = Math.abs(tx) > 8.3 && ((tz > -10.8 && tz < -1.6) || (tz > 5.2 && tz < 14.4));
    if (gInRoom !== tInRoom || (gInRoom && tInRoom && Math.sign(g.x) !== Math.sign(tx))) {
      const refX = gInRoom ? g.x : tx;
      const refZ = gInRoom ? g.z : tz;
      goalX = Math.sign(refX) * (gInRoom ? 6.8 : 9.4);
      goalZ = refZ < 2.0 ? -6.2 : 9.8;
    }

    const dx = goalX - g.x;
    const dz = goalZ - g.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.14) return 0;

    let steerX = dx / dist;
    let steerZ = dz / dist;

    // Gentle tangential steering around the central circular elevator core
    const curR = Math.hypot(g.x, g.z);
    if (curR < CORE_R + 1.8 && segIntersectsCore(g.x, g.z, goalX, goalZ, CORE_R + 0.85)) {
      const txTang = -g.z / Math.max(0.1, curR);
      const tzTang = g.x / Math.max(0.1, curR);
      const dot = txTang * steerX + tzTang * steerZ >= 0 ? 1 : -1;
      steerX = steerX * 0.35 + txTang * dot * 0.65;
      steerZ = steerZ * 0.35 + tzTang * dot * 0.65;
      const sm = Math.max(0.01, Math.hypot(steerX, steerZ));
      steerX /= sm; steerZ /= sm;
    }

    const prevYaw = g.yaw;
    const targetYaw = Math.atan2(steerX, steerZ);
    g.yaw += wrapAngle(targetYaw - g.yaw) * Math.min(1, dt * 8.5);
    const turnRate = wrapAngle(g.yaw - prevYaw) / Math.max(0.008, dt);

    const step = Math.min(dist, spd * dt);
    let [nx, nz] = clampGuardPos(g.x + steerX * step, g.z + steerZ * step, colliders);

    // Anti-stuck detour check -> ALWAYS re-slide through clampGuardPos so guards never clip walls!
    const movedDist = Math.hypot(nx - g.lastX, nz - g.lastZ);
    if (movedDist < spd * dt * 0.25) {
      g.stuckTimer += dt;
      if (g.stuckTimer > 0.35) {
        [nx, nz] = clampGuardPos(nx - steerZ * g.detourSide * step * 0.9, nz + steerX * g.detourSide * step * 0.9, colliders);
        if (g.stuckTimer > 1.4) {
          g.detourSide *= -1;
          if (g.aiState === "PATROL") g.wpIndex = (g.wpIndex + 1) % g.def.route.length;
          else if (g.aiState === "SUSPICIOUS") g.investigateTimer = Math.min(g.investigateTimer, 0.3);
          g.stuckTimer = 0;
        }
      }
    } else {
      g.stuckTimer = Math.max(0, g.stuckTimer - dt * 2);
    }

    g.lastX = g.x;
    g.lastZ = g.z;
    g.x = nx;
    g.z = nz;
    return { spd, turnRate };
  }

  function update(dt, playerPos, playerFlags, coverBoxes = [], colliders = []) {
    simClock += dt;
    let maxSusp = 0;
    let anyChase = false;
    let anySusp = false;
    let newlySuspicious = false;
    let newlyAlert = false;
    let newlyLostSight = false;
    let caught = false;
    let catcherGuard = null;
    let nearestDist = Infinity;
    let threatScore = 0;
    let threatGuard = null;

    const grace = Boolean(playerFlags.graceActive);
    const crouching = Boolean(playerFlags.isCrouching);
    const hidden = Boolean(playerFlags.isHidden);
    const noiseRadius = grace ? 0 : (Number(playerFlags.noiseRadius) || 0);
    const refYaw = typeof playerFlags.camYaw === "number" ? playerFlags.camYaw : 0;

    for (let gi = 0; gi < list.length; gi++) {
      const g = list[gi];
      if (g.stunTimer > 0) {
        g.stunTimer = Math.max(0, g.stunTimer - dt);
        g.aiState = "SUSPICIOUS";
        g.suspicion = Math.max(0.35, g.suspicion - dt * 0.15);
        g.rig.root.position.set(g.x, 0.10, g.z);
        g.rig.root.rotation.y = g.yaw;
        g.rig.animate(dt, "fight_player", 0, 0);
        applyConeVisual(g, "SUSPICIOUS");
        if (g.cone.clipToObstacles && (Math.abs(g.x - g._coneX) > 0.05 || Math.abs(g.z - g._coneZ) > 0.05 || Math.abs(g.yaw - g._coneYaw) > 0.02)) {
          g._coneX = g.x; g._coneZ = g.z; g._coneYaw = g.yaw;
          g.cone.clipToObstacles(g.x, g.z, g.yaw, coverBoxes, colliders);
        }
        continue;
      }

      const prevState = g.aiState;
      const dx = playerPos.x - g.x;
      const dz = playerPos.z - g.z;
      const dist = Math.hypot(dx, dz);
      if (dist < nearestDist) nearestDist = dist;

      const angleToPlayer = Math.atan2(dx, dz);
      const angleDiff = Math.abs(wrapAngle(angleToPlayer - g.yaw));

      const effRange = hidden ? g.range * 0.56 : crouching ? g.range * 0.78 : g.range;
      const inCone = !grace && dist < effRange && angleDiff < g.halfFovRad;
      const los = (inCone || dist < 3.6 || (noiseRadius > dist && noiseRadius > 5.0))
        ? hasLineOfSight(g.x, g.z, playerPos.x, playerPos.z, coverBoxes, colliders, crouching)
        : false;

      const seesPlayer = inCone && los;
      const closeBumpDist = hidden ? 0.85 : crouching ? 1.55 : 2.65;
      const closeBump = !grace && dist < closeBumpDist && los;
      // Footstep noise hearing: loud sprint/landing alerts guards even outside their vision cone!
      const heardNoise = !grace && noiseRadius > 5.0 && dist < noiseRadius;

      if (closeBump) {
        g.aiState = "CHASE";
        g.suspicion = 1.0;
        g.lastSeenPos = { x: playerPos.x, z: playerPos.z };
        g.loseSightTimer = 4.6;
        g.investigateTimer = 0;
      } else if (seesPlayer) {
        // Gradual realistic sighting rate: slower when hidden behind cover!
        const prox = Math.max(0.25, 1.0 - dist / Math.max(1, effRange));
        const stealthMul = hidden ? 0.38 : crouching ? 0.65 : 1.0;
        const fillRate = (0.95 + prox * 1.75) * stealthMul;
        g.suspicion = Math.min(1.0, g.suspicion + fillRate * dt);
        g.lastSeenPos = { x: playerPos.x, z: playerPos.z };
        if (g.suspicion >= 1.0 || (prevState === "CHASE")) {
          g.aiState = "CHASE";
          g.loseSightTimer = 4.8;
        } else if (g.suspicion >= 0.24) {
          g.aiState = "SUSPICIOUS";
          g.investigateTimer = 3.6;
        }
      } else if (heardNoise && g.aiState !== "CHASE") {
        // Investigate sprint/jump-land footstep noise!
        g.lastSeenPos = { x: playerPos.x, z: playerPos.z };
        g.suspicion = Math.max(g.suspicion, 0.56);
        g.aiState = "SUSPICIOUS";
        g.investigateTimer = 3.8;
      } else if (g.aiState === "CHASE") {
        g.loseSightTimer -= dt;
        if (g.loseSightTimer > 3.2 && dist < g.range * 1.25 && hasLineOfSight(g.x, g.z, playerPos.x, playerPos.z, coverBoxes, colliders, crouching)) {
          g.lastSeenPos = { x: playerPos.x, z: playerPos.z };
        }
        if (g.loseSightTimer <= 0) {
          // Cool down to SUSPICIOUS search sweep without penalizing the player!
          g.aiState = "SUSPICIOUS";
          g.suspicion = 0.62;
          g.investigateTimer = 2.8;
          newlyLostSight = true;
        }
      } else if (g.aiState === "SUSPICIOUS") {
        g.investigateTimer -= dt;
        g.suspicion = Math.max(0.26, g.suspicion - dt * 0.14);
        if (g.investigateTimer <= 0) {
          g.aiState = "PATROL";
          g.suspicion = 0;
          g.lastSeenPos = null;
        }
      } else {
        g.suspicion = Math.max(0, g.suspicion - dt * 0.42);
      }

      // Only raise newlySuspicious when escalating FROM PATROL (never when escaping CHASE!)
      if (prevState === "PATROL" && g.aiState === "SUSPICIOUS") newlySuspicious = true;
      if (prevState !== "CHASE" && g.aiState === "CHASE") newlyAlert = true;
      if (g.suspicion > maxSusp) maxSusp = g.suspicion;
      const gThreat = (g.aiState === "CHASE" ? 2.0 : g.aiState === "SUSPICIOUS" ? 1.0 : 0.0) + g.suspicion - dist * 0.01;
      if ((g.aiState !== "PATROL" || g.suspicion > 0.12) && gThreat > threatScore) {
        threatScore = gThreat;
        threatGuard = g;
      }

      let moveSpd = 0;
      let turnRate = 0;
      let animMode = "idle";

      if (g.aiState === "CHASE") {
        anyChase = true;
        const target = seesPlayer || (dist < 4.8 && los) ? playerPos : (g.lastSeenPos || playerPos);
        const mv = stepToward(g, target.x, target.z, g.chaseSpeed, dt, colliders);
        if (typeof mv === "object") { moveSpd = mv.spd; turnRate = mv.turnRate; }
        animMode = moveSpd > 0.2 ? "chase" : "scan";
        if (dist < 1.50 && !grace && los) {
          caught = true;
          catcherGuard = g;
        }
      } else if (g.aiState === "SUSPICIOUS") {
        anySusp = true;
        if (g.lastSeenPos) {
          const dLast = Math.hypot(g.lastSeenPos.x - g.x, g.lastSeenPos.z - g.z);
          if (dLast > 1.25) {
            const mv = stepToward(g, g.lastSeenPos.x, g.lastSeenPos.z, g.investigateSpeed, dt, colliders);
            if (typeof mv === "object") { moveSpd = mv.spd; turnRate = mv.turnRate; }
            animMode = "walk";
          } else {
            // Reached last-known position -> sweep cone left & right!
            g.yaw += Math.sin(simClock * 2.6 + gi) * 1.45 * dt;
            animMode = "scan";
          }
        } else {
          g.yaw += Math.sin(simClock * 2.6 + gi) * 1.35 * dt;
          animMode = "scan";
        }
      } else {
        const wp = g.def.route[g.wpIndex];
        const dWp = Math.hypot(wp.x - g.x, wp.z - g.z);
        if (dWp < 0.62) {
          if (g.pauseTimer > 0) {
            g.pauseTimer -= dt;
            const centerLook = typeof wp.look === "number" ? wp.look : g.baseYaw;
            // Smooth tactical vision-cone sweep while pausing at corridor corners
            const sweepTarget = centerLook + Math.sin(simClock * 1.7 + gi * 1.9) * 0.46;
            g.yaw += wrapAngle(sweepTarget - g.yaw) * Math.min(1, dt * 2.8);
            animMode = "scan";
          } else {
            g.wpIndex = (g.wpIndex + 1) % g.def.route.length;
            const nextWp = g.def.route[g.wpIndex];
            g.pauseTimer = nextWp.pause ?? 0.45;
            g.baseYaw = Math.atan2(nextWp.x - g.x, nextWp.z - g.z);
          }
        } else {
          const mv = stepToward(g, wp.x, wp.z, g.speed, dt, colliders);
          if (typeof mv === "object") { moveSpd = mv.spd; turnRate = mv.turnRate; }
          g.baseYaw = g.yaw;
          animMode = "walk";
        }
      }

      g.rig.root.position.set(g.x, 0.10, g.z);
      g.rig.root.rotation.y = g.yaw;
      g.rig.animate(dt, animMode, moveSpd, turnRate);
      applyConeVisual(g, g.aiState);
      if (g.cone.clipToObstacles && (Math.abs(g.x - g._coneX) > 0.06 || Math.abs(g.z - g._coneZ) > 0.06 || Math.abs(g.yaw - g._coneYaw) > 0.025)) {
        g._coneX = g.x; g._coneZ = g.z; g._coneYaw = g.yaw;
        g.cone.clipToObstacles(g.x, g.z, g.yaw, coverBoxes, colliders);
      }
      g.badge.pulse(simClock, Math.max(0.4, g.suspicion), g.x, g.z, g.yaw, playerFlags.camPos || null);
    }

    // NPC-to-NPC separation repulsion so guards never walk through or overlap each other!
    if (list.length >= 2) {
      for (let a = 0; a < list.length; a++) {
        for (let b = a + 1; b < list.length; b++) {
          const ga = list[a], gb = list[b];
          const sdx = gb.x - ga.x, sdz = gb.z - ga.z;
          const sd = Math.hypot(sdx, sdz);
          const minSep = 1.28;
          if (sd > 0.001 && sd < minSep) {
            const push = (minSep - sd) * 0.5;
            const nx = sdx / sd, nz = sdz / sd;
            [ga.x, ga.z] = clampGuardPos(ga.x - nx * push, ga.z - nz * push, colliders);
            [gb.x, gb.z] = clampGuardPos(gb.x + nx * push, gb.z + nz * push, colliders);
            ga.rig.root.position.set(ga.x, 0.10, ga.z);
            gb.rig.root.position.set(gb.x, 0.10, gb.z);
          }
        }
      }
    }

    // Direction & spatial pan/gain to highest-threat guard relative to camera yaw
    let threatAngleRad = null;
    let threatPan = 0;
    let threatGain = 1.0;
    if (threatGuard) {
      const worldAng = Math.atan2(threatGuard.x - playerPos.x, threatGuard.z - playerPos.z);
      threatAngleRad = wrapAngle(worldAng - refYaw);
      threatPan = Math.sin(threatAngleRad) * 0.8;
      const td = Math.hypot(threatGuard.x - playerPos.x, threatGuard.z - playerPos.z);
      threatGain = Math.max(0.32, Math.min(1.0, 1.0 - (td - 4) / 26));
    }

    return {
      maxSusp,
      anyAlert: anyChase,
      anySusp,
      newlySuspicious,
      newlyAlert,
      newlyLostSight,
      securityStatus: anyChase ? "ALERT" : anySusp ? "SUSPICIOUS" : "NORMAL",
      threatAngleRad,
      threatPan,
      threatGain,
      caught,
      catcherGuard,
      nearestDist,
    };
  }

  function reset() {
    simClock = 0;
    list.forEach((g) => {
      const start = g.def.route[0];
      g.x = start.x;
      g.z = start.z;
      g.lastX = start.x;
      g.lastZ = start.z;
      g.yaw = start.look || 0;
      g.baseYaw = g.yaw;
      g.wpIndex = 1 % g.def.route.length;
      g.pauseTimer = 0.25;
      g.aiState = "PATROL";
      g.suspicion = 0;
      g.lastSeenPos = null;
      g.loseSightTimer = 0;
      g.investigateTimer = 0;
      g.stuckTimer = 0;
      g.stunTimer = 0;
      g._coneX = -999; g._coneZ = -999; g._coneYaw = -999;
      g.rig.root.position.set(g.x, 0.10, g.z);
      g.rig.root.rotation.y = g.yaw;
      g._visualState = "";
      applyConeVisual(g, "PATROL");
    });
  }

  function setVisible(v) {
    list.forEach((g) => g.rig.root.setEnabled(v));
  }

  return { guards: list, update, reset, setVisible };
}

// EXACTLY TWO chasing security guards for the Ground Floor Final Escape!
export function createEscapeChaseGuards(scene, floorGroup, shadowGen = null) {
  let simClock = 0;
  const spawns = [
    { x: -9.5, z: 8.6, speed: 6.25 }, // slightly slower than player's 8.1 m/s escape sprint
    { x:  9.5, z: 8.6, speed: 6.05 },
  ];
  const guards = spawns.map((sp, i) => {
    const rig = buildHumanCharacter(scene, {
      name: `escGuard_${i}`,
      memberId: `guard_${i % 3}`,
      guardVariant: i % 3,
      coatHex: "#1E3A5F",
      pantsHex: "#1E293B",
      trimHex: "#EF4444",
      skinHex: i === 0 ? "#B88052" : "#C99163",
      hairHex: "#141010",
      isGuard: true,
    }, shadowGen);
    rig.root.position.set(sp.x, 0.10, sp.z);
    rig.root.parent = floorGroup;
    rig.setRingMode?.("alert");
    const cone = createGuardVisionCone(scene, rig.root, 10, 52);
    cone.mat.diffuseColor.copyFrom(CONE_CHASE.fill);
    cone.mat.emissiveColor.copyFrom(CONE_CHASE.em);
    cone.mat.alpha = 0.30;
    if (cone.edgeMat) {
      cone.edgeMat.diffuseColor.copyFrom(CONE_CHASE.edge);
      cone.edgeMat.emissiveColor.copyFrom(CONE_CHASE.em);
      cone.edgeMat.alpha = 0.80;
    }
    const badge = createOverheadBadge(scene, rig.root, `esc_${i}`);
    badge.setMode("alert");
    return {
      id: `Escape Guard ${i + 1}`,
      rig, cone, badge, x: sp.x, z: sp.z, lastX: sp.x, lastZ: sp.z, speed: sp.speed, yaw: Math.PI, spawn: sp,
      aiState: "CHASE", suspicion: 1, range: 10, halfFovRad: 0.45,
      stuckTimer: 0, stunTimer: 0, detourSide: i % 2 === 0 ? 1 : -1,
    };
  });

  function clampEscPos(nx, nz, colliders) {
    const pad = 0.42;
    for (let iter = 0; iter < 2; iter++) {
      const r = Math.hypot(nx, nz);
      if (r < CORE_R + 0.65) {
        const s = (CORE_R + 0.65) / Math.max(0.01, r);
        nx *= s; nz *= s;
      }
      if (nz <= -OUTER_R + 0.8) {
        nx = Math.max(-7.2, Math.min(7.2, nx));
        nz = Math.max(-48.0, nz);
      } else if (r > OUTER_R - 0.85 && !(nz < -OUTER_R + 3.0 && Math.abs(nx) < 5.0)) {
        const s = (OUTER_R - 0.85) / r;
        nx *= s; nz *= s;
      }
      for (let j = 0; j < colliders.length; j++) {
        const b = colliders[j];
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
    return [nx, nz];
  }

  return {
    guards,
    reset() {
      simClock = 0;
      guards.forEach((g) => {
        g.x = g.spawn.x;
        g.z = g.spawn.z;
        g.lastX = g.x; g.lastZ = g.z;
        g.yaw = Math.PI;
        g.stuckTimer = 0; g.stunTimer = 0;
        g.rig.root.position.set(g.x, 0.10, g.z);
        g.badge.setMode("alert");
      });
    },
    setVisible(v) {
      guards.forEach((g) => g.rig.root.setEnabled(v));
    },
    update(dt, playerPos, colliders = [], camPos = null, graceActive = false) {
      simClock += dt;
      let minDist = Infinity;
      let catcherGuard = null;
      for (let i = 0; i < guards.length; i++) {
        const g = guards[i];
        if (g.stunTimer > 0) {
          g.stunTimer = Math.max(0, g.stunTimer - dt);
          g.rig.animate(dt, "fight_player", 0, 0);
          continue;
        }
        const dx = playerPos.x - g.x;
        const dz = playerPos.z - g.z;
        const dist = Math.hypot(dx, dz);
        if (dist < minDist) {
          minDist = dist;
          catcherGuard = g;
        }
        if (dist > 0.2) {
          let sx = dx / dist;
          let sz = dz / dist;
          const rCur = Math.hypot(g.x, g.z);
          if (rCur < CORE_R + 1.4 && segIntersectsCore(g.x, g.z, playerPos.x, playerPos.z, CORE_R + 0.7)) {
            const tx = -g.z / Math.max(0.1, rCur);
            const tz = g.x / Math.max(0.1, rCur);
            const dot = tx * sx + tz * sz >= 0 ? 1 : -1;
            sx = sx * 0.3 + tx * dot * 0.7;
            sz = sz * 0.3 + tz * dot * 0.7;
          }
          const tYaw = Math.atan2(sx, sz);
          g.yaw += wrapAngle(tYaw - g.yaw) * Math.min(1, dt * 9.5);
          const step = Math.min(dist, g.speed * dt);
          let [nx, nz] = clampEscPos(g.x + sx * step, g.z + sz * step, colliders);
          if (Math.hypot(nx - g.lastX, nz - g.lastZ) < g.speed * dt * 0.25) {
            g.stuckTimer += dt;
            if (g.stuckTimer > 0.3) {
              [nx, nz] = clampEscPos(nx - sz * g.detourSide * step * 1.1, nz + sx * g.detourSide * step * 1.1, colliders);
              if (g.stuckTimer > 1.2) { g.detourSide *= -1; g.stuckTimer = 0; }
            }
          } else g.stuckTimer = Math.max(0, g.stuckTimer - dt * 2);
          g.lastX = g.x; g.lastZ = g.z;
          g.x = nx; g.z = nz;
        }
        g.rig.root.position.set(g.x, 0.10, g.z);
        g.rig.root.rotation.y = g.yaw;
        g.rig.animate(dt, "chase", g.speed, 0);
        g.badge.pulse(simClock, 1, g.x, g.z, g.yaw, camPos);
      }
      return { caught: !graceActive && minDist < 1.48, catcherGuard, minDist };
    },
  };
}
