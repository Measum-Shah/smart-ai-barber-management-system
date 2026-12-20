@echo off
title Smart Barber AI - Web Launcher
echo ============================================================
echo   Smart Barber AI - Starting Complete Web Platform
echo ============================================================
echo.

cd /d "%~dp0"

echo [1/3] Starting Python FastAPI AI Service (Port 8001)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":8001 " ^| findstr "LISTENING"') do taskkill /F /PID %%a >nul 2>&1
if exist "web-app\ai-service\.venv\Scripts\uvicorn.exe" (
    start "Smart Barber AI - FastAPI (8001)" cmd /k "cd /d "%~dp0web-app\ai-service" && .venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8001"
) else (
    start "Smart Barber AI - FastAPI (8001)" cmd /k "cd /d "%~dp0web-app\ai-service" && python -m uvicorn app.main:app --host 127.0.0.1 --port 8001"
)

echo [2/3] Starting Express API Server (Port 5000)...
start "Smart Barber AI - Express Server (5000)" cmd /k "cd /d "%~dp0web-app\server" && npm run dev"

echo [3/3] Starting React + Tailwind Client (Port 5173)...
start "Smart Barber AI - React Client (5173)" cmd /k "cd /d "%~dp0web-app\client" && npm run dev"

echo.
echo All services launched in separate windows:
echo   - React Client : http://localhost:5173
echo   - Express API  : http://localhost:5000/api/health
echo   - FastAPI AI   : http://127.0.0.1:8001/health
echo.
pause
