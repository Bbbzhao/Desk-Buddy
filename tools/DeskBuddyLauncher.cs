// Desk Buddy launcher.
// Double clicking the desktop icon runs this exe, which starts the local service
// through the vbs (so no console window flashes) and then returns.
// The application icon is embedded by csc (/win32icon) -- the desktop shortcut
// cannot rely on IconLocation on this machine.
using System.Diagnostics;
using System.IO;
using System.Reflection;

internal static class Launcher
{
    [System.STAThread]
    private static void Main()
    {
        string dir = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
        string vbs = Path.Combine(dir, "启动.vbs");
        ProcessStartInfo psi = new ProcessStartInfo("wscript.exe", "\"" + vbs + "\"");
        psi.WorkingDirectory = dir;
        psi.UseShellExecute = true;
        psi.WindowStyle = ProcessWindowStyle.Hidden;
        Process.Start(psi);
    }
}