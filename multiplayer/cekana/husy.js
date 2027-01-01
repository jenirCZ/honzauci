// Liška a husy: 33 polí. Husy jdou dopředu a do stran, liška všemi směry a přeskakuje.
import { num } from './rng.js';
export const POLE = [];
for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if ((x > 1 && x < 5) || (y > 1 && y < 5)) POLE.push([x, y]);
const ID = new Map(POLE.map(([x, y], i) => [y * 7 + x, i]));
const at = (x, y) => x < 0 || y < 0 || x > 6 || y > 6 ? undefined : ID.get(y * 7 + x);
const SMERY = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
export const SOUSEDI = POLE.map(([x, y]) => SMERY.filter(([a, b]) => !(a && b) || (x + y) % 2 === 0).map(([a, b]) => ({ k: at(x + a, y + b), za: at(x + 2 * a, y + 2 * b), dy: b })).filter(s => s.k !== undefined));
export const HUS = 13, MIN_HUS = 5;            // pod 5 hus už lišku nezavřou
export const SETMENI = 80, LOV = 3;            // po 80 tazích se setmí: liška vyhraje, když má aspoň 3 husy
export function zaklad() { const b = Array(33).fill(0); for (let i = 0; i < HUS; i++) b[i] = 1; b[28] = 2; return b; }
export const kde = b => b.indexOf(2);
/** tahy strany: seznam cest [odkud, kam, kam…] */
export function tahy(b, liska) {
  const out = [];
  if (!liska) { for (let i = 0; i < 33; i++) if (b[i] === 1) for (const s of SOUSEDI[i]) if (s.dy >= 0 && !b[s.k]) out.push([i, s.k]); return out; }
  const f = kde(b);
  for (const s of SOUSEDI[f]) if (!b[s.k]) out.push([f, s.k]);
  const skok = (b2, c) => { const p = c[c.length - 1]; for (const s of SOUSEDI[p]) if (b2[s.k] === 1 && s.za !== undefined && !b2[s.za]) { const n = [...b2]; n[p] = 0; n[s.k] = 0; n[s.za] = 2; const d = [...c, s.za]; out.push(d); skok(n, d); } };
  skok(b, [f]);
  return out;
}
export const jeSkok = c => { const a = POLE[c[0]], d = POLE[c[1]]; return Math.max(Math.abs(a[0] - d[0]), Math.abs(a[1] - d[1])) === 2; };
export const mezi = (a, d) => at((POLE[a][0] + POLE[d][0]) / 2, (POLE[a][1] + POLE[d][1]) / 2);
export function proved(b, c) {
  const n = [...b], k = n[c[0]], sk = jeSkok(c); n[c[0]] = 0;
  if (sk) for (let i = 1; i < c.length; i++) n[mezi(c[i - 1], c[i])] = 0;
  n[c[c.length - 1]] = k; return n;
}
export const pocet = b => b.reduce((s, v) => s + (v === 1), 0);
export function vitez(b, naTahuLiska) {        // 2 liška, 1 husy, 0 nikdo
  if (pocet(b) < MIN_HUS) return 2;
  if (!tahy(b, naTahuLiska).length) return naTahuLiska ? 1 : 2;
  return 0;
}
/* ---------- soupeř z telefonu ---------- */
function hodnota(b) {
  const f = kde(b), h = pocet(b); let vol = 0;
  for (const s of SOUSEDI[f]) { if (!b[s.k]) vol += 1; else if (b[s.k] === 1 && s.za !== undefined && !b[s.za]) vol += 3; }
  const seen = new Set([f]), q = [f]; while (q.length) for (const s of SOUSEDI[q.pop()]) if (!b[s.k] && !seen.has(s.k)) { seen.add(s.k); q.push(s.k); }
  let sila = 0, risk = 0;
  for (let i = 0; i < 33; i++) if (b[i] === 1) { sila += POLE[i][1]; for (const s of SOUSEDI[i]) if (s.dy > 0 && b[s.k] === 1) risk -= 0.6; }
  return (HUS - h) * 40 + vol * 3 + seen.size * 2.2 - sila * 0.9 + risk - POLE[f][1] * 1.2;   // vyšší = lepší pro lišku
}
export function nejlepsi(b, liska, hloubka, r = Math.random) {
  const hra = (b, l, d, a, z) => {
    const v = vitez(b, l); if (v) return v === 2 ? 9000 + d : -9000 - d;
    if (!d) return hodnota(b);
    const m = tahy(b, l); if (l) m.sort((p, q) => q.length - p.length || jeSkok(q) - jeSkok(p));
    let best = l ? -1e9 : 1e9;
    for (const c of m) { const h = hra(proved(b, c), !l, d - 1, a, z); if (l) { best = Math.max(best, h); a = Math.max(a, h); } else { best = Math.min(best, h); z = Math.min(z, h); } if (a >= z) break; }
    return best;
  };
  let best = null, bh = liska ? -1e9 : 1e9;
  for (const c of tahy(b, liska)) { const h = hra(proved(b, c), !liska, hloubka - 1, -1e9, 1e9) + (r() - 0.5) * 1.5; if (!best || (liska ? h > bh : h < bh)) { bh = h; best = c; } }
  return best;
}
export const TAH_MS = 60000;
export const husy = {
  id: 'husy', limit: 45 * 60000, spolecna: true,
  create(seed) { return { seed, b: zaklad(), l: false, n: 0, v: 0, last: null, t: 0, tah: 0 }; },   // začínají husy
  /** vstup [t, role (1 husy, 2 liška), cesta…] */
  input(s, a) {
    const [t, role, ...c] = a;
    if (s.v || !num(t, s.t, this.limit) || role !== (s.l ? 2 : 1) || c.length < 2 || c.length > 14) return null;
    const j = JSON.stringify(c);
    if (!tahy(s.b, s.l).some(m => JSON.stringify(m) === j)) return null;
    s.b = proved(s.b, c); s.l = !s.l; s.n++; s.last = c; s.t = t; s.tah = t;
    s.v = vitez(s.b, s.l) || (s.n >= SETMENI ? (HUS - pocet(s.b) >= LOV ? 2 : 1) : 0);
    return { c };
  },
  vzdej(s, role) { if (!s.v) s.v = role === 1 ? 2 : 1; },
  score: s => HUS - pocet(s.b),
  progress: s => Math.min(1, s.n / SETMENI),
  done: s => !!s.v,
};
