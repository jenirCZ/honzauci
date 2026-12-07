// Florbal 3D – online zápas 1 na 1 (jmenný prostor /florbal).
// Rozhraní ostatních her (výchozí jmenný prostor, /bum, /zima) se nemění.
//
// Jediný zdroj živého stavu je tento server: počítá celý zápas (pravidla, fyziku míčku, AI spoluhráčů,
// zákroky, góly a čas) souborem florbal/sim.js – stejným, jaký hraje v prohlížeči proti AI.
// Prohlížeč posílá jen klávesy (Q, mezerník, E, R, U) a směr pohybu, dostává binární snímek stavu 20× za sekundu (~0,6 kB).
// Přihlášení: krátkodobý token podepsaný PHP (HMAC, tajemství BUM_SECRET, druh „ftok“).
// Výsledek: server ho podepíše (druh „fres“), prohlížeč ho předá PHP a to ho uloží na Webzdarma.
import { randomBytes, randomInt } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { verifyPayload, signPayload } from './bum.mjs';
import { createSim, TEAM_DEFS } from './florbal/sim.js';

const TICK_MS = 1000 / 60;        // smyčka 60× za s, uvnitř 2 kroky simulace po 1/120 s
const STEP = 1 / 120;
const SNAP_EVERY = 3;             // snímek 20× za sekundu
const IDLE_SNAP_MS = 1000;        // nezměněný stav (konec zápasu) nejvýš 1× za s
const GRACE_MS = 30_000;          // návrat po výpadku: tým mezitím hraje AI
const MAX_ROOMS = 40;
const ROOM_PEOPLE = 30;           // 2 hráči + diváci
const LENS = new Set([120, 300, 600]);
const KEYS = new Set(['Space', 'KeyQ', 'KeyE', 'KeyR', 'KeyU', 'KeyA', 'KeyS', 'KeyD', 'KeyW', 'KeyC']);
const NT = TEAM_DEFS.length;

const clampInt = (v, lo, hi) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };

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

  /* ---------- zápas ---------- */
  function humans(room) { return room.slots.map((s, i) => s && (s.sock || (room.state === 'playing' && !s.gone)) ? i : -1).filter(i => i >= 0); }
  function syncHumans(room) {
    if (!room.sim) return;
    for (const t of room.sim.teams) {
      const s = room.slots[t.id], h = !!(s && s.sock);
      if (t.human && !h) room.sim.clearInput(t.id);
      if (!t.human && h) { t.human = true; if (!t.ctrl) t.ctrl = t.players.find(p => !p.goalie) || null; continue; }
      t.human = h;
      if (!h) t.ctrl = null;
    }
  }
  function startPayload(room, you) {
    const { sim } = room;
    return { t: 'start', you, set: room.set, specs: sim.teams.map(t => sim.teamSpec(t)), nicks: room.slots.map(s => s ? s.nick : null), log: logOut(room) };
  }
  const logOut = room => room.sim.S.log.map(l => ({ tid: l.team.id, text: l.text }));
  function startMatch(room) {
    const ev = room.ev = [];
    const push = e => { ev.push(e); if (ev.length > 200) ev.splice(0, ev.length - 200); };
    const sound = {};
    for (const k of ['hit', 'cheer', 'board', 'post', 'whistle', 'horn']) sound[k] = a => push(['s', k, a === undefined ? null : Math.round(a * 100) / 100]);
    const sim = room.sim = createSim({
      noReplay: true, sound,
      feed: (text, color, tid) => push(['f', text, color, tid ?? -1]),
      banner: (big, sub, color, tid) => push(['b', big, sub, color, tid ?? -1]),
      bannerHide: () => push(['h']),
      score: () => {},
      net: (s, y, z) => push(['n', s, Math.round(y * 100) / 100, Math.round(z * 100) / 100]),
      crowd: v => push(['c', v]),
      goalFx: team => push(['g', team.id]),
      end: () => { room.endAt = performance.now() + 1200; },
    });
    sim.setupTeams(room.set.home, room.set.away);
    sim.newMatch({ humans: humans(room), len: room.set.len, diff: 0.92, training: null, intro: 4 });
    for (const t of sim.teams) if (t.human && !t.ctrl) t.ctrl = t.players.find(p => p.role === 2) || null;
    room.state = 'playing'; room.started = Date.now(); room.endAt = 0; room.acc = 0; room.n = 0; room.lastSnap = null; room.lastSnapAt = 0;
    room.slots.forEach((s, i) => { if (online(s)) emit(s.sock, startPayload(room, i)); });
    for (const w of room.watch.values()) emit(w.sock, startPayload(room, -1));
    sendView(room);
  }
  function finishMatch(room) {
    const { S, teams } = room.sim;
    sendSnap(room, performance.now(), true);
    const players = room.slots.map((s, i) => s && { team: i, uid: s.uid, nick: s.nick }).filter(Boolean);
    const save = signPayload(secret, 'fres', {
      id: randomBytes(8).toString('hex'), pin: room.pin, home: room.set.home, away: room.set.away, len: room.set.len,
      teams: teams.map(t => t.short), score: S.score.slice(), shots: S.shots.slice(), saves: S.saves.slice(), poss: S.poss.map(Math.round), ot: S.period > 3 ? 1 : 0, players,
      goals: S.log.slice(0, 40).map(l => [l.team.id, String(l.text).slice(0, 80)]),
      duration: Math.round((Date.now() - room.started) / 1000), e: Math.floor(Date.now() / 1000) + 6 * 3600,
    });
    broadcast(room, { t: 'end', score: S.score, shots: S.shots, saves: S.saves, poss: S.poss.map(Math.round), period: S.period, log: logOut(room), save });
    room.state = 'lobby'; room.sim = null; room.endAt = 0;
    room.slots.forEach((s, i) => { if (s && !s.sock) room.slots[i] = null; });
    pickHost(room);
    if (roomEmpty(room)) deleteRoom(room); else sendView(room);
  }
  function sendSnap(room, now, force) {
    const a = room.sim.encodeSnap();
    const ev = room.ev.splice(0);
    const same = room.lastSnap && room.lastSnap.length === a.length && room.lastSnap.every((v, k) => v === a[k]);
    if (!force && !ev.length && same && now - room.lastSnapAt < IDLE_SNAP_MS) return;
    room.lastSnap = a; room.lastSnapAt = now;
    const buf = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    stats.snaps++; stats.bytes += buf.length;
    if (ev.length) broadcast(room, { t: 'ev', ev });
    nsp.to('r' + room.pin).volatile.emit('s', room.n, buf);
  }

  /* ---------- zprávy ---------- */
  nsp.on('connection', socket => {
    const user = socket.data.user;
    let count = 0, win = performance.now();
    const flood = () => {                              // limit zpráv za sekundu (klávesy, pohyb i lobby)
      const now = performance.now();
      if (now - win > 1000) { win = now; count = 0; }
      return ++count > 150;
    };
    socket.emit('m', { t: 'hello', srv: 1 });

    function leaveRoom() {
      const room = rooms.get(socket.data.pin);
      detachSocket(socket);
      if (!room) return;
      const w = room.watch.get(user.id);
      if (w && w.sock === socket) room.watch.delete(user.id);
      const i = slotOf(room, user.id);
      if (i >= 0 && room.slots[i].sock === socket) {
        if (room.state === 'lobby') room.slots[i] = null;
        else { room.slots[i].sock = null; room.slots[i].gone = true; room.slots[i].offAt = 1; syncHumans(room); }   // za tým dohraje AI
      }
      pickHost(room);
      if (roomEmpty(room)) deleteRoom(room); else sendView(room);
    }
    function sit(room, i) {
      room.slots[i] = { uid: user.id, nick: user.nick, sock: socket, offAt: 0, gone: false };
      room.watch.delete(user.id);
      pickHost(room);
    }

    socket.on('k', (code, down) => {                   // klávesa: rychlá cesta, bez objektu
      const room = rooms.get(socket.data.pin);
      if (!room || !room.sim || typeof code !== 'string' || !KEYS.has(code)) return;
      const i = slotOf(room, user.id);
      if (i < 0 || room.slots[i].sock !== socket) return;
      if (flood()) return;
      if (down) room.sim.press(i, code); else room.sim.release(i, code);
    });
    socket.on('v', (x, z, spr, ax, ay) => {            // směr pohybu ve světě (délka 0 nebo 1) + sprint + šipky pro míření
      const room = rooms.get(socket.data.pin);
      if (!room || !room.sim || !Number.isFinite(x) || !Number.isFinite(z)) return;
      const i = slotOf(room, user.id);
      if (i < 0 || room.slots[i].sock !== socket) return;
      if (flood()) return;
      room.sim.setMove(i, Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, z)), !!spr, Math.sign(+ax || 0), Math.sign(+ay || 0));
    });
    socket.on('m', msg => {
      const now = performance.now();
      if (flood() || !msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
      const t = msg.t;
      let room = rooms.get(socket.data.pin);

      if (t === 'create') {
        leaveRoom();
        if (rooms.size >= MAX_ROOMS) return emit(socket, { t: 'error', msg: 'Herní server je teď plný, zkus to za chvíli.' });
        let pin;
        do pin = String(randomInt(1000, 10000)); while (rooms.has(pin));
        room = { pin, host: user.id, slots: [null, null], watch: new Map(), state: 'lobby', set: cleanSet(msg.set), created: Date.now(), sim: null, ev: [] };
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
          if (s.sock && s.sock !== socket) { emit(s.sock, { t: 'kicked', msg: 'Připojil ses k zápasu z jiného okna.' }); detachSocket(s.sock); }
          s.sock = socket; s.offAt = 0; s.gone = false;
          attach(socket, room);
          syncHumans(room);
          if (room.state === 'playing' && room.sim) { emit(socket, startPayload(room, i)); room.lastSnap = null; }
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
        if (room.state === 'playing' && room.sim) { emit(socket, startPayload(room, -1)); room.lastSnap = null; }
        return;
      }
      if (t === 'leave') { leaveRoom(); return emit(socket, { t: 'left_ok' }); }
      if (!room) return;
      const my = slotOf(room, user.id);
      if (t === 'sub' && room.sim && my >= 0 && room.slots[my].sock === socket) {
        const tm = room.sim.teams[my];
        const inn = tm.roster[clampInt(msg.inn, -1, 15)], out = tm.roster[clampInt(msg.out, -1, 15)];
        if (inn && tm.bench.includes(inn)) tm.nextIn = inn;
        room.sim.manualSub(tm, out && tm.players.includes(out) && !out.goalie ? out : undefined);
        return;
      }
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
        return startMatch(room);
      }
    });

    socket.on('disconnect', () => {
      const room = rooms.get(socket.data.pin);
      if (!room) return;
      const w = room.watch.get(user.id);
      if (w && w.sock === socket) room.watch.delete(user.id);
      const i = slotOf(room, user.id);
      const s = i >= 0 && room.slots[i];
      if (s && s.sock === socket) {
        s.sock = null; s.offAt = performance.now();
        if (room.state === 'lobby') room.slots[i] = s;     // v lobby počká GRACE_MS na návrat
        syncHumans(room);
      }
      pickHost(room);
      if (roomEmpty(room)) deleteRoom(room); else sendView(room);
    });
  });

  /* ---------- smyčka ---------- */
  let prev = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    for (const room of [...rooms.values()]) {
      let changed = false;
      room.slots.forEach((s, i) => { if (s && !s.sock && s.offAt && now - s.offAt > GRACE_MS) { room.slots[i] = null; changed = true; } });
      if (changed) { pickHost(room); if (roomEmpty(room)) { deleteRoom(room); continue; } sendView(room); }
      if (Date.now() - room.created > 8 * 3600_000) { broadcast(room, { t: 'kicked', msg: 'Místnost vypršela.' }); deleteRoom(room); continue; }
      if (room.state !== 'playing' || !room.sim) continue;
      room.acc += dt;
      let k = 0;
      while (room.acc >= STEP && k < 12) { room.sim.step(STEP); room.acc -= STEP; k++; }
      if (k >= 12) room.acc = 0;
      room.n++;
      if (room.endAt && now >= room.endAt) { finishMatch(room); continue; }
      if (room.n % SNAP_EVERY === 0) sendSnap(room, now, false);
    }
  }, TICK_MS);

  return { nsp, rooms, stats, close: () => clearInterval(timer) };
}
