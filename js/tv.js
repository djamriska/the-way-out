import { Game, TEAMS, parseCSV } from './game.js';
import { World, grid, progress } from './world.js';
import { broker, peerId, peerOptions } from './net.js';
const $ = s => document.querySelector(s);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const mem = (st, k, v) => { try { if (v === undefined) return JSON.parse(st().getItem(k)); st().setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
const L = () => localStorage, SS = () => sessionStorage;
const money = n => '$' + n.toLocaleString();
let picked = false, G, world, code, peer, online = false, lobKey = '', overDone = null;
const conns = new Map();

// ---------- sound ----------
let AC = null;
const audio = () => { try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); AC.resume(); } catch (e) {} };
function tone(f, t, d, type = 'triangle', v = .12) { if (!AC || AC.state !== 'running') return; const o = AC.createOscillator(), g = AC.createGain(), a = AC.currentTime + t; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(.001, a + d); o.connect(g).connect(AC.destination); o.start(a); o.stop(a + d); }
const SND = {
  start: () => [262, 330, 392, 523].forEach((f, i) => tone(f, i * .12, .25)), right: () => { tone(660, 0, .12); tone(880, .1, .22); },
  wrong: () => { tone(200, 0, .2, 'sawtooth', .07); tone(140, .18, .4, 'sawtooth', .07); }, fight: () => [0, .12, .24].forEach(t => tone(95, t, .1, 'square', .09)),
  cave: () => [0, .1, .22, .3, .45, .6].forEach((t, i) => tone(70 - i * 5, t, .35, 'sawtooth', .13)), free: () => { tone(440, 0, .1); tone(587, .09, .2); }, escape: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .1, .35)),
  collapse: () => [0, .4, .8].forEach(t => { tone(400, t, .2, 'square', .07); tone(300, t + .2, .2, 'square', .07); }), over: () => [784, 659, 523].forEach((f, i) => tone(f, i * .2, .5)),
};

// ---------- phones ----------
const newCode = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPRSTUVWXYZ'[Math.floor(Math.random() * 23)]).join('');
let tries = 0;
function openRoom() {
  peer = new Peer(peerId(code), peerOptions());
  peer.on('open', () => { online = true; tries = 0; mem(SS, 'room', code); lobKey = ''; });
  peer.on('connection', c => {
    c.on('data', a => {
      const pid = String(a?.pid || '').slice(0, 40); if (!pid) return;
      const old = conns.get(pid); if (old?.c !== c) { if (old) try { old.c.close(); } catch (e) {} conns.set(pid, { c, last: '', at: 0 }); }
      const err = G.message(pid, a);
      if (err) c.send({ error: err });
      push(pid);
    });
    c.on('close', () => { for (const [id, o] of conns) if (o.c === c) conns.delete(id); });
    c.on('error', () => {});
  });
  peer.on('disconnected', () => { online = false; lobKey = ''; setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1500); });
  peer.on('error', e => {
    if (e.type === 'peer-unavailable' || e.type === 'webrtc') return;
    online = false; lobKey = ''; peer.destroy();
    if (e.type === 'unavailable-id' && ++tries > 6) { code = newCode(); tries = 0; }     // after a refresh the old code frees up in a few seconds
    setTimeout(openRoom, 2500);
  });
}
function push(pid) {
  const o = conns.get(pid); if (!o || !o.c.open) return;
  const v = G.view(pid), s = JSON.stringify(v), now = Date.now();
  if (s === o.last && now - o.at < 1000) return;
  o.last = s; o.at = now; o.c.send({ now: now / 1000, s: v });
}

// ---------- lobby ----------
const joinURL = t => { const u = new URL('play.html', location.href); u.search = ''; u.hash = ''; u.searchParams.set('room', code); if (t != null) u.searchParams.set('t', t); if (broker) u.searchParams.set('broker', broker); return u.href; };
function qr(txt) { const q = qrcode(0, 'M'); q.addData(txt); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }).replace('xMinYMin', 'xMidYMid'); }
function lobby() {
  const now = Date.now() / 1000, ps = [...G.players].map(([id, p]) => ({ id, ...p, on: now - p.seen < 6, seen: 0 }));
  const k = JSON.stringify([G.mode, G.length, ps, online, code]); if (k === lobKey) return; lobKey = k;
  mem(SS, 'lobby', { mode: G.mode, length: G.length, players: [...G.players] });
  const o = $('#opts'); o.innerHTML = '';
  const grp = (label, list, cur, fn) => { o.append(el('span', '', label)); list.forEach(([v, t]) => { const b = el('button', '', t); b.setAttribute('aria-pressed', v === cur); b.onclick = () => { audio(); fn(v); lobby(); }; o.append(b); }); };
  grp('Play as', [[2, '2 teams'], [3, '3 teams'], [4, '4 teams'], [0, 'Every player solo']], G.mode, v => G.setMode(v)); o.append(el('div', 'sp'));
  grp('Maze', [[5, 'Short'], [8, 'Medium'], [12, 'Long']], G.length, v => { G.length = v; });
  const c = $('#cards'); c.innerHTML = '';
  const card = (title, color, url, list, wide) => {
    const d = el('div', 'card' + (wide ? ' wide' : '')), h = el('h2', '', title); h.style.background = color;
    const q = el('div', 'qr'); if (online) q.innerHTML = qr(url); else q.append(el('p', '', 'Opening the room...'));
    const n = el('div', 'names');
    list.forEach(p => { const b = el('button', 'chip'); b.append(el('b', '', p.name), el('span', '', p.subjects.length ? p.subjects.join(', ') : 'choosing...')); b.style.background = TEAMS[p.team][1]; b.style.opacity = p.on ? 1 : .5; b.title = 'Click to remove ' + p.name; b.onclick = () => { G.kick(p.id); lobby(); }; n.append(b); });
    if (!list.length) n.append(el('span', '', 'Scan to join')); d.append(h, q, n); c.append(d);
  };
  if (G.mode) for (let i = 0; i < G.mode; i++) card(TEAMS[i][0], TEAMS[i][1], joinURL(i), ps.filter(p => p.team === i)); else card('Scan to join', '#2b5e5a', joinURL(), ps, true);
  $('#start').disabled = !ps.length;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  $('#addr').textContent = local ? "Phones can't open \"localhost\". Load this page by the computer's network address or from GitHub Pages." : 'No camera? Open ' + new URL('play.html', location.href).href.replace(/^https?:\/\//, '') + ' and enter ' + code;
  $('#code').textContent = online ? 'Room ' + code : 'Connecting...';
}

// ---------- race ----------
const flash = new Map();
function hud() {
  const list = [...G.teams], box = $('#hud'), [cols, rows] = grid(list.length);
  if (box.children.length !== list.length || box.dataset.id !== String(G.maze.id)) {
    box.dataset.id = G.maze.id; box.innerHTML = ''; box.style.gridTemplate = `repeat(${rows},1fr)/repeat(${cols},1fr)`; box.className = list.length > 4 ? 'small' : '';
    list.forEach(([t]) => { const d = el('div', 'v'); d.style.setProperty('--c', TEAMS[t][1]); d.innerHTML = '<div class="top"><b></b><span class="m"></span><span class="n"></span></div><div class="hp"><i></i></div><div class="msg disp"></div><div class="q"><small></small><p class="disp"></p><div class="tm"><i></i></div></div>'; box.append(d); });
  }
  const now = Date.now() / 1000;
  list.forEach(([t, T], i) => {
    const d = box.children[i], q = s => d.querySelector(s), N = G.maze.junctions.length;
    q('.top b').textContent = G.teamName(t); q('.m').textContent = money(T.money); q('.n').textContent = Math.min(T.at + (T.state === 'question' ? 1 : 0), N) + '/' + N;
    const fight = T.state === 'fight'; q('.hp').hidden = !fight; if (fight) q('.hp i').style.width = Math.max(0, 100 * T.d.hp / T.d.max) + '%';
    const f = flash.get(t); let m = f && now < f.until ? f.text : '', cls = f?.cls || '';
    if (fight) { m = now - T.since < 1.6 ? 'Robbed of $' + T.d.stolen + '!' : G.members(t).length > 1 ? (G.players.get(T.leader)?.name || 'Somebody') + ', fight!' : 'Fight!'; cls = 'bad'; }
    if (T.state === 'out') { m = 'Escaped!'; cls = 'good'; } if (T.state === 'trapped') { m = 'Trapped!'; cls = 'bad'; }
    if (now < T.move.t0 && !T.d.won && G.phase === 'race') { m = Math.ceil(T.move.t0 - now) + ''; cls = ''; }
    q('.msg').textContent = m; q('.msg').className = 'msg disp ' + cls;
    const asking = T.state === 'question' || T.state === 'reveal'; q('.q').hidden = !asking;
    if (asking) {
      q('.q small').textContent = T.state === 'question' ? (G.players.get(T.leader)?.name || '') + "'s turn  |  " + T.d.q.cat : T.d.cave ? 'Too slow. It was' : 'The answer';
      q('.q p').textContent = T.state === 'question' ? T.d.q.q : T.d.q.opts[T.d.q.right];
      q('.tm i').style.width = T.state === 'question' ? Math.max(0, 100 * (T.until - now) / (T.until - T.since)) + '%' : 0;
    }
  });
  const c = $('#coll'); c.hidden = !(G.collapse && G.phase === 'race'); if (!c.hidden) c.textContent = 'Cave-in ' + Math.max(0, Math.ceil(G.collapse - now));
  const s = $('#stand'), key = G.ranking().map(t => t + ':' + G.teams.get(t).money).join(); if (s.dataset.k !== key) { s.dataset.k = key; s.innerHTML = ''; G.ranking().forEach(t => { const r = el('div'), i = el('i', 'dot'); i.style.background = TEAMS[t][1]; const n = el('span'); n.append(i, G.teamName(t)); r.append(n, el('b', '', money(G.teams.get(t).money))); s.append(r); }); }
  $('#over').hidden = G.phase !== 'over';
  if (G.phase === 'over' && overDone !== G.maze.id) {
    overDone = G.maze.id; const r = G.ranking(), tb = $('#tb');
    $('#wn').textContent = G.teamName(r[0]) + (G.mode ? ' win!' : ' wins!'); tb.innerHTML = '<tr><th></th><th></th><th>Money</th><th>Answers right</th><th>Cave-ins</th><th>Lost to bandits</th></tr>';
    r.forEach((t, i) => { const T = G.teams.get(t), tr = el('tr'), n = el('td'), dot = el('i', 'dot'); dot.style.background = TEAMS[t][1]; n.append(dot, G.teamName(t) + (T.state === 'trapped' ? ' (trapped)' : '')); tr.append(el('td', '', i + 1), n, el('td', '', money(T.money)), el('td', '', T.right + ' of ' + T.asked), el('td', '', T.caves), el('td', '', money(T.robbed))); tb.append(tr); });
  }
}
function map(now) {
  const cv = $('#map'), r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1, w = r.width * dpr | 0, h = r.height * dpr | 0, M = G.maze; if (!w || !h) return;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const x = cv.getContext('2d'), s = Math.min(w / (M.w + 2.4), h / (M.h + .2)), X = p => (w - s * (M.w - 1)) / 2 + p[0] * s, Y = p => (h - s * (M.h - 1)) / 2 + p[1] * s, g = M.sol[M.sol.length - 1];
  x.clearRect(0, 0, w, h); x.lineCap = 'round'; x.lineWidth = s * .56; x.strokeStyle = '#e8cf98'; x.beginPath(); M.edges.forEach(([a, b]) => { x.moveTo(X(a), Y(a)); x.lineTo(X(b), Y(b)); }); x.stroke();
  x.fillStyle = '#ffe66d'; x.beginPath(); x.arc(X(g) + s, Y(g), s * .5, 0, 7); x.fill();
  M.junctions.forEach((j, i) => { const p = M.sol[j.i], e = j.camp[j.camp.length - 1]; x.fillStyle = '#17383a'; x.beginPath(); x.arc(X(p), Y(p), s * .17, 0, 7); x.fill(); x.fillStyle = '#a8281f'; x.beginPath(); x.moveTo(X(e) - s * .25, Y(e) + s * .2); x.lineTo(X(e), Y(e) - s * .25); x.lineTo(X(e) + s * .25, Y(e) + s * .2); x.fill(); });
  let k = 0; const N = G.teams.size;
  for (const [t, T] of G.teams) { const m = T.move, f = progress(m, now), i = Math.min(m.path.length - 2, Math.floor(f)), a = m.path[i], b = m.path[i + 1], p = [a[0] + (b[0] - a[0]) * (f - i), a[1] + (b[1] - a[1]) * (f - i)], th = k++ / N * 6.283, o = N > 1 ? s * .24 : 0; x.beginPath(); x.arc(X(p) + Math.cos(th) * o, Y(p) + Math.sin(th) * o, s * .4, 0, 7); x.fillStyle = TEAMS[t][1]; x.fill(); x.lineWidth = s * .1; x.strokeStyle = '#fff'; x.stroke(); }
}
let last = 0;
function frame(ms) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (ms - last) / 1000); last = ms;
  if (G.phase === 'lobby') return;
  const now = Date.now() / 1000, r = $('#stage').getBoundingClientRect();
  if (G.phase === 'race' || overDone !== G.maze.id || world.W !== r.width || world.H !== r.height) world.frame(G, now, dt, r.width, r.height);
  hud(); map(now);
}
function loop() {
  G.tick(); const lob = G.phase === 'lobby'; $('#setup').hidden = !lob || picked; $('#lobby').hidden = !lob || !picked; $('#race').hidden = lob; if (lob) lobby();
  for (const id of conns.keys()) push(id);
}

async function boot() {
  const res = await fetch('questions.csv', { cache: 'no-cache' }); if (!res.ok) throw new Error('questions.csv is missing');
  const { bank, bad } = parseCSV(await res.text()); if (!Object.keys(bank).length) throw new Error('questions.csv has no usable questions');
  if (bad.length) $('#warn').textContent = 'Skipped incomplete lines in questions.csv: ' + bad.join(', ');
  G = new Game(bank, mem(L, 'used') || [], u => mem(L, 'used', u));
  const sv = mem(SS, 'lobby'); if (sv) { G.mode = sv.mode; G.length = sv.length; G.players = new Map(sv.players); for (const id of G.players.keys()) G.dropClashes(id); }
  G.on(e => {
    (SND[e.kind] || (() => {}))(); $('#tick').textContent = e.text;
    if (e.team != null && e.kind !== 'fight') flash.set(e.team, { text: { right: 'Right!', cave: 'Cave-in!', wrong: 'Wrong turn!', free: 'Got away!', escape: 'Escaped!' }[e.kind], cls: e.kind === 'wrong' || e.kind === 'cave' ? 'bad' : 'good', until: Date.now() / 1000 + 2 });
  });
  picked = G.players.size > 0;        // after a refresh, go straight back to the lobby
  [[2, '2 teams'], [3, '3 teams'], [4, '4 teams'], [0, 'Every player solo']].forEach(([m, label]) => {
    const n = m || 8, [cols, rows] = grid(n), b = el('button'), box = el('div', 'mini'); box.style.gridTemplate = `repeat(${rows},1fr)/repeat(${cols},1fr)`;
    for (let i = 0; i < n; i++) { const w = el('i'); w.style.background = TEAMS[i][1]; box.append(w); }
    b.append(box, label); b.onclick = () => { audio(); G.setMode(m); picked = true; loop(); }; $('#picks').append(b);
  });
  world = new World($('#gl'));
  code = mem(SS, 'room') || newCode(); openRoom();
  const go = () => { audio(); G.start(); loop(); };
  $('#start').onclick = $('#again').onclick = go; $('#back').onclick = () => { G.toLobby(); loop(); };
  $('#full').onclick = () => { audio(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); };
  $('#quit').onclick = function () { if (this.dataset.sure) { G.toLobby(); loop(); } else { this.dataset.sure = 1; this.textContent = 'Really end it?'; setTimeout(() => { delete this.dataset.sure; this.textContent = 'End race'; }, 3000); } };
  setInterval(loop, 100); loop(); requestAnimationFrame(frame); window.G = G;
}
boot().catch(e => { $('#warn').textContent = location.protocol === 'file:' ? 'This page has to be served from a website, not opened as a file. See README.md.' : "Couldn't start: " + e.message; });
