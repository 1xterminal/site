import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'

export type Screen = 'menu' | 'projects' | `projects/${string}` | `info/${string}`

export function readScreen(): Screen {
  const hash = window.location.hash.slice(1)
  if (hash === 'projects') return 'projects'
  if (/^projects\/[a-z0-9-]+$/.test(hash)) return hash as `projects/${string}`
  if (/^info\/[a-z0-9-]+$/.test(hash)) return hash as `info/${string}`
  return 'menu'
}

export function navigateScreen(screen: Screen) {
  window.location.hash = screen === 'menu' ? '' : screen
}

const depth = (screen: Screen) => screen === 'menu' ? 0 : screen === 'projects' || screen.startsWith('info/') ? 1 : 2

export function subscribeToScreen(onChange: (screen: Screen) => void, motionOn: boolean) {
  let current = readScreen()
  function onHashChange() {
    const next = readScreen()
    if (next === current) return
    if (document.documentElement) document.documentElement.dataset.navigationDirection = depth(next) < depth(current) ? 'back' : 'forward'
    current = next
    const update = () => flushSync(() => onChange(readScreen()))
    document.activeViewTransition?.skipTransition()
    const { crtDesk, pocketShell } = document.documentElement.dataset
    if (motionOn && document.startViewTransition && crtDesk !== 'true' && pocketShell !== 'true') {
      const transition = document.startViewTransition(update)
      void transition.ready.catch(() => {})
    } else update()
  }
  window.addEventListener('hashchange', onHashChange)
  return () => window.removeEventListener('hashchange', onHashChange)
}

export function useScreenNavigation(motionOn: boolean) {
  const [screen, setScreen] = useState(readScreen)
  useEffect(() => subscribeToScreen(setScreen, motionOn), [motionOn])
  return screen
}

