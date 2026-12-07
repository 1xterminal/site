export type CrtViewMode = 'desk' | 'fullscreen'
export type SceneMode = 'crt' | 'pocket'

export type CrtSceneStatus = 'idle' | 'loading' | 'ready' | 'fallback'

export const CRT_MIN_VIEWPORT_WIDTH = 560
export const CRT_MIN_VIEWPORT_HEIGHT = 360
export const CRT_PHONE_SHORT_EDGE_PX = 600
export const CRT_SCREEN_WIDTH_PX = 800
export const CRT_SCREEN_HEIGHT_PX = 600
export const POCKET_SCREEN_WIDTH_PX = 360
export const POCKET_SCREEN_HEIGHT_PX = 410

export type CameraPose = {
  readonly position: readonly [number, number, number]
  readonly target: readonly [number, number, number]
  readonly fov: number
}

/** Desk framing keeps the CD fan and cable sweep visible around the CRT silhouette. */
export const DESK_CAMERA_POSE: CameraPose = {
  position: [-0.69, 0.45, 1.60],
  target: [-0.024, 0.231, 0.035],
  fov: 23.0,
}

/**
 * 3 AM chair lean-in when browsing Projects or inspecting details:
 * swings smoother and closer toward the Trinitron glass for effortless reading while keeping real 3D CRT depth.
 */
export const FOCUS_CAMERA_POSE: CameraPose = {
  position: [-0.42, 0.375, 1.53],
  target: [-0.035, 0.23, 0.035],
  fov: 23.0,
}

export const ZOOM_CAMERA_POSE: CameraPose = {
  position: [0.0, 0.285, 0.76],
  target: [0.0, 0.285, 0.085],
  fov: 23.0,
}

export const POCKET_CAMERA_POSE: CameraPose = {
  position: [0.19, 0.205, 0.57],
  target: [0.022, 0.141, 0.015],
  fov: 34,
}

export function canUseCrtDesk(
  width: number,
  height: number,
  motionOn: boolean,
  webglAvailable: boolean,
  forcedColors: boolean,
  coarsePointer = false,
): boolean {
  if (!motionOn || !webglAvailable || forcedColors) return false
  if (coarsePointer && Math.min(width, height) < CRT_PHONE_SHORT_EDGE_PX) return false
  return width >= CRT_MIN_VIEWPORT_WIDTH && height >= CRT_MIN_VIEWPORT_HEIGHT
}

export function clampParallax(normalizedX: number, normalizedY: number): readonly [number, number] {
  const clamp = (value: number) => Math.max(-1, Math.min(1, Number.isFinite(value) ? value : 0))
  return [clamp(normalizedX), clamp(normalizedY)] as const
}

/**
 * Fade RGB aperture-grille stripes smoothly when projected screen pixels shrink too small,
 * preventing moire aliasing on lower-DPI displays.
 */
export function grilleOpacityForWidth(projectedWidthPx: number): number {
  if (!Number.isFinite(projectedWidthPx) || projectedWidthPx <= 420) return 0
  if (projectedWidthPx >= 760) return 1
  return Number(((projectedWidthPx - 420) / (760 - 420)).toFixed(3))
}
