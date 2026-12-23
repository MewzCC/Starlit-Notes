import * as T from 'three'
import type { SolarState } from './dayCycle'
import { lightMapUV } from './groundLight'
import { coastalWater, tideBend } from './seaSurface'

export const swellGLSL = `
  float swellAt(vec2 p){
    float swell=.09*sin(p.x*.18-seconds*1.35+p.y*.1)+.084*sin(p.y*.35-seconds*.92);
    return swell*(.4+.6*breeze);
  }
`

// UV.x is the signed distance to the closest of four sculpted shorelines, in metres.
// Reflect the same two directions as the scene lights, including during twilight.
export function createTide(groundLight: T.Texture) {
  const uniforms = {
    ...T.UniformsUtils.clone(T.UniformsLib.fog),
    ...T.UniformsUtils.clone(T.UniformsLib.lights),
    seconds: { value: 0 },
    breeze: { value: 1 },
    daylight: { value: 1 },
    dusk: { value: 0 },
    sunRay: { value: new T.Vector3() },
    moonRay: { value: new T.Vector3() },
    pool: { value: false },
    globe: { value: 1400 },
    air: { value: 0 },
    curved: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    fog: true,
    lights: true,
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      #include <shadowmap_pars_vertex>
      varying vec3 sea;
      varying float shore;
      uniform float seconds, breeze;
      uniform bool pool;
      uniform float curved, globe;
      ${swellGLSL}
      ${tideBend}
      void main(){
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        shore = uv.x;
        if(!pool){
          transformed.y+=swellAt(position.xz);
          if(curved>0.){
            float edge=smoothstep(.39,.49,length(position.xz)/globe);
            transformed.y-=curved*(arcDrop(position.xz,globe)+edge*36.);
          }
        }
        sea = (modelMatrix * vec4(transformed,1.)).xyz;
        #include <project_vertex>
        #include <worldpos_vertex>
        #include <shadowmap_vertex>
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      #include <bsdfs>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      varying vec3 sea;
      varying float shore;
      uniform float seconds,breeze,daylight,dusk,curved,globe,air;
      ${coastalWater}
      uniform vec3 sunRay,moonRay;
      uniform sampler2D field;
      uniform bool pool;
      float hash(vec2 p){
        vec3 v=fract(p.xyx*vec3(.1031,.11369,.13787));
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
      }
      float glint(vec3 l,vec3 v,vec3 n,float gloss){
        vec3 h=normalize(l+v);
        float d=max(0.,dot(n,h));
        float sparkle=pow(d,gloss);
        float path=pow(max(h.y,0.),74.);
        return (.038*path+.14*pow(d,134.)+1.725*sparkle*(.105+.895*path))*smoothstep(.003,.18,l.y);
      }
      void main(){
        float t = seconds;
        vec2 p = sea.xz;
        // The outer grid can extend beyond the back of a small globe.
        if(!pool && curved>.999 && length(p)>globe*.54) discard;
        vec3 v = normalize(cameraPosition-sea);
        vec2 flow=vec2(p.x*.751-p.y*.659,p.x*.659+p.y*.751);
        // Break up the noise lattice in long, low-angle views over the bay.
        flow+=vec2(.813*sin(p.y*.48+t*.23),.683*cos(p.x*.39-t*.183));
        float swell = noise(p*.082 + vec2(-t*.038,t*.012));
        float wind = noise(flow*vec2(.25,.62)+vec2(t*.17,-t*.48));
        float chop = noise(flow*vec2(.51,1.71)+vec2(-t*.33,-t*.61));
        float detail = noise(p*1.29+vec2(-t*.71,t*.31));
        float footprint=max(fwidth(p.x),fwidth(p.y));
        float close=1.-smoothstep(.087,.49,footprint);
        float capillary=noise(flow*vec2(2.81,6.82)+vec2(t*.461,-t*1.473));
        chop+=.285*(capillary-.5)*close;
        vec2 slope = vec2(wind-.5,chop-.5)*.55 + (vec2(detail,swell)-.5)*.26;
        slope += vec2(.056*cos(.55*p.x-t*1.04),.067*sin(.45*p.y-t*.84));
        vec3 n=normalize(vec3(slope.x*(.42+.58*breeze),1.,slope.y*(.52+.48*breeze)));
        float edge = shore+1.72*(swell-.5)+.96*(wind-.5)+.52*(detail-.5);
        float sand=1.-smoothstep(.1,6.,edge);
        float shallows = 1.-smoothstep(.2,22.,edge+swell*4.);
        float blue = smoothstep(17.,63.,edge+11.*swell);
        vec3 lagoon=mix(vec3(.011,.16,.255),vec3(.018,.689,.643),daylight);
        vec3 openSea=mix(vec3(.004,.026,.091),vec3(.003,.269,.386),daylight);
        vec3 water=mix(openSea,lagoon,shallows*shallows);
        water=mix(water,vec3(.002,.157,.276)*(.143+.857*daylight),blue);
        water=mix(water,mix(vec3(.046,.273,.28),vec3(.21,.927,.746),daylight),sand*.81);
        water*=.84+.27*swell+.101*wind;
        float caustic=1.-smoothstep(.009,.056,abs(chop*.4+wind*.6-.45));
        water+=vec3(.125,.347,.333)*caustic*shallows*(.13+.24*daylight);
        if(pool){
          water=mix(vec3(.011,.117,.161),vec3(.024,.43,.39),daylight)*(.85+.246*swell+.152*wind);
        }else{
          float breakAt=edge+.28*sin(1.41*t+wind*2.);
          float froth=1.-smoothstep(.09,.95,breakAt);
          float crests=cos(breakAt*1.62+1.34*t+swell*1.63+wind*.62);
          froth+=smoothstep(.71,.98,crests)*smoothstep(.31,.719,detail*.42+wind*.58)*exp(-max(edge,0.)*.171);
          froth+=smoothstep(.648,.822,chop+.135*detail)*exp(-max(edge,0.)*.321)*.584;
          vec3 foam=mix(vec3(.064,.429,.522),vec3(.947,1.238,1.171),daylight);
          water=mix(water,foam,clamp(froth,0.,1.));
        }
        float fresnel=pow(1.-max(dot(n,v),0.),3.);
        vec3 tint=mix(vec3(.153,.23,.43),vec3(.528,.898,1.),daylight);
        water=mix(water,tint,clamp(.34*fresnel,0.,.65));
        vec3 face=reflect(-v,n);
        float facing=max(0.,dot(normalize(face.xz+1e-5),normalize(sunRay.xz)));
        float sunset=dusk*daylight*(1.-smoothstep(.04,.61,v.y));
        vec3 redSky=vec3(.593,.143,.107)+vec3(.627,.165,.047)*pow(facing,8.);
        water=mix(water,redSky,sunset*(.38+.246*fresnel));
        float shadow=getShadowMask();
        float gloss=mix(1128.,678.,smoothstep(.21,.96,fwidth(flow.y)));
        vec3 reflection=mix(vec3(.91,1.,1.),vec3(1.3,.52,.153),dusk);
        reflection*=glint(sunRay,v,n,gloss)*daylight*(.165+.835*smoothstep(.29,.806,wind));
        reflection+=vec3(.36,.65,1.)*glint(moonRay,v,n,gloss)*.371*(1.-daylight);
        // Long ribbons where the grazing sun lines up with a moving wavelet.
        float alignment=max(0.,dot(normalize(-v.xz+1e-5),normalize(sunRay.xz)));
        float sparkle=smoothstep(.321,.772,chop*.46+wind*.54);
        float broken=pow(facing,102.)*smoothstep(.386,.731,wind);
        float track=pow(alignment,73.)*(.341+1.64*sparkle);
        reflection+=sunset*vec3(2.45,.839,.169)*(track+broken);
        vec3 lightPoint=sea+vec3(slope.x,0.,slope.y)*6.1-v*2.3;
        float lanterns=texture2D(field,${lightMapUV('lightPoint')}).g;
        reflection+=vec3(1.12,.47,.14)*lanterns*(1.-daylight)*(.194+.819*sparkle);
        float flecks=smoothstep(.839,.973,chop)*smoothstep(.572,.724,wind);
        reflection+=vec3(.62,.947,1.)*flecks*(.29+.871*daylight);
        water*=mix(.514,1.,shadow);
        water+=reflection*shadow*(pool?.36:1.);
        if(!pool && curved>0.){
          float deep=smoothstep(100.,min(380.,globe*.39),length(p));
          float remote=smoothstep(360.,1500.,length(cameraPosition));
          float weight=mix(deep,max(deep,.76),remote*(1.-shallows));
          water=mix(water,basin(p,daylight,dusk),curved*weight);
        }
        gl_FragColor=vec4(water,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        if(!pool && curved>0.){
          vec3 radial=normalize(sea+vec3(0.,globe,0.));
          gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,curved*
            (1.-smoothstep(.025,.48,dot(radial,v)))*smoothstep(.05,.75,air));
        }
      }
    `,
  })
  const pond = material.clone()
  for (const sea of [material, pond]) sea.uniforms.field = { value: groundLight }
  pond.uniforms.pool.value = true
  const update = (seconds: number, solar: SolarState, breeze: number) => {
    for (const u of [uniforms, pond.uniforms]) {
      u.seconds.value = seconds
      u.breeze.value = breeze
      u.sunRay.value.set(...solar.sun).normalize()
      u.moonRay.value.set(...solar.moon).normalize()
      u.daylight.value = solar.daylight
      u.dusk.value = solar.dusk
    }
  }
  const setGlobe = (radius: number, curvature: number, air: number) => {
    uniforms.air.value = air
    uniforms.globe.value = radius
    uniforms.curved.value = curvature
  }
  return { material, pond, update, setGlobe }
}
