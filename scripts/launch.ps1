# Desk Buddy launcher.
#
# The desktop shortcut runs this through powershell.exe -WindowStyle Hidden.
# PowerShell is a signed Windows component, so unlike our own small .exe it is
# not stopped by SmartScreen ("Windows protected your PC").
#
# What it does, in order:
#   1. make sure the local service is listening on 127.0.0.1:4123
#   2. close browsers that still hold our app profile
#   3. open Edge in app mode and wait until a window with our title exists
#   4. if no window shows up, try the second profile, then a last resort
#
# Everything is appended to data\launcher.log, so a "double click does nothing"
# can be diagnosed instead of guessed.
#
# Keep this file ASCII only: PowerShell 5.1 reads BOM-less scripts in the console
# codepage, and Chinese characters then break the parser.

$ErrorActionPreference = 'Continue'
$dir  = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$log  = Join-Path $dir 'data\launcher.log'
$data = Join-Path $dir 'data'
$url  = 'http://127.0.0.1:4123'
$titleCjk = [string][char]0x4E45 + [char]0x5750 + [char]0x642D + [char]0x5B50   # app window title
$local = [Environment]::GetFolderPath('LocalApplicationData')
$profA = Join-Path $local 'DeskBuddy\edge'
$profB = Join-Path $local 'DeskBuddy\edge-b'

function Write-Log([string]$msg) {
    try {
        $line = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss') + ' ' + $msg
        [System.IO.File]::AppendAllText($log, $line + "`r`n", [System.Text.Encoding]::UTF8)
    } catch { }
}

function Test-Service {
    try {
        $c = New-Object System.Net.Sockets.TcpClient
        $ar = $c.BeginConnect('127.0.0.1', 4123, $null, $null)
        if (-not $ar.AsyncWaitHandle.WaitOne(400)) { $c.Close(); return $false }
        $c.EndConnect($ar)
        $c.Close()
        return $true
    } catch { return $false }
}

function Start-ServiceIfNeeded {
    if (Test-Service) { Write-Log 'service already listening'; return }
    try {
        $serverLog = Join-Path $data 'server.log'
        Start-Process -FilePath 'cmd.exe' -WorkingDirectory $dir -WindowStyle Hidden `
            -ArgumentList "/c node server.mjs >> `"$serverLog`" 2>&1"
        Write-Log 'service starting'
    } catch {
        Write-Log ('service start failed: ' + $_.Exception.Message)
    }
}

if (-not (Test-Path $data)) { New-Item -ItemType Directory -Path $data | Out-Null }

# ---- one launcher at a time -------------------------------------------------
$created = $false
$gate = New-Object System.Threading.Mutex($true, 'DeskBuddyLauncherGate', [ref]$created)
if (-not $created) { Write-Log 'another launcher is already running, nothing to do'; return }

Write-Log ('--- launch ' + (Get-Date).ToString('yyyy-MM-dd HH:mm:ss'))

# ---- how do we know a window is really there? -------------------------------
if (-not ('DeskBuddy.Win' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
namespace DeskBuddy {
    public static class Win {
        public delegate bool EnumProc(IntPtr h, IntPtr p);
        [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr p);
        [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
        [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
        [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
        public static IntPtr Find(string a, string b) {
            IntPtr found = IntPtr.Zero;
            EnumWindows(delegate(IntPtr h, IntPtr p) {
                if (!IsWindowVisible(h)) return true;
                StringBuilder sb = new StringBuilder(512);
                GetWindowTextW(h, sb, sb.Capacity);
                string t = sb.ToString();
                if (t.StartsWith(a) || t.Contains(b)) { found = h; return false; }
                return true;
            }, IntPtr.Zero);
            return found;
        }
        // A window started from a "minimized" shortcut is created iconic, so it
        // exists but sits at -32000,-32000 until something restores it.
        public static bool Show(IntPtr h) {
            if (h == IntPtr.Zero) return false;
            ShowWindow(h, 9);            // SW_RESTORE
            bool fg = SetForegroundWindow(h);
            ShowWindow(h, 5);            // SW_SHOW
            return fg;
        }
    }
}
'@
}

function Test-AppWindow {
    try { return ([DeskBuddy.Win]::Find($titleCjk, 'Desk Buddy') -ne [IntPtr]::Zero) } catch { return $false }
}

function Show-AppWindow {
    try {
        $h = [DeskBuddy.Win]::Find($titleCjk, 'Desk Buddy')
        if ($h -ne [IntPtr]::Zero) { [void][DeskBuddy.Win]::Show($h); return $true }
    } catch { }
    return $false
}

function Get-EdgePath {
    $candidates = @(
        (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $local 'Microsoft\Edge\Application\msedge.exe')
    )
    foreach ($c in $candidates) { if ($c -and (Test-Path $c)) { return $c } }
    return $null
}

function Stop-OurEdge {
    $n = 0
    try {
        Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" -ErrorAction SilentlyContinue |
            ForEach-Object {
                $cmd = $_.CommandLine
                if ($cmd -and ($cmd.Contains($profA + '"') -or $cmd.Contains($profB + '"'))) {
                    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
                    $n++
                }
            }
    } catch { }
    return $n
}

function Reset-Profile([string]$p) {
    for ($i = 0; $i -lt 3; $i++) {
        try {
            if (Test-Path $p) { Remove-Item $p -Recurse -Force -ErrorAction Stop }
            return
        } catch {
            if ($i -eq 2) { Write-Log ('cannot delete profile: ' + $_.Exception.Message) }
            Start-Sleep -Milliseconds 600
        }
    }
}

function Start-AppWindow([string]$edge, [string]$profile) {
    $args = '--app=' + $url +
            ' --window-size=580,900 --window-position=90,40' +
            ' --disable-sync --no-first-run --no-default-browser-check' +
            ' --hide-crash-restore-bubble' +
            ' --disable-features=msEdgeSyncPromo,msImplicitSignin' +
            ' --user-data-dir="' + $profile + '"'
    try {
        # -WindowStyle Normal matters: this script may itself be running hidden
        # (the shortcut starts powershell with -WindowStyle Hidden), and a child
        # would inherit that and come up minimized at -32000,-32000.
        Start-Process -FilePath $edge -ArgumentList $args -WindowStyle Normal
        Write-Log ('edge started for profile ' + (Split-Path -Leaf $profile))
    } catch {
        Write-Log ('edge start failed: ' + $_.Exception.Message)
        return -1
    }
    for ($i = 0; $i -lt 26; $i++) {
        Start-Sleep -Milliseconds 500
        if (Test-AppWindow) {
            [void](Show-AppWindow)
            Write-Log ('window after ' + (($i + 1) * 0.5) + 's')
            return 1
        }
    }
    Write-Log 'no app window with that profile'
    return 0
}

function Get-LastGood {
    $f = Join-Path $data 'edge-profile.txt'
    if (Test-Path $f) {
        $t = ([System.IO.File]::ReadAllText($f)).Trim()
        if ($t -eq $profA) { return $profA }
        if ($t -eq $profB) { return $profB }
    }
    return $profA
}

function Set-LastGood([string]$p) {
    try { [System.IO.File]::WriteAllText((Join-Path $data 'edge-profile.txt'), $p) } catch { }
}

# ---- the actual work --------------------------------------------------------
try {
    Start-ServiceIfNeeded
    Start-Sleep -Milliseconds 1200

    if (Test-AppWindow) {
        [void](Show-AppWindow)
        Write-Log 'app window was already open, brought it forward'
        return
    }

    $edge = Get-EdgePath
    if (-not $edge) {
        Write-Log 'edge not found, opening the default browser instead'
        Start-Process $url
        return
    }

    $killed = Stop-OurEdge
    if ($killed -gt 0) { Write-Log ('closed ' + $killed + ' leftover edge process(es)'); Start-Sleep -Milliseconds 1200 }

    $current = Get-LastGood
    for ($attempt = 1; $attempt -le 3; $attempt++) {
        if ($attempt -gt 1) { $current = if ($current -eq $profA) { $profB } else { $profA } }
        foreach ($f in @('SingletonLock', 'SingletonSocket', 'SingletonCookie')) {
            try { Remove-Item (Join-Path $current $f) -Force -ErrorAction SilentlyContinue } catch { }
        }
        $r = Start-AppWindow $edge $current
        if ($r -eq 1) { Set-LastGood $current; Write-Log 'app window is up'; return }
        if ($r -lt 0) { break }
        Stop-OurEdge | Out-Null
        Start-Sleep -Milliseconds 700
        Reset-Profile $current
    }

    Write-Log 'edge will not show a window, falling back to the default browser'
    Start-Process $url
} catch {
    Write-Log ('launcher error: ' + $_.Exception.Message)
} finally {
    if ($gate) { try { $gate.ReleaseMutex() } catch { } }
}