$ErrorActionPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class Sh {
  [DllImport("shell32.dll", CharSet=CharSet.Unicode)]
  public static extern void SHChangeNotify(int eventId, int flags, IntPtr item1, IntPtr item2);
  [DllImport("shlwapi.dll", CharSet=CharSet.Unicode)]
  public static extern IntPtr SHCloneSettingsHandle(string psz);
}
'@

# SHCNE_UPDATEDIR (0x1000) | SHCNE_INTERRUPT (0x8000000)
$desk = [Environment]::GetFolderPath('Desktop')
[Sh]::SHChangeNotify(0x00001000, 0x0000, [Runtime.InteropServices.Marshal]::StringToHGlobalUni($desk), [IntPtr]::Zero)
Start-Sleep -Milliseconds 500
[Sh]::SHChangeNotify(0x08000000, 0x0000, [IntPtr]::Zero, [IntPtr]::Zero)
Start-Sleep -Milliseconds 1200
Write-Output 'done'