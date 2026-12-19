@echo off
title CogniVault - Business Intelligence
cd /d "%~dp0"

echo ==========================================
echo          COGNIVAULT 3.0
echo    Business Decision Intelligence
echo ==========================================
echo.
echo Starting application...
echo.
echo Dashboard: http://127.0.0.1:8090
echo API Docs: http://127.0.0.1:8090/docs
echo.

".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8090

pause
