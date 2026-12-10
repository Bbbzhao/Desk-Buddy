# Prints what the desktop shortcut actually points at.
# Handy after rebuilding it, or when someone reports "double click does nothing".
#
# Keep this file ASCII only (PowerShell 5.1 reads BOM-less scripts as ANSI).

$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('Desktop')
$ws = New-Object -ComObject WScript.Shell

$found = 0
foreach ($f in Get-ChildItem -LiteralPath $desktop -Filter '*.lnk') {
    $s = $ws.CreateShortcut($f.FullName)
    if ($s.Arguments -like '*launch.ps1*' -or $s.TargetPath -like '*powershell*') {
        $found++
        "file      = " + $f.Name
        "target    = " + $s.TargetPath
        "arguments = " + $s.Arguments
        "icon      = " + $s.IconLocation
        "workdir   = " + $s.WorkingDirectory
        "window    = " + $s.WindowStyle
        "target ok = " + (Test-Path $s.TargetPath)
        $iconPath = $s.IconLocation -replace ',\d+$', ''
        "icon ok   = " + (Test-Path $iconPath)
        ""
    }
}

if ($found -eq 0) {
    "no Desk Buddy shortcut on the desktop: run  npm run shortcut"
}

$startup = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Startup\Desk Buddy.lnk'
if (Test-Path $startup) {
    $a = $ws.CreateShortcut($startup)
    "autostart = on"
    "  " + $a.TargetPath
    "  " + $a.Arguments
} else {
    "autostart = off"
}