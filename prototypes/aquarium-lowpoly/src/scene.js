import * as THREE from 'three'
import { enableToneMapping } from './kit/tonemap.js'
import { bindParams, excludeFromFraming } from './kit/edit3d.js'
import { createToonStyle } from './kit/toon.js'

const DURATION = 20
const TAU = Math.PI * 2
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
const clamp = THREE.MathUtils.clamp
const smooth = (a, b, value) => THREE.MathUtils.smoothstep(value, a, b)
const pulse = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t))

function seeded(seed) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function createSand() {
  const random = seeded(4207)
  const columns = 42
  const rows = 10
  const positions = []
  const colors = []
  const indices = []
  for (let z = 0; z <= rows; z += 1) {
    for (let x = 0; x <= columns; x += 1) {
      const px = -1.75 + (x / columns) * 3.5
      const pz = -0.48 + (z / rows) * 0.96
      const py = 0.015 + Math.sin(px * 3.2 + pz * 2) * 0.009 + random() * 0.008
      positions.push(px, py, pz)
      const shade = 0.68 + random() * 0.18 + (z / rows) * 0.06
      colors.push(0.72 * shade, 0.78 * shade, 0.68 * shade)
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
    name: '水景 · 细沙与缓慢焦散',
    color: 0xc7b57e,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0,
    flatShading: true,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCausticTime = time
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCausticWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCausticWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCausticWorld;\nuniform float uCausticTime;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float waveA = sin(vCausticWorld.x * 18.0 + uCausticTime * 10.0 + sin(vCausticWorld.z * 15.0));
        float waveB = sin(vCausticWorld.z * 23.0 - uCausticTime * 8.0 + sin(vCausticWorld.x * 12.0));
        float caustic = smoothstep(1.55, 1.9, waveA + waveB);
        diffuseColor.rgb += vec3(0.07, 0.14, 0.15) * caustic;`,
      )
  }
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = '沙床 · 低多边形缓坡'
  mesh.receiveShadow = true
  return { mesh, time }
}

function createRocks() {
  const group = new THREE.Group()
  group.name = '后景 · 低多边形礁石'
  const material = new THREE.MeshStandardMaterial({
    name: '礁石 · 深青灰',
    color: 0x3f6f72,
    roughness: 0.9,
    flatShading: true,
  })
  const specs = [
    [-1.32, 0.1, -0.24, 0.22, 0.16, 0.15],
    [-1.1, 0.075, -0.3, 0.16, 0.11, 0.12],
    [1.28, 0.12, -0.25, 0.25, 0.2, 0.16],
    [1.02, 0.065, -0.32, 0.14, 0.1, 0.12],
    [0.68, 0.045, -0.39, 0.1, 0.07, 0.08],
  ]
  specs.forEach(([x, y, z, sx, sy, sz], index) => {
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), material)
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
  group.name = '后景 · 柔性水草'
  const materials = [0x175b52, 0x24786a].map((color, index) =>
    new THREE.MeshStandardMaterial({
      name: `水草 · 深青 ${index + 1}`,
      color,
      roughness: 0.78,
      side: THREE.DoubleSide,
    }),
  )
  const animated = []
  const locations = [-1.52, -1.43, -1.2, -1.1, -0.84, 0.76, 0.86, 1.04, 1.15, 1.27, 1.43, 1.52]
  locations.forEach((x, plantIndex) => {
    const positions = []
    const indices = []
    const segments = 9
    const height = 0.24 + random() * 0.34
    const lean = (random() - 0.5) * 0.12
    const width = 0.009 + random() * 0.009
    for (let i = 0; i <= segments; i += 1) {
      const u = i / segments
      const center = x + lean * u * u
      const y = 0.025 + height * u
      const w = width * (1 - u * 0.78)
      positions.push(center - w, y, 0, center + w, y, 0)
      if (i < segments) {
        const a = i * 2
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    for (const u of [0.32, 0.5, 0.68]) {
      const side = (plantIndex + Math.round(u * 10)) % 2 ? 1 : -1
      const bx = x + lean * u * u
      const by = 0.025 + height * u
      const length = 0.07 + random() * 0.045
      const a = positions.length / 3
      positions.push(
        bx, by, 0,
        bx + side * length * 0.42 - width, by + length * 0.25, 0,
        bx + side * length, by + length * 0.72, 0,
        bx + side * length * 0.42 + width, by + length * 0.48, 0,
      )
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, materials[plantIndex % 2])
    mesh.name = `水草 ${plantIndex + 1}`
    mesh.position.z = -0.28 - random() * 0.13
    group.add(mesh)
    animated.push({ mesh, base: Float32Array.from(positions), phase: random() * TAU, height })
  })
  return { group, animated }
}

function createParticles() {
  const random = seeded(9109)
  const positions = []
  const seeds = []
  for (let i = 0; i < 90; i += 1) {
    const x = (random() - 0.5) * 3.3
    const y = random()
    const z = (random() - 0.5) * 0.65
    positions.push(x, 0.08 + y * 0.9, z)
    seeds.push({ x, y, z, speed: random() > 0.75 ? 2 : 1 })
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  const material = new THREE.PointsMaterial({
    name: '水体 · 悬浮微粒',
    color: 0x85c5d4,
    size: 0.006,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  })
  const points = new THREE.Points(geometry, material)
  points.name = '水体 · 缓慢悬浮微粒'
  return { points, seeds }
}

function speedAt(time) {
  const t = ((time % DURATION) + DURATION) % DURATION
  let speed = 0.78 + Math.sin((t / DURATION) * TAU) * 0.08
  speed -= 0.7 * pulse(t, 3.8, 4.6, 5.4, 6.2)
  speed += 1.3 * pulse(t, 6.2, 6.75, 7.55, 8.5)
  speed -= 0.63 * pulse(t, 12.2, 13, 14.2, 15.1)
  return Math.max(0.07, speed)
}

function createMotion(path) {
  const count = 2400
  const distance = new Float32Array(count + 1)
  const tail = new Float32Array(count + 1)
  for (let i = 1; i <= count; i += 1) {
    const t0 = ((i - 1) / count) * DURATION
    const t1 = (i / count) * DURATION
    const s0 = speedAt(t0)
    const s1 = speedAt(t1)
    distance[i] = distance[i - 1] + ((s0 + s1) * 0.5 * DURATION) / count
    tail[i] = tail[i - 1] + ((s0 * (4.5 + s0 * 2.4) + s1 * (4.5 + s1 * 2.4)) * 0.5 * DURATION) / count
  }
  for (let i = 0; i <= count; i += 1) {
    distance[i] /= distance[count]
    tail[i] = (tail[i] / tail[count]) * TAU * 24
  }
  const motion = { u: 0, phase: 0, speed: 0, point: new THREE.Vector3(), tangent: new THREE.Vector3() }
  return (time) => {
    const wrapped = ((time % DURATION) + DURATION) % DURATION
    const target = (wrapped / DURATION) * count
    const index = Math.min(count - 1, Math.floor(target))
    const mix = target - index
    motion.u = THREE.MathUtils.lerp(distance[index], distance[index + 1], mix)
    motion.phase = THREE.MathUtils.lerp(tail[index], tail[index + 1], mix)
    motion.speed = speedAt(wrapped)
    path.getPointAt(motion.u, motion.point)
    path.getTangentAt(motion.u, motion.tangent)
    return motion
  }
}

export async function createScene({ asset }) {
  enableToneMapping({ curve: 'neutral' })
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0a3040)
  scene.fog = new THREE.FogExp2(0x0a3040, 0.14)
  const toon = createToonStyle()

  const camera = new THREE.OrthographicCamera(-1.65, 1.65, 0.62, -0.62, 0.01, 20)
  camera.name = '主相机 · 固定侧视'
  camera.position.set(0, 0.69, 2.6)
  camera.lookAt(0, 0.51, 0)
  scene.add(camera)

  const key = new THREE.DirectionalLight(0xfff2d8, 2.4)
  key.name = '主光 · 左上方水面光'
  key.position.set(-1.4, 3.1, 2.2)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.camera.left = -1.8
  key.shadow.camera.right = 1.8
  key.shadow.camera.top = 1.3
  key.shadow.camera.bottom = -0.4
  key.shadow.normalBias = 0.018
  const fill = new THREE.DirectionalLight(0x7dd8e8, 0.5)
  fill.name = '补光 · 青色侧面'
  fill.position.set(2, 0.9, 1.4)
  const ambient = new THREE.HemisphereLight(0xbfe9ff, 0x123d4a, 0.8)
  ambient.name = '环境光 · 卡通明暗底色'
  scene.add(key, fill, ambient)

  const sand = createSand()
  const rocks = createRocks()
  const plants = createPlants()
  const particles = createParticles()
  toon.apply(sand.mesh)
  toon.apply(rocks, { outline: true })
  toon.apply(plants.group)
  scene.add(sand.mesh, rocks, plants.group, particles.points)

  const model = await asset.loadModel('/models/blue_tang_illustrated.glb')
  const fish = new THREE.Group()
  fish.name = '蓝吊 · 连续蒙皮游动'
  fish.rotation.order = 'YXZ'
  model.object.position.z = 0.045
  model.object.scale.setScalar(1.22)
  fish.add(model.object)
  model.object.traverse((object) => {
    if (!object.isMesh) return
    object.castShadow = true
    object.receiveShadow = true
    object.frustumCulled = false
  })
  toon.apply(model.object, { outline: true })
  scene.add(fish)

  const boneNames = ['spine_1', 'spine_2', 'spine_3', 'tail_1', 'tail_2', 'tail_3']
  const bones = boneNames.map((name) => {
    const bone = model.object.getObjectByName(name)
    if (!bone) throw new Error(`蓝吊缺少骨骼：${name}`)
    return { bone, rest: bone.quaternion.clone() }
  })
  const pectorals = ['pectoral_L', 'pectoral_R'].map((name) => {
    const bone = model.object.getObjectByName(name)
    if (!bone) throw new Error(`蓝吊缺少胸鳍骨骼：${name}`)
    return { bone, rest: bone.quaternion.clone(), side: name.endsWith('_L') ? 1 : -1 }
  })

  const path = new THREE.CatmullRomCurve3(
    [
      [-1.08, 0.55, 0.03],
      [-0.55, 0.68, -0.03],
      [0.15, 0.66, -0.08],
      [0.95, 0.75, -0.01],
      [1.1, 0.55, 0.08],
      [0.55, 0.43, 0.12],
      [-0.28, 0.47, 0.04],
      [-1.0, 0.55, -0.04],
    ].map((point) => new THREE.Vector3(...point)),
    true,
    'catmullrom',
    0.45,
  )
  const sampleMotion = createMotion(path)
  const settings = { speed: 1, amplitude: 1 }
  const offParams = bindParams(
    asset,
    'blue_tang_motion',
    settings,
    {
      speed: { label: '蓝吊 · 游动速度', type: 'number', min: 0.6, max: 1.6, step: 0.05 },
      amplitude: { label: '蓝吊 · 摆尾幅度', type: 'number', min: 0.6, max: 1.5, step: 0.05 },
    },
    () => {},
    { name: '蓝吊 · 游动', objectId: 'blue_tang' },
  )
  const toonSettings = { outline: 1 }
  const offToonParams = bindParams(
    asset,
    'blue_tang_toon',
    toonSettings,
    {
      outline: { label: '蓝吊 · 卡通描边强度', type: 'number', min: 0, max: 2, step: 0.1 },
    },
    () => toon.setOutlineStrength(toonSettings.outline),
    { name: '蓝吊 · 三渲二', objectId: 'blue_tang' },
  )
  const rotation = new THREE.Quaternion()
  const previousTangent = new THREE.Vector3()
  const nextTangent = new THREE.Vector3()

  asset.register('blue_tang', fish, { name: '蓝吊 · Low-poly' })
  asset.register('plants', plants.group, { name: '后景水草' })
  asset.register('camera_main', camera, { name: '主相机 · 固定侧视' })
  asset.register('key_light', key, { name: '主光 · 水面光' })
  asset.register('fill_light', fill, { name: '补光 · 青色' })

  asset.registerAnimation('blue_tang_swim', {
    name: '蓝吊 · 巡游 / 悬停 / 冲刺',
    objectId: 'blue_tang',
    duration: DURATION,
    sample(time) {
      const motion = sampleMotion(time * settings.speed)
      fish.position.copy(motion.point)
      const tangent = motion.tangent
      fish.rotation.y = Math.atan2(tangent.x, tangent.z)
      fish.rotation.x = clamp(-Math.asin(clamp(tangent.y, -0.8, 0.8)), -0.32, 0.32)
      path.getTangentAt((motion.u + 0.997) % 1, previousTangent)
      path.getTangentAt((motion.u + 0.003) % 1, nextTangent)
      const a0 = Math.atan2(previousTangent.x, previousTangent.z)
      const a1 = Math.atan2(nextTangent.x, nextTangent.z)
      const turn = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0))
      fish.rotation.z = clamp(-turn * 1.1, -0.14, 0.14)

      const effort = clamp(motion.speed / 1.4, 0.15, 1.35)
      bones.forEach(({ bone, rest }, index) => {
        const u = (index + 1) / bones.length
        const wave = Math.sin(motion.phase - index * 0.7) * 0.19 * u ** 1.25 * settings.amplitude * (0.55 + effort * 0.55)
        const follow = turn * 0.14 * u
        bone.quaternion.copy(rest).multiply(rotation.setFromAxisAngle(Y_AXIS, wave + follow))
      })
      pectorals.forEach(({ bone, rest, side }, index) => {
        const idle = Math.sin((time / DURATION) * TAU * 10 + index * 1.7) * 0.2
        const active = Math.sin(motion.phase * 0.5 + index * 1.3) * 0.08 * effort
        bone.quaternion.copy(rest).multiply(rotation.setFromAxisAngle(Z_AXIS, side * (0.08 + idle + active)))
      })
      sand.time.value = (time / DURATION) * TAU
    },
  })

  asset.registerAnimation('plants_sway', {
    name: '水草 · 缓慢摆动',
    objectId: 'plants',
    duration: DURATION,
    sample(time) {
      for (const plant of plants.animated) {
        const attribute = plant.mesh.geometry.attributes.position
        for (let i = 0; i < attribute.count; i += 1) {
          const y = plant.base[i * 3 + 1]
          const u = (y - 0.025) / plant.height
          attribute.array[i * 3] = plant.base[i * 3] + Math.sin((time / DURATION) * TAU * 3 + plant.phase + u * 0.8) * 0.025 * u * u
        }
        attribute.needsUpdate = true
        plant.mesh.geometry.computeVertexNormals()
      }
      const attribute = particles.points.geometry.attributes.position
      particles.seeds.forEach((seed, index) => {
        const y = (seed.y + (time / DURATION) * seed.speed) % 1
        attribute.array[index * 3] = seed.x + Math.sin((time / DURATION) * TAU * 2 + index) * 0.008
        attribute.array[index * 3 + 1] = 0.08 + y * 0.9
      })
      attribute.needsUpdate = true
    },
  })

  excludeFromFraming(sand.mesh, rocks, plants.group, particles.points)

  return {
    scene,
    camera,
    dispose() {
      offParams()
      offToonParams()
      toon.dispose()
      const geometries = new Set()
      const materials = new Set()
      scene.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry)
        for (const material of [].concat(object.material ?? [])) materials.add(material)
      })
      geometries.forEach((geometry) => geometry.dispose())
      materials.forEach((material) => material.dispose())
    },
  }
}
