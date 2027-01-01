import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload, verifyPayload } from '../bum.mjs';
import { HRY } from '../cekana/hry.js';
import { nejlepsi } from '../cekana/husy.js';

const T = 'test-tajemstvi-0123456789-abcdefghij', O = 'http://hry.test', uid = i => i.toString(16).padStart(16, '0');
const tok = (i, o = {}) => signPayload(o.s || T, 'cktok', { u: uid(i), n: 'Střelec ' + i, e: Math.floor(Date.now() / 1000) + (o.e ?? 600) });
async function svet(fn) {
  const m = createMultiplayer({ origins: [O], bumSecret: T }), soc = []; m.http.listen(0, '127.0.0.1'); await once(m.http, 'listening'); const url = `http://127.0.0.1:${m.http.address().port}/cekana`;
  const hrac = async (i, o = {}) => { const s = io(url, { forceNew: true, reconnection: false, transports: [o.polling ? 'polling' : 'websocket'], auth: { token: o.token ?? tok(i) }, extraHeaders: { Origin: O } }); soc.push(s); const h = { s, u: uid(i), v: null, sk: {}, uloz: [], tahy: [], e: [], mam: null, bajtu: 0 }; s.on('v', v => { h.v = v; h.sk = { ...v.sk }; h.bajtu += JSON.stringify(v).length; }); s.on('s', x => { Object.assign(h.sk, x); h.bajtu += JSON.stringify(x).length; }); s.on('uloz', x => h.uloz.push(x)); s.on('tah', x => h.tahy.push(...x)); s.on('e', x => h.e.push(x)); s.on('pryc', x => h.e.push(x)); s.on('mam', x => { h.mam = x; }); await new Promise((ok, zle) => { s.once('connect', ok); s.once('connect_error', zle); }); return h; };
  try { await fn(hrac, m); } finally { soc.forEach(s => s.disconnect()); await m.close(); }
}
const az = async (f, co, ms = 6000) => { const k = Date.now() + ms; while (!f()) { if (Date.now() > k) assert.fail('nedočkal jsem se: ' + co); await new Promise(r => setTimeout(r, 15)); } };
const posun = (h, ms) => { h.at -= ms; };      // zrychlení času v testu: posune začátek leče do minulosti

test('čekaná: bez platného tokenu se nikdo nepřipojí', () => svet(async hrac => {
  await assert.rejects(hrac(1, { token: 'x.y' })); await assert.rejects(hrac(1, { token: tok(1, { s: 'jine-tajemstvi-0123456789-abcdefgh' }) })); await assert.rejects(hrac(1, { token: tok(1, { e: -5 }) }));
}));
test('čekaná: 30 střelců v jednom honu, body počítá server, výsledky jsou podepsané', () => svet(async (hrac, m) => {
  const l = await Promise.all(Array.from({ length: 30 }, (_, i) => hrac(i + 1, { polling: i % 7 === 3 }))), v = l[0]; v.s.emit('m', { t: 'zaloz', hra: 'zkouska', verejny: true }); await az(() => v.v, 'založení'); const pin = v.v.pin; assert.equal((await l[5].s.emitWithAck('hony'))[0].pin, pin);
  l.slice(1).forEach(h => h.s.emit('m', { t: 'vstup', pin })); await az(() => v.v.lidi.length === 30, '30 lidí');
  assert.equal((await l[5].s.emitWithAck('hony')).length, 0, 'plný hon se nenabízí'); l[3].s.emit('m', { t: 'start' }); await new Promise(r => setTimeout(r, 80)); assert.equal(v.v.stav, 'lobby', 'spustit smí jen vedoucí');
  v.s.emit('m', { t: 'start' }); await az(() => l.every(h => h.v?.stav === 'hra'), 'start'); const h = m.cekana.hony.get(pin); posun(h, 200000); l.forEach(x => { x.bajtu = 0; });
  const sim = HRY.zkouska.create(v.v.seed), vst = []; while (sim.i < 10) { const i = [sim.at + 900, sim.i, sim.u[sim.i].ok]; HRY.zkouska.input(sim, i); vst.push(i); }
  l.forEach((x, k) => x.s.emit('m', { t: 'in', a: vst.slice(0, 10 - k % 5) })); l[9].s.emit('m', { t: 'in', a: [[1, 0, 0], ['x'], null, [1e9, 3, 1]] });
  await az(() => l.every(x => x.v.stav === 'vyrad'), 'výřad'); assert.equal(v.v.v[0].sc, HRY.zkouska.score(sim)); assert.equal(v.v.v.length, 30); assert.equal(v.v.v[0].misto, 1);
  await az(() => l.every(x => x.uloz.length === 1), 'podpisy'); const r = verifyPayload(T, 'ckres', v.uloz[0]); assert.equal(r.s, v.v.v.find(x => x.uid === v.u).sc); assert.equal(r.h, 'zkouska'); assert.ok(Math.max(...l.map(x => x.bajtu)) < 60000, 'málo dat: ' + Math.max(...l.map(x => x.bajtu)));
}));
test('čekaná: výpadek a návrat do rozehrané leče', () => svet(async (hrac, m) => {
  const a = await hrac(1), b = await hrac(2); a.s.emit('m', { t: 'zaloz', hra: 'kanec' }); await az(() => a.v, 'hon'); b.s.emit('m', { t: 'vstup', pin: a.v.pin }); await az(() => a.v.lidi.length === 2, 'dva'); a.s.emit('m', { t: 'start' }); await az(() => b.v?.stav === 'hra', 'start');
  const h = m.cekana.hony.get(a.v.pin); posun(h, 12000); const s = HRY.kanec.create(b.v.seed), b0 = s.b[0], i = [Math.round(b0.t + b0.d / 2), 500, 760]; b.s.emit('m', { t: 'in', a: [i] }); await az(() => h.log[b.u].length === 1, 'rána');
  b.s.disconnect(); await az(() => a.v.lidi.find(p => p.uid === b.u).on === false, 'odpojení'); const c = await hrac(2); c.s.emit('m', { t: 'vstup', pin: a.v.pin }); await az(() => c.mam, 'návrat'); assert.deepEqual(c.mam.log, [i]); assert.equal(c.mam.n, 1); await az(() => a.v.lidi.find(p => p.uid === b.u).on, 'zpátky'); assert.equal(a.v.lidi.length, 2);
  a.s.emit('m', { t: 'zver', on: true }); await az(() => c.v.lidi.find(p => p.uid === a.u).zver, 'zvěř'); a.s.emit('m', { t: 'odejdi' }); await az(() => c.v.host === c.u, 'hon převezme další');
}));
test('čekaná: liška a husy online, tahy vidí oba i divák, cizí tah neprojde', () => svet(async (hrac, m) => {
  const l = [await hrac(1), await hrac(2), await hrac(3)], a = l[0]; a.s.emit('m', { t: 'zaloz', hra: 'husy' }); await az(() => a.v, 'hon'); l.slice(1).forEach(x => x.s.emit('m', { t: 'vstup', pin: a.v.pin })); await az(() => a.v.lidi.length === 3, 'tři'); a.s.emit('m', { t: 'start' }); await az(() => l.every(x => x.v?.stav === 'hra'), 'start');
  const h = m.cekana.hony.get(a.v.pin); posun(h, 9000); const kdo = r => l.find(x => a.v.role[x.u] === r), s = HRY.husy.create(1); assert.equal(Object.keys(a.v.role).length, 2);
  for (let k = 0; k < 80 && !s.v; k++) { const r = s.l ? 2 : 1, i = [5000 + k, r, ...nejlepsi(s.b, s.l, 1)]; if (k < 6) kdo(3 - r).s.emit('m', { t: 'in', a: [i] }); HRY.husy.input(s, i); await new Promise(z => setTimeout(z, 28)); kdo(r).s.emit('m', { t: 'in', a: [i] }); await az(() => l.every(x => x.tahy.length === k + 1), 'tah ' + k); }
  await az(() => a.v.stav === 'vyrad', 'výřad'); assert.equal(a.v.v[0].role, s.v); assert.equal(a.v.v[0].b, 5);
}));
test('čekaná: hra jednoho hráče se ověří na serveru', () => svet(async (hrac, m) => {
  const a = await hrac(7), q = await a.s.timeout(3000).emitWithAck('solo', 'parohy'), s = HRY.parohy.create(q.seed); for (let i = 0; i < 20; i++) { const x = [i, i % 4]; if (HRY.parohy.input(s, x)) a.s.emit('soloin', q.id, [x]); }
  const r = verifyPayload(T, 'ckres', await a.s.timeout(3000).emitWithAck('solokonec', q.id)); assert.equal(r.s, HRY.parohy.score(s)); assert.equal(r.u, a.u); const p = await a.s.timeout(3000).emitWithAck('solo', 'holub'); assert.equal(await a.s.timeout(3000).emitWithAck('solokonec', p.id), null, 'nula se neukládá');
}));
