// ACCORD — compose at the chalice, mix, and go into the blend.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { OILS, PRESETS, mood, breath, breathAt, chord, blendColor, palette } from './data.js';
import { Sound } from './audio.js';
import { U } from './shaders.js';
import { buildInstrument, yIn, WATER } from './instrument.js';
import { toFloat } from './world.js';
import { buildWorld2 } from './world2.js';
import { setupHands } from './xr.js';
import { setupFirstPerson, heldBottle } from './firstperson.js';
import { sample, SESSION, SERIES, BOUNDS, W as EEGW } from './eeg.js';

const $ = (id) => document.getElementById(id);
const say = (t) => { const el = $('loadTxt'); if (el) el.textContent = t; };
addEventListener('error', (e) => say('something went wrong: ' + e.message));
addEventListener('unhandledrejection', (e) => say('something went wrong: ' + (e.reason && e.reason.message || e.reason)));
const Q = new URLSearchParams(location.search), TEST = Q.has('test');

// ------------------------------------------------------------------ renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: TEST });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.01, 3000);
let viewShift = 1; const PANEL_W = 340;
const applyShift = () => { if (innerWidth > 760 && viewShift > 0.001) camera.setViewOffset(innerWidth, innerHeight, -PANEL_W / 2 * viewShift, 0, innerWidth, innerHeight); else camera.clearViewOffset(); };
applyShift();
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
const EYE = 0.85, SEAT = 0.55;
camera.position.set(0, 0.98, 0.86);

// environment maps: a studio room for the instrument, a soft underwater gradient for the world
const pm = new THREE.PMREMGenerator(renderer);
const envRoom = pm.fromScene(new RoomEnvironment(), 0.04).texture;
const envWater = (() => {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 vP; void main(){ float h = vP.y; vec3 c = mix(vec3(0.04,0.06,0.07), vec3(0.3,0.4,0.42), smoothstep(-0.5,0.3,h)); c = mix(c, vec3(1.5,1.6,1.55), smoothstep(0.6,0.98,h)); gl_FragColor = vec4(c,1.); }' })));
  return pm.fromScene(s, 0.04).texture;
})();
scene.environment = envRoom; scene.environmentIntensity = 0.3;

// sky dome: the dark room first, then the light of the blend
const skyU = { uTop: { value: new THREE.Color('#0e0c0b') }, uMid: { value: new THREE.Color('#0e0c0b') }, uBot: { value: new THREE.Color('#080706') } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform vec3 uTop, uMid, uBot; varying vec3 vD; void main(){ vec3 c = mix(uBot, uMid, smoothstep(-0.35, 0.05, vD.y)); c = mix(c, uTop, smoothstep(0.08, 0.9, vD.y)); gl_FragColor = vec4(c,1.); }',
}));
sky.renderOrder = -10; scene.add(sky);
scene.fog = new THREE.FogExp2(0x0e0c0b, 0.2);

// ------------------------------------------------------------------ the room: a dark floor, a felt mat, one warm light
const room = new THREE.Group(); scene.add(room);
const fade = [];
{
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const x = cv.getContext('2d');
  const img = x.createImageData(512, 512); for (let i = 0; i < img.data.length; i += 4) { const v = 120 + Math.random() * 40; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; } x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 8);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshStandardMaterial({ color: 0x2a2521, roughness: 0.8, roughnessMap: t, transparent: true }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; room.add(floor); fade.push(floor.material);
  const mat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.012, 1.9, 1, 1, 1), new THREE.MeshPhysicalMaterial({ color: 0x3e3933, roughness: 0.95, sheen: 1, sheenColor: 0xd8d0c2, sheenRoughness: 0.8, transparent: true }));
  mat.position.set(0, 0.006, 0.45); mat.receiveShadow = true; room.add(mat); fade.push(mat.material);
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.13, 48), new THREE.MeshPhysicalMaterial({ color: 0x5b5348, roughness: 0.9, sheen: 1, sheenColor: 0xa89c8a, transparent: true }));
  cushion.position.set(0, 0.07, 0.62); cushion.castShadow = cushion.receiveShadow = true; room.add(cushion); fade.push(cushion.material);
}
const spot = new THREE.SpotLight(0xfff0dc, 6, 6, 0.42, 0.85, 1.6);
spot.position.set(0.7, 2.4, 0.9); spot.target.position.set(0, 0.34, 0); spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0002; spot.shadow.radius = 6;
scene.add(spot, spot.target);
const back = new THREE.SpotLight(0x9cb8d0, 2.5, 5, 0.6, 1, 1.5); back.position.set(-0.8, 1.4, -1.6); back.target.position.set(0, 0.3, 0); scene.add(back, back.target);
const hemi = new THREE.HemisphereLight(0xcfd8e0, 0x2a2420, 0.25); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 0); sun.castShadow = false; scene.add(sun, sun.target);
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 1, far: 600 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;

// dust turning in the light beam
const dust = (() => {
  const N = 500, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { p[i * 3] = (Math.random() - 0.5) * 1.6; p[i * 3 + 1] = Math.random() * 2.2; p[i * 3 + 2] = (Math.random() - 0.5) * 1.6; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uA: { value: 1 } },
    vertexShader: 'uniform float uTime; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y + uTime*0.02, 2.2); p.x += sin(uTime*0.2 + position.z*9.0)*0.05; vec4 mv = modelViewMatrix*vec4(p,1.); float beam = exp(-pow(length(p.xz - vec2(0.3,0.4)*(p.y/2.4)), 2.0)*6.0); vA = beam; gl_PointSize = 2.0*(1.0/max(-mv.z,0.1)); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform float uA; varying float vA; void main(){ float r = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,r)*vA*0.5*uA; gl_FragColor = vec4(vec3(1.0,0.95,0.85)*a, a); }' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; room.add(pts); return pts;
})();

// ------------------------------------------------------------------ the instrument
const inst = buildInstrument(renderer);
const PIVOT_Y = 0.32;
inst.group.position.set(0, PIVOT_Y, 0); scene.add(inst.group);
const sound = new Sound();
const drops = [0, 0, 0, 0, 0, 0, 0];
let worldDrops = null;

// ------------------------------------------------------------------ post
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.28, 0.55, 0.9); composer.addPass(bloom);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: U.uTime, uSub: { value: 0 }, uUnder: U.uUnder, uTint: { value: new THREE.Color(1, 1, 1) }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) }, uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color() } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uSub, uUnder, uFlash; uniform vec3 uTint, uFlashCol; uniform vec2 uRes; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec2 uv = vUv; vec2 d = uv - 0.5; float r2 = dot(d,d);
      uv += uUnder*0.0018*vec2(sin(uv.y*40.0 + uTime*1.3), cos(uv.x*34.0 + uTime*1.1));
      float band = uSub*exp(-pow((uv.y - (1.15 - uSub*1.3))*7.0, 2.0));
      uv.x += band*0.03*sin(uv.y*90.0 + uTime*6.0);
      vec2 off = d*r2*(0.004 + uUnder*0.006);
      vec3 c = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
      c += vec3(0.9,1.0,1.0)*band*0.6 + uFlashCol*uFlash*0.35;
      c *= mix(1.0, 0.5, smoothstep(0.1, 0.65, r2*1.6));
      c *= mix(vec3(1.0), uTint, uUnder*0.35);
      c += (h(vUv*uRes + fract(uTime)*91.0) - 0.5)*0.022;
      gl_FragColor = vec4(c, 1.0); }`,
});
composer.addPass(grade); composer.addPass(new OutputPass());

// ------------------------------------------------------------------ controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.36, -0.02); controls.enableDamping = true; controls.dampingFactor = 0.07; controls.enablePan = false;
controls.minDistance = 0.35; controls.maxDistance = 1.5; controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.45; controls.rotateSpeed = 0.45;
controls.update();

// ------------------------------------------------------------------ assets (load while you compose)
const templates = {};
const loader = new GLTFLoader();
let loaded = 0;
async function loadAsset(f) {
  const res = await fetch('assets/' + f + '.json'); if (!res.ok) throw new Error('could not load ' + f);
  const js = await res.json(); const b64 = js.buffers[0].uri.split(',')[1]; delete js.buffers[0].uri;
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), enc = new TextEncoder().encode(JSON.stringify(js));
  const jl = (enc.length + 3) & ~3, bl = (bin.length + 3) & ~3, glb = new Uint8Array(28 + jl + bl), dv = new DataView(glb.buffer);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.length, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true); glb.fill(0x20, 20, 20 + jl); glb.set(enc, 20);
  dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004E4942, true); glb.set(bin, 28 + jl);
  const g = await loader.parseAsync(glb.buffer, '');
  for (const c of [...g.scene.children]) templates[c.name] = c;
  loaded++; $('status').textContent = loaded < 12 ? `growing the world ${loaded}/12` : '';
}
let TIPS = {};
const loadTips = async () => { TIPS = window.__ASSETS && window.__ASSETS.tree_tips ? window.__ASSETS.tree_tips : await (await fetch('assets/tree_tips.json')).json(); };
const assetsReady = loadAsset('chalice').then(() => { inst.useSculpture(templates.chalice, toFloat); return Promise.all([loadTips(), ...['orchid', 'vessel', 'spire', 'pod', 'fringe', 'rocks', 'trees', 'trees_lo', 'canopy', 'canopy_lo', 'hand'].map(loadAsset)]); });

// ------------------------------------------------------------------ the panel
const oilList = $('oilList');
oilList.innerHTML = OILS.map((o, i) => `<div class="oil" data-i="${i}"><i style="background:${o.color}"></i><div class="n">${o.name}<small>${o.molecule}</small></div><div class="k">${o.note}</div><div class="l">${o.layer}</div><div class="d" id="d${i}">0</div></div>`).join('');
oilList.addEventListener('click', (e) => { const row = e.target.closest('.oil'); if (row) addDrop(+row.dataset.i); });
$('presets').innerHTML = Object.keys(PRESETS).map((k) => `<button data-k="${k}">${k}</button>`).join('') + '<button data-k="">clear</button>';
$('presets').addEventListener('click', (e) => {
  const k = e.target.dataset.k; if (k === undefined) return;
  drops.fill(0); refresh();
  if (!k) return;
  let delay = 0; for (const [id, n] of Object.entries(PRESETS[k])) for (let j = 0; j < n; j++) { const i = OILS.findIndex((o) => o.id === id); setTimeout(() => addDrop(i), delay); delay += 380; }
});
$('mixBtn').addEventListener('click', () => startMix());
$('oils').innerHTML = '<div class="t">inventory</div>' + OILS.map((o, i) => `<button data-i="${i}" style="--c:${o.color}"><span class="b"></span><span>${o.name}<br><small>${o.note} · ${o.layer}</small></span><small>${i + 1}</small></button>`).join('') + '<div class="t" style="font:11px DM Sans;font-style:normal;line-height:1.7;margin-top:6px">take a bottle out · again to put it back<br>click to release a drop<br>WASD swim · shift fast<br>Q / E down, up<br>G why this world · R return</div>';
$('oils').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) selectOil(+b.dataset.i, true); });
let selected = 3, holding = false, holdSide = 'right';
// the hand only comes up once you take a bottle out; clicking the same bottle again (or Esc) puts it back
function putAway() { holding = false; [...$('oils').querySelectorAll('button')].forEach((b) => b.classList.remove('on')); fp && fp.show(false); }
function selectOil(i, toggle = false) {
  if (toggle && holding && i === selected) { putAway(); return; }
  selected = i; holding = true; [...$('oils').querySelectorAll('button')].forEach((b, j) => b.classList.toggle('on', j === i));
  fp && fp.setOil(i); fp && fp.show(!renderer.xr.isPresenting); vrBottle.setOil(i); showLabel(OILS[i].name, `${OILS[i].plant}. ${OILS[i].molecule}. In the world: ${OILS[i].habit}.`); }
let labelT = 0;
function showLabel(h, p) { if (phase === 'compose' || phase === 'title' || phase === 'mix') { $('sideNote').innerHTML = `<b>${h}</b><br>${p}`; return; } $('lname').textContent = h; $('ltext').textContent = p; $('label').style.opacity = 1; labelT = 6; }
function caption(t, sec = 4) { if (phase === 'compose' || phase === 'mix') { $('sideNote').innerHTML = `<b>${t}</b>`; return; } $('caption').textContent = t; $('caption').style.opacity = 1; capT = sec; }
let capT = 0;
const setHint = (h) => { $('hint').innerHTML = ''; if (phase === 'compose' || phase === 'title') $('sideNote').innerHTML = h; };

let M = mood(drops), B = breath(M), PAL = palette(M);
function refresh() {
  M = mood(drops); B = breath(M); PAL = palette(M);
  OILS.forEach((o, i) => { $('d' + i).textContent = drops[i]; });
  $('mood').innerHTML = [['Uplift', M.U], ['Soothe', M.S], ['Focus', M.F]].map(([n, v]) => `<div class="bar">${n}<b><span style="width:${(M.empty ? 0 : v * 100).toFixed(0)}%"></span></b>${M.empty ? '—' : (v * 100).toFixed(0) + ' %'}</div>`).join('');
  const c = chord(drops);
  $('chord').textContent = c.notes.length ? `${c.notes.join(' · ')} — ${c.name}` : 'no notes yet';
  $('breathTxt').textContent = M.empty ? '' : `breath: in ${B.inn} s${B.holdIn > 0.05 ? ' · hold ' + B.holdIn.toFixed(1) : ''} · out ${B.out.toFixed(1)} s${B.holdOut > 0.05 ? ' · hold ' + B.holdOut.toFixed(1) : ''} · ${(60 / (B.inn + B.holdIn + B.out + B.holdOut)).toFixed(1)} / min`;
  $('mixBtn').disabled = M.empty || phase !== 'compose'; if (phase !== 'compose') $('mixBtn').textContent = 'Mix';
  inst.setBlend(drops, blendColor(drops));
  inst.ledMat.color.copy(PAL.light);
}

// ------------------------------------------------------------------ phases
let phase = 'title', phaseT = 0;
function addDrop(i) {
  if (phase !== 'compose') return;
  sound.start();
  inst.addDrop(i, (j) => { sound.drip(j); });
  drops[i]++; refresh();
  showLabel(`${OILS[i].name} · ${OILS[i].note}`, `${OILS[i].plant}. ${OILS[i].molecule} (${OILS[i].family}). ${OILS[i].layer} note, evaporates in about ${OILS[i].fade} s (compressed). ${OILS[i].timbre}.`);
}
function startMix() {
  if (phase !== 'compose' || M.empty) return;
  sound.start(); phase = 'mix'; phaseT = 0; refresh();
  sound.chordStart(drops); sound.bowl(130.8, 0.35);
  const c = chord(drops); caption(c.name ? `${c.notes.join(' · ')} — ${c.name}` : '', 4.5);
  inst.mix.userData.halo.opacity = 1;
}

// the chalice grows around you: s from 1 to 1000; the bowl's bottom drops so the water rises past your eyes at the very end
const S_END = 6000, h = (s) => 0.53 * Math.pow(s, 0.7);
const pivotY = (s) => EYE - h(s);
const FINAL_PIVOT = pivotY(S_END);
const baseFloor = (x, z) => S_END * yIn(Math.hypot(x, z) / S_END);
const floorY = (x, z) => (world ? world.terrainY(x, z) : baseFloor(x, z));
let world = null;
const lookFrom = new THREE.Quaternion(), lookTo = new THREE.Quaternion(), tmpM = new THREE.Matrix4();
const lookQ = (from, to) => new THREE.Quaternion().setFromRotationMatrix(tmpM.lookAt(from, to, THREE.Object3D.DEFAULT_UP));
const camStart = new THREE.Vector3();
let under = false;
const fogTarget = { col: new THREE.Color(), d: 0.03 };

const flowU = { value: 1 }, fogU = { value: 0.006 };
function buildTheWorld() {
  worldDrops = drops.slice();
  const tot = worldDrops.reduce((a, b) => a + b, 0);
  const weights = worldDrops.map((d) => d / tot);
  world = buildWorld2({ templates, weights, baseFloor, palette: PAL, quality: renderer.xr.isPresenting ? 'xr' : 'desk', tips: TIPS, flow: flowU, fogD: fogU,
    onGrow: (oil, p) => sound.grow(oil, p.clone().add(world.group.position)),
    flash: (c, k) => { grade.uniforms.uFlash.value = k; grade.uniforms.uFlashCol.value.copy(c); },
    clear: (k) => { clarity = Math.max(clarity, k); } });
  world.group.position.set(0, FINAL_PIVOT, 0); world.group.visible = false; scene.add(world.group);
  pickables = world.pickables;
  $('legend').innerHTML = '<h4>Why this world</h4>' + world.legend.map((l) => `<div><i style="background:${l.oil.color}"></i><b>${l.oil.name}</b> ${l.share}% of the blend · ${l.ground}% of the ground<br><span>${l.why} · ${l.zone} · ${l.oil.note} → ${l.arms}-armed crowns</span></div>`).join('') + '<p>Rivers: one per oil, its own colour. Attention (EEG) sets how fast they run; meditation, how far you see. Press G to hide.</p>';
}
let clarity = 0, pickables = [];
let fp = null;

function underSky() { skyU.uMid.value.copy(scene.fog.color); skyU.uBot.value.copy(scene.fog.color).multiplyScalar(0.7); skyU.uTop.value.copy(scene.fog.color).lerp(PAL.sky, 0.25); }
function beginWorldLight() {
  bloom.strength = 0.5; bloom.threshold = 0.72;
  U.uSurfY.value = FINAL_PIVOT + WATER * S_END;
  inst.bottles.forEach((b) => { b.group.visible = false; }); inst.group.traverse((m) => { if (m.material && m.material.transmission > 0) m.visible = false; });
  inst.porcelainIn.color.copy(PAL.floor).multiplyScalar(0.5);
  scene.environment = envWater; scene.environmentIntensity = 0.65;
  sun.color.copy(PAL.light); sun.castShadow = !renderer.xr.isPresenting;
}

function update(dt) {
  U.uTime.value += dt; const t = U.uTime.value; phaseT += dt;
  // the EEG recording replays second by second: attention = how restless the water is, meditation = how smooth and clear,
  // arousal − calm = warmth of the light (almost flat in this recording, so it barely acts)
  if (phase !== 'title') sesT += dt;
  E = sample(sesT);
  U.uCurrent.value += ((0.55 + 1.25 * E.att) - U.uCurrent.value) * Math.min(1, dt * 1.5);
  U.uCT.value += dt * (0.6 + 0.4 * U.uCurrent.value);
  const warm = new THREE.Color('#ffd2a0'), cool = new THREE.Color('#cfe4ff');
  lightTone.copy(PAL.light).lerp(E.ac > 0.5 ? warm : cool, Math.abs(E.ac - 0.5) * 2);
  drawEEG();
  if (phase === 'compose') {
    const left = Math.max(0, COMPOSE_MAX - phaseT);
    $('mixBtn').textContent = `Mix · ${Math.ceil(left)} s`;
    inst.waterU.uAmp.value = 0.05 + 0.18 * E.att * (1 - 0.6 * E.med);
    if (left <= 0) { if (M.empty) { const p = PRESETS['Session 13 Dec']; for (const [id, n] of Object.entries(p)) drops[OILS.findIndex((o) => o.id === id)] = n; refresh(); } startMix(); }
  }
  if (phase === 'world') { sessionDrops(); worldSound(dt); }
  if (sound.ctx) sound.listen(renderer.xr.isPresenting ? renderer.xr.getCamera() : camera);
  // the breath of the blend (after MIX)
  if (phase !== 'title' && phase !== 'compose') {
    const b = breathAt(t, B); U.uBreath.value = b.lungs;
    if (b.phase !== lastPhase) { if (b.phase === 'in') sound.bowl(130.8 * (M.S > 0.5 ? 1 : M.U > 0.5 ? 1.335 : 1.5), 0.08); lastPhase = b.phase; }
    sound.breathe(b.lungs, phase === 'world' || phase === 'descend' ? 0.3 : 0.8);
    $('bword').textContent = b.phase === 'in' ? 'breathe in' : b.phase === 'out' ? 'breathe out' : 'hold';
    $('ring').style.transform = `scale(${0.6 + 0.6 * b.lungs})`;
  }
  inst.update(dt, t);
  inst.ledMat.opacity = 0.25 + 0.75 * (phase === 'compose' ? 0.5 + 0.5 * Math.sin(t * 0.8) : U.uBreath.value); inst.ledMat.color.copy(lightTone);

  if (phase === 'compose') {
    controls.update();
    const hov = 0; void hov;
  } else if (phase === 'mix') {
    inst.waterU.uMix.value = Math.min(1, phaseT / 1.5); inst.waterU.uAmp.value = 0.15 + 0.6 * Math.min(1, phaseT / 2);
    controls.update();
    if (phaseT > 4.2) {
      phase = 'expand'; phaseT = 0; controls.enabled = false;
      camStart.copy(camera.position); lookFrom.copy(camera.quaternion);
      for (const id of ['panel', 'label']) $(id).style.opacity = 0; $('panel').style.pointerEvents = 'none'; setTimeout(() => { if (phase !== 'compose') $('panel').style.visibility = 'hidden'; }, 1000);
      $('breathe').style.opacity = 0.85;
      if (!world) buildTheWorld();
      caption('the chalice opens', 3);
    }
  } else if (phase === 'expand') {
    if (viewShift > 0) { viewShift = Math.max(0, viewShift - dt * 0.8); applyShift(); }
    const T = 11, u = Math.min(phaseT / T, 1);
    const f = Math.pow(THREE.MathUtils.smootherstep(u, 0, 1), 1.25);
    const s = Math.pow(S_END, f);
    inst.group.scale.setScalar(s); inst.group.position.y = pivotY(s);
    inst.sculpt.forEach((m, i) => { m.visible = s < 12 || i > 0; }); spot.castShadow = s < 1.4;
    // the room dissolves into the light of the blend
    const k = THREE.MathUtils.smoothstep(s, 1.05, 3);
    fade.forEach((m) => { m.opacity = 1 - k; m.depthWrite = k < 0.5; }); room.visible = k < 1; dust.material.uniforms.uA.value = 1 - k;
    spot.intensity = 6 * (1 - THREE.MathUtils.smoothstep(u, 0.1, 0.6)); back.intensity = 2.5 * (1 - u);
    const g = THREE.MathUtils.smoothstep(u, 0.05, 0.7);
    skyU.uTop.value.set('#0e0c0b').lerp(PAL.sky, g); skyU.uMid.value.set('#0e0c0b').lerp(PAL.fog.clone().lerp(PAL.sky, 0.35), g); skyU.uBot.value.set('#080706').lerp(PAL.deep, g);
    scene.fog.color.copy(skyU.uMid.value); scene.fog.density = 0.2 / Math.pow(s, 0.92);
    sun.intensity = 2.4 * g; sun.position.set(30 * s / 1000 + 3, 120, 20); hemi.intensity = 0.25 + 0.5 * g; hemi.color.copy(PAL.light);
    // the camera settles into the seat, then lifts its gaze to the rim sweeping past, then levels
    const cp = camStart.clone().lerp(new THREE.Vector3(0, EYE, SEAT), Math.min(1, phaseT / 1.2)); if (!renderer.xr.isPresenting) camera.position.copy(cp);
    const wY = pivotY(s) + WATER * s;
    const look = new THREE.Vector3(0, Math.min(wY, EYE) - 0.35 * (1 - THREE.MathUtils.smoothstep(u, 0.55, 0.95)) + 0.25 * THREE.MathUtils.smoothstep(u, 0.4, 0.8) * (1 - THREE.MathUtils.smoothstep(u, 0.85, 1)), SEAT - 1.0 - 2 * u);
    if (!renderer.xr.isPresenting) camera.quaternion.copy(lookFrom).slerp(lookQ(camera.position, look), THREE.MathUtils.smoothstep(phaseT, 0, 2.5));
    // the water closes over you
    const waterY = pivotY(s) + WATER * s;
    const camY = renderer.xr.isPresenting ? renderer.xr.getCamera().getWorldPosition(new THREE.Vector3()).y : camera.position.y;
    grade.uniforms.uSub.value = THREE.MathUtils.clamp(1 - Math.abs(waterY - camY) / (0.0025 * s + 0.15), 0, 1);
    if (!under && waterY > camY) { under = true; inst.waterU.uFogCol.value.copy(scene.fog.color); sound.splash(); sound.underwater(1); world.group.visible = true; beginWorldLight(); }
    if (under) { U.uUnder.value = Math.min(1, U.uUnder.value + dt * 0.8); scene.fog.color.lerp(PAL.fog, Math.min(1, dt * 2)); scene.fog.density += (0.006 - scene.fog.density) * Math.min(1, dt * 1.5); underSky(); }
    if (u >= 1) { inst.group.scale.setScalar(S_END); inst.group.position.y = FINAL_PIVOT; caption('', 0.1); depthSaid = 0; enterWorld(true); }
  } else if (phase === 'descend') {
    grade.uniforms.uSub.value = Math.max(0, grade.uniforms.uSub.value - dt);
    // a long glide down through the water column: lanterns of the top notes, the hanging veils, then the forest
    const T = 22, u = Math.min(phaseT / T, 1), k = THREE.MathUtils.smootherstep(u, 0, 1);
    U.uUnder.value = Math.min(1, U.uUnder.value + dt);
    scene.fog.density += (0.006 - scene.fog.density) * Math.min(1, dt);
    const endY = FINAL_PIVOT + floorY(0, 30) + 30;
    const px = Math.sin(k * Math.PI) * 45, pz = SEAT + 30 * k;
    if (renderer.xr.isPresenting) { rig.position.set(px, THREE.MathUtils.lerp(0, endY - EYE, k), pz); }
    else {
      camera.position.set(px, THREE.MathUtils.lerp(camStart.y, endY, k), pz);
      const look = new THREE.Vector3(px * 0.3, camera.position.y - 70 * (1 - k) - 4, pz - 90);
      camera.quaternion.copy(lookFrom).slerp(lookQ(camera.position, look), THREE.MathUtils.smoothstep(phaseT, 0, 4));
    }
    if (phaseT > 3 && phaseT < 3.1) caption('the top notes drift in the upper water', 4);
    if (phaseT > 9 && phaseT < 9.1) caption('the heart notes hang in the middle', 4);
    if (phaseT > 15 && phaseT < 15.1) caption('the base roots into the ground', 4);
    if (u >= 1) enterWorld();
  } else if (phase === 'world' || phase === 'return') {
    swim(dt);
    if (phase === 'world') {
      grade.uniforms.uSub.value = Math.max(0, grade.uniforms.uSub.value - dt); U.uUnder.value = Math.min(1, U.uUnder.value + dt);
      // the layers of the blend, named once as you pass through them on your own way down
      const cy = (renderer.xr.isPresenting ? renderer.xr.getCamera().getWorldPosition(new THREE.Vector3()) : camera.position).y;
      const h = cy - (FINAL_PIVOT + floorY(0, 30));
      if (depthSaid === 0 && h < 200) { depthSaid = 1; caption('the top notes drift in the upper water', 4); }
      if (depthSaid === 1 && h < 130) { depthSaid = 2; caption('the heart notes hang in the middle', 4); }
      if (depthSaid === 2 && h < 60) { depthSaid = 3; caption('the base roots into the ground', 4); }
    }
  }
  if (phase === 'return') returning(dt);
  if (world && world.group.visible) {
    world.update(dt, t, camera.getWorldPosition(new THREE.Vector3()), renderer.xr.isPresenting ? 0.5 : 1);
    clarity = Math.max(0, clarity - dt * 0.15);
    flowU.value = 0.4 + 1.6 * E.att;
    if (phase === 'world') scene.fog.density += ((0.0075 - 0.002 * M.F) * (1.25 - 0.5 * E.med) * (1 - 0.5 * clarity) * (renderer.xr.isPresenting ? 1.7 : 1) - scene.fog.density) * Math.min(1, dt * 2);
    fogU.value = scene.fog.density;
    // deeper is darker: the fog takes the colour of the depth you are at
    const camL = camera.getWorldPosition(new THREE.Vector3()); const depth01 = THREE.MathUtils.clamp((camL.y - (FINAL_PIVOT + floorY(camL.x, camL.z))) / 220, 0, 1);
    PAL.fogNow = (PAL.fogNow || new THREE.Color()).copy(PAL.deep).lerp(PAL.fog, 0.45 + 0.45 * depth01).lerp(PAL.sky, 0.12 * depth01 * depth01).multiplyScalar(0.62);
    const cw = camera.getWorldPosition(new THREE.Vector3());
    sun.position.set(cw.x + 60, cw.y + 200, cw.z + 40); sun.target.position.set(cw.x, cw.y - 20, cw.z - 30);
    grade.uniforms.uTint.value.copy(PAL.light); if (under) underSky();
    inst.waterU.uFogCol.value.copy(scene.fog.color);
    hemi.intensity += (0.9 - hemi.intensity) * Math.min(1, dt); hemi.color.copy(PAL.light); hemi.groundColor.copy(PAL.fog);
    // drift the light toward the current blend
    scene.fog.color.lerp(PAL.fogNow || PAL.fog, Math.min(1, dt * 0.5)); sun.color.lerp(lightTone, Math.min(1, dt * 0.5)); U.uCausticCol.value.copy(PAL.light).multiplyScalar(0.85);
  }
  grade.uniforms.uFlash.value = Math.max(0, grade.uniforms.uFlash.value - dt * 0.8);
  if (labelT > 0 && (labelT -= dt) <= 0) $('label').style.opacity = 0;
  if (capT > 0 && (capT -= dt) <= 0) $('caption').style.opacity = 0;
  for (const p of flying) p.step(dt);
  if (fp) fp.update(dt, keys.size ? 1 : 0);
  if (handsXR && renderer.xr.isPresenting) handsXR.update(dt, t);
  vrBottle.update(dt); vrInv.update(dt);
}
let lastPhase = '';
// the world is the music: nearby bodies hum in their oil's note, things around you ping more often when attention rises
let nearT = 0;
function worldSound(dt) {
  const cw = camera.getWorldPosition(new THREE.Vector3()), gp = world.group.position;
  if ((nearT -= dt) <= 0) {
    nearT = 0.3;
    const list = world.entries.filter((x) => x.oil >= 0 && x.species !== 'monument' && x.grow > 0.3)
      .map((x) => ({ x, p: x.center.clone().add(gp) })).map((o) => ({ ...o, d: o.p.distanceTo(cw) })).filter((o) => o.d < 70).sort((a, b) => a.d - b.d).slice(0, 4)
      .map(({ x, p, d }) => ({ key: (x.c.cx || 0) + ':' + (x.c.cz || 0) + ':' + x.species + x.i, oil: x.oil, species: x.species, pos: p, level: 0.012 * Math.pow(1 - d / 70, 2) * (1 + 1.5 * Math.max(0, x.c.A.aPulse.array[x.i] || 0)) }));
    sound.setNear(list);
  }
  if (Math.random() < dt * (0.12 + 0.5 * E.att)) {
    const sp = world.species, pools = [[sp.lantern.list, 0, 1], [sp.radio.list, 2, 1], [sp.cells.list, 1, 2]];
    const [list, oil, oct] = pools[Math.floor(Math.random() * 3)];
    const near = list.filter((f) => f.p.distanceTo(cw.clone().sub(gp)) < 45);
    if (near.length) { const f = near[Math.floor(Math.random() * near.length)]; sound.ping(oil, f.p.clone().add(gp), 0.02 + 0.02 * E.att, oct); }
  }
}
let sesT = 0, E = sample(0), lastLap = 0;
const lightTone = new THREE.Color(1, 1, 1);
const COMPOSE_MAX = 60;   // the ritual at the chalice is the first minute only
// the three scents of the recorded session arrive in the world at their real times; each was smelled twice
const pending = [];
function sessionDrops() {
  if (E.lap !== lastLap) {
    lastLap = E.lap;
    const sc = SESSION.find((x) => x.sniffs.includes(E.lap));
    if (sc) {
      const k = sc.sniffs.indexOf(E.lap) + 1;
      caption(`${sc.name} · smelled ${k} of 2`, 4.5); showLabel(sc.name, sc.what + '. Its oils fall into the world as drops, at the time they were smelled in the recording.');
      world.surge(Object.keys(sc.drops).map((id) => OILS.findIndex((o) => o.id === id)), camera.getWorldPosition(new THREE.Vector3()).sub(world.group.position));
      let d = 0; for (const [id, n] of Object.entries(sc.drops)) for (let j = 0; j < n; j++) pending.push({ oil: OILS.findIndex((o) => o.id === id), at: U.uTime.value + 0.6 + (d++) * 1.1 });
    }
  }
  for (let i = pending.length - 1; i >= 0; i--) {
    if (U.uTime.value < pending[i].at) continue;
    const { oil } = pending.splice(i, 1)[0];
    const cw = camera.getWorldPosition(new THREE.Vector3()), fwdv = camera.getWorldDirection(new THREE.Vector3());
    const near = world.entries.filter((x) => x.species !== 'canopy' && x.species !== 'stone' && x.grow > 0.5).map((x) => [x, x.center.clone().add(world.group.position)])
      .filter(([, p]) => p.distanceTo(cw) < 70 && p.clone().sub(cw).normalize().dot(fwdv) > 0.35);
    const pick = near.length ? near[Math.floor(Math.random() * near.length)] : null;
    const to = pick ? pick[1] : cw.clone().addScaledVector(fwdv, 8);
    releaseDrop(oil, cw.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, 10 + Math.random() * 6, (Math.random() - 0.5) * 8)), to, pick ? pick[0] : null);
  }
}
// a small trace of the recording, with the scents shaded
const eegCv = document.createElement('canvas'); eegCv.width = 520; eegCv.height = 150;
eegCv.style.cssText = 'position:fixed;left:28px;bottom:24px;width:260px;height:75px;opacity:0;transition:opacity 1s;pointer-events:none';
document.body.appendChild(eegCv);
const eegCap = document.createElement('div'); eegCap.style.cssText = 'position:fixed;left:28px;bottom:104px;font-size:10.5px;color:rgba(236,230,220,.6);letter-spacing:.04em;opacity:0;transition:opacity 1s;pointer-events:none;width:300px';
eegCap.innerHTML = 'EEG replay · MindWave, 13 Dec · <span style="color:#f2e6c8">attention</span> · <span style="color:#b9a6ff">meditation</span> · <span style="color:#888">arousal−calm</span><br>device indicators, not emotions';
document.body.appendChild(eegCap);
function drawEEG() {
  const x = eegCv.getContext('2d'), w = eegCv.width, h = eegCv.height, N = SERIES.att.length;
  x.clearRect(0, 0, w, h);
  [0, 1, 2].forEach((b) => { x.fillStyle = 'rgba(236,230,220,0.07)'; x.fillRect(BOUNDS[b * 4] / N * w, 0, (BOUNDS[b * 4 + 4] - BOUNDS[b * 4]) / N * w, h); x.fillStyle = 'rgba(236,230,220,0.45)'; x.font = '18px DM Sans'; x.fillText(String(b + 1), BOUNDS[b * 4] / N * w + 6, 20); });
  const line = (a, c, k = 1) => { x.strokeStyle = c; x.lineWidth = 2; x.beginPath(); a.forEach((v, i) => { const px = i / (N - 1) * w, py = h - 6 - (0.5 + (v - 0.5) * k) * (h - 30); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); };
  line(SERIES.ac, 'rgba(150,150,150,0.7)', EEGW.ac); line(SERIES.med, '#b9a6ff'); line(SERIES.att, '#f2e6c8');
  x.fillStyle = '#fff'; x.fillRect(E.t / N * w - 1, 0, 2, h);
}

// ------------------------------------------------------------------ in the world: swim, choose an oil, release drops
const keys = new Set();
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase(); keys.add(k);
  if (phase === 'compose' && k >= '1' && k <= '7') addDrop(+k - 1);
  if (phase === 'compose' && k === 'm') startMix();
  if (phase === 'world' && k >= '1' && k <= '7') selectOil(+k - 1, true);
  if (phase === 'world' && k === 'escape') putAway();
  if (phase === 'world' && k === 'r') startReturn();
  if (phase === 'world' && k === 'g') $('legend').style.opacity = $('legend').style.opacity === '1' ? 0 : 1;
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
let depthSaid = 3;
function enterWorld(fromSurface = false) {
  phase = 'world'; phaseT = 0;
  if (!renderer.xr.isPresenting) {
    controls.enabled = true; controls.minDistance = 0.5; controls.maxDistance = 120; controls.minPolarAngle = 0.2; controls.maxPolarAngle = Math.PI * 0.8;
    if (fromSurface) controls.target.set(camera.position.x, camera.position.y - 30, camera.position.z - 28);
    else controls.target.set(camera.position.x * 0.5, camera.position.y - 9, camera.position.z - 45);
    controls.update();
  }
  $('oils').style.opacity = 1; putAway(); sesT = 0; lastLap = 0; eegCv.style.opacity = 0.9; eegCap.style.opacity = 1; $('legend').style.opacity = 1; setTimeout(() => { if (phase === 'world') $('legend').style.opacity = 0; }, 14000);
  if (fromSurface) caption(renderer.xr.isPresenting ? 'swim down — push the water aside with both hands' : 'swim down — look down and hold W (shift to go faster)', 6);
  setHint('<b>drag</b> look · <b>WASD</b> swim (<b>shift</b> fast) · <b>Q / E</b> down, up<br><b>1–7</b> take a bottle out · <b>click</b> release a drop · <b>Esc</b> put it back<br><b>G</b> why this world · <b>R</b> evaporate and return');
}
const fwd = new THREE.Vector3(), side = new THREE.Vector3();
function swim(dt) {
  if (renderer.xr.isPresenting) return;
  const sp = (keys.has('shift') ? 45 : 11) * dt; camera.getWorldDirection(fwd); side.crossVectors(fwd, camera.up).normalize();
  const mv = new THREE.Vector3();
  if (keys.has('w') || keys.has('arrowup')) mv.addScaledVector(fwd, sp); if (keys.has('s') || keys.has('arrowdown')) mv.addScaledVector(fwd, -sp);
  if (keys.has('a') || keys.has('arrowleft')) mv.addScaledVector(side, -sp); if (keys.has('d') || keys.has('arrowright')) mv.addScaledVector(side, sp);
  if (keys.has('e')) mv.y += sp; if (keys.has('q')) mv.y -= sp;
  if (mv.lengthSq()) { camera.position.add(mv); controls.target.add(mv); }
  const fy = FINAL_PIVOT + floorY(camera.position.x, camera.position.z) + 1.5; if (camera.position.y < fy) { controls.target.y += fy - camera.position.y; camera.position.y = fy; }
  if (phase === 'world') controls.update();
}
const flying = [];
function releaseDrop(oil, from, to, ent) {
  const col = new THREE.Color(OILS[oil].color);
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2) }));
  const trail = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 24 }, () => from.clone())), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(m, trail);
  const dur = 0.5 + from.distanceTo(to) * 0.012, P0 = from.clone(), P1 = to.clone(); let t = 0, hist = [];
  sound.note(oil, { vel: 0.25, dur: 1.2, oct: 1 });
  flying.push({ step(dt) {
    t += dt / dur; const k = Math.min(t, 1);
    m.position.lerpVectors(P0, P1, k); m.position.y += Math.sin(k * Math.PI) * Math.min(3, P0.distanceTo(P1) * 0.15); m.scale.setScalar(0.06 + 0.94 * Math.min(1, k * 3));
    hist.unshift(m.position.clone()); hist = hist.slice(0, 24); trail.geometry.setFromPoints(hist);
    if (k >= 1) {
      scene.remove(m, trail); flying.splice(flying.indexOf(this), 1);
      const local = world.group.worldToLocal(P1.clone());
      world.react(oil, local, ent);
      sound.hit(oil, ent ? ent.species : 'glaze', P1, ent ? ent.scale : 3);
      worldDrops[oil]++; M = mood(worldDrops); B = breath(M); PAL = palette(M);
      showLabel(OILS[oil].name, `The drop reaches the ${ent ? ent.species : 'glaze'}. ${OILS[oil].habit[0].toUpperCase() + OILS[oil].habit.slice(1)}.`);
    }
  } });
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let downAt = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  if (phase === 'compose') {
    const hit = ray.intersectObjects(inst.group.children, true).find((x) => x.object.userData.action);
    if (hit) { if (hit.object.userData.action === 'bottle') addDrop(hit.object.userData.oil); else if (hit.object.userData.action === 'mix') startMix(); }
  } else if (phase === 'world') worldClick(ray.ray.origin.clone(), ray.ray.direction.clone());
});
function worldClick(origin, dir) {
  if (!holding) { $('oils').animate([{ transform: 'translateY(-50%) translateX(0)' }, { transform: 'translateY(-50%) translateX(-8px)' }, { transform: 'translateY(-50%) translateX(0)' }], { duration: 420 }); setHint('take a bottle from the inventory first'); return; }
  ray.set(origin, dir); ray.far = 400;
  const hit = ray.intersectObjects(pickables, false)[0] || ray.intersectObject(inst.bowlIn, false)[0];
  const to = hit ? hit.point : origin.clone().addScaledVector(dir, 40);
  const ent = hit && hit.instanceId !== undefined ? world.lookup(hit) : null;
  if (ent && ent.species === 'canopy') { /* architecture answers too */ }
  let from = origin.clone().addScaledVector(dir, 0.6).add(new THREE.Vector3(0, -0.25, 0));
  if (fp && fp.ready() && !renderer.xr.isPresenting) { fp.press(); from = fp.tipWorld(); }
  if (renderer.xr.isPresenting && vrBottle.g.parent) { vrBottle.press(); from = vrBottle.tipWorld(); }
  releaseDrop(selected, from, to, ent);
}
renderer.domElement.addEventListener('pointermove', (e) => {
  if (phase !== 'compose') return;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(inst.group.children, true).find((x) => x.object.userData.action);
  renderer.domElement.style.cursor = hit ? 'pointer' : '';
  if (hit && hit.object.userData.action === 'bottle') { const o = OILS[hit.object.userData.oil]; showLabel(`${o.name} · ${o.note}`, `${o.plant}. ${o.molecule}. ${o.layer} note · ${o.timbre}. Uplift ${o.U} · Soothe ${o.S} · Focus ${o.F}.`); }
  else if (hit && hit.object.userData.action === 'mix') showLabel('MIX', 'Play the blend as one chord, then go into it.');
});

// ------------------------------------------------------------------ return: the oils evaporate in their real order, you rise, the chalice closes
let retT = 0;
function startReturn() {
  if (phase !== 'world') return; phase = 'return'; sound.setNear([]); fp && fp.show(false); retT = 0; controls.enabled = false; $('oils').style.opacity = 0; $('legend').style.opacity = 0; eegCv.style.opacity = 0; eegCap.style.opacity = 0; pending.length = 0;
  caption('the oils evaporate — top notes first', 4); lookFrom.copy(camera.quaternion); camStart.copy(camera.position);
}
function returning(dt) {
  retT += dt;
  const L = (a, b) => 1 - THREE.MathUtils.smoothstep(retT, a, b);
  world.evaporate('top', L(1, 7)); world.evaporate('heart', L(7, 14)); world.evaporate('base', L(14, 21));
  if (retT > 1 && retT < 1.05) sound.fadeLayer('top', 5); if (retT > 7 && retT < 7.05) { sound.fadeLayer('heart', 6); caption('then the heart', 3); } if (retT > 14 && retT < 14.05) { sound.fadeLayer('base', 6); caption('the resin stays longest', 3); }
  if (retT > 20) {
    // rise, and the chalice closes back to its size
    const u = Math.min((retT - 20) / 12, 1), k = THREE.MathUtils.smootherstep(u, 0, 1);
    const s = Math.pow(S_END, 1 - k); inst.group.scale.setScalar(s); inst.group.position.y = pivotY(s); inst.sculpt.forEach((m, i) => { m.visible = s < 12 || i > 0; });
    if (!renderer.xr.isPresenting) { camera.position.lerp(new THREE.Vector3(0, EYE, SEAT), Math.min(1, dt * 1.5)); camera.quaternion.slerp(lookQ(camera.position, new THREE.Vector3(0, 0.36, -0.02)), Math.min(1, dt * 1.2)); }
    else rig.position.lerp(new THREE.Vector3(0, 0, SEAT), Math.min(1, dt * 1.5));
    const waterY = pivotY(s) + WATER * s;
    if (under && waterY < (renderer.xr.isPresenting ? 0.85 : camera.position.y)) { under = false; inst.bottles.forEach((b) => { b.group.visible = true; }); inst.group.traverse((m) => { if (m.material && m.material.transmission > 0) m.visible = true; }); sound.underwater(0); world.group.visible = false; scene.environment = envRoom; scene.environmentIntensity = 0.3; sun.castShadow = false; bloom.strength = 0.28; bloom.threshold = 0.9; }
    if (!under) { inst.porcelainIn.color.set(0xe4e1da); U.uUnder.value = Math.max(0, U.uUnder.value - dt); const r = THREE.MathUtils.smoothstep(u, 0.6, 1); room.visible = true; fade.forEach((m) => { m.opacity = r; m.depthWrite = r > 0.5; }); spot.intensity = 6 * r; back.intensity = 2.5 * r; sun.intensity = 2.4 * (1 - r); skyU.uTop.value.lerp(new THREE.Color('#0e0c0b'), r); skyU.uMid.value.lerp(new THREE.Color('#0e0c0b'), r); skyU.uBot.value.lerp(new THREE.Color('#080706'), r); scene.fog.color.copy(skyU.uMid.value); scene.fog.density = 0.2 / Math.pow(s, 0.92); dust.material.uniforms.uA.value = r; }
    if (u >= 1) {
      phase = 'compose'; phaseT = 0; sound.chordStop(3); scene.remove(world.group); world = null; drops.fill(0); refresh(); under = false;
      inst.waterU.uAmp.value = 0.15; inst.waterU.uMix.value = 0; inst.mix.userData.halo.opacity = 0; U.uBreath.value = 0;
      controls.enabled = true; controls.minDistance = 0.35; controls.maxDistance = 1.5; controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.45; controls.target.set(0, 0.36, -0.02);
      viewShift = 1; applyShift(); fp && fp.show(false); $('panel').style.visibility = 'visible'; $('panel').style.pointerEvents = ''; $('panel').style.opacity = 1; $('breathe').style.opacity = 0; setHint(composeHint); caption('the session leaves only its memory', 4);
      inst.bottles.forEach((b) => { b.fill = 0.085; }); spot.castShadow = true;
    }
  }
}

// ------------------------------------------------------------------ XR
const vrBtn = VRButton.createButton(renderer, { optionalFeatures: ['hand-tracking'] });
vrBtn.style.cssText += ';left:auto;right:28px;bottom:auto;top:24px;width:auto;padding:10px 18px;border-radius:2px;background:rgba(20,18,16,.55);border:1px solid rgba(236,230,220,.35);font:500 11px DM Sans;letter-spacing:.14em;';
document.body.appendChild(vrBtn);
let handsXR = null;
const vrBottle = heldBottle(); vrBottle.setOil(selected);
// the VR inventory: seven small bottles with their tickets, standing in an arc above the open palm
const vrInv = (() => {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const items = OILS.map((o, i) => {
    const b = heldBottle(); b.setOil(i); const s = new THREE.Group(); s.add(b.g); b.g.scale.setScalar(0.5);
    const hitM = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.11, 8).translate(0, 0.05, 0), new THREE.MeshBasicMaterial({ visible: false }));
    hitM.userData.oil = i; s.add(hitM); g.add(s); return { s, b, hitM, k: 0 };
  });
  let open = 0, want = false, hov = -1, flashT = 0;
  const c = new THREE.Vector3(), toHead = new THREE.Vector3(), side = new THREE.Vector3();
  return {
    open() { want = true; g.visible = true; }, close() { want = false; hov = -1; },
    hover(i) { hov = i; }, flash(i) { flashT = 0.35; sound.ping(i, c.clone(), 0.04, 0); },
    targets: () => (g.visible ? items.map((x) => x.hitM) : []),
    place(palm, head) {
      c.copy(palm); c.y += 0.07;
      toHead.subVectors(head, c); toHead.y = 0; toHead.normalize(); side.set(toHead.z, 0, -toHead.x);
      items.forEach((x, i) => { const a = i - 3; x.s.position.copy(c).addScaledVector(side, a * 0.052).addScaledVector(toHead, -Math.abs(a) * Math.abs(a) * 0.006); x.s.lookAt(x.s.position.clone().add(toHead)); });
    },
    update(dt) {
      open += ((want ? 1 : 0) - open) * Math.min(1, dt * 10); if (!want && open < 0.02) g.visible = false;
      flashT = Math.max(0, flashT - dt);
      items.forEach((x, i) => { x.k += ((i === hov ? 1 : 0) - x.k) * Math.min(1, dt * 12); const held = holding && i === selected; x.s.scale.setScalar(open * (1 + 0.35 * x.k) * (held ? 0.8 : 1)); x.b.update(dt); });
    },
  };
})();
handsXR = setupHands({ renderer, scene, dolly: rig, floorY: (x, z) => (phase === 'world' ? FINAL_PIVOT + floorY(x, z) - (EYE - 0.85) : -999),
  pickables: () => (phase === 'compose' ? inst.group.children : phase === 'world' ? [...pickables, inst.bowlIn] : []),
  canSwim: () => phase === 'world',
  onPinch: (side, hit, origin, dir) => {
    if (phase === 'compose') { const o = hit && (hit.object.userData.action ? hit.object : null); if (o && o.userData.action === 'bottle') addDrop(o.userData.oil); else if (o && o.userData.action === 'mix') startMix(); }
    else if (phase === 'world' && holding && side === holdSide) worldClick(origin, dir);
  },
  pickOil: (side, oil) => { if (holding && holdSide === side && oil === selected) putAway(); else { holdSide = side; selectOil(oil); vrInv.flash(oil); } },
  inv: vrInv,
  holding: (side) => phase === 'world' && holding && side === holdSide,
  // the bottle sits in the right palm: its axis along the thumb–little finger line, a little in front of the palm
  attach: (side, wrist, holds) => {
    if (side !== holdSide) return;
    const sx = side === 'right' ? 1 : -1;   // mirrored for the left hand: the bottle's top is always on the thumb side
    if (holds && vrBottle.g.parent !== wrist) { wrist.add(vrBottle.g); vrBottle.g.position.set(0.06 * sx, -0.035, -0.075); vrBottle.g.rotation.set(0, 0, sx * Math.PI / 2); }
    vrBottle.g.visible = holds;
  } }, XRHandModelFactory);
renderer.xr.addEventListener('sessionstart', () => { renderer.xr.setFoveation(1); renderer.shadowMap.enabled = false; sound.start(); fp && fp.show(false); rig.position.set(0, phase === 'world' ? camera.position.y - EYE : 0, SEAT); camera.position.set(0, 0, 0); handsXR.reset(); });
renderer.xr.addEventListener('sessionend', () => { renderer.shadowMap.enabled = true; if (phase === 'world' && holding && fp) fp.show(true); rig.position.set(0, 0, 0); camera.position.set(0, EYE, SEAT); });

// ------------------------------------------------------------------ start
const composeHint = '<b>click a bottle</b> to release a drop · <b>1–7</b> the same<br>you have one minute at the chalice — then it mixes by itself<br><b>MIX</b> (or M) to go in sooner';
setHint(composeHint); refresh();
$('panel').style.opacity = 0;
$('go').addEventListener('click', () => { sound.start(); $('start').style.opacity = 0; setTimeout(() => $('start').remove(), 1500); phase = 'compose'; phaseT = 0; sesT = 0; $('panel').style.opacity = 1; refresh(); });
assetsReady.then(() => { fp = setupFirstPerson(camera, templates, toFloat); fp.setOil(selected); say('ready'); }).catch((e) => say('could not load the world: ' + e.message));

const clock = new THREE.Clock();
function render() { if (renderer.xr.isPresenting) renderer.render(scene, camera); else composer.render(); }
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; applyShift(); camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); grade.uniforms.uRes.value.set(innerWidth, innerHeight); });

window.ACCORD = {
  ready: assetsReady, update, render, drops, inst, camera, controls, scene, U, renderer,
  begin() { $('go').click(); },
  add: addDrop, mix: startMix, get phase() { return phase; }, get world() { return world; }, selectOil, worldClick, startReturn,
  step(sec, dt = 1 / 30) { for (let t = 0; t < sec; t += dt) update(dt); render(); },
};
if (!TEST) renderer.setAnimationLoop(() => { update(Math.min(clock.getDelta(), 0.05)); render(); });
