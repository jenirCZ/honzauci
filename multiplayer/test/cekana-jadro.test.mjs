import test from 'node:test';
import assert from 'node:assert/strict';
import { HRY } from '../cekana/hry.js';
import { poloha, zpozdeni } from '../cekana/holub.js';
import { terc, LET } from '../cekana/kanec.js';
import { hotovo } from '../cekana/barvar.js';
import { vyska, TIK } from '../cekana/vabnicka.js';
import { OTAZKY } from '../cekana/otazky.js';
import { smi, ZVER } from '../cekana/zver-data.js';
import { nejlepsi } from '../cekana/husy.js';
import { Hon } from '../cekana/hon.js';
import { rng } from '../cekana/rng.js';

test('holub: 18 terčů, zůstávají ve světě a dají se trefit', () => {
  for (let seed = 1; seed < 200; seed++) {
    const s = HRY.holub.create(seed); let n = 0;
    for (const v of s.v) v.c.forEach((c, k) => {
      const t = c.t + c.d * (k ? 0.62 : 0.36), p0 = poloha(c, t), p = poloha(c, t + zpozdeni(p0.f)); n++;
      assert.ok(p.x > 0 && p.x < 1000 && p.y > 150 && p.y < 1150, `seed ${seed} ${JSON.stringify(p)}`);
    });
    assert.equal(n, 18);
  }
  const s = HRY.holub.create(7), v = s.v[0].c[0], t = v.t + 800, p = poloha(v, t + zpozdeni(poloha(v, t).f));
  assert.equal(HRY.holub.input(s, [t, p.x, p.y]).hits.length, 1);
  assert.equal(HRY.holub.input(s, [t - 50, p.x, p.y]), null, 'čas nesmí couvat');
});
test('kanec: přesná rána je desítka, druhá na stejný přeběh neplatí', () => {
  const s = HRY.kanec.create(3);
  for (const b of s.b) {
    const t = b.t + b.d / 2, p = terc(b, t + LET);
    assert.equal(HRY.kanec.input(s, [t, p.x, p.y]).k, 10);
    assert.equal(HRY.kanec.input(s, [t + 5, p.x, p.y]), null);
  }
  assert.equal(HRY.kanec.score(s), 100); assert.ok(s.end < 60000);
});
test('posed: doby lovu a noční pravidlo', () => {
  assert.ok(smi('srnec', 501, false).ok); assert.ok(!smi('srnec', 430, false).ok); assert.ok(!smi('srnec', 801, true).ok);
  assert.ok(smi('kanec', 320, true).ok); assert.ok(smi('liska', 115, true).ok); assert.ok(!smi('liska', 401, true).ok);
  assert.ok(smi('jelen', 131, false).ok); assert.ok(!smi('jelen', 201, false).ok); assert.ok(!smi('vlk', 801, false).ok);
  for (const z of Object.values(ZVER)) assert.ok(z.doba || z.proc);
});
for (const id of ['posed', 'stopa', 'zkouska']) test(id + ': správné odpovědi projdou celou hrou, propadlé okno hru posune', () => {
  for (let seed = 1; seed < 60; seed++) {
    const G = HRY[id], s = G.create(seed); let t = 0;
    while (s.i < s.u.length) { t = s.at + 400; const e = G.input(s, [t, s.i, s.u[s.i].ok]); assert.ok(e && e.ok); }
    assert.ok(G.done(s, t + 9000)); assert.equal(s.ok, s.u.length);
    const z = G.create(seed); assert.ok(G.done(z, 1e7)); assert.ok(G.limit >= z.at, `${id} limit ${G.limit} < ${z.at}`);
    for (const u of s.u) assert.ok(u.ok >= 0);
  }
});
test('barvar: každé zadání má řešení a chybná cesta neprojde', () => {
  for (let seed = 1; seed < 80; seed++) {
    const s = HRY.barvar.create(seed);
    s.p.forEach((p, k) => {
      assert.ok(hotovo(p, p.res)); assert.ok(!hotovo(p, [...p.res].reverse()));
      assert.ok(HRY.barvar.input(s, [k * 5000 + 9000, k, p.res.map(i => i.toString(36)).join()]));
    });
    assert.ok(HRY.barvar.done(s, 1));
  }
});
test('parohy: stejné tahy dají stejnou mřížku', () => {
  const a = HRY.parohy.create(5), b = HRY.parohy.create(5), r = rng(1);
  for (let i = 0; i < 400; i++) { const m = [i * 100, Math.floor(r() * 4)]; HRY.parohy.input(a, m); HRY.parohy.input(b, m); }
  assert.deepEqual(a.g, b.g); assert.ok(a.s > 0);
});
test('vabnicka: přesný hlas má 1000 bodů, ticho nula, stálý tón málo', () => {
  for (let seed = 1; seed < 20; seed++) {
    const G = HRY.vabnicka;
    const hraj = f => {
      const s = G.create(seed);
      for (let k = 0; k < s.kr.konec; k += 5) G.input(s, [k * TIK + 500, k, ...[0, 1, 2, 3, 4].map(i => f(s, k + i))]);
      return G.score(s);
    };
    assert.equal(hraj((s, k) => Math.round(vyska(s.kr, k))), 1000); assert.equal(hraj(() => -1), 0);
    const staly = hraj(() => 50); assert.ok(staly < 400, String(staly));
    const s = G.create(seed); assert.ok(s.kr.konec * TIK < G.limit, String(s.kr.konec));
  }
});
test('otazky: čtyři různé odpovědi, žádná otázka dvakrát', () => {
  const v = new Set();
  for (const q of OTAZKY) {
    assert.ok(q.length >= 6, q[1]); assert.equal(new Set(q.slice(2, 6)).size, 4, q[1]);
    const k = q[1] + (q[6] || ''); assert.ok(!v.has(k), k); v.add(k);
  }
});
test('hon: leč pro tři, výřad a body; liška a husy pro dva', () => {
  const h = new Hon('1234'); let now = 1000;
  for (const u of ['a', 'b', 'c']) h.prijd(u, u, now);
  assert.equal(h.host, 'a'); assert.equal(h.msg('b', { t: 'start' }, now), null);
  h.msg('a', { t: 'hra', id: 'zkouska' }, now); assert.equal(h.msg('a', { t: 'start' }, now), 'v');
  const s = HRY.zkouska.create(h.seed);
  while (s.i < 10) {
    const i = [s.at + 1000, s.i, s.u[s.i].ok]; assert.ok(HRY.zkouska.input(s, i));
    now = h.at + i[0]; h.msg('a', { t: 'in', a: [i] }, now); if (i[1] < 5) h.msg('b', { t: 'in', a: [i] }, now);
  }
  assert.equal(h.msg('c', { t: 'in', a: [[1e9, 0, 0]] }, now), null, 'budoucí čas neprojde');
  assert.ok(!h.maKonec(now)); now += 400000; assert.equal(h.msg(null, { t: 'uzavri' }, now), 'v');
  assert.deepEqual(h.vysledky.map(x => [x.uid, x.misto, x.b]), [['a', 1, 5], ['b', 2, 3], ['c', 3, 0]]);
  h.msg('a', { t: 'hra', id: 'husy' }, now); h.msg('a', { t: 'start' }, now);
  const kdo = {}; for (const [u, r] of Object.entries(h.role)) kdo[r] = u;
  for (let k = 0; k < 90 && !h.maKonec(now); k++) {
    now += 5000; const r = h.spol.l ? 2 : 1, c = nejlepsi(h.spol.b, h.spol.l, 1), i = { t: 'in', a: [[now - h.at, r, ...c]] };
    assert.equal(h.msg(kdo[3 - r], i, now), null, 'cizí tah neprojde'); assert.ok(h.msg(kdo[r], i, now)?.tah);
  }
  assert.ok(h.maKonec(now)); h.msg(null, { t: 'uzavri' }, now); assert.equal(h.vysledky[0].b, 5);
});

test('kdo odejde z rozehrané lišky a hus, prohraje a ve výřadu mu zůstane jméno', () => {
  const h = new Hon('1234'); h.prijd('a', 'Anča', 0); h.prijd('b', 'Béďa', 0); h.msg('a', { t: 'hra', id: 'husy' }, 1); h.msg('a', { t: 'start' }, 2);
  assert.equal(h.stav, 'hra'); h.odejdi('b', 9000); if (h.maKonec(9001)) h.uzavri(9001);
  assert.equal(h.stav, 'vyrad'); const p = h.pohled(9002);
  assert.deepEqual(p.v.map(x => [x.nick, x.misto]), [['Anča', 1], ['Béďa', 2]]); assert.equal(p.lidi.length, 1);
});
