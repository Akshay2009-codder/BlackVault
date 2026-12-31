// BlackVault Corporate Data Heist — AAA Architectural PBR Material Library & Golden-Hour Sky
// Apple Park × Control × Hitman material palette:
//   - F0 Lobby: pale honed travertine/limestone + smoked walnut + champagne brass
//   - F1 Executive: smoked oak herringbone + warm cream plaster + brushed bronze
//   - F2 R&D Lab: matte architectural terrazzo + cool slate glass + tungsten accents
//   - F3 AI Compute: dark basalt raised-floor tiles + subtle cyan fiber inlay
//   - F4 Security Vault: monolithic honed obsidian-basalt slabs + champagne/muted-crimson seams
// Zero dead boot textures, crisp full-res DynamicTextures, real PBR normal/roughness/AO packs.

import { synthPBRPack, applyBabylonPBR, attachFresnelRim, enableSubsurfaceScattering } from "../pbrSynth.js";

const B = window.BABYLON;

/** Kept for import compatibility (main.js uses lightingEngine.applyBiomeHDRI + RoomEnvironment PMREM). */
export function createNightEnvironment(scene) {
  return scene?.environmentTexture || null;
}

/** Cinematic Golden-Hour Atmospheric Scattering Sky Dome (zero fBM cost, seamless fog horizon match). */
export function createDaySkyMaterial(scene) {
  B.Effect.ShadersStore["heistDaySkyVertexShader"] = `
    precision highp float;
    attribute vec3 position;
    uniform mat4 world;
    uniform mat4 worldViewProjection;
    varying vec3 vDir;
    void main() {
      vec4 wp = world * vec4(position, 1.0);
      vDir = normalize(wp.xyz);
      gl_Position = worldViewProjection * vec4(position, 1.0);
    }
  `;
  B.Effect.ShadersStore["heistDaySkyFragmentShader"] = `
    precision highp float;
    uniform float uTime;
    varying vec3 vDir;
    void main() {
      vec3 dir = normalize(vDir);
      float h = clamp(dir.y, -0.12, 1.0);
      float hPos = max(h, 0.0);

      // Golden-hour Rayleigh sky gradient (balanced linear-safe values matching AgX + fog)
      vec3 zenith   = vec3(0.09, 0.21, 0.44);
      vec3 midSky   = vec3(0.32, 0.50, 0.72);
      vec3 horizSky = vec3(0.84, 0.80, 0.74);
      vec3 lowGlow  = vec3(0.95, 0.72, 0.46);
      vec3 groundH  = vec3(0.68, 0.69, 0.72);

      vec3 col = mix(horizSky, midSky, smoothstep(0.0, 0.28, hPos));
      col = mix(col, zenith, smoothstep(0.24, 0.88, hPos));

      // Directional sun (warm golden-hour low-mid elevation matching directional key light!)
      vec3 sunDir = normalize(vec3(-0.56, 0.30, -0.77));
      float sd = max(dot(dir, sunDir), 0.0);

      // Broad warm Mie horizon scattering concentrated around solar azimuth
      float horizBand = exp(-hPos * 8.5);
      float azWarm = pow(max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(sunDir.x, 0.0, sunDir.z))), 0.0), 2.4);
      col = mix(col, lowGlow, horizBand * (0.28 + 0.52 * azWarm));

      // Soft atmospheric solar halo + crisp golden disc (subtle bloom trigger > 1.05)
      col += vec3(1.0, 0.72, 0.40) * pow(sd, 6.0) * 0.28;
      col += vec3(1.0, 0.86, 0.58) * pow(sd, 48.0) * 0.46;
      col += vec3(1.35, 1.18, 0.88) * smoothstep(0.9970, 0.9994, sd) * 0.95;

      // Soft multi-band drifting high-altitude cirrus & lit cumulus wisps
      float az = atan(dir.z, dir.x);
      float drift = uTime * 0.014;
      float w1 = sin(az * 5.0 + drift + sin(dir.y * 12.0)) * 0.5 + 0.5;
      float w2 = sin(az * 11.0 - drift * 0.7 + 1.8) * 0.5 + 0.5;
      float w3 = sin(dir.y * 22.0 + az * 3.0 + drift * 0.4) * 0.5 + 0.5;
      float cloud = smoothstep(0.42, 0.88, w1 * 0.52 + w2 * 0.28 + w3 * 0.20);
      float cloudBand = smoothstep(0.04, 0.19, hPos) * smoothstep(0.68, 0.20, hPos);
      vec3 cloudBase = mix(vec3(0.76, 0.78, 0.84), vec3(1.02, 0.86, 0.68), pow(sd, 2.0) * 0.8 + 0.2);
      col = mix(col, cloudBase, cloud * cloudBand * 0.34);

      // Gentle ground hemisphere blend below horizon so zero harsh seam under skyline
      if (h < 0.0) {
        col = mix(horizSky, groundH, smoothstep(0.0, -0.10, h));
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `;
  const mat = new B.ShaderMaterial(
    "heistDaySkyMat", scene, { vertex: "heistDaySky", fragment: "heistDaySky" },
    { attributes: ["position"], uniforms: ["world", "worldViewProjection", "uTime"] }
  );
  mat.backFaceCulling = false;
  mat.setFloat("uTime", 0);
  return mat;
}

// Backwards-compat export alias for building.js / external callers
export const createNightSkyMaterial = createDaySkyMaterial;

function makeDynTex(scene, name, w, h, drawFn, uScale = 1, vScale = 1, fullRes = true) {
  const cw = fullRes ? w : Math.max(64, w >> 1);
  const ch = fullRes ? h : Math.max(64, h >> 1);
  const tex = new B.DynamicTexture(name, { width: cw, height: ch }, scene, true);
  const ctx = tex.getContext();
  ctx.save();
  ctx.scale(cw / w, ch / h);
  drawFn(ctx, w, h);
  ctx.restore();
  tex.uScale = uScale;
  tex.vScale = vScale;
  tex.anisotropicFilteringLevel = 8;
  tex.update();
  return tex;
}

function _det(i, seed = 1) {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function createHeistMaterials(scene) {
  const mk = (name, hex, rough = 0.5, metal = 0.1, emHex = null, emPow = 0, alpha = 1, backFaceCulling = true) => {
    const m = new B.PBRMaterial(name, scene);
    m.albedoColor = B.Color3.FromHexString(hex);
    m.roughness = rough;
    m.metallic = metal;
    if (emHex && emPow > 0) m.emissiveColor = B.Color3.FromHexString(emHex).scale(emPow);
    if (alpha < 1) {
      m.alpha = alpha;
      m.backFaceCulling = backFaceCulling;
    }
    return m;
  };

  const mkPBR = (name, preset, packOpts, applyOpts, size = 128) => {
    const m = new B.PBRMaterial(name, scene);
    const pack = synthPBRPack(preset, { size, ...packOpts });
    applyBabylonPBR(scene, m, pack, applyOpts);
    return m;
  };

  // Architectural skyline tower facade (256×512 = crisp & 4x faster boot synthesis!)
  const cityWinTex = makeDynTex(scene, "cityWinDay", 256, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.0, "#152538");
    g.addColorStop(0.32, "#2A445E");
    g.addColorStop(0.66, "#4A5662");
    g.addColorStop(1.0, "#141A22");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 512);

    const sheen = ctx.createLinearGradient(0, 60, 256, 380);
    sheen.addColorStop(0.0, "rgba(255,210,145,0.0)");
    sheen.addColorStop(0.45, "rgba(255,218,162,0.18)");
    sheen.addColorStop(0.55, "rgba(255,238,210,0.22)");
    sheen.addColorStop(0.75, "rgba(148,186,224,0.05)");
    sheen.addColorStop(1.0, "rgba(0,0,0,0.0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 256, 512);

    for (let row = 0, y = 0; y < 512; row++, y += 16) {
      const isMech = row === 0 || row === 10 || row === 20 || row === 27;
      ctx.fillStyle = isMech ? "rgba(14,18,24,0.94)" : "rgba(14,19,26,0.78)";
      ctx.fillRect(0, y, 256, isMech ? 9 : 5);
      if (isMech) {
        ctx.fillStyle = "rgba(120,132,148,0.20)";
        for (let lx = 5; lx < 252; lx += 11) ctx.fillRect(lx, y + 2, 7, 5);
        continue;
      }
      for (let col = 0, x = 4; x < 252; col++, x += 20) {
        const r = _det(row * 23 + col, 14);
        ctx.fillStyle = r > 0.84
          ? "rgba(255,214,142,0.66)"
          : r > 0.62
          ? "rgba(255,198,128,0.34)"
          : r > 0.34
          ? "rgba(146,188,224,0.28)"
          : "rgba(26,44,64,0.52)";
        ctx.fillRect(x, y + 5, 16, 10);
        ctx.fillStyle = "rgba(218,226,238,0.14)";
        ctx.fillRect(x + 7, y + 5, 1, 10);
      }
    }
    ctx.fillStyle = "rgba(222,216,204,0.55)";
    ctx.fillRect(0, 0, 256, 4);
  }, 1, 1, true);

  // Subtle server-bay side & front textures (256×512 = crisp & 4x faster boot!)
  const rackTexRed = makeDynTex(scene, "rackSec", 256, 512, (ctx) => {
    ctx.fillStyle = "#10141B"; ctx.fillRect(0, 0, 256, 512);
    const cols = ["#D97706", "#E11D48", "#38BDF8", "#10B981"];
    for (let r = 0, y = 12; y < 500; r++, y += 21) {
      ctx.fillStyle = "#1B222C"; ctx.fillRect(12, y, 232, 16);
      ctx.fillStyle = "#090C11"; ctx.fillRect(184, y + 4, 48, 8);
      for (let c = 0, x = 20; x < 175; c++, x += 13) {
        if (_det(r * 13 + c, 12) > 0.34) {
          ctx.fillStyle = cols[(r + c) % cols.length];
          ctx.fillRect(x, y + 5, 6, 5);
        }
      }
    }
  }, 1, 1, true);

  const rackTexTeal = makeDynTex(scene, "rackTealDay", 256, 512, (ctx) => {
    ctx.fillStyle = "#0E161E"; ctx.fillRect(0, 0, 256, 512);
    const cols = ["#38BDF8", "#2DD4BF", "#22C55E", "#F59E0B"];
    for (let r = 0, y = 12; y < 500; r++, y += 21) {
      ctx.fillStyle = "#182532"; ctx.fillRect(12, y, 232, 16);
      ctx.fillStyle = "#080E14"; ctx.fillRect(184, y + 4, 48, 8);
      for (let c = 0, x = 20; x < 175; c++, x += 13) {
        if (_det(r * 13 + c, 21) > 0.32) {
          ctx.fillStyle = cols[(r + c) % cols.length];
          ctx.fillRect(x, y + 5, 6, 5);
        }
      }
    }
  }, 1, 1, true);

  // Crisp full-res 512×512 helipad deck (H-mark, tonnage rating, approach arrows, anti-slip aggregate)
  const helipadTex = makeDynTex(scene, "heistHeliDay", 512, 512, (ctx) => {
    ctx.fillStyle = "#2E353E"; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 650; i++) {
      const gx = _det(i, 7) * 512;
      const gy = _det(i, 19) * 512;
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.032)" : "rgba(0,0,0,0.065)";
      ctx.fillRect(gx, gy, 3, 3);
    }
    ctx.strokeStyle = "#191E24"; ctx.lineWidth = 24;
    ctx.beginPath(); ctx.arc(256, 256, 240, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#D4A84F"; ctx.lineWidth = 14;
    ctx.beginPath(); ctx.arc(256, 256, 206, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(242,237,228,0.82)"; ctx.lineWidth = 5; ctx.setLineDash([22, 14]);
    ctx.beginPath(); ctx.arc(256, 256, 170, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#FFD400";
    for (let k = 0; k < 8; k++) {
      ctx.save();
      ctx.translate(256, 256);
      ctx.rotate((k * Math.PI) / 4);
      ctx.fillRect(-4, -228, 8, k % 2 === 0 ? 18 : 10);
      ctx.restore();
    }
    ctx.fillStyle = "rgba(10,12,16,0.48)";
    ctx.fillRect(166, 140, 48, 232); ctx.fillRect(298, 140, 48, 232); ctx.fillRect(166, 232, 180, 48);
    ctx.fillStyle = "#F2EDE4";
    ctx.fillRect(172, 146, 36, 220); ctx.fillRect(304, 146, 36, 220); ctx.fillRect(172, 238, 168, 36);
    ctx.fillStyle = "#FFD400"; ctx.font = "900 22px 'JetBrains Mono', monospace"; ctx.textAlign = "center";
    ctx.fillText("6.0T", 256, 102);
    ctx.fillStyle = "rgba(242,237,228,0.88)"; ctx.font = "800 20px 'JetBrains Mono', monospace";
    ctx.fillText("D-18 · BV-01", 256, 422);
    ctx.strokeStyle = "#FFD400"; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.lineJoin = "round";
    [1, -1].forEach((dir) => {
      ctx.beginPath();
      ctx.moveTo(256 + dir * 140, 236);
      ctx.lineTo(256 + dir * 116, 256);
      ctx.lineTo(256 + dir * 140, 276);
      ctx.stroke();
    });
  }, 1, 1, true);

  // Sharp 512×256 terminal / workstation telemetry screen (4x faster boot, razor-sharp on desks!)
  const screenTex = makeDynTex(scene, "termScreenDay", 512, 256, (ctx) => {
    ctx.fillStyle = "#070D16"; ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = "rgba(56,189,248,0.12)"; ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 24) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
    for (let y = 0; y < 256; y += 24) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
    ctx.fillStyle = "#0E1724"; ctx.fillRect(0, 0, 512, 32);
    ctx.fillStyle = "#FFD400"; ctx.fillRect(0, 0, 512, 3);
    ctx.fillStyle = "#F2EDE4"; ctx.font = "800 14px 'JetBrains Mono', monospace";
    ctx.fillText("BLACKVAULT // TELEMETRY NODE", 16, 21);
    ctx.fillStyle = "#22C55E"; ctx.font = "700 11px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.fillText("AES-256 · ONLINE", 495, 21);
    ctx.textAlign = "left";
    ctx.strokeStyle = "rgba(212,168,79,0.32)"; ctx.lineWidth = 1;
    ctx.strokeRect(14, 43, 280, 130);
    for (let i = 0; i < 16; i++) {
      const h = 22 + Math.abs(Math.sin(i * 0.72 + 0.4)) * 86;
      ctx.fillStyle = i % 5 === 0 ? "#FFD400" : i % 2 === 0 ? "#38BDF8" : "#14B8A6";
      ctx.fillRect(23 + i * 16.5, 165 - h, 11, h);
    }
    ctx.strokeStyle = "rgba(56,189,248,0.28)";
    ctx.strokeRect(306, 43, 192, 198);
    const lines = [
      ["#FFD400", "def verify_key(v):"],
      ["#94A3B8", "  norm = l2_scale(v)"],
      ["#38BDF8", "  loss = bce(y, p)"],
      ["#22C55E", "  auc  = 0.9942 [OK]"],
      ["#94A3B8", "  drift= 0.0018"],
      ["#F59E0B", "  epoch= 128 / 128"],
      ["#F2EDE4", ">> READY EXTRACT"],
      ["#38BDF8", "   shard = 0x4F2A"],
      ["#22C55E", "   checksum VALID"],
    ];
    ctx.font = "600 11px 'JetBrains Mono', monospace";
    lines.forEach(([col, txt], i) => {
      ctx.fillStyle = col;
      ctx.fillText(txt, 317, 67 + i * 19);
    });
    ctx.strokeStyle = "rgba(56,189,248,0.28)";
    ctx.strokeRect(14, 185, 280, 56);
    ctx.strokeStyle = "#2DD4BF"; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= 260; x += 6) {
      const y = 213 + Math.sin(x * 0.09) * 14 * Math.cos(x * 0.022);
      if (x === 0) ctx.moveTo(24 + x, y); else ctx.lineTo(24 + x, y);
    }
    ctx.stroke();
  }, 1, 1, true);

  const wrapPbr = (name, tex, rough, metal, emScale = 0) => {
    const m = new B.PBRMaterial(name, scene);
    m.albedoTexture = tex; m.roughness = rough; m.metallic = metal;
    if (emScale > 0) { m.emissiveTexture = tex; m.emissiveColor = new B.Color3(emScale, emScale, emScale); }
    return m;
  };

  // Convert cityWinMat to true PBRMaterial so golden-hour sky IBL reflects off distant skyscrapers!
  const cityWinMat = new B.PBRMaterial("cityWinMat", scene);
  cityWinMat.albedoTexture = cityWinTex;
  cityWinMat.emissiveTexture = cityWinTex;
  cityWinMat.emissiveColor = new B.Color3(0.32, 0.30, 0.28);
  cityWinMat.roughness = 0.10;
  cityWinMat.metallic = 0.80;

  const screenMat = new B.StandardMaterial("heistScrMat", scene);
  screenMat.diffuseTexture = screenTex;
  screenMat.emissiveTexture = screenTex;
  screenMat.emissiveColor = new B.Color3(0.88, 0.90, 0.94);

  const helipadMat = mkPBR("heistHeliMat", "asphalt",
    { baseHex: "#343B45", roughness: 0.78, metallic: 0.04, normalStrength: 1.6, seed: 404 },
    { uScale: 2, vScale: 2, normalLevel: 0.28, aoStrength: 0.65, keepAlbedo: true, aniso: 8 },
    128
  );
  helipadMat.albedoTexture = helipadTex;
  helipadMat.albedoColor = B.Color3.White();

  // ── Floor Biome PBR Packs (Clean Subtle Honed Stone/Wood Normal Maps) ──
  const execFloor = mkPBR("execFloorMat", "walnut",
    { baseHex: "#4A3322", slats: 10, roughness: 0.44, metallic: 0.0, normalStrength: 0.6, seed: 11 },
    { uScale: 10, vScale: 10, normalLevel: 0.10, aoStrength: 0.52, aniso: 8 },
    256
  );
  const rdFloor = mkPBR("rdFloorMat", "tileGrid",
    { baseHex: "#2A2F38", groutHex: "#141820", accentHex: "#C9A15A", tiles: 4, groutWidth: 0.012, veins: false, borderLine: false, roughness: 0.50, metallic: 0.04, normalStrength: 0.6, seed: 22 },
    { uScale: 9, vScale: 9, normalLevel: 0.10, aoStrength: 0.52, aniso: 8 },
    256
  );
  const aiFloor = mkPBR("aiFloorMat", "tileGrid",
    { baseHex: "#151C26", groutHex: "#080C12", accentHex: "#38BDF8", tiles: 4, groutWidth: 0.011, borderLine: true, roughness: 0.36, metallic: 0.08, normalStrength: 0.6, seed: 33 },
    { uScale: 9, vScale: 9, normalLevel: 0.10, aoStrength: 0.52, aniso: 8 },
    256
  );
  const secFloor = mkPBR("secFloorMat", "tileGrid",
    { baseHex: "#181C24", groutHex: "#090C11", accentHex: "#665844", tiles: 2, groutWidth: 0.009, veins: false, borderLine: false, roughness: 0.34, metallic: 0.06, normalStrength: 0.5, seed: 44 },
    { uScale: 8, vScale: 8, normalLevel: 0.08, aoStrength: 0.52, aniso: 8 },
    256
  );
  const lobbyFloor = mkPBR("lobbyFloorMat", "tileGrid",
    { baseHex: "#CFC5B6", groutHex: "#8C8272", accentHex: "#B89A62", tiles: 2, groutWidth: 0.010, veins: true, borderLine: false, roughness: 0.30, metallic: 0.02, normalStrength: 0.5, seed: 19 },
    { uScale: 9, vScale: 9, normalLevel: 0.08, aoStrength: 0.50, aniso: 8 },
    256
  );

  // Architectural Solids & Finishes (smooth metals/anodized/glazed; rough ONLY where matte!)
  const walnut = mkPBR("walnutMat", "walnut",
    { baseHex: "#4F311D", slats: 8, roughness: 0.28, metallic: 0.04, normalStrength: 1.6, seed: 55 },
    { uScale: 4, vScale: 1, normalLevel: 0.24, aoStrength: 0.72, aniso: 4 },
    128
  );
  const asphalt = mkPBR("asphaltMat", "asphalt",
    { baseHex: "#262B32", roughness: 0.86, metallic: 0.02, normalStrength: 3.4, seed: 66 },
    { uScale: 8, vScale: 24, normalLevel: 0.80, aoStrength: 0.88, aniso: 4 },
    128
  );
  const charcoal = mkPBR("plazaStone", "tileGrid",
    { baseHex: "#363C45", groutHex: "#1D2229", tiles: 4, groutWidth: 0.012, roughness: 0.62, metallic: 0.05, seed: 77 },
    { uScale: 16, vScale: 16, normalLevel: 0.44, aoStrength: 0.86, aniso: 4 },
    128
  );
  const concrete = mkPBR("wallLimestone", "concrete",
    { baseHex: "#D4CCC0", tiles: 2, roughness: 0.88, metallic: 0.0, normalStrength: 1.4, seed: 88 },
    { uScale: 8, vScale: 1, normalLevel: 0.30, aoStrength: 0.80, aniso: 4 },
    64
  );
  const wallCream = mkPBR("wallCream", "concrete",
    { baseHex: "#DDD5C8", tiles: 2, roughness: 0.90, metallic: 0.0, normalStrength: 1.2, seed: 89 },
    { uScale: 5, vScale: 2, normalLevel: 0.26, aoStrength: 0.78 },
    64
  );
  const wallLab = mkPBR("wallLab", "concrete",
    { baseHex: "#96A2B0", tiles: 3, roughness: 0.86, metallic: 0.0, normalStrength: 1.2, seed: 91 },
    { uScale: 5, vScale: 2, normalLevel: 0.26, aoStrength: 0.80 },
    64
  );
  // Real matte architectural dark wall vs true metallic steel/brass/chrome/anodized trim
  const wallDark = mkPBR("wallDark", "concrete",
    { baseHex: "#1E2430", tiles: 2, roughness: 0.86, metallic: 0.0, normalStrength: 1.1, seed: 92 },
    { uScale: 4, vScale: 2, normalLevel: 0.22, aoStrength: 0.82 },
    64
  );
  const obsidian = mk("obsidian", "#181D26", 0.30, 0.76);
  const steel    = mk("steel", "#525D6E", 0.24, 0.88);
  const chrome   = mk("chrome", "#D8E0E8", 0.08, 0.98);
  const gold     = mk("brass", "#D6AE66", 0.20, 0.94);
  const copper   = mk("copperMetal", "#C27848", 0.22, 0.92);
  const lawn = mkPBR("sunlitLawn", "lawn",
    { baseHex: "#44623B", normalStrength: 3.6, seed: 104 },
    { uScale: 34, vScale: 34, normalLevel: 0.78, aoStrength: 0.88, aniso: 4 },
    128
  );
  const fabric = mkPBR("softSlate", "fabric",
    { baseHex: "#344250", normalStrength: 2.8, seed: 105 },
    { uScale: 4, vScale: 4, normalLevel: 0.62, aoStrength: 0.88 },
    64
  );
  const leather = mkPBR("tanLeather", "stone",
    { baseHex: "#704228", roughness: 0.32, metallic: 0.04, normalStrength: 1.2, seed: 106 },
    { uScale: 2, vScale: 2, normalLevel: 0.22, aoStrength: 0.75 },
    64
  );
  const ceramic = mkPBR("ceramic", "stone",
    { baseHex: "#E6E0D6", roughness: 0.10, metallic: 0.05, normalStrength: 0.3, seed: 112 },
    { uScale: 2, vScale: 2, normalLevel: 0.04, aoStrength: 0.62 },
    64
  );
  const ceiling = mkPBR("ceilingSlate", "tileGrid",
    { baseHex: "#151921", groutHex: "#0B0E14", tiles: 4, groutWidth: 0.016, roughness: 0.78, metallic: 0.08, normalStrength: 1.0, seed: 114 },
    { uScale: 10, vScale: 10, normalLevel: 0.24, aoStrength: 0.82 },
    64
  );
  const solarMat = mkPBR("solarPanelMat", "tileGrid",
    { baseHex: "#12243B", groutHex: "#8EA4BA", tiles: 6, groutWidth: 0.025, roughness: 0.08, metallic: 0.78, normalStrength: 0.6, seed: 115 },
    { uScale: 3, vScale: 3, normalLevel: 0.08, aoStrength: 0.65 },
    64
  );
  const hvacMat = mk("hvacMetal", "#555E6A", 0.58, 0.25);
  const cityPodium = mkPBR("cityPodiumMat", "concrete",
    { baseHex: "#555C66", tiles: 4, roughness: 0.70, metallic: 0.06, normalStrength: 1.2, seed: 117 },
    { uScale: 3, vScale: 2, normalLevel: 0.28, aoStrength: 0.80 },
    64
  );
  const cityTrim = mk("cityTrimMat", "#9098A4", 0.42, 0.35);
  const roadPaint = mkPBR("roadPaint", "asphalt",
    { baseHex: "#DAD4C9", roughness: 0.72, metallic: 0.02, normalStrength: 1.4, seed: 119 },
    { uScale: 6, vScale: 6, normalLevel: 0.22, aoStrength: 0.76 },
    64
  );
  const rubber = mkPBR("rubber", "stone",
    { baseHex: "#171B22", roughness: 0.90, metallic: 0.04, normalStrength: 2.4, seed: 120 },
    { uScale: 4, vScale: 4, normalLevel: 0.50, aoStrength: 0.86 },
    64
  );
  const armor = mk("guardArmor", "#202836", 0.58, 0.18);

  // Subsurface scattering foliage in rich natural olive/sage/forest hues
  const leafDark = enableSubsurfaceScattering(mk("leafDark", "#2C4C2F", 0.72, 0.02), "#7FA35B", 0.48);
  const leafLight = enableSubsurfaceScattering(mk("leafLight", "#4C6E3F", 0.66, 0.02), "#A5C46E", 0.60);
  const hedgeMat = enableSubsurfaceScattering(mk("hedgeMat", "#31492C", 0.80, 0.01), "#6E8F52", 0.38);

  // Smoked obsidian-bronze architectural low-E curtain wall glazing w/ warm-lit inhabited floor bands!
  // Outside (FRONTSIDE) looks like a sleek billion-dollar inhabited skyscraper; Inside sees unobstructed skyline!
  const curtainTex = makeDynTex(scene, "hqCurtainGlass", 512, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.0, "#0A111B");
    g.addColorStop(0.30, "#122133");
    g.addColorStop(0.62, "#1A2B3D");
    g.addColorStop(1.0, "#0A0F17");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    // Golden-hour diagonal sky reflection sweep across curtain glazing
    const glint = ctx.createLinearGradient(0, 0, 512, 340);
    glint.addColorStop(0.0, "rgba(255,214,160,0.0)");
    glint.addColorStop(0.42, "rgba(255,214,160,0.12)");
    glint.addColorStop(0.52, "rgba(255,238,210,0.22)");
    glint.addColorStop(0.66, "rgba(186,216,245,0.0)");
    ctx.fillStyle = glint;
    ctx.fillRect(0, 0, 512, 512);

    const floorHints = [
      "rgba(200,82,92,0.22)",   // F4 Security Vault (subtle crimson)
      "rgba(56,189,248,0.24)",  // F3 AI Compute (arctic cyan)
      "rgba(245,178,78,0.24)",  // F2 R&D Labs (warm amber)
      "rgba(255,218,142,0.34)", // F1 Executive (rich warm gold)
    ];
    for (let f = 0; f < 4; f++) {
      const y = f * 128;
      // Dark anodized spandrel band + champagne drip line
      ctx.fillStyle = "#0B0E14";
      ctx.fillRect(0, y, 512, 22);
      ctx.fillStyle = "rgba(207,165,94,0.48)";
      ctx.fillRect(0, y + 20, 512, 2);
      // Recessed warm/biome interior ceiling light bar glimpsed through smoked glass
      ctx.fillStyle = floorHints[f];
      ctx.fillRect(0, y + 28, 512, 10);
      for (let col = 0, x = 0; x < 512; col++, x += 64) {
        ctx.fillStyle = col % 2 === 0 ? "#18202B" : "#111720";
        ctx.fillRect(x, y, 4, 128);
        const r = _det(f * 19 + col, 31);
        // Subtle blind drop variation
        const blindH = r > 0.65 ? 44 : r > 0.30 ? 22 : 8;
        ctx.fillStyle = "rgba(6,10,16,0.48)";
        ctx.fillRect(x + 4, y + 22, 60, blindH);
        // Cozy lit office interior bays behind glass!
        if (r > 0.44) {
          ctx.fillStyle = f === 3 ? "rgba(255,222,148,0.30)" : f === 0 ? "rgba(218,108,118,0.18)" : f === 1 ? "rgba(128,210,250,0.22)" : "rgba(248,196,112,0.26)";
          ctx.fillRect(x + 10, y + 30 + blindH * 0.35, 48, Math.max(24, 92 - blindH * 0.55));
        }
      }
    }
  }, 6, 1, true);

  // Smoked obsidian-bronze architectural low-E curtain wall glazing w/ warm-lit inhabited office bays!
  const extGlass = mk("extLowEGlass", "#0E1A2A", 0.05, 0.62, "#1E3044", 0.28, 0.84, true);
  extGlass.albedoTexture = curtainTex;
  extGlass.emissiveTexture = curtainTex;
  attachFresnelRim(extGlass, "#FFE8C8", 3.4, 0.46);

  const intGlass = mk("intGlassTeal", "#A8C8DC", 0.04, 0.28, "#8BB8D8", 0.06, 0.20, false);
  attachFresnelRim(intGlass, "#DCEEFF", 3.2, 0.28);
  const frostedGlass = mk("frostedGlass", "#C8D8E6", 0.48, 0.06, "#9FB8CC", 0.04, 0.36, false);
  const water = mk("waterMat", "#195D7A", 0.06, 0.38, null, 0, 0.82, true);
  attachFresnelRim(water, "#FFE8C6", 3.2, 0.26);
  const ropeMat = mk("rappelRope", "#C89B54", 0.88, 0.02, "#A67C3A", 0.06);
  attachFresnelRim(ropeMat, "#FDE68A", 3.2, 0.14);

  // ── Real Scanned CC0 Poly Haven PBR Maps (1.15 MB total — Forza-grade surface micro-detail!) ──
  const bindPH = (mat, texId, rx, ry, opts = {}) => {
    if (!window.THREE || !mat) return;
    const loader = new window.THREE.TextureLoader();
    const prep = (t, isSRGB) => {
      t.wrapS = window.THREE.RepeatWrapping;
      t.wrapT = window.THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.anisotropy = 8;
      t.colorSpace = isSRGB ? window.THREE.SRGBColorSpace : window.THREE.NoColorSpace;
      t.needsUpdate = true;
      return t;
    };
    const base = `/assets/textures/${texId}/${texId}`;
    if (!opts.keepAlbedo) {
      loader.load(`${base}_Diffuse.jpg`, (t) => {
        mat.albedoTexture = { _tex: prep(t, true), hasAlpha: false };
        if (opts.tint) mat.albedoColor = B.Color3.FromHexString(opts.tint);
        else mat.albedoColor = B.Color3.White();
        mat.markDirty?.();
      });
    }
    loader.load(`${base}_nor_gl.jpg`, (t) => {
      mat.bumpTexture = { _tex: prep(t, false), level: opts.normalLevel ?? 0.65 };
      mat.markDirty?.();
    });
    loader.load(`${base}_arm.jpg`, (t) => {
      mat.metallicTexture = { _tex: prep(t, false) };
      mat.useRoughnessFromMetallicTextureGreen = true;
      mat.useMetallnessFromMetallicTextureBlue = true;
      mat.useAmbientOcclusionFromMetallicTextureRed = true;
      mat.ambientTextureStrength = opts.aoStrength ?? 0.72;
      if (opts.roughness !== undefined) mat.roughness = opts.roughness;
      if (opts.metallic !== undefined) mat.metallic = opts.metallic;
      mat.markDirty?.();
    });
  };
  bindPH(asphalt,    "asphalt_02",             10, 26, { tint: "#6A7078", normalLevel: 0.78, roughness: 0.90, metallic: 0.02 });
  bindPH(charcoal,   "precast_stone_paving",   14, 14, { tint: "#9CA2AA", normalLevel: 0.56, roughness: 0.76, metallic: 0.02 });
  bindPH(concrete,   "concrete_floor_02",       6,  6, { tint: "#DDD8D0", normalLevel: 0.42, roughness: 0.88, metallic: 0.0 });
  bindPH(lawn,       "leafy_grass",            30, 30, { tint: "#7C966E", normalLevel: 0.72, roughness: 0.96, metallic: 0.0 });
  bindPH(execFloor,  "american_walnut_veneer",  8,  8, { tint: "#C29C7A", normalLevel: 0.28, roughness: 0.34, metallic: 0.02 });
  bindPH(lobbyFloor, "marble_01",               8,  8, { tint: "#E6DFD4", normalLevel: 0.14, roughness: 0.16, metallic: 0.04 });
  bindPH(secFloor,   "slate_floor_02",          8,  8, { tint: "#58606E", normalLevel: 0.30, roughness: 0.38, metallic: 0.06 });
  bindPH(rdFloor,    "slate_floor_02",          9,  9, { tint: "#707884", normalLevel: 0.32, roughness: 0.48, metallic: 0.04 });
  bindPH(aiFloor,    "slate_floor_02",          9,  9, { tint: "#46586C", normalLevel: 0.28, roughness: 0.34, metallic: 0.10 });
  bindPH(helipadMat, "asphalt_02",              3,  3, { keepAlbedo: true, normalLevel: 0.36, roughness: 0.82, metallic: 0.04 });

  return {
    execFloor,
    rdFloor,
    aiFloor,
    secFloor,
    lobbyFloor,
    walnut,
    asphalt,
    rackRed:    wrapPbr("rackRedMat", rackTexRed, 0.34, 0.36, 0.28),
    rackTeal:   wrapPbr("rackTealMat", rackTexTeal, 0.34, 0.36, 0.28),
    cityWin:    cityWinMat,
    cityPodium,
    cityTrim,
    screenMat,
    helipadMat,
    obsidian,
    ceiling,
    charcoal,
    concrete,
    wallCream,
    wallLab,
    wallDark,
    steel,
    copper,
    chrome,
    gold,
    amberGlow:  mk("yellowGlow", "#D8B85C", 0.32, 0.18, "#D4AE4A", 0.44),
    tealGlow:   mk("amberGlow", "#C89248", 0.34, 0.18, "#C48A3A", 0.42),
    skyGlow:    mk("skyGlow", "#5B95B8", 0.32, 0.22, "#4F8CB0", 0.46),
    redGlow:    mk("coralGlow", "#A44858", 0.34, 0.20, "#9E4050", 0.42),
    greenGlow:  mk("emeraldGlow", "#4B9470", 0.32, 0.18, "#428A68", 0.44),
    whiteGlow:  mk("whiteGlow", "#ECE7DC", 0.24, 0.0, "#EAE2D2", 0.62),
    extGlass,
    intGlass,
    frostedGlass,
    leather,
    fabric,
    ceramic,
    leafDark,
    leafLight,
    hedgeMat,
    roadPaint,
    solarMat,
    hvacMat,
    water,
    rubber,
    uniform:    mk("guardUniform", "#1E3A5F", 0.68, 0.14),
    armor,
    lawn,
    ropeMat,
  };
}
