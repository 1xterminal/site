import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js'
import { CRT_SCREEN_HEIGHT_PX, CRT_SCREEN_WIDTH_PX, DESK_CAMERA_POSE, POCKET_CAMERA_POSE, POCKET_SCREEN_HEIGHT_PX, POCKET_SCREEN_WIDTH_PX, type SceneMode } from '../model/crtView'
import { pocketCommandForMesh, type PocketCommand } from './pocketControls'
import { createStudioDust } from './crtSceneDust'
import { buildContactShadows, createStudioSweep } from './crtSceneGrounding'
import { patchVertexBoil } from './crtSceneShaders'
import {
  applyStylizedMaterials,
  buildGraphicOutlines,
  createFilmGrainDataUrl,
  createToonGradientMap,
} from './crtSceneMaterials'

export function createSceneRenderers(glHost: HTMLDivElement, cssHost: HTMLDivElement) {
  const glRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
  glRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35))
  glRenderer.setClearColor(0x000000, 0)
  glRenderer.outputColorSpace = THREE.SRGBColorSpace
  glRenderer.toneMapping = THREE.ACESFilmicToneMapping
  glRenderer.toneMappingExposure = 1.04
  glHost.style.setProperty('--crt-grain', createFilmGrainDataUrl())
  glHost.appendChild(glRenderer.domElement)

  const cssRenderer = new CSS3DRenderer()
  cssRenderer.domElement.style.position = 'absolute'
  cssRenderer.domElement.style.inset = '0'
  cssRenderer.domElement.style.overflow = 'clip'
  cssRenderer.domElement.style.pointerEvents = 'none'
  // Keep cameraElement's overflow unset so transform-style: preserve-3d never flattens 3D hit-testing
  if (cssRenderer.domElement.firstElementChild instanceof HTMLElement) {
    cssRenderer.domElement.firstElementChild.style.pointerEvents = 'none'
  }
  cssHost.appendChild(cssRenderer.domElement)
  return { glRenderer, cssRenderer }
}

/** Use one projection for both layers, tightening gently around the CRT hero on narrow/split-screen windows. */
export function resizeSceneProjection(camera: THREE.PerspectiveCamera, cssCamera: THREE.PerspectiveCamera, width: number, height: number, mode: SceneMode): void {
  camera.aspect = cssCamera.aspect = width / Math.max(1, height)
  const halfFov = THREE.MathUtils.degToRad(DESK_CAMERA_POSE.fov / 2)
  const narrowBlend = THREE.MathUtils.clamp((1.35 - camera.aspect) / (1.35 - 0.75), 0, 1)
  const targetSpan = THREE.MathUtils.lerp(1.48, 1.12, narrowBlend)
  camera.fov = cssCamera.fov = mode === 'pocket' ? POCKET_CAMERA_POSE.fov : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfFov) * Math.max(1, targetSpan / camera.aspect)))
  camera.updateProjectionMatrix()
  cssCamera.updateProjectionMatrix()
}

export type LoadedCrtHandles = {
  root: THREE.Group
  powerTargets: THREE.Object3D[]
  buttons: Map<THREE.Object3D, PocketCommand>
  powerLedMat: THREE.MeshStandardMaterial | null
  screenCutoutMesh: THREE.Mesh | null
  disposeGrounding: () => void
}

/**
 * Stylized Y2K / Lain graphic studio rig on a seamless porcelain-ice sweep:
 * crisp directional key + cool periwinkle rim driving our stepped 4-band toon shader.
 */
export function createStudioEnvironment(glScene: THREE.Scene) {
  const studioSweep = createStudioSweep(glScene)
  const toonGradient = createToonGradientMap()
  const time = { value: 0 }
  const dust = createStudioDust(glScene, time)

  glScene.add(new THREE.HemisphereLight(0xf6f9ff, 0xc0cce4, 0.92))

  // Primary directional key creating bold graphic light/shadow planes across the CRT, CDs, and cables
  const mainKey = new THREE.DirectionalLight(0xffffff, 1.45)
  mainKey.position.set(-0.65, 1.85, 1.25)
  glScene.add(mainKey)

  // Cool periwinkle right-side fill lifting the shadow band cleanly
  const sideFill = new THREE.DirectionalLight(0xc4d6f8, 0.48)
  sideFill.position.set(1.35, 0.95, 0.85)
  glScene.add(sideFill)

  // Graphic rear-left rim separating the tapered Sony CRT housing, louvers, and overhead cables
  const leftRim = new THREE.DirectionalLight(0x98b4f0, 0.51)
  leftRim.position.set(-1.65, 1.15, -0.55)
  glScene.add(leftRim)

  // Subtle practical CRT screen spill kissing the dark inner aperture bevel
  const screenSpill = new THREE.PointLight(0x5b92f0, 0.14, 1.15, 2.0)
  screenSpill.position.set(0.01, 0.27, 0.36)
  glScene.add(screenSpill)

  const dispose = () => {
    dust.dispose()
    studioSweep.dispose()
    toonGradient.dispose()
  }

  return {
    screenSpill,
    toonGradient,
    time,
    resizeDust: dust.resize,
    setWallPowered: studioSweep.setPowered,
    dispose,
  }
}

export type StudioEnvironment = ReturnType<typeof createStudioEnvironment>

export function loadSceneModel(
  mode: SceneMode,
  glScene: THREE.Scene,
  screenAnchor: THREE.Object3D,
  studio: StudioEnvironment,
  anisotropy: number,
  isDisposed: () => boolean,
  onLoaded: (handles: LoadedCrtHandles) => void,
  onError: () => void,
): void {
  const loader = new GLTFLoader()
  loader.load(
    mode === 'pocket' ? '/models/pocket-pmc05.glb' : '/models/trinitron-crt.glb',
    gltf => {
      const root = gltf.scene
      if (isDisposed()) { disposeObjectTree(root); return }
      glScene.add(root)
      root.updateMatrixWorld(true)

      const powerTargets: THREE.Object3D[] = []
      const buttons = new Map<THREE.Object3D, PocketCommand>()
      let powerLedMat: THREE.MeshStandardMaterial | null = null
      let screenCutoutMesh: THREE.Mesh | null = null

      root.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return

        if (node.name.startsWith('SM_CRT_Screen_Cutout') || node.name === 'SM_Pocket_Screen_Cutout') {
          screenCutoutMesh = node
          node.material = new THREE.MeshBasicMaterial({
            color: 0x000000,
            opacity: 0,
            transparent: false,
            blending: THREE.NoBlending,
            side: THREE.DoubleSide,
          })
          node.renderOrder = 1

          node.geometry.computeBoundingBox()
          const box = node.geometry.boundingBox
          const worldPos = new THREE.Vector3()
          const worldQuat = new THREE.Quaternion()
          const worldScale = new THREE.Vector3()
          node.matrixWorld.decompose(worldPos, worldQuat, worldScale)

          const planeWidth = box ? (box.max.x - box.min.x) * Math.abs(worldScale.x) : 0.366
          const planeHeight = box ? (box.max.y - box.min.y) * Math.abs(worldScale.y) : 0.275
          const center = box ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3()
          center.applyMatrix4(node.matrixWorld)

          const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(worldQuat)
          const toCam = new THREE.Vector3(...DESK_CAMERA_POSE.position).sub(center)
          if (forward.dot(toCam) < 0) {
            worldQuat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI))
          }

          screenAnchor.position.copy(center)
          screenAnchor.quaternion.copy(worldQuat)
          // Overscan the CSS surface under the WebGL aperture to hide subpixel seams at oblique angles.
          const pocket = mode === 'pocket'
          const overscan = pocket ? 1.01 : 1.025
          screenAnchor.scale.set(overscan * planeWidth / (pocket ? POCKET_SCREEN_WIDTH_PX : CRT_SCREEN_WIDTH_PX),
            overscan * planeHeight / (pocket ? POCKET_SCREEN_HEIGHT_PX : CRT_SCREEN_HEIGHT_PX), 1)
          screenAnchor.visible = true
          return
        }

        if (node.name.startsWith('SM_CRT_Main_Screen') || node.name.startsWith('STAGE_Satin_Desk')) {
          node.visible = false
          return
        }

        if (node.name.startsWith('SM_CRT_PwrLED') || node.name === 'SM_Pocket_PwrLED') {
          const ledMat = new THREE.MeshStandardMaterial({
            color: 0x26e862,
            emissive: 0x28ff66,
            emissiveIntensity: 2.8,
            roughness: 0.2,
          })
          patchVertexBoil(ledMat, node, studio.time)
          node.material = ledMat
          powerLedMat = ledMat
          return
        }

        applyStylizedMaterials(node, studio, anisotropy)
        const command = mode === 'pocket' ? pocketCommandForMesh(node.name) : undefined
        if (command) buttons.set(node, command)

        if (
          node.name.startsWith('SM_CRT_PwrButton') ||
          node.name.startsWith('SM_CRT_PwrRecess') ||
          node.name.startsWith('SM_CRT_PwrSurround')
        ) {
          powerTargets.push(node)
        }
      })

      if (!screenCutoutMesh || (mode === 'pocket' && buttons.size !== 7)) {
        disposeObjectTree(root)
        glScene.remove(root)
        onError()
        return
      }

      const outlines = buildGraphicOutlines(root, studio.time)
      const shadows = buildContactShadows(root, glScene)

      onLoaded({
        root,
        powerTargets,
        buttons,
        powerLedMat,
        screenCutoutMesh,
        disposeGrounding: () => {
          outlines.dispose()
          shadows.dispose()
        },
      })
    },
    undefined,
    () => {
      if (!isDisposed()) onError()
    },
  )
}

export function disposeObjectTree(root: THREE.Object3D): void {
  const textures = new Set<THREE.Texture>()
  root.traverse(node => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose()
      const mats = Array.isArray(node.material) ? node.material : [node.material]
      for (const mat of mats) {
        if ((mat instanceof THREE.MeshToonMaterial || mat instanceof THREE.MeshStandardMaterial) && mat.map) textures.add(mat.map)
        mat.dispose()
      }
    }
  })
  for (const texture of textures) texture.dispose()
}
