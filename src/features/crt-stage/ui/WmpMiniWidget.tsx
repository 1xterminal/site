import { useEffect, useRef } from 'react'

type Props = {
  desk: boolean
}

const BAR_COUNT = 10
const IDLE_BARS = [0.22, 0.36, 0.28, 0.48, 0.32, 0.56, 0.38, 0.44, 0.26, 0.18] as const

function renderIdleBars(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.clearRect(0, 0, width, height)
  const barW = 3
  const gap = 2
  const startX = 3
  const baseY = height - 3
  const maxH = height - 6

  for (let i = 0; i < BAR_COUNT; i += 1) {
    const h = Math.max(2, Math.round((IDLE_BARS[i] ?? 0.12) * maxH))
    const x = startX + i * (barW + gap)
    ctx.fillStyle = 'rgba(130, 178, 224, 0.45)'
    ctx.fillRect(x, baseY - h, barW, h)
  }
}

/**
 * Compact 2000s Windows Media Player 9 corner mini-bar placeholder,
 * ready to wire up Javier's own recorded tracks.
 */
export function WmpMiniWidget({ desk }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (canvas && ctx) renderIdleBars(ctx, canvas.width, canvas.height)
  }, [])

  return (
    <div
      className={'wmp-mini' + (desk ? ' wmp-mini--desk' : '')}
      role="group"
      aria-label="Windows Media Player mini bar"
    >
      <button
        type="button"
        className="wmp-orb-btn"
        disabled
        aria-label="Music coming soon"
        title="Recorded tracks coming soon"
      >
        <span className="wmp-icon wmp-icon--play" aria-hidden="true" />
      </button>

      <canvas className="wmp-viz" ref={canvasRef} width={54} height={22} aria-hidden="true" />

      <span className="wmp-track-label wmp-track-label--soon">Coming soon</span>
    </div>
  )
}
