// Kam mířit, aby střela cíl potkala. Používá to pomocný kroužek ve hře i zkušební střelci v testech.
import { ZBR, propad } from './strelba.js';
import { HRY } from './hry.js';
import { ZVER, KACH } from './lov.js';
import { TERC } from './terce.js';
/** co se nesmí střílet */
export const zly = c => !!(c.zle || ZVER[c.k]?.zle || KACH[c.k]?.zle || c.k === 'slepice');
export function predsad(id, s, c) {
  const Z = ZBR[HRY[id].zbran], x = c.x - s.oko[0], y = c.y - s.oko[1], z = c.z - s.oko[2], p = Math.hypot(x, y, z), t = p / Z.v, q = ZVER[c.k], kx = id === 'bezici' ? .2 * c.sm : TERC[c.k] ? TERC[c.k].cx : q ? q.kx * (c.sm || 1) * (c.bok || 1) : 0;
  const X = x + (c.A ? 0 : (c.vx || 0) * t) + kx, Y = y + (c.vy || 0) * t - (Z.t === 'brok' ? 0 : propad(p, Z.v)), V = z + (c.vz || 0) * t; return { a: Math.atan2(X, V), b: Math.atan2(Y, Math.hypot(X, V)), p, c };
}
