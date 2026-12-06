import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setInterval, setTimeout } from 'node:timers/promises';
import { test } from 'node:test';
import { io as connect } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';

const origin = 'https://www.honzauci.cz';
const capacity = 32;

test('a full 32-player room shares movement, rejects overflow and supports rejoining', async t => {
  const { http, close } = createMultiplayer({ origins: [origin] });
  const sockets = [];
  http.listen(0, '127.0.0.1');
  t.after(async () => {
    sockets.forEach(socket => socket.disconnect());
    await close();
  });
  await once(http, 'listening');
  const endpoint = `http://127.0.0.1:${http.address().port}`;
  function client({ from = origin, transport = 'websocket' } = {}) {
    const socket = connect(endpoint, {
      transports: [transport], extraHeaders: { Origin: from },
      forceNew: true, reconnection: false, timeout: 5000,
    });
    sockets.push(socket);
    return socket;
  }
  async function connected(options) {
    const socket = client(options);
    await once(socket, 'connect', { signal: AbortSignal.timeout(6000) });
    return socket;
  }
  function entry(socket, data) {
    return socket.timeout(3000).emitWithAck('room:enter', data);
  }
  function nextState(socket, predicate) {
    return new Promise((resolve, reject) => {
      const timer = globalThis.setTimeout(() => {
        socket.off('room:state', listen);
        reject(new Error('Expected room state was not received'));
      }, 5000);
      function listen(state) {
        if (!predicate(state)) return;
        clearTimeout(timer);
        socket.off('room:state', listen);
        resolve(state);
      }
      socket.on('room:state', listen);
    });
  }

  const health = await fetch(endpoint + '/healthz', { headers: { Origin: origin } });
  assert.equal(health.headers.get('access-control-allow-origin'), origin);
  assert.deepEqual(await health.json(), { ok: true, protocol: 1 });
  assert.equal((await fetch(endpoint)).status, 200);
  const rejected = client({ from: 'https://example.org' });
  await once(rejected, 'connect_error', { signal: AbortSignal.timeout(6000) });
  assert.equal(rejected.connected, false);

  const players = await Promise.all(Array.from({ length: capacity }, () => connected()));
  const first = await entry(players[0], { action: 'create' });
  assert.equal(first.ok, true);
  const sessions = [first, ...await Promise.all(players.slice(1).map(socket =>
    entry(socket, { action: 'join', code: first.code })
  ))];
  assert(sessions.every(session => session.ok));
  assert.equal(new Set(sessions.map(session => session.id)).size, capacity);
  const starting = await nextState(players[0], state => state.players.length === capacity);
  assert.equal(new Set(starting.players.map(({ x, y }) => `${x},${y}`)).size, capacity);
  assert(starting.players.every(({ x, y }) => x > 14 && y > 14 && x < first.field.width - 14 && y < first.field.height - 14));
  assert.equal(players[0].io.engine.transport.name, 'websocket');
  const extra = await connected();
  assert.deepEqual(await entry(extra, { action: 'join', code: first.code }), { ok: false, error: 'room_full' });
  assert(starting.players.every(player => !('resumeToken' in player) && !('token' in player)));

  const separate = await connected({ transport: 'polling' });
  const other = await entry(separate, { action: 'create', game: 'lobby' });
  assert.equal(other.ok, true);
  assert.equal(other.field, null);
  const isolated = await nextState(separate, state => state.players.length > 0);
  assert.deepEqual(isolated.players, [{ id: other.id, ready: false }]);
  assert.equal(other.id, first.id); // Public player IDs are scoped to a room.
  const wrongGame = await connected();
  assert.deepEqual(await entry(wrongGame, { action: 'join', code: other.code }), { ok: false, error: 'room_missing' });

  const movement = Promise.all(players.map((socket, index) => {
    const observed = sessions[(index + 1) % sessions.length].id;
    const initialX = starting.players.find(player => player.id === observed).x;
    return nextState(socket, state =>
      state.players.length === capacity && state.players.some(player => player.id === observed && player.x > initialX + 30)
    );
  }));
  const send = async () => {
    for await (const ignored of setInterval(33, null, { signal: AbortSignal.timeout(550) })) {
      players.forEach(socket => socket.volatile.emit('input', 1, 0));
    }
  };
  await Promise.all([movement, send().catch(error => {
    if (error.name !== 'AbortError') throw error;
  })]);
  players[2].emit('player:ready', true);
  await nextState(players[0], state => state.players.some(player => player.id === sessions[2].id && player.ready));

  players[2].disconnect();
  await nextState(players[0], state => state.players.length === capacity - 1);
  const returning = await connected();
  const resumed = await entry(returning, { action: 'resume', code: first.code, resumeToken: sessions[2].resumeToken });
  assert.equal(resumed.id, sessions[2].id);
  await nextState(players[0], state => state.players.length === capacity);
  await setTimeout(400);
  assert.deepEqual(await returning.timeout(3000).emitWithAck('room:leave'), { ok: true });
  await nextState(players[0], state => state.players.length === capacity - 1);
  const replacement = await entry(extra, { action: 'join', code: first.code });
  assert.equal(replacement.ok, true);
  assert.notEqual(replacement.id, sessions[2].id);
  const refilled = await nextState(players[0], state => state.players.length === capacity);
  const initial = starting.players.find(player => player.id === sessions[2].id);
  const returnedSlot = refilled.players.find(player => player.id === replacement.id);
  assert.deepEqual([returnedSlot.x, returnedSlot.y], [initial.x, initial.y]);
});
