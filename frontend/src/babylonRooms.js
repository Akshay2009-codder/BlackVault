// BlackVault — 20 Unique AAA Multi-Room Suites Across 5 Floors (Babylon.js)
// Builds framed glass-and-walnut room partitions with wide open archways, lit corridor
// room-name signs, bespoke hero 3D props, and custom per-room live animations.
// All static geometry merges cleanly into each floor's batch for high FPS.

import { synthPBRPack, applyBabylonPBR } from "./pbrSynth.js";

const B = window.BABYLON;

export const ROOM_SLOTS = [
  { id: "sw", side: -1, minX: -13.6, maxX: -5.2, minZ: -6.4, maxZ: 8.0,  cx: -9.4, cz: 0.8,  doorX: -5.2, doorZ: 1.0 },
  { id: "nw", side: -1, minX: -13.6, maxX: -5.2, minZ: 8.2,  maxZ: 22.2, cx: -9.4, cz: 15.2, doorX: -5.2, doorZ: 15.2 },
  { id: "se", side:  1, minX: 5.2,   maxX: 13.6, minZ: -6.4, maxZ: 8.0,  cx:  9.4, cz: 0.8,  doorX:  5.2, doorZ: 1.0 },
  { id: "ne", side:  1, minX: 5.2,   maxX: 13.6, minZ: 8.2,  maxZ: 22.2, cx:  9.4, cz: 15.2, doorX:  5.2, doorZ: 15.2 },
];

export const FLOOR_ROOMS = {
  1: {
    hall: "Grand Atrium Spine",
    sw: { name: "Executive Lounge",      theme: "lounge" },
    nw: { name: "Data Cleaning Lab",     theme: "clean_lab" },
    se: { name: "Espresso Brew Bar",     theme: "coffee" },
    ne: { name: "Operations Desk Suite", theme: "ops_desks" },
  },
  2: {
    hall: "Modeling Gallery",
    sw: { name: "GPU Compute Farm",      theme: "turbine_servers" },
    nw: { name: "Gradient Descent Lab",  theme: "loss_surface" },
    se: { name: "Executive War Room",    theme: "war_room" },
    ne: { name: "Feature Scaling Bench", theme: "scaling_bench" },
  },
  3: {
    hall: "Clustering Amphitheater",
    sw: { name: "Design Briefing Pod",   theme: "gyro_pod" },
    nw: { name: "Embedding Gallery",     theme: "dna_helix" },
    se: { name: "K-Means Compute Bay",   theme: "scan_servers" },
    ne: { name: "Centroid Studio",       theme: "centroid_studio" },
  },
  4: {
    hall: "Cyber Defense Spine",
    sw: { name: "Thermal Sensor Bay",    theme: "radar_bay" },
    nw: { name: "Incident Response",     theme: "laser_ops" },
    se: { name: "Quarantine Vault",      theme: "containment" },
    ne: { name: "Signal Forensics Lab",  theme: "eq_lab" },
  },
  5: {
    hall: "Vault Cathedral",
    sw: { name: "Founders Archive",      theme: "archive" },
    nw: { name: "Observatory Terrace",   theme: "armillary" },
    se: { name: "Quantum Core Chamber",  theme: "quantum" },
    ne: { name: "Master Command Deck",   theme: "master_deck" },
  },
};

export function getRoomLabelAt(floorNum, x, z) {
  const spec = FLOOR_ROOMS[floorNum];
  if (!spec) return "Corridor";
  if (z >= 22.8) return "Executive Lift Lobby";
  for (let i = 0; i < ROOM_SLOTS.length; i++) {
    const s = ROOM_SLOTS[i];
    if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
      return spec[s.id]?.name || spec.hall;
    }
  }
  return spec.hall;
}

function makeRoomSignMat(scene, label, accentHex) {
  const tex = new B.DynamicTexture(`rSign_${label}`, { width: 512, height: 104 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#0E0E12"; ctx.fillRect(0, 0, 512, 104);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 6); ctx.fillRect(0, 98, 512, 6);
  ctx.fillRect(0, 6, 8, 92); ctx.fillRect(504, 6, 8, 92);
  ctx.fillStyle = "#F2EDE4";
  ctx.font = "800 32px 'Archivo', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label.toUpperCase(), 256, 62, 470);
  tex.update();
  const mat = new B.StandardMaterial(`rSignMat_${label}`, scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.emissiveColor = new B.Color3(0.92, 0.92, 0.92);
  return mat;
}

function addWallSeg(scene, mats, addCollider, x1, z1, x2, z2, h = 5.4, addCol = true) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (len < 0.25) return;
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const isX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
  const w = isX ? len : 0.20;
  const d = isX ? 0.20 : len;

  const base = B.MeshBuilder.CreateBox("rpBase", { width: w, height: 1.05, depth: d }, scene);
  base.position.set(cx, 0.525, cz); base.material = mats.walnut;
  const trim = B.MeshBuilder.CreateBox("rpTrim", { width: isX ? len : 0.24, height: 0.06, depth: isX ? 0.24 : len }, scene);
  trim.position.set(cx, 1.06, cz); trim.material = mats.brass;
  const glass = B.MeshBuilder.CreateBox("rpGl", { width: isX ? len : 0.06, height: 2.55, depth: isX ? 0.06 : len }, scene);
  glass.position.set(cx, 2.36, cz); glass.material = mats.glass;
  const cap = B.MeshBuilder.CreateBox("rpCap", { width: isX ? len : 0.24, height: h - 3.64, depth: isX ? 0.24 : len }, scene);
  cap.position.set(cx, 3.64 + (h - 3.64) / 2, cz); cap.material = mats.obsidian;

  if (addCol) {
    if (isX) addCollider(Math.min(x1, x2), Math.max(x1, x2), cz - 0.16, cz + 0.16);
    else addCollider(cx - 0.16, cx + 0.16, Math.min(z1, z2), Math.max(z1, z2));
  }
}

function makeAccentMat(scene, name, hex, power = 1.2) {
  const m = new B.PBRMaterial(name, scene);
  m.albedoColor = B.Color3.FromHexString(hex);
  m.emissiveColor = B.Color3.FromHexString(hex).scale(power);
  m.roughness = 0.24;
  return m;
}

/** Unique high-craft architectural floor material per floor biome (1F..5F)! */
export function makeFloorBiomeMaterial(scene, floorNum) {
  const tex = new B.DynamicTexture(`biomeFl_${floorNum}`, { width: 1024, height: 1024 }, scene, true);
  const bump = new B.DynamicTexture(`biomeFlBump_${floorNum}`, { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext();
  const bctx = bump.getContext();
  bctx.fillStyle = "#B8B8B8";
  bctx.fillRect(0, 0, 512, 512);
  if (floorNum === 1) {
    // 1F: Bright sunlit warm limestone terrazzo with fine brushed-brass grid inlays + tactile grout bump
    ctx.fillStyle = "#C9C4BA"; ctx.fillRect(0, 0, 1024, 1024);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#D2CDC3" : "#C4BFB5";
      ctx.fillRect(c * 512 + 8, r * 512 + 8, 496, 496);
    }
    ctx.strokeStyle = "rgba(180, 140, 62, 0.62)"; ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 1016, 1016);
    ctx.beginPath(); ctx.moveTo(512, 0); ctx.lineTo(512, 1024); ctx.moveTo(0, 512); ctx.lineTo(1024, 512); ctx.stroke();
    bctx.strokeStyle = "#303030"; bctx.lineWidth = 6;
    bctx.strokeRect(3, 3, 506, 506);
    bctx.beginPath(); bctx.moveTo(256, 0); bctx.lineTo(256, 512); bctx.moveTo(0, 256); bctx.lineTo(512, 256); bctx.stroke();
  } else if (floorNum === 2) {
    // 2F: Dark industrial steel deck plates with subtle copper/amber seam lines + riveted seam relief
    ctx.fillStyle = "#1D1A18"; ctx.fillRect(0, 0, 1024, 1024);
    ctx.strokeStyle = "#3A2C22"; ctx.lineWidth = 8;
    for (let y = 0; y <= 1024; y += 128) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1024, y); ctx.stroke(); }
    for (let x = 0; x <= 1024; x += 256) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1024); ctx.stroke(); }
    ctx.fillStyle = "rgba(245,158,11,0.18)";
    for (let y = 0; y < 1024; y += 256) ctx.fillRect(0, y + 124, 1024, 6);
    bctx.strokeStyle = "#222222"; bctx.lineWidth = 6;
    for (let y = 0; y <= 512; y += 64) { bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(512, y); bctx.stroke(); }
    for (let x = 0; x <= 512; x += 128) { bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x, 512); bctx.stroke(); }
  } else if (floorNum === 3) {
    // 3F: Crisp cool arctic laboratory composite panels with cyan alignment crosshairs
    ctx.fillStyle = "#26323F"; ctx.fillRect(0, 0, 1024, 1024);
    ctx.strokeStyle = "rgba(186,230,253,0.20)"; ctx.lineWidth = 4;
    for (let i = 0; i <= 1024; i += 256) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 1024); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(1024, i); ctx.stroke();
    }
    ctx.fillStyle = "rgba(56,189,248,0.52)";
    for (let y = 256; y < 1024; y += 256) for (let x = 256; x < 1024; x += 256) ctx.fillRect(x - 12, y - 2, 24, 4), ctx.fillRect(x - 2, y - 12, 4, 24);
    bctx.strokeStyle = "#484848"; bctx.lineWidth = 3;
    for (let i = 0; i <= 512; i += 128) { bctx.beginPath(); bctx.moveTo(i, 0); bctx.lineTo(i, 512); bctx.moveTo(0, i); bctx.lineTo(512, i); bctx.stroke(); }
  } else if (floorNum === 4) {
    // 4F: Tactical matte obsidian cyber-bunker tiles with subtle crimson border lines
    ctx.fillStyle = "#161216"; ctx.fillRect(0, 0, 1024, 1024);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#1C161B" : "#130F13";
      ctx.fillRect(c * 256 + 6, r * 256 + 6, 244, 244);
    }
    ctx.strokeStyle = "rgba(244,63,94,0.36)"; ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 1008, 1008);
    bctx.strokeStyle = "#2A2A2A"; bctx.lineWidth = 5;
    for (let i = 0; i <= 512; i += 128) { bctx.beginPath(); bctx.moveTo(i, 0); bctx.lineTo(i, 512); bctx.moveTo(0, i); bctx.lineTo(512, i); bctx.stroke(); }
  } else {
    // 5F: Polished midnight obsidian cathedral marble with diagonal brushed brass veins
    ctx.fillStyle = "#12101E"; ctx.fillRect(0, 0, 1024, 1024);
    ctx.strokeStyle = "rgba(212,168,79,0.36)"; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(0, 1024); ctx.lineTo(1024, 0); ctx.moveTo(-256, 768); ctx.lineTo(768, -256); ctx.moveTo(256, 1280); ctx.lineTo(1280, 256); ctx.stroke();
    ctx.strokeStyle = "rgba(168,85,247,0.30)"; ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, 1000, 1000);
    bctx.strokeStyle = "#626262"; bctx.lineWidth = 3;
    bctx.strokeRect(6, 6, 500, 500);
  }
  tex.uScale = 5; tex.vScale = 7; tex.anisotropicFilteringLevel = 8; tex.update();
  bump.uScale = 5; bump.vScale = 7; bump.anisotropicFilteringLevel = 8; bump.update();
  const mat = new B.PBRMaterial("flBiomeMat_" + floorNum, scene);
  const cfgMap = {
    1: { baseHex: "#CDC8BE", groutHex: "#6A5835", accentHex: "#D4A84F", tiles: 2, groutWidth: 0.013, veins: true, borderLine: true, roughness: 0.50, metallic: 0.05, normalStrength: 2.0, u: 5, v: 7, nl: 0.44 },
    2: { baseHex: "#201C19", groutHex: "#100D0B", accentHex: "#F59E0B", tiles: 4, groutWidth: 0.016, borderLine: true, roughness: 0.56, metallic: 0.22, normalStrength: 2.2, u: 5, v: 7, nl: 0.50 },
    3: { baseHex: "#273543", groutHex: "#131C26", accentHex: "#38BDF8", tiles: 4, groutWidth: 0.014, borderLine: true, roughness: 0.52, metallic: 0.10, normalStrength: 2.0, u: 5, v: 7, nl: 0.46 },
    4: { baseHex: "#171317", groutHex: "#0B080C", accentHex: "#F43F5E", tiles: 4, groutWidth: 0.015, borderLine: true, roughness: 0.54, metallic: 0.12, normalStrength: 2.0, u: 5, v: 7, nl: 0.48 },
    5: { baseHex: "#131120", groutHex: "#0A0812", accentHex: "#D4A84F", tiles: 2, groutWidth: 0.013, veins: true, borderLine: true, roughness: 0.44, metallic: 0.14, normalStrength: 2.0, u: 4, v: 6, nl: 0.44 },
  };
  const cfg = cfgMap[floorNum] || cfgMap[1];
  const pack = synthPBRPack("tileGrid", { size: 256, seed: 400 + floorNum * 13, ...cfg });
  applyBabylonPBR(scene, mat, pack, { uScale: cfg.u, vScale: cfg.v, normalLevel: cfg.nl, aoStrength: 0.80, aniso: 4 });
  if (floorNum === 5 || floorNum === 1) {
    mat.clearCoat.isEnabled = true;
    mat.clearCoat.intensity = floorNum === 5 ? 0.18 : 0.12;
    mat.clearCoat.roughness = 0.40;
  }
  return mat;
}

/** Unique architectural wall cladding per floor so each level feels unmistakably different! */
export function makeWallBiomeMaterial(scene, floorNum) {
  const palette = {
    1: { baseHex: "#DDD7CC", roughness: 0.78, metallic: 0.04 },
    2: { baseHex: "#2B2520", roughness: 0.62, metallic: 0.28 },
    3: { baseHex: "#C8D7E4", roughness: 0.68, metallic: 0.08 },
    4: { baseHex: "#24181D", roughness: 0.58, metallic: 0.34 },
    5: { baseHex: "#1B162C", roughness: 0.44, metallic: 0.30 },
  }[floorNum] || { baseHex: "#DDD7CC", roughness: 0.76, metallic: 0.05 };
  const m = new B.PBRMaterial(`wlBiomeMat_${floorNum}`, scene);
  const pack = synthPBRPack("concrete", { size: 256, tiles: 2, seed: 500 + floorNum * 17, ...palette });
  applyBabylonPBR(scene, m, pack, { uScale: 6, vScale: 2, normalLevel: 0.84, aoStrength: 0.90 });
  return m;
}

/** Soft additive radial floor bounce-light pool beneath hero props & portals (zero GPU cost!) */
function makeFloorGlowMat(scene, hex, alpha = 0.28) {
  const tex = new B.DynamicTexture(`fGlow_${hex}_${Math.round(alpha * 100)}`, { width: 128, height: 128 }, scene, true);
  const ctx = tex.getContext();
  const c = B.Color3.FromHexString(hex);
  const r = Math.round(c.r * 255), g = Math.round(c.g * 255), b = Math.round(c.b * 255);
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, `rgba(${r},${g},${b},${alpha})`);
  grad.addColorStop(0.45, `rgba(${r},${g},${b},${alpha * 0.42})`);
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 128, 128);
  tex.hasAlpha = true; tex.update();
  const mat = new B.StandardMaterial(`fGlowMat_${hex}_${Math.round(alpha * 100)}`, scene);
  mat.diffuseTexture = tex; mat.emissiveTexture = tex; mat.opacityTexture = tex;
  mat.emissiveColor = c.scale(0.95);
  mat.disableLighting = true; mat.backFaceCulling = false;
  mat.alphaMode = B.Constants.ALPHA_ADD; mat.zOffset = -2;
  return mat;
}

function addFloorGlowPool(scene, glowMat, x, z, size = 4.2) {
  const p = B.MeshBuilder.CreatePlane("raPool", { size }, scene);
  p.rotation.x = Math.PI / 2;
  p.position.set(x, 0.022, z);
  p.material = glowMat;
  p.isPickable = false;
  return p;
}

/**
 * Builds glass-and-walnut side room partitions, illuminated portal signage,
 * corridor leading-line ceiling ribs, animated lift guide chevrons,
 * interactive Intel Clue + Keycard nodes, and bespoke animated 3D hero props.
 */
export function buildFloorRoomSuites(scene, mats, addCollider, customAnims, floorNum, accentHex, floorH, interactablesOut = null) {
  const spec = FLOOR_ROOMS[floorNum];
  if (!spec) return;
  const wallH = Math.min(5.6, floorH - 2.6);
  const accMat = makeAccentMat(scene, `frAcc_${floorNum}`, accentHex, 1.15);
  const roomGlowMat = makeFloorGlowMat(scene, accentHex, 0.30);
  const liftGlowMat = makeFloorGlowMat(scene, accentHex, 0.42);
  addFloorGlowPool(scene, liftGlowMat, 0, 20.4, 7.6);
  addFloorGlowPool(scene, liftGlowMat, 4.0, 20.3, 4.4);

  // Flush animated corridor guide chevrons pulsing straight toward the North Lift Doors (zero collider!)
  const chevMat = makeAccentMat(scene, `chevMat_${floorNum}`, accentHex, 1.25);
  const chevMeshes = [];
  for (let cz = 0; cz <= 18; cz += 3.0) {
    [-0.42, 0.42].forEach((sideX) => {
      const bar = B.MeshBuilder.CreateBox(`animChev_${floorNum}`, { width: 0.72, height: 0.018, depth: 0.14 }, scene);
      bar.position.set(sideX, 0.019, cz);
      bar.rotation.y = sideX < 0 ? -0.58 : 0.58;
      bar.material = chevMat;
      bar.isPickable = false;
      chevMeshes.push({ mesh: bar, idx: Math.round(cz / 3.0) });
    });
  }
  customAnims.push({ kind: "chevrons", floor: floorNum, meshes: chevMeshes, mat: chevMat, baseHex: accentHex });

  // Architectural ceiling structural blade ribs & suspended linear light bars framing the central spine
  for (let rz = -3; rz <= 19; rz += 5.5) {
    const rib = B.MeshBuilder.CreateBox("spRib", { width: 9.8, height: 0.22, depth: 0.28 }, scene);
    rib.position.set(0, floorH - 0.52, rz); rib.material = mats.obsidian;
    const trim = B.MeshBuilder.CreateBox("spRibL", { width: 5.2, height: 0.04, depth: 0.10 }, scene);
    trim.position.set(0, floorH - 0.64, rz); trim.material = accMat;
  }

  // Diegetic 3D Floor Stack Indicator Column beside the Lift Lobby (x = -3.05, z = 22.35)
  const colBody = B.MeshBuilder.CreateBox("liftCol", { width: 0.62, height: 3.1, depth: 0.24 }, scene);
  colBody.position.set(-3.05, 1.55, 22.38); colBody.material = mats.obsidian;
  const colTrim = B.MeshBuilder.CreateBox("liftColT", { width: 0.68, height: 0.06, depth: 0.28 }, scene);
  colTrim.position.set(-3.05, 3.12, 22.38); colTrim.material = mats.brass;
  for (let lf = 1; lf <= 5; lf++) {
    const dot = B.MeshBuilder.CreateBox(`liftDot_${floorNum}_${lf}`, { width: 0.34, height: 0.18, depth: 0.06 }, scene);
    dot.position.set(-3.05, 0.85 + (lf - 1) * 0.44, 22.24);
    dot.material = lf === floorNum ? accMat : mats.steel;
  }

  // Per-floor interactive Intel Clue + Keycard Override nodes inside distinct side rooms (never blocking Lift!)
  if (interactablesOut) {
    const FLOOR_INTEL = {
      1: {
        clue: { x: -7.8, z: 18.2, label: "Inspect 1F Data Clue", note: "1F INTEL · Filter None rows first, clamp salary < 0 to 0, then call .strip() on names!" },
        card: { x: 7.8,  z: 18.0, label: "Collect 1F Access Keycard" },
      },
      2: {
        clue: { x: -7.8, z: 17.8, label: "Inspect 2F Scaling Clue", note: "2F INTEL · Min-Max formula: (data - np.min(data)) / (np.max(data) - np.min(data))." },
        card: { x: 7.8,  z: 4.0,  label: "Collect 2F Access Keycard" },
        sys:  { x: -10.8, z: 0.8, label: "Overclock GPU Turbines (+150 XP)", note: "GPU turbines boosted to 2.5x! +150 XP & sprint overdrive engaged." },
      },
      3: {
        clue: { x: 7.8,  z: 18.0, label: "Inspect 3F Threshold Clue", note: "3F INTEL · One-liner: return (signals > threshold).astype(int)" },
        card: { x: -7.8, z: 3.6,  label: "Collect 3F Access Keycard" },
        sys:  { x: -8.6, z: 14.8, label: "Sync Token Embedding Helix (+150 XP)", note: "Embedding vectors synchronized! +150 XP earned." },
      },
      4: {
        clue: { x: -7.8, z: 17.8, label: "Inspect 4F Anomaly Clue", note: "4F INTEL · Boolean indexing filters thermal spikes: return temps[temps > max_safe]" },
        card: { x: 7.8,  z: 14.6, label: "Collect 4F Access Keycard" },
        sys:  { x: -8.6, z: 2.8,  label: "Calm Thermal Alert Alarm (+150 XP)", note: "Thermal sensors stabilized! +150 XP earned — corridor cleared." },
      },
      5: {
        clue: { x: -7.8, z: 14.6, label: "Inspect 5F Vault Clue", note: "5F INTEL · Compute accuracy with: return np.mean(y_true == y_pred)" },
        card: { x: -8.0, z: 4.2,  label: "Collect 5F Master Keycard" },
        sys:  { x: 8.6,  z: 2.6,  label: "Harmonize Quantum Core (+250 XP)", note: "Quantum core harmonized! +250 XP — finish the 5F terminal to clear the tower!" },
      },
    }[floorNum];

    if (FLOOR_INTEL) {
      const makeNode = (cfg, idSuffix, kind, colHex, isCard) => {
        const nm = makeAccentMat(scene, `ndMat_${floorNum}_${idSuffix}`, colHex, 1.35);
        const ped = B.MeshBuilder.CreateCylinder("ndPed", { diameterTop: 0.56, diameterBottom: 0.72, height: 0.86, tessellation: 10 }, scene);
        ped.position.set(cfg.x, 0.43, cfg.z); ped.material = mats.obsidian;
        const rim = B.MeshBuilder.CreateTorus("ndRim", { diameter: 0.62, thickness: 0.04, tessellation: 18 }, scene);
        rim.position.set(cfg.x, 0.86, cfg.z); rim.material = nm;
        const token = isCard
          ? B.MeshBuilder.CreateBox(`animNd_${floorNum}_${idSuffix}`, { width: 0.36, height: 0.24, depth: 0.05 }, scene)
          : B.MeshBuilder.CreatePolyhedron(`animNd_${floorNum}_${idSuffix}`, { type: 1, size: 0.20 }, scene);
        token.position.set(cfg.x, 1.36, cfg.z);
        token.material = nm;
        // Soft vertical light beacon so nodes are unmistakable from down the hallway!
        const beam = B.MeshBuilder.CreateCylinder("ndBeam", { diameter: 0.09, height: 2.6, tessellation: 8 }, scene);
        beam.position.set(cfg.x, 2.2, cfg.z);
        beam.material = makeFloorGlowMat(scene, colHex, 0.32);
        customAnims.push({ kind: "token", floor: floorNum, mesh: token, beam, baseY: 1.36 });
        addCollider(cfg.x - 0.40, cfg.x + 0.40, cfg.z - 0.40, cfg.z + 0.40);
        interactablesOut.push({
          id: `fl_${floorNum}_${idSuffix}`,
          kind,
          floor: floorNum,
          floorIdx: floorNum,
          label: cfg.label,
          note: cfg.note || "",
          pos: new B.Vector3(cfg.x, 0, cfg.z),
          radius: 2.6,
          tokenMesh: token,
          beamMesh: beam,
          collected: false,
        });
      };
      makeNode(FLOOR_INTEL.clue, "clue", "intel_clue", "#38BDF8", false);
      makeNode(FLOOR_INTEL.card, "card", "intel_card", "#FFD400", true);
      if (FLOOR_INTEL.sys) makeNode(FLOOR_INTEL.sys, "sys", "floor_sys", accentHex, false);
    }
  }

  // Corridor side glass divider walls leaving wide 3.8m arch portals at z = 1.0 and z = 15.2
  [-5.2, 5.2].forEach((wx) => {
    addWallSeg(scene, mats, addCollider, wx, -6.4, wx, -0.9, wallH);
    addWallSeg(scene, mats, addCollider, wx, 2.9, wx, 13.3, wallH);
    addWallSeg(scene, mats, addCollider, wx, 17.1, wx, 22.4, wallH);
  });
  // Cross dividers separating SW/NW and SE/NE rooms
  addWallSeg(scene, mats, addCollider, -13.6, 8.1, -5.2, 8.1, wallH);
  addWallSeg(scene, mats, addCollider, 5.2, 8.1, 13.6, 8.1, wallH);

  // Portal headers, floor glow strips & lit room name signs
  ROOM_SLOTS.forEach((slot) => {
    const info = spec[slot.id];
    if (!info) return;
    const hdr = B.MeshBuilder.CreateBox("rpHdr", { width: 0.30, height: 1.55, depth: 3.9 }, scene);
    hdr.position.set(slot.doorX, 4.35, slot.doorZ); hdr.material = mats.obsidian;
    const strip = B.MeshBuilder.CreateBox("rpStrip", { width: 0.14, height: 0.025, depth: 3.7 }, scene);
    strip.position.set(slot.doorX, 0.015, slot.doorZ); strip.material = accMat;
    [-1.9, 1.9].forEach((oz) => {
      const jamb = B.MeshBuilder.CreateBox("rpJamb", { width: 0.28, height: 3.65, depth: 0.16 }, scene);
      jamb.position.set(slot.doorX, 1.825, slot.doorZ + oz); jamb.material = mats.brass;
    });
    const sign = B.MeshBuilder.CreatePlane(`rs_${floorNum}_${slot.id}`, { width: 3.55, height: 0.72 }, scene);
    sign.position.set(slot.doorX + (slot.side < 0 ? 0.20 : -0.20), 4.18, slot.doorZ);
    sign.rotation.y = slot.side < 0 ? -Math.PI / 2 : Math.PI / 2;
    sign.material = makeRoomSignMat(scene, info.name, accentHex);

    // Subtle luminous floor bounce light pool inviting exploration into each room!
    addFloorGlowPool(scene, roomGlowMat, slot.doorX + slot.side * 1.4, slot.doorZ, 4.2);
    addFloorGlowPool(scene, roomGlowMat, slot.cx, slot.cz, 5.8);

    // Build bespoke animated 3D hero centerpiece for this room!
    buildRoomHeroAsset(scene, mats, customAnims, addCollider, floorNum, info.theme, slot, accentHex, accMat);
  });
}

function buildRoomHeroAsset(scene, mats, customAnims, addCollider, f, theme, slot, accentHex, accMat) {
  const { cx, cz, side } = slot;
  const gx = cx + side * 1.4; // Tucked neatly inside room so walkways stay spacious!

  const makePed = (x, z, h = 0.92, r = 0.65, addGlassCase = true) => {
    // Museum-grade stepped obsidian & walnut vitrine plinth with brass trim collars + glass bell
    const plinth = B.MeshBuilder.CreateCylinder("raBase", { diameterTop: r * 2.15, diameterBottom: r * 2.35, height: 0.16, tessellation: 12 }, scene);
    plinth.position.set(x, 0.08, z); plinth.material = mats.obsidian;
    const p = B.MeshBuilder.CreateCylinder("raPed", { diameterTop: r * 1.72, diameterBottom: r * 1.92, height: h - 0.16, tessellation: 12 }, scene);
    p.position.set(x, 0.16 + (h - 0.16) / 2, z); p.material = mats.walnut;
    const botTrim = B.MeshBuilder.CreateTorus("raBTrim", { diameter: r * 2.18, thickness: 0.038, tessellation: 24 }, scene);
    botTrim.position.set(x, 0.16, z); botTrim.material = mats.brass;
    const cap = B.MeshBuilder.CreateTorus("raCap", { diameter: r * 1.78, thickness: 0.048, tessellation: 24 }, scene);
    cap.position.set(x, h, z); cap.material = mats.brass;
    const glowRing = B.MeshBuilder.CreateTorus("raGlowR", { diameter: r * 1.56, thickness: 0.028, tessellation: 24 }, scene);
    glowRing.position.set(x, h + 0.02, z); glowRing.material = accMat;
    if (addGlassCase) {
      const vitrine = B.MeshBuilder.CreateCylinder("raVitrine", { diameter: r * 1.84, height: 1.75, tessellation: 20, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
      vitrine.position.set(x, h + 0.875, z); vitrine.material = mats.glass;
      const topCap = B.MeshBuilder.CreateCylinder("raTopCap", { diameter: r * 1.9, height: 0.07, tessellation: 20 }, scene);
      topCap.position.set(x, h + 1.76, z); topCap.material = mats.obsidian;
    }
    addCollider(x - r, x + r, z - r, z + r);
  };

  if (theme === "lounge") {
    // Holographic spinning earth/network globe on brass credenza
    const x = cx - 2.3, z = cz + 3.8;
    makePed(x, z, 0.95, 0.55);
    const pivot = new B.TransformNode(`animGlobe_${f}`, scene);
    pivot.position.set(x, 1.85, z);
    const core = B.MeshBuilder.CreateSphere("agCore", { diameter: 0.72, segments: 12 }, scene);
    core.material = mats.glowTeal; core.parent = pivot;
    const ringA = B.MeshBuilder.CreateTorus("agRA", { diameter: 1.05, thickness: 0.03, tessellation: 28 }, scene);
    ringA.rotation.x = Math.PI / 3; ringA.material = mats.brass; ringA.parent = pivot;
    const ringB = B.MeshBuilder.CreateTorus("agRB", { diameter: 0.92, thickness: 0.025, tessellation: 28 }, scene);
    ringB.rotation.z = Math.PI / 4; ringB.material = accMat; ringB.parent = pivot;
    customAnims.push({ kind: "gyro", floor: f, pivot, a: ringA, b: ringB, c: core, baseY: 1.85 });

  } else if (theme === "clean_lab") {
    // Animated Data Filter Funnel Sculpture (dirty -> clean pipeline)
    const x = cx - 2.4, z = cz + 4.4;
    makePed(x, z, 0.85, 0.62);
    const pivot = new B.TransformNode(`animFunnel_${f}`, scene);
    pivot.position.set(x, 1.75, z);
    const r1 = B.MeshBuilder.CreateTorus("afR1", { diameter: 1.25, thickness: 0.04, tessellation: 24 }, scene);
    r1.position.y = 0.36; r1.material = accMat; r1.parent = pivot;
    const r2 = B.MeshBuilder.CreateTorus("afR2", { diameter: 0.88, thickness: 0.04, tessellation: 24 }, scene);
    r2.material = mats.brass; r2.parent = pivot;
    const r3 = B.MeshBuilder.CreateTorus("afR3", { diameter: 0.52, thickness: 0.04, tessellation: 20 }, scene);
    r3.position.y = -0.36; r3.material = mats.glowTeal; r3.parent = pivot;
    const cube = B.MeshBuilder.CreateBox("afCube", { size: 0.28 }, scene);
    cube.material = mats.panelLight; cube.parent = pivot;
    customAnims.push({ kind: "funnel", floor: f, pivot, r1, r2, r3, cube, baseY: 1.75 });

  } else if (theme === "turbine_servers") {
    // 3 spinning industrial cooling turbines behind brass grille rings!
    const x = -13.15, y = 2.65;
    [-3.2, 0.4, 4.0].forEach((tz, ti) => {
      const frame = B.MeshBuilder.CreateTorus("tfFrame", { diameter: 1.7, thickness: 0.14, tessellation: 20 }, scene);
      frame.rotation.z = Math.PI / 2; frame.position.set(x, y, tz); frame.material = mats.brass;
      const hub = new B.TransformNode(`animFan_${f}_${ti}`, scene);
      hub.position.set(x + 0.08, y, tz);
      for (let b = 0; b < 4; b++) {
        const blade = B.MeshBuilder.CreateBox(`fanBl_${ti}_${b}`, { width: 0.05, height: 1.38, depth: 0.22 }, scene);
        blade.rotation.x = (b / 4) * Math.PI * 2;
        blade.material = mats.obsidian; blade.parent = hub;
      }
      const center = B.MeshBuilder.CreateCylinder("fanHub", { diameter: 0.28, height: 0.14, tessellation: 10 }, scene);
      center.rotation.z = Math.PI / 2; center.material = accMat; center.parent = hub;
      customAnims.push({ kind: "fan", floor: f, pivot: hub, speed: 3.8 + ti * 0.7 });
    });

  } else if (theme === "loss_surface") {
    // 3D Gradient Descent Loss Sculpture with rolling glowing amber orb
    const x = cx - 2.2, z = cz + 3.2;
    makePed(x, z, 0.88, 0.78);
    const bowl = B.MeshBuilder.CreateCylinder("lsBowl", { diameterTop: 1.35, diameterBottom: 0.45, height: 0.34, tessellation: 14 }, scene);
    bowl.position.set(x, 1.06, z); bowl.material = mats.steel;
    const pivot = new B.TransformNode(`animLoss_${f}`, scene);
    pivot.position.set(x, 1.34, z);
    const orb = B.MeshBuilder.CreateSphere("lsOrb", { diameter: 0.26, segments: 12 }, scene);
    orb.material = accMat; orb.parent = pivot;
    customAnims.push({ kind: "orbit_drop", floor: f, pivot, orb, baseY: 1.34 });

  } else if (theme === "war_room") {
    // Overhead rotating illuminated executive halo light ring above conference table
    const pivot = new B.TransformNode(`animHalo_${f}`, scene);
    pivot.position.set(cx, 4.9, cz);
    const ring = B.MeshBuilder.CreateTorus("wrHalo", { diameter: 4.4, thickness: 0.10, tessellation: 36 }, scene);
    ring.material = mats.brass; ring.parent = pivot;
    const glow = B.MeshBuilder.CreateTorus("wrGlow", { diameter: 4.2, thickness: 0.04, tessellation: 36 }, scene);
    glow.position.y = -0.06; glow.material = accMat; glow.parent = pivot;
    customAnims.push({ kind: "slow_spin", floor: f, pivot, baseY: 4.9 });

  } else if (theme === "scaling_bench") {
    // Precision lab console with animated oscillating brass caliper dial
    const x = cx + 1.8, z = cz - 2.2;
    makePed(x, z, 0.90, 0.65);
    const plate = B.MeshBuilder.CreateBox("sbPlate", { width: 1.15, height: 0.08, depth: 0.72 }, scene);
    plate.position.set(x, 0.96, z); plate.material = mats.ceramic;
    const needle = B.MeshBuilder.CreateBox("sbNeedle", { width: 0.06, height: 0.85, depth: 0.06 }, scene);
    needle.position.set(x, 1.38, z); needle.material = accMat;
    customAnims.push({ kind: "swing", floor: f, mesh: needle });

  } else if (theme === "dna_helix") {
    // Floating rotating 3D Token Embedding Double Helix!
    const x = cx - 1.2, z = cz;
    makePed(x, z, 0.78, 0.72);
    const pivot = new B.TransformNode(`animHelix_${f}`, scene);
    pivot.position.set(x, 2.35, z);
    const altMat = makeAccentMat(scene, `hlxAlt_${f}`, "#FFD400", 1.1);
    for (let i = 0; i < 10; i++) {
      const ang = i * 0.68;
      const py = -0.95 + i * 0.21;
      const a = B.MeshBuilder.CreateSphere("hlxA", { diameter: 0.16, segments: 8 }, scene);
      a.position.set(Math.cos(ang) * 0.44, py, Math.sin(ang) * 0.44); a.material = accMat; a.parent = pivot;
      const b = B.MeshBuilder.CreateSphere("hlxB", { diameter: 0.16, segments: 8 }, scene);
      b.position.set(-Math.cos(ang) * 0.44, py, -Math.sin(ang) * 0.44); b.material = altMat; b.parent = pivot;
      const rung = B.MeshBuilder.CreateCylinder("hlxR", { diameter: 0.03, height: 0.88, tessellation: 6 }, scene);
      rung.position.y = py; rung.rotation.z = Math.PI / 2; rung.rotation.y = -ang;
      rung.material = mats.brass; rung.parent = pivot;
    }
    customAnims.push({ kind: "helix", floor: f, pivot, baseY: 2.35 });

  } else if (theme === "gyro_pod") {
    // Dual-ring floating cyan gyroscope sculpture
    const x = cx - 2.6, z = cz - 4.0;
    makePed(x, z, 0.86, 0.56);
    const pivot = new B.TransformNode(`animGyro_${f}`, scene);
    pivot.position.set(x, 1.82, z);
    const rA = B.MeshBuilder.CreateTorus("gpRA", { diameter: 1.0, thickness: 0.04, tessellation: 24 }, scene);
    rA.material = accMat; rA.parent = pivot;
    const rB = B.MeshBuilder.CreateTorus("gpRB", { diameter: 0.72, thickness: 0.035, tessellation: 24 }, scene);
    rB.rotation.x = Math.PI / 2; rB.material = mats.brass; rB.parent = pivot;
    const c = B.MeshBuilder.CreatePolyhedron("gpC", { type: 1, size: 0.18 }, scene);
    c.material = mats.panelLight; c.parent = pivot;
    customAnims.push({ kind: "gyro", floor: f, pivot, a: rA, b: rB, c, baseY: 1.82 });

  } else if (theme === "scan_servers") {
    // Sweeping horizontal laser scan bar gliding across server rack faces
    const bar = B.MeshBuilder.CreateBox("scBar", { width: 0.12, height: 0.10, depth: 15.2 }, scene);
    bar.position.set(11.95, 1.4, 6.8);
    bar.material = accMat;
    customAnims.push({ kind: "scan_y", floor: f, mesh: bar, baseY: 1.4 });

  } else if (theme === "centroid_studio") {
    // 3 orbiting centroid polyhedrons rising over a sleek central crystal
    const x = cx + 1.5, z = cz - 2.8;
    makePed(x, z, 0.82, 0.68);
    const pivot = new B.TransformNode(`animCent_${f}`, scene);
    pivot.position.set(x, 1.85, z);
    const center = B.MeshBuilder.CreatePolyhedron("ctC", { type: 1, size: 0.22 }, scene);
    center.material = mats.brass; center.parent = pivot;
    ["#38BDF8", "#FFD400", "#F43F5E"].forEach((col, i) => {
      const a = (i / 3) * Math.PI * 2;
      const o = B.MeshBuilder.CreatePolyhedron(`ctO_${i}`, { type: 2, size: 0.14 }, scene);
      o.position.set(Math.cos(a) * 0.66, 0, Math.sin(a) * 0.66);
      o.material = makeAccentMat(scene, `ctM_${f}_${i}`, col, 1.2); o.parent = pivot;
    });
    customAnims.push({ kind: "helix", floor: f, pivot, baseY: 1.85 });

  } else if (theme === "radar_bay") {
    // Rotating cyber-defense radar dish & glowing sweep beam
    const x = cx - 1.2, z = cz + 2.8;
    makePed(x, z, 0.90, 0.72, false);
    const pivot = new B.TransformNode(`animRadar_${f}`, scene);
    pivot.position.set(x, 1.28, z);
    const ring = B.MeshBuilder.CreateTorus("rdRing", { diameter: 1.6, thickness: 0.05, tessellation: 28 }, scene);
    ring.material = accMat; ring.parent = pivot;
    const arm = B.MeshBuilder.CreateBox("rdArm", { width: 0.08, height: 0.08, depth: 0.82 }, scene);
    arm.position.z = 0.38; arm.material = mats.panelLight; arm.parent = pivot;
    const tip = B.MeshBuilder.CreateSphere("rdTip", { diameter: 0.16, segments: 8 }, scene);
    tip.position.z = 0.78; tip.material = accMat; tip.parent = pivot;
    customAnims.push({ kind: "fan_y", floor: f, pivot, speed: 2.2 });

  } else if (theme === "laser_ops") {
    // Pulsing vertical alert containment light column
    const x = cx - 2.6, z = cz + 3.8;
    makePed(x, z, 0.45, 0.56);
    const col = B.MeshBuilder.CreateCylinder("loCol", { diameter: 0.24, height: 4.8, tessellation: 12 }, scene);
    col.position.set(x, 2.85, z); col.material = accMat;
    customAnims.push({ kind: "pulse_scale", floor: f, mesh: col });

  } else if (theme === "containment") {
    // Heavy cyber quarantine containment core with counter-spinning brass gimbal cages
    const x = cx + 0.6, z = cz;
    makePed(x, z, 0.72, 0.92, false);
    const pivot = new B.TransformNode(`animVaultC_${f}`, scene);
    pivot.position.set(x, 2.18, z);
    const inner = B.MeshBuilder.CreatePolyhedron("vcIn", { type: 1, size: 0.36 }, scene);
    inner.material = accMat; inner.parent = pivot;
    const g1 = B.MeshBuilder.CreateTorus("vcG1", { diameter: 1.55, thickness: 0.07, tessellation: 28 }, scene);
    g1.material = mats.brass; g1.parent = pivot;
    const g2 = B.MeshBuilder.CreateTorus("vcG2", { diameter: 1.18, thickness: 0.06, tessellation: 28 }, scene);
    g2.rotation.x = Math.PI / 2; g2.material = mats.steel; g2.parent = pivot;
    customAnims.push({ kind: "gyro", floor: f, pivot, a: g1, b: g2, c: inner, baseY: 2.18 });

  } else if (theme === "eq_lab") {
    // 7 animated telemetry equalizer spectrum bars above forensics console!
    const x = cx + 1.8, z = cz - 2.0;
    const base = B.MeshBuilder.CreateBox("eqBase", { width: 2.6, height: 0.90, depth: 0.75 }, scene);
    base.position.set(x, 0.45, z); base.material = mats.obsidian;
    addCollider(x - 1.35, x + 1.35, z - 0.45, z + 0.45);
    const bars = [];
    for (let i = 0; i < 7; i++) {
      const b = B.MeshBuilder.CreateBox(`eqBar_${i}`, { width: 0.22, height: 1.0, depth: 0.22 }, scene);
      b.position.set(x - 0.96 + i * 0.32, 1.45, z);
      b.material = i % 2 === 0 ? accMat : mats.glowAmber;
      bars.push(b);
    }
    customAnims.push({ kind: "eq", floor: f, bars, baseY: 0.92 });

  } else if (theme === "archive") {
    // Floating golden founders manuscript cube over obsidian archive plinth
    const x = cx - 1.4, z = cz + 0.6;
    makePed(x, z, 0.92, 0.62);
    const pivot = new B.TransformNode(`animCube_${f}`, scene);
    pivot.position.set(x, 1.85, z);
    const cube = B.MeshBuilder.CreateBox("arCube", { size: 0.48 }, scene);
    cube.rotation.set(0.6, 0.4, 0.3); cube.material = mats.brass; cube.parent = pivot;
    const halo = B.MeshBuilder.CreateTorus("arHalo", { diameter: 0.95, thickness: 0.03, tessellation: 24 }, scene);
    halo.material = accMat; halo.parent = pivot;
    customAnims.push({ kind: "helix", floor: f, pivot, baseY: 1.85 });

  } else if (theme === "armillary") {
    // Brass observatory celestial armillary sphere rotating slowly near the glass
    const x = cx - 1.2, z = cz;
    makePed(x, z, 0.88, 0.72, false);
    const pivot = new B.TransformNode(`animArm_${f}`, scene);
    pivot.position.set(x, 2.05, z);
    const r1 = B.MeshBuilder.CreateTorus("amR1", { diameter: 1.55, thickness: 0.05, tessellation: 32 }, scene);
    r1.material = mats.brass; r1.parent = pivot;
    const r2 = B.MeshBuilder.CreateTorus("amR2", { diameter: 1.22, thickness: 0.04, tessellation: 28 }, scene);
    r2.rotation.x = Math.PI / 3; r2.material = accMat; r2.parent = pivot;
    const sun = B.MeshBuilder.CreateSphere("amSun", { diameter: 0.30, segments: 12 }, scene);
    sun.material = mats.glowAmber; sun.parent = pivot;
    customAnims.push({ kind: "gyro", floor: f, pivot, a: r1, b: r2, c: sun, baseY: 2.05 });

  } else if (theme === "quantum") {
    // 3-tier quantum chandelier array above stepped mirror plinth!
    const x = gx - 1.0, z = cz - 0.6;
    makePed(x, z, 0.65, 0.85, false);
    const pivot = new B.TransformNode(`animQuant_${f}`, scene);
    pivot.position.set(x, 2.6, z);
    const r1 = B.MeshBuilder.CreateTorus("qtR1", { diameter: 1.9, thickness: 0.06, tessellation: 32 }, scene);
    r1.rotation.x = Math.PI / 2; r1.material = accMat; r1.parent = pivot;
    const r2 = B.MeshBuilder.CreateTorus("qtR2", { diameter: 1.35, thickness: 0.05, tessellation: 28 }, scene);
    r2.rotation.z = Math.PI / 4; r2.material = mats.glowTeal; r2.parent = pivot;
    const core = B.MeshBuilder.CreatePolyhedron("qtCore", { type: 2, size: 0.32 }, scene);
    core.material = mats.brass; core.parent = pivot;
    customAnims.push({ kind: "gyro", floor: f, pivot, a: r1, b: r2, c: core, baseY: 2.6 });
  }
}

/** Updates only the live animations belonging to the currently active floor! */
export function updateRoomAnimations(customAnims, activeFloor, t, dt) {
  for (let i = 0; i < customAnims.length; i++) {
    const a = customAnims[i];
    if (a.floor !== activeFloor) continue;
    if (a.kind === "fan") {
      a.pivot.rotation.x += dt * a.speed;
    } else if (a.kind === "fan_y") {
      a.pivot.rotation.y += dt * a.speed;
    } else if (a.kind === "slow_spin") {
      a.pivot.rotation.y += dt * 0.62;
      a.pivot.position.y = a.baseY + Math.sin(t * 1.45) * 0.09;
    } else if (a.kind === "gyro") {
      a.a.rotation.y += dt * 1.15; a.a.rotation.x += dt * 0.58;
      a.b.rotation.z -= dt * 1.42; a.b.rotation.y += dt * 0.45;
      a.c.rotation.y -= dt * 1.85; a.c.rotation.x += dt * 0.90;
      const breath = 1.0 + Math.sin(t * 3.1) * 0.06;
      a.c.scaling.setAll(breath);
      a.pivot.position.y = a.baseY + Math.sin(t * 2.1) * 0.14;
      a.pivot.position.x += Math.sin(t * 1.3) * dt * 0.02;
    } else if (a.kind === "funnel") {
      a.pivot.rotation.y += dt * 1.25;
      a.r1.scaling.setAll(0.94 + Math.sin(t * 3.2) * 0.08);
      a.r2.scaling.setAll(0.94 + Math.sin(t * 3.2 + 1.0) * 0.09);
      a.r3.scaling.setAll(0.94 + Math.sin(t * 3.2 + 2.0) * 0.10);
      a.cube.position.y = Math.sin(t * 3.4) * 0.46;
      a.cube.rotation.x += dt * 2.6;
      a.cube.rotation.y += dt * 1.8;
    } else if (a.kind === "orbit_drop") {
      const ang = t * 2.4;
      const rad = 0.18 + (0.5 + 0.5 * Math.sin(t * 1.25)) * 0.38;
      a.orb.position.set(Math.cos(ang) * rad, Math.pow(rad, 1.4) * 1.05, Math.sin(ang) * rad);
      a.orb.scaling.setAll(0.88 + Math.sin(t * 5.0) * 0.18);
    } else if (a.kind === "helix") {
      a.pivot.rotation.y += dt * 1.05;
      a.pivot.position.y = a.baseY + Math.sin(t * 1.9) * 0.16;
      const hs = 0.96 + Math.sin(t * 2.6) * 0.05;
      a.pivot.scaling.set(hs, 1.0 + Math.cos(t * 2.6) * 0.04, hs);
    } else if (a.kind === "scan_y") {
      a.mesh.position.y = a.baseY + Math.sin(t * 2.1) * 1.18;
    } else if (a.kind === "swing") {
      a.mesh.rotation.z = Math.sin(t * 3.1) * 0.62;
    } else if (a.kind === "pulse_scale") {
      const s = 0.72 + (0.5 + 0.5 * Math.sin(t * 5.6)) * 0.48;
      a.mesh.scaling.set(s, 1, s);
    } else if (a.kind === "eq") {
      for (let k = 0; k < a.bars.length; k++) {
        const h = 0.22 + (0.5 + 0.5 * Math.sin(t * 6.2 + k * 0.78)) * 1.72;
        a.bars[k].scaling.y = h;
        a.bars[k].position.y = a.baseY + h * 0.5;
      }
    } else if (a.kind === "chevrons") {
      const pulsePhase = (t * 4.2) % 7.0;
      for (let k = 0; k < a.meshes.length; k++) {
        const cm = a.meshes[k];
        const dist = Math.abs(cm.idx - pulsePhase);
        const s = 0.88 + Math.max(0, 1 - dist * 0.52) * 0.52;
        cm.mesh.scaling.set(s, 1, s);
      }
    } else if (a.kind === "token") {
      if (a.mesh && a.mesh.isEnabled()) {
        a.mesh.rotation.y += dt * 2.8;
        a.mesh.rotation.x = Math.sin(t * 2.2) * 0.22;
        a.mesh.position.y = a.baseY + Math.sin(t * 3.4) * 0.16;
      }
    }
  }
}
