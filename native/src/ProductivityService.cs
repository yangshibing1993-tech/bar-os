using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Windows.Threading;

namespace BarOS
{
    // Local-only productivity telemetry. It samples foreground application identity,
    // pointer travel and button edges; it never reads keyboard or window contents.
    public sealed class ProductivityService : IDisposable
    {
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer();
        private readonly string _contentDirectory;
        private readonly string _statePath;
        private readonly object _sync = new object();
        private readonly DispatcherTimer _workTimer;
        private readonly DispatcherTimer _cursorTimer;
        private readonly Dictionary<string, double> _apps = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, double> _projects = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
        private Dictionary<string, object> _current = new Dictionary<string, object>();
        private FileSystemWatcher _watcher;
        private string _date;
        private string _renderDirectory = "";
        private string _renderError = "";
        private bool _renderDirty = true;
        private Dictionary<string, object> _renderCache = new Dictionary<string, object>();
        private string _thumbnailKey = "";
        private string _thumbnail = "";
        private double _distancePx;
        private long _leftClicks;
        private long _rightClicks;
        private bool _leftDown;
        private bool _rightDown;
        private bool _hasPoint;
        private NativePoint _lastPoint;
        private int _lastPointTick;
        private DateTime _lastSave = DateTime.UtcNow;
        private bool _disposed;

        public ProductivityService(string contentDirectory, string userDataDirectory)
        {
            _contentDirectory = contentDirectory;
            Directory.CreateDirectory(userDataDirectory);
            _statePath = Path.Combine(userDataDirectory, "productivity-state.json");
            _date = DateTime.Now.ToString("yyyy-MM-dd");
            Load();
            _current = PausedCurrent("等待前台应用", 0);
            _workTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
            _workTimer.Tick += delegate { SampleWork(); };
            _cursorTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(33) };
            _cursorTimer.Tick += delegate { SampleCursor(); };
            _workTimer.Start();
            _cursorTimer.Start();
            SampleWork();
        }

        private static string Text(object value) { return value == null ? "" : Convert.ToString(value); }
        private static double Number(object value)
        {
            double parsed;
            return value != null && double.TryParse(Convert.ToString(value), out parsed) ? parsed : 0;
        }
        private static Dictionary<string, object> Object(Dictionary<string, object> parent, string key)
        {
            return parent != null && parent.ContainsKey(key) ? parent[key] as Dictionary<string, object> : null;
        }
        private static void AddSeconds(Dictionary<string, double> target, string key, double seconds)
        {
            if (!target.ContainsKey(key)) target[key] = 0;
            target[key] += seconds;
        }

        private void EnsureDay()
        {
            string today = DateTime.Now.ToString("yyyy-MM-dd");
            if (today == _date) return;
            Save();
            _date = today;
            _apps.Clear();
            _projects.Clear();
            _distancePx = 0;
            _leftClicks = 0;
            _rightClicks = 0;
            _hasPoint = false;
        }

        private void Load()
        {
            try
            {
                if (!File.Exists(_statePath)) return;
                Dictionary<string, object> state = _json.DeserializeObject(File.ReadAllText(_statePath)) as Dictionary<string, object>;
                if (state == null) return;
                Dictionary<string, object> render = Object(state, "render");
                _renderDirectory = render == null ? "" : Text(render["directory"]);
                ConfigureWatcher();
                if (Text(state["date"]) != _date) return;
                Dictionary<string, object> apps = Object(state, "apps");
                if (apps != null) foreach (KeyValuePair<string, object> item in apps) _apps[item.Key] = Number(item.Value);
                Dictionary<string, object> projects = Object(state, "projects");
                if (projects != null) foreach (KeyValuePair<string, object> item in projects) _projects[item.Key] = Number(item.Value);
                Dictionary<string, object> mouse = Object(state, "mouse");
                if (mouse != null)
                {
                    _distancePx = Number(mouse["distancePx"]);
                    _leftClicks = (long)Number(mouse["leftClicks"]);
                    _rightClicks = (long)Number(mouse["rightClicks"]);
                }
            }
            catch
            {
                // A damaged local cache must not prevent the board from starting.
                _apps.Clear(); _projects.Clear(); _distancePx = 0; _leftClicks = 0; _rightClicks = 0;
            }
        }

        private void Save()
        {
            lock (_sync)
            {
                try
                {
                    Dictionary<string, object> state = new Dictionary<string, object> {
                        { "version", 1 }, { "date", _date }, { "apps", _apps }, { "projects", _projects },
                        { "mouse", new Dictionary<string, object> { { "distancePx", _distancePx }, { "leftClicks", _leftClicks }, { "rightClicks", _rightClicks } } },
                        { "render", new Dictionary<string, object> { { "directory", _renderDirectory } } }
                    };
                    string temporary = _statePath + ".tmp";
                    File.WriteAllText(temporary, _json.Serialize(state), Encoding.UTF8);
                    if (File.Exists(_statePath)) File.Delete(_statePath);
                    File.Move(temporary, _statePath);
                    _lastSave = DateTime.UtcNow;
                }
                catch { }
            }
        }

        private static Dictionary<string, object> PausedCurrent(string reason, double idleSeconds)
        {
            return new Dictionary<string, object> {
                { "name", "已暂停" }, { "process", "" }, { "title", reason },
                { "project", "未分组" }, { "projectPath", "" }, { "projectSource", "" },
                { "tracking", false }, { "idleSeconds", idleSeconds }
            };
        }

        private static string FriendlyName(string process)
        {
            string key = process.ToLowerInvariant();
            if (key == "blender") return "Blender";
            if (key == "cursor") return "Cursor";
            if (key == "kimi") return "Kimi";
            if (key == "tabbit") return "Tabbit";
            if (key == "qqmusic") return "QQ 音乐";
            if (key == "wechat") return "微信";
            if (key == "wxwork") return "企业微信";
            if (key == "explorer") return "文件资源管理器";
            if (key == "dsh" || key == "deepseek" || key == "deepseekharness") return "DSH";
            return process;
        }

        private static string AgentId(string process)
        {
            string key = process.ToLowerInvariant();
            if (key == "cursor" || key == "kimi") return key;
            if (key == "dsh" || key == "deepseek" || key == "deepseekharness") return "dsh";
            return "";
        }

        private void ResolveAgentProject(string process, out string name, out string path, out string source)
        {
            name = "未分组"; path = ""; source = "";
            string id = AgentId(process);
            if (id.Length == 0) return;
            try
            {
                string file = Path.Combine(_contentDirectory, "data", "agent-usage.json");
                Dictionary<string, object> root = _json.DeserializeObject(File.ReadAllText(file)) as Dictionary<string, object>;
                Dictionary<string, object> agents = Object(root, "agents");
                Dictionary<string, object> agent = Object(agents, id);
                Dictionary<string, object> project = Object(agent, "project");
                if (project == null) return;
                string candidate = Text(project["path"]);
                if (candidate.Length == 0) return;
                name = Text(project["name"]);
                if (name.Length == 0) name = Path.GetFileName(candidate.TrimEnd(Path.DirectorySeparatorChar));
                path = candidate;
                source = Text(project["source"]);
                if (source.Length == 0) source = "本机最近项目记录";
            }
            catch { }
        }

        private void SampleWork()
        {
            if (_disposed) return;
            Process process = null;
            try
            {
                double idle = IdleSeconds();
                EnsureDay();
                if (idle >= 60)
                {
                    _current = PausedCurrent("空闲超过 60 秒 · 不计时", idle);
                    return;
                }
                IntPtr window = GetForegroundWindow();
                int pid;
                GetWindowThreadProcessId(window, out pid);
                if (pid == 0 || pid == Process.GetCurrentProcess().Id)
                {
                    _current = PausedCurrent("BAR/OS 前台 · 不计入上一项目", idle);
                    return;
                }
                process = Process.GetProcessById(pid);
                string key = process.ProcessName;
                if (key.Equals("ApplicationFrameHost", StringComparison.OrdinalIgnoreCase) || key.Equals("SystemSettings", StringComparison.OrdinalIgnoreCase))
                {
                    _current = PausedCurrent("系统窗口 · 未分组", idle);
                    return;
                }
                string name = FriendlyName(key);
                StringBuilder titleBuilder = new StringBuilder(2048);
                GetWindowText(window, titleBuilder, titleBuilder.Capacity);
                string title = titleBuilder.ToString();
                string project = "未分组", projectPath = "", projectSource = "";
                if (key.Equals("blender", StringComparison.OrdinalIgnoreCase))
                {
                    Match match = Regex.Match(title, @"\[([^\[\]]+?\.blend)\]", RegexOptions.IgnoreCase);
                    if (match.Success)
                    {
                        projectPath = match.Groups[1].Value.Trim();
                        project = Path.GetFileNameWithoutExtension(projectPath);
                        projectSource = "Blender 窗口标题";
                    }
                }
                else ResolveAgentProject(key, out project, out projectPath, out projectSource);
                AddSeconds(_apps, name, 1);
                string projectKey = name + " · " + project;
                if (key.Equals("blender", StringComparison.OrdinalIgnoreCase) || AgentId(key).Length > 0) AddSeconds(_projects, projectKey, 1);
                _current = new Dictionary<string, object> {
                    { "name", name }, { "process", key }, { "title", title },
                    { "project", project }, { "projectPath", projectPath }, { "projectSource", projectSource },
                    { "tracking", true }, { "idleSeconds", idle }
                };
                if ((DateTime.UtcNow - _lastSave).TotalSeconds >= 15) Save();
            }
            catch { }
            finally { if (process != null) process.Dispose(); }
        }

        private void SampleCursor()
        {
            if (_disposed) return;
            NativePoint point;
            if (!GetCursorPos(out point)) return;
            int now = Environment.TickCount;
            if (_hasPoint)
            {
                int elapsed = unchecked(now - _lastPointTick);
                double dx = point.X - _lastPoint.X, dy = point.Y - _lastPoint.Y;
                double distance = Math.Sqrt(dx * dx + dy * dy);
                // Ignore remote-control / cross-screen teleports and timer gaps.
                if (elapsed > 0 && elapsed < 250 && distance <= 1600) _distancePx += distance;
            }
            _lastPoint = point;
            _lastPointTick = now;
            _hasPoint = true;
            bool left = (GetAsyncKeyState(0x01) & 0x8000) != 0;
            bool right = (GetAsyncKeyState(0x02) & 0x8000) != 0;
            if (left && !_leftDown) _leftClicks++;
            if (right && !_rightDown) _rightClicks++;
            _leftDown = left;
            _rightDown = right;
        }

        public string ChooseRenderDirectory()
        {
            using (FolderBrowserDialog dialog = new FolderBrowserDialog())
            {
                dialog.Description = "选择 Blender 或其他渲染器的图片输出目录（包含子目录）";
                dialog.ShowNewFolderButton = true;
                if (Directory.Exists(_renderDirectory)) dialog.SelectedPath = _renderDirectory;
                if (dialog.ShowDialog() != DialogResult.OK) return "未更改输出目录";
                lock (_sync)
                {
                    _renderDirectory = dialog.SelectedPath;
                    _renderError = "";
                    _renderDirty = true;
                    ConfigureWatcher();
                    Save();
                }
                return "正在监视 " + dialog.SelectedPath;
            }
        }

        public string OpenRenderDirectory()
        {
            try
            {
                if (!Directory.Exists(_renderDirectory)) return "请先选择有效的输出目录";
                Process.Start("explorer.exe", "\"" + _renderDirectory + "\"");
                return "已打开输出目录";
            }
            catch (Exception exception) { return "无法打开输出目录 · " + exception.Message; }
        }

        private void ConfigureWatcher()
        {
            if (_watcher != null) { _watcher.Dispose(); _watcher = null; }
            if (!Directory.Exists(_renderDirectory)) return;
            try
            {
                _watcher = new FileSystemWatcher(_renderDirectory);
                _watcher.IncludeSubdirectories = true;
                _watcher.NotifyFilter = NotifyFilters.FileName | NotifyFilters.LastWrite | NotifyFilters.Size | NotifyFilters.CreationTime;
                _watcher.Created += RenderChanged;
                _watcher.Changed += RenderChanged;
                _watcher.Deleted += RenderChanged;
                _watcher.Renamed += RenderChanged;
                _watcher.EnableRaisingEvents = true;
            }
            catch (Exception exception) { _renderError = exception.Message; }
        }

        private void RenderChanged(object sender, FileSystemEventArgs e)
        {
            lock (_sync) _renderDirty = true;
        }

        private static bool IsRenderFile(string path)
        {
            string extension = Path.GetExtension(path).ToLowerInvariant();
            return extension == ".png" || extension == ".jpg" || extension == ".jpeg" || extension == ".exr" || extension == ".tif" || extension == ".tiff" || extension == ".webp" || extension == ".bmp";
        }

        private Dictionary<string, object> RenderSnapshot()
        {
            lock (_sync)
            {
                Dictionary<string, object> result = new Dictionary<string, object> {
                    { "configured", _renderDirectory.Length > 0 }, { "directory", _renderDirectory },
                    { "fileCount", 0 }, { "todayCount", 0 }, { "totalBytes", 0L },
                    { "lastWrite", "" }, { "latest", null }, { "error", _renderError }
                };
                if (_renderDirectory.Length == 0) return result;
                if (!Directory.Exists(_renderDirectory))
                {
                    result["error"] = "输出目录不存在或暂时不可访问";
                    return result;
                }
                if (!_renderDirty && _renderCache.Count > 0)
                {
                    result = new Dictionary<string, object>(_renderCache);
                    result["error"] = _renderError;
                    return result;
                }
                try
                {
                    long totalBytes = 0;
                    int fileCount = 0, todayCount = 0;
                    FileInfo latest = null;
                    DateTime today = DateTime.Now.Date;
                    foreach (string path in Directory.EnumerateFiles(_renderDirectory, "*", SearchOption.AllDirectories))
                    {
                        if (!IsRenderFile(path)) continue;
                        FileInfo info;
                        try { info = new FileInfo(path); } catch { continue; }
                        fileCount++;
                        totalBytes += info.Length;
                        if (info.LastWriteTime.Date == today) todayCount++;
                        if (latest == null || info.LastWriteTimeUtc > latest.LastWriteTimeUtc) latest = info;
                    }
                    _renderError = "";
                    result["fileCount"] = fileCount;
                    result["todayCount"] = todayCount;
                    result["totalBytes"] = totalBytes;
                    if (latest != null)
                    {
                        latest.Refresh();
                        string key = latest.FullName + "|" + latest.LastWriteTimeUtc.Ticks + "|" + latest.Length;
                        if (key != _thumbnailKey) { _thumbnailKey = key; _thumbnail = CreateThumbnail(latest.FullName); }
                        result["lastWrite"] = latest.LastWriteTime.ToString("o");
                        result["latest"] = new Dictionary<string, object> {
                            { "name", latest.Name }, { "path", latest.FullName }, { "bytes", latest.Length },
                            { "extension", latest.Extension.ToLowerInvariant() }, { "thumbnail", _thumbnail }
                        };
                    }
                    _renderCache = new Dictionary<string, object>(result);
                    _renderDirty = false;
                }
                catch (Exception exception)
                {
                    _renderError = exception.Message;
                    result["error"] = _renderError;
                }
                return result;
            }
        }

        private static string CreateThumbnail(string path)
        {
            string extension = Path.GetExtension(path).ToLowerInvariant();
            if (extension == ".exr") return "";
            try
            {
                using (FileStream stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                using (Image source = Image.FromStream(stream, true, false))
                {
                    double scale = Math.Min(320.0 / source.Width, 200.0 / source.Height);
                    if (scale > 1) scale = 1;
                    int width = Math.Max(1, (int)Math.Round(source.Width * scale));
                    int height = Math.Max(1, (int)Math.Round(source.Height * scale));
                    using (Bitmap bitmap = new Bitmap(width, height))
                    {
                        using (Graphics graphics = Graphics.FromImage(bitmap))
                        {
                            graphics.Clear(Color.FromArgb(30, 30, 30));
                            graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
                            graphics.DrawImage(source, 0, 0, width, height);
                        }
                        using (MemoryStream output = new MemoryStream())
                        {
                            ImageCodecInfo encoder = null;
                            foreach (ImageCodecInfo candidate in ImageCodecInfo.GetImageEncoders()) if (candidate.MimeType == "image/jpeg") encoder = candidate;
                            EncoderParameters parameters = new EncoderParameters(1);
                            parameters.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 72L);
                            bitmap.Save(output, encoder, parameters);
                            parameters.Dispose();
                            return "data:image/jpeg;base64," + Convert.ToBase64String(output.ToArray());
                        }
                    }
                }
            }
            catch { return ""; }
        }

        private static List<Dictionary<string, object>> SortedSeconds(Dictionary<string, double> source)
        {
            List<Dictionary<string, object>> rows = new List<Dictionary<string, object>>();
            foreach (KeyValuePair<string, double> item in source)
                rows.Add(new Dictionary<string, object> { { "name", item.Key }, { "seconds", Math.Round(item.Value, 1) } });
            rows.Sort(delegate(Dictionary<string, object> a, Dictionary<string, object> b) { return Number(b["seconds"]).CompareTo(Number(a["seconds"])); });
            return rows;
        }

        public string SnapshotJson()
        {
            lock (_sync)
            {
                EnsureDay();
                double total = 0;
                foreach (double value in _apps.Values) total += value;
                Dictionary<string, object> current = new Dictionary<string, object>(_current);
                double idle = IdleSeconds();
                current["idleSeconds"] = idle;
                Dictionary<string, object> payload = new Dictionary<string, object> {
                    { "source", "native" }, { "date", _date }, { "updatedAt", DateTimeOffset.Now.ToString("o") },
                    { "totalActiveSeconds", Math.Round(total, 1) }, { "current", current },
                    { "apps", SortedSeconds(_apps) }, { "projects", SortedSeconds(_projects) },
                    { "mouse", new Dictionary<string, object> {
                        { "distancePx", Math.Round(_distancePx, 1) }, { "leftClicks", _leftClicks }, { "rightClicks", _rightClicks },
                        { "sampleHz", 30 }, { "clickPrecision", "30 Hz 边沿采样 · 快速点击可能漏记" }
                    } },
                    { "render", RenderSnapshot() }
                };
                return _json.Serialize(payload);
            }
        }

        public void Dispose()
        {
            if (_disposed) return;
            _disposed = true;
            _workTimer.Stop();
            _cursorTimer.Stop();
            if (_watcher != null) _watcher.Dispose();
            Save();
        }

        private static double IdleSeconds()
        {
            LASTINPUTINFO info = new LASTINPUTINFO();
            info.Size = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO));
            if (!GetLastInputInfo(ref info)) return 0;
            return ((uint)Environment.TickCount - info.Time) / 1000.0;
        }

        [StructLayout(LayoutKind.Sequential)] private struct NativePoint { public int X; public int Y; }
        [StructLayout(LayoutKind.Sequential)] private struct LASTINPUTINFO { public uint Size; public uint Time; }
        [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out int processId);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maximumCount);
        [DllImport("user32.dll", SetLastError = true)] private static extern bool GetCursorPos(out NativePoint point);
        [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);
        [DllImport("user32.dll")] private static extern bool GetLastInputInfo(ref LASTINPUTINFO info);
    }
}
