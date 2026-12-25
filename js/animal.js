// A living horse: the skeleton in motion, what its coat remembers, and what a brush, a sponge or a jug of water does to it.
import * as THREE from 'three';
import { V, rng, clamp, lerp, smooth } from './util.js';
import { NB, B, BONES, PARENT, STATE_W, HP } from './horse.js';
import * as C from './coat.js';

const ease = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-dt * r)), f32 = (a, n) => new THREE.Float32BufferAttribute(a, n), inst = (a, n) => new THREE.InstancedBufferAttribute(new Float32Array(a), n);
const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), e0 = new THREE.Euler(), v0 = V(), Z = V(0, 0, 1);
const LEGS = [['L', 1], ['R', 1], ['L', 0], ['R', 0]].map(([s, fore]) => ({ s, fore, side: s === 'L' ? 1 : -1, bones: fore ? ['arm', 'knee', 'fore'].map(n => B[n + s]) : ['thigh', 'gaskin', 'hock', 'hind'].map(n => B[n + s]) })); // near and far foreleg, near and far hind leg
export const KINDS = { soap: 0, mud: 1, wet: 2, sleek: 3 };

export class Horse {
  constructor(g, name) {
    Object.assign(this, { g, name, b: g.b, size: g.b.size, pos: V(), yaw: 0, scene: new THREE.Group(), shadow: new THREE.Group(), t: g.b.seed * 3.7 });
    this.local = Array.from({ length: NB }, () => new THREE.Quaternion()); this.shift = Array.from({ length: NB }, () => V()); this.world = Array.from({ length: NB }, () => new THREE.Matrix4()); this.root = new THREE.Matrix4();
    this.pivot = BONES.map(n => V(...(g.pivots[n] || [0, 0, 0]))); g.eyes.forEach(e => { this.pivot[e.s > 0 ? B.lidL : B.lidR].copy(e.e); }); g.ears.forEach((e, i) => { this.pivot[i ? B.earR : B.earL].copy(e.root); }); this.up = BONES.map(n => PARENT[n] ? B[PARENT[n]] : -1);
    this.parts();
    this.u.uB.value = this.world;
    // how it feels and what it is doing
    this.pose = { neck: 0, turn: 0, tilt: 0, nod: 0, lean: 0, bob: 0, ear: 0, earT: 0, lid: 0, tail: 0, rest: 0 }; this.want = { neck: 0, turn: 0, nod: 0, tilt: 0, lid: 0, ear: 0, lean: 0 }; this.joy = 0; this.bliss = 0; this.shake = -1; this.blink = 2; this.flick = 3; this.swish = 1.5; this.sw = 0; this.earK = [0, 0]; this.gait = 0; this.stride = 0; this.speed = 0;
    this.sway = [V(), V()]; this.swayV = [V(), V()]; this.was = [V(), V()]; this.busy = 0; this.pat = V(); this.restLeg = 3; this.restT = 6; this.breath = 0;
    this.measure(); this.move(0, 0); this.sway.forEach(s => s.set(0, 0, 0)); this.swayV.forEach(s => s.set(0, 0, 0));
  }

  // ---------------------------------------------------------------- the drawings it is made of
  parts() {
    const { g } = this, n = g.pos.length / 3, hairN = g.hair.length, cells = this.cells = n + hairN * 4, H = Math.ceil(cells / STATE_W); this.n = n;
    this.state = new Uint8Array(STATE_W * H * 4); this.st = new Float32Array(cells * 4); const tex = this.tex = new THREE.DataTexture(this.state, STATE_W, H, THREE.RGBAFormat, THREE.UnsignedByteType); tex.needsUpdate = true;
    const hd = new Float32Array(HP * 2 * hairN * 4), pack = b => b[0] + 32 * b[1] + b[2] * .98; g.hair.forEach((h, r) => { for (let i = 0; i < HP; i++) for (const [k, p] of [[i, h.comb[i]], [i + HP, h.wild[i]]]) { const o = (r * HP * 2 + k) * 4; hd[o] = p.x; hd[o + 1] = p.y; hd[o + 2] = p.z; hd[o + 3] = pack(h.bones[i]); } });
    const ht = new THREE.DataTexture(hd, HP * 2, hairN, THREE.RGBAFormat, THREE.FloatType); ht.needsUpdate = true;
    const u = this.u = { uB: { value: [] }, uState: { value: tex }, uHair: { value: ht }, uShow: { value: 1 }, uBreath: { value: 0 }, uSway: { value: [V(), V(), V()] }, uSize: { value: this.size } };
    const put = (geo, mat, sh) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; this.scene.add(m); if (sh) { const s = new THREE.Mesh(geo, sh); s.frustumCulled = false; this.shadow.add(s); } return m; };
    const body = new THREE.BufferGeometry(); body.setAttribute('position', f32(g.pos, 3)); body.setAttribute('normal', f32(g.nor, 3)); body.setAttribute('aCol', f32(g.col, 3)); body.setAttribute('aBw', f32(g.bw, 3)); body.setAttribute('aKind', f32(g.kind, 1)); body.setIndex(g.idx); put(body, C.horseMat(u), C.horseShadowMat(u));
    const quad = () => { const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', f32([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); return q; };
    { const q = quad(), a = { iP: [], iN: [], iT: [], iC: [], iS: [], iBw: [], iV: [] }; for (const s of g.strokes) { a.iP.push(...s.p); a.iN.push(...s.n); a.iT.push(...s.t); a.iC.push(...s.c); a.iS.push(s.w, s.h, s.brush, s.seed); a.iBw.push(g.bw[s.v * 3], g.bw[s.v * 3 + 1], g.bw[s.v * 3 + 2]); a.iV.push(s.v); } for (const [k, z] of [['iP', 3], ['iN', 3], ['iT', 3], ['iC', 3], ['iS', 4], ['iBw', 3], ['iV', 1]]) q.setAttribute(k, inst(a[k], z)); q.instanceCount = g.strokes.length; put(q, C.furMat(u)); }
    { // hair
      const q = new THREE.InstancedBufferGeometry(), p = [], ix = []; for (let i = 0; i < HP; i++) { p.push(-1, i / (HP - 1), 0, 1, i / (HP - 1), 0); if (i < HP - 1) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } q.setAttribute('position', f32(p, 3)); q.setIndex(ix);
      const r = rng(77), P = this.b.pal.mane, a = { iA: [], iM: [], iC: [], iE: [], iN: [] }; const { patches } = this.b, W = this.b.pal.white; g.hair.forEach((h, i) => { const white = h.white || patches && h.part === 0 && h.root > .30 && h.root < .52 || patches && h.part === 2 && h.root > .62, pal = white ? [W, [.90, .86, .80], [1, .98, .93]] : P, c = pal[Math.floor((h.k2 * .5 + r() * .5) * pal.length) % pal.length], e = pal[Math.floor(r() * pal.length)]; a.iA.push(i, h.w, n + i * 4, r()); a.iM.push(h.part, h.root, h.k, 0); const j = .92 + .16 * r(); a.iC.push(...c.map(x => x * j)); a.iE.push(...e.map((x, k) => (x * .6 + c[k] * .4) * j)); const m = h.n.clone().normalize(); a.iN.push(m.x, m.y, m.z); });
      for (const [k, z] of [['iA', 4], ['iM', 4], ['iC', 3], ['iE', 3], ['iN', 3]]) q.setAttribute(k, inst(a[k], z)); q.instanceCount = hairN; put(q, C.hairMat(u), C.hairShadowMat(u));
    }
    { // suds: more where a cell stands for more of the skin
      const area = new Float32Array(n), A = V(), P = V(), Q = V(); for (let i = 0; i < g.idx.length; i += 3) { const [a, b, c] = [g.idx[i], g.idx[i + 1], g.idx[i + 2]]; if (g.kind[a] > 1.5) continue; A.fromArray(g.pos, a * 3); P.fromArray(g.pos, b * 3).sub(A); Q.fromArray(g.pos, c * 3).sub(A); const s = P.cross(Q).length() / 6; area[a] += s; area[b] += s; area[c] += s; }
      const r = rng(5), q = quad(), a = { iP: [], iN: [], iBw: [], iS: [] }; let N = 0; this.area = area; const e = g.eyes; for (let i = 0; i < n; i++) { let k = area[i] * 1000; k = Math.floor(k) + (r() < k % 1 ? 1 : 0); A.fromArray(g.pos, i * 3); if (e.some(x => x.e.distanceTo(A) < .062 * g.S.h)) continue; for (; k > 0; k--) { const j = () => (r() - .5) * .03; a.iP.push(A.x + j(), A.y + j(), A.z + j()); a.iN.push(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]); a.iBw.push(g.bw[i * 3], g.bw[i * 3 + 1], g.bw[i * 3 + 2]); a.iS.push(i, (.012 + .030 * r() ** 2.2), r()); N++; } }
      g.hair.forEach((h, i) => { for (let k = 0; k < (h.part === 2 ? 2 : 1); k++) { if (r() > .8) continue; const j = 1 + Math.floor(r() * (HP - 2)), p = h.comb[j]; a.iP.push(p.x, p.y, p.z); a.iN.push(...h.n.clone().normalize()); a.iBw.push(...h.bones[j]); a.iS.push(n + i * 4 + Math.round(j / (HP - 1) * 3), .014 + .026 * r() ** 2, r()); N++; } });
      for (const [k, z] of [['iP', 3], ['iN', 3], ['iBw', 3], ['iS', 3]]) q.setAttribute(k, inst(a[k], z)); q.instanceCount = N; this.suds = put(q, C.sudsMat(u));
    }
    // the same points, for hands to find
    const rest = this.rest = new Float32Array(cells * 3), bw = this.cbw = new Float32Array(cells * 3), nr = this.cn = new Float32Array(cells * 3); rest.set(g.pos); bw.set(g.bw); nr.set(g.nor); g.hair.forEach((h, i) => { const m = h.n.clone().normalize(); for (let k = 0; k < 4; k++) { const j = Math.round(k / 3 * (HP - 1)), o = (n + i * 4 + k) * 3; h.comb[j].toArray(rest, o); bw.set(h.bones[j], o); m.toArray(nr, o); } });
    this.now = new Float32Array(cells * 3); this.hairMid = V();
  }

  // ---------------------------------------------------------------- moving it
  measure() {
    const p = i => this.pivot[i]; for (const l of LEGS) { const b = l.bones; const P = this['leg' + l.s + l.fore] = { l, foot: p(b[b.length - 1]).clone(), root: p(b[0]).clone() }; P.at = P.foot.clone(); P.tip = 0; }
    this.legs = LEGS.map(l => this['leg' + l.s + l.fore]); this.legs.forEach((P, i) => { P.stand = [.035, -.045, -.05, .045][i]; }); // it stands with its feet a little apart
  }
  bone(i, rx = 0, ry = 0, rz = 0) { this.local[i].setFromEuler(e0.set(rx, ry, rz, 'YZX')); }
  // legs find their own bend from where the hoof is to stand; `at` is in the horse's space before the body sways
  leg(P, inv) {
    const { l } = P, b = l.bones, t = v0.copy(P.at).applyMatrix4(inv), a = this.pivot[b[0]], k = this.pivot[b[1]], f = P.foot, tx = t.x - a.x, ty = t.y - a.y, rz = t.z - a.z, side = Math.atan2(rz - (f.z - a.z), -ty); const D = Math.hypot(tx, ty) / Math.cos(side * .5);
    let sum = 0; if (l.fore) {
      const la = k.distanceTo(a), lb = f.distanceTo(k), d = Math.min(D, la + lb - 1e-4), ca = clamp((la * la + lb * lb - d * d) / (2 * la * lb), -1, 1), bend = Math.PI - Math.acos(ca), restBend = Math.atan2(f.x - k.x, -(f.y - k.y)) - Math.atan2(k.x - a.x, -(k.y - a.y)), knee = -bend - restBend;
      const s = Math.sin(knee), c = Math.cos(knee), fx = k.x + (f.x - k.x) * c - (f.y - k.y) * s, fy = k.y + (f.x - k.x) * s + (f.y - k.y) * c, arm = Math.atan2(tx, -ty) - Math.atan2(fx - a.x, -(fy - a.y)); this.bone(b[0], -side * 1, 0, arm); this.bone(b[1], 0, 0, knee); sum = arm + knee; this.bone(b[2], 0, 0, clamp(-sum + P.tip, -1.9, .9));
    } else {
      const h = this.pivot[b[2]], reach = q => { let s = Math.sin(q * 1.06), c = Math.cos(q * 1.06); let fx = h.x + (f.x - h.x) * c - (f.y - h.y) * s, fy = h.y + (f.x - h.x) * s + (f.y - h.y) * c; s = Math.sin(-q); c = Math.cos(-q); const x = k.x + (fx - k.x) * c - (fy - k.y) * s, y = k.y + (fx - k.x) * s + (fy - k.y) * c; return [x - a.x, y - a.y]; };
      let lo = -.42, hi = 1.5; for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2, [x, y] = reach(m); Math.hypot(x, y) > D ? lo = m : hi = m; } const q = (lo + hi) / 2, [x, y] = reach(q), hip = Math.atan2(tx, -ty) - Math.atan2(x, -y); this.bone(b[0], -side, 0, hip); this.bone(b[1], 0, 0, -q); this.bone(b[2], 0, 0, q * 1.06); sum = hip + q * .06; this.bone(b[3], 0, 0, clamp(-sum + P.tip, -1.9, .9));
    }
  }
  // dt: how long since the last picture; wind: how lively the air is
  move(dt, wind = 1) {
    const t = this.t += dt, p = this.pose, w = this.want, e = r => 1 - Math.exp(-dt * r), sin = Math.sin; for (const k in w) p[k] += (w[k] - p[k]) * e(k === 'lid' ? 5 : 2.4);
    // small habits: breathing, blinking, an ear turned to a sound, a swish of the tail, a hind leg rested
    this.breath = sin(t * 1.25); this.u.uBreath.value = this.breath * .8 + Math.abs(this.speed) * .3;
    if ((this.blink -= dt) < 0) this.blink = 2 + Math.random() * 4.5; const blink = this.blink < .16 ? sin(this.blink / .16 * Math.PI) : 0, lid = clamp(Math.max(p.lid, blink));
    if ((this.flick -= dt) < 0) { this.flick = 1.6 + Math.random() * 4; this.earK[Math.random() * 2 | 0] = 1; } this.earK = this.earK.map(k => Math.max(0, k - dt * 1.9));
    if ((this.swish -= dt) < 0) { this.swish = 4 + Math.random() * 5; this.sw = 1.6; } this.sw = Math.max(0, this.sw - dt * .75); p.tail = sin(this.sw * 5.2) * Math.min(1, this.sw) * .42 + sin(t * .7) * .05;
    if ((this.restT -= dt) < 0) { this.restT = 9 + Math.random() * 9; this.restLeg = this.restLeg === 0 ? (Math.random() < .5 ? 2 : 3) : 0; } const resting = Math.abs(this.speed) < .05 && this.shake < 0 && this.restLeg && !this.wearing ? 1 : 0; p.rest += (resting - p.rest) * e(1.4);
    let roll = 0, yaw = 0, bobY = 0, pitch = 0, headR = 0, headY = 0; if (this.shake >= 0) { this.shake += dt; const a = this.shake, k = smooth(0, .25, a) * smooth(1.9, 1.1, a), ph = a * 27; roll = sin(ph) * .085 * k; headR = sin(ph + 1.1) * .34 * k * smooth(1.6, .9, a); headY = sin(ph + .6) * .10 * k; yaw = sin(ph * .5) * .02 * k; if (a > 1.95) this.shake = -1; }
    // walking: four beats, near hind, near fore, far hind, far fore; stepping back is the same, the other way round
    const v = Math.abs(this.speed), ph = this.stride, go = smooth(.02, .5, v), stepL = .45 * clamp(v / 1.05, .35, 1.2); if (go > 0) { bobY += (sin(ph * 12.566 + .6) * .010 - .012) * go; pitch += sin(ph * 12.566 + 2) * .010 * go; roll += sin(ph * 6.283) * .018 * go; }
    const restK = p.rest, rs = this.restLeg; this.legs.forEach((P, i) => { const beat = [.25, .75, 0, .5][i], c = ((ph + beat) % 1 + 1) % 1, duty = .62; let x = 0, y = 0, tip = 0; if (go > 0) { if (c < duty) { x = lerp(.5, -.5, c / duty); tip = -smooth(.84, 1, c / duty) * .55; y = smooth(.84, 1, c / duty) * .035; } else { const s = (c - duty) / (1 - duty); x = lerp(-.5, .5, smooth(0, 1, s)); y = Math.sin(Math.PI * Math.pow(s, .8)) * (i < 2 ? .115 : .085) + .035 * (1 - s); tip = lerp(-.95, .16, smooth(.1, .95, s)); } x *= stepL * 1.7 * go; y *= go; tip *= go; }
      if (i === rs && i > 1) { const k = restK * (1 - go); x += .085 * k; y += .020 * k; tip -= .62 * k; } if (P.paw) { const a = P.paw; y += a * .10; x += a * .05; tip -= a * .8; } P.at.set(P.foot.x + x + P.stand * (1 - go), P.foot.y + y, P.foot.z * (1 - .22 * go)); P.tip = tip; });
    if (rs > 1) roll += (rs === 2 ? -1 : 1) * .018 * restK * (1 - go);
    this.give = (this.give || 0) * Math.exp(-dt * 5); bobY -= this.give * .035; // it gives a little under a saddle
    // the body
    this.shift[0].set(p.lean * .02, bobY - .006 * restK, 0); this.bone(0, roll, yaw, pitch);
    { const c = this.pivot[0]; m0.makeRotationFromQuaternion(this.local[0]); v0.copy(c).applyMatrix4(m0); m0.setPosition(c.x - v0.x + this.shift[0].x, c.y - v0.y + this.shift[0].y, -v0.z + c.z); m1.copy(m0).invert(); } for (const P of this.legs) this.leg(P, m1);
    // neck and head: a nod with the walk, breath, and wherever it is looking
    const nod = sin(ph * 12.566 + 1.2) * .045 * go, idle = sin(t * .9) * .012 + sin(t * .37) * .016, tn = p.turn + headY + sin(t * .31) * .05 * (1 - this.busy); const nk = p.neck + nod + idle - pitch;
    this.bone(B.neck, headR * .15 - roll * .5, tn * .30, nk * .55); this.bone(B.neck2, headR * .30, tn * .36, nk * .50); this.bone(B.head, headR * .9 + p.tilt - tn * .10, tn * .42, p.nod - nk * .55 + sin(t * 1.25 + .5) * .008);
    const fw = p.ear; for (const [i, s] of [[0, 1], [1, -1]]) { const k = this.earK[i], fl = sin(k * 15) * k * .28; this.bone(i ? B.earR : B.earL, s * (.10 * fw + fl * .8 + Math.max(0, -fw) * .45), s * (-.45 * Math.max(0, -fw) + fl), -.16 * fw + .40 * Math.max(0, -fw) + sin(t * .8 + i * 2) * .03); }
    { const drop = lid * 1.42; this.g.eyes.forEach(E => { this.local[E.s > 0 ? B.lidL : B.lidR].setFromAxisAngle(E.fwd, (V().crossVectors(E.fwd, E.up).dot(E.out) > 0 ? -1 : 1) * -drop); }); }
    this.bone(B.jaw, 0, 0, -(this.lip || 0) * .10); const tl = p.tail, lift = this.b.carry * .12 * (1 + go) + this.joy * .05; this.bone(B.tail, 0, tl * .55, -lift + sin(ph * 6.283) * .03 * go); this.bone(B.tail2, tl * .5 + sin(t * 1.1) * .03, tl * .4, sin(t * .9 + 1) * .03 - .10 * go); this.bone(B.tail3, tl * .7, 0, -.08 * go);
    // put it all together
    this.root.compose(v0.copy(this.pos), q0.setFromEuler(e0.set(0, this.yaw, this.pitch || 0, 'YXZ')), V(this.size, this.size, this.size));
    for (let i = 0; i < NB; i++) { const c = this.pivot[i], M = this.world[i]; m0.makeRotationFromQuaternion(this.local[i]); const x = V().copy(c).applyMatrix4(m0); m0.setPosition(c.x - x.x + this.shift[i].x, c.y - x.y + this.shift[i].y, c.z - x.z + this.shift[i].z); M.multiplyMatrices(this.up[i] < 0 ? this.root : this.world[this.up[i]], m0); }
    // hair hangs back when the horse moves, and swings on when it stops
    if (dt > 0) [[B.head, this.g.S.H0], [B.tail2, this.g.S.tailAt]].forEach(([b, a], i) => { const q = V(a[0], a[1] - (i ? .5 : 0), 0).applyMatrix4(this.world[b]), vel = q.clone().sub(this.was[i]).divideScalar(dt).clampLength(0, 6); this.was[i].copy(q); const s = this.sway[i], sv = this.swayV[i]; const goal = vel.multiplyScalar(-.075); for (let k = 0, n = Math.ceil(dt / .012); k < n; k++) { const h = dt / n; sv.addScaledVector(goal.clone().sub(s), 70 * h).multiplyScalar(Math.exp(-h * 5.5)); s.addScaledVector(sv, h); } s.clampLength(0, .32); this.u.uSway.value[i].copy(s); });
    this.fresh = false;
  }
  // walk on: v is in the horse's own metres a second, below zero for a step back. Tells which hooves have just come down.
  walk(dt, v) { this.speed += (v - this.speed) * (1 - Math.exp(-dt * (Math.abs(v) < Math.abs(this.speed) || v * this.speed < 0 ? 2.8 : 1.6))); if (!v && Math.abs(this.speed) < .004) this.speed = 0; const cycle = .45 * clamp(Math.abs(this.speed) / 1.05, .35, 1.2) * 1.7 / .62, was = this.stride, back = this.speed < 0 ? -.62 : 0; this.stride += this.speed * dt / cycle; const down = []; if (Math.abs(this.speed) > .15) [.25, .75, 0, .5].forEach((b, i) => { if (Math.floor(this.stride + b + back) !== Math.floor(was + b + back)) down.push(i); }); return down; }
  hoofs(out, ground) { this.legs.forEach((P, i) => { const f = P.foot, lift = Math.max(0, P.at.y - f.y), q = V(P.at.x + .05, 0, P.at.z).applyMatrix4(this.root); out[i].set(q.x, ground ? ground(q.x, q.z) : q.y, q.z, smooth(.12, .0, lift) * this.u.uShow.value); }); }
  spot(b, x, y, z = 0) { return V(x, y, z).applyMatrix4(this.world[b]); }

  // ---------------------------------------------------------------- finding it with a hand
  settle() { // where every cell is just now
    if (this.fresh) return; this.fresh = true; const { rest, cbw, now, cells } = this, E = this.world.map(m => m.elements);
    for (let i = 0, o = 0; i < cells; i++, o += 3) { const x = rest[o], y = rest[o + 1], z = rest[o + 2], a = E[cbw[o]], b = E[cbw[o + 1]], w = cbw[o + 2], u = 1 - w; now[o] = (a[0] * x + a[4] * y + a[8] * z + a[12]) * u + (b[0] * x + b[4] * y + b[8] * z + b[12]) * w; now[o + 1] = (a[1] * x + a[5] * y + a[9] * z + a[13]) * u + (b[1] * x + b[5] * y + b[9] * z + b[13]) * w; now[o + 2] = (a[2] * x + a[6] * y + a[10] * z + a[14]) * u + (b[2] * x + b[6] * y + b[10] * z + b[14]) * w; }
  }
  normal(i, out = V()) { const o = i * 3; return out.set(this.cn[o], this.cn[o + 1], this.cn[o + 2]).transformDirection(this.world[this.cbw[o]]); }
  // the nearest thing under a point on the sheet. pick: which cells count; within: css pixels
  find(cam, x, y, W, H, { from = 0, to = this.cells, within = 26 } = {}) {
    this.settle(); const { now } = this, e = m0.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, px = x / W * 2 - 1, py = 1 - y / H * 2, sx = W / 2, sy = H / 2, c = cam.position, m = V(); let best = -1, bz = 1e9; const lim = within * within;
    for (let i = from, o = from * 3; i < to; i++, o += 3) { const X = now[o], Y = now[o + 1], Q = now[o + 2], w = e[3] * X + e[7] * Y + e[11] * Q + e[15], dx = ((e[0] * X + e[4] * Y + e[8] * Q + e[12]) / w - px) * sx, dy = ((e[1] * X + e[5] * Y + e[9] * Q + e[13]) / w - py) * sy, d = dx * dx + dy * dy; if (d > lim) continue; const z = w + d / lim * .35; if (z >= bz) continue; if (i < this.n) { this.normal(i, m); if (m.x * (c.x - X) + m.y * (c.y - Y) + m.z * (c.z - Q) < 0) continue; } bz = z; best = i; }
    return best < 0 ? null : { i: best, p: V(now[best * 3], now[best * 3 + 1], now[best * 3 + 2]), n: this.normal(best), hair: best >= this.n };
  }
  // do(k, cell state) changes the four memories of a cell; k is how firmly it is touched there
  rub(p, r, f) {
    this.settle(); const { now, st, cells } = this, R = r * r; let n = 0;
    for (let i = 0, o = 0; i < cells; i++, o += 3) { const x = now[o] - p.x, y = now[o + 1] - p.y, z = now[o + 2] - p.z, d = x * x + y * y + z * z; if (d > R) continue; const k = 1 - d / R; f(st, i * 4, k * (2 - k), i >= this.n, i); n++; } this.dirty = true; return n;
  }
  every(f) { for (let i = 0; i < this.cells; i++) f(this.st, i * 4, 1, i >= this.n, i); this.dirty = true; }
  soak() { if (!this.dirty) return; this.dirty = false; const { st, state } = this; for (let i = 0; i < st.length; i++) state[i] = st[i] <= 0 ? 0 : st[i] >= 1 ? 255 : st[i] * 255; this.tex.needsUpdate = true; }
  // how the whole horse stands, 0 to 1
  tally() {
    const { st, n, cells, area, g } = this, o = { soap: 0, mud: 0, wet: 0, sleek: 0, hair: 0, hairSoap: 0, hairWet: 0 }; let A = 0, h = 0; for (let i = 0; i < n; i++) { const a = area[i]; if (!a) continue; A += a; const q = i * 4; o.soap += a * st[q]; o.mud += a * st[q + 1]; o.wet += a * st[q + 2]; o.sleek += a * st[q + 3]; }
    for (let i = n; i < cells; i++) { if (g.hair[(i - n) >> 2].part === 3) continue; h++; o.hair += st[i * 4 + 3]; o.hairSoap += st[i * 4]; o.hairWet += st[i * 4 + 2]; } for (const k of ['soap', 'mud', 'wet', 'sleek']) o[k] /= A; for (const k of ['hair', 'hairSoap', 'hairWet']) o[k] /= h; return o;
  }
  // out in the field all day: mud on the legs and belly, a few splashes, a coat every which way
  muddy(seed = 1) {
    const r = rng(seed * 31 + this.b.seed), top = this.g.S.Y(.95), sp = Array.from({ length: 11 }, () => { const i = Math.floor(r() * this.g.skinN) * 3; return [this.rest[i], this.rest[i + 1], this.rest[i + 2], .09 + .15 * r(), r() * 6]; });
    this.every((s, q, k, hair, i) => { const o = i * 3, x = this.rest[o], y = this.rest[o + 1], z = this.rest[o + 2]; let d = smooth(top * 1.02, top * .35, y) * .72 + smooth(top * 1.35, top * .9, y) * .14 + .07; for (const [a, b, c, R, w] of sp) { const ang = Math.atan2(y - b, x - a + (z - c) * .7), q = Math.hypot(x - a, (y - b) * .8, z - c) / (1 + .34 * Math.sin(ang * 3 + w) + .22 * Math.sin(ang * 7 + w * 3)); d = Math.max(d, smooth(R * 1.25, R * .10, q) * .80); } d *= .82 + .36 * r(); s[q] = 0; s[q + 1] = this.g.kind[i] === 2 ? 0 : clamp(d * (hair ? .55 : 1)); s[q + 2] = 0; s[q + 3] = hair ? .30 + .12 * Math.sin(i * 1.7) : 0; }); this.soak();
  }
  groomed() { this.every((s, q) => { s[q] = s[q + 1] = s[q + 2] = 0; s[q + 3] = 1; }); this.soak(); }
}
export { ease };
