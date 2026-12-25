// Bright Daylight Corporate PBR Textures, Sunlit Sky Shader & Studio Environment IBL (Babylon.js)
// Ivory limestone, royal teal glass, champagne gold, crisp daylight reflections & zero external assets.

const B = window.BABYLON;

export function createNightEnvironment(scene) {
  const size = 64;
  const faces = [];
  for (let f = 0; f < 6; f++) {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = 1 - (y / (size - 1)) * 2;
      for (let x = 0; x < size; x++) {
        const u = (x / (size - 1)) * 2 - 1;
        const dy = f === 2 ? 1 : f === 3 ? -1 : v;
        let r = 185, g = 210, b = 232;
        if (dy > 0.08) {
          // Bright crisp daylight cerulean sky dome bounce
          const t = Math.min(1, (dy - 0.08) / 0.92);
          r = 165 - t * 65; g = 205 - t * 40; b = 240 - t * 10;
          if (Math.abs(v - 0.45) < 0.14 && Math.abs(u) < 0.72) {
            r += 52; g += 48; b += 42;
          }
        } else if (dy > -0.18) {
          // Warm sunlit horizon bounce
          const h = 1 - Math.abs(dy) / 0.18;
          r = 215 + h * 30; g = 220 + h * 24; b = 226 + h * 18;
        } else {
          // Soft stone plaza bounce
          r = 152; g = 158; b = 166;
        }
        const i = (y * size + x) * 4;
        data[i] = Math.min(255, Math.max(0, r | 0));
        data[i + 1] = Math.min(255, Math.max(0, g | 0));
        data[i + 2] = Math.min(255, Math.max(0, b | 0));
        data[i + 3] = 255;
      }
    }
    faces.push(data);
  }
  try {
    const tex = new B.RawCubeTexture(
      scene, faces, size, B.Constants.TEXTUREFORMAT_RGBA, B.Constants.TEXTURETYPE_UNSIGNED_BYTE,
      false, false, B.Texture.BILINEAR_SAMPLINGMODE
    );
    tex.level = 0.95;
    tex.coordinatesMode = B.Texture.CUBIC_MODE;
    scene.environmentTexture = tex;
    scene.environmentIntensity = 0.88;
    return tex;
  } catch {
    return null;
  }
}

export function createNightSkyMaterial(scene) {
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
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      float h = clamp(vDir.y, 0.0, 1.0);
      vec3 zenith = vec3(0.24, 0.56, 0.88);
      vec3 mid    = vec3(0.54, 0.78, 0.96);
      vec3 horiz  = vec3(0.86, 0.92, 0.97);
      vec3 col = mix(horiz, mid, smoothstep(0.0, 0.28, h));
      col = mix(col, zenith, smoothstep(0.26, 0.90, h));

      // Bright warm sun disc & atmospheric corona
      vec3 sunDir = normalize(vec3(-0.48, 0.56, -0.68));
      float sd = max(dot(vDir, sunDir), 0.0);
      col += vec3(1.0, 0.92, 0.72) * pow(sd, 12.0) * 0.28;
      col += vec3(1.0, 0.97, 0.88) * smoothstep(0.997, 0.9992, sd) * 1.1;

      // Soft drifting white cumulus clouds
      if (vDir.y > 0.03) {
        vec2 uv = vDir.xz / (vDir.y + 0.22) * 1.35 + vec2(uTime * 0.008, uTime * 0.003);
        float c = noise(uv) * 0.55 + noise(uv * 2.3) * 0.30 + noise(uv * 4.7) * 0.15;
        float cl = smoothstep(0.50, 0.78, c) * smoothstep(0.03, 0.24, vDir.y);
        col = mix(col, vec3(0.98, 0.99, 1.0), cl * 0.72);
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

function makeDynTex(scene, name, w, h, drawFn, uScale = 1, vScale = 1) {
  const tex = new B.DynamicTexture(name, { width: w, height: h }, scene, true);
  drawFn(tex.getContext(), w, h);
  tex.uScale = uScale;
  tex.vScale = vScale;
  tex.update();
  return tex;
}

export function createHeistMaterials(scene) {
  const mk = (name, hex, rough = 0.5, metal = 0.1, emHex = null, emPow = 0, alpha = 1) => {
    const m = new B.PBRMaterial(name, scene);
    m.albedoColor = B.Color3.FromHexString(hex);
    m.roughness = rough;
    m.metallic = metal;
    if (emHex) m.emissiveColor = B.Color3.FromHexString(emHex).scale(emPow);
    if (alpha < 1) { m.alpha = alpha; m.backFaceCulling = false; }
    return m;
  };

  // Exact Yashraj floor biome textures (1F Limestone+Brass, 2F Steel+Copper, 3F Arctic+Cyan, 4F Obsidian+Crimson!)
  const execFloorTex = makeDynTex(scene, "execYashFloor", 512, 512, (ctx) => {
    ctx.fillStyle = "#C9C4BA"; ctx.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#D2CDC3" : "#C4BFB5";
      ctx.fillRect(c * 256 + 4, r * 256 + 4, 248, 248);
    }
    ctx.strokeStyle = "rgba(180, 140, 62, 0.58)"; ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 508);
    ctx.beginPath(); ctx.moveTo(256, 0); ctx.lineTo(256, 512); ctx.moveTo(0, 256); ctx.lineTo(512, 256); ctx.stroke();
  }, 10, 10);

  const rdFloorTex = makeDynTex(scene, "rdYashFloor", 512, 512, (ctx) => {
    ctx.fillStyle = "#1D1A18"; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = "#3A2C22"; ctx.lineWidth = 4;
    for (let y = 0; y <= 512; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
    for (let x = 0; x <= 512; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }
    ctx.fillStyle = "rgba(245,158,11,0.18)";
    for (let y = 0; y < 512; y += 128) ctx.fillRect(0, y + 62, 512, 3);
  }, 10, 10);

  const aiFloorTex = makeDynTex(scene, "aiYashFloor", 512, 512, (ctx) => {
    ctx.fillStyle = "#26323F"; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = "rgba(186,230,253,0.18)"; ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    ctx.fillStyle = "rgba(56,189,248,0.48)";
    for (let y = 128; y < 512; y += 128) for (let x = 128; x < 512; x += 128) {
      ctx.fillRect(x - 6, y - 1, 12, 2); ctx.fillRect(x - 1, y - 6, 2, 12);
    }
  }, 10, 10);

  const secFloorTex = makeDynTex(scene, "secYashFloor", 512, 512, (ctx) => {
    ctx.fillStyle = "#161216"; ctx.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#1C161B" : "#130F13";
      ctx.fillRect(c * 128 + 3, r * 128 + 3, 122, 122);
    }
    ctx.strokeStyle = "rgba(244,63,94,0.34)"; ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, 504, 504);
  }, 10, 10);

  const woodTex = makeDynTex(scene, "yashWalnutWood", 512, 256, (ctx) => {
    ctx.fillStyle = "#5B3924"; ctx.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 3) {
      const s = Math.sin(y * 0.12) * 10 + (Math.random() - 0.5) * 6;
      ctx.fillStyle = `rgb(${92 + s | 0},${58 + s * 0.65 | 0},${36 + s * 0.45 | 0})`;
      ctx.fillRect(0, y, 512, 3);
    }
    ctx.fillStyle = "rgba(22, 12, 6, 0.48)";
    for (let x = 0; x < 512; x += 32) ctx.fillRect(x, 0, 3, 256);
  }, 4, 1);

  const asphaltTex = makeDynTex(scene, "dayRoadAsphalt", 512, 512, (ctx) => {
    ctx.fillStyle = "#626B75"; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6000; i++) {
      const v = 86 + Math.floor(Math.random() * 30);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
  }, 12, 12);

  const cityWinTex = makeDynTex(scene, "cityWinDay", 256, 512, (ctx) => {
    ctx.fillStyle = "#C7D5E2"; ctx.fillRect(0, 0, 256, 512);
    for (let y = 10; y < 504; y += 18) {
      for (let x = 8; x < 248; x += 18) {
        ctx.fillStyle = Math.random() > 0.35 ? "#6FA2C9" : "#90B8D4";
        ctx.fillRect(x, y, 12, 10);
      }
    }
  }, 1, 1);

  const rackTexRed = makeDynTex(scene, "rackSec", 256, 512, (ctx) => {
    ctx.fillStyle = "#222C38"; ctx.fillRect(0, 0, 256, 512);
    const cols = ["#0D9488", "#F59E0B", "#0284C7", "#E11D48"];
    for (let y = 14; y < 500; y += 22) {
      ctx.fillStyle = "#313F50"; ctx.fillRect(14, y, 228, 16);
      for (let x = 22; x < 176; x += 14) {
        if (Math.random() > 0.28) {
          ctx.fillStyle = cols[Math.floor(Math.random() * cols.length)];
          ctx.fillRect(x, y + 5, 7, 5);
        }
      }
    }
  });

  const rackTexTeal = makeDynTex(scene, "rackTealDay", 256, 512, (ctx) => {
    ctx.fillStyle = "#243440"; ctx.fillRect(0, 0, 256, 512);
    const cols = ["#14B8A6", "#38BDF8", "#F59E0B", "#22C55E"];
    for (let y = 14; y < 500; y += 22) {
      ctx.fillStyle = "#344959"; ctx.fillRect(14, y, 228, 16);
      for (let x = 22; x < 176; x += 14) {
        if (Math.random() > 0.30) {
          ctx.fillStyle = cols[Math.floor(Math.random() * cols.length)];
          ctx.fillRect(x, y + 5, 7, 5);
        }
      }
    }
  });

  const helipadTex = makeDynTex(scene, "heistHeliDay", 512, 512, (ctx) => {
    ctx.fillStyle = "#525C68"; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = "#F59E0B"; ctx.lineWidth = 18;
    ctx.beginPath(); ctx.arc(256, 256, 208, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 6; ctx.setLineDash([22, 16]);
    ctx.beginPath(); ctx.arc(256, 256, 174, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(172, 146, 36, 220); ctx.fillRect(304, 146, 36, 220); ctx.fillRect(172, 238, 168, 36);
  });

  const screenTex = makeDynTex(scene, "termScreenDay", 512, 256, (ctx) => {
    ctx.fillStyle = "#0F172A"; ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = "rgba(56,189,248,0.18)";
    for (let x = 0; x < 512; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
    ctx.fillStyle = "#14B8A6"; ctx.font = "bold 20px 'JetBrains Mono', monospace";
    ctx.fillText("CONFIDENTIAL // DATA ARCHIVE", 20, 36);
    for (let i = 0; i < 14; i++) {
      const h = 30 + Math.abs(Math.sin(i * 0.7)) * 120;
      ctx.fillStyle = i % 3 === 0 ? "#38BDF8" : "#14B8A6";
      ctx.fillRect(24 + i * 32, 224 - h, 20, h);
    }
  });

  const wrapPbr = (name, tex, rough, metal, emScale = 0) => {
    const m = new B.PBRMaterial(name, scene);
    m.albedoTexture = tex; m.roughness = rough; m.metallic = metal;
    if (emScale > 0) { m.emissiveTexture = tex; m.emissiveColor = new B.Color3(emScale, emScale, emScale); }
    return m;
  };

  const cityWinMat = new B.StandardMaterial("cityWinMat", scene);
  cityWinMat.diffuseTexture = cityWinTex;
  cityWinMat.specularColor = new B.Color3(0.45, 0.55, 0.65);

  const screenMat = new B.StandardMaterial("heistScrMat", scene);
  screenMat.diffuseTexture = screenTex;
  screenMat.emissiveTexture = screenTex;
  screenMat.emissiveColor = new B.Color3(0.75, 0.75, 0.75);

  const helipadMat = new B.StandardMaterial("heistHeliMat", scene);
  helipadMat.diffuseTexture = helipadTex;

  return {
    execFloor: wrapPbr("execFloorMat", execFloorTex, 0.28, 0.10),
    rdFloor:   wrapPbr("rdFloorMat", rdFloorTex, 0.32, 0.14),
    aiFloor:   wrapPbr("aiFloorMat", aiFloorTex, 0.30, 0.16),
    secFloor:  wrapPbr("secFloorMat", secFloorTex, 0.28, 0.20),
    walnut:    wrapPbr("walnutMat", woodTex, 0.50, 0.04),
    asphalt:   wrapPbr("asphaltMat", asphaltTex, 0.78, 0.08),
    rackRed:   wrapPbr("rackRedMat", rackTexRed, 0.38, 0.32, 0.32),
    rackTeal:  wrapPbr("rackTealMat", rackTexTeal, 0.38, 0.32, 0.32),
    cityWin:   cityWinMat,
    screenMat,
    helipadMat,
    // Exact Yashraj BlackVault palette: Obsidian + Cream Limestone + Dark Walnut + Brushed Brass + Low-E Glass + Alert Yellow
    obsidian:  mk("obsidian", "#161E29", 0.34, 0.42),
    charcoal:  mk("plazaStone", "#38414E", 0.62, 0.14),
    concrete:  mk("wallLimestone", "#E4DFD5", 0.80, 0.04),
    wallCream: mk("wallCream", "#DDD7CC", 0.82, 0.02),
    wallLab:   mk("wallLab", "#C8D7E4", 0.72, 0.06),
    wallDark:  mk("wallDark", "#2B2520", 0.64, 0.22),
    steel:     mk("steel", "#263242", 0.36, 0.72),
    chrome:    mk("chrome", "#CBD5E1", 0.18, 0.90),
    gold:      mk("brass", "#D4A84F", 0.24, 0.88),
    amberGlow: mk("yellowGlow", "#FFD400", 0.24, 0.16, "#FFD400", 0.95),
    tealGlow:  mk("amberGlow", "#D97706", 0.22, 0.20, "#F59E0B", 0.90),
    skyGlow:   mk("skyGlow", "#0284C7", 0.22, 0.20, "#38BDF8", 0.90),
    redGlow:   mk("coralGlow", "#E11D48", 0.22, 0.20, "#F43F5E", 1.05),
    greenGlow: mk("emeraldGlow", "#10B981", 0.22, 0.18, "#22C55E", 0.95),
    whiteGlow: mk("whiteGlow", "#F2EDE4", 0.18, 0.0, "#F2EDE4", 0.65),
    extGlass:  mk("extLowEGlass", "#6EA0C8", 0.06, 0.45, "#4E7EA8", 0.08, 0.28),
    intGlass:  mk("intGlassTeal", "#99F6E4", 0.08, 0.25, null, 0, 0.18),
    leather:   mk("tanLeather", "#8E5A38", 0.56, 0.04),
    fabric:    mk("softSlate", "#4A6075", 0.86, 0.02),
    ceramic:   mk("ceramic", "#F8FAFC", 0.26, 0.04),
    leafDark:  mk("leafDark", "#256D49", 0.72, 0.02),
    leafLight: mk("leafLight", "#44A06E", 0.68, 0.02),
    water:     mk("waterMat", "#38BDF8", 0.06, 0.82, null, 0, 0.85),
    rubber:    mk("rubber", "#1F242B", 0.92, 0.04),
    uniform:   mk("guardUniform", "#1E3A5F", 0.68, 0.14),
    armor:     mk("guardArmor", "#1E293B", 0.44, 0.42),
    lawn:      mk("sunlitLawn", "#5DA364", 0.92, 0.0),
    heliBody:  mk("heliWhiteBody", "#EEF2F6", 0.22, 0.36),
    heliStripe:mk("heliTealStripe", "#0F766E", 0.24, 0.42),
    ropeMat:   mk("rappelRope", "#F59E0B", 0.82, 0.05, "#D97706", 0.18),
  };
}
