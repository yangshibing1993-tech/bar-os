export const ECO_DURATION = 240;
export const FISH_MIN_DWELL = 40;
export const FISH_MAX_DWELL = 120;
// 23 个独立事件槽；两队同时出场时，5 条小鱼与 4 条海马合计最多 30 条。
export const FISH_SLOTS = 23;

const FISH_FAR_SCALE = 0.5;
const DEPTH_LAYOUT = [
  { key: 'layer-0', label: '活动层 1 · 最后', z: -3.8, scale: 0.6 },
  { key: 'layer-1', label: '活动层 2', z: -3.62, scale: 0.65 },
  { key: 'layer-2', label: '活动层 3', z: -3.44, scale: 0.7 },
  { key: 'layer-3', label: '活动层 4', z: -3.26, scale: 0.75 },
  { key: 'layer-4', label: '活动层 5', z: -3.05, scale: 0.8 },
  { key: 'layer-5', label: '活动层 6', z: -2.85, scale: 0.85 },
  { key: 'layer-6', label: '活动层 7', z: -2.6, scale: 0.9 },
  { key: 'layer-7', label: '活动层 8', z: -2.35, scale: 0.93 },
  { key: 'layer-8', label: '活动层 9', z: -2.0, scale: 0.97 },
  { key: 'layer-9', label: '活动层 10 · 最前', z: -1.55, scale: 1 },
];
// 正交相机需要手动景深缩放：最前鱼保持 1，最后鱼为 0.5，每层等比缩小约 7.4%。
// scale 继续服务彩蛋；fishScale 只服务鱼类，避免改变彩蛋的既定体型。
export const DEPTH_BANDS = DEPTH_LAYOUT.map((band, index) => ({
  ...band,
  fishScale: Math.pow(FISH_FAR_SCALE, (DEPTH_LAYOUT.length - 1 - index) / (DEPTH_LAYOUT.length - 1)),
}));

// 真实常见体长只决定排序；对数映射把现实几十倍的差距压缩到画面约 3.25 倍。
// 竖向贴图按最长边归一，避免海马、翻车鱼被拉成不合理的横向宽度。
export const FISH_SPECS = [
  { file: 'fish-01.png', name: '小丑鱼', lengthCm: 9.5, tailRate: 1.1, swimAmp: 0.026 },
  { file: 'fish-02.png', name: '蓝纹神仙鱼', lengthCm: 30, tailRate: 0.9, swimAmp: 0.022 },
  { file: 'fish-03.png', name: '狮子鱼', lengthCm: 34, tailRate: 0.8, swimAmp: 0.018 },
  { file: 'fish-04.png', name: '黄色蝴蝶鱼', lengthCm: 18, tailRate: 1, swimAmp: 0.024 },
  { file: 'fish-05.png', name: '海马', lengthCm: 12, tailRate: 0.8, swimAmp: 0.018 },
  { file: 'fish-06.png', name: '刺鲀', lengthCm: 40, tailRate: 0.8, swimAmp: 0.016 },
  { file: 'fish-07.png', name: '粉彩鳞鱼', lengthCm: 20, tailRate: 1, swimAmp: 0.025 },
  { file: 'fish-08.png', name: '蓝吊', lengthCm: 25, tailRate: 1.1, swimAmp: 0.027 },
  { file: 'fish-09.png', name: '斗鱼', lengthCm: 7, tailRate: 0.9, swimAmp: 0.032 },
  { file: 'fish-12.png', name: '叶海龙', lengthCm: 32, tailRate: 0.7, swimAmp: 0.018 },
  { file: 'fish-13.png', name: '箱鲀', lengthCm: 22, tailRate: 0.9, swimAmp: 0.018 },
  { file: 'fish-14.png', name: '翻车鱼', lengthCm: 180, tailRate: 0.7, swimAmp: 0.017 },
  { file: 'fish-15.png', name: '鮟鱇', lengthCm: 24, tailRate: 0.8, swimAmp: 0.024 },
];

export function speciesWidth(spec, aspect) {
  const position = Math.log(spec.lengthCm / 6) / Math.log(180 / 6);
  const longestSide = 0.8 + 1.8 * position;
  // 全部鱼类统一缩小 15%；sizeScale 为每个体固定随机种子的 0.95–1.05 倍差异。
  return longestSide * 0.85 * Math.min(1, aspect) * (spec.sizeBias ?? 1) * (spec.groupScale ?? 1) * (spec.sizeScale ?? 1);
}

export const MOVING_EGGS = [
  { file: 'egg-diver.png', name: '老式潜水员', width: 1.05, start: 0, end: 30, direction: 1, layer: 6, y: 1.35, deform: false, vertical: true, xAnchor: -0.62 + hash01(91, 0, 40) * 1.24 },
  { file: 'egg-octopus.png', name: '八爪鱼', width: 1.35, start: 30, end: 60, direction: -1, layer: 4, y: 1.15, deform: true },
  { file: 'egg-submarine.png', name: '潜艇', width: 1.75, start: 60, end: 90, direction: 1, layer: 2, y: 1.75, deform: false },
  { file: 'egg-jellyfish.png', name: '水母', width: 0.9, start: 90, end: 120, direction: -1, layer: 6, y: 1.45, deform: true },
  { file: 'egg-shark.png', name: '鲨鱼', width: 2.47, start: 120, end: 150, direction: 1, layer: 4, y: 1.05, deform: true },
  { file: 'egg-lobster.png', name: '龙虾', width: 1.55, start: 150, end: 180, direction: -1, layer: 2, y: 0.72, deform: true },
  { file: 'egg-turtle.png', name: '小海龟', width: 1.35, start: 180, end: 240, direction: -1, layer: 6, y: 1.15, deform: true },
];

// 5 条小鱼共享同一段时间线与节奏；海马则是 4 条松散伴游，不做整齐编队。
export const SCHOOL = {
  name: '小鱼群',
  mode: 'school',
  groupScale: 0.65,
  members: [
    { file: 'school-01.png', lengthCm: 6, sizeBias: 1.05 },
    { file: 'school-02.png', lengthCm: 6, sizeBias: 1 },
    { file: 'school-03.png', lengthCm: 6, sizeBias: 0.96 },
    { file: 'school-04.png', lengthCm: 6, sizeBias: 0.92 },
    { file: 'school-05.png', lengthCm: 6, sizeBias: 0.88 },
  ],
};
export const SEAHORSE_GROUP = {
  name: '海马伴游组',
  mode: 'loose',
  groupScale: 1,
  speciesIndex: 4,
  members: Array.from({ length: 4 }, (_, index) => ({
    file: 'fish-05.png',
    lengthCm: 12,
    sizeBias: [0.94, 1.03, 0.98, 1.06][index],
  })),
};
export const SCHOOL_INDEX = FISH_SPECS.length;
export const SEAHORSE_GROUP_INDEX = FISH_SPECS.length + 1;
export const MAX_VISIBLE_FISH = FISH_SLOTS - 2 + SCHOOL.members.length + SEAHORSE_GROUP.members.length;

// 沉船与藏宝箱事件已停用；原始贴图保留，不再加载或参与排期。
export const SEABED_EGGS = [];

const mod = (value, divisor) => ((value % divisor) + divisor) % divisor;
const overlaps = (a, b) => a.start < b.end && b.start < a.end;
function cyclicOverlap(a, b) {
  return overlaps(a, b)
    || overlaps(a, { start: b.start - ECO_DURATION, end: b.end - ECO_DURATION })
    || overlaps(a, { start: b.start + ECO_DURATION, end: b.end + ECO_DURATION });
}

export function hash01(slot, visit, channel) {
  let value = Math.imul(slot + 11, 0x45d9f3b) ^ Math.imul(visit + 17, 0x27d4eb2d) ^ Math.imul(channel + 23, 0x165667b1);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

function buildFloatingPauses(slot, visit, dwellSeconds) {
  const pauses = [];
  let cursor = 5 + hash01(slot, visit, 50) * 7;
  for (let index = 0; cursor < dwellSeconds - 5 && index < 8; index += 1) {
    const duration = 1.3 + hash01(slot, visit, 51 + index * 3) * 2.1;
    const end = Math.min(cursor + duration, dwellSeconds - 3);
    if (end <= cursor) break;
    pauses.push({ start: cursor, end, ramp: Math.min(0.9, (end - cursor) * 0.45) });
    cursor = end + 5.5 + hash01(slot, visit, 52 + index * 3) * 8.5;
  }
  return pauses;
}

// 巡游中的突然冲刺：真实鱼类常会短促加速窜出一段再恢复悠闲。
// 与悬浮停顿一样由哈希排期、避开停顿区间，保持 240 秒循环的确定性。
function buildDartBursts(slot, visit, dwellSeconds, pauses) {
  const bursts = [];
  let cursor = 7 + hash01(slot, visit, 90) * 9;
  for (let index = 0; cursor < dwellSeconds - 6 && index < 6; index += 1) {
    const duration = 0.7 + hash01(slot, visit, 91 + index * 3) * 1.1;
    const end = Math.min(cursor + duration, dwellSeconds - 4);
    if (end <= cursor) break;
    const collides = pauses.some((pause) => cursor < pause.end + pause.ramp + 1 && pause.start - pause.ramp - 1 < end);
    if (!collides) {
      bursts.push({
        start: cursor,
        end,
        ramp: 0.35,
        boost: 1.6 + hash01(slot, visit, 92 + index * 3) * 1.6,
      });
    }
    cursor = end + 5.5 + hash01(slot, visit, 93 + index * 3) * 9;
  }
  return bursts;
}

function distributeDwells(slot, count, enters, exits) {
  const target = ECO_DURATION - enters.reduce((sum, value) => sum + value, 0) - exits.reduce((sum, value) => sum + value, 0);
  if (target < count * FISH_MIN_DWELL || target > count * FISH_MAX_DWELL) {
    throw new Error(`鱼槽 ${slot} 的计时范围无法组成 ${ECO_DURATION} 秒循环`);
  }
  const values = Array(count).fill(FISH_MIN_DWELL);
  const weights = Array.from({ length: count }, (_, visit) => 0.35 + hash01(slot, visit, 30));
  let remaining = target - count * FISH_MIN_DWELL;
  while (remaining > 0.000001) {
    const open = values.map((value, index) => ({ value, index })).filter(({ value }) => value < FISH_MAX_DWELL - 0.000001);
    const weightSum = open.reduce((sum, { index }) => sum + weights[index], 0);
    const before = remaining;
    for (const { index } of open) {
      const share = before * weights[index] / weightSum;
      const addition = Math.min(share, FISH_MAX_DWELL - values[index], remaining);
      values[index] += addition;
      remaining -= addition;
    }
    if (before - remaining < 0.000001) throw new Error(`鱼槽 ${slot} 的随机计时分配失败`);
  }
  return values;
}

function shuffledSpeciesBag() {
  const bag = FISH_SPECS.map((_, index) => index);
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(hash01(37, i, 91) * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function buildFishSchedule() {
  const bySlot = [];
  for (let slot = 0; slot < FISH_SLOTS; slot += 1) {
    // 每条鱼都有完整的 40–120 秒巡游计时；不同鱼槽拥有不同数量的接替者。
    const count = 2 + Math.floor(hash01(slot, 0, 10) * 2);
    const enters = Array.from({ length: count }, (_, visit) => 8 + hash01(slot, visit, 11) * 4);
    const exits = Array.from({ length: count }, (_, visit) => 14 + hash01(slot, visit, 12) * 8);
    const dwells = distributeDwells(slot, count, enters, exits);
    // 每个鱼槽的循环相位错开，进出场时刻散布到整个 240 秒，
    // 避免所有鱼在循环末尾集体离场、鱼缸一空十几秒。
    const cycleOrigin = -enters[0] + hash01(slot, 0, 95) * ECO_DURATION;
    let offset = 0;
    const events = dwells.map((dwellSeconds, visit) => {
      const enterDuration = enters[visit];
      const exitDuration = exits[visit];
      const start = cycleOrigin + offset;
      const enterEnd = start + enterDuration;
      const wanderStart = enterEnd;
      const exitStart = wanderStart + dwellSeconds;
      const end = exitStart + exitDuration;
      const direction = hash01(slot, visit, 13) < 0.5 ? -1 : 1;
      const floatingPauses = buildFloatingPauses(slot, visit, dwellSeconds);
      const event = {
        id: `${slot}-${visit}`,
        slot,
        visit,
        offset,
        start,
        end,
        enterEnd,
        wanderStart,
        exitStart,
        enterDuration,
        exitDuration,
        dwellSeconds,
        floatingPauses,
        dartBursts: buildDartBursts(slot, visit, dwellSeconds, floatingPauses),
        speciesIndex: 0,
        layer: 0,
        layerPreference: Math.floor(hash01(slot, visit, 15) * DEPTH_BANDS.length),
        sizeScale: 0.95 + hash01(slot, visit, 160) * 0.1,
        direction,
        exitDirection: hash01(slot, visit, 16) < 0.5 ? -1 : 1,
        // 锚点覆盖整个鱼缸宽度且与入场方向脱钩：不再都挤在入场那一侧。
        anchor: (hash01(slot, visit, 17) - 0.5) * 1.7,
        y: 0.6 + hash01(slot, visit, 18) * 1.7,
        exitLift: (hash01(slot, visit, 19) - 0.5) * 0.9,
        // 入场高度与目标高度脱钩，进出场的鱼不会在屏幕边缘挤到同一水平线上。
        entryLift: (hash01(slot, visit, 87) - 0.5) * 1.1,
        wanderAmp: 1.35 + hash01(slot, visit, 1) * 1.05,
        wanderFrequency: 1.1 + hash01(slot, visit, 2) * 0.75,
        wanderPhase: hash01(slot, visit, 3) * Math.PI * 2,
        verticalAmp: 0.16 + hash01(slot, visit, 4) * 0.18,
        verticalFrequency: 1.1 + hash01(slot, visit, 5) * 0.9,
        pace: 0.68 + hash01(slot, visit, 6) * 0.26,
        // 每条鱼的巡游谐波参数各不相同，运动节奏不再千人一面。
        cruiseRate1: 0.16 + hash01(slot, visit, 80) * 0.17,
        cruiseRate2: 0.36 + hash01(slot, visit, 81) * 0.3,
        wobbleAmp: 0.2 + hash01(slot, visit, 82) * 0.3,
        wobbleRate: 0.33 + hash01(slot, visit, 83) * 0.32,
        driftAmp: 0.22 + hash01(slot, visit, 84) * 0.42,
        driftRate: 0.045 + hash01(slot, visit, 85) * 0.075,
        driftPhase: hash01(slot, visit, 86) * Math.PI * 2,
      };
      offset += enterDuration + dwellSeconds + exitDuration;
      return event;
    });
    bySlot.push({ cycleOrigin, events });
  }

  // 前十三次出场先使用一副随机洗匀的鱼种牌，保证所有贴图都会实际出现。
  // 小鱼群与海马伴游组作为第 14、15 个出场类型参与排期。
  // 30 条鱼无法也无需各占一层：不同鱼种可以共享层，同类在时间上重叠时才避让。
  const all = bySlot.flatMap(({ events }) => events).sort((a, b) => a.start - b.start || a.slot - b.slot);
  const bag = shuffledSpeciesBag();
  const speciesCount = FISH_SPECS.length + 2;
  all.forEach((event, order) => {
    event.speciesIndex = order < bag.length ? bag[order] : Math.floor(hash01(event.slot, event.visit, 20) * speciesCount);
    if (event.speciesIndex === SEAHORSE_GROUP.speciesIndex) event.speciesIndex = SEAHORSE_GROUP_INDEX;
    event.layer = event.slot % DEPTH_BANDS.length;
  });
  // 每类小组共用一套成员实体池，因此同类小组不能时间重叠；重叠时退回一条普通鱼。
  const groupEvents = new Map([[SCHOOL_INDEX, []], [SEAHORSE_GROUP_INDEX, []]]);
  all.forEach((event) => {
    const peers = groupEvents.get(event.speciesIndex);
    if (!peers) return;
    if (peers.some((other) => cyclicOverlap(event, other))) {
      event.speciesIndex = Math.floor(hash01(event.slot, event.visit, 22) * FISH_SPECS.length);
    } else {
      peers.push(event);
    }
  });
  // 保证每个循环至少有一队小鱼和一组海马，且两种小组可同时出现。
  if (!all.some((event) => event.speciesIndex === SCHOOL_INDEX)) {
    const candidates = all.filter((event) => event.speciesIndex !== SEAHORSE_GROUP_INDEX);
    candidates[Math.floor(hash01(99, 1, 7) * candidates.length)].speciesIndex = SCHOOL_INDEX;
  }
  if (!all.some((event) => event.speciesIndex === SEAHORSE_GROUP_INDEX)) {
    const candidates = all.filter((event) => event.speciesIndex !== SCHOOL_INDEX);
    candidates[Math.floor(hash01(99, 2, 7) * candidates.length)].speciesIndex = SEAHORSE_GROUP_INDEX;
  }
  // 优先使用各鱼的层偏好；同类冲突时尝试随机候选，最后穷举十层保证可修复。
  const conflictKey = (index) => index === SEAHORSE_GROUP_INDEX ? SEAHORSE_GROUP.speciesIndex : index;
  const improveOrder = [...all].sort((a, b) => hash01(a.slot, a.visit, 31) - hash01(b.slot, b.visit, 31));
  improveOrder.forEach((event) => {
    const candidates = [event.layerPreference];
    for (let k = 0; k < DEPTH_BANDS.length; k += 1) {
      candidates.push(Math.floor(hash01(event.slot, event.visit, 41 + k) * DEPTH_BANDS.length));
    }
    for (let layer = 0; layer < DEPTH_BANDS.length; layer += 1) candidates.push(layer);
    for (const layer of candidates) {
      if (layer === event.layer) continue;
      const conflict = all.some((other) => other !== event && other.layer === layer
        && conflictKey(other.speciesIndex) === conflictKey(event.speciesIndex) && cyclicOverlap(event, other));
      if (!conflict) {
        event.layer = layer;
        break;
      }
    }
  });
  return bySlot;
}

const FISH_SCHEDULE = buildFishSchedule();

export function sampleFishEvent(slot, time) {
  const schedule = FISH_SCHEDULE[slot];
  const cycle = Math.floor((time - schedule.cycleOrigin) / ECO_DURATION);
  const cycleStart = schedule.cycleOrigin + cycle * ECO_DURATION;
  const local = time - cycleStart;
  const event = schedule.events.find((candidate) => local >= candidate.offset && local < candidate.offset + candidate.enterDuration + candidate.dwellSeconds + candidate.exitDuration)
    || schedule.events[schedule.events.length - 1];
  const start = cycleStart + event.offset;
  const enterEnd = start + event.enterDuration;
  const wanderStart = enterEnd;
  const exitStart = wanderStart + event.dwellSeconds;
  const end = exitStart + event.exitDuration;
  const phase = time < wanderStart ? 'entering' : time < exitStart ? 'wandering' : 'exiting';
  const phaseStart = phase === 'entering' ? start : phase === 'wandering' ? wanderStart : exitStart;
  const phaseEnd = phase === 'entering' ? wanderStart : phase === 'wandering' ? exitStart : end;
  return {
    ...event,
    start,
    enterEnd,
    wanderStart,
    exitStart,
    end,
    cycle,
    active: true,
    phase,
    phaseProgress: Math.max(0, Math.min(1, (time - phaseStart) / (phaseEnd - phaseStart))),
    dwellRemaining: Math.max(0, exitStart - Math.max(time, wanderStart)),
    progress: Math.max(0, Math.min(1, (time - start) / (end - start))),
  };
}

export function getFishSchedule() {
  return FISH_SCHEDULE.map(({ events }) => events.map((event) => ({
    ...event,
    floatingPauses: event.floatingPauses.map((pause) => ({ ...pause })),
    dartBursts: event.dartBursts.map((dart) => ({ ...dart })),
  })));
}
