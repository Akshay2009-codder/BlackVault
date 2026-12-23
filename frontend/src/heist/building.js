// Circular Corporate Headquarters Exterior, Night City Skyline, Rooftop Helipad,
// Animated Infiltration Helicopter & Black Armored Extraction SUV (Babylon.js)

import { SHELL_R, OUTER_R, CORE_R, FLOOR_H, TOTAL_STORIES, ROOF_Y, EXTRACTION_SUV_POS } from "./constants.js";
import { createNightSkyMaterial } from "./materials.js";

const B = window.BABYLON;

export function buildCircularHQAndCity(scene, mats, shadowGen) {
  // 1. Atmospheric Night Sky Dome (stars, moon, drifting clouds)
  const skyMat = createNightSkyMaterial(scene);
  const skyDome = B.MeshBuilder.CreateSphere("nightSkyDome", { diameter: 520, segments: 24, sideOrientation: B.Mesh.BACKSIDE }, scene);
  skyDome.material = skyMat;
  skyDome.isPickable = false;

  // 2. Wet Night Plaza, Approach Road & City Ground
  const ground = B.MeshBuilder.CreateGround("cityGround", { width: 420, height: 420 }, scene);
  ground.position.y = -0.14;
  ground.material = mats.asphalt;
  ground.receiveShadows = true;

  // Elevated circular granite plaza apron around headquarters
  const plaza = B.MeshBuilder.CreateCylinder("hqPlaza", { diameter: 68, height: 0.22, tessellation: 48 }, scene);
  plaza.position.y = -0.09; plaza.material = mats.charcoal; plaza.receiveShadows = true;
  const plazaRing = B.MeshBuilder.CreateTorus("hqPlazaRing", { diameter: 68.4, thickness: 0.22, tessellation: 48 }, scene);
  plazaRing.position.y = 0.04; plazaRing.material = mats.amberGlow;

  // Front illuminated extraction avenue road heading South (-Z) into the city
  const avenue = B.MeshBuilder.CreateBox("exfilAve", { width: 16, height: 0.06, depth: 180 }, scene);
  avenue.position.set(0, -0.09, -110); avenue.material = mats.asphalt; avenue.receiveShadows = true;
  for (let z = -34; z >= -180; z -= 8) {
    const dash = B.MeshBuilder.CreateBox("aveDash", { width: 0.22, height: 0.02, depth: 3.4 }, scene);
    dash.position.set(0, -0.05, z); dash.material = mats.amberGlow;
  }

  // Flanking reflecting pools outside main entrance
  [-17.5, 17.5].forEach((px) => {
    const rim = B.MeshBuilder.CreateBox("poolRim", { width: 11.4, height: 0.28, depth: 6.4 }, scene);
    rim.position.set(px, 0.04, -30.5); rim.material = mats.obsidian;
    const w = B.MeshBuilder.CreateBox("poolW", { width: 10.6, height: 0.20, depth: 5.6 }, scene);
    w.position.set(px, 0.10, -30.5); w.material = mats.water;
  });

  // Perimeter security bollards & streetlamps along extraction road
  for (let z = -26; z >= -74; z -= 12) {
    [-9.4, 9.4].forEach((lx) => {
      const pole = B.MeshBuilder.CreateCylinder("stPole", { diameter: 0.18, height: 6.8, tessellation: 8 }, scene);
      pole.position.set(lx, 3.3, z); pole.material = mats.steel;
      const head = B.MeshBuilder.CreateBox("stHead", { width: 0.8, height: 0.14, depth: 0.36 }, scene);
      head.position.set(lx > 0 ? lx - 0.35 : lx + 0.35, 6.72, z); head.material = mats.whiteGlow;
    });
  }

  // 3. Distinctive CIRCULAR Corporate Headquarters Tower (5 stories + Rooftop Helipad)
  const hqRoot = new B.TransformNode("circularHQ", scene);

  // Structural circular concrete slab rings between every story
  for (let f = 0; f <= TOTAL_STORIES; f++) {
    const fy = f * FLOOR_H;
    const ringH = f === TOTAL_STORIES ? 1.45 : f === 0 ? 0.55 : 0.92;
    const spandrel = B.MeshBuilder.CreateCylinder(
      `hqRing_${f}`,
      { diameter: (SHELL_R + (f === TOTAL_STORIES ? 0.75 : 0.45)) * 2, height: ringH, tessellation: 48 },
      scene
    );
    spandrel.position.y = fy + (f === TOTAL_STORIES ? 0.65 : 0);
    spandrel.material = f === 0 ? mats.charcoal : f === TOTAL_STORIES ? mats.obsidian : mats.concrete;
    spandrel.receiveShadows = true;
    spandrel.parent = hqRoot;

    // Subtle illuminated metallic rim ring accent for night silhouette
    const rim = B.MeshBuilder.CreateTorus(
      `hqRim_${f}`,
      { diameter: (SHELL_R + (f === TOTAL_STORIES ? 0.82 : 0.52)) * 2, thickness: f === TOTAL_STORIES ? 0.16 : 0.08, tessellation: 48 },
      scene
    );
    rim.position.y = fy + (f === TOTAL_STORIES ? 1.32 : 0.46);
    rim.material = f === TOTAL_STORIES ? mats.amberGlow : f === 4 ? mats.redGlow : f === 3 ? mats.skyGlow : f === 2 ? mats.tealGlow : mats.gold;
    rim.parent = hqRoot;
  }

  // Vertical exterior architectural fins around the circular tower (24 dramatic ribs)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    // Leave wide front South main entrance bay clear on Ground Floor (around -PI/2)
    const fx = Math.cos(a) * (SHELL_R + 0.36);
    const fz = Math.sin(a) * (SHELL_R + 0.36);
    const isEntrance = fz < -SHELL_R + 2.4 && Math.abs(fx) < 6.4;
    const finH = isEntrance ? ROOF_Y - FLOOR_H : ROOF_Y + 0.8;
    const finY = isEntrance ? FLOOR_H + finH / 2 : finH / 2;
    const fin = B.MeshBuilder.CreateBox(`hqFin_${i}`, { width: 0.42, height: finH, depth: 0.95 }, scene);
    fin.position.set(fx, finY, fz);
    fin.rotation.y = -a + Math.PI / 2;
    fin.material = i % 3 === 0 ? mats.obsidian : mats.steel;
    fin.parent = hqRoot;
  }

  // Curved glass curtain wall wrapping stories 1–4 (translucent so illuminated rooms show through!)
  const curtain = B.MeshBuilder.CreateCylinder(
    "hqGlassCurtain",
    { diameter: SHELL_R * 2, height: ROOF_Y - FLOOR_H, tessellation: 48, openEnded: true },
    scene
  );
  curtain.position.y = FLOOR_H + (ROOF_Y - FLOOR_H) / 2;
  curtain.material = mats.extGlass;
  curtain.parent = hqRoot;

  // Ground floor curved glass wall with open South Entrance (theta gap facing -Z!)
  const gGlass = B.MeshBuilder.CreateCylinder(
    "hqGroundGlass",
    { diameter: SHELL_R * 2, height: FLOOR_H, tessellation: 48, openEnded: true, arc: 0.88 },
    scene
  );
  gGlass.position.y = FLOOR_H / 2;
  gGlass.rotation.y = Math.PI * 0.5 + 0.38; // places open doorway squarely at -Z south!
  gGlass.material = mats.extGlass;
  gGlass.parent = hqRoot;

  // Monumental Front Entrance Canopy at South (-Z)
  const canopy = B.MeshBuilder.CreateBox("entCanopy", { width: 15.5, height: 0.58, depth: 8.2 }, scene);
  canopy.position.set(0, 5.2, -SHELL_R - 3.6); canopy.material = mats.obsidian; canopy.parent = hqRoot;
  const canopyTrim = B.MeshBuilder.CreateBox("entTrim", { width: 15.7, height: 0.12, depth: 8.4 }, scene);
  canopyTrim.position.set(0, 5.5, -SHELL_R - 3.6); canopyTrim.material = mats.amberGlow; canopyTrim.parent = hqRoot;
  [-6.8, 6.8].forEach((cx) => {
    const col = B.MeshBuilder.CreateCylinder("entCol", { diameter: 0.58, height: 5.1, tessellation: 12 }, scene);
    col.position.set(cx, 2.55, -SHELL_R - 7.0); col.material = mats.steel; col.parent = hqRoot;
  });

  // 4. Rooftop Helipad, Radar Dome, Mechanical Penthouse & Perimeter Strobes
  const roofPad = B.MeshBuilder.CreateCylinder("roofHelipad", { diameter: 16.5, height: 0.18, tessellation: 36 }, scene);
  roofPad.position.set(0, ROOF_Y + 1.44, 0); roofPad.material = mats.helipadMat; roofPad.parent = hqRoot;

  // Illuminated rooftop helipad perimeter strobes (8 blinking beacons)
  const rooftopBeacons = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bcn = B.MeshBuilder.CreateSphere(`rBcn_${i}`, { diameter: 0.34 }, scene);
    bcn.position.set(Math.cos(a) * 8.6, ROOF_Y + 1.56, Math.sin(a) * 8.6);
    bcn.material = i % 2 === 0 ? mats.amberGlow : mats.greenGlow;
    bcn.parent = hqRoot;
    rooftopBeacons.push(bcn);
  }

  // Rooftop mechanical core dome & communication mast
  const commsTower = B.MeshBuilder.CreateCylinder("commsMast", { diameterTop: 0.14, diameterBottom: 0.42, height: 11.5, tessellation: 10 }, scene);
  commsTower.position.set(13.5, ROOF_Y + 7.1, 8.5); commsTower.material = mats.steel; commsTower.parent = hqRoot;
  const mastTip = B.MeshBuilder.CreateSphere("mastTip", { diameter: 0.52 }, scene);
  mastTip.position.set(13.5, ROOF_Y + 13.0, 8.5); mastTip.material = mats.redGlow; mastTip.parent = hqRoot;

  const hvacUnit = B.MeshBuilder.CreateBox("roofHvac", { width: 6.2, height: 2.2, depth: 5.0 }, scene);
  hvacUnit.position.set(-12.5, ROOF_Y + 2.4, 9.2); hvacUnit.material = mats.charcoal; hvacUnit.parent = hqRoot;

  // Integrated curved rooftop sign plate ("BLACKVAULT APEX HQ") facing South (-Z)
  const signTex = new B.DynamicTexture("roofSignTex", { width: 1024, height: 160 }, scene, true);
  const sctx = signTex.getContext();
  sctx.fillStyle = "#0B0F17"; sctx.fillRect(0, 0, 1024, 160);
  sctx.strokeStyle = "#F59E0B"; sctx.lineWidth = 6; sctx.strokeRect(6, 6, 1012, 148);
  sctx.fillStyle = "#F8FAFC"; sctx.font = "900 72px 'Archivo', sans-serif"; sctx.textAlign = "center";
  sctx.fillText("BLACKVAULT APEX HQ", 512, 104);
  signTex.update();
  const signMat = new B.StandardMaterial("roofSignMat", scene);
  signMat.diffuseTexture = signTex; signMat.emissiveTexture = signTex;
  signMat.emissiveColor = new B.Color3(0.95, 0.95, 0.95); signMat.backFaceCulling = false;
  const signPlane = B.MeshBuilder.CreatePlane("roofSign", { width: 18, height: 2.8 }, scene);
  signPlane.position.set(0, ROOF_Y + 3.2, -SHELL_R + 1.2);
  signPlane.material = signMat; signPlane.parent = hqRoot;

  // 5. Dense Illuminated Nighttime City Skyline Ring
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    // Keep south extraction avenue corridor wide open!
    if (Math.sin(a) < -0.78 && Math.abs(Math.cos(a)) < 0.30) continue;
    const dist = 66 + (i % 5) * 18;
    const bw = 11 + (i % 4) * 4.5;
    const bd = 11 + ((i + 1) % 3) * 5;
    const bh = 22 + ((i * 7) % 6) * 12;
    const bldg = B.MeshBuilder.CreateBox(`cityBldg_${i}`, { width: bw, height: bh, depth: bd }, scene);
    bldg.position.set(Math.cos(a) * dist, bh / 2 - 0.2, Math.sin(a) * dist);
    bldg.material = i % 2 === 0 ? mats.cityWin : mats.obsidian;
    if (i % 3 === 0) {
      const cap = B.MeshBuilder.CreateBox(`cityCap_${i}`, { width: bw * 0.65, height: 0.45, depth: bd * 0.65 }, scene);
      cap.position.set(bldg.position.x, bh + 0.1, bldg.position.z);
      cap.material = i % 6 === 0 ? mats.redGlow : mats.skyGlow;
    }
  }

  // Stylized plaza trees flanking the approach
  [[-16, -24], [16, -24], [-28, -22], [28, -22], [-32, -8], [32, -8]].forEach(([tx, tz], i) => {
    const trunk = B.MeshBuilder.CreateCylinder(`plTr_${i}`, { diameter: 0.34, height: 3.4, tessellation: 7 }, scene);
    trunk.position.set(tx, 1.6, tz); trunk.material = mats.walnut;
    const crown = B.MeshBuilder.CreatePolyhedron(`plCr_${i}`, { type: 2, size: 1.9 }, scene);
    crown.position.set(tx, 4.4, tz); crown.material = i % 2 === 0 ? mats.leafDark : mats.leafLight;
  });

  // 6. Central solid service core visible across every story
  const core = B.MeshBuilder.CreateCylinder("hqCoreSolid", { diameter: (CORE_R - 0.25) * 2, height: ROOF_Y + 0.6, tessellation: 32 }, scene);
  core.position.y = (ROOF_Y + 0.6) / 2; core.material = mats.obsidian; core.parent = hqRoot;

  return { skyMat, hqRoot, rooftopBeacons, OUTER_R, ROOF_Y };
}

// ── Realistic Tactical Stealth Helicopter ───────────────────────────────────
export function buildHelicopter(scene, mats, shadowGen = null) {
  const root = new B.TransformNode("infilHeli", scene);
  const darkMat = mats.obsidian;
  const trimMat = mats.steel;

  // Sculpted fuselage cabin + sloped nose + engine cowling
  const cabin = B.MeshBuilder.CreateBox("hCabin", { width: 2.35, height: 1.85, depth: 4.8 }, scene);
  cabin.position.set(0, 1.45, 0.2); cabin.material = darkMat; cabin.parent = root;
  const nose = B.MeshBuilder.CreateSphere("hNose", { diameterX: 2.25, diameterY: 1.55, diameterZ: 2.6, segments: 12 }, scene);
  nose.position.set(0, 1.25, 2.75); nose.material = darkMat; nose.parent = root;
  const windshield = B.MeshBuilder.CreateSphere("hGlass", { diameterX: 2.08, diameterY: 1.1, diameterZ: 1.9, segments: 12 }, scene);
  windshield.position.set(0, 1.68, 2.35); windshield.material = mats.extGlass; windshield.parent = root;
  const engine = B.MeshBuilder.CreateBox("hEng", { width: 1.55, height: 0.72, depth: 3.2 }, scene);
  engine.position.set(0, 2.55, 0.0); engine.material = trimMat; engine.parent = root;

  // Tail boom + horizontal stabilizer + vertical fin
  const boom = B.MeshBuilder.CreateCylinder("hBoom", { diameterTop: 0.42, diameterBottom: 0.88, height: 5.8, tessellation: 10 }, scene);
  boom.rotation.x = Math.PI / 2; boom.position.set(0, 1.85, -4.6); boom.material = darkMat; boom.parent = root;
  const fin = B.MeshBuilder.CreateBox("hFin", { width: 0.16, height: 2.2, depth: 1.1 }, scene);
  fin.position.set(0, 2.55, -7.2); fin.rotation.x = -0.25; fin.material = trimMat; fin.parent = root;
  const stab = B.MeshBuilder.CreateBox("hStab", { width: 2.6, height: 0.12, depth: 0.56 }, scene);
  stab.position.set(0, 1.88, -6.3); stab.material = trimMat; stab.parent = root;

  // Landing skids + struts
  [-1.25, 1.25].forEach((sx) => {
    const skid = B.MeshBuilder.CreateCylinder("hSkid", { diameter: 0.14, height: 5.6, tessellation: 8 }, scene);
    skid.rotation.x = Math.PI / 2; skid.position.set(sx, 0.12, 0.4); skid.material = trimMat; skid.parent = root;
    [-1.0, 1.6].forEach((sz) => {
      const strut = B.MeshBuilder.CreateCylinder("hStrut", { diameter: 0.1, height: 1.0, tessellation: 8 }, scene);
      strut.position.set(sx * 0.78, 0.58, sz); strut.rotation.z = sx > 0 ? 0.35 : -0.35;
      strut.material = trimMat; strut.parent = root;
    });
  });

  // 4-Blade Main Rotor + Blur Disc
  const mainMast = B.MeshBuilder.CreateCylinder("hMast", { diameter: 0.28, height: 0.8, tessellation: 10 }, scene);
  mainMast.position.set(0, 3.05, 0.2); mainMast.material = mats.chrome; mainMast.parent = root;
  const mainRotor = new B.TransformNode("hMainRotor", scene);
  mainRotor.position.set(0, 3.45, 0.2); mainRotor.parent = root;
  for (let i = 0; i < 4; i++) {
    const blade = B.MeshBuilder.CreateBox(`hBld_${i}`, { width: 10.6, height: 0.04, depth: 0.34 }, scene);
    blade.rotation.y = (i * Math.PI) / 2; blade.material = mats.charcoal; blade.parent = mainRotor;
  }
  const discMat = new B.StandardMaterial("hDiscMat", scene);
  discMat.diffuseColor = B.Color3.FromHexString("#0F172A"); discMat.alpha = 0.22; discMat.backFaceCulling = false;
  const disc = B.MeshBuilder.CreateDisc("hRotorDisc", { radius: 5.3, tessellation: 24 }, scene);
  disc.rotation.x = Math.PI / 2; disc.material = discMat; disc.parent = mainRotor;

  // Spinning Tail Rotor
  const tailRotor = new B.TransformNode("hTailRotor", scene);
  tailRotor.position.set(0.24, 2.7, -7.25); tailRotor.parent = root;
  const tBlade = B.MeshBuilder.CreateBox("htBld", { width: 0.06, height: 1.9, depth: 0.18 }, scene);
  tBlade.material = mats.charcoal; tBlade.parent = tailRotor;

  // Nav LEDs & Downward Searchlight Cone
  const navL = B.MeshBuilder.CreateSphere("hNavL", { diameter: 0.18 }, scene);
  navL.position.set(-1.3, 1.3, 0.2); navL.material = mats.redGlow; navL.parent = root;
  const navR = B.MeshBuilder.CreateSphere("hNavR", { diameter: 0.18 }, scene);
  navR.position.set(1.3, 1.3, 0.2); navR.material = mats.greenGlow; navR.parent = root;

  const beamMat = new B.StandardMaterial("hBeamMat", scene);
  beamMat.diffuseColor = B.Color3.FromHexString("#E0F2FE");
  beamMat.emissiveColor = B.Color3.FromHexString("#BAE6FD");
  beamMat.alpha = 0.14; beamMat.disableLighting = true; beamMat.backFaceCulling = false;
  const beam = B.MeshBuilder.CreateCylinder("hSearchBeam", { diameterTop: 0.35, diameterBottom: 5.5, height: 18, tessellation: 18, openEnded: true }, scene);
  beam.rotation.x = -0.35; beam.position.set(0, -7.2, 6.2); beam.material = beamMat; beam.parent = root;

  if (shadowGen) shadowGen.addShadowCaster(cabin);

  return {
    root,
    beam,
    spin(dt, power = 1.0) {
      mainRotor.rotation.y += dt * 26.0 * power;
      tailRotor.rotation.x += dt * 42.0 * power;
    },
  };
}

// ── Black Armored Extraction SUV (Parked on South Plaza for Final Escape!) ──
export function buildExtractionSUV(scene, mats) {
  const root = new B.TransformNode("extractionSUV", scene);
  root.position.set(EXTRACTION_SUV_POS.x, EXTRACTION_SUV_POS.y, EXTRACTION_SUV_POS.z);

  const body = B.MeshBuilder.CreateBox("suvBody", { width: 2.35, height: 1.08, depth: 5.5 }, scene);
  body.position.set(0, 1.05, 0); body.material = mats.obsidian; body.parent = root;
  const cab = B.MeshBuilder.CreateBox("suvCab", { width: 2.18, height: 0.92, depth: 3.65 }, scene);
  cab.position.set(0, 2.02, -0.35); cab.material = mats.obsidian; cab.parent = root;
  const win = B.MeshBuilder.CreateBox("suvWin", { width: 2.22, height: 0.62, depth: 3.35 }, scene);
  win.position.set(0, 2.05, -0.35); win.material = mats.extGlass; win.parent = root;

  // Blazing Headlights facing South (-Z escape boulevard) + Red Taillights
  [-0.78, 0.78].forEach((hx) => {
    const hl = B.MeshBuilder.CreateBox("suvHL", { width: 0.44, height: 0.18, depth: 0.08 }, scene);
    hl.position.set(hx, 1.12, -2.76); hl.material = mats.whiteGlow; hl.parent = root;
    const tl = B.MeshBuilder.CreateBox("suvTL", { width: 0.48, height: 0.16, depth: 0.08 }, scene);
    tl.position.set(hx, 1.15, 2.76); tl.material = mats.redGlow; tl.parent = root;
  });

  // Glowing headlight beam cones illuminating the extraction road
  const hlConeMat = new B.StandardMaterial("suvBeam", scene);
  hlConeMat.diffuseColor = B.Color3.FromHexString("#FFFBEB");
  hlConeMat.emissiveColor = B.Color3.FromHexString("#FEF3C7");
  hlConeMat.alpha = 0.14; hlConeMat.disableLighting = true; hlConeMat.backFaceCulling = false;
  [-0.78, 0.78].forEach((hx) => {
    const cone = B.MeshBuilder.CreateCylinder("suvBeamC", { diameterTop: 0.25, diameterBottom: 3.8, height: 11, tessellation: 14, openEnded: true }, scene);
    cone.rotation.x = Math.PI / 2; cone.position.set(hx, 0.9, -8.3); cone.material = hlConeMat; cone.parent = root;
  });

  // 4 Heavy-Duty Wheels
  const wheels = [];
  [[-1.18, -1.75], [1.18, -1.75], [-1.18, 1.75], [1.18, 1.75]].forEach(([wx, wz]) => {
    const tire = B.MeshBuilder.CreateCylinder("suvTire", { diameter: 0.88, height: 0.34, tessellation: 16 }, scene);
    tire.rotation.z = Math.PI / 2; tire.position.set(wx, 0.44, wz); tire.material = mats.rubber; tire.parent = root;
    const rim = B.MeshBuilder.CreateCylinder("suvRim", { diameter: 0.50, height: 0.36, tessellation: 10 }, scene);
    rim.rotation.z = Math.PI / 2; rim.position.set(wx, 0.44, wz); rim.material = mats.chrome; rim.parent = root;
    wheels.push(tire);
  });

  // Rooftop pulsing green extraction beacon above waiting SUV
  const marker = B.MeshBuilder.CreatePolyhedron("suvMarker", { type: 1, size: 0.42 }, scene);
  marker.position.set(0, 3.6, 0); marker.material = mats.greenGlow; marker.parent = root;

  return {
    root,
    wheels,
    marker,
    roll(dt, speed) {
      wheels.forEach((w) => { w.rotation.x += dt * speed * 2.2; });
    },
  };
}
