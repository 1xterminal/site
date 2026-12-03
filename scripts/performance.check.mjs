import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const root = fileURLToPath(new URL('..', import.meta.url))
const assets = join(root, 'dist/assets')
const files = readdirSync(assets).map(name => ({ name, data: readFileSync(join(assets, name)) }))
const scripts = files.filter(file => file.name.endsWith('.js'))
const fonts = files.filter(file => /[.](woff2?|ttf)$/.test(file.name))
const scriptBytes = scripts.reduce((sum, file) => sum + file.data.length, 0)
const gzipBytes = scripts.reduce((sum, file) => sum + gzipSync(file.data).length, 0)
const fontBytes = fonts.reduce((sum, file) => sum + file.data.length, 0)
const totalBytes = files.reduce((sum, file) => sum + file.data.length, 0)

assert.ok(scripts.length && fonts.length, 'Build application before checking payload')
assert.ok(scriptBytes <= 292_000, `JavaScript exceeds 292 KB: ${scriptBytes}`)
assert.ok(gzipBytes <= 90_000, `Compressed JavaScript exceeds 90 KB: ${gzipBytes}`)
assert.ok(fontBytes <= 215_000, `Fonts exceed 215 KB: ${fontBytes}`)
assert.ok(totalBytes <= 1_100_000, `Total built assets exceed 1.1 MB: ${totalBytes}`)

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
console.log(`Performance budget passed. JS ${scriptBytes} B (gzip ${gzipBytes} B), fonts ${fontBytes} B, total assets ${totalBytes} B.`)
