// =====================================================================
//  FLORBAL 3D – herní logika (pravidla, fyzika, umělá inteligence)
//  Stejný soubor běží v prohlížeči (hra proti AI) i na serveru (online zápas 1 na 1, /florbal).
//  Nic nevykresluje: obraz, zvuk a nápisy dodává volající přes háčky H.
// =====================================================================
// ---------- rozměry (metry) – hřiště 40 × 20 m podle pravidel ----------
export const HX = 20, HZ = 10, CR = 3;          // polovina délky, polovina šířky, poloměr rohů
export const GOAL_X = 16.5;                     // brankové čáry 3,5 m od mantinelu
export const GHW = 0.8, GH = 1.15, GD = 0.65, GDT = 0.3; // branka 160 × 115 cm, hloubka dole / nahoře
export const BR = 0.045, GRAV = 9.81;
export const STEP = 1 / 120;

export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
export const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export function segDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
  const t = l2 ? clamp(((px - ax) * vx + (pz - az) * vz) / l2, 0, 1) : 0;
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}
export const BALL_DRAG = 0.028;   // odpor vzduchu florbalového míčku [1/m]
export const BENCH_X = [-6, 6];
export function fmtClock(s) { s = Math.max(0, Math.ceil(s)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }

// =====================================================================
//  TÝMY A HRÁČI
// =====================================================================
export const SURN = ['Novák', 'Svoboda', 'Dvořák', 'Černý', 'Procházka', 'Kučera', 'Veselý', 'Horák', 'Němec', 'Pokorný', 'Marek', 'Pospíšil',
  'Hájek', 'Král', 'Jelínek', 'Růžička', 'Beneš', 'Fiala', 'Sedláček', 'Doležal', 'Zeman', 'Kolář', 'Navrátil', 'Čermák', 'Urban', 'Vaněk'];
// týmy Vánočního florbalového turnaje Velká Bíteš (florbalbites.cz/tymy, bez náhradních týmů)
// soupisky podle webu; kde je soupiska zatím prázdná, jsou jména vymyšlená
export const TEAM_DEFS = [
  { name: 'Lopaty Velká Bíteš', short: 'LOPATY', c1: 0x0f2350, c2: '#ffffff', c3: 0x0b1a3c, sock: 0x1f4fbf, accent: '#f2c80f',
    gk: 0xf2c80f, gkText: '#0f2350', css: '#3b7bff', logo: true,
    goalie: ['Tomáš', 1], field: [['IŠI', 69], ['Mity', 7], ['Honza', 9], ['Pel', 11], ['Roman', 21], ['Martin', 23], ['Denny', 88], ['Jirka', 13]] },
  { name: 'TJ Spartak Velká Bíteš', short: 'SPARTAK', c1: 0xc8102e, c2: '#ffffff', c3: 0x1b1b1f, sock: 0xc8102e, accent: '#ffffff', gk: 0x1b1b1f, css: '#e23a4f', generated: true },
  { name: 'Divoká koza', short: 'KOZA', c1: 0x2e6b34, c2: '#ffffff', c3: 0x3b2a1a, sock: 0x2e6b34, accent: '#d9c27a', gk: 0xe86a1c, css: '#3fa34d',
    goalie: ['Káňa', 33], field: [['Koza', 18], ['Bárta', 72], ['D. Wünsch', 44], ['Vrzal', 21], ['Smutný', 37], ['Rybníček', 95], ['Jansa', 67], ['Kundela', 10], ['P. Wünsch', 29], ['Waldhans', 97]] },
  { name: 'Zoborožci Zbraslav', short: 'ZOBOROŽCI', c1: 0xf07c1b, c2: '#111111', c3: 0x111111, sock: 0x111111, accent: '#ffffff', gk: 0x2b2b2b, gkText: '#f07c1b', css: '#ff8c2b', generated: true },
  { name: 'STARÁ GARDA', short: 'GARDA', c1: 0x6b1d2a, c2: '#f5e6c8', c3: 0x2a2a2a, sock: 0x6b1d2a, accent: '#c9a227', gk: 0x3b4a5a, css: '#c0465c', veterans: true,
    goalie: ['Svoboda', null], field: [['Holík'], ['Žaloudek'], ['Klíma'], ['Karásek'], ['Pražák'], ['Večera'], ['Kincl']] },
  { name: 'FORZA Skřinářov', short: 'FORZA', c1: 0x5b2a86, c2: '#ffd200', c3: 0x1f1033, sock: 0x5b2a86, accent: '#ffd200', gk: 0x00a3e0, gkText: '#ffffff', css: '#a36ee8',
    goalie: ['D. Chadim', null], field: [['Večeřa'], ['Pejchal'], ['Jízdný'], ['Šoukal'], ['Rampír'], ['Horák'], ['P. Chadim'], ['Čížek'], ['Krejčí'], ['Motáček', 29]] },
  { name: 'Řezníci Fc', short: 'ŘEZNÍCI', c1: 0xf2f2f2, c2: '#b3121b', c3: 0x8a0f15, sock: 0xb3121b, accent: '#b3121b', gk: 0x222222, gkText: '#ffffff', css: '#e5484d',
    goalie: ['Rosecký', null], field: [['Doubek'], ['Vrzal'], ['Rašovský'], ['P. Karmazin'], ['Škoda'], ['Osoba'], ['Hlavínek'], ['Drlíček'], ['L. Karmazín']] },
  { name: 'FC Real Meziříčko', short: 'MEZIŘÍČKO', c1: 0x0f8b8d, c2: '#ffffff', c3: 0x0b3c49, sock: 0x0f8b8d, accent: '#f4d35e', gk: 0xf4d35e, gkText: '#0b3c49', css: '#22b8bb', generated: true },
];
const NOSOUND = { hit() {}, cheer() {}, board() {}, post() {}, whistle() {}, horn() {} };
const newInput = () => ({ mv: [0, 0], aim: [0, 0], sprint: false, space: false, charging: false, chargeT: 0, fDown: false, fT: 0, fKey: '', dDown: false, dT: 0 });

export function createSim(H = {}) {
const sound = H.sound || NOSOUND;
const addFeed = (text, color, tid) => { if (H.feed) H.feed(text, color, tid); };
const showBanner = (big, sub, color, tid) => { if (H.banner) H.banner(big, sub, color, tid); };
const updateScoreUI = () => { if (H.score) H.score(); };
const teams = [];
const isH = tid => S.mode === 'play' && !!(teams[tid] && teams[tid].human);
let PID = 0;
// online zápas: vlastnosti hráčů (výška, rychlost, forma) se losují ze společného semínka (PIN zápasu),
// takže je mají hostitel i spoluhráč stejné – spoluhráč pak může přesně předpovídat pohyb svého hráče
const hashStr = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
const seededRng = seed => { let a = hashStr(String(seed)); return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
let attrRng = null;
const ar = (a, b) => attrRng ? a + (b - a) * attrRng() : rand(a, b);
class Player {
  constructor(team, role, goalie, num, name, noStick = false) {
    this.id = PID++; this.team = team; this.role = role; this.goalie = goalie; this.num = num; this.name = name;
    this.x = 0; this.z = 0; this.vx = 0; this.vz = 0; this.f = 0;
    this.tx = 0; this.tz = 0; this.urg = 0; this.manual = false; this.mvx = 0; this.mvz = 0;
    this.skill = 1; this.noPick = 0; this.stealCd = 0; this.carry = 0; this.anim = Math.random() * 6; this.swing = 0; this.charge = 0;
    this.dive = 0; this.svK = 0; this.down = 0; this.hold = 0; this.celebrate = 0; this.goals = 0; this.assists = 0; this.energy = 1; this.subbing = false;
    this.drib = Math.random() * 6; this.bx = -0.24; this.bz = 0.62; this.shot = null; this.rOwn = 0;
    this.block = 0; this.blockCd = 0; this.poke = 0; this.tw = 0; this.oneT = 0;
    this.deke = null; this.dekeCd = 0; this.faked = 0; this.alx = 0;
    this.scale = ar(0.93, 1.07);
    this.m = H.mesh ? H.mesh(team, num, goalie, noStick, name, this.scale) : null;
    // každý hráč jinak rychlý (veteráni o něco pomalejší, vyšší hráči mírně rychlejší)
    this.speedF = ar(0.94, 1.06) * (team.veterans ? 0.92 : 1) * (0.9 + 0.1 * this.scale);
  }
  // reálné tempo: běžný běh ~5–6 m/s (18–22 km/h), sprint hráče s míčkem i bez ~7–7,5 m/s (≈ 26 km/h), unavený hráč zpomalí
  get maxSpeed() { return (this.goalie ? 3.8 : 5.7) * (this.block > 0 ? 0.3 : 1) * this.speedF * (this.diffF || 1) * (0.88 + 0.12 * this.skill) * (this.goalie ? 1 : 0.76 + 0.24 * this.energy); }
  local(lx, lz) { const c = Math.cos(this.f), s = Math.sin(this.f); return [this.x + lx * c + lz * s, this.z - lx * s + lz * c]; }
  stick() { return this.local(this.bx, this.bz + 0.03); }
}
// spec = hotová soupiska ze serveru (stejná jména a čísla u obou hráčů)
function buildTeam(def, id, spec) {
  const t = { ...def, id, dir: id ? -1 : 1, human: false, ctrl: null, in: newInput(), passTarget: null, aimDir: null, aimT: 0, switchT: 0, autoSub: true };
  const usedNums = new Set([...(def.field || []).map(f => f[1]), def.goalie && def.goalie[1]].filter(Boolean));
  const freeNum = () => { let n; do n = 2 + (Math.random() * 97 | 0); while (usedNums.has(n)); usedNums.add(n); return n; };
  let gk = def.goalie, field = def.field;
  if (spec) { gk = spec.goalie; field = spec.field; }
  else if (def.generated) {
    const used = new Set(), pick = () => { let s; do s = SURN[Math.random() * SURN.length | 0]; while (used.has(s)); used.add(s); return s; };
    gk = [pick(), 1]; usedNums.add(1); field = Array.from({ length: 8 }, () => [pick()]);
  }
  let gkNum = gk[1]; if (gkNum == null) { gkNum = usedNums.has(1) ? freeNum() : 1; usedNums.add(gkNum); }
  t.roster = [new Player(t, -1, true, gkNum, gk[0]), ...field.map(([n, num], i) => new Player(t, i < 5 ? i : -1, false, num ?? freeNum(), n))];
  t.players = t.roster.slice(0, 6); t.bench = t.roster.slice(6);
  t.roster.forEach((p, i) => p.home = i);
  t.coach = H.coach ? H.coach(t, BENCH_X[id]) : null;
  return t;
}
function setupTeams(hi, ai, specs, seed) {
  if (H.teamsOut) H.teamsOut(teams);
  teams.length = 0;
  attrRng = seed ? seededRng(seed + '/attr') : null;
  try { teams.push(buildTeam(TEAM_DEFS[hi], 0, specs && specs[0]), buildTeam(TEAM_DEFS[ai], 1, specs && specs[1])); } finally { attrRng = null; }
  for (const t of teams) seatBench(t);
  rebuildLists();
  if (H.teamsIn) H.teamsIn(teams);
}
const teamSpec = t => ({ goalie: [t.roster[0].name, t.roster[0].num], field: t.roster.slice(1).map(p => [p.name, p.num]) });
const allPlayers = [];

// ---------- rozhodčí ----------
const refTeam = { id: 2, short: 'ROZ', c1: 0x1c1c1c, c2: '#f5f5f5', c3: 0x111111, gk: 0x1c1c1c, css: '#ffffff', dir: 1 };
const refs = [new Player(refTeam, -2, false, '', 'Rozhodčí 1', true), new Player(refTeam, -2, false, '', 'Rozhodčí 2', true)];
refs[0].x = -5; refs[0].z = -8.6; refs[1].x = 5; refs[1].z = 8.6; refs.forEach((r, i) => r.home = i);
const everyone = [];
function rebuildLists() {
  allPlayers.length = 0; for (const t of teams) allPlayers.push(...t.players);
  everyone.length = 0; everyone.push(...allPlayers, ...refs);
}
rebuildLists();
// hráči na střídačce sedí
function seatBench(t) {
  t.bench.forEach((p, i) => {
    p.x = BENCH_X[t.id] - 3 + i * 1.5; p.z = 11.7; p.vx = p.vz = 0; p.f = Math.PI; p.subbing = false; p.charge = 0; p.celebrate = 0;
    if (H.seat) H.seat(p, i);
  });
}
// ---------- střídání ----------
function freshest(t) { return t.bench.reduce((a, b) => (!a || b.energy > a.energy ? b : a), null); }
function callSub(t, p) {
  if (!p || p.goalie || p.subbing || !t.bench.length) return;
  p.subbing = true; t.subCd = 2.5;
  if (t.ctrl === p) switchToNearest(t, p);
  if (S.phase !== 'live') doSwap(t, p);
}
function doSwap(t, out) {
  const inn = t.nextIn && t.bench.includes(t.nextIn) ? t.nextIn : freshest(t); t.nextIn = null;
  if (!inn) { out.subbing = false; return; }
  t.players[t.players.indexOf(out)] = inn; t.bench[t.bench.indexOf(inn)] = out;
  inn.role = out.role; out.role = -1; out.subbing = false; inn.subbing = false;
  inn.x = BENCH_X[t.id] - 2; inn.z = 9.3; inn.vx = 0; inn.vz = -2; inn.f = Math.PI; inn.noPick = 0; inn.stealCd = 0;
  if (H.stick) H.stick(inn, true);
  seatBench(t); rebuildLists();
  if (t.chaser === out) t.chaser = null; if (ball.intended === out) ball.intended = null; if (ball.owner === out) ball.owner = null;
  if (t.ctrl === out) t.ctrl = inn;
  addFeed(`🔄 ${t.short}: ${inn.name} za ${out.name}`, t.css);
}
function updateSubs(dt) {
  for (const t of teams) {
    for (const p of t.players) if (!p.goalie) { const sp = Math.hypot(p.vx, p.vz); p.energy = Math.max(0, p.energy - dt * (0.0055 + 0.013 * (sp / 6) ** 2)); }
    for (const p of t.bench) p.energy = Math.min(1, p.energy + dt * 0.035);
    for (const p of t.players) if (p.subbing && Math.hypot(p.x - (BENCH_X[t.id] + 2.2), p.z - 9.4) < 0.9) { doSwap(t, p); break; }
    t.subCd = (t.subCd || 0) - dt;
    const human = isH(t.id);
    if ((human && t.autoSub === false) || t.subCd > 0 || t.players.some(p => p.subbing)) continue;
    t.subCd = 0.5;
    const fresh = freshest(t);
    const tired = t.players.filter(p => !p.goalie && p !== ball.owner && p !== t.chaser && p !== t.ctrl).sort((a, b) => a.energy - b.energy)[0];
    const danger = Math.abs(ball.x + t.dir * GOAL_X) < 12;
    const ours = ball.owner && ball.owner.team === t;
    if (fresh && tired && tired.energy < 0.45 && fresh.energy > tired.energy + 0.3 && (!danger || ours || tired.energy < 0.25)) callSub(t, tired);
  }
}
function lineChangeAtStop() { // po gólu / mezi třetinami se střídá v klidu
  for (const t of teams) for (let n = 0; n < 3; n++) {
    const fresh = freshest(t), tired = t.players.filter(p => !p.goalie).sort((a, b) => a.energy - b.energy)[0];
    if (fresh && tired && tired.energy < 0.65 && fresh.energy > tired.energy + 0.2) doSwap(t, tired); else break;
  }
}
setupTeams(0, 2);
function refsAI() {
  refs[0].tx = clamp(ball.x - 5, -15, 12); refs[0].tz = -8.7;
  refs[1].tx = clamp(ball.x + 5, -12, 15); refs[1].tz = 8.7;
  for (const r of refs) { r.manual = false; r.urg = Math.abs(r.tx - r.x) > 4 ? 0.8 : 0.45; }
}
const ball = {
  x: 0, z: 0, y: BR, vx: 0, vz: 0, vy: 0, px: 0, pz: 0, py: 0, speed: 0,
  owner: null, last: null, prev: null, intended: null, checked: new Set(), tried: new Set(), inGoal: 0, shot: false,
};
const S = {
  mode: 'menu', phase: 'faceoff', phaseT: 1.5, time: 0, period: 1, periodLen: 300, clock: 300, speed: 1, paused: false,
  human: -1, camMode: 0, diff: 1, score: [0, 0], shots: [0, 0], saves: [0, 0], poss: [0, 0], log: [],
};
function att(team, x, z) { return [x * team.dir, z * team.dir]; }
function fromAtt(team, ax, az) { return [ax * team.dir, az * team.dir]; }

function setOwner(p) {
  if (ball.owner === p) return;
  if (ball.last && ball.last !== p) ball.prev = ball.last;
  const prevTeam = ball.last ? ball.last.team : null;
  ball.owner = p; ball.last = p; ball.intended = null; ball.inGoal = 0; ball.shot = false; p.carry = 0;
  ball.checked.clear();
  if (S.mode === 'play') {
    if (isH(p.team.id) && !p.goalie) p.team.ctrl = p;
    if (prevTeam && prevTeam !== p.team && isH(prevTeam.id)) switchToNearest(prevTeam);
  }
  if (p.oneT > 0 && !p.goalie && S.phase === 'live') {                   // z první!
    const wr = p.oneTC; p.oneT = 0; p.oneTC = false; p.charge = 0; p.shot = null;
    const A = shotAim(p, wr ? 0.5 : 0.45); shoot(p, wr ? 0.74 : 0.88, A.z, A.h); p.swing = 1;   // C = rychlá zápěstím (slabší, ale bez nápřahu)
    addFeed(wr ? `⚡ ${p.name} rychlá z první!` : `💥 ${p.name} z první!`, p.team.css);
  }
}
function release(p, vx, vz, vy) {
  const [sx, sz] = p.goalie ? (p.handW ? [p.handW.x, p.handW.z] : p.local(0, 0.45)) : p.stick();
  ball.owner = null; ball.x = sx; ball.z = sz; ball.y = p.goalie ? (p.handW ? clamp(p.handW.y, 0.4, 2.3) : 0.8) : BR + 0.01;
  ball.vx = vx; ball.vz = vz; ball.vy = vy; ball.last = p; p.noPick = 0.3; ball.checked.clear(); ball.checked.add(p);
}
// Q bez míčku: vždy přepne na spoluhráče nejblíž míčku (u soupeře s míčkem = nejblíž k němu);
// když už ovládáš toho nejbližšího, vezme druhého nejbližšího
function cycleSwitch(t, cur) {
  const list = t.players.filter(q => !q.goalie && !q.subbing)
    .sort((a, b) => Math.hypot(a.x - ball.x, a.z - ball.z) - Math.hypot(b.x - ball.x, b.z - ball.z));
  if (!list.length) return;
  t.ctrl = list[0] !== cur || list.length < 2 ? list[0] : list[1];
  t.switchT = 2.5;                                            // chvíli nepřepínat automaticky
}
function switchToNearest(t, exclude) {
  let best = null, bd = 1e9;
  for (const p of t.players) { if (p.goalie || p === exclude || p.subbing) continue; const d = Math.hypot(p.x - ball.x, p.z - ball.z); if (d < bd) { bd = d; best = p; } }
  if (best) t.ctrl = best;
}

// ---------- akce ----------
function shoot(p, power, aimZ, aimH) {
  const gx = p.team.dir * GOAL_X;
  const [bx, bz] = p.stick();
  const err = gauss() * 0.065 * (1.45 - 0.5 * p.skill) * (0.6 + power * 0.6) * (p === p.team.ctrl ? 0.45 : 1);
  const ang = Math.atan2(aimZ - bz, gx - bx) + err;
  const d = Math.hypot(gx - bx, aimZ - bz);
  const sp = 14 + power * 18, t = (Math.exp(BALL_DRAG * d) - 1) / (BALL_DRAG * sp), h = clamp(aimH + gauss() * 0.12, 0.05, 1.4);   // doba letu s odporem vzduchu
  const vy = clamp((h - BR + 0.5 * GRAV * t * t) / t, 0, 9);
  release(p, Math.cos(ang) * sp, Math.sin(ang) * sp, vy);
  ball.shot = true; S.shots[p.team.id]++; p.swing = 1; sound.hit(power); if (Math.abs(gx - bx) < 11) sound.cheer(0.18);
}
// střela s nápřahem: hokejka jde dozadu nahoru (nápřah), pak švih dolů přes míček a dokončení
// kind 'slap' = příklep (hokejka nahoru a švih), 'wrist' = tahák (míček si hráč stáhne čepelí za tělo a protáhne ho dopředu)
function startShot(p, power, aimZ, aimH, wind, kind = 'slap') {
  p.shot = kind === 'wrist'
    ? { kind, power, aimZ, aimH, wind: wind || 0.3, t: 0, c0: 0, down: 0.17 }
    : { kind, power, aimZ, aimH, wind, t: 0, c0: p.charge, down: 0.1 + 0.04 * power };
}
const easeIO = u => u * u * (3 - 2 * u);
function updateShot(p, dt) {
  const s = p.shot;
  if (ball.owner !== p || S.phase !== 'live') { p.shot = null; p.charge = 0; p.tw = 0; return; }
  s.t += dt;
  if (s.human && p === p.team.ctrl) { const A = shotAim(p, s.aimH); if (A.has) { s.aimZ = A.z; s.aimH = A.h; } }
  if (s.kind === 'wrist') {
    p.charge = 0;
    if (s.t < s.wind) { p.tw = easeIO(s.t / s.wind); return; }                  // stahování míčku za tělo
    const k = (s.t - s.wind) / s.down;
    if (k < 1) { p.tw = 1 - k; return; }                                          // protažení dopředu
    p.tw = 0; p.shot = null; shoot(p, s.power, s.aimZ, s.aimH); p.swing = 0.45; return;
  }
  if (s.t < s.wind) { p.charge = Math.max(p.charge, (0.3 + 0.7 * s.power) * Math.sin(s.t / s.wind * Math.PI / 2)); s.c0 = p.charge; return; }
  const k = (s.t - s.wind) / s.down;
  if (k < 1) { p.charge = s.c0 * (1 - k * k); return; }
  p.charge = 0; p.shot = null; shoot(p, s.power, s.aimZ, s.aimH);
}
function pass(p, r) {
  const [bx, bz] = p.goalie ? (p.handW ? [p.handW.x, p.handW.z] : p.local(0, 0.45)) : p.stick();
  let d = Math.hypot(r.x - bx, r.z - bz);
  const sp = clamp(7 + d * 1.1, 9, p.goalie ? 15 : 21), t = d / sp;
  const tx = clamp(r.x + r.vx * t * 0.8, -19, 19), tz = clamp(r.z + r.vz * t * 0.8, -9.3, 9.3);
  d = Math.hypot(tx - bx, tz - bz) || 1;
  release(p, (tx - bx) / d * sp, (tz - bz) / d * sp, p.goalie ? 0.7 : 0);   // brankář hází spodem – nízko
  ball.intended = r; ball.tried.clear(); p.swing = 0.6; sound.hit(0.3);
}
function bestPass(p, pref) {
  const opp = teams[1 - p.team.id]; let best = null, bs = -1e9;
  for (const t of p.team.players) {
    if (t === p || t.goalie || t.subbing) continue;
    const dx = t.x - p.x, dz = t.z - p.z, L = Math.hypot(dx, dz); if (L < 2.5 || L > 25) continue;
    let open = 9; for (const o of opp.players) open = Math.min(open, segDist(o.x, o.z, p.x, p.z, t.x, t.z));
    let sc;
    if (pref) sc = ((dx * pref[0] + dz * pref[1]) / L) * 3 - L * 0.05 + Math.min(open, 2) * 0.4;
    else {
      if (open < 0.9) continue;
      const fwd = (t.x - p.x) * p.team.dir;
      sc = Math.min(open, 3) * 0.8 + fwd * 0.18 - L * 0.04 + (t.x * p.team.dir > 9 ? 1.2 : 0) + Math.random() * 0.6;
    }
    if (sc > bs) { bs = sc; best = t; }
  }
  return best;
}
// vypíchnutí hráčem: hokejka vyrazí k míčku; čím blíž, tím větší šance míček sebrat
function pokeCheck(p) {
  if (p.stealCd > 0 || p.block > 0) return;
  p.stealCd = 0.45; p.poke = 0.3;
  const [sx, sz] = p.stick(), d = Math.hypot(sx - ball.x, sz - ball.z), dp = Math.hypot(p.x - ball.x, p.z - ball.z);
  const c = ball.owner;
  if (!c && dp < 1.5 && ball.y < 0.4 && ball.speed < 12) { setOwner(p); sound.hit(0.15); return; }   // volný míček u hokejky
  if (!c || c.team === p.team || c.goalie || dp > 1.6) return;
  // zezadu se vypichuje hůř (a reálně hrozí faul)
  const behind = Math.cos(c.f) * (p.z - c.z) + Math.sin(c.f) * (p.x - c.x) < -0.3;
  const chance = clamp(0.95 - d * 0.35, 0.3, 0.88) * (behind ? 0.6 : 1) * (c.shot ? 1.15 : 1) * (0.9 + 0.1 * p.skill / c.skill) * dekeGuard(c);
  if (Math.random() < chance) { steal(p, 0.7); addFeed(`🏑 ${p.name} vypíchl míček`, p.team.css); }
  else { p.swing = 0.4; sound.hit(0.1); }
}
function steal(d, keep = 0.55) {
  const c = ball.owner; if (!c || c.goalie) return;
  c.noPick = 0.45; d.stealCd = 0.6; d.swing = 0.5; sound.hit(0.2);
  if (Math.random() < keep) { setOwner(d); }
  else { release(c, rand(-3, 3) + d.vx * 0.5, rand(-3, 3) + d.vz * 0.5, 0); ball.last = d; }
}

// ---------- kličky a finty (A = otočka, S = široký dribling, D = klička do strany, W = prostrčení) ----------
const DEKE = { d: 0.5, a: 0.72, n: 1.3, w: 1.25 };
const NUT_U = 0.14;                                               // prostrčení: v této části kličky čepel pošle míček
const DEKE_I = { d: 1, a: 2, n: 3, w: 4 }, DEKE_K = ['', 'd', 'a', 'n', 'w'];
// široký dribling: míček zleva doprava a zpět (u = podíl kličky, x = boční poloha čepele; + = levá strana hráče)
const WIDE_U = [0, 0.17, 0.38, 0.58, 0.84, 1], WIDE_FAKE = [0.17, 0.38, 0.58];
function wideX(u, sd) {
  const X = [-0.2, -sd * 0.6 - 0.15, sd * 0.55 - 0.15, -sd * 0.6 - 0.15, sd * 0.58 - 0.12, -0.2];
  let i = 0; while (i < 4 && u > WIDE_U[i + 1]) i++;
  const k = clamp((u - WIDE_U[i]) / (WIDE_U[i + 1] - WIDE_U[i]), 0, 1);
  return lerp(X[i], X[i + 1], easeIO(k));
}
// strana = +1 vlevo (bekhend), -1 vpravo (forhend); bez volby uhne od nejbližšího obránce
function nearestOpp(p, maxD = 4) {
  let best = null, bd = maxD;
  for (const o of teams[1 - p.team.id].players) { if (o.goalie || o.subbing) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < bd) { bd = d; best = o; } }
  return best;
}
const latOf = (p, x, z) => x * Math.cos(p.f) - z * Math.sin(p.f);     // boční složka vůči hráči (+ = jeho levá)
// jedna klávesa na kličky (D): směr šipky vůči natočení hráče → dozadu otočka, do strany klička na tu stranu, jinak null (rozhodne autoDeke)
function arrowDeke(p, mv) {
  const lat = latOf(p, mv[0], mv[1]), fwd = mv[0] * Math.sin(p.f) + mv[1] * Math.cos(p.f);
  return fwd < -0.6 ? ['a', 0] : Math.abs(lat) > 0.3 ? ['d', Math.sign(lat)] : null;
}
// bez šipky do strany: obránce přímo před hráčem → prostrčení, jinak klička do strany (od obránce); ne těsně před brankou, míček by sebral brankář
function autoDeke(p) {
  const o = nearestOpp(p, 2.8);
  if (o) {
    const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) || 1, front = (dx * Math.sin(p.f) + dz * Math.cos(p.f)) / d;
    if (d > 1.25 && front > 0.6 && Math.abs(latOf(p, dx, dz)) < 0.7 && o.x * p.team.dir < GOAL_X - 4.5) return 'n';
  }
  return 'd';
}
function startDeke(p, kind, side) {
  if (ball.owner !== p || p.goalie || p.shot || p.charge > 0.04 || p.deke || p.dekeCd > 0 || S.phase !== 'live') return false;
  const o = nearestOpp(p);
  if (!side) side = o ? (latOf(p, o.x - p.x, o.z - p.z) > 0 ? -1 : 1) : (Math.random() < 0.5 ? -1 : 1);
  const dur = DEKE[kind];
  p.deke = { kind, t: 0, dur, side, f0: p.f, sx: side * Math.cos(p.f), sz: -side * Math.sin(p.f), vx: p.vx, vz: p.vz };
  if (kind === 'n') {
    // prostrčení: míček projede obránci mezi nohama (nebo těsně kolem něj) a hráč ho oběhne z druhé strany
    const fx0 = Math.sin(p.f), fz0 = Math.cos(p.f);
    if (o) { const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) || 1; if ((dx * fx0 + dz * fz0) / d > 0.3) p.deke.o = o; }
    // oběhnout po té straně, kam obránce zrovna nemíří (od jeho hokejky)
    if (p.deke.o && !side) { const [hx, hz] = p.deke.o.stick(); p.deke.side = latOf(p, hx - p.deke.o.x, hz - p.deke.o.z) > 0 ? -1 : 1; p.deke.sx = p.deke.side * Math.cos(p.f); p.deke.sz = -p.deke.side * Math.sin(p.f); }
  }
  p.dekeCd = dur + 0.75;
  // obránci před hráčem se nechají nachytat (lepší kličkař / horší obránce = častěji)
  const fx = Math.sin(p.f), fz = Math.cos(p.f);
  for (const q of teams[1 - p.team.id].players) {
    if (q.goalie || q.subbing) continue;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    if (d > (q === p.deke.o ? 4 : 3.2) || (dx * fx + dz * fz) / (d || 1) < -0.35) continue;
    const closing = -((q.vx - p.vx) * dx + (q.vz - p.vz) * dz) / (d || 1);
    const human = q.manual && q === q.team.ctrl;
    if (kind === 'w') continue;                                          // široký dribling mate obránce až při přehozech (updateDeke)
    if (kind === 'n') {
      // prostrčení: kdo stojí v cestě a jde proti (nebo stojí rozkročený), nestihne dát hokejku dolů
      if (q !== p.deke.o && d > 2.2) continue;
      const ch = clamp(0.5 + 0.3 * p.skill - 0.25 * q.skill + Math.max(0, closing) * 0.05 - Math.max(0, d - 2.6) * 0.3, 0.15, 0.85);
      if (human) { q.noPick = Math.max(q.noPick, 0.45); q.stealCd = Math.max(q.stealCd, 0.6); }
      else if (Math.random() < ch) { q.faked = 0.6; q.noPick = Math.max(q.noPick, 0.75); q.stealCd = Math.max(q.stealCd, 0.8); }
      continue;
    }
    const ch = clamp(0.55 + 0.3 * p.skill - 0.25 * q.skill, 0.25, 0.9);
    if (human || Math.random() < ch) { q.faked = kind === 'a' ? 0.4 : 0.55; q.stealCd = Math.max(q.stealCd, q.faked + 0.15); }
  }
  sound.hit(0.06);
  return true;
}
function wideFake(p) {
  const fx = Math.sin(p.f), fz = Math.cos(p.f);
  for (const q of teams[1 - p.team.id].players) {
    if (q.goalie || q.subbing || q.faked > 0) continue;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
    if (d > 2.8 || (dx * fx + dz * fz) / (d || 1) < 0) continue;
    const human = q.manual && q === q.team.ctrl;
    if (human) { q.stealCd = Math.max(q.stealCd, 0.3); continue; }
    if (Math.random() < clamp(0.3 + 0.3 * p.skill - 0.2 * q.skill, 0.15, 0.6)) { q.faked = 0.42; q.stealCd = Math.max(q.stealCd, 0.55); }
  }
  sound.hit(0.04);
}
// při kličce se míček vypichuje hůř (u otočky je schovaný za tělem)
const dekeGuard = c => !c.deke ? 1 : c.deke.kind === 'a' ? 0.12 : c.deke.kind === 'd' ? 0.35 : c.deke.kind === 'w' ? 0.4 : 0.5;
function updateDeke(p, dt) {
  const k = p.deke; if (!k || k.view) return;
  const t0 = k.t; k.t += dt;
  if (k.kind === 'w') {
    // každý přehoz míčku na druhou stranu může obránce před hráčem nachytat
    for (const fu of WIDE_FAKE) if (t0 < fu * k.dur && k.t >= fu * k.dur) wideFake(p);
  }
  if (k.kind === 'n') {
    if (!k.sent && ball.owner === p && k.t >= NUT_U * k.dur) {
      // čepel pošle míček: obránci mezi nohy (kousek za něj), bez obránce kousek dopředu
      k.sent = true;
      const [bx, bz] = p.stick(); let tx, tz;
      if (k.o) { const dx = k.o.x - p.x, dz = k.o.z - p.z, d = Math.hypot(dx, dz) || 1; tx = k.o.x + dx / d * 2.4; tz = k.o.z + dz / d * 2.4; }
      else { tx = bx + Math.sin(p.f) * 3.8; tz = bz + Math.cos(p.f) * 3.8; }
      tx = clamp(tx, -19.3, 19.3); tz = clamp(tz, -9.3, 9.3);
      const D = Math.hypot(tx - bx, tz - bz) || 1, v = clamp(Math.sqrt(4.8 * D + 5), 4, 7.8);
      release(p, (tx - bx) / D * v + p.vx * 0.3, (tz - bz) / D * v + p.vz * 0.3, 0);
      p.noPick = 0.32; p.swing = 0.45; sound.hit(0.18);
      return;
    }
    // hráč míček znovu sebral (nebo ho sebral někdo jiný) → klička končí
    const back = k.sent && ball.owner === p && k.t > NUT_U * k.dur + 0.15;
    if (back || k.t >= k.dur || (ball.owner && ball.owner !== p) || (!k.sent && ball.owner !== p) || S.phase !== 'live') p.deke = null;
    return;
  }
  if (k.t >= k.dur || ball.owner !== p || S.phase !== 'live') {
    if (k.kind === 'a') p.f = k.f0 + Math.atan2(Math.sin(p.f - k.f0), Math.cos(p.f - k.f0));
    p.deke = null;
  }
}

// =====================================================================
//  UMĚLÁ INTELIGENCE
// =====================================================================
function intercept(p) {
  const sp = p.maxSpeed * 1.1;
  for (let t = 0.1; t <= 2.0; t += 0.1) {
    let bx, bz;
    if (ball.owner) { bx = ball.x + ball.owner.vx * t * 0.6; bz = ball.z + ball.owner.vz * t * 0.6; }
    else { const f = (1 - Math.exp(-0.9 * t)) / 0.9; bx = ball.x + ball.vx * f; bz = ball.z + ball.vz * f; }
    bx = clamp(bx, -19.4, 19.4); bz = clamp(bz, -9.4, 9.4);
    if (Math.hypot(bx - p.x, bz - p.z) / sp + 0.1 <= t) return { t, x: bx, z: bz };
  }
  return { t: 2 + Math.hypot(ball.x - p.x, ball.z - p.z) / sp, x: ball.x, z: ball.z };
}

function teamAI(team, dt) {
  const opp = teams[1 - team.id];
  const fps = team.players.filter(p => !p.goalie);
  const ownGX = -team.dir * GOAL_X;
  const humanTeam = isH(team.id);
  const attacking = ball.owner ? ball.owner.team === team : (ball.last && ball.last.team === team && ball.speed > 4 && !!ball.intended);
  // kdo napadá míček
  let chaser = null, chasePt = null;
  if (!(ball.owner && (ball.owner.team === team || ball.owner.goalie)) && !ball.inGoal) {
    if (!ball.owner && ball.intended && ball.intended.team === team) { chaser = ball.intended; chasePt = intercept(chaser); }
    else {
      let bt = 1e9;
      for (const p of fps) { if (p.subbing) continue; const ic = intercept(p); const tt = ic.t - (p === team.chaser ? 0.3 : 0); if (tt < bt) { bt = tt; chaser = p; chasePt = ic; } }
    }
  }
  team.chaser = chaser;
  const [bax, baz] = att(team, ball.x, ball.z);
  // obrana: osobní krytí
  const marks = new Map();
  if (!attacking) {
    const taken = new Set();
    for (const p of fps) {
      if (p === chaser) continue;
      let best = null, bd = 9;
      for (const o of opp.players) { if (o.goalie || o === ball.owner || taken.has(o)) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < bd) { bd = d; best = o; } }
      if (best) { taken.add(best); marks.set(p, best); }
    }
  }
  for (const p of fps) {
    if (humanTeam && p === team.ctrl && (p.manual || ball.owner === p)) continue;
    p.manual = false;
    if (p.subbing) { p.tx = BENCH_X[team.id] + 2.2; p.tz = 9.4; p.urg = 1.05; continue; }
    if (p === ball.owner) { carrierAI(p, dt); continue; }
    if (p === chaser) {
      if (ball.owner) {
        const c = ball.owner, dx = ownGX - c.x, dz = -c.z, d = Math.hypot(dx, dz) || 1;
        p.tx = c.x + dx / d * 0.7; p.tz = c.z + dz / d * 0.7; p.urg = 1.12 * (0.8 + 0.2 * aiAgg(team));
        // pokus o vypíchnutí (u lidského týmu jen spoluhráči AI)
      } else { p.tx = chasePt.x; p.tz = chasePt.z; p.urg = 1.15 * (0.8 + 0.2 * aiAgg(team)); }
      continue;
    }
    const bx = clamp(bax, -14, 14); let ax, az;
    const drift = Math.sin(S.time * 0.7 + p.id * 1.7) * 1.2;
    if (attacking) {
      switch (p.role) {
        case 0: ax = clamp(bx - 6, -12, 8); az = -4.5; break;
        case 1: ax = clamp(bx - 6, -12, 8); az = 4.5; break;
        case 2: ax = clamp(bx + 3, -6, 12.5); az = -baz * 0.3 + drift; break;
        case 3: ax = clamp(bx + 5, -4, 14); az = -6.3 + drift * 0.5; break;
        default: ax = clamp(bx + 5, -4, 14); az = 6.3 + drift * 0.5;
      }
    } else {
      switch (p.role) {
        case 0: ax = clamp(lerp(-13.5, bx - 4, 0.35), -14, -2); az = -2.6 + baz * 0.25; break;
        case 1: ax = clamp(lerp(-13.5, bx - 4, 0.35), -14, -2); az = 2.6 + baz * 0.25; break;
        case 2: ax = clamp(bx - 3.5, -13, 6); az = baz * 0.5; break;
        case 3: ax = clamp(bx - 5, -12, 4); az = -5.5 + baz * 0.3; break;
        default: ax = clamp(bx - 5, -12, 4); az = 5.5 + baz * 0.3;
      }
    }
    let [tx, tz] = fromAtt(team, ax, clamp(az, -8.6, 8.6));
    const mk = marks.get(p);
    if (mk && Math.hypot(mk.x - tx, mk.z - tz) < 8) {
      const dx = ownGX - mk.x, dz = -mk.z, d = Math.hypot(dx, dz) || 1;
      tx = lerp(tx, mk.x + dx / d * 1.3, 0.7); tz = lerp(tz, mk.z + dz / d * 1.3, 0.7);
    }
    p.tx = tx; p.tz = tz;
    const far = Math.hypot(tx - p.x, tz - p.z);
    p.urg = far > 5 ? 1.0 : 0.72;
  }
  // obranný zákrok – AI blokuje, když se soupeř napřahuje a stojí mezi ním a brankou
  if (ball.owner && ball.owner.team !== team && ball.owner.shot) {
    const c = ball.owner;
    for (const p of fps) {
      if ((humanTeam && p === team.ctrl) || p.blockCd > 0) continue;
      const d = Math.hypot(p.x - c.x, p.z - c.z), between = (ownGX - c.x) * (p.x - c.x) + (-c.z) * (p.z - c.z) > 0;
      if (d < 4 && between && Math.random() < 0.6 * aiAgg(team)) { p.block = 0.7; p.blockCd = 1.5; }
    }
  }
  // vypíchnutí – AI hráči (kromě hráče ovládaného člověkem)
  if (ball.owner && ball.owner.team !== team && !ball.owner.goalie) {
    for (const p of fps) {
      if (humanTeam && p === team.ctrl && p.manual) continue;
      if (p.stealCd > 0) continue;
      const [sx, sz] = p.stick();
      if (Math.hypot(sx - ball.x, sz - ball.z) < 0.65) {
        let rate = 1.25 * p.skill / ball.owner.skill;
        if (isH(ball.owner.team.id)) rate *= 0.2 + 0.6 * S.diff;
        rate *= dekeGuard(ball.owner);
        if (Math.random() < rate * dt) { steal(p); break; }
      }
    }
  }
  goalieAI(team.players[0], dt);
}

function carrierAI(p, dt) {
  const team = p.team, opp = teams[1 - team.id];
  p.carry += dt;
  if (p.shot) { p.urg = 0.45; return; }
  const [ax, az] = att(team, p.x, p.z);
  const gx = team.dir * GOAL_X;
  const dGoal = Math.hypot(gx - p.x, p.z);
  let pressure = 9;
  for (const o of opp.players) { if (o.goalie) continue; pressure = Math.min(pressure, Math.hypot(o.x - p.x, o.z - p.z)); }
  // střela – v útočném pásmu AI dlouho nečeká; soupeř na vyšší obtížnost pálí ještě dřív
  const agg = aiAgg(team);
  const inZone = ax > 2.5 && ax < 16.2 && dGoal < 14.5 && Math.abs(az) < (16.4 - ax) * 1.5 + 1.5;
  p.zoneT = inZone ? (p.zoneT || 0) + dt : 0;
  if (inZone) {
    let rate = dGoal < 6 ? 3 : dGoal < 9 ? 1.6 : dGoal < 12 ? 0.7 : 0.3;
    if (pressure < 1.5) rate *= 1.5;
    else if (pressure > 3.5 && dGoal < 10) rate *= 1.4;              // volná dráha – pal
    rate *= (0.6 + 0.4 * agg) * agg;
    rate += Math.max(0, p.zoneT - (1.6 - 0.6 * agg)) * 2;            // čím déle v pásmu, tím jistěji vystřelí
    if (Math.random() < rate * dt) {
      const gk = opp.players[0];
      const aimZ = (gk.z > 0 ? -1 : 1) * rand(0.4, 0.68) * (Math.random() < 0.8 ? 1 : -1);
      const pw = dGoal < 6 ? rand(0.45, 0.85) : rand(0.65, 1);
      // z dálky golfový švih s velkým nápřahem, zblízka rychlé zápěstí
      if (pw > 0.8) startShot(p, pw, aimZ, rand(0.08, 0.95), rand(0.3, 0.42));
      else startShot(p, Math.min(pw, 0.7), aimZ, rand(0.1, 0.8), rand(0.26, 0.34), 'wrist');
      return;
    }
  }
  // klička – když obránce stojí v cestě, AI ho zkusí obejít fintou
  if (!p.deke && p.dekeCd <= 0) {
    const o = nearestOpp(p, 2.7);
    if (o) {
      const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), front = (dx * Math.sin(p.f) + dz * Math.cos(p.f)) / (d || 1);
      const closing = -((o.vx - p.vx) * dx + (o.vz - p.vz) * dz) / (d || 1);
      if (front > 0.15 && Math.random() < 0.9 * p.skill * (0.45 + 0.55 * agg) * dt) {
        const r = Math.random();
        const lat = Math.abs(latOf(p, dx, dz));
        const kind = d > 1.25 && lat < 0.8 && closing > 0 && r < 0.3 ? 'n' : r > 0.7 ? 'w' : d < 1.4 && r < 0.4 ? 'a' : 'd';
        if (startDeke(p, kind)) return;
      }
    }
  }
  // přihrávka
  let pr = 0;
  if (pressure < 1.7) pr += 1.7;
  if (p.carry > 3.2) pr += 1.3;
  if (ax < -2) pr += 0.45;
  if (ax > 15) pr += 2;
  if (inZone && dGoal < 9 && pressure > 1.2) pr *= 0.4;               // dobrá pozice – raději střela než další přihrávka
  if (pr > 0 && Math.random() < pr * dt) {
    const r = bestPass(p);
    if (r) { pass(p, r); return; }
  }
  // vedení míčku
  let tax = Math.min(ax + 6, 13.2), taz = az * 0.7;
  if (ax > 10) taz = az >= 0 ? 2.6 : -2.6;
  if (ax > 15) { tax = 12.5; taz = az >= 0 ? 3 : -3; }
  for (const o of opp.players) {
    const [oax, oaz] = att(team, o.x, o.z), dax = oax - ax, daz = oaz - az;
    if (dax > -0.5 && dax < 3.5 && Math.abs(daz) < 2) taz += (daz > 0 ? -1 : 1) * (2.2 - Math.abs(daz)) * 1.6;
  }
  [p.tx, p.tz] = fromAtt(team, tax, clamp(taz, -8.6, 8.6));
  p.urg = 0.9;
}

// agresivita AI: soupeř lidského hráče podle obtížnosti, jinak 1
const aiAgg = team => (S.mode === 'play' && teams.some(t => t.human) && !isH(team.id)) ? S.diff : 1;
const isHumanGoalie = g => isH(g.team.id);
// výhoz brankáře: zvolí adresáta (šipkami u lidského týmu) a spustí nápřah spodem
function goalieThrow(g, r) {
  if (g.throwTo || ball.owner !== g) return;
  r = r || (isHumanGoalie(g) ? ((g.team.passTarget && g.team.passTarget.team === g.team && !g.team.passTarget.goalie ? g.team.passTarget : null) || passAim(g).r) : null) || bestPass(g) || g.team.players.filter(q => !q.goalie && !q.subbing).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[0];
  if (!r) return;
  g.throwTo = r; g.throwT = 0.6;
  if (isHumanGoalie(g)) g.team.ctrl = r;
}
function goalieAI(g, dt) {
  const s = -g.team.dir, gx = s * GOAL_X;
  g.manual = false;
  if (ball.owner === g) {
    const human = isHumanGoalie(g);
    if (g.down <= 0.2) g.hold += dt;                                 // chytil vleže → nejdřív vstane, pak vyhazuje
    g.tx = s * (GOAL_X - 0.8); g.tz = 0; g.urg = 0.4;
    // AI brankář vyhodí sám; za lidský tým rozhoduje hráč (Q), po 3 s (pravidlo) vyhodí brankář sám
    if (!g.throwTo && (human ? g.hold > 3 : g.hold > 0.72)) goalieThrow(g, null);
    if (g.throwTo && g.throwT <= 0.12) {                            // míček opouští ruku ve švihu vpřed
      const r = g.throwTo; g.throwTo = null;
      pass(g, r); g.noPick = 0.8;
    }
    return;
  }
  g.hold = 0; g.throwTo = null;
  const lx = s * ball.x - GOAL_X;
  if (lx > -0.25) { g.tz = Math.sign(ball.z || 1) * 0.6; g.tx = s * (GOAL_X - 0.5); }      // míček za brankou: brankář u tyče, ale před čarou
  else {
    const dx = ball.x - gx, dz = ball.z, d = Math.hypot(dx, dz) || 1;
    const r = clamp(0.5 + d * 0.08, 0.55, 1.35);                     // vyjíždí do brankoviště podle vzdálenosti míčku
    g.tx = gx + dx / d * r; g.tz = clamp(dz / d * r, -1.1, 1.1);
  }
  g.urg = 1;
  // střela na bránu: po krátké reakci se brankář přesune do dráhy míčku
  if (!ball.owner && ball.shot && ball.last && ball.last.team !== g.team && s * ball.vx > 3) {
    const t = (gx - ball.x) / ball.vx;
    if (t > 0 && t < 1.3) {
      g.trackT = (g.trackT || 0) + dt;
      if (g.trackT > 0.1 + 0.08 / (0.8 + 0.2 * g.skill)) { g.tz = clamp(ball.z + ball.vz * t, -0.95, 0.95); g.tx = s * (GOAL_X - 0.6); g.urg = 1.8; }
      // těsně před doletem (≈0,2 s) brankář zákrok už předvídá: noha / ruka jde k míčku dřív, než ho míček trefí
      const tg = Math.max(0, t - Math.abs(gx - g.x) / Math.abs(ball.vx)), zl = ball.z + ball.vz * t;
      if (tg < 0.2 && !g.down && Math.abs(S.time - (g.preT ?? -9)) > 0.6 && Math.abs(zl) < GHW + 0.15) {
        const hy = Math.max(0, ball.y + ball.vy * tg - 4.9 * tg * tg), dz = Math.abs(ball.z + ball.vz * tg - g.z);
        if (dz > 0.25 || hy > 0.55) { const k = saveKind(dz, hy, zl, ball.speed); goalieReact(g, k === 2 ? 3 : k); g.preT = S.time; }   // předem jen skluz, plavmo až při zákroku (jinak by přestal sledovat míček)
      }
    }
  } else g.trackT = 0;
}

// pohyb i směr přihrávky = šipky
// míření střely šipkami (jako v NHL): do strany = levá / pravá tyč, k bráně = nahoru pod břevno, od brány = při zemi;
// bez šipek míří do rohu dál od brankáře
// míření šipkami (z pohledu střelce na branku): ↑ = nahoru, ↓ = při zemi, ←/→ = k levé/pravé tyči;
// ↑ samotná = nahoru doprostřed, ↓ samotná = při zemi doprostřed, bez šipek = brankáři mezi nohy
function shotAim(p, hDef) {
  const a = p.team.in.aim || [0, 0], ax = a[0], ay = a[1], dir = p.team.dir;
  const gk = teams[1 - p.team.id].players[0];
  const leftZ = -dir;                                                  // levá tyč z pohledu střelce
  if (!ax && !ay) return { z: clamp(gk.z, -0.45, 0.45), h: 0.07, has: true };
  const z = ax ? (ax < 0 ? leftZ : -leftZ) * 0.57 : 0;
  const h = ay > 0 ? 0.95 : ay < 0 ? 0.09 : 0.5;
  return { z, h, has: true };
}
function teammateInDir(p, dir, minCos) {
  const opp = teams[1 - p.team.id]; let best = null, bs = -1e9;
  for (const t of p.team.players) {
    if (t === p || t.goalie || t.subbing) continue;
    const dx = t.x - p.x, dz = t.z - p.z, L = Math.hypot(dx, dz); if (L < 1.5 || L > 30) continue;
    const c = (dx * dir[0] + dz * dir[1]) / L; if (c < minCos) continue;
    let open = 9; for (const o of opp.players) open = Math.min(open, segDist(o.x, o.z, p.x, p.z, t.x, t.z));
    const sc = c * 4 - L * 0.06 + Math.min(open, 2) * 0.35;
    if (sc > bs) { bs = sc; best = t; }
  }
  return best;
}
// šipky jen míří (cílový spoluhráč má žlutý kruh), Q přihrávku potvrdí
function passAim(p) {
  const T = p.team, dir = T.in.mv;   // přihrává se tam, kam hráč šipkami běží
  if (dir[0] || dir[1]) { T.aimDir = [dir[0], dir[1]]; T.aimT = 0.35; }   // krátce si pamatuje i po puštění šipky
  if (T.aimT > 0 && T.aimDir) return { dir: T.aimDir, r: teammateInDir(p, T.aimDir, 0.55) || teammateInDir(p, T.aimDir, 0.17) };
  return { dir: null, r: bestPass(p, [Math.sin(p.f), Math.cos(p.f)]) };
}
function qPass(p) {
  if (p.shot || S.phase !== 'live') return;
  const { dir, r } = passAim(p);
  if (r) { pass(p, r); p.team.ctrl = r; p.team.passTarget = null; return; }
  if (!dir) return;
  {
    // nikdo tím směrem: přihrávka do volného prostoru
    const [bx, bz] = p.stick(), sp = 12;
    release(p, dir[0] * sp, dir[1] * sp, 0); p.swing = 0.6; sound.hit(0.3);
    const tx = bx + dir[0] * 8, tz = bz + dir[1] * 8; let best = null, bd = 1e9;
    for (const t of p.team.players) { if (t === p || t.goalie || t.subbing) continue; const d = Math.hypot(t.x - tx, t.z - tz); if (d < bd) { bd = d; best = t; } }
    if (best) p.team.ctrl = best;
    p.team.passTarget = null;
  }
}
function humanControl(t, dt) {
  const p = t.ctrl, input = t.in; if (!p) return;
  t.aimT = (t.aimT || 0) - dt;
  if (input.dDown && (input.dT += dt) >= 0.18) { input.dDown = false; if (!input.charging) startDeke(p, 'w', 0); }   // podržené D = široký dribling
  if (input.charging && ball.owner && ball.owner !== p) {                // o míček jsem při nápřahu přišel → držený mezerník rovnou napadá
    input.charging = false; input.fDown = true; input.fT = 0; input.fKey = 'Space';
    for (const q of t.players) if (!q.shot) q.charge = 0;
  }
  if (p.oneT > 0 && !p.oneTC) p.charge = Math.min(0.65, p.charge + dt * 3);   // nápřah při čekání na přihrávku (u C bez nápřahu)
  if (ball.intended === p && !ball.owner) { p.manual = false; return; }   // adresát přihrávky si pro míček dojede sám
  if (input.space && ball.owner !== p && !input.charging && ball.owner && ball.owner.team !== p.team && Math.hypot(p.x - ball.x, p.z - ball.z) < 1.4) pokeCheck(p);
  const gk = ball.owner && ball.owner.goalie && isHumanGoalie(ball.owner) ? ball.owner : null;
  t.passTarget = ball.owner === p ? passAim(p).r : gk ? (gk.throwTo || passAim(gk).r || bestPass(gk)) : null;
  if (input.fDown) input.fT += dt;
  if (input.fDown && input.fT >= 0.2 && ball.owner !== p) {
    // držím mezerník (nebo E): hráč sám napadá soupeře s míčkem a vypichuje; když ten napřahuje ke střele, klekne do bloku
    const c = ball.owner, tx = c ? c.x : ball.x, tz = c ? c.z : ball.z, d = Math.hypot(tx - p.x, tz - p.z);
    p.manual = true;
    if (c && c.team !== p.team && (c.shot || c.charge > 0.04) && d < 6) { p.block = Math.max(p.block, 0.25); p.mvx = p.mvz = 0; return; }
    if (c && c.team === p.team) { p.manual = false; return; }
    const sp = p.maxSpeed * 1.12;
    // u soupeře se staví mezi něj a naši branku (z čela se vypichuje líp)
    const gz = 0, gx = -p.team.dir * HX, ox = c && d < 2.2 ? (gx - tx) / Math.hypot(gx - tx, gz - tz) * 0.55 : 0, oz = c && d < 2.2 ? (gz - tz) / Math.hypot(gx - tx, gz - tz) * 0.55 : 0;
    const dx = tx + ox - p.x, dz = tz + oz - p.z, L = Math.hypot(dx, dz) || 1;
    p.mvx = dx / L * sp * Math.min(1, L / 0.4); p.mvz = dz / L * sp * Math.min(1, L / 0.4);
    if (d < 1.45) pokeCheck(p);
    return;
  }
  const mv = input.mv;
  if (input.charging) { input.chargeT += dt; p.charge = clamp((input.chargeT - 0.2) / 0.8, 0, 1); }   // krátce = tahák, déle = nápřah k příklepu
  if (!mv[0] && !mv[1] && ball.owner !== p) { p.manual = false; return; } // bez kláves hraje za tebe AI
  p.manual = true;
  const sprint = input.sprint;
  let sp = p.maxSpeed * (sprint ? 1.28 : 1) * (ball.owner === p ? 0.92 : 1) * (input.charging || p.shot ? 0.6 : 1);
  p.mvx = mv[0] * sp; p.mvz = mv[1] * sp;
}
// =====================================================================
//  FYZIKA
// =====================================================================
function rinkCollide(o, r, rest) {
  const ix = HX - CR, iz = HZ - CR, ax = Math.abs(o.x), az = Math.abs(o.z);
  let nx = 0, nz = 0, pen = 0;
  if (ax > ix && az > iz) {
    const qx = ax - ix, qz = az - iz, d = Math.hypot(qx, qz);
    if (d > CR - r) { pen = d - (CR - r); nx = qx / d * Math.sign(o.x); nz = qz / d * Math.sign(o.z); }
  } else if (ax > HX - r) { pen = ax - (HX - r); nx = Math.sign(o.x); }
  else if (az > HZ - r) { pen = az - (HZ - r); nz = Math.sign(o.z); }
  if (pen > 0) {
    o.x -= nx * pen; o.z -= nz * pen;
    const vn = o.vx * nx + o.vz * nz;
    if (vn > 0) { o.vx -= (1 + rest) * vn * nx; o.vz -= (1 + rest) * vn * nz; return vn; }
  }
  return 0;
}
function pushOutBox(p, s, x0, x1, hz) { // obdélník v lokálních souřadnicích branky
  const lx = s * p.x - GOAL_X, lz = s * p.z;
  if (lx > x0 && lx < x1 && Math.abs(lz) < hz) {
    const opts = [[x0 - lx, 0], [x1 - lx, 0], [0, (lz >= 0 ? hz : -hz) - lz]];
    opts.sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]));
    const o = opts[0]; p.x += s * o[0]; p.z += s * o[1];
    // rychlost do branky se zruší a hráč po ní sklouzne – čelně narazí → uhne ke straně, na které je blíž
    const nx = o[0] ? Math.sign(s * o[0]) : 0, nz = o[0] ? 0 : Math.sign(s * o[1]);
    const vn = p.vx * nx + p.vz * nz;
    if (vn < 0) {
      p.vx -= vn * nx; p.vz -= vn * nz;
      if (nx) { const side = s * (Math.sign(lz) || 1), vt = p.vz * side; if (vt < 2.5) p.vz += side * Math.min(-vn, 2.5 - vt) * 0.8; }
    }
  }
}
// cesta kolem branky a brankoviště: když přímá cesta k cíli vede přes ně, hráč jede přes roh
const GOAL_OBST = { x0: -1.3, x1: GD + 0.3, hz: 1.55, m: 0.5 };
function routeAround(p, tx, tz) {
  if (p.goalie) return [tx, tz];
  const { x0: X0, x1: X1, hz: HZ, m } = GOAL_OBST, x0 = X0 - m, x1 = X1 + m, hz = HZ + m;
  for (const s of [1, -1]) {
    const ax = s * p.x - GOAL_X, az = s * p.z, bx = s * tx - GOAL_X, bz = s * tz;
    const inA = ax > x0 && ax < x1 && Math.abs(az) < hz, inB = bx > x0 && bx < x1 && Math.abs(bz) < hz;
    if (inA || inB) continue;
    // průnik úsečky A→B s obdélníkem (Liang–Barsky)
    let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
    const clip = (pp, q) => { if (pp === 0) return q >= 0; const r = q / pp; if (pp < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } return true; };
    if (!(clip(-dx, ax - x0) && clip(dx, x1 - ax) && clip(-dz, az + hz) && clip(dz, hz - az))) continue;
    if (t0 >= t1) continue;
    const zs = Math.abs(az) > 0.3 ? Math.sign(az) : (Math.sign(bz) || 1), cz = zs * (hz + 0.15);
    // hráč je před/za brankou → nejdřív na roh na své straně; je už vedle branky → na roh blíž k cíli
    let cx;
    if (Math.abs(az) < hz) cx = ax < x0 ? x0 - 0.15 : x1 + 0.15;
    else cx = bx < (x0 + x1) / 2 ? x0 - 0.15 : x1 + 0.15;
    return [s * (cx + GOAL_X), s * cz];
  }
  return [tx, tz];
}
function movePlayer(p, dt) {
  let dvx = 0, dvz = 0;
  if (p.goalie && p.down > 0.35) { dvx = dvz = 0; }                      // brankář po zákroku plavmo leží a vstává
  else if (p.manual) { dvx = p.mvx; dvz = p.mvz; }
  else if (p.faked > 0) { const v0 = Math.hypot(p.vx, p.vz), k = v0 > 0.1 ? Math.min(v0, p.maxSpeed * 0.85) / v0 : 0; dvx = p.vx * k; dvz = p.vz * k; }   // nachytaný obránce: setrvačností pokračuje špatným směrem, ale nezrychluje
  else {
    const [wx, wz] = routeAround(p, p.tx, p.tz), dt0 = Math.hypot(p.tx - p.x, p.tz - p.z);
    const dx = wx - p.x, dz = wz - p.z, d = Math.hypot(dx, dz);
    if (d > 0.05) { const sp = Math.min(p.maxSpeed * p.urg, Math.max(d, dt0) * 2.6); dvx = dx / d * sp; dvz = dz / d * sp; }
  }
  const E = 0.85 + 0.15 * p.energy, carrier = ball.owner === p;
  let up = 6.8 * E, brake = 10.5, lat = 8.6 * E * (carrier ? 0.86 : 1);  // rozběh / brzdění / boční (dostředivé) zrychlení v m/s²
  if (p.manual) { up *= 1.2; brake *= 1.12; lat *= 1.12; }
  const k = p.deke;
  if (k) {
    const u = k.t / k.dur;
    if (k.kind === 'd') {
      // klička: krátké naznačení na opačnou stranu, pak výbušný úkrok do strany
      const b = u < 0.22 ? -1.6 : u < 0.72 ? 4.6 : 0;
      dvx += k.sx * b; dvz += k.sz * b; lat *= 2.4; up *= 1.3;
    } else if (k.kind === 'a') {
      // otočka: hráč se točí kolem míčku, drží směr, ale zpomalí
      const sp0 = Math.hypot(k.vx, k.vz), sp1 = Math.min(sp0, p.maxSpeed * 0.7), l = Math.hypot(dvx, dvz);
      if (l > 0.1) { dvx = dvx / l * sp1; dvz = dvz / l * sp1; } else if (sp0 > 0.1) { dvx = k.vx / sp0 * sp1; dvz = k.vz / sp0 * sp1; }
    } else if (k.kind === 'w') {
      // široký dribling: hráč jede dál, tělo se kývá s míčkem, při posledním přehozu výpad do strany
      dvx *= 0.92; dvz *= 0.92; lat *= 1.8;
      const b = u > 0.4 && u < 0.58 ? -1.1 : u > 0.62 && u < 0.92 ? 3.4 : 0;
      dvx += k.sx * b; dvz += k.sz * b;
    } else if (k.kind === 'n') {
      // prostrčení: krátké přibrzdění při šťouchnutí, pak sprint obloukem kolem obránce za míčkem
      const sp0 = Math.max(Math.hypot(k.vx, k.vz), 2);
      if (!k.sent) { const l = Math.hypot(p.vx, p.vz) || 1, s1 = Math.min(sp0, p.maxSpeed) * 0.85; dvx = p.vx / l * s1; dvz = p.vz / l * s1; }
      else {
        const o = k.o, look = 0.35;
        let gx = ball.x + ball.vx * look, gz = ball.z + ball.vz * look;
        if (o) {
          // dokud je obránce před hráčem, cíl se posouvá do strany – hráč ho oběhne a nesrazí se s ním
          const ax = gx - p.x, az = gz - p.z, al = Math.hypot(ax, az) || 1, ux = ax / al, uz = az / al;
          const ox = o.x - p.x, oz = o.z - p.z, along = ox * ux + oz * uz;
          if (along > -0.3 && along < al + 0.3) { const sd = k.side, nx = uz * sd, nz = -ux * sd; const off = Math.max(1.05, 1.35 - Math.abs(ox * nx + oz * nz) * 0.4); gx = o.x + nx * off + ux * 0.6; gz = o.z + nz * off + uz * 0.6; }
        }
        const gl = Math.hypot(gx - p.x, gz - p.z) || 1, sp = Math.min(p.maxSpeed * 1.08, 2 + gl * 3.5);
        dvx = (gx - p.x) / gl * sp; dvz = (gz - p.z) / gl * sp; up *= 1.6; lat *= 2; brake *= 1.2;
      }
    }
  }
  const vm = Math.hypot(p.vx, p.vz);
  let ax, az;
  if (p.goalie || vm < 0.4) {
    let ex = dvx - p.vx, ez = dvz - p.vz; const el = Math.hypot(ex, ez), acc = (p.goalie ? 12 : Math.max(up, 8)) * dt;
    if (el > acc) { ex *= acc / el; ez *= acc / el; }
    ax = ex; az = ez;
  } else {
    // zrychlení rozložené na podélné (rozběh/brzda) a boční (zatáčka): v plné rychlosti hráč zatáčí ve větším oblouku,
    // pomalý hráč se otočí skoro na místě (zapíchne nohu)
    const ux = p.vx / vm, uz = p.vz / vm, nx = uz, nz = -ux;
    const ex = dvx - p.vx, ez = dvz - p.vz;
    let et = ex * ux + ez * uz, en = ex * nx + ez * nz;
    const upE = up * (1.15 - 0.3 * Math.min(1, vm / 7));                 // ve vyšší rychlosti se zrychluje hůř
    const latE = lat * (1 + 1.3 * Math.max(0, 1 - vm / 3.2));
    et = clamp(et, -brake * dt, upE * dt); en = clamp(en, -latE * dt, latE * dt);
    ax = ux * et + nx * en; az = uz * et + nz * en;
  }
  p.vx += ax; p.vz += az;
  { const vc = Math.hypot(p.vx, p.vz), vmax = (p.goalie ? 4.5 : 7.9) * (p.speedF || 1); if (vc > vmax) { p.vx *= vmax / vc; p.vz *= vmax / vc; } }   // lidské maximum ~28 km/h
  // boční zrychlení v souřadnicích hráče (pro setrvačnost míčku a náklon)
  if (dt > 0) p.alx = lerp(p.alx || 0, clamp(latOf(p, ax, az) / dt, -20, 20), 1 - Math.exp(-12 * dt));
  p.x += p.vx * dt; p.z += p.vz * dt;
  rinkCollide(p, 0.35, 0);
  for (const s of [1, -1]) {
    pushOutBox(p, s, p.goalie ? -0.42 : -0.3, GD + 0.3, GHW + 0.3);                // brankář zůstává před brankovou čarou, ne v brance
    if (!p.goalie) pushOutBox(p, s, -1.3, 0, 1.55);
  }
  // natočení
  const sp = Math.hypot(p.vx, p.vz); let want = p.f;
  if (p.goalie && ball.owner === p) {                                   // s míčkem v ruce: čelem do hřiště / k adresátovi (ne k míčku v ruce)
    const tg = p.throwTo || (isHumanGoalie(p) ? p.team.passTarget : null);
    want = tg ? Math.atan2(tg.x - p.x, tg.z - p.z) : Math.atan2(p.team.dir, 0);
  }
  else if (p.goalie) {
    // brankář je čelem do hřiště; za míčkem za brankou se natočí nejvýš ~70° a dál sleduje hlavou (nikdy zády do hřiště)
    const fo = Math.atan2(p.team.dir, 0);
    want = p.down > 0 ? fo : fo + clamp(angDiff(fo, Math.atan2(ball.x - p.x, ball.z - p.z)), -1.2, 1.2);
  }
  else if (ball.owner === p) want = sp > 0.6 ? Math.atan2(p.vx, p.vz) : Math.atan2(p.team.dir, 0);
  else if (sp > 1.4) want = Math.atan2(p.vx, p.vz);
  else want = Math.atan2(ball.x - p.x, ball.z - p.z);
  if (k && k.kind === 'a') { k.f0 += angDiff(k.f0, want) * (1 - Math.exp(-4 * dt)); p.f = k.f0 + k.side * Math.PI * 2 * easeIO(Math.min(1, k.t / k.dur)); return; }
  p.f += angDiff(p.f, want) * (1 - Math.exp(-(p.goalie ? (p.down > 0 ? 30 : 11) : 9 + 4 * Math.max(0, 1 - sp / 4)) * dt));
}
// srážky těl: hráči se odstrčí a vymění si hybnost (těžší a rychlejší hráč odstrčí lehčího)
const massOf = p => (p.goalie ? 95 : 78) * (p.scale || 1) ** 3;
function separate() {
  for (let i = 0; i < everyone.length; i++) for (let j = i + 1; j < everyone.length; j++) {
    const a = everyone[i], b = everyone[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = 0.58;
    if (d >= m || d < 1e-4) continue;
    const ma = massOf(a), mb = massOf(b), wa = mb / (ma + mb), wb = ma / (ma + mb), nx = dx / d, nz = dz / d, pen = m - d;
    a.x -= nx * pen * wa; a.z -= nz * pen * wa; b.x += nx * pen * wb; b.z += nz * pen * wb;
    const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (rel >= 0) continue;
    const jn = -(1 + 0.05) * rel / (1 / ma + 1 / mb);                  // těla se při střetu skoro neodrážejí (nepružný náraz)
    a.vx -= jn / ma * nx; a.vz -= jn / ma * nz; b.vx += jn / mb * nx; b.vz += jn / mb * nz;
    // tvrdý střet se soupeřem může hráči vyrazit míček (u otočky je míček chráněný tělem)
    if (S.phase === 'live' && -rel > 3.4 && a.team !== b.team && a.team.id < 2 && b.team.id < 2) {
      const c = ball.owner === a ? a : ball.owner === b ? b : null;
      if (c && !c.goalie && !(c.deke && c.deke.kind === 'a') && Math.random() < 0.3) {
        const o = c === a ? b : a;
        release(c, c.vx * 0.6 + o.vx * 0.4 + rand(-1.5, 1.5), c.vz * 0.6 + o.vz * 0.4 + rand(-1.5, 1.5), 0); ball.last = o; sound.hit(0.12);
      }
    }
  }
}

function stepBall(dt) {
  ball.px = ball.x; ball.pz = ball.z; ball.py = ball.y;
  if (ball.owner) {
    const p = ball.owner;
    if (p.goalie) { if (p.handW) { ball.x = p.handW.x; ball.z = p.handW.z; ball.y = p.handW.y; } else { [ball.x, ball.z] = p.local(0, 0.35); ball.y = 0.75; } }
    else {
      // vedení míčku: hráč si ho čepelí přehazuje forhendem a bekhendem před sebou
      const sp = Math.hypot(p.vx, p.vz);
      p.drib += dt * (4.6 + sp * 1.15);
      let lx, lz;
      const ws = p.shot && p.shot.kind === 'wrist' ? p.shot : null;
      if (ws) {
        // tahák: čepel stáhne míček šikmo dozadu za tělo, pak ho zrychlujícím tahem protáhne dopředu
        if (ws.t < ws.wind) { const u = easeIO(ws.t / ws.wind); lx = lerp(-0.36, -0.72, u); lz = lerp(0.6, -0.55, u); }
        else { const k = clamp((ws.t - ws.wind) / ws.down, 0, 1), k2 = k * k; lx = lerp(-0.72, -0.22, k2); lz = lerp(-0.55, 0.9, k2); }
        p.bx = lx; p.bz = lz;
      }
      else if (p.shot || p.charge > 0.04) { lx = -0.36; lz = 0.6; }                  // míček připravený k příklepu
      else if (p.deke) {
        const d = p.deke, u = d.t / d.dur, sd = d.side, sm = x => easeIO(clamp(x, 0, 1));
        if (d.kind === 'd') {
          // klička: míček na opačnou stranu (naznačení), pak přetažení přes tělo na stranu úkroku
          if (u < 0.25) { lx = lerp(-0.2, -sd * 0.34 - 0.06, sm(u / 0.25)); lz = 0.58; }
          else if (u < 0.7) { lx = lerp(-sd * 0.34 - 0.06, sd * 0.46 - 0.04, sm((u - 0.25) / 0.45)); lz = lerp(0.58, 0.5, sm((u - 0.25) / 0.45)); }
          else { lx = lerp(sd * 0.46 - 0.04, -0.2, sm((u - 0.7) / 0.3)); lz = 0.55; }
        } else if (d.kind === 'a') { lx = -0.34; lz = 0.4 + 0.08 * Math.sin(u * Math.PI); }   // otočka: míček těsně u čepele, tělo mezi ním a obráncem
        else if (d.kind === 'w') { const x = wideX(u, sd), w = Math.min(1, Math.abs(x + 0.17) / 0.6); lx = x; lz = 0.5 + 0.14 * w; }   // široký dribling: čepel vede míček daleko vlevo a vpravo
        else if (u < NUT_U) { lx = lerp(-0.2, -0.1, sm(u / NUT_U)); lz = lerp(0.58, 0.82, sm(u / NUT_U)); }   // prostrčení: čepel si míček posune před tělo a šťouchne
        else { lx = -0.2; lz = 0.58; }                                                                         // po znovusebrání
      }
      else { lx = -0.2 + Math.sin(p.drib) * (0.15 + sp * 0.006); lz = 0.55 + sp * 0.03 + Math.cos(p.drib * 2) * 0.035; }
      if (!p.deke) lx -= clamp((p.alx || 0) * 0.013, -0.13, 0.13);      // setrvačnost: v ostré zatáčce míček ujíždí ven z oblouku
      const k = 1 - Math.exp(-(p.deke ? 26 : 16) * dt); p.bx += (lx - p.bx) * k; p.bz += (lz - p.bz) * k;
      const [nx, nz] = p.local(p.bx, p.bz);
      ball.vx = (nx - ball.x) / dt; ball.vz = (nz - ball.z) / dt;
      if (Math.hypot(ball.vx, ball.vz) > 15) { ball.vx = p.vx; ball.vz = p.vz; }
      ball.x = nx; ball.z = nz; ball.y = BR;
    }
    if (p.goalie) { ball.vx = p.vx; ball.vz = p.vz; }
    ball.vy = 0; ball.speed = Math.hypot(p.vx, p.vz);
    return;
  }
  if (ball.intended && ball.y < 0.5) {
    // přihrávka se „drží“ na adresátovi (jako v NHL): mírně zatáčí k jeho hokejce a nezpomalí pod 7 m/s
    const r = ball.intended, [rx, rz] = r.stick(), dx = rx - ball.x, dz = rz - ball.z, d = Math.hypot(dx, dz) || 1;
    let sp = Math.hypot(ball.vx, ball.vz) || 1; const k = Math.min(1, 4 * dt);
    let nx = lerp(ball.vx / sp, dx / d, k), nz = lerp(ball.vz / sp, dz / d, k); const nl = Math.hypot(nx, nz) || 1;
    sp = Math.max(sp, 7); ball.vx = nx / nl * sp; ball.vz = nz / nl * sp;
  }
  // florbalový míček: lehký děrovaný plast → velký odpor vzduchu, na palubovce se valí a rychle zpomaluje
  ball.vy -= GRAV * dt;
  { const v = Math.hypot(ball.vx, ball.vy, ball.vz), dr = Math.min(0.5, BALL_DRAG * v * dt); ball.vx -= ball.vx * dr; ball.vz -= ball.vz * dr; if (ball.y > BR + 0.01) ball.vy -= ball.vy * dr; }
  ball.x += ball.vx * dt; ball.z += ball.vz * dt; ball.y += ball.vy * dt;
  if (ball.y <= BR) {
    ball.y = BR;
    if (ball.vy < -1.0) { ball.vy = -ball.vy * 0.5; ball.vx *= 0.94; ball.vz *= 0.94; } else ball.vy = 0;
    const sp = Math.hypot(ball.vx, ball.vz);
    if (sp > 0 && ball.y <= BR + 0.001) { const ns = Math.max(0, sp - (1.8 + 0.08 * sp) * dt); ball.vx *= ns / sp; ball.vz *= ns / sp; }
  }
  const hv = rinkCollide(ball, BR, 0.5);
  if (hv > 0) {
    // odraz od mantinelu: míček ztratí rychlost i podél mantinelu, trochu uskočí a díky dírkám se odrazí nepravidelně
    const k = rand(0.62, 0.78), a = rand(-0.14, 0.14), c = Math.cos(a), sn = Math.sin(a);
    const vx = ball.vx * k, vz = ball.vz * k; ball.vx = vx * c - vz * sn; ball.vz = vx * sn + vz * c;
    if (hv > 4) ball.vy = Math.max(ball.vy, rand(0.3, 1) * Math.min(3.2, hv * 0.16));
    ball.intended = null;
  }
  if (hv > 2.5) sound.board(hv);
  goalCollide();
  ball.speed = Math.hypot(ball.vx, ball.vz);
  if (ball.intended && (ball.speed < 2 || ball.intended.subbing || !ball.intended.team.players.includes(ball.intended))) ball.intended = null;
}
function goalCollide() {
  for (const s of [1, -1]) {
    let lx = s * ball.x - GOAL_X, lz = s * ball.z;
    const plx = s * ball.px - GOAL_X, plz = s * ball.pz;
    if (lx < -0.3 || lx > GD + 0.3 || Math.abs(lz) > GHW + 0.3) continue;
    let lvx = s * ball.vx, lvz = s * ball.vz;
    const y = ball.y;
    if (!ball.inGoal && plx <= 0 && lx > 0 && Math.abs(lz) < GHW - BR && y < GH - BR) { ball.inGoal = s; onGoal(s); }
    if (y < GH + BR) for (const pz of [-GHW, GHW]) {
      const ddz = lz - pz, d = Math.hypot(lx, ddz), m = 0.035 + BR;
      if (d < m && d > 1e-6) {
        const nx = lx / d, nz = ddz / d; lx = nx * m; lz = pz + nz * m;
        const vn = lvx * nx + lvz * nz; if (vn < 0) { lvx -= 1.6 * vn * nx; lvz -= 1.6 * vn * nz; if (vn < -3) sound.post(); }
      }
    }
    const depth = GD - (GD - GDT) * clamp(y / GH, 0, 1);
    if (ball.inGoal === s) {
      if (lx > depth - BR) { lx = depth - BR; if (lvx > 0) lvx *= -0.15; }
      if (lx < BR) { lx = BR; if (lvx < 0) lvx *= -0.15; }
      if (Math.abs(lz) > GHW - BR) { lz = Math.sign(lz) * (GHW - BR); lvz *= -0.15; }
      if (ball.y > GH - BR) { ball.y = GH - BR; if (ball.vy > 0) ball.vy = 0; }
      lvx *= 0.97; lvz *= 0.97;
    } else if (lx > 0 && lx < depth + BR && Math.abs(lz) < GHW + BR && y < GH + BR) {
      if (plx >= depth) { lx = depth + BR; lvx = Math.abs(lvx) * 0.3; }
      else if (Math.abs(plz) >= GHW) { lz = Math.sign(lz) * (GHW + BR); lvz = Math.sign(lz) * Math.abs(lvz) * 0.3; }
      else if (ball.py >= GH) { ball.y = GH + BR; ball.vy = Math.abs(ball.vy) * 0.4; }
      else { lx = -BR; lvx = -Math.abs(lvx) * 0.4; if (Math.abs(lvx) > 3) sound.post(); }
    }
    ball.x = s * (lx + GOAL_X); ball.z = s * lz; ball.vx = s * lvx; ball.vz = s * lvz;
  }
}

function interactions(dt) {
  if (ball.owner || ball.inGoal) return;
  // zákroky brankářů
  for (const t of teams) {
    const g = t.players[0], s = -t.dir;
    if (ball.checked.has(g) || s * ball.vx < 1.5) continue;
    const lx = s * ball.x - GOAL_X; if (lx < -7) continue;
    const d = Math.hypot(ball.x - g.x, ball.z - g.z);
    if (d < 1.05 && ball.y < 1.4) {
      ball.checked.add(g);
      const sk = 1.03 * (0.8 + 0.2 * g.skill);
      // přesná rána k tyči nebo pod břevno je těžší – brankář není bezchybný
      const p = Math.min(0.9, sk - clamp((ball.speed - 18) / 70, 0, 0.15) - d * 0.07 - (ball.y > 0.85 ? 0.06 : 0) - (Math.abs(ball.z) > 0.5 ? 0.04 : 0));
      const vsHuman = ball.last && isH(ball.last.team.id);
      const dn = Math.abs(S.time - (g.preT ?? -9)) < 0.5 ? 1 : g.down > GK_RISE ? 0.45 : g.down > 0 ? 0.7 : 1;   // ležící / vstávající brankář dorážku chytá hůř (zákrok na tuto střelu ne)
      if (Math.random() < p * dn * (vsHuman ? 0.52 + 0.36 * S.diff : 1)) save(g, s);
    }
  }
  // blokování střel a přihrávek (aktivní blok F = široký postoj, hokejka na zemi)
  for (const p of allPlayers) {
    if (p.goalie || ball.checked.has(p) || ball.owner) continue;
    if (ball.last && ball.last.team === p.team) continue;
    if (p.block > 0) {
      if (ball.speed < 3 || ball.y > 0.9 || Math.hypot(ball.x - p.x, ball.z - p.z) > 0.95) continue;
      ball.checked.add(p);
      if (Math.random() < (ball.speed > 20 ? 0.75 : 0.9)) {
        sound.hit(0.3); ball.intended = null; if (H.crowd) H.crowd(0.3);
        if (ball.speed < 14) { const [fx, fz] = p.local(0, 0.7); ball.vx = (fx - ball.x) * 3; ball.vz = (fz - ball.z) * 3; ball.vy = 0; }  // tlumený míček zůstane u blokaře
        else { const a = rand(0, 6.28), sp = ball.speed * rand(0.15, 0.3); ball.vx = Math.cos(a) * sp; ball.vz = Math.sin(a) * sp; ball.vy = rand(0, 1.2); }
        if (ball.shot) addFeed(`🛡️ Blok! ${p.name}`, p.team.css);
        ball.shot = false;
      }
      continue;
    }
    if (ball.speed < 9 || ball.y > 0.8) continue;
    if (Math.hypot(ball.x - p.x, ball.z - p.z) < 0.3) {
      ball.checked.add(p);
      if (Math.random() < 0.45) { const a = rand(0, 6.28), sp = ball.speed * rand(0.15, 0.35); ball.vx = Math.cos(a) * sp; ball.vz = Math.sin(a) * sp; ball.vy = rand(0, 1.5); ball.intended = null; sound.hit(0.25); }
    }
  }
  // zpracování míčku
  if (ball.y < 0.35 && ball.intended && !ball.owner) {
    // přihrávka na spoluhráče: dojde mu, pokud ji soupeř nezachytí hokejkou přímo v cestě
    const r = ball.intended;
    const [rx, rz] = r.stick();
    if (r.noPick <= 0 && (Math.hypot(rx - ball.x, rz - ball.z) < 0.8 || Math.hypot(r.x - ball.x, r.z - ball.z) < 0.75)) { setOwner(r); return; }
    for (const p of teams[1 - r.team.id].players) {
      if (p.goalie || p.noPick > 0 || p.subbing || ball.tried.has(p)) continue;
      const [sx, sz] = p.stick(), d = Math.min(Math.hypot(sx - ball.x, sz - ball.z), Math.hypot(p.x - ball.x, p.z - ball.z) + 0.1);
      if (d < 0.45) { ball.tried.add(p); if (Math.random() < (d < 0.25 ? 0.75 : 0.4) * (ball.speed > 16 ? 0.7 : 1)) { setOwner(p); addFeed(`✋ ${p.name} zachytil přihrávku`, p.team.css); return; } }
    }
    return;
  }
  if (ball.y < 0.35) {
    let best = null, bd = 0.5;
    for (const p of allPlayers) {
      if (p.goalie || p.noPick > 0 || p.subbing) continue;
      const [sx, sz] = p.stick(); const d = Math.hypot(sx - ball.x, sz - ball.z) - (p === p.team.ctrl ? 0.3 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) {
      const sp = ball.speed, ch = sp < 8 || (best === best.team.ctrl && sp < 20) ? 1 : ball.intended === best ? (sp < 22 ? 0.9 : 0.3) : sp < 14 ? 0.25 : 0.06;
      if (Math.random() < ch) { setOwner(best); return; }
    }
    for (const t of teams) { // brankář sebere pomalý míček v brankovišti
      const g = t.players[0], s = -t.dir, lx = s * ball.x - GOAL_X;
      if (g.noPick <= 0 && lx > -4 && lx < 0 && Math.abs(ball.z) < 2.5 && ball.speed < 6 && Math.hypot(ball.x - g.x, ball.z - g.z) < 0.8) {
        // soupeř blízko → brankář míček zalehne na břiše (pozice 17)
        if (!g.down && allPlayers.some(o => o.team !== t && !o.goalie && Math.hypot(o.x - ball.x, o.z - ball.z) < 3.5) && Math.random() < 0.6) { g.svK = 10; g.dive = Math.sign(ball.z - g.z || 1); g.down = 1.0; g.vx = g.vz = 0; }
        setOwner(g); return;
      }
    }
  }
}
// druh zákroku (podle 20 brankářských pozic): 0 = beton/tělo, 1 = lapačka, 2 = leh na bok (plavmo), 3 = skluz, 4 = výpad,
// 5 = blok u tyče, 6 = rozštěp, 7 = sedící blok, 8 = ruce nahoře, 9 = krytí spodního rohu, 10 = leh na břiše (zalehnutí)
// plavmo jen na nízké rány daleko od těla – brankář si lehá jen občas
function saveKind(dz, h, bz = 0, sp = 15) {
  const r = Math.random();
  if (h > 0.72 && dz < 0.4) return 8;                                   // vysoko nad hlavou
  if (h > 0.55) return dz > 0.45 ? 4 : 1;                               // vysoko do strany výpad, jinak rukavice
  if (h < 0.75 && (dz > 0.85 || (dz > 0.62 && h < 0.4 && r < 0.35))) return 2;
  if (h < 0.35) {                                                       // po zemi: noha (beton) jde k míčku, ne ruka nahoru
    if (dz > 0.5) return r < 0.5 ? 3 : r < 0.8 ? 9 : 6;                 // k tyči: skluz / krytí spodního rohu / rozštěp
    if (dz > 0.25) return r < 0.65 ? 3 : 6;
    return h < 0.25 && sp > 18 && r < 0.3 ? 7 : 0;                      // přímo na tělo: sedící blok nebo beton
  }
  if (Math.abs(bz) > 0.55 && dz > 0.3 && r < 0.45) return 5;            // polovysoko u tyče: blok u tyče
  if (dz > 0.55) return r < 0.6 ? 3 : 6;
  if (dz > 0.3) return r < 0.6 ? 3 : 6;
  return 0;
}
const GK_DOWN = 1.9, GK_RISE = 1.15;                                    // plavmo: ~0,75 s leží, pak ~1,15 s pomalu vstává (přes koleno)
function goalieReact(g, kind) {
  const sd = Math.sign(ball.z - g.z || 1);
  g.dive = sd; g.svK = kind;
  if (kind === 2) {                                                     // plavmo: podél brankové čáry, ne dopředu z branky
    const s = -g.team.dir, out = GOAL_X - s * g.x;                      // jak daleko před brankovou čarou je
    g.vz = g.vz * 0.4 + sd * 1.7; g.vx = s * clamp((out - 0.55) * 1.6, 0, 1.0); g.down = GK_DOWN;
  }
}
function save(g, s) {
  S.saves[g.team.id]++; sound.hit(0.5); sound.cheer(0.35);
  if (Math.abs(S.time - (g.preT ?? -9)) > 0.5) goalieReact(g, saveKind(Math.abs(ball.z - g.z), ball.y, ball.z, ball.speed));
  // chycení do rukavice (pomalejší a střely na tělo častěji), jinak vyrážka
  const cc = (ball.speed < 17 ? 0.7 : ball.speed < 26 ? 0.45 : 0.25) * (Math.abs(ball.z - g.z) < 0.45 ? 1.2 : 0.8);
  if (Math.random() < cc) {
    // nízký míček chycený u těla a soupeř dobíhá → brankář ho zalehne na břiše (pozice 17)
    if ((ball.y || 0) < 0.3 && Math.abs(ball.z - g.z) < 0.5 && Math.random() < 0.35 && allPlayers.some(o => o.team !== g.team && !o.goalie && Math.hypot(o.x - g.x, o.z - g.z) < 4.5)) { g.svK = 10; g.dive = Math.sign(ball.z - g.z || 1); g.down = 1.0; g.vx = g.vz = 0; }
    setOwner(g); g.hold = 0; if (Math.random() < 0.5) addFeed(`🧤 ${g.name} chytil střelu`, g.team.css); return; }
  ball.vx = -s * Math.abs(ball.vx) * rand(0.2, 0.45); ball.vz = ball.vz * 0.4 + rand(-4, 4); ball.vy = rand(0.5, 3);
  ball.intended = null; ball.checked.clear(); ball.checked.add(g);
  if (Math.random() < 0.25) addFeed(`Zákrok! ${g.name} (${g.team.short})`, g.team.css);
}

// =====================================================================
//  PRŮBĚH UTKÁNÍ
// =====================================================================
function faceoffPositions() {
  if (S.training) return trainingPositions();
  for (const t of teams) {
    const d = t.dir;
    const pos = [[-d * GOAL_X + d * 0.5, 0], [-d * 8, -3 * d], [-d * 8, 3 * d], [-d * 0.9, 0], [-d * 3.5, -5.5 * d], [-d * 3.5, 5.5 * d]];
    t.players.forEach((p, i) => {
      const [x, z] = i === 0 ? pos[0] : pos[p.role + 1];
      p.x = p.tx = x; p.z = p.tz = z; p.vx = p.vz = 0; p.f = Math.atan2(d, 0); p.celebrate = 0; p.charge = 0; p.hold = 0; p.shot = null; p.block = 0; p.tw = 0;
    });
  }
  ball.x = 0; ball.z = 0; ball.y = BR; ball.vx = ball.vz = ball.vy = 0; ball.owner = null; ball.intended = null; ball.inGoal = 0; ball.last = null; ball.prev = null; ball.checked.clear();
}
const trainingLabel = () => `Trénink ${S.training.att} na ${S.training.def ? S.training.def + ' + brankář' : 'brankáře'}`;
function faceoffCountdown() {
  S.cdShown = 0; for (const t of teams) { t.falseStart = false; t.earlyQ = false; }
  if (S.training) return 1.6;
  return S.mode === 'play' && teams.some(t => t.human) ? 3 : 1.4;
}
// vyhrané buly: centr stáhne míček dozadu na svého obránce
function winFaceoff(t) {
  const c = t.players.find(p => p.role === 2) || t.players[1];
  const backs = t.players.filter(p => p.role === 0 || p.role === 1);
  const r = backs.length ? backs[Math.random() * backs.length | 0] : t.players[2];
  S.phase = 'live';
  c.noPick = 0; setOwner(c); c.swing = 0.5;
  pass(c, r); ball.intended = r;
  if (S.mode === 'play') {
    if (t.human) t.ctrl = r;
    if (teams.some(q => q.human) && H.bannerHide) H.bannerHide();
    addFeed(`Buly vyhrál ${c.name} (${t.short})`, t.css);
  }
}
// ---------- trénink: útok N hráčů proti M obráncům a brankáři ----------
function trainingPositions() {
  const T = S.training, A = teams[0], D = teams[1];
  const att = A.players.filter(p => !p.goalie), def = D.players.filter(p => !p.goalie);
  const set = (p, x, z, f) => { p.x = p.tx = p.ipx = p.rx = x; p.z = p.tz = p.ipz = p.rz = z; p.vx = p.vz = 0; p.f = f; p.celebrate = 0; p.charge = 0; p.hold = 0; p.shot = null; p.block = 0; p.tw = 0; p.oneT = 0; p.energy = 1; p.throwT = 0; p.stand = 0; };
  set(A.players[0], -GOAL_X + 0.5, 0, Math.PI / 2);
  set(D.players[0], GOAL_X - 0.5, 0, -Math.PI / 2);
  const az = [[0], [-2, 3.5], [0, -5, 5]][att.length - 1] || [0];
  const T0 = att[T.n % att.length];                                     // s míčkem začíná pokaždé jiný útočník
  att.forEach((p, i) => { const k = (i - att.indexOf(T0) + att.length) % att.length; set(p, k ? -0.5 : 1, (k ? az[k] : 0) + (k ? 0 : rand(-1.5, 1.5)), Math.PI / 2); });
  const dz = [[], [0], [-2.2, 2.2], [-3.5, 0, 3.5]][def.length];
  def.forEach((p, i) => set(p, i === 1 && def.length === 3 ? 7.5 : 9.5, dz[i], -Math.PI / 2));
  ball.owner = null; ball.intended = null; ball.inGoal = 0; ball.last = null; ball.prev = null; ball.checked.clear();
  ball.vx = ball.vz = ball.vy = 0; ball.y = BR; ball.x = T0.x + 0.6; ball.z = T0.z;
  T.starter = T0; T.t = 0; T.lost = 0;
  if (teams[0].human) teams[0].ctrl = T0;
}
function trainingGo() {
  const T = S.training; S.phase = 'live'; sound.whistle(0.6);
  T.starter.noPick = 0; setOwner(T.starter); if (teams[0].human) teams[0].ctrl = T.starter;
}
function trainingStop(why) {
  const T = S.training; if (S.phase !== 'live') return;
  S.score[1]++; updateScoreUI();
  S.phase = 'break'; S.phaseT = 1.8;
  showBanner('ZASTAVENO', why, '#9ca3af'); addFeed(`⛔ ${T.n}. pokus: ${why}`, '#9ca3af');
}
function trainingCheck(dt) {
  const T = S.training; T.t += dt;
  const o = ball.owner;
  if (o && o.team === teams[1]) { if ((T.lost += dt) > 0.7) return trainingStop(o.goalie ? `${o.name} chytil míček` : 'obrana získala míček'); }
  else T.lost = 0;
  if (T.t > 30) return trainingStop('čas na pokus vypršel (30 s)');
}
function startFaceoff() {
  if (S.training) { S.training.n++; faceoffPositions(); S.phase = 'faceoff'; S.phaseT = faceoffCountdown(); showBanner(`${S.training.n}. POKUS`, trainingLabel(), '#f2c80f'); return; }
  if (S.mode === 'play') lineChangeAtStop();
  faceoffPositions(); S.phase = 'faceoff'; S.phaseT = faceoffCountdown();
  for (const t of teams) if (t.human) t.ctrl = t.players.find(p => p.role === 2);
}
function onGoal(s) {
  if (H.net) H.net(s, ball.y, ball.z);
  { const g = teams.find(t => t.dir === -s)?.players[0];                 // překonaný brankář se po míčku aspoň natáhne
    if (g && g.goalie && !g.down && ball.owner !== g && Math.abs(S.time - (g.preT ?? -9)) > 0.5) { const dz = Math.abs(ball.z - g.z); if (dz > 0.3) goalieReact(g, saveKind(dz, ball.y, ball.z, ball.speed)); } }
  const team = teams.find(t => t.dir === s);
  S.score[team.id]++;
  let scorer = ball.last && ball.last.team === team ? ball.last : null;
  let assist = scorer && ball.prev && ball.prev.team === team && ball.prev !== scorer && !ball.prev.goalie ? ball.prev : null;
  if (scorer) scorer.goals++; if (assist) assist.assists++;
  const who = scorer ? `#${scorer.num} ${scorer.name}${assist ? ` (${assist.name})` : ''}` : 'vlastní gól';
  S.log.push({ team, text: `${fmtClock(S.periodLen - S.clock)} · ${S.period > 3 ? 'P' : S.period + '.'} — ${team.short}: ${who}` });
  if (scorer) scorer.celebrate = 3.5;
  S.phase = 'goal'; S.phaseT = S.training ? 2.2 : 3; S.recAfterGoal = 0; S.goalSide = s; S.goalTeam = team; S.goalScorer = scorer;
  sound.horn(); sound.cheer(1); if (H.goalFx) H.goalFx(team);
  showBanner('GÓL!', `${team.name} · ${who}`, team.css);
  addFeed(`⚽ GÓL ${S.score[0]}:${S.score[1]} — ${who}`, team.css);
  updateScoreUI();
}
function endPeriod() {
  S.clock = 0; sound.whistle(0.9);
  const tie = S.score[0] === S.score[1];
  if (S.period >= 3 && !(S.period === 3 && tie)) return endGame();
  S.period++;
  S.clock = S.period > 3 ? Math.max(60, S.periodLen / 2) : S.periodLen;
  for (const t of teams) t.dir *= -1;
  S.phase = 'break'; S.phaseT = 3.5;
  showBanner(S.period > 3 ? 'PRODLOUŽENÍ' : `${S.period - 1}. TŘETINA`, S.period > 3 ? 'Náhlá smrt – rozhodne první gól' : `Konec třetiny · ${S.score[0]}:${S.score[1]}`, '#fff');
  addFeed(`Konec ${S.period - 1}. třetiny`, '#9ca3af');
}
function endGame() {
  S.phase = 'end'; sound.horn();
  if (H.end) H.end();
}

function step(dt) {
  S.time += dt;
  for (const p of allPlayers) { p.noPick -= dt; p.stealCd -= dt; p.swing = Math.max(0, p.swing - dt * 3); p.block = Math.max(0, p.block - dt); p.blockCd -= dt; p.poke = Math.max(0, p.poke - dt); if (p.throwT > 0) p.throwT -= dt; if (p.oneT > 0 && (p.oneT -= dt) <= 0 && ball.owner !== p) p.charge = 0; if (p.down > 0) p.down -= dt; if (p.svK === 2 && p.down > 0) p.dive = Math.sign(p.dive) * Math.max(0.001, p.down / GK_DOWN); else p.dive *= Math.exp(-3 * dt); p.celebrate = Math.max(0, p.celebrate - dt); p.dekeCd -= dt; p.faked = Math.max(0, p.faked - dt); if (p.deke) updateDeke(p, dt); }
  S.phaseT -= dt;
  const playMode = S.mode === 'play';
  if (S.phase === 'intro') {
    for (const p of allPlayers) p.manual = false;
    if (S.phaseT <= 0) { faceoffPositions(); S.phase = 'faceoff'; S.phaseT = faceoffCountdown(); showBanner('1. TŘETINA', `${teams[0].name} × ${teams[1].name}`, '#fff'); }
  } else if (S.phase === 'faceoff') {
    // odpočítávání buly 3-2-1, pak písknutí
    for (const p of allPlayers) { p.manual = false; p.urg = 0.5; }
    const n = Math.ceil(S.phaseT);
    if (playMode && teams.some(t => t.human) && !S.training && n <= 3 && n !== S.cdShown) { S.cdShown = n; showBanner(String(n), 'BULY · po písknutí zmáčkni Q', '#f2c80f'); sound.hit(0.12); }
    if (S.phaseT <= 0 && S.training) trainingGo();
    else if (S.phaseT <= 0) {
      S.phase = 'buly'; S.bulyT = 0; S.cdShown = 0; sound.whistle();
      // reakce soupeřova centra (těžší obtížnost = rychlejší)
      // soupeřův centr potřebuje chvilku na reakci (0,4–0,85 s), takže máš reálnou šanci buly vyhrát
      S.bulyAI = teams.map(() => rand(0.4, 0.85) * (playMode && teams.some(t => t.human) ? clamp(1.4 - 0.5 * S.diff, 0.8, 1.2) : 1));
      if (playMode) {
        for (const t of teams) if (t.human) {
          if (t.falseStart) S.bulyAI[t.id] = 99;
          else if (t.earlyQ) { t.earlyQ = false; S.bulyAI[t.id] = 0.05; }
          else { S.bulyAI[t.id] = 99; showBanner('Q!', 'teď!', '#f2c80f', t.id); }
        }
        for (const t of teams) if (t.human && t.falseStart) { const o = teams[1 - t.id]; S.bulyAI[o.id] = o.falseStart ? rand(0, 0.3) : 0; if (o.falseStart) S.bulyAI[t.id] = rand(0, 0.3); }
      }
    }
  } else if (S.phase === 'buly') {
    for (const p of allPlayers) { p.manual = false; p.urg = 0.5; }
    S.bulyT += dt;
    const r = S.bulyAI, w = r[0] <= r[1] ? 0 : 1;
    if (S.bulyT >= Math.min(r[0], r[1])) winFaceoff(teams[w]);
    else if (S.bulyT > 2.5) winFaceoff(teams[Math.random() < 0.5 ? 0 : 1]);   // nikdo nezmáčkl Q
  } else if (S.phase === 'live') {
    if (playMode && !S.training) { S.clock -= dt; if (S.clock <= 0) endPeriod(); }
    if (ball.owner) S.poss[ball.owner.team.id] += dt;
    for (const p of allPlayers) if (p.shot) updateShot(p, dt);
    if (!S.training) updateSubs(dt);
    if (playMode) for (const t of teams) {
      if (!t.human) continue;
      t.switchT = (t.switchT || 0) - dt;
      const c = t.ctrl;
      if (t.switchT <= 0 && c && ball.owner !== c && !(ball.owner && ball.owner.team === t) && ball.intended !== c && !(c.deke && c.deke.kind === 'n')) {
        t.switchT = 0.4;
        let best = c, bd = Math.hypot(c.x - ball.x, c.z - ball.z) - 2;
        for (const q of t.players) { if (q.goalie || q.subbing) continue; const d = Math.hypot(q.x - ball.x, q.z - ball.z); if (d < bd) { bd = d; best = q; } }
        t.ctrl = best;
      }
      humanControl(t, dt);
    }
    teamAI(teams[0], dt); teamAI(teams[1], dt);
  } else if (S.phase === 'goal') {
    for (const p of allPlayers) {
      p.manual = false;
      if (S.goalScorer && p.team === S.goalTeam && !p.goalie) { const sc = S.goalScorer; p.tx = sc === p ? p.x + p.vx * 0.2 : sc.x; p.tz = sc === p ? p.z + p.vz * 0.2 : sc.z; p.urg = 0.8; }
      else { p.tx = p.x * 0.995; p.tz = p.z * 0.995; p.urg = 0.3; }
    }
    if (S.phaseT <= 0) {
      if (S.training) startFaceoff(); else if (playMode && !H.noReplay && REC.length > 90) startReplay(); else if (playMode && S.period > 3) endGame(); else startFaceoff();
    }
  } else if (S.phase === 'break') {
    for (const p of allPlayers) { p.manual = false; p.urg = 0.4; }
    if (S.phaseT <= 0) startFaceoff();
  } else if (S.phase === 'end') {
    for (const p of allPlayers) { p.manual = false; p.tx = p.x; p.tz = p.z; }
  }
  if (S.phase !== 'faceoff' && S.phase !== 'buly') for (const p of allPlayers) movePlayer(p, dt);
  separate();
  if (S.phase !== 'faceoff' && S.phase !== 'buly') { refsAI(); for (const r of refs) movePlayer(r, dt); }
  else for (const r of refs) {                                             // při buly rozhodčí stojí (bez zbytkové rychlosti) a dívá se k vhazování
    r.vx *= Math.exp(-12 * dt); r.vz *= Math.exp(-12 * dt); if (Math.hypot(r.vx, r.vz) < 0.05) r.vx = r.vz = 0;
    r.f += angDiff(r.f, Math.atan2(ball.x - r.x, ball.z - r.z)) * (1 - Math.exp(-4 * dt));
  }
  stepBall(dt);
  if (playMode && !H.noReplay && (S.phase === 'live' || S.phase === 'goal')) record();
  if (S.phase === 'live') interactions(dt);
  if (S.training && S.phase === 'live') trainingCheck(dt);
}

// =====================================================================
//  ANIMACE, KAMERA, HUD
// =====================================================================
// ---------- záznam gólu ----------
const REC = []; let recTick = 0;
// klička v jednom čísle: ±(druh × 1000 + průběh × 999), znaménko = strana
const dekeCode = p => p.deke ? p.deke.side * (DEKE_I[p.deke.kind] * 1000 + Math.round(Math.min(1, p.deke.t / p.deke.dur) * 999)) : 0;
const dekeOf = v => { if (!v) return null; const a = Math.abs(v), kind = DEKE_K[Math.floor(a / 1000)]; return kind ? { kind, t: (a % 1000) / 999, dur: 1, side: Math.sign(v), view: true } : null; };
// zákrok brankáře ve snímku: znaménko = strana, celá část / 2 = druh, zbytek = doznívání
const diveCode = p => Math.sign(p.dive || 0) * ((p.svK || 0) * 2 + Math.min(0.999, Math.abs(p.dive || 0)));
const diveOf = v => { const a = Math.abs(v || 0), k = Math.floor(a / 2); return [Math.sign(v || 0) * (a - k * 2), k]; };
const snapP = p => [p.x, p.z, p.f, p.vx, p.vz, p.anim, p.swing, p.charge, diveCode(p), p.celebrate, ball.owner === p ? 1 : 0, p.bx, p.bz, p.drib, p.block, p.poke, p.tw || 0, dekeCode(p)];
function record() {
  if (++recTick % 2) return;
  REC.push({ who: everyone.slice(), p: everyone.map(snapP), b: [ball.x, ball.y, ball.z] });
  if (REC.length > 600) REC.shift();
  if (S.phase === 'goal') S.recAfterGoal++;
}
function startReplay() {
  const after = S.recAfterGoal, end = REC.length - after + Math.min(after, 50), start = Math.max(0, REC.length - after - 210);
  S.replay = REC.slice(start, end); S.replayT = 0; S.phase = 'replay'; S.camSnap = true;
  ball.owner = null; ball.vx = ball.vz = ball.vy = 0;
  if (H.replay) H.replay(true);
}
function endReplay() {
  if (S.phase !== 'replay') return;
  if (H.replay) H.replay(false); REC.length = 0; S.camSnap = true;
  for (const p of allPlayers) { p.rOwn = 0; p.deke = null; }
  if (S.period > 3) endGame(); else startFaceoff();
}
function applyReplay(t) {
  const i = Math.floor(t), k = t - i, A = S.replay[i], B = S.replay[Math.min(i + 1, S.replay.length - 1)];
  A.who.forEach((p, j) => {
    if (!everyone.includes(p)) return;
    const jb = B.who.indexOf(p), a = A.p[j], b = jb >= 0 ? B.p[jb] : a;
    p.x = lerp(a[0], b[0], k); p.z = lerp(a[1], b[1], k); p.f = a[2] + angDiff(a[2], b[2]) * k;
    p.vx = lerp(a[3], b[3], k); p.vz = lerp(a[4], b[4], k); p.anim = lerp(a[5], b[5], k);
    p.swing = a[6]; p.charge = a[7]; [p.dive, p.svK] = diveOf(a[8]); p.celebrate = a[9];
    p.rOwn = a[10]; p.bx = lerp(a[11], b[11], k); p.bz = lerp(a[12], b[12], k); p.drib = lerp(a[13], b[13], k); p.block = a[14] || 0; p.poke = a[15] || 0; p.tw = a[16] || 0; p.deke = dekeOf(a[17] || 0);
  });
  ball.x = lerp(A.b[0], B.b[0], k); ball.y = lerp(A.b[1], B.b[1], k); ball.z = lerp(A.b[2], B.b[2], k);
}

// =====================================================================
//  OVLÁDÁNÍ ČLOVĚKEM (klávesy přicházejí z prohlížeče, online přes server)
// =====================================================================
// mv = směr pohybu ve světě (šipky přepočtené podle kamery), délka 0 nebo 1
function setMove(tid, x, z, sprint, ax = 0, ay = 0) {
  const t = teams[tid]; if (!t) return;
  const l = Math.hypot(x, z);
  t.in.mv = l > 0.01 ? [x / l, z / l] : [0, 0]; t.in.sprint = !!sprint;
  t.in.aim = [Math.sign(+ax || 0), Math.sign(+ay || 0)];                // šipky tak, jak je hráč drží (pro míření střely)
}
function clearInput(tid) { const t = teams[tid]; if (t) { const mv = [0, 0]; Object.assign(t.in, newInput(), { mv }); } }
function manualSub(t, pref) {
  if (!t || t.players.some(p => p.subbing)) return;
  const tired = pref || t.players.filter(p => !p.goalie && p !== ball.owner).sort((a, b) => a.energy - b.energy)[0];
  callSub(t, tired);
}
function press(tid, code) {
  const t = teams[tid]; if (!t || !isH(tid)) return;
  const input = t.in;
  if (code === 'Space') input.space = true;
  if (!S.training && code === 'KeyU') { t.autoSub = t.autoSub === false; addFeed(`Střídání: ${t.autoSub ? 'automatické' : 'ruční'}`, '#9ca3af', tid); return; }
  if (!S.training && code === 'KeyR') { manualSub(t); return; }
  if (!S.training && code === 'KeyQ' && (S.phase === 'faceoff' || S.phase === 'buly')) {
    if (S.phase === 'faceoff') {
      if (S.phaseT <= 0.2) t.earlyQ = true;   // těsně před písknutím se počítá jako bleskový start
      else { t.falseStart = true; showBanner('PŘEDČASNĚ!', 'Q až po písknutí rozhodčího', '#ef4444', tid); }
    }
    else if (S.bulyAI[tid] === 99 && !t.falseStart) {
      // vyhraje, kdo zareaguje dřív (rychlá reakce má i malý bonus)
      const mine = S.bulyT * 0.8, theirs = S.bulyAI[1 - tid];
      if (mine < theirs) winFaceoff(t); else S.bulyAI[tid] = mine + 1;
    }
    return;
  }
  if (S.phase !== 'live') return;
  if (code === 'KeyQ' && ball.owner && ball.owner.goalie && ball.owner.team === t) { if (ball.owner.down <= 0.2) goalieThrow(ball.owner, null); return; }
  const p = t.ctrl; if (!p) return;
  if (code === 'Space') {
    if (ball.owner === p) { input.charging = true; input.chargeT = 0; }
    else if (ball.intended === p && !ball.owner) { p.oneT = 1.2; p.oneTC = false; }   // střela z první: vystřelí hned po přijetí přihrávky
    else { pokeCheck(p); input.fDown = true; input.fT = 0; input.fKey = code; }   // ťuk = vypíchnutí hned, podržení = napadání
  }
  if (code === 'KeyE') { input.fDown = true; input.fT = 0; input.fKey = code; }
  // C: rychlá střela zápěstím – bez nápřahu, míček jen krátce stáhne a hned vystřelí
  if (code === 'KeyC' && ball.intended === p && !ball.owner) { p.oneT = 1.2; p.oneTC = true; }   // C před přijetím: rychlá střela z první
  if (code === 'KeyC' && ball.owner === p && !p.shot) { input.charging = false; p.charge = 0; quickShot(p); }   // i během nápřahu (ťuknutí mezerníku od spoluhráče online)
  // D s míčkem: jedna klávesa na všechny kličky (se šipkou hned, bez ní se čeká, jestli ji hráč podrží)
  if (code === 'KeyD' && ball.owner === p && !input.charging) {
    const k = arrowDeke(p, input.mv);
    if (k) startDeke(p, k[0], k[1]); else { input.dDown = true; input.dT = 0; }
  }
  // A/S/W: původní klávesy pro konkrétní kličku (otočka, široký dribling, prostrčení)
  if ((code === 'KeyA' || code === 'KeyS' || code === 'KeyW') && ball.owner === p && !input.charging) {
    const kind = { KeyA: 'a', KeyS: 'w', KeyW: 'n' }[code];
    const lat = latOf(p, input.mv[0], input.mv[1]);
    startDeke(p, kind, kind === 'w' && Math.abs(lat) > 0.3 ? Math.sign(lat) : 0);
  }
  // Q: s míčkem přihrávka směrem, který míří šipky; bez míčku přepnutí hráče
  if (code === 'KeyQ') { if (ball.owner === p) qPass(p); else cycleSwitch(t, p); }
}
// rychlá střela zápěstím (ťuknutí mezerníku nebo C)
function quickShot(p) {
  const A = shotAim(p, 0.5);
  startShot(p, 0.8, A.z, A.h, 0.09, 'wrist'); p.shot.down = 0.09; p.shot.human = true;
}
function release_(tid, code) {
  const t = teams[tid]; if (!t) return;
  const input = t.in;
  if (code === 'Space') input.space = false;
  if (code === 'KeyD' && input.dDown) {
    input.dDown = false;
    const p = t.ctrl;
    if (p && ball.owner === p && !input.charging && S.phase === 'live' && isH(tid)) { const k = arrowDeke(p, input.mv) || [autoDeke(p), 0]; startDeke(p, k[0], k[1]); }
  }
  if (input.fDown && code === input.fKey) {
    input.fDown = false;
    const p = t.ctrl;
    if (code === 'KeyE' && p && input.fT < 0.2 && ball.owner !== p && S.phase === 'live' && isH(tid)) pokeCheck(p);
  }
  if (code === 'Space' && input.charging) {
    input.charging = false;
    const p = t.ctrl;
    if (p && ball.owner === p && S.phase === 'live' && isH(tid)) {
      const slap = input.chargeT >= 0.22;
      if (!p.shot && slap) {
        const power = clamp(0.6 + (input.chargeT - 0.2) / 0.8 * 0.4, 0.6, 1), A = shotAim(p, 0.15 + power * 0.75);
        startShot(p, power, A.z, A.h, p.charge < 0.25 ? 0.12 : 0); p.shot.human = true;
      } else if (!p.shot) quickShot(p);
    }
    if (p && !p.shot) p.charge = 0;
  }
}

// =====================================================================
//  NOVÝ ZÁPAS
// =====================================================================
// c = { humans: [id týmu, …], len, diff, training: { att, def } | null }
function newMatch(c) {
  S.training = c.training ? { att: c.training.att, def: c.training.def, n: 0, t: 0, lost: 0 } : null;
  S.mode = 'play'; S.periodLen = c.len; S.clock = c.len; S.period = 1; S.diff = c.diff;
  S.score = [0, 0]; S.shots = [0, 0]; S.saves = [0, 0]; S.poss = [0, 0]; S.log = []; S.speed = 1; S.paused = false;
  REC.length = 0;
  teams[0].dir = 1; teams[1].dir = -1;
  const anyH = c.humans.length > 0;
  for (const t of teams) {
    Object.assign(t, { human: c.humans.includes(t.id), ctrl: null, in: newInput(), passTarget: null, aimDir: null, aimT: 0, switchT: 0, autoSub: true, falseStart: false, earlyQ: false });
    const nField = S.training ? (t.id === 0 ? S.training.att : S.training.def) : 5;
    t.players = [t.roster[0], ...t.roster.slice(1).sort((a, b) => (a.home ?? 0) - (b.home ?? 0)).slice(0, nField)];
    t.bench = t.roster.filter(p => !t.players.includes(p)); t.nextIn = null; t.subCd = 0;
    // v tréninku útočníci hrají jako centr a křídla, obránci jako obránci a centr
    const roles = S.training ? (t.id === 0 ? [2, 3, 4] : [0, 1, 2]) : [0, 1, 2, 3, 4];
    t.players.slice(1).forEach((p, i) => { p.role = roles[i]; if (H.stick) H.stick(p, true); });
    seatBench(t);
  }
  rebuildLists();
  for (const t of teams) for (const p of t.roster) {
    p.energy = 1; p.subbing = false; p.shot = null; p.charge = 0;
    p.goals = 0; p.assists = 0;
  }
  seedSkills(c.seed, anyH);
  startFaceoff();
  if (!S.training) { S.phase = 'intro'; S.phaseT = c.intro ?? 5; }
}
// forma hráčů; se semínkem (online) stejná u hostitele i spoluhráče
function seedSkills(seed, anyH = teams.some(t => t.human)) {
  const r = seed ? seededRng(seed + '/skill') : () => Math.random();
  for (const t of teams) for (const p of t.roster) {
    p.skill = (0.92 + 0.16 * r()) * (anyH ? (t.human ? 1.06 : S.diff) : 1);
    p.diffF = anyH && !t.human ? 0.9 + 0.12 * S.diff : 1;   // Lehká 0.98, Normální 1.01, Těžká 1.05
  }
}
// předpověď pohybu vlastního hráče u spoluhráče: stejná fyzika jako na hostiteli, jeden hráč, jeden krok
function predictMove(p, mvx, mvz, dt) { p.manual = true; p.mvx = mvx; p.mvz = mvz; p.deke = null; p.faked = 0; movePlayer(p, dt); }
// menu: AI × AI na pozadí
function demo() {
  S.mode = 'menu'; S.training = null; S.paused = false; S.speed = 1; S.period = 1; S.score = [0, 0];
  for (const t of teams) { t.human = false; t.ctrl = null; t.in = newInput(); t.passTarget = null; }
  for (const p of allPlayers) { p.skill = rand(0.92, 1.08); p.diffF = 1; }
  startFaceoff();
}

// =====================================================================
//  SNÍMEK STAVU PRO SÍŤ (Int16, ~0,6 kB; stejný kód kóduje na serveru a dekóduje v prohlížeči)
// =====================================================================
const PH = ['intro', 'faceoff', 'buly', 'live', 'goal', 'break', 'end', 'replay'];
const HDR = 37, PF = 21;
const keyOf = p => !p ? -1 : p.team.id === 2 ? 32 + p.home : p.team.id * 16 + p.home;
const byKey = k => k < 0 ? null : k >= 32 ? refs[k - 32] : teams[k >> 4] && teams[k >> 4].roster[k & 15];
const q = v => { v = Math.round(v); return v > 32767 ? 32767 : v < -32767 ? -32767 : v || 0; };
const TAU = Math.PI * 2;
function encodeSnap() {
  const list = everyone, a = new Int16Array(HDR + list.length * PF);
  let i = 0;
  a[i++] = PH.indexOf(S.phase); a[i++] = q(S.phaseT * 100); a[i++] = q(S.clock * 10); a[i++] = S.period;
  a[i++] = S.score[0]; a[i++] = S.score[1]; a[i++] = S.shots[0]; a[i++] = S.shots[1]; a[i++] = S.saves[0]; a[i++] = S.saves[1];
  a[i++] = q(S.poss[0]); a[i++] = q(S.poss[1]);
  a[i++] = q(ball.x * 100); a[i++] = q(ball.y * 1000); a[i++] = q(ball.z * 100); a[i++] = q(ball.vx * 100); a[i++] = q(ball.vy * 100); a[i++] = q(ball.vz * 100);
  a[i++] = keyOf(ball.owner); a[i++] = keyOf(ball.intended);
  a[i++] = keyOf(teams[0].ctrl); a[i++] = keyOf(teams[1].ctrl); a[i++] = keyOf(teams[0].passTarget); a[i++] = keyOf(teams[1].passTarget);
  for (const t of teams) for (let k = 0; k < 6; k++) a[i++] = t.players[k] ? t.players[k].home : -1;
  a[i++] = list.length;
  for (const p of list) {
    a[i++] = keyOf(p); a[i++] = q(p.x * 100); a[i++] = q(p.z * 100); a[i++] = q(Math.atan2(Math.sin(p.f), Math.cos(p.f)) * 10000);
    a[i++] = q(p.vx * 100); a[i++] = q(p.vz * 100); a[i++] = q(p.swing * 1000); a[i++] = q(p.charge * 1000); a[i++] = q(diveCode(p) * 1000);
    a[i++] = q(p.celebrate * 100); a[i++] = q(((p.drib % TAU) + TAU) % TAU * 1000); a[i++] = q(p.bx * 1000); a[i++] = q(p.bz * 1000);
    a[i++] = q(p.block * 1000); a[i++] = q(p.poke * 1000); a[i++] = q((p.tw || 0) * 1000); a[i++] = q((p.throwT || 0) * 1000); a[i++] = q(Math.min(p.trackT || 0, 300) * 100);
    a[i++] = (p.subbing ? 1 : 0) | (p.shot ? (p.shot.kind === 'wrist' ? 2 : 4) : 0) | (p.oneT > 0 ? 8 : 0) | (p.throwTo ? 16 : 0);
    a[i++] = q(p.energy * 1000); a[i++] = dekeCode(p);
  }
  return a;
}
function decodeSnap(buf) {
  const a = buf instanceof Int16Array ? buf : new Int16Array(buf.buffer ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf);
  let i = 0;
  const o = { phase: PH[a[i++]] || 'live', phaseT: a[i++] / 100, clock: a[i++] / 10, period: a[i++], score: [a[i++], a[i++]], shots: [a[i++], a[i++]], saves: [a[i++], a[i++]], poss: [a[i++], a[i++]] };
  o.ball = { x: a[i++] / 100, y: a[i++] / 1000, z: a[i++] / 100, vx: a[i++] / 100, vy: a[i++] / 100, vz: a[i++] / 100 };
  o.owner = a[i++]; o.intended = a[i++]; o.ctrl = [a[i++], a[i++]]; o.passTarget = [a[i++], a[i++]];
  o.lineup = [[], []]; for (const L of o.lineup) for (let k = 0; k < 6; k++) { const v = a[i++]; if (v >= 0) L.push(v); }
  const n = a[i++]; o.p = new Map();
  for (let j = 0; j < n; j++) {
    const k = a[i++];
    o.p.set(k, { x: a[i++] / 100, z: a[i++] / 100, f: a[i++] / 10000, vx: a[i++] / 100, vz: a[i++] / 100, swing: a[i++] / 1000, charge: a[i++] / 1000, dive: a[i++] / 1000,
      celebrate: a[i++] / 100, drib: a[i++] / 1000, bx: a[i++] / 1000, bz: a[i++] / 1000, block: a[i++] / 1000, poke: a[i++] / 1000, tw: a[i++] / 1000, throwT: a[i++] / 1000,
      trackT: a[i++] / 100, flags: a[i++], energy: a[i++] / 1000, dk: a[i++] });
  }
  return o;
}

// převzetí rozehraného zápasu ze snímku (online: když zakladatel vypadne, simulaci převezme jiný prohlížeč)
// předpoklad: týmy už jsou sestavené (setupTeams) a zápas založený (newMatch); AI si vnitřní stav dopočítá sama
function adoptSnap(o, tSec, log) {
  S.phase = o.phase; S.phaseT = o.phaseT; S.clock = o.clock; S.period = o.period; S.time = tSec;
  S.score = o.score.slice(); S.shots = o.shots.slice(); S.saves = o.saves.slice(); S.poss = o.poss.slice();
  if (log) S.log = log.map(l => ({ team: teams[l.tid], text: l.text })).filter(l => l.team);
  teams.forEach((t, ti) => {
    const on = o.lineup[ti].map(h => t.roster[h]).filter(Boolean);
    if (on.length) { t.players = on; t.bench = t.roster.filter(p => !on.includes(p)); }
  });
  rebuildLists();
  for (const p of everyone) {
    const d = o.p.get(keyOf(p)); if (!d) continue;
    p.x = d.x; p.z = d.z; p.f = d.f; p.vx = d.vx; p.vz = d.vz; p.swing = d.swing; p.charge = d.charge;
    [p.dive, p.svK] = diveOf(d.dive); p.celebrate = d.celebrate; p.bx = d.bx; p.bz = d.bz; p.drib = d.drib;
    if (d.energy > 0) p.energy = d.energy;
    p.shot = null; p.deke = null; p.throwTo = null; p.down = 0;
  }
  ball.x = o.ball.x; ball.y = o.ball.y; ball.z = o.ball.z; ball.vx = o.ball.vx; ball.vy = o.ball.vy; ball.vz = o.ball.vz;
  ball.speed = Math.hypot(ball.vx, ball.vz); ball.inGoal = 0; ball.checked.clear();
  const own = byKey(o.owner); ball.owner = own && everyone.includes(own) ? own : null; ball.intended = byKey(o.intended) || null;
  if (ball.owner) { ball.last = ball.owner; ball.shot = false; }
  teams.forEach((t, ti) => { const c = byKey(o.ctrl[ti]); t.ctrl = c && t.players.includes(c) ? c : t.ctrl; });
}

return {
  S, ball, teams, refs, allPlayers, everyone, REC, isH, step, adoptSnap, setupTeams, teamSpec, newMatch, seedSkills, predictMove, demo, startFaceoff, faceoffPositions,
  endReplay, applyReplay, seatBench, rebuildLists, press, release: release_, setMove, clearInput, manualSub, shotAim, passAim, isHumanGoalie,
  encodeSnap, decodeSnap, keyOf, byKey, trainingLabel, PH, dekeOf, startDeke, arrowDeke, diveOf,
};
}
