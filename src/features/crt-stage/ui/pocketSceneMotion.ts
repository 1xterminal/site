import * as THREE from 'three'
import type { RefObject } from 'react'
import { POCKET_CAMERA_POSE, type SceneMode } from '../model/crtView'
import type { PocketCommand } from './pocketControls'

/** Keep the upright dock fully framed: fit the hardware's width in portrait, height in landscape. */
export function setPocketPose(
  position: THREE.Vector3, target: THREE.Vector3, aspect: number, aperture: THREE.Object3D | null, zoomed: boolean,
): void {
  if (zoomed && aperture) {
    target.copy(aperture.position)
    position.set(0, 0, Math.min(0.23, 0.22 / aspect)).applyQuaternion(aperture.quaternion).add(target)
    return
  }
  target.set(...POCKET_CAMERA_POSE.target)
  position.set(...POCKET_CAMERA_POSE.position).sub(target).multiplyScalar(Math.max(1.04, 0.72 / aspect)).add(target)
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
