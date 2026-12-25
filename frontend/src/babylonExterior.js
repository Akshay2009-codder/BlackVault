// BlackVault — Real Daytime 5-Floor Corporate Research Tower & Sunlit Campus (Babylon.js)
// Bright morning sky dome with cumulus clouds & Mie sun halo, realistic limestone/charcoal/brass
// architectural cladding, sky-blue reflective Low-E curtain walls, lush green campus landscaping,
// turquoise reflecting pools, sunlit surrounding skyline, and glass panorama elevator.
// Entire `exteriorRoot` is disabled indoors for 0 FPS overhead.

import { makeMarqueeTexture, makeContactShadowTexture } from "./officeHQ.js";
import { synthPBRPack, applyBabylonPBR, enableSubsurfaceScattering, attachFresnelRim, createPlanarMirror } from "./pbrSynth.js";
import { buildLayeredTerrainBabylon, buildInstancedDensityBabylon, buildCausticOverlayBabylon } from "./worldEngine.js";
import { buildInstancedContactShadowsBabylon, buildVolumetricGodRaysBabylon } from "./lightingEngine.js";

const B = window.BABYLON;

export const EXT_FLOOR_H = 8.4;
export const EXT_FLOOR_COUNT = 5;
export const EXT_TOWER_H = 45.2;
const TOWER_X = 14.28;
const TOWER_Z0 = -8.28;
const TOWER_Z1 = 30.28;
const MID_Z = (TOWER_Z0 + TOWER_Z1) / 2;
const TOWER_D = TOWER_Z1 - TOWER_Z0;
const FLOOR_ACCENTS = ["#FFD400", "#D97706", "#0284C7", "#E11D48", "#7C3AED"];

function makeDaySkyShader(scene) {
  B.Effect.ShadersStore["bvDaySkyVertexShader"] = `
    precision highp float;
    attribute vec3 position;
    uniform mat4 worldViewProjection;
    varying vec3 vLocalDir;
    void main() {
      vLocalDir = normalize(position);
      gl_Position = worldViewProjection * vec4(position, 1.0);
    }
  `;
  B.Effect.ShadersStore["bvDaySkyFragmentShader"] = `
    precision highp float;
    uniform float uTime;
    varying vec3 vLocalDir;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    float vnoise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    float fbm(vec2 p) {
      float v = 0.0; float a = 0.5;
      mat2 rot = mat2(0.877, 0.479, -0.479, 0.877);
      for (int i = 0; i < 4; i++) {
        v += a * vnoise(p);
        p = rot * p * 2.04 + vec2(11.3, 27.9);
        a *= 0.5;
      }
      return v;
    }
    void main() {
      vec3 d = normalize(vLocalDir);
      float h = clamp(d.y, 0.0, 1.0);
      vec3 zenith = vec3(0.16, 0.41, 0.72);
      vec3 mid    = vec3(0.42, 0.66, 0.88);
      vec3 horiz  = vec3(0.88, 0.92, 0.96);
      vec3 col = mix(horiz, mid, smoothstep(0.0, 0.28, h));
      col = mix(col, zenith, smoothstep(0.24, 0.90, h));

      // Bright golden morning sun disk & soft atmospheric scattering halo
      vec3 sunDir = normalize(vec3(0.54, 0.42, -0.72));
      float sd = max(dot(d, sunDir), 0.0);
      col += vec3(1.0, 0.93, 0.78) * pow(sd, 14.0) * 0.34;
      col += vec3(1.0, 0.98, 0.90) * smoothstep(0.9962, 0.9993, sd) * 1.15;

      // Soft sunlit 4-octave rotated fBM cumulus cloud bands drifting smoothly overhead
      if (d.y > 0.04) {
        vec2 cuv = d.xz / (d.y + 0.16) * 1.25 + vec2(uTime * 0.010, uTime * 0.004);
        float c = fbm(cuv + vec2(fbm(cuv * 0.55) * 0.35));
        float mask = smoothstep(0.47, 0.76, c) * smoothstep(0.04, 0.22, d.y) * smoothstep(0.96, 0.42, d.y);
        vec3 cloudCol = mix(vec3(0.84, 0.89, 0.95), vec3(1.0, 0.99, 0.96), smoothstep(0.45, 0.80, c) * 0.75 + pow(sd, 2.0) * 0.25);
        col = mix(col, cloudCol, mask * 0.68);
      }
      gl_FragColor = vec4(col, 1.0);
    }
  `;
  const mat = new B.ShaderMaterial(
    "bvDaySkyMat",
    scene,
    { vertex: "bvDaySky", fragment: "bvDaySky" },
    { attributes: ["position"], uniforms: ["worldViewProjection", "uTime"] }
  );
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.setFloat("uTime", 0);
  return mat;
}

// Realistic daytime Low-E architectural sky-reflecting office window texture
function makeDayGlassTex(scene, name, uScale = 3, vScale = 1) {
  const tex = new B.DynamicTexture(name, { width: 512, height: 192 }, scene, true);
  const ctx = tex.getContext();
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 192);
  skyGrad.addColorStop(0.0, "#4E7EA8");
  skyGrad.addColorStop(0.55, "#8AB4D6");
  skyGrad.addColorStop(1.0, "#35495C");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 512, 192);

  for (let col = 0; col < 10; col++) {
    const x = col * 50;
    // Crisp dark anodized vertical mullion
    ctx.fillStyle = "#20242C";
    ctx.fillRect(x, 0, 6, 192);
    // Subtle sunlit diagonal reflection sheen across alternate bays
    const h = ((col * 37 + name.length * 13) % 10);
    if (h > 4) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
      ctx.beginPath();
      ctx.moveTo(x + 8, 0); ctx.lineTo(x + 30, 0); ctx.lineTo(x + 18, 192); ctx.lineTo(x + 6, 192);
      ctx.closePath(); ctx.fill();
    }
    // Hint of warm architectural office ceiling interior inside glass
    ctx.fillStyle = "rgba(255, 246, 224, 0.18)";
    ctx.fillRect(x + 10, 16, 32, 10);
    // Subtle lower interior desk shadow line
    ctx.fillStyle = "rgba(22, 30, 42, 0.28)";
    ctx.fillRect(x + 6, 134, 44, 58);
  }
  tex.uScale = uScale; tex.vScale = vScale;
  tex.update();
  return tex;
}

function makeDaySkylineTex(scene) {
  const tex = new B.DynamicTexture("bvDaySkylineTex", { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#C8D0D8"; ctx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 10; r++) {
    ctx.fillStyle = "#AEB8C4"; ctx.fillRect(0, r * 51, 512, 8);
    for (let c = 0; c < 10; c++) {
      ctx.fillStyle = (r + c) % 3 === 0 ? "#6C95B8" : "#557A9B";
      ctx.fillRect(c * 51 + 6, r * 51 + 12, 39, 32);
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(c * 51 + 8, r * 51 + 14, 14, 28);
    }
  }
  tex.uScale = 1; tex.vScale = 2;
  tex.update();
  return tex;
}

function makeLimestonePlazaTex(scene) {
  const tex = new B.DynamicTexture("bvDayPlaza", { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#CBC5BA"; ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const sh = ((r * 7 + c * 11) % 5) * 4;
    ctx.fillStyle = `rgb(${198 + sh},${193 + sh},${183 + sh})`;
    ctx.fillRect(c * 64 + 2, r * 64 + 2, 60, 60);
  }
  ctx.strokeStyle = "rgba(92, 88, 82, 0.35)"; ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  tex.uScale = 18; tex.vScale = 22;
  tex.update();
  return tex;
}

function makeLawnTex(scene) {
  const tex = new B.DynamicTexture("bvDayLawn", { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#4F7E44"; ctx.fillRect(0, 0, 256, 256);
  // Subtle crisp stadium-style sunlit mowing stripes (no noisy grain!)
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? "rgba(116,164,86,0.22)" : "rgba(38,68,36,0.14)";
    ctx.fillRect(x, 0, 32, 256);
  }
  tex.uScale = 16; tex.vScale = 16;
  tex.update();
  return tex;
}

function makeHelipadTexture(scene) {
  const tex = new B.DynamicTexture("bvDayHelipad", { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#2E333C"; ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = "#FFD400"; ctx.lineWidth = 18;
  ctx.beginPath(); ctx.arc(256, 256, 206, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#F2EDE4"; ctx.lineWidth = 6; ctx.setLineDash([20, 16]);
  ctx.beginPath(); ctx.arc(256, 256, 170, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#F2EDE4";
  ctx.fillRect(174, 146, 36, 220); ctx.fillRect(302, 146, 36, 220); ctx.fillRect(174, 238, 164, 36);
  tex.update();
  return tex;
}

function makeSideSignTexture(scene) {
  const tex = new B.DynamicTexture("bvDaySideSign", { width: 1024, height: 192 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#161920"; ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = "#FFD400";
  ctx.fillRect(0, 0, 1024, 10); ctx.fillRect(0, 182, 1024, 10);
  ctx.textAlign = "center";
  ctx.font = "900 84px 'Archivo', sans-serif";
  ctx.fillStyle = "#F2EDE4"; ctx.fillText("BLACK", 370, 114);
  ctx.fillStyle = "#FFD400"; ctx.fillText("VAULT", 662, 114);
  ctx.font = "700 22px 'JetBrains Mono', monospace";
  ctx.fillStyle = "rgba(242,237,228,0.82)";
  ctx.fillText("5-FLOOR AI RESEARCH TOWER  ·  LIFT ACCESS", 512, 158);
  tex.update();
  return tex;
}

function mergeExteriorByMaterial(root, skipSet) {
  root.computeWorldMatrix(true);
  const buckets = new Map();
  const kids = root.getChildMeshes(false);
  for (let i = 0; i < kids.length; i++) {
    const m = kids[i];
    if (!m || !m.material || skipSet.has(m) || m.hasThinInstances || m.getTotalVertices() === 0) continue;
    if (m.material.getClassName && m.material.getClassName() === "ShaderMaterial") continue;
    if (!m.isVerticesDataPresent || !m.isVerticesDataPresent(B.VertexBuffer.UVKind)) continue;
    let p = m.parent;
    const chain = [];
    while (p) { chain.push(p); p = p.parent; }
    for (let k = chain.length - 1; k >= 0; k--) chain[k].computeWorldMatrix(true);
    m.computeWorldMatrix(true);
    const isTrans = (m.material.alpha !== undefined && m.material.alpha < 0.99);
    const key = `${m.material.uniqueId}|${isTrans ? 1 : 0}`;
    let list = buckets.get(key);
    if (!list) { list = []; buckets.set(key, list); }
    list.push(m);
  }
  buckets.forEach((list) => {
    if (list.length < 2) return;
    const mat = list[0].material;
    list.forEach((m) => { m.setParent(null); m.computeWorldMatrix(true); });
    try {
      const merged = B.Mesh.MergeMeshes(list, true, true, undefined, false, false);
      if (merged) {
        merged.name = `extMerged_${mat.name}`;
        merged.material = mat;
        merged.receiveShadows = false;
        merged.isPickable = false;
        merged.parent = root;
        merged.freezeWorldMatrix();
      }
    } catch {
      list.forEach((m) => { m.parent = root; });
    }
  });
}

function addBox(scene, parent, name, w, h, d, x, y, z, mat) {
  const m = B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
  m.position.set(x, y, z); m.material = mat; m.receiveShadows = false; m.isPickable = false; m.parent = parent;
  return m;
}

function addDayTree(scene, parent, trunkMat, leafA, leafB, x, z, s = 1.0) {
  const trunk = B.MeshBuilder.CreateCylinder("extTr", { diameterTop: 0.22 * s, diameterBottom: 0.36 * s, height: 3.4 * s, tessellation: 8 }, scene);
  trunk.position.set(x, 1.7 * s, z); trunk.material = trunkMat; trunk.isPickable = false; trunk.parent = parent;
  [[0, 4.1, 0, 2.7], [0.95, 3.6, 0.55, 1.9], [-0.9, 3.7, 0.45, 2.0], [0.45, 3.6, -0.85, 1.9], [0.1, 5.2, 0, 1.9]].forEach(([cx, cy, cz, d], i) => {
    const lf = B.MeshBuilder.CreateSphere("extCr", { diameter: d * s, segments: 7 }, scene);
    lf.position.set(x + cx * s, cy * s, z + cz * s);
    lf.scaling.set(1.12, 0.82, 1.08);
    lf.material = i % 2 === 0 ? leafA : leafB;
    lf.isPickable = false; lf.parent = parent;
  });
}

function addDayCar(scene, parent, darkMat, winMat, chromeMat, paintMat, x, z, rotY = 0) {
  const g = new B.TransformNode("extCar", scene);
  g.position.set(x, 0, z); g.rotation.y = rotY; g.parent = parent;
  addBox(scene, g, "cBody", 1.92, 0.60, 4.5, 0, 0.64, 0, paintMat);
  addBox(scene, g, "cCab", 1.66, 0.50, 2.25, 0, 1.16, -0.14, winMat);
  addBox(scene, g, "cRoof", 1.60, 0.08, 1.85, 0, 1.42, -0.14, paintMat);
  addBox(scene, g, "cTrim", 1.96, 0.08, 4.54, 0, 0.42, 0, chromeMat);
  [[-0.92, -1.35], [0.92, -1.35], [-0.92, 1.35], [0.92, 1.35]].forEach(([wx, wz]) => {
    const wh = B.MeshBuilder.CreateCylinder("cWh", { diameter: 0.66, height: 0.24, tessellation: 12 }, scene);
    wh.rotation.z = Math.PI / 2; wh.position.set(wx, 0.33, wz); wh.material = darkMat; wh.isPickable = false; wh.parent = g;
    const rim = B.MeshBuilder.CreateCylinder("cRim", { diameter: 0.40, height: 0.26, tessellation: 10 }, scene);
    rim.rotation.z = Math.PI / 2; rim.position.set(wx, 0.33, wz); rim.material = chromeMat; rim.isPickable = false; rim.parent = g;
  });
}

export function buildBlackVaultExterior(scene, mats) {
  const root = new B.TransformNode("exteriorRoot", scene);
  const skipSet = new Set();
  const beacons = [];
  const movingCars = [];

  // Crisp Clear Blue Daytime Sky Dome with Cumulus Clouds & Sun Halo
  const skyMat = makeDaySkyShader(scene);
  const skyDome = B.MeshBuilder.CreateSphere("extSkyDome", { diameter: 560, segments: 24 }, scene);
  skyDome.material = skyMat; skyDome.position.set(0, 0, 12); skyDome.isPickable = false; skyDome.parent = root;
  skipSet.add(skyDome);

  // Realistic Daytime Architectural PBR Materials (balanced exposure — zero blown-out white!)
  const limestoneMat = new B.PBRMaterial("extLimestone", scene);
  applyBabylonPBR(scene, limestoneMat, synthPBRPack("concrete", { size: 128, baseHex: "#B8B0A3", tiles: 2, roughness: 0.78, metallic: 0.03, normalStrength: 1.6, seed: 301 }), { uScale: 6, vScale: 2, normalLevel: 0.35, aoStrength: 0.65, aniso: 4 });

  const charcoalMat = new B.PBRMaterial("extCharcoal", scene);
  applyBabylonPBR(scene, charcoalMat, synthPBRPack("concrete", { size: 128, baseHex: "#2F3540", tiles: 2, roughness: 0.56, metallic: 0.24, normalStrength: 1.6, seed: 302 }), { uScale: 6, vScale: 2, normalLevel: 0.32, aoStrength: 0.65, aniso: 4 });

  const asphaltMat = new B.PBRMaterial("extAsphaltDay", scene);
  applyBabylonPBR(scene, asphaltMat, synthPBRPack("asphalt", { size: 128, baseHex: "#2E333B", roughness: 0.88, metallic: 0.03, normalStrength: 2.4, seed: 303 }), { uScale: 16, vScale: 16, normalLevel: 0.48, aoStrength: 0.70, aniso: 4 });

  const lawnMat = new B.PBRMaterial("extLawnDay", scene);
  applyBabylonPBR(scene, lawnMat, synthPBRPack("lawn", { size: 128, baseHex: "#3C703F", normalStrength: 2.4, seed: 304 }), { uScale: 24, vScale: 24, normalLevel: 0.48, aoStrength: 0.68, aniso: 4 });

  const plazaMat = new B.PBRMaterial("extPlazaDay", scene);
  applyBabylonPBR(scene, plazaMat, synthPBRPack("tileGrid", { size: 128, baseHex: "#968F84", groutHex: "#514C46", tiles: 4, groutWidth: 0.016, roughness: 0.74, metallic: 0.04, normalStrength: 1.8, seed: 305 }), { uScale: 14, vScale: 12, normalLevel: 0.40, aoStrength: 0.70, aniso: 4 });

  const poolWaterMat = new B.PBRMaterial("extPoolDay", scene);
  poolWaterMat.albedoColor = B.Color3.FromHexString("#1F88A8"); poolWaterMat.roughness = 0.06; poolWaterMat.metallic = 0.74;
  attachFresnelRim(poolWaterMat, "#E0F2FE", 2.8, 0.38);
  const poolMirror = createPlanarMirror(scene, poolWaterMat, {
    name: "extPoolMirror", resolution: 256, planeY: 0.25, level: 0.26, blurKernel: 16, refreshRate: 0,
  });

  const glassShaftMat = new B.PBRMaterial("extLiftGlassDay", scene);
  glassShaftMat.albedoColor = B.Color3.FromHexString("#CBE6F8");
  glassShaftMat.alpha = 0.36; glassShaftMat.roughness = 0.05; glassShaftMat.metallic = 0.48;
  attachFresnelRim(glassShaftMat, "#E0F2FE", 2.6, 0.50);

  const dayWinTex = makeDayGlassTex(scene, "extDayGlass", 3, 1);
  const dayWinMat = new B.StandardMaterial("extDayWinMat", scene);
  dayWinMat.diffuseTexture = dayWinTex;
  dayWinMat.emissiveTexture = dayWinTex;
  dayWinMat.emissiveColor = new B.Color3(0.28, 0.30, 0.34);

  const skyWinTex = makeDaySkylineTex(scene);
  const skyWinMat = new B.StandardMaterial("extDaySkyWin", scene);
  skyWinMat.diffuseTexture = skyWinTex;
  skyWinMat.emissiveColor = new B.Color3(0.14, 0.16, 0.19);

  const leafBright = enableSubsurfaceScattering(new B.PBRMaterial("extLeafB", scene), "#8AE67E", 0.78);
  leafBright.albedoColor = B.Color3.FromHexString("#528F46"); leafBright.roughness = 0.72;
  const leafRich = enableSubsurfaceScattering(new B.PBRMaterial("extLeafR", scene), "#5CCB6E", 0.68);
  leafRich.albedoColor = B.Color3.FromHexString("#356E37"); leafRich.roughness = 0.76;
  const barkMat = new B.PBRMaterial("extBark", scene);
  applyBabylonPBR(scene, barkMat, synthPBRPack("walnut", { size: 128, baseHex: "#5C4634", slats: 10, roughness: 0.90, metallic: 0.0, normalStrength: 4.5, seed: 309 }), { uScale: 2, vScale: 2, normalLevel: 1.0 });

  const yellowAccent = new B.PBRMaterial("extYelDay", scene);
  yellowAccent.albedoColor = B.Color3.FromHexString("#FFD400"); yellowAccent.roughness = 0.32; yellowAccent.metallic = 0.18;

  const redBeaconMat = new B.PBRMaterial("extBeaconDay", scene);
  redBeaconMat.albedoColor = B.Color3.FromHexString("#E11D48");
  redBeaconMat.emissiveColor = B.Color3.FromHexString("#E11D48").scale(0.85);

  const carWhite = new B.PBRMaterial("extCarWhite", scene);
  carWhite.albedoColor = B.Color3.FromHexString("#EDEBE6"); carWhite.roughness = 0.22; carWhite.metallic = 0.42;
  const carNavy = new B.PBRMaterial("extCarNavy", scene);
  carNavy.albedoColor = B.Color3.FromHexString("#1F3249"); carNavy.roughness = 0.22; carNavy.metallic = 0.65;
  const carSilver = new B.PBRMaterial("extCarSilv", scene);
  carSilver.albedoColor = B.Color3.FromHexString("#B7BEC7"); carSilver.roughness = 0.20; carSilver.metallic = 0.72;
  const carWin = new B.PBRMaterial("extCarWin", scene);
  carWin.albedoColor = B.Color3.FromHexString("#26394D"); carWin.roughness = 0.08; carWin.metallic = 0.80;

  const toFreeze = [limestoneMat, charcoalMat, asphaltMat, lawnMat, plazaMat, glassShaftMat, dayWinMat, skyWinMat, barkMat, yellowAccent, carWhite, carNavy, carSilver, carWin];

  // Manicured Sunlit Campus Lawn, Limestone Plaza & Arrival Boulevard (clean vertical stacking — zero z-fighting!)
  addBox(scene, root, "extLawn", 180, 0.20, 180, 0, -0.22, 12, lawnMat);
  addBox(scene, root, "extPlazaDeck", 92, 0.14, 124, 0, -0.05, 12, plazaMat);
  addBox(scene, root, "extRoadMain", 260, 0.12, 14.0, 0, -0.04, -39.0, asphaltMat);
  addBox(scene, root, "extDriveway", 14.0, 0.12, 24.0, 0, -0.03, -24.5, asphaltMat);
  for (let x = -110; x <= 110; x += 8) addBox(scene, root, "extDash", 3.6, 0.025, 0.22, x, 0.035, -39.0, yellowAccent);
  for (let cx = -5.4; cx <= 5.4; cx += 1.35) addBox(scene, root, "extWalk", 0.68, 0.025, 3.0, cx, 0.04, -22.5, mats.ceramic);
  addBox(scene, root, "extEntryWalk", 11.4, 0.04, 16.5, 0, 0.045, -16.8, charcoalMat);
  [-5.75, 5.75].forEach((bx) => addBox(scene, root, "extEntryBrass", 0.14, 0.06, 16.5, bx, 0.055, -16.8, yellowAccent));

  // Twin Sparkling Turquoise Reflecting Pools & Limestone Curbs
  [-16.0, 16.0].forEach((px) => {
    addBox(scene, root, "extPoolRim", 14.2, 0.28, 6.4, px, 0.09, -19.5, limestoneMat);
    addBox(scene, root, "extPoolTrim", 14.4, 0.06, 6.6, px, 0.24, -19.5, mats.brass);
    addBox(scene, root, "extPoolWtr", 13.0, 0.24, 5.3, px, 0.13, -19.5, poolWaterMat);
    [-5.4, 0, 5.4].forEach((ox) => {
      addBox(scene, root, "extBol", 0.22, 0.90, 0.22, px + ox, 0.45, -23.5, charcoalMat);
      addBox(scene, root, "extBolCap", 0.24, 0.08, 0.24, px + ox, 0.92, -23.5, mats.brass);
    });
  });

  // ── 5 Stacked Architectural Floors (Limestone + Charcoal + Sky-Blue Curtain Glass!) ──
  for (let f = 0; f < EXT_FLOOR_COUNT; f++) {
    const y0 = f * EXT_FLOOR_H;
    const h = f === 4 ? 11.6 : EXT_FLOOR_H;
    const accMat = new B.PBRMaterial(`extFloorAccDay_${f + 1}`, scene);
    accMat.albedoColor = B.Color3.FromHexString(FLOOR_ACCENTS[f]);
    accMat.roughness = 0.34; accMat.metallic = 0.25;
    toFreeze.push(accMat);

    // Architectural limestone/charcoal spandrel slab + brushed brass drip edge
    [TOWER_Z0, TOWER_Z1].forEach((bz) => {
      addBox(scene, root, `extBandZ_${f}`, TOWER_X * 2 + 1.0, 1.55, 0.88, 0, y0 + 0.72, bz, f % 2 === 0 ? charcoalMat : limestoneMat);
      addBox(scene, root, `extBrZ_${f}`,   TOWER_X * 2 + 1.4, 0.18, 1.18, 0, y0 + 1.52, bz, mats.brass);
      addBox(scene, root, `extAccZ_${f}`,  TOWER_X * 2 + 1.42, 0.10, 1.20, 0, y0 + 0.18, bz, accMat);
    });
    [-TOWER_X, TOWER_X].forEach((bx) => {
      addBox(scene, root, `extBandX_${f}`, 0.88, 1.55, TOWER_D + 1.0, bx, y0 + 0.72, MID_Z, f % 2 === 0 ? charcoalMat : limestoneMat);
      addBox(scene, root, `extBrX_${f}`,   1.18, 0.18, TOWER_D + 1.4, bx, y0 + 1.52, MID_Z, mats.brass);
      addBox(scene, root, `extAccX_${f}`,  1.20, 0.10, TOWER_D + 1.42, bx, y0 + 0.18, MID_Z, accMat);
    });

    const winH = h - 2.35;
    const winY = y0 + 1.58 + winH / 2;
    [-1, 1].forEach((side) => addBox(scene, root, `extWinX_${f}`, 0.20, winH, TOWER_D - 2.6, side * (TOWER_X + 0.02), winY, MID_Z, dayWinMat));
    if (f > 0) addBox(scene, root, `extWinF_${f}`, TOWER_X * 2 - 4.4, winH, 0.20, 0, winY, TOWER_Z0 - 0.02, dayWinMat);
    else [-9.8, 9.8].forEach((fx) => addBox(scene, root, `extWinF1_${fx}`, 6.8, winH, 0.20, fx, winY, TOWER_Z0 - 0.02, dayWinMat));
    [-9.6, 9.6].forEach((rx) => addBox(scene, root, `extWinR_${f}`, 7.6, winH, 0.20, rx, winY, TOWER_Z1 + 0.02, dayWinMat));
  }

  // Heavy Corner Shear Piers & Brushed Brass Vertical Sun-Louvers
  [
    [-TOWER_X, TOWER_Z0], [TOWER_X, TOWER_Z0],
    [-TOWER_X, TOWER_Z1], [TOWER_X, TOWER_Z1],
  ].forEach(([cx, cz]) => {
    addBox(scene, root, "extCorner", 2.5, EXT_TOWER_H + 1.8, 2.5, cx, (EXT_TOWER_H + 1.8) / 2, cz, charcoalMat);
    addBox(scene, root, "extCornerFin", 0.36, EXT_TOWER_H + 2.4, 2.75, cx + Math.sign(cx) * 1.15, (EXT_TOWER_H + 2.4) / 2, cz, yellowAccent);
  });
  [-1, 1].forEach((side) => {
    [-1.0, 11.0, 23.0].forEach((pz) => {
      addBox(scene, root, "extMull", 0.78, EXT_TOWER_H + 1.0, 0.88, side * (TOWER_X + 0.14), EXT_TOWER_H / 2, pz, limestoneMat);
      addBox(scene, root, "extMullF", 0.18, EXT_TOWER_H + 1.0, 0.18, side * (TOWER_X + 0.58), EXT_TOWER_H / 2, pz, mats.brass);
    });
  });

  // Top Crown Parapet
  addBox(scene, root, "extRoofSlab", TOWER_X * 2 + 1.0, 0.55, TOWER_D + 1.0, 0, EXT_TOWER_H + 0.15, MID_Z, charcoalMat);
  [TOWER_Z0, TOWER_Z1].forEach((bz) => {
    addBox(scene, root, "extTopParZ", TOWER_X * 2 + 1.4, 2.0, 0.9, 0, EXT_TOWER_H + 1.15, bz, charcoalMat);
    addBox(scene, root, "extTopCrnZ", TOWER_X * 2 + 1.8, 0.28, 1.25, 0, EXT_TOWER_H + 2.18, bz, yellowAccent);
  });
  [-TOWER_X, TOWER_X].forEach((bx) => {
    addBox(scene, root, "extTopParX", 0.9, 2.0, TOWER_D + 1.4, bx, EXT_TOWER_H + 1.15, MID_Z, charcoalMat);
    addBox(scene, root, "extTopCrnX", 1.25, 0.28, TOWER_D + 1.8, bx, EXT_TOWER_H + 2.18, MID_Z, yellowAccent);
  });

  // Side Monument Signage
  const sideSignTex = makeSideSignTexture(scene);
  const sideSignMat = new B.StandardMaterial("extDaySideSignMat", scene);
  sideSignMat.diffuseTexture = sideSignTex; sideSignMat.emissiveTexture = sideSignTex; sideSignMat.emissiveColor = new B.Color3(0.35, 0.35, 0.35);
  toFreeze.push(sideSignMat);
  [-1, 1].forEach((side) => {
    const s = B.MeshBuilder.CreatePlane("extSideBrand", { width: 19.5, height: 3.4 }, scene);
    s.position.set(side * (TOWER_X + 0.65), EXT_TOWER_H - 1.2, MID_Z);
    s.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    s.material = sideSignMat; s.isPickable = false; s.parent = root;
  });

  // Exterior Panorama Glass Lift Shaft (+Z North Spine + animated white/brass cab!)
  const liftZ = TOWER_Z1 + 1.65;
  addBox(scene, root, "extLiftGlassBox", 6.2, EXT_TOWER_H + 1.5, 3.0, 0, (EXT_TOWER_H + 1.5) / 2, liftZ, glassShaftMat);
  [-3.2, 3.2].forEach((lx) => {
    addBox(scene, root, "extLiftCol", 0.56, EXT_TOWER_H + 2.4, 3.3, lx, (EXT_TOWER_H + 2.4) / 2, liftZ, charcoalMat);
    addBox(scene, root, "extLiftRail", 0.16, EXT_TOWER_H + 2.4, 0.24, lx * 0.94, (EXT_TOWER_H + 2.4) / 2, liftZ + 1.6, mats.brass);
  });
  addBox(scene, root, "extLiftCap", 7.2, 1.8, 3.8, 0, EXT_TOWER_H + 2.6, liftZ, charcoalMat);
  addBox(scene, root, "extLiftCapTrim", 7.4, 0.22, 4.0, 0, EXT_TOWER_H + 3.55, liftZ, yellowAccent);

  const liftCab = new B.TransformNode("extLiftCab", scene);
  liftCab.position.set(0, 4.0, liftZ + 0.1); liftCab.parent = root;
  const cabBody = B.MeshBuilder.CreateBox("extCabBody", { width: 4.8, height: 3.4, depth: 2.3 }, scene);
  cabBody.material = charcoalMat; cabBody.isPickable = false; cabBody.parent = liftCab;
  const cabTrim = B.MeshBuilder.CreateBox("extCabTrim", { width: 4.5, height: 2.5, depth: 2.46 }, scene);
  cabTrim.material = yellowAccent; cabTrim.isPickable = false; cabTrim.parent = liftCab;
  skipSet.add(cabBody); skipSet.add(cabTrim);

  // Grand Sunlit Entrance Portico (-Z)
  addBox(scene, root, "extPortalFrame", 11.4, 6.4, 0.65, 0, 3.2, TOWER_Z0 - 0.14, charcoalMat);
  addBox(scene, root, "extDoorGlass", 10.4, 5.8, 0.22, 0, 2.9, TOWER_Z0 - 0.34, dayWinMat);
  [-2.6, 0, 2.6].forEach((mx) => addBox(scene, root, "extDoorMull", 0.16, 5.8, 0.36, mx, 2.9, TOWER_Z0 - 0.40, mats.brass));

  addBox(scene, root, "extCanopy", 19.6, 0.78, 8.0, 0, 6.2, TOWER_Z0 - 4.1, limestoneMat);
  addBox(scene, root, "extCanopySoff", 18.4, 0.10, 7.2, 0, 5.78, TOWER_Z0 - 4.0, mats.walnut);
  addBox(scene, root, "extCanopyEdge", 19.8, 0.18, 0.22, 0, 6.55, TOWER_Z0 - 8.12, yellowAccent);
  addBox(scene, root, "extCanopyRim", 19.8, 0.16, 8.2, 0, 5.86, TOWER_Z0 - 4.1, mats.brass);
  [-8.2, 8.2].forEach((px) => {
    addBox(scene, root, "extCanCol", 0.90, 6.05, 0.90, px, 3.02, TOWER_Z0 - 6.8, charcoalMat);
    addBox(scene, root, "extCanPlinth", 1.24, 0.34, 1.24, px, 0.17, TOWER_Z0 - 6.8, mats.brass);
  });

  // Monumental Front Rooftop Sign & Lower Entrance Sign ("BLACKVAULT" + Bird Mascot!)
  const marqTex = makeMarqueeTexture(scene, "BLACKVAULT", "5-FLOOR ML TOWER · LIFT ACCESS");
  const marqMat = new B.StandardMaterial("extDayMarqMat", scene);
  marqMat.diffuseTexture = marqTex; marqMat.emissiveTexture = marqTex; marqMat.emissiveColor = new B.Color3(0.45, 0.45, 0.45);
  toFreeze.push(marqMat);
  addBox(scene, root, "extMarqFrame", 23.0, 4.4, 0.9, 0, EXT_TOWER_H + 4.3, TOWER_Z0 + 0.15, charcoalMat);
  addBox(scene, root, "extMarqRim", 23.2, 0.22, 1.05, 0, EXT_TOWER_H + 6.56, TOWER_Z0 + 0.15, yellowAccent);
  const marqFace = B.MeshBuilder.CreatePlane("extMarqFace", { width: 22.0, height: 3.95 }, scene);
  marqFace.position.set(0, EXT_TOWER_H + 4.3, TOWER_Z0 - 0.34);
  marqFace.material = marqMat; marqFace.isPickable = false; marqFace.parent = root;

  const marqLow = B.MeshBuilder.CreatePlane("extMarqLow", { width: 9.4, height: 1.74 }, scene);
  marqLow.position.set(0, 7.65, TOWER_Z0 - 0.56);
  marqLow.material = marqMat; marqLow.isPickable = false; marqLow.parent = root;

  // Rooftop Helipad, Vault Skylight Glass Dome & Aviation Beacons
  const vOculus = B.MeshBuilder.CreateTorus("extVOc", { diameter: 14.4, thickness: 0.65, tessellation: 36 }, scene);
  vOculus.position.set(4.5, EXT_TOWER_H + 0.9, 14.5); vOculus.material = mats.brass; vOculus.isPickable = false; vOculus.parent = root;
  const vSkyDome = B.MeshBuilder.CreateCylinder("extVSky", { diameter: 13.8, height: 0.4, tessellation: 32 }, scene);
  vSkyDome.position.set(4.5, EXT_TOWER_H + 0.72, 14.5); vSkyDome.material = glassShaftMat; vSkyDome.isPickable = false; vSkyDome.parent = root;

  const heliTex = makeHelipadTexture(scene);
  const heliMat = new B.StandardMaterial("extDayHeliMat", scene);
  heliMat.diffuseTexture = heliTex;
  toFreeze.push(heliMat);
  const heli = B.MeshBuilder.CreatePlane("extHelipad", { width: 10.6, height: 10.6 }, scene);
  heli.rotation.x = Math.PI / 2; heli.position.set(-7.0, EXT_TOWER_H + 0.52, 12.0);
  heli.material = heliMat; heli.isPickable = false; heli.parent = root;

  [
    [-TOWER_X + 0.9, TOWER_Z0 + 0.9], [TOWER_X - 0.9, TOWER_Z0 + 0.9],
    [-TOWER_X + 0.9, TOWER_Z1 - 0.9], [TOWER_X - 0.9, TOWER_Z1 - 0.9],
  ].forEach(([bx, bz]) => {
    const mast = B.MeshBuilder.CreateCylinder("extMast", { diameter: 0.18, height: 5.5, tessellation: 8 }, scene);
    mast.position.set(bx, EXT_TOWER_H + 4.2, bz); mast.material = mats.chrome; mast.isPickable = false; mast.parent = root;
    const bcn = B.MeshBuilder.CreateSphere("extBcn", { diameter: 0.58, segments: 8 }, scene);
    bcn.position.set(bx, EXT_TOWER_H + 7.1, bz); bcn.material = redBeaconMat; bcn.isPickable = false; bcn.parent = root;
    skipSet.add(bcn); beacons.push(bcn);
  });

  // Lush Green Campus Trees, Architectural Street Lamps & Parked + Cruising Cars
  [
    [-26, -24, 1.15], [-30, -10, 1.0], [-27, 10, 1.2], [-26, 26, 1.05],
    [26, -24, 1.15],  [30, -10, 1.08], [27, 10, 1.05], [26, 26, 1.18],
    [-20, -31, 0.95], [20, -31, 0.95], [-38, -28, 1.22], [38, -28, 1.22],
  ].forEach(([tx, tz, sc]) => addDayTree(scene, root, barkMat, leafRich, leafBright, tx, tz, sc));

  [-34, -17, 17, 34].forEach((lx) => {
    const pole = B.MeshBuilder.CreateCylinder("extPole", { diameter: 0.18, height: 7.4, tessellation: 8 }, scene);
    pole.position.set(lx, 3.7, -32.2); pole.material = charcoalMat; pole.isPickable = false; pole.parent = root;
    addBox(scene, root, "extLamp", 0.55, 0.14, 1.35, lx, 7.38, -32.7, mats.chrome);
  });

  addDayCar(scene, root, charcoalMat, carWin, mats.chrome, carWhite, -19.5, -27.5, Math.PI / 2);
  addDayCar(scene, root, charcoalMat, carWin, mats.chrome, carNavy,  -12.5, -33.0, -Math.PI / 2);
  addDayCar(scene, root, charcoalMat, carWin, mats.chrome, carSilver, 15.2, -27.5, -Math.PI / 2);
  addDayCar(scene, root, charcoalMat, carWin, mats.chrome, carWhite,  22.8, -33.0, Math.PI / 2);

  // Two smooth cruising daytime cars along the boulevard!
  [
    { x0: -52, z: -36.5, dir:  1, spd: 12, paint: carNavy },
    { x0:  56, z: -41.5, dir: -1, spd: 13, paint: carWhite },
  ].forEach((mc) => {
    const g = new B.TransformNode("extMoveCar", scene);
    g.position.set(mc.x0, 0, mc.z);
    g.rotation.y = mc.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.parent = root;
    const b = addBox(scene, g, "mcBody", 1.92, 0.60, 4.5, 0, 0.64, 0, mc.paint);
    const c = addBox(scene, g, "mcCab", 1.66, 0.50, 2.25, 0, 1.16, -0.14, carWin);
    skipSet.add(b); skipSet.add(c);
    movingCars.push({ node: g, x: mc.x0, dir: mc.dir, spd: mc.spd });
  });

  // Dense Multi-Ring Skyline, Layered 4-Biome Splat Terrain (flatRadius 88 > plaza corner 87m!), Shrubs, Grass, HVAC, Birds & Caustics
  const terrain = buildLayeredTerrainBabylon(scene, root, {
    size: 540, segments: 64, flatRadius: 88, fogDensity: 0.0022,
  });
  const density = buildInstancedDensityBabylon(scene, root, {
    seed: 2501, clearRadius: 50, flatRadius: 88, roofY: EXT_TOWER_H + 1.2, roofRadius: 12,
  });
  const caustics = buildCausticOverlayBabylon(scene, root, [
    { x: -16.0, z: -19.5, w: 12.8, d: 5.1 },
    { x:  16.0, z: -19.5, w: 12.8, d: 5.1 },
  ], 0.258);

  // 1-Draw-Call GPU ThinInstance Contact Shadows beneath trees, lamps, parked cars & bollards!
  const cTex = makeContactShadowTexture(scene);
  const contactItems = [];
  [
    [-26, -24, 1.15], [-30, -10, 1.0], [-27, 10, 1.2], [-26, 26, 1.05],
    [26, -24, 1.15],  [30, -10, 1.08], [27, 10, 1.05], [26, 26, 1.18],
    [-20, -31, 0.95], [20, -31, 0.95], [-38, -28, 1.22], [38, -28, 1.22],
  ].forEach(([tx, tz, sc]) => contactItems.push({ x: tx, z: tz, y: 0.035, w: 4.4 * sc, d: 4.4 * sc }));
  [-19.5, -12.5, 15.2, 22.8].forEach((cx, i) => contactItems.push({ x: cx, z: i % 2 === 0 ? -27.5 : -33.0, y: 0.038, w: 5.2, d: 2.8 }));
  [-34, -17, 17, 34].forEach((lx) => contactItems.push({ x: lx, z: -32.2, y: 0.035, w: 1.5, d: 1.5 }));
  buildInstancedContactShadowsBabylon(scene, root, contactItems, cTex);

  // Subtle Feathered Volumetric Sun God-Ray Shafts slanting past the tower crown
  const extGodRays = buildVolumetricGodRaysBabylon(scene, root, [
    { x: -24, y: 34, z: 22, top: 3.5, bot: 13.0, h: 68, rx: 0.14, rz: -0.34 },
    { x:  22, y: 32, z: 26, top: 3.0, bot: 11.5, h: 64, rx: 0.12, rz: -0.32 },
  ], "#FFF0C2", 0.038);

  mergeExteriorByMaterial(root, skipSet);
  if (poolMirror) {
    poolMirror.renderList = root.getChildMeshes(false).filter((m) => m.material !== poolWaterMat && !m.name.startsWith("bvCaustic") && !m.name.startsWith("bvGodRay") && !m.name.startsWith("bvInstContact") && m.name !== "bvLayeredTerrain");
  }
  toFreeze.forEach((m) => { if (typeof m.freeze === "function") m.freeze(); });

  return {
    root,
    skyMat,
    beacons,
    liftCab,
    terrain,
    density,
    caustics,
    extGodRays,
    setEnabled(flag) {
      root.setEnabled(!!flag);
      if (poolMirror) poolMirror.refreshRate = flag ? 6 : 0;
    },
    update(t, dt = 0.016, camPos = null) {
      skyMat.setFloat("uTime", t);
      if (caustics) caustics.update(t);
      if (extGodRays) extGodRays.update(t);
      if (density) density.update(t);
      if (terrain && camPos) terrain.updateCam(camPos);
      const pulse = 0.78 + Math.sin(t * 4.0) * 0.22;
      for (let i = 0; i < beacons.length; i++) beacons[i].scaling.setAll(pulse);
      for (let i = 0; i < movingCars.length; i++) {
        const mc = movingCars[i];
        mc.x += mc.dir * mc.spd * dt;
        if (mc.dir > 0 && mc.x > 84) mc.x = -84;
        else if (mc.dir < 0 && mc.x < -84) mc.x = 84;
        mc.node.position.x = mc.x;
      }
      const cabT = (Math.sin(t * 0.62 - Math.PI / 2) * 0.5 + 0.5);
      liftCab.position.y = 2.6 + cabT * (EXT_TOWER_H - 6.0);
    },
  };
}

function catmullRom(p0, p1, p2, p3, t, out) {
  const t2 = t * t, t3 = t2 * t;
  out.x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
  out.y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
  out.z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
}

// Sunlit architectural drone sweep: plaza establishing -> 5-story facade -> panorama lift -> canopy dive-in
const INTRO_POS_KEYS = [
  { x: 46,  y: 5.5,  z: -62 },
  { x: 48,  y: 26.0, z: -2 },
  { x: 24,  y: 46.5, z: 76 },
  { x: -46, y: 36.0, z: 10 },
  { x: -24, y: 12.0, z: -50 },
  { x: 0,   y: 3.1,  z: -13.6 },
];

const INTRO_LOOK_KEYS = [
  { x: 0, y: 20.0, z: 10 },
  { x: 0, y: 24.0, z: 11 },
  { x: 0, y: 26.0, z: 24 },
  { x: 0, y: 24.0, z: 10 },
  { x: 0, y: 14.0, z: -2 },
  { x: 0, y: 2.8,  z: -4 },
];

export function sampleBuildingIntro(u, outPos, outLook) {
  const c = Math.max(0, Math.min(1, u));
  const s = c * c * c * (c * (c * 6 - 15) + 10);
  const segCount = INTRO_POS_KEYS.length - 1;
  const scaled = s * segCount;
  const i = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - i;
  const idx = (k) => Math.max(0, Math.min(segCount, k));
  catmullRom(INTRO_POS_KEYS[idx(i - 1)], INTRO_POS_KEYS[idx(i)], INTRO_POS_KEYS[idx(i + 1)], INTRO_POS_KEYS[idx(i + 2)], localT, outPos);
  catmullRom(INTRO_LOOK_KEYS[idx(i - 1)], INTRO_LOOK_KEYS[idx(i)], INTRO_LOOK_KEYS[idx(i + 1)], INTRO_LOOK_KEYS[idx(i + 2)], localT, outLook);

  const fov = 0.94 - Math.sin(c * Math.PI) * 0.12;
  const bank = Math.sin(c * Math.PI * 2) * 0.026 * (1 - c * 0.5);
  return { fov, bank };
}
