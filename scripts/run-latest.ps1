# BlackVault — Always-Latest Sync & Run Script (Windows PowerShell)
# Pulls the latest `main` commit (including your friend's recent pushes + Git LFS models),
# updates npm packages only if package-lock.json changed, and starts Backend + Frontend.

param(
  [ValidateSet("heist", "tower", "three", "home")]
  [string]$Edition = "heist",
  [switch]$NoBrowser
)

$ErrorActionPreference = "Continue"
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host "  BLACKVAULT :: Syncing latest origin/main..." -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

# Ensure we are always working on `main`
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne "main") {
  Write-Host "Switching from '$branch' to 'main'..." -ForegroundColor Yellow
  git checkout main
  if ($LASTEXITCODE -ne 0) { Write-Error "Could not switch to 'main'. Commit or stash changes first."; exit 1 }
}

# Capture previous lockfile hash to detect dependency updates
$lockFile = Join-Path $repo "frontend\package-lock.json"
$prevLockHash = if (Test-Path $lockFile) { (Get-FileHash $lockFile -Algorithm SHA256).Hash } else { "" }

# Always fetch and rebase onto the newest commit on origin/main
git fetch origin main
if ($LASTEXITCODE -ne 0) {
  Write-Host "Warning: Could not reach GitHub (offline?). Continuing with local 'main'." -ForegroundColor Yellow
} else {
  $before = (git rev-parse --short HEAD).Trim()
  git pull --rebase --autostash origin main
  if ($LASTEXITCODE -ne 0) {
    Write-Error "Auto-rebase hit a conflict! Resolve conflicts with 'git status', then re-run."
    exit 1
  }
  $after = (git rev-parse --short HEAD).Trim()
  if ($before -ne $after) {
    Write-Host "Updated main: $before -> $after (latest friend commits pulled!)" -ForegroundColor Green
  } else {
    Write-Host "Already up to date at commit $after." -ForegroundColor Green
  }

  # Download any updated Git LFS 3D models (.glb)
  if (Get-Command git-lfs -ErrorAction SilentlyContinue) {
    git lfs pull
  }
}

# Check frontend dependencies if node_modules missing or lockfile changed
$newLockHash = if (Test-Path $lockFile) { (Get-FileHash $lockFile -Algorithm SHA256).Hash } else { "" }
if (-not (Test-Path "$repo\frontend\node_modules") -or ($prevLockHash -ne $newLockHash)) {
  Write-Host "Installing updated frontend dependencies..." -ForegroundColor Cyan
  Push-Location "$repo\frontend"
  npm install
  Pop-Location
}

# Start Backend API (port 8000) in a new terminal window if not already listening
$backendUp = $false
try {
  $r = Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/health" -TimeoutSec 2 -UseBasicParsing -ErrorAction Stop
  if ($r.StatusCode -eq 200) { $backendUp = $true }
} catch {}
if (-not $backendUp) {
  Write-Host "Starting FastAPI backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$repo\backend'; python -m uvicorn main:app --reload --port 8000"
} else {
  Write-Host "FastAPI backend already running on http://127.0.0.1:8000" -ForegroundColor Green
}

# Start Vite Frontend (port 5173) in a new terminal window if not already listening
$frontendUp = $false
try {
  $r = Invoke-WebRequest -Uri "http://localhost:5173/" -TimeoutSec 2 -UseBasicParsing -ErrorAction Stop
  if ($r.StatusCode -eq 200) { $frontendUp = $true }
} catch {}
if (-not $frontendUp) {
  Write-Host "Starting Vite dev server on http://localhost:5173 ..." -ForegroundColor Cyan
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$repo\frontend'; npm run dev -- --port 5173"
  Start-Sleep -Seconds 3
} else {
  Write-Host "Vite dev server already running on http://localhost:5173" -ForegroundColor Green
}

$page = switch ($Edition) {
  "tower" { "tower.html" }
  "three" { "game.html" }
  "home"  { "index.html" }
  default { "babylon.html" }
}
$url = "http://localhost:5173/$page"
Write-Host ""
Write-Host "READY! Latest build from origin/main:" -ForegroundColor Green
Write-Host "  Combined Heist (Default) : http://localhost:5173/babylon.html"
Write-Host "  5-Floor Vertical Tower   : http://localhost:5173/tower.html"
Write-Host "  Three.js 5-Floor HQ      : http://localhost:5173/game.html"
Write-Host "  Landing Page             : http://localhost:5173/index.html"
Write-Host ""

if (-not $NoBrowser) {
  Start-Process $url
}
