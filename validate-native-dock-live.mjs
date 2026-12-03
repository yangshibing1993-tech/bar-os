import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const python = (code) => execFileSync('python', ['-c', code], { encoding: 'utf8' }).trim();
const explorerWindows = () =>
  JSON.parse(
    python(`
import ctypes,json
u=ctypes.windll.user32
P=ctypes.WINFUNCTYPE(ctypes.c_bool,ctypes.c_void_p,ctypes.c_void_p)
fg=u.GetForegroundWindow(); out=[]
def cb(h,l):
    n=u.GetWindowTextLengthW(h)
    if n:
        b=ctypes.create_unicode_buffer(n+1); u.GetWindowTextW(h,b,n+1)
        if '文件资源管理器' in b.value:
            out.append({'title':b.value,'minimized':bool(u.IsIconic(h)),'foreground':h==fg})
    return True
u.EnumWindows(P(cb),0)
print(json.dumps(out,ensure_ascii=False))
`)
  );
const mouseClick = (x, y) =>
  python(
    `import ctypes,time; u=ctypes.windll.user32; u.SetCursorPos(${x},${y}); time.sleep(.15); u.mouse_event(2,0,0,0,0); u.mouse_event(4,0,0,0,0)`
  );
const foregroundHandle = () => Number(python(`import ctypes; print(ctypes.windll.user32.GetForegroundWindow())`));
const windowState = (handle) =>
  JSON.parse(
    python(`import ctypes,json
u=ctypes.windll.user32; h=${handle}; n=u.GetWindowTextLengthW(h); b=ctypes.create_unicode_buffer(n+1); u.GetWindowTextW(h,b,n+1)
print(json.dumps({'handle':h,'title':b.value,'valid':bool(u.IsWindow(h)),'minimized':bool(u.IsIconic(h)),'visible':bool(u.IsWindowVisible(h)),'foreground':h==u.GetForegroundWindow()},ensure_ascii=False))`)
  );

const browser = await chromium.connectOverCDP('http://localhost:9223');
try {
  const pages = browser.contexts().flatMap((context) => context.pages());
  const page = pages.find((item) => item.url().includes('baros.local/index.html'));
  if (!page) throw new Error('BAR/OS WebView2 page not found');
  python(`import ctypes
u=ctypes.windll.user32
P=ctypes.WINFUNCTYPE(ctypes.c_bool,ctypes.c_void_p,ctypes.c_void_p)
def cb(h,l):
    n=u.GetWindowTextLengthW(h); b=ctypes.create_unicode_buffer(n+1); u.GetWindowTextW(h,b,n+1)
    if b.value=='BAR/OS': u.ShowWindowAsync(h,9)
    return True
u.EnumWindows(P(cb),0)`);
  await sleep(700);
  const target = await page.locator('[data-dock-app="explorer"]').boundingBox();
  const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  const bounds = JSON.parse(
    python(`import ctypes,json
from ctypes import wintypes
u=ctypes.windll.user32
P=ctypes.WINFUNCTYPE(ctypes.c_bool,ctypes.c_void_p,ctypes.c_void_p)
out=[]
def cb(h,l):
    n=u.GetWindowTextLengthW(h); b=ctypes.create_unicode_buffer(n+1); u.GetWindowTextW(h,b,n+1)
    if b.value=='BAR/OS':
        r=wintypes.RECT(); u.GetWindowRect(h,ctypes.byref(r)); out.append({'left':r.left,'top':r.top,'width':r.right-r.left,'height':r.bottom-r.top})
    return True
u.EnumWindows(P(cb),0)
print(json.dumps(out[0]))`)
  );
  const point = {
    x: Math.round(bounds.left + ((target.x + target.width / 2) * bounds.width) / viewport.width),
    y: Math.round(bounds.top + ((target.y + target.height / 2) * bounds.height) / viewport.height)
  };
  console.log(JSON.stringify({ phase: 'click-target', point, target, viewport, bounds }, null, 2));
  const before = explorerWindows();
  // The first real click activates BAR/OS and asks its native host to focus
  // Explorer. If Explorer was already active it may minimize; click once more
  // to establish the active state before testing the two-way toggle.
  let ready = false;
  for (let attempt = 0; attempt < 2 && !ready; attempt++) {
    mouseClick(point.x, point.y);
    await sleep(2200);
    ready = await page.evaluate(() => nativeIntegration?.apps?.explorer?.active === true);
  }
  if (!ready) throw new Error('Could not establish Explorer foreground state');
  const activeHandle = foregroundHandle();
  const activeWindow = windowState(activeHandle);
  mouseClick(point.x, point.y);
  await sleep(250);
  const minimized = windowState(activeHandle);
  const minimizeFeedback = await page.locator('#toast').textContent();
  const minimizeActive = await page.evaluate(() => nativeIntegration?.apps?.explorer?.active);
  mouseClick(point.x, point.y);
  await sleep(500);
  const restored = windowState(activeHandle);
  const restoreFeedback = await page.locator('#toast').textContent();
  const result = {
    point,
    viewport,
    bounds,
    before,
    activeWindow,
    minimized,
    restored,
    minimizeFeedback,
    minimizeActive,
    restoreFeedback,
    minimizedOk: minimized.minimized,
    restoredOk: !restored.minimized && restored.foreground
  };
  result.ok = result.minimizedOk && result.restoredOk;
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
} finally {
  await browser.close();
}
