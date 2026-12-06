// Bum Aréna – herní režim pro Socket.IO (jmenný prostor /bum).
// Rozhraní ostatních her (výchozí jmenný prostor, události room:*) se nemění.
//
// Zdroj živého stavu je jen tento server: počítá hru (pravidla z bum/game.js – stejný soubor jako v prohlížeči),
// boty, kolize, výbuchy, vyřazení a body. Prohlížeč posílá jen vstup (směr, počítadlo bomb, vlastní polohu
// pro okamžitou odezvu) – poloha se tady kontroluje (rychlost, zdi, bomby) a při nesouladu se vrací oprava.
// Přihlášení: krátkodobý token podepsaný PHP (HMAC, společné tajemství BUM_SECRET).
// Výsledek zápasu: server ho podepíše, prohlížeč ho předá PHP API a to ho uloží (stejně jako dosud).
import { createHmac, timingSafeEqual, randomBytes, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';

const STEP_MS = 25;            // simulace 40× za sekundu
const SNAP_EVERY = 2;          // snímek stavu 20× za sekundu
const IDLE_SNAP_MS = 1000;     // nezměněný stav nejvýš 1× za sekundu
const GRID_EVERY = 40;         // celá mřížka jen při změně, pro jistotu každé 2 s
const GRACE_MS = 12_000;       // čas na návrat po výpadku sítě
const NEXT_ROUND_MS = 5500;
const MAX_ROOMS = 40;
const ROOM_PEOPLE = 30;        // 4 hráči + diváci
const DIFF_FACTOR = [0.3, 0.6, 1.0];
const PLACE_PTS = [10, 6, 3, 1];
const SKIN_COUNT = 8;
const DIRS = new Set(['up', 'down', 'left', 'right']);

const GAME = new vm.Script(readFileSync(new URL('./bum/game.js', import.meta.url), 'utf8'), { filename: 'bum/game.js' });
/** každá místnost má vlastní instanci pravidel (velikost mapy je v game.js globální) */
function loadGame() {
  const ctx = vm.createContext({ module: { exports: {} }, console });
  GAME.runInContext(ctx);
  return ctx.module.exports;
}

const clampInt = (v, lo, hi) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
const sign = (secret, kind, data) => createHmac('sha256', secret).update(`${kind}.${data}`).digest('base64url');
export function signPayload(secret, kind, obj) {
  const d = Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${d}.${sign(secret, kind, d)}`;
}
export function verifyPayload(secret, kind, tok) {
  if (!secret || typeof tok !== 'string' || tok.length > 4000) return null;
  const [d, s] = tok.split('.');
  if (!d || !s) return null;
  const want = Buffer.from(sign(secret, kind, d)), got = Buffer.from(s);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const o = JSON.parse(Buffer.from(d, 'base64url').toString('utf8'));
    return o && typeof o === 'object' && Number(o.e) * 1000 > Date.now() ? o : null;
  } catch { return null; }
}

export function attachBum(io, { secret = '' } = {}) {
  const nsp = io.of('/bum');
  const rooms = new Map();
  const stats = { out: 0, snaps: 0 };

  nsp.use((socket, next) => {
    if (!secret) return next(new Error('mp_off'));
    const t = verifyPayload(secret, 'tok', socket.handshake.auth && socket.handshake.auth.token);
    if (!t || typeof t.u !== 'string' || !t.u) return next(new Error('auth'));
    const nick = String(t.n || '').slice(0, 16).trim();
    socket.data.user = { id: t.u.slice(0, 40), nick: nick || 'Hráč', skin: clampInt(t.s, 0, SKIN_COUNT - 1), guest: !!t.g };
    next();
  });

  /* ---------- pomocné ---------- */
  const online = s => !!(s && s.kind === 'human' && s.sock && !s.gone);
  const alive = s => !!(s && s.kind === 'human' && !s.gone);           // připojený, nebo ještě v době na návrat
  const slotOf = (room, uid) => room.slots.findIndex(s => s && s.kind === 'human' && s.uid === uid);
  const emit = (sock, msg) => { if (sock) sock.emit('m', msg); };
  const broadcast = (room, msg) => nsp.to('r' + room.pin).emit('m', msg);
  const people = room => room.slots.filter(alive).length + room.watch.size;
  function view(room) {
    return {
      t: 'lobby', pin: room.pin, host: room.host, state: room.state, settings: room.settings, srv: 1,
      slots: room.slots.map(s => !s ? null : s.kind === 'bot' ? { kind: 'bot', nick: s.nick, skin: s.skin }
        : { kind: 'human', nick: s.nick, skin: s.skin, uid: s.uid, on: online(s) }),
      watch: [...room.watch.values()].slice(0, ROOM_PEOPLE).map(w => ({ uid: w.uid, nick: w.nick })),
    };
  }
  const sendView = room => broadcast(room, view(room));
  function startPayload(room, you) {
    return {
      t: 'start', srv: 1, settings: room.settings, you, hostSlot: -2,
      players: room.slots.map((s, i) => s && { slot: i, ctrl: s.kind === 'bot' ? 'bot' : 'human', nick: s.nick, skin: s.skin, off: s.kind === 'human' && !online(s) }).filter(Boolean),
    };
  }
  function freeSkin(room, idx) {
    const used = new Set(room.slots.map((s, k) => s && k !== idx ? s.skin : -1));
    for (let k = 0; k < SKIN_COUNT; k++) if (!used.has(k)) return k;
    return 0;
  }
  /** v jedné hře nesmí být dvě stejné barvy: boti uhnou, jiný člověk ne */
  function claimSkin(room, idx, want) {
    const taken = room.slots.some((s, k) => s && k !== idx && s.kind === 'human' && s.skin === want);
    room.slots[idx].skin = taken ? freeSkin(room, idx) : want;
    room.slots.forEach((s, k) => { if (s && k !== idx && s.kind === 'bot' && s.skin === room.slots[idx].skin) s.skin = freeSkin(room, k); });
    return !taken;
  }
  function dedupeSkins(room) {
    const seen = new Set();
    room.slots.forEach((s, k) => { if (!s) return; if (seen.has(s.skin)) s.skin = freeSkin(room, k); seen.add(s.skin); });
  }
  function pickHost(room) {
    if (room.host && room.slots.some(s => alive(s) && s.uid === room.host)) return;
    const h = room.slots.find(online) || room.slots.find(alive);
    room.host = h ? h.uid : null;
  }
  function cleanSettings(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    try { return JSON.stringify(v).length < 3000 ? JSON.parse(JSON.stringify(v)) : {}; } catch { return {}; }
  }
  function attach(socket, room) {
    socket.data.pin = room.pin;
    socket.join('r' + room.pin);
  }
  function detachSocket(socket) {
    if (socket.data.pin) socket.leave('r' + socket.data.pin);
    socket.data.pin = null;
  }
  function deleteRoom(room) {
    rooms.delete(room.pin);
    nsp.in('r' + room.pin).socketsLeave('r' + room.pin);
  }
  const roomEmpty = room => !room.slots.some(alive) && !room.watch.size;

  /** hráč za hru už nehraje: v lobby uvolní místo, ve hře za něj dohraje bot */
  function dropPlayer(room, i) {
    const s = room.slots[i];
    if (!s) return;
    if (room.state === 'lobby') room.slots[i] = null;
    else {
      s.gone = true;
      s.sock = null;
      if (room.G) for (const p of room.G.pl) if (p.slot === i) { p.ctrl = 'bot'; p.netPos = false; }
      if (room.M) for (const p of room.M.players) if (p.slot === i) p.ctrl = 'bot';
    }
    pickHost(room);
  }
  function leaveRoom(socket) {
    const room = rooms.get(socket.data.pin);
    detachSocket(socket);
    if (!room) return;
    const uid = socket.data.user.id;
    const w = room.watch.get(uid);
    if (w && w.sock === socket) room.watch.delete(uid);
    const i = slotOf(room, uid);
    if (i >= 0 && room.slots[i].sock === socket) dropPlayer(room, i);
    if (roomEmpty(room)) deleteRoom(room); else sendView(room);
  }

  /* ---------- zápas ---------- */
  function startMatch(room) {
    room.BG ||= loadGame();
    const BG = room.BG;
    dedupeSkins(room);
    room.settings = BG.sanitize(room.settings);
    room.M = BG.createMatch(room.settings, room.slots.map((s, i) => s && {
      slot: i, ctrl: s.kind === 'bot' || !online(s) ? 'bot' : 'human', nick: s.nick, skin: s.skin, userId: s.uid || null,
    }).filter(Boolean));
    room.state = 'playing';
    room.started = Date.now();
    room.lastB = [];
    room.slots.forEach((s, i) => { if (online(s)) emit(s.sock, startPayload(room, i)); });
    for (const w of room.watch.values()) emit(w.sock, startPayload(room, -1));
    sendView(room);
    beginRound(room);
  }
  function beginRound(room) {
    const G = room.BG.newRound(room.M);
    for (const p of G.pl) if (p.ctrl === 'human') { p.netPos = true; p._at = performance.now(); }
    room.G = G;
    room.ev = [];
    room.wait = 0;
    room.lastG = '';
    room.lastJ = '';
    room.snapN = 0;
    room.forceG = true;
  }
  function sendSnap(room, now, force) {
    const s = room.BG.snapshot(room.G);
    const ev = room.ev.splice(0);
    if (s.g === room.lastG && !room.forceG && room.snapN % GRID_EVERY) delete s.g;
    else { room.lastG = s.g; room.forceG = false; }
    room.snapN++;
    const j = JSON.stringify([s.p, s.b, s.f, s.u, s.i, s.sd, s.g ? 1 : 0]);
    if (!force && !ev.length && j === room.lastJ && now - room.lastSnapAt < IDLE_SNAP_MS) return;
    room.lastJ = j;
    room.lastSnapAt = now;
    stats.snaps++;
    broadcast(room, { t: 'snap', s, ev });
  }
  function roundOver(room, now) {
    const info = room.BG.finishRound(room.M, room.G);
    sendSnap(room, now, true);
    broadcast(room, { t: 'round', info });
    if (info.champ) finishMatch(room);
    else room.wait = now + NEXT_ROUND_MS;
  }
  function finishMatch(room) {
    const { M, BG } = room;
    const raw = BG.matchResults(M, 1);
    const players = raw.map(r => {
      const s = room.slots[r.slot];
      const bot = !s || s.kind === 'bot';
      return { slot: r.slot, uid: bot ? null : s.uid, nick: r.nick, skin: r.skin, bot, guest: !bot && !!s.guest,
        rounds: r.rounds, kills: r.kills, deaths: r.deaths, suicides: r.suicides };
    });
    const humans = players.filter(p => !p.bot).length;
    const factor = humans >= 2 ? 1 : DIFF_FACTOR[clampInt(room.settings.diff ?? 1, 0, 2)];
    // body stejně jako PHP (record_match) – PHP je při uložení spočítá znovu a ty se pak zobrazí
    const sorted = [...players].sort((a, b) => b.rounds - a.rounds || b.kills - a.kills || a.deaths - b.deaths);
    const results = sorted.map((p, i, l) => {
      const place = i && l[i - 1].rounds === p.rounds && l[i - 1].kills === p.kills ? l[i - 1].place : i + 1;
      p.place = place;
      const points = p.bot || p.guest ? 0 : Math.round((PLACE_PTS[place - 1] || 0) * factor + p.kills * 2 * factor);
      return { slot: p.slot, nick: p.nick, skin: p.skin, bot: p.bot, guest: p.guest, place, rounds: p.rounds, kills: p.kills, deaths: p.deaths, points };
    });
    const save = signPayload(secret, 'res', {
      id: randomBytes(8).toString('hex'), pin: room.pin, factor,
      players: players.map(({ place, ...p }) => p),
      maps: M.maps.slice(0, 20).map(m => String(m).slice(0, 30)), rounds: M.round,
      duration: Math.round((Date.now() - room.started) / 1000), e: Math.floor(Date.now() / 1000) + 6 * 3600,
    });
    broadcast(room, { t: 'end', results, save });
    room.state = 'lobby';
    room.G = null;
    room.M = null;
    room.wait = 0;
    room.slots.forEach((s, i) => { if (s && s.kind === 'human' && (s.gone || !s.sock)) room.slots[i] = null; });
    pickHost(room);
    if (roomEmpty(room)) deleteRoom(room); else sendView(room);
  }

  /* ---------- vstup hráče: poloha se kontroluje ---------- */
  function cellFree(room, p, c, r, from) {
    const { BG, G } = room;
    if (c < 1 || r < 1 || c >= BG.W - 1 || r >= BG.H - 1) return false;
    if (G.grid[r * BG.W + c] !== BG.EMPTY) return false;
    if (from && from[0] === c && from[1] === r) return true;
    const b = G.bombs.find(q => q.c === c && q.r === r);
    return !b || b.pass.has(p.slot);
  }
  function pathFree(room, p, x0, y0, x1, y1) {
    const from = [Math.floor(x0), Math.floor(y0)];
    const seg = (ax, ay, bx, by) => {
      const n = Math.ceil((Math.abs(bx - ax) + Math.abs(by - ay)) / 0.2) || 1;
      for (let k = 1; k <= n; k++) {
        const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n;
        if (!cellFree(room, p, Math.floor(x), Math.floor(y), from)) return false;
      }
      return true;
    };
    return (seg(x0, y0, x1, y0) && seg(x1, y0, x1, y1)) || (seg(x0, y0, x0, y1) && seg(x0, y1, x1, y1));
  }
  function onInput(socket, room, i, msg, now) {
    const G = room.G;
    const p = G && G.pl.find(q => q.slot === i);
    if (!p || p.ctrl !== 'human') return;
    p.input.dir = DIRS.has(msg.d) ? msg.d : null;
    const b = clampInt(msg.b, 0, 1e9);
    if (room.lastB[i] === undefined) room.lastB[i] = b;
    else if (b > room.lastB[i]) { room.lastB[i] = b; if (p.alive) p.input.bomb = true; }
    if (typeof msg.x !== 'number' || typeof msg.y !== 'number' || !p.alive) return;
    const dt = Math.min(0.6, Math.max(0, (now - (p._at || now)) / 1000));
    const speed = p.speed * (p.curse && p.curse.id === 'slow' ? 0.5 : 1);
    const dist = Math.abs(msg.x - p.x) + Math.abs(msg.y - p.y);
    const ok = Number.isFinite(msg.x) && Number.isFinite(msg.y) && G.intro <= 0
      && dist <= speed * dt * 1.35 + 0.3 && pathFree(room, p, p.x, p.y, msg.x, msg.y);
    if (ok) { p.x = msg.x; p.y = msg.y; p._at = now; return; }
    if (dist < 0.02) { p._at = now; return; }
    if (now - (p._fix || 0) > 250) { p._fix = now; p._at = now; emit(socket, { t: 'fix', rd: G.round, x: +p.x.toFixed(3), y: +p.y.toFixed(3) }); }
  }

  /* ---------- zprávy ---------- */
  nsp.on('connection', socket => {
    const user = socket.data.user;
    let count = 0, win = performance.now();
    socket.emit('m', { t: 'hello', srv: 1 });

    socket.on('m', msg => {
      const now = performance.now();
      if (now - win > 1000) { win = now; count = 0; }
      if (++count > 90 || !msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
      const t = msg.t;
      let room = rooms.get(socket.data.pin);

      if (t === 'create') {
        leaveRoom(socket);
        if (rooms.size >= MAX_ROOMS) return emit(socket, { t: 'error', msg: 'Herní server je teď plný, zkus to za chvíli.' });
        let pin;
        do pin = String(randomInt(1000, 10000)); while (rooms.has(pin));
        room = { pin, host: user.id, slots: [null, null, null, null], watch: new Map(), state: 'lobby', settings: cleanSettings(msg.settings),
          created: Date.now(), started: 0, BG: null, M: null, G: null, ev: [], wait: 0, lastB: [] };
        room.slots[0] = { kind: 'human', uid: user.id, nick: user.nick, skin: user.skin, guest: user.guest, sock: socket, offAt: 0, gone: false };
        rooms.set(pin, room);
        attach(socket, room);
        return sendView(room);
      }
      if (t === 'join') {
        const pin = String(msg.pin ?? '').replace(/\D/g, '').slice(0, 6);
        const target = rooms.get(pin);
        if (!target) return emit(socket, { t: 'error', msg: 'Hra s tímto PINem neexistuje.' });
        if (socket.data.pin !== pin) leaveRoom(socket);
        room = target;
        const i = slotOf(room, user.id);
        if (i >= 0) {                                      // návrat (výpadek sítě, obnovení stránky, jiné okno)
          const s = room.slots[i];
          if (s.sock && s.sock !== socket) { emit(s.sock, { t: 'kicked', msg: 'Připojil ses ke hře z jiného okna.' }); detachSocket(s.sock); }
          s.sock = socket; s.offAt = 0;
          if (s.gone) {                                    // mezitím za něj hrál bot – vrací se mu ovládání
            s.gone = false;
            if (room.G) for (const p of room.G.pl) if (p.slot === i) { p.ctrl = 'human'; p.netPos = true; p._at = now; p.input.dir = null; }
            if (room.M) for (const p of room.M.players) if (p.slot === i) p.ctrl = 'human';
          }
          attach(socket, room);
          if (room.state === 'playing' && room.G) {
            emit(socket, startPayload(room, i));
            room.forceG = true;
          }
          return sendView(room);
        }
        const w = room.watch.get(user.id);
        if (w) {
          if (w.sock && w.sock !== socket) { emit(w.sock, { t: 'kicked', msg: 'Připojil ses ke hře z jiného okna.' }); detachSocket(w.sock); }
          w.sock = socket;
          attach(socket, room);
          if (room.state === 'playing') { emit(socket, startPayload(room, -1)); room.forceG = true; }
          return sendView(room);
        }
        if (people(room) >= ROOM_PEOPLE) return emit(socket, { t: 'error', msg: `Místnost je plná (nejvýš ${ROOM_PEOPLE} lidí).` });
        const free = room.state === 'lobby' ? room.slots.findIndex(s => !s) : -1;
        attach(socket, room);
        if (free >= 0) {
          room.slots[free] = { kind: 'human', uid: user.id, nick: user.nick, skin: user.skin, guest: user.guest, sock: socket, offAt: 0, gone: false };
          if (!claimSkin(room, free, user.skin)) emit(socket, { t: 'note', msg: 'Tvého panáčka už ve hře někdo má, dostal jsi jiného. Volného si můžeš vybrat v lobby.' });
          pickHost(room);
          return sendView(room);
        }
        room.watch.set(user.id, { uid: user.id, nick: user.nick, sock: socket });
        emit(socket, { t: 'note', msg: room.state === 'playing' ? 'Hra už běží – díváš se jako divák. Po zápase se můžeš přidat.' : 'Hra je plná (4 hráči) – díváš se jako divák.' });
        sendView(room);
        if (room.state === 'playing' && room.G) { emit(socket, startPayload(room, -1)); room.forceG = true; }
        return;
      }
      if (t === 'leave') { leaveRoom(socket); return emit(socket, { t: 'left_ok' }); }
      if (!room) return;
      const my = slotOf(room, user.id);
      const isHost = room.host === user.id;
      if (t === 'in') {
        if (room.state === 'playing' && my >= 0 && room.slots[my].sock === socket) onInput(socket, room, my, msg, now);
        return;
      }
      if (room.state !== 'lobby') return;
      if (t === 'sit' && my < 0 && room.watch.has(user.id)) {
        const free = room.slots.findIndex(s => !s);
        if (free < 0) return emit(socket, { t: 'note', msg: 'Všechna 4 místa jsou obsazená.' });
        room.watch.delete(user.id);
        room.slots[free] = { kind: 'human', uid: user.id, nick: user.nick, skin: user.skin, guest: user.guest, sock: socket, offAt: 0, gone: false };
        claimSkin(room, free, user.skin);
        pickHost(room);
        return sendView(room);
      }
      if (t === 'skin' && my >= 0) {
        if (!claimSkin(room, my, clampInt(msg.skin, 0, SKIN_COUNT - 1))) emit(socket, { t: 'note', msg: 'Tohoto panáčka už má jiný hráč. Vyber si jiného.' });
        return sendView(room);
      }
      if (!isHost) return;
      if (t === 'settings') { room.settings = cleanSettings(msg.settings); return sendView(room); }
      if (t === 'addbot') {
        const free = room.slots.findIndex(s => !s);
        if (free < 0) return;
        const used = new Set(room.slots.filter(Boolean).map(s => s.skin));
        let sk = [...Array(SKIN_COUNT).keys()].filter(k => !used.has(k));
        if (!sk.length) sk = [...Array(SKIN_COUNT).keys()];
        room.slots[free] = { kind: 'bot', nick: ['Bot Alfa', 'Bot Beta', 'Bot Gama', 'Bot Delta'][free], skin: sk[randomInt(sk.length)] };
        return sendView(room);
      }
      if (t === 'kick') {
        const k = clampInt(msg.slot, 0, 3), s = room.slots[k];
        if (!s || k === my) return;
        room.slots[k] = null;
        if (s.kind === 'human' && s.sock) { emit(s.sock, { t: 'kicked', msg: 'Zakladatel tě vyřadil ze hry.' }); detachSocket(s.sock); }
        return sendView(room);
      }
      if (t === 'start') {
        if (room.slots.filter(Boolean).length < 2) return emit(socket, { t: 'error', msg: 'Ke hře jsou potřeba aspoň 2 hráči (přidej bota).' });
        return startMatch(room);
      }
    });

    socket.on('disconnect', () => {
      const room = rooms.get(socket.data.pin);
      if (!room) return;
      const w = room.watch.get(user.id);
      if (w && w.sock === socket) { room.watch.delete(user.id); if (roomEmpty(room)) deleteRoom(room); else sendView(room); return; }
      const i = slotOf(room, user.id);
      const s = i >= 0 && room.slots[i];
      if (!s || s.sock !== socket) return;
      s.sock = null;
      s.offAt = performance.now();
      if (room.G) { const p = room.G.pl.find(q => q.slot === i); if (p) p.input.dir = null; }
      sendView(room);
    });
  });

  /* ---------- smyčka ---------- */
  let n = 0, prev = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    n++;
    for (const room of [...rooms.values()]) {
      // výpadek delší než doba na návrat: v lobby uvolní místo, ve hře převezme bot
      let changed = false;
      room.slots.forEach((s, i) => {
        if (s && s.kind === 'human' && !s.sock && !s.gone && s.offAt && now - s.offAt > GRACE_MS) { dropPlayer(room, i); changed = true; }
      });
      if (changed) { if (roomEmpty(room)) { deleteRoom(room); continue; } sendView(room); }
      if (Date.now() - room.created > 8 * 3600_000) { broadcast(room, { t: 'kicked', msg: 'Místnost vypršela.' }); deleteRoom(room); continue; }
      if (room.state !== 'playing' || !room.G) continue;
      if (room.wait) { if (now >= room.wait) beginRound(room); continue; }
      room.BG.step(room.G, dt);
      if (room.G.events.length) { room.ev.push(...room.G.events.splice(0)); if (room.ev.length > 300) room.ev.splice(0, room.ev.length - 300); }
      if (room.G.over) roundOver(room, now);
      else if (n % SNAP_EVERY === 0) sendSnap(room, now, false);
    }
  }, STEP_MS);

  return { nsp, rooms, stats, close: () => clearInterval(timer) };
}
