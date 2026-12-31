@echo off
chcp 65001 >nul
cd /d "%~dp0"
node tools/connect-ai.mjs
echo.
pause
