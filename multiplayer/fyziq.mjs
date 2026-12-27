// FyziQ Hry – opakovací hry pro třídu (jmenný prostor /fyziq). Rozhraní ostatních her se nemění.
// Pravidla jsou ve fyziq/hry-jadro.js (kopie js/hry-jadro.js z webu FyziQ). Server je jediný zdroj stavu, správné odpovědi žákům
// posílá až po odpovědi. Přihlášení: token podepsaný PHP (druh „fqtok“). Přezdívky ani výsledky se nikam neukládají.
import { randomInt } from 'node:crypto';
import { verifyPayload } from './bum.mjs';
import { Hra, PROTOKOL } from './fyziq/hry-jadro.js';

const MAX_ROOMS = 60, TIK = 100, PAUZA_MS = 15_000, UCITEL_MS = 10 * 60_000, KONEC_MS = 30 * 60_000, MAX_MS = 3 * 3600_000;
const klicOk = k => typeof k === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(k);

export function attachFyziq(io, { secret = '', pauzaMs = PAUZA_MS, ucitelMs = UCITEL_MS } = {}) {
  const nsp = io.of('/fyziq'), rooms = new Map(), now = () => Date.now();
  nsp.use((socket, next) => {
    if (!secret) return next(new Error('mp_off'));
    const t = verifyPayload(secret, 'fqtok', socket.handshake.auth && socket.handshake.auth.token);
    return t && typeof t.u === 'string' && t.u ? next() : next(new Error('auth'));
  });
  const emit = (s, m) => { if (s) s.emit('m', m); };
  const zrus = (r, duvod) => { rooms.delete(r.pin); for (const s of [r.u, ...r.s.values()]) if (s) { emit(s, { t: 'zavreno', duvod }); s.data.r = null; } };
  function zaloz(cfg, klic) {
    if (rooms.size >= MAX_ROOMS) return null;
    let pin; do pin = String(randomInt(100000, 900000)); while (rooms.has(pin));   // PIN od 9 patří záložnímu spojení přes PHP
    const r = { pin, klic, u: null, s: new Map(), od: now(), uOff: now(), sam: false, posl: now() };
    r.hra = new Hra({ cfg, posli: (id, m) => emit(id == null ? r.u : r.novy && r.hra.hraci.get(id)?.klic === r.novy[0] ? r.novy[1] : r.s.get(id), m) });   // novy = právě se připojuje, zásuvka ještě není zapsaná
    rooms.set(pin, r); return r;
  }
  nsp.on('connection', socket => {
    let n = 0, okno = now(), pokusy = 0; const D = socket.data; D.r = null;
    emit(socket, { t: 'ahoj', srv: PROTOKOL });
    const odejdi = () => {
      const r = D.r; D.r = null; if (!r) return;
      if (D.id == null) { if (r.u === socket) { r.u = null; r.uOff = now(); } } else if (r.s.get(D.id) === socket) { r.s.delete(D.id); r.hra.odpoj(D.id); }
    };
    const ucitel = r => { if (r.u && r.u !== socket) { emit(r.u, { t: 'zavreno', duvod: 'jinde' }); r.u.data.r = null; } r.u = socket; D.r = r; D.id = null; emit(socket, { t: 'mistnost', pin: r.pin }); if (r.sam) { r.sam = false; r.hra.zastav(false); } r.hra.vsechnoU(); };
    socket.on('m', m => {
      const t = now(); if (t - okno > 1000) { okno = t; n = 0; } if (++n > (D.id == null ? 60 : 15)) return;
      if (!m || typeof m !== 'object') return;
      if (m.t === 'zaloz') { if (!klicOk(m.klic)) return; odejdi(); for (const r of rooms.values()) if (r.klic === m.klic) zrus(r, 'nova'); const r = zaloz(m.cfg, m.klic); return r ? ucitel(r) : emit(socket, { t: 'chyba', k: 'server' }); }
      if (m.t === 'ucitel') { const r = rooms.get(String(m.pin)); if (!r || !klicOk(m.klic) || r.klic !== m.klic) return emit(socket, { t: 'chyba', k: 'pin' }); odejdi(); return ucitel(r); }
      if (m.t === 'pripoj') {
        if (++pokusy > 25) return socket.disconnect(true);
        const r = rooms.get(String(m.pin ?? '').replace(/\D/g, '')); if (!r || !klicOk(m.klic)) return emit(socket, { t: 'chyba', k: 'pin' });
        if (m.zkus) return emit(socket, { t: 'pinok', nahodna: r.hra.cfg.nahodna }); odejdi();
        const byl = [...r.hra.hraci.values()].find(h => h.klic === m.klic), stary = byl && r.s.get(byl.id); if (stary && stary !== socket) { emit(stary, { t: 'zavreno', duvod: 'jinde' }); stary.data.r = null; }
        r.novy = [m.klic, socket]; let v; try { v = r.hra.pripoj(m.klic, m.nick, m.av); } finally { r.novy = null; }
        if (v.chyba) return emit(socket, { t: 'chyba', k: v.chyba }); r.s.set(v.h.id, socket); D.r = r; D.id = v.h.id; return;
      }
      if (m.t === 'odejit') { const r = D.r, id = D.id; if (!r) return; if (id == null) return zrus(r, 'konec'); r.s.delete(id); D.r = null; r.hra.vyhod(id); return; }
      const r = D.r; if (!r) return; r.posl = t;
      if (D.id == null) { if (m.t === 'vyhod') { const s = r.s.get(m.id); r.hra.prikaz(m); if (s) s.data.r = null; r.s.delete(m.id); } else r.hra.prikaz(m); }
      else r.hra.zprava(D.id, m);
    });
    socket.on('disconnect', odejdi);
  });
  let k = 0;
  const timer = setInterval(() => {
    for (const r of rooms.values()) { try { r.hra.tik(); } catch (e) { console.error('fyziq', e); zrus(r, 'chyba'); } }
    if (++k % 10) return; const t = now();
    for (const r of [...rooms.values()]) {
      if (!r.u) { if (!r.sam && r.hra.stav === 'hra' && !r.hra.pauza && t - r.uOff > pauzaMs) { r.sam = true; r.hra.zastav(true); } if (t - r.uOff > ucitelMs) zrus(r, 'ucitel'); }
      if (t - r.od > MAX_MS || (r.hra.stav === 'konec' && t - r.posl > KONEC_MS)) zrus(r, 'cas');
    }
  }, TIK);
  return { nsp, rooms, close: () => clearInterval(timer) };
}
