import { animationValue } from './timing'
import { paths, transforms, gradients, layers } from './scene.ts'
import { colors } from './palette.ts'

type Matrix = readonly [number, number, number, number, number, number]

const staticMatrices: readonly (Matrix | null)[] = transforms.map(ops => {
  for (const op of ops) {
    if (op[0] !== 'r' && (typeof op[1] !== 'number' || typeof op[2] !== 'number')) return null
  }
  let a = 1, b = 0, c = 0, d = 1, e = 0, f = 0
  for (const op of ops) {
    if (op[0] === 'r') {
      const cos = Math.cos(op[1]), sin = Math.sin(op[1])
      const na = a * cos + c * sin, nb = b * cos + d * sin
      const nc = c * cos - a * sin, nd = d * cos - b * sin
      a = na; b = nb; c = nc; d = nd
    } else if (op[0] === 't') {
      const tx = op[1] as number, ty = op[2] as number
      e += a * tx + c * ty
      f += b * tx + d * ty
    } else {
      const sx = op[1] as number, sy = op[2] as number
      a *= sx; b *= sx; c *= sy; d *= sy
    }
  }
  return [a, b, c, d, e, f]
})

let compiledPaths: Path2D[] | undefined
const compiledBrushes = new WeakMap<CanvasRenderingContext2D, CanvasGradient[]>()

function getBrushes(context: CanvasRenderingContext2D) {
  let brushes = compiledBrushes.get(context)
  if (brushes) return brushes
  brushes = gradients.map(([line, stops]) => {
    const brush = context.createLinearGradient(...line)
    for (const [offset, color] of stops) brush.addColorStop(Math.max(0, Math.min(1, offset)), colors[color])
    return brush
  })
  compiledBrushes.set(context, brushes)
  return brushes
}

export function drawLonghorn(context: CanvasRenderingContext2D, width: number, height: number, time: number) {
  compiledPaths ??= paths.map(path => new Path2D(path))
  const brushes = getBrushes(context)
  context.save()
  context.scale(width / 800, height / 600)
  context.fillStyle = '#000'
  context.fillRect(0, 0, 800, 600)
  for (const [path, transform, opacity, gradient, stroke] of layers) {
    const alpha = animationValue(opacity, time)
    if (alpha <= .001) continue
    context.save()
    context.globalAlpha = alpha
    const matrix = staticMatrices[transform]
    if (matrix) context.transform(matrix[0], matrix[1], matrix[2], matrix[3], matrix[4], matrix[5])
    else {
      for (const operation of transforms[transform]) {
        if (operation[0] === 'r') context.rotate(operation[1])
        else {
          const x = animationValue(operation[1], time)
          const y = animationValue(operation[2], time)
          if (operation[0] === 't') context.translate(x, y)
          else context.scale(x, y)
        }
      }
    }
    const brush = brushes[gradient]
    if (stroke) {
      context.strokeStyle = brush
      context.lineWidth = stroke
      context.stroke(compiledPaths[path])
    } else {
      context.fillStyle = brush
      context.fill(compiledPaths[path])
    }
    context.restore()
  }
  context.restore()
}
