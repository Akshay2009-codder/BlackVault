// High-Craft Architectural Office Interiors & GLB Prop Instancer (Babylon.js)
// Inspired by Yashrajdesai99/BlackVault: walnut+brass+glass room partitions,
// instanced gaming_setup_opt.glb rigs (desk + chair + curved monitor + PC tower),
// rigged animated indoor_plant.glb plants, ergonomic chairs, espresso lounge bar,
// acoustic focus pods, glass ML whiteboards, floor glow pools & hero sculptures.

import { bvLoadAssetContainerAsync } from "../pbrSynth.js";

const B = window.BABYLON;

export function makeAccentGlowMat(scene, name, hex, power = 1.2) {
  const m = new B.PBRMaterial(name, scene);
  m.albedoColor = B.Color3.FromHexString(hex);
  m.emissiveColor = B.Color3.FromHexString(hex).scale(power);
  m.roughness = 0.22;
  return m;
}

export function makeFloorGlowMat(scene, hex, alpha = 0.30) {
  const key = `fGlow_${hex}_${Math.round(alpha * 100)}`;
  const tex = new B.DynamicTexture(key, { width: 128, height: 128 }, scene, true);
  const ctx = tex.getContext();
  const c = B.Color3.FromHexString(hex);
  const r = Math.round(c.r * 255), g = Math.round(c.g * 255), b = Math.round(c.b * 255);
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, `rgba(${r},${g},${b},${alpha})`);
  grad.addColorStop(0.45, `rgba(${r},${g},${b},${alpha * 0.42})`);
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  tex.hasAlpha = true;
  tex.update();
  const mat = new B.StandardMaterial(`${key}_m`, scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.opacityTexture = tex;
  mat.emissiveColor = c.scale(0.95);
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  mat.alphaMode = B.Constants.ALPHA_ADD;
  mat.zOffset = -2;
  return mat;
}

export function addFloorGlowPool(scene, parent, glowMat, x, z, size = 4.6) {
  const p = B.MeshBuilder.CreatePlane("raPool", { size }, scene);
  p.rotation.x = Math.PI / 2;
  p.position.set(x, 0.108, z);
  p.material = glowMat;
  p.isPickable = false;
  p.parent = parent;
  return p;
}

export function makeRoomSignMat(scene, label, accentHex) {
  const tex = new B.DynamicTexture(`rSign_${label}`, { width: 512, height: 104 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#0E0F14";
  ctx.fillRect(0, 0, 512, 104);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 6);
  ctx.fillRect(0, 98, 512, 6);
  ctx.fillRect(0, 6, 8, 92);
  ctx.fillRect(504, 6, 8, 92);
  ctx.fillStyle = "#F2EDE4";
  ctx.font = "800 30px 'Archivo', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label.toUpperCase(), 256, 62, 470);
  tex.update();
  const mat = new B.StandardMaterial(`rSignMat_${label}`, scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.emissiveColor = new B.Color3(0.92, 0.92, 0.92);
  mat.backFaceCulling = false;
  return mat;
}

function makeMenuBoardMat(scene) {
  const tex = new B.DynamicTexture("heistMenuBoard", { width: 512, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#11171F";
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = "#D4A84F";
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 240);
  ctx.fillStyle = "#D4A84F";
  ctx.font = "700 24px 'Archivo', sans-serif";
  ctx.fillText("BREW BAR  ·  FLOOR 01", 32, 46);
  const items = [["ESPRESSO", "4.0"], ["FLAT WHITE", "5.5"], ["MATCHA LATTE", "6.0"], ["COLD BREW", "5.0"], ["POUR OVER", "6.5"], ["CORTADO", "4.5"]];
  items.forEach(([name, price], i) => {
    const x = i % 2 === 0 ? 32 : 272;
    const y = 104 + Math.floor(i / 2) * 50;
    ctx.fillStyle = "#E2E8F0";
    ctx.font = "600 18px 'JetBrains Mono', monospace";
    ctx.fillText(name, x, y);
    ctx.fillStyle = "#2DD4BF";
    ctx.fillText(price, x + 168, y);
  });
  tex.update();
  const mat = new B.StandardMaterial("heistMenuMat", scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.emissiveColor = new B.Color3(0.85, 0.85, 0.85);
  return mat;
}

function makeWhiteboardMat(scene, topic = "clean") {
  const tex = new B.DynamicTexture(`wbTex_${topic}`, { width: 512, height: 320 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#F5F2EB";
  ctx.fillRect(0, 0, 512, 320);
  ctx.fillStyle = "#0E0E0E";
  ctx.fillRect(0, 0, 512, 46);
  ctx.fillStyle = "#FFD400";
  ctx.font = "800 20px 'Archivo', sans-serif";
  const titles = {
    clean: "PIPELINE · DATA CLEANING RULES",
    gradient: "LAB 02 · GRADIENT DESCENT CURVE",
    kmeans: "LAB 03 · K-MEANS CLUSTERING",
    sec: "SOC · ANOMALY THRESHOLD LOG",
  };
  ctx.fillText(titles[topic] || titles.clean, 22, 30);

  if (topic === "gradient") {
    ctx.strokeStyle = "#0E0E0E"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(54, 78); ctx.lineTo(54, 266); ctx.lineTo(466, 266); ctx.stroke();
    ctx.strokeStyle = "#0F766E"; ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const px = 68 + i * 9.5;
      const t = (i - 22) / 14;
      const py = 246 - t * t * 60;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = "#D97706";
    [[118, 184], [164, 219], [220, 240], [278, 246]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    });
  } else if (topic === "kmeans") {
    [["#0F766E", 124, 152], ["#D97706", 310, 128], ["#2563EB", 374, 224]].forEach(([col, cx, cy]) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.arc(cx, cy, 46, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = col;
      [[-18, -14], [16, -20], [8, 18], [-22, 12]].forEach(([ox, oy]) => {
        ctx.beginPath(); ctx.arc(cx + ox, cy + oy, 6, 0, Math.PI * 2); ctx.fill();
      });
    });
  } else if (topic === "sec") {
    ctx.fillStyle = "#E11D48";
    [40, 62, 54, 145, 48, 72, 168, 52, 44].forEach((h, i) => {
      ctx.fillRect(46 + i * 48, 260 - h, 28, h);
    });
    ctx.strokeStyle = "#0E0E0E"; ctx.lineWidth = 2.5; ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.moveTo(30, 155); ctx.lineTo(480, 155); ctx.stroke();
  } else {
    ["1. Drop rows where record is None", "2. Impute negative salaries → mean", "3. Trim spaces: name.strip()", "4. Scale features to [0, 1]"].forEach((l, i) => {
      ctx.fillStyle = "#1E293B";
      ctx.font = "600 19px 'JetBrains Mono', monospace";
      ctx.fillText(l, 38, 106 + i * 44);
    });
  }
  tex.update();
  const mat = new B.StandardMaterial(`wbMat_${topic}`, scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.emissiveColor = new B.Color3(0.45, 0.45, 0.45);
  return mat;
}

/** Walnut base + brushed brass mid-rail + glass wall + obsidian top cap (matches Yashraj HQ!). */
export function buildFramedPartition(scene, parent, mats, fObj, x1, z1, x2, z2, h = 3.4, signLabel = null, accentHex = "#D4A84F") {
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (len < 0.25) return;
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const ang = Math.atan2(x2 - x1, z2 - z1);
  const g = new B.TransformNode("fpWall", scene);
  g.position.set(cx, 0, cz);
  g.rotation.y = ang;
  g.parent = parent;

  const base = B.MeshBuilder.CreateBox("rpBase", { width: 0.22, height: 1.02, depth: len }, scene);
  base.position.y = 0.51; base.material = mats.walnut; base.parent = g;
  const trim = B.MeshBuilder.CreateBox("rpTrim", { width: 0.26, height: 0.06, depth: len + 0.02 }, scene);
  trim.position.y = 1.04; trim.material = mats.gold; trim.parent = g;
  const glass = B.MeshBuilder.CreateBox("rpGl", { width: 0.06, height: h - 1.56, depth: len }, scene);
  glass.position.y = 1.06 + (h - 1.56) / 2; glass.material = mats.intGlass; glass.parent = g;
  const cap = B.MeshBuilder.CreateBox("rpCap", { width: 0.26, height: 0.48, depth: len + 0.04 }, scene);
  cap.position.y = h - 0.24; cap.material = mats.obsidian; cap.parent = g;

  [-len / 2, len / 2].forEach((oz) => {
    const post = B.MeshBuilder.CreateBox("rpPost", { width: 0.28, height: h, depth: 0.16 }, scene);
    post.position.set(0, h / 2, oz); post.material = mats.gold; post.parent = g;
  });

  if (signLabel) {
    const sign = B.MeshBuilder.CreatePlane("rpSign", { width: Math.min(3.2, len * 0.85), height: 0.62 }, scene);
    sign.position.set(0.16, h + 0.04, 0);
    sign.rotation.y = -Math.PI / 2;
    sign.material = makeRoomSignMat(scene, signLabel, accentHex);
    sign.parent = g;
  }

  // Register axis-aligned collision + vision cover box
  const c = Math.abs(Math.cos(ang)), s = Math.abs(Math.sin(ang));
  const ex = Math.max(0.18, c * 0.16 + s * (len / 2));
  const ez = Math.max(0.18, s * 0.16 + c * (len / 2));
  const box = { minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, height: h };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/** Realistic ergonomic office / conference chair (5-star caster base, armrests, curved back!). */
export function buildErgonomicChair(scene, parent, mats, x, z, rotY = 0, cushionMat = null) {
  const g = new B.TransformNode("ergoChair", scene);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  g.parent = parent;
  const seatM = cushionMat || mats.fabric;

  // 5-star chrome base + caster wheels
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = B.MeshBuilder.CreateBox("chLeg", { width: 0.05, height: 0.04, depth: 0.34 }, scene);
    arm.position.set(Math.sin(a) * 0.16, 0.08, Math.cos(a) * 0.16);
    arm.rotation.y = a; arm.material = mats.chrome; arm.parent = g;
    const wh = B.MeshBuilder.CreateCylinder("chWh", { diameter: 0.06, height: 0.04, tessellation: 8 }, scene);
    wh.rotation.z = Math.PI / 2;
    wh.position.set(Math.sin(a) * 0.31, 0.03, Math.cos(a) * 0.31);
    wh.material = mats.obsidian; wh.parent = g;
  }
  const stem = B.MeshBuilder.CreateCylinder("chStem", { diameter: 0.07, height: 0.38, tessellation: 10 }, scene);
  stem.position.y = 0.27; stem.material = mats.obsidian; stem.parent = g;
  const seat = B.MeshBuilder.CreateBox("chSeat", { width: 0.56, height: 0.09, depth: 0.54 }, scene);
  seat.position.y = 0.48; seat.material = seatM; seat.parent = g;
  const back = B.MeshBuilder.CreateBox("chBack", { width: 0.52, height: 0.62, depth: 0.08 }, scene);
  back.position.set(0, 0.84, -0.24); back.rotation.x = -0.10; back.material = seatM; back.parent = g;
  const headR = B.MeshBuilder.CreateBox("chHead", { width: 0.30, height: 0.14, depth: 0.07 }, scene);
  headR.position.set(0, 1.22, -0.27); headR.material = mats.leather; headR.parent = g;
  [-0.29, 0.29].forEach((sx) => {
    const post = B.MeshBuilder.CreateBox("chAP", { width: 0.04, height: 0.22, depth: 0.05 }, scene);
    post.position.set(sx, 0.58, -0.02); post.material = mats.chrome; post.parent = g;
    const pad = B.MeshBuilder.CreateBox("chPad", { width: 0.07, height: 0.035, depth: 0.26 }, scene);
    pad.position.set(sx, 0.70, 0.04); pad.material = mats.obsidian; pad.parent = g;
  });
}

/** Walnut bookcase filled with colored binders, books & ceramic accents. */
export function buildBookshelf(scene, parent, mats, fObj, x, z, rotY = 0) {
  const g = new B.TransformNode("bookshelf", scene);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  g.parent = parent;

  const body = B.MeshBuilder.CreateBox("bsB", { width: 2.4, height: 2.25, depth: 0.44 }, scene);
  body.position.y = 1.125; body.material = mats.walnut; body.parent = g;
  [0.50, 1.02, 1.54, 2.04].forEach((sy) => {
    const sh = B.MeshBuilder.CreateBox("bsS", { width: 2.28, height: 0.05, depth: 0.46 }, scene);
    sh.position.y = sy; sh.material = mats.obsidian; sh.parent = g;
  });
  const cols = [mats.tealGlow, mats.gold, mats.ceramic, mats.skyGlow];
  for (let i = 0; i < 6; i++) {
    const b1 = B.MeshBuilder.CreateBox("bsBk", { width: 0.16, height: 0.34, depth: 0.26 }, scene);
    b1.position.set(-0.82 + i * 0.32, 1.22, -0.04); b1.material = cols[i % cols.length]; b1.parent = g;
    const b2 = B.MeshBuilder.CreateBox("bsBk2", { width: 0.15, height: 0.30, depth: 0.24 }, scene);
    b2.position.set(-0.74 + i * 0.28, 1.72, -0.04); b2.material = cols[(i + 2) % cols.length]; b2.parent = g;
  }
  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const ex = c * 1.24 + s * 0.26, ez = s * 1.24 + c * 0.26;
  const box = { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 2.25 };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/** Espresso Lounge Bar (walnut counter, ceramic top, chrome machine, menu board, stools, cloche). */
export function buildCoffeeLoungeBar(scene, parent, mats, fObj, x, z, rotY = 0) {
  const g = new B.TransformNode("coffeeBar", scene);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  g.parent = parent;

  const cab = B.MeshBuilder.CreateBox("cbCab", { width: 1.0, height: 0.96, depth: 4.2 }, scene);
  cab.position.y = 0.48; cab.material = mats.walnut; cab.parent = g;
  const top = B.MeshBuilder.CreateBox("cbTop", { width: 1.18, height: 0.08, depth: 4.4 }, scene);
  top.position.y = 0.98; top.material = mats.ceramic; top.parent = g;
  const mach = B.MeshBuilder.CreateBox("cbMach", { width: 0.52, height: 0.46, depth: 0.80 }, scene);
  mach.position.set(0.05, 1.24, -0.8); mach.material = mats.chrome; mach.parent = g;
  const back = B.MeshBuilder.CreateBox("cbBack", { width: 0.08, height: 2.5, depth: 4.2 }, scene);
  back.position.set(1.22, 2.2, 0); back.material = mats.obsidian; back.parent = g;
  const menu = B.MeshBuilder.CreatePlane("cbMenu", { width: 2.7, height: 1.35 }, scene);
  menu.position.set(1.16, 2.9, 0); menu.rotation.y = Math.PI / 2;
  menu.material = makeMenuBoardMat(scene); menu.parent = g;
  // Floating mug shelf + mugs + pastry glass cloche
  const shelf = B.MeshBuilder.CreateBox("cbSh", { width: 0.34, height: 0.06, depth: 3.1 }, scene);
  shelf.position.set(1.02, 1.98, 0); shelf.material = mats.walnut; shelf.parent = g;
  [-1.0, -0.45, 0.1, 0.65, 1.15].forEach((mz) => {
    const mug = B.MeshBuilder.CreateCylinder("cbMug", { diameter: 0.11, height: 0.14 }, scene);
    mug.position.set(1.0, 2.08, mz); mug.material = mats.ceramic; mug.parent = g;
    const bulb = B.MeshBuilder.CreateSphere("cbBulb", { diameter: 0.14 }, scene);
    bulb.position.set(-0.15, 2.9, mz * 0.95); bulb.material = mats.amberGlow; bulb.parent = g;
  });
  const tray = B.MeshBuilder.CreateCylinder("clTray", { diameter: 0.42, height: 0.03 }, scene);
  tray.position.set(-0.1, 1.04, 1.1); tray.material = mats.gold; tray.parent = g;
  const dome = B.MeshBuilder.CreateSphere("clDome", { diameter: 0.36, slice: 0.55 }, scene);
  dome.position.set(-0.1, 1.05, 1.1); dome.material = mats.intGlass; dome.parent = g;
  // 3 leather & steel bar stools
  [-1.25, 0, 1.25].forEach((sz) => {
    const seat = B.MeshBuilder.CreateCylinder("stSeat", { diameter: 0.44, height: 0.07 }, scene);
    seat.position.set(-1.0, 0.72, sz); seat.material = mats.leather; seat.parent = g;
    const leg = B.MeshBuilder.CreateCylinder("stLeg", { diameter: 0.055, height: 0.70 }, scene);
    leg.position.set(-1.0, 0.35, sz); leg.material = mats.chrome; leg.parent = g;
  });

  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const ex = c * 1.35 + s * 2.25, ez = s * 1.35 + c * 2.25;
  const box = { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 2.2 };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/** Modern glass & walnut acoustic phone/focus pod. */
export function buildAcousticFocusPod(scene, parent, mats, fObj, x, z, rotY = 0) {
  const g = new B.TransformNode("focusPod", scene);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  g.parent = parent;

  const plinth = B.MeshBuilder.CreateBox("fpBase", { width: 1.8, height: 0.08, depth: 1.5 }, scene);
  plinth.position.y = 0.04; plinth.material = mats.obsidian; plinth.parent = g;
  const roof = B.MeshBuilder.CreateBox("fpRoof", { width: 1.86, height: 0.16, depth: 1.56 }, scene);
  roof.position.y = 2.46; roof.material = mats.obsidian; roof.parent = g;
  const trim = B.MeshBuilder.CreateBox("fpTrim", { width: 1.88, height: 0.04, depth: 0.06 }, scene);
  trim.position.set(0, 2.38, -0.76); trim.material = mats.amberGlow; trim.parent = g;
  const back = B.MeshBuilder.CreateBox("fpBack", { width: 1.8, height: 2.38, depth: 0.12 }, scene);
  back.position.set(0, 1.24, 0.70); back.material = mats.walnut; back.parent = g;
  [-0.86, 0.86].forEach((sx) => {
    const wall = B.MeshBuilder.CreateBox("fpSide", { width: 0.08, height: 2.38, depth: 1.46 }, scene);
    wall.position.set(sx, 1.24, 0); wall.material = mats.obsidian; wall.parent = g;
  });
  const door = B.MeshBuilder.CreateBox("fpDoor", { width: 1.64, height: 2.28, depth: 0.04 }, scene);
  door.position.set(0, 1.22, -0.74); door.material = mats.intGlass; door.parent = g;
  const desk = B.MeshBuilder.CreateBox("fpDesk", { width: 1.48, height: 0.06, depth: 0.44 }, scene);
  desk.position.set(0, 0.92, 0.42); desk.material = mats.walnut; desk.parent = g;
  const stool = B.MeshBuilder.CreateCylinder("fpStool", { diameter: 0.42, height: 0.56 }, scene);
  stool.position.set(0, 0.34, -0.05); stool.material = mats.fabric; stool.parent = g;

  const box = { minX: x - 0.95, maxX: x + 0.95, minZ: z - 0.85, maxZ: z + 0.85, height: 2.5 };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/** Mobile glass dry-erase ML whiteboard. */
export function buildGlassWhiteboardStand(scene, parent, mats, fObj, x, z, rotY = 0, topic = "clean") {
  const g = new B.TransformNode("wbStand", scene);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  g.parent = parent;
  [-0.95, 0.95].forEach((lx) => {
    const leg = B.MeshBuilder.CreateBox("wbLeg", { width: 0.06, height: 2.0, depth: 0.06 }, scene);
    leg.position.set(lx, 1.0, 0); leg.material = mats.chrome; leg.parent = g;
    const foot = B.MeshBuilder.CreateBox("wbFt", { width: 0.08, height: 0.05, depth: 0.55 }, scene);
    foot.position.set(lx, 0.03, 0); foot.material = mats.obsidian; foot.parent = g;
  });
  const panel = B.MeshBuilder.CreateBox("wbBoard", { width: 1.88, height: 1.18, depth: 0.04 }, scene);
  panel.position.set(0, 1.42, 0); panel.material = mats.obsidian; panel.parent = g;
  const face = B.MeshBuilder.CreatePlane("wbFace", { width: 1.80, height: 1.10 }, scene);
  face.position.set(0, 1.42, -0.025); face.material = makeWhiteboardMat(scene, topic); face.parent = g;
  const face2 = B.MeshBuilder.CreatePlane("wbFace2", { width: 1.80, height: 1.10 }, scene);
  face2.position.set(0, 1.42, 0.025); face2.rotation.y = Math.PI; face2.material = face.material; face2.parent = g;

  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const ex = c * 1.0 + s * 0.25, ez = s * 1.0 + c * 0.25;
  const box = { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 2.0 };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/** Warm brass arc floor lamp beside lounge seating. */
export function buildArcFloorLamp(scene, parent, mats, x, z) {
  const g = new B.TransformNode("arcLamp", scene);
  g.position.set(x, 0, z);
  g.parent = parent;
  const foot = B.MeshBuilder.CreateCylinder("flF", { diameter: 0.52, height: 0.06 }, scene);
  foot.position.y = 0.03; foot.material = mats.gold; foot.parent = g;
  const pole = B.MeshBuilder.CreateCylinder("flP", { diameter: 0.045, height: 2.35 }, scene);
  pole.position.y = 1.18; pole.material = mats.gold; pole.parent = g;
  const arm = B.MeshBuilder.CreateBox("flA", { width: 0.85, height: 0.04, depth: 0.04 }, scene);
  arm.position.set(0.42, 2.35, 0); arm.material = mats.gold; arm.parent = g;
  const shade = B.MeshBuilder.CreateCylinder("flS", { diameterTop: 0.24, diameterBottom: 0.48, height: 0.28 }, scene);
  shade.position.set(0.82, 2.18, 0); shade.material = mats.obsidian; shade.parent = g;
  const bulb = B.MeshBuilder.CreateSphere("flB", { diameter: 0.16 }, scene);
  bulb.position.set(0.82, 2.06, 0); bulb.material = mats.amberGlow; bulb.parent = g;
}

/** Botanical fanned-leaf planter (looks great alongside instanced indoor_plant.glb!). */
export function buildBotanicalPlanter(scene, parent, mats, x, z, idx = 0) {
  const g = new B.TransformNode(`botPlanter_${idx}`, scene);
  g.position.set(x, 0, z);
  g.parent = parent;
  const pot = B.MeshBuilder.CreateBox("bpPot", { width: 0.88, height: 0.64, depth: 0.88 }, scene);
  pot.position.y = 0.32; pot.material = idx % 2 === 0 ? mats.walnut : mats.ceramic; pot.parent = g;
  const collar = B.MeshBuilder.CreateBox("bpCol", { width: 0.94, height: 0.05, depth: 0.94 }, scene);
  collar.position.y = 0.64; collar.material = mats.gold; collar.parent = g;
  for (let f = 0; f < 10; f++) {
    const ang = (f / 10) * Math.PI * 2 + idx * 0.7;
    const tilt = 0.26 + (f % 3) * 0.22;
    const len = 0.68 + (f % 3) * 0.26;
    const blade = B.MeshBuilder.CreateBox("bpLeaf", { width: 0.14, height: len, depth: 0.02 }, scene);
    blade.position.set(Math.cos(ang) * len * 0.38 * Math.sin(tilt), 0.64 + len * 0.48 * Math.cos(tilt), Math.sin(ang) * len * 0.38 * Math.sin(tilt));
    blade.rotation.y = -ang + Math.PI / 2;
    blade.rotation.x = tilt;
    blade.material = f % 2 === 0 ? mats.leafLight : mats.leafDark;
    blade.parent = g;
  }
}

/** Museum-grade vitrine hero centerpiece with animated sculpture per floor! */
export function buildHeroCenterpiece(scene, parent, mats, fObj, theme, x, z, accentHex) {
  const accMat = makeAccentGlowMat(scene, `heroAcc_${theme}_${x}`, accentHex, 1.3);
  const g = new B.TransformNode(`hero_${theme}`, scene);
  g.position.set(x, 0, z);
  g.parent = parent;

  const plinth = B.MeshBuilder.CreateCylinder("raBase", { diameterTop: 1.48, diameterBottom: 1.62, height: 0.16, tessellation: 14 }, scene);
  plinth.position.y = 0.08; plinth.material = mats.obsidian; plinth.parent = g;
  const ped = B.MeshBuilder.CreateCylinder("raPed", { diameterTop: 1.18, diameterBottom: 1.32, height: 0.78, tessellation: 14 }, scene);
  ped.position.y = 0.55; ped.material = mats.walnut; ped.parent = g;
  const trim = B.MeshBuilder.CreateTorus("raCap", { diameter: 1.24, thickness: 0.04, tessellation: 24 }, scene);
  trim.position.y = 0.94; trim.material = mats.gold; trim.parent = g;
  const glowR = B.MeshBuilder.CreateTorus("raGlowR", { diameter: 1.08, thickness: 0.025, tessellation: 24 }, scene);
  glowR.position.y = 0.96; glowR.material = accMat; glowR.parent = g;
  const vitrine = B.MeshBuilder.CreateCylinder("raVitrine", { diameter: 1.28, height: 1.65, tessellation: 20, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
  vitrine.position.y = 1.78; vitrine.material = mats.intGlass; vitrine.parent = g;

  const pivot = new B.TransformNode(`heroPivot_${theme}`, scene);
  pivot.position.y = 1.78;
  pivot.parent = g;

  if (theme === "globe") {
    const core = B.MeshBuilder.CreateSphere("hCore", { diameter: 0.62, segments: 12 }, scene);
    core.material = mats.tealGlow; core.parent = pivot;
    const rA = B.MeshBuilder.CreateTorus("hRA", { diameter: 0.92, thickness: 0.03, tessellation: 24 }, scene);
    rA.rotation.x = Math.PI / 3; rA.material = mats.gold; rA.parent = pivot;
    const rB = B.MeshBuilder.CreateTorus("hRB", { diameter: 0.80, thickness: 0.025, tessellation: 24 }, scene);
    rB.rotation.z = Math.PI / 4; rB.material = accMat; rB.parent = pivot;
  } else if (theme === "helix") {
    for (let i = 0; i < 8; i++) {
      const a = i * 0.78, py = -0.68 + i * 0.19;
      const s1 = B.MeshBuilder.CreateSphere("hx1", { diameter: 0.13, segments: 8 }, scene);
      s1.position.set(Math.cos(a) * 0.34, py, Math.sin(a) * 0.34); s1.material = accMat; s1.parent = pivot;
      const s2 = B.MeshBuilder.CreateSphere("hx2", { diameter: 0.13, segments: 8 }, scene);
      s2.position.set(-Math.cos(a) * 0.34, py, -Math.sin(a) * 0.34); s2.material = mats.gold; s2.parent = pivot;
      const rung = B.MeshBuilder.CreateCylinder("hxr", { diameter: 0.024, height: 0.68, tessellation: 6 }, scene);
      rung.position.y = py; rung.rotation.z = Math.PI / 2; rung.rotation.y = -a; rung.material = mats.chrome; rung.parent = pivot;
    }
  } else if (theme === "quantum") {
    const c = B.MeshBuilder.CreatePolyhedron("qCore", { type: 1, size: 0.28 }, scene);
    c.material = accMat; c.parent = pivot;
    const r1 = B.MeshBuilder.CreateTorus("qR1", { diameter: 0.96, thickness: 0.045, tessellation: 28 }, scene);
    r1.material = mats.gold; r1.parent = pivot;
    const r2 = B.MeshBuilder.CreateTorus("qR2", { diameter: 0.72, thickness: 0.04, tessellation: 24 }, scene);
    r2.rotation.x = Math.PI / 2; r2.material = mats.skyGlow; r2.parent = pivot;
  } else {
    const c = B.MeshBuilder.CreatePolyhedron("pCore", { type: 2, size: 0.26 }, scene);
    c.material = accMat; c.parent = pivot;
    const r1 = B.MeshBuilder.CreateTorus("pR1", { diameter: 0.88, thickness: 0.035, tessellation: 24 }, scene);
    r1.rotation.x = Math.PI / 3; r1.material = mats.gold; r1.parent = pivot;
  }

  fObj.heroAnims.push({ pivot, baseY: 1.78 });
  addFloorGlowPool(scene, parent, makeFloorGlowMat(scene, accentHex, 0.28), x, z, 3.8);
  const box = { minX: x - 0.82, maxX: x + 0.82, minZ: z - 0.82, maxZ: z + 0.82, height: 2.5 };
  fObj.colliders.push(box);
  fObj.coverBoxes.push(box);
}

/**
 * Parallel async loader for Yashraj's real 3D GLB assets:
 * - gaming_setup_opt.glb (desk, ergonomic chair, curved ultrawide monitor, PC tower!)
 * - indoor_plant.glb (lush rigged indoor potted plants with gentle sway animation!)
 */
export async function loadAndMountGLBDecor(scene, mats, floors, pcPlacements, plantPlacements, shadowGen) {
  const [pcContainer, plantContainer] = await Promise.all([
    bvLoadAssetContainerAsync(B, "assets/models/", "gaming_setup_opt.glb", scene).catch((err) => {
      console.warn("[BlackVault] gaming_setup_opt.glb skipped:", err);
      return null;
    }),
    bvLoadAssetContainerAsync(B, "assets/models/", "indoor_plant.glb", scene).catch((err) => {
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
      if (!fObj) return;
      const inst = pcContainer.instantiateModelsToScene((n) => `${n}_pc${idx}`, false, { doNotInstantiate: false });
      const holder = new B.TransformNode(`gamingRig_${cfg.floor}_${idx}`, scene);
      holder.parent = fObj.group;
      holder.position.set(cfg.x, 0.08, cfg.z);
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
        const box = { minX: cfg.x - 0.88, maxX: cfg.x + 0.88, minZ: cfg.z - 0.72, maxZ: cfg.z + 0.72, height: 1.5 };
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
      if (!fObj) return;
      const inst = plantContainer.instantiateModelsToScene((n) => `${n}_pl${idx}`, false, { doNotInstantiate: true });
      const holder = new B.TransformNode(`indoorPlant_${cfg.floor}_${idx}`, scene);
      holder.parent = fObj.group;
      const sc = cfg.scale || 1.0;
      holder.position.set(cfg.x, 0.08 + baseOffsetY * sc, cfg.z);
      holder.rotation.y = (idx * 1.9) % (Math.PI * 2);
      holder.scaling.setAll(baseScale * sc);
      inst.rootNodes.forEach((rn) => {
        rn.parent = holder;
        rn.getChildMeshes(false).forEach((m) => {
          m.isPickable = false;
          m.receiveShadows = true;
        });
      });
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
  const skipPrefixes = ["dn_", "elvDoor", "elvRing", "heroPivot", "gamingRig", "indoorPlant", "guard_", "escGuard_", "raPool"];
  floorObj.group.getChildMeshes(false).forEach((m) => {
    m.isPickable = false;
    const nm = m.name || "";
    const parentNm = m.parent?.name || "";
    const isDyn = skipPrefixes.some((p) => nm.startsWith(p) || parentNm.startsWith(p));
    if (!isDyn) {
      m.computeWorldMatrix(true);
      m.freezeWorldMatrix();
    }
  });
}
