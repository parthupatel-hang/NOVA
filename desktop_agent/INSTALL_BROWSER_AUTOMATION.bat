@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Run START_NOVA.bat once so the Desktop Agent environment is created.
  pause
  exit /b 1
)
echo Installing Playwright and the NOVA-owned Chromium browser profile runtime...
.venv\Scripts\python.exe -m pip install --default-timeout=120 --retries 10 -r requirements-browser.txt
if errorlevel 1 goto fail
.venv\Scripts\python.exe -m playwright install chromium
if errorlevel 1 goto fail
echo.
echo Browser automation installation completed.
echo Restart NOVA before using browser page-reading, tab, and link-control tools.
pause
exit /b 0
:fail
echo Browser automation installation failed. Basic URL opening still uses the default browser.
pause
exit /b 1
