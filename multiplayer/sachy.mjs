// Živé šachy – online partie (jmenný prostor /sachy). Rozhraní ostatních her se nemění.
// Server je jediný zdroj stavu partie: každý tah ověří (sachy/engine.js = stejný soubor jako v prohlížeči),
// měří čas, rozhoduje o konci a výsledek podepíše (druh „sres“). Přihlášení: token podepsaný PHP (druh „stok“).
// Po síti jde celý stav jen při vstupu nebo změně místnosti, jinak jen jednotlivé tahy.
import { randomBytes, randomInt } from 'node:crypto';
import { verifyPayload, signPayload } from './bum.mjs';
import { Chess } from './sachy/engine.js';

export const PROTOCOL = 1;
const MAX_ROOMS = 150, MAX_WATCH = 35, GRACE_MS = 60_000, WAIT_MS = 30 * 60_000;
const TIMES = { '0': [0, 0], '3': [3, 2], '5': [5, 0], '10': [10, 0], '15': [15, 10] };
const EMO = 8;

export function attachSachy(io, { secret = '', graceMs = GRACE_MS } = {}) {
  const nsp = io.of('/sachy'), rooms = new Map();
  nsp.use((socket, next) => {
    if (!secret) return next(new Error('mp_off'));
    const t = verifyPayload(secret, 'stok', socket.handshake.auth && socket.handshake.auth.token);
    if (!t || typeof t.u !== 'string' || !t.u) return next(new Error('auth'));
    socket.data.user = { id: t.u.slice(0, 40), nick: String(t.n || '').slice(0, 16).trim() || 'Hráč' };
    next();
  });
  const emit = (s, m) => { if (s) s.emit('m', m); };
  const all = (r, m) => nsp.to('r' + r.pin).emit('m', m);
  const seat = (r, uid) => r.p.findIndex(p => p && p.uid === uid);
  const clocks = r => r.clock.map((c, i) => r.ms && r.state === 'play' && r.run === i ? Math.max(0, Math.round(c - (Date.now() - r.at))) : Math.round(c));
  const view = (r, you) => ({ t: 'room', pin: r.pin, gid: you >= 0 ? r.gid : '', state: r.state, you, time: r.time, inc: r.inc, quick: r.quick, p: r.p.map(p => p && { nick: p.nick, on: !!p.sock }), watch: r.watch.size, moves: r.moves, clock: clocks(r), run: r.run, res: r.res, save: r.save, draw: r.draw, again: r.again });
  function send(r) { r.p.forEach((p, i) => p && emit(p.sock, view(r, i))); for (const s of r.watch) emit(s, view(r, -1)); }
  const drop = r => { rooms.delete(r.pin); nsp.in('r' + r.pin).socketsLeave('r' + r.pin); };
  function reset(r) { const [m, i] = TIMES[r.time]; Object.assign(r, { gid: randomBytes(8).toString('hex'), g: new Chess(), moves: [], clock: [m * 60000, m * 60000], ms: m * 60000, inc: i * 1000, run: -1, at: 0, res: null, save: null, draw: -1, again: [false, false], started: Date.now() }); }
  function create(user, time, color, quick) {
    if (rooms.size >= MAX_ROOMS) return null; let pin; do pin = String(randomInt(1000, 10000)); while (rooms.has(pin));
    const r = { pin, state: 'wait', time: TIMES[time] ? String(time) : '10', quick: !!quick, p: [null, null], watch: new Set(), first: color === 0 || color === 1 ? color : randomInt(2), created: Date.now() }; reset(r); rooms.set(pin, r); return r;
  }
  // konec partie: w = 0 bílý, 1 černý, -1 remíza
  function end(r, w, why) {
    if (r.state !== 'play') return; r.clock = clocks(r); r.run = -1; r.state = 'end'; r.res = { w, why }; r.draw = -1; r.again = [false, false];
    if (r.moves.length > 1 && r.p[0] && r.p[1]) r.save = signPayload(secret, 'sres', { id: r.gid, p: r.p.map(p => p.nick), u: r.p.map(p => p.uid), w, why, n: r.moves.length, time: r.time, dur: Math.round((Date.now() - r.started) / 1000), moves: r.moves.join(' ').slice(0, 3000), e: Math.floor(Date.now() / 1000) + 6 * 3600 });
    send(r);
  }
  function flag(r) { if (r.state === 'play' && r.ms && r.run >= 0 && r.clock[r.run] - (Date.now() - r.at) <= 0) { const l = r.run; r.clock[l] = 0; r.at = Date.now(); r.g.canWin(l ? 0 : 8) ? end(r, 1 - l, 'time') : end(r, -1, 'timemat'); return true; } return false; }

  nsp.on('connection', socket => {
    const user = socket.data.user; let n = 0, win = Date.now();
    const flood = () => { const t = Date.now(); if (t - win > 1000) { win = t; n = 0; } return ++n > 20; };
    const mine = () => rooms.get(socket.data.pin);
    const err = msg => emit(socket, { t: 'error', msg });
    emit(socket, { t: 'hello', srv: PROTOCOL });
    function enter(r) { socket.data.pin = r.pin; socket.join('r' + r.pin); }
    function sit(r, i) { r.p[i] = { uid: user.id, nick: user.nick, sock: socket, off: 0 }; enter(r); if (r.p[0] && r.p[1] && r.state === 'wait') { r.state = 'play'; r.started = Date.now(); r.run = -1; } send(r); }
    function leave(hard) {
      const r = mine(); if (!r) return; socket.leave('r' + r.pin); socket.data.pin = null; r.watch.delete(socket); const i = seat(r, user.id);
      if (i >= 0 && r.p[i].sock === socket) { r.p[i].sock = null; r.p[i].off = Date.now(); if (hard) { if (r.state === 'play') end(r, 1 - i, 'left'); else if (r.state === 'wait') return drop(r); r.p[i].gone = true; } }
      if (r.p.every(p => !p || p.gone || (r.state !== 'play' && !p.sock && hard)) && !r.watch.size) return drop(r); send(r);
    }
    socket.on('m', m => {
      if (flood() || !m || typeof m !== 'object') return; const t = m.t; let r = mine();
      if (t === 'create' || t === 'quick') {
        leave(true);
        if (t === 'quick') { for (const q of rooms.values()) if (q.quick && q.state === 'wait' && q.time === String(m.time)) { const i = q.p.findIndex(p => !p), o = q.p[1 - i]; if (o && o.sock && o.uid !== user.id) return sit(q, i); } }
        r = create(user, m.time, m.color, t === 'quick'); if (!r) return err('Herní server je teď plný, zkus to za chvíli.'); return sit(r, r.first);
      }
      if (t === 'join') {
        const pin = String(m.pin ?? '').replace(/\D/g, '').slice(0, 6), q = rooms.get(pin); if (!q) return emit(socket, { t: 'missing', msg: 'Partie s tímto PINem neexistuje.' });
        if (socket.data.pin && socket.data.pin !== pin) leave(true); const i = seat(q, user.id);
        if (i >= 0) { const p = q.p[i]; if (p.sock && p.sock !== socket) { emit(p.sock, { t: 'kicked', msg: 'Partie je otevřená v jiném okně.' }); p.sock.leave('r' + pin); p.sock.data.pin = null; } p.sock = socket; p.off = 0; p.gone = false; enter(q); return send(q); }
        const f = q.p.findIndex(p => !p); if (f >= 0 && q.state === 'wait') return sit(q, f);
        if (q.watch.size >= MAX_WATCH) return err('Místnost je plná.'); q.watch.add(socket); enter(q); return send(q);
      }
      if (t === 'leave') { leave(true); return emit(socket, { t: 'bye' }); }
      if (!r) return; const i = seat(r, user.id); if (i < 0 || r.p[i].sock !== socket) return;
      if (t === 'move') {
        if (r.state !== 'play' || flag(r)) return; const g = r.g, side = g.turn >> 3; if (side !== i || m.n !== r.moves.length) return emit(socket, view(r, i));
        const mv = typeof m.u === 'string' && m.u.length < 6 ? g.find(m.u) : 0; if (!mv) return emit(socket, view(r, i));
        const now = Date.now(); if (r.ms && r.run >= 0) r.clock[i] = Math.max(0, r.clock[i] - (now - r.at)) + r.inc; g.make(mv); r.moves.push(m.u); r.at = now; r.run = r.ms && r.moves.length > 1 ? 1 - i : -1;   // čas běží po prvním tahu obou
        if (r.draw === 1 - i) r.draw = -1; all(r, { t: 'mv', u: m.u, n: r.moves.length, clock: clocks(r), run: r.run, draw: r.draw });
        const s = g.status(); if (s === 'mate') end(r, i, 'mate'); else if (s !== 'play') end(r, -1, s); else if (r.moves.length > 700) end(r, -1, 'fifty'); return;
      }
      if (t === 'resign' && r.state === 'play') return end(r, 1 - i, 'resign');
      if (t === 'draw' && r.state === 'play') { if (m.a === 'no') { if (r.draw === 1 - i) { r.draw = -1; all(r, { t: 'draw', by: -1, no: 1 }); } return; } if (r.draw === 1 - i) return end(r, -1, 'agree'); if (r.draw < 0 && r.moves.length !== r.p[i].dn) { r.p[i].dn = r.moves.length; r.draw = i; all(r, { t: 'draw', by: i }); } return; }
      if (t === 'again' && r.state === 'end') { r.again[i] = true; if (r.again[0] && r.again[1] && r.p[0].sock && r.p[1].sock) { r.p.reverse(); reset(r); r.state = 'play'; } return send(r); }
      if (t === 'emo' && Number.isInteger(m.e) && m.e >= 0 && m.e < EMO) { const now = Date.now(); if (now - (socket.data.emo || 0) < 1200) return; socket.data.emo = now; return all(r, { t: 'emo', by: i, e: m.e }); }
    });
    socket.on('disconnect', () => leave(false));
  });

  const timer = setInterval(() => {
    const now = Date.now();
    for (const r of [...rooms.values()]) {
      if (flag(r)) continue;
      if (r.state === 'play') { const off = r.p.map(p => !p.sock && now - p.off > graceMs); if (off[0] && off[1]) { drop(r); continue; } const i = off.indexOf(true); if (i >= 0) end(r, 1 - i, 'left'); }
      else if (!r.p.some(p => p && p.sock) && !r.watch.size && r.p.every(p => !p || now - p.off > graceMs)) drop(r);
      else if (r.state === 'wait' && now - r.created > WAIT_MS) { all(r, { t: 'kicked', msg: 'Na soupeře se čekalo moc dlouho, místnost se zavřela.' }); drop(r); }
      else if (now - r.started > 6 * 3600_000) drop(r);
    }
  }, 500);
  return { nsp, rooms, close: () => clearInterval(timer) };
}
