import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import assets from 'aquarium-card-assets'
import { createTankScene } from './tank-scene.js'

const DURATION = 24

function bytesFromDataUri(uri) {
  const base64 = uri.slice(uri.indexOf(',') + 1)
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function createCardAsset(animations) {
  const draco = new DRACOLoader()
  draco.setDecoderPath('embedded/')
  draco.setDecoderConfig({ type: 'wasm' })
  draco.setWorkerLimit(2)
  draco._loadLibrary = (url) => {
    if (url.endsWith('.js')) return Promise.resolve(new TextDecoder().decode(bytesFromDataUri(assets[url])))
    if (url.endsWith('.wasm')) return Promise.resolve(bytesFromDataUri(assets[url]).buffer)
    return Promise.reject(new Error(`3D鱼缸未知解码资源：${url}`))
  }
  const loader = new GLTFLoader()
  loader.setDRACOLoader(draco)
  return {
    async loadModel(path) {
      const uri = assets[path]
      if (!uri) throw new Error(`3D鱼缸缺少内嵌模型：${path}`)
      const gltf = await loader.parseAsync(bytesFromDataUri(uri).buffer, '')
      return { object: gltf.scene, animations: gltf.animations, unit: 'm' }
    },
    resolveURL(path) { return assets[path] ?? path },
    register() {},
    registerParams() {},
    subscribe() { return () => {} },
    registerAnimation(id, animation) { animations.push({ id, ...animation }) },
    dispose() { draco.dispose() },
  }
}

export function mount(card) {
  const canvas = card.querySelector('.aquarium3d-canvas')
  const status = card.querySelector('[data-aquarium3d-status]')
  const animations = []
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let renderer
  let session
  let assetAdapter
  let resizeObserver
  let intersectionObserver
  let editObserver
  let disposed = false
  let ready = false
  let raf = 0
  let time = 0
  let lastFrame = 0
  let visible = true
  let fps = 0
  let fpsFrames = 0
  let fpsStarted = 0
  let frames = 0

  const setStatus = (text) => {
    if (status) status.textContent = text
  }
  const editing = () => Boolean(card.closest('.board-editing'))
  const shouldRun = () => ready && !disposed && !document.hidden && visible && !editing() && !reducedMotion.matches

  function renderAt(nextTime) {
    if (!session || !renderer) return
    time = ((nextTime % DURATION) + DURATION) % DURATION
    for (const animation of animations) animation.sample(time)
    renderer.render(session.scene, session.camera)
    frames += 1
  }

  function frame(now) {
    raf = 0
    if (!shouldRun()) return
    if (lastFrame && now - lastFrame < 1000 / 60 - 0.5) {
      raf = requestAnimationFrame(frame)
      return
    }
    const delta = lastFrame ? Math.min((now - lastFrame) / 1000, 0.1) : 0
    lastFrame = now
    renderAt(time + delta)
    fpsFrames += 1
    if (!fpsStarted) fpsStarted = now
    if (now - fpsStarted >= 1000) {
      fps = (fpsFrames * 1000) / (now - fpsStarted)
      fpsFrames = 0
      fpsStarted = now
    }
    raf = requestAnimationFrame(frame)
  }

  function syncPlayback() {
    if (shouldRun()) {
      if (!raf) {
        lastFrame = 0
        raf = requestAnimationFrame(frame)
      }
    } else {
      cancelAnimationFrame(raf)
      raf = 0
      lastFrame = 0
    }
  }

  function resize() {
    if (!renderer || !session || disposed) return
    const width = Math.max(1, Math.round(card.clientWidth))
    const height = Math.max(1, Math.round(card.clientHeight))
    renderer.setSize(width, height, false)
    const aspect = width / height
    const camera = session.camera
    const halfWidth = 4.2
    camera.left = -halfWidth
    camera.right = halfWidth
    camera.top = halfWidth / aspect
    camera.bottom = -halfWidth / aspect
    camera.updateProjectionMatrix()
    renderer.render(session.scene, session.camera)
  }

  function onVisibility() { syncPlayback() }
  function onMotionChange() { syncPlayback() }
  document.addEventListener('visibilitychange', onVisibility)
  reducedMotion.addEventListener('change', onMotionChange)

  function cleanup() {
    if (disposed) return
    disposed = true
    ready = false
    cancelAnimationFrame(raf)
    raf = 0
    resizeObserver?.disconnect()
    intersectionObserver?.disconnect()
    editObserver?.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    reducedMotion.removeEventListener('change', onMotionChange)
    session?.dispose()
    assetAdapter?.dispose()
    assetAdapter = null
    if (renderer) {
      renderer.dispose()
      renderer.forceContextLoss()
    }
    renderer = null
    session = null
    card.dataset.aquarium3dReady = 'false'
  }

  const api = {
    ready: null,
    seek(seconds) {
      if (!ready) return false
      cancelAnimationFrame(raf)
      raf = 0
      renderAt(Number(seconds) || 0)
      return true
    },
    resume: syncPlayback,
    pose() {
      const pose = []
      session?.scene.traverse((object) => {
        if (object.isBone || object.name?.includes('路径与姿态')) {
          pose.push({ name: object.name, position: object.position.toArray(), quaternion: object.quaternion.toArray() })
        }
        if (object.name === '水体 · 远景色调与顶部柔光') pose.push({ waterTime: object.material.uniforms.uTime.value })
      })
      return pose
    },
    stats() {
      const fish = []
      const bones = new Set()
      const textures = new Set()
      session?.scene.traverse((object) => {
        if (object.name?.includes('路径与姿态')) fish.push(object.name)
        if (object.isBone) bones.add(object.uuid)
        for (const material of [].concat(object.material ?? [])) {
          if (material.map?.name?.includes('原创卡通纹样')) textures.add(material.map.name)
        }
      })
      return {
        ready,
        disposed,
        running: Boolean(raf),
        time,
        fps: Math.round(fps * 10) / 10,
        frames,
        fish: fish.length,
        boneInstances: bones.size,
        animations: animations.length,
        textures: textures.size,
        drawCalls: renderer?.info.render.calls ?? 0,
        triangles: renderer?.info.render.triangles ?? 0,
        width: canvas.width,
        height: canvas.height,
        cssWidth: canvas.clientWidth,
        cssHeight: canvas.clientHeight,
      }
    },
    dispose: cleanup,
  }

  api.ready = (async () => {
    try {
      setStatus('装配水景…')
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFShadowMap
      assetAdapter = createCardAsset(animations)
      session = await createTankScene({ asset: assetAdapter })
      if (disposed) {
        session.dispose()
        return api
      }
      ready = true
      card.dataset.aquarium3dReady = 'true'
      setStatus('实时渲染')
      renderAt(0)
      resizeObserver = new ResizeObserver(resize)
      resizeObserver.observe(card)
      intersectionObserver = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        syncPlayback()
      })
      intersectionObserver.observe(card)
      const scenes = document.getElementById('scenes')
      if (scenes) {
        editObserver = new MutationObserver(syncPlayback)
        editObserver.observe(scenes, { attributes: true, attributeFilter: ['class'] })
      }
      resize()
      syncPlayback()
      return api
    } catch (error) {
      setStatus('3D 加载失败')
      card.dataset.aquarium3dReady = 'error'
      cleanup()
      throw error
    }
  })()

  return api
}
