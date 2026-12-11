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
    ping -n 8 127.0.0.1 >nul
)

echo Membuka GPS-CC Server Monitor & Command Center...
REM Jalankan Desktop GUI Server Monitor secara visible (Normal window) dengan auto-start server
start "" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Normal -STA -File "%~dp0scripts\gps-cc-monitor.ps1" -AutoStartServers
