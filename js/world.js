// The 3D tunnels. One shared maze, drawn once per team from that team's eyes.
import * as THREE from '../vendor/three.module.min.js';
import { TEAMS } from './game.js';

const C = 4, HIGH = 3.4, EYE = 1.65;              // cell size, ceiling, eye height
const rand = (a, b) => a + Math.random() * (b - a);

function pixelTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function speckle(g, w, h, amt) {
  const d = g.getImageData(0, 0, w, h);
  for (let i = 0; i < d.data.length; i += 4) { const n = rand(-amt, amt); d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
  g.putImageData(d, 0, 0);
}
function bricks(g, w, h) {
  g.fillStyle = '#39342f'; g.fillRect(0, 0, w, h);
  const rows = 6, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -14 : 0;
    while (x < w) {
      const bw = 26 + ((r * 7 + x) % 3 + 3) % 3 * 4, l = rand(120, 185);
      g.fillStyle = `rgb(${l},${l * .96},${l * .9})`; g.fillRect(x + 1, r * rh + 1, bw - 2, rh - 2);
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 1, r * rh + 1, bw - 2, 2);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 1, (r + 1) * rh - 3, bw - 2, 2);
      if (Math.random() < .25) { g.fillStyle = 'rgba(0,0,0,.4)'; let cx = x + rand(6, bw - 6), cy = r * rh + 3; for (let k = 0; k < 7; k++) { g.fillRect(cx | 0, cy | 0, 2, 2); cx += rand(-2, 2); cy += 2; } }
      x += bw;
    }
  }
  speckle(g, w, h, 16);
}
function dirt(base) {
  return (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(0,0,0,.18)' : 'rgba(255,235,200,.1)'; const s = rand(2, 9); g.fillRect(rand(0, w) | 0, rand(0, h) | 0, s | 0, s * .6 | 0); }
    speckle(g, w, h, 14);
  };
}
function daylight(g, w, h) {
  const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#5fb7ee'); s.addColorStop(.62, '#fff3c4'); g.fillStyle = s; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fffbe0'; g.beginPath(); g.arc(w * .5, h * .42, 13, 0, 7); g.fill();
  [['#8fb07a', .6, 8], ['#5f9150', .7, 6], ['#3f7a3a', .8, 4]].forEach(([c, y, a], k) => { g.fillStyle = c; for (let x = 0; x < w; x++) { const t = h * y + Math.sin(x / (14 - k * 2) + k * 2) * a; g.fillRect(x, t | 0, 1, h); } });
}
const glowTex = () => pixelTexture(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,200,110,1)'); r.addColorStop(.25, 'rgba(255,140,40,.45)'); r.addColorStop(1, 'rgba(255,90,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const flameTex = () => pixelTexture(16, 16, g => { [['#ff7a1a', 3, 4, 10, 11], ['#ff7a1a', 5, 1, 5, 4], ['#ffc53d', 5, 6, 6, 8], ['#fff2b0', 6, 9, 4, 5]].forEach(([c, ...r]) => { g.fillStyle = c; g.fillRect(...r); }); });

const mat = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
function box(w, h, d, m, x, y, z, parent) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; }

// Blocky person. Faces +z.
function person({ shirt, pants, skin, bandit }) {
  const g = new THREE.Group(), S = mat(shirt), P = mat(pants), K = mat(skin), D = mat('#1c1614');
  const limb = (x, y, w, h, m, tip) => { const j = new THREE.Group(); j.position.set(x, y, 0); box(w, h, w, m, 0, -h / 2, 0, j); box(w * 1.05, .16, w * 1.25, tip, 0, -h, .03, j); g.add(j); return j; };
  const legs = [limb(-.15, .8, .24, .74, P, D), limb(.15, .8, .24, .74, P, D)];
  box(.62, .7, .34, S, 0, 1.13, 0, g);
  const arms = [limb(-.42, 1.44, .2, .6, S, K), limb(.42, 1.44, .2, .6, S, K)];
  const head = new THREE.Group(); head.position.y = 1.7; g.add(head);
  box(.4, .4, .38, K, 0, .03, 0, head);
  if (bandit) {
    box(.43, .2, .41, mat('#b3261e'), 0, -.08, 0, head);                                   // bandana
    box(.72, .06, .7, D, 0, .22, 0, head); box(.42, .22, .42, D, 0, .34, 0, head);          // hat
    const eye = new THREE.MeshBasicMaterial({ color: '#ffd23d' });
    box(.08, .06, .02, eye, -.1, .1, .2, head); box(.08, .06, .02, eye, .1, .1, .2, head);
    box(.07, .95, .03, mat('#cfd6dc', { emissive: '#30363a' }), 0, -1.05, .25, arms[1]).rotation.x = -.5;
    box(.26, .06, .08, mat('#8a6a2a'), 0, -.66, .08, arms[1]);
  } else {
    box(.43, .14, .41, S, 0, .2, 0, head); box(.43, .04, .2, S, 0, .15, .26, head);         // cap
    box(.44, .5, .2, mat('#6b4a2b'), 0, 1.15, -.26, g);                                     // backpack
  }
  g.userData = { legs, arms, head, mats: [S, P, K] };
  return g;
}
function run(g, phase, amt) {
  const { legs, arms } = g.userData, s = Math.sin(phase) * amt;
  legs[0].rotation.x = s; legs[1].rotation.x = -s; arms[0].rotation.x = -s; arms[1].rotation.x = s;
}

const yawOf = (dx, dz) => Math.atan2(-dx, -dz);
const pt = (path, s) => { const n = path.length - 1; s = Math.max(0, Math.min(n, s)); const i = Math.min(n - 1, Math.floor(s)), f = s - i, a = path[i], b = path[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
const smooth = (path, s) => { let x = 0, y = 0; for (let k = -2; k <= 2; k++) { const p = pt(path, s + k * .18); x += p[0] / 5; y += p[1] / 5; } return [x, y]; };
export const progress = (m, now) => Math.max(0, Math.min(1, (now - m.t0) / (m.t1 - m.t0))) * (m.path.length - 1);

export function grid(n) { return n <= 3 ? [n, 1] : n === 4 ? [2, 2] : n <= 6 ? [3, 2] : [4, 2]; }

export class World {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.autoClear = false;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0a0c0f');
    this.scene.fog = new THREE.Fog('#0a0c0f', 5, 34);
    this.cam = new THREE.PerspectiveCamera(72, 1, .05, 90); this.cam.rotation.order = 'YXZ'; this.scene.add(this.cam);
    this.scene.add(new THREE.HemisphereLight('#93a5c4', '#5a4028', 1.35));
    this.lamp = new THREE.PointLight('#ffb561', 26, 24, 1.35); this.lamp.position.set(.5, .35, -.2); this.cam.add(this.lamp);
    this.tex = { wall: pixelTexture(128, 128, bricks), floor: pixelTexture(64, 64, dirt('#7a5f42'), [1, 1]), roof: pixelTexture(64, 64, dirt('#4d4a4a'), [1, 1]), day: pixelTexture(128, 96, daylight), glow: glowTex(), flame: flameTex() };
    this.maze = null; this.views = new Map(); this.W = 0; this.H = 0;
    this.buildHand();
  }
  buildHand() {        // the torch and arm you see in first person
    const h = this.hand = new THREE.Group(); this.sleeve = mat('#fff');
    const opt = { depthTest: true };
    const arm = box(.13, .13, .5, this.sleeve, .02, -.06, .2, h); arm.rotation.x = .25;
    box(.12, .13, .14, mat('#d9a27a'), 0, 0, -.06, h);
    box(.05, .5, .05, mat('#6b4526'), 0, .12, -.07, h); box(.09, .1, .09, mat('#2b2420'), 0, .38, -.07, h);
    const f = this.handFlame = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.flame, fog: false, ...opt })); f.scale.set(.2, .26, 1); f.position.set(0, .54, -.07); h.add(f);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .55 })); gl.scale.set(.9, .9, 1); gl.position.copy(f.position); h.add(gl);
    this.cam.add(h);
  }
  load(maze) {
    if (this.level) { this.scene.remove(this.level); this.level.traverse(o => { o.geometry?.dispose(); if (o.material && !o.isSprite) o.material.dispose(); }); }
    this.maze = maze; this.views.clear();
    const L = this.level = new THREE.Group(); this.scene.add(L);
    const { w, h } = maze, open = new Set(maze.edges.flatMap(([a, b]) => [a + '|' + b, b + '|' + a]));
    const walls = [], posts = new Set(), goal = maze.sol[maze.sol.length - 1];
    const add = (x, y, vert) => { walls.push([x, y, vert]); if (vert) { posts.add(x + ',' + (y - .5)); posts.add(x + ',' + (y + .5)); } else { posts.add((x - .5) + ',' + y); posts.add((x + .5) + ',' + y); } };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (x === 0) add(-.5, y, true); if (y === 0) add(x, -.5, false);
      if (x === w - 1) { if (y !== goal[1]) add(x + .5, y, true); } else if (!open.has([x, y] + '|' + [x + 1, y])) add(x + .5, y, true);
      if (y === h - 1 || !open.has([x, y] + '|' + [x, y + 1])) add(x, y + .5, false);
    }
    // the exit porch, open to daylight
    add(goal[0] + 1, goal[1] - .5, false); add(goal[0] + 1, goal[1] + .5, false);
    // colour shifts from cold blue stone to warm red as you near the exit
    const stops = ['#7f93b5', '#8fa58a', '#c4a06a', '#d08258'].map(c => new THREE.Color(c));
    const zone = x => { const f = Math.max(0, Math.min(.999, x / w)) * 3, i = Math.floor(f); return stops[i].clone().lerp(stops[i + 1], f - i); };
    const wm = mat('#fff', { map: this.tex.wall }), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(C, HIGH, .4), wm, walls.length);
    walls.forEach(([x, y, v], i) => { Q.setFromAxisAngle(UP, v ? Math.PI / 2 : 0); im.setMatrixAt(i, M.compose(new THREE.Vector3(x * C, HIGH / 2, y * C), Q, one)); im.setColorAt(i, zone(x)); });
    const pg = new THREE.BoxGeometry(.62, HIGH, .62); pg.attributes.uv.array.forEach((u, i, a) => { if (i % 2 === 0) a[i] = u * .2; });
    const pm = new THREE.InstancedMesh(pg, wm, posts.size); Q.identity();
    [...posts].forEach((k, i) => { const [x, y] = k.split(',').map(Number); pm.setMatrixAt(i, M.compose(new THREE.Vector3(x * C, HIGH / 2, y * C), Q, one)); pm.setColorAt(i, zone(x).multiplyScalar(.8)); });
    im.frustumCulled = pm.frustumCulled = false; L.add(im, pm);
    const plane = (tex, y, flip) => { const g = new THREE.PlaneGeometry((w + 1) * C, h * C); g.attributes.uv.array.forEach((u, i, a) => a[i] = u * (i % 2 ? h : w + 1) * 2); const p = new THREE.Mesh(g, mat('#fff', { map: tex })); p.rotation.x = flip ? Math.PI / 2 : -Math.PI / 2; p.position.set(w / 2 * C, y, (h - 1) / 2 * C); L.add(p); };
    plane(this.tex.floor, 0, false); plane(this.tex.roof, HIGH, true);
    const ex = (goal[0] + 1.55) * C, day = new THREE.Mesh(new THREE.PlaneGeometry(C * 1.1, HIGH * 1.05), new THREE.MeshBasicMaterial({ map: this.tex.day, fog: false })); day.position.set(ex, HIGH / 2, goal[1] * C); day.rotation.y = -Math.PI / 2; L.add(day);
    const sun = new THREE.PointLight('#fff0c0', 60, 26, 1.3); sun.position.set(ex - 1.5, 2, goal[1] * C); L.add(sun);
    // wall torches, more of them along the paths people actually run
    const hot = new Set([...maze.sol, ...maze.junctions.flatMap(j => j.camp)].map(String)), spots = [];
    for (const [x, y, v] of walls) for (const s of [-1, 1]) {
      const cell = v ? [x + s * .5, y] : [x, y + s * .5];
      if (hot.has(String(cell)) && Math.random() < .3) spots.push(v ? [x * C + s * .34, y * C] : [x * C, y * C + s * .34]);
    }
    const pos = new Float32Array(spots.flatMap(([x, z]) => [x, 2.25, z])), pg2 = new THREE.BufferGeometry(); pg2.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.flames = new THREE.PointsMaterial({ map: this.tex.flame, size: .5, alphaTest: .4 });
    this.glows = new THREE.PointsMaterial({ map: this.tex.glow, size: 3.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    L.add(new THREE.Points(pg2, this.flames), new THREE.Points(pg2, this.glows));
    const sticks = new THREE.InstancedMesh(new THREE.BoxGeometry(.1, .5, .1), mat('#5b3a20'), spots.length || 1);
    spots.forEach(([x, z], i) => sticks.setMatrixAt(i, M.makeTranslation(x, 1.85, z))); sticks.frustumCulled = false; if (spots.length) L.add(sticks);
    // numbered signs hanging over each intersection
    maze.junctions.forEach((j, i) => {
      const t = pixelTexture(64, 40, g => { g.fillStyle = '#4a2f18'; g.fillRect(0, 0, 64, 40); g.fillStyle = '#8a5a2e'; g.fillRect(3, 3, 58, 34); g.fillStyle = '#fff0cf'; g.font = 'bold 28px Georgia'; g.textAlign = 'center'; g.fillText(i + 1, 32, 30); });
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t })); s.scale.set(1.1, .7, 1); const p = maze.sol[j.i]; s.position.set(p[0] * C, 2.95, p[1] * C); L.add(s);
    });
    this.runners = new Map();
    this.bandits = [0, 1, 2].map(i => { const b = person({ shirt: ['#3a3442', '#4a3a2a', '#2f3b38'][i], pants: '#2a2420', skin: '#c08a63', bandit: true }); L.add(b); return b; });
    // boulders that block the way when a team runs out of time
    const rm = [mat('#7d756b'), mat('#665e56'), mat('#8f8474')];
    this.rocks = Array.from({ length: 22 }, (_, i) => {
      const r = i < 9 ? rand(.7, 1) : rand(.4, .75), b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rm[i % 3]); b.rotation.set(rand(0, 6), rand(0, 6), 0);
      b.userData = { x: ((i % 5) - 2) * .8 + rand(-.2, .2), z: rand(-.5, .5) + (i < 9 ? .3 : 0), y: Math.min(2.9, .4 + (i / 5 | 0) * .72 + rand(-.1, .1)), wait: (i / 5 | 0) * .16 + rand(0, .15) }; b.visible = false; L.add(b); return b;
    });
    // dust for the cave-in
    const dn = 240, dp = new Float32Array(dn * 3).map((_, i) => i % 3 === 1 ? rand(0, HIGH) : rand(-5, 5)), dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#b39b7a', size: .09 })); this.dust.frustumCulled = false; this.dust.visible = false; L.add(this.dust);
  }
  // Where a team's camera wants to be, and which way it looks.
  goal(T, now) {
    const { sol, junctions } = this.maze, J = junctions[Math.min(T.at, junctions.length - 1)], c = sol[J.i];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
    if (T.state === 'question' || T.state === 'reveal') {
      const a = sub(sol[J.i + 1], c), b = sub(J.camp[1], c);
      if (T.state === 'reveal') { const d = T.d.ok || T.d.cave ? a : b; return { p: T.d.cave ? [c[0] - a[0] * .3, c[1] - a[1] * .3] : c, yaw: yawOf(...d), move: 0 }; }
      let s = [a[0] + b[0], a[1] + b[1]]; let pull = .3; if (!s[0] && !s[1]) { s = sub(c, sol[J.i - 1]); pull = .95; }   // T-junction: stand back to see both ways
      const l = Math.hypot(...s), sway = Math.sin(now * .7) * .16;
      return { p: [c[0] - s[0] / l * pull, c[1] - s[1] / l * pull], yaw: yawOf(...s) + sway, move: 0 };
    }
    if (T.state === 'fight') { const e = J.camp[J.camp.length - 1], d = sub(e, J.camp[J.camp.length - 2]); return { p: [e[0] - d[0] * .3, e[1] - d[1] * .3], yaw: yawOf(...d) + Math.sin(now * 9) * .015, move: 0 }; }
    const m = T.move, n = m.path.length - 1; let s = progress(m, now);
    if (T.state === 'walk' && T.d.then === 'fight') s = Math.min(s, n - .3);
    if (T.d.won) s = Math.max(s, .3);
    if (T.d.won && now < m.t0) { const d = sub(m.path[0], m.path[1]); return { p: pt(m.path, s), yaw: yawOf(...d), move: 0 }; }
    const p = smooth(m.path, s), q = smooth(m.path, s + .55); let d = sub(q, p);
    if (Math.hypot(...d) < .12) d = sub(m.path[n], m.path[n - 1]);
    if (T.state === 'out') return { p: [m.path[n][0] - .25, m.path[n][1]], yaw: yawOf(1, 0) + Math.sin(now * .5) * .1, move: 0 };
    return { p, yaw: yawOf(...d), move: s > 0 && s < n && T.state === 'walk' ? 1 : 0 };
  }
  frame(game, now, dt, cssW, cssH) {
    if (!game.maze) return;
    if (this.maze !== game.maze) this.load(game.maze);
    const pr = Math.min(devicePixelRatio || 1, cssW > 1900 ? 1 : 1.5);
    if (this.W !== cssW || this.H !== cssH || this.pr !== pr) { this.W = cssW; this.H = cssH; this.pr = pr; this.r.setPixelRatio(pr); this.r.setSize(cssW, cssH, false); }
    const list = [...game.teams], [cols, rows] = grid(list.length), vw = cssW / cols, vh = cssH / rows, quake = game.collapse && game.phase === 'race';
    list.forEach(([t, T], k) => {
      let v = this.views.get(t); const g = this.goal(T, now);
      if (!v) this.views.set(t, v = { x: g.p[0], y: g.p[1], yaw: g.yaw, bob: 0, amt: 0, hits: 0, swing: 0, flash: 0 });
      const kp = 1 - Math.exp(-dt * 11), ky = 1 - Math.exp(-dt * 7);
      v.x += (g.p[0] - v.x) * kp; v.y += (g.p[1] - v.y) * kp;
      v.yaw += Math.atan2(Math.sin(g.yaw - v.yaw), Math.cos(g.yaw - v.yaw)) * ky;
      v.amt += (g.move - v.amt) * Math.min(1, dt * 8); v.bob += dt * 11 * v.amt;
      if (T.hits !== v.hits) { v.hits = T.hits; v.swing = 1; v.flash = 1; }
      v.swing = Math.max(0, v.swing - dt * 4.5); v.flash = Math.max(0, v.flash - dt * 6);
      let f = this.runners.get(t);
      if (!f) { f = person({ shirt: TEAMS[t][1], pants: '#39404a', skin: ['#d9a27a', '#8d5a3b', '#f0c5a0', '#b97d56'][k % 4] }); this.runners.set(t, f); this.level.add(f); }
      f.position.set(v.x * C + ((k % 3) - 1) * .5, Math.abs(Math.sin(v.bob)) * .08, v.y * C + ((k / 3 | 0) - .5) * .5); f.rotation.y = v.yaw + Math.PI; run(f, v.bob, v.amt * .9);
      if (T.state === 'fight') run(f, now * 14, .7);
    });
    const flick = 1 + Math.sin(now * 17) * .06 + Math.sin(now * 41) * .05;
    this.r.setScissorTest(false); this.r.setViewport(0, 0, cssW, cssH); this.r.clear(); this.r.setScissorTest(true);
    list.forEach(([t, T], k) => {
      const v = this.views.get(t), x = (k % cols) * vw, y = (k / cols | 0) * vh, cam = this.cam;
      cam.aspect = vw / vh; cam.fov = cam.aspect < 1 ? 84 : 72; cam.updateProjectionMatrix();
      cam.position.set(v.x * C + Math.cos(v.yaw) * Math.sin(v.bob) * .05, EYE + Math.abs(Math.cos(v.bob)) * .1 * v.amt, v.y * C);
      cam.rotation.set(-.02, v.yaw, Math.sin(v.bob) * .008);
      const left = T.state === 'question' ? T.until - now : 99, cave = T.state === 'reveal' && T.d.cave;
      const shake = cave ? Math.max(.4, 2.6 - (now - T.since) * 1.2) : left < 6 ? .3 + (6 - left) * .15 : quake ? .8 : 0;   // the roof starts to go in the last seconds
      if (shake) { cam.position.y += Math.sin(now * 47 + k) * .035 * shake; cam.rotation.z += Math.sin(now * 39 + k) * .012 * shake; }
      if (T.state === 'fight') { const jab = Math.max(0, Math.sin((now - T.since) * 3.1)) ** 12; cam.rotation.x += jab * .05; }
      this.lamp.intensity = 26 * flick;
      this.sleeve.color.set(TEAMS[t][1]);
      const sw = Math.sin(v.swing * Math.PI), side = Math.min(.62, .42 * cam.aspect + .06);
      this.hand.position.set(side + Math.sin(v.bob) * .025 - sw * .35, -.5 + Math.abs(Math.cos(v.bob)) * .03 * v.amt + sw * .12, -.85 - sw * .35); this.hand.rotation.set(-.1 - sw * .9, .15, -.12 + sw * .5);
      this.hand.visible = T.state !== 'out';
      this.handFlame.scale.set(.2, .26 * flick, 1);
      this.flames.size = .5 * vh / cssH; this.glows.size = 3.2 * flick * vh / cssH; this.dust.material.size = .09 * vh / cssH;
      for (const [o, f] of this.runners) f.visible = o !== t && Math.hypot(f.position.x - cam.position.x, f.position.z - cam.position.z) > 2.1;
      this.placeBandits(T, v, now);
      this.placeRocks(T, now);
      this.dust.visible = shake > 0; if (shake) { this.dust.position.set(cam.position.x, -((now * 2.2) % 1.2), cam.position.z); }
      this.r.setViewport(x, cssH - y - vh, vw, vh); this.r.setScissor(x, cssH - y - vh, vw, vh);
      this.r.render(this.scene, cam);
    });
  }
  placeRocks(T, now) {
    const on = T.state === 'reveal' && T.d.cave || T.state === 'walk' && T.d.cave && now - T.since < 2;
    if (!on) { this.rocks.forEach(r => r.visible = false); return; }
    if (T.state === 'reveal') { const { sol, junctions } = this.maze, i = junctions[T.at].i; T.block = [sol[i], sol[i + 1]]; T.fell = T.since; }
    const [c, e] = T.block, d = [e[0] - c[0], e[1] - c[1]];
    this.rocks.forEach(r => { const u = r.userData, f = Math.max(0, now - T.fell - u.wait), y = Math.max(u.y, HIGH + .8 - 9 * f * f); r.visible = f > 0;
      r.position.set((c[0] + d[0] * .62) * C - d[1] * u.x + d[0] * u.z, y, (c[1] + d[1] * .62) * C + d[0] * u.x + d[1] * u.z); });
  }
  placeBandits(T, v, now) {
    const J = this.maze.junctions[Math.min(T.at, this.maze.junctions.length - 1)], e = J.camp[J.camp.length - 1], q = J.camp[J.camp.length - 2], d = [e[0] - q[0], e[1] - q[1]];
    const n = T.state === 'fight' || T.d.won ? T.d.lvl : Math.max(1, Math.min(3, T.wrong + (T.state === 'question' ? 1 : 0)));
    const since = now - T.since;
    this.bandits.forEach((b, i) => {
      b.visible = i < n; if (!b.visible) return;
      const off = n === 1 ? 0 : (i - (n - 1) / 2) * 1.05, back = .3 + (n === 3 && i === 1 ? .06 : 0);
      let fwd = 0, fall = 0;
      if (T.state === 'fight') { fwd = Math.max(0, Math.sin(since * 3.1 + i * 2)) ** 6 * .16; if (v.flash > 0) fwd -= v.flash * .06; }
      if (T.d.won) fall = Math.min(1, since * 2.2);
      b.position.set((e[0] + d[0] * (back - fwd)) * C - d[1] * off, 0, (e[1] + d[1] * (back - fwd)) * C + d[0] * off);
      b.rotation.set(0, Math.atan2(-d[0], -d[1]), 0); b.rotateX(-fall * 1.5);
      const { arms, legs, head, mats } = b.userData, a = T.state === 'fight' ? Math.sin(since * 6.2 + i * 2) : Math.sin(now * 2 + i) * .15 - .4;
      arms[1].rotation.x = -1.5 + a * .9; arms[0].rotation.x = -.5 - a * .3; legs[0].rotation.x = .2; legs[1].rotation.x = -.2; head.rotation.y = Math.sin(now * 1.7 + i) * .15;
      mats.forEach(m => m.emissive.setScalar(T.state === 'fight' ? v.flash * .8 : 0));
    });
  }
}
