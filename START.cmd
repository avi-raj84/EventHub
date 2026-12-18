@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || goto missing
cd backend
if not exist node_modules\express call npm.cmd ci || goto fail
cd ..\frontend
if not exist node_modules\vite call npm.cmd ci || goto fail
cd ..\backend
if exist .env (
  node setup.js --demo
) else (
  powershell.exe -NoProfile -Command "$p=Read-Host 'Local PostgreSQL password for postgres' -AsSecureString; $env:EVENTHUB_PG_PASSWORD=[System.Net.NetworkCredential]::new('', $p).Password; node setup.js --demo; exit $LASTEXITCODE"
)
if errorlevel 1 goto fail
start "EventHub API" cmd /k "npm.cmd start"
cd ..\frontend
call npm.cmd run dev -- --port 5173 --strictPort --open
if errorlevel 1 goto fail
exit /b
:missing
echo Install Node.js 22.12 or newer.
:fail
echo Check the error above and see README.md for manual setup.
pause
