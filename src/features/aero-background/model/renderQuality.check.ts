import assert from 'node:assert/strict'
import { createRenderQuality, resetRenderQuality, sampleRenderQuality, schedulePaint, type PaintClock, type RenderQuality } from './renderQuality.ts'

function sampleFor(state: RenderQuality, durationMs: number, commandMs: number, interval = 1000 / 60) {
  for (let elapsed = 0; elapsed < durationMs; elapsed += interval) {
    state = sampleRenderQuality(state, Math.min(interval, durationMs - elapsed), commandMs)
  }
  return state
}

const initial = createRenderQuality()
for (const hz of [30, 60, 75, 120, 144, 165]) {
  for (const jitter of [false, true]) {
    let clock: PaintClock | undefined
    let quality = initial
    let paints = 0, elapsedMs = 0, lastPaint = 0
    const seconds = 12
    for (let index = 0; index <= seconds * hz; index++) {
      const now = index * 1000 / hz + (jitter && index ? Math.sin(index * 2.3) : 0)
      const next = schedulePaint(clock, now)
      if (!next) continue
      assert.equal(schedulePaint(next.clock, now), undefined, 'At most one paint per callback')
      if (paints) {
        assert.equal(next.elapsedMs, now - lastPaint, 'Animation uses actual elapsed paint time')
      }
      paints++
      lastPaint = now
      elapsedMs += next.elapsedMs
      clock = next.clock
      quality = sampleRenderQuality(quality, next.elapsedMs, 3)
    }
    assert.ok(Math.abs(paints - (seconds * Math.min(hz, 60) + 1)) <= 1, `${hz} Hz retains 60 Hz pacing or paints each slower callback, jitter=${jitter}`)
    assert.ok(Math.abs(elapsedMs - lastPaint) < .00001, 'Scheduling remainder never changes animation speed')
    assert.equal(quality.pixels, 1_200_000, 'Slow refresh alone cannot lower quality')
  }
}

let clock = schedulePaint(undefined, 0)!.clock
assert.equal(schedulePaint(clock, 10), undefined)
const late = schedulePaint(clock, 25)!
assert.equal(late.elapsedMs, 25)
assert.equal(schedulePaint(late.clock, 30), undefined)
const following = schedulePaint(late.clock, 34)!
assert.equal(following.elapsedMs, 9, 'Paint elapsed is not scheduled-slot elapsed')
clock = schedulePaint(following.clock, 1034)!.clock
assert.equal(schedulePaint(clock, 1034), undefined, 'Missed slots never produce catch-up paints')
assert.equal(schedulePaint(clock, 1040), undefined, 'Long stalls retain remainder without a burst')

for (const hz of [30, 60, 75, 120, 144, 165]) {
  const before = sampleFor(initial, 1900, 9, 1000 / hz)
  assert.equal(before.pixels, initial.pixels, 'No downgrade before sustained evidence')
  const loaded = sampleFor(before, 200, 9, 1000 / hz)
  assert.ok(loaded.pixels >= initial.pixels * .75 && loaded.pixels < initial.pixels, 'Sustained expensive draws lower pixel budget modestly')
}
const loaded = resetRenderQuality(sampleFor(initial, 2100, 9))
let noisy = initial
for (let index = 0; index < 2000; index++) {
  noisy = sampleRenderQuality(noisy, 1000 / 60, index % 61 === 0 ? 80 : index % 2 ? 6 : 3)
}
assert.equal(noisy.pixels, initial.pixels, 'Isolated spikes and neutral noise do not lower quality')
noisy = loaded
for (let index = 0; index < 100; index++) {
  noisy = sampleFor(noisy, 1900, 9)
  noisy = sampleFor(noisy, 100, 6)
  noisy = sampleFor(noisy, 7900, 3)
  noisy = sampleFor(noisy, 100, 6)
}
assert.equal(noisy.pixels, loaded.pixels, 'Neutral periods break evidence instead of causing flapping')
for (const commandMs of [4, 8]) {
  assert.equal(sampleFor(loaded, 60_000, commandMs).pixels, loaded.pixels, 'Threshold equality is neutral')
}

const almostRecovered = sampleFor(loaded, 7900, 3)
assert.equal(almostRecovered.pixels, loaded.pixels, 'Recovery waits for stable cheap draws')
const recovered = sampleFor(almostRecovered, 200, 3)
assert.ok(recovered.pixels > loaded.pixels && recovered.pixels <= loaded.pixels * 1.11, 'Recovery raises budget slowly')
assert.ok(recovered.pixels < initial.pixels, 'One recovery cannot undo a downgrade')

const floor = sampleFor(initial, 120_000, 20)
assert.equal(floor.pixels, 300_000, 'Pixel budget stops at floor')
assert.equal(sampleFor(floor, 240_000, 2).pixels, 1_200_000, 'Recovery stops at ceiling')

for (const commandMs of [3, 9]) {
  const observed = sampleFor(loaded, commandMs === 3 ? 7900 : 1900, commandMs)
  const reset = resetRenderQuality(observed)
  assert.equal(reset.pixels, loaded.pixels, 'Lifecycle discontinuity retains quality')
  assert.equal(sampleFor(reset, 200, commandMs).pixels, loaded.pixels, 'Lifecycle discontinuity discards old evidence')
}
assert.equal(sampleFor(sampleRenderQuality(almostRecovered, 1000, 3), 200, 3).pixels, loaded.pixels, 'Long callback gaps never count toward healthy recovery')
let severelyLoaded = initial
for (let index = 0; index < 21; index++) severelyLoaded = sampleRenderQuality(severelyLoaded, 140, 120)
assert.ok(severelyLoaded.pixels < initial.pixels, 'Draws exceeding 100 ms still lower quality')
assert.equal(sampleRenderQuality(initial, 60_000, 120).pixels, initial.pixels, 'One long stall cannot trigger a downgrade')
for (const [elapsed, command] of [[0, 9], [-1, 9], [NaN, 9], [Infinity, 9], [16, NaN], [16, Infinity], [16, -1]]) {
  assert.deepEqual(sampleRenderQuality(sampleFor(loaded, 1900, 9), elapsed, command), resetRenderQuality(loaded), 'Invalid or zero-time samples discard evidence')
}

console.log('Render quality, refresh pacing, discontinuity, and animation elapsed checks passed.')
