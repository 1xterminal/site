import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const root = fileURLToPath(new URL('..', import.meta.url))
const assets = join(root, 'dist/assets')
const files = readdirSync(assets).map(name => ({ name, data: readFileSync(join(assets, name)) }))
const scripts = files.filter(file => file.name.endsWith('.js'))
const entryScripts = scripts.filter(file => !file.name.startsWith('CrtSceneCanvas-'))
const lazy3dScripts = scripts.filter(file => file.name.startsWith('CrtSceneCanvas-'))
const fonts = files.filter(file => /[.](woff2?|ttf)$/.test(file.name))
const entryBytes = entryScripts.reduce((sum, file) => sum + file.data.length, 0)
const entryGzipBytes = entryScripts.reduce((sum, file) => sum + gzipSync(file.data).length, 0)
const lazy3dGzipBytes = lazy3dScripts.reduce((sum, file) => sum + gzipSync(file.data).length, 0)
const fontBytes = fonts.reduce((sum, file) => sum + file.data.length, 0)
const coreBytes = files.filter(file => !file.name.startsWith('CrtSceneCanvas-')).reduce((sum, file) => sum + file.data.length, 0)
const crtModel = readFileSync(join(root, 'dist/models/trinitron-crt.glb'))
const crtModelGzipBytes = gzipSync(crtModel).length
const pocketModel = readFileSync(join(root, 'dist/models/pocket-pmc05.glb'))
const pocketModelGzipBytes = gzipSync(pocketModel).length

assert.ok(entryScripts.length && fonts.length, 'Build application before checking payload')
assert.ok(entryBytes <= 292_000, `Entry JavaScript exceeds 292 KB: ${entryBytes}`)
assert.ok(entryGzipBytes <= 92_000, `Compressed entry JavaScript exceeds 92 KB: ${entryGzipBytes}`)
assert.ok(lazy3dScripts.length === 1, 'Expected dedicated lazy 3D CRT chunk')
assert.ok(lazy3dGzipBytes <= 175_000, `Compressed lazy 3D CRT chunk exceeds 175 KB: ${lazy3dGzipBytes}`)
assert.ok(crtModel.subarray(0, 4).toString('ascii') === 'glTF', 'CRT model must be a valid binary glTF (.glb)')
assert.ok(crtModel.length <= 1_100_000, `CRT GLB exceeds 1.1 MB raw: ${crtModel.length}`)
assert.ok(crtModelGzipBytes < 330_000, `Compressed CRT GLB must stay below 330 KB: ${crtModelGzipBytes}`)
assert.ok(fontBytes <= 215_000, `Fonts exceed 215 KB: ${fontBytes}`)
assert.ok(coreBytes <= 1_100_000, `Core built assets exceed 1.1 MB: ${coreBytes}`)

assert.equal(pocketModel.subarray(0, 4).toString('ascii'), 'glTF', 'Pocket model must be a valid GLB')
assert.ok(pocketModelGzipBytes <= 120_000, 'Compressed Pocket GLB exceeds 120 KB: ' + pocketModelGzipBytes)

for (const font of fonts) {
  assert.equal(font.data.subarray(0, 4).toString('ascii'), 'wOFF', `${font.name}: expected valid WOFF font`)
}

const html = readFileSync(join(root, 'dist/index.html'), 'utf8')
const sharingCard = readFileSync(join(root, 'dist/social-preview.png'))
assert.equal(sharingCard.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Sharing card must be a PNG')
assert.equal(sharingCard.readUInt32BE(16), 1200, 'Sharing card width must be 1200px')
assert.equal(sharingCard.readUInt32BE(20), 630, 'Sharing card height must be 630px')
assert.ok(html.includes('as="font"') && html.includes('crossorigin'), 'Preload primary font with CORS')
for (const match of html.matchAll(/(?:src|href)="([/]assets[/][^"]+)"/g)) {
  assert.ok(files.some(file => '/assets/' + file.name === match[1]), `Missing built asset: ${match[1]}`)
}
console.log(`Performance budget passed. Entry JS ${entryBytes} B (gzip ${entryGzipBytes} B), lazy 3D gzip ${lazy3dGzipBytes} B, CRT GLB ${crtModel.length} B (gzip ${crtModelGzipBytes} B), Pocket GLB ${pocketModel.length} B (gzip ${pocketModelGzipBytes} B), fonts ${fontBytes} B, core assets ${coreBytes} B.`)
