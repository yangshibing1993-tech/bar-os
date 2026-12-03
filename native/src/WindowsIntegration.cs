using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace BarOS
{
    // Real Windows shell actions. No credentials, window contents or arbitrary
    // process names cross the WebView bridge; only configured application ids.
    public sealed class WindowsIntegration
    {
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer();
        private readonly string _contentDirectory;
        private readonly Dictionary<string, Dictionary<string, object>> _apps;
        private readonly MediaService _media = new MediaService();
        // Clicking the Dock activates BAR/OS first. Remember the configured app
        // that was foreground immediately before that, so a second click can
        // minimize it instead of repeatedly bringing it to the front.
        private string _lastActiveAppId;
        private IntPtr _lastActiveWindow;
        private readonly Dictionary<string, IntPtr> _appWindows = new Dictionary<string, IntPtr>();

        public WindowsIntegration(string contentDirectory)
        {
            _contentDirectory = contentDirectory;
            string path = Path.Combine(contentDirectory, "data", "dock-app-sources.json");
            _apps = _json.Deserialize<Dictionary<string, Dictionary<string, object>>>(File.ReadAllText(path));
        }

        private static string Text(object value) { return value == null ? "" : Convert.ToString(value); }
        private string Executable(string id) { return _apps.ContainsKey(id) ? Text(_apps[id]["executablePath"]) : ""; }
        private string ProcessName(string id) { return _apps.ContainsKey(id) ? Path.GetFileNameWithoutExtension(Text(_apps[id]["processName"])) : ""; }

        private Process MainProcess(string id)
        {
            string name = ProcessName(id);
            if (string.IsNullOrEmpty(name)) return null;
            Process fallback = null;
            foreach (Process process in Process.GetProcessesByName(name))
            {
                try
                {
                    if (process.MainWindowHandle != IntPtr.Zero) return process;
                    if (fallback == null) fallback = process;
                }
                catch { }
            }
            return fallback;
        }

        public string ToggleApp(string id)
        {
            if (!_apps.ContainsKey(id)) return "未配置的 Dock 应用";
            try
            {
                Process process = MainProcess(id);
                if (process == null)
                {
                    string executable = Executable(id);
                    if (!File.Exists(executable)) return "未找到应用，请重新采集本机软件路径";
                    Process.Start(executable);
                    _lastActiveAppId = null;
                    return "正在启动 " + Text(_apps[id]["name"]);
                }
                IntPtr foregroundWindow = GetForegroundWindow();
                int foregroundPid;
                GetWindowThreadProcessId(foregroundWindow, out foregroundPid);
                bool returningFromDock = id == _lastActiveAppId && foregroundPid == Process.GetCurrentProcess().Id;
                bool foregroundIsAppWindow = foregroundPid == process.Id && !IsShellWindow(foregroundWindow);
                IntPtr handle = process.MainWindowHandle;
                if (foregroundIsAppWindow) handle = foregroundWindow;
                else if (returningFromDock && IsWindow(_lastActiveWindow)) handle = _lastActiveWindow;
                else if (_appWindows.ContainsKey(id) && IsWindow(_appWindows[id])) handle = _appWindows[id];
                if (handle == IntPtr.Zero || !IsWindow(handle))
                {
                    if (id == "explorer")
                    {
                        Process.Start("explorer.exe");
                        _lastActiveAppId = null;
                        return "已打开文件资源管理器";
                    }
                    return Text(_apps[id]["name"]) + " 正在运行，但没有可切换的主窗口";
                }
                bool wasActive = foregroundIsAppWindow || returningFromDock;
                if (wasActive && !IsIconic(handle))
                {
                    _appWindows[id] = handle;
                    ShowWindowAsync(handle, SW_MINIMIZE);
                    _lastActiveAppId = null;
                    return "已最小化 " + Text(_apps[id]["name"]);
                }
                if (IsIconic(handle)) ShowWindowAsync(handle, SW_RESTORE);
                SetForegroundWindow(handle);
                _appWindows[id] = handle;
                _lastActiveWindow = handle;
                _lastActiveAppId = id;
                return "已切换至 " + Text(_apps[id]["name"]);
            }
            catch (Exception exception) { return "应用操作失败 · " + exception.Message; }
        }

        public string OpenAgentProject(string id)
        {
            try
            {
                string file = Path.Combine(_contentDirectory, "data", "agent-usage.json");
                Dictionary<string, object> payload = _json.DeserializeObject(file.Length > 0 ? File.ReadAllText(file) : "{}") as Dictionary<string, object>;
                Dictionary<string, object> agents = payload == null ? null : payload["agents"] as Dictionary<string, object>;
                Dictionary<string, object> agent = agents == null ? null : agents[id] as Dictionary<string, object>;
                Dictionary<string, object> project = agent == null ? null : agent["project"] as Dictionary<string, object>;
                string folder = project == null ? "" : Text(project["path"]);
                if (!Directory.Exists(folder)) return "本地项目目录不存在";
                if (id == "cursor")
                {
                    string executable = Executable("cursor");
                    if (!File.Exists(executable)) return "未找到 Cursor，请重新采集软件路径";
                    Process.Start(executable, "--new-window \"" + folder + "\"");
                    return "已在 Cursor 中打开项目";
                }
                Process.Start("explorer.exe", "\"" + folder + "\"");
                if (id == "kimi") return "已打开项目目录 · 可在 Kimi 中选择该目录继续";
                return "已打开 DSH 项目目录";
            }
            catch { return "无法打开本地项目"; }
        }

        public async Task<string> MediaCommand(string command)
        {
            Process process = MainProcess("qqmusic");
            if (process == null) return "QQ 音乐未运行，请先通过 Dock 启动";
            try
            {
                string result = await _media.Command(command);
                if (result != null) return result;
            }
            catch (Exception exception) { return "SMTC 控制失败 · " + exception.GetType().Name; }
            if (command.StartsWith("seek:", StringComparison.Ordinal)) return "当前 QQ 音乐会话不支持进度定位";
            IntPtr handle = process.MainWindowHandle;
            if (handle == IntPtr.Zero) return "QQ 音乐正在运行，但没有可接收控制的主窗口";
            int appCommand = command == "previous" ? APPCOMMAND_MEDIA_PREV_TRACK : command == "next" ? APPCOMMAND_MEDIA_NEXT_TRACK : APPCOMMAND_MEDIA_PLAY_PAUSE;
            // Compatibility fallback for old QQ Music versions without SMTC.
            SendMessage(handle, WM_APPCOMMAND, handle, new IntPtr(appCommand << 16));
            return command == "previous" ? "已向 QQ 音乐发送上一首" : command == "next" ? "已向 QQ 音乐发送下一首" : "已向 QQ 音乐发送播放 / 暂停";
        }

        private Task<Dictionary<string, object>> MediaSnapshot()
        {
            return _media.Snapshot(MainProcess("qqmusic") != null);
        }

        public async Task<string> SnapshotJson()
        {
            IntPtr foregroundWindow = GetForegroundWindow();
            int foregroundPid;
            GetWindowThreadProcessId(foregroundWindow, out foregroundPid);
            Process foregroundProcess = null;
            try { foregroundProcess = Process.GetProcessById(foregroundPid); } catch { }
            Dictionary<string, object> apps = new Dictionary<string, object>();
            string activeAppId = null;
            foreach (KeyValuePair<string, Dictionary<string, object>> item in _apps)
            {
                Process process = MainProcess(item.Key);
                bool active = false;
                string windowTitle = "";
                try
                {
                    bool sameApplication = process != null && (process.Id == foregroundPid || (foregroundProcess != null && string.Equals(ProcessName(item.Key), foregroundProcess.ProcessName, StringComparison.OrdinalIgnoreCase)));
                    active = sameApplication && !IsShellWindow(foregroundWindow);
                    if (active)
                    {
                        StringBuilder title = new StringBuilder(2048);
                        if (GetWindowText(foregroundWindow, title, title.Capacity) > 0) windowTitle = title.ToString();
                    }
                    else if (process != null) windowTitle = process.MainWindowTitle ?? "";
                }
                catch { }
                if (active)
                {
                    activeAppId = item.Key;
                    _lastActiveWindow = foregroundWindow;
                    _appWindows[item.Key] = foregroundWindow;
                }
                apps[item.Key] = new Dictionary<string, object> {
                    { "running", process != null }, { "active", active }, { "windowTitle", windowTitle },
                    { "available", item.Key == "explorer" || File.Exists(Executable(item.Key)) }
                };
            }
            if (foregroundProcess != null) foregroundProcess.Dispose();
            bool barOsForeground = foregroundPid == Process.GetCurrentProcess().Id;
            if (!barOsForeground) _lastActiveAppId = activeAppId;
            string focusApp = activeAppId ?? (barOsForeground ? _lastActiveAppId : null);
            Dictionary<string, object> media = await MediaSnapshot();
            return _json.Serialize(new Dictionary<string, object> { { "apps", apps }, { "media", media }, { "focusApp", focusApp }, { "updatedAt", DateTimeOffset.Now.ToString("o") } });
        }

        private static bool IsShellWindow(IntPtr handle)
        {
            StringBuilder className = new StringBuilder(64);
            GetClassName(handle, className, className.Capacity);
            string name = className.ToString();
            return name == "Progman" || name == "WorkerW" || name == "Shell_TrayWnd" || name == "Shell_SecondaryTrayWnd";
        }

        private const int SW_MINIMIZE = 6, SW_RESTORE = 9;
        private const int WM_APPCOMMAND = 0x0319;
        private const int APPCOMMAND_MEDIA_NEXT_TRACK = 11, APPCOMMAND_MEDIA_PREV_TRACK = 12, APPCOMMAND_MEDIA_PLAY_PAUSE = 14;
        [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out int processId);
        [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hWnd);
        [DllImport("user32.dll")] private static extern bool ShowWindowAsync(IntPtr hWnd, int command);
        [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr hWnd);
        [DllImport("user32.dll")] private static extern bool IsWindow(IntPtr hWnd);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr hWnd, StringBuilder className, int maximumCount);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maximumCount);
        [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hWnd, int message, IntPtr wParam, IntPtr lParam);
    }
}
