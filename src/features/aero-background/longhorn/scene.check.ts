import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { paths, transforms, gradients, layers } from './scene.ts'
import { colors } from './palette.ts'
import { animationValue } from './timing.ts'

const geometry = JSON.stringify([paths, transforms, gradients, layers])
assert.equal(createHash('sha256').update(geometry).digest('hex'), '0ca4e41ba16bbfb8e46c2eef0714a27235cc9764f427043f811a3e7fcaacaf6b', 'Retain upstream geometry, gradient positions, draw order, and timelines')
assert.equal(paths.length, 33)
assert.equal(layers.length, 54)
assert.equal(animationValue([5, 0, 1, true], 0), 0)
assert.equal(animationValue([5, 0, 1, true], 5), 1)
assert.equal(animationValue([5, 0, 1, true], 7.5), .5)
assert.equal(animationValue([5, 0, 1, true], 10), 0)
assert.equal(animationValue([20, 0, 200, false], 10), 100)
assert.equal(animationValue([20, 0, 200, false], 20), 0)
assert.equal(animationValue([0, 0, 200, true], 10), 200)
for (const [path, transform, opacity, gradient] of layers) {
  assert.ok(paths[path] && transforms[transform] && gradients[gradient])
  for (const time of [0, 2, 7, 8, 20, 100]) assert.ok(animationValue(opacity, time) >= 0 && animationValue(opacity, time) <= 1)
}
for (const [, stops] of gradients) for (const [offset, color] of stops) {
  assert.ok(offset >= 0 && offset <= 1)
  assert.ok(colors[color])
}
console.log('Longhorn geometry, palette references, and animation timing checks passed.')
