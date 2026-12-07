import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload, verifyPayload } from '../bum.mjs';

const SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
const ORIGIN = 'https://fyzikasliskou.chytrak.cz';
const token = (u, n, s = 0, g = 0, ttl = 600) => signPayload(SECRET, 'tok', { u, n, s, g, e: Math.floor(Date.now() / 1000) + ttl });
const wait = ms => new Promise(r => setTimeout(r, ms));

async function start() {
  const mpx = createMultiplayer({ origins: [ORIGIN], bumSecret: SECRET });
  await new Promise(r => mpx.http.listen(0, '127.0.0.1', r));
  return { mpx, url: `http://127.0.0.1:${mpx.http.address().port}` };
}
function client(url, tok, { origin = ORIGIN, transports = ['websocket'] } = {}) {
  const sock = connect(url + '/bum', { auth: { token: tok }, transports, forceNew: true, reconnection: false, extraHeaders: { origin } });
  const box = { sock, msgs: [], bytes: 0 };
  sock.on('m', m => { box.msgs.push(m); box.bytes += Buffer.byteLength(JSON.stringify(m)); });
  box.next = (pred, ms = 4000) => new Promise((ok, ko) => {
    const found = box.msgs.find(pred); if (found) return ok(found);
    const t = setTimeout(() => { sock.off('m', on); ko(new Error('timeout')); }, ms);
    const on = m => { if (pred(m)) { clearTimeout(t); sock.off('m', on); ok(m); } };
    sock.on('m', on);
  });
  box.ready = new Promise((ok, ko) => { sock.once('connect', ok); sock.once('connect_error', ko); });
  return box;
}

test('bum: přihlášení tokenem a kontrola původu', async () => {
  const { mpx, url } = await start();
  try {
    const bad = client(url, 'xxx.yyy');
    await assert.rejects(bad.ready, /auth/);
    const expired = client(url, token('u1', 'Starý', 0, 0, -5));
    await assert.rejects(expired.ready, /auth/);
    const foreign = client(url, token('u1', 'Cizí'), { origin: 'https://evil.example', transports: ['polling'] });
    await assert.rejects(foreign.ready);
    const ok = client(url, token('u1', 'Anna'));
    await ok.ready;
    await ok.next(m => m.t === 'hello');
    ok.sock.close(); bad.sock.close(); expired.sock.close(); foreign.sock.close();
  } finally { mpx.close(); }
});

test('bum: 30 klientů v jedné místnosti (4 hráči + 26 diváků), kontrola polohy, výpadek a podepsaný výsledek', async () => {
  const { mpx, url } = await start();
  const all = [];
  try {
    const host = client(url, token('u0', 'Zakladatel', 0)); all.push(host);
    await host.ready;
    host.sock.emit('m', { t: 'create', settings: { wins: 1, size: 'stredni', map: 'klasika', theme: 'hrad' } });
    const lobby = await host.next(m => m.t === 'lobby');
    assert.match(lobby.pin, /^\d{4}$/);

    for (let i = 1; i < 30; i++) {
      // polovina přes WebSocket, polovina přes náhradní HTTP polling
      const c = client(url, token('u' + i, 'Žák ' + i, i % 8, i % 5 === 0 ? 1 : 0), { transports: i % 2 ? ['websocket'] : ['polling', 'websocket'] });
      all.push(c);
    }
    await Promise.all(all.map(c => c.ready));
    for (let i = 1; i < 30; i++) { all[i].sock.emit('m', { t: 'join', pin: lobby.pin }); await wait(5); }
    const full = await host.next(m => m.t === 'lobby' && m.watch && m.watch.length === 26, 6000);
    assert.equal(full.slots.filter(Boolean).length, 4);
    assert.equal(new Set(full.slots.map(s => s.skin)).size, 4, 'každý hráč má jinou barvu');

    const extra = client(url, token('u99', 'Navíc')); all.push(extra);
    await extra.ready;
    extra.sock.emit('m', { t: 'join', pin: lobby.pin });
    assert.match((await extra.next(m => m.t === 'error')).msg, /plná/);

    host.sock.emit('m', { t: 'start' });
    const starts = await Promise.all(all.slice(0, 30).map(c => c.next(m => m.t === 'start', 6000)));
    assert.deepEqual(starts.map(s => s.you).filter(y => y >= 0).sort(), [0, 1, 2, 3]);
    assert.equal(starts.filter(s => s.you === -1).length, 26, 'diváci nemají slot');
    const k = starts.findIndex((s, i) => i > 0 && s.you >= 0);   // jeden ze spoluhráčů
    const snaps = await Promise.all(all.slice(0, 30).map(c => c.next(m => m.t === 'snap' && m.s.g, 6000)));
    assert.ok(snaps.every(s => s.s.g.length === 15 * 13));

    // úvodní odpočet (1,9 s), pak kontrola polohy: krok o kus doprava projde, skok zdí ne
    await wait(2100);
    const room = mpx.bum.rooms.get(lobby.pin);
    const p0 = room.G.pl.find(p => p.slot === 0);
    const before = { x: p0.x, y: p0.y };
    host.sock.emit('m', { t: 'in', d: 'down', b: 0, x: before.x, y: before.y + 0.05 });
    await wait(80);
    host.sock.emit('m', { t: 'in', d: 'down', b: 0, x: before.x, y: before.y + 0.15 });
    await wait(80);
    assert.ok(Math.abs(p0.y - (before.y + 0.15)) < 1e-6, 'platný pohyb server přijal');
    host.sock.emit('m', { t: 'in', d: 'right', b: 0, x: before.x + 6, y: before.y });
    const fix = await host.next(m => m.t === 'fix');
    assert.ok(Math.abs(fix.y - p0.y) < 1e-3 && p0.x === before.x, 'skok přes zdi server odmítl a poslal opravu');

    // objem odchozích dat: 3 s živé hry
    const b0 = all.slice(0, 30).map(c => c.bytes);
    await wait(3000);
    const perClient = all.slice(0, 30).map((c, i) => (c.bytes - b0[i]) / 3);
    const avg = perClient.reduce((a, b) => a + b, 0) / perClient.length;
    console.log(`  odchozí data: průměr ${(avg / 1024).toFixed(1)} kB/s na klienta, celkem ${(avg * 30 / 1024).toFixed(0)} kB/s pro 30 klientů`);
    assert.ok(avg < 12 * 1024, 'snímky jsou malé');

    // výpadek sítě a návrat: hráč 2 se odpojí a vrátí novým spojením
    all[k].sock.disconnect();
    await host.next(m => m.t === 'lobby' && m.slots.some(s => s && s.nick === 'Žák ' + k && !s.on));
    const back = client(url, token('u' + k, 'Žák ' + k, k % 8)); all.push(back);
    await back.ready;
    back.sock.emit('m', { t: 'join', pin: lobby.pin });
    const again = await back.next(m => m.t === 'start');
    assert.equal(again.you, starts[k].you, 'vrátil se na své místo');
    const snapAgain = await back.next(m => m.t === 'snap' && m.s.g);
    assert.equal(snapAgain.s.rd, 1);

    // konec zápasu: přežije jen hráč 0 → kolo i zápas končí, výsledek je podepsaný
    for (const p of room.G.pl) if (p.slot !== 0) p.alive = false;
    const end = await host.next(m => m.t === 'end', 6000);
    assert.equal(end.results[0].slot, 0);
    const saved = verifyPayload(SECRET, 'res', end.save);
    assert.ok(saved && saved.id && saved.players.length === 4);
    assert.equal(saved.players.find(p => p.slot === 0).uid, 'u0');
    assert.equal(verifyPayload('jine-tajemstvi-0123456789abcdef0123', 'res', end.save), null);
    const after = await host.next(m => m.t === 'lobby' && m.state === 'lobby' && m.slots.filter(Boolean).length === 4);
    assert.ok(after);
    console.log(`  snímků odesláno: ${mpx.bum.stats.snaps}`);
  } finally {
    for (const c of all) c.sock.close();
    mpx.close();
  }
});

test('bum: dvě nezávislé místnosti se neovlivňují', async () => {
  const { mpx, url } = await start();
  const a = client(url, token('a', 'Okno A')), b = client(url, token('b', 'Okno B'));
  try {
    await Promise.all([a.ready, b.ready]);
    a.sock.emit('m', { t: 'create', settings: {} });
    b.sock.emit('m', { t: 'create', settings: {} });
    const la = await a.next(m => m.t === 'lobby'), lb = await b.next(m => m.t === 'lobby');
    assert.notEqual(la.pin, lb.pin);
    a.sock.emit('m', { t: 'addbot' });
    await a.next(m => m.t === 'lobby' && m.slots.filter(Boolean).length === 2);
    await wait(150);
    assert.ok(!b.msgs.some(m => m.t === 'lobby' && m.pin === la.pin), 'okno B nedostává zprávy místnosti A');
  } finally { a.sock.close(); b.sock.close(); mpx.close(); }
});

test('bum: objem dat při živé hře (1 hráč + 3 boti + 29 diváků)', async () => {
  const { mpx, url } = await start();
  const all = [];
  try {
    const host = client(url, token('h', 'Hostitel')); all.push(host);
    await host.ready;
    host.sock.emit('m', { t: 'create', settings: { wins: 3, map: 'klasika', theme: 'hrad', diff: 2 } });
    const { pin } = await host.next(m => m.t === 'lobby');
    for (let i = 0; i < 3; i++) { host.sock.emit('m', { t: 'addbot' }); await wait(20); }
    for (let i = 1; i < 30; i++) all.push(client(url, token('d' + i, 'Divák ' + i)));
    await Promise.all(all.map(c => c.ready));
    for (let i = 1; i < 30; i++) all[i].sock.emit('m', { t: 'join', pin });
    await host.next(m => m.t === 'lobby' && m.watch && m.watch.length === 29, 6000);
    host.sock.emit('m', { t: 'start' });
    await Promise.all(all.map(c => c.next(m => m.t === 'snap', 6000)));
    await wait(2000);
    const b0 = all.map(c => c.bytes), n0 = all.map(c => c.msgs.length), t0 = Date.now();
    await wait(5000);
    const sec = (Date.now() - t0) / 1000;
    const rate = all.map((c, i) => (c.bytes - b0[i]) / sec), msgs = all.map((c, i) => (c.msgs.length - n0[i]) / sec);
    const avg = rate.reduce((a, b) => a + b, 0) / rate.length;
    const cpu = process.cpuUsage();
    console.log(`  živá hra: ${(avg / 1024).toFixed(1)} kB/s a ${(msgs.reduce((a, b) => a + b, 0) / msgs.length).toFixed(1)} zpráv/s na klienta; ` +
      `30 klientů ≈ ${(avg * 30 / 1024).toFixed(0)} kB/s ≈ ${(avg * 30 * 2700 / 1024 / 1024).toFixed(0)} MB za 45 min; CPU procesu celkem ${((cpu.user + cpu.system) / 1e6).toFixed(1)} s`);
    assert.ok(avg < 15 * 1024);
  } finally { for (const c of all) c.sock.close(); mpx.close(); }
});

test('bomber: adresa /bomber přesměruje na hru na Webzdarma', async () => {
  const { mpx, url } = await start();
  try {
    for (const path of ['/bomber', '/Bomber/', '/bum']) {
      const r = await fetch(url + path, { redirect: 'manual' });
      assert.equal(r.status, 302);
      assert.equal(r.headers.get('location'), 'https://fyzikasliskou.chytrak.cz/HTML-aplikace/Bomber/');
    }
  } finally { mpx.close(); }
});
