"""Build DeskBuddy.exe -- a tiny windowless launcher with our icon embedded.

The desktop shortcut's IconLocation is silently ignored on this machine (the
shell keeps drawing the generic shortcut page), so the icon has to live inside
the target itself.  The .NET Framework compiler that ships with Windows does
that for us via /win32icon; no extra tooling needed.

    python tools/make-launcher.py     ->  DeskBuddy.exe
"""

import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICO = os.path.join(ROOT, "assets", "icon-app.ico")
SRC = os.path.join(ROOT, "tools", "DeskBuddyLauncher.cs")
EXE = os.path.join(ROOT, "DeskBuddy.exe")
CSC = r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"


def main():
    if not os.path.exists(CSC):
        sys.exit("csc not found: " + CSC)
    if not os.path.exists(ICO):
        sys.exit("icon not found: " + ICO)

    # csc reads non-BOM sources in the console codepage; keep the vbs name intact.
    src = open(SRC, "rb").read()
    if not src.startswith(b"\xef\xbb\xbf"):
        open(SRC, "wb").write(b"\xef\xbb\xbf" + src)

    if os.path.exists(EXE):
        os.remove(EXE)
    cmd = [
        CSC, "/nologo", "/target:winexe", "/platform:anycpu", "/optimize+",
        "/codepage:65001",
        "/win32icon:" + ICO,
        "/out:" + EXE,
        "/r:System.Management.dll",
        SRC,
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0 or not os.path.exists(EXE):
        print(proc.stdout)
        print(proc.stderr)
        sys.exit("csc failed (%d)" % proc.returncode)
    print("exe   %s  %d bytes" % (EXE, os.path.getsize(EXE)))


if __name__ == "__main__":
    main()