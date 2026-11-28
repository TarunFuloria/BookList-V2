@echo off
echo ============================================
echo  MyDeepwork - Build as Administrator
echo ============================================
echo.

cd /d "%~dp0"

echo [1/3] Adding Windows Defender exclusion...
powershell -Command "Add-MpPreference -ExclusionPath '%~dp0' -ErrorAction SilentlyContinue"

echo [2/3] Cleaning previous build output...
if exist dist-output rmdir /s /q dist-output
if exist dist-electron rmdir /s /q dist-electron

echo [3/3] Building Windows .exe (this takes 3-5 minutes)...
set CSC_IDENTITY_AUTO_DISCOVERY=false
set WIN_CSC_LINK=
npx electron-builder --win --x64 --publish never

echo.
echo ============================================
if %ERRORLEVEL% == 0 (
    echo  BUILD SUCCESSFUL!
    echo  Output: dist-output\
    dir dist-output\*.exe /s /b 2>nul
) else (
    echo  BUILD FAILED - Exit code: %ERRORLEVEL%
)
echo ============================================
pause
