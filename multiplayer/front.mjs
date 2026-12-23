// Frontline 1944 – online taktická střílečka (jmenný prostor /front). Rozhraní ostatních her se nemění.
// Server je jediný zdroj stavu partie: kola, čas, peníze, nákup, zdraví, zásahy, granáty, nálož, sebrané zbraně a skóre.
// Prohlížeč posílá polohu (server hlídá rychlost a hranice mapy) a výstřely; zásahy server ověří proti historii poloh cíle
// (paprsek výstřelu musí cíl skutečně míjet do ~1 m), kadenci, náboje a vzdálenost. Výsledek zápasu podepíše (druh „frres“).
// Přihlášení: token podepsaný PHP (druh „frtok“, tajemství BUM_SECRET). Data zbraní a mapy jsou kopie z webu hry (front/*.js).
import { randomBytes, randomInt } from 'node:crypto';
import { verifyPayload, signPayload } from './bum.mjs';
import { WEAPONS, PISTOL, CATS, GEAR } from './front/wdata.js';
import { MAPDATA, SITE_R } from './front/mapdata.js';

export const PROTOCOL = 1;
const MAX_ROOMS = 20, MAX_PEOPLE = 32, GRACE_MS = 30_000, TICK_MS = 50;
const FREEZE = 6, ROUND_TIME = 105, BUY_TIME = 25, END_TIME = 5, OVER_TIME = 10, BOMB_TIME = 40, PLANT_TIME = 3, DEFUSE_TIME = 7, MAX_MONEY = 16000, WARM_RESPAWN = 3;
const WIDS = Object.keys(WEAPONS);                      // index zbraně v rychlých snímcích
const now = () => Date.now();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = v => typeof v === 'number' && Number.isFinite(v);
const vec = v => Array.isArray(v) && v.length === 3 && v.every(num);

export function attachFront(io, { secret = '', graceMs = GRACE_MS } = {}) {
  const nsp = io.of('/front'), rooms = new Map();
  const stats = { out: 0 };
  nsp.use((socket, next) => {
    if (!secret) return next(new Error('mp_off'));
    const t = verifyPayload(secret, 'frtok', socket.handshake.auth && socket.handshake.auth.token);
    if (!t || typeof t.u !== 'string' || !t.u) return next(new Error('auth'));
    socket.data.user = { id: t.u.slice(0, 40), nick: String(t.n || '').slice(0, 16).trim() || 'Hráč' };
    next();
  });
  const emit = (s, m) => { if (s) s.emit('m', m); };
  const all = (r, m, except) => { for (const p of r.p.values()) if (p.sock && p !== except) p.sock.emit('m', m); };

  // ---------------------------------------------------------------- místnost
  function create(map) {
    if (rooms.size >= MAX_ROOMS) return null;
    let pin; do pin = String(randomInt(1000, 10000)); while (rooms.has(pin));
    const r = { pin, p: new Map(), sid: 1, state: 'wait', t: 0, n: 0, score: { att: 0, def: 0 }, loss: { att: 0, def: 0 }, win: 8, host: null,
      bomb: { state: 'none' }, drops: [], dropId: 1, nades: new Map(), nadeId: 1, gid: randomBytes(8).toString('hex'), started: now(), created: now(), shotSeq: 0 };
    r.map = MAPDATA[map] ? map : 'valmont'; r.M = MAPDATA[r.map];
    rooms.set(pin, r); return r;
  }
  const team = (r, t) => [...r.p.values()].filter(p => p.team === t);
  const live = p => p.team === 'att' || p.team === 'def';
  function newPlayer(r, user, sock) {
    const na = team(r, 'att').length, nd = team(r, 'def').length;
    const p = { uid: user.id, nick: user.nick, sock, sid: r.sid++, team: na <= nd ? 'att' : 'def', alive: false, hp: 100, armor: 0, helmet: false, kit: false,
      money: r.state === 'wait' ? MAX_MONEY : 800, primary: null, pistol: null, ammo: {}, grenades: 0, smokes: 0, hasBomb: false, died: true,
      pos: [0, 0, 0], yaw: 0, pitch: 0, fl: 0, w: 0, lean: 0, hist: [], k: 0, d: 0, last: {}, shots: [], off: 0, posAt: now(), respawnAt: 0, act: null, reloadUntil: 0 };
    if (r.state !== 'wait') p.team = na <= nd ? 'att' : 'def';
    return p;
  }
  function spawnPos(r, p) {
    const list = team(r, p.team), i = Math.max(0, list.indexOf(p)), S = r.M.spawns[p.team], s = S[i % S.length], ring = Math.floor(i / S.length);
    return [s[0] + (ring ? (ring % 2 ? 1.3 : -1.3) * Math.ceil(ring / 2) : 0), 0, s[1] + (ring ? 0.6 : 0)];
  }
  function loadout(p, full) {
    if (p.died || full) { p.primary = null; p.pistol = PISTOL[p.team]; p.armor = 0; p.helmet = false; p.kit = false; p.grenades = 0; p.smokes = 0; p.ammo = {}; }
    if (!p.pistol) p.pistol = PISTOL[p.team];
    for (const id of [p.primary, p.pistol]) if (id) { const W = WEAPONS[id], a = p.ammo[id]; p.ammo[id] = a ? [a[0], Math.max(a[1], W.reserve)] : [W.mag, W.reserve]; }
    if (p.died) { const W = WEAPONS[p.pistol]; p.ammo[p.pistol] = [W.mag, W.reserve]; }
  }
  function spawn(r, p) {
    loadout(p); p.died = false; p.alive = true; p.hp = 100; p.hasBomb = false; p.act = null; p.reloadUntil = 0;
    p.pos = spawnPos(r, p); p.yaw = p.team === 'att' ? 0 : Math.PI; p.hist = []; p.posAt = now(); p.spawnAt = now(); p.slack = 2;
  }
  const me = p => ({ t: 'me', hp: Math.ceil(p.hp), armor: Math.ceil(p.armor), helmet: p.helmet, kit: p.kit, money: p.money, primary: p.primary, pistol: p.pistol, ammo: p.ammo, grenades: p.grenades, smokes: p.smokes, bomb: p.hasBomb, alive: p.alive, team: p.team });
  const sendMe = p => emit(p.sock, me(p));
  const roster = r => [...r.p.values()].map(p => ({ s: p.sid, nick: p.nick, team: p.team, k: p.k, d: p.d, alive: p.alive, on: !!p.sock, money: p.money, w: p.primary || p.pistol }));
  const left = r => Math.max(0, r.t - now());
  const view = (r, p) => ({ t: 'room', pin: r.pin, map: r.map, you: p ? p.sid : 0, hs: (r.p.get(r.host) || {}).sid || 0, state: r.state, n: r.n, score: r.score, win: r.win, left: left(r), p: roster(r),
    bomb: bombView(r), drops: r.drops.map(dropView), save: r.save || null });
  const bombView = r => { const b = r.bomb; return { state: b.state, carrier: b.carrier ? b.carrier.sid : 0, pos: b.pos || null, site: b.site || '', left: b.state === 'planted' ? Math.max(0, b.until - now()) : 0, defuser: b.defuser ? b.defuser.sid : 0 }; };
  const dropView = d => ({ i: d.i, w: d.w, p: d.p });
  function send(r) { for (const p of r.p.values()) emit(p.sock, view(r, p)); }
  const sendBomb = r => all(r, { t: 'bomb', ...bombView(r) });
  const sendDrops = r => all(r, { t: 'drops', list: r.drops.map(dropView) });
  function drop(r) { rooms.delete(r.pin); }

  // ---------------------------------------------------------------- kola a ekonomika (jako v CS)
  const addMoney = (p, v) => { p.money = clamp(p.money + v, 0, MAX_MONEY); };
  function startMatch(r) {
    r.score = { att: 0, def: 0 }; r.loss = { att: 0, def: 0 }; r.n = 0; r.gid = randomBytes(8).toString('hex'); r.started = now(); r.save = null;
    for (const p of r.p.values()) { p.money = 800; p.k = 0; p.d = 0; p.died = true; }
    startRound(r);
  }
  function startRound(r) {
    const A = team(r, 'att'), D = team(r, 'def');
    if (!A.length || !D.length) { toWait(r); return; }
    r.n++; r.state = 'freeze'; r.t = now() + FREEZE * 1000; r.drops = []; r.nades.clear();
    for (const p of r.p.values()) { if (live(p)) spawn(r, p); else { p.alive = false; } }
    const carrier = A[randomInt(A.length)]; carrier.hasBomb = true; r.bomb = { state: 'carried', carrier };
    for (const p of r.p.values()) sendMe(p);                 // výbava dřív než start kola (hráč hned ví, že nese nálož)
    all(r, { t: 'round', n: r.n, spawns: [...r.p.values()].filter(p => p.alive).map(p => [p.sid, p.pos[0], p.pos[2], p.yaw]) });
    send(r);
  }
  function toWait(r) {
    r.state = 'wait'; r.t = 0; r.n = 0; r.bomb = { state: 'none' }; r.drops = [];
    for (const p of r.p.values()) { p.money = MAX_MONEY; if (live(p) && !p.alive) { p.died = true; spawn(r, p); } sendMe(p); }
    all(r, { t: 'round', n: 0, spawns: [...r.p.values()].filter(p => p.alive).map(p => [p.sid, p.pos[0], p.pos[2], p.yaw]) });
    send(r);
  }
  function endRound(r, w, why) {
    if (r.state !== 'live') return;
    r.state = 'end'; r.t = now() + END_TIME * 1000; r.score[w]++;
    const l = w === 'att' ? 'def' : 'att'; r.loss[w] = 0; r.loss[l] = Math.min(4, r.loss[l] + 1);
    for (const p of r.p.values()) {
      if (!live(p)) continue;
      let inc = p.team === w ? (why === 'boom' ? 3500 : 3250) : 1400 + 500 * (r.loss[l] - 1);
      if (p.team === 'att' && l === 'att' && r.bomb.state === 'planted') inc += 800;
      addMoney(p, inc); sendMe(p);
    }
    const over = r.score.att >= r.win || r.score.def >= r.win;
    all(r, { t: 'end', w, why, score: r.score, over });
    if (over) {
      r.state = 'over'; r.t = now() + OVER_TIME * 1000;
      const ps = [...r.p.values()].filter(live).slice(0, 30).map(p => [p.nick, p.team, p.k, p.d]);
      if (ps.length >= 2) r.save = signPayload(secret, 'frres', { id: r.gid, w, s: [r.score.att, r.score.def], p: ps, n: r.n, dur: Math.round((now() - r.started) / 1000), e: Math.floor(now() / 1000) + 6 * 3600 });
    }
    send(r);
  }
  function checkRound(r) {
    if (r.state !== 'live') return;
    const aliveT = t => team(r, t).some(p => p.alive);
    if (!aliveT('def')) endRound(r, 'att', 'def_dead');
    else if (!aliveT('att') && r.bomb.state !== 'planted') endRound(r, 'def', 'att_dead');
  }

  // ---------------------------------------------------------------- zdraví a smrt
  function damage(r, v, dmg, from, part, src) {
    if (!v.alive || dmg <= 0) return;
    if (r.state === 'freeze' || r.state === 'over') return;
    if (v.armor > 0 && (part === 'b' || (part === 'h' && v.helmet))) { const ab = Math.min(v.armor, dmg * 0.5); v.armor = Math.max(0, Math.round(v.armor - ab * 0.8)); dmg -= ab; }
    v.hp -= Math.round(dmg);
    emit(v.sock, { t: 'hurt', hp: Math.max(0, Math.ceil(v.hp)), armor: Math.ceil(v.armor), from: from ? from.sid : 0, src: src || (from ? from.pos : null) });
    if (v.hp <= 0) die(r, v, from, part);
  }
  function die(r, v, k, part) {
    v.alive = false; v.hp = 0; v.died = true; v.d++; v.act = null; v.respawnAt = now() + WARM_RESPAWN * 1000;
    const wid = k ? (k.lastW || '') : '';
    if (k && k !== v) { k.k++; if (k.team !== v.team) { addMoney(k, (WEAPONS[wid] && WEAPONS[wid].kill) || 300); sendMe(k); } else { k.k--; addMoney(k, -300); sendMe(k); } }
    if (v.hasBomb) { v.hasBomb = false; r.bomb = { state: 'dropped', pos: [v.pos[0], v.pos[1], v.pos[2]] }; sendBomb(r); }
    if (r.bomb.defuser === v) r.bomb.defuser = null;
    const gun = v.primary || (v.pistol !== PISTOL[v.team] ? v.pistol : null);
    if (gun) addDrop(r, gun, v.ammo[gun], v.pos, v.yaw);
    all(r, { t: 'kill', k: k ? k.sid : 0, v: v.sid, w: wid, h: part === 'h' ? 1 : 0 });
    sendMe(v);
    checkRound(r);
  }
  function addDrop(r, w, am, pos, yaw) {
    const d = { i: r.dropId++, w, am: am ? [am[0], am[1]] : [WEAPONS[w].mag, WEAPONS[w].reserve], p: [+(pos[0] - Math.sin(yaw) * 0.6).toFixed(2), +(pos[1]).toFixed(2), +(pos[2] - Math.cos(yaw) * 0.6).toFixed(2)], at: now() };
    r.drops.push(d); if (r.drops.length > 40) r.drops.shift(); sendDrops(r);
  }

  // ---------------------------------------------------------------- ověření zásahu: paprsek výstřelu musí míjet cíl
  function posAt(p, t) {
    let best = p.pos, bd = Infinity;
    for (const h of p.hist) { const d = Math.abs(h[0] - t); if (d < bd) { bd = d; best = h.slice(1); } }
    return best;
  }
  function rayGap(o, d, p, t0) {
    let g = Infinity;
    for (const dt of [0, 80, 160, 260, 380]) {
      const q = posAt(p, t0 - dt), cx = q[0], cz = q[2];
      // nejbližší bod paprsku ke svislé ose cíle
      const wx = o[0] - cx, wz = o[2] - cz, a = d[0] * d[0] + d[2] * d[2], b = d[0] * wx + d[2] * wz;
      const s = a > 1e-6 ? Math.max(0, -b / a) : 0, y = o[1] + d[1] * s, top = q[1] + 1.85;
      const dy = y > top ? y - top : y < q[1] ? q[1] - y : 0;
      g = Math.min(g, Math.hypot(wx + d[0] * s, wz + d[2] * s, dy));
    }
    return g;
  }

  // ---------------------------------------------------------------- nákup
  function canBuy(r, p) {
    if (!p.alive || !live(p)) return false;
    if (r.state === 'wait') return true;
    if (!(r.state === 'freeze' || (r.state === 'live' && now() - r.liveAt < BUY_TIME * 1000))) return false;
    const S = r.M.spawns[p.team]; let cx = 0, cz = 0; for (const [x, z] of S) { cx += x; cz += z; } cx /= S.length; cz /= S.length;
    return Math.hypot(p.pos[0] - cx, p.pos[2] - cz) < 16;
  }
  function buy(r, p, id) {
    if (!canBuy(r, p)) return false;
    const listed = CATS.some(c => c.items[p.team].includes(id)); if (!listed) return false;
    const W = WEAPONS[id] && !GEAR[id] ? WEAPONS[id] : null;
    let price = W ? W.price : GEAR[id] ? GEAR[id].price : 300;
    if (id === 'vesthelm' && p.armor >= 100) price = 350;
    if (p.money < price) return false;
    if (id === 'vest') { if (p.armor >= 100) return false; p.armor = 100; }
    else if (id === 'vesthelm') { if (p.armor >= 100 && p.helmet) return false; p.armor = 100; p.helmet = true; }
    else if (id === 'kit') { if (p.team !== 'def' || p.kit) return false; p.kit = true; }
    else if (id === 'grenade') { if (p.grenades >= 1) return false; p.grenades = 1; }
    else if (id === 'smoke') { if (p.smokes >= 1) return false; p.smokes = 1; }
    else if (id === 'ammo1') { if (!p.primary) return false; p.ammo[p.primary][1] = WEAPONS[p.primary].reserve; }
    else if (id === 'ammo2') { p.ammo[p.pistol][1] = WEAPONS[p.pistol].reserve; }
    else if (W) {
      const cur = W.slot === 1 ? p.primary : p.pistol; if (cur === id) return false;
      if (cur) addDrop(r, cur, p.ammo[cur], p.pos, p.yaw);
      if (W.slot === 1) p.primary = id; else p.pistol = id; p.ammo[id] = [W.mag, W.reserve];
    } else return false;
    p.money -= price; return true;
  }

  // ---------------------------------------------------------------- spojení
  nsp.on('connection', socket => {
    const user = socket.data.user; let n = 0, win = now();
    const flood = lim => { const t = now(); if (t - win > 1000) { win = t; n = 0; } return ++n > lim; };
    const mine = () => rooms.get(socket.data.pin);
    const err = msg => emit(socket, { t: 'error', msg });
    emit(socket, { t: 'hello', srv: PROTOCOL });
    function enter(r, p) {
      socket.data.pin = r.pin; p.sock = socket; p.off = 0; if (!r.host || !r.p.has(r.host)) r.host = p.uid;
      if (live(p) && !p.alive && r.state === 'wait') spawn(r, p);
      emit(socket, view(r, p)); sendMe(p);
      if (p.alive) emit(socket, { t: 'round', n: r.n, mid: 1, spawns: [[p.sid, p.pos[0], p.pos[2], p.yaw]] });
      send(r);
    }
    function leave(hard) {
      const r = mine(); if (!r) return; socket.data.pin = null; const p = r.p.get(user.id);
      if (p && p.sock === socket) {
        p.sock = null; p.off = now();
        if (hard) { r.p.delete(user.id); if (p.alive) { p.alive = false; if (p.hasBomb) { p.hasBomb = false; r.bomb = { state: 'dropped', pos: p.pos.slice() }; sendBomb(r); } checkRound(r); } }
      }
      if (r.host === user.id) { const nx = [...r.p.values()].find(q => q.sock); r.host = nx ? nx.uid : null; }
      if (![...r.p.values()].some(q => q.sock)) { if (hard || !r.p.size) return drop(r); }
      send(r);
    }
    socket.on('m', m => {
      if (flood(60) || !m || typeof m !== 'object') return;
      const t = m.t; let r = mine();
      if (t === 'create') { leave(true); r = create(typeof m.map === 'string' ? m.map : 'valmont'); if (!r) return err('Herní server je teď plný, zkus to za chvíli.'); const p = newPlayer(r, user, socket); r.p.set(user.id, p); return enter(r, p); }
      if (t === 'join') {
        const pin = String(m.pin ?? '').replace(/\D/g, '').slice(0, 6), q = rooms.get(pin);
        if (!q) return emit(socket, { t: 'missing', msg: 'Místnost s tímto PINem neexistuje.' });
        if (socket.data.pin && socket.data.pin !== pin) leave(true);
        let p = q.p.get(user.id);
        if (p) { if (p.sock && p.sock !== socket) { emit(p.sock, { t: 'kicked', msg: 'Hra je otevřená v jiném okně.' }); p.sock.data.pin = null; } return enter(q, p); }
        if (q.p.size >= MAX_PEOPLE) return err('Místnost je plná.');
        p = newPlayer(q, user, socket); q.p.set(user.id, p); return enter(q, p);
      }
      if (t === 'leave') { leave(true); return emit(socket, { t: 'bye' }); }
      if (!r) return; const p = r.p.get(user.id); if (!p || p.sock !== socket) return;
      if (t === 'team' && ['att', 'def', 'spec'].includes(m.team) && m.team !== p.team) {
        if (now() - (p.teamAt || 0) < 1500) return; p.teamAt = now();
        if (p.alive) { p.alive = false; if (p.hasBomb) { p.hasBomb = false; r.bomb = { state: 'dropped', pos: p.pos.slice() }; sendBomb(r); } checkRound(r); }
        p.team = m.team; p.died = true; loadout(p, true);
        if (r.state === 'wait' && live(p)) { spawn(r, p); emit(socket, { t: 'round', n: 0, mid: 1, spawns: [[p.sid, p.pos[0], p.pos[2], p.yaw]] }); }
        sendMe(p); return send(r);
      }
      if (t === 'start' && r.host !== user.id) return err('Zápas spouští zakladatel místnosti.');
      if (t === 'start' && (r.state === 'wait' || r.state === 'over')) {
        if (!team(r, 'att').length || !team(r, 'def').length) return err('Hra potřebuje aspoň jednoho hráče v každém týmu.');
        if ([5, 8, 12].includes(m.win)) r.win = m.win; return startMatch(r);
      }
      if (t === 'chat' && typeof m.s === 'string') { if (now() - (p.chatAt || 0) < 700) return; p.chatAt = now(); return all(r, { t: 'chat', s: p.sid, msg: m.s.slice(0, 120), team: !!m.team }, null); }
      if (!p.alive) return;
      if (t === 'buy' && typeof m.id === 'string') { if (buy(r, p, m.id)) { sendMe(p); } else err('Teď to koupit nejde.'); return; }
      if (t === 'shot') return shot(r, p, m);
      if (t === 'hit') return hit(r, p, m);
      if (t === 'rl') { const id = typeof m.w === 'string' && WEAPONS[m.w] ? m.w : null, a = id && p.ammo[id]; if (!a) return; const W = WEAPONS[id], take = Math.min(W.mag - a[0], a[1]); a[0] += take; a[1] -= take; p.reloadUntil = now() + W.reload * 800; return; }
      if (t === 'nade') return nade(r, p, m);
      if (t === 'boom') return boom(r, p, m);
      if (t === 'act') return act(r, p, m);
      if (t === 'drop' && typeof m.w === 'string') {
        const W = WEAPONS[m.w]; if (!W || (m.w !== p.primary && m.w !== p.pistol)) return;
        if (W.slot === 2 && !p.primary) return;
        addDrop(r, m.w, p.ammo[m.w], p.pos, p.yaw); if (W.slot === 1) p.primary = null; else p.pistol = null; delete p.ammo[m.w]; return sendMe(p);
      }
      if (t === 'pick' && Number.isInteger(m.i)) {
        const k = r.drops.findIndex(d => d.i === m.i); if (k < 0) return; const d = r.drops[k], W = WEAPONS[d.w];
        if (Math.hypot(d.p[0] - p.pos[0], d.p[2] - p.pos[2]) > 2.6 || Math.abs(d.p[1] - p.pos[1]) > 1.8) return;
        const cur = W.slot === 1 ? p.primary : p.pistol; if (cur && !m.swap) return;
        r.drops.splice(k, 1); if (cur) { addDrop(r, cur, p.ammo[cur], p.pos, p.yaw); delete p.ammo[cur]; } else sendDrops(r);
        if (W.slot === 1) p.primary = d.w; else p.pistol = d.w; p.ammo[d.w] = d.am; return sendMe(p);
      }
    });
    // poloha 20× za s: [x, y, z, yaw, pitch, flags, zbraň, náklon]
    socket.on('p', a => {
      const r = mine(); if (!r || !Array.isArray(a) || a.length !== 8 || !a.every(num)) return; const p = r.p.get(user.id); if (!p || !p.alive || p.sock !== socket) return;
      const t = now(), dt = Math.max(0.03, (t - p.posAt) / 1000);
      let [x, y, z] = a; x = clamp(x, -52, 52); z = clamp(z, -52, 52); y = clamp(y, -1, 12);
      const moved = Math.hypot(x - p.pos[0], z - p.pos[2]);
      const frozen = r.state === 'freeze' && t - p.spawnAt > 300;
      // rychlost: nejvýš 7,5 m/s + malá rezerva na výkyvy sítě, která se doplňuje jen pomalu (rychlé „teleporty“ neprojdou)
      const over = moved - 7.5 * Math.min(dt, 1.5);
      if ((t - p.spawnAt > 1500 && over > p.slack) || (frozen && moved > 0.6)) { emit(socket, { t: 'fix', p: p.pos }); p.posAt = t; return; }
      p.slack = Math.min(2, p.slack - Math.max(0, over) + dt * 0.6);
      p.pos = [x, y, z]; p.posAt = t; p.yaw = a[3]; p.pitch = clamp(a[4], -1.6, 1.6); p.fl = a[5] | 0; p.w = clamp(a[6] | 0, 0, WIDS.length - 1); p.lean = clamp(a[7], -1, 1);
      p.hist.push([t, x, y, z]); if (p.hist.length > 14) p.hist.shift();
      if (r.bomb.state === 'dropped' && p.team === 'att' && Math.hypot(x - r.bomb.pos[0], z - r.bomb.pos[2]) < 1.1 && Math.abs(y - r.bomb.pos[1]) < 1.4) { p.hasBomb = true; r.bomb = { state: 'carried', carrier: p }; sendBomb(r); sendMe(p); }
    });
    socket.on('disconnect', () => leave(false));
  });

  // ---------------------------------------------------------------- akce
  function shot(r, p, m) {
    const id = m.w, W = WEAPONS[id]; if (!W || W.throwable || !vec(m.o) || !vec(m.d)) return;
    if (r.state === 'freeze') return;
    if (!(id === p.primary || id === p.pistol || id === 'knife')) return;
    const t = now(); if (t - (p.last[id] || 0) < W.rate * 1000 * 0.7 - 35) return;
    if (!W.melee) { const a = p.ammo[id]; if (!a || a[0] <= 0 || t < p.reloadUntil) return; a[0]--; }
    p.last[id] = t; p.lastW = id;
    if (Math.hypot(m.o[0] - p.pos[0], m.o[2] - p.pos[2]) > 2.5) return;
    const L = Math.hypot(...m.d) || 1, d = m.d.map(v => v / L);
    const s = { q: Number.isInteger(m.q) ? m.q : -1, w: id, o: m.o, d, t, hits: 0 }; p.shots.push(s); if (p.shots.length > 16) p.shots.shift();
    if (!W.melee) all(r, { t: 'shot', s: p.sid, w: id, o: m.o.map(v => +v.toFixed(2)), d: d.map(v => +v.toFixed(3)) }, p);
  }
  function hit(r, p, m) {
    const s = Number.isInteger(m.q) && p.shots.find(x => x.q === m.q); if (!s) return; const W = WEAPONS[s.w], t = now();
    if (t - s.t > 1800 || s.hits >= (W.pellets || 1)) return;
    const v = [...r.p.values()].find(q => q.sid === m.v); if (!v || !v.alive || v === p || v.team === p.team) return;
    const part = ['h', 'b', 'l'].includes(m.part) ? m.part : 'b';
    let dmg;
    if (W.melee) {
      if (Math.hypot(v.pos[0] - p.pos[0], v.pos[2] - p.pos[2]) > 2.8) return;
      dmg = m.back ? 180 : W.dmg;
    } else {
      // pro broky se tolerance zvětší podle rozptylu
      const tol = 1.15 + (W.pellets ? W.pelletSpread * Math.hypot(v.pos[0] - s.o[0], v.pos[2] - s.o[2]) * 1.5 : 0);
      if (rayGap(s.o, s.d, v, s.t) > tol) return;
      const f = clamp(num(m.f) ? m.f : 1, 0.1, 1);
      dmg = W.dmg * (part === 'h' ? W.headMul : part === 'l' ? W.legMul : 1) * f;
    }
    s.hits++; p.lastW = s.w;
    emit(p.sock, { t: 'hm', h: part === 'h' ? 1 : 0 });
    damage(r, v, dmg, p, part);
  }
  function nade(r, p, m) {
    const k = m.k === 'smoke' ? 'smoke' : 'grenade'; if (!vec(m.o) || !vec(m.v) || r.state === 'freeze') return;
    if (k === 'smoke' ? p.smokes <= 0 : p.grenades <= 0) return; if (k === 'smoke') p.smokes--; else p.grenades--;
    const i = r.nadeId++; r.nades.set(i, { i, k, o: m.o, t: now(), by: p }); if (r.nades.size > 30) r.nades.delete(r.nades.keys().next().value);
    all(r, { t: 'nade', s: p.sid, i, k, o: m.o.map(v => +v.toFixed(2)), v: m.v.map(v => clamp(+v.toFixed(2), -40, 40)) }, p);
    emit(p.sock, { t: 'nadeid', q: m.q, i }); sendMe(p);
  }
  function boom(r, p, m) {
    const g = r.nades.get(m.i); if (!g || g.by !== p || !vec(m.p)) return; r.nades.delete(m.i);
    const age = now() - g.t; if (age < 1000 || age > 5000 || Math.hypot(m.p[0] - g.o[0], m.p[2] - g.o[2]) > 45) return;
    if (g.k === 'smoke') return;
    all(r, { t: 'boom', i: g.i, p: m.p }, p);
    const ok = new Set(Array.isArray(m.v) ? m.v.filter(Number.isInteger) : []);
    for (const v of r.p.values()) {
      if (!v.alive || !ok.has(v.sid) || (v.team === p.team && v !== p)) continue;
      const dd = Math.hypot(v.pos[0] - m.p[0], v.pos[1] + 1 - m.p[1], v.pos[2] - m.p[2]); if (dd >= 11.5) continue;
      p.lastW = 'grenade'; damage(r, v, 105 * Math.pow(1 - Math.min(dd, 11) / 11, 1.4), p, 'b', m.p);
    }
  }
  function siteAt(r, pos) { const SITES = r.M.sites; for (const k of ['A', 'B']) if (Math.hypot(pos[0] - SITES[k][0], pos[2] - SITES[k][1]) < SITE_R + 0.4 && pos[1] < 1.2) return k; return null; }
  // nálož: prohlížeč posílá „držím F“ asi 6× za s, server měří čas sám
  function act(r, p, m) {
    if (r.state !== 'live') return; const t = now();
    if (!p.act || p.act.k !== m.k || t - p.act.last > 450) p.act = { k: m.k, start: t, last: t };
    p.act.last = t; const held = t - p.act.start;
    if (m.k === 'plant') {
      if (!p.hasBomb || !siteAt(r, p.pos)) { p.act = null; return; }
      if (held >= PLANT_TIME * 1000 - 120) {
        p.hasBomb = false; p.act = null; const site = siteAt(r, p.pos);
        r.bomb = { state: 'planted', pos: [+(p.pos[0] - Math.sin(p.yaw) * 0.5).toFixed(2), +p.pos[1].toFixed(2), +(p.pos[2] - Math.cos(p.yaw) * 0.5).toFixed(2)], site, until: t + BOMB_TIME * 1000, by: p };
        addMoney(p, 300); sendMe(p); sendBomb(r);
      }
    } else if (m.k === 'defuse') {
      const b = r.bomb; if (b.state !== 'planted' || p.team !== 'def' || Math.hypot(p.pos[0] - b.pos[0], p.pos[2] - b.pos[2]) > 1.9) { p.act = null; return; }
      if (b.defuser && b.defuser !== p && b.defuser.alive && b.defuser.act && t - b.defuser.act.last < 450) return;
      if (b.defuser !== p) { b.defuser = p; sendBomb(r); }
      if (held >= (p.kit ? DEFUSE_TIME / 2 : DEFUSE_TIME) * 1000 - 120) { b.state = 'defused'; b.defuser = null; addMoney(p, 300); sendMe(p); sendBomb(r); all(r, { t: 'note', msg: `${p.nick} zneškodnil nálož` }); endRound(r, 'def', 'defused'); }
    }
  }

  // ---------------------------------------------------------------- takt: snímky 20× za s, časovače
  const timer = setInterval(() => {
    const t = now();
    for (const r of [...rooms.values()]) {
      for (const [uid, p] of r.p) if (!p.sock && p.off && t - p.off > graceMs) { r.p.delete(uid); if (p.alive) { p.alive = false; if (p.hasBomb) { p.hasBomb = false; r.bomb = { state: 'dropped', pos: p.pos.slice() }; sendBomb(r); } checkRound(r); } if (r.host === uid) { const nx = [...r.p.values()].find(q => q.sock); r.host = nx ? nx.uid : null; } send(r); }
      if (!r.p.size) { drop(r); continue; }
      if (t - r.created > 6 * 3600_000) { all(r, { t: 'kicked', msg: 'Místnost byla zavřená (6 hodin).' }); drop(r); continue; }
      // stav kola
      if (r.state === 'freeze' && t >= r.t) { r.state = 'live'; r.liveAt = t; r.t = t + ROUND_TIME * 1000; all(r, { t: 'live', left: ROUND_TIME * 1000 }); }
      else if (r.state === 'live') {
        if (r.bomb.state === 'planted' && t >= r.bomb.until) {
          r.bomb.state = 'exploded'; sendBomb(r);
          const bp = r.bomb.pos; endRound(r, 'att', 'boom');
          for (const v of r.p.values()) { if (!v.alive) continue; const dd = Math.hypot(v.pos[0] - bp[0], v.pos[1] - bp[1], v.pos[2] - bp[2]); if (dd < 22) damage(r, v, 500 * Math.pow(1 - dd / 22, 1.3), null, 'b', bp); }
        } else if (t >= r.t && r.bomb.state !== 'planted') endRound(r, 'def', 'time');
        else checkRound(r);
      }
      else if (r.state === 'end' && t >= r.t) startRound(r);
      else if (r.state === 'over' && t >= r.t) { toWait(r); }
      else if (r.state === 'wait') {
        for (const p of r.p.values()) if (live(p) && !p.alive && p.sock && t >= p.respawnAt) { p.died = true; spawn(r, p); p.money = MAX_MONEY; sendMe(p); all(r, { t: 'round', n: 0, mid: 1, spawns: [[p.sid, p.pos[0], p.pos[2], p.yaw]] }); }
      }
      // rychlý snímek poloh (Int16): sid, x, y, z, yaw, pitch, flags, zbraň, náklon
      const ps = [...r.p.values()].filter(p => p.alive);
      const a = new Int16Array(1 + ps.length * 9); a[0] = (t / 10) & 0x7fff;
      ps.forEach((p, k) => { const o = 1 + k * 9; let y = p.yaw % (2 * Math.PI); if (y > Math.PI) y -= 2 * Math.PI; if (y < -Math.PI) y += 2 * Math.PI;
        a[o] = p.sid; a[o + 1] = Math.round(p.pos[0] * 50); a[o + 2] = Math.round(p.pos[1] * 50); a[o + 3] = Math.round(p.pos[2] * 50); a[o + 4] = Math.round(y * 10000); a[o + 5] = Math.round(p.pitch * 10000);
        a[o + 6] = (p.fl & 0xff) | (p.hasBomb ? 256 : 0) | (r.bomb.defuser === p ? 512 : 0); a[o + 7] = p.w; a[o + 8] = Math.round(p.lean * 100); });
      const buf = Buffer.from(a.buffer);
      for (const p of r.p.values()) if (p.sock) { p.sock.volatile.emit('s', buf); stats.out += buf.length; }
    }
  }, TICK_MS);
  return { nsp, rooms, stats, close: () => clearInterval(timer) };
}
