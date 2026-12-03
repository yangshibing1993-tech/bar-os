import { build } from '../../../node_modules/esbuild/lib/main.js'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const root = path.resolve(project, '../..')
const publicDir = path.join(project, 'public')
const modelNames = ['blue_tang_illustrated.glb', 'angelfish_illustrated.glb', 'guppy_illustrated.glb']
const textureNames = [
  'blue_tang_illustrated.png',
  'clownfish_illustrated.png',
  'golden_illustrated.png',
  'mint_illustrated.png',
  'violet_illustrated.png',
  'angelfish_illustrated.png',
  'guppy_illustrated.png',
]
const assetEntries = []
for (const name of modelNames) {
  const data = await readFile(path.join(publicDir, 'models', name))
  assetEntries.push([`/models/${name}`, `data:model/gltf-binary;base64,${data.toString('base64')}`])
}
for (const name of textureNames) {
  const data = await readFile(path.join(publicDir, 'textures', name))
  assetEntries.push([`/textures/${name}`, `data:image/png;base64,${data.toString('base64')}`])
}
const dracoDir = path.join(project, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', 'gltf')
for (const name of ['draco_wasm_wrapper.js', 'draco_decoder.wasm']) {
  const data = await readFile(path.join(dracoDir, name))
  assetEntries.push([`embedded/${name}`, `data:application/octet-stream;base64,${data.toString('base64')}`])
}
const manifest = `export default ${JSON.stringify(Object.fromEntries(assetEntries))}`

const result = await build({
  absWorkingDir: project,
  entryPoints: ['src/card-runtime.js'],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'BarosAquarium3D',
  platform: 'browser',
  target: ['chrome120'],
  minify: true,
  define: { 'import.meta.url': '"file:///embedded/"' },
  legalComments: 'none',
  plugins: [{
    name: 'aquarium-embedded-assets',
    setup(build) {
      build.onResolve({ filter: /^aquarium-card-assets$/ }, () => ({ path: 'assets', namespace: 'aquarium-assets' }))
      build.onLoad({ filter: /.*/, namespace: 'aquarium-assets' }, () => ({ contents: manifest, loader: 'js' }))
    },
  }],
})
const runtime = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/\t/g, '  ').split('\n').map((line) => line.trimEnd()).join('\n')
const outputDir = path.join(project, 'card-build')
await mkdir(outputDir, { recursive: true })
await writeFile(path.join(outputDir, 'aquarium3d-runtime.js'), runtime)
await writeFile(path.join(outputDir, 'manifest.json'), JSON.stringify({
  bytes: Buffer.byteLength(runtime),
  models: modelNames,
  textures: textureNames,
  source: 'src/card-runtime.js + src/tank-scene.js + src/tank-plants.js',
}, null, 2))

if (process.argv.includes('--inject')) {
  const indexPath = path.join(root, 'index.html')
  const source = await readFile(indexPath, 'utf8')
  const startMarker = '// __BAROS_AQUARIUM_3D_RUNTIME_START__'
  const endMarker = '// __BAROS_AQUARIUM_3D_RUNTIME_END__'
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)
  if (start < 0 || end < 0 || end < start) throw new Error('根 index.html 缺少 3D 鱼缸生成标记')
  const contentStart = source.indexOf('\n', start) + 1
  const next = source.slice(0, contentStart) + '// prettier-ignore\n      ' + runtime + '\n      ' + source.slice(end)
  await writeFile(indexPath, next)
}
console.log(JSON.stringify({ runtimeBytes: Buffer.byteLength(runtime), injected: process.argv.includes('--inject') }))
