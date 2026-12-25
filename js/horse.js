// The horses. Each is sculpted from soft shapes that melt into one another (a signed distance field), skinned with small
// triangles, and given a skeleton, so that it can breathe, look round, shake itself and walk.
// Sculpting is in metres, x towards the nose, y up, z to its side; `size` turns that into the size of the painting.
import * as THREE from 'three';
import { V, rng, clamp, lerp, smooth, noise3, fbm2, hex, mixc, jitter } from './util.js';

// ---------------------------------------------------------------- the skeleton
export const BONES = ['body', 'neck', 'neck2', 'head', 'earL', 'earR',
  'armL', 'kneeL', 'foreL', 'armR', 'kneeR', 'foreR',
  'thighL', 'gaskinL', 'hockL', 'hindL', 'thighR', 'gaskinR', 'hockR', 'hindR',
  'tail', 'tail2', 'tail3', 'lidL', 'lidR', 'jaw'];
export const NB = BONES.length, B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const PARENT = { neck: 'body', neck2: 'neck', head: 'neck2', earL: 'head', earR: 'head', armL: 'body', kneeL: 'armL', foreL: 'kneeL', armR: 'body', kneeR: 'armR', foreR: 'kneeR', thighL: 'body', gaskinL: 'thighL', hockL: 'gaskinL', hindL: 'hockL', thighR: 'body', gaskinR: 'thighR', hockR: 'gaskinR', hindR: 'hockR', tail: 'body', tail2: 'tail', tail3: 'tail2', lidL: 'head', lidR: 'head', jaw: 'head' };
export const STATE_W = 128, HP = 8; // cells to a row of the state picture; points to a hair

// ---------------------------------------------------------------- three kinds of horse
// leg: how long in the leg; girth, neck, bone: how stout; head: how big; arch: how proudly the neck is carried; dish: the hollow of the face
const GOLD = { coat: hex(0xc98a3e), deep: hex(0x9c5f28), pale: hex(0xf0cf92), mane: [hex(0xf6e6c0), hex(0xe9cf98), hex(0xfbf2da), hex(0xd8b478)], points: null, skin: hex(0x6b4a42), hoof: hex(0x8d7660), white: hex(0xfaf3e4), eye: hex(0x3a1d10) };
const SILVER = { coat: hex(0xb3b7c1), deep: hex(0x7a8296), pale: hex(0xeceaea), mane: [hex(0x7e879c), hex(0xa9b0c0), hex(0xe4e6ea), hex(0x626b82)], points: hex(0x5b6274), skin: hex(0x4a4c5a), hoof: hex(0x585a64), white: hex(0xf6f4f0), eye: hex(0x201a1e) };
const COCOA = { coat: hex(0x7a4228), deep: hex(0x4a2519), pale: hex(0xb06a40), mane: [hex(0x3a2420), hex(0x553228), hex(0x2c1b1b), hex(0x6d4433)], points: null, skin: hex(0x57413e), hoof: hex(0x9a846c), white: hex(0xfbf4e8), eye: hex(0x2a140c) };
export const BREEDS = {
  pony: { size: 2.02, leg: .80, girth: 1.10, neck: 1.17, neckLen: .86, bone: 1.20, head: 1.24, arch: .03, dish: .3, hoof: 1.08, tail: 1.0, carry: 0, pal: GOLD, socks: [.17, 0, .22, .17], blaze: 'star', mane: { n: 620, len: .40, wave: .5, thick: 1.15, fore: 110 }, tailN: 420, feather: 0, seed: 3 },
  arabian: { size: 1.86, leg: 1.05, girth: .93, neck: .94, neckLen: 1.06, bone: .96, head: 1.06, arch: .10, dish: 1, hoof: .95, tail: 1.06, carry: .55, pal: SILVER, socks: [0, 0, 0, 0], blaze: 'none', mane: { n: 560, len: .50, wave: 1, thick: 1, fore: 90 }, tailN: 460, feather: 0, seed: 7, dapple: 1 },
  draft: { size: 1.98, leg: .98, girth: 1.17, neck: 1.24, neckLen: .98, bone: 1.42, head: 1.15, arch: .07, dish: -.6, hoof: 1.38, tail: .94, carry: 0, pal: COCOA, socks: [.46, .46, .52, .52], blaze: 'wide', mane: { n: 640, len: .52, wave: .8, thick: 1.15, fore: 110 }, tailN: 440, feather: 90, seed: 11, patches: 1 },
};

// ---------------------------------------------------------------- the sculpture
function sculpt(b) {
  const P = [], g = b.girth, bn = b.bone, top = .95 * b.leg, Y = y => y < .95 ? y * b.leg : top + (y - .95), C = Y(1.16); // C: the middle of the barrel
  const Yb = y => C + (Y(y) - C) * lerp(1, g, .75), zb = g;
  const ell = (bone, x, y, z, rx, ry, rz, k, a = 0) => P.push({ t: 1, bone, x, y, z, rx, ry, rz, c: Math.cos(a), s: Math.sin(a), k });
  const cap = (bone, p, q, ra, rb, kz, k) => P.push({ t: 0, bone, x: p[0], y: p[1], z: p[2] || 0, dx: q[0] - p[0], dy: q[1] - p[1], dz: (q[2] || 0) - (p[2] || 0), ra, rb, kz, k, l2: 1 / Math.max(1e-9, (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + ((q[2] || 0) - (p[2] || 0)) ** 2) });
  const sides = f => f('L');
  // the trunk
  ell('body', .08, Yb(1.15), 0, .56, .355 * g, .272 * zb, .02); ell('body', .40, Yb(1.17), 0, .32, .36 * g, .228 * zb, .10); ell('body', .575, Yb(1.10), 0, .17, .21 * g, .165 * zb, .10);
  ell('body', .02, Yb(1.01), 0, .46, .235 * g, .235 * zb, .08); ell('body', -.26, Yb(1.20), 0, .36, .265 * g, .232 * zb, .10); cap('body', [.47, Yb(1.475)], [.16, Yb(1.435)], .070, .075, .8, .10);
  ell('body', -.46, Yb(1.385), 0, .25, .125 * g, .150 * zb, .09); ell('body', -.52, Yb(1.24), .095 * zb, .285, .27 * g, .165 * zb, .07); ell('body', -.665, Yb(1.13), .105 * zb, .155, .235 * g, .125 * zb, .07);
  cap('tail', [-.74, Yb(1.395)], [-.875, Yb(1.325) + b.carry * .06], .056, .034, 1, .05);
  // shoulder and breast
  ell('body', .455, Yb(1.23), .135 * zb, .125, .27 * g, .090 * zb, .07, -.42); ell('body', .60, Yb(1.07), .100 * zb, .095, .11, .080, .06);
  // forelegs
  const fz = .148 * lerp(1, zb, .8), hz = .140 * lerp(1, zb, .8), R = r => r * bn, thick = r => r * lerp(1, bn, .6);
  cap('armL', [.425, Y(1.00), fz], [.432, Y(.555), fz * .97], thick(.096), R(.050), .92, .06); ell('armL', .365, Y(.945), fz, .070, .080, .055, .05); ell('armL', .465, Y(.83), fz * 1.03, thick(.060), .13, thick(.052), .04);
  ell('kneeL', .437, Y(.505), fz * .96, R(.050), R(.060), R(.047), .035); cap('kneeL', [.430, Y(.48), fz * .96], [.424, Y(.20), fz * .95], R(.036), R(.033), .92, .025); cap('kneeL', [.402, Y(.45), fz * .95], [.396, Y(.20), fz * .95], R(.021), R(.022), .8, .02);
  ell('kneeL', .418, Y(.168), fz * .95, R(.044), R(.046), R(.041), .03); cap('foreL', [.424, Y(.155), fz * .95], [.470, .078 * b.leg, fz * .95], R(.036), R(.038), 1, .03);
  const hoof = (bone, x, z, k) => { const h = b.hoof; P.push({ t: 2, bone, x, y: 0, z, r0: .068 * h * k, r1: .046 * lerp(1, h, .8) * k, h: .078 * lerp(1, h, .6), lean: .030 * h, k: .012 }); };
  hoof('foreL', .478, fz * .95, 1);
  // hind legs
  ell('thighL', -.495, Y(1.055) + (Yb(1.15) - Y(1.15)), .132 * zb, .195, .265, .110 * zb, .06, .30); ell('thighL', -.355, Y(.945), hz * 1.08, .088, .10, .075, .06);
  cap('gaskinL', [-.43, Y(.93), hz * 1.04], [-.700, Y(.625), hz], thick(.108), R(.048), .72, .06); cap('gaskinL', [-.655, Y(1.00), hz], [-.752, Y(.655), hz], .058, R(.024), .7, .05);
  ell('hockL', -.722, Y(.590), hz, R(.048), R(.066), R(.040), .03); ell('hockL', -.763, Y(.628), hz, R(.026), R(.030), R(.022), .025);
  cap('hockL', [-.722, Y(.56), hz], [-.700, Y(.20), hz], R(.040), R(.035), .88, .025); cap('hockL', [-.752, Y(.54), hz], [-.731, Y(.20), hz], R(.021), R(.022), .8, .02); ell('hockL', -.708, Y(.168), hz, R(.044), R(.046), R(.040), .03);
  cap('hindL', [-.702, Y(.155), hz], [-.655, .078 * b.leg, hz], R(.036), R(.038), 1, .03); hoof('hindL', -.647, hz, .95);

  // the neck, in three stretches, with a crest along the top
  const n = b.neck, nl = b.neckLen, N0 = [.475, Yb(1.27)], N1 = [.475 + .285 * nl, N0[1] + (.325 + b.arch * .8) * nl], N2 = [N1[0] + (.215 + b.arch * .2) * nl, N1[1] + (.265 + b.arch * .1) * nl];
  cap('neck', [N0[0] - .02, N0[1] - .01], N1, .235 * lerp(1, g, .7), .148 * n, .56, .10); cap('neck2', N1, N2, .148 * n, .104 * n, .60, .06);
  cap('neck', [N0[0] - .03, N0[1] + .185 * g], [N1[0] - .115 * n, N1[1] + .112 * n], .050 * n, .040 * n, .8, .09); cap('neck2', [N1[0] - .115 * n, N1[1] + .112 * n + b.arch * .16], [N2[0] - .035, N2[1] + .098 * n], .040 * n, .036 * n, .8, .08);
  // the head, laid along its own axis: s from poll to nose, m out through the forehead
  const h = b.head, H0 = [N2[0] + .045, N2[1] + .035], ha = -.80 - b.arch * 1.1, ax = [Math.cos(ha), Math.sin(ha)], up = [-ax[1], ax[0]];
  const hp = (s, m, z = 0) => [H0[0] + (ax[0] * s + up[0] * m) * h, H0[1] + (ax[1] * s + up[1] * m) * h, z * h];
  const he = (bone, s, m, z, rs, rm, rz, k, a = 0) => { const p = hp(s, m, z); ell(bone, p[0], p[1], p[2], rs * h, rm * h, rz * h, k * h, ha + a); };
  const dish = b.dish * .012;
  he('head', .045, .010, 0, .110, .090, .078, .05); he('head', .175, -.048, .032, .135, .108, .052, .045); cap('head', hp(.09, .024), hp(.33, .012 - dish), .078 * h, .058 * h, .90, .05 * h); cap('head', hp(.33, .012 - dish), hp(.505, .006 + dish * .4), .056 * h, .047 * h, .95, .04 * h);
  cap('head', hp(.20, -.095), hp(.47, -.050), .046 * h, .030 * h, .85, .05 * h); he('head', .535, -.006, 0, .068, .060, .055, .04); he('head', .553, .016, .030, .038, .034, .027, .025); he('jaw', .528, -.062, 0, .050, .031, .038, .022);
  he('head', .195, .040, .062, .055, .026, .022, .03, .10); // the brow
  P.push({ ...sphereCut(hp(.586, .018, .049), .0165 * h, .018), cut: 1 }); P.push({ ...sphereCut(hp(.198, .012, .094), .036 * h, .02), cut: 1 });
  function sphereCut(p, r, k) { return { t: 1, bone: 'head', x: p[0], y: p[1], z: p[2], rx: r, ry: r, rz: r, c: 1, s: 0, k }; }
  for (const p of P) p.b = B[p.bone];
  return { P, hp, ax, up, h, N0, N1, N2, H0, ha, fz, hz, Y, Yb, C, zb, tailAt: [-.80, Yb(1.385)], hoofH: .078 * lerp(1, b.hoof, .6) };
}
// distance to one shape
function one(p, x, y, z) {
  x -= p.x; y -= p.y; z -= p.z;
  if (p.t === 1) { const u = x * p.c + y * p.s, v = -x * p.s + y * p.c, a = u / p.rx, b = v / p.ry, c = z / p.rz, k0 = Math.sqrt(a * a + b * b + c * c), k1 = Math.sqrt((a / p.rx) ** 2 + (b / p.ry) ** 2 + (c / p.rz) ** 2); return k1 < 1e-6 ? -Math.min(p.rx, p.ry, p.rz) : k0 * (k0 - 1) / k1; }
  if (p.t === 0) { const h = clamp((x * p.dx + y * p.dy + z * p.dz) * p.l2), a = x - p.dx * h, b = y - p.dy * h, c = (z - p.dz * h) / p.kz, r = p.ra + (p.rb - p.ra) * h, q = Math.sqrt(a * a + b * b + c * c), g = Math.sqrt(a * a + b * b + (c / p.kz) ** 2); return g < 1e-6 ? -r * p.kz : (q - r) * q / g; }
  { const t = clamp(y / p.h), cx = -p.lean * t, r = p.r0 + (p.r1 - p.r0) * t, q = Math.hypot((x - cx - .006) / 1.08, z) - r, e = Math.max(-y, y - p.h); return q > 0 && e > 0 ? Math.hypot(q, e) : Math.max(q, e); }
}
const EPS = .018, soft = z => Math.sqrt(z * z + EPS * EPS) - EPS * .55; // the two halves meet without a crease
export function field(P) {
  const add = P.filter(p => !p.cut), cut = P.filter(p => p.cut);
  return (x, y, z) => {
    const s = soft(z); let d = 9;
    for (let i = 0; i < add.length; i++) { const p = add[i], e = one(p, x, y, p.z ? s : z), k = p.k, h = k - Math.abs(d - e); d = Math.min(d, e) - (h > 0 ? h * h / (4 * k) : 0); }
    for (const p of cut) { const e = -one(p, x, y, Math.abs(z)), k = p.k, h = k - Math.abs(d - e); d = Math.max(d, e) + (h > 0 ? h * h / (4 * k) : 0); }
    return d;
  };
}
const grad = (f, p, e = .004) => V(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize();

// one half of the skin over a box, as small even triangles; the other half is its mirror image. keep(x, y, z) says which part is wanted
function* net(f, lo, hi, h, keep, out) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil(hi[2] / h) + 2, D = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i, X = i => lo[0] + i * h, Yy = j => lo[1] + j * h, Z = k => (k - .5) * h;
  for (let k = 1; k < nz; k++) { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[at(i, j, k)] = f(X(i), Yy(j), Z(k)); yield; }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[at(i, j, 0)] = D[at(i, j, 1)];
  const id = new Int32Array(nx * ny * nz).fill(-1), P = [], K = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, sx = 0, sy = 0, sz = 0, m = 0; const v = [];
    for (let c = 0; c < 8; c++) { const d = D[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; v.push(d); if (d < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    for (const [a, b] of EDGES) { const da = v[a], db = v[b]; if (da < 0 === db < 0) continue; const t = da / (da - db); sx += lerp(a & 1, b & 1, t); sy += lerp(a >> 1 & 1, b >> 1 & 1, t); sz += lerp(a >> 2, b >> 2, t); n++; }
    const p = V(X(i) + sx / n * h, Yy(j) + sy / n * h, k === 0 ? 0 : Z(k) + sz / n * h); { const g = grad(f, p), d = f(p.x, p.y, p.z); p.addScaledVector(g, -clamp(d, -h, h)); if (k === 0) p.z = 0; } id[at(i, j, k)] = P.length; P.push(p); K.push(k === 0);
  }
  yield;
  const put = new Int32Array(P.length).fill(-1), mir = new Int32Array(P.length).fill(-1), use = i => { if (put[i] < 0) { put[i] = out.p.length; out.p.push(P[i]); mir[i] = K[i] ? put[i] : out.p.length; if (!K[i]) out.p.push(V(P[i].x, P[i].y, -P[i].z)); } };
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const q = P[a], r = P[c]; if (!keep((q.x + r.x) / 2, (q.y + r.y) / 2, (q.z + r.z) / 2)) return; if (flip) [b, d] = [d, b]; [a, b, c, d].forEach(use); out.i.push(put[a], put[b], put[c], put[a], put[c], put[d], mir[a], mir[c], mir[b], mir[a], mir[d], mir[c]); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const d = D[at(i, j, k)] < 0;
    if (d !== D[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !d);
    if (d !== D[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !d);
    if (d !== D[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !d);
  }
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

// ---------------------------------------------------------------- the whole animal
// kind of surface: 0 coat, 1 hoof, 2 eye, 3 inside of the ear, 4 bare skin round nose and mouth
export function* growHorse(b) {
  const S = sculpt(b), f = field(S.P), byBone = Array.from({ length: NB }, (_, i) => S.P.filter(p => p.b === i && !p.cut)), r = rng(b.seed), { hp, h, pal = b.pal } = S;
  const torso = field(S.P.filter(p => p.bone === 'body')), noLegs = field(S.P.filter(p => ['body', 'neck', 'neck2', 'head', 'jaw'].includes(p.bone)));
  // which bones a point follows, and how much
  const RIGHT = { armL: 'armR', kneeL: 'kneeR', foreL: 'foreR', thighL: 'thighR', gaskinL: 'gaskinR', hockL: 'hockR', hindL: 'hindR' }, right = Array.from({ length: NB }, (_, i) => RIGHT[BONES[i]] ? B[RIGHT[BONES[i]]] : i);
  const follow = (x, y, z, only) => {
    const s = soft(z); let d0 = 9, b0 = 0, d1 = 9, b1 = 0;
    for (let i = 0; i < NB; i++) { if (only && !only.includes(i)) continue; let d = 9; for (const p of byBone[i]) d = Math.min(d, one(p, x, y, p.z ? s : z)); if (d < d0) { d1 = d0; b1 = b0; d0 = d; b0 = i; } else if (d < d1) { d1 = d; b1 = i; } }
    const low = b0 > 5 && b0 < 20, w = .5 * Math.exp(-Math.max(0, d1 - d0) / (low ? .022 : .045)); return z < 0 ? [right[b0], right[b1], w] : [b0, b1, w];
  };
  // two finer pieces, head and lower legs, are set into the coarser body where they are hidden from the eye
  const G = { p: [], i: [] }, cutH = p => (p[0] - S.N2[0]) * .62 + (p[1] - S.N2[1]) * -.10 - .02, legY = S.Y(.66), nose = hp(.62, 0), poll = hp(-.1, .1), lowJ = hp(.30, -.17);
  const head = (x, y) => (x - S.N2[0] + .02) * .9 + (y - S.N2[1]) * .15, over = .012;
  yield* net(f, [-1.02, legY - .05, 0], [S.N2[0] + .22, S.N2[1] + .24, 0.0 + .36 * S.zb], .0215, (x, y) => y > legY - over && head(x, y) < over, G);
  yield* net(f, [S.N2[0] - .20, lowJ[1] - .16, 0], [nose[0] + .10, poll[1] + .10, .16 * h], .0105, (x, y) => y > legY && head(x, y) > -over, G);
  yield* net(f, [.27, -.02, 0], [.64, legY + .05, .30 * S.zb], .0125, (x, y) => y < legY + over && y > -.015, G); yield* net(f, [-.90, -.02, 0], [-.42, legY + .05, .30 * S.zb], .0125, (x, y) => y < legY + over && y > -.015, G);

  // ---- skin
  const n = G.p.length, pos = [], nor = [], col = [], bw = [], kind = [], idx = G.i;
  const paintAt = coatOf(b, S, follow);
  for (let i = 0; i < n; i++) { const p = G.p[i], m = grad(f, p, .006), w = follow(p.x, p.y, p.z), c = paintAt(p, m, w[0]); pos.push(p.x, p.y, p.z); nor.push(m.x, m.y, m.z); col.push(...c.c); kind.push(c.k); bw.push(...w); if (i % 700 === 699) yield; }
  const skinN = n;
  // ---- eyes, lids, ears and mouth, made apart
  const add = (nu, nv, fn, c, k, bone, ref) => { const base = pos.length / 3, W = nu + 1, Q = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) Q.push(fn(i / nu, j / nv)); const N = Q.map(() => V()), a = V(), d = V(), e = V(), T = [], tri = (x, y, z) => { a.subVectors(Q[y], Q[x]); d.subVectors(Q[z], Q[x]); e.crossVectors(a, d); N[x].add(e); N[y].add(e); N[z].add(e); T.push([x, y, z]); }; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = j * W + i; tri(o, o + 1, o + W); tri(o + 1, o + W + 1, o + W); } let face = 0; Q.forEach((q, i) => { face += N[i].dot(ref(q)); }); if (face < 0) { N.forEach(m => m.negate()); T.forEach(t => t.reverse()); } T.forEach(t => idx.push(base + t[0], base + t[1], base + t[2])); Q.forEach((q, i) => { const m = N[i].lengthSq() > 1e-18 ? N[i].normalize() : V(0, 1, 0), cc = typeof c === 'function' ? c(i % W / nu, Math.floor(i / W) / nv, q) : c; pos.push(q.x, q.y, q.z); nor.push(m.x, m.y, m.z); col.push(...cc); kind.push(typeof k === 'function' ? k(i % W / nu, Math.floor(i / W) / nv) : k); bw.push(bone, bone, 0); }); };
  const eyeR = .0365 * h, eyes = [], ears = [];
  for (const s of [1, -1]) {
    const e = V(...hp(.198, .012, .0625 * s)), out = V(.36, .12, s).normalize(), fwd = V(S.ax[0], S.ax[1], 0).addScaledVector(out, -(S.ax[0] * out.x + S.ax[1] * out.y)).normalize(), upE = V().crossVectors(out, fwd); if (upE.dot(V(S.up[0], S.up[1], 0)) < 0) upE.negate(); eyes.push({ e, out, fwd, up: upE, s });
    const ball = (u, v, R) => { const a = u * Math.PI * 2, t = v * Math.PI * .62; return e.clone().addScaledVector(out, Math.cos(t) * R).addScaledVector(fwd, Math.sin(t) * Math.cos(a) * R * 1.12).addScaledVector(upE, Math.sin(t) * Math.sin(a) * R); };
    const off = q => q.clone().sub(e); add(20, 10, (u, v) => ball(u, v, eyeR), pal.eye, 2, B.head, off);
    // the upper lid turns down over the ball to close it; the lower lid keeps still
    const lid = (a0, a1, R, w) => (u, v) => { const x = (u - .5) * Math.PI * w, y = lerp(a0, a1, v), k = Math.cos(x); return e.clone().addScaledVector(fwd, Math.sin(x) * R * 1.20).addScaledVector(upE, Math.sin(y) * k * R).addScaledVector(out, Math.cos(y) * k * R); }, lidCol = (u, v, q) => mixc(paintAt(q, out, B.head).c, pal.skin, .35 + .5 * smooth(.6, 1, v)), side = s > 0 ? B.lidL : B.lidR;
    add(14, 7, lid(1.75, .62, eyeR * 1.09, .98), lidCol, 0, side, off); add(14, 4, lid(-1.5, -.66, eyeR * 1.08, .98), lidCol, 0, B.head, off);
    // lashes
    add(12, 2, (u, v) => { const x = (u - .5) * Math.PI * .86, k = Math.cos(x), y = .60 - v * .10, R = eyeR * (1.10 + v * .36 * (.6 + .4 * Math.abs(Math.sin(u * 40)))); return e.clone().addScaledVector(fwd, Math.sin(x) * R * 1.15).addScaledVector(upE, Math.sin(y) * k * R).addScaledVector(out, Math.cos(y) * k * R); }, mixc(pal.eye, [.05, .03, .04], .6), 4, side, () => upE);
    // ears: a cupped leaf, dark at the rim
    const root = V(...hp(-.022, .066, .046 * s)), dirE = V(.10, 1, .20 * s).normalize(), wide = V(-.55, 0, .84 * s).normalize(), cup = V().crossVectors(dirE, wide).normalize(); if (cup.x < 0) cup.negate(); wide.crossVectors(cup, dirE).normalize(); ears.push({ root, dir: dirE });
    const earL = .192 * h * (b.dish > .5 ? .94 : 1), leaf = (inner) => (u, v) => { const x = (u - .5) * 2, w = .054 * h * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v * .93 + .07), .62)), .8) + .001, open = lerp(1.9, .95, smooth(0, .5, v)) * (inner ? .97 : 1), a = x * open; return root.clone().addScaledVector(dirE, (v - .10) * earL).addScaledVector(wide, Math.sin(a) * w).addScaledVector(cup, -Math.cos(a) * w * (inner ? .55 : .85) + .20 * w + .015 * h * v * v); };
    add(12, 14, leaf(false), (u, v, q) => mixc(paintAt(q, out, B.head).c, pal.deep, smooth(.7, 1, v) * .6 + smooth(.42, .5, Math.abs(u - .5)) * .5), 0, s > 0 ? B.earL : B.earR, () => cup.clone().negate()); add(12, 14, leaf(true), (u, v) => mixc(mixc(pal.skin, [.93, .70, .62], .82), pal.pale, smooth(.3, .5, Math.abs(u - .5)) * .7), 3, s > 0 ? B.earL : B.earR, () => cup);
  }
  { // the line of the mouth, laid on the skin, with a little lift at the corner
    const line = [], N = 26; for (let i = 0; i <= N; i++) { const t = i / N * 2 - 1, a = Math.abs(t), s = lerp(.592, .455, smooth(.10, 1, a)), m = -.046 + .012 * smooth(.75, 1, a) - .003 * Math.sin(a * 6), z = Math.sign(t) * lerp(0, .060, smooth(0, .45, a)); const o = V(...hp(s, m, z)), c = V(...hp(Math.min(s, .52), m, 0)), d = o.clone().sub(c); if (d.length() < .01) d.set(S.ax[0], S.ax[1], 0); d.normalize(); let q = c.clone().addScaledVector(d, .14 * h); for (let k = 0; k < 26; k++) { const e = f(q.x, q.y, q.z); if (e < .0004) break; q.addScaledVector(d, -Math.max(.0006, e * .8)); } line.push({ q, d }); }
    add(N, 4, (u, v) => { const { q, d } = line[Math.round(u * N)], a = v * Math.PI * 2, w = .0036 * h * (1 - .55 * Math.abs(u * 2 - 1)); return q.clone().addScaledVector(d, .001 + Math.cos(a) * w * .5).add(V(-S.up[0] * -1, S.up[1], 0).multiplyScalar(Math.sin(a) * w)); }, mixc(pal.skin, [.12, .06, .07], .62), 4, B.head, () => V(S.ax[0], S.ax[1], 0)); }
  yield;

  // ---------------------------------------------------------------- brush strokes over the coat, lying the way the hair grows
  const furAt = (p, m, bone) => { const d = V(); if (bone >= 6 && bone < 20 && p.y < S.Y(.95)) d.set(-.08, -1, 0); else if (bone === B.head || bone === B.jaw) d.set(S.ax[0], S.ax[1], 0); else if (bone === B.neck || bone === B.neck2) d.set(-.72, -.70, 0); else d.set(-1, -.30 - .5 * smooth(.2, .7, p.x) - .4 * smooth(-.3, -.7, p.x), 0); return d.addScaledVector(m, -d.dot(m)).normalize(); };
  const strokes = []; { const A = V(), Bv = V(), Cv = V(), area = i => { A.fromArray(pos, idx[i] * 3); Bv.fromArray(pos, idx[i + 1] * 3); Cv.fromArray(pos, idx[i + 2] * 3); return Bv.sub(A).cross(Cv.sub(A)).length() * .5; };
    const lim = idx.length; for (let q = 0; q < lim; q += 3) { const v = idx[q]; if (v >= skinN || kind[v]) continue; const fine = bw[v * 3] === B.head || bw[v * 3] === B.jaw || pos[v * 3 + 1] < legY; let c = area(q) * (fine ? 3400 : 1000); c = Math.floor(c) + (r() < c % 1 ? 1 : 0); for (; c > 0; c--) { const p = V().fromArray(pos, v * 3), m = V().fromArray(nor, v * 3), t = furAt(p, m, bw[v * 3]).applyAxisAngle(m, (r() - .5) * .8), s = (fine ? .030 : .058) * (.6 + 1.0 * r()), lat = V().crossVectors(m, t); p.addScaledVector(t, (r() - .5) * .02).addScaledVector(lat, (r() - .5) * .02); let k = paintAt(p, m, bw[v * 3]).c; const d = r(), lt = smooth(.74, .90, k[1]); if (d < .20) k = mixc(k, lt > .5 ? [.80, .74, .68] : pal.deep, .28); else if (d < .46) k = mixc(k, pal.pale, .30); strokes.push({ p, n: m, t, w: s, h: s * (.22 + .20 * r()), c: jitter(r, k, .09 - .05 * lt, .025 - .012 * lt), v, seed: r(), brush: r() < .7 ? 0 : 1 }); } if (q % 9000 === 0) yield; } }

  // ---------------------------------------------------------------- hair: every strand twice, once combed and once in a tangle
  const hair = []; const only = [B.body, B.neck, B.neck2, B.head];
  const strand = (o) => { // grows from o.p towards o.d, falls, and slides off whatever it meets
    const run = wild => { const pts = [], p = o.p.clone(), d = o.d.clone().normalize(), L = o.len * (wild ? .84 : 1), st = L / (HP - 1), q = V(); for (let i = 0; i < HP; i++) { pts.push(p.clone()); const t = i / (HP - 1); d.addScaledVector(o.fall, o.pull * (wild ? .55 : 1)); if (o.wave) d.addScaledVector(o.across, Math.sin(t * 7.5 * o.freq + o.ph) * o.wave * .34); if (wild) { q.set(noise3(p.x * 9 + 40, p.y * 9 + 40, p.z * 9 + 40 + o.k, 3) - .5, noise3(p.x * 9 + 80, p.y * 9 + 9, p.z * 9 + 40 + o.k, 5) - .5, noise3(p.x * 9 + 11, p.y * 9 + 60, p.z * 9 + 70 + o.k, 7) - .5); d.addScaledVector(q, 2.4); } d.normalize(); p.addScaledVector(d, st); const g = o.lie + .010 * t + (wild ? .022 * o.k2 : 0), e = o.skin ? o.skin(p.x, p.y, p.z) : 9; if (e < g) { const m = grad(o.skin, p); p.addScaledVector(m, g - e); d.addScaledVector(m, -Math.min(0, d.dot(m)) * 1.1).normalize(); } } return pts; };
    const comb = run(false), wild = run(true), bones = comb.map((p, i) => o.bone ? o.bone(i / (HP - 1)) : follow(p.x, p.y, p.z, only)); hair.push({ ...o, comb, wild, bones });
  };
  const along = (u) => { const a = S.N0, c = S.N1, d = S.N2, e = S.H0, t = u * 3, m = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)]; return t < 1 ? m([a[0] - .10, a[1]], [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], t) : t < 2 ? m([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2], t - 1) : m([(c[0] + d[0]) / 2, (c[1] + d[1]) / 2], e, t - 2); };
  const crest = u => { const a = along(u), e = along(Math.min(1, u + .02)), g = along(Math.max(0, u - .02)), T = V(e[0] - g[0], e[1] - g[1], 0).normalize(), N = V(-T.y, T.x, 0), p = V(a[0], a[1], 0).addScaledVector(N, .5); for (let i = 0; i < 40; i++) { const d = noLegs(p.x, p.y, p.z); if (d < .001) break; p.addScaledVector(N, -d * .8); } return { p, T, N }; };
  const M = b.mane, down = V(-.20, -1, 0).normalize();
  for (let i = 0; i < M.n; i++) { const u = clamp(.10 + .90 * ((i + r()) / M.n)), c = crest(u), s = r() < .64 ? 1 : -1, len = M.len * lerp(.62, 1.12, Math.sin(Math.PI * clamp(u * .82 + .12))) * (.78 + .36 * r()); strand({ p: c.p.clone().add(V(0, 0, s * r() * .018)).addScaledVector(c.N, -.004), d: V(-.35 * c.T.x, .55, s * (.75 + .3 * r())).addScaledVector(c.N, .2), len, fall: V(down.x - .10, down.y, s * .05), pull: .62, across: c.T, wave: M.wave * .35, freq: .8 + .3 * noise3(u * 9, 1, 1, 2), ph: u * 22 + r() * .8, skin: noLegs, lie: .012 + .030 * r(), k: Math.floor(u * 15) * 3.1, k2: r(), root: u, w: (.020 + .014 * r()) * M.thick, part: 0, n: V(0, .35, s) }); if (i % 40 === 39) yield; }
  for (let i = 0; i < M.fore; i++) { const a = r() - .5, p = V(...hp(-.022 + .045 * r(), .092, a * .06)); for (let k = 0; k < 12; k++) { const e = noLegs(p.x, p.y, p.z); if (Math.abs(e) < .002) break; p.y -= e * .8; } strand({ p, d: V(.62, .16, a * .9), len: .20 * h * (.72 + .5 * r()), fall: V(S.ax[0] * .62, S.ax[1] * 1.0, a * .10), pull: .75, across: V(0, 0, 1), wave: M.wave * .25, freq: 1, ph: a * 5, skin: noLegs, lie: .010 + .018 * r(), k: 90 + Math.floor((a + .5) * 5) * 3, k2: r(), root: 1, w: (.016 + .010 * r()) * M.thick, part: 1, n: V(.8, .5, a), bone: () => [B.head, B.head, 0] }); }
  const tl = S.tailAt, TL = S.Y(1.18) * b.tail, high = b.carry;
  for (let i = 0; i < b.tailN; i++) { const a = r() * 6.283, q = Math.sqrt(r()), u = r(), p = V(tl[0] - .015 - u * .075, tl[1] - .018 - u * .040 + high * .05 * u, Math.sin(a) * q * .030); const wz = Math.sin(a) * q; strand({ p, d: V(-.95 - high * .5, .20 + high * .95, wz * .35), len: TL * (.72 + .30 * r()) * (.86 + .14 * u), fall: V(-.03 + Math.cos(a) * q * .10, -1, wz * .16), pull: .60 - .16 * high, across: V(.5, 0, 1).normalize(), wave: M.wave * .28, freq: .9, ph: a, skin: torso, lie: .028 + .03 * r(), k: 200 + Math.floor(a * 2) * 5, k2: r(), root: u, w: (.022 + .016 * r()) * lerp(1, M.thick, .6), part: 2, n: V(-.7, .2, wz * 1.5), bone: t => t < .5 ? [B.tail, B.tail2, clamp(t * 2)] : [B.tail2, B.tail3, clamp(t * 2 - 1)] }); if (i % 40 === 39) yield; }
  if (b.feather) for (const [bone, x, z, sy] of [[B.kneeL, .412, S.fz * .95, 1], [B.kneeR, .412, -S.fz * .95, 1], [B.hockL, -.715, S.hz, 1], [B.hockR, -.715, -S.hz, 1]]) for (let i = 0; i < b.feather; i++) { const a = r() * 6.283, y = S.Y(.17 + .17 * r() * r()), R = .046 * b.bone, p = V(x + Math.cos(a) * R * .8, y, z + Math.sin(a) * R * .8); strand({ p, d: V(Math.cos(a) * .9 - .25, -.35, Math.sin(a) * .9), len: Math.min(.24, y * .98) * (.75 + .3 * r()), fall: V(Math.cos(a) * .20 - .06, -1, Math.sin(a) * .20), pull: .5, across: V(-Math.sin(a), 0, Math.cos(a)), wave: .2, freq: 1, ph: a, skin: null, lie: 0, k: 400 + bone * 9 + Math.floor(a) * 2, k2: r(), root: r(), w: .018 + .010 * r(), part: 3, n: V(Math.cos(a), .2, Math.sin(a)), bone: t => t < .6 ? [bone, bone + 1, t * .6] : [bone + 1, bone, .3], white: 1 }); }
  yield;
  const cells = skinCells(pos.length / 3);
  return { b, S, f, torso, noLegs, follow, pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), bw: new Float32Array(bw), kind: new Float32Array(kind), idx, skinN, strokes, hair, eyes, ears, crest, cells, pivots: pivots(b, S), paintAt };
}
const skinCells = n => n;

// where each joint turns, in the horse's own space
function pivots(b, S) {
  const { Y, Yb, fz, hz } = S, z = { L: 1, R: -1 }, P = { body: [0, Yb(1.2), 0], neck: [S.N0[0] - .02, S.N0[1] - .05, 0], neck2: [S.N1[0], S.N1[1], 0], head: [S.H0[0] - .045, S.H0[1] - .045, 0], tail: [S.tailAt[0] + .05, S.tailAt[1], 0], tail2: [S.tailAt[0] - .10, S.tailAt[1] - .28, 0], tail3: [S.tailAt[0] - .12, S.tailAt[1] - .66, 0], jaw: S.hp(.30, -.07) };
  for (const s of 'LR') Object.assign(P, { ['arm' + s]: [.44, Y(1.02), fz * z[s]], ['knee' + s]: [.432, Y(.51), fz * z[s]], ['fore' + s]: [.420, Y(.165), fz * z[s]], ['thigh' + s]: [-.50, Yb(1.20), .12 * z[s]], ['gaskin' + s]: [-.385, Y(.94), hz * z[s]], ['hock' + s]: [-.725, Y(.60), hz * z[s]], ['hind' + s]: [-.706, Y(.165), hz * z[s]] });
  return P;
}

// ---------------------------------------------------------------- the colour of the coat at a point
function coatOf(b, S, follow) {
  const { pal } = b, { hp, ax, up, H0, h, Y } = S, inHead = p => { const x = p.x - H0[0], y = p.y - H0[1]; return [(x * ax[0] + y * ax[1]) / h, (x * up[0] + y * up[1]) / h]; }, sd = b.seed * 7.1;
  const nz = (p, k, s = 1) => noise3(p.x * k + 40 + sd, p.y * k + 40, p.z * k + 40, s) - .5;
  return (p, m, bone) => {
    const head = bone === B.head || bone === B.jaw || bone === B.lidL || bone === B.lidR || bone === B.earL || bone === B.earR, leg = bone >= 6 && bone < 20;
    if (leg && p.y < S.hoofH * .92 && (bone === B.foreL || bone === B.foreR || bone === B.hindL || bone === B.hindR)) return { c: mixc(pal.hoof, pal.deep, .25 + nz(p, 40) * .7), k: 1 };
    let c = mixc(pal.coat, pal.deep, clamp(smooth(.35, -.75, m.y) * .42 + nz(p, 3.2) * .55, 0, .8)); c = mixc(c, pal.pale, clamp(smooth(.25, 1, m.y) * .30 + nz(p, 5, 4) * .35, 0, .6));
    if (b.dapple) { // rings of light on grey, strongest over the quarters and the barrel; darker legs and nose
      const q = cell(p.x * 10.5 + sd, p.y * 10.5, p.z * 10.5), where = smooth(Y(.62), Y(.95), p.y) * (head ? .15 : 1) * smooth(.95, .45, p.x); c = mixc(c, pal.pale, smooth(.46, .20, q) * .62 * where); c = mixc(c, pal.deep, smooth(.50, .72, q) * .42 * where); c = mixc(c, pal.points, smooth(Y(.78), Y(.40), p.y) * .72 * (leg ? 1 : 0)); if (head) c = mixc(c, pal.pale, .35);
    }
    if (b.patches && !head) { // broad white patches with soft wandering edges
      const w = noise3(p.x * 2.1 + 5.3, p.y * 1.7 + 8.2, p.z * 1.5 + 3.4, 9) + nz(p, 9, 6) * .10, bar = Math.exp(-(((p.x + .10 + (p.y - 1.1) * .35 + nz(p, 3.1, 8) * .22) / .14) ** 2)); c = mixc(c, pal.white, Math.max(smooth(.545, .575, w) * (p.x < .62 ? 1 : 0), smooth(.48, .60, bar)));
    }
    if (leg) { const i = (bone < 12 ? 0 : 2) + (p.z < 0 ? 1 : 0), top = b.socks[i]; if (top) c = mixc(c, pal.white, smooth(Y(top) + .012, Y(top) - .012, p.y + nz(p, 14) * .05)); }
    let k = 0;
    if (head) {
      const [s, t] = inHead(p), z = Math.abs(p.z) / h, front = smooth(-.01, .02, t);
      if (b.blaze === 'wide') c = mixc(c, pal.white, smooth(.037, .029, z + nz(p, 18) * .012 - .014 * smooth(.40, .56, s)) * smooth(.045, .085, s) * smooth(-.035, -.015, t));
      if (b.blaze === 'star') { c = mixc(c, pal.white, smooth(.030, .023, Math.hypot(z * 1.15, (s - .165) * .72) + nz(p, 20) * .010) * front); c = mixc(c, pal.white, smooth(.017, .011, z + nz(p, 20) * .008) * smooth(.36, .40, s) * smooth(.56, .50, s) * front); }
      const soft = smooth(.455, .545, s + nz(p, 12) * .05); c = mixc(c, mixc(pal.skin, b.blaze === 'wide' ? [.90, .66, .60] : pal.pale, b.blaze === 'wide' ? .62 : .22), soft * .72); // the soft skin of the nose
      const no = Math.hypot(s - .588, t - .018, (z - .046) * 1.2); c = mixc(c, mixc(pal.skin, [.08, .04, .05], .84), smooth(.031, .019, no));
      const ey = Math.hypot((s - .198) * .82, t - .011, (z - .068) * .6); c = mixc(c, mixc(pal.skin, pal.deep, .4), smooth(.052, .030, ey) * .80); // shadow about the eye
    }
    return { c, k };
  };
}
function cell(x, y, z) { let m = 9; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), hs = (a, b, c, s) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + s * 53.3) * 43758.5453; return v - Math.floor(v); }; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const u = X + a, v = Y + b, w = Z + c, d = (u + hs(u, v, w, 1) - x) ** 2 + (v + hs(u, v, w, 2) - y) ** 2 + (w + hs(u, v, w, 3) - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); }
export { PARENT, grad };
