// ACCORD — the living systems that move every frame. Each one belongs to an oil and follows its layer:
// top notes FLOAT (orange lanterns, peppermint cells, rosemary radiolarians) · heart notes HANG (lavender filaments)
// · the ground carpet roots everything, coloured by the blend.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OILS, PETALS } from './data.js';
import { patch, membrane, U } from './shaders.js';

export const rng = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };
const P = THREE.MeshPhysicalMaterial;

export function orgAttrs(geo, cap) {
  const a = {
    aPulse: new THREE.InstancedBufferAttribute(new Float32Array(cap), 1), aPC: new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3),
    aGrow: new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(1), 1), aPhase: new THREE.InstancedBufferAttribute(new Float32Array(cap), 1),
  };
  for (const k in a) { a[k].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a[k]); }
  for (let i = 0; i < cap; i++) a.aPhase.array[i] = Math.random();
  return a;
}
export function vcolor(geo, fn) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(p.getX(i), p.getY(i), p.getZ(i), col); c.set([col.r, col.g, col.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}
export function tubeAlong(points, r0, r1, seg = 24, rad = 8) {
  const curve = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(curve, seg, 1, rad, false);
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / (rad + 1)) / seg, c = curve.getPointAt(Math.min(t, 1)), r = r0 + (r1 - r0) * t;
    p.setXYZ(i, c.x + n.getX(i) * r, c.y + n.getY(i) * r, c.z + n.getZ(i) * r);
  }
  g.computeVertexNormals(); return g;
}

// ------------------------------------------------------------------ ORANGE: peel lanterns (bell · uplift · E → 4 ribs)
export function lanternGeo() {
  const pts = []; for (let i = 0; i <= 22; i++) { const t = i / 22, y = 1 - t; const r = Math.sin(Math.PI * Math.pow(t, 0.8)) * (0.42 + 0.1 * t) + 0.02; pts.push(new THREE.Vector2(Math.max(r, 0.01), y * 1.1 - 0.1)); }
  const body = new THREE.LatheGeometry(pts, 36);
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), k = 1 + 0.12 * Math.cos(4 * a) + 0.03 * Math.cos(16 * a); p.setXYZ(i, x * k, y, z * k); }
  body.computeVertexNormals();
  const parts = [body];
  for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2, r = 0.36; const pts2 = []; for (let k = 0; k <= 6; k++) pts2.push(new THREE.Vector3(Math.cos(a) * (r - k * 0.025), -0.12 - k * 0.14, Math.sin(a) * (r - k * 0.025) + Math.sin(k + j) * 0.03)); parts.push(tubeAlong(pts2, 0.018, 0.004, 16, 6)); }
  let g = mergeGeometries(parts.map((x) => x.toNonIndexed ? x.index ? x.toNonIndexed() : x : x));
  return vcolor(g, (x, y, z, c) => c.set('#f3b04a').lerp(new THREE.Color('#d9542a'), THREE.MathUtils.clamp(0.4 - y * 0.6, 0, 1)).lerp(new THREE.Color('#ffe2a0'), THREE.MathUtils.clamp(y - 0.5, 0, 1) * 0.8));
}
// ------------------------------------------------------------------ ROSEMARY: radiolarians (reed · focus · cineole cage)
export function radiolarianGeo() {
  const ico = new THREE.IcosahedronGeometry(0.5, 1), pos = ico.attributes.position, parts = [], seen = new Set();
  const v = (i) => new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
  for (let i = 0; i < pos.count; i += 3) for (const [a, b] of [[i, i + 1], [i + 1, i + 2], [i + 2, i]]) {
    const A = v(a), B = v(b), key = [A.toArray().map((x) => x.toFixed(3)).join(), B.toArray().map((x) => x.toFixed(3)).join()].sort().join('|');
    if (seen.has(key)) continue; seen.add(key);
    const mid = A.clone().add(B).multiplyScalar(0.5).multiplyScalar(1.06);
    parts.push(tubeAlong([A, mid, B], 0.016, 0.016, 6, 5));
  }
  const dirs = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  for (let i = 0; i < dirs.count; i += 3) {
    const d = new THREE.Vector3(dirs.getX(i) + dirs.getX(i + 1) + dirs.getX(i + 2), dirs.getY(i) + dirs.getY(i + 1) + dirs.getY(i + 2), dirs.getZ(i) + dirs.getZ(i + 1) + dirs.getZ(i + 2)).normalize();
    parts.push(tubeAlong([d.clone().multiplyScalar(0.45), d.clone().multiplyScalar(1.0), d.clone().multiplyScalar(1.7)], 0.045, 0.003, 8, 6));
  }
  parts.push(new THREE.IcosahedronGeometry(0.3, 2));
  const g = mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)));
  return vcolor(g, (x, y, z, c) => { const r = Math.hypot(x, y, z); c.set('#f4fbf2').lerp(new THREE.Color('#b8e0b0'), THREE.MathUtils.clamp((r - 0.45) * 1.2, 0, 1)); if (r < 0.32) c.set('#eaffc0'); });
}
// ------------------------------------------------------------------ GROUND: polyps whose crowns count their oil's note (C…B → 2…8 arms)
export function polypGeo(n) {
  const stalk = new THREE.LatheGeometry([[0.05, 0], [0.04, 0.12], [0.032, 0.3], [0.045, 0.38], [0.02, 0.42], [0.001, 0.43]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
  const parts = [stalk];
  for (let j = 0; j < n; j++) { const a = j / n * Math.PI * 2; const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); parts.push(tubeAlong([new THREE.Vector3(0, 0.4, 0), d.clone().multiplyScalar(0.1).setY(0.47), d.clone().multiplyScalar(0.2).setY(0.46), d.clone().multiplyScalar(0.25).setY(0.38)], 0.014, 0.004, 5, 4)); }
  const g = mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)));
  return vcolor(g, (x, y, z, c) => { const t = THREE.MathUtils.clamp(y / 0.45, 0, 1); c.setRGB(0.42 + 0.58 * t, 0.4 + 0.6 * t, 0.42 + 0.58 * t); });
}
export function bladeGeo() {
  const seg = 8, p = [], idx = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg, w = 0.05 * (1 - t * 0.85); p.push(-w, t, 0.08 * t * t, w, t, 0.08 * t * t); }
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals();
  return vcolor(g, (x, y, z, c) => c.setRGB(0.35 + 0.5 * y, 0.38 + 0.5 * y, 0.36 + 0.45 * y));
}

// a pool of instanced bodies with JS-driven motion
function pool(geo, mat, cap, scene) {
  const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
  m.castShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m;
}

export function buildSpecies(ctx) {
  const { group, weights, floorY, palette, quality } = ctx;
  const Q = quality === 'xr' ? 0.55 : 1;
  const r = rng(1234);
  const W = (id) => weights[OILS.findIndex((o) => o.id === id)];
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  const systems = [];

  // ---------------- floaters (orange lanterns, rosemary radiolarians)
  function floaters(geo, mat, n, cap, { yMin, yMax, size, rise, spin, oil, glow }) {
    const g = geo; const A = orgAttrs(g, cap); const mesh = pool(g, mat, cap, group);
    const list = [];
    const spawn = (p, s, born = -99) => {
      if (list.length >= cap) return null;
      const f = { p: p.clone(), v: new THREE.Vector3((r() - 0.5) * 0.1, rise * (0.6 + r() * 0.8), (r() - 0.5) * 0.1), s, ph: r() * 6.28, rot: new THREE.Euler(r() * 0.4, r() * 6, r() * 0.4), born, i: list.length };
      list.push(f); mesh.count = list.length; return f;
    };
    for (let i = 0; i < n; i++) { const a = r() * 6.28, d = 3 + Math.pow(r(), 0.7) * 50; spawn(new THREE.Vector3(Math.cos(a) * d, yMin + r() * (yMax - yMin), Math.sin(a) * d - 4), size[0] + r() * (size[1] - size[0])); }
    const sys = {
      mesh, list, A, oil, glow, spawn,
      update(dt, t) {
        for (const f of list) {
          f.p.addScaledVector(f.v, dt);
          f.p.x += Math.sin(t * 0.21 + f.ph) * dt * 0.25; f.p.z += Math.cos(t * 0.17 + f.ph) * dt * 0.25;
          const fy = floorY(f.p.x, f.p.z);
          if (f.p.y > fy + yMax) { f.p.y = fy + yMin * 0.5; f.grow = 0; }
          f.grow = Math.min(1, (f.grow ?? 1) + dt * 0.4);
          const bob = Math.sin(t * 0.8 + f.ph) * 0.15;
          const age = t - f.born, birth = age < 0 ? 1 : Math.min(1, age / 3);
          const s = f.s * f.grow * birth * (1 + 0.06 * U.uBreath.value) * (sys.fade ?? 1);
          e.set(f.rot.x + Math.sin(t * 0.3 + f.ph) * 0.15, f.rot.y + t * spin * (0.5 + (f.ph % 1)), f.rot.z);
          mtx.compose(pv.set(f.p.x, f.p.y + bob, f.p.z), q.setFromEuler(e), sv.setScalar(s));
          mesh.setMatrixAt(f.i, mtx);
        }
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
    systems.push(sys); return sys;
  }
  const lantern = floaters(lanternGeo(), patch(new P({ vertexColors: true, roughness: 0.4, sheen: 0.8, sheenColor: 0xffd9a0, side: THREE.DoubleSide, transparent: true, opacity: 0.93 }), { trans: 1.1, org: true, key: 'lantern', caustic: 0.2 }),
    Math.round((14 + 120 * W('orange')) * Q), 260, { yMin: 3, yMax: 26, size: [0.7, 1.9], rise: 0.12, spin: 0.08, oil: 0, glow: '#ffb64a' });
  const radio = floaters(radiolarianGeo(), patch(new P({ vertexColors: true, roughness: 0.28, sheen: 0.6, sheenColor: 0xeaffea, clearcoat: 0.6 }), { trans: 0.4, org: true, key: 'radio', caustic: 0.5 }),
    Math.round((10 + 70 * W('rosemary')) * Q), 200, { yMin: 2, yMax: 18, size: [0.45, 1.3], rise: 0.035, spin: 0.25, oil: 2, glow: '#c8f0b0' });

  // ---------------- PEPPERMINT: glass cells that bud new cells
  const cellGeo = new THREE.IcosahedronGeometry(1, 3); orgAttrs(cellGeo, 1); // aPulse for the membrane shader
  const cellCap = 1100;
  const cellGeoI = cellGeo.clone(); const cellA = orgAttrs(cellGeoI, cellCap);
  const cellMesh = new THREE.InstancedMesh(cellGeoI, membrane('#9ff0dc', { alpha: 0.6, core: 0.5 }), cellCap);
  cellMesh.count = 0; cellMesh.frustumCulled = false; cellMesh.renderOrder = 5; group.add(cellMesh);
  const colonies = [];
  const addColony = (p, size, born = -99) => {
    const k = { p: p.clone(), s: size, born, ph: r() * 6.28, buds: [] , v: new THREE.Vector3((r() - .5) * .08, 0.02 + r() * 0.04, (r() - .5) * .08) };
    const nb = 5 + Math.floor(r() * 4);
    for (let j = 0; j < nb; j++) { const d = new THREE.Vector3().randomDirection(); k.buds.push({ d, ph: r(), sub: r() < 0.5 ? new THREE.Vector3().randomDirection() : null }); }
    colonies.push(k); return k;
  };
  for (let i = 0; i < Math.round((8 + 46 * W('peppermint')) * Q); i++) { const a = r() * 6.28, d = 4 + Math.pow(r(), 0.8) * 45; addColony(new THREE.Vector3(Math.cos(a) * d, 3 + r() * 14, Math.sin(a) * d - 4), 0.35 + r() * 0.5); }
  const cells = {
    mesh: cellMesh, oil: 1, glow: '#bffff0', list: colonies,
    update(dt, t) {
      let n = 0;
      const put = (pos, s) => { if (n >= cellCap) return; mtx.compose(pos, q.identity(), sv.setScalar(s)); cellMesh.setMatrixAt(n, mtx); cellA.aPulse.array[n] = this.pulse?.get(colonies.indexOf(this._cur)) || 0; n++; };
      for (const k of colonies) {
        this._cur = k;
        k.p.addScaledVector(k.v, dt * (this.fade !== undefined ? 3 - 2 * this.fade : 1)); k.p.x += Math.sin(t * 0.13 + k.ph) * dt * 0.2;
        const fy = floorY(k.p.x, k.p.z); if (k.p.y > fy + 22) k.p.y = fy + 3;
        const age = t - k.born, birth = age < 0 ? 1 : THREE.MathUtils.smoothstep(age, 0, 5);
        const S = k.s * birth * (this.fade ?? 1) * (1 + 0.05 * U.uBreath.value);
        if (S < 0.01) continue;
        put(k.p, S);
        for (const b of k.buds) {
          const cyc = ((t * 0.045 + b.ph) % 1), grow = THREE.MathUtils.smoothstep(cyc, 0, 0.7), sep = THREE.MathUtils.smoothstep(cyc, 0.75, 1);
          const rb = S * (0.18 + 0.42 * grow) * (1 - sep);
          const c = pv.copy(b.d).multiplyScalar(S + rb * 0.75 + sep * S * 2.5).add(k.p);
          if (rb > 0.01) put(c.clone(), rb);
          if (b.sub && grow > 0.5) { const rs = rb * 0.45 * (grow - 0.5) * 2; put(c.clone().addScaledVector(b.sub, rb + rs * 0.7), rs); }
        }
      }
      cellMesh.count = n; cellMesh.instanceMatrix.needsUpdate = true; cellA.aPulse.needsUpdate = true;
    },
    spawn(p, born) { return addColony(p, 0.5 + r() * 0.4, born); },
  };
  systems.push(cells);

  // ---------------- LAVENDER: filaments that hang and let themselves down
  const fil = makeFilaments(group, 2600, 0.012);
  // floating veil bells (lavender) that trail filaments
  const bellGeo = new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI * 0.55); orgAttrs(bellGeo, 1);
  const bellCap = 80; const bellGeoI = bellGeo.clone(); const bellA = orgAttrs(bellGeoI, bellCap);
  const bellMesh = new THREE.InstancedMesh(bellGeoI, membrane('#c6b4ff', { alpha: 0.75, core: 0.15 }), bellCap); bellMesh.count = 0; bellMesh.frustumCulled = false; bellMesh.renderOrder = 5; group.add(bellMesh);
  const bells = [];
  const lavCol = new THREE.Color('#b9a6ff');
  for (let i = 0; i < Math.round((4 + 26 * W('lavender')) * Q); i++) {
    const a = r() * 6.28, d = 5 + r() * 40, x = Math.cos(a) * d, z = Math.sin(a) * d - 4, y = floorY(x, z) + 7 + r() * 10, s = 0.6 + r() * 0.9;
    bells.push({ p: new THREE.Vector3(x, y, z), s, ph: r() * 6.28, i: bells.length });
    for (let k = 0; k < 18; k++) { const aa = k / 18 * 6.28; fil.add(new THREE.Vector3(x + Math.cos(aa) * s * 0.8, y - 0.1, z + Math.sin(aa) * s * 0.8), 3 + r() * 6, lavCol.clone().lerp(new THREE.Color('#ffd9f0'), r() * 0.4)); }
  }
  bellMesh.count = bells.length;
  systems.push({ mesh: bellMesh, list: bells, oil: 3, glow: '#d8c8ff', update(dt, t) {
    for (const b of bells) { const pul = 1 + 0.08 * Math.sin(t * 1.1 + b.ph) + 0.05 * U.uBreath.value; mtx.compose(pv.set(b.p.x, b.p.y + Math.sin(t * 0.4 + b.ph) * 0.2, b.p.z), q.identity(), sv.set(b.s * pul, b.s * 0.75 / pul, b.s * pul).multiplyScalar(this.fade ?? 1)); bellMesh.setMatrixAt(b.i, mtx); }
    bellMesh.instanceMatrix.needsUpdate = true; } });

  // ---------------- the ground: polyps (one crown per oil's note) and blades, coloured by the blend
  const polyps = [];
  const nP = Math.round(1200 * Q), nB = Math.round(2600 * Q);
  const byPetals = {};
  OILS.forEach((o, i) => { const n = Math.round(nP * (0.04 + 0.96 * weights[i]) / 1.28); if (n <= 0) return; (byPetals[PETALS[o.note]] ||= []).push({ i, n }); });
  for (const [pet, list] of Object.entries(byPetals)) {
    const tot = list.reduce((a, b) => a + b.n, 0);
    const geo = polypGeo(+pet); const A = orgAttrs(geo, tot);
    const mat = patch(new P({ vertexColors: true, roughness: 0.5, sheen: 0.7, sheenColor: 0xffffff }), { sway: 0.9, trans: 0.12, org: true, key: 'polyp', caustic: 0.8 });
    const mesh = new THREE.InstancedMesh(geo, mat, tot); mesh.receiveShadow = true;
    let k = 0;
    for (const { i, n } of list) {
      const col = new THREE.Color(OILS[i].color);
      for (let j = 0; j < n; j++) {
        let x, z, tries = 0;
        do { const a = r() * 6.28, d = 1.5 + Math.pow(r(), 0.75) * 48; x = Math.cos(a) * d; z = Math.sin(a) * d - 4; tries++; } while (Math.sin(x * 0.31) * Math.cos(z * 0.27) + Math.sin((x + z) * 0.13) < -0.3 && tries < 8);
        const s = (0.5 + r() * r() * 1.6);
        mtx.compose(pv.set(x, floorY(x, z) - 0.03, z), q.setFromEuler(e.set((r() - 0.5) * 0.3, r() * 6.28, (r() - 0.5) * 0.3)), sv.setScalar(s));
        mesh.setMatrixAt(k, mtx); mesh.setColorAt(k, col.clone().lerp(new THREE.Color('#f2ece4'), 0.25 + r() * 0.3)); k++;
      }
    }
    mesh.computeBoundingSphere(); group.add(mesh); polyps.push(mesh);
  }
  {
    const geo = bladeGeo(); orgAttrs(geo, nB);
    const mat = patch(new P({ vertexColors: true, roughness: 0.6, sheen: 0.5, side: THREE.DoubleSide }), { sway: 0.55, trans: 0.06, org: true, key: 'blade', caustic: 0.6 });
    const mesh = new THREE.InstancedMesh(geo, mat, nB); const tint = palette.floor.clone().lerp(new THREE.Color('#5f7a6c'), 0.6).multiplyScalar(0.6);
    for (let k = 0; k < nB; k++) {
      const cx = (r() - 0.5) * 100, cz = (r() - 0.5) * 100 - 4, cl = r() < 0.75;
      const x = cl ? cx * 0.5 + Math.sin(k) * 2 : cx, z = cl ? cz * 0.5 + Math.cos(k * 1.3) * 2 : cz;
      const s = 0.35 + r() * r() * 1.1;
      mtx.compose(pv.set(x, floorY(x, z) - 0.02, z), q.setFromEuler(e.set((r() - 0.5) * 0.4, r() * 6.28, (r() - 0.5) * 0.4)), sv.set(s, s * (0.8 + r() * 0.8), s));
      mesh.setMatrixAt(k, mtx); mesh.setColorAt(k, tint.clone().multiplyScalar(0.8 + r() * 0.4));
    }
    mesh.computeBoundingSphere(); mesh.receiveShadow = true; group.add(mesh); polyps.push(mesh);
  }

  return { systems, lantern, radio, cells, fil, bells, polyps, filAdd: fil.add };
}

export function makeFilaments(group, cap0, width) {
  const r = rng(99);
  return (() => {
    const seg = 56, cap = cap0, base = new THREE.InstancedBufferGeometry();
    const p = [], idx = []; for (let i = 0; i <= seg; i++) p.push(-1, i / seg, 0, 1, i / seg, 0);
    for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    base.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); base.setIndex(idx);
    const aA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3), aL = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3), aC = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    base.setAttribute('aA', aA); base.setAttribute('aL', aL); base.setAttribute('aC', aC); base.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uW: { value: width }, uTime: U.uTime, uBreath: U.uBreath, uCurrent: U.uCurrent, uReact: { value: new THREE.Vector4(0, -999, 0, -99) }, uFade: { value: 1 }, uFog: { value: 0.03 } },
      vertexShader: `uniform float uTime, uBreath, uFade, uCurrent, uW; uniform vec4 uReact; attribute vec3 aA; attribute vec3 aL; attribute vec3 aC;
        varying float vS; varying vec3 vC; varying float vD; varying float vB;
        void main(){
          float s = position.y; vec3 anc = (modelMatrix*vec4(aA,1.0)).xyz;
          float age = uTime - aL.z; float born = aL.z < 0.0 ? 1.0 : smoothstep(0.0, 6.0, age);
          float dr = length(anc.xz - uReact.xz); float re = exp(-dr*0.18*0.02/max(uW,0.012))*exp(-max(uTime - uReact.w, 0.0)*0.12)*step(0.0, uTime - uReact.w);
          float len = aL.x*(0.75 + 0.25*uBreath + 0.9*re)*born*uFade;
          vec3 p = anc + vec3(0.0, -s*len, 0.0);
          float sw = s*s*len*0.12*uCurrent;
          p.x += sin(uTime*0.5 + aL.y*6.28 + s*3.0)*sw; p.z += cos(uTime*0.41 + aL.y*5.0 + s*2.6)*sw;
          vec3 tg = normalize(vec3(cos(uTime*0.5 + aL.y*6.28 + s*3.0)*0.36*s*len*0.12, -len, 0.0) + vec3(0.0001));
          vec3 toC = normalize(cameraPosition - p); vec3 side = normalize(cross(tg, toC));
          float w = uW*(1.0 - 0.7*s) + uW*1.6*re*(1.0 - s);
          p += side*position.x*w;
          vS = s; vC = aC*(1.0 + 1.5*re); vB = re;
          vec4 mv = viewMatrix*vec4(p,1.0); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uFog; uniform float uTime; varying float vS; varying vec3 vC; varying float vD; varying float vB;
        void main(){ float bead = pow(0.5 + 0.5*sin(vS*90.0 - uTime*1.5), 18.0)*0.9;
          float a = (0.22 + bead)*(1.0 - smoothstep(0.75, 1.0, vS))*exp(-pow(vD*uFog, 2.0))*smoothstep(0.0, 0.03, vS + 0.03);
          gl_FragColor = vec4(vC*a, a); }`,
    });
    const mesh = new THREE.Mesh(base, mat); mesh.frustumCulled = false; mesh.renderOrder = 6; group.add(mesh);
    let n = 0;
    const add = (anchor, len, col, born = -1) => { if (n >= cap) return; aA.setXYZ(n, anchor.x, anchor.y, anchor.z); aL.setXYZ(n, len, r(), born); aC.setXYZ(n, col.r, col.g, col.b); n++; base.instanceCount = n; aA.needsUpdate = aL.needsUpdate = aC.needsUpdate = true; };
    return { mesh, mat, add, oil: 3 };
  })();
}

