using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;

[assembly: AssemblyTitle("Malik Ecosystem")]
[assembly: AssemblyDescription("Malik Ecosystem")]
[assembly: AssemblyProduct("Malik Ecosystem")]
[assembly: AssemblyCompany("Malik Yalçıntuna")]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyFileVersion("0.1.0.0")]

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        string exeDir = AppDomain.CurrentDomain.BaseDirectory;
        string desktopRoot = Path.GetFullPath(Path.Combine(exeDir, ".."));
        string repoRoot = Path.GetFullPath(Path.Combine(desktopRoot, "..", ".."));
        string electronExe = Path.Combine(repoRoot, "node_modules", "electron", "dist", "electron.exe");

        if (!File.Exists(electronExe))
        {
            return;
        }

        var psi = new ProcessStartInfo
        {
            FileName = electronExe,
            Arguments = "\"" + desktopRoot + "\"",
            WorkingDirectory = desktopRoot,
            UseShellExecute = false,
            CreateNoWindow = false
        };

        if (psi.EnvironmentVariables.ContainsKey("ELECTRON_RUN_AS_NODE"))
        {
            psi.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");
        }

        Process.Start(psi);
    }
}
