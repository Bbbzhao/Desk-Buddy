// Desk Buddy launcher.
//
// Double clicking the desktop icon runs this exe. It starts the local service
// (node server.mjs, no console) and then opens the app window in Edge's app
// mode, so the whole thing feels like one small program.
//
// Everything used to be in 启动.vbs, but VBScript fails in ways that are
// invisible: a runtime error shows a hidden modal dialog that blocks forever,
// WScript.Shell.Run silently starts nothing for a long quoted command line,
// and a profile left behind by a killed browser makes Edge exit in a second.
// So the logic lives here instead:
//   - success means "a window with the app title exists" (EnumWindows), not
//     "some msedge process exists"
//   - leftover browsers holding our profile are terminated first
//   - a profile that still fails is deleted and rebuilt
//   - every step is appended to data\launcher.log
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

internal static class Launcher
{
    private const string AppUrl = "http://127.0.0.1:4123";
    private const string TitlePrefix = "久坐搭子";
    private static string _dir;
    private static string _log;
    private static string _profA;
    private static string _profB;

    [STAThread]
    private static void Main()
    {
        _dir = Path.GetDirectoryName(System.Reflection.Assembly.GetExecutingAssembly().Location);
        Directory.CreateDirectory(Path.Combine(_dir, "data"));
        _log = Path.Combine(_dir, "data", "launcher.log");
        string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        _profA = Path.Combine(local, "DeskBuddy", "edge");
        _profB = Path.Combine(local, "DeskBuddy", "edge-b");

        Log("--- launch " + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"));

        // One launcher at a time: a second one started while the first is still
        // waiting for its window would fight over the same browser profile.
        bool firstOne = false;
        Mutex gate = new Mutex(true, "DeskBuddyLauncherGate", out firstOne);
        if (!firstOne)
        {
            Log("another launcher is already running, nothing to do");
            return;
        }
        GC.KeepAlive(gate);

        StartService();
        Thread.Sleep(1200);

        if (HaveWindow())
        {
            Log("app window already open, nothing to do");
            return;
        }

        string edge = FindEdge();
        if (edge == null)
        {
            Log("edge not found, opening the default browser instead");
            ShellOpen(AppUrl);
            return;
        }

        int killed = KillOrphans();
        if (killed > 0)
        {
            Log("closed " + killed + " leftover edge process(es)");
            Thread.Sleep(1200);
        }

        string current = ReadLastGood();
        for (int attempt = 1; attempt <= 3; attempt++)
        {
            if (attempt > 1) current = Other(current);
            ClearStaleLocks(current);
            Log("opening app window (attempt " + attempt + ", profile " + current + ")");
            int r = TryStart(edge, current);
            if (r == 1)
            {
                SaveLastGood(current);
                Log("app window is up");
                return;
            }
            if (r < 0)
            {
                Log("cannot start the browser from here at all");
                break;
            }
            Log("no app window with that profile, resetting it");
            KillOrphans();
            Thread.Sleep(700);
            ResetProfile(current);
        }

        Log("edge will not show a window, falling back to the default browser");
        ShellOpen(AppUrl);
    }

    // ---------------------------------------------------------------- steps

    private static void StartService()
    {
        if (ServiceUp())
        {
            Log("service already listening");
            return;
        }
        try
        {
            ProcessStartInfo psi = new ProcessStartInfo("cmd.exe",
                "/c node server.mjs >> \"" + Path.Combine(_dir, "data", "server.log") + "\" 2>&1");
            psi.WorkingDirectory = _dir;
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            Process.Start(psi);
            Log("service starting");
        }
        catch (Exception e)
        {
            Log("service start failed: " + e.Message);
        }
    }

    private static bool ServiceUp()
    {
        try
        {
            using (TcpClient c = new TcpClient())
            {
                IAsyncResult ar = c.BeginConnect("127.0.0.1", 4123, null, null);
                if (!ar.AsyncWaitHandle.WaitOne(400)) return false;
                c.EndConnect(ar);
                return true;
            }
        }
        catch { return false; }
    }

    // 1 = window up, 0 = browser started but no window, -1 = could not start it
    private static int TryStart(string edge, string profile)
    {
        string args = "--app=" + AppUrl +
                      " --window-size=580,900 --window-position=90,40" +
                      " --disable-sync --no-first-run --no-default-browser-check" +
                      " --hide-crash-restore-bubble" +
                      " --disable-features=msEdgeSyncPromo,msImplicitSignin" +
                      " --user-data-dir=\"" + profile + "\"";
        bool spawned = false;

        // 1) Shell start first -- that is literally what a double click does, so it
        //    is the path most likely to behave.  (CreateProcess straight from here
        //    leaves Edge with no window when this process runs under a restricted
        //    job; the shell route asks Explorer to do it for us.)
        try
        {
            Process p = Process.Start(new ProcessStartInfo(edge, args) { UseShellExecute = true });
            spawned = true;
            Log("shell start pid=" + (p == null ? -1 : p.Id));
        }
        catch (Exception e)
        {
            Log("shell start failed: " + e.Message);
        }

        // 2) WMI as the fallback: the browser gets parented to WmiPrvSE instead.
        //    Some machines block WMI process creation (Defender ASR), hence second.
        if (!spawned)
        {
            try
            {
                using (ManagementClass mc = new ManagementClass("Win32_Process"))
                {
                    ManagementBaseObject inP = mc.GetMethodParameters("Create");
                    inP["CommandLine"] = "\"" + edge + "\" " + args;
                    ManagementBaseObject outP = mc.InvokeMethod("Create", inP, null);
                    uint rc = Convert.ToUInt32(outP["ReturnValue"]);
                    if (rc == 0)
                    {
                        spawned = true;
                        Log("wmi create pid=" + outP["ProcessId"]);
                    }
                    else Log("wmi create rc=" + rc);
                }
            }
            catch (Exception e)
            {
                Log("wmi create failed: " + e.GetType().Name + " " + e.Message);
            }
        }

        if (!spawned) return -1;

        for (int i = 0; i < 26; i++)
        {
            Thread.Sleep(500);
            if (HaveWindow())
            {
                Log("window after " + ((i + 1) * 0.5) + "s");
                return 1;
            }
        }
        return 0;
    }

    // ------------------------------------------------------------- windows

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowTextW(IntPtr hWnd, StringBuilder text, int count);
    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    private static bool HaveWindow()
    {
        bool found = false;
        try
        {
            EnumWindows(delegate (IntPtr h, IntPtr l)
            {
                if (!IsWindowVisible(h)) return true;
                StringBuilder sb = new StringBuilder(512);
                GetWindowTextW(h, sb, sb.Capacity);
                string t = sb.ToString();
                if (t.StartsWith(TitlePrefix) || t.Contains("Desk Buddy"))
                {
                    found = true;
                    return false;
                }
                return true;
            }, IntPtr.Zero);
        }
        catch (Exception e) { Log("enum windows failed: " + e.Message); }
        return found;
    }

    // ----------------------------------------------------------- processes

    private static IEnumerable<ManagementObject> OurEdgeProcesses()
    {
        List<ManagementObject> list = new List<ManagementObject>();
        try
        {
            using (ManagementObjectSearcher s = new ManagementObjectSearcher(
                "SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name='msedge.exe'"))
            {
                foreach (ManagementBaseObject mo in s.Get())
                {
                    string cmd = mo["CommandLine"] as string;
                    if (cmd == null) continue;
                    if (cmd.Contains(_profA + "\"") || cmd.Contains(_profB + "\""))
                        list.Add((ManagementObject)mo);
                }
            }
        }
        catch (Exception e) { Log("wmi query failed: " + e.Message); }
        return list;
    }

    private static int KillOrphans()
    {
        int n = 0;
        foreach (ManagementObject mo in OurEdgeProcesses())
        {
            try
            {
                mo.InvokeMethod("Terminate", null);
                n++;
            }
            catch { }
            finally { mo.Dispose(); }
        }
        return n;
    }

    private static string FindEdge()
    {
        string[] candidates = new string[]
        {
            Path.Combine(Environment.GetEnvironmentVariable("ProgramFiles(x86)") ?? "",
                         @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetEnvironmentVariable("ProgramFiles") ?? "",
                         @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                         @"Microsoft\Edge\Application\msedge.exe")
        };
        foreach (string c in candidates)
            if (!string.IsNullOrEmpty(c) && File.Exists(c)) return c;
        return null;
    }

    private static void ShellOpen(string target)
    {
        try { Process.Start(new ProcessStartInfo(target) { UseShellExecute = true }); }
        catch (Exception e) { Log("shell open failed: " + e.Message); }
    }

    // ------------------------------------------------------------- profiles

    private static string ReadLastGood()
    {
        try
        {
            string f = Path.Combine(_dir, "data", "edge-profile.txt");
            if (File.Exists(f))
            {
                string t = File.ReadAllText(f).Trim();
                if (string.Equals(t, _profA, StringComparison.OrdinalIgnoreCase)) return _profA;
                if (string.Equals(t, _profB, StringComparison.OrdinalIgnoreCase)) return _profB;
            }
        }
        catch { }
        return _profA;
    }

    private static void SaveLastGood(string p)
    {
        try { File.WriteAllText(Path.Combine(_dir, "data", "edge-profile.txt"), p); }
        catch { }
    }

    private static string Other(string p)
    {
        return string.Equals(p, _profA, StringComparison.OrdinalIgnoreCase) ? _profB : _profA;
    }

    private static void ClearStaleLocks(string profile)
    {
        try
        {
            for (int i = 0; i < 3; i++)
            {
                try { File.Delete(Path.Combine(profile, "SingletonLock")); } catch { }
                try { File.Delete(Path.Combine(profile, "SingletonSocket")); } catch { }
                try { File.Delete(Path.Combine(profile, "SingletonCookie")); } catch { }
            }
        }
        catch { }
    }

    private static void ResetProfile(string profile)
    {
        for (int i = 0; i < 3; i++)
        {
            try
            {
                if (Directory.Exists(profile)) Directory.Delete(profile, true);
                return;
            }
            catch (Exception e)
            {
                if (i == 2) Log("cannot delete profile: " + e.Message);
                Thread.Sleep(600);
            }
        }
    }

    // ---------------------------------------------------------------- log

    private static void Log(string msg)
    {
        try
        {
            File.AppendAllText(_log,
                DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + msg + "\r\n", Encoding.UTF8);
        }
        catch { }
    }
}