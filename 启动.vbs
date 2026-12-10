' Desk Buddy: start the service and open the app window.
' Kept for old shortcuts and for typing it by hand; the desktop shortcut runs
' scripts\launch.ps1 through powershell.exe instead (see README).
'
' ASCII only: PowerShell and WScript both mis-read BOM-less UTF-8 here.

Option Explicit

Dim fso, sh, here, ps1, cmd

Set fso = CreateObject("Scripting.FileSystemObject")
here = fso.GetParentFolderName(WScript.ScriptFullName)
ps1 = here & "\scripts\launch.ps1"

If Not fso.FileExists(ps1) Then
  MsgBox "Missing: " & ps1, 16, "Desk Buddy"
  WScript.Quit 1
End If

cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & ps1 & """"

Set sh = CreateObject("WScript.Shell")
sh.Run cmd, 0, False