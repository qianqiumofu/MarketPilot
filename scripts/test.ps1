$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
& .\.venv\Scripts\python.exe -m pytest services\api\tests -q
if ($LASTEXITCODE -ne 0) { throw 'Backend tests failed.' }
npm test
if ($LASTEXITCODE -ne 0) { throw 'Frontend tests failed.' }
npm run typecheck
if ($LASTEXITCODE -ne 0) { throw 'Type checking failed.' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }
Write-Host "All checks passed." -ForegroundColor Green
