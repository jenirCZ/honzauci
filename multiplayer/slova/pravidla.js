// =====================================================================
//  SOUBOJ SLOV – pravidla (společná pro prohlížeč i živý server)          Autor: Mgr. Jan Liška
//  Slovnik = hledání v 1,98 mil. slov, Zapas = jediný zdroj stavu partie. Stejná třída řídí hru proti počítači,
//  online zápas na serveru i záložní spojení, takže se pravidla nikde neopisují.
// =====================================================================
export const PROTOKOL = 1;
const ABC = 'aábcčdďeéěfghiíjklmnňoópqrřsštťuúůvwxyýzž', FOLD = { á: 'a', č: 'c', ď: 'd', é: 'e', ě: 'e', í: 'i', ň: 'n', ó: 'o', ř: 'r', š: 's', ť: 't', ú: 'u', ů: 'u', ý: 'y', ž: 'z' };
export const bezHacku = s => s.toLowerCase().replace(/./gu, c => FOLD[c] || c);
export const jePlatnyZnak = c => ABC.includes(c);
const FI = [...ABC].map(c => ABC.indexOf(FOLD[c] || c)), VOW = new Set('aáeéěiíoóuúůyý');
// jak často se které písmeno přidává k základnímu slovu
const VAHY = { volna: 'aaaaaaaeeeeeeeeiiiiiiooooooouuuyynnnnnntttttsssssvvvvrrrrlllllkkkkkddddppppmmmmzzzbbccchhjjgf', presna: 'aaaaaaeeeeeiiiiooooooouuyyáááíííéěěýúůnnnnnttttsssvvvvrrrllllkkkkddddppppmmmmzzbbcchjjčšřžňg' };

export class Slovnik {
  constructor(bin, bezna) { this.d = new Uint32Array(bin); if (this.d[0] !== 0x534c4f56) throw Error('Poškozený slovník.'); this.bezna = bezna.split('\n').filter(Boolean); this.f = null; }
  // najde slovo podle složených písmen; volná diakritika: „KOCKA“ → „kočka“ (přednost má běžné slovo)
  najdi(s, volna) {
    s = s.toLowerCase(); if (s.length < 2 || s.length > 12) return null; const d = this.d, q = [...s].map(c => ABC.indexOf(c)); if (q.includes(-1)) return null; const out = [];
    const jdi = (p, i, w) => { for (; ; p++) { const e = d[p], c = e & 63; if (volna ? FI[c] === FI[q[i]] : c === q[i]) { const x = w + ABC[c]; if (i === q.length - 1) { if (e & 64) out.push(x); } else if (e >>> 8) jdi(e >>> 8, i + 1, x); } if (e & 128) return; } };
    jdi(1, 0, ''); if (out.length < 2) return out[0] || null; this.f ||= new Map(this.bezna.map((w, i) => [w, i])); return out.sort((a, b) => (this.f.get(a) ?? 1e6) - (this.f.get(b) ?? 1e6))[0];
  }
  // běžná slova, která jdou složit z nabídky
  slozitelna(rack, volna) {
    const n = {}; for (const c of rack) n[c] = (n[c] || 0) + 1; const o = [];
    for (const w of this.bezna) { if (w.length < 2 || w.length > rack.length) continue; const m = {}; let ok = true; for (const c0 of w) { const c = volna ? FOLD[c0] || c0 : c0; if ((m[c] = (m[c] || 0) + 1) > (n[c] || 0)) { ok = false; break; } } if (ok) o.push(w); }
    return o;
  }
  // nabídka písmen: základ je běžné delší slovo (vždy jde složit něco pěkného), zbytek podle četnosti a s rozumným počtem samohlásek
  nabidka(n, volna, rnd = Math.random) {
    const min = n <= 8 ? 5 : n <= 10 ? 6 : 7, max = n <= 8 ? 7 : n <= 10 ? 8 : 9; this.zaklady ||= {}; const Z = this.zaklady[n] ||= this.bezna.slice(0, 22000).filter(w => w.length >= min && w.length <= max && !/[qwxó]/.test(w));
    const w = Z[Math.floor(rnd() * Z.length)], r = [...w].map(c => volna ? FOLD[c] || c : c), V = VAHY[volna ? 'volna' : 'presna'], chci = Math.round(n * .42);
    while (r.length < n) { const sam = r.filter(c => VOW.has(c)).length, zb = n - r.length, c = V[Math.floor(rnd() * V.length)]; if (VOW.has(c) ? sam >= chci + 1 : chci - sam >= zb) continue; if (r.filter(x => x === c).length >= 2) continue; r.push(c); }
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r.join('');
  }
}
export function jdeSlozit(s, rack) { const r = [...rack]; for (const c of s) { const i = r.indexOf(c); if (i < 0) return false; r.splice(i, 1); } return true; }

// ---- režimy a nastavení
export const REZIMY = { rytiri: 'boj', carodejove: 'boj', cepele: 'boj', pirati: 'boj', vesmir: 'boj', fotbal: 'sport', hokej: 'sport' };
export const VOLBY = { pismen: [8, 10, 12], cas: [0, 20, 30, 45, 60], delka: [0, 1, 2] };
const ZIVOTY = [50, 80, 130], GOLY = [2, 3, 5], KOL = [8, 12, 18];   // zápas končí nejpozději po KOL kolech, pak rozhoduje stav
export function nastaveni(o = {}, bot = false) {
  o = o && typeof o === 'object' ? o : {}; const z = (k, d) => VOLBY[k].includes(o[k]) ? o[k] : d;
  return { rezim: Object.hasOwn(REZIMY, o.rezim) ? o.rezim : 'rytiri', pismen: z('pismen', 10), cas: z('cas', 45) || (bot ? 0 : 45), delka: z('delka', 1), volna: o.volna !== false };
}
// síla podle délky slova; zlaté písmeno se počítá jako jedno navíc
export const SILA = [0, 0, 4, 7, 11, 16, 22, 29, 37, 46, 56, 66, 78, 90];
export const hodnota = w => w ? w.len + (w.zlate ? 1 : 0) : 0;
// okno pro obranu v ms od ideálního okamžiku: vlastní delší slovo pomáhá, soupeřovo ho zužuje
export function okno(utok, obrana, strela) { const g = Math.max(75, Math.min(270, 165 + 17 * obrana - 13 * utok)) * (strela ? .7 : 1); return [Math.round(g * .42), Math.round(g)]; }
// 2 = dokonalý blok, 1 = částečný, 0 = zásah
export const kvalita = (off, w) => typeof off === 'number' && isFinite(off) ? Math.abs(off) <= w[0] ? 2 : Math.abs(off) <= w[1] ? 1 : 0 : 0;

export const BOTI = [
  { jmeno: 'Lehký', od: 2, do: 4, nic: .14, dok: .05, cast: .22 }, { jmeno: 'Střední', od: 4, do: 5, nic: .05, dok: .12, cast: .36 },
  { jmeno: 'Těžký', od: 5, do: 7, nic: .01, dok: .24, cast: .42 }, { jmeno: 'Mistr', od: 7, do: 12, nic: 0, dok: .36, cast: .42 }];
export function botSlovo(sl, rack, volna, u, rnd = Math.random) {
  const b = BOTI[u]; if (rnd() < b.nic) return ''; const W = sl.slozitelna(rack, volna); if (!W.length) return ''; let c = W.filter(w => w.length >= b.od && w.length <= b.do);
  if (u === 3) { const m = Math.max(...W.map(w => w.length)); c = W.filter(w => w.length >= m - (rnd() < .35 ? 1 : 0)); } else if (!c.length) { const m = W.filter(w => w.length < b.od); c = m.length ? m : W; }
  const w = c[Math.floor(rnd() * c.length)]; return volna ? bezHacku(w) : w;
}

// časy fází v ms (počítají se i s animací v prohlížeči)
export const T = { start: 3400, odhal: 3900, akce: 3300, prihraj: 3000, konec: 900, navic: 1300 };

// Jedna partie dvou hráčů. posli(i, zprava) doručuje hráči i, i = -1 oběma. tik() se volá zhruba po 50 ms.
export class Zapas {
  constructor({ slovnik, cfg, posli, bot = -1, cas = () => Date.now(), rnd = Math.random, konec = () => { } }) { Object.assign(this, { sl: slovnik, cfg, posli, bot, cas, rnd, konec, f: 'ceka', n: 0, zac: cas() }); this.nuluj(); }
  get maxKol() { return KOL[this.cfg.delka]; }
  get sport() { return REZIMY[this.cfg.rezim] === 'sport'; }
  nuluj() { this.max = this.sport ? GOLY[this.cfg.delka] : ZIVOTY[this.cfg.delka]; this.body = this.sport ? [0, 0] : [this.max, this.max]; this.poz = 0; this.n = 0; this.slova = [null, null]; this.zam = [false, false]; this.rack = ''; this.zlate = -1; this.fronta = []; this.utok = null; this.vys = null; this.nej = ['', '']; this.stat = [{ slov: 0, pis: 0, blok: 0 }, { slov: 0, pis: 0, blok: 0 }]; this.drive = []; this.plan = null; this.zac = this.cas(); }
  po(ms, fn) { this.plan = [this.cas() + ms, fn]; }
  start() { this.nuluj(); this.f = 'start'; this.posli(-1, { t: 'start' }); this.po(T.start, () => this.kolo()); }
  tik() { if (this.plan && this.cas() >= this.plan[0]) { const f = this.plan[1]; this.plan = null; f(); } }
  zbyva() { return this.f === 'slovo' && this.cfg.cas ? Math.max(0, this.doKdy - this.cas()) : 0; }
  // stav pro (znovu)připojeného hráče – soupeřovo slovo se do vyhodnocení neposílá
  pohled(i) { return { cfg: this.cfg, faze: this.f, n: this.n, max: this.max, maxKol: this.maxKol, body: this.body, poz: this.poz, rack: this.f === 'slovo' ? this.rack : '', zlate: this.zlate, zbyva: this.zbyva(), moje: i >= 0 ? this.slova[i] : null, zam: this.zam, vys: this.vys, nej: this.nej, stat: this.stat }; }
  uloz() { return { body: this.body, poz: this.poz, n: this.n, nej: this.nej, stat: this.stat }; }
  obnov(o) { const c = (x, a, b, d) => Number.isInteger(x) ? Math.max(a, Math.min(b, x)) : d; if (!o) return; if (Array.isArray(o.body)) this.body = this.body.map((v, i) => this.sport ? c(o.body[i], 0, this.max - 1, 0) : c(o.body[i], 1, this.max, v)); this.poz = c(o.poz, -2, 2, 0); this.n = c(o.n, 0, this.maxKol - 1, 0); if (Array.isArray(o.nej)) this.nej = o.nej.map(x => String(x || '').slice(0, 12)); }
  kolo() {
    this.n++; this.f = 'slovo'; let r; for (let k = 0; k < 20; k++) { r = this.sl.nabidka(this.cfg.pismen, this.cfg.volna, this.rnd); if (!this.drive.includes(r)) break; } this.drive.push(r); this.rack = r;
    this.zlate = Math.floor(this.rnd() * r.length); this.slova = [null, null]; this.zam = [false, false]; this.doKdy = this.cas() + this.cfg.cas * 1000;
    this.posli(-1, { t: 'kolo', n: this.n, maxKol: this.maxKol, rack: r, zlate: this.zlate, zbyva: this.cfg.cas * 1000 });
    if (this.cfg.cas) this.po(this.cfg.cas * 1000 + T.navic, () => this.odhal());
  }
  // hráč potvrdil slovo; s = písmena z nabídky (malá), z = použil zlaté písmeno
  slovo(i, s, z, n) {
    if (this.f !== 'slovo' || this.zam[i] || n !== this.n) return; s = typeof s === 'string' ? s.toLowerCase().slice(0, 12) : '';
    if (s) { const w = jdeSlozit(s, this.rack) && this.sl.najdi(s, this.cfg.volna); if (!w) return this.posli(i, { t: 'neni', s }); const g = this.rack[this.zlate], k = [...s].filter(c => c === g).length, r = [...this.rack].filter(c => c === g).length; this.slova[i] = { w, s, len: s.length, zlate: k > 0 && (z === true || k === r) }; }
    this.zam[i] = true; this.posli(i, { t: 'mam', w: this.slova[i] }); this.posli(1 - i, { t: 'zamkl' }); this.prvni ??= i;
    if (this.bot === 1 - i) { const b = botSlovo(this.sl, this.rack, this.cfg.volna, this.uroven, this.rnd); this.slova[this.bot] = b ? { w: this.sl.najdi(b, this.cfg.volna), s: b, len: b.length, zlate: b.includes(this.rack[this.zlate]) && this.rnd() < .8 } : null; this.zam[this.bot] = true; }
    if (this.zam[0] && this.zam[1]) this.po(this.bot >= 0 ? 150 : 450, () => this.odhal());
  }
  odhal() {
    if (this.f !== 'slovo') return; if (this.bot >= 0 && !this.zam[this.bot]) { this.slovo(1 - this.bot, '', false, this.n); }
    this.f = 'boj'; const v = this.slova.map(hodnota), W = this.sl.slozitelna(this.rack, this.cfg.volna), m = Math.max(0, ...W.map(w => w.length)), sampion = W.find(w => w.length === m) || '';
    this.slova.forEach((w, i) => { if (!w) return; this.stat[i].slov++; this.stat[i].pis += w.len; if (w.len > this.nej[i].length) this.nej[i] = w.w; });
    const prv = v[0] === v[1] ? this.prvni ?? 0 : v[0] > v[1] ? 0 : 1; this.prvni = undefined; this.fronta = [];
    if (this.sport) { const d = v[0] - v[1], od = this.poz; this.poz = Math.max(-3, Math.min(3, od + Math.sign(d) * Math.min(3, Math.abs(d) + 1))); if (v[0] || v[1]) this.fronta.push({ typ: 'hra', kdo: d ? prv : -1, od, na: this.poz }); if (d && Math.abs(this.poz) === 3 && Math.sign(this.poz) === (prv ? -1 : 1)) this.fronta.push({ typ: 'utok', kdo: prv }); }
    else for (const i of [prv, 1 - prv]) if (v[i]) this.fronta.push({ typ: 'utok', kdo: i });
    this.posli(-1, { t: 'odhal', slova: this.slova, nejlepsi: sampion, prvni: prv }); this.po(T.odhal, () => this.dalsi());
  }
  dalsi() {
    const a = this.fronta.shift(); if (!a) return this.zaver();
    if (a.typ === 'hra') { this.posli(-1, { t: 'hra', ...a }); return this.po(T.prihraj + (a.od !== a.na ? 900 : 0), () => this.dalsi()); }
    const i = a.kdo, v = this.slova.map(hodnota), w = okno(v[i], v[1 - i], this.sport), za = 1150 + Math.floor(this.rnd() * 550);
    this.utok = { kdo: i, w, sila: SILA[v[i]] ?? 90 }; this.f = 'utok'; this.posli(-1, { t: 'utok', kdo: i, len: this.slova[i].len, hod: v[i], sila: this.utok.sila, w, za });
    if (this.bot === 1 - i) { const b = BOTI[this.uroven], x = this.rnd(), off = x < b.dok ? 0 : x < b.dok + b.cast * (this.sport ? .6 : 1) ? w[1] - 1 : 9999; this.po(za + 40, () => this.zasah(off)); } else this.po(za + T.navic, () => this.zasah(null));
  }
  blok(i, off) { if (this.f !== 'utok' || !this.utok || this.utok.kdo === i || this.bot === i) return; this.zasah(Number(off)); }
  zasah(off) {
    const u = this.utok; if (!u) return; this.utok = null; this.f = 'boj'; const o = 1 - u.kdo, q = kvalita(off, u.w); if (q) this.stat[o].blok++; let dmg = 0, gol = false;
    if (this.sport) { gol = q === 0; if (gol) { this.body[u.kdo]++; this.poz = 0; } else this.poz = u.kdo ? -1 : 1; if (gol && this.body[u.kdo] >= this.max) this.fronta = []; }
    else { dmg = q === 2 ? 0 : q === 1 ? Math.ceil(u.sila / 2) : u.sila; this.body[o] = Math.max(0, this.body[o] - dmg); if (!this.body[o]) this.fronta = []; }
    this.posli(-1, { t: 'zasah', kdo: u.kdo, q, dmg, gol, body: [...this.body], poz: this.poz }); this.po(T.akce + (gol ? 900 : 0), () => this.dalsi());
  }
  zaver() {
    const [a, b] = this.body; let w = null; if (this.sport) { if (a >= this.max || b >= this.max) w = a > b ? 0 : 1; } else if (!a || !b) w = a ? 0 : 1; if (w === null && this.n >= this.maxKol) w = a === b ? -1 : a > b ? 0 : 1;
    if (w === null) return this.po(this.slova[0] || this.slova[1] ? 250 : T.konec, () => this.kolo()); this.ukonci(w, 'vyhra');
  }
  ukonci(w, proc) { if (this.f === 'konec') return; this.f = 'konec'; this.plan = null; this.utok = null; this.vys = { w, proc, body: this.body, nej: this.nej, stat: this.stat, kol: this.n }; this.konec(this.vys); this.posli(-1, { t: 'konec', ...this.vys }); }
}
