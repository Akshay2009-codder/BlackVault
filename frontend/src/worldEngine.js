// BlackVault — Shared World Realism, Terrain Layering, Instanced Density & Streaming Engine
// Deterministic heightfield + 4-layer GLSL splat terrain + GPU-instanced environmental density
// (skyline rings, shrubs, grass tufts, street furniture, HVAC units, birds) + animated caustics
// + filmic ColorCurves grading + spatial chunk WorldStreamer. Zero external assets required.

import { tileableFBM } from "./pbrSynth.js";

// ── Deterministic Campus Terrain Heightfield (shared by Babylon & Three.js) ──
export function sampleTerrainHeight(x, z, flatRadius = 60, maxRadius = 260) {
  const r = Math.hypot(x, z);
  if (r <= flatRadius) return -0.18;
  const t = Math.min(1, (r - flatRadius) / Math.max(1, maxRadius - flatRadius));
  const smooth = t * t * (3 - 2 * t);
  const u = (x * 0.0045 + 10) % 1;
  const v = (z * 0.0045 + 10) % 1;
  const ridge = tileableFBM(((u % 1) + 1) % 1, ((v % 1) + 1) % 1, 3, 4, 211);
  const fine = tileableFBM((((x * 0.015) % 1) + 1) % 1, (((z * 0.015) % 1) + 1) % 1, 4, 2, 317);
  // Keep south approach boulevard corridor gently graded near x = 0, z < -40
  const roadCorridor = z < -30 ? Math.min(1, Math.max(0, (Math.abs(x) - 14) / 28)) : 1.0;
  const hillAmp = 16.0 * Math.pow(smooth, 1.35) + 34.0 * Math.pow(Math.max(0, t - 0.35) / 0.65, 1.8);
  const h = -0.18 + roadCorridor * (hillAmp * (0.28 + 0.72 * ridge) + smooth * (fine - 0.35) * 4.5);
  return h;
}

// Deterministic seeded PRNG for consistent instanced world scatter across reloads
export function createSeededRng(seed = 4207) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ── Shared GLSL 4-Layer Terrain Splatting (Grass / Meadow / Gravel / Cliff Rock) ──
const TERRAIN_FRAG_BODY = /* glsl */ `
  float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float vn(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x),
               mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbmT(vec2 p) {
    float v = 0.0; float a = 0.5;
    mat2 rot = mat2(0.877, 0.479, -0.479, 0.877);
    for (int i = 0; i < 4; i++) {
      v += a * vn(p);
      p = rot * p * 2.05 + vec2(7.3, 19.1);
      a *= 0.5;
    }
    return v;
  }
  vec3 computeLayeredTerrain(vec3 wp, vec3 wn, vec3 sunDir, vec3 fogCol, float fogDensity, vec3 camPos) {
    vec3 N = normalize(wn);
    float macro = fbmT(wp.xz * 0.018);
    float detail = fbmT(wp.xz * 0.14);
    float strata = 0.5 + 0.5 * sin(wp.y * 1.45 + macro * 4.0);
    float dist = length(wp.xz);

    // 4-Layer procedural biome palette (zero UV repetition!)
    vec3 lushGrass = mix(vec3(0.18, 0.34, 0.16), vec3(0.28, 0.46, 0.22), detail);
    vec3 dryMeadow = mix(vec3(0.36, 0.40, 0.22), vec3(0.48, 0.47, 0.28), macro * 0.7 + detail * 0.3);
    vec3 gravel    = mix(vec3(0.36, 0.33, 0.29), vec3(0.47, 0.43, 0.38), detail);
    vec3 cliffRock = mix(vec3(0.24, 0.27, 0.31), vec3(0.38, 0.40, 0.43), strata * 0.65 + detail * 0.35);

    // Blend by noise + road shoulder apron + elevation + slope!
    float meadowMask = smoothstep(0.42, 0.74, macro * 0.7 + smoothstep(6.0, 26.0, wp.y) * 0.35);
    vec3 col = mix(lushGrass, dryMeadow, meadowMask);

    float apronMask = smoothstep(52.0, 62.0, dist) * (1.0 - smoothstep(62.0, 82.0, dist));
    col = mix(col, gravel, apronMask * (0.48 + 0.35 * detail));

    float slopeRock = 1.0 - smoothstep(0.68, 0.90, N.y);
    float highRock = smoothstep(18.0, 38.0, wp.y) * 0.55;
    float rockMask = clamp(slopeRock * 1.15 + highRock * (0.45 + 0.55 * macro), 0.0, 1.0);
    col = mix(col, cliffRock, rockMask);

    // Subtle macro tonal breakup prevents large-scale tiling
    col *= 0.84 + 0.30 * macro;

    // Warm sunlit diffuse + cool sky hemisphere bounce
    float ndl = max(dot(N, normalize(sunDir)), 0.0);
    vec3 hemi = mix(vec3(0.30, 0.32, 0.30), vec3(0.58, 0.72, 0.88), N.y * 0.5 + 0.5);
    vec3 lit = col * (hemi * 0.62 + vec3(1.0, 0.94, 0.82) * ndl * 0.78);

    // Exponential atmospheric aerial perspective haze blending ridges smoothly into sky
    float camDist = length(wp - camPos);
    float fogAmt = 1.0 - exp(-pow(camDist * fogDensity, 1.65));
    return mix(lit, fogCol, clamp(fogAmt, 0.0, 0.92));
  }
`;

// ── Multi-Tier Architectural Glass Skyscraper Facade Canvas Generator ───────
export function buildSkyscraperFacadeCanvas(seed = 1, w = 256, h = 512) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  const rng = createSeededRng(seed * 997 + 13);

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#7592B0");
  grad.addColorStop(0.5, "#3E546A");
  grad.addColorStop(1, "#2A3644");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rows = 24;
  const cols = 10;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    const isMech = (r === 8 || r === 16 || r === 0);
    const y = r * rh;
    // Spandrel / slab edge band
    ctx.fillStyle = isMech ? "#1C242E" : "#27313D";
    ctx.fillRect(0, y, w, isMech ? rh : rh * 0.28);

    if (isMech) {
      ctx.fillStyle = "rgba(180,200,220,0.12)";
      for (let ly = y + 3; ly < y + rh - 2; ly += 4) ctx.fillRect(0, ly, w, 1.5);
      continue;
    }

    for (let col = 0; col < cols; col++) {
      const x = col * cw;
      const roll = rng();
      if (roll > 0.84) {
        ctx.fillStyle = "rgba(255, 224, 160, 0.72)"; // warm occupied office
      } else if (roll > 0.56) {
        ctx.fillStyle = "rgba(155, 204, 240, 0.65)"; // sky reflection
      } else if (roll > 0.30) {
        ctx.fillStyle = "rgba(74, 118, 152, 0.78)";
      } else {
        ctx.fillStyle = "rgba(32, 48, 66, 0.86)";
      }
      ctx.fillRect(x + 2, y + rh * 0.28, cw - 4, rh * 0.66);

      // Subtle interior blind / desk silhouette line
      if (roll > 0.35 && roll < 0.72) {
        ctx.fillStyle = "rgba(18, 28, 38, 0.28)";
        ctx.fillRect(x + 2, y + rh * 0.28, cw - 4, rh * 0.24);
      }
      // Vertical aluminum mullion
      ctx.fillStyle = "rgba(20, 26, 34, 0.65)";
      ctx.fillRect(x, y, 2, rh);
    }
  }
  return c;
}

// ── Babylon.js 9 Integrations ────────────────────────────────────────────────

export function applyFilmicColorGrading(scene, preset = "daylight") {
  const B = window.BABYLON;
  if (!B || !scene?.imageProcessingConfiguration) return;
  const ipc = scene.imageProcessingConfiguration;
  ipc.toneMappingEnabled = true;
  ipc.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
  ipc.vignetteEnabled = true;
  ipc.vignetteWeight = preset === "heist" ? 1.15 : 0.85;
  ipc.vignetteStretch = 0.22;
  ipc.vignetteColor = new B.Color4(0.03, 0.05, 0.09, 1.0);
  ipc.vignetteCameraFov = 0.55;
  if (B.ColorCurves) {
    const curves = new B.ColorCurves();
    curves.globalSaturation = preset === "heist" ? 10 : 8;
    // Warm sunlit highlights + crisp cool slate shadows
    curves.highlightsHue = 42;
    curves.highlightsSaturation = 16;
    curves.highlightsDensity = 8;
    curves.shadowsHue = 212;
    curves.shadowsSaturation = 18;
    curves.shadowsDensity = 6;
    ipc.colorCurves = curves;
    ipc.colorCurvesEnabled = true;
  }
}

export function buildLayeredTerrainBabylon(scene, parent, opts = {}) {
  const B = window.BABYLON;
  if (!B) return null;
  const size = opts.size ?? 520;
  const segs = opts.segments ?? 72;
  const flatR = opts.flatRadius ?? 62;
  const maxR = size * 0.52;

  const mesh = B.MeshBuilder.CreateGround("bvLayeredTerrain", { width: size, height: size, subdivisions: segs, updatable: false }, scene);
  const pos = mesh.getVerticesData(B.VertexBuffer.PositionKind);
  for (let i = 0; i < pos.length; i += 3) {
    pos[i + 1] = sampleTerrainHeight(pos[i], pos[i + 2], flatR, maxR);
  }
  mesh.updateVerticesData(B.VertexBuffer.PositionKind, pos);
  const norms = [];
  B.VertexData.ComputeNormals(pos, mesh.getIndices(), norms);
  mesh.updateVerticesData(B.VertexBuffer.NormalKind, norms);
  mesh.receiveShadows = false;
  mesh.isPickable = false;

  if (!B.Effect.ShadersStore["bvTerrainVertexShader"]) {
    B.Effect.ShadersStore["bvTerrainVertexShader"] = /* glsl */ `
      precision highp float;
      attribute vec3 position;
      attribute vec3 normal;
      uniform mat4 world;
      uniform mat4 worldViewProjection;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      void main() {
        vec4 wp = world * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        mat3 nMat = mat3(normalize(world[0].xyz), normalize(world[1].xyz), normalize(world[2].xyz));
        vWorldNorm = normalize(nMat * normal);
        gl_Position = worldViewProjection * vec4(position, 1.0);
      }
    `;
    B.Effect.ShadersStore["bvTerrainFragmentShader"] = /* glsl */ `
      precision highp float;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uCamPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      ${TERRAIN_FRAG_BODY}
      void main() {
        vec3 col = computeLayeredTerrain(vWorldPos, vWorldNorm, uSunDir, uFogColor, uFogDensity, uCamPos);
        gl_FragColor = vec4(col, 1.0);
      }
    `;
  }

  const mat = new B.ShaderMaterial("bvTerrainMat", scene, { vertex: "bvTerrain", fragment: "bvTerrain" }, {
    attributes: ["position", "normal"],
    uniforms: ["world", "worldViewProjection", "uSunDir", "uFogColor", "uFogDensity", "uCamPos"],
  });
  const zFlip = B.__isThreeR188 ? -1 : 1;
  const sunDir = opts.sunDir || new B.Vector3(0.48, 0.72, -0.52);
  const fogCol = opts.fogColor || new B.Color3(0.80, 0.87, 0.94);
  const rhSun = new B.Vector3(sunDir.x, sunDir.y, sunDir.z * zFlip);
  const rhCam = new B.Vector3(0, 12, -55 * zFlip);
  mat.setVector3("uSunDir", rhSun);
  mat.setColor3("uFogColor", fogCol);
  mat.setFloat("uFogDensity", opts.fogDensity ?? 0.0028);
  mat.setVector3("uCamPos", rhCam);
  mat.backFaceCulling = true;
  mesh.material = mat;
  if (parent) mesh.parent = parent;
  return {
    mesh,
    mat,
    updateCam: (p) => {
      rhCam.set(p.x, p.y, p.z * zFlip);
      mat.setVector3("uCamPos", rhCam);
    },
  };
}

export function buildCausticOverlayBabylon(scene, parent, pools, y = 0.255) {
  const B = window.BABYLON;
  if (!B) return null;
  if (!B.Effect.ShadersStore["bvCausticVertexShader"]) {
    B.Effect.ShadersStore["bvCausticVertexShader"] = /* glsl */ `
      precision highp float;
      attribute vec3 position;
      attribute vec2 uv;
      uniform mat4 worldViewProjection;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = worldViewProjection * vec4(position, 1.0);
      }
    `;
    B.Effect.ShadersStore["bvCausticFragmentShader"] = /* glsl */ `
      precision highp float;
      uniform float uTime;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y);
      }
      void main() {
        vec2 uv1 = vUv * vec2(7.0, 3.6) + vec2(uTime * 0.22, uTime * 0.14);
        vec2 uv2 = vUv * vec2(9.0, 4.4) - vec2(uTime * 0.18, -uTime * 0.11);
        float c1 = abs(noise(uv1) - 0.5);
        float c2 = abs(noise(uv2) - 0.5);
        float line = pow(1.0 - min(c1, c2) * 2.0, 4.5);
        float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x) * smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
        gl_FragColor = vec4(0.68, 0.94, 1.0, line * 0.34 * edge);
      }
    `;
  }
  const mat = new B.ShaderMaterial("bvCausticMat", scene, { vertex: "bvCaustic", fragment: "bvCaustic" }, {
    attributes: ["position", "uv"],
    uniforms: ["worldViewProjection", "uTime"],
    needAlphaBlending: true,
  });
  mat.setFloat("uTime", 0);
  mat.backFaceCulling = false;
  mat.alphaMode = B.Constants.ALPHA_ADD;
  const meshes = pools.map((p, i) => {
    const plane = B.MeshBuilder.CreateGround(`bvCaustic_${i}`, { width: p.w, height: p.d }, scene);
    plane.position.set(p.x, y, p.z);
    plane.material = mat;
    plane.isPickable = false;
    if (parent) plane.parent = parent;
    return plane;
  });
  return { mat, meshes, update: (t) => mat.setFloat("uTime", t) };
}

/** GPU ThinInstance Dense Environmental Pack: multi-ring skyline, shrubs, grass tufts, benches, bollards, HVAC & soaring birds! */
export function buildInstancedDensityBabylon(scene, parent, opts = {}) {
  const B = window.BABYLON;
  if (!B) return null;
  const rng = createSeededRng(opts.seed ?? 9012);
  const skipR = opts.clearRadius ?? 42;
  const stats = { skyline: 0, shrubs: 0, grass: 0, hvac: 0, bollards: 0, birds: 0 };

  const packMatrices = (list) => {
    const buf = new Float32Array(list.length * 16);
    for (let i = 0; i < list.length; i++) list[i].copyToArray(buf, i * 16);
    return buf;
  };

  // 1. Dense Multi-Ring Architectural Skyline (48 towers in 2 concentric rings, multi-tier glass facades!)
  const facadeCanvas = buildSkyscraperFacadeCanvas(opts.seed ?? 3, 256, 512);
  const facadeTex = new B.DynamicTexture("bvSkylineFacade", facadeCanvas, scene, true);
  facadeTex.uScale = 2; facadeTex.vScale = 2;
  facadeTex.update(false);
  const skyMat = new B.PBRMaterial("bvSkylinePBR", scene);
  skyMat.albedoTexture = facadeTex;
  skyMat.roughness = 0.24;
  skyMat.metallic = 0.42;
  skyMat.emissiveTexture = facadeTex;
  skyMat.emissiveColor = new B.Color3(0.08, 0.11, 0.16);
  const towerProto = B.MeshBuilder.CreateBox("bvInstTower", { width: 1, height: 1, depth: 1 }, scene);
  towerProto.material = skyMat; towerProto.isPickable = false; towerProto.parent = parent;
  const towerMats = [];
  const capMats = [];
  [
    { count: 22, rMin: 108, rMax: 148, hMin: 28, hMax: 78, wMin: 14, wMax: 24 },
    { count: 28, rMin: 158, rMax: 215, hMin: 42, hMax: 112, wMin: 18, wMax: 32 },
  ].forEach((ring) => {
    for (let i = 0; i < ring.count; i++) {
      const ang = (i / ring.count) * Math.PI * 2 + (rng() - 0.5) * 0.16;
      const r = ring.rMin + rng() * (ring.rMax - ring.rMin);
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      if (z < -60 && Math.abs(x) < 26) continue; // keep south approach open
      const h = ring.hMin + rng() * (ring.hMax - ring.hMin);
      const w = ring.wMin + rng() * (ring.wMax - ring.wMin);
      const d = ring.wMin + rng() * (ring.wMax - ring.wMin);
      const baseY = sampleTerrainHeight(x, z, opts.flatRadius ?? 88, 270);
      const q = B.Quaternion.RotationYawPitchRoll(rng() * Math.PI * 2, 0, 0);
      towerMats.push(B.Matrix.Compose(new B.Vector3(w, h, d), q, new B.Vector3(x, baseY + h * 0.5 - 4.0, z)));
      capMats.push(B.Matrix.Compose(new B.Vector3(w * 0.72, 3.2, d * 0.72), q, new B.Vector3(x, baseY + h - 2.4, z)));
    }
  });
  if (towerMats.length) {
    towerProto.thinInstanceSetBuffer("matrix", packMatrices(towerMats), 16, true);
    const capMat = new B.PBRMaterial("bvTowerCap", scene);
    capMat.albedoColor = B.Color3.FromHexString("#2A313D"); capMat.roughness = 0.62; capMat.metallic = 0.35;
    const capProto = B.MeshBuilder.CreateBox("bvInstTowerCap", { width: 1, height: 1, depth: 1 }, scene);
    capProto.material = capMat; capProto.isPickable = false; capProto.parent = parent;
    capProto.thinInstanceSetBuffer("matrix", packMatrices(capMats), 16, true);
    stats.skyline = towerMats.length;
  }

  // 2. Layered Foliage Shrubs (strictly outside campus pad & road corridor!)
  const shrubMat = new B.PBRMaterial("bvInstShrubMat", scene);
  shrubMat.albedoColor = B.Color3.FromHexString("#2A5E31"); shrubMat.roughness = 0.94; shrubMat.metallic = 0.0;
  shrubMat.specularIntensity = 0.05;
  const shrubProto = B.MeshBuilder.CreateIcoSphere("bvInstShrub", { radius: 0.9, subdivisions: 1 }, scene);
  shrubProto.material = shrubMat; shrubProto.isPickable = false; shrubProto.parent = parent;
  const flatR = opts.flatRadius ?? 88;
  const shrubMats = [];
  for (let i = 0; i < 120 && shrubMats.length < 72; i++) {
    const ang = rng() * Math.PI * 2;
    const r = skipR + 8 + rng() * 68;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    // Exclude entire paved campus plaza & south road corridor so nothing ever clips indoors or on concrete!
    if (Math.abs(x) < 52 && z > -54 && z < 78) continue;
    if (z < -22 && Math.abs(x) < 18) continue;
    const y = sampleTerrainHeight(x, z, flatR, 270);
    const s = 0.8 + rng() * 1.15;
    shrubMats.push(B.Matrix.Compose(new B.Vector3(s * 1.25, s * 0.72, s * 1.15), B.Quaternion.RotationYawPitchRoll(rng() * 6.28, 0, 0), new B.Vector3(x, y + s * 0.36, z)));
  }
  if (shrubMats.length) {
    shrubProto.thinInstanceSetBuffer("matrix", packMatrices(shrubMats), 16, true);
    stats.shrubs = shrubMats.length;
  }

  // 3. Matte Instanced Grass Tufts (strictly outside paved plaza & road, zero white specular glint!)
  const grassMat = new B.PBRMaterial("bvInstGrassMat", scene);
  grassMat.albedoColor = B.Color3.FromHexString("#3A6B34");
  grassMat.roughness = 0.98;
  grassMat.metallic = 0.0;
  grassMat.specularIntensity = 0.0;
  grassMat.backFaceCulling = false;
  const grassProto = B.MeshBuilder.CreateCylinder("bvInstGrass", { diameterTop: 0.04, diameterBottom: 0.24, height: 0.48, tessellation: 4 }, scene);
  grassProto.material = grassMat; grassProto.isPickable = false; grassProto.parent = parent;
  const grassMats = [];
  for (let i = 0; i < 360 && grassMats.length < 220; i++) {
    const ang = rng() * Math.PI * 2;
    const r = skipR + 8 + rng() * 62;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    if (Math.abs(x) < 52 && z > -54 && z < 78) continue;
    if (z < -22 && Math.abs(x) < 18) continue;
    const y = sampleTerrainHeight(x, z, flatR, 270);
    const s = 0.7 + rng() * 0.95;
    grassMats.push(B.Matrix.Compose(new B.Vector3(s, s * (0.7 + rng() * 0.6), s), B.Quaternion.RotationYawPitchRoll(rng() * 6.28, (rng() - 0.5) * 0.16, 0), new B.Vector3(x, y + 0.22 * s, z)));
  }
  if (grassMats.length) {
    grassProto.thinInstanceSetBuffer("matrix", packMatrices(grassMats), 16, true);
    stats.grass = grassMats.length;
  }

  // 4. Rooftop HVAC / Mechanical Units (real building skyline realism!)
  if (opts.roofY) {
    const hvacMat = new B.PBRMaterial("bvHvacMat", scene);
    hvacMat.albedoColor = B.Color3.FromHexString("#525B66"); hvacMat.roughness = 0.58; hvacMat.metallic = 0.42;
    const hvacProto = B.MeshBuilder.CreateBox("bvInstHvac", { width: 1, height: 1, depth: 1 }, scene);
    hvacProto.material = hvacMat; hvacProto.isPickable = false; hvacProto.parent = parent;
    const hr = opts.roofRadius ?? 12;
    const hvacList = [];
    [[-hr * 0.6, hr * 0.45, 2.8, 1.4, 2.0], [hr * 0.62, hr * 0.42, 2.4, 1.25, 1.9], [-hr * 0.52, -hr * 0.55, 2.1, 1.1, 1.6], [hr * 0.55, -hr * 0.52, 2.2, 1.15, 1.8]].forEach(([hx, hz, w, h, d]) => {
      hvacList.push(B.Matrix.Compose(new B.Vector3(w, h, d), B.Quaternion.Identity(), new B.Vector3(hx, opts.roofY + h * 0.5, hz)));
    });
    hvacProto.thinInstanceSetBuffer("matrix", packMatrices(hvacList), 16, true);
    stats.hvac = hvacList.length;
  }

  // 5. Soaring Distant Birds (living sunlit sky motion!)
  const birdMat = new B.StandardMaterial("bvBirdMat", scene);
  birdMat.diffuseColor = new B.Color3(0.14, 0.16, 0.20);
  birdMat.disableLighting = true;
  const birds = [];
  for (let i = 0; i < 9; i++) {
    const g = new B.TransformNode(`bvBird_${i}`, scene);
    const wing = B.MeshBuilder.CreateBox(`bvBirdW_${i}`, { width: 1.45, height: 0.06, depth: 0.28 }, scene);
    wing.material = birdMat; wing.isPickable = false; wing.parent = g;
    g.parent = parent;
    birds.push({ node: g, wing, r: 42 + rng() * 34, y: 36 + rng() * 18, spd: 0.14 + rng() * 0.12, phase: rng() * 6.28 });
  }
  stats.birds = birds.length;

  return {
    stats,
    towerProto,
    shrubProto,
    grassProto,
    update(t) {
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        const a = b.phase + t * b.spd;
        b.node.position.set(Math.cos(a) * b.r, b.y + Math.sin(t * 0.9 + b.phase) * 1.4, Math.sin(a) * b.r);
        b.node.rotation.y = -a;
        b.wing.rotation.z = Math.sin(t * 6.5 + b.phase) * 0.34;
      }
    },
  };
}

// ── Spatial Chunk Streaming & Distance LOD Manager ───────────────────────────
export function createWorldStreamer(label = "babylon") {
  const chunks = [];
  return {
    register(name, target, anchor, maxDist, mode = "exterior") {
      chunks.push({ name, target, anchor, maxDist, mode, active: true });
    },
    update(pos, isExterior) {
      let active = 0;
      for (let i = 0; i < chunks.length; i++) {
        const c = chunks[i];
        let want = c.mode === "always" || (c.mode === "exterior" ? isExterior : !isExterior);
        if (want && c.anchor && c.maxDist > 0) {
          const dx = pos.x - c.anchor.x;
          const dz = pos.z - c.anchor.z;
          want = (dx * dx + dz * dz) <= c.maxDist * c.maxDist;
        }
        if (want !== c.active) {
          c.active = want;
          if (c.target.setEnabled) c.target.setEnabled(want);
          else if ("visible" in c.target) c.target.visible = want;
        }
        if (want) active++;
      }
      if (typeof window !== "undefined") {
        window.__bvStreamStats = { engine: label, totalChunks: chunks.length, activeChunks: active };
      }
    },
  };
}

// ── Three.js r168 Integrations ───────────────────────────────────────────────

export function buildLayeredTerrainThree(THREE, opts = {}) {
  const size = opts.size ?? 520;
  const segs = opts.segments ?? 72;
  const flatR = opts.flatRadius ?? 64;
  const maxR = size * 0.52;

  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, sampleTerrainHeight(pos.getX(i), pos.getZ(i), flatR, maxR));
  }
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: opts.sunDir || new THREE.Vector3(0.48, 0.72, -0.52) },
      uFogColor: { value: new THREE.Color(opts.fogHex ?? 0xc4d5e6) },
      uFogDensity: { value: opts.fogDensity ?? 0.0028 },
      uCamPos: { value: new THREE.Vector3(0, 12, -55) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uCamPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      ${TERRAIN_FRAG_BODY}
      void main() {
        vec3 col = computeLayeredTerrain(vWorldPos, vWorldNorm, uSunDir, uFogColor, uFogDensity, uCamPos);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = false;
  return { mesh, mat, updateCam: (p) => mat.uniforms.uCamPos.value.copy(p) };
}

export function buildInstancedDensityThree(THREE, grp, opts = {}) {
  const rng = createSeededRng(opts.seed ?? 7731);
  const dummy = new THREE.Object3D();

  // 1. Multi-Ring Architectural Skyline (48 InstancedMesh towers with window-grid facades)
  const facadeTex = new THREE.CanvasTexture(buildSkyscraperFacadeCanvas(7, 256, 512));
  facadeTex.wrapS = THREE.RepeatWrapping;
  facadeTex.wrapT = THREE.RepeatWrapping;
  facadeTex.repeat.set(2, 2);
  facadeTex.colorSpace = THREE.SRGBColorSpace;
  const skyMat = new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.28, metalness: 0.44 });
  const tGeo = new THREE.BoxGeometry(1, 1, 1);
  const towerPositions = [];
  [
    { count: 20, rMin: 105, rMax: 142, hMin: 26, hMax: 72, wMin: 14, wMax: 22 },
    { count: 28, rMin: 152, rMax: 208, hMin: 38, hMax: 106, wMin: 18, wMax: 30 },
  ].forEach((ring) => {
    for (let i = 0; i < ring.count; i++) {
      const ang = (i / ring.count) * Math.PI * 2 + (rng() - 0.5) * 0.16;
      const r = ring.rMin + rng() * (ring.rMax - ring.rMin);
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      if (z < -48 && Math.abs(x) < 26) continue;
      towerPositions.push({ x, z, h: ring.hMin + rng() * (ring.hMax - ring.hMin), w: ring.wMin + rng() * (ring.wMax - ring.wMin), d: ring.wMin + rng() * (ring.wMax - ring.wMin), ry: rng() * Math.PI * 2 });
    }
  });
  const towers = new THREE.InstancedMesh(tGeo, skyMat, towerPositions.length);
  towerPositions.forEach((tp, i) => {
    const by = sampleTerrainHeight(tp.x, tp.z, 64, 260);
    dummy.position.set(tp.x, by + tp.h * 0.5 - 1.5, tp.z);
    dummy.rotation.set(0, tp.ry, 0);
    dummy.scale.set(tp.w, tp.h, tp.d);
    dummy.updateMatrix();
    towers.setMatrixAt(i, dummy.matrix);
  });
  towers.instanceMatrix.needsUpdate = true;
  towers.computeBoundingSphere?.();
  grp.add(towers);

  // 2. Instanced Shrubs & Grass Tufts (1 draw call each!)
  const shrubMat = new THREE.MeshPhysicalMaterial({ color: 0x2f6838, roughness: 0.78, sheen: 0.35, sheenColor: new THREE.Color(0x7de07a) });
  const shrubs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.95, 1), shrubMat, 80);
  let si = 0;
  for (let i = 0; i < 96 && si < 80; i++) {
    const ang = rng() * Math.PI * 2;
    const r = 46 + rng() * 68;
    const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
    if (z < -26 && Math.abs(x) < 18) continue;
    const y = sampleTerrainHeight(x, z, 64, 260);
    const s = 0.8 + rng() * 1.1;
    dummy.position.set(x, y + s * 0.38, z);
    dummy.rotation.set(0, rng() * 6.28, 0);
    dummy.scale.set(s * 1.25, s * 0.72, s * 1.15);
    dummy.updateMatrix();
    shrubs.setMatrixAt(si++, dummy.matrix);
  }
  shrubs.count = si;
  shrubs.instanceMatrix.needsUpdate = true;
  shrubs.computeBoundingSphere?.();
  grp.add(shrubs);

  const grassMat = new THREE.MeshStandardMaterial({ color: 0x457f3d, roughness: 0.88, side: THREE.DoubleSide });
  const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.18, 0.7, 4), grassMat, 260);
  let gi = 0;
  for (let i = 0; i < 300 && gi < 260; i++) {
    const ang = rng() * Math.PI * 2;
    const r = 42 + rng() * 62;
    const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
    if (z < -24 && Math.abs(x) < 16) continue;
    const y = sampleTerrainHeight(x, z, 64, 260);
    const s = 0.75 + rng() * 1.15;
    dummy.position.set(x, y + s * 0.28, z);
    dummy.rotation.set((rng() - 0.5) * 0.2, rng() * 6.28, 0);
    dummy.scale.set(s, s * (0.75 + rng() * 0.65), s);
    dummy.updateMatrix();
    tufts.setMatrixAt(gi++, dummy.matrix);
  }
  tufts.count = gi;
  tufts.instanceMatrix.needsUpdate = true;
  tufts.computeBoundingSphere?.();
  grp.add(tufts);

  return { towers, shrubs, tufts, counts: { skyline: towerPositions.length, shrubs: si, grass: gi } };
}
