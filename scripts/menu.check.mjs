import assert from 'node:assert/strict'
import { launchBrowser } from './playwright.mjs'

const browser = await launchBrowser()
const origin = process.argv[2] || 'http://127.0.0.1:4191'
const errors = []
try {
  const context = await browser.newContext({ reducedMotion: 'no-preference' })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(origin)
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('portfolio-crt-view', 'fullscreen'); localStorage.setItem('portfolio-motion', 'off'); localStorage.setItem('portfolio-category', '1'); localStorage.setItem('portfolio-menu-item', '0') })
  await page.reload()
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [[1440, 900], [1280, 720], [390, 844], [320, 568], [900, 540]]) {
    await page.setViewportSize({ width, height })
    await page.mouse.move(0, 0)
    await page.getByRole('button', { name: 'Projects section', exact: true }).click()
    await page.getByRole('button', { name: 'All projects', exact: true }).focus()
    const metrics = await page.evaluate(() => {
      const label = document.querySelector('.rail-option.selected .rail-label-text').getBoundingClientRect()
      const category = name => [...document.querySelectorAll('.category')].find(el => el.textContent === name).getBoundingClientRect()
      const icon = document.querySelector('.tv-rail:not([inert]) .rail-option:not(.selected) .compact-art .tile-icon').getBoundingClientRect()
      const contact = category('Contact')
      return { gap: category('Skills').top - label.bottom, icon: [icon.width, icon.height], contactBottom: contact.bottom, overflow: document.documentElement.scrollWidth > innerWidth }
    })
    if (width > 600 && height > 550) assert.ok(metrics.gap >= 32 && metrics.gap <= 36, 'Desktop row has 16px more breathing room')
    if (width === 390) assert.ok(metrics.gap >= 24 && metrics.gap <= 26, 'Phone spacing remains unchanged')
    assert.deepEqual(metrics.icon.map(Math.round), width > 900 && height > 550 ? [55, 51] : [48, 44])
    assert.equal(metrics.overflow, false)
    assert.ok(metrics.contactBottom <= height, 'Contact remains reachable without clipping')
    console.log(JSON.stringify({ viewport: [width, height], ...metrics }))
    for (const name of ['Featured', 'Web projects']) {
      const item = page.getByRole('button', { name, exact: true })
      const labelMetrics = await item.evaluate(el => {
        const icon = el.querySelector('.compact-art .tile-icon').getBoundingClientRect()
        const label = el.querySelector('.rail-label').getBoundingClientRect()
        const text = el.querySelector('.rail-label-text')
        return {
          centered: Math.abs(icon.x + icon.width / 2 - label.x - label.width / 2) < 1,
          truncated: text.scrollWidth > text.clientWidth + 1,
        }
      })
      assert.equal(labelMetrics.centered, true, 'Larger icons stay centered over labels')
      if (width >= 390) assert.equal(labelMetrics.truncated, false, name + ' label is not truncated at ' + width)
    }
    for (const section of ['About', 'Skills', 'Contact']) {
      await page.getByRole('button', { name: section + ' section', exact: true }).click()
      const bounds = await page.locator('.category.active').boundingBox()
      assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= height, section + ' selection stays visible')
    }
    await page.getByRole('button', { name: 'Projects section', exact: true }).click()
    await page.getByRole('button', { name: 'All projects', exact: true }).click()
    await page.getByRole('region', { name: 'Project library' }).waitFor()
    await page.getByRole('button', { name: 'Motion off', exact: true }).click()
    await page.getByRole('button', { name: 'Back to Start' }).click()
    await page.locator('.menu-screen').waitFor({ state: 'visible' })
    const compact = width <= 600 || height <= 550
    const transition = await page.locator('.tv-rail:not([inert]) .rail-option').first().evaluate(el => getComputedStyle(el).transitionProperty)
    assert.equal(transition.includes('width'), !compact, 'Only desktop interpolates tile width')
    await page.evaluate(() => {
      window.departureAudit = { count: 0, observer: new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) if (node instanceof Element && (node.matches('.rail-leave') || node.querySelector('.rail-leave'))) window.departureAudit.count++
      }) }
      window.departureAudit.observer.observe(document.querySelector('.menu-screen'), { childList: true, subtree: true })
    })
    for (const section of ['About', 'Projects', 'Skills', 'Projects']) await page.getByRole('button', { name: section + ' section', exact: true }).click()
    const departures = await page.evaluate(() => { window.departureAudit.observer.disconnect(); return window.departureAudit.count })
    assert.equal(departures > 0, !compact, 'Compact navigation never mounts duplicate exiting rails')
    await page.getByRole('button', { name: 'All projects', exact: true }).click()
    await page.getByRole('region', { name: 'Project library' }).waitFor()
    await page.getByRole('button', { name: 'Motion on', exact: true }).click()
    await page.getByRole('button', { name: 'Back to Start' }).click()
    await page.locator('.menu-screen').waitFor({ state: 'visible' })
  }
  assert.equal(await page.locator('.home-hud').count(), 0, 'Home screen omits floating top-right profile/preference block')
  await page.getByRole('button', { name: 'About section', exact: true }).click()
  assert.deepEqual(await page.locator('.tv-rail:not([inert]) .rail-option').evaluateAll(items => items.map(item => item.getAttribute('aria-label'))), ['About', 'Approach'])
  await page.getByRole('button', { name: 'Contact section', exact: true }).click()
  assert.equal(await page.locator('.tv-rail:not([inert]) .rail-option').count(), 1)
  assert.equal(await page.getByRole('button', { name: 'GitHub', exact: true }).count(), 1)
  for (const [route, heading] of [
    ['about', 'About'], ['approach', 'Approach'], ['web', 'Web'], ['mobile', 'Mobile'], ['backend', 'Backend'], ['github', 'GitHub'],
    ['experience', 'Page not found'], ['interests', 'Page not found'], ['email', 'Page not found'],
  ]) {
    await page.goto(origin + '/#info/' + route)
    await page.getByRole('heading', { name: heading, exact: true }).waitFor()
    assert.doesNotMatch(await page.locator('body').innerText(), /universit|college|student|internship|organizers led|personal collection/i)
    assert.equal(await page.locator('a[href^="mailto:"], a[href*="linkedin.com"]').count(), 0)
  }
  await page.goto(origin + '/#projects/iofestival')
  await page.getByRole('heading', { name: 'I/O Festival 2026', exact: true }).waitFor()
  assert.doesNotMatch(await page.locator('body').innerText(), /organizers led|festival team registrations|I managed|leadership/i)
  assert.equal(await page.locator('.project-gallery img').count(), 0, 'University-identifying I/O Festival captures stay omitted')
  assert.equal(await page.getByRole('link', { name: '1xterminal on GitHub' }).getAttribute('href'), 'https://github.com/1xterminal')
  await context.close()
  const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const phone = await touch.newPage()
  phone.on('pageerror', error => errors.push(error.message))
  await phone.goto(origin)
  await phone.getByRole('button', { name: 'Contact section', exact: true }).click()
  assert.ok((await phone.getByRole('button', { name: 'GitHub', exact: true }).boundingBox()).height >= 44, 'Contact tile gets 44px touch target')
  await touch.close()
  assert.deepEqual(errors, [])
  console.log('Menu layout, contact states, responsive motion, handle-only content, and retired routes passed.')
} finally { await browser.close() }
