// Barvář: proveď psa jedním tahem přes celou plochu od nástřelu po kus, značky ve správném pořadí.
import { rng, int, num } from './rng.js';

export const PLOCHY = [5, 6, 7], LIMIT = 300000;
const sousedi = (i, n) => { const x = i % n, y = (i / n) | 0, o = []; if (x) o.push(i - 1); if (x < n - 1) o.push(i + 1); if (y) o.push(i - n); if (y < n - 1) o.push(i + n); return o; };
export function plocha(r, n) {
  let p = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) p.push(y * n + (y % 2 ? n - 1 - x : x));
  for (let k = 0; k < n * n * 14; k++) {            // „backbite“: náhodná cesta přes všechna pole
    if (r() < 0.5) p.reverse();
    const s = sousedi(p[0], n).filter(c => c !== p[1]);
    const c = s[int(r, s.length)], j = p.indexOf(c);
    p = [...p.slice(0, j).reverse(), ...p.slice(j)];
  }
  const m = n + (n > 5 ? 1 : 0), cisla = {};
  for (let k = 0; k < m; k++) {
    const mezi = (n * n - 1) / (m - 1);
    const idx = k === 0 ? 0 : k === m - 1 ? n * n - 1 : Math.round(k * mezi + (r() - 0.5) * mezi * 0.7);
    cisla[p[idx]] = k + 1;
  }
  const poradi = new Map(p.map((c, i) => [c, i])), zdi = [];
  for (let k = 0; k < n * 9 && zdi.length < n + 1; k++) {
    const a = int(r, n * n), s = sousedi(a, n), b = s[int(r, s.length)];
    if (Math.abs(poradi.get(a) - poradi.get(b)) === 1) continue;
    const z = Math.min(a, b) + '-' + Math.max(a, b);
    if (!zdi.includes(z)) zdi.push(z);
  }
  return { n, cisla, m, zdi, res: p };
}
/** smí se z pole a na pole b? (soused, bez houštiny mezi nimi) */
export const muze = (pl, a, b) => sousedi(a, pl.n).includes(b) && !pl.zdi.includes(Math.min(a, b) + '-' + Math.max(a, b));
export function hotovo(pl, c) {
  if (!Array.isArray(c) || c.length !== pl.n * pl.n || new Set(c).size !== c.length) return false;
  let k = 1;
  for (let i = 0; i < c.length; i++) {
    if (!Number.isInteger(c[i]) || (i && !muze(pl, c[i - 1], c[i]))) return false;
    const z = pl.cisla[c[i]];
    if (z) { if (z !== k) return false; k++; }
  }
  return k === pl.m + 1 && pl.cisla[c[0]] === 1 && pl.cisla[c[c.length - 1]] === pl.m;
}
const ZAKLAD = [300, 500, 800], PAR = [45000, 80000, 130000];
export const barvar = {
  id: 'barvar', limit: LIMIT,
  create(seed) { const r = rng(seed); return { seed, p: PLOCHY.map(n => plocha(r, n)), k: 0, od: 0, s: 0, t: 0 }; },
  input(s, a) {
    const [t, k, cesta] = a;
    if (!num(t, s.t, LIMIT) || k !== s.k || k > 2 || typeof cesta !== 'string' || cesta.length > 160) return null;
    const c = cesta.split(',').map(v => parseInt(v, 36));
    if (!hotovo(s.p[k], c)) return null;
    const b = Math.round(ZAKLAD[k] * (1 - 0.65 * Math.min(1, (t - s.od) / (PAR[k] * 1.6))));
    s.s += b; s.k++; s.od = t; s.t = t;
    return { k, b };
  },
  score: s => s.s,
  progress: s => s.k / 3,
  done: (s, t) => s.k >= 3 || t >= LIMIT,
};
