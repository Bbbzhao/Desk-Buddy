param(
  [Parameter(Mandatory = $true)][string]$Payload
)
# Desk Buddy reminder card.
# Deliberately a plain WinForms top-most window: no package identity is needed,
# so it works on a work PC where Windows native toasts are locked down.
# The window must NOT steal focus (you may be typing), hence WS_EX_NOACTIVATE.
$ErrorActionPreference = 'Stop'
$logFile = Join-Path $env:TEMP 'deskbuddy-card.log'
function Write-Log($m) {
  try { "$(Get-Date -Format 'HH:mm:ss') $m" | Out-File -LiteralPath $logFile -Append -Encoding utf8 } catch { }
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# WinForms 默认是 DPI 不感知的，缩放屏上会被系统拉伸成糊字；先声明感知再建窗口。
$dpi = @'
using System;
using System.Runtime.InteropServices;
public class DpiHelper {
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
'@
try { Add-Type -TypeDefinition $dpi } catch { }
try { [DpiHelper]::SetProcessDPIAware() | Out-Null } catch { }

$cs = @'
using System;
using System.Windows.Forms;
public class NoActivateForm : Form {
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams {
        get {
            CreateParams cp = base.CreateParams;
            cp.ExStyle |= 0x00000008; // WS_EX_TOPMOST
            cp.ExStyle |= 0x08000000; // WS_EX_NOACTIVATE
            return cp;
        }
    }
}
'@
try { Add-Type -TypeDefinition $cs -ReferencedAssemblies 'System.Windows.Forms','System.Drawing' } catch { }

try {
  $p = Get-Content -LiteralPath $Payload -Raw -Encoding UTF8 | ConvertFrom-Json

  $W = 404; $H = 190
  $form = New-Object NoActivateForm
  $form.FormBorderStyle = 'None'
  $form.StartPosition = 'Manual'
  $form.ClientSize = New-Object System.Drawing.Size($W, $H)
  $form.BackColor = [System.Drawing.Color]::White
  $form.TopMost = $true
  $form.ShowInTaskbar = $false

  $wa = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
  $form.Location = New-Object System.Drawing.Point(($wa.Right - $W - 20), ($wa.Bottom - $H - 20))

  # Rounded window shape + a hairline border so the white card is visible on a white desktop.
  $form.add_Paint({
    $g = $form.CreateGraphics()
    $g.SmoothingMode = 'AntiAlias'
    $rect = New-Object System.Drawing.Rectangle(1, 1, ($W - 3), ($H - 3))
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = 36
    $path.AddArc($rect.X, $rect.Y, $d, $d, 180, 90)
    $path.AddArc(($rect.Right - $d), $rect.Y, $d, $d, 270, 90)
    $path.AddArc(($rect.Right - $d), ($rect.Bottom - $d), $d, $d, 0, 90)
    $path.AddArc($rect.X, ($rect.Bottom - $d), $d, $d, 90, 90)
    $path.CloseFigure()
    $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(226, 226, 226)), 2
    $g.DrawPath($pen, $path)
    $g.Dispose(); $pen.Dispose(); $path.Dispose()
  })
  $clip = New-Object System.Drawing.Drawing2D.GraphicsPath
  $clip.AddArc(0, 0, 32, 32, 180, 90)
  $clip.AddArc(($W - 32), 0, 32, 32, 270, 90)
  $clip.AddArc(($W - 32), ($H - 32), 32, 32, 0, 90)
  $clip.AddArc(0, ($H - 32), 32, 32, 90, 90)
  $clip.CloseFigure()
  $form.Region = New-Object System.Drawing.Region($clip)

  # Green spine
  $bar = New-Object System.Windows.Forms.Panel
  $bar.Location = New-Object System.Drawing.Point(0, 0)
  $bar.Size = New-Object System.Drawing.Size(8, $H)
  $bar.BackColor = [System.Drawing.Color]::FromArgb(88, 204, 2)
  $form.Controls.Add($bar)

  $icon = New-Object System.Windows.Forms.Label
  $icon.Text = $p.icon
  $icon.Font = New-Object System.Drawing.Font('Segoe UI Emoji', 19)
  $icon.Location = New-Object System.Drawing.Point(20, 14)
  $icon.Size = New-Object System.Drawing.Size(44, 44)
  $icon.TextAlign = 'MiddleCenter'
  $form.Controls.Add($icon)

  $kicker = New-Object System.Windows.Forms.Label
  $kicker.Text = $p.kicker
  $kicker.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 8.5)
  $kicker.ForeColor = [System.Drawing.Color]::FromArgb(160, 160, 160)
  $kicker.Location = New-Object System.Drawing.Point(62, 14)
  $kicker.AutoSize = $true
  $form.Controls.Add($kicker)

  $title = New-Object System.Windows.Forms.Label
  $title.Text = $p.title
  $title.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 13, [System.Drawing.FontStyle]::Bold)
  $title.ForeColor = [System.Drawing.Color]::FromArgb(51, 51, 51)
  $title.Location = New-Object System.Drawing.Point(60, 32)
  $title.Size = New-Object System.Drawing.Size(320, 30)
  $form.Controls.Add($title)

  $body = New-Object System.Windows.Forms.Label
  $body.Text = $p.body
  $body.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 9)
  $body.ForeColor = [System.Drawing.Color]::FromArgb(120, 120, 120)
  $body.Location = New-Object System.Drawing.Point(62, 62)
  $body.Size = New-Object System.Drawing.Size(318, 46)
  $form.Controls.Add($body)

  $script:clicked = $null
  function Invoke-Click($url, $kind) {
    $script:clicked = $kind
    if ($url) {
      try { Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5 | Out-Null }
      catch { Write-Log "http $url -> $($_.Exception.Message)" }
    }
    $form.Close()
  }

  if ($p.primary) {
    $b1 = New-Object System.Windows.Forms.Button
    $b1.Text = $p.primary.label
    $b1.Location = New-Object System.Drawing.Point(62, 122)
    $b1.Size = New-Object System.Drawing.Size(160, 46)
    $b1.FlatStyle = 'Flat'
    $b1.FlatAppearance.BorderSize = 0
    $b1.BackColor = [System.Drawing.Color]::FromArgb(88, 204, 2)
    $b1.ForeColor = [System.Drawing.Color]::White
    $b1.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 10, [System.Drawing.FontStyle]::Bold)
    $b1.Cursor = 'Hand'
    $u1 = $p.primary.url
    $b1.Add_Click({ Invoke-Click $u1 'primary' }.GetNewClosure())
    $form.Controls.Add($b1)
  }

  if ($p.secondary) {
    $b2 = New-Object System.Windows.Forms.Button
    $b2.Text = $p.secondary.label
    $b2.Location = New-Object System.Drawing.Point(230, 122)
    $b2.Size = New-Object System.Drawing.Size(150, 46)
    $b2.FlatStyle = 'Flat'
    $b2.FlatAppearance.BorderSize = 0
    $b2.BackColor = [System.Drawing.Color]::FromArgb(243, 243, 243)
    $b2.ForeColor = [System.Drawing.Color]::FromArgb(110, 110, 110)
    $b2.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 10)
    $b2.Cursor = 'Hand'
    $u2 = $p.secondary.url
    $b2.Add_Click({ Invoke-Click $u2 'secondary' }.GetNewClosure())
    $form.Controls.Add($b2)
  }

  $timeout = if ($p.timeout) { [int]$p.timeout } else { 120 }
  $form.Show()
  Write-Log "shown $($p.kicker) timeout=${timeout}s"

  # Message pump by hand: Application.Run() is not reliable here.
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  while (-not $form.IsDisposed -and $sw.Elapsed.TotalSeconds -lt $timeout) {
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 60
  }
  if (-not $form.IsDisposed) { $form.Close() }
  Write-Log "closed by=$($script:clicked)"
} catch {
  Write-Log "FATAL $($_.Exception.Message)"
  exit 1
}
