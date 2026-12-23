<div align="center">

# BlackVault

### Escape a 3D Corporate Research Tower by writing real Python & Machine Learning code.

A story-driven 3D escape game built with **Three.js**, **Monaco Editor**, **FastAPI**, and **scikit-learn**.  
Walk through five sequential security rooms, inspect corrupted datasets, solve coding challenges under a countdown timer, outsmart the facility's **WARDEN** security AI, and unlock the vault rooftop finale.

[![Three.js](https://img.shields.io/badge/Three.js-r168-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Monaco Editor](https://img.shields.io/badge/Monaco_Editor-0.45-007ACC?style=for-the-badge&logo=visualstudiocode&logoColor=white)](https://microsoft.github.io/monaco-editor/)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![scikit-learn](https://img.shields.io/badge/scikit--learn-ML_Engine-F7931E?style=for-the-badge&logo=scikitlearn&logoColor=white)](https://scikit-learn.org/)
[![Git LFS](https://img.shields.io/badge/Git_LFS-3D_Assets-24292E?style=for-the-badge&logo=git&logoColor=white)](https://git-lfs.com/)

[Features](#features) · [Architecture](#architecture) · [The 5 Rooms](#the-5-security-rooms) · [Quick Start](#quick-start) · [Controls](#controls) · [API Reference](#api-reference) · [Roadmap](#implementation-notes--roadmap) · [Contributing](#contributing)

</div>

---

## Overview

**BlackVault** turns practical machine learning into a tactile, playable 3D escape experience — with **no checkboxes or algorithm dropdown shortcuts** in the live terminal flow. You explore a room-to-room **Corporate Research Tower** in first- or third-person view, sit down at glowing terminal workstations, and write Python directly inside an embedded **Monaco code editor** to open each bulkhead door.

The repository combines two working systems:

- **Interactive 3D Browser Game (`frontend/`)** — Five sequential rooms rendered in Three.js with post-processing bloom, procedural textures, Web Audio ambient soundscapes, rigged first-person arms, a third-person character state machine, a 3-trial lockout/ejection loop, and a rooftop night-sky finale canvas.
- **FastAPI + scikit-learn ML Backend (`backend/`)** — A full puzzle engine featuring synthetic dataset generators, realistic data corruption (missing values, duplicates, outliers), a 3-step tiered Python grader executed in an isolated subprocess, a weighted 1–3 star scoring formula, SQLite persistence, and **WARDEN** voice-line pools.

> **Note:** Earlier drafts of this project (`idea.md`) explored a Unity/hub-of-5-doors design. The live codebase in this repository is a **browser-based Three.js + FastAPI** application using a **room-to-room sequential tower** layout (`blackvault-tower-v2-room2room`).

---

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [The 5 Security Rooms](#the-5-security-rooms)
- [Quick Start](#quick-start)
- [Controls](#controls)
- [API Reference](#api-reference)
- [Star Rating & Scoring](#star-rating--scoring)
- [Project Structure](#project-structure)
- [Implementation Notes & Roadmap](#implementation-notes--roadmap)
- [Contributing](#contributing)
- [Credits & Asset Licensing](#credits--asset-licensing)

---

## Features

| Area | What's Built |
| :--- | :--- |
| **3D Tower World** | Room-to-room Three.js r168 environment (`world.js`, `textures.js`) with ACES Filmic tone mapping, `EffectComposer` + `UnrealBloomPass`, custom GLSL vignette & color-grade pass, animated doors, collision boxes, and 540 drifting additive data motes |
| **Player & Camera** | Smooth first-person and third-person toggle (`V`), WASD movement, sprint (`Shift`), jump/gravity (`Space`), rigged GLTF first-person arms with procedural fallback, human third-person avatar with blended state machine (`idle`, `walk`, `run`, `jump`, `sit`, `typing`), and terminal seat/eject transitions |
| **Monaco Python IDE** | Full VS Code-powered Python editor (`blackvault-vibrant` theme, `Ctrl+Enter` run, draft auto-saved per room, textarea fallback), dataset preview table, SVG countdown timer ring (`10:00`), progressive hints after 2 failures, and 3-trial lockout with alarm + physical desk ejection |
| **WARDEN Security AI** | Facility antagonist powered by hand-authored server-side line pools (no external LLM/TTS keys) spoken in-browser via Web `speechSynthesis` with subtitles and a mute toggle |
| **Procedural Web Audio** | Synthesized multi-layer electrical hum, filtered server-fan noise, sub-bass drone, and LFO modulation tinted uniquely per room (`ambient.js`), plus alarm/buzzer/unlock SFX and a rooftop finale chord chime |
| **HUD & Finale** | Boot loading sequence, animated star counter, target compass/minimap arrow, pause menu with SFX volume slider, 3-star achievement toasts, `localStorage` save state, and a painted night-sky rooftop reveal (`finale.js`) |
| **ML Backend Engine** | FastAPI REST API with `classification`, `regression`, `clustering`, `anomaly`, and `mystery` generators, injected corruption, 3-step tiered grading (`clean_data` → `preprocess_features` → model), subprocess timeout isolation (15s), 1–3 star computation, and SQLite persistence (`blackvault.db`) |

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Frontend (Vite + Three.js r168)"]
        Main["main.js & sceneSetup.js"]
        World["world.js, player.js & character.js"]
        IDE["puzzleTerminal.js (Monaco 0.45)"]
        Audio["ambient.js (Web Audio API)"]
        Voice["guardVoice.js (speechSynthesis)"]
        Save["levelManager.js (localStorage)"]
    end

    subgraph Server["Backend (FastAPI + scikit-learn)"]
        API["routes.py (/api/*)"]
        Guard["guard.py (WARDEN pools)"]
        Gen["generators/* & corruption.py"]
        Score["scoring.py & sandbox.py"]
        Stars["stars.py (1-3 Star Formula)"]
        DB["store.py (SQLite blackvault.db)"]
    end

    Main --> World
    Main --> Audio
    World --> IDE
    IDE --> Save
    Voice -- "GET /api/guard/line/{event}" --> API
    API --> Guard
    API -. "Ready for frontend wiring" .-> Gen
    API -. "POST /api/door/submit_code" .-> Score
    Score --> Stars
    API -. "Progress sync" .-> DB
```

- **Solid arrow:** Active live fetch from `frontend/src/guardVoice.js` to `http://localhost:8000/api/guard/line/{event}` (gracefully degrades if the backend is offline).
- **Dashed arrows:** Fully implemented backend endpoints for dataset generation, subprocess Python grading, star scoring, and SQLite persistence (see [Implementation Notes & Roadmap](#implementation-notes--roadmap)).

---

## The 5 Security Rooms

Players progress sequentially through five connected rooms in the tower. Each room displays its own Python coding challenge in the Monaco terminal, and the backend mirrors the same five door keys with full scikit-learn dataset generation and scoring.

| Room | Door Key | Live Browser Terminal Task | Backend ML Generator & Features | Backend Metric | Backend Step 3 Entry Point |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | `classification` | **Data Cleaning & Preprocessing** — skip `None` records, clamp negative salaries to `0`, strip whitespace (`clean_data(records)`) | Binary classification (`make_classification`): `signal_freq`, `packet_size`, `latency_ms`, `jitter`, `error_rate`, `entropy` | Weighted **F1** | `predict(train_df, test_df, target_col)` |
| **2** | `regression` | **Feature Scaling & Normalization** — Min-Max scale values to `[0.0, 1.0]` (`normalize_features(data)`) | Continuous regression (`make_regression`): `voltage_in`, `core_temp`, `coolant_flow`, `flux_rate`, `pressure_kpa` | **R²** (see note below) | `predict(train_df, test_df, target_col)` |
| **3** | `clustering` | **Threat Classification (Thresholding)** — map signals `> 50` to `1`, else `0` (`classify_threats(signals, threshold)`) | Unlabeled 3-cluster blobs (`make_blobs`): `energy_draw`, `rf_signature`, `spectral_flux`, `phase_offset` | **Silhouette** | `cluster(feature_df)` |
| **4** | `anomaly` | **Anomaly & Outlier Detection** — filter server temperatures `> 80.0 °C` (`detect_temperature_spikes(temps, max_safe)`) | Gaussian normal + injected outliers: `packet_ratio`, `auth_fails`, `port_scans`, `payload_entropy` | **Recall** | `detect(feature_df)` |
| **5** | `mystery` | **Master Model Accuracy Metric** — compute prediction accuracy (`calculate_accuracy(y_true, y_pred)`) | Randomly selects one of the 4 ML types above; player diagnoses the task from the data | Matches chosen type | `predict` / `cluster` / `detect` |

### Backend Difficulty Scaling (`backend/app/levels.py`)

Levels past `3` clamp to the Level `3` configuration (endless-mode fallback).

| Level | Dataset Rows | Noise Level | Classification (F1) | Regression Target* | Clustering (Silhouette) | Anomaly (Recall) | Time Limit | Max Attempts | Hints |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1** | `200` | `0.10` | `≥ 0.65` | `R² ≥ 0.70` | `≥ 0.40` | `≥ 0.60` | `480s` | `7` | Enabled |
| **2** | `400` | `0.20` | `≥ 0.73` | `R² ≥ 0.70` | `≥ 0.48` | `≥ 0.68` | `360s` | `5` | Enabled |
| **3+** | `600` | `0.30` | `≥ 0.85` | `R² ≥ 0.70` | `≥ 0.60` | `≥ 0.80` | `200s` | `3` | Disabled |

> \*`backend/app/levels.py` stores legacy numeric thresholds (`5000.0`, `4000.0`, `3000.0`) annotated for RMSE, while `backend/app/generators/regression.py` evaluates `r2_score` and maps any threshold `> 100` to `0.70`.

---

## Quick Start

### Prerequisites

- **Git** with **[Git LFS](https://git-lfs.com/)** (required to download `.glb` 3D character assets tracked by LFS, ~110 MB each)
- **Python 3.10+** (recommended for FastAPI & scikit-learn backend)
- **Node.js 18+** & **npm** (for the Vite dev server)
- **Internet connection** when running the frontend (Three.js r168 import map, Monaco Editor 0.45.0, and Google Fonts load from CDNs in `frontend/index.html`)

### 1. Clone the repository

```bash
git clone https://github.com/Akshay2009-codder/BlackVault.git
cd BlackVault
git lfs pull
```

> **Tip:** If your Git clone warns about the LFS `post-checkout` hook, verify you have `git-lfs` installed and run `git lfs pull` to ensure binary `.glb` files are fetched cleanly.

### 2. Start the Backend API (Terminal 1)

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment:

- **Windows (PowerShell):**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  ```
- **macOS / Linux:**
  ```bash
  source .venv/bin/activate
  ```

Install dependencies and launch Uvicorn on port `8000`:

```bash
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Verify the server is running:

- Health check: `http://localhost:8000/api/health` → `{"status": "ok"}`
- Interactive Swagger docs: `http://localhost:8000/docs`

On startup, FastAPI automatically creates the SQLite database (`backend/blackvault.db`).

### 3. Start the Frontend Game (Terminal 2)

```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`), click once on the viewport to lock the mouse and unlock Web Audio ambience, and start exploring **Room 1 — Classification Lab**.

> **Optional build commands (inside `frontend/`):**
> - `npm run build` — production bundle via Vite
> - `npm run preview` — preview the built bundle locally

> **Note:** The game can also be explored if the backend is offline — puzzles in the browser terminal still run locally, though **WARDEN** voice lines won't load until `localhost:8000` is reachable.

---

## Controls

| Key / Input | Action |
| :--- | :--- |
| `W` `A` `S` `D` / Arrow Keys | Move through the tower |
| `Mouse` (click canvas to lock) | Look around |
| `Shift` | Sprint (`12.0` vs `7.0` walk speed) |
| `Space` | Jump |
| `V` | Toggle **First-Person** / **Third-Person** camera |
| `E` | Sit down & open the active door's Python terminal |
| `Ctrl+Enter` / `Cmd+Enter` | Run & verify code inside the Monaco editor |
| `Esc` | Close terminal (when open) or toggle the **Pause Menu** |

### Terminal Security Rules

- **Timer:** `10:00` countdown with color-shifting SVG ring (green → amber → red).
- **Trials:** `3` attempts per session.
- **Hints:** Automatically revealed after `2` failed attempts (`1` trial remaining).
- **Lockout:** Exhausting all `3` trials triggers the alarm siren, ejects your character from the desk, and locks terminal access for `4` seconds before letting you retry.
- **Draft Persistence:** Code typed in each room is preserved when you close and re-open that terminal.

---

## API Reference

All endpoints are served from `http://localhost:8000` with CORS enabled (`CORS_ORIGINS = ["*"]`).

| Method | Endpoint | Purpose |
| :---: | :--- | :--- |
| `GET` | `/api/health` | Liveness check (`{"status": "ok"}`) |
| `POST` | `/api/door/open` | Generate a level-scaled corrupted dataset, store puzzle state in memory, and return preview + Step 1 instructions & starter code |
| `POST` | `/api/door/submit_code` | Grade player-submitted Python code using tiered progression (`Step 1` → `Step 2` → `Step 3`) inside `sandbox.py` and save passing stars to SQLite |
| `POST` | `/api/door/submit` | Alternate pipeline-choice evaluation endpoint (`pipeline_choice` dict executed directly via scikit-learn) |
| `GET` | `/api/guard/line/{event}` | Fetch a random hand-authored **WARDEN** dialogue line for a gameplay event |
| `GET` | `/api/level/{level}/progress` | Return cleared doors, best stars per door, and whether all 4 core doors are complete |

### Supported WARDEN Guard Events

`door_opened` · `attempt_failed` · `attempt_passed_1star` · `attempt_passed_2star` · `attempt_passed_3star` · `level_cleared` · `boss_room_entered`

<details>
<summary><strong>Example Request / Response Payloads</strong></summary>

#### `POST /api/door/open`
```json
{
  "level": 1,
  "door_type": "classification"
}
```
Returns `puzzle_id`, `level`, `door_type`, `dataset_preview` (`columns`, `rows`, `target_col`, `missing_counts`, `duplicate_row_count`, `total_rows`, `hint`), `time_limit_seconds`, `max_attempts`, `max_attempts_remaining`, `hints_enabled`, `problem_statement`, `starter_code`, `current_step`, and `total_steps`.

#### `POST /api/door/submit_code`
```json
{
  "puzzle_id": "L1-classification-a1b2c3",
  "code": "def clean_data(df):\n    return df.drop_duplicates().fillna(df.median(numeric_only=True))",
  "time_remaining_seconds": 410,
  "step": 1
}
```
Returns `passed`, `score`, `target`, `higher_is_better`, `attempts_used`, `attempts_remaining`, `door_type`, `stars`, `error_message`, `step`, `next_step`, `step_passed`, `next_starter_code`, and `next_instructions`.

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

On the backend (`backend/app/stars.py`), every **passing** submission receives `1–3` stars from a weighted composite score:

```text
composite = 0.50 * metric_margin + 0.25 * attempts_score + 0.25 * time_score
```

- **Metric margin (`50%`):** Normalized distance beyond the required target threshold (`higher_is_better` supported for F1 / R² / Silhouette / Recall, and lower-is-better supported for RMSE-style metrics).
- **Attempts score (`25%`):** Full credit on attempt 1, decaying linearly toward `max_attempts`.
- **Time score (`25%`):** Fraction of `time_limit_seconds` remaining.

| Composite Score | Rating | Meaning |
| :---: | :---: | :--- |
| `≥ 0.75` | ★★★ | Strong margin, minimal attempts, plenty of time remaining |
| `0.40 – 0.74` | ★★☆ | Solid pass with moderate margin, attempts, or time |
| `< 0.40` | ★☆☆ | Cleared threshold with tight margin, attempts, or time |

### Tiered 3-Step Backend Code Grading (`score_code_tiered`)

1. **Step 1 — Data Cleaning (`clean_data(df)`):** Removes duplicates and imputes missing values while preserving at least 25% of rows.
2. **Step 2 — Feature Engineering (`preprocess_features(df)`):** One-hot encodes categorical columns, eliminates `NaN`s, and scales numeric features (`StandardScaler` / `MinMaxScaler`).
3. **Step 3 — Model Training (`predict` / `cluster` / `detect`):** Trains a real ML model and evaluates against the level threshold using `f1_score`, `r2_score`, `silhouette_score`, or `recall_score`.

User code executes in a separate `multiprocessing` worker (`backend/app/sandbox.py`) with a **15-second hard timeout** and pre-loaded `numpy`, `pandas`, and `scikit-learn` classes.

---

## Project Structure

```text
BlackVault/
├── README.md
├── idea.md                         # Original level-based design & phase plan
├── license.txt                     # CC-BY-4.0 credit for Sketchfab character model
├── .gitattributes                  # Git LFS tracking for *.glb assets
├── .gitignore
├── backend/
│   ├── main.py                     # FastAPI app entrypoint & /api/health
│   ├── requirements.txt            # fastapi, uvicorn, scikit-learn, pandas, numpy, xgboost, pydantic
│   ├── game_ready_low_poly_character_tactical.glb   # LFS 3D asset
│   └── app/
│       ├── config.py               # DB path, CORS origins, door type keys
│       ├── routes.py               # REST endpoints (/api/door/*, /api/guard/*, /api/level/*)
│       ├── schemas.py              # Pydantic request/response models
│       ├── levels.py               # Per-level difficulty table (Levels 1-3 + clamp)
│       ├── corruption.py           # Shared missing/duplicate/outlier injector
│       ├── problem_statements.py   # Per-door & per-step instructions + starter code
│       ├── puzzle_state.py         # In-memory active puzzle registry
│       ├── scoring.py              # Pipeline & tiered code grading engine
│       ├── sandbox.py              # Subprocess Python runner (15s timeout)
│       ├── code_runner.py          # Thin re-export wrapper around sandbox.py
│       ├── code_evaluator.py       # Alternate stdout-capturing evaluator module
│       ├── stars.py                # 1-3 star weighted composite formula
│       ├── guard.py                # WARDEN event-keyed dialogue line pools
│       ├── store.py                # SQLite persistence (door_results table)
│       └── generators/
│           ├── __init__.py         # Door type -> generator dispatcher
│           ├── classification.py   # Binary signal classification dataset
│           ├── regression.py       # Continuous sensor regression dataset
│           ├── clustering.py       # Unlabeled 3-cluster blob dataset
│           ├── anomaly.py          # Normal + injected outlier network logs
│           └── mystery.py          # Random boss-room task selector
└── frontend/
    ├── index.html                  # Three.js importmap, Monaco loader, HUD & IDE DOM
    ├── main.js                     # Boot sequence, scene init, animation loop
    ├── package.json                # Vite dev/build scripts & dependencies
    ├── style.css                   # HUD, IDE, pause menu & overlay styling
    ├── assets/models/
    │   ├── README.md               # Drop-in .glb naming conventions
    │   ├── character.glb           # LFS 3D character asset
    │   └── fp_arms/                # First-person rigged arms GLTF + textures
    └── src/
        ├── config.js               # API_BASE, room labels, palette, algorithm defs
        ├── sceneSetup.js           # WebGL renderer, lighting, bloom + shader pass, dust motes
        ├── world.js                # 5-room tower geometry, doors, collision boxes, SFX
        ├── textures.js             # Procedural canvas textures for screens, walls & signage
        ├── player.js               # 1st/3rd-person controller, physics, FP arms, sit/eject
        ├── character.js            # Third-person operative model & animation state machine
        ├── modelLoader.js          # Cached GLTF loader with SkeletonUtils cloning
        ├── interactions.js         # Door raycasting, E-interact, pause menu, compass arrow
        ├── puzzleTerminal.js       # Monaco IDE UI, timer ring, 3-trial lockout & evaluator
        ├── levelManager.js         # Sequential progression & localStorage save state
        ├── guardVoice.js           # Backend line fetch + Web speechSynthesis + mute toggle
        ├── hud.js                  # Animated star counter, timer ring, toasts, level summary
        ├── ambient.js              # Per-room Web Audio electrical/fan drone synthesizer
        ├── finale.js               # Night-sky rooftop reveal canvas + chord chime
        ├── narrative.js            # Stub reserved for future intro/boss cutscenes
        └── puzzles/
            └── mlPuzzles.js        # Alternate bug-fixing puzzle bank (Doors 1-5)
```

---

## Implementation Notes & Roadmap

### Honest Current State (for Contributors)

Knowing these details upfront saves hours when diving into the codebase:

- **Live evaluation vs. backend grading:** `frontend/src/puzzleTerminal.js` currently evaluates submitted code locally with fast heuristic checks (always awarding 3 stars on pass), rather than sending code to `POST /api/door/submit_code` and `sandbox.py`.
- **Save storage:** The frontend persists progress in `localStorage` (`blackvault_save`); the backend persists results in `backend/blackvault.db`. The two are not yet synced via `GET /api/level/{level}/progress`.
- **Alternate puzzle modules:** `frontend/src/puzzles/mlPuzzles.js` (debug-the-bug challenges) and `backend/app/code_evaluator.py` are present in the repo alongside the primary `puzzleTerminal.js` and `scoring.py` pipelines.
- **Backend edge cases:**
  - `generators/regression.py` evaluates `r2_score` (`threshold = 0.70`) while `levels.py` comments reference RMSE values (`5000`/`4000`/`3000`).
  - In `scoring.py`'s legacy `evaluate_submission()`, `one_class_svm` currently delegates to `IsolationForest`.
  - `sandbox.py` currently includes `__import__` in `safe_builtins` (contrary to its docstring) and is intended strictly for local, single-player execution — do **not** expose `/api/door/submit_code` to untrusted public traffic without proper container/OS sandboxing.
  - `howler` (`frontend/package.json`) and `xgboost` (`backend/requirements.txt`) are listed as dependencies but are not yet imported in active code.
- **Large / duplicate static assets:** Repo root currently holds `scene.gltf`, `scene.bin`, `textures/`, and `textures copy/` in addition to `frontend/assets/models/fp_arms/`, and `.glb` files are duplicated in `backend/` and `frontend/assets/models/`.

### Roadmap

- [x] Room-to-room 3D tower environment with post-processing & procedural textures
- [x] First-person / third-person player controller with rigged arms & sit/eject transitions
- [x] Embedded Monaco Python editor with timer ring, hints, draft persistence & 3-trial lockout
- [x] Procedural Web Audio atmosphere per room + WARDEN `speechSynthesis` voice lines
- [x] Night-sky rooftop finale overlay & HUD progress/achievement polish
- [x] FastAPI ML backend with dataset generators, corruption, tiered grading, stars & SQLite store
- [ ] Wire `puzzleTerminal.js` directly to `POST /api/door/open` and `POST /api/door/submit_code`
- [ ] Sync frontend `levelManager.js` with `GET /api/level/{level}/progress` (SQLite source of truth)
- [ ] Lock down `backend/app/sandbox.py` (`__import__` restriction / safer execution backend)
- [ ] Reconcile regression target metric (`R²` vs `RMSE`) between `levels.py` and `generators/regression.py`
- [ ] Deduplicate root texture/model assets & add `narrative.js` intro/boss cutscenes
- [ ] Desktop packaging (Electron / Tauri) and automated backend test suite

---

## Contributing

Contributions are welcome!

1. **Fork** this repository and create a feature branch:
   ```bash
   git checkout -b feat/your-improvement
   ```
2. **Keep changes focused** and test whichever side(s) you modify (FastAPI `/docs` or `uvicorn` for `backend/`, `npm run dev` / `npm run build` for `frontend/`).
3. **Preserve the core gameplay contract:** Do not replace the Monaco Python code editor in `puzzleTerminal.js` with checkboxes, dropdowns, or shortcut selectors — players solve puzzles by writing real Python code.
4. **Open a Pull Request** describing what changed, why, and how you tested it.

### Good First Contributions

- Connect `puzzleTerminal.js` to `/api/door/open` + `/api/door/submit_code` behind a fallback flag.
- Add pytest coverage for `backend/app/generators/*`, `stars.py`, and `scoring.py`.
- Implement real `OneClassSVM` support in `scoring.py`.
- Remove unused duplicate assets from the repository root (`textures copy/`, duplicate `.glb`).
- Expand **WARDEN** dialogue lines in `backend/app/guard.py` (e.g., low-time warnings, streak reactions).

---

## Credits & Asset Licensing

### 3D Character Model Attribution (`license.txt`)

This work is based on **"Cyberpunk man"** (https://sketchfab.com/3d-models/cyberpunk-man-da0af91a6f434e43bdb02f9f60e473c3) by **puzanovanton2015** (https://sketchfab.com/puzanovanton2015) licensed under **CC-BY-4.0** (http://creativecommons.org/licenses/by/4.0/).

### Repository License

No repository-wide open-source license file is currently present in the root directory. Please check with the repository owner before redistributing source code.

---

<div align="center">

Built by [@Akshay2009-codder](https://github.com/Akshay2009-codder) · If you enjoy **BlackVault**, consider starring the repository!

</div>
