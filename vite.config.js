import { defineConfig } from 'vite';
import { readFile, stat, cp } from 'node:fs/promises';
import { collectEndfield } from './collectors/endfield.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { startProjectCollector } from './collectors/agent-projects.mjs';
import { collectAgentUsage } from './collectors/agent-usage.mjs';

function dockStaticAssets() {
  return {
    name: 'dock-static-assets',
    transformIndexHtml: {
      order: 'pre',
      async handler(html) {
        const icons = await readFile(path.resolve(process.cwd(), 'data/dock-icons.js'), 'utf8');
        return html.replace('<script src="data/dock-icons.js"></script>', () => `<script>${icons}</script>`);
      }
    },
    async closeBundle() {
      await cp(path.resolve(process.cwd(), 'assets'), path.resolve(process.cwd(), 'dist/assets'), { recursive: true });
    }
  };
}

function agentUsageBridge() {
  const file = path.resolve(process.cwd(), 'data/agent-usage.json');
  const send = (res, status, payload) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
  };
  const serve = async (req, res, next) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (!['/api/agent-usage', '/api/open-project'].includes(url.pathname)) return next();
    try {
      const payload = url.pathname === '/api/agent-usage' ? await collectAgentUsage(file) : JSON.parse(await readFile(file, 'utf8'));
      if (url.pathname === '/api/agent-usage') {
        send(res, 200, payload);
        return;
      }
      if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' });
      let input = '';
      for await (const chunk of req) {
        input += chunk;
        if (input.length > 4096) return send(res, 413, { error: 'request too large' });
      }
      const { agent } = JSON.parse(input || '{}');
      const project = payload.agents?.[agent]?.project;
      if (project?.kind !== 'local' || !project.path) return send(res, 400, { error: '该项目没有已登记的本地目录' });
      const projectPath = path.resolve(project.path);
      const info = await stat(projectPath);
      if (!info.isDirectory()) return send(res, 400, { error: '项目路径不是文件夹' });
      const dryRun = url.searchParams.get('dryRun') === '1';
      if (!dryRun) {
        if (process.platform !== 'win32') return send(res, 501, { error: '当前原型仅配置了 Windows 文件夹打开方式' });
        const child = spawn('explorer.exe', [projectPath], { detached: true, stdio: 'ignore', windowsHide: true });
        child.on('error', () => {});
        child.unref();
      }
      send(res, 200, { ok: true, agent, name: project.name, path: projectPath, dryRun });
    } catch (error) {
      send(res, 404, { error: error.code === 'ENOENT' ? '本地项目目录不存在' : '无法读取项目配置或路径' });
    }
  };
  return {
    name: 'local-agent-usage-bridge',
    configureServer(server) { startProjectCollector(); server.middlewares.use(serve); },
    configurePreviewServer(server) { startProjectCollector(); server.middlewares.use(serve); }
  };
}

function endfieldBridge() {
  const file = path.resolve(process.cwd(), 'data/endfield.json');
  let pending = null;
  const send = (res, status, payload) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
  };
  const serve = async (req, res, next) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (url.pathname !== '/api/endfield') return next();
    try {
      const info = await stat(file).catch(() => null);
      if (!info || Date.now() - info.mtimeMs > 15 * 60 * 1000) {
        pending ||= collectEndfield().finally(() => {
          pending = null;
        });
        await pending;
      }
      send(res, 200, JSON.parse(await readFile(file, 'utf8')));
    } catch {
      send(res, 502, { error: '终末地数据暂时拉不到' });
    }
  };
  return {
    name: 'endfield-bridge',
    configureServer(server) { server.middlewares.use(serve); },
    configurePreviewServer(server) { server.middlewares.use(serve); }
  };
}

function weatherBridge() {
  const cache = new Map();
  const send = (res, status, payload) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
  };
  const getJson = async url => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'BAROS-Weather-Prototype/1.0' } });
      if (!response.ok) throw new Error(`upstream ${response.status}`);
      return await response.json();
    } finally { clearTimeout(timeout); }
  };
  const iconFor = code => code === 0 || code === 1 ? '☀' : code === 2 ? '◒' : code === 3 ? '☁' : code === 45 || code === 48 ? '≋' : code >= 95 ? 'ϟ' : code >= 71 && code <= 77 ? '雪' : '雨';
  const conditionFor = code => ({ 0: '晴', 1: '大部晴朗', 2: '多云', 3: '阴', 45: '雾', 48: '雾凇', 51: '毛毛雨', 53: '毛毛雨', 55: '毛毛雨', 61: '小雨', 63: '中雨', 65: '大雨', 71: '小雪', 73: '中雪', 75: '大雪', 80: '阵雨', 81: '阵雨', 82: '强阵雨', 95: '雷雨', 96: '雷雨冰雹', 99: '雷雨冰雹' })[code] || '天气变化中';
  const serve = async (req, res, next) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (url.pathname !== '/api/weather') return next();
    const city = (url.searchParams.get('city') || '北京').trim().slice(0, 40);
    if (!city) return send(res, 400, { error: '城市不能为空' });
    const key = city.toLocaleLowerCase();
    const cached = cache.get(key);
    if (cached && Date.now() - cached.time < 1800000) return send(res, 200, cached.data);
    try {
      const geo = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=zh&format=json`);
      const place = geo.results?.[0];
      if (!place) return send(res, 404, { error: '没有找到这个城市' });
      const query = new URLSearchParams({
        latitude: String(place.latitude), longitude: String(place.longitude),
        current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m',
        hourly: 'temperature_2m,weather_code', timezone: 'auto', forecast_days: '2'
      });
      const forecast = await getJson(`https://api.open-meteo.com/v1/forecast?${query}`);
      const current = forecast.current;
      let start = forecast.hourly.time.findIndex(time => time >= current.time);
      if (start < 0) start = 0;
      const hours = forecast.hourly.time.slice(start, start + 6).map((time, index) => [
        index === 0 ? '现在' : time.slice(11, 16),
        iconFor(forecast.hourly.weather_code[start + index]),
        `${Math.round(forecast.hourly.temperature_2m[start + index])}°`
      ]);
      const data = {
        city: [place.name, place.admin1].filter(Boolean).join(' · '), temperature: current.temperature_2m,
        condition: conditionFor(current.weather_code), icon: iconFor(current.weather_code),
        feels: current.apparent_temperature, humidity: current.relative_humidity_2m,
        wind: current.wind_speed_10m, hours, source: 'Open-Meteo', updatedAt: current.time
      };
      cache.set(key, { time: Date.now(), data });
      send(res, 200, data);
    } catch (error) {
      send(res, 502, { error: '天气服务暂时不可用', detail: error.name === 'AbortError' ? 'request timeout' : 'upstream error' });
    }
  };
  return {
    name: 'open-meteo-weather-bridge',
    configureServer(server) { server.middlewares.use(serve); },
    configurePreviewServer(server) { server.middlewares.use(serve); }
  };
}

export default defineConfig({
  plugins: [dockStaticAssets(), agentUsageBridge(), endfieldBridge(), weatherBridge()],
  server: {
    watch: {
      ignored: ['**/native/build/**', '**/previews/**', '**/test-results/**']
    }
  }
});
