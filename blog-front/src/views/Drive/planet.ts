import * as T from 'three'
import { globeRadius, planetScale, seaOffset } from './planetSpace'
import { arrivalAtmosphere } from './arrivalClouds'
import { coastalWater } from './seaSurface'
import { buildPlanetClouds } from './planetClouds'
import { buildOrbit } from './orbit'

function noise(x: number, y: number, z: number) {
  const hash = (a: number, b: number, c: number) => {
    const value = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453
    return value - Math.floor(value)
  }
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  const smooth = (a: number) => a * a * (3 - 2 * a)
  const u = smooth(x - ix),
    v = smooth(y - iy),
    w = smooth(z - iz)
  const layer = (dz: number) =>
    T.MathUtils.lerp(
      T.MathUtils.lerp(hash(ix, iy, iz + dz), hash(ix + 1, iy, iz + dz), u),
      T.MathUtils.lerp(hash(ix, iy + 1, iz + dz), hash(ix + 1, iy + 1, iz + dz), u),
      v,
    )
  return T.MathUtils.lerp(layer(0), layer(1), w)
}

// Convert the palette to linear RGB once, rather than parsing CSS colors at
// every vertex of the 55k-point globe.
const deep = new T.Color('#103b67'),
  shallow = new T.Color('#269bb0')
const sand = new T.Color('#c2c49a'),
  coast = new T.Color('#3c805c'),
  forest = new T.Color('#205442')
const rock = new T.Color('#8e8972'),
  snow = new T.Color('#edf2e3')
const dune = new T.Color('#c4ad7d'),
  polar = new T.Color('#e3eee9')

export function planetTerrain(normal: T.Vector3, color = new T.Color()) {
  const { x, y, z } = normal
  const naturalContinental =
    noise(x * 3 + 8, y * 3 - 2, z * 3 + 4) * 0.65 +
    noise(x * 7 + 3, y * 7, z * 7) * 0.25 +
    noise(x * 17, y * 17 + 8, z * 17) * 0.1
  // The island lies in the ocean under the approach corridor, not on a mountain.
  // Blend the basin into distant continents rather than cutting a circular hole.
  const oceanBasin = 1 - T.MathUtils.smoothstep(Math.hypot(x, y - 1, z), 0.5, 0.85)
  const continental = T.MathUtils.lerp(
    naturalContinental,
    0.38 + noise(x * 12, y * 12, z * 12) * 0.04,
    oceanBasin,
  )
  const land = T.MathUtils.smoothstep(continental, 0.48, 0.59)
  const ridge = 1 - Math.abs(noise(x * 14, y * 14, z * 14) * 2 - 1)
  const elevation = land * (0.5 + Math.pow(ridge, 5) * 5 + Math.max(0, continental - 0.6) * 14)
  color.copy(deep).lerp(shallow, T.MathUtils.smoothstep(continental, 0.35, 0.49))
  if (continental > 0.48) {
    color.copy(sand).lerp(coast, T.MathUtils.smoothstep(continental, 0.48, 0.54))
    color.lerp(forest, T.MathUtils.smoothstep(continental, 0.55, 0.72))
    color.lerp(rock, T.MathUtils.smoothstep(elevation, 2.8, 5.2))
    color.lerp(snow, T.MathUtils.smoothstep(elevation, 5.3, 7))
    const desert =
      T.MathUtils.smoothstep(noise(x * 5 + 40, y * 5, z * 5), 0.58, 0.8) *
      (1 - T.MathUtils.smoothstep(elevation, 1, 3))
    color.lerp(dune, desert)
  }
  const ice = T.MathUtils.smoothstep(
    Math.abs(x * 0.58 - z * 0.81) + (continental - 0.5) * 0.12,
    0.87,
    0.99,
  )
  color.lerp(polar, ice)
  return { elevation, color, continental }
}

const cloudNoise = `
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
  float noise(vec3 p) {
    vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),
      mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),
      mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float fbm(vec3 p) {
    return noise(p)*.53+noise(p*2.03+7.)*.27+noise(p*4.1+13.)*.13+noise(p*8.3)*.07;
  }
`

export function buildPlanet(scene: T.Scene, probe?: T.Group) {
  const group = new T.Group()
  group.name = 'orbital-earth'
  group.position.y = -globeRadius
  scene.add(group)
  const orbit = buildOrbit(group, probe)
  const orbitalLight = new T.HemisphereLight('#d0e9ff', '#29555b', 1.6)
  scene.add(orbitalLight)
  // Water and terrain share vertices. With a single depth surface the coastline
  // stays seamless at both orbital and cloud altitude, even on mobile GPUs.
  const geometry = new T.SphereGeometry(globeRadius, 288, 192)
  const positions = geometry.attributes.position
  const colors = new Float32Array(positions.count * 3)
  const contours = new Float32Array(positions.count)
  const tint = new T.Color()
  const normal = new T.Vector3()
  for (let i = 0; i < positions.count; i++) {
    normal.fromBufferAttribute(positions, i).normalize()
    const { elevation, color, continental } = planetTerrain(normal, tint)
    color.toArray(colors, i * 3)
    contours[i] = continental
    normal.multiplyScalar(globeRadius + elevation * 0.38)
    positions.setXYZ(i, normal.x, normal.y, normal.z)
  }
  geometry.setAttribute('terrainColor', new T.BufferAttribute(colors, 3))
  geometry.setAttribute('contour', new T.BufferAttribute(contours, 1))
  geometry.computeVertexNormals()
  const oceanMaterial = new T.ShaderMaterial({
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      time: { value: 0 },
      daylight: { value: 1 },
      localWater: { value: 0 },
      air: { value: 0 },
      dusk: { value: 0 },
    },
    vertexShader: `
      #include <fog_pars_vertex>
      attribute vec3 terrainColor;
      varying vec3 worldPoint;
      attribute float contour;
      varying vec3 point, relief, eyeDir, albedo;
      varying float continental;
      void main() {
        point=normalize(position);
        relief=normal;
        worldPoint=(modelMatrix*vec4(position,1.)).xyz;
        eyeDir=cameraPosition-worldPoint;
        albedo=terrainColor;
        continental=contour;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float time,daylight,dusk,air,localWater;
      varying vec3 worldPoint;
      ${coastalWater}
      varying vec3 point, relief, eyeDir, albedo;
      varying float continental;
      ${cloudNoise}
      void main() {
        vec3 p=normalize(point), v=normalize(eyeDir);
        vec3 sun=normalize(vec3(-.52,.94,.56));
        float sunlight=smoothstep(-.19,.3,dot(p,sun));
        float depth=fbm(p*11.);
        float waves=noise(p*260.+time*vec3(.08,0.,-.04));
        vec3 sea=mix(vec3(.006,.034,.134),vec3(.014,.183,.325),smoothstep(.19,.82,depth));
        float grain=fbm(p*122.);
        // Threshold the signed coast after interpolation to retain small
        // inlets as the camera passes over the shoreline.
        float edge=continental+.047*(grain-.5)+.006*(waves-.5);
        float land=smoothstep(.482,.494,edge);
        float shelf=smoothstep(.438,.482,edge)*(1.-land);
        vec3 sand=vec3(.59,.48,.28);
        vec3 rock=mix(sand,albedo,smoothstep(.485,.516,edge))*(.49+1.05*grain);
        vec3 surface=mix(sea,rock,land);
        surface=mix(surface,vec3(.075,.46,.48),shelf*.77);
        vec3 n=normalize(mix(p,relief,.56*land));
        float diffuse=.08+1.12*max(0.,dot(n,sun));
        float rim=pow(1.-clamp(dot(p,v),0.,1.),2.4);
        float reflection=pow(max(0.,dot(p,normalize(sun+v))),64.)*(1.-land);
        vec3 lit=surface*diffuse+reflection*vec3(.34,.49,.56)*(.22+waves*.29);
        vec3 dark=vec3(.002,.008,.035)+surface*vec3(.015,.045,.12);
        float towns=smoothstep(.7,.92,noise(p*98.))*smoothstep(.57,.76,grain)*land;
        dark+=vec3(.82,.31,.08)*towns;
        vec3 haze=vec3(.045,.35,.87)*rim*(.18+.9*sunlight);
        vec3 color = mix(dark,lit,sunlight)+haze;
        // Keep the entire orbital ocean under one sun. Only local water
        // below the clouds follows the island clock.
        float bay = localWater*smoothstep(.766,.871,p.y)*(1.-land);
        gl_FragColor=vec4(mix(color,basin(worldPoint.xz,daylight,dusk),bay),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        // Match the curved ocean to the sky at grazing incidence, even
        // when the camera can still see the entire planetary horizon.
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,
          (1.-smoothstep(.025,.48,dot(p,v)))*smoothstep(.05,.75,air));
      }
    `,
  })
  const ocean = new T.Mesh(geometry, oceanMaterial)
  ocean.name = 'earth-ocean'
  group.add(ocean)

  const shellGeometry = new T.SphereGeometry(1, 96, 64)
  const clouds = buildPlanetClouds(group)

  const atmosphereMaterial = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.BackSide,
    blending: T.AdditiveBlending,
    uniforms: { fade: { value: 1 } },
    vertexShader: `
      varying vec3 viewNormal, viewDirection;
      void main() {
        vec4 p=modelViewMatrix*vec4(position,1.);
        viewNormal=normalize(normalMatrix*normal);
        viewDirection=normalize(-p.xyz);
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader: `
      varying vec3 viewNormal, viewDirection;
      uniform float fade;
      void main() {
        float facing=abs(dot(normalize(viewNormal),normalize(viewDirection)));
        float rim=pow(smoothstep(.03,.5,facing),2.);
        gl_FragColor=vec4(.1,.49,1.,rim*.70*fade);
        #include <colorspace_fragment>
      }
    `,
  })
  const atmosphere = new T.Mesh(shellGeometry, atmosphereMaterial)
  atmosphere.scale.setScalar(159)
  group.add(atmosphere)
  const starPositions: number[] = []
  const count = 18500
  for (let i = 0; i < count; i++) {
    const a = i * 2.399963,
      b = Math.acos(1 - (2 * (i + 0.5)) / count)
    starPositions.push(
      Math.sin(b) * Math.cos(a) * 2400,
      Math.cos(b) * 2400,
      Math.sin(b) * Math.sin(a) * 2400,
    )
  }
  const stars = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(starPositions, 3)),
    new T.ShaderMaterial({
      uniforms: { time: { value: 0 }, fade: { value: 1 } },
      vertexShader: `
        uniform float time;
        varying float light;
        void main(){
          float seed=fract(sin(float(gl_VertexID)*35.13)*43758.54);
          light=.41+.22*sin(time*1.6+seed*55.)+.44*seed;
          gl_PointSize=1.75+pow(seed,12.)*4.5;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }
      `,
      fragmentShader: `
        uniform float fade;
        varying float light;
        void main(){
          float falloff=1.-smoothstep(.04,.5,length(gl_PointCoord-.5));
          gl_FragColor=vec4(.74,.91,1.,falloff*light*fade);
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  )
  group.add(stars)
  return {
    attachProbe: orbit.attach,
    noise: clouds.noise,
    animate(progress: number, time = 0, aspect = 1, night = 0, air = 0, dusk = 0, wind = 1) {
      const scale = planetScale(aspect)
      group.scale.setScalar(scale)
      // The whole island, including the original sea and bathymetry, is
      // attached to this pole. The low-poly shelf sits above the deep ocean.
      group.position.y = -globeRadius * scale - seaOffset
      orbitalLight.intensity = 1.6 * (1 - air)
      oceanMaterial.uniforms.localWater.value = T.MathUtils.smootherstep(progress, 0.5, 0.58)
      oceanMaterial.uniforms.time.value = time
      oceanMaterial.uniforms.air.value = air
      oceanMaterial.uniforms.daylight.value = 1 - night
      oceanMaterial.uniforms.dusk.value = dusk
      atmosphereMaterial.uniforms.fade.value = (1 - air) ** 2
      atmosphere.visible = air < 1
      stars.material.uniforms.fade.value = 1 - air
      stars.material.uniforms.time.value = time
      stars.visible = air < 1
      orbit(progress, time, aspect)
      const mist = arrivalAtmosphere(progress)
      clouds.animate(time, night * air, wind, dusk * air, aspect, mist)
      // Once landed the local water fills the entire fog range. Leave the
      // scene lights in place so materials keep their compiled programs.
      group.visible = progress < 1
      return mist
    },
  }
}
