import * as T from 'three'
import type { SolarState } from './dayCycle'

// A far-field sky for the island's low cameras. Kept separate from orbital clouds.
export function buildSky(scene: T.Scene) {
  const uniforms = {
    zenith: { value: new T.Color() },
    horizon: { value: new T.Color() },
    day: { value: 1 },
    dusk: { value: 0 },
    flow: { value: 0 },
    air: { value: 0 },
    sun: { value: new T.Vector3() },
    moon: { value: new T.Vector3() },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }
    `,
    fragmentShader: `
      #include <common>
      varying vec3 ray;
      uniform vec3 horizon,zenith,sun,moon;
      uniform float day,dusk,flow,air;
      float h2(vec2 c){
        vec3 n=fract(c.xyx*vec3(.1031,.113,.1589));
        n+=dot(n,n.yzx+31.29);
        return fract((n.x+n.y)*n.z);
      }
      float noise(vec2 p){
        vec2 cell=floor(p);
        vec2 f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(h2(cell),h2(cell+vec2(1.,0.)),f.x),
            mix(h2(cell+vec2(0.,1.)),h2(cell+1.),f.x),f.y);
      }
      void main(){
        if(air<=.0001)discard;
        vec3 d=normalize(ray);
        float u=max(0.,d.y);
        vec2 p=d.xz/(u+.068)*.79+vec2(-flow,-.36*flow);
        vec3 base=mix(horizon,zenith,1.-exp(-u*3.9));
        float su=max(0.,dot(sun,d));
        float mo=max(0.,dot(moon,d));
        vec3 solar=mix(vec3(1.21,1.11,.82),vec3(2.24,.68,.178),dusk);
        base+=solar*day*((.238+.22*dusk)*pow(su,12.)+.628*pow(su,318.)+7.1*smoothstep(.99929,.99941,su));
        vec2 star=vec2(atan(d.x,d.z),asin(d.y))*109.;
        float dust=h2(floor(star));
        float spark=1.-smoothstep(.016,.18,length(fract(star)-.5));
        base+=(.6+.4*cos(flow*7.+dust*156.))*step(.985,dust)*spark*(1.-day)*smoothstep(0.,.19,u);
        base+=vec3(.49,.76,1.)*(1.-day)*(.21*pow(mo,74.)+1.67*smoothstep(.99931,.9994,mo));
        float vapor=noise(p)+.543*noise(p*2.389)+.194*noise(p*5.027+flow*.36);
        float cloud=smoothstep(.997,1.25,vapor)*smoothstep(.006,.115,u);
        vec3 cotton=mix(vec3(.063,.11,.218),mix(vec3(1.3,1.42,1.54),vec3(1.68,.644,.423),dusk),day);
        base=mix(base,cotton*(.74+.31*noise(p*6.3)),cloud*.872);
        gl_FragColor=vec4(base,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Sea fog is applied after tone mapping. Match it at the horizon.
        gl_FragColor=mix(linearToOutputTexel(vec4(horizon,1.)),gl_FragColor,air*smoothstep(.0,.054,u));
      }
    `,
  })
  const dome = new T.Mesh(new T.SphereGeometry(120, 48, 30), material)
  dome.frustumCulled = false
  dome.renderOrder = -10
  scene.add(dome)
  const dayTop = new T.Color('#218ad4'),
    nightTop = new T.Color('#08163e'),
    duskTop = new T.Color('#713e7c')
  let lastTime = 0
  return (state: SolarState, horizon: T.Color, time: number, wind: number, air: number) => {
    uniforms.air.value = air
    uniforms.day.value = state.daylight
    uniforms.dusk.value = state.dusk
    uniforms.sun.value.set(...state.sun).normalize()
    uniforms.moon.value.set(...state.moon).normalize()
    uniforms.zenith.value
      .copy(nightTop)
      .lerp(dayTop, state.daylight)
      .lerp(duskTop, state.dusk * 0.753)
    uniforms.horizon.value.copy(horizon)
    uniforms.flow.value += Math.min(0.1, Math.max(0, time - lastTime)) * 0.046 * wind
    lastTime = time
  }
}
