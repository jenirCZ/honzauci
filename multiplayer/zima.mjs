// Zimní výprava Velkou Bíteší – živý pohyb spoluhráčů (jmenný prostor /zima).
// Rozhraní ostatních her (výchozí jmenný prostor, /bum) se nemění.
//
// Hra je kooperativní: body, mise a ukládání zůstávají v PHP/MySQL na Webzdarma.
// Tady je jediný zdroj živého stavu hráčů ve světě (oblast, poloha, směr, vozidlo, gesto).
// Prohlížeč posílá svou polohu (pro okamžitou odezvu na vlastním zařízení), server ji kontroluje
// (rychlost, hranice, přesuny – příliš rychlý pohyb ostatní neuvidí) a ostatním v téže oblasti rozesílá jen změny ~15× za sekundu.
// Přihlášení: krátkodobý token podepsaný PHP (HMAC, stejné tajemství jako BUM_SECRET, druh „ztok“).
import { performance } from 'node:perf_hooks';
import { verifyPayload } from './bum.mjs';

const SNAP_MS = 66;              // rozesílání změn ~15× za sekundu
const FULL_MS = 2000;            // celý stav oblasti pro jistotu každé 2 s
const GRACE_MS = 10_000;         // po výpadku zůstane panáček chvíli stát (návrat bez blikání)
const MAX_SPEED = 330;           // px/s – nejrychlejší vozidlo ~240, běh ~210, s rezervou
const TP_GAP_MS = 1200;          // přesun (dveře, autobus) nejvýš jednou za 1,2 s
const MAX_COORD = 20_000;
const AREA_RE = /^[a-z0-9_]{1,16}$/;

const int = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };

export function attachZima(io, { secret = '' } = {}) {
  const nsp = io.of('/zima');
  const players = new Map();       // uid -> stav hráče (přežije krátký výpadek)
  const areas = new Map();         // oblast -> Set(uid)
  const stats = { out: 0, snaps: 0 };

  nsp.use((socket, next) => {
    if (!secret) return next(new Error('mp_off'));
    const t = verifyPayload(secret, 'ztok', socket.handshake.auth && socket.handshake.auth.token);
    if (!t || !t.u) return next(new Error('auth'));
    socket.data.user = {
      id: String(t.u).slice(0, 12),
      nick: String(t.n || 'Hráč').slice(0, 16),
      cls: String(t.c || '').slice(0, 8),
      done: int(t.d, 0, 99) || 0,
    };
    next();
  });

  const roomOf = area => 'a:' + area;
  function setArea(p, area) {
    if (p.area === area) return;
    if (p.area) {
      const set = areas.get(p.area);
      if (set) { set.delete(p.id); if (!set.size) areas.delete(p.area); }
      if (p.sock) p.sock.leave(roomOf(p.area));
      nsp.to(roomOf(p.area)).emit('m', { t: 'gone', id: p.id });
    }
    p.area = area;
    if (!areas.has(area)) areas.set(area, new Set());
    areas.get(area).add(p.id);
    if (p.sock) {
      p.sock.join(roomOf(area));
      // nově příchozí dostane celou oblast hned
      p.sock.emit('m', { t: 'all', area, p: [...areas.get(area)].filter(id => id !== p.id).map(id => full(players.get(id))) });
    }
    p.dirty = true; p.infoDirty = true;
  }
  const pos = p => [p.id, p.x, p.y, p.d, p.v, p.m];
  const full = p => ({ id: p.id, nick: p.nick, cls: p.cls, av: p.av, done: p.done, s: pos(p) });

  nsp.on('connection', socket => {
    const u = socket.data.user;
    let p = players.get(u.id);
    if (p && p.sock && p.sock !== socket) { p.sock.emit('m', { t: 'dup' }); p.sock.disconnect(true); }
    if (!p) {
      p = { id: u.id, nick: u.nick, cls: u.cls, done: u.done, av: null, area: '', x: 0, y: 0, d: 0, v: 0, m: 0, at: 0, tpAt: 0, sock: null };
      players.set(u.id, p);
    }
    Object.assign(p, { nick: u.nick, cls: u.cls, done: u.done, sock: socket, gone: 0 });
    if (p.area) {                                      // návrat po výpadku / obnovení stránky: zpět do své oblasti
      socket.join(roomOf(p.area));
      socket.emit('m', { t: 'all', area: p.area, p: [...(areas.get(p.area) || [])].filter(id => id !== p.id).map(id => full(players.get(id))) });
    }
    let inWin = performance.now(), inCount = 0;

    socket.on('m', msg => {
      if (!msg || typeof msg !== 'object') return;
      const now = performance.now();
      if (now - inWin > 1000) { inWin = now; inCount = 0; }
      if (++inCount > 40) return;                      // ochrana proti zahlcení
      if (msg.t === 'hi') {                            // vzhled postavy (jen malý objekt)
        try { const s = JSON.stringify(msg.av || {}); if (s.length <= 700) p.av = JSON.parse(s); } catch { /* ignorovat */ }
        p.infoDirty = true;
        return;
      }
      if (msg.t !== 'p') return;
      const area = typeof msg.a === 'string' && AREA_RE.test(msg.a) ? msg.a : null;
      const x = int(msg.x, -MAX_COORD, MAX_COORD), y = int(msg.y, -MAX_COORD, MAX_COORD);
      if (!area || x === null || y === null) return;
      const d = int(msg.d, 0, 7) ?? 0, v = int(msg.v, 0, 40) ?? 0, m = int(msg.m, 0, 999) ?? 0;
      const first = !p.area || !p.at;
      const tp = msg.tp === 1 || area !== p.area;
      if (!first && !tp) {
        // kontrola rychlosti: dál, než šlo za uplynulý čas, se nepustí (ostatní neuvidí „teleport“)
        const dt = Math.min(1, (now - p.at) / 1000) + 0.08;
        const lim = MAX_SPEED * dt, dist = Math.hypot(x - p.x, y - p.y);
        if (dist > lim) {
          const k = lim / dist; p.x = Math.round(p.x + (x - p.x) * k); p.y = Math.round(p.y + (y - p.y) * k);
        } else { p.x = x; p.y = y; }
      } else {
        if (!first && now - p.tpAt < TP_GAP_MS && area === p.area) return;   // příliš časté přesuny
        p.tpAt = now; p.x = x; p.y = y;
      }
      p.d = d; p.v = v; p.m = m; p.at = now;
      setArea(p, area);
      p.dirty = true; if (tp) p.tp = 1;
    });

    socket.on('disconnect', () => {
      if (p.sock !== socket) return;
      p.sock = null; p.gone = performance.now();
    });
  });

  // rozesílání: v každé oblasti jen hráči, kteří se změnili
  let lastFull = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const doFull = now - lastFull >= FULL_MS; if (doFull) lastFull = now;
    for (const [id, p] of players) {
      if (!p.sock && p.gone && now - p.gone > GRACE_MS) {
        if (p.area) { const set = areas.get(p.area); if (set) { set.delete(id); if (!set.size) areas.delete(p.area); } nsp.to(roomOf(p.area)).emit('m', { t: 'gone', id }); }
        players.delete(id);
      }
    }
    for (const [area, set] of areas) {
      const ch = [], info = [];
      for (const id of set) {
        const p = players.get(id); if (!p) continue;
        if (p.infoDirty) { info.push(full(p)); p.infoDirty = false; p.dirty = false; p.tp = 0; continue; }
        if (p.dirty || doFull) { const s = pos(p); if (p.tp) s.push(1); ch.push(s); p.dirty = false; p.tp = 0; }
      }
      if (!ch.length && !info.length) continue;
      const msg = { t: 's', n: players.size };
      if (ch.length) msg.p = ch;
      if (info.length) msg.i = info;
      nsp.to(roomOf(area)).volatile.emit('m', msg);
      stats.snaps++; stats.out += set.size;
    }
  }, SNAP_MS);

  return { nsp, players, areas, stats, close: () => clearInterval(timer) };
}
