// Kam mířit, aby střela cíl potkala. Používá to pomocný kroužek ve hře i zkušební střelci v testech.
import { cas, vyska } from './strelba.js';
import { HRY } from './hry.js';
import { ZVER, KACH } from './lov.js';
import { TERC } from './terce.js';
/** co se nesmí střílet */
export const zly = c => !!(c.zle || ZVER[c.k]?.zle || KACH[c.k]?.zle || c.k === 'slepice' || c.k === 'koroptev');
export function predsad(id, s, c) {
  const H = HRY[id], B = H.B, x = c.x - s.oko[0], y = c.y - s.oko[1], z = c.z - s.oko[2], q = ZVER[c.k], kx = id === 'bezici' ? .2 * c.sm : id === 'stovka' ? TERC[c.k].cx : q ? q.kx * (c.sm || 1) * (c.bok || 1) : 0; let p = Math.hypot(x, y, z), X, Y, V;
  for (let i = 0; i < 3; i++) { const t = cas(B, p); X = x + (c.vx || 0) * t + kx; Y = y + (c.vy || 0) * t; V = z + (c.vz || 0) * t; p = Math.hypot(X, Y, V); } Y -= vyska(B, p); return { a: Math.atan2(X, V), b: Math.atan2(Y, Math.hypot(X, V)), p, c };
}
/** kam se dívat, než cíl přiletí */
export const vychozi = s => { const c = s.cil; if (!c) return null; const x = c[0] - s.oko[0], y = c[1] - s.oko[1], z = c[2] - s.oko[2]; return [Math.atan2(x, z), Math.atan2(y, Math.hypot(x, z))]; };
