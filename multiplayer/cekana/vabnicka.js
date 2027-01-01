// Vábnička: veď prst po křivce hlasu. Vzorky po 100 ms, výška 0–100, ticho −1.
import { rng, num, shuffle } from './rng.js';
export const TIK = 100;
export const HLASY = {
  jelen: { n: 'Troubení jelena', z: 'jelen' },
  srna: { n: 'Pískání srny', z: 'srnec' },
  mys: { n: 'Myškování na lišku', z: 'liska' },
  kanec: { n: 'Chrochtání černé', z: 'kanec' },
};
const hlad = f => f * f * (3 - 2 * f);
export function krivka(seed) {
  const r = rng(seed), casti = []; let t = 30;
  for (const h of shuffle(r, Object.keys(HLASY))) {
    const od = t, tony = [];
    const ton = (d, body) => { tony.push({ t, d, b: body }); t += d; };
    if (h === 'jelen') for (let k = 0; k < 3; k++) { const v = 20 + r() * 12; ton(32 + Math.floor(r() * 8), [v, v + 22 + r() * 10, 66 + r() * 18, 58, 30 + r() * 14]); t += 10; }
    if (h === 'srna') for (let k = 0; k < 7; k++) { const v = 52 + r() * 22; ton(9 + Math.floor(r() * 4), [v, v + 18, v - 6]); t += 7 + Math.floor(r() * 3); }
    if (h === 'mys') for (let k = 0; k < 5; k++) { const v = 60 + r() * 20; ton(16, [v, v + 14, v - 4, v + 12, v]); t += 8; }
    if (h === 'kanec') for (let k = 0; k < 6; k++) { const v = 16 + r() * 16; ton(12 + Math.floor(r() * 5), [v, v + 12, v - 4]); t += 7; }
    casti.push({ h, od, do: t, tony });
    t += 16;
  }
  return { casti, konec: t };
}
/** cílová výška v tiku k, nebo −1 (ticho) */
export function vyska(kr, k) {
  for (const c of kr.casti) {
    if (k < c.od || k >= c.do) continue;
    for (const n of c.tony) if (k >= n.t && k < n.t + n.d) {
      const f = (k - n.t) / n.d * (n.b.length - 1), i = Math.min(n.b.length - 2, Math.floor(f));
      return n.b[i] + (n.b[i + 1] - n.b[i]) * hlad(f - i);
    }
  }
  return -1;
}
export const vabnicka = {
  id: 'vabnicka', limit: 90000,
  create(seed) {
    const kr = krivka(seed); let max = 0;
    for (let k = 0; k < kr.konec; k++) if (vyska(kr, k) >= 0) max += 10;
    return { seed, kr, max, b: 0, k: 0, c: kr.casti.map(() => [0, 0]), t: 0 };
  },
  input(s, a) {
    const k0 = a[1];
    if (!num(a[0], 0, 1e6) || !Number.isInteger(k0) || k0 < s.k || a.length > 32) return null;
    let b = 0;
    for (let i = 2; i < a.length; i++) {
      const k = k0 + i - 2, v = a[i];
      if (k >= s.kr.konec || !num(v, -1, 100) || k * TIK > a[0] + 400) break;
      const c = vyska(s.kr, k), d = Math.abs(c - v), cast = s.kr.casti.findIndex(q => k >= q.od && k < q.do);
      const z = c < 0 ? (v >= 0 && cast >= 0 ? -2 : 0) : v < 0 ? 0 : d < 7 ? 10 : d < 13 ? 7 : d < 20 ? 3 : 0;
      b += z; if (cast >= 0) { s.c[cast][0] += z; if (c >= 0) s.c[cast][1] += 10; }
      s.k = k + 1;
    }
    s.t = a[0]; s.b = Math.max(0, s.b + b);
    return { b };
  },
  score: s => Math.round(1000 * s.b / s.max),
  progress: (s, t) => Math.min(1, t / (s.kr.konec * TIK)),
  done: (s, t) => t >= s.kr.konec * TIK + 500,
};
