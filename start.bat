@echo off
cd /d "%~dp0"
if not exist node_modules call npm install --ignore-scripts
start "" http://localhost:4321
node server.mjs
pause
