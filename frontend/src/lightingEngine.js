// BlackVault — Shared Advanced Lighting, HDR IBL, CSM, Contact Shadows & God Rays Engine
// Zero external assets, zero post-process blackout risk (safe on Babylon.js 9 + Three.js r168):
//   1. Per-floor Biome HDRI / IBL Cubemap (128px float/half-float HDR radiance spikes + GI bounce lobes)
//   2. Cascaded Shadow Maps (CascadedShadowGenerator 3-cascade stabilized, safe fallback to ShadowGenerator)
//   3. GPU-Instanced Contact Shadow Decals (1 draw call under cars, trees, bollards, desks, props)
//   4. Feathered Volumetric God-Ray Shafts (Fresnel edge-faded sunlight beams for atrium & exterior)
//   5. Photometric Lighting, Color Temperature (Kelvin->RGB), EV100 Exposure Control,
//      Bounce GI Fill, Hard-Edge Security SpotLight (physical falloff/attenuation) & Area Softbox Light

const _hdrEnvCache = new Map();

/** Converts blackbody color temperature in Kelvin (1000–12000K) to linear-ish RGB [0..1]. */
export function kelvinToRGB(kelvin = 5600) {
  const k = Math.max(1000, Math.min(12000, kelvin)) / 100;
  let r, g, b;
  if (k <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(k) - 161.1195681661;
    b = k <= 19 ? 0 : 138.5177312231 * Math.log(k - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(k - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(k - 60, -0.0755148492);
    b = 255;
  }
  return [
    Math.max(0, Math.min(1, r / 255)),
    Math.max(0, Math.min(1, g / 255)),
    Math.max(0, Math.min(1, b / 255)),
  ];
}

/** Converts lumens/candela photometric values into calibrated Babylon.js ACES intensity. */
export function photometricIntensity(lumens, reference = 1600) {
  return Math.max(0, lumens / Math.max(1, reference));
}

/** Real-world inspired photometric presets for exterior daylight, breach & interior biomes. */
export const PHOTOMETRIC_PRESETS = {
  "exterior-golden": { sunK: 4350, skyK: 8200, bounceK: 3900, sunLux: 2650, skyFill: 0.94, bounceLm: 520, envLevel: 0.88, ev100: -0.10, fogD: 0.0025, fogRGB: [0.89, 0.88, 0.84], shadowBias: 0.0028, normalBias: 0.032, rays: 0.060 },
  "exterior-land":   { sunK: 4850, skyK: 7900, bounceK: 4200, sunLux: 2520, skyFill: 0.98, bounceLm: 480, envLevel: 0.84, ev100: -0.05, fogD: 0.0022, fogRGB: [0.85, 0.90, 0.95], shadowBias: 0.0026, normalBias: 0.030, rays: 0.048 },
  "exterior-squad":  { sunK: 5200, skyK: 7600, bounceK: 4500, sunLux: 2420, skyFill: 1.02, bounceLm: 560, envLevel: 0.80, ev100: -0.02, fogD: 0.0020, fogRGB: [0.84, 0.91, 0.97], shadowBias: 0.0024, normalBias: 0.028, rays: 0.042 },
  "rooftop-breach":  { sunK: 5450, skyK: 7400, bounceK: 4800, sunLux: 2280, skyFill: 1.04, bounceLm: 620, envLevel: 0.78, ev100: -0.04, fogD: 0.0019, fogRGB: [0.83, 0.90, 0.96], shadowBias: 0.0022, normalBias: 0.026, rays: 0.036 },
  "rope-drop":       { sunK: 5000, skyK: 7200, bounceK: 3400, sunLux: 2100, skyFill: 0.92, bounceLm: 740, envLevel: 0.74, ev100: -0.08, fogD: 0.0023, fogRGB: [0.80, 0.87, 0.94], shadowBias: 0.0024, normalBias: 0.028, rays: 0.024 },
  "interior-4":      { sunK: 5600, skyK: 6800, bounceK: 2900, sunLux: 1750, skyFill: 0.96, bounceLm: 480, envLevel: 0.72, ev100:  0.00, fogD: 0.0016, fogRGB: [0.82, 0.87, 0.93], shadowBias: 0.0028, normalBias: 0.032, rays: 0.000 },
};

/** Smooth EV100 exposure control mapped safely for ACES Filmic tone mapping. */
export function applyExposureEV(scene, ev100 = 0, blend = 1) {
  const cfg = scene?.imageProcessingConfiguration;
  if (!cfg) return 1.0;
  const target = Math.max(0.76, Math.min(1.28, Math.pow(2, -ev100) * 0.98));
  cfg.exposure = blend >= 1 ? target : cfg.exposure + (target - cfg.exposure) * Math.max(0, Math.min(1, blend));
  return cfg.exposure;
}

/** Creates an indirect GI bounce fill PointLight with smooth physical-like attenuation & range falloff. */
export function createBounceLight(scene, name = "giBounceFill", pos = [0, 3, 0], kelvin = 4200, lumens = 500, range = 34) {
  const B = window.BABYLON;
  if (!B || !B.PointLight) return null;
  const l = new B.PointLight(name, new B.Vector3(pos[0], pos[1], pos[2]), scene);
  const [r, g, b] = kelvinToRGB(kelvin);
  l.diffuse = new B.Color3(r, g, b);
  l.specular = new B.Color3(r * 0.16, g * 0.16, b * 0.16);
  l.intensity = photometricIntensity(lumens, 1000);
  l.range = range;
  l.falloffType = B.Light.FALLOFF_STANDARD ?? 0;
  return l;
}

/** Creates a crisp hard-edge SpotLight (searchlight / security beam) with tuned distance attenuation & cone falloff. */
export function createHardSpotLight(scene, name = "hardSpot", pos = [0, 10, 0], dir = [0, -1, 0], opts = {}) {
  const B = window.BABYLON;
  if (!B || !B.SpotLight) return null;
  const l = new B.SpotLight(
    name,
    new B.Vector3(pos[0], pos[1], pos[2]),
    new B.Vector3(dir[0], dir[1], dir[2]),
    opts.angle ?? 0.56,
    opts.exponent ?? 12.0, // crisp hard-edge cone falloff
    scene
  );
  const [r, g, b] = kelvinToRGB(opts.kelvin ?? 5800);
  l.diffuse = new B.Color3(r, g, b);
  l.specular = new B.Color3(r * 0.45, g * 0.45, b * 0.45);
  l.intensity = opts.enabled === false ? 0 : photometricIntensity(opts.lumens ?? 1800, 900);
  l.range = opts.range ?? 42;
  l.falloffType = B.Light.FALLOFF_STANDARD ?? 0;
  return l;
}

/** Creates a fast, zero-LTC-overhead softbox area fill light (pre-enabled so toggling intensity causes zero shader recompilation!). */
export function createAreaSoftboxLight(scene, name = "areaSoftbox", pos = [0, 6, 0], dir = [0, -1, 0], opts = {}) {
  const B = window.BABYLON;
  if (!B || !B.SpotLight) return null;
  const [r, g, b] = kelvinToRGB(opts.kelvin ?? 5400);
  // Wide soft-falloff SpotLight emulates an overhead studio softbox at <5% of RectAreaLight LTC pixel cost
  const sb = new B.SpotLight(
    name,
    new B.Vector3(pos[0], pos[1], pos[2]),
    new B.Vector3(dir[0], dir[1], dir[2]),
    1.28,
    1.8,
    scene
  );
  sb.diffuse = new B.Color3(r, g, b);
  sb.specular = new B.Color3(r * 0.14, g * 0.14, b * 0.14);
  sb.intensity = opts.enabled === false ? 0 : photometricIntensity(opts.lumens ?? 750, 1000);
  sb.range = opts.range ?? 24;
  sb.falloffType = B.Light.FALLOFF_STANDARD ?? 0;
  sb._isBvAreaLight = true;
  return sb;
}

/** Smoothly blends the full photometric lighting rig toward a named preset (color temp, GI bounce, fog, shadow bias, exposure & god rays). */
export function updateLightingRigForAct(scene, rig, presetKey, blend = 0.08) {
  const p = PHOTOMETRIC_PRESETS[presetKey];
  if (!p || !scene || !rig) return;
  const k = Math.max(0, Math.min(1, blend));
  const lerp = (a, b) => a + (b - a) * k;

  if (rig.sun) {
    const [sr, sg, sb] = kelvinToRGB(p.sunK);
    rig.sun.diffuse.r = lerp(rig.sun.diffuse.r, sr);
    rig.sun.diffuse.g = lerp(rig.sun.diffuse.g, sg);
    rig.sun.diffuse.b = lerp(rig.sun.diffuse.b, sb);
    rig.sun.intensity = lerp(rig.sun.intensity, photometricIntensity(p.sunLux, 1600));
  }
  if (rig.hemi) {
    const [kr, kg, kb] = kelvinToRGB(p.skyK);
    const [gr, gg, gb] = kelvinToRGB(p.bounceK);
    rig.hemi.diffuse.r = lerp(rig.hemi.diffuse.r, 0.72 + kr * 0.28);
    rig.hemi.diffuse.g = lerp(rig.hemi.diffuse.g, 0.74 + kg * 0.26);
    rig.hemi.diffuse.b = lerp(rig.hemi.diffuse.b, 0.78 + kb * 0.22);
    rig.hemi.groundColor.r = lerp(rig.hemi.groundColor.r, gr * 0.68);
    rig.hemi.groundColor.g = lerp(rig.hemi.groundColor.g, gg * 0.66);
    rig.hemi.groundColor.b = lerp(rig.hemi.groundColor.b, gb * 0.64);
    rig.hemi.intensity = lerp(rig.hemi.intensity, p.skyFill);
  }
  if (rig.bounce) {
    const [br, bg, bb] = kelvinToRGB(p.bounceK);
    rig.bounce.diffuse.r = lerp(rig.bounce.diffuse.r, br);
    rig.bounce.diffuse.g = lerp(rig.bounce.diffuse.g, bg);
    rig.bounce.diffuse.b = lerp(rig.bounce.diffuse.b, bb);
    rig.bounce.intensity = lerp(rig.bounce.intensity, photometricIntensity(p.bounceLm, 1000));
  }
  if (rig.shadowGen) {
    rig.shadowGen.bias = lerp(rig.shadowGen.bias, rig.shadowGen._isBvCSM ? p.shadowBias : 0.0008);
    rig.shadowGen.normalBias = lerp(rig.shadowGen.normalBias, p.normalBias);
  }
  if (typeof scene.environmentIntensity === "number") {
    scene.environmentIntensity = lerp(scene.environmentIntensity, p.envLevel);
  }
  if (scene.fogColor) {
    scene.fogDensity = lerp(scene.fogDensity, p.fogD);
    scene.fogColor.r = lerp(scene.fogColor.r, p.fogRGB[0]);
    scene.fogColor.g = lerp(scene.fogColor.g, p.fogRGB[1]);
    scene.fogColor.b = lerp(scene.fogColor.b, p.fogRGB[2]);
  }
  applyExposureEV(scene, p.ev100, k);
  if (rig.rooftopRays?.mat) {
    const cur = rig.rooftopRays._bvAlpha ?? p.rays;
    const nxt = cur + (p.rays - cur) * k;
    rig.rooftopRays._bvAlpha = nxt;
    rig.rooftopRays.mat.setFloat("uAlpha", nxt);
  }
}

// Biome lighting lobes: zenith, horizon, ground GI bounce, warm/cool side accents, sun spike radiance
const BIOME_HDR_PROFILES = {
  0: { zenith: [0.35, 0.72, 1.35], horizon: [1.15, 1.22, 1.28], ground: [0.22, 0.30, 0.18], sideA: [1.18, 1.04, 0.82], sideB: [0.55, 0.78, 1.05], sunBoost: 1.7, intensity: 0.82 },
  1: { zenith: [0.90, 0.98, 1.08], horizon: [1.02, 0.94, 0.82], ground: [0.38, 0.33, 0.26], sideA: [1.10, 0.92, 0.62], sideB: [0.62, 0.74, 0.88], sunBoost: 1.3, intensity: 0.74 },
  2: { zenith: [0.40, 0.32, 0.25], horizon: [0.62, 0.44, 0.26], ground: [0.20, 0.14, 0.10], sideA: [1.18, 0.74, 0.32], sideB: [0.32, 0.36, 0.42], sunBoost: 1.1, intensity: 0.74 },
  3: { zenith: [0.34, 0.62, 0.88], horizon: [0.56, 0.78, 0.96], ground: [0.16, 0.24, 0.32], sideA: [0.44, 0.92, 1.22], sideB: [0.76, 0.86, 0.98], sunBoost: 1.2, intensity: 0.76 },
  4: { zenith: [0.26, 0.20, 0.28], horizon: [0.48, 0.22, 0.28], ground: [0.14, 0.09, 0.12], sideA: [1.08, 0.28, 0.38], sideB: [0.24, 0.36, 0.52], sunBoost: 1.0, intensity: 0.72 },
  5: { zenith: [0.22, 0.17, 0.38], horizon: [0.42, 0.34, 0.48], ground: [0.12, 0.10, 0.20], sideA: [1.12, 0.90, 0.46], sideB: [0.72, 0.42, 1.12], sunBoost: 1.4, intensity: 0.80 },
};

/**
 * Generates a crisp 128×128 per-face procedural HDR-range RawCubeTexture for the requested biome floor.
 * Uses floating-point linear radiance when WebGL2 float filtering is available, falling back cleanly to 8-bit sRGB.
 */
export function getBiomeHDRCubeTexture(scene, biomeId = 1, size = 128) {
  const B = window.BABYLON;
  if (!B || !B.RawCubeTexture) return null;
  const key = `${scene.uid || "s"}|${biomeId}|${size}`;
  if (_hdrEnvCache.has(key)) return _hdrEnvCache.get(key);

  const prof = BIOME_HDR_PROFILES[biomeId] || BIOME_HDR_PROFILES[1];
  const eng = scene.getEngine ? scene.getEngine() : null;
  const caps = eng?.getCaps ? eng.getCaps() : null;
  // WebGL2 guarantees linear filtering for HalfFloatType cubemaps natively (no OES_texture_float_linear gate needed)
  const useFloat = Boolean(caps?.textureFloatRender && eng?.webGLVersion >= 2);
  const faces = [];

  for (let f = 0; f < 6; f++) {
    const data = useFloat ? new Float32Array(size * size * 4) : new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = 1 - (y / (size - 1)) * 2;
      for (let x = 0; x < size; x++) {
        const u = (x / (size - 1)) * 2 - 1;
        const dy = f === 2 ? 1 : f === 3 ? -1 : v;
        let r = 0.2, g = 0.25, b = 0.3;

        if (dy > 0.10) {
          const t = Math.min(1, (dy - 0.10) / 0.90);
          r = prof.horizon[0] * (1 - t) + prof.zenith[0] * t;
          g = prof.horizon[1] * (1 - t) + prof.zenith[1] * t;
          b = prof.horizon[2] * (1 - t) + prof.zenith[2] * t;
          // Crisp linear skylight softbox strips + HDR radiance sun peak!
          const stripA = Math.abs(v - 0.44) < 0.08 && Math.abs(u) < 0.78;
          const stripB = f === 2 && (Math.abs(u - 0.44) < 0.08 || Math.abs(u + 0.44) < 0.08);
          if (stripA || stripB) {
            r += prof.sunBoost * 0.48;
            g += prof.sunBoost * 0.46;
            b += prof.sunBoost * 0.42;
          }
          if (f === 2 && Math.hypot(u - 0.22, v + 0.16) < 0.24) {
            const k = Math.pow(1 - Math.hypot(u - 0.22, v + 0.16) / 0.24, 1.8);
            r += prof.sunBoost * k;
            g += prof.sunBoost * 0.94 * k;
            b += prof.sunBoost * 0.80 * k;
          }
        } else if (dy > -0.18) {
          const hb = 1 - Math.abs(dy) / 0.18;
          r = prof.horizon[0] * (0.65 + 0.35 * hb);
          g = prof.horizon[1] * (0.65 + 0.35 * hb);
          b = prof.horizon[2] * (0.65 + 0.35 * hb);
          // Warm vs cool indirect color-bleed lobes on opposite wall directions
          if (f === 0) { r = r * 0.45 + prof.sideA[0] * 0.55; g = g * 0.45 + prof.sideA[1] * 0.55; b = b * 0.45 + prof.sideA[2] * 0.55; }
          if (f === 1) { r = r * 0.45 + prof.sideB[0] * 0.55; g = g * 0.45 + prof.sideB[1] * 0.55; b = b * 0.45 + prof.sideB[2] * 0.55; }
        } else {
          // Floor indirect GI bounce
          const gf = Math.min(1, (-dy - 0.18) / 0.82);
          r = prof.ground[0] * (1.05 - 0.28 * gf);
          g = prof.ground[1] * (1.05 - 0.28 * gf);
          b = prof.ground[2] * (1.05 - 0.28 * gf);
        }

        const idx = (y * size + x) * 4;
        if (useFloat) {
          data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = 1.0;
        } else {
          data[idx]     = Math.min(255, Math.max(0, Math.round(Math.pow(Math.min(1, r / 1.4), 0.85) * 255)));
          data[idx + 1] = Math.min(255, Math.max(0, Math.round(Math.pow(Math.min(1, g / 1.4), 0.85) * 255)));
          data[idx + 2] = Math.min(255, Math.max(0, Math.round(Math.pow(Math.min(1, b / 1.4), 0.85) * 255)));
          data[idx + 3] = 255;
        }
      }
    }
    faces.push(data);
  }

  try {
    const tex = new B.RawCubeTexture(
      scene,
      faces,
      size,
      B.Constants.TEXTUREFORMAT_RGBA,
      useFloat ? B.Constants.TEXTURETYPE_FLOAT : B.Constants.TEXTURETYPE_UNSIGNED_BYTE,
      true,
      false,
      B.Texture.TRILINEAR_SAMPLINGMODE
    );
    tex.level = useFloat ? 0.42 : 0.56;
    tex.coordinatesMode = B.Texture.CUBIC_MODE;
    const entry = { tex, intensity: prof.intensity, isHDR: useFloat };
    _hdrEnvCache.set(key, entry);
    return entry;
  } catch (err) {
    console.warn("[lightingEngine] HDR IBL fallback skipped:", err);
    return null;
  }
}

export function applyBiomeHDRI(scene, biomeId = 1, size = 128) {
  const entry = getBiomeHDRCubeTexture(scene, biomeId, size);
  if (!entry) return false;
  scene.environmentTexture = entry.tex;
  scene.environmentIntensity = entry.intensity;
  return entry;
}

/** Releases cached biome HDR cubemaps (and PMREM render targets) for a scene or all scenes. */
export function disposeBiomeHDRCache(scene = null) {
  const prefix = scene ? `${scene.uid || "s"}|` : null;
  for (const [k, entry] of _hdrEnvCache.entries()) {
    if (!prefix || k.startsWith(prefix)) {
      entry?.tex?.dispose?.();
      _hdrEnvCache.delete(k);
    }
  }
}

/**
 * Stabilized 3-Cascade Shadow Generator (CascadedShadowGenerator) for full-campus + sharp foreground shadows.
 * Falls back transparently to standard tight PCF ShadowGenerator if unsupported.
 */
export function createCascadedDirectionalShadows(light, opts = {}) {
  const B = window.BABYLON;
  if (!B || !light) return null;
  const mapSize = opts.mapSize ?? 1024;
  let sg = null;
  let isCSM = false;
  try {
    if (B.CascadedShadowGenerator && B.CascadedShadowGenerator.IsSupported) {
      sg = new B.CascadedShadowGenerator(mapSize, light);
      sg.numCascades = opts.cascades ?? 3;
      sg.lambda = opts.lambda ?? 0.68;
      sg.stabilizeCascades = true;
      sg.cascadeBlendPercentage = 0.08;
      sg.autoCalcDepthBounds = false;
      sg.shadowMaxZ = opts.maxZ ?? 140;
      sg.filteringQuality = opts.quality ?? B.ShadowGenerator.QUALITY_MEDIUM;
      sg.bias = opts.bias ?? 0.004;
      sg.normalBias = opts.normalBias ?? 0.03;
      sg.darkness = opts.darkness ?? 0.28;
      isCSM = true;
    }
  } catch (err) {
    console.warn("[lightingEngine] CSM unavailable, falling back to PCF:", err);
    sg = null;
  }
  if (!sg) {
    sg = new B.ShadowGenerator(mapSize, light);
    sg.usePercentageCloserFiltering = true;
    sg.filteringQuality = opts.quality ?? B.ShadowGenerator.QUALITY_MEDIUM;
    sg.bias = 0.0008;
    sg.normalBias = 0.025;
    sg.darkness = opts.darkness ?? 0.28;
  }
  const sm = sg.getShadowMap ? sg.getShadowMap() : null;
  if (sm && opts.refreshRate !== undefined) sm.refreshRate = opts.refreshRate;
  sg._isBvCSM = isCSM;
  return sg;
}

/**
 * 1-draw-call GPU ThinInstance contact-shadow decals beneath trees, cars, bollards, benches & props.
 */
export function buildInstancedContactShadowsBabylon(scene, parent, items, contactTex) {
  const B = window.BABYLON;
  if (!B || !items || !items.length || !contactTex) return null;
  const mat = new B.StandardMaterial("bvInstContactMat", scene);
  mat.diffuseTexture = contactTex;
  mat.opacityTexture = contactTex;
  mat.disableLighting = true;
  mat.zOffset = -2;
  mat.backFaceCulling = false;

  const plane = B.MeshBuilder.CreatePlane("bvInstContactPlane", { size: 1.0 }, scene);
  plane.material = mat;
  plane.isPickable = false;
  if (parent) plane.parent = parent;

  const buf = new Float32Array(items.length * 16);
  const rotX = B.Quaternion.RotationAxis(new B.Vector3(1, 0, 0), Math.PI / 2);
  items.forEach((it, i) => {
    const yawQ = it.rotY ? B.Quaternion.RotationAxis(new B.Vector3(0, 1, 0), it.rotY) : B.Quaternion.Identity();
    const q = yawQ.multiply(rotX);
    const m = B.Matrix.Compose(
      new B.Vector3(it.w ?? 2.2, it.d ?? it.w ?? 2.2, 1.0),
      q,
      new B.Vector3(it.x, it.y ?? 0.025, it.z)
    );
    m.copyToArray(buf, i * 16);
  });
  plane.thinInstanceSetBuffer("matrix", buf, 16, true);
  return plane;
}

/**
 * Crisp Fresnel-feathered volumetric god-ray light shafts (0 post-process cost, zero blackout risk!).
 */
export function buildVolumetricGodRaysBabylon(scene, parent, shafts, hex = "#FFE8A8", alpha = 0.055) {
  const B = window.BABYLON;
  if (!B || !shafts || !shafts.length) return null;
  if (!B.Effect.ShadersStore["bvGodRayVertexShader"]) {
    B.Effect.ShadersStore["bvGodRayVertexShader"] = /* glsl */ `
      precision highp float;
      attribute vec3 position;
      attribute vec3 normal;
      attribute vec2 uv;
      uniform mat4 world;
      uniform mat4 worldViewProjection;
      uniform vec3 cameraPosition;
      varying vec2 vUv;
      varying vec3 vNormW;
      varying vec3 vViewW;
      void main() {
        vec4 wp = world * vec4(position, 1.0);
        vUv = uv;
        mat3 nMat = mat3(normalize(world[0].xyz), normalize(world[1].xyz), normalize(world[2].xyz));
        vNormW = normalize(nMat * normal);
        vViewW = normalize(cameraPosition - wp.xyz);
        gl_Position = worldViewProjection * vec4(position, 1.0);
      }
    `;
    B.Effect.ShadersStore["bvGodRayFragmentShader"] = /* glsl */ `
      precision highp float;
      uniform vec3 uColor;
      uniform float uAlpha;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormW;
      varying vec3 vViewW;
      void main() {
        float fadeBot = smoothstep(0.0, 0.28, vUv.y);
        float fadeTop = smoothstep(1.0, 0.45, vUv.y);
        float edge = pow(abs(dot(normalize(vNormW), normalize(vViewW))), 2.2);
        float shimmer = 0.88 + 0.12 * sin(vUv.x * 18.84 + uTime * 0.45);
        gl_FragColor = vec4(uColor, fadeBot * fadeTop * edge * uAlpha * shimmer);
      }
    `;
  }
  const mat = new B.ShaderMaterial(`bvGodRayMat_${hex.replace("#", "")}`, scene, { vertex: "bvGodRay", fragment: "bvGodRay" }, {
    attributes: ["position", "normal", "uv"],
    uniforms: ["world", "worldViewProjection", "cameraPosition", "uColor", "uAlpha", "uTime"],
    needAlphaBlending: true,
  });
  mat.setColor3("uColor", B.Color3.FromHexString(hex));
  mat.setFloat("uAlpha", alpha);
  mat.setFloat("uTime", 0);
  mat.backFaceCulling = false;
  mat.alphaMode = B.Constants.ALPHA_ADD;

  const meshes = shafts.map((s, i) => {
    const cone = B.MeshBuilder.CreateCylinder(`bvGodRay_${i}`, {
      diameterTop: s.top ?? 1.4,
      diameterBottom: s.bot ?? 4.6,
      height: s.h ?? 9.5,
      tessellation: 18,
      cap: B.Mesh.NO_CAP,
    }, scene);
    cone.position.set(s.x, s.y, s.z);
    if (s.rx) cone.rotation.x = s.rx;
    if (s.rz) cone.rotation.z = s.rz;
    cone.material = mat;
    cone.isPickable = false;
    if (parent) cone.parent = parent;
    return cone;
  });

  return { mat, meshes, update: (t) => mat.setFloat("uTime", t) };
}
