export type RenderQuality = Readonly<{ pixels: number; evidenceMs: number }>
export type PaintClock = Readonly<{ scheduledAt: number; paintedAt: number }>

export function createRenderQuality(): RenderQuality {
  return { pixels: 1_200_000, evidenceMs: 0 }
}

export function resetRenderQuality(state: RenderQuality): RenderQuality {
  return { pixels: state.pixels, evidenceMs: 0 }
}

export function sampleRenderQuality(state: RenderQuality, elapsedMs: number, commandMs: number): RenderQuality {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0 || !Number.isFinite(commandMs) || commandMs < 0 || (elapsedMs > 100 && commandMs <= 8)) return resetRenderQuality(state)
  const sampleMs = Math.min(elapsedMs, 100)
  const evidenceMs = commandMs > 8 ? Math.max(0, state.evidenceMs) + sampleMs
    : commandMs < 4 ? Math.min(0, state.evidenceMs) - sampleMs : 0
  if (evidenceMs >= 2_000) return { pixels: Math.max(300_000, Math.floor(state.pixels * .8)), evidenceMs: 0 }
  if (evidenceMs <= -8_000) return { pixels: Math.min(1_200_000, Math.ceil(state.pixels * 1.1)), evidenceMs: 0 }
  return { pixels: state.pixels, evidenceMs }
}

export function schedulePaint(clock: PaintClock | undefined, now: number) {
  if (!clock) return { clock: { scheduledAt: now, paintedAt: now }, elapsedMs: 0 }
  const interval = 1000 / 60
  const timestampToleranceMs = 1
  const slots = Math.floor((now - clock.scheduledAt + timestampToleranceMs) / interval)
  if (slots < 1) return
  return { clock: { scheduledAt: clock.scheduledAt + slots * interval, paintedAt: now }, elapsedMs: now - clock.paintedAt }
}
