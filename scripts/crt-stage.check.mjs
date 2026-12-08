import assert from 'node:assert/strict'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchBrowser, withPreviewServer } from './playwright.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const directOrigin = process.argv[2]

async function runCheck(origin) {
  const browser = await launchBrowser()
  const errors = []
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' })
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error' && message.text().includes('THREE.WebGLProgram')) errors.push(message.text()) })
    await page.addInitScript(() => {
      window.crtFrames = 0
      const clear = WebGL2RenderingContext.prototype.clear
      WebGL2RenderingContext.prototype.clear = function (mask) {
        if (this.canvas.parentElement?.matches('.crt-webgl-layer')) window.crtFrames++
        return clear.call(this, mask)
      }
    })

    let releaseModel
    const holdModel = new Promise(resolve => { releaseModel = resolve })
    let heldOnce = false
    await page.route('**/models/trinitron-crt.glb', async route => {
      if (!heldOnce) {
        heldOnce = true
        await holdModel
      }
      await route.continue()
    })

    await page.goto(origin)
    await page.locator('.crt-loading-veil').waitFor({ state: 'visible', timeout: 5000 })
    assert.equal(await page.locator('.crt-flat-host').isHidden(), true, 'Flat web UI stays hidden while 3D GLB loads')
    assert.equal(await page.locator('.crt-view-hint').count(), 0, 'Fullscreen HUD hint does not flash before 3D desk is ready')
    releaseModel()
    await page.evaluate(() => document.fonts.ready)

    // Wait for the 3D Sony Multiscan FD Trinitron GLB to finish loading & snapping CSS3D
    await page.locator('.crt-stage[data-crt-mode="crt"][data-crt-ready="true"]').waitFor({ timeout: 10000 })
    assert.equal(await page.locator('.crt-loading-veil').count(), 0, 'Loading veil clears once 3D GLB renders')
    await page.waitForTimeout(450)

    const screenBounds = () => page.locator('.crt-screen-surface--3d').boundingBox()
    const idleStart = await page.evaluate(() => window.crtFrames)
    const settledScreen = await screenBounds()
    await page.waitForFunction(start => window.crtFrames >= start + 2, idleStart)
    assert.deepEqual(await screenBounds(), settledScreen, 'Idle effects animate without shifting CSS3D screen')
    const hiddenStart = await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
      return window.crtFrames
    })
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(() => window.crtFrames), hiddenStart, 'Hidden CRT renders zero frames')
    await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')) })
    await page.waitForFunction(start => window.crtFrames > start, hiddenStart)

    // Verify the live React Media Center UI is mounted inside the 3D CRT screen with default-on CRT filter and clean F11 shortcut hint
    assert.equal(await page.locator('.crt-screen-surface .media-center').count(), 1, 'Live portfolio renders inside the 3D CRT screen')
    assert.equal(await page.locator('.crt-screen-surface .crt-filter-layer').count(), 1, 'Trinitron CRT filter is on by default')
    assert.equal(await page.locator('.crt-hud').count(), 0, 'No floating CRT filter or fullscreen pill buttons remain')
    assert.equal(await page.getByRole('button', { name: 'F11 Fullscreen', exact: true }).isVisible(), true, 'F11 Fullscreen hint is clearly visible on Desk')

    // Capture verification render of the live website running inside the 3D Sony Trinitron CRT
    if (!directOrigin) {
      await page.screenshot({ path: join(root, 'assets-3d/renders/live_crt_desk.png') })
    }

    const player = page.getByRole('group', { name: 'Windows Media Player mini bar' })
    assert.equal(await player.getByText('Coming soon', { exact: true }).isVisible(), true, 'WMP placeholder shows Coming soon')
    assert.equal(await player.getByRole('button', { name: 'Music coming soon', exact: true }).isDisabled(), true, 'WMP play button stays disabled until tracks are added')

    // Verify live interaction INSIDE the 3D CRT (keyboard + click navigation works natively)
    await page.getByRole('button', { name: 'About section', exact: true }).click()
    assert.equal(await page.locator('.category.active').textContent(), 'About')
    await page.getByRole('button', { name: 'Projects section', exact: true }).click()
    await page.getByRole('button', { name: 'All projects', exact: true }).click()
    await page.getByRole('region', { name: 'Project library' }).waitFor({ timeout: 4000 })
    await page.getByRole('button', { name: 'Web projects', exact: true }).click()
    await page.waitForTimeout(450)
    const crtLibraryLayout = await page.evaluate(() => {
      const heading = document.querySelector('.library-toolbar h1')?.getBoundingClientRect()
      const cover = document.querySelector('.project-card.focused')?.getBoundingClientRect()
      const explore = document.querySelector('.project-spotlight button')?.getBoundingClientRect()
      const footer = document.querySelector('.library-footer')?.getBoundingClientRect()
      const folders = [...document.querySelectorAll('.library-folders button')].map(el => el.getBoundingClientRect())
      const foldersOverlap = folders.some((r, i) => folders.slice(i + 1).some(o => r.left < o.right - 1 && r.right > o.left + 1 && r.top < o.bottom - 1 && r.bottom > o.top + 1))
      return {
        headingClearsFolders: Boolean(heading && folders.every(r => heading.bottom <= r.top)),
        foldersClearCover: Boolean(cover && folders.every(r => r.right <= cover.left)),
        foldersOverlap,
        exploreClearsFooter: Boolean(explore && footer && explore.bottom <= footer.top),
      }
    })
    assert.equal(crtLibraryLayout.headingClearsFolders, true, 'CRT projects heading clears all collection rows')
    assert.equal(crtLibraryLayout.foldersClearCover, true, 'CRT collection labels stay clear of focused project cover')
    assert.equal(crtLibraryLayout.foldersOverlap, false, 'CRT collection rows never overlap each other')
    assert.equal(crtLibraryLayout.exploreClearsFooter, true, 'CRT spotlight Explore action stays above footer')
    if (!directOrigin) {
      await page.waitForTimeout(400)
      await page.screenshot({ path: join(root, 'assets-3d/renders/live_crt_projects.png') })
    }

    // Verify compact / split-screen desktop windows (e.g. 760x540) KEEP the 3D CRT mounted and intact
    await page.setViewportSize({ width: 760, height: 540 })
    await page.waitForTimeout(350)
    assert.equal(await page.locator('.crt-stage[data-crt-ready="true"]').count(), 1, 'Compact desktop window (760x540) keeps 3D CRT mounted')
    assert.equal(await page.evaluate(() => document.documentElement.dataset.crtDesk), 'true', 'Compact desktop window keeps crtDesk active')
    assert.equal(await page.locator('.project-library').evaluate(el => getComputedStyle(el).display !== 'flex'), true, 'Compact outer window never flips 800x600 CRT interior to mobile flex layout')
    const compactLibraryLayout = await page.evaluate(() => {
      const heading = document.querySelector('.library-toolbar h1')?.getBoundingClientRect()
      const cover = document.querySelector('.project-card.focused')?.getBoundingClientRect()
      const folders = [...document.querySelectorAll('.library-folders button')].map(el => el.getBoundingClientRect())
      return {
        headingClearsFolders: Boolean(heading && folders.every(r => heading.bottom <= r.top)),
        foldersClearCover: Boolean(cover && folders.every(r => r.right <= cover.left)),
      }
    })
    assert.equal(compactLibraryLayout.headingClearsFolders, true, 'Compact window CRT heading still clears all collection rows')
    assert.equal(compactLibraryLayout.foldersClearCover, true, 'Compact window CRT collection rows stay clear of cover')
    if (!directOrigin) {
      await page.screenshot({ path: join(root, 'assets-3d/renders/live_crt_compact.png') })
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.waitForTimeout(250)

    // Verify opening a project detail on Desktop CRT automatically zooms seamlessly into Fullscreen reading, and Escape returns to 3D CRT
    await page.getByRole('button', { name: 'Explore project', exact: true }).click()
    await page.locator('.crt-flat-host[data-pocket-reading="true"] .media-page').waitFor({ timeout: 5000 })
    assert.equal(await page.locator('.crt-stage').count(), 0, 'Desktop detail page auto-zooms to full-screen reading')
    await page.keyboard.press('Escape')
    await page.locator('.crt-stage[data-crt-mode="crt"][data-crt-ready="true"]').waitFor({ timeout: 10000 })
    await page.waitForTimeout(300)

    // Verify F11 enters fullscreen smoothly, Esc Exit fullscreen hint appears, and Escape backs out Projects -> Start -> 3D CRT desk
    await page.keyboard.press('F11')
    await page.locator('.crt-stage').waitFor({ state: 'detached', timeout: 3000 })
    assert.equal(await page.locator('.crt-filter-layer--fullscreen').count(), 1, 'Fullscreen keeps Trinitron CRT filter active')
    assert.equal(await page.getByRole('button', { name: 'Esc Exit fullscreen', exact: true }).isVisible(), true, 'Esc Exit fullscreen hint is visible in Fullscreen')

    // First Escape returns from Project library to Start while staying in Fullscreen
    await page.keyboard.press('Escape')
    await page.locator('.menu-screen').waitFor({ state: 'visible', timeout: 3000 })
    assert.equal(await page.locator('.crt-stage').count(), 0, 'Escape inside Projects navigates back to Start first')

    // Second Escape on Start exits Fullscreen smoothly back to 3D CRT Desk
    await page.keyboard.press('Escape')
    await page.locator('.crt-stage[data-crt-ready="true"]').waitFor({ timeout: 10000 })

    // Verify F11 toggles Fullscreen -> 3D CRT Desk directly as well
    await page.keyboard.press('F11')
    await page.locator('.crt-stage').waitFor({ state: 'detached', timeout: 3000 })
    await page.keyboard.press('F11')
    await page.locator('.crt-stage[data-crt-ready="true"]').waitFor({ timeout: 10000 })

    for (const [width, height] of [[390, 844], [844, 390]]) {
      const phoneContext = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: 'no-preference' })
      const phone = await phoneContext.newPage()
      await phone.addInitScript(() => {
        localStorage.setItem('portfolio-project', 'kostly')
        localStorage.setItem('portfolio-project-sort', 'collection')
      })
      phone.on('pageerror', error => errors.push(error.message))
      phone.on('console', message => { if (message.type() === 'error' && message.text().includes('THREE.WebGLProgram')) errors.push(message.text()) })
      const loadedModel = phone.waitForResponse(response => response.url().endsWith('/models/pocket-pmc05.glb'))
      const ready = phone.locator('.crt-stage[data-crt-mode="pocket"][data-crt-ready="true"]')
      const surface = ready.locator('.crt-screen-surface--pocket')
      const reading = phone.locator('.crt-flat-host[data-pocket-reading="true"] .media-page')
      const category = phone.locator('.category.active')
      const capture = async screen => {
        if (width !== 390) return
        await phone.waitForTimeout(500)
        await phone.screenshot({ path: join(root, 'assets-3d/renders/live_mobile_' + screen + '.png') })
      }
      await phone.goto(origin)
      assert.ok((await loadedModel).ok(), 'Phone loads the Blender model')
      await surface.locator('main.media-center').waitFor()
      assert.equal(await ready.locator('.crt-webgl-layer canvas').count(), 1, 'One WebGL canvas for the Pocket')
      assert.equal(await phone.locator('.menu-hint').isVisible(), false, 'Pocket Start hides all helper text')
      assert.equal(await phone.getByRole('button', { name: 'Back', exact: true }).isDisabled(), true)
      await capture('start')

      // Deliberately use viewport coordinates on the visible iPAQ centered oval rocker, not the accessible proxy.
      if (width === 390) {
        await phone.touchscreen.tap(154, 582)
        assert.equal(await category.textContent(), 'Skills', 'Raycast D-pad Down advances category')
        await phone.touchscreen.tap(154, 538)
        assert.equal(await category.textContent(), 'Projects', 'Raycast D-pad Up returns to Projects')
      }
      await phone.getByRole('button', { name: 'All projects', exact: true }).tap()
      await surface.getByRole('region', { name: 'Project library' }).waitFor()
      for (const helper of ['.library-touch', '.library-keyboard', '.spotlight-scope', '.spotlight-description']) {
        assert.equal(await phone.locator(helper).isVisible(), false, 'Pocket Projects hides ' + helper)
      }
      assert.equal(await phone.getByRole('button', { name: 'Back', exact: true }).isDisabled(), false)
      assert.equal(await phone.locator('.library-count').textContent(), '1 / 5', 'Kostly starts selected')
      if (width === 390) await phone.touchscreen.tap(188, 558)
      else await phone.getByRole('button', { name: 'Next project', exact: true }).tap()
      assert.equal(await phone.locator('.library-count').textContent(), '2 / 5')
      await capture('projects')
      // Open Kostly for a detail frame containing both full-size copy and a screenshot.
      await phone.getByRole('button', { name: 'Previous project', exact: true }).tap()
      if (width === 390) await phone.touchscreen.tap(154, 558)
      else await phone.getByRole('button', { name: /Explore project/ }).tap()
      await ready.locator('.media-page').waitFor({ timeout: 5000 })
      await reading.waitFor()
      assert.equal(await ready.count(), 0, '3D stage detaches in reading mode')
      assert.equal(await reading.evaluate(el => el.clientWidth === innerWidth && getComputedStyle(el).overflowY === 'auto' && el.scrollHeight > el.clientHeight), true, 'Details scroll at full phone width')
      await capture('detail')
      await reading.getByRole('button', { name: 'Back', exact: true }).tap()
      await surface.getByRole('region', { name: 'Project library' }).waitFor()
      const home = phone.getByRole('button', { name: 'Home', exact: true })
      await home.focus()
      await phone.keyboard.press('Enter')
      await surface.locator('.menu-screen').waitFor()
      await phoneContext.close()
    }

    const reduced = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
    await reduced.goto(origin + '/#projects/kostly')
    await reduced.locator('.crt-screen-surface--flat .media-page').waitFor()
    assert.equal(await reduced.locator('.crt-stage').count(), 0, 'Reduced motion stays flat')
    await reduced.close()
    await context.close()
    assert.deepEqual(errors, [])
    console.log('CRT stage, WMP placeholder, DOM navigation, filter, fullscreen, and mobile Pocket 3D and reading checks passed.')
  } finally {
    await browser.close()
  }
}

if (directOrigin) {
  await runCheck(directOrigin)
} else {
  await withPreviewServer(runCheck)
}
