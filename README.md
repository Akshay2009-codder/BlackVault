<div align="center">

<img src="frontend/assets/brand/blackvault-logo.svg" alt="BlackVault Mascot Logo" width="112" />

# BLACKVAULT

### **Learn ML · Solve Puzzles · Escape.**

**Escape a 3D AI Research Tower by writing real Python & Machine Learning code inside an embedded Monaco IDE.**

<p>
  <a href="https://blackvault-nu-seven.vercel.app"><img src="https://img.shields.io/badge/LIVE_DEMO-blackvault--nu--seven.vercel.app-FFD400?style=for-the-badge&logo=vercel&logoColor=0E0E0E" alt="Live Demo on Vercel" /></a>
  <a href="#three-ways-to-experience-blackvault"><img src="https://img.shields.io/badge/Babylon.js-9_HQ_Edition-0E0E0E?style=for-the-badge&logo=babylondotjs&logoColor=FFD400" alt="Babylon.js 9" /></a>
  <a href="#three-ways-to-experience-blackvault"><img src="https://img.shields.io/badge/Three.js-r168_Classic-0E0E0E?style=for-the-badge&logo=threedotjs&logoColor=F2EDE4" alt="Three.js r168" /></a>
  <a href="#the-5-security-sectors"><img src="https://img.shields.io/badge/Monaco_Editor-0.45-007ACC?style=for-the-badge&logo=visualstudiocode&logoColor=white" alt="Monaco Editor 0.45" /></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/Vite-5.4-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 5.4" /></a>
  <a href="#api-reference"><img src="https://img.shields.io/badge/FastAPI-ML_Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" /></a>
  <a href="#star-rating--scoring"><img src="https://img.shields.io/badge/scikit--learn-Grading_Engine-F7931E?style=for-the-badge&logo=scikitlearn&logoColor=white" alt="scikit-learn" /></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/Git_LFS-3D_Models-24292E?style=for-the-badge&logo=git&logoColor=white" alt="Git LFS" /></a>
</p>

**[Play Live](https://blackvault-nu-seven.vercel.app)** &nbsp;·&nbsp;
**[HQ Edition (Babylon.js)](https://blackvault-nu-seven.vercel.app/babylon.html)** &nbsp;·&nbsp;
**[Classic Tower (Three.js)](https://blackvault-nu-seven.vercel.app/game.html)**

<br />

<img src="frontend/assets/brand/hero-vault.jpg" alt="BlackVault — Trapped in the Research Tower" width="100%" />

<br />

**[Experiences](#three-ways-to-experience-blackvault)** &nbsp;·&nbsp;
**[Highlights](#highlights)** &nbsp;·&nbsp;
**[Architecture](#architecture)** &nbsp;·&nbsp;
**[5 Sectors](#the-5-security-sectors)** &nbsp;·&nbsp;
**[Quick Start](#quick-start)** &nbsp;·&nbsp;
**[Controls](#controls)** &nbsp;·&nbsp;
**[API](#api-reference)** &nbsp;·&nbsp;
**[Scoring](#star-rating--scoring)** &nbsp;·&nbsp;
**[Structure](#project-structure)** &nbsp;·&nbsp;
**[Roadmap](#implementation-notes--roadmap)**

</div>

---

## Overview

**BlackVault** turns practical machine learning into a tactile, story-driven 3D escape game — with **zero checkboxes and zero algorithm dropdown shortcuts** in the live terminal flow. Explore a multi-wing **AI Research Tower**, interact with desks, chairs, whiteboards, and an espresso bar, write real Python in an embedded **Monaco code editor**, outsmart the facility's **WARDEN** security AI, and unlock five sequential blast doors to reach the Vault Cathedral and rooftop finale.

| Brand Token | Hex | Role |
| :--- | :---: | :--- |
| **Obsidian** | `#0E0E0E` | Primary dark workspace & HUD canvas |
| **Paper** | `#F2EDE4` | High-contrast display & body typography |
| **Alert Yellow** | `#FFD400` | Sector beacons, primary CTAs, active terminal focus |
| **Muted Grey** | `#6B6B6B` / `#948E84` | Secondary labels, borders & technical metadata |

> **Design Note:** Earlier drafts (`idea.md`) explored a Unity/hub-of-5-doors design. The live codebase is a **dual-engine browser game (Babylon.js 9 + Three.js r168) paired with a FastAPI + scikit-learn ML backend**, organized as a sequential **room-to-room Corporate Research Tower**.

---

## Three Ways to Experience BlackVault

| Route | Live URL | Experience | Highlights |
| :--- | :--- | :--- | :--- |
| **`/` (`index.html`)** | **[Launch Landing](https://blackvault-nu-seven.vercel.app)** | **Interactive Brand Landing Page** | Full-bleed cinema hero, interactive **Vault Map** with animated SVG schematics, live **Python Terminal Preview** with vector tests, **Star Rating Simulator** radial gauge, and live keyboard rig tester |
| **`/babylon.html`** | **[Play HQ Edition](https://blackvault-nu-seven.vercel.app/babylon.html)** | **HQ Edition *(Recommended)*** | Flagship **Babylon.js 9 PBR** AI Research Tower with full-bleed studio loading splash, coffered aurora skylight atrium, 2nd-floor skybridge, floating staircase, twilight skyline curtain walls, interactive seating/espresso/water props, **6-clip PBR animated Among Us crewmate**, static mesh batching, and Render Quality switcher |
| **`/game.html`** | **[Play Classic](https://blackvault-nu-seven.vercel.app/game.html)** | **Classic Tower Edition** | Streamlined **Three.js r168** five-room corporate tower using direct single-pass ACES Filmic rendering, rigged first-person arms, `among_us_perfect.glb` 3rd-person crewmate, drifting data motes, and rooftop finale panorama |

---

## Highlights

### 1. Flagship 3D AI Research HQ (`frontend/src/officeHQ.js`, `babylonGame.js`)
- **Grand Atrium & Vertical Scale** — Coffered `14m × 26m` glass skylight looking up into a live animated GLSL aurora shader, 2nd-floor mezzanine balconies, cantilevered glass-and-walnut skybridge, floating walnut staircase with amber under-tread LEDs, suspended brass halo chandelier, and slatted walnut entrance feature wall with glass security turnstiles.
- **5 Distinct Architectural Wings** — Recessed twilight city skyline curtain walls, warm plaster panels (`#E4DFD5`), honed terrazzo floors (`roughness: 0.36`, `metallic: 0.22`), brushed-brass wall sconces, linear ceiling light grids, floor fiddle-leaf trees, cinema-grade fluted-timber blast-door portals with biometric scanners, Room 2 & 3 **Training Telemetry Walls**, a Room 3 **Clustering Amphitheater** under a floating K-Means constellation, and a monumental Room 5 **Vault Cathedral** with 8 fluted obsidian colonnade pillars and overhead oculus.
- **Lived-In Interactive Office Props** — Command island with 4 live ML chart screens, ergonomic 5-star caster office chairs (`E` to sit/stand), leather lounge sofa, espresso bar with rising steam (`E` for **+18% sprint boost for 12s**), sparkling water dispenser, rolling ML glass whiteboards (`clean`, `gradient`, `kmeans`), printer credenzas, acoustic focus pods, and lab log plinths.
- **Zero-Grain High-FPS Engineering** — Static meshes collapsed automatically by material & zone via `mergeStaticMeshesByMaterial()`, frozen static materials (`blockMaterialDirtyMechanism`), `64px` procedural studio IBL (`RawCubeTexture`) with ceiling softbox strips, single-pass native ACES grading, player-tracking `1024px` `36m × 36m` shadow frustum refreshed every 2nd frame, distance culling on spinners/steam, and a Pause Menu **Render Quality** toggle (`Turbo 1.0x` / `Max FPS 1.35x` / `Ultra Crisp 0.85x`).

### 2. Full-PBR Animated Among Us Crewmate (`among_us_perfect.glb`)
- Built cleanly in **Blender 5.2** from a unified rigged FBX (`3,741` verts, `7,437` polys, 8 bones: `Tors`, `Left_leg`, `Left_foot`, `Right_leg`, `Right_foot`, `Backpack`, `Loops`, `Tualet`).
- **1K Packed PBR Textures** — `albedo.jpg` (`sRGB`), glTF ORM `orm.png` (glossy visor + satin suit), and `normal.png` (quilted embossing on the toilet-paper roll hat), plus Babylon.js `clearCoat` (`intensity: 0.55`, `roughness: 0.14`) and disabled frustum culling so the mesh never pops out mid-walk.
- **6 Seamless Cross-Faded Skeletal Clips** — `Idle`, `Walk` (original FBX animator stride sliced cleanly to loop without its frozen tail), forward-leaning `Run`, split `Jump`, symmetrical `Sit`, and bouncy `Victory` — paired with speed-matched stride scaling, landing squash, sprint/landing dust puffs, and camera-relative `WASD` facing verified against Babylon's `GLTFLoader` handedness.

### 3. Studio Loading Splash & Inline SVG Icon System
- **Full-Bleed Studio Loading Screen (`babylon.html`)** — Preloaded `hero-vault.jpg` under a dark architectural gradient scrim with corner cinema brackets, GPU-only cursor parallax, live sector & elapsed timer readout, single-line clickable tip switcher (`Space` / `ArrowRight`), and a full-width Alert Yellow progress rail gliding smoothly at 60–120 FPS.
- **Parallel Fast Boot** — Streams `among_us_perfect.glb` concurrently while building the 3D office HQ and defers Monaco Editor + WARDEN voice initialization via `requestIdleCallback` for instant entry into the lobby.
- **Crisp Inline SVG Icons (`frontend/src/icons.js`)** — Zero OS color emojis across the HUD, pause menu, voice controls, achievement popups, IDE console, and canvas signage (vector-drawn padlock icons in `textures.js`).

### 4. Structured Monaco Python IDE (`babylonGame.js`, `puzzleTerminal.js`)
- Embedded **Monaco Editor 0.45** (`blackvault-obsidian` theme, `Ctrl+Enter` run, auto-saved per-room drafts, textarea fallback).
- Live requirement checklist (comment-stripped so starter `# TODO` lines never false-positive), formatted dataset preview table, SVG countdown timer ring (`10:00`), progressive hints after 2 misses, and 3-trial lockout with siren & 4s cooldown.

### 5. Audio, WARDEN AI & Rooftop Finale
- **Procedural Web Audio (`ambient.js`)** — Multi-layer electrical hum, filtered server-fan noise, sub-bass drone, LFO modulation tinted per sector, and footstep/sprint SFX.
- **WARDEN Security AI (`guardVoice.js`)** — Event-keyed server dialogue pools spoken via Web `speechSynthesis` with live subtitles and mute toggle (gracefully degrades offline).
- **Rooftop Finale (`finale.js`)** — Painted night-sky victory canvas and chime after clearing Sector 05.

---

## Architecture

```mermaid
flowchart LR
    subgraph Frontend["Frontend (Vite 5.4 + Dual 3D Engines)"]
        LP["index.html + landing.js\n(Vault Map · IDE Preview · Star Sim)"]
        HQ["babylon.html + babylonGame.js\n+ officeHQ.js (Babylon.js 9 HQ)"]
        CL["game.html + main.js + world.js\n+ sceneSetup.js (Three.js r168)"]
        AU["among_us_perfect.glb\n(1K PBR · 8 Bones · 6 Clips)"]
        IDE["Monaco 0.45 Python IDE\n(Drafts · Timer · Live Checklist)"]
        FX["ambient.js · guardVoice.js\nhud.js · finale.js"]
    end

    subgraph Backend["Backend (FastAPI + scikit-learn)"]
        API["routes.py (/api/*)"]
        Guard["guard.py (WARDEN pools)"]
        Gen["generators/* & corruption.py"]
        Score["scoring.py & sandbox.py"]
        Stars["stars.py (1-3 Star Formula)"]
        DB["store.py (SQLite blackvault.db)"]
    end

    LP --> HQ
    LP --> CL
    AU --> HQ
    AU --> CL
    HQ --> IDE
    CL --> IDE
    HQ --> FX
    CL --> FX
    FX -- "GET /api/guard/line/{event}" --> API
    API --> Guard
    API -. "Ready for frontend wiring" .-> Gen
    API -. "POST /api/door/submit_code" .-> Score
    Score --> Stars
    API -. "Progress sync" .-> DB
```

- **Solid arrow:** Live HTTP fetch from `guardVoice.js` to `http://localhost:8000/api/guard/line/{event}` (optional; degrades cleanly offline).
- **Dashed arrows:** Complete backend endpoints ready for dataset generation, subprocess Python grading, weighted star scoring, and SQLite sync.

---

## The 5 Security Sectors

| Sector | Door Key | Accent | Live Browser Terminal Task | Backend ML Generator & Features | Metric | Step 3 Entry Point |
| :---: | :--- | :---: | :--- | :--- | :---: | :--- |
| **01** | `classification` | `#FFD400` | **Data Cleaning** — skip `None` rows, clamp negative salaries to `0`, strip names (`clean_data(records)`) | Binary classification (`make_classification`): `signal_freq`, `packet_size`, `latency_ms`, `jitter`, `error_rate`, `entropy` | Weighted **F1** | `predict(train_df, test_df, target_col)` |
| **02** | `regression` | `#F59E0B` | **Feature Scaling** — Min-Max normalize speeds to `[0.0, 1.0]` (`normalize_features(data)`) | Continuous regression (`make_regression`): `voltage_in`, `core_temp`, `coolant_flow`, `flux_rate`, `pressure_kpa` | **R²*** | `predict(train_df, test_df, target_col)` |
| **03** | `clustering` | `#38BDF8` | **Threat Thresholding** — classify signals `> 50` as `1`, else `0` (`classify_threats(signals, threshold)`) | 3-cluster blobs (`make_blobs`): `energy_draw`, `rf_signature`, `spectral_flux`, `phase_offset` | **Silhouette** | `cluster(feature_df)` |
| **04** | `anomaly` | `#F43F5E` | **Anomaly Detection** — filter server temps `> 80.0 °C` (`detect_temperature_spikes(temps, max_safe)`) | Gaussian normal + outliers: `packet_ratio`, `auth_fails`, `port_scans`, `payload_entropy` | **Recall** | `detect(feature_df)` |
| **05** | `mystery` | `#A855F7` | **Model Evaluation** — compute accuracy fraction (`calculate_accuracy(y_true, y_pred)`) | Randomly selects one of the 4 ML tasks above | Matches task | `predict` / `cluster` / `detect` |

### Backend Difficulty Scaling (`backend/app/levels.py`)

Levels past `3` clamp to Level `3`.

| Level | Rows | Noise | Classification (F1) | Regression* | Clustering (Silhouette) | Anomaly (Recall) | Time Limit | Max Attempts | Hints |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1** | `200` | `0.10` | `≥ 0.65` | `R² ≥ 0.70` | `≥ 0.40` | `≥ 0.60` | `480s` | `7` | Enabled |
| **2** | `400` | `0.20` | `≥ 0.73` | `R² ≥ 0.70` | `≥ 0.48` | `≥ 0.68` | `360s` | `5` | Enabled |
| **3+** | `600` | `0.30` | `≥ 0.85` | `R² ≥ 0.70` | `≥ 0.60` | `≥ 0.80` | `200s` | `3` | Disabled |

> \*`levels.py` holds legacy RMSE-style numeric thresholds (`5000.0` / `4000.0` / `3000.0`), while `generators/regression.py` evaluates `r2_score` and maps values `> 100` to `0.70`.

---

## Quick Start

### Prerequisites
- **Git** + **[Git LFS](https://git-lfs.com/)** (downloads `.glb` 3D character models)
- **Python 3.10+** (FastAPI + scikit-learn backend)
- **Node.js 18+** & **npm** (Vite frontend server)
- **Internet connection** for CDN scripts/fonts (`babylonjs`, `three`, `monaco-editor`, `Archivo`, `JetBrains Mono`)

### 1. Clone & Pull LFS Assets

```bash
git clone https://github.com/Yashrajdesai99/BlackVault.git
cd BlackVault
git lfs pull
```

### 2. Run the Backend API *(Terminal 1 — optional for local play)*

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment:

- **Windows (PowerShell):** `.\.venv\Scripts\Activate.ps1`
- **macOS / Linux:** `source .venv/bin/activate`

```bash
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

- Health check: `http://localhost:8000/api/health` → `{"status": "ok"}`
- Swagger UI: `http://localhost:8000/docs`
- SQLite DB (`backend/blackvault.db`) initializes automatically on startup.
- Run backend unit and API tests with `pytest tests` (uses isolated temporary SQLite databases).

### 3. Run the Frontend *(Terminal 2)*

```bash
cd frontend
npm install
npm run dev
```

Open the URL printed by Vite (typically `http://127.0.0.1:5173`):
- **Landing page:** `/index.html`
- **Babylon.js HQ Edition *(recommended)*:** `/babylon.html`
- **Three.js Classic Edition:** `/game.html`

> **Production build:** `npm run build` and `npm run preview` inside `frontend/`.

---

## Controls

| Input | Action |
| :--- | :--- |
| `W` `A` `S` `D` / Arrow Keys | Move relative to camera yaw |
| `Mouse` *(click or drag)* | Orbit / look around (pointer lock + drag fallback) |
| `Scroll Wheel` | Zoom third-person camera distance |
| `Shift` | Sprint *(dynamic FOV + dust puffs)* |
| `Space` | Jump *(coyote time + input buffer)* |
| `V` | Toggle **3rd-Person (`3P`)** / **1st-Person (`1P`)** camera |
| `E` | Open active terminal · sit/stand at chairs & sofa · brew espresso · sip water · read logs |
| `F` | Celebration / wave emote *(Babylon.js HQ Edition)* |
| `Ctrl+Enter` / `Cmd+Enter` | Run & verify Python code inside Monaco |
| `Esc` | Stand up / close terminal / toggle **Pause Menu** *(with Render Quality toggle & FPS counter)* |

### Terminal Security Rules
- **Timer:** `10:00` countdown with color-shifting SVG ring (emerald → amber → crimson).
- **Trials:** `3` attempts per session; automatic hint reveal after `2` misses.
- **Lockout:** Exhausting `3` trials triggers an alarm and a `4s` lockout before retry.
- **Drafts:** Unsubmitted code is preserved per sector when closing and reopening the IDE.

---

## API Reference

Served at `http://localhost:8000` with CORS enabled (`CORS_ORIGINS = ["*"]`).

| Method | Endpoint | Description |
| :---: | :--- | :--- |
| `GET` | `/api/health` | Liveness check (`{"status": "ok"}`) |
| `POST` | `/api/door/open` | Generate level-scaled corrupted dataset, register puzzle state, return Step 1 preview & starter code |
| `POST` | `/api/door/submit_code` | Grade submitted Python via 3-step tiered pipeline inside `sandbox.py` and persist best stars |
| `POST` | `/api/door/submit` | Alternate pipeline-choice evaluation endpoint using scikit-learn |
| `GET` | `/api/guard/line/{event}` | Return a random **WARDEN** dialogue line for `door_opened`, `attempt_failed`, `attempt_passed_{1,2,3}star`, `level_cleared`, or `boss_room_entered` |
| `GET` | `/api/level/{level}/progress` | Return cleared doors, best stars per door, and completion flag |

<details>
<summary><strong>Example Payloads</strong></summary>

#### `POST /api/door/open`
```json
{ "level": 1, "door_type": "classification" }
```
Returns `puzzle_id`, `dataset_preview` (`columns`, `rows`, `target_col`, `missing_counts`, `duplicate_row_count`, `hint`), `time_limit_seconds`, `max_attempts`, `hints_enabled`, `problem_statement`, `starter_code`, `current_step`, and `total_steps`.

#### `POST /api/door/submit_code`
```json
{
  "puzzle_id": "L1-classification-a1b2c3",
  "code": "def clean_data(df):\n    return df.drop_duplicates().fillna(df.median(numeric_only=True))",
  "time_remaining_seconds": 410,
  "step": 1
}
```
Returns `passed`, `score`, `target`, `attempts_used`, `attempts_remaining`, `stars`, `error_message`, `step`, `next_step`, `step_passed`, `next_starter_code`, and `next_instructions`.

#### `GET /api/level/1/progress`
```json
{
  "level": 1,
  "doors_cleared": ["classification", "regression"],
  "stars_by_door": { "classification": 3, "regression": 2 },
  "level_complete": false
}
```

</details>

---

## Star Rating & Scoring

Every passing backend submission (`backend/app/stars.py`) awards **1–3 stars** from a weighted composite score (interactive simulator available right on `/index.html`):

```text
composite = 0.50 × metric_margin + 0.25 × attempts_score + 0.25 × time_score
```

| Composite Score | Rating | Meaning |
| :---: | :---: | :--- |
| `≥ 0.75` | ★★★ | Strong margin, minimal attempts, generous clock left |
| `0.40 – 0.74` | ★★☆ | Solid clear with moderate margin, attempts, or time |
| `< 0.40` | ★☆☆ | Cleared threshold tightly |

**Tiered 3-Step Backend Grading (`score_code_tiered`):**
1. **`clean_data(df)`** — drop duplicates & impute missing values (retaining ≥ 25% of rows).
2. **`preprocess_features(df)`** — encode categoricals, remove `NaN`s, and scale numerics.
3. **`predict` / `cluster` / `detect`** — train a model and beat the sector target (`f1_score`, `r2_score`, `silhouette_score`, or `recall_score`) inside a `multiprocessing` worker with a `15s` hard timeout (`sandbox.py`).

---

## Project Structure

```text
BlackVault/
├── README.md
├── idea.md                         # Original Unity / level-based concept doc
├── license.txt                     # CC-BY-4.0 attribution for Sketchfab model
├── .gitattributes                  # Git LFS tracking for *.glb assets
├── backend/
│   ├── main.py                     # FastAPI app entrypoint & /api/health
│   ├── requirements.txt            # fastapi, uvicorn, scikit-learn, pandas, numpy, xgboost, pydantic
│   ├── game_ready_low_poly_character_tactical.glb
│   └── app/
│       ├── config.py, routes.py, schemas.py, levels.py, corruption.py
│       ├── problem_statements.py, puzzle_state.py, scoring.py
│       ├── sandbox.py, code_runner.py, code_evaluator.py
│       ├── stars.py, guard.py, store.py
│       └── generators/             # classification, regression, clustering, anomaly, mystery
└── frontend/
    ├── index.html                  # Brand landing page (Vault Map, IDE preview, Star Sim)
    ├── landing.css, landing.js     # Obsidian/Paper/Alert-Yellow landing styling & logic
    ├── babylon.html                # Babylon.js 9 HQ Edition entry
    ├── game.html                   # Three.js r168 Classic Tower entry
    ├── style.css                   # Shared HUD, Monaco IDE, pause menu & overlays
    ├── main.js, vite.config.js
    ├── vercel.json, .vercelignore    # Static Vercel config & immutable asset headers
    ├── assets/
    │   ├── brand/
    │   │   ├── blackvault-logo.svg # Bird-in-vault mascot SVG logo
    │   │   └── hero-vault.jpg      # Hero key art & loading splash
    │   └── models/
    │       ├── among_us_perfect.glb # 1K PBR rigged 6-clip character (Git LFS)
    │       ├── character.glb        # Legacy LFS character asset
    │       └── fp_arms/             # First-person rigged arms GLTF + textures
    └── src/
        ├── babylonGame.js          # Babylon.js 9 game loop, parallel boot, IDE, animations
        ├── officeHQ.js             # Procedural IBL, skylight, bridge, stairs, cathedral, merger
        ├── icons.js                # Shared crisp inline SVG icon library
        ├── character.js            # Three.js among_us_perfect.glb loader & 6-clip mixer
        ├── player.js               # 1P/3P controller, coyote jump, wheel zoom, wall clamps
        ├── sceneSetup.js, world.js, textures.js, modelLoader.js
        ├── interactions.js, puzzleTerminal.js, levelManager.js
        ├── hud.js, ambient.js, guardVoice.js, finale.js, config.js, narrative.js
        └── puzzles/mlPuzzles.js    # Alternate bug-fixing puzzle bank
```

---

## Implementation Notes & Roadmap

### Honest Current State
- **Browser vs. Backend grading:** Both `babylonGame.js` and `puzzleTerminal.js` currently validate Python submissions locally with fast heuristic checks (allowing full offline play), rather than sending code to `POST /api/door/submit_code`.
- **Save state:** Frontend stores progress in `localStorage`; backend persists to `backend/blackvault.db` (`GET /api/level/{level}/progress` sync pending).
- **Security note on `sandbox.py`:** `safe_builtins` currently permits `__import__` for local single-player convenience — do **not** expose `/api/door/submit_code` to untrusted public traffic without container/OS sandboxing.
- **Legacy assets:** Root `scene.gltf`, `scene.bin`, `textures/`, `textures copy/`, and `frontend/assets/models/character.glb` remain in the repo alongside active assets.

### Roadmap
- [x] Live production deployment on Vercel ([blackvault-nu-seven.vercel.app](https://blackvault-nu-seven.vercel.app))
- [x] Obsidian / Paper / Alert-Yellow brand system, SVG mascot logo & interactive landing page
- [x] Full-bleed studio loading splash with parallel GLB streaming & crisp inline SVG icon system
- [x] Flagship Babylon.js 9 HQ Edition (skylight atrium, skybridge, staircase, curtain walls, whiteboards, focus pods, Vault Cathedral, mesh batching & Render Quality toggle)
- [x] Full-PBR 8-bone animated Among Us crewmate (`among_us_perfect.glb`) with 6 seamless clips across both Babylon.js and Three.js
- [x] Fast single-pass ACES Three.js Classic Edition (`game.html`)
- [x] Structured Monaco Python IDE with comment-safe live checklist, timer ring, hints & lockout
- [x] FastAPI ML backend with dataset generators, corruption, tiered grading, stars & SQLite store
- [ ] Wire live terminals to `POST /api/door/open` + `POST /api/door/submit_code` behind an offline-fallback toggle
- [ ] Sync `levelManager.js` with SQLite progress endpoint
- [ ] Lock down `backend/app/sandbox.py` & reconcile regression `R²` vs `RMSE` thresholds
- [x] Add pytest coverage for backend modules (`backend/tests/`)
- [ ] Deduplicate root texture/GLB assets
- [ ] Add intro/boss cutscenes (`narrative.js`) & optional desktop packaging (Tauri / Electron)

---

## Contributing

1. **Fork** the repo and create a feature branch: `git checkout -b feat/your-improvement`
2. **Test** what you touch (`uvicorn main:app --reload --port 8000` for `backend/`, `npm run dev` / `npm run build` for `frontend/`).
3. **Keep the core contract intact:** Never replace the Monaco Python code editor with checkboxes, dropdowns, or shortcut selectors.
4. **Open a Pull Request** describing what changed and how you verified it.

---

## Credits & Licensing

- **Original repository:** [@Akshay2009-codder/BlackVault](https://github.com/Akshay2009-codder/BlackVault)
- **Fork & HQ/Character/Brand upgrades:** [@Yashrajdesai99/BlackVault](https://github.com/Yashrajdesai99/BlackVault)
- **First-person / legacy character attribution (`license.txt`):** Based on [“Cyberpunk man”](https://sketchfab.com/3d-models/cyberpunk-man-da0af91a6f434e43bdb02f9f60e473c3) by **puzanovanton2015** ([CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/)).
- **Repository license:** No repo-wide license file is currently present in root — check with the original owner before redistributing.

<div align="center">

<br />

**If you enjoyed exploring BlackVault, [play it live](https://blackvault-nu-seven.vercel.app) and consider giving the repo a star!**

</div>
