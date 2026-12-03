from pathlib import Path
import ctypes
from ctypes import wintypes
import json
import subprocess
import time

root = Path(__file__).resolve().parents[1]
exe = root / "native" / "build" / "app" / "BAROS.exe"
user32 = ctypes.windll.user32
user32.SetProcessDPIAware()
process = subprocess.Popen([str(exe), "--width=1000", "--height=350", "--x=80", "--y=80", "--theme=liquid", "--debug"], cwd=str(exe.parent))

def bounds():
    rect = wintypes.RECT()
    if not user32.GetWindowRect(hwnd, ctypes.byref(rect)): raise RuntimeError("GetWindowRect failed")
    return (rect.left, rect.top, rect.right, rect.bottom)

def key(code, down=True): user32.keybd_event(code, 0, 0 if down else 2, 0)
def shortcut(letter):
    key(0x11); key(letter); key(letter, False); key(0x11, False)
def left_click(x, y):
    user32.SetCursorPos(x, y)
    user32.mouse_event(0x02, 0, 0, 0, 0)
    user32.mouse_event(0x04, 0, 0, 0, 0)
def focus_window():
    user32.ShowWindow(hwnd, 9)
    user32.BringWindowToTop(hwnd)
    user32.SetForegroundWindow(hwnd)
    rect = bounds()
    left_click(rect[0] + 500, rect[1] + 80)
    time.sleep(.5)

hwnd = None
try:
    time.sleep(8)
    @ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)
    def enum_window(candidate, _):
        global hwnd
        pid = wintypes.DWORD(); user32.GetWindowThreadProcessId(candidate, ctypes.byref(pid))
        if pid.value == process.pid and user32.IsWindowVisible(candidate): hwnd = candidate; return False
        return True
    user32.EnumWindows(enum_window, 0)
    if not hwnd: raise RuntimeError("BAROS window not found")
    initial = bounds()
    focus_window()
    shortcut(ord('F')); time.sleep(2); maximized = bounds()
    focus_window()
    shortcut(ord('F')); time.sleep(2); restored = bounds()
    focus_window()
    shortcut(ord('M')); time.sleep(2); minimized = bool(user32.IsIconic(hwnd))
    focus_window(); time.sleep(1)
    before_drag = bounds()
    x, y = before_drag[0] + 120, before_drag[1] + 80
    user32.SetCursorPos(x, y); user32.mouse_event(0x08, 0, 0, 0, 0); time.sleep(.3)
    user32.SetCursorPos(x + 160, y + 90); time.sleep(1)
    user32.mouse_event(0x10, 0, 0, 0, 0); time.sleep(1)
    after_drag = bounds()
    delta = (after_drag[0] - before_drag[0], after_drag[1] - before_drag[1])
    result = {
        "initial": initial, "maximized": maximized, "restored": restored,
        "fullscreenExpanded": maximized[2] - maximized[0] > initial[2] - initial[0],
        "restoredSize": restored == initial, "minimized": minimized,
        "rightDragDelta": delta,
        "rightDragMoved": abs(delta[0]) >= 100 and abs(delta[1]) >= 50,
    }
    result["ok"] = result["fullscreenExpanded"] and result["restoredSize"] and minimized and result["rightDragMoved"]
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if not result["ok"]: raise RuntimeError("Native window interaction validation failed")
finally:
    if hwnd: user32.PostMessageW(hwnd, 0x0010, 0, 0)
    try: process.wait(timeout=8)
    except subprocess.TimeoutExpired: process.terminate(); process.wait(timeout=5)
