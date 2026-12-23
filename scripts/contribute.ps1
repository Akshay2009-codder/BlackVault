# BlackVault — Safe Direct-to-Main Contribute Script (Windows PowerShell)
# Always pulls the latest origin/main first, commits directly on `main`, and pushes to GitHub
# so both collaborators immediately get the newest version on their next run.

param(
  [string]$Message = ""
)

$ErrorActionPreference = "Continue"
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

# Ensure we are on `main` (never left on a local/side branch!)
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne "main") {
  Write-Host "Switching from '$branch' to 'main'..." -ForegroundColor Yellow
  git checkout main
  if ($LASTEXITCODE -ne 0) { Write-Error "Could not switch to 'main'."; exit 1 }
}

# Check for changes
$dirty = git status --porcelain
if (-not $dirty) {
  Write-Host "No local changes to commit. Pulling latest origin/main anyway..." -ForegroundColor Yellow
  git pull --rebase origin main
  exit 0
}

Write-Host "Changes to contribute to 'main':" -ForegroundColor Cyan
git status -s
Write-Host ""

if (-not $Message) {
  $Message = Read-Host "Enter commit message"
}
if (-not $Message -or -not $Message.Trim()) {
  Write-Error "Commit message cannot be empty."
  exit 1
}

# Stage all changes (respects .gitignore — DBs, logs, node_modules, dist excluded!)
git add -A
git commit -m "$Message"
if ($LASTEXITCODE -ne 0) { Write-Error "Commit failed."; exit 1 }

# Rebase onto any commit your friend pushed in the last few minutes before pushing
Write-Host "Syncing with origin/main before pushing..." -ForegroundColor Cyan
git fetch origin main
git pull --rebase origin main
if ($LASTEXITCODE -ne 0) {
  Write-Error "Conflict detected while rebasing onto origin/main! Resolve conflicts, then run: git rebase --continue ; git push origin main"
  exit 1
}

# Push straight to origin/main (never a local-only commit)
git push origin main
if ($LASTEXITCODE -ne 0) {
  Write-Error "Push failed! Check GitHub access/authentication."
  exit 1
}

$sha = (git rev-parse --short HEAD).Trim()
Write-Host ""
Write-Host "SUCCESS! Pushed commit $sha to origin/main." -ForegroundColor Green
Write-Host "Your friend can run 'run-latest.bat' right now to play your update!" -ForegroundColor Green
