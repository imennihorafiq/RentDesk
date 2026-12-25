@echo off
title RentDesk Server
cd /d "%~dp0"

echo ========================================
echo   RentDesk - Starting Full Application
echo ========================================

if not exist "rentdesk-ui\dist\index.html" (
  echo [1/3] Building React frontend...
  cd rentdesk-ui
  call npm run build
  cd ..
) else (
  echo [1/3] Built frontend found.
)

echo [2/3] Starting Express + PostgreSQL server...
echo Opening http://localhost:4000 in 2 seconds...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:4000"

cd backend
node src/server.js
pause