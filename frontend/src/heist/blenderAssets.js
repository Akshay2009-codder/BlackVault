// BlackVault — Blender 5.3 Master GLB Asset Registry, Loader & Instancer (Three.js r188 adapter)
// Streams ALL 35 custom PBR Blender 5.3.1 Y-up GLBs with clean normal/ORM/AO maps preserved:
//   - Breach:       hatch_frame, roof_jali, rassi_segment (14-link braided rope)
//   - Vehicles:     helicopter_h145 (MainRotor + TailRotor), extraction_suv (Wheel_FL/FR/RL/RR)
//   - Exterior:     campus_tree, plaza_bench, plaza_planter, streetlamp, guard_booth,
//                   roof_hvac_unit, solar_array, roof_comms_spire, skyline_tower_a/b
//   - Architecture: elevator_portal (elv_door_l/r + ElvStatusLED), security_portal, biometric_bollard
//   - Furniture:    server_rack, data_console, boardroom_table, ergonomic_chair, lounge_sofa_set,
//                   drafting_table, bookshelf, coffee_bar, focus_pod, whiteboard_stand,
//                   prototype_cart, security_camera (cam_head pivot), arc_floor_lamp,
//                   hero_globe / hero_quantum / hero_helix (hero_anim pivot)

import { FLOOR_DEFS } from "./constants.js";
import { attachFresnelRim, bvLoadAssetContainerAsync } from "../pbrSynth.js";

const B = window.BABYLON;

async function loadGLB(scene, folder, file) {
  try {
    return await bvLoadAssetContainerAsync(B, folder, file, scene);
  } catch (err) {
    console.warn(`[BlackVault Blender GLB] Failed to load ${folder}${file}:`, err);
    return null;
  }
}

const _tunedMats = new WeakSet();

/** Preserves clean Blender 5.3 PBR normal/ORM/AO maps while tuning envMap reflections ONCE per shared material. */
function tuneGLBMaterial(m, kind = "default") {
  const tm = m?.material?._mat || m?.material;
  if (!tm || _tunedMats.has(tm)) return;
  _tunedMats.add(tm);
  const n = String(tm.name || m.material?.name || "").toLowerCase();

  if (n.includes("screen") || n.includes("scr")) {
    tm.metalness = 0.08;
    tm.roughness = 0.10;
    tm.envMapIntensity = 0.85;
  } else if (n.includes("glass") || n.includes("canopy") || n.includes("lens") || n.includes("hopper") || n.includes("vitrine") || n.includes("dome")) {
    tm.envMapIntensity = 1.35;
    if (tm.opacity >= 0.99 && /glass|canopy|vitrine|dome|hopper/.test(n)) {
      tm.transparent = true;
      tm.opacity = 0.28;
      tm.depthWrite = false;
    }
  } else if (n.includes("hqtitanium")) {
    if (tm.color) tm.color.setHex(0x222832);
    tm.roughness = 0.42;
    tm.metalness = 0.72;
    tm.envMapIntensity = 0.68;
  } else if (n.includes("elvstainless") || n.includes("stainless")) {
    // Eliminate wavy brushed-normal mottling on large flat elevator door panels
    tm.normalMap = null;
    if (tm.color) tm.color.setHex(0x6e7784);
    tm.roughness = 0.28;
    tm.metalness = 0.86;
    tm.envMapIntensity = 0.92;
  } else if (n.includes("brass") || n.includes("gold") || n.includes("chrome") || n.includes("copper")) {
    if (tm.normalScale) tm.normalScale.set(0.38, 0.38);
    tm.envMapIntensity = 1.15;
  } else if (n.includes("leaf")) {
    tm.alphaTest = 0.42;
    tm.transparent = false;
    tm.depthWrite = true;
    tm.side = window.THREE ? window.THREE.DoubleSide : tm.side;
    tm.envMapIntensity = 0.52;
  } else if (n.includes("led") || n.includes("beacon") || n.includes("strobe") || n.includes("nav") || n.includes("headl") || n.includes("taill") || n.includes("laser") || n.includes("status") || n.includes("glow") || n.includes("bulb") || n.includes("amber")) {
    tm.envMapIntensity = 0.4;
  } else if (kind === "vehicle") {
    if (tm.normalScale) tm.normalScale.set(0.65, 0.65);
    tm.envMapIntensity = 1.10;
  } else {
    if (tm.normalScale) tm.normalScale.set(0.75, 0.75);
    tm.envMapIntensity = 0.78;
  }
  tm.needsUpdate = true;
}

function mountInstance(scene, container, prefix, parent, pos, rotY = 0, scale = 1, opts = {}) {
  const inst = container.instantiateModelsToScene((n) => `${prefix}_${n}`, false);
  const holder = new B.TransformNode(`${prefix}_holder`, scene);
  holder.position.set(pos[0], pos[1], pos[2]);
  if (typeof rotY === "number") holder.rotation.y = rotY;
  else if (rotY && typeof rotY === "object") holder.rotation.set(rotY.x || 0, rotY.y || 0, rotY.z || 0);
  if (typeof scale === "number") holder.scaling.setAll(scale);
  else if (Array.isArray(scale)) holder.scaling.set(scale[0], scale[1], scale[2]);
  holder.parent = parent;

  const meshes = [];
  inst.rootNodes.forEach((rn) => {
    rn.parent = holder;
    rn.getChildMeshes(false).forEach((m) => {
      m.isPickable = false;
      m.receiveShadows = opts.receiveShadows !== false;
      if (opts.shadowGen && opts.castShadow) opts.shadowGen.addShadowCaster(m, false);
      if (opts.onMesh) opts.onMesh(m);
      else tuneGLBMaterial(m, opts.kind || "default");
      meshes.push(m);
    });
  });
  return { holder, meshes, rootNodes: inst.rootNodes };
}

/** Upgrades the rooftop breach hatch, removable steel Roof Jali & 14-segment 3-strand braided Rope. */
export async function mountBlenderBreachGLBs(scene, breachPack, shadowGen = null) {
  if (!breachPack) return;
  const [hatchC, jaliC, ropeC] = await Promise.all([
    loadGLB(scene, "/assets/models/architecture/", "hatch_frame.glb"),
    loadGLB(scene, "/assets/models/interactive/", "roof_jali.glb"),
    loadGLB(scene, "/assets/models/interactive/", "rassi_segment.glb"),
  ]);

  if (hatchC && breachPack.hatchRig && !breachPack.hatchRig.getChildren((c) => c.name === "blHatch_holder").length) {
    mountInstance(scene, hatchC, "blHatch", breachPack.hatchRig, [0, breachPack.hatchY, breachPack.hatchZ], 0, 1, {
      shadowGen,
      castShadow: false,
      onMesh(m) {
        tuneGLBMaterial(m, "arch");
      },
    });
    breachPack.hatchRig.getChildMeshes(false).forEach((m) => {
      if (m.name === "rjCurb" || m.name === "rjAnchorBar") m.setEnabled(false);
    });
    console.log("[BlackVault Blender] Mounted hatch_frame.glb!");
  }

  if (jaliC && breachPack.jaliFrame && !breachPack.jaliFrame.getChildren((c) => c.name === "blJali_holder").length) {
    const foundBolts = [];
    mountInstance(scene, jaliC, "blJali", breachPack.jaliFrame, [0, 0, 0], 0, 1, {
      shadowGen,
      castShadow: true,
      onMesh(m) {
        tuneGLBMaterial(m, "arch");
        if (m.material && m.material.getClassName?.() === "PBRMaterial") {
          attachFresnelRim(m.material, "#FFD400", 3.4, 0.24);
        }
        if (m.name.includes("jali_bolt_") || (m.parent?.name && m.parent.name.includes("jali_bolt_"))) {
          m._baseY = m.position.y;
          foundBolts.push(m);
        }
      },
    });
    breachPack.jaliFrame.getChildMeshes(false).forEach((m) => {
      if (m.name.startsWith("rjRim") || m.name.startsWith("rjSlat") || m.name.startsWith("rjBolt_")) {
        m.setEnabled(false);
      }
    });
    if (foundBolts.length > 0) breachPack.jaliBolts = foundBolts;
    console.log(`[BlackVault Blender] Mounted roof_jali.glb (${foundBolts.length} bolts)!`);
  }

  if (ropeC && breachPack.ropeSegments?.length) {
    const segLen = breachPack.ropeTotalLen / breachPack.ropeSegments.length;
    const scaleY = segLen / 0.62;
    breachPack.ropeSegments.forEach((seg, idx) => {
      if (seg.node.getChildren((c) => c.name === `blRope_${idx}_holder`).length > 0) return;
      const { meshes } = mountInstance(scene, ropeC, `blRope_${idx}`, seg.node, [0, 0, 0], 0, [0.72, scaleY, 0.72], {
        onMesh(m) {
          tuneGLBMaterial(m, "arch");
          m.isVisible = seg.mesh.isVisible;
        },
      });
      seg.mesh.setEnabled(false);
      seg.extraMeshes = meshes;
    });
    console.log("[BlackVault Blender] Mounted 14-link braided rassi_segment.glb rope!");
  }
}

/** Resolves the HIGHEST matching glTF node ancestor so multi-material Groups move ALL primitives together! */
function findNamedNode(m, pattern) {
  let cur = m?._obj;
  let best = null;
  while (cur && cur.name !== "bvLHWorld") {
    if (pattern.test(cur.name || "")) best = cur;
    if (!cur.parent || cur.parent.name === "Scene" || /_holder$/.test(cur.parent.name || "")) break;
    cur = cur.parent;
  }
  if (best) return best;
  if (pattern.test(m?.name || "")) return m._obj || m;
  return null;
}

/** Upgrades the H145 stealth executive helicopter & armored tactical extraction SUV with Blender GLBs! */
export async function mountBlenderVehicles(scene, heli, suv, shadowGen = null) {
  const [heliC, suvC] = await Promise.all([
    loadGLB(scene, "/assets/models/vehicles/", "helicopter_h145.glb"),
    loadGLB(scene, "/assets/models/vehicles/", "extraction_suv.glb"),
  ]);

  let count = 0;
  if (heliC && heli?.root && !heli.root.getChildren((c) => c.name === "blHeli_holder").length) {
    let mainRotor = null;
    let tailRotor = null;
    const { meshes } = mountInstance(scene, heliC, "blHeli", heli.root, [0, 0, 0], 0, 1.0, {
      shadowGen,
      castShadow: false,
      kind: "vehicle",
      onMesh(m) {
        tuneGLBMaterial(m, "vehicle");
        if (!mainRotor) mainRotor = findNamedNode(m, /MainRotor/i);
        if (!tailRotor) tailRotor = findNamedNode(m, /TailRotor/i);
      },
    });
    if (meshes.length > 0) {
      // Hide primitive fallback body parts while keeping dynamic beamCone, washRing & blurDisc!
      heli.root.getChildMeshes(false).forEach((m) => {
        if (m.name && !m.name.startsWith("blHeli") && m.name !== "hBlurDisc" && m.name !== "hSearchBeam" && m.name !== "hDownwashRing") {
          m.setEnabled(false);
        }
      });
      if (mainRotor || tailRotor) {
        heli.attachBlenderRotors?.(mainRotor, tailRotor);
      }
      count++;
      console.log("[BlackVault Blender] Mounted helicopter_h145.glb!", { hasMR: !!mainRotor, hasTR: !!tailRotor });
    }
  }

  if (suvC && suv?.root && !suv.root.getChildren((c) => c.name === "blSuv_holder").length) {
    const wheelSet = new Set();
    const { meshes } = mountInstance(scene, suvC, "blSuv", suv.root, [0, 0, 0], 0, 1.0, {
      shadowGen,
      castShadow: false,
      kind: "vehicle",
      onMesh(m) {
        tuneGLBMaterial(m, "vehicle");
        const wn = findNamedNode(m, /Wheel_(FL|FR|RL|RR)/i);
        if (wn) wheelSet.add(wn);
      },
    });
    const wheels = Array.from(wheelSet);
    if (meshes.length > 0) {
      suv.root.getChildMeshes(false).forEach((m) => {
        if (m.name && !m.name.startsWith("blSuv") && m.name !== "suvContactSh" && m.name !== "suvHLPool" && m.name !== "suvMarker") {
          m.setEnabled(false);
        }
      });
      if (wheels.length) suv.attachBlenderWheels?.(wheels);
      count++;
      console.log(`[BlackVault Blender] Mounted extraction_suv.glb (${wheels.length} spinning wheels)!`);
    }
  }
  return count;
}

/** Upgrades the Round HQ structural shell & Campus Plaza with Poly Haven-textured Blender 5.3.1 GLBs! */
export async function mountBlenderHQAndCampus(scene, world, shadowGen = null) {
  if (!world?.hqRoot) return 0;
  const [hqC, plazaC] = await Promise.all([
    loadGLB(scene, "/assets/models/architecture/", "hq_exterior_shell.glb"),
    loadGLB(scene, "/assets/models/exterior/", "campus_plaza.glb"),
  ]);
  let mounted = 0;
  if (hqC && !world.hqRoot.getChildren((c) => c.name === "blHqShell_holder").length) {
    const { holder } = mountInstance(scene, hqC, "blHqShell", world.hqRoot, [0, 0, 0], 0, 1.0, {
      shadowGen,
      castShadow: false,
      receiveShadows: true,
      kind: "arch",
    });
    holder.getChildMeshes?.(false).forEach((m) => { m.computeWorldMatrix?.(true); m.freezeWorldMatrix?.(); });
    // Hide superseded primitive spandrels/fins/canopy/parapet/pavilion (KEEP hqRing_5 solid rooftop deck slab!)
    world.hqRoot.getChildMeshes(false).forEach((m) => {
      const n = m.name || "";
      if (/^(hqRing_[0-4]$|hqRim_|hqFin_|hqBaseGlowRing|hqSkyDeck|hqParapetCap|hqSkyRail|entCanopy|entTrim|entCol|entSignBrk|northPav|northStairDoor|northSignBrk|extLiftRail)/.test(n)) {
        m.setEnabled(false);
      }
    });
    mounted++;
    console.log("[BlackVault Blender] Mounted Poly Haven PBR hq_exterior_shell.glb!");
  }

  if (plazaC && world.terrainRoot && !world.terrainRoot.getChildren((c) => c.name === "blCampusPlaza_holder").length) {
    const { holder } = mountInstance(scene, plazaC, "blCampusPlaza", world.terrainRoot, [0, 0, 0], 0, 1.0, {
      receiveShadows: true,
      castShadow: false,
      kind: "arch",
    });
    holder.getChildMeshes?.(false).forEach((m) => { m.computeWorldMatrix?.(true); m.freezeWorldMatrix?.(); });
    // Hide primitive green box hedges, flat plaza cylinders, gate boxes & pool curbs (keep water & ripple rings!)
    scene.meshes.forEach((m) => {
      const n = m.name || "";
      if (/^(hqPlazaOuter|hqRoundPlaza|hqRoundPlazaRing|campusHedges|gatePyl|gateStr|poolRim|poolJetBase|poolJetCap)/.test(n)) {
        m.setEnabled(false);
      }
    });
    mounted++;
    console.log("[BlackVault Blender] Mounted Poly Haven PBR campus_plaza.glb (organic boxwood hedges & granite plaza)!");
  }
  return mounted;
}

/** Upgrades campus trees, benches, planters, streetlamps, guard booth, rooftop HVAC, solar arrays, comms spire & skyline! */
export async function mountBlenderExteriorGLBs(scene, world, shadowGen = null) {
  const ext = world?.exteriorPlacements;
  if (!ext) return 0;

  const [treeC, benchC, planC, lampC, boothC, hvacC, solC, spireC, skyAC, skyBC] = await Promise.all([
    loadGLB(scene, "/assets/models/exterior/", "campus_tree.glb"),
    loadGLB(scene, "/assets/models/exterior/", "plaza_bench.glb"),
    loadGLB(scene, "/assets/models/exterior/", "plaza_planter.glb"),
    loadGLB(scene, "/assets/models/exterior/", "streetlamp.glb"),
    loadGLB(scene, "/assets/models/architecture/", "guard_booth.glb"),
    loadGLB(scene, "/assets/models/architecture/", "roof_hvac_unit.glb"),
    loadGLB(scene, "/assets/models/architecture/", "solar_array.glb"),
    loadGLB(scene, "/assets/models/architecture/", "roof_comms_spire.glb"),
    loadGLB(scene, "/assets/models/exterior/", "skyline_tower_a.glb"),
    loadGLB(scene, "/assets/models/exterior/", "skyline_tower_b.glb"),
  ]);

  let total = 0;
  const root = world.terrainRoot || world.hqRoot;

  if (treeC && ext.trees?.length) {
    ext.trees.forEach((it, i) => {
      const { holder } = mountInstance(scene, treeC, `blTree_${i}`, root, [it.x, it.y ?? -0.14, it.z], it.ry || 0, it.s || 1.0, {
        kind: "foliage",
        receiveShadows: false,
        castShadow: false,
      });
      holder.getChildMeshes?.(false).forEach((m) => m.freezeWorldMatrix?.());
      total++;
    });
  }
  if (benchC && ext.benches?.length) {
    ext.benches.forEach((it, i) => {
      mountInstance(scene, benchC, `blBench_${i}`, root, [it.x, it.y ?? 0.07, it.z], it.ry || 0, it.s || 1.0, { receiveShadows: true });
      total++;
    });
  }
  if (planC && ext.planters?.length) {
    ext.planters.forEach((it, i) => {
      mountInstance(scene, planC, `blPlanter_${i}`, root, [it.x, it.y ?? 0.07, it.z], it.ry || 0, it.s || 1.0, { receiveShadows: false });
      total++;
    });
  }
  if (lampC && ext.lamps?.length) {
    ext.lamps.forEach((it, i) => {
      mountInstance(scene, lampC, `blLamp_${i}`, root, [it.x, it.y ?? -0.05, it.z], it.ry || 0, it.s || 1.0, { receiveShadows: false });
      total++;
    });
  }
  if (boothC && ext.guardBooth) {
    const gb = ext.guardBooth;
    mountInstance(scene, boothC, "blGuardBooth", root, [gb.x, gb.y ?? 0.0, gb.z], gb.ry || 0, gb.s || 1.0, { receiveShadows: true });
    total++;
  }
  if (hvacC && ext.hvac?.length) {
    ext.hvac.forEach((it, i) => {
      mountInstance(scene, hvacC, `blHvac_${i}`, world.hqRoot, [it.x, it.y, it.z], it.ry || 0, it.s || 1.0, { receiveShadows: false });
      total++;
    });
  }
  if (solC && ext.solar?.length) {
    ext.solar.forEach((it, i) => {
      mountInstance(scene, solC, `blSolar_${i}`, world.hqRoot, [it.x, it.y, it.z], it.ry || 0, it.s || 1.45, { receiveShadows: false });
      total++;
    });
  }
  if (spireC && ext.commsSpire) {
    const sp = ext.commsSpire;
    mountInstance(scene, spireC, "blCommsSpire", world.hqRoot, [sp.x, sp.y, sp.z], sp.ry || 0, sp.s || 1.0, { receiveShadows: false });
    total++;
  }
  if ((skyAC || skyBC) && ext.skyline?.length) {
    ext.skyline.forEach((it, i) => {
      const c = (it.variant === "b" && skyBC) ? skyBC : (skyAC || skyBC);
      if (!c) return;
      mountInstance(scene, c, `blSky_${i}`, root, [it.x, it.y ?? -0.35, it.z], it.ry || 0, [it.w, it.h, it.d], { receiveShadows: false });
      total++;
    });
  }
  // Freeze world matrices across all mounted static exterior Blender instances!
  root.getChildMeshes?.(false).forEach((m) => {
    if (m.name && /^bl(Tree|Bench|Planter|Lamp|GuardBooth|Hvac|Solar|CommsSpire|Sky)_/.test(m.name)) {
      m.computeWorldMatrix?.(true);
      m.freezeWorldMatrix?.();
    }
  });

  console.log(`[BlackVault Blender] Mounted ${total} exterior campus, rooftop & skyline assets!`);
  return total;
}

/** Upgrades ALL 5 floors' elevator portals, security arches, bollards, racks, consoles, furniture & hero sculptures! */
export async function mountBlenderFurnitureGLBs(scene, floors, shadowGen = null) {
  const [
    rackC, conC, elvC, secPortalC, bollardC,
    boardC, chairC, sofaC, draftC, shelfC,
    coffeeC, podC, wbC, cartC, camC, lampC,
    globeC, quantC, helixC,
  ] = await Promise.all([
    loadGLB(scene, "/assets/models/furniture/", "server_rack.glb"),
    loadGLB(scene, "/assets/models/furniture/", "data_console.glb"),
    loadGLB(scene, "/assets/models/architecture/", "elevator_portal.glb"),
    loadGLB(scene, "/assets/models/architecture/", "security_portal.glb"),
    loadGLB(scene, "/assets/models/architecture/", "biometric_bollard.glb"),
    loadGLB(scene, "/assets/models/furniture/", "boardroom_table.glb"),
    loadGLB(scene, "/assets/models/furniture/", "ergonomic_chair.glb"),
    loadGLB(scene, "/assets/models/furniture/", "lounge_sofa_set.glb"),
    loadGLB(scene, "/assets/models/furniture/", "drafting_table.glb"),
    loadGLB(scene, "/assets/models/furniture/", "bookshelf.glb"),
    loadGLB(scene, "/assets/models/furniture/", "coffee_bar.glb"),
    loadGLB(scene, "/assets/models/furniture/", "focus_pod.glb"),
    loadGLB(scene, "/assets/models/furniture/", "whiteboard_stand.glb"),
    loadGLB(scene, "/assets/models/furniture/", "prototype_cart.glb"),
    loadGLB(scene, "/assets/models/furniture/", "security_camera.glb"),
    loadGLB(scene, "/assets/models/furniture/", "arc_floor_lamp.glb"),
    loadGLB(scene, "/assets/models/furniture/", "hero_globe.glb"),
    loadGLB(scene, "/assets/models/furniture/", "hero_quantum.glb"),
    loadGLB(scene, "/assets/models/furniture/", "hero_helix.glb"),
  ]);

  let racks = 0;
  let consoles = 0;
  let props = 0;

  // ── 1. Elevator Portals on ALL 5 floors (G, 1, 2, 3, 4) with live sliding doors! ──
  if (elvC) {
    for (const id of [0, 1, 2, 3, 4]) {
      const fObj = floors[id];
      const term = fObj?.elevatorTerminal;
      if (!term || fObj.group.getChildren((c) => c.name === `blElv_${id}_holder`).length > 0) continue;
      let dL = null, dR = null, ledMat = null;
      mountInstance(scene, elvC, `blElv_${id}`, fObj.group, [0, 0.10, 4.64], 0, 1.0, {
        receiveShadows: true,
        onMesh(m) {
          tuneGLBMaterial(m, "arch");
          if (!dL) dL = findNamedNode(m, /elv_door_l/i);
          if (!dR) dR = findNamedNode(m, /elv_door_r/i);
          if (!ledMat && findNamedNode(m, /ElvStatusLED/i)) {
            const orig = m.material;
            if (orig && typeof orig.clone === "function") {
              const cm = orig.clone(`blElvLed_${id}`);
              m.material = cm;
              ledMat = cm;
            }
          }
        },
      });
      // Hide primitive fallback box frame/doors/kiosk (keep crisp sign plane & floor glow ring!)
      fObj.group.getChildMeshes(false).forEach((m) => {
        const n = m.name || "";
        if (n.startsWith("elvDoor") || n.startsWith("elvBar") || n.startsWith("elvKiosk") || n.startsWith("elvPad") || n.startsWith("elvFrame")) {
          m.setEnabled(false);
        }
      });
      term.attachBlenderPortal?.(dL, dR, ledMat);
      props++;
    }
  }

  // ── 2. Floor 04 beveled 42U server racks + Floor 03 cyan-tinted GPU banks ──
  if (rackC && floors[4]) {
    const f4 = floors[4];
    const rackCoords = [
      [-11.8, -9.2, 0], [11.8, -9.2, 0],
      [-11.8, 13.0, Math.PI], [11.8, 13.0, Math.PI],
    ];
    f4.group.getChildMeshes(false).forEach((m) => {
      if (m.name.startsWith("f4Rack_")) m.setEnabled(false);
    });
    rackCoords.forEach(([rx, rz, rotY], i) => {
      if (f4.group.getChildren((c) => c.name === `blRack_${i}_holder`).length > 0) return;
      mountInstance(scene, rackC, `blRack_${i}`, f4.group, [rx, 0.10, rz], rotY, 1.0, {
        shadowGen, castShadow: i < 2, kind: "rack",
      });
      racks++;
    });
  }

  if (rackC && floors[3]) {
    const f3 = floors[3];
    f3.group.getChildMeshes(false).forEach((m) => {
      if (m.name === "f3GPU_W" || m.name === "f3GPU_E") m.setEnabled(false);
    });
    const gpuCoords = [
      [-15.2, 2.0, Math.PI / 2],
      [ 15.2, 2.0, -Math.PI / 2],
    ];
    gpuCoords.forEach(([rx, rz, rotY], i) => {
      if (f3.group.getChildren((c) => c.name === `blF3Gpu_${i}_holder`).length > 0) return;
      mountInstance(scene, rackC, `blF3Gpu_${i}`, f3.group, [rx, 0.10, rz], rotY, [1.06, 1.0, 1.04], {
        kind: "rack",
        onMesh(m) {
          if (m.material && /led.*red|red/i.test(m.material.name || "")) {
            const cMat = m.material.clone?.(`${m.material.name}_f3cyan`);
            if (cMat) {
              cMat.emissiveColor = B.Color3.FromHexString("#38BDF8").scale(1.3);
              cMat.albedoColor = B.Color3.FromHexString("#38BDF8");
              m.material = cMat;
            }
          } else {
            tuneGLBMaterial(m, "rack");
          }
        },
      });
      racks++;
    });
  }

  // ── 3. All 16 interactive data extraction consoles across F1–F4 ──
  if (conC) {
    for (const id of [1, 2, 3, 4]) {
      const fObj = floors[id];
      if (!fObj) continue;
      fObj.dataNodes.forEach((nd, i) => {
        const parentNode = fObj.group.getChildren().find((c) => c.name === `dn_${nd.id}`);
        if (!parentNode || parentNode.getChildren((c) => c.name === `blCon_${id}_${i}_holder`).length > 0) return;
        parentNode.getChildMeshes(false).forEach((m) => {
          if (m.name.endsWith("_ped") || m.name.endsWith("_trim") || m.name.endsWith("_mon")) {
            m.setEnabled(false);
          }
        });
        const scrMats = [];
        mountInstance(scene, conC, `blCon_${id}_${i}`, parentNode, [0, 0.10, 0], 0, 1.0, {
          kind: "console",
          onMesh(m) {
            if (m.material && /scr|screen/i.test(m.material.name || "")) {
              scrMats.push(m.material);
            }
            tuneGLBMaterial(m, "console");
          },
        });
        if (scrMats.length && typeof nd.attachScreenMats === "function") {
          nd.attachScreenMats(scrMats);
        }
        consoles++;
      });
    }
  }

  // ── 4. All per-floor architectural furniture & lab props from floors.js! ──
  const CATALOG = {
    security_portal: secPortalC,
    biometric_bollard: bollardC,
    boardroom_table: boardC,
    ergonomic_chair: chairC,
    lounge_sofa_set: sofaC,
    drafting_table: draftC,
    bookshelf: shelfC,
    coffee_bar: coffeeC,
    focus_pod: podC,
    whiteboard_stand: wbC,
    prototype_cart: cartC,
    security_camera: camC,
    arc_floor_lamp: lampC,
    hero_globe: globeC,
    hero_quantum: quantC,
    hero_helix: helixC,
  };

  for (const id of [0, 1, 2, 3, 4]) {
    const fObj = floors[id];
    const placements = fObj?.propPlacements;
    if (!placements?.length) continue;
    placements.forEach((p, idx) => {
      const container = CATALOG[p.kind];
      if (!container) return;
      const prefix = `blProp_${id}_${idx}`;
      if (fObj.group.getChildren((c) => c.name === `${prefix}_holder`).length > 0) return;
      let animObj = null;
      let camHead = null;
      mountInstance(scene, container, prefix, fObj.group, [p.x, p.y ?? 0.10, p.z], p.rotY || 0, p.scale || 1.0, {
        shadowGen,
        castShadow: !!p.castShadow,
        onMesh(m) {
          tuneGLBMaterial(m, "prop");
          if (!animObj) animObj = findNamedNode(m, /hero_anim/i);
          if (!camHead) camHead = findNamedNode(m, /cam_head/i);
        },
      });
      if (animObj) {
        fObj.heroAnims.push({ pivot: animObj, baseY: animObj.position.y, isThreeObj: true });
      }
      if (camHead) {
        fObj.blenderCameras = fObj.blenderCameras || [];
        fObj.blenderCameras.push({ obj: camHead, baseYaw: p.rotY || 0, phase: p.phase || idx * 1.4 });
      }
      props++;
    });
  }

  console.log(`[BlackVault Blender] Mounted ${racks} racks, ${consoles} consoles, and ${props} furniture/portal/hero GLBs!`);
  return { racks, consoles, props };
}
