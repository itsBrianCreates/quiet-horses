// The game: choose a horse, wash it, rinse it, brush it, comb it and dry it, tie something pretty into its mane, and saddle it up.
import * as THREE from 'three';
import { V, clamp, lerp, smooth, hex, makeNoiseTexture, makeBrushTexture } from './util.js';
import { U, C } from './shaders.js';
import { PLACES } from './places.js';
import { NB, B, BREEDS, growHorse } from './horse.js';
import { Horse } from './animal.js';
import { wearMat, charmMat } from './coat.js';
import { makeTrail } from './trail.js';
import { Rider } from './rider.js';
import { Tack, PADS, PAD_COLOURS, SADDLES, SADDLE_COLOURS } from './tack.js';
import { Charms, CHARMS, CHARM_COLOURS, TOOLS, shapeOf, makeTool } from './charms.js';
import { Motes, HEART, DUST } from './motes.js';
import { Groom, feel } from './groom.js';
import { Feed, FOODS, makeFood } from './feed.js';
import { Painter } from './post.js';
import { makeDragonfly, Bits } from './props.js';
import { Sound } from './audio.js';

THREE.ColorManagement.enabled = false;
const $ = id => document.getElementById(id), canvas = $('painting'), next = $('next'), mute = $('mute'), back = $('back'), onward = $('onward'), backward = $('backward'), other = $('other'), more = $('more'), home = $('home'), title = $('title'), hint = $('hint'), tray = $('tray');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.info.autoReset = false;

U.uNoise.value = makeNoiseTexture(); U.uBrush.value = makeBrushTexture(); U.uWind.value = calm ? .3 : 1;
const painter = new Painter(renderer), sound = new Sound();
const tools = new THREE.Scene(), fly = makeDragonfly(), bits = new Bits(), motes = new Motes(); tools.add(fly, motes.mesh);
const groom = new Groom(tools, motes, sound); groom.headBone = B.head;
const feed = new Feed(tools, motes, sound);
export const NAMES = { meadow: ['Clover', 'a golden pony', 'in a meadow'], mountain: ['Misty', 'a gray Arabian', 'on a mountainside'], shore: ['Biscuit', 'a gentle giant', 'on the seashore'] };

// ---------------------------------------------------------------- the three horses, each in its own place
// Each keeps its own land, light and camera, so that all three can stand on the page at once.
const target = n => { const t = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); return t; };
const shadowRT = target(2048);
const stages = Object.keys(PLACES).map((name, n) => {
  const place = PLACES[name], sun = V(...place.sun).normalize(), sunCam = new THREE.OrthographicCamera(-6.6, 6.6, 6.6, -6.6, 1, 30); sunCam.position.copy(sun).multiplyScalar(15).add(V(.4, 1, 0)); sunCam.lookAt(.4, 1, 0); sunCam.updateMatrixWorld();
  return {
    n, place, name, sun, sunCam, shadowMat: new THREE.Matrix4().multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse), small: null, stale: true, // small: its shadows while it stands on the first page
    scene: new THREE.Scene(), shadows: new THREE.Scene(), cam: new THREE.PerspectiveCamera(25, 1, 1, 40), hoof: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 0)), world: null, horse: null,
    reveal: 0, ragged: 1, wash: 0, glow: 0, wind: (calm ? .3 : 1) * (place.wind || 1), // how much of it is painted
    pick: { tab: 'wash', tool: 'soap', food: 'apple', charm: 'bow', charmC: 0, padC: 0, saddleC: 0 }, pad: null, saddle: null, did: {}, sealed: false, // what you have chosen, and what it wears
    born: -1, az: .12, vAz: 0, el: .3, big: 0, beat: n * 1.9, home: 1, mini: true, seat: null, held: null, view: { far: place.far },
  };
});
let stage = stages[0], place = stage.place, world = null, horse = null, level = 0;
// put on a place's light, water and wind, and the marks of its horse's hooves
function wear(s) {
  const p = s.place; U.uSun.value.copy(s.sun); U.uShadowMat.value.copy(s.shadowMat); U.uShadow.value = (s.mini && s.small || shadowRT).depthTexture; U.uHoof.value = s.hoof; U.uMid.value.set(...(p.mid || [0, 0])); U.uHaze.value.set(...(p.mid || [0, 0]), s.haze || 1); U.uEdge.value = s.edge || 1e3; U.uWind.value = s.wind; U.uAir.value = p.air;
  U.uLitM.value.set(...p.light); U.uLitA.value.set(...p.glow); U.uDkA.value.set(...p.shade[0]); U.uDkB.value.set(...p.shade[1]); U.uWatA.value.set(...p.water[0]); U.uWatB.value.set(...p.water[1]); U.uWatL.value.set(...p.water[2]);
  U.uReveal.value = s.reveal; U.uRagged.value = s.ragged; U.uGlow.value = s.glow; if (s.world.skirt) s.world.skirt.visible = !s.mini; // (its hidden slope would cover the scene below)
}
for (const s of stages) s.view.wear = () => wear(s);
// A place and its horse take a second or two to make, so they are made a sliver at a time while something else is on the page.
function* raise(s) {
  const w = yield* s.place.build(), g = yield* growHorse(BREEDS[s.place.horse]); yield; const h = new Horse(g, s.place.horse); yield; h.tack = new Tack(h); h.charms = new Charms(h);
  h.pos.y = w.groundY(0, 0); h.move(0); h.settle(); let top = 0, x0 = 9, x1 = -9; for (let i = 0; i < h.n * 3; i += 3) { top = Math.max(top, h.now[i + 1]); x0 = Math.min(x0, h.now[i]); x1 = Math.max(x1, h.now[i]); } h.top = top; h.tall = top - h.pos.y; h.x0 = x0; h.x1 = x1; h.voice = { pony: 1.25, arabian: 1.08, draft: .80 }[s.place.horse]; h.b.voice = h.voice;
  h.muddy(1); s.scene.add(w.scene, h.scene); s.shadows.add(w.shadow, h.shadow); s.world = w; s.horse = h; pose(s, 0); return s;
}
let making = null;
function lay(s, until) {
  if (s.horse) return s; if (making?.s !== s) making = { s, gen: raise(s) }; // (only one is ever half made)
  do if (making.gen.next().done) { making = null; return s; } while (!until || performance.now() < until); return null;
}
// The trail for a ride is laid out behind the scenes in the same way, once there is nothing more pressing.
function* layTrail(s) { const T = yield* makeTrail(s.name); s.trail = T; yield* T.grow(); }
function layOn(s, until) { if (s.trail?.ready === s.trail?.total && s.trail) return true; s.laying ??= layTrail(s); do if (s.laying.next().done) return true; while (performance.now() < until); return false; }
const unmade = () => making?.s || [1, 2, 0].map(i => stages[(level + i) % 3]).find(s => !s.horse);
const ground = (s, x, z) => s.world.groundY(x, z);
function pose(s, dt) { const h = s.horse; h.u.uShow.value = smooth(.08, .72, s.wash); h.move(dt, s.wind); h.charms.step(dt); h.hoofs(s.hoof, (x, z) => ground(s, x, z)); }

// ---------------------------------------------------------------- camera
const cam = new THREE.PerspectiveCamera(25, 1, 1, 40);
const orbit = { az: .16, el: .17, vAz: 0, vEl: 0, zoom: 1, zoomT: 1, near: .62, idle: 0, base: 15, at: V(0, 1.74, 0), atT: V(0, 1.74, 0), focus: V(0, 1.7, 0), lift: 0, target: V() };
const viewOf = s => { const aspect = Math.max(1, innerWidth) / Math.max(1, innerHeight), t = Math.tan(25 * Math.PI / 360), tall = aspect < .8, { look } = s.place; return { aspect, t, tall, base: Math.max(18.0 * look.zoom, (look.wide || 6.0) / (2 * t * aspect)), x: .05, y: (tall ? 1.65 : 1.74) + look.y * (tall ? .6 : 1) }; };
// Point a camera at a place. k, cx and cy shrink the finished picture and set it down elsewhere on the sheet, which leaves its perspective alone.
function aim(c, s, az, el, zoom = 1, at = null, k = 1, cx = 0, cy = 0) {
  const v = viewOf(s), d = v.base * zoom, q = Math.cos(el), a = at || V(v.x, v.y, 0); c.aspect = v.aspect; c.near = clamp(d - 9, .5, v.base * .5); c.far = Math.max(d + 20, v.base * 1.6 + 14, s.far || 0); c.updateProjectionMatrix();
  if (k !== 1 || cx || cy) { const e = c.projectionMatrix.elements; for (let i = 0; i < 16; i += 4) { e[i] = k * e[i] + cx * e[i + 3]; e[i + 1] = k * e[i + 1] + cy * e[i + 3]; } c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); }
  c.position.set(a.x + Math.sin(az) * q * d, a.y + Math.sin(el) * d, a.z + Math.cos(az) * q * d); c.lookAt(a); c.updateMatrixWorld(); return v;
}
function placeCamera(k = 1, cx = 0, cy = 0) { const v = aim(cam, stage, orbit.az, orbit.el, orbit.zoom, orbit.at, k, cx, cy + orbit.lift); orbit.base = v.base; }
// how near to stand so that the whole horse can be seen above the tray, and from any side
let trayH = 0; const covered = () => tray.classList.contains('on') ? trayH : 0;
function nearOf(s) { const v = viewOf(s), h = s.horse, H = Math.max(1, innerHeight), room = Math.max(.42, 1 - covered() / H), tall = (h ? h.tall : 3.4) + (v.tall ? 1.25 : H < 520 ? 1.4 : 1.05), wide = (h ? h.x1 - h.x0 : 3.6) + (v.tall ? 1.05 : .55); return Math.min(1.25, Math.max(tall / (2 * v.t * room), wide / (2 * v.t * v.aspect)) / v.base); }
const middle = ({ horse: h }) => { const m = (h.x0 + h.x1) / 2 * .55; return V(h.pos.x + Math.cos(h.yaw) * m, h.pos.y + h.tall * .5 + .16, h.pos.z - Math.sin(h.yaw) * m); };
// How finely to paint. A change of resolution nudges every brush stroke, so it is settled while the picture is
// painting in, and only touched mid-game if the machine is really struggling. The first page has its own: small pictures
// show every softness, and they sway slowly, so there a slow machine first draws half as often, and only then less finely.
const TOP = touch ? { page: 2.0e6, scene: 1.3e6 } : { page: 4.2e6, scene: 2.3e6 }, most = { ...TOP };
const tune = {
  on: 'page', sum: 0, n: 0, bad: 0, good: 0, half: false,
  tick(s) {
    const slow = game.phase === 'play' || game.phase === 'ride', page = game.phase === 'home'; if (game.phase === 'open' || game.phase === 'close') return; // on its way from one to the other
    this.sum += s; if (++this.n < (slow ? 60 : 24)) return; const avg = this.sum / this.n; this.sum = this.n = 0;
    if (U.uTime.value < 1.4) return; const limit = slow ? .030 : page && this.half ? .040 : .0205; this.bad = avg > limit ? this.bad + 1 : 0; this.good = avg < limit * .87 ? this.good + 1 : 0;
    if (this.bad < (slow ? 3 : 2)) return; this.bad = 0;
    if (page && !this.half) { this.half = true; return; }
    const least = !page ? 4e5 : avg > .065 ? 6e5 : clamp(innerWidth * innerHeight, 1.3e6, TOP.scene); if (most[this.on] > least) { most[this.on] = Math.max(least, most[this.on] * .76); resize(); }
  },
  fresh(on = this.on) { // new paper: try for more detail
    const now = most[this.on]; this.sum = this.n = this.bad = 0; if (this.good > 12 && now < TOP[this.on]) most[this.on] = Math.min(TOP[this.on], now / .76); this.good = 0; this.on = on; if (most[on] !== now) resize();
  },
};
function resize() { painter.resize(Math.max(1, innerWidth), Math.max(1, innerHeight), Math.min(devicePixelRatio || 1, 2), most[tune.on]); measureTray(); if (horse) orbit.near = nearOf(stage); placeCamera(); setOut(); }
addEventListener('resize', () => { const was = orbit.zoomT / orbit.near; resize(); if (game.phase === 'ride') orbit.near *= 1.12; if (game.phase === 'play' || game.phase === 'ride') orbit.zoomT = orbit.near * was; });

// ---------------------------------------------------------------- paper, time
const paper = { from: [V(), V()], to: [V(), V()], page: PLACES.meadow.paper }; // page: the sheet that the first page is painted on
const turnPaper = p => { paper.from[0].copy(U.uPapA.value); paper.from[1].copy(U.uPapB.value); paper.to[0].set(...p[0]); paper.to[1].set(...p[1]); const top = `rgb(${p[1].map((v, i) => Math.round(v * 255 - 4 - i * 2))})`; document.documentElement.style.setProperty('--top', top); document.querySelector('meta[name=theme-color]').content = top; }; // (the edges are painted a little darker)
const blendPaper = k => { U.uPapA.value.lerpVectors(paper.from[0], paper.to[0], k); U.uPapB.value.lerpVectors(paper.from[1], paper.to[1], k); };
const later = []; const after = (s, f) => later.push({ t: U.uTime.value + s, f });
let ripN = 0;
const ripple = (x, z, a = 1) => { painter.wu.uRip.value[ripN++ % 16].set(x, z, U.uTime.value, a); };

// ---------------------------------------------------------------- game state
const game = { phase: 'home', mode: 'groom', t0: 0, joy: 0, sum: null, tallyAt: 0, idle: 0, offer: 0, doneAt: 0 };
// go to a place to look after its horse
function enter(s) {
  lay(s); stage = s; ({ place, world, horse, n: level } = s); later.length = 0; s.scene.add(bits.mesh); bits.clear(); motes.clear(); groom.clear(); painter.wu.uRip.value.forEach(r => r.set(0, 0, -99, 0)); game.mode = 'groom'; game.sum = horse.tally(); game.joy = gladness(s, game.sum); groom.tool = s.pick.tool; dress(s, true);
  sound.setPlace(s.name); sound.setProgress(game.joy); turnPaper(place.paper); orbit.near = nearOf(s);
}
const show = (el, on) => { if (el.classList.contains('on') === on) return; el.classList.toggle('on', on); if (el instanceof HTMLButtonElement) { el.tabIndex = on ? 0 : -1; if (!on) el.blur(); } };
const leave = () => { for (const e of [next, other, more, back]) show(e, false); openTray(false); say(''); later.length = 0; groom.away(); feed.clear(); orbit.goal = null; orbit.fed = false; sound.work(null, 0); keep(); canvas.style.cursor = ''; flight.from = fly.position.clone(); flight.to = null; flight.on = false; };

// ---- a few words the first time, and then no more
const known = new Set(); try { for (const k of JSON.parse(localStorage.getItem('horses-known') || '[]')) known.add(k); } catch { /* private window */ }
const WORDS = { rub: ['Rub the soap over the horse', 'Rub the soap over the horse'], spin: ['Drag beside the horse to walk around it', 'Drag beside the horse to walk around it'], any: ['Use anything you like, for as long as you like', 'Use anything you like, for as long as you like'], feed: ['Click the horse to feed it', 'Tap the horse to feed it'], tie: ['Click the mane or the tail to tie it on', 'Tap the mane or the tail to tie it on'], untie: ['Click it again to take it off', 'Tap it again to take it off'], guide: ['Hold the up arrow to walk on, down to step back', 'Hold the arrow to walk on'], ride: ['Drag to look around', 'Drag to look around'] };
function say(k) { const t = k && !known.has(k) ? WORDS[k][touch ? 1 : 0] : ''; if (t) hint.textContent = t; hint.classList.toggle('on', !!t); game.said = t ? k : ''; game.saidAt = U.uTime.value; }
const learnt = k => { if (game.said === k) say(''); if (known.has(k)) return; known.add(k); try { localStorage.setItem('horses-known', JSON.stringify([...known])); } catch { /* private window */ } };

// ---------------------------------------------------------------- what it wears
// While it is being washed the blanket and saddle are set aside; they come back by themselves.
function dress(s, quick) { const off = s === stage && game.mode === 'groom' && s.pick.tab === 'wash' && game.phase !== 'home' && game.phase !== 'close', { tack } = s.horse; for (const k of ['pad', 'saddle']) { const w = off ? null : s[k]; tack.wear(k, w ? w[0] : null, w ? w[1] : 0, quick); } s.horse.wearing = !!s.saddle && !off; }
const gladness = (s, q) => { const clean = clamp(1 - q.mud * 2.2 - q.soap * .5), neat = q.sleek * .5 + q.hair * .5; return clamp(.10 + .36 * clean + .30 * neat + .08 * Math.min(1, s.horse.charms.list.length / 3) + .07 * !!s.pad + .09 * !!s.saddle + .05 * !!s.did.fed); };
function put(kind, id) { // a blanket or a saddle, or none
  const s = stage, c = s.pick[kind + 'C'], had = s[kind]?.[0]; s[kind] = id ? [id, c] : null; dress(s); sound.start(); if (!id) { if (had) sound.undo(); } else if (id === had) sound.tick(c); else sound.cloth?.(); game.idle = 0; keepSoon();
}
const maneSpots = h => h.spots ??= (() => { // good places for a bow, fairest first: along the mane, the forelock, the top of the tail
  const m = h.g.hair.map((q, i) => ({ q, i })), side = z => m.filter(o => o.q.part === 0 && Math.sign(o.q.n.z || 1) === z).sort((a, b) => a.q.root - b.q.root), out = []; for (const z of [1, -1]) { const l = side(z); if (l.length > 20) for (const f of [.62, .30, .86, .14, .46, .74]) out.push({ cell: h.n + l[Math.floor(f * l.length)].i * 4 + 1, z }); }
  const fore = m.filter(o => o.q.part === 1).sort((a, b) => Math.abs(a.q.n.z) - Math.abs(b.q.n.z))[0], tail = m.filter(o => o.q.part === 2).sort((a, b) => b.q.k2 - a.q.k2)[0]; if (fore) out.push({ cell: h.n + fore.i * 4 + 1, z: 0 }); if (tail) out.push({ cell: h.n + tail.i * 4 + 1, z: 0 }); return out;
})();
const facing = () => Math.sign(cam.position.z * Math.cos(horse.yaw) + cam.position.x * Math.sin(horse.yaw)) || 1;
const nextSpot = () => { const z = facing(), free = maneSpots(horse).filter(o => (!o.z || o.z === z) && horse.charms.list.every(c => cellAt(c.cell).distanceTo(cellAt(o.cell)) > .42)); return free[0] || null; };
function tie(cell, z = facing()) {
  const p = stage.pick, c = horse.charms.add(p.charm, p.charmC, cell, z); if (!c) return; sound.start(); sound.tie(horse.charms.list.length); if (p.charm === 'bell') after(.15, () => sound.bells(.8)); horse.earK = [1, 1]; const at = cellAt(cell); for (let i = 0; i < 7; i++) after(.05 * i, () => bits.emit(at.clone(), V((Math.random() - .5) * 1.4, .4 + Math.random(), (Math.random() - .5) * 1.4), CHARM_COLOURS[p.charmC].c[i % 2], 1.6, .9, 0, .2)); learnt('tie'); if (horse.charms.list.length === 2) say('untie'); game.idle = 0; keepSoon();
}
// where one cell of the coat is just now
const cv = V(), cw = V();
const cellAt = (i, h = horse) => { const o = i * 3, w = h.cbw[o + 2]; cv.fromArray(h.rest, o); return cw.copy(cv).applyMatrix4(h.world[h.cbw[o]]).multiplyScalar(1 - w).add(cv.applyMatrix4(h.world[h.cbw[o + 1]]).multiplyScalar(w)).clone(); };

// ---------------------------------------------------------------- the tray
const TABS = [['wash', 'Wash'], ['food', 'Food'], ['decorate', 'Decorate'], ['pad', 'Blanket'], ['saddle', 'Saddle']];
const measureTray = () => { trayH = tray.offsetHeight; document.documentElement.style.setProperty('--tray', covered() + 'px'); };
function openTray(on) { show(tray, on); tray.inert = !on; measureTray(); if (stage.horse) { const was = orbit.zoomT / orbit.near; orbit.near = nearOf(stage); orbit.zoomT = orbit.near * (on ? 1 : clamp(was, .5, 1.25)); } }
const rgb = c => `rgb(${c.map(x => Math.round(x * 255))})`;
function setTray() {
  const s = stage, p = s.pick, tabs = $('tabs'), pics = $('pics'), dabs = $('dabs'), focus = document.activeElement, was = focus?.dataset?.k; tabs.textContent = pics.textContent = dabs.textContent = '';
  for (const [k, name] of TABS) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.k = 't-' + k; b.textContent = name; b.setAttribute('aria-selected', p.tab === k); b.tabIndex = p.tab === k ? 0 : -1; b.onclick = () => turnTo(k); tabs.append(b); }
  const pic = (k, name, on, draw, f) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pic'; b.dataset.k = 'p-' + k; b.setAttribute('aria-pressed', on); const c = document.createElement('canvas'); c.width = c.height = TH; if (draw) c.getContext('2d').drawImage(draw(), 0, 0); else { const x = c.getContext('2d'); x.strokeStyle = 'rgba(70,60,50,.38)'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(TH * .34, TH * .66); x.quadraticCurveTo(TH * .5, TH * .47, TH * .66, TH * .34); x.stroke(); } const n = document.createElement('span'); n.textContent = name; b.append(c, n); b.onclick = f; pics.append(b); };
  const dab = (i, name, c, on, f) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'dab'; b.dataset.k = 'd-' + i; b.title = name; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', on); b.innerHTML = '<svg viewBox="0 0 60 60" aria-hidden="true"><path filter="url(#worn)" d="M9 17C18 6 42 5 51 15c6 11 5 24-3 32-11 8-28 7-37-1C3 38 3 26 9 17z"/><path class="two" d="M34 57C46 54 56 43 55 28c-8 3-17 13-21 29z"/></svg>'; b.firstChild.children[0].style.fill = rgb(c[0]); b.firstChild.children[1].style.fill = rgb(c[1]); b.onclick = f; dabs.append(b); };
  if (p.tab === 'wash') for (const t of TOOLS) pic(t.id, t.name, groom.tool === t.id, () => thumb('tool' + t.id), () => { groom.tool = p.tool = t.id; sound.start(); sound.tick(TOOLS.indexOf(t)); game.idle = 0; game.asked = null; if (t.id !== 'soap') learnt('any'); setTray(); });
  else if (p.tab === 'food') for (const t of FOODS) pic(t.id, t.name, p.food === t.id, () => thumb('tool' + t.id), () => { p.food = t.id; feed.choose(t.id); sound.start(); sound.tick(FOODS.indexOf(t)); game.idle = 0; setTray(); });
  else if (p.tab === 'decorate') { for (const t of CHARMS) pic(t.id, t.name, p.charm === t.id, () => thumb('charm', t.id, p.charmC), () => { p.charm = t.id; sound.start(); sound.tick(CHARMS.indexOf(t)); if (t.id === 'bell') sound.bells(.5); game.idle = 0; setTray(); }); CHARM_COLOURS.forEach((c, i) => dab(i, c.name, c.c, p.charmC === i, () => { p.charmC = i; sound.start(); sound.tick(i); setTray(); })); }
  else { const kind = p.tab, list = kind === 'pad' ? PADS : SADDLES, cols = kind === 'pad' ? PAD_COLOURS : SADDLE_COLOURS, ck = kind + 'C'; pic('none', 'None', !s[kind], null, () => { put(kind, null); setTray(); }); for (const t of list) pic(t.id, t.name, s[kind]?.[0] === t.id, () => thumb(kind, t.id, p[ck]), () => { put(kind, t.id); setTray(); }); cols.forEach((c, i) => dab(i, c.name, c.c, p[ck] === i, () => { p[ck] = i; if (s[kind]) put(kind, s[kind][0]); else { sound.start(); sound.tick(i); } setTray(); })); }
  pics.setAttribute('aria-label', TABS.find(t => t[0] === p.tab)[1]); dabs.hidden = !dabs.children.length; show($('again'), Object.keys(s.did).length > 0 || !!s.pad || !!s.saddle || horse.charms.list.length > 0); $('again').textContent = 'Start over'; game.sure = 0;
  if (was) tray.querySelector(`[data-k="${was}"]`)?.focus({ preventScroll: true }); const h = trayH; measureTray(); if (h !== trayH && tray.classList.contains('on')) { const z = orbit.zoomT / orbit.near; orbit.near = nearOf(s); orbit.zoomT = orbit.near * z; }
}
// come round to where you can see its face, and a little closer
function toHead() { const a = orbit.az - horse.yaw, d = q => ((q - a + Math.PI * 5) % (Math.PI * 2)) - Math.PI, l = d(.42), r = d(Math.PI - .42); orbit.fed = true; if (Math.sin(a) < .10) orbit.goal = orbit.az + (Math.abs(l) < Math.abs(r) ? l : r); if (orbit.zoomT > orbit.near * .92) orbit.zoomT = orbit.near * (cam.aspect < .8 ? .80 : .90); }
function turnTo(k) { const p = stage.pick; if (p.tab === k) return; p.tab = k; $('row').scrollLeft = 0; sound.start(); sound.tick(TABS.findIndex(t => t[0] === k)); groom.away(); game.idle = 0; game.asked = null; dress(stage); setTray(); if (orbit.fed) { orbit.fed = false; orbit.goal = null; if (k !== 'food') orbit.zoomT = orbit.near; } if (k === 'decorate') after(.5, () => { if (p.tab === 'decorate') say('tie'); }); else if (k === 'food') { feed.choose(p.food); toHead(); after(.9, () => { if (p.tab === 'food') say('feed'); }); } else say(''); if (k !== 'wash') learnt('any'); }
$('tabs').addEventListener('keydown', e => { if (!/^Arrow(Left|Right)$/.test(e.key)) return; const i = TABS.findIndex(t => t[0] === stage.pick.tab), j = (i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length; e.preventDefault(); e.stopPropagation(); turnTo(TABS[j][0]); $('tabs').children[j].focus(); });
$('again').addEventListener('click', () => { if (!game.sure || performance.now() - game.sure > 4000) { game.sure = performance.now(); $('again').textContent = 'Yes, start over'; return; } startOver(); });
$('done').addEventListener('click', () => finish());
// out into the field again, and back home muddy
function startOver() {
  const s = stage, h = horse; sound.start(); sound.snort(); s.pad = s.saddle = null; s.did = {}; s.pick.tab = 'wash'; s.pick.tool = groom.tool = 'soap'; feed.clear(); if (orbit.fed) { orbit.fed = false; orbit.goal = null; orbit.zoomT = orbit.near; } h.charms.clear(); dress(s); h.muddy(2 + Math.random() * 90 | 0); h.settle(); for (let i = 0; i < 46; i++) { const c = Math.random() * h.n | 0, o = c * 3; motes.add(DUST, V(h.now[o], h.now[o + 1], h.now[o + 2]).addScaledVector(h.normal(c), .1), h.normal(c).multiplyScalar(.6), [.60, .47, .33], .3 + .3 * Math.random(), 1.6); } game.sum = h.tally(); game.idle = 0; setTray(); keep();
}

// each choice on the tray is a small painting of the thing itself
const TH = 132, thumbRT = new THREE.WebGLRenderTarget(TH * 2, TH * 2), thumbCam = new THREE.PerspectiveCamera(24, 1, .05, 60), thumbScene = new THREE.Scene(), px = new Uint8Array(TH * TH * 16), thumbs = new Map(), blank = target(4), still = Array.from({ length: NB }, () => new THREE.Matrix4());
const samples = {
  tool: id => { const m = FOODS.some(f => f.id === id) ? makeFood(id) : makeTool(id); m.visible = true; m.userData.fade.value = 1; m.updateMatrixWorld(true); return { m, box: new THREE.Box3().setFromObject(m), dir: { soap: [.25, .62, 1], brush: [.3, .34, 1], water: [0, .16, 1], comb: [.05, .12, 1], towel: [.42, .62, 1], apple: [.1, .22, 1], carrot: [.1, .25, 1], hay: [.1, .25, 1], oats: [.1, .62, 1], melon: [.12, .06, 1] }[id], roll: { comb: -.35, carrot: .55, hay: .5, melon: 1.571 }[id] || 0 }; },
  charm: (id, c) => { const g = new THREE.InstancedBufferGeometry(), b = shapeOf(id), k = CHARM_COLOURS[c].c, at = (n, a) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a), a.length)); for (const n in b.attributes) g.setAttribute(n, b.attributes[n]); g.setIndex(b.index); at('iX', new THREE.Matrix4().elements); at('iC', k[0]); at('iD', k[1]); at('iW', [0, 0, .3, 1]); g.instanceCount = 1; b.computeBoundingBox(); g.boundingBox = b.boundingBox; const m = new THREE.Mesh(g, charmMat({ uShow: { value: 1 } })); m.frustumCulled = false; return { m, dir: [.28, .10, 1] }; },
  wear: (kind, id, c) => { const g = horse.tack.geo(kind, id), col = (kind === 'pad' ? PAD_COLOURS : SADDLE_COLOURS)[c].c.map(k => new THREE.Vector3(...k)), m = new THREE.Mesh(g, wearMat({ uB: { value: still }, uBreath: { value: 0 }, uCol: { value: col }, uPat: { value: kind === 'pad' ? PADS.find(p => p.id === id).pat : 0 }, uIn: { value: 1 }, uDrop: { value: 0 }, uShow: { value: 1 } })); m.frustumCulled = false; const box = g.boundingBox.clone(); if (kind === 'saddle') box.min.y = Math.max(box.min.y, box.max.y - .70); return { m, box, dir: kind === 'pad' ? [.30, .42, 1] : [.34, .22, 1] }; },
};
function thumb(kind, id, c) {
  const key = [kind, id, c, kind === 'pad' || kind === 'saddle' ? stage.n : ''].join(); let out = thumbs.get(key); if (out) return out; out = document.createElement('canvas'); out.width = out.height = TH; thumbs.set(key, out);
  const { m, dir, box = m.geometry.boundingBox, roll = 0 } = kind.startsWith('tool') ? samples.tool(kind.slice(4)) : kind === 'charm' ? samples.charm(id, c) : samples.wear(kind, id, c); thumbScene.add(m); const mid = box.getCenter(V()), sz = box.getSize(V()), R = Math.max(sz.x, sz.y * 1.02, sz.z * .55) * .5;
  thumbCam.up.set(Math.sin(roll), Math.cos(roll), 0); thumbCam.position.copy(mid).add(V(...dir).normalize().multiplyScalar(R / Math.tan(12 * Math.PI / 180) * 1.13)); thumbCam.lookAt(mid); thumbCam.near = Math.max(.02, R); thumbCam.updateProjectionMatrix(); thumbCam.updateMatrixWorld();
  wear(stage); U.uSun.value.set(-.36, .72, .60).normalize(); U.uAir.value = 0; U.uGlow.value = 0; U.uShadow.value = blank.depthTexture; const d = C.uDepthC.value, clr = renderer.autoClear; C.uDepthC.value = blank.depthTexture; renderer.autoClear = false; renderer.setRenderTarget(blank); renderer.clear(true, true, true); renderer.setRenderTarget(thumbRT); renderer.clear(true, true, true); renderer.render(thumbScene, thumbCam); renderer.readRenderTargetPixels(thumbRT, 0, 0, TH * 2, TH * 2, px); renderer.setRenderTarget(null); renderer.autoClear = clr; C.uDepthC.value = d; thumbScene.remove(m); m.traverse(o => { if (o.isMesh) { if (kind.startsWith('tool')) o.geometry.dispose(); o.material.dispose(); } });
  const x = out.getContext('2d'), im = x.createImageData(TH, TH), W = TH * 2; for (let j = 0; j < TH; j++) for (let i = 0; i < TH; i++) { let r = 0, g = 0, b = 0, n = 0; for (const q of [0, 1, W, W + 1]) { const a = ((W - 2 - j * 2) * W + i * 2 + q) * 4; if (px[a] + px[a + 1] + px[a + 2] > 0) { r += px[a]; g += px[a + 1]; b += px[a + 2]; n++; } } if (!n) continue; const o = (j * TH + i) * 4; im.data[o] = r / n; im.data[o + 1] = g / n; im.data[o + 2] = b / n; im.data[o + 3] = n * 63.75; } x.putImageData(im, 0, 0); return out;
}

// ---------------------------------------------------------------- keeping it for next time
const pack = a => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
const keepOf = s => { const h = s.horse; if (!h) return s.saved || null; const a = new Uint8Array(h.cells); for (let i = 0; i < h.cells; i++) a[i] = Math.round(clamp(h.st[i * 4 + 1]) * 15) << 4 | Math.round(clamp(h.st[i * 4 + 3]) * 15); return { v: 1, cells: h.cells, coat: pack(a), pick: s.pick, pad: s.pad, saddle: s.saddle, did: s.did, sealed: s.sealed, charms: h.charms.list.map(c => [c.id, c.colour, c.cell, c.side]) }; };
const recall = (s, m) => { const h = s.horse; if (!m || m.v !== 1 || m.cells !== h.cells) return; try { const a = Uint8Array.from(atob(m.coat), c => c.charCodeAt(0)); h.every((S, o, k, hair, i) => { S[o] = S[o + 2] = 0; S[o + 1] = (a[i] >> 4) / 15; S[o + 3] = (a[i] & 15) / 15; }); h.soak(); Object.assign(s.pick, m.pick); s.pad = m.pad; s.saddle = m.saddle; s.did = m.did || {}; s.sealed = !!m.sealed; for (const [id, c, cell, z] of m.charms || []) h.charms.add(id, c, cell, z, true); dress(s, true); } catch { /* an old copy: begin again */ } };
let soon = 0; const keepSoon = () => { soon = U.uTime.value + 1.5; };
function keep() { soon = 0; if (!stage.horse) return; try { localStorage.setItem('horses-' + stage.name, JSON.stringify(keepOf(stage))); } catch { /* private window */ } }
const stored = s => { try { return JSON.parse(localStorage.getItem('horses-' + s.name) || 'null'); } catch { return null; } };

// ---------------------------------------------------------------- the dragonfly
// It sits where you might like to begin: on a muddy patch, on the tray above the next thing, on the mane. And at the end, on the horse.
const flight = { from: V(5, 4.4, 3), t: 0, to: null, on: false, dur: 2.6 }; fly.position.copy(flight.from); fly.visible = false;
const quatLook = (f, u = V(0, 1, 0)) => { const z = f.clone().normalize(), x = V().crossVectors(u, z).normalize(), y = V().crossVectors(z, x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
let lastFly = fly.position.clone();
function perchOf(to) {
  if (to.cell != null) return cellAt(to.cell).addScaledVector(horse.normal(to.cell), .06 + (to.high || 0)).add(cv.copy(cam.position).sub(horse.pos).setY(0).normalize().multiplyScalar(.06));
  const [x, y] = to.spot(), p = V(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, .5).unproject(eye).sub(eye.position).normalize();
  return p.multiplyScalar((eye === page ? viewOf(stages[0]).base : orbit.base * orbit.zoom) * to.near).add(eye.position);
}
const land = (to, dur) => { flight.from = fly.position.clone(); flight.to = to; flight.t = 0; flight.on = false; flight.dur = dur; };
const shoo = () => { if (!flight.to) return; flight.from = fly.position.clone(); flight.to = null; flight.on = false; };
function flyStep(t, dt) {
  const fl = fly.userData.flap; if (!fly.visible) return; const o = game.phase === 'home' || !horse ? V(0, 0, 0) : horse.pos, top = horse ? horse.pos.y + horse.tall : 2.6, riding = game.phase === 'ride';
  const goal = flight.to ? perchOf(flight.to) : riding ? leadTo(t) : V(o.x + Math.sin(t * .42 + orbit.az) * 1.9, top + .55 + Math.sin(t * .8) * .25, o.z + Math.cos(t * .42 + orbit.az) * 1.0 - 1.2 * Math.cos(orbit.az));
  if (!flight.on) {
    flight.t += dt / flight.dur; const k = smooth(0, 1, clamp(flight.t));
    if (flight.to) { // go round the horse, not through it
      const fx = flight.from.x - o.x, fz = flight.from.z - o.z, gx = goal.x - o.x, gz = goal.z - o.z, a0 = Math.atan2(fx, fz), a1 = Math.atan2(gx, gz), da = ((a1 - a0 + 9.4248) % 6.2832) - 3.1416, r0 = Math.hypot(fx, fz), r1 = Math.hypot(gx, gz), bow = Math.sin(k * Math.PI);
      const a = a0 + da * k, r = lerp(r0, r1, k) + bow * .9; fly.position.set(o.x + Math.sin(a) * r, lerp(flight.from.y, goal.y, k) + bow * .7 + Math.sin(t * 5) * .05 * bow, o.z + Math.cos(a) * r);
      if (flight.t >= 1) { flight.on = true; flight.at = t; if (flight.to.cell != null && game.phase === 'play') sound.settle(); }
    } else fly.position.lerp(goal, Math.min(1, dt * (riding ? 2.6 : 1.6)));
    const d = fly.position.clone().sub(lastFly); d.y *= .4; if (d.lengthSq() > 1e-6) fly.quaternion.slerp(quatLook(d, eye.position.clone().normalize().multiplyScalar(.8).add(V(0, .7, 0))), Math.min(1, dt * 7)); fl.value = Math.sin(t * 70) * .75;
  } else {
    fly.position.copy(goal); // it turns to keep an eye on you, wings open
    const toYou = eye.position.clone().sub(goal).normalize(), side = V(1, 0, 0).applyQuaternion(eye.quaternion).multiplyScalar(flight.to.idx % 2 ? .62 : -.62); fly.quaternion.slerp(quatLook(side.add(V(0, .62, 0)), toYou.add(V(0, .35, 0))), Math.min(1, dt * 1.8));
    const s = (t * .37 + flight.to.idx) % 1; fl.value = lerp(fl.value, s < .10 ? Math.sin(t * 60) * .5 : -.18 + .06 * Math.sin(t * 1.7), .4);
  }
  const small = eye === page ? 1 : 0; fly.scale.setScalar((small ? 2.3 : clamp(2.7 * orbit.zoom / .62, 1.6, 3.4)) * lerp(1, .55 * 1.15, small)); fly.userData.bias.value = lerp(.35, 9, small);
  lastFly.copy(fly.position);
}
// how each part of the work is going; there is no need to do any of it
function wanted() {
  const q = game.sum, d = stage.did; if (!d.soap || !d.water && d.soap < 5 && q.soap < .32) return 'soap'; if (!d.water && !d.brush || q.soap > .07) return 'water'; if (!d.brush || d.brush < 4 && q.sleek < .4) return 'brush'; if (q.mud > .16) return 'soap'; if (!d.comb || q.hair < .5) return 'comb'; if (q.wet > (d.towel ? .22 : .06)) return 'towel'; if (!d.fed) return 'food';
  if (!horse.charms.list.length) return 'decorate'; if (!stage.pad) return 'pad'; if (!stage.saddle) return 'saddle'; return 'done';
}
const buttonOf = k => k === 'done' ? $('done') : tray.querySelector(`[data-k="${k === 'food' && stage.pick.tab === 'food' ? 'p-' + stage.pick.food : TOOLS.some(t => t.id === k) && stage.pick.tab === 'wash' ? 'p-' + k : 't-' + (TOOLS.some(t => t.id === k) ? 'wash' : k)}"]`);
const trayPerch = { idx: 1, near: .80, spot: () => { const b = (trayPerch.el?.isConnected ? trayPerch.el : trayPerch.el = buttonOf(trayPerch.k))?.getBoundingClientRect(), r = $('row').getBoundingClientRect(); return b ? [clamp(b.left + b.width / 2, 24, innerWidth - 24), (b.top > r.top - 8 ? r.top : b.top) - (b.top > r.top - 8 ? innerHeight - covered() > r.top - 70 ? r.top - (innerHeight - covered()) + 12 : 6 : 14)] : [innerWidth / 2, innerHeight - covered() - 10]; } };
// a cell that could do with it, on the side that you can see
function needy(tool, from) {
  const h = horse, { st } = h; h.settle(); let best = -1, bs = .12; const hair = tool === 'comb', a = hair ? h.n : 0, z = hair ? h.cells : h.n, n = V(), c = cam.position; for (let k = 0; k < 420; k++) { const i = a + Math.floor(Math.random() * (z - a)), o = i * 4, p = i * 3; if (!hair && !h.area[i]) continue; if (hair && h.g.hair[(i - h.n) >> 2].part === 3) continue; h.normal(i, n); const dx = c.x - h.now[p], dy = c.y - h.now[p + 1], dz = c.z - h.now[p + 2], L = Math.hypot(dx, dy, dz), f = (n.x * dx + n.y * dy + n.z * dz) / L; if (f < (hair ? -.2 : .5) || h.now[p + 1] < h.pos.y + .7) continue; let s = tool === 'soap' ? st[o + 1] * .7 + .35 * (1 - st[o]) : tool === 'brush' ? 1 - st[o + 3] : tool === 'water' ? st[o] + st[o + 1] * .4 : tool === 'towel' ? st[o + 2] : 1 - st[o + 3]; if (from) s /= 1 + 1.6 * Math.hypot(h.now[p] - from.x, h.now[p + 1] - from.y, h.now[p + 2] - from.z); if (s * (.5 + .5 * f) > bs) { bs = s * (.5 + .5 * f); best = i; } } return best;
}
function guide(t, dt) {
  if (game.phase !== 'play' || !game.ready) return; if (game.mode !== 'groom') { if (!flight.to && game.mode === 'admire' && t > game.doneAt + 1.2) land({ cell: game.crown, idx: 0, high: .02 }, 2.2); return; }
  game.idle += dt; const busy = groom.on?.rub || horse.shake >= 0; if (busy) { game.idle = 0; game.asked = null; shoo(); return; } if (game.idle < (game.asked === undefined ? .2 : 2.2)) return;
  const k = wanted(), tab = stage.pick.tab; if (game.asked === k + tab + groom.tool) return; game.asked = k + tab + groom.tool; let to = null;
  if (tab === 'wash' && k === groom.tool) { const c = needy(k); if (c >= 0) to = { cell: c, idx: c % 2 }; } else if (tab === 'decorate' && k === 'decorate') { const c = nextSpot(); if (c) to = { cell: c.cell, idx: 0, high: .05 }; } if (!to) { trayPerch.k = k; trayPerch.el = null; to = trayPerch; if (flight.to === to) return; } land(to, 1.9);
}

// ---------------------------------------------------------------- how the horse is doing
function mind(t, dt) {
  const s = stage, h = horse; if (t > game.tallyAt) { game.tallyAt = t + .4; game.sum = h.tally(); const j = gladness(s, game.sum); if (Math.floor(j * 8) > Math.floor((game.best || game.joy) * 8)) { sound.stays(Math.min(6, Math.floor(j * 8) - 1)); groom.love(h, 2); } game.best = Math.max(game.best || 0, j); game.joy = j; sound.setProgress(j); if (s.did.soap > 3.2) { learnt('rub'); if (!known.has('spin') && !game.said) say('spin'); else if (known.has('spin') && !game.said && s.did.soap > 7 && !s.did.brush) say('any'); } if (game.said && game.said !== 'rub' && t - game.saidAt > 9) game.said === 'spin' || game.said === 'any' || game.said === 'untie' ? learnt(game.said) : say(''); if (soon && t > soon) keep(); }
  const landed = h.tack.step(dt); if (landed) { sound.thump(landed === 'saddle'); h.give = landed === 'saddle' ? 1 : .45; h.earK = [1, 1]; if (h.charms.list.some(c => c.id === 'bell')) sound.bells(.35); const at = h.spot(B.body, -.05, h.g.S.Yb ? 1.02 : 1.0, 0); for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28; motes.add(DUST, h.spot(B.body, -.08 + Math.cos(a) * .32, .92, Math.sin(a) * .26), V(Math.sin(a) * .2 + Math.cos(a) * .6, .25, Math.sin(a) * .6), [.86, .78, .62], .16 + .14 * Math.random(), 1); } if (game.mode === 'groom') after(.5, () => { groom.love(h, 2); if (landed === 'saddle') sound.nicker(h.voice, .8); }); }
  const ring = h.charms.ringing; game.ring = Math.max(0, (game.ring || 0) - dt); if (ring > .55 && !game.ring) { game.ring = .45 + Math.random() * .4; sound.bells(clamp(ring * .4, .12, .6)); }
}
function thanks({ best }) { // it liked that, and one thing most of all
  const h = horse; stage.did.fed = (stage.did.fed || 0) + 1; learnt('feed'); game.idle = 0; game.asked = null; keepSoon(); groom.love(h, best ? 4 : 2); h.earK = [1, 1]; sound.nicker(h.voice, best ? 1 : .7); if (best) { h.sw = 1.6; for (const s of [.35, .7]) after(s, () => groom.love(h, 3)); sound.stays(5); } show($('again'), true);
}
function finish() { // it is ready when you say so
  if (game.phase !== 'play' || game.mode !== 'groom') return; const s = stage, t = U.uTime.value; game.mode = 'admire'; s.sealed = true; game.doneAt = t; sound.start(); dress(s); openTray(false); canvas.focus({ preventScroll: true }); say(''); groom.away(); sound.work(null, 0); shoo(); game.offer = t + 2.8; orbit.idle = 3; after(.5, () => sound.finale()); after(1.0, () => { sound.nicker(horse.voice); horse.lip = 1; }); keep(); marks();
  const top = maneSpots(horse).find(o => !o.z); game.crown = top ? top.cell - 1 : horse.n; for (let i = 0; i < 40; i++) after(.5 + i * .11, () => { const a = Math.random() * 6.283, r = .5 + Math.random() * 2.2; bits.emit(V(Math.cos(a) * r, 4.0 + Math.random() * 1.4, Math.sin(a) * r), V(0, -.2, 0), hex(place.petals[Math.random() * 4 | 0]), 9, 2.0, 0, .25); }); for (let i = 0; i < 5; i++) after(.8 + i * .5, () => groom.love(horse, 2)); words(false);
}
const resume = () => { if (game.phase === 'ride') { takeSeat(); return; } if (game.phase !== 'play' || game.mode !== 'admire') return; for (const e of [next, other, more]) show(e, false); game.mode = 'groom'; game.asked = null; game.idle = 0; if (stage.pick.tab === 'wash') stage.pick.tab = 'decorate'; dress(stage); setTray(); openTray(true); show(back, true); sound.start(); sound.open(); shoo(); };
more.addEventListener('click', resume);
function moveOn() { if (game.phase !== 'play' || !next.classList.contains('on')) return; leave(); game.phase = 'outro'; game.then = mount; game.t0 = U.uTime.value; sound.start(); sound.slide(); }
next.addEventListener('click', moveOn);
const words = riding => { more.querySelector('span').textContent = riding ? game.ride.seatT ? 'Walk beside' : 'In the saddle' : 'Keep grooming'; other.querySelector('span').textContent = riding ? 'Back home' : 'Choose a horse'; const l = riding ? 'Back home' : 'Back to the three horses'; back.setAttribute('aria-label', l); back.title = riding ? l : 'All horses'; };

// ---------------------------------------------------------------- the ride
// A stage of its own, with the same light and the same horse: the whole loop round the lake, painted in from where the horse stands.
const SUN = 12; // how far round the horse there are shadows
function rideOf(s) {
  const T = s.trail, r = Object.create(s), sunCam = new THREE.OrthographicCamera(-SUN, SUN, SUN, -SUN, 1, 52); sunCam.position.copy(s.sun); sunCam.lookAt(0, 0, 0); Object.assign(r, { place: { ...s.place, mid: [0, 0], air: { meadow: .40, mountain: .52, shore: .34 }[s.name] }, haze: 5.5, edge: 19.6, far: 66, scene: new THREE.Scene(), shadows: new THREE.Scene(), world: T, sunCam, shadowMat: new THREE.Matrix4(), reveal: 0, wash: 0, ragged: 1, glow: 0, mini: false, at: 0, view: { far: s.place.far, deep: .42, wear: () => wear(r) }, stall: s }); r.scene.add(T.scene); r.shadows.add(T.shadow); return r;
}
function mount() { // called on bare paper, once the trail is there
  const s = stage, r = s.outing ??= rideOf(s); stage = r; ({ place, world } = r); r.scene.add(horse.scene, bits.mesh); r.shadows.add(horse.shadow); r.reveal = r.wash = 0; bits.clear(); motes.clear(); painter.wu.uRip.value.forEach(q => q.set(0, 0, -99, 0));
  game.phase = 'ride'; game.mode = 'ride'; game.t0 = U.uTime.value; game.ride = { s: r.at, seat: 0, seatT: 0, ly: 0, lp: 0, out: 0, petal: 0, side: 0, tail: 0, went: 0 }; rein.dir = rein.keep = 0; $('wait').classList.add('gone'); horse.wearing = true; { const w = k => { const o = horse.tack.on[k]; return o.id == null ? null : [o.id, o.colour]; }; (horse.rider ??= new Rider(horse)).up(w('pad'), w('saddle')); } place1(0); orbit.near = nearOf(r) * 1.12; orbit.zoom = orbit.zoomT = orbit.near; orbit.az = horse.yaw - .62; orbit.el = .17; orbit.vAz = orbit.vEl = orbit.lift = 0; orbit.at.copy(middle(r)); placeCamera();
  fly.visible = true; fly.userData.fade.value = 1; fly.position.copy(leadTo(U.uTime.value)).add(V(0, 2.5, 0)); lastFly.copy(fly.position); flight.to = null; flight.on = false; words(true); describe(); tune.fresh('scene'); after(2.4, () => { show(back, true); show(other, true); show(more, true); show(onward, true); show(backward, true); say('guide'); }); after(1.2, () => sound.nicker(horse.voice, .8));
}
function dismount() { if (game.phase !== 'ride' || game.ride.out) return; const g = game.ride; g.out = U.uTime.value; stage.at = g.s; rein.dir = 0; for (const e of [other, more, back, onward, backward]) show(e, false); say(''); sound.start(); sound.slide(); }
function takeSeat() { const g = game.ride; if (g.out) return; g.seatT = g.seatT ? 0 : 1; g.ly = g.lp = 0; words(true); sound.start(); sound.open(); }
// Guiding it: on, or a few steps back, for as long as you hold the arrow; a short press is a few steps. Left and right are the
// way they look: along the path when it runs across the picture, and over to that side of it when you look along it.
const rein = { dir: 0, keep: 0, last: 0 };
function guided(t) {
  const g = game.ride, on = (...k) => k.some(q => keys.has(q)) ? 1 : 0, lr = on('ArrowRight', 'd') - on('ArrowLeft', 'a'); let go = rein.dir || on('ArrowUp', 'w') - on('ArrowDown', 's'), side = 0;
  if (lr) { cv.set(1, 0, 0).applyQuaternion(cam.quaternion); const along = cv.x * g.fx + cv.z * g.fz; cv.set(0, 0, -1).applyQuaternion(cam.quaternion); if (g.seatT || Math.abs(along) < .5) side = lr * (g.seatT || cv.x * g.fx + cv.z * g.fz > 0 ? 1 : -1); else go = go || lr * Math.sign(along); }
  if (go) { rein.last = go; rein.keep = t + .5; } else if (t < rein.keep) go = rein.last; return [go, side];
}
for (const [b, dir] of [[onward, 1], [backward, -1]]) { // (they work with a finger, a mouse, or the space bar and Enter)
  const hold = e => { if (e.button > 0 || game.phase !== 'ride') return; sound.start(); rein.dir = dir; if (e.pointerId != null) b.setPointerCapture(e.pointerId); }, drop = () => { if (rein.dir === dir) rein.dir = 0; };
  b.addEventListener('pointerdown', hold); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(n, drop); b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(e); } }); b.addEventListener('keyup', drop); b.addEventListener('click', e => { if (!e.detail && game.phase === 'ride') { rein.last = dir; rein.keep = U.uTime.value + 1.6; } });
}
addEventListener('blur', () => { rein.dir = 0; });
// set the horse down on the path, level with the ground under its fore and hind feet
function place1(dt) {
  const g = game.ride, h = horse, T = world, k = h.size, spot = (s, d) => { const p = T.along(s); return { x: p.x + Math.sin(p.yaw) * d, z: p.z + Math.cos(p.yaw) * d }; }, f = spot(g.s + .42 * k, g.side), b = spot(g.s - .42 * k, g.tail), yf = T.groundY(f.x, f.z), yb = T.groundY(b.x, b.z), was = h.yaw, e = dt ? 1 - Math.exp(-dt * 6) : 1; h.yaw = Math.atan2(-(f.z - b.z), f.x - b.x); const turned = ((h.yaw - was + Math.PI * 3) % (Math.PI * 2)) - Math.PI; if (dt) orbit.az += turned; h.turning = lerp(h.turning || 0, dt ? turned / dt : 0, e);
  h.pos.set((f.x + b.x) / 2, dt ? lerp(h.pos.y, (yf + yb) / 2, e) : (yf + yb) / 2, (f.z + b.z) / 2); h.pitch = lerp(h.pitch || 0, Math.atan2(yf - yb, .84 * k) * .85, e); const c = Math.cos(h.yaw), n = -Math.sin(h.yaw), ahead = 2.5 + 3 * g.seat; g.fx = c; g.fz = n;
  place.mid[0] = h.pos.x; place.mid[1] = h.pos.z;
  const S = stage.sunCam, px1 = SUN * 2 / 2048, m = V(h.pos.x + c * ahead, h.pos.y + 1, h.pos.z + n * ahead).applyQuaternion(S.quaternion.clone().invert()); m.x = Math.round(m.x / px1) * px1; m.y = Math.round(m.y / px1) * px1; S.position.copy(m.applyQuaternion(S.quaternion)).addScaledVector(stage.sun, 20); S.updateMatrixWorld(); stage.shadowMat.multiplyMatrices(S.projectionMatrix, S.matrixWorldInverse); // the shadows keep step without shimmering
}
const leadTo = t => { const g = game.ride, h = horse, a = (h.x1 + 1.30 + .35 * Math.sin(t * .37)) * lerp(1, 1.35, g.seat), b = .55 * Math.sin(t * .61) + .3; return V(h.pos.x + g.fx * a - g.fz * b, h.pos.y + h.tall * lerp(1.02, 1.06, g.seat) + .16 * Math.sin(t * 1.3), h.pos.z + g.fz * a + g.fx * b); }; // the dragonfly goes on ahead
const seatPos = V(), seatQ = new THREE.Quaternion(), camM = new THREE.Matrix4();
function rideStep(t, dt) {
  const g = game.ride, h = horse, s = stage, a = t - game.t0, out = g.out ? t - g.out : 0; s.reveal = (8 * smooth(.2, 2.4, a) + 30 * smooth(1.2, 5.6, a) ** 1.4) * (1 - smooth(.1, 2.4, out)) ** 1.6; s.wash = Math.min(smooth(.4, 3, a), 1 - smooth(.1, 2.1, out)); s.glow = .25; if (g.out) fly.userData.fade.value = 1 - smooth(0, .8, out); blendPaper(1);
  g.seat += (g.seatT - g.seat) * (1 - Math.exp(-dt * 2.1)); const [go, side] = a < 1.4 || g.out ? [0, 0] : guided(t), was = Math.abs(h.speed), down = h.walk(dt, go > 0 ? 1.12 : go < 0 ? -.5 : 0), step = h.speed * h.size * dt; g.s += step; g.side = clamp(g.side + side * Math.abs(step) * .32, -.40, .40); g.tail += (g.side - g.tail) * (1 - Math.exp(-Math.abs(step) * 1.3)); place1(dt);
  if (go > 0 && (g.went += dt) > 1.6 && !known.has('guide')) { learnt('guide'); after(2.5, () => say('ride')); } if (was < .1 && Math.abs(h.speed) >= .1 && go) h.earK = [.6, .6]; if (out > 2.5) { horse.pos.set(0, s.stall.world.groundY(0, 0), 0); horse.yaw = horse.pitch = horse.speed = 0; const q = s.stall; horse.rider.down(); q.scene.add(horse.scene); q.shadows.add(horse.shadow); cam.fov = 25; U.uClear.value.w = 0; words(false); if (q.pick.tab === 'wash') q.pick.tab = 'decorate'; begin(q); return; }
  for (const i of down) { const q = s.hoof[i], P = V(q.x, q.y, q.z); if (world.groundY(q.x, q.z) < .05) { sound.drop(); ripple(q.x, q.z, .7); for (let k = 0; k < 9; k++) { const w = Math.random() * 6.28; motes.add(0, P.clone().add(V(0, .12, 0)), V(Math.cos(w) * .8 + g.fx * .6, 1.2 + Math.random() * 1.3, Math.sin(w) * .8 + g.fz * .6), [.88, .96, .97], .035 + .04 * Math.random(), 1, { stop: 0 }); } } else { sound.hoof(i, .55); if (s.stall.name === 'shore' || Math.random() < .3) motes.add(DUST, P.add(V(0, .08, 0)), V(-g.fx * .3, .25, -g.fz * .3), place.name === 'shore' ? [.90, .80, .60] : [.76, .66, .48], .16 + .1 * Math.random(), .8); } }
  if ((g.petal -= dt) < 0 && a > 3 && !g.out) { g.petal = s.stall.name === 'meadow' ? .35 : .9; const w = Math.random() * 6.28, q = 1 + Math.random() * 4; bits.emit(V(place.mid[0] + Math.cos(w) * q, h.pos.y + 3.6 + Math.random(), place.mid[1] + Math.sin(w) * q), V((Math.random() - .5) * .5, -.2, (Math.random() - .5) * .5), hex(place.petals[Math.random() * 4 | 0]), 7, 1.6, 0, .25); }
}
// beside the horse, or up in the saddle, or on the way from one to the other
function rideCamera(dt) {
  const g = game.ride, h = horse, m = middle(stage), e = 1 - Math.exp(-dt * 4); if (!ptr.size) { orbit.az += orbit.vAz * dt; orbit.el = clamp(orbit.el + orbit.vEl * dt, .04, .80); orbit.vAz *= Math.exp(-dt * 2.6); orbit.vEl *= Math.exp(-dt * 5); orbit.idle += dt; if (orbit.idle > 3) { const k = 1 - Math.exp(-dt * .7); g.ly *= 1 - k; g.lp *= 1 - k; } }
  orbit.at.set(m.x, lerp(orbit.at.y, m.y, e), m.z); orbit.zoom += (orbit.zoomT - orbit.zoom) * Math.min(1, dt * 6); orbit.lift = 0; cam.fov = 25; placeCamera(); U.uClear.value.set(m.x, m.y, m.z, 1 - smooth(0, .4, g.seat)); U.uBroad.value = 1;
  { const c = cam.position, up = world.groundY(c.x, c.z) + .8 - c.y; if (up > 0) { c.y += up; cam.lookAt(orbit.at); cam.updateMatrixWorld(); } } // over the hills, never through them
  if (g.seat < .002) return;
  h.eye ??= h.tack.M.on(-.16, 0, 0).y + 1.02; const k = smooth(0, 1, g.seat), bob = calm ? 0 : Math.sin(h.stride * 12.566 + .6) * .018 * h.speed, ahead = world.along(g.s + (cam.aspect < .8 ? 3.6 : 6.4)), yaw = h.yaw + g.ly + clamp(((Math.atan2(-(ahead.z - h.pos.z), ahead.x - h.pos.x) - h.yaw + Math.PI * 5) % (Math.PI * 2)) - Math.PI, -.7, .7), p = -.21 + h.pitch * .6 + g.lp; seatPos.set(h.pos.x - g.fx * .16 * h.size, h.pos.y + (h.eye + bob) * h.size, h.pos.z - g.fz * .16 * h.size);
  camM.lookAt(seatPos, cv.set(seatPos.x + Math.cos(yaw) * Math.cos(p), seatPos.y + Math.sin(p), seatPos.z - Math.sin(yaw) * Math.cos(p)), UPV); seatQ.setFromRotationMatrix(camM); cam.position.lerp(seatPos, k); cam.quaternion.slerp(seatQ, k); cam.fov = lerp(25, cam.aspect < .8 ? 64 : 50, k); cam.near = lerp(cam.near, .3, k); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}
const UPV = V(0, 1, 0);
// paint a place in from bare paper, filling the sheet
function begin(s) {
  for (const o of stages) o.mini = false; enter(s); s.reveal = s.wash = 0; s.ragged = 1; painter.fineness = 1; eye = cam; tray.classList.add('on'); setTray(); measureTray(); orbit.near = nearOf(s); tray.classList.remove('on'); orbit.zoom = orbit.zoomT = orbit.near; orbit.az = .16; orbit.el = place.look.el; orbit.vAz = orbit.vEl = 0; orbit.at.copy(middle(s)); orbit.lift = 0; placeCamera(); measureTray();
  game.phase = 'intro'; game.t0 = U.uTime.value; game.ready = false; fly.visible = false; describe(); tune.fresh('scene');
}
// the dragonfly comes in from the right
function arrive() { game.ready = true; game.asked = undefined; fly.userData.fade.value = 1; fly.visible = true; flight.from.set(5, 4.0, 2); fly.position.copy(flight.from); lastFly.copy(flight.from); flight.dur = 3; flight.to = null; flight.on = false; }
const settled = () => { game.phase = 'play'; game.best = game.joy; show(back, true); setTray(); openTray(true); after(1.2, () => { if (!stage.did.soap && game.mode === 'groom' && stage.pick.tab === 'wash') say('rub'); }); };

// ---------------------------------------------------------------- the first page: three horses to choose from
const page = new THREE.PerspectiveCamera(25, 1, 2, 40), picks = [...home.querySelectorAll('button')], NEAT = .36; let eye = page, over = null; // page: the dragonfly is seen through it, and never turns
function setOut() { // side by side, or one above the other on a tall sheet, clear of a notch and of the bar along the bottom
  const edge = getComputedStyle(home), T = parseFloat(edge.paddingTop) || 0, B = parseFloat(edge.paddingBottom) || 0;
  const W = Math.max(1, innerWidth), H = Math.max(1, innerHeight), tall = W < H * .82, size = tall ? Math.max(30, Math.min(W * .092, 50)) : Math.max(28, Math.min(W * .04, H * .075, 60)), head = T + size * (tall ? 1.9 : 1.7); // the name of the game is written above them
  const room = tall ? (H - 48 - B * .6 - head) / 3 : H, u = tall ? Math.min(W / 9.4, (room - 26) / 7.5) : Math.min(W / 3 / 9.0, (H - head) / 9.4), mid = Math.max(H * .52, head + u * 4.6), gap = tall ? room : Math.min(W / 3, u * 11.5); // u: css pixels to a metre
  stages.forEach((s, i) => {
    const x = tall ? W / 2 : W / 2 + (i - 1) * gap, y = tall ? head + room * i + u * 3.8 : mid, v = viewOf(s), a = i ? x - gap / 2 : 0, b = i < 2 ? x + gap / 2 : W, w = Math.min(tall ? W : gap, u * 9.4), h = tall ? room : u * 9.7, top = tall ? head + room * i : y - u * 3.9;
    const [less, up] = s.place.trim || [1, 0]; s.seat = { k: u * less * 2 * v.base * v.t / H, x: (x - u * .6 * (s.place.mid?.[0] || 0)) / W * 2 - 1, y: 1 - (y - u * up) / H * 2, wide: s.place.small[1] / (v.base * v.t), box: tall ? null : [Math.max(0, a - gap * .2) / W, 0, (b - a + gap * .4) / W, 1] };
    Object.assign(picks[i].style, { left: `${x - w / 2}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });
  });
  Object.assign(title.style, { fontSize: `${size}px`, top: `${tall ? T + size * 1.064 : mid - u * 4.6 - size * .95}px` }); aim(page, stages[0], 0, .2);
}
const spots = picks.map((el, i) => ({ idx: i, near: .55, spot: () => { const b = el.firstElementChild.getBoundingClientRect(); return [b.right + (stages[i].sealed ? 46 : 13), b.top + b.height * .40]; } })), off = { idx: 0, near: .55, spot: () => [innerWidth * .62, -140] };
function smallStep(t, dt, fade = 1) { // each sways about its best side, and livelier under your hand; spin one and it finds its way back
  for (const s of stages) {
    if (!s.mini || !s.horse || s.born < 0) continue; const a = t - s.born, { seat } = s, e = Math.min(1, dt * 6); s.big += ((over === s ? 1 : 0) - s.big) * e; picks[s.n].classList.toggle('in', a > .5);
    if (!s.held) {
      if (!calm) s.beat += dt * (.20 + .75 * s.big); const goal = .10 + .50 * Math.sin(s.beat), d = ((goal - s.az) % 6.28318 + 9.42478) % 6.28318 - 3.14159; s.home = Math.min(1, s.home + dt * .22);
      s.az += s.vAz * dt + d * Math.min(1, dt * 2.6 * s.home * s.home); s.vAz *= Math.exp(-dt * 2.2); s.el += (.26 - s.el) * Math.min(1, dt * .8);
    } else s.home = 0;
    s.reveal = s.place.small[0] * smooth(.1, 3.2, a) * fade; s.wash = smooth(.8, 3.6, a) * fade; if (a < 3.8) s.stale = true;
    const k = seat.k * (1 + .06 * s.big); aim(s.cam, s, s.az, s.el, 1, null, k, seat.x, seat.y); feel(s.horse, dt, t, { on: null, joy: .5, cam: s.cam, look: over === s }); s.horse.tack.step(dt); pose(s, dt); picture(s, s.cam, [seat.x, seat.y, k, seat.wide], seat.box, -1); s.ragged = NEAT;
  }
}
const picture = (s, c, spot, box, broad) => Object.assign(s.view, { broad, scene: s.scene, cam: c, water: s.world.water, sea: s.world.sea, wash: s.wash, spot, box });
function openPage() { // from nothing: the scenes paint themselves in as they are ready
  game.phase = 'home'; game.t0 = U.uTime.value; game.ready = false; for (const s of stages) { s.mini = true; s.born = -1; } eye = page; fly.visible = false; painter.fineness = .74; turnPaper(paper.page); blendPaper(1); sound.setPlace('home'); show(home, true); describe();
}
function homeStep(t, dt) {
  for (const s of stages) if (s.horse && s.born < 0 && !stages.some(o => o.born >= 0 && t - o.born < .7)) { s.born = t; s.stale = true; }
  smallStep(t, dt); const up = stages.filter(s => s.born >= 0 && t - s.born > 1.6);
  if (!game.ready && up.length) { game.ready = true; game.look = false; fly.position.copy(perchOf(off)); lastFly.copy(fly.position); fly.userData.fade.value = 1; fly.visible = true; land(spots[up[0].n], 2.6); game.stay = t + 9; }
  if (game.ready) { const to = over && over.born >= 0 ? over : t > game.stay ? up[(up.findIndex(s => spots[s.n] === flight.to) + 1) % up.length] : null; if (to) { if (spots[to.n] !== flight.to) land(spots[to.n], over ? 1.1 : 2.2); game.stay = t + 7; } } // it goes where you point; otherwise it visits each in turn
}
function choose(s, keyed) {
  if (game.phase !== 'home' || !s.horse || s.born < 0) return; sound.start();
  const t = U.uTime.value; if (s.sealed && s.pick.tab === 'wash') s.pick.tab = 'decorate'; game.phase = 'open'; enter(s); s.mini = false; over = null; game.t0 = t; game.ready = false; game.from = { az: s.az, el: s.el, k: s.view.spot[2], reveal: s.reveal, wash: s.wash, goal: .16 + 6.28318 * Math.round((s.az - .16) / 6.28318) };
  tray.classList.add('on'); setTray(); measureTray(); orbit.near = nearOf(s); game.from.lift = covered() / innerHeight; tray.classList.remove('on'); measureTray();
  if (fly.visible) land(off, 1.1); show(home, false); picks.forEach(p => p.blur()); describe(); if (keyed) canvas.focus({ preventScroll: true }); sound.open(); after(1.2, () => sound.nicker(horse.voice, .7)); tune.fresh('scene');
}
const REACH = 5.6;
function openStep(t, dt) { // the small scene grows until it fills the sheet
  const a = t - game.t0, f = game.from, s = stage, e = smooth(.2, 3.0, a), r = smooth(0, 3.2, a), k = Math.exp(Math.log(f.k) * (1 - e)), c = (1 - k) / (1 - f.k), v = viewOf(s), z = smooth(.6, 3.9, a);
  if (a < .9) smallStep(t, dt, 1 - smooth(0, .85, a)); else for (const o of stages) o.mini = false;
  orbit.az = lerp(f.az, f.goal, r); orbit.el = lerp(f.el, place.look.el, r); orbit.zoom = orbit.zoomT = lerp(1, orbit.near, z); orbit.at.set(v.x, v.y, 0).lerp(middle(s), z); orbit.lift = f.lift * z; orbit.vAz = orbit.vEl = orbit.idle = 0; placeCamera(k, s.seat.x * c, s.seat.y * c); painter.fineness = lerp(.74, 1, e);
  s.reveal = lerp(f.reveal, place.reach || REACH, smooth(.5, 3.6, a)); s.wash = lerp(f.wash, 1, smooth(0, 1.5, a)); blendPaper(smooth(.2, 2.6, a));
  picture(s, cam, e < 1 ? [s.seat.x * c, s.seat.y * c, k, s.seat.wide * Math.exp(1.5 * e)] : null, null, e); s.ragged = lerp(NEAT, 1, smooth(.5, 3.6, a));
  if (a > 1.25 && eye === page) { fly.visible = false; eye = cam; } if (a > 3.4 && !game.ready) arrive(); if (a > 3.9) settled();
}
function goHome() { // and back: it shrinks to its seat, and the others paint themselves in beside it
  if (game.phase !== 'play') return; const s = stage, t = U.uTime.value; leave(); sound.start(); sound.slide(); sound.setPlace('home'); turnPaper(paper.page); if (s.wash < 1) s.wash = 1;
  game.phase = 'close'; dress(s); game.t0 = t; game.from = { az: orbit.az, el: orbit.el, zoom: orbit.zoom, at: orbit.at.clone(), lift: orbit.lift, reveal: s.reveal, glow: s.glow }; let n = 0; for (const o of stages) { o.big = o.vAz = 0; if (o !== s) { o.mini = true; o.born = o.horse ? t + 1.5 + .4 * n++ : -1; o.reveal = 0; picks[o.n].classList.remove('in'); } } marks(); describe();
}
function closeStep(t, dt) {
  const a = t - game.t0, f = game.from, s = stage, e = smooth(0, 2.4, a), k = Math.exp(Math.log(s.seat.k) * e), c = (1 - k) / (1 - s.seat.k), v = viewOf(s); orbit.az = f.az + (calm ? 0 : .10) * a; orbit.el = lerp(f.el, .26, e); orbit.zoom = orbit.zoomT = lerp(f.zoom, 1, e); orbit.at.copy(f.at).lerp(cv.set(v.x, v.y, 0), e); orbit.lift = lerp(f.lift, 0, e);
  placeCamera(k, s.seat.x * c, s.seat.y * c); painter.fineness = lerp(1, .74, e); s.reveal = lerp(f.reveal, place.small[0], smooth(0, 1.9, a)); s.glow = lerp(f.glow, 0, e); blendPaper(smooth(0, 2, a));
  picture(s, cam, [s.seat.x * c, s.seat.y * c, k, s.seat.wide * Math.exp(1.5 * (1 - e))], null, 1 - e); s.ragged = lerp(1, NEAT, smooth(0, 1.9, a));
  fly.userData.fade.value = 1 - smooth(0, .7, a); if (a > .75 && eye === cam) { fly.visible = false; eye = page; } if (a > 1.2) show(home, true); if (a > 1.45) smallStep(t, dt);
  if (a >= 2.4) { Object.assign(s, { mini: true, born: t - 9, az: orbit.az, el: orbit.el, home: 0, stale: true }); picks[s.n].classList.add('in'); bits.clear(); motes.clear(); game.phase = 'home'; game.ready = false; tune.fresh('page'); smallStep(t, 0); }
}
const marks = () => picks.forEach((p, i) => { const [name, kind] = NAMES[stages[i].name]; p.classList.toggle('done', !!stages[i].sealed); p.setAttribute('aria-label', `${name}, ${kind}${stages[i].sealed ? ', groomed and saddled' : ''}`); }); // a finished horse gets its seal
function describe() {
  const small = game.phase === 'home' || game.phase === 'close', [name, kind, where] = NAMES[stage.name]; canvas.tabIndex = small ? -1 : 0; if (game.phase === 'ride') { canvas.setAttribute('aria-label', `${name} is on a trail around the water. Hold the up arrow key to walk on and the down arrow key to step back; left and right guide it, too. Drag to look around. Press Escape to go back home, M to mute.`); return; } canvas.setAttribute('aria-label', small ? 'Three small painted scenes, each with a horse.' : `${name}, ${kind}, ${where}. Choose a tool below and rub it over the horse; or hold the space bar to use it. Drag beside the horse or use the arrow keys to walk around it, and scroll or pinch to come closer. When you have food in your hand, click the horse, or press Enter, to feed it. When you decorate, click the mane or tail, or press Enter, to tie something on. Press Escape to choose another horse, M to mute.`);
}
picks.forEach((el, i) => {
  const s = stages[i];
  el.addEventListener('pointerdown', e => { sound.start(); el.setPointerCapture(e.pointerId); s.spun = false; s.vAz = 0; s.held = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() }; });
  el.addEventListener('pointermove', e => {
    const h = s.held; if (!h) return; const dx = e.clientX - h.x, dy = e.clientY - h.y, now = performance.now(), dt = Math.max(8, now - h.t) / 1000; h.x = e.clientX; h.y = e.clientY; h.t = now;
    if (Math.hypot(h.x - h.x0, h.y - h.y0) > 7) s.spun = true; if (s.spun) { s.az -= dx * .012; s.el = clamp(s.el + dy * .005, .08, .62); s.vAz = lerp(s.vAz, clamp(-dx * .012 / dt, -5, 5), .4); el.style.cursor = 'grabbing'; }
  });
  const drop = () => { if (s.held && performance.now() - s.held.t > 70) s.vAz = 0; s.held = null; el.style.cursor = ''; };
  el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
  const point = () => { if (over !== s && game.phase === 'home') { over = s; sound.setPlace('home', s.name); sound.point(i); } }, unpoint = () => { if (over === s) { over = null; if (game.phase === 'home') sound.setPlace('home'); } };
  el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') point(); }); el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') unpoint(); });
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) point(); }); el.addEventListener('blur', unpoint);
  el.addEventListener('click', e => { if (s.spun) { s.spun = false; return; } choose(s, e.detail === 0); });
});
const goBack = () => game.phase === 'ride' ? dismount() : goHome(); back.addEventListener('click', goBack); other.addEventListener('click', goBack);
const working = () => game.phase !== 'home' && game.phase !== 'open' && game.phase !== 'close';

// ---------------------------------------------------------------- hands
const ptr = new Map(), keys = new Set(), washing = () => game.phase === 'play' && game.mode === 'groom' && stage.pick.tab === 'wash', feeding = () => game.phase === 'play' && game.mode === 'groom' && stage.pick.tab === 'food', ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const unit = () => { const px1 = innerHeight / (2 * Math.tan(12.5 * Math.PI / 180) * orbit.base * orbit.zoom); return clamp((touch ? 78 : 58) / (.42 * px1), .8, 1.7); }; // tools stay large enough to see beside a finger
const feelFor = (x, y, within) => horse.find(cam, x, y, innerWidth, innerHeight, { within });
const hairAt = (x, y, within) => { const f = horse.find(cam, x, y, innerWidth, innerHeight, { from: horse.n, within }); if (!f || horse.g.hair[(f.i - horse.n) >> 2].part === 3) return null; const b = feelFor(x, y, 14); return b && !b.hair && b.p.distanceTo(cam.position) < f.p.distanceTo(cam.position) - .35 ? null : f; };
const about = () => clamp(.27 * innerHeight / (.4434 * orbit.base * orbit.zoom), 13, touch ? 34 : 26); // a decoration is as big to the finger as it looks
const toFood = (x, y) => { cv.copy(feed.p).project(cam); return Math.hypot((cv.x * .5 + .5) * innerWidth - x, (.5 - cv.y * .5) * innerHeight - y); }; // how far a finger is from what you hold out
function tapWorld(x, y) {
  if (feeding() && (feelFor(x, y, touch ? 34 : 26) || touch && toFood(x, y) < 60) && feed.give()) { game.idle = 0; horse.earK = [1, 1]; return; }
  if (game.phase === 'play' && game.mode === 'groom' && stage.pick.tab === 'decorate') { const c = horse.charms.at(cam, x, y, innerWidth, innerHeight, about()); if (c) { horse.charms.take(c); sound.undo(); learnt('untie'); game.idle = 0; keepSoon(); return; } const f = hairAt(x, y, touch ? 34 : 24); if (f) { tie(f.i); return; } }
  if (game.phase === 'ride' && !game.ride.seatT && !game.ride.out) { const q = horse.rider.head, p = q.clone().project(cam), o = q.setY(q.y - .75 * horse.size).project(cam), X = v => (v.x * .5 + .5) * innerWidth, Y = v => (.5 - v.y * .5) * innerHeight, h = Math.abs(Y(o) - Y(p)); if (Math.abs(x - X(p)) < h * .42 && y > Y(p) - h * .5 && y < Y(o)) { horse.rider.hello(); sound.tick(3); return; } } // say hello to the girl, and she waves
  if (game.phase === 'play' || game.phase === 'ride') { const f = feelFor(x, y, touch ? 26 : 14); if (f) { groom.love(horse, 2); horse.earK = [1, 1]; horse.lip = 1; if (!game.pet || U.uTime.value - game.pet > 1.6) { game.pet = U.uTime.value; Math.random() < .3 ? sound.snort() : sound.nicker(horse.voice, .8); } return; } }
  ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(ndc, cam); const o = ray.ray.origin, d = ray.ray.direction; // tap the water
  for (let s = 2; s < orbit.base * orbit.zoom + 14; s += .07) { const p = o.clone().addScaledVector(d, s); if (p.y > 2.6) continue; const n = world.near(p.x, p.z), wet = world.wetAt(p.x, p.z) > .02; if (p.y < world.groundY(p.x, p.z)) return; if (wet && n && p.y < n.q.y) { ripple(p.x, p.z, 1); after(.14, () => ripple(p.x, p.z, .6)); sound.drop(); return; } }
}
canvas.addEventListener('pointerdown', e => {
  if (e.button > 0) return; canvas.setPointerCapture(e.pointerId); sound.start(); const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), lt: performance.now(), moved: ptr.size > 0 }; ptr.set(e.pointerId, p); if (e.pointerType !== 'mouse') game.look = false; orbit.vAz = orbit.vEl = 0; orbit.idle = 0; game.idle = 0;
  if (ptr.size === 1 && washing()) { const f = feelFor(p.x, p.y, e.pointerType === 'mouse' ? 12 : 26); if (f) { p.works = true; groom.touch(f, true); return; } }
  if (ptr.size === 1 && feeding() && e.pointerType !== 'mouse' && feed.mode === 'offer' && toFood(p.x, p.y) < 62) { p.food = true; return; } // take it, and bring it to its mouth
  if (ptr.size === 2) { const [a, b] = [...ptr.values()]; a.moved = b.moved = true; a.works = b.works = a.food = b.food = false; groom.away(); orbit.pinch = Math.hypot(a.x - b.x, a.y - b.y); orbit.pz = orbit.zoomT; const f = horse && feelFor((a.x + b.x) / 2, (a.y + b.y) / 2, 60); if (f) orbit.focus.copy(f.p); }
});
canvas.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') { game.mx = e.clientX; game.my = e.clientY; game.look = true; } return; }
  const dx = e.clientX - p.x, dy = e.clientY - p.y, now = performance.now(), dt = Math.max(4, now - p.lt) / 1000; p.lt = now; p.x = game.mx = e.clientX; p.y = game.my = e.clientY; if (Math.hypot(p.x - p.x0, p.y - p.y0) > 7) p.moved = true; orbit.idle = 0; if (p.works || p.food) return;
  const k = 4.4 / Math.min(innerWidth, 1100); if (ptr.size === 2) { const [a, b] = [...ptr.values()]; orbit.zoomT = clamp(orbit.pz * orbit.pinch / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), orbit.near * .34, orbit.near * 1.5); orbit.az -= dx * k * .5; orbit.el = clamp(orbit.el + dy * k * .28, .02, .95); return; }
  if (p.moved && game.phase === 'ride' && game.ride.seatT) { const g = game.ride; g.ly = clamp(g.ly + dx * k * .55, -2.4, 2.4); g.lp = clamp(g.lp + dy * k * .30, -.45, .50); learnt('ride'); return; }
  if (p.moved && working()) { orbit.az -= dx * k; orbit.el = clamp(orbit.el + dy * k * .55, .02, .95); orbit.vAz = lerp(orbit.vAz, -dx * k / dt, .4); orbit.vEl = lerp(orbit.vEl, dy * k * .55 / dt, .4); canvas.style.cursor = 'grabbing'; orbit.spun = (orbit.spun || 0) + Math.abs(dx * k); if (orbit.spun > .7) { learnt('spin'); if (game.phase === 'ride') learnt('ride'); } }
});
const lift = e => {
  const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); canvas.style.cursor = ''; if (p.works) { groom.away(); keepSoon(); return; } if (p.food) { if (!p.moved) feed.give(); return; } if (performance.now() - p.lt > 70) orbit.vAz = orbit.vEl = 0;
  if (e.type === 'pointerup' && !p.moved && performance.now() - p.t < 600 && working()) tapWorld(e.clientX, e.clientY);
};
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('pointerleave', () => { game.look = false; });
canvas.addEventListener('wheel', e => { e.preventDefault(); if (!working()) return; orbit.idle = 0; const u = e.deltaMode === 1 ? 18 : 1, y = clamp(e.deltaY * u, -90, 90), x = clamp(e.deltaX * u, -90, 90); if (y < 0 && horse) { const f = feelFor(e.clientX, e.clientY, 60); if (f) orbit.focus.lerp(f.p, orbit.zoom > orbit.near * .92 ? 1 : .25); } orbit.zoomT = clamp(orbit.zoomT * Math.exp(y * .0011), orbit.near * .34, orbit.near * 1.5); if (Math.abs(x) > Math.abs(y)) orbit.vAz += x * .004; }, { passive: false });
// what the hand is doing, every frame, since the horse moves under it
let kb = null;
function handStep(t, dt) {
  const w = [...ptr.values()].find(p => p.works); let f = null; if (w) { f = feelFor(w.x, w.y, 44); if (f) { groom.touch(f, true); } else groom.away(); }
  else if (washing() && keys.has(' ')) { if (!kb || t > kb.t || kb.tool !== groom.tool) { const c = needy(groom.tool, kb ? cellAt(kb.c) : null); kb = c >= 0 ? { c, t: t + .55, tool: groom.tool } : null; } if (kb) { f = { i: kb.c, p: cellAt(kb.c), n: horse.normal(kb.c), hair: kb.c >= horse.n }; groom.touch(f, true); } else groom.away(); }
  else if (feeding() && feed.mode === 'offer' && game.look) { groom.away(); canvas.style.cursor = 'none'; } else if (washing() && game.look && !ptr.size) { f = feelFor(game.mx, game.my, 12); if (f) groom.touch(f, false); else groom.away(); canvas.style.cursor = f ? 'none' : ''; } else { groom.away(); if (game.look && !ptr.size && game.mode === 'groom' && stage.pick.tab === 'decorate') canvas.style.cursor = horse.charms.at(cam, game.mx, game.my, innerWidth, innerHeight, about()) || hairAt(game.mx, game.my, 24) ? 'pointer' : ''; else if (!ptr.size) canvas.style.cursor = ''; }
  if (groom.on?.rub && orbit.zoom < orbit.near * .9) orbit.focus.lerp(groom.p, Math.min(1, dt * .35));
}
const setMute = (on, save = true) => { sound.hush(on); mute.setAttribute('aria-pressed', on); mute.title = on ? 'Sound on' : 'Mute'; if (save) { if (!on) sound.start(); try { localStorage.setItem('horses-muted', on ? '1' : ''); } catch { /* private window */ } } };
mute.addEventListener('click', () => setMute(!sound.muted)); try { if (localStorage.getItem('horses-muted')) setMute(true, false); } catch { /* fine */ }
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, onButton = document.activeElement instanceof HTMLButtonElement;
  if (k === 'm') setMute(!sound.muted); if (k === 'Escape') goBack();
  if (/^Arrow/.test(k) && game.phase === 'home') { const n = picks.indexOf(document.activeElement), d = /Left|Up/.test(k) ? 2 : 1; picks[n < 0 ? 0 : (n + d) % 3].focus(); e.preventDefault(); return; }
  if (/^Arrow/.test(k) || game.phase === 'ride' && /^[wasd]$/.test(k)) { keys.add(k); e.preventDefault(); sound.start(); const d = /Up$|^w$/.test(k) ? 1 : /Down$|^s$/.test(k) ? -1 : 0; if (d && game.phase === 'ride' && !e.repeat) { rein.last = d; rein.keep = U.uTime.value + .5; } }
  if ((k === ' ' || k === 'Enter') && !onButton && !e.repeat && feeding()) { e.preventDefault(); sound.start(); feed.give(); return; }
  if (k === ' ' && !onButton) { e.preventDefault(); sound.start(); keys.add(k); } if (k === 'Enter' && !onButton && !e.repeat && game.phase === 'play' && game.mode === 'groom' && stage.pick.tab === 'decorate') { const c = nextSpot(); if (c) tie(c.cell, c.z || facing()); }
});
addEventListener('keyup', e => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)); addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => { sound.hidden(document.hidden); if (document.hidden && working()) keep(); }); addEventListener('pagehide', () => { if (working()) keep(); });

// ---------------------------------------------------------------- every frame
let prev = 0;
const floorAt = (x, z) => { const w = world.wetAt(x, z) > 0 ? world.near(x, z)?.q.y ?? -9 : -9; return Math.max(world.groundY(x, z), w); };
// spinning, leaning and zooming
function turn(t, dt) {
  orbit.idle += dt; const spin = game.mode === 'admire' && orbit.idle > 5 ? .07 : orbit.idle > 60 || game.phase === 'intro' ? .03 : 0; orbit.drift = lerp(orbit.drift || 0, calm || groom.on?.rub ? 0 : spin, Math.min(1, dt * .8));
  if (orbit.goal != null) { if ([...ptr.values()].some(p => p.moved) || keys.size) orbit.goal = null; else { const d = orbit.goal - orbit.az; orbit.az += d * Math.min(1, dt * 2.6); if (Math.abs(d) < .01) orbit.goal = null; } }
  if (keys.size) { const k = dt * 9; if (keys.has('ArrowLeft')) orbit.vAz -= k; if (keys.has('ArrowRight')) orbit.vAz += k; if (keys.has('ArrowUp')) orbit.vEl += k * .5; if (keys.has('ArrowDown')) orbit.vEl -= k * .5; if (!keys.has(' ') || keys.size > 1) { orbit.idle = 0; learnt('spin'); } }
  if (!ptr.size || groom.on?.rub) { orbit.az += (orbit.vAz + orbit.drift) * dt; orbit.el = clamp(orbit.el + orbit.vEl * dt, .02, .95); orbit.vAz = clamp(orbit.vAz * Math.exp(-dt * 2.6), -3.2, 3.2); orbit.vEl *= Math.exp(-dt * 5); }
  if (game.mode === 'admire' && orbit.idle > 2) orbit.zoomT += (orbit.near * 1.12 - orbit.zoomT) * Math.min(1, dt * .8);
  const e = Math.min(1, dt * 2.6), close = smooth(.95, .5, orbit.zoom / orbit.near), m = middle(stage); orbit.lift += (covered() / Math.max(1, innerHeight) - orbit.lift) * e; orbit.fk = lerp(orbit.fk || 0, orbit.fed ? lerp(.78, .24, smooth(.6, 1.5, cam.aspect)) : 0, Math.min(1, dt * 3)); if (orbit.fk > .002) m.lerp(horse.spot(B.body, ...horse.g.S.hp(.74, -.14, 0)), orbit.fk); m.lerp(orbit.focus, close * .92); orbit.at.lerp(m, Math.min(1, dt * 4)); orbit.zoom += (orbit.zoomT - orbit.zoom) * Math.min(1, dt * 6); placeCamera();
}
function step(dt) {
  const t = U.uTime.value += dt;
  for (let i = later.length - 1; i >= 0; i--) if (t >= later[i].t) later.splice(i, 1)[0].f();
  if (game.phase !== 'ride') { const c = U.uClear.value, on = game.phase !== 'home' && game.phase !== 'close'; c.set(0, 2.5, 0, on ? Math.min(1, c.w + dt * .8) : Math.max(0, c.w - dt * .8)); U.uBroad.value = 1.5; } // spin round to the tail, and the tree by the stall steps aside
  if (game.phase === 'home') { homeStep(t, dt); flyStep(t, dt); return; }
  const s = stage, full = place.reach || REACH;
  if (game.phase === 'intro') { const a = t - game.t0; s.reveal = full * smooth(.3, 4.0, a); s.wash = smooth(.8, 4.4, a); blendPaper(smooth(0, 1.6, a)); if (a > 3.6 && !game.ready) arrive(); if (a > 4.4) settled(); }
  if (game.phase === 'outro') { const a = t - game.t0, T = s.trail; s.wash = 1 - smooth(.2, 2.4, a); s.reveal = full * (1 - smooth(.5, 2.6, a)); fly.userData.fade.value = 1 - smooth(0, .8, a); s.glow *= Math.exp(-dt * 2); if (a > 2.9 && T && T.ready >= T.total) game.then(); else if (a > 4.5) $('wait').classList.remove('gone'); }
  if (game.phase === 'open') openStep(t, dt); else if (game.phase === 'close') closeStep(t, dt);
  if (game.phase === 'home') return;
  if (game.phase === 'ride') { rideStep(t, dt); if (game.phase !== 'ride') return; rideCamera(dt); world.show(cam, horse.pos.x, horse.pos.z); } else if (working()) turn(t, dt);
  { const q = V(place.voice[0], 0, place.voice[1]), r = V(1, 0, 0).applyQuaternion(cam.quaternion); sound.at(clamp(q.dot(r) / 3.6, -.75, .75), q.dot(cam.position.clone().normalize()) > 0 ? 1 : .4); }
  if (game.phase === 'play') {
    handStep(t, dt); mind(t, dt); guide(t, dt);
    s.glow += ((game.mode === 'admire' ? smooth(0, 4, t - game.doneAt) * .8 : 0) - s.glow) * Math.min(1, dt * .9); const offer = game.mode === 'admire' && t > game.offer; show(next, offer); show(other, offer); show(more, offer);
  } else horse.tack.step(dt);
  if (game.phase === 'play') { const w = [...ptr.values()].find(p => p.food), at = w ? [w.x, w.y - 34] : game.look ? [game.mx, game.my] : null, fed = feed.step(dt, t, { horse, cam, scale: unit(), floor: floorAt, on: feeding(), at: at && [at[0] / innerWidth * 2 - 1, 1 - at[1] / innerHeight * 2] }); if (fed) thanks(fed); }
  if (game.phase === 'play' || game.phase === 'intro' || game.phase === 'outro') groom.step(dt, t, { horse, cam, scale: unit(), floor: floorAt, done: s.did });
  feel(horse, dt, t, { on: groom.on?.rub, tool: groom.tool, p: groom.p, cam, joy: game.joy, look: game.mode === 'admire' || game.phase === 'open' }); if (game.phase === 'play') feed.lead(horse, dt, t); if (game.phase === 'ride') { const w = horse.want, k = Math.max(smooth(.08, .5, Math.abs(horse.speed)), game.ride.seat); w.neck = lerp(w.neck, horse.speed < -.05 ? .05 : -.13 - .20 * game.ride.seat + .03 * Math.sin(t * .4), k); w.nod = .02; w.turn = lerp(w.turn, clamp(w.turn * .30 + (horse.turning || 0) * .5, -.4, .4), k); w.ear = .55 + .3 * Math.sin(t * .5); w.lid = 0; if (game.said === 'ride' && t - game.saidAt > 6) learnt('ride'); }
  pose(s, dt); if (game.phase === 'ride') horse.rider.step(dt, t, cam, 1 - smooth(.18, .5, game.ride.seat)); flyStep(t, dt); bits.step(dt, t, floorAt, () => null); motes.step(dt, t);
}
let tick = 0; const views = [];
const cast = (s, t) => { wear(s); renderer.setRenderTarget(t); renderer.clear(true, true, true); renderer.render(s.shadows, s.sunCam); };
function draw() {
  renderer.info.reset(); views.length = 0; tick++; const busy = game.phase !== 'home';
  for (const s of stages) if (s.mini && s.horse && s.reveal > 0) { if (!s.small || (s.stale ? (tick + s.n) % 3 === 0 : (tick + s.n * 3) % 9 === 0)) { cast(s, s.small ??= target(1024)); s.stale = false; } views.push(s.view); }
  if (busy) { if (tick & 1 || game.phase !== 'play') cast(stage, shadowRT); if (working()) picture(stage, cam, null, null, 1); views.unshift(stage.view); }
  painter.render(views, eye, tools, busy ? stage.glow * (game.phase === 'close' ? 1 - smooth(0, 2.4, U.uTime.value - game.t0) : 1) : 0);
}
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - prev) / 1000, s = unmade(), skip = game.phase === 'home' && (s || tune.half) && raw < .029; // on the first page, every other frame may be left out
  if (window.stable.paused) { prev = now; return; } if (!skip) { prev = now; step(Math.min(.04, Math.max(.001, raw))); draw(); }
  const idle = game.phase === 'play' && !groom.on && raw < .030, soonRide = game.phase === 'play' && (game.mode === 'admire' || stage.pick.tab === 'saddle'), making = s && !soonRide && (game.phase === 'home' ? 9 : idle ? 1.2 : 0); if (making && lay(s, performance.now() + making)) { recall(s, s.saved); marks(); }
  const trail = game.phase === 'outro' ? U.uTime.value - game.t0 > 2.6 ? 60 : 9 : soonRide ? idle || game.mode === 'admire' ? 3.5 : 0 : !s && idle ? 1.2 : 0; if (trail && !(stage.trail?.ready >= stage.trail?.total)) layOn(stage, performance.now() + trail);
  if (!skip && raw < .2 && !document.hidden && !(making > 2)) tune.tick(raw);
}
renderer.setClearColor(0x000000, 0);
window.stable = { rein, mount, dismount, takeSeat, moveOn, layOn, rideCamera, cam, game, orbit, U, step, draw, sound, stages, lay, begin, choose, goHome, finish, painter, renderer, fly, flight, groom, motes, feed, tune, known, put, tie, turnTo, setTray, wanted, needy, cellAt, nextSpot, keep, get stage() { return stage; }, get horse() { return horse; }, get world() { return world; }, at: p => { const q = V(...(p.isVector3 ? p.toArray() : p)).project(cam); return [(q.x * .5 + .5) * innerWidth, (.5 - q.y * .5) * innerHeight]; } };
// what to keep if the page is reloaded in the middle of it
const memory = () => ({ level, home: game.phase === 'home' || game.phase === 'close', places: stages.map(keepOf) });
const boot = saved => {
  resize(); for (const s of stages) s.saved = saved?.places?.[s.n] || stored(s); for (const s of stages) s.sealed = !!s.saved?.sealed; marks(); const n = saved?.level != null && !saved.home ? saved.level % 3 : -1, first = stages[Math.max(0, n)]; lay(first); recall(first, first.saved);
  if (n >= 0) begin(first); else openPage();
  { const s = first; cast(s, shadowRT); const was = s.mini; s.mini = false; aim(cam, s, .12, .25); picture(s, cam, null, null, 1); painter.warm([s.view], cam, tools); s.mini = was; } draw(); $('wait').classList.add('gone');
  requestAnimationFrame(n => { prev = n; requestAnimationFrame(frame); });
};
const hot = window.claude?.hot; hot?.snapshot?.(memory); hot?.ready ? hot.ready(boot) : boot(hot?.data);
