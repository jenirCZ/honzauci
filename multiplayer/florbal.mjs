// Florbal 3D – online zápas 1 na 1 (jmenný prostor /florbal).
// Rozhraní ostatních her (výchozí jmenný prostor, /bum, /zima) se nemění.
//
// Protokol 2 („hostitel“): zápas počítá prohlížeč zakladatele (stejný sim.js jako hra proti AI).
// Server simulaci nepočítá – jen přeposílá: vstupy spoluhráče → hostiteli, snímky a události hostitele → ostatním.
// Proto zvládne desítky zápasů i na Render Free (0,1 CPU). Jeden zdroj živého stavu na partii = hostitel.
// Výpadek hostitele: simulaci převezme druhý hráč z posledního snímku (adoptSnap), po návratu je z něj spoluhráč.
// Výsledek: server si sám čte přeposílané snímky (skóre, čas, třetiny) a podepíše (druh „fres“) jen výsledek,
// který dává smysl – zápas trval celou dobu, hodiny běžely skutečnou rychlostí, skóre rostlo po jednom gólu.
// Přihlášení: krátkodobý token podepsaný PHP (HMAC, tajemství BUM_SECRET, druh „ftok“).
import { randomBytes, randomInt } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { verifyPayload, signPayload } from './bum.mjs';
import { createSim, TEAM_DEFS } from './florbal/sim.js';

export const PROTOCOL = 2;
const GRACE_MS = 30_000;          // návrat po výpadku: tým mezitím hraje AI
const HOSTLESS_MS = 30_000;       // bez hostitele (nikdo nemůže převzít) → zápas skončí bez výsledku
const MAX_ROOMS = 60;
const ROOM_PEOPLE = 30;           // 2 hráči + diváci
const MAX_SNAP = 4096;            // bajtů na snímek (běžně ~0,6 kB)
const LENS = new Set([120, 300, 600]);
const KEYS = new Set(['Space', 'KeyQ', 'KeyE', 'KeyR', 'KeyU', 'KeyA', 'KeyS', 'KeyD', 'KeyW', 'KeyC']);
const NT = TEAM_DEFS.length;

const clampInt = (v, lo, hi) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
const decoder = createSim({ noReplay: true });     // jen čtení snímků (ověření výsledku)

// sestavy týmů od hostitele: jen jména a čísla, oříznuté
function cleanSpecs(v) {
  if (!Array.isArray(v) || v.length !== 2) return null;
  try { if (JSON.stringify(v).length > 6000) return null; } catch { return null; }
  const pl = a => Array.isArray(a) ? [String(a[0] ?? '').slice(0, 24), a[1] == null ? null : clampInt(a[1], 0, 99)] : ['', null];
  return v.map(t => t && typeof t === 'object' && Array.isArray(t.field)
    ? { goalie: pl(t.goalie), field: t.field.slice(0, 12).map(pl) } : null);
}
function cleanLog(v) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 40).map(l => ({ tid: clampInt(l && l.tid, 0, 1), text: String(l && l.text || '').slice(0, 80) }));
}

export function attachFlorbal(io, { secret = '' } = {}) {
  const nsp = io.of('/florbal');
  const rooms = new Map();
  const stats = { snaps: 0, bytes: 0 };

  nsp.use((socket, next) => {
    if (!secret) return next(new Error('mp_off'));
    const t = verifyPayload(secret, 'ftok', socket.handshake.auth && socket.handshake.auth.token);
    if (!t || typeof t.u !== 'string' || !t.u) return next(new Error('auth'));
    socket.data.user = { id: t.u.slice(0, 40), nick: String(t.n || '').slice(0, 16).trim() || 'Hráč' };
    next();
  });

  const emit = (sock, msg) => { if (sock) sock.emit('m', msg); };
  const broadcast = (room, msg) => nsp.to('r' + room.pin).emit('m', msg);
  const online = s => !!(s && s.sock);
  const slotOf = (room, uid) => room.slots.findIndex(s => s && s.uid === uid);
  const people = room => room.slots.filter(Boolean).length + room.watch.size;
  const roomEmpty = room => !room.slots.some(s => s && (s.sock || (s.offAt && performance.now() - s.offAt < GRACE_MS))) && !room.watch.size;

  function view(room) {
    return {
      t: 'lobby', pin: room.pin, host: room.host, state: room.state, set: room.set,
      slots: room.slots.map(s => s && { nick: s.nick, uid: s.uid, on: online(s) }),
      watch: [...room.watch.values()].slice(0, ROOM_PEOPLE).map(w => w.nick),
    };
  }
  const sendView = room => broadcast(room, view(room));
  function pickHost(room) {
    if (room.host && (room.slots.some(s => s && s.uid === room.host && online(s)) || room.watch.has(room.host))) return;
    const h = room.slots.find(online) || [...room.watch.values()][0];
    room.host = h ? h.uid : null;
  }
  function attach(socket, room) { socket.data.pin = room.pin; socket.join('r' + room.pin); }
  function detachSocket(socket) { if (socket.data.pin) socket.leave('r' + socket.data.pin); socket.data.pin = null; }
  function deleteRoom(room) { rooms.delete(room.pin); nsp.in('r' + room.pin).socketsLeave('r' + room.pin); }
  function cleanSet(v, old) {
    const o = { home: old ? old.home : 0, away: old ? old.away : 2, len: old ? old.len : 120 };
    if (v && typeof v === 'object') {
      if (v.home !== undefined) o.home = clampInt(v.home, 0, NT - 1);
      if (v.away !== undefined) o.away = clampInt(v.away, 0, NT - 1);
      if (LENS.has(Number(v.len))) o.len = Number(v.len);
    }
    if (o.home === o.away) o.away = (o.home + 1) % NT;
    return o;
  }

  /* ---------- zápas: hostitel ---------- */
  const humansOn = room => room.slots.map(s => online(s));
  function startPayload(room, you, sock) {
    const host = !!(room.hostSock && room.hostSock === sock);
    const p = { t: 'start', you, set: room.set, specs: room.specs, nicks: room.slots.map(s => s ? s.nick : null), log: room.log, host, humans: humansOn(room) };
    if (host && room.last) p.adopt = { n: room.last.n, buf: room.last.buf };
    return p;
  }
  function tellHost(room, msg) { if (room.hostSock) room.hostSock.emit('m', msg); }
  function setHost(room, sock, uid) {
    room.hostSock = sock; room.hostUid = uid; room.hostLostAt = 0;
    const i = slotOf(room, uid);
    emit(sock, startPayload(room, i >= 0 && room.slots[i].sock === sock ? i : -1, sock));
  }
  // hostitel vypadl → simulaci převezme online hráč (jinak čekáme na návrat)
  function migrateHost(room) {
    if (room.state !== 'playing' || room.hostSock) return;
    if (!room.hostLostAt) room.hostLostAt = performance.now();
    const i = room.slots.findIndex(online);
    if (i >= 0) setHost(room, room.slots[i].sock, room.slots[i].uid);   // bez snímku začne zápas znovu od úvodu
  }
  function startMatch(room, sock, specs) {
    room.state = 'playing'; room.started = Date.now(); room.specs = specs; room.log = []; room.last = null;
    room.v = { live: 0, real: 0, clock: 0, bad: 0, prev: null, prevAt: 0, snaps: 0 };
    room.hostSock = sock; room.hostUid = sock.data.user.id; room.hostLostAt = 0;
    room.slots.forEach((s, i) => { if (online(s)) emit(s.sock, startPayload(room, i, s.sock)); });
    for (const w of room.watch.values()) emit(w.sock, startPayload(room, -1, w.sock));
    sendView(room);
  }
  // ověření z přeposílaných snímků: skóre roste po jednom, hodiny běží skutečnou rychlostí
  function track(room, o, now) {
    const v = room.v, p = v.prev;
    v.snaps++;
    if (p) {
      for (let k = 0; k < 2; k++) { const d = o.score[k] - p.score[k]; if (d < 0 || d > 1) v.bad++; }
      if (o.phase === 'live' && p.phase === 'live' && o.period === p.period) {
        const dc = p.clock - o.clock, dt = (now - v.prevAt) / 1000;
        if (dc >= 0 && dc < 5) { v.clock += dc; v.real += dt; }
        else if (dc < -0.15) v.bad++;                                    // hodiny nesmí couvat
      }
    }
    v.prev = { score: o.score.slice(), phase: o.phase, period: o.period, clock: o.clock }; v.prevAt = now;
  }
  function finishMatch(room) {
    const o = room.last && room.last.dec, v = room.v;
    const players = room.slots.map((s, i) => s && { team: i, uid: s.uid, nick: s.nick }).filter(Boolean);
    let save = null, why = '';
    if (!o) why = 'žádný stav zápasu';
    else if (v.bad > 0) why = 'nesouvislé skóre nebo čas';
    else if (v.clock < room.set.len * 3 * 0.9) why = 'zápas neproběhl celý';
    else if (v.real < v.clock * 0.8) why = 'čas běžel příliš rychle';
    else if (o.period < 3) why = 'chybí třetiny';
    if (!why) {
      save = signPayload(secret, 'fres', {
        id: randomBytes(8).toString('hex'), pin: room.pin, home: room.set.home, away: room.set.away, len: room.set.len,
        teams: [room.set.home, room.set.away].map(k => String(TEAM_DEFS[k]?.short || TEAM_DEFS[k]?.name || '')),
        score: o.score.slice(), shots: o.shots.slice(), saves: o.saves.slice(), poss: o.poss.map(Math.round), ot: o.period > 3 ? 1 : 0, players,
        goals: room.log.slice(0, 40).map(l => [l.tid, l.text]),
        duration: Math.round((Date.now() - room.started) / 1000), e: Math.floor(Date.now() / 1000) + 6 * 3600,
      });
    }
    const S = o || { score: [0, 0], shots: [0, 0], saves: [0, 0], poss: [50, 50], period: 3 };
    broadcast(room, { t: 'end', score: S.score, shots: S.shots, saves: S.saves, poss: S.poss.map(Math.round), period: S.period, log: room.log, save, why });
    room.state = 'lobby'; room.hostSock = null; room.hostUid = null; room.last = null; room.specs = null;
    room.slots.forEach((s, i) => { if (s && !s.sock) room.slots[i] = null; });
    pickHost(room);
    if (roomEmpty(room)) deleteRoom(room); else sendView(room);
  }

  /* ---------- zprávy ---------- */
  nsp.on('connection', socket => {
    const user = socket.data.user;
    let count = 0, win = performance.now();
    const flood = (max = 150) => {                     // limit zpráv za sekundu (klávesy, pohyb i lobby)
      const now = performance.now();
      if (now - win > 1000) { win = now; count = 0; }
      return ++count > max;
    };
    socket.emit('m', { t: 'hello', srv: PROTOCOL });
    socket.on('pi', (t, cb) => { if (typeof cb === 'function') cb(t); });      // měření odezvy (ping)

    const roomOf = () => rooms.get(socket.data.pin);
    const isHost = room => room && room.hostSock === socket;

    function leaveRoom() {
      const room = roomOf();
      detachSocket(socket);
      if (!room) return;
      const w = room.watch.get(user.id);
      if (w && w.sock === socket) room.watch.delete(user.id);
      const i = slotOf(room, user.id);
      if (i >= 0 && room.slots[i].sock === socket) {
        if (room.state === 'lobby') room.slots[i] = null;
        else { room.slots[i].sock = null; room.slots[i].gone = true; room.slots[i].offAt = 1; tellHost(room, { t: 'peer', team: i, on: false }); }
      }
      if (isHost(room)) { room.hostSock = null; migrateHost(room); }
      pickHost(room);
      if (roomEmpty(room)) deleteRoom(room); else sendView(room);
    }
    function sit(room, i) {
      room.slots[i] = { uid: user.id, nick: user.nick, sock: socket, offAt: 0, gone: false };
      room.watch.delete(user.id);
      pickHost(room);
    }

    // vstupy spoluhráče → hostiteli (tým určuje server podle místa, ne klient)
    socket.on('k', (code, down) => {
      const room = roomOf();
      if (!room || room.state !== 'playing' || typeof code !== 'string' || !KEYS.has(code)) return;
      const i = slotOf(room, user.id);
      if (i < 0 || room.slots[i].sock !== socket || isHost(room) || flood()) return;
      if (room.hostSock) room.hostSock.emit('gk', i, code, !!down);
    });
    socket.on('v', (x, z, spr, ax, ay) => {
      const room = roomOf();
      if (!room || room.state !== 'playing' || !Number.isFinite(x) || !Number.isFinite(z)) return;
      const i = slotOf(room, user.id);
      if (i < 0 || room.slots[i].sock !== socket || isHost(room) || flood()) return;
      if (room.hostSock) room.hostSock.emit('gv', i, Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, z)), !!spr, Math.sign(+ax || 0), Math.sign(+ay || 0));
    });
    // snímek od hostitele → všem ostatním v místnosti (+ ověření výsledku)
    socket.on('S', (n, buf, ev) => {
      const room = roomOf();
      if (!isHost(room) || room.state !== 'playing' || !Number.isFinite(n) || !buf || !(buf.byteLength > 40) || buf.byteLength > MAX_SNAP || flood(200)) return;
      let dec;
      try { dec = decoder.decodeSnap(new Uint8Array(buf)); } catch { return; }
      const now = performance.now();
      track(room, dec, now);
      room.last = { n, buf, dec };
      stats.snaps++; stats.bytes += buf.byteLength;
      // nejdřív snímek (volatile: pomalému klientovi se zastaralý snímek zahodí), pak události –
      // opačně by odesílaná událost zablokovala spojení a volatile snímek by se zahodil všem
      socket.to('r' + room.pin).volatile.emit('s', n, buf);
      if (Array.isArray(ev) && ev.length) socket.to('r' + room.pin).emit('m', { t: 'ev', ev: ev.slice(0, 60) });
    });

    socket.on('m', msg => {
      if (flood() || !msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
      const t = msg.t;
      let room = roomOf();

      if (t === 'create') {
        leaveRoom();
        if (rooms.size >= MAX_ROOMS) return emit(socket, { t: 'error', msg: 'Herní server je teď plný, zkus to za chvíli.' });
        let pin;
        do pin = String(randomInt(1000, 10000)); while (rooms.has(pin));
        room = { pin, host: user.id, slots: [null, null], watch: new Map(), state: 'lobby', set: cleanSet(msg.set), created: Date.now(), log: [], last: null, hostSock: null };
        rooms.set(pin, room);
        attach(socket, room);
        sit(room, 0);
        return sendView(room);
      }
      if (t === 'join') {
        const pin = String(msg.pin ?? '').replace(/\D/g, '').slice(0, 6);
        const target = rooms.get(pin);
        if (!target) return emit(socket, { t: 'error', msg: 'Zápas s tímto PINem neexistuje.' });
        if (socket.data.pin !== pin) leaveRoom();
        room = target;
        const i = slotOf(room, user.id);
        if (i >= 0) {                                    // návrat po výpadku / obnovení stránky
          const s = room.slots[i];
          if (s.sock && s.sock !== socket) {
            emit(s.sock, { t: 'kicked', msg: 'Připojil ses k zápasu z jiného okna.' });
            if (room.hostSock === s.sock) room.hostSock = null;
            detachSocket(s.sock);
          }
          s.sock = socket; s.offAt = 0; s.gone = false;
          attach(socket, room);
          if (room.state === 'playing') {
            if (!room.hostSock) setHost(room, socket, user.id);          // nikdo nepočítá → převezme on
            else { emit(socket, startPayload(room, i, socket)); tellHost(room, { t: 'peer', team: i, on: true }); }
          }
          pickHost(room);
          return sendView(room);
        }
        if (people(room) >= ROOM_PEOPLE) return emit(socket, { t: 'error', msg: `Místnost je plná (nejvýš ${ROOM_PEOPLE} lidí).` });
        attach(socket, room);
        const free = room.state === 'lobby' ? room.slots.findIndex(s => !s) : -1;
        if (free >= 0) { sit(room, free); return sendView(room); }
        const w = room.watch.get(user.id);
        if (w && w.sock && w.sock !== socket) detachSocket(w.sock);
        room.watch.set(user.id, { uid: user.id, nick: user.nick, sock: socket });
        emit(socket, { t: 'note', msg: room.state === 'playing' ? 'Zápas už běží – díváš se jako divák.' : 'Oba týmy jsou obsazené – díváš se jako divák.' });
        pickHost(room);
        sendView(room);
        if (room.state === 'playing' && room.specs) emit(socket, startPayload(room, -1, socket));
        return;
      }
      if (t === 'leave') { leaveRoom(); return emit(socket, { t: 'left_ok' }); }
      if (!room) return;
      const my = slotOf(room, user.id);
      if (t === 'sub' && room.state === 'playing' && my >= 0 && room.slots[my].sock === socket && !isHost(room)) {
        return tellHost(room, { t: 'gsub', team: my, out: clampInt(msg.out, -1, 15), inn: clampInt(msg.inn, -1, 15) });
      }
      if (t === 'log' && isHost(room)) { room.log = cleanLog(msg.log); return; }
      if (t === 'end' && isHost(room) && room.state === 'playing') return finishMatch(room);
      if (room.state !== 'lobby') return;
      if (t === 'side') {                                // hráč/divák si vybere domácí (0) nebo hosty (1), nebo jde mezi diváky (-1)
        const k = clampInt(msg.side, -1, 1);
        if (k >= 0 && room.slots[k]) return;
        if (my >= 0) room.slots[my] = null;
        if (k >= 0) sit(room, k);
        else room.watch.set(user.id, { uid: user.id, nick: user.nick, sock: socket });
        return sendView(room);
      }
      if (room.host !== user.id) return;
      if (t === 'set') { room.set = cleanSet(msg.set, room.set); return sendView(room); }
      if (t === 'start') {
        if (!room.slots.some(online)) return emit(socket, { t: 'error', msg: 'Do týmu musí jít aspoň jeden hráč.' });
        const specs = cleanSpecs(msg.specs);
        if (!specs) return emit(socket, { t: 'error', msg: 'Chybí sestavy týmů.' });
        return startMatch(room, socket, specs);
      }
    });

    socket.on('disconnect', () => {
      const room = roomOf();
      if (!room) return;
      const w = room.watch.get(user.id);
      if (w && w.sock === socket) room.watch.delete(user.id);
      const i = slotOf(room, user.id);
      const s = i >= 0 && room.slots[i];
      if (s && s.sock === socket) {
        s.sock = null; s.offAt = performance.now();
        if (room.state === 'playing') tellHost(room, { t: 'peer', team: i, on: false });
      }
      if (isHost(room)) { room.hostSock = null; migrateHost(room); }
      pickHost(room);
      if (roomEmpty(room)) deleteRoom(room); else sendView(room);
    });
  });

  /* ---------- úklid (1× za s) – žádná simulace, jen čekací lhůty ---------- */
  const timer = setInterval(() => {
    const now = performance.now();
    for (const room of [...rooms.values()]) {
      let changed = false;
      room.slots.forEach((s, i) => { if (s && !s.sock && s.offAt && now - s.offAt > GRACE_MS) { room.slots[i] = null; changed = true; } });
      if (changed) { pickHost(room); if (roomEmpty(room)) { deleteRoom(room); continue; } sendView(room); }
      if (Date.now() - room.created > 8 * 3600_000) { broadcast(room, { t: 'kicked', msg: 'Místnost vypršela.' }); deleteRoom(room); continue; }
      if (room.state === 'playing' && !room.hostSock) {
        migrateHost(room);
        if (!room.hostSock && room.hostLostAt && now - room.hostLostAt > HOSTLESS_MS) { room.v.bad++; finishMatch(room); }
      }
    }
  }, 1000);

  return { nsp, rooms, stats, close: () => clearInterval(timer) };
}
