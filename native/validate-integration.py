from pathlib import Path
import ctypes
from ctypes import wintypes
import json
import subprocess
import time

root = Path(__file__).resolve().parents[1]
exe = root / "native" / "build" / "app" / "BAROS.exe"
snapshot_path = exe.parent / "userdata" / "native-integration.json"
user32 = ctypes.windll.user32
user32.SetProcessDPIAware()
original_foreground = user32.GetForegroundWindow()
process = subprocess.Popen([str(exe), "--width=1280", "--height=367", "--x=40", "--y=60", "--theme=liquid", "--debug"], cwd=str(exe.parent))


def snapshot():
    return json.loads(snapshot_path.read_text(encoding="utf-8")) if snapshot_path.exists() else {}


def click(hwnd, relative_x, relative_y):
    rect = wintypes.RECT()
    if not user32.GetWindowRect(hwnd, ctypes.byref(rect)):
        raise RuntimeError("GetWindowRect failed")
    width, height = rect.right - rect.left, rect.bottom - rect.top
    x = rect.left + round(width * relative_x)
    y = rect.top + round(height * relative_y)
    user32.SetForegroundWindow(hwnd)
    time.sleep(0.25)
    user32.SetCursorPos(x, y)
    user32.mouse_event(0x0002, 0, 0, 0, 0)
    user32.mouse_event(0x0004, 0, 0, 0, 0)


changed = False
hwnd = None
try:
    time.sleep(15)
    hwnd = user32.FindWindowW(None, "BAR/OS")
    if not hwnd:
        raise RuntimeError("BAROS window was not found")
    before = snapshot()
    title_before = before.get("media", {}).get("title")
    if not before.get("media", {}).get("connected"):
        raise RuntimeError("QQ Music is not connected; start it before running this interaction test")
    command_path = exe.parent / "userdata" / "native-commands.log"
    next_before = command_path.read_text(encoding="utf-8").count("media:next") if command_path.exists() else 0
    click(hwnd, 0.794, 0.535)
    time.sleep(3)
    after_next = snapshot()
    title_after = after_next.get("media", {}).get("title")
    changed = bool(title_after and title_after != title_before)
    next_after = command_path.read_text(encoding="utf-8").count("media:next") if command_path.exists() else 0
    next_command_worked = next_after >= next_before + 1
    # Restore the original track only when an actual track change was observed.
    if changed:
        click(hwnd, 0.752, 0.535)
        time.sleep(3)
    restored = snapshot()
    title_restored = restored.get("media", {}).get("title")
    commands_before = command_path.read_text(encoding="utf-8").count("media:playpause") if command_path.exists() else 0
    # Toggle twice so the user's original playback state is restored.
    click(hwnd, 0.773, 0.535)
    time.sleep(1)
    click(hwnd, 0.773, 0.535)
    time.sleep(2)
    commands_after = command_path.read_text(encoding="utf-8").count("media:playpause") if command_path.exists() else 0
    play_pause_worked = commands_after >= commands_before + 2
    click(hwnd, 0.399, 0.953)
    time.sleep(3)
    docked = snapshot()
    kimi_active = docked.get("apps", {}).get("kimi", {}).get("active") is True
    result = {
        "titleBefore": title_before,
        "titleAfterNext": title_after,
        "titleRestored": title_restored,
        "nextCommandWorked": next_command_worked,
        "titleChanged": changed,
        "trackRestoreWorked": not changed or title_restored == title_before,
        "playPauseWorked": play_pause_worked,
        "dockKimiActive": kimi_active,
        "dockStates": {key: {"running": value.get("running"), "active": value.get("active")} for key, value in docked.get("apps", {}).items()},
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if not result["nextCommandWorked"] or not result["trackRestoreWorked"] or not play_pause_worked or not kimi_active:
        raise RuntimeError("Native media or Dock interaction validation failed")
finally:
    if hwnd:
        user32.PostMessageW(hwnd, 0x0010, 0, 0)
    try:
        process.wait(timeout=8)
    except subprocess.TimeoutExpired:
        process.terminate()
        process.wait(timeout=5)
    if original_foreground:
        user32.SetForegroundWindow(original_foreground)
