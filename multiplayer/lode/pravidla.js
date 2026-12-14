// =====================================================================
//  LODĚ – pravidla. Stejný soubor používá prohlížeč (js/pravidla.js) i živý server (multiplayer/lode/pravidla.js).
//  Pole 0–99 = řádek * 10 + sloupec. Loď = [sloupec, řádek, směr] (0 vodorovně, 1 svisle), délku určuje pořadí ve flotile.
//  Lodě se nesmějí dotýkat ani rohem. Záznam střely: [kdo, pole, 0 voda | 1 zásah] nebo [kdo, pole, 2, číslo lodi, x, y, směr].
// =====================================================================
export const N = 10;
export const FLEETS = { klasik: [5, 4, 3, 3, 2], sesit: [4, 3, 3, 2, 2, 2, 1, 1, 1, 1] };
export const TYPES = { klasik: ['letadlova', 'bitevni', 'kriznik', 'ponorka', 'torpedo'], sesit: ['bitevni', 'kriznik', 'ponorka', 'torpedo', 'torpedo', 'torpedo', 'clun', 'clun', 'clun', 'clun'] };
export const fleetName = f => Object.hasOwn(FLEETS, f) ? f : 'klasik';
export const coord = c => 'ABCDEFGHIJ'[c % N] + (Math.floor(c / N) + 1);
export function cells([x, y, d], l) { const o = []; for (let i = 0; i < l; i++) o.push(d ? (y + i) * N + x : y * N + x + i); return o; }
export const inside = ([x, y, d], l) => [x, y].every(v => Number.isInteger(v) && v >= 0 && v < N) && (d === 0 || d === 1) && (d ? y : x) + l <= N;
export function halo(cs) {
  const o = new Set();
  for (const c of cs) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const x = c % N + i, y = Math.floor(c / N) + j; if (x >= 0 && y >= 0 && x < N && y < N) o.add(y * N + x); }
  for (const c of cs) o.delete(c); return [...o];
}
// vejde se loď i na místo s? (ostatní lodě v poli ships, prázdná místa = null)
export function fits(fleet, ships, i, s) {
  const L = FLEETS[fleet]; if (!inside(s, L[i])) return false;
  const a = cells(s, L[i]), no = new Set([...a, ...halo(a)]);
  return ships.every((q, k) => k === i || !q || cells(q, L[k]).every(c => !no.has(c)));
}
export const validFleet = (fleet, ships) => Array.isArray(ships) && ships.length === FLEETS[fleet].length && ships.every(s => Array.isArray(s) && s.length === 3) && ships.every((s, i) => fits(fleet, ships, i, s));
export function randomFleet(fleet, rnd = Math.random) {
  const L = FLEETS[fleet];
  for (; ;) {
    const ships = []; let ok = true;
    for (let i = 0; i < L.length && ok; i++) {
      ok = false;
      for (let k = 0; k < 200; k++) { const s = [Math.floor(rnd() * N), Math.floor(rnd() * N), rnd() < .5 ? 0 : 1]; if (fits(fleet, ships, i, s)) { ships.push(s); ok = true; break; } }
    }
    if (ok) return ships;
  }
}
// co je o jedné ploše veřejně známo: 0 neznámé, 1 voda, 2 zásah, 3 potopená loď, 4 jistá voda kolem potopené
export class Know {
  constructor(fleet) { this.fleet = fleet; this.a = new Uint8Array(N * N); this.sunk = []; }
  apply(e) {
    this.a[e[1]] = e[2] ? 2 : 1; if (e[2] !== 2) return [];
    const cs = cells([e[4], e[5], e[6]], FLEETS[this.fleet][e[3]]); for (const c of cs) this.a[c] = 3; this.sunk.push(e[3]);
    const h = halo(cs).filter(c => !this.a[c]); for (const c of h) this.a[c] = 4; return h;
  }
  free(c) { return Number.isInteger(c) && c >= 0 && c < N * N && this.a[c] === 0; }
  get open() { const o = []; for (let c = 0; c < N * N; c++) if (!this.a[c]) o.push(c); return o; }
  get done() { return this.sunk.length === FLEETS[this.fleet].length; }
}
// plocha se skutečnými loděmi – zná ji jen ten, kdo partii rozhoduje
export class Board extends Know {
  constructor(fleet, ships) { super(fleet); this.ships = ships; this.hp = [...FLEETS[fleet]]; this.at = new Int8Array(N * N).fill(-1); ships.forEach((s, i) => { for (const c of cells(s, FLEETS[fleet][i])) this.at[c] = i; }); }
  shoot(by, c) { if (!this.free(c)) return null; const i = this.at[c], e = i < 0 ? [by, c, 0] : --this.hp[i] ? [by, c, 1] : [by, c, 2, i, ...this.ships[i]]; this.apply(e); return e; }
}
