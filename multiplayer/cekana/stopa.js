// Na obnově: ve sněhu se stopy větví, drž se té, kterou máš zadanou.
import { rng, int, shuffle } from './rng.js';
import { proud } from './proud.js';

export const STOPY = {
  srnci: 'srnčí', jeleni: 'jelení', cerna: 'černé zvěře', mufloni: 'mufloní', liska: 'lišky',
  zajic: 'zajíce', jezevec: 'jezevce', kuna: 'kuny', bazant: 'bažanta', pes: 'psa',
};
const PODOBNE = { srnci: ['mufloni', 'jeleni'], jeleni: ['cerna', 'srnci'], cerna: ['jeleni', 'mufloni'], mufloni: ['srnci', 'jeleni'],
  liska: ['pes', 'kuna'], zajic: ['kuna', 'liska'], jezevec: ['pes', 'kuna'], kuna: ['zajic', 'jezevec'], bazant: ['zajic', 'kuna'] };
const CILE = Object.keys(PODOBNE);
export const stopa = proud({
  id: 'stopa', limit: 110000, body: 60, chyba: 30, gapZle: 1500, zacatek: 2600,
  gap: (u, i) => (u[i + 1] && u[i + 1].cil !== u[i].cil ? 2300 : 950),
  ukoly(seed) {
    const r = rng(seed), cile = shuffle(r, CILE).slice(0, 3), out = [];
    for (let i = 0; i < 15; i++) {
      const cil = cile[Math.floor(i / 5)], lehke = i % 5 < 2 && i < 10;
      const vse = Object.keys(STOPY).filter(z => z !== cil);
      let jine = lehke ? shuffle(r, vse.filter(z => !PODOBNE[cil].includes(z))).slice(0, 2) : [...PODOBNE[cil]];
      const l = shuffle(r, [cil, ...jine]);
      out.push({ cil, l, ok: l.indexOf(cil), d: Math.round(5200 - i * 170), seed: int(r, 1e6) });
    }
    return out;
  },
});
