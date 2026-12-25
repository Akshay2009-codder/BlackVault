// Kestrel Dynamics HQ — Premium Corporate PBR Material Library
// Primary: Matte Black & Charcoal (#14151A / #23252C)
// Secondary: Metallic Gold (#D4A84F)
// Accent: Deep Pink (#B03060)
// Selective Details: Dark Red (#7A1E24) & Subtle Yellow (#E5B82A)

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { synthPBRPack, applyThreePBR, attachThreeFresnelRim } from "../pbrSynth.js";

/**
 * Merges static meshes inside `root` sharing the exact same material into 1 draw call per material.
 * Preserves world-local transforms relative to `root`, shadow flags, and leaves `skipSet` objects untouched.
 */
export function mergeStaticGroupByMaterial(root, skipSet = new Set()) {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const toRemove = [];

  root.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh || obj.isLOD || !obj.geometry || !obj.material || Array.isArray(obj.material)) return;
    if (skipSet.has(obj)) return;
    // Skip anything whose ancestor is inside skipSet (e.g. door handles attached to moving leaves)
    let p = obj.parent;
    while (p && p !== root) {
      if (skipSet.has(p)) return;
      p = p.parent;
    }
    if (obj.material.isShaderMaterial) return;
    const g = obj.geometry;
    if (!g.attributes.position || !g.attributes.normal || !g.attributes.uv) return;

    const key = `${obj.material.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
    let entry = buckets.get(key);
    if (!entry) {
      entry = { mat: obj.material, cast: obj.castShadow, recv: obj.receiveShadow, geos: [], meshes: [] };
      buckets.set(key, entry);
    }

    const cloned = g.index ? g.toNonIndexed() : g.clone();
    // Strip extra attributes (tangent/color/etc.) so mergeGeometries never fails on mismatch
    for (const attrName of Object.keys(cloned.attributes)) {
      if (attrName !== "position" && attrName !== "normal" && attrName !== "uv") {
        cloned.deleteAttribute(attrName);
      }
    }
    const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
    cloned.applyMatrix4(relMat);
    entry.geos.push(cloned);
    entry.meshes.push(obj);
  });

  buckets.forEach((entry) => {
    if (entry.geos.length < 2) {
      entry.geos.forEach((g) => g.dispose());
      return;
    }
    const merged = mergeGeometries(entry.geos, false);
    entry.geos.forEach((g) => g.dispose());
    if (!merged) return;

    const mesh = new THREE.Mesh(merged, entry.mat);
    mesh.castShadow = entry.cast;
    mesh.receiveShadow = entry.recv;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    root.add(mesh);
    entry.meshes.forEach((m) => toRemove.push(m));
  });

  toRemove.forEach((m) => {
    if (m.parent) m.parent.remove(m);
    if (m.geometry) m.geometry.dispose();
  });
}

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return { c, ctx: c.getContext("2d") };
}

function finalizeTex(canvas, rx = 1, ry = 1, srgb = true, aniso = 2) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
}

function makeConcreteMaps(baseHex = "#24262E", rx = 3, ry = 2) {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.08)";
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = "rgba(10,11,14,0.52)"; ctx.lineWidth = 2;
  for (let y = 0; y <= 256; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
  for (let x = 0; x <= 256; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
  ctx.fillStyle = "rgba(8,9,12,0.55)";
  for (let y = 32; y < 256; y += 64) {
    [13, 115, 141, 243].forEach((x) => { ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill(); });
  }
  const b = makeCanvas(128, 128);
  b.ctx.fillStyle = "#888"; b.ctx.fillRect(0, 0, 128, 128);
  b.ctx.strokeStyle = "#333"; b.ctx.lineWidth = 2;
  for (let y = 0; y <= 128; y += 32) { b.ctx.beginPath(); b.ctx.moveTo(0, y); b.ctx.lineTo(128, y); b.ctx.stroke(); }
  for (let x = 0; x <= 128; x += 64) { b.ctx.beginPath(); b.ctx.moveTo(x, 0); b.ctx.lineTo(x, 128); b.ctx.stroke(); }
  return { map: finalizeTex(c, rx, ry, true, 2), bumpMap: finalizeTex(b.c, rx, ry, false, 1) };
}

function makeFloorTileMap(baseHex, groutHex, rx = 8, ry = 6) {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      const s = Math.round((Math.random() - 0.5) * 14);
      ctx.fillStyle = s > 0 ? `rgba(255,255,255,${s / 240})` : `rgba(0,0,0,${-s / 220})`;
      ctx.fillRect(col * 64 + 2, r * 64 + 2, 60, 60);
    }
  }
  ctx.strokeStyle = groutHex; ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  return finalizeTex(c, rx, ry, true, 4);
}

function makeWoodMap(rx = 2, ry = 1) {
  const { c, ctx } = makeCanvas(256, 128);
  ctx.fillStyle = "#5B3924"; ctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 2) {
    const d = Math.sin(y * 0.24) * 11 + (Math.random() - 0.5) * 6;
    ctx.fillStyle = `rgb(${91 + d | 0},${57 + d * 0.7 | 0},${36 + d * 0.5 | 0})`;
    ctx.fillRect(0, y, 256, 2);
  }
  return finalizeTex(c, rx, ry, true, 2);
}

function makeAsphaltMap(rx = 14, ry = 14) {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#31353D"; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const v = 36 + Math.floor(Math.random() * 40);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  return finalizeTex(c, rx, ry, true, 2);
}

function makeGrassMap(rx = 20, ry = 20) {
  const { c, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = "#486E3B"; ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = Math.random() > 0.45 ? "rgba(102,146,72,0.40)" : "rgba(38,66,34,0.38)";
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 3);
  }
  return finalizeTex(c, rx, ry, true, 2);
}

function makePaverMap(rx = 14, ry = 12) {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = "#9E9B94"; ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const off = (r % 2) * 16;
    for (let x = -16; x < 256; x += 32) {
      const s = Math.round((Math.random() - 0.5) * 16);
      ctx.fillStyle = `rgb(${164 + s},${161 + s},${154 + s})`;
      ctx.fillRect(x + off + 1, r * 32 + 1, 30, 30);
    }
  }
  return finalizeTex(c, rx, ry, true, 2);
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
  const mkStd = (preset, packOpts, rx, ry, applyOpts = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff });
    applyThreePBR(THREE, m, synthPBRPack(preset, { size: 256, ...packOpts }), rx, ry, applyOpts);
    return m;
  };
  const rackGoldTex = makeRackMap("#D4A84F");
  const rackPinkTex = makeRackMap("#B03060");

  const extGlass = new THREE.MeshStandardMaterial({
    color: 0x243444, metalness: 0.48, roughness: 0.06, transparent: true, opacity: 0.46, side: THREE.DoubleSide, depthWrite: false,
  });
  attachThreeFresnelRim(THREE, extGlass, 0xbae6fd, 2.8, 0.42);
  const intGlass = new THREE.MeshStandardMaterial({
    color: 0x9ec0d4, metalness: 0.28, roughness: 0.06, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
  });
  attachThreeFresnelRim(THREE, intGlass, 0x7dd3fc, 3.0, 0.34);

  const mkLeaf = (colHex, sheenHex) => new THREE.MeshPhysicalMaterial({
    color: colHex, roughness: 0.72, metalness: 0.0, sheen: 0.45, sheenRoughness: 0.65, sheenColor: new THREE.Color(sheenHex),
  });

  return {
    // Primary: Sleek Graphite & Charcoal (readable dark tones in linear sRGB with refined micro-normal)
    matteBlack: mkStd("concrete", { baseHex: "#363C49", tiles: 2, roughness: 0.72, metallic: 0.18, normalStrength: 1.6, seed: 701 }, 3, 2, { normalScale: 0.34, aoIntensity: 0.55 }),
    charcoal: mkStd("concrete", { baseHex: "#424957", tiles: 2, roughness: 0.62, metallic: 0.22, normalStrength: 1.6, seed: 702 }, 2, 1, { normalScale: 0.34, aoIntensity: 0.55 }),
    acpDark: mkStd("concrete", { baseHex: "#2E3542", tiles: 3, roughness: 0.42, metallic: 0.38, normalStrength: 1.3, seed: 703 }, 2, 1, { normalScale: 0.24, aoIntensity: 0.45 }),
    // Secondary: Metallic Gold
    brass: mkStd("brushedMetal", { baseHex: "#D4A84F", roughness: 0.24, metallic: 0.90, normalStrength: 1.6, seed: 704 }, 2, 2, { normalScale: 0.30, aoIntensity: 0.45 }),
    gold: mkStd("brushedMetal", { baseHex: "#D4A84F", roughness: 0.24, metallic: 0.90, normalStrength: 1.6, seed: 704 }, 2, 2, { normalScale: 0.30, aoIntensity: 0.45 }),
    // Accent: Deep Pink
    deepPink: new THREE.MeshStandardMaterial({ color: 0xa22456, roughness: 0.42, metalness: 0.28 }),
    pinkGlow: new THREE.MeshStandardMaterial({ color: 0xc22b66, emissive: 0xb0255d, emissiveIntensity: 0.9, roughness: 0.25 }),
    // Selected Details: Dark Red & Subtle Yellow
    darkRed: new THREE.MeshStandardMaterial({ color: 0x731c22, roughness: 0.54, metalness: 0.22 }),
    yellowAccent: new THREE.MeshStandardMaterial({ color: 0xe5b82a, roughness: 0.50, metalness: 0.14 }),
    bvYellow: new THREE.MeshStandardMaterial({ color: 0xffd400, emissive: 0xffd400, emissiveIntensity: 0.85, roughness: 0.25 }),
    // Glass (with true grazing Fresnel rim light)
    extGlass,
    intGlass,
    // Interiors (honed architectural marble & refined wood relief — zero puffy pillow bevels!)
    stoneFloor: mkStd("tileGrid", { baseHex: "#495360", groutHex: "#262E38", accentHex: "#CBD5E1", tiles: 4, groutWidth: 0.012, veins: false, roughness: 0.36, metallic: 0.14, normalStrength: 1.4, seed: 705 }, 8, 6, { normalScale: 0.32, aoIntensity: 0.55 }),
    darkFloor: mkStd("tileGrid", { baseHex: "#283240", groutHex: "#18202B", accentHex: "#D4A84F", tiles: 4, groutWidth: 0.012, veins: false, roughness: 0.34, metallic: 0.18, normalStrength: 1.5, seed: 706 }, 8, 6, { normalScale: 0.34, aoIntensity: 0.55 }),
    carpet: mkStd("fabric", { baseHex: "#2C3240", normalStrength: 2.2, seed: 707 }, 6, 6, { normalScale: 0.48 }),
    wallCream: mkStd("concrete", { baseHex: "#E4DFD5", tiles: 2, roughness: 0.84, metallic: 0.02, normalStrength: 1.4, seed: 708 }, 4, 2, { normalScale: 0.34 }),
    ceilingSlate: new THREE.MeshStandardMaterial({ color: 0x222b38, roughness: 0.85, metalness: 0.04 }),
    obsidian: mkStd("concrete", { baseHex: "#252C38", tiles: 3, roughness: 0.36, metallic: 0.38, normalStrength: 1.2, seed: 709 }, 2, 2, { normalScale: 0.25, aoIntensity: 0.45 }),
    walnut: mkStd("walnut", { baseHex: "#664028", slats: 8, roughness: 0.54, metallic: 0.04, normalStrength: 2.2, seed: 710 }, 2, 1, { normalScale: 0.44, aoIntensity: 0.55 }),
    oak: mkStd("walnut", { baseHex: "#9E7551", slats: 8, roughness: 0.56, metallic: 0.04, normalStrength: 2.0, seed: 711 }, 2, 1, { normalScale: 0.40, aoIntensity: 0.50 }),
    steel: mkStd("brushedMetal", { baseHex: "#364152", roughness: 0.36, metallic: 0.72, normalStrength: 1.6, seed: 712 }, 2, 2, { normalScale: 0.30, aoIntensity: 0.45 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.16, metalness: 0.92 }),
    fabric: mkStd("fabric", { baseHex: "#394B5E", normalStrength: 3.6, seed: 713 }, 4, 4, { normalScale: 0.8 }),
    leather: mkStd("stone", { baseHex: "#7C3E26", roughness: 0.52, metallic: 0.04, normalStrength: 2.8, seed: 714 }, 2, 2, { normalScale: 0.7 }),
    ceramic: new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.28, metalness: 0.05 }),
    ceilingLight: new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xfff3d8, emissiveIntensity: 1.0, roughness: 0.2 }),
    greenLed: new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 1.35 }),
    redLed: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.35 }),
    // Campus
    asphalt: mkStd("asphalt", { baseHex: "#3A3F47", roughness: 0.88, metallic: 0.04, normalStrength: 4.2, seed: 715 }, 14, 14, { normalScale: 1.0 }),
    grass: mkStd("lawn", { baseHex: "#4D8B52", normalStrength: 4.5, seed: 716 }, 20, 20, { normalScale: 1.0 }),
    paver: mkStd("tileGrid", { baseHex: "#B5AFA4", groutHex: "#555049", tiles: 4, groutWidth: 0.024, roughness: 0.78, metallic: 0.04, seed: 717 }, 14, 12, { normalScale: 0.9 }),
    limestone: mkStd("concrete", { baseHex: "#C8C0B1", tiles: 2, roughness: 0.84, metallic: 0.02, seed: 718 }, 6, 2, { normalScale: 0.78 }),
    roadWhite: new THREE.MeshStandardMaterial({ color: 0xeceee8, roughness: 0.85 }),
    waterPool: new THREE.MeshStandardMaterial({ color: 0x103648, roughness: 0.04, metalness: 0.85, transparent: true, opacity: 0.52 }),
    bark: mkStd("walnut", { baseHex: "#564130", slats: 10, roughness: 0.92, metallic: 0.0, normalStrength: 4.4, seed: 719 }, 2, 2, { normalScale: 1.0 }),
    leafDark: mkLeaf(0x24523a, 0x5ad47e),
    leafMid: mkLeaf(0x357652, 0x7de07a),
    leafLight: mkLeaf(0x4b9368, 0xa2f09a),
    rubber: new THREE.MeshStandardMaterial({ color: 0x16171c, roughness: 0.94 }),
    solar: new THREE.MeshStandardMaterial({ map: makeSolarMap(), roughness: 0.18, metalness: 0.58 }),
    helipad: new THREE.MeshStandardMaterial({ map: makeHelipadMap(), roughness: 0.78 }),
    rackGold: new THREE.MeshStandardMaterial({ map: rackGoldTex, emissive: 0xffffff, emissiveMap: rackGoldTex, emissiveIntensity: 0.55, roughness: 0.4 }),
    rackPink: new THREE.MeshStandardMaterial({ map: rackPinkTex, emissive: 0xffffff, emissiveMap: rackPinkTex, emissiveIntensity: 0.55, roughness: 0.4 }),
    screenGold: makeMonitorScreenMaterial("KESTREL // CTRL", "#D4A84F"),
    screenPink: makeMonitorScreenMaterial("AI RESEARCH // ML", "#B03060"),
    screenTeal: makeMonitorScreenMaterial("DEV // SYSTEMS", "#14B8A6"),
    matteBlackSmooth: mkStd("concrete", { baseHex: "#2D3340", tiles: 2, roughness: 0.48, metallic: 0.34, normalStrength: 1.2, seed: 720 }, 2, 1, { normalScale: 0.24, aoIntensity: 0.45 }),
  };
}
