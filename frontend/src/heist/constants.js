// Corporate Data Heist — Shared Architectural & Gameplay Constants
// Circular HQ geometry (Ground Lobby + Floors 1–4 + Rooftop Helipad + Single Rope Jali Breach)

export const API_BASE =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
    ? "http://localhost:8000"
    : "";

export const SAVE_KEY = "bv_heist_save_v1";
export const SETTINGS_KEY = "bv_heist_settings_v1";

// Distinctive ROUND (circular) corporate headquarters tower (matches BlackVault Obsidian/Paper/Yellow theme!)
export const OUTER_R = 25.0;          // Interior playable circular floor radius
export const SHELL_R = 25.6;          // Exterior curved glass curtain-wall radius
export const CORE_R = 4.6;            // Central circular elevator core radius
export const FLOOR_H = 5.4;           // Story-to-story height
export const TOTAL_STORIES = 5;       // 0=Ground, 1=Exec, 2=R&D, 3=AI, 4=Security
export const ROOF_Y = TOTAL_STORIES * FLOOR_H; // 27.0m

export const ENTRANCE_Z = -SHELL_R;
export const EXTRACTION_SUV_POS = { x: 0, y: 0, z: -43.5 };

export const TEAM_MEMBERS = [
  {
    id: "aria",
    name: "Ananya Sharma",
    callsign: "SPECTRE-1",
    role: "Lead Field Infiltrator (You)",
    bio: "Stealth lead. Unbolts the roof jali, drops the rope, and grabs 1 key data file.",
    accent: "#FFD400",
    coatHex: "#E8B90E",
    pantsHex: "#B58D05",
    trimHex: "#FFD400",
    skinHex: "#C99163",
    hairHex: "#181214",
    gear: "headset",
    hairStyle: "ponytail",
  },
  {
    id: "marcus",
    name: "Arjun Mehta",
    callsign: "CIPHER",
    role: "Technical Specialist",
    bio: "ML & systems architect. Runs Python overrides and steals team data files.",
    accent: "#38BDF8",
    coatHex: "#0284C7",
    pantsHex: "#0369A1",
    trimHex: "#7DD3FC",
    skinHex: "#B57A4A",
    hairHex: "#141010",
    gear: "glasses",
    hairStyle: "short",
  },
  {
    id: "elena",
    name: "Priya Nair",
    callsign: "WARD",
    role: "Security Specialist",
    bio: "Counter-intel lead. Tracks patrolling guards and extracts secondary archives.",
    accent: "#F43F5E",
    coatHex: "#E11D48",
    pantsHex: "#BE123C",
    trimHex: "#FDA4AF",
    skinHex: "#D19A6A",
    hairHex: "#1F1412",
    gear: "earpiece",
    hairStyle: "bob",
  },
  {
    id: "devon",
    name: "Rohan Verma",
    callsign: "EXFIL-4",
    role: "Extraction Specialist",
    bio: "Driver standing by in the armored SUV on the sunlit south boulevard.",
    accent: "#22C55E",
    coatHex: "#16A34A",
    pantsHex: "#15803D",
    trimHex: "#86EFAC",
    skinHex: "#9F6A3E",
    hairHex: "#121010",
    gear: "cap",
    hairStyle: "short",
  },
];

// Floor definitions (0 = Ground Escape, 1–4 = Playable Heist Floors)
export const FLOOR_DEFS = {
  0: {
    id: 0,
    code: "G",
    name: "Ground Floor — Lobby & Extraction",
    theme: "escape",
    accent: "#EF4444",
    dataTarget: 0,
    doorType: null,
    challengeId: null,
    spawn: { x: 0, z: 9.2, yaw: Math.PI }, // facing south (-Z) toward main doors & SUV
    elevatorPos: { x: 0, z: CORE_R + 1.4 },
    brief: "Run south through the lobby to Rohan's extraction SUV!",
  },
  1: {
    id: 1,
    code: "01",
    name: "Executive Office Floor",
    theme: "executive",
    accent: "#FFD400",
    dataTarget: 4,
    doorType: "classification",
    challengeId: "preprocessing",
    spawn: { x: 0, z: -13.6, yaw: 0 },
    elevatorPos: { x: 0, z: CORE_R + 1.6 },
    brief: "Collect 1 data file yourself — Arjun & Priya grab the other 3!",
    dataNodes: [
      { id: "f1_d1", label: "Boardroom Financial Ledger",  x: -13.8, z: -6.2, rot: 0.4,  room: "Boardroom" },
      { id: "f1_d2", label: "CEO Encrypted Workstation",   x:  13.8, z: -6.2, rot: -0.4, room: "CEO Suite" },
      { id: "f1_d3", label: "Reception Access Manifest",   x: -13.2, z:  9.8, rot: 2.3,  room: "Reception Suite" },
      { id: "f1_d4", label: "VP Operations Archive",       x:  13.2, z:  9.8, rot: -2.3, room: "Operations Lounge" },
    ],
    guards: [
      {
        name: "Guard 1-A",
        speed: 3.1,
        chaseSpeed: 5.35,
        fovDeg: 58,
        range: 12.0,
        route: [
          { x: -6.4, z:  16.5, pause: 0.1 },
          { x: -6.4, z: -14.0, pause: 0.1 },
          { x:  6.4, z: -14.0, pause: 0.1 },
          { x:  6.4, z:  16.5, pause: 0.1 },
        ],
      },
      {
        name: "Guard 1-B",
        speed: 3.0,
        chaseSpeed: 5.2,
        fovDeg: 56,
        range: 11.5,
        route: [
          { x:  20.4, z:  -6.0, pause: 0.1 },
          { x:  20.4, z:   6.0, pause: 0.1 },
          { x:  16.2, z:  16.4, pause: 0.1 },
          { x:   0.0, z:  21.4, pause: 0.1 },
          { x: -16.2, z:  16.4, pause: 0.1 },
          { x: -20.4, z:   6.0, pause: 0.1 },
          { x: -20.4, z:  -6.0, pause: 0.1 },
          { x: -16.2, z: -14.5, pause: 0.1 },
          { x:   0.0, z: -19.2, pause: 0.1 },
          { x:  16.2, z: -14.5, pause: 0.1 },
        ],
      },
    ],
  },
  2: {
    id: 2,
    code: "02",
    name: "Research & Development Floor",
    theme: "rd",
    accent: "#F59E0B",
    dataTarget: 4,
    doorType: "regression",
    challengeId: "numpy_ops",
    spawn: { x: 0, z: 10.6, yaw: Math.PI },
    elevatorPos: { x: 0, z: CORE_R + 1.6 },
    brief: "Collect 1 R&D archive yourself while your team grabs the other 3.",
    dataNodes: [
      { id: "f2_d1", label: "Optics Prototype Terminal",  x: -13.8, z: -6.2, rot: 0.4,  room: "Optics Lab" },
      { id: "f2_d2", label: "Materials Spec Server",      x:  13.8, z: -6.2, rot: -0.4, room: "Materials Lab" },
      { id: "f2_d3", label: "Sensor Calibration Console", x: -13.2, z:  9.8, rot: 2.3,  room: "Sensor Bay" },
      { id: "f2_d4", label: "Bio-Neural Test Bench",      x:  13.2, z:  9.8, rot: -2.3, room: "Bio-Neural Bench" },
    ],
    guards: [
      {
        name: "Guard 2-A",
        speed: 3.3,
        chaseSpeed: 5.6,
        fovDeg: 60,
        range: 12.5,
        route: [
          { x:  -6.4, z: -14.0, pause: 0.08 },
          { x:  -6.4, z:  16.5, pause: 0.08 },
          { x: -16.2, z:  16.4, pause: 0.08 },
          { x: -20.4, z:   6.0, pause: 0.08 },
          { x: -20.4, z:  -6.0, pause: 0.08 },
          { x: -16.2, z: -14.5, pause: 0.08 },
        ],
      },
      {
        name: "Guard 2-B",
        speed: 3.25,
        chaseSpeed: 5.5,
        fovDeg: 60,
        range: 12.5,
        route: [
          { x:  6.4, z:  16.5, pause: 0.08 },
          { x:  6.4, z: -14.0, pause: 0.08 },
          { x: 16.2, z: -14.5, pause: 0.08 },
          { x: 20.4, z:  -6.0, pause: 0.08 },
          { x: 20.4, z:   6.0, pause: 0.08 },
          { x: 16.2, z:  16.4, pause: 0.08 },
        ],
      },
    ],
  },
  3: {
    id: 3,
    code: "03",
    name: "Data Science & AI Department",
    theme: "ai",
    accent: "#38BDF8",
    dataTarget: 4,
    doorType: "clustering",
    challengeId: "pandas_filter",
    spawn: { x: 0, z: 10.6, yaw: Math.PI },
    elevatorPos: { x: 0, z: CORE_R + 1.6 },
    brief: "Collect 1 AI dataset yourself while Arjun & Priya pull the other 3.",
    dataNodes: [
      { id: "f3_d1", label: "Model Weights Cluster A",    x: -13.8, z: -6.2, rot: 0.4,  room: "Neural Lab" },
      { id: "f3_d2", label: "Forecasting Engine Output",  x:  13.8, z: -6.2, rot: -0.4, room: "Forecast Bay" },
      { id: "f3_d3", label: "Training Pipeline Manifest", x: -13.2, z:  9.8, rot: 2.3,  room: "Training Pipeline" },
      { id: "f3_d4", label: "Vector Index Snapshot",      x:  13.2, z:  9.8, rot: -2.3, room: "Vector Studio" },
    ],
    guards: [
      {
        name: "Guard 3-A",
        speed: 3.45,
        chaseSpeed: 5.8,
        fovDeg: 62,
        range: 13.0,
        route: [
          { x: -6.4, z: -14.0, pause: 0.08 },
          { x:  6.4, z: -14.0, pause: 0.08 },
          { x:  6.4, z:  16.5, pause: 0.08 },
          { x: -6.4, z:  16.5, pause: 0.08 },
        ],
      },
      {
        name: "Guard 3-B",
        speed: 3.35,
        chaseSpeed: 5.75,
        fovDeg: 62,
        range: 13.0,
        route: [
          { x: -20.4, z:  -6.0, pause: 0.08 },
          { x: -16.2, z: -14.5, pause: 0.08 },
          { x:   0.0, z: -19.2, pause: 0.08 },
          { x:  16.2, z: -14.5, pause: 0.08 },
          { x:  20.4, z:  -6.0, pause: 0.08 },
          { x:  20.4, z:   6.0, pause: 0.08 },
          { x:  16.2, z:  16.4, pause: 0.08 },
          { x:   0.0, z:  21.4, pause: 0.08 },
          { x: -16.2, z:  16.4, pause: 0.08 },
          { x: -20.4, z:   6.0, pause: 0.08 },
        ],
      },
    ],
  },
  4: {
    id: 4,
    code: "04",
    name: "Central Data & Security Floor",
    theme: "security",
    accent: "#F43F5E",
    dataTarget: 4,
    doorType: "anomaly",
    challengeId: "ml_classification",
    bonusChallengeId: "model_evaluation", // Vault lockdown override right after Challenge 4!
    spawn: { x: 0, z: 10.6, yaw: Math.PI },
    elevatorPos: { x: 0, z: CORE_R + 1.6 },
    brief: "Pull 1 master shard yourself — squad grabs the rest! Then clear both locks.",
    dataNodes: [
      { id: "f4_d1", label: "Core Encryption Keys",       x: -13.8, z: -6.2, rot: 0.4,  room: "Encryption Vault" },
      { id: "f4_d2", label: "Global Client Archive",      x:  13.8, z: -6.2, rot: -0.4, room: "Global Client Core" },
      { id: "f4_d3", label: "Audit Trail Database",       x: -13.2, z:  9.8, rot: 2.3,  room: "Audit Archive" },
      { id: "f4_d4", label: "SOC Override Drive",         x:  13.2, z:  9.8, rot: -2.3, room: "SOC Command Suite" },
    ],
    guards: [
      {
        name: "Guard 4-A",
        speed: 3.55,
        chaseSpeed: 6.0,
        fovDeg: 62,
        range: 13.0,
        route: [
          { x:  -6.4, z: -14.0, pause: 0.08 },
          { x: -16.2, z: -14.5, pause: 0.08 },
          { x: -20.4, z:  -6.0, pause: 0.08 },
          { x: -20.4, z:   6.0, pause: 0.08 },
          { x: -16.2, z:  16.4, pause: 0.08 },
          { x:  -6.4, z:  16.5, pause: 0.08 },
        ],
      },
      {
        name: "Guard 4-B",
        speed: 3.5,
        chaseSpeed: 5.95,
        fovDeg: 62,
        range: 13.0,
        route: [
          { x:  16.2, z: -14.5, pause: 0.08 },
          { x:  20.4, z:  -6.0, pause: 0.08 },
          { x:  20.4, z:   6.0, pause: 0.08 },
          { x:  16.2, z:  16.4, pause: 0.08 },
          { x:   6.4, z:  16.5, pause: 0.08 },
          { x:   6.4, z: -14.0, pause: 0.08 },
        ],
      },
    ],
  },
};

export const FLOOR_ORDER = [4, 3, 2, 1]; // Start at TOP Floor (04) and descend!
export const TOTAL_DATA_COUNT = FLOOR_ORDER.reduce((sum, f) => sum + FLOOR_DEFS[f].dataTarget, 0);
