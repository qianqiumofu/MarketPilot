@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0.."
if exist ".venv\Scripts\python.exe" (
    .venv\Scripts\python.exe scripts\launch.py %*
    goto finished
)
where py >nul 2>nul
if not errorlevel 1 (
    py -3 scripts\launch.py %*
    goto finished
)
where python >nul 2>nul
if not errorlevel 1 (
    python scripts\launch.py %*
    goto finished
)
echo Python 3.11+ was not found. Install Python, enable PATH, and try again.
:finished
if errorlevel 1 pause
endlocal
