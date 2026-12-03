using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows;

[assembly: System.Reflection.AssemblyVersion("1.0.0.0")]
[assembly: System.Reflection.AssemblyFileVersion("1.0.0.0")]
[assembly: System.Reflection.AssemblyInformationalVersion("1.0.0")]

namespace BarOS
{
    public static class App
    {
        private static Mutex _instanceMutex;

        [STAThread]
        public static void Main(string[] args)
        {
            bool createdNew = false;
            try
            {
                _instanceMutex = new Mutex(true, @"Global\BAROS.SingleInstance", out createdNew);
            }
            catch (AbandonedMutexException)
            {
                createdNew = true;
            }
            catch (UnauthorizedAccessException)
            {
                ActivateExistingWindow();
                return;
            }
            if (!createdNew)
            {
                ActivateExistingWindow();
                return;
            }
            try
            {
                Application application = new Application();
                application.ShutdownMode = ShutdownMode.OnMainWindowClose;
                MainWindow window = new MainWindow(args);
                application.Run(window);
            }
            catch (Exception exception)
            {
                string logDirectory = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "userdata");
                try
                {
                    Directory.CreateDirectory(logDirectory);
                    File.WriteAllText(Path.Combine(logDirectory, "startup-error.log"), exception.ToString());
                }
                catch { }
                MessageBox.Show("BAR/OS 启动失败。\n\n" + exception.Message, "BAR/OS", MessageBoxButton.OK, MessageBoxImage.Error);
            }
        }

        private static void ActivateExistingWindow()
        {
            IntPtr hwnd = FindWindow(null, "BAR/OS");
            if (hwnd == IntPtr.Zero) return;
            ShowWindow(hwnd, SW_RESTORE);
            SetForegroundWindow(hwnd);
        }

        private const int SW_RESTORE = 9;
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindow(string className, string windowName);
        [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hwnd, int command);
        [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hwnd);
    }
}
