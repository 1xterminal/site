import type { Material, MeshToonMaterial, Object3D } from 'three'

type SceneTime = { value: number }

/** Sample rest positions in model space so fitted parts and their ink edges move together. */
export function patchVertexBoil(material: Material, mesh: Object3D, time: SceneTime): void {
  const cable = mesh.name.startsWith('SM_Cable_')
  const bezel = /^SM_CRT_(FrontBezel|InnerBevel)/.test(mesh.name)
  const toLocal = mesh.matrixWorld.clone().invert()
  const compile = material.onBeforeCompile
  const variant = material.customProgramCacheKey()
  material.customProgramCacheKey = () => `${variant}-boil-${cable}-${bezel}`
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    shader.uniforms.uStepTime = time
    shader.uniforms.uBoilToLocal = { value: toLocal }
    shader.vertexShader = /* glsl */ `
      uniform float uStepTime;
      uniform mat4 uBoilToLocal;
    ` + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      #include <begin_vertex>
      vec3 rest = (modelMatrix * vec4(position, 1.0)).xyz;
      float tick = floor(uStepTime * 4.0);
      float phase = fract(sin(tick * 12.9898) * 43758.5453) * 6.2831853;
      float bend = dot(rest, vec3(18.0, 13.0, -9.0));
      float amplitude = 0.00055 * smoothstep(0.0, 0.012, rest.y);
      ${cable ? 'amplitude += 0.00030 * smoothstep(0.35, 0.72, -rest.z);' : ''}
      ${bezel ? 'amplitude *= smoothstep(0.002, 0.026, max(abs(position.x) - 0.183, abs(position.y - 0.028) - 0.1375));' : ''}
      vec3 offset = vec3(sin(bend + phase), sin(bend * 0.83 - phase), sin(bend * 0.68 + phase));
      transformed += mat3(uBoilToLocal) * offset * amplitude;
    `)
  }
}

export function patchGraphicShader(material: MeshToonMaterial): void {
  const printed = /^MAT_(Sticker_|Trinitron_Accent_Print|CD_Cover_|CD_Burned_|Acrylic_Clear)/.test(material.name)

  material.customProgramCacheKey = () => 'crt-print'
  material.onBeforeCompile = shader => {
    shader.uniforms.uPrintWeight = { value: printed ? 0.26 : 1 }
    // Work in display space so tone mapping does not flatten the print texture.
    shader.fragmentShader = /* glsl */ `
        uniform float uPrintWeight;
        float crtBayer2(vec2 p) { return 2.0 * p.x + 3.0 * p.y - 4.0 * p.x * p.y; }
      ` + shader.fragmentShader.replace('#include <colorspace_fragment>', /* glsl */ `
        #include <colorspace_fragment>
        vec2 pixel = mod(floor(gl_FragCoord.xy), 4.0);
        float bayer = (4.0 * crtBayer2(mod(pixel, 2.0)) + crtBayer2(floor(pixel * 0.5)) + 0.5) / 16.0;
        float scan = sin(gl_FragCoord.y * 1.5707963);
        vec3 printColor = gl_FragColor.rgb;
        float brightness = max(max(printColor.r, printColor.g), printColor.b);
        gl_FragColor.rgb += uPrintWeight * (0.028 * (bayer - 0.5) * smoothstep(0.0, 0.18, brightness)
          + 0.008 * scan * printColor);
      `)
  }
}
