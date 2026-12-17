// ACCORD — the deep world. You are microscopic now: the chalice is a basin kilometres wide and 240 m deep.
// The blend decides everything you meet:
//   TERRITORY   each oil claims ground in proportion to its drops (weighted Voronoi). Its families grow there.
//   LAYER       top notes (volatile) drift in the upper water · heart notes hang in the middle · the base note roots and towers.
//   MOLECULE    open chains (linalool, citronellol) → ribbons, veils, filaments · single rings (limonene, menthol) → spheres,
//               radial bodies, budding cells · two-ring cages (cineole, camphor, α-pinene) → branching trees, needles, cages.
//   NOTE        Piesse's note sets the symmetry of crowns (C…B → 2…8 arms).
//   RIVERS      every oil in the blend flows through the basin as a river of its own colour (oil does not mix with water).
//   EEG         attention = how fast the rivers and the current run · meditation = how clear the water is and how far you see.
import * as THREE from 'three';
import { OILS, PETALS } from './data.js';
import { patch, membrane, U } from './shaders.js';
import { MATS, toFloat } from './world.js';
import { orgAttrs, rng, lanternGeo, radiolarianGeo, polypGeo, bladeGeo, makeFilaments, tubeAlong, vcolor } from './species.js';

const P = THREE.MeshPhysicalMaterial;
Object.assign(MATS, {
  tree_resin: () => patch(new P({ vertexColors: true, roughness: 0.8, sheen: 0.4, sheenColor: 0x8a6a50 }), { grain: 1.4, grainScale: 22, caustic: 1.0, sway: 0.0, org: true, key: 'tr' }),
  tree_laurel: () => patch(new P({ vertexColors: true, roughness: 0.4, clearcoat: 0.6, sheen: 0.3 }), { grain: 0.5, grainScale: 30, crackle: 0.12, crackScale: 40, caustic: 1.0, org: true, key: 'tl' }),
  tree_needle: () => patch(new P({ vertexColors: true, roughness: 0.3, clearcoat: 0.8, sheen: 0.5, sheenColor: 0xeaffea }), { trans: 0.18, caustic: 0.8, org: true, key: 'tn' }),
  tree_weep: () => patch(new P({ vertexColors: true, roughness: 0.35, clearcoat: 0.7, sheen: 0.4 }), { crackle: 0.1, crackScale: 30, caustic: 1.0, org: true, key: 'tw' }),
  tree_leaf: () => patch(new P({ vertexColors: true, roughness: 0.5, sheen: 0.8, sheenColor: 0xd8f0b0, side: THREE.DoubleSide }), { trans: 0.25, sway: 0.02, caustic: 0.6, org: true, key: 'tleaf' }),
  tree_resin_knob: () => patch(new P({ color: 0xe8a04a, roughness: 0.15, clearcoat: 1, emissive: 0x6a3208, emissiveIntensity: 0.8 }), { trans: 0.6, org: true, key: 'knob' }),
  canopy: () => patch(new P({ vertexColors: true, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, sheen: 0.5, side: THREE.DoubleSide }), { crackle: 0.08, crackScale: 26, caustic: 0.45, trans: 0.03, org: true, key: 'can' }),
});
MATS.tree_resin_knob = MATS.tree_resin_knob;

// ------------------------------------------------------------------ small 2D noise for the ground
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vn(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
const fbm2 = (x, y, o = 5) => { let s = 0, a = 0.5, f = 1; for (let k = 0; k < o; k++) { s += a * vn(x * f, y * f); f *= 2.03; a *= 0.5; } return s; };

export function buildWorld2(ctx) {
  const { templates, weights, baseFloor, palette, quality, tips } = ctx;
  const XR = quality === 'xr', Q = XR ? 0.5 : 1;
  const group = new THREE.Group(); group.name = 'world';
  const r = rng(2026);
  const present = OILS.map((o, i) => i).filter((i) => weights[i] > 0);
  const W = (id) => weights[OILS.findIndex((o) => o.id === id)];
  const idx = (id) => OILS.findIndex((o) => o.id === id);
  const RW = 430, SIZE = 1100, RES = XR ? 160 : 240;

  // ---------------- territories: each oil claims ground in proportion to its drops
  const seeds = [];
  present.forEach((i) => { const n = 1 + Math.round(9 * weights[i]); for (let k = 0; k < n; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * RW; seeds.push({ i, x: Math.cos(a) * d, z: Math.sin(a) * d, w: 0.55 + weights[i] }); } });
  const territory = (x, z) => { let best = -1, bd = 1e9; for (const s of seeds) { const d = Math.hypot(x - s.x, z - s.z) / s.w + 30 * (fbm2(x * 0.01 + s.i, z * 0.01) - 0.5); if (d < bd) { bd = d; best = s.i; } } return best; };

  // ---------------- rivers of oil carved through the ground
  const rivers = present.slice(0, 6).map((oi, k) => {
    const pts = []; let a = r() * 6.28; let x = Math.cos(a) * 520, z = Math.sin(a) * 520; let h = a + Math.PI + (r() - 0.5) * 0.9;
    for (let s = 0; s < 300; s++) { pts.push(new THREE.Vector3(x, 0, z)); h += (fbm2(s * 0.05 + k * 9, k) - 0.5) * 0.35; x += Math.cos(h) * 4; z += Math.sin(h) * 4; if (Math.hypot(x, z) > 560 && s > 50) break; }
    return { oil: oi, pts, glow: { value: 0.6 } };
  });
  const riverDist = (x, z) => { let d = 1e9; for (const rv of rivers) for (let k = 0; k < rv.pts.length; k += 2) { const p = rv.pts[k], dd = (p.x - x) ** 2 + (p.z - z) ** 2; if (dd < d) d = dd; } return Math.sqrt(d); };

  // ---------------- terrain: porcelain sediment with ridges, basins and river beds
  const N = RES + 1, step = SIZE / RES, H = new Float32Array(N * N);
  const relief = (x, z) => {
    const ridge = 1 - Math.abs(fbm2(x * 0.004 + 3, z * 0.004 - 7) * 2 - 1);
    return 30 * Math.pow(ridge, 2.2) + 14 * fbm2(x * 0.012, z * 0.012) + 3 * fbm2(x * 0.06, z * 0.06);
  };
  const rd = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -SIZE / 2 + i * step, z = -SIZE / 2 + j * step;
    const d = riverDist(x, z); rd[j * N + i] = d;
    const carve = 9 * (1 - THREE.MathUtils.smoothstep(d, 6, 20));
    H[j * N + i] = baseFloor(x, z) + relief(x, z) * THREE.MathUtils.smoothstep(d, 8, 40) * (0.15 + 0.85 * THREE.MathUtils.smoothstep(Math.hypot(x, z), 50, 170)) - carve;
  }
  const terrainY = (x, z) => {
    const fx = (x + SIZE / 2) / step, fz = (z + SIZE / 2) / step; if (fx < 0 || fz < 0 || fx >= N - 1 || fz >= N - 1) return baseFloor(x, z);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    return (H[j * N + i] * (1 - u) + H[j * N + i + 1] * u) * (1 - v) + (H[(j + 1) * N + i] * (1 - u) + H[(j + 1) * N + i + 1] * u) * v;
  };
  {
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), c = new THREE.Color();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = -SIZE / 2 + i * step, z = -SIZE / 2 + j * step; pos.set([x, H[k], z], k * 3);
      const t = territory(x, z); const ti = t >= 0 ? new THREE.Color(OILS[t].color) : new THREE.Color(1, 1, 1);
      c.copy(palette.floor).lerp(ti, 0.22 + 0.15 * fbm2(x * 0.03, z * 0.03)).multiplyScalar(0.22 + 0.22 * fbm2(x * 0.02 + 5, z * 0.02));
      c.lerp(new THREE.Color(0.08, 0.07, 0.07), 1 - THREE.MathUtils.smoothstep(rd[k], 4, 16));
      col.set([c.r, c.g, c.b], k * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const ix = []; for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) { const a = j * N + i; ix.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
    g.setIndex(ix); g.computeVertexNormals();
    const m = patch(new P({ vertexColors: true, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.4 }), { caustic: 0.9, crackle: 0.1, crackScale: 0.12, grain: 0.6, grainScale: 0.9, floorRing: true, key: 'terrain' });
    const t = new THREE.Mesh(g, m); t.receiveShadow = true; group.add(t);
  }
  // the rivers themselves: ribbons of oil streaming along their beds
  const riverMat = (oi, glow) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, uFlow: ctx.flow, uCol: { value: new THREE.Color(OILS[oi].color) }, uGlow: glow, uFog: ctx.fogD },
    vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }',
    fragmentShader: `uniform float uTime, uFlow, uGlow, uFog; uniform vec3 uCol; varying vec2 vUv; varying float vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ float edge = smoothstep(0.0, 0.25, vUv.y)*smoothstep(1.0, 0.75, vUv.y);
        vec2 q = vec2(vUv.x*60.0 - uTime*uFlow*1.6, vUv.y*6.0);
        float streak = n(q*vec2(1.0, 3.0)) * 0.6 + n(q*vec2(3.0, 9.0) + 7.0)*0.4;
        float core = pow(streak, 2.0);
        vec3 c = uCol*(0.35 + 1.6*core*uGlow) + vec3(1.0)*pow(core, 6.0)*0.6*uGlow;
        float a = edge*(0.55 + 0.4*core)*exp(-pow(vD*uFog, 2.0));
        gl_FragColor = vec4(c, a); }`,
  });
  for (const rv of rivers) {
    const pts = rv.pts.map((p) => new THREE.Vector3(p.x, terrainY(p.x, p.z) + 0.6, p.z));
    const n = pts.length, pos = [], uv = [], ix = [];
    for (let k = 0; k < n; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)], d = b.clone().sub(a).setY(0).normalize(), sd = new THREE.Vector3(-d.z, 0, d.x);
      const w = 9 + 4 * Math.sin(k * 0.07);
      for (const s of [-1, 1]) { const p = pts[k].clone().addScaledVector(sd, s * w); p.y = Math.max(terrainY(p.x, p.z), pts[k].y - 2) + 0.5; pos.push(p.x, p.y, p.z); uv.push(k / 30, s < 0 ? 0 : 1); }
      if (k < n - 1) { const q = k * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const m = new THREE.Mesh(g, riverMat(rv.oil, rv.glow)); m.renderOrder = 3; group.add(m); rv.mesh = m;
  }

  // ---------------- populations: instanced, split into chunks, with a light version for the distance
  const CH = 170, mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  const pops = {}, entries = [], pickables = [], chunks = [];
  function parts(tpl) { const out = []; if (!tpl) return out; tpl.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(tpl.matrixWorld).invert(); tpl.traverse((m) => { if (m.isMesh) out.push({ name: m.material.name, geo: toFloat(m.geometry, new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)) }); }); return out; }
  function pop(key, hiName, loName, { shadow = false, cap = 48, lod = 150, far = null, tintK = 0.15 } = {}) {
    far = far ?? (loName ? 520 : 290);
    const hi = parts(templates[hiName]), lo = loName ? parts(templates[loName]) : null;
    const mats = hi.map((p) => (MATS[p.name] || MATS.porous_stone)());
    const P_ = { key, hi, lo, mats, shadow, cap, lod, far, tintK, chunks: new Map() };
    pops[key] = P_; return P_;
  }
  function chunkOf(P_, x, z) {
    const ck = Math.floor(x / CH) + ',' + Math.floor(z / CH);
    let c = P_.chunks.get(ck);
    if (!c) {
      c = { P: P_, n: 0, list: [], meshes: [], lods: [], cx: (Math.floor(x / CH) + 0.5) * CH, cz: (Math.floor(z / CH) + 0.5) * CH };
      const g0 = P_.hi[0].geo; const A = orgAttrs(new THREE.BufferGeometry(), P_.cap); c.A = A;
      const mk = (src, arr) => src.forEach((p, k) => {
        const g = new THREE.BufferGeometry(); for (const nm of ['position', 'normal', 'color']) if (p.geo.attributes[nm]) g.setAttribute(nm, p.geo.attributes[nm]);
        g.setIndex(p.geo.index); for (const a in A) g.setAttribute(a, A[a]); g.boundingSphere = null;
        const im = new THREE.InstancedMesh(g, P_.mats[Math.min(k, P_.mats.length - 1)], P_.cap); im.count = 0; im.castShadow = P_.shadow; im.receiveShadow = true;
        im.userData.chunk = c; im.frustumCulled = false; group.add(im); arr.push(im); pickables.push(im);
      });
      mk(P_.hi, c.meshes); if (P_.lo) mk(P_.lo, c.lods);
      P_.chunks.set(ck, c); chunks.push(c);
    }
    return c;
  }
  function place(P_, { x, z, y = null, s = 1, ry = 0, tilt = 0, oil = -1, species, sink = 0.02, grow = 1, born = -99, tint = null }) {
    const c = chunkOf(P_, x, z); if (c.n >= P_.cap) return null;
    const i = c.n++, yy = y ?? terrainY(x, z) - sink * s;
    mtx.compose(pv.set(x, yy, z), q.setFromEuler(e.set(tilt, ry, tilt * 0.5)), sv.setScalar(s));
    const col = tint || (oil >= 0 ? new THREE.Color(1, 1, 1).lerp(new THREE.Color(OILS[oil].color), P_.tintK) : new THREE.Color(1, 1, 1));
    for (const im of [...c.meshes, ...c.lods]) { im.setMatrixAt(i, mtx); im.setColorAt(i, col); im.count = c.n; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
    c.A.aGrow.array[i] = grow; c.A.aGrow.needsUpdate = true;
    const ent = { c, i, oil, species, pos: new THREE.Vector3(x, yy, z), scale: s, ry, pulse: -99, pcol: new THREE.Color(), grow, growT: born, layer: oil >= 0 ? OILS[oil].layer : null };
    ent.center = ent.pos.clone().add(new THREE.Vector3(0, s * (species === 'orchid' ? -0.4 : species.startsWith('tree') ? 0.45 : 0.5), 0));
    c.list[i] = ent; entries.push(ent); return ent;
  }

  const T = {
    resin: pop('resin', 'resin_3', 'resin_3_lo', { shadow: !XR, cap: 24 }), laurel: pop('laurel', 'laurel_5', 'laurel_5_lo', { shadow: !XR, cap: 24 }),
    needle: pop('needle', 'needle_7', 'needle_7_lo', { cap: 24 }), weep: pop('weep', 'weep_9', 'weep_9_lo', { shadow: !XR, cap: 24 }),
    vault: pop('vault', 'vault', 'vault_lo', { cap: 6, lod: 260, far: 900 }), dome: pop('dome', 'dome', 'dome_lo', { cap: 6, lod: 260, far: 900 }),
    spire: pop('spire', 'spire_a', null, { shadow: !XR, cap: 40 }), spire2: pop('spire2', 'spire_b', null, { shadow: !XR, cap: 40 }),
    vessel: pop('vessel', 'vessel_a', null, { cap: 40 }), vessel2: pop('vessel2', 'vessel_b', null, { cap: 40 }),
    pod: pop('pod', 'pod_a', null, { cap: 40 }), fringe: pop('fringe', 'fringe_a', null, { cap: 60, tintK: 0.2 }),
    orchid: pop('orchid', 'orchid_a', null, { cap: 60, tintK: 0.12 }), orchid2: pop('orchid2', 'orchid_b', null, { cap: 60, tintK: 0.12 }),
    rock: pop('rock', 'rock_a', null, { cap: 60 }), rock2: pop('rock2', 'rock_b', null, { cap: 60 }),
  };

  // architecture: porous vaults and domes span the basin; curtains of filaments fall from them to the ground
  const fil = makeFilaments(group, XR ? 4000 : 11000, 0.05);
  const vaultSpots = [];
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * 6.28 + r() * 0.6, d = 150 + r() * 260, x = Math.cos(a) * d, z = Math.sin(a) * d - 60;
    const s = 170 + r() * 160; const P_ = k % 2 ? T.dome : T.vault;
    const ent = place(P_, { x, z, s, ry: r() * 6.28, species: 'canopy', sink: 0.02 });
    if (ent) vaultSpots.push(ent);
  }
  // hang points from the canopies' undersides
  const canopyGeo = { vault: T.vault.hi[0].geo, dome: T.dome.hi[0].geo };
  const curtainCol = (oil) => new THREE.Color(oil >= 0 ? OILS[oil].color : '#ffffff').lerp(new THREE.Color(1, 0.95, 0.88), 0.45);
  for (const ent of vaultSpots) {
    const g = canopyGeo[ent.c.P.key], p = g.attributes.position, nrm = g.attributes.normal;
    const M = new THREE.Matrix4().compose(ent.pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ent.ry, 0)), new THREE.Vector3().setScalar(ent.scale));
    const nHang = Math.round((XR ? 400 : 1100) / vaultSpots.length * 1.0);
    for (let k = 0, tries = 0; k < nHang && tries < nHang * 30; tries++) {
      const i = Math.floor(r() * p.count); if (nrm.getY(i) > -0.25) continue;   // undersides only (Y-up in the page)
      const a = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(M);
      const ground = terrainY(a.x, a.z); if (a.y - ground < 8) continue;
      const t = territory(a.x, a.z);
      const len = (a.y - ground) * (0.35 + 0.65 * r());
      fil.add(a, len, curtainCol(t).multiplyScalar(0.7 + 0.5 * r()));
      k++;
    }
  }

  // rooted and hanging life, by territory
  const tipsOf = (name) => (tips[name] || []).map(([x, y, z]) => new THREE.Vector3(x, z, -y));   // Blender Z-up → page Y-up
  const occupied = [];
  const free = (x, z, rad) => occupied.every(([ox, oz, or]) => Math.hypot(x - ox, z - oz) > rad + or) && Math.hypot(x, z) > 14 && Math.hypot(x, z - 30) > 26 + rad;
  const glade = (x, z) => Math.hypot(x, z) < 28;
  let budget = { trees: Math.round(64 * Q), big: Math.round(150 * Q) };
  for (let t = 0, placed = 0; t < 4000 && placed < budget.trees; t++) {
    const a = r() * 6.28, d = 30 + Math.sqrt(r()) * RW, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const ter = territory(x, z); if (ter < 0 || Math.hypot(x, z) < 70) continue;
    const kind = { frank: 'resin', bay: 'laurel', rosemary: 'needle', lavender: 'weep' }[OILS[ter].id] || (r() < 0.5 ? 'weep' : 'laurel');
    const s = { resin: 110 + r() * 80, laurel: 80 + r() * 60, needle: 60 + r() * 50, weep: 100 + r() * 70 }[kind];
    if (!free(x, z, s * 0.18) || riverDist(x, z) < 18) continue;
    occupied.push([x, z, s * 0.18]);
    const own = { resin: 'frank', laurel: 'bay', needle: 'rosemary', weep: 'lavender' }[kind];
    const ent = place(T[kind], { x, z, s, ry: r() * 6.28, oil: idx(own), species: 'tree_' + kind, sink: 0.01 });
    placed++;
    if (!ent) continue;
    // weeping crowns carry lavender veils and orchids; every crown drops a few strands
    const M = new THREE.Matrix4().compose(ent.pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ent.ry, 0)), new THREE.Vector3().setScalar(s));
    const tp = tipsOf({ resin: 'resin_3', laurel: 'laurel_5', needle: 'needle_7', weep: 'weep_9' }[kind]);
    tp.forEach((p, k) => {
      const wp = p.clone().applyMatrix4(M); const ground = terrainY(wp.x, wp.z);
      if (kind === 'weep') {
        if (k % 31 === 7 && Math.hypot(wp.x, wp.z) < 260) place(k % 2 ? T.orchid : T.orchid2, { x: wp.x, z: wp.z, y: wp.y, s: 9 + r() * 8, ry: r() * 6.28, oil: idx('lavender'), species: 'orchid' });
        for (let j = 0; j < 5; j++) fil.add(wp.clone().add(new THREE.Vector3((r() - 0.5) * 3, 0, (r() - 0.5) * 3)), (wp.y - ground) * (0.4 + 0.55 * r()), new THREE.Color('#c4b2ff').lerp(new THREE.Color('#ffe8f4'), r() * 0.5));
      } else if (k % 3 === 0) fil.add(wp, (wp.y - ground) * 0.3 * r(), curtainCol(idx(own)).multiplyScalar(0.6));
    });
  }
  // middle-size life: towers, vessels, pods, fringe groves, by territory
  for (let t = 0, placed = 0; t < 8000 && placed < budget.big; t++) {
    const a = r() * 6.28, d = 16 + Math.sqrt(r()) * RW, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const ter = territory(x, z); if (ter < 0) continue;
    const id = OILS[ter].id; let P_, s, sp;
    if (id === 'frank') { const v = r() < 0.6; P_ = v ? (r() < 0.5 ? T.spire : T.spire2) : (r() < 0.5 ? T.vessel : T.vessel2); s = v ? 24 + r() * 46 : 16 + r() * 28; sp = v ? 'spire' : 'vessel'; }
    else if (id === 'bay') { P_ = T.pod; s = 12 + r() * 18; sp = 'pod'; }
    else if (id === 'rose') { P_ = T.fringe; s = 14 + r() * 26; sp = 'fringe'; }
    else if (id === 'rosemary' || id === 'peppermint') { P_ = r() < 0.5 ? T.rock : T.rock2; s = 10 + r() * 24; sp = 'stone'; }
    else if (id === 'lavender') { P_ = T.fringe; s = 10 + r() * 14; sp = 'fringe'; }
    else { P_ = r() < 0.5 ? T.vessel2 : T.pod; s = 10 + r() * 16; sp = P_ === T.pod ? 'pod' : 'vessel'; }
    if (!free(x, z, s * 0.35) || riverDist(x, z) < 12) continue;
    occupied.push([x, z, s * 0.35]);
    place(P_, { x, z, s, ry: r() * 6.28, oil: sp === 'stone' ? -1 : ter, species: sp, sink: sp === 'stone' ? 0.3 : 0.03 });
    placed++;
  }
  // the glade where you land: one of each, close
  [['pod', 4, -40, 16, 'bay'], ['fringe', -22, -34, 18, 'rose'], ['fringe', 24, -38, 15, 'rose'], ['spire', 12, -70, 40, 'frank'], ['vessel', -28, -64, 28, 'frank']].forEach(([k, x, z, s, oil]) => { occupied.push([x, z, s * 0.3]); place(T[k], { x, z, s, ry: r() * 6.28, oil: idx(oil), species: k }); });

  // ---------------- glass orb clusters on tall stalks (single-ring citrus: spheres and bells), sized like trees
  const orbCap = Math.round(380 * Q);
  const stalkGeo = vcolor(tubeAlong([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.04, 0.35, 0), new THREE.Vector3(-0.03, 0.7, 0.02), new THREE.Vector3(0, 1.02, 0)], 0.016, 0.006, 14, 6), (x, y, z, c) => c.setRGB(0.75 + 0.2 * y, 0.7 + 0.2 * y, 0.65 + 0.2 * y));
  const orbA = orgAttrs(stalkGeo, orbCap);
  const ballGeo = (() => { const rr = rng(5), list = []; for (let k = 0; k < 16; k++) { const sp = new THREE.IcosahedronGeometry(0.045 + rr() * 0.07, 2); sp.translate((rr() - 0.5) * 0.24, 1.02 + rr() * 0.2, (rr() - 0.5) * 0.24); list.push(sp); } return mergeAll(list); })();
  for (const k in orbA) ballGeo.setAttribute(k, orbA[k]);
  const glass = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
    vertexShader: `#include <common>
      #include <fog_pars_vertex>
      attribute float aPulse; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec3 vC; varying float vPu;
      void main(){ vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position,1.0);
        vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = normalize(-mvPosition.xyz); vP = position*40.0;
        vC = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #endif
        vPu = aPulse; gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec3 vC; varying float vPu;
      float hs(vec3 p){ p = fract(p*0.3183 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){ float f = 1.0 - abs(dot(normalize(vN), vV)); float rim = pow(f, 2.0);
        vec3 cell = floor(vP); float sp = step(0.93, hs(cell)) * (0.5 + 0.5*sin(uTime*2.0 + hs(cell + 3.0)*30.0));
        vec3 c = vC*(0.25 + 1.6*rim) + vec3(1.0, 0.95, 0.85)*sp*1.4 + vC*vPu*1.5 + vec3(1.0)*pow(f, 7.0)*0.7;
        gl_FragColor = vec4(c, clamp(0.18 + rim*0.8 + sp*0.6 + vPu*0.3, 0.0, 1.0));
        #include <fog_fragment>
      }`,
  });
  glass.uniforms.uTime = U.uTime;
  const stalkMat = patch(new P({ vertexColors: true, roughness: 0.3, clearcoat: 0.8, sheen: 0.5 }), { trans: 0.15, org: true, key: 'stalk', caustic: 0.4, sway: 0.004 });
  const orbMesh = new THREE.InstancedMesh(stalkGeo, stalkMat, orbCap); orbMesh.count = 0; orbMesh.frustumCulled = false; group.add(orbMesh); pickables.push(orbMesh);
  const ballMesh = new THREE.InstancedMesh(ballGeo, glass, orbCap); ballMesh.count = 0; ballMesh.frustumCulled = false; ballMesh.renderOrder = 6; group.add(ballMesh);
  const orbEnts = [];
  for (let t = 0; t < 6000 && orbMesh.count < orbCap; t++) {
    const a = r() * 6.28, d = 20 + Math.sqrt(r()) * RW, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const ter = territory(x, z); const want = { orange: 0.9, peppermint: 0.5, rose: 0.25, lavender: 0.2 }[ter >= 0 ? OILS[ter].id : ''] || 0.04;
    if (r() > want || Math.hypot(x, z - 30) < 55) continue;
    const s = 12 + r() * 30, i = orbMesh.count++; ballMesh.count = orbMesh.count;
    const y = terrainY(x, z) - 0.2;
    mtx.compose(pv.set(x, y, z), q.setFromEuler(e.set((r() - 0.5) * 0.3, r() * 6.28, (r() - 0.5) * 0.3)), sv.setScalar(s)); orbMesh.setMatrixAt(i, mtx); ballMesh.setMatrixAt(i, mtx);
    const oc = new THREE.Color(OILS[Math.max(0, ter)].color).lerp(new THREE.Color(1, 0.92, 0.8), 0.15); orbMesh.setColorAt(i, new THREE.Color(1, 1, 1)); ballMesh.setColorAt(i, oc.multiplyScalar(1.3));
    const ent = { c: { A: orbA, P: { key: 'orb' } }, i, oil: ter, species: 'orbs', pos: new THREE.Vector3(x, y, z), scale: s, center: new THREE.Vector3(x, y + s, z), pulse: -99, pcol: new THREE.Color(), grow: 1, layer: OILS[Math.max(0, ter)].layer };
    orbEnts.push(ent); entries.push(ent);
  }
  orbMesh.userData.ents = orbEnts;

  // ---------------- moss: soft masses clinging to the ground and the roots (green from leaf oils)
  {
    const geo = new THREE.IcosahedronGeometry(1, 2); const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); const k = 1 + 0.25 * (fbm2(v.x * 3 + v.z, v.y * 3) - 0.5) + 0.12 * (vn(v.x * 9, v.y * 9 + v.z * 7) - 0.5); p.setXYZ(i, v.x * k, v.y * k * 0.6, v.z * k); }
    geo.computeVertexNormals(); vcolor(geo, (x, y, z, c) => c.setRGB(0.9 + 0.1 * y, 0.95, 0.85));
    const n = Math.round(900 * Q); orgAttrs(geo, n);
    const mat = patch(new P({ vertexColors: true, roughness: 0.95, sheen: 1, sheenRoughness: 0.9, sheenColor: 0xd8f0a0 }), { grain: 2.2, grainScale: 8, caustic: 0.9, org: true, key: 'moss' });
    const im = new THREE.InstancedMesh(geo, mat, n); const green = new THREE.Color('#6f8a4a').lerp(new THREE.Color(OILS[idx('bay')].color), 0.3);
    let k = 0;
    for (let t = 0; t < 20000 && k < n; t++) {
      const a = r() * 6.28, d = 10 + Math.sqrt(r()) * RW, x = Math.cos(a) * d, z = Math.sin(a) * d, ter = territory(x, z);
      const want = { bay: 0.9, rosemary: 0.6, lavender: 0.35, frank: 0.4 }[ter >= 0 ? OILS[ter].id : ''] || 0.12; if (r() > want || Math.hypot(x, z - 30) < 22) continue;
      const s = 2 + r() * r() * 14; mtx.compose(pv.set(x, terrainY(x, z) - s * 0.2, z), q.setFromEuler(e.set(0, r() * 6, 0)), sv.set(s * (1 + r() * 0.6), s, s * (1 + r() * 0.6)));
      im.setMatrixAt(k, mtx); im.setColorAt(k, green.clone().lerp(new THREE.Color(OILS[Math.max(0, ter)].color), 0.15).multiplyScalar(0.7 + 0.5 * r())); k++;
    }
    im.count = k; im.computeBoundingSphere(); im.receiveShadow = true; group.add(im);
  }

  // ---------------- ground cover near you: polyps (crowns count their oil's note) and blades, in chunks
  const cover = [];
  {
    const byPet = {}; present.forEach((i) => { (byPet[PETALS[OILS[i].note]] ||= []).push(i); });
    const per = Math.round((XR ? 2000 : 4200) / Object.keys(byPet).length);
    for (const [pet, oils] of Object.entries(byPet)) {
      const geo = polypGeo(+pet); orgAttrs(geo, per);
      const mat = patch(new P({ vertexColors: true, roughness: 0.5, sheen: 0.7 }), { sway: 0.9, trans: 0.2, org: true, key: 'polyp', caustic: 0.8 });
      const im = new THREE.InstancedMesh(geo, mat, per); let k = 0;
      for (let t = 0; t < per * 12 && k < per; t++) {
        const a = r() * 6.28, d = Math.sqrt(r()) * 260, x = Math.cos(a) * d, z = Math.sin(a) * d - 30, ter = territory(x, z);
        if (!oils.includes(ter) && r() > 0.15) continue; if (riverDist(x, z) < 9) continue;
        const s = 3 + r() * r() * 9; mtx.compose(pv.set(x, terrainY(x, z) - 0.1, z), q.setFromEuler(e.set((r() - 0.5) * 0.3, r() * 6.28, (r() - 0.5) * 0.3)), sv.setScalar(s));
        im.setMatrixAt(k, mtx); im.setColorAt(k, new THREE.Color(OILS[oils[k % oils.length]].color).lerp(new THREE.Color('#f2ece4'), 0.2 + r() * 0.3)); k++;
      }
      im.count = k; im.computeBoundingSphere(); im.receiveShadow = true; group.add(im); cover.push(im);
    }
    const geo = bladeGeo(); const nB = XR ? 2500 : 6000; orgAttrs(geo, nB);
    const mat = patch(new P({ vertexColors: true, roughness: 0.6, sheen: 0.5, side: THREE.DoubleSide }), { sway: 0.6, trans: 0.08, org: true, key: 'blade', caustic: 0.6 });
    const im = new THREE.InstancedMesh(geo, mat, nB);
    for (let k = 0; k < nB; k++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 300, x = Math.cos(a) * d + Math.sin(k) * 3, z = Math.sin(a) * d - 30;
      const s = 2 + r() * r() * 6; mtx.compose(pv.set(x, terrainY(x, z) - 0.05, z), q.setFromEuler(e.set((r() - 0.5) * 0.4, r() * 6.28, (r() - 0.5) * 0.4)), sv.set(s, s * (1 + r()), s));
      im.setMatrixAt(k, mtx); const ter = territory(x, z); im.setColorAt(k, palette.floor.clone().lerp(new THREE.Color(OILS[Math.max(0, ter)].color), 0.45).multiplyScalar(0.25 + 0.2 * r()));
    }
    im.computeBoundingSphere(); im.receiveShadow = true; group.add(im); cover.push(im);
  }

  // ---------------- floating life through the whole water column
  const floaters = [];
  function floatPool(geo, mat, n, { y0, y1, size, rise, spin, oilId, near = 1 }) {
    const cap = n + 120; const A = orgAttrs(geo, cap); const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.frustumCulled = false; group.add(m);
    const list = []; const oi = idx(oilId);
    const spawn = (p, s, born = -99) => { if (list.length >= cap) return null; const f = { p: p.clone(), v: new THREE.Vector3((r() - 0.5) * 0.3, rise * (0.5 + r()), (r() - 0.5) * 0.3), s, ph: r() * 6.28, rot: new THREE.Euler(r() * 0.4, r() * 6, r() * 0.4), born, i: list.length }; list.push(f); m.count = list.length; return f; };
    for (let k = 0, t = 0; k < n && t < n * 30; t++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * RW * near, x = Math.cos(a) * d, z = Math.sin(a) * d, ter = territory(x, z);
      if (ter !== oi && r() > 0.25) continue;
      if (Math.hypot(x, z - 30) < 40) continue;
      spawn(new THREE.Vector3(x, terrainY(x, z) + y0 + r() * (y1 - y0), z), size[0] + r() * (size[1] - size[0])); k++;
    }
    const sys = { m, list, A, oil: oi, spawn, update(dt, t) {
      for (const f of list) {
        f.p.addScaledVector(f.v, dt * (0.5 + 0.5 * U.uCurrent.value)); f.p.x += Math.sin(t * 0.11 + f.ph) * dt * 0.8; f.p.z += Math.cos(t * 0.09 + f.ph) * dt * 0.8;
        const fy = terrainY(f.p.x, f.p.z); if (f.p.y > fy + y1 + 20) { f.p.y = fy + y0; f.g = 0; }
        { const dx = f.p.x - camL.x, dy = f.p.y - camL.y, dz = f.p.z - camL.z, dd = Math.hypot(dx, dy, dz), keep = f.s * 1.3 + 3; if (dd < keep && dd > 1e-3) { const push = (keep - dd) * Math.min(1, dt * 3) / dd; f.p.x += dx * push; f.p.y += dy * push; f.p.z += dz * push; } }
        f.g = Math.min(1, (f.g ?? 1) + dt * 0.25);
        const age = t - f.born, birth = age < 0 ? 1 : Math.min(1, age / 4);
        mtx.compose(pv.set(f.p.x, f.p.y + Math.sin(t * 0.6 + f.ph) * 0.8, f.p.z), q.setFromEuler(e.set(f.rot.x + Math.sin(t * 0.3 + f.ph) * 0.15, f.rot.y + t * spin, f.rot.z)), sv.setScalar(f.s * f.g * birth * (sys.fade ?? 1) * (1 + 0.05 * U.uBreath.value)));
        m.setMatrixAt(f.i, mtx);
      }
      m.instanceMatrix.needsUpdate = true;
    } };
    floaters.push(sys); return sys;
  }
  const lantern = floatPool(lanternGeo(), patch(new P({ vertexColors: true, roughness: 0.4, sheen: 0.8, sheenColor: 0xffd9a0, side: THREE.DoubleSide, transparent: true, opacity: 0.93 }), { trans: 1.2, org: true, key: 'lantern', caustic: 0.2 }),
    Math.round((60 + 420 * W('orange')) * Q), { y0: 60, y1: 210, size: [2.5, 8], rise: 0.6, spin: 0.05, oilId: 'orange' });
  const radio = floatPool(radiolarianGeo(), patch(new P({ vertexColors: true, roughness: 0.28, sheen: 0.6, sheenColor: 0xeaffea, clearcoat: 0.6 }), { trans: 0.45, org: true, key: 'radio', caustic: 0.5 }),
    Math.round((40 + 260 * W('rosemary')) * Q), { y0: 20, y1: 160, size: [1.5, 6], rise: 0.12, spin: 0.2, oilId: 'rosemary' });
  // peppermint: colonies that bud, and clouds of single cells (bacteria) everywhere
  const cellCap = XR ? 1500 : 4000, cellGeo = new THREE.IcosahedronGeometry(1, 2), cellA = orgAttrs(cellGeo, cellCap);
  const cellMesh = new THREE.InstancedMesh(cellGeo, membrane('#9ff0dc', { alpha: 0.6, core: 0.5 }), cellCap); cellMesh.count = 0; cellMesh.frustumCulled = false; cellMesh.renderOrder = 5; group.add(cellMesh);
  const colonies = [];
  const addColony = (p, s, born = -99) => { const k = { p: p.clone(), s, born, ph: r() * 6.28, buds: [], v: new THREE.Vector3((r() - .5) * .3, 0.08 + r() * 0.15, (r() - .5) * .3) }; const nb = 5 + Math.floor(r() * 5); for (let j = 0; j < nb; j++) k.buds.push({ d: new THREE.Vector3().randomDirection(), ph: r(), sub: r() < 0.6 ? new THREE.Vector3().randomDirection() : null }); colonies.push(k); return k; };
  for (let k = 0, t = 0; k < Math.round((25 + 220 * W('peppermint')) * Q) && t < 20000; t++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * RW, x = Math.cos(a) * d, z = Math.sin(a) * d; if (territory(x, z) !== idx('peppermint') && r() > 0.2) continue;
    if (Math.hypot(x, z - 30) < 40) continue; addColony(new THREE.Vector3(x, terrainY(x, z) + 10 + r() * 120, z), 1.2 + r() * 2.5); k++;
  }
  const cells = { list: colonies, spawn: (p, born) => addColony(p, 1.5 + r(), born), update(dt, t) {
    let n = 0; const put = (pos, s, pu) => { if (n >= cellCap) return; mtx.compose(pos, q.identity(), sv.setScalar(s)); cellMesh.setMatrixAt(n, mtx); cellA.aPulse.array[n] = pu; n++; };
    for (const k of colonies) {
      k.p.addScaledVector(k.v, dt * (0.5 + 0.5 * U.uCurrent.value)); const fy = terrainY(k.p.x, k.p.z); if (k.p.y > fy + 190) k.p.y = fy + 8;
      { const d = k.p.clone().sub(camL), dd = d.length(), keep = k.s * 3.5 + 3; if (dd < keep && dd > 1e-3) k.p.addScaledVector(d, (keep - dd) * Math.min(1, dt * 3) / dd); }
      const age = t - k.born, birth = age < 0 ? 1 : THREE.MathUtils.smoothstep(age, 0, 5), S = k.s * birth * (this.fade ?? 1); if (S < 0.01) continue;
      const pu = k.pulseT ? Math.max(0, 1 - (t - k.pulseT) / 4) : 0;
      put(k.p, S, pu);
      for (const b of k.buds) { const cyc = (t * 0.045 + b.ph) % 1, gr = THREE.MathUtils.smoothstep(cyc, 0, 0.7), sep = THREE.MathUtils.smoothstep(cyc, 0.75, 1); const rb = S * (0.18 + 0.42 * gr) * (1 - sep);
        const c = pv.copy(b.d).multiplyScalar(S + rb * 0.75 + sep * S * 2.5).add(k.p); if (rb > 0.02) put(c.clone(), rb, pu); if (b.sub && gr > 0.5) { const rs_ = rb * 0.45 * (gr - 0.5) * 2; put(c.clone().addScaledVector(b.sub, rb + rs_ * 0.7), rs_, pu); } }
    }
    cellMesh.count = n; cellMesh.instanceMatrix.needsUpdate = true; cellA.aPulse.needsUpdate = true;
  } };
  floaters.push(cells);
  // bacteria: tiny luminous rods in their thousands, drifting with the current, coloured by the ground below them
  const bact = (() => {
    const n = XR ? 5000 : 16000, geo = new THREE.CapsuleGeometry(0.06, 0.25, 1, 4); const inst = new THREE.InstancedBufferGeometry().copy(geo); inst.instanceCount = n;
    const base = new Float32Array(n * 3), col = new Float32Array(n * 3), sd = new Float32Array(n);
    for (let k = 0; k < n; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 340, x = Math.cos(a) * d, z = Math.sin(a) * d - 20, ter = territory(x, z), c = new THREE.Color(OILS[Math.max(0, ter)].color).lerp(new THREE.Color(1, 1, 1), 0.35);
      base.set([x, terrainY(x, z) + 1 + Math.pow(r(), 2.2) * 120, z], k * 3); col.set([c.r, c.g, c.b], k * 3); sd[k] = r(); }
    inst.setAttribute('aB', new THREE.InstancedBufferAttribute(base, 3)); inst.setAttribute('aC', new THREE.InstancedBufferAttribute(col, 3)); inst.setAttribute('aS', new THREE.InstancedBufferAttribute(sd, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uCT: U.uCT, uFog: ctx.fogD, uK: { value: 1 } },
      vertexShader: `uniform float uCT, uK; attribute vec3 aB; attribute vec3 aC; attribute float aS; varying vec3 vC; varying float vA;
        void main(){ float t = uCT*(0.4 + aS*0.8) + aS*60.0;
          vec3 off = vec3(sin(t*0.37)*6.0 + sin(t*0.11)*14.0, sin(t*0.23 + aS*5.0)*4.0, cos(t*0.31)*6.0 + cos(t*0.13)*14.0);
          vec3 dir = normalize(vec3(cos(t*0.37), 0.3*cos(t*0.23), -sin(t*0.31)) + 0.001);
          vec3 up = vec3(0,1,0); vec3 x = normalize(cross(up, dir)); vec3 y = cross(dir, x);
          vec3 p = aB + off + (x*position.x + dir*position.y + y*position.z)*(0.8 + aS*1.4)*uK;
          vec4 mv = viewMatrix*modelMatrix*vec4(p,1.); vC = aC; vA = smoothstep(0.5, 3.0, -mv.z);
          gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uFog; varying vec3 vC; varying float vA; void main(){ float a = 0.55*vA; gl_FragColor = vec4(vC*a, a); }` });
    const mesh = new THREE.Mesh(inst, m); mesh.frustumCulled = false; group.add(mesh); return mesh;
  })();

  // ---------------- light from deep inside the basin (the glow in the pictures), shafts from the surface, motes
  const glows = [];
  {
    const gm = (c) => new THREE.SpriteMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, map: (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'); const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,255,255,0.55)'); g.addColorStop(0.5, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(cv); })() });
    const spots = [[0.6, 360, 30], [2.6, 420, 70], [4.4, 330, 45]];
    spots.forEach(([a, d, h], k) => { const s = new THREE.Sprite(gm(palette.light.clone().lerp(new THREE.Color(OILS[present[k % present.length]].color), 0.35))); const x = Math.cos(a) * d, z = Math.sin(a) * d; s.position.set(x, terrainY(x, z) + h, z); s.scale.setScalar(260); s.renderOrder = 1; group.add(s); glows.push(s); });
  }
  const shafts = [];
  {
    const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { uTime: U.uTime, uSeed: { value: 0 }, uCol: { value: palette.light.clone() } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform float uTime, uSeed; uniform vec3 uCol; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(abs(dot(vN, vV)), 2.0); float fl = 0.6 + 0.4*sin(uTime*0.25 + uSeed*7.0 + vUv.x*9.0); float a = f*smoothstep(0.0, 0.5, vUv.y)*(1.0 - smoothstep(0.92, 1.0, vUv.y))*fl*0.045; gl_FragColor = vec4(uCol*a, a); }' });
    for (let k = 0; k < (XR ? 8 : 18); k++) { const m = sm.clone(); m.uniforms.uTime = U.uTime; m.uniforms.uSeed = { value: r() }; const rad = 6 + r() * 18; const s = new THREE.Mesh(new THREE.CylinderGeometry(rad * 2, rad, 260, 28, 1, true), m); const a = r() * 6.28, d = r() * 320; s.position.set(Math.cos(a) * d, 120, Math.sin(a) * d - 40); s.rotation.set(0.08 + r() * 0.08, 0, -0.12 + r() * 0.1); s.renderOrder = 4; group.add(s); shafts.push(s); }
  }
  const motes = (() => {
    const n = XR ? 6000 : 16000, p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let k = 0; k < n; k++) { p.set([(r() - 0.5) * 500, r() * 220, (r() - 0.5) * 500 - 20], k * 3); s[k] = r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uCT: U.uCT, uCol: { value: palette.light.clone() } },
      vertexShader: 'uniform float uCT; attribute float aS; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y + uCT*(0.3 + aS*0.6), 220.0); p.x += sin(uCT*0.2 + aS*30.0)*3.0; vec4 mv = modelViewMatrix*vec4(p,1.); float d = -mv.z; vA = exp(-d*0.012)*(0.25 + 0.75*aS)*smoothstep(0.5, 4.0, d); gl_PointSize = (1.2 + aS*2.4)*(30.0/max(d,1.0)); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ float r = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,r)*vA*0.7; gl_FragColor = vec4(mix(uCol, vec3(1.0), 0.5)*a, a); }' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; group.add(pts); return pts;
  })();

  // ---------------- bursts released by drops
  const burst = (() => {
    const n = 3000, p = new Float32Array(n * 3), v = new Float32Array(n * 3), t0 = new Float32Array(n).fill(-99), c = new Float32Array(n * 3), k = new Float32Array(n);
    const g = new THREE.BufferGeometry(); for (const [nm, a, sz] of [['position', p, 3], ['aV', v, 3], ['aT', t0, 1], ['aC', c, 3], ['aK', k, 1]]) g.setAttribute(nm, new THREE.BufferAttribute(a, sz));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime },
      vertexShader: 'uniform float uTime; attribute vec3 aV; attribute float aT; attribute vec3 aC; attribute float aK; varying float vA; varying vec3 vC; void main(){ float age = uTime - aT; float life = 5.0 + aK*5.0; vA = age < 0.0 || age > life ? 0.0 : smoothstep(0.0,0.25,age)*(1.0 - age/life); vec3 p = position + aV*(1.0 - exp(-age*0.7))*3.0 + vec3(0.0, age*(1.2 - aK*1.6), 0.0); vec4 mv = modelViewMatrix*vec4(p,1.); vC = aC; gl_PointSize = (3.0 + aK*4.0)*(40.0/max(-mv.z,1.0)); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying float vA; varying vec3 vC; void main(){ float r = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,r)*vA; gl_FragColor = vec4(vC*a*1.8, a); }' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; group.add(pts); let j = 0;
    return (center, size, color, cnt = 260, kind = 0) => { const col = new THREE.Color(color); for (let i = 0; i < cnt; i++) { const s = j++ % n, d = new THREE.Vector3().randomDirection(); p.set([center.x + d.x * size * 0.2, center.y + d.y * size * 0.2, center.z + d.z * size * 0.2], s * 3); v.set([d.x * size * 0.5, Math.abs(d.y) * size * 0.4, d.z * size * 0.5], s * 3); t0[s] = U.uTime.value + Math.random() * 0.6; c.set([col.r, col.g, col.b], s * 3); k[s] = kind ? 0.6 + Math.random() * 0.4 : Math.random() * 0.4; } for (const a of ['position', 'aV', 'aT', 'aC', 'aK']) g.attributes[a].needsUpdate = true; };
  })();

  // ---------------- reactions
  const reacting = new Set(), growing = new Set();
  function lookup(hit) { if (hit.object === orbMesh) return orbEnts[hit.instanceId]; const c = hit.object.userData.chunk; return c ? c.list[hit.instanceId] : null; }
  function sprout(P_, near, opts) {
    for (let t = 0; t < 20; t++) { const a = Math.random() * 6.28, d = 6 + Math.random() * 18, x = near.x + Math.cos(a) * d, z = near.z + Math.sin(a) * d; if (!free(x, z, 3)) continue; occupied.push([x, z, 3]);
      const ent = place(P_, { x, z, grow: 0.001, born: U.uTime.value, ...opts }); if (ent) { growing.add(ent); ctx.onGrow && ctx.onGrow(opts.oil, ent.pos.clone()); } return ent; }
  }
  // a drop answers twice: the BEING reacts in its own way (and buds its own kind, tinted by the oil),
  // the OIL decides the colour and what rises from the touch (lanterns, cells, needles, veils, petals, spores or resin light)
  const tinted = (oi, k = 0.45) => new THREE.Color(1, 1, 1).lerp(new THREE.Color(OILS[oi].color), k);
  function offspring(ent, oi, n = 2) {
    const P_ = ent.c && ent.c.P && pops[ent.c.P.key]; if (!P_) return;
    for (let k = 0; k < n; k++) sprout(P_, ent.pos, { s: ent.scale * (0.35 + Math.random() * 0.25), ry: Math.random() * 6.28, oil: ent.oil >= 0 ? ent.oil : oi, species: ent.species, tint: tinted(oi) });
  }
  function strandsFrom(p, oi, n, spread, t, len = null) {
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, d = Math.random() * spread; const top = p.clone().add(new THREE.Vector3(Math.cos(a) * d, Math.random() * 4, Math.sin(a) * d)); fil.add(top, len ?? Math.max(4, top.y - terrainY(top.x, top.z)) * (0.3 + 0.6 * Math.random()), new THREE.Color(OILS[oi].color).lerp(new THREE.Color(1, 1, 1), 0.3 + Math.random() * 0.3), t + Math.random() * 1.5); }
  }
  function react(oi, point, ent) {
    const o = OILS[oi], col = new THREE.Color(o.color), t = U.uTime.value, sp = ent ? ent.species : 'ground';
    if (ent) { ent.pulse = t; ent.pcol.copy(col); reacting.add(ent); }
    // the same kind nearby answers softly, in a wave
    for (const x of entries) if (x !== ent && x.species === sp && x.pos.distanceTo(point) < 80) { x.pulse = t + x.pos.distanceTo(point) * 0.04; x.pcol.copy(col).multiplyScalar(0.4); reacting.add(x); }
    const size = ent ? Math.min(ent.scale * 0.5, 40) : 12;
    const rv = rivers.find((x) => x.oil === oi); if (rv) rv.glow.value = 2.2;
    // 1 · the being
    switch (sp) {
      case 'fringe': burst(point, size, col, 260, 1); offspring(ent, oi, 3); break;                       // a flower blooms and buds new flowers
      case 'orchid': strandsFrom(point, oi, 60, 4, t, 18 + Math.random() * 30); burst(point, size, col, 160, 1); break;   // ribbons let themselves down
      case 'pod': burst(point, size, '#f2f0c0', 300, 0); offspring(ent, oi, 1); break;                      // the seed splits again
      case 'spire': case 'vessel': U.uRing.value.set(ent.pos.x + group.position.x, ent.pos.z + group.position.z, t, 4); U.uRingCol.value.copy(col); offspring(ent, oi, 1); break;   // resin light spreads from the foot
      case 'tree_resin': case 'tree_laurel': case 'tree_needle': case 'tree_weep':
        strandsFrom(ent.pos.clone().add(new THREE.Vector3(0, ent.scale * 0.75, 0)), oi, 90, ent.scale * 0.35, t); burst(ent.pos.clone().add(new THREE.Vector3(0, ent.scale * 0.6, 0)), ent.scale * 0.5, col, 400, 1); offspring(ent, oi, 1); break;   // the crown rains strands; a sapling rises
      case 'canopy': strandsFrom(point, oi, 140, 14, t); break;                                             // a curtain falls from the vault
      case 'orbs': burst(ent.center, size, col, 360, 0); break;
      default: {                                                                                           // the glaze itself: the oil's own family grows there
        const fam = { frank: T.spire, bay: T.pod, rose: T.fringe, lavender: T.fringe, orange: T.pod, peppermint: T.rock, rosemary: T.rock }[o.id];
        if (fam && fam !== T.rock) sprout(fam, point, { s: 8 + Math.random() * 10, ry: Math.random() * 6.28, oil: oi, species: fam.key.replace(/2$/, ''), tint: tinted(oi, 0.3) });
        burst(point, 10, col, 200, 0);
      }
    }
    // 2 · the oil
    const at = ent ? ent.center.clone() : point.clone();
    switch (o.id) {
      case 'orange': for (let k = 0; k < 8; k++) { const f = lantern.spawn(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, Math.random() * 4, (Math.random() - 0.5) * 8)), 1.5 + Math.random() * 3, t + k * 0.3); if (f) f.v.y = 1.5 + Math.random() * 2; } ctx.flash && ctx.flash(col, 0.8); break;
      case 'peppermint': cells.spawn(at.clone().add(new THREE.Vector3(0, 4, 0)), t); colonies.forEach((k) => { if (k.p.distanceTo(at) < 60) k.pulseT = t; }); ctx.clear && ctx.clear(0.6); break;
      case 'rosemary': for (let k = 0; k < 5; k++) radio.spawn(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 12, 2 + Math.random() * 8, (Math.random() - 0.5) * 12)), 1.2 + Math.random() * 2.5, t + k * 0.3); ctx.clear && ctx.clear(0.8); break;
      case 'lavender': fil.mat.uniforms.uReact.value.set(at.x, at.y, at.z, t); if (sp !== 'orchid' && sp !== 'canopy') strandsFrom(at.clone().add(new THREE.Vector3(0, 30, 0)), oi, 50, 10, t); break;
      case 'rose': burst(at.clone().add(new THREE.Vector3(0, 6, 0)), 24, '#ffc2d6', 300, 1); break;
      case 'bay': burst(at, 18, '#e6e9a0', 260, 0); break;
      case 'frank': if (sp !== 'spire' && sp !== 'vessel') { U.uRing.value.set(at.x + group.position.x, at.z + group.position.z, t, 3); U.uRingCol.value.copy(col); } break;
    }
  }
  // a scent from the recorded session arrives: its oils' rivers swell and their territories pulse
  function surge(oils, near) { const t = U.uTime.value; for (const oi of oils) { const rv = rivers.find((x) => x.oil === oi); if (rv) rv.glow.value = 2.5; for (const x of entries) if (x.oil === oi && x.pos.distanceTo(near) < 160) { x.pulse = t + x.pos.distanceTo(near) * 0.02; x.pcol.set(OILS[oi].color).multiplyScalar(0.6); reacting.add(x); } } }

  const fade = { top: 1, heart: 1, base: 1 };
  const camL = new THREE.Vector3();
  function update(dt, t, camWorld, q = 1) {
    camL.copy(camWorld).sub(group.position);
    for (const f of floaters) f.update(dt, t);
    for (const rv of rivers) rv.glow.value += (0.6 - rv.glow.value) * Math.min(1, dt * 0.25);
    // level of detail per chunk
    for (const c of chunks) {
      const d = Math.hypot(camL.x - c.cx, camL.z - c.cz);
      const near = d < c.P.lod * q, vis = d < c.P.far * (0.4 + 0.6 * q);
      c.meshes.forEach((m) => { m.visible = vis && (near || !c.lods.length); });
      c.lods.forEach((m) => { m.visible = vis && !near; });
    }
    const touched = new Set();
    for (const x of reacting) { const a = t - x.pulse, p = a < 0 ? 0 : a < 0.6 ? a / 0.6 : Math.exp(-(a - 0.6) * 0.5); x.c.A.aPulse.array[x.i] = p; x.c.A.aPC.array.set([x.pcol.r, x.pcol.g, x.pcol.b], x.i * 3); touched.add(x.c.A); if (a > 10) { x.c.A.aPulse.array[x.i] = 0; reacting.delete(x); } }
    for (const x of growing) { const a = (t - x.growT) / 8; x.grow = Math.min(1, THREE.MathUtils.smootherstep(a, 0, 1) + 0.001); x.c.A.aGrow.array[x.i] = x.grow; touched.add(x.c.A); if (a >= 1) growing.delete(x); }
    for (const x of entries) { if (!x.layer) continue; const f = fade[x.layer]; if (f >= 1 && !x.fading) continue; x.fading = true; x.c.A.aGrow.array[x.i] = x.grow * f; touched.add(x.c.A); }
    for (const A of touched) A.aPulse.needsUpdate = A.aPC.needsUpdate = A.aGrow.needsUpdate = true;
  }
  function evaporate(layer, f) { fade[layer] = f; if (layer === 'top') { lantern.fade = radio.fade = cells.fade = f; bact.material.uniforms.uK.value = f; } if (layer === 'heart') fil.mat.uniforms.uFade.value = f; }
  // what grew, and why (the research behind each family)
  const MOL = { orange: 'limonene · one ring → spheres, bells, orbs', peppermint: 'menthol · one ring → round cells that bud', rosemary: 'cineole + camphor · caged rings → needles, cages, branching', lavender: 'linalool · open chain → ribbons, veils, filaments', rose: 'citronellol · open chain → fringes and petals', bay: '1,8-cineole · caged ether → branching laurels, leaf crowns', frank: 'α-pinene · two rings → gnarled resin trees, towers' };
  const ZONE = { top: 'top note → floats in the upper water', heart: 'heart note → hangs in the middle water', base: 'base note → roots and towers' };
  const terrCount = {}; for (let k = 0; k < 1200; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * RW, t_ = territory(Math.cos(a) * d, Math.sin(a) * d); terrCount[t_] = (terrCount[t_] || 0) + 1; }
  const legend = present.map((i) => ({ oil: OILS[i], share: Math.round(100 * weights[i]), ground: Math.round(100 * (terrCount[i] || 0) / 1200), why: MOL[OILS[i].id], zone: ZONE[OILS[i].layer], arms: PETALS[OILS[i].note] }));
  return { group, update, react, surge, lookup, pickables: [...pickables, orbMesh], entries, evaporate, burst, terrainY, territory, rivers, legend,
    species: { lantern: { list: lantern.list }, radio: { list: radio.list }, cells: { list: colonies } }, fil };
}

function mergeAll(list0) {
  const list = list0.map((g) => (g.index ? g.toNonIndexed() : g)); let n = 0; list.forEach((g) => { n += g.attributes.position.count; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  list.forEach((g) => { const gg = g.index ? g.toNonIndexed() : g; pos.set(gg.attributes.position.array, o * 3); nor.set(gg.attributes.normal.array, o * 3); o += gg.attributes.position.count; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g;
}
