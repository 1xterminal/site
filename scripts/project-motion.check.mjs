import assert from 'node:assert/strict'
import { launchBrowser } from './playwright.mjs'

const browser = await launchBrowser()
const origin = process.argv[2] || 'http://127.0.0.1:4191'

try {
  for (const compact of [false, true]) {
    const label = compact ? 'compact' : 'desktop'
    const context = await browser.newContext({ viewport: compact ? { width: 390, height: 844 } : { width: 1440, height: 900 }, hasTouch: compact, isMobile: compact, reducedMotion: 'no-preference' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
      if (localStorage.getItem('portfolio-motion') !== null) return
      localStorage.setItem('portfolio-crt-view', 'fullscreen')
      localStorage.setItem('portfolio-motion', 'on')
      localStorage.setItem('portfolio-collection', '0')
      localStorage.setItem('portfolio-project', 'kostly')
    })
    const grid = () => page.locator('.library-media:not([inert]) .project-grid')
    const selected = () => grid().locator('.focused')
    const settle = async () => {
      await page.waitForFunction(() => !document.activeViewTransition)
      await page.waitForTimeout(420)
    }
    await page.goto(origin + '/#projects')
    await page.evaluate(() => document.fonts.ready)
    await settle()
    assert.equal(await grid().locator('.project-card-label').count(), 0, 'No duplicate names underneath artwork')
    const materials = await grid().locator('.project-card').evaluateAll(elements => elements.map(el => ({
      selected: el.classList.contains('focused'),
      dim: Number(getComputedStyle(el.querySelector('.project-cover'), '::before').opacity),
      logoOpacity: getComputedStyle(el.querySelector('img')).opacity,
      glass: getComputedStyle(el, '::before').backgroundImage,
      label: el.getAttribute('aria-label'),
    })))
    assert.ok(materials.every(item => item.logoOpacity === '1' && item.label.startsWith('Select ')), 'Real artwork retains color and accessible names')
    assert.ok(materials.every(item => item.selected ? item.dim === 0 && item.glass.includes('gradient') : item.dim > 0 && item.dim < 1), 'Navy dimming separates neighbours from glass-lit selection')
    assert.equal(await selected().evaluate(el => getComputedStyle(el).outlineOffset), '0px', 'Keyboard outline follows glass edge, not second box')
    const sizes = await grid().locator('.project-card').evaluateAll(elements => elements.map(el => ({ current: el.classList.contains('focused'), width: el.getBoundingClientRect().width, opacity: Number(getComputedStyle(el).opacity) })))
    const focus = sizes.find(item => item.current)
    assert.ok(sizes.every(item => item.current || item.width < focus.width * .7), 'Selected artwork dominates all neighbours')
    await selected().focus()
    await page.keyboard.press('ArrowRight')
    await settle()
    assert.equal(await selected().getAttribute('aria-label'), 'Select MonkeyPOS Next')
    await page.keyboard.press('ArrowUp')
    const focusedCardBefore = await selected().evaluateHandle(el => el)
    const focusedTopBefore = (await selected().boundingBox()).y
    await page.keyboard.press('ArrowDown')
    assert.equal(await page.locator('.library-media').count(), 1, 'Collection switch keeps one persistent cover rail')
    assert.equal(await selected().evaluate((el, before) => el === before, focusedCardBefore), true, 'Persistent project cover does not remount on collection switch')
    assert.ok(Math.abs((await selected().boundingBox()).y - focusedTopBefore) < 1, 'Focused cover does not jump vertically on collection switch')
    await focusedCardBefore.dispose()
    await settle()
    assert.equal(await page.locator('.library-folders .active').textContent(), 'Featured')
    assert.equal(await grid().locator('.project-card').count(), 4)
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    assert.equal(await page.locator('.library-folders .active').textContent(), 'Recent', 'Wrap retains reverse navigation')
    for (let index = 0; index < 8; index++) await page.keyboard.press(index % 3 ? 'ArrowDown' : 'ArrowUp')
    await settle()
    assert.equal(await page.locator('.library-media').count(), 1, 'Rapid input keeps one cover rail')
    assert.equal(await page.evaluate(() => document.activeElement.matches('.library-folders .active')), true)
    await page.getByRole('button', { name: 'All projects', exact: true }).click()
    await settle()
    await selected().focus()
    for (let index = 0; index < 4; index++) await page.keyboard.press('ArrowLeft')
    for (let index = 0; index < 3; index++) await page.keyboard.press('ArrowRight')
    await settle()
    assert.equal(await selected().getAttribute('aria-label'), 'Select Gainers')
    assert.equal(await page.evaluate(() => document.activeElement.matches('.project-card.focused')), true, label + ': focus=' + await page.evaluate(() => document.activeElement.outerHTML.slice(0, 180)))

    if (compact) {
      await page.getByRole('button', { name: 'Select Kostly', exact: true }).focus()
      await settle()
      const bounds = await selected().boundingBox()
      const cdp = await context.newCDPSession(page)
      const x = bounds.x + bounds.width * .75, y = bounds.y + bounds.height / 2
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      for (let step = 1; step <= 5; step++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - step * 25, y }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await settle()
      assert.equal(await selected().getAttribute('aria-label'), 'Select MonkeyPOS Next', 'Real touch swipe selects next project')
      const old = await selected().getAttribute('aria-label')
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 140, y: 600 }] })
      for (let step = 1; step <= 5; step++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 140, y: 600 - step * 35 }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      assert.equal(await selected().getAttribute('aria-label'), old)
      assert.ok(await page.locator('.project-library').evaluate(el => el.scrollTop) > 0, 'Vertical touch still scrolls')
    }
    const remembered = await selected().getAttribute('aria-label')
    await page.getByRole('button', { name: 'Explore project', exact: true }).click()
    await page.waitForFunction(() => document.activeElement.matches('.page-heading h1'))
    assert.equal(await page.evaluate(() => document.documentElement.dataset.navigationDirection), 'forward')
    await settle()
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => document.querySelector('.project-library').checkVisibility())
    assert.equal(await page.evaluate(() => document.documentElement.dataset.navigationDirection), 'back')
    await settle()
    assert.equal(await selected().getAttribute('aria-label'), remembered)
    assert.equal(await page.evaluate(() => document.activeElement.matches('.project-card.focused, .project-spotlight button')), true, 'Back restores selected artwork or Explore trigger')
    await page.getByRole('button', { name: 'Motion on', exact: true }).click()
    await page.getByRole('button', { name: 'Featured', exact: true }).click()
    assert.equal(await selected().evaluate(el => getComputedStyle(el).transitionDuration), '0s')
    await page.reload()
    assert.equal(await page.locator('.library-folders .active').textContent(), 'Featured')
    assert.equal(await page.locator('.media-center').evaluate(el => el.classList.contains('motion-off')), true)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.getByRole('button', { name: 'Motion off', exact: true }).click()
    await page.getByRole('button', { name: 'All projects', exact: true }).click()
    assert.equal(await selected().evaluate(el => getComputedStyle(el).transitionDuration), '0.35s, 0.35s', 'Explicit Motion on overrides system default for navigation')
    await settle()
    await selected().focus()
    await page.keyboard.press('ArrowLeft')
    assert.ok(await selected().evaluate(el => el.getAnimations().some(animation => animation.transitionProperty === 'transform')), 'Compact and desktop retain transforms under explicit Motion on')
    await settle()
    assert.equal(await selected().evaluate(el => getComputedStyle(el.querySelector('.project-cover'), '::after').animationName), 'none', 'Reduced motion suppresses decorative sweep')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    assert.deepEqual(errors, [])
    await context.close()
  }
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  await page.goto(origin + '/#projects')
  assert.equal(await page.locator('.media-center').evaluate(el => el.classList.contains('motion-off')), true)
  assert.equal(await page.locator('.project-card.focused').evaluate(el => getComputedStyle(el).transitionDuration), '0s')
  await page.close()
  console.log('Desktop/compact depth, persistent cover rail, rapid input, real touch, vertical scrolling, details/Back, focus, memory and Motion checks passed.')
} finally { await browser.close() }
