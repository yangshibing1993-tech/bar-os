from pathlib import Path
import ctypes
from ctypes import wintypes
import hashlib
import json
import subprocess
import time

root = Path(__file__).resolve().parents[1]
exe = root / "native" / "build" / "app" / "BAROS.exe"
userdata = exe.parent / "userdata"
state_path = userdata / "native-state.json"
frame_path = userdata / "native-frame.jpg"
output = root / "previews" / "native-fullscreen"
output.mkdir(parents=True, exist_ok=True)
user32 = ctypes.windll.user32
try:
    user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
except Exception:
    user32.SetProcessDPIAware()

process = subprocess.Popen([str(exe), "--width=1000", "--height=360", "--x=650", "--y=2210", "--theme=liquid", "--debug"], cwd=str(exe.parent))
hwnd = None

def read_state():
    try:
        return json.loads(state_path.read_text(encoding="utf-8"))
    except Exception:
        return None

def sample(name, seconds=6):
    rows = []
    deadline = time.time() + seconds
    last_frame = -1
    while time.time() < deadline:
        state = read_state()
        if state and state.get("frameCount") != last_frame:
            last_frame = state["frameCount"]
            data = frame_path.read_bytes()
            rows.append({"frameCount": last_frame, "hash": hashlib.sha256(data).hexdigest(), "actualFps": state.get("actualFps"), "width": state.get("width"), "height": state.get("height")})
            (output / f"{name}-{last_frame}.jpg").write_bytes(data)
        time.sleep(.12)
    return rows

def key(code, down=True):
    user32.keybd_event(code, 0, 0 if down else 2, 0)

def shortcut(letter):
    key(0x11); key(letter); key(letter, False); key(0x11, False)

def focus_window():
    user32.ShowWindow(hwnd, 9)
    user32.BringWindowToTop(hwnd)
    user32.SetForegroundWindow(hwnd)
    rect = wintypes.RECT()
    user32.GetWindowRect(hwnd, ctypes.byref(rect))
    user32.SetCursorPos(rect.left + 400, rect.top + 70)
    user32.mouse_event(0x02, 0, 0, 0, 0)
    user32.mouse_event(0x04, 0, 0, 0, 0)
    time.sleep(.4)

try:
    deadline = time.time() + 20
    while time.time() < deadline:
        if not hwnd:
            @ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)
            def enum_window(candidate, _):
                global hwnd
                pid = wintypes.DWORD()
                user32.GetWindowThreadProcessId(candidate, ctypes.byref(pid))
                if pid.value == process.pid and user32.IsWindowVisible(candidate):
                    hwnd = candidate
                    return False
                return True
            user32.EnumWindows(enum_window, 0)
        if hwnd and read_state():
            break
        time.sleep(.25)
    if not hwnd:
        raise RuntimeError("BAROS window not found")
    focus_window()
    normal = sample("normal")
    focus_window()
    shortcut(ord("F"))
    time.sleep(2)
    fullscreen = sample("fullscreen")
    normal_hashes = {row["hash"] for row in normal}
    fullscreen_hashes = {row["hash"] for row in fullscreen}
    result = {
        "normal": normal,
        "fullscreen": fullscreen,
        "normalUniqueFrames": len(normal_hashes),
        "fullscreenUniqueFrames": len(fullscreen_hashes),
        "normalAdvanced": len(normal) >= 2 and normal[-1]["frameCount"] > normal[0]["frameCount"],
        "fullscreenAdvanced": len(fullscreen) >= 2 and fullscreen[-1]["frameCount"] > fullscreen[0]["frameCount"],
        "fullscreenEntered": bool(normal and fullscreen and (fullscreen[-1]["width"] > normal[-1]["width"] or fullscreen[-1]["height"] > normal[-1]["height"])),
    }
    result["wallpaperFrozenOnFullscreen"] = result["fullscreenAdvanced"] and len(fullscreen) >= 3 and len(fullscreen_hashes) == 1
    result["ok"] = result["normalAdvanced"] and result["fullscreenAdvanced"] and result["fullscreenEntered"] and len(normal_hashes) > 1 and len(fullscreen_hashes) > 1
    (output / "report.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))
finally:
    if hwnd:
        user32.PostMessageW(hwnd, 0x0010, 0, 0)
    try:
        process.wait(timeout=8)
    except subprocess.TimeoutExpired:
        process.terminate()
        process.wait(timeout=5)
