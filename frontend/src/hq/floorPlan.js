// Single source of truth for the 5-Floor Kestrel Dynamics HQ architectural layout.
// Used by BOTH the 3D interior builder (interiors.js) AND the live architectural
// minimap / full floor-map overlay (minimap.js) so the map ALWAYS matches the 3D building.

export const FLOOR_COUNT = 5;
export const FLOOR_H = 5.6;
export const BLDG_X0 = -26;
export const BLDG_X1 = 26;
export const BLDG_Z0 = -18;
export const BLDG_Z1 = 20;
export const ROOF_Y = FLOOR_COUNT * FLOOR_H; // 28.0m

export const HALL_BOUNDS = { minX: -7, maxX: 7, minZ: -17.4, maxZ: 10.6 };
export const LIFT_LOBBY_BOUNDS = { minX: -6, maxX: 6, minZ: 10.6, maxZ: 19.2 };

// 4 accessible wing rooms per floor (real walls, framed 3.8m doorway openings, doors opened with [E])
export const WING_SLOTS = [
  { id: "sw", minX: -25.4, maxX: -7, minZ: -17.2, maxZ: -1.6, doorX: -7, doorZ: -9.4, side: "west" },
  { id: "nw", minX: -25.4, maxX: -7, minZ: -1.6,  maxZ: 14.8, doorX: -7, doorZ: 6.6,  side: "west" },
  { id: "se", minX: 7,     maxX: 25.4, minZ: -17.2, maxZ: -1.6, doorX: 7,  doorZ: -9.4, side: "east" },
  { id: "ne", minX: 7,     maxX: 25.4, minZ: -1.6,  maxZ: 14.8, doorX: 7,  doorZ: 6.6,  side: "east" },
];

// 5 floors ordered 1..5 (player STARTS on Floor 5 and unlocks downward: 5 -> 4 -> 3 -> 2 -> 1)
export const FLOORS_SPEC = [
  {
    floor: 1,
    code: "1F",
    dept: "Reception & Corporate Ops",
    hallName: "Main Reception Lobby",
    accent: "#D4A84F",
    wallTone: "#E4DFD5",
    puzzleId: "access_id",
    puzzleName: "Company Access & ID Challenge",
    terminal: { x: -15.6, z: 6.6, room: "nw" },
    clue: { x: 16.5, z: -9.4, room: "se", text: "BADGE LOG: Reception code uses D1=2, D2=4, D3=8, D4=1 (check 1F Admin Terminal)." },
    rooms: {
      sw: { name: "Waiting Lounge", kind: "lounge" },
      nw: { name: "Administration Office", kind: "office" },
      se: { name: "Meeting Room", kind: "conference" },
      ne: { name: "Security Desk", kind: "security" },
    },
  },
  {
    floor: 2,
    code: "2F",
    dept: "Software Development",
    hallName: "Dev Atrium Corridor",
    accent: "#14B8A6",
    wallTone: "#DCE3E8",
    puzzleId: "code_logic",
    puzzleName: "Programming Logic Challenge",
    terminal: { x: 15.6, z: -9.4, room: "se" },
    clue: { x: -16.5, z: 6.6, room: "nw", text: "SPRINT NOTE: In the Python filter loop, skip None BEFORE indexing row['salary']." },
    rooms: {
      sw: { name: "Development Workspace", kind: "workspace" },
      nw: { name: "Project Management", kind: "office" },
      se: { name: "Software Testing Lab", kind: "lab" },
      ne: { name: "Collaboration Room", kind: "lounge" },
    },
  },
  {
    floor: 3,
    code: "3F",
    dept: "AI & Data Research",
    hallName: "Research Gallery Hall",
    accent: "#B03060",
    wallTone: "#E2DEE3",
    puzzleId: "data_pattern",
    puzzleName: "Data Analysis & Pattern",
    terminal: { x: -15.6, z: 6.6, room: "nw" },
    clue: { x: 16.5, z: -9.4, room: "se", text: "RESEARCH LOG: Matrix increases by +3 across each row and +4 down each column." },
    rooms: {
      sw: { name: "AI Research Lab", kind: "workspace" },
      nw: { name: "Machine Learning Lab", kind: "lab" },
      se: { name: "Data Analysis Room", kind: "analytics" },
      ne: { name: "Research Conference", kind: "conference" },
    },
  },
  {
    floor: 4,
    code: "4F",
    dept: "Cybersecurity & Servers",
    hallName: "Security Ops Corridor",
    accent: "#B91C1C",
    wallTone: "#3A3E48",
    puzzleId: "cyber_logic",
    puzzleName: "Cybersecurity Logic Challenge",
    terminal: { x: 15.6, z: -9.4, room: "se" },
    clue: { x: -16.5, z: -9.4, room: "sw", text: "FIREWALL MEMO: Relay A and D must stay ON while Relay B stays OFF." },
    rooms: {
      sw: { name: "Server Room", kind: "servers" },
      nw: { name: "Network Administration", kind: "servers" },
      se: { name: "Security Ops Centre", kind: "workspace" },
      ne: { name: "Technical Operations", kind: "lab" },
    },
  },
  {
    floor: 5,
    code: "5F",
    dept: "Executive & Master Control",
    hallName: "Executive Atrium Hall",
    accent: "#FFD400",
    wallTone: "#E6E0D4",
    puzzleId: "master_ctrl",
    puzzleName: "Final Master Challenge",
    terminal: { x: -15.6, z: 6.6, room: "nw" },
    clue: { x: 16.5, z: -9.4, room: "se", text: "EXEC BRIEF: Target core calibration is 50 / 75 / 25 with checksum KD-91." },
    rooms: {
      sw: { name: "Executive Office", kind: "executive" },
      nw: { name: "Master Control Room", kind: "analytics" },
      se: { name: "Board Meeting Room", kind: "conference" },
      ne: { name: "Private Lounge", kind: "lounge" },
    },
  },
];

export function getFloorSpec(floorNum) {
  return FLOORS_SPEC.find((f) => f.floor === floorNum) || FLOORS_SPEC[4];
}

export function getRoomNameAt(floorNum, x, z) {
  const spec = getFloorSpec(floorNum);
  if (z >= LIFT_LOBBY_BOUNDS.minZ && x >= LIFT_LOBBY_BOUNDS.minX && x <= LIFT_LOBBY_BOUNDS.maxX) {
    return "Lift Lobby";
  }
  for (const s of WING_SLOTS) {
    if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
      return spec.rooms[s.id]?.name || "Room";
    }
  }
  return spec.hallName;
}
