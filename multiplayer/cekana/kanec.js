// Běžící kanec: terč přejíždí průsek, 5 pomalých a 5 rychlých přeběhů, na každý jedna rána.
import { rng, num } from './rng.js';

export const KRUH = 8.2, LET = 85, X0 = 130, X1 = 870, Y = 760;
export function behy(seed) {
  const r = rng(seed), out = [];
  let t = 2200;
  for (let i = 0; i < 10; i++) {
    const d = i < 5 ? 4600 - i * 180 : 2700 - (i - 5) * 120;
    out.push({ t, d, z: i % 2 ? -1 : 1, f: r() * 6.28, h: 5 + r() * 5 });
    t += d + 1700 + (i === 4 ? 900 : 0);
  }
  return out;
}
/** střed zásahové zóny terče v čase t */
export function terc(b, t) {
  const f = (t - b.t) / b.d;
  if (f < 0 || f > 1) return null;
  const x = b.z > 0 ? X0 + (X1 - X0) * f : X1 - (X1 - X0) * f;
  return { x, y: Y + Math.sin(f * 15 + b.f) * b.h, z: b.z, f };
}
const konec = bs => bs[9].t + bs[9].d + 900;
export const kanec = {
  id: 'kanec', limit: 60000,
  create(seed) { const b = behy(seed); return { seed, b, ran: {}, z: [], s: 0, t: 0, end: konec(b) }; },
  beh(s, t) { return s.b.findIndex(b => t >= b.t && t <= b.t + b.d); },
  input(s, a) {
    const [t, x, y] = a;
    if (!num(t, s.t, 60000) || !num(x, -200, 1200) || !num(y, 0, 1600)) return null;
    const i = this.beh(s, t);
    if (i < 0 || s.ran[i]) return null;
    s.t = t; s.ran[i] = 1;
    const b = s.b[i], p = terc(b, Math.min(t + LET, b.t + b.d));
    const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    const k = Math.max(0, 10 - Math.floor(d / KRUH));
    s.s += k;
    const h = { i, dx: dx * b.z, dy, k };
    s.z.push(h);
    return h;
  },
  score: s => s.s,
  progress: (s, t) => Math.min(1, t / s.end),
  done: (s, t) => t >= s.end,
};
