using System;
using System.ComponentModel;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows;
using Microsoft.Win32;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace BarOS
{
    public sealed class MainWindow : Window
    {
        private readonly WebView2 _webView;
        private int _fps;
        private readonly string[] _args;
        private DesktopCapture _capture;
        private SystemMonitor _monitor;
        private LiveDataService _liveData;
        private WindowsIntegration _windows;
        private ProductivityService _productivity;
        private DispatcherTimer _integrationTimer;
        private DispatcherTimer _productivityTimer;
        private bool _productivityBusy;
        private string _debugDirectory;
        private Rect _restoreBounds;
        private bool _isFullScreen;
        private bool _webReady;
        private bool _allowClose;
        private bool _captureRequested = true;
        private bool _exclusionSupported;
        private IntPtr _handle;
        private CoreWebView2Environment _environment;
        private string _userData;
        private string _contentDirectory;
        private DirectoryWindow _directory;
        private DispatcherTimer _rightDragTimer;
        private NativePoint _rightCursorOrigin;
        private double _rightWindowLeft;
        private double _rightWindowTop;

        public MainWindow(string[] args)
        {
            _args = args;
            _allowClose = HasFlag(args, "--no-confirm");
            double width = ReadDouble(args, "--width=", 2560);
            double height = ReadDouble(args, "--height=", 720);
            _fps = Math.Max(5, Math.Min(144, ReadInt(args, "--fps=", 60)));
            Title = "BAR/OS";
            Width = width;
            Height = height;
            MinWidth = 640;
            MinHeight = 180;
            WindowStyle = WindowStyle.None;
            ResizeMode = ResizeMode.CanResize;
            // WebView2 uses a child HWND and is unreliable inside WPF layered
            // transparent windows. Capture the desktop behind this opaque host
            // instead, then render it through the page's real backdrop filters.
            AllowsTransparency = false;
            Background = System.Windows.Media.Brushes.Black;
            Topmost = true;
            ShowInTaskbar = true;
            Left = ReadDouble(args, "--x=", SystemParameters.WorkArea.Left);
            Top = ReadDouble(args, "--y=", Math.Max(SystemParameters.WorkArea.Top, SystemParameters.WorkArea.Bottom - height));
            _webView = new WebView2();
            Content = _webView;
            SourceInitialized += OnSourceInitialized;
            Loaded += OnLoaded;
            Closed += OnClosed;
            SystemEvents.SessionSwitch += OnSessionSwitch;
            SystemEvents.PowerModeChanged += OnPowerModeChanged;
            KeyDown += OnKeyDown;
            LocationChanged += delegate { RefreshCaptureViewport(); };
            SizeChanged += delegate { RefreshCaptureViewport(); };
            DpiChanged += delegate { RefreshCaptureViewport(); };
        }

        private void RefreshCaptureViewport()
        {
            if (_capture != null) _capture.RefreshViewport();
        }

        private static bool HasFlag(string[] args, string name)
        {
            foreach (string arg in args)
                if (string.Equals(arg, name, StringComparison.OrdinalIgnoreCase)) return true;
            return false;
        }

        private static string ReadOption(string[] args, string name)
        {
            foreach (string arg in args)
                if (arg.StartsWith(name, StringComparison.OrdinalIgnoreCase)) return arg.Substring(name.Length);
            return null;
        }

        private static double ReadDouble(string[] args, string name, double fallback)
        {
            string value = ReadOption(args, name);
            double parsed;
            return value != null && double.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out parsed) ? parsed : fallback;
        }

        private static int ReadInt(string[] args, string name, int fallback)
        {
            string value = ReadOption(args, name);
            int parsed;
            return value != null && int.TryParse(value, NumberStyles.Integer, CultureInfo.InvariantCulture, out parsed) ? parsed : fallback;
        }

        private void OnSourceInitialized(object sender, EventArgs e)
        {
            _handle = new WindowInteropHelper(this).Handle;
            _exclusionSupported = SetWindowDisplayAffinity(_handle, WDA_EXCLUDEFROMCAPTURE);
        }

        private async void OnLoaded(object sender, RoutedEventArgs e)
        {
            try
            {
                string runtime = CoreWebView2Environment.GetAvailableBrowserVersionString();
                if (string.IsNullOrWhiteSpace(runtime)) throw new InvalidOperationException("未检测到 WebView2 Runtime。请安装 Microsoft Edge WebView2 Runtime 后重试。");
                string baseDirectory = AppDomain.CurrentDomain.BaseDirectory;
                _contentDirectory = Path.Combine(baseDirectory, "content");
                if (!File.Exists(Path.Combine(_contentDirectory, "index.html"))) throw new FileNotFoundException("软件内容不完整：缺少 content/index.html。");
                string userData = Path.Combine(baseDirectory, "userdata", "webview");
                Directory.CreateDirectory(userData);
                CoreWebView2EnvironmentOptions environmentOptions = ReadOption(_args, "--debug") != null
                    ? new CoreWebView2EnvironmentOptions { AdditionalBrowserArguments = "--remote-debugging-port=9223" }
                    : null;
                _userData = userData;
                _environment = await CoreWebView2Environment.CreateAsync(null, userData, environmentOptions);
                await _webView.EnsureCoreWebView2Async(_environment);
                _webView.DefaultBackgroundColor = System.Drawing.Color.Transparent;
                _webView.CoreWebView2.Settings.IsWebMessageEnabled = true;
                _webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
                _webView.CoreWebView2.Settings.IsStatusBarEnabled = false;
                _webView.CoreWebView2.Settings.IsZoomControlEnabled = false;
                _webView.CoreWebView2.Settings.AreDevToolsEnabled = true;
                _webView.CoreWebView2.WebMessageReceived += OnWebMessage;
                _webView.CoreWebView2.SetVirtualHostNameToFolderMapping("baros.local", _contentDirectory, CoreWebView2HostResourceAccessKind.Allow);
                string debugDirectory = ReadOption(_args, "--debug") != null ? Path.Combine(baseDirectory, "userdata") : null;
                _debugDirectory = debugDirectory;
                _capture = new DesktopCapture(this, _webView, _fps, debugDirectory);
                _capture.StatusChanged += status => Send("capture-status:" + status);
                _monitor = new SystemMonitor(_webView, debugDirectory);
                _liveData = new LiveDataService(_contentDirectory);
                _windows = new WindowsIntegration(_contentDirectory);
                _productivity = new ProductivityService(_contentDirectory, Path.Combine(baseDirectory, "userdata"));
                _integrationTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
                _integrationTimer.Tick += delegate { SendIntegration(); };
                _productivityTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
                _productivityTimer.Tick += delegate { SendProductivity(); };
                string query = "?shell=1";
                string theme = ReadOption(_args, "--theme=");
                string blur = ReadOption(_args, "--glass-blur=");
                string displacement = ReadOption(_args, "--glass-displacement=");
                if (!string.IsNullOrEmpty(theme)) query += "&theme=" + Uri.EscapeDataString(theme);
                if (!string.IsNullOrEmpty(blur)) query += "&blur=" + Uri.EscapeDataString(blur);
                if (!string.IsNullOrEmpty(displacement)) query += "&displacement=" + Uri.EscapeDataString(displacement);
                if (ReadOption(_args, "--persist-preferences") != null) query += "&persist=1";
                _webView.Source = new Uri("https://baros.local/index.html" + query);
                if (debugDirectory != null) CaptureDebugPreview(debugDirectory);
            }
            catch (Exception exception)
            {
                MessageBox.Show("BAR/OS 初始化失败。\n\n" + exception.Message, "BAR/OS", MessageBoxButton.OK, MessageBoxImage.Error);
                _allowClose = true;
                Close();
            }
        }

        private void OnSessionSwitch(object sender, SessionSwitchEventArgs e)
        {
            if (e.Reason == SessionSwitchReason.SessionUnlock || e.Reason == SessionSwitchReason.SessionLogon || e.Reason == SessionSwitchReason.RemoteConnect || e.Reason == SessionSwitchReason.ConsoleConnect)
                Dispatcher.BeginInvoke(new Action(RecoverCapture));
        }

        private void OnPowerModeChanged(object sender, PowerModeChangedEventArgs e)
        {
            if (e.Mode == PowerModes.Resume) Dispatcher.BeginInvoke(new Action(RecoverCapture));
        }

        private void RecoverCapture()
        {
            if (_capture == null) return;
            _capture.RefreshViewport();
            if (_captureRequested) UpdateCapture();
        }

        public void CloseNow()
        {
            _allowClose = true;
            CloseDirectory();
            Close();
        }

        public void ReceiveDirectory(string message)
        {
            if (message == "window:exit-now") CloseNow();
            else if (message == "directory:close") CloseDirectory();
            else if (message == "directory:hello" || (message != null && message.StartsWith("directory:patch:", StringComparison.Ordinal))) Send(message);
        }

        private void OpenDirectory(string message)
        {
            if (_environment == null || string.IsNullOrEmpty(_userData) || string.IsNullOrEmpty(_contentDirectory)) return;
            string tab = null;
            if (message.StartsWith("directory:open:", StringComparison.Ordinal)) tab = message.Substring(15);
            if (_directory == null)
            {
                _directory = new DirectoryWindow(_environment, _userData, _contentDirectory);
                _directory.Closed += delegate { _directory = null; Send("directory:closed"); };
            }
            _directory.Open(tab);
        }

        private void CloseDirectory()
        {
            if (_directory == null) return;
            DirectoryWindow window = _directory;
            _directory = null;
            window.Close();
        }

        private void RequestClose()
        {
            Close();
        }

        protected override void OnClosing(CancelEventArgs e)
        {
            if (!_allowClose)
            {
                e.Cancel = true;
                MessageBoxResult result = MessageBox.Show(this, "退出 BAR/OS？", "BAR/OS", MessageBoxButton.YesNo, MessageBoxImage.Question);
                if (result == MessageBoxResult.Yes)
                {
                    _allowClose = true;
                    Dispatcher.BeginInvoke(new Action(Close));
                }
                return;
            }
            base.OnClosing(e);
        }

        private async void CaptureDebugPreview(string directory)
        {
            try
            {
                await System.Threading.Tasks.Task.Delay(10000);
                Directory.CreateDirectory(directory);
                string controls = await _webView.CoreWebView2.ExecuteScriptAsync("(()=>{const b=document.querySelector('[data-media-command=next]');if(!b)return '{}';const r=b.getBoundingClientRect();return JSON.stringify({x:r.x,y:r.y,width:r.width,height:r.height,innerWidth,innerHeight,dpr:devicePixelRatio})})()");
                File.WriteAllText(Path.Combine(directory, "native-controls.json"), controls);
                using (FileStream stream = File.Create(Path.Combine(directory, "native-window.png")))
                    await _webView.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, stream);
            }
            catch (Exception exception)
            {
                File.WriteAllText(Path.Combine(directory, "preview-error.log"), exception.ToString());
            }
        }

        private async void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            string message;
            try { message = e.TryGetWebMessageAsString(); }
            catch { return; }
            if (_debugDirectory != null && (message.StartsWith("media:") || message.StartsWith("dock:") || message.StartsWith("project:")))
            {
                try { File.AppendAllText(Path.Combine(_debugDirectory, "native-commands.log"), DateTimeOffset.Now.ToString("o") + " " + message + Environment.NewLine); } catch { }
            }
            if (message == "ready")
            {
                _webReady = true;
                SendStatus("WebView2 已连接 · " + _fps + " FPS 捕获就绪");
                Send("topmost:" + (Topmost ? "1" : "0"));
                UpdateCapture();
                SendIntegration();
                SendProductivity();
                _integrationTimer.Start();
                _productivityTimer.Start();
                if (_debugDirectory != null) LoadWeather("native-self-test", "北京");
                if (_directory != null) _directory.Post("directory:ping");
            }
            else if (message.StartsWith("render-fps:", StringComparison.Ordinal) && _debugDirectory != null)
            {
                try { File.WriteAllText(Path.Combine(_debugDirectory, "native-render.json"), "{\"actualFps\":" + message.Substring(11) + ",\"timestamp\":\"" + DateTimeOffset.Now.ToString("o") + "\"}"); } catch { }
            }
            else if (message == "capture:on") { _captureRequested = true; UpdateCapture(); }
            else if (message == "capture:off") { _captureRequested = false; UpdateCapture(); }
            else if (message.StartsWith("capture:fps:", StringComparison.Ordinal))
            {
                int requestedFps;
                if (int.TryParse(message.Substring(12), NumberStyles.Integer, CultureInfo.InvariantCulture, out requestedFps))
                {
                    _fps = Math.Max(5, Math.Min(144, requestedFps));
                    _capture.SetFps(_fps);
                }
            }
            else if (message.StartsWith("viewport:", StringComparison.Ordinal)) _capture.SetViewport(message.Substring(9));
            else if (message.StartsWith("news:", StringComparison.Ordinal))
            {
                string request = message.Substring(5);
                int separator = request.IndexOf(':');
                if (separator > 0) LoadNews(request.Substring(0, separator), request.Substring(separator + 1));
            }
            else if (message.StartsWith("stock:minute:", StringComparison.Ordinal)) LoadStockMinute(message.Substring(13));
            else if (message.StartsWith("stock:", StringComparison.Ordinal)) LoadStock(message.Substring(6));
            else if (message.StartsWith("weather:", StringComparison.Ordinal))
            {
                string request = message.Substring(8);
                int separator = request.IndexOf(':');
                if (separator > 0) LoadWeather(request.Substring(0, separator), request.Substring(separator + 1));
            }
            else if (message == "usage:refresh") LoadUsage();
            else if (message.StartsWith("project:open:", StringComparison.Ordinal)) SendStatus(_liveData.OpenProject(message.Substring(13)));
            else if (message.StartsWith("project:launch:", StringComparison.Ordinal)) SendStatus(_windows.OpenAgentProject(message.Substring(15)));
            else if (message.StartsWith("dock:toggle:", StringComparison.Ordinal)) { SendStatus(_windows.ToggleApp(message.Substring(12))); SendIntegration(); }
            else if (message.StartsWith("media:", StringComparison.Ordinal)) { SendStatus(await _windows.MediaCommand(message.Substring(6))); SendIntegration(); }
            else if (message == "integration:refresh") SendIntegration();
            else if (message == "productivity:refresh") SendProductivity();
            else if (message == "render:choose") { SendStatus(_productivity.ChooseRenderDirectory()); SendProductivity(); }
            else if (message == "render:open") SendStatus(_productivity.OpenRenderDirectory());
            else if (message == "window:minimize") WindowState = WindowState.Minimized;
            else if (message == "window:fullscreen") ToggleFullScreen();
            else if (message == "window:topmost") { Topmost = !Topmost; Send("topmost:" + (Topmost ? "1" : "0")); }
            else if (message == "window:exit") RequestClose();
            else if (message == "window:exit-now") CloseNow();
            else if (message == "directory:open" || message.StartsWith("directory:open:", StringComparison.Ordinal)) OpenDirectory(message);
            else if (message == "directory:close") CloseDirectory();
            else if (message.StartsWith("directory:snapshot:", StringComparison.Ordinal) || message.StartsWith("directory:file:", StringComparison.Ordinal))
            {
                if (_directory != null) _directory.Post(message);
            }
            else if (message == "window:drag") BeginDrag();
            else if (message == "window:drag-right") BeginRightDrag();
        }

        private async void LoadNews(string requestId, string source)
        {
            if (_liveData == null) return;
            string payload = await _liveData.NewsJson(source == "wscn" ? "wscn" : "east", requestId);
            Send("news:" + payload);
        }

        private async void LoadStock(string body)
        {
            if (_liveData == null) return;
            string requestId = DateTime.UtcNow.Ticks.ToString(CultureInfo.InvariantCulture);
            string symbols = body;
            int split = body.IndexOf(':');
            if (split > 0)
            {
                requestId = body.Substring(0, split);
                symbols = body.Substring(split + 1);
            }
            string payload = await _liveData.StockJson(symbols, requestId);
            if (_debugDirectory != null) { try { File.WriteAllText(Path.Combine(_debugDirectory, "native-stock.json"), payload); } catch { } }
            Send("stock:" + payload);
        }

        private async void LoadStockMinute(string symbol)
        {
            if (_liveData == null) return;
            string payload = await _liveData.StockMinuteJson(symbol, DateTime.UtcNow.Ticks.ToString(CultureInfo.InvariantCulture));
            if (_debugDirectory != null) { try { File.WriteAllText(Path.Combine(_debugDirectory, "native-stock-minute.json"), payload); } catch { } }
            Send("stock:" + payload);
        }

        private async void LoadWeather(string requestId, string city)
        {
            if (_liveData == null) return;
            string payload = await _liveData.WeatherJson(city, requestId);
            if (_debugDirectory != null) { try { File.WriteAllText(Path.Combine(_debugDirectory, "native-weather.json"), payload); } catch { } }
            Send("weather:" + payload);
        }

        private async void LoadUsage()
        {
            if (_liveData == null) return;
            try
            {
                string payload = await _liveData.UsageJson();
                if (_debugDirectory != null) { try { File.WriteAllText(Path.Combine(_debugDirectory, "native-usage.json"), payload); } catch { } }
                Send("usage:" + payload);
            }
            catch { SendStatus("智能体用量暂时无法更新，项目数据仍可使用"); }
        }

        private void ToggleFullScreen()
        {
            if (!_isFullScreen)
            {
                _restoreBounds = new Rect(Left, Top, Width, Height);
                _isFullScreen = true;
                WindowState = WindowState.Maximized;
            }
            else
            {
                _isFullScreen = false;
                WindowState = WindowState.Normal;
                Left = _restoreBounds.Left; Top = _restoreBounds.Top;
                Width = _restoreBounds.Width; Height = _restoreBounds.Height;
            }
            Send("fullscreen:" + (_isFullScreen ? "1" : "0"));
        }

        private void UpdateCapture()
        {
            if (_capture == null) return;
            if (_webReady && _captureRequested && _exclusionSupported) _capture.Start();
            else
            {
                _capture.Stop();
                if (_webReady && _captureRequested && !_exclusionSupported) Send("capture-error:系统未能排除看板窗口，已停止捕获以避免画面循环");
            }
        }

        private void BeginDrag()
        {
            ReleaseCapture();
            SendMessage(_handle, WM_NCLBUTTONDOWN, new IntPtr(HTCAPTION), IntPtr.Zero);
        }

        private void BeginRightDrag()
        {
            if (_isFullScreen || WindowState != WindowState.Normal) return;
            GetCursorPos(out _rightCursorOrigin);
            _rightWindowLeft = Left; _rightWindowTop = Top;
            if (_rightDragTimer == null)
            {
                _rightDragTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(12) };
                _rightDragTimer.Tick += UpdateRightDrag;
            }
            _rightDragTimer.Start();
        }

        private void UpdateRightDrag(object sender, EventArgs e)
        {
            if ((GetAsyncKeyState(0x02) & 0x8000) == 0) { _rightDragTimer.Stop(); return; }
            NativePoint cursor;
            if (!GetCursorPos(out cursor)) return;
            System.Windows.DpiScale dpi = System.Windows.Media.VisualTreeHelper.GetDpi(this);
            Left = _rightWindowLeft + (cursor.X - _rightCursorOrigin.X) / dpi.DpiScaleX;
            Top = _rightWindowTop + (cursor.Y - _rightCursorOrigin.Y) / dpi.DpiScaleY;
        }

        private void OnKeyDown(object sender, KeyEventArgs e)
        {
            bool control = (Keyboard.Modifiers & ModifierKeys.Control) == ModifierKeys.Control;
            bool plain = control && (Keyboard.Modifiers & (ModifierKeys.Alt | ModifierKeys.Shift)) == ModifierKeys.None;
            if (plain && e.Key == Key.X && !_webView.IsKeyboardFocusWithin) { CloseNow(); e.Handled = true; }
            else if (control && e.Key == Key.F) { ToggleFullScreen(); e.Handled = true; }
            else if (control && e.Key == Key.M) { WindowState = WindowState.Minimized; e.Handled = true; }
            else if (e.Key == Key.F6) { Topmost = !Topmost; Send("topmost:" + (Topmost ? "1" : "0")); }
            else if (e.Key == Key.F7) WindowState = WindowState.Minimized;
            else if (e.Key == Key.F8) Close();
            else if (e.Key == Key.F9) { _captureRequested = !_captureRequested; UpdateCapture(); SendStatus(_captureRequested ? "正在恢复动态桌面捕获" : "已暂停动态桌面捕获"); }
        }

        private void OnClosed(object sender, EventArgs e)
        {
            SystemEvents.SessionSwitch -= OnSessionSwitch;
            SystemEvents.PowerModeChanged -= OnPowerModeChanged;
            if (_rightDragTimer != null) _rightDragTimer.Stop();
            if (_integrationTimer != null) _integrationTimer.Stop();
            if (_productivityTimer != null) _productivityTimer.Stop();
            CloseDirectory();
            if (_capture != null) _capture.Dispose();
            if (_monitor != null) _monitor.Dispose();
            if (_productivity != null) _productivity.Dispose();
            if (_liveData != null) _liveData.Dispose();
            _webView.Dispose();
        }

        private async void SendProductivity()
        {
            if (!_webReady || _productivity == null || _productivityBusy) return;
            _productivityBusy = true;
            try
            {
                string payload = await System.Threading.Tasks.Task.Run(() => _productivity.SnapshotJson());
                Send("productivity:" + payload);
                if (_debugDirectory != null) { try { File.WriteAllText(Path.Combine(_debugDirectory, "native-productivity.json"), payload); } catch { } }
            }
            catch (Exception exception)
            {
                if (_debugDirectory != null) { try { File.WriteAllText(Path.Combine(_debugDirectory, "productivity-error.log"), exception.ToString()); } catch { } }
            }
            finally { _productivityBusy = false; }
        }

        private async void SendIntegration()
        {
            if (!_webReady || _windows == null) return;
            try
            {
                string payload = await _windows.SnapshotJson();
                Send("integration:" + payload);
                if (_debugDirectory != null) { try { File.WriteAllText(Path.Combine(_debugDirectory, "native-integration.json"), payload); } catch { } }
            }
            catch (Exception exception) { SendStatus("媒体状态更新失败 · " + exception.GetType().Name); }
        }
        private void SendStatus(string status)
        {
            Send("status:" + status);
            if (_debugDirectory != null) { try { File.WriteAllText(Path.Combine(_debugDirectory, "native-status.log"), status); } catch { } }
        }
        private void Send(string message)
        {
            if (_webView.CoreWebView2 != null) _webView.CoreWebView2.PostWebMessageAsString(message);
        }

        private const uint WDA_EXCLUDEFROMCAPTURE = 0x11;
        private const int WM_NCLBUTTONDOWN = 0xA1;
        private const int HTCAPTION = 2;
        [DllImport("user32.dll", SetLastError = true)] private static extern bool SetWindowDisplayAffinity(IntPtr hWnd, uint affinity);
        [DllImport("user32.dll")] private static extern bool ReleaseCapture();
        [DllImport("user32.dll", CharSet = CharSet.Auto)] private static extern IntPtr SendMessage(IntPtr hWnd, int message, IntPtr wParam, IntPtr lParam);
        [DllImport("user32.dll", SetLastError = true)] private static extern bool GetCursorPos(out NativePoint point);
        [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);
        [StructLayout(LayoutKind.Sequential)] private struct NativePoint { public int X; public int Y; }
    }
}
