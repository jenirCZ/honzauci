// Matematika, která vyjde na chlup stejně v každém telefonu i na serveru (Math.sin se mezi prohlížeči liší v posledních bitech).
export const PI2 = 6.283185307179586;
export function sin(x) {
  x -= PI2 * Math.floor(x / PI2); let z = 1; if (x > 3.141592653589793) { x -= 3.141592653589793; z = -1; } if (x > 1.5707963267948966) x = 3.141592653589793 - x;
  const q = x * x; return z * x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110)))));
}
export const cos = x => sin(x + 1.5707963267948966);
export const lerp = (a, b, t) => a + (b - a) * t;
export const mezi = (v, a, b) => v < a ? a : v > b ? b : v;
export const delka = (x, y) => Math.sqrt(x * x + y * y);
/** celé číslo v mezích – vstupy hráčů jsou vždycky celá čísla */
export const cele = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
