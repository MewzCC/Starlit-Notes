import * as T from 'three'
import { lightMapUV } from './groundLight'

// Shared by the colour and shadow passes. UV.x controls bend from the root,
// UV.y adds flutter to the crown, fabric or tip, never the pinned edge.
const motion = `
  #include <begin_vertex>
  #ifdef FLUKES
    transformed.y += uv.x * sin(windTime*5.57+modelMatrix[3].z*.21)*.54;
  #elif defined(WINGS)
    transformed.y += uv.x * (.09+.391*sin(windTime*4.72 + modelMatrix[3].x*.39));
  #else
    mat4 placement = modelMatrix;
    #ifdef USE_INSTANCING
      placement = modelMatrix * instanceMatrix;
    #endif
    vec3 p = (placement*vec4(position,1.)).xyz;
    float a = p.x*.154+p.z*.168;
    float phase = a - windTime*2.19;
    float gust = .419 + .439*sin(phase) + .124*sin(phase*2.32-p.y*.17);
    float flutter = sin(4.7*windTime - p.x*1.034 - p.y*1.47 - p.z*.914);
    float weight = uv.x * windForce;
    #ifdef CLOTH
      transformed += vec3(-.058, .094*flutter, .37*gust+.263*flutter*uv.y) * weight;
    #else
      vec3 drift = vec3(.49*gust,.059*flutter*uv.y-.032*gust,.176*gust+.145*flutter*uv.y);
      // Linked trees are randomly rotated and uniformly scaled in the .blend.
      // Express one world-space wind vector in each plant's local coordinates.
      mat3 basis = mat3(placement);
      transformed += weight * (drift * basis) / max(.02,length(basis[0]));
    #endif
  #endif
`

export function islandWeather(map: T.Texture) {
  const festival = { value: 0 },
    snow = { value: 0 },
    rain = { value: 0 }
  const field = { value: map },
    night = { value: 0 }
  const vanPose = { value: new T.Vector4() }
  const tiresY = { value: 0 }
  const windTime = { value: 0 }
  const windForce = { value: 1 }
  const cutaway = { value: new T.Vector4() }
  const compiled = new Set<string>()
  const shadows = new Map<string, T.MeshDepthMaterial>()
  const bendable = new Set(['dolphin', 'wing', 'herb', 'canopy', 'sail', 'flag'])
  const terrain = new Set(['grass', 'street', 'sand', 'rock', 'deck'])
  const solid = new Set(['wood', 'canopy', 'enamel', 'glass', 'paint', 'light', 'flag'])
  const patch = (
    material: T.MeshStandardMaterial | T.MeshDepthMaterial,
    finish: string,
    depth: boolean,
  ) => {
    const flex = bendable.has(finish)
    const ground = terrain.has(finish)
    const fade = solid.has(finish)
    const glass = finish === 'glass' || finish === 'windscreen'
    if (!flex && !ground && !fade && !glass && finish !== 'cascade') return
    material.customProgramCacheKey = () => finish + (depth ? '-shadow' : '-paint')
    material.onBeforeCompile = (shader) => {
      shader.uniforms.windTime = windTime
      shader.uniforms.windForce = windForce
      const define =
        finish === 'dolphin'
          ? '#define FLUKES'
          : finish === 'wing'
            ? '#define WINGS'
            : finish === 'flag' || finish === 'sail'
              ? '#define CLOTH'
              : ''
      shader.vertexShader = define + '\nuniform float windTime,windForce;\n' + shader.vertexShader
      if (flex) {
        if (!depth) compiled.add(finish)
        shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', motion)
      }
      if (depth) return
      if (finish === 'cascade') {
        shader.vertexShader =
          'varying vec2 flowUv;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
          #include <begin_vertex>
          flowUv=uv;
          transformed.y+=.041*sin(windTime*4.37+position.z*2.43+position.x*1.41);
        `,
          )
        shader.fragmentShader =
          `varying vec2 flowUv;
           uniform float windTime;
           float fleck(vec2 cell){
             vec3 p=fract(cell.xyx*vec3(.1031,.1237,.0973));
             p+=dot(p,p.yzx+31.97);
             return fract((p.x+p.y)*p.z);
           }
           float streaks(vec2 point){
             vec2 cell=floor(point), t=fract(point);
             t=t*t*(3.-2.*t);
             return mix(mix(fleck(cell),fleck(cell+vec2(1.,0.)),t.x),
                  mix(fleck(cell+vec2(0.,1.)),fleck(cell+1.),t.x),t.y);
           }
           ` +
          shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          // UV.x increases linearly with time of flight. The curved mesh
          // stretches these moving streaks vertically as the stream accelerates.
          if(flowUv.x>0.){
            float phase=flowUv.x-.823*windTime;
            float x=flowUv.y+.022*sin(phase*11.+flowUv.y*13.);
            float threads=streaks(vec2(x*4.25,phase*2.16));
            float glints=streaks(vec2(x*12.6,phase*4.87+.183*windTime));
            float froth=smoothstep(.35,.815,threads*.63+glints*.37);
            float lip=1.-smoothstep(.018,.181,abs(fract(flowUv.x-.5)-.5));
            vec3 tint=mix(vec3(.013,.486,.626),diffuseColor.rgb,.473);
            diffuseColor.rgb=mix(tint,vec3(.918,1.16,1.1),.68*froth+.315*lip);
          }
          totalEmissiveRadiance+=diffuseColor.rgb*.169;
        `,
          )
        return
      }
      if (glass) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
          #include <emissivemap_fragment>
          vec3 r=reflect(-normalize(vViewPosition), normal);
          vec3 reflected=normalize(r*mat3(viewMatrix));
          float sky=smoothstep(-.12,.46,reflected.y);
          float gleam=smoothstep(.781,.995,cos(reflected.x*14.+reflected.y*19.));
          float frost=1.-dot(normal,normalize(vViewPosition));
          totalEmissiveRadiance+=vec3(.087,.213,.271)*(.21+.42*sky+.36*gleam+frost*.428);
        `,
        )
      }
      if (ground || ['canopy', 'herb', 'enamel', 'paint'].includes(finish)) {
        Object.assign(shader.uniforms, { festival, snow, rain })
        const leaves = finish === 'canopy' || finish === 'herb'
        const streets = finish === 'street'
        const meadow = finish === 'grass' || finish === 'sand'
        shader.fragmentShader =
          'uniform float festival,snow,rain;\n' +
          shader.fragmentShader.replace(
            '#include <normal_fragment_maps>',
            `
          #include <normal_fragment_maps>
          if(festival>0.5 || snow>0. || rain>0.){
            float up = (normal*mat3(viewMatrix)).y;
            float cover = ${streets ? '.51' : meadow ? '.98' : leaves ? '.40+.59*smoothstep(-.2,.58,up)' : '.94*smoothstep(.28,.75,up)'};
            vec3 basePaint=diffuseColor.rgb;
            if(festival==2.){
              vec3 lacquer=${streets ? 'vec3(.48,.014,.025)' : meadow ? 'vec3(.98,.51,.10)' : 'mix(vec3(.98,.021,.01),vec3(1.,.47,.008),smoothstep(.15,.59,basePaint.g))'};
              diffuseColor.rgb=mix(basePaint,lacquer,cover*${meadow ? '.54' : '.96'});
            } else if(festival==3.){
              vec3 icing=${streets ? 'vec3(.47,.20,.62)' : meadow ? 'vec3(1.,.52,.70)' : 'mix(vec3(1.,.075,.38),vec3(.03,.91,.94),smoothstep(.18,.42,basePaint.g))'};
              diffuseColor.rgb=mix(basePaint,icing,cover*.91);
            }
            if(rain>0.){
              diffuseColor.rgb*=mix(vec3(1.),vec3(.31,.45,.59),rain);
              roughnessFactor=mix(roughnessFactor,.14,rain*max(0.,up));
            }
            if(snow>0.){
              vec2 p=${finish === 'herb' ? 'vec2(0.)' : 'driftPoint.xz'};
              float patchiness=.5+.19*sin(.51*p.x+.31*p.y)+.16*sin(.73*p.y)+.09*sin(dot(p,vec2(2.1,1.3)))+.06*cos(p.x*6.);
              float edge=patchiness*.64+${streets ? '.24' : '.04'};
              float accumulation=smoothstep(edge-.09,edge+.11,snow);
              float depth=accumulation*${streets ? '.67' : meadow ? '1.' : leaves ? '.56+.44*smoothstep(-.35,.55,up)' : '.99*smoothstep(.12,.72,up)'};
              diffuseColor.rgb=mix(diffuseColor.rgb,${streets ? 'vec3(.51,.67,.82)' : 'vec3(.83,.95,1.)'},depth);
              totalEmissiveRadiance+=vec3(.04,.065,.1)*depth;
              roughnessFactor=mix(roughnessFactor,.94,depth);
            }
          }`,
          )
      }
      if (!ground && !fade) return
      if (!ground) shader.uniforms.cutaway = cutaway
      shader.vertexShader =
        'varying vec3 driftPoint;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        #include <project_vertex>
        vec4 localPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          localPoint=instanceMatrix*localPoint;
        #endif
        driftPoint=(modelMatrix*localPoint).xyz;
      `,
        )
      shader.fragmentShader =
        'uniform float windTime; uniform vec4 cutaway; varying vec3 driftPoint;\n' +
        shader.fragmentShader
      if (ground) {
        Object.assign(shader.uniforms, { field, night, vanPose, tiresY })
        shader.fragmentShader =
          'uniform sampler2D field; uniform float night,tiresY; uniform vec4 vanPose;\n' +
          shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          vec2 q=driftPoint.xz*.087-vec2(.053,.034)*windTime;
          float clouds=sin(q.x+sin(1.53*q.y))+sin(q.y+.41*cos(2.7*q.x));
          vec2 mapLight=texture2D(field,${lightMapUV('driftPoint')}).rg;
          diffuseColor.rgb*=1.-.15*smoothstep(.273,1.79,clouds);
          diffuseColor.rgb*=1.-mapLight.r*.46;
          float nearGround=1.-smoothstep(.55,3.63,driftPoint.y);
          totalEmissiveRadiance+=vec3(.493,.212,.049)*mapLight.g*night*nearGround;
          // The tire patches follow the vehicle over kerbs and fade on a jump.
          vec2 delta=driftPoint.xz-vanPose.xy;
          vec2 at=abs(vec2(dot(delta,vec2(vanPose.w,-vanPose.z)),dot(delta,vanPose.zw)));
          float tire=1.-smoothstep(.08,.33,length((at-vec2(.84,.91))*vec2(1.,.737)));
          float cab=1.-smoothstep(.01,.714,length(max(at-vec2(.604,1.089),0.)));
          float weight=1.-smoothstep(.115,.786,abs(tiresY-driftPoint.y));
          diffuseColor.rgb*=1.-(.57*cab+.36*tire)*weight;
        `,
          )
      } else {
        // Only remove obstructions directly between the camera and its subject.
        // Dithering preserves depth/order and leaves the real tree shadow intact.
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `
          #include <clipping_planes_fragment>
          if(cutaway.w>.001){
            vec3 ray=cameraPosition-cutaway.xyz;
            vec3 fromCar=driftPoint-cutaway.xyz;
            float len=max(.001,length(ray));
            vec3 dir=ray/len;
            float depth=dot(dir,fromCar);
            if(depth>.41 && depth<len){
              float farFade=smoothstep(.41,1.65,depth);
              float width=1.-smoothstep(1.89,2.98,length(fromCar-depth*dir));
              float dither=fract(52.982*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
              if(dither<farFade*width*cutaway.w)discard;
            }
          }
        `,
        )
      }
    }
  }
  const surface = (finish: string) => {
    const double = ['sail', 'wing', 'flag', 'canopy', 'herb', 'enamel', 'cascade'].includes(finish)
    const material = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness:
        finish === 'glass' || finish === 'dolphin'
          ? 0.24
          : finish === 'paint' || finish === 'car'
            ? 0.376
            : finish === 'resident'
              ? 0.59
              : 0.845,
      metalness: finish === 'paint' || finish === 'car' ? 0.093 : 0,
      side: double ? T.DoubleSide : T.FrontSide,
    })
    material.name = finish
    patch(material, finish, false)
    if (bendable.has(finish) && !shadows.has(finish)) {
      const depth = new T.MeshDepthMaterial({
        depthPacking: T.RGBADepthPacking,
        side: T.DoubleSide,
      })
      patch(depth, finish, true)
      shadows.set(finish, depth)
    }
    return material
  }
  const update = (time: number, breeze: number, darkness: number) => {
    night.value = darkness
    windTime.value = time
    windForce.value = breeze * (1 + 0.16 * Math.sin(time * 0.486))
  }
  const clearView = (van: T.Vector3, yaw: number, driving: boolean, subject?: T.Vector3) => {
    tiresY.value = van.y - 0.063
    vanPose.value.set(van.x, van.z, Math.sin(yaw), Math.cos(yaw))
    if (subject) cutaway.value.set(subject.x, subject.y, subject.z, 1)
    else cutaway.value.set(van.x, van.y + 0.93, van.z, driving ? 1 : 0)
  }
  return {
    surface,
    festival,
    snow,
    rain,
    shadows,
    update,
    clearView,
    telemetry: () => ({
      windTime: windTime.value,
      windForce: windForce.value,
      windSample: Math.sin(windTime.value * 2.19) * windForce.value * 0.21,
      windCompiled: compiled.has('herb'),
      treeWind: windTime.value,
      treeWindCompiled: compiled.has('canopy'),
      sails: compiled.has('sail'),
      flags: compiled.has('flag'),
    }),
  }
}

export function buildMotes(scene: T.Scene, trees: T.Vector3[]) {
  // Deterministic local orbits keep petals and fireflies near their trees.
  const positions = new Float32Array(trees.length * 9 * 3)
  const geometry = new T.BufferGeometry()
  const attribute = new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', attribute)
  const material = new T.PointsMaterial({
    size: 0.136,
    color: '#ffd1bf',
    opacity: 0.89,
    transparent: true,
    depthWrite: false,
  })
  const swarm = new T.Points(geometry, material)
  swarm.frustumCulled = false
  scene.add(swarm)
  return (seconds: number, night: number, breeze: number) => {
    material.color.set(night > 0.5 ? '#ffe267' : '#ffc2bb')
    material.size = night > 0.5 ? 0.105 : 0.141
    material.blending = night > 0.5 ? T.AdditiveBlending : T.NormalBlending
    for (let i = 0; i < positions.length / 3; i++) {
      const p = trees[i % trees.length]
      const a = seconds * 0.689 + i * 2.334
      const v = (seconds * (0.176 + 0.029 * Math.cos(i)) + i * 0.771) % 1
      const drift = night > 0.5 ? 1 : Math.min(4, 4 * breeze * v)
      positions[i * 3] = p.x + Math.sin(a) * 1.1 + 2.13 * Math.sin(i * 4.86) + drift
      positions[i * 3 + 1] =
        p.y + (night > 0.5 ? 1.57 + 0.851 * Math.sin(a * 1.41) : (1 - v) * 4.07 + 0.19)
      positions[i * 3 + 2] = p.z + 1.27 * Math.cos(a) + Math.cos(i * 4.212) * 2.486 + drift * 0.43
    }
    attribute.needsUpdate = true
  }
}

/** Small drops and a veil of mist emerging from each impact line in the model. */
export function buildSpray(cascade: T.Mesh) {
  const pools = cascade.userData.spray as number[]
  const points: number[] = [],
    drop: number[] = []
  for (let i = 0; i < pools.length; i += 4) {
    for (let j = 0; j < 68; j++) {
      const s = j + i * 68
      const mist = j % 5 === 0
      const width = pools[i + 3]
      points.push(
        pools[i] + width * 0.861 * Math.sin(7.201 * s),
        pools[i + 1] + 0.162,
        pools[i + 2] + 0.41 * Math.cos(s * 3.151),
      )
      drop.push(s * 0.271, Math.sin(s * 17), 0.49 + 0.42 * Math.sin(s * 1.734), Number(mist))
    }
  }
  const g = new T.InstancedBufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  )
  g.setIndex([0, 1, 2, 2, 3, 0])
  g.setAttribute('base', new T.InstancedBufferAttribute(new Float32Array(points), 3))
  g.setAttribute('drop', new T.InstancedBufferAttribute(new Float32Array(drop), 4))
  g.instanceCount = points.length / 3
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 4, 8), 13)
  const uniforms = { clockSec: { value: 0 }, breeze: { value: 0 }, day: { value: 1 } }
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      attribute vec3 base;
      attribute vec4 drop;
      varying vec2 delta;
      varying float mist, alpha;
      uniform float clockSec,breeze;
      void main(){
        mist=drop.w;
        float life=fract(drop.x+clockSec*(.8+.642*drop.z)*(1.-.54*mist));
        vec3 p=base;
        p.y+=mix(life*(1.-life)*(.56+3.151*drop.z),life*1.59,mist);
        p.x+=life*(drop.y*.8-breeze*(.146+mist*.974));
        p.z+=life*(.673+drop.z*1.13);
        vec4 at=modelViewMatrix*vec4(p,1.);
        delta=position.xy;
        at.xy+=position.xy*mix(.027+.067*drop.z,.671+life*.61,mist);
        alpha=sin(life*3.14159)*mix(.913,.249,mist);
        gl_Position=projectionMatrix*at;
      }
    `,
    fragmentShader: `
      varying vec2 delta;
      varying float mist, alpha;
      uniform float day;
      void main(){
        float inner=mix(.381,.0,mist);
        float fade=1.-smoothstep(inner,1.,dot(delta,delta));
        gl_FragColor=vec4(mix(vec3(.094,.323,.442),vec3(.93,1.22,1.19),day),alpha*fade*fade);
        #include <colorspace_fragment>
      }
    `,
  })
  const spray = new T.Mesh(g, m)
  cascade.add(spray)
  return (time: number, breeze: number, daylight: number) => {
    uniforms.clockSec.value = time
    uniforms.breeze.value = breeze
    uniforms.day.value = daylight
  }
}
