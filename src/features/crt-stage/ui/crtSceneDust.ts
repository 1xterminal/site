import * as THREE from 'three'

/** Keep the whole drifting volume behind the aperture, so dust never crosses live content. */
export function createStudioDust(scene: THREE.Scene, time: { value: number }) {
  const count = 216
  const positions = new Float32Array(count * 3)
  const variation = new Float32Array(count)
  let seed = 73013
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  for (let i = 0; i < count; i++) {
    positions[i * 3] = -1.14 + random() * 2.65
    positions[i * 3 + 1] = random()
    positions[i * 3 + 2] = -1.12 + random() * 1.16
    variation[i] = random()
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aVariation', new THREE.BufferAttribute(variation, 1))
  const halfHeight = { value: 1 }
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: time, uHalfHeight: halfHeight },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uHalfHeight;
      attribute float aVariation;
      varying float vLight;
      varying float vAlpha;

      void main() {
        float lift = fract(position.y + uTime * mix(0.013, 0.025, aVariation));
        vec3 drift = vec3(lift * 0.16 + 0.022 * sin(lift * 8.0 + position.x * 9.0),
          0.028 + lift * 1.3, 0.0);
        vec4 view = modelViewMatrix * vec4(position + drift - vec3(0.0, position.y, 0.0), 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(mix(0.0034, 0.010, aVariation) * projectionMatrix[1][1] * uHalfHeight / -view.z, 1.0, 9.0);
        vLight = aVariation;
        vAlpha = mix(0.19, 0.47, aVariation) * smoothstep(0.0, 0.10, lift) * (1.0 - smoothstep(0.90, 1.0, lift));
      }
    `,
    // Soft procedural sprites need no texture, upload, or additional asset.
    fragmentShader: /* glsl */ `
      varying float vLight;
      varying float vAlpha;

      void main() {
        float radius = length(gl_PointCoord * 2.0 - 1.0);
        float soft = 1.0 - smoothstep(0.10, 1.0, radius);
        vec3 color = mix(vec3(0.47, 0.58, 0.84), vec3(1.0), step(0.67, vLight));
        gl_FragColor = vec4(color, vAlpha * soft);
        #include <colorspace_fragment>
      }
    `,
  })
  const dust = new THREE.Points(geometry, material)
  dust.frustumCulled = false
  scene.add(dust)
  return {
    resize: (height: number) => { halfHeight.value = height * 0.5 },
    dispose: () => {
      scene.remove(dust)
      geometry.dispose()
      material.dispose()
    },
  }
}
