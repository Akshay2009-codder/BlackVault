// Corporate Data Heist — Shared Architectural & Gameplay Constants
// Circular HQ geometry (Ground Lobby + Floors 1–4 + Rooftop Helipad)

export const API_BASE =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
    ? "http://localhost:8000"
    : "";

export const SAVE_KEY = "bv_heist_save_v1";
export const SETTINGS_KEY = "bv_heist_settings_v1";

// Circular building footprint
export const OUTER_R = 23.0;          // Interior playable ring outer radius
export const SHELL_R = 23.6;          // Exterior facade glass/concrete radius
export const CORE_R = 5.4;            // Central elevator/service core radius
export const FLOOR_H = 5.4;           // Story-to-story height
export const TOTAL_STORIES = 5;       // 0=Ground, 1=Exec, 2=R&D, 3=AI, 4=Security
export const ROOF_Y = TOTAL_STORIES * FLOOR_H; // 27.0m

export const ELEVATOR_POS = { x: 0, z: -(CORE_R + 1.15) }; // North-facing? Wait: Z- is south/front entrance!
// Let's keep Z- = SOUTH (Front main entrance & extraction boulevard), Z+ = NORTH (Rear)
export const ENTRANCE_Z = -SHELL_R;
export const EXTRACTION_SUV_POS = { x: 0, y: 0, z: -41.5 };

export const TEAM_MEMBERS = [
  {
    id: "aria",
    name: "Aria Chen",
    callsign: "SPECTRE-1",
    role: "Field Infiltrator (You)",
    bio: "Lead stealth operative. Carries the neural-link extraction drive.",
    accent: "#F59E0B",
    coatHex: "#E08E1B",
    pantsHex: "#B4690E",
    trimHex: "#FBBF24",
    skinHex: "#E3B896",
    hairHex: "#171416",
    gear: "visor",
    hairStyle: "ponytail",
  },
  {
    id: "marcus",
    name: "Marcus Cole",
    callsign: "CIPHER",
    role: "Technical Specialist",
    bio: "Python & ML architect. Guides elevator authentication bypasses.",
    accent: "#38BDF8",
    coatHex: "#0EA5E9",
    pantsHex: "#0284C7",
    trimHex: "#7DD3FC",
    skinHex: "#8B5E3C",
    hairHex: "#121010",
    gear: "glasses",
    hairStyle: "short",
  },
  {
    id: "elena",
    name: "Elena Vance",
    callsign: "WARD",
    role: "Security Specialist",
    bio: "Former counter-intel officer. Tracks guard patrols & alarms.",
    accent: "#F43F5E",
    coatHex: "#E11D48",
    pantsHex: "#9F1239",
    trimHex: "#FDA4AF",
    skinHex: "#ECC5A8",
    hairHex: "#2E1C14",
    gear: "headset",
    hairStyle: "bob",
  },
  {
    id: "devon",
    name: "Devon Brooks",
    callsign: "EXFIL-4",
    role: "Extraction Specialist",
    bio: "Wheelman standing by in the armored SUV on the south plaza.",
    accent: "#22C55E",
    coatHex: "#16A34A",
    pantsHex: "#15803D",
    trimHex: "#86EFAC",
    skinHex: "#6E472D",
    hairHex: "#141212",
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
    brief: "Run south through the lobby to Devon's extraction SUV!",
  },
  1: {
    id: 1,
    code: "01",
    name: "Executive Office Floor",
    theme: "executive",
    accent: "#D4A84F",
    dataTarget: 3,
    doorType: "classification",
    challengeId: "preprocessing",
    spawn: { x: 0, z: -13.6, yaw: 0 },
    elevatorPos: { x: 0, z: CORE_R + 1.4 },
    brief: "Infiltrate executive cabins, extract 3 files, then authenticate the elevator.",
    dataNodes: [
      { id: "f1_d1", label: "Boardroom Financial Ledger",  x: -14.8, z: -6.5,  rot: 0.4 },
      { id: "f1_d2", label: "CEO Encrypted Workstation",   x:  15.2, z:  1.2,  rot: -1.4 },
      { id: "f1_d3", label: "Reception Access Manifest",   x:  -9.8, z: 12.6,  rot: 2.3 },
    ],
    guards: [
      {
        name: "Guard 1-A",
        speed: 2.35,
        chaseSpeed: 5.3,
        fovDeg: 58,
        range: 11.5,
        route: [
          { x:  11.5, z:  10.5, pause: 1.4, look: -0.4 },
          { x: -11.5, z:  10.5, pause: 1.4, look: 2.6 },
          { x: -11.5, z: -11.0, pause: 1.4, look: 2.8 },
          { x:  11.5, z: -11.0, pause: 1.4, look: -0.2 },
        ],
      },
      {
        name: "Guard 1-B",
        speed: 2.2,
        chaseSpeed: 5.15,
        fovDeg: 56,
        range: 11.0,
        route: [
          { x:   6.8, z: 14.5, pause: 1.5, look: 0.2 },
          { x:  -6.8, z: 14.5, pause: 1.5, look: -0.4 },
          { x: -16.5, z:  8.5, pause: 1.4, look: 1.4 },
          { x:  16.5, z: -6.0, pause: 1.4, look: 1.5 },
        ],
      },
    ],
  },
  2: {
    id: 2,
    code: "02",
    name: "Research & Development Floor",
    theme: "rd",
    accent: "#14B8A6",
    dataTarget: 4,
    doorType: "regression",
    challengeId: "numpy_ops",
    spawn: { x: 0, z: 10.6, yaw: Math.PI },
    elevatorPos: { x: 0, z: CORE_R + 1.4 },
    brief: "Collect 4 R&D lab telemetry archives and pass the NumPy elevator gate.",
    dataNodes: [
      { id: "f2_d1", label: "Optics Prototype Terminal",  x: -16.8, z: -2.5, rot: 1.4 },
      { id: "f2_d2", label: "Sensor Calibration Console", x: -10.5, z: -14.2, rot: 0.5 },
      { id: "f2_d3", label: "Materials Spec Server",      x:  15.6, z: -8.0, rot: -0.9 },
      { id: "f2_d4", label: "Bio-Neural Test Bench",      x:  14.2, z: 10.8, rot: -2.2 },
    ],
    guards: [
      {
        name: "Guard 2-A",
        speed: 2.6,
        chaseSpeed: 5.55,
        fovDeg: 60,
        range: 12.5,
        route: [
          { x: -12.0, z: -12.5, pause: 1.2, look: 0.5 },
          { x: -17.5, z:   1.5, pause: 1.2, look: 1.2 },
          { x: -10.5, z:  12.0, pause: 1.2, look: 2.6 },
          { x:   0.0, z:  -14.5, pause: 1.2, look: 3.1 },
        ],
      },
      {
        name: "Guard 2-B",
        speed: 2.55,
        chaseSpeed: 5.45,
        fovDeg: 60,
        range: 12.5,
        route: [
          { x:  12.0, z:  12.0, pause: 1.2, look: -2.5 },
          { x:  17.5, z:  -2.0, pause: 1.2, look: -1.4 },
          { x:  11.0, z: -12.5, pause: 1.2, look: -0.3 },
          { x:   9.0, z:   8.0, pause: 1.2, look: 2.8 },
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
    elevatorPos: { x: 0, z: CORE_R + 1.4 },
    brief: "Extract 4 AI model weights & datasets, then clear the Pandas authentication check.",
    dataNodes: [
      { id: "f3_d1", label: "Model Weights Cluster A",    x: -17.0, z:  5.5, rot: 1.8 },
      { id: "f3_d2", label: "Training Pipeline Manifest", x: -13.2, z: -12.2, rot: 0.7 },
      { id: "f3_d3", label: "Forecasting Engine Output",  x:  13.5, z: -11.5, rot: -0.7 },
      { id: "f3_d4", label: "Vector Index Snapshot",      x:  16.8, z:  6.0, rot: -1.8 },
    ],
    guards: [
      {
        name: "Guard 3-A",
        speed: 2.8,
        chaseSpeed: 5.8,
        fovDeg: 62,
        range: 13.0,
        route: [
          { x: -15.0, z: -9.0, pause: 1.1, look: 0.7 },
          { x:   0.0, z: -16.2, pause: 1.1, look: 0.0 },
          { x: -10.2, z: -1.0, pause: 1.1, look: -1.5 },
          { x: -15.8, z:  9.5, pause: 1.1, look: 2.2 },
        ],
      },
      {
        name: "Guard 3-B",
        speed: 2.8,
        chaseSpeed: 5.75,
        fovDeg: 62,
        range: 13.0,
        route: [
          { x:  15.0, z: -9.0, pause: 1.1, look: -0.7 },
          { x:  10.2, z: -1.0, pause: 1.1, look: 1.5 },
          { x:  15.8, z:  9.5, pause: 1.1, look: -2.2 },
          { x:  18.0, z: -1.0, pause: 1.1, look: -1.5 },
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
    elevatorPos: { x: 0, z: CORE_R + 1.4 },
    brief: "Breach the main server core, pull 4 master shards, clear ML + Evaluation locks!",
    dataNodes: [
      { id: "f4_d1", label: "Core Encryption Keys",       x: -16.2, z: -1.0, rot: 1.5 },
      { id: "f4_d2", label: "Global Client Archive",      x:  16.2, z: -1.0, rot: -1.5 },
      { id: "f4_d3", label: "Audit Trail Database",       x:   0.0, z: -16.4, rot: 0.0 },
      { id: "f4_d4", label: "SOC Override Drive",         x:  -9.6, z:  13.2, rot: 2.6 },
    ],
    guards: [
      {
        name: "Guard 4-A",
        speed: 3.0,
        chaseSpeed: 6.05,
        fovDeg: 64,
        range: 13.5,
        route: [
          { x: -13.5, z: -11.5, pause: 0.9, look: 0.6 },
          { x:   0.0, z: -11.0, pause: 0.9, look: 0.0 },
          { x: -10.0, z:  6.0, pause: 0.9, look: -2.1 },
          { x: -18.5, z: -6.5, pause: 0.9, look: 1.0 },
        ],
      },
      {
        name: "Guard 4-B",
        speed: 3.0,
        chaseSpeed: 6.0,
        fovDeg: 64,
        range: 13.5,
        route: [
          { x:  13.5, z: -11.5, pause: 0.9, look: -0.6 },
          { x:  18.5, z: -6.5, pause: 0.9, look: -1.0 },
          { x:  10.0, z:  6.0, pause: 0.9, look: 2.1 },
          { x:  13.5, z:  11.5, pause: 0.9, look: -2.5 },
        ],
      },
    ],
  },
};

export const FLOOR_ORDER = [1, 2, 3, 4];
export const TOTAL_DATA_COUNT = FLOOR_ORDER.reduce((sum, f) => sum + FLOOR_DEFS[f].dataTarget, 0);
