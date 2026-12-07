import * as THREE from 'three'
import type { LoadedCrtHandles, StudioEnvironment } from './crtSceneSetup'
import { patchGraphicShader, patchVertexBoil } from './crtSceneShaders'

type GraphicStyle = {
  readonly color: number
  readonly transparent?: boolean
  readonly opacity?: number
}

// Disciplined Y2K / Lain stylized graphic palette across every mesh in the shrine:
// cool alabaster CRT front, periwinkle-slate rear shell, deep ink-navy trims & cables,
// and crisp periwinkle-ice overhead trunks.
const GRAPHIC_PALETTE: ReadonlyArray<readonly [string, GraphicStyle]> = [
  ['MAT_CRT_PuttyOffWhite', { color: 0xe0e5f0 }],
  ['MAT_CRT_RearPutty', { color: 0xb2bfd8 }],
  ['MAT_CRT_InnerBevel', { color: 0x2c3448 }],
  ['MAT_CRT_LowerSlateTrim', { color: 0x181f30 }],
  ['MAT_CRT_StandSlate', { color: 0x1c2336 }],
  ['MAT_CRT_PowerRing', { color: 0x8ea0c2 }],
  ['MAT_OSD_Silver', { color: 0xd4dceb }],
  ['MAT_LED_Green', { color: 0x71edac }],
  ['MAT_PowerBtn_Dark', { color: 0x232b3e }],
  ['MAT_Dark_Recess', { color: 0x111622 }],
  ['MAT_Connector_Boot', { color: 0x1b2232 }],
  ['MAT_Cable_Midnight_Rubber', { color: 0x171e35 }],
  ['MAT_Cable_Lain_Ink', { color: 0x171e35 }],
  ['MAT_Cable_Lain_Pale', { color: 0x8aa4d8 }],
  ['MAT_Trinitron_Accent_Print', { color: 0xc6d0e4 }],
  ['MAT_Sticker_FACGCE', { color: 0xf4f0e6 }],
  ['MAT_Sticker_HTT', { color: 0xf4f2ee }],
  ['MAT_Sticker_WMP9', { color: 0xf6f8fc }],
  ['MAT_Acrylic_Clear', { color: 0xd8e2f4, transparent: true, opacity: 0.14 }],
  ['MAT_CD_Tray', { color: 0x141926 }],
  ['MAT_CD_Cover_Census', { color: 0xf2f4f8 }],
  ['MAT_CD_Cover_Ghostholding', { color: 0xf2f4f8 }],
  ['MAT_CD_Cover_EccoE', { color: 0xf6f8fc }],
  ['MAT_CD_Burned_Playlist', { color: 0xf4f7fc }],
]

/**
 * 4-band stepped nearest-neighbor toon ramp: replaces smooth generic WebGL PBR gradients
 * with crisp graphic light/midtone/shadow planes unified across the entire scene.
 */
export function createToonGradientMap(): THREE.DataTexture {
  const bands = new Uint8Array([
    54, 54, 54, 255,
    133, 133, 133, 255,
    209, 209, 209, 255,
    255, 255, 255, 255,
  ])
  const tex = new THREE.DataTexture(bands, 4, 1, THREE.RGBAFormat)
  tex.colorSpace = THREE.NoColorSpace
  tex.minFilter = THREE.NearestFilter
  tex.magFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  return tex
}

export function createFilmGrainDataUrl(): string {
  const size = 96
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const img = ctx.createImageData(size, size)
    let seed = 88421
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0
      const v = (seed >>> 24) & 0xff
      img.data[i] = v
      img.data[i + 1] = v
      img.data[i + 2] = v
      img.data[i + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
  }
  return `url("${canvas.toDataURL('image/png')}")`
}

function toGraphicMaterial(
  mat: THREE.Material, mesh: THREE.Mesh, studio: StudioEnvironment, anisotropy: number,
): THREE.Material {
  if (!(mat instanceof THREE.MeshStandardMaterial)) {
    patchVertexBoil(mat, mesh, studio.time)
    return mat
  }
  const match = GRAPHIC_PALETTE.find(([prefix]) => mat.name.startsWith(prefix))
  const style = match?.[1]
  const color = style ? new THREE.Color(style.color) : mat.color.clone()

  const toon = new THREE.MeshToonMaterial({
    name: mat.name,
    color,
    map: mat.map ?? null,
    gradientMap: studio.toonGradient,
    transparent: Boolean(style?.transparent),
    opacity: style?.opacity ?? 1,
    depthWrite: !style?.transparent,
  })
  if (toon.map && /^MAT_CD_(Cover|Burned)_/.test(mat.name)) toon.map.anisotropy = anisotropy
  patchGraphicShader(toon)
  patchVertexBoil(toon, mesh, studio.time)
  mat.dispose()
  return toon
}

export function applyStylizedMaterials(node: THREE.Mesh, studio: StudioEnvironment, anisotropy: number): void {
  const convert = (mat: THREE.Material) => toGraphicMaterial(mat, node, studio, anisotropy)
  if (Array.isArray(node.material)) {
    node.material = node.material.map(convert)
  } else {
    node.material = convert(node.material)
  }
}

const OUTLINE_TARGETS: ReadonlyArray<readonly [string, number, number]> = [
  ['SM_CRT_FrontBezel', 38, 0.50],
  ['SM_CRT_InnerBevel', 42, 0.35],
  ['SM_CRT_RearHousing', 35, 0.43],
  ['SM_CRT_SwivelBase', 32, 0.30],
  ['SM_CRT_LowerAccentStrip', 40, 0.32],
  ['SM_CRT_PwrButton', 34, 0.32],
  ['SM_CRT_OSD_MicroButtons', 28, 0.32],
  ['SM_Y2KDeck_', 34, 0.45],
  ['SM_CDCase_Ghostholding_Tray', 30, 0.42],
  ['SM_CDCase_Ghostholding_Spine', 30, 0.38],
  ['SM_CDCase_EccoE_Tray', 30, 0.42],
  ['SM_CDCase_EccoE_Spine', 30, 0.38],
  ['SM_CDCase_Census_Tray', 30, 0.42],
  ['SM_CDCase_Census_Spine', 30, 0.38],
  ['Handheld__sculpted_alabaster', 32, 0.43],
  ['Handheld__alloy_perimeter', 30, 0.48],
  ['Handheld__alabaster_front', 32, 0.43],
  ['Handheld__polished_stepped', 34, 0.40],
  ['SM_Pocket_Btn_', 32, 0.37],
  ['SM_Pocket_Dock_Base', 32, 0.42],
  ['Dock__polished_acrylic', 32, 0.40],
  ['Volume__satin_thumbwheel', 34, 0.38],
]

/**
 * Add crisp ink-navy structural edge contours on hard-surface silhouettes (CRT & CD cases),
 * unifying every object into one intentional graphic illustration language.
 */
export function buildGraphicOutlines(root: THREE.Object3D, time: StudioEnvironment['time']) {
  const geos: THREE.EdgesGeometry[] = []
  const mats: THREE.LineBasicMaterial[] = []
  const lines: Array<{ parent: THREE.Object3D; line: THREE.LineSegments }> = []

  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return
    const spec = OUTLINE_TARGETS.find(([prefix]) => node.name.startsWith(prefix))
    if (!spec) return
    const [, thresholdDeg, opacity] = spec
    const edgeGeo = new THREE.EdgesGeometry(node.geometry, thresholdDeg)
    const edgeMat = new THREE.LineBasicMaterial({
      color: 0x161e34,
      transparent: true,
      opacity,
      depthWrite: false,
    })
    patchVertexBoil(edgeMat, node, time)
    const segments = new THREE.LineSegments(edgeGeo, edgeMat)
    segments.renderOrder = 3
    node.add(segments)
    geos.push(edgeGeo)
    mats.push(edgeMat)
    lines.push({ parent: node, line: segments })
  })

  return {
    dispose: () => {
      for (const { parent, line } of lines) parent.remove(line)
      for (const g of geos) g.dispose()
      for (const m of mats) m.dispose()
    },
  }
}

/**
 * Step CRT power LED & screen spill toward current power/audio targets.
 * Returns residual delta so the frame scheduler can drop to idle once converged.
 */
export function stepScenePracticals(
  studio: StudioEnvironment,
  handles: LoadedCrtHandles | null,
  powered: boolean,
  damp: number,
  snap: boolean,
): number {
  if (handles?.powerLedMat) {
    handles.powerLedMat.emissive.setHex(powered ? 0x28ff66 : 0xff8c1a)
    handles.powerLedMat.color.setHex(powered ? 0x26e862 : 0xe07814)
    handles.powerLedMat.emissiveIntensity = powered ? 2.8 : 1.3
  }
  const targetSpill = powered ? 0.14 : 0.0
  studio.screenSpill.intensity = snap
    ? targetSpill
    : studio.screenSpill.intensity + (targetSpill - studio.screenSpill.intensity) * damp
  return Math.abs(targetSpill - studio.screenSpill.intensity)
}
