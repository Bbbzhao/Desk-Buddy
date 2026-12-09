$ErrorActionPreference = 'Stop'
# ASCII only: PowerShell 5.1 decodes a BOM-less .ps1 as GBK, so any CJK literal
# here would come out as mojibake.  The Chinese file name is applied afterwards
# by node (see tools/finish-shortcut.mjs).
$root = 'D:\code\Desk-Buddy'
$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop 'DeskBuddy.lnk'

$exe = Join-Path $root 'DeskBuddy.exe'
$vbs = Get-ChildItem -LiteralPath $root -Filter '*.vbs' | Select-Object -First 1
if (-not (Test-Path -LiteralPath $exe) -and -not $vbs) { Write-Output 'NO_TARGET'; exit 1 }

$ws = New-Object -ComObject WScript.Shell
$s = $ws.CreateShortcut($lnk)
if (Test-Path -LiteralPath $exe) {
  # the exe carries the icon in its own resources, so no IconLocation is needed
  $s.TargetPath = $exe
  $s.Arguments = ''
} else {
  $s.TargetPath = "$env:WINDIR\System32\wscript.exe"
  $s.Arguments = '"' + $vbs.FullName + '"'
}
$s.WorkingDirectory = $root
$s.WindowStyle = 1
$s.Description = 'Desk Buddy'
$s.Save()

Write-Output ("LNK=" + $lnk)
Write-Output ("TARGET=" + $s.TargetPath)