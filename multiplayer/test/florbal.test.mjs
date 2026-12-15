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

// prohlížeč zakladatele: počítá zápas a posílá snímky (stejně jako net.js)
function hostSim(box, set, specs) {
  const sim = createSim({ noReplay: true });
  sim.setupTeams(set.home, set.away, specs);
  sim.newMatch({ humans: [0, 1], len: set.len, diff: 0.92, intro: 0.2 });
  box.sim = sim; box.gv = []; box.gk = [];
  box.sock.on('gv', (...a) => box.gv.push(a));
  box.sock.on('gk', (...a) => box.gk.push(a));
  box.tick = setInterval(() => {
    for (let k = 0; k < 6; k++) sim.step(1 / 120);
    const buf = sim.encodeSnap();
    box.sock.emit('S', Math.round(sim.S.time * 60), buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), []);
  }, 50);
  return sim;
}
const stopHost = box => clearInterval(box.tick);

test('florbal: hostitel počítá, server přeposílá, 28 diváků, převzetí po výpadku, podepsaný výsledek', { timeout: 60000 }, async () => {
  const { mpx, url } = await start();
  const all = [];
  try {
    const A = client(url, ftok('ua', 'Anna')), B = client(url, ftok('ub', 'Bob', 'ftok'), { transports: ['polling'] });
    all.push(A, B);
    await Promise.all([A.ready, B.ready]);
    assert.equal((await until(() => A.last('hello'))).srv, 2);
    A.sock.emit('m', { t: 'create', set: { home: 0, away: 2, len: 120 } });
    const lobby = await until(() => A.last('lobby'));
    assert.match(lobby.pin, /^\d{4}$/);
    B.sock.emit('m', { t: 'join', pin: lobby.pin });
    await until(() => { const v = B.last('lobby'); return v && v.slots[1] && v.slots[1].nick === 'Bob'; });
    const specs = (() => { const s = createSim({ noReplay: true }); s.setupTeams(0, 2); return s.teams.map(t => s.teamSpec(t)); })();
    B.sock.emit('m', { t: 'start', specs });                                    // jen zakladatel smí spustit
    await wait(150);
    assert.equal(A.last('lobby').state, 'lobby');
    A.sock.emit('m', { t: 'start' });                                           // bez sestav nejde
    assert.match((await until(() => A.last('error'))).msg, /sestavy/);
    for (let k = 0; k < 28; k++) { const w = client(url, ftok('w' + k, 'Divák ' + k)); all.push(w); }
    await Promise.all(all.slice(2).map(w => w.ready));
    for (const w of all.slice(2)) w.sock.emit('m', { t: 'join', pin: lobby.pin });
    await until(() => A.last('lobby').watch.length === 28);
    A.sock.emit('m', { t: 'start', specs });
    const sa = await until(() => A.last('start'));
    assert.equal(sa.host, true); assert.equal(sa.you, 0);
    const st = await until(() => B.last('start'));
    assert.equal(st.you, 1); assert.equal(st.host, false);
    assert.equal(st.specs.length, 2); assert.equal(st.specs[0].field.length, specs[0].field.length);
    await until(() => all.slice(2).every(w => w.last('start') && w.last('start').you === -1));
    hostSim(A, sa.set, sa.specs);
    await until(() => B.snaps.length > 10);
    const s0 = B.snap();                                                        // snímek dekóduje stejný sim.js jako prohlížeč
    assert.ok(['intro', 'faceoff', 'buly', 'live'].includes(s0.phase));
    assert.equal(s0.p.size, 14);                                                // 12 hráčů + 2 rozhodčí
    assert.equal(A.snaps.length, 0, 'hostitel nedostává zpět vlastní snímky');
    // vstupy spoluhráče jdou hostiteli, tým určuje server
    B.sock.emit('v', 1, 0.5, true, 0, 1); B.sock.emit('k', 'KeyE', true); B.sock.emit('k', 'Bad', true);
    const gv = await until(() => A.gv.at(-1));
    assert.deepEqual(gv, [1, 1, 0.5, true, 0, 1]);
    await until(() => A.gk.length);
    await wait(100);
    assert.deepEqual(A.gk, [[1, 'KeyE', true]], 'neznámá klávesa se zahodí');
    // snímky od nehostitele server zahodí
    const nB = B.snaps.length, fake = new Int16Array(400); B.sock.emit('S', 1, fake.buffer, []);
    await wait(100);
    assert.ok(all[3].snaps.every(([n]) => n !== 1), 'podvržený snímek neprošel');
    // ping
    const rtt = await new Promise(r => { const t0 = Date.now(); A.sock.timeout(2000).emit('pi', t0, (e, t) => r(e ? -1 : Date.now() - t)); });
    assert.ok(rtt >= 0 && rtt < 1000);
    // výpadek hostitele: Bob převezme simulaci z posledního snímku
    stopHost(A);
    const lastN = B.snaps.at(-1)[0];
    A.sock.close();
    const take = await until(() => { const m = B.last('start'); return m && m.host ? m : null; });
    assert.equal(take.you, 1);
    assert.ok(take.adopt && take.adopt.n >= lastN - 3, 'převzetí s posledním snímkem');
    const ad = decoder.decodeSnap(new Uint8Array(take.adopt.buf));
    const simB = createSim({ noReplay: true }); simB.setupTeams(0, 2, take.specs); simB.newMatch({ humans: [0, 1], len: 120, diff: 0.92 });
    simB.adoptSnap(ad, take.adopt.n / 60, take.log);
    assert.equal(simB.S.period, ad.period); assert.deepEqual(simB.S.score, ad.score);
    // Bob teď posílá snímky, Anna se vrátí jako spoluhráč
    B.sim = simB; B.gv = []; B.gk = [];
    B.sock.on('gv', (...a) => B.gv.push(a));
    B.tick = setInterval(() => { for (let k = 0; k < 6; k++) simB.step(1 / 120); const b = simB.encodeSnap(); B.sock.emit('S', Math.round(simB.S.time * 60), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), [{ k: 'test' }]); }, 50);
    const A2 = client(url, ftok('ua', 'Anna')); all.push(A2); await A2.ready;
    A2.sock.emit('m', { t: 'join', pin: lobby.pin });
    const st2 = await until(() => A2.last('start'));
    assert.equal(st2.you, 0); assert.equal(st2.host, false);
    await until(() => B.msgs.some(m => m.t === 'peer' && m.team === 0 && m.on));
    await until(() => A2.snaps.length > 5);
    await until(() => A2.last('ev'));
    A2.sock.emit('v', -1, 0, false);
    assert.equal((await until(() => B.gv.at(-1)))[0], 0);
    // datový tok na diváka
    const W = all[5], b0 = W.bytes; await wait(2000);
    const rate = (W.bytes - b0) / 2;
    assert.ok(rate < 20000, `divák dostává ${rate} B/s`);
    // server sám počítá z přeposílaných snímků; zkrácený zápas nepodepíše
    const room = mpx.florbal.rooms.get(lobby.pin);
    assert.ok(room.v.snaps > 40);
    assert.equal(room.v.bad, 0, 'souvislé snímky');
    B.sock.emit('m', { t: 'log', log: [{ tid: 0, text: 'Gól' }] });
    B.sock.emit('m', { t: 'end' });
    const e1 = await until(() => A2.last('end'), 4000);
    assert.equal(e1.save, null); assert.match(e1.why, /celý/);
    await until(() => A2.last('lobby').state === 'lobby');
    // druhý zápas: zakládá teď Bob (Anna při výpadku přestala být zakladatelem); celé hodiny simulované počítadly → podpis
    stopHost(B);
    assert.equal(A2.last('lobby').host, 'ub');
    A2.sock.emit('m', { t: 'start', specs }); await wait(100);
    assert.equal(A2.last('lobby').state, 'lobby', 'nezakladatel nespustí');
    B.sock.emit('m', { t: 'start', specs });
    await until(() => B.msgs.filter(m => m.t === 'start' && m.host).length >= 2);
    hostSim(B, sa.set, specs);
    await until(() => mpx.florbal.rooms.get(lobby.pin).v.snaps > 5);
    const r2 = mpx.florbal.rooms.get(lobby.pin);
    stopHost(B);
    B.sim.S.period = 3; B.sim.S.score = [2, 1]; B.sim.S.phase = 'end';
    const b = B.sim.encodeSnap(); r2.v.prev = null;
    B.sock.emit('S', Math.round(B.sim.S.time * 60), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), []);
    await wait(150);
    r2.v.clock = 360; r2.v.real = 361;
    B.sock.emit('m', { t: 'end' });
    const end = await until(() => A2.msgs.filter(x => x.t === 'end').length >= 2 && A2.last('end'), 6000);
    assert.deepEqual(end.score, [2, 1]);
    const res = verifyPayload(SECRET, 'fres', end.save);
    assert.ok(res && res.players.length === 2 && res.pin === lobby.pin, end.why);
    assert.equal(verifyPayload(SECRET, 'res', end.save), null);                 // jiný druh podpisu neprojde
    console.log(`florbal: ${rate.toFixed(0)} B/s na diváka, snímek ${W.snaps.at(-1)[1].byteLength} B, relay ${mpx.florbal.stats.snaps} snímků`);
  } finally { for (const c of all) { if (c.tick) clearInterval(c.tick); c.sock.close(); } mpx.close(); mpx.http.close(); }
});

test('florbal: časová kontrola – hodiny běžící rychleji než skutečný čas se nepodepíšou', { timeout: 20000 }, async () => {
  const { mpx, url } = await start();
  const all = [];
  try {
    const A = client(url, ftok('ua', 'Anna')); all.push(A); await A.ready;
    A.sock.emit('m', { t: 'create', set: { home: 1, away: 3, len: 120 } });
    const lobby = await until(() => A.last('lobby'));
    const s = createSim({ noReplay: true }); s.setupTeams(1, 3);
    A.sock.emit('m', { t: 'start', specs: s.teams.map(t => s.teamSpec(t)) });
    await until(() => A.last('start'));
    s.newMatch({ humans: [0], len: 120, diff: 0.92, intro: 0 });
    while (s.S.phase !== 'live') s.step(1 / 120);
    // „zrychlený“ hostitel: 3 s hodin na každých 50 ms
    for (let k = 0; k < 40; k++) {
      for (let j = 0; j < 360 && s.S.phase === 'live'; j++) s.step(1 / 120);
      const b = s.encodeSnap(); A.sock.emit('S', Math.round(s.S.time * 60), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), []);
      await wait(50);
    }
    const room = mpx.florbal.rooms.get(lobby.pin);
    assert.ok(room.v.clock > room.v.real * 2, `hodiny ${room.v.clock} s, skutečnost ${room.v.real} s`);
    room.v.clock = Math.max(room.v.clock, 360);
    s.S.period = 3; const b = s.encodeSnap(); A.sock.emit('S', 99999, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), []);
    await wait(50);
    A.sock.emit('m', { t: 'end' });
    const end = await until(() => A.last('end'));
    assert.equal(end.save, null);
    assert.ok(/rychle|nesouvisl/.test(end.why), end.why);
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
  sim.setMove(0, Math.cos(p.f), -Math.sin(p.f), false);   // šipka do strany → klička hned po stisku D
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

test('florbal: společné semínko – hostitel i spoluhráč mají stejné vlastnosti hráčů (předpověď pohybu)', () => {
  const a = createSim({ noReplay: true }), b = createSim({ noReplay: true }), c = createSim({ noReplay: true });
  for (const s of [a, b]) s.setupTeams(0, 2, null, 'flb/1234/0/2');
  c.setupTeams(0, 2, null, 'flb/9999/0/2');
  a.newMatch({ humans: [0, 1], len: 120, diff: 0.92, seed: 'flb/1234/0/2' });
  b.demo(); for (const t of b.teams) t.human = true; b.seedSkills('flb/1234/0/2', true);
  const sig = s => s.teams.flatMap(t => t.roster.map(p => [p.speedF, p.scale, p.skill, p.diffF].map(v => v.toFixed(6)).join())).join('|');
  assert.equal(sig(a), sig(b));
  assert.notEqual(a.teams[0].roster.map(p => p.speedF).join(), c.teams[0].roster.map(p => p.speedF).join());
  // stejná fyzika předpovědi: hráč spoluhráče doběhne na stejné místo jako u hostitele
  const pa = a.teams[1].roster[3], pb = b.teams[1].roster[3];
  for (const p of [pa, pb]) { p.x = 0; p.z = 0; p.vx = p.vz = 0; p.f = 0; p.energy = 1; }
  for (let i = 0; i < 120; i++) { a.predictMove(pa, 5, 2, 1 / 120); b.predictMove(pb, 5, 2, 1 / 120); }
  assert.ok(Math.hypot(pa.x - pb.x, pa.z - pb.z) < 1e-9 && pa.x > 2);
});

test('florbal: zjednodušené ovládání – mezerník (střela/napadání) a D (kličky)', () => {
  const sim = createSim({ noReplay: true });
  sim.setupTeams(0, 1); sim.newMatch({ humans: [0], len: 300, diff: 0.92 });
  for (let i = 0; i < 20000 && sim.S.phase !== 'live'; i++) sim.step(1 / 120);
  const p = sim.teams[0].players.find(q => !q.goalie), o = sim.teams[1].players.find(q => !q.goalie);
  const reset = () => {
    for (const q of sim.everyone) if (q !== p && !q.goalie) { q.x = -17; q.z = q.team.id ? 8 : -8; q.vx = q.vz = 0; }
    Object.assign(p, { x: 0, z: 0, f: Math.PI / 2, vx: 0, vz: 0, deke: null, dekeCd: 0, shot: null, charge: 0, stealCd: 0 });
    sim.clearInput(0); sim.ball.owner = p; sim.ball.intended = null; sim.teams[0].ctrl = p;
  };
  const run = s => { for (let i = 0; i < s * 120; i++) sim.step(1 / 120); };
  reset(); sim.press(0, 'Space'); run(0.05); sim.release(0, 'Space'); assert.equal(p.shot?.kind, 'wrist', 'ťuknutí = rychlá střela');
  reset(); sim.press(0, 'Space'); run(0.6); sim.release(0, 'Space'); assert.equal(p.shot?.kind, 'slap', 'podržení = příklep');
  reset(); sim.press(0, 'KeyD'); run(0.05); sim.release(0, 'KeyD'); assert.equal(p.deke?.kind, 'd', 'D bez obránce = klička do strany');
  reset(); o.x = 2.2; o.z = 0; sim.press(0, 'KeyD'); sim.release(0, 'KeyD'); assert.equal(p.deke?.kind, 'n', 'D proti obránci = prostrčení');
  reset(); sim.press(0, 'KeyD'); run(0.3); assert.equal(p.deke?.kind, 'w', 'podržené D = široký dribling');
  reset(); sim.setMove(0, -1, 0, false); sim.press(0, 'KeyD'); assert.equal(p.deke?.kind, 'a', 'D + šipka dozadu = otočka');
  reset(); sim.ball.owner = o; sim.teams[0].ctrl = p; sim.press(0, 'Space'); assert.equal(sim.teams[0].in.fDown, true, 'mezerník bez míčku = napadání');
  sim.release(0, 'Space'); assert.equal(sim.teams[0].in.fDown, false); assert.equal(p.shot, null, 'po puštění se nestřílí');
});
