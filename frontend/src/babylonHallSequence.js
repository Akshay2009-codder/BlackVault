// BlackVault — 1F Grand Atrium Hall Sequential Breach Interaction
// Implements physically believable, strictly sequential interactions:
//   Phase 1: Enter the 1F Grand Atrium Hall & approach the overhead steel gantry hatch
//   Phase 2: Remove the bolted metal Roof Jali (4 brass bolts unscrew -> jali hinges, swings, slides down & rests beside pillar — NEVER disappears!)
//   Phase 3: Install the braided Rope ("rassi") to the forged overhead steel anchor hook (unspools segment-by-segment + real harmonic pendulum sway!)
//   Phase 4: Climb / Descend the installed rope smoothly hand-over-hand to inspect the loft & claim the Breach Key (+200 XP)

import { playMetalJaliSFX, playRopeInstallSFX, playRopeClimbSFX, playDoorSlideSFX } from "./ambient.js";

const B = window.BABYLON;

const BAY_X = 0.0;
const BAY_Z = 11.4;
const GANTRY_Y = 3.85;
const HATCH_SIZE = 2.24;
const ROPE_SEGMENTS = 14;
const ROPE_TOP_Y = GANTRY_Y + 0.34;
const ROPE_BOT_Y = 0.28;
const ROPE_TOTAL_LEN = ROPE_TOP_Y - ROPE_BOT_Y;

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function makeBrushedMetalTex(scene) {
  const tex = new B.DynamicTexture("jaliMetalTex", { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#2A323D";
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const shade = 38 + Math.round(Math.sin(y * 0.21) * 5 + (Math.random() - 0.5) * 6);
    ctx.fillStyle = `rgb(${shade},${shade + 6},${shade + 13})`;
    ctx.fillRect(0, y, 512, 2);
  }
  tex.update();
  return tex;
}

function makeBraidedRopeTex(scene) {
  const tex = new B.DynamicTexture("rassiRopeTex", { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#B48342";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = -256; i < 512; i += 24) {
    ctx.strokeStyle = "#8C612B";
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 256, 256); ctx.stroke();
    ctx.strokeStyle = "#D4A863";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(i + 8, 0); ctx.lineTo(i + 264, 256); ctx.stroke();
  }
  tex.uScale = 1;
  tex.vScale = 6;
  tex.update();
  return tex;
}

export function createHallBreachSequence(scene, floorRoot, mats, shadowGen, callbacks = {}) {
  const group = new B.TransformNode("animHallBreachRoot", scene);
  group.parent = floorRoot;

  // Dynamic PBR Materials (kept unfrozen for crisp emissive feedback!)
  const jaliSteel = new B.PBRMaterial("animJaliSteel", scene);
  jaliSteel.albedoTexture = makeBrushedMetalTex(scene);
  jaliSteel.metallic = 0.86;
  jaliSteel.roughness = 0.34;

  const hatchVoidMat = new B.StandardMaterial("animHatchVoid", scene);
  hatchVoidMat.diffuseColor = new B.Color3(0.02, 0.03, 0.04);
  hatchVoidMat.specularColor = B.Color3.Black();

  const ropeMat = new B.PBRMaterial("animRassiMat", scene);
  ropeMat.albedoTexture = makeBraidedRopeTex(scene);
  ropeMat.roughness = 0.86;
  ropeMat.metallic = 0.04;

  const indicatorMat = new B.PBRMaterial("animBreachInd", scene);
  indicatorMat.albedoColor = B.Color3.FromHexString("#FFD400");
  indicatorMat.emissiveColor = B.Color3.FromHexString("#FFD400").scale(1.1);
  indicatorMat.roughness = 0.25;

  const keyMat = new B.PBRMaterial("animBreachKey", scene);
  keyMat.albedoColor = B.Color3.FromHexString("#FFD400");
  keyMat.emissiveColor = B.Color3.FromHexString("#FFD400").scale(1.55);
  keyMat.roughness = 0.16;
  keyMat.metallic = 0.85;

  // ── 1. Structural Overhead Service Gantry (Spans real room walls x = -5.2 .. +5.2!) ──
  [-1.24, 1.24].forEach((dz) => {
    const beam = B.MeshBuilder.CreateBox("animGantryBeam", { width: 10.4, height: 0.26, depth: 0.24 }, scene);
    beam.position.set(BAY_X, GANTRY_Y, BAY_Z + dz);
    beam.material = mats.obsidian;
    beam.isPickable = false;
    beam.parent = group;

    const flange = B.MeshBuilder.CreateBox("animGantryFl", { width: 10.4, height: 0.05, depth: 0.34 }, scene);
    flange.position.set(BAY_X, GANTRY_Y - 0.13, BAY_Z + dz);
    flange.material = mats.steel;
    flange.isPickable = false;
    flange.parent = group;
  });

  // Twin slim steel vertical truss legs anchoring the gantry firmly down to the floor (±3.3m, wide clear walkway!)
  [-3.35, 3.35].forEach((lx) => {
    const col = B.MeshBuilder.CreateBox("animGantryLeg", { width: 0.18, height: GANTRY_Y, depth: 0.18 }, scene);
    col.position.set(lx, GANTRY_Y / 2, BAY_Z + 1.24);
    col.material = mats.obsidian;
    col.receiveShadows = true;
    col.isPickable = false;
    col.parent = group;

    const basePlate = B.MeshBuilder.CreateBox("animGantryPlate", { width: 0.44, height: 0.06, depth: 0.44 }, scene);
    basePlate.position.set(lx, 0.03, BAY_Z + 1.24);
    basePlate.material = mats.brass;
    basePlate.isPickable = false;
    basePlate.parent = group;
  });

  // Hatch surround collar + recessed maintenance loft cavity directly above opening
  [
    [0, -1.24, HATCH_SIZE + 0.46, 0.28],
    [0,  1.24, HATCH_SIZE + 0.46, 0.28],
    [-1.24, 0, 0.28, HATCH_SIZE + 0.12],
    [ 1.24, 0, 0.28, HATCH_SIZE + 0.12],
  ].forEach(([ox, oz, w, d]) => {
    const curb = B.MeshBuilder.CreateBox("animHatchCurb", { width: w, height: 0.34, depth: d }, scene);
    curb.position.set(BAY_X + ox, GANTRY_Y + 0.14, BAY_Z + oz);
    curb.material = mats.obsidian;
    curb.parent = group;
  });

  // Warm backlit loft platform & recessed duct ceiling framing the climb target!
  const ductFloor = B.MeshBuilder.CreateBox("animLoftWalk", { width: 4.8, height: 0.10, depth: 2.6 }, scene);
  ductFloor.position.set(BAY_X + 2.55, GANTRY_Y + 0.22, BAY_Z);
  ductFloor.material = jaliSteel;
  ductFloor.parent = group;

  const ductRail = B.MeshBuilder.CreateBox("animLoftRail", { width: 4.8, height: 0.06, depth: 0.06 }, scene);
  ductRail.position.set(BAY_X + 2.55, GANTRY_Y + 1.08, BAY_Z + 1.24);
  ductRail.material = mats.brass;
  ductRail.parent = group;
  [-0.02, 2.55, 4.9].forEach((px) => {
    const post = B.MeshBuilder.CreateBox("animLoftPost", { width: 0.06, height: 0.88, depth: 0.06 }, scene);
    post.position.set(BAY_X + px, GANTRY_Y + 0.66, BAY_Z + 1.24);
    post.material = mats.steel;
    post.parent = group;
  });

  // Glowing forged steel overhead Anchor Bar & D-ring where the rope ("rassi") ties!
  const anchorBar = B.MeshBuilder.CreateCylinder("animAnchorBar", { diameter: 0.11, height: 2.4, tessellation: 14 }, scene);
  anchorBar.rotation.z = Math.PI / 2;
  anchorBar.position.set(BAY_X, GANTRY_Y + 0.38, BAY_Z);
  anchorBar.material = mats.chrome;
  anchorBar.parent = group;

  const anchorRing = B.MeshBuilder.CreateTorus("animAnchorRing", { diameter: 0.30, thickness: 0.055, tessellation: 20 }, scene);
  anchorRing.rotation.x = Math.PI / 2;
  anchorRing.position.set(BAY_X, GANTRY_Y + 0.32, BAY_Z);
  anchorRing.material = mats.brass;
  anchorRing.parent = group;

  const loftBackVoid = B.MeshBuilder.CreateBox("animLoftVoid", { width: HATCH_SIZE + 0.4, height: 0.16, depth: HATCH_SIZE + 0.4 }, scene);
  loftBackVoid.position.set(BAY_X, 8.06, BAY_Z);
  loftBackVoid.material = hatchVoidMat;
  loftBackVoid.parent = group;

  // Inspection Floor Ring directly below hatch (guides player to exact physical interaction spot!)
  const floorRing = B.MeshBuilder.CreateTorus("animBreachRing", { diameter: 2.55, thickness: 0.055, tessellation: 36 }, scene);
  floorRing.position.set(BAY_X, 0.032, BAY_Z - 0.1);
  floorRing.material = indicatorMat;
  floorRing.isPickable = false;
  floorRing.parent = group;

  // Hidden Breach Key waiting up on the Loft Deck (collected at top of installed rope!)
  const breachKey = B.MeshBuilder.CreatePolyhedron("animBreachKeyMesh", { type: 1, size: 0.28 }, scene);
  breachKey.position.set(BAY_X + 1.35, GANTRY_Y + 1.25, BAY_Z);
  breachKey.material = keyMat;
  breachKey.parent = group;

  // ── 2. Removable Steel Roof Jali (Slotted Metal Grill + 4 Brass Bolts!) ──
  const jaliPivot = new B.TransformNode("animJaliPivot", scene);
  // Hinge offset on +X edge so jali naturally hinges open downward like a real heavy hatch grill
  const jaliHome = new B.Vector3(BAY_X + HATCH_SIZE / 2, GANTRY_Y - 0.06, BAY_Z);
  jaliPivot.position.copyFrom(jaliHome);
  jaliPivot.parent = group;

  const jaliFrame = new B.TransformNode("animJaliBody", scene);
  jaliFrame.position.set(-HATCH_SIZE / 2, 0, 0);
  jaliFrame.parent = jaliPivot;

  // Outer perimeter frame of the jali
  [
    [0, -HATCH_SIZE / 2 + 0.06, HATCH_SIZE, 0.12],
    [0,  HATCH_SIZE / 2 - 0.06, HATCH_SIZE, 0.12],
    [-HATCH_SIZE / 2 + 0.06, 0, 0.12, HATCH_SIZE],
    [ HATCH_SIZE / 2 - 0.06, 0, 0.12, HATCH_SIZE],
  ].forEach(([ox, oz, w, d]) => {
    const bar = B.MeshBuilder.CreateBox("animJaliRim", { width: w, height: 0.08, depth: d }, scene);
    bar.position.set(ox, 0, oz);
    bar.material = jaliSteel;
    bar.parent = jaliFrame;
    if (shadowGen) shadowGen.addShadowCaster(bar, false);
  });

  // Realistic parallel slotted jali louvers + 2 transverse crossbars
  for (let i = -0.82; i <= 0.84; i += 0.24) {
    const slat = B.MeshBuilder.CreateBox("animJaliSlat", { width: HATCH_SIZE - 0.22, height: 0.048, depth: 0.055 }, scene);
    slat.position.set(0, 0, i);
    slat.rotation.x = 0.22;
    slat.material = jaliSteel;
    slat.parent = jaliFrame;
  }
  [-0.45, 0.45].forEach((cx) => {
    const rib = B.MeshBuilder.CreateBox("animJaliRib", { width: 0.06, height: 0.075, depth: HATCH_SIZE - 0.16 }, scene);
    rib.position.set(cx, 0, 0);
    rib.material = mats.obsidian;
    rib.parent = jaliFrame;
  });

  // 4 removable brass corner hex bolts
  const bolts = [];
  [
    [-0.98, -0.98], [0.98, -0.98],
    [-0.98,  0.98], [0.98,  0.98],
  ].forEach(([bx, bz], i) => {
    const bolt = B.MeshBuilder.CreateCylinder(`animJaliBolt_${i}`, { diameter: 0.11, height: 0.14, tessellation: 6 }, scene);
    bolt.position.set(bx, -0.05, bz);
    bolt.material = mats.brass;
    bolt.parent = jaliFrame;
    bolts.push({ mesh: bolt, baseY: -0.05, x: bx, z: bz });
  });

  // ── 3. Articulated 14-Segment Braided Rope ("Rassi") with Pendulum Sway Physics ──
  const ropeRoot = new B.TransformNode("animRassiRoot", scene);
  ropeRoot.position.set(BAY_X, ROPE_TOP_Y, BAY_Z);
  ropeRoot.parent = group;
  ropeRoot.setEnabled(false);

  const segLen = ROPE_TOTAL_LEN / ROPE_SEGMENTS;
  const ropeSegments = [];
  let prevParent = ropeRoot;
  for (let i = 0; i < ROPE_SEGMENTS; i++) {
    const segNode = new B.TransformNode(`animRopeJoint_${i}`, scene);
    segNode.position.set(0, i === 0 ? 0 : -segLen, 0);
    segNode.parent = prevParent;

    const cyl = B.MeshBuilder.CreateCylinder(`animRopeCyl_${i}`, { diameter: 0.088, height: segLen * 1.08, tessellation: 10 }, scene);
    cyl.position.y = -segLen / 2;
    cyl.material = ropeMat;
    cyl.parent = segNode;
    if (i === ROPE_SEGMENTS - 1) {
      // Heavy tied bottom grip knot!
      const knot = B.MeshBuilder.CreateSphere("animRopeKnot", { diameter: 0.18, segments: 10 }, scene);
      knot.position.y = -segLen + 0.02;
      knot.material = ropeMat;
      knot.parent = segNode;
    } else if (i % 3 === 1) {
      // Grip tape bands every 3 segments for climbing clarity!
      const band = B.MeshBuilder.CreateTorus("animRopeBand", { diameter: 0.105, thickness: 0.022, tessellation: 12 }, scene);
      band.position.y = -segLen * 0.5;
      band.material = mats.obsidian;
      band.parent = segNode;
    }
    ropeSegments.push({ node: segNode, mesh: cyl });
    prevParent = segNode;
  }

  // Tie loop wrapping cleanly around overhead anchor bar
  const tieLoop = B.MeshBuilder.CreateTorus("animRopeTie", { diameter: 0.22, thickness: 0.055, tessellation: 16 }, scene);
  tieLoop.rotation.x = Math.PI / 2;
  tieLoop.position.set(0, 0.04, 0);
  tieLoop.material = ropeMat;
  tieLoop.parent = ropeRoot;

  // ── 4. Strict Sequential State Machine ──
  // States: "jali_locked" -> "removing_jali" -> "jali_removed" -> "installing_rope" -> "rope_ready"
  //         -> "climbing_up" -> "on_loft" -> "climbing_down" -> "rope_ready"
  let phase = "jali_locked";
  let animT = 0;
  let swayEnergy = 0.25;
  let keyCollected = false;
  let climbAudioAccum = 0;
  const restedPos = new B.Vector3(3.15, 0.05, BAY_Z + 0.92); // Rests cleanly leaning against east gantry leg!

  function isBlockingPlayer() {
    return phase === "removing_jali" || phase === "installing_rope" || phase === "climbing_up" || phase === "climbing_down";
  }

  function isPlayerNear(playerPos) {
    if (phase === "on_loft") {
      return Math.hypot(playerPos.x - BAY_X, playerPos.z - BAY_Z) < 2.2;
    }
    return Math.hypot(playerPos.x - BAY_X, playerPos.z - BAY_Z) < 3.1;
  }

  function getPrompt(playerPos) {
    if (isBlockingPlayer() || !isPlayerNear(playerPos)) return null;
    if (phase === "jali_locked") return "Remove Roof Jali [1/3]";
    if (phase === "jali_removed") return "Install Rope (Rassi) [2/3]";
    if (phase === "rope_ready") return keyCollected ? "Climb Rope to Loft [3/3]" : "Climb Rope for Breach Key [3/3]";
    if (phase === "on_loft") return "Descend Rope to Hall";
    return null;
  }

  function trigger(playerPos) {
    if (isBlockingPlayer() || !isPlayerNear(playerPos)) return false;

    if (phase === "jali_locked") {
      phase = "removing_jali";
      animT = 0;
      playMetalJaliSFX();
      callbacks.onNotice?.("Phase 2: Unbolting & removing steel Roof Jali...");
      return true;
    }
    if (phase === "jali_removed") {
      phase = "installing_rope";
      animT = 0;
      swayEnergy = 1.6;
      ropeRoot.setEnabled(true);
      ropeSegments.forEach((s) => { s.node.scaling.y = 0.01; s.mesh.isVisible = false; });
      playRopeInstallSFX();
      callbacks.onNotice?.("Phase 3: Securing braided rope (rassi) to steel anchor...");
      return true;
    }
    if (phase === "rope_ready") {
      phase = "climbing_up";
      animT = 0;
      swayEnergy = 1.8;
      climbAudioAccum = 0;
      playRopeClimbSFX();
      callbacks.onNotice?.("Phase 4: Climbing installed rope to maintenance loft...");
      return true;
    }
    if (phase === "on_loft") {
      phase = "climbing_down";
      animT = 0;
      swayEnergy = 1.4;
      climbAudioAccum = 0;
      playRopeClimbSFX();
      callbacks.onNotice?.("Descending rope back to Grand Atrium Hall...");
      return true;
    }
    return false;
  }

  // Returns { active, camPos, camTarget, playerPos, playerYaw, animKey } while running a sequential cutscene/climb
  function update(dt, t, activeFloor, playerState) {
    if (activeFloor !== 1) return { active: false };

    // Continuous subtle pulse on floor guide ring & spinning Breach Key
    const pulse = 1.0 + Math.sin(t * 3.4) * 0.06;
    floorRing.scaling.set(pulse, 1, pulse);
    if (!keyCollected) {
      breachKey.rotation.y += dt * 2.2;
      breachKey.position.y = GANTRY_Y + 1.22 + Math.sin(t * 3.1) * 0.11;
    }

    // Continuous real damped harmonic pendulum sway on installed rope segments!
    if (ropeRoot.isEnabled()) {
      swayEnergy = Math.max(0.16, swayEnergy - dt * 0.35);
      for (let i = 0; i < ropeSegments.length; i++) {
        const weight = (i + 1) / ropeSegments.length;
        const angZ = Math.sin(t * 1.95 - i * 0.24) * 0.032 * swayEnergy * (0.4 + weight * 0.8);
        const angX = Math.cos(t * 1.45 - i * 0.18) * 0.022 * swayEnergy * (0.4 + weight * 0.8);
        ropeSegments[i].node.rotation.z = angZ;
        ropeSegments[i].node.rotation.x = angX;
      }
    }

    // Update phase badge colors cleanly
    const targetHex = phase === "jali_locked" ? "#FFD400" : phase === "jali_removed" ? "#F59E0B" : "#22C55E";
    indicatorMat.albedoColor = B.Color3.FromHexString(targetHex);
    indicatorMat.emissiveColor = B.Color3.FromHexString(targetHex).scale(1.0);

    // ── Sequential Animation: Removing the Bolted Metal Roof Jali (~3.3s) ──
    if (phase === "removing_jali") {
      animT += dt;
      const u = Math.min(1, animT / 3.3);
      if (u < 0.32) {
        // Stage A: 4 brass corner bolts unscrew & drop cleanly
        const bk = smoothstep(u / 0.32);
        bolts.forEach((b, idx) => {
          const lag = Math.max(0, Math.min(1, (bk - idx * 0.14) / 0.58));
          b.mesh.rotation.y = lag * Math.PI * 6;
          b.mesh.position.y = b.baseY - lag * 0.24;
          b.mesh.isVisible = lag < 0.96;
        });
      } else if (u < 0.66) {
        // Stage B: Steel jali physically hinges downward on its real +X pivot (~82°)
        const hk = easeOutCubic((u - 0.32) / 0.34);
        bolts.forEach((b) => { b.mesh.isVisible = false; });
        jaliPivot.rotation.z = -hk * (Math.PI * 0.46);
      } else {
        // Stage C: Jali detaches, glides sideways & lowers to rest leaned against the east gantry column!
        const lk = smoothstep((u - 0.66) / 0.34);
        B.Vector3.LerpToRef(jaliHome, restedPos, lk, jaliPivot.position);
        jaliPivot.rotation.z = -Math.PI * 0.46 + lk * 0.26;
        jaliPivot.rotation.y = lk * 0.22;
      }
      if (u >= 1) {
        phase = "jali_removed";
        playDoorSlideSFX();
        callbacks.onPhaseChange?.("jali_removed");
        callbacks.onNotice?.("Roof Jali removed & set aside! Press E to install the rope (rassi).");
      }
      return {
        active: true,
        camPos: new B.Vector3(-4.1, 2.35, BAY_Z - 4.4),
        camTarget: new B.Vector3(0.4 + Math.max(0, u - 0.55) * 2.1, GANTRY_Y - 0.9 * Math.max(0, u - 0.6), BAY_Z),
        playerPos: new B.Vector3(BAY_X, 0, BAY_Z - 1.1),
        playerYaw: 0,
        animKey: "interact",
      };
    }

    // ── Sequential Animation: Installing & Unspooling Braided Rope (~2.7s) ──
    if (phase === "installing_rope") {
      animT += dt;
      const u = Math.min(1, animT / 2.7);
      const revealed = u * ROPE_SEGMENTS;
      for (let i = 0; i < ropeSegments.length; i++) {
        const local = Math.max(0, Math.min(1, revealed - i));
        ropeSegments[i].mesh.isVisible = local > 0.02;
        ropeSegments[i].node.scaling.y = Math.max(0.01, local);
      }
      if (u >= 1) {
        phase = "rope_ready";
        ropeSegments.forEach((s) => { s.mesh.isVisible = true; s.node.scaling.y = 1; });
        callbacks.onPhaseChange?.("rope_ready");
        callbacks.onNotice?.("Rope (rassi) secured! Press E to climb up to the inspection loft.");
      }
      return {
        active: true,
        camPos: new B.Vector3(3.8, 2.65, BAY_Z - 4.2),
        camTarget: new B.Vector3(BAY_X, ROPE_TOP_Y - u * (ROPE_TOTAL_LEN * 0.55), BAY_Z),
        playerPos: new B.Vector3(BAY_X, 0, BAY_Z - 0.72),
        playerYaw: 0,
        animKey: "interact",
      };
    }

    // ── Sequential Animation: Climbing Up the Installed Rope (~2.8s) ──
    if (phase === "climbing_up") {
      animT += dt;
      climbAudioAccum += dt;
      if (climbAudioAccum > 0.58) { climbAudioAccum = 0; playRopeClimbSFX(); }
      const u = Math.min(1, animT / 2.8);
      const k = smoothstep(u);
      const climbY = k * (GANTRY_Y + 0.28);
      const climbX = u < 0.80 ? BAY_X : BAY_X + smoothstep((u - 0.80) / 0.20) * 1.15;
      swayEnergy = Math.max(swayEnergy, 1.3);

      if (u >= 1) {
        phase = "on_loft";
        if (!keyCollected) {
          keyCollected = true;
          breachKey.setEnabled(false);
          callbacks.onKeyCollected?.();
        }
        callbacks.onPhaseChange?.("on_loft");
        callbacks.onNotice?.("Inspection Loft reached! Move back to the hatch and press E to descend the rope.");
      }
      return {
        active: true,
        camPos: new B.Vector3(-4.2, climbY + 2.0, BAY_Z - 4.6),
        camTarget: new B.Vector3(climbX, climbY + 1.0, BAY_Z),
        playerPos: new B.Vector3(climbX, climbY, BAY_Z - 0.25),
        playerYaw: Math.PI / 2 * Math.max(0, (u - 0.72) / 0.28),
        animKey: "jump",
      };
    }

    // ── Sequential Animation: Descending the Installed Rope (~2.4s) ──
    if (phase === "climbing_down") {
      animT += dt;
      climbAudioAccum += dt;
      if (climbAudioAccum > 0.55) { climbAudioAccum = 0; playRopeClimbSFX(); }
      const u = Math.min(1, animT / 2.4);
      const k = smoothstep(u);
      const descY = (1 - k) * (GANTRY_Y + 0.28);
      const descX = u < 0.20 ? BAY_X + (1 - smoothstep(u / 0.20)) * 1.15 : BAY_X;
      swayEnergy = Math.max(swayEnergy, 1.1);

      if (u >= 1) {
        phase = "rope_ready";
        callbacks.onPhaseChange?.("rope_ready");
        callbacks.onNotice?.("Back on Grand Atrium floor! Proceed to the 1F terminal or climb anytime.");
      }
      return {
        active: true,
        camPos: new B.Vector3(4.2, descY + 1.9, BAY_Z - 4.6),
        camTarget: new B.Vector3(descX, descY + 1.0, BAY_Z),
        playerPos: new B.Vector3(descX, descY, BAY_Z - 0.28),
        playerYaw: Math.PI,
        animKey: "jump",
      };
    }

    // Keep player grounded atop loft deck while on_loft
    if (phase === "on_loft" && playerState) {
      playerState.pos.y = GANTRY_Y + 0.28;
      playerState.pos.x = Math.max(BAY_X - 0.3, Math.min(BAY_X + 4.4, playerState.pos.x));
      playerState.pos.z = Math.max(BAY_Z - 1.05, Math.min(BAY_Z + 1.05, playerState.pos.z));
      playerState.grounded = true;
    }

    return { active: false };
  }

  return {
    BAY_X,
    BAY_Z,
    GANTRY_Y,
    getPhase: () => phase,
    isKeyCollected: () => keyCollected,
    isBlockingPlayer,
    getPrompt,
    trigger,
    update,
  };
}
