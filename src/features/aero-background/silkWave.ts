import { drawLightTrail, type LightAnchor } from './lightTrail'
import { drawLonghorn } from './longhorn/render'
import { createRenderQuality, resetRenderQuality, sampleRenderQuality, schedulePaint, type PaintClock } from './model/renderQuality'

export function startSilkWave(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) return
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const forced = matchMedia('(forced-colors: active)')
  const contrast = matchMedia('(prefers-contrast: more)')
  let library = false, motion = false, frame = 0, time = 8
  let width = 0, height = 0, scale = 1, blurScale = 1, failed = false, sizedPixels = 0
  let quality = createRenderQuality(), warmed = false
  let clock: PaintClock | undefined
  let anchor: LightAnchor = { x: .6, y: .54, width: .2 }
  let target = anchor
  const running = () => motion && !reduced.matches && !forced.matches && !document.hidden && !failed

  function paint() {
    if (failed || !context || !width || !height) return
    try {
      const start = performance.now()
      context.setTransform(scale, 0, 0, scale, 0, 0)
      context.clearRect(0, 0, width, height)
      if (library) drawLightTrail(context, width, height, anchor, time, contrast.matches ? .25 : 1, blurScale)
      else drawLonghorn(context, width, height, time)
      const commandMs = performance.now() - start
      canvas.dataset.ready = 'true'
      return commandMs
    } catch { failed = true; delete canvas.dataset.ready }
  }
  function tick(now: number) {
    frame = 0
    if (!running()) { canvas.dataset.paused = 'true'; return }
    const next = schedulePaint(clock, now)
    if (next) {
      clock = next.clock
      const elapsed = Math.min(next.elapsedMs / 1000, .1)
      time += elapsed
      const blend = 1 - Math.exp(-elapsed * 4)
      anchor = { x: anchor.x + (target.x - anchor.x) * blend, y: anchor.y + (target.y - anchor.y) * blend, width: anchor.width + (target.width - anchor.width) * blend }
      const resized = sizedPixels !== quality.pixels && resizeBacking()
      const commandMs = paint()
      quality = warmed && !resized && commandMs !== undefined
        ? sampleRenderQuality(quality, next.elapsedMs, commandMs) : resetRenderQuality(quality)
      warmed = commandMs !== undefined
    }
    canvas.dataset.paused = String(!running())
    if (running()) frame = requestAnimationFrame(tick)
  }
  function sync() {
    cancelAnimationFrame(frame)
    frame = 0
    clock = undefined
    quality = resetRenderQuality(quality)
    warmed = false
    if (!running()) anchor = target
    canvas.dataset.paused = String(!running())
    resizeBacking()
    paint()
    if (running()) frame = requestAnimationFrame(tick)
  }
  function resizeBacking() {
    sizedPixels = quality.pixels
    scale = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(quality.pixels / Math.max(1, width * height)))
    const originalScale = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(1_200_000 / Math.max(1, width * height)))
    // Blur radii ignore the canvas transform, so preserve their original displayed size.
    blurScale = scale / originalScale
    const nextWidth = Math.max(1, Math.floor(width * scale)), nextHeight = Math.max(1, Math.floor(height * scale))
    const changed = canvas.width !== nextWidth || canvas.height !== nextHeight
    if (canvas.width !== nextWidth) canvas.width = nextWidth
    if (canvas.height !== nextHeight) canvas.height = nextHeight
    return changed
  }
  function resize() {
    const previousWidth = width, previousHeight = height
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (resizeBacking() || width !== previousWidth || height !== previousHeight) sync()
  }
  const observer = new ResizeObserver(resize)
  function lost(event: Event) {
    event.preventDefault()
    failed = true
    cancelAnimationFrame(frame)
    frame = 0
    clock = undefined
    quality = resetRenderQuality(quality)
    warmed = false
    canvas.dataset.paused = 'true'
    delete canvas.dataset.ready
  }
  function restored() { failed = false; sync() }
  observer.observe(canvas)
  canvas.addEventListener('contextlost', lost)
  canvas.addEventListener('contextrestored', restored)
  document.addEventListener('visibilitychange', sync)
  for (const media of [reduced, forced, contrast]) media.addEventListener('change', sync)
  resize()
  return {
    update(nextLibrary: boolean, nextMotion: boolean, nextAnchor?: LightAnchor) {
      library = nextLibrary
      motion = nextMotion
      const candidate = nextAnchor ?? { x: .6, y: .54, width: .2 }
      if (Object.values(candidate).every(Number.isFinite)) target = { x: Math.max(0, Math.min(1, candidate.x)), y: Math.max(-.3, Math.min(1.3, candidate.y)), width: Math.max(.1, Math.min(.65, candidate.width)) }
      sync()
    },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('contextlost', lost)
      canvas.removeEventListener('contextrestored', restored)
      document.removeEventListener('visibilitychange', sync)
      for (const media of [reduced, forced, contrast]) media.removeEventListener('change', sync)
      delete canvas.dataset.ready
    },
  }
}
