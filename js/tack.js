// What a horse can wear: blankets, saddles and a bridle, cut to its own shape. Every piece is laid over the sculpted body
// a little way off the skin, so it fits a round pony as well as a slender one.
import * as THREE from 'three';
import { V, clamp, lerp, smooth, hex } from './util.js';
import { B, NB, grad } from './horse.js';
import { wearMat, wearShadowMat } from './coat.js';

const TAU = Math.PI * 2, C = a => a.map(hex);
// ---------------------------------------------------------------- the choices
// each colouring: first colour, second, trim, metal
export const PADS = [
  { id: 'quilt', name: 'Quilted', pat: 0, cut: 'swallow' }, { id: 'stripe', name: 'Striped', pat: 1, cut: 'square' }, { id: 'check', name: 'Checked', pat: 2, cut: 'square' },
  { id: 'star', name: 'Stars', pat: 3, cut: 'scallop' }, { id: 'flower', name: 'Flowers', pat: 4, cut: 'round' }, { id: 'heart', name: 'Hearts', pat: 5, cut: 'scallop' },
];
export const PAD_COLOURS = [
  { name: 'Red', c: C([0xc8402f, 0xf0c25a, 0xfbf1dc, 0xd8a94c]) }, { name: 'Sky blue', c: C([0x5b9ac4, 0xf4d58a, 0xfaf6ea, 0xd8a94c]) }, { name: 'Rose', c: C([0xe58fa2, 0xc6506e, 0xfff4ea, 0xe0b45c]) },
  { name: 'Meadow green', c: C([0x6f9a55, 0xe9c65a, 0xf8f1dc, 0xd8a94c]) }, { name: 'Lavender', c: C([0x9a7cc0, 0xe6b8d2, 0xfbf3f4, 0xdcb45c]) }, { name: 'Midnight', c: C([0x34456f, 0xd9824a, 0xf6e2ac, 0xd8b25c]) }, { name: 'Cream', c: C([0xf3e6c8, 0xc2705a, 0x7fa0a8, 0xcfa24c]) },
];
export const SADDLES = [{ id: 'western', name: 'Western' }, { id: 'english', name: 'English' }, { id: 'royal', name: 'Royal' }];
export const SADDLE_COLOURS = [
  { name: 'Chestnut', c: C([0x93532c, 0xc68a52, 0x5e3219, 0xdcb45c]) }, { name: 'Black and silver', c: C([0x34303a, 0x5d5663, 0x1f1c24, 0xd3d6dc]) }, { name: 'Honey', c: C([0xc88a45, 0xecc98c, 0x8a5626, 0xe0b85e]) }, { name: 'Rose', c: C([0xc9647c, 0xf3c3cb, 0x8f3c55, 0xe8c06a]) },
  { name: 'Sky', c: C([0x4e80ad, 0xbcdcea, 0x2f587f, 0xe6d9b0]) }, { name: 'Violet', c: C([0x7a5aa8, 0xd8c3ec, 0x523a7c, 0xe8c56a]) }, { name: 'Moss', c: C([0x5e7d4d, 0xd4dca4, 0x3c5634, 0xdcb45c]) },
];

// ---------------------------------------------------------------- pieces of a mesh
export class Make {
  constructor() { this.p = []; this.n = []; this.u = []; this.m = []; this.b = []; this.i = []; }
  // a sheet: at(u, v) is a point; ref(p) is roughly the way it should face; loop: the first and last columns meet
  sheet(nu, nv, at, mat, { ref = () => V(0, 1, 0), uv, bone = () => [0, 0, 0], loop } = {}) {
    const o = this.p.length / 3, W = nu + 1, Q = [], N = [], T = [], a = V(), b = V(), c = V(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { Q.push(at(i / nu, j / nv)); N.push(V()); }
    const tri = (x, y, z) => { a.subVectors(Q[y], Q[x]); b.subVectors(Q[z], Q[x]); c.crossVectors(a, b); if (c.lengthSq() < 1e-16) return; N[x].add(c); N[y].add(c); N[z].add(c); T.push([x, y, z]); };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * W + i; tri(k, k + 1, k + W); tri(k + 1, k + W + 1, k + W); }
    if (loop) for (let j = 0; j <= nv; j++) { const x = N[j * W], y = N[j * W + nu]; x.add(y); y.copy(x); }
    let face = 0; Q.forEach((q, i) => { face += N[i].dot(ref(q)); }); const s = face < 0 ? -1 : 1;
    Q.forEach((q, i) => { const m = N[i].normalize().multiplyScalar(s), e = i % W / nu, f = Math.floor(i / W) / nv; this.p.push(q.x, q.y, q.z); this.n.push(m.x, m.y, m.z); this.u.push(...(uv ? uv(e, f, q) : [q.x, q.y])); this.m.push(typeof mat === 'function' ? mat(e, f) : mat); this.b.push(...bone(q, e, f)); });
    for (const t of T) { if (s < 0) t.reverse(); this.i.push(o + t[0], o + t[1], o + t[2]); } return this;
  }
  // a cord along points; r may change on the way; bone(q, t)
  cord(pts, r, mat, { seg = 6, bone, flat = 1, up } = {}) {
    const n = pts.length - 1, R = typeof r === 'function' ? r : () => r, F = pts.map((p, i) => { const t = V().subVectors(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)]).normalize(), u = up ? up(i / n) : Math.abs(t.y) < .9 ? V(0, 1, 0) : V(1, 0, 0), a = V().crossVectors(u, t).normalize(); return { a, b: V().crossVectors(t, a) }; });
    const c = V(); return this.sheet(seg, n, (u, v) => { const i = Math.round(v * n), a = u * TAU, k = R(v); return pts[i].clone().addScaledVector(F[i].a, Math.cos(a) * k * flat).addScaledVector(F[i].b, Math.sin(a) * k); }, mat, { loop: 1, ref: q => { let d = 9, best = pts[0]; for (const p of pts) { const e = p.distanceToSquared(q); if (e < d) { d = e; best = p; } } return c.subVectors(q, best); }, bone: bone ? (q, e, f) => bone(f) : undefined });
  }
  // a strap: points on a surface with the way out of it, a width and a thickness
  strap(pts, outs, w, th, mat, o = {}) {
    const n = pts.length - 1, S = [[-1, 0], [-.92, .85], [0, 1], [.92, .85], [1, 0]]; return this.sheet(4, n, (u, v) => { const i = Math.round(v * n), t = V().subVectors(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)]).normalize(), s = V().crossVectors(t, outs[i]).normalize(), [a, b] = S[Math.round(u * 4)]; return pts[i].clone().addScaledVector(s, a * w * .5).addScaledVector(outs[i], b * th); }, mat, { ref: (() => { let k = 0; return () => outs[Math.min(n, Math.floor(k++ / 5))]; })(), bone: o.bone ? (q, e, f) => o.bone(f) : undefined, uv: (e, f) => [e * w, f] });
  }
  ball(c, r, mat, { sy = 1, bone } = {}) { return this.sheet(12, 8, (u, v) => { const a = u * TAU, b = v * Math.PI; return V(c.x + Math.sin(b) * Math.cos(a) * r, c.y + Math.cos(b) * r * sy, c.z + Math.sin(b) * Math.sin(a) * r); }, mat, { loop: 1, ref: q => q.clone().sub(c), bone: bone ? () => bone : undefined }); }
  // a turned shape: rings [along, radius] about a leaning axis
  turned(c, axis, rings, mat, seg = 16) { const z = axis.clone().normalize(), x = V().crossVectors(z, V(0, 0, 1)).normalize(), y = V().crossVectors(z, x), n = rings.length - 1; return this.sheet(seg, n, (u, v) => { const [h, r] = rings[Math.round(v * n)], a = u * TAU; return c.clone().addScaledVector(z, h).addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r); }, mat, { loop: 1, ref: q => { const d = q.clone().sub(c); return d.addScaledVector(z, -d.dot(z) * .6); } }); }
  done() { const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('aUv', f(this.u, 2)); g.setAttribute('aMat', f(this.m, 1)); g.setAttribute('aBw', f(this.b, 3)); g.setIndex(this.i); g.computeBoundingBox(); return g; }
}

// ---------------------------------------------------------------- the tailor's measure
// on(x, s, off): the point `off` above the skin, x along the back and s metres down one side (minus: down the other)
export function measure(g) {
  const f = g.noLegs, x0 = -.62, dx = .024, nx = 50, ds = .024, ns = 46, P = [], N = [], top = g.S.N0[1] + .4;
  for (let i = 0; i <= nx; i++) {
    const p = V(x0 + i * dx, top, 0); for (let k = 0; k < 60; k++) { const d = f(p.x, p.y, 0); if (d < .0008) break; p.y -= d * .8; } const col = [], cn = [];
    for (let j = 0; j <= ns; j++) { const m = grad(f, p, .012); if (j === 0) m.z = 0; m.normalize(); col.push(p.clone()); cn.push(m); const l = Math.hypot(m.y, m.z) || 1; p.y += -m.z / l * ds; p.z += m.y / l * ds; for (let k = 0; k < 3; k++) { const q = grad(f, p, .012), d = f(p.x, p.y, p.z); p.y -= q.y * d; p.z -= q.z * d; } if (p.z < 0) p.z = 0; }
    P.push(col); N.push(cn);
  }
  const look = (T, x, s, out) => { const a = clamp((x - x0) / dx, 0, nx - .001), b = clamp(Math.abs(s) / ds, 0, ns - .001), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j; out.set(0, 0, 0).addScaledVector(T[i][j], (1 - u) * (1 - v)).addScaledVector(T[i + 1][j], u * (1 - v)).addScaledVector(T[i][j + 1], (1 - u) * v).addScaledVector(T[i + 1][j + 1], u * v); if (s < 0) out.z = -out.z; return out; };
  const n = V(), way = (x, s) => look(N, x, s, V()).normalize(), on = (x, s, off = 0) => look(P, x, s, V()).addScaledVector(look(N, x, s, n).normalize(), off); let half = ns * ds; for (let j = 1; j <= ns; j++) if (P[32][j].z <= 1e-4) { half = j * ds; break; }
  return { on, way, half, g };
}

// ---------------------------------------------------------------- blankets
const loopOf = (pts, n = 120) => { const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), true, 'centripetal'), a = c.getSpacedPoints(n); return a.map(p => [p.x, p.y]); };
const both = side => loopOf([...side, ...side.slice(1, -1).reverse().map(([x, s]) => [x, -s])]);
const CUTS = {
  square: () => both([[-.42, 0], [-.42, .20], [-.415, .40], [-.38, .475], [-.24, .485], [.06, .485], [.20, .475], [.235, .40], [.24, .20], [.24, 0]]),
  round: () => both([[-.41, 0], [-.41, .20], [-.37, .39], [-.24, .50], [-.06, .53], [.12, .49], [.22, .36], [.25, .18], [.25, 0]]),
  swallow: () => both([[-.35, 0], [-.37, .20], [-.40, .40], [-.45, .565], [-.36, .555], [-.16, .47], [.06, .50], [.19, .47], [.25, .32], [.24, .15], [.22, 0]]),
  scallop: () => { const base = both([[-.41, 0], [-.41, .20], [-.37, .38], [-.24, .48], [-.06, .51], [.12, .47], [.22, .35], [.25, .18], [.25, 0]]), n = base.length - 1; return base.map(([x, s], i) => { const k = .955 + .075 * Math.pow(Math.abs(Math.sin(i / n * Math.PI * 22)), .7); return [-.08 + (x + .08) * k, s * k]; }); },
};
export function padMesh(M, cut) {
  const m = new Make(), O = CUTS[cut](), n = O.length - 1, cx = -.08, at = (i, r, off) => { const [x, s] = O[i % n]; return M.on(cx + (x - cx) * r, s * r, off); }, out = q => { const y = q.y - 1.0; return V(0, y, q.z * 1.4); }, R = 13;
  m.sheet(n, R, (u, v) => at(Math.round(u * n), Math.max(.002, v * .93), .024), 4, { loop: 1, ref: out, uv: (e, f) => { const [x, s] = O[Math.round(e * n) % n], r = f * .93; return [cx + (x - cx) * r, s * r]; } });
  m.sheet(n, 6, (u, v) => at(Math.round(u * n), .93 + .07 * Math.min(1, v * 1.25), v < .8 ? .026 + .006 * Math.sin(v / .8 * Math.PI) : lerp(.026, .002, (v - .8) / .2)), 2, { loop: 1, ref: out }); // the binding
  if (cut === 'square') for (const sd of [1, -1]) for (let i = 0; i < 33; i++) { const x = lerp(-.385, .205, i / 32), s0 = .475, L = .072 + .010 * Math.sin(i * 2.3); m.sheet(4, 5, (u, v) => { const w = .0085 * (v < .16 ? .6 + v * 2.5 : 1 - .45 * v), a = u * Math.PI; return M.on(x + Math.cos(a) * w + .006 * Math.sin(i * 1.7) * v, sd * (s0 + v * L), .010 + Math.sin(a) * .010); }, i % 2 ? 2 : 1, { ref: q => V(0, 0, q.z) }); } // a fringe of tassels
  return m.done();
}

// ---------------------------------------------------------------- saddles
// a flat shape cut from leather and laid on: outline in (x, s), r from the middle
function panel(m, M, side, mid, off, mat, { stitch = 5, thick = .016, edge = 0 } = {}) {
  const O = loopOf(side, 72), n = O.length - 1, at = (i, r, o) => { const [x, s] = O[i % n]; return M.on(mid[0] + (x - mid[0]) * r, mid[1] + (s - mid[1]) * r, o); }, sg = Math.sign(mid[1]);
  const ref = sg ? q => V(0, .3, q.z) : q => V(0, q.y - 1.0, q.z * 1.4);
  m.sheet(n, 9, (u, v) => { const i = Math.round(u * n); return v < .85 ? at(i, Math.max(.002, v / .85), off + thick) : at(i, 1.0 + .012 * Math.sin((v - .85) / .15 * Math.PI), lerp(off + thick, off - .012, (v - .85) / .15)); }, mat, { loop: 1, ref });
  if (edge) m.cord(O.slice(0, n).concat([O[0]]).map((_, i) => at(i, 1, off + thick * .7)), edge, 3, { seg: 6 });
  if (stitch != null) for (const r of [.90]) m.cord(O.map((_, i) => at(i, r, off + thick + .001)), .0036, stitch, { seg: 4 });
}
const mirror = side => side.map(([x, s]) => [x, -s]);
// the seat. H(u): how high it stands along its length, u from the back (0) to the front (1); W(u): half its width
function seat(m, M, xb, xf, H, W, base, mat, rim, rimR = .012) {
  const at = (u, v) => { const s = v * W(u), k = Math.abs(v), b = Math.sqrt(Math.max(0, 1 - Math.pow(k, 2.6))); return M.on(lerp(xb, xf, u) - .035 * smooth(.16, 0, u) * H(u) / .12, s, base + H(u) * b * (1 - .10 * k)); };
  m.sheet(22, 30, (u, v) => { const e = smooth(0, .08, v) * smooth(1, .95, v); const p = at(v, u * 2 - 1), q = M.on(lerp(xb, xf, v), (u * 2 - 1) * W(v), base - .01); return q.lerp(p, Math.pow(e, .5)); }, mat, { ref: q => V(0, 1, q.z * 2) });
  if (rim != null) for (const [u, r] of [[.075, rimR], [.955, rimR * .85]]) m.cord(Array.from({ length: 25 }, (_, i) => at(u, (i / 24 * 2 - 1) * .985)), r, rim, { seg: 8 });
  return at;
}
function girth(m, M, x, w, mat, top = .40) { // under the belly from one side to the other
  const n = 44, span = M.half * 2 - top * 2, pts = [], outs = []; for (let i = 0; i <= n; i++) { const s = top + span * i / n, k = s <= M.half ? s : s - M.half * 2; pts.push(M.on(x, k, .006)); outs.push(M.way(x, k)); } m.strap(pts, outs, w, .013, mat);
  for (const s of [1, -1]) for (const o of [-.018, .018]) { const c = M.on(x + o, s * (top + .02), .024), a = M.way(x, s * (top + .02)); buckle(m, c, a, .016); }
}
function buckle(m, c, out, r) { const t = V(0, 1, 0).addScaledVector(out, -out.y).normalize(), s = V().crossVectors(out, t); m.cord(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * TAU, q = Math.pow(Math.abs(Math.cos(a)), .5) * Math.sign(Math.cos(a)), z = Math.pow(Math.abs(Math.sin(a)), .5) * Math.sign(Math.sin(a)); return c.clone().addScaledVector(s, q * r).addScaledVector(t, z * r * 1.15); }), .0042, 3, { seg: 5 }); }
function stirrups(m, M, x, from, to, kind, off) {
  for (const sd of [1, -1]) {
    const pts = [], outs = [], n = 14; for (let i = 0; i <= n; i++) { const s = lerp(from, to, i / n) * sd; pts.push(M.on(x, s, off)); outs.push(M.way(x, s)); }
    const e = pts[n].clone(), o = V(0, 0, sd), drop = kind === 'western' ? .070 : .055; for (let i = 1; i <= 4; i++) { pts.push(V(e.x, e.y - drop * i / 4, e.z + sd * .004 * i / 4)); outs.push(o); }
    m.strap(pts, outs, kind === 'western' ? .050 : .028, .010, 0); const c = pts[pts.length - 1].clone();
    if (kind === 'western') { const w = .062, h = .115; m.cord(Array.from({ length: 21 }, (_, i) => { const t = i / 20, a = Math.PI * (t * 1.0), y = -h + h * 1.0 * Math.sin(a) * .999; return V(c.x - Math.cos(a) * w, c.y + y, c.z); }), .013, 0, { seg: 7, flat: 1.9, up: () => V(1, 0, .001) }); m.cord([V(c.x - w * 1.06, c.y - h, c.z), V(c.x, c.y - h - .008, c.z), V(c.x + w * 1.06, c.y - h, c.z)], .015, 2, { seg: 7, flat: 2.4, up: () => V(0, 1, 0) }); }
    else { const w = .050, h = .105; m.cord(Array.from({ length: 23 }, (_, i) => { const a = lerp(-.62, Math.PI + .62, i / 22); return V(c.x - Math.cos(a) * w * (1 - .35 * smooth(.6, 1, Math.sin(a))), c.y - h * .62 + Math.sin(a) * h * .62, c.z + sd * .004); }), .0072, 3, { seg: 7 }); m.cord([V(c.x - w * .92, c.y - h * .98, c.z), V(c.x + w * .92, c.y - h * .98, c.z)], .0105, 3, { seg: 7, flat: 1.8 }); }
  }
}
export function saddleMesh(M, kind) {
  const m = new Make(), bump = (u, a, w) => Math.exp(-(((u - a) / w) ** 2));
  if (kind === 'western') {
    girth(m, M, .115, .072, 1); panel(m, M, both([[-.385, 0], [-.385, .15], [-.355, .255], [-.24, .285], [-.02, .275], [.13, .265], [.20, .20], [.215, .08], [.21, 0]]), [-.08, 0], .034, 0, { thick: .018 });
    for (const s of [1, -1]) { const F = [[-.055, .20], [-.090, .36], [-.120, .50], [-.075, .565], [.045, .565], [.105, .50], [.085, .34], [.065, .20]]; panel(m, M, s > 0 ? F : mirror(F), [-.005, .40 * s], .054, 0, { thick: .012 }); }
    const at = seat(m, M, -.285, .150, u => .034 + .112 * bump(u, .055, .16) + .056 * bump(u, .93, .15), u => lerp(.158, .098, smooth(0, .5, u)) + .030 * smooth(.62, .95, u), .050, 1, 0, .014);
    { const c = at(.93, 0); m.turned(c.clone().add(V(-.006, -.02, 0)), V(.30, 1, 0), [[0, .036], [.022, .025], [.050, .019], [.076, .020], [.086, .030], [.092, .043], [.102, .046], [.110, .041], [.115, .022], [.116, .0005]], 0, 18); m.turned(c.clone().add(V(.028, .090, 0)), V(.30, 1, 0), [[-.004, .0435], [0, .047], [.004, .0435]], 3, 18); }
    { const a = M.on(-.345, 0, .078), n = 13; m.cord(Array.from({ length: n + 1 }, (_, i) => { const s = (i / n * 2 - 1) * .205; return M.on(-.345, s, .078); }), t => .036 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 9)), .5) + .0005, 2, { seg: 12 }); for (const s of [-.12, .12]) m.cord(Array.from({ length: 13 }, (_, i) => { const w = i / 12 * TAU, c = M.on(-.345, s, .078), o = M.way(-.345, s); return c.clone().addScaledVector(o, Math.cos(w) * .040).add(V(Math.sin(w) * .040, 0, 0)); }), .0075, 0, { seg: 6 }); } // a rolled blanket behind the seat
    for (const s of [1, -1]) for (const [x, y] of [[.150, .215], [-.325, .215]]) { m.ball(M.on(x, y * s, .058), .017, 3, { sy: 1 }); for (const k of [-1, 1]) { const p = Array.from({ length: 6 }, (_, i) => M.on(x + k * (.006 + .008 * i / 5), (y + .012 + .125 * i / 5) * s, .058)); m.cord(p, .0042, 1, { seg: 5 }); } } // silver, with strings of leather
    stirrups(m, M, -.010, .50, .60, 'western', .074);
  } else if (kind === 'english') {
    girth(m, M, .085, .060, 1); for (const s of [1, -1]) { const F = [[-.135, .055], [-.165, .20], [-.120, .37], [-.050, .485], [.080, .525], [.190, .475], [.225, .345], [.185, .19], [.130, .055]]; panel(m, M, s > 0 ? F : mirror(F), [.02, .28 * s], .032, 0, { thick: .014 }); const K = [[.105, .16], [.140, .24], [.172, .34], [.160, .42], [.128, .40], [.112, .30], [.085, .20]]; panel(m, M, s > 0 ? K : mirror(K), [.128, .29 * s], .047, 0, { thick: .016, stitch: null }); }
    seat(m, M, -.300, .135, u => .030 + .064 * bump(u, .06, .20) + .034 * bump(u, .93, .16), u => lerp(.150, .072, smooth(0, .62, u)) + .022 * smooth(.7, 1, u), .044, 1, 0, .010);
    for (const s of [1, -1]) { const F = [[-.065, .085], [-.075, .165], [-.030, .215], [.050, .215], [.100, .165], [.095, .085]]; panel(m, M, s > 0 ? F : mirror(F), [.012, .150 * s], .050, 0, { thick: .010 }); m.ball(M.on(.118, .070 * s, .064), .010, 3); }
    stirrups(m, M, .020, .215, .54, 'english', .056);
  } else {
    girth(m, M, .100, .066, 1); const base = both([[-.385, 0], [-.385, .16], [-.345, .29], [-.22, .36], [-.06, .385], [.10, .355], [.195, .27], [.215, .13], [.21, 0]]), O = base.filter((_, i) => i % 2 === 0).map(([x, s], i, a) => { const k = .965 + .060 * Math.pow(Math.abs(Math.sin(i / (a.length - 1) * Math.PI * 12)), .8); return [-.08 + (x + .08) * k, s * k]; }); O.pop();
    panel(m, M, O, [-.08, 0], .034, 0, { thick: .018, edge: .0085, stitch: 3 });
    const at = seat(m, M, -.290, .150, u => .034 + .112 * bump(u, .06, .17) + .078 * bump(u, .94, .15), u => lerp(.150, .088, smooth(0, .5, u)) + .020 * smooth(.62, .95, u), .050, 1, 3, .013);
    for (let i = 0; i < 4; i++) for (const v of [-.42, .42]) m.ball(at(.30 + .14 * i, v), .0085, 3); // buttons
    m.ball(at(.955, 0).add(V(.004, .020, 0)), .024, 3); m.ball(at(.955, 0).add(V(.006, .052, 0)), .0125, 2); m.ball(at(.075, 0).add(V(-.008, .020, 0)), .019, 3);
    for (const s of [1, -1]) for (let i = 0; i < 7; i++) { const x = lerp(-.33, .165, i / 6), y = .395 - .055 * Math.pow(Math.abs(i / 6 * 2 - 1), 2.2) - (i === 0 || i === 6 ? .035 : 0); m.ball(M.on(x, y * s, .036), .0115, 3); m.cord(Array.from({ length: 6 }, (_, k) => M.on(x, (y + .008 + .062 * k / 5) * s, .032)), t => .0055 + .0085 * t, 2, { seg: 7 }); } // gold beads and tassels
    stirrups(m, M, -.005, .30, .58, 'royal', .060);
  }
  return m.done();
}

// ---------------------------------------------------------------- the bridle, and reins to the saddle
export function bridleMesh(M, kind) {
  const g = M.g, { S, noLegs: f } = g, m = new Make(), head = [B.head, B.head, 0], hb = () => head, hp = (s, k, z = 0) => V(...S.hp(s, k, z));
  const lay = (p, off = .004) => { for (let i = 0; i < 14; i++) { const d = f(p.x, p.y, p.z) - off; if (Math.abs(d) < .0006) break; p.addScaledVector(grad(f, p, .006), -d); } return p; }, drape = (pts, n, w, th, mat) => { const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), P = c.getSpacedPoints(n).map(p => lay(p)), N = P.map(p => grad(f, p, .008)); m.strap(P, N, w, th, mat, { bone: hb }); return P; };
  const ring = (s, w, th, mat) => { const c = hp(s, -.028), n = 40, P = [], N = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, p = c.clone().add(V(S.up[0] * Math.cos(a), S.up[1] * Math.cos(a), Math.sin(a)).multiplyScalar(.12 * S.h)); lay(p); P.push(p); } for (const p of P) N.push(grad(f, p, .008)); m.strap(P, N, w, th, mat, { bone: hb }); };
  ring(.385, .024, .0085, 0); if (kind !== 'western') ring(.435, .014, .0065, 2);
  for (const s of [1, -1]) {
    drape([hp(.385, -.040, .072 * s), hp(.30, -.050, .080 * s), hp(.20, -.066, .090 * s), hp(.09, -.050, .096 * s), hp(.018, .010, .088 * s)], 18, .019, .0075, 0);
    m.ball(lay(hp(.385, -.040, .080 * s), .010), .0125, 3, { bone: head }); m.ball(lay(hp(.030, .012, .092 * s), .010), .0125, 3, { bone: head });
    m.cord(Array.from({ length: 15 }, (_, i) => { const a = i / 14 * TAU, c = lay(hp(.400, -.066, .078 * s), .012); return c.add(V(S.ax[0] * Math.cos(a) + S.up[0] * Math.sin(a), S.ax[1] * Math.cos(a) + S.up[1] * Math.sin(a), 0).multiplyScalar(.021)); }), .0042, 3, { seg: 6, bone: hb });
  }
  drape([hp(.022, .008, .090), hp(.030, .070, .068), hp(.045, .105, 0), hp(.030, .070, -.068), hp(.022, .008, -.090)], 24, .019, .0075, kind === 'royal' ? 3 : 1); // across the brow
  drape([hp(.018, .006, .090), hp(-.040, .052, .070), hp(-.085, .070, 0), hp(-.040, .052, -.070), hp(.018, .006, -.090)], 24, .019, .0075, 0); // behind the ears
  if (kind === 'royal') { m.ball(lay(hp(.055, .110, 0), .014), .015, 3, { bone: head }); m.ball(lay(hp(.082, .108, 0), .010), .009, 2, { bone: head }); }
  // the reins hang from the bit, along the neck, and rest on the front of the saddle
  const top = M.on(.135, 0, .100), { N0, N1, N2 } = S; for (const s of [1, -1]) {
    const c = new THREE.CatmullRomCurve3([lay(hp(.402, -.078, .078 * s), .012), V(lerp(N2[0], S.hp(.4, 0)[0], .45), S.hp(.35, -.12)[1] - .06, .12 * s), V(N1[0] + .06, N1[1] - .10, .150 * s), V(N0[0] - .02, N0[1] + .10, .180 * s), V(.27, top.y - .05, .110 * s), V(.17, top.y + .004, .045 * s), top.clone().add(V(0, .006, 0))], false, 'centripetal');
    const n = 46, P = c.getSpacedPoints(n).map((p, i) => { const t = i / n; if (t > .12) for (let k = 0; k < 8; k++) { const d = f(p.x, p.y, p.z); if (d > .014) break; p.addScaledVector(grad(f, p, .01), .014 - d); } return p; }), K = [[0, B.head], [.22, B.neck2], [.46, B.neck], [.72, B.body], [1, B.body]];
    m.cord(P, .0068, 0, { seg: 6, flat: 1.5, bone: t => { for (let i = 0; i < 4; i++) if (t <= K[i + 1][0]) return [K[i][1], K[i + 1][1], smooth(0, 1, (t - K[i][0]) / (K[i + 1][0] - K[i][0]))]; return [0, 0, 0]; } });
  }
  return m.done();
}

// ---------------------------------------------------------------- putting it on
export class Tack {
  constructor(horse) {
    this.h = horse; this.M = measure(horse.g); this.cache = new Map(); this.on = {}; const flat = c => c.map(k => new THREE.Vector3(...k));
    for (const k of ['pad', 'saddle', 'bridle']) { const u = { uB: horse.u.uB, uBreath: horse.u.uBreath, uCol: { value: flat(SADDLE_COLOURS[0].c) }, uPat: { value: 0 }, uIn: { value: 1 }, uDrop: { value: 0 }, uShow: { value: 0 } }, a = new THREE.Mesh(new THREE.BufferGeometry(), wearMat(u)), b = new THREE.Mesh(a.geometry, wearShadowMat(u)); a.frustumCulled = b.frustumCulled = false; a.visible = b.visible = false; horse.scene.add(a); horse.shadow.add(b); this.on[k] = { u, a, b, id: null, t: 9, off: false }; }
  }
  geo(kind, id) { const k = kind + id; let g = this.cache.get(k); if (!g) { g = kind === 'pad' ? padMesh(this.M, PADS.find(p => p.id === id).cut) : kind === 'saddle' ? saddleMesh(this.M, id) : bridleMesh(this.M, id); this.cache.set(k, g); } return g; }
  // id: which one, or null to take it off. quick: without the fuss
  wear(kind, id, colour, quick) {
    const o = this.on[kind], had = o.id; if (id == null) { if (had == null) return; o.off = true; o.id = null; o.t = quick ? 9 : 0; }
    else { const g = this.geo(kind, id); o.a.geometry = o.b.geometry = g; o.a.visible = o.b.visible = true; o.off = false; if (kind === 'pad') o.u.uPat.value = PADS.find(p => p.id === id).pat; const C = (kind === 'pad' ? PAD_COLOURS : SADDLE_COLOURS)[colour].c; C.forEach((c, i) => o.u.uCol.value[i].set(...c)); if (had !== id) o.t = quick ? 9 : 0; o.id = id; o.colour = colour; }
    if (kind === 'saddle') this.wear('bridle', id, colour, quick); this.step(0);
  }
  // it comes down from a little above, settles, and the horse gives under it. Returns true at the moment it lands.
  step(dt) {
    let landed = false; const all = clamp((this.h.u.uShow.value - .16) / .84); for (const k in this.on) { // all: how much of the horse itself is there; what it wears goes a little before it, and comes a little after
      const o = this.on[k], was = o.t; o.t += dt; if (o.off) { const a = smooth(0, .45, o.t); o.u.uShow.value = (1 - a) * all; o.u.uDrop.value = k === 'bridle' ? 0 : a * .5; if (o.t > .45) o.a.visible = o.b.visible = false; continue; } if (o.id == null) continue;
      const a = clamp(o.t / .62), y = 1 - a * a, bounce = o.t > .62 ? Math.exp(-(o.t - .62) * 7) * Math.abs(Math.sin((o.t - .62) * 13)) * .055 : 0; o.u.uDrop.value = k === 'bridle' ? 0 : a < 1 ? y * .95 : bounce; o.u.uShow.value = all * (k === 'bridle' ? smooth(.45, 1.15, o.t) : smooth(0, .28, o.t)); if (was < .62 && o.t >= .62 && k !== 'bridle') landed = k;
    } return landed;
  }
}
