// Základ střelby: svět v metrech (x vpravo, y nahoru, z dopředu), kroky po 16 ms, mění ho jen semínko a rány hráče.
// Telefon počítá hned (žádné čekání na síť), server ze stejných ran přehraje totéž a body ověří.
// Vstup: [čas] = „hraju dál“, [čas,'s',otočení,zdvih] = rána (desetitisíciny radiánu), [čas,'r'] = nabít, [čas,'z',1|0] = zhasnutý displej.
import { rng } from './rng.js';
import { sin, cos, mezi, cele } from './mat.js';
export const TIK = 16, DT = .016, OKO = 1.62, G = 9.81, UH = 1e4;
/* ---------- balistika: broky podle tabulky NRA, kulky podle továrních dat ---------- */
/** n = nábojů, cyk = kroků mezi ranami (u opakovaček pohyb závěrem), nab = kroků na nabití;
 *  kulky: v = úsťová rychlost m/s, brz = zpomalení (√v klesá lineárně), ex = zpomalení podzvukové malorážky, vis = výška mířidel nad osou, nast = nastřeleno na, roz = vlastní rozptyl v radiánech */
export const ZBR = {
  kozlice: { t: 'brok', n: 2, cyk: 15, nab: 92 }, dvojka: { t: 'brok', n: 2, cyk: 14, nab: 98 },
  cz: { t: 'kule', n: 5, cyk: 70, nab: 150, v: 820, brz: .01433, vis: .047, nast: 100, roz: .00009 }, mauser: { t: 'kule', n: 5, cyk: 62, nab: 140, v: 790, brz: .0165, vis: .018, nast: 100, roz: .00013 },
  malorazka: { t: 'kule', n: 10, cyk: 34, nab: 92, v: 330, ex: .0017, vis: .022, nast: 25, roz: .0002 }, termo: { t: 'kule', n: 5, cyk: 68, nab: 140, v: 820, brz: .01433, vis: .052, nast: 100, roz: .00009 },
};
/** brokové náboje 12/70: d = průměr broku v mm, ro = hustota g/cm³, n = kolik jich je, v = rychlost na ústí */
export const NABOJ = {
  skeet: { d: 2, ro: 11.2, n: 512, v: 400, jm: '24 g, broky 2,0 mm' }, trap: { d: 2.4, ro: 11.2, n: 296, v: 400, jm: '24 g, broky 2,4 mm' },
  ocel: { d: 3.25, ro: 7.86, n: 226, v: 410, jm: '32 g, ocelové broky 3,25 mm' }, olovo: { d: 3, ro: 11.2, n: 227, v: 395, jm: '36 g, broky 3,0 mm' },
};
const KROK = .1, pamet = {};
/** dráha vypočtená dopředu po deseti centimetrech: čas, rychlost a propad. Jen sčítání, násobení a odmocnina, takže vyjde všude stejně. */
export function draha(zbran, naboj) {
  const kl = zbran + (naboj || ''); if (pamet[kl]) return pamet[kl]; const Z = ZBR[zbran], N = Z.t === 'brok' ? NABOJ[naboj] : null, kd = N ? 2.41 / N.d * 11.2 / N.ro : 0, n = 1700, T = new Float64Array(n + 1), R = new Float64Array(n + 1), D = new Float64Array(n + 1);
  let v = N ? N.v : Z.v, t = 0, w = 0, y = 0; R[0] = v; for (let i = 1; i <= n; i++) { const k = N ? (.0158 + .0022 * mezi((v - 180) / 50, 0, 1)) * kd : Z.ex || 2 * Z.brz / Math.sqrt(v), q = v * (1 - k * KROK / 2), dt = KROK / q; v -= k * v * KROK; w += (G - k * q * w) * dt; y += w * dt; t += dt; T[i] = t; R[i] = v; D[i] = y; }
  return pamet[kl] = { T, R, D, v: R[0], vis: Z.vis || 0, nast: Z.nast || 35, N, roz: Z.roz || 0 };
}
const tab = (A, p) => { const q = mezi(p / KROK, 0, 1699.99), i = Math.floor(q); return A[i] + (A[i + 1] - A[i]) * (q - i); };
/** čas letu na p metrů, rychlost v té dálce, výška proti záměrné a snos větrem */
export const cas = (B, p) => tab(B.T, p), rych = (B, p) => tab(B.R, p), vyska = (B, p) => (B.vis + tab(B.D, B.nast)) * p / B.nast - B.vis - tab(B.D, p), snos = (B, p, w) => w * (tab(B.T, p) - p / B.v);
/** rozptyl broků (směrodatná odchylka v metrech); tes 0 = válcový vývrt, 40 % broků v kruhu 75 cm na 35 m; 1 = plný čok, 72 % */
export const rozptyl = (p, tes = .4) => .008 + (.371 - .136 * tes) * p / 35 * (.82 + .18 * p / 35);
/** poloměr kruhu, kde je broků dost na zásah */
export const sprcha = (p, tes = .4) => 1.75 * rozptyl(p, tes);
export const smer = (a, b) => { const y = a / UH, p = b / UH, c = cos(p); return [sin(y) * c, sin(p), cos(y) * c]; };
export const mezi2 = (s, a, b) => a + (b - a) * s.r(), vyber = (s, a) => a[Math.floor(s.r() * a.length)];

export function disciplina(id, o) {
  const Z = ZBR[o.zbran], B = draha(o.zbran, o.naboj), tiku = Math.ceil(o.limit / TIK);
  const H = {
    id, limit: o.limit, zbran: o.zbran, scena: o.scena, terce: !!o.terce, tes: o.tes, naboj: o.naboj, B,
    create(seed) { const s = { seed, r: rng(seed), n: 0, b: 0, rada: 0, max: 0, naboje: Z.n, nab: 0, cyk: 0, ran: 0, hit: 0, c: [], k: [], id: 0, oko: [0, OKO, 0], vitr: 0, stoj: false, kon: false, ev: [], zn: [] }; o.novy(s); return s; },
    krok(s) {
      if (s.kon) return; if (++s.n >= tiku) { s.kon = true; s.ev.push({ k: 'konec' }); return; } if (s.stoj) return;
      if (s.cyk > 0) s.cyk--; if (s.nab > 0 && --s.nab === 0) { s.naboje = Z.n; s.ev.push({ k: 'nabito' }); }
      o.krok(s); for (const k of s.k) let_(s, k, o, B); if (s.k.some(k => k.pryc)) s.k = s.k.filter(k => !k.pryc); if (s.c.some(c => c.pryc)) s.c = s.c.filter(c => !c.pryc);
      if (s.ev.length > 200) s.ev.splice(0, 120);
    },
    advance(s, t) { while (!s.kon && (s.n + 1) * TIK <= t) H.krok(s); },
    input(s, a) {
      const t = a[0]; if (!Number.isInteger(t) || t % TIK || t < s.n * TIK || t > tiku * TIK || a.length > 4) return null;
      H.advance(s, t); if (a.length === 1) return {}; if (s.kon) return null;
      if (a[1] === 'z') { s.stoj = a[2] === 1; return {}; } if (s.stoj) return null;
      if (a[1] === 'r') { if (s.nab || s.naboje >= Z.n) return null; s.nab = Z.nab; s.ev.push({ k: 'nabiji' }); return {}; }
      if (a[1] !== 's' || !cele(a[2], -32000, 32000) || !cele(a[3], -9000, 15500) || s.nab > 0 || s.cyk > 0 || s.naboje <= 0 || o.smi && !o.smi(s)) return null;
      s.naboje--; s.cyk = Z.cyk; s.ran++; const k = { d: smer(a[2], a[3]), p: 0, t: 0, o: [...s.oko], i: s.ran, h: 0, hl: Z.n - s.naboje }; s.k.push(k); s.ev.push({ k: 'rana', i: k.i, hl: k.hl }); o.rana?.(s, k); if (s.naboje <= 0 && !o.nabije) s.nab = Z.nab + Z.cyk; return { k };
    },
    score: s => Math.max(0, Math.round(s.b)), progress: (s, t) => mezi(t / o.limit, 0, 1), done: s => s.kon,
  };
  return H;
}
/** oblak broků jedné rány: [do strany, nahoru] v násobcích rozptylu a zpoždění proti čelu oblaku */
function mrak(s, k, n) { const r = rng(s.seed * 7919 + k.i * 104729 + 3), g = () => (r() + r() + r() + r() - 2) * 1.732, a = new Float64Array(n * 3); for (let i = 0; i < n * 3; i += 3) { a[i] = g(); a[i + 1] = g(); const q = r(); a[i + 2] = q * q * .11; } return a; }
/** obrys cíle v rovině kolmé na let střely: poloosy a natočení. Terč je plochá miska, pták podlouhlé tělo bez křídel. */
function obrys(c, d, ux, uy) {
  const v = Math.sqrt(c.vx * c.vx + c.vy * c.vy + c.vz * c.vz) || 1, h = (c.vx * d[0] + c.vy * d[1] + c.vz * d[2]) / v;
  if (!c.telo) { const n = c.vy / v, m = Math.sqrt(1 - n * n) || 1, sk = Math.abs((d[1] - n * h) / m); return [.056, .0135 + .0425 * sk, 1, 0]; }
  const u = Math.sqrt(ux * ux + uy * uy), [L, R] = c.telo; return [Math.sqrt(R * R * h * h + L * L * Math.max(0, 1 - h * h)), R, u > .01 ? ux / u : 1, u > .01 ? uy / u : 0];
}
/** střela letí: s každým cílem se porovná přesně v okamžiku, kdy jsou stejně daleko, i mezi dvěma kroky */
function let_(s, k, o, B) {
  const p0 = k.p, d = k.d; k.t += DT; k.m ??= 0; while (k.m < 1699 && B.T[k.m + 1] <= k.t) k.m++; k.p = (k.m + (k.t - B.T[k.m]) / (B.T[k.m + 1] - B.T[k.m])) * KROK; let nej = null, np = 1e9; const dk = k.p - p0, l = Math.sqrt(d[0] * d[0] + d[2] * d[2]) || 1e-9, e1 = [d[2] / l, 0, -d[0] / l], e2 = [-d[0] * d[1] / l, l, -d[2] * d[1] / l];
  for (const c of s.c) {
    if (c.pryc || c.mimo) continue; const vx = c.vx || 0, vy = c.vy || 0, vz = c.vz || 0, x = c.x - k.o[0], y = c.y - k.o[1], z = c.z - k.o[2], p1 = x * d[0] + y * d[1] + z * d[2], vd = (vx * d[0] + vy * d[1] + vz * d[2]) * DT, f = (p1 - vd - p0) / (dk - vd); if (!(f >= -1e-9 && f < 1)) continue;
    const u = (1 - f) * DT, p = p0 + dk * f, X = x - vx * u, Y = y - vy * u, Q = z - vz * u, v = vyska(B, p); let a = X * e1[0] + Q * e1[2], b = X * e2[0] + Y * e2[1] + Q * e2[2] - v;      // kde je cíl proti středu rány
    if (B.N) {
      const ux = vx * e1[0] + vz * e1[2], uy = vx * e2[0] + vy * e2[1] + vz * e2[2], S = rozptyl(p, o.tes), t = cas(B, p); if (Math.abs(a) > S * 5 + .4 || Math.abs(b) > S * 5 + .4) { blizko(s, k, c, a, b, ux, uy, p); continue; }
      const M = k.mr ||= mrak(s, k, B.N.n), [A, V, co, si] = obrys(c, d, ux, uy); let n = 0; for (let i = 0; i < M.length; i += 3) { const z = M[i + 2] * t, q = a + ux * z - M[i] * S, w = b + uy * z - M[i + 1] * S, g = (q * co + w * si) / A, h = (w * co - q * si) / V; if (g * g + h * h < 1) n++; }
      if (n < (c.min || 1)) { if (n) k.kraj = n; blizko(s, k, c, a, b, ux, uy, p); continue; } k.h++; o.zasah(s, c, { n, p, k });
    } else {
      if (!k.ro) { const r = rng(s.seed * 7919 + k.i * 104729 + 3), g = () => (r() + r() + r() + r() - 2) * 1.732 * B.roz; k.ro = [g(), g()]; } const w = s.vitr ? snos(B, p, s.vitr) : 0; a -= k.ro[0] * p + w; b -= k.ro[1] * p; const q = c.x - vx * u, dx = -a, dy = -b, xx = c.x; c.x = q;
      const tr = p < np && o.trefa(s, c, dx, dy, p, k); c.x = xx; if (tr) { np = p; nej = { c, dx, dy, p, k }; }      // kulka zastaví v nejbližším cíli
    }
  }
  if (nej) { k.h++; k.pryc = 1; o.zasah(s, nej.c, nej); } else if (k.p > (o.dosah || 90)) { k.pryc = 1; if (!k.h) { o.vedle?.(s, k); const q = k.bl; s.ev.push({ k: 'vedle', d: k.d, o: k.o, p: o.dosah || 90, ...(q && { pred: q.a, vys: q.b }), kraj: k.kraj }); } }
}
/** o kolik rána minula nejbližší cíl: a = o kolik byl cíl napřed (kladně = střelec se opozdil), b = o kolik byl výš */
function blizko(s, k, c, a, b, ux, uy, p) { if (c.zle || c.byl) return; const u = Math.sqrt(ux * ux + uy * uy), q = Math.sqrt(a * a + b * b); if (q > 4 || k.bl && k.bl.q < q) return; k.bl = u > 1 ? { q, a: (a * ux + b * uy) / u, b: (b * ux - a * uy) / u * (ux < 0 ? -1 : 1) } : { q, a: 0, b }; }
/** body se násobí podle řady zásahů za sebou: každé tři přidají jeden stupeň, nejvýš ×4 */
export const nas = s => 1 + Math.min(3, Math.floor(s.rada / 3));
export function bod(s, c, b, e = {}) { const n = nas(s), v = Math.round(b * n); s.b += v; s.rada++; s.max = Math.max(s.max, s.rada); s.hit++; s.ev.push({ k: 'zasah', id: c.id, druh: c.k, x: c.x, y: c.y, z: c.z, vx: c.vx || 0, vy: c.vy || 0, vz: c.vz || 0, b: v, n, ...e }); return v; }
export function trest(s, c, b, proc) { s.b = Math.max(0, s.b - b); s.rada = 0; s.ev.push({ k: 'trest', id: c.id, druh: c.k, x: c.x, y: c.y, z: c.z, vx: c.vx || 0, vy: c.vy || 0, vz: c.vz || 0, b, proc }); }
