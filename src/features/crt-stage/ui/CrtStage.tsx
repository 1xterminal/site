import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useCrtPreferences } from '../hooks/useCrtPreferences'
import type { SceneMode } from '../model/crtView'
import { POCKET_CONTROLS, pressPocketControl, type PocketCommand, type PocketScreen } from './pocketControls'
import { WmpMiniWidget } from './WmpMiniWidget'
import './CrtStage.css'
import './PocketScreen.css'

const CrtSceneCanvas = lazy(() => import('./CrtSceneCanvas'))

const ZOOM_IN_DURATION_MS = 390
const FLAT_SETTLE_MS = 240

type Props = {
  motionOn: boolean
  focused?: boolean
  screen?: PocketScreen
  onBack?: () => void
  onHome?: () => void
  children: ReactNode
}

function createPersistentScreenHost(): HTMLDivElement | null {
  if (typeof document === 'undefined') return null
  const el = document.createElement('div')
  el.className = 'crt-screen-surface crt-screen-surface--flat'
  return el
}

function attachToFlatHost(screenEl: HTMLDivElement, flatHost: HTMLDivElement | null): void {
  if (!flatHost || screenEl.parentElement === flatHost) return
  screenEl.className = 'crt-screen-surface crt-screen-surface--flat'
  screenEl.removeAttribute('style')
  flatHost.appendChild(screenEl)
}

function CrtFilterOverlay({ fullscreen }: { fullscreen: boolean }) {
  return (
    <div className={'crt-filter-layer' + (fullscreen ? ' crt-filter-layer--fullscreen' : '')} aria-hidden="true">
      <div className="crt-filter-scanlines" />
      <div className="crt-filter-grille" />
      <div className="crt-filter-vignette" />
    </div>
  )
}

export function CrtStage({ motionOn, focused = false, screen = 'menu', onBack, onHome, children }: Props) {
  const {
    desktopSupported,
    webglAvailable,
    forcedColors,
    storedView,
    viewMode,
    setViewMode,
    powered,
    togglePower,
    markWebglLost,
  } = useCrtPreferences(motionOn)

  const [zoomingToFullscreen, setZoomingToFullscreen] = useState(false)
  const [enteringFlat, setEnteringFlat] = useState(false)
  const [startZoomed, setStartZoomed] = useState(screen === 'detail')
  const [readyMode, setReadyMode] = useState<SceneMode | null>(null)
  const [pocketStartZoomed, setPocketStartZoomed] = useState(screen === 'detail')
  const [interactiveHover, setInteractiveHover] = useState(false)
  const flatHostRef = useRef<HTMLDivElement>(null)
  const pocketPressRef = useRef<((command: PocketCommand) => void) | null>(null)
  const transitionTimerRef = useRef<number | null>(null)
  const [screenElement] = useState<HTMLDivElement | null>(createPersistentScreenHost)

  const pocketSupported = !desktopSupported && webglAvailable && motionOn && !forcedColors && storedView !== 'fullscreen'
  const deskSupported = desktopSupported && viewMode === 'desk'
  const pocketZooming = pocketSupported && screen === 'detail' && readyMode === 'pocket'
  const crtDetailZooming = deskSupported && screen === 'detail' && readyMode === 'crt' && !zoomingToFullscreen
  const pocketActive = pocketSupported && (screen !== 'detail' || pocketZooming)
  const crtActive = deskSupported && (screen !== 'detail' || crtDetailZooming)
  const sceneMode = pocketActive ? 'pocket' : 'crt'
  const active3d = (pocketActive || crtActive) && screenElement !== null
  const showing3d = active3d && readyMode === sceneMode
  const returningFromFlat = pocketActive ? pocketStartZoomed : startZoomed
  const waitingInitial3d = active3d && !showing3d && !returningFromFlat
  const reading = (pocketSupported || deskSupported) && screen === 'detail' && !active3d
  if (readyMode && (!active3d || readyMode !== sceneMode)) setReadyMode(null)

  // Keep the same React screen through the camera zoom into detail reading on both desktop and mobile.
  const detailZooming = pocketZooming || crtDetailZooming
  useEffect(() => {
    if (!detailZooming) return
    const timer = window.setTimeout(() => {
      if (pocketZooming) setPocketStartZoomed(true)
      else setStartZoomed(true)
      setEnteringFlat(true)
      setReadyMode(null)
      transitionTimerRef.current = window.setTimeout(() => {
        transitionTimerRef.current = null
        setEnteringFlat(false)
      }, FLAT_SETTLE_MS)
    }, ZOOM_IN_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [detailZooming, pocketZooming])

  const clearTransitionTimer = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current)
      transitionTimerRef.current = null
    }
  }, [])

  useEffect(() => clearTransitionTimer, [clearTransitionTimer])

  const enterFullscreen = useCallback(() => {
    clearTransitionTimer()
    setStartZoomed(false)
    if (!motionOn || !showing3d) {
      setZoomingToFullscreen(false)
      setEnteringFlat(false)
      setReadyMode(null)
      setViewMode('fullscreen')
      return
    }
    setZoomingToFullscreen(true)
    transitionTimerRef.current = window.setTimeout(() => {
      transitionTimerRef.current = null
      setEnteringFlat(true)
      setViewMode('fullscreen')
      setZoomingToFullscreen(false)
      setReadyMode(null)
      transitionTimerRef.current = window.setTimeout(() => {
        transitionTimerRef.current = null
        setEnteringFlat(false)
      }, FLAT_SETTLE_MS)
    }, ZOOM_IN_DURATION_MS)
  }, [clearTransitionTimer, motionOn, showing3d, setViewMode])

  const exitFullscreen = useCallback(() => {
    clearTransitionTimer()
    setZoomingToFullscreen(false)
    setEnteringFlat(false)
    setStartZoomed(motionOn)
    setReadyMode(null)
    setViewMode('desk')
  }, [clearTransitionTimer, motionOn, setViewMode])

  useLayoutEffect(() => {
    document.documentElement.dataset.crtDesk = String(showing3d && sceneMode === 'crt')
    document.documentElement.dataset.pocketShell = String(pocketSupported)
    if (!showing3d && screenElement) {
      attachToFlatHost(screenElement, flatHostRef.current)
    }
  }, [active3d, showing3d, sceneMode, pocketSupported, screenElement])

  useEffect(() => () => {
    delete document.documentElement.dataset.crtDesk
    delete document.documentElement.dataset.pocketShell
  }, [])

  // Keyboard shortcuts: F11 toggles 3D CRT Desk <-> Fullscreen; Esc exits Fullscreen when on Start.
  useEffect(() => {
    if (!desktopSupported) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target
      if (target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return
      }
      if (event.key === 'F11') {
        event.preventDefault()
        if (viewMode === 'desk' && !zoomingToFullscreen) enterFullscreen()
        else exitFullscreen()
        return
      }
      if (event.key === 'Escape' && viewMode === 'fullscreen' && !focused && !event.defaultPrevented) {
        event.preventDefault()
        exitFullscreen()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [desktopSupported, viewMode, zoomingToFullscreen, focused, enterFullscreen, exitFullscreen])

  return (
    <>
      <div
        className="crt-flat-host"
        data-pocket-reading={String(reading)}
        data-crt-entering={String(enteringFlat)}
        ref={flatHostRef}
        hidden={showing3d || waitingInitial3d}
      />

      {waitingInitial3d && (
        <div className="crt-loading-veil" aria-busy="true" aria-label="Loading 3D studio">
          <span className="crt-loading-bar" aria-hidden="true" />
        </div>
      )}

      {active3d && (
        <div
          key={sceneMode}
          className={
            'crt-stage' +
            (interactiveHover ? ' crt-stage--power-hover' : '') +
            (zoomingToFullscreen || detailZooming ? ' crt-stage--zooming-in' : '')
          }
          data-crt-mode={sceneMode}
          data-crt-ready={String(showing3d)}
          data-crt-from-flat={String(returningFromFlat)}
        >
          <Suspense fallback={null}>
            <CrtSceneCanvas
              sceneMode={sceneMode}
              pocketPressRef={pocketPressRef}
              onPocketCommand={command => pressPocketControl(command, screen, screenElement, onBack, onHome)}
              screenElement={screenElement}
              flatHostRef={flatHostRef}
              focused={focused}
              zooming={zoomingToFullscreen || detailZooming}
              startZoomed={pocketActive ? pocketStartZoomed : startZoomed}
              powered={pocketActive || powered}
              onReady={() => {
                setReadyMode(sceneMode)
                if (pocketActive) setPocketStartZoomed(false)
                else setStartZoomed(false)
              }}
              onError={() => {
                setReadyMode(null)
                markWebglLost()
              }}
              onTogglePower={togglePower}
              onInteractiveHoverChange={setInteractiveHover}
            />
          </Suspense>
          {pocketActive && showing3d && !pocketZooming && (
            <div className="pocket-access-controls" role="group" aria-label="Pocket Media Center controls">
              {POCKET_CONTROLS.map(([command, label]) => (
                <button key={command} type="button" disabled={screen === 'menu' && (command === 'Back' || command === 'Home')}
                  onClick={() => pocketPressRef.current?.(command)}>{label}</button>
              ))}
            </div>
          )}
        </div>
      )}

      {screenElement
        ? createPortal(
            <div className="crt-screen-shell" data-powered={String(!showing3d || pocketActive || powered)}>
              <div className="crt-screen-content">{children}</div>
              {desktopSupported && <CrtFilterOverlay fullscreen={!showing3d} />}
              {showing3d && !pocketActive && !powered && (
                <button type="button" className="crt-power-prompt" onClick={togglePower}>
                  Power on CRT
                </button>
              )}
            </div>,
            screenElement,
          )
        : children}

      {desktopSupported && !waitingInitial3d && (
        <>
          {!reading && (
            <button
              type="button"
              className={'crt-view-hint' + (showing3d && !zoomingToFullscreen && !detailZooming ? ' crt-view-hint--desk' : '')}
              onClick={() => {
                if (viewMode === 'desk' && !zoomingToFullscreen) enterFullscreen()
                else exitFullscreen()
              }}
            >
              <kbd className="crt-view-key">{showing3d && !zoomingToFullscreen && !detailZooming ? 'F11' : 'Esc'}</kbd>
              <span>{showing3d && !zoomingToFullscreen && !detailZooming ? 'Fullscreen' : 'Exit fullscreen'}</span>
            </button>
          )}
          <WmpMiniWidget desk={showing3d && !zoomingToFullscreen && !detailZooming} />
        </>
      )}
    </>
  )
}
