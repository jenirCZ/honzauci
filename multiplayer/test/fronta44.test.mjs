import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io as connect } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload, verifyPayload } from '../bum.mjs';
import { PROTO } from '../fronta44/sim.mjs';

const SECRET = 'test-secret-test-secret-test-secret!', wait = ms => new Promise(r => setTimeout(r, ms));
async function boot(t, options = {}) {
  const srv = createMultiplayer({ origins: ['http://localhost:1'], bumSecret: SECRET, fronta44Options: options }); srv.http.listen(0); await once(srv.http, 'listening');
  const url = `http://localhost:${srv.http.address().port}/fronta44`, socks = []; t.after(() => { socks.forEach(s => s.close()); srv.close(); });
  const join = async (u, n, { kind = 'f44tok', v = PROTO, secret = SECRET, e = 60 } = {}) => {
    const s = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders: { Origin: 'http://localhost:1' }, auth: { v, token: signPayload(secret, kind, { u, n, e: Math.floor(Date.now() / 1000) + e }) } });
    socks.push(s); s.log = []; s.frames = []; s.on('m', m => s.log.push(m)); s.on('f', f => s.frames.push(f));
    await new Promise((ok, no) => { s.once('connect', ok); s.once('connect_error', no); });
    s.until = async (f, ms = 5000) => { for (let i = 0; i < ms / 10; i++) { const m = s.log.findLast(f); if (m) return m; await wait(10); } throw Error('nedorazilo: ' + JSON.stringify(s.log.slice(-3)).slice(0, 400)); };
    s.say = (t, o = {}) => s.emit('m', { t, ...o }); return s;
  };
  return { srv, join };
}
const state = async (s, want, ms = 5000) => s.until(m => m.t === 'st' && want(m), ms);

test('fronta44: bez platného tokenu se nikdo nepřipojí', async t => {
  const { join } = await boot(t);
  await assert.rejects(join('h_a', 'Anna', { kind: 'frtok' }), /auth/);
  await assert.rejects(join('h_a', 'Anna', { secret: 'jine-tajemstvi-jine-tajemstvi-123456' }), /auth/);
  await assert.rejects(join('h_a', 'Anna', { e: -5 }), /auth/);
  await assert.rejects(join('h_a', 'Anna', { v: PROTO - 1 }), /version/);
});
test('fronta44: místnost, rozdělení týmů, start jen od zakladatele, výpadek a návrat na stejné místo', async t => {
  const { join } = await boot(t), a = await join('h_a', 'Anna');
  a.say('create', { map: 4, mode: 0, size: 5, diff: 1 }); const room = await a.until(m => m.t === 'room');
  assert.match(room.code, /^[A-Z2-9]{5}$/); assert.equal(room.leader, true); assert.equal(room.started, false); assert.equal(room.map, 4);
  const b = await join('h_b', 'Bob'); b.say('join', { code: room.code.toLowerCase() }); const rb = await b.until(m => m.t === 'room'); assert.equal(rb.leader, false); assert.notEqual(rb.slot % 2, room.slot % 2);
  b.say('start'); await wait(200); assert.ok(!b.log.some(m => m.t === 'st' && m.playing));
  a.say('sync'); b.say('sync'); a.say('start'); await state(b, m => m.playing === true); await wait(300); assert.ok(b.frames.length > 5);
  // výpadek a návrat
  b.close(); await a.until(m => m.t === 'crowd' && m.n === 1); const c = await join('h_b', 'Bob'); c.say('join', { code: room.code }); const rc = await c.until(m => m.t === 'room'); assert.equal(rc.slot, rb.slot); assert.equal(rc.started, true);
  // zakladatel odejde, vedení převezme ten, kdo zůstal
  a.say('leave'); await c.until(m => m.t === 'leader' && m.yes);
  const d = await join('h_d', 'Dan'); d.say('join', { code: 'AAAAA' }); assert.match((await d.until(m => m.t === 'no')).why, /neexistuje/);
});
test('fronta44: plná místnost nikoho navíc nepustí', async t => {
  const { join } = await boot(t), a = await join('h_0', 'Nula'); a.say('create', { map: 0, mode: 0, size: 5, diff: 1 }); const { code } = await a.until(m => m.t === 'room');
  const all = await Promise.all(Array.from({ length: 9 }, (_, i) => join('h_' + (i + 1), 'Žák ' + (i + 1)))); for (const s of all) s.say('join', { code });
  const slots = new Set([0]); for (const s of all) slots.add((await s.until(m => m.t === 'room')).slot); assert.equal(slots.size, 10);
  const x = await join('h_x', 'Navíc'); x.say('join', { code }); assert.match((await x.until(m => m.t === 'no')).why, /plná/);
});
test('fronta44: konec bitvy, podepsaný výsledek, odveta a jiná mapa', async t => {
  const { join } = await boot(t, { matchS: .5 }), a = await join('h_a', 'Anna'); a.say('create', { map: 0, mode: 1, size: 5, diff: 0 }); const room = await a.until(m => m.t === 'room'); a.say('start');
  const res = await a.until(m => m.t === 'result', 8000), o = verifyPayload(SECRET, 'f44res', res.save); assert.ok(o); assert.equal(o.map, 0); assert.equal(o.mode, 1); assert.deepEqual(o.p.map(p => p.n), ['Anna']);
  assert.equal(verifyPayload(SECRET, 'f44tok', res.save), null);
  a.log.length = 0; a.say('again'); const r2 = await a.until(m => m.t === 'room'); assert.equal(r2.again, true); assert.equal(r2.epoch, room.epoch + 1);
  await a.until(m => m.t === 'result', 8000); a.log.length = 0; a.say('again', { map: 5, mode: 2, size: 10 }); const r3 = await a.until(m => m.t === 'room'); assert.equal(r3.map, 5); assert.equal(r3.size, 10); assert.equal(r3.code, room.code);
});
test('fronta44: nesmysly a zahlcení server neshodí, ostatní hry běží dál', async t => {
  const { srv, join } = await boot(t), a = await join('h_a', 'Anna');
  for (const m of [null, 5, 'x', {}, { t: 'join' }, { t: 'join', code: {} }, { t: '__proto__' }, { t: 'constructor' }, { t: 'level', n: 9 }, { t: 'create', map: 'x', mode: -1, size: 1e9 }]) a.emit('m', m);
  const room = await a.until(m => m.t === 'room'); assert.equal(room.map, 0); assert.equal(room.size, 15); a.say('sync'); a.say('start');
  for (let i = 0; i < 400; i++) a.emit('p', i % 3 ? Buffer.from(Array.from({ length: i % 90 }, () => Math.random() * 256)).toString('base64') : 'ž'.repeat(i));
  await wait(600); a.frames.length = 0; await wait(500); assert.ok(a.frames.length > 5); assert.equal((await srv.fronta44.inspect()).rooms.length, 1);
  assert.equal((await fetch(`http://localhost:${srv.http.address().port}/healthz`)).status, 200);
});
