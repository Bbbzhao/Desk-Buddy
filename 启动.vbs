' Desk Buddy - thin wrapper kept for people who double click this file.
' The real launcher is DeskBuddy.exe (tools\DeskBuddyLauncher.cs): it starts the
' local service and opens the app window in Edge app mode, and it logs what it
' does to data\launcher.log.
'
' This file only exists so the ".vbs" entry point from older notes still works.
Option Explicit

Dim fso, sh, here, exe
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

here = fso.GetParentFolderName(WScript.ScriptFullName)
exe = here & "\DeskBuddy.exe"

If fso.FileExists(exe) Then
  sh.Run """" & exe & """", 1, False
Else
  MsgBox "DeskBuddy.exe is missing next to this file.", 48, "Desk Buddy"
End If