import * as T from 'three'
import { clearingLight, type arrivalAtmosphere } from './arrivalClouds'
import { globeRadius } from './planetSpace'

// Every direction on the sphere samples the same weather field. Distant
// clouds use a thin profile so their silhouette follows the horizon.
export const cloudBounds = { bottom: globeRadius + 19, top: globeRadius + 38 }

// A tile of scalar values, interpolated in 3D in hardware. Sampling it along
// the viewing ray avoids rebuilding layers of noise per pixel per step.
function weatherVolume() {
  const size = 64
  const field = new Uint8Array(size ** 3)
  let seed = 7909
  for (let i = 0; i < field.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    field[i] = seed >>> 24
  }
  const map = new T.Data3DTexture(field, size, size, size)
  map.format = T.RedFormat
  map.minFilter = map.magFilter = T.LinearFilter
  map.wrapS = map.wrapT = map.wrapR = T.RepeatWrapping
  map.needsUpdate = true
  return map
}

export function buildPlanetClouds(parent: T.Group) {
  const noise = weatherVolume()
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // The mesh is only the exit wall. Integrate the segment in front of
    // the ground, including when the lens itself lies inside the volume.
    depthTest: false,
    side: T.BackSide,
    uniforms: {
      eye: { value: new T.Vector3() },
      cover: { value: 0 },
      clearing: { value: 0 },
      travel: { value: 0 },
      aspect: { value: 1 },
      field: { value: noise },
      time: { value: 0 },
      drift: { value: 0 },
      night: { value: 0 },
      dusk: { value: 0 },
    },
    vertexShader: `
      varying vec3 boundPoint;
      varying vec4 clipPoint;
      void main(){
        boundPoint = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        clipPoint = gl_Position;
      }
    `,
    fragmentShader: `
      varying vec3 boundPoint;
      uniform vec3 eye;
      uniform highp sampler3D field;
      uniform float time, drift, night, dusk;
      ${clearingLight}
      const float top = ${cloudBounds.top.toFixed(1)};
      const float low = ${cloudBounds.bottom.toFixed(1)};
      float n(vec3 p){ return texture(field, p * (1./64.)).r; }
      float cloud(vec3 p,float lowRadius,float highRadius) {
        float r = length(p);
        float h=(r-lowRadius)/(highRadius-lowRadius);
        if(h<=0. || h>=1.)return 0.;
        vec3 q=p*( (141.+h*8.8)/r )+vec3(.42,.046,-.265)*drift;
        float base=n(q*.102 + vec3(3.8,4.2,.7));
        float coverage=n(q*.048-vec3(.5,2.37,1.2));
        vec3 v=q*.34 + vec3(base,coverage,base*coverage)*.96;
        float shape=n(v);
        float curl=n(v*2.11+vec3(.06,0.,.041)*time);
        float lobe=.39*base+.34*shape+.18*curl+.09*n(v*5.68-.072*time);
        float profile=smoothstep(0.,.27,h)*(1.-smoothstep(.54,1.,h));
        float weather=smoothstep(.238,.722,coverage);
        float density=smoothstep(.434,.639,lobe);
        return profile*density*mix(.12,1.,weather);
      }
      vec4 airColumn(){
        vec3 rd=normalize(boundPoint-eye);
        float b=-dot(eye,rd);
        vec3 closest=eye+rd*b;
        float tangent=dot(closest,closest);
        // All longitudes and latitudes use the same two radii. Expand
        // vertical detail continuously as the camera approaches the shell.
        float nearField=1.-smoothstep(181.,284.,length(eye));
        float floorRadius=mix(141.4,low,nearField);
        float roof=mix(150.2,top,nearField);
        if(b<=0. || tangent>=roof*roof)return vec4(0.);
        float start=max(0.,b-sqrt(roof*roof-tangent));
        float end=b-sqrt(max(0.,floorRadius*floorRadius-tangent));
        if(start>=end)return vec4(0.);
        float span=end-start;
        float steps=floor(mix(24.,42.,smoothstep(16.,62.,span)));
        float dt=span/steps;
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        vec3 p=eye+rd*(start+dt*(.35+.3*jitter));
        vec3 sun=normalize(vec3(-.51,1.,.82));
        float glow=pow(max(dot(rd,sun),0.),4.);
        vec3 shade=mix(vec3(.267,.424,.606),vec3(.033,.066,.136),night);
        vec3 lit=mix(vec3(1.29,1.32,1.36),vec3(.313,.459,.68),night);
        lit=mix(lit,vec3(1.324,.793,.507),dusk*.78);
        vec3 radiance=vec3(0.);
        float transmission=1.;
        for(int i=0;i<48;i++){
          if (float(i)>=steps) break;
          float d=cloud(p,floorRadius,roof);
          if(d>.003){
            float shadow=cloud(p+sun*2.8,floorRadius,roof)+.59*cloud(p+sun*6.8,floorRadius,roof);
            float direct=exp(-2.9*shadow-.38*d);
            float height=smoothstep(floorRadius,roof,length(p));
            vec3 energy=mix(shade,lit,.116+.706*direct+.154*height);
            energy+=lit*(.36*glow+.052)*direct;
            float absorb=1.-exp(-d*dt*mix(.267,.46,nearField));
            radiance+=transmission*absorb*energy;
            transmission*=1.-absorb;
            if(transmission<.009)break;
          }
          p+=rd*dt;
        }
        // Avoid a solid white limb from nearly tangential rays.
        float rim=smoothstep(136.,roof,sqrt(tangent))*(1.-nearField);
        float inside=1.-smoothstep(178.,295.,length(eye));
        float veil=inside*(1.-smoothstep(.13,.34,travel))*smoothstep(0.,9.,span);
        radiance+=transmission*veil*.32*mix(lit,shade,.36);
        transmission*=1.-veil*.32;
        float opacity=(1.-transmission);
        return vec4(radiance/max(.001,opacity),opacity*(1.-rim*.925));
      }
      void main(){
        vec4 column=airColumn(),mist=wisps();
        float behind=column.a*(1.-mist.a);
        float alpha=mist.a+behind;
        if(alpha<.001)discard;
        gl_FragColor=vec4((column.rgb*behind+mist.rgb*mist.a)/alpha,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new T.Mesh(new T.SphereGeometry(cloudBounds.top, 96, 64), material)
  mesh.name = 'earth-volume-clouds'
  mesh.renderOrder = 20
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    camera.getWorldPosition(material.uniforms.eye.value)
    parent.worldToLocal(material.uniforms.eye.value)
  }
  parent.add(mesh)
  let last = 0
  return {
    noise,
    animate(
      time: number,
      night: number,
      wind: number,
      dusk: number,
      aspect: number,
      mist: ReturnType<typeof arrivalAtmosphere>,
    ) {
      material.uniforms.aspect.value = aspect
      material.uniforms.cover.value = mist.cover
      material.uniforms.clearing.value = mist.clearing
      material.uniforms.travel.value = mist.travel
      material.uniforms.time.value = time
      material.uniforms.drift.value += Math.max(0, time - last) * wind
      material.uniforms.night.value = night
      material.uniforms.dusk.value = dusk
      last = time
    },
  }
}
