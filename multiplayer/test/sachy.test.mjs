import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io as connect } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload, verifyPayload } from '../bum.mjs';

const SECRET = 'test-secret-test-secret-test-secret!';
async function boot(t) {
  const srv = createMultiplayer({ origins: ['http://localhost:1'], bumSecret: SECRET }); srv.http.listen(0); await once(srv.http, 'listening');
  const url = `http://localhost:${srv.http.address().port}/sachy`, socks = []; t.after(() => { socks.forEach(s => s.close()); srv.close(); });
  const join = async (u, n, kind = 'stok') => { const s = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders: { Origin: 'http://localhost:1' }, auth: { token: signPayload(SECRET, kind, { u, n, e: Math.floor(Date.now() / 1000) + 60 }) } }); socks.push(s); s.log = []; s.on('m', m => s.log.push(m)); await new Promise((ok, no) => { s.once('connect', ok); s.once('connect_error', no); });
    s.until = async f => { for (let i = 0; i < 200; i++) { const m = s.log.findLast(f); if (m) return m; await new Promise(r => setTimeout(r, 10)); } throw Error('nedorazilo: ' + JSON.stringify(s.log.slice(-3))); }; return s; };
  return { srv, join };
}
test('šachy: celá partie, neplatný tah, podepsaný mat, odveta', async t => {
  const { srv, join } = await boot(t), a = await join('s_a', 'Anna'), b = await join('s_b', 'Bob');
  a.emit('m', { t: 'create', time: 5, color: 0 }); const { pin } = await a.until(m => m.t === 'room'); b.emit('m', { t: 'join', pin });
  const st = await b.until(m => m.t === 'room' && m.state === 'play'); assert.equal(st.you, 1); assert.deepEqual(st.p.map(p => p.nick), ['Anna', 'Bob']);
  b.emit('m', { t: 'move', u: 'e7e5', n: 0 }); a.emit('m', { t: 'move', u: 'e2e5', n: 0 }); await new Promise(r => setTimeout(r, 60)); assert.equal(srv.sachy.rooms.get(pin).moves.length, 0);
  const L = ['f2f3', 'e7e5', 'g2g4', 'd8h4']; for (let i = 0; i < 4; i++) { (i % 2 ? b : a).emit('m', { t: 'move', u: L[i], n: i }); await a.until(m => m.t === 'mv' && m.n === i + 1); }
  const e = await a.until(m => m.t === 'room' && m.state === 'end'); assert.deepEqual(e.res, { w: 1, why: 'mate' }); const p = verifyPayload(SECRET, 'sres', e.save); assert.equal(p.w, 1); assert.deepEqual(p.p, ['Anna', 'Bob']);
  a.log.length = 0; a.emit('m', { t: 'again' }); b.emit('m', { t: 'again' }); const n = await a.until(m => m.t === 'room' && m.state === 'play'); assert.equal(n.you, 1); assert.equal(n.moves.length, 0);
});
test('šachy: výpadek a návrat, remíza, divák, rychlá hra, cizí token', async t => {
  const { join } = await boot(t), a = await join('s_a', 'Anna'); let b = await join('s_b', 'Bob');
  a.emit('m', { t: 'quick', time: 10 }); await a.until(m => m.state === 'wait'); b.emit('m', { t: 'quick', time: 10 }); const s = await b.until(m => m.state === 'play'); const w = await join('s_c', 'Cyril'); w.emit('m', { t: 'join', pin: s.pin }); const v = await w.until(m => m.t === 'room'); assert.equal(v.you, -1); assert.equal(v.gid, '');
  b.close(); await a.until(m => m.t === 'room' && m.p[s.you]?.on === false); b = await join('s_b', 'Bob'); b.emit('m', { t: 'join', pin: s.pin }); assert.equal((await b.until(m => m.t === 'room')).you, s.you);
  w.emit('m', { t: 'resign' }); a.emit('m', { t: 'draw' }); await b.until(m => m.t === 'draw' && m.by === 1 - s.you); b.emit('m', { t: 'draw', a: 'yes' }); const e = await a.until(m => m.state === 'end'); assert.deepEqual(e.res, { w: -1, why: 'agree' });
  await assert.rejects(join('s_x', 'X', 'ftok'), /auth/);
});
