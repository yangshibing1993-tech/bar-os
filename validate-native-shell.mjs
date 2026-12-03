import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 360 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.addInitScript(() => {
  window.__nativeMessages = [];
  window.__nativeListeners = [];
  window.chrome = {
    webview: {
      postMessage: (message) => window.__nativeMessages.push(message),
      addEventListener: (type, listener) => {
        if (type === 'message') window.__nativeListeners.push(listener);
      }
    }
  };
});
const url = pathToFileURL(path.join(root, 'index.html')).href + '?shell=1';
await page.goto(url);
await page.waitForTimeout(500);
const initial = await page.evaluate(() => ({
  active: document.querySelector('#scenes').classList.contains('active'),
  transparent: document.querySelector('#scenes').classList.contains('glass-transparent'),
  nativeControls: getComputedStyle(document.querySelector('.native-controls')).display,
  viewport: window.__nativeMessages.filter((message) => message.startsWith('viewport:')).at(-1),
  ready: window.__nativeMessages.includes('ready'),
  captureOn: window.__nativeMessages.includes('capture:on'),
  overflowX: document.documentElement.scrollWidth - innerWidth,
  overflowY: document.documentElement.scrollHeight - innerHeight
}));
await page.evaluate(() => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 8;
  const context = canvas.getContext('2d');
  context.fillStyle = '#287dcc';
  context.fillRect(0, 0, 8, 8);
  window.__nativeListeners.forEach((listener) => listener({ data: 'frame:' + canvas.toDataURL('image/png') }));
});
const framed = await page.evaluate(() => ({
  nativeWallpaper: document.querySelector('#scenes').classList.contains('glass-native-wallpaper'),
  background: getComputedStyle(document.querySelector('#scenes')).backgroundImage.startsWith('url(')
}));
const metrics = await page.evaluate(() => {
  const processes = ['Blender', 'Cursor', 'Tabbit', 'Kimi', 'WeChat', 'QQMusic'].map((name, index) => ({
    name,
    processName: name,
    cpu: 18 - index * 2,
    memoryMB: 4800 - index * 500,
    connections: 6 - index
  }));
  const payload = {
    source: 'native',
    timestamp: new Date().toISOString(),
    hardwareError: null,
    cpu: {
      name: 'Test CPU',
      load: 37.25,
      temperature: null,
      clockGHz: null,
      power: 68.4,
      cores: [
        { index: 1, load: 12 },
        { index: 2, load: 48 },
        { index: 3, load: 77 }
      ]
    },
    gpu: { name: 'Test GPU', load: 61, temperature: 48, power: 125.2, fanRpm: 1320, memoryUsedGB: 7.2, memoryTotalGB: 16 },
    memory: { totalGB: 64, availableGB: 21.2, usedGB: 42.8, load: 67, commitUsedGB: 51.5, commitTotalGB: 80 },
    network: { downMBps: 3.456, upMBps: 0.789 },
    processes
  };
  applyBoard(activeScene, {
    items: [
      { id: 'cpu', x: 0, y: 0, size: 'T' },
      { id: 'gpu', x: 2, y: 0, size: 'T' },
      { id: 'memory', x: 4, y: 0, size: 'T' },
      { id: 'network', x: 6, y: 0, size: 'T' },
      { id: 'hardware', x: 8, y: 0, size: 'XL' }
    ]
  });
  window.__nativeListeners.forEach((listener) => listener({ data: 'metrics:' + JSON.stringify(payload) }));
  const text = (selector) => document.querySelector(selector)?.textContent || '';
  const count = (selector) => document.querySelectorAll(selector).length;
  const result = {
    cpu: text('[data-card="cpu"] .telemetry-value'),
    cpuUnavailable: text('[data-card="cpu"] .telemetry-meta'),
    cores: count('[data-card="cpu"] .core-grid > *'),
    gpu: text('[data-card="gpu"] .telemetry-value'),
    gpuAttribution: text('[data-card="gpu"] .telemetry-processes'),
    memoryRows: count('[data-card="memory"] .telemetry-processes > span'),
    network: text('[data-card="network"] .network-speeds'),
    networkRows: count('[data-card="network"] .network-list > span'),
    hardware: text('[data-card="hardware"] [data-metric="memory"] .hw2-value'),
    nativeCards: count('[data-native-source="native"]')
  };
  const fps = document.querySelector('#nativeFps');
  fps.value = '144';
  fps.dispatchEvent(new Event('change'));
  result.fpsMessage = window.__nativeMessages.at(-1);
  return result;
});
await page.screenshot({ path: path.join(root, 'previews', 'BAROS-native-shell-regression.png') });
const metricsOk =
  metrics.cpu.includes('37.3') &&
  metrics.cpuUnavailable.includes('--') &&
  !metrics.cpuUnavailable.includes('4.62') &&
  metrics.cores === 3 &&
  metrics.gpu.includes('61') &&
  metrics.gpuAttribution.includes('尚未接入') &&
  metrics.memoryRows === 5 &&
  metrics.network.includes('3.46') &&
  metrics.network.includes('0.79') &&
  metrics.networkRows === 6 &&
  metrics.hardware.includes('42.8') &&
  metrics.nativeCards === 5 &&
  metrics.fpsMessage === 'capture:fps:144';
const result = {
  initial,
  framed,
  metrics,
  errors,
  ok:
    initial.active &&
    initial.transparent &&
    initial.ready &&
    initial.captureOn &&
    initial.viewport === 'viewport:0,0,1280,360' &&
    initial.overflowX === 0 &&
    initial.overflowY === 0 &&
    framed.nativeWallpaper &&
    framed.background &&
    metricsOk &&
    errors.length === 0
};
console.log(JSON.stringify(result, null, 2));
await browser.close();
if (!result.ok) process.exit(1);
