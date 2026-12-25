// The small things: bows, ribbons, bells, flowers and stars to tie into a mane, and the tools that lie in your hand.
import * as THREE from 'three';
import { V, clamp, lerp, smooth, hex, mixc } from './util.js';
import { HP } from './horse.js';
import { charmMat, charmShadowMat } from './coat.js';
import { T, merge, taper, fine } from './props.js';

const TAU = Math.PI * 2;
export const CHARMS = [{ id: 'bow', name: 'Bow' }, { id: 'ribbon', name: 'Ribbons' }, { id: 'bell', name: 'Bells' }, { id: 'flower', name: 'Flower' }, { id: 'star', name: 'Star' }];
export const CHARM_COLOURS = [ // the colour, and a second one beside it
  { name: 'Red', c: [0xd8402f, 0xf6c65a] }, { name: 'Pink', c: [0xf08aa4, 0xffe3e4] }, { name: 'Yellow', c: [0xf5bf3c, 0xfff0c0] }, { name: 'Blue', c: [0x4d92cc, 0xd6ecf6] }, { name: 'Violet', c: [0x9870cc, 0xf0c8e2] }, { name: 'White', c: [0xfbf6ea, 0xf2b6ba] },
].map(k => ({ ...k, c: k.c.map(hex) }));
const MOST = 40;

// aCol: how far towards the second colour, how bright; or a colour of its own. aMat: 0 cloth, 1 shiny, 2 its own colour, 3 its own metal
class Bit {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.m = []; this.i = []; }
  sheet(nu, nv, at, col, mat = 0, soft = () => 0, ref) {
    const o = this.p.length / 3, W = nu + 1, Q = [], N = [], T = [], a = V(), b = V(), c = V(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { Q.push(at(i / nu, j / nv)); N.push(V()); }
    const tri = (x, y, z) => { a.subVectors(Q[y], Q[x]); b.subVectors(Q[z], Q[x]); c.crossVectors(a, b); N[x].add(c); N[y].add(c); N[z].add(c); T.push(x, y, z); }; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * W + i; tri(k, k + 1, k + W); tri(k + 1, k + W + 1, k + W); }
    let f = 0; if (ref) Q.forEach((q, i) => { f += N[i].dot(ref(q)); }); Q.forEach((q, i) => { const m = N[i].lengthSq() > 1e-16 ? N[i].normalize().multiplyScalar(f < 0 ? -1 : 1) : V(0, 0, 1), u = i % W / nu, v = Math.floor(i / W) / nv, k = typeof col === 'function' ? col(u, v) : col; this.p.push(q.x, q.y, q.z); this.n.push(m.x, m.y, m.z); this.c.push(...k); this.s.push(soft(u, v)); this.m.push(mat); }); for (const k of T) this.i.push(o + k); return this;
  }
  egg(c, r, col, mat, soft = 0) { return this.sheet(12, 8, (u, v) => { const a = u * TAU, b = v * Math.PI; return V(c[0] + Math.sin(b) * Math.cos(a) * r[0], c[1] + Math.cos(b) * r[1], c[2] + Math.sin(b) * Math.sin(a) * r[2]); }, col, mat, () => soft, q => V(q.x - c[0], q.y - c[1], q.z - c[2])); }
  // ribbon: at(t) its middle, wide(t), and which way its width runs
  band(n, at, wide, side, col, soft) { return this.sheet(3, n, (u, v) => at(v).addScaledVector(side(v), (u * 2 - 1) * wide(v)).add(V(0, 0, .006 * Math.cos((u - .5) * 3))), col, 0, (u, v) => soft(v), () => V(0, 0, 1)); }
  done() { const g = new THREE.InstancedBufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('aCol', f(this.c, 3)); g.setAttribute('aSoft', f(this.s, 1)); g.setAttribute('aMat', f(this.m, 1)); g.setIndex(this.i); return g; }
}
const GOLD = [.96, .74, .30], UP = V(0, 1, 0), X = V(1, 0, 0);
const SHAPES = { // about 0.4 across, hung from the origin, facing +z
  bow(b) {
    for (const s of [1, -1]) {
      b.sheet(4, 20, (u, v) => { const a = v * TAU, k = (1 - Math.cos(a)) / 2, w = .022 + .070 * Math.pow(k, .8); return V(s * (.012 + .175 * k), (u * 2 - 1) * w + .040 * k + .008 * Math.sin(u * 9) * k, .026 + .050 * Math.sin(a) * (1 - .25 * k)); }, (u, v) => [smooth(.30, .5, Math.abs(u - .5)) * .30, v > .5 ? .66 : 1.0 - .16 * Math.abs(Math.sin(v * 12)), 0], 0, () => 0, () => V(0, 0, 1));
      b.band(9, t => V(s * (.018 + .080 * t + .010 * Math.sin(t * 5)), -.015 - .215 * t, .020 + .014 * Math.sin(t * 4)), t => .020 + .020 * t, t => V(1, .28 * s + (t > .9 ? .55 * s : 0), 0).normalize(), (u, v) => [smooth(.30, .5, Math.abs(u - .5)) * .30, 1 - .12 * v, 0], t => t * .9);
    } b.egg([0, .002, .045], [.031, .036, .026], [.12, 1.06, 0], 0);
  },
  ribbon(b) {
    [[-.050, .46, 0, .5], [.012, .56, 1, 2.1], [.062, .41, 0, 4.0]].forEach(([x, L, second, ph]) => b.band(18, t => V(x * (.35 + t) + .026 * Math.sin(t * 7 + ph) * t, -.01 - L * t, .020 + .016 * second + .022 * Math.sin(t * 9 + ph) + .15 * t * t), t => .021 * (1 - .15 * t), () => X, (u, v) => [second, 1 - .20 * Math.max(0, Math.sin(v * 9 + ph + 1)), 0], t => t * 1.5));
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = Math.cos(a), s = Math.sin(a); b.egg([c * .040, s * .040, .030], [.028, .028, .014], [i % 2, 1, 0], 0); } b.egg([0, 0, .042], [.020, .020, .016], [1, 1.02, 0], 0);
  },
  bell(b) {
    for (const [x, y, r] of [[-.052, -.115, .046], [.056, -.105, .044], [.002, -.178, .050]]) {
      b.egg([x, y, .034], [r, r * .96, r], GOLD, 3, .45); b.sheet(20, 3, (u, v) => { const a = u * TAU, k = r * (1.04 + .05 * Math.sin(v * Math.PI)); return V(x + Math.cos(a) * k, y + (v - .5) * r * .30, .034 + Math.sin(a) * k); }, [.99, .84, .46], 3, () => .45, q => V(q.x - x, 0, q.z - .034));
      b.sheet(6, 3, (u, v) => V(x + (v - .5) * r * .16, y - r * (.16 + .66 * u), .034 + Math.sqrt(Math.max(0, 1 - (.16 + .66 * u) ** 2)) * r * 1.03), [.30, .19, .10], 2, () => .45, () => V(0, 0, 1)); b.egg([x, y - r * .20, .034 + r * .98], [r * .13, r * .13, r * .08], [.30, .19, .10], 2, .45);
      b.band(5, t => V(lerp(0, x, t), lerp(-.01, y + r * .9, t), .026), () => .008, () => X, [0, .9, 0], t => t * .45);
    }
    for (const s of [1, -1]) b.sheet(4, 14, (u, v) => { const a = v * TAU, k = (1 - Math.cos(a)) / 2, w = .014 + .038 * Math.pow(k, .8); return V(s * (.008 + .098 * k), (u * 2 - 1) * w + .022 * k, .040 + .030 * Math.sin(a)); }, (u, v) => [0, v > .5 ? .68 : 1, 0], 0, () => 0, () => V(0, 0, 1)); b.egg([0, 0, .056], [.019, .022, .017], [.2, 1.05, 0], 0);
  },
  flower(b) {
    for (const s of [1, -1]) b.sheet(5, 6, (u, v) => { const w = .036 * Math.sin(Math.PI * Math.pow(v, .8)); return V(s * (.05 + .125 * v) - (u * 2 - 1) * w * .45, -.045 - .055 * v + (u * 2 - 1) * w * s, .012 + .012 * Math.sin(v * 3) - .010 * Math.abs(u * 2 - 1)); }, (u, v) => mixc([.38, .55, .27], [.62, .74, .38], v * .6 + .3 * Math.abs(u - .5)), 2, () => 0, () => V(0, 0, 1));
    for (const [n, R, r, z, k] of [[6, .080, .052, .022, 0], [6, .050, .040, .040, 1]]) for (let i = 0; i < n; i++) { const a = (i + k * .5) / n * TAU, c = Math.cos(a), s = Math.sin(a); b.sheet(6, 6, (u, v) => { const w = (u * 2 - 1) * r * Math.pow(Math.sin(Math.PI * Math.min(1, v * .86 + .12)), .7), l = v * (R + r) ; return V(c * l - s * w, s * l + c * w, z + .030 * v * v * (k ? 1.1 : .5) - .012 * (u * 2 - 1) ** 2); }, (u, v) => [smooth(.55, 0, v) * .55 + k * .12, .90 + .14 * v, 0], 0, () => 0, () => V(0, 0, 1)); }
    b.egg([0, 0, .046], [.026, .026, .018], [.97, .74, .26], 2);
  },
  star(b) {
    const R = a => { const k = Math.abs(((a / TAU * 5 + .25 * 5) % 1 + 1) % 1 - .5) * 2; return lerp(.050, .118, Math.pow(k, 1.15)); };
    for (const s of [1, -1]) b.sheet(50, 7, (u, v) => { const a = u * TAU, r = R(a) * v; return V(Math.cos(a) * r, Math.sin(a) * r, .034 + s * .036 * Math.pow(1 - v * v, .8)); }, (u, v) => [.15 * (1 - v), 1, 0], 1, () => 0, () => V(0, 0, s));
    for (const [x, L] of [[-.030, .20], [.030, .25]]) b.band(8, t => V(x * (1 + t * .6), -.05 - L * t, .016), () => .010, () => X, [1, .96, 0], t => t * 1.1);
  },
};
const geos = {}; export const shapeOf = id => { if (!geos[id]) { const b = new Bit(); SHAPES[id](b); geos[id] = b.done(); } return geos[id]; };

// ---------------------------------------------------------------- tied into the hair
const m0 = new THREE.Matrix4(), va = V(), vb = V(), vc = V(), vx = V();
export class Charms {
  constructor(horse) {
    this.h = horse; this.list = []; this.sets = {}; for (const { id } of CHARMS) {
      const base = shapeOf(id), g = new THREE.InstancedBufferGeometry(); for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); g.setIndex(base.index); const at = (k, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }, s = { X: at('iX', 16), C: at('iC', 3), D: at('iD', 3), W: at('iW', 4), g }; g.instanceCount = 0;
      s.mesh = new THREE.Mesh(g, charmMat({ uShow: horse.u.uShow })); s.dark = new THREE.Mesh(g, charmShadowMat({ uShow: horse.u.uShow })); s.mesh.frustumCulled = s.dark.frustumCulled = false; horse.scene.add(s.mesh); horse.shadow.add(s.dark); this.sets[id] = s;
    }
  }
  // cell: the bit of hair it is tied to
  add(id, colour, cell, z = 1, quick) { const k = cell - this.h.n; if (k < 0 || this.list.length >= MOST) return null; const c = { id, colour, cell, row: k >> 2, j: Math.min(HP - 2, Math.max(1, Math.round((k & 3) / 3 * (HP - 1)))), side: z < 0 ? -1 : 1, grow: quick ? 1 : 0, seed: (cell * .377) % 1, v: V(), s: V() }; this.list.push(c); return c; }
  take(c) { const i = this.list.indexOf(c); if (i >= 0) this.list.splice(i, 1); }
  clear() { this.list.length = 0; }
  // the one under a point on the screen
  at(cam, x, y, W, H, within = 30) { let best = null, bd = within; for (const c of this.list) { if (!c.p) continue; const q = va.copy(c.p).project(cam), d = Math.hypot((q.x * .5 + .5) * W - x, (.5 - q.y * .5) * H - y); if (c.n.dot(vb.copy(cam.position).sub(c.p)) < 0 || d > bd) continue; bd = d; best = c; } return best; }
  step(dt) {
    const h = this.h, { u } = h, size = h.size, n = {}; for (const id in this.sets) n[id] = 0;
    for (const c of this.list) {
      const o = h.g.hair[c.row], b = o.bones[c.j], M = h.world, p = o.comb[c.j], t = c.j / (HP - 1), part = o.part; c.grow = Math.min(1, c.grow + dt * 2.6);
      const q = va.copy(p).applyMatrix4(M[b[0]]).multiplyScalar(1 - b[2]).add(vb.copy(p).applyMatrix4(M[b[1]]).multiplyScalar(b[2])), sw = part === 3 ? null : u.uSway.value[part === 2 ? 1 : 0], free = part === 2 ? t * t * (1.6 - .6 * t) : t * t; if (sw) q.addScaledVector(sw, free * size * (part === 1 ? .5 : 1));
      // it faces out from the horse, a little up, and hangs down
      const N = vb.copy(o.n).normalize(); if (part === 2) N.set(-.55, .15, c.side * .8); else if (part === 1) N.set(.86, .42, N.z * .4); else N.set(-.06, .26, Math.sign(N.z || 1)); N.normalize().transformDirection(M[b[0]]); const Xx = vx.crossVectors(UP, N).normalize(), Y = vc.crossVectors(N, Xx); q.addScaledVector(N, (part === 0 ? .048 : .034) * size);
      const old = c.p, vel = old && dt > 0 ? q.clone().sub(old).divideScalar(dt).clampLength(0, 4) : V(); c.p = q.clone(); c.n = N.clone(); // hanging things lag behind, and ring when they swing
      if (dt > 0) { const k = Math.min(dt, .04); c.v.addScaledVector(vel.multiplyScalar(-.045).sub(c.s), 90 * k).multiplyScalar(Math.exp(-k * 4)); c.s.addScaledVector(c.v, k); c.s.clampLength(0, .20); }
      const g = c.grow, pop = size * (part === 1 ? .80 : 1) * (g < 1 ? smooth(0, .7, g) * (1 + .28 * Math.sin(g * Math.PI)) : 1) * (c.id === 'star' ? .88 : 1), s = this.sets[c.id], i = n[c.id]++; m0.makeBasis(Xx, Y, N).setPosition(q); m0.toArray(s.X.array, i * 16);
      const [a, d] = CHARM_COLOURS[c.colour].c; s.C.array.set(a, i * 3); s.D.array.set(d, i * 3); s.W.array.set([c.s.dot(Xx), c.s.dot(N), c.seed, pop], i * 4);
    }
    for (const id in this.sets) { const s = this.sets[id]; s.g.instanceCount = n[id]; s.mesh.visible = s.dark.visible = n[id] > 0; if (n[id]) for (const k of ['X', 'C', 'D', 'W']) s[k].needsUpdate = true; }
  }
  get ringing() { let r = 0; for (const c of this.list) if (c.id === 'bell') r = Math.max(r, c.v.length()); return r; }
}

// ---------------------------------------------------------------- the tools. Each lies on the coat at the origin, y away from it, x the way it is moved
// in the order that they are best used, which is also the order in the tray and the one the dragonfly suggests (wanted, in main.js)
export const TOOLS = [{ id: 'soap', name: 'Soap' }, { id: 'water', name: 'Water' }, { id: 'brush', name: 'Brush' }, { id: 'comb', name: 'Comb' }, { id: 'towel', name: 'Towel' }];
const tube = (pts, r, o = {}) => taper(pts, r, { rings: 24, seg: 10, ...o }), sph = (a = 22, b = 16) => new THREE.SphereGeometry(1, a, b);
// a soft-cornered block
const block = (x, y, z, k = 5) => { const g = new THREE.SphereGeometry(1, 34, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = [p.getX(i), p.getY(i), p.getZ(i)], l = Math.pow(a.reduce((s, v) => s + Math.abs(v) ** k, 0), 1 / k); p.setXYZ(i, a[0] / l * x, a[1] / l * y, a[2] / l * z); } g.computeVertexNormals(); return g; };
const MAKE = {
  soap() { const pink = hex(0xf0a6b0), pale = hex(0xfbdcd8), foam = hex(0xffffff), P = [{ g: block(.150, .058, .098, 4), m: T(0, .070, 0), col: (x, y, z) => mixc(pink, pale, smooth(.10, .13, y) * .5 + smooth(.050, .035, Math.hypot(x * .7, z)) * smooth(.11, .12, y) * .55) }]; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = .05 + .11 * ((i * .618) % 1), s = .020 + .026 * ((i * .382) % 1); P.push({ g: sph(12, 9), m: T(Math.cos(a) * r * 1.35, .012 + .018 * ((i * .27) % 1), Math.sin(a) * r, s), col: mixc(foam, [.80, .88, .96], (i * .77) % 1 * .5) }); } return P; },
  brush() { const wood = hex(0xb87842), dark = hex(0x7d4a26), hair = hex(0xe9cf9c), strap = hex(0xb8321f), P = [{ g: block(.205, .034, .098, 2.8), m: T(0, .112, 0), col: (x, y, z) => mixc(wood, dark, smooth(.4, .9, Math.abs(Math.sin(z * 46 + Math.sin(x * 9) * .8))) * .35) }]; for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) { const x = (i / 8 * 2 - 1) * .168, z = (j / 4 * 2 - 1) * .074; if ((x / .19) ** 2 + (z / .092) ** 2 > 1) continue; P.push({ g: new THREE.CylinderGeometry(.013, .021, .092, 7, 1), m: T(x, .046, z, 1, 1, 1, .05 * Math.sin(i * 3 + j), 0, .05 * Math.cos(i + j * 2)), col: (a, y) => mixc(hair, dark, smooth(.05, .095, y) * .5) }); } P.push({ g: tube([[-.02, .120, -.102], [-.012, .178, -.070], [0, .196, 0], [-.012, .178, .070], [-.02, .120, .102]], .013, { flat: 3.2, up: V(1, 0, 0) }), col: strap }); return P; },
  water() { const tin = hex(0x5f9aa6), pale = hex(0xa9d0cf), rim = hex(0x3d6f7c), brass = hex(0xd7a552), lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 30), tilt = T(.0, .86, 0, 1, 1, 1, 0, 0, .52).multiply(T(.30, -.10, 0)), at = m => tilt.clone().multiply(m), body = (x, y) => tin; // the rose hangs over the place where the water falls
    return [{ g: lathe([[0, 0], [.150, 0], [.156, .012], [.140, .24], [.128, .250], [.05, .262], [.0, .262]]), m: at(T(0, 0, 0)), col: tin }, { g: new THREE.TorusGeometry(.150, .010, 8, 30), m: at(T(0, .016, 0, 1, 1, 1, Math.PI / 2)), col: rim }, { g: new THREE.TorusGeometry(.132, .010, 8, 30), m: at(T(0, .242, 0, 1, 1, 1, Math.PI / 2)), col: rim }, { g: new THREE.TorusGeometry(.147, .006, 8, 30), m: at(T(0, .13, 0, 1, 1, 1, Math.PI / 2)), col: pale },
      { g: tube([[-.12, .055, 0], [-.22, .10, 0], [-.31, .235, 0], [-.36, .285, 0]], t => .034 - .014 * t), m: at(T(0, 0, 0)), col: tin }, { g: lathe([[0, .046], [.060, .040], [.066, .030], [.030, -.020], [.018, -.03]]), m: at(T(-.385, .315, 0, 1, 1, 1, 0, 0, .86)), col: brass }, { g: tube([[.120, .215, 0], [.215, .250, 0], [.235, .150, 0], [.135, .055, 0]], .014), m: at(T(0, 0, 0)), col: rim }, { g: tube([[-.085, .25, 0], [-.05, .355, 0], [.05, .355, 0], [.085, .25, 0]], .013), m: at(T(0, 0, 0)), col: rim }]; },
  comb() { const horn = hex(0xe39a4c), dark = hex(0xb2662a), pale = hex(0xf8d49a), P = [{ g: block(.172, .034, .017, 4), m: T(0, .150, 0), col: (x, y) => mixc(horn, pale, smooth(.13, .18, y) * .6) }, { g: tube([[.16, .150, 0], [.24, .160, 0], [.33, .185, 0]], t => .021 + .009 * Math.sin(t * 3)), col: horn }]; for (let i = 0; i < 9; i++) { const x = (i / 8 * 2 - 1) * .150; P.push({ g: tube([[x, .140, 0], [x, .070, 0], [x - .004, .004, 0]], t => .0125 - .0070 * t, { rings: 10, seg: 8 }), col: (a, y) => mixc(horn, dark, smooth(.10, .02, y) * .45) }); } return P; },
  towel() { const cream = hex(0xfbf0dc), shade = hex(0xe4d3b6), blue = hex(0x6ea3bf), col = x => { const k = Math.abs(x) - .135; return Math.abs(k) < .016 || Math.abs(Math.abs(k) - .034) < .006 ? blue : cream; }; // folded, a little loosely
    return [[0, .036, 0, 0], [.012, .092, .006, .05], [-.008, .146, -.004, -.04]].map(([x, y, z, a], i) => { const g = block(.215 - i * .006, .031, .150 - i * .004, 4.5), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) + .010 * Math.sin(p.getX(k) * 16 + i * 2) * Math.cos(p.getZ(k) * 13)); g.computeVertexNormals(); return { g, m: T(x, y, z, 1, 1, 1, 0, a, 0), col: (q, h, w) => mixc(col(q), shade, smooth(y - .016, y - .030, h) * .6) }; }); },
};
export function makeTool(id) { const m = fine(merge(MAKE[id]()), { order: 5, bias: .10 }); m.visible = false; return m; }
