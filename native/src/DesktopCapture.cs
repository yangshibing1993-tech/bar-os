using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows;
using System.Windows.Media;
using Microsoft.Web.WebView2.Wpf;

namespace BarOS
{
    public sealed class DesktopCapture : IDisposable
    {
        private sealed class CaptureRegion
        {
            public int X;
            public int Y;
            public int Width;
            public int Height;
        }

        private readonly Window _window;
        private readonly WebView2 _webView;
        private readonly ImageCodecInfo _jpegEncoder;
        private readonly EncoderParameters _encoderParameters;
        private readonly string _debugDirectory;
        private readonly Thread _worker;
        private readonly ManualResetEvent _wake = new ManualResetEvent(false);
        private readonly object _sync = new object();
        private readonly Stopwatch _rateWatch = Stopwatch.StartNew();
        private CaptureRegion _region;
        private volatile bool _running;
        private volatile bool _minimized;
        private volatile bool _disposed;
        private bool _postPending;
        private int _fps;
        private int _frameCount;
        private int _deliveredFrames;
        private int _droppedFrames;
        private int _lastRateFrames;
        private double _measuredFps;
        private int _lastStatusSecond;
        private int _captureFailures;
        private Bitmap _captureBitmap;
        private Graphics _captureGraphics;
        private MemoryStream _captureStream;
        private int _captureWidth;
        private int _captureHeight;

        public event Action<string> StatusChanged;

        public DesktopCapture(Window window, WebView2 webView, int fps, string debugDirectory)
        {
            _window = window;
            _webView = webView;
            _fps = fps;
            _debugDirectory = debugDirectory;
            _jpegEncoder = ImageCodecInfo.GetImageDecoders().First(codec => codec.FormatID == ImageFormat.Jpeg.Guid);
            _encoderParameters = new EncoderParameters(1);
            _encoderParameters.Param[0] = new EncoderParameter(Encoder.Quality, 72L);
            _window.StateChanged += OnWindowStateChanged;
            _worker = new Thread(Run);
            _worker.IsBackground = true;
            _worker.Priority = ThreadPriority.AboveNormal;
            _worker.Name = "BAR/OS desktop capture";
            _worker.Start();
        }

        public void SetViewport(string value)
        {
            // The page reports CSS pixels. The native client rectangle is the
            // authoritative capture region because WPF DIP arithmetic can crop
            // or offset the wallpaper on secondary monitors with another DPI.
            string[] parts = value.Split(',');
            if (parts.Length != 4) return;
            RefreshViewport();
        }

        public void RefreshViewport()
        {
            NativeRect client;
            NativePoint origin = new NativePoint { X = 0, Y = 0 };
            IntPtr handle = new System.Windows.Interop.WindowInteropHelper(_window).Handle;
            if (handle == IntPtr.Zero || !GetClientRect(handle, out client) || !ClientToScreen(handle, ref origin)) return;
            int width = client.Right - client.Left;
            int height = client.Bottom - client.Top;
            if (width < 1 || height < 1) return;
            _region = new CaptureRegion { X = origin.X, Y = origin.Y, Width = width, Height = height };
        }

        public void SetFps(int fps)
        {
            _fps = Math.Max(5, Math.Min(144, fps));
            Notify("动态桌面捕获 · 目标 " + _fps + " FPS · 后台最新帧模式");
        }

        public void Start()
        {
            _running = true;
            _wake.Set();
            Notify("动态桌面捕获 · 目标 " + _fps + " FPS · 后台最新帧模式");
        }

        public void Stop()
        {
            _running = false;
            _wake.Set();
        }

        private void OnWindowStateChanged(object sender, EventArgs e)
        {
            _minimized = _window.WindowState == WindowState.Minimized;
        }

        private void Run()
        {
            while (!_disposed)
            {
                if (!_running || _minimized)
                {
                    _wake.WaitOne(100);
                    continue;
                }
                CaptureRegion region = _region;
                if (region == null)
                {
                    Thread.Sleep(10);
                    continue;
                }
                lock (_sync)
                {
                    if (_postPending)
                    {
                        _droppedFrames++;
                        Thread.Sleep(1);
                        UpdateMeasuredFps();
                        continue;
                    }
                    _postPending = true;
                }

                Stopwatch frameWatch = Stopwatch.StartNew();
                try
                {
                    int jpegLength = CaptureFrame(region);
                    _frameCount++;
                    byte[] jpegBuffer = _captureStream.GetBuffer();
                    WriteDebugFrame(jpegBuffer, jpegLength, region);
                    if (_captureFailures > 0)
                    {
                        _captureFailures = 0;
                        Post("capture-ok");
                    }
                    string message = "frame:data:image/jpeg;base64," + Convert.ToBase64String(jpegBuffer, 0, jpegLength);
                    _webView.Dispatcher.BeginInvoke(new Action(() =>
                    {
                        try
                        {
                            if (_running && _webView.CoreWebView2 != null)
                            {
                                _webView.CoreWebView2.PostWebMessageAsString(message);
                                Interlocked.Increment(ref _deliveredFrames);
                            }
                        }
                        finally
                        {
                            lock (_sync) _postPending = false;
                        }
                    }));
                }
                catch (Exception exception)
                {
                    lock (_sync) _postPending = false;
                    _captureFailures++;
                    if (_captureFailures < 3) Thread.Sleep(500);
                    else
                    {
                        Post("capture-stalled:" + exception.Message);
                        Thread.Sleep(2000);
                    }
                }

                UpdateMeasuredFps();
                double remaining = 1000.0 / _fps - frameWatch.Elapsed.TotalMilliseconds;
                if (remaining > 2) Thread.Sleep((int)remaining - 1);
                else if (remaining > 0) Thread.Yield();
            }
        }

        private int CaptureFrame(CaptureRegion region)
        {
            // Reuse the capture surface and JPEG stream. Their size only changes
            // when the window moves to another display or is resized.
            int width = Math.Min(region.Width, 2560);
            int height = Math.Max(1, (int)Math.Round(region.Height * (double)width / region.Width));
            EnsureCaptureBuffer(width, height);
            IntPtr screen = GetDC(IntPtr.Zero), target = IntPtr.Zero;
            try
            {
                target = _captureGraphics.GetHdc();
                bool copied;
                if (width == region.Width && height == region.Height)
                    copied = BitBlt(target, 0, 0, width, height, screen, region.X, region.Y, 0x00CC0020);
                else
                {
                    SetStretchBltMode(target, 3); // COLORONCOLOR
                    copied = StretchBlt(target, 0, 0, width, height, screen, region.X, region.Y, region.Width, region.Height, 0x00CC0020);
                }
                if (!copied) throw new InvalidOperationException("桌面缩采失败");
            }
            finally
            {
                if (target != IntPtr.Zero) _captureGraphics.ReleaseHdc(target);
                ReleaseDC(IntPtr.Zero, screen);
            }
            _captureStream.Position = 0;
            _captureStream.SetLength(0);
            _captureBitmap.Save(_captureStream, _jpegEncoder, _encoderParameters);
            return (int)_captureStream.Length;
        }

        private void EnsureCaptureBuffer(int width, int height)
        {
            if (_captureBitmap != null && _captureWidth == width && _captureHeight == height) return;
            ReleaseCaptureBuffer();
            _captureBitmap = new Bitmap(width, height, System.Drawing.Imaging.PixelFormat.Format24bppRgb);
            _captureGraphics = Graphics.FromImage(_captureBitmap);
            _captureStream = new MemoryStream(width * height / 2);
            _captureWidth = width;
            _captureHeight = height;
        }

        private void ReleaseCaptureBuffer()
        {
            if (_captureGraphics != null) _captureGraphics.Dispose();
            if (_captureBitmap != null) _captureBitmap.Dispose();
            if (_captureStream != null) _captureStream.Dispose();
            _captureGraphics = null;
            _captureBitmap = null;
            _captureStream = null;
            _captureWidth = 0;
            _captureHeight = 0;
        }

        private void UpdateMeasuredFps()
        {
            double elapsed = _rateWatch.Elapsed.TotalSeconds;
            if (elapsed < 1) return;
            int delivered = Volatile.Read(ref _deliveredFrames);
            _measuredFps = (delivered - _lastRateFrames) / elapsed;
            _lastRateFrames = delivered;
            _rateWatch.Restart();
            int second = (int)(Stopwatch.GetTimestamp() / Stopwatch.Frequency);
            if (_running && second - _lastStatusSecond >= 2)
            {
                _lastStatusSecond = second;
                Notify("动态桌面捕获 · 目标 " + _fps + " FPS · 投递 " + _measuredFps.ToString("0.0", CultureInfo.InvariantCulture) + " FPS · 丢帧 " + _droppedFrames);
            }
        }

        private void WriteDebugFrame(byte[] jpeg, int length, CaptureRegion region)
        {
            if (_debugDirectory == null || (_frameCount != 1 && _frameCount % 15 != 0)) return;
            try
            {
                Directory.CreateDirectory(_debugDirectory);
                using (FileStream file = new FileStream(Path.Combine(_debugDirectory, "native-frame.jpg"), FileMode.Create, FileAccess.Write, FileShare.Read))
                    file.Write(jpeg, 0, length);
                string json = "{\"frameCount\":" + _frameCount + ",\"x\":" + region.X + ",\"y\":" + region.Y + ",\"width\":" + region.Width + ",\"height\":" + region.Height + ",\"targetFps\":" + _fps + ",\"actualFps\":" + _measuredFps.ToString("0.0", CultureInfo.InvariantCulture) + ",\"droppedFrames\":" + _droppedFrames + "}";
                File.WriteAllText(Path.Combine(_debugDirectory, "native-state.json"), json);
            }
            catch { }
        }

        private void Post(string message)
        {
            _webView.Dispatcher.BeginInvoke(new Action(() =>
            {
                if (_webView.CoreWebView2 != null) _webView.CoreWebView2.PostWebMessageAsString(message);
            }));
        }

        private void Notify(string message)
        {
            if (StatusChanged == null) return;
            _webView.Dispatcher.BeginInvoke(new Action(() => { if (StatusChanged != null) StatusChanged(message); }));
        }

        public void Dispose()
        {
            _disposed = true;
            _running = false;
            _wake.Set();
            _worker.Join(1500);
            _window.StateChanged -= OnWindowStateChanged;
            ReleaseCaptureBuffer();
            _wake.Dispose();
            _encoderParameters.Dispose();
        }

        [StructLayout(LayoutKind.Sequential)] private struct NativePoint { public int X; public int Y; }
        [StructLayout(LayoutKind.Sequential)] private struct NativeRect { public int Left; public int Top; public int Right; public int Bottom; }
        [DllImport("user32.dll")] private static extern bool GetClientRect(IntPtr hWnd, out NativeRect rect);
        [DllImport("user32.dll")] private static extern bool ClientToScreen(IntPtr hWnd, ref NativePoint point);
        [DllImport("user32.dll")] private static extern IntPtr GetDC(IntPtr hWnd);
        [DllImport("user32.dll")] private static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);
        [DllImport("gdi32.dll")] private static extern int SetStretchBltMode(IntPtr hdc, int mode);
        [DllImport("gdi32.dll")] private static extern bool BitBlt(IntPtr dest, int x, int y, int width, int height, IntPtr source, int sourceX, int sourceY, int operation);
        [DllImport("gdi32.dll")] private static extern bool StretchBlt(IntPtr dest, int x, int y, int width, int height, IntPtr source, int sourceX, int sourceY, int sourceWidth, int sourceHeight, int operation);
    }
}
