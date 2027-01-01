// Hon = místnost pro víc myslivců. Jediný automat pro živý server (Render) i pro záložní spojení přes PHP:
// server na něj volá msg() se svým časem, v záloze si každý telefon přehraje stejný seznam zpráv z PHP.
import { HRY } from './hry.js';
import { hash } from './rng.js';

export const MAX_LIDI = 30, ODPOCET = 4000, PRYC_MS = 90000, ZVER_MS = 300000;
const MISTA = [5, 3, 2];
export class Hon {
  constructor(pin, { verejny = false, solo = false } = {}) {
    Object.assign(this, { pin, verejny, solo, lidi: new Map(), host: null, hra: 'holub', stav: 'lobby', lec: 0, seed: 0, at: 0, sims: {}, log: {}, role: null, vysledky: null, par: {} });
  }
  aktivni() { return [...this.lidi].filter(([, p]) => p.on).map(([u]) => u); }
  hostuj() { if (!this.host || !this.lidi.get(this.host)?.on) this.host = this.aktivni()[0] || this.host; }
  prijd(uid, nick, now) {
    let p = this.lidi.get(uid);
    if (!p) { if (this.lidi.size >= MAX_LIDI) return false; p = { nick, pts: 0, zver: 0, on: true, off: 0 }; this.lidi.set(uid, p); }
    p.on = true; p.off = 0; p.nick = nick; this.hostuj(); return true;
  }
  odpoj(uid, now) { const p = this.lidi.get(uid); if (p) { p.on = false; p.off = now; p.zver = 0; this.hostuj(); } }
  odejdi(uid, now) {
    if (!this.lidi.has(uid)) return;
    if (this.stav === 'hra' && this.role?.[uid]) HRY.husy.vzdej(this.spol, this.role[uid]);
    if (this.stav === 'hra' && (uid in this.sims || this.role?.[uid])) { this.lidi.get(uid).pryc = true; this.odpoj(uid, now); } else this.lidi.delete(uid);
    if (this.host === uid) this.host = null; this.hostuj();
  }
  get spol() { return this.sims['*']; }
  /** vrací: 'v' změnil se pohled, 's' změnilo se jen skóre, {err}, nebo null */
  msg(uid, m, now) {
    if (!m || typeof m !== 'object') return null;
    const G = HRY[this.hra], p = this.lidi.get(uid);
    if (m.t === 'uzavri') return this.maKonec(now) ? (this.uzavri(now), 'v') : null;
    if (!p) return null;
    if (m.t === 'in') return this.vstup(uid, m.a, now);
    if (m.t === 'zver') { p.zver = m.on ? now : 0; if (!m.on && this.hra === 'husy' && this.spol && this.stav === 'hra') this.spol.tah = Math.max(this.spol.tah, now - this.at); return 'v'; }
    if (uid !== this.host || this.stav === 'hra') return null;
    if (m.t === 'hra' && typeof m.id === 'string' && Object.hasOwn(HRY, m.id)) { this.hra = m.id; if (this.stav === 'vyrad') this.stav = 'lobby'; return 'v'; }
    if (m.t === 'verejny') { this.verejny = !!m.on; return 'v'; }
    if (m.t === 'start') {
      const kdo = this.aktivni();
      if (!this.solo && kdo.length < 2) return { err: 'Na společnou leč musí být aspoň dva.' };
      this.lec++; this.seed = hash(`${this.pin}:${this.lec}:${now}`); this.at = now + (this.solo ? 0 : ODPOCET);
      this.sims = {}; this.log = {}; this.role = null; this.vysledky = null;
      if (G.spolecna) {
        const k = [...kdo].sort((a, b) => (this.par[a] || 0) - (this.par[b] || 0)).slice(0, 2);
        if (this.seed % 2) k.reverse();
        if (this.minule?.[k[0]] === 1 && this.minule?.[k[1]] === 2) k.reverse();      // v odvetě si strany vymění
        this.role = { [k[0]]: 1, [k[1]]: 2 }; this.minule = this.role;
        for (const u of k) this.par[u] = (this.par[u] || 0) + 1;
        this.sims['*'] = G.create(this.seed); this.log['*'] = [];
      } else for (const u of kdo) { this.sims[u] = G.create(this.seed); this.log[u] = []; }
      this.stav = 'hra';
      return 'v';
    }
    return null;
  }
  vstup(uid, a, now) {
    if (this.stav !== 'hra' || !Array.isArray(a) || a.length > 60) return null;
    const G = HRY[this.hra], k = this.role ? '*' : uid, s = this.sims[k];
    if (!s || (this.role && !this.role[uid])) return null;
    let n = 0;
    for (const i of a) {
      if (!Array.isArray(i) || i.length > 40 || !(i[0] <= now - this.at + 1500)) continue;
      if (this.role && i[1] !== this.role[uid]) continue;
      if (G.done(s, i[0] - 1, this.solo)) break;
      if (G.input(s, i)) { this.log[k].push(i); n++; }
    }
    if (n && this.role) return { tah: a };
    return n ? 's' : null;
  }
  hotov(uid, now) { const s = this.sims[uid]; return !s || this.lidi.get(uid)?.pryc || HRY[this.hra].done(s, now - this.at, this.solo); }
  maKonec(now) {
    if (this.stav !== 'hra') return false;
    const t = now - this.at, G = HRY[this.hra];
    if (this.role) return G.done(this.spol) || t > G.limit;
    if (t > G.limit + 3000 && !this.solo) return true;
    const k = Object.keys(this.sims);
    return k.every(u => this.hotov(u, now - 1200) || (!this.lidi.get(u)?.on && now - this.lidi.get(u)?.off > PRYC_MS));
  }
  /** společná hra: kdo je pryč nebo netáhne, prohrává */
  hlidej(now, tahMs) {
    if (this.stav !== 'hra' || !this.role) return false;
    const s = this.spol, kdo = Object.keys(this.role).find(u => this.role[u] === (s.l ? 2 : 1)), p = this.lidi.get(kdo);
    for (const u of Object.keys(this.role)) { const q = this.lidi.get(u); if (!q || (!q.on && now - q.off > PRYC_MS)) { HRY.husy.vzdej(s, this.role[u]); return true; } }
    const od = this.at + s.tah;
    if (p?.zver ? now - p.zver > ZVER_MS : now - od > tahMs) { HRY.husy.vzdej(s, this.role[kdo]); return true; }
    return false;
  }
  uzavri(now) {
    const G = HRY[this.hra], t = Math.max(0, now - this.at); let v;
    if (this.role) {
      const s = this.spol;
      v = Object.keys(this.role).map(u => ({ uid: u, sc: this.role[u] === 2 ? G.score(s) : 13 - G.score(s), role: this.role[u], misto: s.v === this.role[u] ? 1 : 2 })).sort((a, b) => a.misto - b.misto);
    } else {
      v = Object.keys(this.sims).map(u => { const s = this.sims[u]; G.advance?.(s, t); return { uid: u, sc: G.score(s), cas: this.hra === 'barvar' ? s.t : 0 }; }).sort((a, b) => b.sc - a.sc || a.cas - b.cas);
      v.forEach((x, i) => { x.misto = i && v[i - 1].sc === x.sc ? v[i - 1].misto : i + 1; });
    }
    for (const x of v) { const p = this.lidi.get(x.uid); x.nick = p?.nick || 'Myslivec'; x.b = this.solo ? 0 : this.role ? (x.misto === 1 ? 5 : 1) : (x.sc > 0 ? MISTA[x.misto - 1] || 1 : 0); if (p) p.pts += x.b; }
    this.vysledky = v; this.stav = 'vyrad';
    for (const [u, p] of this.lidi) { p.zver = 0; if (p.pryc) this.lidi.delete(u); }
    this.hostuj();
  }
  skore(now) {
    const o = {}, t = now - this.at, G = HRY[this.hra];
    if (this.stav === 'hra' && !this.role) for (const [u, s] of Object.entries(this.sims)) o[u] = [G.score(s), Math.round(G.progress(s, t) * 100), this.hotov(u, now) ? 1 : 0];
    return o;
  }
  pohled(now) {
    return {
      pin: this.pin, host: this.host, verejny: this.verejny, hra: this.hra, stav: this.stav, lec: this.lec, seed: this.seed, at: this.at, role: this.role, v: this.vysledky,
      lidi: [...this.lidi].map(([uid, p]) => ({ uid, nick: p.nick, pts: p.pts, on: p.on, zver: !!p.zver })), sk: this.skore(now),
    };
  }
}
