@echo off
title RentDesk Server
cd /d "%~dp0"

echo ========================================
echo   RentDesk - Starting Full Application
echo ========================================

where java >nul 2>nul
if errorlevel 1 (
  echo Java bulunamadi. JDK 21 veya ustunu kurun: https://adoptium.net
  pause
  exit /b 1
)

if not exist "rentdesk-ui\dist\index.html" (
  echo [1/2] Building React frontend...
  cd rentdesk-ui
  if not exist node_modules call npm install
  call npm run build
  cd ..
) else (
  echo [1/2] Built frontend found.
)

echo [2/2] Starting Spring Boot + PostgreSQL server...
echo Open http://localhost:4000 when you see "Started RentDeskApplication".
start "" cmd /c "timeout /t 15 /nobreak >nul && start http://localhost:4000"

cd backend
call mvnw.cmd -q spring-boot:run
pause
