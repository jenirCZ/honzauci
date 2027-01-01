// Asfaltový holub: svět 1000 × 1500, letící terče, dvě rány na vrh, brokům chvíli trvá, než doletí.
import { rng, num } from './rng.js';

export const VRHU = 14, MEZERA = 3300, START = 1600;

export function vrhy(seed) {
  const r = rng(seed), out = [];
  for (let i = 0; i < VRHU; i++) {
    const t0 = START + i * MEZERA, k = 1 + i * 0.022, dva = i === 5 || i === 8 || i === 11 || i === 13;
    const jeden = (typ, zp) => {
      const z = typ === 0 ? 1 : -1;
      if (typ < 2) return {           // příčný vrh
        t: t0 + zp, d: 2500 / k, x: 500 - z * (470 + r() * 40), y: 1010 - r() * 120,
        vx: z * (400 + r() * 90) * k, vy: -(470 + r() * 110) * k, g: (330 + r() * 60) * k * k, r0: 44, r1: 27,
      };
      return {                        // odletující od střelce
        t: t0 + zp, d: 2400 / k, x: 380 + r() * 240, y: 1120,
        vx: (r() - 0.5) * 360 * k, vy: -(640 + r() * 120) * k, g: (360 + r() * 70) * k * k, r0: 52, r1: 19,
      };
    };
    const typ = Math.floor(r() * 3);
    const c = [jeden(typ, 0)];
    if (dva) c.push(jeden(typ === 2 ? Math.floor(r() * 2) : 1 - typ, 260));
    out.push({ t0, c });
  }
  return out;
}
/** poloha terče v čase t (ms od začátku hry), nebo null */
export function poloha(c, t) {
  const a = (t - c.t) / 1000;
  if (a < 0 || t > c.t + c.d) return null;
  const f = (t - c.t) / c.d;
  return { x: c.x + c.vx * a, y: c.y + c.vy * a + c.g * a * a / 2, r: c.r0 + (c.r1 - c.r0) * f, f };
}
export const zpozdeni = f => 80 + 110 * f;      // ms, než broky doletí

export const holub = {
  id: 'holub', limit: START + VRHU * MEZERA + 400,
  create(seed) { return { seed, v: vrhy(seed), hit: {}, ran: {}, b: 0, serie: 0, max: 0, n: 0, t: 0 }; },
  vrh(t) { const i = Math.floor((t - START) / MEZERA); return i >= 0 && i < VRHU ? i : -1; },
  input(s, a) {
    const [t, x, y] = a;
    if (!num(t, s.t, this.limit) || !num(x, -400, 1400) || !num(y, -900, 1600)) return null;
    const i = this.vrh(t);
    if (i < 0 || (s.ran[i] || 0) >= 2) return null;
    s.t = t;
    const rana = s.ran[i] = (s.ran[i] || 0) + 1;
    const hits = [];
    s.v[i].c.forEach((c, k) => {
      if (s.hit[i + '.' + k]) return;
      const p0 = poloha(c, t); if (!p0) return;
      const p = poloha(c, t + zpozdeni(p0.f)); if (!p) return;
      if (Math.hypot(p.x - x, p.y - y) < 34 + p.r * 0.85) { s.hit[i + '.' + k] = t + zpozdeni(p0.f); hits.push(k); }
    });
    let b = 0;
    for (const _ of hits) { s.serie++; s.n++; b += (rana === 1 ? 10 : 7) + Math.min(5, s.serie - 1); }
    if (!hits.length && rana === 2) s.serie = 0;
    s.b += b; s.max = Math.max(s.max, s.serie);
    return { i, rana, hits, b };
  },
  score: s => s.b,
  progress: (s, t) => Math.max(0, Math.min(1, (t - START) / (VRHU * MEZERA))),
  done(s, t) { return t >= this.limit; },
};
