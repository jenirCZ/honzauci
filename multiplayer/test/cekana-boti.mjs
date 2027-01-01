// Zkušební střelci pro ladění obtížnosti a testy: reagují se zpožděním člověka a míří s chybou prstu. um 0 = začátečník, 1 = zkušený.
import { HRY } from '../cekana/hry.js';
import { ZBR, UH, TIK } from '../cekana/strelba.js';
import { predsad, zly, vychozi } from '../cekana/mireni.js';
import { rng } from '../cekana/rng.js';
/** kolik stupňů je na displeji pět bodů, tedy běžná nepřesnost prstu */
const PRST = { kachny: .46, trap: .49, skeet: .64, bazanti: .51, nahanka: .37, plechy: .3, bezici: .094, stovka: .045, noc: .106 }, ZAB = { kachny: 36, trap: 38, skeet: 50, bazanti: 40, nahanka: 29, plechy: 23, bezici: 5.8, stovka: 2.4, noc: 6.6 };
export function hraj(id, seed, um = .6, kdy) {
  const G = HRY[id], Z = ZBR[G.zbran], s = G.create(seed), r = rng(seed * 31 + 7), ga = () => (r() + r() + r() + r() - 2) * .87, vst = []; let a = 0, b = 0, cil = null, cek = 0, ch = 0, zna = {};
  while (!G.done(s)) {
    if (kdy?.(s) === false) break; G.krok(s); const v = s.c.filter(c => !c.byl && !c.mimo && !(c.ot < .5) && (zna[c.id] ??= zly(c) ? r() < (1 - um) * .1 : 1)); if (cil && !v.includes(cil)) { cil = null; cek = Math.max(cek, 8); }
    if (!cil && v.length) { cil = v.map(c => { const q = predsad(id, s, c); return [Math.hypot(q.a - a, q.b - b), c]; }).sort((x, y) => x[0] - y[0])[0][1]; cek = Math.round((.34 - um * .1) / .016); ch = ga() * (.34 - um * .26); }
    if (!cil) { const w = vychozi(s); if (w) { a += (w[0] - a) * .06; b += (w[1] - b) * .06; } } if (!cil || s.nab > 0) continue; const q = predsad(id, s, cil), n = { ...cil, vx: 0, vy: 0, vz: 0 }, q0 = predsad(id, s, n), A = q.a + (q.a - q0.a) * ch, B = q.b + (q.b - q0.b) * ch, k = .07 + um * .09, mx = ZAB[id] * Math.PI / 180 * .016 * (1.3 + um * 1.9);      // za vteřinu otočí zbraň o jeden až tři záběry
    if (cek-- > 0) continue; const da = A - a, db = B - b, d = Math.hypot(da, db), kr = Math.min(1, Math.max(k, mx / (d || 1)) , mx * 1.6 / (d || 1)); a += da * kr; b += db * kr; if (d * (1 - kr) > PRST[id] * .03 || s.cyk > 0 || s.naboje <= 0) { if (s.naboje <= 0 && !s.nab && id !== 'bezici') { const i = [s.n * TIK, 'r']; if (G.input(s, i)) vst.push(i); } continue; }
    const uh = id === 'bezici' && Math.abs(cil.x) > 4.5; if (uh) continue; const po = predsad(id, s, { ...cil, x: cil.x + (cil.vx || 0) * .016, y: cil.y + (cil.vy || 0) * .016, z: cil.z + (cil.vz || 0) * .016 }), w = Math.hypot(po.a - q.a, po.b - q.b) / .016, zp = w * (.085 - um * .06) * ga(), e = PRST[id] * (id === 'stovka' ? [.5, .8, 1.15, 1.6, 1.6][s.p] : 1) * Math.PI / 180 * (1.25 - um * .75), i = [s.n * TIK, 's', Math.round((a + ga() * e + zp * Math.sign(po.a - q.a)) * UH) + 0, Math.round((b + ga() * e) * UH) + 0]; if (G.input(s, i)) vst.push(i); cek = Math.round((.3 - um * .12) / .016); ch = ga() * (.34 - um * .26);
  }
  return { s, vst, body: G.score(s) };
}
