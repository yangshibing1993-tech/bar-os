import { createHmac, createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const authFile = path.join(root, '.endfield-auth.json');
const outFile = path.join(root, 'data', 'endfield.json');
const APP_CODE = '4ca99fa6b56cc2ba';
const HOST = 'https://zonai.skland.com';
const UA = 'Skland/1.21.0 (com.hypergryph.skland; build:102100015; Android 33; ) Okhttp/4.11.0';

const sign = (token, urlPath, body, platform = '1', vName = '1.21.0') => {
  const timestamp = String(Math.floor(Date.now() / 1000) - 2);
  const header = { platform, timestamp, dId: '', vName };
  const headerJson = JSON.stringify(header);
  const material = `${urlPath}${body}${timestamp}${headerJson}`;
  const hex = createHmac('sha256', token).update(material).digest('hex');
  return { sign: createHash('md5').update(hex).digest('hex'), header };
};

const requestJson = async (url, { method = 'GET', body, headers = {} } = {}) => {
  const response = await fetch(url, {
    method,
    headers: { 'User-Agent': UA, Accept: 'application/json', ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(`森空岛返回的不是 JSON（${response.status}）`);
  }
  if (payload.code !== 0 && payload.status !== 0) {
    const message = payload.message || payload.msg || `code ${payload.code}`;
    const where = new URL(url).pathname;
    throw new Error(`${where}: ${message}`);
  }
  return payload.data ?? payload;
};

const signedGet = async (cred, token, urlPath, query = '', extra = {}, platform = '3', vName = '1.0.0') => {
  const signed = sign(token, urlPath, query, platform, vName);
  const url = `${HOST}${urlPath}${query ? `?${query}` : ''}`;
  return requestJson(url, {
    headers: {
      cred,
      sign: signed.sign,
      platform: signed.header.platform,
      timestamp: signed.header.timestamp,
      dId: signed.header.dId,
      vName: signed.header.vName,
      ...extra
    }
  });
};

export async function collectEndfield() {
  const auth = JSON.parse(await readFile(authFile, 'utf8'));
  const hgToken = String(auth.hgToken || '').trim();
  if (!hgToken) throw new Error('本地没有鹰角凭证');

  const grant = await requestJson('https://as.hypergryph.com/user/oauth2/v2/grant', {
    method: 'POST',
    body: { appCode: APP_CODE, token: hgToken, type: 0 }
  });
  const credData = await requestJson(`${HOST}/api/v1/user/auth/generate_cred_by_code`, {
    method: 'POST',
    body: { code: grant.code, kind: 1 }
  });
  const cred = credData.cred;
  const signToken = credData.token;
  if (!cred || !signToken) throw new Error('森空岛没有返回登录凭证');

  const binding = await signedGet(cred, signToken, '/api/v1/game/player/binding', '', {}, '1', '1.21.0');
  const games = binding.list || binding.bindingList || [];
  if (process.env.ENDFIELD_DEBUG === '1') {
    console.log(JSON.stringify(games.map((game) => ({
      name: game.name || game.appName || '',
      appCode: game.appCode || '',
      keys: Object.keys(game),
      roles: (game.bindingList || []).map((role) => ({
        keys: Object.keys(role),
        channel: role.channelName,
        master: role.channelMasterId,
        defaultRole: role.defaultRole ? Object.keys(role.defaultRole) : null,
        nested: Array.isArray(role.roles) ? role.roles.slice(0, 2).map((item) => Object.keys(item)) : null,
        serverHint: role.defaultRole ? { serverId: role.defaultRole.serverId, serverName: role.defaultRole.serverName, level: role.defaultRole.level } : null
      }))
    }))));
  }
  const endfield = games.find((game) => /终末地|endfield/i.test(`${game.name || ''} ${game.appCode || ''} ${game.appName || ''}`)) || games.find((game) => game.channelMasterId === 3 || game.appCode === 'endfield');
  const account = (endfield?.bindingList || []).find((item) => item.isDefault) || (endfield?.bindingList || [])[0];
  const role = account?.defaultRole || (account?.roles || []).find((item) => item.isDefault) || account?.roles?.[0];
  if (!role?.roleId) throw new Error('这个森空岛账号没有绑定终末地角色');

  const roleId = role.roleId;
  const serverId = role.serverId || '1';
  const query = `roleId=${encodeURIComponent(roleId)}&serverId=${encodeURIComponent(serverId)}`;
  const detail = await signedGet(cred, signToken, '/api/v1/game/endfield/card/detail', query, {
    'sk-game-role': `3_${roleId}_${serverId}`
  });
  const gacha = await fetchGacha(hgToken).catch(() => ({ error: '寻访记录还需要游戏内授权' }));

  if (process.env.ENDFIELD_DEBUG === '1') {
    const source = detail.detail || detail;
    const brief = (obj, depth = 0) => {
      if (obj == null || typeof obj !== 'object') return typeof obj;
      if (Array.isArray(obj)) return { array: obj.length };
      if (depth > 1) return Object.keys(obj);
      return Object.fromEntries(Object.entries(obj).slice(0, 30).map(([key, value]) => [key, brief(value, depth + 1)]));
    };
    console.log(JSON.stringify(brief(source)));
  }
  const card = toCard(detail, gacha);
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, JSON.stringify(card, null, 2));
  return card;
}

const SPECIAL = 'E_CharacterGachaPoolType_Special';

async function fetchGacha(hgToken) {
  const grant = await requestJson('https://as.hypergryph.com/user/oauth2/v2/grant', {
    method: 'POST',
    body: { appCode: 'dd7b852d5f1dd9da', token: hgToken, type: 0 }
  });
  const channelToken = JSON.stringify({ code: grant.code, type: 1, isSuc: true });
  const u8 = await requestJson('https://u8.hypergryph.com/u8/user/auth/v2/token_by_channel_token', {
    method: 'POST',
    body: { appCode: '4df8f5a7c2ad711b497a', channelMasterId: '1', channelToken, type: 0, platform: 2 }
  });
  const pulls = await pullPool(u8.token, SPECIAL);
  const weapon = await pullWeapon(u8.token).catch(() => null);
  return { pulls, weapon };
}

async function pullPool(token, poolType) {
  const records = [];
  let seq = '';
  for (let page = 0; page < 80; page += 1) {
    const params = new URLSearchParams({ lang: 'zh-cn', pool_type: poolType, token, server_id: '1' });
    if (seq) params.set('seq_id', seq);
    const response = await fetch(`https://ef-webview.hypergryph.com/api/record/char?${params}`);
    const payload = await response.json();
    if (payload.code !== 0) throw new Error(payload.msg || '寻访记录拉取失败');
    const list = payload.data?.list || [];
    records.push(...list);
    if (!payload.data?.hasMore || !list.length) break;
    seq = list[list.length - 1].seqId;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return records;
}

async function pullWeapon(token) {
  const pools = await fetch(`https://ef-webview.hypergryph.com/api/record/weapon/pool?${new URLSearchParams({ token, server_id: '1', lang: 'zh-cn' })}`).then((response) => response.json());
  const poolId = pools.data?.list?.[0]?.poolId || pools.data?.[0]?.poolId;
  if (!poolId) return [];
  const records = [];
  let seq = '';
  for (let page = 0; page < 40; page += 1) {
    const params = new URLSearchParams({ lang: 'zh-cn', pool_id: poolId, token, server_id: '1' });
    if (seq) params.set('seq_id', seq);
    const payload = await fetch(`https://ef-webview.hypergryph.com/api/record/weapon?${params}`).then((response) => response.json());
    const list = payload.data?.list || [];
    records.push(...list);
    if (!payload.data?.hasMore || !list.length) break;
    seq = list[list.length - 1].seqId;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return records;
}

const num = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const recoverText = (current, max, maxTs) => {
  const remain = Math.max(0, num(maxTs) - Math.floor(Date.now() / 1000));
  if (!max || current >= max || remain <= 0) return '已满';
  const hours = Math.floor(remain / 3600);
  const minutes = Math.floor((remain % 3600) / 60);
  if (hours <= 0) return `回满 ${minutes}分`;
  return `回满 ${hours}小时${minutes}分`;
};

const gachaStats = (gacha) => {
  if (!gacha || gacha.error) return { pity: 0, guarantee: '', total: 0, six: 0, average: 0, weaponPity: 0, pulls: [], gachaNote: gacha?.error || '' };
  const counted = (gacha.pulls || []).filter((item) => !item.isFree);
  const gaps = [];
  let run = 0;
  let pity = 0;
  let seenSix = false;
  const shown = [];
  for (const item of counted) {
    if (!seenSix) pity += Number(item.rarity) === 6 ? 0 : 1;
    run += 1;
    if (Number(item.rarity) !== 6) continue;
    seenSix = true;
    gaps.push(run);
    if (shown.length < 5) {
      const featured = gacha.featured && item.charName === gacha.featured ? 'UP' : gacha.featured ? '歪' : '';
      shown.push([item.charName || '6★', run, featured]);
    }
    run = 0;
  }
  const average = gaps.length ? Math.round(gaps.reduce((sum, value) => sum + value, 0) / gaps.length) : 0;
  const last = shown[0];
  const weaponCounted = (gacha.weapon || []).filter((item) => !item.isFree);
  let weaponPity = 0;
  for (const item of weaponCounted) {
    if (Number(item.rarity) === 6) break;
    weaponPity += 1;
  }
  return {
    pity: seenSix ? pity : counted.length,
    guarantee: last?.[2] === '歪' ? '大保底' : last ? '小保底' : '',
    total: counted.length,
    six: gaps.length,
    average,
    weaponPity: weaponCounted.length ? weaponPity : 0,
    pulls: shown,
    gachaNote: ''
  };
};

export function toCard(detail, gacha) {
  const root = detail.detail || detail;
  const base = root.base || {};
  const dungeon = root.dungeon || root.stamina || {};
  const daily = root.dailyMission || {};
  const weekly = root.weeklyMission || {};
  const pass = root.bpSystem || {};
  const sanityMax = num(dungeon.maxStamina ?? dungeon.max, 240);
  const sanity = num(dungeon.curStamina ?? dungeon.current);
  return {
    status: 'LIVE',
    name: base.name || '管理员',
    level: num(base.level),
    sanity,
    sanityMax,
    recover: recoverText(sanity, sanityMax, dungeon.maxTs),
    daily: [num(daily.dailyActivation ?? daily.activation), num(daily.maxDailyActivation ?? daily.maxActivation, 100)],
    weekly: [num(weekly.score), num(weekly.total)],
    pass: [num(pass.curLevel), num(pass.maxLevel)],
    pool: '特许寻访',
    ...gachaStats(gacha),
    updatedAt: new Date().toISOString()
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  collectEndfield()
    .then((card) => {
      console.log(`LIVE ${card.name} 等阶 ${card.level} 理智 ${card.sanity}/${card.sanityMax} ${card.recover} 寻访 ${card.total} 抽 / 6★ ${card.six}${card.gachaNote ? ' / ' + card.gachaNote : ''}`);
    })
    .catch((error) => {
      console.error(error.message || error);
      process.exitCode = 1;
    });
}
