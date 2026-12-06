import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload } from '../bum.mjs';

const SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
const ORIGIN = 'https://fyzikasliskou.chytrak.cz';
const ztok = (u, n, kind = 'ztok', ttl = 600) => signPayload(SECRET, kind, { u, n, c: '5.A', d: 0, e: Math.floor(Date.now() / 1000) + ttl });
const wait = ms => new Promise(r => setTimeout(r, ms));

async function start() {
  const mpx = createMultiplayer({ origins: [ORIGIN], bumSecret: SECRET });
  await new Promise(r => mpx.http.listen(0, '127.0.0.1', r));
  return { mpx, url: `http://127.0.0.1:${mpx.http.address().port}` };
}
function client(url, tok, { origin = ORIGIN, transports = ['websocket'] } = {}) {
  const sock = connect(url + '/zima', { auth: { token: tok }, transports, forceNew: true, reconnection: false, extraHeaders: { origin } });
  const box = { sock, msgs: [], bytes: 0 };
  sock.on('m', m => { box.msgs.push(m); box.bytes += Buffer.byteLength(JSON.stringify(m)); });
  box.ready = new Promise((ok, ko) => { sock.once('connect', ok); sock.once('connect_error', ko); });
  box.seen = id => { let last = null; for (const m of box.msgs) { if (m.t === 'all') for (const f of m.p) if (f.id === id) last = f.s; if (m.t === 's') { for (const f of m.i || []) if (f.id === id) last = f.s; for (const s of m.p || []) if (s[0] === id) last = s; } if (m.t === 'gone' && m.id === id) last = 'gone'; } return last; };
  return box;
}

test('zima: přihlášení jen platným tokenem zimní hry', async () => {
  const { mpx, url } = await start();
  try {
    const bad = client(url, 'xxx.yyy');
    await assert.rejects(bad.ready, /auth/);
    const bumTok = client(url, ztok('1', 'Anna', 'tok'));          // token jiné hry neplatí
    await assert.rejects(bumTok.ready, /auth/);
    const old = client(url, ztok('1', 'Anna', 'ztok', -5));
    await assert.rejects(old.ready, /auth/);
    const foreign = client(url, ztok('1', 'Anna'), { origin: 'https://evil.example', transports: ['polling'] });
    await assert.rejects(foreign.ready);
    const ok = client(url, ztok('1', 'Anna'));
    await ok.ready;
    for (const c of [bad, bumTok, old, foreign, ok]) c.sock.close();
  } finally { mpx.close(); }
});

test('zima: 30 hráčů ve městě, rychlé změny polohy, oddělené oblasti, kontrola rychlosti, odchod', async () => {
  const { mpx, url } = await start();
  const all = [];
  try {
    for (let i = 0; i < 30; i++) {
      const c = client(url, ztok(String(100 + i), 'Žák ' + i), { transports: i % 2 ? ['websocket'] : ['polling', 'websocket'] });
      all.push(c);
    }
    await Promise.all(all.map(c => c.ready));
    all.forEach((c, i) => { c.sock.emit('m', { t: 'hi', av: { hair: 'long', n: i } }); c.sock.emit('m', { t: 'p', a: 'town', x: 1000 + i * 10, y: 500, d: 0, v: 0, m: 0 }); });
    await wait(400);
    // každý vidí ostatní (vlastní polohu klient přeskočí)
    assert.deepEqual(all[5].seen('100').slice(1, 3), [1000, 500]);
    const first = all[3].msgs.find(m => m.t === 's' && m.i && m.i.some(f => f.id === '110'));
    assert.ok(first, 'info o hráči (přezdívka, vzhled) dorazí');
    assert.equal(first.i.find(f => f.id === '110').nick, 'Žák 10');

    // plynulý pohyb: 20 kroků po 50 ms rychlostí ~200 px/s
    const t0 = Date.now(); const before = all[7].msgs.length;
    for (let k = 1; k <= 20; k++) { all[0].sock.emit('m', { t: 'p', a: 'town', x: 1000 + k * 10, y: 500, d: 3, v: 0, m: 0 }); await wait(50); }
    await wait(200);
    const got = all[7].msgs.slice(before).filter(m => m.t === 's' && (m.p || []).some(s => s[0] === '100'));
    assert.ok(got.length >= 10, `aktualizace přicházejí často (${got.length} za ${Date.now() - t0} ms)`);
    assert.deepEqual(all[7].seen('100').slice(1, 3), [1200, 500]);

    // teleport bez přesunu oblasti se neprojeví celý (ostatní neuvidí skok)
    all[1].sock.emit('m', { t: 'p', a: 'town', x: 9000, y: 9000, d: 0, v: 0, m: 0 });
    await wait(250);
    const s1 = all[2].seen('101');
    assert.ok(Math.hypot(s1[1] - 1010, s1[2] - 500) < 600, 'skok je omezený rychlostí');
    // přesun do budovy je dovolený (jiná oblast) – v původní oblasti hráč zmizí
    all[1].sock.emit('m', { t: 'p', a: 'skola', x: 40, y: 60, d: 1, v: 0, m: 0 });
    await wait(250);
    assert.equal(all[2].seen('101'), 'gone');

    // odpojení: po krátké době na návrat hráč zmizí i ostatním
    all[4].sock.close();
    await wait(300);
    assert.notEqual(all[6].seen('104'), 'gone', 'krátký výpadek – panáček ještě stojí');

    // návrat po výpadku (stejný hráč, nové spojení) – znovu dostává polohy ostatních
    all[8].sock.close();
    const back = client(url, ztok('108', 'Žák 8')); all.push(back);
    await back.ready;
    await wait(150);
    all[0].sock.emit('m', { t: 'p', a: 'town', x: 1210, y: 510, d: 0, v: 0, m: 0 });
    await wait(250);
    assert.deepEqual(back.seen('100').slice(1, 3), [1210, 510], 'po návratu vidí pohyb ostatních');

    // objem dat: změny jen pohybujícího se hráče, ne celé třídy
    const b = all[9].bytes; await wait(1000);
    assert.ok(all[9].bytes - b < 6000, `klid: málo dat (${all[9].bytes - b} B/s)`);
  } finally { all.forEach(c => c.sock.close()); mpx.close(); }
});
