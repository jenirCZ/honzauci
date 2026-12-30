// Honzův kabinet – živá hra s třídou (jmenný prostor /kabinet). Rozhraní ostatních her se nemění.
// Hru zakládá PHP na Webzdarma: podepíše ji (druh „kbhra“) a učitelova stránka ji sem po částech předá.
// Od té chvíle je server jediný zdroj stavu: čas, odpovědi, body i pořadí. Po každé otázce pošle učiteli podepsaný
// průběžný stav (druh „kbstav“), který PHP uloží – z něj se dá pokračovat po restartu serveru i bez něj a na konci z něj vzniknou výsledky.
// Přihlášení: token z PHP (druh „kbtok“). Správné odpovědi žákům posílá až po vyhodnocení otázky.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { verifyPayload } from './bum.mjs';

export const PROTOKOL = 1;
const MAX_ROOMS = 60, MAX_HRACU = 150, MAX_DAT = 900_000, TIK = 100;
const PRYC_MS = 6_000, PAUZA_MS = 15_000, UCITEL_MS = 20 * 60_000, KONEC_MS = 30 * 60_000, MAX_MS = 6 * 3600_000, ODPOJEN_MS = 8_000;
const now = () => Date.now();
const podpis = (secret, kind, d) => createHmac('sha256', secret).update(`${kind}.${d}`).digest('base64url');
/** Stejný formát jako signPayload/verifyPayload, jen bez omezení délky (celá hra i stav třídy mají víc než 4 kB). */
export const zapecet = (secret, kind, o) => { const d = Buffer.from(JSON.stringify(o)).toString('base64url'); return `${d}.${podpis(secret, kind, d)}`; };
export function rozbal(secret, kind, tok) {
  if (!secret || typeof tok !== 'string' || tok.length > MAX_DAT) return null;
  const [d, s] = tok.split('.'); if (!d || !s) return null;
  const a = Buffer.from(podpis(secret, kind, d)), b = Buffer.from(s); if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { const o = JSON.parse(Buffer.from(d, 'base64url').toString('utf8')); return o && Number(o.e) * 1000 > now() ? o : null; } catch { return null; }
}

// Porovnání psaných odpovědí – stejné jako norm() a phrasenorm() v lib.php
const Z = 'áäčďéěíňóöřšťúůüýž', NA = 'aacdeeinoorstuuuyz';
export const uprav = s => String(s).trim().toLowerCase().replace(/[^\x00-\x7f]/g, c => { const i = Z.indexOf(c); return i < 0 ? c : NA[i]; }).replace(/[^a-z0-9 \t\n\r\f\v]/g, '').replace(/\s+/g, ' ').trim();
export function spravne(q, a) {
  if (q.kind === 'text') { const g = uprav(a); return g !== '' && (!q.answers.length || q.answers.some(x => uprav(x) === g)); }
  const g = [...new Set(a)].sort(), w = [...q.correct].sort(); return g.length === w.length && g.every((v, i) => v === w[i]);
}
export const body = (ms, limit, serie) => Math.round(1000 * (1 - 0.5 * Math.min(1, ms / limit))) + Math.min(5, serie - 1) * 100;

export class Hra {
  constructor(g) {
    Object.assign(this, { pin: g.pin, gid: g.gid, title: g.title, type: g.type, timer: g.timer, questions: g.questions, phase: g.phase, index: g.index, mode: g.mode, autoDelay: g.autoDelay, seq: g.seq || 0 });
    this.startedAt = this.deadline = 0; this.revealedAt = now(); this.pauza = false; this.players = new Map(); this.answers = new Map(Object.entries(g.answers || {}));
    for (const [id, p] of Object.entries(g.players || {})) this.players.set(id, { score: 0, streak: 0, correct: 0, last: null, kicked: false, ...p, on: 0, off: now() });
  }
  aktivni() { return [...this.players.values()].filter(p => !p.kicked); }
  pridej(id, name, avatar) {
    let p = this.players.get(id);
    if (!p) { if (this.players.size >= MAX_HRACU || this.phase === 'end') return null; p = { name, avatar, score: 0, streak: 0, correct: 0, last: null, kicked: false, on: 0, off: now() }; this.players.set(id, p); }
    if (p.kicked) return null; p.avatar = avatar; return p;
  }
  vyhodnot() {
    if (this.phase !== 'question') return; const q = this.questions[this.index], limit = Math.max(1, this.deadline - this.startedAt);
    for (const [id, p] of this.players) {
      const a = this.answers.get(id), ok = !!a && spravne(q, a.a); let b = 0;
      if (ok) { p.streak++; p.correct++; b = body(a.ms, limit, p.streak); } else p.streak = 0;
      p.score += b; p.last = { q: this.index, correct: ok, points: b, answered: !!a };
    }
    this.phase = 'reveal'; this.revealedAt = now(); this.seq++;
  }
  dalsi() {
    if (this.phase === 'end') return; this.vyhodnot(); this.index++; this.answers = new Map();
    if (this.index >= this.questions.length) { this.index = this.questions.length - 1; this.phase = 'end'; this.seq++; }
    else { this.phase = 'question'; this.startedAt = now() + 3000; this.deadline = this.startedAt + this.timer * 1000; }
  }
  odpoved(id, i, a) {
    if (this.phase !== 'question' || i !== this.index) return 'pozde'; if (now() < this.startedAt) return 'brzy'; if (this.answers.has(id)) return null;
    const q = this.questions[i];
    if (q.kind === 'text') { a = typeof a === 'string' ? [...a.trim()].slice(0, 200).join('') : ''; } else { if (!Array.isArray(a)) return 'format'; a = [...new Set(a)].filter(v => Number.isInteger(v) && v >= 0 && v < q.choices.length); }
    this.answers.set(id, { a, ms: Math.max(0, now() - this.startedAt) }); return null;
  }
  zaKolik() { return this.mode === 'auto' && this.phase === 'reveal' && !this.pauza ? Math.max(0, this.revealedAt + this.autoDelay * 1000 - now()) : -1; }
  tik() {   // vrací true, když se změnila fáze
    if (this.zaKolik() === 0) { this.dalsi(); return true; }
    if (this.phase !== 'question') return false; const t = now();
    // Na telefon, který je déle odpojený, třída nečeká.
    const cekame = [...this.players].filter(([id, p]) => !p.kicked && (this.answers.has(id) || p.on > 0 || t - p.off < ODPOJEN_MS));
    if (t > this.deadline + 500 || (t >= this.startedAt && this.answers.size > 0 && cekame.every(([id]) => this.answers.has(id)))) { this.vyhodnot(); return true; }
    return false;
  }
  poradi() { return this.aktivni().sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : 1)); }
  tabulka(por, n) { return por.slice(0, n).map((p, i) => ({ name: p.name, score: p.score, avatar: p.avatar, streak: p.streak, rank: i + 1 })); }
  otazka(odkryt) {
    const q = this.questions[this.index]; if (!q) return null; const r = { prompt: q.prompt, image: q.image, kind: q.kind, choices: q.choices, multi: q.multi };
    if (q.x != null) { r.x = q.x; r.y = q.y; } if (odkryt) { r.correct = q.correct; r.solution = q.answers[0] ?? ''; r.explain = q.explain; } return r;
  }
  zaklad() {
    const t = now(), hraje = this.phase === 'question';
    return { pin: this.pin, title: this.title, phase: this.phase, index: this.index, total: this.questions.length, timer: this.timer, remaining: hraje ? Math.max(0, this.deadline - t) : 0, startsIn: hraje ? Math.max(0, this.startedAt - t) : 0, mode: this.mode, nextIn: this.zaKolik() };
  }
  proUcitele() {
    const distribution = {}, tx = {}, text = this.questions[this.index]?.kind === 'text', odkryt = this.phase === 'reveal' || this.phase === 'end';
    for (const { a } of this.answers.values()) if (text) { const k = [...a].slice(0, 60).join(''); tx[k] = (tx[k] || 0) + 1; } else for (const c of a) distribution[c] = (distribution[c] || 0) + 1;
    return { ...this.zaklad(), type: this.type, question: this.index >= 0 ? this.otazka(odkryt) : null, answered: this.answers.size, autoDelay: this.autoDelay, distribution, texts: Object.fromEntries(Object.entries(tx).sort((a, b) => b[1] - a[1]).slice(0, 12)),
      players: [...this.players].filter(([, p]) => !p.kicked).map(([id, p]) => ({ id, name: p.name, avatar: p.avatar })), board: this.tabulka(this.poradi(), this.phase === 'end' ? 200 : 8) };
  }
  proZaka(id, por = this.poradi()) {
    const p = this.players.get(id), r = { ...this.zaklad(), me: { name: p.name, avatar: p.avatar, score: p.score, streak: p.streak, rank: por.indexOf(p) + 1 }, answered: this.answers.has(id), players: por.length };
    if (this.phase === 'question') r.question = this.otazka(false); if (this.phase === 'reveal') { r.question = this.otazka(true); r.result = p.last; } if (this.phase === 'end') r.board = this.tabulka(por, 3); return r;
  }
  /** Stav k uložení v PHP. Rozehraná otázka se neukládá: po výpadku se zahraje znovu. */
  stav() {
    const hraje = this.phase === 'question', index = hraje ? this.index - 1 : this.index;
    return { gid: this.gid, seq: this.seq, phase: hraje ? (index < 0 ? 'lobby' : 'reveal') : this.phase, index, mode: this.mode, autoDelay: this.autoDelay, answers: hraje ? {} : Object.fromEntries(this.answers),
      players: Object.fromEntries([...this.players].map(([id, p]) => [id, { score: p.score, streak: p.streak, correct: p.correct, last: p.last, kicked: p.kicked }])), e: Math.floor(now() / 1000) + 12 * 3600 };
  }
}
const hraOk = g => g && /^[1-9]\d{5}$/.test(g.pin) && typeof g.gid === 'string' && Array.isArray(g.questions) && g.questions.length > 0 && Number.isInteger(g.index) && g.index >= -1 && g.index < g.questions.length && ['lobby', 'reveal'].includes(g.phase) && Number(g.timer) > 0
  && g.questions.every(q => q && Array.isArray(q.choices) && Array.isArray(q.correct) && Array.isArray(q.answers));

export function attachKabinet(io, { secret = '', pauzaMs = PAUZA_MS, prycMs = PRYC_MS } = {}) {
  const nsp = io.of('/kabinet'), rooms = new Map();
  nsp.use((socket, next) => {
    if (!secret) return next(new Error('mp_off'));
    const t = verifyPayload(secret, 'kbtok', socket.handshake.auth && socket.handshake.auth.token);
    if (!t || typeof t.g !== 'string' || !t.g || (!t.h && (typeof t.p !== 'string' || !t.p))) return next(new Error('auth'));
    socket.data.t = t; next();
  });
  const klic = (r, id) => `${r.gid}:${id}`, ucitel = r => nsp.to(klic(r, '*'));
  const posliUciteli = r => { r.kresli = false; ucitel(r).emit('v', r.hra.proUcitele()); };
  const posliVsem = r => { posliUciteli(r); r.pocet = false; const por = r.hra.poradi(); for (const [id, p] of r.hra.players) if (p.on && !p.kicked) nsp.to(klic(r, id)).emit('v', r.hra.proZaka(id, por)); };
  const uloz = r => ucitel(r).emit('stav', zapecet(secret, 'kbstav', r.hra.stav()));
  const zrus = (r, duvod) => { rooms.delete(r.gid); nsp.to(r.gid).emit('zavreno', duvod); for (const s of r.s) s.data.r = null; };
  function zaloz(g) {
    if (rooms.size >= MAX_ROOMS) return null;
    const r = { gid: g.gid, hra: new Hra(g), s: new Set(), u: 0, uOff: now(), pryc: false, od: now(), konec: 0, kresli: false, pocet: false }; rooms.set(r.gid, r); return r;
  }
  function vstup(socket) {   // vrací, zda hra na serveru je
    const { t } = socket.data, r = rooms.get(t.g); if (!r) return false; if (socket.data.r === r) return true;
    if (t.h) { r.u++; if (r.pryc) { r.pryc = false; nsp.to(r.gid).emit('ucitel', true); } if (r.hra.pauza) { r.hra.pauza = false; r.hra.revealedAt = now(); posliVsem(r); } }
    else { const p = r.hra.pridej(t.p, String(t.n || 'Hráč').slice(0, 40), String(t.a || '🦊').slice(0, 8)); if (!p) { socket.emit('ven'); return true; } p.on++; r.kresli = r.pocet = true; }
    r.s.add(socket); socket.data.r = r; socket.join([r.gid, klic(r, t.h ? '*' : t.p)]);
    if (t.h) { socket.emit('v', r.hra.proUcitele()); socket.emit('stav', zapecet(secret, 'kbstav', r.hra.stav())); } else { socket.emit('v', r.hra.proZaka(t.p)); if (r.pryc) socket.emit('ucitel', false); }
    return true;
  }
  nsp.on('connection', socket => {
    const { t } = socket.data; let n = 0, okno = now(), casti = [], delka = 0;
    const moc = max => { const c = now(); if (c - okno > 1000) { okno = c; n = 0; } return ++n > max; };
    socket.emit('ahoj', { srv: PROTOKOL, je: vstup(socket) });
    socket.on('hra', (kus, posledni, ack) => {   // učitel předává hru po částech
      if (!t.h || typeof kus !== 'string' || typeof ack !== 'function') return; delka += kus.length; if (delka > MAX_DAT) return socket.disconnect(true);
      casti.push(kus); if (!posledni) return ack(true); const g = rozbal(secret, 'kbhra', casti.join('')); casti = []; delka = 0;
      if (!hraOk(g) || g.gid !== t.g) return ack(false); if (!rooms.has(g.gid) && !zaloz(g)) return ack(false);
      vstup(socket); ack(true);
    });
    socket.on('vstup', ack => { if (typeof ack === 'function' && !moc(5)) ack(vstup(socket)); });   // žák čeká, až učitel hru předá
    socket.on('cmd', (m, ack) => {
      const r = socket.data.r; if (!t.h || !r || !m || typeof m !== 'object' || moc(20)) return; const h = r.hra;
      if (m.op === 'next') h.dalsi(); else if (m.op === 'reveal') h.vyhodnot();
      else if (m.op === 'end') { h.vyhodnot(); if (h.phase !== 'end') { h.phase = 'end'; h.index = Math.max(0, h.index); h.seq++; } }
      else if (m.op === 'settings') { h.mode = m.mode === 'auto' ? 'auto' : 'manual'; if ([5, 8, 12, 20].includes(m.delay)) h.autoDelay = m.delay; if (h.phase === 'reveal') h.revealedAt = now(); h.seq++; }
      else if (m.op === 'kick') { const p = h.players.get(String(m.player)); if (p) { p.kicked = true; h.seq++; nsp.to(klic(r, m.player)).emit('ven'); } }
      else if (m.op === 'close') { if (typeof ack === 'function') ack(true); return zrus(r, 'konec'); } else return;
      if (typeof ack === 'function') ack(true); posliVsem(r); uloz(r);
    });
    socket.on('odp', (i, a, ack) => {
      const r = socket.data.r; if (t.h || !r || typeof ack !== 'function' || moc(10)) return; const p = r.hra.players.get(t.p); if (!p || p.kicked) return ack('ven');
      const e = r.hra.odpoved(t.p, i, a); ack(e); if (!e) r.kresli = true;
    });
    socket.on('avatar', tok => {
      const r = socket.data.r, m = !moc(10) && verifyPayload(secret, 'kbtok', tok); if (!r || t.h || !m || m.g !== t.g || m.p !== t.p) return;
      const p = r.hra.players.get(t.p); if (p) { p.avatar = String(m.a).slice(0, 8); r.kresli = true; }
    });
    socket.on('disconnect', () => {
      const r = socket.data.r; if (!r) return; r.s.delete(socket);
      if (t.h) { if (!--r.u) r.uOff = now(); } else { const p = r.hra.players.get(t.p); if (p && !--p.on) p.off = now(); }
    });
  });
  let k = 0;
  const timer = setInterval(() => {
    const sek = ++k % 10 === 0;
    for (const r of [...rooms.values()]) {
      try {
        if (r.hra.tik()) { posliVsem(r); uloz(r); }
        if (r.kresli && k % 2 === 0) posliUciteli(r);
        if (r.pocet && k % 5 === 0) { r.pocet = false; if (r.hra.phase === 'lobby') nsp.to(r.gid).emit('pocet', r.hra.aktivni().length); }
      } catch (e) { console.error('kabinet', e); zrus(r, 'chyba'); continue; }
      if (!sek) continue; const t = now();
      if (!r.u) {   // učitel je pryč: žáci se zeptají PHP, jestli hra nepokračuje tam; automatický průběh počká
        if (!r.pryc && t - r.uOff > prycMs) { r.pryc = true; nsp.to(r.gid).emit('ucitel', false); }
        if (!r.hra.pauza && t - r.uOff > pauzaMs) { r.hra.pauza = true; if (r.hra.phase === 'reveal') posliVsem(r); }
        if (t - r.uOff > UCITEL_MS) { zrus(r, 'ucitel'); continue; }
      }
      if (r.hra.phase === 'end') r.konec ||= t; if (t - r.od > MAX_MS || (r.konec && t - r.konec > KONEC_MS)) zrus(r, 'cas');
    }
  }, TIK);
  return { nsp, rooms, close: () => clearInterval(timer) };
}
