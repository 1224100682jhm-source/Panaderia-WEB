@echo off
setlocal
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\panaderia.ps1" %*
if errorlevel 1 pause
if "%~1"=="" pause
endlocal
