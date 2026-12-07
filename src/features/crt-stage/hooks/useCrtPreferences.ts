import { useCallback, useEffect, useState } from 'react'
import { canUseCrtDesk, type CrtViewMode } from '../model/crtView'

const VIEW_STORAGE_KEY = 'portfolio-crt-view'

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    return gl !== null
  } catch {
    return false
  }
}

function readStoredView(): CrtViewMode {
  try {
    return window.localStorage.getItem(VIEW_STORAGE_KEY) === 'fullscreen' ? 'fullscreen' : 'desk'
  } catch {
    return 'desk'
  }
}

function readViewport() {
  return { width: window.innerWidth, height: window.innerHeight }
}

function readForcedColors(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(forced-colors: active)').matches
}

function readCoarsePointer(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
}

export function useCrtPreferences(motionOn: boolean) {
  const [viewMode, setViewMode] = useState<CrtViewMode>(readStoredView)
  const [powered, setPowered] = useState(true)
  const [webglAvailable, setWebglAvailable] = useState<boolean>(detectWebGL)
  const [viewport, setViewport] = useState(readViewport)
  const [forcedColors, setForcedColors] = useState(readForcedColors)
  const [coarsePointer, setCoarsePointer] = useState(readCoarsePointer)

  useEffect(() => {
    const onResize = () => setViewport(readViewport())
    window.addEventListener('resize', onResize, { passive: true })
    const contrastQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(forced-colors: active)') : null
    const pointerQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null
    const onContrastChange = () => setForcedColors(Boolean(contrastQuery?.matches))
    const onPointerChange = () => setCoarsePointer(Boolean(pointerQuery?.matches))
    contrastQuery?.addEventListener('change', onContrastChange)
    pointerQuery?.addEventListener('change', onPointerChange)
    return () => {
      window.removeEventListener('resize', onResize)
      contrastQuery?.removeEventListener('change', onContrastChange)
      pointerQuery?.removeEventListener('change', onPointerChange)
    }
  }, [])

  const desktopSupported = canUseCrtDesk(viewport.width, viewport.height, motionOn, webglAvailable, forcedColors, coarsePointer)
  const effectiveView: CrtViewMode = desktopSupported ? viewMode : 'fullscreen'

  const setPersistedView = useCallback((next: CrtViewMode) => {
    setViewMode(next)
    try { window.localStorage.setItem(VIEW_STORAGE_KEY, next) } catch {}
  }, [])

  const togglePower = useCallback(() => setPowered(prev => !prev), [])
  const markWebglLost = useCallback(() => setWebglAvailable(false), [])

  return {
    desktopSupported,
    webglAvailable,
    forcedColors,
    storedView: viewMode,
    viewMode: effectiveView,
    setViewMode: setPersistedView,
    powered,
    togglePower,
    markWebglLost,
  }
}
