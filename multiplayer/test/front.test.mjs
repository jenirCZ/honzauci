import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io as connect } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload, verifyPayload } from '../bum.mjs';
import { SITES } from '../front/mapdata.js';

const SECRET = 'test-secret-test-secret-test-secret!', wait = ms => new Promise(r => setTimeout(r, ms));
async function boot(t) {
  const srv = createMultiplayer({ origins: ['http://localhost:1'], bumSecret: SECRET }); srv.http.listen(0); await once(srv.http, 'listening');
  const url = `http://localhost:${srv.http.address().port}/front`, socks = []; t.after(() => { socks.forEach(s => s.close()); srv.close(); });
  const join = async (u, n, kind = 'frtok', transports = ['websocket']) => {
    const s = connect(url, { transports, forceNew: true, reconnection: false, extraHeaders: { Origin: 'http://localhost:1' }, auth: { token: signPayload(SECRET, kind, { u, n, e: Math.floor(Date.now() / 1000) + 60 }) } });
    socks.push(s); s.log = []; s.snaps = 0; s.on('m', m => s.log.push(m)); s.on('s', b => { s.snaps++; s.lastSnap = new Int16Array(new Uint8Array(b).buffer); });
    await new Promise((ok, no) => { s.once('connect', ok); s.once('connect_error', no); });
    s.until = async (f, ms = 3000) => { for (let i = 0; i < ms / 10; i++) { const m = s.log.findLast(f); if (m) return m; await wait(10); } throw Error('nedorazilo: ' + JSON.stringify(s.log.slice(-3)).slice(0, 400)); };
    s.say = (t, o = {}) => s.emit('m', { t, ...o }); return s;
  };
  return { srv, join };
}
const P = s => s.log.findLast(m => m.t === 'me');

test('frontline: místnost, týmy, rozcvička, start zápasu, kolo', async t => {
  const { srv, join } = await boot(t), a = await join('f_a', 'Anna'), b = await join('f_b', 'Bob');
  a.say('create'); const room = await a.until(m => m.t === 'room'); assert.equal(room.state, 'wait');
  b.say('join', { pin: room.pin }); const rb = await b.until(m => m.t === 'room' && m.p.length === 2);
  const teams = rb.p.map(p => p.team).sort(); assert.deepEqual(teams, ['att', 'def']);
  assert.equal(P(a).money, 16000);                                            // rozcvička: peníze na zkoušení zbraní
  b.say('start'); await b.until(m => m.t === 'error');                         // startuje jen zakladatel
  a.say('start', { win: 5 }); const r1 = await a.until(m => m.t === 'round' && m.n === 1); assert.equal(r1.spawns.length, 2);
  const R = srv.front.rooms.get(room.pin); assert.equal(R.state, 'freeze'); assert.equal(R.win, 5); assert.equal(P(a).money, 800);
  // nákup v nákupní zóně
  const ma = R.p.get('f_a'); a.emit('p', [ma.pos[0], 0, ma.pos[2], 0, 0, 0, 0, 0]); await wait(30);
  a.say('buy', { id: 'vest' }); await a.until(m => m.t === 'me' && m.money === 150 && m.armor === 100);
  a.say('buy', { id: 'springfield' }); await a.until(m => m.t === 'error');      // nedostatek peněz
  // poloha: teleport se odmítne
  await wait(400); a.emit('p', [ma.pos[0] + 30, 0, ma.pos[2], 0, 0, 0, 0, 0]); await a.until(m => m.t === 'fix');
  // rychlý pohyb po malých krocích (30 m/s) se taky zastaví
  R.state = 'wait'; ma.spawnAt = 0; let fixes = 0; a.log.length = 0;
  for (let i = 1; i <= 12; i++) { a.emit('p', [ma.pos[0] + 1.5, 0, ma.pos[2], 0, 0, 0, 0, 0]); await wait(50); }
  fixes = a.log.filter(m => m.t === 'fix').length; assert.ok(fixes >= 4, 'fix ' + fixes); R.state = 'freeze';
  // binární snímek
  await wait(120); assert.ok(a.snaps > 2); assert.equal((a.lastSnap.length - 1) % 9, 0);
});

test('frontline: zásah se ověřuje paprskem, smrt, konec kola, podepsaný výsledek', async t => {
  const { srv, join } = await boot(t), a = await join('f_a', 'Anna'), b = await join('f_b', 'Bob');
  a.say('create'); const { pin } = await a.until(m => m.t === 'room'); b.say('join', { pin }); await b.until(m => m.t === 'room' && m.p.length === 2);
  a.say('start', { win: 5 }); await a.until(m => m.t === 'round' && m.n === 1);
  const R = srv.front.rooms.get(pin); R.t = Date.now(); await a.until(m => m.t === 'live');
  const A = R.p.get('f_a'), B = R.p.get('f_b'), sa = A, sb = B;
  // postavit hráče 10 m od sebe
  for (const [s, p, x] of [[a, sa, 0], [b, sb, 10]]) { p.spawnAt = 0; p.pos = [x, 0, 0]; p.hist = [[Date.now(), x, 0, 0]]; s.emit('p', [x, 0, 0, 0, 0, 0, 0, 0]); }
  await wait(40);
  const gun = sa.pistol, W = gun;
  // výstřel mimo cíl → zásah neplatí
  a.say('shot', { w: W, o: [0, 1.5, 0], d: [0, 0, -1], q: 1 }); await wait(20); a.say('hit', { q: 1, v: sb.sid, part: 'h', f: 1 }); await wait(40); assert.equal(sb.hp, 100);
  // přesný výstřel do hlavy
  for (let q = 2; q < 8 && sb.alive; q++) { a.say('shot', { w: W, o: [0, 1.5, 0], d: [1, 0.01, 0], q }); await wait(5); a.say('hit', { q, v: sb.sid, part: 'h', f: 1 }); await wait(260); }
  assert.equal(sb.alive, false); const k = await b.until(m => m.t === 'kill'); assert.equal(k.k, sa.sid); assert.equal(k.h, 1);
  await a.until(m => m.t === 'end');
  // dohrát zápas do konce: zrychlit kola
  for (let i = 0; i < 6 && R.state !== 'over'; i++) { while (R.state === 'end') { R.t = 0; await wait(60); } if (R.state === 'freeze') { R.t = 0; await wait(80); } if (R.state === 'live') { const v = [...R.p.values()].find(p => p.team === 'def' && p.alive); if (v) { v.hp = 1; v.lastW = ''; } R.p.get(v.uid).alive = false; R.p.get(v.uid).hp = 0; await wait(80); } }
  const e = await a.until(m => m.t === 'end' && m.over, 5000); assert.equal(e.score.att, 5);
  const rm = await a.until(m => m.t === 'room' && m.save); const res = verifyPayload(SECRET, 'frres', rm.save); assert.equal(res.w, 'att'); assert.equal(res.p.length, 2);
});

test('frontline: nálož – položení, zneškodnění; cizí token; 30 hráčů a polling', async t => {
  const { srv, join } = await boot(t), a = await join('f_a', 'Anna'), b = await join('f_b', 'Bob');
  a.say('create'); const { pin } = await a.until(m => m.t === 'room'); b.say('join', { pin }); await b.until(m => m.t === 'room' && m.p.length === 2);
  a.say('start'); await a.until(m => m.t === 'round' && m.n === 1); const R = srv.front.rooms.get(pin); R.t = 0; await a.until(m => m.t === 'live');
  const att = [...R.p.values()].find(p => p.team === 'att'), def = [...R.p.values()].find(p => p.team === 'def'), sAtt = att.uid === 'f_a' ? a : b, sDef = att.uid === 'f_a' ? b : a;
  assert.equal(att.hasBomb, true);
  const [sx, sz] = SITES.A; att.pos = [sx, 0, sz];
  for (let i = 0; i < 22; i++) { sAtt.say('act', { k: 'plant' }); await wait(150); }
  const bm = await sAtt.until(m => m.t === 'bomb' && m.state === 'planted'); assert.equal(bm.site, 'A');
  def.pos = [bm.pos[0] + 0.5, 0, bm.pos[2]]; def.kit = true;
  for (let i = 0; i < 30 && R.state === 'live'; i++) { sDef.say('act', { k: 'defuse' }); await wait(150); }
  const e = await sDef.until(m => m.t === 'end'); assert.equal(e.w, 'def'); assert.equal(e.why, 'defused');
  await assert.rejects(join('f_x', 'X', 'ltok'), /auth/);
  const many = []; for (let i = 0; i < 28; i++) many.push(join('f_m' + i, 'Hráč' + i, 'frtok', i % 4 ? ['websocket'] : ['polling']));
  const S = await Promise.all(many); S.forEach(s => s.say('join', { pin }));
  await a.until(m => m.t === 'room' && m.p.length === 30, 6000);
  const before = srv.front.stats.out; await wait(1000); const perClient = (srv.front.stats.out - before) / 30;
  assert.ok(perClient < 12000, 'objem snímků ' + perClient);
});

test('frontline: mapa místnosti (Saint-Aubin) – spawny a místa podle mapy', async t => {
  const { srv, join } = await boot(t), a = await join('f_m', 'Mapa'), b = await join('f_n', 'Nina');
  a.say('create', { map: 'bocage' }); const room = await a.until(m => m.t === 'room'); assert.equal(room.map, 'bocage');
  b.say('join', { pin: room.pin }); const rb = await b.until(m => m.t === 'room' && m.p.length === 2); assert.equal(rb.map, 'bocage');
  a.say('start', { win: 5 }); const r1 = await a.until(m => m.t === 'round' && m.n === 1);
  const R = srv.front.rooms.get(room.pin), att = [...R.p.values()].find(p => p.team === 'att'), def = [...R.p.values()].find(p => p.team === 'def');
  assert.ok(att.pos[2] > 65, 'útočníci na jihu Saint-Aubin: ' + att.pos[2]); assert.ok(def.pos[2] < -60, 'obránci na severu: ' + def.pos[2]);
  // neznámá mapa -> Valmont
  const c = await join('f_o', 'Olga'); c.say('create', { map: '../../x' }); const rc = await c.until(m => m.t === 'room'); assert.equal(rc.map, 'valmont');
});
