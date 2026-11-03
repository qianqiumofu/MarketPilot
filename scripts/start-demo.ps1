param([int]$Port = 8000, [switch]$Build)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
if (!(Test-Path '.venv/Scripts/python.exe')) { throw 'Run scripts/setup.ps1 first.' }
if ($Build -or !(Test-Path 'apps/customer-web/dist/index.html') -or !(Test-Path 'apps/supermarket-web/dist/index.html')) {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
}
Write-Host "Customer:    http://127.0.0.1:$Port/" -ForegroundColor Green
Write-Host "Supermarket: http://127.0.0.1:$Port/admin/" -ForegroundColor Green
Write-Host "API docs:    http://127.0.0.1:$Port/docs" -ForegroundColor Green
& ./.venv/Scripts/python.exe -m uvicorn app.main:app --app-dir services/api --host 127.0.0.1 --port $Port
if ($LASTEXITCODE -ne 0) { throw 'Demo service stopped with an error.' }
