import * as THREE from 'three'
import type { RefObject } from 'react'
import { CRT_SCREEN_HEIGHT_PX, CRT_SCREEN_WIDTH_PX, DESK_CAMERA_POSE, FOCUS_CAMERA_POSE, POCKET_CAMERA_POSE, POCKET_SCREEN_HEIGHT_PX, POCKET_SCREEN_WIDTH_PX, ZOOM_CAMERA_POSE, type SceneMode } from '../model/crtView'
import type { PocketCommand } from './pocketControls'

/** Place the camera dead-on along the glass normal so the live screen fills every viewport edge with zero bezel visible. */
export function setApertureFillPose(
  position: THREE.Vector3,
  target: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  aperture: THREE.Object3D,
  pocket: boolean,
): void {
  const halfW = aperture.scale.x * (pocket ? POCKET_SCREEN_WIDTH_PX : CRT_SCREEN_WIDTH_PX) * 0.47
  const halfH = aperture.scale.y * (pocket ? POCKET_SCREEN_HEIGHT_PX : CRT_SCREEN_HEIGHT_PX) * 0.47
  const tanHalfV = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))
  const dist = Math.min(halfH / tanHalfV, halfW / (tanHalfV * Math.max(0.4, camera.aspect)))
  target.copy(aperture.position)
  position.set(0, 0, Math.max(0.08, dist)).applyQuaternion(aperture.quaternion).add(target)
}

/** Keep the upright dock fully framed while filling ~85% of portrait phone width for clear legibility. */
export function setPocketPose(
  position: THREE.Vector3, target: THREE.Vector3, camera: THREE.PerspectiveCamera, aperture: THREE.Object3D | null, zoomed: boolean,
): void {
  if (zoomed && aperture) {
    setApertureFillPose(position, target, camera, aperture, true)
    return
  }
  target.set(...POCKET_CAMERA_POSE.target)
  position.set(...POCKET_CAMERA_POSE.position).sub(target).multiplyScalar(Math.max(0.86, 0.56 / camera.aspect)).add(target)
}

export function resolveDesiredCameraPose(
  desiredPos: THREE.Vector3,
  desiredTarget: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  aperture: THREE.Object3D | null,
  pocket: boolean,
  focused: boolean,
  zooming: boolean,
  pointerX: number,
  pointerY: number,
): void {
  if (zooming && aperture) {
    setApertureFillPose(desiredPos, desiredTarget, camera, aperture, pocket)
    return
  }
  if (pocket) {
    setPocketPose(desiredPos, desiredTarget, camera, aperture, false)
    return
  }
  const pose = zooming ? ZOOM_CAMERA_POSE : focused ? FOCUS_CAMERA_POSE : DESK_CAMERA_POSE
  const parallax = zooming ? 0 : focused ? 0.55 : 1.0
  desiredPos.set(pose.position[0] + pointerX * 0.052 * parallax, pose.position[1] - pointerY * 0.022 * parallax, pose.position[2])
  desiredTarget.set(pose.target[0] + pointerX * 0.005 * parallax, pose.target[1] - pointerY * 0.003 * parallax, pose.target[2])
}

/** Move the picked cap and its child glyph inwards, then spring back to rest. */
export function createPocketButtonPress() {
  const presses = new Map<THREE.Object3D, { rest: number; at: number }>()
  return {
    trigger(button: THREE.Object3D) {
      presses.set(button, { rest: presses.get(button)?.rest ?? button.position.z, at: performance.now() })
    },
    step(now: number) {
      for (const [button, { rest, at }] of presses) {
        const t = Math.min(1, Math.max(0, (now - at) / 150))
        // Blender +Y (inwards) exports as local glTF -Z.
        button.position.z = rest - (t < 1 ? 0.00115 * Math.sin(Math.PI * t) : 0)
        if (t === 1) presses.delete(button)
      }
      return presses.size > 0
    },
  }
}

export type SceneCanvasProps = {
  sceneMode: SceneMode
  pocketPressRef: RefObject<((command: PocketCommand) => void) | null>
  onPocketCommand: (command: PocketCommand) => void
  screenElement: HTMLDivElement
  flatHostRef: RefObject<HTMLDivElement | null>
  focused: boolean
  zooming: boolean
  startZoomed: boolean
  powered: boolean
  onReady: () => void
  onError: () => void
  onTogglePower: () => void
  onInteractiveHoverChange: (hovering: boolean) => void
}
