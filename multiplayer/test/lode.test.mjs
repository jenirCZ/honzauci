import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io as connect } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload, verifyPayload } from '../bum.mjs';
import { randomFleet, validFleet, Board, cells, FLEETS } from '../lode/pravidla.js';

const SECRET = 'test-secret-test-secret-test-secret!', wait = ms => new Promise(r => setTimeout(r, ms));
async function boot(t) {
  const srv = createMultiplayer({ origins: ['http://localhost:1'], bumSecret: SECRET }); srv.http.listen(0); await once(srv.http, 'listening');
  const url = `http://localhost:${srv.http.address().port}/lode`, socks = []; t.after(() => { socks.forEach(s => s.close()); srv.close(); });
  const join = async (u, n, kind = 'ltok') => { const s = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders: { Origin: 'http://localhost:1' }, auth: { token: signPayload(SECRET, kind, { u, n, e: Math.floor(Date.now() / 1000) + 60 }) } }); socks.push(s); s.log = []; s.on('m', m => s.log.push(m)); await new Promise((ok, no) => { s.once('connect', ok); s.once('connect_error', no); });
    s.until = async f => { for (let i = 0; i < 200; i++) { const m = s.log.findLast(f); if (m) return m; await wait(10); } throw Error('nedorazilo: ' + JSON.stringify(s.log.slice(-3))); }; s.say = (t, o = {}) => s.emit('m', { t, ...o }); return s; };
  return { srv, join };
}
test('lodě: pravidla – dotyk, přesah, potopení', () => {
  for (const f in FLEETS) for (let i = 0; i < 200; i++) assert.ok(validFleet(f, randomFleet(f)));
  assert.ok(!validFleet('klasik', [[0, 0, 0], [0, 1, 0], [0, 4, 0], [0, 6, 0], [0, 8, 0]])); assert.ok(!validFleet('klasik', [[6, 0, 0], [0, 2, 0], [0, 4, 0], [0, 6, 0], [0, 8, 0]]));
  for (const x of [null, [], [[0, 0, 0]], [['0', 0, 0], [0, 2, 0], [0, 4, 0], [0, 6, 0], [0, 8, 0]]]) assert.ok(!validFleet('klasik', x));
  const b = new Board('klasik', [[0, 0, 0], [0, 2, 0], [0, 4, 0], [0, 6, 0], [0, 8, 0]]); assert.deepEqual(b.shoot(0, 80), [0, 80, 1]); assert.equal(b.shoot(0, 80), null); assert.deepEqual(b.shoot(0, 81), [0, 81, 2, 4, 0, 8, 0]); assert.equal(b.a[92], 4); assert.equal(b.shoot(0, 92), null); assert.equal(b.shoot(0, '5'), null);
});
test('lodě: celá bitva, utajené rozmístění, podpis výsledku, odveta', async t => {
  const { srv, join } = await boot(t), a = await join('l_a', 'Anna'), b = await join('l_b', 'Bob'), S = [randomFleet('klasik'), randomFleet('klasik')];
  a.say('create', { fleet: 'klasik', again: true }); const { pin } = await a.until(m => m.t === 'room'); b.say('join', { pin }); await b.until(m => m.state === 'place');
  a.say('ready', { ships: [[0, 0, 0]] }); await a.until(m => m.t === 'error'); a.say('ready', { ships: S[0] }); const v = await b.until(m => m.t === 'room' && m.p[0].ready); assert.equal(v.ships[0], null); b.say('ready', { ships: S[1] });
  let st = await a.until(m => m.state === 'play'); await b.until(m => m.state === 'play'); const P = [a, b], f = st.turn, o = 1 - f; assert.equal(st.ships[1], null); assert.ok(st.seal && !st.seal.includes(JSON.stringify(S[1])));
  P[o].say('shot', { c: 0, n: 0 }); await wait(40); assert.equal(srv.lode.rooms.get(pin).log.length, 0);
  const T = S[o].flatMap((s, i) => cells(s, FLEETS.klasik[i])), w = [...Array(100).keys()].find(c => new Board('klasik', S[o]).at[c] < 0); let n = 0;
  P[f].say('shot', { c: w, n: n++ }); assert.equal((await a.until(m => m.t === 'shot')).turn, o); const w2 = [...Array(100).keys()].find(c => new Board('klasik', S[f]).at[c] < 0); P[o].say('shot', { c: w2, n: n++ }); await a.until(m => m.n === 2);
  for (const c of T) { P[f].say('shot', { c, n: n++ }); const m = await P[o].until(m => m.t === 'shot' && m.n === n); assert.ok(m.e[2] > 0); await wait(55); }
  const e = await a.until(m => m.state === 'end'); assert.deepEqual(e.res, { w: f, why: 'fleet' }); assert.deepEqual(e.ships, S); const p = verifyPayload(SECRET, 'lres', e.save); assert.equal(p.w, f); assert.deepEqual(p.s[f], [18, 17]);
  a.log.length = 0; a.say('again'); b.say('again'); st = await a.until(m => m.state === 'place'); assert.equal(st.log.length, 0); assert.equal(srv.lode.rooms.get(pin).first, o);
});
test('lodě: výpadek a návrat, divák, rychlá hra, čas na tah, cizí token', async t => {
  const { srv, join } = await boot(t), a = await join('l_a', 'Anna'); let b = await join('l_b', 'Bob');
  a.say('quick', { fleet: 'sesit' }); await a.until(m => m.state === 'wait'); a.say('ready', { ships: randomFleet('sesit') }); b.say('quick', { fleet: 'sesit' }); const s = await b.until(m => m.state === 'place'); b.say('ready', { ships: randomFleet('sesit') }); await a.until(m => m.state === 'play');
  const w = await join('l_c', 'Cyril'); w.say('join', { pin: s.pin }); const v = await w.until(m => m.t === 'room'); assert.equal(v.you, -1); assert.deepEqual(v.ships, [null, null]); assert.equal(v.gid, ''); assert.ok(!v.seal); w.say('resign'); w.say('shot', { c: 1, n: 0 });
  b.close(); await a.until(m => m.t === 'room' && m.p[1]?.on === false); b = await join('l_b', 'Bob'); b.say('join', { pin: s.pin }); const z = await b.until(m => m.t === 'room'); assert.equal(z.you, 1); assert.ok(z.ships[1]); assert.equal(z.ships[0], null);
  const r = srv.lode.rooms.get(s.pin); assert.equal(r.state, 'play'); r.until = 1; assert.equal((await a.until(m => m.t === 'shot')).auto, 1);
  b.say('resign'); assert.deepEqual((await a.until(m => m.state === 'end')).res, { w: 0, why: 'resign' }); await assert.rejects(join('l_x', 'X', 'stok'), /auth/);
});
