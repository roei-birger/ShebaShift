@echo off
setlocal EnableExtensions EnableDelayedExpansion

cd /d "%~dp0"
set "ROOT=%cd%"
set "VENV_DIR=%ROOT%\.venv"
set "PYTHON_EXE=%VENV_DIR%\Scripts\python.exe"
set "PIP_EXE=%VENV_DIR%\Scripts\pip.exe"

echo ==========================================
echo ShebaShift - Full Local Launcher
echo ==========================================
echo.

where npm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] npm is not installed or not available in PATH.
    echo Install Node.js and try again.
    pause
    exit /b 1
)

where py >nul 2>&1
if errorlevel 1 (
    where python >nul 2>&1
    if errorlevel 1 (
        echo [ERROR] Python is not installed or not available in PATH.
        echo Install Python 3.11+ and try again.
        pause
        exit /b 1
    )
)

if not exist "%PYTHON_EXE%" (
    echo [INFO] Creating Python virtual environment...
    where py >nul 2>&1
    if not errorlevel 1 (
        py -3.11 -m venv "%VENV_DIR%" 2>nul
        if errorlevel 1 (
            py -3 -m venv "%VENV_DIR%"
        )
    ) else (
        python -m venv "%VENV_DIR%"
    )
)

if not exist "%PYTHON_EXE%" (
    echo [ERROR] Failed to create Python virtual environment.
    pause
    exit /b 1
)

echo [INFO] Upgrading pip...
call "%PYTHON_EXE%" -m pip install --upgrade pip
if errorlevel 1 goto :install_failed

echo.
echo [INFO] Installing backend dependencies...
call "%PIP_EXE%" install -r "%ROOT%\backend\requirements.txt"
if errorlevel 1 goto :install_failed

echo.
echo [INFO] Installing frontend dependencies...
cd /d "%ROOT%\frontend"
call npm install
if errorlevel 1 goto :install_failed

cd /d "%ROOT%"

echo.
echo [INFO] Closing previous ShebaShift processes on ports 8000 and 5173 if they exist...
call :kill_port 8000
call :kill_port 5173

echo.
echo [INFO] Starting backend on http://localhost:8000 ...
start "ShebaShift Backend" cmd /k "cd /d "%ROOT%\backend" && "%PYTHON_EXE%" -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload"

echo [INFO] Starting frontend on http://localhost:5173 ...
start "ShebaShift Frontend" cmd /k "cd /d "%ROOT%\frontend" && npm run dev -- --host 0.0.0.0 --port 5173"

echo.
echo [INFO] Waiting a few seconds before opening the browser...
timeout /t 6 /nobreak >nul
start "" "http://localhost:5173"

echo.
echo [DONE] ShebaShift is launching.
echo Backend:  http://localhost:8000
echo Frontend: http://localhost:5173
echo.
echo Close the backend/frontend terminal windows to stop the app.
exit /b 0

:install_failed
echo.
echo [ERROR] Installation failed. Fix the error above and run this file again.
pause
exit /b 1

:kill_port
set "TARGET_PORT=%~1"
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /r /c:":%TARGET_PORT% .*LISTENING"') do (
    echo [INFO] Stopping process %%P on port %TARGET_PORT% ...
    taskkill /PID %%P /F >nul 2>&1
)
exit /b 0
