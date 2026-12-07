$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('Desktop')
$ws = New-Object -ComObject WScript.Shell
$lnks = Get-ChildItem -LiteralPath $desktop -Filter '*.lnk'
foreach ($f in $lnks) {
  $s = $ws.CreateShortcut($f.FullName)
  if ($s.TargetPath -like '*wscript.exe') {
    Write-Output ("file  = " + $f.Name)
    Write-Output ("target= " + $s.TargetPath)
    Write-Output ("args  = " + $s.Arguments)
    Write-Output ("wd    = " + $s.WorkingDirectory)
    Write-Output ("icon  = " + $s.IconLocation)
    $argPath = $s.Arguments.Trim('"')
    Write-Output ("vbs ok= " + (Test-Path -LiteralPath $argPath))
  }
}