import assert from 'node:assert/strict'
import { canUseCrtDesk, clampParallax, grilleOpacityForWidth } from './crtView.ts'

assert.equal(canUseCrtDesk(1440, 900, true, true, false), true)
assert.equal(canUseCrtDesk(1280, 720, true, true, false), true)
assert.equal(canUseCrtDesk(900, 540, true, true, false), true, 'Split-screen and scaled laptops keep the 3D CRT')
assert.equal(canUseCrtDesk(720, 800, true, true, false), true, 'Half-screen desktop windows keep the 3D CRT')
assert.equal(canUseCrtDesk(640, 480, true, true, false), true, 'Compact desktop windows keep the 3D CRT')
assert.equal(canUseCrtDesk(1024, 768, true, true, false, true), true, 'Tablets keep the 3D CRT')
assert.equal(canUseCrtDesk(390, 844, true, true, false, true), false, 'Portrait phones stay on flat Media Center')
assert.equal(canUseCrtDesk(844, 390, true, true, false, true), false, 'Landscape phones stay on flat Media Center')
assert.equal(canUseCrtDesk(500, 800, true, true, false), false, 'Ultra-narrow viewports stay flat')
assert.equal(canUseCrtDesk(1440, 900, false, true, false), false, 'Motion off disables 3D CRT stage')
assert.equal(canUseCrtDesk(1440, 900, true, false, false), false, 'Missing WebGL falls back cleanly')
assert.equal(canUseCrtDesk(1440, 900, true, true, true), false, 'Forced colors mode stays flat')

assert.deepEqual(clampParallax(2.5, -3), [1, -1])
assert.deepEqual(clampParallax(Number.NaN, 0.25), [0, 0.25])

assert.equal(grilleOpacityForWidth(360), 0)
assert.equal(grilleOpacityForWidth(900), 1)
assert.ok(grilleOpacityForWidth(590) > 0.4 && grilleOpacityForWidth(590) < 0.6)

console.log('CRT view model checks passed.')
