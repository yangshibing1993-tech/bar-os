import ctypes
from ctypes import wintypes
import json
import math
import time

user32 = ctypes.windll.user32
kernel32 = ctypes.windll.kernel32

class POINT(ctypes.Structure):
    _fields_ = [('x', wintypes.LONG), ('y', wintypes.LONG)]

class LASTINPUTINFO(ctypes.Structure):
    _fields_ = [('cbSize', wintypes.UINT), ('dwTime', wintypes.DWORD)]

user32.GetCursorPos.argtypes = [ctypes.POINTER(POINT)]
user32.GetCursorPos.restype = wintypes.BOOL
user32.GetForegroundWindow.restype = wintypes.HWND
user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
user32.GetWindowTextLengthW.argtypes = [wintypes.HWND]
user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
user32.GetAsyncKeyState.argtypes = [ctypes.c_int]
user32.GetAsyncKeyState.restype = wintypes.SHORT
user32.GetLastInputInfo.argtypes = [ctypes.POINTER(LASTINPUTINFO)]
user32.GetLastInputInfo.restype = wintypes.BOOL
kernel32.GetTickCount.restype = wintypes.DWORD
kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
kernel32.OpenProcess.restype = wintypes.HANDLE
kernel32.QueryFullProcessImageNameW.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]
kernel32.QueryFullProcessImageNameW.restype = wintypes.BOOL
kernel32.CloseHandle.argtypes = [wintypes.HANDLE]

PROCESS_QUERY_LIMITED_INFORMATION = 0x1000

def process_path(pid):
    handle = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
    if not handle:
        return ''
    try:
        size = wintypes.DWORD(1024)
        buffer = ctypes.create_unicode_buffer(size.value)
        return buffer.value if kernel32.QueryFullProcessImageNameW(handle, 0, buffer, ctypes.byref(size)) else ''
    finally:
        kernel32.CloseHandle(handle)

def window_info(hwnd):
    pid = wintypes.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    length = user32.GetWindowTextLengthW(hwnd)
    title = ctypes.create_unicode_buffer(length + 1)
    user32.GetWindowTextW(hwnd, title, len(title))
    path = process_path(pid.value)
    return {'pid': pid.value, 'process': path.rsplit('\\', 1)[-1], 'title': title.value}

def idle_seconds():
    info = LASTINPUTINFO(ctypes.sizeof(LASTINPUTINFO), 0)
    if not user32.GetLastInputInfo(ctypes.byref(info)):
        return None
    return ((kernel32.GetTickCount() - info.dwTime) & 0xffffffff) / 1000

foreground = window_info(user32.GetForegroundWindow())
windows = []
WNDENUMPROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
def enum_window(hwnd, _):
    if not user32.IsWindowVisible(hwnd):
        return True
    info = window_info(hwnd)
    if info['process'].lower() in {'blender.exe', 'cursor.exe', 'kimi.exe'}:
        windows.append(info)
    return True
user32.EnumWindows(WNDENUMPROC(enum_window), 0)

previous = None
distance = 0.0
clicks = {'left': 0, 'right': 0}
pressed = {1: False, 2: False}
samples = 0
deadline = time.monotonic() + 2.0
while time.monotonic() < deadline:
    point = POINT()
    if user32.GetCursorPos(ctypes.byref(point)):
        current = (point.x, point.y)
        if previous is not None:
            distance += math.hypot(current[0] - previous[0], current[1] - previous[1])
        previous = current
    for button, name in ((1, 'left'), (2, 'right')):
        down = bool(user32.GetAsyncKeyState(button) & 0x8000)
        if down and not pressed[button]:
            clicks[name] += 1
        pressed[button] = down
    samples += 1
    time.sleep(.05)

print(json.dumps({
    'ok': True,
    'foreground': foreground,
    'candidateWindows': windows,
    'cursorSamples': samples,
    'observedDistancePx': round(distance, 2),
    'observedClicks': clicks,
    'idleSeconds': round(idle_seconds(), 2),
    'notes': [
        'Read-only probe: no input simulated and no content recorded.',
        'Cursor distance is screen-pointer travel, not physical mouse-sensor distance.'
    ]
}, ensure_ascii=False, indent=2))
