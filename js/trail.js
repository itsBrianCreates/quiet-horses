// The ride: one gentle loop round the water, for each of the three places, with an island in the middle. It is made in twelve
// slices, like a cake, so that it can be laid out a little at a time, and only the slices in view need to be painted.
import * as THREE from 'three';
import { V, rng, clamp, lerp, smooth, fbm2, hex, mixc, pick, jitter } from './util.js';
import { Land, Strokes } from './world.js';
import { swell } from './places.js';
import { U } from './shaders.js';

const TAU = Math.PI * 2, H = a => a.map(hex), SLICES = 12, OUT = 7.4;
const LOOKS = {
  meadow: {
    seed: 910, tint: { stones: H([0xb3aca0, 0xa2a3a6, 0xbab09d, 0x979ba4]) }, ground: { sand: .10 }, hills: .55, shore: .7, trees: 'blossom', rocks: 3, big: .42,
    grass: H([0x9db04a, 0x7f9a40, 0xb2b654, 0x6a8a3c, 0x8fa648, 0xa7a258, 0x5d7a38]), light: hex(0xd2c465), path: H([0xc9ac78, 0xb7986a, 0xd8c08c, 0xa98a5e, 0xc2a874]), bed: H([0x7a6a44, 0x978256, 0x5f5a3e, 0x8f6d42]),
    shrubs: [H([0x7f9a3c, 0x96ab46, 0x5f8036, 0xb0b852]), H([0x55743a, 0x6a8640, 0x466332, 0x86943f]), H([0x9a72c4, 0xb48fd6, 0x8359b0, 0x8d9a6a])], dark: hex(0x27401f), tuft: H([0x8fa63e, 0xa8b248, 0x72902f, 0xc0b856, 0x66853a]), straw: hex(0xc3a95e), tall: .52,
    flowers: H([0xf6c94a, 0xfbe08a, 0xfbf6e4, 0xfff9ec, 0xe9958e, 0xf0b9ae, 0x9a72c4, 0xb48fd6, 0xe0594f]), bloom: 30,
  },
  mountain: {
    seed: 920, tint: { cool: hex(0x5f6d8a), pale: hex(0xd9d3c8), under: hex(0x4d6468), stones: H([0x9a9ca4, 0xa9a7a6, 0x8b919e, 0xb0aaa0, 0x949398]), a: hex(0xc08a3c), b: hex(0x55688f), c: hex(0xf0ebe0), d: hex(0xa6a24a) }, ground: { a: [.42, .43, .23], b: [.68, .61, .34], c: [.56, .45, .39], d: [.28, .35, .25], bed: [.24, .29, .31], bed2: [.44, .46, .44], cliff: [.50, .51, .56] }, hills: 1.15, shore: .5, trees: 'pine', rocks: 6, big: .95,
    grass: H([0xb9a04c, 0xc9ad58, 0x93904a, 0x9c8f45, 0x7d8446, 0xa88f4a, 0x8a7a48]), light: hex(0xe0c878), path: H([0xb9ac98, 0xa69a88, 0xcabfa8, 0x988c7c, 0xc2b294]), bed: H([0x5d6a6c, 0x74807c, 0x4a585c, 0x8a8f86]),
    shrubs: [H([0x8d6a86, 0xa57d95, 0x6f5a72, 0x7c7a4c]), H([0x3f5f45, 0x53704a, 0x34503f, 0x6d8052]), H([0xc39a3e, 0xd8b14e, 0xa0803a, 0x8a8540])], dark: hex(0x33353a), tuft: H([0xb79c48, 0xc9ad58, 0x93904a, 0xd6bd74, 0x7d8446]), straw: hex(0xe2cd92), tall: .48,
    flowers: H([0xb48fd6, 0x9a72c4, 0xfdf6e4, 0xf3cf62, 0xd98fb0]), bloom: 18,
  },
  shore: {
    seed: 930, tint: { cool: hex(0x7d7480), pale: hex(0xe4d3b8), under: hex(0x4f6a5c), stones: H([0xb09a80, 0x9c8c7c, 0xbca88c, 0x8f8580, 0xa7907a]), a: hex(0xc07f45), b: hex(0x7c7394), c: hex(0xf2e6d0), d: hex(0x9a8a4a) }, ground: { a: [.52, .54, .28], b: [.74, .70, .40], c: [.83, .72, .50], d: [.34, .42, .26], bed: [.72, .60, .42], bed2: [.90, .80, .60], cliff: [.70, .58, .44], sand: .34 }, hills: .80, shore: 2.3, trees: 'none', rocks: 4, big: .70,
    grass: H([0xa9a45a, 0x8c9450, 0xc4b472, 0x73824a, 0xd2c086]), light: hex(0xe6d49a), path: H([0xe0c594, 0xd2b482, 0xead4a8, 0xc6a574, 0xdcc194]), bed: H([0xb89a72, 0xa88a66, 0xc6a983, 0x93805f]), sand: H([0xe6cfa2, 0xd8bc8c, 0xeedcb6, 0xcbab7c, 0xe9d0ac]),
    shrubs: [H([0x8f9d78, 0xa9b28a, 0x71835f, 0xc2c49a]), H([0xe79aa6, 0xf2b9bb, 0xd47f92, 0x8f9a5c]), H([0x5f7440, 0x76893f, 0x4b6238, 0xe3c24c])], dark: hex(0x55603f), tuft: H([0x9aa560, 0xb7b574, 0x7f9058, 0xcabf82, 0x879a70]), straw: hex(0xe6d49a), tall: .74,
    flowers: H([0xfdf7ea, 0xf6d98a, 0xf0aeb4, 0x9a7cc8]), bloom: 14,
  },
};

// where the path runs, and where the water begins, as distances from the middle of the lake. a: the way round
const round = a => 9.5 * Math.abs(a - Math.PI), angle = a => { // round: how far along the shore, and back again on the other side, so that the water has no seam
  a %= TAU; return a < 0 ? a + TAU : a; }, hump = (a, m, w) => { const d = Math.abs(((a - m + Math.PI * 3) % TAU) - Math.PI); return smooth(w, 0, d); };
export function* makeTrail(name) {
  const K = LOOKS[name], ph = K.seed * .37, R = a => 11.4 + .85 * Math.sin(a * 2 + ph) + .45 * Math.sin(a * 3 + ph * 2.1), fords = [2.95, 5.6], ford = a => Math.max(hump(a, fords[0], .17), hump(a, fords[1], .15));
  const lake = a => R(a) - lerp(2.6 + .75 * Math.sin(a * 3 + ph + 1) + .45 * Math.sin(a * 5 + ph), -1.35, ford(a)), rise = a => lerp(.34 + .20 * Math.sin(a * 2 + ph) + .12 * Math.sin(a * 3 + 1), -.09, smooth(0, .8, ford(a))); // twice, the lake reaches over the path, a hand deep
  const isle = (r, a) => (name === 'meadow' ? .42 : .55) * (1 - (r / (1.62 + .20 * Math.sin(a * 3 + ph) + .12 * Math.sin(a * 5 + 1))) ** 2) * (r > 1.4 ? 1.25 : 1); // the island
  const polar = (x, z) => { const a = angle(Math.atan2(z, x)), r = Math.hypot(x, z); return { a, r, d: r - R(a), k: r - lake(a) }; };
  const near = (x, z) => { const { a, k } = polar(x, z); return { q: { x, z, tx: -Math.sin(a), tz: Math.cos(a), y: swell(-k, round(a), U.uTime.value), w: 9, foam: 0, slow: .4 }, d: 0 }; };
  const L = new Land({
    seed: K.seed, near, tn: 230, ts: 20.5, tint: K.tint, wet: (x, z, y) => -y,
    terrain: (x, z) => {
      const { a, r, d, k } = polar(x, z); if (r > 20.4) return 1; if (r < 4) return Math.max(-1.7, isle(r, a)); const n = fbm2(x * .42 + 13, z * .42 + 27, 3, 0, 0, K.seed) - .5, n2 = fbm2(x * 1.6 + 9, z * 1.6 + 5, 2, 0, 0, K.seed + 3) - .5;
      const y = k < 0 ? .02 + .15 * k - .60 * smooth(-.8, -3.4, k) : .02 + .16 * Math.min(k, 3) + n2 * .10 * smooth(.2, 1, k) + n * .5 * smooth(.6, 2.4, k); const hill = K.hills * smooth(1.4, 6.5, d) * (.55 + 1.3 * (n + .5));
      return lerp(y + hill, rise(a) + n2 * .02, smooth(1.75, .55, Math.abs(d)));
    },
  });
  yield* L.bake(); L.ground({ ...K.ground, deep: 1.5 }); yield;
  // the path as a list of places, so that the horse can be set down at any distance along it
  const N = 720, Q = []; let len = 0; for (let i = 0; i <= N; i++) { const a = Math.PI / 2 - i / N * TAU, r = R(a), x = Math.cos(a) * r, z = Math.sin(a) * r; if (i) len += Math.hypot(x - Q[i - 1].x, z - Q[i - 1].z); Q.push({ x, z, s: len, a: angle(a) }); }
  for (let i = 0; i <= N; i++) { const p = Q[(i + N - 1) % N], q = Q[(i + 1) % N]; Q[i].yaw = Math.atan2(-(q.z - p.z), q.x - p.x); }
  const along = s => { s = ((s % len) + len) % len; let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; Q[m].s > s ? hi = m : lo = m; } const p = Q[lo], q = Q[hi], k = (s - p.s) / (q.s - p.s), dy = ((q.yaw - p.yaw + Math.PI * 3) % TAU) - Math.PI; return { x: lerp(p.x, q.x, k), z: lerp(p.z, q.z, k), yaw: p.yaw + dy * k, a: p.a, wet: ford(p.a) > .5 }; };
  // the lake: rings of water, following the shore
  const g = new THREE.BufferGeometry(); { const p = [], w = [], t = [], ix = [], nr = 40, na = 200; { const sx = [], sz = []; for (let i = 0; i < 480; i++) { const a = i / 480 * TAU, r = lake(a); sx.push(Math.cos(a) * r); sz.push(Math.sin(a) * r); } /* the shore */ for (let j = 0; j <= na; j++) { if (j % 20 === 19) yield; const a = j / na * TAU, r1 = lake(a) + 1.0, r0 = .5; const off = (x, z, r) => { let d = 1e9; for (let i = 0; i < 480; i++) { const e = (sx[i] - x) ** 2 + (sz[i] - z) ** 2; if (e < d) d = e; } return Math.sqrt(d) * (r > r1 - 1 ? -1 : 1); }; for (let i = 0; i <= nr; i++) { const r = lerp(r1, r0, i / nr); const x = Math.cos(a) * r, z = Math.sin(a) * r; p.push(x, 0, z); w.push(round(a), off(x, z, r), 0); t.push(-Math.cos(a), -Math.sin(a)); if (i < nr && j < na) { const k = j * (nr + 1) + i; ix.push(k, k + 1, k + nr + 1, k + 1, k + nr + 2, k + nr + 1); } } } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix); }
  const slices = [], T = L.done({ water: g, sea: true, along, len, slices, polar, R, ready: 0, total: SLICES + 1, spring: () => null }); T.groundY = (x, z) => L.sample(L.grid, x, z);
  T.grow = function* () { // nearest the start first, ahead and behind by turns
    const first = Math.floor(Math.PI / 2 / TAU * SLICES - .5), order = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map(k => ((first - k) % SLICES + SLICES) % SLICES); for (const k of [...order, -1]) { const s = yield* (k < 0 ? middle() : slice(k)); slices.push(s); L.scene.add(s.scene); L.shadow.add(s.shadow); T.ready++; yield; }
  };
  // only what this camera sees, and far away with fewer strokes, since they lie so close there; shadows only round about (x, z)
  const frustum = new THREE.Frustum(), eyeM = new THREE.Matrix4(), ball = new THREE.Sphere();
  T.show = (cam, x, z) => { frustum.setFromProjectionMatrix(eyeM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const s of slices) { ball.set(ball.center.set(s.at[0], .8, s.at[1]), s.wide); s.scene.visible = frustum.intersectsSphere(ball); s.shadow.visible = Math.hypot(s.at[0] - x, s.at[1] - z) < 9 + s.r; const k = lerp(1, .42, smooth(13, 27, Math.hypot(s.at[0] - cam.position.x, s.at[1] - cam.position.z) - 3)); for (const [g, n] of s.many) g.instanceCount = Math.ceil(n * k); } };
  return T;

  function shuffle(P) { const d = P.st.d; for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(P.r() * (i + 1)), q = d[i]; d[i] = d[j]; d[j] = q; } } // so that any part of them covers everything a little
  function part(seed) { const P = Object.create(L); P.r = rng(seed); P.st = new Strokes(); P.rocks = []; P.y = { p: [], n: [], c: [], a: [], m: [], i: [], sp: [], sm: [], si: [] }; P.g = { P: [], C: [], A: [] }; P.scene = new THREE.Group(); P.shadow = new THREE.Group(); if (name === 'shore') P.stain = (c, p) => p.y < .16 ? mixc(c, hex(0x3d4238), .5) : c; return P; }
  function finish(P, at, r, wide, heads = []) { P.finishGrass(); for (const m of [...P.scene.children, ...P.shadow.children]) m.frustumCulled = false; return { at, r, wide, heads, scene: P.scene, shadow: P.shadow, many: P.scene.children.filter(m => m.geometry.instanceCount < 1e6).map(m => [m.geometry, m.geometry.instanceCount]) }; }
  function* tree(P, x, z, h, d, seed, avenue, heads) {
    const { r } = P, y = L.groundY(x, z);
    if (K.trees === 'pine') { yield* P.rock({ seed: 400 + seed, c: [x, y + .3, z], s: [.12, .55, .12], detail: 8, dens: 120, moss: .2, tree: 1, planes: 10, col: hex(0x6f5a48) }); for (let j = 0; j < 6; j++) { const f = j / 5, w = lerp(.86, .12, f) * h / 3; P.shrub(x, z, w, h * .17, H([0x2f5748, 0x3f6a50, 0x274a40, 0x5a7f58]), Math.floor(80 + 240 * w), { dark: hex(0x17302c), leaf: 1.15, at: [x, z], y: y + h * (.16 + .80 * f), whole: 0 }); yield; } return; }
    const w = .95 * (.8 + .35 * r()), green = r() < .34 && !avenue, cols = green ? H([0x7f9a3c, 0x96ab46, 0x5f8036, 0xb0b852]) : H([0xf6dcd6, 0xf0bfc0, 0xfaf0e6, 0xe7a3aa, 0x9fb25a]), dark = green ? hex(0x33502a) : hex(0xa8707a), lean = (d < 0 ? 1 : -1) * .10; for (let j = 0; j < 4; j++) { const t = j / 4; yield* P.rock({ seed: 430 + seed + j, c: [x + lean * t, y + h * .72 * (t + .10), z + lean * t], s: [.15 * (1 - t * .45), h * .16, .14 * (1 - t * .45)], ry: j, detail: 9, dens: 110, moss: .4, tree: 1, planes: 11, col: hex(0x7d6a58) }); } for (const [ax, by, cz, s] of [[0, .98, 0, 1], [-.72, .82, .30, .72], [.70, .88, -.20, .76], [.10, 1.26, -.12, .74]]) { P.shrub(x + ax * w, z + cz * w, w * s * .80, w * s * .66, cols, Math.floor(620 * s * w * w), { dark, leaf: 1.38, at: [x, z], y: y + h * by, whole: 1 }); yield; } if (!green) heads.push([x, y + h, z]);
  }
  // a small lighthouse, turned like a chess piece: [height, radius] from ring to ring
  function lighthouse(P, x, z, y) {
    const { r } = P, Y = P.y, white = hex(0xf8f1e3), red = hex(0xcf4a34), slate = hex(0x5c5b68), lamp = hex(0xffdf95), S = 28, B = [[0, .50, .50, .46, white], [.50, .46, .96, .42, red], [.96, .42, 1.42, .38, white], [1.42, .38, 1.86, .345, red], [1.86, .345, 2.24, .315, white], [2.24, .315, 2.30, .45, slate], [2.30, .45, 2.40, .45, slate], [2.40, .45, 2.405, .21, slate], [2.40, .21, 2.74, .21, lamp], [2.72, .31, 3.04, .03, red], [3.03, .035, 3.14, .035, slate]];
    for (const [h0, r0, h1, r1, col] of B) { const n = Math.max(1, Math.round((h1 - h0) / .15)), o = Y.p.length / 3, so = Y.sp.length / 3, L1 = Math.hypot(h1 - h0, r1 - r0); for (let j = 0; j <= n; j++) for (let i = 0; i <= S; i++) { const t = j / n, a = i / S * TAU, q = lerp(r0, r1, t), h = lerp(h0, h1, t), p = [x + Math.cos(a) * q, y + h, z + Math.sin(a) * q], door = col === white && h < .46 && Math.abs(a - 1.3) < .32 || col === lamp && i % 7 === 0; Y.p.push(...p); Y.n.push(Math.cos(a) * (h1 - h0) / L1, -(r1 - r0) / L1, Math.sin(a) * (h1 - h0) / L1); Y.c.push(...(door ? slate : col)); Y.a.push(0, 0, 0); Y.m.push(x, z, 1); Y.sp.push(...p); Y.sm.push(x, z, 1); if (i < S && j < n) { const k = j * (S + 1) + i; for (const [T1, b] of [[Y.i, o], [Y.si, so]]) T1.push(b + k, b + k + 1, b + k + S + 1, b + k + 1, b + k + S + 2, b + k + S + 1); } }
      if (col === lamp) continue; for (let k = 0, m = 60 * (h1 - h0) * (r0 + r1) * 3; k < m; k++) { const a = r() * TAU, t = r(), q = lerp(r0, r1, t) + .004, c = Math.cos(a), s = Math.sin(a); if (col === white && lerp(h0, h1, t) < .52 && Math.abs(a - 1.3) < .42) continue; P.st.add(V(x + c * q, y + lerp(h0, h1, t), z + s * q), V(c, .1, s).normalize(), V(-s, 0, c), .20 + .12 * r(), .055 + .04 * r(), jitter(r, col, .07, .02), { brush: r() < .5 ? 1 : 0, seed: r(), at: [x, z] }); } }
  }
  // the island in the middle of the lake: a tree in blossom, pines on a rock, or a lighthouse
  function* middle() {
    const P = part(K.seed * 7 + 99), { r } = P, heads = [], at = (a, q) => [Math.cos(a) * q, Math.sin(a) * q];
    if (name === 'meadow') yield* tree(P, .1, 0, 2.7, 1, 270, 1, heads); else if (name === 'mountain') for (const [x, z, h, s] of [[0, -.1, 3.3, 270], [.75, .45, 2.2, 280], [-.70, .40, 2.6, 290]]) yield* tree(P, x, z, h, 1, s, 1, heads); else lighthouse(P, 0, 0, L.groundY(0, 0) - .06);
    for (let k = 0; k < 9; k++) { const a = k * 2.4 + r(), [x, z] = at(a, 1.15 + .75 * r()), s = (name === 'meadow' ? .20 : .32) * (.7 + .7 * r()); yield* P.rock({ seed: 820 + k, c: [x, L.groundY(x, z) + s * .15, z], s: [s * 1.2, s * .9, s], ry: a, detail: 11, dens: 70, moss: .4, wet: L.wetAt(x, z) > .05 ? 1 : 0 }); }
    P.finishRocks(); yield; for (let k = 0; k < 1100; k++) { const a = r() * TAU, [x, z] = at(a, 2.1 * Math.sqrt(r())), y = L.groundY(x, z), n = L.groundN(x, z), t = V(-Math.sin(a), 0, Math.cos(a)); t.addScaledVector(n, -t.dot(n)).normalize().applyAxisAngle(n, (r() - .5) * 1.5); const s = .15 + .22 * r(); P.st.add(V(x, y, z), n, t, s, s * (.22 + .22 * r()), jitter(r, y < .03 ? pick(r, K.bed) : y < .13 && K.sand ? pick(r, K.sand) : pick(r, K.grass), .09, .03), { brush: r() < .5 ? 1 : 0, seed: r(), at: y < 0 ? [x + .01, z] : null }); if (k % 160 === 159) yield; }
    for (let k = 0; k < 6; k++) { const a = r() * TAU, [x, z] = at(a, .55 + .55 * r()), s = .22 + .16 * r(); P.shrub(x, z, s, s * .75, pick(r, K.shrubs), Math.floor(150 * (.6 + s)), { dark: K.dark, leaf: 1.05 }); const [fx, fz] = at(a + .7, 1.0); for (let j = 0; j < 7; j++) { const u = fx + (r() - .5) * .7, v = fz + (r() - .5) * .7; if (L.groundY(u, v) > .08) P.flower(u, L.groundY(u, v) + .10 + .15 * r(), v, pick(r, K.flowers), 1.15); } }
    shuffle(P); P.finishStrokes(); yield; for (let k = 0; k < 26; k++) { const [x, z] = at(r() * TAU, .5 + 1.1 * r()); if (L.groundY(x, z) > .02) P.tuft(x, z, 14 + r() * 10, K.tall * (.45 + .5 * r()), .13, K.tuft, K.straw, .15); } return finish(P, [0, 0], 3, 3.4, heads);
  }

  function* slice(i) {
    const a0 = i / SLICES * TAU, da = TAU / SLICES, P = part(K.seed * 7 + i * 13), { r } = P;
    const at = (a, d) => { const q = R(a) + d; return [Math.cos(a) * q, Math.sin(a) * q]; }, any = () => a0 + da * r(), dry = (x, z, m = .10) => L.groundY(x, z) > m, inner = a => R(a) - lake(a); // how much land lies between path and lake
    // rocks: a few to pass by, and pebbles
    for (let k = 0; k < K.rocks; k++) { const a = any(), out = r() < .62, d = out ? 1.9 + 4.6 * r() : -(1.55 + 2.2 * r()), [x, z] = at(a, d), s = K.big * (.45 + .75 * r()) * (Math.abs(d) < 2.4 ? .55 : 1); yield* P.rock({ seed: 100 + i * 20 + k, c: [x, L.groundY(x, z) + s * .20, z], s: [s, s * (.7 + .4 * r()), s * .85], ry: r() * 6, detail: 14, dens: 52, moss: name === 'shore' ? .1 : .6, crack: .5, wet: L.wetAt(x, z) > .1 ? 1 : 0 }); }
    if (name !== 'meadow' && i % 3 === 1) { const a = a0 + da * .5, [x, z] = at(a, -(inner(a) + 1.7)), s = .75; for (const [dx, dz, h] of [[0, 0, 1.9], [.8, .5, 1.1], [-.6, .7, .7]]) yield* P.rock({ seed: 60 + i * 5 + h * 10, c: [x + dx, -.35, z + dz], s: [s * (.6 + .3 * h * .5), h, s * (.55 + .2 * h * .5)], ry: h * 3, flat: .84, detail: 16, dens: 40, crack: .8, moss: .6, planes: 17 }); } // stacks, standing in the water
    for (let k = 0, n = 0; k < 90 && n < 12; k++) { const a = any(), d = (r() < .5 ? -1 : 1) * (.65 + 1.7 * r()), [x, z] = at(a, d), s = .04 + .10 * r() * r(); yield* P.rock({ seed: 700 + i * 50 + k, c: [x, L.groundY(x, z) + s * .2, z], s: [s * 1.3, s * .7, s], ry: r() * 6, detail: 3, dens: 60, moss: .2, planes: 9 }); n++; }
    // trees. Two of the slices have one on either side, to ride between
    const heads = [], avenue = K.trees === 'blossom' ? i % 4 === 0 : i % 4 === 3; if (K.trees !== 'none') for (let k = 0; k < (avenue ? 3 : 2); k++) {
      const a = avenue && k < 2 ? a0 + da * .5 : a0 + da * (.2 + .6 * r()), d = avenue && k < 2 ? (k ? -1.75 : 1.85) : 3.4 + 2.6 * r(), [x, z] = at(a, d); if (d < 0 && inner(a) < 2.2) continue; const h = (K.trees === 'pine' ? 3.0 : 2.3) * (.85 + .3 * r()) * (avenue && k < 2 ? 1.12 : 1); yield* tree(P, x, z, h, d, i * 9 + k * 4, avenue, heads);
    }
    if (name === 'meadow' && (i === 1 || i === 6 || i === 7)) { const W = H([0xa58a68, 0x8f7657, 0xb79c78]), n = 4, D = 1.55, pts = Array.from({ length: n + 1 }, (_, k) => { const a = a0 + da * k / n, [x, z] = at(a, D); return { x, z, y: L.groundY(x, z) }; }); for (let k = 0; k <= n; k++) { const p = pts[k], q = pts[k + 1]; if (k < n || i !== 6) yield* P.rock({ seed: 520 + k, c: [p.x, p.y + .30, p.z], s: [.08, .50, .08], ry: r() * 3, detail: 8, dens: 130, moss: .15, flat: .92, planes: 12, col: pick(r, W) }); if (!q) continue; const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz); for (const f of [.30, .58]) yield* P.rock({ seed: 540 + k * 2 + f * 10, c: [(p.x + q.x) / 2, (p.y + q.y) / 2 + f, (p.z + q.z) / 2], s: [l * .56, .044, .040], ry: -Math.atan2(dz, dx), detail: 10, dens: 150, moss: .1, planes: 9, col: pick(r, W) }); } }
    P.finishRocks(); yield;
    // the ground, stroke by stroke: closer together by the path
    for (let k = 0, n = 7000; k < n; k++) {
      if (k % 160 === 159) yield; const a = any(), u = r(), d = k < 1150 ? (r() + r() - 1) * .80 : u < .60 ? -(inner(a) + 1.1) + (inner(a) + 3.4) * r() : 2.3 + (OUT - 2.3) * Math.sqrt(r()), [x, z] = at(a, d), y = L.groundY(x, z), nn = L.groundN(x, z), edge = Math.abs(d) - .62 - .26 * (fbm2(x * 1.3, z * 1.3, 2, 0, 0, 4) - .5) * 2, on = edge < 0, p = V(x, y, z), t = V(-Math.sin(a), 0, Math.cos(a));
      t.addScaledVector(nn, -t.dot(nn)).normalize().applyAxisAngle(nn, (r() - .5) * (on ? .45 : d > 4 ? .5 : 1.5)); const s = (.15 + .25 * r()) * (d > 4 ? 2.0 : d > 2.3 ? 1.5 : 1) * (on ? .95 : 1); let c;
      if (y < .015) c = pick(r, K.bed); else if (on) c = pick(r, K.path); else if (K.sand && y + (fbm2(x * 1.4 + 5, z * 1.4 + 5, 2, 0, 0, 6) - .5) * .5 < .46) c = y < .08 ? pick(r, K.bed) : pick(r, K.sand); else c = mixc(pick(r, K.grass), K.light, smooth(.5, .7, fbm2(x * .7 + 50, z * .7 + 50, 3, 0, 0, 2)) * .45); if (edge > 0 && edge < .22 && y > .02 && r() < .4) c = pick(r, K.path);
      P.st.add(p, nn, t, s, s * (.20 + .24 * r()), jitter(r, c, .09, .03), { brush: r() < .5 ? 1 : r() < .6 ? 0 : 2, seed: r(), at: y < 0 ? [x + .01, z] : null });
    }
    for (let k = 0; k < 9; k++) { const a = any(), out = r() < .66, d = out ? 1.7 + 5 * r() : -(1.3 + r() * Math.max(.2, inner(a) - 1.6)), [x, z] = at(a, d); if (!dry(x, z)) continue; const s = (.26 + .42 * r()) * (d > 3 ? 1.35 : .8); P.shrub(x, z, s, s * .72, pick(r, K.shrubs), Math.floor(330 * s * (.6 + s)), { dark: K.dark, leaf: 1.05 }); yield; }
    for (let k = 0; k < 5; k++) { const a = any(), d = (r() < .55 ? 1 : -1) * (1.05 + 1.0 * r()), [cx, cz] = at(a, d), c = pick(r, K.flowers), c2 = pick(r, K.flowers); for (let j = 0; j < K.bloom / 2.2; j++) { const x = cx + (r() - .5) * 1.1, z = cz + (r() - .5) * 1.1; if (!dry(x, z) || Math.abs(polar(x, z).d) < .85) continue; P.flower(x, L.groundY(x, z) + .10 + .18 * r(), z, r() < .7 ? c : c2, 1.15); } }
    shuffle(P); P.finishStrokes(); yield;
    for (let k = 0; k < 78; k++) { if (k % 12 === 11) yield; const a = any(), side = r(), d = side < .55 ? .95 + 1.6 * r() * r() : side < .80 ? -(.95 + 1.3 * r() * r()) : 2.5 + 4 * r(), [x, z] = at(a, d); if (!dry(x, z, name === 'shore' ? .34 : .06)) continue; const big = r() < .28; P.tuft(x, z, big ? 34 : 13 + r() * 12, K.tall * (big ? .85 + .4 * r() : .35 + .4 * r()), big ? .20 : .13, K.tuft, K.straw, name === 'meadow' ? .12 : .32); }
    for (let k = 0; k < 7; k++) { const a = any(), [x, z] = at(a, -inner(a) + (r() - .5) * .5); if (Math.abs(polar(x, z).d) > 1.2 && L.groundY(x, z) > -.16 && name !== 'shore') P.tuft(x, z, 20, K.tall * 1.35, .15, H([0x6f8a45, 0x8a9a50, 0x5a7a42]), K.straw, .15); } // reeds
    return finish(P, at(a0 + da / 2, 1.6), 5.4, 7.8, heads);
  }
}
