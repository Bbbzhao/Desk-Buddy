$ErrorActionPreference = 'Stop'
# 只写 ASCII：PowerShell 5.1 读无 BOM 的 .ps1 会按 GBK 解码，中文字面量会变乱码
$root = 'D:\code\Desk-Buddy'
$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop 'DeskBuddy.lnk'

$vbs = Get-ChildItem -LiteralPath $root -Filter '*.vbs' | Select-Object -First 1
if (-not $vbs) { Write-Output 'NO_VBS'; exit 1 }

$ws = New-Object -ComObject WScript.Shell
$s = $ws.CreateShortcut($lnk)
$s.TargetPath = "$env:WINDIR\System32\wscript.exe"
$s.Arguments = '"' + $vbs.FullName + '"'
$s.WorkingDirectory = $root
$s.IconLocation = (Join-Path $root 'assets\icon-app.ico') + ',0'
$s.WindowStyle = 1
$s.Save()

Write-Output ("LNK=" + $lnk)
Write-Output ("VBS=" + $vbs.Name)