// Kestrel Dynamics HQ — Premium Corporate PBR Material Library
// Primary: Matte Black & Charcoal (#14151A / #23252C)
// Secondary: Metallic Gold (#D4A84F)
// Accent: Deep Pink (#B03060)
// Selective Details: Dark Red (#7A1E24) & Subtle Yellow (#E5B82A)

import * as THREE from "three";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return { c, ctx: c.getContext("2d") };
}

function finalizeTex(canvas, rx = 1, ry = 1, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeConcreteMaps(baseHex = "#24262E", rx = 3, ry = 2) {
  const { c, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.08)";
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = "rgba(10,11,14,0.52)"; ctx.lineWidth = 3;
  for (let y = 0; y <= 512; y += 128) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
  for (let x = 0; x <= 512; x += 256) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }
  ctx.fillStyle = "rgba(8,9,12,0.55)";
  for (let y = 64; y < 512; y += 128) {
    [26, 230, 282, 486].forEach((x) => { ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); });
  }
  const b = makeCanvas(256, 256);
  b.ctx.fillStyle = "#888"; b.ctx.fillRect(0, 0, 256, 256);
  b.ctx.strokeStyle = "#333"; b.ctx.lineWidth = 3;
  for (let y = 0; y <= 256; y += 64) { b.ctx.beginPath(); b.ctx.moveTo(0, y); b.ctx.lineTo(256, y); b.ctx.stroke(); }
  for (let x = 0; x <= 256; x += 128) { b.ctx.beginPath(); b.ctx.moveTo(x, 0); b.ctx.lineTo(x, 256); b.ctx.stroke(); }
  return { map: finalizeTex(c, rx, ry, true), bumpMap: finalizeTex(b.c, rx, ry, false) };
}

function makeFloorTileMap(baseHex, groutHex, rx = 8, ry = 6) {
  const { c, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      const s = Math.round((Math.random() - 0.5) * 14);
      ctx.fillStyle = s > 0 ? `rgba(255,255,255,${s / 240})` : `rgba(0,0,0,${-s / 220})`;
      ctx.fillRect(col * 128 + 3, r * 128 + 3, 122, 122);
    }
  }
  ctx.strokeStyle = groutHex; ctx.lineWidth = 4;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }
  return finalizeTex(c, rx, ry, true);
}

function makeWoodMap(rx = 2, ry = 1) {
  const { c, ctx } = makeCanvas(512, 256);
  ctx.fillStyle = "#5B3924"; ctx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 2) {
    const d = Math.sin(y * 0.14) * 11 + (Math.random() - 0.5) * 6;
    ctx.fillStyle = `rgb(${91 + d | 0},${57 + d * 0.7 | 0},${36 + d * 0.5 | 0})`;
    ctx.fillRect(0, y, 512, 2);
  }
  return finalizeTex(c, rx, ry, true);
}

function makeAsphaltMap(rx = 14, ry = 14) {
  const { c, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = "#31353D"; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9500; i++) {
    const v = 34 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  return finalizeTex(c, rx, ry, true);
}

function makeGrassMap(rx = 20, ry = 20) {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#486E3B"; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = Math.random() > 0.45 ? "rgba(102,146,72,0.40)" : "rgba(38,66,34,0.38)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  return finalizeTex(c, rx, ry, true);
}

function makePaverMap(rx = 14, ry = 12) {
  const { c, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = "#9E9B94"; ctx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 8; r++) {
    const off = (r % 2) * 32;
    for (let x = -32; x < 512; x += 64) {
      const s = Math.round((Math.random() - 0.5) * 16);
      ctx.fillStyle = `rgb(${164 + s},${161 + s},${154 + s})`;
      ctx.fillRect(x + off + 2, r * 64 + 2, 60, 60);
    }
  }
  return finalizeTex(c, rx, ry, true);
}

function makeRackMap(accent = "#D4A84F") {
  const { c, ctx } = makeCanvas(256, 512);
  ctx.fillStyle = "#101218"; ctx.fillRect(0, 0, 256, 512);
  const cols = [accent, "#B03060", "#22D3EE", "#22C55E", "#E5B82A"];
  for (let y = 16; y < 498; y += 22) {
    ctx.fillStyle = "#1B1E26"; ctx.fillRect(14, y, 228, 16);
    for (let x = 22; x < 176; x += 14) {
      if (Math.random() > 0.34) {
        ctx.fillStyle = cols[Math.floor(Math.random() * cols.length)];
        ctx.fillRect(x, y + 5, 7, 5);
      }
    }
    ctx.fillStyle = "#2E3340"; ctx.fillRect(188, y + 4, 44, 8);
  }
  return finalizeTex(c, 1, 1, true);
}

function makeHelipadMap() {
  const { c, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = "#1C1E25"; ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = "#D4A84F"; ctx.lineWidth = 18;
  ctx.beginPath(); ctx.arc(256, 256, 208, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#B03060"; ctx.lineWidth = 6; ctx.setLineDash([22, 16]);
  ctx.beginPath(); ctx.arc(256, 256, 174, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#FFD400";
  ctx.fillRect(172, 146, 36, 220); ctx.fillRect(304, 146, 36, 220); ctx.fillRect(172, 238, 168, 36);
  return finalizeTex(c, 1, 1, true);
}

function makeSolarMap() {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#15263B"; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "#94A3B8"; ctx.lineWidth = 3;
  for (let x = 0; x <= 256; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
  for (let y = 0; y <= 256; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
  return finalizeTex(c, 2, 1, true);
}

export function makeSignMaterial(title, subtitle = "", opts = {}) {
  const {
    w = 1024, h = 200, bg = "#0E0E12", border = "#D4A84F",
    accent = "#B03060", textCol = "#F2EDE4", emblem = false,
  } = opts;
  const { c, ctx } = makeCanvas(w, h);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(255,255,255,0.025)";
  for (let y = 10; y < h; y += 16) ctx.fillRect(0, y, w, 2);
  ctx.fillStyle = border;
  ctx.fillRect(0, 0, w, 8); ctx.fillRect(0, h - 8, w, 8);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 8, 10, h - 16); ctx.fillRect(w - 10, 8, 10, h - 16);

  const maxW = w - (emblem ? 230 : 80);
  if (emblem) {
    ctx.strokeStyle = border; ctx.lineWidth = 7;
    ctx.strokeRect(48, Math.round(h * 0.25), 100, 100);
    ctx.beginPath();
    ctx.moveTo(72, Math.round(h * 0.62)); ctx.lineTo(98, Math.round(h * 0.36)); ctx.lineTo(124, Math.round(h * 0.62));
    ctx.stroke();
    ctx.fillStyle = accent; ctx.fillRect(88, Math.round(h * 0.52), 20, 10);
    ctx.textAlign = "left";
    ctx.fillStyle = textCol;
    ctx.font = `900 ${Math.round(h * 0.33)}px 'Archivo', sans-serif`;
    ctx.fillText(title, 182, Math.round(h * (subtitle ? 0.52 : 0.61)), maxW);
    if (subtitle) {
      ctx.fillStyle = border;
      ctx.font = `600 ${Math.round(h * 0.13)}px 'JetBrains Mono', monospace`;
      ctx.fillText(subtitle, 186, Math.round(h * 0.77), maxW);
    }
  } else {
    ctx.textAlign = "center";
    ctx.fillStyle = textCol;
    ctx.font = `900 ${Math.round(h * (subtitle ? 0.29 : 0.36))}px 'Archivo', sans-serif`;
    ctx.fillText(title, w / 2, Math.round(h * (subtitle ? 0.48 : 0.61)), maxW);
    if (subtitle) {
      ctx.fillStyle = border;
      ctx.font = `600 ${Math.round(h * 0.135)}px 'JetBrains Mono', monospace`;
      ctx.fillText(subtitle, w / 2, Math.round(h * 0.76), maxW);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({
    map: tex, emissive: new THREE.Color(0xffffff), emissiveMap: tex,
    emissiveIntensity: 0.26, roughness: 0.36, metalness: 0.32,
  });
}

export function makeMonitorScreenMaterial(label = "KESTREL // OS", accent = "#D4A84F") {
  const { c, ctx } = makeCanvas(512, 280);
  ctx.fillStyle = "#0F1219"; ctx.fillRect(0, 0, 512, 280);
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  for (let x = 0; x < 512; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 280); ctx.stroke(); }
  ctx.fillStyle = accent; ctx.fillRect(0, 0, 512, 28);
  ctx.fillStyle = "#0E0E12"; ctx.font = "bold 16px 'JetBrains Mono', monospace";
  ctx.fillText(label, 14, 19);
  for (let i = 0; i < 12; i++) {
    const h = 28 + Math.abs(Math.sin(i * 0.75)) * 120;
    ctx.fillStyle = i % 3 === 0 ? "#B03060" : accent;
    ctx.fillRect(28 + i * 24, 240 - h, 14, h);
  }
  ctx.fillStyle = "#CBD5E1"; ctx.font = "14px 'JetBrains Mono', monospace";
  ["STATUS: OK", "SEC: ACTIVE", "UPLINK: ON", "PWR: 99.6%"].forEach((t, i) => ctx.fillText(t, 344, 78 + i * 28));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex, emissive: new THREE.Color(0xffffff), emissiveMap: tex,
    emissiveIntensity: 0.62, roughness: 0.2,
  });
}

export function createHQMaterials() {
  const blackConc = makeConcreteMaps("#22242C", 3, 2);
  const darkAcp = makeConcreteMaps("#14151A", 2, 1);

  return {
    // Primary: Matte Black & Charcoal
    matteBlack: new THREE.MeshStandardMaterial({
      color: 0x20222a, map: blackConc.map, bumpMap: blackConc.bumpMap, bumpScale: 0.04, roughness: 0.76, metalness: 0.14,
    }),
    charcoal: new THREE.MeshStandardMaterial({
      color: 0x2d303a, map: darkAcp.map, roughness: 0.64, metalness: 0.24,
    }),
    acpDark: new THREE.MeshStandardMaterial({
      color: 0x121318, map: darkAcp.map, roughness: 0.42, metalness: 0.54,
    }),
    // Secondary: Metallic Gold
    brass: new THREE.MeshStandardMaterial({ color: 0xd4a84f, roughness: 0.24, metalness: 0.90 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd4a84f, roughness: 0.24, metalness: 0.90 }),
    // Accent: Deep Pink
    deepPink: new THREE.MeshStandardMaterial({ color: 0xa22456, roughness: 0.42, metalness: 0.28 }),
    pinkGlow: new THREE.MeshStandardMaterial({ color: 0xc22b66, emissive: 0xb0255d, emissiveIntensity: 0.9, roughness: 0.25 }),
    // Selected Details: Dark Red & Subtle Yellow
    darkRed: new THREE.MeshStandardMaterial({ color: 0x731c22, roughness: 0.54, metalness: 0.22 }),
    yellowAccent: new THREE.MeshStandardMaterial({ color: 0xe5b82a, roughness: 0.50, metalness: 0.14 }),
    bvYellow: new THREE.MeshStandardMaterial({ color: 0xffd400, emissive: 0xffd400, emissiveIntensity: 0.85, roughness: 0.25 }),
    // Glass
    extGlass: new THREE.MeshPhysicalMaterial({
      color: 0x243444, metalness: 0.18, roughness: 0.08, transparent: true, opacity: 0.44, reflectivity: 0.9, side: THREE.DoubleSide,
    }),
    intGlass: new THREE.MeshPhysicalMaterial({
      color: 0x9ec0d4, metalness: 0.10, roughness: 0.06, transparent: true, opacity: 0.22, side: THREE.DoubleSide,
    }),
    // Interiors
    stoneFloor: new THREE.MeshStandardMaterial({ map: makeFloorTileMap("#3E4753", "#1A2029", 8, 6), roughness: 0.36, metalness: 0.22 }),
    darkFloor: new THREE.MeshStandardMaterial({ map: makeFloorTileMap("#222B38", "#121720", 8, 6), roughness: 0.38, metalness: 0.24 }),
    carpet: new THREE.MeshStandardMaterial({ color: 0x2c3240, roughness: 0.96, metalness: 0.0 }),
    wallCream: new THREE.MeshStandardMaterial({ color: 0xe4dfd5, roughness: 0.84, metalness: 0.02 }),
    ceilingSlate: new THREE.MeshStandardMaterial({ color: 0x222b38, roughness: 0.85, metalness: 0.04 }),
    obsidian: new THREE.MeshStandardMaterial({ color: 0x141922, roughness: 0.34, metalness: 0.44 }),
    walnut: new THREE.MeshStandardMaterial({ map: makeWoodMap(2, 1), roughness: 0.56, metalness: 0.05 }),
    oak: new THREE.MeshStandardMaterial({ color: 0x9e7551, roughness: 0.58, metalness: 0.04 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x2c3645, roughness: 0.36, metalness: 0.72 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.18, metalness: 0.90 }),
    fabric: new THREE.MeshStandardMaterial({ color: 0x394b5e, roughness: 0.88, metalness: 0.02 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x7c3e26, roughness: 0.58, metalness: 0.04 }),
    ceramic: new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.30, metalness: 0.05 }),
    ceilingLight: new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xfff3d8, emissiveIntensity: 1.0, roughness: 0.2 }),
    greenLed: new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 1.35 }),
    redLed: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.35 }),
    // Campus
    asphalt: new THREE.MeshStandardMaterial({ map: makeAsphaltMap(14, 14), roughness: 0.94 }),
    grass: new THREE.MeshStandardMaterial({ map: makeGrassMap(20, 20), roughness: 0.96 }),
    paver: new THREE.MeshStandardMaterial({ map: makePaverMap(14, 12), roughness: 0.86 }),
    limestone: new THREE.MeshStandardMaterial({ color: 0xc8c0b1, roughness: 0.86 }),
    roadWhite: new THREE.MeshStandardMaterial({ color: 0xeceee8, roughness: 0.85 }),
    waterPool: new THREE.MeshPhysicalMaterial({ color: 0x103648, roughness: 0.06, metalness: 0.78, transparent: true, opacity: 0.92 }),
    bark: new THREE.MeshStandardMaterial({ color: 0x564130, roughness: 0.94 }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x24523a, roughness: 0.78 }),
    leafMid: new THREE.MeshStandardMaterial({ color: 0x357652, roughness: 0.74 }),
    leafLight: new THREE.MeshStandardMaterial({ color: 0x4b9368, roughness: 0.72 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x16171c, roughness: 0.94 }),
    solar: new THREE.MeshStandardMaterial({ map: makeSolarMap(), roughness: 0.18, metalness: 0.58 }),
    helipad: new THREE.MeshStandardMaterial({ map: makeHelipadMap(), roughness: 0.78 }),
    rackGold: new THREE.MeshStandardMaterial({ map: makeRackMap("#D4A84F"), emissive: 0xffffff, emissiveMap: makeRackMap("#D4A84F"), emissiveIntensity: 0.55, roughness: 0.4 }),
    rackPink: new THREE.MeshStandardMaterial({ map: makeRackMap("#B03060"), emissive: 0xffffff, emissiveMap: makeRackMap("#B03060"), emissiveIntensity: 0.55, roughness: 0.4 }),
    screenGold: makeMonitorScreenMaterial("KESTREL // CTRL", "#D4A84F"),
    screenPink: makeMonitorScreenMaterial("AI RESEARCH // ML", "#B03060"),
    screenTeal: makeMonitorScreenMaterial("DEV // SYSTEMS", "#14B8A6"),
    matteBlackSmooth: new THREE.MeshStandardMaterial({ color: 0x16171c, map: darkAcp.map, roughness: 0.52, metalness: 0.34 }),
  };
}
