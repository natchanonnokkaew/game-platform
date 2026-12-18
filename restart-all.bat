@echo off
echo Closing old backend/frontend/studio (node.exe)...
taskkill /F /IM node.exe >nul 2>&1
timeout /t 2 /nobreak >nul
cd /d "%~dp0"
start "HAFTSTAR - npm run dev" cmd /k "npm run dev"
