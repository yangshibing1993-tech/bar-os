using System;
using System.Globalization;
using System.IO;
using System.Windows;
using System.Windows.Input;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace BarOS
{
    public sealed class DirectoryWindow : Window
    {
        private readonly WebView2 _webView;
        private readonly string _boundsPath;
        private readonly string _contentDirectory;
        private string _tab;
        private bool _ready;

        public DirectoryWindow(CoreWebView2Environment environment, string userDataDirectory, string contentDirectory)
        {
            _tab = "appearance";
            _contentDirectory = contentDirectory;
            _boundsPath = Path.Combine(userDataDirectory, "directory-window.txt");
            Title = "BAR/OS 目录";
            Width = 1080;
            Height = 720;
            MinWidth = 760;
            MinHeight = 520;
            WindowStartupLocation = WindowStartupLocation.Manual;
            WindowStyle = WindowStyle.SingleBorderWindow;
            ResizeMode = ResizeMode.CanResize;
            ShowInTaskbar = true;
            Topmost = false;
            Background = System.Windows.Media.Brushes.White;
            _webView = new WebView2();
            Content = _webView;
            SourceInitialized += delegate { Place(); };
            Closed += delegate { SaveBounds(); };
            KeyDown += OnKeyDown;
            Loaded += delegate { Start(environment); };
        }

        public void Open(string tab)
        {
            if (!string.IsNullOrEmpty(tab)) _tab = tab;
            if (!IsVisible) Show();
            if (WindowState == WindowState.Minimized) WindowState = WindowState.Normal;
            Activate();
            PostTab();
        }

        public void Post(string message)
        {
            if (_ready && _webView.CoreWebView2 != null) _webView.CoreWebView2.PostWebMessageAsString(message);
        }

        private void PostTab()
        {
            Post("directory:tab:" + _tab);
        }

        private async void Start(CoreWebView2Environment environment)
        {
            try
            {
                await _webView.EnsureCoreWebView2Async(environment);
                _webView.DefaultBackgroundColor = System.Drawing.Color.White;
                _webView.CoreWebView2.Settings.IsWebMessageEnabled = true;
                _webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
                _webView.CoreWebView2.Settings.IsStatusBarEnabled = false;
                _webView.CoreWebView2.Settings.IsZoomControlEnabled = false;
                _webView.CoreWebView2.Settings.AreDevToolsEnabled = true;
                _webView.CoreWebView2.WebMessageReceived += OnWebMessage;
                _webView.CoreWebView2.SetVirtualHostNameToFolderMapping("baros.local", _contentDirectory, CoreWebView2HostResourceAccessKind.Allow);
                _webView.CoreWebView2.NavigationCompleted += delegate { _ready = true; PostTab(); };
                _ready = true;
                _webView.CoreWebView2.Navigate("https://baros.local/index.html?shell=1&surface=directory");
            }
            catch (Exception exception)
            {
                MessageBox.Show(this, "目录窗口打不开。\n\n" + exception.Message, "BAR/OS", MessageBoxButton.OK, MessageBoxImage.Error);
                Close();
            }
        }

        private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            string message;
            try { message = e.TryGetWebMessageAsString(); }
            catch { return; }
            MainWindow main = Application.Current == null ? null : Application.Current.MainWindow as MainWindow;
            if (main == null) return;
            if (message == "directory:hello") PostTab();
            main.ReceiveDirectory(message);
        }

        private void OnKeyDown(object sender, KeyEventArgs e)
        {
            bool control = (Keyboard.Modifiers & ModifierKeys.Control) == ModifierKeys.Control;
            bool plain = control && (Keyboard.Modifiers & (ModifierKeys.Alt | ModifierKeys.Shift)) == ModifierKeys.None;
            if (!plain || e.Key != Key.X || _webView.IsKeyboardFocusWithin) return;
            e.Handled = true;
            MainWindow main = Application.Current == null ? null : Application.Current.MainWindow as MainWindow;
            if (main != null) main.CloseNow();
        }

        private void Place()
        {
            Rect saved;
            if (TryReadBounds(out saved) && SystemParameters.VirtualScreenWidth > 0)
            {
                Rect desktop = new Rect(SystemParameters.VirtualScreenLeft, SystemParameters.VirtualScreenTop, SystemParameters.VirtualScreenWidth, SystemParameters.VirtualScreenHeight);
                if (desktop.IntersectsWith(saved) && saved.Width >= MinWidth && saved.Height >= MinHeight)
                {
                    Left = saved.Left;
                    Top = saved.Top;
                    Width = saved.Width;
                    Height = saved.Height;
                    return;
                }
            }
            double width = Math.Min(1080, Math.Max(MinWidth, SystemParameters.WorkArea.Width - 80));
            double height = Math.Min(760, Math.Max(MinHeight, SystemParameters.WorkArea.Height - 80));
            Width = width;
            Height = height;
            Left = SystemParameters.WorkArea.Left + Math.Max(0, (SystemParameters.WorkArea.Width - width) / 2);
            Top = SystemParameters.WorkArea.Top + Math.Max(0, (SystemParameters.WorkArea.Height - height) / 2);
        }

        private void SaveBounds()
        {
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(_boundsPath));
                string text = Left.ToString(CultureInfo.InvariantCulture) + "," + Top.ToString(CultureInfo.InvariantCulture) + "," + Width.ToString(CultureInfo.InvariantCulture) + "," + Height.ToString(CultureInfo.InvariantCulture);
                File.WriteAllText(_boundsPath, text);
            }
            catch { }
        }

        private bool TryReadBounds(out Rect rect)
        {
            rect = Rect.Empty;
            try
            {
                if (!File.Exists(_boundsPath)) return false;
                string[] parts = File.ReadAllText(_boundsPath).Split(',');
                if (parts.Length != 4) return false;
                double left, top, width, height;
                if (!double.TryParse(parts[0], NumberStyles.Float, CultureInfo.InvariantCulture, out left)) return false;
                if (!double.TryParse(parts[1], NumberStyles.Float, CultureInfo.InvariantCulture, out top)) return false;
                if (!double.TryParse(parts[2], NumberStyles.Float, CultureInfo.InvariantCulture, out width)) return false;
                if (!double.TryParse(parts[3], NumberStyles.Float, CultureInfo.InvariantCulture, out height)) return false;
                rect = new Rect(left, top, width, height);
                return true;
            }
            catch { return false; }
        }
    }
}
