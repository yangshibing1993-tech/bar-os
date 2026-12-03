import * as THREE from 'three';
import { createPaperKit } from './paper.js';
import {
  ECO_DURATION,
  DEPTH_BANDS,
  FISH_SPECS,
  FISH_SLOTS,
  MOVING_EGGS,
  SEABED_EGGS,
  SCHOOL,
  SCHOOL_INDEX,
  SEAHORSE_GROUP,
  SEAHORSE_GROUP_INDEX,
  MAX_VISIBLE_FISH,
  speciesWidth,
  hash01,
  sampleFishEvent,
  getFishSchedule,
} from './ecosystem.js';
import {
  isStopMotionEnabled,
  setStopMotion,
  quantizeTime,
  frameOf,
  boil,
} from './stopmotion.js';

window.__SCENE_READY__ = false;
window.__SCENE_ERROR__ = null;
const params = new URLSearchParams(location.search);
const CAPTURE_MODE = params.get('capture') === '1';
const EMBED_MODE = params.get('embed') === '1';
const T_PARAM = params.get('t');
window.__CAPTURE_MODE__ = CAPTURE_MODE;
document.body.classList.toggle('capture', CAPTURE_MODE);
document.body.classList.toggle('embed', EMBED_MODE);

const SEED = 20261130;
function mulberry32(a) {
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(SEED);
const DURATION = 240;
const TAU = Math.PI * 2;
// 在既有游速基础上再降 15%：最高巡游/冲刺速度同步缩小，排期时长不变。
// 240s 循环、进出场时刻与层避让关系保持原样（彩蛋速度不受影响）。
const SWIM_SPEED = 0.85 * 0.85;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smoothstep = THREE.MathUtils.smoothstep;
const container = document.getElementById('scene');
const loading = document.getElementById('loading');
const errorPanel = document.getElementById('error');
const playButton = document.getElementById('play');
const playIcon = document.getElementById('play-icon');
const timeline = document.getElementById('timeline');
const timeNode = document.getElementById('time');
const statsNode = document.getElementById('stats');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.name = '纸海 · 十层生态与七枚彩蛋';
scene.background = new THREE.Color(0x071d31);
const camera = new THREE.OrthographicCamera(-6, 6, 2, -2, 0.1, 60);
camera.name = '正交侧视 · 两层场景与十层生物活动空间';
camera.position.set(0, 1.35, 10);
camera.lookAt(0, 1.35, 0);

scene.add(new THREE.HemisphereLight(0xd8f3eb, 0x173d5a, 1.8));
const key = new THREE.DirectionalLight(0xffe8bf, 2.2);
key.position.set(-5, 7, 8);
scene.add(key);

const paper = createPaperKit(rand);
const environment = new THREE.Group();
environment.name = '背景4（最后） · 中景3 · 前景2（左）+1（右，最前）';
scene.add(environment);
const BACK_Z = -4;
const FRONT_Z = -2.4;
const NEAR_Z = -0.65;
const sceneLayers = [];
const swayLayers = [];
// 排布与"总场景"参考图一致：4 背景满幅最后，3 中景贴底，
// 1/2 为左右两片最前前景；鱼群活动层夹在 4 与 3、3 与 1/2 之间。
const sceneLayerSpecs = [
  { file: '4背景.png', name: '背景 · 图层4（最后）', z: BACK_Z, anchor: 'full' },
  { file: '3中景岩石和海草.png', name: '中景 · 岩石与海草（图层3）', z: FRONT_Z, anchor: 'bottom', sway: 'benthic' },
  { file: '2左侧前景深色海草剪纸造型.png', name: '前景 · 左侧深色海藻（图层2）', z: NEAR_Z, anchor: 'left', sway: 'benthic' },
  { file: '1右侧前景深色剪纸海藻.png', name: '前景 · 右侧深色海藻（图层1）', z: NEAR_Z + 0.02, anchor: 'right', sway: 'frame' },
];
const BACKGROUND_ASPECT = 2560 / 720;
const VIEW_HEIGHT = 4;
const VIEW_CENTER_Y = 1.35;
const VIEW_BOTTOM = VIEW_CENTER_Y - VIEW_HEIGHT / 2;
// 摆尾只沿 UV.x 变化；32×2 已足够平滑，避免 30 鱼时承担无视觉收益的近 16 万三角形。
const UNIT_PLANE = new THREE.PlaneGeometry(1, 1, 32, 2);

const bubbles = [];
let bubbleScaleX = 1;
for (let i = 0; i < 9; i += 1) {
  const bubble = paper.createBubble(0.025 + rand() * 0.035, i % 3 === 0 ? 0xc4e5da : 0x8dcbc8);
  const baseX = (i % 2 ? 1 : -1) * (2.6 + rand() * 1.55);
  const seed = { phase: rand(), speed: i % 3 === 0 ? 2 : 1, drift: rand() * TAU };
  bubble.position.set(baseX, 0.4 + seed.phase * 2.4, FRONT_Z + 0.12);
  scene.add(bubble);
  bubbles.push({ bubble, baseX, seed });
}

function injectSwimDeformation(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSwimPhase = uniforms.uSwimPhase;
    shader.uniforms.uSwimAmp = uniforms.uSwimAmp;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSwimPhase;\nuniform float uSwimAmp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float tailWeight = smoothstep(0.42, 1.0, uv.x);
        float bodyWeight = smoothstep(0.12, 1.0, uv.x);
        float swimWave = sin(uSwimPhase - uv.x * 2.4);
        transformed.z += swimWave * uSwimAmp * (bodyWeight * 0.18 + tailWeight);
        transformed.y += sin(uSwimPhase - uv.x * 1.5) * uSwimAmp * tailWeight * 0.08;
      `);
  };
  material.customProgramCacheKey = () => 'paper-ecosystem-swim-v1';
}

function injectPlantSway(material, mode) {
  const uniforms = { uSwayTime: { value: 0 } };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSwayTime = uniforms.uSwayTime;
    const deformation = mode === 'benthic' ? `
      float rootWeight = smoothstep(0.18, 0.78, uv.y);
      float currentA = sin(uSwayTime * ${TAU / 12} + uv.x * 8.0 + uv.y * 2.0);
      float currentB = sin(uSwayTime * ${TAU / 20} + uv.x * 15.0 - uv.y * 3.0);
      transformed.x += (currentA * 0.045 + currentB * 0.018) * rootWeight;
      transformed.y += cos(uSwayTime * ${TAU / 15} + uv.x * 9.0) * 0.008 * rootWeight;
    ` : `
      float sideWeight = pow(abs(uv.x - 0.5) * 2.0, 1.35);
      float tipWeight = 0.35 + (1.0 - uv.y) * 0.65;
      float currentA = sin(uSwayTime * ${TAU / 16} + uv.y * 4.0 + uv.x * 3.0);
      float currentB = sin(uSwayTime * ${TAU / 24} - uv.y * 7.0);
      transformed.x += (currentA * 0.042 + currentB * 0.015) * sideWeight * tipWeight;
      transformed.y += cos(uSwayTime * ${TAU / 20} + uv.x * 8.0) * 0.009 * sideWeight * (1.0 - uv.y);
    `;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSwayTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${deformation}`);
  };
  material.customProgramCacheKey = () => `paper-plant-sway-${mode}-v1`;
  return uniforms;
}

let assetsLoaded = false;
let viewWidth = 12;
let schoolScale = 1;
let fishStates = [];
let schoolStates = [];
let seahorseStates = [];
let movingEggStates = [];
let seabedEggStates = [];
const fishSlots = [];
const schoolMembers = [];
const seahorseMembers = [];
const movingEggs = [];
const seabedEggs = [];

function makeEntity(texture, name, deform) {
  const uniforms = { uSwimPhase: { value: 0 }, uSwimAmp: { value: 0.02 } };
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    side: THREE.DoubleSide,
    transparent: true,
    alphaTest: 0.08,
    depthWrite: true,
    toneMapped: false,
  });
  if (deform) injectSwimDeformation(material, uniforms);
  const plane = new THREE.Mesh(UNIT_PLANE, material);
  plane.frustumCulled = false;
  plane.name = `${name} · PNG 面片`;
  const root = new THREE.Group();
  root.name = `${name} · 生态调度`;
  root.rotation.order = 'YXZ';
  root.visible = false;
  root.add(plane);
  scene.add(root);
  return { root, material, uniforms, aspect: texture.image.width / texture.image.height, texture, width: 1 };
}

function setTexture(entity, texture) {
  if (entity.texture === texture) return;
  entity.texture = texture;
  entity.material.map = texture;
  entity.aspect = texture.image.width / texture.image.height;
}

function getFishTexture(event) {
  const base = fishTexturesGlobal[event.speciesIndex];
  const options = [base, ...(fishVariantTexturesGlobal[event.speciesIndex] || [])];
  // 同一事件的变体选择固定，不随循环周期改变，保证 240 秒首尾完全一致。
  const choice = Math.floor(hash01(event.slot, event.visit, 140) * options.length);
  return options[choice] || base;
}

function applyBandLook(entity, layer) {
  const tint = [
    [0.78, 0.86, 0.94],
    [0.81, 0.88, 0.95],
    [0.84, 0.9, 0.96],
    [0.87, 0.92, 0.97],
    [0.9, 0.94, 0.98],
    [0.92, 0.95, 1],
    [0.94, 0.96, 1],
    [0.96, 0.98, 1],
    [0.98, 0.99, 1],
    [1, 1, 1],
  ][layer];
  entity.material.color.setRGB(...tint);
  entity.material.opacity = [0.86, 0.88, 0.9, 0.91, 0.92, 0.93, 0.94, 0.96, 0.98, 1][layer];
}

function sizeEntity(entity, width) {
  entity.width = width;
  entity.root.scale.set(width, width / entity.aspect, 1);
}

function smoothIntegral01(value) {
  const u = clamp(value, 0, 1);
  return u ** 3 - u ** 4 * 0.5;
}

function floatingClock(spec, stamp) {
  const local = stamp - spec.wanderStart;
  let offset = 0;
  for (const pause of spec.floatingPauses) {
    const { start, end, ramp } = pause;
    if (local < start - ramp) return local - offset;
    if (local < start) return local - offset - ramp * smoothIntegral01((local - start + ramp) / ramp);
    if (local <= end) return start - ramp * 0.5 - offset;
    if (local < end + ramp) return start - ramp * 0.5 - offset + ramp * smoothIntegral01((local - end) / ramp);
    offset += end - start + ramp;
  }
  return local - offset;
}

// 冲刺让运动时钟短暂加速，结构与悬浮停顿的减速完全对称。
function dartAdvance(spec, stamp) {
  const local = stamp - spec.wanderStart;
  let extra = 0;
  for (const dart of spec.dartBursts || []) {
    const { start, end, ramp, boost } = dart;
    if (local < start - ramp) break;
    if (local < start) { extra += boost * ramp * smoothIntegral01((local - start + ramp) / ramp); break; }
    if (local <= end) { extra += boost * (ramp * 0.5 + (local - start)); break; }
    if (local < end + ramp) { extra += boost * (ramp * 0.5 + (end - start) + ramp * smoothIntegral01((local - end) / ramp)); break; }
    extra += boost * (end - start + ramp);
  }
  return extra;
}

function motionClock(spec, stamp) {
  return floatingClock(spec, stamp) + dartAdvance(spec, stamp);
}

// 巡游段几何：两组低速调制叠加在路径上，巡游速度持续变化而非匀速；
// 谐波频率、摆动比例与锚点漂移全部逐鱼随机，节奏互不重复。
function computeWanderGeometry(spec, baseX, wanderAmp, motionLocal) {
  const band = DEPTH_BANDS[spec.layer];
  const phase = spec.wanderPhase;
  const secondaryPhase = phase * 0.73 + (spec.phaseOffset ?? 0);
  const cruiseOffset = Math.sin(phase) * 0.85 + Math.sin(secondaryPhase) * 0.26;
  const rate1 = spec.cruiseRate1 ?? 0.24;
  const rate2 = spec.cruiseRate2 ?? 0.53;
  const wobbleAmp = spec.wobbleAmp ?? 0.32;
  const wobbleRate = spec.wobbleRate ?? 0.43;
  const cruise = motionLocal + Math.sin(motionLocal * rate1 * SWIM_SPEED + phase) * 0.85
    + Math.sin(motionLocal * rate2 * SWIM_SPEED + secondaryPhase) * 0.26 - cruiseOffset;
  const horizontal = cruise * spec.wanderFrequency * 0.18 * SWIM_SPEED;
  const vertical = cruise * spec.verticalFrequency * 0.32 * SWIM_SPEED;
  return {
    x: baseX + (spec.driftAmp ?? 0) * Math.sin(motionLocal * (spec.driftRate ?? 0.06) * SWIM_SPEED + (spec.driftPhase ?? 0))
      + wanderAmp * (
        Math.sin(horizontal + phase) - Math.sin(phase)
        + wobbleAmp * (Math.sin(horizontal * wobbleRate + secondaryPhase) - Math.sin(secondaryPhase))
      ),
    y: spec.y + spec.verticalAmp * (
      0.76 * (Math.sin(vertical + secondaryPhase) - Math.sin(secondaryPhase))
      + 0.24 * (Math.sin(vertical * 0.47 + phase) - Math.sin(phase))
    ),
    z: band.z + Math.cos(horizontal * 0.71 + phase) * 0.035,
  };
}

// 完整的"基准路径"查询：纯函数，不含任何避让修正。
// 避让预测会反复调用它读取其他鱼在未来时刻的位置。
function computeFishPath(spec, width, stamp) {
  const band = DEPTH_BANDS[spec.layer];
  const halfW = viewWidth / 2;
  const offscreenMargin = width * 0.9 + 0.65;
  const wanderAmp = Math.min(spec.wanderAmp, viewWidth * 0.17);
  const safeHalf = Math.max(0.1, halfW - width * 0.58 - 0.22 - wanderAmp - (spec.driftAmp ?? 0));
  const baseX = clamp(spec.anchor * safeHalf, -safeHalf, safeHalf);
  const phase = spec.wanderPhase;
  const wanderAt = (s) => {
    const realLocal = s - spec.wanderStart;
    const point = computeWanderGeometry(spec, baseX, wanderAmp, motionClock(spec, s));
    point.y += Math.sin(realLocal * TAU / 12 + phase) * 0.018;
    return point;
  };
  if (stamp < spec.wanderStart) {
    const progress = clamp((stamp - spec.start) / spec.enterDuration, 0, 1);
    const eased = smoothstep(progress, 0, 1);
    const envelope = Math.sin(Math.PI * progress) ** 2;
    const target = wanderAt(spec.wanderStart);
    const startX = spec.direction === 1 ? -halfW - offscreenMargin : halfW + offscreenMargin;
    return {
      x: lerp(startX, target.x, eased),
      y: target.y + (1 - eased) * (spec.entryLift ?? spec.exitLift * 0.35) + Math.sin(progress * TAU * 1.4 + phase) * 0.07 * envelope,
      z: band.z + (target.z - band.z) * eased,
    };
  }
  if (stamp < spec.exitStart) return wanderAt(stamp);
  const progress = clamp((stamp - spec.exitStart) / spec.exitDuration, 0, 1);
  const eased = smoothstep(progress, 0, 1);
  const envelope = Math.sin(Math.PI * progress) ** 2;
  const start = wanderAt(spec.exitStart);
  const endX = spec.exitDirection === 1 ? halfW + offscreenMargin : -halfW - offscreenMargin;
  return {
    x: lerp(start.x, endX, eased),
    y: lerp(start.y, clamp(start.y + spec.exitLift, 0.55, 2.45), eased) + Math.sin(progress * TAU * 1.7 + phase) * 0.12 * envelope,
    z: lerp(start.z, band.z, eased),
  };
}

function positionFish(entity, spec, time, phaseOffset) {
  const band = DEPTH_BANDS[spec.layer];
  const intrinsicWidth = spec.lengthCm ? speciesWidth(spec, entity.aspect) : spec.width;
  sizeEntity(entity, intrinsicWidth * (band.fishScale ?? band.scale) * schoolScale);
  spec.phaseOffset = phaseOffset;
  const halfW = viewWidth / 2;
  const wanderAmp = Math.min(spec.wanderAmp, viewWidth * 0.17);
  const safeHalf = Math.max(0.1, halfW - entity.width * 0.58 - 0.22 - wanderAmp - (spec.driftAmp ?? 0));
  const baseX = clamp(spec.anchor * safeHalf, -safeHalf, safeHalf);
  const pathAt = (stamp) => computeFishPath(spec, entity.width, stamp);
  const point = pathAt(time);
  const previous = pathAt(Math.max(spec.start, time - 0.035));
  const next = pathAt(Math.min(spec.end, time + 0.035));
  const dx = next.x - previous.x;
  const dy = next.y - previous.y;
  const dz = next.z - previous.z;
  let heading = { dx, dy, dz };
  let swimTime = time;
  const local = time - spec.wanderStart;
  const floatingPause = spec.phase === 'wandering'
    ? spec.floatingPauses.find((pause) => local >= pause.start && local <= pause.end)
    : null;
  if (spec.phase === 'wandering') {
    const motionLocal = motionClock(spec, time);
    swimTime = spec.wanderStart + motionLocal;
    const before = computeWanderGeometry(spec, baseX, wanderAmp, motionLocal - 0.04);
    const after = computeWanderGeometry(spec, baseX, wanderAmp, motionLocal + 0.04);
    heading = { dx: after.x - before.x, dy: after.y - before.y, dz: after.z - before.z };
  }
  const effort = clamp(Math.hypot(dx, dy, dz) / 0.07 / Math.max(1, viewWidth * 0.12), 0.06, 1.7);
  entity.root.position.set(point.x, point.y, point.z);
  // 停顿期间仍使用路径切线，速度归零不会让 PNG 突然翻转。
  entity.root.rotation.y = Math.atan2(heading.dz, -heading.dx);
  entity.root.rotation.x = clamp(-Math.atan2(heading.dy, Math.abs(heading.dx) + 0.05), -0.2, 0.2);
  entity.root.rotation.z = Math.sin(time * TAU * 0.7 + phaseOffset) * 0.022;
  entity.uniforms.uSwimPhase.value = TAU * (swimTime * (spec.tailRate || 0.5) * spec.pace * SWIM_SPEED + phaseOffset * 0.13);
  entity.uniforms.uSwimAmp.value = (spec.swimAmp || 0.015) * (0.35 + effort * 0.65);
  return {
    name: spec.name,
    active: true,
    onscreen: point.x + entity.width / 2 > -halfW && point.x - entity.width / 2 < halfW,
    layer: spec.layer,
    layerLabel: band.label,
    direction: heading.dx >= 0 ? 1 : -1,
    velocityX: dx,
    yaw: entity.root.rotation.y,
    effort,
    position: entity.root.position.toArray(),
    width: entity.width,
    height: entity.width / entity.aspect,
    aspect: entity.aspect,
    progress: spec.progress,
    phase: spec.phase,
    phaseProgress: spec.phaseProgress,
    floating: Boolean(floatingPause),
    floatingPauseCount: spec.floatingPauses.length,
    dwellSeconds: spec.dwellSeconds,
    dwellRemaining: spec.dwellRemaining,
    eventStart: spec.start,
    eventEnd: spec.end,
    wanderStart: spec.wanderStart,
    exitStart: spec.exitStart,
    spec,
  };
}

function positionMoving(entity, spec, progress, time, phaseOffset) {
  const band = DEPTH_BANDS[spec.layer];
  sizeEntity(entity, spec.width * band.scale * schoolScale);
  const margin = entity.width * 0.9 + 0.65;
  const left = -viewWidth / 2 - margin;
  const right = viewWidth / 2 + margin;
  const wanderAmp = spec.wanderAmp ?? spec.width * 0.55;
  const wanderFrequency = spec.wanderFrequency ?? 1.3;
  const wanderPhase = spec.wanderPhase ?? phaseOffset;
  const verticalAmp = spec.verticalAmp ?? 0.1;
  const verticalFrequency = spec.verticalFrequency ?? 1.5;
  const pace = spec.pace ?? 1;
  const pointAt = (value) => {
    const envelope = Math.sin(Math.PI * value) ** 2;
    const eased = value - Math.sin(value * TAU) * 0.045 * pace;
    const baseX = spec.direction === 1 ? lerp(left, right, eased) : lerp(right, left, eased);
    const wander = value * TAU * wanderFrequency + wanderPhase;
    const vertical = value * TAU * verticalFrequency + wanderPhase * 0.73;
    return {
      x: baseX + Math.sin(wander) * wanderAmp * envelope * spec.direction,
      y: spec.y + (Math.sin(vertical) * verticalAmp + Math.sin(wander * 0.61) * 0.045) * envelope + Math.sin(time * TAU / 12 + phaseOffset) * 0.025,
      z: band.z + Math.cos(wander) * 0.045 * envelope,
    };
  };
  const point = pointAt(progress);
  const previousProgress = clamp(progress - 0.003, 0, 1);
  const nextProgress = clamp(progress + 0.003, 0, 1);
  const previous = pointAt(previousProgress);
  const next = pointAt(nextProgress);
  const dx = next.x - previous.x;
  const dy = next.y - previous.y;
  const dz = next.z - previous.z;
  const effort = clamp(Math.hypot(dx, dy, dz) / Math.max(0.001, nextProgress - previousProgress) / (right - left), 0.25, 1.7);
  const wave = progress * TAU * 2 + phaseOffset;
  entity.root.position.set(point.x, point.y, point.z);
  // 所有 PNG 头部朝本地 -X；偏航角跟随真实切线，折返时连续掉头。
  entity.root.rotation.y = Math.atan2(dz, -dx);
  entity.root.rotation.x = clamp(-Math.atan2(dy, Math.abs(dx) + 0.05), -0.2, 0.2);
  entity.root.rotation.z = Math.sin(wave) * 0.025 * spec.direction;
  entity.uniforms.uSwimPhase.value = TAU * (time * (spec.tailRate || 0.5) * pace + phaseOffset * 0.13);
  entity.uniforms.uSwimAmp.value = (spec.swimAmp || 0.015) * (0.55 + effort * 0.45);
  const halfW = viewWidth / 2;
  return {
    name: spec.name,
    active: true,
    onscreen: point.x + entity.width / 2 > -halfW && point.x - entity.width / 2 < halfW,
    layer: spec.layer,
    layerLabel: band.label,
    direction: spec.direction,
    velocityX: dx,
    yaw: entity.root.rotation.y,
    effort,
    position: entity.root.position.toArray(),
    width: entity.width,
    progress,
    eventStart: spec.start,
    eventEnd: spec.end,
  };
}

function positionVerticalEgg(entity, spec, time) {
  const band = DEPTH_BANDS[spec.layer];
  sizeEntity(entity, spec.width * band.scale * schoolScale);
  const height = entity.width / entity.aspect;
  const top = camera.top + height * 0.7 + 0.3;
  const enterEnd = spec.start + 10;
  const exitStart = spec.end - 10;
  let y = top;
  let phase = 'hidden';
  if (time >= spec.start && time < enterEnd) {
    y = lerp(top, spec.y, smoothstep(time, spec.start, enterEnd));
    phase = 'descending';
  } else if (time >= enterEnd && time < exitStart) {
    y = spec.y;
    phase = 'suspended';
  } else if (time >= exitStart && time < spec.end) {
    y = lerp(spec.y, top, smoothstep(time, exitStart, spec.end));
    phase = 'ascending';
  }
  const x = spec.xAnchor * Math.max(0.5, viewWidth / 2 - entity.width * 0.65);
  entity.root.position.set(x, y, band.z);
  entity.root.rotation.set(0, 0, 0);
  entity.uniforms.uSwimAmp.value = 0;
  return {
    name: spec.name,
    active: true,
    onscreen: y - height / 2 < camera.top && y + height / 2 > camera.bottom,
    layer: spec.layer,
    layerLabel: band.label,
    position: entity.root.position.toArray(),
    width: entity.width,
    phase,
    velocityX: 0,
    eventStart: spec.start,
    eventEnd: spec.end,
  };
}

function resize() {
  const aspect = innerWidth / innerHeight;
  viewWidth = VIEW_HEIGHT * aspect;
  camera.left = -viewWidth / 2;
  camera.right = viewWidth / 2;
  camera.top = VIEW_HEIGHT / 2;
  camera.bottom = -VIEW_HEIGHT / 2;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  sceneLayers.forEach((layer) => {
    const { anchor, width, height } = layer.userData;
    if (anchor === 'left' || anchor === 'right') {
      // 前景侧景随可视宽度等比缩放（占总场景的比例与参考图一致），
      // 左侧贴左贴底（自海底生长），右侧贴右贴顶（自水面垂下）。
      const fit = clamp(viewWidth / (BACKGROUND_ASPECT * VIEW_HEIGHT), 0.42, 1);
      layer.scale.setScalar(fit);
      layer.position.x = anchor === 'left'
        ? -viewWidth / 2 + (width * fit) / 2
        : viewWidth / 2 - (width * fit) / 2;
      layer.position.y = anchor === 'left'
        ? VIEW_BOTTOM + (height * fit) / 2
        : VIEW_BOTTOM + VIEW_HEIGHT - (height * fit) / 2;
    } else {
      layer.scale.x = viewWidth / (BACKGROUND_ASPECT * VIEW_HEIGHT);
    }
  });
  bubbleScaleX = viewWidth / (BACKGROUND_ASPECT * VIEW_HEIGHT);
  schoolScale = clamp(viewWidth / (BACKGROUND_ASPECT * VIEW_HEIGHT), 0.4, 1.35);
  if (assetsLoaded && paused) {
    window.__SCENE_READY__ = false;
    sample(simT);
    draw();
    window.__SCENE_READY__ = true;
  }
}

async function loadSceneAssets() {
  const loader = new THREE.TextureLoader();
  const prepare = (texture, name) => {
    texture.name = name;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return texture;
  };
  const layerTextures = await Promise.all(sceneLayerSpecs.map((spec) => loader.loadAsync(`./background/${spec.file}`)));
  layerTextures.forEach((texture, index) => {
    const spec = sceneLayerSpecs[index];
    prepare(texture, `${spec.name} · 用户提供的独立合成层`);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.DoubleSide,
      transparent: index > 0,
      alphaTest: index > 0 ? 0.02 : 0,
      depthWrite: true,
      toneMapped: false,
    });
    // 各层按总场景比例（720px = 视图高 4）换算世界尺寸与锚点位置。
    const height = spec.anchor === 'full' ? VIEW_HEIGHT : VIEW_HEIGHT * (texture.image.height / 720);
    const width = spec.anchor === 'full' ? BACKGROUND_ASPECT * VIEW_HEIGHT : height * (texture.image.width / texture.image.height);
    const layer = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    layer.name = `${spec.name} · z=${spec.z}`;
    layer.position.set(0, VIEW_CENTER_Y, spec.z);
    if (spec.anchor === 'bottom') layer.position.y = VIEW_BOTTOM + height / 2;
    layer.userData.anchor = spec.anchor;
    layer.userData.width = width;
    layer.userData.height = height;
    environment.add(layer);
    sceneLayers.push(layer);
    if (spec.sway) swayLayers.push({ layer, mode: spec.sway, uniforms: injectPlantSway(material, spec.sway) });
  });

  fishTexturesGlobal = await Promise.all(FISH_SPECS.map((spec) => loader.loadAsync(`./textures/${spec.file}`).then((texture) => prepare(texture, `${spec.name} · 用户贴图`))));
  fishVariantTexturesGlobal = await Promise.all(FISH_SPECS.map(async (spec) => {
    const baseName = spec.file.replace(/\.png$/, '');
    return Promise.all(Array.from({ length: 5 }, (_, index) => {
      const file = `${baseName}-v${index + 1}.png`;
      return loader.loadAsync(`./textures/variants/${file}`)
        .then((texture) => prepare(texture, `${spec.name} · 变体 ${index + 1}`));
    }));
  }));
  for (let slot = 0; slot < FISH_SLOTS; slot += 1) {
    fishSlots.push(makeEntity(fishTexturesGlobal[slot % FISH_SPECS.length], `鱼槽${slot + 1}`, true));
  }
  const schoolTextures = await Promise.all(SCHOOL.members.map((member) => loader.loadAsync(`./textures/${member.file}`).then((texture) => prepare(texture, `${SCHOOL.name} · 成员贴图`))));
  schoolTextures.forEach((texture, index) => schoolMembers.push(makeEntity(texture, `${SCHOOL.name}·${index + 1}`, true)));
  SEAHORSE_GROUP.members.forEach((_, index) => {
    seahorseMembers.push(makeEntity(fishTexturesGlobal[SEAHORSE_GROUP.speciesIndex], `${SEAHORSE_GROUP.name}·${index + 1}`, true));
  });
  const movingTextures = await Promise.all(MOVING_EGGS.map((spec) => loader.loadAsync(`./textures/${spec.file}`).then((texture) => prepare(texture, `${spec.name} · 用户彩蛋贴图`))));
  movingTextures.forEach((texture, index) => movingEggs.push(makeEntity(texture, MOVING_EGGS[index].name, MOVING_EGGS[index].deform)));
  const seabedTextures = await Promise.all(SEABED_EGGS.map((spec) => loader.loadAsync(`./textures/${spec.file}`).then((texture) => prepare(texture, `${spec.name} · 用户彩蛋贴图`))));
  seabedTextures.forEach((texture, index) => seabedEggs.push(makeEntity(texture, SEABED_EGGS[index].name, false)));
  resize();
}

function updateUi(t) {
  const wrapped = ((t % DURATION) + DURATION) % DURATION;
  timeline.value = wrapped.toFixed(2);
  timeNode.value = `${wrapped.toFixed(2).padStart(6, '0')} / 240`;
}
function updatePlayControl() {
  playButton.setAttribute('aria-label', paused ? '播放动画' : '暂停动画');
  playIcon.innerHTML = paused ? '<path d="M6 3.8 16 10 6 16.2z"/>' : '<path d="M5 4h3v12H5zm7 0h3v12h-3z"/>';
}

// 小组成员共享进出场景与活动层，但保留各自的体型、摆尾和路径相位。
// 小鱼是 3+2 的宽松队伍；海马错位伴游，速度和垂直节奏差异更明显，不排成整齐队列。
function deriveMemberSpec(spec, group, memberIndex) {
  const h = (channel) => hash01(spec.slot * 11 + memberIndex, spec.visit, 120 + channel);
  const member = group.members[memberIndex];
  const loose = group.mode === 'loose';
  const schoolPositions = [
    [-0.055, 0.17], [0, 0.2], [0.055, 0.16],
    [-0.028, -0.17], [0.028, -0.2],
  ];
  const loosePositions = [[-0.09, -0.12], [0.055, 0.28], [-0.025, -0.3], [0.11, 0.12]];
  const [baseX, baseY] = (loose ? loosePositions : schoolPositions)[memberIndex];
  const formX = baseX + (h(9) - 0.5) * (loose ? 0.045 : 0.018);
  const formY = baseY + (h(10) - 0.5) * (loose ? 0.22 : 0.08);
  return {
    ...spec,
    name: `${group.name}·${memberIndex + 1}`,
    lengthCm: member.lengthCm,
    sizeBias: member.sizeBias,
    sizeScale: 0.95 + h(14) * 0.1,
    groupScale: group.groupScale,
    tailRate: loose ? 0.62 + h(1) * 0.35 : 1.2 + h(1) * 0.5,
    swimAmp: loose ? 0.014 + h(2) * 0.008 : 0.028 + h(2) * 0.008,
    anchor: clamp(spec.anchor + formX, -0.85, 0.85),
    y: clamp(spec.y + formY, 0.5, 2.4),
    entryLift: (spec.entryLift ?? 0) + (h(5) - 0.5) * (loose ? 0.42 : 0.25),
    exitLift: spec.exitLift + (h(6) - 0.5) * (loose ? 0.36 : 0.2),
    wanderAmp: spec.wanderAmp * (loose ? 0.65 + h(11) * 0.35 : 0.85),
    driftAmp: (spec.driftAmp ?? 0) * (loose ? 0.75 + h(12) * 0.55 : 0.8),
    wanderPhase: spec.wanderPhase + (h(7) - 0.5) * (loose ? 2.8 : 0.6),
    verticalAmp: spec.verticalAmp * (loose ? 0.75 + h(13) * 0.7 : 0.8) + 0.03,
    pace: spec.pace * (loose ? 0.72 + h(8) * 0.56 : 0.9 + h(8) * 0.2),
  };
}

// 沸腾（boiling）：真实定格里纸偶每帧都会被手碰出微小位移。
// 位移与旋转统一增强 50%；只作用于每帧重新绝对定位的实体，不会逐帧累积。
// 确定性哈希保证循环首尾像素一致，背景层与气泡保持不动。
function applyBoil(wrapped) {
  const frame = frameOf(wrapped);
  const strength = 1.5;
  const roots = [];
  fishSlots.forEach((entity) => roots.push(entity.root));
  schoolMembers.forEach((entity) => roots.push(entity.root));
  seahorseMembers.forEach((entity) => roots.push(entity.root));
  movingEggs.forEach((entity) => roots.push(entity.root));
  seabedEggs.forEach((entity) => roots.push(entity.root));
  roots.forEach((root, index) => {
    if (!root.visible) return;
    root.position.x += boil(frame, index * 3 + 11) * 0.00255 * strength;
    root.position.y += boil(frame, index * 3 + 12) * 0.0018 * strength;
    root.rotation.z += boil(frame, index * 3 + 13) * 0.00225 * strength;
  });
}

function sample(t) {
  let wrapped = ((t % DURATION) + DURATION) % DURATION;
  // 定格抽帧：时间吸附到 12 fps 整帧，"一拍二"的阶梯式运动。
  if (isStopMotionEnabled()) wrapped = quantizeTime(wrapped);
  swayLayers.forEach(({ uniforms }) => { uniforms.uSwayTime.value = wrapped; });
  schoolStates = [];
  seahorseStates = [];
  fishStates = fishSlots.map((entity, slot) => {
    const event = sampleFishEvent(slot, wrapped);
    const group = event.speciesIndex === SCHOOL_INDEX
      ? { definition: SCHOOL, index: SCHOOL_INDEX, entities: schoolMembers }
      : event.speciesIndex === SEAHORSE_GROUP_INDEX
        ? { definition: SEAHORSE_GROUP, index: SEAHORSE_GROUP_INDEX, entities: seahorseMembers }
        : null;
    if (group) {
      // 小组事件隐藏鱼槽本体，只让对应成员实体上场；两类小组可同时出现。
      entity.root.visible = false;
      const { definition, index, entities } = group;
      const groupSpec = { ...event, name: definition.name, tailRate: 1, swimAmp: 0.02 };
      const states = definition.members.map((member, memberIndex) => {
        const memberEntity = entities[memberIndex];
        if (definition.mode === 'loose') {
          setTexture(memberEntity, getFishTexture({
            ...event,
            speciesIndex: definition.speciesIndex,
            visit: event.visit * definition.members.length + memberIndex,
          }));
        }
        memberEntity.root.visible = event.active;
        applyBandLook(memberEntity, event.layer);
        const state = positionFish(memberEntity, deriveMemberSpec(groupSpec, definition, memberIndex), wrapped, slot * 0.73 + (memberIndex + 1) * 1.13);
        return {
          ...state,
          active: event.active,
          onscreen: event.active && state.onscreen,
          speciesIndex: index,
          slot,
          eventId: event.id,
          cycle: event.cycle,
          grouped: true,
          groupMode: definition.mode,
          schoolie: index === SCHOOL_INDEX,
          textureName: memberEntity.texture.name,
        };
      });
      if (index === SCHOOL_INDEX) schoolStates = states;
      else seahorseStates = states;
      return { name: definition.name, active: false, onscreen: false, speciesIndex: index, slot, eventId: event.id, layer: event.layer, position: [0, 0, 0], width: 0, phase: 'wandering' };
    }
    const spec = { ...FISH_SPECS[event.speciesIndex], ...event };
    setTexture(entity, getFishTexture(event));
    entity.root.visible = event.active;
    applyBandLook(entity, event.layer);
    const state = positionFish(entity, spec, wrapped, slot * 0.73);
    return { ...state, active: event.active, onscreen: event.active && state.onscreen, speciesIndex: event.speciesIndex, slot, eventId: event.id, cycle: event.cycle, textureName: entity.texture.name };
  });
  if (!schoolStates.length) schoolMembers.forEach((member) => { member.root.visible = false; });
  if (!seahorseStates.length) seahorseMembers.forEach((member) => { member.root.visible = false; });
  movingEggStates = movingEggs.map((entity, index) => {
    const spec = MOVING_EGGS[index];
    const active = wrapped >= spec.start && wrapped < spec.end;
    const progress = clamp((wrapped - spec.start) / (spec.end - spec.start), 0, 1);
    entity.root.visible = active;
    applyBandLook(entity, spec.layer);
    const state = spec.vertical
      ? positionVerticalEgg(entity, spec, wrapped)
      : positionMoving(entity, spec, progress, wrapped, index * 0.91 + 0.4);
    return { ...state, active, onscreen: active && state.onscreen };
  });
  seabedEggStates = seabedEggs.map((entity, index) => {
    const spec = SEABED_EGGS[index];
    const active = wrapped >= spec.start && wrapped < spec.end;
    const band = DEPTH_BANDS[spec.layer];
    sizeEntity(entity, spec.width * band.scale * schoolScale);
    let y = -2.1;
    let phase = 'hidden';
    if (wrapped >= spec.start && wrapped < spec.riseEnd) {
      y = lerp(-2.1, spec.targetY, smoothstep(wrapped, spec.start, spec.riseEnd));
      phase = 'rising';
    } else if (wrapped >= spec.riseEnd && wrapped < spec.holdEnd) {
      y = spec.targetY;
      phase = 'holding';
    } else if (wrapped >= spec.holdEnd && wrapped < spec.end) {
      y = lerp(spec.targetY, -2.1, smoothstep(wrapped, spec.holdEnd, spec.end));
      phase = 'sinking';
    }
    entity.root.visible = active;
    entity.root.position.set(spec.x * schoolScale, y, band.z);
    entity.root.rotation.set(0, 0, index === 0 ? Math.sin(wrapped * TAU / 12) * 0.006 : 0);
    applyBandLook(entity, spec.layer);
    return {
      name: spec.name,
      active,
      onscreen: active && y + entity.width / entity.aspect / 2 > camera.bottom,
      layer: spec.layer,
      layerLabel: band.label,
      position: entity.root.position.toArray(),
      width: entity.width,
      phase,
      eventStart: spec.start,
      eventEnd: spec.end,
      holdSeconds: spec.holdEnd - spec.riseEnd,
    };
  });
  bubbles.forEach(({ bubble, baseX, seed }, index) => {
    const life = (seed.phase + (wrapped / DURATION) * seed.speed) % 1;
    const fade = smoothstep(life, 0, 0.1) * (1 - smoothstep(life, 0.86, 1));
    bubble.position.x = baseX * bubbleScaleX + Math.sin((wrapped / DURATION) * TAU * 2 + seed.drift + index * 0.2) * 0.075;
    bubble.position.y = 0.12 + life * 2.85;
    bubble.scale.setScalar(Math.max(0.001, fade));
  });
  if (isStopMotionEnabled()) applyBoil(wrapped);
  updateUi(wrapped);
}

const clock = new THREE.Clock();
const STEP = 1 / 60;
let acc = 0;
let simT = 0;
let paused = CAPTURE_MODE || T_PARAM !== null || matchMedia('(prefers-reduced-motion: reduce)').matches;
let captureState = null;
let statsAt = 0;
let fishTexturesGlobal = [];
let fishVariantTexturesGlobal = [];

function draw() {
  renderer.render(scene, camera);
  statsNode.style.display = paused || CAPTURE_MODE ? 'none' : '';
  const now = performance.now();
  if (!paused && now - statsAt > 600) {
    const fishCount = fishStates.filter((fish) => fish.active).length
      + schoolStates.filter((fish) => fish.active).length
      + seahorseStates.filter((fish) => fish.active).length;
    const eggCount = [...movingEggStates, ...seabedEggStates].filter((egg) => egg.active).length;
    statsNode.textContent = `10 fish layers · fish ${fishCount}/${MAX_VISIBLE_FISH} · eggs ${eggCount}/1`;
    statsAt = now;
  }
}
function animate() {
  const dt = Math.min(clock.getDelta(), 0.1);
  acc += dt;
  while (acc >= STEP) {
    acc -= STEP;
    simT = (simT + STEP) % DURATION;
  }
  sample(simT);
  draw();
}
function pause() {
  paused = true;
  renderer.setAnimationLoop(null);
  updatePlayControl();
  draw();
}

window.__seek = (t) => {
  if (!assetsLoaded) throw new Error('Scene assets are not loaded');
  window.__SCENE_READY__ = false;
  renderer.setAnimationLoop(null);
  const value = Number(t);
  paused = true;
  acc = 0;
  simT = Number.isFinite(value) && value > 0 ? value : 0;
  sample(simT);
  updatePlayControl();
  draw();
  window.__SCENE_READY__ = true;
};
window.__pause = pause;
window.__play = () => {
  if (CAPTURE_MODE || !assetsLoaded) return;
  paused = false;
  updatePlayControl();
  clock.getDelta();
  renderer.setAnimationLoop(animate);
};
window.__capture = (t = simT) => {
  if (captureState) throw new Error('Capture already active');
  captureState = { simT, acc, paused };
  window.__seek(t);
};
window.__restore = () => {
  if (!captureState) return;
  const state = captureState;
  captureState = null;
  simT = state.simT;
  acc = state.acc;
  paused = state.paused;
  sample(simT);
  updatePlayControl();
  draw();
  clock.getDelta();
  renderer.setAnimationLoop(paused ? null : animate);
};

playButton.addEventListener('click', () => paused ? window.__play() : pause());
timeline.addEventListener('input', () => window.__seek(Number(timeline.value)));
window.__setStopMotion = (value) => {
  if (!assetsLoaded) { setStopMotion(value); return; }
  setStopMotion(value);
  window.__SCENE_READY__ = false;
  sample(simT);
  draw();
  window.__SCENE_READY__ = true;
};
// 按 G 切换定格质感（Stop-motion 的"格"）。
addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'g' || event.metaKey || event.ctrlKey || event.altKey) return;
  window.__setStopMotion(!isStopMotionEnabled());
});
addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) renderer.setAnimationLoop(null);
  else if (assetsLoaded && !paused && !CAPTURE_MODE) {
    clock.getDelta();
    renderer.setAnimationLoop(animate);
  }
});

async function startScene() {
  await loadSceneAssets();
  assetsLoaded = true;
  sample(simT);
  updatePlayControl();
  draw();
  if (CAPTURE_MODE) loading.style.display = 'none';
  else loading.classList.add('done');
  if (paused) window.__seek(T_PARAM ?? 0);
  else {
    window.__SCENE_READY__ = true;
    renderer.setAnimationLoop(animate);
  }
}
window.__PAPER_SCENE__ = {
  stats: () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    viewWidth,
    duration: DURATION,
    time: simT,
    paused,
    fishSpecies: FISH_SPECS.length,
    fishSlots: FISH_SLOTS,
    schoolMembers: SCHOOL.members.length,
    seahorseMembers: SEAHORSE_GROUP.members.length,
    activeFish: fishStates.filter((fish) => fish.active).length
      + schoolStates.filter((fish) => fish.active).length
      + seahorseStates.filter((fish) => fish.active).length,
    onscreenFish: fishStates.filter((fish) => fish.onscreen).length
      + schoolStates.filter((fish) => fish.onscreen).length
      + seahorseStates.filter((fish) => fish.onscreen).length,
    activeEggs: [...movingEggStates, ...seabedEggStates].filter((egg) => egg.active).length,
    onscreenEggs: [...movingEggStates, ...seabedEggStates].filter((egg) => egg.onscreen).length,
    sceneLayerCount: sceneLayers.length,
    fishLayerCount: DEPTH_BANDS.length,
    maxFish: MAX_VISIBLE_FISH,
    maxEggs: 1,
  }),
  motion: () => ({ fishes: fishStates, school: schoolStates, seahorses: seahorseStates, movingEggs: movingEggStates, seabedEggs: seabedEggStates }),
  environment: () => sceneLayers.map((layer) => {
    const sway = swayLayers.find(({ layer: candidate }) => candidate === layer);
    return { name: layer.name, z: layer.position.z, sway: sway?.mode || null, swayTime: sway?.uniforms.uSwayTime.value ?? null };
  }),
  schedule: () => ({ fish: getFishSchedule(), movingEggs: MOVING_EGGS, seabedEggs: SEABED_EGGS, bands: DEPTH_BANDS }),
};
startScene().catch((error) => {
  renderer.setAnimationLoop(null);
  window.__SCENE_READY__ = false;
  window.__SCENE_ERROR__ = String(error.stack || error);
  loading.style.display = 'none';
  errorPanel.style.display = 'grid';
  errorPanel.textContent = `样张加载失败\n${error.message || error}`;
});
