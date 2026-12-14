@echo off
cd /d "%~dp0"
node tools\launch.mjs --wpf
if errorlevel 1 pause
