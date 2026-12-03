from pathlib import Path
import ctypes
from ctypes import wintypes
import json
import shutil
import subprocess
import time

root = Path(__file__).resolve().parents[1]
exe = root / "native" / "build" / "app" / "BAROS.exe"
userdata = exe.parent / "userdata"
state_path = userdata / "native-state.json"
frame_path = userdata / "native-frame.jpg"
preview_dir = root / "previews" / "native-viewport"
preview_dir.mkdir(parents=True, exist_ok=True)

user32 = ctypes.windll.user32
try:
    user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
except Exception:
    user32.SetProcessDPIAware()

class POINT(ctypes.Structure):
    _fields_ = [("x", wintypes.LONG), ("y", wintypes.LONG)]

class RECT(ctypes.Structure):
    _fields_ = [("left", wintypes.LONG), ("top", wintypes.LONG), ("right", wintypes.LONG), ("bottom", wintypes.LONG)]

class MONITORINFOEX(ctypes.Structure):
    _fields_ = [
        ("cbSize", wintypes.DWORD), ("rcMonitor", RECT), ("rcWork", RECT),
        ("dwFlags", wintypes.DWORD), ("szDevice", wintypes.WCHAR * 32)
    ]

MONITOR_ENUM_PROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HANDLE, wintypes.HDC, ctypes.POINTER(RECT), wintypes.LPARAM)
monitors = []
def monitor_callback(handle, hdc, rect, data):
    info = MONITORINFOEX()
    info.cbSize = ctypes.sizeof(MONITORINFOEX)
    if user32.GetMonitorInfoW(handle, ctypes.byref(info)):
        monitors.append({
            "device": info.szDevice,
            "primary": bool(info.dwFlags & 1),
            "work": [info.rcWork.left, info.rcWork.top, info.rcWork.right, info.rcWork.bottom]
        })
    return True

user32.EnumDisplayMonitors(None, None, MONITOR_ENUM_PROC(monitor_callback), 0)
monitors.sort(key=lambda item: not item["primary"])

user32.GetClientRect.argtypes = [wintypes.HWND, ctypes.POINTER(RECT)]
user32.GetClientRect.restype = wintypes.BOOL
user32.ClientToScreen.argtypes = [wintypes.HWND, ctypes.POINTER(POINT)]
user32.ClientToScreen.restype = wintypes.BOOL
user32.MoveWindow.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, wintypes.BOOL]
user32.MoveWindow.restype = wintypes.BOOL


def client_geometry(hwnd):
    rect = RECT()
    point = POINT(0, 0)
    if not user32.GetClientRect(hwnd, ctypes.byref(rect)) or not user32.ClientToScreen(hwnd, ctypes.byref(point)):
        raise RuntimeError("Unable to read native client geometry")
    return {"x": point.x, "y": point.y, "width": rect.right - rect.left, "height": rect.bottom - rect.top}


def read_state():
    if not state_path.exists():
        return None
    try:
        return json.loads(state_path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return None


def wait_for_geometry(hwnd, previous_frame=0, timeout=12):
    expected = client_geometry(hwnd)
    deadline = time.time() + timeout
    latest = None
    while time.time() < deadline:
        latest = read_state()
        if latest and latest.get("frameCount", 0) > previous_frame and all(abs(latest.get(key, -999999) - value) <= 2 for key, value in expected.items()):
            return expected, latest
        time.sleep(0.2)
    raise RuntimeError(f"Capture did not follow native viewport: expected={expected}, actual={latest}")


process = subprocess.Popen([str(exe), "--width=960", "--height=360", "--x=40", "--y=60", "--theme=liquid", "--debug"], cwd=str(exe.parent))
results = []
try:
    hwnd = 0
    deadline = time.time() + 20
    while time.time() < deadline:
        hwnd = user32.FindWindowW(None, "BAR/OS")
        if hwnd and read_state():
            break
        if process.poll() is not None:
            raise RuntimeError(f"BAROS exited early: {process.returncode}")
        time.sleep(0.25)
    if not hwnd:
        raise RuntimeError("BAROS window was not found")

    expected, state = wait_for_geometry(hwnd)
    results.append({"name": "primary-initial", "monitor": monitors[0] if monitors else None, "expected": expected, "state": state})
    shutil.copyfile(frame_path, preview_dir / "primary-initial.jpg")

    first = results[0]["state"]["frameCount"]
    user32.MoveWindow(hwnd, 360, 120, 1100, 400, True)
    expected, state = wait_for_geometry(hwnd, first)
    results.append({"name": "primary-moved", "monitor": monitors[0] if monitors else None, "expected": expected, "state": state})
    shutil.copyfile(frame_path, preview_dir / "primary-moved.jpg")

    if len(monitors) > 1:
        secondary = monitors[1]
        x, y, right, bottom = secondary["work"]
        width = min(1100, max(640, right - x - 120))
        height = min(400, max(240, bottom - y - 120))
        user32.MoveWindow(hwnd, x + 40, y + 40, width, height, True)
        expected, state = wait_for_geometry(hwnd, state["frameCount"])
        results.append({"name": "secondary-moved", "monitor": secondary, "expected": expected, "state": state})
        shutil.copyfile(frame_path, preview_dir / "secondary-moved.jpg")

    report = {
        "ok": len(results) >= 3 and all(item["state"]["frameCount"] > 0 for item in results),
        "monitorCount": len(monitors),
        "secondaryTested": len(monitors) > 1,
        "results": results
    }
    (preview_dir / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if not report["ok"]:
        raise RuntimeError("Native viewport validation failed")
finally:
    hwnd = user32.FindWindowW(None, "BAR/OS")
    if hwnd:
        user32.PostMessageW(hwnd, 0x0010, 0, 0)
    try:
        process.wait(timeout=8)
    except subprocess.TimeoutExpired:
        process.terminate()
        process.wait(timeout=5)
