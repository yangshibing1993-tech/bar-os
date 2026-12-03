import { createScene } from './scene.js'
import { createTankScene } from './tank-scene.js'

// Add independent scene factories here. Each receives its own SDK instance.
export function createProject() {
  return {
    id: 'aquarium-lowpoly',
    name: '鱼缸 · 三渲二整缸提案',
    defaultSceneId: 'tank',
    scenes: [
      { id: 'tank', name: '整缸 · 三渲二提案', createScene: createTankScene },
      { id: 'main', name: '蓝吊 · 连续游动', createScene },
    ],
  }
}
