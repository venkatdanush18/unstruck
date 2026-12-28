@echo off
rem Double-click to start Unstruck on Windows. Needs Node.js 18 or newer and Chrome or Edge.
setlocal
title Unstruck
cd /d "%~dp0"

if not exist "launch.mjs" (
  echo.
  echo Unstruck could not find its files.
  echo If you opened this from a ZIP file, choose "Extract All" first, then start it from the extracted folder.
  echo.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Unstruck needs Node.js, which is not installed on this computer.
  echo Install the LTS version from https://nodejs.org, then start Unstruck again.
  echo.
  pause
  exit /b 10
)

node launch.mjs
set "RESULT=%errorlevel%"
if not "%RESULT%"=="0" pause
exit /b %RESULT%
