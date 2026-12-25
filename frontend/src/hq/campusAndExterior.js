// 5-Floor Matte Black & Charcoal Corporate HQ (Gold secondary, Deep Pink accent, Dark Red/Yellow details)
// Plus complete realistic daylight corporate campus surroundings.

import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { BLDG_X0, BLDG_X1, BLDG_Z0, BLDG_Z1, FLOOR_COUNT, FLOOR_H, ROOF_Y } from "./floorPlan.js";
import { makeSignMaterial, mergeStaticGroupByMaterial } from "./materials.js";
import { buildLayeredTerrainThree, buildInstancedDensityThree } from "../worldEngine.js";

const BLDG_W = BLDG_X1 - BLDG_X0; // 52m
const BLDG_D = BLDG_Z1 - BLDG_Z0; // 38m
const MID_Z = (BLDG_Z0 + BLDG_Z1) / 2;

export function createDaylightSkyDome() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      varying vec3 vDir;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453123); }
      float noise(vec2 p){
        vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y);
      }
      float fbm(vec2 p){
        float v = 0.0; float a = 0.5;
        mat2 rot = mat2(0.877, 0.479, -0.479, 0.877);
        for (int i = 0; i < 4; i++) { v += a * noise(p); p = rot * p * 2.04 + vec2(11.3, 27.9); a *= 0.5; }
        return v;
      }
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(vec3(0.84,0.88,0.93), vec3(0.50,0.69,0.88), smoothstep(0.0, 0.28, h));
        col = mix(col, vec3(0.20,0.43,0.74), smoothstep(0.24, 0.88, h));
        vec3 sun = normalize(vec3(0.56, 0.44, -0.70));
        float sd = max(dot(vDir, sun), 0.0);
        col += vec3(1.0,0.93,0.80) * pow(sd, 16.0) * 0.30;
        col += vec3(1.0,0.98,0.92) * smoothstep(0.996, 0.9993, sd) * 1.1;
        if (vDir.y > 0.04) {
          vec2 uv = vDir.xz / (vDir.y + 0.16) * 1.3 + vec2(uTime * 0.008, uTime * 0.003);
          float c = fbm(uv + vec2(fbm(uv * 0.55) * 0.32));
          float rim = smoothstep(0.45, 0.70, c) * (0.35 + 0.65 * sd);
          vec3 cloudCol = mix(vec3(0.76,0.83,0.92), vec3(1.0,0.99,0.96), rim);
          col = mix(col, cloudCol, smoothstep(0.49, 0.76, c) * smoothstep(0.04, 0.24, vDir.y) * 0.72);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { dome: new THREE.Mesh(new THREE.SphereGeometry(340, 32, 20), mat), mat };
}

function addBox(parent, w, h, d, x, y, z, mat, cast = false, recv = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv;
  parent.add(m); return m;
}

function buildOrganicTree(mats, x, z, scale = 1.0) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * scale, 0.28 * scale, 3.2 * scale, 9), mats.bark);
  trunk.position.y = 1.6 * scale; trunk.castShadow = true; g.add(trunk);
  const lMats = [mats.leafDark, mats.leafMid, mats.leafLight];
  [[0, 3.8, 0, 1.5], [0.9, 3.4, 0.55, 1.15], [-0.85, 3.5, 0.45, 1.18], [0.5, 3.5, -0.85, 1.12], [-0.65, 3.35, -0.75, 1.05], [0.15, 4.7, -0.1, 1.12]].forEach(([cx, cy, cz, r], i) => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r * scale, 1), lMats[i % 3]);
    m.position.set(cx * scale, cy * scale, cz * scale); m.scale.set(1.12, 0.88, 1.08); m.castShadow = true; g.add(m);
  });
  return g;
}

function buildVehicle(mats, x, z, rotY, colorHex, kind = "sedan") {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY;
  const paint = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.24, metalness: 0.62 });
  const win = new THREE.MeshStandardMaterial({ color: 0x1c2733, roughness: 0.08, metalness: 0.82 });
  const len = kind === "van" ? 4.9 : kind === "suv" ? 4.6 : 4.4;
  const wid = kind === "van" ? 1.98 : 1.88;
  const bH = kind === "van" ? 1.38 : kind === "suv" ? 0.72 : 0.56;
  const cH = kind === "van" ? 0.54 : kind === "suv" ? 0.64 : 0.48;
  const cLen = kind === "van" ? 4.0 : kind === "suv" ? 2.65 : 2.1;

  addBox(g, wid, bH, len, 0, 0.34 + bH / 2, 0, paint, true, false);
  const cab = addBox(g, wid - 0.16, cH, cLen, 0, 0.34 + bH + cH / 2 - 0.02, kind === "sedan" ? -0.18 : -0.08, paint, true, false);
  addBox(g, wid - 0.10, cH * 0.70, cLen - 0.14, 0, cab.position.y - cH * 0.04, cab.position.z, win);
  [-1, 1].forEach((s) => {
    addBox(g, wid - 0.06, 0.20, 0.14, 0, 0.38, s * (len / 2 + 0.02), mats.acpDark);
    [-wid * 0.34, wid * 0.34].forEach((lx) => addBox(g, 0.36, 0.11, 0.05, lx, 0.66, s * (len / 2 + 0.04), s > 0 ? mats.ceilingLight : mats.redLed));
  });
  const wR = kind === "suv" ? 0.37 : 0.33;
  [[-wid / 2 + 0.02, -len * 0.31], [wid / 2 - 0.02, -len * 0.31], [-wid / 2 + 0.02, len * 0.31], [wid / 2 - 0.02, len * 0.31]].forEach(([wx, wz]) => {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(wR, wR, 0.24, 16), mats.rubber);
    tire.rotation.z = Math.PI / 2; tire.position.set(wx, wR, wz); g.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(wR * 0.58, wR * 0.58, 0.26, 12), mats.chrome);
    rim.rotation.z = Math.PI / 2; rim.position.set(wx, wR, wz); g.add(rim);
  });
  return g;
}

export function buildBuildingExterior(scene, mats) {
  const grp = new THREE.Group();

  // Horizontal matte-black/charcoal floor spandrels + metallic gold cornices + deep-pink top/base pinstripes
  for (let f = 0; f <= FLOOR_COUNT; f++) {
    const fy = f * FLOOR_H;
    const bandH = f === FLOOR_COUNT ? 2.4 : f === 0 ? 1.1 : 1.55;
    const by = f === FLOOR_COUNT ? fy + 0.9 : f === 0 ? 0.48 : fy + 0.06;
    const spMat = f === FLOOR_COUNT ? mats.acpDark : mats.matteBlack;

    [BLDG_Z0, BLDG_Z1].forEach((bz) => {
      addBox(grp, BLDG_W + 0.9, bandH, 0.85, 0, by, bz, spMat, true, true);
      addBox(grp, BLDG_W + 1.1, 0.14, 1.02, 0, by + bandH / 2 + 0.02, bz, mats.gold);
      if (f === FLOOR_COUNT || f === 1) addBox(grp, BLDG_W + 1.15, 0.09, 1.04, 0, by - bandH / 2 + 0.16, bz, mats.deepPink);
    });
    [BLDG_X0, BLDG_X1].forEach((bx) => {
      addBox(grp, 0.85, bandH, BLDG_D + 0.9, bx, by, MID_Z, spMat, true, true);
      addBox(grp, 1.02, 0.14, BLDG_D + 1.1, bx, by + bandH / 2 + 0.02, MID_Z, mats.gold);
      if (f === FLOOR_COUNT || f === 1) addBox(grp, 1.04, 0.09, BLDG_D + 1.15, bx, by - bandH / 2 + 0.16, MID_Z, mats.deepPink);
    });
  }

  // Heavy Corner Shear-Wall Cores (Matte Black + Gold Outer Fin + Deep Pink Accent Blade)
  [[BLDG_X0 + 3.0, BLDG_Z0], [BLDG_X1 - 3.0, BLDG_Z0], [BLDG_X0 + 3.0, BLDG_Z1], [BLDG_X1 - 3.0, BLDG_Z1]].forEach(([cx, cz]) => {
    addBox(grp, 6.0, ROOF_Y + 1.8, 0.92, cx, (ROOF_Y + 1.8) / 2, cz, mats.matteBlack, true, true);
    addBox(grp, 0.28, ROOF_Y + 2.3, 1.22, cx + (cx > 0 ? 3.05 : -3.05), (ROOF_Y + 2.3) / 2, cz, mats.gold);
    addBox(grp, 0.14, ROOF_Y - 1.2, 1.06, cx + (cx > 0 ? -2.6 : 2.6), ROOF_Y / 2, cz, mats.pinkGlow);
  });

  // East & West Side Solid Masonry + Selective Punched Recessed Windows
  [BLDG_X0, BLDG_X1].forEach((bx) => {
    const out = bx > 0 ? 1 : -1;
    addBox(grp, 0.92, ROOF_Y + 1.8, 7.6, bx, (ROOF_Y + 1.8) / 2, BLDG_Z0 + 3.8, mats.matteBlack, true, true);
    addBox(grp, 0.92, ROOF_Y + 1.8, 8.0, bx, (ROOF_Y + 1.8) / 2, BLDG_Z1 - 4.0, mats.matteBlack, true, true);
    for (let f = 0; f < FLOOR_COUNT; f++) {
      const fy = f * FLOOR_H;
      addBox(grp, 0.88, 1.25, 22.4, bx, fy + 0.62, 1.0, mats.charcoal, true, true);
      addBox(grp, 0.88, 1.45, 22.4, bx, fy + FLOOR_H - 0.72, 1.0, mats.matteBlack, true, true);
      addBox(grp, 0.12, 2.9, 22.2, bx - out * 0.18, fy + 2.7, 1.0, mats.extGlass, false, false);
      addBox(grp, 1.24, 0.12, 22.6, bx + out * 0.25, fy + 4.18, 1.0, mats.gold);
      [-6.8, -1.6, 3.6, 8.8].forEach((mz, pi) => addBox(grp, 0.98, 3.1, 0.94, bx, fy + 2.7, mz, pi === 1 || pi === 2 ? mats.darkRed : mats.acpDark));
    }
    const sideMat = makeSignMaterial("BLACKVAULT", "DOWNSIDE HQ", {
      w: 768, h: 160, bg: "#0E0E12", border: "#D4A84F", accent: "#B03060", emblem: false,
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 2.2), sideMat);
    face.position.set(bx + out * 0.56, ROOF_Y + 0.95, 1.0);
    face.rotation.y = out > 0 ? Math.PI / 2 : -Math.PI / 2;
    grp.add(face);
  });

  // Front & Rear Walls with Selective Recessed Windows
  for (let f = 0; f < FLOOR_COUNT; f++) {
    const fy = f * FLOOR_H;
    [-13.6, 13.6].forEach((fx) => {
      [BLDG_Z0, BLDG_Z1].forEach((bz) => {
        const s = bz === BLDG_Z0 ? -1 : 1;
        addBox(grp, 15.6, 1.25, 0.88, fx, fy + 0.62, bz, mats.charcoal, true, true);
        addBox(grp, 15.6, 1.45, 0.88, fx, fy + FLOOR_H - 0.72, bz, mats.matteBlack, true, true);
        addBox(grp, 15.4, 2.9, 0.12, fx, fy + 2.7, bz - s * 0.18, mats.extGlass, false, false);
        addBox(grp, 15.8, 0.12, 1.24, fx, fy + 4.18, bz + s * 0.26, mats.gold);
        [-5.0, 0, 5.0].forEach((ox, pi) => addBox(grp, 0.96, 3.1, 0.98, fx + ox, fy + 2.7, bz, pi === 1 ? mats.darkRed : mats.acpDark));
      });
    });
  }

  // Selective Central Glazed Atrium Feature Spine
  addBox(grp, 11.4, ROOF_Y - 5.6, 0.16, 0, 5.6 + (ROOF_Y - 5.6) / 2, BLDG_Z0 + 0.15, mats.extGlass);
  addBox(grp, 11.4, ROOF_Y, 0.16, 0, ROOF_Y / 2, BLDG_Z1 - 0.15, mats.extGlass);
  [-5.7, -2.85, 0, 2.85, 5.7].forEach((mx) => {
    addBox(grp, 0.24, ROOF_Y, 0.44, mx, ROOF_Y / 2, BLDG_Z0, Math.abs(mx) === 5.7 ? mats.gold : mats.acpDark);
    addBox(grp, 0.24, ROOF_Y, 0.44, mx, ROOF_Y / 2, BLDG_Z1, Math.abs(mx) === 5.7 ? mats.gold : mats.acpDark);
  });

  // Grand Front Entrance Canopy
  addBox(grp, 18.0, 0.65, 7.0, 0, 5.45, BLDG_Z0 - 3.5, mats.acpDark, true, true);
  addBox(grp, 18.2, 0.14, 7.2, 0, 5.82, BLDG_Z0 - 3.5, mats.gold);
  addBox(grp, 17.2, 0.08, 6.4, 0, 5.12, BLDG_Z0 - 3.4, mats.walnut);
  addBox(grp, 17.6, 0.09, 0.14, 0, 5.18, BLDG_Z0 - 6.95, mats.pinkGlow);
  [-7.5, 7.5].forEach((px) => {
    addBox(grp, 0.78, 5.3, 0.78, px, 2.65, BLDG_Z0 - 6.1, mats.matteBlack, true, true);
    addBox(grp, 1.02, 0.32, 1.02, px, 0.16, BLDG_Z0 - 6.1, mats.gold);
  });
  addBox(grp, 10.0, 0.03, 0.45, 0, 0.02, BLDG_Z0 - 0.5, mats.yellowAccent);

  // Integrated Front Roofline Wordmark ("KESTREL DYNAMICS")
  const mainSignMat = makeSignMaterial("KESTREL DYNAMICS", "BLACKVAULT RESEARCH TOWER", {
    w: 1024, h: 196, bg: "#0E0E12", border: "#D4A84F", accent: "#B03060", emblem: true,
  });
  addBox(grp, 22.8, 4.1, 0.8, 0, ROOF_Y + 3.2, BLDG_Z0 + 0.4, mats.acpDark, true, false);
  const roofSign = new THREE.Mesh(new THREE.PlaneGeometry(22.0, 3.75), mainSignMat);
  roofSign.position.set(0, ROOF_Y + 3.2, BLDG_Z0 - 0.04); roofSign.rotation.y = Math.PI; grp.add(roofSign);

  // Rooftop Deck, Helipad, Solar Array & Dark-Red/Black Mechanical Penthouse
  addBox(grp, BLDG_W + 0.6, 0.44, BLDG_D + 0.6, 0, ROOF_Y + 0.08, MID_Z, mats.matteBlack, true, true);
  const heli = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 11.6), mats.helipad);
  heli.rotation.x = -Math.PI / 2; heli.position.set(-13.0, ROOF_Y + 0.33, 3.5); grp.add(heli);
  addBox(grp, 13.0, 3.4, 8.6, 14.0, ROOF_Y + 1.95, 10.0, mats.acpDark, true, true);
  addBox(grp, 13.2, 0.22, 8.8, 14.0, ROOF_Y + 3.7, 10.0, mats.darkRed);
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.12, 2.2), mats.solar);
    p.position.set(14.0, ROOF_Y + 0.95, -9.0 + i * 3.2); p.rotation.x = 0.24; grp.add(p);
  }
  [[BLDG_X0 + 1.2, BLDG_Z1 - 1.2], [BLDG_X1 - 1.2, BLDG_Z1 - 1.2]].forEach(([ax, az]) => {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.5, 8), mats.chrome);
    mast.position.set(ax, ROOF_Y + 2.9, az); grp.add(mast);
    const bcn = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), mats.redLed);
    bcn.position.set(ax, ROOF_Y + 5.75, az); grp.add(bcn);
  });

  mergeStaticGroupByMaterial(grp);
  scene.add(grp);
  return grp;
}

export function buildCampusSurroundings(scene, mats) {
  const grp = new THREE.Group();
  const turf = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), mats.grass);
  turf.rotation.x = -Math.PI / 2; turf.position.y = -0.14; turf.receiveShadow = true; grp.add(turf);

  addBox(grp, 74, 0.14, 62, 0, -0.09, 1, mats.paver, false, true);
  addBox(grp, 250, 0.08, 13.0, 0, -0.10, -50, mats.asphalt, false, true);
  addBox(grp, 14.2, 0.08, 28, 0, -0.09, -32, mats.asphalt, false, true);
  addBox(grp, 54, 0.08, 8.6, 0, -0.09, -27.2, mats.asphalt, false, true);

  for (let x = -110; x <= 110; x += 8) addBox(grp, 3.6, 0.02, 0.22, x, -0.055, -50, mats.roadWhite);
  for (let z = -44; z <= -29; z += 4.2) addBox(grp, 0.18, 0.02, 2.0, 0, -0.045, z, mats.yellowAccent);
  for (let zx = -4.2; zx <= 4.2; zx += 1.2) addBox(grp, 0.62, 0.02, 2.8, zx, -0.045, -22.2, mats.roadWhite);
  [-36, -18, -8, 8, 18, 36].forEach((gx) => addBox(grp, 1.1, 0.03, 0.55, gx, -0.05, -44.0, mats.steel));
  [-42.0, -58.0].forEach((sz) => addBox(grp, 250, 0.16, 3.2, 0, -0.06, sz, mats.limestone));

  // Flanking reflecting pools with real planar Reflector mirrors
  [-18.0, 18.0].forEach((px) => {
    addBox(grp, 10.6, 0.30, 5.2, px, 0.04, -22.0, mats.charcoal);
    const mirror = new Reflector(new THREE.PlaneGeometry(9.8, 4.4), {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x5c8fa8,
    });
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.set(px, 0.20, -22.0);
    grp.add(mirror);
    addBox(grp, 9.8, 0.22, 4.4, px, 0.10, -22.0, mats.waterPool);
  });

  // East & West parking lots
  const buildLot = (cx, cz, cols = 5, flip = 1) => {
    const lotW = cols * 3.1 + 4, lotD = 16.4;
    addBox(grp, lotW, 0.08, lotD, cx, -0.09, cz, mats.asphalt);
    [-1, 1].forEach((r) => {
      const rz = cz + r * 5.2;
      for (let c = 0; c <= cols; c++) addBox(grp, 0.14, 0.02, 5.0, cx - (cols * 3.1) / 2 + c * 3.1, -0.045, rz, mats.roadWhite);
      for (let c = 0; c < cols; c++) addBox(grp, 1.8, 0.12, 0.22, cx - (cols * 3.1) / 2 + (c + 0.5) * 3.1, -0.01, rz + r * 1.95, mats.yellowAccent);
    });
    const evX = cx + flip * (lotW / 2 - 2.0);
    addBox(grp, 0.45, 1.5, 0.34, evX, 0.72, cz - lotD / 2 + 0.4, mats.acpDark, true, true);
    addBox(grp, 0.26, 0.12, 0.05, evX, 1.28, cz - lotD / 2 + 0.58, mats.greenLed);
  };
  buildLot(-49, -19, 5, 1);
  buildLot(49, -19, 5, -1);

  [
    [-53.6, -24.2, 0, 0xd4d8dc, "sedan"],
    [-47.4, -24.2, 0, 0x243447, "suv"],
    [-44.3, -24.2, 0, 0x6e232a, "sedan"],
    [-50.5, -13.8, Math.PI, 0x2e3236, "suv"],
    [44.3, -24.2, 0, 0xeeece6, "sedan"],
    [50.5, -24.2, 0, 0x3f5447, "suv"],
    [53.6, -24.2, 0, 0x1f262e, "sedan"],
    [47.4, -13.8, Math.PI, 0xf2f2ee, "van"],
    [-13.0, -27.2, Math.PI / 2, 0x181a20, "sedan"],
    [13.5, -27.2, -Math.PI / 2, 0xc7c3ba, "suv"],
  ].forEach(([x, z, ry, col, k]) => grp.add(buildVehicle(mats, x, z, ry, col, k)));

  // Boundary walls, security guardhouse & boom gate
  addBox(grp, 54, 1.45, 0.52, -35, 0.65, -40.5, mats.matteBlack, true, true);
  addBox(grp, 54, 1.45, 0.52, 35, 0.65, -40.5, mats.matteBlack, true, true);
  addBox(grp, 54, 0.14, 0.60, -35, 1.42, -40.5, mats.gold);
  addBox(grp, 54, 0.14, 0.60, 35, 1.42, -40.5, mats.gold);
  [-62, 62].forEach((wx) => addBox(grp, 0.52, 1.45, 80, wx, 0.65, -0.5, mats.matteBlack, true, true));
  addBox(grp, 124, 1.65, 0.52, 0, 0.75, 39.5, mats.matteBlack, true, true);

  [-8.0, 8.0].forEach((px) => {
    addBox(grp, 1.15, 2.8, 1.15, px, 1.35, -40.5, mats.acpDark, true, true);
    addBox(grp, 1.32, 0.20, 1.32, px, 2.8, -40.5, mats.gold);
  });
  addBox(grp, 2.9, 2.9, 3.5, 10.7, 1.38, -39.8, mats.matteBlack, true, true);
  addBox(grp, 3.0, 1.25, 2.6, 10.7, 1.85, -39.8, mats.extGlass);
  addBox(grp, 3.7, 0.26, 4.2, 10.7, 2.92, -39.8, mats.gold);
  addBox(grp, 0.42, 1.15, 0.42, 7.1, 0.52, -40.2, mats.darkRed, true, true);
  addBox(grp, 5.8, 0.14, 0.12, 4.1, 1.05, -40.2, mats.yellowAccent);

  // Landscaped beds & trees
  const bed = (x, z, w, d) => {
    addBox(grp, w + 0.45, 0.34, d + 0.45, x, 0.08, z, mats.matteBlack);
    addBox(grp, w, 0.30, d, x, 0.13, z, mats.grass);
    addBox(grp, w - 1.2, 0.65, 0.85, x, 0.56, z - d / 2 + 0.85, mats.leafDark, true, true);
  };
  bed(-32.5, 3, 4.6, 22);
  bed(32.5, 3, 4.6, 22);

  [
    [-26.5, -22.5, 0.96], [26.5, -22.5, 0.98],
    [-32.5, -4, 1.1], [-32.5, 3, 1.0], [-32.5, 10, 1.15],
    [32.5, -4, 1.05], [32.5, 3, 1.12], [32.5, 10, 0.98],
    [-22, 33, 1.15], [22, 33, 1.15],
  ].forEach(([tx, tz, sc]) => grp.add(buildOrganicTree(mats, tx, tz, sc)));

  // Benches, umbrella patio tables & LED streetlights
  [[-11.5, -19.2], [11.5, -19.2]].forEach(([bx, bz]) => {
    addBox(grp, 2.2, 0.10, 0.56, bx, 0.48, bz, mats.oak, true, true);
    addBox(grp, 2.2, 0.42, 0.08, bx, 0.72, bz + 0.24, mats.oak, true, true);
    addBox(grp, 0.12, 0.46, 0.52, bx - 0.85, 0.23, bz, mats.acpDark);
    addBox(grp, 0.12, 0.46, 0.52, bx + 0.85, 0.23, bz, mats.acpDark);
  });
  [-48, -28, -10, 10, 28, 48].forEach((lx) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 7.6, 10), mats.acpDark);
    pole.position.set(lx, 3.7, -42.8); grp.add(pole);
    addBox(grp, 0.16, 0.14, 2.1, lx, 7.42, -43.7, mats.acpDark);
    addBox(grp, 0.44, 0.08, 0.92, lx, 7.34, -44.5, mats.ceilingLight);
  });

  // Distant multi-ring glass skyline, shrubs & grass tufts via Three.js InstancedMesh + 4-Layer Splat Terrain!
  const terrain = buildLayeredTerrainThree(THREE, { size: 540, segments: 64, flatRadius: 64, fogHex: 0xc4d5e6, fogDensity: 0.0024 });
  grp.add(terrain.mesh);
  buildInstancedDensityThree(THREE, grp, { seed: 4412 });

  // 1-Draw-Call Instanced Contact Shadows under campus trees & parked vehicles
  const csCan = document.createElement("canvas"); csCan.width = 64; csCan.height = 64;
  const csCtx = csCan.getContext("2d");
  const csG = csCtx.createRadialGradient(32, 32, 2, 32, 32, 31);
  csG.addColorStop(0, "rgba(0,0,0,0.48)"); csG.addColorStop(0.6, "rgba(0,0,0,0.18)"); csG.addColorStop(1, "rgba(0,0,0,0)");
  csCtx.fillStyle = csG; csCtx.fillRect(0, 0, 64, 64);
  const csTex = new THREE.CanvasTexture(csCan);
  const csMat = new THREE.MeshBasicMaterial({ map: csTex, transparent: true, depthWrite: false, opacity: 0.85 });
  const csPos = [
    [-26.5, -22.5, 4.2, 4.2], [26.5, -22.5, 4.2, 4.2],
    [-32.5, -4, 4.6, 4.6], [-32.5, 3, 4.2, 4.2], [-32.5, 10, 4.8, 4.8],
    [32.5, -4, 4.4, 4.4], [32.5, 3, 4.6, 4.6], [32.5, 10, 4.2, 4.2],
    [-22, 33, 4.8, 4.8], [22, 33, 4.8, 4.8],
    [-53.6, -24.2, 2.8, 5.2], [-47.4, -24.2, 2.8, 5.2], [-44.3, -24.2, 2.8, 5.2], [-50.5, -13.8, 2.8, 5.2],
    [44.3, -24.2, 2.8, 5.2], [50.5, -24.2, 2.8, 5.2], [53.6, -24.2, 2.8, 5.2], [47.4, -13.8, 2.8, 5.2],
  ];
  const csInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), csMat, csPos.length);
  const csDummy = new THREE.Object3D();
  csPos.forEach(([x, z, w, d], i) => {
    csDummy.position.set(x, -0.01, z);
    csDummy.scale.set(w, 1, d);
    csDummy.updateMatrix();
    csInst.setMatrixAt(i, csDummy.matrix);
  });
  csInst.instanceMatrix.needsUpdate = true;
  grp.add(csInst);

  mergeStaticGroupByMaterial(grp);
  grp.userData.terrain = terrain;
  scene.add(grp);
  return grp;
}
