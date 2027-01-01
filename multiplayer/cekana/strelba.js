// Základ střelby: svět v metrech (x vpravo, y nahoru, z dopředu), kroky po 16 ms, mění ho jen semínko a rány hráče.
// Telefon počítá hned (žádné čekání na síť), server ze stejných ran přehraje totéž a body ověří.
// Vstup: [čas] = „hraju dál“, [čas,'s',otočení,zdvih] = rána (desetitisíciny radiánu), [čas,'r'] = nabít, [čas,'z',1|0] = zhasnutý displej.
import { rng } from './rng.js';
import { sin, cos, mezi, cele } from './mat.js';
export const TIK = 16, DT = .016, OKO = 1.62, G = 9.81, UH = 1e4;
/** n = nábojů, cyk = kroků mezi ranami, nab = kroků na nabití, v = rychlost střely m/s */
export const ZBR = {
  kozlice: { t: 'brok', n: 2, cyk: 15, nab: 62, v: 340 }, samonab: { t: 'brok', n: 3, cyk: 17, nab: 84, v: 340 }, dvojka: { t: 'brok', n: 2, cyk: 13, nab: 66, v: 340 },
  kulovnice: { t: 'kule', n: 5, cyk: 66, nab: 120, v: 820 }, nahankova: { t: 'kule', n: 4, cyk: 44, nab: 104, v: 830 }, malorazka: { t: 'kule', n: 10, cyk: 8, nab: 72, v: 330 }, termo: { t: 'kule', n: 4, cyk: 60, nab: 110, v: 820 },
};
/** poloměr sprchy broků v dálce p */
export const sprcha = p => .24 + p * .012;
export const smer = (a, b) => { const y = a / UH, p = b / UH, c = cos(p); return [sin(y) * c, sin(p), cos(y) * c]; };
export const mezi2 = (s, a, b) => a + (b - a) * s.r(), vyber = (s, a) => a[Math.floor(s.r() * a.length)];
/** propad kulky proti záměrné (nastřeleno na 100 m) a snos větrem */
export const propad = (p, v) => { const t = p / v, t0 = 100 / v; return p / 100 * (G / 2 * t0 * t0) - G / 2 * t * t; }, snos = (p, v, w) => w * .00034 * p * p / 100 * (820 / v);

export function disciplina(id, o) {
  const Z = ZBR[o.zbran], tiku = Math.ceil(o.limit / TIK);
  const H = {
    id, limit: o.limit, zbran: o.zbran, scena: o.scena, terce: !!o.terce,
    create(seed) { const s = { seed, r: rng(seed), n: 0, b: 0, rada: 0, max: 0, naboje: Z.n, nab: 0, cyk: 0, ran: 0, hit: 0, c: [], k: [], id: 0, oko: [0, OKO, 0], vitr: 0, stoj: false, kon: false, ev: [], zn: [] }; o.novy(s); return s; },
    krok(s) {
      if (s.kon) return; if (++s.n >= tiku) { s.kon = true; s.ev.push({ k: 'konec' }); return; } if (s.stoj) return;
      if (s.cyk > 0) s.cyk--; if (s.nab > 0 && --s.nab === 0) { s.naboje = Z.n; s.ev.push({ k: 'nabito' }); }
      o.krok(s); for (const k of s.k) let_(s, k, o, Z); if (s.k.some(k => k.pryc)) s.k = s.k.filter(k => !k.pryc); if (s.c.some(c => c.pryc)) s.c = s.c.filter(c => !c.pryc);
      if (s.ev.length > 200) s.ev.splice(0, 120);
    },
    advance(s, t) { while (!s.kon && (s.n + 1) * TIK <= t) H.krok(s); },
    input(s, a) {
      const t = a[0]; if (!Number.isInteger(t) || t % TIK || t < s.n * TIK || t > tiku * TIK || a.length > 4) return null;
      H.advance(s, t); if (a.length === 1) return {}; if (s.kon) return null;
      if (a[1] === 'z') { s.stoj = a[2] === 1; return {}; } if (s.stoj) return null;
      if (a[1] === 'r') { if (s.nab || s.naboje >= Z.n) return null; s.nab = Z.nab; s.ev.push({ k: 'nabiji' }); return {}; }
      if (a[1] !== 's' || !cele(a[2], -32000, 32000) || !cele(a[3], -9000, 15500) || s.nab > 0 || s.cyk > 0 || s.naboje <= 0) return null;
      s.naboje--; s.cyk = Z.cyk; s.ran++; const k = { d: smer(a[2], a[3]), p: 0, o: [...s.oko], i: s.ran, h: 0, hl: Z.n - s.naboje }; s.k.push(k); s.ev.push({ k: 'rana', i: k.i, hl: k.hl }); o.rana?.(s, k); if (s.naboje <= 0 && !o.nabije) s.nab = Z.nab + Z.cyk; return { k };
    },
    score: s => Math.max(0, Math.round(s.b)), progress: (s, t) => mezi(t / o.limit, 0, 1), done: s => s.kon,
  };
  return H;
}
/** střela letí: porovná se s každým cílem ve chvíli, kdy je stejně daleko */
function let_(s, k, o, Z) {
  const p0 = k.p; k.p += Z.v * DT; let nej = null, np = 1e9;
  for (const c of s.c) {
    if (c.pryc || c.mimo) continue; const x = c.x - k.o[0], y = c.y - k.o[1], z = c.z - k.o[2], p = x * k.d[0] + y * k.d[1] + z * k.d[2]; if (p <= p0 - .6 || p > k.p) continue;
    let dx = x - k.d[0] * p, dy = y - k.d[1] * p, dz = z - k.d[2] * p; if (Z.t === 'kule') { dy -= propad(p, Z.v); dx -= snos(p, Z.v, s.vitr); }
    if (Z.t === 'brok') { const R = sprcha(p) + (c.r || 0), q = Math.sqrt(dx * dx + dy * dy + dz * dz) / R; if (q > 1) continue; k.h++; o.zasah(s, c, { q, p, k, dx: -dx, dy: -dy }); }
    else if (p < np && o.trefa(s, c, -dx, -dy, p)) { np = p; nej = { c, dx: -dx, dy: -dy, p, k }; }      // kulka zastaví v nejbližším cíli
  }
  if (nej) { k.h++; k.pryc = 1; o.zasah(s, nej.c, nej); } else if (k.p > (o.dosah || 90)) { k.pryc = 1; if (!k.h) { o.vedle?.(s, k); s.ev.push({ k: 'vedle', d: k.d, o: k.o, p: o.dosah || 90 }); } }
}
/** body se násobí podle řady zásahů za sebou: každé tři přidají jeden stupeň, nejvýš ×4 */
export const nas = s => 1 + Math.min(3, Math.floor(s.rada / 3));
export function bod(s, c, b, e = {}) { const n = nas(s), v = Math.round(b * n); s.b += v; s.rada++; s.max = Math.max(s.max, s.rada); s.hit++; s.ev.push({ k: 'zasah', id: c.id, druh: c.k, x: c.x, y: c.y, z: c.z, vx: c.vx || 0, vy: c.vy || 0, vz: c.vz || 0, b: v, n, ...e }); return v; }
export function trest(s, c, b, proc) { s.b = Math.max(0, s.b - b); s.rada = 0; s.ev.push({ k: 'trest', id: c.id, druh: c.k, x: c.x, y: c.y, z: c.z, vx: c.vx || 0, vy: c.vy || 0, vz: c.vz || 0, b, proc }); }
