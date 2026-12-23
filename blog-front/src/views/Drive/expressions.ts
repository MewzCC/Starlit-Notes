import type { MeshDepthMaterial, MeshStandardMaterial } from 'three'

// UVs identify the vertices of the eyelids, ears, braids, antenna and tail.
// Pose the painted meshes in place without updating their buffers on the CPU.
export function expressions(seed: number) {
  const mood = { value: 0 }
  const blink = { value: 0 }
  const wave = { value: 0 }
  const apply = (material: MeshStandardMaterial | MeshDepthMaterial) => {
    material.customProgramCacheKey = () => 'island-expression'
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { mood, blink, wave })
      shader.vertexShader =
        'uniform float mood,blink,wave;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          if(uv.x>.5){
            transformed.y=mix(position.y,uv.y,blink*.925);
          }else if(uv.x<0.){
            if(uv.y<1.5){
              transformed.x-=uv.x*.336*mood;
              transformed.y+=uv.x*.052*abs(mood);
            }else if(uv.y<2.5){
              transformed.z-=uv.x*.323*wave;
              transformed.x-=uv.x*sign(position.x)*.155*wave;
            }else{
              transformed.x+=uv.x*.172*wave;
              transformed.z+=uv.x*.206*mood;
            }
          }
        `,
        )
    }
  }
  const update = (time: number, reduced: boolean, idle = 0) => {
    const t = reduced ? 0 : time + seed * 3.87
    const phase = (t / (3.49 + 0.37 * Math.cos(seed))) % 1
    const close = Math.max(0, 1 - Math.abs(phase - 0.61) * 32)
    blink.value = close * close * (3 - 2 * close)
    mood.value = Math.sin(t * 2.14) * (0.71 + 0.27 * Math.sin(t * 4.24))
    wave.value = Math.sin(t * 4.17 + Math.sin(t * 2.35)) * (1 - idle * 0.22)
  }
  return { apply, update }
}
