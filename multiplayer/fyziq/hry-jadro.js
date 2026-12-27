// JÁDRO HER: pravidla všech her pro třídu. Stejný soubor běží na živém serveru (repozitář honzauci, multiplayer/fyziq/hry-jadro.js),
// v prohlížeči učitele při hře nanečisto a při záložním spojení přes PHP. Po změně zkopírovat na server.
// Hra nezná síť: zprávy posílá funkcí posli(id hráče | null pro učitele, zpráva). Správné odpovědi se k žákům dostanou až po odpovědi.
// Verze 2 (pole v ve zprávě ja): volba smí nést p = 0 až 1, jak se povedl dovednostní úkol na telefonu (bez p platí průměr, vliv je omezený),
// zpráva dyn roztočí dynamo, mav pošle z čekárny nebo po hře reakci na tabuli, poslední část hry je finále s dvojnásobnými zisky.
export const VERZE = 2, REAKCI = 5, FINALE = 45000;
export const PROTOKOL = 1, MAX_HRACU = 40, MAX_OTAZEK = 240;
export const HRY = ['blesk', 'banky', 'hlubina', 'elektrarna', 'rakety', 'dira'];
export const RYBY = [
  [['sardinka', 5], ['hvezdice', 8], ['krab', 12]],
  [['meduza', 18], ['chobotnice', 28], ['zelva', 36]],
  [['das', 60], ['krakatice', 90], ['perla', 140], ['truhla', 250]]];
export const HLOUBKY = [20, 200, 2000];
export const ZDROJE = [{ id: 'kolo', p: 1, c: 25 }, { id: 'solar', p: 4, c: 110 }, { id: 'vitr', p: 10, c: 300 }, { id: 'voda', p: 26, c: 900 }, { id: 'geo', p: 70, c: 2800 }];
export const POCASI = { polojasno: {}, slunce: { solar: 2, vitr: .5 }, vitr: { vitr: 2, solar: .5 }, dest: { voda: 2, solar: .5 }, noc: { solar: 0, vitr: 1.5 } };
export const cenaZdroje = (i, ks) => Math.round(ZDROJE[i].c * 1.5 ** ks);
export const vykonZdroje = (i, poc) => ZDROJE[i].p * (POCASI[poc]?.[ZDROJE[i].id] ?? 1);
export const MESIC = 384;   // cíl závodu raket v tisících km
const TREST = 3200, CTENI = 3500, SERIE_MAX = 5, BANKY_MAX = 99999;
const um = p => typeof p === 'number' && Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : .5;
const mez = (x, a, b) => Math.min(b, Math.max(a, x)), cele = (x, a, b, n) => { x = Math.trunc(Number(x)); return Number.isFinite(x) ? mez(x, a, b) : n; };
const text = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const PRID = ['Rychlý', 'Veselý', 'Zvědavý', 'Skákavý', 'Zářivý', 'Tichý', 'Bystrý', 'Kulatý', 'Divoký', 'Ospalý', 'Statečný', 'Hbitý', 'Chytrý', 'Zlatý', 'Modrý', 'Mlsný'];
const PODST = ['Neutron', 'Foton', 'Magnet', 'Proton', 'Elektron', 'Vesmír', 'Atom', 'Kompas', 'Vodič', 'Motor', 'Blesk', 'Satelit', 'Měsíc', 'Laser', 'Volt', 'Newton'];

export const nastaveni = c => { c = c && typeof c === 'object' ? c : {}; return { hra: HRY.includes(c.hra) ? c.hra : 'blesk', min: cele(c.min, 2, 30, 7), pocet: cele(c.pocet, 3, 40, 10), cas: cele(c.cas, 8, 90, 20), rychlost: c.rychlost !== false, tymy: cele(c.tymy, 2, 6, 4), obt: cele(c.obt, 1, 3, 2), nahodna: !!c.nahodna, tema: text(c.tema, 80) }; };
// otázka [znění, [správná, ostatní…], vysvětlení, téma]
export const otazka = q => {
  if (!Array.isArray(q) || !Array.isArray(q[1])) return null; const z = text(q[0], 260), o = [...new Set(q[1].slice(0, 6).map(x => text(x, 130)).filter(Boolean))].slice(0, 4);
  return z && o.length > 1 && text(q[1][0], 130) === o[0] ? { z, o, v: text(q[2], 320), t: text(q[3], 40) } : null;
};

export class Hra {
  constructor({ cfg, posli, ted = Date.now, nahoda = Math.random }) { Object.assign(this, { cfg: nastaveni(cfg), posli, ted, r: nahoda, hraci: new Map(), ot: [], stav: 'cekarna', dalsiId: 1, zamek: false }); this.reset(); }
  // ---- pomocné ----
  reset() { this.beh = 0; this.odkdy = 0; this.pauza = false; this.st = []; this.udal = null; this.f = null; this.tymy = []; this.spin = true; this.poslStav = this.poslPor = 0; this.cislo = 0; this.vysledky = null; this.fin = false; }
  // finále: posledních 45 s (u krátkých her pětina) se zisky násobí dvěma
  finale() { return !['blesk', 'dira'].includes(this.cfg.hra) && this.zbyva() <= Math.min(FINALE, this.cfg.min * 12000); }
  x2() { return this.fin ? 2 : 1; }
  cas() { return this.beh + (this.stav === 'hra' && !this.pauza ? this.ted() - this.odkdy : 0); }
  zbyva() { return Math.max(0, this.cfg.min * 60000 - this.cas()); }
  michej(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  vaha(v) { let x = this.r() * v.reduce((s, y) => s + y[1], 0); for (const y of v) if ((x -= y[1]) < 0) return y[0]; return v[0][0]; }
  ucitel(m) { this.posli(null, m); }
  vsem(m) { for (const h of this.hraci.values()) if (h.on) this.posli(h.id, m); }
  faze(h, faze, m) { h.faze = faze; h.posl = m; if (h.on) this.posli(h.id, m); }
  zprava_(k, h, x = {}) { this.ucitel({ t: 'zpr', k, h: h?.id, ...x }); }
  aktivni() { return [...this.hraci.values()].filter(h => h.on); }
  body(h) { if (this.cfg.hra === 'elektrarna' && h.d) this.dopocti(h); return Math.round(h.body); }
  poradi() { return [...this.hraci.values()].filter(h => h.d).map(h => ({ h, b: this.body(h) })).sort((a, b) => b.b - a.b || a.h.id - b.h.id); }
  kdo(h) { return { id: h.id, nick: h.nick, av: h.av, on: h.on, tym: h.tym }; }
  seznam() { this.ucitel({ t: 'hraci', h: [...this.hraci.values()].map(h => this.kdo(h)), zamek: this.zamek }); }

  // ---- hráči ----
  pripoj(klic, nick, av) {
    let h = [...this.hraci.values()].find(x => x.klic === klic);
    if (!h) {
      if (this.zamek) return { chyba: 'zamek' }; if (this.hraci.size >= MAX_HRACU) return { chyba: 'plno' };
      let n = this.cfg.nahodna ? '' : text(nick, 16); const jsou = new Set([...this.hraci.values()].map(x => x.nick.toLowerCase()));
      if (!n) for (let i = 0; i < 60 && (!n || jsou.has(n.toLowerCase())); i++) n = `${PRID[Math.floor(this.r() * PRID.length)]} ${PODST[Math.floor(this.r() * PODST.length)]}`;
      let u = n; for (let i = 2; jsou.has(u.toLowerCase()); i++) u = `${n} ${i}`;
      h = { id: this.dalsiId++, klic, nick: u, av: [cele(av?.[0], 0, 7, 0), cele(av?.[1], 0, 9, 0)], on: true, body: 0, tym: -1, faze: 'ceka', d: null }; this.hraci.set(h.id, h);
      if (this.stav === 'hra') this.zaradit(h);
    }
    h.on = true; this.seznam(); this.posli(h.id, this.pohled(h)); if (this.stav === 'hra') { if (h.posl) this.posli(h.id, h.posl); else if (this.cfg.hra !== 'blesk') this.dalsi(h); } else if (this.stav === 'konec' && h.posl) this.posli(h.id, h.posl);
    return { h };
  }
  odpoj(id) { const h = this.hraci.get(id); if (!h) return; h.on = false; this.seznam(); }
  vyhod(id) { const h = this.hraci.get(id); if (!h) return; this.posli(id, { t: 'vyhozen' }); this.hraci.delete(id); this.spin = true; this.seznam(); }
  pohled(h) { return { t: 'ja', v: VERZE, fin: this.fin, stav: this.stav, hra: this.cfg.hra, id: h.id, nick: h.nick, av: h.av, tym: h.tym, tymu: this.tymy.length, b: h.d ? this.body(h) : 0, zb: this.zbyva(), p: this.pauza, udal: this.udal && { ...this.udal, zb: this.udal.do - this.cas() }, d: this.verejne(h) }; }
  verejne(h) { if (!h.d) return null; const k = this.cfg.hra; return k === 'elektrarna' ? this.sit(h) : k === 'hlubina' ? { trup: h.d.trup } : k === 'banky' ? { stit: h.d.stit } : k === 'rakety' ? this.tymStav(h) : k === 'dira' ? { r: this.dira.r, stit: this.dira.stit } : {}; }
  zaradit(h) {
    Object.assign(h, { body: 0, serie: 0, spravne: 0, spatne: 0, q: null, n: 0, zod: 0, vrat: [], balik: [], posl: null, faze: 'ceka', chyby: [] });
    h.d = { stit: 0, trup: 0, ks: [0, 0, 0, 0, 0], ucet: 0, t: this.cas() };
    if (this.cfg.hra === 'rakety') { const p = this.tymy.map((t, i) => [[...this.hraci.values()].filter(x => x !== h && x.tym === i).length, i]).sort((a, b) => a[0] - b[0]); h.tym = p[0][1]; } else h.tym = -1;
  }

  // ---- učitel ----
  prikaz(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'otazky' && this.stav !== 'hra') { if (m.od === 0) this.ot = []; for (const q of Array.isArray(m.q) ? m.q.slice(0, 40) : []) { const o = otazka(q); if (o && this.ot.length < MAX_OTAZEK) this.ot.push(o); } return this.ucitel({ t: 'otazek', n: this.ot.length }); }
    if (m.t === 'start' && this.stav === 'cekarna') return this.start();
    if (m.t === 'pauza' && this.stav === 'hra') return this.zastav(!this.pauza);
    if (m.t === 'dal' && this.stav === 'hra' && this.cfg.hra === 'blesk') return this.bleskDal();
    if (m.t === 'konec' && this.stav === 'hra') return this.konec(true);
    if (m.t === 'vyhod') return this.vyhod(m.id);
    if (m.t === 'zamek') { this.zamek = !!m.z; return this.seznam(); }
    if (m.t === 'znovu' && this.stav !== 'hra') { if (m.cfg) this.cfg = nastaveni(m.cfg); this.reset(); this.stav = 'cekarna'; for (const h of [...this.hraci.values()]) if (!h.on) this.hraci.delete(h.id); else Object.assign(h, { body: 0, tym: -1, d: null, posl: null, faze: 'ceka' }); this.ucitel(this.pohledU()); for (const h of this.aktivni()) this.posli(h.id, this.pohled(h)); return this.seznam(); }
  }
  pohledU() { return { t: 'ucitel', v: VERZE, fin: this.fin, stav: this.stav, cfg: this.cfg, n: this.ot.length, p: this.pauza, zb: this.zbyva(), zamek: this.zamek }; }
  vsechnoU() { this.ucitel(this.pohledU()); this.seznam(); if (this.stav === 'hra') { if (this.f) this.ucitel(this.bleskU()); if (this.udal) this.ucitel({ t: 'udal', ...this.udal, zb: this.udal.do - this.cas() }); this.posliStav(); } if (this.vysledky) this.ucitel(this.vysledky); }
  start() {
    if (!this.ot.length) return this.ucitel({ t: 'chyba', k: 'otazky' }); if (!this.aktivni().length) return this.ucitel({ t: 'chyba', k: 'hraci' });
    this.reset(); this.stav = 'hra'; this.odkdy = this.ted(); this.st = this.ot.map(() => [0, 0]); const L = this.michej([...this.hraci.values()]);
    if (this.cfg.hra === 'rakety') { this.tymy = Array.from({ length: Math.min(this.cfg.tymy, Math.max(2, L.length)) }, () => ({ v: 0, stit: 0, cil: 0 })); L.forEach(h => { h.tym = -1; }); }
    if (this.cfg.hra === 'dira') this.dira = { r: 55, stit: 0, bat: 0, t: 0, min: 55, tah: .45 * 7 / this.cfg.min };
    L.forEach(h => this.zaradit(h)); if (this.cfg.hra === 'elektrarna') this.udal = { k: 'pocasi', x: 'polojasno', dal: 'slunce', do: 25000 }; else if (this.cfg.hra === 'hlubina') this.udal = { k: 'klid', do: 45000 };
    this.ucitel(this.pohledU()); this.seznam(); for (const h of this.aktivni()) this.posli(h.id, this.pohled(h));
    if (this.cfg.hra === 'blesk') { this.poradiOt = this.michej(this.ot.map((_, i) => i)).slice(0, this.cfg.pocet); this.bleskDal(); } else for (const h of this.aktivni()) this.dalsi(h);
    this.posliStav();
  }
  zastav(p) { if (p === this.pauza) return; if (p) { this.beh = this.cas(); this.pauza = true; } else { this.pauza = false; this.odkdy = this.ted(); } const m = { t: 'pauza', p, zb: this.zbyva() }; this.ucitel(m); this.vsem(m); if (this.f) this.ucitel(this.bleskU()); }

  // ---- otázky vlastním tempem ----
  dalsi(h) {
    h.chce = false; let i = -1; if (h.vrat.length && h.vrat[0][1] <= h.zod) i = h.vrat.shift()[0];
    else { if (!h.balik.length) { h.balik = this.michej(this.ot.map((_, k) => k)); if (h.balik.length > 1 && h.balik.at(-1) === h.q?.i) h.balik.unshift(h.balik.pop()); } i = h.balik.pop(); }
    const o = this.ot[i], perm = this.michej(o.o.map((_, k) => k)); h.q = { i, perm, od: this.cas() }; h.n++;
    this.faze(h, 'ot', { t: 'ot', n: h.n, z: o.z, o: perm.map(k => o.o[k]), s: h.serie });
  }
  zprava(id, m) {
    const h = this.hraci.get(id); if (h && m?.t === 'mav') { const c = this.ted(), e = cele(m.e, 0, REAKCI - 1, 0); if (this.stav !== 'hra' && c - (h.mav || 0) > 350) { h.mav = c; this.ucitel({ t: 'mav', id: h.id, e }); } return; }
    if (!h || !m || this.stav !== 'hra' || this.pauza || !h.d) return; const c = this.cas();
    if (this.cfg.hra === 'blesk') { if (m.t === 'odp') this.bleskOdp(h, m); return; }
    if (m.t === 'kup' && this.cfg.hra === 'elektrarna') return this.kup(h, m.i);
    if (m.t === 'odp' && h.faze === 'ot' && m.n === h.n && Number.isInteger(m.i) && m.i >= 0 && m.i < h.q.perm.length) {
      if (c - h.q.od < 250) return; const o = this.ot[h.q.i], ok = h.q.perm[m.i] === 0, v = { t: 'vysl', ok, i: m.i, s: h.q.perm.indexOf(0), v: o.v }; h.zod++; this.st[h.q.i][ok ? 0 : 1]++;
      if (!ok) { h.serie = 0; h.spatne++; h.vrat.push([h.q.i, h.zod + 3]); h.do = c + TREST; if (this.cfg.hra === 'elektrarna') v.sit = this.sit(h); return this.faze(h, 'dal', { ...v, za: TREST }); }
      h.serie++; h.spravne++; h.do = c + 500; this.spin = true; v.serie = h.serie; this.odmena(h, v); return;
    }
    if (m.t === 'dal' && h.faze === 'dal') { if (c < h.do) { h.chce = true; return; } return this.dalsi(h); }
    if (m.t === 'dyn' && this.cfg.hra === 'elektrarna') return this.dynamo(h, m.p);
    if (m.t === 'vol' && h.faze === 'volba') return this.volba(h, m.i, um(m.p));
    if (m.t === 'cil' && h.faze === 'cil') return this.zasah(h, m.id);
  }
  nas(h) { return 1 + .1 * Math.min(SERIE_MAX, h.serie - 1); }
  odmena(h, v) {
    const k = this.cfg.hra; v.b = this.body(h);
    if (k === 'elektrarna') { this.dopocti(h); const z = Math.round((20 + 2 * h.d.ks.reduce((s, n, i) => s + n * ZDROJE[i].p, 0)) * this.nas(h)) * this.x2(); h.body += z; h.d.ucet += z; h.do = 0; h.d.dyn = z; return this.faze(h, 'dal', { ...v, zisk: z, sit: this.sit(h), b: Math.round(h.body) }); }
    if (k === 'banky') h.d.banky = [0, 1, 2].map(() => this.banka(h));
    if (k === 'hlubina') { if (h.serie % 5 === 0 && h.d.trup < 3) { h.d.trup++; v.novy = 1; } v.trup = h.d.trup; v.sance = this.sance(h); v.priliv = this.udal?.k === 'priliv'; }
    if (k === 'rakety') v.tym = this.tymStav(h); if (k === 'dira') v.dira = { r: this.dira.r, stit: this.dira.stit, bat: this.dira.bat };
    this.faze(h, 'volba', v);
  }
  zisk(h, m, prodleva = 900) { h.body = mez(h.body, 0, BANKY_MAX * 10); h.do = this.cas() + prodleva; this.spin = true; this.faze(h, 'dal', { t: 'zisk', b: this.body(h), za: prodleva, ...m }); }
  volba(h, i, p = .5) {
    const k = this.cfg.hra; i = cele(i, 0, 2, -1); if (i < 0) return;
    if (k === 'banky') return this.otevri(h, i); if (k === 'hlubina') return this.lov(h, i, p);
    if (k === 'rakety') return this.raketa(h, i, p); if (k === 'dira') return this.motor(h, i, p);
  }

  // ---- Tři baňky: každá skrývá něco jiného ----
  banka(h) {
    const L = this.poradi(), prvni = L[0]?.h === h, jini = L.some(x => x.h !== h && x.h.on && x.b > 0), konec = this.zbyva() < 20000;
    const k = h.body < 40 ? 'plus' : this.vaha([['plus', 50], ['pul', 10], ['dvoj', prvni ? 1 : 6], ['unik', 10], ['stit', h.d.stit ? 0 : 7], ['krad', jini ? 13 : 0], ['vym', jini && !prvni && !konec ? 4 : 0]]);
    return [k, k === 'plus' ? 5 * Math.round((20 + 80 * this.r() ** 2) * this.nas(h) / 5) * this.x2() : 0];
  }
  otevri(h, i) {
    const B = h.d.banky, [k, n] = B[i], b0 = h.body; let x = {};
    if (k === 'krad' || k === 'vym') { const C = this.michej(this.poradi().filter(q => q.h !== h && q.h.on && q.b > 0)).slice(0, 4).sort((a, b) => b.b - a.b); if (C.length) { h.d.akce = k; h.d.cile = C.map(q => q.h.id); return this.faze(h, 'cil', { t: 'cil', k, i, banky: B, c: C.map(q => ({ id: q.h.id, nick: q.h.nick, av: q.h.av, b: q.b })) }); } h.body += 40; x = { nahrada: 1 }; }
    if (k === 'plus') h.body += n; if (k === 'pul') h.body = Math.round(h.body * 1.5); if (k === 'dvoj') { h.body *= 2; this.zprava_('dvoj', h); } if (k === 'unik') h.body = Math.round(h.body * .75); if (k === 'stit') h.d.stit = 1;
    this.zisk(h, { k, i, banky: B, d: Math.round(h.body - b0), stit: h.d.stit, ...x });
  }
  zasah(h, id) {
    if (!h.d.cile?.includes(id)) return; const c = this.hraci.get(id), k = h.d.akce, b0 = h.body; h.d.cile = null;
    if (!c?.d) return this.zisk(h, { k, d: 0, minul: 1 });
    if (c.d.stit) { c.d.stit = 0; this.posli(c.id, { t: 'rana', k: 'stit', kdo: h.nick, b: this.body(c), stit: 0 }); this.zprava_('stit', h, { c: c.id }); return this.zisk(h, { k, d: 0, blok: c.nick }); }
    if (k === 'krad') { const n = Math.max(1, Math.round(c.body * .2)); c.body = Math.max(0, c.body - n); h.body += n; this.posli(c.id, { t: 'rana', k, kdo: h.nick, n, b: this.body(c) }); this.zprava_(k, h, { c: c.id, n }); }
    else { [h.body, c.body] = [c.body, h.body]; this.posli(c.id, { t: 'rana', k, kdo: h.nick, b: this.body(c) }); this.zprava_(k, h, { c: c.id }); }
    this.zisk(h, { k, d: Math.round(h.body - b0), kdo: c.nick });
  }

  // ---- Lov v hlubině: čím hlouběji, tím vzácnější úlovek a větší riziko ----
  sance(h) { return [100, 70 + 7 * h.d.trup, 40 + 8 * h.d.trup]; }
  lov(h, i, p) {
    const x2 = (this.udal?.k === 'priliv' ? 2 : 1) * this.x2();
    if (this.r() * 100 >= this.sance(h)[i] + (i ? 30 * (p - .5) : 0)) { const z = i === 2 ? Math.round(h.body * .1) : 0; h.body -= z; return this.zisk(h, { k: 'nic', i, d: -z }); }
    const R = RYBY[i], j = this.vaha(R.map((_, q) => [q, [[50, 32, 18], [50, 32, 18], [48, 32, 14, 6]][i][q]])), z = Math.round(R[j][1] * x2 * this.nas(h)); h.body += z;
    if (i === 2 && j > 1) this.zprava_('ulovek', h, { r: R[j][0], n: z }); this.zisk(h, { k: 'ryba', r: R[j][0], i, d: z, x2 }, 1100);
  }

  // ---- Elektrárna: výkon v kW krát čas v sekundách je energie v kJ ----
  dopocti(h) { const c = this.cas(), dt = (c - h.d.t) / 1000; if (dt > 0) { const e = this.vykon(h) * dt; h.body += e; h.d.ucet += e; h.d.t = c; } }
  vykon(h) { const p = this.udal?.x || 'polojasno'; return h.d.ks.reduce((s, n, i) => s + n * vykonZdroje(i, p), 0); }
  sit(h) { this.dopocti(h); return { ks: [...h.d.ks], ucet: Math.floor(h.d.ucet), p: this.vykon(h), e: Math.round(h.body) }; }
  kup(h, i) { i = cele(i, 0, ZDROJE.length - 1, -1); if (i < 0) return; this.dopocti(h); const c = cenaZdroje(i, h.d.ks[i]); if (h.d.ucet < c || h.d.ks[i] >= 30) return; h.d.ucet -= c; h.d.ks[i]++; this.spin = true; if (h.d.ks[i] === 1 && i > 2) this.zprava_('zdroj', h, { z: ZDROJE[i].id }); this.posli(h.id, { t: 'sit', koupil: i, ...this.sit(h) }); }

  // dynamo: jednou po každé správné odpovědi, nejvýš 60 % energie z ní
  dynamo(h, p) { if (!h.d.dyn || h.faze !== 'dal') return; this.dopocti(h); const z = Math.round(h.d.dyn * .6 * um(p)); h.d.dyn = 0; h.body += z; h.d.ucet += z; this.spin = true; this.posli(h.id, { t: 'sit', dyn: z, ...this.sit(h) }); }

  // ---- Závod raket: týmy letí k Měsíci ----
  tymStav(h) { const t = this.tymy[h.tym]; return t && { i: h.tym, v: Math.round(t.v), stit: t.stit, por: 1 + this.tymy.filter(x => x.v > t.v).length, z: this.tymy.length, nej: this.souper(h.tym) }; }
  souper(i) { const L = this.tymy.map((t, k) => [t.v, k]).filter(x => x[1] !== i).sort((a, b) => b[0] - a[0]); return L[0]?.[1] ?? -1; }
  raketa(h, i, p) {
    const t = this.tymy[h.tym], clenu = i => Math.max(1, [...this.hraci.values()].filter(x => x.tym === i && x.d).length), krok = 5 * (MESIC / (4.2 * 5 * this.cfg.min)) * .9 * (.7 + .6 * p) * (this.fin ? 1.5 : 1);
    if (i === 0) { const z = krok * this.nas(h) / clenu(h.tym); t.v += z; h.body += Math.round(10 * this.nas(h)); if (t.v >= MESIC && !t.cil) { t.cil = 1; this.tymStavVsem(); this.zisk(h, { k: 'palivo', d: z, tym: this.tymStav(h) }); this.zprava_('mesic', h, { tym: h.tym }); return this.konec(); } this.zisk(h, { k: 'palivo', d: z, tym: this.tymStav(h) }); }
    else if (i === 1) { if (t.stit >= 3) t.v += krok * .5 / clenu(h.tym); else t.stit++; h.body += 10; this.zisk(h, { k: 'stit', d: 0, tym: this.tymStav(h) }); }
    else { const c = this.souper(h.tym), s = this.tymy[c]; if (!s) return; h.body += 10; if (s.stit) { s.stit--; this.zprava_('odraz', h, { tym: h.tym, c }); this.zisk(h, { k: 'meteor', blok: 1, c, d: 0, tym: this.tymStav(h) }); } else { const z = Math.min(s.v, krok * .6 / clenu(c)); s.v -= z; this.zprava_('meteor', h, { tym: h.tym, c, n: Math.round(z) }); this.zisk(h, { k: 'meteor', c, d: z, tym: this.tymStav(h) }); } }
    this.tymStavVsem();
  }
  tymStavVsem() { this.spin = true; }

  // ---- Únik z černé díry: celá třída proti gravitaci. r = vzdálenost v %, 0 = pohlceni, 100 = unikli ----
  motor(h, i, p) {
    const d = this.dira, n = Math.max(1, this.aktivni().length); h.body += Math.round(10 * this.nas(h)); if (i === 2) return;
    if (i === 0) { const z = 11 * 7 / this.cfg.min * this.nas(h) / n * (.7 + .6 * p); d.r = Math.min(100, d.r + z); d.tah += z / 25; this.zisk(h, { k: 'motor', d: z, dira: { r: d.r, stit: d.stit, bat: d.bat } }); }
    else { d.bat += 100 / Math.max(3, n * 1.1) * (.7 + .6 * p); if (d.bat >= 100) { d.bat = 0; d.stit = Math.max(d.stit, this.cas()) + 12000; this.zprava_('pole', h); this.vsem({ t: 'udal', k: 'pole', zb: d.stit - this.cas() }); this.ucitel({ t: 'udal', k: 'pole', zb: d.stit - this.cas() }); } this.zisk(h, { k: 'baterie', d: 0, dira: { r: d.r, stit: d.stit, bat: d.bat } }); }
    if (d.r >= 100) this.konec();
  }

  // ---- Blesk: všichni odpovídají na stejnou otázku ----
  bleskDal() {
    const c = this.cas(); if (this.f?.k === 'cteni') { this.f.do = c; return this.bleskTik(); } if (this.f?.k === 'odp') return this.bleskKonecOt();
    if (this.cislo >= this.poradiOt.length) return this.konec();
    const i = this.poradiOt[this.cislo++], o = this.ot[i], perm = this.michej(o.o.map((_, k) => k)); this.f = { k: 'cteni', i, perm, do: c + CTENI, dvoj: this.cislo === this.poradiOt.length && this.poradiOt.length > 3 };
    for (const h of this.hraci.values()) if (h.d) { h.odp = null; this.faze(h, 'cteni', { t: 'cteni', n: this.cislo, z: this.poradiOt.length, dvoj: this.f.dvoj, zb: CTENI, s: h.serie }); } this.ucitel(this.bleskU());
  }
  bleskTik() { const f = this.f, c = this.cas(); if (!f) return; if (f.k === 'cteni' && c >= f.do) { f.k = 'odp'; f.od = c; f.do = c + this.cfg.cas * 1000; for (const h of this.hraci.values()) if (h.d) this.faze(h, 'ot', { t: 'ot', n: this.cislo, z: this.ot[f.i].z, o: f.perm.map(k => this.ot[f.i].o[k]), zb: this.cfg.cas * 1000, cel: this.cfg.cas * 1000, s: h.serie }); this.ucitel(this.bleskU()); } else if (f.k === 'odp' && (c >= f.do || this.aktivni().filter(h => h.d).every(h => h.odp))) this.bleskKonecOt(); }
  bleskOdp(h, m) { const f = this.f; if (f?.k !== 'odp' || h.odp || h.faze !== 'ot' || m.n !== this.cislo || !Number.isInteger(m.i) || m.i < 0 || m.i >= f.perm.length) return; h.odp = { i: m.i, za: this.cas() - f.od }; this.faze(h, 'mam', { t: 'mam', i: m.i }); this.ucitel({ t: 'odpovedi', n: this.bleskOdpovedi(), z: this.aktivni().filter(x => x.d).length }); }
  bleskOdpovedi() { return [...this.hraci.values()].filter(h => h.odp).length; }
  bleskKonecOt() {
    const f = this.f, o = this.ot[f.i], s = f.perm.indexOf(0), cel = this.cfg.cas * 1000, pred = this.poradi().map(x => x.h.id); f.k = 'vyhodnoceni'; f.poc = f.perm.map(() => 0); f.s = s;
    for (const h of this.hraci.values()) { if (!h.d) continue; const a = h.odp, ok = !!a && a.i === s; if (a) { f.poc[a.i]++; this.st[f.i][ok ? 0 : 1]++; } h.zisk = 0; if (ok) { h.serie++; h.spravne++; h.zisk = (Math.round(this.cfg.rychlost ? 1000 - 500 * mez(a.za / cel, 0, 1) : 1000) + 100 * Math.min(SERIE_MAX, h.serie - 1)) * (f.dvoj ? 2 : 1); h.body += h.zisk; } else { h.serie = 0; if (a) h.spatne++; } }
    const Y = [...this.hraci.values()].filter(h => h.d && h.odp?.i === s).sort((a, b) => a.odp.za - b.odp.za)[0]; f.nej = Y ? [Y.id, Y.odp.za] : null; const L = this.poradi(); f.zeb = L.slice(0, 5).map((x, i) => [x.h.id, x.b, x.h.zisk, pred.indexOf(x.h.id) - i]);
    L.forEach((x, i) => this.faze(x.h, 'vysl', { t: 'vysl', ok: x.h.zisk > 0, nic: !x.h.odp, i: x.h.odp?.i ?? -1, s, spr: o.o[0], v: o.v, zisk: x.h.zisk, serie: x.h.serie, b: x.b, por: i + 1, z: L.length, nad: i ? [L[i - 1].h.nick, L[i - 1].b - x.b] : null }));
    this.ucitel(this.bleskU()); this.posliStav();
  }
  bleskU() { const f = this.f, o = this.ot[f.i]; return { t: 'blesk', k: f.k, n: this.cislo, z: this.poradiOt.length, ot: o.z, o: f.k === 'cteni' ? [] : f.perm.map(k => o.o[k]), dvoj: f.dvoj, zb: Math.max(0, f.do - this.cas()), cel: this.cfg.cas * 1000, odp: this.bleskOdpovedi(), hr: this.aktivni().filter(h => h.d).length, ...(f.k === 'vyhodnoceni' ? { s: f.s, poc: f.poc, v: o.v, zeb: f.zeb, nej: f.nej, posledni: this.cislo >= this.poradiOt.length } : {}) }; }

  // ---- čas, události a stav ----
  tik() {
    if (this.stav !== 'hra' || this.pauza) return; const c = this.cas(), k = this.cfg.hra;
    if (k === 'blesk') { this.bleskTik(); if (this.stav !== 'hra') return; }
    else { if (this.zbyva() <= 0) return this.konec(); if (!this.fin && this.finale()) { this.fin = true; const m = { t: 'fin', zb: this.zbyva() }; this.ucitel(m); this.vsem(m); } for (const h of this.hraci.values()) if (h.chce && h.faze === 'dal' && c >= h.do) this.dalsi(h); }
    if (k === 'dira') { const d = this.dira, dt = (c - d.t) / 1000, cel = this.cfg.min * 60000; d.t = c; const o = this.cfg.obt - 1; if (c > d.stit) d.r -= dt * ([.82, .95, 1.08][o] * d.tah + [.16, .22, .28][o] * 7 / this.cfg.min * (.7 + .6 * c / cel)); d.tah *= Math.exp(-dt / 25); d.min = Math.min(d.min, d.r); if (d.r <= 0) { d.r = 0; return this.konec(); } }
    if (this.udal && c >= this.udal.do) {
      if (k === 'elektrarna') { for (const h of this.hraci.values()) if (h.d) this.dopocti(h); const x = this.udal.dal, V = Object.keys(POCASI).filter(y => y !== x); this.udal = { k: 'pocasi', x, dal: V[Math.floor(this.r() * V.length)], do: c + 25000 }; }
      else this.udal = this.udal.k === 'priliv' ? { k: 'klid', do: c + 45000 } : { k: 'priliv', do: c + 15000 };
      const m = { t: 'udal', ...this.udal, zb: this.udal.do - c }; this.ucitel(m); for (const h of this.aktivni()) this.posli(h.id, k === 'elektrarna' && h.d ? { ...m, sit: this.sit(h) } : m);
    }
    const zive = k === 'elektrarna' || k === 'dira';
    if (c - this.poslStav > (zive ? 1000 : 400) && (this.spin || zive)) this.posliStav();
    if (k !== 'blesk' && c - this.poslPor > 2500) { this.poslPor = c; const L = this.poradi(); L.forEach(({ h, b }, i) => { if (!h.on) return; const m = { t: 'por', i: i + 1, z: L.length, b }; if (k === 'rakety') m.tym = this.tymStav(h); if (k === 'dira') m.dira = { r: +this.dira.r.toFixed(1), bat: this.dira.bat }; const s = JSON.stringify(m); if (s !== h.poslPor) { h.poslPor = s; this.posli(h.id, m); } }); }
  }
  posliStav() { this.poslStav = this.cas(); this.spin = false; const k = this.cfg.hra, m = { t: 'stav', zb: this.zbyva(), b: this.poradi().map(({ h, b }) => { const r = [h.id, b, h.spravne, h.spatne]; if (k === 'elektrarna') r.push(Math.round(this.vykon(h)), h.d.ks); if (k === 'hlubina') r.push(h.d.trup); if (k === 'banky') r.push(h.d.stit); return r; }) }; if (k === 'rakety') m.tymy = this.tymy.map(t => [+t.v.toFixed(1), t.stit]); if (k === 'dira') m.dira = { r: +this.dira.r.toFixed(2), stit: Math.max(0, this.dira.stit - this.cas()), bat: Math.round(this.dira.bat) }; this.ucitel(m); }
  // drive: hru ukončil učitel před koncem, černá díra pak nemá vítěze (vyhra = null)
  konec(drive) {
    if (this.stav !== 'hra') return; this.beh = this.cas(); const L = this.poradi(), k = this.cfg.hra; this.posliStav(); this.stav = 'konec'; this.pauza = false; this.f = null;
    const T = this.tymy.map((t, i) => [+t.v.toFixed(1), i]).sort((a, b) => b[0] - a[0]), vyhra = k === 'dira' && !(drive && this.dira.r > 0) ? this.dira.r > 0 : null, nej = L.slice(0, 3).map(x => ({ nick: x.h.nick, av: x.h.av, b: x.b }));
    L.forEach((x, i) => this.faze(x.h, 'konec', { t: 'konec', hra: k, por: i + 1, z: L.length, b: x.b, spr: x.h.spravne, spa: x.h.spatne, nej, vyhra, tym: k === 'rakety' ? { i: x.h.tym, por: 1 + T.findIndex(t => t[1] === x.h.tym) } : null }));
    this.vysledky = { t: 'konec', hra: k, h: L.map(x => ({ ...this.kdo(x.h), b: x.b, spr: x.h.spravne, spa: x.h.spatne })), ot: this.st.map((s, i) => [i, ...s]).filter(s => s[1] + s[2]).map(([i, a, b]) => ({ z: this.ot[i].z, s: this.ot[i].o[0], v: this.ot[i].v, t: this.ot[i].t, a, b })), tymy: T, vyhra, r: this.dira?.r, trvalo: Math.round(this.beh / 1000) };
    // výsledky se posílají po částech, aby se vešly i do záložního spojení
    this.ucitel(this.vysledky);
  }
}

// Cvičný žák pro hru nanečisto a pro zátěžový test: odpovídá na zprávy hry s danou úspěšností
export class Robot {
  constructor({ posli, um = .75, rychlost = 1, nahoda = Math.random, plan = (f, ms) => setTimeout(f, ms) }) { Object.assign(this, { posli, um, v: rychlost, r: nahoda, plan, zna: new Map(), zije: true, sit: null }); }
  za(ms, f) { this.plan(() => this.zije && f(), ms * this.v * (.6 + .8 * this.r())); }
  // správná odpověď v datech není, proto si ji robot pamatuje z vyhodnocení, případně mu ji řekne napoveda(znění)
  zprava(m) {
    if (m.sit) this.sit = m.sit; if (m.t === 'sit') this.sit = m;
    if (m.t === 'ot') { this.z = m.z; this.o = m.o; const spr = this.napoveda?.(m.z) ?? this.zna.get(m.z), i = spr != null && this.r() < this.um ? m.o.indexOf(spr) : Math.floor(this.r() * m.o.length); this.za(m.cel ? Math.min(m.cel * .5, 6000) : 5500, () => this.posli({ t: 'odp', n: m.n, i: Math.max(0, i) })); }
    if (m.t === 'vysl') { if (this.o?.[m.s] != null) this.zna.set(this.z, this.o[m.s]); if (m.sit) this.nakup(); if (m.zisk != null && !m.sit) return; if (!m.ok || m.sit) this.za((m.za || 800) + 1200, () => this.posli({ t: 'dal' })); else this.za(1600, () => this.posli({ t: 'vol', i: this.vyber(m) })); }
    if (m.t === 'cil') this.za(1500, () => this.posli({ t: 'cil', id: m.c[Math.floor(this.r() * m.c.length)].id }));
    if (m.t === 'zisk') this.za((m.za || 900) + 1300, () => this.posli({ t: 'dal' }));
  }
  vyber(m) { if (m.dira) return this.r() < .7 ? 0 : 1; if (m.tym) return this.r() < .7 ? 0 : this.r() < .5 ? 1 : 2; return Math.floor(this.r() * 3); }
  nakup() { let u = this.sit?.ucet ?? 0; for (let i = ZDROJE.length - 1; i >= 0; i--) { const c = cenaZdroje(i, this.sit.ks[i]); if (u >= c) { this.posli({ t: 'kup', i }); return; } } }
}
