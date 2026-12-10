@echo off
TITLE GPS-CC Launcher - Garut Public Service AI Command Center
COLOR 0A
cd /d "%~dp0"

set "AUTO_MODE=0"
if /I "%~1"=="--auto" set "AUTO_MODE=1"

echo ============================================================
echo   GPS-CC GARUT PUBLIC SERVICE AI COMMAND CENTER LAUNCHER
echo ============================================================
echo.

REM Memastikan PATH menyertakan Node.js (standar & VS fallback)
SET "STD_NODE=C:\Program Files\nodejs"
IF EXIST "%STD_NODE%" (
    SET "PATH=%STD_NODE%;%PATH%"
)
SET "VS_NODE=C:\Program Files\Microsoft Visual Studio\18\Community\MSBuild\Microsoft\VisualStudio\NodeJs"
IF EXIST "%VS_NODE%" (
    SET "PATH=%VS_NODE%;%PATH%"
)

REM Tunggu sebentar jika dipanggil saat auto-start agar jaringan/disk siap (tanpa error input redirection)
if "%AUTO_MODE%"=="1" (
    ping -n 6 127.0.0.1 >nul
)

REM [1/2] Baileys WhatsApp Backend Server (Port 3001)
netstat -ano | findstr ":3001 " | findstr "LISTENING" >nul
if errorlevel 1 (
    echo [1/2] Memulai Baileys WhatsApp Backend Server ^(Port 3001^)...
    if "%AUTO_MODE%"=="1" (
        start "PUPR Garut - Baileys WhatsApp Server" /min cmd /k "SET PATH=%PATH% && cd /d "%~dp0" && npm run server:baileys"
    ) else (
        start "PUPR Garut - Baileys WhatsApp Server" cmd /k "SET PATH=%PATH% && cd /d "%~dp0" && npm run server:baileys"
    )
) else (
    echo [1/2] Baileys WhatsApp Server ^(Port 3001^) sudah berjalan, dilewati.
)

REM [2/2] Next.js Production Web App (Port 3000)
netstat -ano | findstr ":3000 " | findstr "LISTENING" >nul
if errorlevel 1 (
    echo [2/2] Memulai Next.js Production Web App ^(Port 3000^)...
    if "%AUTO_MODE%"=="1" (
        start "PUPR Garut - Next.js Command Center" /min cmd /k "SET PATH=%PATH% && cd /d "%~dp0" && npm run start"
    ) else (
        start "PUPR Garut - Next.js Command Center" cmd /k "SET PATH=%PATH% && cd /d "%~dp0" && npm run start"
    )
) else (
    echo [2/2] Next.js Command Center ^(Port 3000^) sudah berjalan, dilewati.
)

echo.
echo ============================================================
echo   GPS-CC STATUS READY!
echo   - Web App Command Center : http://localhost:3000
echo   - Baileys WhatsApp Server: http://localhost:3001
echo ============================================================
echo.

if "%AUTO_MODE%"=="0" (
    pause
)
