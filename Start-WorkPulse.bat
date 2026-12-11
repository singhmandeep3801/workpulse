@echo off
setlocal enabledelayedexpansion
title WorkPulse - Localhost Launcher
cd /d "%~dp0"

echo ============================================================
echo   WorkPulse - Commercial Work Operations Platform
echo ============================================================
echo.

:: 1. Check Node.js installation
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed on this computer.
  echo Please install Node.js LTS ^(18+^) from: https://nodejs.org
  echo Then double-click Start-WorkPulse.bat again.
  echo.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -v') do set NODE_VER=%%v
echo [OK] Detected Node.js %NODE_VER%

:: 2. Auto-install dependencies on first run if node_modules is missing
if not exist "node_modules" (
  echo.
  echo [SETUP] First-time launch: installing dependencies ^(npm install^)...
  echo         This runs only once and takes about 20-40 seconds.
  echo.
  call npm install
  if errorlevel 1 (
    echo.
    echo [ERROR] npm install failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo.
echo [START] Launching WorkPulse on http://localhost:5174 ...
echo.
echo   Demo Password for ALL accounts: password123
echo   - Delivery Lead : jordan.lead@northstar.work
echo   - Admin         : priya.admin@northstar.work
echo   - Worker        : wes.eng@northstar.work
echo   - Finance       : sophia.fin@northstar.work
echo   - Client Guest  : claire.client@helion.example
echo   - Org 2 Owner   : diana.owner@meridian.work
echo.
echo   See DEMO_CREDENTIALS.txt for the full role list.
echo   Keep this window open while using WorkPulse. Press Ctrl+C to stop.
echo ============================================================
echo.

:: 3. Open default browser automatically after 3 seconds
start "" /b cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:5174"

:: 4. Start Vite dev server
call npm run dev -- --host 127.0.0.1 --port 5174

pause
