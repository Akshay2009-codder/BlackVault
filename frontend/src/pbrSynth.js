// BlackVault — Shared Procedural PBR Synthesis & Optical Shader Engine (v1)
// 100% offline, deterministic, seamless tileable textures + WebGL2 shader plugins:
//   1. Seamless Periodic Value Noise, 4-Octave Rotated fBM & Worley Cellular Noise
//   2. Sobel Tangent-Space OpenGL Normal Map Generator (height -> RGB normal)
//   3. Packed glTF ORM Texture Generator (R = AO, G = Roughness, B = Metallic)
//   4. Babylon.js 9 MaterialPluginBase Fresnel Rim Light (works on PBRMaterial!)
//   5. Babylon.js 9 Subsurface Scattering (translucency) helper for foliage & suits
//   6. Half-Resolution Floor-Gated MirrorTexture Planar Reflection helper
//   7. Half-Resolution SSAO2RenderingPipeline wrapper (WebGL2 safe)
//   8. Three.js r168 linear PBR binding & onBeforeCompile Fresnel Rim Light helpers

const _cache = new Map();

function _clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function _hash2i(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function _hexToRGB(hex) {
  const clean = hex.replace("#", "");
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function _tileableValueNoise(x, y, freq, seed) {
  const gx = ((x * freq) % freq + freq) % freq;
  const gy = ((y * freq) % freq + freq) % freq;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = (x0 + 1) % freq;
  const y1 = (y0 + 1) % freq;
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = _hash2i(x0, y0, seed);
  const b = _hash2i(x1, y0, seed);
  const c = _hash2i(x0, y1, seed);
  const d = _hash2i(x1, y1, seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

export function tileableFBM(u, v, baseFreq = 4, octaves = 4, seed = 17) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const f = baseFreq << o;
    sum += amp * _tileableValueNoise(u, v, f, seed + o * 47);
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

export function tileableWorley(u, v, cells = 6, seed = 91) {
  const gx = u * cells;
  const gy = v * cells;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  let minD = 9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ((ix + dx) % cells + cells) % cells;
      const cy = ((iy + dy) % cells + cells) % cells;
      const px = ix + dx + _hash2i(cx, cy, seed);
      const py = iy + dy + _hash2i(cx, cy, seed + 19);
      const d = Math.hypot(px - gx, py - gy);
      if (d < minD) minD = d;
    }
  }
  return _clamp01(minD);
}

function _makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function _dataToCanvas(rgba, w, h) {
  const c = _makeCanvas(w, h);
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(w, h);
  img.data.set(rgba);
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Sobel gradient over periodic height field -> OpenGL tangent-space Normal map canvas. */
export function heightToNormalCanvas(heights, w, h, strength = 3.0) {
  const out = new Uint8ClampedArray(w * h * 4);
  const sample = (x, y) => heights[((y % h + h) % h) * w + ((x % w + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const tc = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const ml = sample(x - 1, y);
      const mr = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const bc = sample(x, y + 1);
      const br = sample(x + 1, y + 1);
      const dx = ((tr + 2 * mr + br) - (tl + 2 * ml + bl)) * strength;
      const dy = ((bl + 2 * bc + br) - (tl + 2 * tc + tr)) * strength;
      const nx = -dx;
      const ny = dy;
      const nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const i = (y * w + x) * 4;
      out[i]     = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  return _dataToCanvas(out, w, h);
}

/**
 * Generates seamless tileable PBR maps (albedo, normal, orm [R=AO, G=Rough, B=Metal], ao, roughness).
 * Cached by deterministic key so multiple editions reuse textures cleanly with zero GC spikes.
 */
export function synthPBRPack(preset, opts = {}) {
  const size = opts.size || 256;
  const key = `${preset}|${size}|${JSON.stringify(opts)}`;
  if (_cache.has(key)) return _cache.get(key);

  const albedoData = new Uint8ClampedArray(size * size * 4);
  const ormData = new Uint8ClampedArray(size * size * 4);
  const aoData = new Uint8ClampedArray(size * size * 4);
  const roughData = new Uint8ClampedArray(size * size * 4);
  const metalData = new Uint8ClampedArray(size * size * 4);
  const heights = new Float32Array(size * size);

  const baseRGB = _hexToRGB(opts.baseHex || "#C9C4BA");
  const groutRGB = _hexToRGB(opts.groutHex || "#3A3733");
  const accentRGB = opts.accentHex ? _hexToRGB(opts.accentHex) : null;
  const baseRough = opts.roughness ?? 0.42;
  const baseMetal = opts.metallic ?? 0.12;
  const gridN = opts.tiles ?? 4;
  const seed = opts.seed ?? 17;
  const normalStrength = opts.normalStrength ?? 3.4;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      const fbm = tileableFBM(u, v, 4, 4, seed);
      const micro = tileableFBM(u, v, 16, 2, seed + 131);
      const worl = tileableWorley(u, v, 7, seed + 53);

      let r = baseRGB[0];
      let g = baseRGB[1];
      let b = baseRGB[2];
      let h = 0.5;
      let ao = 1.0;
      let rough = baseRough;
      let metal = baseMetal;

      if (preset === "tileGrid") {
        const tx = (u * gridN) % 1;
        const ty = (v * gridN) % 1;
        const tileIdX = Math.floor(u * gridN);
        const tileIdY = Math.floor(v * gridN);
        const tileTint = (_hash2i(tileIdX, tileIdY, seed + 9) - 0.5) * 16;
        const edgeDist = Math.min(tx, 1 - tx, ty, 1 - ty);
        const groutW = opts.groutWidth ?? 0.022;
        const bevelW = groutW * 2.8;
        const inGrout = edgeDist < groutW;
        const bevel = _clamp01((edgeDist - groutW) / Math.max(0.001, bevelW - groutW));

        // Optional terrazzo / mineral fleck or subtle diagonal vein
        const fleck = opts.veins
          ? Math.pow(1 - Math.abs(Math.sin((u + v * 0.72 + fbm * 0.85) * Math.PI * 2)), 14)
          : worl < 0.20 ? 0.35 : 0.0;
        const shade = 0.90 + 0.18 * (fbm * 0.7 + micro * 0.3);

        if (inGrout) {
          r = groutRGB[0] * (0.88 + 0.2 * micro);
          g = groutRGB[1] * (0.88 + 0.2 * micro);
          b = groutRGB[2] * (0.88 + 0.2 * micro);
          h = 0.12 + 0.08 * micro;
          ao = 0.42 + 0.10 * micro;
          rough = _clamp01(0.86 + 0.10 * micro);
          metal = opts.groutMetal ?? 0.04;
        } else {
          r = (baseRGB[0] + tileTint) * shade;
          g = (baseRGB[1] + tileTint) * shade;
          b = (baseRGB[2] + tileTint) * shade;
          if (accentRGB && fleck > 0.08) {
            const k = _clamp01(fleck * (opts.veins ? 0.75 : 0.35));
            r = r * (1 - k) + accentRGB[0] * k;
            g = g * (1 - k) + accentRGB[1] * k;
            b = b * (1 - k) + accentRGB[2] * k;
          }
          h = 0.45 + 0.35 * bevel + 0.12 * fbm + 0.08 * micro;
          ao = 0.68 + 0.32 * Math.pow(bevel, 0.55);
          rough = _clamp01(baseRough + (fbm - 0.5) * 0.16 + (1 - bevel) * 0.10 - fleck * (opts.veins ? 0.08 : 0));
          metal = _clamp01(baseMetal + (opts.veins ? fleck * 0.12 : 0));
        }

        if (accentRGB && opts.borderLine) {
          const onLine = edgeDist > groutW && edgeDist < groutW + 0.016 && (tileIdX === 0 || tileIdY === 0);
          if (onLine) {
            r = accentRGB[0];
            g = accentRGB[1];
            b = accentRGB[2];
            rough = _clamp01(baseRough * 0.65);
            metal = Math.max(metal, 0.72);
          }
        }
      } else if (preset === "walnut") {
        // Architectural fluted walnut slats with coherent wood grain + recessed groove AO
        const slatCount = opts.slats ?? 8;
        const sx = (u * slatCount) % 1;
        const seam = Math.min(sx, 1 - sx);
        const inGroove = seam < 0.08;
        const grain = 0.5 + 0.5 * Math.sin((v * 5 + fbm * 2.8 + sx * 1.4) * Math.PI * 2);
        const ring = 0.5 + 0.5 * Math.sin((u * 38 + fbm * 4.5) * Math.PI * 2);
        const tone = inGroove ? 0.28 : 0.76 + 0.22 * grain + 0.12 * ring + 0.10 * (micro - 0.5);
        r = baseRGB[0] * tone;
        g = baseRGB[1] * tone;
        b = baseRGB[2] * tone;
        h = inGroove ? 0.10 : 0.55 + 0.28 * Math.min(1, (seam - 0.08) / 0.12) + 0.10 * ring + 0.07 * micro;
        ao = inGroove ? 0.34 : 0.78 + 0.22 * Math.min(1, (seam - 0.08) / 0.14);
        rough = _clamp01(inGroove ? 0.88 : baseRough + (0.5 - grain) * 0.20 + (micro - 0.5) * 0.10);
        metal = inGroove ? 0.0 : baseMetal;
      } else if (preset === "concrete") {
        const px = (u * gridN) % 1;
        const py = (v * gridN) % 1;
        const edge = Math.min(px, 1 - px, py, 1 - py);
        const inSeam = edge < 0.014;
        const pit = worl < 0.16 ? 0.18 : 0;
        const tone = 0.82 + 0.28 * (fbm * 0.65 + micro * 0.35) - pit * 0.5;
        r = baseRGB[0] * (inSeam ? 0.42 : tone);
        g = baseRGB[1] * (inSeam ? 0.42 : tone);
        b = baseRGB[2] * (inSeam ? 0.42 : tone);
        h = inSeam ? 0.12 : 0.56 + 0.24 * fbm + 0.14 * micro - pit;
        ao = inSeam ? 0.38 : 0.78 + 0.22 * _clamp01(edge / 0.06) - pit * 0.35;
        rough = _clamp01(inSeam ? 0.94 : baseRough + (0.5 - fbm) * 0.22 + pit * 0.18);
        metal = inSeam ? 0.02 : baseMetal;
      } else if (preset === "asphalt") {
        const agg = 0.5 * worl + 0.5 * micro;
        const wetPatch = _clamp01((fbm - 0.60) * 3.8);
        const shade = (0.78 + 0.34 * agg) * (1 - wetPatch * 0.22);
        r = baseRGB[0] * shade;
        g = baseRGB[1] * shade;
        b = baseRGB[2] * shade;
        h = 0.32 + 0.42 * agg + 0.20 * fbm;
        ao = 0.68 + 0.32 * agg;
        const aspBase = opts.roughness ?? 0.86;
        rough = Math.max(0.36, Math.min(0.98, aspBase - wetPatch * 0.42 + (0.5 - micro) * 0.16));
        metal = _clamp01(baseMetal + wetPatch * 0.14);
      } else if (preset === "lawn") {
        const blade = tileableFBM(u, v, 32, 2, seed + 77);
        const patch = fbm;
        const shade = 0.74 + 0.36 * patch + 0.18 * (blade - 0.5);
        r = baseRGB[0] * shade * (0.94 + 0.12 * worl);
        g = baseRGB[1] * shade;
        b = baseRGB[2] * shade * 0.88;
        h = 0.25 + 0.45 * blade + 0.30 * patch;
        ao = 0.58 + 0.42 * blade;
        rough = _clamp01(0.84 + 0.14 * (1 - blade));
        metal = 0.0;
      } else if (preset === "brushedMetal") {
        const streak = tileableFBM(u * 0.125, v, 8, 3, seed + 29);
        const line = 0.5 + 0.5 * Math.sin((v * 80 + fbm * 1.5) * Math.PI * 2);
        const shade = 0.86 + 0.16 * streak + 0.08 * (line - 0.5);
        r = baseRGB[0] * shade;
        g = baseRGB[1] * shade;
        b = baseRGB[2] * shade;
        h = 0.42 + 0.38 * streak + 0.20 * line;
        ao = 0.84 + 0.16 * streak;
        rough = _clamp01(baseRough + (0.5 - streak) * 0.18 + (0.5 - line) * 0.08);
        metal = _clamp01(baseMetal - (1 - fbm) * 0.06);
      } else if (preset === "fabric") {
        const wx = 0.5 + 0.5 * Math.sin(u * 28 * Math.PI * 2);
        const wy = 0.5 + 0.5 * Math.sin(v * 28 * Math.PI * 2);
        const weave = (wx + wy) * 0.5;
        const shade = 0.84 + 0.18 * weave + 0.10 * (fbm - 0.5);
        r = baseRGB[0] * shade;
        g = baseRGB[1] * shade;
        b = baseRGB[2] * shade;
        h = 0.35 + 0.50 * weave + 0.15 * micro;
        ao = 0.68 + 0.32 * weave;
        rough = _clamp01(0.84 + 0.14 * (1 - weave));
        metal = 0.0;
      } else {
        // Default pbr noise surface (stone / plaster)
        const shade = 0.86 + 0.22 * (fbm * 0.7 + micro * 0.3);
        r = baseRGB[0] * shade;
        g = baseRGB[1] * shade;
        b = baseRGB[2] * shade;
        h = 0.5 * fbm + 0.5 * micro;
        ao = 0.78 + 0.22 * fbm;
        rough = _clamp01(baseRough + (0.5 - fbm) * 0.20);
        metal = baseMetal;
      }

      heights[idx] = h;
      albedoData[p4]     = Math.max(0, Math.min(255, Math.round(r)));
      albedoData[p4 + 1] = Math.max(0, Math.min(255, Math.round(g)));
      albedoData[p4 + 2] = Math.max(0, Math.min(255, Math.round(b)));
      albedoData[p4 + 3] = 255;

      const aoB = Math.round(_clamp01(ao) * 255);
      const rB = Math.round(_clamp01(rough) * 255);
      const mB = Math.round(_clamp01(metal) * 255);
      ormData[p4] = aoB; ormData[p4 + 1] = rB; ormData[p4 + 2] = mB; ormData[p4 + 3] = 255;
      aoData[p4] = aoB; aoData[p4 + 1] = aoB; aoData[p4 + 2] = aoB; aoData[p4 + 3] = 255;
      roughData[p4] = rB; roughData[p4 + 1] = rB; roughData[p4 + 2] = rB; roughData[p4 + 3] = 255;
      metalData[p4] = mB; metalData[p4 + 1] = mB; metalData[p4 + 2] = mB; metalData[p4 + 3] = 255;
    }
  }

  const pack = {
    size,
    albedo: _dataToCanvas(albedoData, size, size),
    normal: heightToNormalCanvas(heights, size, size, normalStrength),
    orm: _dataToCanvas(ormData, size, size),
    ao: _dataToCanvas(aoData, size, size),
    roughness: _dataToCanvas(roughData, size, size),
    metallic: _dataToCanvas(metalData, size, size),
    heights,
    ormData,
  };
  _cache.set(key, pack);
  return pack;
}

// ── Babylon.js 9 Helpers ─────────────────────────────────────────────────────

/** Returns the live Babylon.js engine version label (e.g. "Babylon.js 9.40.0"). */
export function getBabylonVersionLabel(B = (typeof window !== "undefined" ? window.BABYLON : null)) {
  const v = B?.Engine?.Version;
  if (!v) return "Three.js r188";
  return /three\.js/i.test(v) ? v : `Babylon.js ${v}`;
}

/** Modern Babylon.js 9 LoadAssetContainerAsync wrapper (avoids deprecated SceneLoader statics). */
export function bvLoadAssetContainerAsync(B, rootUrl, filename, scene, opts = {}) {
  if (typeof B?.LoadAssetContainerAsync === "function") {
    return B.LoadAssetContainerAsync(filename, scene, { rootUrl, ...opts });
  }
  return B.SceneLoader.LoadAssetContainerAsync(rootUrl, filename, scene, opts.onProgress);
}

/** Modern Babylon.js 9 ImportMeshAsync wrapper (avoids deprecated SceneLoader statics). */
export function bvImportMeshAsync(B, meshNames, rootUrl, filename, scene, opts = {}) {
  if (typeof B?.ImportMeshAsync === "function") {
    const cleanOpts = { rootUrl, ...opts };
    if (meshNames) cleanOpts.meshNames = meshNames;
    return B.ImportMeshAsync(filename, scene, cleanOpts);
  }
  return B.SceneLoader.ImportMeshAsync(meshNames, rootUrl, filename, scene, opts.onProgress);
}

function _canvasToBabylonTex(B, scene, name, canvas, uScale, vScale, aniso = 8, linear = false) {
  const tex = new B.DynamicTexture(name, canvas, scene, true);
  tex.uScale = uScale;
  tex.vScale = vScale;
  tex.wrapU = B.Texture.WRAP_ADDRESSMODE;
  tex.wrapV = B.Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = aniso;
  if (linear) tex.gammaSpace = false;
  tex.update(false);
  return tex;
}

/** Binds full Albedo + Tangent-Space Normal + Packed glTF ORM (R=AO, G=Roughness, B=Metallic). */
export function applyBabylonPBR(scene, mat, pack, opts = {}) {
  const B = window.BABYLON;
  if (!B || !mat) return mat;
  const uScale = opts.uScale ?? 1;
  const vScale = opts.vScale ?? 1;
  const name = mat.name || "pbr";
  const aniso = opts.aniso ?? 8;

  if (!opts.keepAlbedo) {
    mat.albedoTexture = _canvasToBabylonTex(B, scene, `${name}_alb`, pack.albedo, uScale, vScale, aniso, false);
    if (opts.clearAlbedoColor !== false) mat.albedoColor = B.Color3.White();
  }
  mat.bumpTexture = _canvasToBabylonTex(B, scene, `${name}_nrm`, pack.normal, uScale, vScale, aniso, true);
  mat.bumpTexture.level = opts.normalLevel ?? 0.92;
  // OpenGL tangent-space normal maps (+Y up)
  mat.invertNormalMapX = false;
  mat.invertNormalMapY = false;

  const ormTex = _canvasToBabylonTex(B, scene, `${name}_orm`, pack.orm, uScale, vScale, aniso, true);
  mat.metallicTexture = ormTex;
  mat.useRoughnessFromMetallicTextureAlpha = false;
  mat.useRoughnessFromMetallicTextureGreen = true;
  mat.useMetallnessFromMetallicTextureBlue = true;
  mat.useAmbientOcclusionFromMetallicTextureRed = true;
  mat.ambientTextureStrength = opts.aoStrength ?? 0.95;
  // IMPORTANT: ORM green/blue MULTIPLY scalar roughness/metallic!
  mat.roughness = 1.0;
  mat.metallic = 1.0;
  return mat;
}

/** Upgrades a Babylon.js PBRMaterial (or Three.js r188 adapter material) with view-dependent grazing-angle Fresnel rim lighting. */
export function attachFresnelRim(mat, colorHex = "#FFD400", power = 3.0, intensity = 0.45) {
  const B = window.BABYLON;
  if (!B || !mat) return null;
  if (B.__isThreeR188 && B.THREE && mat._mat) {
    attachThreeFresnelRim(B.THREE, mat._mat, colorHex, power, intensity);
    mat._bvFresnelPlugin = mat._mat._bvRimUniforms || true;
    return mat._bvFresnelPlugin;
  }
  if (!B.MaterialPluginBase) return null;
  if (mat._bvFresnelPlugin) {
    mat._bvFresnelPlugin._col = B.Color3.FromHexString(colorHex);
    mat._bvFresnelPlugin._power = power;
    mat._bvFresnelPlugin._intensity = intensity;
    return mat._bvFresnelPlugin;
  }
  try {
    const wasFrozen = mat.isFrozen;
    if (wasFrozen) mat.unfreeze();

    class BvFresnelRimPlugin extends B.MaterialPluginBase {
      constructor(material) {
        super(material, "BvFresnelRim", 200, { BV_FRESNEL_RIM: false });
        this._col = B.Color3.FromHexString(colorHex);
        this._power = power;
        this._intensity = intensity;
        this._enable(true);
      }
      prepareDefines(defines) {
        defines.BV_FRESNEL_RIM = true;
      }
      getClassName() {
        return "BvFresnelRimPlugin";
      }
      getUniforms() {
        return {
          ubo: [
            { name: "uBvRimColor", size: 3, type: "vec3" },
            { name: "uBvRimParams", size: 2, type: "vec2" },
          ],
          fragment: `
            #ifdef BV_FRESNEL_RIM
              uniform vec3 uBvRimColor;
              uniform vec2 uBvRimParams;
            #endif
          `,
        };
      }
      bindForSubMesh(uniformBuffer) {
        if (!this._isEnabled) return;
        uniformBuffer.updateColor3("uBvRimColor", this._col);
        uniformBuffer.updateFloat2("uBvRimParams", this._power, this._intensity);
      }
      getCustomCode(shaderType) {
        if (shaderType === "fragment") {
          return {
            CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
              #ifdef BV_FRESNEL_RIM
                {
                  float bvNdotV = clamp(dot(normalize(normalW), normalize(viewDirectionW)), 0.0, 1.0);
                  float bvRim = pow(1.0 - bvNdotV, uBvRimParams.x) * uBvRimParams.y;
                  finalColor.rgb += uBvRimColor * bvRim;
                }
              #endif
            `,
          };
        }
        return null;
      }
    }

    const plugin = new BvFresnelRimPlugin(mat);
    mat._bvFresnelPlugin = plugin;
    if (mat.markDirty) mat.markDirty(true);
    return plugin;
  } catch (err) {
    console.warn("[pbrSynth] FresnelRim plugin skipped:", err);
    return null;
  }
}

/** Enables physically plausible backlit Subsurface Scattering translucency on Babylon PBR leaves/suits/diffusers. */
export function enableSubsurfaceScattering(mat, tintHex = "#7DD36B", intensity = 0.55, opts = {}) {
  const B = window.BABYLON;
  if (!B || !mat?.subSurface) return mat;
  try {
    if (mat.isFrozen) mat.unfreeze();
    mat.subSurface.isTranslucencyEnabled = true;
    mat.subSurface.translucencyIntensity = intensity;
    mat.subSurface.tintColor = B.Color3.FromHexString(tintHex);
    mat.subSurface.minimumThickness = opts.minThickness ?? 0.25;
    mat.subSurface.maximumThickness = opts.maxThickness ?? 1.15;
    if (mat.subSurface.diffusionDistance) {
      const c = B.Color3.FromHexString(tintHex);
      mat.subSurface.diffusionDistance.set(c.r * 0.9, c.g * 1.1, c.b * 0.7);
    }
    if (opts.scattering) {
      mat.subSurface.isScatteringEnabled = true;
    }
    if (B.__isThreeR188) {
      mat.markDirty?.();
      mat._sync?.();
    }
  } catch (err) {
    console.warn("[pbrSynth] SSS skipped:", err);
  }
  return mat;
}

/** Creates a non-recursive half-resolution Planar Reflection MirrorTexture (soft glossy marble or pool water). */
export function createPlanarMirror(scene, targetMat, opts = {}) {
  const B = window.BABYLON;
  if (!B || !B.MirrorTexture || !targetMat) return null;
  try {
    const res = opts.resolution ?? 256;
    const planeY = opts.planeY ?? 0.0;
    const mirror = new B.MirrorTexture(opts.name || "bvPlanarMirror", res, scene, true);
    mirror.mirrorPlane = new B.Plane(0, -1, 0, planeY);
    mirror.coordinatesMode = B.Texture.PLANAR_MODE;
    mirror.level = opts.level ?? 0.42;
    mirror.adaptiveBlurKernel = opts.blurKernel ?? 12;
    // Start paused (0) so inactive floors & main menu never pay redundant scene passes!
    mirror.refreshRate = opts.refreshRate ?? 0;
    if (opts.renderList) {
      mirror.renderList = opts.renderList;
    }
    targetMat._isBvMirror = true;
    targetMat.reflectionTexture = mirror;
    return mirror;
  } catch (err) {
    console.warn("[pbrSynth] MirrorTexture skipped:", err);
    return null;
  }
}

/** Safe half-resolution WebGL2 SSAO2RenderingPipeline wrapper (geometry-buffer isolated, skips software WebGL). */
export function createHalfResSSAO(scene, camera, opts = {}) {
  const B = window.BABYLON;
  if (!B || !B.SSAO2RenderingPipeline) return null;
  try {
    const eng = scene.getEngine && scene.getEngine();
    if (!eng || eng.webGLVersion < 2) return null;
    const rw = eng.getRenderWidth ? eng.getRenderWidth() : 0;
    const rh = eng.getRenderHeight ? eng.getRenderHeight() : 0;
    if (rw < 64 || rh < 64) return null;
    // Skip heavy SSAO2 on software WebGL renderers (SwiftShader/llvmpipe) to prevent blackouts / 2 FPS stalls
    const gl = eng._gl;
    if (gl) {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) {
        const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
        if (/swiftshader|llvmpipe|software|basic render/i.test(renderer)) {
          console.info("[pbrSynth] Skipping SSAO2 on software renderer:", renderer);
          return null;
        }
      }
    }
    // Use forceGeometryBuffer=true so SSAO2 never collides with DefaultRenderingPipeline PrePass state
    const ssao = new B.SSAO2RenderingPipeline("bvSSAO2", scene, {
      ssaoRatio: opts.ssaoRatio ?? 0.5,
      blurRatio: opts.blurRatio ?? 0.5,
    }, [camera], true);
    ssao.radius = opts.radius ?? 1.35;
    ssao.totalStrength = opts.strength ?? 0.62;
    ssao.base = opts.base ?? 0.16;
    ssao.samples = opts.samples ?? 8;
    ssao.maxZ = opts.maxZ ?? 65;
    ssao.expensiveBlur = false;
    return ssao;
  } catch (err) {
    console.warn("[pbrSynth] SSAO2 skipped:", err);
    return null;
  }
}

// ── Three.js r168 Helpers ────────────────────────────────────────────────────

/** Applies Albedo + Tangent-Space Normal + linear Roughness/Metallic/AO maps to a Three.js MeshStandardMaterial. */
export function applyThreePBR(THREE, mat, pack, rx = 1, ry = 1, opts = {}) {
  if (!THREE || !mat || !pack) return mat;
  const mk = (canvas, srgb = false, aniso = 4) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = aniso;
    tex.channel = 0;
    return tex;
  };
  if (!opts.keepAlbedo) {
    mat.map = mk(pack.albedo, true, 4);
    mat.color = new THREE.Color(opts.tintHex || 0xffffff);
  }
  mat.normalMap = mk(pack.normal, false, 4);
  const ns = opts.normalScale ?? 0.85;
  mat.normalScale = new THREE.Vector2(ns, ns);
  mat.roughnessMap = mk(pack.roughness, false, 2);
  mat.metalnessMap = mk(pack.metallic, false, 2);
  mat.aoMap = mk(pack.ao, false, 2);
  mat.aoMapIntensity = opts.aoIntensity ?? 0.82;
  mat.roughness = 1.0;
  mat.metalness = 1.0;
  mat.needsUpdate = true;
  return mat;
}

/** Injects true view-space grazing Fresnel rim light into a Three.js MeshStandard/PhysicalMaterial. */
export function attachThreeFresnelRim(THREE, mat, colorHex = 0xffd400, power = 3.0, intensity = 0.55) {
  if (!THREE || !mat) return mat;
  if (mat._bvRimUniforms) {
    mat._bvRimUniforms.uBvRimColor.value.set(colorHex);
    mat._bvRimUniforms.uBvRimPower.value = power;
    mat._bvRimUniforms.uBvRimIntensity.value = intensity;
    return mat;
  }
  const uniforms = {
    uBvRimColor: { value: new THREE.Color(colorHex) },
    uBvRimPower: { value: power },
    uBvRimIntensity: { value: intensity },
  };
  mat._bvRimUniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBvRimColor = uniforms.uBvRimColor;
    shader.uniforms.uBvRimPower = uniforms.uBvRimPower;
    shader.uniforms.uBvRimIntensity = uniforms.uBvRimIntensity;
    // Inject linear HDR Fresnel rim BEFORE tone mapping & sRGB encode (never after dithering!)
    const rimChunk = `
        {
          vec3 bvV = normalize(vViewPosition);
          float bvNdotV = clamp(dot(normalize(normal), bvV), 0.0, 1.0);
          float bvRim = pow(1.0 - bvNdotV, uBvRimPower) * uBvRimIntensity;
          outgoingLight += uBvRimColor * bvRim;
        }
        #include <opaque_fragment>
        `;
    shader.fragmentShader =
      `uniform vec3 uBvRimColor;\nuniform float uBvRimPower;\nuniform float uBvRimIntensity;\n` +
      (shader.fragmentShader.includes("#include <opaque_fragment>")
        ? shader.fragmentShader.replace("#include <opaque_fragment>", rimChunk)
        : shader.fragmentShader.replace(
            "#include <dithering_fragment>",
            rimChunk.replace("#include <opaque_fragment>", "#include <dithering_fragment>").replace("outgoingLight", "gl_FragColor.rgb")
          ));
  };
  mat.customProgramCacheKey = () => "bvRimSharedV2";
  mat.needsUpdate = true;
  return mat;
}
