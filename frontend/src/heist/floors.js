// Multi-Room Architectural Floors (Babylon.js — Inspired by Yashrajdesai99/BlackVault!)
// EVERY heist floor (1–4) now has 4 REAL enclosed named rooms (SW, NW, SE, NE) built with
// walnut + brushed-brass + translucent glass walls, wide 4m doorways, illuminated room signs,
// ergonomic chairs, gaming_setup_opt.glb rigs, animated indoor_plant.glb plants, bookshelves,
// espresso lounge bar, glass ML whiteboards, and 1 DATA NODE SQUARELY INSIDE EACH ROOM!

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

export const ROOM_SUITE_META = {
  4: {
    sw: "Encryption Vault",
    se: "Global Client Core",
    nw: "Audit Archive",
    ne: "SOC Command Suite",
    hall: "Central Vault Atrium",
  },
  3: {
    sw: "Neural Lab",
    se: "Forecast Bay",
    nw: "Training Pipeline",
    ne: "Vector Studio",
    hall: "AI Research Spine",
  },
  2: {
    sw: "Optics Lab",
    se: "Materials Lab",
    nw: "Sensor Bay",
    ne: "Bio-Neural Bench",
    hall: "R&D Prototype Hall",
  },
  1: {
    sw: "Boardroom",
    se: "CEO Suite",
    nw: "Reception Suite",
    ne: "Operations Lounge",
    hall: "Executive Atrium",
  },
};

export function getRoomNameAt(floorNum, x, z) {
  const m = ROOM_SUITE_META[floorNum];
  if (!m) return "Ground Extraction Lobby";
  if (z >= 4.8 && z <= 9.0 && Math.abs(x) <= 3.6) return "Elevator Lobby";
  if (x <= -8.2 && z >= -10.8 && z <= -1.6) return m.sw;
  if (x >= 8.2 && z >= -10.8 && z <= -1.6) return m.se;
  if (x <= -8.2 && z >= 5.2 && z <= 14.4) return m.nw;
  if (x >= 8.2 && z >= 5.2 && z <= 14.4) return m.ne;
  return m.hall;
}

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

/** Builds Yashraj's 4 real framed glass+walnut+brass rooms with wide 4m doorway arches! */
function buildFourSuiteRooms(scene, group, mats, fObj, floorId, accentHex) {
  const m = ROOM_SUITE_META[floorId];
  const glowMat = makeFloorGlowMat(scene, accentHex, 0.25);

  const makeRoom = (side, z0, z1, label) => {
    const wallX = side < 0 ? -8.2 : 8.2;
    const outerX = side < 0 ? -17.2 : 17.2;
    const midZ = (z0 + z1) / 2;

    // Front inner hallway glass wall split by a WIDE 4.0m open doorway facing central core!
    buildFramedPartition(scene, group, mats, fObj, wallX, z0, wallX, midZ - 2.0, 3.25);
    buildFramedPartition(scene, group, mats, fObj, wallX, midZ + 2.0, wallX, z1, 3.25);

    // Overhead illuminated room header sign above doorway arch (BlackVault Obsidian/Yellow!)
    const hdr = B.MeshBuilder.CreateBox("rmHdr", { width: 0.30, height: 0.72, depth: 4.1 }, scene);
    hdr.position.set(wallX, 3.45, midZ); hdr.material = mats.obsidian; hdr.parent = group;
    const signTex = new B.DynamicTexture(`rmS_${floorId}_${label}`, { width: 512, height: 100 }, scene, true);
    const sctx = signTex.getContext();
    sctx.fillStyle = "#0E0E0E"; sctx.fillRect(0, 0, 512, 100);
    sctx.fillStyle = "#FFD400"; sctx.fillRect(0, 0, 512, 6); sctx.fillRect(0, 94, 512, 6);
    sctx.fillStyle = "#F2EDE4"; sctx.font = "800 32px 'Archivo', sans-serif"; sctx.textAlign = "center";
    sctx.fillText(label.toUpperCase(), 256, 62, 470);
    signTex.update();
    const sMat = new B.StandardMaterial(`rmSMat_${floorId}_${label}`, scene);
    sMat.diffuseTexture = signTex; sMat.emissiveTexture = signTex;
    sMat.emissiveColor = new B.Color3(0.95, 0.95, 0.95); sMat.backFaceCulling = false;
    const sign = B.MeshBuilder.CreatePlane(`rmSignP_${floorId}_${label}`, { width: 3.6, height: 0.68 }, scene);
    sign.position.set(wallX + (side < 0 ? 0.18 : -0.18), 3.45, midZ);
    sign.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2;
    sign.material = sMat; sign.parent = group;

    // Side wing glass divider walls leaving wide access to curved outer circular ring!
    buildFramedPartition(scene, group, mats, fObj, wallX, z0, outerX - side * 2.2, z0, 3.15);
    buildFramedPartition(scene, group, mats, fObj, wallX, z1, outerX - side * 2.2, z1, 3.15);

    // Subtle luminous floor bounce pool inviting player into each named room
    addFloorGlowPool(scene, group, glowMat, side < 0 ? -13.2 : 13.2, midZ, 6.0);
  };

  makeRoom(-1, -10.8, -1.6, m.sw);
  makeRoom( 1, -10.8, -1.6, m.se);
  makeRoom(-1,   5.2, 14.4, m.nw);
  makeRoom( 1,   5.2, 14.4, m.ne);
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
  statusMat.albedoColor = B.Color3.FromHexString(floorId === 0 ? "#22C55E" : "#FFD400");
  statusMat.emissiveColor = B.Color3.FromHexString(floorId === 0 ? "#22C55E" : "#FFD400").scale(1.4);
  statusMat.roughness = 0.25;

  const bar = B.MeshBuilder.CreateBox(`elvBar_${floorId}`, { width: 3.6, height: 0.18, depth: 0.22 }, scene);
  bar.position.set(0, 3.22, CORE_R + 0.28); bar.material = statusMat; bar.parent = parent;

  const signTex = new B.DynamicTexture(`elvSign_${floorId}`, { width: 512, height: 128 }, scene, true);
  const ctx = signTex.getContext();
  ctx.fillStyle = "#0E0E0E"; ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = "#FFD400"; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = "#F2EDE4"; ctx.font = "900 40px 'Archivo', sans-serif"; ctx.textAlign = "center";
  ctx.fillText(`ELEVATOR · FL ${floorDef.code}`, 256, 56);
  ctx.fillStyle = "#FFD400"; ctx.font = "600 22px 'JetBrains Mono', monospace";
  ctx.fillText(floorId === 0 ? "EXIT SOUTH TO SUV" : floorId === 1 ? "DESCEND TO EXTRACTION" : `DESCEND TO FL 0${floorId - 1}`, 256, 98);
  signTex.update();
  const sMat = new B.StandardMaterial(`elvSMat_${floorId}`, scene);
  sMat.diffuseTexture = signTex;
  sMat.emissiveTexture = signTex;
  sMat.emissiveColor = new B.Color3(0.92, 0.92, 0.92);
  sMat.specularColor = B.Color3.Black();
  sMat.disableLighting = true;
  const sign = B.MeshBuilder.CreatePlane(`elvSignP_${floorId}`, { width: 3.6, height: 0.9 }, scene);
  sign.position.set(0, 3.92, CORE_R + 0.28); sign.rotation.y = Math.PI; sign.material = sMat; sign.parent = parent;

  const kiosk = B.MeshBuilder.CreateBox(`elvKiosk_${floorId}`, { width: 0.48, height: 1.32, depth: 0.34 }, scene);
  kiosk.position.set(2.3, 0.66, CORE_R + 0.42); kiosk.material = mats.charcoal; kiosk.parent = parent;
  const kPad = B.MeshBuilder.CreateBox(`elvPad_${floorId}`, { width: 0.34, height: 0.28, depth: 0.05 }, scene);
  kPad.position.set(2.3, 1.15, CORE_R + 0.60); kPad.material = statusMat; kPad.parent = parent;

  const ring = B.MeshBuilder.CreateTorus(`elvRing_${floorId}`, { diameter: 2.3, thickness: 0.06, tessellation: 24 }, scene);
  ring.position.set(0, 0.115, ez); ring.material = statusMat; ring.parent = parent;
  addFloorGlowPool(scene, parent, makeFloorGlowMat(scene, "#FFD400", 0.32), 0, ez, 5.2);

  let unlocked = floorId === 0;
  return {
    x: 0, z: ez, doorL, doorR, statusLightMat: statusMat, ring,
    setUnlocked(val) {
      unlocked = val;
      const col = B.Color3.FromHexString(val ? "#22C55E" : "#FFD400");
      statusMat.albedoColor = col; statusMat.emissiveColor = col.scale(1.5);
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
  const trim = B.MeshBuilder.CreateBox(`${nodeDef.id}_trim`, { width: 1.0, height: 0.05, depth: 0.68 }, scene);
  trim.position.y = 1.05; trim.material = mats.gold; trim.parent = g;
  const mon = B.MeshBuilder.CreateBox(`${nodeDef.id}_mon`, { width: 0.80, height: 0.48, depth: 0.06 }, scene);
  mon.position.set(0, 1.34, -0.14); mon.material = mats.screenMat; mon.parent = g;

  const glowMat = new B.PBRMaterial(`dnGlow_${nodeDef.id}`, scene);
  glowMat.albedoColor = B.Color3.FromHexString("#FFD400");
  glowMat.emissiveColor = B.Color3.FromHexString("#FFD400").scale(1.8);
  glowMat.roughness = 0.16;

  const diamond = B.MeshBuilder.CreatePolyhedron(`${nodeDef.id}_dia`, { type: 1, size: 0.26 }, scene);
  diamond.position.set(0, 2.02, 0); diamond.material = glowMat; diamond.parent = g;

  const ring = B.MeshBuilder.CreateTorus(`${nodeDef.id}_ring`, { diameter: 1.9, thickness: 0.065, tessellation: 24 }, scene);
  ring.position.set(0, 0.115, 0); ring.material = glowMat; ring.parent = g;
  addFloorGlowPool(scene, parent, makeFloorGlowMat(scene, accentHex || "#FFD400", 0.30), nodeDef.x, nodeDef.z, 3.8);

  return {
    id: nodeDef.id, label: nodeDef.label, room: nodeDef.room || "", x: nodeDef.x, z: nodeDef.z,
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
      diamond.setEnabled(true); diamond.position.set(0, 2.02, 0); diamond.scaling.set(1, 1, 1);
      ring.setEnabled(true); ring.scaling.set(1, 1, 1); mon.material = mats.screenMat;
    },
    tick(t, dt = 0.016) {
      if (this.collecting) {
        this.collectT += dt;
        const k = Math.min(1, this.collectT / 0.68);
        diamond.rotation.y += dt * 14;
        diamond.position.y = 2.02 + k * 1.4;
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
      diamond.position.y = 2.0 + Math.sin(t * 3.1) * 0.12;
      const s = 1 + Math.sin(t * 4.0) * 0.08;
      ring.scaling.set(s, 1, s);
    },
  };
}

function addCeilingRings(scene, parent, mats, glowMat) {
  const ceil = B.MeshBuilder.CreateCylinder("ceilSlab", { diameter: OUTER_R * 2 + 0.6, height: 0.14, tessellation: 56 }, scene);
  ceil.position.y = FLOOR_H - 0.18; ceil.material = mats.ceiling || mats.obsidian; ceil.isPickable = false; ceil.parent = parent;
  // Architectural circular walnut soffit halo & LED accent ring
  const ring = B.MeshBuilder.CreateTorus("ceilLedRing", { diameter: 28.5, thickness: 0.14, tessellation: 56 }, scene);
  ring.position.y = FLOOR_H - 0.34; ring.material = glowMat; ring.parent = parent;
  const innerRing = B.MeshBuilder.CreateTorus("ceilInnerRing", { diameter: 14.2, thickness: 0.22, tessellation: 44 }, scene);
  innerRing.position.y = FLOOR_H - 0.30; innerRing.material = mats.walnut; innerRing.parent = parent;
}

function makeSqFloor(scene, name, mat, parent) {
  const slab = B.MeshBuilder.CreateCylinder(name, { diameter: OUTER_R * 2, height: 0.16, tessellation: 56 }, scene);
  slab.position.y = 0.02; slab.material = mat; slab.receiveShadows = true; slab.parent = parent;
  return slab;
}

function buildFloor0Lobby(scene, fObj, mats, shadowGen, plantPlacements) {
  const { group, colliders, coverBoxes } = fObj;
  const floor = makeSqFloor(scene, "f0Slab", mats.secFloor, group);

  for (let z = -2; z >= -21; z -= 2.8) {
    [-1.4, 1.4].forEach((cx) => {
      const strip = B.MeshBuilder.CreateBox(`f0Ex_${z}_${cx}`, { width: 0.28, height: 0.03, depth: 1.4 }, scene);
      strip.position.set(cx, 0.11, z); strip.material = mats.redGlow; strip.parent = group;
    });
  }
  addBox(scene, group, fObj, "f0RecDesk", 4.6, 1.15, 1.2, 9.8, 0.58, -11.2, mats.walnut, { collide: true, shadowGen });
  addBox(scene, group, fObj, "f0RecTop", 4.8, 0.12, 1.35, 9.8, 1.18, -11.2, mats.gold, {});
  buildErgonomicChair(scene, group, mats, 9.8, -9.8, Math.PI, mats.leather);
  [-7.2, 7.2].forEach((tx, i) => {
    addBox(scene, group, fObj, `f0Turn_${i}`, 2.6, 1.05, 0.7, tx, 0.53, -15.5, mats.steel, { collide: true, cover: false, shadowGen });
  });
  [[-9.5, -4.5], [9.5, -4.5], [-6.8, -19.2], [6.8, -19.2]].forEach(([px, pz], i) => {
    const col = B.MeshBuilder.CreateCylinder(`f0Col_${i}`, { diameter: 1.05, height: FLOOR_H - 0.3, tessellation: 14 }, scene);
    col.position.set(px, (FLOOR_H - 0.3) / 2, pz); col.material = mats.obsidian; col.parent = group;
    const b = { minX: px - 0.58, maxX: px + 0.58, minZ: pz - 0.58, maxZ: pz + 0.58, height: FLOOR_H };
    colliders.push(b); coverBoxes.push(b);
  });
  [-4.6, 4.6].forEach((gx) => {
    const post = B.MeshBuilder.CreateBox("f0ExitPost", { width: 0.45, height: 4.2, depth: 0.45 }, scene);
    post.position.set(gx, 2.1, -OUTER_R + 0.1); post.material = mats.greenGlow; post.parent = group;
  });
  [[-16.2, -11.5], [16.2, -11.5], [-15.8, 12.2], [15.8, 12.2]].forEach(([px, pz]) => {
    plantPlacements.push({ floor: 0, x: px, z: pz, scale: 1.05 });
  });
  addCeilingRings(scene, group, mats, mats.redGlow);
  fObj.exitTrigger = { x: 0, z: -OUTER_R + 0.2, radius: 4.8 };
}

function buildFloor1Executive(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements) {
  const { group } = fObj;
  const floor = makeSqFloor(scene, "f1Slab", mats.execFloor, group);

  buildFourSuiteRooms(scene, group, mats, fObj, 1, "#FFD400");

  // Inside SW Room (Boardroom): conference chairs & walnut table near data node
  addBox(scene, group, fObj, "f1Board", 1.8, 0.12, 3.6, -12.0, 0.78, -6.5, mats.walnut, { collide: true, cover: false, shadowGen });
  [-7.8, -6.5, -5.2].forEach((cz) => {
    buildErgonomicChair(scene, group, mats, -10.8, cz, -Math.PI / 2, mats.leather);
  });

  // Inside SE (CEO Suite), NW (Reception), NE (Operations): real gaming_setup_opt.glb rigs!
  pcPlacements.push(
    { floor: 1, x:  16.8, z: -9.2, rotY: -2.2, scale: 1.12, shadow: true },
    { floor: 1, x: -16.8, z: 13.0, rotY:  0.8, scale: 1.10 },
    { floor: 1, x:  16.8, z: 13.0, rotY: -0.8, scale: 1.10 }
  );
  buildCoffeeLoungeBar(scene, group, mats, fObj, 0, -18.2, Math.PI / 2);
  buildBookshelf(scene, group, mats, fObj, -12.0, 14.8, 0);
  buildGlassWhiteboardStand(scene, group, mats, fObj, 12.0, 14.8, Math.PI, "clean");
  buildArcFloorLamp(scene, group, mats, -4.4, -17.6);
  buildHeroCenterpiece(scene, group, mats, fObj, "globe", 0, 17.6, "#FFD400");
  buildBotanicalPlanter(scene, group, mats, -7.2, -13.2, 0);
  buildBotanicalPlanter(scene, group, mats,  7.2, -13.2, 1);

  [[-19.2, -12.6], [19.2, -12.6], [-18.2, 16.6], [18.2, 16.6]].forEach(([x, z]) => {
    plantPlacements.push({ floor: 1, x, z, scale: 1.0 });
  });
  addCeilingRings(scene, group, mats, mats.amberGlow);
}

function buildFloor2RD(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements) {
  const { group } = fObj;
  const floor = makeSqFloor(scene, "f2Slab", mats.rdFloor, group);

  buildFourSuiteRooms(scene, group, mats, fObj, 2, "#14B8A6");
  buildAcousticFocusPod(scene, group, mats, fObj, -6.2, 17.8, Math.PI * 0.82);
  buildAcousticFocusPod(scene, group, mats, fObj,  6.2, 17.8, -Math.PI * 0.82);
  buildGlassWhiteboardStand(scene, group, mats, fObj, -11.5, -10.8, 0.2, "gradient");
  buildBookshelf(scene, group, mats, fObj, 11.5, -10.8, -0.2);

  pcPlacements.push(
    { floor: 2, x: -16.8, z: -9.2, rotY:  2.2, scale: 1.12, shadow: true },
    { floor: 2, x:  16.8, z: -9.2, rotY: -2.2, scale: 1.12 },
    { floor: 2, x: -16.8, z: 13.0, rotY:  0.8, scale: 1.10 },
    { floor: 2, x:  16.8, z: 13.0, rotY: -0.8, scale: 1.10 }
  );
  buildHeroCenterpiece(scene, group, mats, fObj, "quantum", 0, -10.2, "#14B8A6");

  [[-19.2, -12.6], [19.2, -12.6], [-18.2, 16.6], [18.2, 16.6]].forEach(([x, z]) => {
    plantPlacements.push({ floor: 2, x, z, scale: 0.98 });
  });
  addCeilingRings(scene, group, mats, mats.tealGlow);
}

function buildFloor3AI(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements) {
  const { group } = fObj;
  const floor = makeSqFloor(scene, "f3Slab", mats.aiFloor, group);

  buildFourSuiteRooms(scene, group, mats, fObj, 3, "#38BDF8");
  buildGlassWhiteboardStand(scene, group, mats, fObj, -11.5, -10.8, 0.2, "kmeans");
  buildGlassWhiteboardStand(scene, group, mats, fObj,  11.5, -10.8, -0.2, "gradient");

  pcPlacements.push(
    { floor: 3, x: -16.8, z: -9.2, rotY:  2.2, scale: 1.12, shadow: true },
    { floor: 3, x:  16.8, z: -9.2, rotY: -2.2, scale: 1.12 },
    { floor: 3, x: -16.8, z: 13.0, rotY:  0.8, scale: 1.10 },
    { floor: 3, x:  16.8, z: 13.0, rotY: -0.8, scale: 1.10 }
  );
  addBox(scene, group, fObj, "f3GPU_W", 1.2, 2.4, 2.4, -15.2, 1.2, 2.0, mats.rackTeal, { collide: true, shadowGen });
  addBox(scene, group, fObj, "f3GPU_E", 1.2, 2.4, 2.4,  15.2, 1.2, 2.0, mats.rackTeal, { collide: true, shadowGen });
  buildHeroCenterpiece(scene, group, mats, fObj, "helix", 0, -16.5, "#38BDF8");

  [[-19.2, -12.6], [19.2, -12.6], [-18.2, 16.6], [18.2, 16.6]].forEach(([x, z]) => {
    plantPlacements.push({ floor: 3, x, z, scale: 0.98 });
  });
  addCeilingRings(scene, group, mats, mats.skyGlow);
}

function buildFloor4Security(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements) {
  const { group } = fObj;
  const floor = makeSqFloor(scene, "f4Slab", mats.secFloor, group);

  buildFourSuiteRooms(scene, group, mats, fObj, 4, "#F43F5E");

  [
    [-11.8, -9.2, 0], [11.8, -9.2, 0], [-11.8, 13.0, 0], [11.8, 13.0, 0]
  ].forEach(([rx, rz, rot], i) => {
    addBox(scene, group, fObj, `f4Rack_${i}`, 2.4, 2.55, 1.0, rx, 1.28, rz, mats.rackRed, { collide: true, shadowGen, rotY: rot });
  });
  buildGlassWhiteboardStand(scene, group, mats, fObj, -5.8, 17.8, Math.PI, "sec");
  buildHeroCenterpiece(scene, group, mats, fObj, "quantum", 5.8, 17.8, "#F43F5E");

  pcPlacements.push(
    { floor: 4, x: -15.6, z: -8.6, rotY:  2.2, scale: 1.08, shadow: true },
    { floor: 4, x:  15.6, z: -8.6, rotY: -2.2, scale: 1.08 },
    { floor: 4, x: -15.4, z: 12.2, rotY:  0.8, scale: 1.06 },
    { floor: 4, x:  15.4, z: 12.2, rotY: -0.8, scale: 1.06 }
  );

  [[-18.8, -12.0], [18.8, -12.0], [-17.4, 15.8], [17.4, 15.8]].forEach(([x, z]) => {
    plantPlacements.push({ floor: 4, x, z, scale: 0.94 });
  });
  buildBotanicalPlanter(scene, group, mats, -7.2, -13.2, 0);
  buildBotanicalPlanter(scene, group, mats,  7.2, -13.2, 1);

  const vaultRing = B.MeshBuilder.CreateTorus("f4VaultRing", { diameter: 12.2, thickness: 0.08, tessellation: 48 }, scene);
  vaultRing.position.y = 0.12; vaultRing.material = mats.redGlow; vaultRing.parent = group;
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

    freezeStaticFloorMeshes(fObj);
    floors[id] = fObj;
  }

  return { floors, pcPlacements, plantPlacements };
}
