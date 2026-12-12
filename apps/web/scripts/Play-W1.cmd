@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if not exist "dist\index.html" (
  echo Demo files missing. Check the dist folder.
  pause
  exit /b 1
)
node serve-private.mjs dist 5378 127.0.0.1 --local-play
if errorlevel 1 pause
