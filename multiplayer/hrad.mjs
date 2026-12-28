// Hradiště – okamžitá oznámení pro vesnickou strategii (jmenný prostor /hrad).
// Rozhraní ostatních her se nemění.
//
// Jediný zdroj stavu světa je PHP + MySQL na Webzdarma (hra běží týdny, server na Renderu usíná).
// Tenhle modul jen v reálném čase rozesílá, že se něco stalo: PHP oznámení podepíše (druh „hnot“),
// prohlížeč ho sem předá a server ho doručí adresátům. Ti si pak vyžádají nový stav od PHP.
// Podvrhnout oznámení nejde (podpis, platnost 60 s, každé jen jednou). Bez serveru hra běží dál, jen se ptá sama.
// Přihlášení: krátkodobý token podepsaný PHP (HMAC, stejné tajemství jako BUM_SECRET, druh „htok“).
import { performance } from 'node:perf_hooks';
import { verifyPayload } from './bum.mjs';

const KINDS = new Set(['utok', 'hlaseni', 'stav', 'quest', 'chat', 'kmen']);
const MAX_SOCKETS = 4;             // jeden hráč: mobil, počítač, pár karet

export function attachHrad(io, { secret = '' } = {}) {
  const nsp = io.of('/hrad');
  const online = new Map();        // id hráče -> { n, c, s: Set(socket) }
  const seen = new Map();          // id oznámení -> čas (ochrana proti opakování)
  const stats = { in: 0, out: 0 };
  let dirty = false;

  nsp.use((socket, next) => {
    if (!secret) return next(new Error('mp_off'));
    const t = verifyPayload(secret, 'htok', socket.handshake.auth && socket.handshake.auth.token);
    if (!t || !/^\d{1,10}$/.test(String(t.u))) return next(new Error('auth'));
    socket.data.user = { id: String(t.u), n: String(t.n || '').slice(0, 16), c: String(t.c || '').slice(0, 12) };
    next();
  });

  nsp.on('connection', socket => {
    const u = socket.data.user;
    let p = online.get(u.id);
    if (!p) { p = { s: new Set() }; online.set(u.id, p); dirty = true; }
    p.n = u.n; p.c = u.c; p.s.add(socket);
    if (p.s.size > MAX_SOCKETS) { const old = p.s.values().next().value; p.s.delete(old); old.disconnect(true); }
    socket.join('u:' + u.id);
    socket.emit('m', { t: 'on', n: online.size });
    let win = performance.now(), count = 0;

    socket.on('n', tok => {
      const now = performance.now();
      if (now - win > 10_000) { win = now; count = 0; }
      if (++count > 40) return;
      const m = verifyPayload(secret, 'hnot', tok);
      if (!m || !Array.isArray(m.to) || !KINDS.has(m.k) || typeof m.i !== 'string' || seen.has(m.i)) return;
      seen.set(m.i, now); stats.in++;
      const all = m.to[0] === 'vsichni';
      const target = all ? nsp : nsp.to(m.to.slice(0, 60).map(id => 'u:' + id));
      target.emit('m', { t: 'n', k: m.k });
      stats.out += all ? online.size : m.to.length;
    });
    socket.on('disconnect', () => { p.s.delete(socket); if (!p.s.size && online.get(u.id) === p) { online.delete(u.id); dirty = true; } });
  });

  const timer = setInterval(() => {
    const now = performance.now();
    for (const [i, at] of seen) { if (now - at < 90_000) break; seen.delete(i); }
    if (dirty) { dirty = false; nsp.volatile.emit('m', { t: 'on', n: online.size }); }
  }, 3000);
  return { nsp, online, seen, stats, close: () => clearInterval(timer) };
}
