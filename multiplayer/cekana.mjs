// Čekaná – společné hony pro myslivce (jmenný prostor /cekana). Rozhraní ostatních her se nemění.
// Pravidla i automat honu jsou v cekana/*.js – jsou to stejné soubory jako core/ ve webové aplikaci.
// Prohlížeč posílá jen vstupy (rány, volby, tahy); body, výsledky i pořadí počítá a podepisuje tento server.
// Přihlášení: krátkodobý token z PHP (druh „cktok“), výsledek druh „ckres“, tajemství BUM_SECRET.
import { randomBytes, randomInt } from 'node:crypto';
import { signPayload, verifyPayload } from './bum.mjs';
import { Hon } from './cekana/hon.js';
import { HRY } from './cekana/hry.js';
import { TAH_MS } from './cekana/husy.js';

const MAX_HONU = 80, TIK = 250, PRAZDNY_MS = 10 * 60_000, MAX_MS = 8 * 3600_000;
export function attachCekana(io, { secret = '', tahMs = TAH_MS } = {}) {
  const nsp = io.of('/cekana'), hony = new Map(), now = () => Date.now();
  nsp.use((s, next) => {
    if (!secret) return next(new Error('mp_off'));
    const t = verifyPayload(secret, 'cktok', s.handshake.auth && s.handshake.auth.token);
    if (!t || typeof t.u !== 'string' || !/^[0-9a-f]{16}$/.test(t.u)) return next(new Error('auth'));
    s.data.u = t.u; s.data.n = String(t.n || 'Myslivec').slice(0, 16); next();
  });
  const pokoj = h => 'h' + h.pin, osoba = (h, u) => `${pokoj(h)}:${u}`;
  const ukaz = h => { h.zmena = false; h.posl = ''; nsp.to(pokoj(h)).emit('v', h.pohled(now())); };
  const vysledek = (u, n, hra, s, on) => signPayload(secret, 'ckres', { id: randomBytes(9).toString('base64url'), u, n, h: hra, s, o: on, e: Math.floor(now() / 1000) + 6 * 3600 });
  function uzavri(h) { const hra = h.hra; h.msg(null, { t: 'uzavri' }, now()); if (h.stav !== 'vyrad') return; ukaz(h); if (hra !== 'husy') for (const x of h.vysledky) if (x.sc > 0) nsp.to(osoba(h, x.uid)).emit('uloz', vysledek(x.uid, x.nick, hra, x.sc, 1)); }
  function opust(s, uplne) {
    const h = s.data.h; if (!h) return; s.data.h = null; s.leave(pokoj(h)); s.leave(osoba(h, s.data.u)); h.soc.delete(s);
    if ([...h.soc].some(x => x.data.u === s.data.u)) return;      // tentýž hráč má hon otevřený ještě jinde
    if (uplne) h.odejdi(s.data.u, now()); else h.odpoj(s.data.u, now()); if (!h.aktivni().length) h.prazdny = now(); ukaz(h); if (h.maKonec(now())) uzavri(h);
  }
  function pripoj(s, h) {
    if (s.data.h && s.data.h !== h) opust(s, true); if (!h.prijd(s.data.u, s.data.n, now())) return s.emit('e', 'Hon je plný.');
    s.data.h = h; h.soc.add(s); h.prazdny = 0; s.join([pokoj(h), osoba(h, s.data.u)]); ukaz(h);
    if (h.stav === 'hra') { const log = h.log[h.role ? '*' : s.data.u], r = h.role?.[s.data.u]; if (log) s.emit('mam', { n: h.role ? log.filter(i => i[1] === r).length : log.length, log, lec: h.lec }); }
  }
  nsp.on('connection', s => {
    let okno = now(), n = {}; const moc = (k, max) => { const t = now(); if (t - okno > 1000) { okno = t; n = {}; } return (n[k] = (n[k] || 0) + 1) > max; };      // limit za sekundu, každá událost zvlášť
    nsp.emit('lidi', nsp.sockets.size);
    s.on('cas', ack => { if (typeof ack === 'function' && !moc('cas', 40)) ack(now()); });
    s.on('hony', ack => { if (typeof ack === 'function' && !moc('hony', 20)) ack([...hony.values()].filter(h => h.verejny && h.aktivni().length && h.lidi.size < 30).slice(0, 12).map(h => ({ pin: h.pin, hra: h.hra, host: h.lidi.get(h.host)?.nick || '', n: h.aktivni().length }))); });
    s.on('m', m => {
      if (!m || typeof m !== 'object' || typeof m.t !== 'string' || moc('m', 40)) return;
      if (m.t === 'zaloz') {
        if (hony.size >= MAX_HONU) return s.emit('e', 'Server je teď plný, zkus to za chvíli.'); let pin; do pin = String(randomInt(1000, 9000)); while (hony.has(pin));
        const h = new Hon(pin, { verejny: !!m.verejny }); Object.assign(h, { soc: new Set(), vznik: now(), prazdny: 0, posl: '' }); if (typeof m.hra === 'string' && Object.hasOwn(HRY, m.hra)) h.hra = m.hra; hony.set(pin, h); return pripoj(s, h);
      }
      if (m.t === 'vstup') { const h = hony.get(String(m.pin)); return h ? pripoj(s, h) : s.emit('pryc', 'Hon s tímhle číslem neběží.'); }
      const h = s.data.h; if (!h) return; if (m.t === 'odejdi') return opust(s, true); if (m.t === 'uzavri') return;
      const r = h.msg(s.data.u, m, now());
      if (r === 'v') ukaz(h); else if (r === 's') h.zmena = true; else if (r?.err) s.emit('e', r.err); else if (r?.tah) { nsp.to(pokoj(h)).emit('tah', r.tah); if (h.maKonec(now())) uzavri(h); }
    });
    // hra jednoho hráče: server dá semínko a sám spočítá skóre, aby žebříček nešel podvrhnout
    s.on('solo', (hra, ack) => {
      if (typeof ack !== 'function' || moc('solo', 10) || typeof hra !== 'string' || !Object.hasOwn(HRY, hra) || hra === 'husy') return; const id = randomBytes(6).toString('hex'), h = new Hon('s' + id, { solo: true });
      h.prijd(s.data.u, s.data.n, now()); h.msg(s.data.u, { t: 'hra', id: hra }, now()); h.msg(s.data.u, { t: 'start' }, now()); s.data.solo = { id, h }; ack({ id, seed: h.seed });
    });
    s.on('soloin', (id, a) => { const q = s.data.solo; if (q && q.id === id && !moc('soloin', 40)) q.h.msg(s.data.u, { t: 'in', a }, now()); });
    s.on('solokonec', (id, ack) => { const q = s.data.solo; if (typeof ack !== 'function' || !q || q.id !== id) return; s.data.solo = null; const sim = q.h.sims[s.data.u]; HRY[q.h.hra].advance?.(sim, now() - q.h.at); const sc = HRY[q.h.hra].score(sim); ack(sc > 0 ? vysledek(s.data.u, s.data.n, q.h.hra, sc, 0) : null); });
    s.on('disconnect', () => { opust(s, false); nsp.emit('lidi', nsp.sockets.size); });
  });
  const timer = setInterval(() => {
    const t = now();
    for (const h of [...hony.values()]) {
      try {
        if ((h.prazdny && t - h.prazdny > PRAZDNY_MS) || t - h.vznik > MAX_MS) { nsp.to(pokoj(h)).emit('pryc', 'Hon skončil.'); for (const s of h.soc) s.data.h = null; hony.delete(h.pin); continue; }
        if (h.stav !== 'hra') continue; h.hlidej(t, tahMs); if (h.maKonec(t)) { uzavri(h); continue; }
        if (h.zmena) { h.zmena = false; const sk = h.skore(t), d = {}, p = h.minSk || {}; let je = false; for (const [u, x] of Object.entries(sk)) if (!p[u] || p[u][0] !== x[0] || p[u][2] !== x[2]) { d[u] = x; je = true; } h.minSk = sk; if (je) nsp.to(pokoj(h)).emit('s', d); }
      } catch (e) { console.error('cekana', e); hony.delete(h.pin); nsp.to(pokoj(h)).emit('pryc', 'Hon skončil chybou, založ nový.'); }
    }
  }, TIK);
  return { nsp, hony, close: () => clearInterval(timer) };
}
