// Paroží: spojuj stejné jeleny, každé spojení přidá výsady. Online na 3 minuty.
import { rng, num } from './rng.js';
export const JELENI = ['', 'špičák', 'vidlák', 'šesterák', 'osmerák', 'desaterák', 'dvanácterák', 'čtrnácterák', 'šestnácterák', 'osmnácterák', 'dvacaterák', 'dvaadvacaterák', 'čtyřiadvacaterák'];
export const LIMIT = 180000;
function rada(l) {
  const a = l.filter(Boolean), o = [], sp = []; let b = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === a[i + 1]) { o.push(a[i] + 1); b += 2 ** (a[i] + 1); sp.push(o.length - 1); i++; } else o.push(a[i]);
  }
  while (o.length < 4) o.push(0);
  return { o, b, sp };
}
export const INDEX = [0, 1, 2, 3].map(d => [0, 1, 2, 3].map(k => [0, 1, 2, 3].map(i => d === 0 ? k * 4 + i : d === 1 ? k * 4 + 3 - i : d === 2 ? i * 4 + k : (3 - i) * 4 + k)));
export function tah(g, d) {      // 0 vlevo, 1 vpravo, 2 nahoru, 3 dolů
  const n = Array(16).fill(0); let b = 0; const sp = [];
  for (const ix of INDEX[d]) { const v = rada(ix.map(i => g[i])); v.o.forEach((x, i) => { n[ix[i]] = x; }); b += v.b; v.sp.forEach(i => sp.push(ix[i])); }
  return { n, b, sp, zmena: n.some((v, i) => v !== g[i]) };
}
export const parohy = {
  id: 'parohy', limit: LIMIT,
  create(seed) { const s = { seed, r: rng(seed), g: Array(16).fill(0), s: 0, t: 0, n: 0, konec: false }; this.pridej(s); this.pridej(s); return s; },
  pridej(s) {
    const v = []; s.g.forEach((x, i) => { if (!x) v.push(i); });
    if (!v.length) return -1;
    const i = v[Math.floor(s.r() * v.length)]; s.g[i] = s.r() < 0.9 ? 1 : 2; return i;
  },
  input(s, a) {
    const [t, d] = a;
    if (s.konec || !num(t, s.t, 1e8) || ![0, 1, 2, 3].includes(d)) return null;
    const v = tah(s.g, d);
    if (!v.zmena) return null;
    const pred = s.g;
    s.t = t; s.n++; s.g = v.n; s.s += v.b;
    const nova = this.pridej(s);
    s.konec = ![0, 1, 2, 3].some(k => tah(s.g, k).zmena);
    return { pred, d, b: v.b, sp: v.sp, nova };
  },
  score: s => s.s,
  progress: (s, t) => Math.min(1, t / LIMIT),
  done: (s, t, solo) => s.konec || (!solo && t >= LIMIT),
};
