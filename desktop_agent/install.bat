@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  echo Python launcher was not found. Install Python 3.10 or newer first.
  pause
  exit /b 1
)
py -3.10 -m venv .venv
if errorlevel 1 goto fail
call .venv\Scripts\activate.bat
python -m pip install --upgrade pip
if errorlevel 1 goto fail
pip install -r requirements.txt
if errorlevel 1 goto fail
if not exist .env copy .env.example .env
 echo.
echo Installation complete. Edit desktop_agent\.env and set NOVA_DESKTOP_TOKEN.
echo Start with run.bat after setting the token.
pause
exit /b 0
:fail
echo Installation failed. Read the error above.
pause
exit /b 1
