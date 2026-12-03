export type LightAnchor = { x: number; y: number; width: number }

type StaticLayer = { canvas: HTMLCanvasElement; key: string }
type CrestBrush = { brush: CanvasGradient; key: string }

const staticLayers = new WeakMap<CanvasRenderingContext2D, StaticLayer>()
const crestBrushes = new WeakMap<CanvasRenderingContext2D, CrestBrush>()

function getStaticLayer(context: CanvasRenderingContext2D, width: number, height: number, x: number, y: number, spread: number, blurScale: number) {
  const pixelWidth = context.canvas.width || Math.max(1, Math.floor(width))
  const pixelHeight = context.canvas.height || Math.max(1, Math.floor(height))
  const key = `${pixelWidth}x${pixelHeight}:${Math.round(x)}:${Math.round(y)}:${Math.round(spread)}:${blurScale.toFixed(2)}`
  const existing = staticLayers.get(context)
  if (existing && existing.key === key) return existing.canvas

  const canvas = existing?.canvas ?? document.createElement('canvas')
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight
  const off = canvas.getContext('2d')
  if (!off) return null

  off.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0)
  off.clearRect(0, 0, width, height)
  off.lineCap = 'round'

  const cobalt = new Path2D()
  const bottom = Math.max(y + height * .19, height * .77)
  cobalt.moveTo(-30, bottom)
  cobalt.bezierCurveTo(width * .24, bottom - height * .16, width * .37, bottom + height * .06, width * .6, bottom + height * .02)
  cobalt.bezierCurveTo(width * .78, bottom - height * .01, width * .9, bottom + height * .09, width + 30, bottom + height * .1)
  const blue = off.createLinearGradient(0, 0, width, 0)
  blue.addColorStop(0, 'rgba(20,76,220,0)')
  blue.addColorStop(.3, 'rgba(34,108,248,.68)')
  blue.addColorStop(.65, 'rgba(78,162,255,.72)')
  blue.addColorStop(1, 'rgba(54,126,245,.18)')
  off.strokeStyle = blue
  off.filter = `blur(${12 * blurScale}px)`
  off.lineWidth = 18
  off.stroke(cobalt)
  off.filter = `blur(${3 * blurScale}px)`
  off.lineWidth = 3
  off.stroke(cobalt)
  off.filter = 'none'

  const glow = off.createRadialGradient(x, y, 0, x, y, Math.max(1, spread * .7))
  glow.addColorStop(0, 'rgba(130,204,255,.18)')
  glow.addColorStop(1, 'rgba(92,165,255,0)')
  off.fillStyle = glow
  off.fillRect(x - spread, y - spread, spread * 2, spread * 2)

  staticLayers.set(context, { canvas, key })
  return canvas
}

function getCrestBrush(context: CanvasRenderingContext2D, span: number) {
  const key = String(Math.round(span))
  const existing = crestBrushes.get(context)
  if (existing && existing.key === key) return existing.brush
  const energy = context.createLinearGradient(0, 0, span, 0)
  energy.addColorStop(0, 'rgba(92,168,245,0)')
  energy.addColorStop(.25, 'rgba(130,202,255,.34)')
  energy.addColorStop(.65, 'rgba(228,246,255,.92)')
  energy.addColorStop(.84, 'rgba(196,236,255,.96)')
  energy.addColorStop(1, 'rgba(110,185,255,0)')
  crestBrushes.set(context, { brush: energy, key })
  return energy
}

export function drawLightTrail(context: CanvasRenderingContext2D, width: number, height: number, anchor: LightAnchor, time: number, opacity: number, blurScale: number) {
  const x = anchor.x * width
  const y = anchor.y * height
  const spread = anchor.width * width
  const bend = Math.min(height * .16, spread * .28)
  const drift = Math.sin(time * .14) * Math.min(8, height * .01)
  const crest = new Path2D()
  crest.moveTo(-30, y - bend * .6)
  crest.bezierCurveTo(x * .2, y - bend, x * .55, y + bend, x - spread * .2, y + 22 + drift)
  crest.bezierCurveTo(x + spread * .2, y - 6 + drift, x + spread * .55, y - bend, x + spread * .28, y - bend * 1.2)

  const cached = getStaticLayer(context, width, height, x, y, spread, blurScale)
  const energy = getCrestBrush(context, Math.max(x + spread, width * .8))

  context.save()
  if (cached) {
    context.globalAlpha = opacity
    context.drawImage(cached, 0, 0, width, height)
  }
  context.lineCap = 'round'
  context.strokeStyle = energy
  context.globalAlpha = opacity * .16
  context.lineWidth = 14
  context.stroke(crest)
  context.globalAlpha = opacity * .36
  context.lineWidth = 5.5
  context.stroke(crest)
  context.globalAlpha = opacity
  context.lineWidth = 1.6
  context.stroke(crest)
  context.restore()
}
