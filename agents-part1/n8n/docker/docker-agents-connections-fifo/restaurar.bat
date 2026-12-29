@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
 echo Se necesita Node.js 18 o superior en Windows. Instala Node.js LTS.
 pause
 exit /b 1
)
node.exe actualizar.mjs --restaurar
set "result=%errorlevel%"
pause
exit /b %result%
