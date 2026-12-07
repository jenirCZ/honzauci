import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload, verifyPayload } from '../bum.mjs';
import { createSim } from '../florbal/sim.js';

const SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
const ORIGIN = 'https://honzauci.cz';
const ftok = (u, n, kind = 'ftok', ttl = 600) => signPayload(SECRET, kind, { u, n, e: Math.floor(Date.now() / 1000) + ttl });
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await wait(20); } throw new Error('timeout'); };
const decoder = createSim({ noReplay: true });

async function start() {
  const mpx = createMultiplayer({ origins: [ORIGIN], bumSecret: SECRET });
  await new Promise(r => mpx.http.listen(0, '127.0.0.1', r));
  return { mpx, url: `http://127.0.0.1:${mpx.http.address().port}` };
}
function client(url, tok, { transports = ['websocket'] } = {}) {
  const sock = connect(url + '/florbal', { auth: { token: tok }, transports, forceNew: true, reconnection: false, extraHeaders: { origin: ORIGIN } });
  const box = { sock, msgs: [], snaps: [], bytes: 0 };
  sock.on('m', m => { box.msgs.push(m); box.bytes += Buffer.byteLength(JSON.stringify(m)); });
  sock.on('s', (n, buf) => { box.snaps.push([n, buf]); box.bytes += buf.byteLength; });
  box.ready = new Promise((ok, ko) => { sock.once('connect', ok); sock.once('connect_error', ko); });
  box.last = t => [...box.msgs].reverse().find(m => m.t === t);
  box.snap = () => box.snaps.length ? decoder.decodeSnap(new Uint8Array(box.snaps.at(-1)[1])) : null;
  return box;
}

test('florbal: přihlášení jen platným tokenem florbalu', async () => {
  const { mpx, url } = await start();
  try {
    await assert.rejects(client(url, 'xxx.yyy').ready, /auth/);
    await assert.rejects(client(url, ftok('u1', 'A', 'tok')).ready, /auth/);          // token Bum Arény nestačí
    await assert.rejects(client(url, ftok('u1', 'A', 'ftok', -5)).ready, /auth/);    // prošlý
    const ok = client(url, ftok('u1', 'Anna')); await ok.ready; ok.sock.close();
  } finally { mpx.close(); mpx.http.close(); }
});

test('florbal: zápas 1 na 1, 28 diváků, vstupy, výpadek a návrat, podepsaný výsledek', { timeout: 60000 }, async () => {
  const { mpx, url } = await start();
  const all = [];
  try {
    const A = client(url, ftok('ua', 'Anna')), B = client(url, ftok('ub', 'Bob', 'ftok'), { transports: ['polling'] });
    all.push(A, B);
    await Promise.all([A.ready, B.ready]);
    A.sock.emit('m', { t: 'create', set: { home: 0, away: 2, len: 120 } });
    const lobby = await until(() => A.last('lobby'));
    assert.match(lobby.pin, /^\d{4}$/);
    B.sock.emit('m', { t: 'join', pin: lobby.pin });
    await until(() => { const v = B.last('lobby'); return v && v.slots[1] && v.slots[1].nick === 'Bob'; });
    B.sock.emit('m', { t: 'start' });                                           // jen zakladatel smí spustit
    await wait(150);
    assert.equal(A.last('lobby').state, 'lobby');
    for (let k = 0; k < 28; k++) { const w = client(url, ftok('w' + k, 'Divák ' + k)); all.push(w); }
    await Promise.all(all.slice(2).map(w => w.ready));
    for (const w of all.slice(2)) w.sock.emit('m', { t: 'join', pin: lobby.pin });
    await until(() => A.last('lobby').watch.length === 28);
    A.sock.emit('m', { t: 'start' });
    const st = await until(() => B.last('start'));
    assert.equal(st.you, 1);
    assert.equal(st.specs.length, 2);
    await until(() => all.slice(2).every(w => w.last('start') && w.last('start').you === -1));
    await until(() => B.snaps.length > 10);
    // snímek dekóduje stejný sim.js jako prohlížeč
    const s0 = B.snap();
    assert.ok(['intro', 'faceoff', 'buly', 'live'].includes(s0.phase));
    assert.equal(s0.p.size, 14);                                                // 12 hráčů + 2 rozhodčí
    // vstup: Bob drží šipku – jeho ovládaný hráč se rozběhne
    const room = mpx.florbal.rooms.get(lobby.pin);
    room.sim.S.phase = 'live'; room.sim.S.phaseT = 0;
    const me = room.sim.teams[1].ctrl;
    assert.ok(me, 'Bob má ovládaného hráče');
    const x0 = me.x;
    for (let k = 0; k < 10; k++) { B.sock.emit('v', 1, 0, true); await wait(50); }
    assert.ok(me.manual && me.x - x0 > 1, `hráč se pohnul o ${me.x - x0}`);
    B.sock.emit('k', 'KeyE', true); B.sock.emit('k', 'Bad', true);              // neznámá klávesa se zahodí
    await wait(50);
    assert.equal(room.sim.teams[1].in.fDown, true);
    // výpadek: za Boba hraje AI, po návratu znovu on
    B.sock.close();
    await until(() => !room.sim.teams[1].human);
    const B2 = client(url, ftok('ub', 'Bob')); all.push(B2); await B2.ready;
    B2.sock.emit('m', { t: 'join', pin: lobby.pin });
    const st2 = await until(() => B2.last('start'));
    assert.equal(st2.you, 1);
    assert.ok(room.sim.teams[1].human);
    // datový tok na diváka
    const W = all[5], b0 = W.bytes; await wait(2000);
    const rate = (W.bytes - b0) / 2;
    assert.ok(rate < 20000, `divák dostává ${rate} B/s`);
    // konec zápasu → podepsaný výsledek
    room.sim.S.period = 3; room.sim.S.clock = 0.05; room.sim.S.score = [2, 1]; room.sim.S.phase = 'live';
    const end = await until(() => A.last('end'), 6000);
    assert.deepEqual(end.score, [2, 1]);
    const res = verifyPayload(SECRET, 'fres', end.save);
    assert.ok(res && res.players.length === 2 && res.pin === lobby.pin);
    assert.equal(verifyPayload(SECRET, 'res', end.save), null);                 // jiný druh podpisu neprojde
    await until(() => A.last('lobby').state === 'lobby');
    console.log(`florbal: ${rate.toFixed(0)} B/s na diváka, snímek ${B2.snaps.at(-1)[1].byteLength} B`);
  } finally { for (const c of all) c.sock.close(); mpx.close(); mpx.http.close(); }
});

test('florbal: kličky A/S/D/W – lidský hráč s míčkem, stav kličky ve snímku', () => {
  const sim = createSim({ noReplay: true });
  sim.setupTeams(0, 1); sim.newMatch({ humans: [0], len: 300, diff: 0.92 });
  let p = null;
  for (let i = 0; i < 120 * 120 && !p; i++) {
    sim.step(1 / 120);
    const o = sim.ball.owner;
    if (sim.S.phase === 'live' && o && o.team.id === 0 && !o.goalie && !o.shot && o.dekeCd <= 0) { sim.teams[0].ctrl = o; p = o; }
  }
  assert.ok(p, 'domácí hráč získal míček');
  sim.setMove(0, 1, 0, false);
  sim.press(0, 'KeyD');
  assert.equal(p.deke?.kind, 'd');
  sim.step(1 / 120);
  const o = sim.decodeSnap(sim.encodeSnap());
  const v = o.p.get(sim.keyOf(p)).dk;
  assert.equal(Math.floor(Math.abs(v) / 1000), 1, 'druh kličky ve snímku');
  assert.deepEqual(Object.keys(sim.dekeOf(v)).sort(), ['dur', 'kind', 'side', 't', 'view']);
  for (let i = 0; i < 120; i++) sim.step(1 / 120);
  assert.equal(p.deke, null, 'klička po chvíli skončí');
  sim.press(0, 'KeyA');   // cooldown nebo ztráta míčku – nesmí spadnout
});

test('florbal: prostrčení (W) – míček projede obránci, útočník ho oběhne a sebere', () => {
  let won = 0, sent = 0, started = 0;
  for (let n = 0; n < 40; n++) {
    const sim = createSim({ noReplay: true });
    sim.setupTeams(0, 1); sim.newMatch({ humans: [0], len: 300, diff: 1, training: { att: 1, def: 1 } });
    for (let i = 0; i < 120 * 6 && sim.S.phase !== 'live'; i++) sim.step(1 / 120);
    const A = sim.teams[0], D = sim.teams[1], p = A.players.find(q => !q.goalie), d = D.players.find(q => !q.goalie), dir = A.dir;
    p.x = 0; p.z = 0; p.vx = 5 * dir; p.vz = 0; p.f = Math.atan2(dir, 0);
    d.x = 2.6 * dir; d.z = 0.1; d.vx = -1.5 * dir; d.vz = 0; d.f = Math.atan2(-dir, 0);
    sim.ball.owner = p; sim.ball.last = p; A.ctrl = p; p.dekeCd = 0; d.noPick = 0;
    sim.setMove(0, dir, 0, false); sim.step(1 / 120);
    sim.press(0, 'KeyW');
    if (p.deke?.kind !== 'n') continue;                 // míček mezitím vypíchnut / klička na cooldownu
    started++;
    let loose = false;
    for (let i = 0; i < 240; i++) { sim.step(1 / 120); if (!sim.ball.owner) loose = true; }
    if (loose) sent++;
    assert.equal(p.deke, null, 'klička skončí');
    if (sim.ball.owner === p && (p.x - d.x) * dir > 0) won++;
  }
  assert.ok(started > 34, `prostrčení se spustilo ${started}/40`);
  assert.ok(sent > 30, `míček opustí čepel ${sent}/40`);
  assert.ok(won > 22 && won < 40, `úspěšnost prostrčení ${won}/40`);
});

test('florbal: široký dribling (S) – míček jde daleko vlevo i vpravo a zůstává hráči', () => {
  const sim = createSim({ noReplay: true });
  sim.setupTeams(0, 1); sim.newMatch({ humans: [0], len: 300, diff: 1, training: { att: 1, def: 0 } });
  for (let i = 0; i < 120 * 6 && sim.S.phase !== 'live'; i++) sim.step(1 / 120);
  const A = sim.teams[0], p = A.players.find(q => !q.goalie);
  p.x = -6 * A.dir; p.z = 0; p.vx = 3 * A.dir; p.vz = 0; p.f = Math.atan2(A.dir, 0);
  sim.ball.owner = p; sim.ball.last = p; A.ctrl = p; p.dekeCd = 0;
  sim.setMove(0, A.dir, 0, false); sim.step(1 / 120);
  sim.press(0, 'KeyS');
  assert.equal(p.deke?.kind, 'w');
  const v = sim.decodeSnap(sim.encodeSnap()).p.get(sim.keyOf(p)).dk;
  assert.equal(Math.floor(Math.abs(v) / 1000), 4, 'druh kličky ve snímku');
  let lo = 9, hi = -9;
  for (let i = 0; i < 160; i++) { sim.step(1 / 120); if (p.deke) { lo = Math.min(lo, p.bx); hi = Math.max(hi, p.bx); } }
  assert.ok(hi - lo > 0.9, `šířka driblingu ${(hi - lo).toFixed(2)} m`);
  assert.equal(sim.ball.owner, p, 'míček zůstal hráči');
  assert.equal(p.deke, null, 'dribling skončil');
});

test('florbal: míření šipkami a rychlá střela (C), zákrok brankáře ve snímku', () => {
  const sim = createSim({ noReplay: true });
  sim.setupTeams(0, 1); sim.newMatch({ humans: [0], len: 300, diff: 1, training: { att: 1, def: 0 } });
  for (let i = 0; i < 120 * 6 && sim.S.phase !== 'live'; i++) sim.step(1 / 120);
  const A = sim.teams[0], p = A.ctrl, dir = A.dir;
  p.x = dir * 9; p.z = 0; p.vx = p.vz = 0; p.f = Math.atan2(dir, 0); sim.ball.owner = p;
  sim.setMove(0, 0, 0, false, -1, 1); sim.step(1 / 120);
  sim.press(0, 'KeyC');
  assert.equal(p.shot?.kind, 'wrist');
  assert.ok(Math.abs(p.shot.aimZ) > 0.5 && p.shot.aimH > 0.9, 'horní roh');
  assert.equal(Math.sign(p.shot.aimZ), -dir, 'levá tyč z pohledu střelce');
  sim.setMove(0, 0, 0, false, 0, 0); sim.step(1 / 120);
  assert.ok(p.shot.aimH < 0.1, 'bez šipek mezi nohy');
  const g = sim.teams[1].players[0]; g.dive = -0.5; g.svK = 2;
  const v = sim.decodeSnap(sim.encodeSnap()).p.get(sim.keyOf(g)).dive;
  const [d, k] = sim.diveOf(v);
  assert.equal(k, 2); assert.ok(Math.abs(d + 0.5) < 0.01);
});
