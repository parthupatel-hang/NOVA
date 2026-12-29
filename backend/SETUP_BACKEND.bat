@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo   NOVA Backend Setup
echo ==========================================

where py >nul 2>nul
if errorlevel 1 (
  echo Python launcher was not found. Install Python 3.10 or newer.
  pause
  exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
  echo Creating Python virtual environment...
  py -3.10 -m venv .venv
  if errorlevel 1 (
    echo Could not create the virtual environment.
    pause
    exit /b 1
  )
)

echo Installing backend requirements...
".venv\Scripts\python.exe" -m pip install --upgrade pip
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (
  echo Dependency installation failed.
  pause
  exit /b 1
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo.
  echo Created backend\.env. Add your PostgreSQL password and Gemini API key.
  notepad ".env"
  echo Save the file, then run START_NOVA.bat again.
  pause
  exit /b 0
)

echo Backend setup is complete.
pause
