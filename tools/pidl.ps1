# Prints the shell item ID list (pidl) for a path as hex.
#
# The shell needs a target IDList inside a .lnk to draw the target icon; without
# one, Windows 11 renders the blank-page placeholder. tools/make-lnk.mjs takes
# this hex through the IDLIST_HEX environment variable and splices it in.
#
# Usage: powershell -File tools/pidl.ps1 -Path "C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe"
# ASCII only: PowerShell 5.1 reads BOM-less scripts as ANSI.

param([Parameter(Mandatory = $true)][string]$Path)

$ErrorActionPreference = 'Stop'

if (-not ('PidlHelper' -as [type])) {
    Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class PidlHelper {
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    public static extern int SHParseDisplayName(string pszName, IntPtr pbc, out IntPtr ppidl, uint sfgaoIn, out uint psfgaoOut);
    [DllImport("shell32.dll")]
    public static extern uint ILGetSize(IntPtr pidl);
    [DllImport("ole32.dll")]
    public static extern void CoTaskMemFree(IntPtr p);
    public static byte[] Get(string path) {
        IntPtr pidl; uint attrs;
        int hr = SHParseDisplayName(path, IntPtr.Zero, out pidl, 0, out attrs);
        if (hr != 0 || pidl == IntPtr.Zero) throw new Exception("SHParseDisplayName failed: 0x" + hr.ToString("X8"));
        try {
            uint size = ILGetSize(pidl);
            byte[] buf = new byte[size];
            Marshal.Copy(pidl, buf, 0, (int)size);
            return buf;
        } finally {
            CoTaskMemFree(pidl);
        }
    }
}
"@
}

$bytes = [PidlHelper]::Get($Path)
$hex = ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
Write-Output $hex