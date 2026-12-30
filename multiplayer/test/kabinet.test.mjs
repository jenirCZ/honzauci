import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io as connect } from 'socket.io-client';
import { createMultiplayer } from '../server.mjs';
import { signPayload } from '../bum.mjs';
import { attachKabinet, Hra, zapecet, rozbal, uprav, spravne, body } from '../kabinet.mjs';

const SECRET = 'test-secret-test-secret-test-secret!', wait = ms => new Promise(r => setTimeout(r, ms)), e = () => Math.floor(Date.now() / 1000) + 60;
const Q = Array.from({ length: 3 }, (_, i) => ({ id: 'q' + i, prompt: 'Otázka ' + i, image: '', kind: 'choice', choices: ['a', 'b', 'c'], correct: [1], multi: false, answers: [], explain: 'x'.repeat(3000) }));
const hra = (o = {}) => ({ pin: '123456', gid: 'g1', title: 'Test', type: 'quiz', timer: 20, phase: 'lobby', index: -1, mode: 'manual', autoDelay: 8, questions: Q, players: {}, seq: 0, e: e(), ...o });
async function boot(t) {
  const srv = createMultiplayer({ origins: ['http://localhost:1'], bumSecret: SECRET }); srv.http.listen(0); await once(srv.http, 'listening');
  const url = `http://localhost:${srv.http.address().port}/kabinet`, S = []; t.after(() => { S.forEach(s => s.close()); srv.close(); });
  const join = async (o, kind = 'kbtok', transports = ['websocket']) => {
    const s = connect(url, { transports, forceNew: true, reconnection: false, extraHeaders: { Origin: 'http://localhost:1' }, auth: { token: signPayload(SECRET, kind, { g: 'g1', e: e(), ...o }) } }); S.push(s);
    s.log = []; s.bytes = 0; s.onAny((n, m) => { s.log.push([n, m]); s.bytes += JSON.stringify(m ?? 0).length; });
    s.until = async (f, ms = 3000) => { for (let i = 0; i < ms / 10; i++) { const m = s.log.findLast(([n, m]) => f(n, m)); if (m) return m[1]; await wait(10); } throw Error('nedorazilo ' + JSON.stringify(s.log.slice(-2)).slice(0, 400)); };
    await new Promise((ok, no) => { s.once('connect', ok); s.once('connect_error', no); }); await s.until(n => n === 'ahoj'); return s;
  };
  const nahraj = async (u, g = hra(), tajne = SECRET) => { const tok = zapecet(tajne, 'kbhra', g); let r; for (let i = 0; i < tok.length; i += 3000) r = await u.emitWithAck('hra', tok.slice(i, i + 3000), i + 3000 >= tok.length); return r; };
  const zak = (i, tr) => join({ p: 'p' + i, n: 'Žák ' + i, a: '🦊' }, 'kbtok', tr);
  return { srv, join, nahraj, zak };
}
const faze = (p, i) => (n, m) => n === 'v' && m.phase === p && (i == null || m.index === i);

test('kabinet: porovnání odpovědí a body jako v PHP', () => {
  assert.equal(uprav('  Příliš  ŽLUŤOUČKÝ kůň! '), 'prilis zlutoucky kun'); assert.equal(uprav('ñ'), '');
  assert.ok(spravne({ kind: 'text', answers: ['Praha'] }, ' praha.')); assert.ok(!spravne({ kind: 'text', answers: [] }, '!')); assert.ok(spravne({ kind: 'text', answers: [] }, 'cokoli'));
  assert.ok(spravne({ kind: 'choice', correct: [2, 0] }, [0, 2])); assert.ok(!spravne({ kind: 'choice', correct: [2, 0] }, [0]));
  assert.equal(body(0, 20000, 1), 1000); assert.equal(body(20000, 20000, 1), 500); assert.equal(body(10000, 20000, 3), 950); assert.equal(body(0, 1, 99), 1500);
  assert.equal(rozbal(SECRET, 'kbhra', zapecet(SECRET, 'kbstav', hra())), null); assert.equal(rozbal(SECRET, 'kbhra', zapecet(SECRET, 'kbhra', hra({ e: 1 }))), null);
});
test('kabinet: cizí token, podvržená hra, žák nemůže řídit hru', async t => {
  const { join, nahraj, zak, srv } = await boot(t); await assert.rejects(join({ h: 1 }, 'fqtok')); await assert.rejects(join({})); const u = await join({ h: 1 });
  assert.equal(await nahraj(u, hra(), 'jine-tajemstvi-jine-tajemstvi-jine'), false); assert.equal(await nahraj(u, hra({ gid: 'cizi' })), false); assert.equal(srv.kabinet.rooms.size, 0);
  assert.equal(await nahraj(u), true); const a = await zak(1); a.emit('cmd', { op: 'next' }); a.emit('hra', 'x', true, () => { }); await wait(150); assert.equal([...srv.kabinet.rooms.values()][0].hra.phase, 'lobby');
  u.emit('cmd', { op: 'kick', player: 'p1' }); await a.until(n => n === 'ven'); const b = await zak(1); await b.until(n => n === 'ven'); assert.equal(b.log.some(faze('lobby')), false);
});
test('kabinet: 30 žáků (WebSocket i polling) odehraje celou hru', async t => {
  const { join, nahraj, zak } = await boot(t), u = await join({ h: 1 }); await nahraj(u); const S = await Promise.all(Array.from({ length: 30 }, (_, i) => zak(i, i % 5 ? ['websocket'] : ['polling'])));
  await u.until((n, m) => n === 'v' && m.players.length === 30); await S[0].until(n => n === 'pocet');
  for (let q = 0; q < 3; q++) {
    u.emit('cmd', { op: 'next' }); const v = await Promise.all(S.map(s => s.until(faze('question', q)))); assert.ok(v.every(x => !('correct' in x.question) && !('explain' in x.question)));
    assert.equal(await S[0].emitWithAck('odp', q, [1]), 'brzy'); await wait(3050); const t0 = Date.now();
    assert.ok((await Promise.all(S.map((s, i) => s.emitWithAck('odp', q, [i % 3])))).every(x => x === null)); const r = await Promise.all(S.map(s => s.until(faze('reveal', q)))); assert.ok(Date.now() - t0 < 500);
    r.forEach((x, i) => { assert.equal(x.result.correct, i % 3 === 1); assert.deepEqual(x.question.correct, [1]); }); assert.equal(await S[0].emitWithAck('odp', q, [1]), 'pozde');
    assert.deepEqual((await u.until(faze('reveal', q))).distribution, { 0: 10, 1: 10, 2: 10 });
  }
  u.emit('cmd', { op: 'next' }); const k = await u.until(faze('end')); assert.equal(k.board.length, 30); assert.ok(k.board[0].score > 3000); assert.equal((await S[1].until(faze('end'))).board.length, 3);
  await wait(50); const st = rozbal(SECRET, 'kbstav', u.log.findLast(x => x[0] === 'stav')[1]); assert.equal(st.phase, 'end'); assert.equal(st.players.p1.correct, 3); assert.equal(st.players.p0.score, 0);
  assert.ok(S[1].bytes < 40_000, 'data na žáka ' + S[1].bytes); u.emit('cmd', { op: 'close' }); await S[2].until(n => n === 'zavreno');
});
test('kabinet: návrat žáka i učitele, obnova z uloženého stavu', async t => {
  const { srv, join, nahraj, zak } = await boot(t); let u = await join({ h: 1 }); await nahraj(u); let a = await zak(1); await zak(2);
  u.emit('cmd', { op: 'next' }); await wait(3050); await a.emitWithAck('odp', 0, [1]); a.close(); a = await zak(1); assert.equal((await a.until(faze('question'))).answered, true);
  u.close(); await wait(50); u = await join({ h: 1 }); assert.equal((await u.until(faze('question'))).answered, 1); u.emit('cmd', { op: 'reveal' }); await u.until(faze('reveal')); u.emit('cmd', { op: 'next' }); await u.until(faze('question', 1));
  const st = rozbal(SECRET, 'kbstav', u.log.findLast(x => x[0] === 'stav')[1]); assert.equal(st.phase, 'reveal'); assert.equal(st.index, 0); assert.ok(st.players.p1.score > 900);
  srv.kabinet.rooms.clear(); const w = await join({ h: 1 }); assert.equal(w.log.find(x => x[0] === 'ahoj')[1].je, false);
  const players = Object.fromEntries(Object.entries(st.players).map(([id, p]) => [id, { ...p, name: id, avatar: '🐻' }])); assert.equal(await nahraj(w, hra({ ...st, players, e: e() })), true); const v = await w.until(faze('reveal', 0)); assert.equal(v.board[0].name, 'p1'); assert.equal(v.board[0].score, st.players.p1.score);
});
test('kabinet: automatický průběh se bez učitele pozastaví', async t => {
  const S = []; const nspStub = { use() { }, on() { }, to: () => ({ emit() { } }) }; const k = attachKabinet({ of: () => nspStub }, { secret: SECRET }); t.after(() => k.close());
  const h = new Hra(hra({ phase: 'reveal', index: 0, mode: 'auto', autoDelay: 5 })); h.revealedAt = Date.now() - 6000; h.pauza = true; assert.equal(h.tik(), false); h.pauza = false; assert.equal(h.tik(), true); assert.equal(h.phase, 'question');
  h.players.set('x', { name: 'x', score: 0, streak: 0, correct: 0, on: 1 }); h.players.set('y', { name: 'y', score: 0, streak: 0, correct: 0, on: 0, off: Date.now() - 9000 }); h.startedAt = Date.now() - 10; h.odpoved('x', 1, [1]); assert.equal(h.tik(), true, 'na odpojený telefon se nečeká'); assert.deepEqual(S, []);
});
