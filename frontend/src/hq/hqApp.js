// Kestrel Dynamics HQ — BlackVault 5-Floor Corporate Tower (Three.js)
// - Smooth camera-only cinematic flyover SHOT (NO drone model!)
// - Real Monaco Python coding panel to unlock each floor's Lift Security Door
// - 5 fully explorable floors (5F -> 4F -> 3F -> 2F -> 1F), 4 rooms + hall + lift lobby
// - Interactive [E] room doors, clue inspection, live architectural minimap [M], localStorage save

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createHQMaterials } from "./materials.js";
import { attachThreeFresnelRim } from "../pbrSynth.js";
import { BLDG_X0, BLDG_X1, BLDG_Z0, BLDG_Z1, FLOOR_COUNT, FLOOR_H, LIFT_LOBBY_BOUNDS, WING_SLOTS, getFloorSpec, getRoomNameAt } from "./floorPlan.js";
import { createDaylightSkyDome, buildBuildingExterior, buildCampusSurroundings } from "./campusAndExterior.js";
import { buildAllFloors } from "./interiors.js";
import { renderPuzzleModal } from "./puzzles.js";
import { updateFloorMaps } from "./minimap.js";

const SAVE_KEY = "bv_hq_v5_save";

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch { return null; }
}

const saved = loadSave();
const state = {
  currentFloor: saved?.currentFloor || 5,
  unlockedMinFloor: saved?.unlockedMinFloor || 5,
  solvedFloors: new Set(saved?.solvedFloors || []),
  visitedRooms: new Set(saved?.visitedRooms || []),
  openDoors: new Set(saved?.openDoors || []),
  stars: saved?.stars || {},
  introActive: true,
  introU: 0,
  introDuration: 10.5,
  paused: false,
  puzzleOpen: false,
  liftOpen: false,
  mapOpen: false,
  pos: new THREE.Vector3(0, ((saved?.currentFloor || 5) - 1) * FLOOR_H, -10.0),
  velX: 0, velZ: 0, velY: 0,
  grounded: true,
  yaw: 0, camYaw: 0, camPitch: 0.22,
  victoryTimer: 0,
  sfxMuted: false,
  sfxVol: 0.7,
};

function persistSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      currentFloor: state.currentFloor,
      unlockedMinFloor: state.unlockedMinFloor,
      solvedFloors: [...state.solvedFloors],
      visitedRooms: [...state.visitedRooms],
      openDoors: [...state.openDoors],
      stars: state.stars,
    }));
  } catch {}
}

const keys = { f: false, b: false, l: false, r: false, shift: false, jump: false };

// ── Single Clean Smooth Camera Flyover SHOT (NO drone model!) ───────────────
const ease = (x) => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;

function sampleIntroShot(u, outCam, outLook) {
  const c = Math.max(0, Math.min(1, u));
  const s = ease(c);
  const ang = -Math.PI / 2 + s * Math.PI * 2;
  const radius = 68.0;
  const centerZ = 1.0;
  const height = 20.0 + Math.sin(s * Math.PI) * 5.0;
  outCam.set(Math.cos(ang) * radius, height, centerZ + Math.sin(ang) * radius);
  outLook.set(0, 12.5, centerZ);
}

// ── Simple Web Audio Feedback ───────────────────────────────────────────────
let audioCtx = null;
function playTone(freq, dur = 0.16, type = "sine", vol = 0.1) {
  if (state.sfxMuted) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(vol * state.sfxVol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
  } catch {}
}

// ── Load Animated Crewmate Model (among_us_perfect.glb) ─────────────────────
function loadCrewmate(scene) {
  const playerRoot = new THREE.Group();
  playerRoot.position.copy(state.pos);
  scene.add(playerRoot);
  const anims = { mixer: null, actions: {}, weights: {} };
  return new Promise((resolve) => {
    new GLTFLoader().load(
      "assets/models/among_us_perfect.glb",
      (gltf) => {
        const model = gltf.scene;
        model.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            o.frustumCulled = false;
            if (o.material) attachThreeFresnelRim(THREE, o.material, 0xffd400, 2.8, 0.46);
          }
        });
        model.rotation.y = Math.PI;
        playerRoot.add(model);
        model.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(model);
        const sz = new THREE.Vector3(); b.getSize(sz);
        model.scale.setScalar(sz.y > 0.01 ? 1.66 / sz.y : 1.0);
        model.updateMatrixWorld(true);
        const b2 = new THREE.Box3().setFromObject(model);
        const c = new THREE.Vector3(); b2.getCenter(c);
        model.position.set(-c.x, -b2.min.y, -c.z);

        anims.mixer = new THREE.AnimationMixer(model);
        gltf.animations.forEach((clip) => {
          const n = clip.name.toLowerCase();
          const k = n.includes("walk") ? "walk" : n.includes("run") ? "run" : n.includes("jump") ? "jump" : n.includes("victory") ? "victory" : "idle";
          const a = anims.mixer.clipAction(clip); a.play(); a.setEffectiveWeight(k === "idle" ? 1 : 0);
          anims.actions[k] = a; anims.weights[k] = k === "idle" ? 1 : 0;
        });
        resolve({ playerRoot, anims });
      },
      undefined,
      () => {
        const fb = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 0.9, 8, 16), new THREE.MeshStandardMaterial({ color: 0xc51111 }));
        fb.position.y = 0.85; playerRoot.add(fb); resolve({ playerRoot, anims });
      }
    );
  });
}

(async function init() {
  const bootBar = document.getElementById("boot-bar");
  const bootPct = document.getElementById("boot-pct");
  const bootStatus = document.getElementById("boot-status");
  const bootOverlay = document.getElementById("boot-overlay");
  const setBoot = (p, m) => {
    if (bootBar) bootBar.style.transform = `scaleX(${p / 100})`;
    if (bootPct) bootPct.textContent = `${p}%`;
    if (bootStatus) bootStatus.textContent = m;
  };

  setBoot(18, "Initializing high-FPS Three.js renderer…");
  const canvas = document.getElementById("scene");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: false, powerPreference: "high-performance" });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9ec0e0);
  scene.fog = new THREE.FogExp2(0xc4d5e6, 0.0020);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.15, 620);
  scene.add(new THREE.HemisphereLight(0xd9ecff, 0x6b6458, 0.94));
  const sun = new THREE.DirectionalLight(0xfff4df, 1.9);
  sun.position.set(28, 46, -32); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 2.6;
  sun.shadow.camera.near = 6; sun.shadow.camera.far = 160;
  sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
  sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);
  scene.add(sun.target);

  // Single movable PointLight tracking active floor (5x cheaper PBR shader than 5 static lights!)
  const activeRoomLight = new THREE.PointLight(0xfff3dc, 1.35, 38, 1.5);
  const syncFloorLight = (fl) => {
    activeRoomLight.position.set(0, (fl - 1) * FLOOR_H + FLOOR_H - 0.85, 0);
    activeRoomLight.color.setHex(fl === 4 ? 0xffd2cc : 0xfff3dc);
  };
  syncFloorLight(state.currentFloor);
  scene.add(activeRoomLight);

  // Start GLB download IN PARALLEL while procedural materials & 5-floor HQ build!
  const crewmatePromise = loadCrewmate(scene);

  setBoot(42, "Building 5-floor HQ & campus…");
  const mats = createHQMaterials();
  const sky = createDaylightSkyDome();
  scene.add(sky.dome);
  const campusGrp = buildCampusSurroundings(scene, mats);
  buildBuildingExterior(scene, mats);

  setBoot(68, "Constructing & batching 20 rooms & lift lobbies…");
  const floors = buildAllFloors(scene, mats);
  const roomDoorList = Object.values(floors.roomDoors);
  const liftSecList = Object.values(floors.liftSecDoors);
  const terminalList = Object.values(floors.terminals);
  const clueList = Object.values(floors.clues);
  const syncFloorVisibility = (showAll) => {
    for (let f = 1; f <= FLOOR_COUNT; f++) {
      if (floors.floorGroups[f]) {
        floors.floorGroups[f].visible = showAll || f === state.currentFloor;
      }
    }
  };
  syncFloorVisibility(true);

  // Restore saved unlocked states & open doors
  state.solvedFloors.forEach((fl) => {
    const t = floors.terminals[fl];
    if (t) { t.solved = true; t.ringMat.color.setHex(0x22c55e); t.ringMat.emissive.setHex(0x16a34a); }
    const sec = floors.liftSecDoors[fl];
    if (sec) { sec.unlocked = true; sec.progress = 1; sec.leafL.position.x = -3.55; sec.leafR.position.x = 3.55; sec.indMat.color.setHex(0x22c55e); sec.indMat.emissive.setHex(0x16a34a); }
  });
  state.openDoors.forEach((k) => {
    const d = floors.roomDoors[k];
    if (d) { d.isOpen = true; d.progress = 1; d.leaf.position.z = d.baseZ + 3.45; }
  });

  setBoot(86, "Finalizing animated crewmate…");
  const { playerRoot, anims } = await crewmatePromise;
  renderer.shadowMap.needsUpdate = true;

  // DOM refs
  const introBar = document.getElementById("drone-intro-bar");
  const puzzleOverlay = document.getElementById("hq-puzzle-overlay");
  const liftOverlay = document.getElementById("hq-lift-overlay");
  const mapOverlay = document.getElementById("hq-map-overlay");
  const miniCanvas = document.getElementById("hq-minimap-canvas");
  const fullCanvas = document.getElementById("hq-fullmap-canvas");
  const promptEl = document.getElementById("interact-prompt");
  const hudFloorPill = document.getElementById("hud-floor-pill");
  const hudLevelEl = document.getElementById("level-label");
  const hudRoomEl = document.getElementById("hud-room-name");
  const hudStarsEl = document.getElementById("stars-total");
  const hudRemEl = document.getElementById("doors-remaining");
  const hudPctEl = document.getElementById("hud-distance");
  const banner = document.getElementById("sector-cleared-banner");
  const fpsEl = document.getElementById("fps-readout");

  const showToast = (title, desc) => {
    if (!banner) return;
    document.getElementById("cleared-title").textContent = title;
    document.getElementById("cleared-desc").textContent = desc;
    banner.classList.remove("hidden");
    clearTimeout(banner._t);
    banner._t = setTimeout(() => banner.classList.add("hidden"), 4000);
  };

  const updateHud = () => {
    const spec = getFloorSpec(state.currentFloor);
    const starsTotal = Object.values(state.stars).reduce((a, b) => a + b, 0);
    const pct = Math.round((state.solvedFloors.size / FLOOR_COUNT) * 100);
    if (hudFloorPill) hudFloorPill.textContent = spec.code;
    if (hudLevelEl) hudLevelEl.textContent = `${spec.code} · ${spec.dept}`;
    if (hudPctEl) hudPctEl.textContent = `${pct}%`;
    if (hudStarsEl) hudStarsEl.textContent = `★ ${starsTotal}/${FLOOR_COUNT * 3}`;
    if (hudRemEl) hudRemEl.textContent = state.solvedFloors.size === FLOOR_COUNT ? "HQ Cleared!" : `Floors left: ${FLOOR_COUNT - state.solvedFloors.size}`;
    document.querySelectorAll("#hud-room-track .room-seg").forEach((seg) => {
      const f = Number(seg.dataset.floor);
      seg.classList.toggle("cleared", state.solvedFloors.has(f));
      seg.classList.toggle("active", f === state.currentFloor);
    });
  };

  const startIntro = () => {
    state.introActive = true; state.introU = 0; state.paused = false;
    playerRoot.visible = true;
    syncFloorVisibility(true);
    renderer.shadowMap.needsUpdate = true;
    document.body.classList.add("drone-active");
    introBar?.classList.remove("hidden");
    document.getElementById("pause-menu")?.classList.add("hidden");
  };

  const finishIntro = () => {
    if (!state.introActive) return;
    state.introActive = false; state.introU = 1;
    playerRoot.visible = true;
    syncFloorVisibility(false);
    syncFloorLight(state.currentFloor);
    renderer.shadowMap.needsUpdate = true;
    document.body.classList.remove("drone-active");
    introBar?.classList.add("hidden");
    state.pos.set(0, (state.currentFloor - 1) * FLOOR_H, -10.0);
    state.velX = 0; state.velZ = 0; state.velY = 0; state.grounded = true;
    state.yaw = 0; state.camYaw = 0; state.camPitch = 0.22;
    playerRoot.position.copy(state.pos);
    updateHud();
    const spec = getFloorSpec(state.currentFloor);
    showToast(`${spec.code} · ${spec.dept}`, "Explore rooms ([E] doors), find the clue, and solve the terminal puzzle.");
  };

  const travelToFloor = (targetFloor) => {
    if (targetFloor < state.unlockedMinFloor) {
      playTone(180, 0.22, "sawtooth");
      showToast(`${targetFloor}F Locked`, `Solve ${state.currentFloor}F puzzle first.`);
      return;
    }
    state.currentFloor = targetFloor;
    syncFloorVisibility(false);
    syncFloorLight(targetFloor);
    renderer.shadowMap.needsUpdate = true;
    state.pos.set(0, (targetFloor - 1) * FLOOR_H, 14.2);
    state.velX = 0; state.velZ = 0; state.velY = 0; state.grounded = true;
    state.yaw = Math.PI; state.camYaw = Math.PI;
    playerRoot.position.copy(state.pos);
    persistSave();
    liftOverlay?.classList.add("hidden"); state.liftOpen = false;
    playTone(520, 0.14); setTimeout(() => playTone(740, 0.22), 110);
    updateHud();
    const spec = getFloorSpec(targetFloor);
    showToast(`Arrived at ${spec.code}`, `${spec.dept} — ${spec.puzzleName}`);
  };

  const openLiftPanel = () => {
    state.liftOpen = true;
    const list = document.getElementById("hq-lift-list");
    if (list) {
      list.innerHTML = [5,4,3,2,1].map((f) => {
        const sp = getFloorSpec(f);
        const locked = f < state.unlockedMinFloor;
        const solved = state.solvedFloors.has(f);
        const cur = f === state.currentFloor;
        const tag = solved ? "SOLVED" : cur ? "HERE" : locked ? "LOCKED" : "OPEN";
        return `<button type="button" class="lift-floor-btn ${cur?"active":""} ${locked?"is-locked":""}" data-f="${f}">
          <span class="lf-num">${sp.code}</span>
          <span class="lf-info"><strong>${sp.dept}</strong><small>${tag} · ${sp.puzzleName}</small></span>
        </button>`;
      }).join("");
      list.querySelectorAll(".lift-floor-btn").forEach((b) => b.addEventListener("click", () => travelToFloor(Number(b.dataset.f))));
    }
    liftOverlay?.classList.remove("hidden");
  };

  const openPuzzle = (floorNum) => {
    state.puzzleOpen = true;
    puzzleOverlay?.classList.remove("hidden");
    renderPuzzleModal(floorNum, puzzleOverlay, (solvedFloor, stars) => {
      state.solvedFloors.add(solvedFloor);
      state.stars[solvedFloor] = Math.max(state.stars[solvedFloor] || 0, stars);
      const t = floors.terminals[solvedFloor];
      if (t) { t.solved = true; t.ringMat.color.setHex(0x22c55e); t.ringMat.emissive.setHex(0x16a34a); }
      const sec = floors.liftSecDoors[solvedFloor];
      if (sec) { sec.unlocked = true; sec.indMat.color.setHex(0x22c55e); sec.indMat.emissive.setHex(0x16a34a); }
      if (solvedFloor - 1 >= 1) state.unlockedMinFloor = Math.min(state.unlockedMinFloor, solvedFloor - 1);
      persistSave();
      state.victoryTimer = 2.0;
      playTone(587, 0.14); setTimeout(() => playTone(880, 0.28), 110);
      puzzleOverlay?.classList.add("hidden"); state.puzzleOpen = false;
      updateHud();
      if (solvedFloor === 1) {
        showToast("KESTREL DYNAMICS HQ CLEARED!", `All 5 floors completed — ${Object.values(state.stars).reduce((a,b)=>a+b,0)} / 15 stars.`);
        setTimeout(() => document.getElementById("finale-overlay")?.classList.add("active"), 1200);
      } else {
        showToast(`${solvedFloor}F Security Door Unlocked!`, `Head to the Lift Lobby (North Hall) and press [E] to descend to ${solvedFloor - 1}F.`);
      }
    }, () => { puzzleOverlay?.classList.add("hidden"); state.puzzleOpen = false; });
  };

  const toggleMap = (force) => {
    state.mapOpen = typeof force === "boolean" ? force : !state.mapOpen;
    mapOverlay?.classList.toggle("hidden", !state.mapOpen);
    const title = document.getElementById("hq-fullmap-title");
    if (title) title.textContent = `${getFloorSpec(state.currentFloor).code} · ${getFloorSpec(state.currentFloor).dept}`;
    if (state.mapOpen) updateFloorMaps(miniCanvas, fullCanvas, state.currentFloor, state.pos, state.camYaw, state);
  };

  // Wire UI Events
  document.getElementById("drone-skip-btn")?.addEventListener("click", finishIntro);
  document.getElementById("replay-drone-btn")?.addEventListener("click", startIntro);
  document.getElementById("hq-lift-close")?.addEventListener("click", () => { liftOverlay?.classList.add("hidden"); state.liftOpen = false; });
  document.getElementById("hq-map-close")?.addEventListener("click", () => toggleMap(false));
  miniCanvas?.addEventListener("click", () => toggleMap(true));
  document.getElementById("resume-btn")?.addEventListener("click", () => { state.paused = false; document.getElementById("pause-menu")?.classList.add("hidden"); });
  document.getElementById("restart-level-btn")?.addEventListener("click", () => { localStorage.removeItem(SAVE_KEY); window.location.reload(); });
  document.getElementById("finale-back-btn")?.addEventListener("click", () => { localStorage.removeItem(SAVE_KEY); window.location.reload(); });
  document.getElementById("sfx-volume-slider")?.addEventListener("input", (e) => { state.sfxVol = Number(e.target.value); });
  const toggleMute = () => {
    state.sfxMuted = !state.sfxMuted;
    const lbl = document.querySelector("#voice-toggle-btn span");
    if (lbl) lbl.textContent = state.sfxMuted ? "MUTED" : "AUDIO";
  };
  document.getElementById("voice-toggle-btn")?.addEventListener("click", toggleMute);
  document.getElementById("pause-voice-toggle-btn")?.addEventListener("click", toggleMute);

  let dragging = false, lx = 0, ly = 0;
  canvas.addEventListener("pointerdown", (e) => {
    if (state.introActive || state.paused || state.puzzleOpen || state.liftOpen || state.mapOpen) return;
    dragging = true; lx = e.clientX; ly = e.clientY;
  });
  window.addEventListener("pointerup", () => { dragging = false; });
  window.addEventListener("pointermove", (e) => {
    if (!dragging || state.introActive || state.paused || state.puzzleOpen || state.liftOpen || state.mapOpen) return;
    state.camYaw -= (e.clientX - lx) * 0.0055;
    state.camPitch = Math.max(-0.2, Math.min(0.85, state.camPitch + (e.clientY - ly) * 0.004));
    lx = e.clientX; ly = e.clientY;
  });

  const setKey = (code, down) => {
    if (code === "KeyW" || code === "ArrowUp") keys.f = down;
    if (code === "KeyS" || code === "ArrowDown") keys.b = down;
    if (code === "KeyA" || code === "ArrowLeft") keys.l = down;
    if (code === "KeyD" || code === "ArrowRight") keys.r = down;
    if (code === "ShiftLeft" || code === "ShiftRight") keys.shift = down;
    if (code === "Space") keys.jump = down;
  };
  window.addEventListener("keyup", (e) => setKey(e.code, false));

  const getNearRoomDoor = () => {
    let best = null, bd = 3.6;
    for (let i = 0; i < roomDoorList.length; i++) {
      const d = roomDoorList[i];
      if (d.floor !== state.currentFloor) continue;
      const dist = Math.hypot(state.pos.x - d.x, state.pos.z - d.z);
      if (dist < bd) { bd = dist; best = d; }
    }
    return best;
  };

  window.addEventListener("keydown", (e) => {
    if (state.introActive) {
      if (e.code === "Space" || e.code === "Enter" || e.code === "Escape") { e.preventDefault(); finishIntro(); }
      return;
    }
    if (e.code === "KeyM" && !state.puzzleOpen && !state.liftOpen) { toggleMap(); return; }
    if (e.code === "Escape") {
      if (state.mapOpen) { toggleMap(false); return; }
      if (state.puzzleOpen) { puzzleOverlay?.classList.add("hidden"); state.puzzleOpen = false; return; }
      if (state.liftOpen) { liftOverlay?.classList.add("hidden"); state.liftOpen = false; return; }
      state.paused = !state.paused;
      document.getElementById("pause-menu")?.classList.toggle("hidden", !state.paused);
      return;
    }
    if (state.puzzleOpen || state.liftOpen || state.mapOpen || state.paused) return;
    setKey(e.code, true);
    if (e.code === "KeyE") {
      const f = state.currentFloor;
      const fy = (f - 1) * FLOOR_H;
      // 1. Terminal
      const term = floors.terminals[f];
      if (term && state.pos.distanceTo(term.pos) < 3.6) { openPuzzle(f); return; }
      // 2. Clue pedestal
      const clue = floors.clues[f];
      if (clue && state.pos.distanceTo(clue.pos) < 3.2) { playTone(620, 0.12); showToast("Clue Discovered", clue.text); return; }
      // 3. Separate Lift Security Door / Elevator Lobby
      const sec = floors.liftSecDoors[f];
      const nearSecDoor = Math.hypot(state.pos.x, state.pos.z - LIFT_LOBBY_BOUNDS.minZ) < 3.8;
      const inLiftLobby = state.pos.z >= LIFT_LOBBY_BOUNDS.minZ && Math.abs(state.pos.x) < 6;
      if (inLiftLobby || nearSecDoor) {
        if (!sec?.unlocked) {
          playTone(170, 0.22, "sawtooth");
          showToast("Security Door Locked", "Complete the Floor Challenge first.");
        } else {
          openLiftPanel();
        }
        return;
      }
      // 4. Interactive Room Door
      const rd = getNearRoomDoor();
      if (rd) {
        rd.isOpen = !rd.isOpen;
        if (rd.isOpen) state.openDoors.add(rd.key); else state.openDoors.delete(rd.key);
        persistSave();
        playTone(rd.isOpen ? 460 : 320, 0.12);
      }
      void fy;
    }
  });

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  setBoot(100, "Entering Kestrel Dynamics HQ…");
  updateHud();
  bootOverlay?.classList.add("boot-done");
  startIntro();

  const clock = new THREE.Clock();
  const tmpL = new THREE.Vector3(), tmpC = new THREE.Vector3(), tmpP = new THREE.Vector3(), tmpT = new THREE.Vector3();
  let fpsTimer = 0, frames = 0, frameCount = 0;
  let minimapTimer = 0, lastRoomText = "", lastPromptHtml = "";

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    frameCount++;
    sky.mat.uniforms.uTime.value = t;

    // Zero-allocation door & prop animation loops
    for (let i = 0; i < roomDoorList.length; i++) {
      const d = roomDoorList[i];
      if (!state.introActive && d.floor !== state.currentFloor) continue;
      const target = d.isOpen ? 1 : 0;
      if (Math.abs(d.progress - target) > 0.005) {
        d.progress += (target - d.progress) * Math.min(1, dt * 7);
        d.leaf.position.z = d.baseZ + d.progress * 3.45;
      }
    }
    for (let i = 0; i < liftSecList.length; i++) {
      const sd = liftSecList[i];
      if (!state.introActive && sd.floor !== state.currentFloor) continue;
      const target = sd.unlocked ? 1 : 0;
      if (Math.abs(sd.progress - target) > 0.005) {
        sd.progress += (target - sd.progress) * Math.min(1, dt * 4.5);
        sd.leafL.position.x = -1.22 - sd.progress * 2.35;
        sd.leafR.position.x = 1.22 + sd.progress * 2.35;
      }
    }
    for (let i = 0; i < terminalList.length; i++) {
      const tm = terminalList[i];
      if (!state.introActive && tm.floor !== state.currentFloor) continue;
      tm.diamond.rotation.y += dt * 1.9;
      tm.diamond.position.y = (tm.floor - 1) * FLOOR_H + 2.45 + Math.sin(t * 2.5 + tm.floor) * 0.14;
    }
    for (let i = 0; i < clueList.length; i++) {
      const cl = clueList[i];
      if (!state.introActive && cl.floor !== state.currentFloor) continue;
      cl.orb.rotation.y += dt * 1.6;
      cl.orb.position.y = (cl.floor - 1) * FLOOR_H + 1.38 + Math.sin(t * 3.0 + cl.floor) * 0.08;
    }

    if (state.introActive) {
      state.introU += dt / state.introDuration;
      if (state.introU >= 1.0) {
        finishIntro();
      } else {
        sampleIntroShot(state.introU, tmpC, tmpL);
        camera.position.copy(tmpC);
        camera.lookAt(tmpL);
      }
    } else if (!state.paused && !state.puzzleOpen && !state.liftOpen && !state.mapOpen) {
      const f = state.currentFloor;
      const fy = (f - 1) * FLOOR_H;
      const fwd = (keys.f ? 1 : 0) - (keys.b ? 1 : 0);
      const str = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
      const speed = keys.shift ? 9.6 : 5.6;
      const sinY = Math.sin(state.camYaw), cosY = Math.cos(state.camYaw);
      const tvx = (sinY * fwd - cosY * str) * speed;
      const tvz = (cosY * fwd + sinY * str) * speed;
      const damp = 1 - Math.exp(-12 * dt);
      state.velX += (tvx - state.velX) * damp;
      state.velZ += (tvz - state.velZ) * damp;

      if (keys.jump && state.grounded) { state.velY = 7.6; state.grounded = false; }
      if (!state.grounded) {
        state.velY -= 21 * dt; state.pos.y += state.velY * dt;
        if (state.pos.y <= fy) { state.pos.y = fy; state.velY = 0; state.grounded = true; }
      } else state.pos.y = fy;

      let nx = Math.max(BLDG_X0 + 1.0, Math.min(BLDG_X1 - 1.0, state.pos.x + state.velX * dt));
      let nz = Math.max(BLDG_Z0 + 1.0, Math.min(BLDG_Z1 - 1.0, state.pos.z + state.velZ * dt));
      const cols = floors.collidersByFloor[f] || [];
      const r = 0.52;
      const isBlockedByDoor = (px, pz) => {
        // Locked Lift Security Door
        const sd = floors.liftSecDoors[f];
        if (sd && !sd.unlocked && Math.abs(px) < 2.6 && pz + r > sd.z - 0.25 && pz - r < sd.z + 0.25) return true;
        // Closed room doors
        for (const s of WING_SLOTS) {
          const rd = floors.roomDoors[`${f}:${s.id}`];
          if (rd && !rd.isOpen && Math.abs(pz - rd.z) < 1.95 && px + r > rd.x - 0.22 && px - r < rd.x + 0.22) return true;
        }
        return false;
      };
      for (const c of cols) {
        if (nx + r > c.minX && nx - r < c.maxX && state.pos.z + r > c.minZ && state.pos.z - r < c.maxZ) nx = state.pos.x;
        if (nx + r > c.minX && nx - r < c.maxX && nz + r > c.minZ && nz - r < c.maxZ) nz = state.pos.z;
      }
      if (isBlockedByDoor(nx, state.pos.z)) nx = state.pos.x;
      if (isBlockedByDoor(nx, nz)) nz = state.pos.z;
      state.pos.set(nx, state.pos.y, nz);

      // Track visited rooms for minimap & live room name indicator
      for (const s of WING_SLOTS) {
        if (nx >= s.minX && nx <= s.maxX && nz >= s.minZ && nz <= s.maxZ) {
          const rk = `${f}:${s.id}`;
          if (!state.visitedRooms.has(rk)) { state.visitedRooms.add(rk); persistSave(); }
        }
      }
      const roomText = getRoomNameAt(f, nx, nz);
      if (hudRoomEl && roomText !== lastRoomText) { lastRoomText = roomText; hudRoomEl.textContent = roomText; }

      const spd = Math.hypot(state.velX, state.velZ);
      if (spd > 0.25) {
        const ty = Math.atan2(state.velX, state.velZ);
        let d = ty - state.yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        state.yaw += d * Math.min(1, dt * 14);
        if (frameCount % 3 === 0) renderer.shadowMap.needsUpdate = true;
      } else if (!state.grounded && frameCount % 3 === 0) {
        renderer.shadowMap.needsUpdate = true;
      }
      playerRoot.position.copy(state.pos);
      playerRoot.rotation.y = state.yaw;
      sun.target.position.copy(state.pos);
      sun.position.set(state.pos.x + 28, state.pos.y + 46, state.pos.z - 32);

      if (anims.mixer) {
        let target = "idle";
        if (state.victoryTimer > 0) { state.victoryTimer -= dt; target = "victory"; }
        else if (!state.grounded) target = "jump";
        else if (spd > 7.2) target = "run";
        else if (spd > 0.3) target = "walk";
        const k = 1 - Math.exp(-12 * dt);
        for (const name of Object.keys(anims.actions)) {
          const w = (anims.weights[name] || 0) + ((name === target ? 1 : 0) - (anims.weights[name] || 0)) * k;
          anims.weights[name] = w; anims.actions[name].setEffectiveWeight(w);
        }
        anims.mixer.update(dt);
      }

      const dist = 4.6;
      tmpP.set(
        Math.max(BLDG_X0 + 0.85, Math.min(BLDG_X1 - 0.85, nx - Math.sin(state.camYaw) * dist)),
        Math.max(fy + 1.0, Math.min(fy + FLOOR_H - 0.7, state.pos.y + 2.2 + Math.sin(state.camPitch) * 1.8)),
        Math.max(BLDG_Z0 + 0.85, Math.min(BLDG_Z1 - 0.85, nz - Math.cos(state.camYaw) * dist))
      );
      camera.position.lerp(tmpP, Math.min(1, dt * 12));
      tmpT.set(nx, state.pos.y + 1.45, nz);
      camera.lookAt(tmpT);

      // Contextual interaction prompt
      const term = floors.terminals[f];
      const clue = floors.clues[f];
      const sec = floors.liftSecDoors[f];
      const rd = getNearRoomDoor();
      const nearSec = Math.hypot(nx, nz - LIFT_LOBBY_BOUNDS.minZ) < 3.8;
      const inLift = nz >= LIFT_LOBBY_BOUNDS.minZ && Math.abs(nx) < 6;

      let nextPrompt = "";
      if (term && state.pos.distanceTo(term.pos) < 3.6) {
        nextPrompt = `<kbd>E</kbd><span>Access Terminal (${term.solved ? "Solved" : "Puzzle"})</span>`;
      } else if (clue && state.pos.distanceTo(clue.pos) < 3.2) {
        nextPrompt = `<kbd>E</kbd><span>Inspect Clue</span>`;
      } else if (nearSec || inLift) {
        nextPrompt = sec?.unlocked ? `<kbd>E</kbd><span>Use Elevator</span>` : `<span>Complete the Floor Challenge</span>`;
      } else if (rd) {
        nextPrompt = `<kbd>E</kbd><span>${rd.isOpen ? "Close" : "Open"} ${rd.roomName}</span>`;
      }
      if (nextPrompt !== lastPromptHtml) {
        lastPromptHtml = nextPrompt;
        if (nextPrompt && promptEl) {
          promptEl.innerHTML = nextPrompt;
          promptEl.classList.remove("hidden");
        } else {
          promptEl?.classList.add("hidden");
        }
      }

      // Throttle 2D minimap redraws to ~12 Hz (full map draws immediately in toggleMap)
      minimapTimer += dt;
      if (minimapTimer >= 0.08) {
        minimapTimer = 0;
        updateFloorMaps(miniCanvas, null, f, state.pos, state.camYaw, state);
      }
    }

    if (campusGrp?.userData?.terrain) campusGrp.userData.terrain.updateCam(camera.position);
    renderer.render(scene, camera);
    frames++; fpsTimer += dt;
    if (fpsTimer >= 0.5 && fpsEl) { fpsEl.textContent = `${Math.round(frames / fpsTimer)} FPS`; frames = 0; fpsTimer = 0; }
  }

  animate();
})();
