$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
& .\.venv\Scripts\python.exe -m pytest services\api\tests -q
npm test
npm run typecheck
Write-Host "All checks passed." -ForegroundColor Green