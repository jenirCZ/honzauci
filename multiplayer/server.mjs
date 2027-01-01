import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import express from 'express';
import { Server } from 'socket.io';
import { games, roomCapacity } from './games.mjs';
import { attachBum } from './bum.mjs';
import { attachZima } from './zima.mjs';
import { attachFlorbal } from './florbal.mjs';
import { attachSachy } from './sachy.mjs';
import { attachLode } from './lode.mjs';
import { attachFront } from './front.mjs';
import { attachSlova } from './slova.mjs';
import { attachFyziq } from './fyziq.mjs';
import { attachHrad } from './hrad.mjs';
import { attachKabinet } from './kabinet.mjs';
import { attachCekana } from './cekana.mjs';
import { attachFronta44 } from './fronta44.mjs';

const STEP_MS = 1000 / 60;
const SNAPSHOT_STEP = 3;
const IDLE_SNAPSHOT_STEP = 30;
const REJOIN_MS = 30_000;
const HERE = fileURLToPath(new URL('./webzdarma/', import.meta.url));

export function createMultiplayer({ origins = [], local = false, bumSecret = process.env.BUM_SECRET ?? '', fronta44Options } = {}) {
  const app = express();
  const http = createServer(app);
  const allowed = new Set(origins);
  const allowsOrigin = (origin, host) => {
    if (allowed.has(origin)) return true;
    if (!origin || !host) return false;
    return origin === `https://${host}` || (local && origin === `http://${host}`);
  };
  const io = new Server(http, {
    transports: ['websocket', 'polling'],
    maxHttpBufferSize: 4096,
    connectTimeout: 10_000,
  });
  io.engine.use((req, res, next) => {
    const { origin, host } = req.headers;
    // Same-origin polling GET may omit Origin. Origin checks are not authentication.
    const sameOrigin = !origin && req.headers['sec-fetch-site'] === 'same-origin';
    if (!sameOrigin && !allowsOrigin(origin, host)) return next(new Error('Origin denied'));
    if (!req._query.sid && io.engine.clientsCount >= 420) return next(new Error('Server full'));
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.writeHead(204).end();
      return;
    }
    next();
  });
  // Bum Aréna: vlastní jmenný prostor /bum, ostatní hry se nemění
  const bum = attachBum(io, { secret: bumSecret });
  // Zimní výprava: vlastní jmenný prostor /zima (stejné tajemství, jiný druh tokenu)
  const zima = attachZima(io, { secret: bumSecret });
  // Florbal 3D: online zápas 1 na 1, jmenný prostor /florbal (stejné tajemství, druh tokenu „ftok“)
  const florbal = attachFlorbal(io, { secret: bumSecret });
  // Živé šachy: online partie, jmenný prostor /sachy (stejné tajemství, druh tokenu „stok“)
  const sachy = attachSachy(io, { secret: bumSecret });
  // Lodě: online bitvy, jmenný prostor /lode (stejné tajemství, druh tokenu „ltok“)
  const lode = attachLode(io, { secret: bumSecret });
  // Frontline 1944: online střílečka, jmenný prostor /front (stejné tajemství, druh tokenu „frtok“)
  const front = attachFront(io, { secret: bumSecret });
  // Souboj slov: online slovní souboje, jmenný prostor /slova (stejné tajemství, druh tokenu „sltok“)
  const slova = attachSlova(io, { secret: bumSecret });
  // FyziQ Hry: opakovací hry pro třídu, jmenný prostor /fyziq (stejné tajemství, druh tokenu „fqtok“)
  const fyziq = attachFyziq(io, { secret: bumSecret });
  // Hradiště: oznámení pro vesnickou strategii, jmenný prostor /hrad (stejné tajemství, druh tokenu „htok“)
  const hrad = attachHrad(io, { secret: bumSecret });
  // Honzův kabinet: živá hra s třídou, jmenný prostor /kabinet (stejné tajemství, druh tokenu „kbtok“)
  const kabinet = attachKabinet(io, { secret: bumSecret });
  // Čekaná: společné hony pro myslivce, jmenný prostor /cekana (stejné tajemství, druh tokenu „cktok“)
  const cekana = attachCekana(io, { secret: bumSecret });
  // Fronta 44: online bitvy až pro 30 hráčů, jmenný prostor /fronta44 (stejné tajemství, druh tokenu „f44tok“)
  const fronta44 = attachFronta44(io, { secret: bumSecret, options: fronta44Options });
  const rooms = new Map();
  let tick = 0;
  let previous = performance.now();

  app.disable('x-powered-by');
  app.get('/healthz', (req, res) => {
    const { origin, host } = req.headers;
    if (allowsOrigin(origin, host)) res.set('Access-Control-Allow-Origin', origin);
    res.vary('Origin').set('Cache-Control', 'no-store').json({ ok: true, protocol: 1 });
  });
  // Bomber (dříve Bum Aréna): hra sama běží na Webzdarma, tady jen přesměrování na ni
  const BOMBER_URL = 'https://fyzikasliskou.chytrak.cz/HTML-aplikace/Bomber/';
  app.get(['/bomber', '/bomber/', '/Bomber', '/Bomber/', '/bum', '/bum/'], (req, res) => res.redirect(302, BOMBER_URL));
  app.use(express.static(HERE));

  function detach(socket) {
    const { room, player } = socket.data;
    if (!player) return;
    socket.leave(room.code);
    player.socket = null;
    player.dx = 0;
    player.dy = 0;
    player.expires = performance.now() + REJOIN_MS;
    room.dirty = true;
    delete socket.data.room;
    delete socket.data.player;
  }

  io.on('connection', socket => {
    let idleTimer;
    const scheduleIdle = () => {
      idleTimer = setTimeout(() => socket.disconnect(true), 45_000);
    };
    scheduleIdle();
    let nextRoomRequest = 0;
    let inputCount = 0;
    let inputWindow = performance.now();

    socket.on('room:enter', (request, ack) => {
      if (typeof ack !== 'function') return;
      const now = performance.now();
      if (now < nextRoomRequest) return ack({ ok: false, error: 'slow_down' });
      nextRoomRequest = now + 350;
      if (!request || typeof request !== 'object') return ack({ ok: false, error: 'invalid' });
      if (socket.data.player) return ack({ ok: false, error: 'already_joined' });
      const { action, resumeToken, game = 'arena' } = request;
      const rules = games.get(game);
      if (!rules) return ack({ ok: false, error: 'invalid_game' });
      const code = typeof request.code === 'string' ? request.code.trim().toUpperCase() : '';
      let room;
      let player;
      if (action === 'create') {
        if (rooms.size >= 24) return ack({ ok: false, error: 'server_full' });
        let newCode;
        do newCode = randomBytes(4).toString('hex').toUpperCase();
        while (rooms.has(newCode));
        room = { code: newCode, game, rules, players: new Map(), nextPlayerId: 0, dirty: true };
        rooms.set(newCode, room);
      } else if (action === 'join' || action === 'resume') {
        room = /^[A-F0-9]{8}$/.test(code) && rooms.get(code);
        if (!room || room.game !== game) return ack({ ok: false, error: 'room_missing' });
        if (action === 'resume') {
          player = typeof resumeToken === 'string' && [...room.players.values()].find(
            entry => entry.token === resumeToken && !entry.socket && entry.expires > now
          );
          if (!player) return ack({ ok: false, error: 'resume_expired' });
        }
        if (!player && room.players.size >= roomCapacity) {
          return ack({ ok: false, error: 'room_full' });
        }
      } else {
        return ack({ ok: false, error: 'invalid' });
      }

      if (!player) {
        const occupied = new Set([...room.players.values()].map(entry => entry.slot));
        let slot = 0;
        while (occupied.has(slot)) slot++;
        player = {
          id: (room.nextPlayerId++).toString(36),
          token: randomBytes(24).toString('base64url'),
          slot,
          state: room.rules.spawn(slot),
          dx: 0, dy: 0, inputAt: now, ready: false,
        };
        room.players.set(player.id, player);
      }
      clearTimeout(idleTimer);
      player.socket = socket;
      socket.data.room = room;
      socket.data.player = player;
      socket.join(room.code);
      room.dirty = true;
      ack({
        ok: true, game, code: room.code, id: player.id, resumeToken: player.token, field: room.rules.field,
      });
    });

    socket.on('room:leave', ack => {
      const { room, player } = socket.data;
      if (player) {
        detach(socket);
        scheduleIdle();
        room.players.delete(player.id);
        if (!room.players.size) rooms.delete(room.code);
      }
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('input', (dx, dy) => {
      const player = socket.data.player;
      if (!player) return;
      const now = performance.now();
      if (now - inputWindow >= 1000) {
        inputWindow = now;
        inputCount = 0;
      }
      if (++inputCount > 60) return;
      if (![-1, 0, 1].includes(dx) || ![-1, 0, 1].includes(dy)) return;
      const length = Math.hypot(dx, dy) || 1;
      player.dx = dx / length;
      player.dy = dy / length;
      player.inputAt = now;
    });

    socket.on('player:ready', ready => {
      const { room, player } = socket.data;
      const now = performance.now();
      if (!player || typeof ready !== 'boolean' || now - (player.readyAt ?? -Infinity) < 250) return;
      player.readyAt = now;
      player.ready = ready;
      room.dirty = true;
    });

    socket.on('disconnect', () => {
      clearTimeout(idleTimer);
      detach(socket);
    });
  });

  const timer = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(now - previous, STEP_MS * 2) / 1000;
    previous = now;
    tick++;
    const sendFrame = tick % SNAPSHOT_STEP === 0;
    const sendIdleFrame = tick % IDLE_SNAPSHOT_STEP === 0;
    for (const [code, room] of rooms) {
      const players = [];
      for (const [id, player] of room.players) {
        if (!player.socket) {
          if (player.expires <= now) room.players.delete(id);
          continue;
        }
        if (now - player.inputAt > 400) {
          player.dx = 0;
          player.dy = 0;
        }
        const changed = room.rules.step(player.state, player.dx, player.dy, dt);
        room.dirty ||= changed;
        if (sendFrame) players.push({ ...room.rules.snapshot(player.state), id, ready: player.ready });
      }
      if (!room.players.size) {
        rooms.delete(code);
        continue;
      }
      // Full volatile snapshots supersede earlier positions and repair lost updates.
      if (players.length && (room.dirty || sendIdleFrame)) {
        io.to(code).volatile.emit('room:state', { tick, players });
        room.dirty = false;
      }
    }
  }, STEP_MS);

  http.on('close', () => { clearInterval(timer); bum.close(); zima.close(); florbal.close(); sachy.close(); lode.close(); front.close(); slova.close(); fyziq.close(); hrad.close(); kabinet.close(); cekana.close(); fronta44.close(); });
  return { http, io, bum, zima, florbal, sachy, lode, front, slova, fyziq, hrad, kabinet, cekana, fronta44, close: () => io.close() };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const origins = (process.env.ALLOWED_ORIGINS ?? 'https://honzauci.cz,https://www.honzauci.cz')
    .split(',').map(origin => origin.trim()).filter(Boolean);
  if (process.env.RENDER_EXTERNAL_URL) origins.push(new URL(process.env.RENDER_EXTERNAL_URL).origin);
  const { http, close } = createMultiplayer({ origins, local: process.env.NODE_ENV !== 'production' });
  const port = Number(process.env.PORT ?? 10000);
  http.listen(port, '0.0.0.0', () => console.log(`Multiplayer listening on port ${port}`));
  process.once('SIGTERM', () => close());
  process.once('SIGINT', () => close());
}
