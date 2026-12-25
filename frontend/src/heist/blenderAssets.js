// BlackVault — Blender 5.2 GLB Asset Loader & Instancer (Babylon.js 9)
// Streams exported Y-up PBR GLBs created by assets/blender/generate_blackvault_assets.py:
//   - /assets/models/architecture/hatch_frame.glb
//   - /assets/models/interactive/roof_jali.glb
//   - /assets/models/interactive/rassi_segment.glb
//   - /assets/models/furniture/server_rack.glb
//   - /assets/models/furniture/data_console.glb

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

/** Upgrades the rooftop breach hatch, removable steel Roof Jali & 14-segment 3-strand braided Rope! */
export async function mountBlenderBreachGLBs(scene, breachPack, shadowGen = null) {
  if (!breachPack) return;
  const [hatchC, jaliC, ropeC] = await Promise.all([
    loadGLB(scene, "/assets/models/architecture/", "hatch_frame.glb"),
    loadGLB(scene, "/assets/models/interactive/", "roof_jali.glb"),
    loadGLB(scene, "/assets/models/interactive/", "rassi_segment.glb"),
  ]);

  if (hatchC && breachPack.hatchRig) {
    const inst = hatchC.instantiateModelsToScene((n) => `blHatch_${n}`, false);
    const holder = new B.TransformNode("blHatchHolder", scene);
    holder.position.set(0, breachPack.hatchY, breachPack.hatchZ);
    holder.parent = breachPack.hatchRig;
    inst.rootNodes.forEach((rn) => {
      rn.parent = holder;
      rn.getChildMeshes(false).forEach((m) => { m.isPickable = false; m.receiveShadows = true; });
    });
    // Hide primitive fallback hatch curb/bar once Blender GLB mounts cleanly!
    breachPack.hatchRig.getChildMeshes(false).forEach((m) => {
      if (m.name === "rjCurb" || m.name === "rjAnchorBar") m.setEnabled(false);
    });
    console.log("[BlackVault Blender] Mounted hatch_frame.glb on rooftop breach hatch!");
  }

  if (jaliC && breachPack.jaliFrame) {
    const inst = jaliC.instantiateModelsToScene((n) => `blJali_${n}`, false);
    const holder = new B.TransformNode("blJaliHolder", scene);
    holder.parent = breachPack.jaliFrame;
    const foundBolts = [];
    inst.rootNodes.forEach((rn) => {
      rn.parent = holder;
      rn.getChildMeshes(false).forEach((m) => {
        m.isPickable = false;
        m.receiveShadows = true;
        if (shadowGen) shadowGen.addShadowCaster(m, false);
        if (m.material && m.material.getClassName?.() === "PBRMaterial") {
          attachFresnelRim(m.material, "#FFD400", 3.2, 0.36);
        }
        if (m.name.includes("jali_bolt_") || (m.parent?.name && m.parent.name.includes("jali_bolt_"))) {
          m._baseY = m.position.y;
          foundBolts.push(m);
        }
      });
    });
    // Hide primitive fallback slats/rims/bolts & swap to real Blender hex bolts for unscrewing!
    breachPack.jaliFrame.getChildMeshes(false).forEach((m) => {
      if (m.name.startsWith("rjRim") || m.name.startsWith("rjSlat") || m.name.startsWith("rjBolt_")) {
        m.setEnabled(false);
      }
    });
    if (foundBolts.length > 0) breachPack.jaliBolts = foundBolts;
    console.log(`[BlackVault Blender] Mounted roof_jali.glb (${foundBolts.length} animated bolts)!`);
  }

  if (ropeC && breachPack.ropeSegments?.length) {
    const segLen = breachPack.ropeTotalLen / breachPack.ropeSegments.length;
    const scaleY = segLen / 0.62; // rassi_segment.glb unit length = 0.62m along -Y
    breachPack.ropeSegments.forEach((seg, idx) => {
      const inst = ropeC.instantiateModelsToScene((n) => `blRope_${idx}_${n}`, false);
      const holder = new B.TransformNode(`blRopeHolder_${idx}`, scene);
      holder.scaling.set(1.35, scaleY, 1.35);
      holder.parent = seg.node;
      const newMeshes = [];
      inst.rootNodes.forEach((rn) => {
        rn.parent = holder;
        rn.getChildMeshes(false).forEach((m) => {
          m.isPickable = false;
          m.isVisible = seg.mesh.isVisible;
          newMeshes.push(m);
        });
      });
      // Hide plain fallback cylinder & bind real 3-strand braided meshes to visibility toggle!
      seg.mesh.setEnabled(false);
      seg.extraMeshes = newMeshes;
    });
    console.log("[BlackVault Blender] Mounted 14-link 3-strand braided rassi_segment.glb rope!");
  }
}

/** Upgrades Floor 04 vault server racks & all 16 floor data extraction consoles with real Blender GLBs! */
export async function mountBlenderFurnitureGLBs(scene, floors, shadowGen = null) {
  const [rackC, conC] = await Promise.all([
    loadGLB(scene, "/assets/models/furniture/", "server_rack.glb"),
    loadGLB(scene, "/assets/models/furniture/", "data_console.glb"),
  ]);

  let racks = 0;
  let consoles = 0;

  // Replace Floor 04 basic rack boxes with real beveled 42U Blender server_rack.glb cabinets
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
      const inst = rackC.instantiateModelsToScene((n) => `blRack_${i}_${n}`, false);
      const holder = new B.TransformNode(`blRackHolder_${i}`, scene);
      holder.position.set(rx, 0.10, rz);
      holder.rotation.y = rotY;
      holder.parent = f4.group;
      inst.rootNodes.forEach((rn) => {
        rn.parent = holder;
        rn.getChildMeshes(false).forEach((m) => {
          m.isPickable = false;
          m.receiveShadows = true;
          if (shadowGen && i < 2) shadowGen.addShadowCaster(m, false);
        });
      });
      racks++;
    });
  }

  // Upgrade all 16 interactive data nodes (4 rooms × 4 floors) with real Blender data_console.glb kiosks!
  if (conC) {
    for (const id of [1, 2, 3, 4]) {
      const fObj = floors[id];
      if (!fObj) continue;
      fObj.dataNodes.forEach((nd, i) => {
        const parentNode = fObj.group.getChildren().find((c) => c.name === `dn_${nd.id}`);
        if (!parentNode) return;
        parentNode.getChildMeshes(false).forEach((m) => {
          if (m.name.endsWith("_ped") || m.name.endsWith("_trim") || m.name.endsWith("_mon")) {
            m.setEnabled(false);
          }
        });
        const inst = conC.instantiateModelsToScene((n) => `blCon_${id}_${i}_${n}`, false);
        const holder = new B.TransformNode(`blConHolder_${nd.id}`, scene);
        holder.position.set(0, 0.08, 0);
        holder.parent = parentNode;
        inst.rootNodes.forEach((rn) => {
          rn.parent = holder;
          rn.getChildMeshes(false).forEach((m) => {
            m.isPickable = false;
            m.receiveShadows = true;
            if (m.material && m.material.getClassName?.() === "PBRMaterial") {
              attachFresnelRim(m.material, "#38BDF8", 3.0, 0.34);
            }
          });
        });
        consoles++;
      });
    }
  }

  console.log(`[BlackVault Blender] Mounted ${racks} server_rack.glb + ${consoles} data_console.glb assets!`);
}
