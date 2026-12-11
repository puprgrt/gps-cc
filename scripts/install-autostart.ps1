param(
  [switch]$AtBoot
)

$ErrorActionPreference = 'Stop'

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$BatchPath = Join-Path $ProjectRoot 'start-all.bat'
$StartupDir = [Environment]::GetFolderPath('Startup')
$ShortcutPath = Join-Path $StartupDir 'GPS-CC AutoStart.lnk'
$TaskName = 'GPS-CC AutoStart'

if (-not (Test-Path $BatchPath)) {
  throw "File start-all.bat tidak ditemukan di: $BatchPath"
}

if ($AtBoot) {
  $Action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$BatchPath`" --auto" -WorkingDirectory $ProjectRoot
  $Trigger = New-ScheduledTaskTrigger -AtStartup
  $Principal = New-ScheduledTaskPrincipal -UserId 'NT AUTHORITY\SYSTEM' -LogonType ServiceAccount -RunLevel Highest
  $Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable

  Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Principal $Principal -Settings $Settings -Force | Out-Null
  Write-Output "Task Scheduler '$TaskName' (AtStartup / SYSTEM) berhasil didaftarkan."
  exit 0
}

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = $BatchPath
$Shortcut.Arguments = '--auto'
$Shortcut.WorkingDirectory = $ProjectRoot
$Shortcut.WindowStyle = 7
$Shortcut.Description = 'Auto-start GPS-CC + GUI Monitor (Baileys WA Server + Next.js Web App)'
if (Test-Path (Join-Path $ProjectRoot 'app\favicon.ico')) {
  $Shortcut.IconLocation = (Join-Path $ProjectRoot 'app\favicon.ico')
}
$Shortcut.Save()

Write-Output "Shortcut Startup berhasil dibuat: $ShortcutPath"
