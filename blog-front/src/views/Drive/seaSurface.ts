// The cartographic ocean and the local tide share the same colour and wave
// field along the tangent patch. Derive the surface from their world position,
// so a ray lands on the same water as it travels in from orbit.
export const coastalWater = `
  float basinNoise(vec3 point){
    vec3 p=fract(point * .1031);
    p+=dot(p,p.yzx+31.32);
    return fract((p.x+p.y)*p.z);
  }
  float basinDepth(vec2 v){
    vec2 i=floor(v);
    vec2 f=fract(v);f=f*f*(3.-2.*f);
    vec3 p=vec3(i,13.);
    return mix(mix(basinNoise(p),basinNoise(p+vec3(1.,0.,0.)),f.x),
        mix(basinNoise(p+vec3(0.,1.,0.)),basinNoise(p+vec3(1.,1.,0.)),f.x),f.y);
  }
  vec3 basin(vec2 v,float day,float dusk){
    float channel=basinDepth(v*.004)+.29*basinDepth(v*.016);
    vec3 surface=mix(vec3(.004,.026,.091), vec3(.003,.217,.342),day);
    surface=mix(surface,vec3(.002,.157,.276)*(.143+.857*day),smoothstep(.28,.84,channel));
    return surface+vec3(.099,.039,.029)*dusk;
  }
`

// The tangent patch always spans the archipelago. Turn its far vertices
// down to follow the globe; the seam stays several hundred metres offshore.
export const tideBend = `
  float arcDrop(vec2 p, float r) {
    float d=length(p);
    float h=dot(p,p)/(r+sqrt(max(0.,r*r-dot(p,p))));
    return smoothstep(156.,385.,d)*h;
  }
`
