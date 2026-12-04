@echo off
rem 调试用启动（有黑窗、能看见日志）。日常请双击「启动.vbs」。
cd /d "%~dp0"
if not exist data mkdir data
where node >nul 2>nul
if errorlevel 1 (
  echo 没找到 node，请先装 Node.js
  pause
  exit /b 1
)
start "" /min cmd /c "node server.mjs >> data\server.log 2>&1"
timeout /t 2 /nobreak >nul
set EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe
if not exist "%EDGE%" set EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe
start "" "%EDGE%" --app=http://127.0.0.1:4123 --window-size=600,940 --user-data-dir="%LOCALAPPDATA%\DeskBuddy\edge"
