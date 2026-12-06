import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import express from 'express';
import { Server } from 'socket.io';

const FIELD = { width: 720, height: 420 };
const STEP_MS = 1000 / 30;
const SPEED = 160;
const ROOM_CAPACITY = 16;
const REJOIN_MS = 30_000;
const HERE = fileURLToPath(new URL('./webzdarma/', import.meta.url));

export function createMultiplayer({ origins = [], local = false } = {}) {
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
  const rooms = new Map();
  let tick = 0;
  let previous = performance.now();

  app.disable('x-powered-by');
  app.get('/healthz', (req, res) => {
    const { origin, host } = req.headers;
    if (allowsOrigin(origin, host)) res.set('Access-Control-Allow-Origin', origin);
    res.vary('Origin').set('Cache-Control', 'no-store').json({ ok: true, protocol: 1 });
  });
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
      const { action, resumeToken } = request;
      const code = typeof request.code === 'string' ? request.code.trim().toUpperCase() : '';
      let room;
      let player;
      if (action === 'create') {
        if (rooms.size >= 24) return ack({ ok: false, error: 'server_full' });
        let newCode;
        do newCode = randomBytes(4).toString('hex').toUpperCase();
        while (rooms.has(newCode));
        room = { code: newCode, players: new Map(), dirty: true };
        rooms.set(newCode, room);
      } else if (action === 'join' || action === 'resume') {
        room = /^[A-F0-9]{8}$/.test(code) && rooms.get(code);
        if (!room) return ack({ ok: false, error: 'room_missing' });
        if (action === 'resume') {
          player = typeof resumeToken === 'string' && [...room.players.values()].find(
            entry => entry.token === resumeToken && !entry.socket && entry.expires > now
          );
          if (!player) return ack({ ok: false, error: 'resume_expired' });
        }
        if (!player && room.players.size >= ROOM_CAPACITY) {
          return ack({ ok: false, error: 'room_full' });
        }
      } else {
        return ack({ ok: false, error: 'invalid' });
      }

      if (!player) {
        const slot = room.players.size;
        player = {
          id: randomUUID(), token: randomBytes(24).toString('base64url'),
          x: 80 + (slot % 4) * 170, y: 65 + Math.floor(slot / 4) * 95,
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
      ack({ ok: true, code: room.code, id: player.id, resumeToken: player.token, field: FIELD });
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

  const clamp = (value, max) => Math.min(max - 14, Math.max(14, value));
  const timer = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(now - previous, STEP_MS * 2) / 1000;
    previous = now;
    tick++;
    for (const [code, room] of rooms) {
      const players = [];
      let moving = false;
      for (const [id, player] of room.players) {
        if (!player.socket) {
          if (player.expires <= now) room.players.delete(id);
          continue;
        }
        if (now - player.inputAt > 400) {
          player.dx = 0;
          player.dy = 0;
        }
        const { x, y } = player;
        player.x = clamp(x + player.dx * SPEED * dt, FIELD.width);
        player.y = clamp(y + player.dy * SPEED * dt, FIELD.height);
        moving ||= player.x !== x || player.y !== y;
        players.push({ id, x: Math.round(player.x), y: Math.round(player.y), ready: player.ready });
      }
      if (!room.players.size) {
        rooms.delete(code);
        continue;
      }
      // Full volatile snapshots supersede earlier positions and repair lost updates.
      if (players.length && (moving || room.dirty || tick % 6 === 0)) {
        io.to(code).volatile.emit('room:state', { tick, players });
        room.dirty = false;
      }
    }
  }, STEP_MS);

  http.on('close', () => clearInterval(timer));
  return { http, io, close: () => io.close() };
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
