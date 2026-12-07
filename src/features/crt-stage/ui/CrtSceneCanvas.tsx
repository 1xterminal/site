import { useEffect, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js'
import { DESK_CAMERA_POSE, FOCUS_CAMERA_POSE, ZOOM_CAMERA_POSE, clampParallax, grilleOpacityForWidth } from '../model/crtView'
import { createSceneRenderers, createStudioEnvironment, disposeObjectTree, loadSceneModel, resizeSceneProjection, type LoadedCrtHandles } from './crtSceneSetup'
import { stepScenePracticals } from './crtSceneMaterials'
import { createPocketButtonPress, setPocketPose, type SceneCanvasProps } from './pocketSceneMotion'
import type { PocketCommand } from './pocketControls'

const CSS_WORLD_SCALE = 1000
const IDLE_FRAME_MS = 1000 / 12
const POINTER_ACTIVE_MS = 80

export default function CrtSceneCanvas(props: SceneCanvasProps) {
  const { sceneMode, screenElement, flatHostRef, pocketPressRef } = props
  const cssHostRef = useRef<HTMLDivElement>(null)
  const glHostRef = useRef<HTMLDivElement>(null)
  const propsRef = useRef(props)
  const scheduleRef = useRef<(() => void) | null>(null)
  useEffect(() => {
    propsRef.current = props
    scheduleRef.current?.()
  })

  useLayoutEffect(() => {
    const cssHost = cssHostRef.current
    const glHost = glHostRef.current
    const flatHost = flatHostRef.current
    if (!cssHost || !glHost) return

    let disposed = false
    let rafId = 0
    let idleTimer = 0
    let lastFrame: number | null = null
    let pointerActiveUntil = 0
    let lastWallPowered: boolean | null = null

    let glRenderer: THREE.WebGLRenderer
    let cssRenderer: ReturnType<typeof createSceneRenderers>['cssRenderer']
    try {
      const renderers = createSceneRenderers(glHost, cssHost)
      glRenderer = renderers.glRenderer
      cssRenderer = renderers.cssRenderer
    } catch {
      propsRef.current.onError()
      return
    }

    const glScene = new THREE.Scene()
    const cssScene = new THREE.Scene()
    const studio = createStudioEnvironment(glScene)
    const pocket = sceneMode === 'pocket'
    const buttonPress = createPocketButtonPress()

    // Input preempts idle work; hidden documents have neither a timer nor a frame queued.
    const stopFrames = () => {
      window.clearTimeout(idleTimer)
      window.cancelAnimationFrame(rafId)
      idleTimer = rafId = 0
      lastFrame = null
    }
    const scheduleFrame = () => {
      if (disposed || document.hidden) return
      window.clearTimeout(idleTimer)
      idleTimer = 0
      if (!rafId) rafId = window.requestAnimationFrame(renderFrame)
    }
    scheduleRef.current = scheduleFrame

    const initialPose = propsRef.current.startZoomed ? ZOOM_CAMERA_POSE : DESK_CAMERA_POSE
    const camera = new THREE.PerspectiveCamera(DESK_CAMERA_POSE.fov, 16 / 9, 0.05, 30)
    camera.position.set(...initialPose.position)
    const currentLookAt = new THREE.Vector3(...initialPose.target)
    camera.lookAt(currentLookAt)
    // CSS3DRenderer operates in CSS pixels; scaling world meters -> millimeters keeps every
    // element far from Chromium's perspective singularity (w=0) and preserves crisp 3D hit-testing.
    const cssCamera = new THREE.PerspectiveCamera(DESK_CAMERA_POSE.fov, 16 / 9, 50, 30000)

    let cssObject: CSS3DObject | null = null
    let handles: LoadedCrtHandles | null = null

    let resizePending = true
    const updateSize = () => {
      resizePending = false
      const width = glHost.clientWidth || window.innerWidth
      const height = glHost.clientHeight || window.innerHeight
      resizeSceneProjection(camera, cssCamera, width, height, sceneMode)
      if (pocket && !handles)
        setPocketPose(camera.position, currentLookAt, camera.aspect, null, false)
      glRenderer.setSize(width, height, false)
      cssRenderer.setSize(width, height)
      studio.resizeDust(glRenderer.domElement.height)
    }

    const resizeObserver = new ResizeObserver(() => {
      resizePending = true
      scheduleFrame()
    })
    resizeObserver.observe(glHost)

    const pointerTarget = { x: 0, y: 0 }
    const pointerSmooth = { x: 0, y: 0 }
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    let hoveredInteractive = false
    let navPulse = 0

    const triggerNavPulse = () => { navPulse = 1; scheduleFrame() }

    const hitTarget = (clientX: number, clientY: number, targets: Iterable<THREE.Object3D>) => {
      const rect = glHost.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(ndc, camera)
      // Targets are meshes; outline children have a world-space pick radius that swallows the desk.
      return raycaster.intersectObjects(Array.from(targets), false)[0]?.object
    }

    const activateButton = (button: THREE.Object3D, command: PocketCommand) => {
      buttonPress.trigger(button)
      propsRef.current.onPocketCommand(command)
      scheduleFrame()
    }
    if (pocket) pocketPressRef.current = command => {
      for (const [button, action] of handles?.buttons ?? []) {
        if (action === command) { activateButton(button, action); break }
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      if (document.hidden || pocket) return
      const rect = glHost.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const [cx, cy] = clampParallax(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        ((event.clientY - rect.top) / rect.height) * 2 - 1,
      )
      pointerTarget.x = cx
      pointerTarget.y = cy
      pointerActiveUntil = performance.now() + POINTER_ACTIVE_MS
      scheduleFrame()

      const overScreen = event.target instanceof Node && screenElement.contains(event.target)
      const isInteractive = !overScreen && Boolean(
        handles && hitTarget(event.clientX, event.clientY, handles.powerTargets),
      )
      if (isInteractive !== hoveredInteractive) {
        hoveredInteractive = isInteractive
        propsRef.current.onInteractiveHoverChange(isInteractive)
      }
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || !handles || (pocket && propsRef.current.zooming)) return
      if (event.target instanceof Node && screenElement.contains(event.target)) { triggerNavPulse(); return }
      if (!(event.target instanceof Node) || !glHost?.parentElement?.contains(event.target)) return
      if (pocket) {
        const button = hitTarget(event.clientX, event.clientY, handles.buttons.keys())
        const command = button && handles.buttons.get(button)
        if (button && command) { event.preventDefault(); activateButton(button, command) }
      } else if (hitTarget(event.clientX, event.clientY, handles.powerTargets)) {
        event.preventDefault()
        propsRef.current.onTogglePower()
      }
    }

    const onVisibilityChange = () => {
      if (!document.hidden) { scheduleFrame(); return }
      stopFrames()
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', triggerNavPulse, { passive: true })
    document.addEventListener('visibilitychange', onVisibilityChange)

    const onContextLost = (event: Event) => { event.preventDefault(); propsRef.current.onError() }
    glRenderer.domElement.addEventListener('webglcontextlost', onContextLost)

    const screenAnchor = new THREE.Object3D()
    loadSceneModel(
      sceneMode,
      glScene,
      screenAnchor,
      studio,
      glRenderer.capabilities.getMaxAnisotropy(),
      () => disposed,
      loaded => {
        if (disposed) return
        handles = loaded
        screenElement.className = 'crt-screen-surface crt-screen-surface--' + (pocket ? 'pocket' : '3d')
        if (pocket) setPocketPose(camera.position, currentLookAt, camera.aspect, screenAnchor, propsRef.current.startZoomed)
        cssObject = new CSS3DObject(screenElement)
        cssObject.position.copy(screenAnchor.position).multiplyScalar(CSS_WORLD_SCALE)
        cssObject.quaternion.copy(screenAnchor.quaternion)
        cssObject.scale.copy(screenAnchor.scale).multiplyScalar(CSS_WORLD_SCALE)
        cssScene.add(cssObject)
        renderFrame(performance.now())
        propsRef.current.onReady()
      },
      () => propsRef.current.onError(),
    )

    const desiredPos = new THREE.Vector3()
    const desiredTarget = new THREE.Vector3()
    const projLeft = new THREE.Vector3()
    const projRight = new THREE.Vector3()

    function advanceClock(now: number): number {
      const elapsed = lastFrame === null ? 0 : Math.max(0, now - lastFrame) / 1000
      lastFrame = Math.max(lastFrame ?? now, now)
      studio.time.value += elapsed
      return Math.min(0.05, Math.max(0.001, elapsed))
    }

    // At rest only WebGL changes; leave CSS3D transforms and screen styles alone.
    function scheduleIdleFrame() {
      if (!handles) return
      idleTimer = window.setTimeout(() => {
        idleTimer = 0
        if (disposed || document.hidden) return
        advanceClock(performance.now())
        glRenderer.render(glScene, camera)
        scheduleIdleFrame()
      }, Math.max(0, IDLE_FRAME_MS - (performance.now() - (lastFrame ?? performance.now()))))
    }

    function renderFrame(now: number) {
      rafId = 0
      if (disposed || document.hidden) return
      if (resizePending) updateSize()
      const dt = advanceClock(now)
      const damp = 1 - Math.exp(-6.5 * dt)

      pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * damp
      pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * damp
      navPulse = Math.max(0, navPulse - dt * 2.4)

      const live = propsRef.current
      const pose = live.zooming
        ? ZOOM_CAMERA_POSE
        : live.focused
          ? FOCUS_CAMERA_POSE
          : DESK_CAMERA_POSE
      const parallax = live.zooming ? 0 : live.focused ? 0.55 : 1.0
      desiredPos.set(
        pose.position[0] + pointerSmooth.x * 0.052 * parallax,
        pose.position[1] - pointerSmooth.y * 0.022 * parallax,
        pose.position[2],
      )
      desiredTarget.set(
        pose.target[0] + pointerSmooth.x * 0.005 * parallax,
        pose.target[1] - pointerSmooth.y * 0.003 * parallax,
        pose.target[2],
      )

      if (pocket) setPocketPose(desiredPos, desiredTarget, camera.aspect, screenAnchor, live.zooming)
      const camDamp = 1 - Math.exp(-(live.zooming ? 6.8 : 4.6) * dt)
      camera.position.lerp(desiredPos, camDamp)
      currentLookAt.lerp(desiredTarget, camDamp)

      const isPowered = live.powered
      if (lastWallPowered !== isPowered) {
        lastWallPowered = isPowered
        studio.setWallPowered(isPowered)
      }

      const practicalDelta = stepScenePracticals(studio, handles, isPowered, damp, false)
      const activeDelta =
        camera.position.distanceTo(desiredPos) +
        currentLookAt.distanceTo(desiredTarget) +
        Math.abs(pointerTarget.x - pointerSmooth.x) +
        Math.abs(pointerTarget.y - pointerSmooth.y) +
        navPulse +
        practicalDelta

      const pressing = buttonPress.step(now)
      const shouldContinue = pressing || now < pointerActiveUntil || activeDelta > 0.0015
      if (!shouldContinue) {
        camera.position.copy(desiredPos)
        currentLookAt.copy(desiredTarget)
        pointerSmooth.x = pointerTarget.x
        pointerSmooth.y = pointerTarget.y
        stepScenePracticals(studio, handles, isPowered, 1, true)
      }
      camera.lookAt(currentLookAt)

      if (!pocket && handles?.screenCutoutMesh && cssObject) {
        projLeft.set(-0.183, 0, 0).applyMatrix4(handles.screenCutoutMesh.matrixWorld).project(camera)
        projRight.set(0.183, 0, 0).applyMatrix4(handles.screenCutoutMesh.matrixWorld).project(camera)
        const projectedPx = Math.abs(projRight.x - projLeft.x) * 0.5 * (glHost?.clientWidth || window.innerWidth)
        screenElement.style.setProperty('--crt-grille-opacity', String(grilleOpacityForWidth(projectedPx)))
      }

      glRenderer.render(glScene, camera)
      if (cssObject) {
        cssCamera.position.copy(camera.position).multiplyScalar(CSS_WORLD_SCALE)
        cssCamera.quaternion.copy(camera.quaternion)
        cssRenderer.render(cssScene, cssCamera)
      }

      if (shouldContinue) scheduleFrame()
      else scheduleIdleFrame()
    }

    scheduleFrame()

    return () => {
      disposed = true
      scheduleRef.current = null
      pocketPressRef.current = null
      stopFrames()
      resizeObserver.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', triggerNavPulse)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      glRenderer.domElement.removeEventListener('webglcontextlost', onContextLost)
      propsRef.current.onInteractiveHoverChange(false)

      if (cssObject) cssScene.remove(cssObject)
      screenElement.className = 'crt-screen-surface crt-screen-surface--flat'
      screenElement.removeAttribute('style')
      if (flatHost && screenElement.parentElement !== flatHost) flatHost.appendChild(screenElement)

      if (handles) {
        handles.disposeGrounding()
        disposeObjectTree(handles.root)
      }
      studio.dispose()
      glRenderer.dispose()
      if (pocket) glRenderer.forceContextLoss()
      glRenderer.domElement.remove()
      cssRenderer.domElement.remove()
    }
  }, [sceneMode, screenElement, flatHostRef, pocketPressRef])

  return (
    <>
      <div className="crt-css3d-layer" ref={cssHostRef} />
      <div className="crt-webgl-layer" ref={glHostRef} aria-hidden="true" />
    </>
  )
}
