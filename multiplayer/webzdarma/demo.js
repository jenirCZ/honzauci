import { SERVER_URL } from './config.js';
import { connectMultiplayer } from './client.js';

const status = document.querySelector('#status');
const code = document.querySelector('#code');
const create = document.querySelector('#create');
const join = document.querySelector('#join');
const leave = document.querySelector('#leave');
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const keys = new Set();
const movement = { w: 'ArrowUp', a: 'ArrowLeft', s: 'ArrowDown', d: 'ArrowRight' };
const errors = {
  room_missing: 'Místnost už není dostupná. Vytvoř novou nebo zkontroluj kód.',
  room_full: 'Místnost je plná.',
  server_full: 'Server právě dosáhl limitu místností.',
  resume_expired: 'Čas na návrat vypršel. Připoj se znovu pomocí kódu.',
};
const frames = [];
let socket;
let connecting;
let session;
let waiting = false;
let count = 0;

function controls() {
  create.disabled = join.disabled = waiting || Boolean(session);
  leave.disabled = waiting || !session;
}

function requestEntry(action) {
  const payload = action === 'resume'
    ? { action, code: session.code, resumeToken: session.resumeToken }
    : { action, code: code.value };
  return socket.timeout(5000).emitWithAck('room:enter', payload);
}

function showRoom() {
  status.textContent = `Kód místnosti ${session.code} · Hráči ${count} · ${socket.io.engine.transport.name}`;
}

async function ensureSocket() {
  if (!socket) {
    connecting ??= connectMultiplayer(SERVER_URL);
    try {
      socket = await connecting;
    } finally {
      connecting = null;
    }
    socket.on('room:state', data => {
      if (!session) return;
      const at = performance.now();
      if (data.tick <= (frames.at(-1)?.tick ?? -1)) return;
      frames.push({ at, tick: data.tick, players: new Map(data.players.map(player => [player.id, player])) });
      if (frames.length > 12) frames.shift();
      if (count !== data.players.length) {
        count = data.players.length;
        showRoom();
      }
    });
    socket.on('disconnect', () => {
      keys.clear();
      frames.length = 0;
      if (session) status.textContent = 'Spojení přerušeno. Zkouším obnovit místnost…';
    });
    socket.on('connect', async () => {
      if (!session) return;
      try {
        const resumed = await requestEntry('resume');
        if (!resumed.ok) throw new Error(errors[resumed.error] || 'Obnovení místnosti se nezdařilo.');
        session = resumed;
        showRoom();
      } catch (error) {
        socket.disconnect();
        session = null;
        controls();
        status.textContent = error.message;
      }
    });
    socket.io.on('reconnect_failed', () => {
      session = null;
      controls();
      status.textContent = 'Nepodařilo se obnovit spojení. Zkus se připojit znovu.';
    });
  }
  if (!socket.connected) {
    await new Promise((resolve, reject) => {
      const cleanup = () => {
        socket.off('connect', connected);
        socket.off('connect_error', failed);
      };
      const connected = () => { cleanup(); resolve(); };
      const failed = () => {
        cleanup();
        socket.disconnect();
        reject(new Error('Spojení se serverem se nezdařilo.'));
      };
      socket.once('connect', connected);
      socket.once('connect_error', failed);
      socket.connect();
    });
  }
}

async function enter(action) {
  if (waiting || session) return;
  if (action === 'join' && !/^[A-Fa-f0-9]{8}$/.test(code.value.trim())) {
    status.textContent = 'Zadej osm znaků z kódu místnosti.';
    return;
  }
  waiting = true;
  controls();
  status.textContent = 'Připojuji se. Po nečinnosti může start trvat asi minutu…';
  try {
    await ensureSocket();
    const result = await requestEntry(action);
    if (!result.ok) throw new Error(errors[result.error] || 'Vstup se nezdařil. Zkus to znovu.');
    session = result;
    code.value = session.code;
    count = 1;
    showRoom();
  } catch (error) {
    socket?.disconnect();
    status.textContent = error.message;
  } finally {
    waiting = false;
    controls();
  }
}

create.addEventListener('click', () => enter('create'));
document.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  enter('join');
});
leave.addEventListener('click', async () => {
  waiting = true;
  controls();
  session = null;
  keys.clear();
  frames.length = 0;
  try {
    if (socket.connected) await socket.timeout(1000).emitWithAck('room:leave');
  } catch {
    // Disconnect still releases the player after the grace period.
  } finally {
    socket.disconnect();
    waiting = false;
    controls();
    status.textContent = 'Odešel jsi z místnosti.';
  }
});

for (const type of ['keydown', 'keyup']) {
  window.addEventListener(type, event => {
    if (!session || event.target instanceof HTMLInputElement) return;
    const key = movement[event.key.toLowerCase()] ?? event.key;
    if (!key.startsWith('Arrow')) return;
    event.preventDefault();
    if (type === 'keydown') keys.add(key);
    else keys.delete(key);
  });
}
window.addEventListener('blur', () => keys.clear());
for (const button of document.querySelectorAll('[data-key]')) {
  button.addEventListener('pointerdown', event => {
    button.setPointerCapture(event.pointerId);
    keys.add(button.dataset.key);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, () => keys.delete(button.dataset.key));
  }
}
setInterval(() => {
  if (!session || !socket.connected) return;
  const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
  const dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
  socket.volatile.emit('input', dx, dy);
}, 1000 / 30);

function draw(now) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#273c58';
  for (let x = 0; x < canvas.width; x += 30) ctx.strokeRect(x, 0, 30, canvas.height);
  for (let y = 0; y < canvas.height; y += 30) ctx.strokeRect(0, y, canvas.width, 30);
  const target = now - 85;
  while (frames.length > 2 && frames[1].at <= target) frames.shift();
  if (frames.length) {
    const [before] = frames;
    const latest = frames[1] ?? before;
    const ratio = before === latest ? 1 : Math.max(0, Math.min(1, (target - before.at) / (latest.at - before.at)));
    for (const player of latest.players.values()) {
      const old = before.players.get(player.id) ?? player;
      const x = old.x + (player.x - old.x) * ratio;
      const y = old.y + (player.y - old.y) * ratio;
      ctx.fillStyle = player.id === session?.id ? '#9af4c0' : '#8bbbff';
      ctx.beginPath();
      ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
