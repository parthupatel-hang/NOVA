@echo off
setlocal
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (
  echo Run install.bat first.
  pause
  exit /b 1
)
if not exist .env (
  echo Create .env from .env.example and set NOVA_DESKTOP_TOKEN first.
  pause
  exit /b 1
)
for /f "usebackq tokens=1,* delims==" %%A in (".env") do if "%%A"=="NOVA_DESKTOP_TOKEN" set "NOVA_DESKTOP_TOKEN=%%B"
for /f "usebackq tokens=1,* delims==" %%A in (".env") do if "%%A"=="NOVA_DESKTOP_CORS" set "NOVA_DESKTOP_CORS=%%B"
if "%NOVA_DESKTOP_TOKEN%"=="" (
  echo NOVA_DESKTOP_TOKEN is empty. Edit .env first.
  pause
  exit /b 1
)
.venv\Scripts\python.exe -m uvicorn nova_desktop_agent.main:app --host 127.0.0.1 --port 8765
