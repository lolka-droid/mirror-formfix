@echo off
cd /d "%~dp0"

REM Use PowerShell launcher to avoid cmd encoding issues
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dev.ps1"

if errorlevel 1 (
  echo.
  echo Startup failed. Check port and Node.js.
)
echo.
pause
