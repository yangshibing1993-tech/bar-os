from pathlib import Path
import hashlib
import json
import subprocess
import time
import zipfile

root = Path.cwd()
archive = root / 'native' / 'build' / 'BAROS-Windows-x64.zip'
app = root / 'native' / 'build' / 'app'
source = root / 'index.html'
with zipfile.ZipFile(archive) as package:
    names = package.namelist()
    packaged_html = package.read('content/index.html')
forbidden = [name for name in names if any(part in name.lower() for part in ('userdata', '.vscdb', '.env', '.log'))]
package_result = {
    'exe': 'BAROS.exe' in names,
    'htmlMatches': hashlib.sha256(packaged_html).hexdigest() == hashlib.sha256(source.read_bytes()).hexdigest(),
    'files': len(names),
    'bytes': archive.stat().st_size,
    'forbidden': forbidden,
}
process = subprocess.Popen([str(app / 'BAROS.exe'), '--debug'], cwd=str(app))
userdata = app / 'userdata'
try:
    deadline = time.monotonic() + 35
    while time.monotonic() < deadline and process.poll() is None:
        if (userdata / 'native-window.png').exists() and (userdata / 'native-render.json').exists():
            time.sleep(1)
            break
        time.sleep(1)
finally:
    if process.poll() is None:
        process.terminate()
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait(timeout=5)
userdata = app / 'userdata'
def read_json(name):
    path = userdata / name
    return json.loads(path.read_text(encoding='utf-8-sig')) if path.exists() else None
smoke = {
    'exitBeforeCleanup': process.poll() is not None,
    'render': read_json('native-render.json'),
    'capture': read_json('native-state.json'),
    'preview': (userdata / 'native-window.png').exists(),
    'errorLog': (userdata / 'preview-error.log').read_text(encoding='utf-8', errors='replace') if (userdata / 'preview-error.log').exists() else None,
}
ok = package_result['exe'] and package_result['htmlMatches'] and not forbidden and smoke['render'] and smoke['render'].get('actualFps', 0) > 0 and smoke['preview'] and not smoke['errorLog']
print(json.dumps({'package': package_result, 'smoke': smoke, 'ok': bool(ok)}, ensure_ascii=False, indent=2))
raise SystemExit(0 if ok else 1)
