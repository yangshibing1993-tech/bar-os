import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const TAU = Math.PI * 2

function seeded(seed) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function toonSurface(name, color, options = {}) {
  return new THREE.MeshStandardMaterial({
    name,
    color,
    roughness: options.roughness ?? 0.84,
    side: options.side ?? THREE.FrontSide,
    flatShading: options.flatShading ?? false,
  })
}

function makeLeaf({ index, height, width, lean, material, veinMaterial }) {
  const segments = 12
  const positions = []
  const vein = []
  const indices = []
  for (let i = 0; i <= segments; i += 1) {
    const u = i / segments
    const y = height * u
    const centerX = lean * u * u
    const centerZ = Math.sin(u * Math.PI * 0.72) * height * 0.15
    const half = width * Math.sin(Math.PI * u) ** 0.72 * (0.78 + 0.22 * u)
    positions.push(centerX - half, y, centerZ, centerX + half, y, centerZ)
    vein.push(centerX, y, centerZ + 0.002)
    if (i < segments) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = `皇冠草 · 宽叶 ${index + 1}`
  mesh.receiveShadow = true
  const veinGeometry = new THREE.BufferGeometry()
  veinGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vein, 3))
  const midrib = new THREE.Line(veinGeometry, veinMaterial)
  midrib.name = `皇冠草 · 中脉 ${index + 1}`
  return {
    mesh,
    midrib,
    base: Float32Array.from(positions),
    veinBase: Float32Array.from(vein),
    height,
    phase: index * 0.63,
    amplitude: 0.026,
    frequency: 3,
  }
}

function createCrown(random, materials) {
  const group = new THREE.Group()
  group.name = '阔叶皇冠草 · 莲座宽叶与中脉'
  const flexible = []
  const locations = [
    [-3.02, 0.025, -0.61, 1],
    [3.17, 0.025, -0.68, 0.76],
  ]
  for (const [clusterIndex, [x, y, z, scale]] of locations.entries()) {
    const cluster = new THREE.Group()
    cluster.name = `皇冠草 · 叶丛 ${clusterIndex + 1}`
    cluster.position.set(x, y, z)
    cluster.scale.setScalar(scale)
    const count = clusterIndex === 0 ? 11 : 8
    for (let i = 0; i < count; i += 1) {
      const leaf = makeLeaf({
        index: i,
        height: 0.34 + random() * 0.26,
        width: 0.035 + random() * 0.024,
        lean: (random() - 0.5) * 0.18,
        material: materials.leaves[i % materials.leaves.length],
        veinMaterial: materials.vein,
      })
      const angle = (i / count) * TAU + clusterIndex * 0.4
      leaf.mesh.rotation.y = angle
      leaf.mesh.rotation.z = (i % 2 ? 1 : -1) * (0.18 + random() * 0.28)
      leaf.midrib.rotation.copy(leaf.mesh.rotation)
      cluster.add(leaf.mesh, leaf.midrib)
      flexible.push(leaf)
    }
    group.add(cluster)
  }
  return { group, flexible }
}

function makeRibbon(index, random, material) {
  const segments = 22
  const height = 0.46 + random() * 0.28
  const turns = 1.1 + random() * 0.65
  const radius = 0.018 + random() * 0.018
  const width = 0.009 + random() * 0.006
  const phase = random() * TAU
  const positions = []
  const indices = []
  for (let i = 0; i <= segments; i += 1) {
    const u = i / segments
    const angle = phase + u * turns * TAU
    const spiralRadius = radius * (0.35 + u * 0.65)
    const cx = Math.sin(angle) * spiralRadius
    const cz = Math.cos(angle) * spiralRadius
    const sideX = Math.cos(angle) * width * (1 - u * 0.7)
    const sideZ = -Math.sin(angle) * width * (1 - u * 0.7)
    positions.push(cx - sideX, height * u, cz - sideZ, cx + sideX, height * u, cz + sideZ)
    if (i < segments) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = `螺旋丝带草 · 卷叶 ${index + 1}`
  return {
    mesh,
    base: Float32Array.from(positions),
    height,
    phase,
    amplitude: 0.022,
    frequency: 3,
  }
}

function createRibbons(random, materials) {
  const group = new THREE.Group()
  group.name = '螺旋丝带草 · 扭转窄叶'
  const flexible = []
  const locations = [[-3.88, 0.025, -0.53, 0.88], [3.69, 0.025, -0.5, 1]]
  for (const [clusterIndex, [x, y, z, scale]] of locations.entries()) {
    const cluster = new THREE.Group()
    cluster.name = `丝带草 · 叶丛 ${clusterIndex + 1}`
    cluster.position.set(x, y, z)
    cluster.scale.setScalar(scale)
    for (let i = 0; i < 9; i += 1) {
      const ribbon = makeRibbon(i, random, materials.ribbons[i % materials.ribbons.length])
      ribbon.mesh.position.set((random() - 0.5) * 0.18, 0, (random() - 0.5) * 0.12)
      ribbon.mesh.rotation.y = random() * TAU
      cluster.add(ribbon.mesh)
      flexible.push(ribbon)
    }
    group.add(cluster)
  }
  return { group, flexible }
}

function createFan(random, material, position, scale, name) {
  const group = new THREE.Group()
  group.name = name
  group.position.set(...position)
  group.scale.setScalar(scale)
  const geometries = []
  const addBranch = (points, radius, segments = 5) => {
    const curve = new THREE.CatmullRomCurve3(points)
    geometries.push(new THREE.TubeGeometry(curve, segments, radius, 5, false))
  }
  addBranch([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.13, 0), new THREE.Vector3(0, 0.25, 0)], 0.016, 6)
  const rays = 9
  const rayPaths = []
  for (let i = 0; i < rays; i += 1) {
    const spread = (i / (rays - 1) - 0.5) * 2
    const angle = spread * 1.12
    const length = 0.43 + (1 - Math.abs(spread)) * 0.17 + random() * 0.035
    const root = new THREE.Vector3(0, 0.18 + random() * 0.055, 0)
    const mid = new THREE.Vector3(Math.sin(angle) * length * 0.46, 0.18 + Math.cos(angle) * length * 0.47, (random() - 0.5) * 0.012)
    const tip = new THREE.Vector3(Math.sin(angle) * length, 0.18 + Math.cos(angle) * length, 0)
    const path = new THREE.CatmullRomCurve3([root, mid, tip])
    rayPaths.push(path)
    addBranch([root, mid, tip], 0.0075, 7)
    for (const u of [0.48, 0.68, 0.84]) {
      const origin = root.clone().lerp(tip, u)
      for (const side of [-1, 1]) {
        const branchAngle = angle + side * (0.24 + random() * 0.1)
        const branchLength = length * (0.21 - u * 0.08)
        const end = origin.clone().add(new THREE.Vector3(Math.sin(branchAngle) * branchLength, Math.cos(branchAngle) * branchLength, 0))
        const elbow = origin.clone().lerp(end, 0.52)
        elbow.z += side * 0.006
        addBranch([origin, elbow, end], 0.0038 * (1.12 - u * 0.4), 4)
        if (u < 0.8) {
          const fork = end.clone().add(new THREE.Vector3(side * 0.028, 0.032, 0))
          addBranch([elbow, end, fork], 0.0024, 3)
        }
      }
    }
  }
  for (let i = 0; i < rayPaths.length - 1; i += 1) {
    for (const u of [0.44, 0.62, 0.79]) {
      const left = rayPaths[i].getPoint(u)
      const right = rayPaths[i + 1].getPoint(u)
      const bridge = left.clone().lerp(right, 0.5)
      bridge.y += 0.009
      addBranch([left, bridge, right], 0.0026, 4)
    }
  }
  const merged = mergeGeometries(geometries, false)
  geometries.forEach((geometry) => geometry.dispose())
  const mesh = new THREE.Mesh(merged, material)
  mesh.name = '扇形珊瑚 · 平面网状分枝'
  mesh.castShadow = true
  mesh.receiveShadow = true
  group.add(mesh)
  return { group, phase: random() * TAU, restZ: 0, restY: 0 }
}

function createMushroomCap(index, random, materials) {
  const group = new THREE.Group()
  group.name = `蘑菇珊瑚 · 菌盖 ${index + 1}`
  const radius = 0.095 + random() * 0.055
  const height = 0.022 + random() * 0.012
  const geometry = new THREE.SphereGeometry(1, 36, 12)
  geometry.scale(radius, height, radius * 0.9)
  const positions = geometry.attributes.position
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i)
    const y = positions.getY(i)
    const z = positions.getZ(i)
    const radial = Math.min(1, Math.hypot(x / radius, z / (radius * 0.9)))
    const theta = Math.atan2(z, x)
    positions.setY(i, y + Math.sin(theta * 16 + index * 0.4) * 0.0045 * radial ** 1.5)
  }
  geometry.computeVertexNormals()
  const cap = new THREE.Mesh(geometry, materials.caps[index % materials.caps.length])
  cap.name = `蘑菇珊瑚 · 波浪菌盖 ${index + 1}`
  cap.castShadow = true
  cap.receiveShadow = true
  group.add(cap)

  const ridges = []
  for (let ray = 0; ray < 16; ray += 1) {
    const angle = (ray / 16) * TAU
    const points = []
    for (let step = 0; step <= 5; step += 1) {
      const u = 0.16 + (step / 5) * 0.79
      const x = Math.cos(angle) * radius * u
      const z = Math.sin(angle) * radius * 0.9 * u
      const y = height * Math.sqrt(Math.max(0, 1 - u * u)) + 0.002 + Math.sin(angle * 16 + index * 0.4) * 0.0045 * u ** 1.5
      points.push(new THREE.Vector3(x, y, z))
    }
    ridges.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 5, 0.0013, 4, false))
  }
  const ridgeGeometry = mergeGeometries(ridges, false)
  ridges.forEach((ridge) => ridge.dispose())
  const ridgeMesh = new THREE.Mesh(ridgeGeometry, materials.ridges)
  ridgeMesh.name = `蘑菇珊瑚 · 放射褶纹 ${index + 1}`
  group.add(ridgeMesh)
  return { group, baseScaleY: 1, phase: random() * TAU }
}

function createMushrooms(random, materials) {
  const group = new THREE.Group()
  group.name = '蘑菇珊瑚 · 层叠菌盖与放射褶纹'
  const caps = []
  const locations = [[2.93, 0.02, 0.14, 1], [-3.28, 0.02, 0.18, 0.72]]
  for (const [clusterIndex, [x, y, z, scale]] of locations.entries()) {
    const cluster = new THREE.Group()
    cluster.name = `蘑菇珊瑚 · 群落 ${clusterIndex + 1}`
    cluster.position.set(x, y, z)
    cluster.scale.setScalar(scale)
    const count = clusterIndex === 0 ? 7 : 5
    for (let i = 0; i < count; i += 1) {
      const stemHeight = 0.025 + random() * 0.05
      const cap = createMushroomCap(i, random, materials)
      const angle = i * 2.4
      const spread = i === 0 ? 0 : 0.09 + random() * 0.12
      cap.group.position.set(Math.cos(angle) * spread, stemHeight, Math.sin(angle) * spread * 0.65)
      cap.group.rotation.y = random() * TAU
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, stemHeight, 8), materials.stem)
      stem.name = `蘑菇珊瑚 · 短茎 ${clusterIndex + 1}-${i + 1}`
      stem.position.set(cap.group.position.x, stemHeight * 0.5, cap.group.position.z)
      stem.castShadow = true
      cluster.add(stem, cap.group)
      caps.push(cap)
    }
    group.add(cluster)
  }
  return { group, caps }
}

export function createRichPlanting() {
  const random = seeded(31131)
  const group = new THREE.Group()
  group.name = '新增四种 · 水草与珊瑚'
  const soft = new THREE.Group()
  soft.name = '柔性植物 · 宽叶与螺旋叶'
  const hard = new THREE.Group()
  hard.name = '硬质珊瑚 · 扇枝与菌盖'
  group.add(soft, hard)
  const materials = {
    leaves: [0x3b8771, 0x55a17d, 0x2f7167].map((color, index) => toonSurface(`皇冠草 · 宽叶绿 ${index + 1}`, color, { side: THREE.DoubleSide })),
    vein: new THREE.LineBasicMaterial({ name: '皇冠草 · 浅绿中脉', color: 0x94b78a, transparent: true, opacity: 0.66 }),
    ribbons: [0x739c68, 0x8dac70, 0x587f62].map((color, index) => toonSurface(`丝带草 · 螺旋绿 ${index + 1}`, color, { side: THREE.DoubleSide })),
    fan: toonSurface('扇形珊瑚 · 暖橘分枝', 0xc47b69, { flatShading: true }),
    caps: [0x9b87a7, 0xb193ae, 0x7e819e].map((color, index) => toonSurface(`蘑菇珊瑚 · 灰紫菌盖 ${index + 1}`, color)),
    ridges: toonSurface('蘑菇珊瑚 · 浅粉放射褶纹', 0xd0b4c2),
    stem: toonSurface('蘑菇珊瑚 · 灰粉短茎', 0x8d758a, { flatShading: true }),
  }
  const crown = createCrown(random, materials)
  const ribbons = createRibbons(random, materials)
  soft.add(crown.group, ribbons.group)
  const fans = [
    createFan(random, materials.fan, [-3.56, 0.025, -0.44], 1, '扇形珊瑚 · 左侧主扇'),
    createFan(random, materials.fan, [3.93, 0.025, -0.38], 0.64, '扇形珊瑚 · 右侧小扇'),
  ]
  const fanGroup = new THREE.Group()
  fanGroup.name = '扇形珊瑚 · 两株网状扇枝'
  const mushrooms = createMushrooms(random, materials)
  fans.forEach((fan) => fanGroup.add(fan.group))
  hard.add(fanGroup, mushrooms.group)
  return {
    group,
    soft,
    hard,
    flexible: [...crown.flexible, ...ribbons.flexible],
    fans,
    caps: mushrooms.caps,
    species: { crown: crown.group, ribbons: ribbons.group, fans: fanGroup, mushrooms: mushrooms.group },
  }
}

export function sampleRichPlanting(planting, phase) {
  for (const leaf of planting.flexible) {
    const attribute = leaf.mesh.geometry.attributes.position
    for (let i = 0; i < attribute.count; i += 1) {
      const x = leaf.base[i * 3]
      const y = leaf.base[i * 3 + 1]
      const z = leaf.base[i * 3 + 2]
      const u = y / leaf.height
      const wave = Math.sin(phase * leaf.frequency + leaf.phase + u * 0.85) * leaf.amplitude * u * u
      attribute.array[i * 3] = x + wave
      attribute.array[i * 3 + 2] = z + Math.cos(phase * 2 + leaf.phase + u) * leaf.amplitude * 0.35 * u * u
    }
    attribute.needsUpdate = true
    leaf.mesh.geometry.computeVertexNormals()
    if (leaf.midrib) {
      const vein = leaf.midrib.geometry.attributes.position
      for (let i = 0; i < vein.count; i += 1) {
        const x = leaf.veinBase[i * 3]
        const y = leaf.veinBase[i * 3 + 1]
        const z = leaf.veinBase[i * 3 + 2]
        const u = y / leaf.height
        const wave = Math.sin(phase * leaf.frequency + leaf.phase + u * 0.85) * leaf.amplitude * u * u
        vein.array[i * 3] = x + wave
        vein.array[i * 3 + 2] = z + Math.cos(phase * 2 + leaf.phase + u) * leaf.amplitude * 0.35 * u * u
      }
      vein.needsUpdate = true
    }
  }
  for (const fan of planting.fans) {
    fan.group.rotation.z = fan.restZ + Math.sin(phase * 2 + fan.phase) * 0.018
    fan.group.rotation.y = fan.restY + Math.sin(phase + fan.phase) * 0.035
  }
  for (const cap of planting.caps) {
    cap.group.scale.y = cap.baseScaleY * (1 + Math.sin(phase * 3 + cap.phase) * 0.018)
  }
}
