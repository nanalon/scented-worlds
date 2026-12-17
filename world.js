// ACCORD — the world inside the chalice, grown from the blend.
// Abundance of each species = drops of its oil. Layer decides how it lives (top floats, heart hangs, base roots).
// Every drop you release answers in its own way and adds to the world.
import * as THREE from 'three';
import { OILS } from './data.js';
import { patch, U } from './shaders.js';
import { buildSpecies, orgAttrs, rng } from './species.js';

const P = THREE.MeshPhysicalMaterial;
export const MATS = {
  orchid_petal: () => patch(new P({ vertexColors: true, roughness: 0.52, sheen: 0.8, sheenRoughness: 0.45, sheenColor: 0xffe6ec, side: THREE.DoubleSide }), { trans: 0.18, sway: 0.09, mode: -1, caustic: 0.5, org: true, key: 'op' }),
  orchid_lip: () => patch(new P({ vertexColors: true, roughness: 0.38, clearcoat: 0.4, side: THREE.DoubleSide }), { trans: 0.14, sway: 0.09, mode: -1, org: true, key: 'ol' }),
  orchid_stem: () => patch(new P({ vertexColors: true, roughness: 0.6 }), { sway: 0.09, mode: -1, org: true, key: 'os' }),
  ink_ceramic: () => patch(new P({ vertexColors: true, roughness: 0.74, sheen: 0.35, sheenRoughness: 0.6, sheenColor: 0x7d8a8c }), { grain: 1.0, grainScale: 70, caustic: 1.1, org: true, key: 'ink' }),
  spire_clay: () => patch(new P({ vertexColors: true, roughness: 0.86, sheen: 0.25, sheenColor: 0x908680 }), { grain: 1.5, grainScale: 55, caustic: 1.1, org: true, key: 'clay' }),
  pod_bark: () => patch(new P({ vertexColors: true, roughness: 0.92 }), { grain: 1.6, grainScale: 34, caustic: 1.0, org: true, key: 'bark' }),
  pod_finger: () => patch(new P({ vertexColors: true, roughness: 0.42, sheen: 0.6, sheenColor: 0xe8e0f0, clearcoat: 0.25 }), { trans: 0.45, sway: 0.3, caustic: 0.2, org: true, key: 'fing' }),
  porcelain_lace: () => patch(new P({ vertexColors: true, roughness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.08, side: THREE.DoubleSide }), { crackle: 0.28, crackScale: 16, trans: 0.05, sway: 0.04, org: true, key: 'lace' }),
  porcelain_glaze: () => patch(new P({ vertexColors: true, roughness: 0.18, clearcoat: 1.0, clearcoatRoughness: 0.06 }), { trans: 0.04, sway: 0.05, org: true, key: 'glz' }),
  fringe_flower: () => patch(new P({ vertexColors: true, roughness: 0.55, sheen: 0.9, sheenRoughness: 0.4, sheenColor: 0xf0c0e0, side: THREE.DoubleSide }), { trans: 0.14, sway: 0.03, org: true, key: 'ff' }),
  fringe_stem: () => patch(new P({ vertexColors: true, roughness: 0.68, sheen: 0.3, sheenColor: 0xa0a090 }), { sway: 0.03, grain: 0.4, grainScale: 90, org: true, key: 'fs' }),
  fringe_leaf: () => patch(new P({ vertexColors: true, roughness: 0.6, sheen: 0.5, sheenColor: 0xc8d8c8, side: THREE.DoubleSide }), { sway: 0.03, trans: 0.05, org: true, key: 'fl' }),
  porous_stone: () => patch(new P({ vertexColors: true, roughness: 0.82 }), { grain: 0.9, grainScale: 9, caustic: 1.0, org: true, key: 'stone' }),
};

export function toFloat(geo, m) {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const a = geo.attributes[name]; if (!a) continue;
    const n = name === 'color' ? 3 : a.itemSize, arr = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) { arr[i * n] = a.getX(i); arr[i * n + 1] = a.getY(i); if (n > 2) arr[i * n + 2] = a.getZ(i); }
    g.setAttribute(name, new THREE.BufferAttribute(arr, n));
  }
  if (geo.index) g.setIndex(Array.from(geo.index.array));
  g.applyMatrix4(m); g.computeBoundingSphere(); return g;
}

export function buildWorld(ctx) {
  const { templates, weights, floorY, palette, quality, sound } = ctx;
  const group = new THREE.Group(); group.name = 'world';
  const r = rng(77);
  const Q = quality === 'xr' ? 0.6 : 1;
  const W = (id) => weights[OILS.findIndex((o) => o.id === id)];
  const entries = [];               // everything that can receive a drop
  const sets = {};
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();

  // ---- Blender organisms, instanced
  function set(name, cap, shadow = true, key = name) {
    const tpl = templates[name]; tpl.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(tpl.matrixWorld).invert();
    const meshes = []; let A = null;
    tpl.traverse((m) => {
      if (!m.isMesh) return;
      const geo = toFloat(m.geometry, new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      if (!A) A = orgAttrs(geo, cap); else for (const k in A) geo.setAttribute(k, A[k]);
      const mat = (MATS[m.material.name] || MATS.porous_stone)();
      const im = new THREE.InstancedMesh(geo, mat, cap); im.count = 0; im.castShadow = shadow; im.receiveShadow = true;
      im.userData.set = key; meshes.push(im); group.add(im);
    });
    const s = { name: key, meshes, A, n: 0, cap, list: [] };
    sets[key] = s; return s;
  }
  function add(s, { x, z, y = null, scale = 1, ry = 0, tilt = 0, oil = -1, species, sink = 0.03, tint = null, grow = 1, born = -99, layer = null }) {
    if (s.n >= s.cap) return null;
    const i = s.n++; const yy = y ?? floorY(x, z) - sink * scale;
    mtx.compose(pv.set(x, yy, z), q.setFromEuler(e.set(tilt, ry, tilt * 0.6)), sv.setScalar(scale));
    for (const m of s.meshes) { m.setMatrixAt(i, mtx); m.count = s.n; m.instanceMatrix.needsUpdate = true; if (tint) { m.setColorAt(i, tint); m.instanceColor.needsUpdate = true; } }
    s.A.aGrow.array[i] = grow; s.A.aGrow.needsUpdate = true;
    const ent = { kind: 'inst', set: s, i, oil, species, pos: new THREE.Vector3(x, yy, z), scale, pulse: -99, pcol: new THREE.Color(), grow, growT: born, layer: layer ?? (oil >= 0 ? OILS[oil].layer : null) };
    ent.center = ent.pos.clone().add(new THREE.Vector3(0, scale * (species === 'orchid' ? -0.4 : 0.6), 0));
    s.list[i] = ent; entries.push(ent);
    return ent;
  }
  const white = new THREE.Color(1, 1, 1);
  const tintOf = (oil, k = 0.22) => white.clone().lerp(new THREE.Color(OILS[oil].color), k);

  const S = {
    arch_a: set('arch_a', 8), arch_b: set('arch_b', 8),
    orchid_a: set('orchid_a', 40, false), orchid_b: set('orchid_b', 40, false),
    vessel_a: set('vessel_a', 24), vessel_b: set('vessel_b', 24),
    spire_a: set('spire_a', 30), spire_b: set('spire_b', 30),
    pod_a: set('pod_a', 30), fringe_a: set('fringe_a', 60, false),
    rock_a: set('rock_a', 50, false), rock_b: set('rock_b', 50, false),
  };
  const far = { spire: set('spire_b', 8, false, 'far_spire'), vessel: set('vessel_a', 8, false, 'far_vessel'), pod: set('pod_a', 6, false, 'far_pod'), arch: set('arch_b', 4, false, 'far_arch') };

  // ---- arches (porous porcelain ribs) and the orchids that hang from them
  const ARCH = { arch_a: [5, 6.5, 1], arch_b: [7, 9, 4] };
  const hangPts = [];
  const archAt = [['arch_b', 0.5, -12, 1.45, 0.05], ['arch_a', -15, 0, 1.5, 1.2], ['arch_a', 16, -4, 1.3, -1.1], ['arch_b', -6, -28, 1.7, 0.6], ['arch_b', 12, -30, 1.9, -0.4], ['arch_a', -22, -16, 1.4, 2.0]];
  for (const [name, x, z, s, ry] of archAt) {
    add(S[name], { x, z, scale: s, ry, species: 'arch', sink: 0.05 });
    const [span, h, seed] = ARCH[name], R = new THREE.Matrix4().makeRotationY(ry), y0 = floorY(x, z) - 0.05 * s;
    for (let k = 0; k < 14; k++) {
      const t = 0.14 + 0.72 * k / 13, a = Math.PI * t;
      const lx = -span * Math.cos(a), ly = h * Math.pow(Math.sin(a), 0.9) - 0.4, lz = -0.4 * Math.sin(2 * a + seed), rad = 0.42 - 0.17 * Math.sin(Math.PI * t);
      const p = new THREE.Vector3(lx, ly - rad * 0.85, lz).multiplyScalar(s).applyMatrix4(R).add(new THREE.Vector3(x, y0, z));
      hangPts.push(p);
    }
  }
  hangPts.sort(() => r() - 0.5);
  const nOrchid = Math.min(hangPts.length, Math.round(7 + 22 * W('lavender')));
  const lav = OILS.findIndex((o) => o.id === 'lavender');
  hangPts.forEach((p, k) => {
    if (k < nOrchid) add(k % 2 ? S.orchid_a : S.orchid_b, { x: p.x, z: p.z, y: p.y, scale: 2.8 + r() * 1.1, ry: r() * 6.28, oil: lav, species: 'orchid', tint: tintOf(lav, 0.12) });
  });

  // ---- rooted: rose (fringe arches), bay (pods), frankincense (spires + vessels)
  const occupied = [];
  const free = (x, z, rad) => occupied.every(([ox, oz, or]) => Math.hypot(x - ox, z - oz) > rad + or) && Math.hypot(x, z - 0.55) > 4;
  function scatter(n, fn, rMin = 3, rMax = 48, rad = 2.5) {
    for (let i = 0, tries = 0; i < n && tries < n * 40; tries++) {
      const a = r() * 6.28, d = rMin + Math.pow(r(), 0.8) * (rMax - rMin), x = Math.cos(a) * d, z = Math.sin(a) * d - 6;
      if (!free(x, z, rad)) continue; occupied.push([x, z, rad]); fn(x, z, i); i++;
    }
  }
  const idx = (id) => OILS.findIndex((o) => o.id === id);
  // the glade you arrive in: one of each, close enough to touch
  const hero = [
    ['pod_a', 1.8, -5.5, 3.3, -0.25, 'bay', 'pod'], ['fringe_a', -3.6, -4.2, 3.4, 0.35, 'rose', 'fringe'], ['fringe_a', 6.2, -3.8, 3.0, 2.75, 'rose', 'fringe'],
    ['vessel_a', -7.2, -9, 3.8, 0.4, 'frank', 'vessel'], ['vessel_b', 9, -9.5, 3.2, -1.0, 'frank', 'vessel'], ['spire_a', 4.2, -13, 4.3, 0.2, 'frank', 'spire'], ['spire_b', -3.8, -16.5, 5.4, 1.4, 'frank', 'spire'],
  ];
  for (const [name, x, z, s, ry, oil, sp] of hero) { occupied.push([x, z, s * 0.45]); add(S[name], { x, z, scale: s, ry, oil: idx(oil), species: sp, tint: tintOf(idx(oil), 0.1) }); }
  scatter(Math.round((3 + 22 * W('rose')) * Q), (x, z) => add(S.fringe_a, { x, z, scale: 2.6 + r() * 1.8, ry: r() * 6.28, oil: idx('rose'), species: 'fringe', tint: tintOf(idx('rose'), 0.15) }), 6, 46, 2);
  scatter(Math.round((2 + 12 * W('bay')) * Q), (x, z) => add(S.pod_a, { x, z, scale: 2.4 + r() * 2.2, ry: r() * 6.28, oil: idx('bay'), species: 'pod', tint: tintOf(idx('bay'), 0.12) }), 8, 46, 2.6);
  scatter(Math.round((3 + 14 * W('frank')) * Q), (x, z, i) => add(i % 2 ? S.spire_a : S.spire_b, { x, z, scale: 3.2 + r() * 3.5, ry: r() * 6.28, oil: idx('frank'), species: 'spire', tint: tintOf(idx('frank'), 0.08) }), 9, 50, 2.8);
  scatter(Math.round((2 + 10 * W('frank')) * Q), (x, z, i) => add(i % 2 ? S.vessel_a : S.vessel_b, { x, z, scale: 3 + r() * 2.4, ry: r() * 6.28, oil: idx('frank'), species: 'vessel', tint: tintOf(idx('frank'), 0.08) }), 9, 50, 2.6);
  scatter(Math.round(28 * Q), (x, z, i) => add(i % 2 ? S.rock_a : S.rock_b, { x, z, scale: 0.35 + r() * r() * 2.8, ry: r() * 6.28, tilt: (r() - 0.5) * 0.4, sink: 0.35, species: 'stone' }), 2, 50, 1);
  // monuments on the rising glaze, far in the haze
  [[far.spire, -44, -55, 22], [far.vessel, 42, -58, 17], [far.pod, -66, -22, 13], [far.spire, 62, -16, 19], [far.vessel, -26, -80, 23], [far.spire, 20, -86, 26], [far.arch, -60, 32, 5], [far.pod, 70, 30, 15]].forEach(([s, x, z, sc]) => add(s, { x, z, scale: sc, ry: r() * 6.28, species: 'monument', sink: 0.05 }));
  for (const s of Object.values(sets)) for (const m of s.meshes) m.computeBoundingSphere();

  // ---- resin tears on the frankincense towers (base note: they glow and last)
  const tearGeo = new THREE.SphereGeometry(1, 16, 12); const tearCap = 600;
  const tearA = orgAttrs(tearGeo, tearCap);
  const tears = new THREE.InstancedMesh(tearGeo, patch(new P({ color: 0xe8a04a, roughness: 0.15, clearcoat: 1, transmission: 0.0, emissive: 0x6a3208, emissiveIntensity: 0.6 }), { trans: 0.5, org: true, key: 'tear' }), tearCap);
  let nt = 0;
  for (const ent of entries.filter((x) => x.species === 'spire' || x.species === 'vessel')) {
    for (let k = 0; k < 9 && nt < tearCap; k++) {
      const a = r() * 6.28, h = (0.05 + r() * 0.6) * ent.scale, rad = ent.scale * (ent.species === 'spire' ? 0.3 - h / ent.scale * 0.22 : 0.33 - h / ent.scale * 0.1);
      mtx.compose(pv.set(ent.pos.x + Math.cos(a) * rad, ent.pos.y + h, ent.pos.z + Math.sin(a) * rad), q.identity(), sv.set(0.05, 0.08, 0.05).multiplyScalar(0.6 + r() * 1.4));
      tears.setMatrixAt(nt++, mtx);
    }
  }
  tears.count = nt; tears.computeBoundingSphere(); group.add(tears);

  // ---- living systems
  const sp = buildSpecies({ group, weights, floorY, palette, quality });
  const lavC = new THREE.Color('#b9a6ff');
  hangPts.forEach((p, k) => { if (k >= nOrchid) for (let j = 0; j < 7; j++) sp.filAdd(p.clone().add(new THREE.Vector3((r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8)), 2 + r() * 5 * (0.4 + W('lavender') * 2), lavC.clone().lerp(new THREE.Color('#ffe0f2'), r() * 0.5)); });
  for (const ent of entries.filter((x) => x.species === 'orchid')) for (let j = 0; j < 4; j++) sp.filAdd(ent.pos.clone().add(new THREE.Vector3((r() - 0.5), -0.2, (r() - 0.5))), 3 + r() * 6, lavC);

  // ---- light from the surface, drifting plankton, rising bubbles
  const shafts = [];
  {
    const sm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uTime: U.uTime, uSeed: { value: 0 }, uCol: { value: palette.light.clone() } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float uTime, uSeed; uniform vec3 uCol; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ float f = pow(abs(dot(vN, vV)), 2.2); float flick = 0.6 + 0.4*sin(uTime*0.35 + uSeed*7.0 + vUv.x*12.0);
          float a = f*smoothstep(0.0, 0.6, vUv.y)*(1.0 - smoothstep(0.9, 1.0, vUv.y))*flick*0.05; gl_FragColor = vec4(uCol*a, a); }`,
    });
    for (let i = 0; i < 11; i++) {
      const m = sm.clone(); m.uniforms.uTime = U.uTime; m.uniforms.uSeed = { value: r() };
      const rad = 1.4 + r() * 3.4, s = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.7, rad, 46, 32, 1, true), m);
      const a = r() * 6.28, d = 3 + r() * 32; s.position.set(Math.cos(a) * d, 22, Math.sin(a) * d - 8); s.rotation.set(0.1 + r() * 0.08, 0, -0.16 + r() * 0.1); s.renderOrder = 4;
      group.add(s); shafts.push(s);
    }
  }
  const motes = (() => {
    const N = Math.round(6000 * Q), p = new Float32Array(N * 3), s = new Float32Array(N), c = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      p[i * 3] = (r() - 0.5) * 90; p[i * 3 + 1] = r() * 30; p[i * 3 + 2] = (r() - 0.5) * 90 - 6; s[i] = r();
      let pick = r(), oi = 0; for (; oi < 7; oi++) { pick -= weights[oi]; if (pick <= 0) break; }
      const col = r() < 0.6 ? new THREE.Color(1, 0.97, 0.9) : new THREE.Color(OILS[Math.min(oi, 6)].color).lerp(new THREE.Color(1, 1, 1), 0.3); c.set([col.r, col.g, col.b], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1)); g.setAttribute('aC', new THREE.BufferAttribute(c, 3));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uPx: { value: 1 }, uFade: { value: 1 } },
      vertexShader: `uniform float uTime, uPx, uFade; attribute float aS; attribute vec3 aC; varying float vA; varying vec3 vC;
        void main(){ vec3 p = position; float up = aS > 0.85 ? 0.9 : 0.06 + aS*0.1; p.y = mod(p.y + uTime*up, 30.0);
          p.x += sin(uTime*0.2 + aS*30.0)*0.7; p.z += cos(uTime*0.17 + aS*20.0)*0.7;
          vec4 mv = modelViewMatrix*vec4(p,1.); float d = -mv.z; vC = aC;
          vA = exp(-d*0.045)*(0.3 + 0.7*aS)*smoothstep(0.3, 2.0, d)*uFade;
          gl_PointSize = (aS > 0.85 ? 2.6 : 1.1 + aS*2.0)*uPx*(18.0/max(d,0.5)); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying float vA; varying vec3 vC; void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q); float a = smoothstep(0.5, 0.0, r)*vA*0.6; gl_FragColor = vec4(vC*a, a); }`,
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; group.add(pts); return pts;
  })();

  // spores, petals and sparks released by drops
  const burst = (() => {
    const N = 2400, p = new Float32Array(N * 3), v = new Float32Array(N * 3), t0 = new Float32Array(N).fill(-99), c = new Float32Array(N * 3), k = new Float32Array(N);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aV', new THREE.BufferAttribute(v, 3)); g.setAttribute('aT', new THREE.BufferAttribute(t0, 1)); g.setAttribute('aC', new THREE.BufferAttribute(c, 3)); g.setAttribute('aK', new THREE.BufferAttribute(k, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uPx: { value: 1 } },
      vertexShader: `uniform float uTime, uPx; attribute vec3 aV; attribute float aT; attribute vec3 aC; attribute float aK; varying float vA; varying vec3 vC; varying float vK;
        void main(){ float age = uTime - aT; float life = 4.0 + aK*5.0; vA = age < 0.0 || age > life ? 0.0 : smoothstep(0.0,0.25,age)*(1.0 - age/life);
          vec3 p = position + aV*(1.0 - exp(-age*0.8))*2.5 + vec3(sin(age*1.3 + aK*20.0)*0.3*aK, age*(0.25 - aK*0.35), cos(age*1.1 + aK*13.0)*0.3*aK);
          vec4 mv = modelViewMatrix*vec4(p,1.); vC = aC; vK = aK;
          gl_PointSize = (2.6 + aK*3.0)*uPx*(14.0/max(-mv.z,0.5)); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying float vA; varying vec3 vC; varying float vK; void main(){ vec2 q = gl_PointCoord - 0.5; float r = vK > 0.5 ? length(q*vec2(1.0, 2.2)) : length(q); float a = smoothstep(0.5,0.0,r)*vA; gl_FragColor = vec4(vC*a*1.7, a); }`,
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; group.add(pts);
    let j = 0;
    return (center, size, color, n = 180, kind = 0) => {
      const col = new THREE.Color(color);
      for (let i = 0; i < n; i++) {
        const s = j++ % N, d = new THREE.Vector3().randomDirection();
        p.set([center.x + d.x * size * 0.25, center.y + d.y * size * 0.25, center.z + d.z * size * 0.25], s * 3);
        v.set([d.x * size * 0.45, Math.abs(d.y) * size * 0.35, d.z * size * 0.45], s * 3);
        t0[s] = U.uTime.value + Math.random() * 0.5; c.set([col.r, col.g, col.b], s * 3); k[s] = kind ? 0.6 + Math.random() * 0.4 : Math.random() * 0.4;
      }
      for (const a of ['position', 'aV', 'aT', 'aC', 'aK']) g.attributes[a].needsUpdate = true;
    };
  })();

  // ---- reactions: every oil answers in its own way
  const pickables = [...Object.values(sets).flatMap((s) => s.meshes)];
  function lookup(hit) {
    const s = sets[hit.object.userData.set]; return s ? s.list[hit.instanceId] : null;
  }
  const reacting = new Set();
  const growing = new Set();
  function pulse(ent, color) { ent.pulse = U.uTime.value; ent.pcol.copy(color); reacting.add(ent); }
  function sproutNear(s, p, opts) {
    for (let t = 0; t < 12; t++) {
      const a = Math.random() * 6.28, d = 1.5 + Math.random() * 4, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (!free(x, z, 1.2)) continue;
      occupied.push([x, z, 1.2]);
      const ent = add(s, { x, z, grow: 0.001, born: U.uTime.value, ...opts });
      if (ent) { for (const m of s.meshes) m.computeBoundingSphere(); growing.add(ent); ctx.onGrow && ctx.onGrow(opts.oil, ent.pos.clone()); }
      return ent;
    }
  }
  function react(oilIdx, point, ent) {
    const o = OILS[oilIdx], col = new THREE.Color(o.color), t = U.uTime.value;
    if (ent) pulse(ent, col);
    // nearby organisms of the same oil answer too, softer
    for (const x of entries) if (x !== ent && x.oil === oilIdx && x.pos.distanceTo(point) < 12) { x.pulse = t + x.pos.distanceTo(point) * 0.12; x.pcol.copy(col).multiplyScalar(0.45); reacting.add(x); }
    const size = ent ? Math.min(ent.scale * 1.4, 8) : 3;
    burst(point, size, col, 220, o.id === 'rose' ? 1 : 0);
    switch (o.id) {
      case 'orange':   // uplift: lanterns bud from the drop and rise, warm light
        for (let k = 0; k < 7; k++) { const f = sp.lantern.spawn(point.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2)), 0.4 + Math.random() * 0.7, t + k * 0.3); if (f) f.v.y = 0.4 + Math.random() * 0.4; }
        ctx.flash && ctx.flash(col, 1.2); break;
      case 'peppermint':   // cool: a new colony buds where the drop falls; the water clears
        sp.cells.lastDrop = { t, p: point.clone() }; sp.cells.spawn(point.clone().add(new THREE.Vector3(0, 1.2, 0)), t); sp.cells.spawn(point.clone().add(new THREE.Vector3(1.5, 2.5, 0.5)), t + 1);
        ctx.clear && ctx.clear(0.5); break;
      case 'rosemary':
        for (let k = 0; k < 4; k++) sp.radio.spawn(point.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3)), 0.5 + Math.random() * 0.6, t + k * 0.5);
        ctx.clear && ctx.clear(0.8); break;
      case 'lavender':   // soothe: filaments let themselves down around the drop
        sp.fil.mat.uniforms.uReact.value.set(point.x, point.y, point.z, t);
        for (let k = 0; k < 40; k++) { const a = Math.random() * 6.28, d = Math.random() * 4; sp.filAdd(new THREE.Vector3(point.x + Math.cos(a) * d, point.y + 6 + Math.random() * 4, point.z + Math.sin(a) * d), 4 + Math.random() * 6, new THREE.Color('#c4b2ff').lerp(new THREE.Color('#fff'), Math.random() * 0.3), t + Math.random()); }
        break;
      case 'rose':
        sproutNear(S.fringe_a, point, { scale: 2 + Math.random() * 1.5, ry: Math.random() * 6.28, oil: oilIdx, species: 'fringe', tint: tintOf(oilIdx, 0.2) });
        burst(point.clone().add(new THREE.Vector3(0, 2, 0)), 6, '#ffc2d6', 260, 1); break;
      case 'bay':
        sproutNear(S.pod_a, point, { scale: 1.8 + Math.random() * 1.4, ry: Math.random() * 6.28, oil: oilIdx, species: 'pod', tint: tintOf(oilIdx, 0.15) });
        burst(point, 5, '#e6e9a0', 200, 0); break;
      case 'frank':   // base: resin light spreads through the glaze, a tower grows from the ground
        U.uRing.value.set(point.x + group.position.x, point.z + group.position.z, t, 1);
        sproutNear(Math.random() < 0.5 ? S.spire_a : S.spire_b, point, { scale: 2.5 + Math.random() * 2, ry: Math.random() * 6.28, oil: oilIdx, species: 'spire', tint: tintOf(oilIdx, 0.1) });
        break;
    }
  }

  let fadeLayer = { top: 1, heart: 1, base: 1 };
  function update(dt, t) {
    for (const s of sp.systems) s.update(dt, t);
    // pulses
    const touched = new Set();
    for (const x of reacting) {
      const a = t - x.pulse;
      const p = a < 0 ? 0 : a < 0.5 ? a / 0.5 : Math.exp(-(a - 0.5) * 0.6);
      x.set.A.aPulse.array[x.i] = p; x.set.A.aPC.array.set([x.pcol.r, x.pcol.g, x.pcol.b], x.i * 3); touched.add(x.set);
      if (a > 9) { x.set.A.aPulse.array[x.i] = 0; reacting.delete(x); }
    }
    for (const x of growing) {
      const a = (t - x.growT) / 6; x.grow = Math.min(1, THREE.MathUtils.smootherstep(a, 0, 1) + 0.001);
      x.set.A.aGrow.array[x.i] = x.grow; touched.add(x.set);
      if (a >= 1) growing.delete(x);
    }
    // evaporation (return): organisms leave by layer
    for (const x of entries) {
      if (!x.layer) continue; const f = fadeLayer[x.layer]; if (f >= 1 && !x.fading) continue;
      x.fading = true; x.set.A.aGrow.array[x.i] = x.grow * f; touched.add(x.set);
    }
    for (const s of touched) { s.A.aPulse.needsUpdate = s.A.aPC.needsUpdate = s.A.aGrow.needsUpdate = true; }
    // cell colonies pulse with their oil
    const cp = new Map(); if (sp.cells.lastDrop) { const a = t - sp.cells.lastDrop.t; if (a < 6) sp.cells.list.forEach((k, i) => { if (k.p.distanceTo(sp.cells.lastDrop.p) < 10) cp.set(i, a < 0.4 ? a / 0.4 : Math.exp(-(a - 0.4))); }); }
    sp.cells.pulse = cp;
  }
  function evaporate(layer, f) {
    fadeLayer[layer] = f;
    const sysF = { top: [sp.lantern, sp.radio, sp.cells], heart: [sp.systems.find((s) => s.oil === 3 && s.list && s.mesh !== sp.lantern.mesh)] };
    (sysF[layer] || []).forEach((s) => s && (s.fade = f));
    if (layer === 'heart') sp.fil.mat.uniforms.uFade.value = f;
  }
  return { group, update, react, lookup, pickables, entries, evaporate, burst, species: sp, shafts, motes, setFog: (d) => { sp.fil.mat.uniforms.uFog.value = d; } };
}
