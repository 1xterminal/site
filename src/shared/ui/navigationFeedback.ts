import { playNavigation, type NavigationSound } from '../audio'

const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape']
const pulses = new WeakMap<Element, Animation>()

export function navigationFeedback(kind: NavigationSound, key?: string) {
  playNavigation(kind)
  if (!key || !keys.includes(key)) return
  for (const element of document.querySelectorAll<HTMLElement>(`kbd[data-key="${key}"]`)) {
    if (!element.getClientRects().length || typeof element.animate !== 'function') continue
    pulses.get(element)?.cancel()
    pulses.set(element, element.animate([
      { borderColor: 'rgba(190,225,255,.75)', background: 'rgba(60,95,160,.55)' },
      { borderColor: 'rgba(190,225,255,.75)', background: 'rgba(60,95,160,.55)', offset: .85 },
      {},
    ], { duration: 120 }))
  }
}
