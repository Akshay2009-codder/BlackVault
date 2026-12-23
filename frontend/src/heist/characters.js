// Among Us-Inspired 3D Crewmate & Security Bodyguard Rig Factory (Babylon.js)
// Rounded bean capsule body, oxygen backpack, short stubby animated legs,
// large reflective curved glass visor, zero complicated facial features,
// distinct squad outfits/accessories & clearly distinguishable Security Guards.

const B = window.BABYLON;

function makeSuitMat(scene, name, hex, rough = 0.28, metal = 0.14, emHex = null, ePow = 0) {
  const m = new B.PBRMaterial(name, scene);
  m.albedoColor = B.Color3.FromHexString(hex);
  m.roughness = rough;
  m.metallic = metal;
  if (m.clearCoat) {
    m.clearCoat.isEnabled = true;
    m.clearCoat.intensity = 0.52;
    m.clearCoat.roughness = 0.22;
  }
  if (emHex) m.emissiveColor = B.Color3.FromHexString(emHex).scale(ePow);
  return m;
}

export function buildHumanCharacter(scene, config, shadowGen = null) {
  const {
    name = "crew",
    coatHex = "#E08E1B",
    trimHex = "#F59E0B",
    gear = "none",       // visor | glasses | headset | cap
    isGuard = false,
  } = config;

  const root = new B.TransformNode(name, scene);
  const bodyPivot = new B.TransformNode(`${name}_bodyP`, scene);
  bodyPivot.position.y = 0.42;
  bodyPivot.parent = root;

  const suitMat = makeSuitMat(scene, `${name}_suit`, isGuard ? "#1F2937" : coatHex, isGuard ? 0.36 : 0.26, isGuard ? 0.24 : 0.12);
  const darkMat = makeSuitMat(scene, `${name}_dark`, "#11161F", 0.46, 0.28);
  const trimMat = makeSuitMat(scene, `${name}_trim`, trimHex, 0.26, 0.45, trimHex, isGuard ? 0.35 : 0.22);
  const goldMat = makeSuitMat(scene, `${name}_gold`, "#FBBF24", 0.22, 0.85, "#F59E0B", 0.25);

  // Iconic large reflective curved glass visor (cool cyan glass for team, crimson tint for guards)
  const visorMat = new B.PBRMaterial(`${name}_visorGlass`, scene);
  visorMat.albedoColor = B.Color3.FromHexString(isGuard ? "#991B1B" : "#7FD8FF");
  visorMat.emissiveColor = B.Color3.FromHexString(isGuard ? "#EF4444" : "#38BDF8").scale(isGuard ? 0.38 : 0.22);
  visorMat.roughness = 0.06;
  visorMat.metallic = 0.88;
  if (visorMat.clearCoat) {
    visorMat.clearCoat.isEnabled = true;
    visorMat.clearCoat.intensity = 1.0;
    visorMat.clearCoat.roughness = 0.04;
  }
  const shineMat = new B.StandardMaterial(`${name}_vShine`, scene);
  shineMat.diffuseColor = B.Color3.FromHexString("#FFFFFF");
  shineMat.emissiveColor = B.Color3.FromHexString(isGuard ? "#FECACA" : "#E0F2FE");
  shineMat.alpha = 0.72;
  shineMat.disableLighting = true;

  const cast = (mesh) => {
    mesh.isPickable = false;
    if (shadowGen) shadowGen.addShadowCaster(mesh);
    return mesh;
  };

  // ── Rounded Capsule Bean Body (smooth dome top + torso + rounded base) ──
  const torsoCyl = cast(B.MeshBuilder.CreateCylinder(`${name}_torso`, { diameter: 0.78, height: 0.62, tessellation: 22 }, scene));
  torsoCyl.scaling.set(1.0, 1.0, 0.88);
  torsoCyl.position.y = 0.42;
  torsoCyl.material = suitMat;
  torsoCyl.parent = bodyPivot;

  const headDome = cast(B.MeshBuilder.CreateSphere(`${name}_dome`, { diameter: 0.78, segments: 20 }, scene));
  headDome.scaling.set(1.0, 0.94, 0.88);
  headDome.position.y = 0.73;
  headDome.material = suitMat;
  headDome.parent = bodyPivot;

  const baseCap = cast(B.MeshBuilder.CreateSphere(`${name}_base`, { diameter: 0.78, segments: 18 }, scene));
  baseCap.scaling.set(1.0, 0.56, 0.88);
  baseCap.position.y = 0.12;
  baseCap.material = suitMat;
  baseCap.parent = bodyPivot;

  // ── Iconic Large Reflective Glass Visor on Front (+Z) ──
  const visorFrame = B.MeshBuilder.CreateSphere(`${name}_vf`, { diameterX: 0.58, diameterY: 0.34, diameterZ: 0.28, segments: 18 }, scene);
  visorFrame.position.set(0, 0.70, 0.28);
  visorFrame.material = darkMat;
  visorFrame.parent = bodyPivot;

  const visor = B.MeshBuilder.CreateSphere(`${name}_visor`, { diameterX: 0.53, diameterY: 0.29, diameterZ: 0.26, segments: 18 }, scene);
  visor.position.set(0, 0.70, 0.305);
  visor.material = visorMat;
  visor.parent = bodyPivot;

  // Crisp glossy specular streak across upper visor
  const glint = B.MeshBuilder.CreateSphere(`${name}_glint`, { diameterX: 0.24, diameterY: 0.065, diameterZ: 0.04, segments: 10 }, scene);
  glint.position.set(-0.08, 0.77, 0.425);
  glint.rotation.z = 0.22;
  glint.material = shineMat;
  glint.parent = bodyPivot;

  // ── Rounded Oxygen Backpack on Back (-Z) ──
  const packBody = cast(B.MeshBuilder.CreateBox(`${name}_pack`, { width: 0.44, height: 0.56, depth: 0.24 }, scene));
  packBody.position.set(0, 0.48, -0.36);
  packBody.material = suitMat;
  packBody.parent = bodyPivot;
  const packTop = B.MeshBuilder.CreateSphere(`${name}_packTop`, { diameterX: 0.44, diameterY: 0.22, diameterZ: 0.24, segments: 12 }, scene);
  packTop.position.set(0, 0.76, -0.36);
  packTop.material = suitMat;
  packTop.parent = bodyPivot;
  const packBot = B.MeshBuilder.CreateSphere(`${name}_packBot`, { diameterX: 0.44, diameterY: 0.20, diameterZ: 0.24, segments: 12 }, scene);
  packBot.position.set(0, 0.20, -0.36);
  packBot.material = suitMat;
  packBot.parent = bodyPivot;
  const packLed = B.MeshBuilder.CreateBox(`${name}_packLed`, { width: 0.22, height: 0.045, depth: 0.03 }, scene);
  packLed.position.set(0, 0.62, -0.485);
  packLed.material = trimMat;
  packLed.parent = bodyPivot;

  // ── Recognizable Individual Outfits / Accessories ──
  if (isGuard) {
    // Security tactical vest + belt + badge + peaked guard cap + antenna + flashlight
    const vest = B.MeshBuilder.CreateCylinder(`${name}_vest`, { diameter: 0.82, height: 0.34, tessellation: 20 }, scene);
    vest.scaling.set(1.0, 1.0, 0.90);
    vest.position.y = 0.34;
    vest.material = darkMat;
    vest.parent = bodyPivot;
    const belt = B.MeshBuilder.CreateTorus(`${name}_belt`, { diameter: 0.78, thickness: 0.065, tessellation: 22 }, scene);
    belt.scaling.set(1.0, 1.0, 0.90);
    belt.position.y = 0.22;
    belt.material = goldMat;
    belt.parent = bodyPivot;
    const badge = B.MeshBuilder.CreateBox(`${name}_badge`, { width: 0.14, height: 0.14, depth: 0.04 }, scene);
    badge.position.set(0.18, 0.40, 0.36);
    badge.material = goldMat;
    badge.parent = bodyPivot;

    const capCrown = B.MeshBuilder.CreateCylinder(`${name}_cap`, { diameterTop: 0.68, diameterBottom: 0.60, height: 0.16, tessellation: 18 }, scene);
    capCrown.position.set(0, 1.10, -0.02);
    capCrown.material = darkMat;
    capCrown.parent = bodyPivot;
    const capBrim = B.MeshBuilder.CreateBox(`${name}_brim`, { width: 0.44, height: 0.04, depth: 0.28 }, scene);
    capBrim.position.set(0, 1.02, 0.26);
    capBrim.rotation.x = 0.14;
    capBrim.material = darkMat;
    capBrim.parent = bodyPivot;
    const capStar = B.MeshBuilder.CreateBox(`${name}_cstar`, { width: 0.10, height: 0.09, depth: 0.03 }, scene);
    capStar.position.set(0, 1.12, 0.31);
    capStar.material = goldMat;
    capStar.parent = bodyPivot;

    const ant = B.MeshBuilder.CreateCylinder(`${name}_ant`, { diameter: 0.028, height: 0.34, tessellation: 6 }, scene);
    ant.position.set(-0.18, 0.98, -0.36);
    ant.material = darkMat;
    ant.parent = bodyPivot;
    const antTip = B.MeshBuilder.CreateSphere(`${name}_antTip`, { diameter: 0.07 }, scene);
    antTip.position.set(-0.18, 1.15, -0.36);
    antTip.material = trimMat;
    antTip.parent = bodyPivot;

    // Compact glowing side flashlight mounted on vest strap
    const torch = B.MeshBuilder.CreateCylinder(`${name}_torch`, { diameter: 0.09, height: 0.24, tessellation: 10 }, scene);
    torch.rotation.x = Math.PI / 2;
    torch.position.set(0.41, 0.46, 0.20);
    torch.material = darkMat;
    torch.parent = bodyPivot;
    const lens = B.MeshBuilder.CreateDisc(`${name}_tlens`, { radius: 0.042, tessellation: 10 }, scene);
    lens.position.set(0, 0.122, 0);
    lens.rotation.x = -Math.PI / 2;
    lens.material = shineMat;
    lens.parent = torch;
  } else if (gear === "visor") {
    // Aria Chen (SPECTRE-1): Sleek tactical headband + chest utility pouch + collar scarf
    const band = B.MeshBuilder.CreateTorus(`${name}_hband`, { diameter: 0.72, thickness: 0.06, tessellation: 22 }, scene);
    band.scaling.set(1.0, 1.0, 0.88);
    band.position.y = 0.92;
    band.material = darkMat;
    band.parent = bodyPivot;
    const crest = B.MeshBuilder.CreateBox(`${name}_crest`, { width: 0.26, height: 0.055, depth: 0.06 }, scene);
    crest.position.set(0, 0.92, 0.32);
    crest.material = trimMat;
    crest.parent = bodyPivot;
    const pouch = B.MeshBuilder.CreateBox(`${name}_pouch`, { width: 0.28, height: 0.12, depth: 0.10 }, scene);
    pouch.position.set(0, 0.32, 0.35);
    pouch.material = darkMat;
    pouch.parent = bodyPivot;
  } else if (gear === "glasses") {
    // Marcus Cole (CIPHER): Cyber telemetry antenna + glowing scanner dish on backpack + chest tie
    const ant = B.MeshBuilder.CreateCylinder(`${name}_mant`, { diameter: 0.032, height: 0.36, tessellation: 8 }, scene);
    ant.position.set(0.14, 1.18, -0.08);
    ant.material = darkMat;
    ant.parent = bodyPivot;
    const orb = B.MeshBuilder.CreateSphere(`${name}_morb`, { diameter: 0.10 }, scene);
    orb.position.set(0.14, 1.36, -0.08);
    orb.material = trimMat;
    orb.parent = bodyPivot;
    const tie = B.MeshBuilder.CreateBox(`${name}_tie`, { width: 0.10, height: 0.24, depth: 0.05 }, scene);
    tie.position.set(0, 0.38, 0.34);
    tie.material = darkMat;
    tie.parent = bodyPivot;
  } else if (gear === "headset") {
    // Elena Vance (WARD): Tactical comms headset arch + glowing ear cups + mic boom
    const arch = B.MeshBuilder.CreateTorus(`${name}_hsArch`, { diameter: 0.80, thickness: 0.05, tessellation: 20, arc: 0.5 }, scene);
    arch.position.set(0, 0.72, 0.0);
    arch.rotation.x = Math.PI / 2;
    arch.material = darkMat;
    arch.parent = bodyPivot;
    [-0.41, 0.41].forEach((sx) => {
      const cup = B.MeshBuilder.CreateCylinder(`${name}_cup`, { diameter: 0.20, height: 0.09, tessellation: 12 }, scene);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sx, 0.72, 0.0);
      cup.material = trimMat;
      cup.parent = bodyPivot;
    });
    const mic = B.MeshBuilder.CreateBox(`${name}_mic`, { width: 0.04, height: 0.04, depth: 0.26 }, scene);
    mic.position.set(0.35, 0.62, 0.18);
    mic.material = darkMat;
    mic.parent = bodyPivot;
  } else if (gear === "cap") {
    // Devon Brooks (EXFIL-4): Driver baseball cap + utility strap
    const capTop = B.MeshBuilder.CreateSphere(`${name}_dcap`, { diameterX: 0.66, diameterY: 0.32, diameterZ: 0.62, segments: 14 }, scene);
    capTop.position.set(0, 1.08, -0.02);
    capTop.material = darkMat;
    capTop.parent = bodyPivot;
    const brim = B.MeshBuilder.CreateBox(`${name}_dbrim`, { width: 0.42, height: 0.045, depth: 0.30 }, scene);
    brim.position.set(0, 1.00, 0.26);
    brim.rotation.x = 0.12;
    brim.material = trimMat;
    brim.parent = bodyPivot;
    const strap = B.MeshBuilder.CreateBox(`${name}_strap`, { width: 0.09, height: 0.48, depth: 0.68 }, scene);
    strap.position.set(0, 0.34, 0.0);
    strap.rotation.z = 0.62;
    strap.material = darkMat;
    strap.parent = bodyPivot;
  }

  // ── Short Stubby Rounded Legs ──
  const makeLeg = (side) => {
    const hip = new B.TransformNode(`${name}_legP_${side}`, scene);
    hip.position.set(side * 0.20, 0.36, 0);
    hip.parent = root;
    const leg = cast(B.MeshBuilder.CreateCylinder(`${name}_leg_${side}`, { diameter: 0.26, height: 0.32, tessellation: 14 }, scene));
    leg.position.y = -0.18;
    leg.material = suitMat;
    leg.parent = hip;
    const foot = B.MeshBuilder.CreateSphere(`${name}_ft_${side}`, { diameterX: 0.26, diameterY: 0.18, diameterZ: 0.30, segments: 12 }, scene);
    foot.position.set(0, -0.31, 0.03);
    foot.material = isGuard ? darkMat : suitMat;
    foot.parent = hip;
    return { hip };
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // Smooth procedural Among Us waddle/run/jump/interact/confrontation animation controller
  const anim = { phase: Math.random() * 6.28, speed: 0, crouch: 0 };

  function animate(dt, mode = "idle", moveSpeed = 0) {
    anim.speed += (moveSpeed - anim.speed) * Math.min(1, dt * 11);
    const targetCrouch = mode === "crouch" ? 1 : 0;
    anim.crouch += (targetCrouch - anim.crouch) * Math.min(1, dt * 12);

    const isMoving = anim.speed > 0.25 && !["idle", "interact", "scan", "fight_guard", "fight_player"].includes(mode);
    const rate = mode === "run" || mode === "chase" ? 16.5 : mode === "crouch" ? 7.5 : 11.2;
    anim.phase += dt * (isMoving ? rate : 3.2);
    const s = Math.sin(anim.phase);
    const c = Math.cos(anim.phase);

    // Reset dynamic rotations smoothly
    bodyPivot.rotation.z *= Math.max(0, 1 - dt * 10);
    bodyPivot.rotation.x *= Math.max(0, 1 - dt * 10);
    bodyPivot.scaling.set(1, 1 - anim.crouch * 0.20, 1);

    if (mode === "jump") {
      bodyPivot.position.y = 0.46;
      bodyPivot.scaling.set(0.92, 1.12, 0.94);
      legL.hip.rotation.x = 0.48;
      legR.hip.rotation.x = -0.36;
      bodyPivot.rotation.x = 0.10;
    } else if (mode === "interact") {
      // Rhythmic terminal data-extraction scan nod
      bodyPivot.position.y = 0.42 + Math.abs(Math.sin(anim.phase * 2.8)) * 0.05;
      bodyPivot.rotation.x = 0.18 + Math.sin(anim.phase * 3.5) * 0.08;
      legL.hip.rotation.x = 0;
      legR.hip.rotation.x = 0;
      visorMat.emissiveColor = B.Color3.FromHexString("#FDE68A").scale(0.65 + 0.35 * Math.sin(anim.phase * 6));
    } else if (mode === "fight_guard") {
      // Non-graphic energetic cartoon confrontation lunge!
      const lunge = Math.sin(anim.phase * 6.5);
      bodyPivot.position.y = 0.44 + Math.abs(lunge) * 0.16;
      bodyPivot.rotation.x = 0.22 + lunge * 0.18;
      bodyPivot.rotation.z = Math.cos(anim.phase * 5.0) * 0.24;
      legL.hip.rotation.x = lunge * 0.6;
      legR.hip.rotation.x = -lunge * 0.6;
    } else if (mode === "fight_player") {
      // Non-graphic playful bounce-back / scuffle tumble!
      const wobble = Math.sin(anim.phase * 7.2);
      bodyPivot.position.y = 0.40 + Math.abs(wobble) * 0.14;
      bodyPivot.rotation.x = -0.18 + wobble * 0.22;
      bodyPivot.rotation.z = Math.sin(anim.phase * 6.2) * 0.30;
      legL.hip.rotation.x = -wobble * 0.65;
      legR.hip.rotation.x = wobble * 0.65;
    } else if (mode === "scan") {
      bodyPivot.position.y = 0.42 + Math.sin(anim.phase) * 0.025;
      bodyPivot.rotation.y = Math.sin(anim.phase * 0.9) * 0.38;
      legL.hip.rotation.x = 0;
      legR.hip.rotation.x = 0;
    } else if (isMoving) {
      const amp = mode === "run" || mode === "chase" ? 0.78 : mode === "crouch" ? 0.36 : 0.56;
      legL.hip.rotation.x = s * amp;
      legR.hip.rotation.x = -s * amp;
      bodyPivot.position.y = 0.42 - anim.crouch * 0.10 + Math.abs(s) * (mode === "run" || mode === "chase" ? 0.095 : 0.055);
      bodyPivot.rotation.z = c * (mode === "run" || mode === "chase" ? 0.11 : 0.075);
      bodyPivot.rotation.x = mode === "run" || mode === "chase" ? 0.20 : 0.06 + anim.crouch * 0.12;
      bodyPivot.rotation.y *= Math.max(0, 1 - dt * 10);
      visorMat.emissiveColor = B.Color3.FromHexString(isGuard ? "#EF4444" : "#38BDF8").scale(isGuard ? 0.38 : 0.22);
    } else {
      legL.hip.rotation.x *= Math.max(0, 1 - dt * 10);
      legR.hip.rotation.x *= Math.max(0, 1 - dt * 10);
      bodyPivot.position.y = 0.42 - anim.crouch * 0.10 + Math.sin(anim.phase) * 0.022;
      bodyPivot.rotation.y *= Math.max(0, 1 - dt * 10);
      visorMat.emissiveColor = B.Color3.FromHexString(isGuard ? "#EF4444" : "#38BDF8").scale(isGuard ? 0.38 : 0.22);
    }
  }

  return { root, hips: bodyPivot, torsoPivot: bodyPivot, headPivot: bodyPivot, animate };
}

// Create visible translucent volumetric vision cone on floor plane for patrolling guards
export function createGuardVisionCone(scene, parent, range = 12, fovDeg = 58) {
  const halfRad = (fovDeg * Math.PI) / 360;
  const segs = 16;
  const positions = [0, 0.05, 0];
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const a = -halfRad + (i / segs) * (halfRad * 2);
    positions.push(Math.sin(a) * range, 0.05, Math.cos(a) * range);
    if (i > 0) indices.push(0, i + 1, i);
  }
  const mesh = new B.Mesh("guardCone", scene);
  const vd = new B.VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = new Array(positions.length).fill(0).map((_, idx) => (idx % 3 === 1 ? 1 : 0));
  vd.applyToMesh(mesh);

  const mat = new B.StandardMaterial("guardConeMat_" + Math.random(), scene);
  mat.diffuseColor = B.Color3.FromHexString("#FDE68A");
  mat.emissiveColor = B.Color3.FromHexString("#F59E0B");
  mat.alpha = 0.21;
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.parent = parent;
  return { mesh, mat };
}
