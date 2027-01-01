// Fronta 44 – vlákno se simulací. Běží odděleně, aby příprava mapy ani velká bitva nezdržely ostatní hry na serveru.
// Každá mapa má vlastní instanci herního jádra (sim.mjs?m=číslo), protože terén je v jádře globální.
// Server je jediný zdroj stavu: pohyb hráčů počítá z jejich povelů stejným kódem jako prohlížeč, zásahy ověřuje
// proti poloze soupeřů v okamžiku, který střelec opravdu viděl, a boty řídí sám.
import { parentPort, workerData } from 'node:worker_threads';
import { randomBytes, randomInt } from 'node:crypto';

const { maxRooms = 4, graceMs = 90_000, againMs = 30_000, lobbyMs = 20 * 60_000, matchS = 0 } = workerData ?? {};
// BURST: kolik sekund povelů smí přijít najednou. Server se na slabém hostingu občas na půl vteřiny zastaví
// a hráči, kteří mezitím běželi dál, nesmějí o svůj pohyb přijít.
const TICK = 1 / 30, REWIND = 450, BURST = 1.2, CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rooms = new Map(), people = new Map(), cores = new Map();
let out = [];
const post = (...m) => { out.push(m); };
const flush = () => { if (out.length) { parentPort.postMessage(out); out = []; } };
const to = (sid, m) => post('to', sid, m), all = (r, m) => post('all', r.code, m);
const core = map => { if (!cores.has(map)) cores.set(map, import(`./sim.mjs?m=${map}`).then(S => { S.selectMap(map); return S; })); return cores.get(map); };
const pick = (v, list, d) => (list.includes(v) ? v : d);
const clean = m => ({ map: pick(m.map, [0, 1, 2, 3, 4, 5, 6, 7, 8], 0), mode: pick(m.mode, [0, 1, 2, 3, 4, 5, 6], 0), size: pick(m.size, [5, 10, 15], 15), diff: pick(m.diff, [0, 1, 2, 3, 4], 2) });

function match(r) {
  const S = r.S, g = r.g = S.makeSim(r.mode, r.diff, 'Bot', 0, r.size);
  // Boti se na začátku rozhodují a hledají cestu postupně, ne všichni v jednom kroku.
  g.plans = 1; for (const p of g.players) { p.bot = true; p.name = S.bots[p.id]; p.gun ??= 0; p.think = p.id * .035; p.next = p.id * .05; }
  g.past = (q, view) => past(r, q, view);
  r.hist = []; r.sent = new Map(); r.last = []; r.kit = []; r.seen = 0; r.full = true; r.over = 0; r.shown = [0, 0]; r.ticks = 0; r.began = Date.now(); r.epoch++;
  for (const h of r.humans.values()) { if (h.sid || h.gone) seat(r, h, h.slot); }
}
// Volné místo po botovi. Hráči se rozdělují rovnoměrně do obou týmů.
// Kdo si vybral stranu, dostane ji, dokud je v ní volno.
function seat(r, h, wanted = -1, side = -1) {
  const g = r.g, free = g.players.filter(p => p.bot && ![...r.humans.values()].some(o => o !== h && o.slot === p.id));
  const team = [0, 1].map(t => [...r.humans.values()].filter(o => o !== h && o.slot >= 0 && o.slot % 2 === t).length);
  const p = free.find(q => q.id === wanted) ?? free.find(q => q.team === side) ?? free.filter(q => q.team === (team[0] <= team[1] ? 0 : 1))[0] ?? free[0];
  if (!p) return false;
  r.S.dropItems(g, p);
  h.slot = p.id; h.ack = 0; h.credit = .3; h.at = performance.now(); h.acked = false; h.pace = r.S.pacer();
  const back = h.score && h.score.epoch === r.epoch;
  Object.assign(p, { bot: !h.sid, name: h.name, remote: !!h.sid, k: back ? h.score.k : 0, d: back ? h.score.d : 0, input: null, silent: 0, seq: 0, job: null, mount: 0, loadout: p.gun });
  if (!r.started || !r.S.isRound(g.mode) || g.t < 1) r.S.spawn(p, g);
  r.full = true;
  return true;
}
function unseat(r, h) {
  const p = r.g?.players[h.slot]; if (!p) return;
  h.score = { epoch: r.epoch, k: p.k, d: p.d };
  r.S.dropItems(r.g, p);
  Object.assign(p, { bot: true, remote: false, input: null, view: 0, job: null, next: 0, target: -1, path: [], think: 0 });
}
function past(r, q, view) {
  const H = r.hist; let b = null;
  for (let i = H.length - 1; i >= 0; i--) {
    const a = H[i];
    if (a.w[q.id] <= view || i === 0) {
      const o = q.id * 8, A = a.p, B = b?.p; if (A[o + 6] !== q.life) return q;
      const k = B && B[o + 6] === q.life ? Math.max(0, Math.min(1, (view - a.w[q.id]) / (b.w[q.id] - a.w[q.id] || 1))) : 0, m = n => (k ? A[o + n] + (B[o + n] - A[o + n]) * k : A[o + n]);
      return { ...q, x: m(0), y: m(1), z: m(2), yaw: k > .5 ? B[o + 3] : A[o + 3], c: m(4), lean: m(5), lie: m(7) };
    }
    b = a;
  }
  return q;
}
const connected = r => [...r.humans.values()].filter(h => h.sid).length;
const info = (r, h) => ({ t: 'room', code: r.code, map: r.map, mode: r.mode, size: r.size, diff: r.diff, started: r.started, epoch: r.epoch, slot: h.slot, leader: r.leader === h.uid, rate: rate(r), every: pace(r) });
// S přibývajícími hráči se posílá řidčeji, aby zdarma běžící server stíhal celou třídu.
// Když server přesto nestíhá, přidá se ještě stupeň úspory (strain 0–2) a po zklidnění se zase ubere.
let strain = 0;
const rate = r => { const n = connected(r); return (n > 20 ? 6 : n > 8 ? 3 : 2) + strain * 2; };
const pace = r => (connected(r) > 10 ? 2 : 1) + strain;
// Zprávy o příchodech a odchodech se sdružují. Když přijde celá třída naráz, nedostane každý desítky zpráv.
function crowd(r, name) { r.news = true; if (name) (r.came ??= []).push(name); if (performance.now() - (r.told ?? -999) > 600) tellCrowd(r); }
function tellCrowd(r) {
  r.news = false; r.told = performance.now(); all(r, { t: 'crowd', n: connected(r), rate: rate(r), every: pace(r) });
  const c = r.came; r.came = null; if (c) all(r, { t: 'say', m: c.length === 1 ? c[0] + ' se připojil ke hře.' : c.length < 5 ? 'Připojili se: ' + c.join(', ') + '.' : `Připojilo se ${c.length} hráčů.` });
}
function lead(r) {
  if ([...r.humans.values()].some(h => h.uid === r.leader && (h.sid || Date.now() - h.gone < 15_000))) return;
  const h = [...r.humans.values()].find(o => o.sid); if (!h) return;
  r.leader = h.uid; to(h.sid, { t: 'leader', yes: true });
}
function enter(r, sid, user, side) {
  let h = r.humans.get(user.id);
  if (h?.sid && h.sid !== sid) { to(h.sid, { t: 'bye', why: 'Hra je otevřená v jiném okně.' }); people.delete(h.sid); post('leave', h.sid, r.code); h.sid = null; unseat(r, h); }
  if (!h && r.humans.size >= r.size * 2) { const old = [...r.humans.values()].find(o => !o.sid); if (old) r.humans.delete(old.uid); }
  if (!h && r.humans.size >= r.size * 2) return to(sid, { t: 'no', why: 'Místnost je plná.' });
  const fresh = !h; if (!h) { h = { uid: user.id, slot: -1 }; r.humans.set(user.id, h); }
  h.sid = sid; h.name = user.nick; h.gone = 0;
  if (!seat(r, h, h.slot, fresh ? pick(side, [0, 1], -1) : -1)) { r.humans.delete(user.id); return to(sid, { t: 'no', why: 'Místnost je plná.' }); }
  people.set(sid, { r, h }); post('join', sid, r.code); lead(r);
  r.empty = 0; to(sid, info(r, h)); crowd(r, fresh && h.name);
}
function exit(sid, hard) {
  const q = people.get(sid); if (!q) return; const { r, h } = q; people.delete(sid);
  unseat(r, h); h.sid = null; h.gone = Date.now(); post('leave', sid, r.code);
  if (hard) { r.humans.delete(h.uid); }
  if (!connected(r)) r.empty = Date.now();
  lead(r); crowd(r);
  if (hard && !r.humans.size) close(r);
}
function close(r, why) { if (!rooms.has(r.code)) return; rooms.delete(r.code); for (const h of r.humans.values()) if (h.sid) { people.delete(h.sid); if (why) to(h.sid, { t: 'bye', why }); post('leave', h.sid, r.code); } }

const acts = {
  async create(sid, m, user) {
    exit(sid, true);
    if (rooms.size >= maxRooms) for (const r of rooms.values()) if (!connected(r)) { close(r); break; }
    if (rooms.size >= maxRooms) return to(sid, { t: 'no', why: 'Na serveru už běží nejvyšší počet bitev. Zkus to za chvíli.' });
    let code; do code = Array.from({ length: 5 }, () => CHARS[randomInt(CHARS.length)]).join(''); while (rooms.has(code));
    const r = { code, ...clean(m), humans: new Map(), started: false, leader: user.id, epoch: 0, born: Date.now(), owed: 0, busy: true };
    rooms.set(code, r); r.S = await core(r.map); r.busy = false; match(r); enter(r, sid, user, m.side);
  },
  join(sid, m, user) {
    const r = rooms.get(String(m.code ?? '').toUpperCase().slice(0, 8)), q = people.get(sid);
    if (!r || r.busy) return to(sid, { t: 'no', gone: true, why: 'Místnost neexistuje nebo už byla uzavřena.' });
    if (q && q.r !== r) exit(sid, true);
    enter(r, sid, user, m.side);
  },
  // Prohlížeč dočetl mapu: pošle se úplný stav a hráč začne na startu.
  sync(sid, m, user, r) { const h = r.humans.get(user.id), p = r.g?.players[h?.slot]; if (!p) return; r.full = true; h.at = performance.now(); to(sid, { t: 'st', ...whole(r), time: +r.g.time.toFixed(2), at: Math.round(r.g.t * 1000), p: r.g.players.map(row), drops: r.g.drops.map(o => [o.n, o.w, o.ammo, o.supply, +o.x.toFixed(2), +o.y.toFixed(2), +o.z.toFixed(2), +o.t.toFixed(1)]) }); if (!h.ready) { h.ready = true; if (!r.S.isRound(r.mode) || !r.started) r.S.spawn(p, r.g); } },
  leave(sid) { exit(sid, true); },
  start(sid, m, user, r) { if (r.leader === user.id && !r.started) { r.started = true; r.began = Date.now(); r.full = true; r.sent.clear(); } },
  level(sid, m, user, r) { if (r.leader === user.id) { r.diff = pick(m.n, [0, 1, 2, 3, 4], r.diff); r.S.setDifficulty(r.g, r.diff); } },
  async again(sid, m, user, r) { if (r.leader === user.id && r.g.winner !== -1 && !r.busy) await again(r, m.map === undefined ? r : m); },
};
async function again(r, m) {
  const next = clean({ size: r.size, diff: r.diff, mode: r.mode, ...m }), moved = next.map !== r.map || next.mode !== r.mode || next.size !== r.size;
  r.busy = true; Object.assign(r, next); r.S = await core(r.map); r.busy = false; r.started = true;
  if (moved) for (const h of r.humans.values()) if (h.slot >= r.size * 2) h.slot = -1;
  for (const [id, h] of r.humans) if (!h.sid && Date.now() - h.gone > graceMs) r.humans.delete(id);
  match(r);
  for (const h of [...r.humans.values()]) { if (!h.sid) continue; h.ready = false; if (r.g.players[h.slot]?.name === h.name) to(h.sid, { ...info(r, h), again: true }); else { to(h.sid, { t: 'bye', why: 'V nové bitvě už není volné místo.' }); exit(h.sid, true); } }
}

function commands(sid, s) {
  const q = people.get(sid); if (!q || q.r.busy || !q.r.g) return; const { r, h } = q, c = r.S.unpackCommands(s); if (!c) return;
  const now = performance.now(), p = r.g.players[h.slot]; h.credit = Math.min(BURST, h.credit + (now - h.at) / 1000); h.at = now;
  const top = Math.round(r.g.t * 1000); p.view = Math.max(top - REWIND, Math.min(top, c.view)); p.silent = 0;
  for (const u of c.list) {
    if (h.acked && ((u.n - h.ack) << 16) >> 16 <= 0) continue;
    h.ack = u.n; h.acked = true;
    // Rychlejší tok povelů než skutečný čas se zahodí, prohlížeč dostane opravu polohy.
    if (h.credit < r.S.STEP) continue; h.credit -= r.S.STEP;
    if (r.started && c.life === (p.life & 255)) r.S.command(r.g, p, u);
  }
}

// Pomalu se měnící stav: skóre, čas, vlajky, jména. Posílá se jen to, co se změnilo.
const row = p => [p.id, p.name, +p.bot, p.k, p.d];
function whole(r) {
  const g = r.g; return {
    score: g.score.map(v => Math.floor(v * 10) / 10), round: g.round, end: g.end > 0 ? 1 : 0, roundwin: g.roundwin, winner: g.winner, reason: g.reason, station: g.station, operator: g.operator,
    progress: g.progress.map(v => Math.round(v * 40) / 40), diff: g.diff, playing: r.started,
    flags: g.flags.map(f => [f.team, Math.round(f.value * 20) / 20]),
    colors: g.colors?.map(f => (f.carrier === -1 ? { ...f, x: +f.x.toFixed(2), z: +f.z.toFixed(2), back: Math.ceil(f.back || 0) } : { carrier: f.carrier })),
    smokes: g.smokes.map(s => [+s.x.toFixed(1), +s.y.toFixed(1), +s.z.toFixed(1), +s.t.toFixed(2)]),
    charge: g.charge && (g.charge.carrier === -1 ? { ...g.charge } : { carrier: g.charge.carrier }),
  };
}
function slow(r) {
  r.late = false;
  const g = r.g, st = whole(r), m = {};
  for (const k in st) { const s = JSON.stringify(st[k]); if (s !== undefined && r.sent.get(k) !== s) { r.sent.set(k, s); m[k] = st[k]; } }
  const due = r.clock ? r.clock[0] - (g.t - r.clock[1]) : -99;
  if (!r.sent.has('time') || Math.abs(due - g.time) > .3) { r.sent.set('time', 1); r.clock = [g.time, g.t]; m.time = +g.time.toFixed(2); m.at = Math.round(g.t * 1000); }
  const rows = []; for (const p of g.players) { const q = row(p), s = JSON.stringify(q); if (r.sent.get(p.id) !== s) { r.sent.set(p.id, s); rows.push(q); } }
  if (rows.length) m.p = rows;
  for (const k in m) { all(r, { t: 'st', ...m }); break; }
}
function frame(r) {
  const S = r.S, g = r.g, full = r.full, players = [], kits = [], acks = [];
  const o = S.writer();
  for (const p of g.players) {
    o.i = 0; S.packPlayer(o, p); const old = r.last[p.id];
    let same = !full && old; if (same) for (let i = 0; i < S.SIZE; i++) if (old[i] !== o.b[i]) { same = false; break; }
    if (!same) { const bytes = o.b.slice(0, S.SIZE); r.last[p.id] = bytes; players.push({ id: p.id, bytes }); }
    if (p.remote) { const s = `${p.ammo},${p.supply},${p.gren},${p.smoke},${p.gun},${p.side},${p.mount}`; if (full || r.kit[p.id] !== s) { r.kit[p.id] = s; kits.push({ id: p.id, p }); } }
  }
  for (const h of r.humans.values()) if (h.sid && h.acked) acks.push({ id: h.slot, n: h.ack }); acks.sort((a, b) => a.id - b.id);
  // Zásahy se soudí podle přesně těch snímků, které hráči dostali, včetně vlastních hodin každého vojáka (pacer).
  const t = Math.round(g.t * 1000), h = r.hist.length > 17 ? r.hist.shift() : { w: new Float64Array(g.players.length), p: new Float32Array(g.players.length * 8) };
  h.w.fill(t); for (const o of r.humans.values()) if (o.sid && o.acked && o.slot >= 0) h.w[o.slot] = o.pace(t, o.ack, Math.min(.3, .05 * pace(r)));
  for (let i = 0, o = 0; i < g.players.length; i++) { const p = g.players[i], H = h.p; H[o++] = p.x; H[o++] = p.y; H[o++] = p.z; H[o++] = p.yaw; H[o++] = p.c; H[o++] = p.lean || 0; H[o++] = p.life; H[o++] = p.lie || 0; }
  r.hist.push(h);
  const events = g.events.filter(e => e[0] > r.seen); if (events.length) r.seen = events.at(-1)[0];
  r.full = r.due = false;
  post('frame', r.code, S.packFrame({ t, players, acks, kits, bombs: g.bombs, events }));
}
function step(r) {
  const g = r.g; r.ticks++;
  if (matchS && g.t > matchS) g.time = Math.min(g.time, .05); // jen pro testy
  if (r.started) r.S.tick(g, TICK);
  const every = pace(r); if (r.ticks % every === 0 && (r.started || r.ticks % 6 === 0)) r.due = true;
  if (r.ticks % 60 === 0) r.full = true;
  if (r.ticks % 6 === 0) r.late = true;
  if (g.winner !== -1 && !r.over) {
    r.over = Date.now(); frame(r); slow(r);
    const won = p => (r.mode === 6 ? g.winner === p.id : g.winner === p.team), list = g.players.filter(p => !p.bot).map(p => ({ n: p.name, t: p.team, k: p.k, d: p.d, w: won(p) }));
    post('result', r.code, { id: randomBytes(8).toString('hex'), map: r.map, mode: r.mode, size: r.size, diff: r.diff, score: g.score.map(Math.floor), p: list, dur: Math.round(g.t) });
  }
  if (r.over && Date.now() - r.over > againMs && connected(r)) { r.over = Date.now(); again(r, r).catch(fail); }
}
// Čerstvě spuštěný kód je několikanásobně pomalejší. V čekárně se proto po troškách odehraje cvičná bitva botů,
// aby se skutečná na slabém procesoru nezasekla hned v první vteřině.
const warmed = new Set();
function warm(r) {
  if (warmed.has(r.S) || (r.beat = (r.beat ?? 0) + 1) % 4) return;
  if (!r.drill) { r.drill = r.S.makeSim(0, r.diff, 'Bot', 0, 15); for (const p of r.drill.players) { p.bot = true; p.think = p.id * .035; } r.drill.plans = 1; }
  r.S.tick(r.drill, TICK); if (r.beat > 1000) { warmed.add(r.S); r.drill = null; }
}
function fail(e) { console.error('fronta44', e); }
let before = performance.now(), quiet = Date.now(), due = before, late = 0, since = before, calm = 0, patience = 15;
// Podíl času, o který se krok opozdil. Na omezeném procesoru rychle roste.
function load(now) {
  if (now - since < 2000) return;
  const share = late / (now - since), old = strain; late = 0; since = now;
  if (![...rooms.values()].some(r => r.started && connected(r))) return; // mezi bitvami si stupeň úspory pamatuje
  if (share > .1 && strain < 2) { strain++; if (calm < 0) patience = Math.min(240, patience * 2); calm = 0; }
  else if (share < .04 && strain) { if (++calm * 2 >= patience) { strain--; calm = -15; } }
  else calm = calm < 0 ? calm + 1 : 0;
  if (strain !== old) for (const r of rooms.values()) if (r.g) crowd(r);
}
function loop() {
  const now = performance.now(), dt = Math.min(1, (now - before) / 1000); before = now; let live = false;
  late += Math.max(0, now - due - 3); load(now);
  for (const r of [...rooms.values()]) {
    if (r.busy || !r.g) continue;
    try {
      if (r.empty && Date.now() - r.empty > graceMs || !r.started && Date.now() - r.born > lobbyMs) { close(r, 'Místnost byla uzavřena.'); continue; }
      if (r.news && now - r.told > 600) tellCrowd(r);
      if (!connected(r)) continue;
      if (r.started) r.drill = null; else warm(r);
      live = true; r.owed += dt;
      // Povely poslané během zaseknutí teprve čekají ve frontě, hráč proto neplatí za odmlčeného.
      if (dt > .12) for (const h of r.humans.values()) { const p = h.sid && r.g.players[h.slot]; if (p) p.silent = Math.min(p.silent || 0, 0) - dt; }
      // Po zaseknutí se zmeškané kroky dopočítají hned a hráčům se pošle jen výsledný stav.
      while (r.owed >= TICK - .006) { r.owed -= TICK; step(r); }
      if (r.due) frame(r); if (r.late) slow(r);
    } catch (e) { fail(e); close(r, 'Bitvu přerušila chyba na serveru.'); }
  }
  flush();
  if (rooms.size) quiet = Date.now(); else if (Date.now() - quiet > 20 * 60_000) { quiet = Date.now(); parentPort.postMessage([['idle']]); }
  due = live ? Math.max(due + TICK * 1000, performance.now() + 2) : performance.now() + 100; setTimeout(loop, due - performance.now());
}
loop();
parentPort.on('message', list => {
  for (const [kind, sid, a, user] of list) {
    try {
      if (kind === 'p') commands(sid, a);
      else if (kind === 'gone') exit(sid, false);
      else if (kind === 'm' && Object.hasOwn(acts, a.t)) { const q = people.get(sid); if (!q && a.t !== 'create' && a.t !== 'join') continue; Promise.resolve(acts[a.t](sid, a, user, q?.r)).then(flush, e => { fail(e); to(sid, { t: 'no', why: 'Bitvu se nepodařilo připravit.' }); flush(); }); }
      else if (kind === 'stats') parentPort.postMessage([['stats', { rooms: [...rooms.values()].map(r => ({ code: r.code, map: r.map, n: connected(r), started: r.started, t: r.g?.t })), strain, cpu: process.threadCpuUsage?.(), rss: process.memoryUsage().rss }]]);
    } catch (e) { fail(e); }
  }
  flush();
});
