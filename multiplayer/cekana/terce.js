// Pět disciplín na střelnici.
import { disciplina, mezi2, vyber, bod, TIK } from './strelba.js';
import { sin, cos, lerp, PI2 } from './mat.js';
const sek = v => Math.round(v / .016);
/* ---------- asfaltoví holubi ---------- */
function holub(s, x, y, z, a, e, v, o = {}) { const c = cos(e), h = { id: ++s.id, k: 'holub', x, y, z, vx: sin(a) * c * v, vy: sin(e) * v, vz: cos(a) * c * v, r: .1, t: 0, zn: s.zn.length, ...o }; s.zn.push(0); s.c.push(h); s.ev.push({ k: 'vypusteno', x, y, z, id: h.id }); return h; }
function letHoluba(s) { for (const c of s.c) { c.t++; const v = Math.sqrt(c.vx * c.vx + c.vy * c.vy + c.vz * c.vz), q = 1 - .0065 * v * .016; c.vx *= q; c.vz *= q; c.vy = c.vy * q - 9.81 * .74 * .016; c.x += c.vx * .016; c.y += c.vy * .016; c.z += c.vz * .016; if (c.y < .1) { c.pryc = 1; s.zn[c.zn] = 2; s.rada = 0; s.ev.push({ k: 'dopadl', x: c.x, y: 0, z: c.z, id: c.id }); } } }
function zasahHoluba(s, c, h) { c.pryc = 1; s.zn[c.zn] = 1; const dva = s.dvoj && s.k.filter(k => k === h.k).length && h.k.h > 1; bod(s, c, (h.k.hl === 1 ? 10 : 7) + (h.q < .4 ? 3 : 0) + (dva ? 10 : 0), { prach: h.q < .4, hl: h.k.hl }); }
export const trap = disciplina('trap', {
  zbran: 'kozlice', scena: 'broky', limit: 88000, dosah: 95, terce: true,
  novy(s) { s.i = 0; s.dal = sek(2); s.celk = 30; },
  krok(s) {
    if (s.i < 24 && --s.dal <= 0) { const d = s.i / 23; s.i++; s.dvoj = s.i > 11 && s.i % 4 === 0 || s.i > 21; if (s.naboje < 2) { s.naboje = 2; s.nab = 0; }
      const a = mezi2(s, -.74, .74), v = lerp(20, 27, d) * mezi2(s, .94, 1.06); holub(s, 0, .7, 11, a, mezi2(s, .24, .46), v); if (s.dvoj) holub(s, .4, .7, 11, a > 0 ? a - mezi2(s, .45, .8) : a + mezi2(s, .45, .8), mezi2(s, .24, .42), v * .96); s.dal = sek(lerp(3.7, 2.75, d) + (s.dvoj ? .7 : 0)); }
    letHoluba(s);
  }, zasah: zasahHoluba,
});
// stanoviště skeetu: odkud se střílí a kam se zhruba dívat
const STAN = [[-9, 1.62, 3], [0, 1.62, 0], [9, 1.62, 3], [0, 1.62, 7]];
export const skeet = disciplina('skeet', {
  zbran: 'kozlice', scena: 'broky', limit: 90000, dosah: 80, terce: true,
  novy(s) { s.i = 0; s.dal = sek(2.2); s.st = 0; s.oko = [...STAN[0]]; s.celk = 32; s.fr = []; },
  krok(s) {
    if (s.i < 24 && --s.dal <= 0) {
      if (s.pres) { s.pres = 0; s.st = (s.st + 1) % 4; s.oko = [...STAN[s.st]]; s.ev.push({ k: 'stanoviste', i: s.st }); s.dal = sek(1.7); return; }
      const d = s.i / 23; s.i++; if (s.naboje < 2) { s.naboje = 2; s.nab = 0; } const v = lerp(17, 21.5, d), L = () => holub(s, -17, 3.1, 15, 1.5708 - mezi2(s, -.06, .1), mezi2(s, .16, .24), v, { dum: 1 }), P = () => holub(s, 17, 1.3, 15, -1.5708 + mezi2(s, -.06, .1), mezi2(s, .28, .36), v, { dum: 2 });
      s.dvoj = s.i % 3 === 0; if (s.dvoj) { L(); P(); } else if (s.r() < .5) L(); else P(); if (s.i % 3 === 0 && s.i < 24) { s.pres = 1; s.dal = sek(3.1); } else s.dal = sek(lerp(3.2, 2.5, d));
    }
    letHoluba(s);
  }, zasah: zasahHoluba,
});
/* ---------- běžící kanec: 50 m, průsek široký 10 m, kruhy na komoře ---------- */
export const KRUH = .052;      // šířka jednoho kruhu v metrech
const kruhy = (dx, dy) => { const q = Math.sqrt(dx * dx + dy * dy); return q > KRUH * 10 ? 0 : 10 - Math.floor(q / KRUH); };
export const bezici = disciplina('bezici', {
  zbran: 'kulovnice', scena: 'kule', limit: 90000, dosah: 70, terce: true, nabije: true,
  novy(s) { s.i = 0; s.dal = sek(2); s.celk = 18; s.oko = [0, 1.3, 0]; },
  krok(s) {
    if (!s.c.length && s.i < 18 && --s.dal <= 0) { const z = s.i % 2 ? -1 : 1, ryc = s.i > 5, v = s.i > 13 ? 5.6 : ryc ? 4.2 : 2.4; s.i++; s.naboje = 1; s.nab = 0; s.c.push({ id: ++s.id, k: 'bkanec', x: -z * 6.3, y: 1.05, z: 50, vx: z * v, sm: z, zn: s.zn.length }); s.zn.push(0); s.ev.push({ k: 'vyjel', sm: z }); }
    for (const c of s.c) { c.x += c.vx * .016; if (c.x * c.sm > 6.3) { c.pryc = 1; s.dal = sek(1.15); if (!s.zn[c.zn]) { s.zn[c.zn] = 2; s.rada = 0; } } }
  },
  trefa: (s, c, dx, dy) => Math.abs(c.x) < 5.1 && dx * dx / .56 + dy * dy / .2 < 1,      // tělo kance na desce
  zasah(s, c, h) { const q = kruhy(h.dx - c.sm * .2, h.dy), b = Math.max(3, q); s.zn[c.zn] = 1; s.naboje = 0; bod(s, c, b + (q >= 9 ? 5 : 0), { kruh: q, dx: h.dx, dy: h.dy }); if (q < 7) s.rada = 0; },
  vedle(s) { s.rada = 0; },
});
/* ---------- otočné terče: liška, srnec, muflon, divočák na 60–160 m, vítr ---------- */
export const TERC = { liska: { w: .78, h: .5, cx: .1, cy: .02 }, srnec: { w: .86, h: 1.02, cx: .14, cy: .02 }, muflon: { w: .9, h: .95, cx: .14, cy: .02 }, divocak: { w: 1.2, h: .84, cx: .18, cy: .0 } };
export const stovka = disciplina('stovka', {
  zbran: 'kulovnice', scena: 'kule', limit: 96000, dosah: 190, terce: true,
  novy(s) { s.i = 0; s.dal = sek(1.8); s.celk = 21; s.oko = [0, 1.3, 0]; },
  krok(s) {
    if (!s.c.length && s.i < 18 && --s.dal <= 0) { const d = s.i / 17; if (s.i % 6 === 0) { s.vitr = Math.round(mezi2(s, -1, 1) * lerp(1, 7, d)); s.ev.push({ k: 'vitr', v: s.vitr }); } const dv = s.i > 8 && s.i % 3 === 2 ? 2 : 1; s.i++; for (let i = 0; i < dv; i++) { const z = vyber(s, s.i < 5 ? [60, 100] : [60, 100, 100, 150]); s.c.push({ id: ++s.id, k: vyber(s, Object.keys(TERC)), x: mezi2(s, -2.3, 2.3) * z / 60 * .8 + (dv > 1 ? (i - .5) * 2.4 * z / 60 : 0), y: 1.25, z, ot: 0, t: sek(lerp(5, 3.3, d) + (dv > 1 ? 1.7 : 0)), zn: s.zn.length }); s.zn.push(0); } s.ev.push({ k: 'otoceno' }); }
    for (const c of s.c) { c.t--; if (c.t > 14) c.ot = Math.min(1, c.ot + .08); else if (c.t <= 12) c.ot = Math.max(0, c.ot - .085); if (c.t < 0) { c.pryc = 1; s.dal = sek(.7); if (!s.zn[c.zn]) { s.zn[c.zn] = 2; s.rada = 0; } } }
  },
  trefa: (s, c, dx, dy) => { const T = TERC[c.k]; return c.ot > .55 && !c.byl && Math.abs(dx) < T.w / 2 + .12 && Math.abs(dy) < T.h / 2 + .12; },
  zasah(s, c, h) { const T = TERC[c.k], q = Math.sqrt((h.dx - T.cx) ** 2 + (h.dy - T.cy) ** 2), kr = Math.max(3, 10 - Math.floor(q / .05)); c.byl = 1; c.t = Math.min(c.t, 34); s.zn[c.zn] = 1; bod(s, c, kr + (kr >= 9 ? 5 : 0) + (c.z > 120 ? 4 : 0), { kruh: kr, dx: h.dx, dy: h.dy }); if (kr < 7) s.rada = 0; },
  vedle(s) { s.rada = 0; },
});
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
    const u = 1 + s.vl * .06; for (const c of s.c) { c.f += .016 * u * (c.w || 0); if (c.hv !== undefined) { const a = c.hv / 8 * PI2 + c.f; c.x = cos(a) * 1.5; c.y = 1.95 + sin(a) * 1.3; } else if (c.A) c.x = c.x0 + sin(c.f) * c.A; }
  },
  trefa: (s, c, dx, dy) => { const r = PLECH[c.k].r + .025, h = c.k === 'panak' ? 1.9 : 1; return dx * dx + dy * dy / (h * h) < r * r; },
  zasah(s, c, h) { c.pryc = 1; bod(s, c, PLECH[c.k].b, { dx: h.dx, dy: h.dy }); }, vedle(s) { s.rada = 0; },
});
