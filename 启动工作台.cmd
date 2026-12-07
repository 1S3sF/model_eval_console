@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\.bin\next.cmd" (
  echo Please run npm ci --ignore-scripts in this folder first.
  pause
  exit /b 1
)
echo EvalStudio: http://127.0.0.1:3026
echo Keep this window open. Press Ctrl+C to stop.
call npm run dev
