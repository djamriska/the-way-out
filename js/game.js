// All the rules live here. It runs in the TV's browser; phones only send taps.

export const SETTINGS = {
  startMoney: 500,
  rightPays: 100,
  questionSeconds: 20,             // run out of time and the tunnel ahead caves in
  banditSteals: [150, 250, 350],   // 1st wrong answer in a row, 2nd, 3rd and up
  banditHealth: [12, 16, 20],      // correct taps needed in total
  hitsPerTurn: 4, turnSeconds: 5,  // in a fight, control passes on after this many hits or seconds
  quickWinSeconds: 12,             // win this fast to get half the money back
  fightMaxSeconds: 30,
  escapeBonus: [300, 200, 100, 50],
  collapseSeconds: 90,             // time left once the first team escapes
  subjectsPerPlayer: 1,            // in team games
  subjectsSolo: 2,                 // when every player is solo
  secondsPerCell: 0.5,             // running speed
};
export const TEAMS = [
  ['Foxes', '#e4572e'], ['Bats', '#8257dd'], ['Newts', '#0b8f6a'], ['Owls', '#1f6fd1'],
  ['Moles', '#c2277f'], ['Badgers', '#4b5058'], ['Toads', '#5f7d14'], ['Rats', '#a3431a'],
];
const rnd = n => Math.floor(Math.random() * n);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clock = () => Date.now() / 1000;

export function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const bank = {}, bad = [];
  rows.slice(1).forEach((r, i) => {
    r = r.map(c => c.trim());
    if (!r.some(Boolean)) return;
    if (r.length < 6 || !r.slice(0, 6).every(Boolean)) { bad.push(i + 2); return; }
    (bank[r[0]] ||= []).push({ q: r[1], right: r[2], wrong: r.slice(3, 6) });
  });
  return { bank, bad };
}

export function makeMaze(n) {
  const W = 21, H = 11, lo = n < 12 ? 22 : 30, hi = n < 12 ? 60 : 90, key = (x, y) => y * W + x;
  const xy = k => [k % W, Math.floor(k / W)];
  for (;;) {
    const start = key(0, 5), goal = key(W - 1, 5), adj = new Map([[start, []]]), active = [start];
    while (active.length) {
      const ai = Math.random() < .6 ? active.length - 1 : rnd(active.length), c = active[ai], [x, y] = xy(c);
      const o = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, y + b])
        .filter(([a, b]) => a >= 0 && a < W && b >= 0 && b < H && !adj.has(key(a, b)));
      if (!o.length) { active.splice(ai, 1); continue; }
      const d = key(...o[rnd(o.length)]);
      adj.get(c).push(d); adj.set(d, [c]); active.push(d);
    }
    const prev = new Map([[start, null]]), st = [start];
    while (st.length) { const c = st.pop(); for (const d of adj.get(c)) if (!prev.has(d)) { prev.set(d, c); st.push(d); } }
    const sol = []; for (let c = goal; c !== null; c = prev.get(c)) sol.unshift(c);
    if (sol.length < lo || sol.length > hi) continue;
    const on = new Set(sol), cands = [];
    for (let i = 1; i < sol.length - 1; i++) {
      let best = [];
      for (const b of adj.get(sol[i])) {
        if (on.has(b)) continue;
        const p = [sol[i], b];
        while (p.length < 5) { const nx = adj.get(p[p.length - 1]).filter(d => d !== p[p.length - 2]); if (!nx.length) break; p.push(nx[rnd(nx.length)]); }
        if (p.length > best.length) best = p;
      }
      if (best.length >= 3) cands.push([i, best]);
    }
    if (cands.length < n) continue;
    const junctions = Array.from({ length: n }, (_, k) => cands[Math.round(k * (cands.length - 1) / Math.max(1, n - 1))])
      .map(([i, p]) => ({ i, camp: p.map(xy) }));
    const edges = []; for (const [a, l] of adj) for (const b of l) if (a < b) edges.push([xy(a), xy(b)]);
    return { id: rnd(1e9), w: W, h: H, edges, sol: sol.map(xy), junctions };
  }
}

export class Game {
  constructor(bank, used = [], onUsed = () => {}) {
    Object.assign(this, { bank, onUsed, phase: 'lobby', mode: 2, length: 8, players: new Map(), teams: new Map(),
      maze: null, collapse: null, finish: [], listeners: [] });
    this.used = new Set(used);
    this.cats = Object.keys(bank);
  }
  on(fn) { this.listeners.push(fn); }
  event(kind, text, team = null) { this.listeners.forEach(f => f({ kind, text, team })); }
  get slots() { return Math.min(this.cats.length, this.mode ? SETTINGS.subjectsPerPlayer : SETTINGS.subjectsSolo); }
  teamName(t) {
    if (this.mode === 0) for (const p of this.players.values()) if (p.team === t) return p.name;
    return TEAMS[t][0];
  }
  members(t, active) {
    const now = clock(), out = [];
    for (const [id, p] of this.players) if (p.team === t && (!active || now - p.seen < 6)) out.push(id);
    return out;
  }

  // ----- lobby -----
  join(pid, name, team) {
    name = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 14);
    if (!pid || !name) return 'Type your name first.';
    const known = this.players.get(pid);
    if (this.mode === 0) {
      if (known) team = known.team;
      else {
        if (this.phase !== 'lobby') return 'This race already started. You can join the next one.';
        team = TEAMS.findIndex((_, i) => !this.members(i).length);
        if (team < 0) return 'The game is full (8 players).';
      }
    } else {
      if (this.phase !== 'lobby') {
        if (known) team = known.team;
        else if (!this.teams.has(team)) return "That team isn't in this race. Try the next one.";
      }
      if (!Number.isInteger(team) || team < 0 || team >= this.mode)
        team = [...Array(this.mode).keys()].sort((a, b) => this.members(a).length - this.members(b).length)[0];
    }
    const subjects = known ? known.subjects : [];
    this.players.set(pid, { name, team, seen: clock(), subjects });
    this.dropClashes(pid);
    if (this.phase === 'race') this.fillSubjects(pid);
    return null;
  }
  taken(team, except) {          // subject -> name of the teammate who locked it
    const m = {};
    for (const [id, p] of this.players) if (p.team === team && id !== except) p.subjects.forEach(s => m[s] = p.name);
    return m;
  }
  dropClashes(pid) {
    const p = this.players.get(pid), t = this.taken(p.team, pid);
    p.subjects = p.subjects.filter(s => this.cats.includes(s) && !t[s]).slice(0, this.slots);
  }
  lockSubject(pid, s) {
    const p = this.players.get(pid);
    if (!p || this.phase !== 'lobby' || !this.cats.includes(s)) return;
    if (p.subjects.includes(s)) { p.subjects = p.subjects.filter(x => x !== s); return; }
    const t = this.taken(p.team, pid);
    if (t[s] && Object.keys(t).length < this.cats.length) return;     // a teammate has it, and others are free
    p.subjects = [...p.subjects, s].slice(-this.slots);
  }
  fillSubjects(pid) {
    const p = this.players.get(pid);
    while (p.subjects.length < this.slots) {
      const t = this.taken(p.team, pid), left = this.cats.filter(c => !p.subjects.includes(c));
      const free = left.filter(c => !t[c]), from = free.length ? free : left;
      p.subjects.push(from[rnd(from.length)]);
    }
  }
  kick(pid) { if (this.phase === 'lobby') this.players.delete(pid); }
  setMode(m) {
    if (this.phase !== 'lobby' || ![0, 2, 3, 4].includes(m)) return;
    this.mode = m;
    let i = 0;
    for (const [id, p] of [...this.players]) { if (!m && i > 7) this.players.delete(id); p.team = m ? i % m : i; i++; }
    for (const id of this.players.keys()) this.dropClashes(id);
  }
  start() {
    const live = TEAMS.map((_, i) => i).filter(i => this.members(i).length);
    if (this.phase === 'race' || !live.length) return;
    for (const id of this.players.keys()) this.fillSubjects(id);
    this.maze = makeMaze(this.length);
    this.collapse = null; this.finish = []; this.teams = new Map(); this.phase = 'race';
    for (const t of live) {
      this.teams.set(t, { money: SETTINGS.startMoney, at: 0, wrong: 0, last: null, right: 0, asked: 0, robbed: 0, leader: null, n: 0, bag: [], hits: 0, paid: 0, caves: 0 });
      this.walk(t, this.maze.sol.slice(0, this.maze.junctions[0].i + 1), 'ask', clock() + 3);
    }
    this.event('start', 'Find the way out!');
  }
  toLobby() { this.phase = 'lobby'; this.teams = new Map(); this.maze = null; this.collapse = null; }

  // ----- race -----
  set(t, state, secs, d = {}) {
    const T = this.teams.get(t), now = clock();
    T.n++; T.state = state; T.since = now; T.until = now + secs; T.d = d;
  }
  walk(t, path, then, at = clock()) {
    const dur = Math.min(6, Math.max(1.8, SETTINGS.secondsPerCell * (path.length - 1)));
    this.set(t, 'walk', at + dur - clock(), { then });
    this.teams.get(t).move = { path, t0: at, t1: at + dur };
  }
  drawQuestion(cat) {
    let pool = this.bank[cat].filter(q => !this.used.has(q.q));
    if (!pool.length) { this.bank[cat].forEach(q => this.used.delete(q.q)); pool = this.bank[cat]; }
    const q = pool[rnd(pool.length)];
    this.used.add(q.q); this.onUsed([...this.used]);
    const opts = shuffle([q.right, ...q.wrong]);
    return { cat, q: q.q, opts, right: opts.indexOf(q.right) };
  }
  // One player has control at a time. Turns go round the team in the order people joined, skipping sleeping phones.
  nextUp(t) {
    const T = this.teams.get(t), all = this.members(t), act = this.members(t, true), ok = act.length ? act : all, i = all.indexOf(T.last);
    for (let k = 1; k <= all.length; k++) { const id = all[(i + k) % all.length]; if (ok.includes(id)) return id; }
    return null;
  }
  pass(t) {
    const T = this.teams.get(t); T.leader = T.last = this.nextUp(t);
    if (T.state === 'fight') { T.d.left = SETTINGS.hitsPerTurn; T.d.passAt = clock() + SETTINGS.turnSeconds; }
  }
  ask(t) {
    const T = this.teams.get(t);
    // Every locked subject on the team comes up once before any repeats.
    if (!T.bag.length) T.bag = shuffle(this.members(t).flatMap(id => this.players.get(id).subjects.map(s => ({ s, by: id }))));
    const pick = T.bag.pop() || { s: this.cats[rnd(this.cats.length)] };
    this.set(t, 'question', SETTINGS.questionSeconds, { q: this.drawQuestion(pick.s), by: this.players.get(pick.by)?.name || '', picks: new Map() });
    this.pass(t);
  }
  answer(t, choice) {
    const T = this.teams.get(t), q = T.d.q, ok = choice === q.right, name = this.teamName(t);
    T.asked++;
    let pay = 0;      // no second payday for redoing an intersection
    if (ok) { T.right++; T.wrong = 0; if (T.at >= T.paid) { pay = SETTINGS.rightPays; T.paid = T.at + 1; } T.money += pay; this.event('right', name + ': right answer, moving on', t); }
    else { T.wrong++; this.event('wrong', name + ': wrong turn!', t); }
    this.set(t, 'reveal', ok ? 2.6 : 3.6, { q, choice, ok, pay });
  }
  caveIn(t) {        // out of time: blocked ahead, back to the previous intersection
    const T = this.teams.get(t), q = T.d.q;
    T.asked++; T.caves++;
    this.event('cave', this.teamName(t) + ' ran out of time. Cave-in!', t);
    this.set(t, 'reveal', 3.8, { q, choice: -1, ok: false, cave: true });
  }
  backtrack(t) {
    const T = this.teams.get(t), J = this.maze.junctions, sol = this.maze.sol, here = J[T.at].i;
    if (T.at > 0) { T.at--; this.walk(t, sol.slice(J[T.at].i, here + 1).reverse(), 'ask'); }
    else this.walk(t, sol.slice(0, here + 1).reverse(), 'restart');      // first intersection: all the way back to the entrance
    T.d.cave = true;
  }
  restart(t) { this.walk(t, this.maze.sol.slice(0, this.maze.junctions[0].i + 1), 'ask'); }
  afterReveal(t) {
    const T = this.teams.get(t), J = this.maze.junctions, sol = this.maze.sol;
    if (T.d.cave) return this.backtrack(t);
    if (!T.d.ok) return this.walk(t, J[T.at].camp, 'fight');
    const a = J[T.at++].i;
    if (T.at >= J.length) { const g = sol[sol.length - 1]; this.walk(t, [...sol.slice(a), [g[0] + 1, g[1]]], 'escape'); }
    else this.walk(t, sol.slice(a, J[T.at].i + 1), 'ask');
  }
  fight(t) {
    const T = this.teams.get(t), lvl = Math.min(T.wrong, 3) - 1, stolen = Math.min(T.money, SETTINGS.banditSteals[lvl]);
    T.money -= stolen; T.robbed += stolen;
    const hp = SETTINGS.banditHealth[lvl];
    this.set(t, 'fight', SETTINGS.fightMaxSeconds, { lvl: lvl + 1, stolen, hp, max: hp, quick: SETTINGS.quickWinSeconds });
    this.pass(t);
    this.event('fight', `Bandits rob ${this.teamName(t)} of $${stolen}!`, t);
  }
  fightOver(t) {
    const T = this.teams.get(t), d = T.d; let back = 0;
    if (d.hp <= 0 && clock() - T.since <= SETTINGS.quickWinSeconds) { back = Math.floor(d.stolen / 2); T.money += back; T.robbed -= back; }
    this.event('free', this.teamName(t) + ' fought free' + (back ? ' and grabbed back $' + back : ''), t);
    this.walk(t, [...this.maze.junctions[T.at].camp].reverse(), 'ask', clock() + .8);
    Object.assign(T.d, { back, won: true, lvl: d.lvl });
  }
  escape(t) {
    const T = this.teams.get(t), place = this.finish.length, B = SETTINGS.escapeBonus, bonus = B[Math.min(place, B.length - 1)];
    T.money += bonus; this.finish.push(t);
    this.set(t, 'out', 1e9, { place: place + 1, bonus });
    this.event('escape', `${this.teamName(t)} escaped! +$${bonus}`, t);
    if (this.finish.length === this.teams.size) this.end();
    else if (!place) { this.collapse = clock() + SETTINGS.collapseSeconds; this.event('collapse', 'The tunnel is collapsing! Get out!'); }
  }
  end() {
    for (const [t, T] of this.teams) if (T.state !== 'out') {
      const lost = Math.ceil(T.money / 2); T.money -= lost; this.set(t, 'trapped', 1e9, { lost });
    }
    this.phase = 'over'; this.event('over', 'Race over');
  }
  ranking() {
    const place = t => { const i = this.finish.indexOf(t); return i < 0 ? 99 : i; };
    return [...this.teams.keys()].sort((a, b) => this.teams.get(b).money - this.teams.get(a).money || place(a) - place(b));
  }
  tick() {
    if (this.phase !== 'race') return;
    const now = clock();
    if (this.collapse && now >= this.collapse) return this.end();
    for (const [t, T] of this.teams) {
      if (T.state === 'question' || T.state === 'fight') {   // that phone dropped off, or their go in the fight is over
        const m = this.members(t, true);
        if (m.length && !m.includes(T.leader) || T.state === 'fight' && now >= T.d.passAt) this.pass(t);
      }
      if (now < T.until || this.phase !== 'race') continue;
      if (T.state === 'walk') this[T.d.then](t);
      else if (T.state === 'question') this.caveIn(t);
      else if (T.state === 'reveal') this.afterReveal(t);
      else if (T.state === 'fight') this.fightOver(t);
    }
  }
  // ----- messages from phones -----
  message(pid, a) {
    if (!a || typeof a !== 'object') return;
    const p = this.players.get(pid);
    if (p) p.seen = clock();
    if (a.type === 'join') return this.join(pid, a.name, a.team);
    if (!p) return;
    if (a.type === 'subject') return void this.lockSubject(pid, a.v);
    if (a.type === 'start' && this.isHost(pid)) return void this.start();
    const T = this.teams.get(p.team), v = a.v;
    if (this.phase !== 'race' || !T || a.n !== T.n || !Number.isInteger(v)) return;
    if (pid !== T.leader) return;                // not your turn
    if (T.state === 'question' && v >= 0 && v < 4) {
      if (a.type === 'pick') T.d.picks = new Map([[pid, v]]);
      else if (a.type === 'lock') this.answer(p.team, v);
    } else if (T.state === 'fight' && a.type === 'hit' && v > 0) {
      const h = Math.min(v, T.d.left); T.d.hp -= h; T.d.left -= h; T.hits++;
      if (T.d.hp <= 0) this.fightOver(p.team); else if (T.d.left <= 0) this.pass(p.team);
    }
  }
  isHost(pid) { return this.players.keys().next().value === pid; }

  // What one phone is allowed to see. The right answer is only sent after the answer is locked.
  view(pid) {
    const out = { phase: this.phase, mode: this.mode, palette: TEAMS.slice(0, this.mode).map(([name, color]) => ({ name, color })) };
    const p = this.players.get(pid);
    if (!p) return out;
    const t = p.team, T = this.teams.get(t);
    out.you = { name: p.name, team: t, teamName: this.teamName(t), color: TEAMS[t][1], host: this.isHost(pid) };
    out.mates = this.members(t).filter(m => m !== pid).map(m => this.players.get(m).name);
    if (this.phase === 'lobby') { Object.assign(out, { cats: this.cats, mine: p.subjects, taken: this.taken(t, pid), slots: this.slots }); return out; }
    if (!T) return out;
    Object.assign(out, { n: T.n, state: T.state, until: T.until, since: T.since, money: T.money, at: T.at, total: this.maze.junctions.length,
      lead: T.leader === pid, leader: this.players.get(T.leader)?.name || '' });
    const d = T.d, up = this.nextUp(t); out.up = up === pid; out.next = this.players.get(up)?.name || '';
    if (T.state === 'question') out.d = { cat: d.q.cat, by: d.by, q: d.q.q, opts: d.q.opts,
      picks: [...d.picks].filter(([id]) => id !== pid && this.players.has(id)).map(([id, v]) => [this.players.get(id).name, v]) };
    else out.d = T.state === 'fight' ? { lvl: d.lvl, stolen: d.stolen, max: d.max, quick: d.quick, hp: Math.max(0, d.hp) } : d;
    if (this.phase === 'over') { const r = this.ranking(); Object.assign(out, { rank: r.indexOf(t) + 1, of: r.length, winner: this.teamName(r[0]) }); }
    return out;
  }
}
