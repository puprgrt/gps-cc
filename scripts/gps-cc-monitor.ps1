param(
  [switch]$AutoStartServers
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

[System.Windows.Forms.Application]::EnableVisualStyles()

# Single-instance check using session-local named Mutex
$createdNew = $false
$mutex = $null
try {
  $mutex = New-Object System.Threading.Mutex($true, 'Local\GPSCC_Desktop_Server_Monitor', [ref]$createdNew)
} catch [System.UnauthorizedAccessException] {
  $createdNew = $false
}
if (-not $createdNew) {
  if ($mutex) { $mutex.Dispose() }
  [System.Windows.Forms.MessageBox]::Show(
    'GPS-CC Server Monitor sudah berjalan. Periksa System Tray di pojok kanan bawah.',
    'GPS-CC Monitor',
    [System.Windows.Forms.MessageBoxButtons]::OK,
    [System.Windows.Forms.MessageBoxIcon]::Information
  ) | Out-Null
  exit 0
}

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$LogsDir = Join-Path $ProjectRoot 'logs'
if (-not (Test-Path $LogsDir)) {
  New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null
}
$BaileysLogPath = Join-Path $LogsDir 'baileys-server.log'
$NextJsLogPath = Join-Path $LogsDir 'nextjs-server.log'
$FaviconPath = Join-Path $ProjectRoot 'app\favicon.ico'

# Ensure Node.js path availability
$nodePaths = @(
  'C:\Program Files\nodejs',
  'C:\Program Files\Microsoft Visual Studio\18\Community\MSBuild\Microsoft\VisualStudio\NodeJs'
)
foreach ($np in $nodePaths) {
  if ((Test-Path $np) -and ($env:PATH -notlike "*$np*")) {
    $env:PATH = "$np;$env:PATH"
  }
}

function Get-BaileysApiKey {
  $envPath = Join-Path $ProjectRoot '.env'
  if (Test-Path $envPath) {
    $line = Get-Content $envPath -ErrorAction SilentlyContinue | Where-Object { $_ -match '^\s*BAILEYS_API_KEY\s*=' } | Select-Object -First 1
    if ($line) {
      $val = ($line -split '=', 2)[1].Trim().Trim('"').Trim("'")
      if ($val) { return $val }
    }
  }
  return 'pupr-garut-baileys-key-2026'
}

function Get-ListeningPid([int]$Port) {
  try {
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($conn) { return [int]$conn.OwningProcess }
  } catch {}
  try {
    $lines = netstat -ano | Select-String ":$Port\s+.*LISTENING\s+(\d+)"
    if ($lines) {
      $m = [regex]::Match($lines[0].Line, 'LISTENING\s+(\d+)')
      if ($m.Success) { return [int]$m.Groups[1].Value }
    }
  } catch {}
  return $null
}

function Test-HttpHealth([string]$Url, [hashtable]$Headers = @{}) {
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  try {
    $resp = Invoke-WebRequest -Uri $Url -Headers $Headers -TimeoutSec 2 -UseBasicParsing -ErrorAction Stop
    $sw.Stop()
    return @{ Ok = $true; StatusCode = [int]$resp.StatusCode; Body = $resp.Content; LatencyMs = $sw.ElapsedMilliseconds }
  } catch {
    $sw.Stop()
    $code = 0
    try {
      if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    } catch {}
    return @{ Ok = $false; StatusCode = $code; Body = ''; LatencyMs = $sw.ElapsedMilliseconds; Error = $_.Exception.Message }
  }
}

function Start-ServerProcess([string]$Kind) {
  if ($Kind -eq 'baileys') {
    if (Get-ListeningPid 3001) { return }
    $cmd = "cd /d `"$ProjectRoot`" && npm run server:baileys >> `"$BaileysLogPath`" 2>&1"
    Start-Process -FilePath 'cmd.exe' -ArgumentList "/c $cmd" -WorkingDirectory $ProjectRoot -WindowStyle Hidden | Out-Null
  } elseif ($Kind -eq 'nextjs') {
    if (Get-ListeningPid 3000) { return }
    $cmd = "cd /d `"$ProjectRoot`" && npm run start >> `"$NextJsLogPath`" 2>&1"
    Start-Process -FilePath 'cmd.exe' -ArgumentList "/c $cmd" -WorkingDirectory $ProjectRoot -WindowStyle Hidden | Out-Null
  }
}

function Stop-ServerByPort([int]$Port) {
  $procId = Get-ListeningPid $Port
  if ($procId) {
    try {
      # Kill process tree so child node processes also terminate
      Start-Process -FilePath 'taskkill.exe' -ArgumentList "/PID $procId /T /F" -WindowStyle Hidden -Wait | Out-Null
    } catch {
      Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
    }
  }
}

function Read-LogTail([string]$FilePath, [int]$LineCount = 45) {
  if (-not (Test-Path $FilePath)) {
    return "(Belum ada log tersimpan di $FilePath. Jika server dijalankan via terminal terpisah, log tampil di terminal tersebut.)"
  }
  try {
    $lines = Get-Content -Path $FilePath -Tail $LineCount -ErrorAction SilentlyContinue
    if (-not $lines) { return '(Log masih kosong)' }
    return ($lines -join "`r`n")
  } catch {
    return "(Gagal membaca log: $($_.Exception.Message))"
  }
}

# ============================================================================
# BUILD WINFORMS DESKTOP GUI
# ============================================================================
$ColorNavy = [System.Drawing.Color]::FromArgb(15, 76, 129)
$ColorGreen = [System.Drawing.Color]::FromArgb(46, 125, 50)
$ColorGold = [System.Drawing.Color]::FromArgb(244, 180, 0)
$ColorRed = [System.Drawing.Color]::FromArgb(229, 57, 53)
$ColorBg = [System.Drawing.Color]::FromArgb(244, 247, 251)
$ColorCard = [System.Drawing.Color]::White
$ColorBorder = [System.Drawing.Color]::FromArgb(220, 228, 238)
$ColorText = [System.Drawing.Color]::FromArgb(24, 34, 48)
$ColorMuted = [System.Drawing.Color]::FromArgb(100, 116, 139)

$Form = New-Object System.Windows.Forms.Form
$Form.Text = 'GPS-CC Server Monitor — Dinas PUPR Kab. Garut'
$Form.Size = New-Object System.Drawing.Size(780, 610)
$Form.MinimumSize = New-Object System.Drawing.Size(720, 560)
$Form.StartPosition = 'CenterScreen'
$Form.BackColor = $ColorBg
$Form.Font = New-Object System.Drawing.Font('Segoe UI', 9)

if (Test-Path $FaviconPath) {
  try { $Form.Icon = New-Object System.Drawing.Icon($FaviconPath) } catch {}
}

# Header Panel
$HeaderPanel = New-Object System.Windows.Forms.Panel
$HeaderPanel.Dock = 'Top'
$HeaderPanel.Height = 76
$HeaderPanel.BackColor = $ColorNavy
$Form.Controls.Add($HeaderPanel)

$GoldAccent = New-Object System.Windows.Forms.Panel
$GoldAccent.Dock = 'Bottom'
$GoldAccent.Height = 4
$GoldAccent.BackColor = $ColorGold
$HeaderPanel.Controls.Add($GoldAccent)

$TitleLabel = New-Object System.Windows.Forms.Label
$TitleLabel.Text = 'GPS-CC SERVER MONITOR'
$TitleLabel.ForeColor = [System.Drawing.Color]::White
$TitleLabel.Font = New-Object System.Drawing.Font('Segoe UI', 13, [System.Drawing.FontStyle]::Bold)
$TitleLabel.Location = New-Object System.Drawing.Point(18, 12)
$TitleLabel.AutoSize = $true
$HeaderPanel.Controls.Add($TitleLabel)

$SubTitleLabel = New-Object System.Windows.Forms.Label
$SubTitleLabel.Text = 'Dinas Pekerjaan Umum dan Penataan Ruang (PUPR) Kabupaten Garut'
$SubTitleLabel.ForeColor = [System.Drawing.Color]::FromArgb(215, 228, 245)
$SubTitleLabel.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$SubTitleLabel.Location = New-Object System.Drawing.Point(19, 38)
$SubTitleLabel.AutoSize = $true
$HeaderPanel.Controls.Add($SubTitleLabel)

$OverallBadge = New-Object System.Windows.Forms.Label
$OverallBadge.Text = 'MEMERIKSA...'
$OverallBadge.ForeColor = [System.Drawing.Color]::White
$OverallBadge.BackColor = $ColorGold
$OverallBadge.Font = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Bold)
$OverallBadge.TextAlign = 'MiddleCenter'
$OverallBadge.Size = New-Object System.Drawing.Size(210, 30)
$OverallBadge.Location = New-Object System.Drawing.Point(535, 20)
$OverallBadge.Anchor = 'Top,Right'
$HeaderPanel.Controls.Add($OverallBadge)

# Main Content Container
$BodyPanel = New-Object System.Windows.Forms.Panel
$BodyPanel.Dock = 'Fill'
$BodyPanel.Padding = New-Object System.Windows.Forms.Padding(16)
$Form.Controls.Add($BodyPanel)
$BodyPanel.BringToFront()

function New-ServerCard([int]$X, [int]$Y, [string]$CardTitle, [string]$Subtitle) {
  $card = New-Object System.Windows.Forms.Panel
  $card.Location = New-Object System.Drawing.Point($X, $Y)
  $card.Size = New-Object System.Drawing.Size(356, 178)
  $card.BackColor = $ColorCard
  $card.BorderStyle = 'FixedSingle'

  $lblTitle = New-Object System.Windows.Forms.Label
  $lblTitle.Text = $CardTitle
  $lblTitle.Font = New-Object System.Drawing.Font('Segoe UI', 10.5, [System.Drawing.FontStyle]::Bold)
  $lblTitle.ForeColor = $ColorText
  $lblTitle.Location = New-Object System.Drawing.Point(14, 12)
  $lblTitle.AutoSize = $true
  $card.Controls.Add($lblTitle)

  $lblSub = New-Object System.Windows.Forms.Label
  $lblSub.Text = $Subtitle
  $lblSub.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
  $lblSub.ForeColor = $ColorMuted
  $lblSub.Location = New-Object System.Drawing.Point(14, 33)
  $lblSub.AutoSize = $true
  $card.Controls.Add($lblSub)

  $lblStatus = New-Object System.Windows.Forms.Label
  $lblStatus.Text = '● MEMERIKSA...'
  $lblStatus.Font = New-Object System.Drawing.Font('Segoe UI', 9.5, [System.Drawing.FontStyle]::Bold)
  $lblStatus.ForeColor = $ColorMuted
  $lblStatus.Location = New-Object System.Drawing.Point(14, 58)
  $lblStatus.Size = New-Object System.Drawing.Size(325, 22)
  $card.Controls.Add($lblStatus)

  $lblDetail = New-Object System.Windows.Forms.Label
  $lblDetail.Text = 'Port: - | PID: -'
  $lblDetail.Font = New-Object System.Drawing.Font('Consolas', 8.5)
  $lblDetail.ForeColor = $ColorText
  $lblDetail.Location = New-Object System.Drawing.Point(14, 84)
  $lblDetail.Size = New-Object System.Drawing.Size(328, 42)
  $card.Controls.Add($lblDetail)

  $btnStart = New-Object System.Windows.Forms.Button
  $btnStart.Text = 'Start / Restart'
  $btnStart.Location = New-Object System.Drawing.Point(14, 134)
  $btnStart.Size = New-Object System.Drawing.Size(112, 30)
  $btnStart.BackColor = $ColorNavy
  $btnStart.ForeColor = [System.Drawing.Color]::White
  $btnStart.FlatStyle = 'Flat'
  $btnStart.Cursor = [System.Windows.Forms.Cursors]::Hand
  $card.Controls.Add($btnStart)

  $btnStop = New-Object System.Windows.Forms.Button
  $btnStop.Text = 'Stop'
  $btnStop.Location = New-Object System.Drawing.Point(132, 134)
  $btnStop.Size = New-Object System.Drawing.Size(72, 30)
  $btnStop.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)
  $btnStop.ForeColor = $ColorRed
  $btnStop.FlatStyle = 'Flat'
  $btnStop.Cursor = [System.Windows.Forms.Cursors]::Hand
  $card.Controls.Add($btnStop)

  $btnOpen = New-Object System.Windows.Forms.Button
  $btnOpen.Text = 'Buka URL'
  $btnOpen.Location = New-Object System.Drawing.Point(210, 134)
  $btnOpen.Size = New-Object System.Drawing.Size(130, 30)
  $btnOpen.BackColor = [System.Drawing.Color]::FromArgb(236, 253, 245)
  $btnOpen.ForeColor = $ColorGreen
  $btnOpen.FlatStyle = 'Flat'
  $btnOpen.Cursor = [System.Windows.Forms.Cursors]::Hand
  $card.Controls.Add($btnOpen)

  return @{
    Panel = $card
    Status = $lblStatus
    Detail = $lblDetail
    BtnStart = $btnStart
    BtnStop = $btnStop
    BtnOpen = $btnOpen
  }
}

$BaileysCard = New-ServerCard 16 14 '1. Baileys WhatsApp Server' 'Backend Bot PURI & Gateway WA (Port 3001)'
$BaileysCard.BtnOpen.Text = 'Buka WA Center'
$BodyPanel.Controls.Add($BaileysCard.Panel)

$NextCard = New-ServerCard 386 14 '2. Next.js Web Command Center' 'Portal Dashboard GPS-CC (Port 3000)'
$NextCard.BtnOpen.Text = 'Buka Dashboard'
$BodyPanel.Controls.Add($NextCard.Panel)

# Action Toolbar
$ActionBar = New-Object System.Windows.Forms.Panel
$ActionBar.Location = New-Object System.Drawing.Point(16, 204)
$ActionBar.Size = New-Object System.Drawing.Size(726, 42)
$BodyPanel.Controls.Add($ActionBar)

$BtnStartAll = New-Object System.Windows.Forms.Button
$BtnStartAll.Text = 'Jalankan Kedua Server'
$BtnStartAll.Location = New-Object System.Drawing.Point(0, 4)
$BtnStartAll.Size = New-Object System.Drawing.Size(172, 32)
$BtnStartAll.BackColor = $ColorGreen
$BtnStartAll.ForeColor = [System.Drawing.Color]::White
$BtnStartAll.Font = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Bold)
$BtnStartAll.FlatStyle = 'Flat'
$BtnStartAll.Cursor = [System.Windows.Forms.Cursors]::Hand
$ActionBar.Controls.Add($BtnStartAll)

$BtnRefreshNow = New-Object System.Windows.Forms.Button
$BtnRefreshNow.Text = 'Segarkan Status'
$BtnRefreshNow.Location = New-Object System.Drawing.Point(180, 4)
$BtnRefreshNow.Size = New-Object System.Drawing.Size(128, 32)
$BtnRefreshNow.BackColor = $ColorCard
$BtnRefreshNow.ForeColor = $ColorNavy
$BtnRefreshNow.FlatStyle = 'Flat'
$BtnRefreshNow.Cursor = [System.Windows.Forms.Cursors]::Hand
$ActionBar.Controls.Add($BtnRefreshNow)

$BtnOpenMonitoring = New-Object System.Windows.Forms.Button
$BtnOpenMonitoring.Text = 'Buka Web Monitoring'
$BtnOpenMonitoring.Location = New-Object System.Drawing.Point(316, 4)
$BtnOpenMonitoring.Size = New-Object System.Drawing.Size(150, 32)
$BtnOpenMonitoring.BackColor = $ColorCard
$BtnOpenMonitoring.ForeColor = $ColorText
$BtnOpenMonitoring.FlatStyle = 'Flat'
$BtnOpenMonitoring.Cursor = [System.Windows.Forms.Cursors]::Hand
$ActionBar.Controls.Add($BtnOpenMonitoring)

$LastCheckedLabel = New-Object System.Windows.Forms.Label
$LastCheckedLabel.Text = 'Update: -'
$LastCheckedLabel.ForeColor = $ColorMuted
$LastCheckedLabel.TextAlign = 'MiddleRight'
$LastCheckedLabel.Location = New-Object System.Drawing.Point(480, 8)
$LastCheckedLabel.Size = New-Object System.Drawing.Size(244, 24)
$ActionBar.Controls.Add($LastCheckedLabel)

# Log Tabs
$LogTabs = New-Object System.Windows.Forms.TabControl
$LogTabs.Location = New-Object System.Drawing.Point(16, 254)
$LogTabs.Size = New-Object System.Drawing.Size(726, 224)
$LogTabs.Anchor = 'Top,Bottom,Left,Right'
$BodyPanel.Controls.Add($LogTabs)

$TabBaileys = New-Object System.Windows.Forms.TabPage('Log Baileys WhatsApp (:3001)')
$TxtBaileysLog = New-Object System.Windows.Forms.TextBox
$TxtBaileysLog.Multiline = $true
$TxtBaileysLog.ReadOnly = $true
$TxtBaileysLog.ScrollBars = 'Vertical'
$TxtBaileysLog.Dock = 'Fill'
$TxtBaileysLog.BackColor = [System.Drawing.Color]::FromArgb(17, 24, 39)
$TxtBaileysLog.ForeColor = [System.Drawing.Color]::FromArgb(209, 250, 229)
$TxtBaileysLog.Font = New-Object System.Drawing.Font('Consolas', 8.5)
$TabBaileys.Controls.Add($TxtBaileysLog)
$LogTabs.TabPages.Add($TabBaileys)

$TabNext = New-Object System.Windows.Forms.TabPage('Log Next.js Web (:3000)')
$TxtNextLog = New-Object System.Windows.Forms.TextBox
$TxtNextLog.Multiline = $true
$TxtNextLog.ReadOnly = $true
$TxtNextLog.ScrollBars = 'Vertical'
$TxtNextLog.Dock = 'Fill'
$TxtNextLog.BackColor = [System.Drawing.Color]::FromArgb(17, 24, 39)
$TxtNextLog.ForeColor = [System.Drawing.Color]::FromArgb(224, 242, 254)
$TxtNextLog.Font = New-Object System.Drawing.Font('Consolas', 8.5)
$TabNext.Controls.Add($TxtNextLog)
$LogTabs.TabPages.Add($TabNext)

# System Tray Icon
$TrayIcon = New-Object System.Windows.Forms.NotifyIcon
if (Test-Path $FaviconPath) {
  try { $TrayIcon.Icon = New-Object System.Drawing.Icon($FaviconPath) } catch { $TrayIcon.Icon = [System.Drawing.SystemIcons]::Application }
} else {
  $TrayIcon.Icon = [System.Drawing.SystemIcons]::Application
}
$TrayIcon.Text = 'GPS-CC Server Monitor'
$TrayIcon.Visible = $true

$TrayMenu = New-Object System.Windows.Forms.ContextMenuStrip
$MiShow = $TrayMenu.Items.Add('Tampilkan Monitor GUI')
$MiOpenWeb = $TrayMenu.Items.Add('Buka Dashboard Web (localhost:3000)')
$MiStartBoth = $TrayMenu.Items.Add('Jalankan Kedua Server')
$TrayMenu.Items.Add('-') | Out-Null
$MiExit = $TrayMenu.Items.Add('Tutup Monitor')
$TrayIcon.ContextMenuStrip = $TrayMenu

$script:AllowExit = $false

$ShowFormAction = {
  $Form.Show()
  $Form.WindowState = 'Normal'
  $Form.Activate()
}

$MiShow.Add_Click($ShowFormAction)
$TrayIcon.Add_DoubleClick($ShowFormAction)
$MiOpenWeb.Add_Click({ Start-Process 'http://localhost:3000' })
$MiStartBoth.Add_Click({
  Start-ServerProcess 'baileys'
  Start-ServerProcess 'nextjs'
})
$MiExit.Add_Click({
  $script:AllowExit = $true
  $TrayIcon.Visible = $false
  $Form.Close()
})

$Form.Add_FormClosing({
  if (-not $script:AllowExit) {
    $_.Cancel = $true
    $Form.Hide()
    $TrayIcon.ShowBalloonTip(2500, 'GPS-CC Server Monitor', 'Monitor tetap aktif di System Tray.', [System.Windows.Forms.ToolTipIcon]::Info)
  }
})

function Update-MonitorStatus {
  $apiKey = Get-BaileysApiKey
  $bPid = Get-ListeningPid 3001
  $nPid = Get-ListeningPid 3000

  $bHealth = Test-HttpHealth 'http://127.0.0.1:3001/health'
  $bSocket = Test-HttpHealth 'http://127.0.0.1:3001/api/status' @{ 'x-baileys-api-key' = $apiKey }
  $nHealth = Test-HttpHealth 'http://127.0.0.1:3000/login'

  $waStateText = 'Belum dicek'
  if ($bSocket.Ok -and $bSocket.Body) {
    try {
      $parsed = $bSocket.Body | ConvertFrom-Json
      $waStateText = "WA: $($parsed.status)"
      if ($parsed.userInfo -and $parsed.userInfo.phone) {
        $waStateText = "$waStateText (+$($parsed.userInfo.phone))"
      }
    } catch {}
  }

  $bRunning = ($null -ne $bPid) -or $bHealth.Ok
  $nRunning = ($null -ne $nPid) -or $nHealth.Ok

  if ($bRunning) {
    $BaileysCard.Status.Text = '● AKTIF BERJALAN'
    $BaileysCard.Status.ForeColor = $ColorGreen
    $BaileysCard.Detail.Text = "Port 3001 | PID: $(if($bPid){$bPid}else{'-'}) | Ping: $($bHealth.LatencyMs)ms`r`n$waStateText"
    $BaileysCard.BtnStart.Text = 'Restart'
  } else {
    $BaileysCard.Status.Text = '● OFFLINE / MATI'
    $BaileysCard.Status.ForeColor = $ColorRed
    $BaileysCard.Detail.Text = "Port 3001 tidak merespons.`r`nKlik Start untuk menyalakan Baileys Server."
    $BaileysCard.BtnStart.Text = 'Start Server'
  }

  if ($nRunning) {
    $NextCard.Status.Text = '● AKTIF BERJALAN'
    $NextCard.Status.ForeColor = $ColorGreen
    $NextCard.Detail.Text = "Port 3000 | PID: $(if($nPid){$nPid}else{'-'}) | HTTP $($nHealth.StatusCode) ($($nHealth.LatencyMs)ms)`r`nURL: http://localhost:3000"
    $NextCard.BtnStart.Text = 'Restart'
  } else {
    $NextCard.Status.Text = '● OFFLINE / MATI'
    $NextCard.Status.ForeColor = $ColorRed
    $NextCard.Detail.Text = "Port 3000 tidak merespons.`r`nKlik Start untuk menyalakan Next.js Web."
    $NextCard.BtnStart.Text = 'Start Server'
  }

  if ($bRunning -and $nRunning) {
    $OverallBadge.Text = 'KEDUA SERVER AKTIF (2/2)'
    $OverallBadge.BackColor = $ColorGreen
    $TrayIcon.Text = 'GPS-CC Monitor: Kedua Server Aktif (2/2)'
  } elseif ($bRunning -or $nRunning) {
    $OverallBadge.Text = 'SEBAGIAN AKTIF (1/2)'
    $OverallBadge.BackColor = $ColorGold
    $TrayIcon.Text = 'GPS-CC Monitor: Sebagian Server Aktif (1/2)'
  } else {
    $OverallBadge.Text = 'KEDUA SERVER OFFLINE (0/2)'
    $OverallBadge.BackColor = $ColorRed
    $TrayIcon.Text = 'GPS-CC Monitor: Kedua Server Offline (0/2)'
  }

  $TxtBaileysLog.Text = Read-LogTail $BaileysLogPath
  $TxtNextLog.Text = Read-LogTail $NextJsLogPath
  $LastCheckedLabel.Text = "Terakhir diperbarui: $(Get-Date -Format 'HH:mm:ss') WIB"
}

# Wire Button Actions
$BaileysCard.BtnStart.Add_Click({
  if (Get-ListeningPid 3001) { Stop-ServerByPort 3001; Start-Sleep -Milliseconds 600 }
  Start-ServerProcess 'baileys'
  Update-MonitorStatus
})
$BaileysCard.BtnStop.Add_Click({
  Stop-ServerByPort 3001
  Update-MonitorStatus
})
$BaileysCard.BtnOpen.Add_Click({ Start-Process 'http://localhost:3000/whatsapp' })

$NextCard.BtnStart.Add_Click({
  if (Get-ListeningPid 3000) { Stop-ServerByPort 3000; Start-Sleep -Milliseconds 600 }
  Start-ServerProcess 'nextjs'
  Update-MonitorStatus
})
$NextCard.BtnStop.Add_Click({
  Stop-ServerByPort 3000
  Update-MonitorStatus
})
$NextCard.BtnOpen.Add_Click({ Start-Process 'http://localhost:3000' })

$BtnStartAll.Add_Click({
  Start-ServerProcess 'baileys'
  Start-ServerProcess 'nextjs'
  Update-MonitorStatus
})
$BtnRefreshNow.Add_Click({ Update-MonitorStatus })
$BtnOpenMonitoring.Add_Click({ Start-Process 'http://localhost:3000/monitoring' })

# Auto-refresh timer every 3 seconds
$Timer = New-Object System.Windows.Forms.Timer
$Timer.Interval = 3000
$Timer.Add_Tick({ Update-MonitorStatus })
$Timer.Start()

$Form.Add_Shown({
  if ($AutoStartServers) {
    Start-ServerProcess 'baileys'
    Start-ServerProcess 'nextjs'
  }
  Update-MonitorStatus
})

[System.Windows.Forms.Application]::Run($Form)

$Timer.Stop()
$TrayIcon.Dispose()
if ($mutex) {
  try { $mutex.ReleaseMutex() } catch {}
  $mutex.Dispose()
}
