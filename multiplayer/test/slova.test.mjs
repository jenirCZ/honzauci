import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io as connect } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload, verifyPayload } from '../bum.mjs';
import { nactiSlovnik } from '../slova.mjs';
import { Zapas, nastaveni, sance, vykryti, jdeSlozit, bezHacku, botSlovo, T } from '../slova/pravidla.js';

for (const k in T) T[k] = 60;   // testy nečekají na animace
const SECRET = 'test-secret-test-secret-test-secret!', wait = ms => new Promise(r => setTimeout(r, ms)), sl = nactiSlovnik();
async function boot(t) {
  const srv = createMultiplayer({ origins: ['http://localhost:1'], bumSecret: SECRET }); srv.http.listen(0); await once(srv.http, 'listening');
  const url = `http://localhost:${srv.http.address().port}/slova`, socks = []; t.after(() => { socks.forEach(s => s.close()); srv.close(); });
  const join = async (u, n, kind = 'sltok') => { const s = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders: { Origin: 'http://localhost:1' }, auth: { token: signPayload(SECRET, kind, { u, n, e: Math.floor(Date.now() / 1000) + 60 }) } }); socks.push(s); s.log = []; s.on('m', m => s.log.push(m)); await new Promise((ok, no) => { s.once('connect', ok); s.once('connect_error', no); });
    s.until = async f => { for (let i = 0; i < 600; i++) { const m = s.log.findLast(f); if (m) return m; await wait(10); } throw Error('nedorazilo: ' + JSON.stringify(s.log.slice(-4))); }; s.say = (t, o = {}) => s.emit('m', { t, ...o }); return s; };
  return { srv, join };
}
test('slova: slovník, nabídka písmen, okno obrany', () => {
  assert.equal(sl.najdi('kocka', true), 'kočka'); assert.equal(sl.najdi('kocka', false), null); assert.equal(sl.najdi('kočka', false), 'kočka'); for (const x of ['', 'a', 'qqq', 'k1', 'hovno']) assert.equal(sl.najdi(x, true), null); for (const x of ['jana', 'janě', 'janov', 'janově', 'petr', 'praha', 'brno']) assert.equal(sl.najdi(x, false), x); assert.equal(sl.najdi('novák', false), null); assert.ok(!sl.slozitelna('janovpetrbrno', true).includes('janov'));
  for (const n of [8, 10, 12]) for (const v of [true, false]) for (let i = 0; i < 40; i++) { const r = sl.nabidka(n, v); assert.equal(r.length, n); const W = sl.slozitelna(r, v); assert.ok(W.some(w => w.length >= 5)); for (const w of W.slice(0, 5)) assert.ok(jdeSlozit(v ? bezHacku(w) : w, r) && sl.najdi(w, v)); }
  for (const i of [0, 1]) assert.ok(sance(9, 3)[i] < sance(3, 9)[i]); assert.deepEqual([vykryti(6, 6, 0), vykryti(6, 6, .3), vykryti(6, 6, .99)], [2, 1, 0]); for (let u = 2; u < 14; u++) for (let o = 0; o < 14; o++) { const [d, c] = sance(u, o); assert.ok(d > 0 && c > 0 && d + c < .75); }
  assert.deepEqual(nastaveni({ rezim: 'constructor', pismen: 99, cas: 0 }), { rezim: 'rytiri', pismen: 10, cas: 45, delka: 1, volna: true }); assert.equal(nastaveni({ cas: 0 }, true).cas, 0);
});
test('slova: proti počítači doběhne každý režim i obtížnost', () => {
  for (const rezim of ['rytiri', 'hokej']) for (const uroven of [0, 3]) { let t = 0, q = null; const z = new Zapas({ slovnik: sl, cfg: nastaveni({ rezim, cas: 0 }, true), bot: 1, cas: () => t, posli: (i, m) => { if (i !== 1 && m.t === 'kolo') q = () => z.slovo(0, botSlovo(sl, m.rack, true, 1), true, m.n); } }); z.uroven = uroven; z.start(); while (z.f !== 'konec' && t < 1e6) { t += 50; if (q) { const f = q; q = null; f(); } z.tik(); } assert.equal(z.f, 'konec'); assert.ok(z.n <= z.maxKol); }
});
test('slova: online zápas – stejná písmena, ověření slova, utajení, blok, podpis, odveta', async t => {
  const { srv, join } = await boot(t), a = await join('w_a', 'Anna'), b = await join('w_b', 'Bob');
  a.say('create', { cfg: { rezim: 'rytiri', delka: 0, cas: 30 } }); const { pin } = await a.until(m => m.t === 'room'); b.say('join', { pin }); const c = await join('w_c', 'Cyril'); await b.until(m => m.t === 'start'); c.say('join', { pin }); await c.until(m => m.t === 'missing');
  const z = srv.slova.rooms.get(pin).z; let los = 0; z.rnd = () => z.f === 'boj' ? los : Math.random();
  for (let n = 1; z.f !== 'konec'; n++) {
    const k = await a.until(m => m.t === 'kolo' && m.n === n), k2 = await b.until(m => m.t === 'kolo' && m.n === n); assert.equal(k.rack, k2.rack); const W = sl.slozitelna(k.rack, true).sort((x, y) => y.length - x.length);
    if (n === 1) { a.say('slovo', { s: 'xxxxxx', n }); await a.until(m => m.t === 'neni'); a.say('slovo', { s: bezHacku(W[0]), n: 99 }); await wait(60); assert.deepEqual(z.zam, [false, false]); }
    los = [0, .15][n - 1] ?? .99; a.log.length = b.log.length = 0; a.say('slovo', { s: bezHacku(W[0]), n }); await b.until(m => m.t === 'zamkl'); assert.ok(!JSON.stringify(b.log).includes(W[0])); b.say('slovo', { s: '', n });
    const o = await b.until(m => m.t === 'odhal'); assert.equal(o.slova[0].len, W[0].length); assert.equal(o.slova[1], null); const u = await b.until(m => m.t === 'utok'); assert.equal(u.kdo, 0); assert.ok(!('q' in u)); b.say('blok', { off: 0 });
    const h = await a.until(m => m.t === 'zasah'); if (n === 1) { assert.equal(h.q, 2); assert.equal(h.dmg, 0); } else if (n === 2) { assert.equal(h.q, 1); assert.equal(h.dmg, Math.ceil(u.sila / 2)); } else { assert.equal(h.q, 0); assert.equal(h.dmg, u.sila); } await wait(150);
  }
  const e = await a.until(m => m.t === 'konec'); assert.equal(e.w, 0); const p = verifyPayload(SECRET, 'slres', (await b.until(m => m.t === 'save')).save); assert.equal(p.w, 0); assert.deepEqual(p.p, ['Anna', 'Bob']);
  a.log.length = 0; a.say('again'); b.say('again'); assert.equal((await a.until(m => m.t === 'kolo')).n, 1); assert.deepEqual(z.body, [50, 50]);
});
test('slova: rychlá hra, výpadek a návrat, odchod, cizí token', async t => {
  const { srv, join } = await boot(t), a = await join('w_a', 'Anna'); let b = await join('w_b', 'Bob'); a.say('quick', { cfg: { rezim: 'fotbal' } }); await a.until(m => m.t === 'room'); b.say('quick', { cfg: { rezim: 'hokej' } }); const r = await b.until(m => m.t === 'room'); assert.equal(r.cfg.rezim, 'fotbal');
  const k = await a.until(m => m.t === 'kolo'); a.say('slovo', { s: bezHacku(sl.slozitelna(k.rack, true)[0]), n: 1 }); await b.until(m => m.t === 'zamkl'); b.close(); await a.until(m => m.t === 'lide' && !m.p[1].on); b = await join('w_b', 'Bob'); b.say('join', { pin: r.pin }); const v = await b.until(m => m.t === 'room'); assert.equal(v.ja, 1); assert.equal(v.rack, k.rack); assert.equal(v.moje, null); assert.ok(v.zbyva > 0); assert.ok(!('slova' in v));
  b.say('leave'); const e = await a.until(m => m.t === 'konec'); assert.equal(e.w, 0); assert.equal(e.proc, 'odesel'); a.say('leave'); await a.until(m => m.t === 'bye'); assert.equal(srv.slova.rooms.size, 0); await assert.rejects(join('x', 'X', 'ltok'));
});
