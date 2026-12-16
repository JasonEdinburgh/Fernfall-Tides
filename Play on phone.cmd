@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo This optional helper requires Node.js on the PC. You can play Fernfall-Alices-Wilds.html directly on a PC without installing anything.
  pause
  exit /b 1
)
node phone.mjs --lan
if errorlevel 1 pause
