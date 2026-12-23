import { MathUtils } from 'three'

// Keep the established rhythm of the breaking cloud. These values modulate
// light in the atmosphere, never visibility of the terrain or the island.
export function arrivalAtmosphere(progress: number) {
  const entering = MathUtils.smoothstep(progress, 0.57, 0.63)
  const clearing = MathUtils.smoothstep(progress, 0.72, 1)
  return {
    cover: entering * (1 - clearing),
    clearing,
    travel: MathUtils.smoothstep(progress, 0.43, 1),
  }
}

// Keep the original billow motion and uneven centre-out edge, with a thin
// window through the mist so the viewer can still follow the moving coast.
export const clearingLight = `
  uniform float cover, clearing, travel, aspect;
  varying vec4 clipPoint;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(cell), hash(cell + vec2(1., 0.)), f.x),
      mix(hash(cell + vec2(0., 1.)), hash(cell + vec2(1., 1.)), f.x), f.y);
  }
  float billow(vec2 p) {
    return noise(p) * .55 + noise(p * 2.03 + 7.) * .3 + noise(p * 4.1) * .15;
  }
  vec4 wisps() {
    if(travel<=0.)return vec4(0.);
    vec2 p=clipPoint.xy/clipPoint.w*.5*vec2(aspect,1.);
    vec2 flow=p*mix(5.5,2.,travel)+vec2(travel*1.4,-travel*2.3);
    float cloud=billow(flow);
    float detail=billow(flow*1.6+vec2(9.,travel));
    float edge=length(p)/max(1.,aspect*.55);
    float opening=clearing*1.7-edge*.45;
    float strands=smoothstep(opening-.16,opening+.19,cloud);
    float aperture=(1.-smoothstep(.035,.52,edge))*smoothstep(.14,.67,travel);
    float alpha=strands*(1.-smoothstep(.8,1.,clearing));
    float eddies=smoothstep(.16,.7,cloud);
    float trailing=mix(.36+.49*eddies,.97,cover);
    alpha*=smoothstep(.003,.092,travel)*trailing*(1.-aperture*.78);
    vec3 tint=mix(vec3(.82,.918,.848),vec3(.202,.31,.434),night*.65);
    float shading=.55+cloud*.5+detail*.15;
    float depth=.33+.78*cloud+.24*detail;
    return vec4(tint*mix(depth,shading,smoothstep(.28,.54,travel)),alpha);
  }
`
