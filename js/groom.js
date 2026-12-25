// Looking after a horse: what soap, a brush, water, a comb and a towel do to its coat, and how glad it is of it.
// There is no hurry and nothing to finish. The coat only remembers what has been done to it.
import { V, clamp, lerp, smooth, hex } from './util.js';
import { makeTool, TOOLS } from './charms.js';
import { DROP, BUBBLE, HEART, GLINT, DUST } from './motes.js';

const R = Math.random, near = () => R() - .5, UP = V(0, 1, 0);
export const ORDER = TOOLS.map(t => t.id);
const REACH = { soap: 1, brush: .95, water: 1.05, comb: 1.12, towel: 1.2 }; // how broad each one is

export class Groom {
  constructor(tools, motes, sound) {
    Object.assign(this, { motes, sound, tool: 'soap', on: null, p: V(), n: V(0, 0, 1), way: V(1, 0, 0), speed: 0, runs: [], since: 9, wetted: 0, dry: 0, heart: 0, calls: 6, seen: 0 }); this.hand = {};
    for (const { id } of TOOLS) { const m = this.hand[id] = makeTool(id); m.userData.fade.value = 0; tools.add(m); }
  }
  clear() { this.runs.length = 0; this.on = null; this.since = 9; this.wetted = 0; for (const k in this.hand) { this.hand[k].visible = false; this.hand[k].userData.fade.value = 0; } }
  // the hand is at a point on the horse. rub: is it pressing, or only near?
  touch(hit, rub) { const moved = this.on ? hit.p.distanceTo(this.p) : 0; if (!this.on) { this.p.copy(hit.p); this.n.copy(hit.n); this.at?.copy(hit.p); } this.on = { p: hit.p, n: hit.n, rub, hair: hit.hair }; return moved; }
  away() { this.on = null; }
  step(dt, t, { horse: h, cam, scale, floor, done }) {
    const on = this.on, { hand, tool } = this, s = scale, right = V(1, 0, 0).applyQuaternion(cam.quaternion), back = V(0, 0, 1).applyQuaternion(cam.quaternion); this.since += dt;
    // it moves the way your hand does, a breath behind it
    if (on) { const k = 1 - Math.exp(-dt * 22), was = this.p.clone(); this.p.lerp(on.p, k); this.n.lerp(on.n, 1 - Math.exp(-dt * 9)).normalize(); const v = this.p.clone().sub(was), sp = dt > 0 ? v.length() / dt : 0; this.speed += (Math.min(3, sp) - this.speed) * Math.min(1, dt * 9); if (sp > .25) { v.addScaledVector(this.n, -v.dot(this.n)).normalize(); if (v.dot(this.way) < 0) v.negate(); this.way.lerp(v, Math.min(1, dt * 5)).normalize(); } } else this.speed *= Math.exp(-dt * 8);
    for (const id in hand) { const m = hand[id], f = m.userData.fade, want = on && id === tool ? 1 : 0; f.value += (want - f.value) * (1 - Math.exp(-dt * (want ? 16 : 11))); m.visible = f.value > .02; }
    const pressing = !!on?.rub, m = hand[tool]; if (m.visible) this.pose(m, tool, t, s, right, back, pressing);
    if (pressing) { this.since = 0; this.work(dt, t, h, s, right, floor, done); } this.sound.work(tool, pressing ? tool === 'water' ? .85 : clamp(this.speed / 1.6) : 0);
    // water runs down, and takes the lather and the mud with it
    this.turn = ((this.turn || 0) + 1) % 3; for (let i = this.runs.length - 1; i >= 0; i--) { const q = this.runs[i]; q.t += dt; q.p.y -= dt * q.v; q.due += dt; const f = q.f * (1 - q.t / 1.5); if (f <= 0 || q.p.y < floor(q.p.x, q.p.z)) { this.runs.splice(i, 1); continue; } if (i % 3 !== this.turn) continue; const d3 = q.due; q.due = 0; h.rub(q.p, .30 * s, (S, o, k) => { const a = k * d3 * f; // (each in its turn: it is a long look over the coat)
      S[o] = Math.max(0, S[o] - a * 2.4); S[o + 1] = Math.max(0, S[o + 1] - a * (.5 + 1.1 * S[o + 2])); S[o + 2] = Math.min(1, S[o + 2] + a * 1.6); }); }
    // out in the sun, everything dries in its own time
    if ((this.dry += dt) > .3) { const d = this.dry; this.dry = 0; if (this.since > 1.2) h.every((S, o) => { if (S[o + 2] > 0 && S[o] < .1) S[o + 2] = Math.max(0, S[o + 2] - d * .012); }); }
    // a wet horse shakes itself, once you have finished pouring
    if (this.wetted > 1.4 && h.shake < 0 && (this.since > 1.5 || on && tool !== 'water')) { this.wetted = 0; h.shake = 0; this.sound.flap(); this.shook = t; }
    if (h.shake > .2 && h.shake < 1.5) { h.every((S, o) => { S[o + 2] = Math.max(0, S[o + 2] - dt * .26); }); h.settle(); for (let i = 0; i < 5; i++) { const c = Math.floor(R() * h.n), o = c * 3, p = V(h.now[o], h.now[o + 1], h.now[o + 2]), n = h.normal(c); if (p.y < 1.1 * h.size * .5) continue; this.motes.add(DROP, p.addScaledVector(n, .05), n.multiplyScalar(1.3 + R() * 1.6).add(V(near(), .6 + R(), near())), [.80, .92, .94], .030 + .035 * R(), 1.1, { stop: floor(p.x, p.z) }); } }
    h.soak();
  }
  pose(m, tool, t, s, right, back, pressing) {
    const { p, n, way } = this, k = tool === 'water' ? s * 1.15 : s * 1.32;
    if (tool === 'water') { const y = UP, x = right.clone().setY(0).normalize(), z = V().crossVectors(x, y); m.quaternion.setFromRotationMatrix(m.matrix.makeBasis(x, y, z)); m.position.copy(p).addScaledVector(n, .10 * s).add(V(0, (pressing ? .02 : .10) * s + .02 * Math.sin(t * 3), 0)); }
    else { const y = n.clone().lerp(back, .22).normalize(), x = tool === 'comb' ? right.clone().multiplyScalar(-1) : way.clone(); x.addScaledVector(y, -x.dot(y)); if (x.lengthSq() < .01) x.copy(right).addScaledVector(y, -right.dot(y)); x.normalize(); if (tool === 'brush' && x.dot(right) < 0) x.negate(); const z = V().crossVectors(x, y); m.quaternion.setFromRotationMatrix(m.matrix.makeBasis(x, y, z)); m.position.copy(p).addScaledVector(n, (pressing ? .00 : .10) * s); if (pressing && this.speed < .25) m.position.addScaledVector(x, Math.sin(t * 9) * .035 * s); }
    m.scale.setScalar(k);
  }
  work(dt, t, h, s, right, floor, done) {
    const { p, n, tool, motes } = this, v = clamp(this.speed / 1.2), a0 = dt * lerp(.42, 1.25, v), r = .56 * s * REACH[tool], S1 = (S, o, q) => { S[o] = clamp(S[o] + q); }, add = (S, o, i, q) => { S[o + i] = clamp(S[o + i] + q); }; done[tool] = (done[tool] || 0) + dt * (.4 + .6 * v);
    if (tool === 'soap') { h.rub(p, r, (S, o, k) => { const a = a0 * k; S1(S, o, a * 2.6); add(S, o, 1, -a * .55); add(S, o, 2, a * .9); }); if (R() < dt * (2 + 9 * v)) motes.add(BUBBLE, p.clone().addScaledVector(n, .12).add(V(near() * .5, near() * .4, near() * .3)), n.clone().multiplyScalar(.5).add(V(near() * .4, .4, near() * .4)), [.93, .97, 1], .05 + .13 * R() * R(), 1.6 + R() * 2.4); }
    else if (tool === 'brush') { h.rub(p, r, (S, o, k, hair) => { const a = a0 * k, mud = S[o + 1]; add(S, o, 1, -a * (1.5 + 2.6 * S[o])); add(S, o, 3, a * (hair ? .7 : 2.3) * (1 - .7 * mud)); if (S[o] > .02) S1(S, o, a * .25); }); this.puff = (this.puff || 0) + dt * v; if (this.puff > .16) { this.puff = 0; const near0 = this.near(h, p); if (near0.mud > .12 && near0.soap < .2) motes.add(DUST, p.clone().addScaledVector(n, .1), n.clone().multiplyScalar(.7).add(V(near(), .3 + near(), near())), [.62, .49, .34], .10 + .16 * R(), .9); else if (near0.soap < .1 && R() < .30) motes.add(GLINT, p.clone().addScaledVector(n, .08).add(V(near() * .5, near() * .5, near() * .3)), V(), [1, .97, .82], .16 + .16 * R(), .7); } }
    else if (tool === 'water') {
      const a1 = dt * 1.1; h.rub(p, r, (S, o, k) => { const a = a1 * k; S1(S, o, -a * 4.2); add(S, o, 1, -a * (1 + 2.6 * S[o])); add(S, o, 2, a * 4); }); this.wetted += dt; this.pour = (this.pour || 0) + dt; for (; this.pour > .018; this.pour -= .018) { const c = p.clone().addScaledVector(n, .10 * s), j = V(near() * .17, 0, near() * .17).multiplyScalar(s), top = c.clone().add(j).add(V(0, .90 * s * 1.15, 0)); motes.add(DROP, top, V(j.x * .5, -1.6, j.z * .5), R() < .3 ? [.95, .99, 1] : [.62, .84, .90], (.040 + .030 * R()) * Math.sqrt(s), 1, { stop: p.y + near() * .1, hit: q => { if (R() < .45) motes.add(DROP, q.clone(), n.clone().multiplyScalar(.5 + R() * .7).add(V(near() * .9, .7 + R() * .8, near() * .9)), [.85, .95, .97], .026 + .02 * R(), .8, { stop: floor(q.x, q.z) }); } }); }
      if ((this.drip = (this.drip || 0) + dt) > .085) { this.drip = 0; if (this.runs.length < 16) this.runs.push({ p: p.clone().add(V(near() * .3 * s, -.18 * s, near() * .3 * s)), v: .85 + R() * .8, f: 1.3 + R(), t: 0, due: 0 }); const o = p.clone(), low = h.pos.y + .55 * h.size * h.b.leg; if (R() < .7) motes.add(DROP, V(o.x + near() * .5, Math.min(o.y, low + .15), o.z + n.z * .02 + near() * .3), V(0, -.4, 0), [.72, .88, .92], .03 + .025 * R(), 1.4, { stop: floor(o.x, o.z) }); }
    }
    else if (tool === 'comb') { h.rub(p, r, (S, o, k, hair) => { const a = a0 * k; add(S, o, 3, a * (hair ? 3.2 : .5)); add(S, o, 1, -a * (hair ? 1.6 : .4)); if (hair) S1(S, o, -a * .3); }); if (v > .2 && R() < dt * 2.6) motes.add(GLINT, p.clone().addScaledVector(n, .1).add(V(near() * .5, near() * .5, near() * .3)), V(), [1, .97, .84], .14 + .14 * R(), .7); }
    else { h.rub(p, r, (S, o, k) => { const a = a0 * k; add(S, o, 2, -a * 3.4); S1(S, o, -a * 1.9); add(S, o, 1, -a * .5); add(S, o, 3, a * .5 * (1 - S[o + 2])); }); }
    // now and then, a small heart
    this.heart += dt * (.35 + .65 * v); if (this.heart > this.next()) { this.heart = 0; this.love(h, 1 + (R() < .3)); if (--this.calls <= 0) { this.calls = 3 + R() * 3; this.sound.nicker(h.b.voice || 1); h.lip = 1; } }
  }
  next() { return 2.3; }
  love(h, n = 1) { const p = h.spot(this.headBone, ...this.poll(h)); for (let i = 0; i < n; i++) this.motes.add(HEART, p.clone().add(V(near() * .5, .16 + R() * .2, near() * .5)), V(near() * .3, .7, near() * .3), hex([0xe0594f, 0xf08a84, 0xd8433a][R() * 3 | 0]), .17 + .09 * R(), 2.4 + R()); }
  poll(h) { return h.g.S.hp(0, .16, 0); }
  near(h, p) { let m = 0, s = 0, w = 0; h.rub(p, .3, (S, o, k) => { m += S[o + 1] * k; s += S[o] * k; w += k; }); return w ? { mud: m / w, soap: s / w } : { mud: 0, soap: 0 }; }
}

// the horse listens to the hand: it leans in, its ears go soft and its eyes begin to close
export function feel(h, dt, t, { on, tool, p, cam, joy, look, still }) {
  const w = h.want, rub = !!on; h.bliss = clamp(h.bliss + dt * (rub ? .30 : -.12)); h.busy += ((rub ? 1 : 0) - h.busy) * Math.min(1, dt * 3); h.joy += (joy - h.joy) * Math.min(1, dt); h.lip = Math.max(0, (h.lip || 0) - dt * 1.4);
  const side = q => { const d = q.clone().sub(h.pos); return Math.sin(h.yaw) * d.x + Math.cos(h.yaw) * d.z; }, fore = q => { const d = q.clone().sub(h.pos); return Math.cos(h.yaw) * d.x - Math.sin(h.yaw) * d.z; }; // left of it, and ahead of it
  if (rub && p) { const s = side(p), f = fore(p), head = f > .95 * h.size * .5 + .35; w.turn = head ? 0 : clamp(-s * .5, -.5, .5) * smooth(0, .4, h.bliss) * (f < .3 ? 1 : .5); w.neck = (tool === 'water' ? .02 : -.10) * h.bliss - (head ? .05 : 0); w.nod = head ? .10 : -.04 * h.bliss; w.tilt = clamp(s, -1, 1) * -.07 * h.bliss; w.lid = tool === 'water' && head ? .75 : smooth(.25, 1, h.bliss) * .52; w.ear = lerp(.2, -.55, h.bliss); w.lean = clamp(s, -1, 1) * h.bliss; }
  else { // at rest it looks about, and often at you
    const c = side(cam.position), f = fore(cam.position), at = Math.atan2(-c, Math.max(.2, f)), wave = Math.sin(t * .23 + h.b.seed), glance = look ? 1 : smooth(.15, .5, wave); w.turn = clamp(at * .5, -.62, .62) * glance + Math.sin(t * .17) * .12 * (1 - glance); w.neck = look ? .06 : .03 * Math.sin(t * .13 + 1); w.nod = look ? .03 : 0; w.tilt = 0; w.lid = still ? .25 : .10 * h.bliss; w.ear = look ? .9 : .35 + .3 * Math.sin(t * .3); w.lean = 0; }
}
