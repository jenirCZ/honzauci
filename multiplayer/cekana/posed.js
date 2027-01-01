// Na posedu: poznej zvěř a rozhodni, jestli ji smíš lovit (datum, denní doba, druh).
import { rng, int, pick, shuffle } from './rng.js';
import { proud } from './proud.js';
import { ZVER, smi } from './zver-data.js';

export const CAST = ['vecer', 'noc', 'rano'];
const DNI = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const DEN = ['srnec', 'srna', 'jelen', 'lan', 'danek', 'muflon', 'liska', 'kanec', 'lonchak', 'bachyne', 'jezevec', 'zajic', 'pes', 'clovek', 'vlk'];
export const posed = proud({
  id: 'posed', limit: 120000, body: 50, chyba: 40, gapZle: 1700, zacatek: 2600, propadne: 1,
  gap: (u, i) => (u[i + 1] && u[i + 1].c !== u[i].c ? 3000 : 800),
  ukoly(seed) {
    const r = rng(seed), out = [];
    for (let c = 0; c < 3; c++) {
      const m = int(r, 12), den = (m + 1) * 100 + 1 + int(r, DNI[m]), noc = c === 1;
      const ano = DEN.filter(z => smi(z, den, noc).ok), ne = DEN.filter(z => !smi(z, den, noc).ok);
      const dobre = 3, a = shuffle(r, ano), n = shuffle(r, ne), six = [];
      for (let k = 0; k < dobre; k++) six.push(a[k % a.length]);
      for (let k = 0; k < 6 - dobre; k++) six.push(n[k]);
      for (const z of shuffle(r, six)) {
        const k = out.length;
        out.push({ c, den, noc, z, ok: smi(z, den, noc).ok ? 1 : 0, d: Math.round(4300 - k * 95), smer: r() < 0.5 ? 1 : -1, y: r(), v: pick(r, [0.8, 1, 1.15]) });
      }
    }
    return out;
  },
});
export { ZVER, smi };
