import type { Value } from './scene.ts'

export function animationValue(value: Value, time: number): number {
  if (typeof value === 'number') return value
  const [duration, from, to, reverse] = value
  if (duration === 0) return to
  const cycle = time % (duration * (reverse ? 2 : 1))
  const progress = reverse && cycle >= duration ? 2 - cycle / duration : cycle / duration
  return from + (to - from) * progress
}

