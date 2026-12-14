// Lodě – online bitvy 1 na 1 (jmenný prostor /lode). Rozhraní ostatních her se nemění.
// Server je jediný zdroj stavu: zná rozmístění obou flotil (soupeři ho do konce bitvy neposílá), vyhodnocuje střely,
// hlídá čas a výsledek podepíše (druh „lres“). Přihlášení: token podepsaný PHP (druh „ltok“).
// Pro případ výpadku dostávají hráči s každou střelou zašifrovaný stav („seal“) – rozšifruje ho jen PHP a bitva tam pokračuje.
import { randomBytes, randomInt, createHash, createCipheriv } from 'node:crypto';
import { verifyPayload, signPayload } from './bum.mjs';
import { Board, fleetName, validFleet, randomFleet } from './lode/pravidla.js';

export const PROTOCOL = 1;
const MAX_ROOMS = 150, MAX_WATCH = 35, GRACE_MS = 60_000, WAIT_MS = 30 * 60_000, PLACE_MS = 150_000, TURN_MS = 45_000, IDLE_MAX = 3, EMO = 8;
const now = () => Date.now();

export function sealState(secret, o) {
  const iv = randomBytes(16), c = createCipheriv('aes-256-cbc', createHash('sha256').update('lode-seal.' + secret).digest(), iv);
  return signPayload(secret, 'lsea', { i: iv.toString('base64'), d: Buffer.concat([c.update(JSON.stringify(o)), c.final()]).toString('base64'), e: Math.floor(now() / 1000) + 6 * 3600 });
}

export function attachLode(io, { secret = '', graceMs = GRACE_MS, placeMs = PLACE_MS, turnMs = TURN_MS } = {}) {
  const nsp = io.of('/lode'), rooms = new Map();
  nsp.use((socket, next) => {
    if (!secret) return next(new Error('mp_off'));
    const t = verifyPayload(secret, 'ltok', socket.handshake.auth && socket.handshake.auth.token);
    if (!t || typeof t.u !== 'string' || !t.u) return next(new Error('auth'));
    socket.data.user = { id: t.u.slice(0, 40), nick: String(t.n || '').slice(0, 16).trim() || 'Hráč' };
    next();
  });
  const emit = (s, m) => { if (s) s.emit('m', m); };
  const all = (r, m) => nsp.to('r' + r.pin).emit('m', m);
  const seat = (r, uid) => r.p.findIndex(p => p && p.uid === uid);
  const left = r => r.until ? Math.max(0, r.until - now()) : 0;
  const seal = r => r.state === 'play' ? sealState(secret, { g: r.gid, f: r.fleet, a: r.again, u: r.p.map(p => p.uid), n: r.p.map(p => p.nick), s: r.ships, l: r.log.map(e => e[0] * 100 + e[1]), t: r.turn }) : '';
  const view = (r, you, sl) => ({ t: 'room', pin: r.pin, gid: you >= 0 ? r.gid : '', state: r.state, you, fleet: r.fleet, again: r.again, quick: r.quick, p: r.p.map(p => p && { nick: p.nick, on: !!p.sock, ready: !!r.ships[r.p.indexOf(p)] }), watch: r.watch.size, log: r.log, turn: r.turn, left: left(r), res: r.res, save: r.save, more: r.more, ships: r.state === 'end' ? r.ships : r.ships.map((s, i) => i === you ? s : null), seal: you >= 0 ? sl : '' });
  function send(r) { const sl = seal(r); r.p.forEach((p, i) => p && emit(p.sock, view(r, i, sl))); for (const s of r.watch) emit(s, view(r, -1)); }
  const drop = r => { rooms.delete(r.pin); nsp.in('r' + r.pin).socketsLeave('r' + r.pin); };
  const reset = r => Object.assign(r, { gid: randomBytes(8).toString('hex'), ships: [null, null], b: null, log: [], turn: -1, until: 0, res: null, save: null, more: [false, false], idle: [0, 0], started: now() });
  function create(user, fleet, again, quick) {
    if (rooms.size >= MAX_ROOMS) return null; let pin; do pin = String(randomInt(1000, 10000)); while (rooms.has(pin));
    const r = { pin, state: 'wait', fleet: fleetName(fleet), again: again !== false, quick: !!quick, p: [null, null], watch: new Set(), first: randomInt(2), created: now() }; reset(r); rooms.set(pin, r); return r;
  }
  const placing = r => { r.state = 'place'; r.until = now() + placeMs; r.started = now(); };
  function start(r) {
    if (r.state !== 'place' || !r.ships[0] || !r.ships[1]) return false;
    r.b = r.ships.map(s => new Board(r.fleet, s)); r.state = 'play'; r.turn = r.first; r.until = now() + turnMs; r.started = now(); return true;
  }
  // w = vítěz 0/1; why: fleet (vše potopeno) | left (odešel) | resign (vzdal) | idle (nehrál)
  function end(r, w, why) {
    if (r.state !== 'play') return; r.state = 'end'; r.turn = -1; r.until = 0; r.res = { w, why }; r.more = [false, false];
    if (r.log.length > 1) { const st = i => { const m = r.log.filter(e => e[0] === i); return [m.length, m.filter(e => e[2]).length]; }; r.save = signPayload(secret, 'lres', { id: r.gid, p: r.p.map(p => p.nick), u: r.p.map(p => p.uid), w, why, s: [st(0), st(1)], f: r.fleet, dur: Math.round((now() - r.started) / 1000), e: Math.floor(now() / 1000) + 6 * 3600 }); }
    send(r);
  }
  function shoot(r, i, c, auto) {
    const e = r.b[1 - i].shoot(i, c); if (!e) return false;
    r.log.push(e); if (!(e[2] && r.again)) r.turn = 1 - i; r.until = now() + turnMs;
    const win = r.b[1 - i].done, m = { t: 'shot', e, n: r.log.length, turn: win ? -1 : r.turn, left: left(r), auto: auto ? 1 : 0 }, sl = win ? '' : seal(r);
    r.p.forEach(p => p && emit(p.sock, { ...m, seal: sl })); for (const s of r.watch) emit(s, m);
    if (win) end(r, i, 'fleet'); return true;
  }

  nsp.on('connection', socket => {
    const user = socket.data.user; let n = 0, win = now();
    const flood = () => { const t = now(); if (t - win > 1000) { win = t; n = 0; } return ++n > 20; };
    const mine = () => rooms.get(socket.data.pin);
    const err = msg => emit(socket, { t: 'error', msg });
    emit(socket, { t: 'hello', srv: PROTOCOL });
    function enter(r) { socket.data.pin = r.pin; socket.join('r' + r.pin); }
    function sit(r, i) { r.p[i] = { uid: user.id, nick: user.nick, sock: socket, off: 0 }; enter(r); if (r.p[0] && r.p[1] && r.state === 'wait') { placing(r); start(r); } send(r); }
    function leave(hard) {
      const r = mine(); if (!r) return; socket.leave('r' + r.pin); socket.data.pin = null; r.watch.delete(socket); const i = seat(r, user.id);
      if (i >= 0 && r.p[i].sock === socket) {
        r.p[i].sock = null; r.p[i].off = now();
        if (hard) { if (r.state === 'play') end(r, 1 - i, 'left'); else if (r.state !== 'end') { all(r, { t: 'kicked', msg: 'Soupeř odešel ještě před bitvou.' }); return drop(r); } r.p[i].gone = true; }
      }
      if (r.p.every(p => !p || p.gone) && !r.watch.size) return drop(r); send(r);
    }
    socket.on('m', m => {
      if (flood() || !m || typeof m !== 'object') return; const t = m.t; let r = mine();
      if (t === 'create' || t === 'quick') {
        leave(true); const f = fleetName(m.fleet);
        if (t === 'quick') for (const q of rooms.values()) if (q.quick && q.state === 'wait' && q.fleet === f && q.p[0] && q.p[0].sock && q.p[0].uid !== user.id) return sit(q, 1);
        r = create(user, f, t === 'quick' ? true : m.again, t === 'quick'); if (!r) return err('Herní server je teď plný, zkus to za chvíli.'); return sit(r, 0);
      }
      if (t === 'join') {
        const pin = String(m.pin ?? '').replace(/\D/g, '').slice(0, 6), q = rooms.get(pin); if (!q) return emit(socket, { t: 'missing', msg: 'Bitva s tímto PINem neexistuje.' });
        if (socket.data.pin && socket.data.pin !== pin) leave(true); const i = seat(q, user.id);
        if (i >= 0) { const p = q.p[i]; if (p.sock && p.sock !== socket) { emit(p.sock, { t: 'kicked', msg: 'Bitva je otevřená v jiném okně.' }); p.sock.leave('r' + pin); p.sock.data.pin = null; } p.sock = socket; p.off = 0; p.gone = false; enter(q); return send(q); }
        const f = q.p.findIndex(p => !p); if (f >= 0 && q.state === 'wait') return sit(q, f);
        if (q.watch.size >= MAX_WATCH) return err('Místnost je plná.'); q.watch.add(socket); enter(q); return send(q);
      }
      if (t === 'leave') { leave(true); return emit(socket, { t: 'bye' }); }
      if (!r) return; const i = seat(r, user.id); if (i < 0 || r.p[i].sock !== socket) return;
      if (t === 'ready' && (r.state === 'wait' || r.state === 'place') && !r.ships[i]) { if (!validFleet(r.fleet, m.ships)) return err('Lodě se nesmějí dotýkat ani přesahovat plochu.'); r.ships[i] = m.ships.map(s => s.map(Number)); start(r); return send(r); }
      if (t === 'shot') { if (r.state !== 'play' || r.turn !== i || m.n !== r.log.length || !shoot(r, i, m.c)) return emit(socket, view(r, i, seal(r))); r.idle[i] = 0; return; }
      if (t === 'resign') return end(r, 1 - i, 'resign');
      if (t === 'again' && r.state === 'end') { r.more[i] = true; if (r.more[0] && r.more[1] && r.p[0].sock && r.p[1].sock) { const f = r.res.w === 0 ? 1 : 0; reset(r); r.first = f; placing(r); } return send(r); }   // v odvetě začíná poražený
      if (t === 'emo' && Number.isInteger(m.e) && m.e >= 0 && m.e < EMO) { if (now() - (socket.data.emo || 0) < 1200) return; socket.data.emo = now(); return all(r, { t: 'emo', by: i, e: m.e }); }
    });
    socket.on('disconnect', () => leave(false));
  });

  const timer = setInterval(() => {
    const t = now();
    for (const r of [...rooms.values()]) {
      const off = r.p.map(p => !!p && !p.sock && t - p.off > graceMs);
      if (r.state === 'play') {
        if (off[0] && off[1]) { drop(r); continue; } if (off[0] || off[1]) { end(r, off[0] ? 1 : 0, 'left'); continue; }
        if (t < r.until) continue; const i = r.turn; if (!r.p[i].sock) { r.until = t + 5000; continue; }          // odpojenému čas neběží, čeká se na návrat
        if (++r.idle[i] >= IDLE_MAX) { end(r, 1 - i, 'idle'); continue; } const o = r.b[1 - i].open; shoot(r, i, o[randomInt(o.length)], true);
      } else if (r.state === 'place') {
        if (off[0] || off[1]) { all(r, { t: 'kicked', msg: 'Soupeř se odpojil ještě před bitvou.' }); drop(r); continue; }
        if (t >= r.until) { r.ships = r.ships.map(s => s || randomFleet(r.fleet)); start(r); send(r); }
      } else if (!r.p.some(p => p && p.sock) && !r.watch.size && r.p.every(p => !p || t - p.off > graceMs)) drop(r);
      else if (r.state === 'wait' && t - r.created > WAIT_MS) { all(r, { t: 'kicked', msg: 'Na soupeře se čekalo moc dlouho, místnost se zavřela.' }); drop(r); }
      else if (t - r.started > 6 * 3600_000) drop(r);
    }
  }, 500);
  return { nsp, rooms, close: () => clearInterval(timer) };
}
