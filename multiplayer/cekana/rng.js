// Semínkový generátor – telefon i server z jednoho čísla složí stejnou hru.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
export const int = (r, n) => Math.floor(r() * n);
export const pick = (r, a) => a[int(r, a.length)];
export function shuffle(r, a) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = int(r, i + 1); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
export const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
