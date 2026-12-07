import * as THREE from 'three'

/** One continuous cove keeps both color and slope smooth where wall meets floor. */
export function createStudioSweep(scene: THREE.Scene) {
  const radius = 0.40
  const floorY = -0.0002
  const wallZ = -1.18
  const profile = [
    [floorY, 2.2, '#f7f9fd'],
    [floorY, 0.55, '#f4f7fc'],
    [floorY, 0, '#edf1f8'],
  ] as const
  const rows: Array<readonly [number, number, string | THREE.Color]> = [...profile]
  const floorTint = new THREE.Color('#e9eef7')
  const wallTint = new THREE.Color('#e7edf7')
  for (let i = 0; i <= 12; i++) {
    const t = i / 12
    const angle = t * Math.PI / 2
    rows.push([floorY + radius * (1 - Math.cos(angle)), wallZ + radius * (1 - Math.sin(angle)), floorTint.clone().lerp(wallTint, t)])
  }
  rows.push([0.85, wallZ, '#eaf0f9'], [2.3, wallZ, '#f6f8fd'])

  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  for (const [i, [y, z, tint]] of rows.entries()) {
    const { r, g, b } = new THREE.Color(tint)
    positions.push(-4, y, z, 4, y, z)
    colors.push(r, g, b, r, g, b)
    const j = i * 2
    if (i) indices.push(j - 2, j - 1, j, j - 1, j + 1, j)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const sweep = new THREE.Mesh(geometry, material)
  scene.add(sweep)
  return {
    setPowered: (powered: boolean) => material.color.setHex(powered ? 0xffffff : 0xe2e6ef),
    dispose: () => {
      scene.remove(sweep)
      geometry.dispose()
      material.dispose()
    },
  }
}

/** ponytail: Stamp floor shadows from rest poses; project actual meshes if props become movable. */
export function buildContactShadows(root: THREE.Object3D, scene: THREE.Scene) {
  const group = new THREE.Group()
  const materials = [
    new THREE.MeshBasicMaterial({ color: 0x7790c4, opacity: 0.33, transparent: true, depthWrite: false, toneMapped: false }),
    new THREE.MeshBasicMaterial({ color: 0x1a2440, opacity: 0.48, transparent: true, depthWrite: false, toneMapped: false }),
  ]
  const rect = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const ellipse = new THREE.CircleGeometry(0.5, 48).rotateX(-Math.PI / 2)
  const box = new THREE.Box3()
  const center = new THREE.Vector3()
  const size = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const contact = new THREE.Vector3()
  const yaw = new THREE.Euler()

  for (const [name, geometry, reach, leaned] of [
    ['SM_CRT_SwivelBase', ellipse, 0.095],
    ['SM_CDCase_Ghostholding_Tray', rect, 0.023],
    ['SM_CDCase_EccoE_Tray', rect, 0.023],
    ['SM_CDCase_Census_Tray', rect, 0.028, true],
    ['SM_Y2KDeck_Foot', rect, 0.044],
    ['SM_BurnedCDR_Playlists', ellipse, 0.009],
    ['SM_Pocket_Dock_Base', ellipse, 0.035],
  ] as const) {
    const part = root.getObjectByName(name)
    if (!(part instanceof THREE.Mesh)) continue
    part.geometry.computeBoundingBox()
    if (!part.geometry.boundingBox) continue
    box.copy(part.geometry.boundingBox)
    part.localToWorld(box.getCenter(center))
    box.getSize(size)
    part.getWorldQuaternion(rotation)
    yaw.setFromQuaternion(rotation, 'YXZ')
    if (name === 'SM_Pocket_Dock_Base') {
      new THREE.Box3().setFromObject(part).getSize(size)
      yaw.y = 0
    }
    if (leaned) {
      part.localToWorld(contact.set(0, box.min.y, box.max.z))
      size.z *= Math.cos(yaw.x)
    } else {
      contact.copy(center)
    }

    for (const [i, material] of materials.entries()) {
      const decal = new THREE.Mesh(geometry, material)
      decal.rotation.y = yaw.y
      decal.position.set(i ? contact.x : center.x + reach * 0.50, i * 0.00005, i ? contact.z : center.z - reach * 0.72)
      decal.scale.set(size.x + (i ? 0.003 : reach), 1, i && leaned ? 0.010 : size.z + (i ? 0.003 : reach))
      decal.renderOrder = i + 2
      group.add(decal)
    }
  }

  // Project one static shadow from the actual lead so its curves stay grounded without a shadow pass.
  const cable = root.getObjectByName('SM_Pocket_Dock_Cable')
  const cableShadow = cable instanceof THREE.Mesh ? cable.geometry.clone().applyMatrix4(cable.matrixWorld) : null
  if (cableShadow) {
    const vertices = cableShadow.getAttribute('position')
    for (let i = 0; i < vertices.count; i++) {
      const height = vertices.getY(i)
      vertices.setXYZ(i, vertices.getX(i) + height * 0.6, 0.0001, vertices.getZ(i) - height * 0.45)
    }
    cableShadow.computeBoundingSphere()
    const decal = new THREE.Mesh(cableShadow, materials[0])
    decal.renderOrder = 2
    group.add(decal)
  }

  scene.add(group)
  return {
    dispose: () => {
      scene.remove(group)
      rect.dispose()
      ellipse.dispose()
      cableShadow?.dispose()
      for (const material of materials) material.dispose()
    },
  }
}
