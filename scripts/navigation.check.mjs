import assert from 'node:assert/strict'
import { navigateScreen, readScreen, subscribeToScreen } from '../src/app/useScreenNavigation.ts'
import { readMotionPreference } from '../src/app/useMotionPreference.ts'

const events = new EventTarget()
const location = new URL('https://portfolio.test/')
let reducedMotion = false
const pending = []
const seen = []
let preference = null
const browser = {
  location,
  localStorage: { getItem: () => preference },
  matchMedia: () => ({ matches: reducedMotion }),
  addEventListener: events.addEventListener.bind(events),
  removeEventListener: events.removeEventListener.bind(events),
}
const startViewTransition = callback => {
  pending.push(callback)
  return { ready: Promise.resolve() }
}
globalThis.window = browser
globalThis.document = { startViewTransition, documentElement: { dataset: {} } }
const changed = () => events.dispatchEvent(new Event('hashchange'))
const unsubscribe = subscribeToScreen(screen => seen.push(screen), true)

assert.equal(readScreen(), 'menu')
navigateScreen('projects')
assert.equal(location.hash, '#projects')
assert.equal(readScreen(), 'projects', 'Reload reads screen from URL')
changed()
assert.equal(seen.length, 0, 'Screen waits until browser captures old view')
pending.shift()()
assert.deepEqual(seen, ['projects'])
changed()
assert.equal(pending.length, 0, 'Unchanged screen does not animate again')

reducedMotion = true
assert.equal(readMotionPreference(), false, 'System reduced motion defaults to Motion off')
preference = 'on'
assert.equal(readMotionPreference(), true, 'Explicit Motion on overrides system preference')
navigateScreen('menu')
changed()
assert.equal(pending.length, 1, 'Explicit Motion on still animates with system reduced motion')
pending.shift()()
assert.equal(seen.at(-1), 'menu')
reducedMotion = false
preference = 'off'
assert.equal(readMotionPreference(), false, 'Explicit Motion off survives reload')
preference = 'invalid'
assert.equal(readMotionPreference(), true, 'Invalid stored preference uses system default')
browser.localStorage.getItem = () => { throw new Error('Storage unavailable') }
assert.equal(readMotionPreference(), true, 'Blocked storage still uses system default')
document.startViewTransition = undefined
navigateScreen('projects')
changed()
assert.equal(seen.at(-1), 'projects', 'Unsupported browsers still navigate')
unsubscribe()

document.startViewTransition = startViewTransition
const stopRapid = subscribeToScreen(screen => seen.push(screen), true)
let skipped = 0
document.activeViewTransition = { skipTransition: () => { skipped++ } }
navigateScreen('menu')
changed()
navigateScreen('projects')
changed()
assert.equal(skipped, 2, 'Rapid navigation skips snapshots already in progress')
pending.shift()()
pending.shift()()
assert.deepEqual(seen.slice(-2), ['projects', 'projects'], 'Delayed callbacks render the latest URL, never a stale screen')
stopRapid()
document.activeViewTransition = undefined

document.startViewTransition = startViewTransition
const stop = subscribeToScreen(screen => seen.push(screen), false)
navigateScreen('menu')
changed()
assert.equal(pending.length, 0, 'Motion off skips transition')
assert.equal(seen.at(-1), 'menu')
stop()
const count = seen.length
navigateScreen('projects')
changed()
assert.equal(seen.length, count, 'Unmount removes listener')
location.hash = '#unknown'
assert.equal(readScreen(), 'menu', 'Unknown routes fall back to menu')
const detailStop = subscribeToScreen(screen => seen.push(screen), false)
navigateScreen('projects')
changed()
navigateScreen('projects/kostly')
changed()
assert.equal(readScreen(), 'projects/kostly', 'Project details survive reload')
assert.equal(document.documentElement.dataset.navigationDirection, 'forward')
navigateScreen('projects')
changed()
assert.equal(document.documentElement.dataset.navigationDirection, 'back', 'Details return toward library')
navigateScreen('menu')
changed()
navigateScreen('info/about')
changed()
assert.equal(readScreen(), 'info/about', 'Profile pages have a persistent URL')
navigateScreen('menu')
changed()
assert.equal(document.documentElement.dataset.navigationDirection, 'back')
location.hash = '#projects/../../invalid'
assert.equal(readScreen(), 'menu', 'Malformed paths fall back to Start')
detailStop()
console.log('Screen navigation check passed.')

