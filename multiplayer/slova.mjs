// Souboj slov – online zápasy 1 na 1 (jmenný prostor /slova). Rozhraní ostatních her se nemění.
// Server je jediný zdroj stavu: losuje písmena, ověřuje slova ve slovníku, hlídá čas, počítá síly, obranu i skóre
// a výsledek podepíše (druh „slres“). Přihlášení: token podepsaný PHP (druh „sltok“). Pravidla jsou společná s klientem (slova/pravidla.js).
import { randomBytes, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { verifyPayload, signPayload } from './bum.mjs';
import { Slovnik, Zapas, nastaveni, PROTOKOL } from './slova/pravidla.js';

const MAX_ROOMS = 150, GRACE_MS = 45_000, WAIT_MS = 30 * 60_000, EMO = 6;
const now = () => Date.now();
let slovnik = null;
export function nactiSlovnik() {   // načte se až s prvním zápasem, ostatním hrám paměť nebere
  if (!slovnik) { const b = readFileSync(new URL('./slova/slova.bin', import.meta.url)); slovnik = new Slovnik(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), readFileSync(new URL('./slova/bezna.txt', import.meta.url), 'utf8')); }
  return slovnik;
}

export function attachSlova(io, { secret = '', graceMs = GRACE_MS } = {}) {
  const nsp = io.of('/slova'), rooms = new Map();
  nsp.use((socket, next) => {
    if (!secret) return next(new Error('mp_off'));
    const t = verifyPayload(secret, 'sltok', socket.handshake.auth && socket.handshake.auth.token);
    if (!t || typeof t.u !== 'string' || !t.u) return next(new Error('auth'));
    socket.data.user = { id: t.u.slice(0, 40), nick: String(t.n || '').slice(0, 16).trim() || 'Hráč' };
    next();
  });
  const emit = (s, m) => { if (s) s.emit('m', m); };
  const all = (r, m) => { for (const p of r.p) if (p) emit(p.sock, m); };
  const seat = (r, uid) => r.p.findIndex(p => p && p.uid === uid);
  const view = (r, i) => ({ t: 'room', pin: r.pin, gid: r.gid, stav: r.stav, ja: i, quick: r.quick, p: r.p.map(p => p && { nick: p.nick, on: !!p.sock }), more: r.more, save: r.save, ...r.z.pohled(i) });
  const send = r => r.p.forEach((p, i) => p && emit(p.sock, view(r, i)));
  const lide = r => all(r, { t: 'lide', p: r.p.map(p => p && { nick: p.nick, on: !!p.sock }), more: r.more });
  const drop = r => { rooms.delete(r.pin); for (const p of r.p) if (p && p.sock) p.sock.data.pin = null; };
  function create(o, quick) {
    if (rooms.size >= MAX_ROOMS) return null; let pin; do pin = String(randomInt(1000, 10000)); while (rooms.has(pin));
    const r = { pin, gid: randomBytes(8).toString('hex'), stav: 'ceka', quick, p: [null, null], more: [false, false], save: null, created: now(), started: now() };
    r.z = new Zapas({ slovnik: nactiSlovnik(), cfg: nastaveni(o), posli: (i, m) => i < 0 ? all(r, m) : r.p[i] && emit(r.p[i].sock, m), konec: v => {
      r.stav = 'konec'; r.more = [false, false];
      if (r.z.stat[0].slov + r.z.stat[1].slov > 1) r.save = signPayload(secret, 'slres', { id: r.gid, p: r.p.map(p => p.nick), w: v.w, proc: v.proc, b: v.body, nej: v.nej, r: r.z.cfg.rezim, k: v.kol, dur: Math.round((now() - r.started) / 1000), e: Math.floor(now() / 1000) + 6 * 3600 });
      if (r.save) all(r, { t: 'save', save: r.save });
    } }); rooms.set(pin, r); return r;
  }
  function start(r) { r.stav = 'hra'; r.save = null; r.more = [false, false]; r.gid = randomBytes(8).toString('hex'); r.started = now(); r.z.nuluj(); send(r); r.z.start(); }

  nsp.on('connection', socket => {
    const user = socket.data.user; let n = 0, win = now();
    const flood = () => { const t = now(); if (t - win > 1000) { win = t; n = 0; } return ++n > 20; };
    const err = msg => emit(socket, { t: 'error', msg });
    emit(socket, { t: 'hello', srv: PROTOKOL });
    function sit(r, i) { r.p[i] = { uid: user.id, nick: user.nick, sock: socket, off: 0 }; socket.data.pin = r.pin; if (r.p[0] && r.p[1] && r.stav === 'ceka') start(r); else send(r); }
    function leave(hard) {
      const r = rooms.get(socket.data.pin); socket.data.pin = null; if (!r) return; const i = seat(r, user.id); if (i < 0 || r.p[i].sock !== socket) return;
      r.p[i].sock = null; r.p[i].off = now();
      if (hard) { r.p[i].gone = true; if (r.stav === 'hra') r.z.ukonci(1 - i, 'odesel'); else if (r.stav === 'ceka') return drop(r); }
      if (r.p.every(p => !p || p.gone)) return drop(r); lide(r);
    }
    socket.on('m', m => {
      if (flood() || !m || typeof m !== 'object') return; const t = m.t; let r = rooms.get(socket.data.pin);
      if (t === 'create') { leave(true); r = create(m.cfg, false); if (!r) return err('Herní server je teď plný, zkus to za chvíli.'); return sit(r, 0); }
      if (t === 'quick') {   // rychlá hra: stejný režim, nebo kdokoli, kdo čeká
        leave(true); const c = nastaveni(m.cfg), W = [...rooms.values()].filter(q => q.quick && q.stav === 'ceka' && q.p[0] && q.p[0].sock && q.p[0].uid !== user.id), q = W.find(q => q.z.cfg.rezim === c.rezim) || W[0];
        if (q) return sit(q, 1); r = create(c, true); if (!r) return err('Herní server je teď plný, zkus to za chvíli.'); return sit(r, 0);
      }
      if (t === 'join') {
        const pin = String(m.pin ?? '').replace(/\D/g, '').slice(0, 6), q = rooms.get(pin); if (!q || (m.gid && m.gid !== q.gid)) return emit(socket, { t: 'missing', msg: 'Zápas s tímto PINem neexistuje.' });
        if (socket.data.pin && socket.data.pin !== pin) leave(true); const i = seat(q, user.id);
        if (i >= 0) { const p = q.p[i]; if (p.sock && p.sock !== socket) { emit(p.sock, { t: 'kicked', msg: 'Zápas je otevřený v jiném okně.' }); p.sock.data.pin = null; } p.sock = socket; p.off = 0; p.gone = false; socket.data.pin = pin; emit(socket, view(q, i)); return lide(q); }
        if (q.stav === 'ceka' && !q.p[1]) return sit(q, 1); return emit(socket, { t: 'missing', msg: 'Zápas už má oba hráče.' });
      }
      if (t === 'leave') { leave(true); return emit(socket, { t: 'bye' }); }
      if (!r) return; const i = seat(r, user.id); if (i < 0 || r.p[i].sock !== socket) return;
      if (t === 'slovo') return r.z.slovo(i, m.s, m.z, m.n);
      if (t === 'blok') return r.z.blok(i, m.off);
      if (t === 'again' && r.stav === 'konec') { r.more[i] = true; if (r.more[0] && r.more[1] && r.p[0].sock && r.p[1].sock) return start(r); return lide(r); }
      if (t === 'emo' && Number.isInteger(m.e) && m.e >= 0 && m.e < EMO) { if (now() - (socket.data.emo || 0) < 1200) return; socket.data.emo = now(); return all(r, { t: 'emo', by: i, e: m.e }); }
    });
    socket.on('disconnect', () => leave(false));
  });

  let k = 0;
  const timer = setInterval(() => {
    const t = now(); for (const r of rooms.values()) if (r.stav === 'hra') r.z.tik(); if (++k % 10) return;
    for (const r of [...rooms.values()]) {
      const off = r.p.map(p => !!p && !p.sock && t - p.off > graceMs);
      if (r.stav === 'hra') { if (off[0] && off[1]) drop(r); else if (off[0] || off[1]) r.z.ukonci(off[0] ? 1 : 0, 'odesel'); }
      else if (r.p.every((p, i) => !p || off[i])) drop(r);
      else if (r.stav === 'ceka' && t - r.created > WAIT_MS) { all(r, { t: 'kicked', msg: 'Na soupeře se čekalo moc dlouho, místnost se zavřela.' }); drop(r); }
      else if (t - r.started > 3 * 3600_000) drop(r);
    }
  }, 50);
  return { nsp, rooms, close: () => clearInterval(timer) };
}
