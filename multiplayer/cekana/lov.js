// Čtyři lovy. Chráněný nebo nesprávný kus body bere. Doby lovu podle vyhlášky 245/2002 Sb. ve znění od 1. 4. 2025.
import { disciplina, mezi2, vyber, bod, trest, nas } from './strelba.js';
import { sin, cos, lerp, mezi } from './mat.js';
const sek = v => Math.round(v / .016);
const BAZ = { kohout: { telo: [.19, .09], min: 3 }, slepice: { telo: [.17, .085], min: 2 }, koroptev: { telo: [.11, .065], min: 2 } };
function ptak(s, k, x, y, z, vx, vy, vz, o = {}) { const T = KACH[k] || BAZ[k], c = { id: ++s.id, k, x, y, z, vx, vy, vz, telo: T.telo, min: T.min, f: s.r() * 6, ...o }; s.c.push(c); return c; }
/* ---------- kachny na tahu ---------- */
export const KACH = { kachna: { telo: [.16, .085], min: 3, b: 10 }, cirka: { telo: [.11, .06], min: 2, zle: 'Čírka je chráněná' }, husa: { telo: [.24, .125], min: 4, b: 16 }, labut: { telo: [.36, .16], min: 2, zle: 'Labuť se neloví' }, volavka: { telo: [.25, .1], min: 2, zle: 'Volavka je chráněná' } };
function hejno(s, d) {
  const q = s.r(), z = s.r() < .5 ? 1 : -1, k = q < .08 ? 'labut' : q < .15 ? 'volavka' : q < .24 ? 'cirka' : q < .44 ? 'husa' : 'kachna', zle = KACH[k].zle, n = zle ? 1 + Math.floor(s.r() * 2) : 1 + Math.floor(s.r() * (2 + d * 3.4)), v = { kachna: 15, cirka: 16, husa: 14.5, labut: 13.5, volavka: 10 }[k] * lerp(.9, 1.2, d) * mezi2(s, .92, 1.08);
  if (k === 'kachna' && s.r() < .36) { const x = mezi2(s, -10, 10), zz = mezi2(s, 11, 17); for (let i = 0; i < Math.min(3, n); i++) ptak(s, k, x + i * 1.5, .4, zz + i, z * mezi2(s, 2, 5), mezi2(s, 6.5, 8.5), mezi2(s, 1, 4), { vz0: 1 }); s.ev.push({ k: 'vzlet', x, z: zz }); return; }      // vzlétnou z hladiny
  const y = mezi2(s, 9, 18), zz = mezi2(s, 12, 23), sk = mezi2(s, -.35, .2); for (let i = 0; i < n; i++) { const u = Math.ceil(i / 2) * (i % 2 ? 1 : -1); ptak(s, k, -z * (38 + Math.abs(u) * 1.7), y + (s.r() - .5) * .8, zz + u * 1.5, z * v, 0, v * sk); } s.ev.push({ k: 'hejno', druh: k, x: -z });
}
export const kachny = disciplina('kachny', {
  zbran: 'kozlice', scena: 'rybnik', limit: 80000, dosah: 44, tes: .4, naboj: 'ocel', novy(s) { s.dal = sek(1.2); },
  krok(s) {
    const d = s.n / 5000; if (--s.dal <= 0 && s.n < 4600) { hejno(s, d); if (s.r() < d * .5) hejno(s, d); s.dal = sek(lerp(2.5, 1.45, d) * mezi2(s, .75, 1.2)); }
    for (const c of s.c) { c.f += .016; if (c.vz0) { c.vy *= .992; if (c.y > 9) c.vz0 = 0; c.vx *= 1.006; } else c.vy += (sin(c.f * 1.7) * .6 - c.vy) * .03; if (c.pl > 0) { c.pl--; c.vy += .14; } c.x += c.vx * .016; c.y += c.vy * .016; c.z += c.vz * .016; if (c.x > 46 || c.x < -46 || c.y > 30 || c.z < -12 || c.z > 60) c.pryc = 1; }
  },
  rana(s) { for (const c of s.c) if (!c.pl) c.pl = 16 + Math.floor(s.r() * 14); },      // po ráně se hejno zvedne
  zasah(s, c, h) { const K = KACH[c.k]; c.pryc = 1; if (K.zle) return trest(s, c, 25, K.zle); bod(s, c, K.b + (h.p > 25 ? 4 : 0) + (h.k.h > 1 ? 8 : 0), { dal: h.p, vic: h.k.h, broku: h.n }); }, vedle(s) { s.rada = 0; },
});
/* ---------- bažantí leč: letí vysoko přes tebe, mimo bažantnici se střílí jen kohouti ---------- */
export const bazanti = disciplina('bazanti', {
  zbran: 'dvojka', scena: 'remiz', limit: 78000, dosah: 44, tes: .5, naboj: 'olovo', novy(s) { s.dal = sek(1.5); },
  krok(s) {
    const d = s.n / 4875; if (--s.dal <= 0 && s.n < 4450) { const n = 1 + Math.floor(s.r() * (1.4 + d * 3)); for (let i = 0; i < n; i++) { const x = mezi2(s, -15, 15), z = mezi2(s, 40, 48) + i * 3, v = mezi2(s, 12, 14.5) * lerp(1, 1.18, d), cy = mezi2(s, 12, 22), cx = mezi2(s, -7, 7), L = Math.sqrt((cx - x) * (cx - x) + z * z); const sl = s.r() < .3, k = sl ? 'slepice' : s.r() < .12 ? 'koroptev' : 'kohout'; ptak(s, k, x, 1.5, z, (cx - x) / L * v, (cy - 1.5) * v / (z * .78), -z / L * v, { cy }); } s.ev.push({ k: 'vzlet', n }); s.dal = sek(lerp(2.3, 1.4, d) * mezi2(s, .75, 1.2)); }
    for (const c of s.c) { c.f += .016; if (c.y > c.cy) c.vy *= .94; c.x += c.vx * .016; c.y += c.vy * .016; c.z += c.vz * .016; if (c.z < -24) c.pryc = 1; }
  },
  zasah(s, c, h) { c.pryc = 1; if (c.k !== 'kohout') return trest(s, c, 15, c.k === 'slepice' ? 'Slepice se šetří' : 'Koroptev je chráněná'); bod(s, c, 11 + (c.y > 17 ? 5 : 0) + (h.k.h > 1 ? 8 : 0), { dal: h.p, vic: h.k.h, broku: h.n }); }, vedle(s) { s.rada = 0; },
});
/* ---------- naháňka: zvěř běží průsekem, komora je nejvíc ---------- */
export const ZVER = { kanec: { l: .62, h: .36, y: .62, b: 10, kx: .3, ky: -.02 }, knour: { l: .76, h: .45, y: .76, b: 18, hp: 2, kx: .36, ky: -.02 }, sele: { l: .36, h: .2, y: .34, b: 14, kx: .16, ky: 0 }, liska: { l: .44, h: .18, y: .38, b: 16, kx: .18, ky: 0 }, srna: { l: .48, h: .26, y: .64, zle: 'Srnčí na výřad nepatří', kx: .2, ky: 0 }, pes: { l: .44, h: .22, y: .46, zle: 'Pozor na psa!', kx: .2, ky: 0 }, bachyne: { l: .6, h: .35, y: .6, zle: 'Vodící bachyně se šetří', kx: .3, ky: 0 }, zajic: { l: .24, h: .15, y: .2, zle: 'Zajíce ne', kx: .1, ky: 0 }, lonchak: { l: .5, h: .29, y: .5, b: 15, kx: .24, ky: 0 } };
const KMENY = Array.from({ length: 7 }, (_, i) => [-13 + i * 4.4 + (i * 7 % 3) - 1, 9 + (i * 5 % 4) * 1.7, .24]);
export { KMENY };
function bez(s, k, z, sm, v, o = {}) { const Z = ZVER[k], c = { id: ++s.id, k, x: -sm * (z * .5 + 2.5) - sm * (o.za || 0), y: Z.y, z, vx: sm * v, vz: o.vz || 0, sm, hp: Z.hp || 1, f: s.r() * 6, ...o }; s.c.push(c); return c; }
const telo = (s, c, dx, dy) => { const Z = ZVER[c.k], q = Math.max(.35, c.bok ?? 1); return (dx * dx) / (Z.l * Z.l * q * q) + (dy * dy) / (Z.h * Z.h) < 1; };
function zver(s, c, h, kon) {
  const Z = ZVER[c.k]; if (Z.zle) { c.pryc = 1; return trest(s, c, 30, Z.zle); } const bok = Math.max(.35, c.bok ?? 1), kx = h.dx * (c.sm || 1) - Z.kx * bok, ko = kx * kx / (.055 * bok) + (h.dy - Z.ky) ** 2 / .03 < (Z.l > .5 ? 1 : .6);
  c.hp -= ko ? 2 : 1; if (c.hp > 0) { s.ev.push({ k: 'zranen', id: c.id, x: c.x + h.dx, y: c.y + h.dy, z: c.z }); c.vx *= 1.15; return; } c.pryc = 1; bod(s, c, Z.b + (ko ? 8 : 0) + (kon ? kon(c) : 0), { komora: ko, dx: h.dx, dy: h.dy, sm: c.sm || 1, bok });
}
export const nahanka = disciplina('nahanka', {
  zbran: 'mauser', scena: 'les', limit: 80000, dosah: 75, novy(s) { s.dal = sek(1.4); },
  krok(s) {
    const d = s.n / 5000; if (--s.dal <= 0 && s.n < 4700) {
      const q = s.r(), sm = s.r() < .5 ? 1 : -1, z = vyber(s, [15, 19, 19, 25, 30]), v = lerp(5.2, 8.4, d) * mezi2(s, .9, 1.12); if (q < .12) bez(s, 'srna', z, sm, v * 1.15); else if (q < .24) { bez(s, 'kanec', z, sm, v); bez(s, 'pes', z, sm, v * 1.03, { za: 3.4 }); } else if (q < .36) bez(s, 'liska', z, sm, v * 1.3); else if (q < .48) bez(s, 'knour', z, sm, v * .9); else if (q < .72) { const n = 2 + Math.floor(s.r() * (1.6 + d * 2)); for (let i = 0; i < n; i++) bez(s, i && s.r() < .4 ? 'sele' : 'kanec', z + (i % 2) * .8, sm, v, { za: i * 2.1 }); } else if (q < .72 + d * .14) { bez(s, 'kanec', 30, sm, v * .5, { x: sm * -mezi2(s, 2, 8), vz: -v * .95, utok: 1, bok: .55 }); s.ev.push({ k: 'utok' }); } else bez(s, 'kanec', z, sm, v); s.dal = sek(lerp(2.5, 1.35, d) * mezi2(s, .75, 1.2)); }
    for (const c of s.c) { c.f += .016; if (c.utok) { c.vx = -c.x * .5; c.sm = c.vx > 0 ? 1 : -1; if (c.z < 2.6) { c.pryc = 1; s.b = Math.max(0, s.b - 20); s.rada = 0; s.ev.push({ k: 'porazil', b: 20 }); } } c.x += c.vx * .016; c.z += c.vz * .016; if (c.x * c.sm > c.z * .52 + 3) c.pryc = 1; }
  },
  trefa(s, c, dx, dy, p) { if (!telo(s, c, dx, dy)) return false; const x = c.x + dx; for (const [kx, kz, kr] of KMENY) if (kz < c.z - .5 && Math.abs(x * kz / c.z - kx) < kr) { s.ev.push({ k: 'kmen', x: kx, y: 1 + (c.y - .4) * kz / c.z, z: kz }); s.kmen = s.n; return false; } return true; },
  zasah(s, c, h) { zver(s, c, h, q => (q.utok ? 12 : 0) + (q.z > 26 ? 5 : 0)); }, vedle(s) { s.rada = 0; },
});
/* ---------- kančí noc: termovize, poznej kus a střel ---------- */
export const noc = disciplina('noc', {
  zbran: 'termo', scena: 'noc', limit: 84000, dosah: 150, novy(s) { s.dal = sek(.3); s.oko = [0, 4.2, 0]; },
  krok(s) {
    const d = s.n / 5250; if (--s.dal <= 0 && s.n < 4800 && s.c.length < 9) {
      const q = s.r(), z = mezi2(s, 38, 84), sm = s.r() < .5 ? 1 : -1, v = lerp(1.1, 2, d), x = -sm * (z * .08 + mezi2(s, 0, 3)), p = (k, o = {}) => s.c.push({ id: ++s.id, k, x, y: ZVER[k].y, z, sm, v: v * mezi2(s, .85, 1.15), vx: 0, hp: ZVER[k].hp || 1, f: s.r() * 6, t: 0, st: 1, hl: 0, ...o }), P = (k, i, dz = 0) => p(k, { x: x - sm * i, z: z + dz, v });
      if (q < .2) { P('bachyne', 0); const n = 3 + Math.floor(s.r() * 2); for (let i = 0; i < n; i++) P('sele', 1.5 + i * .85, (i % 2) * .8); s.c.slice(-n).forEach(c => { c.zle = 1; }); } else if (q < .34) p('srna'); else if (q < .42) p('zajic', { v: v * 1.8 }); else if (q < .54) p('liska', { v: v * 1.6 }); else if (q < .7) p('knour'); else { const n = 1 + Math.floor(s.r() * (1.8 + d)); for (let i = 0; i < n; i++) P('lonchak', i * 1.9, (i % 2) * 1.2); } s.dal = sek(lerp(2.9, 1.8, d) * mezi2(s, .8, 1.2)); }
    for (const c of s.c) { c.f += .016; if (c.ut) { c.ut--; c.vx = c.sm * 7.5; } else { if (--c.t <= 0) { c.st = !c.st; c.t = c.st ? sek(mezi2(s, 1, 2.6)) : sek(mezi2(s, .9, 2)); } c.vx = c.st ? c.sm * c.v : 0; } c.x += c.vx * .016; if (c.x * c.sm > c.z * .17 + 4) c.pryc = 1; }
  },
  trefa: telo, rana(s) { for (const c of s.c) if (!c.ut && s.r() < .55) { c.ut = sek(1.3); } },
  zasah(s, c, h) { if (c.zle) { c.pryc = 1; return trest(s, c, 30, 'Selata u bachyně nech být'); } zver(s, c, h, q => (q.z > 66 ? 6 : 0) + (q.ut ? 5 : 0)); }, vedle(s) { s.rada = 0; },
});
export { nas };
