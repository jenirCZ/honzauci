import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload } from '../bum.mjs';

const SECRET = 'test-secret-0123456789abcdef0123456789abcdef', ORIGIN = 'https://fyzikasliskou.chytrak.cz';
const exp = s => Math.floor(Date.now() / 1000) + s, wait = ms => new Promise(r => setTimeout(r, ms));
const htok = (u, kind = 'htok', ttl = 600) => signPayload(SECRET, kind, { u: String(u), n: 'Žák ' + u, c: '7.A', t: 0, e: exp(ttl) });
const hnot = (to, k, i, ttl = 60, secret = SECRET) => signPayload(secret, 'hnot', { to, k, i, e: exp(ttl) });
async function start() { const mpx = createMultiplayer({ origins: [ORIGIN], bumSecret: SECRET }); await new Promise(r => mpx.http.listen(0, '127.0.0.1', r)); return { mpx, url: `http://127.0.0.1:${mpx.http.address().port}` }; }
function client(url, token) { const sock = connect(url + '/hrad', { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders: { origin: ORIGIN } }); const c = { sock, got: [] }; sock.on('m', m => { if (m.t === 'n') c.got.push(m.k); }); c.ready = new Promise((ok, ko) => { sock.once('connect', ok); sock.once('connect_error', ko); }); return c; }

test('hrad: jen platný token, oznámení dostane jen adresát, nejde podvrhnout ani zopakovat', async () => {
  const { mpx, url } = await start(); const all = [];
  try {
    for (const t of ['x.y', htok(1, 'ztok'), htok(1, 'htok', -5)]) { const c = client(url, t); all.push(c); await assert.rejects(c.ready, /auth/); }
    const a = client(url, htok(1)), b = client(url, htok(2)), b2 = client(url, htok(2)), c = client(url, htok(3)); all.push(a, b, b2, c); await Promise.all([a, b, b2, c].map(x => x.ready));
    const n = hnot(['2'], 'utok', 'aa1'); a.sock.emit('n', n); a.sock.emit('n', n);
    a.sock.emit('n', hnot(['3'], 'utok', 'aa2', 60, 'jine-tajemstvi-0123456789abcdef0123456789')); a.sock.emit('n', hnot(['3'], 'utok', 'aa3', -5)); a.sock.emit('n', hnot(['3'], 'hack', 'aa4')); a.sock.emit('n', { to: ['3'] }); a.sock.emit('n', null);
    await wait(150); assert.deepEqual([a.got, b.got, b2.got, c.got], [[], ['utok'], ['utok'], []]);
    a.sock.emit('n', hnot(['vsichni'], 'quest', 'aa5')); await wait(150); assert.deepEqual([a, b, c].map(x => x.got.at(-1)), ['quest', 'quest', 'quest']); assert.equal(mpx.hrad.online.size, 3);
    b.sock.close(); await wait(100); assert.equal(mpx.hrad.online.size, 3); b2.sock.close(); await wait(100); assert.equal(mpx.hrad.online.size, 2);
  } finally { all.forEach(x => x.sock.close()); mpx.close(); }
});
test('hrad: třída 30 žáků dostane oznámení do čtvrt sekundy', async () => {
  const { mpx, url } = await start(); const all = [];
  try { for (let i = 1; i <= 30; i++) all.push(client(url, htok(i))); await Promise.all(all.map(x => x.ready)); all[0].sock.emit('n', hnot(['vsichni'], 'quest', 'bb1')); await wait(250); assert.equal(all.filter(x => x.got.length === 1).length, 30); } finally { all.forEach(x => x.sock.close()); mpx.close(); }
});
