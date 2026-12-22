@echo off
title ELVARIS studio
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0installer\windows.ps1" %*
echo.
pause
