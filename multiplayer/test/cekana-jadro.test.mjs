import test from 'node:test';
import assert from 'node:assert/strict';
import { HRY, PORADI } from '../cekana/hry.js';
import { ZBR, UH, TIK, sprcha } from '../cekana/strelba.js';
import { predsad, zly } from '../cekana/mireni.js';
import { KMENY } from '../cekana/lov.js';
import { Hon } from '../cekana/hon.js';
import { hraj } from './cekana-boti.mjs';

const konec = G => Math.ceil(G.limit / TIK) * TIK, bez = s => { const o = { ...s }; delete o.r; delete o.ev; return JSON.stringify(o); };
/** počká, až podmínka najde cíl, a vrátí ho */
const pockej = (G, s, f) => { while (!G.done(s)) { G.krok(s); const c = s.c.find(f); if (c) return c; } return null; };
const pal = (G, s, q) => G.input(s, [s.n * TIK, 's', Math.round(q.a * UH), Math.round(q.b * UH)]);
const dolet = (G, s) => { for (let i = 0; i < 40 && s.k.length; i++) G.krok(s); };

test('devět disciplín, každá skončí v limitu a bez ran má nulu', () => {
  assert.equal(PORADI.length, 9);
  for (const id of PORADI) for (let seed = 1; seed < 12; seed++) { const G = HRY[id], s = G.create(seed); let n = 0; while (!G.done(s)) { G.krok(s); n++; assert.ok(s.c.length < 30, id); for (const c of s.c) assert.ok(Number.isFinite(c.x + c.y + c.z), id); } assert.equal(n * TIK, konec(G), id); assert.equal(G.score(s), 0, id); assert.ok(s.id > 12 || id === 'plechy', `${id}: málo cílů ${s.id}`); if (G.terce) assert.ok(s.zn.length === s.celk && s.zn.every(z => z === 2), `${id}: značky ${s.zn.length}/${s.celk}`); }
});
for (const id of ['kachny', 'trap', 'bezici', 'bazanti', 'nahanka', 'skeet', 'noc', 'plechy', 'stovka']) test(id + ': server přehraje rány a dojde ke stejnému výsledku', () => {
  const G = HRY[id];
  for (let k = 1; k < 9; k++) { const h = hraj(id, k * 53, k / 9), a = G.create(k * 53); assert.ok(h.vst.length > 10, id); for (const i of h.vst) assert.ok(G.input(a, JSON.parse(JSON.stringify(i))), `${id} vstup ${i}`); G.input(a, [konec(G)]); assert.ok(G.done(a)); assert.equal(bez(a), bez(h.s)); assert.equal(G.score(a), h.body); assert.ok(a.hit > 0); }
});
test('zkušený střelec má víc než začátečník', () => { for (const id of PORADI) { const p = um => { let b = 0; for (let i = 1; i < 30; i++) b += hraj(id, i * 7, um).body; return b; }; assert.ok(p(1) > p(.1) * 1.08, `${id}: ${p(1)} ${p(.1)}`); } });
test('chybné vstupy neprojdou', () => {
  const G = HRY.trap, s = G.create(4); G.advance(s, 3200); const t = s.n * TIK;
  for (const i of [[t - TIK, 's', 0, 0], [t + 1, 's', 0, 0], [t, 's', .5, 0], [t, 's', 99999, 0], [t, 's', 0, NaN], [t, 's'], [t, 'q'], [t, 's', 0, 0, 0], ['0', 's', 0, 0], [G.limit + TIK], [NaN], []]) assert.equal(G.input(s, i), null, JSON.stringify(i));
  assert.ok(G.input(s, [t, 's', 0, 900])); assert.equal(G.input(s, [t, 's', 0, 900]), null, 'hned druhá rána nejde'); assert.ok(G.input(s, [t + 20 * TIK, 's', 0, 900])); assert.equal(G.input(s, [t + 60 * TIK, 's', 0, 900]), null, 'prázdná zbraň nestřílí'); assert.equal(s.ran, 2);
});
test('broky trefí jen v kruhu, kulka klesá a rána se počítá jednou', () => {
  const G = HRY.trap, s = G.create(9), c = pockej(G, s, c => c.t > 30), q = predsad('trap', s, c), kr = Math.atan(sprcha(q.p) / q.p);
  const v = structuredClone({ ...s, r: null }); v.r = s.r; assert.ok(pal(G, v, { a: q.a + kr * 1.6, b: q.b })); dolet(G, v); assert.equal(v.hit, 0, 'mimo kruh');
  assert.ok(pal(G, s, q)); dolet(G, s); assert.equal(s.hit, 1); assert.ok(s.b >= 10 && s.b <= 13); assert.equal(s.zn[c.zn], 1);
  const K = HRY.stovka, t = K.create(3), d = pockej(K, t, c => c.ot >= 1); t.vitr = 0; pal(K, t, predsad('stovka', t, d)); const ev = []; for (let i = 0; i < 30; i++) { K.krok(t); ev.push(...t.ev.splice(0)); } const z = ev.find(e => e.k === 'zasah'); assert.equal(z.kruh, 10); assert.equal(t.hit, 1);
});
test('hájená zvěř bere body a ruší řadu', () => {
  for (const [id, f] of [['kachny', 25], ['bazanti', 15], ['nahanka', 30], ['noc', 30]]) { let n = 0; for (let seed = 1; seed < 30 && n < 5; seed++) { const G = HRY[id], s = G.create(seed), c = pockej(G, s, c => zly(c) && Math.abs(c.x) < 6 && c.z > 3); if (!c || s.nab) continue; s.b = 100; s.rada = 7; pal(G, s, predsad(id, s, c)); const ev = []; for (let i = 0; i < 20; i++) { G.krok(s); ev.push(...s.ev.splice(0)); } const t = ev.find(e => e.k === 'trest'); if (!t) continue; n++; assert.equal(t.b, f, id); assert.ok(t.proc.length > 4); assert.ok(s.b <= 100 - f + 60); } assert.ok(n >= 3, `${id}: jen ${n}`); }
});
test('kmen kulku zastaví', () => {
  const G = HRY.nahanka, s = G.create(1); let c = null; while (!c && !G.done(s)) { G.krok(s); c = s.c.find(c => KMENY.some(([x, z, r]) => z < c.z - .5 && !c.utok && Math.abs((c.x + .3 * c.sm) * z / c.z - x) < r * .3)); } const b = s.b; assert.ok(c); pal(G, s, predsad('nahanka', s, c)); const ev = []; for (let i = 0; i < 12; i++) { G.krok(s); ev.push(...s.ev.splice(0)); } assert.ok(ev.some(e => e.k === 'kmen')); assert.equal(s.b, b);
});
test('zhasnutý displej zastaví svět', () => { const G = HRY.nahanka, s = G.create(5); G.advance(s, 9600); assert.ok(G.input(s, [9600, 'z', 1])); const p = s.c.map(c => c.x).join(); G.advance(s, 20000); assert.equal(s.c.map(c => c.x).join(), p); assert.equal(G.input(s, [20000, 's', 0, 0]), null); assert.ok(G.input(s, [20000, 'z', 0])); G.advance(s, 21600); assert.notEqual(s.c.map(c => c.x).join(), p); });
test('hon: body za umístění, remíza, odchod a návrat', () => {
  const h = new Hon('1234'); for (const u of ['a', 'b', 'c']) h.prijd(u, u, 0); assert.ok(h.msg('a', { t: 'start' }, 1000) === 'v'); assert.equal(h.msg('b', { t: 'start' }, 1000), null);
  const G = HRY[h.hra], t0 = h.at, v = hraj(h.hra, h.seed, .9); h.msg('a', { t: 'in', a: v.vst.slice(0, 60) }, t0 + G.limit); h.msg('b', { t: 'in', a: v.vst.slice(0, 20) }, t0 + G.limit); assert.equal(h.msg('c', { t: 'in', a: [[8000, 's', 0, 0]] }, t0 + 3000), null, 'střílet dopředu nejde');
  assert.equal(h.maKonec(t0 + G.limit), false); assert.ok(h.maKonec(t0 + G.limit + 3001)); h.msg(null, { t: 'uzavri' }, t0 + G.limit + 3001); assert.equal(h.stav, 'vyrad'); assert.deepEqual(h.vysledky.map(x => [x.uid, x.misto, x.b]), [['a', 1, 5], ['b', 2, 3], ['c', 3, 0]]); assert.ok(h.vysledky[0].zas > 0);
  h.odejdi('a', 0); assert.equal(h.host, 'b'); for (let i = 0; i < 28; i++) assert.ok(h.prijd('x' + i, 'x', 0)); assert.equal(h.prijd('moc', 'x', 0), false);
});
test('zbraně mají smysluplné hodnoty', () => { for (const Z of Object.values(ZBR)) assert.ok(Z.n > 0 && Z.nab > Z.cyk && Z.v > 300); });
