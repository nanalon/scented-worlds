// ACCORD — one material language for everything: porcelain, glaze, clay, glass, membranes.
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 }, uBreath: { value: 0 }, uUnder: { value: 0 }, uCurrent: { value: 1 }, uCT: { value: 0 }, uSurfY: { value: 1e5 },
  uRing: { value: new THREE.Vector4(0, 0, -99, 0) },          // frankincense: a ring of resin light spreading on the floor (x, z, start time, scale)
  uRingCol: { value: new THREE.Color('#e0a052') },
  uCausticCol: { value: new THREE.Color(0.8, 0.95, 0.9) },
};

export const GLSL = /* glsl */`
float h31(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y), f.z); }
vec2 h22(vec2 p){ p = vec2(dot(p,vec2(127.1,311.7)), dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
float cellEdge(vec2 p, float t){ vec2 i=floor(p), f=fract(p); float d1=8.0, d2=8.0;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=h22(i+g); o=0.5+0.42*sin(t+6.2831*o);
    float d=length(g+o-f); if(d<d1){ d2=d1; d1=d; } else if(d<d2){ d2=d; } }
  return d2-d1; }
float caustic(vec2 p, float t){
  p += 0.35*vec2(sin(p.y*0.7 + t*0.4), cos(p.x*0.6 - t*0.35));
  float a = cellEdge(p*0.5, t*0.6), b = cellEdge(p*0.83 + vec2(3.1,1.7), -t*0.5);
  float ca = pow(1.0-smoothstep(0.0,0.32,a),2.2), cb = pow(1.0-smoothstep(0.0,0.26,b),2.2);
  return ca*cb*1.6 + (ca+cb)*0.18; }
float crackle(vec3 p){ vec3 i=floor(p), f=fract(p); float d1=8.0, d2=8.0;
  for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec3 g=vec3(float(x),float(y),float(z));
    vec3 o = vec3(h31(i+g), h31(i+g+17.1), h31(i+g+31.7)); float d=length(g+o-f); if(d<d1){ d2=d1; d1=d; } else if(d<d2){ d2=d; } }
  return d2-d1; }
`;

// patch a MeshPhysicalMaterial. o: sway, mode (1 grows up, -1 hangs), grain, grainScale, caustic, trans, crackle, crackScale, org (instanced organism attributes)
export function patch(mat, o = {}) {
  const u = mat.userData.u = {
    uSway: { value: o.sway ?? 0 }, uMode: { value: o.mode ?? 1 }, uGrain: { value: o.grain ?? 0 }, uGrainScale: { value: o.grainScale ?? 40 },
    uCaustic: { value: o.caustic ?? 0.7 }, uTrans: { value: o.trans ?? 0 }, uCrackle: { value: o.crackle ?? 0 }, uCrackScale: { value: o.crackScale ?? 6 },
    uFloorRing: { value: o.floorRing ? 1 : 0 },
  };
  if (o.org) mat.defines = { ...(mat.defines || {}), ORG: 1 };
  mat.onBeforeCompile = function (sh) {
    Object.assign(sh.uniforms, U, this.userData.u);
    sh.vertexShader = `uniform float uTime, uBreath, uSway, uMode, uCurrent, uCT;
      varying vec3 vW; varying vec3 vO; varying float vPulse; varying vec3 vPC;
      #ifdef ORG
      attribute float aPulse; attribute vec3 aPC; attribute float aGrow; attribute float aPhase;
      #endif
      ` + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vO = transformed; vPulse = 0.0; vPC = vec3(0.0); float ph = 0.0;
        #ifdef ORG
          transformed *= aGrow; vPulse = aPulse; vPC = aPC; ph = aPhase*6.2831;
        #endif
        float hh = max(transformed.y*uMode, 0.0);
        float sw = uSway*hh*hh*(1.0 + 0.5*uBreath + 1.5*vPulse)*uCurrent;
        float tt = uCT;
        transformed.x += sin(tt*0.55 + ph + transformed.y*0.7)*sw;
        transformed.z += cos(tt*0.43 + ph*1.3 + transformed.y*0.5)*sw*0.8;
        transformed += objectNormal*(vPulse*0.014 + uBreath*0.004)*(0.3 + hh);`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wpp = vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          wpp = instanceMatrix*wpp;
        #endif
        vW = (modelMatrix*wpp).xyz;`);
    sh.fragmentShader = `uniform mat4 modelMatrix; uniform float uTime, uBreath, uUnder, uGrain, uGrainScale, uCaustic, uTrans, uCrackle, uCrackScale, uFloorRing;
      uniform vec4 uRing; uniform vec3 uRingCol, uCausticCol; uniform float uSurfY;
      varying vec3 vW; varying vec3 vO; varying float vPulse; varying vec3 vPC;
      ` + GLSL + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uCrackle > 0.0) {
          float ck = crackle(vO*uCrackScale), ck2 = crackle(vO*uCrackScale*2.7 + 4.0);
          diffuseColor.rgb *= 1.0 - uCrackle*(1.0-smoothstep(0.0,0.035,ck)) - uCrackle*0.5*(1.0-smoothstep(0.0,0.03,ck2));
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (uGrain > 0.0) {
          vec3 p = vO*uGrainScale; float e = 0.15; float n0 = vnoise(p) + 0.5*vnoise(p*2.7);
          vec3 g = vec3(vnoise(p+vec3(e,0,0)) + 0.5*vnoise((p+vec3(e,0,0))*2.7) - n0,
                        vnoise(p+vec3(0,e,0)) + 0.5*vnoise((p+vec3(0,e,0))*2.7) - n0,
                        vnoise(p+vec3(0,0,e)) + 0.5*vnoise((p+vec3(0,0,e))*2.7) - n0)/e;
          normal = normalize(normal - uGrain*0.12*(mat3(viewMatrix)*(mat3(modelMatrix)*g)));
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 wn = normalize(transpose(mat3(viewMatrix))*normal);
          float cst = caustic(vW.xz*0.33, uTime*0.9)*smoothstep(-0.1, 0.9, wn.y)*uCaustic*uUnder*clamp(exp(-(uSurfY - vW.y)*0.006), 0.15, 1.0);
          totalEmissiveRadiance += diffuseColor.rgb*cst*uCausticCol;
          totalEmissiveRadiance += diffuseColor.rgb*uTrans*(0.55 + 0.45*wn.y)*(0.8 + 0.5*uBreath);
          float fl = 0.35 + 0.65*smoothstep(0.2, 1.0, vnoise(vO*9.0 + uTime*1.2));
          float rimv = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.4);
          totalEmissiveRadiance += vPC*vPulse*(0.06 + 1.1*rimv)*fl + diffuseColor.rgb*vPulse*0.12;
          if (uFloorRing > 0.0 && uRing.w > 0.0) {
            float age = uTime - uRing.z; float r = length(vW.xz - uRing.xy);
            float front = age*2.2*uRing.w;
            float ring = exp(-pow((r - front)/(0.6 + age*0.25), 2.0))*exp(-age*0.22) + 0.35*exp(-r*0.18)*exp(-age*0.08)*smoothstep(0.0, 1.0, age);
            totalEmissiveRadiance += uRingCol*ring*(0.55 + 0.45*vnoise(vec3(vW.xz*0.8, uTime)));
          }
        }`);
  };
  mat.customProgramCacheKey = () => 'accord|' + (o.org ? 'org' : '') + (o.key || '');
  return mat;
}

// glass cell membrane (peppermint) & other glowing translucent bodies: cheap fresnel shader, no transmission pass
export function membrane(color, { alpha = 0.55, core = 0.4, inst = true } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.FrontSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uCol: { value: new THREE.Color(color) }, uAlpha: { value: alpha }, uCore: { value: core } }]),
    vertexShader: `#include <common>
      #include <fog_pars_vertex>
      attribute float aPulse; varying vec3 vN; varying vec3 vV; varying float vP; varying vec3 vL;
      void main(){ vec3 transformed = position; vL = position;
        vec4 mvPosition = modelViewMatrix * ${inst ? 'instanceMatrix *' : ''} vec4(transformed,1.0);
        vN = normalize(normalMatrix * mat3(${inst ? 'instanceMatrix' : 'mat4(1.0)'}) * normal); vV = normalize(-mvPosition.xyz); vP = aPulse;
        gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      uniform vec3 uCol; uniform float uAlpha, uCore; varying vec3 vN; varying vec3 vV; varying float vP; varying vec3 vL;
      void main(){ float f = 1.0 - abs(dot(normalize(vN), vV)); float rim = pow(f, 2.2);
        float nucleus = smoothstep(0.55, 0.0, length(vL - vec3(0.18,0.12,0.1)))*uCore;
        vec3 c = uCol*(0.35 + 1.4*rim + 0.6*nucleus) + vec3(1.0)*pow(f,6.0)*0.6 + uCol*vP*1.6;
        gl_FragColor = vec4(c, clamp(uAlpha*(0.12 + rim*0.9 + nucleus*0.5) + vP*0.3, 0.0, 1.0));
        #include <fog_fragment>
      }`,
  });
}
