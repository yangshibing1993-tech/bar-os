from pathlib import Path
import ctypes
from ctypes import wintypes
import json
import subprocess
import time

root = Path(__file__).resolve().parents[1]
exe = root / "native" / "build" / "app" / "BAROS.exe"
userdata = exe.parent / "userdata"
user32 = ctypes.windll.user32
user32.SetProcessDPIAware()
variants = [
    ("liquid-full", []),
    ("liquid-no-blur", ["--glass-blur=0"]),
    ("liquid-no-refraction", ["--glass-displacement=0"]),
    ("classic", ["--theme=classic"]),
    ("relief", ["--theme=relief"]),
]
results = []
for name, extra in variants:
    for filename in ("native-state.json", "native-render.json"):
        try: (userdata / filename).unlink()
        except FileNotFoundError: pass
    process = subprocess.Popen([str(exe), "--width=1920", "--height=550", "--x=0", "--y=0", "--fps=60", "--debug", *extra], cwd=str(exe.parent))
    try:
        time.sleep(10)
        if process.poll() is not None:
            raise RuntimeError(f"{name} exited early: {process.returncode}")
        state_path = userdata / "native-state.json"
        render_path = userdata / "native-render.json"
        state = json.loads(state_path.read_text(encoding="utf-8")) if state_path.exists() else None
        render = json.loads(render_path.read_text(encoding="utf-8")) if render_path.exists() else None
        results.append({"variant": name, "capture": state, "render": render})
    finally:
        hwnd = None
        @ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)
        def enum_window(candidate, _):
            nonlocal_hwnd = None
            pid = wintypes.DWORD()
            user32.GetWindowThreadProcessId(candidate, ctypes.byref(pid))
            if pid.value == process.pid and user32.IsWindowVisible(candidate):
                global hwnd
                hwnd = candidate
                return False
            return True
        user32.EnumWindows(enum_window, 0)
        if hwnd: user32.PostMessageW(hwnd, 0x0010, 0, 0)
        try: process.wait(timeout=8)
        except subprocess.TimeoutExpired:
            process.terminate(); process.wait(timeout=5)
        time.sleep(1)
output = root / "previews" / "BAROS-performance.json"
output.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(results, ensure_ascii=False, indent=2))
