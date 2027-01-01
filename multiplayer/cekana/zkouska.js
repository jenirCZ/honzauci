// Myslivecká zkouška: 10 otázek, rychlejší správná odpověď dá víc bodů.
import { rng, shuffle } from './rng.js';
import { proud } from './proud.js';
import { OTAZKY } from './otazky.js';
export const zkouska = proud({
  id: 'zkouska', limit: 190000, body: 100, chyba: 0, gapZle: 900, zacatek: 1500,
  gap: () => 1700,
  ukoly(seed) {
    const r = rng(seed), okruhy = {};
    for (const q of shuffle(r, OTAZKY)) (okruhy[q[0]] ||= []).push(q);
    const vyber = [];
    while (vyber.length < 10) for (const k of shuffle(r, Object.keys(okruhy))) if (okruhy[k].length && vyber.length < 10) vyber.push(okruhy[k].pop());
    return vyber.map(q => { const o = shuffle(r, q.slice(2, 6)); return { k: q[0], q: q[1], o, ok: o.indexOf(q[2]), obr: q[6] || null, d: 15000 }; });
  },
});
