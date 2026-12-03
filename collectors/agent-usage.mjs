import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const NUMBER = value => {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return Number.isFinite(parsed) ? parsed : null;
};
const money = (cents, currency = 'CNY') => {
  const value = NUMBER(cents);
  if (value === null) return '--';
  const symbol = String(currency).toUpperCase() === 'USD' ? '$' : '¥';
  return `${symbol}${(value / 100).toFixed(2)}`;
};
const resetLabel = value => {
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? '滚动重置' : `${time.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })} 重置`;
};
const unavailable = (agent, source, error = false) => ({
  ...agent,
  connected: false,
  configured: false,
  error,
  used: null,
  quotaDisplay: '--',
  reset: '--',
  tokens: '--',
  cost: '--',
  secondaryLabel: '实时用量',
  secondaryValue: '--',
  input: '--',
  output: '--',
  costNote: '接口未提供今日费用',
  source
});

async function requestJson(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) throw new Error(`upstream ${response.status}`);
    return await response.json();
  } catch (error) {
    return requestJsonWithCurl(url, options);
  } finally { clearTimeout(timeout); }
}

async function requestJsonWithCurl(url, options = {}) {
  const args = ['-sS', '--http1.1', '--retry', '3', '--retry-all-errors', '--retry-delay', '1', '-m', '20', '-w', '\n%{http_code}'];
  for (const [name, value] of Object.entries(options.headers || {})) args.push('-H', `${name}: ${value}`);
  args.push(url);
  const { stdout } = await execFileAsync('curl.exe', args, { maxBuffer: 8 * 1024 * 1024, windowsHide: true });
  const split = stdout.lastIndexOf('\n');
  const status = Number(stdout.slice(split + 1));
  const body = stdout.slice(0, split);
  if (!Number.isFinite(status) || status < 200 || status >= 300) throw new Error(`upstream ${status}`);
  return JSON.parse(body);
}

async function kimi(agent) {
  const key = process.env.KIMI_API_KEY;
  if (!key) return agent;
  try {
    const data = await requestJson('https://api.kimi.com/coding/v1/usages', {
      headers: { Authorization: `Bearer ${key}`, 'User-Agent': 'KimiCLI/1.6' }
    });
    const used5h = NUMBER(data.usages?.limit_5h?.used_ratio);
    const used7d = NUMBER(data.usages?.limit_7d?.used_ratio);
    const monthly = data.booster_wallet?.monthlyUsed;
    return {
      ...agent,
      connected: true,
      configured: true,
      error: false,
      plan: 'Kimi Code · 实时额度',
      quotaLabel: '5 小时额度已用',
      used: used5h === null ? null : Math.round(used5h * 1000) / 10,
      quotaDisplay: null,
      reset: resetLabel(data.usages?.limit_5h?.reset_time || data.limits?.[0]?.detail?.resetTime),
      tokens: agent.tokens ?? '--',
      cost: agent.cost ?? '--',
      secondaryLabel: '7 天额度 / 本月加量费用',
      secondaryValue: `${used7d === null ? '--' : Math.round(used7d * 1000) / 10 + '%'} / ${money(monthly?.priceInCents, monthly?.currency)}`,
      input: agent.input ?? '--',
      output: agent.output ?? '--',
      costNote: '官方接口未提供今日 Token 与今日费用',
      source: 'LIVE · Kimi Coding usages · 项目来自本机会话',
      usageUpdatedAt: new Date().toISOString()
    };
  } catch (error) {
    return { ...agent, error: true, configured: true, source: 'Kimi 实时额度接口暂不可用' };
  }
}

async function cursor(agent) {
  const token = process.env.CURSOR_USAGE_SESSION_TOKEN;
  if (!token) return agent;
  try {
    const data = await requestJson('https://cursor.com/api/usage-summary', {
      headers: { Authorization: `Bearer ${token}`, Cookie: `WorkosCursorSessionToken=${token}` }
    });
    const plan = data.individualUsage?.plan || data.usage?.plan || {};
    const autoPercent = NUMBER(plan.autoPercentUsed);
    const apiPercent = NUMBER(plan.apiPercentUsed);
    const totalPercent = NUMBER(plan.totalPercentUsed);
    const used = NUMBER(plan.used);
    const limit = NUMBER(plan.limit);
    const ratio = autoPercent ?? totalPercent ?? (used !== null && limit > 0 ? (used / limit) * 100 : NUMBER(plan.usedPercent));
    return {
      ...agent,
      connected: true,
      configured: true,
      error: false,
      plan: `Cursor · ${data.membershipType || '实时额度'}`,
      quotaLabel: '本周期 Auto 额度已用',
      used: ratio === null ? null : Math.max(0, Math.min(100, Math.round(ratio * 10) / 10)),
      quotaDisplay: null,
      reset: '以 Cursor 账单周期为准',
      tokens: agent.tokens ?? '--', cost: agent.cost ?? '--', input: agent.input ?? '--', output: agent.output ?? '--',
      secondaryLabel: 'Auto / API / 合计',
      secondaryValue:
        autoPercent === null && apiPercent === null && totalPercent === null
          ? used !== null && limit !== null ? `${used} / ${limit}` : '--'
          : `${autoPercent === null ? '--' : autoPercent.toFixed(1) + '%'} / ${apiPercent === null ? '--' : apiPercent.toFixed(1) + '%'} / ${totalPercent === null ? '--' : totalPercent.toFixed(1) + '%'}`,
      costNote: '用量摘要未提供今日 Token 与今日费用',
      source: 'LIVE · Cursor usage-summary · 项目来自本机工作区',
      usageUpdatedAt: new Date().toISOString()
    };
  } catch (error) {
    return { ...agent, error: true, configured: true, source: 'Cursor 实时用量接口暂不可用或凭据已失效' };
  }
}

async function dsh(agent) {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) return agent;
  try {
    const data = await requestJson('https://api.deepseek.com/user/balance', {
      headers: { Authorization: `Bearer ${key}` }
    });
    const balances = Array.isArray(data.balance_infos) ? data.balance_infos : [];
    const cny = balances.find(item => item.currency === 'CNY') || balances[0];
    const balance = NUMBER(cny?.total_balance);
    return {
      ...agent,
      connected: true,
      configured: true,
      error: false,
      plan: 'DeepSeek Harness · API',
      quotaLabel: 'DeepSeek API 可用余额',
      quotaDisplay: balance === null ? '--' : `${cny?.currency === 'USD' ? '$' : '¥'}${balance.toFixed(2)}`,
      used: null,
      reset: data.is_available === false ? '余额不足' : '按量付费',
      tokens: agent.tokens ?? '--', cost: agent.cost ?? '--', input: agent.input ?? '--', output: agent.output ?? '--',
      secondaryLabel: '充值 / 赠送余额',
      secondaryValue: `${cny?.topped_up_balance ?? '--'} / ${cny?.granted_balance ?? '--'}`,
      costNote: '余额接口未提供今日 Token 与今日费用',
      source: 'LIVE · DeepSeek user/balance · 项目来自本机会话',
      usageUpdatedAt: new Date().toISOString()
    };
  } catch (error) {
    return { ...agent, error: true, configured: true, source: 'DeepSeek 余额接口暂不可用或密钥已失效' };
  }
}

const collectors = { kimi, cursor, dsh };

export async function collectAgentUsage(file = path.resolve(process.cwd(), 'data/agent-usage.json')) {
  const payload = JSON.parse(await readFile(file, 'utf8'));
  const entries = await Promise.all(Object.entries(collectors).map(async ([id, collect]) => [id, await collect(payload.agents[id] || {})]));
  payload.agents = Object.fromEntries(entries);
  payload.updatedAt = new Date().toISOString();
  return payload;
}
