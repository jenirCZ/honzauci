// Pět disciplín na střelnici.
import { disciplina, mezi2, bod, OKO, ZBR } from './strelba.js';
import { sin, cos, lerp, PI2 } from './mat.js';
const sek = v => Math.round(v / .016);
/* ---------- asfaltoví holubi ---------- */
// Odpor a vztlak rotujícího terče. Nastaveno podle olympijského trapu: 104 km/h na výletu a dolet 76 m.
const ODPOR = .005, VZTLAK = .012;
function holub(s, x, y, z, a, e, v, o = {}) { const c = cos(e), h = { id: ++s.id, k: 'holub', x, y, z, x0: x, z0: z, vx: sin(a) * c * v, vy: sin(e) * v, vz: cos(a) * c * v, r: .07, t: 0, zn: s.zn.length, ...o }; s.zn.push(0); s.c.push(h); s.ev.push({ k: 'vypusteno', x, y, z, id: h.id, dum: h.dum }); return h; }
const nula = (s, c) => { if (!s.zn[c.zn]) { s.zn[c.zn] = 2; s.rada = 0; s.ev.push({ k: 'nula', id: c.id }); } };
function letHoluba(s) {
  for (const c of s.c) {
    c.t++; const h = Math.sqrt(c.vx * c.vx + c.vz * c.vz), v = Math.sqrt(h * h + c.vy * c.vy), q = 1 - ODPOR * v * .016, L = VZTLAK * v * .016, h2 = (h * q - L * c.vy) / h; c.vy = c.vy * q + L * h - 9.81 * .016; c.vx *= h2; c.vz *= h2; c.x += c.vx * .016; c.y += c.vy * .016; c.z += c.vz * .016;
    if (c.hranice && !c.mimo) { const x = c.x - c.x0, z = c.z - c.z0; if (x * x + z * z > c.hranice * c.hranice) { c.mimo = 1; nula(s, c); } }
    if (c.vy < 0 && c.y < .05) { c.pryc = 1; nula(s, c); s.ev.push({ k: 'dopadl', x: c.x, y: 0, z: c.z, id: c.id }); }
  }
}
function zasahHoluba(s, c, h) { c.pryc = 1; s.zn[c.zn] = 1; const oba = c.par !== undefined && s.zn[c.par] === 1; bod(s, c, (c.par !== undefined || h.k.hl === 1 ? 10 : 7) + (h.n > 5 ? 3 : 0) + (oba ? 8 : 0), { prach: h.n > 5, broku: h.n, hl: h.k.hl, oba }); }
const nabij = s => { s.naboje = 2; s.nab = 0; };
/* ---------- trap: pět stanovišť 15 m za okopem, po každém holubovi o stanoviště dál ---------- */
export const OKOP = 15, TRAP_X = [-5, -2.5, 0, 2.5, 5];
export const trap = disciplina('trap', {
  zbran: 'kozlice', scena: 'broky', limit: 94000, dosah: 56, tes: .95, naboj: 'trap', terce: true,
  novy(s) { s.i = 0; s.dal = sek(2.2); s.celk = 25; s.st = 0; s.oko = [TRAP_X[0], OKO, 0]; s.cil = [0, 1.9, OKOP + 6]; s.pr = 1; },
  krok(s) {
    letHoluba(s); if (s.i >= 25 || --s.dal > 0) return; const d = s.i / 24;
    if (!s.pr) { s.pr = 1; s.st = s.i % 5; s.oko = [TRAP_X[s.st], OKO, 0]; nabij(s); s.ev.push({ k: 'stanoviste', i: s.st, tise: 1 }); s.dal = sek(lerp(1.35, 1, d) + (s.st ? 0 : .8) + mezi2(s, 0, .5)); return; }
    s.pr = 0; s.i++; const m = Math.floor(s.r() * 5) - 2, a = mezi2(s, -.785, .785) * lerp(.72, 1, d); holub(s, m * 1.1, .12, OKOP + .15, a, mezi2(s, .17, .31), lerp(26.2, 28.2, d) * mezi2(s, .985, 1.015)); s.dal = sek(1.9);
  }, zasah: zasahHoluba,
});
/* ---------- lovecký skeet: sedm stanovišť na oblouku o poloměru 19,2 m, věže 36,8 m od sebe, 25 terčů v pořadí podle řádu ČMMJ ---------- */
export const STAN = Array.from({ length: 7 }, (_, i) => { const f = (i - 3) * .42679; return [19.2 * sin(f), OKO, 19.2 - 19.2 * cos(f)]; });
export const VEZE = { V: [-19.3, 3.05, 13.7], N: [19.3, 1.05, 14.45] }, STRED = [0, 4.6, 19.2];
const POLOZKA = [[0, 'V'], [0, 'D'], [1, 'V'], [1, 'D'], [2, 'V'], [2, 'N'], [2, 'D'], [3, 'V'], [3, 'N'], [3, 'D'], [3, 'O'], [4, 'V'], [4, 'N'], [4, 'O'], [5, 'N'], [5, 'O'], [6, 'O']];      // V vysoká, N nízká, D dvojterč od vysoké, O dvojterč od nízké
/** kde střelec na terč čeká: asi třetina cesty od věže ke středu */
const CEKA = { V: [-11.6, 4, 15.9], N: [11.8, 3.1, 16.3] };
export const skeet = disciplina('skeet', {
  zbran: 'kozlice', scena: 'broky', limit: 88000, dosah: 52, tes: .15, naboj: 'skeet', terce: true,
  novy(s) { s.i = 0; s.dal = sek(.8); s.st = 0; s.oko = [...STAN[0]]; s.celk = 25; s.pr = 0; s.co = 'V'; s.cil = [...CEKA.V]; },
  krok(s) {
    letHoluba(s); if (s.i >= POLOZKA.length || --s.dal > 0) return; const [st, co] = POLOZKA[s.i];
    if (!s.pr) { const jde = st !== s.st; s.pr = 1; s.co = co; s.st = st; s.oko = [...STAN[st]]; s.cil = [...CEKA[co === 'V' || co === 'D' ? 'V' : 'N']]; nabij(s); if (jde) s.ev.push({ k: 'stanoviste', i: st }); s.ev.push({ k: 'priprav', co, st }); s.dal = sek(1.25 + (jde ? .9 : 0) + mezi2(s, .1, 1)); return; }
    s.pr = 0; s.i++; const o = { hranice: 40.3 }, n = s.zn.length, dv = co === 'D' || co === 'O', V = i => holub(s, ...VEZE.V, 1.2932 + mezi2(s, -.01, .01), .1135 + mezi2(s, -.006, .006), 26 * mezi2(s, .99, 1.01), { ...o, dum: 1, ...(dv && { par: i }) }), N = i => holub(s, ...VEZE.N, -1.3295 + mezi2(s, -.01, .01), .2304 + mezi2(s, -.006, .006), 24.9 * mezi2(s, .99, 1.01), { ...o, dum: 2, ...(dv && { par: i }) });
    if (co === 'V') V(); else if (co === 'N') N(); else if (co === 'D') { V(n + 1); N(n); } else { N(n + 1); V(n); } s.dal = sek(2.45);
  }, zasah: zasahHoluba,
});
/* ---------- běžící kanec: 50 m, průsek široký 10 m, pomalý chod 2,5 m/s a rychlý 4 m/s ---------- */
export const KRUH = .05;      // šířka jednoho kruhu v metrech
const kruhy = (dx, dy) => { const q = Math.sqrt(dx * dx + dy * dy); return q > KRUH * 10 ? 0 : 10 - Math.floor(q / KRUH); };
export const bezici = disciplina('bezici', {
  zbran: 'cz', scena: 'kule', limit: 90000, dosah: 70, terce: true, nabije: true,
  novy(s) { s.i = 0; s.dal = sek(2); s.celk = 18; },
  krok(s) {
    if (!s.c.length && s.i < 18 && --s.dal <= 0) { const z = s.i % 2 ? 1 : -1, v = s.i > 7 ? 4 : 2.5; if (s.i === 8) s.ev.push({ k: 'rychly' }); s.i++; s.naboje = 1; s.nab = 0; s.c.push({ id: ++s.id, k: 'bkanec', x: -z * 6.2, y: 1.05, z: 50, vx: z * v, sm: z, zn: s.zn.length }); s.zn.push(0); s.ev.push({ k: 'vyjel', sm: z }); }
    for (const c of s.c) { c.x += c.vx * .016; if (c.x * c.sm > 6.2) { c.pryc = 1; s.dal = sek(.8); nula(s, c); } }
  },
  trefa: (s, c, dx, dy) => Math.abs(c.x) < 5.1 && dx * dx / .56 + dy * dy / .2 < 1,      // tělo kance na desce
  zasah(s, c, h) { const q = kruhy(h.dx - c.sm * .2, h.dy), b = Math.max(3, q); s.zn[c.zn] = 1; s.naboje = 0; bod(s, c, b + (q >= 9 ? 5 : 0), { kruh: q, dx: h.dx, dy: h.dy }); if (q < 7) s.rada = 0; },
  vedle(s) { s.rada = 0; },
});
/* ---------- lovecký kulový čtyřboj: liška vleže, srnec u pevné tyče, kamzík u volné tyče, kňour bez opory, 100 m ---------- */
export const TERC = { liska: { w: .78, h: .5, cx: .1, cy: .02 }, srnec: { w: .86, h: 1.02, cx: .14, cy: .02 }, kamzik: { w: .96, h: .98, cx: .15, cy: .02 }, divocak: { w: 1.2, h: .84, cx: .18, cy: .0 } };
export const CTYRBOJ = ['liska', 'srnec', 'kamzik', 'divocak'];
const CAS = sek(20.5), akt = s => Math.min(s.p, 3);
export const stovka = disciplina('stovka', {
  zbran: 'cz', scena: 'kule', limit: 96000, dosah: 112, terce: true, nabije: true,
  novy(s) { s.p = -1; s.celk = 20; s.dal = sek(.5); s.cas = 0; s.vy = 0; s.bezi = 0; CTYRBOJ.forEach((k, i) => s.c.push({ id: ++s.id, k, x: -4.8 + i * 3.2, y: 1.25, z: 100, byl: 1 })); polozka(s); },
  krok(s) {
    if (!s.bezi) { if (--s.dal > 0 || s.k.length) return; if (!s.vy) { s.bezi = 1; s.cas = CAS; s.c[akt(s)].byl = 0; s.ev.push({ k: 'pal' }); } else polozka(s); return; }
    if (s.p < 4 && --s.cas <= 0 && !s.k.length) konecPol(s);
  },
  smi: s => !!s.bezi,      // střílí se až na povel
  rana(s, k) { k.po = s.p; if (s.p < 4) { k.zn = s.zn.length; s.zn.push(0); if (++s.vy >= 5) { s.bezi = 0; s.dal = sek(1.5); } } else if (s.naboje <= 0) s.nab = NABITI; },
  trefa: (s, c, dx, dy, p, k) => { const T = TERC[c.k]; return k.po !== undefined && CTYRBOJ[Math.min(k.po, 3)] === c.k && Math.abs(dx) < T.w / 2 + .12 && Math.abs(dy) < T.h / 2 + .12; },
  zasah(s, c, h) { const T = TERC[c.k], q = Math.sqrt((h.dx - T.cx) ** 2 + (h.dy - T.cy) ** 2), kr = Math.max(3, 10 - Math.floor(q / .05)), roz = h.k.po > 3; if (!roz) s.zn[h.k.zn] = 1; if (roz && kr < 9) { s.rada = 0; s.ev.push({ k: 'malo', kruh: kr, druh: c.k, dx: h.dx, dy: h.dy }); return; } bod(s, c, roz ? (kr > 9 ? 4 : 2) : kr + (kr >= 9 ? 5 : 0), { kruh: kr, dx: h.dx, dy: h.dy, roz }); if (kr < 7) s.rada = 0; },
  vedle(s, k) { s.rada = 0; if (k.zn !== undefined) s.zn[k.zn] = 2; },
});
const NABITI = ZBR.cz.nab + ZBR.cz.cyk;
/** další položka čtyřboje; kdo skončí dřív, střílí rozstřel, kde platí jen devítky a desítky */
function polozka(s) { s.p++; s.vy = 0; s.bezi = 0; s.naboje = 5; s.nab = 0; s.dal = sek(s.p ? 1.9 : 2.3); s.c.forEach(c => { c.byl = 1; }); s.oko = [-4.8 + akt(s) * 3.2, s.p === 0 ? .42 : OKO, 0]; if (s.p === 0) s.vitr = Math.round(mezi2(s, -4, 4)); s.ev.push({ k: 'polozka', i: s.p }); }
function konecPol(s) { while (s.zn.length < (s.p + 1) * 5) s.zn.push(2); s.rada = 0; s.bezi = 0; s.vy = 5; s.dal = sek(.5); s.ev.push({ k: 'cas' }); }
/* ---------- plechové terče: malorážka, sestřel všechny, čím rychleji, tím víc ---------- */
export const PLECH = { kolo: { r: .2, b: 5 }, male: { r: .14, b: 9 }, panak: { r: .24, b: 6 }, kyvadlo: { r: .19, b: 10 }, zlaty: { r: .15, b: 25 } };
const SESTAVY = [
  s => { for (let i = 0; i < 6; i++) pl(s, 'kolo', -2.5 + i, 1.5, 15); }, s => { for (let i = 0; i < 4; i++) pl(s, 'panak', -3.3 + i * 2.2, .95, 18); for (let i = 0; i < 3; i++) pl(s, 'male', -1.6 + i * 1.6, 2, 18); },
  s => { for (let i = 0; i < 3; i++) pl(s, 'kyvadlo', -2.4 + i * 2.4, 1.5, 17, { A: .8, w: 2.2 + i * .5 }); for (let i = 0; i < 4; i++) pl(s, 'kolo', -2.7 + i * 1.8, .55, 15); }, s => { for (let i = 0; i < 8; i++) pl(s, 'male', cos(i / 8 * PI2) * 1.5, 1.95 + sin(i / 8 * PI2) * 1.3, 19, { hv: i, w: .9 }); },
  s => { for (let i = 0; i < 5; i++) pl(s, 'panak', -3.6 + i * 1.8, .95, 25); pl(s, 'zlaty', 0, 2.3, 22, { A: 2.6, w: 2 }); for (let i = 0; i < 3; i++) pl(s, 'kolo', -2 + i * 2, 1.5, 15); }, s => { for (let i = 0; i < 6; i++) pl(s, 'kyvadlo', -3 + i * 1.2, i % 2 ? 1 : 2, 20, { A: .7, w: 2.6 + (i % 3) * .5 }); pl(s, 'zlaty', 0, 2.9, 24, { A: 3.2, w: 2.4 }); },
];
function pl(s, k, x, y, z, o = {}) { s.c.push({ id: ++s.id, k, x, y, z, x0: x, y0: y, f: s.r() * 6, ...o }); }
export const plechy = disciplina('plechy', {
  zbran: 'malorazka', scena: 'kule', limit: 75000, dosah: 45,
  novy(s) { s.i = 0; s.vl = 0; s.dal = sek(1.6); s.oko = [0, 1.45, 0]; s.od = 0; },
  krok(s) {
    if (!s.c.length) { if (s.od) { const b = Math.max(0, 40 - Math.floor((s.n - s.od) * .016 * 3.2)); s.b += b; s.ev.push({ k: 'sestava', b, n: s.vl }); s.od = 0; s.dal = sek(1); } if (--s.dal <= 0) { SESTAVY[s.vl < 6 ? s.vl : Math.floor(s.r() * 6)](s); s.vl++; s.od = s.n; s.ev.push({ k: 'zvedly' }); } return; }
    const u = 1 + s.vl * .06; for (const c of s.c) { const x = c.x, y = c.y; c.f += .016 * u * (c.w || 0); if (c.hv !== undefined) { const a = c.hv / 8 * PI2 + c.f; c.x = cos(a) * 1.5; c.y = 1.95 + sin(a) * 1.3; } else if (c.A) c.x = c.x0 + sin(c.f) * c.A; c.vx = (c.x - x) / .016; c.vy = (c.y - y) / .016; }
  },
  trefa: (s, c, dx, dy) => { const r = PLECH[c.k].r + .025, h = c.k === 'panak' ? 1.9 : 1; return dx * dx + dy * dy / (h * h) < r * r; },
  zasah(s, c, h) { c.pryc = 1; bod(s, c, PLECH[c.k].b, { dx: h.dx, dy: h.dy }); }, vedle(s) { s.rada = 0; },
});
