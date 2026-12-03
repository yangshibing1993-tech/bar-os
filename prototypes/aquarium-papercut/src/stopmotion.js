// 定格动画（stop-motion）质感模块。
// 三条规则对应真实定格的三个体感来源：
//   1. 抽帧——时间吸附到 12 fps 整帧，运动呈"一拍二"的阶梯式前进；
//   2. 沸腾（boiling）——纸偶每帧被手碰出的微小位移，用确定性哈希模拟；
//   3. 机位微漂——真实摄影台的配准误差，逐帧亚像素级漂移。
// 全部抖动只依赖量化帧号，因此 240s 循环首尾像素一致、截图验证可复现。
// 用 ?sm=0 关闭，或运行时 window.__setStopMotion(false)。

export const STOPMOTION_FPS = 12;

const params = new URLSearchParams(location.search);
let enabled = params.get('sm') !== '0';

export function isStopMotionEnabled() {
  return enabled;
}

export function setStopMotion(value) {
  enabled = Boolean(value);
}

// 把时间吸附到整帧：floor 让每一帧"保持"到下一帧到来。
export function quantizeTime(t, fps = STOPMOTION_FPS) {
  return Math.floor(t * fps) / fps;
}

export function frameOf(t, fps = STOPMOTION_FPS) {
  return Math.floor(t * fps);
}

// 确定性伪随机 [-1, 1)：同一 (frame, salt) 永远得到同一值。
export function boil(frame, salt) {
  let h = (Math.imul(frame, 374761393) + Math.imul(salt, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1;
}
