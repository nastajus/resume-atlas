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
if not defined RESUME_ATLAS_STATE_DIR set "RESUME_ATLAS_STATE_DIR=%LOCALAPPDATA%\Resume Atlas"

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

popd

powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; New-Item -ItemType Directory -Force -Path $env:RESUME_ATLAS_STATE_DIR | Out-Null; $process = Start-Process -FilePath 'node.exe' -ArgumentList 'server.js' -WorkingDirectory $env:RESUME_ATLAS_APP -WindowStyle Hidden -RedirectStandardOutput (Join-Path $env:RESUME_ATLAS_STATE_DIR 'server.log') -RedirectStandardError (Join-Path $env:RESUME_ATLAS_STATE_DIR 'server-error.log') -PassThru; Set-Content -LiteralPath (Join-Path $env:RESUME_ATLAS_STATE_DIR 'server.pid') -Value $process.Id"
if errorlevel 1 (
  echo.
  echo Resume Atlas could not start its background server.
  pause
  exit /b 1
)

exit /b 0
