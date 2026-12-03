using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Management;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;
using LibreHardwareMonitor.Hardware;
using Microsoft.Web.WebView2.Wpf;

namespace BarOS
{
    public sealed class SystemMonitor : IDisposable
    {
        private sealed class ProcessSample
        {
            public TimeSpan Cpu;
            public DateTime Time;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct MemoryStatus
        {
            public uint Length;
            public uint MemoryLoad;
            public ulong TotalPhysical;
            public ulong AvailablePhysical;
            public ulong TotalPageFile;
            public ulong AvailablePageFile;
            public ulong TotalVirtual;
            public ulong AvailableVirtual;
            public ulong AvailableExtendedVirtual;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct TcpRow
        {
            public uint State;
            public uint LocalAddress;
            public uint LocalPort;
            public uint RemoteAddress;
            public uint RemotePort;
            public uint ProcessId;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct Tcp6Row
        {
            [MarshalAs(UnmanagedType.ByValArray, SizeConst = 16)] public byte[] LocalAddress;
            public uint LocalScope;
            public uint LocalPort;
            [MarshalAs(UnmanagedType.ByValArray, SizeConst = 16)] public byte[] RemoteAddress;
            public uint RemoteScope;
            public uint RemotePort;
            public uint State;
            public uint ProcessId;
        }

        private readonly WebView2 _webView;
        private readonly string _debugDirectory;
        private readonly Thread _worker;
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer();
        private readonly Dictionary<int, ProcessSample> _processSamples = new Dictionary<int, ProcessSample>();
        private readonly List<IHardware> _hardware = new List<IHardware>();
        private PerformanceCounter _cpuTotal;
        private PerformanceCounter _cpuPerformance;
        private PerformanceCounter[] _coreCounters = new PerformanceCounter[0];
        private PerformanceCounter _diskRead;
        private PerformanceCounter _diskWrite;
        private PerformanceCounter _diskQueue;
        private readonly Dictionary<string, PerformanceCounter> _driveRead = new Dictionary<string, PerformanceCounter>();
        private readonly Dictionary<string, PerformanceCounter> _driveWrite = new Dictionary<string, PerformanceCounter>();
        private double _maxClockMHz;
        private Computer _computer;
        private volatile bool _disposed;
        private long _lastNetworkReceived;
        private long _lastNetworkSent;
        private DateTime _lastNetworkTime;
        private string _hardwareError;

        public SystemMonitor(WebView2 webView, string debugDirectory)
        {
            _webView = webView;
            _debugDirectory = debugDirectory;
            _worker = new Thread(Run);
            _worker.IsBackground = true;
            _worker.Name = "BAR/OS system monitor";
            _worker.Start();
        }

        private void Run()
        {
            try { InitializeCounters(); } catch (Exception exception) { _hardwareError = exception.Message; }
            try { InitializeHardware(); } catch (Exception exception) { _hardwareError = exception.Message; }
            try { InitializeDisk(); } catch { }
            while (!_disposed)
            {
                try
                {
                    string payload = _json.Serialize(Collect());
                    if (_debugDirectory != null)
                    {
                        Directory.CreateDirectory(_debugDirectory);
                        File.WriteAllText(Path.Combine(_debugDirectory, "native-metrics.json"), payload);
                        WriteSensorDebug();
                    }
                    _webView.Dispatcher.BeginInvoke(new Action(() =>
                    {
                        if (!_disposed && _webView.CoreWebView2 != null) _webView.CoreWebView2.PostWebMessageAsString("metrics:" + payload);
                    }));
                }
                catch { }
                for (int i = 0; i < 20 && !_disposed; i++) Thread.Sleep(50);
            }
        }

        private void InitializeCounters()
        {
            _cpuTotal = new PerformanceCounter("Processor", "% Processor Time", "_Total", true);
            _coreCounters = new PerformanceCounter[Environment.ProcessorCount];
            for (int i = 0; i < _coreCounters.Length; i++) _coreCounters[i] = new PerformanceCounter("Processor", "% Processor Time", i.ToString(CultureInfo.InvariantCulture), true);
            _cpuTotal.NextValue();
            foreach (PerformanceCounter counter in _coreCounters) counter.NextValue();
            try
            {
                _cpuPerformance = new PerformanceCounter("Processor Information", "% Processor Performance", "_Total", true);
                _cpuPerformance.NextValue();
            }
            catch
            {
                if (_cpuPerformance != null) _cpuPerformance.Dispose();
                _cpuPerformance = null;
            }
            try
            {
                using (ManagementObjectSearcher searcher = new ManagementObjectSearcher("SELECT MaxClockSpeed FROM Win32_Processor"))
                {
                    foreach (ManagementObject item in searcher.Get())
                    {
                        object value = item["MaxClockSpeed"];
                        if (value != null) _maxClockMHz = Convert.ToDouble(value, CultureInfo.InvariantCulture);
                        if (_maxClockMHz > 0) break;
                    }
                }
            }
            catch { _maxClockMHz = 0; }
        }

        private void InitializeHardware()
        {
            _computer = new Computer { IsCpuEnabled = true, IsGpuEnabled = true, IsMemoryEnabled = true };
            _computer.Open();
            AddHardware(_computer.Hardware);
        }

        private void AddHardware(IEnumerable<IHardware> hardware)
        {
            foreach (IHardware item in hardware)
            {
                _hardware.Add(item);
                AddHardware(item.SubHardware);
            }
        }

        private Dictionary<string, object> Collect()
        {
            DateTime now = DateTime.UtcNow;
            Dictionary<int, int> connections = ReadTcpConnections();
            List<Dictionary<string, object>> processes = CollectProcesses(now, connections);
            UpdateHardware();
            Dictionary<string, object> cpu = CollectCpu();
            Dictionary<string, object> gpu = CollectGpu();
            Dictionary<string, object> memory = CollectMemory();
            Dictionary<string, object> network = CollectNetwork(now);
            Dictionary<string, object> result = new Dictionary<string, object>
            {
                { "source", "native" },
                { "timestamp", now.ToString("o", CultureInfo.InvariantCulture) },
                { "hardwareError", _hardwareError },
                { "cpu", cpu },
                { "gpu", gpu },
                { "memory", memory },
                { "network", network },
                { "processes", processes }
            };
            try
            {
                Dictionary<string, object> disk = CollectDisk();
                result["drives"] = disk["drives"];
                result["disk"] = disk["disk"];
            }
            catch
            {
                result["drives"] = new List<object>();
            }
            return result;
        }

        private void InitializeDisk()
        {
            _diskRead = OpenCounter("LogicalDisk", "Disk Read Bytes/sec", "_Total");
            _diskWrite = OpenCounter("LogicalDisk", "Disk Write Bytes/sec", "_Total");
            _diskQueue = OpenCounter("LogicalDisk", "Current Disk Queue Length", "_Total");
        }

        private static PerformanceCounter OpenCounter(string category, string name, string instance)
        {
            try
            {
                PerformanceCounter counter = new PerformanceCounter(category, name, instance, true);
                counter.NextValue();
                return counter;
            }
            catch { return null; }
        }

        private static double? CounterValue(PerformanceCounter counter)
        {
            if (counter == null) return null;
            try
            {
                float value = counter.NextValue();
                if (float.IsNaN(value) || float.IsInfinity(value) || value < 0) return null;
                return (double)value;
            }
            catch { return null; }
        }

        private double? DriveRate(string instance, bool read)
        {
            Dictionary<string, PerformanceCounter> table = read ? _driveRead : _driveWrite;
            string counterName = read ? "Disk Read Bytes/sec" : "Disk Write Bytes/sec";
            PerformanceCounter counter;
            if (!table.TryGetValue(instance, out counter))
            {
                counter = OpenCounter("LogicalDisk", counterName, instance);
                if (counter == null) return null;
                table[instance] = counter;
                return null;
            }
            return CounterValue(counter);
        }

        private Dictionary<string, object> CollectDisk()
        {
            List<Dictionary<string, object>> drives = new List<Dictionary<string, object>>();
            string systemRoot = "";
            try { systemRoot = Path.GetPathRoot(Environment.SystemDirectory) ?? ""; } catch { }
            foreach (DriveInfo drive in DriveInfo.GetDrives())
            {
                try
                {
                    if (drive.DriveType != DriveType.Fixed || !drive.IsReady) continue;
                    string root = drive.Name;
                    string name = root.TrimEnd('\\');
                    bool system = systemRoot.Length > 0 && string.Equals(root, systemRoot, StringComparison.OrdinalIgnoreCase);
                    string label = system ? "系统" : drive.VolumeLabel;
                    if (string.IsNullOrWhiteSpace(label)) label = "本地磁盘";
                    double? read = DriveRate(name, true);
                    double? write = DriveRate(name, false);
                    Dictionary<string, object> row = new Dictionary<string, object>();
                    row["name"] = name;
                    row["label"] = label.Trim();
                    row["total"] = drive.TotalSize;
                    row["free"] = drive.AvailableFreeSpace;
                    row["readBps"] = read.HasValue ? (object)read.Value : null;
                    row["writeBps"] = write.HasValue ? (object)write.Value : null;
                    row["ready"] = true;
                    drives.Add(row);
                }
                catch { }
            }
            Dictionary<string, object> disk = new Dictionary<string, object>();
            disk["readBps"] = _diskRead == null ? null : (object)CounterValue(_diskRead);
            disk["writeBps"] = _diskWrite == null ? null : (object)CounterValue(_diskWrite);
            double? queue = CounterValue(_diskQueue);
            if (queue.HasValue) disk["queue"] = queue.Value;
            return new Dictionary<string, object> { { "drives", drives }, { "disk", disk } };
        }

        private double? EstimateCpuClockGHz()
        {
            if (_cpuPerformance == null || _maxClockMHz <= 0) return null;
            try
            {
                float performance = _cpuPerformance.NextValue();
                if (float.IsNaN(performance) || float.IsInfinity(performance) || performance <= 0) return null;
                return _maxClockMHz * performance / 100000.0;
            }
            catch { return null; }
        }

        private Dictionary<string, object> CollectCpu()
        {
            List<Dictionary<string, object>> cores = new List<Dictionary<string, object>>();
            for (int i = 0; i < _coreCounters.Length; i++)
            {
                float load = NextValue(_coreCounters[i]);
                cores.Add(new Dictionary<string, object> { { "index", i + 1 }, { "load", Clamp(load) } });
            }
            IHardware hardware = _hardware.FirstOrDefault(item => item.HardwareType == HardwareType.Cpu);
            float? temperature = PreferredSensor(hardware, SensorType.Temperature, "CPU Package", "Package", "Core Average", "Core Max");
            float? power = PreferredSensor(hardware, SensorType.Power, "CPU Package", "Package");
            List<float> clocks = Sensors(hardware, SensorType.Clock).Where(sensor => sensor.Name.IndexOf("Core", StringComparison.OrdinalIgnoreCase) >= 0).Select(sensor => sensor.Value).Where(value => value.HasValue).Select(value => value.Value).ToList();
            double? clock = clocks.Count > 0 ? clocks.Average() / 1000.0 : EstimateCpuClockGHz();
            return new Dictionary<string, object>
            {
                { "name", hardware != null ? hardware.Name : "CPU" },
                { "load", _cpuTotal != null ? (float?)Clamp(_cpuTotal.NextValue()) : null },
                { "temperature", temperature },
                { "clockGHz", clock },
                { "clockSource", clocks.Count > 0 ? "LibreHardwareMonitor" : clock.HasValue ? "Windows performance counter" : "unavailable" },
                { "power", power },
                { "cores", cores }
            };
        }

        private Dictionary<string, object> CollectGpu()
        {
            IHardware hardware = _hardware.FirstOrDefault(item => item.HardwareType == HardwareType.GpuNvidia || item.HardwareType == HardwareType.GpuAmd || item.HardwareType == HardwareType.GpuIntel);
            float? used = PreferredSensor(hardware, SensorType.SmallData, "GPU Memory Used", "Memory Used") ?? PreferredSensor(hardware, SensorType.Data, "GPU Memory Used", "Memory Used");
            float? total = PreferredSensor(hardware, SensorType.SmallData, "GPU Memory Total", "Memory Total") ?? PreferredSensor(hardware, SensorType.Data, "GPU Memory Total", "Memory Total");
            if (!total.HasValue)
            {
                float? free = PreferredSensor(hardware, SensorType.SmallData, "GPU Memory Free", "Memory Free") ?? PreferredSensor(hardware, SensorType.Data, "GPU Memory Free", "Memory Free");
                if (used.HasValue && free.HasValue) total = used + free;
            }
            return new Dictionary<string, object>
            {
                { "name", hardware != null ? hardware.Name : "GPU" },
                { "load", PreferredSensor(hardware, SensorType.Load, "GPU Core", "D3D 3D") },
                { "temperature", PreferredSensor(hardware, SensorType.Temperature, "GPU Core", "GPU Hot Spot") },
                { "power", PreferredSensor(hardware, SensorType.Power, "GPU Power", "GPU Package") },
                { "fanRpm", PreferredSensor(hardware, SensorType.Fan, "GPU", "Fan") },
                { "memoryUsedGB", used / 1024 },
                { "memoryTotalGB", total / 1024 }
            };
        }

        private Dictionary<string, object> CollectMemory()
        {
            MemoryStatus status = new MemoryStatus { Length = (uint)Marshal.SizeOf(typeof(MemoryStatus)) };
            if (!GlobalMemoryStatusEx(ref status)) return new Dictionary<string, object>();
            double total = status.TotalPhysical / 1073741824.0;
            double available = status.AvailablePhysical / 1073741824.0;
            return new Dictionary<string, object>
            {
                { "totalGB", total },
                { "availableGB", available },
                { "usedGB", total - available },
                { "load", (double)status.MemoryLoad },
                { "commitUsedGB", (status.TotalPageFile - status.AvailablePageFile) / 1073741824.0 },
                { "commitTotalGB", status.TotalPageFile / 1073741824.0 }
            };
        }

        private Dictionary<string, object> CollectNetwork(DateTime now)
        {
            long received = 0;
            long sent = 0;
            foreach (NetworkInterface adapter in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (adapter.OperationalStatus != OperationalStatus.Up || adapter.NetworkInterfaceType == NetworkInterfaceType.Loopback || adapter.NetworkInterfaceType == NetworkInterfaceType.Tunnel) continue;
                IPInterfaceStatistics statistics = adapter.GetIPStatistics();
                received += statistics.BytesReceived;
                sent += statistics.BytesSent;
            }
            double seconds = (now - _lastNetworkTime).TotalSeconds;
            double down = 0;
            double up = 0;
            if (_lastNetworkTime != DateTime.MinValue && seconds > 0)
            {
                down = Math.Max(0, received - _lastNetworkReceived) / 1048576.0 / seconds;
                up = Math.Max(0, sent - _lastNetworkSent) / 1048576.0 / seconds;
            }
            _lastNetworkReceived = received;
            _lastNetworkSent = sent;
            _lastNetworkTime = now;
            return new Dictionary<string, object> { { "downMBps", down }, { "upMBps", up } };
        }

        private List<Dictionary<string, object>> CollectProcesses(DateTime now, Dictionary<int, int> connections)
        {
            Dictionary<string, Dictionary<string, object>> grouped = new Dictionary<string, Dictionary<string, object>>(StringComparer.OrdinalIgnoreCase);
            HashSet<int> alive = new HashSet<int>();
            foreach (Process process in Process.GetProcesses())
            {
                using (process)
                {
                    try
                    {
                        alive.Add(process.Id);
                        TimeSpan cpu = process.TotalProcessorTime;
                        double load = 0;
                        ProcessSample previous;
                        if (_processSamples.TryGetValue(process.Id, out previous))
                        {
                            double elapsed = (now - previous.Time).TotalMilliseconds;
                            if (elapsed > 0) load = Math.Max(0, (cpu - previous.Cpu).TotalMilliseconds / elapsed * 100 / Environment.ProcessorCount);
                        }
                        _processSamples[process.Id] = new ProcessSample { Cpu = cpu, Time = now };
                        string name = FriendlyProcessName(process.ProcessName);
                        Dictionary<string, object> row;
                        if (!grouped.TryGetValue(name, out row))
                        {
                            row = new Dictionary<string, object> { { "name", name }, { "processName", process.ProcessName }, { "cpu", 0.0 }, { "memoryMB", 0.0 }, { "connections", 0 } };
                            grouped[name] = row;
                        }
                        row["cpu"] = (double)row["cpu"] + load;
                        row["memoryMB"] = (double)row["memoryMB"] + process.WorkingSet64 / 1048576.0;
                        int count;
                        if (connections.TryGetValue(process.Id, out count)) row["connections"] = (int)row["connections"] + count;
                    }
                    catch { }
                }
            }
            foreach (int id in _processSamples.Keys.Where(id => !alive.Contains(id)).ToList()) _processSamples.Remove(id);
            return grouped.Values.OrderByDescending(row => (double)row["memoryMB"]).Take(200).ToList();
        }

        private static string FriendlyProcessName(string name)
        {
            if (name.Equals("QQMusic", StringComparison.OrdinalIgnoreCase)) return "QQ音乐";
            if (name.Equals("WeChat", StringComparison.OrdinalIgnoreCase) || name.Equals("Weixin", StringComparison.OrdinalIgnoreCase) || name.Equals("WeChatAppEx", StringComparison.OrdinalIgnoreCase)) return "微信";
            if (name.Equals("WXWork", StringComparison.OrdinalIgnoreCase)) return "企业微信";
            if (name.Equals("blender", StringComparison.OrdinalIgnoreCase)) return "Blender";
            if (name.Equals("Tabbit Browser", StringComparison.OrdinalIgnoreCase)) return "Tabbit";
            if (name.Equals("chrome", StringComparison.OrdinalIgnoreCase)) return "Chrome";
            return name;
        }

        private void UpdateHardware()
        {
            foreach (IHardware hardware in _hardware)
            {
                try { hardware.Update(); } catch { }
            }
        }

        private void WriteSensorDebug()
        {
            List<Dictionary<string, object>> hardwareRows = new List<Dictionary<string, object>>();
            foreach (IHardware hardware in _hardware)
            {
                try
                {
                    List<Dictionary<string, object>> sensors = hardware.Sensors.Select(sensor => new Dictionary<string, object> {
                        { "name", sensor.Name }, { "type", sensor.SensorType.ToString() }, { "value", sensor.Value }
                    }).ToList();
                    hardwareRows.Add(new Dictionary<string, object> {
                        { "name", hardware.Name }, { "type", hardware.HardwareType.ToString() }, { "sensors", sensors }
                    });
                }
                catch { }
            }
            string payload = _json.Serialize(new Dictionary<string, object> {
                { "timestamp", DateTimeOffset.Now.ToString("o") }, { "hardware", hardwareRows }
            });
            File.WriteAllText(Path.Combine(_debugDirectory, "native-sensors.json"), payload);
        }

        private static IEnumerable<ISensor> Sensors(IHardware hardware, SensorType type)
        {
            return hardware == null ? Enumerable.Empty<ISensor>() : hardware.Sensors.Where(sensor => sensor.SensorType == type && sensor.Value.HasValue);
        }

        private static float? PreferredSensor(IHardware hardware, SensorType type, params string[] names)
        {
            List<ISensor> sensors = Sensors(hardware, type).ToList();
            foreach (string name in names)
            {
                ISensor match = sensors.FirstOrDefault(sensor => sensor.Name.IndexOf(name, StringComparison.OrdinalIgnoreCase) >= 0);
                if (match != null) return match.Value;
            }
            return sensors.Count > 0 ? sensors[0].Value : (float?)null;
        }

        private static float NextValue(PerformanceCounter counter)
        {
            try { return counter.NextValue(); } catch { return 0; }
        }

        private static float Clamp(float value) { return Math.Max(0, Math.Min(100, value)); }

        private static Dictionary<int, int> ReadTcpConnections()
        {
            Dictionary<int, int> rows = new Dictionary<int, int>();
            ReadTcpTable(2, Marshal.SizeOf(typeof(TcpRow)), pointer =>
            {
                TcpRow row = (TcpRow)Marshal.PtrToStructure(pointer, typeof(TcpRow));
                if (row.State == 5) Increment(rows, (int)row.ProcessId);
            });
            ReadTcpTable(23, Marshal.SizeOf(typeof(Tcp6Row)), pointer =>
            {
                Tcp6Row row = (Tcp6Row)Marshal.PtrToStructure(pointer, typeof(Tcp6Row));
                if (row.State == 5) Increment(rows, (int)row.ProcessId);
            });
            return rows;
        }

        private delegate void RowReader(IntPtr pointer);

        private static void ReadTcpTable(int family, int rowSize, RowReader reader)
        {
            int size = 0;
            GetExtendedTcpTable(IntPtr.Zero, ref size, false, family, 5);
            if (size <= 0) return;
            IntPtr buffer = Marshal.AllocHGlobal(size);
            try
            {
                if (GetExtendedTcpTable(buffer, ref size, false, family, 5) != 0) return;
                int count = Marshal.ReadInt32(buffer);
                IntPtr row = new IntPtr(buffer.ToInt64() + 4);
                for (int i = 0; i < count; i++)
                {
                    reader(row);
                    row = new IntPtr(row.ToInt64() + rowSize);
                }
            }
            finally { Marshal.FreeHGlobal(buffer); }
        }

        private static void Increment(Dictionary<int, int> rows, int processId)
        {
            if (!rows.ContainsKey(processId)) rows[processId] = 0;
            rows[processId]++;
        }

        public void Dispose()
        {
            _disposed = true;
            if (_computer != null) _computer.Close();
            if (_cpuTotal != null) _cpuTotal.Dispose();
            if (_cpuPerformance != null) _cpuPerformance.Dispose();
            foreach (PerformanceCounter counter in _coreCounters) counter.Dispose();
            if (_diskRead != null) _diskRead.Dispose();
            if (_diskWrite != null) _diskWrite.Dispose();
            if (_diskQueue != null) _diskQueue.Dispose();
            foreach (PerformanceCounter counter in _driveRead.Values) counter.Dispose();
            foreach (PerformanceCounter counter in _driveWrite.Values) counter.Dispose();
        }

        [DllImport("kernel32.dll", SetLastError = true)] private static extern bool GlobalMemoryStatusEx(ref MemoryStatus buffer);
        [DllImport("iphlpapi.dll")] private static extern uint GetExtendedTcpTable(IntPtr table, ref int size, bool sort, int ipVersion, int tableClass);
    }
}
