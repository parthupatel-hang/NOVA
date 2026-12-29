@echo off
setlocal
cd /d "%~dp0"

echo.
echo ==========================================
echo   NOVA - Your Personal AI System
echo ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed.
  echo Install Node.js 20+ and run this file again.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing NOVA UI dependencies for the first run...
  call npm install
  if errorlevel 1 (
    echo.
    echo Dependency installation failed.
    pause
    exit /b 1
  )
)

echo.
echo Starting NOVA...
echo Keep this window open while NOVA is running.
echo.
call npm run dev
pause
