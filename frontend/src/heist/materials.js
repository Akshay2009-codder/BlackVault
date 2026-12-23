// Procedural PBR Textures, Night Sky Shader & Studio Environment IBL (Babylon.js)
// Zero external image requests — fast, crisp, realistic reflections & material micro-detail.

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
        let r = 16, g = 24, b = 38;
        if (dy > 0.1) {
          const t = Math.min(1, (dy - 0.1) / 0.9);
          r = 18 + t * 24; g = 30 + t * 44; b = 58 + t * 62;
          if (Math.abs(v - 0.45) < 0.08 && Math.abs(u) < 0.72) {
            r += 48; g += 56; b += 66;
          }
        } else if (dy > -0.18) {
          // Warm city horizon glow + cool steel skylight bounce
          const h = 1 - Math.abs(dy) / 0.18;
          r = 28 + h * 54; g = 38 + h * 46; b = 60 + h * 44;
        } else {
          r = 14; g = 18; b = 26;
        }
        const i = (y * size + x) * 4;
        data[i] = Math.min(255, r | 0);
        data[i + 1] = Math.min(255, g | 0);
        data[i + 2] = Math.min(255, b | 0);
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
    tex.level = 0.92;
    tex.coordinatesMode = B.Texture.CUBIC_MODE;
    scene.environmentTexture = tex;
    scene.environmentIntensity = 0.78;
    return tex;
  } catch {
    return null;
  }
}

export function createNightSkyMaterial(scene) {
  B.Effect.ShadersStore["heistSkyVertexShader"] = `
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
  B.Effect.ShadersStore["heistSkyFragmentShader"] = `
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
      vec3 zenith = vec3(0.025, 0.045, 0.10);
      vec3 mid    = vec3(0.06, 0.11, 0.21);
      vec3 horiz  = vec3(0.14, 0.18, 0.27);
      vec3 col = mix(horiz, mid, smoothstep(0.0, 0.30, h));
      col = mix(col, zenith, smoothstep(0.26, 0.90, h));

      // Crisp moon disc + soft halo
      vec3 moonDir = normalize(vec3(-0.55, 0.42, 0.72));
      float md = max(dot(vDir, moonDir), 0.0);
      col += vec3(0.55, 0.70, 0.95) * pow(md, 18.0) * 0.22;
      col += vec3(0.92, 0.96, 1.0) * smoothstep(0.9985, 0.9994, md) * 1.15;

      // Drifting translucent night cloud veil
      if (vDir.y > 0.04) {
        vec2 uv = vDir.xz / (vDir.y + 0.18) * 1.5 + vec2(uTime * 0.008, uTime * 0.002);
        float c = noise(uv) * 0.55 + noise(uv * 2.3) * 0.30 + noise(uv * 4.6) * 0.15;
        float cl = smoothstep(0.54, 0.80, c) * smoothstep(0.04, 0.28, vDir.y);
        col = mix(col, vec3(0.16, 0.22, 0.32), cl * 0.52);
      }

      // Twinkling crisp starfield
      if (vDir.y > 0.08) {
        vec2 g = floor(vDir.xz / max(0.05, vDir.y) * 90.0);
        float s = hash(g);
        if (s > 0.986) {
          float tw = 0.55 + 0.45 * sin(uTime * 1.8 + s * 80.0);
          col += vec3(0.88, 0.94, 1.0) * tw * smoothstep(0.08, 0.35, vDir.y) * 0.75;
        }
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `;
  const mat = new B.ShaderMaterial(
    "heistSkyMat", scene, { vertex: "heistSky", fragment: "heistSky" },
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

  // Floor tile textures tailored per floor theme
  const execFloorTex = makeDynTex(scene, "execFloor", 512, 512, (ctx) => {
    ctx.fillStyle = "#CFC9BE"; ctx.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#D6D1C7" : "#C6C0B5";
      ctx.fillRect(c * 256 + 4, r * 256 + 4, 248, 248);
    }
    ctx.strokeStyle = "rgba(180, 140, 62, 0.56)"; ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 508);
    ctx.beginPath(); ctx.moveTo(256, 0); ctx.lineTo(256, 512); ctx.moveTo(0, 256); ctx.lineTo(512, 256); ctx.stroke();
  }, 10, 10);

  const rdFloorTex = makeDynTex(scene, "rdFloor", 512, 512, (ctx) => {
    ctx.fillStyle = "#24303C"; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = "rgba(186,230,253,0.16)"; ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    ctx.fillStyle = "rgba(20,184,166,0.52)";
    for (let y = 128; y < 512; y += 128) for (let x = 128; x < 512; x += 128) {
      ctx.fillRect(x - 6, y - 1, 12, 2); ctx.fillRect(x - 1, y - 6, 2, 12);
    }
  }, 10, 10);

  const aiFloorTex = makeDynTex(scene, "aiFloor", 512, 512, (ctx) => {
    ctx.fillStyle = "#1E2A3A"; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = "rgba(56,189,248,0.22)"; ctx.lineWidth = 3;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    ctx.fillStyle = "rgba(56,189,248,0.58)";
    for (let y = 128; y < 512; y += 128) for (let x = 128; x < 512; x += 128) {
      ctx.fillRect(x - 5, y - 1, 10, 2); ctx.fillRect(x - 1, y - 5, 2, 10);
    }
  }, 10, 10);

  const secFloorTex = makeDynTex(scene, "secFloor", 512, 512, (ctx) => {
    ctx.fillStyle = "#141016"; ctx.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#1B161E" : "#120E14";
      ctx.fillRect(c * 128 + 3, r * 128 + 3, 122, 122);
    }
    ctx.strokeStyle = "rgba(244,63,94,0.34)"; ctx.lineWidth = 2.5;
    ctx.strokeRect(3, 3, 506, 506);
  }, 12, 12);

  const woodTex = makeDynTex(scene, "walnutWood", 512, 256, (ctx) => {
    ctx.fillStyle = "#5B3A24"; ctx.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 3) {
      const s = Math.sin(y * 0.14) * 10 + (Math.random() - 0.5) * 5;
      ctx.fillStyle = `rgb(${91 + s | 0},${58 + s * 0.7 | 0},${36 + s * 0.45 | 0})`;
      ctx.fillRect(0, y, 512, 3);
    }
  }, 4, 1);

  const asphaltTex = makeDynTex(scene, "nightAsphalt", 512, 512, (ctx) => {
    ctx.fillStyle = "#1D222B"; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6500; i++) {
      const v = 22 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
  }, 12, 12);

  const cityWinTex = makeDynTex(scene, "cityWinNight", 256, 512, (ctx) => {
    ctx.fillStyle = "#0C121D"; ctx.fillRect(0, 0, 256, 512);
    for (let y = 10; y < 504; y += 18) {
      for (let x = 8; x < 248; x += 18) {
        const r = Math.random();
        if (r > 0.36) {
          ctx.fillStyle = r > 0.86 ? "#FFE4A3" : r > 0.65 ? "#7DD3FC" : "#334A66";
          ctx.fillRect(x, y, 11, 9);
        }
      }
    }
  }, 1, 1);

  const rackTexRed = makeDynTex(scene, "rackRed", 256, 512, (ctx) => {
    ctx.fillStyle = "#0E121A"; ctx.fillRect(0, 0, 256, 512);
    const cols = ["#F43F5E", "#F59E0B", "#38BDF8", "#22C55E"];
    for (let y = 14; y < 500; y += 22) {
      ctx.fillStyle = "#18202C"; ctx.fillRect(14, y, 228, 16);
      for (let x = 22; x < 176; x += 14) {
        if (Math.random() > 0.3) {
          ctx.fillStyle = cols[Math.floor(Math.random() * cols.length)];
          ctx.fillRect(x, y + 5, 7, 5);
        }
      }
    }
  });

  const rackTexTeal = makeDynTex(scene, "rackTeal", 256, 512, (ctx) => {
    ctx.fillStyle = "#0E141C"; ctx.fillRect(0, 0, 256, 512);
    const cols = ["#14B8A6", "#38BDF8", "#A78BFA", "#22C55E"];
    for (let y = 14; y < 500; y += 22) {
      ctx.fillStyle = "#17222E"; ctx.fillRect(14, y, 228, 16);
      for (let x = 22; x < 176; x += 14) {
        if (Math.random() > 0.32) {
          ctx.fillStyle = cols[Math.floor(Math.random() * cols.length)];
          ctx.fillRect(x, y + 5, 7, 5);
        }
      }
    }
  });

  const helipadTex = makeDynTex(scene, "heistHelipad", 512, 512, (ctx) => {
    ctx.fillStyle = "#1A1F28"; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = "#F59E0B"; ctx.lineWidth = 18;
    ctx.beginPath(); ctx.arc(256, 256, 208, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(248,250,252,0.7)"; ctx.lineWidth = 6; ctx.setLineDash([22, 16]);
    ctx.beginPath(); ctx.arc(256, 256, 174, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(172, 146, 36, 220); ctx.fillRect(304, 146, 36, 220); ctx.fillRect(172, 238, 168, 36);
  });

  const screenTex = makeDynTex(scene, "termScreen", 512, 256, (ctx) => {
    ctx.fillStyle = "#080D16"; ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = "rgba(56,189,248,0.16)";
    for (let x = 0; x < 512; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
    ctx.fillStyle = "#F59E0B"; ctx.font = "bold 20px 'JetBrains Mono', monospace";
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
  cityWinMat.emissiveTexture = cityWinTex;
  cityWinMat.emissiveColor = new B.Color3(0.86, 0.88, 0.94);

  const screenMat = new B.StandardMaterial("heistScrMat", scene);
  screenMat.diffuseTexture = screenTex;
  screenMat.emissiveTexture = screenTex;
  screenMat.emissiveColor = new B.Color3(0.85, 0.85, 0.85);

  const helipadMat = new B.StandardMaterial("heistHeliMat", scene);
  helipadMat.diffuseTexture = helipadTex;
  helipadMat.emissiveTexture = helipadTex;
  helipadMat.emissiveColor = new B.Color3(0.32, 0.32, 0.32);

  return {
    execFloor: wrapPbr("execFloorMat", execFloorTex, 0.34, 0.14),
    rdFloor:   wrapPbr("rdFloorMat", rdFloorTex, 0.38, 0.22),
    aiFloor:   wrapPbr("aiFloorMat", aiFloorTex, 0.36, 0.26),
    secFloor:  wrapPbr("secFloorMat", secFloorTex, 0.30, 0.36),
    walnut:    wrapPbr("walnutMat", woodTex, 0.56, 0.05),
    asphalt:   wrapPbr("asphaltMat", asphaltTex, 0.72, 0.12),
    rackRed:   wrapPbr("rackRedMat", rackTexRed, 0.36, 0.38, 0.58),
    rackTeal:  wrapPbr("rackTealMat", rackTexTeal, 0.36, 0.38, 0.58),
    cityWin:   cityWinMat,
    screenMat,
    helipadMat,
    obsidian:  mk("obsidian", "#12161E", 0.34, 0.45),
    charcoal:  mk("charcoal", "#202632", 0.58, 0.28),
    concrete:  mk("concrete", "#38414E", 0.82, 0.08),
    wallCream: mk("wallCream", "#DDD7CC", 0.84, 0.02),
    wallLab:   mk("wallLab", "#C8D4DE", 0.74, 0.06),
    wallDark:  mk("wallDark", "#1D2432", 0.68, 0.18),
    steel:     mk("steel", "#323D4E", 0.34, 0.76),
    chrome:    mk("chrome", "#CBD5E1", 0.16, 0.92),
    gold:      mk("gold", "#D4A84F", 0.24, 0.90),
    amberGlow: mk("amberGlow", "#F59E0B", 0.22, 0.2, "#F59E0B", 1.25),
    tealGlow:  mk("tealGlow", "#14B8A6", 0.22, 0.2, "#14B8A6", 1.25),
    skyGlow:   mk("skyGlow", "#38BDF8", 0.22, 0.2, "#38BDF8", 1.25),
    redGlow:   mk("redGlow", "#F43F5E", 0.22, 0.2, "#E11D48", 1.45),
    greenGlow: mk("greenGlow", "#22C55E", 0.22, 0.2, "#16A34A", 1.35),
    whiteGlow: mk("whiteGlow", "#F8FAFC", 0.2, 0.0, "#E8F1FC", 0.95),
    extGlass:  mk("extGlass", "#4E7899", 0.06, 0.55, "#1E3A5F", 0.12, 0.34),
    intGlass:  mk("intGlass", "#88C4D8", 0.06, 0.22, null, 0, 0.20),
    leather:   mk("leather", "#6E3A24", 0.58, 0.04),
    fabric:    mk("fabric", "#37475B", 0.88, 0.02),
    ceramic:   mk("ceramic", "#E5E7EB", 0.28, 0.06),
    leafDark:  mk("leafDark", "#1F4F38", 0.78, 0.02),
    leafLight: mk("leafLight", "#357855", 0.72, 0.02),
    water:     mk("waterMat", "#0A2A3B", 0.05, 0.88, null, 0, 0.92),
    rubber:    mk("rubber", "#121418", 0.92, 0.04),
    uniform:   mk("guardUniform", "#182334", 0.72, 0.12),
    armor:     mk("guardArmor", "#0E131B", 0.42, 0.48),
  };
}
