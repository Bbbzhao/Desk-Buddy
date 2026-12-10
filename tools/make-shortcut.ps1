# Creates the desktop shortcut for Desk Buddy.
#
# Why powershell.exe and not our own DeskBuddy.exe: Windows SmartScreen blocks
# unsigned executables that nobody has downloaded before ("Windows 已保护你的电脑"),
# and a desktop icon that shows a security warning is not an icon, it is a trap.
# powershell.exe is a signed Windows component, so nothing gets blocked, and the
# shortcut's own IconLocation supplies our icon.
#
# Keep this file ASCII only: PowerShell 5.1 reads BOM-less scripts in the console
# codepage and Chinese characters would break parsing.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$desktop = [Environment]::GetFolderPath('Desktop')
$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$icon = Join-Path $root 'assets\icon-app.ico'
$launch = Join-Path $root 'scripts\launch.ps1'

if (-not (Test-Path $ps)) { throw "powershell.exe not found at $ps" }
if (-not (Test-Path $icon)) { throw "icon not found at $icon" }
if (-not (Test-Path $launch)) { throw "launcher not found at $launch" }

# The shortcut icon must live outside the project folder. Everything under it
# inherits a "Low Mandatory Level" label (the folder was created by a sandboxed
# process), and the shell refuses to load an icon from there: the shortcut ends
# up as the white-page placeholder no matter how the .lnk is written.
$iconDir = Join-Path $env:LOCALAPPDATA 'DeskBuddy'
New-Item -ItemType Directory -Force -Path $iconDir | Out-Null
$iconOut = Join-Path $iconDir 'icon-app.ico'
Copy-Item $icon $iconOut -Force
$icon = $iconOut

# The .lnk gets an ASCII name first and is renamed by node afterwards, because
# WScript.Shell writes the file in the console codepage, not in UTF-8.
$tmpLnk = Join-Path $desktop 'DeskBuddy.lnk'
if (Test-Path $tmpLnk) { Remove-Item $tmpLnk -Force }

$sh = New-Object -ComObject WScript.Shell
$lnk = $sh.CreateShortcut($tmpLnk)
$lnk.TargetPath = $ps
$lnk.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $launch + '"'
$lnk.WorkingDirectory = $root
# Pass the path only. Writing "$icon,0" here makes Windows store the icon path
# with the index glued on, so the shell looks for a file literally called
# "icon-app.ico,0", fails, and draws the white-page placeholder. The icon index
# lives in the shortcut header, not in this string.
$lnk.IconLocation = $icon
$lnk.WindowStyle = 7          # 7 = minimized: the console never flashes
$lnk.Description = 'Desk Buddy - stretch band breaks at your desk'
$lnk.Save()

"created $tmpLnk"
"  target $ps"
"  args   $($lnk.Arguments)"
"  icon   $($lnk.IconLocation)"