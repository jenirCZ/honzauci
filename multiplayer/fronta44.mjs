// Fronta 44 – online bitvy až pro 30 hráčů (jmenný prostor /fronta44). Rozhraní ostatních her se nemění.
// Tady je jen vstup hráčů: přihlášení tokenem od PHP (druh „f44tok“, tajemství BUM_SECRET), ochrana proti zahlcení
// a podpis výsledku (druh „f44res“). Samotná bitva běží ve vlákně fronta44/svet.mjs, které se spustí až s první místností.
import { Worker } from 'node:worker_threads';
import { verifyPayload, signPayload } from './bum.mjs';

const PROTOCOL = 4; // zvýšit při každé změně pohybu nebo formátu zpráv, zároveň s PROTO ve wire.js
export function attachFronta44(io, { secret = '', options = {} } = {}) {
  const nsp = io.of('/fronta44'), stats = { out: 0, in: 0 };
  let worker = null, queue = [], waiting = false, closed = false, asked = [];
  nsp.use((socket, next) => {
    if (!secret) return next(new Error('mp_off'));
    const a = socket.handshake.auth ?? {}, t = verifyPayload(secret, 'f44tok', a.token);
    if (!t || typeof t.u !== 'string' || !t.u) return next(new Error('auth'));
    if (a.v !== PROTOCOL) return next(new Error('version'));
    socket.data.user = { id: t.u.slice(0, 40), nick: String(t.n || '').replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 16).trim() || 'Vojín' };
    next();
  });
  function start() {
    worker = new Worker(new URL('./fronta44/svet.mjs', import.meta.url), { workerData: options });
    const mine = worker;
    worker.on('message', list => { for (const m of list) receive(m, mine); });
    worker.on('error', e => console.error('fronta44', e));
    worker.on('exit', () => { if (worker === mine) { worker = null; if (!closed) nsp.emit('m', { t: 'bye', why: 'Bitva na serveru skončila. Založ novou místnost.' }); } });
    worker.unref();
  }
  function tell(...m) {
    if (closed) return; if (!worker) start();
    queue.push(m); if (waiting) return; waiting = true;
    // Povely celé třídy se předávají po dávkách, předání vlákna je dražší než samotný povel.
    setTimeout(() => { waiting = false; const q = queue; queue = []; worker?.postMessage(q); }, m[0] === 'p' ? 10 : 0);
  }
  function receive([kind, a, b], from) {
    if (kind === 'frame') { stats.out++; nsp.to(a).emit('f', b); }
    else if (kind === 'to') nsp.sockets.get(a)?.emit('m', b);
    else if (kind === 'all') nsp.to(a).emit('m', b);
    else if (kind === 'join') nsp.sockets.get(a)?.join(b);
    else if (kind === 'leave') nsp.sockets.get(a)?.leave(b);
    else if (kind === 'result') nsp.to(a).emit('m', { t: 'result', save: b.p.length ? signPayload(secret, 'f44res', { ...b, e: Math.floor(Date.now() / 1000) + 3600 }) : '' });
    else if (kind === 'stats') asked.splice(0).forEach(f => f(a));
    else if (kind === 'idle' && from === worker && !queue.length) { worker = null; from.terminate(); }
  }
  nsp.on('connection', socket => {
    const { user } = socket.data; let packets = 0, words = 0, since = Date.now();
    const calm = () => { const t = Date.now(); if (t - since > 1000) { since = t; packets = words = 0; } };
    socket.on('m', m => { calm(); if (++words > 15 || !m || typeof m !== 'object' || typeof m.t !== 'string') return; tell('m', socket.id, m, user); });
    socket.on('p', s => { calm(); if (++packets > 50 || typeof s !== 'string' || s.length > 500) return; stats.in++; tell('p', socket.id, s); });
    socket.on('disconnect', () => { if (worker) tell('gone', socket.id); });
    socket.emit('m', { t: 'hi', v: PROTOCOL });
  });
  return { stats, inspect: () => new Promise(ok => { asked.push(ok); tell('stats'); }), close() { closed = true; worker?.terminate(); } };
}
