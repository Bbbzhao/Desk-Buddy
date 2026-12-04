' Desk Buddy launcher (no console window).
' Double click: starts the local service if it is not running yet, then opens the
' app window. Closing the window does NOT stop the service.
Option Explicit
Dim fso, sh, base, dataDir, logFile, edge, exeArgs

Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

base = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = base

dataDir = base & "\data"
If Not fso.FolderExists(dataDir) Then fso.CreateFolder(dataDir)

logFile = dataDir & "\server.log"

' If the port is already in use the new node process exits immediately, so a
' second double click can never start a second service.
sh.Run "cmd /c node server.mjs >> """ & logFile & """ 2>&1", 0, False

WScript.Sleep 1700

edge = ""
If fso.FileExists(sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Microsoft\Edge\Application\msedge.exe") Then
  edge = sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Microsoft\Edge\Application\msedge.exe"
ElseIf fso.FileExists(sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\Microsoft\Edge\Application\msedge.exe") Then
  edge = sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\Microsoft\Edge\Application\msedge.exe"
End If

If edge = "" Then
  MsgBox "Edge not found. Open http://127.0.0.1:4123 manually.", 48, "Desk Buddy"
  WScript.Quit
End If

sh.Run """" & edge & """ --app=http://127.0.0.1:4123 --window-size=580,900 --window-position=90,40 --disable-sync --no-first-run --no-default-browser-check --user-data-dir=""" & sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\DeskBuddy\edge""", 1, False
