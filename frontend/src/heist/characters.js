// Yashraj's Real Animated PBR Among Us Crewmate GLB (`among_us_perfect.glb`) + Procedural Fallback
// Instances the real rigged GLB (6 skeletal clips: Idle, Walk, Run, Jump, Sit, Victory) across
// Ananya (Yellow/Gold), Arjun (Cyan), Priya (Crimson), Rohan (Green) & 2 Security Guards (Charcoal/Red)!

import { attachFresnelRim, bvLoadAssetContainerAsync } from "../pbrSynth.js";

const B = window.BABYLON;

let _auContainerPromise = null;
const _pendingAttach = [];
const _pendingRecolors = [];
let _auContainer = null;
let _auScale = 8.35;
let _auOffset = { x: 0, y: 0, z: 0 };

// Shared pre-allocated ring colors (zero per-frame allocations!)
const RING_COL_HIDDEN = new B.Color3(0.22, 0.78, 0.56);
const RING_COL_PATROL = new B.Color3(0.18, 0.83, 0.75);
const RING_COL_SUSP = new B.Color3(0.98, 0.75, 0.14);
const RING_COL_ALERT = new B.Color3(0.94, 0.27, 0.27);
const _tmpEmissive = new B.Color3();

/** Wait until every mounted crewmate & guard recolored suit atlas finishes generating. */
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
    grad.addColorStop(0.0, "rgba(0,0,0,0.74)");
    grad.addColorStop(0.50, "rgba(0,0,0,0.34)");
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

/** Call once during boot to parallel-load Yashraj's among_us_perfect.glb for all characters! */
export function loadAmongUsGLBTemplate(scene, shadowGen = null) {
  if (_auContainerPromise) return _auContainerPromise;
  _auContainerPromise = bvLoadAssetContainerAsync(B, "/assets/models/", "among_us_perfect.glb", scene)
    .then((container) => {
      _auContainer = container;
      // Strip the jagged toilet-paper hat bone tracks from every clip for clean tactical crewmates!
      if (container._gltf?.animations) {
        container._gltf.animations.forEach((clip) => {
          if (Array.isArray(clip.tracks)) {
            clip.tracks = clip.tracks.filter((tr) => !String(tr.name || "").toLowerCase().startsWith("tualet."));
          }
        });
      }
      // Measure posed bounding height once on container template to normalize every instance to 1.66m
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
      _auScale = isFinite(rawH) && rawH > 0.02 ? 1.66 / rawH : 8.35;
      _auOffset = {
        x: isFinite(minX) ? -((minX + maxX) / 2) * _auScale : 0,
        y: isFinite(minY) ? -minY * _auScale : 0,
        z: isFinite(minZ) ? -((minZ + maxZ) / 2) * _auScale : 0,
      };
      // Attach immediately to every already-spawned character!
      while (_pendingAttach.length > 0) {
        const fn = _pendingAttach.shift();
        fn(container, shadowGen);
      }
      console.log("[BlackVault] Yashraj among_us_perfect.glb template mounted on all characters!", { scale: _auScale.toFixed(3) });
      return container;
    })
    .catch((err) => {
      console.warn("[BlackVault] among_us_perfect.glb fallback to procedural Among Us:", err);
      return null;
    });
  return _auContainerPromise;
}

function makeMat(scene, name, hex, rough = 0.48, metal = 0.06, emHex = null, ePow = 0) {
  const m = new B.PBRMaterial(name, scene);
  m.albedoColor = B.Color3.FromHexString(hex);
  m.roughness = rough;
  m.metallic = metal;
  if (m.clearCoat) { m.clearCoat.isEnabled = true; m.clearCoat.intensity = 0.18; m.clearCoat.roughness = 0.36; }
  if (emHex) m.emissiveColor = B.Color3.FromHexString(emHex).scale(ePow);
  attachFresnelRim(m, emHex || hex, 3.8, 0.16);
  return m;
}

const _recolorTexCache = new Map();

/** Recolors ONLY the red suit pixels inside among_us_perfect.glb's texture atlas,
 *  preserving the crisp sky-blue reflective visor & seams! */
function getRecoloredCrewTexture(scene, baseTex, hex, isGuard) {
  const key = `${hex}_${isGuard ? "g" : "t"}`;
  if (_recolorTexCache.has(key)) return _recolorTexCache.get(key);
  const p = (async () => {
    try {
      const size = baseTex.getSize();
      const w = size?.width || 512;
      const h = size?.height || 512;
      const raw = await baseTex.readPixels();
      if (!raw) return null;
      const dt = new B.DynamicTexture(`auRecolor_${key}`, { width: w, height: h }, scene, false);
      const ctx = dt.getContext();
      const img = ctx.createImageData(w, h);
      const target = B.Color3.FromHexString(hex);
      const tr = target.r, tg = target.g, tb = target.b;
      const d = img.data;
      for (let i = 0; i < raw.length; i += 4) {
        const r = raw[i], g = raw[i + 1], b = raw[i + 2], a = raw[i + 3];
        if (r > 70 && r > g * 1.45 && r > b * 1.45) {
          const lum = r / 235;
          d[i]     = Math.min(255, Math.round(tr * lum * 255));
          d[i + 1] = Math.min(255, Math.round(tg * lum * 255));
          d[i + 2] = Math.min(255, Math.round(tb * lum * 255));
        } else if (isGuard && b > g * 1.05 && b > r * 1.15 && b > 80) {
          d[i] = Math.min(255, Math.round(b * 0.92));
          d[i + 1] = Math.round(g * 0.20);
          d[i + 2] = Math.round(r * 0.20);
        } else {
          d[i] = r; d[i + 1] = g; d[i + 2] = b;
        }
        d[i + 3] = a;
      }
      ctx.putImageData(img, 0, 0);
      // Critical: preserve glTF flipY=false so the recolored UV atlas stays upright!
      dt.flipY = baseTex.flipY;
      dt.update(false);
      return dt;
    } catch {
      return null;
    }
  })();
  _recolorTexCache.set(key, p);
  return p;
}

export function buildHumanCharacter(scene, config, shadowGen = null) {
  const {
    name = "crew",
    coatHex = "#FFD400",
    trimHex = "#FFD400",
    isGuard = false,
  } = config;

  const root = new B.TransformNode(name, scene);
  const leanPivot = new B.TransformNode(`${name}_lean`, scene);
  leanPivot.parent = root;

  // Crisp glossy procedural Among Us fallback (shown immediately on frame 0 until GLB swaps in!)
  const fallback = new B.TransformNode(`${name}_fb`, scene);
  fallback.parent = leanPivot;
  const suitMat = makeMat(scene, `${name}_suit`, isGuard ? "#1F2937" : coatHex, 0.26, 0.14);
  const darkMat = makeMat(scene, `${name}_dark`, "#11161F", 0.42, 0.28);
  const visorMat = makeMat(scene, `${name}_visor`, isGuard ? "#991B1B" : "#7FD8FF", 0.06, 0.88, isGuard ? "#EF4444" : "#38BDF8", 0.30);

  const bodyCyl = B.MeshBuilder.CreateCylinder(`${name}_fbC`, { diameter: 0.78, height: 0.65, tessellation: 18 }, scene);
  bodyCyl.position.y = 0.80; bodyCyl.scaling.z = 0.88; bodyCyl.material = suitMat; bodyCyl.parent = fallback;
  const dome = B.MeshBuilder.CreateSphere(`${name}_fbD`, { diameter: 0.78, segments: 14 }, scene);
  dome.position.y = 1.14; dome.scaling.set(1, 0.9, 0.88); dome.material = suitMat; dome.parent = fallback;
  const visor = B.MeshBuilder.CreateSphere(`${name}_fbV`, { diameterX: 0.52, diameterY: 0.28, diameterZ: 0.24, segments: 14 }, scene);
  visor.position.set(0, 1.12, 0.31); visor.material = visorMat; visor.parent = fallback;
  const pack = B.MeshBuilder.CreateBox(`${name}_fbP`, { width: 0.42, height: 0.58, depth: 0.22 }, scene);
  pack.position.set(0, 0.88, -0.35); pack.material = suitMat; pack.parent = fallback;
  const legL = B.MeshBuilder.CreateCylinder(`${name}_fbL`, { diameter: 0.24, height: 0.42, tessellation: 10 }, scene);
  legL.position.set(-0.19, 0.21, 0); legL.material = suitMat; legL.parent = fallback;
  const legR = B.MeshBuilder.CreateCylinder(`${name}_fbR`, { diameter: 0.24, height: 0.42, tessellation: 10 }, scene);
  legR.position.set(0.19, 0.21, 0); legR.material = suitMat; legR.parent = fallback;

  // Refined slim beveled ground ring + soft dark radial contact-shadow decal right beneath feet
  const baseRingHex = isGuard ? "#2DD4BF" : trimHex;
  const baseRingColor = B.Color3.FromHexString(baseRingHex);
  const ringMat = makeMat(scene, `${name}_ringM`, baseRingHex, 0.25, 0.2, baseRingHex, 0.72);
  const footRing = B.MeshBuilder.CreateTorus(`${name}_idRing`, { diameter: 0.96, thickness: 0.022, tessellation: 28 }, scene);
  footRing.position.y = 0.032; footRing.material = ringMat; footRing.isPickable = false; footRing.parent = root;

  const footShadow = B.MeshBuilder.CreatePlane(`${name}_footSh`, { size: 1.08 }, scene);
  footShadow.rotation.x = Math.PI / 2;
  footShadow.position.y = 0.026;
  footShadow.material = getCharContactShadowMat(scene);
  footShadow.isPickable = false;
  footShadow.parent = root;

  let guardCapGroup = null;
  if (isGuard) {
    guardCapGroup = new B.TransformNode(`${name}_gCapGrp`, scene);
    guardCapGroup.parent = fallback;
    const cap = B.MeshBuilder.CreateCylinder(`${name}_gCap`, { diameterTop: 0.62, diameterBottom: 0.56, height: 0.14, tessellation: 16 }, scene);
    cap.position.set(0, 1.54, -0.02); cap.material = darkMat; cap.parent = guardCapGroup;
    const brim = B.MeshBuilder.CreateBox(`${name}_gBrim`, { width: 0.42, height: 0.035, depth: 0.24 }, scene);
    brim.position.set(0, 1.48, 0.24); brim.material = darkMat; brim.parent = guardCapGroup;
    const badge = B.MeshBuilder.CreateBox(`${name}_gBdg`, { width: 0.11, height: 0.10, depth: 0.03 }, scene);
    badge.position.set(0, 1.56, 0.28); badge.material = makeMat(scene, `${name}_gold`, "#FFD400", 0.22, 0.88); badge.parent = guardCapGroup;
  }

  let glbAnims = null;
  let glbAnimKeys = [];
  let glbWeights = {};
  let phase = Math.random() * 6.28;
  let smoothSpeed = 0;
  let ringMode = "";
  let squashImpulse = 0;
  let smoothTurnLean = 0;
  let lastRingEnabled = true;

  const attachGLB = (container, sg) => {
    const inst = container.instantiateModelsToScene((n) => `${n}_${name}`, false, { doNotInstantiate: true });
    const holder = new B.TransformNode(`${name}_auHolder`, scene);
    holder.parent = leanPivot;
    // Scale uniformly to 1.66m height, center X/Z on ring, ground feet flush at y=0, visor faces forward (+Z)
    holder.rotation.y = 0;
    holder.scaling.setAll(_auScale);
    holder.position.set(_auOffset.x, Math.max(0, _auOffset.y), _auOffset.z);

    const clonedMats = new Set();
    const tint = B.Color3.FromHexString(isGuard ? "#334155" : coatHex);

    inst.rootNodes.forEach((rn) => {
      rn.parent = holder;
      // Collapse the built-in toilet-paper roll hat bone (`Tualet`) cleanly inside the dome
      rn._obj?.traverse?.((o) => {
        if (o.name && o.name.toLowerCase().includes("tualet")) {
          o.scale.set(0.0001, 0.0001, 0.0001);
        }
      });
      rn.getChildMeshes(false).forEach((m) => {
        if (m.getTotalVertices && m.getTotalVertices() > 0) {
          m.isPickable = false;
          m.receiveShadows = true;
          if (sg) sg.addShadowCaster(m, true);
          if (m.material && !clonedMats.has(m.material)) {
            const origMat = m.material;
            const mCopy = origMat.clone(`${origMat.name}_${name}`);
            clonedMats.add(origMat);
            mCopy.backFaceCulling = true;
            mCopy.roughness = 0.26;
            mCopy.metallic = isGuard ? 0.14 : 0.08;
            // Preserve Yashraj's original 1K UV atlas while selectively recoloring ONLY the red suit pixels!
            if (mCopy.albedoTexture) {
              const origTex = mCopy.albedoTexture;
              const targetHex = isGuard ? "#1E293B" : coatHex;
              const recolorP = getRecoloredCrewTexture(scene, origTex, targetHex, isGuard).then((newTex) => {
                if (newTex) {
                  mCopy.albedoTexture = newTex;
                  mCopy.albedoColor = new B.Color3(1, 1, 1);
                  mCopy.emissiveTexture = newTex;
                  mCopy.emissiveColor = new B.Color3(0.05, 0.05, 0.05);
                } else {
                  mCopy.albedoColor = tint;
                }
              });
              _pendingRecolors.push(recolorP);
            } else {
              mCopy.albedoColor = tint;
            }
            if (mCopy.clearCoat) { mCopy.clearCoat.isEnabled = true; mCopy.clearCoat.intensity = 0.58; mCopy.clearCoat.roughness = 0.16; }
            attachFresnelRim(mCopy, isGuard ? "#F43F5E" : coatHex, 3.6, isGuard ? 0.26 : 0.18);
            m._bvSharedCopy = mCopy;
            m.material = mCopy;
          } else if (m.material?._bvSharedCopy) {
            m.material = m.material._bvSharedCopy;
          }
        }
      });
    });

    // Map Yashraj's 6 skeletal animation clips cleanly!
    glbAnims = {};
    glbWeights = {};
    (inst.animationGroups || []).forEach((g) => {
      g.stop();
      const k = g.name.toLowerCase();
      const norm = k.includes("walk") ? "walk"
        : k.includes("run") ? "run"
        : k.includes("jump") ? "jump"
        : k.includes("sit") ? "sit"
        : k.includes("victory") ? "victory"
        : k.includes("idle") ? "idle"
        : k;
      glbAnims[norm] = g;
      glbWeights[norm] = norm === "idle" ? 1.0 : 0.0;
      g.start(true, 1.0);
      g.setWeightForAllAnimatables(norm === "idle" ? 1.0 : 0.0);
    });
    glbAnimKeys = Object.keys(glbAnims);

    fallback.setEnabled(false);
  };

  if (_auContainer) attachGLB(_auContainer, shadowGen);
  else _pendingAttach.push(attachGLB);

  function setRingMode(mode = "default") {
    if (mode === ringMode) return;
    ringMode = mode;
    let col = baseRingColor;
    let emScale = 0.9;
    let ringScale = 1.0;
    if (mode === "hidden") { col = RING_COL_HIDDEN; emScale = 0.35; ringScale = 0.88; }
    else if (mode === "patrol") { col = RING_COL_PATROL; emScale = 0.65; ringScale = 0.96; }
    else if (mode === "suspicious") { col = RING_COL_SUSP; emScale = 1.25; ringScale = 1.12; }
    else if (mode === "alert" || mode === "chase") { col = RING_COL_ALERT; emScale = 1.55; ringScale = 1.22; }
    ringMat.albedoColor.copyFrom(col);
    _tmpEmissive.copyFrom(col).scaleToRef(emScale, _tmpEmissive);
    ringMat.emissiveColor.copyFrom(_tmpEmissive);
    ringMat.markDirty?.();
    footRing.scaling.set(ringScale, 1, ringScale);
  }

  function triggerSquash(amount = 0.22) {
    squashImpulse = Math.max(squashImpulse, Math.min(0.4, amount));
  }

  function animate(dt, mode = "idle", moveSpeed = 0, turnRate = 0) {
    smoothSpeed += (moveSpeed - smoothSpeed) * Math.min(1, dt * 11);
    const stepFreq = mode === "run" || mode === "chase" ? 13.5 : mode === "crouch" ? 6.8 : smoothSpeed > 0.25 ? 10.5 : 3.2;
    phase += dt * stepFreq;

    const showRing = mode !== "rappel";
    if (showRing !== lastRingEnabled) {
      lastRingEnabled = showRing;
      footRing.setEnabled(showRing);
    }

    // Weighted skeletal cross-fade on Yashraj's real among_us_perfect.glb clips!
    if (glbAnims) {
      // Use calm idle/lean for interact (never cheering victory while hacking!) & smooth walk/idle for crouch
      const desired = mode === "run" || mode === "chase" ? "run"
        : mode === "walk" ? (smoothSpeed > 0.2 ? "walk" : "idle")
        : mode === "crouch" ? (smoothSpeed > 0.2 ? "walk" : "idle")
        : mode === "jump" || mode === "rappel" ? "jump"
        : mode === "celebrate" ? "victory"
        : mode === "sit" ? "sit"
        : "idle";
      const targetClip = glbAnims[desired] ? desired : (glbAnims.idle ? "idle" : glbAnimKeys[0]);
      const blend = 1 - Math.exp(-13 * dt);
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
        // Match stride speed down to 0.25x so feet never skate on acceleration/stop!
        if (nameKey === "walk") g.speedRatio = mode === "crouch" ? Math.max(0.32, Math.min(1.05, smoothSpeed / 2.9)) : Math.max(0.28, Math.min(1.55, smoothSpeed / 4.2));
        else if (nameKey === "run") g.speedRatio = Math.max(0.45, Math.min(1.55, smoothSpeed / 6.7));
        else g.speedRatio = 1.0;
      }
    } else {
      // Procedural bean fallback animation before GLB finishes
      const s = Math.sin(phase);
      const amp = smoothSpeed > 0.25 ? (mode === "run" || mode === "chase" ? 0.68 : mode === "crouch" ? 0.34 : 0.45) : 0;
      legL.rotation.x = s * amp;
      legR.rotation.x = -s * amp;
    }

    // Smooth turn banking + landing squash recovery + stance kinematics
    squashImpulse *= Math.exp(-11 * dt);
    const targetTurnLean = Math.max(-0.18, Math.min(0.18, -turnRate * 0.042));
    smoothTurnLean += (targetTurnLean - smoothTurnLean) * Math.min(1, dt * 10);

    let pitch = 0, roll = smoothTurnLean, dy = 0, sy = 1.0, sxzTarget = 1.0, scanYaw = 0;
    if (mode === "rappel") { pitch = -0.22; dy = 0.04; sy = 1.04; roll = 0; }
    else if (mode === "interact") {
      // Subtle focused terminal lean + typing nod (not dancing!)
      pitch = 0.22 + Math.sin(phase * 1.9) * 0.035;
      dy = -0.02 + Math.sin(phase * 2.2) * 0.012;
      sy = 0.94;
      sxzTarget = 1.01;
    } else if (mode === "scan") {
      scanYaw = Math.sin(phase * 0.72) * 0.14;
      pitch = 0.03;
      dy = Math.sin(phase * 0.9) * 0.015;
    } else if (mode === "fight_guard") {
      const l = Math.sin(phase * 6.0);
      pitch = 0.22 + l * 0.18; roll = Math.cos(phase * 5.0) * 0.24; dy = Math.abs(l) * 0.16;
    } else if (mode === "fight_player") {
      const w = Math.sin(phase * 6.5);
      pitch = -0.18 + w * 0.22; roll = w * 0.28; dy = Math.abs(w) * 0.14;
    } else if (mode === "crouch") {
      // Natural sleek lower stealth crouch without widening into a fat bean!
      sy = 0.80;
      sxzTarget = 0.98;
      dy = -0.05 + (smoothSpeed > 0.15 ? Math.abs(Math.sin(phase)) * 0.02 : 0);
      pitch = smoothSpeed > 0.15 ? 0.16 : 0.10;
      roll += smoothSpeed > 0.15 ? Math.sin(phase) * 0.018 : 0;
    } else if (mode === "run" || mode === "chase") {
      pitch = 0.135;
      roll += Math.sin(phase) * 0.045;
      dy = Math.abs(Math.sin(phase)) * 0.045;
    } else if (mode === "walk") {
      pitch = 0.048;
      roll += Math.sin(phase) * 0.024;
      dy = Math.abs(Math.sin(phase)) * 0.022;
    } else if (mode === "jump") {
      sy = 1.09;
      sxzTarget = 1.0 / Math.sqrt(1.09);
      pitch = -0.07;
    } else {
      dy = Math.sin(phase * 0.7) * 0.016;
    }

    // Apply elastic landing squash/stretch impulse
    if (squashImpulse > 0.005) {
      sy = Math.max(0.66, sy - squashImpulse * 0.45);
      sxzTarget *= 1.0 + squashImpulse * 0.22;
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
    // Contact shadow tracks height smoothly when jumping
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
  const rayDist = new Float32Array(segs + 1);

  positions[0] = 0; positions[1] = 0.048; positions[2] = 0;
  for (let i = 0; i <= segs; i++) {
    const a = -halfRad + (i / segs) * (halfRad * 2);
    baseSin[i] = Math.sin(a);
    baseCos[i] = Math.cos(a);
    rayDist[i] = range;
    const pIdx = (i + 1) * 3;
    positions[pIdx] = baseSin[i] * range;
    positions[pIdx + 1] = 0.048;
    positions[pIdx + 2] = baseCos[i] * range;
    if (i > 0) indices.push(0, i + 1, i);

    const eIdx = i * 6;
    const innerR = Math.max(0.4, range - 0.14);
    edgePositions[eIdx] = baseSin[i] * innerR;
    edgePositions[eIdx + 1] = 0.062;
    edgePositions[eIdx + 2] = baseCos[i] * innerR;
    edgePositions[eIdx + 3] = baseSin[i] * range;
    edgePositions[eIdx + 4] = 0.062;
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
  mat.alpha = 0.16;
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
  edgeMat.alpha = 0.52;
  edgeMat.disableLighting = true;
  edgeMat.disableDepthWrite = true;
  edgeMat.backFaceCulling = false;
  edgeMesh.material = edgeMat;
  edgeMesh.isPickable = false;
  edgeMesh.parent = mesh;

  // Dynamic ray-clipping update so guard vision cones NEVER bleed through walls or the core!
  function clipToObstacles(gx, gz, yaw, coverBoxes, colliders, coreR = 4.64, outerR = 25.0) {
    const posAttr = mesh._obj?.geometry?.attributes?.position;
    const edgeAttr = edgeMesh._obj?.geometry?.attributes?.position;
    if (!posAttr || !edgeAttr) return;
    const pArr = posAttr.array;
    const eArr = edgeAttr.array;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);

    for (let i = 0; i <= segs; i++) {
      // Transform local ray direction (sin a, cos a) to world space
      const lx = baseSin[i];
      const lz = baseCos[i];
      const dx = lx * cosY + lz * sinY;
      const dz = -lx * sinY + lz * cosY;
      let tBest = range;

      // 1) Central circular elevator core occlusion
      const qa = dx * dx + dz * dz;
      const qb = 2 * (gx * dx + gz * dz);
      const qcCore = gx * gx + gz * gz - coreR * coreR;
      const discCore = qb * qb - 4 * qa * qcCore;
      if (discCore > 0) {
        const t1 = (-qb - Math.sqrt(discCore)) / (2 * qa);
        if (t1 > 0.05 && t1 < tBest) tBest = t1;
      }

      // 2) Outer circular glass wall boundary
      const qcOut = gx * gx + gz * gz - outerR * outerR;
      const discOut = qb * qb - 4 * qa * qcOut;
      if (discOut > 0) {
        const tOut = (-qb + Math.sqrt(discOut)) / (2 * qa);
        if (tOut > 0.05 && tOut < tBest) tBest = tOut;
      }

      // 3) Tall wall / rack / cover box AABBs (skip low tables so vision passes over them)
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

      // Write clipped vertex into local coordinates (note adapter LH->RH flips Z internally via _worldGroup; local X/Z stay Babylon-space)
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
