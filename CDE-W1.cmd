@echo off
setlocal
cd /d "%~dp0apps\web" || (pause & exit /b 1)
echo SECsim - Week 1 screenplay / private development CDE
echo Open http://127.0.0.1:5190/cde.html?theme=local#/screenplay/01
echo Export your draft, review it on a branch and open a GitHub pull request.
echo Press Ctrl+C to stop.
node "node_modules\vite\bin\vite.js" --config vite.cde.config.ts --host 127.0.0.1 --port 5190 --strictPort
if errorlevel 1 pause
