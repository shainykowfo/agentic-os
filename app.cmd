@echo off
rem Run from source: npm install, then double-click this file.
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
  echo Electron is not installed. Run: npm install
  pause
  exit /b 1
)
start "" "node_modules\electron\dist\electron.exe" "%~dp0."
