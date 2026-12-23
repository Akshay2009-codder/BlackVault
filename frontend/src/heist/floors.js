// Distinct Circular Interior Floor Builder (Babylon.js)
// Upgraded with Yashrajdesai99/BlackVault architectural rooms, framed glass+brass+walnut
// partitions, ergonomic chairs, espresso lounge bar, acoustic focus pods, glass ML whiteboards,
// hero animated sculptures, instanced gaming_setup_opt.glb rigs & rigged indoor_plant.glb plants!

import { FLOOR_DEFS, FLOOR_H, OUTER_R, CORE_R } from "./constants.js";
import {
  makeFloorGlowMat,
  addFloorGlowPool,
  buildFramedPartition,
  buildErgonomicChair,
  buildBookshelf,
  buildCoffeeLoungeBar,
  buildAcousticFocusPod,
  buildGlassWhiteboardStand,
  buildArcFloorLamp,
  buildBotanicalPlanter,
  buildHeroCenterpiece,
  freezeStaticFloorMeshes,
} from "./hqDecor.js";

const B = window.BABYLON;

function addBox(scene, parent, list, name, w, h, d, x, y, z, mat, opts = {}) {
  const m = B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
  m.position.set(x, y, z);
  if (opts.rotY) m.rotation.y = opts.rotY;
  m.material = mat;
  m.receiveShadows = Boolean(opts.receiveShadows);
  m.isPickable = false;
  m.parent = parent;
  if (opts.shadowGen && opts.cast !== false) opts.shadowGen.addShadowCaster(m);

  if (opts.collide && list) {
    const hw = w / 2, hd = d / 2;
    const c = Math.cos(opts.rotY || 0), s = Math.sin(opts.rotY || 0);
    const ex = Math.abs(hw * c) + Math.abs(hd * s);
    const ez = Math.abs(hw * s) + Math.abs(hd * c);
    const box = { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: y + h / 2 };
    list.colliders.push(box);
    if (opts.cover !== false && y + h / 2 >= 1.15) list.coverBoxes.push(box);
  }
  return m;
}

function addElevatorLobby(scene, parent, mats, floorDef, floorId) {
  const ez = floorDef.elevatorPos.z;
  const frame = B.MeshBuilder.CreateBox(`elvFrame_${floorId}`, { width: 4.1, height: 3.4, depth: 0.5 }, scene);
  frame.position.set(0, 1.7, CORE_R + 0.02); frame.material = mats.obsidian; frame.parent = parent;

  const doorMat = new B.PBRMaterial(`elvDoorMat_${floorId}`, scene);
  doorMat.albedoColor = B.Color3.FromHexString("#2A3546");
  doorMat.metallic = 0.84; doorMat.roughness = 0.20;

  const doorL = B.MeshBuilder.CreateBox(`elvDoorL_${floorId}`, { width: 1.42, height: 2.95, depth: 0.14 }, scene);
  doorL.position.set(-0.74, 1.48, CORE_R + 0.22); doorL.material = doorMat; doorL.parent = parent;
  const doorR = B.MeshBuilder.CreateBox(`elvDoorR_${floorId}`, { width: 1.42, height: 2.95, depth: 0.14 }, scene);
  doorR.position.set(0.74, 1.48, CORE_R + 0.22); doorR.material = doorMat; doorR.parent = parent;

  const statusMat = new B.PBRMaterial(`elvStatusMat_${floorId}`, scene);
  statusMat.albedoColor = B.Color3.FromHexString(floorId === 0 ? "#22C55E" : "#F59E0B");
  statusMat.emissiveColor = B.Color3.FromHexString(floorId === 0 ? "#22C55E" : "#F59E0B").scale(1.5);
  statusMat.roughness = 0.25;

  const bar = B.MeshBuilder.CreateBox(`elvBar_${floorId}`, { width: 3.6, height: 0.18, depth: 0.22 }, scene);
  bar.position.set(0, 3.22, CORE_R + 0.28); bar.material = statusMat; bar.parent = parent;

  const signTex = new B.DynamicTexture(`elvSign_${floorId}`, { width: 512, height: 128 }, scene, true);
  const ctx = signTex.getContext();
  ctx.fillStyle = "#0B0F17"; ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = floorDef.accent; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = "#F8FAFC"; ctx.font = "900 40px 'Archivo', sans-serif"; ctx.textAlign = "center";
  ctx.fillText(`ELEVATOR · FL ${floorDef.code}`, 256, 56);
  ctx.fillStyle = floorDef.accent; ctx.font = "600 24px 'JetBrains Mono', monospace";
  ctx.fillText(floorId === 0 ? "EXIT SOUTH TO SUV" : "AUTHENTICATION REQUIRED", 256, 98);
  signTex.update();
  const sMat = new B.StandardMaterial(`elvSMat_${floorId}`, scene);
  sMat.diffuseTexture = signTex; sMat.emissiveTexture = signTex; sMat.emissiveColor = new B.Color3(0.95, 0.95, 0.95);
  const sign = B.MeshBuilder.CreatePlane(`elvSignP_${floorId}`, { width: 3.6, height: 0.9 }, scene);
  sign.position.set(0, 3.92, CORE_R + 0.28); sign.rotation.y = Math.PI; sign.material = sMat; sign.parent = parent;

  const kiosk = B.MeshBuilder.CreateBox(`elvKiosk_${floorId}`, { width: 0.48, height: 1.32, depth: 0.34 }, scene);
  kiosk.position.set(2.3, 0.66, CORE_R + 0.42); kiosk.material = mats.charcoal; kiosk.parent = parent;
  const kPad = B.MeshBuilder.CreateBox(`elvPad_${floorId}`, { width: 0.34, height: 0.28, depth: 0.05 }, scene);
  kPad.position.set(2.3, 1.15, CORE_R + 0.60); kPad.material = statusMat; kPad.parent = parent;

  const ring = B.MeshBuilder.CreateTorus(`elvRing_${floorId}`, { diameter: 2.3, thickness: 0.06, tessellation: 24 }, scene);
  ring.position.set(0, 0.06, ez); ring.material = statusMat; ring.parent = parent;
  addFloorGlowPool(scene, parent, makeFloorGlowMat(scene, floorDef.accent, 0.34), 0, ez, 5.2);

  let unlocked = floorId === 0;
  return {
    x: 0, z: ez, doorL, doorR, statusLightMat: statusMat, ring,
    setUnlocked(val) {
      unlocked = val;
      const col = B.Color3.FromHexString(val ? "#22C55E" : "#F59E0B");
      statusMat.albedoColor = col; statusMat.emissiveColor = col.scale(1.6);
      doorL.position.x = val ? -1.85 : -0.74;
      doorR.position.x = val ? 1.85 : 0.74;
    },
    isUnlocked: () => unlocked,
  };
}

function addDataNode(scene, parent, mats, nodeDef, accentHex) {
  const g = new B.TransformNode(`dn_${nodeDef.id}`, scene);
  g.position.set(nodeDef.x, 0, nodeDef.z);
  g.rotation.y = nodeDef.rot || 0;
  g.parent = parent;

  const ped = B.MeshBuilder.CreateBox(`${nodeDef.id}_ped`, { width: 0.96, height: 1.05, depth: 0.64 }, scene);
  ped.position.y = 0.525; ped.material = mats.obsidian; ped.parent = g;
  const trim = B.MeshBuilder.CreateBox(`${nodeDef.id}_trim`, { width: 1.0, height: 0.04, depth: 0.68 }, scene);
  trim.position.y = 1.05; trim.material = mats.gold; trim.parent = g;
  const mon = B.MeshBuilder.CreateBox(`${nodeDef.id}_mon`, { width: 0.80, height: 0.48, depth: 0.06 }, scene);
  mon.position.set(0, 1.34, -0.14); mon.material = mats.screenMat; mon.parent = g;

  const glowMat = new B.PBRMaterial(`dnGlow_${nodeDef.id}`, scene);
  glowMat.albedoColor = B.Color3.FromHexString(accentHex);
  glowMat.emissiveColor = B.Color3.FromHexString(accentHex).scale(1.8);
  glowMat.roughness = 0.18;

  const diamond = B.MeshBuilder.CreatePolyhedron(`${nodeDef.id}_dia`, { type: 1, size: 0.24 }, scene);
  diamond.position.set(0, 2.0, 0); diamond.material = glowMat; diamond.parent = g;

  const ring = B.MeshBuilder.CreateTorus(`${nodeDef.id}_ring`, { diameter: 1.85, thickness: 0.06, tessellation: 24 }, scene);
  ring.position.set(0, 0.05, 0); ring.material = glowMat; ring.parent = g;
  addFloorGlowPool(scene, parent, makeFloorGlowMat(scene, accentHex, 0.28), nodeDef.x, nodeDef.z, 3.6);

  return {
    id: nodeDef.id, label: nodeDef.label, x: nodeDef.x, z: nodeDef.z,
    mesh: diamond, ring, collected: false, collecting: false, collectT: 0,
    collect() {
      this.collected = true; this.collecting = false;
      diamond.setEnabled(false); ring.setEnabled(false); mon.material = mats.charcoal;
    },
    startCollect() {
      if (this.collected || this.collecting) return;
      this.collected = true; this.collecting = true; this.collectT = 0;
    },
    reset() {
      this.collected = false; this.collecting = false; this.collectT = 0;
      diamond.setEnabled(true); diamond.position.set(0, 2.0, 0); diamond.scaling.set(1, 1, 1);
      ring.setEnabled(true); ring.scaling.set(1, 1, 1); mon.material = mats.screenMat;
    },
    tick(t, dt = 0.016) {
      if (this.collecting) {
        this.collectT += dt;
        const k = Math.min(1, this.collectT / 0.68);
        diamond.rotation.y += dt * 14;
        diamond.position.y = 2.0 + k * 1.4;
        const sc = Math.max(0.01, 1 - k * 0.92);
        diamond.scaling.set(sc, sc, sc);
        ring.scaling.set(1 + k * 1.35, 1, 1 + k * 1.35);
        if (k >= 1) {
          this.collecting = false; diamond.setEnabled(false); ring.setEnabled(false); mon.material = mats.charcoal;
        }
        return;
      }
      if (this.collected) return;
      diamond.rotation.y = t * 1.9;
      diamond.position.y = 1.98 + Math.sin(t * 3.1) * 0.12;
      const s = 1 + Math.sin(t * 4.0) * 0.08;
      ring.scaling.set(s, 1, s);
    },
  };
}

function addCeilingRings(scene, parent, mats, glowMat) {
  const ceil = B.MeshBuilder.CreateCylinder("ceilSlab", { diameter: OUTER_R * 2 + 0.4, height: 0.14, tessellation: 48 }, scene);
  ceil.position.y = FLOOR_H - 0.18; ceil.material = mats.obsidian; ceil.isPickable = false; ceil.parent = parent;
  [10.2, 17.0].forEach((rad, i) => {
    const lt = B.MeshBuilder.CreateTorus(`ceilLt_${i}`, { diameter: rad * 2, thickness: 0.11, tessellation: 48 }, scene);
    lt.position.y = FLOOR_H - 0.28; lt.material = glowMat; lt.parent = parent;
  });
}

function buildFloor0Lobby(scene, fObj, mats, shadowGen, plantPlacements) {
  const { group, colliders, coverBoxes } = fObj;
  const floor = B.MeshBuilder.CreateCylinder("f0Slab", { diameter: OUTER_R * 2 + 0.8, height: 0.16, tessellation: 48 }, scene);
  floor.position.y = 0.02; floor.material = mats.secFloor; floor.receiveShadows = true; floor.parent = group;

  for (let z = -2; z >= -21; z -= 2.8) {
    [-1.4, 1.4].forEach((cx) => {
      const strip = B.MeshBuilder.CreateBox(`f0Ex_${z}_${cx}`, { width: 0.28, height: 0.03, depth: 1.4 }, scene);
      strip.position.set(cx, 0.11, z); strip.material = mats.redGlow; strip.parent = group;
    });
  }
  const exArc = B.MeshBuilder.CreateTorus("f0RunRing", { diameter: 15.6, thickness: 0.12, tessellation: 40 }, scene);
  exArc.position.y = 0.11; exArc.material = mats.redGlow; exArc.parent = group;

  addBox(scene, group, fObj, "f0RecDesk", 4.6, 1.15, 1.2, 9.8, 0.58, -11.2, mats.walnut, { collide: true, shadowGen });
  addBox(scene, group, fObj, "f0RecTop", 4.8, 0.12, 1.35, 9.8, 1.18, -11.2, mats.gold, {});
  buildErgonomicChair(scene, group, mats, 9.8, -9.8, Math.PI, mats.leather);

  [-7.2, 7.2].forEach((tx, i) => {
    addBox(scene, group, fObj, `f0Turn_${i}`, 2.6, 1.05, 0.7, tx, 0.53, -15.5, mats.steel, { collide: true, cover: false, shadowGen });
  });
  [-13.5, -13.5].forEach((bx, i) => {
    addBox(scene, group, fObj, `f0Sofa_${i}`, 3.2, 0.75, 1.1, bx, 0.38, -7.0 + i * 5.2, mats.leather, { collide: true, cover: false });
  });
  buildArcFloorLamp(scene, group, mats, -15.8, -8.8);

  [[-9.5, -4.5], [9.5, -4.5], [-12.5, 4.5], [12.5, 4.5], [-6.8, -19.2], [6.8, -19.2]].forEach(([px, pz], i) => {
    const col = B.MeshBuilder.CreateCylinder(`f0Col_${i}`, { diameter: 1.05, height: FLOOR_H - 0.3, tessellation: 14 }, scene);
    col.position.set(px, (FLOOR_H - 0.3) / 2, pz); col.material = mats.obsidian; col.parent = group;
    const band = B.MeshBuilder.CreateTorus(`f0ColB_${i}`, { diameter: 1.1, thickness: 0.08, tessellation: 16 }, scene);
    band.position.set(px, 2.2, pz); band.material = mats.redGlow; band.parent = group;
    const b = { minX: px - 0.58, maxX: px + 0.58, minZ: pz - 0.58, maxZ: pz + 0.58, height: FLOOR_H };
    colliders.push(b); coverBoxes.push(b);
  });

  [-4.6, 4.6].forEach((gx) => {
    const post = B.MeshBuilder.CreateBox("f0ExitPost", { width: 0.45, height: 4.2, depth: 0.45 }, scene);
    post.position.set(gx, 2.1, -OUTER_R + 0.1); post.material = mats.greenGlow; post.parent = group;
  });

  // Real rigged indoor_plant.glb planters around lobby
  [[-16.2, -11.5], [16.2, -11.5], [-15.8, 12.2], [15.8, 12.2]].forEach(([px, pz]) => {
    plantPlacements.push({ floor: 0, x: px, z: pz, scale: 1.05 });
  });

  addCeilingRings(scene, group, mats, mats.redGlow);
  fObj.exitTrigger = { x: 0, z: -OUTER_R + 0.2, radius: 4.8 };
}

function buildFloor1Executive(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements) {
  const { group } = fObj;
  const floor = B.MeshBuilder.CreateCylinder("f1Slab", { diameter: OUTER_R * 2, height: 0.14, tessellation: 48 }, scene);
  floor.position.y = 0.02; floor.material = mats.execFloor; floor.receiveShadows = true; floor.parent = group;

  const carpet = B.MeshBuilder.CreateTorus("f1Carp", { diameter: 20.5, thickness: 2.2, tessellation: 48 }, scene);
  carpet.scaling.y = 0.04; carpet.position.y = 0.08; carpet.material = mats.walnut; carpet.parent = group;

  // Yashraj-style walnut + brass + glass framed room partitions with illuminated room signs!
  buildFramedPartition(scene, group, mats, fObj, -8.4, -5.8, -8.4, -1.2, 3.4, "Boardroom", "#D4A84F");
  buildFramedPartition(scene, group, mats, fObj,  8.4, -4.4,  8.4,  0.2, 3.4, "CEO Suite", "#D4A84F");
  buildFramedPartition(scene, group, mats, fObj, -7.2, -16.2, -4.4, -16.2, 3.1, "Lounge", "#D4A84F");
  buildFramedPartition(scene, group, mats, fObj,  4.4, -16.2,  7.2, -16.2, 3.1, "Operations", "#D4A84F");

  // Executive Walnut Boardroom Table + 6 REAL Ergonomic Conference Chairs!
  addBox(scene, group, fObj, "f1Board", 2.4, 0.14, 5.4, -15.4, 0.78, -2.2, mats.walnut, { collide: true, cover: false, shadowGen });
  addBox(scene, group, fObj, "f1BoardBase", 1.1, 0.72, 3.8, -15.4, 0.36, -2.2, mats.obsidian, {});
  [-3.8, -2.2, -0.6].forEach((cz) => {
    buildErgonomicChair(scene, group, mats, -17.0, cz, Math.PI / 2, mats.leather);
    buildErgonomicChair(scene, group, mats, -13.8, cz, -Math.PI / 2, mats.leather);
  });

  // Low walnut credenzas flanking arrival view (unobstructed spawn camera!)
  addBox(scene, group, fObj, "f1Cred1", 3.6, 1.48, 0.65, -4.6, 0.74, -8.2, mats.walnut, { collide: true, shadowGen });
  addBox(scene, group, fObj, "f1Cred2", 3.6, 1.48, 0.65,  4.6, 0.74, -8.2, mats.walnut, { collide: true, shadowGen });

  // REAL gaming_setup_opt.glb rigs (desk + chair + curved ultrawide monitor + PC tower!)
  pcPlacements.push(
    { floor: 1, x:  15.6, z:  3.8, rotY: -1.5, scale: 1.16, shadow: true },
    { floor: 1, x: -10.8, z: 15.6, rotY: Math.PI, scale: 1.12 },
    { floor: 1, x:  11.4, z: -15.2, rotY: 0.25, scale: 1.12 }
  );

  // Espresso Lounge Bar + Bookshelf + Glass ML Whiteboard + Arc Lamp + Spinning Globe Sculpture!
  buildCoffeeLoungeBar(scene, group, mats, fObj, 19.8, 0.2, 0);
  buildBookshelf(scene, group, mats, fObj, 18.8, 7.6, -0.45);
  buildGlassWhiteboardStand(scene, group, mats, fObj, -19.2, -6.5, 1.2, "clean");
  buildArcFloorLamp(scene, group, mats, -1.8, -18.5);
  buildHeroCenterpiece(scene, group, mats, fObj, "globe", -5.8, 17.8, "#D4A84F");

  addBox(scene, group, fObj, "f1Sofa1", 3.0, 0.85, 1.0, 0, 0.42, -18.6, mats.leather, { collide: true, cover: false });
  addBox(scene, group, fObj, "f1Sofa2", 2.8, 0.85, 1.0, -3.8, 0.42, 18.6, mats.leather, { collide: true, cover: false });
  addBox(scene, group, fObj, "f1GoldBand", 0.3, 3.0, 2.2, 0, 1.5, -CORE_R - 0.12, mats.gold, {});

  // Real rigged indoor_plant.glb + lush botanical leaf planters!
  [[-18.8, -8.2], [18.8, -8.2], [-18.2, 8.2], [18.2, 8.2], [-4.4, 18.6], [4.4, 18.6]].forEach(([x, z], i) => {
    plantPlacements.push({ floor: 1, x, z, scale: 0.96 + (i % 2) * 0.16 });
  });
  buildBotanicalPlanter(scene, group, mats, -7.4, -7.8, 0);
  buildBotanicalPlanter(scene, group, mats,  7.4, -7.8, 1);

  addCeilingRings(scene, group, mats, mats.amberGlow);
}

function buildFloor2RD(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements) {
  const { group } = fObj;
  const floor = B.MeshBuilder.CreateCylinder("f2Slab", { diameter: OUTER_R * 2, height: 0.14, tessellation: 48 }, scene);
  floor.position.y = 0.02; floor.material = mats.rdFloor; floor.receiveShadows = true; floor.parent = group;

  const ring = B.MeshBuilder.CreateTorus("f2Ring", { diameter: 25.0, thickness: 0.16, tessellation: 48 }, scene);
  ring.position.y = 0.09; ring.material = mats.tealGlow; ring.parent = group;

  // Framed lab partitions with room name signs
  buildFramedPartition(scene, group, mats, fObj, -13.4, -2.2, -13.4, 2.6, 3.2, "Optics Lab", "#14B8A6");
  buildFramedPartition(scene, group, mats, fObj,  13.4, -2.2,  13.4, 2.6, 3.2, "Proto Bay", "#14B8A6");

  addBox(scene, group, fObj, "f2CabN1", 2.8, 2.15, 0.85, -4.5, 1.08, -11.5, mats.wallLab, { collide: true, shadowGen });
  addBox(scene, group, fObj, "f2CabN2", 2.8, 2.15, 0.85,  4.5, 1.08, -11.5, mats.wallLab, { collide: true, shadowGen });
  addBox(scene, group, fObj, "f2RackW", 1.1, 2.3, 2.6, -19.2, 1.15, -5.8, mats.rackTeal, { collide: true, shadowGen });
  addBox(scene, group, fObj, "f2RackE", 1.1, 2.3, 2.6,  19.2, 1.15,  5.2, mats.rackTeal, { collide: true, shadowGen });

  // Acoustic Focus Pod + Glass Gradient Descent Whiteboard + Bookshelf!
  buildAcousticFocusPod(scene, group, mats, fObj, -6.2, 17.8, Math.PI * 0.82);
  buildAcousticFocusPod(scene, group, mats, fObj,  6.2, 17.8, -Math.PI * 0.82);
  buildGlassWhiteboardStand(scene, group, mats, fObj, -10.8, -18.2, 0.25, "gradient");
  buildBookshelf(scene, group, mats, fObj, 10.8, -18.2, -0.25);

  // REAL gaming_setup_opt.glb rigs for R&D workstations
  pcPlacements.push(
    { floor: 2, x: -19.0, z:   2.8, rotY: Math.PI / 2, scale: 1.14, shadow: true },
    { floor: 2, x:  18.8, z: -10.5, rotY: -Math.PI / 2, scale: 1.14 },
    { floor: 2, x:  -5.2, z: -18.2, rotY: 0.15, scale: 1.12 },
    { floor: 2, x:   5.2, z: -18.2, rotY: -0.15, scale: 1.12 }
  );

  // Animated robotic/data centerpiece sculpture
  buildHeroCenterpiece(scene, group, mats, fObj, "quantum", 0, -10.2, "#14B8A6");

  // Real rigged animated indoor_plant.glb plants
  [[-16.8, -11.5], [16.8, 12.2], [-15.8, 14.5], [15.8, -14.5]].forEach(([x, z]) => {
    plantPlacements.push({ floor: 2, x, z, scale: 0.98 });
  });
  addCeilingRings(scene, group, mats, mats.tealGlow);
}

function buildFloor3AI(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements) {
  const { group } = fObj;
  const floor = B.MeshBuilder.CreateCylinder("f3Slab", { diameter: OUTER_R * 2, height: 0.14, tessellation: 48 }, scene);
  floor.position.y = 0.02; floor.material = mats.aiFloor; floor.receiveShadows = true; floor.parent = group;

  [[-6.8, -1.5, 0.35], [6.8, -1.5, -0.35], [0, -13.2, 0]].forEach(([x, z, rot], i) => {
    const mon = B.MeshBuilder.CreateBox(`f3Wall_${i}`, { width: i === 2 ? 5.2 : 0.36, height: 2.6, depth: i === 2 ? 0.36 : 3.8 }, scene);
    mon.position.set(x, 1.6, z); mon.rotation.y = rot; mon.material = mats.wallDark; mon.parent = group;
    const scr = B.MeshBuilder.CreateBox(`f3Scr_${i}`, { width: i === 2 ? 4.8 : 0.42, height: 2.0, depth: i === 2 ? 0.42 : 3.4 }, scene);
    scr.position.set(x, 1.65, z); scr.rotation.y = rot; scr.material = mats.screenMat; scr.parent = group;
    const ex = i === 2 ? 2.6 : 0.45, ez = i === 2 ? 0.45 : 1.95;
    const box = { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height: 2.8 };
    fObj.colliders.push(box); fObj.coverBoxes.push(box);
  });

  [[-19.5, 8.2], [-19.5, 1.0], [19.5, 8.2], [19.5, 1.0], [-10.0, -18.5], [10.0, -18.5]].forEach(([rx, rz], i) => {
    addBox(scene, group, fObj, `f3GPU_${i}`, 1.25, 2.45, 2.5, rx, 1.22, rz, mats.rackTeal, { collide: true, shadowGen, rotY: i >= 4 ? Math.PI / 2 : 0 });
  });

  // REAL gaming_setup_opt.glb AI research rigs
  pcPlacements.push(
    { floor: 3, x: -14.2, z:  4.2, rotY:  1.5, scale: 1.15, shadow: true },
    { floor: 3, x:  14.2, z:  4.2, rotY: -1.5, scale: 1.15 },
    { floor: 3, x:  -5.2, z: 16.5, rotY:  2.8, scale: 1.12 },
    { floor: 3, x:   5.2, z: 16.5, rotY: -2.8, scale: 1.12 }
  );

  // Double-Helix Embedding Sculpture + K-Means Glass Whiteboard + Plants!
  buildHeroCenterpiece(scene, group, mats, fObj, "helix", 0, -17.4, "#38BDF8");
  buildGlassWhiteboardStand(scene, group, mats, fObj, -9.8, 17.5, Math.PI - 0.3, "kmeans");
  buildGlassWhiteboardStand(scene, group, mats, fObj,  9.8, 17.5, Math.PI + 0.3, "gradient");

  [[-17.2, -10.8], [17.2, -10.8], [-15.8, 14.2], [15.8, 14.2]].forEach(([x, z]) => {
    plantPlacements.push({ floor: 3, x, z, scale: 0.98 });
  });
  addCeilingRings(scene, group, mats, mats.skyGlow);
}

function buildFloor4Security(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements) {
  const { group } = fObj;
  const floor = B.MeshBuilder.CreateCylinder("f4Slab", { diameter: OUTER_R * 2, height: 0.14, tessellation: 48 }, scene);
  floor.position.y = 0.02; floor.material = mats.secFloor; floor.receiveShadows = true; floor.parent = group;

  const racks = [
    [-7.8, -5.0, 0], [-7.8, 2.0, 0], [7.8, -5.0, 0], [7.8, 2.0, 0],
    [-15.6, -7.8, 0.4], [15.6, -7.8, -0.4], [-15.2, 11.2, -0.5], [15.2, 11.2, 0.5],
    [-5.0, -18.8, Math.PI / 2], [5.0, -18.8, Math.PI / 2],
  ];
  racks.forEach(([rx, rz, rot], i) => {
    addBox(scene, group, fObj, `f4Rack_${i}`, 1.15, 2.65, 2.9, rx, 1.32, rz, mats.rackRed, { collide: true, shadowGen, rotY: rot });
  });

  [[-19.8, -2.0], [19.8, -2.0]].forEach(([cx, cz], i) => {
    const cyl = B.MeshBuilder.CreateCylinder(`f4Cool_${i}`, { diameter: 2.0, height: 3.8, tessellation: 14 }, scene);
    cyl.position.set(cx, 1.9, cz); cyl.material = mats.steel; cyl.parent = group;
    const led = B.MeshBuilder.CreateTorus(`f4CoolL_${i}`, { diameter: 2.06, thickness: 0.09, tessellation: 18 }, scene);
    led.position.set(cx, 2.6, cz); led.material = mats.redGlow; led.parent = group;
    const box = { minX: cx - 1.1, maxX: cx + 1.1, minZ: cz - 1.1, maxZ: cz + 1.1, height: 3.8 };
    fObj.colliders.push(box); fObj.coverBoxes.push(box);
  });

  // REAL gaming_setup_opt.glb SOC command rig + Anomaly whiteboard + Containment Core + Plants
  pcPlacements.push(
    { floor: 4, x: 0, z: -7.4, rotY: Math.PI, scale: 1.22, shadow: true },
    { floor: 4, x: 10.6, z: 14.5, rotY: -2.4, scale: 1.12 }
  );
  buildGlassWhiteboardStand(scene, group, mats, fObj, -5.8, 17.8, Math.PI, "sec");
  buildHeroCenterpiece(scene, group, mats, fObj, "quantum", 5.8, 17.8, "#F43F5E");

  [[-18.2, 7.6], [18.2, 7.6]].forEach(([x, z]) => {
    plantPlacements.push({ floor: 4, x, z, scale: 0.92 });
  });

  const ring = B.MeshBuilder.CreateTorus("f4VaultRing", { diameter: 14.8, thickness: 0.14, tessellation: 48 }, scene);
  ring.position.y = 0.09; ring.material = mats.redGlow; ring.parent = group;
  addCeilingRings(scene, group, mats, mats.redGlow);
}

export function buildAllFloors(scene, mats, shadowGen) {
  const floors = {};
  const pcPlacements = [];
  const plantPlacements = [];

  for (const id of [0, 1, 2, 3, 4]) {
    const def = FLOOR_DEFS[id];
    const group = new B.TransformNode(`floorGroup_${id}`, scene);
    group.position.y = id * FLOOR_H;

    const fObj = {
      id, group, colliders: [], coverBoxes: [], dataNodes: [], heroAnims: [],
      elevatorTerminal: null, exitTrigger: null,
      setVisible(v) { group.setEnabled(v); },
    };

    if (id === 0) buildFloor0Lobby(scene, fObj, mats, shadowGen, plantPlacements);
    else if (id === 1) buildFloor1Executive(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements);
    else if (id === 2) buildFloor2RD(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements);
    else if (id === 3) buildFloor3AI(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements);
    else if (id === 4) buildFloor4Security(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements);

    fObj.elevatorTerminal = addElevatorLobby(scene, group, mats, def, id);
    if (Array.isArray(def.dataNodes)) {
      def.dataNodes.forEach((nd) => fObj.dataNodes.push(addDataNode(scene, group, mats, nd, def.accent)));
    }

    const fLight = new B.PointLight(`fLight_${id}`, new B.Vector3(0, FLOOR_H - 1.1, -11.5), scene);
    fLight.intensity = id === 4 ? 1.25 : id === 1 ? 1.55 : 1.35;
    fLight.range = 44;
    fLight.diffuse = B.Color3.FromHexString(
      id === 1 ? "#FFF0D6" : id === 2 ? "#D7FFF9" : id === 3 ? "#DCEFFF" : id === 4 ? "#FFD1DC" : "#FFE4E6"
    );
    fLight.parent = group;

    const fLight2 = new B.PointLight(`fLightB_${id}`, new B.Vector3(0, FLOOR_H - 1.1, 11.5), scene);
    fLight2.intensity = 1.15;
    fLight2.range = 40;
    fLight2.diffuse = fLight.diffuse;
    fLight2.parent = group;

    // Freeze static architecture world matrices immediately for silky 60 FPS!
    freezeStaticFloorMeshes(fObj);
    floors[id] = fObj;
  }

  return { floors, pcPlacements, plantPlacements };
}
