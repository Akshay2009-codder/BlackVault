// High-Craft Architectural Office Interiors, Batching/Instancing Helpers & GLB Prop Instancer
// BlackVault Corporate Data Heist — lean draw calls via mergeBucketByMaterial + thinInstanceSetBuffer,
// cached textures/materials (zero duplicate DynamicTextures!), fluted elevator core centerpiece,
// recessed linear LED troffers, double-sided crisp 1024px signage, walnut+brass+glass partitions,
// velvet stanchions, security portal arch, biometric laser bollards, real hemisphere cloche,
// gaming_setup_opt.glb & animated indoor_plant.glb mounted from /assets/models/ at flush y=0.10m!

import { CORE_R, FLOOR_H } from "./constants.js";
import { bvLoadAssetContainerAsync } from "../pbrSynth.js";

const B = window.BABYLON;

// Module-level caches (zero redundant DynamicTextures / StandardMaterials across rooms & floors!)
const _glowMatCache = new WeakMap();
function _getCache(scene) {
  let c = _glowMatCache.get(scene);
  if (!c) { c = new Map(); _glowMatCache.set(scene, c); }
  return c;
}

/** Batches static meshes sharing the same material into 1 draw call (huge Intel UHD 620 FPS win!). */
export function mergeBucketByMaterial(meshes, parent = null) {
  if (!meshes || meshes.length === 0) return [];
  const buckets = new Map();
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i];
    if (!m || !m.material || m._disposed || m.hasThinInstances) continue;
    m.computeWorldMatrix?.(true);
    const id = m.material.uniqueId ?? m.material.name ?? i;
    if (!buckets.has(id)) buckets.set(id, []);
    buckets.get(id).push(m);
  }
  const out = [];
  buckets.forEach((list) => {
    const mat = list[0].material;
    const rx = list.some((x) => !!x.receiveShadows);
    if (list.length === 1) {
      if (parent && list[0].parent !== parent) list[0].parent = parent;
      list[0].isPickable = false;
      out.push(list[0]);
      return;
    }
    const merged = B.Mesh.MergeMeshes(list, true, true, undefined, false, false, parent);
    if (merged) {
      merged.material = mat;
      merged.receiveShadows = rx;
      merged.isPickable = false;
      if (parent) merged.parent = parent;
      out.push(merged);
    } else {
      list.forEach((x) => {
        if (parent && x.parent !== parent) x.parent = parent;
        x.isPickable = false;
        out.push(x);
      });
    }
  });
  return out;
}

export function makeAccentGlowMat(scene, name, hex, power = 1.05) {
  const cache = _getCache(scene);
  const key = `acc_${hex}_${Math.round(power * 100)}`;
  if (cache.has(key)) return cache.get(key);
  const m = new B.PBRMaterial(name, scene);
  m.albedoColor = B.Color3.FromHexString(hex);
  m.emissiveColor = B.Color3.FromHexString(hex).scale(power);
  m.roughness = 0.22;
  m.metallic = 0.14;
  cache.set(key, m);
  return m;
}

export function makeFloorGlowMat(scene, hex, alpha = 0.08) {
  const effAlpha = Math.min(0.11, alpha * 0.36);
  const cache = _getCache(scene);
  const key = `fGlow_${hex}_${Math.round(effAlpha * 1000)}`;
  if (cache.has(key)) return cache.get(key);
  const tex = new B.DynamicTexture(key, { width: 128, height: 128 }, scene, true);
  const ctx = tex.getContext();
  const c = B.Color3.FromHexString(hex);
  const r = Math.round(c.r * 255), g = Math.round(c.g * 255), b = Math.round(c.b * 255);
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, `rgba(${r},${g},${b},${effAlpha})`);
  grad.addColorStop(0.45, `rgba(${r},${g},${b},${effAlpha * 0.30})`);
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  tex.hasAlpha = true;
  tex.update();
  const mat = new B.StandardMaterial(`${key}_m`, scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.opacityTexture = tex;
  mat.emissiveColor = c.scale(0.32);
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  mat.alphaMode = B.Constants.ALPHA_ADD;
  mat.zOffset = -2;
  cache.set(key, mat);
  return mat;
}

export function addFloorGlowPool(scene, parent, glowMat, x, z, size = 4.6) {
  const p = B.MeshBuilder.CreatePlane("raPool", { size }, scene);
  p.rotation.x = Math.PI / 2;
  p.position.set(x, 0.106, z);
  p.material = glowMat;
  p.isPickable = false;
  p.parent = parent;
  return p;
}

/** Instancing helper: batches N identical transforms into 1 GPU InstancedMesh draw call! */
export function addThinInstances(scene, name, templateMesh, mat, items, parent, receiveShadows = false) {
  if (!items || items.length === 0) {
    templateMesh?.dispose?.();
    return null;
  }
  const buf = new Float32Array(items.length * 16);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const sx = it.sx ?? it.s ?? 1;
    const sy = it.sy ?? it.s ?? 1;
    const sz = it.sz ?? it.s ?? 1;
    const rx = it.rx ?? 0;
    const ry = it.ry ?? 0;
    const rz = it.rz ?? 0;
    const q = B.Quaternion.RotationYawPitchRoll(ry, rx, rz);
    const m = B.Matrix.Compose(new B.Vector3(sx, sy, sz), q, new B.Vector3(it.x ?? 0, it.y ?? 0, it.z ?? 0));
    m.copyToArray(buf, i * 16);
  }
  templateMesh.name = name;
  templateMesh.material = mat;
  templateMesh.isPickable = false;
  templateMesh.receiveShadows = receiveShadows;
  templateMesh.parent = parent;
  templateMesh.thinInstanceSetBuffer("matrix", buf, 16);
  return templateMesh;
}

/** Crisp 1024×192 room/overhead sign material (cached by label+accent!). */
export function makeRoomSignMat(scene, label, accentHex) {
  const cache = _getCache(scene);
  const key = `rSign_${label}_${accentHex}`;
  if (cache.has(key)) return cache.get(key);
  const tex = new B.DynamicTexture(key, { width: 1024, height: 192 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#0E1117";
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 1024, 10);
  ctx.fillRect(0, 182, 1024, 10);
  ctx.fillRect(0, 10, 14, 172);
  ctx.fillRect(1010, 10, 14, 172);
  ctx.fillStyle = "#F2EDE4";
  ctx.font = "800 58px 'Archivo', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label.toUpperCase(), 512, 98, 940);
  tex.anisotropicFilteringLevel = 8;
  tex.update();
  const mat = new B.StandardMaterial(`${key}_mat`, scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.emissiveColor = new B.Color3(0.92, 0.92, 0.92);
  mat.disableLighting = true;
  mat.backFaceCulling = true; // Double-sided uses two properly oriented planes — never mirrored!
  cache.set(key, mat);
  return mat;
}

/** Double-sided crisp signage box (zero mirrored backwards text from either side!). */
export function buildDoubleSidedSign(scene, parent, mats, x, y, z, width, height, depth, rotY, label, accentHex, customMat = null) {
  const frame = B.MeshBuilder.CreateBox("dsSignFrame", { width: width + 0.16, height: height + 0.12, depth }, scene);
  frame.position.set(x, y, z);
  frame.rotation.y = rotY;
  frame.material = mats.obsidian;
  frame.isPickable = false;
  frame.parent = parent;

  const sMat = customMat || makeRoomSignMat(scene, label, accentHex);
  const nx = Math.sin(rotY) * (depth * 0.5 + 0.016);
  const nz = Math.cos(rotY) * (depth * 0.5 + 0.016);

  // Flip UV horizontally only when worldGroup.scale.z = -1 mirrors plane chirality
  const front = B.MeshBuilder.CreatePlane("dsSignF", { width, height }, scene);
  front.position.set(x + nx, y, z + nz);
  front.rotation.y = rotY;
  front.scaling.x = -1;
  front.material = sMat;
  front.isPickable = false;
  front.parent = parent;

  const back = B.MeshBuilder.CreatePlane("dsSignB", { width, height }, scene);
  back.position.set(x - nx, y, z - nz);
  back.rotation.y = rotY + Math.PI;
  back.scaling.x = -1;
  back.material = sMat;
  back.isPickable = false;
  back.parent = parent;
  return { frame, front, back };
}

/** Crisp atrium floor-identity signage plaque mounted neatly on the central service core. */
export function buildCoreSignPlaque(scene, parent, mats, code, title, accentHex) {
  const cache = _getCache(scene);
  const key = `coreSign_${code}_${title}_${accentHex}`;
  let mat = cache.get(key);
  if (!mat) {
    const tex = new B.DynamicTexture(key, { width: 1024, height: 288 }, scene, true);
    const ctx = tex.getContext();
    ctx.fillStyle = "#0F131A";
    ctx.fillRect(0, 0, 1024, 288);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 22, 288);
    ctx.fillRect(0, 272, 1024, 16);
    ctx.fillStyle = accentHex;
    ctx.font = "800 50px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(`FLOOR ${code}`, 62, 102);
    ctx.fillStyle = "#F2EDE4";
    ctx.font = "900 72px 'Archivo', sans-serif";
    ctx.fillText(title.toUpperCase(), 62, 206, 910);
    tex.anisotropicFilteringLevel = 8;
    tex.update();
    mat = new B.StandardMaterial(`${key}_m`, scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.emissiveColor = new B.Color3(0.92, 0.92, 0.92);
    mat.disableLighting = true;
    mat.backFaceCulling = true;
    cache.set(key, mat);
  }

  // Mount South (-Z), West (-X) and East (+X) plaques cleanly outside fluted core fins facing OUTWARD!
  const rOff = CORE_R + 0.30;
  const mounts = [
    { x: 0, z: -rOff, ry: Math.PI },
    { x: -rOff, z: 0, ry: -Math.PI / 2 },
    { x: rOff, z: 0, ry: Math.PI / 2 },
  ];
  mounts.forEach((m, i) => {
    const back = B.MeshBuilder.CreateBox(`corePlaqueB_${code}_${i}`, { width: 3.18, height: 0.98, depth: 0.14 }, scene);
    back.position.set(m.x, 3.25, m.z);
    back.rotation.y = m.ry;
    back.material = mats.obsidian;
    back.isPickable = false;
    back.parent = parent;
    const ox = Math.sin(m.ry) * 0.088;
    const oz = Math.cos(m.ry) * 0.088;
    const face = B.MeshBuilder.CreatePlane(`corePlaqueF_${code}_${i}`, { width: 3.04, height: 0.86 }, scene);
    face.position.set(m.x + ox, 3.25, m.z + oz);
    face.rotation.y = m.ry;
    face.material = mat;
    face.isPickable = false;
    face.parent = parent;
  });
}

/** Hero architectural cladding around the pitch-black central elevator cylinder (turns it into a showpiece!). */
export function buildHeroCoreCladding(scene, parent, mats, fObj, accentHex, wallMat = null) {
  const finItems = [];
  const sconceItems = [];
  const sconceGlowItems = [];
  const fluteCount = 28;
  for (let i = 0; i < fluteCount; i++) {
    const a = (i / fluteCount) * Math.PI * 2;
    const fx = Math.sin(a) * (CORE_R + 0.08);
    const fz = Math.cos(a) * (CORE_R + 0.08);
    // Keep wide South elevator lobby doorway (z > 0, |x| < 2.65) unobstructed!
    if (fz > CORE_R * 0.65 && Math.abs(fx) < 2.65) continue;
    finItems.push({ x: fx, y: FLOOR_H * 0.5, z: fz, ry: a, sx: 0.16, sy: FLOOR_H - 0.36, sz: 0.22 });
    if (i % 4 === 2 && !(fz > 2.2 && Math.abs(fx) < 3.4)) {
      const sx = Math.sin(a) * (CORE_R + 0.20);
      const sz = Math.cos(a) * (CORE_R + 0.20);
      sconceItems.push({ x: sx, y: 2.35, z: sz, ry: a, sx: 0.22, sy: 0.62, sz: 0.12 });
      sconceGlowItems.push({ x: sx + Math.sin(a) * 0.06, y: 2.35, z: sz + Math.cos(a) * 0.06, ry: a, sx: 0.12, sy: 0.46, sz: 0.04 });
    }
  }
  const ribMat = wallMat || mats.steel;
  addThinInstances(scene, `coreFlutes_${fObj.id}`, B.MeshBuilder.CreateBox("cfTpl", { size: 1 }, scene), ribMat, finItems, parent, true);
  addThinInstances(scene, `coreSconces_${fObj.id}`, B.MeshBuilder.CreateBox("csTpl", { size: 1 }, scene), mats.gold, sconceItems, parent, false);
  addThinInstances(scene, `coreSconceGlow_${fObj.id}`, B.MeshBuilder.CreateBox("csgTpl", { size: 1 }, scene), makeAccentGlowMat(scene, `csg_${accentHex}`, accentHex, 0.95), sconceGlowItems, parent, false);

  // Chamfered architectural base plinth open at the North elevator doorway (flush threshold!)
  const pArc = 0.85;
  const plinth = B.MeshBuilder.CreateCylinder(`corePlinth_${fObj.id}`, { diameter: (CORE_R + 0.14) * 2, height: 0.12, tessellation: 48, arc: pArc, openEnded: true, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
  plinth.position.y = 0.16; plinth.rotation.y = (1 - pArc) * Math.PI; plinth.material = mats.obsidian; plinth.receiveShadows = true; plinth.isPickable = false; plinth.parent = parent;
  const baseGlow = B.MeshBuilder.CreateTorus(`coreBaseGlow_${fObj.id}`, { diameter: (CORE_R + 0.16) * 2, thickness: 0.040, tessellation: 44 }, scene);
  baseGlow.position.y = 0.116; baseGlow.material = makeAccentGlowMat(scene, `cbg_${accentHex}`, accentHex, 0.90); baseGlow.isPickable = false; baseGlow.parent = parent;
  const crown = B.MeshBuilder.CreateTorus(`coreCrown_${fObj.id}`, { diameter: (CORE_R + 0.24) * 2, thickness: 0.10, tessellation: 44 }, scene);
  crown.position.y = FLOOR_H - 0.40; crown.material = mats.gold; crown.isPickable = false; crown.parent = parent;
}

/** Recessed linear LED troffers, acoustic ceiling slat baffles, HVAC diffusers & perimeter mullions visible from INSIDE! */
export function buildArchitecturalCeilingAndMullions(scene, parent, mats, glowMat, trimMat = null, floorId = 0) {
  const ceil = B.MeshBuilder.CreateCylinder(`ceilSlab_${floorId}`, { diameter: 50.6, height: 0.14, tessellation: 56 }, scene);
  ceil.position.y = FLOOR_H - 0.18; ceil.material = mats.ceiling; ceil.isPickable = false; ceil.parent = parent;

  // Sleek brass halo ring + thin recessed architectural LED cove (replaces chunky bare pink torus!)
  const brassRing = B.MeshBuilder.CreateTorus(`ceilBrassRing_${floorId}`, { diameter: 15.6, thickness: 0.14, tessellation: 56 }, scene);
  brassRing.position.y = FLOOR_H - 0.28; brassRing.material = trimMat || mats.gold; brassRing.isPickable = false; brassRing.parent = parent;
  const coveRing = B.MeshBuilder.CreateTorus(`ceilLedRing_${floorId}`, { diameter: 27.6, thickness: 0.075, tessellation: 56 }, scene);
  coveRing.position.y = FLOOR_H - 0.28; coveRing.material = glowMat; coveRing.isPickable = false; coveRing.parent = parent;

  // Instanced radial acoustic timber/metal soffit baffles + recessed linear warm-white LED troffers!
  const baffles = [];
  const troffers = [];
  const trofferFrames = [];
  const hvacGrilles = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    baffles.push({ x: Math.cos(a) * 19.0, y: FLOOR_H - 0.30, z: Math.sin(a) * 19.0, ry: -a, sx: 6.2, sy: 0.14, sz: 0.18 });
    if (i % 2 === 0) {
      const rx = Math.cos(a) * 11.4, rz = Math.sin(a) * 11.4;
      trofferFrames.push({ x: rx, y: FLOOR_H - 0.26, z: rz, ry: -a, sx: 3.1, sy: 0.06, sz: 0.36 });
      troffers.push({ x: rx, y: FLOOR_H - 0.295, z: rz, ry: -a, sx: 2.9, sy: 0.02, sz: 0.22 });
    } else {
      hvacGrilles.push({ x: Math.cos(a) * 15.8, y: FLOOR_H - 0.26, z: Math.sin(a) * 15.8, ry: -a, sx: 1.15, sy: 0.05, sz: 0.72 });
    }
  }
  addThinInstances(scene, `ceilBaffles_${floorId}`, B.MeshBuilder.CreateBox("cbTpl", { size: 1 }, scene), trimMat || mats.walnut, baffles, parent, false);
  addThinInstances(scene, `ceilTrofFrames_${floorId}`, B.MeshBuilder.CreateBox("ctfTpl", { size: 1 }, scene), mats.obsidian, trofferFrames, parent, false);
  addThinInstances(scene, `ceilTroffers_${floorId}`, B.MeshBuilder.CreateBox("ctTpl", { size: 1 }, scene), mats.whiteGlow, troffers, parent, false);
  addThinInstances(scene, `ceilHVAC_${floorId}`, B.MeshBuilder.CreateBox("chvTpl", { size: 1 }, scene), mats.steel, hvacGrilles, parent, false);

  // Subtle recessed perimeter floor baseboard ring & interior-facing window mullion columns (R=24.88m!)
  const baseCurb = B.MeshBuilder.CreateTorus(`floorBaseCurb_${floorId}`, { diameter: 49.8, thickness: 0.18, tessellation: 60 }, scene);
  baseCurb.position.y = 0.15; baseCurb.material = mats.obsidian; baseCurb.isPickable = false; baseCurb.parent = parent;
  const intMullions = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const mx = Math.cos(a) * 24.92, mz = Math.sin(a) * 24.92;
    if (floorId === 0 && mz < -21.5 && Math.abs(mx) < 5.6) continue; // Keep South F0 exit clear!
    intMullions.push({ x: mx, y: FLOOR_H * 0.5, z: mz, ry: -a + Math.PI * 0.5, sx: 0.22, sy: FLOOR_H - 0.12, sz: 0.30 });
  }
  addThinInstances(scene, `intMullions_${floorId}`, B.MeshBuilder.CreateBox("imTpl", { size: 1 }, scene), mats.obsidian, intMullions, parent, false);
}

function makeMenuBoardMat(scene) {
  const cache = _getCache(scene);
  if (cache.has("menuBoard")) return cache.get("menuBoard");
  const tex = new B.DynamicTexture("heistMenuBoard", { width: 1024, height: 512 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#10141C";
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = "#CFA55E";
  ctx.lineWidth = 8;
  ctx.strokeRect(16, 16, 992, 480);
  ctx.fillStyle = "#CFA55E";
  ctx.font = "800 48px 'Archivo', sans-serif";
  ctx.fillText("BREW BAR  ·  FLOOR 01", 64, 92);
  const items = [["ESPRESSO", "4.0"], ["FLAT WHITE", "5.5"], ["MATCHA LATTE", "6.0"], ["COLD BREW", "5.0"], ["POUR OVER", "6.5"], ["CORTADO", "4.5"]];
  items.forEach(([name, price], i) => {
    const x = i % 2 === 0 ? 64 : 544;
    const y = 208 + Math.floor(i / 2) * 100;
    ctx.fillStyle = "#E8E2D8";
    ctx.font = "600 34px 'JetBrains Mono', monospace";
    ctx.fillText(name, x, y);
    ctx.fillStyle = "#2DD4BF";
    ctx.fillText(price, x + 332, y);
  });
  tex.anisotropicFilteringLevel = 8;
  tex.update();
  const mat = new B.StandardMaterial("heistMenuMat", scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.emissiveColor = new B.Color3(0.85, 0.85, 0.85);
  mat.disableLighting = true;
  cache.set("menuBoard", mat);
  return mat;
}

function makeWhiteboardMat(scene, topic = "clean") {
  const cache = _getCache(scene);
  const key = `wb_${topic}`;
  if (cache.has(key)) return cache.get(key);
  const tex = new B.DynamicTexture(`wbTex_${topic}`, { width: 1024, height: 640 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#F5F2EB";
  ctx.fillRect(0, 0, 1024, 640);
  ctx.fillStyle = "#0F1218";
  ctx.fillRect(0, 0, 1024, 92);
  ctx.fillStyle = "#FFD400";
  ctx.font = "800 38px 'Archivo', sans-serif";
  const titles = {
    clean: "PIPELINE · DATA CLEANING RULES",
    gradient: "LAB 02 · GRADIENT DESCENT CURVE",
    kmeans: "LAB 03 · K-MEANS CLUSTERING",
    sec: "SOC · ANOMALY THRESHOLD LOG",
  };
  ctx.fillText(titles[topic] || titles.clean, 44, 60);

  if (topic === "gradient") {
    ctx.strokeStyle = "#0E0E0E"; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(108, 156); ctx.lineTo(108, 532); ctx.lineTo(932, 532); ctx.stroke();
    ctx.strokeStyle = "#0F766E"; ctx.lineWidth = 9;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const px = 136 + i * 19;
      const t = (i - 22) / 14;
      const py = 492 - t * t * 120;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = "#D97706";
    [[236, 368], [328, 438], [440, 480], [556, 492]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill();
    });
  } else if (topic === "kmeans") {
    [["#0F766E", 248, 304], ["#D97706", 620, 256], ["#2563EB", 748, 448]].forEach(([col, cx, cy]) => {
      ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.arc(cx, cy, 92, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = col;
      [[-36, -28], [32, -40], [16, 36], [-44, 24]].forEach(([ox, oy]) => {
        ctx.beginPath(); ctx.arc(cx + ox, cy + oy, 11, 0, Math.PI * 2); ctx.fill();
      });
    });
  } else if (topic === "sec") {
    ctx.fillStyle = "#E11D48";
    [80, 124, 108, 290, 96, 144, 336, 104, 88].forEach((h, i) => {
      ctx.fillRect(92 + i * 96, 520 - h, 56, h);
    });
    ctx.strokeStyle = "#0E0E0E"; ctx.lineWidth = 5; ctx.setLineDash([16, 12]);
    ctx.beginPath(); ctx.moveTo(60, 310); ctx.lineTo(960, 310); ctx.stroke();
  } else {
    ["1. Drop rows where record is None", "2. Impute negative salaries -> mean", "3. Trim spaces: name.strip()", "4. Scale features to [0, 1]"].forEach((l, i) => {
      ctx.fillStyle = "#1E293B";
      ctx.font = "600 36px 'JetBrains Mono', monospace";
      ctx.fillText(l, 76, 212 + i * 88);
    });
  }
  tex.anisotropicFilteringLevel = 8;
  tex.update();
  const mat = new B.StandardMaterial(`wbMat_${topic}`, scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.emissiveColor = new B.Color3(0.42, 0.42, 0.42);
  cache.set(key, mat);
  return mat;
}

/** Diegetic V-chevron floor wayfinding strip (2 thin-instanced boxes = 1 draw call!). */
export function buildWayfindingChevrons(scene, parent, mat, chevronPoints, y = 0.114, size = 0.72) {
  if (!chevronPoints || chevronPoints.length === 0) return [];
  const barItems = [];
  const armLen = size * 0.68;
  const barW = size * 0.14;
  const off = size * 0.22;
  for (let i = 0; i < chevronPoints.length; i++) {
    const p = chevronPoints[i];
    const yaw = p.yaw || 0;
    const sc = p.scale || 1;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    barItems.push({ x: p.x - c * off * sc, y, z: p.z + s * off * sc, ry: yaw + 0.74, sx: barW * sc, sy: 0.014, sz: armLen * sc });
    barItems.push({ x: p.x + c * off * sc, y, z: p.z - s * off * sc, ry: yaw - 0.74, sx: barW * sc, sy: 0.014, sz: armLen * sc });
  }
  const tpl = B.MeshBuilder.CreateBox("wayChevronBar", { width: 1, height: 1, depth: 1 }, scene);
  const inst = addThinInstances(scene, "wayChevronInst", tpl, mat, barItems, parent, false);
  return inst ? [inst] : [];
}

/** Overhead steel ladder cable tray linking server racks or corridors. */
export function buildOverheadCableTray(scene, parent, mats, x1, z1, x2, z2, y = 4.65, width = 0.72, accentMat = null) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (len < 0.4) return;
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const ang = Math.atan2(x2 - x1, z2 - z1);
  const g = new B.TransformNode("cableTray", scene);
  g.position.set(cx, y, cz);
  g.rotation.y = ang;
  g.parent = parent;

  const parts = [];
  [-width / 2, width / 2].forEach((ox) => {
    const rail = B.MeshBuilder.CreateBox("ctRail", { width: 0.06, height: 0.14, depth: len }, scene);
    rail.position.x = ox; rail.material = mats.steel; rail.parent = g; parts.push(rail);
  });
  const base = B.MeshBuilder.CreateBox("ctDeck", { width: width - 0.06, height: 0.04, depth: len }, scene);
  base.position.y = -0.05; base.material = mats.obsidian; base.parent = g; parts.push(base);
  const cab = B.MeshBuilder.CreateBox("ctCable", { width: width * 0.46, height: 0.09, depth: len - 0.1 }, scene);
  cab.position.y = 0.02; cab.material = mats.rubber; cab.parent = g; parts.push(cab);
  // Ceiling hanger rods so cable tray doesn't float in air!
  for (let s = -len * 0.36; s <= len * 0.38; s += Math.max(2.6, len * 0.36)) {
    const rod = B.MeshBuilder.CreateCylinder("ctRod", { diameter: 0.032, height: FLOOR_H - 0.25 - y, tessellation: 6 }, scene);
    rod.position.set(0, (FLOOR_H - 0.25 - y) * 0.5, s); rod.material = mats.steel; rod.parent = g; parts.push(rod);
  }
  mergeBucketByMaterial(parts, g);

  if (accentMat) {
    const strip = B.MeshBuilder.CreateBox("f4CableGlow", { width: 0.06, height: 0.022, depth: len - 0.2 }, scene);
    strip.position.y = -0.08; strip.material = accentMat; strip.isPickable = false; strip.parent = g;
  }
}

/** Decorative ceiling-mounted security camera housing with sweeping pivot, LED & faint volumetric scanner sweep! */
export function buildSecurityCameraHousing(scene, parent, mats, x, y, z, baseYaw = 0, phase = 0, addSweepCone = false) {
  const mount = B.MeshBuilder.CreateBox("secCamMount", { width: 0.18, height: 0.85, depth: 0.18 }, scene);
  mount.position.set(x, y + 0.44, z); mount.material = mats.obsidian; mount.isPickable = false; mount.parent = parent;

  const pivot = new B.TransformNode(`secCamHead_${phase.toFixed(1)}`, scene);
  pivot.position.set(x, y - 0.04, z);
  pivot.rotation.y = baseYaw;
  pivot.parent = parent;

  const body = B.MeshBuilder.CreateBox("secCamBody", { width: 0.22, height: 0.18, depth: 0.46 }, scene);
  body.position.set(0, -0.04, 0.14); body.rotation.x = 0.34; body.material = mats.charcoal; body.isPickable = false; body.parent = pivot;
  const visor = B.MeshBuilder.CreateBox("secCamVisor", { width: 0.25, height: 0.05, depth: 0.54 }, scene);
  visor.position.set(0, 0.05, 0.16); visor.rotation.x = 0.34; visor.material = mats.obsidian; visor.isPickable = false; visor.parent = pivot;
  const lens = B.MeshBuilder.CreateCylinder("secCamLens", { diameter: 0.12, height: 0.08, tessellation: 10 }, scene);
  lens.rotation.x = Math.PI / 2 + 0.34; lens.position.set(0, -0.10, 0.36); lens.material = mats.chrome; lens.isPickable = false; lens.parent = pivot;
  const led = B.MeshBuilder.CreateSphere("secCamLed", { diameter: 0.065, segments: 6 }, scene);
  led.position.set(0.08, 0.0, 0.38); led.material = mats.redGlow; led.isPickable = false; led.parent = pivot;

  if (addSweepCone) {
    const cache = _getCache(scene);
    let coneMat = cache.get("camSweepMat");
    if (!coneMat) {
      // Whisper-soft feathered vertical gradient beam (eliminates harsh diagonal red polygon!)
      const cTex = new B.DynamicTexture("secCamSweepTex", { width: 32, height: 128 }, scene, true);
      const cctx = cTex.getContext();
      const cg = cctx.createLinearGradient(0, 0, 0, 128);
      cg.addColorStop(0.0, "rgba(244,63,94,0.65)");
      cg.addColorStop(0.35, "rgba(244,63,94,0.28)");
      cg.addColorStop(0.78, "rgba(244,63,94,0.06)");
      cg.addColorStop(1.0, "rgba(244,63,94,0.0)");
      cctx.fillStyle = cg; cctx.fillRect(0, 0, 32, 128);
      cTex.hasAlpha = true; cTex.update();
      coneMat = new B.StandardMaterial("secCamSweepMat", scene);
      coneMat.diffuseTexture = cTex;
      coneMat.opacityTexture = cTex;
      coneMat.emissiveTexture = cTex;
      coneMat.emissiveColor = B.Color3.FromHexString("#F43F5E");
      coneMat.alpha = 0.06;
      coneMat.disableLighting = true;
      coneMat.disableDepthWrite = true;
      coneMat.backFaceCulling = false;
      coneMat.alphaMode = B.Constants.ALPHA_ADD;
      cache.set("camSweepMat", coneMat);
    }
    const cone = B.MeshBuilder.CreateCylinder("secCamCone", { diameterTop: 0.12, diameterBottom: 1.9, height: 4.8, tessellation: 14, openEnded: true }, scene);
    cone.rotation.x = Math.PI * 0.5 + 0.44;
    cone.position.set(0, -1.15, 2.35);
    cone.material = coneMat; cone.isPickable = false; cone.parent = pivot;
  }

  return { pivot, led, baseYaw, phase, sweepAmp: 0.56, sweepSpeed: 0.52 };
}

/** Translucent holographic telemetry ring cluster for AI Research Floor 03. */
export function buildHoloRingCluster(scene, parent, accentMat, trimMat, x, y, z, radius = 2.6) {
  const pivot = new B.TransformNode(`holoRing_${x}_${z}`, scene);
  pivot.position.set(x, y, z);
  pivot.parent = parent;
  const r1 = B.MeshBuilder.CreateTorus("holoRingA", { diameter: radius * 2, thickness: 0.036, tessellation: 40 }, scene);
  r1.material = accentMat; r1.isPickable = false; r1.parent = pivot;
  const r2 = B.MeshBuilder.CreateTorus("holoRingB", { diameter: radius * 1.48, thickness: 0.030, tessellation: 32 }, scene);
  r2.rotation.x = 0.42; r2.material = trimMat; r2.isPickable = false; r2.parent = pivot;
  const r3 = B.MeshBuilder.CreateTorus("holoRingC", { diameter: radius * 0.96, thickness: 0.022, tessellation: 28 }, scene);
  r3.rotation.z = -0.52; r3.material = accentMat; r3.isPickable = false; r3.parent = pivot;
  return pivot;
}

/** Compact woven architectural floor rug (flush at y=0.104m so wayfinding strips at 0.114m never bury!). */
export function buildAreaRug(scene, parent, name, x, z, w, d, rotY, baseHex, borderHex) {
  const tex = new B.DynamicTexture(`rugTex_${name}`, { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = borderHex; ctx.lineWidth = 10; ctx.strokeRect(14, 14, 228, 228);
  ctx.strokeStyle = "rgba(255,255,255,0.06)"; ctx.lineWidth = 2;
  for (let y = 30; y < 226; y += 10) { ctx.beginPath(); ctx.moveTo(26, y); ctx.lineTo(230, y); ctx.stroke(); }
  tex.anisotropicFilteringLevel = 4;
  tex.update();
  const mat = new B.StandardMaterial(`rugMat_${name}`, scene);
  mat.diffuseTexture = tex;
  mat.specularColor = new B.Color3(0.04, 0.04, 0.04);
  const rug = B.MeshBuilder.CreateBox(`rug_${name}`, { width: w, height: 0.008, depth: d }, scene);
  rug.position.set(x, 0.104, z);
  rug.rotation.y = rotY || 0;
  rug.material = mat;
  rug.receiveShadows = true;
  rug.isPickable = false;
  rug.parent = parent;
  return rug;
}

/** Compact R&D drafting & engineering light-table bench (batched!). */
export function buildDraftingTable(scene, parent, mats, fObj, x, z, rotY = 0, accentMat = null) {
  const g = new B.TransformNode("draftTable", scene);
  g.position.set(x, 0.10, z);
  g.rotation.y = rotY;
  g.parent = parent;
  const parts = [];
  [-0.78, 0.78].forEach((lx) => {
    const leg = B.MeshBuilder.CreateBox("dtLeg", { width: 0.07, height: 0.88, depth: 0.62 }, scene);
    leg.position.set(lx, 0.44, 0); leg.material = mats.obsidian; leg.parent = g; parts.push(leg);
  });
  const top = B.MeshBuilder.CreateBox("dtTop", { width: 1.86, height: 0.07, depth: 0.92 }, scene);
  top.position.set(0, 0.88, 0); top.rotation.x = 0.22; top.material = mats.walnut; top.parent = g; parts.push(top);
  const sheet = B.MeshBuilder.CreateBox("dtSheet", { width: 1.38, height: 0.015, depth: 0.68 }, scene);
  sheet.position.set(-0.08, 0.925, 0); sheet.rotation.x = 0.22; sheet.material = mats.ceramic; sheet.parent = g; parts.push(sheet);
  const lampBar = B.MeshBuilder.CreateBox("dtLamp", { width: 0.92, height: 0.04, depth: 0.08 }, scene);
  lampBar.position.set(0, 1.28, -0.34); lampBar.material = accentMat || mats.tealGlow; lampBar.parent = g; parts.push(lampBar);
  [-0.42, 0.42].forEach((px) => {
    const post = B.MeshBuilder.CreateCylinder("dtPost", { diameter: 0.03, height: 0.42, tessellation: 6 }, scene);
    post.position.set(px, 1.07, -0.34); post.material = mats.chrome; post.parent = g; parts.push(post);
  });
  mergeBucketByMaterial(parts, g);
  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const ex = c * 0.96 + s * 0.48, ez = s * 0.96 + c * 0.48;
  const box = { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 1.15 };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/** Modern executive leather sofa + low travertine coffee table (batched!). */
export function buildLoungeSofaSet(scene, parent, mats, fObj, x, z, rotY = 0) {
  const g = new B.TransformNode("loungeSet", scene);
  g.position.set(x, 0.10, z);
  g.rotation.y = rotY;
  g.parent = parent;
  const parts = [];
  const base = B.MeshBuilder.CreateBox("lsBase", { width: 2.3, height: 0.20, depth: 0.88 }, scene);
  base.position.set(0, 0.14, 0); base.material = mats.walnut; base.parent = g; parts.push(base);
  const seat = B.MeshBuilder.CreateBox("lsSeat", { width: 2.16, height: 0.22, depth: 0.78 }, scene);
  seat.position.set(0, 0.34, 0.03); seat.material = mats.leather; seat.parent = g; parts.push(seat);
  const back = B.MeshBuilder.CreateBox("lsBack", { width: 2.24, height: 0.52, depth: 0.18 }, scene);
  back.position.set(0, 0.64, -0.34); back.material = mats.leather; back.parent = g; parts.push(back);
  [-1.08, 1.08].forEach((ax) => {
    const arm = B.MeshBuilder.CreateBox("lsArm", { width: 0.14, height: 0.44, depth: 0.86 }, scene);
    arm.position.set(ax, 0.44, 0); arm.material = mats.walnut; arm.parent = g; parts.push(arm);
  });
  const tbl = B.MeshBuilder.CreateBox("lsTbl", { width: 1.24, height: 0.07, depth: 0.64 }, scene);
  tbl.position.set(0, 0.36, 0.96); tbl.material = mats.ceramic; tbl.parent = g; parts.push(tbl);
  const tBase = B.MeshBuilder.CreateBox("lsTBase", { width: 0.78, height: 0.32, depth: 0.38 }, scene);
  tBase.position.set(0, 0.16, 0.96); tBase.material = mats.gold; tBase.parent = g; parts.push(tBase);
  mergeBucketByMaterial(parts, g);

  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const ex = c * 1.18 + s * 0.92, ez = s * 1.18 + c * 0.92;
  fObj.colliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 0.98 });
}

/** Real corporate room wall: matte plaster/wood lower wall + steel baseboard & sill + multi-bay framed glass + frosted privacy band + matte soffit! */
export function buildFramedPartition(scene, parent, mats, fObj, x1, z1, x2, z2, h = 3.4, signLabel = null, accentHex = "#D4A84F", baseMat = null) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (len < 0.25) return;
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const ang = Math.atan2(x2 - x1, z2 - z1);
  const g = new B.TransformNode("fpWall", scene);
  g.position.set(cx, 0.10, cz);
  g.rotation.y = ang;
  g.parent = parent;

  const solidParts = [];
  const wallFill = baseMat || mats.wallCream;
  const frameMetal = mats.steel || mats.obsidian;
  const sillY = 1.08;
  const capH = 0.36;
  const glassH = Math.max(0.4, h - sillY - capH - 0.10);
  const glassY = sillY + 0.05 + glassH * 0.5;

  // Matte recessed steel baseboard + solid plaster/architectural lower wall + crisp sill + matte soffit header
  const baseboard = B.MeshBuilder.CreateBox("rpSkirt", { width: 0.25, height: 0.11, depth: len + 0.02 }, scene);
  baseboard.position.y = 0.055; baseboard.material = frameMetal; baseboard.parent = g; solidParts.push(baseboard);
  const base = B.MeshBuilder.CreateBox("rpBase", { width: 0.22, height: sillY - 0.11, depth: len }, scene);
  base.position.y = 0.11 + (sillY - 0.11) * 0.5; base.material = wallFill; base.parent = g; solidParts.push(base);
  const sill = B.MeshBuilder.CreateBox("rpTrim", { width: 0.26, height: 0.05, depth: len + 0.03 }, scene);
  sill.position.y = sillY + 0.025; sill.material = mats.gold; sill.parent = g; solidParts.push(sill);
  const topChannel = B.MeshBuilder.CreateBox("rpTopCh", { width: 0.18, height: 0.05, depth: len + 0.02 }, scene);
  topChannel.position.y = h - capH - 0.025; topChannel.material = frameMetal; topChannel.parent = g; solidParts.push(topChannel);
  const cap = B.MeshBuilder.CreateBox("rpCap", { width: 0.24, height: capH, depth: len + 0.04 }, scene);
  cap.position.y = h - capH * 0.5; cap.material = wallFill; cap.parent = g; solidParts.push(cap);

  // Structural corner posts + slim steel mullions every ~1.8m so every bay clearly reads as framed glass
  [-len / 2, len / 2].forEach((oz) => {
    const post = B.MeshBuilder.CreateBox("rpPost", { width: 0.28, height: h - 0.02, depth: 0.15 }, scene);
    post.position.set(0, (h - 0.02) * 0.5, oz); post.material = frameMetal; post.parent = g; solidParts.push(post);
  });
  const bays = Math.max(1, Math.round(len / 1.8));
  for (let b = 1; b < bays; b++) {
    const mz = -len / 2 + (b / bays) * len;
    const mul = B.MeshBuilder.CreateBox("rpMul", { width: 0.09, height: glassH, depth: 0.055 }, scene);
    mul.position.set(0, glassY, mz); mul.material = frameMetal; mul.parent = g; solidParts.push(mul);
  }
  mergeBucketByMaterial(solidParts, g);

  // Real architectural tempered glass pane + frosted privacy modesty stripe!
  const glass = B.MeshBuilder.CreateBox("rpGl", { width: 0.04, height: glassH, depth: len - 0.10 }, scene);
  glass.position.y = glassY; glass.material = mats.intGlass; glass.isPickable = false; glass.parent = g;
  if (mats.frostedGlass && glassH > 0.7) {
    const band = B.MeshBuilder.CreateBox("rpFrost", { width: 0.048, height: 0.22, depth: len - 0.12 }, scene);
    band.position.y = sillY + 0.44; band.material = mats.frostedGlass; band.isPickable = false; band.parent = g;
  }

  if (signLabel) {
    buildDoubleSidedSign(scene, g, mats, 0, h - 0.02, 0, Math.min(3.2, len * 0.85), 0.56, 0.12, -Math.PI / 2, signLabel, accentHex);
  }

  const c = Math.abs(Math.cos(ang)), s = Math.abs(Math.sin(ang));
  const ex = Math.max(0.18, c * 0.16 + s * (len / 2));
  const ez = Math.max(0.18, s * 0.16 + c * (len / 2));
  const box = { minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, height: h };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/** Realistic ergonomic office / conference chair (batched to ~3 draw calls instead of 17!). */
export function buildErgonomicChair(scene, parent, mats, x, z, rotY = 0, cushionMat = null) {
  const g = new B.TransformNode("ergoChair", scene);
  g.position.set(x, 0.10, z);
  g.rotation.y = rotY;
  g.parent = parent;
  const seatM = cushionMat || mats.fabric;
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = B.MeshBuilder.CreateBox("chLeg", { width: 0.05, height: 0.04, depth: 0.34 }, scene);
    arm.position.set(Math.sin(a) * 0.16, 0.06, Math.cos(a) * 0.16);
    arm.rotation.y = a; arm.material = mats.chrome; arm.parent = g; parts.push(arm);
    const wh = B.MeshBuilder.CreateCylinder("chWh", { diameter: 0.06, height: 0.04, tessellation: 8 }, scene);
    wh.rotation.z = Math.PI / 2;
    wh.position.set(Math.sin(a) * 0.31, 0.03, Math.cos(a) * 0.31);
    wh.material = mats.obsidian; wh.parent = g; parts.push(wh);
  }
  const stem = B.MeshBuilder.CreateCylinder("chStem", { diameter: 0.07, height: 0.36, tessellation: 8 }, scene);
  stem.position.y = 0.24; stem.material = mats.obsidian; stem.parent = g; parts.push(stem);
  const seat = B.MeshBuilder.CreateBox("chSeat", { width: 0.56, height: 0.09, depth: 0.54 }, scene);
  seat.position.y = 0.44; seat.material = seatM; seat.parent = g; parts.push(seat);
  const back = B.MeshBuilder.CreateBox("chBack", { width: 0.52, height: 0.62, depth: 0.08 }, scene);
  back.position.set(0, 0.80, -0.24); back.rotation.x = -0.10; back.material = seatM; back.parent = g; parts.push(back);
  const headR = B.MeshBuilder.CreateBox("chHead", { width: 0.30, height: 0.14, depth: 0.07 }, scene);
  headR.position.set(0, 1.18, -0.27); headR.material = mats.leather; headR.parent = g; parts.push(headR);
  [-0.29, 0.29].forEach((sx) => {
    const post = B.MeshBuilder.CreateBox("chAP", { width: 0.04, height: 0.22, depth: 0.05 }, scene);
    post.position.set(sx, 0.54, -0.02); post.material = mats.chrome; post.parent = g; parts.push(post);
    const pad = B.MeshBuilder.CreateBox("chPad", { width: 0.07, height: 0.035, depth: 0.26 }, scene);
    pad.position.set(sx, 0.66, 0.04); pad.material = mats.obsidian; pad.parent = g; parts.push(pad);
  });
  mergeBucketByMaterial(parts, g);
}

/** Walnut bookcase filled with colored binders, books & ceramic accents (batched!). */
export function buildBookshelf(scene, parent, mats, fObj, x, z, rotY = 0) {
  const g = new B.TransformNode("bookshelf", scene);
  g.position.set(x, 0.10, z);
  g.rotation.y = rotY;
  g.parent = parent;
  const parts = [];
  const body = B.MeshBuilder.CreateBox("bsB", { width: 2.4, height: 2.25, depth: 0.44 }, scene);
  body.position.y = 1.125; body.material = mats.walnut; body.parent = g; parts.push(body);
  [0.50, 1.02, 1.54, 2.04].forEach((sy) => {
    const sh = B.MeshBuilder.CreateBox("bsS", { width: 2.28, height: 0.05, depth: 0.46 }, scene);
    sh.position.y = sy; sh.material = mats.obsidian; sh.parent = g; parts.push(sh);
  });
  const cols = [mats.steel, mats.gold, mats.ceramic, mats.fabric];
  for (let i = 0; i < 6; i++) {
    const b1 = B.MeshBuilder.CreateBox("bsBk", { width: 0.16, height: 0.34, depth: 0.26 }, scene);
    b1.position.set(-0.82 + i * 0.32, 1.22, -0.04); b1.material = cols[i % cols.length]; b1.parent = g; parts.push(b1);
    const b2 = B.MeshBuilder.CreateBox("bsBk2", { width: 0.15, height: 0.30, depth: 0.24 }, scene);
    b2.position.set(-0.74 + i * 0.28, 1.72, -0.04); b2.material = cols[(i + 2) % cols.length]; b2.parent = g; parts.push(b2);
  }
  mergeBucketByMaterial(parts, g);
  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const ex = c * 1.24 + s * 0.26, ez = s * 1.24 + c * 0.26;
  const box = { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 2.35 };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/** Smooth real hemisphere glass dome (fixes Three.js CreateSphere ignoring Babylon `slice: 0.55`!). */
function createHemisphereDome(scene, name, radius, segs = 14) {
  const pos = [];
  const uvs = [];
  const idx = [];
  const rings = 7;
  for (let r = 0; r <= rings; r++) {
    const phi = (r / rings) * (Math.PI * 0.5);
    const y = Math.sin(phi) * radius;
    const ringR = Math.cos(phi) * radius;
    for (let s = 0; s <= segs; s++) {
      const th = (s / segs) * Math.PI * 2;
      pos.push(Math.cos(th) * ringR, y, Math.sin(th) * ringR);
      uvs.push(s / segs, r / rings);
    }
  }
  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, d, b, a, c, d);
    }
  }
  const m = new B.Mesh(name, scene);
  const vd = new B.VertexData();
  vd.positions = pos; vd.uvs = uvs; vd.indices = idx;
  vd.normals = new Float32Array(pos.length);
  B.VertexData.ComputeNormals(pos, idx, vd.normals);
  vd.applyToMesh(m);
  return m;
}

/** Espresso Lounge Bar (walnut counter, ceramic top, chrome machine, menu board, real hemisphere cloche, corded pendants!). */
export function buildCoffeeLoungeBar(scene, parent, mats, fObj, x, z, rotY = 0) {
  const g = new B.TransformNode("coffeeBar", scene);
  g.position.set(x, 0.10, z);
  g.rotation.y = rotY;
  g.parent = parent;
  const parts = [];

  const cab = B.MeshBuilder.CreateBox("cbCab", { width: 1.0, height: 0.94, depth: 4.2 }, scene);
  cab.position.y = 0.47; cab.material = mats.walnut; cab.parent = g; parts.push(cab);
  const top = B.MeshBuilder.CreateBox("cbTop", { width: 1.18, height: 0.08, depth: 4.4 }, scene);
  top.position.y = 0.96; top.material = mats.ceramic; top.parent = g; parts.push(top);
  const mach = B.MeshBuilder.CreateBox("cbMach", { width: 0.52, height: 0.46, depth: 0.80 }, scene);
  mach.position.set(0.05, 1.22, -0.8); mach.material = mats.chrome; mach.parent = g; parts.push(mach);
  const back = B.MeshBuilder.CreateBox("cbBack", { width: 0.08, height: 2.5, depth: 4.2 }, scene);
  back.position.set(1.22, 2.15, 0); back.material = mats.obsidian; back.parent = g; parts.push(back);
  const shelf = B.MeshBuilder.CreateBox("cbSh", { width: 0.34, height: 0.06, depth: 3.1 }, scene);
  shelf.position.set(1.02, 1.94, 0); shelf.material = mats.walnut; shelf.parent = g; parts.push(shelf);
  // Mugs + corded pendant lamps hanging cleanly from the ceiling slab (zero floating bulbs!)
  [-1.0, -0.45, 0.1, 0.65, 1.15].forEach((mz) => {
    const mug = B.MeshBuilder.CreateCylinder("cbMug", { diameter: 0.11, height: 0.14, tessellation: 10 }, scene);
    mug.position.set(1.0, 2.04, mz); mug.material = mats.ceramic; mug.parent = g; parts.push(mug);
    const cordH = FLOOR_H - 0.36 - 2.94;
    const cord = B.MeshBuilder.CreateCylinder("cbCord", { diameter: 0.022, height: cordH, tessellation: 6 }, scene);
    cord.position.set(-0.15, 2.94 + cordH * 0.5, mz * 0.95); cord.material = mats.obsidian; cord.parent = g; parts.push(cord);
    const cap = B.MeshBuilder.CreateCylinder("cbCap", { diameterTop: 0.08, diameterBottom: 0.18, height: 0.10, tessellation: 10 }, scene);
    cap.position.set(-0.15, 2.94, mz * 0.95); cap.material = mats.gold; cap.parent = g; parts.push(cap);
    const bulb = B.MeshBuilder.CreateSphere("cbBulb", { diameter: 0.14, segments: 8 }, scene);
    bulb.position.set(-0.15, 2.86, mz * 0.95); bulb.material = mats.amberGlow; bulb.parent = g; parts.push(bulb);
  });
  const tray = B.MeshBuilder.CreateCylinder("clTray", { diameter: 0.42, height: 0.03, tessellation: 16 }, scene);
  tray.position.set(-0.1, 1.015, 1.1); tray.material = mats.gold; tray.parent = g; parts.push(tray);
  [-1.25, 0, 1.25].forEach((sz) => {
    const seat = B.MeshBuilder.CreateCylinder("stSeat", { diameter: 0.44, height: 0.07, tessellation: 14 }, scene);
    seat.position.set(-1.0, 0.70, sz); seat.material = mats.leather; seat.parent = g; parts.push(seat);
    const leg = B.MeshBuilder.CreateCylinder("stLeg", { diameter: 0.055, height: 0.68, tessellation: 8 }, scene);
    leg.position.set(-1.0, 0.34, sz); leg.material = mats.chrome; leg.parent = g; parts.push(leg);
  });
  mergeBucketByMaterial(parts, g);

  const menu = B.MeshBuilder.CreatePlane("cbMenu", { width: 2.7, height: 1.35 }, scene);
  menu.position.set(1.16, 2.86, 0); menu.rotation.y = Math.PI / 2;
  menu.material = makeMenuBoardMat(scene); menu.isPickable = false; menu.parent = g;

  const dome = createHemisphereDome(scene, "clDome", 0.18, 14);
  dome.position.set(-0.1, 1.03, 1.1);
  dome.material = mats.intGlass; dome.isPickable = false; dome.parent = g;

  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const ex = c * 1.35 + s * 2.25, ez = s * 1.35 + c * 2.25;
  const box = { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 2.3 };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/** Modern glass & walnut acoustic phone/focus pod (FIXED rotated AABB collider!). */
export function buildAcousticFocusPod(scene, parent, mats, fObj, x, z, rotY = 0) {
  const g = new B.TransformNode("focusPod", scene);
  g.position.set(x, 0.10, z);
  g.rotation.y = rotY;
  g.parent = parent;
  const parts = [];
  const plinth = B.MeshBuilder.CreateBox("fpBase", { width: 1.8, height: 0.08, depth: 1.5 }, scene);
  plinth.position.y = 0.04; plinth.material = mats.obsidian; plinth.parent = g; parts.push(plinth);
  const roof = B.MeshBuilder.CreateBox("fpRoof", { width: 1.86, height: 0.16, depth: 1.56 }, scene);
  roof.position.y = 2.46; roof.material = mats.obsidian; roof.parent = g; parts.push(roof);
  const trim = B.MeshBuilder.CreateBox("fpTrim", { width: 1.88, height: 0.04, depth: 0.06 }, scene);
  trim.position.set(0, 2.38, -0.76); trim.material = mats.amberGlow; trim.parent = g; parts.push(trim);
  const back = B.MeshBuilder.CreateBox("fpBack", { width: 1.8, height: 2.38, depth: 0.12 }, scene);
  back.position.set(0, 1.24, 0.70); back.material = mats.walnut; back.parent = g; parts.push(back);
  [-0.86, 0.86].forEach((sx) => {
    const wall = B.MeshBuilder.CreateBox("fpSide", { width: 0.08, height: 2.38, depth: 1.46 }, scene);
    wall.position.set(sx, 1.24, 0); wall.material = mats.obsidian; wall.parent = g; parts.push(wall);
  });
  const desk = B.MeshBuilder.CreateBox("fpDesk", { width: 1.48, height: 0.06, depth: 0.44 }, scene);
  desk.position.set(0, 0.92, 0.42); desk.material = mats.walnut; desk.parent = g; parts.push(desk);
  const stool = B.MeshBuilder.CreateCylinder("fpStool", { diameter: 0.42, height: 0.56, tessellation: 12 }, scene);
  stool.position.set(0, 0.34, -0.05); stool.material = mats.fabric; stool.parent = g; parts.push(stool);
  mergeBucketByMaterial(parts, g);

  const door = B.MeshBuilder.CreateBox("fpDoor", { width: 1.64, height: 2.28, depth: 0.04 }, scene);
  door.position.set(0, 1.22, -0.74); door.material = mats.intGlass; door.isPickable = false; door.parent = g;

  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const ex = c * 0.95 + s * 0.80, ez = s * 0.95 + c * 0.80;
  const box = { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 2.6 };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/** Mobile glass dry-erase ML whiteboard (1024×640 crisp canvas, batched frame!). */
export function buildGlassWhiteboardStand(scene, parent, mats, fObj, x, z, rotY = 0, topic = "clean") {
  const g = new B.TransformNode("wbStand", scene);
  g.position.set(x, 0.10, z);
  g.rotation.y = rotY;
  g.parent = parent;
  const parts = [];
  [-0.95, 0.95].forEach((lx) => {
    const leg = B.MeshBuilder.CreateBox("wbLeg", { width: 0.06, height: 2.0, depth: 0.06 }, scene);
    leg.position.set(lx, 1.0, 0); leg.material = mats.chrome; leg.parent = g; parts.push(leg);
    const foot = B.MeshBuilder.CreateBox("wbFt", { width: 0.08, height: 0.05, depth: 0.55 }, scene);
    foot.position.set(lx, 0.025, 0); foot.material = mats.obsidian; foot.parent = g; parts.push(foot);
  });
  const panel = B.MeshBuilder.CreateBox("wbBoard", { width: 1.88, height: 1.18, depth: 0.04 }, scene);
  panel.position.set(0, 1.42, 0); panel.material = mats.obsidian; panel.parent = g; parts.push(panel);
  mergeBucketByMaterial(parts, g);

  const wbMat = makeWhiteboardMat(scene, topic);
  const face = B.MeshBuilder.CreatePlane("wbFace", { width: 1.80, height: 1.10 }, scene);
  face.position.set(0, 1.42, -0.026); face.material = wbMat; face.isPickable = false; face.parent = g;
  const face2 = B.MeshBuilder.CreatePlane("wbFace2", { width: 1.80, height: 1.10 }, scene);
  face2.position.set(0, 1.42, 0.026); face2.rotation.y = Math.PI; face2.material = wbMat; face2.isPickable = false; face2.parent = g;

  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const ex = c * 1.0 + s * 0.28, ez = s * 1.0 + c * 0.28;
  const box = { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 2.1 };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/** Warm brass arc floor lamp (shade stem properly connected to arm — zero floating gap!). */
export function buildArcFloorLamp(scene, parent, mats, x, z, bulbMat = null) {
  const g = new B.TransformNode("arcLamp", scene);
  g.position.set(x, 0.10, z);
  g.parent = parent;
  const parts = [];
  const foot = B.MeshBuilder.CreateCylinder("flF", { diameter: 0.52, height: 0.06, tessellation: 14 }, scene);
  foot.position.y = 0.03; foot.material = mats.gold; foot.parent = g; parts.push(foot);
  const pole = B.MeshBuilder.CreateCylinder("flP", { diameter: 0.045, height: 2.35, tessellation: 8 }, scene);
  pole.position.y = 1.18; pole.material = mats.gold; pole.parent = g; parts.push(pole);
  const arm = B.MeshBuilder.CreateBox("flA", { width: 0.85, height: 0.04, depth: 0.04 }, scene);
  arm.position.set(0.42, 2.34, 0); arm.material = mats.gold; arm.parent = g; parts.push(arm);
  const neck = B.MeshBuilder.CreateCylinder("flNeck", { diameter: 0.03, height: 0.12, tessellation: 6 }, scene);
  neck.position.set(0.82, 2.28, 0); neck.material = mats.gold; neck.parent = g; parts.push(neck);
  const shade = B.MeshBuilder.CreateCylinder("flS", { diameterTop: 0.24, diameterBottom: 0.48, height: 0.28, tessellation: 14 }, scene);
  shade.position.set(0.82, 2.16, 0); shade.material = mats.obsidian; shade.parent = g; parts.push(shade);
  const bulb = B.MeshBuilder.CreateSphere("flB", { diameter: 0.16, segments: 8 }, scene);
  bulb.position.set(0.82, 2.04, 0); bulb.material = bulbMat || mats.amberGlow; bulb.parent = g; parts.push(bulb);
  mergeBucketByMaterial(parts, g);
}

/** Botanical fanned-leaf planter WITH proper collision box (fixes ghosts walking straight through pots!). */
export function buildBotanicalPlanter(scene, parent, mats, x, z, idx = 0, fObj = null) {
  const g = new B.TransformNode(`botPlanter_${idx}`, scene);
  g.position.set(x, 0.10, z);
  g.parent = parent;
  const parts = [];
  const pot = B.MeshBuilder.CreateBox("bpPot", { width: 0.88, height: 0.64, depth: 0.88 }, scene);
  pot.position.y = 0.32; pot.material = idx % 2 === 0 ? mats.walnut : mats.ceramic; pot.parent = g; parts.push(pot);
  const collar = B.MeshBuilder.CreateBox("bpCol", { width: 0.94, height: 0.05, depth: 0.94 }, scene);
  collar.position.y = 0.64; collar.material = mats.gold; collar.parent = g; parts.push(collar);
  for (let f = 0; f < 10; f++) {
    const ang = (f / 10) * Math.PI * 2 + idx * 0.7;
    const tilt = 0.26 + (f % 3) * 0.22;
    const len = 0.68 + (f % 3) * 0.26;
    const blade = B.MeshBuilder.CreateBox("bpLeaf", { width: 0.14, height: len, depth: 0.02 }, scene);
    blade.position.set(Math.cos(ang) * len * 0.38 * Math.sin(tilt), 0.64 + len * 0.48 * Math.cos(tilt), Math.sin(ang) * len * 0.38 * Math.sin(tilt));
    blade.rotation.y = -ang + Math.PI / 2;
    blade.rotation.x = tilt;
    blade.material = f % 2 === 0 ? mats.leafLight : mats.leafDark;
    blade.parent = g; parts.push(blade);
  }
  mergeBucketByMaterial(parts, g);
  if (fObj) {
    const box = { minX: x - 0.50, maxX: x + 0.50, minZ: z - 0.50, maxZ: z + 0.50, height: 1.4 };
    fObj.colliders.push(box);
  }
}

/** High-tech Biometric Laser-Emitter Bollard for Floor 04 Security Vault (replaces out-of-place houseplants!). */
export function buildBiometricLaserBollard(scene, parent, mats, fObj, x, z, accentMat = null) {
  const g = new B.TransformNode("vaultBollard", scene);
  g.position.set(x, 0.10, z);
  g.parent = parent;
  const parts = [];
  const base = B.MeshBuilder.CreateCylinder("vbBase", { diameter: 0.64, height: 0.12, tessellation: 14 }, scene);
  base.position.y = 0.06; base.material = mats.gold; base.parent = g; parts.push(base);
  const body = B.MeshBuilder.CreateCylinder("vbBody", { diameterTop: 0.30, diameterBottom: 0.40, height: 1.38, tessellation: 10 }, scene);
  body.position.y = 0.80; body.material = mats.obsidian; body.parent = g; parts.push(body);
  const band = B.MeshBuilder.CreateTorus("vbBand", { diameter: 0.34, thickness: 0.04, tessellation: 16 }, scene);
  band.position.y = 1.28; band.material = accentMat || mats.redGlow; band.parent = g; parts.push(band);
  const cap = B.MeshBuilder.CreateCylinder("vbCap", { diameterTop: 0.18, diameterBottom: 0.32, height: 0.12, tessellation: 10 }, scene);
  cap.position.y = 1.54; cap.material = mats.steel; cap.parent = g; parts.push(cap);
  const lens = B.MeshBuilder.CreateSphere("vbLens", { diameter: 0.14, segments: 8 }, scene);
  lens.position.y = 1.62; lens.material = accentMat || mats.redGlow; lens.parent = g; parts.push(lens);
  mergeBucketByMaterial(parts, g);
  const box = { minX: x - 0.36, maxX: x + 0.36, minZ: z - 0.36, maxZ: z + 0.36, height: 1.75 };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/** Sleek arched security scanner portal for Ground Floor Lobby (replaces boxy turnstiles!). */
export function buildSecurityPortalArch(scene, parent, mats, fObj, x, z) {
  const g = new B.TransformNode("secPortal", scene);
  g.position.set(x, 0.10, z);
  g.parent = parent;
  const parts = [];
  [-1.05, 1.05].forEach((ox) => {
    const pil = B.MeshBuilder.CreateBox("spPil", { width: 0.24, height: 2.38, depth: 0.86 }, scene);
    pil.position.set(ox, 1.19, 0); pil.material = mats.obsidian; pil.parent = g; parts.push(pil);
    const trim = B.MeshBuilder.CreateBox("spTrim", { width: 0.06, height: 2.15, depth: 0.89 }, scene);
    trim.position.set(ox < 0 ? ox + 0.12 : ox - 0.12, 1.18, 0); trim.material = mats.gold; trim.parent = g; parts.push(trim);
    const strip = B.MeshBuilder.CreateBox("spStrip", { width: 0.05, height: 1.65, depth: 0.05 }, scene);
    strip.position.set(ox, 1.25, -0.45); strip.material = mats.greenGlow; strip.parent = g; parts.push(strip);
    const box = { minX: x + ox - 0.18, maxX: x + ox + 0.18, minZ: z - 0.48, maxZ: z + 0.48, height: 2.4 };
    fObj.colliders.push(box);
  });
  const top = B.MeshBuilder.CreateBox("spTop", { width: 2.34, height: 0.22, depth: 0.90 }, scene);
  top.position.set(0, 2.48, 0); top.material = mats.obsidian; top.parent = g; parts.push(top);
  mergeBucketByMaterial(parts, g);
}

/** Velvet rope catenaries bridging stanchion posts along Floor 0 Escape Lobby runway! */
export function buildVelvetStanchions(scene, parent, mats, zCoords, xAbs = 4.4) {
  const parts = [];
  const ropeMat = mats.redGlow;
  [-xAbs, xAbs].forEach((x) => {
    for (let i = 0; i < zCoords.length; i++) {
      const z = zCoords[i];
      const base = B.MeshBuilder.CreateCylinder("stBase", { diameter: 0.34, height: 0.05, tessellation: 12 }, scene);
      base.position.set(x, 0.125, z); base.material = mats.gold; base.parent = parent; parts.push(base);
      const post = B.MeshBuilder.CreateCylinder("stPost", { diameter: 0.075, height: 0.86, tessellation: 8 }, scene);
      post.position.set(x, 0.56, z); post.material = mats.gold; post.parent = parent; parts.push(post);
      const cap = B.MeshBuilder.CreateSphere("stCap", { diameter: 0.11, segments: 8 }, scene);
      cap.position.set(x, 1.00, z); cap.material = mats.gold; cap.parent = parent; parts.push(cap);
      if (i < zCoords.length - 1) {
        const zNext = zCoords[i + 1];
        const segLen = Math.abs(zNext - z) / 3;
        for (let k = 0; k < 3; k++) {
          const za = z + (zNext - z) * (k / 3);
          const zb = z + (zNext - z) * ((k + 1) / 3);
          const ya = 0.90 - Math.sin((k / 3) * Math.PI) * 0.18;
          const yb = 0.90 - Math.sin(((k + 1) / 3) * Math.PI) * 0.18;
          const rope = B.MeshBuilder.CreateCylinder("stRope", { diameter: 0.055, height: Math.hypot(segLen, yb - ya) * 1.05, tessellation: 8 }, scene);
          rope.position.set(x, (ya + yb) * 0.5, (za + zb) * 0.5);
          rope.rotation.x = Math.PI * 0.5 + Math.atan2(ya - yb, segLen) * (zNext < z ? 1 : -1);
          rope.material = ropeMat; rope.parent = parent; parts.push(rope);
        }
      }
    }
  });
  mergeBucketByMaterial(parts, parent);
}

/** R&D Prototype Parts / Optics Cart (tucked cleanly inside F2/F3 rooms). */
export function buildPrototypeCart(scene, parent, mats, fObj, x, z, rotY = 0, accentMat = null) {
  const g = new B.TransformNode("protoCart", scene);
  g.position.set(x, 0.10, z);
  g.rotation.y = rotY;
  g.parent = parent;
  const parts = [];
  [0.14, 0.58, 0.96].forEach((sy) => {
    const tray = B.MeshBuilder.CreateBox("pcTray", { width: 1.05, height: 0.04, depth: 0.56 }, scene);
    tray.position.y = sy; tray.material = mats.steel; tray.parent = g; parts.push(tray);
  });
  [[-0.48, -0.24], [0.48, -0.24], [-0.48, 0.24], [0.48, 0.24]].forEach(([px, pz]) => {
    const leg = B.MeshBuilder.CreateCylinder("pcLeg", { diameter: 0.04, height: 0.98, tessellation: 6 }, scene);
    leg.position.set(px, 0.50, pz); leg.material = mats.obsidian; leg.parent = g; parts.push(leg);
  });
  const scope = B.MeshBuilder.CreateBox("pcScope", { width: 0.44, height: 0.26, depth: 0.30 }, scene);
  scope.position.set(-0.22, 1.11, 0); scope.material = mats.obsidian; scope.parent = g; parts.push(scope);
  const scr = B.MeshBuilder.CreateBox("pcScr", { width: 0.28, height: 0.16, depth: 0.04 }, scene);
  scr.position.set(-0.22, 1.12, -0.15); scr.material = accentMat || mats.tealGlow; scr.parent = g; parts.push(scr);
  const coil = B.MeshBuilder.CreateCylinder("pcCoil", { diameter: 0.24, height: 0.22, tessellation: 12 }, scene);
  coil.position.set(0.26, 1.09, 0); coil.material = mats.copper; coil.parent = g; parts.push(coil);
  mergeBucketByMaterial(parts, g);
  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const ex = c * 0.56 + s * 0.30, ez = s * 0.56 + c * 0.30;
  fObj.colliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 1.3 });
}

/** Museum-grade vitrine hero centerpiece with animated sculpture per floor! */
export function buildHeroCenterpiece(scene, parent, mats, fObj, theme, x, z, accentHex) {
  const accMat = makeAccentGlowMat(scene, `heroAcc_${theme}_${x}`, accentHex, 1.15);
  const g = new B.TransformNode(`hero_${theme}`, scene);
  g.position.set(x, 0.10, z);
  g.parent = parent;
  const baseParts = [];
  const plinth = B.MeshBuilder.CreateCylinder("raBase", { diameterTop: 1.48, diameterBottom: 1.62, height: 0.16, tessellation: 16 }, scene);
  plinth.position.y = 0.08; plinth.material = mats.obsidian; plinth.parent = g; baseParts.push(plinth);
  const ped = B.MeshBuilder.CreateCylinder("raPed", { diameterTop: 1.18, diameterBottom: 1.32, height: 0.78, tessellation: 16 }, scene);
  ped.position.y = 0.55; ped.material = mats.walnut; ped.parent = g; baseParts.push(ped);
  const trim = B.MeshBuilder.CreateTorus("raCap", { diameter: 1.24, thickness: 0.04, tessellation: 24 }, scene);
  trim.position.y = 0.94; trim.material = mats.gold; trim.parent = g; baseParts.push(trim);
  const glowR = B.MeshBuilder.CreateTorus("raGlowR", { diameter: 1.08, thickness: 0.025, tessellation: 24 }, scene);
  glowR.position.y = 0.96; glowR.material = accMat; glowR.parent = g; baseParts.push(glowR);
  mergeBucketByMaterial(baseParts, g);

  const vitrine = B.MeshBuilder.CreateCylinder("raVitrine", { diameter: 1.28, height: 1.65, tessellation: 20, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
  vitrine.position.y = 1.78; vitrine.material = mats.intGlass; vitrine.isPickable = false; vitrine.parent = g;

  const pivot = new B.TransformNode(`heroPivot_${theme}`, scene);
  pivot.position.y = 1.78;
  pivot.parent = g;

  const sculpParts = [];
  if (theme === "globe") {
    const core = B.MeshBuilder.CreateSphere("hCore", { diameter: 0.62, segments: 12 }, scene);
    core.material = mats.tealGlow; core.parent = pivot; sculpParts.push(core);
    const rA = B.MeshBuilder.CreateTorus("hRA", { diameter: 0.92, thickness: 0.03, tessellation: 24 }, scene);
    rA.rotation.x = Math.PI / 3; rA.material = mats.gold; rA.parent = pivot; sculpParts.push(rA);
    const rB = B.MeshBuilder.CreateTorus("hRB", { diameter: 0.80, thickness: 0.025, tessellation: 24 }, scene);
    rB.rotation.z = Math.PI / 4; rB.material = accMat; rB.parent = pivot; sculpParts.push(rB);
  } else if (theme === "helix") {
    for (let i = 0; i < 8; i++) {
      const a = i * 0.78, py = -0.68 + i * 0.19;
      const s1 = B.MeshBuilder.CreateSphere("hx1", { diameter: 0.13, segments: 8 }, scene);
      s1.position.set(Math.cos(a) * 0.34, py, Math.sin(a) * 0.34); s1.material = accMat; s1.parent = pivot; sculpParts.push(s1);
      const s2 = B.MeshBuilder.CreateSphere("hx2", { diameter: 0.13, segments: 8 }, scene);
      s2.position.set(-Math.cos(a) * 0.34, py, -Math.sin(a) * 0.34); s2.material = mats.gold; s2.parent = pivot; sculpParts.push(s2);
      const rung = B.MeshBuilder.CreateCylinder("hxr", { diameter: 0.024, height: 0.68, tessellation: 6 }, scene);
      rung.position.y = py; rung.rotation.z = Math.PI / 2; rung.rotation.y = -a; rung.material = mats.chrome; rung.parent = pivot; sculpParts.push(rung);
    }
  } else if (theme === "quantum") {
    const c = B.MeshBuilder.CreatePolyhedron("qCore", { type: 1, size: 0.28 }, scene);
    c.material = accMat; c.parent = pivot; sculpParts.push(c);
    const r1 = B.MeshBuilder.CreateTorus("qR1", { diameter: 0.96, thickness: 0.045, tessellation: 28 }, scene);
    r1.material = mats.gold; r1.parent = pivot; sculpParts.push(r1);
    const r2 = B.MeshBuilder.CreateTorus("qR2", { diameter: 0.72, thickness: 0.04, tessellation: 24 }, scene);
    r2.rotation.x = Math.PI / 2; r2.material = mats.skyGlow; r2.parent = pivot; sculpParts.push(r2);
  } else {
    const c = B.MeshBuilder.CreatePolyhedron("pCore", { type: 2, size: 0.26 }, scene);
    c.material = accMat; c.parent = pivot; sculpParts.push(c);
    const r1 = B.MeshBuilder.CreateTorus("pR1", { diameter: 0.88, thickness: 0.035, tessellation: 24 }, scene);
    r1.rotation.x = Math.PI / 3; r1.material = mats.gold; r1.parent = pivot; sculpParts.push(r1);
  }
  mergeBucketByMaterial(sculpParts, pivot);

  fObj.heroAnims.push({ pivot, baseY: 1.78 });
  addFloorGlowPool(scene, parent, makeFloorGlowMat(scene, accentHex, 0.22), x, z, 3.8);
  const box = { minX: x - 0.82, maxX: x + 0.82, minZ: z - 0.82, maxZ: z + 0.82, height: 2.6 };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/**
 * Parallel async loader for 3D GLB assets (served cleanly from /assets/models/ in dev & dist!):
 * - /assets/models/gaming_setup_opt.glb (desk, ergonomic chair, curved ultrawide monitor, PC tower)
 * - /assets/models/indoor_plant.glb (lush rigged indoor potted plants with gentle sway animation)
 */
export async function loadAndMountGLBDecor(scene, mats, floors, pcPlacements, plantPlacements, shadowGen) {
  const [pcContainer, plantContainer] = await Promise.all([
    bvLoadAssetContainerAsync(B, "/assets/models/", "gaming_setup_opt.glb", scene).catch((err) => {
      console.warn("[BlackVault] gaming_setup_opt.glb skipped:", err);
      return null;
    }),
    bvLoadAssetContainerAsync(B, "/assets/models/", "indoor_plant.glb", scene).catch((err) => {
      console.warn("[BlackVault] indoor_plant.glb skipped:", err);
      return null;
    }),
  ]);

  const plantAnimEntries = [];

  if (pcContainer) {
    const codeTex = mats.screenMat?.diffuseTexture;
    if (codeTex) {
      pcContainer.materials.forEach((m) => {
        if ((m.name || "").toLowerCase().includes("screen")) {
          if ("albedoTexture" in m) {
            m.albedoTexture = codeTex;
            m.emissiveTexture = codeTex;
            m.emissiveColor = new B.Color3(0.84, 0.88, 0.94);
            m.roughness = 0.14;
          } else if ("diffuseTexture" in m) {
            m.diffuseTexture = codeTex;
            m.emissiveTexture = codeTex;
            m.emissiveColor = new B.Color3(0.84, 0.88, 0.94);
          }
        }
      });
    }

    pcPlacements.forEach((cfg, idx) => {
      const fObj = floors[cfg.floor];
      if (!fObj || fObj.group.getChildren((c) => c.name === `gamingRig_${cfg.floor}_${idx}`).length > 0) return;
      const inst = pcContainer.instantiateModelsToScene((n) => `${n}_pc${idx}`, false, { doNotInstantiate: false });
      const holder = new B.TransformNode(`gamingRig_${cfg.floor}_${idx}`, scene);
      holder.parent = fObj.group;
      holder.position.set(cfg.x, 0.10, cfg.z);
      holder.rotation.y = cfg.rotY || 0;
      holder.scaling.setAll(cfg.scale || 1.12);
      inst.rootNodes.forEach((rn) => {
        rn.parent = holder;
        rn.getChildMeshes(false).forEach((m) => {
          m.isPickable = false;
          m.receiveShadows = true;
          if (shadowGen && cfg.shadow) shadowGen.addShadowCaster(m, false);
        });
      });
      if (cfg.collide !== false) {
        const box = { minX: cfg.x - 0.86, maxX: cfg.x + 0.86, minZ: cfg.z - 0.72, maxZ: cfg.z + 0.72, height: 1.5 };
        fObj.colliders.push(box);
      }
    });
    console.log(`[BlackVault] Mounted ${pcPlacements.length} gaming_setup_opt.glb rigs!`);
  }

  if (plantContainer) {
    let pMinY = Infinity, pMaxY = -Infinity;
    plantContainer.meshes.forEach((m) => {
      if (m.getTotalVertices && m.getTotalVertices() > 0) {
        m.computeWorldMatrix(true);
        m.refreshBoundingInfo(true);
        const bb = m.getBoundingInfo().boundingBox;
        pMinY = Math.min(pMinY, bb.minimumWorld.y);
        pMaxY = Math.max(pMaxY, bb.maximumWorld.y);
      }
    });
    const rawH = pMaxY - pMinY;
    const baseScale = isFinite(rawH) && rawH > 0.1 ? 2.15 / rawH : 0.32;
    const baseOffsetY = isFinite(pMinY) ? -pMinY * baseScale : 0;

    plantPlacements.forEach((cfg, idx) => {
      const fObj = floors[cfg.floor];
      if (!fObj || fObj.group.getChildren((c) => c.name === `indoorPlant_${cfg.floor}_${idx}`).length > 0) return;
      const inst = plantContainer.instantiateModelsToScene((n) => `${n}_pl${idx}`, false, { doNotInstantiate: true });
      const holder = new B.TransformNode(`indoorPlant_${cfg.floor}_${idx}`, scene);
      holder.parent = fObj.group;
      const sc = cfg.scale || 1.0;
      holder.position.set(cfg.x, 0.10 + baseOffsetY * sc, cfg.z);
      holder.rotation.y = (idx * 1.9) % (Math.PI * 2);
      holder.scaling.setAll(baseScale * sc);
      inst.rootNodes.forEach((rn) => {
        rn.parent = holder;
        rn.getChildMeshes(false).forEach((m) => {
          m.isPickable = false;
          m.receiveShadows = true;
        });
      });
      if (cfg.collide !== false) {
        fObj.colliders.push({ minX: cfg.x - 0.50, maxX: cfg.x + 0.50, minZ: cfg.z - 0.50, maxZ: cfg.z + 0.50, height: 1.8 });
      }
      const speed = 0.55 + (idx % 4) * 0.10;
      const groups = inst.animationGroups || [];
      groups.forEach((gr) => {
        gr.start(true, speed);
        const span = Math.max(1, gr.to - gr.from);
        gr.goToFrame(gr.from + ((idx * 0.27) % 1) * span);
        gr.pause();
      });
      plantAnimEntries.push({ floor: cfg.floor, speed, groups });
    });
    console.log(`[BlackVault] Mounted ${plantPlacements.length} animated indoor_plant.glb plants!`);
  }

  return { plantAnimEntries };
}

/** Smoothness boost: freezes world matrices on static floor props & optimizes pickability. */
export function freezeStaticFloorMeshes(floorObj) {
  const skipPrefixes = [
    "dn_", "elvDoor", "elvRing", "heroPivot", "gamingRig", "indoorPlant",
    "guard_", "escGuard_", "raPool", "secCamHead", "secCamLed", "secCamCone", "holoRing",
    "wayChevron", "f4CableGlow", "beaconRing", "beaconDia", "tetherBeam", "f0Runway",
  ];
  floorObj.group.getChildMeshes(false).forEach((m) => {
    m.isPickable = false;
    if (m.hasThinInstances) return;
    const nm = m.name || "";
    const parentNm = m.parent?.name || "";
    const isDyn = skipPrefixes.some((p) => nm.startsWith(p) || parentNm.startsWith(p));
    if (!isDyn) {
      m.computeWorldMatrix(true);
      m.freezeWorldMatrix();
    }
  });
}
