import * as T from 'three'
import { swellGLSL } from './coast'

const period = 3
const angularSpeed = (Math.PI * 2) / 15
const airTime = 0.691
const gravity = 10.4
const x0 = 96,
  z0 = -21
const radius = (i: number) => 14 + 2.312 * i

export function podPosition(point: T.Vector3, seconds: number, i: number) {
  // The last fraction of a leap is underwater. Turn back toward the surface
  // before the next launch, and keep position and tangent continuous at wrap.
  const a = seconds * angularSpeed - i * 0.263
  const t = ((seconds + period * 0.5 + i + period) % period) - period * 0.5
  const h = period * 0.5 - airTime
  const u = Math.max(0, Math.abs(t) - airTime)
  const slope = gravity * airTime
  const y = u > 0 ? -u * slope * (1 - (0.5 * u) / h) : (airTime * airTime - t * t) * gravity * 0.5
  const vy = u > 0 ? -Math.sign(t) * slope * (1 - u / h) : -gravity * t
  const r = radius(i)
  point.set(x0 + Math.cos(a) * r, y - 1.08, z0 + Math.sin(a) * r)
  return { angle: a, pitch: -Math.atan2(vy, r * angularSpeed), t }
}

export function trackPod(point: T.Vector3, seconds: number) {
  const a = seconds * angularSpeed - 0.263
  point.set(x0 + Math.cos(a) * radius(1), 0.041, z0 + Math.sin(a) * radius(1))
  return Math.PI / 2 - a
}

// Every hull, buoy and splash shares one instanced, tessellated surface.
// Subdivide it to sit on the exact same moving swell as the surrounding water.
export function buildWakes(scene: T.Scene, boats: T.Mesh[], dolphins: T.Mesh[]) {
  const dummy = new T.PlaneGeometry(2, 2, 16, 24)
  const g = new T.InstancedBufferGeometry()
  g.index = dummy.index
  g.setAttribute('position', dummy.getAttribute('position'))
  g.setAttribute('uv', dummy.getAttribute('uv'))
  const count = boats.length + dolphins.length * 2
  const motion = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
  const shape = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
  g.setAttribute('at', motion.setUsage(T.DynamicDrawUsage))
  g.setAttribute('hull', shape.setUsage(T.DynamicDrawUsage))
  g.instanceCount = count
  g.boundingSphere = new T.Sphere(new T.Vector3(), 133)
  const uniforms = { seconds: { value: 0 }, breeze: { value: 1 }, day: { value: 1 } }
  const m = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 at,hull;
      uniform float seconds,breeze;
      varying vec2 delta;
      varying float phase,splash;
      ${swellGLSL}
      void main(){
        vec2 radius=vec2(position.x,-position.y)*hull.xy;
        vec2 p=at.xy+vec2(dot(radius,hull.zw),dot(radius,vec2(-hull.w,hull.z)));
        delta=position.xy;
        phase=at.z;
        splash=at.w;
        vec3 world=vec3(p.x,-1.036+swellAt(p),p.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
    fragmentShader: `
      uniform float seconds,day;
      varying vec2 delta;
      varying float phase,splash;
      void main(){
        float angle=atan(delta.y,delta.x);
        float mask=sin(angle*11.+seconds*3.4)+.52*sin(31.*angle-2.03*seconds);
        float d=length(delta)+.029*mask;
        float r=mix(.52+.034*sin(seconds*3.63+phase),.18+.639*phase,splash);
        float bead=1.-smoothstep(.015,.057,abs(d-r));
        float second=1.-smoothstep(.012,.05,abs(d-r-.128));
        float blur=1.-smoothstep(.0,.173,abs(d-r));
        float foam=(.263*blur+.654*bead+.362*second)*smoothstep(-.84,.25,mask+.2);
        if(splash>.5)foam*=1.-phase*phase;
        gl_FragColor=vec4(mix(vec3(.059,.39,.42),vec3(.917,1.,.982),day),foam);
        #include <colorspace_fragment>
      }`,
  })
  const item = new T.Mesh(g, m)
  item.name = 'Moving waterlines'
  scene.add(item)
  const stamp = (
    i: number,
    p: T.Vector3,
    yaw: number,
    w: number,
    d: number,
    t: number,
    splash: number,
  ) => {
    motion.setXYZW(i, p.x, p.z, t, splash)
    shape.setXYZW(i, w, d, Math.cos(yaw), Math.sin(yaw))
  }
  const point = new T.Vector3()
  const bursts = Array.from({ length: dolphins.length * 2 }, () => new T.Vector4())
  const plume = new T.InstancedBufferGeometry()
  plume.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  )
  plume.setIndex([0, 1, 2, 2, 3, 0])
  plume.instanceCount = bursts.length * 46
  plume.boundingSphere = g.boundingSphere
  const droplets = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...uniforms, bursts: { value: bursts } },
    vertexShader: `
      uniform vec4 bursts[${bursts.length}];
      varying float opacity;
      varying vec2 delta;
      void main(){
        float id=float(gl_InstanceID);
        vec4 burst=bursts[gl_InstanceID/46];
        float seed=fract(id*.771);
        float t=max(0.,burst.z-.273*seed);
        vec2 dir=vec2(cos(id*2.4),sin(id*2.4));
        float high=fract(id*.391);
        float y=t*(2.7+high*4.29-t*6.59);
        float angle=burst.w;
        vec2 p=burst.xy+(dir*(.527+seed*2.37)+vec2(sin(angle),cos(angle))*1.46)*t;
        vec4 at=viewMatrix*vec4(p.x,y-1.,p.y,1.);
        delta=position.xy;
        at.xy+=delta*(.031+seed*.091)*vec2(.961,1.45);
        opacity=step(.01,t)*(1.-smoothstep(.56,1.21,t));
        gl_Position=projectionMatrix*at;
      }
    `,
    fragmentShader: `
      uniform float day;
      varying float opacity;
      varying vec2 delta;
      void main(){
        float coverage=1.-smoothstep(.146,1.,dot(delta,delta));
        gl_FragColor=vec4(mix(vec3(.178,.447,.497),vec3(.812,1.,.96),day),opacity*coverage*.821);
        #include <colorspace_fragment>
      }
    `,
  })
  const spray = new T.Mesh(plume, droplets)
  spray.name = 'Breach spray'
  scene.add(spray)
  const update = (time: number, wind: number, day: number) => {
    uniforms.seconds.value = time
    uniforms.breeze.value = wind
    uniforms.day.value = day
    boats.forEach((boat, i) => {
      const big = boat.userData.afloat === 'boat'
      const scale = boat.scale.x
      stamp(
        i,
        boat.position,
        boat.rotation.y,
        (big ? 2.872 : 1.523) * scale,
        (big ? 7.65 : 1.523) * scale,
        i,
        0,
      )
    })
    dolphins.forEach((actor, i) => {
      const { angle, pitch, t } = podPosition(actor.position, time, i)
      actor.rotation.set(pitch, -angle, -0.126 + 0.071 * Math.sin(angle * 3), 'YXZ')
      for (let j = 0; j < 2; j++) {
        const offset = (j ? 1 : -1) * airTime
        const age = (period + t - offset) % period
        const impact = podPosition(point, time - age, i)
        bursts[2 * i + j].set(point.x, point.z, age, -impact.angle)
        stamp(boats.length + 2 * i + j, point, -angle, 2.491, 2.863, Math.min(1, age / 1.27), 1)
      }
    })
    motion.needsUpdate = shape.needsUpdate = true
  }
  return update
}
