// Yashraj's Real Animated PBR Among Us Crewmate GLB (`among_us_perfect.glb`) + Procedural Fallback
// Instances the real rigged GLB (6 skeletal clips: Idle, Walk, Run, Jump, Sit, Victory) across
// Ananya (Yellow/Gold), Arjun (Cyan), Priya (Crimson), Rohan (Green) & 2 Security Guards (Charcoal/Red)!

import { attachFresnelRim, enableSubsurfaceScattering, bvLoadAssetContainerAsync } from "../pbrSynth.js";

const B = window.BABYLON;

let _auContainerPromise = null;
const _pendingAttach = [];
const _pendingRecolors = [];
let _auContainer = null;
let _auScale = 8.35;
let _auOffset = { x: 0, y: 0, z: 0 };

/** Wait until every mounted crewmate & guard recolored suit atlas finishes generating. */
export async function waitForCharacterRecolors() {
  while (_pendingRecolors.length > 0) {
    const batch = _pendingRecolors.splice(0, _pendingRecolors.length);
    await Promise.allSettled(batch);
  }
}

/** Call once during boot to parallel-load Yashraj's among_us_perfect.glb for all characters! */
export function loadAmongUsGLBTemplate(scene, shadowGen = null) {
  if (_auContainerPromise) return _auContainerPromise;
  _auContainerPromise = bvLoadAssetContainerAsync(B, "assets/models/", "among_us_perfect.glb", scene)
    .then((container) => {
      _auContainer = container;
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
 *  preserving the crisp white toilet-paper hat, sky-blue reflective visor & seams! */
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

  // Color-coded base ring + guard peaked security cap (makes teammates & guards unmistakable even on GLB!)
  const ringMat = makeMat(scene, `${name}_ringM`, isGuard ? "#EF4444" : trimHex, 0.25, 0.2, isGuard ? "#EF4444" : trimHex, 0.9);
  const footRing = B.MeshBuilder.CreateTorus(`${name}_idRing`, { diameter: 0.98, thickness: 0.045, tessellation: 24 }, scene);
  footRing.position.y = 0.04; footRing.material = ringMat; footRing.parent = root;

  if (isGuard) {
    const cap = B.MeshBuilder.CreateCylinder(`${name}_gCap`, { diameterTop: 0.62, diameterBottom: 0.56, height: 0.14, tessellation: 16 }, scene);
    cap.position.set(0, 1.66, -0.02); cap.material = darkMat; cap.parent = leanPivot;
    const brim = B.MeshBuilder.CreateBox(`${name}_gBrim`, { width: 0.42, height: 0.035, depth: 0.24 }, scene);
    brim.position.set(0, 1.60, 0.24); brim.material = darkMat; brim.parent = leanPivot;
    const badge = B.MeshBuilder.CreateBox(`${name}_gBdg`, { width: 0.11, height: 0.10, depth: 0.03 }, scene);
    badge.position.set(0, 1.68, 0.28); badge.material = makeMat(scene, `${name}_gold`, "#FFD400", 0.22, 0.88); badge.parent = leanPivot;
  }

  let glbAnims = null;
  let glbWeights = {};
  let phase = Math.random() * 6.28;
  let smoothSpeed = 0;

  const attachGLB = (container, sg) => {
    const inst = container.instantiateModelsToScene((n) => `${n}_${name}`, false, { doNotInstantiate: true });
    const holder = new B.TransformNode(`${name}_auHolder`, scene);
    holder.parent = leanPivot;
    // Per Yashraj's verified orientation in babylonGame.js:1584, visor faces +Z when rotated PI!
    holder.rotation.y = Math.PI;
    holder.scaling.setAll(_auScale);
    holder.position.set(0, _auOffset.y, 0);

    const clonedMats = new Set();
    const tint = B.Color3.FromHexString(isGuard ? "#334155" : coatHex);

    inst.rootNodes.forEach((rn) => {
      rn.parent = holder;
      rn.getChildMeshes(false).forEach((m) => {
        if (m.getTotalVertices && m.getTotalVertices() > 0) {
          m.alwaysSelectAsActiveMesh = true;
          m.isPickable = false;
          m.receiveShadows = true;
          if (sg) sg.addShadowCaster(m, true);
          if (m.material && !clonedMats.has(m.material)) {
            const mCopy = m.material.clone(`${m.material.name}_${name}`);
            clonedMats.add(mCopy);
            mCopy.backFaceCulling = true;
            // Preserve Yashraj's original 1K UV atlas while selectively recoloring ONLY the red suit pixels!
            if (mCopy.albedoTexture) {
              const origTex = mCopy.albedoTexture;
              const targetHex = isGuard ? "#1E293B" : coatHex;
              const recolorP = getRecoloredCrewTexture(scene, origTex, targetHex, isGuard).then((newTex) => {
                if (newTex) {
                  mCopy.albedoTexture = newTex;
                  mCopy.albedoColor = new B.Color3(1, 1, 1);
                  mCopy.emissiveTexture = newTex;
                  mCopy.emissiveColor = new B.Color3(0.06, 0.06, 0.06);
                }
              });
              _pendingRecolors.push(recolorP);
            }
            if (mCopy.clearCoat) { mCopy.clearCoat.isEnabled = true; mCopy.clearCoat.intensity = 0.20; mCopy.clearCoat.roughness = 0.36; }
            attachFresnelRim(mCopy, isGuard ? "#F43F5E" : coatHex, 3.8, isGuard ? 0.22 : 0.14);
            m.material = mCopy;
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

    fallback.setEnabled(false);
  };

  if (_auContainer) attachGLB(_auContainer, shadowGen);
  else _pendingAttach.push(attachGLB);

  function animate(dt, mode = "idle", moveSpeed = 0) {
    smoothSpeed += (moveSpeed - smoothSpeed) * Math.min(1, dt * 11);
    phase += dt * (smoothSpeed > 0.25 ? 11.5 : 3.2);

    // Weighted skeletal cross-fade on Yashraj's real among_us_perfect.glb clips!
    if (glbAnims) {
      const desired = mode === "run" || mode === "chase" ? "run"
        : mode === "walk" || mode === "crouch" ? "walk"
        : mode === "jump" || mode === "rappel" ? "jump"
        : mode === "interact" ? "victory"
        : mode === "sit" ? "sit"
        : "idle";
      const targetClip = glbAnims[desired] ? desired : (glbAnims.idle ? "idle" : Object.keys(glbAnims)[0]);
      const blend = 1 - Math.exp(-12 * dt);
      for (const nameKey of Object.keys(glbAnims)) {
        const g = glbAnims[nameKey];
        const tw = nameKey === targetClip ? 1.0 : 0.0;
        const nw = (glbWeights[nameKey] ?? 0) + (tw - (glbWeights[nameKey] ?? 0)) * blend;
        glbWeights[nameKey] = nw < 0.005 ? 0 : nw > 0.995 ? 1 : nw;
        g.setWeightForAllAnimatables(glbWeights[nameKey]);
        if (nameKey === "walk") g.speedRatio = Math.max(0.85, Math.min(1.6, smoothSpeed / 4.2));
        else if (nameKey === "run") g.speedRatio = Math.max(0.95, Math.min(1.5, smoothSpeed / 6.8));
        else g.speedRatio = 1.0;
      }
    } else {
      // Procedural bean fallback animation before GLB finishes
      const s = Math.sin(phase);
      const amp = smoothSpeed > 0.25 ? (mode === "run" || mode === "chase" ? 0.65 : 0.45) : 0;
      legL.rotation.x = s * amp;
      legR.rotation.x = -s * amp;
    }

    // Secondary polish + rappel/confrontation bounce
    let pitch = 0, roll = 0, dy = 0, sy = 1.0;
    if (mode === "rappel") { pitch = -0.22; dy = 0.04; sy = 1.04; }
    else if (mode === "interact") { pitch = 0.14; dy = Math.abs(Math.sin(phase * 2.5)) * 0.04; }
    else if (mode === "fight_guard") {
      const l = Math.sin(phase * 6.0);
      pitch = 0.22 + l * 0.18; roll = Math.cos(phase * 5.0) * 0.24; dy = Math.abs(l) * 0.16;
    } else if (mode === "fight_player") {
      const w = Math.sin(phase * 6.5);
      pitch = -0.18 + w * 0.22; roll = w * 0.28; dy = Math.abs(w) * 0.14;
    } else if (mode === "crouch") { sy = 0.80; dy = -0.05; }
    else if (mode === "run" || mode === "chase") { pitch = 0.09; roll = Math.sin(phase) * 0.035; }
    else if (mode === "walk") { pitch = 0.035; roll = Math.sin(phase) * 0.022; }
    else if (mode === "jump") { sy = 1.07; pitch = -0.05; }
    else { dy = Math.sin(phase * 0.7) * 0.015; }

    const k = 1 - Math.exp(-14 * dt);
    leanPivot.rotation.x += (pitch - leanPivot.rotation.x) * k;
    leanPivot.rotation.z += (roll - leanPivot.rotation.z) * k;
    leanPivot.position.y += (dy - leanPivot.position.y) * k;
    const sxz = 1.0 / Math.sqrt(sy);
    leanPivot.scaling.set(
      leanPivot.scaling.x + (sxz - leanPivot.scaling.x) * k,
      leanPivot.scaling.y + (sy - leanPivot.scaling.y) * k,
      leanPivot.scaling.z + (sxz - leanPivot.scaling.z) * k
    );
  }

  return { root, hips: leanPivot, torsoPivot: leanPivot, headPivot: leanPivot, animate };
}

export function createGuardVisionCone(scene, parent, range = 12, fovDeg = 58) {
  const halfRad = (fovDeg * Math.PI) / 360;
  const segs = 16;
  const positions = [0, 0.05, 0];
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const a = -halfRad + (i / segs) * (halfRad * 2);
    positions.push(Math.sin(a) * range, 0.05, Math.cos(a) * range);
    if (i > 0) indices.push(0, i + 1, i);
  }
  const mesh = new B.Mesh("guardCone", scene);
  const vd = new B.VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = new Array(positions.length).fill(0).map((_, idx) => (idx % 3 === 1 ? 1 : 0));
  vd.applyToMesh(mesh);

  const mat = new B.StandardMaterial("guardConeMat_" + Math.random(), scene);
  mat.diffuseColor = B.Color3.FromHexString("#FFD400");
  mat.emissiveColor = B.Color3.FromHexString("#F59E0B");
  mat.alpha = 0.22;
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.parent = parent;
  return { mesh, mat };
}
