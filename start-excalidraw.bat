@echo off
title Excalidraw (production)
cd /d D:\excalidraw\excalidraw-app

echo ============================================================
echo  Excalidraw local server (production build)
echo  - Browser will auto-open at http://localhost:5001
echo  - Keep this window open while you use Excalidraw
echo  - Close this window (or press Ctrl+C) to stop the server
echo ============================================================
echo.

REM Free port 5001 from any leftover instance (e.g. after window was closed)
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":5001" ^| findstr LISTENING') do (
    echo Cleaning up previous instance ^(PID %%a^)...
    taskkill /F /PID %%a >nul 2>&1
)

echo Starting Excalidraw...
echo.

call yarn serve

echo.
echo Server has stopped. Press any key to close this window.
pause >nul
