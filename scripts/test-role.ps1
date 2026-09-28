param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("A", "B", "C", "D")]
  [string]$Role
)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$python = ".\.venv\Scripts\python.exe"
if (-not (Test-Path $python)) { throw "Missing .venv. Run .\scripts\setup.ps1 first." }

Write-Host "Testing role $Role..." -ForegroundColor Cyan
switch ($Role) {
  "A" { & $python -m pytest services/api/tests/test_a_catalog_pricing.py -q }
  "B" {
    & $python -m pytest services/api/tests/test_b_vision_placement.py -q
    npm run test -w @marketpilot/supermarket-web
    npm run typecheck -w @marketpilot/supermarket-web
    npm run build -w @marketpilot/supermarket-web
  }
  "C" { & $python -m pytest services/api/tests/test_c_agent_recommendation.py -q }
  "D" {
    & $python -m pytest services/api/tests/test_d_navigation.py -q
    npm run test -w @marketpilot/customer-web
    npm run typecheck -w @marketpilot/customer-web
    npm run build -w @marketpilot/customer-web
  }
}
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "ROLE $Role PASSED - safe to open a PR." -ForegroundColor Green