# BlackVault — Team Collaboration Guide (`main`-Only Auto-Sync)

Both collaborators work directly on the **`main`** branch of the single shared repository:

- **Shared repo:** `https://github.com/Akshay2009-codder/BlackVault.git`
- **Collaborators:** `Akshay2009-codder` (owner) & `Yashrajdesai99`

> **One-time GitHub setup (if not already done):**
> `Akshay2009-codder` → GitHub repo **Settings → Collaborators → Add people** → invite `Yashrajdesai99` (Write access) so both friends push directly to `origin/main`.
> Both computers should also have **Git LFS** enabled once:
> ```powershell
> git lfs install
> git config pull.rebase true
> git config push.autoSetupRemote true
> ```

---

## Playable Editions (All Preserved on `main`)

| URL | Edition |
| --- | --- |
| `http://localhost:5173/babylon.html` | **Combined Heist (Default)** — Corporate Data Heist storyline (helicopter intro, circular HQ, 4 Among Us-style crewmates, 2 chasing guards/floor, confrontation animation, PyCharm Python/ML elevator locks, Ground SUV escape) + Yashraj's inner building (`gaming_setup_opt.glb` rigs, `indoor_plant.glb` animated plants, walnut/brass/glass rooms, ergonomic chairs, espresso lounge bar, focus pods, ML whiteboards, smooth movement/camera). |
| `http://localhost:5173/tower.html` | **5-Floor Vertical Tower** — Yashraj's standalone 5-floor vertical Babylon.js tower (`src/babylonGame.js`, `src/babylonRooms.js`, `src/babylonExterior.js`). |
| `http://localhost:5173/game.html` | **Three.js 5-Floor HQ** — Latest Three.js edition (`f9a3821` perf + visual upgrades). |
| `http://localhost:5173/index.html` | **Landing Page** — Project overview page. |

---

## Everyday Workflow (Zero Side Branches, Always Latest)

### 1. Run the Latest Version (2–10 min after your friend pushes!)
Double-click **`run-latest.bat`** (or run `.\run-latest.bat` in PowerShell). It automatically:
1. Switches to `main`
2. Runs `git fetch origin main` + `git pull --rebase --autostash origin main`
3. Runs `git lfs pull` to download any new `.glb` 3D models
4. Runs `npm install` in `frontend/` if `package-lock.json` changed
5. Starts both the FastAPI backend (`:8000`) and Vite frontend (`:5173`) and opens `babylon.html`

Optional flags:
- `.\run-latest.bat -Edition tower` → opens `tower.html`
- `.\run-latest.bat -Edition three` → opens `game.html`

### 2. Contribute Changes Straight to `main`
Double-click **`contribute.bat`** (or run `.\contribute.bat -Message "feat: my update"`). It automatically:
1. Verifies you are on `main`
2. Stages & commits your changes on `main`
3. Runs `git fetch origin main` + `git pull --rebase origin main` (integrates anything your friend pushed moments ago!)
4. Pushes directly to `origin main` so your friend gets it immediately on their next `run-latest.bat`
