// 5-Floor Detailed Architectural Interiors built directly from floorPlan.js
// Every floor has: Central Hall + 4 fully accessible rooms + interactive [E] doors +
// dedicated Lift Lobby behind a SEPARATE animated Lift Security Door + Clue Pedestal +
// ONE main department puzzle terminal.

import * as THREE from "three";
import { BLDG_X0, BLDG_X1, BLDG_Z0, BLDG_Z1, FLOOR_COUNT, FLOOR_H, LIFT_LOBBY_BOUNDS, WING_SLOTS, FLOORS_SPEC } from "./floorPlan.js";
import { makeSignMaterial, mergeStaticGroupByMaterial } from "./materials.js";

function makeChair(mats) {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.52), mats.fabric); seat.position.y = 0.46; g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 0.08), mats.fabric); back.position.set(0, 0.78, -0.24); back.rotation.x = -0.08; g.add(back);
  [-0.29, 0.29].forEach((ax) => { const a = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.36), mats.acpDark); a.position.set(ax, 0.64, -0.02); g.add(a); });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.42, 8), mats.chrome); pole.position.y = 0.22; g.add(pole);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.035, 0.045), mats.steel);
    leg.position.set(Math.cos(a) * 0.14, 0.06, Math.sin(a) * 0.14); leg.rotation.y = -a; g.add(leg);
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 8), mats.rubber);
    wh.rotation.z = Math.PI / 2; wh.position.set(Math.cos(a) * 0.27, 0.03, Math.sin(a) * 0.27); g.add(wh);
  }
  return g;
}

function makeDeskCluster(mats, screenMat) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 1.75), mats.oak); top.position.y = 0.76; top.receiveShadow = true; g.add(top);
  const div = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.40, 0.05), mats.fabric); div.position.y = 0.99; g.add(div);
  [[-1.68, -0.75], [1.68, -0.75], [-1.68, 0.75], [1.68, 0.75]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.06), mats.steel); leg.position.set(lx, 0.37, lz); g.add(leg);
  });
  [-0.9, 0.9].forEach((mx) => [-1, 1].forEach((side) => {
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.46, 0.04), mats.obsidian); mon.position.set(mx, 1.12, side * 0.24); g.add(mon);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.40), screenMat); face.position.set(mx, 1.12, side * 0.265); if (side < 0) face.rotation.y = Math.PI; g.add(face);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.05), mats.chrome); st.position.set(mx, 0.88, side * 0.24); g.add(st);
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.02, 0.14), mats.obsidian); kb.position.set(mx, 0.81, side * 0.54); g.add(kb);
    const ch = makeChair(mats); ch.position.set(mx, 0, side * 1.12); if (side > 0) ch.rotation.y = Math.PI; g.add(ch);
  }));
  return g;
}

function makeConference(mats) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.10, 2.0), mats.walnut); top.position.y = 0.78; top.receiveShadow = true; g.add(top);
  [-1.75, 1.75].forEach((lx) => { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.74, 1.2), mats.gold); leg.position.set(lx, 0.37, 0); g.add(leg); });
  [-1.85, -0.62, 0.62, 1.85].forEach((cx) => [-1.35, 1.35].forEach((cz) => {
    const ch = makeChair(mats); ch.position.set(cx, 0, cz); if (cz > 0) ch.rotation.y = Math.PI; g.add(ch);
  }));
  return g;
}

function makeBookshelf(mats) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.1, 0.42), mats.walnut); body.position.y = 1.05; g.add(body);
  const cols = [mats.gold, mats.deepPink, mats.darkRed, mats.ceramic, mats.steel];
  [0.5, 1.0, 1.5].forEach((sy, r) => {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.05, 0.44), mats.obsidian); sh.position.y = sy; g.add(sh);
    for (let i = 0; i < 6; i++) { const bk = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.30, 0.26), cols[(i + r) % cols.length]); bk.position.set(-0.88 + i * 0.35, sy + 0.18, 0.02); g.add(bk); }
  });
  return g;
}

function makeSofa(mats) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.42, 0.90), mats.leather); base.position.y = 0.21; g.add(base);
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.56, 0.22), mats.leather); back.position.set(0, 0.66, -0.34); g.add(back);
  [-1.18, 1.18].forEach((ax) => { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.90), mats.leather); arm.position.set(ax, 0.36, 0); g.add(arm); });
  return g;
}

function makeRack(mats, pink = false) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.75, 1.45), mats.obsidian); body.position.y = 1.375; g.add(body);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 2.52), pink ? mats.rackPink : mats.rackGold);
  face.position.set(0.485, 1.375, 0); face.rotation.y = Math.PI / 2; g.add(face);
  return g;
}

function makeLabBench(mats, scrMat) {
  const g = new THREE.Group();
  const cab = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.86, 1.1), mats.steel); cab.position.y = 0.43; g.add(cab);
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.08, 1.22), mats.obsidian); top.position.y = 0.89; g.add(top);
  const osc = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.42, 0.42), mats.ceramic); osc.position.set(-1.0, 1.14, 0); g.add(osc);
  const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.26), scrMat); sc.position.set(-1.0, 1.16, -0.22); sc.rotation.y = Math.PI; g.add(sc);
  const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 0.45, 10), mats.chrome); mic.position.set(0.4, 1.15, 0); g.add(mic);
  return g;
}

function makePlant(mats) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.26, 0.60, 12), mats.walnut); pot.position.y = 0.30; g.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.025, 8, 16), mats.gold); rim.rotation.x = Math.PI / 2; rim.position.y = 0.60; g.add(rim);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.95, 7), mats.bark); stem.position.y = 0.98; g.add(stem);
  [[0, 1.5, 0, 0.46], [0.26, 1.34, 0.20, 0.32], [-0.24, 1.38, -0.18, 0.34]].forEach(([x, y, z, r], i) => {
    const lf = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), i === 0 ? mats.leafMid : mats.leafDark); lf.position.set(x, y, z); g.add(lf);
  });
  return g;
}

function addPartWall(parent, mats, x1, z1, x2, z2, y, h = 5.25) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (len < 0.2) return;
  const g = new THREE.Group();
  g.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  g.rotation.y = Math.atan2(x2 - x1, z2 - z1);
  const low = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.45, len), mats.walnut); low.position.y = 0.725; g.add(low);
  const gl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.55, len - 0.1), mats.intGlass); gl.position.y = 2.725; g.add(gl);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.24, h - 4.0, len), mats.wallCream); top.position.y = 4.0 + (h - 4.0) / 2; g.add(top);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, len + 0.04), mats.gold); trim.position.y = 1.46; g.add(trim);
  parent.add(g);
}

function furnishRoom(fg, mats, kind, cx, y, cz, floorNum) {
  const scr = floorNum === 3 ? mats.screenPink : floorNum === 2 ? mats.screenTeal : mats.screenGold;
  if (kind === "conference") {
    const tbl = makeConference(mats); tbl.position.set(cx, y, cz); fg.add(tbl);
    const bs = makeBookshelf(mats); bs.position.set(cx + (cx > 0 ? 6.8 : -6.8), y, cz); bs.rotation.y = cx > 0 ? -Math.PI / 2 : Math.PI / 2; fg.add(bs);
  } else if (kind === "executive") {
    const dk = makeDeskCluster(mats, scr); dk.position.set(cx, y, cz - 2.6); fg.add(dk);
    const sf = makeSofa(mats); sf.position.set(cx, y, cz + 3.2); sf.rotation.y = Math.PI; fg.add(sf);
    const bs = makeBookshelf(mats); bs.position.set(cx + (cx > 0 ? 6.8 : -6.8), y, cz); bs.rotation.y = cx > 0 ? -Math.PI / 2 : Math.PI / 2; fg.add(bs);
  } else if (kind === "lounge") {
    const s1 = makeSofa(mats); s1.position.set(cx, y, cz - 2.4); fg.add(s1);
    const s2 = makeSofa(mats); s2.position.set(cx, y, cz + 2.4); s2.rotation.y = Math.PI; fg.add(s2);
    const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.42, 1.0), mats.walnut); tbl.position.set(cx, y + 0.21, cz); fg.add(tbl);
  } else if (kind === "servers") {
    for (let r = 0; r < 4; r++) {
      const rk = makeRack(mats, r % 2 === 1); rk.position.set(cx + (cx > 0 ? 5.8 : -5.8), y, cz - 4.2 + r * 2.8);
      if (cx > 0) rk.rotation.y = Math.PI; fg.add(rk);
    }
    const lb = makeLabBench(mats, scr); lb.position.set(cx, y, cz + 3.4); fg.add(lb);
  } else if (kind === "lab" || kind === "analytics") {
    const lb1 = makeLabBench(mats, scr); lb1.position.set(cx, y, cz - 3.6); fg.add(lb1);
    const dk = makeDeskCluster(mats, scr); dk.position.set(cx, y, cz + 2.8); fg.add(dk);
  } else {
    const d1 = makeDeskCluster(mats, scr); d1.position.set(cx, y, cz - 3.0); fg.add(d1);
    const d2 = makeDeskCluster(mats, scr); d2.position.set(cx, y, cz + 3.0); fg.add(d2);
  }
}

export function buildAllFloors(scene, mats) {
  const root = new THREE.Group();
  const terminals = {};
  const clues = {};
  const roomDoors = {};       // key: `${floor}:${slotId}` -> { isOpen, progress, leaf, ... }
  const liftSecDoors = {};    // key: floorNum -> { unlocked, progress, leafL, leafR, indMat }
  const floorGroups = {};     // key: floorNum -> THREE.Group (for instant per-floor visibility culling!)
  const collidersByFloor = {};

  const addCol = (f, minX, maxX, minZ, maxZ) => {
    if (!collidersByFloor[f]) collidersByFloor[f] = [];
    collidersByFloor[f].push({ minX, maxX, minZ, maxZ });
  };

  for (let i = 0; i < FLOOR_COUNT; i++) {
    const spec = FLOORS_SPEC[i];
    const f = spec.floor;
    const y = i * FLOOR_H;
    const fg = new THREE.Group();
    const dynamicSkip = new Set();
    floorGroups[f] = fg;
    root.add(fg);

    // Solid floor slab & dark slate ceiling
    const slabMat = (f === 1 || f === 5) ? mats.stoneFloor : mats.darkFloor;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(BLDG_X1 - BLDG_X0 - 0.6, 0.24, BLDG_Z1 - BLDG_Z0 - 0.6), slabMat);
    slab.position.set(0, y - 0.12, (BLDG_Z0 + BLDG_Z1) / 2); slab.receiveShadow = true; fg.add(slab);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(BLDG_X1 - BLDG_X0 - 0.6, BLDG_Z1 - BLDG_Z0 - 0.6), mats.ceilingSlate);
    ceil.rotation.x = Math.PI / 2; ceil.position.set(0, y + FLOOR_H - 0.30, (BLDG_Z0 + BLDG_Z1) / 2); fg.add(ceil);

    // Brass hall guide strips + ceiling lights
    [-1.8, 1.8].forEach((gx) => {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 26), mats.gold);
      st.position.set(gx, y + 0.015, -3.5); fg.add(st);
    });
    [-15, 0, 15].forEach((lx) => [-10, 0, 10].forEach((lz) => {
      const fix = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.08, 0.45), mats.ceilingLight);
      fix.position.set(lx, y + FLOOR_H - 0.36, lz); fg.add(fix);
    }));

    // Room lighting handled by 1 single movable PointLight in hqApp.js (5x cheaper PBR shader!)

    // Central hall wall divider & 4 Wing Rooms with REAL interactive [E] doors!
    // Left wall segments leaving doorways at Z = -9.4 (±1.9) and Z = 6.6 (±1.9)
    [[-17.2, -11.3], [-7.5, 4.7], [8.5, 14.8]].forEach(([z0, z1]) => {
      addPartWall(fg, mats, -7, z0, -7, z1, y, FLOOR_H - 0.32);
      addCol(f, -7.22, -6.78, z0, z1);
      addPartWall(fg, mats, 7, z0, 7, z1, y, FLOOR_H - 0.32);
      addCol(f, 6.78, 7.22, z0, z1);
    });
    // Cross walls separating SW/NW and SE/NE
    addPartWall(fg, mats, -25.4, -1.6, -7, -1.6, y, FLOOR_H - 0.32);
    addCol(f, -25.4, -7, -1.82, -1.38);
    addPartWall(fg, mats, 7, -1.6, 25.4, -1.6, y, FLOOR_H - 0.32);
    addCol(f, 7, 25.4, -1.82, -1.38);

    // Build all 4 Wing Rooms + Interactive Hinged/Sliding Doors
    WING_SLOTS.forEach((slot) => {
      const rInfo = spec.rooms[slot.id];
      const cx = (slot.minX + slot.maxX) / 2;
      const cz = (slot.minZ + slot.maxZ) / 2;
      furnishRoom(fg, mats, rInfo.kind, cx, y, cz, f);

      // Doorway header & room nameplate sign
      const hdr = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.55, 4.0), mats.acpDark);
      hdr.position.set(slot.doorX, y + 4.48, slot.doorZ); fg.add(hdr);
      const rSignMat = makeSignMaterial(rInfo.name.toUpperCase(), "", {
        w: 512, h: 110, bg: "#0E0E12", border: spec.accent, accent: "#D4A84F", emblem: false,
      });
      const rSign = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.72), rSignMat);
      rSign.position.set(slot.doorX + (slot.side === "west" ? 0.20 : -0.20), y + 4.25, slot.doorZ);
      rSign.rotation.y = slot.side === "west" ? Math.PI / 2 : -Math.PI / 2;
      fg.add(rSign);

      // Interactive sliding glass-and-charcoal room door (Press [E] to open/close!)
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.6, 3.65), mats.intGlass);
      leaf.position.set(slot.doorX, y + 1.8, slot.doorZ);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.55, 0.08), mats.gold);
      handle.position.set(0, -0.2, slot.side === "west" ? -1.4 : 1.4); leaf.add(handle);
      fg.add(leaf);
      dynamicSkip.add(leaf);

      roomDoors[`${f}:${slot.id}`] = {
        key: `${f}:${slot.id}`, floor: f, slotId: slot.id, roomName: rInfo.name,
        x: slot.doorX, y, z: slot.doorZ, baseZ: slot.doorZ, isOpen: false, progress: 0, leaf,
      };
    });

    // Dedicated Lift Lobby Security Partition at Z = LIFT_LOBBY_BOUNDS.minZ (10.6)
    const secZ = LIFT_LOBBY_BOUNDS.minZ;
    addPartWall(fg, mats, -7, secZ, -2.5, secZ, y, FLOOR_H - 0.32);
    addCol(f, -7, -2.5, secZ - 0.22, secZ + 0.22);
    addPartWall(fg, mats, 2.5, secZ, 7, secZ, y, FLOOR_H - 0.32);
    addCol(f, 2.5, 7, secZ - 0.22, secZ + 0.22);

    const secHdr = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.55, 0.34), mats.acpDark);
    secHdr.position.set(0, y + 4.48, secZ); fg.add(secHdr);
    const indMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626, emissive: 0xb91c1c, emissiveIntensity: 1.05,
    });
    const indBar = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 0.42), indMat);
    indBar.position.set(0, y + 3.68, secZ); fg.add(indBar);

    const secL = new THREE.Mesh(new THREE.BoxGeometry(2.42, 3.55, 0.18), mats.acpDark);
    secL.position.set(-1.22, y + 1.775, secZ); fg.add(secL);
    const secR = new THREE.Mesh(new THREE.BoxGeometry(2.42, 3.55, 0.18), mats.acpDark);
    secR.position.set(1.22, y + 1.775, secZ); fg.add(secR);
    dynamicSkip.add(secL);
    dynamicSkip.add(secR);
    dynamicSkip.add(indBar);

    const secSignMat = makeSignMaterial("ELEVATOR ACCESS", spec.code + " SECURITY DOOR", {
      w: 512, h: 120, bg: "#0E0E12", border: spec.accent, accent: "#B03060", emblem: false,
    });
    const secSign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.96), secSignMat);
    secSign.position.set(0, y + 4.48, secZ - 0.20); secSign.rotation.y = Math.PI; fg.add(secSign);

    liftSecDoors[f] = { floor: f, z: secZ, unlocked: false, progress: 0, leafL: secL, leafR: secR, indMat };

    // Actual Elevator Cab Portal inside Lift Lobby at Z = 17.8
    const liftDoor = new THREE.Mesh(new THREE.BoxGeometry(4.0, 3.3, 0.2), mats.gold);
    liftDoor.position.set(0, y + 1.65, 18.0); fg.add(liftDoor);
    addCol(f, -2.4, 2.4, 17.8, 19.6);

    // 1F Main Reception Counter inside Central Hall
    if (f === 1) {
      const rDesk = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.08, 1.25), mats.walnut);
      rDesk.position.set(0, y + 0.54, -4.5); fg.add(rDesk);
      const rTop = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.08, 1.40), mats.gold);
      rTop.position.set(0, y + 1.10, -4.5); fg.add(rTop);
      addCol(f, -2.9, 2.9, -5.2, -3.8);
    }

    // Hallway Decorative Plants
    [[-5.0, -14.2], [5.0, -14.2], [-5.0, 8.2], [5.0, 8.2]].forEach(([px, pz]) => {
      const p = makePlant(mats); p.position.set(px, y, pz); fg.add(p);
    });

    // Floor Puzzle Terminal (inside designated room)
    const { x: tx, z: tz } = spec.terminal;
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.98, 0.72), mats.obsidian);
    ped.position.set(tx, y + 0.49, tz); fg.add(ped);
    const tTrim = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.06, 0.78), mats.gold);
    tTrim.position.set(tx, y + 0.98, tz); fg.add(tTrim);
    const scrMat = makeSignMaterial(`${spec.code} TERMINAL`, "PRESS [E] TO ACCESS", {
      w: 512, h: 256, bg: "#0E0E12", border: "#FFD400", accent: "#B03060", emblem: false,
    });
    const mon = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.72, 0.08), mats.acpDark);
    mon.position.set(tx, y + 1.46, tz); fg.add(mon);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.60), scrMat);
    scr.position.set(tx, y + 1.46, tz + 0.048); fg.add(scr);
    const scrB = scr.clone(); scrB.position.z = tz - 0.048; scrB.rotation.y = Math.PI; fg.add(scrB);
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xffd400, emissive: 0xffd400, emissiveIntensity: 0.9 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.045, 10, 32), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.set(tx, y + 0.04, tz); fg.add(ring);
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.24), ringMat);
    diamond.position.set(tx, y + 2.45, tz); fg.add(diamond);
    dynamicSkip.add(ring);
    dynamicSkip.add(diamond);
    terminals[f] = { floor: f, pos: new THREE.Vector3(tx, y + 1.2, tz), diamond, ringMat, solved: false };

    // Clue Pedestal (inside a DIFFERENT room to reward full floor exploration!)
    const { x: cx, z: cz, text: cText } = spec.clue;
    const cPed = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.05, 12), mats.acpDark);
    cPed.position.set(cx, y + 0.525, cz); fg.add(cPed);
    const cOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.95 }));
    cOrb.position.set(cx, y + 1.38, cz); fg.add(cOrb);
    dynamicSkip.add(cOrb);
    clues[f] = { floor: f, pos: new THREE.Vector3(cx, y + 1.1, cz), text: cText, orb: cOrb };

    // Collapse ~450 static chair/desk/wall/plant meshes on this floor into ~16 draw calls!
    mergeStaticGroupByMaterial(fg, dynamicSkip);
  }

  scene.add(root);
  return { root, floorGroups, terminals, clues, roomDoors, liftSecDoors, collidersByFloor };
}
