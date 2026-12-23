@echo off
setlocal EnableExtensions

title Resume Atlas

set "RESUME_ATLAS_ROOT=%~dp0"
set "RESUME_ATLAS_APP=%RESUME_ATLAS_ROOT%resume-browser"

if not exist "%RESUME_ATLAS_APP%\server.js" (
  echo.
  echo Resume Atlas could not find:
  echo   "%RESUME_ATLAS_APP%\server.js"
  echo.
  echo Keep this launcher in the repository root beside the resume-browser folder.
  pause
  exit /b 1
)

where node.exe >nul 2>nul
if errorlevel 1 (
  echo.
  echo Resume Atlas requires Node.js 18 or newer.
  echo Download it from https://nodejs.org/ and run this launcher again.
  pause
  exit /b 1
)

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo.
  echo Resume Atlas could not find npm.cmd on PATH.
  echo Reinstall Node.js with npm enabled, then run this launcher again.
  pause
  exit /b 1
)

if not "%~1"=="" (
  if not exist "%~f1\" (
    echo.
    echo Resume Atlas could not find the archive folder:
    echo   "%~f1"
    pause
    exit /b 1
  )
  set "RESUME_ATLAS_ARCHIVE_DIR=%~f1"
) else if not defined RESUME_ATLAS_ARCHIVE_DIR (
  set "RESUME_ATLAS_ARCHIVE_DIR=%RESUME_ATLAS_ROOT%"
)

if not defined RESUME_ATLAS_PORT set "RESUME_ATLAS_PORT=43117"
if not defined RESUME_ATLAS_NO_BROWSER set "OPEN_FIREFOX=1"

pushd "%RESUME_ATLAS_APP%"

if not exist "node_modules\express\package.json" (
  echo.
  echo Installing Resume Atlas dependencies...
  call npm.cmd ci
  if errorlevel 1 (
    echo.
    echo Dependency installation failed.
    popd
    pause
    exit /b 1
  )
)

echo.
echo Starting Resume Atlas
echo Archive: %RESUME_ATLAS_ARCHIVE_DIR%
echo Preferred address: http://127.0.0.1:%RESUME_ATLAS_PORT%
echo Close this window or press Ctrl+C to stop the server.
echo.

node server.js
set "RESUME_ATLAS_EXIT=%ERRORLEVEL%"

popd

if not "%RESUME_ATLAS_EXIT%"=="0" (
  echo.
  echo Resume Atlas stopped with exit code %RESUME_ATLAS_EXIT%.
  pause
)

exit /b %RESUME_ATLAS_EXIT%
