import * as T from 'three'

// All halo sprites share one mesh, including the small lights along the pier.
// The depth test keeps them behind buildings and the soft falloff avoids hard discs.
export function buildLanterns() {
  const points: number[] = []
  const sizes: number[] = []
  const colors: number[] = []
  const night = { value: 0 }
  const light = (x: number, y: number, z: number, size: number, color = '#ffb23f') => {
    const rgb = new T.Color(color)
    points.push(x, y, z)
    colors.push(rgb.r, rgb.g, rgb.b)
    sizes.push(size)
  }
  const finish = (scene: T.Scene) => {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    )
    geometry.setIndex([0, 1, 2, 2, 3, 0])
    geometry.setAttribute('center', new T.InstancedBufferAttribute(new Float32Array(points), 3))
    geometry.setAttribute('size', new T.InstancedBufferAttribute(new Float32Array(sizes), 1))
    geometry.setAttribute('tint', new T.InstancedBufferAttribute(new Float32Array(colors), 3))
    geometry.instanceCount = sizes.length
    const material = new T.ShaderMaterial({
      uniforms: { night },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
        attribute vec3 center,tint;
        attribute float size;
        varying vec3 color;
        varying vec2 delta;
        void main(){
          color=tint;
          delta=position.xy;
          vec4 p=modelViewMatrix*vec4(center,1.);
          p.xy+=delta*size;
          p.z+=size*.22;
          gl_Position=projectionMatrix*p;
        }
      `,
      fragmentShader: `
        uniform float night;
        varying vec3 color;
        varying vec2 delta;
        void main(){
          float d=length(delta);
          float core=1.-smoothstep(.0,.14,d);
          float halo=pow(max(0.,1.-d),3.);
          gl_FragColor=vec4(color+vec3(.35,.28,.12)*core,night*(core+.63*halo));
          #include <colorspace_fragment>
        }
      `,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.renderOrder = 2
    mesh.name = 'evening-lights'
    scene.add(mesh)
    return (darkness: number) => {
      mesh.visible = darkness > 0.001
      night.value = darkness
    }
  }
  return { light, finish }
}
