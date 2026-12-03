using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

internal static class HidProbe
{
    private const uint DIGCF_PRESENT = 0x02;
    private const uint DIGCF_DEVICEINTERFACE = 0x10;
    private const uint GENERIC_READ = 0x80000000;
    private const uint FILE_SHARE_READ = 0x01;
    private const uint FILE_SHARE_WRITE = 0x02;
    private const uint OPEN_EXISTING = 3;
    private const uint INVALID_HANDLE = 0xFFFFFFFF;

    private static readonly Guid HidInterface =
        new Guid("4D1E55B2-F16F-11CF-88CB-001111000030");

    [StructLayout(LayoutKind.Sequential)]
    private struct SP_DEVICE_INTERFACE_DATA
    {
        public int cbSize;
        public Guid InterfaceClassGuid;
        public int Flags;
        public IntPtr Reserved;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct HIDD_ATTRIBUTES
    {
        public int Size;
        public ushort VendorID;
        public ushort ProductID;
        public ushort VersionNumber;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct HIDP_CAPS
    {
        public ushort Usage;
        public ushort UsagePage;
        public ushort InputReportByteLength;
        public ushort OutputReportByteLength;
        public ushort FeatureReportByteLength;
        [MarshalAs(UnmanagedType.ByValArray, SizeConst = 17)]
        public ushort[] Reserved;
        public ushort NumberLinkCollectionNodes;
        public ushort NumberInputButtonCaps;
        public ushort NumberInputValueCaps;
        public ushort NumberInputDataIndices;
        public ushort NumberOutputButtonCaps;
        public ushort NumberOutputValueCaps;
        public ushort NumberOutputDataIndices;
        public ushort NumberFeatureButtonCaps;
        public ushort NumberFeatureValueCaps;
        public ushort NumberFeatureDataIndices;
    }

    [DllImport("setupapi.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr SetupDiGetClassDevs(ref Guid classGuid, IntPtr enumerator, IntPtr parent, uint flags);

    [DllImport("setupapi.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern bool SetupDiEnumDeviceInterfaces(IntPtr deviceInfoSet, IntPtr deviceInfoData,
        ref Guid interfaceClassGuid, uint memberIndex, ref SP_DEVICE_INTERFACE_DATA deviceInterfaceData);

    [DllImport("setupapi.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern bool SetupDiGetDeviceInterfaceDetail(IntPtr deviceInfoSet,
        ref SP_DEVICE_INTERFACE_DATA deviceInterfaceData, IntPtr detail, uint detailSize,
        out uint requiredSize, IntPtr deviceInfoData);

    [DllImport("setupapi.dll", SetLastError = true)]
    private static extern bool SetupDiDestroyDeviceInfoList(IntPtr deviceInfoSet);

    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    private static extern IntPtr CreateFile(string fileName, uint desiredAccess, uint shareMode,
        IntPtr securityAttributes, uint creationDisposition, uint flagsAndAttributes, IntPtr templateFile);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr handle);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool ReadFile(IntPtr handle, byte[] buffer, int bytesToRead,
        out int bytesRead, IntPtr overlapped);

    [DllImport("hid.dll", SetLastError = true)]
    private static extern bool HidD_GetAttributes(IntPtr handle, ref HIDD_ATTRIBUTES attributes);

    [DllImport("hid.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool HidD_GetProductString(IntPtr handle, StringBuilder buffer, int bufferLength);

    [DllImport("hid.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool HidD_GetManufacturerString(IntPtr handle, StringBuilder buffer, int bufferLength);

    [DllImport("hid.dll", SetLastError = true)]
    private static extern bool HidD_GetPreparsedData(IntPtr handle, out IntPtr preparsedData);

    [DllImport("hid.dll", SetLastError = true)]
    private static extern bool HidD_FreePreparsedData(IntPtr preparsedData);

    [DllImport("hid.dll", SetLastError = true)]
    private static extern bool HidP_GetCaps(IntPtr preparsedData, ref HIDP_CAPS caps);

    [DllImport("hid.dll", SetLastError = true)]
    private static extern bool HidD_GetFeature(IntPtr handle, byte[] buffer, int bufferLength);

    private sealed class Device
    {
        public int Index;
        public string Path;
        public ushort Vid;
        public ushort Pid;
        public string Product;
        public string Manufacturer;
        public ushort UsagePage;
        public ushort Usage;
        public int InputLength;
        public int OutputLength;
        public int FeatureLength;
    }

    private static string Hex(byte[] buffer, int length)
    {
        StringBuilder sb = new StringBuilder(length * 3);
        for (int i = 0; i < length; i++)
        {
            if (i > 0) sb.Append(' ');
            sb.Append(buffer[i].ToString("X2", CultureInfo.InvariantCulture));
        }
        return sb.ToString();
    }

    private static string Ascii(byte[] buffer, int length)
    {
        StringBuilder sb = new StringBuilder(length);
        for (int i = 0; i < length; i++)
        {
            char c = (char)buffer[i];
            sb.Append(c >= 32 && c < 127 ? c : '.');
        }
        return sb.ToString();
    }

    private static List<Device> Enumerate()
    {
        List<Device> devices = new List<Device>();
        Guid guid = HidInterface;
        IntPtr set = SetupDiGetClassDevs(ref guid, IntPtr.Zero, IntPtr.Zero, DIGCF_PRESENT | DIGCF_DEVICEINTERFACE);
        if (set == new IntPtr(-1)) return devices;

        try
        {
            for (uint index = 0; ; index++)
            {
                SP_DEVICE_INTERFACE_DATA data = new SP_DEVICE_INTERFACE_DATA();
                data.cbSize = Marshal.SizeOf(typeof(SP_DEVICE_INTERFACE_DATA));
                if (!SetupDiEnumDeviceInterfaces(set, IntPtr.Zero, ref guid, index, ref data)) break;

                uint required;
                SetupDiGetDeviceInterfaceDetail(set, ref data, IntPtr.Zero, 0, out required, IntPtr.Zero);
                if (required == 0) continue;

                IntPtr detail = Marshal.AllocHGlobal((int)required);
                try
                {
                    int header = IntPtr.Size == 8 ? 8 : 6;
                    Marshal.WriteInt32(detail, header);
                    if (!SetupDiGetDeviceInterfaceDetail(set, ref data, detail, required, out required, IntPtr.Zero))
                        continue;
                    string path = Marshal.PtrToStringAuto(new IntPtr(detail.ToInt64() + 4));
                    if (string.IsNullOrEmpty(path)) continue;

                    Device device = new Device();
                    device.Index = devices.Count;
                    device.Path = path;

                    IntPtr handle = CreateFile(path, GENERIC_READ,
                        FILE_SHARE_READ | FILE_SHARE_WRITE, IntPtr.Zero, OPEN_EXISTING, 0, IntPtr.Zero);
                    if (handle == new IntPtr(-1))
                        handle = CreateFile(path, 0,
                            FILE_SHARE_READ | FILE_SHARE_WRITE, IntPtr.Zero, OPEN_EXISTING, 0, IntPtr.Zero);

                    if (handle != new IntPtr(-1))
                    {
                        HIDD_ATTRIBUTES attributes = new HIDD_ATTRIBUTES();
                        attributes.Size = Marshal.SizeOf(typeof(HIDD_ATTRIBUTES));
                        if (HidD_GetAttributes(handle, ref attributes))
                        {
                            device.Vid = attributes.VendorID;
                            device.Pid = attributes.ProductID;
                        }

                        StringBuilder product = new StringBuilder(256);
                        if (HidD_GetProductString(handle, product, 512)) device.Product = product.ToString();
                        StringBuilder manufacturer = new StringBuilder(256);
                        if (HidD_GetManufacturerString(handle, manufacturer, 512)) device.Manufacturer = manufacturer.ToString();

                        IntPtr preparsed;
                        if (HidD_GetPreparsedData(handle, out preparsed))
                        {
                            try
                            {
                                HIDP_CAPS caps = new HIDP_CAPS();
                                if (HidP_GetCaps(preparsed, ref caps))
                                {
                                    device.UsagePage = caps.UsagePage;
                                    device.Usage = caps.Usage;
                                    device.InputLength = caps.InputReportByteLength;
                                    device.OutputLength = caps.OutputReportByteLength;
                                    device.FeatureLength = caps.FeatureReportByteLength;
                                }
                            }
                            finally { HidD_FreePreparsedData(preparsed); }
                        }
                        CloseHandle(handle);
                    }

                    devices.Add(device);
                }
                finally { Marshal.FreeHGlobal(detail); }
            }
        }
        finally { SetupDiDestroyDeviceInfoList(set); }

        return devices;
    }

    private static void PrintList(List<Device> devices)
    {
        Console.WriteLine("HID 设备 {0} 个：", devices.Count);
        Console.WriteLine("{0,-3} {1,-6} {2,-6} {3,-5} {4,-5} {5,-22} {6}", "idx", "VID", "PID", "page", "use", "in/out/feat", "product");
        foreach (Device d in devices)
        {
            Console.WriteLine("{0,-3} 0x{1:X4} 0x{2:X4} 0x{3:X4} 0x{4:X4} {5,3}/{6,-3}/{7,-3} {8}",
                d.Index, d.Vid, d.Pid, d.UsagePage, d.Usage, d.InputLength, d.OutputLength, d.FeatureLength,
                string.IsNullOrEmpty(d.Product) ? "(no product string)" : d.Product);
            if (!string.IsNullOrEmpty(d.Manufacturer))
                Console.WriteLine("      manufacturer: {0}", d.Manufacturer);
        }
    }

    private static Device Select(List<Device> devices, string match, int index)
    {
        if (index >= 0)
        {
            if (index >= devices.Count) return null;
            return devices[index];
        }
        if (!string.IsNullOrEmpty(match))
        {
            string needle = match.ToLowerInvariant();
            foreach (Device d in devices)
            {
                string text = ((d.Product ?? "") + " " + (d.Manufacturer ?? "") + " " + d.Path).ToLowerInvariant();
                if (text.Contains(needle)) return d;
            }
            return null;
        }
        return null;
    }

    private static void DumpFeatures(IntPtr handle, int featureLength)
    {
        if (featureLength <= 0)
        {
            Console.WriteLine("该接口没有 feature report。");
            return;
        }
        Console.WriteLine("Feature reports（报告 ID 0–15，相同载荷合并）：");
        Dictionary<string, List<int>> groups = new Dictionary<string, List<int>>();
        for (int id = 0; id <= 15; id++)
        {
            byte[] buffer = new byte[Math.Max(featureLength, 2)];
            buffer[0] = (byte)id;
            if (!HidD_GetFeature(handle, buffer, buffer.Length)) continue;
            string key = Hex(buffer, buffer.Length).Substring(3);
            if (!groups.ContainsKey(key)) groups[key] = new List<int>();
            groups[key].Add(id);
        }
        if (groups.Count == 0)
        {
            Console.WriteLine("  （无数据）");
            return;
        }
        foreach (KeyValuePair<string, List<int>> group in groups)
        {
            byte[] payload = new byte[featureLength];
            payload[0] = (byte)group.Value[0];
            HidD_GetFeature(handle, payload, payload.Length);
            Console.WriteLine("  id={0}: {1}", string.Join(",", group.Value.ConvertAll(i => i.ToString()).ToArray()), Hex(payload, payload.Length));
            Console.WriteLine("      text: {0}", Ascii(payload, payload.Length));
        }
    }

    private static void ScanFeatures(IntPtr handle, int featureLength)
    {
        if (featureLength <= 0) return;
        Console.WriteLine("扫描 feature report id 0–255，只打印不同载荷：");
        Dictionary<string, List<int>> groups = new Dictionary<string, List<int>>();
        for (int id = 0; id <= 255; id++)
        {
            byte[] buffer = new byte[featureLength];
            buffer[0] = (byte)id;
            if (!HidD_GetFeature(handle, buffer, buffer.Length)) continue;
            string key = Hex(buffer, buffer.Length).Substring(3);
            if (!groups.ContainsKey(key)) groups[key] = new List<int>();
            groups[key].Add(id);
        }
        foreach (KeyValuePair<string, List<int>> group in groups)
        {
            byte[] payload = new byte[featureLength];
            payload[0] = (byte)group.Value[0];
            HidD_GetFeature(handle, payload, payload.Length);
            Console.WriteLine("  id={0}: {1}", string.Join(",", group.Value.ConvertAll(i => i.ToString()).ToArray()), Hex(payload, payload.Length));
            Console.WriteLine("      text: {0}", Ascii(payload, payload.Length));
        }
    }

    private static void PollFeature(IntPtr handle, int featureLength, int reportId, int durationSeconds, StreamWriter log)
    {
        if (featureLength <= 0)
        {
            Console.WriteLine("该接口没有 feature report，无法轮询。");
            return;
        }
        byte[] buffer = new byte[featureLength];
        string previous = null;
        DateTime end = DateTime.Now.AddSeconds(Math.Max(5, durationSeconds));
        Console.WriteLine("轮询 feature id={0}，每 500ms；现在去设备上切滤波器。", reportId);
        while (DateTime.Now < end)
        {
            Array.Clear(buffer, 0, buffer.Length);
            buffer[0] = (byte)reportId;
            if (HidD_GetFeature(handle, buffer, buffer.Length))
            {
                string hex = Hex(buffer, buffer.Length);
                if (hex != previous)
                {
                    Console.WriteLine("{0:HH:mm:ss.fff} id={1} {2}", DateTime.Now, reportId, hex);
                    Console.WriteLine("    text: {0}", Ascii(buffer, buffer.Length));
                    log.WriteLine(string.Format(CultureInfo.InvariantCulture,
                        "{{\"t\":\"{0:o}\",\"feature\":{1},\"hex\":\"{2}\"}}", DateTime.Now, reportId, hex));
                    log.Flush();
                    previous = hex;
                }
            }
            Thread.Sleep(500);
        }
    }

    private static void Watch(Device device, int durationSeconds, bool all, int pollId, bool scan, string outputPath)
    {
        IntPtr handle = CreateFile(device.Path, GENERIC_READ,
            FILE_SHARE_READ | FILE_SHARE_WRITE, IntPtr.Zero, OPEN_EXISTING, 0, IntPtr.Zero);
        if (handle == new IntPtr(-1))
            handle = CreateFile(device.Path, 0,
                FILE_SHARE_READ | FILE_SHARE_WRITE, IntPtr.Zero, OPEN_EXISTING, 0, IntPtr.Zero);
        if (handle == new IntPtr(-1))
        {
            Console.WriteLine("无法打开设备，错误码 {0}。试试以管理员运行。", Marshal.GetLastWin32Error());
            return;
        }

        StreamWriter log = new StreamWriter(outputPath, false, Encoding.UTF8);
        Console.WriteLine("监听 idx={0} {1}", device.Index, device.Product);
        Console.WriteLine("VID=0x{0:X4} PID=0x{1:X4} usage=0x{2:X4}/0x{3:X4} input={4} bytes",
            device.Vid, device.Pid, device.UsagePage, device.Usage, device.InputLength);
        Console.WriteLine("现在去切换滤波器；日志：{0}", outputPath);

        DumpFeatures(handle, device.FeatureLength);
        if (scan) ScanFeatures(handle, device.FeatureLength);
        if (pollId >= 0)
        {
            PollFeature(handle, device.FeatureLength, pollId, durationSeconds, log);
            log.Flush();
            log.Close();
            CloseHandle(handle);
            Environment.Exit(0);
        }
        if (device.InputLength <= 0)
        {
            Console.WriteLine("该接口没有 input report；已打印 feature，退出。");
            log.Flush();
            log.Close();
            CloseHandle(handle);
            Environment.Exit(0);
        }

        int length = Math.Max(device.InputLength, 8);
        Thread reader = new Thread(delegate()
        {
            byte[] buffer = new byte[length];
            byte[] previous = null;
            List<int> changedOffsets = new List<int>();
            while (true)
            {
                int read;
                if (!ReadFile(handle, buffer, buffer.Length, out read, IntPtr.Zero)) break;
                if (read <= 0) continue;

                bool changed = previous == null;
                int offset = -1;
                if (previous != null && previous.Length == read)
                {
                    for (int i = 0; i < read; i++)
                    {
                        if (previous[i] != buffer[i]) { changed = true; offset = i; break; }
                    }
                }
                else if (previous != null) changed = true;

                if (changed || all)
                {
                    string line = string.Format(CultureInfo.InvariantCulture, "{0:HH:mm:ss.fff} len={1} {2}",
                        DateTime.Now, read, Hex(buffer, read));
                    if (offset >= 0)
                    {
                        line += string.Format("   [first change @ {0}: {1:X2} -> {2:X2}]",
                            offset, previous[offset], buffer[offset]);
                        if (!changedOffsets.Contains(offset)) changedOffsets.Add(offset);
                    }
                    Console.WriteLine(line);
                    log.WriteLine(string.Format(CultureInfo.InvariantCulture,
                        "{{\"t\":\"{0:o}\",\"len\":{1},\"offset\":{2},\"hex\":\"{3}\"}}",
                        DateTime.Now, read, offset, Hex(buffer, read)));
                    log.Flush();
                }

                previous = new byte[read];
                Array.Copy(buffer, previous, read);
            }
            Console.WriteLine("读取结束。变化过的字节位置：{0}",
                changedOffsets.Count == 0 ? "无" : string.Join(", ", changedOffsets.ConvertAll(i => i.ToString()).ToArray()));
        });
        reader.IsBackground = true;
        reader.Start();

        Thread.Sleep(Math.Max(5, durationSeconds) * 1000);
        log.Flush();
        log.Close();
        CloseHandle(handle);
        Console.WriteLine("监听结束。");
        Environment.Exit(0);
    }

    private static int Main(string[] args)
    {
        bool list = false;
        bool watch = false;
        bool all = false;
        bool scan = false;
        string match = null;
        string output = null;
        int index = -1;
        int duration = 60;
        int pollId = -1;

        for (int i = 0; i < args.Length; i++)
        {
            string a = args[i];
            if (a == "--list") list = true;
            else if (a == "--watch") watch = true;
            else if (a == "--all") all = true;
            else if (a == "--scan") scan = true;
            else if (a == "--poll") pollId = 0;
            else if (a == "--id" && i + 1 < args.Length) int.TryParse(args[++i], out pollId);
            else if (a == "--match" && i + 1 < args.Length) match = args[++i];
            else if (a == "--index" && i + 1 < args.Length) int.TryParse(args[++i], out index);
            else if (a == "--duration" && i + 1 < args.Length) int.TryParse(args[++i], out duration);
            else if (a == "--out" && i + 1 < args.Length) output = args[++i];
            else if (a == "--help" || a == "-h")
            {
                Console.WriteLine("HidProbe --list | --watch --index N | --poll --index N [--id 0] [--scan] [--duration 60]");
                return 0;
            }
        }

        List<Device> devices = Enumerate();
        if (list || (!watch && pollId < 0 && index < 0 && string.IsNullOrEmpty(match)))
        {
            PrintList(devices);
            Console.WriteLine();
            Console.WriteLine("用法：--watch --index N  或  --poll --index N --duration 60");
            return 0;
        }

        if (string.IsNullOrEmpty(output))
            output = "hid-probe-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".jsonl";

        Device device = Select(devices, match, index);
        if (device == null)
        {
            Console.WriteLine("没有找到匹配的设备。先跑 --list 看索引。");
            PrintList(devices);
            return 2;
        }

        Watch(device, duration, all, pollId, scan, output);
        return 0;
    }
}
