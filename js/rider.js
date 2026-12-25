// The girl who goes along on a ride: two braids, a hat that suits the saddle, and clothes in the colours of the blanket.
// She sits where the saddle is, holds the reins, sways with the walk, looks about, and waves when you tap her.
import * as THREE from 'three';
import { V, clamp, lerp, smooth, hex } from './util.js';
import { B, NB } from './horse.js';
import { girlMat, girlShadowMat } from './coat.js';
import { Make, PAD_COLOURS } from './tack.js';

const TAU = Math.PI * 2, SKIN = 0, CHEEK = 1, HAIR = 2, DARK = 3, WHITE = 4, COAT = 5, TRIM = 6, LEGS = 7, BOOT = 8, HAT = 9, BAND = 10, LIPS = 11;
const SEAT = 0, CHEST = 1, HEAD = 2, BRAID = [3, 4], ARM = [[5, 6], [7, 8]]; // her own few bones
const LOOK = { // hat, band, legs, boots, and a coat for when there is no blanket to match
  western: [0xe6c382, 0xb8321f, 0x6484a8, 0x8f5a32, [0xc8402f, 0xf0c25a]], english: [0x36425f, 0xf3e4c4, 0xf2e7d0, 0x43363a, [0x8c3a48, 0xfbf3e2]], royal: [0xeabf55, 0xd8506a, 0xf6ead8, 0x9a6386, [0x8d6cc0, 0xf3dcae]], none: [0x4f7f9c, 0xf3e4c4, 0xf2e7d0, 0x6b4a34, [0xe08a4a, 0xfbf3e2]],
};
// where her feet rest: the stirrups of each saddle (see tack.js)
const FEET = { western: [-.010, .60, .074, .070, .115], english: [.020, .54, .056, .055, .103], royal: [-.005, .58, .060, .055, .103], none: [.0, .56, .060, 0, .15] };

function girlMesh(M, kind, padded) {
  const m = new Make(), y0 = M.on(-.10, 0, 0).y + ({ western: .084, english: .074, royal: .084 }[kind] ?? (padded ? .055 : .030)), P = (x, y, z = 0) => V(x, y0 + y, z), on = b => () => [b, b, 0], J = {};
  const egg = (c, r, mat, b, nu = 14, nv = 10) => m.sheet(nu, nv, (u, v) => { const a = u * TAU, e = v * Math.PI; return V(c.x + Math.sin(e) * Math.cos(a) * r[0], c.y + Math.cos(e) * r[1], c.z + Math.sin(e) * Math.sin(a) * r[2]); }, mat, { loop: 1, ref: q => q.clone().sub(c), bone: on(b) });
  const line = (pts, n = 24) => new THREE.CatmullRomCurve3(pts, false, 'centripetal').getSpacedPoints(n);
  const cone = (rings, mat, b, seg = 26) => { const n = rings.length - 1, at = (u, v) => { const [y, rx, rz, x = 0] = rings[Math.round(v * n)], a = u * TAU; return P(x + Math.cos(a) * rx, y, Math.sin(a) * rz); }; return m.sheet(seg, n, at, mat, { loop: 1, ref: q => V(q.x - rings[0][3], 0, q.z), bone: typeof b === 'function' ? b : on(b) }); };
  // legs over the horse's sides, and boots in the stirrups
  egg(P(-.090, .038), [.098, .064, .120], LEGS, SEAT);
  const [fx, fs, off, drop, deep] = FEET[kind]; for (const s of [1, -1]) {
    const c = M.on(fx, fs * s, off), sole = c.y - drop - deep, z = c.z + .022 * s, hip = P(-.075, .042, .072 * s), knee = M.on(.105, .255 * s, .100), ankle = V(c.x - .035, sole + .090, z), L = line([hip, hip.clone().lerp(knee, .5).add(V(0, .018, .022 * s)), knee, knee.clone().lerp(ankle, .5).add(V(-.012, 0, .014 * s)), ankle], 40);
    m.cord(L.slice(0, 29), t => lerp(.068, .047, smooth(0, .8, t)), LEGS, { seg: 12, bone: on(SEAT) }); m.cord(L.slice(26), t => lerp(.052, .036, smooth(0, .75, t)), BOOT, { seg: 12, bone: on(SEAT) }); m.cord(L.slice(26, 29), .0545, BOOT, { seg: 12, bone: on(SEAT) });
    egg(V(ankle.x + .048, sole + .032, z), [.086, .032, .036], BOOT, SEAT); egg(V(ankle.x - .010, sole + .034, z), [.038, .042, .035], BOOT, SEAT); egg(V(ankle.x - .022, sole + .006, z), [.024, .014, .028], DARK, SEAT, 10, 6);
  }
  // coat, collar and buttons
  const sway = q => [SEAT, CHEST, smooth(.03, .20, q.y - y0)]; cone([[.012, .100, .128, -.088], [.040, .104, .130, -.088], [.095, .085, .108, -.082], [.150, .069, .089, -.076], [.225, .074, .100, -.068], [.300, .080, .113, -.064], [.355, .073, .118, -.064], [.395, .056, .094, -.066], [.425, .038, .054, -.064]], COAT, sway);
  m.cord(line(Array.from({ length: 19 }, (_, i) => { const a = i / 18 * TAU; return P(-.062 + Math.cos(a) * .043, .428 - .008 * Math.cos(a), Math.sin(a) * .052); }), 30), .0135, TRIM, { seg: 8, bone: on(CHEST) }); for (const y of [.13, .20, .27, .34]) egg(P(y < .16 ? -.006 : y < .24 ? .004 : y < .3 ? .013 : .009, y), [.007, .010, .010], TRIM, CHEST, 8, 6);
  if (kind === 'western') for (const s of [1, -1]) egg(P(-.012, .405, .020 * s), [.016, .030, .020], BAND, CHEST, 10, 7); // the ends of a kerchief
  // arms, to the reins
  const top = M.on(.135, 0, .100); J.sh = []; J.el = []; J.hd = []; for (const [i, s] of [[0, 1], [1, -1]]) {
    const [a, f] = ARM[i], sh = P(-.066, .368, .110 * s), hd = V(.138, top.y + .030, .040 * s), el = sh.clone().lerp(hd, .46).add(V(-.045, -.060, .052 * s)); J.sh.push(sh); J.el.push(el); J.hd.push(hd); egg(sh, [.044, .046, .044], COAT, a);
    const L = line([sh, sh.clone().lerp(el, .5).add(V(-.006, 0, .006 * s)), el, el.clone().lerp(hd, .5).add(V(0, .006, .004 * s)), hd], 32), e = L.reduce((b, p, k) => p.distanceTo(el) < L[b].distanceTo(el) ? k : b, 0) / 32, bone = (t, k) => [a, f, smooth(e - .10, e + .10, t * k)];
    m.cord(L.slice(0, 29), t => lerp(.041, .029, t), COAT, { seg: 10, bone: t => bone(t, 28 / 32) }); m.cord(L.slice(26, 29), .032, TRIM, { seg: 10, bone: on(f) }); m.cord(L.slice(28), .020, SKIN, { seg: 8, bone: on(f) }); egg(hd, [.030, .025, .024], SKIN, f, 12, 8); egg(hd.clone().add(V(.010, .020, -.012 * s)), [.014, .010, .009], SKIN, f, 8, 6);
  }
  // head. face(a, e, k): a point on it, a round from the front and e up from the middle, k times as far out
  const H = P(-.043, .602), face = (a, e, k = 1) => { const c = Math.cos(e), low = smooth(0, -1.25, e); return V(H.x + c * Math.cos(a) * .108 * k * (1 - .10 * low) + .012 * low, H.y + Math.sin(e) * .124 * k, H.z + c * Math.sin(a) * .102 * k * (1 - .26 * low)); }, out = q => q.clone().sub(H), hb = { ref: out, bone: on(HEAD) };
  m.cord([P(-.064, .39), P(-.060, .44), P(-.054, .50), P(-.050, .54)], .033, SKIN, { seg: 12, bone: t => [CHEST, HEAD, smooth(.3, .9, t)] }); m.sheet(30, 22, (u, v) => face(u * TAU, Math.PI / 2 - v * Math.PI), SKIN, { ...hb, loop: 1 });
  for (const s of [1, -1]) {
    egg(face(.42 * s, -.06, .985), [.009, .0225, .0160], DARK, HEAD, 12, 9); egg(face(.36 * s, .02, 1.055), [.0045, .0065, .0055], WHITE, HEAD, 8, 6); egg(face(.64 * s, -.40, .945), [.012, .017, .024], CHEEK, HEAD, 12, 8); egg(face(1.62 * s, -.10, 1), [.020, .024, .010], SKIN, HEAD, 10, 7);
    m.cord([.22, .36, .50, .64].map((a, i) => face(a * s, [.235, .285, .285, .225][i], 1.012)), t => .0042 * Math.sin(Math.PI * (t * .8 + .1)) + .0008, HAIR, { seg: 6, bone: on(HEAD) });
  }
  egg(face(0, -.20, 1.00), [.013, .0125, .012], SKIN, HEAD, 10, 7); m.cord(Array.from({ length: 11 }, (_, i) => { const k = i / 5 - 1; return face(k * .34, -.625 + .13 * k * k, 1.012); }), t => .0052 * Math.pow(Math.sin(Math.PI * clamp(t, .04, .96)), .6), LIPS, { seg: 6, bone: on(HEAD) });
  // hair, parted into two braids
  const line0 = a => { a = Math.abs(a); return a < .75 ? .60 - .22 * (a / .75) ** 2 : lerp(.38, -.58, smooth(.75, 1.55, a)) - .30 * smooth(1.6, 3.1, a); }; m.sheet(40, 14, (u, v) => { const a = (u * 2 - 1) * Math.PI, e = lerp(Math.PI / 2, line0(a), Math.min(1, v * 1.08)); return face(a, e, v > .93 ? 1.0 : 1.075 + .012 * Math.sin(a * 9 + e * 3)); }, HAIR, hb);
  for (const s of [1, -1]) {
    const L = line([face(1.75 * s, -.42, 1.02), P(-.070, .500, .118 * s), P(-.040, .415, .134 * s), P(-.006, .320, .126 * s), P(.006, .235, .112 * s), P(.004, .205, .108 * s)], 44), b = t => [HEAD, BRAID[s > 0 ? 0 : 1], smooth(.10, .55, t)];
    m.cord(L.slice(0, 39), t => .0265 * (1 - .22 * t) * (.80 + .30 * Math.abs(Math.sin(t * 15.7))), HAIR, { seg: 10, bone: b }); m.cord(L.slice(37), t => .021 * Math.sin(Math.PI * Math.min(1, .25 + t * .75)) + .001, HAIR, { seg: 8, bone: on(BRAID[s > 0 ? 0 : 1]) }); const q = L[38]; for (const [x, y] of [[.022, .010], [-.022, .010], [0, 0]]) egg(V(q.x + x, q.y + y * .6, q.z + .012 * s), x ? [.019, .014, .010] : [.010, .010, .013], BAND, BRAID[s > 0 ? 0 : 1], 10, 7);
  }
  // hats
  if (kind === 'western') {
    const y = H.y - y0 + .062; cone([[y, .121, .114, H.x], [y + .040, .117, .108, H.x], [y + .080, .106, .092, H.x], [y + .104, .084, .066, H.x], [y + .106, .055, .030, H.x], [y + .092, .030, .010, H.x], [y + .090, .001, .001, H.x]], HAT, HEAD, 30); cone([[y + .004, .124, .117, H.x], [y + .014, .1255, .1185, H.x], [y + .026, .1225, .115, H.x]], BAND, HEAD, 30);
    m.sheet(44, 7, (u, v) => { const a = u * TAU, k = v < .86 ? v / .86 : 1 - (v - .86) / .14 * .04, c = Math.cos(a), s = Math.sin(a); return V(H.x + c * lerp(.117, .222, k), H.y + .064 + k * k * (.058 * Math.abs(s) ** 3 - .022 * Math.abs(c) ** 3) - (v > .86 ? .008 : 0), s * lerp(.110, .192, k)); }, HAT, { loop: 1, ref: () => V(0, 1, 0), bone: on(HEAD) });
  } else if (kind === 'royal') {
    m.sheet(60, 3, (u, v) => { const a = (u * 2 - 1) * 1.75, h = .016 + .052 * Math.pow(Math.abs(Math.cos(a * 4.5)), 2.2) * smooth(1.75, .1, Math.abs(a)), p = face(a, .60 - .10 * Math.abs(a), 1.115); p.y += h * v; p.x += h * v * .22 * Math.cos(a); p.z += h * v * .22 * Math.sin(a); return p; }, HAT, { ref: q => V(q.x - H.x, 0, q.z), bone: on(HEAD) });
    for (const a of [-.70, 0, .70]) egg(face(a, .60 - .10 * Math.abs(a), 1.15).add(V(0, .016, 0)), [.009, .011, .009], BAND, HEAD, 10, 7); for (const a of [-1.40, -.70, 0, .70, 1.40]) { const h = .018 + .052 * smooth(1.75, .1, Math.abs(a)), p = face(a, .60 - .10 * Math.abs(a), 1.115); egg(V(p.x + h * .22 * Math.cos(a), p.y + h + .004, p.z + h * .22 * Math.sin(a)), [.008, .008, .008], HAT, HEAD, 8, 6); }
  } else {
    const rim = a => lerp(.36, .02, smooth(.6, 2.4, Math.abs(a))); m.sheet(40, 12, (u, v) => { const a = (u * 2 - 1) * Math.PI; return face(a, lerp(Math.PI / 2, rim(a), Math.min(1, v * 1.09)), v > .92 ? 1.07 : 1.185); }, HAT, hb); m.cord(Array.from({ length: 41 }, (_, i) => { const a = (i / 20 - 1) * Math.PI; return face(a, rim(a) + .07, 1.19); }), .0075, BAND, { seg: 6, bone: on(HEAD) }); egg(face(0, Math.PI / 2, 1.19), [.012, .008, .012], BAND, HEAD, 10, 6);
    m.sheet(20, 6, (u, v) => { const a = (u * 2 - 1) * 1.05, p = face(a, rim(a) + .02, 1.15), k = v * .072 * Math.pow(Math.max(0, Math.cos(a * 1.46)), .6); return V(p.x + Math.cos(a * .6) * k, p.y - k * .22 + .004 * Math.cos(a * 2), p.z + Math.sin(a * .6) * k); }, HAT, { ref: () => V(0, 1, 0), bone: on(HEAD) });
    m.cord(line([face(1.32, .10, 1.12), face(1.20, -.45, 1.05), face(.75, -1.0, 1.04), face(0, -1.18, 1.05), face(-.75, -1.0, 1.04), face(-1.20, -.45, 1.05), face(-1.32, .10, 1.12)], 30), .0048, DARK, { seg: 6, bone: on(HEAD) });
  }
  J.waist = P(-.080, .080); J.neck = P(-.056, .475); J.braid = [face(1.75, -.42, 1.02), face(-1.75, -.42, 1.02)]; return { geo: m.done(), J };
}

const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qc = new THREE.Quaternion(), e0 = new THREE.Euler(), m0 = new THREE.Matrix4(), a0 = V(), a1 = V(), a2 = V();
export class Rider {
  constructor(horse) {
    this.h = horse; this.world = Array.from({ length: NB }, () => new THREE.Matrix4()); this.cache = new Map(); this.waving = 0; this.wave = 0; this.turn = 0; this.lag = [V(), V()]; this.was = V();
    const u = this.u = { uB: { value: this.world }, uBreath: horse.u.uBreath, uCol: { value: Array.from({ length: 12 }, () => new THREE.Vector3()) }, uDrop: { value: 0 }, uShow: { value: 0 } }; this.a = new THREE.Mesh(new THREE.BufferGeometry(), girlMat(u)); this.b = new THREE.Mesh(this.a.geometry, girlShadowMat(u)); for (const o of [this.a, this.b]) { o.frustumCulled = false; o.visible = false; } horse.scene.add(this.a); horse.shadow.add(this.b);
  }
  // up she goes: pad and saddle are what the horse wears, as [id, colour] or null
  up(pad, saddle) {
    const kind = saddle?.[0] || 'none', key = kind + (pad ? 1 : 0); let g = this.cache.get(key); if (!g) this.cache.set(key, g = girlMesh(this.h.tack.M, kind, !!pad)); this.J = g.J; this.a.geometry = this.b.geometry = g.geo; this.a.visible = this.b.visible = true;
    const [hat, band, legs, boot, coat] = LOOK[kind], own = pad ? PAD_COLOURS[pad[1]].c.slice(0, 3) : null, C = [0xf4c7a4, 0xf0a08a, 0x8a4e2a, 0x33241f, 0xfffaf0, coat[0], coat[1], legs, boot, hat, band, 0xb9493f].map(hex); if (own) { C[COAT] = own[0]; C[TRIM] = own[2]; if (kind !== 'royal') C[BAND] = own[1]; } C.forEach((c, i) => this.u.uCol.value[i].set(...c)); this.waving = 0; this.wave = 0;
  }
  down() { this.a.visible = this.b.visible = false; }
  hello() { this.waving = 2.3; }
  get head() { return a1.copy(this.J.neck).add(a2.set(.02, .13, 0)).applyMatrix4(this.world[HEAD]).clone(); }
  // about: turn about a point, in the space of a parent
  about(i, parent, p, q, to = p) { m0.makeRotationFromQuaternion(q); a0.copy(p).applyMatrix4(m0); m0.setPosition(to.x - a0.x, to.y - a0.y, to.z - a0.z); this.world[i].multiplyMatrices(this.world[parent], m0); }
  // cam: where you are. show: how much of her is there
  step(dt, t, cam, show) {
    if (!this.a.visible) return; const { h, J, world: W } = this, sin = Math.sin, v = Math.abs(h.speed), go = smooth(.05, .6, v), ph = h.stride * 12.566; this.u.uShow.value = show * clamp((h.u.uShow.value - .16) / .84); W[SEAT].copy(h.world[B.body]);
    // she sits up straight whatever the ground does, gives with every step, and bends a little into a turn
    const cy = this.turn * lerp(.28, .62, this.wave); q0.setFromEuler(e0.set(-(h.turning || 0) * .22 + sin(ph * .5) * .030 * go, cy, -(h.pitch || 0) * .75 + (sin(ph + 2.4) * .028 - .035) * go + sin(t * 1.1) * .008, 'YXZ')); this.about(CHEST, SEAT, J.waist, q0); qc.copy(q0).invert(); this.waving = Math.max(0, this.waving - dt); this.wave += ((this.waving > 0 ? 1 : 0) - this.wave) * (1 - Math.exp(-dt * 6));
    // she watches the way ahead; standing still, or waving, she looks at you
    const dx = cam.position.x - h.pos.x, dz = cam.position.z - h.pos.z, to = Math.atan2(-(Math.sin(h.yaw) * dx + Math.cos(h.yaw) * dz), Math.cos(h.yaw) * dx - Math.sin(h.yaw) * dz), look = Math.max(this.wave, (1 - go) * smooth(-.35, .25, sin(t * .37 + 1))), goal = lerp(clamp((h.turning || 0) * .9, -.5, .5) + .16 * sin(t * .43) * go, clamp(to, -1.25, 1.25), look); this.turn += (goal - this.turn) * (1 - Math.exp(-dt * 3));
    q0.setFromEuler(e0.set(0, this.turn - cy, -.02 + sin(ph + .6) * .020 * go + (h.pitch || 0) * .1, 'YXZ')); this.about(HEAD, CHEST, J.neck, q0);
    // braids swing after her
    a1.copy(J.neck).applyMatrix4(W[HEAD]); if (dt > 0) { a2.subVectors(a1, this.was).divideScalar(dt).clampLength(0, 3); const f = a2.x * Math.cos(h.yaw) - a2.z * Math.sin(h.yaw), [s, sv] = this.lag, w = (1 - Math.exp(-dt * 9)); sv.x += (((-f * .10 - s.x) * 60) - sv.x * 7) * Math.min(dt, .03); s.x = clamp(s.x + sv.x * dt, -.5, .5); s.y += ((a2.y * .10) - s.y) * w; } this.was.copy(a1);
    for (const i of [0, 1]) { q0.setFromEuler(e0.set(-this.turn * .25 + sin(ph * .5 + i) * .10 * go, 0, this.lag[0].x + sin(ph + i * .6) * .10 * go + sin(t * 1.3 + i) * .02)); this.about(BRAID[i], HEAD, J.braid[i], q0); }
    // arms hold the reins; one of them comes up to wave, the one that shows, held out across the picture
    const c = to - cy, ux = Math.abs(sin(c)), uz = Math.cos(c) * (sin(c) < 0 ? -1 : 1); if (this.wave < .05) this.side = uz < 0 ? 1 : 0; for (const i of [0, 1]) {
      const k = this.side === i ? smooth(0, 1, this.wave) : 0, sh = J.sh[i], el = J.el[i]; q1.identity().slerp(qc, .85); q2.identity(); if (k > 0) { q1.slerp(q0.setFromUnitVectors(a1.subVectors(el, sh).normalize(), a2.set(ux, .32, uz).normalize()), k); q2.slerp(q0.setFromUnitVectors(a1.subVectors(J.hd[i], el).normalize(), a2.set(ux * (.30 + .42 * sin(t * 11)), 1, uz * (.30 + .42 * sin(t * 11))).normalize()), k); }
      this.about(ARM[i][0], CHEST, sh, q1); this.about(ARM[i][1], CHEST, el, q2, a2.subVectors(el, sh).applyQuaternion(q1).add(sh).clone());
    }
  }
}
