param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$projectPython = Join-Path $projectRoot '.venv\Scripts\python.exe'
$processes = @(Get-CimInstance Win32_Process -Filter "name = 'python.exe'")
$servers = @($processes | Where-Object {
    $_.ExecutablePath -eq $projectPython -and
    $_.CommandLine -like '* -m uvicorn app.main:app --app-dir services/api *'
})
if ($servers.Count -eq 0) {
    Write-Host 'This project is already stopped.'
    exit 0
}
foreach ($server in $servers) {
    # Windows virtual environments may launch a base-Python child process.
    $children = @($processes | Where-Object {
        $_.ParentProcessId -eq $server.ProcessId -and
        $_.CommandLine -like '* -m uvicorn app.main:app --app-dir services/api *'
    })
    foreach ($target in @($children) + @($server)) {
        if ($CheckOnly) {
            Write-Host "Verified project service PID: $($target.ProcessId)"
        } else {
            Stop-Process -Id $target.ProcessId -ErrorAction SilentlyContinue
        }
    }
}
if (!$CheckOnly) { Write-Host 'MarketPilot stopped. You can close this window.' }
