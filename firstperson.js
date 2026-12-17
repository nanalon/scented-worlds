// ACCORD — first person: the right hand comes up holding the dropper bottle you chose from the inventory.
// Switching oil: the hand goes down, comes back with the other bottle. Releasing a drop: the thumb presses the bulb.
import * as THREE from 'three';
import { OILS } from './data.js';
import { patch } from './shaders.js';

const P = THREE.MeshPhysicalMaterial;
function bottleGroup() {
  const g = new THREE.Group();
  const prof = [[0, 0], [0.0135, 0], [0.0162, 0.004], [0.0178, 0.03], [0.0172, 0.07], [0.014, 0.098], [0.0092, 0.12], [0.0078, 0.138]].map(([x, y]) => new THREE.Vector2(x, y));
  const glass = new P({ color: 0xcfd8d4, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.26, clearcoat: 1, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false });
  const shell = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(40), 40), glass);
  const liquidMat = new P({ color: 0xffffff, roughness: 0.15, clearcoat: 1, emissive: 0xffffff, emissiveIntensity: 0.45, transparent: true, opacity: 0.95 });
  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.0158, 0.0152, 0.082, 32), liquidMat); liquid.position.y = 0.045;
  const neck = new THREE.Mesh(new THREE.LatheGeometry([[0.0078, 0], [0.0088, 0.004], [0.0088, 0.014], [0.0074, 0.018]].map(([x, y]) => new THREE.Vector2(x, y)), 32), new P({ color: 0xf2efe9, roughness: 0.25, clearcoat: 0.8 }));
  neck.position.y = 0.138;
  const bulb = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve([[0.0072, 0], [0.0115, 0.012], [0.0118, 0.026], [0.008, 0.042], [0.0035, 0.048], [0.0001, 0.05]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(24), 32), new P({ color: 0x3a3532, roughness: 0.6, sheen: 0.5, sheenColor: 0x9a8f86 }));
  bulb.position.y = 0.155;
  // its ticket: a paper tag on a thread, with the oil's name
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 360; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.048), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }));
  tag.position.set(0.026, 0.1, 0.012); tag.rotation.set(0.1, 0.5, -0.12);
  g.add(shell, liquid, neck, bulb, tag);
  return { g, liquidMat, bulb, tag, cv, tex, tip: new THREE.Vector3(0, 0.2, 0) };
}
export function drawTicket(cv, oil, idx) {
  const x = cv.getContext('2d'), w = cv.width, h = cv.height;
  x.fillStyle = '#efe8dc'; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(0,0,0,0.05)'; for (let i = 0; i < 400; i++) x.fillRect(Math.random() * w, Math.random() * h, 1, 1);
  x.strokeStyle = '#2b2520'; x.lineWidth = 2; x.strokeRect(10, 10, w - 20, h - 20);
  x.beginPath(); x.arc(w / 2, 34, 9, 0, Math.PI * 2); x.stroke();
  x.fillStyle = oil.color; x.beginPath(); x.arc(w / 2, 92, 22, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#2b2520'; x.textAlign = 'center';
  x.font = 'italic 500 40px "Cormorant Garamond", Georgia, serif';
  const words = oil.name.split(' '); words.forEach((wd, k) => x.fillText(wd, w / 2, 160 + k * 40));
  x.font = '500 22px "DM Sans", sans-serif'; x.fillText(`${oil.note} · ${oil.layer}`, w / 2, 160 + words.length * 40 + 20);
  x.font = '18px "DM Sans", sans-serif'; x.fillStyle = '#6a6058'; x.fillText(oil.molecule.split(',')[0], w / 2, h - 50);
  x.fillText(String(idx + 1), w / 2, h - 24);
}

// the same bottle for VR: it sits in the palm of the tracked right hand
export function heldBottle() {
  const B = bottleGroup(); let sq = 0;
  return {
    g: B.g,
    setOil(i) { const o = OILS[i]; B.liquidMat.color.set(o.color); B.liquidMat.emissive.set(o.color); drawTicket(B.cv, o, i); B.tex.needsUpdate = true; },
    press() { sq = 1; },
    tipWorld() { return B.bulb.localToWorld(new THREE.Vector3(0, 0.055, 0)); },
    update(dt) { sq = Math.max(0, sq - dt * 3); const s = Math.sin(Math.min(sq, 1) * Math.PI); B.bulb.scale.set(1 + 0.25 * s, 1 - 0.3 * s, 1 + 0.25 * s); },
  };
}
export function setupFirstPerson(camera, templates, toFloat) {
  const root = new THREE.Group(); root.visible = false; camera.add(root);
  const holder = new THREE.Group(); root.add(holder);
  const B = bottleGroup(); holder.add(B.g);
  // the hand, sculpted in Blender, wrapped round the bottle
  const tpl = templates.hand;
  if (tpl) {
    tpl.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(tpl.matrixWorld).invert();
    const skin = patch(new P({ vertexColors: true, color: 0xc89a84, roughness: 0.62, sheen: 0.55, sheenRoughness: 0.55, sheenColor: 0xe8a890, clearcoat: 0.05 }), { trans: 0.03, grain: 0.5, grainScale: 700, crackle: 0.05, crackScale: 260, key: 'skin', caustic: 0.15 });
    tpl.traverse((m) => { if (m.isMesh) { const h = new THREE.Mesh(toFloat(m.geometry, new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)), skin); h.position.y = 0.03; holder.add(h); } });
  }
  B.g.position.y = -0.005;
  // where the hand rests in view: low right, the bottle tilted forward
  root.position.set(0.16, -0.198, -0.44); root.rotation.set(0.3, -0.55, 0.14); root.scale.setScalar(0.85);
  const fill = new THREE.PointLight(0xffffff, 0.15, 1.2); fill.position.set(-0.2, 0.25, 0.2); root.add(fill);
  let cur = -1, target = -1, k = 0, squeeze = 0, t = 0, shown = false;
  function setOil(i) { target = i; }
  function apply(i) {
    cur = i; const o = OILS[i]; B.liquidMat.color.set(o.color); B.liquidMat.emissive.set(o.color);
    drawTicket(B.cv, o, i); B.tex.needsUpdate = true;
  }
  function press() { squeeze = 1; }
  function tipWorld() { return B.bulb.localToWorld(new THREE.Vector3(0, 0.055, 0)); }
  function update(dt, moving) {
    t += dt;
    // swap: lower, change bottle, raise
    if (target !== cur) { k = Math.max(0, k - dt * 3.5); if (k === 0) apply(target); } else if (shown) k = Math.min(1, k + dt * 2.5);
    if (!shown) k = Math.max(0, k - dt * 3);
    root.visible = k > 0.01;
    const e = THREE.MathUtils.smootherstep(k, 0, 1);
    holder.position.set(0.04 * (1 - e), -0.22 * (1 - e) + Math.sin(t * 1.3) * 0.004 * (1 + 2 * moving), 0);
    holder.rotation.set(Math.sin(t * 0.9) * 0.02, 0, -0.4 * (1 - e));
    squeeze = Math.max(0, squeeze - dt * 3); const s = Math.sin(Math.min(squeeze, 1) * Math.PI);
    B.bulb.scale.set(1 + 0.25 * s, 1 - 0.3 * s, 1 + 0.25 * s);
  }
  return { root, setOil, press, tipWorld, update, show(v) { shown = v; }, ready: () => k > 0.95 };
}
