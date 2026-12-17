// ACCORD — sound. Every oil sings its Piesse note in the timbre of its scent family:
// citrus → bell · mint → glass · herbs → reed · florals → soft pad · resin → drone.
import { OILS, freq } from './data.js';

export class Sound {
  constructor() { this.ctx = null; this.voices = []; this.near = new Map(); this.pcs = null; }
  // the tuning of the session: the pitch classes of the blend; of two notes a semitone apart, the one with more drops stays
  setKey(drops) {
    const w = {}; OILS.forEach((o, i) => { if (drops[i]) w[o.midi % 12] = (w[o.midi % 12] || 0) + drops[i]; });
    let pcs = Object.keys(w).map(Number).sort((a, b) => w[b] - w[a]); const keep = [];
    for (const p of pcs) if (keep.every((k) => { const d = Math.abs(p - k) % 12; return Math.min(d, 12 - d) > 1; })) keep.push(p);
    this.pcs = keep.length ? keep : [9, 0, 4];
    this.root = [...this.pcs].sort((a, b) => w[b] - w[a])[0];
  }
  snap(m) { if (!this.pcs) return m; let best = m, bd = 99; for (let d = -6; d <= 6; d++) { const pc = (((m + d) % 12) + 12) % 12; if (this.pcs.includes(pc) && Math.abs(d) < bd) { bd = Math.abs(d); best = m + d; } } return best; }
  up(m, steps) { let x = m; for (let k = 0; k < steps; k++) { x++; while (!this.pcs.includes(((x % 12) + 12) % 12)) x++; } return x; }
  sf(m) { return freq(this.snap(m)); }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = C.createGain(); this.master.gain.value = 0.5;
    this.hp = C.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 75; this.hp.Q.value = 0.5;
    this.lp = C.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.lp.Q.value = 0.4;
    this.comp = C.createDynamicsCompressor(); this.comp.threshold.value = -22; this.comp.knee.value = 12; this.comp.ratio.value = 6; this.comp.attack.value = 0.008; this.comp.release.value = 0.4;
    this.rev = C.createConvolver(); this.rev.buffer = this.impulse(4.5, 2.4);
    this.wet = C.createGain(); this.wet.gain.value = 0.32; this.dry = C.createGain(); this.dry.gain.value = 0.75;
    this.bus = C.createGain();
    this.bus.connect(this.dry); this.bus.connect(this.rev); this.rev.connect(this.wet);
    this.dry.connect(this.lp); this.wet.connect(this.lp); this.lp.connect(this.master); this.master.connect(this.hp); this.hp.connect(this.comp); this.comp.connect(C.destination);
    this.chordGain = C.createGain(); this.chordGain.gain.value = 0; this.chordGain.connect(this.bus);
  }
  impulse(sec, decay) {
    const C = this.ctx, n = C.sampleRate * sec, b = C.createBuffer(2, n, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }
  underwater(k) { if (!this.ctx) return; this.lp.frequency.setTargetAtTime(18000 - 17000 * Math.pow(k, 0.5), this.ctx.currentTime, 0.4); }
  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  // a single struck / breathed note of an oil
  note(i, { vel = 0.5, dur = 3, out = this.bus, oct = 0 } = {}) {
    if (!this.ctx) return; const C = this.ctx, o = OILS[i], f = this.sf(o.midi + 12 * oct), t = C.currentTime;
    const g = C.createGain(); g.connect(out);
    const osc = (type, fr, gain = 1, det = 0) => { const x = C.createOscillator(); x.type = type; x.frequency.value = fr; x.detune.value = det; const gg = C.createGain(); gg.gain.value = gain; x.connect(gg); gg.connect(g); x.start(t); x.stop(t + dur + 2); return x; };
    if (o.timbre === 'bell') { [[1, 1], [2.76, 0.4], [5.4, 0.2], [8.93, 0.1]].forEach(([r, a]) => osc('sine', f * r, a)); this.env(g, t, 0.005, vel * 0.5, dur); }
    else if (o.timbre === 'glass') { osc('sine', f, 1.0); osc('sine', f * 2, 0.25); this.env(g, t, 0.02, vel * 0.32, dur * 1.2); }
    else if (o.timbre === 'reed') { const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f * 3.5; lp.connect(g); const x = C.createOscillator(); x.type = 'sawtooth'; x.frequency.value = f; const v = C.createOscillator(); v.frequency.value = 5; const vg = C.createGain(); vg.gain.value = f * 0.0025; v.connect(vg); vg.connect(x.frequency); x.connect(lp); x.start(t); v.start(t); x.stop(t + dur + 1); v.stop(t + dur + 1); this.env(g, t, 0.08, vel * 0.16, dur); }
    else if (o.timbre === 'pad') { const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(2600, f * 2.2); lp.connect(g); [0, 1200].forEach((d) => { const x = C.createOscillator(); x.type = 'sawtooth'; x.frequency.value = f; x.detune.value = d; x.connect(lp); x.start(t); x.stop(t + dur + 2); }); this.env(g, t, 0.6, vel * 0.12, dur); }
    else { osc('sine', f, 1); osc('triangle', f * 2, 0.35); this.env(g, t, 1.2, vel * 0.45, dur * 1.5); }
  }
  // a drop falling into water: a small plop, then the oil's note
  drip(i) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime;
    const x = C.createOscillator(), g = C.createGain(); x.type = 'sine';
    x.frequency.setValueAtTime(1400, t); x.frequency.exponentialRampToValueAtTime(380, t + 0.09);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    x.connect(g); g.connect(this.bus); x.start(t); x.stop(t + 0.2);
    setTimeout(() => this.note(i, { vel: 0.45, dur: 2.5 }), 60);
  }
  // singing-bowl strike at the start of each breath
  bowl(base = null, vel = 0.25) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, g = C.createGain(); g.connect(this.bus);
    base = this.pcs ? freq(48 + this.root) : 196; vel = Math.min(vel, 0.18);
    [[1, 1], [2, 0.3], [3, 0.1]].forEach(([r, a]) => { const x = C.createOscillator(); x.frequency.value = base * r; const gg = C.createGain(); gg.gain.value = a; x.connect(gg); gg.connect(g); x.start(t); x.stop(t + 9); });
    this.env(g, t, 0.01, vel, 7.5);
  }
  // the chord of the blend: a soft bed, one voice per pitch; each voice swells and fades on its own slow cycle,
  // so the chord keeps moving instead of sitting as a wall of sound
  chordStart(drops) {
    if (!this.ctx) return; this.chordStop(0.1); this.setKey(drops);
    const C = this.ctx, t = C.currentTime, tot = drops.reduce((a, b) => a + b, 0) || 1; const used = new Set();
    this.voices = OILS.map((o, i) => {
      if (!drops[i] || used.has(this.snap(o.midi) % 12)) return null; used.add(this.snap(o.midi) % 12);
      let m = this.snap(o.midi); while (m < 55) m += 12; while (m > 76) m -= 12;
      const f = freq(m), g = C.createGain(); g.gain.value = 0; g.connect(this.chordGain);
      const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(1400, f * 1.8); lp.Q.value = 0.3; lp.connect(g);
      const oscs = [['sine', 1, 1], ['sine', 2, 0.12], ['triangle', 1, 0.25]].map(([ty, r, a]) => { const x = C.createOscillator(); x.type = ty; x.frequency.value = f * r; const gg = C.createGain(); gg.gain.value = a; x.connect(gg); gg.connect(lp); x.start(t); return x; });
      const level = 0.045 * Math.sqrt(drops[i] / tot) * (o.timbre === 'drone' ? 0.8 : 1);
      g.gain.setTargetAtTime(level * 0.5, t, 1.5);
      return { g, oscs, level, layer: o.layer, per: 11 + ((i * 7) % 13) * 1.4, ph: i * 1.9, on: true };
    });
    this.chordGain.gain.setTargetAtTime(0.5, t, 0.8); this._bt = 0;
  }
  breathe(lungs, k = 1) {
    if (!this.ctx || !this.voices.length) return; const t = this.ctx.currentTime;
    if (t - (this._bt || 0) < 0.25) return; this._bt = t;
    this.chordGain.gain.setTargetAtTime((0.55 + 0.45 * lungs) * k, t, 0.6);
    this.voices.forEach((v) => { if (!v || !v.on) return; const w = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / v.per + v.ph); v.g.gain.setTargetAtTime(v.level * (0.15 + 0.85 * w * w), t, 0.8); });
  }
  fadeLayer(layer, sec = 4) { if (!this.ctx) return; this.voices.forEach((v) => { if (v && v.layer === layer) { v.on = false; v.g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, sec / 3); } }); }
  chordStop(sec = 3) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.voices.forEach((v) => { if (!v) return; v.g.gain.setTargetAtTime(0.0001, t, sec / 4); v.oscs.forEach((x) => x.stop(t + sec + 0.5)); });
    this.voices = [];
  }

  // ---------------------------------------------------------------- the world sings from where things are
  listen(cam) {
    if (!this.ctx) return; const L = this.ctx.listener, p = cam.getWorldPosition(this._v || (this._v = new cam.position.constructor())), f = cam.getWorldDirection(this._f || (this._f = new cam.position.constructor())), t = this.ctx.currentTime;
    if (L.positionX) { L.positionX.setTargetAtTime(p.x, t, 0.05); L.positionY.setTargetAtTime(p.y, t, 0.05); L.positionZ.setTargetAtTime(p.z, t, 0.05); L.forwardX.setTargetAtTime(f.x, t, 0.05); L.forwardY.setTargetAtTime(f.y, t, 0.05); L.forwardZ.setTargetAtTime(f.z, t, 0.05); L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  }
  pan(pos, ref = 3) {
    const C = this.ctx, p = C.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.2; p.maxDistance = 80;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
    p.connect(this.bus); return p;
  }
  tone(out, f, type, t, a, d, peak, det = 0) { const C = this.ctx, x = C.createOscillator(), g = C.createGain(); x.type = type; x.frequency.value = f; x.detune.value = det; x.connect(g); g.connect(out); this.env(g, t, a, peak, d); x.start(t); x.stop(t + a + d + 0.1); return x; }
  noiseBurst(out, t, dur, freq, q, peak) { const C = this.ctx, n = Math.floor(C.sampleRate * dur), b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); const s = C.createBufferSource(); s.buffer = b; const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; const g = C.createGain(); g.gain.value = peak * 0.45; s.connect(f); f.connect(g); g.connect(out); s.start(t); }
  // a drop lands: each kind of body answers with its own material, at the pitch of the oil that touched it
  hit(oil, species, pos, size = 3) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, o = OILS[oil], m = this.snap(o.midi), f = freq(m), out = this.pan(pos, 4); const F = (k) => freq(this.up(m, k));
    const big = Math.max(0.5, Math.min(2, size / 3));
    switch (species) {
      case 'vessel':   // hollow black ceramic: a knock, then the body rings like a blown bottle
        this.noiseBurst(out, t, 0.08, 900, 3, 0.5); this.tone(out, f / 4, 'sine', t, 0.01, 2.8, 0.35); this.tone(out, F(1) / 2, 'sine', t + 0.05, 0.3, 3.2, 0.1); break;
      case 'spire':    // dense clay: a deep thud and a slow growl
        this.noiseBurst(out, t, 0.12, 220, 2, 0.6); this.tone(out, f / 8, 'triangle', t, 0.02, 4, 0.4); this.tone(out, f / 4, 'sine', t + 0.4, 1.2, 4, 0.08); break;
      case 'pod':      // bark knock, then the fingers answer with reed breaths
        this.noiseBurst(out, t, 0.06, 600, 5, 0.45); [0, 0.25, 0.5].forEach((d, k) => this.tone(out, F(k) / 2, 'triangle', t + 0.2 + d, 0.15, 0.9, 0.05)); break;
      case 'fringe':   // seven trumpets: a soft harp run up the oil's chord
        [0, 1, 2, 3, 4, 5, 6].forEach((k) => this.tone(out, F(k) / 2, 'triangle', t + k * 0.08, 0.005, 1.6, 0.08)); break;
      case 'orchid':   // ribbons: a bright pluck that trembles
        this.tone(out, f, 'sine', t, 0.003, 1.8, 0.22); this.tone(out, f * 2, 'sine', t, 0.003, 1.2, 0.07); this.tone(out, F(1), 'sine', t + 0.14, 0.003, 1.5, 0.06); break;
      case 'stone': case 'arch': case 'monument':   // porcelain: a clear ring with inharmonic partials
        [[1, 0.25], [2, 0.1], [3, 0.05]].forEach(([r, a]) => this.tone(out, f * r, 'sine', t, 0.002, 2.6 / r + 0.4, a)); break;
      default:         // glaze or open water: a plop and the oil's own note
        this.noiseBurst(out, t, 0.05, 1500, 4, 0.25); this.tone(out, f, 'sine', t + 0.03, 0.01, 1.6, 0.16);
    }
  }
  grow(oil, pos) {   // something new grows: a slow rising arpeggio in the blend's chord
    if (!this.ctx) return; const t = this.ctx.currentTime, m = this.snap(OILS[oil].midi) - 24, out = this.pan(pos, 6);
    [0, 1, 2, 3].forEach((k) => this.tone(out, freq(this.up(m, k)), 'sine', t + k * 0.6, 0.4, 2.4, 0.09));
  }
  ping(oil, pos, vel = 0.08, oct = 1) {   // a cell buds, a lantern brushes past, a radiolarian turns
    if (!this.ctx) return; const t = this.ctx.currentTime, f = freq(this.snap(OILS[oil].midi)) * Math.pow(2, Math.min(oct, 1)), out = this.pan(pos, 2.5); vel = Math.min(vel, 0.045);
    this.tone(out, f, 'sine', t, 0.004, 0.9, vel); this.tone(out, f * 2, 'sine', t, 0.004, 0.3, vel * 0.12);
  }
  // the bodies close to you hum continuously in their oil's note; louder as you approach
  setNear(list) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, keep = new Set();
    for (const it of list) {
      keep.add(it.key); let v = this.near.get(it.key);
      if (!v) {
        const o = OILS[it.oil], f = Math.max(98, this.sf(o.midi) / (it.species === 'spire' || it.species === 'vessel' || it.species === 'pod' ? 2 : 1));
        const out = this.pan(it.pos, 3), g = C.createGain(); g.gain.value = 0.0001; g.connect(out);
        const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(2400, f * 3); lp.connect(g);
        const type = { bell: 'sine', glass: 'sine', reed: 'triangle', pad: 'triangle', drone: 'sine' }[o.timbre];
        const oscs = [0].map((d) => { const x = C.createOscillator(); x.type = type; x.frequency.value = f; x.connect(lp); x.start(t); return x; });
        v = { g, oscs, out }; this.near.set(it.key, v);
      }
      v.g.gain.setTargetAtTime(Math.min(it.level, 0.03), t, 1.2);
    }
    for (const [k, v] of this.near) if (!keep.has(k)) { v.g.gain.setTargetAtTime(0.0001, t, 0.5); v.oscs.forEach((x) => x.stop(t + 2.5)); this.near.delete(k); }
  }
  quietChord(k) { if (this.ctx) this.chordGain.gain.setTargetAtTime(k, this.ctx.currentTime, 1); }
  splash() {   // the water closing over you
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, n = C.sampleRate * 2.5, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.5);
    const s = C.createBufferSource(); s.buffer = b; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1600, t); f.frequency.exponentialRampToValueAtTime(200, t + 2.2);
    const g = C.createGain(); g.gain.value = 0.16; s.connect(f); f.connect(g); g.connect(this.master); s.start(t);
  }
}
