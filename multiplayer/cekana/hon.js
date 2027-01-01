// Hon = místnost pro víc myslivců. Jediný automat pro živý server (Render) i pro záložní spojení přes PHP:
// server na něj volá msg() se svým časem, v záloze si každý telefon přehraje stejný seznam zpráv z PHP.
// Všichni hrají zároveň stejnou hru se stejným semínkem, každý svou. Kdo nastřílí nejvíc bodů, vyhrává leč.
import { HRY, PORADI } from './hry.js';
import { hash } from './rng.js';

export const MAX_LIDI = 30, ODPOCET = 4000, PRYC_MS = 25000, VERZE = 3;
const MISTA = [5, 3, 2];
export class Hon {
  constructor(pin, { verejny = false, solo = false } = {}) {
    Object.assign(this, { pin, verejny, solo, lidi: new Map(), host: null, hra: PORADI[0], stav: 'lobby', lec: 0, seed: 0, at: 0, sims: {}, log: {}, vysledky: null });
  }
  aktivni() { return [...this.lidi].filter(([, p]) => p.on).map(([u]) => u); }
  hostuj() { if (!this.host || !this.lidi.get(this.host)?.on) this.host = this.aktivni()[0] || this.host; }
  prijd(uid, nick, now) {
    let p = this.lidi.get(uid);
    if (!p) { if (this.lidi.size >= MAX_LIDI) return false; p = { nick, pts: 0, zver: 0, on: true, off: 0 }; this.lidi.set(uid, p); }
    p.on = true; p.off = 0; p.pryc = false; p.nick = nick; this.hostuj(); return true;
  }
  odpoj(uid, now) { const p = this.lidi.get(uid); if (p) { p.on = false; p.off = now; p.zver = 0; this.hostuj(); } }
  odejdi(uid, now) {
    if (!this.lidi.has(uid)) return;
    if (this.stav === 'hra' && uid in this.sims) { this.odpoj(uid, now); this.lidi.get(uid).pryc = true; } else this.lidi.delete(uid);
    if (this.host === uid) this.host = null; this.hostuj();
  }
  /** vrací: 'v' změnil se pohled, 's' změnilo se jen skóre, {err}, nebo null */
  msg(uid, m, now) {
    if (!m || typeof m !== 'object') return null;
    const G = HRY[this.hra], p = this.lidi.get(uid);
    if (m.t === 'uzavri') return this.maKonec(now) ? (this.uzavri(now), 'v') : null;
    if (!p) return null;
    if (m.t === 'in') return this.vstup(uid, m.a, now);
    if (m.t === 'zver') { p.zver = m.on ? now : 0; return 'v'; }
    if (uid !== this.host || this.stav === 'hra') return null;
    if (m.t === 'hra' && typeof m.id === 'string' && Object.hasOwn(HRY, m.id)) { this.hra = m.id; if (this.stav === 'vyrad') this.stav = 'lobby'; return 'v'; }
    if (m.t === 'verejny') { this.verejny = !!m.on; return 'v'; }
    if (m.t === 'start') {
      const kdo = this.aktivni();
      if (!this.solo && kdo.length < 2) return { err: 'Na společnou leč musí být aspoň dva.' };
      this.lec++; this.seed = hash(`${this.pin}:${this.lec}:${now}`); this.at = now + (this.solo ? 0 : ODPOCET);
      this.sims = {}; this.log = {}; this.vysledky = null; for (const u of kdo) { this.sims[u] = G.create(this.seed); this.log[u] = []; }
      this.stav = 'hra'; return 'v';
    }
    return null;
  }
  vstup(uid, a, now) {
    if (this.stav !== 'hra' || !Array.isArray(a) || a.length > 60) return null;
    const G = HRY[this.hra], s = this.sims[uid]; if (!s) return null;
    let n = 0;
    for (const i of a) { if (!Array.isArray(i) || i.length > 5 || !(i[0] <= now - this.at + 1500)) continue; if (G.done(s)) break; if (G.input(s, i)) { this.log[uid].push(i); n++; } }
    return n ? 's' : null;
  }
  hotov(uid) { const s = this.sims[uid]; return !s || this.lidi.get(uid)?.pryc || HRY[this.hra].done(s); }
  maKonec(now) {
    if (this.stav !== 'hra') return false;
    const G = HRY[this.hra]; if (now - this.at > G.limit + 3000 && !this.solo) return true;
    return Object.keys(this.sims).every(u => this.hotov(u) || (!this.lidi.get(u)?.on && now - this.lidi.get(u)?.off > PRYC_MS));
  }
  uzavri(now) {
    const G = HRY[this.hra], v = Object.keys(this.sims).map(u => { const s = this.sims[u]; return { uid: u, sc: G.score(s), zas: s.hit }; }).sort((a, b) => b.sc - a.sc || b.zas - a.zas);
    v.forEach((x, i) => { x.misto = i && v[i - 1].sc === x.sc ? v[i - 1].misto : i + 1; });
    for (const x of v) { const p = this.lidi.get(x.uid); x.nick = p?.nick || 'Myslivec'; x.b = this.solo ? 0 : x.sc > 0 ? MISTA[x.misto - 1] || 1 : 0; if (p) p.pts += x.b; }
    this.vysledky = v; this.stav = 'vyrad';
    for (const [u, p] of this.lidi) { p.zver = 0; if (p.pryc) this.lidi.delete(u); }
    this.hostuj();
  }
  skore(now) {
    const o = {}, G = HRY[this.hra];
    if (this.stav === 'hra') for (const [u, s] of Object.entries(this.sims)) o[u] = [G.score(s), s.hit, this.hotov(u) ? 1 : 0];
    return o;
  }
  pohled(now) {
    return {
      pin: this.pin, host: this.host, verejny: this.verejny, hra: this.hra, stav: this.stav, lec: this.lec, seed: this.seed, at: this.at, v: this.vysledky,
      lidi: [...this.lidi].map(([uid, p]) => ({ uid, nick: p.nick, pts: p.pts, on: p.on, zver: !!p.zver })), sk: this.skore(now),
    };
  }
}
