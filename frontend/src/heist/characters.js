// BlackVault — Realistic 53-Bone Rigged Human Characters & Security Guards
// Streams 7 unique custom-built Blender 5.3.1 human GLBs (CC0 MakeHuman/MPFB2 base + tailored outfits + gear):
//   - Player:  player_ananya.glb (SPECTRE-1)
//   - Squad:   squad_arjun.glb (CIPHER), squad_priya.glb (WARD), squad_rohan.glb (EXFIL-4)
//   - Guards:  guard_alpha.glb, guard_bravo.glb, guard_charlie.glb (distinct appearances!)
// Falls back cleanly to operator_rig.glb -> among_us_perfect.glb if any file fails to load.

import { attachFresnelRim, bvLoadAssetContainerAsync } from "../pbrSynth.js";

const B = window.BABYLON;

const CHAR_FILES = {
  aria:    { file: "player_ananya.glb", height: 1.72, yawOffset: Math.PI },
  marcus:  { file: "squad_arjun.glb",   height: 1.81, yawOffset: Math.PI },
  elena:   { file: "squad_priya.glb",   height: 1.73, yawOffset: Math.PI },
  devon:   { file: "squad_rohan.glb",   height: 1.84, yawOffset: Math.PI },
  guard_0: { file: "guard_alpha.glb",   height: 1.85, yawOffset: Math.PI },
  guard_1: { file: "guard_bravo.glb",   height: 1.82, yawOffset: Math.PI },
  guard_2: { file: "guard_charlie.glb", height: 1.76, yawOffset: Math.PI },
};

const _charContainers = new Map();
const _charMeta = new Map();
const _pendingByKey = new Map();
const _pendingRecolors = [];
let _preloadPromise = null;

const RING_COL_HIDDEN = new B.Color3(0.22, 0.78, 0.56);
const RING_COL_PATROL = new B.Color3(0.18, 0.83, 0.75);
const RING_COL_SUSP = new B.Color3(0.98, 0.75, 0.14);
const RING_COL_ALERT = new B.Color3(0.94, 0.27, 0.27);
const _tmpEmissive = new B.Color3();

export async function waitForCharacterRecolors() {
  while (_pendingRecolors.length > 0) {
    const batch = _pendingRecolors.splice(0, _pendingRecolors.length);
    await Promise.allSettled(batch);
  }
}

let _charShadowTex = null;
function getCharContactShadowMat(scene) {
  if (!_charShadowTex) {
    _charShadowTex = new B.DynamicTexture("bvCharContactSh", { width: 64, height: 64 }, scene, true);
    const ctx = _charShadowTex.getContext();
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0.0, "rgba(0,0,0,0.68)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.30)");
    grad.addColorStop(1.0, "rgba(0,0,0,0.0)");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 64, 64);
    _charShadowTex.hasAlpha = true; _charShadowTex.update();
  }
  const sm = new B.StandardMaterial("bvCharCShMat", scene);
  sm.diffuseTexture = _charShadowTex;
  sm.opacityTexture = _charShadowTex;
  sm.disableLighting = true;
  sm.disableDepthWrite = true;
  sm.zOffset = -2;
  return sm;
}

function measureContainer(container, targetHeight, yawOffset) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  container.meshes.forEach((m) => {
    if (m.getTotalVertices && m.getTotalVertices() > 0) {
      m.computeWorldMatrix(true);
      m.refreshBoundingInfo(true);
      const bb = m.getBoundingInfo().boundingBox;
      minX = Math.min(minX, bb.minimumWorld.x); maxX = Math.max(maxX, bb.maximumWorld.x);
      minY = Math.min(minY, bb.minimumWorld.y); maxY = Math.max(maxY, bb.maximumWorld.y);
      minZ = Math.min(minZ, bb.minimumWorld.z); maxZ = Math.max(maxZ, bb.maximumWorld.z);
    }
  });
  const rawH = maxY - minY;
  const scale = isFinite(rawH) && rawH > 0.2 ? targetHeight / rawH : 1.0;
  return {
    scale,
    yawOffset,
    ox: isFinite(minX) ? -((minX + maxX) / 2) * scale : 0,
    oy: isFinite(minY) ? -minY * scale : 0,
    oz: isFinite(minZ) ? -((minZ + maxZ) / 2) * scale : 0,
  };
}

function resolveKey(config) {
  if (config.isGuard) {
    const v = ((config.guardVariant ?? 0) % 3 + 3) % 3;
    return `guard_${v}`;
  }
  const id = config.id || config.memberId || config.name || "aria";
  return CHAR_FILES[id] ? id : "aria";
}

function _tuneHumanMaterial(mc) {
  if (!mc) return;
  const mn = String(mc.name || "").toLowerCase();
  if (mn.includes("hair") || mn.includes("eyebrow") || mn.includes("eyelash")) {
    mc.alphaTest = 0.28;
    mc.transparent = false;
    mc.depthWrite = true;
    mc.side = window.THREE ? window.THREE.DoubleSide : mc.side;
    mc.roughness = 0.62;
    mc.envMapIntensity = 0.55;
  } else if (mn.includes("eye") || mn.includes("iris")) {
    mc.roughness = 0.06;
    mc.metalness = 0.04;
    mc.envMapIntensity = 1.25;
  } else if (mn.includes("skin")) {
    mc.roughness = 0.54;
    mc.metalness = 0.0;
    mc.envMapIntensity = 0.62;
  } else if (mn.includes("boot")) {
    mc.roughness = 0.34;
    mc.metalness = 0.16;
    mc.envMapIntensity = 0.88;
  } else if (mn.includes("jacket")) {
    mc.roughness = 0.52;
    mc.metalness = 0.08;
    mc.envMapIntensity = 0.72;
  } else if (mn.includes("gear") || mn.includes("badge") || mn.includes("gold") || mn.includes("metal")) {
    mc.envMapIntensity = 1.15;
  } else {
    mc.envMapIntensity = 0.60;
  }
  mc.needsUpdate = true;
}

/** Preloads ALL 7 realistic human & security guard GLBs in parallel (with operator_rig fallback). */
export function loadAmongUsGLBTemplate(scene, shadowGen = null) {
  if (_preloadPromise) return _preloadPromise;
  const keys = Object.keys(CHAR_FILES);
  const loads = keys.map((key) => {
    const spec = CHAR_FILES[key];
    return bvLoadAssetContainerAsync(B, "/assets/models/characters/", spec.file, scene)
      .then((container) => {
        const meta = measureContainer(container, spec.height, spec.yawOffset);
        _charContainers.set(key, container);
        _charMeta.set(key, meta);
        const q = _pendingByKey.get(key) || [];
        _pendingByKey.delete(key);
        q.forEach((fn) => fn(container, meta, shadowGen));
        return true;
      })
      .catch((err) => {
        console.warn(`[BlackVault Humans] Failed ${spec.file}, falling back to operator_rig.glb:`, err);
        return bvLoadAssetContainerAsync(B, "/assets/models/characters/", "operator_rig.glb", scene)
          .then((container) => {
            const meta = measureContainer(container, spec.height, 0);
            _charContainers.set(key, container);
            _charMeta.set(key, meta);
            const q = _pendingByKey.get(key) || [];
            _pendingByKey.delete(key);
            q.forEach((fn) => fn(container, meta, shadowGen));
            return false;
          })
          .catch(() => false);
      });
  });

  _preloadPromise = Promise.allSettled(loads).then((results) => {
    const okCount = results.filter((r) => r.status === "fulfilled" && r.value).length;
    console.log(`[BlackVault Humans] Mounted ${okCount}/${keys.length} realistic 53-bone human & guard Blender GLBs!`);
    return okCount;
  });
  return _preloadPromise;
}

function makeMat(scene, name, hex, rough = 0.48, metal = 0.06, emHex = null, ePow = 0) {
  const m = new B.PBRMaterial(name, scene);
  m.albedoColor = B.Color3.FromHexString(hex);
  m.roughness = rough;
  m.metallic = metal;
  if (emHex) m.emissiveColor = B.Color3.FromHexString(emHex).scale(ePow);
  attachFresnelRim(m, emHex || hex, 3.8, 0.16);
  return m;
}

export function buildHumanCharacter(scene, config, shadowGen = null) {
  const {
    name = "crew",
    coatHex = "#E8B90E",
    trimHex = "#FFD400",
    isGuard = false,
  } = config;
  const charKey = resolveKey(config);

  const root = new B.TransformNode(name, scene);
  const leanPivot = new B.TransformNode(`${name}_lean`, scene);
  leanPivot.parent = root;

  // Lightweight humanoid placeholder shown ONLY until the real Blender human GLB streams in
  const fallback = new B.TransformNode(`${name}_fb`, scene);
  fallback.parent = leanPivot;
  const suitMat = makeMat(scene, `${name}_suit`, isGuard ? "#1E293B" : coatHex, 0.70, 0.08);
  const torso = B.MeshBuilder.CreateBox(`${name}_fbT`, { width: 0.36, height: 0.50, depth: 0.22 }, scene);
  torso.position.y = 1.24; torso.material = suitMat; torso.parent = fallback;
  const legL = B.MeshBuilder.CreateBox(`${name}_fbL`, { width: 0.13, height: 0.84, depth: 0.14 }, scene);
  legL.position.set(-0.11, 0.42, 0); legL.material = suitMat; legL.parent = fallback;
  const legR = B.MeshBuilder.CreateBox(`${name}_fbR`, { width: 0.13, height: 0.84, depth: 0.14 }, scene);
  legR.position.set(0.11, 0.42, 0); legR.material = suitMat; legR.parent = fallback;

  // Ultra-subtle grounded contact shadow + whisper-thin indicator ring (no arcade board-game rings!)
  const baseRingHex = isGuard ? "#4FB5AA" : "#DDD6C8";
  const baseRingColor = B.Color3.FromHexString(baseRingHex);
  const ringMat = makeMat(scene, `${name}_ringM`, baseRingHex, 0.45, 0.1, baseRingHex, 0.18);
  ringMat.alpha = isGuard ? 0.16 : 0.22;
  const footRing = B.MeshBuilder.CreateTorus(`${name}_idRing`, { diameter: 0.80, thickness: 0.008, tessellation: 28 }, scene);
  footRing.position.y = 0.012; footRing.material = ringMat; footRing.isPickable = false; footRing.parent = root;

  const footShadow = B.MeshBuilder.CreatePlane(`${name}_footSh`, { size: 1.02 }, scene);
  footShadow.rotation.x = Math.PI / 2;
  footShadow.position.y = 0.007;
  footShadow.material = getCharContactShadowMat(scene);
  footShadow.isPickable = false;
  footShadow.parent = root;

  let glbAnims = null;
  let glbAnimKeys = [];
  let glbWeights = {};
  let phase = Math.random() * 6.28;
  let smoothSpeed = 0;
  let ringMode = "";
  let squashImpulse = 0;
  let smoothTurnLean = 0;
  let lastRingEnabled = true;

  const tunedMats = new WeakSet();
  const attachGLB = (container, meta, sg) => {
    const inst = container.instantiateModelsToScene((n) => `${n}_${name}`, false, { doNotInstantiate: true });
    const holder = new B.TransformNode(`${name}_humHolder`, scene);
    holder.parent = leanPivot;
    holder.scaling.setAll(meta.scale);
    holder.position.set(meta.ox, Math.max(0, meta.oy), meta.oz);
    if (meta.yawOffset) holder.rotation.y = meta.yawOffset;

    inst.rootNodes.forEach((rn) => {
      rn.parent = holder;
      rn.getChildMeshes(false).forEach((m) => {
        if (!m.getTotalVertices || m.getTotalVertices() <= 0) return;
        m.isPickable = false;
        m.receiveShadows = true;
        if (sg) sg.addShadowCaster(m, false);

        const threeMesh = m._obj;
        if (!threeMesh || !threeMesh.material) return;
        const mats = Array.isArray(threeMesh.material) ? threeMesh.material : [threeMesh.material];
        mats.forEach((mat) => {
          if (!tunedMats.has(mat)) {
            tunedMats.add(mat);
            _tuneHumanMaterial(mat);
          }
        });
        threeMesh.frustumCulled = false;
      });
    });

    glbAnims = {};
    glbWeights = {};
    (inst.animationGroups || []).forEach((g) => {
      g.stop();
      const k = g.name.toLowerCase();
      const norm = k === "walk" || k.includes("walk_fwd") ? "walk"
        : k === "run" ? "run"
        : k === "jump" ? "jump"
        : k === "idle_look" ? "idle_look"
        : k === "idle_breathe" ? "idle_breathe"
        : k === "idle" ? "idle"
        : k;
      glbAnims[norm] = g;
      glbWeights[norm] = norm === "idle" ? 1.0 : 0.0;
      g.start(true, 1.0);
      g.setWeightForAllAnimatables(norm === "idle" ? 1.0 : 0.0);
    });
    glbAnimKeys = Object.keys(glbAnims);
    fallback.setEnabled(false);
  };

  if (_charContainers.has(charKey)) {
    attachGLB(_charContainers.get(charKey), _charMeta.get(charKey), shadowGen);
  } else {
    if (!_pendingByKey.has(charKey)) _pendingByKey.set(charKey, []);
    _pendingByKey.get(charKey).push(attachGLB);
  }

  function setRingMode(mode = "default") {
    if (mode === ringMode) return;
    ringMode = mode;
    let col = baseRingColor;
    let emScale = 0.14;
    let alpha = isGuard ? 0.14 : 0.22;
    let ringScale = 1.0;
    if (mode === "hidden") { col = RING_COL_HIDDEN; emScale = 0.22; alpha = 0.26; ringScale = 0.88; }
    else if (mode === "patrol") { col = RING_COL_PATROL; emScale = 0.10; alpha = 0.12; ringScale = 0.94; }
    else if (mode === "suspicious") { col = RING_COL_SUSP; emScale = 0.65; alpha = 0.52; ringScale = 1.08; }
    else if (mode === "alert" || mode === "chase") { col = RING_COL_ALERT; emScale = 0.95; alpha = 0.72; ringScale = 1.16; }
    ringMat.albedoColor.copyFrom(col);
    _tmpEmissive.copyFrom(col).scaleToRef(emScale, _tmpEmissive);
    ringMat.emissiveColor.copyFrom(_tmpEmissive);
    ringMat.alpha = alpha;
    ringMat.markDirty?.();
    footRing.scaling.set(ringScale, 1, ringScale);
  }

  function triggerSquash(amount = 0.22) {
    squashImpulse = Math.max(squashImpulse, Math.min(0.30, amount));
  }

  function animate(dt, mode = "idle", moveSpeed = 0, turnRate = 0) {
    smoothSpeed += (moveSpeed - smoothSpeed) * Math.min(1, dt * 11);
    const stepFreq = mode === "run" || mode === "chase" ? 13.5 : mode === "crouch" ? 6.8 : smoothSpeed > 0.25 ? 10.5 : 3.0;
    phase += dt * stepFreq;

    const showRing = mode !== "rappel";
    if (showRing !== lastRingEnabled) {
      lastRingEnabled = showRing;
      footRing.setEnabled(showRing);
    }

    if (glbAnims) {
      const desired = mode === "run" || mode === "chase" ? "run"
        : mode === "walk" ? (smoothSpeed > 0.2 ? "walk" : "idle")
        : mode === "crouch" ? (smoothSpeed > 0.2 ? "walk" : "idle_breathe")
        : mode === "jump" || mode === "rappel" ? "jump"
        : mode === "scan" ? "idle_look"
        : "idle";
      const targetClip = glbAnims[desired] ? desired : (glbAnims.idle ? "idle" : glbAnimKeys[0]);
      const blend = 1 - Math.exp(-12 * dt);
      for (let i = 0; i < glbAnimKeys.length; i++) {
        const nameKey = glbAnimKeys[i];
        const g = glbAnims[nameKey];
        const tw = nameKey === targetClip ? 1.0 : 0.0;
        const prev = glbWeights[nameKey] ?? 0;
        const nw = prev + (tw - prev) * blend;
        const clamped = nw < 0.005 ? 0 : nw > 0.995 ? 1 : nw;
        if (Math.abs(clamped - prev) > 0.0005) {
          glbWeights[nameKey] = clamped;
          g.setWeightForAllAnimatables(clamped);
        }
        if (nameKey === "walk") g.speedRatio = mode === "crouch" ? Math.max(0.55, Math.min(1.05, smoothSpeed / 2.2)) : Math.max(0.50, Math.min(1.42, smoothSpeed / 2.9));
        else if (nameKey === "run") g.speedRatio = Math.max(0.75, Math.min(1.45, smoothSpeed / 5.4));
        else g.speedRatio = 1.0;
      }
    } else {
      const s = Math.sin(phase);
      const amp = smoothSpeed > 0.25 ? (mode === "run" || mode === "chase" ? 0.50 : 0.32) : 0;
      legL.rotation.x = s * amp;
      legR.rotation.x = -s * amp;
    }

    squashImpulse *= Math.exp(-11 * dt);
    const targetTurnLean = Math.max(-0.10, Math.min(0.10, -turnRate * 0.025));
    smoothTurnLean += (targetTurnLean - smoothTurnLean) * Math.min(1, dt * 10);

    let pitch = 0, roll = smoothTurnLean, dy = 0, sy = 1.0, sxzTarget = 1.0, scanYaw = 0;
    if (mode === "rappel") { pitch = -0.14; dy = 0.0; sy = 1.0; roll = 0; }
    else if (mode === "interact") { pitch = 0.14 + Math.sin(phase * 1.9) * 0.02; sy = 0.96; }
    else if (mode === "scan") { scanYaw = Math.sin(phase * 0.55) * 0.16; }
    else if (mode === "crouch") { sy = 0.78; dy = -0.02; pitch = 0.14; }
    else if (mode === "run" || mode === "chase") { pitch = 0.08; }
    else if (mode === "walk") { pitch = 0.025; }

    if (squashImpulse > 0.005) {
      sy = Math.max(0.78, sy - squashImpulse * 0.25);
      sxzTarget *= 1.0 + squashImpulse * 0.08;
    }

    const k = 1 - Math.exp(-14 * dt);
    leanPivot.rotation.x += (pitch - leanPivot.rotation.x) * k;
    leanPivot.rotation.y += (scanYaw - leanPivot.rotation.y) * k;
    leanPivot.rotation.z += (roll - leanPivot.rotation.z) * k;
    leanPivot.position.y += (dy - leanPivot.position.y) * k;
    leanPivot.scaling.set(
      leanPivot.scaling.x + (sxzTarget - leanPivot.scaling.x) * k,
      leanPivot.scaling.y + (sy - leanPivot.scaling.y) * k,
      leanPivot.scaling.z + (sxzTarget - leanPivot.scaling.z) * k
    );
    footShadow.scaling.setAll(Math.max(0.65, 1.0 - Math.max(0, dy) * 0.9));
  }

  return {
    root,
    hips: leanPivot,
    torsoPivot: leanPivot,
    headPivot: leanPivot,
    animate,
    setRingMode,
    triggerSquash,
  };
}

export function createGuardVisionCone(scene, parent, range = 12, fovDeg = 58) {
  const halfRad = (fovDeg * Math.PI) / 360;
  const segs = 22;
  const positions = new Float32Array((segs + 2) * 3);
  const indices = [];
  const edgePositions = new Float32Array((segs + 1) * 2 * 3);
  const edgeIndices = [];
  const baseSin = new Float32Array(segs + 1);
  const baseCos = new Float32Array(segs + 1);

  positions[0] = 0; positions[1] = 0.032; positions[2] = 0;
  for (let i = 0; i <= segs; i++) {
    const a = -halfRad + (i / segs) * (halfRad * 2);
    baseSin[i] = Math.sin(a);
    baseCos[i] = Math.cos(a);
    const pIdx = (i + 1) * 3;
    positions[pIdx] = baseSin[i] * range;
    positions[pIdx + 1] = 0.032;
    positions[pIdx + 2] = baseCos[i] * range;
    if (i > 0) indices.push(0, i + 1, i);

    const eIdx = i * 6;
    const innerR = Math.max(0.4, range - 0.14);
    edgePositions[eIdx] = baseSin[i] * innerR;
    edgePositions[eIdx + 1] = 0.044;
    edgePositions[eIdx + 2] = baseCos[i] * innerR;
    edgePositions[eIdx + 3] = baseSin[i] * range;
    edgePositions[eIdx + 4] = 0.044;
    edgePositions[eIdx + 5] = baseCos[i] * range;
    if (i > 0) {
      const b = i * 2;
      edgeIndices.push(b - 2, b - 1, b, b - 1, b + 1, b);
    }
  }

  const mesh = new B.Mesh("guardCone", scene);
  const vd = new B.VertexData();
  vd.positions = Array.from(positions);
  vd.indices = indices;
  vd.normals = new Array(positions.length).fill(0).map((_, idx) => (idx % 3 === 1 ? 1 : 0));
  vd.applyToMesh(mesh, true);

  const mat = new B.StandardMaterial("guardConeMat_" + Math.random().toString(36).slice(2, 8), scene);
  mat.diffuseColor = B.Color3.FromHexString("#2DD4BF");
  mat.emissiveColor = B.Color3.FromHexString("#0D9488");
  mat.alpha = 0.15;
  mat.disableLighting = true;
  mat.disableDepthWrite = true;
  mat.backFaceCulling = false;
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.parent = parent;

  const edgeMesh = new B.Mesh("guardConeEdge", scene);
  const evd = new B.VertexData();
  evd.positions = Array.from(edgePositions);
  evd.indices = edgeIndices;
  evd.normals = new Array(edgePositions.length).fill(0).map((_, idx) => (idx % 3 === 1 ? 1 : 0));
  evd.applyToMesh(edgeMesh, true);

  const edgeMat = new B.StandardMaterial("guardConeEdgeMat_" + Math.random().toString(36).slice(2, 8), scene);
  edgeMat.diffuseColor = B.Color3.FromHexString("#5EEAD4");
  edgeMat.emissiveColor = B.Color3.FromHexString("#2DD4BF");
  edgeMat.alpha = 0.48;
  edgeMat.disableLighting = true;
  edgeMat.disableDepthWrite = true;
  edgeMat.backFaceCulling = false;
  edgeMesh.material = edgeMat;
  edgeMesh.isPickable = false;
  edgeMesh.parent = mesh;

  function clipToObstacles(gx, gz, yaw, coverBoxes, colliders, coreR = 4.64, outerR = 25.0) {
    const posAttr = mesh._obj?.geometry?.attributes?.position;
    const edgeAttr = edgeMesh._obj?.geometry?.attributes?.position;
    if (!posAttr || !edgeAttr) return;
    const pArr = posAttr.array;
    const eArr = edgeAttr.array;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    for (let i = 0; i <= segs; i++) {
      const lx = baseSin[i];
      const lz = baseCos[i];
      const dx = lx * cosY + lz * sinY;
      const dz = -lx * sinY + lz * cosY;
      let tBest = range;

      const qa = dx * dx + dz * dz;
      const qb = 2 * (gx * dx + gz * dz);
      const qcCore = gx * gx + gz * gz - coreR * coreR;
      const discCore = qb * qb - 4 * qa * qcCore;
      if (discCore > 0) {
        const t1 = (-qb - Math.sqrt(discCore)) / (2 * qa);
        if (t1 > 0.05 && t1 < tBest) tBest = t1;
      }

      const qcOut = gx * gx + gz * gz - outerR * outerR;
      const discOut = qb * qb - 4 * qa * qcOut;
      if (discOut > 0) {
        const tOut = (-qb + Math.sqrt(discOut)) / (2 * qa);
        if (tOut > 0.05 && tOut < tBest) tBest = tOut;
      }

      for (let bIdx = 0; bIdx < 2; bIdx++) {
        const list = bIdx === 0 ? coverBoxes : colliders;
        if (!list) continue;
        for (let j = 0; j < list.length; j++) {
          const b = list[j];
          if (bIdx === 1 && (b.height || 0) < 1.15) continue;
          let tmin = 0, tmax = tBest;
          if (Math.abs(dx) < 1e-6) {
            if (gx < b.minX || gx > b.maxX) continue;
          } else {
            let t1 = (b.minX - gx) / dx;
            let t2 = (b.maxX - gx) / dx;
            if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
            if (t1 > tmin) tmin = t1;
            if (t2 < tmax) tmax = t2;
            if (tmin > tmax) continue;
          }
          if (Math.abs(dz) < 1e-6) {
            if (gz < b.minZ || gz > b.maxZ) continue;
          } else {
            let t1 = (b.minZ - gz) / dz;
            let t2 = (b.maxZ - gz) / dz;
            if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
            if (t1 > tmin) tmin = t1;
            if (t2 < tmax) tmax = t2;
            if (tmin > tmax) continue;
          }
          if (tmin > 0.02 && tmin < tBest) tBest = tmin;
        }
      }

      const pi = (i + 1) * 3;
      pArr[pi] = lx * tBest;
      pArr[pi + 2] = lz * tBest;

      const innerR = Math.max(0.15, tBest - 0.14);
      const ei = i * 6;
      eArr[ei] = lx * innerR;
      eArr[ei + 2] = lz * innerR;
      eArr[ei + 3] = lx * tBest;
      eArr[ei + 5] = lz * tBest;
    }
    posAttr.needsUpdate = true;
    edgeAttr.needsUpdate = true;
  }

  return { mesh, mat, edgeMesh, edgeMat, clipToObstacles };
}
