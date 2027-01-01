// Společný základ her „rozhodni se včas“: posloupnost úkolů, každý má časové okno.
import { num } from './rng.js';
export function proud({ id, limit, ukoly, body, chyba, gap, gapZle, zacatek = 1800, propadne = 0 }) {
  return {
    id, limit,
    create(seed) { const u = ukoly(seed); return { seed, u, i: 0, at: zacatek, s: 0, serie: 0, ok: 0, log: [], t: 0 }; },
    /** posune hru přes úkoly, které hráč nechal propadnout */
    advance(s, t) {
      const out = [];
      while (s.i < s.u.length && t > s.at + s.u[s.i].d) {
        const u = s.u[s.i], dobre = propadne && u.ok === propadne - 1, b = dobre ? 20 : 0;
        s.serie = dobre ? s.serie : 0; s.s += b; if (dobre) s.ok++;
        const e = { i: s.i, a: -1, ok: !!dobre, b, t: s.at + u.d };
        s.log.push(e); out.push(e);
        s.at = s.at + u.d + gap(s.u, s.i) + (dobre ? 0 : gapZle * 0.5); s.i++;
      }
      return out;
    },
    input(s, a) {
      const [t, i, v] = a;
      if (!num(t, s.t, 1e7) || !num(v, 0, 9)) return null;
      this.advance(s, t);
      if (i !== s.i || s.i >= s.u.length || t < s.at) return null;
      s.t = t;
      const u = s.u[s.i], f = (t - s.at) / u.d, ok = v === u.ok;
      let b;
      if (ok) { s.serie++; s.ok++; b = Math.round(body * (0.5 + 0.5 * (1 - f))) + Math.min(5, s.serie - 1) * 5; }
      else { s.serie = 0; b = -Math.min(s.s, chyba); }
      s.s += b;
      const e = { i: s.i, a: v, ok, b, t };
      s.log.push(e);
      s.at = t + gap(s.u, s.i) + (ok ? 0 : gapZle); s.i++;
      return e;
    },
    score: s => s.s,
    progress: s => s.i / s.u.length,
    done(s, t) { this.advance(s, t); return s.i >= s.u.length && t >= s.at - 200; },
  };
}
