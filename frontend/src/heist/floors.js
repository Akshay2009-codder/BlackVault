// Multi-Room Architectural Floors — Luxury Biome Storytelling, Hero Core & Zero Spatial Bugs!
// BlackVault Corporate Data Heist:
//   - F4 Security Vault: monolithic honed obsidian-basalt, fluted dark-titanium core, biometric laser bollards,
//                        vault bulkhead frame, floor warning chevrons & volumetric camera scanner sweeps!
//   - F3 AI Research:    dark basalt raised-floor, cyan-tinted server_rack.glb GPU banks, cooling pipes,
//                        overhead cable trays & suspended holographic telemetry rings!
//   - F2 R&D Labs:       matte terrazzo, copper/steel gantry trays, drafting alcoves, prototype carts & amber wayfinding!
//   - F1 Executive:      smoked oak flooring, warm cream plaster core flutes, legged boardroom table & coffee bar!
//   - G Escape Lobby:    pale honed travertine, velvet rope stanchions, arched security portal & double-sided EXIT gantry!

import { FLOOR_DEFS, FLOOR_H, OUTER_R, CORE_R } from "./constants.js";
import {
  makeFloorGlowMat,
  addFloorGlowPool,
  addThinInstances,
  mergeBucketByMaterial,
  buildFramedPartition,
  buildDoubleSidedSign,
  buildCoreSignPlaque,
  buildHeroCoreCladding,
  buildArchitecturalCeilingAndMullions,
  buildWayfindingChevrons,
  buildOverheadCableTray,
  buildSecurityCameraHousing,
  buildHoloRingCluster,
  buildAreaRug,
  buildDraftingTable,
  buildLoungeSofaSet,
  buildErgonomicChair,
  buildBookshelf,
  buildCoffeeLoungeBar,
  buildAcousticFocusPod,
  buildGlassWhiteboardStand,
  buildArcFloorLamp,
  buildBotanicalPlanter,
  buildBiometricLaserBollard,
  buildSecurityPortalArch,
  buildVelvetStanchions,
  buildPrototypeCart,
  buildHeroCenterpiece,
  freezeStaticFloorMeshes,
} from "./hqDecor.js";

const B = window.BABYLON;

export const ROOM_SUITE_META = {
  4: { sw: "Encryption Vault", se: "Global Client Core", nw: "Audit Archive", ne: "SOC Command Suite", hall: "Central Vault Atrium" },
  3: { sw: "Neural Lab", se: "Forecast Bay", nw: "Training Pipeline", ne: "Vector Studio", hall: "AI Research Spine" },
  2: { sw: "Optics Lab", se: "Materials Lab", nw: "Sensor Bay", ne: "Bio-Neural Bench", hall: "R&D Prototype Hall" },
  1: { sw: "Boardroom", se: "CEO Suite", nw: "Reception Suite", ne: "Operations Lounge", hall: "Executive Atrium" },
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

/** 4 BIG full-height framed corporate suites (~112 m² each, 5.0m floor-to-ceiling!) with wide 4.4m doorways! */
function buildFourSuiteRooms(scene, group, mats, fObj, floorId, accentHex, baseMat = null) {
  const m = ROOM_SUITE_META[floorId];
  const glowMat = makeFloorGlowMat(scene, accentHex, 0.20);
  const threshItems = [];

  const makeRoom = (side, z0, z1, label) => {
    const wallX = side < 0 ? -8.2 : 8.2;
    const outerX = side < 0 ? -17.8 : 17.8;
    const midZ = (z0 + z1) / 2;
    const wallH = 5.05; // Seals flush from floor top (0.10m) to ceiling slab bottom (5.15m)!

    buildFramedPartition(scene, group, mats, fObj, wallX, z0, wallX, midZ - 2.2, wallH, null, accentHex, baseMat);
    buildFramedPartition(scene, group, mats, fObj, wallX, midZ + 2.2, wallX, z1, wallH, null, accentHex, baseMat);

    // Double-sided crisp room header mounted cleanly inside the doorway lintel
    buildDoubleSidedSign(scene, group, mats, wallX, 3.92, midZ, 4.1, 0.70, 0.26, -Math.PI / 2, label, accentHex);

    // Full brass doorway lintel framing the 4.4m wide suite entry so walls read structurally complete
    const lintel = B.MeshBuilder.CreateBox(`rmLintel_${floorId}_${side}_${z0}`, { width: 0.26, height: 0.12, depth: 4.56 }, scene);
    lintel.position.set(wallX, 3.46, midZ); lintel.material = mats.steel || mats.obsidian; lintel.isPickable = false; lintel.parent = group;
    const headerWall = B.MeshBuilder.CreateBox(`rmHdrWall_${floorId}_${side}_${z0}`, { width: 0.22, height: 1.63, depth: 4.40 }, scene);
    headerWall.position.set(wallX, 4.335, midZ); headerWall.material = baseMat || mats.wallCream; headerWall.isPickable = false; headerWall.parent = group;

    threshItems.push({ x: wallX, y: 0.106, z: midZ, sx: 0.30, sy: 0.014, sz: 4.3 });
    buildFramedPartition(scene, group, mats, fObj, wallX, z0, outerX, z0, wallH, null, accentHex, baseMat);
    buildFramedPartition(scene, group, mats, fObj, wallX, z1, outerX, z1, wallH, null, accentHex, baseMat);
    addFloorGlowPool(scene, group, glowMat, side < 0 ? -13.0 : 13.0, midZ, 8.2);
  };

  makeRoom(-1, -11.2, -1.2, m.sw);
  makeRoom( 1, -11.2, -1.2, m.se);
  makeRoom(-1,   4.6, 14.6, m.nw);
  makeRoom( 1,   4.6, 14.6, m.ne);
  addThinInstances(scene, `rmThresh_${floorId}`, B.MeshBuilder.CreateBox("rtTpl", { size: 1 }, scene), mats.gold, threshItems, group, false);
}

/** Shared diegetic floor guide strips & V-chevrons pointing spawn -> rooms -> elevator (above rugs at 0.114m!). */
function addFloorWayfinding(scene, group, mats, accentMat, floorId) {
  const stripItems = [
    { x: -6.4, y: 0.111, z: 1.8, sx: 0.09, sy: 0.012, sz: 22.0 },
    { x:  6.4, y: 0.111, z: 1.8, sx: 0.09, sy: 0.012, sz: 22.0 },
    { x: -8.6, y: 0.111, z: -6.2, sx: 4.2, sy: 0.012, sz: 0.09 },
    { x:  8.6, y: 0.111, z: -6.2, sx: 4.2, sy: 0.012, sz: 0.09 },
    { x: -8.6, y: 0.111, z:  9.8, sx: 4.2, sy: 0.012, sz: 0.09 },
    { x:  8.6, y: 0.111, z:  9.8, sx: 4.2, sy: 0.012, sz: 0.09 },
  ];
  addThinInstances(scene, `wayStripInst_${floorId}`, B.MeshBuilder.CreateBox("wsTpl", { size: 1 }, scene), accentMat, stripItems, group, false);

  const chevrons = [
    { x: -7.6, z: -6.2, yaw: -Math.PI / 2, scale: 0.78 },
    { x:  7.6, z: -6.2, yaw:  Math.PI / 2, scale: 0.78 },
    { x: -7.6, z:  9.8, yaw: -Math.PI / 2, scale: 0.78 },
    { x:  7.6, z:  9.8, yaw:  Math.PI / 2, scale: 0.78 },
    { x: -6.4, z:  4.2, yaw: 0, scale: 0.65 },
    { x:  6.4, z:  4.2, yaw: 0, scale: 0.65 },
    { x: -6.4, z: -2.0, yaw: Math.PI, scale: 0.65 },
    { x:  6.4, z: -2.0, yaw: Math.PI, scale: 0.65 },
    { x: -3.2, z:  8.2, yaw: Math.PI * 0.65, scale: 0.72 },
    { x:  3.2, z:  8.2, yaw: -Math.PI * 0.65, scale: 0.72 },
  ];
  chevrons.push(floorId === 1 ? { x: 0, z: -11.4, yaw: 0, scale: 0.80 } : { x: 0, z: 12.2, yaw: Math.PI, scale: 0.76 });
  // Whisper-subtle architectural floor runner strips (no loud yellow arcade chevrons!)
  return [];
}

/** Upgraded architectural Elevator Portal (brushed stainless bevelled doors, glowing seam, biometric kiosk!). */
function addElevatorLobby(scene, parent, mats, floorDef, floorId) {
  const ez = floorDef.elevatorPos.z;
  const frameParts = [];
  const frame = B.MeshBuilder.CreateBox(`elvFrame_${floorId}`, { width: 4.4, height: 3.6, depth: 0.56 }, scene);
  frame.position.set(0, 1.8, CORE_R + 0.04); frame.material = mats.obsidian; frame.parent = parent; frameParts.push(frame);
  [-2.05, 2.05].forEach((ox) => {
    const jamb = B.MeshBuilder.CreateBox("elvJamb", { width: 0.24, height: 3.55, depth: 0.64 }, scene);
    jamb.position.set(ox, 1.78, CORE_R + 0.08); jamb.material = mats.gold; jamb.parent = parent; frameParts.push(jamb);
  });
  const header = B.MeshBuilder.CreateBox("elvHdrTrim", { width: 4.54, height: 0.18, depth: 0.66 }, scene);
  header.position.set(0, 3.58, CORE_R + 0.08); header.material = mats.gold; header.parent = parent; frameParts.push(header);
  mergeBucketByMaterial(frameParts, parent);

  const doorMat = new B.PBRMaterial(`elvDoorMat_${floorId}`, scene);
  doorMat.albedoColor = B.Color3.FromHexString("#5D6B7C");
  doorMat.metallic = 0.88; doorMat.roughness = 0.20;

  const doorL = B.MeshBuilder.CreateBox(`elvDoorL_${floorId}`, { width: 1.44, height: 3.05, depth: 0.14 }, scene);
  doorL.position.set(-0.74, 1.56, CORE_R + 0.26); doorL.material = doorMat; doorL.parent = parent;
  const doorR = B.MeshBuilder.CreateBox(`elvDoorR_${floorId}`, { width: 1.44, height: 3.05, depth: 0.14 }, scene);
  doorR.position.set(0.74, 1.56, CORE_R + 0.26); doorR.material = doorMat; doorR.parent = parent;
  // Crisp vertical brushed stainless center reveal seam
  const statusMat = new B.PBRMaterial(`elvStatusMat_${floorId}`, scene);
  statusMat.albedoColor = B.Color3.FromHexString(floorId === 0 ? "#22C55E" : "#FFD400");
  statusMat.emissiveColor = B.Color3.FromHexString(floorId === 0 ? "#22C55E" : "#FFD400").scale(1.25);
  statusMat.roughness = 0.22;

  const bar = B.MeshBuilder.CreateBox(`elvBar_${floorId}`, { width: 3.6, height: 0.14, depth: 0.22 }, scene);
  bar.position.set(0, 3.24, CORE_R + 0.34); bar.material = statusMat; bar.parent = parent;

  const signTex = new B.DynamicTexture(`elvSign_${floorId}`, { width: 1024, height: 192 }, scene, true);
  const ctx = signTex.getContext();
  ctx.fillStyle = "#111318"; ctx.fillRect(0, 0, 1024, 192);
  ctx.strokeStyle = "rgba(216,184,116,0.48)"; ctx.lineWidth = 4; ctx.strokeRect(4, 4, 1016, 184);
  ctx.fillStyle = "#EDE8DF"; ctx.font = "700 60px 'Archivo', sans-serif"; ctx.textAlign = "center";
  ctx.fillText(`FLOOR ${floorDef.code}  ·  ${floorId === 0 ? "LOBBY" : floorId === 4 ? "SECURITY" : floorId === 3 ? "AI LAB" : floorId === 2 ? "R&D" : "EXEC"}`, 512, 86);
  ctx.fillStyle = "#BFA46E"; ctx.font = "500 30px 'JetBrains Mono', monospace";
  ctx.fillText(floorId === 0 ? "MAIN EXIT  ·  SOUTH PLAZA" : "ELEVATOR  ·  G – 04 / ROOF", 512, 144);
  signTex.anisotropicFilteringLevel = 8;
  signTex.update();
  const sMat = new B.StandardMaterial(`elvSMat_${floorId}`, scene);
  sMat.diffuseTexture = signTex; sMat.emissiveTexture = signTex;
  sMat.emissiveColor = new B.Color3(0.55, 0.54, 0.52);
  sMat.disableLighting = true; sMat.backFaceCulling = true;
  // Face outward toward lobby (+Z) with upright UV chirality
  const sign = B.MeshBuilder.CreatePlane(`elvSignP_${floorId}`, { width: 3.45, height: 0.65 }, scene);
  sign.position.set(0, 4.38, CORE_R + 0.48); sign.rotation.y = 0; sign.scaling.x = -1; sign.material = sMat; sign.parent = parent;

  const kiosk = B.MeshBuilder.CreateBox(`elvKiosk_${floorId}`, { width: 0.48, height: 1.32, depth: 0.34 }, scene);
  kiosk.position.set(2.35, 0.72, CORE_R + 0.48); kiosk.material = mats.charcoal; kiosk.parent = parent;
  const kPad = B.MeshBuilder.CreateBox(`elvPad_${floorId}`, { width: 0.34, height: 0.28, depth: 0.05 }, scene);
  kPad.position.set(2.35, 1.18, CORE_R + 0.66); kPad.material = statusMat; kPad.parent = parent;

  // Subtle recessed floor threshold strip instead of bright arcade halo torus
  const ring = B.MeshBuilder.CreateBox(`elvRing_${floorId}`, { width: 2.8, height: 0.008, depth: 0.08 }, scene);
  ring.position.set(0, 0.106, CORE_R + 0.34); ring.material = mats.gold; ring.parent = parent;

  let unlocked = floorId === 0;
  let blDoorL = null, blDoorR = null, blLedMat = null;
  let blBaseXL = -0.74, blBaseXR = 0.74;
  return {
    x: 0, z: ez, doorL, doorR, statusLightMat: statusMat, ring,
    attachBlenderPortal(dl, dr, ledMat) {
      blDoorL = dl;
      blDoorR = dr;
      blLedMat = ledMat;
      if (dl) blBaseXL = dl.position.x;
      if (dr) blBaseXR = dr.position.x;
      this.setDoorOpen(0);
    },
    setDoorOpen(frac) {
      const k = Math.max(0, Math.min(1, frac));
      doorL.position.x = -0.74 - k * 1.32;
      doorR.position.x =  0.74 + k * 1.32;
      if (blDoorL) blDoorL.position.x = blBaseXL - k * 1.32;
      if (blDoorR) blDoorR.position.x = blBaseXR + k * 1.32;
    },
    setUnlocked(val) {
      unlocked = val;
      const col = B.Color3.FromHexString(val ? "#58A67D" : "#D4B368");
      statusMat.albedoColor = col; statusMat.emissiveColor = col.scale(0.65);
      if (blLedMat && blLedMat.emissive) {
        blLedMat.emissive.setRGB(col.r * 0.55, col.g * 0.55, col.b * 0.55);
        blLedMat.color?.setRGB?.(col.r, col.g, col.b);
        blLedMat.needsUpdate = true;
      }
    },
    isUnlocked: () => unlocked,
  };
}

/** Interactive data console WITH solid collider, grounded beacon rings & GLB screen dimming hook! */
function addDataNode(scene, parent, mats, fObj, nodeDef, accentHex) {
  const g = new B.TransformNode(`dn_${nodeDef.id}`, scene);
  g.position.set(nodeDef.x, 0, nodeDef.z);
  g.rotation.y = nodeDef.rot || 0;
  g.parent = parent;

  // Solid waist-high collider matching data_console.glb (1.16m × 0.78m) so player never ghosts through kiosks!
  const rot = nodeDef.rot || 0;
  const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
  const ex = c * 0.58 + s * 0.40, ez = s * 0.58 + c * 0.40;
  fObj.colliders.push({ minX: nodeDef.x - ex, maxX: nodeDef.x + ex, minZ: nodeDef.z - ez, maxZ: nodeDef.z + ez, height: 1.48 });

  // Fallback pedestal/trim/monitor (hidden cleanly when data_console.glb mounts!)
  const ped = B.MeshBuilder.CreateBox(`${nodeDef.id}_ped`, { width: 0.96, height: 1.05, depth: 0.64 }, scene);
  ped.position.y = 0.625; ped.material = mats.obsidian; ped.parent = g;
  const trim = B.MeshBuilder.CreateBox(`${nodeDef.id}_trim`, { width: 1.0, height: 0.05, depth: 0.68 }, scene);
  trim.position.y = 1.15; trim.material = mats.gold; trim.parent = g;
  const mon = B.MeshBuilder.CreateBox(`${nodeDef.id}_mon`, { width: 0.80, height: 0.48, depth: 0.06 }, scene);
  mon.position.set(0, 1.44, -0.14); mon.material = mats.screenMat; mon.parent = g;

  // Subtle grounded diegetic console indicator (NO loud arcade pink/yellow tether beams or giant halos!)
  const glowMat = new B.PBRMaterial(`dnGlow_${nodeDef.id}`, scene);
  glowMat.albedoColor = B.Color3.FromHexString("#D9BF70");
  glowMat.emissiveColor = B.Color3.FromHexString("#D9BF70").scale(0.75);
  glowMat.roughness = 0.24;

  const diamond = B.MeshBuilder.CreatePolyhedron(`${nodeDef.id}_dia`, { type: 1, size: 0.14 }, scene);
  diamond.position.set(0, 1.98, 0); diamond.material = glowMat; diamond.parent = g;

  const diaHalo = B.MeshBuilder.CreateTorus(`beaconDiaHalo_${nodeDef.id}`, { diameter: 0.42, thickness: 0.012, tessellation: 20 }, scene);
  diaHalo.position.set(0, 1.98, 0); diaHalo.rotation.x = Math.PI * 0.36; diaHalo.material = glowMat; diaHalo.parent = g;
  diaHalo.setEnabled(false);

  const tether = B.MeshBuilder.CreateCylinder(`tetherBeam_${nodeDef.id}`, { diameterTop: 0.04, diameterBottom: 0.10, height: 1.0, tessellation: 8, openEnded: true }, scene);
  tether.setEnabled(false); tether.parent = g;

  const ring = B.MeshBuilder.CreateTorus(`${nodeDef.id}_ring`, { diameter: 1.56, thickness: 0.016, tessellation: 32 }, scene);
  ring.position.set(0, 0.112, 0); ring.material = glowMat; ring.parent = g;
  const outerRing = B.MeshBuilder.CreateTorus(`beaconRingOuter_${nodeDef.id}`, { diameter: 1.85, thickness: 0.012, tessellation: 32 }, scene);
  outerRing.setEnabled(false); outerRing.parent = g;

  let glbScreenMats = [];
  const origEmissive = [];
  const setVisualsEnabled = (on) => {
    diamond.setEnabled(on); ring.setEnabled(on);
  };
  const setScreensDimmed = (dim) => {
    glbScreenMats.forEach((m, i) => {
      if (dim) {
        m.emissiveColor = B.Color3.FromHexString("#141920");
      } else if (origEmissive[i]) {
        m.emissiveColor = origEmissive[i].clone();
      }
    });
  };

  return {
    id: nodeDef.id, label: nodeDef.label, room: nodeDef.room || "", x: nodeDef.x, z: nodeDef.z,
    mesh: diamond, ring, collected: false, collecting: false, collectT: 0,
    attachScreenMats(list) {
      glbScreenMats = list || [];
      origEmissive.length = 0;
      glbScreenMats.forEach((m) => origEmissive.push(m.emissiveColor?.clone?.() || B.Color3.FromHexString("#F0C820")));
    },
    collect() {
      this.collected = true; this.collecting = false;
      setVisualsEnabled(false); mon.material = mats.charcoal; setScreensDimmed(true);
    },
    startCollect() {
      if (this.collected || this.collecting) return;
      this.collected = true; this.collecting = true; this.collectT = 0;
    },
    reset() {
      this.collected = false; this.collecting = false; this.collectT = 0;
      setVisualsEnabled(true); setScreensDimmed(false);
      diamond.position.set(0, 2.18, 0); diamond.scaling.set(1, 1, 1);
      diaHalo.position.set(0, 2.18, 0); diaHalo.scaling.set(1, 1, 1);
      ring.scaling.set(1, 1, 1); outerRing.scaling.set(1, 1, 1);
      mon.material = mats.screenMat;
    },
    tick(t, dt = 0.016) {
      if (this.collecting) {
        this.collectT += dt;
        const k = Math.min(1, this.collectT / 0.68);
        diamond.rotation.y += dt * 14;
        diamond.position.y = 2.18 + k * 1.4;
        diaHalo.position.y = diamond.position.y;
        const sc = Math.max(0.01, 1 - k * 0.92);
        diamond.scaling.set(sc, sc, sc);
        diaHalo.scaling.set(1 + k * 0.9, 1, 1 + k * 0.9);
        ring.scaling.set(1 + k * 1.35, 1, 1 + k * 1.35);
        outerRing.scaling.set(1 + k * 1.6, 1, 1 + k * 1.6);
        if (k >= 1) {
          this.collecting = false; setVisualsEnabled(false); mon.material = mats.charcoal; setScreensDimmed(true);
        }
        return;
      }
      if (this.collected) return;
      diamond.rotation.y = t * 1.9;
      const bob = Math.sin(t * 3.1) * 0.11;
      diamond.position.y = 2.18 + bob;
      diaHalo.position.y = 2.18 + bob;
      diaHalo.rotation.y = -t * 1.4;
      const s = 1 + Math.sin(t * 4.0) * 0.07;
      ring.scaling.set(s, 1, s);
      const os = 1 + Math.sin(t * 2.5 + 1.2) * 0.05;
      outerRing.scaling.set(os, 1, os);
    },
  };
}

function makeSqFloor(scene, name, mat, parent) {
  const slab = B.MeshBuilder.CreateCylinder(name, { diameter: OUTER_R * 2, height: 0.16, tessellation: 64 }, scene);
  slab.position.y = 0.02; slab.material = mat; slab.receiveShadows = true; slab.parent = parent;
  return slab;
}

function addColBox(fObj, x, z, ex, ez, height = 1.4, cover = true) {
  const b = { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, height };
  fObj.colliders.push(b);
  if (cover) fObj.coverBoxes.push(b);
}

function buildFloor0Lobby(scene, fObj, mats, shadowGen, plantPlacements) {
  const { group, colliders, coverBoxes } = fObj;
  makeSqFloor(scene, "f0Slab", mats.lobbyFloor, group);
  buildHeroCoreCladding(scene, group, mats, fObj, "#22C55E", mats.walnut);
  buildCoreSignPlaque(scene, group, mats, "G", "Escape Lobby", "#22C55E");

  const runwayChevrons = [];
  for (let z = 3.2; z >= -22.2; z -= 2.8) runwayChevrons.push({ x: 0, z, yaw: Math.PI, scale: 1.15 });
  buildWayfindingChevrons(scene, group, mats.greenGlow, runwayChevrons, 0.114, 1.05);

  const runwayStrips = [];
  for (let z = -1.5; z >= -22.5; z -= 2.6) {
    [-1.75, 1.75].forEach((cx) => runwayStrips.push({ x: cx, y: 0.112, z, sx: 0.22, sy: 0.02, sz: 1.45 }));
  }
  const f0RunwayMat = new B.PBRMaterial("f0RunwayPulseMat", scene);
  f0RunwayMat.albedoColor = B.Color3.FromHexString("#16A34A");
  f0RunwayMat.emissiveColor = B.Color3.FromHexString("#22C55E").scale(1.05);
  f0RunwayMat.roughness = 0.22;
  addThinInstances(scene, "f0RunwayStrips", B.MeshBuilder.CreateBox("r0Tpl", { size: 1 }, scene), f0RunwayMat, runwayStrips, group, false);
  fObj.pulseMat = f0RunwayMat;

  const ceilLights = [];
  for (let z = -2.0; z >= -21.0; z -= 4.2) {
    ceilLights.push({ x: -1.8, y: FLOOR_H - 0.30, z, sx: 0.16, sy: 0.04, sz: 2.2 });
    ceilLights.push({ x:  1.8, y: FLOOR_H - 0.30, z, sx: 0.16, sy: 0.04, sz: 2.2 });
  }
  addThinInstances(scene, "f0CeilRunway", B.MeshBuilder.CreateBox("fc0Tpl", { size: 1 }, scene), mats.greenGlow, ceilLights, group, false);

  buildVelvetStanchions(scene, group, mats, [-3.0, -7.2, -11.4, -15.6, -19.8], 4.4);

  const exTex = new B.DynamicTexture("f0ExitSignTex", { width: 1024, height: 192 }, scene, true);
  const ectx = exTex.getContext();
  ectx.fillStyle = "#08130C"; ectx.fillRect(0, 0, 1024, 192);
  ectx.strokeStyle = "#22C55E"; ectx.lineWidth = 12; ectx.strokeRect(8, 8, 1008, 176);
  ectx.fillStyle = "#22C55E"; ectx.font = "900 76px 'Archivo', sans-serif"; ectx.textAlign = "center"; ectx.textBaseline = "middle";
  ectx.fillText("EXIT  ·  SUV AHEAD", 512, 98);
  exTex.anisotropicFilteringLevel = 8;
  exTex.update();
  const exMat = new B.StandardMaterial("f0ExitSignMat", scene);
  exMat.diffuseTexture = exTex; exMat.emissiveTexture = exTex;
  exMat.emissiveColor = new B.Color3(0.95, 0.95, 0.95); exMat.disableLighting = true; exMat.backFaceCulling = true;
  buildDoubleSidedSign(scene, group, mats, 0, 4.18, -OUTER_R + 0.55, 8.1, 0.78, 0.34, 0, "EXIT · SUV AHEAD", "#22C55E", exMat);

  addBox(scene, group, fObj, "f0RecDesk", 4.6, 1.15, 1.2, 9.8, 0.675, -11.2, mats.walnut, { collide: true, shadowGen });
  addBox(scene, group, fObj, "f0RecTop", 4.8, 0.10, 1.35, 9.8, 1.26, -11.2, mats.gold, {});
  fObj.propPlacements.push(
    { kind: "ergonomic_chair", x: 9.8, z: -9.8, rotY: Math.PI },
    { kind: "lounge_sofa_set", x: -12.6, z: -11.2, rotY: 0.2 },
    { kind: "security_portal", x: -7.2, z: -15.5, rotY: 0 },
    { kind: "security_portal", x:  7.2, z: -15.5, rotY: 0 }
  );
  addColBox(fObj, -12.6, -11.2, 1.18, 0.92, 0.98, false);
  [-7.2, 7.2].forEach((px) => {
    addColBox(fObj, px - 1.05, -15.5, 0.18, 0.48, 2.4, false);
    addColBox(fObj, px + 1.05, -15.5, 0.18, 0.48, 2.4, false);
  });

  [[-9.5, -4.5], [9.5, -4.5], [-6.8, -19.2], [6.8, -19.2]].forEach(([px, pz], i) => {
    const col = B.MeshBuilder.CreateCylinder(`f0Col_${i}`, { diameter: 1.05, height: FLOOR_H - 0.3, tessellation: 18 }, scene);
    col.position.set(px, (FLOOR_H - 0.3) / 2, pz); col.material = mats.obsidian; col.parent = group;
    const capR = B.MeshBuilder.CreateTorus(`f0ColCap_${i}`, { diameter: 1.14, thickness: 0.08, tessellation: 18 }, scene);
    capR.position.set(px, 0.18, pz); capR.material = mats.gold; capR.parent = group;
    const b = { minX: px - 0.58, maxX: px + 0.58, minZ: pz - 0.58, maxZ: pz + 0.58, height: FLOOR_H };
    colliders.push(b); coverBoxes.push(b);
  });
  [-4.6, 4.6].forEach((gx) => {
    const post = B.MeshBuilder.CreateBox("f0ExitPost", { width: 0.42, height: 4.1, depth: 0.42 }, scene);
    post.position.set(gx, 2.05, -OUTER_R + 0.1); post.material = mats.obsidian; post.parent = group;
    const strip = B.MeshBuilder.CreateBox("f0ExitStrip", { width: 0.08, height: 3.7, depth: 0.08 }, scene);
    strip.position.set(gx + (gx < 0 ? 0.19 : -0.19), 2.05, -OUTER_R + 0.28); strip.material = mats.greenGlow; strip.parent = group;
  });
  [[-16.2, -11.5], [16.2, -11.5], [-15.8, 12.2], [15.8, 12.2]].forEach(([x, z]) => {
    plantPlacements.push({ floor: 0, x, z, scale: 1.05 });
  });
  buildArchitecturalCeilingAndMullions(scene, group, mats, mats.greenGlow, mats.gold, 0);
  fObj.exitTrigger = { x: 0, z: -OUTER_R + 0.2, radius: 4.8 };
  fObj.animPulseMat = mats.greenGlow;
}

function buildFloor1Executive(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements) {
  const { group } = fObj;
  makeSqFloor(scene, "f1Slab", mats.execFloor, group);
  buildHeroCoreCladding(scene, group, mats, fObj, "#D4A84F", mats.wallCream);
  buildCoreSignPlaque(scene, group, mats, "01", "Executive Suite", "#FFD400");
  buildFourSuiteRooms(scene, group, mats, fObj, 1, "#FFD400", mats.walnut);
  addFloorWayfinding(scene, group, mats, mats.amberGlow, 1);

  buildAreaRug(scene, group, "f1BoardRug", -12.3, -6.4, 4.4, 5.4, 0, "#352920", "#CFA55E");
  buildAreaRug(scene, group, "f1AtriumRug", 0, -14.8, 5.6, 3.6, 0, "#20252E", "#CFA55E");

  // All major furniture mounted from custom Blender 5.3 GLBs w/ matching solid colliders!
  fObj.propPlacements.push(
    { kind: "boardroom_table", x: -12.0, z: -6.5, rotY: 0, castShadow: true },
    { kind: "ergonomic_chair", x: -10.55, z: -7.7, rotY: -Math.PI / 2 },
    { kind: "ergonomic_chair", x: -10.55, z: -6.5, rotY: -Math.PI / 2 },
    { kind: "ergonomic_chair", x: -10.55, z: -5.3, rotY: -Math.PI / 2 },
    { kind: "lounge_sofa_set", x: -11.4, z: -12.6, rotY: Math.PI },
    { kind: "lounge_sofa_set", x:  11.4, z: -12.6, rotY: Math.PI },
    { kind: "arc_floor_lamp",  x: -13.4, z: -12.4, rotY: 0.4 },
    { kind: "arc_floor_lamp",  x:  13.4, z: -12.4, rotY: Math.PI - 0.4 },
    { kind: "coffee_bar",      x:   0.0, z: -21.8, rotY: Math.PI / 2, castShadow: true },
    { kind: "arc_floor_lamp",  x:  -3.6, z: -21.8, rotY: 0.2 },
    { kind: "bookshelf",       x: -12.0, z:  13.5, rotY: Math.PI },
    { kind: "whiteboard_stand", x: 12.0, z:  13.5, rotY: Math.PI },
    { kind: "hero_globe",      x:   0.0, z:  -9.6, rotY: 0 }
  );
  addColBox(fObj, -12.0, -6.5, 0.94, 1.92, 0.85, false);
  addColBox(fObj, -11.4, -12.6, 1.18, 0.92, 0.98, false);
  addColBox(fObj,  11.4, -12.6, 1.18, 0.92, 0.98, false);
  addColBox(fObj,   0.0, -21.8, 2.25, 1.35, 2.30, true);
  addColBox(fObj, -12.0,  13.5, 1.24, 0.26, 2.35, true);
  addColBox(fObj,  12.0,  13.5, 1.00, 0.28, 2.10, true);
  addColBox(fObj,   0.0,  -9.6, 0.82, 0.82, 2.60, true);

  buildBotanicalPlanter(scene, group, mats, -4.9, -9.8, 0, fObj);
  buildBotanicalPlanter(scene, group, mats,  4.9, -9.8, 1, fObj);

  pcPlacements.push(
    { floor: 1, x:  15.2, z: -8.8, rotY: -2.2, scale: 1.08, shadow: true },
    { floor: 1, x: -15.2, z: 12.4, rotY:  0.8, scale: 1.06 },
    { floor: 1, x:  15.2, z: 12.4, rotY: -0.8, scale: 1.06 }
  );
  [[-16.2, -5.8], [16.2, -5.8], [-16.2, 9.6], [16.2, 9.6]].forEach(([x, z]) => {
    plantPlacements.push({ floor: 1, x, z, scale: 0.96 });
  });
  buildArchitecturalCeilingAndMullions(scene, group, mats, mats.amberGlow, mats.walnut, 1);
}

function buildFloor2RD(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements) {
  const { group } = fObj;
  makeSqFloor(scene, "f2Slab", mats.rdFloor, group);
  buildHeroCoreCladding(scene, group, mats, fObj, "#F59E0B", mats.wallLab);
  buildCoreSignPlaque(scene, group, mats, "02", "R&D Prototype Labs", "#F59E0B");
  buildFourSuiteRooms(scene, group, mats, fObj, 2, "#F59E0B", mats.wallCream);
  addFloorWayfinding(scene, group, mats, mats.tealGlow, 2);

  buildOverheadCableTray(scene, group, mats, -6.4, -10.5, -6.4, 14.0, 4.62, 0.72, mats.tealGlow);
  buildOverheadCableTray(scene, group, mats,  6.4, -10.5,  6.4, 14.0, 4.62, 0.72, mats.tealGlow);

  fObj.propPlacements.push(
    { kind: "drafting_table",   x: -11.6, z:  -2.8, rotY: 0 },
    { kind: "drafting_table",   x:  11.6, z:  -2.8, rotY: 0 },
    { kind: "drafting_table",   x: -11.6, z:  13.0, rotY: Math.PI },
    { kind: "drafting_table",   x:  11.6, z:  13.0, rotY: Math.PI },
    { kind: "prototype_cart",   x: -15.2, z:  -3.4, rotY: 0.3 },
    { kind: "prototype_cart",   x:  15.2, z:  -3.4, rotY: -0.3 },
    { kind: "arc_floor_lamp",   x:  -9.8, z:  -3.2, rotY: 0.2 },
    { kind: "arc_floor_lamp",   x:   9.8, z:  -3.2, rotY: Math.PI - 0.2 },
    { kind: "focus_pod",        x:  -5.2, z:  19.4, rotY: Math.PI * 0.82 },
    { kind: "focus_pod",        x:   5.2, z:  19.4, rotY: -Math.PI * 0.82 },
    { kind: "whiteboard_stand", x: -11.5, z: -10.1, rotY: 0.15 },
    { kind: "bookshelf",        x:  11.5, z: -10.1, rotY: -0.15 },
    { kind: "hero_quantum",     x:   0.0, z: -10.2, rotY: 0 }
  );
  [[-11.6, -2.8], [11.6, -2.8], [-11.6, 13.0], [11.6, 13.0]].forEach(([x, z]) => addColBox(fObj, x, z, 0.96, 0.48, 1.15, true));
  addColBox(fObj, -15.2, -3.4, 0.56, 0.32, 1.3, false);
  addColBox(fObj,  15.2, -3.4, 0.56, 0.32, 1.3, false);
  addColBox(fObj,  -5.2, 19.4, 1.02, 0.96, 2.6, true);
  addColBox(fObj,   5.2, 19.4, 1.02, 0.96, 2.6, true);
  addColBox(fObj, -11.5, -10.1, 1.00, 0.28, 2.1, true);
  addColBox(fObj,  11.5, -10.1, 1.24, 0.26, 2.35, true);
  addColBox(fObj,   0.0, -10.2, 0.82, 0.82, 2.6, true);

  pcPlacements.push(
    { floor: 2, x: -15.2, z: -8.8, rotY:  2.2, scale: 1.08, shadow: true },
    { floor: 2, x:  15.2, z: -8.8, rotY: -2.2, scale: 1.08 },
    { floor: 2, x: -15.2, z: 12.4, rotY:  0.8, scale: 1.06 },
    { floor: 2, x:  15.2, z: 12.4, rotY: -0.8, scale: 1.06 }
  );
  [[-16.2, -5.8], [16.2, -5.8], [-16.2, 9.6], [16.2, 9.6]].forEach(([x, z]) => {
    plantPlacements.push({ floor: 2, x, z, scale: 0.96 });
  });
  buildArchitecturalCeilingAndMullions(scene, group, mats, mats.tealGlow, mats.copper, 2);
}

function buildFloor3AI(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements) {
  const { group } = fObj;
  makeSqFloor(scene, "f3Slab", mats.aiFloor, group);
  buildHeroCoreCladding(scene, group, mats, fObj, "#38BDF8", mats.wallLab);
  buildCoreSignPlaque(scene, group, mats, "03", "AI & Neural Research", "#38BDF8");
  buildFourSuiteRooms(scene, group, mats, fObj, 3, "#38BDF8", mats.wallLab);
  addFloorWayfinding(scene, group, mats, mats.skyGlow, 3);

  buildOverheadCableTray(scene, group, mats, -15.2, 2.0, -4.8, 0.0, 4.55, 0.68, mats.skyGlow);
  buildOverheadCableTray(scene, group, mats,  15.2, 2.0,  4.8, 0.0, 4.55, 0.68, mats.skyGlow);
  [-15.2, 15.2].forEach((px) => {
    const pipe = B.MeshBuilder.CreateCylinder(`f3Pipe_${px}`, { diameter: 0.14, height: 2.1, tessellation: 10 }, scene);
    pipe.position.set(px, 3.55, 2.0); pipe.material = mats.chrome; pipe.isPickable = false; pipe.parent = group;
  });

  fObj.holoRings = [
    buildHoloRingCluster(scene, group, mats.skyGlow, mats.chrome, 0, 3.85, -10.2, 2.2),
    buildHoloRingCluster(scene, group, mats.skyGlow, mats.whiteGlow, 0, 3.95, 16.2, 1.9),
  ];

  const circuitItems = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    circuitItems.push({ x: Math.cos(a) * 14.5, y: 0.105, z: Math.sin(a) * 14.5, ry: -a, sx: 14.0, sy: 0.008, sz: 0.07 });
  }
  addThinInstances(scene, "f3FloorCircuits", B.MeshBuilder.CreateBox("fc3Tpl", { size: 1 }, scene), mats.skyGlow, circuitItems, group, false);

  fObj.propPlacements.push(
    { kind: "drafting_table",   x: -11.6, z:  -2.8, rotY: 0 },
    { kind: "drafting_table",   x:  11.6, z:  -2.8, rotY: 0 },
    { kind: "whiteboard_stand", x: -11.5, z: -10.1, rotY: 0.15 },
    { kind: "whiteboard_stand", x:  11.5, z: -10.1, rotY: -0.15 },
    { kind: "hero_helix",       x:   0.0, z: -16.5, rotY: 0 }
  );
  [[-11.6, -2.8], [11.6, -2.8]].forEach(([x, z]) => addColBox(fObj, x, z, 0.96, 0.48, 1.15, true));
  addColBox(fObj, -11.5, -10.1, 1.00, 0.28, 2.1, true);
  addColBox(fObj,  11.5, -10.1, 1.00, 0.28, 2.1, true);
  addColBox(fObj,   0.0, -16.5, 0.82, 0.82, 2.6, true);

  pcPlacements.push(
    { floor: 3, x: -15.2, z: -8.8, rotY:  2.2, scale: 1.08, shadow: true },
    { floor: 3, x:  15.2, z: -8.8, rotY: -2.2, scale: 1.08 },
    { floor: 3, x: -15.2, z: 12.4, rotY:  0.8, scale: 1.06 },
    { floor: 3, x:  15.2, z: 12.4, rotY: -0.8, scale: 1.06 }
  );
  addBox(scene, group, fObj, "f3GPU_W", 1.2, 2.4, 2.4, -15.2, 1.3, 2.0, mats.rackTeal, { collide: true, shadowGen });
  addBox(scene, group, fObj, "f3GPU_E", 1.2, 2.4, 2.4,  15.2, 1.3, 2.0, mats.rackTeal, { collide: true, shadowGen });

  [[-16.2, -5.8], [16.2, -5.8], [-16.2, 9.6], [16.2, 9.6]].forEach(([x, z]) => {
    plantPlacements.push({ floor: 3, x, z, scale: 0.96 });
  });
  buildArchitecturalCeilingAndMullions(scene, group, mats, mats.skyGlow, mats.steel, 3);
}

function buildFloor4Security(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements) {
  const { group } = fObj;
  makeSqFloor(scene, "f4Slab", mats.secFloor, group);
  buildHeroCoreCladding(scene, group, mats, fObj, "#D4A84F", mats.wallDark);
  buildCoreSignPlaque(scene, group, mats, "04", "Security Vault", "#D4A84F");
  buildFourSuiteRooms(scene, group, mats, fObj, 4, "#C8324B", mats.wallLab);
  addFloorWayfinding(scene, group, mats, mats.gold, 4);

  buildOverheadCableTray(scene, group, mats, -6.4, -10.5, -6.4, 14.0, 4.62, 0.72, mats.redGlow);
  buildOverheadCableTray(scene, group, mats,  6.4, -10.5,  6.4, 14.0, 4.62, 0.72, mats.redGlow);

  const f4LedMat = new B.PBRMaterial("f4ServerLedPulseMat", scene);
  f4LedMat.albedoColor = B.Color3.FromHexString("#C8324B");
  f4LedMat.emissiveColor = B.Color3.FromHexString("#D94A5E").scale(0.95);
  f4LedMat.roughness = 0.24;
  const ledItems = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ledItems.push({ x: Math.cos(a) * (CORE_R + 0.26), y: 4.18, z: Math.sin(a) * (CORE_R + 0.26), ry: -a, sx: 0.08, sy: 0.09, sz: 0.42 });
  }
  addThinInstances(scene, "f4ServerLedInst", B.MeshBuilder.CreateBox("sl4Tpl", { size: 1 }, scene), f4LedMat, ledItems, group, false);
  fObj.pulseMat = f4LedMat;

  // Blender sweeping security_camera.glb housings mounted cleanly flush against ceiling soffit!
  fObj.propPlacements.push(
    { kind: "security_camera", x: -6.8, y: 5.10, z: -11.8, rotY: Math.PI * 0.25, phase: 0.0 },
    { kind: "security_camera", x:  6.8, y: 5.10, z: -11.8, rotY: -Math.PI * 0.25, phase: 1.5 },
    { kind: "security_camera", x: -6.8, y: 5.10, z:  15.2, rotY: Math.PI * 0.75, phase: 3.1 },
    { kind: "security_camera", x:  6.8, y: 5.10, z:  15.2, rotY: -Math.PI * 0.75, phase: 4.6 },
    { kind: "whiteboard_stand", x: -5.8, z: 18.6, rotY: Math.PI },
    { kind: "hero_quantum",     x:  5.8, z: 18.6, rotY: 0 },
    { kind: "biometric_bollard", x: -4.9, z: -9.8, rotY: 0 },
    { kind: "biometric_bollard", x:  4.9, z: -9.8, rotY: 0 }
  );
  addColBox(fObj, -5.8, 18.6, 1.00, 0.28, 2.1, true);
  addColBox(fObj,  5.8, 18.6, 0.82, 0.82, 2.6, true);
  addColBox(fObj, -4.9, -9.8, 0.36, 0.36, 1.75, true);
  addColBox(fObj,  4.9, -9.8, 0.36, 0.36, 1.75, true);

  [[-11.8, -9.2, 0], [11.8, -9.2, 0], [-11.8, 13.0, 0], [11.8, 13.0, 0]].forEach(([rx, rz, rot], i) => {
    addBox(scene, group, fObj, `f4Rack_${i}`, 2.4, 2.55, 1.0, rx, 1.38, rz, mats.rackRed, { collide: true, shadowGen, rotY: rot });
  });

  pcPlacements.push(
    { floor: 4, x: -15.2, z: -8.6, rotY:  2.2, scale: 1.06, shadow: true },
    { floor: 4, x:  15.2, z: -8.6, rotY: -2.2, scale: 1.06 },
    { floor: 4, x: -15.2, z: 12.2, rotY:  0.8, scale: 1.05 },
    { floor: 4, x:  15.2, z: 12.2, rotY: -0.8, scale: 1.05 }
  );
  [[-16.2, -5.8], [16.2, -5.8], [-16.2, 9.6], [16.2, 9.6]].forEach(([x, z]) => {
    plantPlacements.push({ floor: 4, x, z, scale: 0.92 });
  });

  const vaultRing = B.MeshBuilder.CreateTorus("f4VaultRing", { diameter: 12.0, thickness: 0.055, tessellation: 56 }, scene);
  vaultRing.position.y = 0.114; vaultRing.material = mats.gold; vaultRing.parent = group;
  const tickItems = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    tickItems.push({ x: Math.cos(a) * 6.35, y: 0.110, z: Math.sin(a) * 6.35, ry: -a, sx: 0.36, sy: 0.012, sz: 0.08 });
  }
  addThinInstances(scene, "f4VaultTicks", B.MeshBuilder.CreateBox("vtTpl", { size: 1 }, scene), mats.redGlow, tickItems, group, false);

  buildArchitecturalCeilingAndMullions(scene, group, mats, mats.redGlow, mats.gold, 4);
}

export function buildAllFloors(scene, mats, shadowGen) {
  const floors = {};
  const pcPlacements = [];
  const plantPlacements = [];
  const allCameraHousings = [];

  for (const id of [0, 1, 2, 3, 4]) {
    const def = FLOOR_DEFS[id];
    const group = new B.TransformNode(`floorGroup_${id}`, scene);
    group.position.y = id * FLOOR_H;

    const fObj = {
      id, group, colliders: [], coverBoxes: [], dataNodes: [], heroAnims: [],
      propPlacements: [], blenderCameras: [],
      cameraHousings: [], holoRings: [],
      elevatorTerminal: null, exitTrigger: null,
      setVisible(v) { group.setEnabled(v); },
      updateInteriors(t, dt = 0.016) {
        if (fObj.cameraHousings?.length) {
          for (let i = 0; i < fObj.cameraHousings.length; i++) {
            const c = fObj.cameraHousings[i];
            c.pivot.rotation.y = c.baseYaw + Math.sin(t * c.sweepSpeed + c.phase) * c.sweepAmp;
            c.led.scaling.setAll(Math.sin(t * 4.5 + c.phase) > 0 ? 1.15 : 0.72);
          }
        }
        if (fObj.blenderCameras?.length) {
          for (let i = 0; i < fObj.blenderCameras.length; i++) {
            const c = fObj.blenderCameras[i];
            c.obj.rotation.y = Math.sin(t * 0.55 + c.phase) * 0.58;
          }
        }
        if (fObj.holoRings?.length) {
          for (let i = 0; i < fObj.holoRings.length; i++) {
            const hr = fObj.holoRings[i];
            hr.rotation.y += dt * (i % 2 === 0 ? 0.52 : -0.44);
            hr.position.y = (i % 2 === 0 ? 3.85 : 3.95) + Math.sin(t * 1.4 + i) * 0.08;
          }
        }
        if (fObj.pulseMat) {
          const p = 0.65 + 0.55 * (0.5 + 0.5 * Math.sin(t * (fObj.id === 0 ? 5.6 : 2.8)));
          fObj.pulseMat.emissiveIntensity = p;
        }
      },
    };

    if (id === 0) buildFloor0Lobby(scene, fObj, mats, shadowGen, plantPlacements);
    else if (id === 1) buildFloor1Executive(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements);
    else if (id === 2) buildFloor2RD(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements);
    else if (id === 3) buildFloor3AI(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements);
    else if (id === 4) buildFloor4Security(scene, fObj, mats, shadowGen, pcPlacements, plantPlacements);

    fObj.elevatorTerminal = addElevatorLobby(scene, group, mats, def, id);
    if (Array.isArray(def.dataNodes)) {
      def.dataNodes.forEach((nd) => fObj.dataNodes.push(addDataNode(scene, group, mats, fObj, nd, def.accent)));
    }
    if (fObj.cameraHousings?.length) allCameraHousings.push(...fObj.cameraHousings);

    freezeStaticFloorMeshes(fObj);
    floors[id] = fObj;
  }

  const updateInteriors = (t, dt = 0.016) => {
    for (const id of [0, 1, 2, 3, 4]) {
      const f = floors[id];
      if (f?.group?.isEnabled?.()) f.updateInteriors(t, dt);
    }
  };

  return { floors, pcPlacements, plantPlacements, cameraHousings: allCameraHousings, updateInteriors };
}
