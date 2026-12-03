import * as THREE from 'three'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import { enableToneMapping } from './kit/tonemap.js'
import { bindParams, excludeFromFraming } from './kit/edit3d.js'
import { createToonStyle } from './kit/toon.js'
import { createRichPlanting, sampleRichPlanting } from './tank-plants.js'

const DURATION = 24
const TAU = Math.PI * 2
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
const clamp = THREE.MathUtils.clamp
const BLUE_TANG_MODEL = '/models/blue_tang_illustrated.glb'
const BLUE_TANG_MATERIAL = '蓝吊 · 参考插画 · UV贴图'

const FISH_SPECS = [
  { id: 'blue', name: '蓝吊 · 主角', modelPath: BLUE_TANG_MODEL, sourceMaterial: BLUE_TANG_MATERIAL, texture: 'blue_tang', material: BLUE_TANG_MATERIAL, scale: 1.68, center: [-0.55, 1.0, 0.16], radius: [1.12, 0.13, 0.1], phase: 2.65, tail: 30 },
  { id: 'clown_a', name: '小丑鱼 · 前排', modelPath: BLUE_TANG_MODEL, sourceMaterial: BLUE_TANG_MATERIAL, texture: 'clownfish_illustrated', material: '小丑鱼 · 橙白插画 · UV贴图', scale: 0.82, center: [-2.55, 0.7, 0.28], radius: [0.5, 0.1, 0.08], phase: 0.2, tail: 36 },
  { id: 'clown_b', name: '小丑鱼 · 后排', modelPath: BLUE_TANG_MODEL, sourceMaterial: BLUE_TANG_MATERIAL, texture: 'clownfish_illustrated', material: '小丑鱼 · 橙白插画 · UV贴图', scale: 0.72, center: [2.35, 0.88, -0.18], radius: [0.55, 0.12, 0.07], phase: 2.7, tail: 34 },
  { id: 'golden', name: '金色鱼 · 中层', modelPath: BLUE_TANG_MODEL, sourceMaterial: BLUE_TANG_MATERIAL, texture: 'golden_illustrated', material: '金色鱼 · 波浪插画 · UV贴图', scale: 0.92, center: [0.72, 0.51, 0.06], radius: [0.68, 0.09, 0.08], phase: 5.5, tail: 32 },
  { id: 'mint', name: '薄荷鱼 · 后景', modelPath: BLUE_TANG_MODEL, sourceMaterial: BLUE_TANG_MATERIAL, texture: 'mint_illustrated', material: '薄荷鱼 · 竖纹插画 · UV贴图', scale: 0.78, center: [-3.0, 1.28, -0.25], radius: [0.4, 0.08, 0.06], phase: 5.8, tail: 38 },
  { id: 'violet', name: '紫蓝鱼 · 后景', modelPath: BLUE_TANG_MODEL, sourceMaterial: BLUE_TANG_MATERIAL, texture: 'violet_illustrated', material: '紫蓝鱼 · 细线插画 · UV贴图', scale: 0.82, center: [2.8, 1.3, -0.28], radius: [0.43, 0.08, 0.06], phase: 0.4, tail: 34 },
  { id: 'angelfish', name: '神仙鱼 · 长鳍后景', modelPath: '/models/angelfish_illustrated.glb', sourceMaterial: '神仙鱼 · 银身竖纹 · UV贴图', texture: 'angelfish_illustrated', material: '神仙鱼 · 银身竖纹 · UV贴图', scale: 1.18, center: [1.55, 1.0, -0.12], radius: [0.54, 0.075, 0.055], phase: 1.15, tail: 22, tailAmplitude: 0.56, pectoralRate: 8, extraBones: ['fin_top_1', 'fin_top_2', 'fin_bottom_1', 'fin_bottom_2', 'pelvic_L', 'pelvic_R'] },
  { id: 'guppy', name: '孔雀鱼 · 扇尾前景', modelPath: '/models/guppy_illustrated.glb', sourceMaterial: '孔雀鱼 · 青绿扇尾 · UV贴图', texture: 'guppy_illustrated', material: '孔雀鱼 · 青绿扇尾 · UV贴图', scale: 0.8, center: [-1.62, 0.47, 0.32], radius: [0.46, 0.07, 0.055], phase: 4.35, tail: 46, tailAmplitude: 0.72, pectoralRate: 18, extraBones: ['fin_top'] },
]

function seeded(seed) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function createWaterBackdrop() {
  const material = new THREE.ShaderMaterial({
    name: '水体 · 深青渐变与柔光',
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color(0x082b3a) },
      uBottom: { value: new THREE.Color(0x14515a) },
    },
    vertexShader: `varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv;
      uniform float uTime; uniform vec3 uTop; uniform vec3 uBottom;
      void main() {
        vec3 color = mix(uBottom, uTop, smoothstep(0.0, 1.0, vUv.y));
        float glow = exp(-5.0 * length((vUv - vec2(0.48, 0.64)) * vec2(1.1, 1.8)));
        color += vec3(0.018, 0.055, 0.06) * glow;
        float ray = sin(vUv.x * 34.0 + vUv.y * 8.0 + sin(uTime) * 0.35);
        ray = smoothstep(0.84, 1.0, ray) * smoothstep(0.35, 1.0, vUv.y);
        color += vec3(0.018, 0.045, 0.05) * ray * 0.32;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthWrite: false,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(13, 4), material)
  mesh.name = '水体 · 远景色调与顶部柔光'
  mesh.position.set(0, 1.25, -2)
  return mesh
}

function createSand() {
  const random = seeded(4207)
  const columns = 72
  const rows = 12
  const positions = []
  const colors = []
  const indices = []
  for (let z = 0; z <= rows; z += 1) {
    for (let x = 0; x <= columns; x += 1) {
      const px = -5.5 + (x / columns) * 11
      const pz = -1.15 + (z / rows) * 2.3
      const py = 0.015 + Math.sin(px * 1.9 + pz * 2) * 0.012 + random() * 0.009
      positions.push(px, py, pz)
      const shade = 0.8 + random() * 0.12 + (z / rows) * 0.06
      colors.push(0.72 * shade, 0.66 * shade, 0.46 * shade)
    }
  }
  for (let z = 0; z < rows; z += 1) {
    for (let x = 0; x < columns; x += 1) {
      const a = z * (columns + 1) + x
      const b = a + columns + 1
      indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const time = { value: 0 }
  const material = new THREE.MeshStandardMaterial({
    name: '沙床 · 暖沙与细线焦散',
    color: 0xd3c28e,
    vertexColors: true,
    roughness: 0.94,
    flatShading: true,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCausticTime = time
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCausticWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCausticWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCausticWorld;\nuniform float uCausticTime;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float a = sin(vCausticWorld.x * 13.0 + uCausticTime * 2.0 + sin(vCausticWorld.z * 11.0));
        float b = sin(vCausticWorld.z * 17.0 - uCausticTime * 2.0 + sin(vCausticWorld.x * 9.0));
        float line = smoothstep(1.68, 1.92, a + b);
        diffuseColor.rgb += vec3(0.06, 0.075, 0.055) * line;`)
  }
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = '沙床 · 暖色低多边形缓坡'
  mesh.receiveShadow = true
  return { mesh, time }
}

function createRocks() {
  const group = new THREE.Group()
  group.name = '两侧 · 低多边形礁石'
  const materials = [0x365e63, 0x477477].map((color, index) => new THREE.MeshStandardMaterial({
    name: `礁石 · 青灰 ${index + 1}`, color, roughness: 0.92, flatShading: true,
  }))
  const specs = [
    [-4.0, 0.13, -0.28, 0.36, 0.22, 0.25], [-3.64, 0.1, -0.4, 0.26, 0.17, 0.22],
    [-3.35, 0.075, -0.52, 0.18, 0.12, 0.15], [-4.23, 0.07, 0.22, 0.2, 0.12, 0.2],
    [3.85, 0.15, -0.34, 0.4, 0.26, 0.26], [3.45, 0.1, -0.45, 0.28, 0.17, 0.2],
    [3.16, 0.065, -0.52, 0.16, 0.11, 0.14], [4.22, 0.08, 0.18, 0.23, 0.14, 0.2],
    [-1.95, 0.045, -0.75, 0.11, 0.07, 0.09], [1.8, 0.04, -0.8, 0.1, 0.06, 0.08],
  ]
  const geometry = new THREE.IcosahedronGeometry(1, 1)
  specs.forEach(([x, y, z, sx, sy, sz], index) => {
    const rock = new THREE.Mesh(geometry, materials[index % 2])
    rock.name = `礁石 ${index + 1}`
    rock.position.set(x, y, z)
    rock.scale.set(sx, sy, sz)
    rock.rotation.set(index * 0.17, index * 0.63, index * 0.11)
    rock.castShadow = true
    rock.receiveShadow = true
    group.add(rock)
  })
  return group
}

function createPlants() {
  const random = seeded(8301)
  const group = new THREE.Group()
  group.name = '两侧 · 柔性水草'
  const materials = [0x226b60, 0x328879, 0x4b9a7e].map((color, index) => new THREE.MeshStandardMaterial({
    name: `水草 · 卡通青绿 ${index + 1}`, color, roughness: 0.82, side: THREE.DoubleSide,
  }))
  const animated = []
  const locations = [-4.18, -4.0, -3.82, -3.6, -3.4, -3.23, 3.18, 3.36, 3.55, 3.74, 3.94, 4.16]
  locations.forEach((x, plantIndex) => {
    const positions = []
    const indices = []
    const segments = 10
    const height = 0.32 + random() * 0.42
    const lean = (random() - 0.5) * 0.2
    const width = 0.016 + random() * 0.014
    for (let i = 0; i <= segments; i += 1) {
      const u = i / segments
      const center = lean * u * u + Math.sin(u * 3.4 + plantIndex) * 0.025 * u
      const y = height * u
      const w = width * (1 - u * 0.88)
      positions.push(center - w, y, 0, center + w, y, 0)
      if (i < segments) {
        const a = i * 2
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    for (const u of [0.28, 0.48, 0.67]) {
      const side = (plantIndex + Math.round(u * 10)) % 2 ? 1 : -1
      const bx = lean * u * u
      const by = height * u
      const length = 0.1 + random() * 0.07
      const a = positions.length / 3
      positions.push(bx, by, 0, bx + side * length * 0.5 - width, by + length * 0.25, 0,
        bx + side * length, by + length * 0.72, 0, bx + side * length * 0.45 + width, by + length * 0.48, 0)
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, materials[plantIndex % materials.length])
    mesh.name = `水草 ${plantIndex + 1}`
    mesh.position.set(x, 0.02, -0.42 - random() * 0.36)
    group.add(mesh)
    animated.push({ mesh, base: Float32Array.from(positions), phase: random() * TAU, height })
  })
  return { group, animated }
}

function createCorals() {
  const group = new THREE.Group()
  group.name = '两侧 · 枝状珊瑚'
  const materials = [0xd58575, 0xd7aa6d, 0x7789a8].map((color, index) => new THREE.MeshStandardMaterial({
    name: `珊瑚 · 哑光配色 ${index + 1}`, color, roughness: 0.88, flatShading: true,
  }))
  const clusters = [[-3.55, 0.05, -0.1, 0], [-3.95, 0.04, 0.05, 1], [3.48, 0.05, -0.12, 0], [3.92, 0.04, 0.08, 2]]
  clusters.forEach(([x, y, z, colorIndex], clusterIndex) => {
    const coral = new THREE.Group()
    coral.name = `珊瑚丛 ${clusterIndex + 1}`
    coral.position.set(x, y, z)
    for (let branch = 0; branch < 5; branch += 1) {
      const spread = (branch - 2) * 0.09
      const height = 0.22 + (2 - Math.abs(branch - 2)) * 0.055
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(spread * 0.35, height * 0.48, 0),
        new THREE.Vector3(spread, height, (branch % 2 - 0.5) * 0.05),
      ])
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 5, 0.018, 5, false), materials[colorIndex])
      mesh.name = `珊瑚枝 ${branch + 1}`
      mesh.castShadow = true
      coral.add(mesh)
      if (branch > 0 && branch < 4) {
        for (const side of [-1, 1]) {
          const origin = curve.getPoint(0.58)
          const fork = new THREE.CatmullRomCurve3([
            origin,
            origin.clone().add(new THREE.Vector3(side * 0.035, 0.045, 0)),
            origin.clone().add(new THREE.Vector3(side * 0.075, 0.085, side * 0.018)),
          ])
          const twig = new THREE.Mesh(new THREE.TubeGeometry(fork, 3, 0.011, 5, false), materials[colorIndex])
          twig.name = `珊瑚细枝 ${branch + 1}-${side > 0 ? '右' : '左'}`
          twig.castShadow = true
          coral.add(twig)
        }
      }
    }
    group.add(coral)
  })
  return group
}

function createParticles() {
  const random = seeded(9109)
  const positions = []
  const seeds = []
  for (let i = 0; i < 100; i += 1) {
    const x = (random() - 0.5) * 9.4
    const y = random()
    const z = (random() - 0.5) * 1.1
    positions.push(x, 0.16 + y * 1.45, z)
    seeds.push({ x, y, z, speed: random() > 0.76 ? 2 : 1 })
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  const material = new THREE.PointsMaterial({
    name: '水体 · 细小悬浮微粒', color: 0xa1d4d5, size: 0.007,
    transparent: true, opacity: 0.24, depthWrite: false,
  })
  const points = new THREE.Points(geometry, material)
  points.name = '水体 · 悬浮微粒'
  return { points, seeds }
}

function createBubbles() {
  const random = seeded(1193)
  const count = 18
  const geometry = new THREE.SphereGeometry(1, 8, 6)
  const material = new THREE.MeshBasicMaterial({
    name: '气泡 · 淡青薄光', color: 0xa9e2e4, transparent: true,
    opacity: 0.2, depthWrite: false,
  })
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.name = '水体 · 缓慢上升气泡'
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  const seeds = Array.from({ length: count }, (_, index) => ({
    x: (index % 2 ? 1 : -1) * (2.7 + random() * 1.25),
    z: -0.3 + random() * 0.65,
    phase: random(), size: 0.008 + random() * 0.012,
    speed: index % 3 === 0 ? 2 : 1,
  }))
  return { mesh, seeds }
}

function poseAt(spec, angle, target) {
  target.set(
    spec.center[0] + spec.radius[0] * Math.cos(angle),
    spec.center[1] + spec.radius[1] * Math.sin(angle * 2 + spec.phase * 0.35),
    spec.center[2] + spec.radius[2] * Math.sin(angle + spec.phase * 0.2),
  )
  return target
}

async function loadFishTextures(asset) {
  const loader = new THREE.TextureLoader()
  const names = [...new Set(FISH_SPECS.map((spec) => spec.texture))]
  const entries = await Promise.all(names.map(async (name) => {
    const path = `/textures/${name === 'blue_tang' ? 'blue_tang_illustrated' : name}.png`
    const texture = await loader.loadAsync(asset.resolveURL?.(path) ?? path)
    texture.name = `${name} · 原创卡通纹样`
    texture.colorSpace = THREE.SRGBColorSpace
    texture.flipY = false
    texture.anisotropy = 4
    return [name, texture]
  }))
  return new Map(entries)
}

export async function createTankScene({ asset }) {
  enableToneMapping({ curve: 'neutral' })
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0a3240)
  scene.fog = new THREE.FogExp2(0x0b3541, 0.035)
  const toon = createToonStyle()

  const camera = new THREE.OrthographicCamera(-4.2, 4.2, 0.907, -0.907, 0.01, 30)
  camera.name = '整缸主相机 · 2441比527宽银幕'
  camera.position.set(0, 1.5, 6)
  camera.lookAt(0, 0.85, 0)
  scene.add(camera)

  const key = new THREE.DirectionalLight(0xffedcf, 2.25)
  key.name = '主光 · 左上方暖水面光'
  key.position.set(-3.2, 4.5, 4)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -4.6, right: 4.6, top: 2.3, bottom: -0.3 })
  key.shadow.normalBias = 0.018
  const fill = new THREE.DirectionalLight(0x8ed9e5, 0.55)
  fill.name = '补光 · 右侧清水青光'
  fill.position.set(3, 1.5, 3)
  const ambient = new THREE.HemisphereLight(0xc5ecf2, 0x17434b, 0.95)
  ambient.name = '环境光 · 卡通明暗底色'
  scene.add(key, fill, ambient)

  const water = createWaterBackdrop()
  const sand = createSand()
  const rocks = createRocks()
  const plants = createPlants()
  const corals = createCorals()
  const rich = createRichPlanting()
  const particles = createParticles()
  const bubbles = createBubbles()
  toon.apply(sand.mesh)
  toon.apply(rocks, { outline: true })
  toon.apply(plants.group)
  toon.apply(corals, { outline: true })
  toon.apply(rich.group)
  toon.apply(rich.hard, { outline: true })
  scene.add(water, sand.mesh, rocks, plants.group, corals, rich.group, particles.points, bubbles.mesh)

  const modelPaths = [...new Set(FISH_SPECS.map((spec) => spec.modelPath))]
  const [loadedModels, textures] = await Promise.all([
    Promise.all(modelPaths.map((path) => asset.loadModel(path))),
    loadFishTextures(asset),
  ])
  const models = new Map(modelPaths.map((path, index) => [path, loadedModels[index]]))
  const school = new THREE.Group()
  school.name = '鱼群 · 八条独立蒙皮游动'
  scene.add(school)
  const swimmers = []
  const rotation = new THREE.Quaternion()
  const point = new THREE.Vector3()
  const before = new THREE.Vector3()
  const after = new THREE.Vector3()
  const dummy = new THREE.Object3D()

  for (const [fishIndex, spec] of FISH_SPECS.entries()) {
    const root = new THREE.Group()
    root.name = spec.name
    const swimmer = new THREE.Group()
    swimmer.name = `${spec.name} · 路径与姿态`
    swimmer.rotation.order = 'YXZ'
    root.add(swimmer)
    school.add(root)
    const fishModel = cloneSkeleton(models.get(spec.modelPath).object)
    fishModel.scale.setScalar(spec.scale)
    swimmer.add(fishModel)
    const variantSources = new Map()
    let remappedMeshes = 0
    fishModel.traverse((object) => {
      if (!object.isMesh) return
      object.castShadow = true
      object.receiveShadow = true
      object.frustumCulled = false
      const remap = (source) => {
        if (!source.name.includes(spec.sourceMaterial)) return source
        remappedMeshes += 1
        if (!variantSources.has(source)) {
          const variant = source.clone()
          variant.name = spec.material
          variant.map = textures.get(spec.texture)
          variant.color.set(0xffffff)
          variantSources.set(source, variant)
        }
        return variantSources.get(source)
      }
      object.material = Array.isArray(object.material) ? object.material.map(remap) : remap(object.material)
    })
    if (remappedMeshes === 0) throw new Error(`${spec.name}未匹配到源材质：${spec.sourceMaterial}`)
    toon.apply(fishModel, { outline: true })
    const bones = ['spine_1', 'spine_2', 'spine_3', 'tail_1', 'tail_2', 'tail_3'].map((name) => {
      const bone = fishModel.getObjectByName(name)
      if (!bone) throw new Error(`${spec.name}缺少骨骼：${name}`)
      return { bone, rest: bone.quaternion.clone() }
    })
    const pectorals = ['pectoral_L', 'pectoral_R'].map((name) => {
      const bone = fishModel.getObjectByName(name)
      if (!bone) throw new Error(`${spec.name}缺少胸鳍骨骼：${name}`)
      return { bone, rest: bone.quaternion.clone(), side: name.endsWith('_L') ? 1 : -1 }
    })
    const extraBones = (spec.extraBones ?? []).map((name) => {
      const bone = fishModel.getObjectByName(name)
      if (!bone) throw new Error(`${spec.name}缺少附鳍骨骼：${name}`)
      return { bone, rest: bone.quaternion.clone(), name }
    })
    swimmers.push({ spec, root, swimmer, bones, pectorals, extraBones, fishIndex })
    asset.register(`fish_${spec.id}`, root, { name: spec.name, parent: 'school' })
  }

  const settings = { speed: 1, amplitude: 1 }
  const offMotion = bindParams(asset, 'tank_motion', settings, {
    speed: { label: '整缸 · 游动速度', type: 'number', min: 0.6, max: 1.5, step: 0.05 },
    amplitude: { label: '整缸 · 摆尾幅度', type: 'number', min: 0.6, max: 1.4, step: 0.05 },
  }, () => {}, { name: '鱼群 · 游动节奏' })
  const toonSettings = { outline: 1 }
  const offToon = bindParams(asset, 'tank_toon', toonSettings, {
    outline: { label: '整缸 · 卡通描边强度', type: 'number', min: 0, max: 2, step: 0.1 },
  }, () => toon.setOutlineStrength(toonSettings.outline), { name: '整缸 · 三渲二' })

  asset.register('school', school, { name: '鱼群 · 八位居民' })
  asset.register('plants_tank', plants.group, { name: '两侧水草' })
  asset.register('corals_tank', corals, { name: '两侧珊瑚' })
  asset.register('plants_crown', rich.species.crown, { name: '阔叶皇冠草 · 宽叶莲座' })
  asset.register('plants_ribbons', rich.species.ribbons, { name: '螺旋丝带草 · 扭转卷叶' })
  asset.register('corals_fans', rich.species.fans, { name: '扇形珊瑚 · 网状分枝' })
  asset.register('corals_mushrooms', rich.species.mushrooms, { name: '蘑菇珊瑚 · 放射菌盖' })
  asset.register('camera_tank', camera, { name: '整缸主相机 · 固定侧视' })
  asset.register('key_tank', key, { name: '主光 · 暖水面光' })
  asset.register('fill_tank', fill, { name: '补光 · 清水青光' })

  for (const entry of swimmers) {
    const { spec, swimmer, bones, pectorals, extraBones, fishIndex } = entry
    asset.registerAnimation(`swim_${spec.id}`, {
      name: `${spec.name} · 闭合巡游`,
      objectId: `fish_${spec.id}`,
      duration: DURATION,
      sample(rawTime) {
        const time = ((rawTime * settings.speed) % DURATION + DURATION) % DURATION
        const base = (time / DURATION) * TAU
        const angle = base + spec.phase + 0.22 * Math.sin(base + spec.phase * 0.3) - 0.08 * Math.sin(2 * base - spec.phase)
        poseAt(spec, angle, point)
        swimmer.position.copy(point)
        poseAt(spec, angle - 0.002, before)
        poseAt(spec, angle + 0.002, after)
        const tx = after.x - before.x
        const ty = after.y - before.y
        const tz = after.z - before.z
        swimmer.rotation.y = Math.atan2(tx, tz)
        swimmer.rotation.x = clamp(-Math.atan2(ty, Math.hypot(tx, tz)), -0.3, 0.3)
        poseAt(spec, angle - 0.025, before)
        poseAt(spec, angle + 0.025, after)
        const turn = after.x - before.x
        swimmer.rotation.z = clamp(-Math.cos(angle) * 0.075 - Math.sign(turn || 1) * 0.012, -0.1, 0.1)
        const effort = clamp(0.82 + 0.22 * Math.cos(base + spec.phase * 0.3) - 0.16 * Math.cos(2 * base - spec.phase), 0.35, 1.25)
        const tailPhase = base * spec.tail + spec.phase
        bones.forEach(({ bone, rest }, index) => {
          const u = (index + 1) / bones.length
          const wave = Math.sin(tailPhase - index * 0.72) * 0.18 * u ** 1.25 * settings.amplitude * (spec.tailAmplitude ?? 1) * (0.62 + effort * 0.48)
          bone.quaternion.copy(rest).multiply(rotation.setFromAxisAngle(Y_AXIS, wave))
        })
        pectorals.forEach(({ bone, rest, side }, index) => {
          const idle = Math.sin(base * (spec.pectoralRate ?? 12) + fishIndex + index * 1.7) * 0.18
          const active = Math.sin(tailPhase * 0.5 + index * 1.3) * 0.07 * effort
          bone.quaternion.copy(rest).multiply(rotation.setFromAxisAngle(Z_AXIS, side * (0.08 + idle + active)))
        })
        extraBones.forEach(({ bone, rest, name }, index) => {
          const isPelvic = name.startsWith('pelvic')
          const wave = Math.sin(base * (isPelvic ? 5 : 3) + spec.phase + index * 0.74) * (isPelvic ? 0.055 : 0.085)
          bone.quaternion.copy(rest).multiply(rotation.setFromAxisAngle(Z_AXIS, wave))
        })
      },
    })
  }

  asset.registerAnimation('tank_water_motion', {
    name: '水景 · 水草、气泡、微粒与焦散',
    objectId: 'plants_tank',
    duration: DURATION,
    sample(rawTime) {
      const time = ((rawTime % DURATION) + DURATION) % DURATION
      const phase = (time / DURATION) * TAU
      water.material.uniforms.uTime.value = phase
      sand.time.value = phase
      sampleRichPlanting(rich, phase)
      for (const plant of plants.animated) {
        const attribute = plant.mesh.geometry.attributes.position
        for (let i = 0; i < attribute.count; i += 1) {
          const y = plant.base[i * 3 + 1]
          const u = y / plant.height
          attribute.array[i * 3] = plant.base[i * 3] + Math.sin(phase * 3 + plant.phase + u * 0.8) * 0.032 * u * u
        }
        attribute.needsUpdate = true
      }
      const positions = particles.points.geometry.attributes.position
      particles.seeds.forEach((seed, index) => {
        const y = (seed.y + (time / DURATION) * seed.speed) % 1
        positions.array[index * 3] = seed.x + Math.sin(phase * 2 + index) * 0.009
        positions.array[index * 3 + 1] = 0.16 + y * 1.45
      })
      positions.needsUpdate = true
      bubbles.seeds.forEach((seed, index) => {
        const life = (seed.phase + (time / DURATION) * seed.speed) % 1
        const fade = THREE.MathUtils.smoothstep(life, 0, 0.12) * (1 - THREE.MathUtils.smoothstep(life, 0.82, 1))
        dummy.position.set(seed.x + Math.sin(phase * 2 + index) * 0.035, 0.12 + life * 1.45, seed.z)
        dummy.scale.setScalar(seed.size * fade)
        dummy.updateMatrix()
        bubbles.mesh.setMatrixAt(index, dummy.matrix)
      })
      bubbles.mesh.instanceMatrix.needsUpdate = true
    },
  })

  excludeFromFraming(water, sand.mesh, rocks, plants.group, corals, rich.group, particles.points, bubbles.mesh)

  return {
    scene,
    camera,
    dispose() {
      offMotion()
      offToon()
      toon.dispose()
      const geometries = new Set()
      const materials = new Set()
      const disposableTextures = new Set(textures.values())
      scene.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry)
        for (const material of [].concat(object.material ?? [])) materials.add(material)
      })
      geometries.forEach((geometry) => geometry.dispose())
      materials.forEach((material) => material.dispose())
      disposableTextures.forEach((texture) => texture.dispose())
    },
  }
}
