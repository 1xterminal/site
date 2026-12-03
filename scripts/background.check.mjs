import assert from 'node:assert/strict'
import { launchBrowser } from './playwright.mjs'

const browser = await launchBrowser()
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
await context.addInitScript(() => {
  window.probe = { draws: 0, contexts: 0, notes: 0, pulses: [], audio: null }
  const clear = CanvasRenderingContext2D.prototype.clearRect
  CanvasRenderingContext2D.prototype.clearRect = function (...args) { window.probe.draws++; return clear.apply(this, args) }
  const animate = Element.prototype.animate
  Element.prototype.animate = function (...args) { if (this.matches('kbd')) window.probe.pulses.push(this.dataset.key); return animate.apply(this, args) }
  const NativeAudio = window.AudioContext
  window.AudioContext = class extends NativeAudio {
    constructor(...args) { super(...args); window.probe.contexts++; window.probe.audio = this }
    createOscillator() {
      const oscillator = super.createOscillator()
      const start = oscillator.start.bind(oscillator)
      oscillator.start = (...args) => { window.probe.notes++; start(...args) }
      return oscillator
    }
  }
})
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
const origin = process.argv[2] || 'http://127.0.0.1:4191'
const probe = () => page.evaluate(() => ({ ...window.probe, audio: window.probe.audio?.state }))
const selected = () => page.locator('.tv-rail:not([inert]) .rail-option.selected').getAttribute('aria-label')

try {
  await page.goto(origin)
  await page.locator('.silk-wave[data-ready="true"]').waitFor()
  await page.locator('.aero-art').evaluate(el => el.decode())
  assert.equal(await page.locator('.silk-wave').getAttribute('data-paused'), 'false', 'Home renders original Longhorn animation')
  assert.equal(await page.locator('.aero-art').isVisible(), false, 'Image is fallback only, not active background')
  assert.equal(await page.locator('.profile-card').evaluate(el => getComputedStyle(el).borderTopWidth), '0px', 'Profile stays frameless')
  assert.equal(await page.locator('.compact-art').first().evaluate(el => getComputedStyle(el).backgroundImage), 'none', 'Inactive glyphs stay frameless')
  assert.equal(await page.locator('.aero-art').evaluate(el => el.getAnimations().length), 0, 'No fake image-drift animation remains')
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')) })
  assert.equal(await page.locator('.silk-wave').getAttribute('data-paused'), 'true', 'Home Canvas pauses with hidden document')
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')) })
  assert.equal(await selected(), 'All projects')
  assert.equal(await page.getByRole('button', { name: 'Sound on', exact: true }).getAttribute('aria-pressed'), 'true', 'Sound defaults to on')
  assert.equal((await probe()).contexts, 0, 'Audio remains unallocated before first gesture')
  await page.keyboard.press('ArrowLeft')
  assert.deepEqual((await probe()).pulses, [], 'Boundary navigation stays unlit')
  await page.waitForFunction(() => window.probe.audio?.state === 'running')
  assert.equal((await probe()).notes, 0, 'No sound at boundary')
  await page.getByRole('button', { name: 'Web projects', exact: true }).hover()
  assert.equal((await probe()).notes, 0, 'Hover selection stays silent')
  await page.getByRole('button', { name: 'Featured', exact: true }).hover()
  await page.getByRole('button', { name: 'Featured', exact: true }).focus()
  await page.keyboard.press('ArrowLeft')
  assert.equal(await selected(), 'All projects')
  assert.deepEqual((await probe()).pulses, ['ArrowLeft'], 'Successful move pulses once, not again on focus')
  assert.equal((await probe()).notes, 2, 'One successful move plays one two-oscillator tick')
  await page.waitForTimeout(80)
  const boundary = await probe()
  await page.keyboard.press('ArrowLeft')
  assert.equal((await probe()).notes, boundary.notes, 'No sound at boundary')
  assert.deepEqual((await probe()).pulses, boundary.pulses)
  await page.getByRole('button', { name: 'Motion on', exact: true }).focus()
  await page.keyboard.press('ArrowRight')
  assert.deepEqual((await probe()).pulses, boundary.pulses, 'Unrelated controls do not pulse prompts')
  await page.getByRole('button', { name: 'All projects', exact: true }).click()
  await page.getByRole('region', { name: 'Project library' }).waitFor()
  await page.getByRole('button', { name: 'Motion on', exact: true }).click()
  assert.equal(await page.locator('.silk-wave').getAttribute('data-paused'), 'true')
  const paused = (await probe()).draws
  await page.waitForTimeout(120)
  assert.equal((await probe()).draws, paused, 'Motion off stops rendering')
  await page.getByRole('button', { name: 'Motion off', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.silk-wave').dataset.paused === 'false')
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')) })
  const hidden = (await probe()).draws
  await page.waitForTimeout(120)
  assert.equal((await probe()).draws, hidden, 'Hidden document stops rendering')
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')) })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => document.querySelector('.silk-wave').dataset.paused === 'true')
  const reduced = (await probe()).draws
  await page.waitForTimeout(120)
  assert.equal((await probe()).draws, reduced, 'Reduced motion keeps one static frame even with stored Motion on')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(() => document.querySelector('.silk-wave').dataset.paused === 'false')
  const resumed = (await probe()).draws
  await page.waitForTimeout(120)
  assert.ok((await probe()).draws > resumed, 'Leaving reduced motion resumes rendering')
  await page.getByRole('button', { name: 'Motion on', exact: true }).click()

  await page.getByRole('button', { name: 'Back to Start' }).click()
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    const suffix = `${viewport.width}x${viewport.height}`
    assert.ok(await page.locator('.profile-card').evaluate(el => el.getBoundingClientRect().width <= 280.1))
    for (const item of await page.locator('.tv-rail:not([inert]) .rail-option:not(.selected)').all()) {
      const centered = await item.evaluate(el => {
        const button = el.getBoundingClientRect()
        const icon = el.querySelector('.compact-art .tile-icon').getBoundingClientRect()
        const label = el.querySelector('.rail-label').getBoundingClientRect()
        return Math.abs(icon.x + icon.width / 2 - button.x - button.width / 2) < 1 && Math.abs(label.x + label.width / 2 - button.x - button.width / 2) < 1
      })
      assert.equal(centered, true, 'Inactive icons and captions share button center at ' + suffix)
    }
    assert.equal(await page.locator('.rail-label').first().evaluate(el => getComputedStyle(el).overflow), 'visible', 'Caption glow is not cropped to text box')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    await page.getByRole('button', { name: 'All projects', exact: true }).click()
    await page.getByRole('region', { name: 'Project library' }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Sound on', exact: true }).getAttribute('aria-pressed'), 'true')
    const canvas = await page.locator('.silk-wave').evaluate(el => ({ pixels: el.width * el.height, ready: el.dataset.ready }))
    assert.equal(canvas.ready, 'true')
    assert.ok(canvas.pixels <= 1_200_000, 'Canvas backing store respects capped resolution')
    const footer = page.locator('.library-footer')
    await footer.scrollIntoViewIfNeeded()
    assert.ok(await footer.evaluate(el => { const r=el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight + 1 }))
    await page.getByRole('button', { name: 'Back to Start' }).click()
    await page.locator('.menu-screen').waitFor({ state: 'visible' })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'All projects', exact: true }).click()
  const title = await page.locator('.project-spotlight h2').textContent()
  await page.keyboard.press('ArrowRight')
  assert.notEqual(await page.locator('.project-spotlight h2').textContent(), title)
  await page.keyboard.press('ArrowUp')
  assert.equal(await page.evaluate(() => document.activeElement.closest('.library-folders') !== null), true)
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.locator('.library-folders .active').textContent(), 'Featured')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await page.locator('.media-page').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('region', { name: 'Project library' }).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.menu-screen').waitFor({ state: 'visible' })
  await page.getByRole('button', { name: 'Sound on', exact: true }).click()
  const muted = (await probe()).notes
  await page.getByRole('button', { name: 'All projects', exact: true }).focus()
  await page.keyboard.press('ArrowRight')
  assert.equal((await probe()).notes, muted, 'Sound off suppresses notes')
  await page.reload()
  assert.equal((await probe()).contexts, 0, 'Stored sound off does not allocate audio')
  assert.equal(await page.getByRole('button', { name: 'Motion off', exact: true }).getAttribute('aria-pressed'), 'false')
  await page.emulateMedia({ forcedColors: 'active' })
  assert.equal(await page.locator('.aero-background').evaluate(el => getComputedStyle(el).display), 'none')
  await page.emulateMedia({ forcedColors: 'none' })
  await page.getByRole('button', { name: 'All projects', exact: true }).click()
  await page.getByRole('region', { name: 'Project library' }).waitFor()
  await page.locator('.silk-wave').dispatchEvent('contextlost')
  assert.equal(await page.locator('.aero-ribbons').isVisible(), true, 'Lost context restores SVG fallback')
  await page.locator('.silk-wave').dispatchEvent('contextrestored')
  assert.equal(await page.locator('.silk-wave').getAttribute('data-ready'), 'true')
  const fallback = await context.newPage()
  await fallback.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
  await fallback.goto(origin + '/#projects')
  await fallback.locator('.aero-ribbons').evaluate(el => el.decode())
  assert.equal(await fallback.locator('.aero-ribbons').isVisible(), true, 'Unavailable Canvas retains SVG fallback')
  assert.equal(await fallback.locator('.silk-wave').getAttribute('data-ready'), null)
  await fallback.goto(origin)
  await fallback.locator('.aero-art').evaluate(el => el.decode())
  assert.equal(await fallback.locator('.aero-art').isVisible(), true, 'Home retains static fallback when Canvas is unavailable')
  await fallback.close()
  const unsupported = await context.newPage()
  await unsupported.addInitScript(() => { window.AudioContext = undefined; Storage.prototype.getItem = () => { throw new Error('Storage blocked') }; Storage.prototype.setItem = () => { throw new Error('Storage blocked') } })
  await unsupported.goto(origin)
  await unsupported.getByRole('button', { name: 'Sound on', exact: true }).click()
  await unsupported.getByRole('button', { name: 'All projects', exact: true }).click()
  await unsupported.getByRole('region', { name: 'Project library' }).waitFor()
  await unsupported.close()
  assert.deepEqual(errors, [])
  console.log('Console checks passed: navigation feedback, opt-in audio, lifecycle, fallback, and 3 responsive viewports.')
} finally { await browser.close() }
