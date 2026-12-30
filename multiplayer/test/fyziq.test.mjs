import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io as connect } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload } from '../bum.mjs';
import { Hra, HRY, Robot, otazka, nastaveni } from '../fyziq/hry-jadro.js';

const SECRET = 'test-secret-test-secret-test-secret!', wait = ms => new Promise(r => setTimeout(r, ms)), klic = n => ('klic_' + n).padEnd(20, 'x');
const OT = Array.from({ length: 12 }, (_, i) => [`Otázka ${i}`, [`ano${i}`, `b${i}`, `c${i}`, `d${i}`], `Protože ${i}`, 'obvod']), spr = z => OT.find(q => q[0] === z)[1][0];
async function boot(t) {
  const srv = createMultiplayer({ origins: ['http://localhost:1'], bumSecret: SECRET }); srv.http.listen(0); await once(srv.http, 'listening');
  const url = `http://localhost:${srv.http.address().port}/fyziq`, S = []; t.after(() => { S.forEach(s => s.close()); srv.close(); });
  const join = async (kind = 'fqtok') => { const s = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false, extraHeaders: { Origin: 'http://localhost:1' }, auth: { token: signPayload(SECRET, kind, { u: 'x', e: Math.floor(Date.now() / 1000) + 60 }) } }); S.push(s); s.log = []; s.on('m', m => { s.log.push(m); s.na?.(m); }); await new Promise((ok, no) => { s.once('connect', ok); s.once('connect_error', no); });
    s.until = async (f, ms = 3000) => { for (let i = 0; i < ms / 10; i++) { const m = s.log.findLast(f); if (m) return m; await wait(10); } throw Error('nedorazilo: ' + JSON.stringify(s.log.slice(-3))); }; s.say = m => s.emit('m', m); return s; };
  const ucitel = async cfg => { const u = await join(); u.say({ t: 'zaloz', cfg, klic: klic('u') }); const { pin } = await u.until(m => m.t === 'mistnost'); u.say({ t: 'otazky', od: 0, q: OT }); await u.until(m => m.t === 'otazek' && m.n === 12); return { u, pin }; };
  const zak = async (pin, n) => { const s = await join(); s.say({ t: 'pripoj', pin, nick: n, av: [1, 2], klic: klic(n) }); await s.until(m => m.t === 'ja'); return s; };
  return { srv, join, ucitel, zak };
}
test('fyziq: kontrola otázek a nastavení', () => {
  for (const q of [null, 'x', [], ['a', ['b']], ['', ['a', 'b']], ['a', ['', 'b', 'c']], ['a', 'bc']]) assert.equal(otazka(q), null);
  assert.deepEqual(otazka(['<b>a</b>', ['1', '1', '2'], 'v']).o, ['1', '2']); assert.equal(nastaveni({ hra: 'x', min: 1e9 }).min, 30); assert.equal(nastaveni(null).hra, 'blesk');
});
test('fyziq: všechny hry doběhnou, správná odpověď se žákům neposílá předem', () => {
  for (const hra of HRY) for (const N of [1, 2, 30]) {
    let c = 0, kon; const Q = [], R = new Map(), plan = (f, ms) => Q.push([c + ms, f]);
    const h = new Hra({ cfg: { hra, min: 3, pocet: 5 }, ted: () => c, posli: (id, m) => { assert.ok(!JSON.stringify(m).includes('null,null,null')); if (id == null) { if (m.t === 'konec') kon = m; if (m.k === 'vyhodnoceni') plan(() => h.prikaz({ t: 'dal' }), 1000); if (m.t === 'blesk' && m.k === 'odp') assert.equal(m.s, undefined); } else { if (m.t === 'ot') { assert.equal(m.s === undefined || typeof m.s === 'number', true); assert.ok(!('v' in m)); } R.get(id)?.zprava(m); } } });
    h.prikaz({ t: 'otazky', od: 0, q: OT }); for (let i = 0; i < N; i++) { const p = h.pripoj('k' + i, 'Eva', [0, 0]).h, r = new Robot({ um: .8, plan, posli: m => h.zprava(p.id, m) }); r.napoveda = spr; R.set(p.id, r); }
    assert.equal(new Set([...h.hraci.values()].map(x => x.nick)).size, N); h.prikaz({ t: 'start' });
    for (let i = 0; h.stav === 'hra' && i < 9000; i++) { c += 100; for (let j = 0; j < Q.length; j++) if (Q[j][0] <= c) Q.splice(j--, 1)[0][1](); h.tik(); }
    assert.equal(h.stav, 'konec', hra); assert.equal(kon.h.length, N); for (const x of kon.h) assert.ok(Number.isFinite(x.b) && x.b >= 0, hra); assert.ok(kon.h[0].spr > 0);
  }
});
test('fyziq: cizí token, špatný PIN, zamčená místnost, vyhození', async t => {
  const { join, ucitel, zak } = await boot(t); await assert.rejects(join('sltok')); const { u, pin } = await ucitel({ hra: 'banky' });
  const x = await join(); x.say({ t: 'pripoj', pin: '111', klic: klic('x') }); assert.equal((await x.until(m => m.t === 'chyba')).k, 'pin'); x.say({ t: 'ucitel', pin, klic: klic('jiny') }); await wait(50); x.say({ t: 'start' });
  const a = await zak(pin, 'Anna'); const L = await u.until(m => m.t === 'hraci' && m.h.length === 1); u.say({ t: 'vyhod', id: L.h[0].id }); await a.until(m => m.t === 'vyhozen');
  u.say({ t: 'zamek', z: true }); await u.until(m => m.zamek); x.log.length = 0; x.say({ t: 'pripoj', pin, nick: 'X', klic: klic('x') }); assert.equal((await x.until(m => m.t === 'chyba')).k, 'zamek');
});
test('fyziq: návrat žáka i učitele do rozehrané hry', async t => {
  const { srv, join, ucitel, zak } = await boot(t), { u, pin } = await ucitel({ hra: 'hlubina', min: 5 }); let a = await zak(pin, 'Anna'); await zak(pin, 'Bob'); u.say({ t: 'start' });
  let q = await a.until(m => m.t === 'ot'); await wait(300); a.say({ t: 'odp', n: q.n, i: q.o.indexOf(spr(q.z)) }); const v = await a.until(m => m.t === 'vysl'); assert.ok(v.ok); a.say({ t: 'vol', i: 0 }); const z = await a.until(m => m.t === 'zisk'); assert.ok(z.b > 0);
  a.close(); await u.until(m => m.t === 'hraci' && m.h.some(h => !h.on)); a = await zak(pin, 'Anna'); assert.equal((await a.until(m => m.t === 'ja')).b, z.b); await a.until(m => m.t === 'zisk');
  u.close(); await wait(50); const w = await join(); w.say({ t: 'ucitel', pin, klic: klic('u') }); assert.equal((await w.until(m => m.t === 'ucitel')).stav, 'hra'); assert.equal((await w.until(m => m.t === 'hraci')).h.length, 2);
  w.say({ t: 'konec' }); assert.equal((await w.until(m => m.t === 'konec')).h.length, 2); await a.until(m => m.t === 'konec'); w.say({ t: 'znovu', cfg: { hra: 'rakety' } }); await a.until(m => m.t === 'ja' && m.stav === 'cekarna' && m.hra === 'rakety'); w.say({ t: 'odejit' }); await a.until(m => m.t === 'zavreno'); assert.equal(srv.fyziq.rooms.size, 0);
});
test('fyziq: 30 žáků naráz v Blesku', async t => {
  const { ucitel, zak } = await boot(t), { u, pin } = await ucitel({ hra: 'blesk', pocet: 3, cas: 8 }), Z = await Promise.all(Array.from({ length: 30 }, (_, i) => zak(pin, 'Z' + i)));
  await u.until(m => m.t === 'hraci' && m.h.length === 30); let nej = 0; Z.forEach(s => { s.na = m => { if (m.t === 'ot') { s.t0 = performance.now(); s.say({ t: 'odp', n: m.n, i: m.o.indexOf(spr(m.z)) }); } if (m.t === 'mam') nej = Math.max(nej, performance.now() - s.t0); }; });
  u.na = m => { if (m.t === 'blesk' && m.k !== 'odp') u.say({ t: 'dal' }); }; u.say({ t: 'start' }); const k = await u.until(m => m.t === 'konec', 20000); assert.equal(k.h.length, 30); assert.ok(k.h.every(h => h.spr === 3)); assert.ok(nej < 400, 'odezva ' + nej);
});
test('fyziq: reakce, dynamo jen jednou po odpovědi a finále', async t => {
  const { ucitel, zak } = await boot(t), { u, pin } = await ucitel({ hra: 'elektrarna', min: 3 }), a = await zak(pin, 'Anna'); assert.equal((await a.until(m => m.t === 'ja')).v, 5);
  a.say({ t: 'mav', e: 99 }); assert.equal((await u.until(m => m.t === 'mav')).e, 4); u.say({ t: 'start' });
  const q = await a.until(m => m.t === 'ot'); await wait(300); a.say({ t: 'dyn', p: 1 }); a.say({ t: 'odp', n: q.n, i: q.o.indexOf(spr(q.z)) }); const v = await a.until(m => m.t === 'vysl'); assert.ok(v.zisk > 0);
  a.say({ t: 'dyn', p: 1e9 }); a.say({ t: 'dyn', p: 1 }); await a.until(m => m.dyn); await wait(80); const d = a.log.filter(m => m.t === 'sit' && 'dyn' in m); assert.equal(d.length, 1); assert.equal(d[0].dyn, Math.round(v.zisk * .6));
  let c = 0; const L = [], h = new Hra({ cfg: { hra: 'banky', min: 3 }, ted: () => c, posli: (id, m) => { if (m.t === 'fin') L.push([id, m.zb]); } }); h.prikaz({ t: 'otazky', od: 0, q: OT }); h.pripoj('k1', 'Eva', [0, 0]); h.prikaz({ t: 'start' });
  while (h.stav === 'hra' && c < 400000) { c += 100; h.tik(); } assert.equal(h.stav, 'konec'); assert.ok(L.length >= 1 && L.length <= 2); assert.ok(L[0][1] <= 45000);
});
test('fyziq: záznam odpovědí pro statistiky a ochrana nových her', async t => {
  assert.equal(HRY.length, 18); const { ucitel, zak } = await boot(t), { u, pin } = await ucitel({ hra: 'radar', min: 5 }), a = await zak(pin, 'Anna'); u.say({ t: 'start' });
  const q = await a.until(m => m.t === 'ot'); await wait(400); a.say({ t: 'pole', i: 0 }); await wait(50); assert.ok(!a.log.some(m => m.t === 'zisk')); a.say({ t: 'odp', n: q.n, i: q.o.indexOf(spr(q.z)) }); const v = await a.until(m => m.t === 'vysl'); assert.match(v.mapa, /^\.+$/);
  for (const i of [-1, 1e6, 'x', null, 1.5]) a.say({ t: 'pole', i }); await wait(80); assert.ok(!a.log.some(m => m.t === 'zisk')); a.say({ t: 'pole', i: 3 }); const z = await a.until(m => m.t === 'zisk'); assert.equal(z.k, 'kop'); assert.notEqual(z.mapa[3], '.');
  u.say({ t: 'konec' }); const k = await u.until(m => m.t === 'konec'), [i, o, ms] = k.h[0].log[0]; assert.equal(k.h[0].log.length, 1); assert.equal(o, 0); assert.ok(ms >= 300 && ms < 5000); assert.equal(k.ot.find(x => x.i === i).z, q.z);
});
test('fyziq: Horolezci, skoba chrání před pádem i lavinou', () => {
  let c = 0; const R = [], h = new Hra({ cfg: { hra: 'hora', min: 5 }, ted: () => c, nahoda: () => .01, posli: (id, m) => { if (m.k === 'lavina' && m.t === 'rana') R.push([id, m.n]); } }); h.prikaz({ t: 'otazky', od: 0, q: OT }); const a = h.pripoj('k1', 'Eva', [0, 0]).h, b = h.pripoj('k2', 'Ota', [0, 0]).h; h.prikaz({ t: 'start' });
  a.body = b.body = 1000; a.faze = 'volba'; h.volba(a, 2, .5); assert.equal(a.d.jist, a.body); const v = a.body; a.faze = 'volba'; h.volba(a, 1, 0); assert.equal(a.body, v); while (!R.length && c < 90000) { c += 100; h.tik(); }
  assert.deepEqual(R.find(x => x[0] === a.id), [a.id, 0]); assert.ok(R.find(x => x[0] === b.id)[1] > 0); assert.ok(b.body >= 0);
});
test('fyziq: nové hry počítají na serveru a odmítnou nesmysly', () => {
  const nova = (hra, N = 2) => { let c = 0; const L = [], h = new Hra({ cfg: { hra, min: 5 }, ted: () => c, posli: (id, m) => L.push([id, m]) }); h.prikaz({ t: 'otazky', od: 0, q: OT }); const Z = Array.from({ length: N }, (_, i) => h.pripoj('k' + i, 'Z' + i, [0, 0]).h); h.prikaz({ t: 'start' });
    const posl = (z, f) => L.findLast(([id, m]) => id === z.id && f(m))?.[1], cas = ms => { for (let i = 0; i < ms / 100; i++) { c += 100; h.tik(); } }, spravne = z => { cas(500); const q = posl(z, m => m.t === 'ot'); h.zprava(z.id, { t: 'odp', n: q.n, i: q.o.indexOf(spr(q.z)) }); return posl(z, m => m.t === 'vysl'); }; return { h, Z, L, posl, cas, spravne }; };
  { const g = nova('robotarna'), z = g.Z[0], v = g.spravne(z); assert.equal(v.nab.length, 3); assert.equal(new Set(v.nab.map(x => x[0])).size, 3); g.h.zprava(z.id, { t: 'vol', i: 9 }); g.h.zprava(z.id, { t: 'vol', i: 0, p: 1e9 }); const r = g.posl(z, m => m.t === 'zisk'); assert.equal(r.hala.r.length, 1); const b = z.body; g.cas(10000); assert.ok(z.body > b && z.body < b + 800); }
  { const g = nova('kody'), [a, b] = g.Z; b.body = 100; g.spravne(a); g.h.zprava(a.id, { t: 'vol', i: 1 }); g.h.zprava(a.id, { t: 'cil', id: b.id }); assert.ok(g.posl(a, m => m.t === 'kod')); assert.ok(!JSON.stringify(g.posl(a, m => m.t === 'kod')).includes(JSON.stringify(b.d.kod))); g.h.zprava(a.id, { t: 'kod', k: ['x', -1, 99] }); const stary = [...b.d.kod]; g.h.zprava(a.id, { t: 'kod', k: stary }); const r = g.posl(a, m => m.t === 'zisk'); assert.equal(r.k, 'trezor'); assert.ok(b.body < 100); assert.notDeepEqual(b.d.kod, stary); }
  { const g = nova('dul'), z = g.Z[0]; g.spravne(z); g.h.zprava(z.id, { t: 'dul', L: [4000, -5, 'x', null, 2, 2, 7] }); const r = g.posl(z, m => m.t === 'zisk'); assert.equal(r.k, 'dul'); assert.ok(z.d.dul.v.every(i => i >= 0 && i < 100)); assert.ok(Number.isFinite(z.body)); }
  { const g = nova('bistro'), z = g.Z[0], v = g.spravne(z); assert.equal(v.bistro.h.length, 3); g.h.zprava(z.id, { t: 'vol', i: v.bistro.h[0].o.findIndex(x => x), p: 1 }); assert.equal(g.posl(z, m => m.t === 'zisk').bistro.h.length, 3); }
  { const g = nova('meteorit', 6); g.cas(9000); const z = g.Z.find(x => g.posl(x, m => m.t === 'met')?.ma); assert.ok(z); g.spravne(z); const cil = g.Z.find(x => x !== z); g.h.zprava(z.id, { t: 'cil', id: cil.id }); assert.equal(g.posl(z, m => m.t === 'zisk').k, 'hod'); assert.ok(g.posl(cil, m => m.t === 'met').ma); g.cil = cil; cil.body = 1000; g.cas(60000); assert.ok(cil.body < 1000); }
});
