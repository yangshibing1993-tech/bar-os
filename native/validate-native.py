from pathlib import Path
import ctypes
from ctypes import wintypes
import json
import subprocess
import time
from PIL import Image
import shutil

root = Path(__file__).resolve().parents[1]
exe = root / "native" / "build" / "app" / "BAROS.exe"
preview = root / "previews" / "BAROS-native-window.png"
state_path = exe.parent / "userdata" / "native-state.json"
metrics_path = exe.parent / "userdata" / "native-metrics.json"
weather_path = exe.parent / "userdata" / "native-weather.json"
usage_path = exe.parent / "userdata" / "native-usage.json"
render_path = exe.parent / "userdata" / "native-render.json"
user32 = ctypes.windll.user32
user32.SetProcessDPIAware()
process = subprocess.Popen([str(exe), "--width=1280", "--height=367", "--x=40", "--y=60", "--theme=liquid", "--debug"], cwd=str(exe.parent))
try:
    time.sleep(15)
    first_state = json.loads(state_path.read_text(encoding="utf-8")) if state_path.exists() else None
    first_metrics = json.loads(metrics_path.read_text(encoding="utf-8")) if metrics_path.exists() else None
    time.sleep(7)
    if process.poll() is not None:
        raise RuntimeError(f"BAROS exited early: {process.returncode}")
    second_state = json.loads(state_path.read_text(encoding="utf-8")) if state_path.exists() else None
    second_metrics = json.loads(metrics_path.read_text(encoding="utf-8")) if metrics_path.exists() else None
    weather = json.loads(weather_path.read_text(encoding="utf-8")) if weather_path.exists() else None
    usage = json.loads(usage_path.read_text(encoding="utf-8")) if usage_path.exists() else None
    render = json.loads(render_path.read_text(encoding="utf-8")) if render_path.exists() else None
    hwnd = user32.FindWindowW(None, "BAR/OS")
    if not hwnd:
        raise RuntimeError("BAROS window was not found")
    rect = wintypes.RECT()
    if not user32.GetWindowRect(hwnd, ctypes.byref(rect)):
        raise RuntimeError("GetWindowRect failed")
    bounds = (rect.left, rect.top, rect.right, rect.bottom)
    debug_preview = exe.parent / "userdata" / "native-window.png"
    if not debug_preview.exists():
        raise RuntimeError("WebView2 did not produce its debug preview")
    shutil.copyfile(debug_preview, preview)
    with Image.open(preview) as image:
        extrema = image.convert("RGB").getextrema()
        if not any(high > 30 for low, high in extrema):
            raise RuntimeError("WebView2 preview is unexpectedly black")
    startup_log = exe.parent / "userdata" / "startup-error.log"
    metrics_advanced = bool(first_metrics and second_metrics and second_metrics.get("timestamp") != first_metrics.get("timestamp"))
    metrics_valid = bool(second_metrics and second_metrics.get("source") == "native" and second_metrics.get("cpu", {}).get("cores") and isinstance(second_metrics.get("memory", {}).get("totalGB"), (int, float)) and len(second_metrics.get("processes", [])) > 0)
    capture_advanced = bool(first_state and second_state and second_state["frameCount"] > first_state["frameCount"])
    kimi = usage.get("agents", {}).get("kimi", {}) if usage else {}
    live_data_valid = bool(weather and weather.get("source") == "Open-Meteo" and isinstance(weather.get("temperature"), (int, float)) and len(weather.get("hours", [])) == 6 and kimi.get("connected") and isinstance(kimi.get("used"), (int, float)) and kimi.get("tokens") == "--")
    render_valid = bool(render and render.get("actualFps", 0) > 0)
    startup_error = startup_log.read_text(encoding="utf-8", errors="replace") if startup_log.exists() else None
    result = {
        "pid": process.pid,
        "hwnd": hwnd,
        "bounds": bounds,
        "screenshot": str(preview),
        "captureBefore": first_state,
        "captureAfter": second_state,
        "captureAdvanced": capture_advanced,
        "metricsBefore": {"timestamp": first_metrics.get("timestamp")} if first_metrics else None,
        "metricsAfter": {
            "timestamp": second_metrics.get("timestamp"),
            "hardwareError": second_metrics.get("hardwareError"),
            "cpu": second_metrics.get("cpu", {}).get("name"),
            "logicalCores": len(second_metrics.get("cpu", {}).get("cores", [])),
            "gpu": second_metrics.get("gpu", {}).get("name"),
            "memoryTotalGB": second_metrics.get("memory", {}).get("totalGB"),
            "processGroups": len(second_metrics.get("processes", [])),
        } if second_metrics else None,
        "metricsAdvanced": metrics_advanced,
        "metricsValid": metrics_valid,
        "weather": {"source": weather.get("source"), "temperature": weather.get("temperature"), "hours": len(weather.get("hours", []))} if weather else None,
        "kimiUsage": {"connected": kimi.get("connected"), "used": kimi.get("used"), "source": kimi.get("source")},
        "render": render,
        "liveDataValid": live_data_valid,
        "renderValid": render_valid,
        "startupError": startup_error,
        "running": process.poll() is None,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if not capture_advanced or not metrics_advanced or not metrics_valid or not live_data_valid or not render_valid or startup_error:
        raise RuntimeError("Native capture, live data or live system metrics validation failed")
finally:
    hwnd = user32.FindWindowW(None, "BAR/OS")
    if hwnd:
        user32.PostMessageW(hwnd, 0x0010, 0, 0)
    try:
        process.wait(timeout=8)
    except subprocess.TimeoutExpired:
        process.terminate()
        process.wait(timeout=5)
