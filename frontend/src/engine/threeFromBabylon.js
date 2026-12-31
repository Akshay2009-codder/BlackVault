// BlackVault — Three.js r188 (0.188.0) Runtime Engine Adapter
// Executes all BlackVault Tower & Corporate Data Heist modules natively on Three.js r188
// with ZERO Babylon.js library loaded in the browser.
// Coordinate mapping: worldGroup.scale.set(1, 1, -1) maps LH coords isometrically to RH Three.js
// while Three.js automatically flips frontFace winding for negative determinant.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { FXAAPass } from "three/addons/postprocessing/FXAAPass.js";

const gltfLoader = new GLTFLoader();
const _gltfCache = new Map();
const DEG = 180 / Math.PI;
const _projTmp = new THREE.Vector3();
const _clearCol = new THREE.Color();
const _fogCol = new THREE.Color();
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _eA = new THREE.Euler(0, 0, 0, "YXZ");
const _absPosTmp = new THREE.Vector3();
const _boxTmp = new THREE.Box3();
const _raycaster = new THREE.Raycaster();
const _pickNdc = new THREE.Vector2();
const _pickTargets = [];
const _pickHit = { hit: false, pickedMesh: null, distance: 0 };
const _instM4 = new THREE.Matrix4();
const _instCol = new THREE.Color();
const _cLerpA = new THREE.Color();
const _cLerpB = new THREE.Color();
let _nextMatUid = 1;
let _activeMaxAniso = 8;
let _softParticleTex = null;

function _getSoftParticleTex() {
  if (_softParticleTex) return _softParticleTex;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  g.addColorStop(0.0, "rgba(255,255,255,1.0)");
  g.addColorStop(0.32, "rgba(255,255,255,0.68)");
  g.addColorStop(0.7, "rgba(255,255,255,0.16)");
  g.addColorStop(1.0, "rgba(255,255,255,0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  _softParticleTex = new THREE.CanvasTexture(c);
  _softParticleTex.colorSpace = THREE.SRGBColorSpace;
  return _softParticleTex;
}

function _copyRimProps(srcMat, dstMat) {
  if (!srcMat || !dstMat || !srcMat._bvRimUniforms) return;
  const u = srcMat._bvRimUniforms;
  const clonedUniforms = {
    uBvRimColor: { value: u.uBvRimColor.value.clone() },
    uBvRimPower: { value: u.uBvRimPower.value },
    uBvRimIntensity: { value: u.uBvRimIntensity.value },
  };
  dstMat._bvRimUniforms = clonedUniforms;
  dstMat.customProgramCacheKey = srcMat.customProgramCacheKey;
  dstMat.onBeforeCompile = (shader) => {
    shader.uniforms.uBvRimColor = clonedUniforms.uBvRimColor;
    shader.uniforms.uBvRimPower = clonedUniforms.uBvRimPower;
    shader.uniforms.uBvRimIntensity = clonedUniforms.uBvRimIntensity;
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
        : shader.fragmentShader);
  };
  dstMat.needsUpdate = true;
}

function _resolveEnvMap(texWrapper, scene) {
  if (!texWrapper) return null;
  if (texWrapper._tex?.isCubeTexture) {
    return scene?._engine?._convolveEnvCube?.(texWrapper) || texWrapper._tex;
  }
  return texWrapper._tex || null;
}

// ── Color3 / Color4 ──────────────────────────────────────────────────────────
class Color3 {
  constructor(r = 0, g = 0, b = 0) { this.r = r; this.g = g; this.b = b; }
  set(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
  copyFrom(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
  clone() { return new Color3(this.r, this.g, this.b); }
  scale(s) { return new Color3(this.r * s, this.g * s, this.b * s); }
  scaleToRef(s, ref) { ref.r = this.r * s; ref.g = this.g * s; ref.b = this.b * s; return ref; }
  add(c) { return new Color3(this.r + c.r, this.g + c.g, this.b + c.b); }
  toHexString() {
    const h = (v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, "0");
    return `#${h(this.r)}${h(this.g)}${h(this.b)}`;
  }
  toThree(out) { return out ? out.setRGB(this.r, this.g, this.b) : new THREE.Color().setRGB(this.r, this.g, this.b); }
  static FromHexString(hex) {
    const s = String(hex || "#ffffff").replace("#", "");
    const f = s.length === 3 ? s.split("").map((c) => c + c).join("") : s.slice(0, 6);
    const n = parseInt(f, 16) || 0;
    return new Color3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }
  static White() { return new Color3(1, 1, 1); }
  static Black() { return new Color3(0, 0, 0); }
  static Lerp(a, b, t) { return new Color3(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t); }
}

class Color4 {
  constructor(r = 0, g = 0, b = 0, a = 1) { this.r = r; this.g = g; this.b = b; this.a = a; }
  set(r, g, b, a = 1) { this.r = r; this.g = g; this.b = b; this.a = a; return this; }
  copyFrom(c) { this.r = c.r; this.g = c.g; this.b = c.b; this.a = c.a; return this; }
  clone() { return new Color4(this.r, this.g, this.b, this.a); }
  static FromHexString(hex) {
    const s = String(hex || "#ffffffff").replace("#", "");
    const n = parseInt(s.slice(0, 6), 16) || 0;
    const a = s.length >= 8 ? parseInt(s.slice(6, 8), 16) / 255 : 1;
    return new Color4(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a);
  }
}

// ── Vector3 / Quaternion / Matrix / Plane ────────────────────────────────────
class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setAll(v) { this.x = v; this.y = v; this.z = v; return this; }
  copyFrom(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  copyFromFloats(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { return new Vector3(this.x + v.x, this.y + v.y, this.z + v.z); }
  addInPlace(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  addToRef(v, r) { r.x = this.x + v.x; r.y = this.y + v.y; r.z = this.z + v.z; return r; }
  subtract(v) { return new Vector3(this.x - v.x, this.y - v.y, this.z - v.z); }
  subtractToRef(v, r) { r.x = this.x - v.x; r.y = this.y - v.y; r.z = this.z - v.z; return r; }
  scale(s) { return new Vector3(this.x * s, this.y * s, this.z * s); }
  scaleInPlace(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  scaleToRef(s, r) { r.x = this.x * s; r.y = this.y * s; r.z = this.z * s; return r; }
  length() { return Math.hypot(this.x, this.y, this.z); }
  lengthSquared() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  normalize() { const l = this.length() || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
  asArray() { return [this.x, this.y, this.z]; }
  static Zero() { return new Vector3(0, 0, 0); }
  static Up() { return new Vector3(0, 1, 0); }
  static Forward() { return new Vector3(0, 0, 1); }
  static Distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }
  static DistanceSquared(a, b) { const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; return dx * dx + dy * dy + dz * dz; }
  static Dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  static Cross(a, b) {
    return new Vector3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  }
  static Lerp(a, b, t) { return new Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); }
  static LerpToRef(a, b, t, r) {
    r.x = a.x + (b.x - a.x) * t;
    r.y = a.y + (b.y - a.y) * t;
    r.z = a.z + (b.z - a.z) * t;
    return r;
  }
  static ProjectToRef(vec, _world, transform, viewport, result) {
    if (!transform?._vp) { result.set(0, 0, 0); return result; }
    _projTmp.set(vec.x, vec.y, -vec.z).applyMatrix4(transform._vp);
    const w = viewport.width || 1, h = viewport.height || 1;
    result.x = (_projTmp.x * 0.5 + 0.5) * w + (viewport.x || 0);
    result.y = (-_projTmp.y * 0.5 + 0.5) * h + (viewport.y || 0);
    result.z = _projTmp.z * 0.5 + 0.5;
    return result;
  }
}

class Quaternion {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  copyFrom(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }
  clone() { return new Quaternion(this.x, this.y, this.z, this.w); }
  multiply(q) {
    _qA.set(this.x, this.y, this.z, this.w);
    _qB.set(q.x, q.y, q.z, q.w);
    _qA.multiply(_qB);
    return new Quaternion(_qA.x, _qA.y, _qA.z, _qA.w);
  }
  multiplyInPlace(q) {
    _qA.set(this.x, this.y, this.z, this.w);
    _qB.set(q.x, q.y, q.z, q.w);
    _qA.multiply(_qB);
    return this.set(_qA.x, _qA.y, _qA.z, _qA.w);
  }
  static Identity() { return new Quaternion(0, 0, 0, 1); }
  static RotationAxis(axis, angle) {
    _vA.set(axis.x, axis.y, axis.z).normalize();
    _qA.setFromAxisAngle(_vA, angle);
    return new Quaternion(_qA.x, _qA.y, _qA.z, _qA.w);
  }
  static RotationYawPitchRoll(yaw, pitch, roll) {
    _eA.set(pitch, yaw, roll, "YXZ");
    _qA.setFromEuler(_eA);
    return new Quaternion(_qA.x, _qA.y, _qA.z, _qA.w);
  }
}

class Matrix {
  constructor(m4) {
    this._m4 = m4 || new THREE.Matrix4();
    this.m = this._m4.elements;
  }
  copyToArray(arr, offset = 0) {
    const e = this._m4.elements;
    for (let i = 0; i < 16; i++) arr[offset + i] = e[i];
    return arr;
  }
  static Identity() { return new Matrix(new THREE.Matrix4()); }
  static Compose(scale, rot, trans) {
    _vA.set(trans.x, trans.y, trans.z);
    _qA.set(rot.x, rot.y, rot.z, rot.w);
    _vB.set(scale.x, scale.y, scale.z);
    const m4 = new THREE.Matrix4().compose(_vA, _qA, _vB);
    return new Matrix(m4);
  }
}

class Plane {
  constructor(a = 0, b = 1, c = 0, d = 0) { this.normal = new Vector3(a, b, c); this.d = d; }
}

// ── Constants / Enums ────────────────────────────────────────────────────────
const Constants = {
  ALPHA_DISABLE: 0,
  ALPHA_ADD: 1,
  ALPHA_COMBINE: 2,
  TEXTUREFORMAT_RGBA: 5,
  TEXTURETYPE_UNSIGNED_BYTE: 0,
  TEXTURETYPE_FLOAT: 1,
};

const TextureConsts = {
  BILINEAR_SAMPLINGMODE: 2,
  TRILINEAR_SAMPLINGMODE: 3,
  NEAREST_SAMPLINGMODE: 1,
  CUBIC_MODE: 3,
  PLANAR_MODE: 4,
  WRAP_ADDRESSMODE: 1,
  CLAMP_ADDRESSMODE: 0,
  MIRROR_ADDRESSMODE: 2,
};

const VertexBuffer = {
  PositionKind: "position",
  NormalKind: "normal",
  UVKind: "uv",
};

const Effect = { ShadersStore: {} };

// ── Textures ─────────────────────────────────────────────────────────────────
class BaseTex {
  constructor(threeTex, name = "") {
    this._tex = threeTex;
    this.name = name;
    this._uScale = 1;
    this._vScale = 1;
    this._uOffset = 0;
    this._vOffset = 0;
    this._wrapU = TextureConsts.WRAP_ADDRESSMODE;
    this._wrapV = TextureConsts.WRAP_ADDRESSMODE;
    this.level = 1.0;
    this.hasAlpha = false;
    this.gammaSpace = true;
    this.coordinatesMode = 0;
    this.anisotropicFilteringLevel = 4;
  }
  get uScale() { return this._uScale; }
  set uScale(v) { this._uScale = v; if (this._tex?.repeat) this._tex.repeat.x = v; }
  get vScale() { return this._vScale; }
  set vScale(v) { this._vScale = v; if (this._tex?.repeat) this._tex.repeat.y = v; }
  get uOffset() { return this._uOffset; }
  set uOffset(v) { this._uOffset = v; if (this._tex?.offset) this._tex.offset.x = v; }
  get vOffset() { return this._vOffset; }
  set vOffset(v) { this._vOffset = v; if (this._tex?.offset) this._tex.offset.y = v; }
  get wrapU() { return this._wrapU; }
  set wrapU(v) {
    this._wrapU = v;
    if (this._tex) {
      this._tex.wrapS = v === TextureConsts.CLAMP_ADDRESSMODE ? THREE.ClampToEdgeWrapping
        : v === TextureConsts.MIRROR_ADDRESSMODE ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
      this._tex.needsUpdate = true;
    }
  }
  get wrapV() { return this._wrapV; }
  set wrapV(v) {
    this._wrapV = v;
    if (this._tex) {
      this._tex.wrapT = v === TextureConsts.CLAMP_ADDRESSMODE ? THREE.ClampToEdgeWrapping
        : v === TextureConsts.MIRROR_ADDRESSMODE ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
      this._tex.needsUpdate = true;
    }
  }
  get flipY() { return this._tex?.flipY ?? true; }
  set flipY(v) { if (this._tex) { this._tex.flipY = !!v; this._tex.needsUpdate = true; } }
  getSize() {
    const img = this._tex?.image;
    return { width: img?.width || 0, height: img?.height || 0 };
  }
  async readPixels() {
    const img = this._tex?.image;
    if (!img) return null;
    try {
      const w = img.width || img.videoWidth || 256;
      const h = img.height || img.videoHeight || 256;
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h).data;
    } catch {
      return null;
    }
  }
  dispose() { this._tex?.dispose?.(); }
}

class DynamicTexture extends BaseTex {
  constructor(name, options, _scene, generateMipMaps = true) {
    let canvas;
    if (options && typeof options.getContext === "function") {
      canvas = options;
    } else {
      canvas = document.createElement("canvas");
      canvas.width = options?.width || (typeof options === "number" ? options : 256);
      canvas.height = options?.height || (typeof options === "number" ? options : 256);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = generateMipMaps !== false;
    tex.anisotropy = 4;
    super(tex, name);
    this._canvas = canvas;
    this._ctx = canvas.getContext("2d");
  }
  getContext() { return this._ctx; }
  get flipY() { return this._tex?.flipY ?? true; }
  set flipY(v) { if (this._tex) { this._tex.flipY = !!v; this._tex.needsUpdate = true; } }
  getSize() { return { width: this._canvas.width, height: this._canvas.height }; }
  update() {
    this._tex.colorSpace = this.gammaSpace === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    this._tex.anisotropy = Math.min(_activeMaxAniso, Math.max(1, this.anisotropicFilteringLevel || 4));
    this._tex.needsUpdate = true;
  }
}

class RawCubeTexture extends BaseTex {
  constructor(_scene, faces, size, _fmt, type) {
    const isFloat = type === Constants.TEXTURETYPE_FLOAT;
    const faceList = (faces || []).slice(0, 6);
    let cube;
    let isHDR = false;
    if (isFloat && faceList.length === 6 && THREE.DataUtils?.toHalfFloat) {
      try {
        const dataTexes = faceList.map((src) => {
          const count = size * size * 4;
          const hf = new Uint16Array(count);
          for (let i = 0; i < count; i++) {
            const v = src[i] || 0;
            hf[i] = THREE.DataUtils.toHalfFloat(i % 4 === 3 ? 1.0 : Math.max(0.0, Math.min(16.0, v)));
          }
          const dt = new THREE.DataTexture(hf, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
          dt.needsUpdate = true;
          return dt;
        });
        cube = new THREE.CubeTexture(dataTexes);
        cube.format = THREE.RGBAFormat;
        cube.type = THREE.HalfFloatType;
        cube.colorSpace = THREE.LinearSRGBColorSpace;
        cube.minFilter = THREE.LinearFilter;
        cube.magFilter = THREE.LinearFilter;
        cube.generateMipmaps = false;
        cube.flipY = false;
        cube.needsUpdate = true;
        isHDR = true;
      } catch {
        cube = null;
      }
    }
    if (!cube) {
      const texArr = faceList.map((data) => {
        const c = document.createElement("canvas");
        c.width = size; c.height = size;
        const ctx = c.getContext("2d");
        const img = ctx.createImageData(size, size);
        const dst = img.data;
        for (let i = 0; i < size * size * 4; i++) {
          dst[i] = isFloat ? Math.max(0, Math.min(255, Math.round((data[i] || 0) * 255))) : (data[i] || 0);
        }
        ctx.putImageData(img, 0, 0);
        return c;
      });
      cube = new THREE.CubeTexture(texArr);
      cube.colorSpace = THREE.SRGBColorSpace;
      cube.minFilter = THREE.LinearFilter;
      cube.magFilter = THREE.LinearFilter;
      cube.generateMipmaps = false;
      cube.needsUpdate = true;
    }
    super(cube, "rawCube");
    this._isHDR = isHDR;
    this._pmremRT = null;
    this._envTex = null;
  }
  dispose() {
    this._pmremRT?.dispose?.();
    this._pmremRT = null;
    this._envTex = null;
    if (this._tex?.image) {
      for (let i = 0; i < this._tex.image.length; i++) {
        this._tex.image[i]?.dispose?.();
      }
    }
    super.dispose();
  }
}

class MirrorTexture extends BaseTex {
  constructor(name) {
    super(null, name);
    this.mirrorPlane = new Plane(0, -1, 0, 0);
    this.renderList = [];
    this.refreshRate = 0;
  }
}

// ── Materials ────────────────────────────────────────────────────────────────
const _tmpC = new THREE.Color();

function applyColorToThree(c3, target, isLinear = false) {
  if (!c3 || !target) return;
  if (isLinear) target.setRGB(c3.r, c3.g, c3.b);
  else target.setRGB(c3.r, c3.g, c3.b, THREE.SRGBColorSpace);
}

class BaseMaterial {
  constructor(name, scene, threeMat) {
    this.name = name || "mat";
    this.uniqueId = _nextMatUid++;
    this._scene = scene;
    this._mat = threeMat;
    this.isFrozen = false;
    this._backFaceCulling = true;
    this._alpha = 1.0;
    this._alphaMode = Constants.ALPHA_COMBINE;
    this._disableLighting = false;
    this._unlit = false;
    this._disableDepthWrite = false;
    this._zOffset = 0;
    this._needsSync = true;
    this.maxSimultaneousLights = 4;
    this.subSurface = {
      isTranslucencyEnabled: false,
      translucencyIntensity: 0,
      tintColor: Color3.White(),
      minimumThickness: 0,
      maximumThickness: 1,
      diffusionDistance: new Vector3(1, 1, 1),
      isScatteringEnabled: false,
    };
    scene?._materials?.push(this);
  }
  get alpha() { return this._alpha; }
  set alpha(v) { this._alpha = v; this._needsSync = true; }
  get backFaceCulling() { return this._backFaceCulling; }
  set backFaceCulling(v) { this._backFaceCulling = !!v; this._mat.side = v ? THREE.FrontSide : THREE.DoubleSide; }
  get disableDepthWrite() { return this._disableDepthWrite; }
  set disableDepthWrite(v) { this._disableDepthWrite = !!v; this._mat.depthWrite = !this._disableDepthWrite; }
  get zOffset() { return this._zOffset; }
  set zOffset(v) {
    this._zOffset = v || 0;
    this._mat.polygonOffset = this._zOffset !== 0;
    this._mat.polygonOffsetFactor = this._zOffset;
    this._mat.polygonOffsetUnits = this._zOffset;
  }
  get alphaMode() { return this._alphaMode; }
  set alphaMode(v) {
    this._alphaMode = v;
    this._mat.blending = v === Constants.ALPHA_ADD ? THREE.AdditiveBlending : THREE.NormalBlending;
    this._mat.needsUpdate = true;
  }
  get disableLighting() { return this._disableLighting; }
  set disableLighting(v) { this._disableLighting = !!v; this._needsSync = true; }
  get unlit() { return this._unlit; }
  set unlit(v) { this._unlit = !!v; this._needsSync = true; }
  freeze() { this._sync(); this.isFrozen = true; }
  unfreeze() { this.isFrozen = false; this._needsSync = true; }
  markDirty() { this._needsSync = true; }
  clone(newName) {
    const c = new BaseMaterial(newName || `${this.name}_c`, this._scene, this._mat.clone());
    _copyRimProps(this._mat, c._mat);
    c._alpha = this._alpha;
    c._backFaceCulling = this._backFaceCulling;
    c._disableDepthWrite = this._disableDepthWrite;
    c.zOffset = this._zOffset;
    c.subSurface = { ...this.subSurface, tintColor: this.subSurface.tintColor?.clone?.() || Color3.White(), diffusionDistance: this.subSurface.diffusionDistance?.clone?.() || new Vector3(1, 1, 1) };
    return c;
  }
  getClassName() { return "Material"; }
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._mat?.dispose?.();
    const list = this._scene?._materials;
    if (list) {
      const idx = list.indexOf(this);
      if (idx >= 0) list.splice(idx, 1);
    }
  }
  _sync() {}
}

class StandardMaterial extends BaseMaterial {
  constructor(name, scene) {
    super(name, scene, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.08 }));
    this.diffuseColor = new Color3(1, 1, 1);
    this.emissiveColor = new Color3(0, 0, 0);
    this.specularColor = new Color3(0.2, 0.2, 0.2);
    this.ambientColor = new Color3(0, 0, 0);
    this.diffuseTexture = null;
    this.emissiveTexture = null;
    this.opacityTexture = null;
    this.bumpTexture = null;
    this.reflectionTexture = null;
    this.specularPower = 32;
    this.useAlphaFromDiffuseTexture = false;
    this._sKey = null;
  }
  clone(newName) {
    const c = new StandardMaterial(newName || `${this.name}_c`, this._scene);
    c.diffuseColor.copyFrom(this.diffuseColor);
    c.emissiveColor.copyFrom(this.emissiveColor);
    c.specularColor.copyFrom(this.specularColor);
    c.ambientColor.copyFrom(this.ambientColor);
    c.diffuseTexture = this.diffuseTexture;
    c.emissiveTexture = this.emissiveTexture;
    c.opacityTexture = this.opacityTexture;
    c.bumpTexture = this.bumpTexture;
    c.reflectionTexture = this.reflectionTexture;
    c.alpha = this._alpha;
    c.alphaMode = this._alphaMode;
    c.backFaceCulling = this._backFaceCulling;
    c.disableLighting = this._disableLighting;
    c.disableDepthWrite = this._disableDepthWrite;
    c.zOffset = this._zOffset;
    c.specularPower = this.specularPower;
    _copyRimProps(this._mat, c._mat);
    return c;
  }
  getClassName() { return "StandardMaterial"; }
  _sync() {
    const isUnlit = this._disableLighting || this._unlit;
    const rawDiffTex = this.diffuseTexture?._tex || null;
    const opIsSeparate = this.opacityTexture && this.opacityTexture !== this.diffuseTexture;
    const opHasRGBA = !!(opIsSeparate && this.opacityTexture.hasAlpha);
    // If no diffuseTexture was set and opacityTexture carries RGBA, use it directly as map!
    const diffTex = rawDiffTex || (opHasRGBA ? this.opacityTexture._tex : null);
    const emTex = this.emissiveTexture?._tex || (isUnlit ? diffTex : null);
    const opTex = (opIsSeparate && !opHasRGBA) ? this.opacityTexture._tex : null;
    const nTex = this.bumpTexture?._tex || null;
    const envTex = _resolveEnvMap(this.reflectionTexture, this._scene);
    const diffHasAlpha = !!(this.diffuseTexture?.hasAlpha || (!rawDiffTex && opHasRGBA));
    const specLuma = (this.specularColor.r + this.specularColor.g + this.specularColor.b) / 3;
    const k = this._sKey;
    if (!this._needsSync && k
      && k.dr === this.diffuseColor.r && k.dg === this.diffuseColor.g && k.db === this.diffuseColor.b
      && k.er === this.emissiveColor.r && k.eg === this.emissiveColor.g && k.eb === this.emissiveColor.b
      && k.a === this._alpha && k.am === this._alphaMode && k.u === isUnlit
      && k.sp === this.specularPower && k.sl === specLuma && k.dw === this._disableDepthWrite
      && k.ua === this.useAlphaFromDiffuseTexture && k.da === diffHasAlpha
      && k.dt === diffTex && k.et === emTex && k.ot === opTex && k.nt === nTex && k.ev === envTex) {
      return;
    }
    const m = this._mat;
    if (isUnlit) {
      m.color.setRGB(0, 0, 0);
      m.emissive.setRGB(
        Math.max(this.emissiveColor.r, this.diffuseColor.r * 0.9),
        Math.max(this.emissiveColor.g, this.diffuseColor.g * 0.9),
        Math.max(this.emissiveColor.b, this.diffuseColor.b * 0.9),
        THREE.SRGBColorSpace
      );
      m.emissiveIntensity = 1.0;
      m.roughness = 1.0;
      m.metalness = 0.0;
    } else {
      applyColorToThree(this.diffuseColor, m.color);
      applyColorToThree(this.emissiveColor, m.emissive);
      m.emissiveIntensity = 1.0;
      const specBoost = Math.max(0, Math.min(1, specLuma));
      m.roughness = Math.max(0.12, Math.min(0.96, 1.0 - Math.min(1, (this.specularPower || 32) / 160) * (0.4 + specBoost * 0.6)));
    }
    if (m.map !== diffTex) { m.map = diffTex; m.needsUpdate = true; }
    if (m.emissiveMap !== emTex) { m.emissiveMap = emTex; m.needsUpdate = true; }
    if (m.alphaMap !== opTex) { m.alphaMap = opTex; m.needsUpdate = true; }
    if (m.normalMap !== nTex) { m.normalMap = nTex; m.needsUpdate = true; }
    if (m.envMap !== envTex) { m.envMap = envTex; m.needsUpdate = true; }
    const transparent = this._alpha < 0.995 || !!this.opacityTexture || this._alphaMode === Constants.ALPHA_ADD || this.useAlphaFromDiffuseTexture || diffHasAlpha;
    if (m.transparent !== transparent) { m.transparent = transparent; m.needsUpdate = true; }
    m.opacity = this._alpha;
    m.depthWrite = this._disableDepthWrite ? false : (!transparent || this._alpha > 0.85);
    this._needsSync = false;
    if (!k) {
      this._sKey = {
        dr: this.diffuseColor.r, dg: this.diffuseColor.g, db: this.diffuseColor.b,
        er: this.emissiveColor.r, eg: this.emissiveColor.g, eb: this.emissiveColor.b,
        a: this._alpha, am: this._alphaMode, u: isUnlit, sp: this.specularPower, sl: specLuma,
        dw: this._disableDepthWrite, ua: this.useAlphaFromDiffuseTexture, da: diffHasAlpha,
        dt: diffTex, et: emTex, ot: opTex, nt: nTex, ev: envTex,
      };
    } else {
      k.dr = this.diffuseColor.r; k.dg = this.diffuseColor.g; k.db = this.diffuseColor.b;
      k.er = this.emissiveColor.r; k.eg = this.emissiveColor.g; k.eb = this.emissiveColor.b;
      k.a = this._alpha; k.am = this._alphaMode; k.u = isUnlit; k.sp = this.specularPower; k.sl = specLuma;
      k.dw = this._disableDepthWrite; k.ua = this.useAlphaFromDiffuseTexture; k.da = diffHasAlpha;
      k.dt = diffTex; k.et = emTex; k.ot = opTex; k.nt = nTex; k.ev = envTex;
    }
  }
}

class PBRMaterial extends BaseMaterial {
  constructor(name, scene) {
    super(name, scene, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.0 }));
    this.albedoColor = new Color3(1, 1, 1);
    this.emissiveColor = new Color3(0, 0, 0);
    this.emissiveIntensity = 1.0;
    this.albedoTexture = null;
    this.emissiveTexture = null;
    this.bumpTexture = null;
    this.metallicTexture = null;
    this.reflectionTexture = null;
    this.metallic = 0.0;
    this.roughness = 0.5;
    this.environmentIntensity = 1.0;
    this.ambientTextureStrength = 0.8;
    this.useRoughnessFromMetallicTextureGreen = false;
    this.useMetallnessFromMetallicTextureBlue = false;
    this.useAmbientOcclusionFromMetallicTextureRed = false;
    this.clearCoat = { isEnabled: false, intensity: 0, roughness: 0.1 };
    this.sheen = { isEnabled: false, intensity: 0, roughness: 0.5, color: null };
    this._pKey = null;
  }
  clone(newName) {
    const c = new PBRMaterial(newName || `${this.name}_c`, this._scene);
    c.albedoColor.copyFrom(this.albedoColor);
    c.emissiveColor.copyFrom(this.emissiveColor);
    c.emissiveIntensity = this.emissiveIntensity;
    c.albedoTexture = this.albedoTexture;
    c.emissiveTexture = this.emissiveTexture;
    c.bumpTexture = this.bumpTexture;
    c.metallicTexture = this.metallicTexture;
    c.reflectionTexture = this.reflectionTexture;
    c.metallic = this.metallic;
    c.roughness = this.roughness;
    c.environmentIntensity = this.environmentIntensity;
    c.ambientTextureStrength = this.ambientTextureStrength;
    c.alpha = this._alpha;
    c.alphaMode = this._alphaMode;
    c.backFaceCulling = this._backFaceCulling;
    c.disableDepthWrite = this._disableDepthWrite;
    c.zOffset = this._zOffset;
    c.unlit = this._unlit;
    c.useRoughnessFromMetallicTextureGreen = this.useRoughnessFromMetallicTextureGreen;
    c.useMetallnessFromMetallicTextureBlue = this.useMetallnessFromMetallicTextureBlue;
    c.useAmbientOcclusionFromMetallicTextureRed = this.useAmbientOcclusionFromMetallicTextureRed;
    c.clearCoat = { ...this.clearCoat };
    c.sheen = { ...this.sheen, color: this.sheen.color?.clone?.() || null };
    c.subSurface = { ...this.subSurface, tintColor: this.subSurface.tintColor?.clone?.() || Color3.White(), diffusionDistance: this.subSurface.diffusionDistance?.clone?.() || new Vector3(1, 1, 1) };
    _copyRimProps(this._mat, c._mat);
    return c;
  }
  getClassName() { return "PBRMaterial"; }
  _upgradeToPhysicalIfNeeded() {
    const ccOn = !!(this.clearCoat?.isEnabled && (this.clearCoat.intensity ?? 0) > 0.01);
    const shOn = !!(this.sheen?.isEnabled && (this.sheen.intensity ?? 0) > 0.01);
    if (!(ccOn || shOn) || this._mat.isMeshPhysicalMaterial) return;
    const oldM = this._mat;
    const pm = new THREE.MeshPhysicalMaterial({
      color: oldM.color,
      emissive: oldM.emissive,
      emissiveIntensity: oldM.emissiveIntensity,
      roughness: oldM.roughness,
      metalness: oldM.metalness,
      map: oldM.map,
      emissiveMap: oldM.emissiveMap,
      normalMap: oldM.normalMap,
      normalScale: oldM.normalScale.clone(),
      roughnessMap: oldM.roughnessMap,
      metalnessMap: oldM.metalnessMap,
      aoMap: oldM.aoMap,
      aoMapIntensity: oldM.aoMapIntensity,
      envMap: oldM.envMap,
      envMapIntensity: oldM.envMapIntensity,
      transparent: oldM.transparent,
      opacity: oldM.opacity,
      depthWrite: oldM.depthWrite,
      side: oldM.side,
      blending: oldM.blending,
      polygonOffset: oldM.polygonOffset,
      polygonOffsetFactor: oldM.polygonOffsetFactor,
      polygonOffsetUnits: oldM.polygonOffsetUnits,
      clearcoat: ccOn ? (this.clearCoat.intensity ?? 0) : 0,
      clearcoatRoughness: ccOn ? (this.clearCoat.roughness ?? 0.2) : 0.2,
    });
    _copyRimProps(oldM, pm);
    if (!pm.onBeforeCompile && oldM.onBeforeCompile) {
      pm.onBeforeCompile = oldM.onBeforeCompile;
      pm.customProgramCacheKey = oldM.customProgramCacheKey;
    }
    this._mat = pm;
    const meshes = this._scene?.meshes;
    if (meshes) {
      for (let i = 0; i < meshes.length; i++) {
        const w = meshes[i];
        if (w._material === this && !w._visMat) w._obj.material = pm;
        if (w._instanced && w._material === this) w._instanced.material = pm;
      }
    }
    oldM.dispose();
  }
  _sync() {
    const isUnlit = this._unlit || this._disableLighting;
    const albTex = this.albedoTexture?._tex || null;
    const emTex = this.emissiveTexture?._tex || null;
    const nTex = this.bumpTexture?._tex || null;
    const nLvl = this.bumpTexture?.level ?? 0.85;
    const orm = this.metallicTexture?._tex || null;
    const envTex = _resolveEnvMap(this.reflectionTexture, this._scene);
    const albHasAlpha = !!this.albedoTexture?.hasAlpha;
    const ccOn = !!(this.clearCoat?.isEnabled && (this.clearCoat.intensity ?? 0) > 0.01);
    const ccInt = ccOn ? (this.clearCoat.intensity ?? 0) : 0;
    const ccRgh = ccOn ? (this.clearCoat.roughness ?? 0.2) : 0;
    const shOn = !!(this.sheen?.isEnabled && (this.sheen.intensity ?? 0) > 0.01);
    const sssOn = !!(this.subSurface?.isTranslucencyEnabled && (this.subSurface.translucencyIntensity ?? 0) > 0.01);
    const sssInt = sssOn ? Math.max(0, Math.min(1, this.subSurface.translucencyIntensity ?? 0)) : 0;
    const shInt = shOn ? Math.max(0, Math.min(1, this.sheen.intensity ?? 0.5)) : 0;
    const shRgh = shOn ? (this.sheen.roughness ?? 0.5) : 0.62;
    const k = this._pKey;
    if (!this._needsSync && k
      && k.ar === this.albedoColor.r && k.ag === this.albedoColor.g && k.ab === this.albedoColor.b
      && k.er === this.emissiveColor.r && k.eg === this.emissiveColor.g && k.eb === this.emissiveColor.b
      && k.ei === this.emissiveIntensity && k.r === this.roughness && k.mt === this.metallic
      && k.env === this.environmentIntensity && k.ao === this.ambientTextureStrength
      && k.a === this._alpha && k.am === this._alphaMode && k.u === isUnlit
      && k.dw === this._disableDepthWrite && k.aa === albHasAlpha
      && k.at === albTex && k.et === emTex && k.nt === nTex && k.nl === nLvl && k.orm === orm && k.ev === envTex
      && k.cc === ccOn && k.cci === ccInt && k.ccr === ccRgh
      && k.sh === shInt && k.shr === shRgh && k.sss === sssInt) {
      return;
    }
    if (ccOn || shOn) this._upgradeToPhysicalIfNeeded();
    const m = this._mat;
    if (isUnlit) {
      m.color.setRGB(0, 0, 0);
      applyColorToThree(this.emissiveColor.r + this.emissiveColor.g + this.emissiveColor.b > 0 ? this.emissiveColor : this.albedoColor, m.emissive);
      m.emissiveIntensity = Math.max(0.8, this.emissiveIntensity || 1.0);
      m.roughness = 1.0;
      m.metalness = 0.0;
    } else {
      applyColorToThree(this.albedoColor, m.color);
      applyColorToThree(this.emissiveColor, m.emissive);
      // Subtle backlit tint on foliage/suits when SSS is requested without glowing flat in the dark
      if (sssOn && this.emissiveColor.r + this.emissiveColor.g + this.emissiveColor.b < 0.001 && this.subSurface.tintColor) {
        applyColorToThree(this.subSurface.tintColor, m.emissive);
        m.emissiveIntensity = Math.min(0.055, sssInt * 0.075);
      } else {
        m.emissiveIntensity = this.emissiveIntensity ?? 1.0;
      }
      m.roughness = Math.max(0.04, Math.min(1.0, this.roughness ?? 0.5));
      m.metalness = Math.max(0.0, Math.min(1.0, this.metallic ?? 0.0));
      m.envMapIntensity = this.environmentIntensity ?? 1.0;
    }
    if (m.map !== albTex) { m.map = albTex; m.needsUpdate = true; }
    if (m.emissiveMap !== emTex) { m.emissiveMap = emTex; m.needsUpdate = true; }
    if (m.normalMap !== nTex) { m.normalMap = nTex; m.needsUpdate = true; }
    if (nTex) m.normalScale.set(nLvl, nLvl);
    if (m.envMap !== envTex) { m.envMap = envTex; m.needsUpdate = true; }
    const wantR = orm && this.useRoughnessFromMetallicTextureGreen ? orm : null;
    const wantM = orm && this.useMetallnessFromMetallicTextureBlue ? orm : null;
    const wantA = orm && this.useAmbientOcclusionFromMetallicTextureRed ? orm : null;
    if (m.roughnessMap !== wantR) { m.roughnessMap = wantR; m.needsUpdate = true; }
    if (m.metalnessMap !== wantM) { m.metalnessMap = wantM; m.needsUpdate = true; }
    if (m.aoMap !== wantA) { m.aoMap = wantA; m.needsUpdate = true; }
    if (wantA) m.aoMapIntensity = this.ambientTextureStrength ?? 0.85;
    if (m.isMeshPhysicalMaterial) {
      m.clearcoat = ccInt;
      m.clearcoatRoughness = Math.max(0.04, Math.min(1.0, ccRgh));
      m.sheen = shInt;
      m.sheenRoughness = Math.max(0.05, Math.min(1.0, shRgh));
      const shCol = shOn && this.sheen.color ? this.sheen.color : (sssOn ? this.subSurface.tintColor : this.albedoColor);
      if (shCol) applyColorToThree(shCol, m.sheenColor);
    }
    const transparent = this._alpha < 0.995 || this._alphaMode === Constants.ALPHA_ADD || albHasAlpha;
    if (m.transparent !== transparent) { m.transparent = transparent; m.needsUpdate = true; }
    m.opacity = this._alpha;
    m.depthWrite = this._disableDepthWrite ? false : (!transparent || this._alpha > 0.82);
    this._needsSync = false;
    if (!k) {
      this._pKey = {
        ar: this.albedoColor.r, ag: this.albedoColor.g, ab: this.albedoColor.b,
        er: this.emissiveColor.r, eg: this.emissiveColor.g, eb: this.emissiveColor.b,
        ei: this.emissiveIntensity, r: this.roughness, mt: this.metallic,
        env: this.environmentIntensity, ao: this.ambientTextureStrength,
        a: this._alpha, am: this._alphaMode, u: isUnlit, dw: this._disableDepthWrite, aa: albHasAlpha,
        at: albTex, et: emTex, nt: nTex, nl: nLvl, orm, ev: envTex,
        cc: ccOn, cci: ccInt, ccr: ccRgh, sh: shInt, shr: shRgh, sss: sssInt,
      };
    } else {
      k.ar = this.albedoColor.r; k.ag = this.albedoColor.g; k.ab = this.albedoColor.b;
      k.er = this.emissiveColor.r; k.eg = this.emissiveColor.g; k.eb = this.emissiveColor.b;
      k.ei = this.emissiveIntensity; k.r = this.roughness; k.mt = this.metallic;
      k.env = this.environmentIntensity; k.ao = this.ambientTextureStrength;
      k.a = this._alpha; k.am = this._alphaMode; k.u = isUnlit; k.dw = this._disableDepthWrite; k.aa = albHasAlpha;
      k.at = albTex; k.et = emTex; k.nt = nTex; k.nl = nLvl; k.orm = orm; k.ev = envTex;
      k.cc = ccOn; k.cci = ccInt; k.ccr = ccRgh; k.sh = shInt; k.shr = shRgh; k.sss = sssInt;
    }
  }
}

// ── GLSL Translator: Babylon ShaderMaterial → Three.js r188 ShaderMaterial ───
function translateBabylonVertex(src) {
  let s = src
    .replace(/^\s*precision\s+\w+\s+float\s*;/gm, "")
    .replace(/^\s*attribute\s+\w+\s+(position|normal|uv)\s*;/gm, "")
    .replace(/^\s*uniform\s+mat4\s+(worldViewProjection|world|viewProjection|view|projection)\s*;/gm, "")
    .replace(/^\s*uniform\s+vec3\s+cameraPosition\s*;/gm, "")
    // Scale-safe normal matrix compatible with WebGL2 & negative-Z worldGroup
    .replace(/mat3\s*\(\s*world\s*\)/g, "mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz))")
    .replace(/mat3\s*\(\s*modelMatrix\s*\)/g, "mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz))");
  const header = `
    #define world modelMatrix
    #define view viewMatrix
    #define projection projectionMatrix
    #define viewProjection (projectionMatrix * viewMatrix)
    #define worldViewProjection (projectionMatrix * modelViewMatrix)
  `;
  return header + "\n" + s;
}

function translateBabylonFragment(src, linearOutput = false) {
  let s = src
    .replace(/^\s*precision\s+\w+\s+float\s*;/gm, "")
    .replace(/^\s*uniform\s+vec3\s+cameraPosition\s*;/gm, "");
  if (linearOutput) return s;
  // Convert sRGB-authored Babylon ShaderMaterial output to linear HDR ONLY when EffectComposer + OutputPass runs,
  // preventing double-gamma washout on sky domes, aurora, terrain, caustics & god rays!
  const mainMatch = /void\s+main\s*\(\s*\)\s*\{/.exec(s);
  if (mainMatch) {
    let depth = 1;
    let i = mainMatch.index + mainMatch[0].length;
    while (i < s.length && depth > 0) {
      if (s[i] === "{") depth++;
      else if (s[i] === "}") depth--;
      i++;
    }
    if (depth === 0) {
      const closeIdx = i - 1;
      s = s.slice(0, closeIdx)
        + "\n  if (uBvLinearOut > 0.5) { gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.0), vec3(2.2)); }\n"
        + s.slice(closeIdx);
    }
  }
  return "uniform float uBvLinearOut;\n" + s;
}

class ShaderMaterial extends BaseMaterial {
  constructor(name, scene, shaderPath, options = {}) {
    const vertKey = typeof shaderPath === "string"
      ? `${shaderPath}VertexShader`
      : (shaderPath?.vertex ? `${shaderPath.vertex}VertexShader` : null);
    const fragKey = typeof shaderPath === "string"
      ? `${shaderPath}FragmentShader`
      : (shaderPath?.fragment ? `${shaderPath.fragment}FragmentShader` : null);
    const rawV = shaderPath?.vertexSource || (vertKey && Effect.ShadersStore[vertKey]) || "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }";
    const rawF = shaderPath?.fragmentSource || (fragKey && Effect.ShadersStore[fragKey]) || "void main(){ gl_FragColor=vec4(1.0); }";

    const uniforms = {};
    (options.uniforms || []).forEach((u) => {
      if (["world", "view", "projection", "viewProjection", "worldViewProjection", "cameraPosition"].includes(u)) return;
      uniforms[u] = { value: 0 };
    });
    const isLinear = !!options.linearOutput;
    if (!isLinear) uniforms.uBvLinearOut = { value: scene?._usesComposer ? 1.0 : 0.0 };
    const threeMat = new THREE.ShaderMaterial({
      vertexShader: translateBabylonVertex(rawV),
      fragmentShader: translateBabylonFragment(rawF, isLinear),
      uniforms,
      transparent: !!options.needAlphaBlending,
      depthWrite: !options.needAlphaBlending,
      side: THREE.DoubleSide,
    });
    super(name, scene, threeMat);
    this._uniforms = uniforms;
    this._isLinearOutput = isLinear;
    this.depthWrite = !options.needAlphaBlending;
    scene?._shaderMats?.push(this);
  }
  getClassName() { return "ShaderMaterial"; }
  dispose() {
    super.dispose();
    const list = this._scene?._shaderMats;
    if (list) {
      const idx = list.indexOf(this);
      if (idx >= 0) list.splice(idx, 1);
    }
  }
  set depthWrite(v) { this._mat.depthWrite = !!v; }
  get depthWrite() { return this._mat.depthWrite; }
  setFloat(k, v) { if (!this._uniforms[k]) this._uniforms[k] = { value: v }; else this._uniforms[k].value = v; }
  setVector2(k, v) {
    if (!this._uniforms[k] || !this._uniforms[k].value?.isVector2) this._uniforms[k] = { value: new THREE.Vector2(v.x, v.y) };
    else this._uniforms[k].value.set(v.x, v.y);
  }
  setVector3(k, v) {
    if (!this._uniforms[k] || !this._uniforms[k].value?.isVector3) this._uniforms[k] = { value: new THREE.Vector3(v.x, v.y, v.z) };
    else this._uniforms[k].value.set(v.x, v.y, v.z);
  }
  setColor3(k, c) {
    if (!this._uniforms[k] || !this._uniforms[k].value?.isColor) this._uniforms[k] = { value: new THREE.Color().setRGB(c.r, c.g, c.b) };
    else this._uniforms[k].value.setRGB(c.r, c.g, c.b);
  }
  setColor4(k, c) {
    if (!this._uniforms[k] || !this._uniforms[k].value?.isVector4) this._uniforms[k] = { value: new THREE.Vector4(c.r, c.g, c.b, c.a) };
    else this._uniforms[k].value.set(c.r, c.g, c.b, c.a);
  }
  setTexture(k, t) {
    const val = t?._tex || null;
    if (!this._uniforms[k]) this._uniforms[k] = { value: val };
    else this._uniforms[k].value = val;
  }
  setMatrix(k, m) {
    const val = m?._m4 || null;
    if (!this._uniforms[k]) this._uniforms[k] = { value: val || new THREE.Matrix4() };
    else if (val) this._uniforms[k].value = val;
  }
}

// ── Node / TransformNode / Mesh Wrappers ─────────────────────────────────────
function attachNodeProps(wrap, obj, scene, name = "") {
  wrap._obj = obj;
  wrap._scene = scene;
  wrap.name = name;
  wrap._parent = null;
  wrap._children = [];
  wrap._enabled = true;
  wrap._metadata = null;
  obj.name = name;
  obj.rotation.order = "YXZ";
  obj._bvWrap = wrap;

  wrap.position = obj.position;
  wrap.rotation = obj.rotation;
  wrap.scaling = obj.scale;
  wrap._rotQuat = null;
  Object.defineProperty(wrap, "rotationQuaternion", {
    configurable: true,
    get: () => wrap._rotQuat,
    set: (q) => {
      wrap._rotQuat = q;
      if (q && scene?._quatNodes && !scene._quatNodes.includes(wrap)) scene._quatNodes.push(wrap);
    },
  });
  Object.defineProperty(wrap, "metadata", { configurable: true, get: () => wrap._metadata, set: (v) => { wrap._metadata = v; } });
  Object.defineProperty(wrap, "parent", {
    configurable: true,
    get: () => wrap._parent,
    set: (p) => {
      if (wrap._parent === p) return;
      if (wrap._parent) {
        const idx = wrap._parent._children.indexOf(wrap);
        if (idx >= 0) wrap._parent._children.splice(idx, 1);
      }
      wrap._parent = p || null;
      const targetParent = p ? p._obj : scene?._worldGroup;
      if (targetParent && obj.parent !== targetParent) targetParent.add(obj);
      if (p) p._children.push(wrap);
    },
  });

  // Patch .setAll on Vector3 scale for Babylon compatibility
  if (!obj.scale.setAll) {
    obj.scale.setAll = function (v) { this.set(v, v, v); return this; };
  }
  if (!obj.position.copyFrom) {
    obj.position.copyFrom = function (v) { this.set(v.x, v.y, v.z); return this; };
  }
  if (!obj.position.setAll) {
    obj.position.setAll = function (v) { this.set(v, v, v); return this; };
  }
  if (!obj.position.asArray) {
    obj.position.asArray = function () { return [this.x, this.y, this.z]; };
  }
  if (!obj.scale.asArray) {
    obj.scale.asArray = function () { return [this.x, this.y, this.z]; };
  }
  if (!obj.rotation.copyFrom) {
    obj.rotation.copyFrom = function (v) { this.set(v.x, v.y, v.z); return this; };
  }
  if (!obj.rotation.asArray) {
    obj.rotation.asArray = function () { return [this.x, this.y, this.z]; };
  }
  if (scene?._worldGroup) scene._worldGroup.add(obj);
}

class TransformNode {
  constructor(name, scene, existingObj = null) {
    attachNodeProps(this, existingObj || new THREE.Group(), scene, name);
    scene?._nodes?.push(this);
  }
  setEnabled(flag) { this._enabled = !!flag; this._obj.visible = !!flag; }
  isEnabled() { return this._enabled; }
  setParent(p) {
    if (p === null) {
      this._scene?._worldGroup?.attach(this._obj);
      if (this._parent) {
        const i = this._parent._children.indexOf(this);
        if (i >= 0) this._parent._children.splice(i, 1);
      }
      this._parent = null;
    } else {
      this.parent = p;
    }
  }
  getChildren(predicate = null, directOnly = true) {
    const out = [];
    const walk = (node) => {
      for (let i = 0; i < node._children.length; i++) {
        const c = node._children[i];
        if (!predicate || predicate(c)) out.push(c);
        if (!directOnly) walk(c);
      }
    };
    walk(this);
    return out;
  }
  getChildMeshes(directOnly = false) {
    const out = [];
    const walk = (node) => {
      for (let i = 0; i < node._children.length; i++) {
        const c = node._children[i];
        if (c._isMesh) out.push(c);
        if (!directOnly) walk(c);
      }
    };
    walk(this);
    return out;
  }
  computeWorldMatrix(force) {
    if (this._rotQuat) {
      this._obj.quaternion.set(this._rotQuat.x, this._rotQuat.y, this._rotQuat.z, this._rotQuat.w);
    }
    this._obj.updateMatrixWorld(!!force);
  }
  refreshBoundingInfo() {
    this._obj.geometry?.computeBoundingBox?.();
    this._obj.geometry?.computeBoundingSphere?.();
  }
  getTotalVertices() { return 0; }
  get alwaysSelectAsActiveMesh() { return !this._obj.frustumCulled; }
  set alwaysSelectAsActiveMesh(v) { this._obj.frustumCulled = !v; }
  freezeWorldMatrix() { this.computeWorldMatrix(true); this._obj.matrixAutoUpdate = false; }
  unfreezeWorldMatrix() { this._obj.matrixAutoUpdate = true; }
  getAbsolutePosition(out = null) {
    this._obj.updateMatrixWorld(true);
    this._obj.getWorldPosition(_absPosTmp);
    if (out) return out.set(_absPosTmp.x, _absPosTmp.y, -_absPosTmp.z);
    return new Vector3(_absPosTmp.x, _absPosTmp.y, -_absPosTmp.z);
  }
  getWorldMatrix() { this._obj.updateMatrixWorld(true); return new Matrix(this._obj.matrixWorld.clone()); }
  dispose() {
    this._obj.parent?.remove(this._obj);
    if (this._parent) {
      const i = this._parent._children.indexOf(this);
      if (i >= 0) this._parent._children.splice(i, 1);
    }
    const ni = this._scene?._nodes?.indexOf(this);
    if (ni >= 0) this._scene._nodes.splice(ni, 1);
  }
}

class Mesh extends TransformNode {
  constructor(name, scene, geometry = null, material = null) {
    const geo = geometry || new THREE.BufferGeometry();
    geo._bvRefCount = (geo._bvRefCount || 0) + 1;
    const threeMesh = new THREE.Mesh(
      geo,
      material?._mat || new THREE.MeshStandardMaterial({ color: 0xcccccc })
    );
    super(name, scene, threeMesh);
    this._isMesh = true;
    this._material = material;
    this._isVisible = true;
    this._visibility = 1.0;
    this._isPickable = true;
    this._receiveShadows = false;
    this._hasThinInstances = false;
    this._forceFrustumOff = false;
    this._instanced = null;
    this.isDisposed = () => !!this._disposed;
    scene?.meshes?.push(this);
  }
  get material() { return this._material; }
  set material(m) {
    if (this._visMat) { this._visMat.dispose(); this._visMat = null; }
    this._material = m;
    if (m?._mat) { m._sync?.(); this._obj.material = m._mat; }
    if (this._instanced && m?._mat) this._instanced.material = m._mat;
    if (this._visibility < 0.995) this.visibility = this._visibility;
  }
  get isVisible() { return this._isVisible; }
  set isVisible(v) { this._isVisible = !!v; this._obj.visible = this._enabled && this._isVisible && this._visibility > 0.01; }
  get visibility() { return this._visibility; }
  set visibility(v) {
    const nv = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 1));
    this._visibility = nv;
    this._obj.visible = this._enabled && this._isVisible && nv > 0.01;
    if (!this._obj.material || Array.isArray(this._obj.material)) return;
    if (nv < 0.995 && nv > 0.01) {
      const srcMat = this._material?._mat || this._obj.material;
      if (!this._visMat) {
        this._visMat = srcMat.clone();
        _copyRimProps(srcMat, this._visMat);
        this._visMat.transparent = true;
        this._visMat.depthWrite = false;
        this._visBaseAlpha = this._material?._alpha ?? srcMat.opacity ?? 1.0;
      } else if (srcMat !== this._visMat) {
        this._visMat.color?.copy?.(srcMat.color);
        this._visMat.emissive?.copy?.(srcMat.emissive);
        this._visBaseAlpha = this._material?._alpha ?? srcMat.opacity ?? 1.0;
      }
      this._visMat.opacity = nv * (this._visBaseAlpha ?? 1.0);
      if (this._obj.material !== this._visMat) this._obj.material = this._visMat;
    } else if (nv >= 0.995 && this._visMat) {
      this._obj.material = this._material?._mat || this._obj.material;
      this._visMat.dispose();
      this._visMat = null;
    }
  }
  setEnabled(flag) { this._enabled = !!flag; this._obj.visible = this._enabled && this._isVisible && this._visibility > 0.01; }
  get isPickable() { return this._isPickable; }
  set isPickable(v) { this._isPickable = !!v; }
  get receiveShadows() { return this._receiveShadows; }
  set receiveShadows(v) { this._receiveShadows = !!v; this._obj.receiveShadow = !!v; }
  get hasThinInstances() { return this._hasThinInstances; }
  getTotalVertices() { return this._obj.geometry?.attributes?.position?.count || 0; }
  isVerticesDataPresent(kind) { return !!this._obj.geometry?.attributes?.[kind]; }
  getVerticesData(kind) { return this._obj.geometry?.attributes?.[kind]?.array || null; }
  getIndices() { return this._obj.geometry?.index?.array || null; }
  updateVerticesData(kind, data) {
    const geo = this._obj.geometry;
    if (!geo) return;
    const itemSize = kind === "uv" ? 2 : 3;
    const arr = data instanceof Float32Array ? data : new Float32Array(data);
    geo.setAttribute(kind, new THREE.BufferAttribute(arr, itemSize));
    geo.attributes[kind].needsUpdate = true;
    if (kind === "position") geo.computeBoundingBox();
  }
  setVerticesData(kind, data) { this.updateVerticesData(kind, data); }
  setIndices(indices) {
    const geo = this._obj.geometry;
    if (geo) geo.setIndex(Array.from(indices));
  }
  getBoundingInfo(out = null) {
    this._obj.updateMatrixWorld(true);
    _boxTmp.setFromObject(this._obj);
    if (out?.boundingBox) {
      out.boundingBox.minimumWorld.set(_boxTmp.min.x, _boxTmp.min.y, -_boxTmp.max.z);
      out.boundingBox.maximumWorld.set(_boxTmp.max.x, _boxTmp.max.y, -_boxTmp.min.z);
      out.boundingBox.minimum?.set(_boxTmp.min.x, _boxTmp.min.y, _boxTmp.min.z);
      out.boundingBox.maximum?.set(_boxTmp.max.x, _boxTmp.max.y, _boxTmp.max.z);
      return out;
    }
    return {
      boundingBox: {
        minimumWorld: new Vector3(_boxTmp.min.x, _boxTmp.min.y, -_boxTmp.max.z),
        maximumWorld: new Vector3(_boxTmp.max.x, _boxTmp.max.y, -_boxTmp.min.z),
        minimum: new Vector3(_boxTmp.min.x, _boxTmp.min.y, _boxTmp.min.z),
        maximum: new Vector3(_boxTmp.max.x, _boxTmp.max.y, _boxTmp.max.z),
      },
    };
  }
  clone(newName) {
    const c = new Mesh(newName || `${this.name}_c`, this._scene, this._obj.geometry, this._material);
    c.position.copy(this.position);
    c.rotation.copy(this.rotation);
    c.scaling.copy(this.scaling);
    c.receiveShadows = this._receiveShadows;
    c.isPickable = this._isPickable;
    c._obj.castShadow = this._obj.castShadow;
    if (this._parent) c.parent = this._parent;
    return c;
  }
  setFrustumCulled(flag) {
    const f = !!flag;
    this._forceFrustumOff = !f;
    this._obj.frustumCulled = f;
    if (this._instanced) {
      if (f && this._instanced.computeBoundingSphere) this._instanced.computeBoundingSphere();
      this._instanced.frustumCulled = f;
    }
  }
  thinInstanceSetBuffer(kind, floatArr, stride = 16) {
    if (kind === "color") { this.thinInstanceSetColors(floatArr, stride); return; }
    if (kind !== "matrix" || !floatArr || floatArr.length < stride) return;
    const count = Math.floor(floatArr.length / stride);
    this._hasThinInstances = true;
    if (this._instanced) { this._obj.parent?.remove(this._instanced); this._instanced.dispose(); }
    const inst = new THREE.InstancedMesh(this._obj.geometry, this._obj.material, count);
    for (let i = 0; i < count; i++) {
      _instM4.fromArray(floatArr, i * stride);
      inst.setMatrixAt(i, _instM4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.receiveShadow = this._receiveShadows;
    inst.castShadow = !!this._obj.castShadow;
    if (inst.computeBoundingSphere) inst.computeBoundingSphere();
    inst.frustumCulled = !this._forceFrustumOff;
    this._instanced = inst;
    this._obj.visible = false;
    (this._obj.parent || this._scene._worldGroup).add(inst);
  }
  thinInstanceSetColors(colorArr, stride = 3) {
    if (!this._instanced || !colorArr || colorArr.length < stride) return;
    const count = Math.min(this._instanced.count, Math.floor(colorArr.length / stride));
    for (let i = 0; i < count; i++) {
      const o = i * stride;
      _instCol.setRGB(colorArr[o], colorArr[o + 1], colorArr[o + 2], THREE.SRGBColorSpace);
      this._instanced.setColorAt(i, _instCol);
    }
    if (this._instanced.instanceColor) this._instanced.instanceColor.needsUpdate = true;
  }
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._visMat?.dispose?.();
    this._visMat = null;
    this._instanced?.parent?.remove(this._instanced);
    this._instanced?.dispose?.();
    this._instanced = null;
    const geo = this._obj.geometry;
    if (geo) {
      geo._bvRefCount = Math.max(0, (geo._bvRefCount || 1) - 1);
      if (geo._bvRefCount === 0) geo.dispose?.();
    }
    super.dispose();
    const idx = this._scene?.meshes?.indexOf(this);
    if (idx >= 0) this._scene.meshes.splice(idx, 1);
  }
  static FRONTSIDE = 0;
  static BACKSIDE = 1;
  static DOUBLESIDE = 2;
  static NO_CAP = 0;
  static MergeMeshes(meshes, disposeSource = true, _subdivide, _multiMat, _allowDifferent, _unused, targetParent = null) {
    if (!meshes || meshes.length < 2) return meshes?.[0] || null;
    const scene = meshes[0]._scene;
    const mat = meshes[0]._material;
    const rxShadow = meshes[0]._receiveShadows;
    const isPickable = meshes.some((m) => !!m?._isPickable);
    const castSh = meshes.some((m) => !!m?._obj?.castShadow);
    scene?._worldGroup?.updateMatrixWorld(true);
    // Bake relative to targetParent if supplied (prevents double-transform!), else strip outer worldGroup scale.z=-1
    const invBase = targetParent?._obj
      ? targetParent._obj.matrixWorld.clone().invert()
      : new THREE.Matrix4().makeScale(1, 1, -1);
    const localMat = new THREE.Matrix4();
    const geos = [];
    for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i];
      if (!m || !m._obj?.geometry || m._disposed) continue;
      m._obj.updateMatrixWorld(true);
      let g = m._obj.geometry.clone();
      if (g.index) g = g.toNonIndexed();
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) {
        const cnt = g.attributes.position.count;
        g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
      }
      for (const key of Object.keys(g.attributes)) {
        if (key !== "position" && key !== "normal" && key !== "uv") g.deleteAttribute(key);
      }
      localMat.multiplyMatrices(invBase, m._obj.matrixWorld);
      g.applyMatrix4(localMat);
      // Safety net: verify triangle winding matches outward normal (never inside-out!)
      const pos = g.attributes.position.array;
      const nrm = g.attributes.normal.array;
      const uv = g.attributes.uv.array;
      let badCount = 0, totalTris = pos.length / 9;
      for (let t = 0; t < pos.length; t += 9) {
        const ax = pos[t+3] - pos[t], ay = pos[t+4] - pos[t+1], az = pos[t+5] - pos[t+2];
        const bx = pos[t+6] - pos[t], by = pos[t+7] - pos[t+1], bz = pos[t+8] - pos[t+2];
        const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
        if (cx * nrm[t] + cy * nrm[t+1] + cz * nrm[t+2] < 0) badCount++;
      }
      if (badCount > totalTris * 0.5) {
        for (let t = 0; t < pos.length; t += 9) {
          for (let k = 0; k < 3; k++) {
            const tp = pos[t+3+k]; pos[t+3+k] = pos[t+6+k]; pos[t+6+k] = tp;
            const tn = nrm[t+3+k]; nrm[t+3+k] = nrm[t+6+k]; nrm[t+6+k] = tn;
          }
          const tuIdx = (t / 9) * 6;
          for (let k = 0; k < 2; k++) {
            const tu = uv[tuIdx+2+k]; uv[tuIdx+2+k] = uv[tuIdx+4+k]; uv[tuIdx+4+k] = tu;
          }
        }
      }
      geos.push(g);
    }
    if (geos.length < 2) { geos.forEach((g) => g.dispose()); return meshes[0]; }
    try {
      const mergedGeo = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!mergedGeo) return null;
      const out = new Mesh(`merged_${meshes[0].name || mat?.name || "geo"}`, scene, mergedGeo, mat);
      out.receiveShadows = rxShadow;
      out.isPickable = isPickable;
      if (castSh) out._obj.castShadow = true;
      if (targetParent) out.parent = targetParent;
      if (disposeSource) meshes.forEach((m) => m.dispose());
      return out;
    } catch {
      geos.forEach((g) => g.dispose());
      return null;
    }
  }
}

/** Batches static meshes by material + shadow/transparency flags for huge draw-call reduction. */
export function bvMergeMeshesByMaterial(scene, meshes, opts = {}) {
  const buckets = new Map();
  const skip = [];
  for (let i = 0; i < (meshes?.length || 0); i++) {
    const m = meshes[i];
    if (!m || !m._isMesh || m._disposed || m.hasThinInstances || !m._material || m._material.getClassName?.() === "ShaderMaterial") {
      if (m) skip.push(m);
      continue;
    }
    const isTrans = (m._material._alpha !== undefined && m._material._alpha < 0.99)
      || m._material._alphaMode === Constants.ALPHA_ADD
      || !!m._material.albedoTexture?.hasAlpha
      || !!m._material.diffuseTexture?.hasAlpha;
    if (isTrans && !opts.includeTransparent) { skip.push(m); continue; }
    const key = `${m._material.uniqueId}|${m._receiveShadows ? 1 : 0}|${m._obj?.castShadow ? 1 : 0}|${isTrans ? 1 : 0}`;
    let list = buckets.get(key);
    if (!list) { list = []; buckets.set(key, list); }
    list.push(m);
  }
  const merged = [];
  for (const list of buckets.values()) {
    if (list.length < 2) { merged.push(list[0]); continue; }
    const res = Mesh.MergeMeshes(list, opts.disposeSource !== false, undefined, undefined, undefined, undefined, opts.parent || null);
    if (res) {
      if (opts.namePrefix) res.name = `${opts.namePrefix}_${res.name}`;
      merged.push(res);
    } else {
      merged.push(...list);
    }
  }
  return { merged, skipped: skip };
}

class VertexData {
  constructor() { this.positions = null; this.indices = null; this.normals = null; this.uvs = null; }
  applyToMesh(mesh) {
    const geo = mesh._obj.geometry;
    if (this.positions) geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.positions), 3));
    if (this.normals) geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(this.normals), 3));
    if (this.uvs) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(this.uvs), 2));
    if (this.indices) geo.setIndex(Array.from(this.indices));
    if (!this.normals) geo.computeVertexNormals();
  }
  static ComputeNormals(positions, indices, normals) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(positions), 3));
    if (indices) geo.setIndex(Array.from(indices));
    geo.computeVertexNormals();
    const nArr = geo.attributes.normal.array;
    for (let i = 0; i < nArr.length; i++) normals[i] = nArr[i];
    geo.dispose();
  }
}

// ── MeshBuilder (all 8 Babylon builders used in BlackVault) ──────────────────
const MeshBuilder = {
  CreateBox(name, o = {}, scene) {
    const g = new THREE.BoxGeometry(o.width ?? o.size ?? 1, o.height ?? o.size ?? 1, o.depth ?? o.size ?? 1);
    return new Mesh(name, scene, g);
  },
  CreateSphere(name, o = {}, scene) {
    const seg = Math.max(6, o.segments ?? 12);
    const g = new THREE.SphereGeometry((o.diameter ?? 1) * 0.5, seg, seg);
    if (o.diameterX || o.diameterY || o.diameterZ) {
      g.scale(o.diameterX ?? o.diameter ?? 1, o.diameterY ?? o.diameter ?? 1, o.diameterZ ?? o.diameter ?? 1);
    }
    const mesh = new Mesh(name, scene, g);
    if (o.sideOrientation === Mesh.BACKSIDE) g.scale(-1, 1, 1);
    return mesh;
  },
  CreateIcoSphere(name, o = {}, scene) {
    const g = new THREE.IcosahedronGeometry(o.radius ?? 1, Math.min(3, o.subdivisions ?? 1));
    return new Mesh(name, scene, g);
  },
  CreatePolyhedron(name, o = {}, scene) {
    const sz = o.size ?? 0.5;
    const g = o.type === 1 ? new THREE.OctahedronGeometry(sz) : o.type === 2 ? new THREE.DodecahedronGeometry(sz) : new THREE.IcosahedronGeometry(sz);
    return new Mesh(name, scene, g);
  },
  CreateCylinder(name, o = {}, scene) {
    const d = o.diameter ?? 1;
    const rt = (o.diameterTop ?? d) * 0.5;
    const rb = (o.diameterBottom ?? d) * 0.5;
    const open = o.cap === 0 || !!o.openEnded;
    const thetaLen = (o.arc ?? 1.0) * Math.PI * 2;
    const g = new THREE.CylinderGeometry(rt, rb, o.height ?? 1, Math.max(6, o.tessellation ?? 12), 1, open, 0, thetaLen);
    if (o.sideOrientation === Mesh.BACKSIDE) g.scale(-1, 1, 1);
    return new Mesh(name, scene, g);
  },
  CreateTorus(name, o = {}, scene) {
    const R = (o.diameter ?? 1) * 0.5;
    const r = (o.thickness ?? 0.2) * 0.5;
    const g = new THREE.TorusGeometry(R, r, Math.max(6, Math.round((o.tessellation ?? 16) * 0.5)), Math.max(8, o.tessellation ?? 16));
    // Babylon torus lies in XZ plane by default; Three.js torus lies in XY plane!
    g.rotateX(Math.PI / 2);
    return new Mesh(name, scene, g);
  },
  CreatePlane(name, o = {}, scene) {
    const g = new THREE.PlaneGeometry(o.width ?? o.size ?? 1, o.height ?? o.size ?? 1);
    return new Mesh(name, scene, g);
  },
  CreateGround(name, o = {}, scene) {
    const g = new THREE.PlaneGeometry(o.width ?? 10, o.height ?? 10, o.subdivisions ?? 1, o.subdivisions ?? 1);
    g.rotateX(-Math.PI / 2);
    return new Mesh(name, scene, g);
  },
};

// ── Lights & Shadows ─────────────────────────────────────────────────────────
class LightBase {
  constructor(name, threeLight, scene) {
    this.name = name;
    this._light = threeLight;
    this._scene = scene;
    this.intensity = threeLight.intensity;
    this.diffuse = new Color3(1, 1, 1);
    this.specular = new Color3(1, 1, 1);
    this.groundColor = new Color3(0.3, 0.3, 0.3);
    this.range = 24;
    this.falloffType = 0;
    this.shadowMinZ = 0.5;
    this.shadowMaxZ = 120;
    scene?._lights?.push(this);
    scene?._worldGroup?.add(threeLight);
  }
  get position() { return this._light.position; }
  set position(v) { if (v) this._light.position.set(v.x ?? 0, v.y ?? 0, v.z ?? 0); }
  setEnabled(f) { this._light.visible = !!f; }
  _sync() {
    this._light.intensity = this.intensity ?? 1;
    applyColorToThree(this.diffuse, this._light.color, false);
  }
}

class HemisphericLight extends LightBase {
  constructor(name, _dir, scene) {
    super(name, new THREE.HemisphereLight(0xdce8f8, 0x3b4454, 0.9), scene);
  }
  _sync() {
    this._light.intensity = (this.intensity ?? 0.9) * 0.88;
    applyColorToThree(this.diffuse, this._light.color, false);
    applyColorToThree(this.groundColor, this._light.groundColor, false);
  }
}

class DirectionalLight extends LightBase {
  constructor(name, dir, scene) {
    const dl = new THREE.DirectionalLight(0xfff4e0, 1.35);
    dl.position.set(-dir.x * 40, -dir.y * 40, -dir.z * 40);
    super(name, dl, scene);
    this.direction = dir ? dir.clone() : new Vector3(-0.4, -1, 0.3);
    scene?._worldGroup?.add(dl.target);
  }
  _sync() {
    super._sync();
    this._light.intensity = (this.intensity ?? 1.2) * 1.15;
    if (this.direction) {
      this._light.target.position.set(
        this._light.position.x + this.direction.x * 30,
        this._light.position.y + this.direction.y * 30,
        this._light.position.z + this.direction.z * 30
      );
    }
  }
}

class PointLight extends LightBase {
  constructor(name, pos, scene) {
    const pl = new THREE.PointLight(0xffffff, 1.2, 20, 1.2);
    pl.position.set(pos.x, pos.y, pos.z);
    super(name, pl, scene);
  }
  _sync() {
    super._sync();
    this._light.distance = this.range || 24;
    this._light.intensity = (this.intensity ?? 1.0) * 3.8;
  }
}

class SpotLight extends LightBase {
  constructor(name, pos, dir, angle, exp = 4, scene) {
    // Map Babylon cone exponent -> Three.js penumbra (high exponent = crisp searchlight edge!)
    const penumbra = Math.max(0.04, Math.min(0.95, 1.0 / Math.sqrt(Math.max(1.0, exp || 4))));
    const sl = new THREE.SpotLight(0xffffff, 4, 35, Math.min(Math.PI / 2 - 0.05, (angle || 0.8) * 0.5), penumbra, 1.2);
    sl.position.set(pos.x, pos.y, pos.z);
    super(name, sl, scene);
    this.exponent = exp;
    this.direction = dir ? dir.clone() : new Vector3(0, -1, 0);
    scene?._worldGroup?.add(sl.target);
  }
  _sync() {
    super._sync();
    this._light.distance = this.range || 32;
    this._light.intensity = (this.intensity ?? 1.0) * 6.5;
    if (Number.isFinite(this.exponent)) {
      this._light.penumbra = Math.max(0.04, Math.min(0.95, 1.0 / Math.sqrt(Math.max(1.0, this.exponent))));
    }
    if (this.direction) {
      this._light.target.position.set(
        this._light.position.x + this.direction.x * 10,
        this._light.position.y + this.direction.y * 10,
        this._light.position.z + this.direction.z * 10
      );
    }
  }
}

class ShadowGenerator {
  constructor(size, light) {
    this._lightWrap = light;
    this._light = light?._light;
    this._scene = light?._scene;
    this._bias = 0.0024;
    this._normalBias = 0.03;
    this._frameCount = 0;
    this._hasBaked = false;
    this._lastSnapX = NaN;
    this._lastSnapY = NaN;
    this._lastSnapZ = NaN;
    this._halfExt = 34;
    const sz = Math.min(2048, Math.max(256, size || 1024));
    this._mapSize = sz;
    const renderer = this._scene?._engine?._renderer;
    this._shadowMapProxy = {
      refreshRate: 1,
      resetRefreshCounter: () => {
        this._hasBaked = false;
        if (renderer) renderer.shadowMap.needsUpdate = true;
      },
    };
    if (this._light) {
      this._light.castShadow = true;
      this._light.shadow.mapSize.set(sz, sz);
      this._light.shadow.bias = -0.00045;
      this._light.shadow.normalBias = 0.028;
      this._light.shadow.radius = 2.6;
      const sc = this._light.shadow.camera;
      if (sc && "left" in sc) {
        sc.left = -this._halfExt; sc.right = this._halfExt; sc.top = this._halfExt; sc.bottom = -this._halfExt;
        sc.near = 6; sc.far = 175;
        sc.updateProjectionMatrix();
      }
      if (renderer) {
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = true;
      }
    }
    this.darkness = 0.35;
    this.usePercentageCloserFiltering = true;
    this.filteringQuality = 1;
    this._scene?._shadowGens?.push(this);
  }
  get bias() { return this._bias; }
  set bias(v) {
    if (!Number.isFinite(v)) return;
    this._bias = v;
    if (this._light?.shadow) {
      this._light.shadow.bias = -Math.min(0.0014, Math.max(0.00012, Math.abs(v) * 0.22));
    }
  }
  get normalBias() { return this._normalBias; }
  set normalBias(v) {
    if (!Number.isFinite(v)) return;
    this._normalBias = v;
    if (this._light?.shadow) {
      this._light.shadow.normalBias = Math.min(0.08, Math.max(0.015, v));
    }
  }
  setShadowFrustum(halfExt = 34, near = 4, far = 180) {
    const sc = this._light?.shadow?.camera;
    if (!sc || !("left" in sc)) return;
    const h = Math.max(10, Math.min(120, halfExt));
    if (sc.left === -h && sc.near === near && sc.far === far) return;
    this._halfExt = h;
    sc.left = -h; sc.right = h; sc.top = h; sc.bottom = -h;
    sc.near = near; sc.far = far;
    sc.updateProjectionMatrix();
    this.markDirty();
  }
  setShadowMapSize(size) {
    const sz = Math.min(2048, Math.max(256, Math.round(size || 512)));
    if (!this._light?.shadow || sz === this._mapSize) return;
    this._mapSize = sz;
    this._light.shadow.mapSize.set(sz, sz);
    if (this._light.shadow.map) {
      this._light.shadow.map.dispose();
      this._light.shadow.map = null;
    }
    this.markDirty();
  }
  /** Texel-snapped directional light tracking eliminates swimming shadows as the player moves. */
  followTarget(x, y, z) {
    const dl = this._light;
    const dir = this._lightWrap?.direction;
    if (!dl || !dir || !dl.target) return;
    const texel = (this._halfExt * 2) / Math.max(256, this._mapSize);
    const step = Math.max(0.25, texel * 2);
    const sx = Math.round(x / step) * step;
    const sy = Math.round(y / step) * step;
    const sz = Math.round(z / step) * step;
    if (sx === this._lastSnapX && sy === this._lastSnapY && sz === this._lastSnapZ) return;
    this._lastSnapX = sx; this._lastSnapY = sy; this._lastSnapZ = sz;
    const dist = 56;
    const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
    dl.position.set(sx - (dir.x / len) * dist, sy - (dir.y / len) * dist, sz - (dir.z / len) * dist);
    dl.target.position.set(sx, sy, sz);
    this.markDirty();
  }
  markDirty() {
    this._hasBaked = false;
    const renderer = this._scene?._engine?._renderer;
    if (renderer) renderer.shadowMap.needsUpdate = true;
  }
  _stepCadence() {
    const renderer = this._scene?._engine?._renderer;
    if (!renderer) return;
    if (!this._hasBaked) {
      this._hasBaked = true;
      renderer.shadowMap.needsUpdate = true;
      return;
    }
    const rate = this._shadowMapProxy.refreshRate;
    if (rate === 1) {
      renderer.shadowMap.needsUpdate = true;
    } else if (rate > 1) {
      this._frameCount++;
      if (this._frameCount >= rate) {
        this._frameCount = 0;
        renderer.shadowMap.needsUpdate = true;
      }
    }
  }
  addShadowCaster(mesh) {
    if (mesh?._obj) {
      mesh._obj.castShadow = true;
      if (mesh._instanced) mesh._instanced.castShadow = true;
      this.markDirty();
    }
  }
  getShadowMap() { return this._shadowMapProxy; }
  dispose() {
    if (this._light?.shadow?.map) {
      this._light.shadow.map.dispose();
      this._light.shadow.map = null;
    }
  }
  static QUALITY_LOW = 0;
  static QUALITY_MEDIUM = 1;
}

class CascadedShadowGenerator extends ShadowGenerator {
  constructor(size, light) { super(size, light); }
  static IsSupported = false; // clean single-map PCFShadowMap on Three.js r188
}

// ── ParticleSystem (GPU Points pool) ─────────────────────────────────────────
class ParticleSystem {
  constructor(name, capacity, scene) {
    this.name = name;
    this._cap = Math.min(600, Math.max(8, capacity || 64));
    this._scene = scene;
    this.emitter = new Vector3(0, 0, 0);
    this.minEmitBox = new Vector3(-0.2, 0, -0.2);
    this.maxEmitBox = new Vector3(0.2, 0.2, 0.2);
    this.color1 = new Color4(1, 1, 1, 0.8);
    this.color2 = new Color4(1, 1, 1, 0.4);
    this.colorDead = new Color4(1, 1, 1, 0);
    this.minSize = 0.08;
    this.maxSize = 0.22;
    this.minLifeTime = 0.4;
    this.maxLifeTime = 1.2;
    this.minEmitPower = 1.0;
    this.maxEmitPower = 2.0;
    this.targetStopDuration = 0;
    this.disposeOnStop = false;
    this.emitRate = 18;
    this.direction1 = new Vector3(-0.2, 0.5, -0.2);
    this.direction2 = new Vector3(0.2, 1.2, 0.2);
    this.gravity = new Vector3(0, 0, 0);
    this.particleTexture = null;
    this.blendMode = 0;
    this._sphereRadius = 0;
    this._elapsed = 0;
    this._running = false;
    this._disposed = false;
    this._acc = 0;

    this._pos = new Float32Array(this._cap * 3);
    this._col = new Float32Array(this._cap * 3);
    this._vel = new Float32Array(this._cap * 3);
    this._life = new Float32Array(this._cap);
    this._maxLife = new Float32Array(this._cap);
    for (let i = 0; i < this._cap; i++) this._pos[i * 3 + 1] = -9999;
    this._geo = new THREE.BufferGeometry();
    this._geo.setAttribute("position", new THREE.BufferAttribute(this._pos, 3));
    this._geo.setAttribute("color", new THREE.BufferAttribute(this._col, 3));
    this._mat = new THREE.PointsMaterial({
      size: 0.25,
      map: _getSoftParticleTex(),
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      vertexColors: true,
      color: 0xffffff,
    });
    this._pts = new THREE.Points(this._geo, this._mat);
    this._pts.frustumCulled = false;
    this._pts.visible = false;
    scene?._worldGroup?.add(this._pts);
    scene?._particles?.push(this);
  }
  createSphereEmitter(radius = 1.0) { this._sphereRadius = Math.max(0.05, radius); return this; }
  start() { this._running = true; this._elapsed = 0; this._pts.visible = true; }
  stop() { this._running = false; this._pts.visible = false; }
  isStarted() { return this._running; }
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.stop();
    this._geo.dispose();
    this._mat.dispose();
    this._pts.parent?.remove(this._pts);
    const idx = this._scene?._particles?.indexOf(this);
    if (idx >= 0) this._scene._particles.splice(idx, 1);
  }
  _step(dt) {
    if (!this._running || this._disposed) return;
    this._elapsed += dt;
    if (this.targetStopDuration > 0 && this._elapsed >= this.targetStopDuration) {
      if (this.disposeOnStop) this.dispose();
      else this.stop();
      return;
    }
    const wantMap = this.particleTexture?._tex || _getSoftParticleTex();
    if (this._mat.map !== wantMap) {
      this._mat.map = wantMap;
      this._mat.needsUpdate = true;
    }
    this._mat.size = (this.minSize + this.maxSize) * 0.62;
    this._mat.opacity = Math.max(0.15, Math.min(0.95, Math.max(this.color1.a, this.color2.a)));
    this._mat.blending = this.blendMode === ParticleSystem.BLENDMODE_ADD ? THREE.AdditiveBlending : THREE.NormalBlending;

    const ex = this.emitter.x ?? this.emitter.position?.x ?? 0;
    const ey = this.emitter.y ?? this.emitter.position?.y ?? 0;
    const ez = this.emitter.z ?? this.emitter.position?.z ?? 0;

    this._acc += dt * this.emitRate;
    let spawnCount = Math.min(10, Math.floor(this._acc));
    this._acc -= spawnCount;
    let moved = false;

    for (let i = 0; i < this._cap; i++) {
      const i3 = i * 3;
      if (this._life[i] > 0) {
        moved = true;
        this._life[i] -= dt;
        const ml = this._maxLife[i] || 1;
        const ageT = Math.max(0, Math.min(1, 1 - this._life[i] / ml));
        // Smooth color1 -> color2 -> colorDead fade (alpha pre-attenuated in RGB for additive/soft sprites)
        if (ageT < 0.55) {
          const u = ageT / 0.55;
          const aFade = this.color1.a + (this.color2.a - this.color1.a) * u;
          _cLerpA.setRGB(this.color1.r, this.color1.g, this.color1.b, THREE.SRGBColorSpace);
          _cLerpB.setRGB(this.color2.r, this.color2.g, this.color2.b, THREE.SRGBColorSpace);
          this._col[i3]     = (_cLerpA.r + (_cLerpB.r - _cLerpA.r) * u) * aFade;
          this._col[i3 + 1] = (_cLerpA.g + (_cLerpB.g - _cLerpA.g) * u) * aFade;
          this._col[i3 + 2] = (_cLerpA.b + (_cLerpB.b - _cLerpA.b) * u) * aFade;
        } else {
          const u = (ageT - 0.55) / 0.45;
          const aFade = Math.max(0, this.color2.a + (this.colorDead.a - this.color2.a) * u);
          _cLerpA.setRGB(this.color2.r, this.color2.g, this.color2.b, THREE.SRGBColorSpace);
          _cLerpB.setRGB(this.colorDead.r, this.colorDead.g, this.colorDead.b, THREE.SRGBColorSpace);
          this._col[i3]     = (_cLerpA.r + (_cLerpB.r - _cLerpA.r) * u) * aFade;
          this._col[i3 + 1] = (_cLerpA.g + (_cLerpB.g - _cLerpA.g) * u) * aFade;
          this._col[i3 + 2] = (_cLerpA.b + (_cLerpB.b - _cLerpA.b) * u) * aFade;
        }
        this._vel[i3] += this.gravity.x * dt;
        this._vel[i3 + 1] += this.gravity.y * dt;
        this._vel[i3 + 2] += this.gravity.z * dt;
        this._pos[i3] += this._vel[i3] * dt;
        this._pos[i3 + 1] += this._vel[i3 + 1] * dt;
        this._pos[i3 + 2] += this._vel[i3 + 2] * dt;
      } else if (spawnCount > 0) {
        moved = true;
        spawnCount--;
        const life = this.minLifeTime + Math.random() * (this.maxLifeTime - this.minLifeTime);
        this._life[i] = life;
        this._maxLife[i] = life;
        _cLerpA.setRGB(this.color1.r, this.color1.g, this.color1.b, THREE.SRGBColorSpace);
        this._col[i3] = _cLerpA.r * this.color1.a;
        this._col[i3 + 1] = _cLerpA.g * this.color1.a;
        this._col[i3 + 2] = _cLerpA.b * this.color1.a;
        if (this._sphereRadius > 0) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const rr = this._sphereRadius * Math.random();
          const sx = Math.sin(phi) * Math.cos(theta);
          const sy = Math.cos(phi);
          const sz = Math.sin(phi) * Math.sin(theta);
          const pwr = this.minEmitPower + Math.random() * (this.maxEmitPower - this.minEmitPower);
          this._pos[i3] = ex + sx * rr;
          this._pos[i3 + 1] = ey + sy * rr;
          this._pos[i3 + 2] = ez + sz * rr;
          this._vel[i3] = sx * pwr;
          this._vel[i3 + 1] = sy * pwr;
          this._vel[i3 + 2] = sz * pwr;
        } else {
          this._pos[i3] = ex + this.minEmitBox.x + Math.random() * (this.maxEmitBox.x - this.minEmitBox.x);
          this._pos[i3 + 1] = ey + this.minEmitBox.y + Math.random() * (this.maxEmitBox.y - this.minEmitBox.y);
          this._pos[i3 + 2] = ez + this.minEmitBox.z + Math.random() * (this.maxEmitBox.z - this.minEmitBox.z);
          this._vel[i3] = this.direction1.x + Math.random() * (this.direction2.x - this.direction1.x);
          this._vel[i3 + 1] = this.direction1.y + Math.random() * (this.direction2.y - this.direction1.y);
          this._vel[i3 + 2] = this.direction1.z + Math.random() * (this.direction2.z - this.direction1.z);
        }
      } else if (this._pos[i3 + 1] !== -9999) {
        this._pos[i3 + 1] = -9999;
        moved = true;
      }
    }
    if (moved) {
      this._geo.attributes.position.needsUpdate = true;
      this._geo.attributes.color.needsUpdate = true;
    }
  }
  static BLENDMODE_ADD = 1;
  static BLENDMODE_STANDARD = 0;
}

// ── Camera ───────────────────────────────────────────────────────────────────
class FreeCamera {
  constructor(name, pos, scene) {
    this.name = name;
    this._scene = scene;
    const asp = (window.innerWidth || 1280) / (window.innerHeight || 720);
    this._cam = new THREE.PerspectiveCamera(54, asp, 0.12, 850);
    this.position = new Vector3(pos.x, pos.y, pos.z);
    this._target = new Vector3(0, 1.5, 0);
    this.rotation = new Vector3(0, 0, 0);
    this._fov = 0.94;
    this.minZ = 0.12;
    this.maxZ = 850;
    this._lastNear = this.minZ;
    this._lastFar = this.maxZ;
    this.viewport = { x: 0, y: 0, width: 1, height: 1, toGlobal: (w, h) => ({ x: 0, y: 0, width: w, height: h }) };
    if (scene) scene.activeCamera = this;
  }
  get fov() { return this._fov; }
  set fov(v) { this._fov = v; this._cam.fov = Math.max(15, Math.min(115, v * DEG)); this._cam.updateProjectionMatrix(); }
  setTarget(t) { this._target.copyFrom(t); }
  getTarget(out = null) { return out ? out.copyFrom(this._target) : this._target.clone(); }
  _sync() {
    const n = this.minZ || 0.12;
    const f = this.maxZ || 850;
    if (n !== this._lastNear || f !== this._lastFar) {
      this._lastNear = n;
      this._lastFar = f;
      this._cam.near = n;
      this._cam.far = f;
      this._cam.updateProjectionMatrix();
    }
    this._cam.position.set(this.position.x, this.position.y, -this.position.z);
    this._cam.up.set(Math.sin(this.rotation.z || 0), Math.cos(this.rotation.z || 0), 0);
    this._cam.lookAt(this._target.x, this._target.y, -this._target.z);
    this._cam.updateMatrixWorld();
  }
}

// ── Zero-Bloat HDR Post-Processing (EffectComposer + Bloom + Grade + AgX) ────
const GradeVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSat: { value: 1.08 },
    uContrast: { value: 1.04 },
    uSharpen: { value: 0.0 },
    uVigStrength: { value: 0.18 },
    uVigColor: { value: new THREE.Color(0.015, 0.02, 0.035) },
    uShadowTint: { value: new THREE.Color(0.0, 0.01, 0.022) },
    uHighlightTint: { value: new THREE.Color(1.0, 0.99, 0.97) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uSat;
    uniform float uContrast;
    uniform float uSharpen;
    uniform float uVigStrength;
    uniform vec3 uVigColor;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = max(tex.rgb, 0.0);
      if (uSharpen > 0.005) {
        vec2 px = 1.0 / max(uResolution, vec2(1.0));
        vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb;
        vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb;
        vec3 w = texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb;
        col = max(col + (col * 4.0 - (n + s + e + w)) * uSharpen, 0.0);
      }
      // Deep filmic linear-space S-curve contrast with ZERO black-floor lift!
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSat);
      col = max(pow(max(col, 0.0001), vec3(uContrast)) * pow(0.18, 1.0 - uContrast), 0.0);
      float wShadow = clamp(1.0 - luma * 2.4, 0.0, 1.0);
      float wHigh = clamp(luma * 0.6, 0.0, 1.0);
      col *= mix(vec3(1.0), mix(vec3(0.94, 0.97, 1.03), vec3(1.0), 1.0 - wShadow), 0.55);
      col *= mix(vec3(1.0), uHighlightTint, wHigh * 0.30);

      if (uVigStrength > 0.001) {
        vec2 p = (vUv - 0.5) * 1.414;
        float vig = smoothstep(0.45, 1.18, dot(p, p));
        col = mix(col, uVigColor, vig * uVigStrength);
      }
      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

class ColorCurves {
  constructor() {
    this.globalSaturation = 0;
    this.highlightsHue = 42;
    this.highlightsSaturation = 0;
    this.highlightsDensity = 0;
    this.shadowsHue = 212;
    this.shadowsSaturation = 0;
    this.shadowsDensity = 0;
  }
}

class GlowLayer {
  constructor(_name, scene) {
    this.intensity = 0.25;
    this.isEnabled = true;
    this._scene = scene;
    if (scene) scene._glowLayer = this;
  }
  dispose() {
    if (this._scene?._glowLayer === this) this._scene._glowLayer = null;
  }
}

class SSAO2RenderingPipeline { constructor() {} dispose() {} }

class DefaultRenderingPipeline {
  constructor(_name, _hdr, scene, cameras = []) {
    this._scene = scene;
    this._engine = scene?._engine;
    this._cam = cameras?.[0] || scene?.activeCamera || null;
    this._composer = null;
    this._renderPass = null;
    this._bloomPass = null;
    this._gradePass = null;
    this._outputPass = null;
    this._fxaaPass = null;
    this._samples = 0;
    this._builtForSamples = -1;
    const r = this._engine?._renderer;
    if (r) {
      r.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 0.96;
    }
    this.samples = 1;
    this.fxaaEnabled = true;
    this.bloomEnabled = true;
    this.bloomThreshold = 1.05;
    this.bloomWeight = 0.20;
    this.bloomKernel = 24;
    this.bloomScale = 0.5;
    this.sharpenEnabled = false;
    this.sharpen = { edgeAmount: 0.14, colorAmount: 1.0 };
    this.imageProcessingEnabled = true;
    this.imageProcessing = {
      toneMappingEnabled: true,
      toneMappingType: 1,
      exposure: 0.96,
      contrast: 1.12,
      colorCurvesEnabled: false,
      colorCurves: null,
      vignetteEnabled: false,
      vignetteWeight: 1.0,
    };
    if (scene) scene._pipeline = this;
  }
  _wantComposer() {
    // Bypass EffectComposer on balanced/performance (direct native WebGL2 MSAA + AgX = silky 35–60 FPS on Intel UHD!)
    if (!this._engine?._renderer || this._engine._qualityTier !== "high") return false;
    return !!(this.fxaaEnabled || this.bloomEnabled || this.sharpenEnabled || this._scene?._glowLayer?.intensity > 0.05);
  }
  _ensureComposer() {
    const renderer = this._engine?._renderer;
    if (!renderer) return null;
    const wantSamples = this._engine._composerSamples || 0;
    if (this._composer && this._builtForSamples === wantSamples) return this._composer;
    this._disposeComposer();
    const w = Math.max(1, window.innerWidth || renderer.domElement.clientWidth || 1280);
    const h = Math.max(1, window.innerHeight || renderer.domElement.clientHeight || 720);
    const pr = renderer.getPixelRatio();
    const maxSamples = renderer.capabilities?.isWebGL2 ? (renderer.capabilities?.maxSamples || 0) : 0;
    const samples = Math.min(wantSamples, maxSamples);
    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(w * pr)),
      Math.max(1, Math.floor(h * pr)),
      { type: THREE.HalfFloatType, samples }
    );
    const composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);

    const cam = this._cam?._cam || this._scene?.activeCamera?._cam;
    const renderPass = new RenderPass(this._scene._three, cam);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
      0.18,
      0.38,
      1.05
    );
    const gradePass = new ShaderPass(GradeVignetteShader);
    const outputPass = new OutputPass();
    const fxaaPass = new FXAAPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(gradePass);
    composer.addPass(outputPass);
    composer.addPass(fxaaPass);

    this._composer = composer;
    this._renderPass = renderPass;
    this._bloomPass = bloomPass;
    this._gradePass = gradePass;
    this._outputPass = outputPass;
    this._fxaaPass = fxaaPass;
    this._builtForSamples = wantSamples;
    this._samples = samples;
    this.resize(w, h, pr);
    return composer;
  }
  resize(w, h, pr) {
    if (!this._composer) return;
    this._composer.setPixelRatio(pr);
    this._composer.setSize(w, h);
    if (this._bloomPass) {
      this._bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    }
    if (this._gradePass?.uniforms?.uResolution) {
      this._gradePass.uniforms.uResolution.value.set(Math.max(1, w * pr), Math.max(1, h * pr));
    }
    if (this._fxaaPass?.material?.uniforms?.resolution) {
      this._fxaaPass.material.uniforms.resolution.value.set(1 / Math.max(1, w * pr), 1 / Math.max(1, h * pr));
    }
  }
  _render(scene, cam) {
    if (!this._wantComposer()) return false;
    const composer = this._ensureComposer();
    if (!composer) return false;
    this._renderPass.scene = scene._three;
    this._renderPass.camera = cam;

    // Subtle selective bloom (combines DefaultRenderingPipeline + GlowLayer cleanly without blowing whites)
    const glowInt = scene._glowLayer?.isEnabled ? (scene._glowLayer.intensity || 0) : 0;
    const bloomOn = this.bloomEnabled || glowInt > 0.05;
    this._bloomPass.enabled = bloomOn;
    if (bloomOn) {
      const base = this.bloomEnabled ? Math.min(0.28, (this.bloomWeight ?? 0.16) * 1.15) : 0;
      const gAdd = Math.min(0.20, glowInt * 0.30);
      this._bloomPass.strength = Math.max(0.05, Math.min(0.36, base + gAdd));
      this._bloomPass.threshold = Math.max(0.96, Math.min(1.8, this.bloomThreshold ?? 1.05));
      this._bloomPass.radius = 0.38;
    }

    // Drive filmic grading + sharpen + vignette from scene.imageProcessingConfiguration & ColorCurves
    const ipc = scene.imageProcessingConfiguration;
    const gu = this._gradePass.uniforms;
    const curves = ipc?.colorCurvesEnabled ? ipc.colorCurves : null;
    gu.uSat.value = Math.max(0.8, 1.08 + Math.max(-0.5, Math.min(0.32, (curves?.globalSaturation ?? 0) * 0.008)));
    gu.uContrast.value = Math.max(0.92, Math.min(1.28, ipc?.contrast ?? 1.12));
    gu.uSharpen.value = this.sharpenEnabled ? Math.min(0.22, (this.sharpen?.edgeAmount ?? 0.12) * 0.85) : 0.0;
    gu.uVigStrength.value = ipc?.vignetteEnabled ? Math.min(0.32, (ipc.vignetteWeight ?? 0.85) * 0.20) : 0.0;
    if (ipc?.vignetteColor) gu.uVigColor.value.setRGB(ipc.vignetteColor.r, ipc.vignetteColor.g, ipc.vignetteColor.b, THREE.SRGBColorSpace);
    const shSat = curves ? Math.max(0, Math.min(0.035, (curves.shadowsSaturation ?? 0) * 0.0012)) : 0.012;
    gu.uShadowTint.value.setRGB(shSat * 0.15, shSat * 0.48, shSat);

    // Use FXAA only when hardware MSAA is off (0 samples)
    this._fxaaPass.enabled = !!(this.fxaaEnabled && this._samples === 0);

    composer.render();
    return true;
  }
  _disposeComposer() {
    if (!this._composer) return;
    this._bloomPass?.dispose?.();
    this._gradePass?.dispose?.();
    this._outputPass?.dispose?.();
    this._fxaaPass?.dispose?.();
    this._composer.renderTarget1?.dispose?.();
    this._composer.renderTarget2?.dispose?.();
    this._composer.dispose?.();
    this._composer = null;
    this._renderPass = null;
    this._bloomPass = null;
    this._gradePass = null;
    this._outputPass = null;
    this._fxaaPass = null;
    this._builtForSamples = -1;
  }
  rebuild() {
    this._disposeComposer();
    if (this._wantComposer()) this._ensureComposer();
  }
  dispose() {
    this._disposeComposer();
    if (this._scene?._pipeline === this) this._scene._pipeline = null;
  }
}

// ── GLB Loading (GLTFLoader + SkeletonUtils + AnimationMixer) ───────────────
function wrapGLTFMat(threeMat, scene) {
  if (threeMat._bvMat) return threeMat._bvMat;
  const maxAniso = Math.min(_activeMaxAniso, 16);
  const maps = [threeMat.map, threeMat.normalMap, threeMat.roughnessMap, threeMat.metalnessMap, threeMat.emissiveMap, threeMat.aoMap];
  for (let i = 0; i < maps.length; i++) {
    if (maps[i] && maps[i].anisotropy < maxAniso) {
      maps[i].anisotropy = maxAniso;
      maps[i].needsUpdate = true;
    }
  }
  const initAlb = new THREE.Color();
  const initEm = new THREE.Color();
  if (threeMat.color) initAlb.copy(threeMat.color).convertLinearToSRGB();
  if (threeMat.emissive) initEm.copy(threeMat.emissive).convertLinearToSRGB();
  let _bumpWrap = threeMat.normalMap ? new BaseTex(threeMat.normalMap, "glbNrm") : null;
  let _metalWrap = threeMat.roughnessMap ? new BaseTex(threeMat.roughnessMap, "glbOrm") : null;
  let _alphaMode = threeMat.blending === THREE.AdditiveBlending ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE;
  let _unlit = false;
  let _savedColor = null;
  const _ccProxy = {
    get isEnabled() { return !!(threeMat.isMeshPhysicalMaterial && threeMat.clearcoat > 0.001); },
    set isEnabled(v) {
      if (threeMat.isMeshPhysicalMaterial) {
        threeMat.clearcoat = v ? Math.max(threeMat.clearcoat || 0, 0.2) : 0;
        threeMat.needsUpdate = true;
      }
    },
    get intensity() { return threeMat.isMeshPhysicalMaterial ? (threeMat.clearcoat || 0) : 0; },
    set intensity(v) { if (threeMat.isMeshPhysicalMaterial) threeMat.clearcoat = v; },
    get roughness() { return threeMat.isMeshPhysicalMaterial ? (threeMat.clearcoatRoughness ?? 0.3) : 0.3; },
    set roughness(v) { if (threeMat.isMeshPhysicalMaterial) threeMat.clearcoatRoughness = v; },
  };
  const wrap = {
    name: threeMat.name || "glbMat",
    uniqueId: _nextMatUid++,
    _mat: threeMat,
    _albedoTex: threeMat.map ? new BaseTex(threeMat.map, "glbAlb") : null,
    _emissiveTex: threeMat.emissiveMap ? new BaseTex(threeMat.emissiveMap, "glbEm") : null,
    _albedoColor: new Color3(initAlb.r, initAlb.g, initAlb.b),
    _emissiveColor: new Color3(initEm.r, initEm.g, initEm.b),
    isFrozen: false,
    clearCoat: _ccProxy,
    subSurface: { isTranslucencyEnabled: false, translucencyIntensity: 0, tintColor: Color3.White(), minimumThickness: 0, maximumThickness: 1, diffusionDistance: new Vector3(1, 1, 1) },
    get albedoTexture() { return this._albedoTex; },
    set albedoTexture(t) { this._albedoTex = t; threeMat.map = t?._tex || null; threeMat.needsUpdate = true; },
    get emissiveTexture() { return this._emissiveTex; },
    set emissiveTexture(t) { this._emissiveTex = t; threeMat.emissiveMap = t?._tex || null; threeMat.needsUpdate = true; },
    get bumpTexture() { return _bumpWrap; },
    set bumpTexture(t) { _bumpWrap = t; threeMat.normalMap = t?._tex || null; threeMat.needsUpdate = true; },
    get metallicTexture() { return _metalWrap; },
    set metallicTexture(t) {
      _metalWrap = t;
      threeMat.roughnessMap = t?._tex || null;
      threeMat.metalnessMap = t?._tex || null;
      threeMat.aoMap = t?._tex || null;
      threeMat.needsUpdate = true;
    },
    get albedoColor() { return this._albedoColor; },
    set albedoColor(c) { this._albedoColor = c; threeMat.color?.setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace); },
    get emissiveColor() { return this._emissiveColor; },
    set emissiveColor(c) { this._emissiveColor = c; threeMat.emissive?.setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace); },
    get roughness() { return threeMat.roughness ?? 0.5; },
    set roughness(v) { if (Number.isFinite(v)) threeMat.roughness = Math.max(0.04, Math.min(1, v)); },
    get metallic() { return threeMat.metalness ?? 0.0; },
    set metallic(v) { if (Number.isFinite(v)) threeMat.metalness = Math.max(0, Math.min(1, v)); },
    get environmentIntensity() { return threeMat.envMapIntensity ?? 1.0; },
    set environmentIntensity(v) { if (Number.isFinite(v)) threeMat.envMapIntensity = Math.max(0, Math.min(2.0, v)); },
    get alpha() { return threeMat.opacity ?? 1.0; },
    set alpha(v) {
      const nv = Math.max(0, Math.min(1, v));
      threeMat.opacity = nv;
      const wantTrans = nv < 0.995 || _alphaMode === Constants.ALPHA_ADD;
      if (threeMat.transparent !== wantTrans) { threeMat.transparent = wantTrans; threeMat.needsUpdate = true; }
    },
    get alphaMode() { return _alphaMode; },
    set alphaMode(v) {
      _alphaMode = v;
      threeMat.blending = v === Constants.ALPHA_ADD ? THREE.AdditiveBlending : THREE.NormalBlending;
      threeMat.transparent = v === Constants.ALPHA_ADD || (threeMat.opacity ?? 1) < 0.995;
      threeMat.needsUpdate = true;
    },
    get disableDepthWrite() { return !threeMat.depthWrite; },
    set disableDepthWrite(v) { threeMat.depthWrite = !v; },
    get unlit() { return _unlit; },
    set unlit(v) {
      _unlit = !!v;
      if (_unlit && threeMat.color) {
        if (!_savedColor) _savedColor = threeMat.color.clone();
        threeMat.color.setRGB(0, 0, 0);
      } else if (!_unlit && _savedColor) {
        threeMat.color.copy(_savedColor);
      }
      threeMat.needsUpdate = true;
    },
    get disableLighting() { return _unlit; },
    set disableLighting(v) { this.unlit = v; },
    get backFaceCulling() { return threeMat.side === THREE.FrontSide; },
    set backFaceCulling(v) { threeMat.side = v ? THREE.FrontSide : THREE.DoubleSide; },
    getClassName: () => "PBRMaterial",
    clone: (newName) => {
      const m2 = threeMat.clone();
      m2.name = newName || `${threeMat.name}_c`;
      _copyRimProps(threeMat, m2);
      return wrapGLTFMat(m2, scene);
    },
    freeze: () => { wrap.isFrozen = true; },
    unfreeze: () => { wrap.isFrozen = false; },
    markDirty: () => { threeMat.needsUpdate = true; },
    dispose: () => { threeMat.dispose?.(); },
    _sync: () => {},
  };
  threeMat._bvMat = wrap;
  return wrap;
}

function wrapGLTFIntoBabylonResult(gltf, scene, prefix = "") {
  const holder = new THREE.Group();
  holder.scale.z = -1;
  const wrapNode = new TransformNode(`${prefix}gltfRoot`, scene);
  wrapNode._obj.add(holder);
  holder.add(gltf.scene);

  const meshes = [];
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      // Opt-in shadow casting via addShadowCaster() so small plants/props never bloat shadow pass!
      o.castShadow = false;
      o.receiveShadow = true;
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((tm) => wrapGLTFMat(tm, scene));
      }
      const proxy = {
        name: o.name || "glbMesh",
        _obj: o,
        _isMesh: true,
        parent: o.parent ? { name: o.parent.name || "" } : null,
        isPickable: false,
        receiveShadows: true,
        get alwaysSelectAsActiveMesh() { return !o.frustumCulled; },
        set alwaysSelectAsActiveMesh(v) { o.frustumCulled = !v; },
        get isVisible() { return o.visible; },
        set isVisible(v) { o.visible = !!v; },
        setEnabled: (f) => { o.visible = !!f; },
        get material() { return o.material?._bvMat || null; },
        set material(v) { if (v?._mat) o.material = v._mat; },
        position: o.position,
        rotation: o.rotation,
        scaling: o.scale,
        getTotalVertices: () => o.geometry?.attributes?.position?.count || 0,
        computeWorldMatrix: (force) => o.updateMatrixWorld(!!force),
        refreshBoundingInfo: () => { o.geometry?.computeBoundingBox?.(); o.geometry?.computeBoundingSphere?.(); },
        getBoundingInfo: () => {
          o.updateMatrixWorld(true);
          const b = new THREE.Box3().setFromObject(o);
          return {
            boundingBox: {
              minimumWorld: new Vector3(b.min.x, b.min.y, -b.max.z),
              maximumWorld: new Vector3(b.max.x, b.max.y, -b.min.z),
            },
          };
        },
        freezeWorldMatrix: () => { o.updateMatrixWorld(true); o.matrixAutoUpdate = false; },
      };
      meshes.push(proxy);
    }
  });

  const mixer = gltf.animations?.length ? new THREE.AnimationMixer(gltf.scene) : null;
  if (mixer) scene._mixers.push(mixer);
  const animationGroups = (gltf.animations || []).map((clip) => {
    const action = mixer.clipAction(clip);
    const durFrames = Math.max(1, (clip.duration || 1) * 30);
    let _spd = 1.0;
    const ag = {
      name: clip.name || "anim",
      from: 0,
      to: durFrames,
      get speedRatio() { return _spd; },
      set speedRatio(v) { _spd = v; action.timeScale = v; },
      isPlaying: false,
      start: (loop = true, speed = 1.0) => {
        action.reset();
        action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
        action.clampWhenFinished = !loop;
        _spd = speed;
        action.timeScale = speed;
        action.play();
        ag.isPlaying = true;
      },
      play: (loop = true) => {
        // Resume without resetting action.time (preserves goToFrame phase offsets!)
        action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
        action.clampWhenFinished = !loop;
        action.timeScale = _spd;
        action.paused = false;
        if (!action.isRunning()) action.play();
        ag.isPlaying = true;
      },
      pause: () => { action.paused = true; ag.isPlaying = false; },
      stop: () => { action.stop(); ag.isPlaying = false; },
      reset: () => action.reset(),
      goToFrame: (frame) => { action.time = Math.max(0, (Number.isFinite(frame) ? frame : 0) / 30); },
      setWeightForAllAnimatables: (w) => {
        action.setEffectiveWeight(w);
        action.enabled = true;
      },
    };
    return ag;
  });

  wrapNode.getChildMeshes = () => meshes;
  wrapNode.getHierarchyBoundingVectors = () => {
    gltf.scene.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(holder);
    return { min: new Vector3(b.min.x, b.min.y, -b.max.z), max: new Vector3(b.max.x, b.max.y, -b.min.z) };
  };
  return { rootNode: wrapNode, meshes, animationGroups, _rawGltf: gltf, _holder: holder };
}

function loadGLTFContainer(rootUrl, filename, scene) {
  const url = `${rootUrl || ""}${filename || ""}`.replace(/\/+/g, "/").replace(":/", "://");
  let rawPromise = _gltfCache.get(url);
  if (!rawPromise) {
    rawPromise = new Promise((resolve, reject) => {
      gltfLoader.load(url, resolve, undefined, (err) => {
        _gltfCache.delete(url);
        reject(err);
      });
    });
    _gltfCache.set(url, rawPromise);
  }
  return rawPromise.then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const templateMeshes = [];
      const templateMats = [];
      const seenMats = new Set();
      gltf.scene.traverse((o) => {
        if (o.isMesh) {
          if (o.material) {
            const list = Array.isArray(o.material) ? o.material : [o.material];
            list.forEach((tm) => {
              if (!seenMats.has(tm)) { seenMats.add(tm); templateMats.push(wrapGLTFMat(tm, scene)); }
            });
          }
          templateMeshes.push({
            name: o.name || "tplMesh",
            _obj: o,
            getTotalVertices: () => o.geometry?.attributes?.position?.count || 0,
            computeWorldMatrix: (force) => o.updateMatrixWorld(!!force),
            refreshBoundingInfo: () => { o.geometry?.computeBoundingBox?.(); o.geometry?.computeBoundingSphere?.(); },
            getBoundingInfo: () => {
              o.updateMatrixWorld(true);
              const b = new THREE.Box3().setFromObject(o);
              return { boundingBox: { minimumWorld: new Vector3(b.min.x, b.min.y, b.min.z), maximumWorld: new Vector3(b.max.x, b.max.y, b.max.z) } };
            },
          });
        }
      });
      const container = {
        _gltf: gltf,
        meshes: templateMeshes,
        materials: templateMats,
        animationGroups: [],
        addAllToScene: () => {
          const r = wrapGLTFIntoBabylonResult(gltf, scene);
          container.meshes = r.meshes;
          container.animationGroups = r.animationGroups;
        },
        instantiateModelsToScene: (nameFn) => {
          const clonedScene = cloneSkinned(gltf.scene);
          const clonedGltf = { scene: clonedScene, animations: gltf.animations };
          const r = wrapGLTFIntoBabylonResult(clonedGltf, scene, nameFn ? nameFn("") : "");
          return { rootNodes: [r.rootNode], animationGroups: r.animationGroups, meshes: r.meshes };
        },
      };
      return container;
  });
}

const SceneLoader = {
  LoadAssetContainerAsync: (rootUrl, filename, scene) => loadGLTFContainer(rootUrl, filename, scene),
  ImportMeshAsync: (_meshNames, rootUrl, filename, scene) =>
    loadGLTFContainer(rootUrl, filename, scene).then((c) => {
      const r = wrapGLTFIntoBabylonResult(c._gltf, scene);
      return { meshes: [r.rootNode, ...r.meshes], animationGroups: r.animationGroups };
    }),
};

// ── Scene & Engine ───────────────────────────────────────────────────────────
class Scene {
  constructor(engine) {
    this._engine = engine;
    this._three = new THREE.Scene();
    this._worldGroup = new THREE.Group();
    this._worldGroup.name = "bvLHWorld";
    this._worldGroup.scale.set(1, 1, -1); // Exact LH → RH reflection (auto CW frontFace!)
    this._three.add(this._worldGroup);
    this._worldGroup.updateMatrixWorld(true);

    this.meshes = [];
    this._nodes = [];
    this.transformNodes = this._nodes;
    this._lights = [];
    this._shadowGens = [];
    this._materials = [];
    this._shaderMats = [];
    this._particles = [];
    this._mixers = [];
    this._quatNodes = [];
    this._beforeRender = [];
    this._pipeline = null;
    this._glowLayer = null;
    this._usesComposer = false;
    this._lastExposure = -1;
    this.autoClear = true;
    this.imageProcessingConfiguration = {
      toneMappingEnabled: true,
      toneMappingType: 1,
      exposure: 0.96,
      contrast: 1.12,
      colorCurvesEnabled: false,
      colorCurves: null,
      vignetteEnabled: false,
      vignetteWeight: 0.85,
      vignetteColor: new Color4(0.02, 0.03, 0.05, 1),
    };
    this.postProcessRenderPipelineManager = {
      detachCamerasFromRenderPipeline: () => {},
      attachCamerasToRenderPipeline: () => {},
    };
    this.onBeforeRenderObservable = { add: (cb) => this._beforeRender.push(cb) };
    this.clearColor = new Color4(0.055, 0.055, 0.055, 1.0);
    this.ambientColor = new Color3(0, 0, 0);
    this.fogMode = 0;
    this.fogColor = new Color3(0.75, 0.84, 0.94);
    this.fogDensity = 0.0;
    this._envTex = null;
    this._envIntensity = 0.48;
    this._three.environment = engine?._getDefaultEnv?.() || null;
    this._three.environmentIntensity = this._envIntensity;
    if (engine) engine._activeScene = this;
    this.activeCamera = null;
    this.skipPointerMovePicking = true;
    this.constantlyUpdateMeshUnderPointer = false;
    this.blockMaterialDirtyMechanism = false;
    this.performancePriority = 1;
    this.uid = Math.floor(Math.random() * 1e6);
    this._vpMatrix = new THREE.Matrix4();
    this._transformProxy = { _vp: this._vpMatrix, m: this._vpMatrix.elements };
  }
  get materials() { return this._materials; }
  get environmentIntensity() { return this._envIntensity; }
  set environmentIntensity(v) {
    const nv = Math.max(0, Math.min(2.0, Number.isFinite(v) ? v : 0.82));
    this._envIntensity = nv;
    this._three.environmentIntensity = nv;
  }
  get environmentTexture() { return this._envTex; }
  set environmentTexture(t) {
    this._envTex = t;
    // Preserve loaded real Poly Haven HDRI IBL when locked; only allow biome intensity updates!
    if (this._hdriEnvLocked) return;
    const conv = t
      ? (this._engine?._convolveEnvCube?.(t) || t._tex || null)
      : (this._engine?._getDefaultEnv?.() || null);
    this._three.environment = conv;
    this._three.environmentIntensity = this._envIntensity;
  }
  setShadowMapSize(sz) {
    for (let i = 0; i < this._shadowGens.length; i++) this._shadowGens[i].setShadowMapSize(sz);
  }
  getEngine() { return this._engine; }
  whenReadyAsync() { return Promise.resolve(); }
  registerBeforeRender(cb) { this._beforeRender.push(cb); }
  getActiveMeshes() {
    let n = 0;
    for (let i = 0; i < this.meshes.length; i++) if (this.meshes[i]._obj.visible) n++;
    return { length: n };
  }
  getTransformMatrix() {
    if (this.activeCamera) {
      this._vpMatrix.multiplyMatrices(this.activeCamera._cam.projectionMatrix, this.activeCamera._cam.matrixWorldInverse);
    }
    return this._transformProxy;
  }
  pick(x, y) {
    if (!this.activeCamera) { _pickHit.hit = false; _pickHit.pickedMesh = null; _pickHit.distance = 0; return _pickHit; }
    const rw = this._engine.getRenderWidth() || window.innerWidth;
    const rh = this._engine.getRenderHeight() || window.innerHeight;
    _pickNdc.set((x / rw) * 2 - 1, -(y / rh) * 2 + 1);
    _raycaster.setFromCamera(_pickNdc, this.activeCamera._cam);
    _pickTargets.length = 0;
    for (let i = 0; i < this.meshes.length; i++) {
      const m = this.meshes[i];
      if (m.isPickable && m._obj.visible) _pickTargets.push(m._obj);
    }
    const hits = _raycaster.intersectObjects(_pickTargets, false);
    if (!hits.length) { _pickHit.hit = false; _pickHit.pickedMesh = null; _pickHit.distance = 0; return _pickHit; }
    _pickHit.hit = true;
    _pickHit.pickedMesh = hits[0].object._bvWrap || null;
    _pickHit.distance = hits[0].distance;
    return _pickHit;
  }
  render() {
    if (this._engine?._contextLost) return;
    const dt = Math.min(0.05, Math.max(0.001, this._engine.getDeltaTime() * 0.001));
    for (let i = 0; i < this._beforeRender.length; i++) this._beforeRender[i]();

    const renderer = this._engine._renderer;
    const exp = this.imageProcessingConfiguration?.exposure;
    if (Number.isFinite(exp)) {
      const clampedExp = Math.max(0.65, Math.min(1.8, exp));
      if (Math.abs(clampedExp - this._lastExposure) > 0.001) {
        this._lastExposure = clampedExp;
        renderer.toneMappingExposure = clampedExp;
      }
    }

    _clearCol.setRGB(this.clearColor.r, this.clearColor.g, this.clearColor.b, THREE.SRGBColorSpace);
    renderer.setClearColor(_clearCol, this.clearColor.a ?? 1.0);
    if (this.fogMode === 2 && this.fogDensity > 0.0001) {
      _fogCol.setRGB(this.fogColor.r, this.fogColor.g, this.fogColor.b, THREE.SRGBColorSpace);
      if (!this._three.fog || !this._three.fog.isFogExp2) this._three.fog = new THREE.FogExp2(_fogCol.clone(), this.fogDensity);
      else { this._three.fog.color.copy(_fogCol); this._three.fog.density = this.fogDensity; }
    } else if (this._three.fog) {
      this._three.fog = null;
    }

    // Sync linear-output flag for raw Babylon ShaderMaterials before rendering!
    const willUseComposer = !!(this._pipeline && this._pipeline._wantComposer());
    this._usesComposer = willUseComposer;
    const linVal = willUseComposer ? 1.0 : 0.0;
    for (let i = 0; i < this._shaderMats.length; i++) {
      const sm = this._shaderMats[i];
      if (sm?._uniforms?.uBvLinearOut) sm._uniforms.uBvLinearOut.value = linVal;
    }

    for (let i = 0; i < this._materials.length; i++) {
      const mat = this._materials[i];
      if (mat && !mat._disposed && !mat.isFrozen) mat._sync?.();
    }
    for (let i = 0; i < this._lights.length; i++) this._lights[i]._sync?.();
    for (let i = 0; i < this._shadowGens.length; i++) this._shadowGens[i]._stepCadence();
    for (let i = 0; i < this._mixers.length; i++) this._mixers[i].update(dt);
    for (let i = 0; i < this._particles.length; i++) this._particles[i]._step(dt);
    for (let i = 0; i < this._quatNodes.length; i++) {
      const n = this._quatNodes[i];
      if (n._rotQuat) n._obj.quaternion.set(n._rotQuat.x, n._rotQuat.y, n._rotQuat.z, n._rotQuat.w);
    }

    if (this.activeCamera) {
      this.activeCamera._sync();
      if (!willUseComposer || !this._pipeline._render(this, this.activeCamera._cam)) {
        renderer.render(this._three, this.activeCamera._cam);
      }
    }
  }
  dispose() {
    this._pipeline?.dispose?.();
    this._pipeline = null;
    this._glowLayer?.dispose?.();
    this._glowLayer = null;
    for (let i = this._shadowGens.length - 1; i >= 0; i--) this._shadowGens[i]?.dispose?.();
    this._shadowGens.length = 0;
    for (let i = this._lights.length - 1; i >= 0; i--) {
      const l = this._lights[i]?._light;
      if (l) {
        l.shadow?.map?.dispose?.();
        l.target?.parent?.remove?.(l.target);
        l.parent?.remove?.(l);
      }
    }
    this._lights.length = 0;
    for (let i = this._particles.length - 1; i >= 0; i--) this._particles[i]?.dispose?.();
    for (let i = this.meshes.length - 1; i >= 0; i--) this.meshes[i]?.dispose?.();
    for (let i = this._materials.length - 1; i >= 0; i--) this._materials[i]?.dispose?.();
    this._nodes.length = 0;
    this._shaderMats.length = 0;
    this._quatNodes.length = 0;
    for (let i = 0; i < this._mixers.length; i++) this._mixers[i].stopAllAction?.();
    this._mixers.length = 0;
    this._envTex?.dispose?.();
    this._envTex = null;
    this._three.environment = null;
    this._three.fog = null;
    if (this._engine?._activeScene === this) this._engine._activeScene = null;
  }
  static FOGMODE_EXP2 = 2;
}

class Engine {
  constructor(canvas, antialias = true, options = {}) {
    this._canvas = canvas;
    this._renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !!antialias,
      alpha: false,
      powerPreference: options.powerPreference || "high-performance",
      preserveDrawingBuffer: !!options.preserveDrawingBuffer,
      stencil: !!options.stencil,
    });
    RectAreaLightUniformsLib.init();
    this._renderer.outputColorSpace = THREE.SRGBColorSpace;
    this._renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
    this._renderer.toneMappingExposure = 0.96;
    this._renderer.shadowMap.enabled = true;
    this._renderer.shadowMap.type = THREE.PCFShadowMap;
    this._renderer.shadowMap.autoUpdate = false;
    this._renderer.shadowMap.needsUpdate = true;
    const hwAniso = this._renderer.capabilities?.getMaxAnisotropy?.() || 4;
    this._hwMaxAniso = hwAniso;
    _activeMaxAniso = Math.min(8, hwAniso);
    this._qualityTier = "balanced";
    this._composerSamples = 0;
    this._pmrem = null;
    this._defaultEnvRT = null;
    this._activeScene = null;
    this._contextLost = false;
    this.webGLVersion = this._renderer.capabilities?.isWebGL2 ? 2 : 1;
    this.enableOfflineSupport = false;
    this._scaleLevel = 1.0;
    this._maxPixelRatio = 1.5;
    this._lastTs = performance.now();
    this._dtMs = 16.67;
    this._fps = 60;
    this._raf = 0;

    this._onCtxLost = (e) => {
      e.preventDefault();
      this._contextLost = true;
      console.warn("[BlackVault] WebGL context lost — awaiting restore");
    };
    this._onCtxRestored = () => {
      this._contextLost = false;
      this._pmrem?.dispose?.();
      this._pmrem = null;
      this._defaultEnvRT?.dispose?.();
      this._defaultEnvRT = null;
      const sc = this._activeScene;
      if (sc) {
        if (sc._envTex) {
          sc._envTex._pmremRT?.dispose?.();
          sc._envTex._pmremRT = null;
          sc._envTex._envTex = null;
          sc._three.environment = this._convolveEnvCube(sc._envTex) || this._getDefaultEnv();
        } else {
          sc._three.environment = this._getDefaultEnv();
        }
        sc._pipeline?.rebuild?.();
        for (let i = 0; i < sc._shadowGens.length; i++) sc._shadowGens[i].markDirty?.();
      }
      this._renderer.shadowMap.needsUpdate = true;
      console.info("[BlackVault] WebGL context restored");
    };
    canvas?.addEventListener("webglcontextlost", this._onCtxLost, false);
    canvas?.addEventListener("webglcontextrestored", this._onCtxRestored, false);
    this.resize();
  }
  _getPMREM() {
    if (!this._pmrem && THREE.PMREMGenerator) {
      try {
        this._pmrem = new THREE.PMREMGenerator(this._renderer);
        this._pmrem.compileCubemapShader?.();
        this._pmrem.compileEquirectangularShader?.();
      } catch {
        this._pmrem = null;
      }
    }
    return this._pmrem;
  }
  _getDefaultEnv() {
    if (this._defaultEnvRT?.texture) return this._defaultEnvRT.texture;
    const pmrem = this._getPMREM();
    if (!pmrem) return null;
    try {
      const envScene = new RoomEnvironment();
      this._defaultEnvRT = pmrem.fromScene(envScene, 0.04);
      envScene.dispose?.();
      return this._defaultEnvRT.texture;
    } catch {
      return null;
    }
  }
  _convolveEnvCube(baseTex) {
    if (!baseTex?._tex) return null;
    if (baseTex._envTex) return baseTex._envTex;
    if (!baseTex._tex.isCubeTexture) return baseTex._tex;
    const pmrem = this._getPMREM();
    if (!pmrem) return this._getDefaultEnv() || baseTex._tex;
    try {
      const rt = pmrem.fromCubemap(baseTex._tex);
      baseTex._pmremRT = rt;
      baseTex._envTex = rt.texture;
      return rt.texture;
    } catch (err) {
      console.warn("[BlackVault] PMREM cube convolution fell back to RoomEnvironment:", err);
      return this._getDefaultEnv() || baseTex._tex;
    }
  }
  getCaps() {
    const gl = this._renderer.getContext?.();
    const isGL2 = !!this._renderer.capabilities?.isWebGL2;
    return {
      webGLVersion: isGL2 ? 2 : 1,
      maxAnisotropy: this._hwMaxAniso || _activeMaxAniso,
      maxSamples: isGL2 ? (this._renderer.capabilities?.maxSamples || 0) : 0,
      textureFloatRender: isGL2 && !!(gl?.getExtension?.("EXT_color_buffer_float") || gl?.getExtension?.("EXT_color_buffer_half_float")),
      textureFloatLinearFiltering: isGL2 && !!(gl?.getExtension?.("OES_texture_float_linear") || isGL2),
    };
  }
  getMaxAnisotropy() { return _activeMaxAniso; }
  setQualityTier(tier = "balanced") {
    const t = tier === "high" || tier === "performance" ? tier : "balanced";
    if (t === this._qualityTier) return;
    const prevTier = this._qualityTier;
    this._qualityTier = t;
    if (t === "high") {
      this._maxPixelRatio = 1.75;
      this._composerSamples = 4;
      _activeMaxAniso = Math.min(16, this._hwMaxAniso || 8);
    } else if (t === "performance") {
      this._maxPixelRatio = 1.0;
      this._composerSamples = 0;
      _activeMaxAniso = Math.min(4, this._hwMaxAniso || 4);
    } else {
      this._maxPixelRatio = 1.25;
      this._composerSamples = 0;
      _activeMaxAniso = Math.min(8, this._hwMaxAniso || 4);
    }
    // Only allocate/rebuild EffectComposer when entering/leaving "high" (prevents BA <-> PF stall!)
    if (t === "high" || prevTier === "high") {
      if (t === "high") this._activeScene?._pipeline?.rebuild?.();
      else this._activeScene?._pipeline?._disposeComposer?.();
    }
    this.resize();
  }
  setMaxPixelRatio(pr) {
    const npr = Math.max(0.5, Math.min(2.0, Number.isFinite(pr) ? pr : 1.5));
    if (Math.abs(npr - this._maxPixelRatio) < 0.005) return;
    this._maxPixelRatio = npr;
    this.resize();
  }
  setHardwareScalingLevel(lvl) {
    const nl = Math.max(0.5, Math.min(2.5, lvl || 1.0));
    const prevLvl = this._scaleLevel;
    this._scaleLevel = nl;
    let tierChanged = false;
    if (nl >= 1.3 && this._qualityTier !== "performance") {
      if (this._qualityTier === "high") this._activeScene?._pipeline?._disposeComposer?.();
      this._qualityTier = "performance";
      tierChanged = true;
    } else if (nl <= 1.05 && this._qualityTier === "performance") {
      this._qualityTier = "balanced";
      tierChanged = true;
    }
    if (tierChanged || Math.abs(nl - prevLvl) > 0.005) this.resize();
  }
  getHardwareScalingLevel() { return this._scaleLevel; }
  resize() {
    const w = Math.max(1, window.innerWidth || this._canvas.clientWidth || 1280);
    const h = Math.max(1, window.innerHeight || this._canvas.clientHeight || 720);
    const pr = Math.max(0.5, Math.min(this._maxPixelRatio, (window.devicePixelRatio || 1) / this._scaleLevel));
    this._renderer.setPixelRatio(pr);
    this._renderer.setSize(w, h, false);
    const cam = this._activeScene?.activeCamera?._cam;
    if (cam) {
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    }
    this._activeScene?._pipeline?.resize?.(w, h, pr);
  }
  getRenderWidth() { return this._renderer.domElement.width || window.innerWidth || 1280; }
  getRenderHeight() { return this._renderer.domElement.height || window.innerHeight || 720; }
  getDeltaTime() { return this._dtMs; }
  getFps() { return this._fps; }
  runRenderLoop(cb) {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._lastTs = performance.now();
    const tick = (now) => {
      this._raf = requestAnimationFrame(tick);
      const dt = Math.max(1, Math.min(100, now - this._lastTs));
      this._lastTs = now;
      this._dtMs = dt;
      this._fps = this._fps * 0.85 + (1000 / dt) * 0.15;
      cb();
    };
    this._raf = requestAnimationFrame(tick);
  }
  dispose() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._canvas?.removeEventListener("webglcontextlost", this._onCtxLost);
    this._canvas?.removeEventListener("webglcontextrestored", this._onCtxRestored);
    this._defaultEnvRT?.dispose?.();
    this._defaultEnvRT = null;
    this._pmrem?.dispose?.();
    this._pmrem = null;
    _softParticleTex?.dispose?.();
    _softParticleTex = null;
    this._renderer.dispose();
  }
  static Version = `Three.js r${THREE.REVISION}`;
}

// ── Install onto window.BABYLON ──────────────────────────────────────────────
export function installThreeAsBabylon() {
  const api = {
    Engine,
    Scene,
    Color3,
    Color4,
    Vector3,
    Quaternion,
    Matrix,
    Plane,
    Constants,
    Texture: TextureConsts,
    VertexBuffer,
    VertexData,
    Effect,
    Light: { FALLOFF_STANDARD: 0 },
    TransformNode,
    Mesh,
    MeshBuilder,
    StandardMaterial,
    PBRMaterial,
    ShaderMaterial,
    DynamicTexture,
    RawCubeTexture,
    MirrorTexture,
    FreeCamera,
    HemisphericLight,
    DirectionalLight,
    PointLight,
    SpotLight,
    ShadowGenerator,
    CascadedShadowGenerator,
    ParticleSystem,
    GlowLayer,
    ColorCurves,
    DefaultRenderingPipeline,
    SSAO2RenderingPipeline,
    ImageProcessingConfiguration: { TONEMAPPING_ACES: 1 },
    ScenePerformancePriority: { Intermediate: 1 },
    SceneLoader,
    LoadAssetContainerAsync: (filename, scene, opts = {}) => loadGLTFContainer(opts.rootUrl || "", filename, scene),
    ImportMeshAsync: (filename, scene, opts = {}) =>
      loadGLTFContainer(opts.rootUrl || "", filename, scene).then((c) => {
        const r = wrapGLTFIntoBabylonResult(c._gltf, scene);
        return { meshes: [r.rootNode, ...r.meshes], animationGroups: r.animationGroups };
      }),
    bvMergeMeshesByMaterial,
    loadHDRIEnvironment: (scene, url, opts = {}) => new Promise((resolve, reject) => {
      if (!scene?._three || !scene?._engine?._renderer) { resolve(null); return; }
      const loader = new RGBELoader();
      loader.load(url, (hdrTex) => {
        try {
          hdrTex.mapping = THREE.EquirectangularReflectionMapping;
          const pmrem = new THREE.PMREMGenerator(scene._engine._renderer);
          pmrem.compileEquirectangularShader();
          const envRT = pmrem.fromEquirectangular(hdrTex);
          pmrem.dispose();
          scene._three.environment = envRT.texture;
          scene._three.environmentIntensity = opts.envIntensity ?? 0.92;
          if (opts.setBackground !== false) {
            scene._three.background = hdrTex;
            scene._three.backgroundIntensity = opts.bgIntensity ?? 0.88;
            scene._three.backgroundBlurriness = opts.bgBlur ?? 0.0;
            if (Number.isFinite(opts.rotationY)) {
              scene._three.backgroundRotation = new THREE.Euler(0, opts.rotationY, 0);
              scene._three.environmentRotation = new THREE.Euler(0, opts.rotationY, 0);
            }
          }
          scene._hdriEnvLocked = true;
          scene._hdriRT = envRT;
          // Hide synthetic procedural sky dome so real Poly Haven HDRI shines cleanly!
          const sky = scene._three.getObjectByName("daySkyDome");
          if (sky) sky.visible = false;
          console.info(`[BlackVault HDRI] Loaded real golden-hour HDRI: ${url}`);
          resolve(envRT.texture);
        } catch (err) {
          console.warn("[BlackVault HDRI] PMREM setup failed:", err);
          resolve(null);
        }
      }, undefined, (err) => {
        console.warn("[BlackVault HDRI] Failed to fetch HDRI:", url, err);
        reject(err);
      });
    }),
    __isThreeR188: true,
    THREE,
  };
  window.BABYLON = api;
  window.THREE = THREE;
  console.info(`[BlackVault] Engine initialized on Three.js r${THREE.REVISION} (0.188.0)`);
  return api;
}

export { THREE };
