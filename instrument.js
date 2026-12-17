// ACCORD — the instrument. Real size, in metres; the origin is the inner bottom of the bowl.
// Slip-cast porcelain chalice (glossy inside, satin outside), polished steel rail along the back of the rim,
// seven slim glass bottles clipped to it by brass collars, each with a silicone bulb, a dial and a clear glass elbow
// into the rail; seven nozzles over the water; a brass grille and the MIX point in the foot; an LED ring under the rim.
import * as THREE from 'three';
import { OILS, PETALS } from './data.js';
import { patch, U, GLSL } from './shaders.js';
import { drawTicket } from './firstperson.js';

export const R = 0.30, DEPTH = 0.075, WATER = 0.04;
export const yIn = (r) => { const u = Math.min(r / R, 1); return DEPTH * (0.55 * u * u + 0.45 * Math.pow(u, 8)); };
export const R_WATER = (() => { let lo = 0, hi = R; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (yIn(m) < WATER) lo = m; else hi = m; } return lo; })();
const RAIL_R = 0.318, RAIL_Y = 0.104, BOTTLE_R = 0.368, BOTTLE_Y = 0.012;
const ang = (i) => THREE.MathUtils.degToRad(-72 + i * 24);           // around the back (−z)
const polar = (r, a, y) => new THREE.Vector3(Math.sin(a) * r, y, -Math.cos(a) * r);

export function buildInstrument(renderer) {
  const g = new THREE.Group(); g.name = 'chalice';
  const P = THREE.MeshPhysicalMaterial;
  const porcelainIn = patch(new P({ color: 0xe4e1da, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.04, sheen: 0.2, sheenColor: 0xffffff, side: THREE.DoubleSide }),
    { crackle: 0.1, crackScale: 55, caustic: 1.15, floorRing: true, key: 'bowlIn', trans: 0.02 });
  const porcelainOut = patch(new P({ color: 0xdedad2, roughness: 0.45, sheen: 0.4, sheenRoughness: 0.5, sheenColor: 0xffffff }), { key: 'bowlOut', trans: 0.02, caustic: 0.3 });
  const steel = new P({ color: 0xe9ecef, metalness: 1, roughness: 0.07, envMapIntensity: 1.4 });
  const brass = new P({ color: 0xd6a85c, metalness: 1, roughness: 0.22 });
  const glass = new P({ color: 0xffffff, roughness: 0.04, transmission: 1, thickness: 0.004, ior: 1.47, metalness: 0, transparent: true, opacity: 1, specularIntensity: 1, envMapIntensity: 1.2 });
  const frosted = new P({ color: 0xf6f8f7, roughness: 0.35, transmission: 1, thickness: 0.01, ior: 1.47, transparent: true });
  const silicone = new P({ color: 0x3a3532, roughness: 0.6, sheen: 0.5, sheenColor: 0x9a8f86 });
  const porcelainNeck = new P({ color: 0xf2efe9, roughness: 0.25, clearcoat: 0.8 });

  // ---- bowl: inner glaze (becomes the floor of the world), lip, satin outside
  const N = 160, inner = [], outer = [];
  for (let i = 0; i <= N; i++) { const r = R * Math.pow(i / N, 0.75); inner.push(new THREE.Vector2(Math.max(r, 0.0001), yIn(r))); }
  for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; inner.push(new THREE.Vector2(R + 0.0045 + Math.cos(Math.PI - a) * 0.0045, DEPTH + Math.sin(a) * 0.0045)); }
  const innerGeo = new THREE.LatheGeometry(inner, 220);
  for (let i = 0; i <= 80; i++) { const t = i / 80, r = R + 0.009 - t * (R + 0.009 - 0.07); const yy = DEPTH * (0.55 * Math.pow(r / (R + 0.009), 2) + 0.45 * Math.pow(r / (R + 0.009), 8)) - 0.011 - 0.012 * t * t; outer.push(new THREE.Vector2(r, yy)); }
  const outerGeo = new THREE.LatheGeometry(outer, 180);
  const bowlIn = new THREE.Mesh(innerGeo, porcelainIn); bowlIn.name = 'bowlIn';
  const bowlOut = new THREE.Mesh(outerGeo, porcelainOut);
  bowlIn.receiveShadow = bowlOut.receiveShadow = true; bowlOut.castShadow = true;
  g.add(bowlIn, bowlOut);

  // ---- flared foot
  const fp = []; const fy0 = outer[outer.length - 1].y;
  const footCurve = [[0.07, fy0], [0.058, fy0 - 0.05], [0.05, fy0 - 0.12], [0.058, fy0 - 0.2], [0.1, fy0 - 0.27], [0.175, fy0 - 0.3], [0.19, -0.316], [0.186, -0.32], [0.15, -0.32]];
  const fc = new THREE.SplineCurve(footCurve.map(([x, y]) => new THREE.Vector2(x, y)));
  fc.getPoints(90).forEach((p) => fp.push(p));
  const foot = new THREE.Mesh(new THREE.LatheGeometry(fp, 160), porcelainOut); foot.castShadow = foot.receiveShadow = true; g.add(foot);
  // brass grille around the lower foot (speaker), drawn as fine slots
  {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 64; const x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 1024, 64); x.fillStyle = '#000'; for (let i = 0; i < 96; i++) x.fillRect(i * 10.66 + 3, 10, 4, 44);
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = THREE.RepeatWrapping;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.14, 0.018, 160, 1, true, -Math.PI * 0.4, Math.PI * 0.8),
      new P({ color: 0xc9994e, metalness: 1, roughness: 0.3, alphaMap: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
    band.position.y = fy0 - 0.268; band.userData.grille = true; g.add(band);
    const rim1 = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.0016, 8, 120, Math.PI * 0.9), brass); rim1.rotation.x = Math.PI / 2; rim1.rotation.z = -Math.PI * 0.95; rim1.position.y = fy0 - 0.255;
  }
  // MIX point: a brass disc on the front of the foot
  const mix = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.004, 48), brass); disc.rotation.x = Math.PI / 2;
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.0 });
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.016, 0.0185, 64), ringMat);
  halo.position.z = 0.0025; mix.add(disc, halo);
  mix.position.set(0, fy0 - 0.16, 0.058); mix.rotation.x = -0.05; g.add(mix);
  disc.userData.action = 'mix'; mix.userData.halo = ringMat;

  // ---- LED ring under the rim (breathing light)
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
  const led = new THREE.Mesh(new THREE.TorusGeometry(R + 0.004, 0.0022, 10, 240), ledMat);
  led.rotation.x = Math.PI / 2; led.position.y = DEPTH - 0.016; g.add(led);

  // ---- water: the Faraday surface. Petals = note, rings = octave; drops leave ripples
  const ripples = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0));
  const waterU = {
    uTime: U.uTime, uBreath: U.uBreath, uTint: { value: new THREE.Color('#9fc4cc') }, uAmp: { value: 0.15 },
    uModes: { value: new Float32Array(14) },      // pairs: petals, weight
    uRip: { value: ripples }, uRW: { value: R_WATER }, uUnder: U.uUnder, uMix: { value: 0 }, uFogCol: { value: new THREE.Color() },
  };
  const water = new THREE.Mesh(new THREE.CircleGeometry(R_WATER, 220, 0), new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, uniforms: { ...waterU, envMap: { value: null } }, fog: false,
    vertexShader: 'varying vec3 vW; varying vec2 vP; void main(){ vP = position.xy; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: GLSL + `uniform float uTime, uBreath, uAmp, uRW, uUnder, uMix; uniform vec3 uTint, uFogCol; uniform float uModes[14]; uniform vec4 uRip[8];
      varying vec3 vW; varying vec2 vP;
      float field(vec2 p){
        float r = length(p)/uRW, th = atan(p.y, p.x), h = 0.0;
        for (int i = 0; i < 7; i++) { float n = uModes[i*2], w = uModes[i*2+1]; if (w <= 0.0) continue;
          h += w*cos(n*th + uTime*0.15*(float(i)+1.0))*sin(3.14159*r*(2.0 + n*0.5) - uTime*1.6)*(1.0 - r*r); }
        h *= uAmp*(0.6 + 0.8*uBreath);
        for (int i = 0; i < 8; i++) { float age = uTime - uRip[i].z; if (age < 0.0 || age > 4.0) continue;
          float d = length(p - uRip[i].xy); h += uRip[i].w*sin(d*260.0 - age*14.0)*exp(-pow((d - age*0.06)*40.0, 2.0))*exp(-age*0.9); }
        return h; }
      void main(){
        vec2 p = vP; float e = 0.0012;
        float h0 = field(p), hx = field(p + vec2(e,0.0)), hy = field(p + vec2(0.0,e));
        vec3 wn = normalize(vec3(-(hx-h0)/e*0.02, 1.0, (hy-h0)/e*0.02));
        vec3 V = normalize(cameraPosition - vW);
        if (cameraPosition.y < vW.y) {
          float c = caustic(vW.xz*0.06, uTime*0.4);
          float snell = smoothstep(0.35, 0.95, abs(V.y));
          vec3 col = mix(uTint*0.6, vec3(1.2,1.26,1.22), snell*0.8 + c*0.3);
          float dist = length(vW - cameraPosition);
          float k = exp(-pow(dist*0.009, 1.6));
          gl_FragColor = vec4(mix(uFogCol, col, k), 0.95); return;
        }
        float fres = 0.03 + 0.97*pow(1.0 - max(dot(wn, V), 0.0), 5.0);
        float rr = length(p)/uRW;
        vec3 deep = uTint*0.28, shallow = mix(uTint, vec3(0.9), 0.25)*0.85;
        vec3 col = mix(deep, shallow, smoothstep(0.1, 1.0, rr));
        vec3 Ld = normalize(vec3(-0.35, 1.0, 0.45));
        float spec = pow(max(dot(reflect(-V, wn), Ld), 0.0), 120.0);
        float lines = smoothstep(0.5, 1.0, abs(h0)/(uAmp*0.8 + 0.001));
        col += mix(uTint, vec3(1.0), 0.5)*lines*(0.25 + 0.6*uMix) + vec3(1.0)*spec*1.6;
        col = mix(col, vec3(0.8,0.82,0.84), clamp(fres, 0.0, 0.5));
        gl_FragColor = vec4(col, 0.94);
      }`,
  }));
  water.rotation.x = -Math.PI / 2; water.position.y = WATER; water.renderOrder = 3; g.add(water);

  // ---- rail
  const railPts = []; for (let i = 0; i <= 120; i++) { const a = THREE.MathUtils.degToRad(-84 + 168 * i / 120); railPts.push(polar(RAIL_R, a, RAIL_Y)); }
  const railCurve = new THREE.CatmullRomCurve3(railPts);
  const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 300, 0.0085, 24, false), steel); rail.castShadow = true; g.add(rail);
  for (const p of [railPts[0], railPts[railPts.length - 1]]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 24, 16), steel); cap.position.copy(p); g.add(cap); }

  // ---- seven bottles
  const bottleProf = [[0, 0], [0.0135, 0], [0.0162, 0.004], [0.0178, 0.03], [0.0172, 0.07], [0.014, 0.098], [0.0092, 0.12], [0.0078, 0.138]].map(([x, y]) => new THREE.Vector2(x, y));
  const bottleGeo = new THREE.LatheGeometry(new THREE.SplineCurve(bottleProf).getPoints(40), 48);
  const neckGeo = new THREE.LatheGeometry([[0.0078, 0], [0.0088, 0.004], [0.0088, 0.014], [0.0074, 0.018]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
  const bulbGeo = new THREE.LatheGeometry(new THREE.SplineCurve([[0.0072, 0], [0.0115, 0.012], [0.0118, 0.026], [0.008, 0.042], [0.0035, 0.048], [0.0001, 0.05]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(30), 40);
  const bottles = [];
  OILS.forEach((oil, i) => {
    const a = ang(i), base = polar(BOTTLE_R, a, BOTTLE_Y);
    const b = new THREE.Group(); b.position.copy(base); b.rotation.y = -a;
    const shell = new THREE.Mesh(bottleGeo, glass);
    const liquidMat = new P({ color: new THREE.Color(oil.color), roughness: 0.15, transmission: 0.55, thickness: 0.02, transparent: true, opacity: 0.92, emissive: new THREE.Color(oil.color), emissiveIntensity: 0.08 });
    const fill = 0.085;
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.0152, 0.0148, 1, 40), liquidMat); liquid.scale.y = fill; liquid.position.y = 0.004 + fill / 2;
    const meniscus = new THREE.Mesh(new THREE.TorusGeometry(0.0152, 0.0008, 6, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(oil.color).lerp(new THREE.Color(1, 1, 1), 0.4) }));
    meniscus.rotation.x = Math.PI / 2; meniscus.position.y = 0.004 + fill;
    const neck = new THREE.Mesh(neckGeo, porcelainNeck); neck.position.y = 0.138;
    const bulb = new THREE.Mesh(bulbGeo, silicone); bulb.position.y = 0.155;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.0172, 0.0026, 12, 48), brass); collar.rotation.x = Math.PI / 2; collar.position.y = RAIL_Y - BOTTLE_Y + 0.002;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, BOTTLE_R - RAIL_R - 0.012), brass); arm.position.set(0, RAIL_Y - BOTTLE_Y, (BOTTLE_R - RAIL_R) / 2 + 0.006);
    const saddle = new THREE.Mesh(new THREE.TorusGeometry(0.0098, 0.0022, 10, 32, Math.PI * 1.3), brass); saddle.position.set(0, RAIL_Y - BOTTLE_Y, BOTTLE_R - RAIL_R); saddle.rotation.set(0, Math.PI / 2, -Math.PI * 0.15);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.006, 24), brass); dial.position.set(0, RAIL_Y - BOTTLE_Y + 0.0065, 0.026);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0028, 0.012, 16), glass); foot.position.set(0, -0.004, 0.006);
    [shell, liquid, neck, bulb, collar, arm, saddle, dial].forEach((m) => { m.castShadow = true; b.add(m); });
    b.add(meniscus, foot);
    // its ticket: a paper tag tied to the neck with a thread, naming the oil
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 360; drawTicket(cv, oil, i);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.056), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, side: THREE.DoubleSide }));
    tag.position.set(0.004, 0.072, 0.034); tag.rotation.set(-0.08, (i - 3) * 0.05, 0.05 * (i % 2 ? 1 : -1)); tag.castShadow = true;
    const thread = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.132, 0.008), new THREE.Vector3(0.004, 0.1, 0.034)]), new THREE.LineBasicMaterial({ color: 0x8a7d6c }));
    b.add(tag, thread);
    for (const m of [shell, bulb, liquid, neck, tag]) m.userData.action = 'bottle', m.userData.oil = i;
    setTimeout(() => { drawTicket(cv, oil, i); tex.needsUpdate = true; }, 1500);   // redraw once the web fonts have arrived
    g.add(b);
    // clear glass elbow from the bottle's base up into the underside of the rail
    const e0 = polar(BOTTLE_R - 0.006, a, BOTTLE_Y - 0.008), e1 = polar(BOTTLE_R - 0.022, a, BOTTLE_Y + 0.005), e2 = polar(BOTTLE_R - 0.026, a, RAIL_Y - 0.03), e3 = polar(RAIL_R + 0.006, a, RAIL_Y - 0.004);
    const elbowCurve = new THREE.CatmullRomCurve3([e0, e1, e2, e3]);
    const elbow = new THREE.Mesh(new THREE.TubeGeometry(elbowCurve, 40, 0.0024, 12, false), glass); g.add(elbow);
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.0028, 0.01, 16), steel);
    const np = polar(RAIL_R - 0.009, a, RAIL_Y - 0.006); nozzle.position.copy(np); nozzle.rotation.x = Math.PI; g.add(nozzle);
    // the path a drop takes: inside the bottle → base → elbow → rail → nozzle
    const inside = polar(BOTTLE_R, a, BOTTLE_Y + 0.02);
    const path = new THREE.CatmullRomCurve3([inside, polar(BOTTLE_R, a, BOTTLE_Y + 0.002), e0, e1, e2, e3, polar(RAIL_R, a, RAIL_Y), polar(RAIL_R - 0.006, a, RAIL_Y - 0.004), polar(RAIL_R - 0.01, a, RAIL_Y - 0.012)]);
    bottles.push({ group: b, liquid, meniscus, bulb, fill, path, nozzle: np, a, oil });
  });

  // ---- drops in flight
  const dropGeo = new THREE.SphereGeometry(0.0032, 16, 12);
  const drops = [];
  function addDrop(i, onWater) {
    const B = bottles[i];
    const m = new THREE.Mesh(dropGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(OILS[i].color).multiplyScalar(1.6) }));
    g.add(m);
    B.fill = Math.max(0.02, B.fill - 0.0015); B.squeeze = 1;
    const land = polar(Math.min(R_WATER * 0.9, 0.2 + Math.random() * 0.04), B.a + (Math.random() - 0.5) * 0.1, WATER);
    drops.push({ m, i, t: 0, stage: 0, B, land, onWater, from: null });
  }
  function update(dt, t) {
    for (const B of bottles) {
      B.squeeze = Math.max(0, (B.squeeze || 0) - dt * 3);
      const k = Math.sin(Math.min(B.squeeze, 1) * Math.PI);
      B.bulb.scale.set(1 + 0.25 * k, 1 - 0.3 * k, 1 + 0.25 * k);
      B.liquid.scale.y += (B.fill - B.liquid.scale.y) * Math.min(1, dt * 4); B.liquid.position.y = 0.004 + B.liquid.scale.y / 2; B.meniscus.position.y = 0.004 + B.liquid.scale.y;
    }
    for (let k = drops.length - 1; k >= 0; k--) {
      const d = drops[k];
      if (d.stage === 0) { d.t += dt / 1.6; d.m.position.copy(d.B.path.getPointAt(Math.min(d.t, 1))); if (d.t >= 1) { d.stage = 1; d.t = 0; d.from = d.m.position.clone(); } }
      else if (d.stage === 1) {
        d.t += dt; const f = d.from, L = d.land; const T = 0.32, k2 = Math.min(d.t / T, 1);
        d.m.position.set(f.x + (L.x - f.x) * k2, f.y + (L.y - f.y) * k2 * k2, f.z + (L.z - f.z) * k2);
        if (k2 >= 1) {
          const lp = d.m.position; const slot = ripples.reduce((a, r, j) => (r.z < ripples[a].z ? j : a), 0);
          ripples[slot].set(lp.x, -lp.z, t, 0.004);   // plane coordinates (rotated)
          d.onWater && d.onWater(d.i, lp.clone());
          g.remove(d.m); d.m.material.dispose(); drops.splice(k, 1);
        }
      }
    }
  }
  function setBlend(drops_, color, modes) {
    waterU.uTint.value.copy(color).lerp(new THREE.Color('#7fa7b0'), 0.35);
    const arr = waterU.uModes.value; arr.fill(0);
    const tot = drops_.reduce((a, b) => a + b, 0) || 1;
    OILS.forEach((o, i) => { arr[i * 2] = PETALS[o.note]; arr[i * 2 + 1] = drops_[i] / tot; });
  }
  // the sculpted body (modelled in Blender) replaces the plain turned outside and foot
  function useSculpture(tpl, toFloat) {
    tpl.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(tpl.matrixWorld).invert();
    const body = patch(new P({ vertexColors: true, roughness: 0.38, sheen: 0.5, sheenRoughness: 0.5, sheenColor: 0xffffff, clearcoat: 0.35, clearcoatRoughness: 0.3 }), { grain: 0.35, grainScale: 160, crackle: 0.06, crackScale: 70, key: 'cbody', trans: 0.015, caustic: 0.3 });
    const lip = patch(new P({ vertexColors: true, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, sheen: 0.3 }), { crackle: 0.08, crackScale: 90, key: 'clip', trans: 0.03, caustic: 0.3 });
    tpl.traverse((m) => {
      if (!m.isMesh) return;
      const geo = toFloat(m.geometry, new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      geo.rotateX(-Math.PI / 2);   // Blender Z-up was exported Y-up already; undo nothing else
      geo.rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, m.material.name === 'chalice_lip' ? lip : body); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); sculpt.push(mesh);
    });
    bowlOut.visible = false; foot.visible = false; g.children.forEach((c) => { if (c.userData.grille) c.visible = false; });
    mix.position.set(0, -0.17, 0.062);
  }
  const sculpt = [];
  return { group: g, bottles, mix, led, ledMat, water, waterU, bowlIn, porcelainIn, rail, addDrop, update, setBlend, foot, useSculpture, sculpt };
}
