// BlackVault — Upgraded Architectural Office HQ Props & Procedural IBL
// Zero external textures, zero film grain, lightweight geometry with crisp silhouettes.

const B = window.BABYLON;

/**
 * Generates a fast 100% offline studio HDR-style RawCubeTexture environment map
 * so brass, chrome, obsidian, walnut, and glass reflect soft sky/ceiling bands
 * instead of looking flat. Zero network requests, zero per-frame GPU cost.
 */
export function createStudioEnvironment(scene) {
  const size = 64;
  const faces = [];
  const makeFace = (faceIdx) => {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = 1 - (y / (size - 1)) * 2; // +1 top -> -1 bottom
      for (let x = 0; x < size; x++) {
        const u = (x / (size - 1)) * 2 - 1;
        const dirY = faceIdx === 2 ? 1 : faceIdx === 3 ? -1 : v;
        let r = 34, g = 46, b = 62;

        if (dirY > 0.12) {
          // Crisp twilight skylight + bright linear architectural ceiling strip reflections
          const t = Math.min(1, (dirY - 0.12) / 0.88);
          r = 44 + t * 158;
          g = 68 + t * 164;
          b = 98 + t * 146;
          // Sharp linear softbox strips on upper faces so brass/glass/visor gleam realistically
          const stripA = Math.abs(v - 0.42) < 0.09 && Math.abs(u) < 0.78;
          const stripB = faceIdx === 2 && (Math.abs(u - 0.42) < 0.10 || Math.abs(u + 0.42) < 0.10);
          if (stripA || stripB) {
            r = Math.min(255, r + 96);
            g = Math.min(255, g + 92);
            b = Math.min(255, b + 82);
          }
          // Overhead warm chandelier halo bounce in zenith face
          if (faceIdx === 2 && Math.hypot(u, v) < 0.34) {
            r = Math.min(255, r + 52); g = Math.min(255, g + 44); b = Math.min(255, b + 20);
          }
        } else if (dirY > -0.14) {
          // Warm amber architectural accent bounce (+X) vs cool dusk skyline (-X)
          const hBand = 1 - Math.abs(dirY) / 0.14;
          r = 48 + hBand * 62;
          g = 64 + hBand * 66;
          b = 80 + hBand * 52;
          if (faceIdx === 0) { r += 56; g += 30; b -= 4; }
          if (faceIdx === 1) { g += 36; b += 56; }
          if (faceIdx === 4) { r += 26; g += 22; }
        } else {
          // Subtle honed slate terrazzo floor bounce
          const f = Math.min(1, (-dirY - 0.14) / 0.86);
          r = 30 - f * 8; g = 36 - f * 8; b = 46 - f * 8;
        }

        const idx = (y * size + x) * 4;
        data[idx] = Math.min(255, Math.max(0, r | 0));
        data[idx + 1] = Math.min(255, Math.max(0, g | 0));
        data[idx + 2] = Math.min(255, Math.max(0, b | 0));
        data[idx + 3] = 255;
      }
    }
    return data;
  };
  for (let f = 0; f < 6; f++) faces.push(makeFace(f));

  try {
    const tex = new B.RawCubeTexture(
      scene,
      faces,
      size,
      B.Constants.TEXTUREFORMAT_RGBA,
      B.Constants.TEXTURETYPE_UNSIGNED_BYTE,
      false,
      false,
      B.Texture.BILINEAR_SAMPLINGMODE
    );
    tex.level = 0.88;
    tex.coordinatesMode = B.Texture.CUBIC_MODE;
    scene.environmentTexture = tex;
    scene.environmentIntensity = 0.82;
    return tex;
  } catch (err) {
    console.warn("[BlackVault] Procedural IBL fallback skipped:", err);
    return null;
  }
}

/** Smooth vertical-gradient light-shaft material (additive, zero grain). */
export function makeLightShaftMaterial(scene, hex = "#99F6E4", opacity = 0.085) {
  const tex = new B.DynamicTexture("shaft_" + hex, { width: 64, height: 256 }, scene, true);
  const ctx = tex.getContext();
  const c = B.Color3.FromHexString(hex);
  const r = Math.round(c.r * 255), g = Math.round(c.g * 255), b = Math.round(c.b * 255);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, `rgba(${r},${g},${b},${opacity * 1.45})`);
  grad.addColorStop(0.45, `rgba(${r},${g},${b},${opacity * 0.55})`);
  grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  tex.hasAlpha = true;
  tex.update();

  const mat = new B.StandardMaterial("shaftMat_" + hex, scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.opacityTexture = tex;
  mat.emissiveColor = c.scale(0.95);
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  mat.alphaMode = B.Constants.ALPHA_ADD;
  mat.zOffset = -1;
  return mat;
}

/** Architectural brushed-metal / lit marquee texture with embedded BlackVault Bird Mascot! */
export function makeMarqueeTexture(scene, main = "BLACKVAULT", sub = "LEARN ML · SOLVE PUZZLES · ESCAPE") {
  const tex = new B.DynamicTexture("marqueeTex", { width: 1024, height: 192 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#0E0E0E";
  ctx.fillRect(0, 0, 1024, 192);
  ctx.strokeStyle = "#FFD400";
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 1008, 176);

  // Drawn BlackVault Bird Vault Emblem on left side of marquee
  ctx.save();
  ctx.translate(46, 28);
  ctx.scale(1.06, 1.06);
  ctx.fillStyle = "#FFD400";
  ctx.beginPath(); ctx.moveTo(51, 23); ctx.lineTo(65, 11); ctx.lineTo(85, 21); ctx.lineTo(75, 33); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#F2EDE4";
  ctx.beginPath(); ctx.moveTo(29, 102); ctx.lineTo(29, 46); ctx.lineTo(64, 25); ctx.lineTo(99, 46); ctx.lineTo(99, 102); ctx.lineTo(88, 102); ctx.lineTo(88, 52); ctx.lineTo(64, 38); ctx.lineTo(40, 52); ctx.lineTo(40, 102); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#0E0E0E";
  ctx.beginPath(); ctx.moveTo(40, 102); ctx.lineTo(40, 52); ctx.lineTo(64, 38); ctx.lineTo(88, 52); ctx.lineTo(88, 102); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#F2EDE4";
  ctx.beginPath(); ctx.moveTo(18, 93); ctx.quadraticCurveTo(32, 82, 52, 57); ctx.quadraticCurveTo(75, 48, 85, 73); ctx.lineTo(76, 104); ctx.lineTo(26, 104); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#FFD400";
  ctx.beginPath(); ctx.moveTo(77, 69); ctx.lineTo(114, 75); ctx.lineTo(78, 88); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#0E0E0E";
  ctx.beginPath(); ctx.arc(71, 70, 4.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(55, 59); ctx.lineTo(81, 67); ctx.lineTo(79, 71); ctx.lineTo(54, 63); ctx.closePath(); ctx.fill();
  ctx.restore();

  ctx.textAlign = "left";
  ctx.font = "900 72px 'Archivo', sans-serif";
  ctx.fillStyle = "#F2EDE4";
  ctx.fillText("BLACK", 215, 104);
  ctx.fillStyle = "#FFD400";
  ctx.fillText("VAULT", 488, 104);

  ctx.fillStyle = "#FFD400";
  ctx.font = "700 22px 'JetBrains Mono', monospace";
  ctx.fillText(sub, 218, 148);
  tex.update();
  return tex;
}

/** Espresso bar menu board texture. */
export function makeMenuBoardTexture(scene) {
  const tex = new B.DynamicTexture("menuBoardTex", { width: 512, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#11171F";
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = "#D4A84F";
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = "#D4A84F";
  ctx.font = "700 24px 'Archivo', sans-serif";
  ctx.fillText("BREW BAR  ·  FLOOR 01", 32, 46);

  const items = [
    ["ESPRESSO", "4.0"], ["FLAT WHITE", "5.5"],
    ["MATCHA LATTE", "6.0"], ["COLD BREW", "5.0"],
    ["POUR OVER", "6.5"], ["CORTADO", "4.5"],
  ];
  items.forEach(([name, price], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = col === 0 ? 32 : 272;
    const y = 104 + row * 50;
    ctx.fillStyle = "#E2E8F0";
    ctx.font = "600 18px 'JetBrains Mono', monospace";
    ctx.fillText(name, x, y);
    ctx.fillStyle = "#2DD4BF";
    ctx.fillText(price, x + 168, y);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(x, y + 12, 204, 1.5);
  });
  tex.update();
  return tex;
}

/** Executive atrium runner rug with woven chevron border. */
export function makeRunnerTexture(scene) {
  const tex = new B.DynamicTexture("runnerTex", { width: 256, height: 512 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#121212";
  ctx.fillRect(0, 0, 256, 512);
  // Subtle woven linen weave
  for (let y = 0; y < 512; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? "rgba(242,237,228,0.03)" : "rgba(0,0,0,0.10)";
    ctx.fillRect(0, y, 256, 3);
  }
  // Bold Alert Yellow (#FFD400) + Paper (#F2EDE4) trim rails
  ctx.fillStyle = "#FFD400";
  ctx.fillRect(14, 0, 8, 512);
  ctx.fillRect(234, 0, 8, 512);
  ctx.fillStyle = "rgba(242, 237, 228, 0.25)";
  ctx.fillRect(28, 0, 4, 512);
  ctx.fillRect(224, 0, 4, 512);
  ctx.strokeStyle = "rgba(255, 212, 0, 0.22)";
  ctx.lineWidth = 3;
  for (let y = 64; y < 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(128, y - 36); ctx.lineTo(176, y); ctx.lineTo(128, y + 36); ctx.lineTo(80, y);
    ctx.closePath();
    ctx.stroke();
  }
  tex.vScale = 4.5;
  tex.update();
  return tex;
}

/** Soft grounded drop-shadow decal texture for Sukuna & furniture contact grounding. */
export function makeContactShadowTexture(scene) {
  const tex = new B.DynamicTexture("contactShadow", { width: 128, height: 128 }, scene, true);
  const ctx = tex.getContext();
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0, "rgba(0,0,0,0.58)");
  g.addColorStop(0.55, "rgba(0,0,0,0.24)");
  g.addColorStop(1.0, "rgba(0,0,0,0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

/** Real architectural planter with fluted ceramic/walnut pot & fanned botanical leaf blades (no floating spheres!). */
export function buildBotanicalPlanter(scene, mats, addCollider, x, z, w = 2.4, d = 0.85, variant = 0) {
  const g = new B.TransformNode("botPlanter_" + variant, scene);
  g.position.set(x, 0, z);

  // Tapered plinth base + ribbed walnut vessel + dark brass collar
  const plinth = B.MeshBuilder.CreateBox("bpBase", { width: w + 0.08, height: 0.08, depth: d + 0.08 }, scene);
  plinth.position.y = 0.04; plinth.material = mats.obsidian; plinth.parent = g;
  const pot = B.MeshBuilder.CreateBox("bpPot", { width: w, height: 0.68, depth: d }, scene);
  pot.position.y = 0.42; pot.material = variant % 2 === 0 ? mats.walnut : mats.ceramic; pot.parent = g;
  const collar = B.MeshBuilder.CreateBox("bpCol", { width: w + 0.06, height: 0.05, depth: d + 0.06 }, scene);
  collar.position.y = 0.76; collar.material = mats.brass; collar.parent = g;
  const soil = B.MeshBuilder.CreateBox("bpSoil", { width: w - 0.14, height: 0.04, depth: d - 0.14 }, scene);
  soil.position.y = 0.765; soil.material = mats.obsidian; soil.parent = g;

  // Fanned organic tapered leaf blades arching out from central soil crowns
  const crowns = Math.max(2, Math.floor(w * 1.25));
  for (let c = 0; c < crowns; c++) {
    const cx = crowns === 1 ? 0 : -w * 0.34 + (c / (crowns - 1)) * w * 0.68;
    const cz = (c % 2 === 0 ? -0.06 : 0.06);
    const frondCount = 9;
    for (let f = 0; f < frondCount; f++) {
      const ang = (f / frondCount) * Math.PI * 2 + c * 0.9;
      const tilt = 0.28 + (f % 3) * 0.22;
      const len = 0.68 + (f % 3) * 0.28;
      // Thin tapered leaf blade using scaled flattened diamond/box ribbon
      const blade = B.MeshBuilder.CreateBox("bpLeaf", { width: 0.14, height: len, depth: 0.02 }, scene);
      blade.position.set(
        cx + Math.cos(ang) * (len * 0.40 * Math.sin(tilt)),
        0.76 + len * 0.48 * Math.cos(tilt),
        cz + Math.sin(ang) * (len * 0.40 * Math.sin(tilt))
      );
      blade.rotation.y = -ang + Math.PI / 2;
      blade.rotation.x = tilt;
      blade.material = f % 2 === 0 ? mats.leafBright : mats.leafDark;
      blade.parent = g;

      // Secondary upper frond tip angled downward for natural botanical droop
      const tip = B.MeshBuilder.CreateBox("bpTip", { width: 0.11, height: len * 0.46, depth: 0.016 }, scene);
      tip.position.set(0, len * 0.56, 0.07);
      tip.rotation.x = 0.52;
      tip.material = mats.leafBright;
      tip.parent = blade;
    }
  }
  addCollider(x - w / 2 - 0.05, x + w / 2 + 0.05, z - d / 2 - 0.05, z + d / 2 + 0.05);
}

/** Floor walkway glass display plinths (low subtle wayfinding accents). */
export function buildWalkwayPlinth(scene, mats, addCollider, x, z, accent = "#14B8A6") {
  const g = new B.TransformNode("walkPlinth", scene);
  g.position.set(x, 0, z);
  const base = B.MeshBuilder.CreateBox("wpB", { width: 0.82, height: 0.92, depth: 0.52 }, scene);
  base.position.y = 0.46; base.material = mats.obsidian; base.parent = g;
  const trim = B.MeshBuilder.CreateBox("wpT", { width: 0.86, height: 0.04, depth: 0.56 }, scene);
  trim.position.y = 0.93; trim.material = mats.brass; trim.parent = g;
  const pad = B.MeshBuilder.CreateBox("wpP", { width: 0.64, height: 0.03, depth: 0.40 }, scene);
  pad.position.set(0, 1.00, 0); pad.rotation.x = -0.35;
  const pm = new B.PBRMaterial("wpMat_" + accent, scene);
  pm.albedoColor = B.Color3.FromHexString(accent);
  pm.emissiveColor = B.Color3.FromHexString(accent).scale(0.85);
  pad.material = pm; pad.parent = g;
  addCollider(x - 0.46, x + 0.46, z - 0.34, z + 0.34);
}

/** Warm brass arc floor lamp beside the lobby lounge. */
export function buildArcFloorLamp(scene, mats, x, z) {
  const g = new B.TransformNode("floorLamp", scene);
  g.position.set(x, 0, z);
  const foot = B.MeshBuilder.CreateCylinder("flF", { diameter: 0.52, height: 0.06 }, scene);
  foot.position.y = 0.03; foot.material = mats.brass; foot.parent = g;
  const pole = B.MeshBuilder.CreateCylinder("flP", { diameter: 0.045, height: 2.35 }, scene);
  pole.position.y = 1.18; pole.material = mats.brass; pole.parent = g;
  const arm = B.MeshBuilder.CreateBox("flA", { width: 0.85, height: 0.04, depth: 0.04 }, scene);
  arm.position.set(0.42, 2.35, 0); arm.material = mats.brass; arm.parent = g;
  const shade = B.MeshBuilder.CreateCylinder("flS", { diameterTop: 0.24, diameterBottom: 0.48, height: 0.28 }, scene);
  shade.position.set(0.82, 2.18, 0); shade.material = mats.obsidian; shade.parent = g;
  const bulb = B.MeshBuilder.CreateSphere("flB", { diameter: 0.16 }, scene);
  bulb.position.set(0.82, 2.06, 0); bulb.material = mats.glowAmber; bulb.parent = g;
}

/** Architectural wood acoustic ceiling baffles down the atrium spine. */
export function buildCeilingBaffles(scene, mats, zStart, zEnd, y, step = 1.8) {
  for (let z = zStart; z < zEnd; z += step) {
    const slat = B.MeshBuilder.CreateBox("baffle", { width: 12.6, height: 0.26, depth: 0.08 }, scene);
    slat.position.set(0, y, z);
    slat.material = mats.walnut;
  }
}

/** Volumetric god-ray cones angled softly from ceiling / aurora window onto focal zones. */
export function buildLightShafts(scene, shaftMat, positions) {
  positions.forEach(({ x, y, z, rx = 0, top = 1.6, bot = 5.4, h = 9.8 }) => {
    const cone = B.MeshBuilder.CreateCylinder("shaft", { diameterTop: top, diameterBottom: bot, height: h, tessellation: 18, openEnded: true }, scene);
    cone.position.set(x, y, z);
    cone.rotation.x = rx;
    cone.material = shaftMat;
    cone.isPickable = false;
  });
}

/** Suspended architectural lobby marquee ("BLACKVAULT · AI RESEARCH TOWER") & gallery sconces. */
export function buildAtriumBranding(scene, mats, x, y, z) {
  const g = new B.TransformNode("atriumBrand", scene);
  g.position.set(x, y, z);
  const backing = B.MeshBuilder.CreateBox("abBack", { width: 8.6, height: 1.62, depth: 0.18 }, scene);
  backing.material = mats.obsidian; backing.parent = g;
  const face = B.MeshBuilder.CreatePlane("abFace", { width: 8.4, height: 1.48 }, scene);
  face.position.z = -0.10;
  const m = new B.StandardMaterial("abMat", scene);
  const t = makeMarqueeTexture(scene);
  m.diffuseTexture = t; m.emissiveTexture = t;
  m.emissiveColor = new B.Color3(0.92, 0.92, 0.92);
  face.material = m; face.parent = g;
  [-3.2, 3.2].forEach((rx) => {
    const rod = B.MeshBuilder.CreateCylinder("abRod", { diameter: 0.028, height: 6.4 }, scene);
    rod.position.set(rx, 4.0, 0); rod.material = mats.brass; rod.parent = g;
  });
}

/** Gallery picture light sconce mounted cleanly above framed artwork. */
export function buildGalleryLight(scene, mats, x, y, z, rotY) {
  const g = new B.TransformNode("galLight", scene);
  g.position.set(x, y, z); g.rotation.y = rotY;
  const bar = B.MeshBuilder.CreateBox("glBar", { width: 1.25, height: 0.06, depth: 0.10 }, scene);
  bar.position.set(0, 1.56, -0.22); bar.material = mats.brass; bar.parent = g;
  const strip = B.MeshBuilder.CreateBox("glStr", { width: 1.12, height: 0.02, depth: 0.05 }, scene);
  strip.position.set(0, 1.52, -0.22); strip.material = mats.glowAmber; strip.parent = g;
}

/** Multi-story architectural mezzanine balcony lining upper lobby walls. */
export function buildAtriumMezzanine(scene, mats, zStart = -6, zEnd = 24, y = 5.45) {
  const len = zEnd - zStart;
  const midZ = (zStart + zEnd) / 2;
  [-1, 1].forEach((side) => {
    const xBase = side * 12.15;
    // Cantilevered deck slab + recessed brass underside fascia
    const deck = B.MeshBuilder.CreateBox("mzDeck", { width: 3.3, height: 0.28, depth: len }, scene);
    deck.position.set(xBase, y, midZ); deck.material = mats.obsidian;
    const fascia = B.MeshBuilder.CreateBox("mzFascia", { width: 0.08, height: 0.12, depth: len }, scene);
    fascia.position.set(xBase - side * 1.66, y - 0.08, midZ); fascia.material = mats.brass;
    // Warm recessed cove glow strip beneath balcony lip
    const cove = B.MeshBuilder.CreateBox("mzCove", { width: 0.06, height: 0.04, depth: len - 1.2 }, scene);
    cove.position.set(xBase - side * 1.52, y - 0.16, midZ); cove.material = mats.glowAmber;
    // Glass balustrade guardrail + brushed brass top handrail
    const glass = B.MeshBuilder.CreateBox("mzGlass", { width: 0.05, height: 1.05, depth: len }, scene);
    glass.position.set(xBase - side * 1.58, y + 0.68, midZ); glass.material = mats.glass;
    const rail = B.MeshBuilder.CreateBox("mzRail", { width: 0.10, height: 0.06, depth: len }, scene);
    rail.position.set(xBase - side * 1.58, y + 1.22, midZ); rail.material = mats.brass;
    // Vertical steel stanchions + structural drop columns
    for (let z = zStart + 1; z <= zEnd - 1; z += 5.5) {
      const post = B.MeshBuilder.CreateBox("mzPost", { width: 0.09, height: 1.16, depth: 0.09 }, scene);
      post.position.set(xBase - side * 1.58, y + 0.64, z); post.material = mats.steel;
    }
    // Decorative upper-floor glowing office window bay behind the balcony
    const upperWin = B.MeshBuilder.CreateBox("mzWin", { width: 0.08, height: 3.1, depth: len - 4 }, scene);
    upperWin.position.set(side * 13.72, y + 2.2, midZ); upperWin.material = mats.obsidian;
    for (let z = zStart + 4; z < zEnd - 2; z += 4.2) {
      const mull = B.MeshBuilder.CreateBox("mzMull", { width: 0.14, height: 3.2, depth: 0.12 }, scene);
      mull.position.set(side * 13.68, y + 2.2, z); mull.material = mats.steel;
    }
  });
}

/** High-resolution brushed-brass lobby compass medallion inlay on spawn floor. */
export function buildSpawnMedallion(scene, mats, x = 0, z = -2.8) {
  const tex = new B.DynamicTexture("medallionTex", { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, 512, 512);
  ctx.strokeStyle = "rgba(255, 212, 0, 0.90)";
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(256, 256, 224, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(242, 237, 228, 0.55)";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(256, 256, 180, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(255, 212, 0, 0.55)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 180, 256 + Math.sin(a) * 180);
    ctx.lineTo(256 + Math.cos(a) * 224, 256 + Math.sin(a) * 224);
    ctx.stroke();
  }
  ctx.fillStyle = "#FFD400";
  ctx.font = "800 22px 'Archivo', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BLACKVAULT · F01", 256, 134);
  ctx.fillStyle = "#F2EDE4";
  ctx.fillText("NORTH → SECTOR 01", 256, 392);
  tex.hasAlpha = true;
  tex.update();

  const mat = new B.StandardMaterial("medMat", scene);
  mat.diffuseTexture = tex;
  mat.opacityTexture = tex;
  mat.emissiveTexture = tex;
  mat.emissiveColor = new B.Color3(0.45, 0.42, 0.34);
  mat.disableLighting = true;
  mat.zOffset = -2;
  const disc = B.MeshBuilder.CreatePlane("spawnMedallion", { size: 4.8 }, scene);
  disc.rotation.x = Math.PI / 2;
  disc.position.set(x, 0.02, z);
  disc.material = mat;
  disc.isPickable = false;
}

/** Overhead industrial cable trays connecting server racks in tech wings. */
export function buildCableTray(scene, mats, x, zStart, zEnd, y = 3.25) {
  const len = zEnd - zStart;
  const tray = B.MeshBuilder.CreateBox("cTray", { width: 0.72, height: 0.08, depth: len }, scene);
  tray.position.set(x, y, (zStart + zEnd) / 2); tray.material = mats.steel;
  const conduit = B.MeshBuilder.CreateBox("cCond", { width: 0.08, height: 0.05, depth: len }, scene);
  conduit.position.set(x + (x > 0 ? -0.22 : 0.22), y + 0.06, (zStart + zEnd) / 2); conduit.material = mats.glowTeal;
}

/** Glass pastry cloche + brass tray on the espresso bar counter. */
export function buildPastryCloche(scene, mats, x, y, z) {
  const g = new B.TransformNode("cloche", scene);
  g.position.set(x, y, z);
  const tray = B.MeshBuilder.CreateCylinder("clTray", { diameter: 0.42, height: 0.03 }, scene);
  tray.material = mats.brass; tray.parent = g;
  const dome = B.MeshBuilder.CreateSphere("clDome", { diameter: 0.36, slice: 0.55 }, scene);
  dome.position.y = 0.02; dome.material = mats.glass; dome.parent = g;
  const knob = B.MeshBuilder.CreateSphere("clKnob", { diameter: 0.05 }, scene);
  knob.position.y = 0.21; knob.material = mats.brass; knob.parent = g;
  [-0.08, 0.08].forEach((ox) => {
    const p = B.MeshBuilder.CreateSphere("pastry", { diameterX: 0.12, diameterY: 0.08, diameterZ: 0.10 }, scene);
    p.position.set(ox, 0.05, 0); p.material = mats.oakLight; p.parent = g;
  });
}

/** Subtle rising steam particles above the commercial espresso machine. */
export function buildEspressoSteam(scene, moteTex, x, y, z) {
  const ps = new B.ParticleSystem("steam", 28, scene);
  ps.particleTexture = moteTex;
  ps.emitter = new B.Vector3(x, y, z);
  ps.minEmitBox = new B.Vector3(-0.14, 0, -0.22);
  ps.maxEmitBox = new B.Vector3(0.14, 0.05, 0.22);
  ps.color1 = new B.Color4(0.95, 0.96, 0.98, 0.20);
  ps.color2 = new B.Color4(0.88, 0.92, 0.95, 0.12);
  ps.colorDead = new B.Color4(1, 1, 1, 0.0);
  ps.minSize = 0.08; ps.maxSize = 0.24;
  ps.minLifeTime = 1.1; ps.maxLifeTime = 2.0;
  ps.emitRate = 9;
  ps.direction1 = new B.Vector3(-0.04, 0.35, -0.04);
  ps.direction2 = new B.Vector3(0.04, 0.58, 0.04);
  ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
  ps.start();
  return ps;
}

/** Sleek open laptop + architectural book stack on the lobby lounge table. */
export function buildTableProps(scene, mats, x, y, z) {
  const g = new B.TransformNode("tableProps", scene);
  g.position.set(x, y, z);
  const book1 = B.MeshBuilder.CreateBox("bk1", { width: 0.34, height: 0.04, depth: 0.24 }, scene);
  book1.position.set(-0.24, 0.02, 0.16); book1.rotation.y = 0.3; book1.material = mats.obsidian; book1.parent = g;
  const book2 = B.MeshBuilder.CreateBox("bk2", { width: 0.30, height: 0.03, depth: 0.22 }, scene);
  book2.position.set(-0.24, 0.055, 0.16); book2.rotation.y = 0.12; book2.material = mats.brass; book2.parent = g;
  // Open minimalist laptop
  const base = B.MeshBuilder.CreateBox("lpB", { width: 0.36, height: 0.016, depth: 0.24 }, scene);
  base.position.set(0.28, 0.01, -0.18); base.rotation.y = -0.5; base.material = mats.chrome; base.parent = g;
  const lid = B.MeshBuilder.CreateBox("lpL", { width: 0.36, height: 0.22, depth: 0.012 }, scene);
  lid.position.set(0.32, 0.11, -0.27); lid.rotation.y = -0.5; lid.rotation.x = -0.28; lid.material = mats.obsidian; lid.parent = g;
}

/** Modern glass & walnut acoustic focus/phone booth for real AI HQ feel. */
export function buildFocusPod(scene, mats, addCollider, x, z, side = 1) {
  const g = new B.TransformNode("focusPod", scene);
  g.position.set(x, 0, z);
  const rotY = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  g.rotation.y = rotY;

  const plinth = B.MeshBuilder.CreateBox("fpBase", { width: 1.8, height: 0.08, depth: 1.6 }, scene);
  plinth.position.y = 0.04; plinth.material = mats.obsidian; plinth.parent = g;
  const roof = B.MeshBuilder.CreateBox("fpRoof", { width: 1.86, height: 0.16, depth: 1.66 }, scene);
  roof.position.y = 2.46; roof.material = mats.obsidian; roof.parent = g;
  const trim = B.MeshBuilder.CreateBox("fpTrim", { width: 1.88, height: 0.04, depth: 0.06 }, scene);
  trim.position.set(0, 2.38, -0.82); trim.material = mats.glowAmber; trim.parent = g;
  const back = B.MeshBuilder.CreateBox("fpBack", { width: 1.8, height: 2.38, depth: 0.12 }, scene);
  back.position.set(0, 1.24, 0.74); back.material = mats.walnut; back.parent = g;
  [-0.86, 0.86].forEach((sx) => {
    const wall = B.MeshBuilder.CreateBox("fpSide", { width: 0.08, height: 2.38, depth: 1.56 }, scene);
    wall.position.set(sx, 1.24, 0); wall.material = mats.obsidian; wall.parent = g;
  });
  const doorGlass = B.MeshBuilder.CreateBox("fpGlass", { width: 1.64, height: 2.28, depth: 0.04 }, scene);
  doorGlass.position.set(0, 1.22, -0.78); doorGlass.material = mats.glass; doorGlass.parent = g;
  const handle = B.MeshBuilder.CreateBox("fpHandle", { width: 0.05, height: 0.42, depth: 0.08 }, scene);
  handle.position.set(0.58, 1.15, -0.82); handle.material = mats.brass; handle.parent = g;
  // Interior acoustic oak ledge + stool
  const desk = B.MeshBuilder.CreateBox("fpDesk", { width: 1.48, height: 0.06, depth: 0.46 }, scene);
  desk.position.set(0, 0.92, 0.44); desk.material = mats.oakLight; desk.parent = g;
  const stool = B.MeshBuilder.CreateCylinder("fpStool", { diameter: 0.42, height: 0.56 }, scene);
  stool.position.set(0, 0.34, -0.05); stool.material = mats.fabric; stool.parent = g;

  addCollider(x - 0.95, x + 0.95, z - 1.02, z + 1.02);
}

/** Suspended dual-tier brass & obsidian architectural halo chandelier above lobby spine. */
export function buildAtriumChandelier(scene, mats, x = 0, y = 8.4, z = 4.2) {
  const g = new B.TransformNode("chandelier", scene);
  g.position.set(x, y, z);
  const outer = B.MeshBuilder.CreateTorus("chOut", { diameter: 6.2, thickness: 0.14, tessellation: 36 }, scene);
  outer.material = mats.obsidian; outer.parent = g;
  const outerRim = B.MeshBuilder.CreateTorus("chOutRim", { diameter: 6.22, thickness: 0.04, tessellation: 36 }, scene);
  outerRim.position.y = -0.08; outerRim.material = mats.glowAmber; outerRim.parent = g;
  const inner = B.MeshBuilder.CreateTorus("chIn", { diameter: 3.4, thickness: 0.10, tessellation: 28 }, scene);
  inner.position.y = -0.55; inner.material = mats.brass; inner.parent = g;
  [0, 1, 2, 3].forEach((i) => {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rod = B.MeshBuilder.CreateCylinder("chRod", { diameter: 0.025, height: 2.8 }, scene);
    rod.position.set(Math.cos(a) * 3.0, 1.4, Math.sin(a) * 3.0); rod.material = mats.steel; rod.parent = g;
  });
}

/** Crisp dark obsidian baseboard skirting where perimeter walls meet the terrazzo floor. */
export function buildArchitecturalSkirting(scene, mats, zStart, zEnd, towerW) {
  const len = zEnd - zStart;
  const midZ = (zStart + zEnd) / 2;
  [-1, 1].forEach((side) => {
    const skirt = B.MeshBuilder.CreateBox("skirt", { width: 0.08, height: 0.22, depth: len }, scene);
    skirt.position.set(side * (towerW / 2 - 0.26), 0.11, midZ);
    skirt.material = mats.obsidian;
    const accent = B.MeshBuilder.CreateBox("skirtAcc", { width: 0.04, height: 0.03, depth: len }, scene);
    accent.position.set(side * (towerW / 2 - 0.30), 0.23, midZ);
    accent.material = mats.brass;
  });
}

/** Dark obsidian tile backsplash behind the espresso bar menu & floating mug shelf. */
export function buildEspressoBacksplash(scene, mats, x, z) {
  const back = B.MeshBuilder.CreateBox("cbBack", { width: 0.08, height: 2.6, depth: 4.5 }, scene);
  back.position.set(x + 1.48, 2.3, z);
  back.material = mats.obsidian;
}

/**
 * Collapses hundreds of static office meshes sharing the same material into ~20 draw calls.
 * Preserves world positions/rotations/scales while slashing WebGL driver overhead dramatically.
 */
export function mergeStaticMeshesByMaterial(scene, isDynamicFn, shadowCasterSet) {
  const totalBefore = scene.meshes.length;
  const buckets = new Map();

  for (let i = 0; i < scene.meshes.length; i++) {
    const m = scene.meshes[i];
    if (!m || !m.material || m.getTotalVertices() === 0) continue;
    if (isDynamicFn(m) || shadowCasterSet.has(m)) continue;
    if (m.material.getClassName && m.material.getClassName() === "ShaderMaterial") continue;
    if (!m.isVerticesDataPresent || !m.isVerticesDataPresent(B.VertexBuffer.UVKind)) continue;
    // Keep thin floor decals/planes unmerged to preserve exact zOffset/depth ordering
    if (m.name === "floor" || m.name === "lobbyRunner" || m.name === "spawnMedallion" || m.name === "auroraWin" || m.name === "vaultSky" || m.name === "atriumSky") continue;
    // Group per-room band (20m buckets?) so distant wings remain frustum-cullable!
    m.computeWorldMatrix(true);
    const wz = m.getAbsolutePosition().z;
    const isTransparent = m.material.alpha < 0.99 || (m.material.hasAlpha && m.material.hasAlpha()) || m.material.alphaMode === B.Constants.ALPHA_ADD;
    const zone = Math.max(-1, Math.floor((wz + 10) / 36));
    // Global long spans stay in their own single bucket; furniture groups cleanly by zone
    const spansTower = m.name === "sideU" || m.name === "sideL" || m.name === "sideR" || m.name === "guide" || m.name === "skirt" || m.name === "skirtAcc";
    const key = `${m.material.uniqueId}|${m.receiveShadows ? 1 : 0}|${isTransparent ? 1 : 0}|${spansTower ? "G" : zone}`;
    let list = buckets.get(key);
    if (!list) { list = []; buckets.set(key, list); }
    list.push(m);
  }

  let mergedGroups = 0;
  let collapsedCount = 0;

  buckets.forEach((list) => {
    if (list.length < 2) return;
    const mat = list[0].material;
    const rxShadow = list[0].receiveShadows;
    // Detach cleanly preserving exact world transform before Babylon MergeMeshes
    for (let i = 0; i < list.length; i++) {
      if (list[i].parent) list[i].setParent(null);
      list[i].computeWorldMatrix(true);
    }
    const merged = B.Mesh.MergeMeshes(list, true, true, undefined, false, false);
    if (merged) {
      merged.name = `staticMerged_${mat.name}_${mergedGroups}`;
      merged.material = mat;
      merged.receiveShadows = rxShadow;
      merged.isPickable = false;
      merged.freezeWorldMatrix();
      merged.doNotSyncBoundingInfo = true;
      mergedGroups++;
      collapsedCount += list.length - 1;
    }
  });

  // Ensure any remaining unmerged static meshes are frozen and non-pickable
  for (let i = 0; i < scene.meshes.length; i++) {
    const m = scene.meshes[i];
    if (!isDynamicFn(m)) {
      m.isPickable = false;
      m.freezeWorldMatrix();
      m.doNotSyncBoundingInfo = true;
    }
  }

  return { before: totalBefore, after: scene.meshes.length, collapsed: collapsedCount, groups: mergedGroups };
}

/** Crisp high-rise twilight skyline behind recessed curtain-wall windows (zero grain). */
export function makeCityWindowTexture(scene) {
  const tex = new B.DynamicTexture("cityWinTex", { width: 512, height: 256 }, scene, true);
  const ctx = tex.getContext();
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0.0, "#0A1424");
  sky.addColorStop(0.58, "#152B44");
  sky.addColorStop(0.84, "#24435E");
  sky.addColorStop(1.0, "#384A52");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle distant stars
  for (let i = 0; i < 36; i++) {
    const sx = (i * 97 + 19) % 512;
    const sy = (i * 41 + 7) % 108;
    ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.75)" : "rgba(186,230,253,0.45)";
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Layered dark skyscraper silhouettes with deterministic warm/teal office windows
  const backTowers = [
    [12, 130, 54], [74, 96, 62], [148, 140, 48], [208, 78, 74],
    [292, 118, 58], [358, 86, 68], [434, 128, 64],
  ];
  backTowers.forEach(([x, y, w], ti) => {
    ctx.fillStyle = "#0C1520";
    ctx.fillRect(x, y, w, 256 - y);
    for (let wy = y + 10; wy < 248; wy += 12) {
      for (let wx = x + 6; wx < x + w - 8; wx += 10) {
        const h = ((wx * 13 + wy * 7 + ti * 29) % 11);
        if (h > 4) {
          ctx.fillStyle = h > 8 ? "rgba(255,212,0,0.68)" : h > 6 ? "rgba(148,226,213,0.42)" : "rgba(242,237,228,0.34)";
          ctx.fillRect(wx, wy, 5, 5);
        }
      }
    }
  });
  // Foreground mid-tone towers + warm rooftop aviation beacons
  const frontTowers = [
    [0, 174, 42], [46, 154, 48], [122, 168, 56], [190, 148, 44],
    [264, 160, 52], [330, 138, 46], [404, 164, 58], [472, 150, 40],
  ];
  frontTowers.forEach(([x, y, w], ti) => {
    ctx.fillStyle = "#070C14";
    ctx.fillRect(x, y, w, 256 - y);
    if (ti % 2 === 1) {
      ctx.fillStyle = "#FFD400";
      ctx.fillRect(x + w * 0.5 - 2, y - 3, 4, 3);
    }
    for (let wy = y + 12; wy < 248; wy += 14) {
      for (let wx = x + 6; wx < x + w - 8; wx += 11) {
        const h = ((wx * 17 + wy * 3 + ti * 19) % 9);
        if (h > 4) {
          ctx.fillStyle = h === 8 ? "rgba(255,212,0,0.58)" : "rgba(226,232,240,0.28)";
          ctx.fillRect(wx, wy, 5, 6);
        }
      }
    }
  });

  // Soft horizon glow bar
  const glow = ctx.createLinearGradient(0, 210, 0, 256);
  glow.addColorStop(0, "rgba(255,212,0,0.0)");
  glow.addColorStop(1, "rgba(255,212,0,0.12)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 210, 512, 46);
  tex.update();
  return tex;
}

/** Crisp architectural ML glass whiteboard texture. */
export function makeWhiteboardTexture(scene, topic = "kmeans") {
  const tex = new B.DynamicTexture("wbTex_" + topic, { width: 512, height: 320 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#F5F2EB";
  ctx.fillRect(0, 0, 512, 320);
  // Subtle dry-erase dot grid
  ctx.fillStyle = "rgba(14,14,14,0.07)";
  for (let y = 24; y < 300; y += 24) {
    for (let x = 24; x < 490; x += 24) ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = "#0E0E0E";
  ctx.fillRect(0, 0, 512, 44);
  ctx.fillStyle = "#FFD400";
  ctx.font = "800 20px 'Archivo', sans-serif";
  const titles = {
    kmeans: "SPRINT NOTE · K-MEANS CLUSTERING",
    gradient: "LAB 02 · GRADIENT DESCENT CURVE",
    clean: "PIPELINE · DATA CLEANING RULES",
  };
  ctx.fillText(titles[topic] || titles.clean, 22, 29);

  if (topic === "gradient") {
    ctx.strokeStyle = "#0E0E0E"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(54, 74); ctx.lineTo(54, 266); ctx.lineTo(466, 266); ctx.stroke();
    ctx.strokeStyle = "#0F766E"; ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const px = 68 + i * 9.5;
      const t = (i - 22) / 14;
      const py = 246 - t * t * 62;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = "#D97706";
    [[118, 184], [164, 219], [220, 240], [278, 246]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = "#0E0E0E"; ctx.font = "700 18px 'JetBrains Mono', monospace";
    ctx.fillText("w := w - α · ∂L/∂w   (min loss!)", 108, 102);
  } else if (topic === "kmeans") {
    const groups = [
      ["#0F766E", [[110,140],[135,120],[96,174],[152,162]], 124, 148],
      ["#D97706", [[295,112],[320,136],[280,152],[338,108]], 308, 128],
      ["#2563EB", [[356,220],[392,208],[370,248],[412,238]], 382, 228],
    ];
    groups.forEach(([col, pts, cx, cy]) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.arc(cx, cy, 48, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = col;
      pts.forEach(([px, py]) => { ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = "#0E0E0E";
      ctx.fillRect(cx - 5, cy - 5, 10, 10);
    });
    ctx.fillStyle = "#0E0E0E"; ctx.font = "700 17px 'JetBrains Mono', monospace";
    ctx.fillText("K = 3 centroids · inertia ↓", 52, 286);
  } else {
    const lines = [
      "1. Drop rows where record is None",
      "2. Clamp negative salaries → 0",
      "3. Trim whitespace: name.strip()",
      "4. Scale numeric cols to [0, 1]",
      "→ Ready for train / val split!",
    ];
    lines.forEach((l, i) => {
      ctx.fillStyle = i === lines.length - 1 ? "#0F766E" : "#1E293B";
      ctx.font = i === lines.length - 1 ? "800 20px 'JetBrains Mono', monospace" : "600 19px 'JetBrains Mono', monospace";
      ctx.fillText(l, 42, 98 + i * 38);
    });
    ctx.fillStyle = "#FFD400";
    ctx.fillRect(42, 272, 220, 6);
  }
  tex.update();
  return tex;
}

/** Slatted oak acoustic entrance feature wall + brass logo frame + glass speed-gates behind spawn. */
export function buildEntranceFeatureWall(scene, mats, addCollider, z = -7.65) {
  const g = new B.TransformNode("entranceFeature", scene);
  g.position.set(0, 0, z);

  // Recessed dark acoustic backing panel
  const back = B.MeshBuilder.CreateBox("efBack", { width: 16.0, height: 8.6, depth: 0.24 }, scene);
  back.position.set(0, 4.3, 0.28); back.material = mats.obsidian; back.parent = g;

  // Crisp vertical architectural walnut slats across full lobby feature wall
  for (let x = -7.6; x <= 7.6; x += 0.52) {
    const slat = B.MeshBuilder.CreateBox("efSlat", { width: 0.16, height: 8.2, depth: 0.18 }, scene);
    slat.position.set(x, 4.25, 0.44); slat.material = mats.walnut; slat.parent = g;
  }

  // Warm vertical recessed LED cove accents framing the feature bay
  [-7.95, 7.95].forEach((lx) => {
    const cove = B.MeshBuilder.CreateBox("efCove", { width: 0.10, height: 8.4, depth: 0.10 }, scene);
    cove.position.set(lx, 4.25, 0.46); cove.material = mats.glowAmber; cove.parent = g;
  });
  const topTrim = B.MeshBuilder.CreateBox("efTop", { width: 16.3, height: 0.16, depth: 0.30 }, scene);
  topTrim.position.set(0, 8.56, 0.42); topTrim.material = mats.brass; topTrim.parent = g;

  // Executive brand plaque facing forward (+Z)
  const plaque = B.MeshBuilder.CreateBox("efPlaque", { width: 7.2, height: 1.5, depth: 0.16 }, scene);
  plaque.position.set(0, 4.8, 0.58); plaque.material = mats.obsidian; plaque.parent = g;
  const face = B.MeshBuilder.CreatePlane("efFace", { width: 7.0, height: 1.32 }, scene);
  face.position.set(0, 4.8, 0.67); face.rotation.y = Math.PI;
  const fm = new B.StandardMaterial("efFaceMat", scene);
  const ft = makeMarqueeTexture(scene, "BLACKVAULT", "SECTOR 01 · SECURE ACCESS");
  fm.diffuseTexture = ft; fm.emissiveTexture = ft;
  fm.emissiveColor = new B.Color3(0.88, 0.88, 0.88);
  face.material = fm; face.parent = g;

  // Sleek flanking glass security turnstile pedestals (leaves wide clear spawn center!)
  [-3.8, -2.0, 2.0, 3.8].forEach((tx, idx) => {
    const ped = B.MeshBuilder.CreateBox("gtPed", { width: 0.24, height: 0.98, depth: 1.45 }, scene);
    ped.position.set(tx, 0.49, 1.55); ped.material = mats.obsidian; ped.parent = g;
    const cap = B.MeshBuilder.CreateBox("gtCap", { width: 0.26, height: 0.05, depth: 1.48 }, scene);
    cap.position.set(tx, 0.99, 1.55); cap.material = mats.steel; cap.parent = g;
    const led = B.MeshBuilder.CreateBox("gtLed", { width: 0.28, height: 0.04, depth: 0.34 }, scene);
    led.position.set(tx, 0.99, 2.06); led.material = mats.glowTeal; led.parent = g;
    if (idx === 0 || idx === 2) {
      const gate = B.MeshBuilder.CreateBox("gtGlass", { width: 1.52, height: 0.82, depth: 0.04 }, scene);
      gate.position.set(tx + 0.9, 0.56, 1.55); gate.material = mats.glass; gate.parent = g;
    }
  });
  addCollider(-4.0, -1.8, z + 0.75, z + 2.35);
  addCollider(1.8, 4.0, z + 0.75, z + 2.35);
}

/** Recessed twilight city skyline curtain-wall window bays along office corridor walls. */
export function buildWindowCurtainWall(scene, mats, cityMat, side, zStart, zEnd, yCenter = 3.9, height = 2.6, bayLen = 6.4, step = 10.5) {
  const xWall = side * 13.74;
  for (let z = zStart; z + bayLen <= zEnd; z += step) {
    const midZ = z + bayLen / 2;
    const pane = B.MeshBuilder.CreatePlane("cityWin", { width: bayLen, height }, scene);
    pane.position.set(xWall - side * 0.05, yCenter, midZ);
    pane.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    pane.material = cityMat;

    // Crisp steel exterior frame + vertical mullions + warm brass sill
    const sill = B.MeshBuilder.CreateBox("cwSill", { width: 0.20, height: 0.10, depth: bayLen + 0.24 }, scene);
    sill.position.set(xWall - side * 0.10, yCenter - height / 2, midZ); sill.material = mats.brass;
    const head = B.MeshBuilder.CreateBox("cwHead", { width: 0.20, height: 0.12, depth: bayLen + 0.24 }, scene);
    head.position.set(xWall - side * 0.10, yCenter + height / 2, midZ); head.material = mats.steel;
    for (let m = 0; m <= 2; m++) {
      const mz = z + (m / 2) * bayLen;
      const mull = B.MeshBuilder.CreateBox("cwMull", { width: 0.18, height: height + 0.16, depth: 0.12 }, scene);
      mull.position.set(xWall - side * 0.10, yCenter, mz); mull.material = mats.steel;
    }
  }
}

/** Rolling architectural glass whiteboard with real ML plot & marker tray. */
export function buildGlassWhiteboard(scene, mats, addCollider, x, z, rotY = 0, topic = "kmeans") {
  const g = new B.TransformNode("whiteboard_" + topic, scene);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const board = B.MeshBuilder.CreateBox("wbFrame", { width: 2.32, height: 1.48, depth: 0.08 }, scene);
  board.position.y = 1.48; board.material = mats.obsidian; board.parent = g;
  const trim = B.MeshBuilder.CreateBox("wbTrim", { width: 2.36, height: 0.05, depth: 0.10 }, scene);
  trim.position.y = 2.22; trim.material = mats.brass; trim.parent = g;
  const face = B.MeshBuilder.CreatePlane("wbFace", { width: 2.18, height: 1.34 }, scene);
  face.position.set(0, 1.48, -0.048);
  const wm = new B.StandardMaterial("wbMat_" + topic, scene);
  const wt = makeWhiteboardTexture(scene, topic);
  wm.diffuseTexture = wt; wm.emissiveTexture = wt;
  wm.emissiveColor = new B.Color3(0.40, 0.40, 0.40);
  wm.backFaceCulling = false;
  face.material = wm; face.parent = g;

  const tray = B.MeshBuilder.CreateBox("wbTray", { width: 1.9, height: 0.04, depth: 0.16 }, scene);
  tray.position.set(0, 0.72, -0.10); tray.material = mats.chrome; tray.parent = g;
  const eraser = B.MeshBuilder.CreateBox("wbEr", { width: 0.16, height: 0.05, depth: 0.07 }, scene);
  eraser.position.set(-0.52, 0.76, -0.11); eraser.material = mats.obsidian; eraser.parent = g;
  const marker = B.MeshBuilder.CreateCylinder("wbMk", { diameter: 0.028, height: 0.16 }, scene);
  marker.rotation.z = Math.PI / 2; marker.position.set(-0.24, 0.75, -0.11); marker.material = mats.glowAmber; marker.parent = g;

  [-1.08, 1.08].forEach((lx) => {
    const leg = B.MeshBuilder.CreateBox("wbLeg", { width: 0.06, height: 1.48, depth: 0.06 }, scene);
    leg.position.set(lx, 0.74, 0); leg.material = mats.steel; leg.parent = g;
    const foot = B.MeshBuilder.CreateBox("wbFoot", { width: 0.08, height: 0.05, depth: 0.68 }, scene);
    foot.position.set(lx, 0.04, 0); foot.material = mats.obsidian; foot.parent = g;
  });

  const cx = Math.abs(Math.cos(rotY)) * 1.2 + Math.abs(Math.sin(rotY)) * 0.4;
  const cz = Math.abs(Math.sin(rotY)) * 1.2 + Math.abs(Math.cos(rotY)) * 0.4;
  addCollider(x - cx, x + cx, z - cz, z + cz);
}

/** Architectural indoor fiddle-leaf tree framing lobby and blast-door portals. */
export function buildFloorTree(scene, mats, addCollider, x, z, scale = 1.0) {
  const g = new B.TransformNode("floorTree", scene);
  g.position.set(x, 0, z);
  g.scaling.setAll(scale);

  const pot = B.MeshBuilder.CreateCylinder("ftPot", { diameterTop: 0.76, diameterBottom: 0.56, height: 0.78, tessellation: 14 }, scene);
  pot.position.y = 0.39; pot.material = mats.obsidian; pot.parent = g;
  const rim = B.MeshBuilder.CreateTorus("ftRim", { diameter: 0.76, thickness: 0.045, tessellation: 18 }, scene);
  rim.position.y = 0.78; rim.material = mats.brass; rim.parent = g;
  const soil = B.MeshBuilder.CreateCylinder("ftSoil", { diameter: 0.68, height: 0.04, tessellation: 12 }, scene);
  soil.position.y = 0.76; soil.material = mats.walnut; soil.parent = g;

  const trunks = [[0, 0, 1.95, 0.05], [0.06, 0.05, 1.48, -0.14], [-0.07, -0.04, 1.62, 0.12]];
  trunks.forEach(([tx, tz, h, tilt], i) => {
    const tr = B.MeshBuilder.CreateCylinder("ftTrunk", { diameterTop: 0.045, diameterBottom: 0.09, height: h, tessellation: 8 }, scene);
    tr.position.set(tx, 0.76 + h / 2, tz); tr.rotation.z = tilt; tr.material = mats.walnut; tr.parent = g;
    const crownY = 0.76 + h;
    for (let f = 0; f < 7; f++) {
      const a = (f / 7) * Math.PI * 2 + i * 0.8;
      const len = 0.56 + (f % 2) * 0.22;
      const leaf = B.MeshBuilder.CreateBox("ftLeaf", { width: 0.26, height: len, depth: 0.025 }, scene);
      leaf.position.set(tx + Math.cos(a) * 0.30, crownY + (f % 3) * 0.12, tz + Math.sin(a) * 0.30);
      leaf.rotation.y = -a + Math.PI / 2;
      leaf.rotation.x = 0.82 + (f % 2) * 0.24;
      leaf.material = f % 2 === 0 ? mats.leafBright : mats.leafDark;
      leaf.parent = g;
    }
  });
  addCollider(x - 0.5 * scale, x + 0.5 * scale, z - 0.5 * scale, z + 0.5 * scale);
}

/** Minimalist brushed-brass up/down architectural wall sconces on corridor pilasters. */
export function buildWallSconce(scene, mats, x, y, z, side = 1) {
  const g = new B.TransformNode("sconce", scene);
  g.position.set(x, y, z);
  const body = B.MeshBuilder.CreateBox("scB", { width: 0.12, height: 0.42, depth: 0.16 }, scene);
  body.material = mats.brass; body.parent = g;
  const topGlow = B.MeshBuilder.CreateBox("scTop", { width: 0.10, height: 0.04, depth: 0.14 }, scene);
  topGlow.position.set(-side * 0.01, 0.22, 0); topGlow.material = mats.glowAmber; topGlow.parent = g;
  const botGlow = B.MeshBuilder.CreateBox("scBot", { width: 0.10, height: 0.04, depth: 0.14 }, scene);
  botGlow.position.set(-side * 0.01, -0.22, 0); botGlow.material = mats.glowAmber; botGlow.parent = g;
}

/** Sleek chilled water dispenser + paper cup rack for authentic modern office detail. */
export function buildWaterStation(scene, mats, addCollider, x, z) {
  const g = new B.TransformNode("waterStn", scene);
  g.position.set(x, 0, z);
  const body = B.MeshBuilder.CreateBox("wsB", { width: 0.52, height: 1.18, depth: 0.48 }, scene);
  body.position.y = 0.59; body.material = mats.obsidian; body.parent = g;
  const trim = B.MeshBuilder.CreateBox("wsT", { width: 0.54, height: 0.04, depth: 0.50 }, scene);
  trim.position.y = 1.18; trim.material = mats.chrome; trim.parent = g;
  const jug = B.MeshBuilder.CreateCylinder("wsJ", { diameter: 0.36, height: 0.48, tessellation: 14 }, scene);
  jug.position.y = 1.44; jug.material = mats.glass; jug.parent = g;
  const badge = B.MeshBuilder.CreateBox("wsBadge", { width: 0.24, height: 0.05, depth: 0.02 }, scene);
  badge.position.set(0, 0.98, -0.25); badge.material = mats.glowTeal; badge.parent = g;
  const tray = B.MeshBuilder.CreateBox("wsTray", { width: 0.30, height: 0.03, depth: 0.14 }, scene);
  tray.position.set(0, 0.72, -0.29); tray.material = mats.chrome; tray.parent = g;
  addCollider(x - 0.34, x + 0.34, z - 0.34, z + 0.34);
}

/** Low walnut credenza with multifunction office laser printer & stacked binders. */
export function buildPrinterCredenza(scene, mats, addCollider, x, z, rotY = 0) {
  const g = new B.TransformNode("printerCred", scene);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const cab = B.MeshBuilder.CreateBox("pcCab", { width: 2.1, height: 0.78, depth: 0.62 }, scene);
  cab.position.y = 0.39; cab.material = mats.walnut; cab.parent = g;
  const top = B.MeshBuilder.CreateBox("pcTop", { width: 2.16, height: 0.05, depth: 0.66 }, scene);
  top.position.y = 0.80; top.material = mats.ceramic; top.parent = g;
  const printer = B.MeshBuilder.CreateBox("pcPrn", { width: 0.74, height: 0.44, depth: 0.50 }, scene);
  printer.position.set(-0.46, 1.04, 0); printer.material = mats.obsidian; printer.parent = g;
  const paper = B.MeshBuilder.CreateBox("pcPap", { width: 0.40, height: 0.03, depth: 0.28 }, scene);
  paper.position.set(-0.46, 1.06, -0.24); paper.material = mats.ceramic; paper.parent = g;
  const led = B.MeshBuilder.CreateBox("pcLed", { width: 0.10, height: 0.03, depth: 0.02 }, scene);
  led.position.set(-0.20, 1.18, -0.26); led.material = mats.glowTeal; led.parent = g;
  // Binder stack + succulent pot
  const b1 = B.MeshBuilder.CreateBox("pcB1", { width: 0.32, height: 0.08, depth: 0.26 }, scene);
  b1.position.set(0.54, 0.87, 0.02); b1.material = mats.brass; b1.parent = g;
  const b2 = B.MeshBuilder.CreateBox("pcB2", { width: 0.28, height: 0.07, depth: 0.24 }, scene);
  b2.position.set(0.54, 0.945, 0.02); b2.rotation.y = 0.18; b2.material = mats.obsidian; b2.parent = g;

  const cx = Math.abs(Math.cos(rotY)) * 1.15 + Math.abs(Math.sin(rotY)) * 0.42;
  const cz = Math.abs(Math.sin(rotY)) * 1.15 + Math.abs(Math.cos(rotY)) * 0.42;
  addCollider(x - cx, x + cx, z - cz, z + cz);
}

/** Crisp architectural ceiling recessed linear light frames framing every wing. */
export function buildCeilingLightGrid(scene, mats, zStart, zEnd, y, step = 7.5) {
  for (let z = zStart; z < zEnd; z += step) {
    [-4.8, 4.8].forEach((ox) => {
      const strip = B.MeshBuilder.CreateBox("cPanel", { width: 3.4, height: 0.04, depth: 0.22 }, scene);
      strip.position.set(ox, y, z);
      strip.material = mats.panelLight;
    });
  }
}

/** Coffered glass atrium skylight looking up into the live animated twilight aurora shader. */
export function buildAtriumSkylight(scene, mats, auroraMat, zStart = -4.0, zEnd = 22.0, y = 11.12, skyW = 14.0) {
  const len = zEnd - zStart;
  const midZ = (zStart + zEnd) / 2;

  // Glowing overhead twilight sky plane
  const sky = B.MeshBuilder.CreatePlane("atriumSky", { width: skyW, height: len }, scene);
  sky.rotation.x = Math.PI / 2;
  sky.position.set(0, y + 0.65, midZ);
  sky.material = auroraMat;
  sky.isPickable = false;

  // Coffered steel skylight grid beams + brushed brass inner trim frame
  [-skyW / 2, skyW / 2].forEach((sx) => {
    const sideBeam = B.MeshBuilder.CreateBox("skBeam", { width: 0.42, height: 0.72, depth: len + 0.8 }, scene);
    sideBeam.position.set(sx, y + 0.28, midZ); sideBeam.material = mats.steel;
    const brass = B.MeshBuilder.CreateBox("skBrass", { width: 0.12, height: 0.12, depth: len + 0.4 }, scene);
    brass.position.set(sx - Math.sign(sx) * 0.22, y - 0.06, midZ); brass.material = mats.brass;
  });
  [zStart, zEnd].forEach((sz) => {
    const endBeam = B.MeshBuilder.CreateBox("skEnd", { width: skyW + 0.84, height: 0.72, depth: 0.42 }, scene);
    endBeam.position.set(0, y + 0.28, sz); endBeam.material = mats.steel;
  });
  for (let z = zStart + 4.3; z < zEnd - 2.0; z += 4.3) {
    const rib = B.MeshBuilder.CreateBox("skRib", { width: skyW, height: 0.24, depth: 0.16 }, scene);
    rib.position.set(0, y + 0.34, z); rib.material = mats.obsidian;
  }
  [-skyW * 0.22, skyW * 0.22].forEach((lx) => {
    const purlin = B.MeshBuilder.CreateBox("skPur", { width: 0.14, height: 0.22, depth: len }, scene);
    purlin.position.set(lx, y + 0.38, midZ); purlin.material = mats.steel;
  });
}

/** Sweeping cantilevered glass & walnut skybridge connecting both 2nd-floor mezzanine wings. */
export function buildMezzanineBridge(scene, mats, z = 19.2, y = 5.45) {
  const span = 21.4;
  const deck = B.MeshBuilder.CreateBox("mbDeck", { width: span, height: 0.34, depth: 2.85 }, scene);
  deck.position.set(0, y, z); deck.material = mats.obsidian;
  const soffit = B.MeshBuilder.CreateBox("mbSoff", { width: span - 0.4, height: 0.08, depth: 2.35 }, scene);
  soffit.position.set(0, y - 0.18, z); soffit.material = mats.walnut;
  [-1.42, 1.42].forEach((oz) => {
    const fascia = B.MeshBuilder.CreateBox("mbFas", { width: span, height: 0.10, depth: 0.08 }, scene);
    fascia.position.set(0, y - 0.06, z + oz); fascia.material = mats.brass;
    const cove = B.MeshBuilder.CreateBox("mbCove", { width: span - 1.2, height: 0.04, depth: 0.06 }, scene);
    cove.position.set(0, y - 0.18, z + oz * 0.90); cove.material = mats.glowAmber;
    const glass = B.MeshBuilder.CreateBox("mbGlass", { width: span, height: 1.08, depth: 0.05 }, scene);
    glass.position.set(0, y + 0.70, z + oz * 0.96); glass.material = mats.glass;
    const rail = B.MeshBuilder.CreateBox("mbRail", { width: span, height: 0.06, depth: 0.10 }, scene);
    rail.position.set(0, y + 1.26, z + oz * 0.96); rail.material = mats.brass;
  });
  [-6.5, 0, 6.5].forEach((px) => {
    [-1.36, 1.36].forEach((oz) => {
      const post = B.MeshBuilder.CreateBox("mbPost", { width: 0.08, height: 1.18, depth: 0.08 }, scene);
      post.position.set(px, y + 0.68, z + oz); post.material = mats.steel;
    });
  });
}

/** Architectural floating cantilevered walnut feature staircase rising to the west mezzanine. */
export function buildFeatureStaircase(scene, mats, addCollider, x = -11.4, zStart = -2.2, yTop = 5.45) {
  const steps = 15;
  const run = 7.4;
  const rise = yTop / steps;
  const depth = run / steps;

  // Heavy diagonal obsidian steel stringer beam
  const diagLen = Math.hypot(run, yTop);
  const slope = Math.atan2(yTop, run);
  const spine = B.MeshBuilder.CreateBox("stSpine", { width: 0.28, height: 0.26, depth: diagLen }, scene);
  spine.position.set(x, yTop / 2 - 0.12, zStart + run / 2);
  spine.rotation.x = -slope;
  spine.material = mats.obsidian;

  // Floating walnut treads + subtle glowing warm amber step-nose strips
  for (let i = 0; i < steps; i++) {
    const sy = (i + 0.65) * rise;
    const sz = zStart + i * depth;
    const tread = B.MeshBuilder.CreateBox("stTread", { width: 1.85, height: 0.10, depth: depth + 0.10 }, scene);
    tread.position.set(x, sy, sz); tread.material = mats.walnut;
    const nose = B.MeshBuilder.CreateBox("stNose", { width: 1.78, height: 0.025, depth: 0.04 }, scene);
    nose.position.set(x, sy - 0.055, sz - depth * 0.44); nose.material = mats.glowAmber;
  }

  // Sleek outer glass guardrail + angled brass handrail
  const rail = B.MeshBuilder.CreateBox("stRail", { width: 0.08, height: 0.06, depth: diagLen }, scene);
  rail.position.set(x + 0.90, yTop / 2 + 1.05, zStart + run / 2);
  rail.rotation.x = -slope;
  rail.material = mats.brass;
  const panel = B.MeshBuilder.CreateBox("stGlass", { width: 0.04, height: 0.95, depth: diagLen - 0.2 }, scene);
  panel.position.set(x + 0.90, yTop / 2 + 0.56, zStart + run / 2);
  panel.rotation.x = -slope;
  panel.material = mats.glass;

  addCollider(x - 1.15, x + 1.15, zStart - 0.4, zStart + run + 0.4);
}

/** Cinema-grade blast-door architectural portal framing: fluted timber fins, biometric scanner & floor chevrons. */
export function buildSectorPortalArch(scene, mats, accentMat, z, h = 9.0) {
  [-3.25, 3.25].forEach((sideX) => {
    for (let f = 0; f < 3; f++) {
      const fx = sideX + Math.sign(sideX) * (f * 0.42);
      const fin = B.MeshBuilder.CreateBox("spFin", { width: 0.16, height: h - 0.4, depth: 0.92 }, scene);
      fin.position.set(fx, (h - 0.4) / 2, z - 0.18);
      fin.material = mats.walnut;
    }
    const strip = B.MeshBuilder.CreateBox("spStrip", { width: 0.06, height: 4.55, depth: 0.08 }, scene);
    strip.position.set(Math.sign(sideX) * 2.86, 2.28, z - 0.42);
    strip.material = accentMat;
  });
  // Biometric keycard scanner pedestal beside right frame
  const scPed = B.MeshBuilder.CreateBox("bioPed", { width: 0.22, height: 1.24, depth: 0.22 }, scene);
  scPed.position.set(2.96, 0.62, z - 0.95); scPed.material = mats.obsidian;
  const scPad = B.MeshBuilder.CreateBox("bioPad", { width: 0.16, height: 0.24, depth: 0.04 }, scene);
  scPad.position.set(2.96, 1.18, z - 1.07); scPad.material = accentMat;
  // Illuminated recessed floor approach rails
  [-1.9, 1.9].forEach((rx) => {
    const rail = B.MeshBuilder.CreateBox("spFloor", { width: 0.08, height: 0.018, depth: 3.6 }, scene);
    rail.position.set(rx, 0.012, z - 2.3);
    rail.material = accentMat;
  });
}

/** Monumental Room 5 brutalist-luxury AI Vault Cathedral colonnade & stepped dais. */
export function buildVaultCathedral(scene, mats, vZ = 154, h = 14.5) {
  // Stepped circular obsidian-and-brass dais tiers beneath main vault astrolabe
  const tier1 = B.MeshBuilder.CreateCylinder("vcT1", { diameter: 15.6, height: 0.12, tessellation: 40 }, scene);
  tier1.position.set(0, 0.06, vZ); tier1.material = mats.obsidian;
  const ring1 = B.MeshBuilder.CreateTorus("vcR1", { diameter: 15.7, thickness: 0.08, tessellation: 48 }, scene);
  ring1.position.set(0, 0.13, vZ); ring1.material = mats.brass;

  // 8 towering colonnade pillars encircling the vault core with base uplights
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * 10.6;
    const pz = vZ + Math.sin(a) * 10.6;
    const col = B.MeshBuilder.CreateCylinder("vcCol", { diameterTop: 0.92, diameterBottom: 1.18, height: h - 0.6, tessellation: 12 }, scene);
    col.position.set(px, (h - 0.6) / 2, pz); col.material = mats.obsidian;
    const cap = B.MeshBuilder.CreateCylinder("vcCap", { diameterTop: 1.45, diameterBottom: 0.96, height: 0.55, tessellation: 12 }, scene);
    cap.position.set(px, h - 0.85, pz); cap.material = mats.brass;
    const up = B.MeshBuilder.CreateTorus("vcUp", { diameter: 1.24, thickness: 0.06, tessellation: 20 }, scene);
    up.position.set(px, 0.16, pz); up.material = i % 2 === 0 ? mats.glowAmber : mats.glowTeal;
  }

  // Overhead circular steel oculus ring framing the aurora sky window
  const oculus = B.MeshBuilder.CreateTorus("vcOc", { diameter: 19.6, thickness: 0.55, tessellation: 48 }, scene);
  oculus.position.set(0, h - 0.55, vZ); oculus.material = mats.steel;
  const oculusTrim = B.MeshBuilder.CreateTorus("vcOcT", { diameter: 19.0, thickness: 0.14, tessellation: 48 }, scene);
  oculusTrim.position.set(0, h - 0.82, vZ); oculusTrim.material = mats.brass;
}

/** Room 3 curved amphitheater lounge bench & overhead acoustic halo beneath the K-Means sculpture. */
export function buildClusteringAmphitheater(scene, mats, x = 0, z = 71) {
  const rug = B.MeshBuilder.CreateCylinder("caRug", { diameter: 9.2, height: 0.03, tessellation: 36 }, scene);
  rug.position.set(x, 0.015, z); rug.material = mats.rug;
  const ring = B.MeshBuilder.CreateTorus("caRing", { diameter: 9.3, thickness: 0.06, tessellation: 36 }, scene);
  ring.position.set(x, 0.03, z); ring.material = mats.brass;
  // Curved acoustic halo cloud suspended overhead
  const halo = B.MeshBuilder.CreateTorus("caHalo", { diameter: 7.4, thickness: 0.22, tessellation: 40 }, scene);
  halo.position.set(x, 7.6, z); halo.material = mats.walnut;
  const haloGlow = B.MeshBuilder.CreateTorus("caGlow", { diameter: 7.2, thickness: 0.06, tessellation: 40 }, scene);
  haloGlow.position.set(x, 7.48, z); haloGlow.material = mats.glowTeal;
  // 4 sleek modular lounge ottomans ringing the sculpture
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const ox = x + Math.cos(a) * 3.85;
    const oz = z + Math.sin(a) * 3.85;
    const seat = B.MeshBuilder.CreateBox("caOtt", { width: 1.55, height: 0.42, depth: 0.68 }, scene);
    seat.position.set(ox, 0.26, oz); seat.rotation.y = -a + Math.PI / 2; seat.material = mats.fabric;
    const base = B.MeshBuilder.CreateBox("caOB", { width: 1.48, height: 0.08, depth: 0.62 }, scene);
    base.position.set(ox, 0.04, oz); base.rotation.y = -a + Math.PI / 2; base.material = mats.walnut;
  }
}

/** High-resolution AI model training telemetry display board texture. */
export function makeTelemetryWallTexture(scene, label = "TRAINING CLUSTER · GPU-A100") {
  const tex = new B.DynamicTexture("telWall_" + label, { width: 1024, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#0E0E0E"; ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = "#FFD400"; ctx.lineWidth = 5; ctx.strokeRect(8, 8, 1008, 240);
  ctx.fillStyle = "#FFD400"; ctx.font = "800 22px 'JetBrains Mono', monospace";
  ctx.fillText(label, 34, 48);

  const metrics = [
    ["VAL ACCURACY", "98.4%", "#34D399"],
    ["TRAIN LOSS",   "0.018", "#FFD400"],
    ["EPOCH",        "42/50", "#38BDF8"],
    ["GPU LOAD",     "91.2%", "#F59E0B"],
  ];
  metrics.forEach(([k, v, c], i) => {
    const mx = 36 + i * 246;
    ctx.fillStyle = "#161616"; ctx.fillRect(mx, 74, 224, 146);
    ctx.fillStyle = "#9E9E9E"; ctx.font = "700 18px 'JetBrains Mono', monospace";
    ctx.fillText(k, mx + 20, 114);
    ctx.fillStyle = c; ctx.font = "900 46px 'Archivo', sans-serif";
    ctx.fillText(v, mx + 20, 180);
  });
  tex.update();
  return tex;
}

/** Suspended or wall-mounted sleek AI telemetry dashboard banner. */
export function buildTelemetryWall(scene, mats, x, y, z, rotY = 0, label = "TRAINING CLUSTER · GPU-A100") {
  const g = new B.TransformNode("telWall", scene);
  g.position.set(x, y, z); g.rotation.y = rotY;
  const frame = B.MeshBuilder.CreateBox("twFrame", { width: 5.8, height: 1.54, depth: 0.14 }, scene);
  frame.material = mats.obsidian; frame.parent = g;
  const face = B.MeshBuilder.CreatePlane("twFace", { width: 5.6, height: 1.4 }, scene);
  face.position.z = -0.08;
  const tm = new B.StandardMaterial("twMat_" + label, scene);
  const tt = makeTelemetryWallTexture(scene, label);
  tm.diffuseTexture = tt; tm.emissiveTexture = tt;
  tm.emissiveColor = new B.Color3(0.86, 0.86, 0.86);
  face.material = tm; face.parent = g;
}
