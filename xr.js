// ACCORD — hand-tracking interaction for Quest.
//   SWIM   backs of the hands facing each other in front of you, then push both hands out to the sides (breaststroke).
//          Each stroke pushes you towards where you are looking (up and down included); you glide and slow down.
//   DROP   point with the index finger, close thumb and index (pinch): a drop flies along the finger's direction
//          and lands on the organism it reaches.
import * as THREE from 'three';

export const SWIM = { minOut: 0.35, minPalm: 0.3, gain: 9, maxSpeed: 14, drag: 0.9, both: 1.0, single: 0.35 };
export const PINCH = { on: 0.02, off: 0.04 };
//   INVENTORY  turn a palm up: the seven bottles appear above it; point at one with the other hand and pinch to take it.
//              Pick the same bottle again to put it back.

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

// palm normal (pointing out of the palm). joints: {wrist, index, pinky} positions (metacarpals), side 'left'|'right'
export function palmNormal(wrist, index, pinky, side, out = new THREE.Vector3()) {
  _a.subVectors(index, wrist); _b.subVectors(pinky, wrist);
  out.crossVectors(_a, _b).normalize();
  if (side === 'left') out.negate();
  return out;
}

// how much one hand is stroking outward this frame (m/s, 0 if not a swim stroke)
export function strokeOf(palmPos, prevPos, dt, palmN, right, side) {
  if (!prevPos || dt <= 0) return 0;
  const outward = _c.copy(right).multiplyScalar(side === 'left' ? -1 : 1);
  const v = _a.subVectors(palmPos, prevPos).divideScalar(dt);
  const vOut = v.dot(outward), palmOut = palmN.dot(outward);
  if (vOut < SWIM.minOut || palmOut < SWIM.minPalm) return 0;
  return vOut * palmOut;
}

// combine both hands into a change of swim velocity along the look direction
export function swimStep(vel, look, strokes, dt) {
  const [l, r] = strokes;
  const power = (l > 0 && r > 0) ? (l + r) * SWIM.both : (l + r) * SWIM.single;
  vel.addScaledVector(look, power * SWIM.gain * dt);
  if (vel.length() > SWIM.maxSpeed) vel.setLength(SWIM.maxSpeed);
  vel.multiplyScalar(Math.exp(-SWIM.drag * dt));
  return vel;
}

// pinch state with hysteresis; returns 'start' | 'end' | null
export function pinchStep(state, thumbTip, indexTip) {
  const d = thumbTip.distanceTo(indexTip);
  if (!state.on && d < PINCH.on) { state.on = true; return 'start'; }
  if (state.on && d > PINCH.off) { state.on = false; return 'end'; }
  return null;
}

// the pointing ray of the index finger: from its base knuckle along the finger's first bone
export function indexRay(meta, proximal, wrist, origin, dir) {
  origin.copy(proximal);
  dir.subVectors(proximal, meta).normalize();
  _a.subVectors(proximal, wrist).normalize();
  dir.lerp(_a, 0.35).normalize();         // steadier when the finger bends during the pinch
  return dir;
}

// wires everything into the scene. deps: { renderer, scene, dolly, pickables, pulse, floorY }
export function setupHands(deps, XRHandModelFactory) {
  const { renderer, dolly, floorY } = deps;
  // real-looking hands (generic hand mesh), skinned warm; they stay invisible while you swim and appear only holding a bottle
  const skin = new THREE.MeshPhysicalMaterial({ color: 0xc89a84, roughness: 0.6, sheen: 0.5, sheenColor: 0xe8a890 });
  const factory = new XRHandModelFactory(null, (obj) => obj.traverse((m) => { if (m.isMesh) { m.material = skin; m.frustumCulled = false; } }));
  const ray = new THREE.Raycaster(); ray.far = 60;
  const vel = new THREE.Vector3(), look = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const drops = [];
  const dropGeo = new THREE.SphereGeometry(0.035, 16, 12);

  const hands = [0, 1].map((i) => {
    const h = renderer.xr.getHand(i);
    const model = factory.createHandModel(h, 'mesh'); model.visible = false;
    h.add(model); dolly.add(h);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: 0xf4efe6, transparent: true, opacity: 0.25, depthWrite: false }));
    line.frustumCulled = false; line.visible = false; dolly.add(line);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthTest: false }));
    dot.visible = false; deps.scene.add(dot);
    h.userData = { model, side: null, prev: null, pinch: { on: false }, line, dot, o: new THREE.Vector3(), d: new THREE.Vector3(), hit: null };
    h.addEventListener('connected', (e) => { h.userData.side = e.data.handedness; });
    h.addEventListener('disconnected', () => { h.userData.side = null; h.userData.prev = null; line.visible = false; dot.visible = false; });
    return h;
  });

  const J = (h, n) => h.joints && h.joints[n];

  // inventory: turn one palm up (held a moment) and the bottles appear above it; point with the other hand and pinch to take one
  let invSide = null, invLost = 0;
  const _hp = new THREE.Vector3();
  function update(dt, t) {
    const head = renderer.xr.getCamera();
    head.getWorldDirection(look);                      // dolly is not rotated, so world = dolly space for directions
    right.crossVectors(look, up); if (right.lengthSq() < 1e-4) right.set(1, 0, 0); right.normalize();
    head.getWorldPosition(_hp);

    const strokes = [0, 0]; const seen = {};
    hands.forEach((h) => {
      const u = h.userData, w = J(h, 'wrist'), im = J(h, 'index-finger-metacarpal'), pm = J(h, 'pinky-finger-metacarpal'),
        mm = J(h, 'middle-finger-metacarpal'), ip = J(h, 'index-finger-phalanx-proximal'), it = J(h, 'index-finger-tip'), tt = J(h, 'thumb-tip');
      if (!u.side || !w || !im || !pm || !mm || !it || !tt || !ip || !w.visible) { u.line.visible = false; u.dot.visible = false; u.model.visible = false; u.upT = 0; return; }
      seen[u.side] = true;
      const holds = deps.holding(u.side); u.model.visible = holds; if (deps.attach) deps.attach(u.side, w, holds);
      const n = palmNormal(w.position, im.position, pm.position, u.side, new THREE.Vector3());
      // swim: joint positions are in the dolly's space, so our own gliding does not count as a stroke
      strokes[u.side === 'left' ? 0 : 1] = strokeOf(mm.position, u.prev, dt, n, right, u.side);
      u.prev = (u.prev || new THREE.Vector3()).copy(mm.position);

      // palm up → open the inventory over this hand
      const palmUp = n.y > 0.6 && !holds;
      u.upT = palmUp ? (u.upT || 0) + dt : 0;
      if (!invSide && deps.canSwim() && u.upT > 0.35) { invSide = u.side; invLost = 0; deps.inv.open(); }
      if (invSide === u.side) {
        invLost = n.y < 0.35 ? invLost + dt : 0;
        if (invLost > 0.45) { invSide = null; deps.inv.close(); }
        else deps.inv.place(mm.position.clone().applyMatrix4(dolly.matrixWorld), _hp);
      }

      // point + pinch
      indexRay(im.position, ip.position, w.position, u.o, u.d);
      const o = u.o.clone().applyMatrix4(dolly.matrixWorld);
      const ps = pinchStep(u.pinch, tt.position, it.position);
      if (invSide === u.side) { u.line.visible = false; u.dot.visible = false; return; }   // the open hand only holds the inventory
      if (invSide && invSide !== u.side) {
        // the other hand chooses a bottle
        ray.set(o, u.d); ray.far = 3;
        const hit = ray.intersectObjects(deps.inv.targets(), false)[0] || null;
        const oil = hit ? hit.object.userData.oil : -1; deps.inv.hover(oil);
        const len = hit ? hit.distance : 0.6;
        u.line.position.copy(u.o); u.line.lookAt(u.o.clone().add(u.d)); u.line.rotateY(Math.PI);
        u.line.scale.set(1, 1, len); u.line.visible = true; u.line.material.opacity = hit ? 0.7 : 0.3; u.dot.visible = false;
        if (ps === 'start' && oil >= 0) deps.pickOil(u.side, oil);
        return;
      }
      ray.set(o, u.d); ray.far = 400;
      const hit = (holds || !deps.canSwim()) ? ray.intersectObjects(deps.pickables(), true).find((x) => x.object.visible) || null : null;
      u.hit = hit || null;
      const len = hit ? hit.distance : 4;
      u.line.position.copy(u.o); u.line.lookAt(u.o.clone().add(u.d)); u.line.rotateY(Math.PI);
      u.line.scale.set(1, 1, len); u.line.visible = holds || !deps.canSwim();
      u.line.material.opacity = hit ? 0.55 : 0.18;
      u.dot.visible = !!hit && u.line.visible; if (hit) u.dot.position.copy(hit.point);
      if (ps === 'start') deps.onPinch(u.side, hit, o.clone(), u.d.clone());
    });
    if (invSide && (!seen[invSide] || !deps.canSwim())) { invSide = null; deps.inv.close(); }

    if (!deps.canSwim()) { vel.set(0, 0, 0); return; }
    swimStep(vel, look, strokes, dt);
    dolly.position.addScaledVector(vel, dt);
    const fy = floorY(dolly.position.x, dolly.position.z);
    if (dolly.position.y < fy) { dolly.position.y = fy; if (vel.y < 0) vel.y = 0; }
    if (dolly.position.y > fy + 230) dolly.position.y = fy + 230;

  }
  function reset() { vel.set(0, 0, 0); hands.forEach((h) => { h.userData.prev = null; }); }
  return { update, reset, hands };
}
