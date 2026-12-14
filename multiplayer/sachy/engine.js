// =====================================================================
//  ŽIVÉ ŠACHY – pravidla (sdílené: prohlížeč, AI worker i server na Renderu)
//  Autor: Mgr. Jan Liška
//  Pole 0x88: index = řada*16 + sloupec (a1 = 0, h8 = 119). Bílý = typ, černý = typ | 8.
// =====================================================================
export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, WHITE = 0, BLACK = 8;
const LET = ' PNBRQK', CZ = ['', '', 'J', 'S', 'V', 'D', 'K'];
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// tah = from | to<<7 | promo<<14 | příznak<<17   (1 braní, 2 en passant, 4 rošáda, 8 dvojkrok)
export const mFrom = m => m & 127, mTo = m => (m >> 7) & 127, mPromo = m => (m >> 14) & 7, mFlag = m => (m >> 17) & 15;
export const CAP = 1, EP = 2, CASTLE = 4, DBL = 8;
export const sqName = s => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
export const sqIndex = n => (n.charCodeAt(0) - 97) + (n.charCodeAt(1) - 49) * 16;
export const uci = m => sqName(mFrom(m)) + sqName(mTo(m)) + (mPromo(m) ? ' pnbrqk'[mPromo(m)] : '');

const KN = [33, 31, 18, 14, -33, -31, -18, -14], DI = [17, 15, -17, -15], ST = [16, 1, -16, -1], AL = [...ST, ...DI];

// Zobristovy klíče (pevné semínko, 2×32 bitů)
let seed = 0x9E3779B9;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
const ZA = new Int32Array(16 * 128), ZB = new Int32Array(16 * 128), ZC = new Int32Array(64);
for (let i = 0; i < ZA.length; i++) { ZA[i] = rnd(); ZB[i] = rnd(); }
for (let i = 0; i < 64; i++) ZC[i] = rnd();
const ZTA = rnd(), ZTB = rnd();
// maska rošádových práv podle dotčeného pole
const CR = new Uint8Array(128).fill(15);
CR[0] = 13; CR[7] = 14; CR[4] = 12; CR[112] = 7; CR[119] = 11; CR[116] = 3;

export class Chess {
  constructor(fen = START) { this.load(fen); }
  load(fen) {
    const [b, t, c, e, h, f] = fen.trim().split(/\s+/);
    this.board = new Uint8Array(128); this.king = [0, 0]; this.ha = 0; this.hb = 0;
    let r = 7, x = 0;
    for (const ch of b) {
      if (ch === '/') { r--; x = 0; } else if (ch >= '1' && ch <= '8') x += +ch;
      else { const ty = LET.indexOf(ch.toUpperCase()), p = ty | (ch === ch.toLowerCase() ? 8 : 0); this.put(r * 16 + x, p); if (ty === K) this.king[p >> 3] = r * 16 + x; x++; }
    }
    this.turn = t === 'b' ? 8 : 0;
    this.castle = (/K/.test(c) ? 1 : 0) | (/Q/.test(c) ? 2 : 0) | (/k/.test(c) ? 4 : 0) | (/q/.test(c) ? 8 : 0);
    this.ep = e && e !== '-' ? sqIndex(e) : -1; this.half = +h || 0; this.full = +f || 1;
    this.hist = []; return this;
  }
  fen() {
    let s = '';
    for (let r = 7; r >= 0; r--) { let n = 0; for (let x = 0; x < 8; x++) { const p = this.board[r * 16 + x]; if (!p) { n++; continue; } if (n) { s += n; n = 0; } const l = LET[p & 7]; s += p & 8 ? l.toLowerCase() : l; } if (n) s += n; if (r) s += '/'; }
    const c = (this.castle & 1 ? 'K' : '') + (this.castle & 2 ? 'Q' : '') + (this.castle & 4 ? 'k' : '') + (this.castle & 8 ? 'q' : '');
    return `${s} ${this.turn ? 'b' : 'w'} ${c || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
  }
  put(s, p) { this.board[s] = p; this.ha ^= ZA[p * 128 + s]; this.hb ^= ZB[p * 128 + s]; }
  del(s) { const p = this.board[s]; this.board[s] = 0; this.ha ^= ZA[p * 128 + s]; this.hb ^= ZB[p * 128 + s]; return p; }
  // klíče pozice včetně tahu, rošád a en passant
  keyA() { return (this.ha ^ (this.turn ? ZTA : 0) ^ ZC[this.castle] ^ (this.ep >= 0 ? ZC[16 + (this.ep & 7)] : 0)) | 0; }
  keyB() { return (this.hb ^ (this.turn ? ZTB : 0) ^ ZC[32 + this.castle] ^ (this.ep >= 0 ? ZC[48 + (this.ep & 7)] : 0)) | 0; }

  attacked(s, by) {            // je pole s napadené barvou by (0/8)?
    const b = this.board, d = by ? 16 : -16; let t;
    t = s + d + 1; if (!(t & 0x88) && b[t] === (P | by)) return true;
    t = s + d - 1; if (!(t & 0x88) && b[t] === (P | by)) return true;
    for (let i = 0; i < 8; i++) { t = s + KN[i]; if (!(t & 0x88) && b[t] === (N | by)) return true; t = s + AL[i]; if (!(t & 0x88) && b[t] === (K | by)) return true; }
    for (let i = 0; i < 8; i++) {
      const o = AL[i], sl = (i < 4 ? R : B) | by, q = Q | by;
      for (t = s + o; !(t & 0x88); t += o) { const p = b[t]; if (p) { if (p === sl || p === q) return true; break; } }
    }
    return false;
  }
  inCheck(side = this.turn) { return this.attacked(this.king[side >> 3], side ^ 8); }

  gen(capsOnly = false) {      // pseudolegální tahy
    const b = this.board, us = this.turn, L = [];
    const add = (f, t, fl, pr = 0) => L.push(f | t << 7 | pr << 14 | fl << 17);
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s]; if (!p || (p & 8) !== us) continue;
      const ty = p & 7;
      if (ty === P) {
        const d = us ? -16 : 16, last = us ? 0 : 7, f1 = s + d;
        if (!b[f1]) {
          if (f1 >> 4 === last) { add(s, f1, 0, Q); if (!capsOnly) { add(s, f1, 0, N); add(s, f1, 0, R); add(s, f1, 0, B); } }
          else if (!capsOnly) { add(s, f1, 0); if (s >> 4 === (us ? 6 : 1) && !b[f1 + d]) add(s, f1 + d, DBL); }
        }
        for (const o of [d - 1, d + 1]) {
          const t = s + o; if (t & 0x88) continue;
          if (b[t] && (b[t] & 8) !== us) { if (t >> 4 === last) { add(s, t, CAP, Q); add(s, t, CAP, N); add(s, t, CAP, R); add(s, t, CAP, B); } else add(s, t, CAP); }
          else if (t === this.ep) add(s, t, CAP | EP);
        }
      } else if (ty === N || ty === K) {
        const D = ty === N ? KN : AL;
        for (let i = 0; i < 8; i++) { const t = s + D[i]; if (t & 0x88) continue; const q = b[t]; if (!q) { if (!capsOnly) add(s, t, 0); } else if ((q & 8) !== us) add(s, t, CAP); }
        if (ty === K && !capsOnly) {
          const ks = us ? 4 : 1, qs = us ? 8 : 2, th = us ^ 8;
          if (this.castle & ks && !b[s + 1] && !b[s + 2] && !this.attacked(s, th) && !this.attacked(s + 1, th)) add(s, s + 2, CASTLE);
          if (this.castle & qs && !b[s - 1] && !b[s - 2] && !b[s - 3] && !this.attacked(s, th) && !this.attacked(s - 1, th)) add(s, s - 2, CASTLE);
        }
      } else {
        const a = ty === B ? 4 : 0, z = ty === R ? 4 : 8;
        for (let i = a; i < z; i++) for (let t = s + AL[i]; !(t & 0x88); t += AL[i]) { const q = b[t]; if (!q) { if (!capsOnly) add(s, t, 0); } else { if ((q & 8) !== us) add(s, t, CAP); break; } }
      }
    }
    return L;
  }
  // provede tah; vrátí false (a vrátí zpět), když nechá vlastního krále v šachu
  make(m) {
    const f = m & 127, t = (m >> 7) & 127, pr = (m >> 14) & 7, fl = (m >> 17) & 15, us = this.turn;
    const h = { m, cap: 0, castle: this.castle, ep: this.ep, half: this.half, ka: this.keyA(), kb: this.keyB(), ha: this.ha, hb: this.hb };
    const p = this.del(f);
    if (fl & EP) h.cap = this.del(t + (us ? 16 : -16)); else if (this.board[t]) h.cap = this.del(t);
    this.put(t, pr ? pr | us : p);
    if ((p & 7) === K) { this.king[us >> 3] = t; if (fl & CASTLE) { if (t > f) this.put(t - 1, this.del(t + 1)); else this.put(t + 1, this.del(t - 2)); } }
    this.castle &= CR[f] & CR[t];
    this.ep = -1;
    if (fl & DBL) {            // en passant jen když ho soupeř může využít (kvůli opakování pozic)
      const q = P | (us ^ 8); if ((!((t + 1) & 0x88) && this.board[t + 1] === q) || (!((t - 1) & 0x88) && this.board[t - 1] === q)) this.ep = (f + t) >> 1;
    }
    this.half = (p & 7) === P || h.cap ? 0 : this.half + 1;
    if (us) this.full++;
    this.turn = us ^ 8; this.hist.push(h);
    if (this.attacked(this.king[us >> 3], us ^ 8)) { this.unmake(); return false; }
    return true;
  }
  unmake() {
    const h = this.hist.pop(); if (!h) return null;
    const m = h.m, f = m & 127, t = (m >> 7) & 127, pr = (m >> 14) & 7, fl = (m >> 17) & 15;
    this.turn ^= 8; const us = this.turn, b = this.board;
    if (us) this.full--;
    b[f] = pr ? P | us : b[t]; b[t] = 0;
    if (fl & EP) b[t + (us ? 16 : -16)] = h.cap; else if (h.cap) b[t] = h.cap;
    if ((b[f] & 7) === K) { this.king[us >> 3] = f; if (fl & CASTLE) { if (t > f) { b[t + 1] = b[t - 1]; b[t - 1] = 0; } else { b[t - 2] = b[t + 1]; b[t + 1] = 0; } } }
    this.castle = h.castle; this.ep = h.ep; this.half = h.half; this.ha = h.ha; this.hb = h.hb;
    return h;
  }
  makeNull() { this.hist.push({ m: 0, nul: 1, cap: 0, castle: this.castle, ep: this.ep, half: this.half, ka: this.keyA(), kb: this.keyB(), ha: this.ha, hb: this.hb }); this.ep = -1; this.turn ^= 8; }
  unmakeNull() { const h = this.hist.pop(); this.ep = h.ep; this.turn ^= 8; }

  moves() { const L = []; for (const m of this.gen()) if (this.make(m)) { this.unmake(); L.push(m); } return L; }
  find(u) { return typeof u === 'string' ? this.moves().find(m => uci(m) === u) || 0 : 0; }
  reps() { const a = this.keyA(), b = this.keyB(); let n = 1; for (let i = this.hist.length - 1, k = this.half; i >= 0 && k > 0; i--, k--) { const h = this.hist[i]; if (h.ka === a && h.kb === b) n++; } return n; }
  material() {                 // nedostatek materiálu k matu
    const l = []; for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } const p = this.board[s], t = p & 7; if (!p || t === K) continue; if (t === P || t === R || t === Q) return false; l.push([t, (s + (s >> 4)) & 1]); }
    return l.length < 2 || l.every(x => x[0] === B && x[1] === l[0][1]);
  }
  // 'play' | 'mate' | 'stale' | 'fifty' | 'three' | 'material'
  status() {
    if (!this.moves().length) return this.inCheck() ? 'mate' : 'stale';
    if (this.material()) return 'material';
    if (this.half >= 100) return 'fifty';
    return this.reps() >= 3 ? 'three' : 'play';
  }
  // může strana ještě teoreticky dát mat? (vypršení času)
  canWin(side) { let l = 0; for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } const p = this.board[s], t = p & 7; if (!p || t === K || (p & 8) !== side) continue; if (t === P || t === R || t === Q) return true; l++; } return l > 1; }
  san(m) {                     // česká zkrácená notace
    const f = mFrom(m), t = mTo(m), ty = this.board[f] & 7, fl = mFlag(m); let s;
    if (fl & CASTLE) s = t > f ? 'O-O' : 'O-O-O';
    else {
      s = CZ[ty];
      if (ty === P) { if (fl & CAP) s += 'abcdefgh'[f & 7]; }
      else {
        const same = this.moves().filter(x => mTo(x) === t && mFrom(x) !== f && (this.board[mFrom(x)] & 7) === ty);
        if (same.length) { if (!same.some(x => (mFrom(x) & 7) === (f & 7))) s += 'abcdefgh'[f & 7]; else if (!same.some(x => mFrom(x) >> 4 === f >> 4)) s += (f >> 4) + 1; else s += sqName(f); }
      }
      if (fl & CAP) s += 'x';
      s += sqName(t); if (mPromo(m)) s += '=' + CZ[mPromo(m)];
    }
    if (this.make(m)) { if (this.inCheck()) s += this.moves().length ? '+' : '#'; this.unmake(); }
    return s;
  }
  perft(d) { if (!d) return 1; let n = 0; for (const m of this.gen()) if (this.make(m)) { n += this.perft(d - 1); this.unmake(); } return n; }
}
