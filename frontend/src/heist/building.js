// Distinctive ROUND (Circular) Corporate Headquarters Tower — AAA Golden-Hour Edition!
// Apple Park × Control × Hitman architecture:
//   - Anodized dark-titanium & brushed-bronze spandrels, curved mullions, semi-transparent low-E glazing
//   - Backlit BLACKVAULT fascia signage cleanly bracket-mounted above canopy & roof (ZERO clipping!)
//   - Organic multi-lobe olive/sage/forest canopy trees (ZERO lollipop spheres!) w/ stone planters
//   - Stepped-setback reflective glass skyline + aviation beacons + fog-matched horizon fade + moving car streaks
//   - Rooftop stairwell bulkhead, parapet cap, conduit runs, solar arrays, HVAC chillers & helipad chevrons
//   - Single bolted Roof Jali hatch + braided rope aligned directly to HatchAnchorBar w/ carabiner collar
//   - Sculpted tactical extraction SUV (sloped hood/windshield, fenders, grille, LED pools, roof rack, contact shadow)

import { SHELL_R, OUTER_R, CORE_R, FLOOR_H, TOTAL_STORIES, ROOF_Y, EXTRACTION_SUV_POS } from "./constants.js";
import { createDaySkyMaterial } from "./materials.js";
import { addThinInstances, mergeBucketByMaterial } from "./hqDecor.js";

const B = window.BABYLON;

export { mergeBucketByMaterial };

function _det(i, seed = 1) {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function trySetInstanceColors(mesh, colors) {
  if (mesh && colors && typeof mesh.thinInstanceSetColors === "function") {
    mesh.thinInstanceSetColors(colors);
  }
}

export function buildCircularHQAndCity(scene, mats, shadowGen) {
  void shadowGen;
  // 1. Cinematic Golden-Hour Atmospheric Scattering Sky Dome
  const skyMat = createDaySkyMaterial(scene);
  const skyDome = B.MeshBuilder.CreateSphere("daySkyDome", { diameter: 520, segments: 18, sideOrientation: B.Mesh.BACKSIDE }, scene);
  skyDome.material = skyMat;
  skyDome.isPickable = false;

  // 2. Stepped Architectural Plaza, Campus Promenade, Boulevard Grid, Organic Trees & Stepped Skyline
  const ground = B.MeshBuilder.CreateGround("campusLawn", { width: 480, height: 480 }, scene);
  ground.position.y = -0.18; ground.material = mats.lawn; ground.receiveShadows = true;

  const campusRing = B.MeshBuilder.CreateCylinder("hqCampusPromenade", { diameter: 92, height: 0.12, tessellation: 56 }, scene);
  campusRing.position.y = -0.15; campusRing.material = mats.concrete; campusRing.receiveShadows = true;
  const campusLawnInner = B.MeshBuilder.CreateCylinder("hqCampusLawnInner", { diameter: 86, height: 0.14, tessellation: 56 }, scene);
  campusLawnInner.position.y = -0.145; campusLawnInner.material = mats.lawn; campusLawnInner.receiveShadows = true;

  const plazaOuter = B.MeshBuilder.CreateCylinder("hqPlazaOuter", { diameter: 82, height: 0.16, tessellation: 64 }, scene);
  plazaOuter.position.y = -0.12; plazaOuter.material = mats.concrete; plazaOuter.receiveShadows = true;
  const plaza = B.MeshBuilder.CreateCylinder("hqRoundPlaza", { diameter: 74, height: 0.24, tessellation: 64 }, scene);
  plaza.position.y = -0.05; plaza.material = mats.charcoal; plaza.receiveShadows = true;
  const plazaRing = B.MeshBuilder.CreateTorus("hqRoundPlazaRing", { diameter: 74.2, thickness: 0.16, tessellation: 72 }, scene);
  plazaRing.position.y = 0.03; plazaRing.material = mats.gold;

  // South extraction boulevard heading -Z + intersecting East-West ring road at z = -62
  const avenue = B.MeshBuilder.CreateBox("exfilAve", { width: 16.4, height: 0.06, depth: 195 }, scene);
  avenue.position.set(0, -0.06, -118); avenue.material = mats.asphalt; avenue.receiveShadows = true;
  const crossRoad = B.MeshBuilder.CreateBox("ringCrossRoad", { width: 240, height: 0.05, depth: 12.6 }, scene);
  crossRoad.position.set(0, -0.075, -62); crossRoad.material = mats.asphalt; crossRoad.receiveShadows = true;

  // Entry carpet kept flush & cleanly inside plaza radius (z=-36.6..-25.6, ZERO road overhang!)
  const carpet = B.MeshBuilder.CreateBox("entryCarpet", { width: 7.4, height: 0.03, depth: 11.0 }, scene);
  carpet.position.set(0, 0.082, -SHELL_R - 5.5); carpet.material = mats.obsidian; carpet.receiveShadows = true;

  // Instanced road curbs, lane dashes, crosswalk & approach arrows
  const curbItems = [];
  const paintItems = [];
  const amberDashItems = [];
  for (let z = -39; z >= -202; z -= 6) {
    if (z < -54 && z > -70) continue;
    curbItems.push({ x: -8.55, y: 0.04, z, sx: 0.72, sy: 0.22, sz: 5.95 });
    curbItems.push({ x:  8.55, y: 0.04, z, sx: 0.72, sy: 0.22, sz: 5.95 });
    paintItems.push({ x: -7.55, y: -0.018, z, sx: 0.16, sy: 0.02, sz: 5.9 });
    paintItems.push({ x:  7.55, y: -0.018, z, sx: 0.16, sy: 0.02, sz: 5.9 });
  }
  for (let z = -38; z >= -196; z -= 9) {
    if (z < -54 && z > -70) continue;
    amberDashItems.push({ x: 0, y: -0.016, z, sx: 0.20, sy: 0.02, sz: 3.6 });
    paintItems.push({ x: -3.85, y: -0.018, z: z - 2.0, sx: 0.14, sy: 0.02, sz: 2.8 });
    paintItems.push({ x:  3.85, y: -0.018, z: z - 2.0, sx: 0.14, sy: 0.02, sz: 2.8 });
  }
  for (let x = -112; x <= 112; x += 10) {
    if (Math.abs(x) < 12) continue;
    amberDashItems.push({ x, y: -0.038, z: -62, sx: 4.0, sy: 0.02, sz: 0.20 });
    paintItems.push({ x, y: -0.040, z: -56.1, sx: 9.6, sy: 0.02, sz: 0.16 });
    paintItems.push({ x, y: -0.040, z: -67.9, sx: 9.6, sy: 0.02, sz: 0.16 });
  }
  for (let x = -6.8; x <= 6.8; x += 1.36) {
    paintItems.push({ x, y: -0.016, z: -51.6, sx: 0.68, sy: 0.02, sz: 3.2 });
    paintItems.push({ x, y: -0.016, z: -72.2, sx: 0.68, sy: 0.02, sz: 3.2 });
  }
  paintItems.push({ x: 0, y: -0.016, z: -49.2, sx: 14.8, sy: 0.02, sz: 0.42 });
  amberDashItems.push({ x: -3.76, y: 0.094, z: -SHELL_R - 5.5, sx: 0.14, sy: 0.02, sz: 10.9 });
  amberDashItems.push({ x:  3.76, y: 0.094, z: -SHELL_R - 5.5, sx: 0.14, sy: 0.02, sz: 10.9 });

  addThinInstances(scene, "aveCurbsInst", B.MeshBuilder.CreateBox("cTpl", { size: 1 }, scene), mats.concrete, curbItems, null, true);
  addThinInstances(scene, "roadPaintInst", B.MeshBuilder.CreateBox("rpTpl", { size: 1 }, scene), mats.roadPaint, paintItems, null, false);
  addThinInstances(scene, "aveDashInst", B.MeshBuilder.CreateBox("adTpl", { size: 1 }, scene), mats.gold, amberDashItems, null, false);

  const aveArrows = [];
  [-49, -76, -98, -120].forEach((az) => {
    [-3.85, 3.85].forEach((ax) => {
      aveArrows.push({ x: ax - 0.52, y: -0.016, z: az, ry: -0.68, sx: 0.18, sy: 0.02, sz: 1.45 });
      aveArrows.push({ x: ax + 0.52, y: -0.016, z: az, ry:  0.68, sx: 0.18, sy: 0.02, sz: 1.45 });
    });
  });
  addThinInstances(scene, "aveArrowsInst", B.MeshBuilder.CreateBox("arTpl", { size: 1 }, scene), mats.roadPaint, aveArrows, null, false);

  // Subtle living distant city traffic light streaks along East-West crossroad (z = -59 / -65)
  const trafficNodes = [];
  for (let i = 0; i < 6; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const tr = new B.TransformNode(`cityCarStreak_${i}`, scene);
    const bar = B.MeshBuilder.CreateBox(`ccsB_${i}`, { width: 3.4, height: 0.22, depth: 0.85 }, scene);
    bar.position.y = 0.55;
    bar.material = dir > 0 ? mats.whiteGlow : mats.redGlow;
    bar.isPickable = false;
    bar.parent = tr;
    tr.position.set(-100 + i * 38, 0, dir > 0 ? -59.2 : -64.8);
    trafficNodes.push({ node: tr, dir, spd: 18 + (i % 3) * 6, x0: -110 + i * 38 });
  }

  // Perimeter bollards
  const bolPostItems = [];
  const bolCapItems = [];
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI * 0.5 + (i - 7.5) * 0.125;
    const bx = Math.sin(a) * 35.8;
    const bz = -Math.cos(a) * 35.8;
    if (Math.abs(bx) < 6.4) continue;
    bolPostItems.push({ x: bx, y: 0.52, z: bz });
    bolCapItems.push({ x: bx, y: 1.02, z: bz });
  }
  addThinInstances(scene, "pzBollardInst", B.MeshBuilder.CreateCylinder("pzBolTpl", { diameter: 0.28, height: 1.05, tessellation: 10 }, scene), mats.obsidian, bolPostItems, null, false);
  addThinInstances(scene, "pzBollardCapInst", B.MeshBuilder.CreateCylinder("pzBolCTpl", { diameter: 0.30, height: 0.12, tessellation: 10 }, scene), mats.amberGlow, bolCapItems, null, false);

  // Entrance gate pylons + guardhouse + animated boom barrier arm
  const gateStatic = [];
  [-9.2, 9.2].forEach((gx) => {
    const pyl = B.MeshBuilder.CreateBox("gatePyl", { width: 1.35, height: 4.8, depth: 1.35 }, scene);
    pyl.position.set(gx, 2.35, -36.5); pyl.material = mats.obsidian; gateStatic.push(pyl);
    const strip = B.MeshBuilder.CreateBox("gateStr", { width: 0.16, height: 4.2, depth: 1.42 }, scene);
    strip.position.set(gx, 2.4, -36.5); strip.material = mats.gold; gateStatic.push(strip);
  });
  const guardBooth = B.MeshBuilder.CreateBox("gBooth", { width: 3.2, height: 2.8, depth: 3.4 }, scene);
  guardBooth.position.set(11.6, 1.4, -39.5); guardBooth.material = mats.obsidian; gateStatic.push(guardBooth);
  const guardGlass = B.MeshBuilder.CreateBox("gBoothG", { width: 3.35, height: 1.1, depth: 2.2 }, scene);
  guardGlass.position.set(11.6, 1.85, -39.5); guardGlass.material = mats.extGlass;
  const guardCap = B.MeshBuilder.CreateBox("gBoothCap", { width: 3.9, height: 0.22, depth: 4.0 }, scene);
  guardCap.position.set(11.6, 2.9, -39.5); guardCap.material = mats.gold; gateStatic.push(guardCap);
  mergeBucketByMaterial(gateStatic);

  const boomPivot = new B.TransformNode("boomPivot", scene);
  boomPivot.position.set(8.6, 1.15, -37.2);
  const boomArm = B.MeshBuilder.CreateBox("boomArm", { width: 7.4, height: 0.14, depth: 0.12 }, scene);
  boomArm.position.x = -3.7; boomArm.material = mats.amberGlow; boomArm.parent = boomPivot;

  // Flanking reflecting pools w/ brass jet obelisks
  const fountainJets = [];
  const poolStatic = [];
  [-18.0, 18.0].forEach((px) => {
    const rim = B.MeshBuilder.CreateBox("poolRim", { width: 12.2, height: 0.34, depth: 6.8 }, scene);
    rim.position.set(px, 0.08, -32.2); rim.material = mats.obsidian; poolStatic.push(rim);
    const w = B.MeshBuilder.CreateBox("poolW", { width: 11.4, height: 0.22, depth: 6.0 }, scene);
    w.position.set(px, 0.14, -32.2); w.material = mats.water;
    const ob = B.MeshBuilder.CreateCylinder("poolJetBase", { diameterTop: 0.26, diameterBottom: 0.56, height: 1.15, tessellation: 12 }, scene);
    ob.position.set(px, 0.68, -32.2); ob.material = mats.gold; poolStatic.push(ob);
    const ringJet = B.MeshBuilder.CreateTorus("poolRipple", { diameter: 2.4, thickness: 0.06, tessellation: 24 }, scene);
    ringJet.position.set(px, 0.28, -32.2); ringJet.material = mats.intGlass; ringJet.isPickable = false;
    const plumeMat = new B.StandardMaterial("poolPlumeMat", scene);
    plumeMat.diffuseColor = B.Color3.FromHexString("#E8F4FA");
    plumeMat.emissiveColor = B.Color3.FromHexString("#CBE8F6");
    plumeMat.alpha = 0.42;
    plumeMat.disableLighting = true;
    plumeMat.disableDepthWrite = true;
    const plume = B.MeshBuilder.CreateCylinder("poolPlume", { diameterTop: 0.04, diameterBottom: 0.14, height: 1.15, tessellation: 10 }, scene);
    plume.position.set(px, 1.72, -32.2); plume.material = plumeMat; plume.isPickable = false;
    fountainJets.push(plume);
  });
  mergeBucketByMaterial(poolStatic);

  // Plaza benches & sculpted stone planters
  const benchSeatItems = [];
  const benchLegItems = [];
  [
    [-11.8, -28.0, 0.35], [11.8, -28.0, -0.35],
    [-25.6, -24.5, 0.80], [25.6, -24.5, -0.80],
    [-27.8, -12.0, 1.32], [27.8, -12.0, -1.32],
    [-24.2,  21.0, 2.30], [24.2,  21.0, -2.30],
  ].forEach(([bx, bz, ry]) => {
    benchSeatItems.push({ x: bx, y: 0.48, z: bz, ry, sx: 2.25, sy: 0.14, sz: 0.62 });
    const dx = Math.cos(ry) * 0.78, dz = -Math.sin(ry) * 0.78;
    benchLegItems.push({ x: bx - dx, y: 0.24, z: bz - dz, ry, sx: 0.18, sy: 0.42, sz: 0.52 });
    benchLegItems.push({ x: bx + dx, y: 0.24, z: bz + dz, ry, sx: 0.18, sy: 0.42, sz: 0.52 });
  });
  addThinInstances(scene, "plazaBenchSeats", B.MeshBuilder.CreateBox("bsTpl", { size: 1 }, scene), mats.walnut, benchSeatItems, null, true);
  addThinInstances(scene, "plazaBenchLegs", B.MeshBuilder.CreateBox("blTpl", { size: 1 }, scene), mats.obsidian, benchLegItems, null, false);

  const planterPotItems = [];
  const planterTopItems = [];
  const planterLowItems = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.14;
    const px = Math.cos(a) * 32.8;
    const pz = Math.sin(a) * 32.8;
    if (pz < -24 && Math.abs(px) < 12.5) continue;
    planterPotItems.push({ x: px, y: 0.44, z: pz });
    planterTopItems.push({ x: px, y: 0.96, z: pz, sx: 1.05, sy: 0.56, sz: 1.05, ry: a });
    planterLowItems.push({ x: px + Math.cos(a) * 0.35, y: 1.15, z: pz + Math.sin(a) * 0.35, sx: 0.72, sy: 0.48, sz: 0.72, ry: -a });
  }
  addThinInstances(scene, "plazaPlanters", B.MeshBuilder.CreateCylinder("plPotTpl", { diameterTop: 1.95, diameterBottom: 1.55, height: 0.88, tessellation: 16 }, scene), mats.concrete, planterPotItems, null, true);
  addThinInstances(scene, "plazaPlanterShrubs", B.MeshBuilder.CreateIcoSphere("plShTpl", { radius: 0.85, subdivisions: 1 }, scene), mats.hedgeMat, planterTopItems, null, false);
  addThinInstances(scene, "plazaPlanterShrubs2", B.MeshBuilder.CreateIcoSphere("plSh2Tpl", { radius: 0.78, subdivisions: 1 }, scene), mats.leafLight, planterLowItems, null, false);

  // Perimeter architectural clipped hedges
  const hedgeItems = [];
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    const hx = Math.cos(a) * 40.8;
    const hz = Math.sin(a) * 40.8;
    if (hz < -32 && Math.abs(hx) < 14.5) continue;
    hedgeItems.push({ x: hx, y: 0.56, z: hz, ry: -a, sx: 1.45, sy: 1.12, sz: 4.8 });
  }
  addThinInstances(scene, "campusHedges", B.MeshBuilder.CreateBox("hgTpl", { size: 1 }, scene), mats.hedgeMat, hedgeItems, null, true);

  // Sleek cantilever streetlamps
  const lampPoleItems = [];
  const lampArmItems = [];
  const lampHeadItems = [];
  for (let z = -46; z >= -166; z -= 20) {
    if (z < -53 && z > -70) continue;
    [-9.8, 9.8].forEach((lx) => {
      const inward = lx < 0 ? 1 : -1;
      lampPoleItems.push({ x: lx, y: 3.1, z, sx: 0.16, sy: 6.2, sz: 0.16 });
      lampArmItems.push({ x: lx + inward * 1.15, y: 6.1, z, sx: 2.35, sy: 0.10, sz: 0.16 });
      lampHeadItems.push({ x: lx + inward * 1.95, y: 5.96, z, sx: 0.92, sy: 0.08, sz: 0.24 });
    });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    const lx = Math.cos(a) * 38.4;
    const lz = Math.sin(a) * 38.4;
    if (lz < -28 && Math.abs(lx) < 13.5) continue;
    lampPoleItems.push({ x: lx, y: 2.8, z: lz, sx: 0.15, sy: 5.6, sz: 0.15 });
    lampHeadItems.push({ x: lx, y: 5.65, z: lz, sx: 0.42, sy: 0.14, sz: 0.42 });
  }
  addThinInstances(scene, "streetLampPoles", B.MeshBuilder.CreateCylinder("slPTpl", { diameter: 1, height: 1, tessellation: 8 }, scene), mats.obsidian, lampPoleItems, null, false);
  addThinInstances(scene, "streetLampArms", B.MeshBuilder.CreateBox("slATpl", { size: 1 }, scene), mats.obsidian, lampArmItems, null, false);
  addThinInstances(scene, "streetLampHeads", B.MeshBuilder.CreateBox("slHTpl", { size: 1 }, scene), mats.whiteGlow, lampHeadItems, null, false);

  // Organic multi-layered architectural canopy trees (5 irregular lobes + tapered trunk + ground curb + uplight!)
  const trunkItems = [];
  const treeCurbItems = [];
  const crown1Items = [];
  const crown2Items = [];
  const crown3Items = [];
  const crown4Items = [];
  const crownColors = [];
  const pushTree = (tx, tz, sc, seed, hasCurb = false) => {
    const ry = _det(seed, 3) * Math.PI * 2;
    const c = Math.cos(ry), s = Math.sin(ry);
    const tilt = (_det(seed, 5) - 0.5) * 0.08;
    trunkItems.push({ x: tx, y: 1.75 * sc, z: tz, sx: sc * 0.85, sy: sc * 1.15, sz: sc * 0.85, ry, rx: tilt });
    if (hasCurb) treeCurbItems.push({ x: tx, y: 0.12, z: tz, sx: sc * 1.25, sy: 0.24, sz: sc * 1.25 });
    // Asymmetric irregular organic canopy clusters (ZERO lollipop spheres!)
    crown1Items.push({ x: tx + c * 0.35 * sc, y: 3.65 * sc, z: tz + s * 0.35 * sc, sx: sc * (1.28 + _det(seed, 7) * 0.24), sy: sc * 0.56, sz: sc * (1.05 + _det(seed, 11) * 0.22), ry });
    crown2Items.push({ x: tx - c * 1.05 * sc, y: 3.92 * sc, z: tz + s * 0.72 * sc, sx: sc * 0.96, sy: sc * 0.52, sz: sc * 0.88, ry: ry + 0.8 });
    crown3Items.push({ x: tx + c * 0.98 * sc, y: 4.38 * sc, z: tz - s * 0.65 * sc, sx: sc * 0.88, sy: sc * 0.48, sz: sc * 0.82, ry: ry - 0.6 });
    crown4Items.push({ x: tx - s * 0.30 * sc, y: 4.92 * sc, z: tz + c * 0.22 * sc, sx: sc * 0.74, sy: sc * 0.46, sz: sc * 0.70, ry: ry + 1.4 });
    const gShift = 0.82 + _det(seed, 17) * 0.30;
    crownColors.push(0.92 * gShift, gShift, 0.82 * gShift);
  };
  [
    [-29, -24, 1.15], [-34, -8, 1.05], [-30, 14, 1.2], [-24, 28, 1.05],
    [29, -24, 1.15],  [34, -8, 1.10],  [30, 14, 1.15], [24, 28, 1.15],
    [-19, -46, 1.1],  [19, -46, 1.1],  [-36, -34, 1.28], [36, -34, 1.28],
  ].forEach(([tx, tz, sc], i) => pushTree(tx, tz, sc, i + 1, true));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.08;
    const rad = 50 + _det(i, 41) * 10;
    const tx = Math.cos(a) * rad, tz = Math.sin(a) * rad;
    if (tz < -28 && Math.abs(tx) < 14) continue;
    if (tz > -70 && tz < -53) continue;
    pushTree(tx, tz, 1.08 + _det(i, 43) * 0.56, i + 20, false);
  }
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const rad = 74 + _det(i, 53) * 14;
    const tx = Math.cos(a) * rad, tz = Math.sin(a) * rad;
    if (tz < -30 && Math.abs(tx) < 16) continue;
    if (tz > -71 && tz < -52) continue;
    pushTree(tx, tz, 1.40 + _det(i, 59) * 0.68, i + 60, false);
  }
  addThinInstances(scene, "campusTreeTrunks", B.MeshBuilder.CreateCylinder("trTpl", { diameterTop: 0.24, diameterBottom: 0.44, height: 3.6, tessellation: 8 }, scene), mats.walnut, trunkItems, null, false);
  addThinInstances(scene, "campusTreeCurbs", B.MeshBuilder.CreateCylinder("tcTpl", { diameter: 2.2, height: 0.9, tessellation: 14 }, scene), mats.concrete, treeCurbItems, null, false);
  const c1Inst = addThinInstances(scene, "campusTreeCrowns1", B.MeshBuilder.CreateIcoSphere("c1Tpl", { radius: 1.85, subdivisions: 1 }, scene), mats.leafDark, crown1Items, null, false);
  const c2Inst = addThinInstances(scene, "campusTreeCrowns2", B.MeshBuilder.CreateIcoSphere("c2Tpl", { radius: 1.45, subdivisions: 1 }, scene), mats.leafLight, crown2Items, null, false);
  const c3Inst = addThinInstances(scene, "campusTreeCrowns3", B.MeshBuilder.CreateIcoSphere("c3Tpl", { radius: 1.28, subdivisions: 1 }, scene), mats.leafDark, crown3Items, null, false);
  const c4Inst = addThinInstances(scene, "campusTreeCrowns4", B.MeshBuilder.CreateIcoSphere("c4Tpl", { radius: 1.12, subdivisions: 1 }, scene), mats.leafLight, crown4Items, null, false);
  const cRGB = new Float32Array(crownColors);
  [c1Inst, c2Inst, c3Inst, c4Inst].forEach((inst) => trySetInstanceColors(inst, cRGB));

  // Stepped-Setback Glass Metropolis Skyline (architectural podiums + twin setbacks + mechanical crowns + spires!)
  const annexMeshes = [];
  const podiumMeshes = [];
  const skyTowerMeshes = [];
  const skyCapMeshes = [];
  const skyBeaconItems = [];
  const spireItems = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + 0.12;
    const cx = Math.cos(a), cz = Math.sin(a);
    if (cz < -0.72 && Math.abs(cx) < 0.32) continue;
    if (Math.abs(cz + 0.65) < 0.14 && Math.abs(cx) > 0.68) continue;
    const dist = 94 + (i % 3) * 8;
    const h = 11 + ((i * 7) % 15);
    const w = 15 + ((i * 5) % 10);
    const d = 12 + ((i * 3) % 8);
    const blk = B.MeshBuilder.CreateBox(`annex_${i}`, { width: w, height: h, depth: d }, scene);
    blk.position.set(cx * dist, h * 0.5 - 0.3, cz * dist);
    blk.rotation.y = -a;
    blk.material = mats.cityPodium;
    annexMeshes.push(blk);
    const glaze = B.MeshBuilder.CreateBox(`annexG_${i}`, { width: w + 0.12, height: h * 0.62, depth: d + 0.12 }, scene);
    glaze.position.set(cx * dist, h * 0.52, cz * dist);
    glaze.rotation.y = -a;
    glaze.material = mats.cityWin;
    skyTowerMeshes.push(glaze);
    const cap = B.MeshBuilder.CreateBox(`annexCap_${i}`, { width: w + 0.9, height: 0.72, depth: d + 0.9 }, scene);
    cap.position.set(cx * dist, h - 0.08, cz * dist);
    cap.rotation.y = -a;
    cap.material = mats.cityTrim;
    podiumMeshes.push(cap);
  }
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const cx = Math.cos(a), cz = Math.sin(a);
    if (cz < -0.82 && Math.abs(cx) < 0.28) continue;
    const dist = 124 + (i % 4) * 15;
    const h = 30 + ((i * 19) % 62);
    const w = 14 + ((i * 7) % 13);
    const d = 13 + ((i * 11) % 12);
    const st = B.MeshBuilder.CreateBox(`skyT_${i}`, { width: w, height: h, depth: d }, scene);
    st.position.set(cx * dist, h * 0.5 - 0.4, cz * dist);
    st.rotation.y = -a;
    st.material = mats.cityWin;
    skyTowerMeshes.push(st);
    // Double stepped setbacks for realistic downtown skyscraper silhouettes!
    const topH1 = 7 + (i % 5) * 3;
    const crown1 = B.MeshBuilder.CreateBox(`skyCap1_${i}`, { width: w * 0.72, height: topH1, depth: d * 0.72 }, scene);
    crown1.position.set(cx * dist, h + topH1 * 0.5 - 0.4, cz * dist);
    crown1.rotation.y = -a;
    crown1.material = mats.cityWin;
    skyTowerMeshes.push(crown1);
    const rim = B.MeshBuilder.CreateBox(`skyTrim_${i}`, { width: w + 0.5, height: 0.65, depth: d + 0.5 }, scene);
    rim.position.set(cx * dist, h - 0.3, cz * dist);
    rim.rotation.y = -a;
    rim.material = mats.cityTrim;
    skyCapMeshes.push(rim);
    if (i % 3 === 0) {
      const topH2 = 6 + (i % 4) * 2.5;
      const crown2 = B.MeshBuilder.CreateBox(`skyCap2_${i}`, { width: w * 0.42, height: topH2, depth: d * 0.42 }, scene);
      crown2.position.set(cx * dist, h + topH1 + topH2 * 0.5 - 0.4, cz * dist);
      crown2.rotation.y = -a;
      crown2.material = mats.cityPodium;
      annexMeshes.push(crown2);
      if (h > 50) {
        const spH = 11 + (i % 6) * 2;
        spireItems.push({ x: cx * dist, y: h + topH1 + topH2 + spH * 0.5 - 0.4, z: cz * dist, sx: 0.42, sy: spH, sz: 0.42 });
        skyBeaconItems.push({ x: cx * dist, y: h + topH1 + topH2 + spH - 0.2, z: cz * dist });
      }
    }
  }
  const mergedAnnex = B.Mesh.MergeMeshes(annexMeshes, true, true, undefined, false, false);
  if (mergedAnnex) { mergedAnnex.name = "cityAnnexMerged"; mergedAnnex.material = mats.cityPodium; mergedAnnex.isPickable = false; mergedAnnex.freezeWorldMatrix(); }
  const mergedTrim = B.Mesh.MergeMeshes([...podiumMeshes, ...skyCapMeshes], true, true, undefined, false, false);
  if (mergedTrim) { mergedTrim.name = "cityTrimMerged"; mergedTrim.material = mats.cityTrim; mergedTrim.isPickable = false; mergedTrim.freezeWorldMatrix(); }
  const mergedSkyline = B.Mesh.MergeMeshes(skyTowerMeshes, true, true, undefined, false, false);
  if (mergedSkyline) { mergedSkyline.name = "distantSkylineMerged"; mergedSkyline.material = mats.cityWin; mergedSkyline.isPickable = false; mergedSkyline.freezeWorldMatrix(); }
  addThinInstances(scene, "skylineSpires", B.MeshBuilder.CreateCylinder("spTpl", { diameterTop: 0.2, diameterBottom: 1.0, height: 1, tessellation: 6 }, scene), mats.cityTrim, spireItems, null, false);
  addThinInstances(scene, "skylineAvBeacons", B.MeshBuilder.CreateSphere("sbTpl", { diameter: 0.85, segments: 6 }, scene), mats.redGlow, skyBeaconItems, null, false);

  // Soft golden-hour haze-matched horizon skirt (ELIMINATES dark grey #4E5661 ring seam!)
  const horizonMat = new B.StandardMaterial("horizonFadeMat", scene);
  horizonMat.diffuseColor = B.Color3.FromHexString("#D6CCBE");
  horizonMat.emissiveColor = B.Color3.FromHexString("#CFC5B6");
  horizonMat.alpha = 0.65;
  horizonMat.disableLighting = true;
  const horizonRing = B.MeshBuilder.CreateCylinder("horizonSkirt", { diameter: 420, height: 6.5, tessellation: 48, openEnded: true, sideOrientation: B.Mesh.BACKSIDE }, scene);
  horizonRing.position.y = 2.6; horizonRing.material = horizonMat; horizonRing.isPickable = false; horizonRing.freezeWorldMatrix();

  // 3. Distinctive ROUND Corporate HQ Tower (Anodized Dark Titanium + Champagne Bronze + Real Low-E Glazing!)
  const hqRoot = new B.TransformNode("circularHQ", scene);

  // Recessed anodized titanium/limestone spandrel drums w/ crisp champagne-bronze drip rims (no garish rainbow!)
  for (let f = 0; f <= TOTAL_STORIES; f++) {
    const fy = f * FLOOR_H;
    const ringH = f === TOTAL_STORIES ? 1.48 : f === 0 ? 0.56 : 0.72;
    const spandrel = B.MeshBuilder.CreateCylinder(
      `hqRing_${f}`,
      { diameter: (SHELL_R + (f === TOTAL_STORIES ? 0.78 : 0.42)) * 2, height: ringH, tessellation: 64 },
      scene
    );
    spandrel.position.y = f === TOTAL_STORIES ? fy + 0.65 : fy - ringH / 2 - 0.06;
    spandrel.material = f === TOTAL_STORIES ? mats.obsidian : f === 0 ? mats.charcoal : mats.wallDark;
    spandrel.receiveShadows = true;
    spandrel.parent = hqRoot;

    // Refined bronze architectural soffit edge + recessed warm hairline LED on crown & entrance only
    const rim = B.MeshBuilder.CreateTorus(
      `hqRim_${f}`,
      { diameter: (SHELL_R + (f === TOTAL_STORIES ? 0.88 : 0.48)) * 2, thickness: f === TOTAL_STORIES ? 0.16 : 0.085, tessellation: 64 },
      scene
    );
    rim.position.y = f === TOTAL_STORIES ? fy + 1.38 : fy - 0.08;
    rim.material = f === TOTAL_STORIES ? mats.amberGlow : mats.gold;
    rim.parent = hqRoot;

    if (f > 0 && f < TOTAL_STORIES) {
      const soffitGlow = B.MeshBuilder.CreateTorus(
        `hqSoffitGlow_${f}`,
        { diameter: (SHELL_R + 0.24) * 2, thickness: 0.045, tessellation: 56 },
        scene
      );
      soffitGlow.position.y = fy - ringH - 0.05;
      soffitGlow.material = f === 4 ? mats.redGlow : f === 3 ? mats.skyGlow : mats.amberGlow;
      soffitGlow.parent = hqRoot;
    }
  }

  // Sculptural vertical titanium/bronze architectural fins (skip South breach fin hqFin_18!)
  const finMeshes = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const fx = Math.cos(a) * (SHELL_R + 0.36);
    const fz = Math.sin(a) * (SHELL_R + 0.36);
    if (fz < -SHELL_R + 1.0 && Math.abs(fx) < 1.2) continue;
    const isEntrance = fz < -SHELL_R + 3.6 && Math.abs(fx) < 6.8;
    const finH = isEntrance ? ROOF_Y - FLOOR_H : ROOF_Y + 1.08;
    const finY = isEntrance ? FLOOR_H + finH / 2 : finH / 2;
    const fin = B.MeshBuilder.CreateBox(`hqFin_${i}`, { width: 0.30, height: finH, depth: 0.92 }, scene);
    fin.position.set(fx, finY, fz);
    fin.rotation.y = -a + Math.PI / 2;
    fin.material = i % 4 === 0 ? mats.gold : mats.obsidian;
    finMeshes.push(fin);
  }
  mergeBucketByMaterial(finMeshes, hqRoot);

  const baseGlowRing = B.MeshBuilder.CreateTorus("hqBaseGlowRing", { diameter: (SHELL_R + 0.56) * 2, thickness: 0.12, tessellation: 48 }, scene);
  baseGlowRing.position.y = 0.12; baseGlowRing.material = mats.gold; baseGlowRing.parent = hqRoot;

  // Cantilevered rooftop sky-deck rim + concrete parapet cap + panoramic external express lift
  const skyDeck = B.MeshBuilder.CreateTorus("hqSkyDeck", { diameter: (SHELL_R + 1.65) * 2, thickness: 0.58, tessellation: 64 }, scene);
  skyDeck.position.y = ROOF_Y - 0.12; skyDeck.material = mats.obsidian; skyDeck.parent = hqRoot;
  const parapetCap = B.MeshBuilder.CreateTorus("hqParapetCap", { diameter: (SHELL_R + 0.80) * 2, thickness: 0.22, tessellation: 64 }, scene);
  parapetCap.position.y = ROOF_Y + 1.50; parapetCap.material = mats.concrete; parapetCap.parent = hqRoot;
  const skyRail = B.MeshBuilder.CreateTorus("hqSkyRail", { diameter: (SHELL_R + 1.92) * 2, thickness: 0.10, tessellation: 64 }, scene);
  skyRail.position.y = ROOF_Y + 1.15; skyRail.material = mats.gold; skyRail.parent = hqRoot;

  const extLiftShaft = B.MeshBuilder.CreateBox("extLiftRail", { width: 0.34, height: ROOF_Y + 1.2, depth: 2.2 }, scene);
  extLiftShaft.position.set(SHELL_R + 0.95, ROOF_Y / 2, 0); extLiftShaft.material = mats.steel; extLiftShaft.parent = hqRoot;
  const extLiftCab = new B.TransformNode("extLiftCab", scene);
  extLiftCab.position.set(SHELL_R + 1.65, 6.0, 0); extLiftCab.parent = hqRoot;
  const cabBody = B.MeshBuilder.CreateBox("elCabB", { width: 1.8, height: 3.1, depth: 2.5 }, scene);
  cabBody.material = mats.extGlass; cabBody.parent = extLiftCab;
  const cabTop = B.MeshBuilder.CreateBox("elCabT", { width: 1.95, height: 0.24, depth: 2.65 }, scene);
  cabTop.position.y = 1.62; cabTop.material = mats.gold; cabTop.parent = extLiftCab;
  const cabBot = cabTop.clone("elCabBot"); cabBot.position.y = -1.62; cabBot.parent = extLiftCab;

  // Semi-transparent Low-E curtain wall glazing (outer FRONTSIDE reflects sky; interior mullions frame skyline!)
  const upperGlass = B.MeshBuilder.CreateCylinder("hqGlassUpper", {
    diameter: SHELL_R * 2, height: ROOF_Y - FLOOR_H, tessellation: 64, openEnded: true, sideOrientation: B.Mesh.FRONTSIDE,
  }, scene);
  upperGlass.position.y = FLOOR_H + (ROOF_Y - FLOOR_H) / 2;
  upperGlass.material = mats.extGlass;
  upperGlass.parent = hqRoot;

  // Ground-floor curved glass arc = 0.94 -> 9.58m chord opening (±4.79m), sealing flush to ±4.6m lobby door jambs!
  const gArc = 0.94;
  const gGlass = B.MeshBuilder.CreateCylinder("hqGlassGround", {
    diameter: SHELL_R * 2, height: FLOOR_H, tessellation: 60, arc: gArc, openEnded: true, sideOrientation: B.Mesh.FRONTSIDE,
  }, scene);
  gGlass.position.y = FLOOR_H / 2;
  gGlass.rotation.y = Math.PI + (1 - gArc) * Math.PI;
  gGlass.material = mats.extGlass;
  gGlass.parent = hqRoot;

  // Monumental Obsidian/Brass Entrance Portico
  const canopyStatic = [];
  const canopy = B.MeshBuilder.CreateBox("entCanopy", { width: 17.8, height: 0.68, depth: 9.2 }, scene);
  canopy.position.set(0, 5.2, -SHELL_R - 4.0); canopy.material = mats.obsidian; canopyStatic.push(canopy);
  const canopySub = B.MeshBuilder.CreateBox("entCanopySub", { width: 15.8, height: 0.14, depth: 7.4 }, scene);
  canopySub.position.set(0, 4.78, -SHELL_R - 3.8); canopySub.material = mats.whiteGlow; canopyStatic.push(canopySub);
  const canopyEdgeF = B.MeshBuilder.CreateBox("entTrimF", { width: 18.0, height: 0.18, depth: 0.24 }, scene);
  canopyEdgeF.position.set(0, 5.56, -SHELL_R - 8.56); canopyEdgeF.material = mats.gold; canopyStatic.push(canopyEdgeF);
  [-8.95, 8.95].forEach((ex) => {
    const eSide = B.MeshBuilder.CreateBox("entTrimS", { width: 0.24, height: 0.18, depth: 9.4 }, scene);
    eSide.position.set(ex, 5.56, -SHELL_R - 4.0); eSide.material = mats.gold; canopyStatic.push(eSide);
  });
  [-7.8, -5.0, 5.0, 7.8].forEach((cx) => {
    const col = B.MeshBuilder.CreateCylinder("entCol", { diameter: 0.56, height: 5.1, tessellation: 14 }, scene);
    col.position.set(cx, 2.55, -SHELL_R - 7.4); col.material = Math.abs(cx) > 6 ? mats.gold : mats.obsidian; canopyStatic.push(col);
  });
  // Steel mounting brackets connecting canopy roof seamlessly into entSignBack (ZERO floating/clipping!)
  [-4.2, 4.2].forEach((bx) => {
    const brk = B.MeshBuilder.CreateBox("entSignBrk", { width: 0.26, height: 0.90, depth: 0.28 }, scene);
    brk.position.set(bx, 5.88, -SHELL_R - 8.40); brk.material = mats.steel; canopyStatic.push(brk);
  });
  mergeBucketByMaterial(canopyStatic, hqRoot);

  const revDrum = new B.TransformNode("entRevolving", scene);
  revDrum.position.set(0, 1.9, -SHELL_R - 0.5); revDrum.parent = hqRoot;
  for (let i = 0; i < 4; i++) {
    const pane = B.MeshBuilder.CreateBox(`revP_${i}`, { width: 4.2, height: 3.6, depth: 0.08 }, scene);
    pane.rotation.y = (i * Math.PI) / 4; pane.material = mats.extGlass; pane.parent = revDrum;
  }
  const revCap = B.MeshBuilder.CreateTorus("revCap", { diameter: 4.4, thickness: 0.18, tessellation: 24 }, scene);
  revCap.position.y = 1.9; revCap.material = mats.gold; revCap.parent = revDrum;

  // 4. Rooftop Helipad, Approach Lights, Parapet Conduit, Solar Arrays, HVAC Chillers & Stairwell Bulkhead
  const roofDeckTop = ROOF_Y + 1.39;
  const roofPad = B.MeshBuilder.CreateCylinder("roofHelipad", { diameter: 18.4, height: 0.22, tessellation: 48 }, scene);
  roofPad.position.set(0, ROOF_Y + 1.44, 0); roofPad.material = mats.helipadMat; roofPad.receiveShadows = true; roofPad.parent = hqRoot;

  const rooftopBeacons = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const bcn = B.MeshBuilder.CreateSphere(`rBcn_${i}`, { diameter: 0.32, segments: 8 }, scene);
    bcn.position.set(Math.cos(a) * 9.45, ROOF_Y + 1.56, Math.sin(a) * 9.45);
    bcn.material = i % 2 === 0 ? mats.amberGlow : mats.greenGlow;
    bcn.parent = hqRoot;
    rooftopBeacons.push(bcn);
  }
  // Helipad perimeter conduit ring flush on roof deck
  const padConduit = B.MeshBuilder.CreateTorus("roofPadConduit", { diameter: 18.9, thickness: 0.10, tessellation: 56 }, scene);
  padConduit.position.y = ROOF_Y + 1.42; padConduit.material = mats.obsidian; padConduit.parent = hqRoot;

  // Helipad approach chevrons (flush on roofDeckTop!)
  const padChevItems = [];
  [0, Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.75, Math.PI].forEach((a) => {
    const r = 10.6;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    if (cz < -4.0) return;
    const yaw = Math.atan2(-cx, -cz);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    padChevItems.push({ x: cx - c * 0.42, y: roofDeckTop + 0.015, z: cz + s * 0.42, ry: yaw + 0.72, sx: 0.22, sy: 0.03, sz: 1.1 });
    padChevItems.push({ x: cx + c * 0.42, y: roofDeckTop + 0.015, z: cz - s * 0.42, ry: yaw - 0.72, sx: 0.22, sy: 0.03, sz: 1.1 });
  });
  addThinInstances(scene, "helipadApproachChevrons", B.MeshBuilder.CreateBox("hcTpl", { size: 1 }, scene), mats.amberGlow, padChevItems, hqRoot, false);

  // Rooftop Solar Arrays (grounded flush on hqRing_5 top!)
  const solarFrameItems = [];
  const solarCellItems = [];
  [-1, 1].forEach((side) => {
    for (let row = 0; row < 3; row++) {
      const sx = side * (13.6 + row * 2.15);
      for (let col = -1; col <= 1; col++) {
        const sz = col * 3.1;
        solarFrameItems.push({ x: sx, y: roofDeckTop + 0.28, z: sz, sx: 0.16, sy: 0.62, sz: 2.3 });
        solarCellItems.push({ x: sx, y: roofDeckTop + 0.60, z: sz, rx: 0.34, sx: 1.55, sy: 0.06, sz: 2.55 });
      }
    }
  });
  addThinInstances(scene, "rooftopSolarFrames", B.MeshBuilder.CreateBox("sfTpl", { size: 1 }, scene), mats.steel, solarFrameItems, hqRoot, false);
  addThinInstances(scene, "rooftopSolarCells", B.MeshBuilder.CreateBox("scTpl", { size: 1 }, scene), mats.solarMat, solarCellItems, hqRoot, false);

  // Rooftop HVAC Chiller Banks (flush grounded!)
  const hvacBodyItems = [];
  const hvacFanItems = [];
  [
    [-15.8, 8.2, 2.8, 1.55, 2.2], [-12.2, 8.2, 2.2, 1.35, 2.0],
    [ 15.8, 8.2, 2.8, 1.55, 2.2], [ 12.2, 8.2, 2.2, 1.35, 2.0],
    [-6.6, 20.6, 2.6, 1.30, 1.8], [ 6.6, 20.6, 2.6, 1.30, 1.8],
  ].forEach(([vx, vz, w, h, d]) => {
    hvacBodyItems.push({ x: vx, y: roofDeckTop + h * 0.5 - 0.02, z: vz, sx: w, sy: h, sz: d });
    hvacFanItems.push({ x: vx - w * 0.22, y: roofDeckTop + h + 0.04, z: vz, sx: 0.92, sy: 0.14, sz: 0.92 });
    hvacFanItems.push({ x: vx + w * 0.22, y: roofDeckTop + h + 0.04, z: vz, sx: 0.92, sy: 0.14, sz: 0.92 });
  });
  addThinInstances(scene, "rooftopHVACUnits", B.MeshBuilder.CreateBox("hvTpl", { size: 1 }, scene), mats.hvacMat, hvacBodyItems, hqRoot, true);
  addThinInstances(scene, "rooftopHVACFans", B.MeshBuilder.CreateCylinder("hvfTpl", { diameter: 1, height: 1, tessellation: 12 }, scene), mats.obsidian, hvacFanItems, hqRoot, false);

  // North-West Comms Spire, Radar, Sky-Lobby Pavilion & Stairwell Access Bulkhead
  const spireBase = B.MeshBuilder.CreateCylinder("spireBase", { diameterTop: 0.65, diameterBottom: 2.0, height: 3.2, tessellation: 8 }, scene);
  spireBase.position.set(-14.6, ROOF_Y + 2.9, 13.8); spireBase.material = mats.obsidian; spireBase.parent = hqRoot;
  const spireMast = B.MeshBuilder.CreateCylinder("spireMast", { diameterTop: 0.12, diameterBottom: 0.44, height: 15.0, tessellation: 8 }, scene);
  spireMast.position.set(-14.6, ROOF_Y + 11.8, 13.8); spireMast.material = mats.chrome; spireMast.parent = hqRoot;
  const spireLight = B.MeshBuilder.CreateSphere("spireTip", { diameter: 0.62, segments: 8 }, scene);
  spireLight.position.set(-14.6, ROOF_Y + 19.5, 13.8); spireLight.material = mats.redGlow; spireLight.parent = hqRoot;
  const radarPivot = new B.TransformNode("hqRadar", scene);
  radarPivot.position.set(14.0, ROOF_Y + 2.8, 13.6); radarPivot.parent = hqRoot;
  const radarMast = B.MeshBuilder.CreateCylinder("radM", { diameter: 0.34, height: 2.2, tessellation: 8 }, scene);
  radarMast.position.set(14.0, ROOF_Y + 2.1, 13.6); radarMast.material = mats.obsidian; radarMast.parent = hqRoot;
  const radarBar = B.MeshBuilder.CreateBox("radBar", { width: 4.8, height: 0.56, depth: 0.22 }, scene);
  radarBar.position.y = 0.6; radarBar.material = mats.gold; radarBar.parent = radarPivot;

  const northPav = B.MeshBuilder.CreateBox("northPav", { width: 11.4, height: 2.4, depth: 4.4 }, scene);
  northPav.position.set(0, ROOF_Y + 2.55, 16.0); northPav.material = mats.extGlass; northPav.parent = hqRoot;
  const northPavParts = [];
  const northPavCap = B.MeshBuilder.CreateBox("northPavCap", { width: 12.0, height: 0.28, depth: 5.0 }, scene);
  northPavCap.position.set(0, ROOF_Y + 3.85, 16.0); northPavCap.material = mats.obsidian; northPavParts.push(northPavCap);
  const stairDoor = B.MeshBuilder.CreateBox("northStairDoor", { width: 1.6, height: 2.1, depth: 0.14 }, scene);
  stairDoor.position.set(0, ROOF_Y + 2.40, 13.76); stairDoor.material = mats.steel; northPavParts.push(stairDoor);
  // Brackets anchoring rear North crown sign down to roof ring
  [-5.0, 5.0].forEach((bx) => {
    const nb = B.MeshBuilder.CreateBox("northSignBrk", { width: 0.32, height: 1.15, depth: 0.36 }, scene);
    nb.position.set(bx, ROOF_Y + 1.48, SHELL_R + 0.35); nb.material = mats.steel; northPavParts.push(nb);
  });
  mergeBucketByMaterial(northPavParts, hqRoot);

  // Backlit BLACKVAULT Brand Signage — Entrance Fascia (ZERO clipping!) & North Crown
  const signTex = new B.DynamicTexture("roofSignBVTex", { width: 1024, height: 192 }, scene, true);
  const sctx = signTex.getContext();
  sctx.fillStyle = "#0C0F14"; sctx.fillRect(0, 0, 1024, 192);
  sctx.strokeStyle = "#FFD400"; sctx.lineWidth = 10; sctx.strokeRect(8, 8, 1008, 176);
  sctx.font = "900 84px 'Archivo', sans-serif"; sctx.textAlign = "center"; sctx.textBaseline = "middle";
  sctx.fillStyle = "#F2EDE4"; sctx.fillText("BLACK", 360, 99);
  sctx.fillStyle = "#FFD400"; sctx.fillText("VAULT", 666, 99);
  signTex.anisotropicFilteringLevel = 8;
  signTex.update();
  const signMat = new B.StandardMaterial("roofSignBVMat", scene);
  signMat.diffuseTexture = signTex; signMat.emissiveTexture = signTex;
  signMat.emissiveColor = new B.Color3(0.95, 0.95, 0.95); signMat.specularColor = B.Color3.Black();
  signMat.disableLighting = true; signMat.backFaceCulling = false;

  // Moved forward flush with canopy fascia & lifted cleanly above entTrimF (y=6.66m, bottom=5.76m > 5.65m!)
  const entSignBack = B.MeshBuilder.CreateBox("entSignBack", { width: 11.8, height: 1.80, depth: 0.30 }, scene);
  entSignBack.position.set(0, 6.66, -SHELL_R - 8.40); entSignBack.material = mats.obsidian; entSignBack.parent = hqRoot;
  const entSignPlane = B.MeshBuilder.CreatePlane("entSign", { width: 11.4, height: 1.62 }, scene);
  entSignPlane.position.set(0, 6.66, -SHELL_R - 8.57);
  entSignPlane.rotation.y = Math.PI;
  entSignPlane.material = signMat; entSignPlane.parent = hqRoot;

  const northSignBack = B.MeshBuilder.CreateBox("roofSignNorthBack", { width: 13.8, height: 2.25, depth: 0.34 }, scene);
  northSignBack.position.set(0, ROOF_Y + 2.65, SHELL_R + 0.35); northSignBack.material = mats.obsidian; northSignBack.parent = hqRoot;
  const northSignPlane = B.MeshBuilder.CreatePlane("roofSignNorth", { width: 13.4, height: 2.02 }, scene);
  northSignPlane.position.set(0, ROOF_Y + 2.65, SHELL_R + 0.54);
  northSignPlane.material = signMat; northSignPlane.parent = hqRoot;

  // Soft dynamic contact-shadow disc ABOVE roofPad top (28.55m -> 28.575m, ZERO clipping/z-fighting!)
  const hsTex = new B.DynamicTexture("heliContactSh", { width: 128, height: 128 }, scene, true);
  const hctx = hsTex.getContext();
  const hGrad = hctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  hGrad.addColorStop(0.0, "rgba(0,0,0,0.62)");
  hGrad.addColorStop(0.55, "rgba(0,0,0,0.28)");
  hGrad.addColorStop(1.0, "rgba(0,0,0,0.0)");
  hctx.fillStyle = hGrad; hctx.fillRect(0, 0, 128, 128);
  hsTex.hasAlpha = true; hsTex.update();
  const hsMat = new B.StandardMaterial("heliCShMat", scene);
  hsMat.diffuseTexture = hsTex; hsMat.opacityTexture = hsTex;
  hsMat.disableLighting = true; hsMat.zOffset = -2; hsMat.alpha = 0.0;
  const heliShadow = B.MeshBuilder.CreatePlane("heliContactShadow", { size: 11.5 }, scene);
  heliShadow.rotation.x = Math.PI / 2;
  heliShadow.position.set(0, ROOF_Y + 1.575, 0);
  heliShadow.material = hsMat;
  heliShadow.isPickable = false;
  heliShadow.setEnabled(false);
  heliShadow.parent = hqRoot;

  // 5. Rooftop Breach Hatch: Removable Bolted Steel ROOF JALI + Braided Rope ALIGNED TO ANCHOR BAR!
  const hatchZ = -SHELL_R + 0.15;
  const hatchY = ROOF_Y + 1.42;
  const hatchRig = new B.TransformNode("rooftopBreachRig", scene);
  hatchRig.parent = hqRoot;

  [
    [0, -1.2, 2.7, 0.24], [0, 1.2, 2.7, 0.24],
    [-1.2, 0, 0.24, 2.2], [1.2, 0, 0.24, 2.2],
  ].forEach(([ox, oz, w, d]) => {
    const curb = B.MeshBuilder.CreateBox("rjCurb", { width: w, height: 0.34, depth: d }, scene);
    curb.position.set(ox, hatchY + 0.16, hatchZ + oz);
    curb.material = mats.obsidian; curb.parent = hatchRig;
  });
  const shaftVoidMat = new B.StandardMaterial("rjVoidMat", scene);
  shaftVoidMat.diffuseColor = new B.Color3(0.015, 0.018, 0.025);
  shaftVoidMat.specularColor = B.Color3.Black();
  shaftVoidMat.emissiveColor = B.Color3.Black();
  shaftVoidMat.disableLighting = true;
  const shaftVoid = B.MeshBuilder.CreateBox("rjVoid", { width: 2.22, height: 0.12, depth: 2.22 }, scene);
  shaftVoid.position.set(0, hatchY - 0.02, hatchZ);
  shaftVoid.material = shaftVoidMat; shaftVoid.parent = hatchRig;

  // Forged steel overhead rope anchor bar bolted inside the hatch rim (matched to Blender ±0.72!)
  const anchorZOff = 0.72;
  const anchorBar = B.MeshBuilder.CreateCylinder("rjAnchorBar", { diameter: 0.12, height: 2.35, tessellation: 12 }, scene);
  anchorBar.rotation.z = Math.PI / 2;
  anchorBar.position.set(0, hatchY + 0.22, hatchZ + anchorZOff);
  anchorBar.material = mats.chrome; anchorBar.parent = hatchRig;

  // Removable Slotted Metal Roof Jali
  const jaliPivot = new B.TransformNode("rooftopJaliPivot", scene);
  const jaliHome = new B.Vector3(1.12, hatchY + 0.36, hatchZ);
  jaliPivot.position.copyFrom(jaliHome);
  jaliPivot.parent = hatchRig;
  const jaliFrame = new B.TransformNode("rooftopJaliBody", scene);
  jaliFrame.position.set(-1.12, 0, 0);
  jaliFrame.parent = jaliPivot;

  [
    [0, -1.06, 2.24, 0.12], [0, 1.06, 2.24, 0.12],
    [-1.06, 0, 0.12, 2.24], [1.06, 0, 0.12, 2.24],
  ].forEach(([ox, oz, w, d]) => {
    const rim = B.MeshBuilder.CreateBox("rjRim", { width: w, height: 0.09, depth: d }, scene);
    rim.position.set(ox, 0, oz); rim.material = mats.steel; rim.parent = jaliFrame;
  });
  for (let s = -0.82; s <= 0.84; s += 0.24) {
    const slat = B.MeshBuilder.CreateBox("rjSlat", { width: 2.02, height: 0.055, depth: 0.06 }, scene);
    slat.position.set(0, 0, s); slat.rotation.x = 0.24; slat.material = mats.steel; slat.parent = jaliFrame;
  }
  const jaliBolts = [];
  [[-0.98, -0.98], [0.98, -0.98], [-0.98, 0.98], [0.98, 0.98]].forEach(([bx, bz], i) => {
    const bolt = B.MeshBuilder.CreateCylinder(`rjBolt_${i}`, { diameter: 0.13, height: 0.14, tessellation: 6 }, scene);
    bolt.position.set(bx, 0.06, bz); bolt.material = mats.gold; bolt.parent = jaliFrame;
    jaliBolts.push(bolt);
  });

  // ONE single articulated 14-segment braided rope ("rassi") hooked DIRECTLY onto the anchor bar!
  const ropeRoot = new B.TransformNode("singleRassiRoot", scene);
  ropeRoot.position.set(0, hatchY + 0.22, hatchZ + anchorZOff);
  ropeRoot.parent = hatchRig;
  ropeRoot.setEnabled(false);

  // Forged steel carabiner + figure-8 tie-off wrap around anchor bar
  const carabiner = B.MeshBuilder.CreateTorus("rassiCarabiner", { diameter: 0.22, thickness: 0.04, tessellation: 16 }, scene);
  carabiner.rotation.z = Math.PI / 2;
  carabiner.material = mats.gold; carabiner.isPickable = false; carabiner.parent = ropeRoot;

  const ropeTotalLen = ROOF_Y - 3.6 * FLOOR_H + 1.8;
  const segCount = 14;
  const segLen = ropeTotalLen / segCount;
  const ropeSegments = [];
  let prev = ropeRoot;
  for (let i = 0; i < segCount; i++) {
    const jNode = new B.TransformNode(`rassiSeg_${i}`, scene);
    jNode.position.set(0, i === 0 ? 0 : -segLen, 0);
    jNode.parent = prev;
    const cyl = B.MeshBuilder.CreateCylinder(`rassiCyl_${i}`, { diameter: 0.115, height: segLen * 1.06, tessellation: 10 }, scene);
    cyl.position.y = -segLen / 2; cyl.material = mats.ropeMat; cyl.parent = jNode;
    if (i % 3 === 1) {
      const band = B.MeshBuilder.CreateTorus("rassiBand", { diameter: 0.13, thickness: 0.025, tessellation: 12 }, scene);
      band.position.y = -segLen * 0.5; band.material = mats.obsidian; band.parent = jNode;
    }
    ropeSegments.push({ node: jNode, mesh: cyl });
    prev = jNode;
  }

  const breachPack = {
    hatchRig, hatchZ, hatchY, jaliPivot, jaliFrame, jaliHome, jaliBolts, ropeRoot, ropeSegments, ropeTotalLen,
    reset() {
      jaliPivot.position.copyFrom(jaliHome);
      jaliPivot.rotation.set(0, 0, 0);
      jaliBolts.forEach((b) => { b.isVisible = true; b.position.y = b._baseY ?? 0.06; b.rotation.y = 0; });
      ropeRoot.setEnabled(false);
      ropeSegments.forEach((s) => {
        s.node.scaling.y = 1;
        s.mesh.isVisible = false;
        if (s.extraMeshes) s.extraMeshes.forEach((em) => { em.isVisible = false; });
        s.node.rotation.set(0, 0, 0);
      });
    },
  };

  // 6. Central CIRCULAR Architectural Service Core (lifted obsidian-titanium w/ fluted cladding per floor!)
  const core = B.MeshBuilder.CreateCylinder("hqRoundCore", { diameter: CORE_R * 2, height: ROOF_Y + 0.6, tessellation: 40 }, scene);
  core.position.y = (ROOF_Y + 0.6) / 2; core.material = mats.wallDark; core.receiveShadows = true; core.parent = hqRoot;

  // Freeze static exterior building meshes cleanly
  const dynamicRoots = new Set([hatchRig, jaliPivot, jaliFrame, ropeRoot, heliShadow, extLiftCab, revDrum, radarPivot, spireLight, ...rooftopBeacons]);
  hqRoot.getChildMeshes(false).forEach((m) => {
    if (m.hasThinInstances) return;
    let isDyn = dynamicRoots.has(m);
    let p = m.parent;
    while (p && !isDyn) { if (dynamicRoots.has(p)) isDyn = true; p = p.parent; }
    if (!isDyn) m.freezeWorldMatrix();
  });
  [ground, campusRing, campusLawnInner, plazaOuter, plaza, plazaRing, avenue, crossRoad, carpet].forEach((m) => m.freezeWorldMatrix());

  const terrainRoot = new B.TransformNode("heistWorldRoot", scene);

  const updateExterior = (t, dt = 0.016) => {
    revDrum.rotation.y += dt * 0.48;
    radarPivot.rotation.y += dt * 1.35;
    boomPivot.rotation.z = Math.max(0, Math.sin(t * 0.55) * 0.85);
    const cabT = Math.sin(t * 0.46 - Math.PI / 2) * 0.5 + 0.5;
    extLiftCab.position.y = 4.0 + cabT * (ROOF_Y - 6.8);
    const tipS = 0.85 + Math.max(0, Math.sin(t * 5.0)) * 0.72;
    spireLight.scaling.setAll(tipS);
    const chase = (t * 8.0) % rooftopBeacons.length;
    for (let i = 0; i < rooftopBeacons.length; i++) {
      const d = Math.abs(i - chase);
      const wrap = Math.min(d, rooftopBeacons.length - d);
      rooftopBeacons[i].scaling.setAll(wrap < 1.35 ? 1.60 : 0.78);
    }
    for (let i = 0; i < fountainJets.length; i++) {
      fountainJets[i].scaling.y = 0.88 + Math.sin(t * 4.4 + i * 2.0) * 0.16;
    }
    // Living subtle distant crossroad headlight/taillight streaks
    for (let i = 0; i < trafficNodes.length; i++) {
      const c = trafficNodes[i];
      let x = c.node.position.x + c.dir * c.spd * dt;
      if (x > 118) x = -118;
      if (x < -118) x = 118;
      c.node.position.x = x;
    }
  };

  return { skyMat, hqRoot, terrainRoot, terrain: null, density: null, caustics: null, rooftopBeacons, heliShadow, heliShadowMat: hsMat, rappelRopes: [ropeRoot], breachPack, updateExterior, OUTER_R, ROOF_Y };
}

// ── AAA Twin-Engine Stealth Executive Helicopter (BlackVault BV-01 / Airbus H145) ──
export function buildHelicopter(scene, mats, shadowGen = null) {
  const root = new B.TransformNode("realisticHeli", scene);
  const bodyMat = mats.obsidian;
  const trimGold = mats.gold;
  const accentMat = mats.amberGlow;
  const glassMat = new B.PBRMaterial("hGlassMat", scene);
  glassMat.albedoColor = B.Color3.FromHexString("#142C44");
  glassMat.metallic = 0.88; glassMat.roughness = 0.06; glassMat.alpha = 0.68;
  const darkMat = mats.armor;
  const chromeMat = mats.chrome;
  const navRed = mats.redGlow;
  const navGreen = mats.greenGlow;
  const whiteStrobe = mats.whiteGlow;

  const staticParts = [];
  const addPart = (mesh) => { mesh.isPickable = false; mesh.parent = root; staticParts.push(mesh); return mesh; };

  const hull = addPart(B.MeshBuilder.CreateSphere("hHull", { diameterX: 2.38, diameterY: 1.78, diameterZ: 4.9, segments: 14 }, scene));
  hull.position.set(0, 1.48, 0.15); hull.material = bodyMat;
  const nose = addPart(B.MeshBuilder.CreateCylinder("hNose", { diameterTop: 0.24, diameterBottom: 1.54, height: 1.65, tessellation: 12 }, scene));
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.24, 2.85); nose.material = bodyMat;
  const belly = addPart(B.MeshBuilder.CreateBox("hBelly", { width: 1.98, height: 0.42, depth: 3.9 }, scene));
  belly.position.set(0, 0.82, 0.15); belly.material = darkMat;
  const cheatL = addPart(B.MeshBuilder.CreateBox("hCheatL", { width: 2.42, height: 0.16, depth: 3.8 }, scene));
  cheatL.position.set(0, 1.42, 0.05); cheatL.material = accentMat;
  const cheatG = addPart(B.MeshBuilder.CreateBox("hCheatG", { width: 2.44, height: 0.08, depth: 3.5 }, scene));
  cheatG.position.set(0, 1.26, 0.05); cheatG.material = trimGold;

  const canopy = addPart(B.MeshBuilder.CreateSphere("hCanopy", { diameterX: 2.08, diameterY: 1.24, diameterZ: 2.55, segments: 14 }, scene));
  canopy.position.set(0, 1.74, 1.58); canopy.material = glassMat;
  const pillar = addPart(B.MeshBuilder.CreateBox("hPillar", { width: 0.08, height: 0.96, depth: 0.10 }, scene));
  pillar.position.set(0, 1.88, 2.66); pillar.rotation.x = 0.56; pillar.material = trimGold;

  [-1, 1].forEach((side) => {
    const wing = addPart(B.MeshBuilder.CreateBox("hWing", { width: 1.55, height: 0.14, depth: 1.1 }, scene));
    wing.position.set(side * 1.66, 1.38, -0.35); wing.rotation.z = side * -0.08; wing.material = bodyMat;
    const tip = addPart(B.MeshBuilder.CreateBox("hWTip", { width: 0.08, height: 0.58, depth: 1.04 }, scene));
    tip.position.set(side * 2.44, 1.46, -0.35); tip.material = trimGold;
    const nav = addPart(B.MeshBuilder.CreateSphere("hNav", { diameter: 0.20, segments: 6 }, scene));
    nav.position.set(side * 2.50, 1.72, -0.05); nav.material = side < 0 ? navRed : navGreen;
    const step = addPart(B.MeshBuilder.CreateBox("hStep", { width: 0.26, height: 0.06, depth: 1.8 }, scene));
    step.position.set(side * 1.12, 0.62, 0.35); step.material = chromeMat;
  });

  const flirBall = addPart(B.MeshBuilder.CreateSphere("hFlir", { diameter: 0.48, segments: 10 }, scene));
  flirBall.position.set(0, 0.72, 2.52); flirBall.material = chromeMat;
  const searchLens = addPart(B.MeshBuilder.CreateSphere("hLens", { diameter: 0.24, segments: 8 }, scene));
  searchLens.position.set(0, 0.70, 2.74); searchLens.material = whiteStrobe;

  const cowl = addPart(B.MeshBuilder.CreateBox("hCowl", { width: 1.42, height: 0.54, depth: 3.1 }, scene));
  cowl.position.set(0, 2.38, -0.25); cowl.material = bodyMat;
  [-0.86, 0.86].forEach((ex) => {
    const pod = addPart(B.MeshBuilder.CreateCylinder("hPod", { diameter: 0.74, height: 2.35, tessellation: 12 }, scene));
    pod.rotation.x = Math.PI / 2; pod.position.set(ex, 2.26, -0.25); pod.material = bodyMat;
    const intake = addPart(B.MeshBuilder.CreateTorus("hIntake", { diameter: 0.70, thickness: 0.09, tessellation: 14 }, scene));
    intake.rotation.x = Math.PI / 2; intake.position.set(ex, 2.26, 0.92); intake.material = trimGold;
    const exh = addPart(B.MeshBuilder.CreateCylinder("hExhaust", { diameter: 0.44, height: 0.28, tessellation: 10 }, scene));
    exh.rotation.x = Math.PI / 2; exh.position.set(ex, 2.26, -1.48); exh.material = accentMat;
  });

  const boom = addPart(B.MeshBuilder.CreateCylinder("hBoom", { diameterTop: 0.36, diameterBottom: 0.88, height: 5.7, tessellation: 12 }, scene));
  boom.rotation.x = -Math.PI / 2; boom.position.set(0, 1.82, -4.35); boom.material = bodyMat;
  const keel = addPart(B.MeshBuilder.CreateBox("hKeel", { width: 0.10, height: 0.65, depth: 1.6 }, scene));
  keel.position.set(0, 1.32, -6.1); keel.rotation.x = 0.28; keel.material = darkMat;
  const stab = addPart(B.MeshBuilder.CreateBox("hStab", { width: 3.1, height: 0.10, depth: 0.62 }, scene));
  stab.position.set(0, 1.88, -5.85); stab.material = bodyMat;
  [-1.55, 1.55].forEach((wx) => {
    const ep = addPart(B.MeshBuilder.CreateBox("hStabEp", { width: 0.08, height: 0.74, depth: 0.56 }, scene));
    ep.position.set(wx, 1.98, -5.85); ep.material = trimGold;
  });
  const fin = addPart(B.MeshBuilder.CreateBox("hFin", { width: 0.24, height: 2.38, depth: 1.24 }, scene));
  fin.position.set(0, 2.75, -7.12); fin.rotation.x = -0.30; fin.material = bodyMat;
  const finTip = addPart(B.MeshBuilder.CreateBox("hFinTip", { width: 0.28, height: 0.22, depth: 1.12 }, scene));
  finTip.position.set(0, 3.82, -7.42); finTip.material = trimGold;
  const tailStrobe = addPart(B.MeshBuilder.CreateSphere("hTStrobe", { diameter: 0.26, segments: 8 }, scene));
  tailStrobe.position.set(0, 4.02, -7.44); tailStrobe.material = whiteStrobe;
  const fenRing = addPart(B.MeshBuilder.CreateTorus("hFenRing", { diameter: 1.48, thickness: 0.18, tessellation: 20 }, scene));
  fenRing.rotation.z = Math.PI / 2; fenRing.position.set(0, 2.02, -7.08); fenRing.material = trimGold;

  [-1.24, 1.24].forEach((sx) => {
    const skid = addPart(B.MeshBuilder.CreateCylinder("hSkid", { diameter: 0.14, height: 5.1, tessellation: 10 }, scene));
    skid.rotation.x = Math.PI / 2; skid.position.set(sx, 0.10, 0.35); skid.material = chromeMat;
    const tip = addPart(B.MeshBuilder.CreateCylinder("hSkidTip", { diameter: 0.13, height: 0.65, tessellation: 8 }, scene));
    tip.rotation.x = Math.PI / 2 - 0.55; tip.position.set(sx, 0.27, 3.02); tip.material = trimGold;
    [-0.95, 1.45].forEach((sz) => {
      const strut = addPart(B.MeshBuilder.CreateCylinder("hStrut", { diameter: 0.10, height: 1.02, tessellation: 8 }, scene));
      strut.position.set(sx * 0.78, 0.52, sz); strut.rotation.z = sx > 0 ? 0.42 : -0.42; strut.material = chromeMat;
    });
  });

  const mast = addPart(B.MeshBuilder.CreateCylinder("hMast", { diameter: 0.28, height: 0.90, tessellation: 10 }, scene));
  mast.position.set(0, 2.86, 0.10); mast.material = chromeMat;
  const swash = addPart(B.MeshBuilder.CreateTorus("hSwash", { diameter: 0.66, thickness: 0.09, tessellation: 16 }, scene));
  swash.position.set(0, 3.06, 0.10); swash.material = trimGold;

  mergeBucketByMaterial(staticParts, root);

  const tailRotor = new B.TransformNode("hTailRotor", scene);
  tailRotor.position.set(0, 2.02, -7.08); tailRotor.parent = root;
  for (let i = 0; i < 6; i++) {
    const tb = B.MeshBuilder.CreateBox(`htBld_${i}`, { width: 0.08, height: 1.24, depth: 0.11 }, scene);
    tb.rotation.x = (i * Math.PI) / 3; tb.material = darkMat; tb.isPickable = false; tb.parent = tailRotor;
  }

  const mainRotor = new B.TransformNode("hMainRotor", scene);
  mainRotor.position.set(0, 3.30, 0.10); mainRotor.parent = root;
  const hubCap = B.MeshBuilder.CreateSphere("hHubCap", { diameterX: 0.80, diameterY: 0.30, diameterZ: 0.80, segments: 12 }, scene);
  hubCap.material = bodyMat; hubCap.isPickable = false; hubCap.parent = mainRotor;
  for (let i = 0; i < 5; i++) {
    const arm = new B.TransformNode(`hBladeArm_${i}`, scene);
    arm.rotation.y = (i * Math.PI * 2) / 5; arm.parent = mainRotor;
    const blade = B.MeshBuilder.CreateBox(`hBld_${i}`, { width: 5.35, height: 0.05, depth: 0.32 }, scene);
    blade.position.set(2.86, 0, 0); blade.rotation.x = 0.08; blade.material = darkMat; blade.isPickable = false; blade.parent = arm;
    const tip = B.MeshBuilder.CreateBox(`hTip_${i}`, { width: 0.62, height: 0.056, depth: 0.34 }, scene);
    tip.position.set(5.32, 0, 0); tip.rotation.x = 0.08; tip.material = trimGold; tip.isPickable = false; tip.parent = arm;
  }

  const blurTex = new B.DynamicTexture("hBlurTex", { width: 128, height: 128 }, scene, true);
  const bCtx = blurTex.getContext();
  const bg = bCtx.createRadialGradient(64, 64, 14, 64, 64, 63);
  bg.addColorStop(0.0, "rgba(20,24,32,0.0)");
  bg.addColorStop(0.32, "rgba(20,24,32,0.18)");
  bg.addColorStop(0.86, "rgba(212,168,79,0.22)");
  bg.addColorStop(0.95, "rgba(255,212,0,0.48)");
  bg.addColorStop(1.0, "rgba(255,212,0,0.0)");
  bCtx.fillStyle = bg; bCtx.fillRect(0, 0, 128, 128);
  blurTex.hasAlpha = true; blurTex.update();
  const blurMat = new B.StandardMaterial("hBlurMat", scene);
  blurMat.diffuseTexture = blurTex; blurMat.opacityTexture = blurTex; blurMat.emissiveTexture = blurTex;
  blurMat.emissiveColor = B.Color3.FromHexString("#D4A84F");
  blurMat.alpha = 0.55; blurMat.disableLighting = true; blurMat.disableDepthWrite = true; blurMat.backFaceCulling = false;
  const blurDisc = B.MeshBuilder.CreatePlane("hBlurDisc", { size: 11.4 }, scene);
  blurDisc.rotation.x = Math.PI / 2; blurDisc.position.set(0, 3.29, 0.10); blurDisc.material = blurMat; blurDisc.isPickable = false; blurDisc.parent = root;

  const beamTex = new B.DynamicTexture("hBeamTex", { width: 32, height: 128 }, scene, true);
  const bmCtx = beamTex.getContext();
  const bmG = bmCtx.createLinearGradient(0, 0, 0, 128);
  bmG.addColorStop(0.0, "rgba(255,244,196,0.92)");
  bmG.addColorStop(0.45, "rgba(255,220,115,0.40)");
  bmG.addColorStop(1.0, "rgba(255,212,0,0.0)");
  bmCtx.fillStyle = bmG; bmCtx.fillRect(0, 0, 32, 128);
  beamTex.hasAlpha = true; beamTex.update();
  const beamPivot = new B.TransformNode("hBeamPivot", scene);
  beamPivot.position.set(0, 0.70, 2.74); beamPivot.rotation.x = -0.68; beamPivot.parent = root;
  const beamMat = new B.StandardMaterial("hBeamMat", scene);
  beamMat.diffuseTexture = beamTex; beamMat.opacityTexture = beamTex; beamMat.emissiveTexture = beamTex;
  beamMat.emissiveColor = B.Color3.FromHexString("#FFE9A8");
  beamMat.alpha = 0.24; beamMat.disableLighting = true; beamMat.disableDepthWrite = true; beamMat.backFaceCulling = false;
  beamMat.alphaMode = B.Constants.ALPHA_ADD;
  const beamCone = B.MeshBuilder.CreateCylinder("hSearchBeam", { diameterTop: 0.24, diameterBottom: 7.4, height: 18.0, tessellation: 18, openEnded: true }, scene);
  beamCone.position.set(0, -9.0, 0); beamCone.material = beamMat; beamCone.isPickable = false; beamCone.parent = beamPivot;

  const washTex = new B.DynamicTexture("hWashTex", { width: 128, height: 128 }, scene, true);
  const wCtx = washTex.getContext();
  const wg = wCtx.createRadialGradient(64, 64, 18, 64, 64, 63);
  wg.addColorStop(0.0, "rgba(226,232,240,0.0)");
  wg.addColorStop(0.60, "rgba(226,232,240,0.52)");
  wg.addColorStop(0.84, "rgba(255,255,255,0.28)");
  wg.addColorStop(1.0, "rgba(226,232,240,0.0)");
  wCtx.fillStyle = wg; wCtx.fillRect(0, 0, 128, 128);
  washTex.hasAlpha = true; washTex.update();
  const washMat = new B.StandardMaterial("hWashMat", scene);
  washMat.diffuseTexture = washTex; washMat.opacityTexture = washTex; washMat.emissiveTexture = washTex;
  washMat.emissiveColor = B.Color3.FromHexString("#E2E8F0");
  washMat.alpha = 0.0; washMat.disableLighting = true; washMat.disableDepthWrite = true; washMat.backFaceCulling = false;
  const washRing = B.MeshBuilder.CreatePlane("hDownwashRing", { size: 12.6 }, scene);
  washRing.rotation.x = Math.PI / 2; washRing.position.set(0, 0.25, 0); washRing.material = washMat; washRing.isPickable = false; washRing.parent = root;

  void shadowGen;
  return {
    root, beam: beamPivot, beamMat, washRing, washMat,
    spin(dt, power = 1.0) {
      mainRotor.rotation.y += dt * 26.0 * power;
      tailRotor.rotation.x += dt * 44.0 * power;
      blurDisc.rotation.y += dt * 10.0 * power;
      blurMat.alpha = power > 0.45 ? 0.58 : 0.14;
    },
  };
}

/** Sculpted Tactical Armored Extraction SUV (sloped hood/windshield, fenders, grille, LED light pools, roof rack, contact shadow!) */
export function buildExtractionSUV(scene, mats) {
  const root = new B.TransformNode("extractionSUV", scene);
  root.position.set(EXTRACTION_SUV_POS.x, EXTRACTION_SUV_POS.y, EXTRACTION_SUV_POS.z);

  const staticParts = [];
  const addP = (m) => { m.isPickable = false; m.parent = root; staticParts.push(m); return m; };

  // Lower chassis + sculpted front/rear bumpers + rocker skirts
  const chassis = addP(B.MeshBuilder.CreateBox("suvChassis", { width: 2.34, height: 0.72, depth: 5.42 }, scene));
  chassis.position.set(0, 0.78, 0); chassis.material = mats.obsidian;
  const hood = addP(B.MeshBuilder.CreateBox("suvHood", { width: 2.26, height: 0.34, depth: 1.72 }, scene));
  hood.position.set(0, 1.24, 1.78); hood.rotation.x = 0.08; hood.material = mats.obsidian;
  const bumpF = addP(B.MeshBuilder.CreateBox("suvBumpF", { width: 2.40, height: 0.34, depth: 0.32 }, scene));
  bumpF.position.set(0, 0.58, 2.74); bumpF.material = mats.steel;
  const bumpR = addP(B.MeshBuilder.CreateBox("suvBumpR", { width: 2.40, height: 0.36, depth: 0.30 }, scene));
  bumpR.position.set(0, 0.62, -2.72); bumpR.material = mats.steel;
  const grille = addP(B.MeshBuilder.CreateBox("suvGrille", { width: 1.48, height: 0.42, depth: 0.12 }, scene));
  grille.position.set(0, 0.98, 2.71); grille.material = mats.armor;
  // Gold tactical pinstripe + chrome badge bar
  const stripe = addP(B.MeshBuilder.CreateBox("suvStripe", { width: 2.38, height: 0.12, depth: 5.36 }, scene));
  stripe.position.set(0, 0.94, 0); stripe.material = mats.gold;
  const grilleBar = addP(B.MeshBuilder.CreateBox("suvGrilleBar", { width: 1.44, height: 0.06, depth: 0.14 }, scene));
  grilleBar.position.set(0, 1.02, 2.73); grilleBar.material = mats.gold;

  // Armored greenhouse cab w/ sloped windshield & sloped rear liftgate
  const cab = addP(B.MeshBuilder.CreateBox("suvCab", { width: 2.12, height: 0.78, depth: 3.12 }, scene));
  cab.position.set(0, 1.56, -0.44); cab.material = mats.obsidian;
  const roof = addP(B.MeshBuilder.CreateBox("suvRoof", { width: 2.02, height: 0.12, depth: 3.00 }, scene));
  roof.position.set(0, 1.98, -0.48); roof.material = mats.armor;
  // Sloped windshield + side windows + rear glass
  const windshield = addP(B.MeshBuilder.CreateBox("suvWindF", { width: 1.96, height: 0.76, depth: 0.10 }, scene));
  windshield.position.set(0, 1.62, 1.18); windshield.rotation.x = -0.52; windshield.material = mats.extGlass;
  const rearGlass = addP(B.MeshBuilder.CreateBox("suvWindR", { width: 1.90, height: 0.70, depth: 0.10 }, scene));
  rearGlass.position.set(0, 1.60, -2.14); rearGlass.rotation.x = 0.28; rearGlass.material = mats.extGlass;
  [-1.07, 1.07].forEach((sx) => {
    const sw = addP(B.MeshBuilder.CreateBox("suvSideW", { width: 0.06, height: 0.50, depth: 2.68 }, scene));
    sw.position.set(sx, 1.62, -0.48); sw.material = mats.extGlass;
    // Wheel-arch flared fenders
    [-1.72, 1.72].forEach((wz) => {
      const flare = addP(B.MeshBuilder.CreateBox("suvFlare", { width: 0.18, height: 0.26, depth: 1.08 }, scene));
      flare.position.set(sx * 1.12, 0.90, wz); flare.material = mats.armor;
    });
    // Side mirror
    const mir = addP(B.MeshBuilder.CreateBox("suvMir", { width: 0.28, height: 0.16, depth: 0.18 }, scene));
    mir.position.set(sx * 1.18, 1.38, 0.88); mir.material = mats.obsidian;
    // Roof rack rails
    const rail = addP(B.MeshBuilder.CreateBox("suvRackR", { width: 0.08, height: 0.12, depth: 2.55 }, scene));
    rail.position.set(sx * 0.78, 2.10, -0.52); rail.material = mats.steel;
  });
  // Lightbar on roof + crisp headlights & taillights
  const barBase = addP(B.MeshBuilder.CreateBox("suvLBar", { width: 1.48, height: 0.08, depth: 0.22 }, scene));
  barBase.position.set(0, 2.10, 0.62); barBase.material = mats.obsidian;
  const barGlow = addP(B.MeshBuilder.CreateBox("suvLBarG", { width: 1.38, height: 0.05, depth: 0.10 }, scene));
  barGlow.position.set(0, 2.10, 0.72); barGlow.material = mats.amberGlow;
  [-0.86, 0.86].forEach((hx) => {
    const hl = addP(B.MeshBuilder.CreateBox("suvHeadL", { width: 0.44, height: 0.16, depth: 0.10 }, scene));
    hl.position.set(hx, 1.06, 2.74); hl.material = mats.whiteGlow;
    const tl = addP(B.MeshBuilder.CreateBox("suvTailL", { width: 0.50, height: 0.14, depth: 0.10 }, scene));
    tl.position.set(hx, 1.16, -2.74); tl.material = mats.redGlow;
  });
  mergeBucketByMaterial(staticParts, root);

  // Soft headlight ground wash pools + contact shadow beneath SUV tires
  const csTex = new B.DynamicTexture("suvCShTex", { width: 128, height: 128 }, scene, true);
  const cctx = csTex.getContext();
  const cg = cctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  cg.addColorStop(0.0, "rgba(0,0,0,0.68)");
  cg.addColorStop(0.65, "rgba(0,0,0,0.34)");
  cg.addColorStop(1.0, "rgba(0,0,0,0.0)");
  cctx.fillStyle = cg; cctx.fillRect(0, 0, 128, 128);
  csTex.hasAlpha = true; csTex.update();
  const csMat = new B.StandardMaterial("suvCShMat", scene);
  csMat.diffuseTexture = csTex; csMat.opacityTexture = csTex; csMat.disableLighting = true; csMat.zOffset = -2;
  const cPlane = B.MeshBuilder.CreatePlane("suvContactSh", { width: 3.6, height: 6.8 }, scene);
  cPlane.rotation.x = Math.PI / 2; cPlane.position.set(0, 0.02, 0); cPlane.material = csMat; cPlane.isPickable = false; cPlane.parent = root;

  const hlPoolMat = new B.StandardMaterial("suvHLPoolMat", scene);
  hlPoolMat.diffuseColor = B.Color3.FromHexString("#FFF7E0");
  hlPoolMat.emissiveColor = B.Color3.FromHexString("#FFE9B8");
  hlPoolMat.alpha = 0.22; hlPoolMat.disableLighting = true; hlPoolMat.disableDepthWrite = true; hlPoolMat.alphaMode = B.Constants.ALPHA_ADD;
  const hlPool = B.MeshBuilder.CreatePlane("suvHLPool", { width: 4.8, height: 7.5 }, scene);
  hlPool.rotation.x = Math.PI / 2; hlPool.position.set(0, 0.025, 6.2); hlPool.material = hlPoolMat; hlPool.isPickable = false; hlPool.parent = root;

  // Spinning wheels (keep outside merge!)
  const wheels = [];
  [[-1.18, -1.72], [1.18, -1.72], [-1.18, 1.72], [1.18, 1.72]].forEach(([wx, wz]) => {
    const tire = B.MeshBuilder.CreateCylinder("suvTire", { diameter: 0.90, height: 0.36, tessellation: 18 }, scene);
    tire.rotation.z = Math.PI / 2; tire.position.set(wx, 0.45, wz); tire.material = mats.rubber; tire.parent = root;
    const rim = B.MeshBuilder.CreateCylinder("suvRim", { diameter: 0.50, height: 0.38, tessellation: 12 }, scene);
    rim.rotation.z = Math.PI / 2; rim.position.set(wx, 0.45, wz); rim.material = mats.chrome; rim.parent = tire;
    wheels.push(tire);
  });

  const marker = B.MeshBuilder.CreatePolyhedron("suvMarker", { type: 1, size: 0.42 }, scene);
  marker.position.set(0, 3.35, 0); marker.material = mats.greenGlow; marker.parent = root;

  return { root, marker, roll(dt, spd) { wheels.forEach((w) => { w.rotation.x -= dt * spd * 1.4; }); } };
}
