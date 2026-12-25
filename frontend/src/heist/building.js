// Distinctive ROUND (Circular) Corporate Headquarters Tower — BlackVault Theme!
// Obsidian (#0E0E0E), Limestone Paper (#E4DFD5), Alert Yellow (#FFD400), Brushed Brass (#D4A84F),
// Low-E blue glass curtain walls, circular central core, circular rooftop helipad,
// realistic twin-engine H145 helicopter, armored extraction SUV, AND:
//   - Real bolted rooftop metal ROOF JALI hatch (unbolts, hinges open, slides aside & rests on roof!)
//   - ONE single articulated 14-segment braided ROPE ("rassi") hooked onto the forged anchor bar!

import { SHELL_R, OUTER_R, CORE_R, FLOOR_H, TOTAL_STORIES, ROOF_Y, EXTRACTION_SUV_POS } from "./constants.js";
import { createNightSkyMaterial } from "./materials.js";

const B = window.BABYLON;

export function buildCircularHQAndCity(scene, mats, shadowGen) {
  // 1. Bright Sunlit Daylight Sky Dome
  const skyMat = createNightSkyMaterial(scene);
  const skyDome = B.MeshBuilder.CreateSphere("daySkyDome", { diameter: 560, segments: 24, sideOrientation: B.Mesh.BACKSIDE }, scene);
  skyDome.material = skyMat;
  skyDome.isPickable = false;

  // 2. Sunlit Landscaped Campus Lawn, Circular Granite Plaza & Extraction Boulevard
  const ground = B.MeshBuilder.CreateGround("campusLawn", { width: 460, height: 460 }, scene);
  ground.position.y = -0.16; ground.material = mats.lawn; ground.receiveShadows = true;

  const plaza = B.MeshBuilder.CreateCylinder("hqRoundPlaza", { diameter: 74, height: 0.22, tessellation: 56 }, scene);
  plaza.position.y = -0.09; plaza.material = mats.charcoal; plaza.receiveShadows = true;
  const plazaRing = B.MeshBuilder.CreateTorus("hqRoundPlazaRing", { diameter: 74.4, thickness: 0.26, tessellation: 56 }, scene);
  plazaRing.position.y = 0.03; plazaRing.material = mats.amberGlow;

  // South extraction boulevard heading -Z
  const avenue = B.MeshBuilder.CreateBox("exfilAve", { width: 16, height: 0.06, depth: 185 }, scene);
  avenue.position.set(0, -0.08, -116); avenue.material = mats.asphalt; avenue.receiveShadows = true;
  for (let z = -38; z >= -186; z -= 8) {
    const dash = B.MeshBuilder.CreateBox("aveDash", { width: 0.24, height: 0.02, depth: 3.6 }, scene);
    dash.position.set(0, -0.04, z); dash.material = mats.amberGlow;
  }

  // Flanking reflecting pools outside main entrance
  [-18.0, 18.0].forEach((px) => {
    const rim = B.MeshBuilder.CreateBox("poolRim", { width: 11.4, height: 0.28, depth: 6.4 }, scene);
    rim.position.set(px, 0.04, -33.0); rim.material = mats.obsidian;
    const w = B.MeshBuilder.CreateBox("poolW", { width: 10.6, height: 0.20, depth: 5.6 }, scene);
    w.position.set(px, 0.10, -33.0); w.material = mats.water;
  });

  // Modern steel streetlamps along boulevard
  for (let z = -28; z >= -78; z -= 12) {
    [-9.6, 9.6].forEach((lx) => {
      const pole = B.MeshBuilder.CreateCylinder("stPole", { diameter: 0.18, height: 6.6, tessellation: 8 }, scene);
      pole.position.set(lx, 3.2, z); pole.material = mats.steel;
      const head = B.MeshBuilder.CreateBox("stHead", { width: 0.78, height: 0.14, depth: 0.34 }, scene);
      head.position.set(lx > 0 ? lx - 0.34 : lx + 0.34, 6.52, z); head.material = mats.ceramic;
    });
  }

  // 3. Distinctive ROUND Corporate HQ Tower (Obsidian + Paper Limestone + Brass + Alert Yellow!)
  const hqRoot = new B.TransformNode("circularHQ", scene);

  // Structural circular spandrel rings kept cleanly BELOW each interior biome slab (fy-0.06 .. fy+0.10)!
  for (let f = 0; f <= TOTAL_STORIES; f++) {
    const fy = f * FLOOR_H;
    const ringH = f === TOTAL_STORIES ? 1.45 : f === 0 ? 0.55 : 0.78;
    const spandrel = B.MeshBuilder.CreateCylinder(
      `hqRing_${f}`,
      { diameter: (SHELL_R + (f === TOTAL_STORIES ? 0.75 : 0.45)) * 2, height: ringH, tessellation: 56 },
      scene
    );
    spandrel.position.y = f === TOTAL_STORIES ? fy + 0.65 : fy - ringH / 2 - 0.06;
    spandrel.material = f === TOTAL_STORIES ? mats.obsidian : f === 0 ? mats.charcoal : mats.concrete;
    spandrel.receiveShadows = true;
    spandrel.parent = hqRoot;

    // Crisp metallic perimeter trim ring (BlackVault Alert Yellow crown + biome accents per floor!)
    const rim = B.MeshBuilder.CreateTorus(
      `hqRim_${f}`,
      { diameter: (SHELL_R + (f === TOTAL_STORIES ? 0.84 : 0.52)) * 2, thickness: f === TOTAL_STORIES ? 0.18 : 0.09, tessellation: 56 },
      scene
    );
    rim.position.y = f === TOTAL_STORIES ? fy + 1.36 : fy - 0.08;
    rim.material = f === TOTAL_STORIES ? mats.amberGlow : f === 4 ? mats.redGlow : f === 3 ? mats.skyGlow : f === 2 ? mats.tealGlow : mats.gold;
    rim.parent = hqRoot;
  }

  // 24 vertical architectural obsidian/brass ribs wrapping the circular tower!
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const fx = Math.cos(a) * (SHELL_R + 0.36);
    const fz = Math.sin(a) * (SHELL_R + 0.36);
    const isEntrance = fz < -SHELL_R + 3.0 && Math.abs(fx) < 6.8;
    const finH = isEntrance ? ROOF_Y - FLOOR_H : ROOF_Y + 0.8;
    const finY = isEntrance ? FLOOR_H + finH / 2 : finH / 2;
    const fin = B.MeshBuilder.CreateBox(`hqFin_${i}`, { width: 0.42, height: finH, depth: 0.88 }, scene);
    fin.position.set(fx, finY, fz);
    fin.rotation.y = -a + Math.PI / 2;
    fin.material = i % 3 === 0 ? mats.gold : mats.obsidian;
    fin.parent = hqRoot;
  }

  // Curved Low-E sky-reflecting glass curtain wall with open south ground entrance bay!
  const upperGlass = B.MeshBuilder.CreateCylinder("hqGlassUpper", {
    diameter: SHELL_R * 2, height: ROOF_Y - FLOOR_H, tessellation: 56, openEnded: true, sideOrientation: B.Mesh.DOUBLESIDE,
  }, scene);
  upperGlass.position.y = FLOOR_H + (ROOF_Y - FLOOR_H) / 2;
  upperGlass.material = mats.extGlass;
  upperGlass.parent = hqRoot;

  // Ground-floor curved glass arc leaving a clean ~11m central south exit open toward the SUV!
  const gGlass = B.MeshBuilder.CreateCylinder("hqGlassGround", {
    diameter: SHELL_R * 2, height: FLOOR_H, tessellation: 56, arc: 0.86, openEnded: true, sideOrientation: B.Mesh.DOUBLESIDE,
  }, scene);
  gGlass.position.y = FLOOR_H / 2;
  gGlass.rotation.y = Math.PI * 0.5 + 0.44;
  gGlass.material = mats.extGlass;
  gGlass.parent = hqRoot;

  // Monumental Obsidian, Brass & Alert Yellow South Entrance Canopy
  const canopy = B.MeshBuilder.CreateBox("entCanopy", { width: 16.4, height: 0.62, depth: 8.6 }, scene);
  canopy.position.set(0, 5.2, -SHELL_R - 3.8); canopy.material = mats.obsidian; canopy.parent = hqRoot;
  const canopyTrim = B.MeshBuilder.CreateBox("entTrim", { width: 16.6, height: 0.16, depth: 8.8 }, scene);
  canopyTrim.position.set(0, 5.54, -SHELL_R - 3.8); canopyTrim.material = mats.amberGlow; canopyTrim.parent = hqRoot;
  [-7.2, 7.2].forEach((cx) => {
    const col = B.MeshBuilder.CreateCylinder("entCol", { diameter: 0.60, height: 5.1, tessellation: 14 }, scene);
    col.position.set(cx, 2.55, -SHELL_R - 7.2); col.material = mats.gold; col.parent = hqRoot;
  });

  // 4. Circular Rooftop Helipad, Strobes, Mechanical Penthouse & Comms Mast
  const roofPad = B.MeshBuilder.CreateCylinder("roofHelipad", { diameter: 17.6, height: 0.18, tessellation: 44 }, scene);
  roofPad.position.set(0, ROOF_Y + 1.44, 0); roofPad.material = mats.helipadMat; roofPad.parent = hqRoot;

  const rooftopBeacons = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bcn = B.MeshBuilder.CreateSphere(`rBcn_${i}`, { diameter: 0.36 }, scene);
    bcn.position.set(Math.cos(a) * 9.0, ROOF_Y + 1.58, Math.sin(a) * 9.0);
    bcn.material = i % 2 === 0 ? mats.amberGlow : mats.greenGlow;
    bcn.parent = hqRoot;
    rooftopBeacons.push(bcn);
  }

  const commsTower = B.MeshBuilder.CreateCylinder("commsMast", { diameterTop: 0.14, diameterBottom: 0.44, height: 11.5, tessellation: 10 }, scene);
  commsTower.position.set(14.5, ROOF_Y + 7.1, 9.5); commsTower.material = mats.steel; commsTower.parent = hqRoot;
  const mastTip = B.MeshBuilder.CreateSphere("mastTip", { diameter: 0.54 }, scene);
  mastTip.position.set(14.5, ROOF_Y + 13.0, 9.5); mastTip.material = mats.amberGlow; mastTip.parent = hqRoot;
  const hvacUnit = B.MeshBuilder.CreateBox("roofHvac", { width: 6.2, height: 2.2, depth: 5.0 }, scene);
  hvacUnit.position.set(-13.5, ROOF_Y + 2.4, 9.8); hvacUnit.material = mats.charcoal; hvacUnit.parent = hqRoot;

  // BlackVault Obsidian/Alert-Yellow Marquee Sign facing South (-Z)
  const signTex = new B.DynamicTexture("roofSignBVTex", { width: 1024, height: 160 }, scene, true);
  const sctx = signTex.getContext();
  sctx.fillStyle = "#0E0E0E"; sctx.fillRect(0, 0, 1024, 160);
  sctx.strokeStyle = "#FFD400"; sctx.lineWidth = 10; sctx.strokeRect(6, 6, 1012, 148);
  sctx.font = "900 74px 'Archivo', sans-serif"; sctx.textAlign = "center";
  sctx.fillStyle = "#F2EDE4"; sctx.fillText("BLACK", 370, 108);
  sctx.fillStyle = "#FFD400"; sctx.fillText("VAULT", 648, 108);
  signTex.update();
  const signMat = new B.StandardMaterial("roofSignBVMat", scene);
  signMat.diffuseTexture = signTex; signMat.emissiveTexture = signTex;
  signMat.emissiveColor = new B.Color3(1.0, 1.0, 1.0); signMat.backFaceCulling = false;
  const signPlane = B.MeshBuilder.CreatePlane("roofSign", { width: 18, height: 2.8 }, scene);
  signPlane.position.set(0, ROOF_Y + 3.4, -SHELL_R + 1.4);
  signPlane.material = signMat; signPlane.parent = hqRoot;

  // 5. Rooftop Breach Hatch: Removable Bolted Steel ROOF JALI + ONE Single Braided Rope ("Rassi")!
  const hatchZ = -SHELL_R + 0.15;
  const hatchY = ROOF_Y + 1.42;
  const hatchRig = new B.TransformNode("rooftopBreachRig", scene);
  hatchRig.parent = hqRoot;

  // Hatch surround steel curb + dark vertical access shaft recess
  [
    [0, -1.2, 2.7, 0.24], [0, 1.2, 2.7, 0.24],
    [-1.2, 0, 0.24, 2.2], [1.2, 0, 0.24, 2.2],
  ].forEach(([ox, oz, w, d]) => {
    const curb = B.MeshBuilder.CreateBox("rjCurb", { width: w, height: 0.34, depth: d }, scene);
    curb.position.set(ox, hatchY + 0.16, hatchZ + oz);
    curb.material = mats.obsidian; curb.parent = hatchRig;
  });
  const shaftVoid = B.MeshBuilder.CreateBox("rjVoid", { width: 2.2, height: 0.18, depth: 2.2 }, scene);
  shaftVoid.position.set(0, hatchY + 0.04, hatchZ);
  shaftVoid.material = mats.rubber; shaftVoid.parent = hatchRig;

  // Forged steel overhead rope anchor bar bolted inside the hatch rim
  const anchorBar = B.MeshBuilder.CreateCylinder("rjAnchorBar", { diameter: 0.12, height: 2.35, tessellation: 12 }, scene);
  anchorBar.rotation.z = Math.PI / 2;
  anchorBar.position.set(0, hatchY + 0.22, hatchZ + 0.85);
  anchorBar.material = mats.chrome; anchorBar.parent = hatchRig;

  // Removable Slotted Metal Roof Jali (hinged on +X edge, slides aside & rests visibly on roof!)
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

  // ONE single articulated 14-segment braided rope ("rassi") dropping down past Floor 04!
  const ropeRoot = new B.TransformNode("singleRassiRoot", scene);
  ropeRoot.position.set(0, hatchY + 0.22, hatchZ - 0.55);
  ropeRoot.parent = hatchRig;
  ropeRoot.setEnabled(false);

  const ropeTotalLen = ROOF_Y - 3.6 * FLOOR_H + 1.8; // Extends cleanly from rooftop down past Floor 04 window!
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

  // 6. Sunlit Modern Surrounding Skyline Ring
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    if (Math.sin(a) < -0.78 && Math.abs(Math.cos(a)) < 0.30) continue;
    const dist = 74 + (i % 5) * 18;
    const bw = 11 + (i % 4) * 4.5, bd = 11 + ((i + 1) % 3) * 5, bh = 22 + ((i * 7) % 6) * 12;
    const bldg = B.MeshBuilder.CreateBox(`cityBldg_${i}`, { width: bw, height: bh, depth: bd }, scene);
    bldg.position.set(Math.cos(a) * dist, bh / 2 - 0.2, Math.sin(a) * dist);
    bldg.material = i % 2 === 0 ? mats.cityWin : mats.concrete;
  }

  [[-16, -26], [16, -26], [-30, -24], [30, -24], [-35, -8], [35, -8], [-22, -40], [22, -40]].forEach(([tx, tz], i) => {
    const trunk = B.MeshBuilder.CreateCylinder(`plTr_${i}`, { diameterTop: 0.24, diameterBottom: 0.36, height: 3.6, tessellation: 8 }, scene);
    trunk.position.set(tx, 1.65, tz); trunk.material = mats.walnut;
    const c1 = B.MeshBuilder.CreateSphere(`plCr_${i}`, { diameter: 3.1, segments: 10 }, scene);
    c1.position.set(tx, 4.3, tz); c1.material = i % 2 === 0 ? mats.leafDark : mats.leafLight;
  });

  // 7. Central CIRCULAR Architectural Service Core (obsidian cladding + brass collar!)
  const core = B.MeshBuilder.CreateCylinder("hqRoundCore", { diameter: CORE_R * 2, height: ROOF_Y + 0.6, tessellation: 32 }, scene);
  core.position.y = (ROOF_Y + 0.6) / 2; core.material = mats.obsidian; core.parent = hqRoot;

  // Freeze static exterior building meshes cleanly (skip animated beacons, jali & rope!)
  const dynamicRoots = new Set([hatchRig, jaliPivot, jaliFrame, ropeRoot, ...rooftopBeacons]);
  hqRoot.getChildMeshes(false).forEach((m) => {
    let isDyn = dynamicRoots.has(m);
    let p = m.parent;
    while (p && !isDyn) { if (dynamicRoots.has(p)) isDyn = true; p = p.parent; }
    if (!isDyn) m.freezeWorldMatrix();
  });
  [ground, plaza, plazaRing, avenue].forEach((m) => m.freezeWorldMatrix());

  return { skyMat, hqRoot, rooftopBeacons, rappelRopes: [ropeRoot], breachPack, OUTER_R, ROOF_Y };
}

// ── Realistic Modern Twin-Engine Helicopter (Airbus H145 — White / Obsidian / Alert Yellow!) ──
export function buildHelicopter(scene, mats, shadowGen = null) {
  const root = new B.TransformNode("realisticHeli", scene);
  const bodyMat = mats.heliBody;
  const stripeMat = mats.obsidian;
  const darkMat = mats.armor;
  const chromeMat = mats.chrome;

  const hull = B.MeshBuilder.CreateSphere("hHull", { diameterX: 2.45, diameterY: 2.05, diameterZ: 5.6, segments: 20 }, scene);
  hull.position.set(0, 1.55, 0.25); hull.material = bodyMat; hull.parent = root;
  const belly = B.MeshBuilder.CreateBox("hBelly", { width: 1.95, height: 0.45, depth: 3.8 }, scene);
  belly.position.set(0, 0.86, 0.25); belly.material = stripeMat; belly.parent = root;
  const livery = B.MeshBuilder.CreateBox("hLivery", { width: 2.42, height: 0.28, depth: 3.6 }, scene);
  livery.position.set(0, 1.38, 0.15); livery.material = mats.amberGlow; livery.parent = root;

  const canopy = B.MeshBuilder.CreateSphere("hCanopy", { diameterX: 2.18, diameterY: 1.35, diameterZ: 2.5, segments: 18 }, scene);
  canopy.position.set(0, 1.78, 1.85); canopy.material = darkMat; canopy.parent = root;
  const pillar = B.MeshBuilder.CreateBox("hPillar", { width: 0.08, height: 0.88, depth: 0.12 }, scene);
  pillar.position.set(0, 1.98, 2.95); pillar.rotation.x = -0.65; pillar.material = bodyMat; pillar.parent = root;

  [-1.18, 1.18].forEach((sx) => {
    const win = B.MeshBuilder.CreateBox("hSideWin", { width: 0.12, height: 0.72, depth: 1.55 }, scene);
    win.position.set(sx, 1.78, 0.15); win.material = darkMat; win.parent = root;
    const step = B.MeshBuilder.CreateBox("hStep", { width: 0.28, height: 0.06, depth: 2.1 }, scene);
    step.position.set(sx * 0.96, 0.76, 0.35); step.material = chromeMat; step.parent = root;
  });

  const flirBall = B.MeshBuilder.CreateSphere("hFlir", { diameter: 0.38, segments: 12 }, scene);
  flirBall.position.set(0, 0.74, 2.75); flirBall.material = darkMat; flirBall.parent = root;
  const cowl = B.MeshBuilder.CreateBox("hCowl", { width: 1.48, height: 0.68, depth: 2.95 }, scene);
  cowl.position.set(0, 2.66, -0.05); cowl.material = bodyMat; cowl.parent = root;
  [-0.46, 0.46].forEach((ex) => {
    const exh = B.MeshBuilder.CreateCylinder("hExhaust", { diameterTop: 0.26, diameterBottom: 0.30, height: 0.62, tessellation: 12 }, scene);
    exh.rotation.x = Math.PI / 2; exh.position.set(ex, 2.70, -1.68); exh.material = darkMat; exh.parent = root;
  });

  const boom = B.MeshBuilder.CreateCylinder("hBoom", { diameterTop: 0.38, diameterBottom: 0.88, height: 6.1, tessellation: 16 }, scene);
  boom.rotation.x = Math.PI / 2; boom.position.set(0, 1.98, -4.65); boom.material = bodyMat; boom.parent = root;
  const stab = B.MeshBuilder.CreateBox("hStab", { width: 2.9, height: 0.10, depth: 0.58 }, scene);
  stab.position.set(0, 2.02, -6.25); stab.material = bodyMat; stab.parent = root;
  const fin = B.MeshBuilder.CreateBox("hFin", { width: 0.22, height: 2.35, depth: 1.25 }, scene);
  fin.position.set(0, 2.65, -7.55); fin.rotation.x = -0.32; fin.material = bodyMat; fin.parent = root;
  const fenRing = B.MeshBuilder.CreateTorus("hFenRing", { diameter: 1.32, thickness: 0.16, tessellation: 24 }, scene);
  fenRing.rotation.z = Math.PI / 2; fenRing.position.set(0, 2.12, -7.52); fenRing.material = stripeMat; fenRing.parent = root;

  const tailRotor = new B.TransformNode("hTailRotor", scene);
  tailRotor.position.set(0, 2.12, -7.52); tailRotor.parent = root;
  for (let i = 0; i < 4; i++) {
    const tb = B.MeshBuilder.CreateBox(`htBld_${i}`, { width: 0.05, height: 1.12, depth: 0.14 }, scene);
    tb.rotation.x = (i * Math.PI) / 4; tb.material = darkMat; tb.parent = tailRotor;
  }

  [-1.28, 1.28].forEach((sx) => {
    const skid = B.MeshBuilder.CreateCylinder("hSkid", { diameter: 0.14, height: 5.6, tessellation: 12 }, scene);
    skid.rotation.x = Math.PI / 2; skid.position.set(sx, 0.10, 0.45); skid.material = darkMat; skid.parent = root;
    [-0.95, 1.55].forEach((sz) => {
      const strut = B.MeshBuilder.CreateCylinder("hStrut", { diameter: 0.10, height: 1.05, tessellation: 10 }, scene);
      strut.position.set(sx * 0.76, 0.56, sz); strut.rotation.z = sx > 0 ? 0.42 : -0.42; strut.material = darkMat; strut.parent = root;
    });
  });

  const mast = B.MeshBuilder.CreateCylinder("hMast", { diameter: 0.26, height: 0.76, tessellation: 12 }, scene);
  mast.position.set(0, 3.16, 0.2); mast.material = chromeMat; mast.parent = root;
  const mainRotor = new B.TransformNode("hMainRotor", scene);
  mainRotor.position.set(0, 3.60, 0.2); mainRotor.parent = root;
  for (let i = 0; i < 4; i++) {
    const blade = B.MeshBuilder.CreateBox(`hBld_${i}`, { width: 11.4, height: 0.045, depth: 0.34 }, scene);
    blade.rotation.y = (i * Math.PI) / 2; blade.material = darkMat; blade.parent = mainRotor;
  }
  const discMat = new B.StandardMaterial("hDiscMat", scene);
  discMat.diffuseColor = B.Color3.FromHexString("#334155"); discMat.alpha = 0.16; discMat.backFaceCulling = false;
  const disc = B.MeshBuilder.CreateDisc("hRotorDisc", { radius: 5.7, tessellation: 28 }, scene);
  disc.rotation.x = Math.PI / 2; disc.material = discMat; disc.parent = mainRotor;

  if (shadowGen) shadowGen.addShadowCaster(hull);
  return { root, beam: null, spin(dt, power = 1.0) { mainRotor.rotation.y += dt * 28.0 * power; tailRotor.rotation.x += dt * 44.0 * power; } };
}

export function buildExtractionSUV(scene, mats) {
  const root = new B.TransformNode("extractionSUV", scene);
  root.position.set(EXTRACTION_SUV_POS.x, EXTRACTION_SUV_POS.y, EXTRACTION_SUV_POS.z);

  const body = B.MeshBuilder.CreateBox("suvBody", { width: 2.35, height: 1.08, depth: 5.5 }, scene);
  body.position.set(0, 1.05, 0); body.material = mats.obsidian; body.parent = root;
  const stripe = B.MeshBuilder.CreateBox("suvStripe", { width: 2.39, height: 0.22, depth: 5.54 }, scene);
  stripe.position.set(0, 1.02, 0); stripe.material = mats.amberGlow; stripe.parent = root;
  const cab = B.MeshBuilder.CreateBox("suvCab", { width: 2.18, height: 0.92, depth: 3.65 }, scene);
  cab.position.set(0, 2.02, -0.35); cab.material = mats.obsidian; cab.parent = root;
  const win = B.MeshBuilder.CreateBox("suvWin", { width: 2.22, height: 0.62, depth: 3.35 }, scene);
  win.position.set(0, 2.05, -0.35); win.material = mats.armor; win.parent = root;

  const wheels = [];
  [[-1.18, -1.75], [1.18, -1.75], [-1.18, 1.75], [1.18, 1.75]].forEach(([wx, wz]) => {
    const tire = B.MeshBuilder.CreateCylinder("suvTire", { diameter: 0.88, height: 0.34, tessellation: 16 }, scene);
    tire.rotation.z = Math.PI / 2; tire.position.set(wx, 0.44, wz); tire.material = mats.rubber; tire.parent = root;
    const rim = B.MeshBuilder.CreateCylinder("suvRim", { diameter: 0.48, height: 0.36, tessellation: 12 }, scene);
    rim.rotation.z = Math.PI / 2; rim.position.set(wx, 0.44, wz); rim.material = mats.chrome; rim.parent = root;
    wheels.push(tire);
  });

  const marker = B.MeshBuilder.CreatePolyhedron("suvMarker", { type: 1, size: 0.55 }, scene);
  marker.position.set(0, 3.8, 0); marker.material = mats.greenGlow; marker.parent = root;

  return { root, marker, roll(dt, spd) { wheels.forEach((w) => { w.rotation.x -= dt * spd * 1.4; }); } };
}
