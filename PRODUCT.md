# BlackVault — Product Truth

## What It Is
BlackVault is a browser-native 3D stealth-and-coding game built around real Python & machine learning authentication terminals. Every security door or elevator unlocks through working Python code — never multiple-choice shortcuts.

## Canonical Routes
| Route | Title | Engine | Core Experience |
|---|---|---|---|
| `index.html` | BlackVault | Static HTML/CSS/JS | Product overview, interactive terminal preview, star-rating simulator, route launcher. |
| `babylon.html` | Corporate Data Heist | Three.js r188 | Primary flagship: 4-operator rooftop helicopter breach, round HQ stealth heist (4F → 1F → Ground SUV exfil), AI teammates (Arjun & Priya), Python/ML elevator auth in Monaco. |
| `tower.html` | 5F Research Tower | Three.js r188 | Standalone 5-floor sequential ML escape tower with executive lift, espresso buff, and rooftop finale. |
| `game.html` | Kestrel Dynamics HQ | Three.js r188 | Classic Downside edition sharing the Kestrel research tower loop. |

## Target Users & Modes
- **Experience Mode:** Boot splash, live 3D main menu, rooftop breach cutscene, mission debrief. Chrome recedes so the live 3D scene leads.
- **Operate Mode:** Stealth HUD, radar, contextual interact prompts, Monaco Python IDE, pause/settings/controls dialogs. Scanability, keyboard efficiency, and zero layout traps lead.

## Core Heist Loop (`babylon.html`)
1. Land on the round HQ rooftop via H145 helicopter, unbolt the roof jali, drop one braided rope, and rappel into Floor 04.
2. Collect **1 data file yourself** while Arjun & Priya raid the remaining nodes; stay clear of patrolling guards (crouch with `C`, sprint with `Shift`, break LOS behind desks/racks).
3. Authenticate at the North Elevator via Python/ML challenges (`preprocessing` → `numpy_ops` → `pandas_filter` → `ml_classification` + `model_evaluation`).
4. Descend floor-by-floor to Ground Lobby and reach Rohan's extraction SUV on the south boulevard.

## Non-Negotiable Constraints
- Keep runtime self-contained offline-capable for UI typography (`JetBrains Mono` self-hosted in `frontend/public/fonts/`), with graceful textarea fallback if Monaco CDN is unavailable.
- Preserve sharp Obsidian / Paper / Alert Yellow brand identity across every route.
- Zero fake buttons, zero misleading settings copy, zero modal focus/Escape traps.
