import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload, verifyPayload } from '../bum.mjs';
import { HRY } from '../cekana/hry.js';
import { VERZE } from '../cekana/hon.js';
import { hraj } from './cekana-boti.mjs';

const konec = id => [Math.ceil(HRY[id].limit / 16) * 16];

const T = 'test-tajemstvi-0123456789-abcdefghij', O = 'http://hry.test', uid = i => i.toString(16).padStart(16, '0');
const tok = (i, o = {}) => signPayload(o.s || T, 'cktok', { u: uid(i), n: 'Střelec ' + i, e: Math.floor(Date.now() / 1000) + (o.e ?? 600) });
async function svet(fn) {
  const m = createMultiplayer({ origins: [O], bumSecret: T }), soc = []; m.http.listen(0, '127.0.0.1'); await once(m.http, 'listening'); const url = `http://127.0.0.1:${m.http.address().port}/cekana`;
  const hrac = async (i, o = {}) => { const s = io(url, { forceNew: true, reconnection: false, transports: [o.polling ? 'polling' : 'websocket'], auth: { token: o.token ?? tok(i), ver: o.ver ?? VERZE }, extraHeaders: { Origin: O } }); soc.push(s); const h = { s, u: uid(i), v: null, sk: {}, uloz: [], e: [], mam: null, bajtu: 0 }; s.on('v', v => { h.v = v; h.sk = { ...v.sk }; h.bajtu += JSON.stringify(v).length; }); s.on('s', x => { Object.assign(h.sk, x); h.bajtu += JSON.stringify(x).length; }); s.on('uloz', x => h.uloz.push(x)); s.on('e', x => h.e.push(x)); s.on('pryc', x => { h.pryc = x; }); s.on('mam', x => { h.mam = x; }); await new Promise((ok, zle) => { s.once('connect', ok); s.once('connect_error', zle); }); return h; };
  try { await fn(hrac, m); } finally { soc.forEach(s => s.disconnect()); await m.close(); }
}
const az = async (f, co, ms = 6000) => { const k = Date.now() + ms; while (!f()) { if (Date.now() > k) assert.fail('nedočkal jsem se: ' + co); await new Promise(r => setTimeout(r, 15)); } };
const posun = (h, ms) => { h.at -= ms; };      // zrychlení času v testu: posune začátek leče do minulosti

test('čekaná: bez platného tokenu se nikdo nepřipojí', () => svet(async hrac => {
  await assert.rejects(hrac(1, { token: 'x.y' })); await assert.rejects(hrac(1, { token: tok(1, { s: 'jine-tajemstvi-0123456789-abcdefgh' }) })); await assert.rejects(hrac(1, { token: tok(1, { e: -5 }) }));
}));
test('čekaná: 30 střelců v jednom honu, body počítá server, výsledky jsou podepsané', () => svet(async (hrac, m) => {
  const l = await Promise.all(Array.from({ length: 30 }, (_, i) => hrac(i + 1, { polling: i % 7 === 3 }))), v = l[0]; v.s.emit('m', { t: 'zaloz', hra: 'trap', verejny: true }); await az(() => v.v, 'založení'); const pin = v.v.pin; assert.equal((await l[5].s.emitWithAck('hony'))[0].pin, pin);
  l.slice(1).forEach(h => h.s.emit('m', { t: 'vstup', pin })); await az(() => v.v.lidi.length === 30, '30 lidí');
  assert.equal((await l[5].s.emitWithAck('hony')).length, 0, 'plný hon se nenabízí'); l[3].s.emit('m', { t: 'start' }); await new Promise(r => setTimeout(r, 80)); assert.equal(v.v.stav, 'lobby', 'spustit smí jen vedoucí');
  v.s.emit('m', { t: 'start' }); await az(() => l.every(h => h.v?.stav === 'hra'), 'start'); const h = m.cekana.hony.get(pin), L = HRY.trap.limit; posun(h, L + 4000 + 200); l.forEach(x => { x.bajtu = 0; });
  const hrany = l.map((_, k) => hraj('trap', v.v.seed, 1 - k / 32)); l.forEach((x, k) => { const a = hrany[k].vst; for (let i = 0; i < a.length; i += 20) x.s.emit('m', { t: 'in', a: a.slice(i, i + 20) }); x.s.emit('m', { t: 'in', a: [konec('trap')] }); }); l[9].s.emit('m', { t: 'in', a: [[1, 0, 0], ['x'], null, [1e9, 3, 1]] });
  await az(() => l.every(x => x.v.stav === 'vyrad'), 'výřad'); assert.deepEqual(v.v.v.map(x => x.sc), hrany.map(x => x.body).sort((a, b) => b - a)); assert.equal(v.v.v.length, 30); assert.equal(v.v.v[0].misto, 1);
  await az(() => l.every(x => x.uloz.length === 1), 'podpisy'); const r = verifyPayload(T, 'ckres', v.uloz[0]); assert.equal(r.s, v.v.v.find(x => x.uid === v.u).sc); assert.equal(r.h, 'trap'); assert.ok(Math.max(...l.map(x => x.bajtu)) < 60000, 'málo dat: ' + Math.max(...l.map(x => x.bajtu)));
}));
test('čekaná: výpadek a návrat do rozehrané leče', () => svet(async (hrac, m) => {
  const a = await hrac(1), b = await hrac(2); a.s.emit('m', { t: 'zaloz', hra: 'plechy' }); await az(() => a.v, 'hon'); b.s.emit('m', { t: 'vstup', pin: a.v.pin }); await az(() => a.v.lidi.length === 2, 'dva'); a.s.emit('m', { t: 'start' }); await az(() => b.v?.stav === 'hra', 'start');
  const h = m.cekana.hony.get(a.v.pin); posun(h, 12000); const i = hraj('plechy', b.v.seed, .9).vst.filter(x => x[0] < 7000); assert.ok(i.length > 3); b.s.emit('m', { t: 'in', a: i }); await az(() => h.log[b.u].length === i.length, 'rány'); const sk = HRY.plechy.score(h.sims[b.u]); await az(() => a.sk?.[b.u]?.[0] === sk, 'body vidí i ostatní');
  b.s.disconnect(); await az(() => a.v.lidi.find(p => p.uid === b.u).on === false, 'odpojení'); const c = await hrac(2); c.s.emit('m', { t: 'vstup', pin: a.v.pin }); await az(() => c.mam, 'návrat'); assert.deepEqual(c.mam.log, i); assert.equal(c.mam.n, i.length); await az(() => a.v.lidi.find(p => p.uid === b.u).on, 'zpátky'); assert.equal(a.v.lidi.length, 2);
  a.s.emit('m', { t: 'zver', on: true }); await az(() => c.v.lidi.find(p => p.uid === a.u).zver, 'zvěř'); a.s.emit('m', { t: 'odejdi' }); await az(() => c.v.host === c.u, 'hon převezme další');
}));
test('čekaná: hra jednoho hráče se ověří na serveru', () => svet(async (hrac, m) => {
  const a = await hrac(7), q = await a.s.timeout(3000).emitWithAck('solo', 'kachny'), x = hraj('kachny', q.seed, .8); m.cekana.nsp.sockets.get(a.s.id).data.solo.h.at -= 90000; for (let i = 0; i < x.vst.length; i += 20) a.s.emit('soloin', q.id, x.vst.slice(i, i + 20)); a.s.emit('soloin', q.id, [konec('kachny')]);
  const r = verifyPayload(T, 'ckres', await a.s.timeout(3000).emitWithAck('solokonec', q.id)); assert.equal(r.s, x.body); assert.ok(r.s > 0); assert.equal(r.u, a.u); const p = await a.s.timeout(3000).emitWithAck('solo', 'skeet'); assert.equal(await a.s.timeout(3000).emitWithAck('solokonec', p.id), null, 'nula se neukládá');
  const z = await a.s.timeout(3000).emitWithAck('solo', 'kachny'), y = hraj('kachny', z.seed, .8); a.s.emit('soloin', z.id, y.vst); assert.equal(await a.s.timeout(3000).emitWithAck('solokonec', z.id), null, 'celou hru najednou nejde poslat');
}));
test('čekaná: stará verze aplikace se dozví, že má znovu otevřít hru', () => svet(async hrac => { const a = await hrac(3, { ver: 2 }); a.s.emit('m', { t: 'zaloz', hra: 'trap' }); await az(() => a.pryc, 'hláška'); assert.match(a.pryc, /starou verzi/); }));
