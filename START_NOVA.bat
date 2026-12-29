@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0START_NOVA.ps1"
if errorlevel 1 (
  echo.
  echo NOVA could not start. Read the error above.
  pause
  exit /b 1
)
exit /b 0
