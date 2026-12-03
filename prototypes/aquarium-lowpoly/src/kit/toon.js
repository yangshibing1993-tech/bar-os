import * as THREE from 'three'

// A small scene-local cel-shading kit. Outlines share geometry and skeletons with
// the source meshes, so the ink follows exactly the same deformation as the fish.
export function createToonStyle() {
  const gradientMap = new THREE.DataTexture(new Uint8Array([105, 160, 215, 255]), 4, 1, THREE.RedFormat)
  gradientMap.name = '卡通 · 四阶明暗'
  gradientMap.minFilter = THREE.NearestFilter
  gradientMap.magFilter = THREE.NearestFilter
  gradientMap.generateMipmaps = false
  gradientMap.needsUpdate = true

  const outlineWidth = { value: 0.0042 }
  const outlineMaterial = new THREE.MeshBasicMaterial({
    name: '卡通轮廓 · 深墨蓝',
    color: 0x071521,
    side: THREE.BackSide,
  })
  outlineMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineWidth = outlineWidth
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uOutlineWidth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normal * uOutlineWidth;')
  }

  const materials = new Map()
  const originals = new Set()
  const outlines = []

  function convertMaterial(source) {
    if (materials.has(source)) return materials.get(source)
    const material = new THREE.MeshToonMaterial({
      name: source.name,
      color: source.color?.clone() ?? new THREE.Color(0xffffff),
      gradientMap,
      map: source.map ?? null,
      alphaMap: source.alphaMap ?? null,
      emissive: source.emissive?.clone() ?? new THREE.Color(0x000000),
      emissiveMap: source.emissiveMap ?? null,
      emissiveIntensity: source.emissiveIntensity ?? 1,
      side: source.side,
      transparent: source.transparent,
      opacity: source.opacity,
      depthWrite: source.depthWrite,
      depthTest: source.depthTest,
      alphaTest: source.alphaTest,
      vertexColors: source.vertexColors,
    })
    material.onBeforeCompile = source.onBeforeCompile
    materials.set(source, material)
    originals.add(source)
    return material
  }

  function apply(root, { outline = false } = {}) {
    const meshes = []
    root.traverse((object) => {
      if (object.isMesh && !object.userData.toonOutline) meshes.push(object)
    })
    for (const mesh of meshes) {
      const sources = [].concat(mesh.material)
      const shouldOutline = outline && !sources.every((material) => /Eyes|glint|眼白|瞳孔|眼神/i.test(material.name))
      mesh.material = Array.isArray(mesh.material)
        ? sources.map(convertMaterial)
        : convertMaterial(sources[0])
      if (!shouldOutline) continue
      const ink = mesh.clone(false)
      ink.name = `${mesh.name || '网格'} · 卡通轮廓`
      ink.material = outlineMaterial
      ink.castShadow = false
      ink.receiveShadow = false
      ink.frustumCulled = false
      ink.userData.toonOutline = true
      mesh.parent.add(ink)
      outlines.push(ink)
    }
  }

  return {
    apply,
    setOutlineStrength(value) {
      outlineWidth.value = 0.0042 * value
      for (const ink of outlines) ink.visible = value > 0
    },
    dispose() {
      gradientMap.dispose()
      for (const material of originals) material.dispose()
    },
  }
}
