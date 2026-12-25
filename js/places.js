// The three places where the horses live: a meadow by a brook, a high pasture and the seashore.
// Each is a recipe (a generator, see world.js) that lays out the land, plus a mood: its paper, light,
// water colours and what is painted far behind it.
import { V, rng, clamp, lerp, smooth, fbm2, hex, mixc, pick, jitter } from './util.js';
import { U } from './shaders.js';
import { Land, makeStream } from './world.js';

// every place keeps some level ground in the middle, where the horse stands. stall: 1 there, 0 away from it
const stall = (x, z, a = 2.7, b = 1.75) => smooth(1.35, .85, Math.hypot(x / a, z / b)), room = (x, z, a = 2.35, b = 1.15) => Math.hypot(x / a, z / b) > 1;
const WOOD = [hex(0xa58a68), hex(0x8f7657), hex(0xb79c78)];
// a rail fence through the points given, each post a little out of line
function* fence(L, pts, seed, high = .62) {
  const r = rng(seed), P = pts.map(([x, z]) => ({ x, z, y: L.groundY(x, z), h: high * (.92 + .16 * r()) }));
  for (const [i, p] of P.entries()) {
    yield* L.rock({ seed: seed + i, c: [p.x, p.y + p.h * .42, p.z], s: [.085, p.h * .74, .080], ry: r() * 3, detail: 9, dens: 190, moss: .15, flat: .92, planes: 12, col: pick(r, WOOD) });
    const q = P[i + 1]; if (!q) continue; const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz);
    for (const k of [.44, .84]) yield* L.rock({ seed: seed + 40 + i * 2 + k * 10, c: [(p.x + q.x) / 2, lerp(p.y + p.h * k, q.y + q.h * k, .5), (p.z + q.z) / 2], s: [l * .56, .044, .040], ry: -Math.atan2(dz, dx), detail: 12, dens: 230, moss: .1, planes: 9, col: pick(r, WOOD) });
  }
}
// a tree: a leaning trunk, and leaves in a few round heaps
// at: the place on the ground whose turn to be painted it shares, so that a tree near the edge is all there or not there at all
function* tree(L, x, z, h, w, cols, seed, o = {}) {
  const r = rng(seed), y = L.groundY(x, z), lean = o.lean || .12; for (let k = 0; k < 4; k++) { const t = k / 4; yield* L.rock({ seed: seed + k, c: [x + lean * t * h, y + h * (t + .10), z + .05 * Math.sin(k * 2)], s: [.17 * (1 - t * .45) * (o.stout || 1), h * .20, .16 * (1 - t * .45) * (o.stout || 1)], ry: k, detail: 11, dens: 150, moss: .5, tree: 1, at: o.at, planes: 11, col: o.bark || hex(0x7d6a58) }); }
  for (const [a, b, c, s] of o.heaps || [[0, .98, 0, 1], [-.72, .80, .22, .72], [.70, .86, -.10, .76], [.10, 1.32, -.12, .74], [-.30, 1.12, -.42, .66]]) { L.shrub(x + lean * h + a * w, z + c * w, w * s * .78, w * s * .66, cols, Math.floor(560 * s * w * w), { at: o.at, dark: o.dark || hex(0x3c5a2f), leaf: 1.35 * (.75 + .35 * w), y: y + h * b, whole: 1 }); yield; }
}
// water that belongs to a stream: deep near the middle, "minus a bit" on the banks
const streamWet = near => (x, z, y) => { const { q, d } = near(x, z); return (q.y - y) * smooth(q.w * 1.6, q.w * 1.2, d) - 0.2 * smooth(q.w * 1.2, q.w * 1.6, d); };
const onStream = (stream, a, b) => () => { const q = stream.q[Math.floor(stream.q.length * (a + b * Math.random()))], o = (Math.random() - .5) * q.w * 1.1; return { x: q.x - q.tz * o, y: q.y, z: q.z + q.tx * o }; };

// a few purple flowers, in clumps; they have their own dice, so nothing else moves to make room for them
const violets = (L, seed, clumps, cols, dry, tall = .20, bushes = []) => {
  const r0 = L.r, r = L.r = rng(seed), C = cols.map(hex);
  for (const [cx, cz, n] of clumps) for (let i = 0, made = 0; i < n * 6 && made < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * .46, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (!dry(x, z)) continue; made++;
    const y = L.solidY(x, z) + .12 + tall * (1 - d) * (.5 + .7 * r()), c = pick(r, C); L.flower(x, y, z, c, 1.55); if (r() < .7) L.flower(x + (r() - .5) * .03, y - .07, z, c, 1.25); // two tiers to a stem
  }
  for (const [x, z, s] of bushes) L.shrub(x, z, s, s * .72, [...C, hex(0x8d9a6a)], Math.floor(420 * s), { dark: hex(0x5a5068), leaf: .8 });
  L.r = r0;
};

// ================================================================ the meadow
// Long grass and flowers, an old rail fence, a tree in blossom, and a brook that comes down behind.
function* meadow() {
  const stream = makeStream({
    path: [[7.4, -5.9], [5.6, -4.8], [4.0, -3.95], [2.5, -3.55], [.9, -3.45], [-.8, -3.65], [-2.5, -3.25], [-3.9, -2.05], [-4.9, -.45], [-5.7, 1.3], [-7.4, 3.0]],
    width: [.50, .52, .46, .62, .74, .70, .62, .66, .74, .72, .80], y0: .74, falls: [{ at: [4.1, -4.0], w: .34, drop: .34 }, { at: [-1.6, -3.55], w: .34, drop: .24 }],
  }), near = stream.near;
  const L = new Land({
    seed: 77, near, wet: streamWet(near),
    tint: { stones: [hex(0xb3aca0), hex(0xa2a3a6), hex(0xbab09d), hex(0x979ba4)] },
    terrain: (x, z) => {
      const { q, d } = near(x, z), n = fbm2(x * .5 + 20, z * .5 + 20, 4, 0, 0, 3) - .5, n2 = fbm2(x * 1.7 + 9, z * 1.7 + 9, 2, 0, 0, 8) - .5, edge = q.w * (1 + n * .5);
      let P = .12 + .62 * smooth(-1.6, -5.4, z - .12 * x) + .30 * smooth(2.8, 6.4, x) + .16 * smooth(3.2, 5.6, z) + n * .46 + n2 * .10; P = lerp(P, .10 + n2 * .025, stall(x, z));
      const bank = lerp(q.y + .16 + n2 * .10, Math.max(P, q.y + .16), smooth(0, 1.1, d - edge)); return lerp(bank, q.y - .30, smooth(edge * 1.12, edge * .34, d));
    },
  });
  yield* L.bake(); L.ground();
  const { r } = L, groundY = (x, z) => L.groundY(x, z), wetAt = (x, z) => L.wetAt(x, z), solidY = (x, z, b) => L.solidY(x, z, b), groundN = (x, z) => L.groundN(x, z);

  for (const o of [
    { seed: 11, c: [3.65, .30, -3.05], s: [.62, .46, .50], ry: .45, detail: 18, crack: .5, moss: .6 }, { seed: 23, c: [4.75, .55, -3.55], s: [.52, .50, .46], ry: 1.2, detail: 16, moss: .9 }, { seed: 31, c: [-2.75, .16, -2.35], s: [.48, .36, .42], ry: .3, detail: 16, moss: .5, col: hex(0xaeaba4) },
    { seed: 42, c: [-4.55, .10, -2.45], s: [.62, .50, .56], ry: .8, detail: 16, moss: .5 }, { seed: 47, c: [1.75, .30, -4.35], s: [.52, .42, .46], ry: 2, detail: 14, moss: .4 }, { seed: 53, c: [-1.75, .28, -4.45], s: [.56, .46, .50], ry: .2, detail: 14, moss: .8 },
    { seed: 61, c: [4.45, .10, 2.15], s: [.46, .30, .38], ry: .4, detail: 14, moss: .5 }, { seed: 67, c: [-3.95, -.02, 2.95], s: [.50, .30, .40], ry: 2.6, detail: 14, moss: .6 }, { seed: 71, c: [-3.55, -.05, 3.35], s: [.24, .17, .20], ry: .9, detail: 10 },
  ]) yield* L.rock(o);
  yield* fence(L, [[-1.95, -2.08], [-.75, -2.22], [.50, -2.22], [1.75, -2.08], [2.90, -1.72]], 500);
  for (let i = 0, made = 0; i < 500 && made < 40; i++) { const a = r() * 6.283, d = 2.4 + r() * 4.4, x = Math.cos(a) * d, z = Math.sin(a) * d, w = wetAt(x, z), n = near(x, z); if (!room(x, z, 2.9, 1.9) || (n.d - n.q.w > .6 && r() < .85)) continue; const s = .07 + .16 * r() * r(); yield* L.rock({ seed: 300 + i, c: [x, groundY(x, z) + s * .15, z], s: [s * 1.2, s * .75, s], ry: r() * 6, detail: 5, dens: 90, wet: w > .08 ? 1 : 0, moss: .4, planes: 9 }); made++; }
  for (let i = 0, made = 0; i < 900 && made < 120; i++) { const q = stream.q[Math.floor(260 * r())], o = (r() < .5 ? -1 : 1) * q.w * (.35 + .7 * r()), x = q.x - q.tz * o, z = q.z + q.tx * o; if (Math.hypot(x, z) > 7) continue; const s = .045 + .08 * r(); yield* L.rock({ seed: 900 + i, c: [x, groundY(x, z) + s * .2, z], s: [s * 1.35, s * .65, s], ry: r() * 6, detail: 2, dens: 0, moss: 0, planes: 8, col: pick(r, [hex(0x9c7a4c), hex(0x8b8a62), hex(0xa88d66), hex(0x7b7a6a)]) }); made++; }
  yield* tree(L, -5.55, -2.25, 1.95, 1.0, [hex(0xf6dcd6), hex(0xf0bfc0), hex(0xfaf0e6), hex(0xe7a3aa), hex(0x9fb25a)], 610, { dark: hex(0xa8707a), lean: .08, at: [-3.9, -1.7] }); // over the brook, well clear of the tail
  L.finishRocks(); yield;

  const GRASS = [hex(0x9db04a), hex(0x7f9a40), hex(0xb2b654), hex(0x6a8a3c), hex(0x8fa648), hex(0xa7a258), hex(0x5d7a38)], BED = [hex(0x7a6a44), hex(0x978256), hex(0x5f5a3e), hex(0x8f6d42)];
  for (let i = 0; i < 15500; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 7.9, x = Math.cos(a) * d, z = Math.sin(a) * d, w = wetAt(x, z), n = groundN(x, z), p = V(x, groundY(x, z), z), t = V(-Math.sin(a), 0, Math.cos(a)); if (i % 200 === 199) yield;
    t.addScaledVector(n, -t.dot(n)).normalize().applyAxisAngle(n, (r() - .5) * (d > 5 ? .35 : 1.5)); const s = (.14 + .24 * r()) * (d > 5 ? 1.7 : 1) * (w > .02 ? .8 : 1), k = fbm2(x * .7 + 50, z * .7 + 50, 3, 0, 0, 2);
    let c = w > -.02 ? pick(r, BED) : mixc(pick(r, GRASS), hex(0xd2c465), smooth(.5, .7, k) * .45); if (d > 5.1 && r() < .2) c = pick(r, [hex(0xb98f5e), hex(0xc6b06a), hex(0x8c9a4a)]);
    L.st.add(p, n, t, s, s * (.22 + .24 * r()), jitter(r, c, .10, .03), { brush: r() < .5 ? 1 : (r() < .6 ? 0 : 2), seed: r(), at: w > 0 ? [x + .01, z] : null });
  }
  const LEAF = [hex(0x7f9a3c), hex(0x96ab46), hex(0x5f8036), hex(0xb0b852)], DARK = [hex(0x55743a), hex(0x6a8640), hex(0x466332), hex(0x86943f)], HAY = [hex(0xe2c878), hex(0xd1b25e), hex(0xefdc9a), hex(0xbc9a4c)];
  for (const [x, z, s, h, c] of [[-4.75, -3.55, .80, .66, DARK], [-3.35, -4.65, .75, .55, LEAF], [.25, -4.75, .70, .48, DARK], [2.95, -4.95, .75, .60, LEAF], [5.45, -2.45, .75, .58, DARK], [5.55, -.75, .60, .46, LEAF], [-5.35, -1.75, .55, .42, LEAF], [5.05, 2.95, .55, .38, DARK], [-4.75, 3.65, .55, .36, LEAF], [2.75, 4.55, .48, .30, LEAF], [-1.65, 4.75, .50, .30, DARK]]) { if (wetAt(x, z) < -.02) L.shrub(x, z, s, h, c, Math.floor(520 * s * (.6 + h))); yield; }
  L.shrub(-3.05, .35, .60, .44, HAY, 640, { dark: hex(0x9a7a3c), brush: 0, leaf: 1.05 }); L.shrub(-3.45, .80, .36, .22, HAY, 260, { dark: hex(0x9a7a3c), brush: 0, leaf: 1 }); // a heap of hay
  for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = 2.6 + r() * 3.8, x = Math.cos(a) * d, z = Math.sin(a) * d; if (wetAt(x, z) > -.08 || !room(x, z, 3, 2)) continue; L.shrub(x, z, .13 + .14 * r(), .07 + .08 * r(), r() < .5 ? LEAF : DARK, 30); }
  for (let i = 0, made = 0; i < 1600 && made < 210; i++) { const a = r() * 6.283, d = 1.2 + r() * 5.2, x = Math.cos(a) * d, z = Math.sin(a) * d, k = fbm2(x * .8 + 70, z * .8 + 70, 2, 0, 0, 5); if (wetAt(x, z) > -.07 || k < .47 || !room(x, z, 2.1, 1.0)) continue; made++; L.flower(x, solidY(x, z) + (room(x, z, 2.7, 1.7) ? .12 + .16 * r() : .05), z, pick(r, k > .58 ? [hex(0xf6c94a), hex(0xfbe08a), hex(0xfff6dc)] : [hex(0xfbf6e4), hex(0xfff9ec), hex(0xe9958e), hex(0xf0b9ae)]), room(x, z, 2.7, 1.7) ? 1 : .7); }
  violets(L, 4021, [[-2.55, 2.05, 14], [2.95, 1.75, 13], [4.30, .62, 12], [-3.95, -.85, 9], [1.62, 2.72, 12], [-1.1, 3.05, 10], [2.15, -2.75, 9]], [0x9a72c4, 0xb48fd6, 0x8359b0, 0xc7a5dc], (x, z) => wetAt(x, z) < -.05);
  L.finishStrokes(); yield;

  const pal = [hex(0x8fa63e), hex(0xa8b248), hex(0x72902f), hex(0xc0b856), hex(0x66853a)];
  for (const [x, z, n, h] of [[-2.75, 1.85, 60, .55], [-1.75, 2.75, 80, .55], [.45, 2.95, 70, .50], [2.15, 2.45, 70, .55], [3.25, 1.35, 70, .60], [3.55, -.35, 60, .60], [-3.75, -.65, 60, .60], [-2.45, -1.55, 50, .60], [-.25, -1.85, 50, .50], [1.45, -1.75, 50, .55], [2.65, -2.45, 60, .65], [4.55, 1.35, 80, .75], [4.75, -1.45, 70, .75], [-4.45, 1.75, 80, .75], [-3.15, 3.95, 70, .7], [.25, 4.25, 70, .6], [3.65, 3.45, 80, .7], [-5.15, -2.95, 60, .7], [1.05, -4.55, 60, .65], [-2.65, -4.25, 60, .65]]) { L.tuft(x, z, n, h, .24, pal); L.tuft(x + (r() - .5) * .7, z + (r() - .5) * .7, n * .55, h * .75, .2, pal); yield; }
  for (let i = 0, made = 0; i < 1500 && made < 230; i++) { if (i % 40 === 39) yield; const a = r() * 6.283, d = .4 + Math.sqrt(r()) * 6.2, x = Math.cos(a) * d, z = Math.sin(a) * d; if (wetAt(x, z) > -.03) continue; const far = room(x, z, 2.7, 1.7); L.tuft(x, z, far ? 14 + r() * 16 : 9 + r() * 7, far ? .20 + .28 * r() : .08 + .07 * r(), .13, pal); made++; }
  L.finishGrass();
  return L.done({ water: L.ribbon(stream), spring: onStream(stream, .33, .42) });
}

// ================================================================ the mountainside
// A grassy shelf above a cold tarn. The stream comes off the high ground behind, falls past the shelf, and rests.
function* mountain() {
  const stream = makeStream({
    path: [[5.3, -7.2], [4.85, -5.3], [4.35, -4.0], [4.20, -2.8], [4.15, -1.75], [4.25, -0.2], [3.70, 1.95], [1.70, 3.35], [-1.0, 3.85], [-3.7, 4.10], [-7.2, 5.2]],
    width: [0.70, 0.66, 0.64, 0.52, 0.98, 1.72, 1.70, 1.35, 1.10, 0.90, 0.95],
    y0: 1.42, falls: [{ at: [4.5, -4.35], w: .36, drop: .26 }, { at: [4.13, -2.28], w: .46, drop: 2.16 }, { at: [-4.7, 4.35], w: .5, drop: .40 }],
  }), near = stream.near, TARN = -1.0;
  const ledge = (h, k) => { const f = h / k, i = Math.floor(f); return (i + smooth(.30, .78, f - i)) * k; };
  const L = new Land({
    seed: 41, near, wet: streamWet(near), tn: 236,
    tint: { cool: hex(0x5f6d8a), pale: hex(0xd9d3c8), under: hex(0x4d6468), stones: [hex(0x9a9ca4), hex(0xa9a7a6), hex(0x8b919e), hex(0xb0aaa0), hex(0x949398)], a: hex(0xc08a3c), b: hex(0x55688f), c: hex(0xf0ebe0), d: hex(0xa6a24a) },
    terrain: (x, z) => {
      const { q, d } = near(x, z), n = fbm2(x * .5 + 40, z * .5 + 11, 4, 0, 0, 14) - .5, n2 = fbm2(x * 1.6 + 9, z * 1.6 + 29, 3, 0, 0, 18) - .5, edge = q.w * (1 + n * .45);
      const back = smooth(.4, -5.4, z - .25 * x), front = smooth(1.7, 3.3, z + .10 * Math.abs(x));
      let P = .22 + back * lerp(.62, 1.62, smooth(-3.2, 3.2, x)) + .22 * smooth(-1.5, -4, x);
      P = lerp(P, -.46 + .14 * smooth(-1, -5, x), front) + n * lerp(.75, .40, front); P = lerp(P, ledge(P, .46), .72) + n2 * .10; // the slope climbs in ledges
      P = lerp(P, Math.min(P, .45 + .3 * n), smooth(4.3, 6.6, Math.hypot(x - .7, z + .7))); P = lerp(P, .18 + n2 * .03, stall(x, z, 2.9, 1.75)); // and eases off toward the edge of the sheet
      const bank = lerp(q.y + .20 + n2 * .12, Math.max(P, q.y + .24 + n2 * .10), smooth(0, 1.35, d - edge));
      return lerp(bank, q.y - lerp(.26, .80, smooth(-.4, -.95, q.y)) - .20 * q.foam, smooth(edge * 1.10, edge * .36, d));
    },
  });
  yield* L.bake();
  L.ground({ a: [.42, .43, .23], b: [.68, .61, .34], c: [.56, .45, .39], d: [.28, .35, .25], bed: [.24, .29, .31], bed2: [.44, .46, .44], cliff: [.50, .51, .56], steep: 1 });
  const { r } = L, groundY = (x, z) => L.groundY(x, z), wetAt = (x, z) => L.wetAt(x, z), solidY = (x, z, b) => L.solidY(x, z, b), groundN = (x, z) => L.groundN(x, z);

    for (const o of [
    // the edge of the shelf
    { seed: 12, c: [-2.35, -.72, 2.35], s: [.90, .80, .62], ry: .5, detail: 20, crack: .9, accent: 1 }, { seed: 15, c: [-.75, -.80, 2.55], s: [1.05, .82, .56], ry: .1, detail: 20, crack: .8, big: 1.2, accent: 1 }, { seed: 18, c: [1.00, -.86, 2.35], s: [.95, .88, .60], ry: 2.9, detail: 20, crack: .6, accent: 1 }, { seed: 22, c: [2.55, -.80, 1.05], s: [.70, .90, .66], ry: .7, detail: 18, crack: .5, accent: 1 },
    // the walls of the fall
    { seed: 28, c: [3.12, -.35, -2.50], s: [.74, 1.72, .84], ry: .3, detail: 20, crack: .6, big: 1.2 }, { seed: 33, c: [5.22, -.30, -2.42], s: [.80, 1.82, .92], ry: 1.9, detail: 20, crack: .6, big: 1.2 }, { seed: 36, c: [2.92, -.75, -1.55], s: [.50, .82, .50], ry: 1.2, detail: 14 },
    { seed: 37, c: [4.02, 1.02, -2.62], s: [.17, .30, .20], ry: .5, detail: 10, moss: .1 }, { seed: 40, c: [4.34, -.62, -1.98], s: [.26, .62, .24], ry: 1.5, detail: 12, moss: .1 },
    { seed: 39, c: [5.30, -.92, -1.10], s: [.76, .82, .60], ry: 2.4, detail: 16 }, { seed: 44, c: [3.42, -1.02, -1.25], s: [.34, .32, .30], ry: .4, detail: 12, moss: .1 }, { seed: 46, c: [4.62, -1.02, -1.15], s: [.30, .28, .28], ry: 2.4, detail: 12, moss: .1 },
    // the high ground
    { seed: 52, c: [2.05, .62, -3.45], s: [1.02, .95, .80], ry: 2.2, detail: 18 }, { seed: 55, c: [-1.05, .55, -3.85], s: [1.15, .92, .82], ry: .6, detail: 18, crack: .6 }, { seed: 58, c: [-3.55, .35, -2.55], s: [1.10, .95, .85], ry: 1.4, detail: 18 }, { seed: 63, c: [-4.35, -.05, -.35], s: [.95, .85, .80], ry: 2.8, detail: 16 }, { seed: 66, c: [3.35, .95, -4.55], s: [.70, .62, .60], ry: .2, detail: 14 },
    // round the tarn
    { seed: 72, c: [3.35, -1.02, .25], s: [.50, .40, .42], ry: .3, detail: 14, moss: .1 }, { seed: 75, c: [5.65, -.85, .55], s: [.95, .72, .85], ry: 1.7, detail: 18 }, { seed: 78, c: [4.35, -.95, 2.95], s: [.90, .56, .66], ry: .6, detail: 16 }, { seed: 81, c: [1.05, -1.0, 4.95], s: [.95, .52, .58], ry: .15, detail: 16 }, { seed: 84, c: [-3.75, -.60, 2.15], s: [.92, .85, .70], ry: 2.2, detail: 16, crack: .5 }, { seed: 87, c: [-2.15, -.95, 5.05], s: [.72, .46, .52], ry: 2.1, detail: 14 }, { seed: 91, c: [-5.35, -.55, 2.05], s: [.85, .70, .75], ry: .8, detail: 14 },
  ]) yield* L.rock(o);
  // blocks along every ledge
  for (let i = 0, made = 0; i < 2600 && made < 78; i++) {
    const a = r() * 6.283, d = 2.1 + r() * 4.6, x = Math.cos(a) * d, z = Math.sin(a) * d; if (groundN(x, z).y > .70 || wetAt(x, z) > -.02 || !room(x, z, 2.7, 1.8)) continue;
    const s = .22 + .40 * r(); yield* L.rock({ seed: 400 + i, c: [x, groundY(x, z) - s * .22, z], s: [s * 1.25, s * (.75 + .6 * r()), s], ry: r() * 6, detail: 7, dens: 52, planes: 10, moss: .5, crack: r() < .3 ? .6 : 0 }); made++;
  }
  // scree, and stones under the water
  for (let i = 0, made = 0; i < 1200 && made < 150; i++) {
    const a = r() * 6.283, d = 1.9 + r() * 5, x = Math.cos(a) * d, z = Math.sin(a) * d, w = wetAt(x, z); if (w > .5 && r() < .5 || !room(x, z, 2.7, 1.8)) continue;
    const s = .05 + .13 * r() * r(); yield* L.rock({ seed: 900 + i, c: [x, groundY(x, z) + s * .15, z], s: [s * 1.3, s * .72, s], ry: r() * 6, detail: 3, moss: .2, planes: 8, wet: w > .06 ? 1 : 0 }); made++;
  }
  // a cairn someone left on the shoulder
  { let y = groundY(-3.05, -1.05); y = Math.max(y, solidY(-3.05, -1.05)); for (const [s, h, k] of [[.25, .11, 0], [.20, .10, 1], [.165, .085, 2], [.12, .075, 3], [.08, .06, 4]]) { yield* L.rock({ seed: 700 + k, c: [-3.05 + (r() - .5) * .04, y + h * .72, -1.05 + (r() - .5) * .04], s: [s, h, s * .86], ry: k * 1.3, detail: 9, dens: 150, moss: 0, flat: .8, col: pick(r, [hex(0xb7b0a6), hex(0x9a9daa), hex(0xa89f92)]) }); y += h * 1.32; } }
  yield* tree(L, -2.95, -2.05, 1.75, .80, [hex(0x4d6e4a), hex(0x64824f), hex(0x3f5f45), hex(0x7c9258)], 620, { dark: hex(0x2c4a3a), bark: hex(0x7a6858), lean: .10, heaps: [[0, .52, 0, 1.05], [0, .80, 0, .90], [0, 1.06, 0, .72], [0, 1.30, 0, .52], [0, 1.52, 0, .32]] });
  L.finishRocks(); yield;

  const MEADOW = [hex(0x9d9a54), hex(0xb0a05c), hex(0x7f8a4c), hex(0x8f8352), hex(0x667146), hex(0xb89f62), hex(0x8a7d64)], FACE = [hex(0x8f929c), hex(0x75798a), hex(0xa7a49f), hex(0x666d80), hex(0xb7b2a6)], BED = [hex(0x55646a), hex(0x6c7672), hex(0x47565e), hex(0x7f8278)];
  for (let i = 0; i < 15000; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 7.9, x = Math.cos(a) * d, z = Math.sin(a) * d; if (i % 200 === 199) yield;
    const w = wetAt(x, z), n = groundN(x, z), steep = n.y < .76, p = V(x, groundY(x, z), z), t = steep && r() < .6 ? V(0, 1, 0) : V(-Math.sin(a), 0, Math.cos(a)); t.addScaledVector(n, -t.dot(n)).normalize(); t.applyAxisAngle(n, (r() - .5) * (d > 5 ? .5 : 1.4));
    const s = (.14 + .24 * r()) * (d > 5 ? 1.6 : 1) * (w > .02 ? .8 : 1), k = fbm2(x * .7 + 50, z * .7 + 50, 3, 0, 0, 2);
    let c = w > -.02 ? pick(r, BED) : steep ? mixc(pick(r, FACE), hex(0xa58a50), r() < .12 ? .45 : 0) : mixc(pick(r, MEADOW), hex(0xc4a65c), smooth(.5, .7, k) * .45); if (d > 5.1 && r() < .18) c = pick(r, [hex(0x9a8468), hex(0xb0a28c), hex(0x7f7f8c)]);
    L.st.add(p, n, t, s, s * (.22 + .24 * r()), jitter(r, c, .10, .03), { brush: r() < .5 ? 1 : (r() < .6 ? 0 : 2), seed: r(), at: w > 0 ? [x + .01, z] : null });
  }
  // heather, juniper and gold bilberry
  const HEATH = [hex(0x8d6a86), hex(0xa57d95), hex(0x6f5a72), hex(0x7c7a4c)], JUNIPER = [hex(0x3f5f45), hex(0x53704a), hex(0x34503f), hex(0x6d8052)], GOLD = [hex(0xc39a3e), hex(0xd8b14e), hex(0xa0803a), hex(0x8a8540)];
  const dry = (x, z) => wetAt(x, z) < -.06 && room(x, z, 2.5, 1.5);
  for (const [x, z, s, h, c] of [[-4.15, -2.95, .62, .42, HEATH], [-4.25, -1.55, .70, .46, GOLD], [1.05, -3.15, .60, .42, JUNIPER], [2.55, -3.35, .52, .40, GOLD], [-.35, -4.95, .75, .50, HEATH], [2.55, -5.75, .70, .50, JUNIPER], [-2.35, -4.45, .72, .50, JUNIPER], [-4.75, .95, .60, .42, HEATH], [-3.85, 2.45, .45, .30, GOLD], [5.75, -.55, .60, .46, HEATH], [5.35, 1.65, .55, .40, GOLD], [3.45, 3.75, .50, .34, HEATH], [-.55, 4.75, .55, .34, JUNIPER], [-2.85, 1.65, .36, .24, GOLD], [-5.55, -2.75, .7, .5, JUNIPER], [2.35, 4.75, .5, .34, GOLD]]) { if (wetAt(x, z) < 0) L.shrub(x, z, s, h, c, Math.floor(540 * s * (.6 + h)), { dark: c === HEATH ? hex(0x3a3040) : c === GOLD ? hex(0x5a4a22) : hex(0x1f3a30), leaf: .86 }); yield; }
  for (let i = 0; i < 64; i++) { const a = r() * 6.283, d = 1.9 + r() * 4.4, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!dry(x, z)) continue; const c = pick(r, [HEATH, GOLD, JUNIPER, HEATH]); L.shrub(x, z, .13 + .16 * r(), .07 + .09 * r(), c, 34, { dark: hex(0x3a3630), leaf: .8 }); }
  yield;
  // edelweiss, gentian and arnica
  for (let i = 0, made = 0; i < 900 && made < 90; i++) { const a = r() * 6.283, d = 2 + r() * 4.2, x = Math.cos(a) * d, z = Math.sin(a) * d, k = fbm2(x * .9 + 70, z * .9 + 70, 2, 0, 0, 5); if (!dry(x, z) || k < .5) continue; made++; L.flower(x, solidY(x, z) + .07 + .09 * r(), z, pick(r, [hex(0xfaf6ea), hex(0xfaf6ea), hex(0x6a78c4), hex(0xf0c64e)])); }
  L.finishStrokes(); yield;

  const pal = [hex(0xb79c48), hex(0xc9ad58), hex(0x93904a), hex(0xd6bd74), hex(0x7d8446)], straw = hex(0xe2cd92);
  for (const [x, z, n, h] of [[-3.05, .35, 60, .50], [-3.45, -.95, 70, .65], [-.45, -1.75, 50, .5], [1.15, -1.65, 50, .5], [-2.15, -2.75, 60, .6], [.45, -2.75, 60, .55], [1.75, -2.35, 50, .5], [3.05, -4.35, 60, .55], [-4.25, 1.75, 70, .6], [-3.05, 2.65, 50, .5], [5.05, 1.35, 80, .7], [5.35, -.15, 60, .6], [3.75, 3.45, 80, .7], [2.05, 4.25, 60, .55], [.25, 4.35, 60, .5], [-1.45, 4.35, 70, .6], [-3.35, 4.55, 60, .55], [-.95, -4.75, 60, .55], [-4.85, -1.15, 60, .6], [5.65, -4.55, 60, .6]]) { L.tuft(x, z, n, h, .24, pal, straw, .3); L.tuft(x + (r() - .5) * .7, z + (r() - .5) * .7, n * .55, h * .75, .2, pal, straw, .3); yield; }
  for (let i = 0, made = 0; i < 1100 && made < 165; i++) { if (i % 40 === 39) yield; const a = r() * 6.283, d = 1.9 + r() * 4.9, x = Math.cos(a) * d, z = Math.sin(a) * d; if (wetAt(x, z) > -.03 || groundN(x, z).y < .6 || !room(x, z, 2.5, 1.5)) continue; L.tuft(x, z, 12 + r() * 16, .16 + .24 * r(), .13, pal, straw, .3); made++; }
  for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()); L.tuft(Math.cos(a) * d * 2.5, Math.sin(a) * d * 1.5, 9 + r() * 7, .08 + .07 * r(), .13, pal, straw, .2); }
  L.finishGrass();
  return L.done({ water: L.ribbon(stream), spring: onStream(stream, .42, .30) });
}

// ================================================================ the seashore
// A headland with the sea on three sides. o is the distance offshore, a the distance along the shore.
const SPINE = { x: -7.5, z: -3.6, dx: .9035, dz: .4286, L: 8.36 };
function coast(x, z) {
  const dx = x - SPINE.x, dz = z - SPINE.z, s = dx * SPINE.dx + dz * SPINE.dz, side = dz * SPINE.dx - dx * SPINE.dz, sc = clamp(s, -4, SPINE.L), ex = s - sc, d = Math.max(1e-4, Math.hypot(ex, side));
  const R0 = lerp(3.5, 2.95, smooth(.25, .95, sc / SPINE.L)), R = R0 + (fbm2(x * .55 + 31, z * .55 + 7, 3, 0, 0, 12) - .5) * 1.5 * lerp(1, .12, smooth(.1, 2.4, d - R0)), // ragged at the edge of the land, smooth out at sea
    a = Math.sign(side || 1) * (ex > 0 ? Math.atan2(Math.abs(side), ex) * 2.5 : 3.93 + SPINE.L - sc);
  return { o: d - R, a, tx: (ex * SPINE.dx - side * SPINE.dz) / d, tz: (ex * SPINE.dz + side * SPINE.dx) / d };
}
// the swell, rolling in toward the shore; the water shader in shaders.js has the same line
export const swell = (o, a, t) => { const p = o * 2.5 + t * 1.05 + .6 * Math.sin(a * .7) + .35 * Math.sin(a * 1.9 + 1.3), s = .5 + .5 * Math.sin(p); return .085 * (s * s * 1.5 - .45) * smooth(-.6, 1.2, o) + .020 * Math.sin(a * 1.3 - t * .8 + o * .9) * smooth(0, 2, o); };
function* shore() {
  const near = (x, z) => { const f = coast(x, z), tx = f.tx * .55 - f.tz * .84, tz = f.tz * .55 + f.tx * .84; return { q: { x, z, tx, tz, y: swell(f.o, f.a, U.uTime.value), w: 9, foam: 0, slow: .5 }, d: 0 }; }; // things drift out and along
  const L = new Land({
    seed: 63, near, wet: (x, z, y) => -y,
    tint: { cool: hex(0x7d7480), pale: hex(0xe4d3b8), under: hex(0x4f6a5c), stones: [hex(0xb09a80), hex(0x9c8c7c), hex(0xbca88c), hex(0x8f8580), hex(0xa7907a)], a: hex(0xc07f45), b: hex(0x7c7394), c: hex(0xf2e6d0), d: hex(0x9a8a4a) },
    terrain: (x, z) => {
      const { o } = coast(x, z), n = fbm2(x * .6 + 3, z * .6 + 17, 4, 0, 0, 23) - .5, n2 = fbm2(x * 1.9 + 5, z * 1.9 + 9, 2, 0, 0, 28) - .5, k = -o;
      const y = o > 0 ? .02 - .17 * o - .55 * smooth(.8, 3.2, o) + n2 * .10 * smooth(0, .8, o) : .02 + .15 * k + .75 * smooth(.95, 2.5, k) * (.55 + 1.1 * n + .5) + n2 * .07 * smooth(.3, 1, k);
      return lerp(y, .30 + n2 * .035, stall(x, z, 2.35, 1.75));
    },
  });
  // the tide leaves a dark, weedy band round every stone
  L.stain = (c, p, r) => { const k = noise(p); return p.y < .13 + k * .16 ? mixc(c, hex(0x3d4238), .62) : p.y < .30 + k * .20 ? mixc(c, hex(0xe8dfcc), .30 * k) : c; };
  const noise = p => fbm2(p.x * 1.3 + 9, p.z * 1.3 + p.y + 9, 2, 0, 0, 3);
  yield* L.bake();
  L.ground({ a: [.52, .54, .28], b: [.74, .70, .40], c: [.83, .72, .50], d: [.34, .42, .26], bed: [.72, .60, .42], bed2: [.90, .80, .60], cliff: [.70, .58, .44], steep: .6, sand: .34, deep: .85 });
  const { r } = L, groundY = (x, z) => L.groundY(x, z), wetAt = (x, z) => L.wetAt(x, z), solidY = (x, z, b) => L.solidY(x, z, b), groundN = (x, z) => L.groundN(x, z);

  for (const o of [
    { seed: 13, c: [-3.05, .12, 1.95], s: [.70, .42, .50], ry: .45, detail: 18, crack: .8, moss: .1 }, { seed: 17, c: [-2.95, .26, -2.35], s: [.95, .66, .72], ry: 1.2, detail: 18, moss: .4 }, { seed: 21, c: [2.05, -.10, -2.55], s: [.62, .48, .50], ry: .8, detail: 16, moss: .1 },
    // the stacks out in the water
    { seed: 27, c: [4.35, -.35, -2.75], s: [.86, 2.55, .80], ry: .4, flat: .80, detail: 24, crack: 1, moss: .8, big: 1.25, planes: 19 }, { seed: 29, c: [4.95, -.35, -3.25], s: [.52, 1.35, .50], ry: 1.1, flat: .85, detail: 18, crack: .6, moss: .6 }, { seed: 30, c: [3.95, -.30, -2.20], s: [.44, .78, .40], ry: 2.2, detail: 14, moss: .1 }, { seed: 32, c: [3.15, -.30, -3.95], s: [.62, 1.65, .58], ry: 1.7, flat: .84, detail: 18, crack: .7, moss: .7, planes: 17 }, { seed: 35, c: [5.35, -.25, -1.75], s: [.52, .86, .46], ry: 2.6, detail: 16, moss: .2 }, { seed: 38, c: [3.55, -.22, -1.85], s: [.42, .50, .36], ry: .9, detail: 14, moss: 0 },
    { seed: 43, c: [4.55, -.20, .75], s: [.56, .48, .44], ry: .3, detail: 16, moss: 0 }, { seed: 45, c: [4.95, -.26, 1.25], s: [.34, .36, .32], ry: 1.3, detail: 12, moss: 0 }, { seed: 49, c: [1.55, -.30, 3.75], s: [.62, .46, .48], ry: 2.0, detail: 14, moss: 0 }, { seed: 54, c: [.85, -.34, 4.05], s: [.34, .40, .32], ry: .6, detail: 12, moss: 0 }, { seed: 57, c: [-3.95, .05, 2.75], s: [.52, .36, .44], ry: 2.6, detail: 14, moss: 0 }, { seed: 62, c: [-.35, -.14, -3.15], s: [.66, .55, .52], ry: 1.4, detail: 14, moss: 0 },
    { seed: 69, c: [-4.55, .45, -3.15], s: [.95, .70, .75], ry: .3, detail: 16, moss: .6 },
    // driftwood
    { seed: 640, c: [-1.55, .24, 2.25], s: [.80, .075, .085], ry: -.35, detail: 14, dens: 260, moss: 0, col: hex(0xc4b6a2) }, { seed: 641, c: [-1.15, .29, 2.16], s: [.34, .045, .05], ry: .75, detail: 10, dens: 260, moss: 0, col: hex(0xb8a994) },
  ]) yield* L.rock(o);
  for (let i = 0, made = 0; i < 900 && made < 60; i++) { // stones in the wash
    const a = r() * 6.283, d = 2 + r() * 4.4, x = Math.cos(a) * d, z = Math.sin(a) * d, { o } = coast(x, z); if (Math.abs(o - .25) > .9 || (o > 0 && r() < .4) || !room(x, z, 2.5, 1.6)) continue;
    const s = .07 + .20 * r() * r(); yield* L.rock({ seed: 300 + i, c: [x, groundY(x, z) + s * .12, z], s: [s * 1.25, s * .7, s], ry: r() * 6, detail: 5, dens: 90, moss: 0, planes: 9, wet: o > .5 ? 1 : 0 }); made++;
  }
  L.stain = (c, p) => mixc(c, hex(0x8c7a66), p.y < .10 ? .35 : 0);
  for (let i = 0, made = 0; i < 2400 && made < 130; i++) { // shingle and shells along the tide line
    const a = r() * 6.283, d = 1.8 + r() * 5, x = Math.cos(a) * d, z = Math.sin(a) * d, { o } = coast(x, z); if (o > .5 || o < -1.0 || solidY(x, z, true) > groundY(x, z) + .05) continue;
    const s = .03 + .07 * r() * r(), c = pick(r, [hex(0xf4ead8), hex(0xe9c9b4), hex(0xb8aca2), hex(0xd4b48e), hex(0x98949a), hex(0xf0dcc6)]); yield* L.rock({ seed: 1200 + i, c: [x, groundY(x, z) + s * .25, z], s: [s * 1.35, s * .6, s], ry: r() * 6, detail: 2, moss: 0, planes: 8, col: c }); made++;
  }
  yield* fence(L, [[-4.15, -1.35], [-3.15, -1.72], [-2.05, -1.95]], 520, .54);
  L.finishRocks(); yield;

  const DUNE = [hex(0xa9a45a), hex(0x8c9450), hex(0xc4b472), hex(0x73824a), hex(0xd2c086)], SAND = [hex(0xe6cfa2), hex(0xd8bc8c), hex(0xeedcb6), hex(0xcbab7c), hex(0xe9d0ac)], WASH = [hex(0xb89a72), hex(0xa88a66), hex(0xc6a983), hex(0x93805f)];
  for (let i = 0; i < 15000; i++) {
    const an = r() * 6.283, d = Math.sqrt(r()) * 7.9, x = Math.cos(an) * d, z = Math.sin(an) * d; if (i % 200 === 199) yield;
    const f = coast(x, z); if (f.o > 1.5) continue; // out there it is only water
    const n = groundN(x, z), p = V(x, groundY(x, z), z), t = V(-f.tz, 0, f.tx); t.addScaledVector(n, -t.dot(n)).normalize(); t.applyAxisAngle(n, (r() - .5) * (f.o > -1.2 ? .5 : 1.5)); // sand is combed along the shore
    const s = (.15 + .26 * r()) * (d > 5 ? 1.6 : 1), up = p.y + (fbm2(x * 1.4 + 5, z * 1.4 + 5, 2, 0, 0, 6) - .5) * .35;
    let c = up < .07 ? pick(r, WASH) : up < .38 ? pick(r, SAND) : pick(r, DUNE); if (up > .05 && up < .16 && r() < .07) c = hex(0x5b5a3c); // weed on the tide line
    L.st.add(p, n, t, s, s * (.18 + .22 * r()), jitter(r, c, .07, .025), { brush: r() < .5 ? 1 : (r() < .6 ? 0 : 2), seed: r(), at: p.y < 0 ? [x + .01, z] : null });
  }
  const THRIFT = [hex(0xe79aa6), hex(0xf2b9bb), hex(0xd47f92), hex(0x8f9a5c)], SAGE = [hex(0x8f9d78), hex(0xa9b28a), hex(0x71835f), hex(0xc2c49a)], GORSE = [hex(0x5f7440), hex(0x76893f), hex(0x4b6238), hex(0xe3c24c)];
  const high = (x, z) => groundY(x, z) > .36 && room(x, z, 2.7, 1.8);
  for (const [x, z, s, h, c] of [[-3.45, -2.75, .72, .52, GORSE], [-3.95, -.95, .60, .44, SAGE], [-2.05, -2.05, .46, .34, THRIFT], [-3.25, -.35, .46, .32, THRIFT], [-4.95, -1.85, .75, .55, GORSE], [-5.25, -.55, .55, .42, SAGE], [-4.35, -4.05, .65, .48, SAGE], [-5.85, -3.05, .75, .55, GORSE], [-2.95, .35, .34, .22, SAGE], [-5.45, .15, .5, .36, THRIFT]]) { if (groundY(x, z) > .2) L.shrub(x, z, s, h, c, Math.floor(540 * s * (.6 + h)), { dark: c === GORSE ? hex(0x2a4028) : hex(0x55603f), leaf: .84 }); yield; }
  for (let i = 0; i < 90; i++) { const a = r() * 6.283, d = 2 + r() * 4.6, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!high(x, z)) continue; L.shrub(x, z, .12 + .16 * r(), .08 + .08 * r(), pick(r, [THRIFT, SAGE, THRIFT]), 34, { dark: hex(0x5a6540), leaf: .78 }); }
  for (let i = 0, made = 0; i < 900 && made < 80; i++) { const a = r() * 6.283, d = 2 + r() * 4.8, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!high(x, z)) continue; made++; L.flower(x, solidY(x, z) + .10 + .12 * r(), z, pick(r, [hex(0xfdf7ea), hex(0xf6d98a), hex(0xf0aeb4)])); }
  violets(L, 4407, [[-2.72, .62, 13], [-3.42, 1.32, 11], [-2.42, -.72, 11], [-3.95, -1.35, 9], [-2.25, -2.35, 9], [-4.35, .25, 8]], [0x9a7cc8, 0xb698da, 0x8462b4, 0xc9b0e0], (x, z) => groundY(x, z) > .20 && room(x, z, 2.6, 1.8), .42, [[-2.62, .78, .27], [-3.52, 1.22, .24], [-2.30, -1.02, .26], [-4.45, -.35, .30], [-3.05, -2.75, .28]]); // sea lavender
  { const [x, z] = [1.55, 1.92], y = solidY(x, z) + .02; for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283 + .4, t = V(Math.cos(a), 0, Math.sin(a)); L.st.add(V(x + t.x * .055, y + .012, z + t.z * .055), V(0, 1, 0), t, .13, .055, hex(0xe08a4c), { brush: 3, seed: .5 }); } } // a starfish
  L.finishStrokes(); yield;

  const pal = [hex(0x9aa560), hex(0xb7b574), hex(0x7f9058), hex(0xcabf82), hex(0x879a70)], straw = hex(0xe6d49a);
  for (const [x, z, n, h] of [[-2.75, -.75, 90, .85], [-3.55, .15, 90, .9], [-3.15, -1.75, 70, .8], [-4.45, -2.45, 90, .9], [-4.75, -.55, 90, .95], [-2.25, -2.65, 60, .7], [-5.35, -1.25, 80, .85], [-3.65, -3.65, 70, .8], [-4.35, .65, 70, .8], [-5.85, -2.15, 70, .8]]) { if (groundY(x, z) < .22) continue; L.tuft(x, z, n, h, .24, pal, straw, .35); L.tuft(x + (r() - .5) * .7, z + (r() - .5) * .7, n * .6, h * .8, .2, pal, straw, .35); yield; }
  for (const [x, z, n, h] of [[4.35, -2.75, 46, .34], [4.20, -2.60, 30, .28], [4.95, -3.25, 26, .24], [3.15, -3.95, 34, .28]]) L.tuft(x, z, n, h, .16, pal, straw, .3); // green caps on the stacks
  for (let i = 0, made = 0; i < 1600 && made < 150; i++) { if (i % 40 === 39) yield; const a = r() * 6.283, d = 1.9 + r() * 5, x = Math.cos(a) * d, z = Math.sin(a) * d; if (groundY(x, z) < .30 + .2 * r() || !room(x, z, 2.7, 1.8)) continue; L.tuft(x, z, 14 + r() * 18, .26 + .34 * r(), .13, pal, straw, .35); made++; }
  L.finishGrass();
  const spring = () => { for (let i = 0; i < 20; i++) { const a = Math.random() * 6.283, d = 2.4 + Math.random() * 2.6, x = Math.cos(a) * d, z = Math.sin(a) * d; if (L.wetAt(x, z) > .15) return { x, z, y: 0 }; } return null; };
  return L.done({ water: L.open(coast), sea: true, spring });
}

// ================================================================ how each place feels
// paper: bottom and top of the sheet; light and shade: how a colour is changed in sun and out of it;
// far: what is painted behind (1 peaks, 2 open sea, 3 wooded hills); look: where the camera rests; voice: where the water is heard from;
// small: on the first page, how far it is painted and how much of its far view it keeps
export const PLACES = {
  meadow: {
    build: meadow, horse: 'pony', small: [4.0, 3.85], reach: 6.5, far: 3, air: .26, look: { y: 0, zoom: 1, el: .17 }, voice: [.5, -3.4], sun: [.34, .80, .58], paper: [[.806, .776, .694], [.978, .946, .876]],
    light: [1.24, 1.13, .92], glow: [.045, .032, 0], shade: [[.30, .31, .43], [.47, .53, .68]], water: [[.030, .205, .225], [.085, .375, .350], [.40, .68, .62]],
    petals: [0xf6e7d2, 0xf3c3c0, 0xf6d98a, 0xfaf0ea],
  },
  mountain: {
    build: mountain, horse: 'arabian', trim: [.92, .42], small: [4.2, 4.3], far: 1, air: .50, look: { y: -.10, zoom: 1.05, el: .16, wide: 6.4 }, mid: [.4, -.4], reach: 6.0, voice: [4.1, -1.8], sun: [.30, .74, .60], paper: [[.800, .798, .772], [.968, .952, .912]],
    light: [1.24, 1.14, .96], glow: [.045, .033, .008], shade: [[.27, .31, .45], [.45, .54, .74]], water: [[.035, .185, .240], [.120, .400, .420], [.52, .76, .76]],
    wind: 1.15, petals: [0xe6c564, 0xd9a548, 0xf3ead6, 0xc7b45a],
  },
  shore: {
    build: shore, horse: 'draft', small: [3.9, 3.8], far: 2, air: .16, look: { y: .04, zoom: 1.02, el: .17 }, mid: [.2, -.1], reach: 5.9, voice: [2.4, 2.4], sun: [.62, .66, .42], paper: [[.835, .770, .690], [.990, .930, .845]],
    light: [1.27, 1.11, .88], glow: [.055, .034, 0], shade: [[.33, .30, .43], [.52, .53, .68]], water: [[.020, .195, .275], [.070, .430, .455], [.50, .78, .74]],
    wind: 1.35, petals: [0xfdf4e2, 0xf4d4c4, 0xe9dcb0, 0xfaf0e0],
  },
};
