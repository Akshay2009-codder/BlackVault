// Real-time Architectural Floor Map & Minimap Renderer
// Draws directly from floorPlan.js so the map ALWAYS matches the 3D building geometry!

import { BLDG_X0, BLDG_X1, BLDG_Z0, BLDG_Z1, HALL_BOUNDS, LIFT_LOBBY_BOUNDS, WING_SLOTS, getFloorSpec } from "./floorPlan.js";

function drawFloorMap(ctx, w, h, floorNum, playerPos, playerYaw, stateInfo, showLabels = false) {
  const spec = getFloorSpec(floorNum);
  const pad = showLabels ? 26 : 10;
  const worldW = BLDG_X1 - BLDG_X0;
  const worldD = BLDG_Z1 - BLDG_Z0;
  const scale = Math.min((w - pad * 2) / worldW, (h - pad * 2) / worldD);
  const ox = w / 2;
  const oz = h / 2;

  // Map +Z (north / lift lobby) UP on screen so directions feel intuitive!
  const toSX = (wx) => ox + wx * scale;
  const toSY = (wz) => oz - wz * scale;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(12, 13, 18, 0.92)";
  ctx.fillRect(0, 0, w, h);

  // Outer building shell outline
  ctx.strokeStyle = "#D4A84F";
  ctx.lineWidth = showLabels ? 2.2 : 1.5;
  ctx.strokeRect(toSX(BLDG_X0), toSY(BLDG_Z1), worldW * scale, worldD * scale);

  // Central Hall
  ctx.fillStyle = "rgba(44, 52, 66, 0.65)";
  ctx.fillRect(
    toSX(HALL_BOUNDS.minX),
    toSY(HALL_BOUNDS.maxZ),
    (HALL_BOUNDS.maxX - HALL_BOUNDS.minX) * scale,
    (HALL_BOUNDS.maxZ - HALL_BOUNDS.minZ) * scale
  );

  // 4 Wing Rooms (highlight visited rooms lightly)
  WING_SLOTS.forEach((s) => {
    const roomKey = `${floorNum}:${s.id}`;
    const visited = stateInfo.visitedRooms?.has(roomKey);
    const rx = toSX(s.minX), ry = toSY(s.maxZ);
    const rw = (s.maxX - s.minX) * scale, rh = (s.maxZ - s.minZ) * scale;
    ctx.fillStyle = visited ? "rgba(212, 168, 79, 0.14)" : "rgba(26, 30, 38, 0.85)";
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = "rgba(242, 237, 228, 0.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(rx, ry, rw, rh);

    // Room doorway gap marker
    const doorOpen = stateInfo.openDoors?.has(roomKey);
    ctx.fillStyle = doorOpen ? "#22C55E" : "#D4A84F";
    ctx.fillRect(toSX(s.doorX) - 2.5, toSY(s.doorZ) - 6, 5, 12);

    if (showLabels) {
      ctx.fillStyle = "#F2EDE4";
      ctx.font = "600 11px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(spec.rooms[s.id]?.name || s.id, rx + rw / 2, ry + rh / 2 + 4);
    }
  });

  // Dedicated Lift Lobby + Security Door indicator
  const liftUnlocked = stateInfo.solvedFloors?.has(floorNum);
  const lx = toSX(LIFT_LOBBY_BOUNDS.minX), ly = toSY(LIFT_LOBBY_BOUNDS.maxZ);
  const lw = (LIFT_LOBBY_BOUNDS.maxX - LIFT_LOBBY_BOUNDS.minX) * scale;
  const lh = (LIFT_LOBBY_BOUNDS.maxZ - LIFT_LOBBY_BOUNDS.minZ) * scale;
  ctx.fillStyle = liftUnlocked ? "rgba(34, 197, 94, 0.18)" : "rgba(176, 48, 96, 0.22)";
  ctx.fillRect(lx, ly, lw, lh);
  ctx.strokeStyle = liftUnlocked ? "#22C55E" : "#F43F5E";
  ctx.lineWidth = 1.6;
  ctx.strokeRect(lx, ly, lw, lh);

  // Separate Security Door line across Lift Lobby entrance
  ctx.strokeStyle = liftUnlocked ? "#22C55E" : "#F43F5E";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(toSX(-3.4), toSY(LIFT_LOBBY_BOUNDS.minZ));
  ctx.lineTo(toSX(3.4), toSY(LIFT_LOBBY_BOUNDS.minZ));
  ctx.stroke();

  if (showLabels) {
    ctx.fillStyle = liftUnlocked ? "#22C55E" : "#FB7185";
    ctx.font = "bold 11px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(liftUnlocked ? "LIFT (OPEN)" : "LIFT (LOCKED)", lx + lw / 2, ly + lh / 2 + 4);

    ctx.fillStyle = "rgba(242,237,228,0.65)";
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.fillText(spec.hallName.toUpperCase(), ox, toSY(-3));
  }

  // Puzzle Terminal Marker
  const termSolved = stateInfo.solvedFloors?.has(floorNum);
  const tx = toSX(spec.terminal.x), ty = toSY(spec.terminal.z);
  ctx.fillStyle = termSolved ? "#22C55E" : "#FFD400";
  ctx.beginPath(); ctx.arc(tx, ty, showLabels ? 6 : 4, 0, Math.PI * 2); ctx.fill();
  if (showLabels) {
    ctx.fillStyle = "#FFD400";
    ctx.font = "bold 10px 'JetBrains Mono', monospace";
    ctx.fillText(termSolved ? "SOLVED" : "PUZZLE", tx, ty - 10);
  }

  // Clue Marker
  const cx = toSX(spec.clue.x), cy = toSY(spec.clue.z);
  ctx.fillStyle = "#38BDF8";
  ctx.beginPath(); ctx.arc(cx, cy, showLabels ? 4.5 : 3, 0, Math.PI * 2); ctx.fill();
  if (showLabels) {
    ctx.fillStyle = "#38BDF8";
    ctx.font = "10px 'JetBrains Mono', monospace";
    ctx.fillText("CLUE", cx, cy - 8);
  }

  // Live Player Position & Heading Arrow
  const px = toSX(playerPos.x), py = toSY(playerPos.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(playerYaw);
  ctx.fillStyle = "#FFD400";
  ctx.strokeStyle = "#0E0E0E";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -(showLabels ? 9 : 7));
  ctx.lineTo(showLabels ? 6 : 4.5, showLabels ? 6 : 4.5);
  ctx.lineTo(0, showLabels ? 2 : 1.5);
  ctx.lineTo(-(showLabels ? 6 : 4.5), showLabels ? 6 : 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function updateFloorMaps(miniCanvas, fullCanvas, floorNum, playerPos, playerYaw, stateInfo) {
  if (miniCanvas) {
    const ctx = miniCanvas.getContext("2d");
    if (ctx) drawFloorMap(ctx, miniCanvas.width, miniCanvas.height, floorNum, playerPos, playerYaw, stateInfo, false);
  }
  if (fullCanvas && !fullCanvas.closest(".hidden")) {
    const ctx = fullCanvas.getContext("2d");
    if (ctx) drawFloorMap(ctx, fullCanvas.width, fullCanvas.height, floorNum, playerPos, playerYaw, stateInfo, true);
  }
}
