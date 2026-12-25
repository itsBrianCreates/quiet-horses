// Something to eat. You hold it out, the horse looks at it and reaches for it, and then it is gone in three bites.
// Each horse likes everything, and one thing best.
import * as THREE from 'three';
import { V, clamp, lerp, smooth, hex, mixc } from './util.js';
import { T, merge, taper, fine } from './props.js';
import { B } from './horse.js';
import { DROP } from './motes.js';

const R = Math.random, near = () => R() - .5, TAU = Math.PI * 2, UP = V(0, 1, 0);
export const FOODS = [{ id: 'apple', name: 'Apple' }, { id: 'carrot', name: 'Carrot' }, { id: 'hay', name: 'Hay' }, { id: 'oats', name: 'Oats' }, { id: 'melon', name: 'Melon' }];
export const BEST = { pony: 'apple', arabian: 'melon', draft: 'oats' };
const egg = (a = 14, b = 10) => new THREE.SphereGeometry(1, a, b), wob = i => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return v - Math.floor(v); };
// front: how far the side that is eaten first is from the middle, after none, one and two bites; hold: where it is held out, before the nose and below it
const KIND = {
  apple: { front: [-.118, -.060, -.028], hold: [.40, -.10], crumb: [0xfff3cf, 0xd8402f], hard: 1 }, carrot: { front: [-.250, -.125, -.010], hold: [.50, -.10], crumb: [0xf6a54a, 0xe8792a], hard: 1 }, hay: { front: [-.250, -.150, -.060], hold: [.50, -.12], crumb: [0xe9cf7c, 0xc9b458], hard: .25 },
  oats: { front: [-.02, -.02, -.02], hold: [.16, -.62], crumb: [0xf0dca8, 0xdcbf80], hard: .12, bowl: 1 }, melon: { front: [-.190, -.100, -.020], hold: [.46, -.10], crumb: [0xf2685a, 0xf59a86], hard: .5 },
};
// k: how many bites are gone. The side towards the mouth is -x.
const MAKE = {
  apple(k) {
    const red = hex(0xcf2f2a), deep = hex(0xa01f28), gold = hex(0xf2c14e), flesh = hex(0xfff2cc), rim = hex(0xf3dc9c), bites = [[[-.128, .030, .050, .078], [-.128, .020, -.050, .078], [-.138, -.030, 0, .078]], [[-.098, .052, .052, .082], [-.098, .048, -.052, .082], [-.100, -.040, .056, .084], [-.100, -.044, -.056, .084], [-.092, 0, 0, .080]]][k - 1] || [];
    const g = new THREE.SphereGeometry(1, 56, 40), p = g.attributes.position, on = new Set(); for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), q = V(x, 0, z).multiplyScalar(.118 * (1 + .09 * y) * (1 + .010 * Math.cos(a * 5) * (1 - y))); q.y = .112 * y - (y > 0 ? .046 : -.022) * Math.exp(-((r / .30) ** 2)) + .004 * Math.cos(a * 5) * Math.max(0, -y);
      const d = q.clone().normalize(); let far = q.length(); for (const [bx, by, bz, br] of bites) { const b = d.x * bx + d.y * by + d.z * bz, e = b * b - (bx * bx + by * by + bz * bz - br * br); if (e > 0 && b > 0 && b - Math.sqrt(e) < far) { far = b - Math.sqrt(e); on.add(i); } } q.copy(d).multiplyScalar(far); p.setXYZ(i, q.x, q.y, q.z);
    } g.computeVertexNormals(); const bitten = (x, y, z) => bites.some(([a, b, c, r]) => Math.abs(Math.hypot(x - a, y - b, z - c) - r) < .0022);
    return [{ g, col: (x, y, z) => { if (bitten(x, y, z)) return mixc(flesh, rim, smooth(.05, .11, Math.hypot(x, y, z)) * .6); const a = Math.atan2(z, x), s = .5 + .5 * Math.sin(a * 21 + Math.sin(y * 50) * 1.3), c = mixc(red, deep, smooth(.02, -.10, y) * .55 + .03 * s); return mixc(c, gold, smooth(.35, 1, .5 + .5 * Math.cos(a - 1.1)) * (.50 + .05 * s) * smooth(-.09, .07, y) + smooth(.050, .020, Math.hypot(x, z)) * smooth(0, .05, y) * .75); } },
      { g: taper([[0, .060, 0], [.004, .100, .002], [.020, .142, .004]], t => .0062 + .003 * t * t, { rings: 14, seg: 8 }), col: hex(0x6d4526) }, { g: taper([[.010, .112, .003], [.050, .138, .018], [.098, .130, .030]], t => .026 * Math.sin(Math.PI * Math.pow(t, .75)) + .001, { rings: 20, seg: 10, flat: .16, up: V(.2, 0, 1) }), col: (x, y) => mixc(hex(0x5f9a3c), hex(0x9cc658), smooth(.11, .15, y)) }];
  },
  carrot(k) {
    const x0 = -.250 + .125 * k, o = hex(0xee7d28), d = hex(0xcf5f1c), cut = hex(0xffb765), rad = x => .014 + .046 * Math.pow(clamp((x + .25) / .40), .62) * smooth(.170, .140, x) ** .3, P = [{ g: taper([[x0, .004 * (k > 0), 0], [lerp(x0, .16, .5), -.006, .003], [.16, 0, 0]], t => { const x = lerp(x0, .16, t); return Math.max(.004, rad(x)) * (1 - .055 * Math.max(0, Math.sin(x * 96 + Math.sin(x * 31) * 2)) ** 6); }, { rings: 60, seg: 20 }), col: (x, y, z) => k && x < x0 + .0035 ? mixc(cut, hex(0xffd99a), smooth(.03, .0, Math.hypot(y, z))) : mixc(o, d, Math.max(0, Math.sin(x * 96 + Math.sin(x * 31) * 2)) ** 6 * .8 + smooth(.13, .165, x) * .5) }];
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, L = .15 + .09 * wob(i), w = .055 + .05 * wob(i + 20), y = Math.cos(a) * w, z = Math.sin(a) * w, g = mixc(hex(0x4f8f3a), hex(0x93c04c), wob(i + 7)); P.push({ g: taper([[.148, y * .15, z * .15], [.148 + L * .5, y * .55 + .012, z * .55], [.148 + L, y + .010, z]], t => .0065 - .0035 * t, { rings: 14, seg: 7 }), col: g }); for (let j = 0; j < 5; j++) { const t = .35 + j * .15, s = .020 * (1.3 - t * .5); P.push({ g: egg(8, 6), m: T(.148 + L * t, y * t + .012, z * t, s * 1.3, s * .55, s, i + j, j * 1.7, i * 2), col: mixc(g, hex(0xb8d870), wob(i * 5 + j) * .5) }); } } return P;
  },
  hay(k) {
    const P = [], gold = hex(0xe2c25f), pale = hex(0xf6e6a4), green = hex(0xa9b254), tie = hex(0xb8321f), x0 = -.25 + .10 * k; for (let i = 0; i < 74; i++) {
      const a = wob(i) * TAU, r = Math.sqrt(wob(i + 100)) * .058, y = Math.cos(a) * r, z = Math.sin(a) * r, f = 1.45 + .75 * wob(i + 200), a0 = x0 + .05 * wob(i + 300) * (k ? 1 : 1.6), a1 = .22 + .07 * wob(i + 400), c = mixc(mixc(gold, pale, wob(i + 500)), green, wob(i + 600) > .72 ? .7 : 0), end = q => clamp(Math.abs(q - .02) / .24) * (f - 1) + 1; if (k === 2 && i % 4 === 0) continue;
      P.push({ g: taper([[a0, y * end(a0) + .018 * (wob(i + 9) - .5), z * end(a0)], [.02, y, z], [a1, y * end(a1) + .03 * (wob(i + 19) - .6), z * end(a1)]], t => .0056 + .002 * Math.sin(t * 9 + i), { rings: 9, seg: 5 }), col: c }); if (i % 6 === 0) P.push({ g: egg(8, 6), m: T(a1, y * end(a1), z * end(a1), .020, .008, .008, 0, 0, wob(i) - .5), col: pale });
    } P.push({ g: new THREE.TorusGeometry(.0625, .0085, 8, 30), m: T(.02, 0, 0, 1, 1, 1, 0, Math.PI / 2), col: tie }, { g: taper([[.02, .066, 0], [.045, .098, .018], [.075, .092, .030]], .006, { rings: 10, seg: 6 }), col: tie }, { g: taper([[.02, .066, 0], [.000, .100, -.012], [-.030, .098, -.004]], .006, { rings: 10, seg: 6 }), col: tie }); return P;
  },
  oats(k) {
    const tin = hex(0x4f8791), pale = hex(0xa8cfcf), rim = hex(0x35626d), oat = hex(0xecd49a), dark = hex(0xbf9a58), h = [-.052, -.105, -.160][k], lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 40), r = y => lerp(.142, .182, (y + .27) / .25), P = [
      { g: lathe([[0, -.27], [.142, -.27], [.162, -.145], [.182, -.02], [.176, -.018], [.156, -.145], [.136, -.262], [0, -.262]]), col: (x, y, z) => Math.hypot(x, z) < r(y) - .003 ? mixc(rim, tin, smooth(-.27, -.02, y) * .6) : tin }, { g: new THREE.TorusGeometry(.181, .0095, 8, 40), m: T(0, -.020, 0, 1, 1, 1, Math.PI / 2), col: pale }, { g: new THREE.TorusGeometry(.146, .008, 8, 40), m: T(0, -.262, 0, 1, 1, 1, Math.PI / 2), col: rim }, { g: lathe([[r(-.16) + .001, -.16], [r(-.125) + .0035, -.145], [r(-.10) + .001, -.10]]), col: hex(0xf3e4c4) },
      { g: taper([[-.186, -.036, 0], [-.176, -.090, .080], [-.110, -.150, .172], [0, -.172, .204], [.110, -.150, .172], [.176, -.090, .080], [.186, -.036, 0]], .0068, { rings: 50, seg: 8, up: UP }), col: rim }, { g: lathe([[0, h + .030], [.05, h + .026], [.10, h + .014], [r(h) - .006, h]]), col: (x, y, z) => mixc(oat, dark, .5 * (.5 + .5 * Math.sin(x * 190) * Math.sin(z * 170))) }];
    for (let i = 0; i < 90; i++) { const a = i * 2.4, q = Math.sqrt((i + .5) / 90) * (r(h) - .022); P.push({ g: egg(7, 5), m: T(Math.cos(a) * q, h + .032 - .030 * (q / .17) ** 1.4, Math.sin(a) * q, .0155, .0055, .0085, wob(i) - .5, wob(i + 40) * 6, wob(i + 80) - .5), col: mixc(mixc(oat, hex(0xfff2cc), wob(i + 11)), dark, wob(i + 31) * .5) }); } return P;
  },
  melon(k) {
    const flesh = hex(0xef4f4a), soft = hex(0xf97f6a), white = hex(0xf6f3cf), skin = hex(0x3f8a45), dark = hex(0x245f35), R1 = .33, th = .030, half = .60, r0 = a => k ? .092 * k + .016 * Math.abs(Math.cos(a * (k > 1 ? 7 : 6) + k)) : .004, at = (u, w) => { const a = (w * 2 - 1) * half, r = lerp(r0(a), R1, u); return [r * Math.cos(a) - .19, r * Math.sin(a)]; }, tone = (x, y) => { const r = Math.hypot(x + .19, y), a = Math.atan2(y, x + .19); return r > R1 - .017 ? mixc(skin, dark, smooth(.2, .8, .5 + .5 * Math.sin(a * 26))) : r > R1 - .040 ? mixc(white, skin, smooth(R1 - .026, R1 - .016, r) * .5) : mixc(flesh, soft, smooth(R1 - .13, R1 - .045, r) * .8 + .15 * Math.sin(x * 90) * Math.sin(y * 80)); };
    const grid = (nu, nv, f) => { const g = new THREE.BufferGeometry(), p = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...f(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; ix.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
    const flip = g => { const i = g.index.array; for (let q = 0; q < i.length; q += 3) [i[q], i[q + 1]] = [i[q + 1], i[q]]; g.computeVertexNormals(); return g; }, P = [{ g: grid(34, 26, (u, w) => [...at(u, w), th]), col: tone }, { g: flip(grid(34, 26, (u, w) => [...at(u, w), -th])), col: tone }, { g: grid(34, 2, (u, w) => [...at(u, 1), th * (1 - 2 * w)]), col: tone }, { g: flip(grid(34, 2, (u, w) => [...at(u, 0), th * (1 - 2 * w)])), col: tone }, { g: flip(grid(26, 3, (u, w) => [...at(1, u), th * (1 - 2 * w)])), col: tone }, { g: grid(26, 3, (u, w) => [...at(0, u), th * (1 - 2 * w)]), col: soft }];
    for (let i = 0; i < 9; i++) { const a = (i / 8 * 2 - 1) * .47 * (i % 2 ? 1 : .82), r = i % 2 ? .245 : .185; if (r < r0(a) + .02) continue; for (const s of [1, -1]) P.push({ g: egg(9, 7), m: T(r * Math.cos(a) - .19, r * Math.sin(a), th * s, .0125, .0070, .0045, 0, 0, a), col: hex(0x33211c) }); } return P;
  },
};
export function makeFood(id, k = 0) { const m = fine(merge(MAKE[id](k)), { order: 5, bias: .10 }); m.visible = false; return m; }

const m0 = new THREE.Matrix4(), ex = V(), ey = V(), ez = V(), ray = V();
export class Feed {
  constructor(tools, motes, sound) { Object.assign(this, { tools, motes, sound, made: {}, id: 'apple', mode: 'off', t: 0, k: 0, p: V(), from: V(), f: -.1, show: 0, fresh: true, armed: true, close: 0, turn: 0, mouth: V(), spot: V(), x: V(1, 0, 0) }); }
  mesh(k = this.k) { const a = this.made[this.id] ??= []; if (!a[k]) { a[k] = makeFood(this.id, k); a[k].userData.fade.value = 0; this.tools.add(a[k]); } return a[k]; }
  hide() { for (const id in this.made) for (const m of this.made[id]) if (m) { m.visible = false; m.userData.fade.value = 0; } }
  clear() { this.hide(); this.mode = 'off'; this.show = 0; this.k = 0; }
  choose(id) { if (id === this.id && this.mode !== 'off') return; const eats = this.mode === 'eat' || this.mode === 'go'; this.hide(); this.id = id; this.k = 0; this.show = 0; this.fresh = true; if (eats || this.mode === 'wait') this.mode = 'offer'; }
  get busy() { return this.mode === 'go' || this.mode === 'eat'; }
  // hold it to the horse's mouth
  give() { if (this.mode !== 'offer' || this.show < .3) return false; this.mode = 'go'; this.t = 0; this.from.copy(this.p); return true; }
  // on: is it out of the tray? at: where the hand is on the sheet (-1 to 1), or nothing. Tells when it has been eaten.
  step(dt, t, { horse: h, cam, scale, on, at, floor }) {
    if (!on && !this.busy) { if (this.mode !== 'off') { this.show -= dt * 5; if (this.show <= 0) this.clear(); else for (const m of this.made[this.id] || []) if (m?.visible) m.userData.fade.value = this.show; } return null; }
    const K = KIND[this.id], S = h.g.S, s = clamp(scale, .95, 1.35) * lerp(1, h.size, .5), fx = Math.cos(h.yaw), fz = -Math.sin(h.yaw), nose = h.spot(B.body, ...S.hp(.60, -.030, 0)), C = ray.subVectors(cam.position, nose).normalize(); let done = null; if (this.mode === 'off') { this.mode = 'offer'; this.k = 0; this.fresh = true; } this.t += dt;
    h.spot(B.head, ...(K.bowl ? S.hp(.560, -.085, 0) : S.hp(.612, -.045, 0))).toArray(this.a ??= []); this.mouth.fromArray(this.a);
    // it is held so that you can see it from the side, wherever you stand
    ex.set(fx, 0, fz); const d = ex.dot(C); ex.addScaledVector(C, -d * .85); ex.y *= .3; if (ex.lengthSq() < .05) ex.set(1, 0, 0).applyQuaternion(cam.quaternion); ex.normalize(); this.x.lerp(ex, this.fresh ? 1 : 1 - Math.exp(-dt * 6)).normalize();
    // where the hand would have it
    const w = this.spot; if (at) { w.set(at[0], at[1], .5).unproject(cam).sub(cam.position).normalize(); const L = nose.clone().sub(cam.position).dot(cv.set(0, 0, -1).applyQuaternion(cam.quaternion)) / w.dot(cv); w.multiplyScalar(L - .25).add(cam.position); if (K.bowl) w.y += .12 * s; }
    else { w.copy(nose).addScaledVector(this.x, K.hold[0] * s + .03 * Math.sin(t * 1.3)).add(cv.set(0, K.hold[1] * s + .025 * Math.sin(t * 1.9), 0)).addScaledVector(C, .12); const q = cv.copy(w).project(cam), lim = Math.max(.2, .97 - .27 * s / (.2217 * cam.position.distanceTo(w) * cam.aspect)); if (Math.abs(q.x) > lim) { q.x = clamp(q.x, -lim, lim); w.copy(q.unproject(cam)); } }
    if (this.mode === 'offer') {
      this.show = Math.min(1, this.show + dt * 5); if (this.fresh) { this.p.copy(w); this.fresh = false; } this.p.lerp(w, 1 - Math.exp(-dt * (at ? 24 : 5))); this.f = K.front[0];
      const gap = cv.copy(this.p).addScaledVector(this.x, K.front[0] * s).project(cam), g2 = ez.copy(this.mouth).project(cam), px = Math.hypot((gap.x - g2.x) * cam.aspect, gap.y - g2.y); this.gap = px; if (px > .22) this.armed = true; if (at && this.armed && px < .085) { if ((this.close += dt) > .18) { this.close = 0; this.give(); } } else this.close = 0;
    } else if (this.mode === 'go') { const a = smooth(0, .40, this.t); this.hold(s, K); this.p.lerpVectors(this.from, w, a); if (this.t >= .42) { this.mode = 'eat'; this.t = 0; this.k = 0; this.due = .06; this.armed = false; } }
    else if (this.mode === 'eat') {
      if (this.k < 3) this.f += (K.front[this.k] - this.f) * (1 - Math.exp(-dt * 7)); this.hold(s, K); this.p.lerp(w, 1 - Math.exp(-dt * 30)); if (this.k < 3 && this.t >= this.due) { this.bite(h, K, s, floor); this.due = this.t + (this.k < 3 ? .92 : 1.7); this.chew = .26; } else if (this.k >= 3 && this.t >= this.due) { done = { id: this.id, best: BEST[h.name] === this.id }; this.mode = 'wait'; this.t = 0; this.show = 0; }
      if (this.k && (this.chew -= dt) < 0) { this.chew = .30; this.sound.munch(K.hard > .8 ? .9 : .6); }
    } else if (this.t > .5) { this.mode = 'offer'; this.k = 0; this.fresh = true; this.show = 0; }
    // draw it
    const list = this.made[this.id] || [], now = this.mode === 'wait' || this.k > 2 ? null : this.mesh(); for (const m of list) if (m && m !== now) { m.visible = false; m.userData.fade.value = 0; }
    if (now) { ey.copy(UP).addScaledVector(this.x, -UP.dot(this.x)).normalize(); ez.crossVectors(this.x, ey); now.quaternion.setFromRotationMatrix(m0.makeBasis(this.x, ey, ez)); if (!this.busy && !K.bowl) now.quaternion.multiply(tq.setFromAxisAngle(cv.set(0, 0, 1), .10 * Math.sin(t * 1.5) + .10)); now.position.copy(this.p); now.scale.setScalar(s * (this.mode === 'offer' ? .6 + .4 * smooth(0, 1, this.show) : 1)); now.visible = true; now.userData.fade.value = this.show; }
    return done;
  }
  hold(s, K) { this.spot.copy(this.mouth).addScaledVector(this.x, -this.f * s + (K.bowl ? .02 : .012)); if (K.bowl) this.spot.y += .105 * s; }
  bite(h, K, s, floor) {
    this.k++; this.bitten = 1; if (K.hard > .3) this.sound.crunch(K.hard); else this.sound.rustle(.10); this.sound.munch(1); const q = this.mouth, c = K.crumb.map(hex); for (let i = 0; i < 9; i++) this.motes.add(DROP, q.clone().add(V(near() * .10, -.02 + near() * .06, near() * .10)), V(near() * 1.1 + this.x.x * .3, .3 + R() * .8, near() * 1.1 + this.x.z * .3), c[i % 3 ? 0 : 1], .016 + .018 * R(), 1.4, { stop: floor(q.x, q.z) });
  }
  // the horse looks at it, reaches for it, and chews
  lead(h, dt, t) {
    if (this.mode === 'off') return; const w = h.want, eats = this.mode === 'eat', bowl = KIND[this.id].bowl, d = cv.copy(this.p).sub(h.pos), side = Math.sin(h.yaw) * d.x + Math.cos(h.yaw) * d.z, fore = Math.cos(h.yaw) * d.x - Math.sin(h.yaw) * d.z, nose = h.spot(B.body, ...h.g.S.hp(.60, -.030, 0)); this.bitten = Math.max(0, (this.bitten || 0) - dt * 3);
    if (this.mode === 'offer') { this.turn = clamp(Math.atan2(-side, Math.max(.25, fore - .45 * h.size)) * .8, -.62, .62); this.neck = clamp((this.p.y - nose.y + (bowl ? .1 : .06)) * .55, -.42, .22); } else if (this.mode === 'go' || eats) { this.turn *= Math.exp(-dt * .8); this.neck = lerp(this.neck, bowl ? -.46 : -.06, 1 - Math.exp(-dt * 4)); }
    if (this.mode === 'wait' && this.t > .1) return; const chewing = eats && this.k > 0, open = this.mode === 'go' ? smooth(.12, .36, this.t) : eats && this.k < 3 ? smooth(this.due - .24, this.due - .04, this.t) : 0; w.turn = this.turn || 0; w.neck = this.neck || 0; w.tilt = 0; w.lean = 0; w.lid = chewing ? .30 : 0; w.ear = eats ? .35 : .95; w.nod = (this.mode === 'go' ? .10 : 0) + (chewing ? .05 * Math.sin(this.t * 10.5) : 0) - this.bitten * .12; h.lip = Math.max(open * 1.9, chewing ? .45 + .45 * Math.sin(this.t * 10.5) : 0);
  }
}
const cv = V(), tq = new THREE.Quaternion();
