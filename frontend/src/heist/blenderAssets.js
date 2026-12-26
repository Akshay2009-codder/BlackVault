// BlackVault — Blender 5.2 GLB Asset Loader & Instancer (Three.js r188 adapter)
// Streams exported Y-up PBR GLBs created by assets/blender/generate_blackvault_assets.py:
//   - /assets/models/architecture/hatch_frame.glb
//   - /assets/models/interactive/roof_jali.glb
//   - /assets/models/interactive/rassi_segment.glb
//   - /assets/models/furniture/server_rack.glb (F4 Vault + reused cyan-tinted on F3 AI!)
//   - /assets/models/furniture/data_console.glb (all 16 consoles across F1–F4, grounded flush y=0.10m!)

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

/** Upgrades the rooftop breach hatch, removable steel Roof Jali & 14-segment 3-strand braided Rope! */
export async function mountBlenderBreachGLBs(scene, breachPack, shadowGen = null) {
  if (!breachPack) return;
  const [hatchC, jaliC, ropeC] = await Promise.all([
    loadGLB(scene, "/assets/models/architecture/", "hatch_frame.glb"),
    loadGLB(scene, "/assets/models/interactive/", "roof_jali.glb"),
    loadGLB(scene, "/assets/models/interactive/", "rassi_segment.glb"),
  ]);

  if (hatchC && breachPack.hatchRig && !breachPack.hatchRig.getChildren((c) => c.name === "blHatchHolder").length) {
    const inst = hatchC.instantiateModelsToScene((n) => `blHatch_${n}`, false);
    const holder = new B.TransformNode("blHatchHolder", scene);
    holder.position.set(0, breachPack.hatchY, breachPack.hatchZ);
    holder.parent = breachPack.hatchRig;
    inst.rootNodes.forEach((rn) => {
      rn.parent = holder;
      rn.getChildMeshes(false).forEach((m) => {
        m.isPickable = false;
        m.receiveShadows = true;
        // Align ropeRoot to the mounted HatchAnchorBar's world Z if present!
        if (m.name && m.name.includes("HatchAnchorBar") && breachPack.ropeRoot) {
          m.computeWorldMatrix?.(true);
          const pos = m.getAbsolutePosition?.();
          if (pos && isFinite(pos.z)) {
            breachPack.ropeRoot.position.z = pos.z;
          }
        }
      });
    });
    breachPack.hatchRig.getChildMeshes(false).forEach((m) => {
      if (m.name === "rjCurb" || m.name === "rjAnchorBar") m.setEnabled(false);
    });
    console.log("[BlackVault Blender] Mounted hatch_frame.glb on rooftop breach hatch!");
  }

  if (jaliC && breachPack.jaliFrame && !breachPack.jaliFrame.getChildren((c) => c.name === "blJaliHolder").length) {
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
          attachFresnelRim(m.material, "#FFD400", 3.2, 0.30);
        }
        if (m.name.includes("jali_bolt_") || (m.parent?.name && m.parent.name.includes("jali_bolt_"))) {
          m._baseY = m.position.y;
          foundBolts.push(m);
        }
      });
    });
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
    const scaleY = segLen / 0.62;
    breachPack.ropeSegments.forEach((seg, idx) => {
      if (seg.node.getChildren((c) => c.name === `blRopeHolder_${idx}`).length > 0) return;
      const inst = ropeC.instantiateModelsToScene((n) => `blRope_${idx}_${n}`, false);
      const holder = new B.TransformNode(`blRopeHolder_${idx}`, scene);
      holder.scaling.set(0.58, scaleY, 0.58);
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
      seg.mesh.setEnabled(false);
      seg.extraMeshes = newMeshes;
    });
    console.log("[BlackVault Blender] Mounted 14-link 3-strand braided rassi_segment.glb rope!");
  }
}

function sanitizeGLBMaterial(m, kind = "default") {
  const tm = m?.material?._mat || m?.material;
  if (!tm) return;
  const n = (tm.name || m.material?.name || "").toLowerCase();
  if (kind === "rack" || kind === "console") {
    if (n.includes("brass") || n.includes("gold")) {
      tm.normalMap = null;
      tm.metalness = 0.90;
      tm.roughness = 0.24;
      tm.envMapIntensity = 0.95;
      tm.needsUpdate = true;
    } else if (n.includes("screen") || n.includes("scr")) {
      tm.normalMap = null;
      tm.metalness = 0.14;
      tm.roughness = 0.08;
      tm.envMapIntensity = 0.90;
      tm.needsUpdate = true;
    } else if (n.includes("mesh")) {
      if (tm.normalScale) tm.normalScale.set(0.16, 0.16);
      tm.metalness = 0.62;
      tm.roughness = 0.38;
      tm.envMapIntensity = 0.65;
      tm.needsUpdate = true;
    } else if (!n.includes("led")) {
      // Remove crumpled procedural baked normal noise from painted metal server/console bodies!
      tm.normalMap = null;
      tm.metalness = 0.38;
      tm.roughness = 0.44;
      tm.envMapIntensity = 0.55;
      tm.needsUpdate = true;
    }
  } else {
    if (tm.normalScale) tm.normalScale.set(0.24, 0.24);
    tm.envMapIntensity = 0.72;
  }
}

/** Upgrades Floor 04 vault racks, Floor 03 GPU banks (reused server_rack.glb!) & all 16 data extraction consoles! */
export async function mountBlenderFurnitureGLBs(scene, floors, shadowGen = null) {
  const [rackC, conC] = await Promise.all([
    loadGLB(scene, "/assets/models/furniture/", "server_rack.glb"),
    loadGLB(scene, "/assets/models/furniture/", "data_console.glb"),
  ]);

  let racks = 0;
  let consoles = 0;

  // Replace Floor 04 basic rack boxes with beveled 42U Blender server_rack.glb cabinets (flush y=0.10m!)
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
      if (f4.group.getChildren((c) => c.name === `blRackHolder_${i}`).length > 0) return;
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
          sanitizeGLBMaterial(m, "rack");
        });
      });
      racks++;
    });
  }

  // Reuse server_rack.glb on Floor 03 AI replacing stretched-UV boxy f3GPU_W/E (zero extra download!)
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
      if (f3.group.getChildren((c) => c.name === `blF3GpuHolder_${i}`).length > 0) return;
      const inst = rackC.instantiateModelsToScene((n) => `blF3Gpu_${i}_${n}`, false);
      const holder = new B.TransformNode(`blF3GpuHolder_${i}`, scene);
      holder.position.set(rx, 0.10, rz);
      holder.rotation.y = rotY;
      holder.scaling.set(1.06, 1.0, 1.04);
      holder.parent = f3.group;
      inst.rootNodes.forEach((rn) => {
        rn.parent = holder;
        rn.getChildMeshes(false).forEach((m) => {
          m.isPickable = false;
          m.receiveShadows = true;
          // Clone crimson LED materials on F3 into arctic cyan GPU cluster LEDs without mutating F4!
          if (m.material && /led.*red|red/i.test(m.material.name || "")) {
            const cMat = m.material.clone?.(`${m.material.name}_f3cyan`);
            if (cMat) {
              cMat.emissiveColor = B.Color3.FromHexString("#38BDF8").scale(1.3);
              cMat.albedoColor = B.Color3.FromHexString("#38BDF8");
              m.material = cMat;
            }
          } else {
            sanitizeGLBMaterial(m, "rack");
          }
        });
      });
      racks++;
    });
  }

  // Upgrade all 16 interactive data nodes with Blender data_console.glb kiosks (flush grounded y=0.10m!)
  if (conC) {
    for (const id of [1, 2, 3, 4]) {
      const fObj = floors[id];
      if (!fObj) continue;
      const accentHex = FLOOR_DEFS[id]?.accent || "#38BDF8";
      fObj.dataNodes.forEach((nd, i) => {
        const parentNode = fObj.group.getChildren().find((c) => c.name === `dn_${nd.id}`);
        if (!parentNode || parentNode.getChildren((c) => c.name === `blConHolder_${nd.id}`).length > 0) return;
        parentNode.getChildMeshes(false).forEach((m) => {
          if (m.name.endsWith("_ped") || m.name.endsWith("_trim") || m.name.endsWith("_mon")) {
            m.setEnabled(false);
          }
        });
        const inst = conC.instantiateModelsToScene((n) => `blCon_${id}_${i}_${n}`, false);
        const holder = new B.TransformNode(`blConHolder_${nd.id}`, scene);
        holder.position.set(0, 0.10, 0);
        holder.parent = parentNode;
        const scrMats = [];
        inst.rootNodes.forEach((rn) => {
          rn.parent = holder;
          rn.getChildMeshes(false).forEach((m) => {
            m.isPickable = false;
            m.receiveShadows = true;
            if (m.material && /scr|screen/i.test(m.material.name || "")) {
              scrMats.push(m.material);
            }
            sanitizeGLBMaterial(m, "console");
          });
        });
        // Expose dim hook so main.js / collect() dims the GLB console screen on extract!
        if (scrMats.length && typeof nd.attachScreenMats === "function") {
          nd.attachScreenMats(scrMats);
        }
        consoles++;
      });
    }
  }

  console.log(`[BlackVault Blender] Mounted ${racks} server_rack.glb + ${consoles} data_console.glb assets!`);
  return { racks, consoles };
}
