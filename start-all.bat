@echo off
TITLE GPS-CC Launcher - Garut Public Service AI Command Center
cd /d "%~dp0"

if not exist "%~dp0logs" mkdir "%~dp0logs"

REM Memastikan PATH menyertakan Node.js (standar & VS fallback)
SET "STD_NODE=C:\Program Files\nodejs"
IF EXIST "%STD_NODE%" (
    SET "PATH=%STD_NODE%;%PATH%"
)
SET "VS_NODE=C:\Program Files\Microsoft Visual Studio\18\Community\MSBuild\Microsoft\VisualStudio\NodeJs"
IF EXIST "%VS_NODE%" (
    SET "PATH=%VS_NODE%;%PATH%"
)

REM Tunggu sebentar jika dipanggil saat auto-start agar jaringan/disk siap
if /I "%~1"=="--auto" (
    ping -n 6 127.0.0.1 >nul
)

REM Jalankan Desktop GUI Server Monitor yang otomatis menyalakan & memantau kedua server (Port 3001 & 3000)
start "" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -File "%~dp0scripts\gps-cc-monitor.ps1" -AutoStartServers
