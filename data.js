// ACCORD — the code of each oil (from the deck, section 04 · Data mapping).
// note: Piesse 1879 position (heard one octave lower) · layer: documented · timbre: by scent family · U/S/F: designed scores 0–3
import * as THREE from 'three';

export const OILS = [
  { id: 'orange', name: 'Sweet orange', plant: 'Citrus sinensis · peel · cold-pressed', molecule: 'limonene ~90 %', family: 'alkene', note: 'E', piesse: 'E5', midi: 64, layer: 'top', fade: 45, timbre: 'bell', U: 3, S: 1, F: 0, color: '#f0a23c', habit: 'floating lanterns that rise like the first, brightest note' },
  { id: 'peppermint', name: 'Peppermint', plant: 'Mentha × piperita · leaves · steam', molecule: 'menthol 30–45 %, menthone', family: 'alcohol + ketone', note: 'B', piesse: 'B6', midi: 83, layer: 'top', fade: 45, timbre: 'glass', U: 1, S: 0, F: 3, color: '#86e0cc', habit: 'glass cells that bud new cells, cool and quick' },
  { id: 'rosemary', name: 'Rosemary', plant: 'Salvia rosmarinus · leaves · steam', molecule: '1,8-cineole 15–50 %, camphor', family: 'ether + ketone', note: 'C', piesse: 'C5', midi: 60, layer: 'top', fade: 45, timbre: 'reed', U: 0, S: 0, F: 3, color: '#a8c39a', habit: 'needled drifters with caged shells, like the cage of cineole' },
  { id: 'lavender', name: 'Lavender', plant: 'Lavandula angustifolia · flowers · Isparta', molecule: 'linalool 25–40 %, linalyl acetate', family: 'alcohol + ester', note: 'A', piesse: 'A6', midi: 81, layer: 'heart', fade: 110, timbre: 'pad', U: 0, S: 3, F: 0, color: '#a08ae0', habit: 'veils and filaments that hang and let themselves down' },
  { id: 'rose', name: 'Rose', plant: 'Rosa damascena · petals · Isparta', molecule: 'citronellol 20–40 %, geraniol', family: 'alcohols', note: 'C', piesse: 'C4', midi: 48, layer: 'heart', fade: 110, timbre: 'pad', U: 1, S: 2, F: 0, color: '#e27a9a', habit: 'fringed trumpets on thorned arches, petals in the water' },
  { id: 'bay', name: 'Bay laurel', plant: 'Laurus nobilis · leaves · E. Mediterranean', molecule: '1,8-cineole 35–50 %', family: 'ether', note: 'B', piesse: 'B3', midi: 47, layer: 'heart', fade: 110, timbre: 'reed', U: 0, S: 1, F: 2, color: '#b7bf6a', habit: 'split seed pods with leaf crowns and waking fingers' },
  { id: 'frank', name: 'Frankincense', plant: 'Boswellia sacra · resin · Oman, Yemen', molecule: 'α-pinene', family: 'alkene', note: 'A', piesse: 'A2', midi: 33, layer: 'base', fade: 260, timbre: 'drone', U: 0, S: 2, F: 1, color: '#e0a052', habit: 'dark resin towers rooted deep, slow and lasting' },
];
export const PETALS = { C: 2, D: 3, E: 4, F: 5, G: 6, A: 7, B: 8 };   // deck: petals = note (C…B → 2…8)
export const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const PRESETS = {
  'Evening calm': { lavender: 4, orange: 2, frank: 1 },
  'Study focus': { peppermint: 3, rosemary: 3 },
  'Morning lift': { orange: 4, rose: 2 },
  'Session 13 Dec': { frank: 2, orange: 3, lavender: 2, peppermint: 5, bay: 1 },
};

// weighted mood mix → fractions
export function mood(drops) {
  let U = 0, S = 0, F = 0;
  OILS.forEach((o, i) => { U += o.U * drops[i]; S += o.S * drops[i]; F += o.F * drops[i]; });
  const t = U + S + F || 1;
  return { U: U / t, S: S / t, F: F / t, empty: U + S + F === 0 };
}
// Soothe in 4 · out 8 · Uplift 4 · 4 · Focus box 4·4·4·4 — blends mix them (deck, 04)
export function breath(m) {
  if (m.empty) return { inn: 4, holdIn: 0, out: 6, holdOut: 0 };
  return { inn: 4, holdIn: 4 * m.F, out: 8 * m.S + 4 * m.U + 4 * m.F, holdOut: 4 * m.F };
}
export function breathAt(t, b) {   // lungs 0..1 and the phase name
  const T = b.inn + b.holdIn + b.out + b.holdOut, x = t % T;
  if (x < b.inn) return { lungs: 0.5 - 0.5 * Math.cos(Math.PI * x / b.inn), phase: 'in', k: x / b.inn };
  if (x < b.inn + b.holdIn) return { lungs: 1, phase: 'hold', k: 0 };
  if (x < b.inn + b.holdIn + b.out) { const y = (x - b.inn - b.holdIn) / b.out; return { lungs: 0.5 + 0.5 * Math.cos(Math.PI * y), phase: 'out', k: y }; }
  return { lungs: 0, phase: 'hold', k: 0 };
}
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export function chord(drops) {
  const pcs = [...new Set(OILS.filter((o, i) => drops[i] > 0).map((o) => o.midi % 12))];
  if (!pcs.length) return { notes: [], name: '' };
  const names = pcs.map((p) => NOTES[p]);
  for (const r of pcs) {
    const has = (k) => pcs.includes((r + k) % 12);
    if (has(4) && has(7) && pcs.length === 3) return { notes: names, name: NOTES[r] + ' major' };
    if (has(3) && has(7) && pcs.length === 3) return { notes: names, name: NOTES[r] + ' minor' };
  }
  if (pcs.length === 2) {
    const d = Math.min((pcs[0] - pcs[1] + 12) % 12, (pcs[1] - pcs[0] + 12) % 12);
    return { notes: names, name: ['unison', 'half-step', 'whole step', 'minor third', 'major third', 'fourth', 'tritone'][d] };
  }
  return { notes: names, name: pcs.length === 1 ? 'single note' : 'cluster' };
}
export function blendColor(drops) {
  const c = new THREE.Color(0, 0, 0); let t = 0;
  OILS.forEach((o, i) => { if (drops[i]) { c.add(new THREE.Color(o.color).multiplyScalar(drops[i])); t += drops[i]; } });
  return t ? c.multiplyScalar(1 / t) : new THREE.Color('#9fb8c0');
}
// the light of each mood (deck: gold, dusk or clear day)
const PAL = {
  S: { fog: '#3b3459', deep: '#17132a', sky: '#9a8cc8', light: '#efdcff', floor: '#c4bccf' },
  U: { fog: '#285a5a', deep: '#0f2526', sky: '#f0cf8e', light: '#ffe6b3', floor: '#d8cfba' },
  F: { fog: '#24435c', deep: '#0d1c2b', sky: '#cde6f3', light: '#f1f8ff', floor: '#cbd5dc' },
};
export function palette(m) {
  const out = {};
  for (const k of ['fog', 'deep', 'sky', 'light', 'floor']) {
    const c = new THREE.Color(0, 0, 0);
    c.add(new THREE.Color(PAL.S[k]).multiplyScalar(m.empty ? 0.5 : m.S));
    c.add(new THREE.Color(PAL.U[k]).multiplyScalar(m.empty ? 0.2 : m.U));
    c.add(new THREE.Color(PAL.F[k]).multiplyScalar(m.empty ? 0.3 : m.F));
    out[k] = c;
  }
  return out;
}
