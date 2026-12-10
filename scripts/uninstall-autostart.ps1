$ErrorActionPreference = 'Stop'

$StartupDir = [Environment]::GetFolderPath('Startup')
$ShortcutPath = Join-Path $StartupDir 'GPS-CC AutoStart.lnk'
$TaskName = 'GPS-CC AutoStart'

if (Test-Path $ShortcutPath) {
  Remove-Item -Path $ShortcutPath -Force
  Write-Output "Shortcut Startup dihapus: $ShortcutPath"
} else {
  Write-Output "Shortcut Startup tidak ditemukan."
}

$existingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($existingTask) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Output "Task Scheduler '$TaskName' dihapus."
}
