// Data zbraní, nákupu a výstroje – bez three.js, používá je hra i herní server (multiplayer/front/wdata.js je kopie).
const P_RIFLE = [[0, 1], [0, 1.1], [0.1, 1.3], [-0.1, 1.4], [0.2, 1.4], [0.3, 1.2], [-0.4, 1], [-0.6, 0.8], [-0.7, 0.5], [-0.5, 0.3], [0.5, 0.3], [0.9, 0.2], [1, 0.1], [0.7, 0.2], [-0.4, 0.2]];
const P_SMG = [[0, 1], [0.1, 1], [-0.1, 1.1], [0.2, 1], [-0.3, 0.8], [0.4, 0.6], [-0.4, 0.5], [0.5, 0.4], [-0.5, 0.4], [0.3, 0.3]];
const base = { headMul: 4, legMul: 0.75, adsMul: 0.3, spreadAir: 0.12 };
export const WEAPONS = {
  thompson: { ...base, name: 'Thompson M1A1', team: 'att', slot: 1, price: 1500, auto: true, rate: 0.086, dmg: 28, mag: 30, reserve: 120, reload: 3.0,
    spread: 0.006, spreadMove: 0.022, spreadShot: 0.007, spreadMax: 0.06, pattern: P_SMG, kick: 0.008, sound: 'smg', vel: 285, pen: 0.22, kill: 600, speed: 1.0, model: 'thompson' },
  mp40: { ...base, name: 'MP 40', team: 'def', slot: 1, price: 1350, auto: true, rate: 0.11, dmg: 29, mag: 32, reserve: 128, reload: 2.8,
    spread: 0.005, spreadMove: 0.02, spreadShot: 0.006, spreadMax: 0.055, pattern: P_SMG, kick: 0.007, sound: 'smg', vel: 390, pen: 0.24, kill: 600, speed: 1.0, model: 'mp40' },
  garand: { ...base, name: 'M1 Garand', team: 'att', slot: 1, price: 2300, auto: false, rate: 0.17, dmg: 52, headMul: 3.6, mag: 8, reserve: 48, reload: 2.6, clip: true,
    spread: 0.002, spreadMove: 0.05, spreadShot: 0.012, spreadMax: 0.05, pattern: [[0, 1.6]], kick: 0.016, sound: 'heavy', vel: 850, pen: 0.65, kill: 300, speed: 0.94, model: 'garand', adsFov: 48 },
  kar98: { ...base, name: 'Kar98k', team: 'def', slot: 1, price: 2000, auto: false, rate: 1.15, dmg: 92, headMul: 3, legMul: 0.85, mag: 5, reserve: 30, reload: 3.2, bolt: true,
    spread: 0.0012, spreadMove: 0.07, spreadShot: 0.0, spreadMax: 0.03, adsMul: 0.15, pattern: [[0, 2.4]], kick: 0.02, sound: 'heavy', vel: 760, pen: 0.75, kill: 300, speed: 0.95, model: 'kar98', adsFov: 40 },
  bar: { ...base, name: 'BAR M1918', team: 'att', slot: 1, price: 3100, auto: true, rate: 0.12, dmg: 44, headMul: 3.6, mag: 20, reserve: 80, reload: 3.1,
    spread: 0.003, spreadMove: 0.05, spreadShot: 0.01, spreadMax: 0.07, pattern: P_RIFLE, kick: 0.014, sound: 'heavy', vel: 850, pen: 0.7, kill: 300, speed: 0.86, model: 'bar' },
  stg44: { ...base, name: 'StG 44', team: 'def', slot: 1, price: 2700, auto: true, rate: 0.105, dmg: 35, mag: 30, reserve: 90, reload: 2.6,
    spread: 0.0035, spreadMove: 0.035, spreadShot: 0.006, spreadMax: 0.06, pattern: P_RIFLE, kick: 0.011, sound: 'rifle', vel: 685, pen: 0.5, kill: 300, speed: 0.92, model: 'stg44' },
  m3: { ...base, name: 'M3 Grease Gun', team: 'att', slot: 1, price: 1150, auto: true, rate: 0.133, dmg: 30, mag: 30, reserve: 120, reload: 3.0,
    spread: 0.0045, spreadMove: 0.018, spreadShot: 0.005, spreadMax: 0.045, pattern: P_SMG, kick: 0.006, sound: 'smg', vel: 280, pen: 0.22, kill: 600, speed: 1.02, model: 'm3' },
  ppsh: { ...base, name: 'PPŠ-41 (kořist)', team: 'def', slot: 1, price: 1650, auto: true, rate: 0.067, dmg: 24, mag: 71, reserve: 142, reload: 3.6,
    spread: 0.007, spreadMove: 0.024, spreadShot: 0.006, spreadMax: 0.07, pattern: P_SMG, kick: 0.006, sound: 'smg', vel: 490, pen: 0.25, kill: 600, speed: 0.98, model: 'ppsh' },
  trench: { ...base, name: 'Winchester M1897', team: null, slot: 1, price: 1700, auto: false, rate: 0.85, dmg: 19, pellets: 9, pelletSpread: 0.042, headMul: 2.5, legMul: 0.8, mag: 5, reserve: 25, reload: 3.4, pump: true,
    spread: 0, spreadMove: 0.012, spreadShot: 0, spreadMax: 0, adsMul: 0.85, spreadAir: 0.04, pattern: [[0, 2.2]], kick: 0.035, sound: 'shotgun', vel: 380, pen: 0.1, kill: 900, speed: 0.96, model: 'trench', adsFov: 62 },
  carbine: { ...base, name: 'M1 Carbine', team: 'att', slot: 1, price: 1100, auto: false, rate: 0.12, dmg: 36, headMul: 3.8, mag: 15, reserve: 60, reload: 2.4,
    spread: 0.003, spreadMove: 0.035, spreadShot: 0.01, spreadMax: 0.04, pattern: [[0, 1.1]], kick: 0.01, sound: 'rifle', vel: 600, pen: 0.4, kill: 300, speed: 1.0, model: 'carbine', adsFov: 52 },
  g43: { ...base, name: 'Gewehr 43', team: 'def', slot: 1, price: 2500, auto: false, rate: 0.18, dmg: 54, headMul: 3.6, mag: 10, reserve: 40, reload: 2.8,
    spread: 0.002, spreadMove: 0.05, spreadShot: 0.012, spreadMax: 0.05, pattern: [[0, 1.7]], kick: 0.017, sound: 'heavy', vel: 760, pen: 0.65, kill: 300, speed: 0.93, model: 'g43', adsFov: 48 },
  springfield: { ...base, name: 'Springfield M1903A4', team: 'att', slot: 1, price: 4200, auto: false, rate: 1.3, dmg: 110, headMul: 3, legMul: 0.85, mag: 5, reserve: 25, reload: 3.4, bolt: true, scope: true,
    spread: 0.045, spreadMove: 0.1, spreadShot: 0, spreadMax: 0.05, adsMul: 0.012, spreadAir: 0.2, pattern: [[0, 2.6]], kick: 0.024, sound: 'heavy', vel: 850, pen: 0.85, kill: 100, speed: 0.9, model: 'springfield', adsFov: 20 },
  kar98zf: { ...base, name: 'Kar98k ZF39', team: 'def', slot: 1, price: 4500, auto: false, rate: 1.25, dmg: 112, headMul: 3, legMul: 0.85, mag: 5, reserve: 25, reload: 3.4, bolt: true, scope: true,
    spread: 0.045, spreadMove: 0.1, spreadShot: 0, spreadMax: 0.05, adsMul: 0.012, spreadAir: 0.2, pattern: [[0, 2.6]], kick: 0.024, sound: 'heavy', vel: 760, pen: 0.85, kill: 100, speed: 0.9, model: 'kar98zf', adsFov: 20 },
  m1919: { ...base, name: 'Browning M1919A6', team: 'att', slot: 1, price: 4700, auto: true, rate: 0.11, dmg: 40, headMul: 3.6, mag: 100, reserve: 200, reload: 5.5,
    spread: 0.006, spreadMove: 0.09, spreadShot: 0.006, spreadMax: 0.08, pattern: P_RIFLE, kick: 0.012, sound: 'heavy', vel: 850, pen: 0.75, kill: 300, speed: 0.78, model: 'm1919' },
  mg42: { ...base, name: 'MG 42', team: 'def', slot: 1, price: 5200, auto: true, rate: 0.05, dmg: 38, mag: 50, reserve: 200, reload: 5.0,
    spread: 0.007, spreadMove: 0.1, spreadShot: 0.005, spreadMax: 0.09, pattern: P_RIFLE, kick: 0.009, sound: 'heavy', vel: 750, pen: 0.75, kill: 300, speed: 0.78, model: 'mg42' },
  colt: { ...base, name: 'Colt M1911', team: 'att', slot: 2, price: 200, auto: false, rate: 0.16, dmg: 34, headMul: 3.6, mag: 7, reserve: 28, reload: 2.0,
    spread: 0.005, spreadMove: 0.02, spreadShot: 0.014, spreadMax: 0.05, adsMul: 0.5, pattern: [[0, 1]], kick: 0.02, sound: 'pistol', vel: 250, pen: 0.2, kill: 300, speed: 1.04, model: 'colt' },
  m1917: { ...base, name: 'S&W M1917', team: 'att', slot: 2, price: 450, auto: false, rate: 0.32, dmg: 47, headMul: 3.4, mag: 6, reserve: 30, reload: 2.9,
    spread: 0.004, spreadMove: 0.025, spreadShot: 0.02, spreadMax: 0.06, adsMul: 0.5, pattern: [[0, 1.4]], kick: 0.03, sound: 'pistol', vel: 230, pen: 0.3, kill: 300, speed: 1.03, model: 'revolver' },
  p38: { ...base, name: 'Walther P38', team: 'def', slot: 2, price: 300, auto: false, rate: 0.14, dmg: 31, headMul: 3.8, mag: 8, reserve: 40, reload: 2.0,
    spread: 0.004, spreadMove: 0.02, spreadShot: 0.012, spreadMax: 0.05, adsMul: 0.5, pattern: [[0, 1]], kick: 0.017, sound: 'pistol', vel: 350, pen: 0.22, kill: 300, speed: 1.04, model: 'p38' },
  luger: { ...base, name: 'Luger P08', team: 'def', slot: 2, price: 200, auto: false, rate: 0.15, dmg: 29, headMul: 3.8, mag: 8, reserve: 32, reload: 1.9,
    spread: 0.0045, spreadMove: 0.02, spreadShot: 0.012, spreadMax: 0.05, adsMul: 0.5, pattern: [[0, 1]], kick: 0.017, sound: 'pistol', vel: 350, pen: 0.22, kill: 300, speed: 1.04, model: 'luger' },
  knife: { name: 'Bajonet', slot: 3, melee: true, rate: 0.5, dmg: 50, range: 1.9, speed: 1.08, kill: 1500 },
  grenade: { name: 'Granát', slot: 4, throwable: true, rate: 1.0, price: 300, speed: 1.04, kill: 300 },
  smoke: { name: 'Dýmovnice', slot: 4, throwable: true, smoke: true, rate: 1.0, price: 300, speed: 1.04, kill: 0 },
};
// nákupní menu (jako v CS): kategorie -> položky podle týmu
export const CATS = [
  { name: 'Pistole', items: { att: ['colt', 'm1917'], def: ['luger', 'p38'] } },
  { name: 'Brokovnice', items: { att: ['trench'], def: ['trench'] } },
  { name: 'Samopaly', items: { att: ['m3', 'thompson'], def: ['mp40', 'ppsh'] } },
  { name: 'Pušky', items: { att: ['carbine', 'garand', 'bar', 'springfield'], def: ['g43', 'kar98', 'stg44', 'kar98zf'] } },
  { name: 'Kulomety', items: { att: ['m1919'], def: ['mg42'] } },
  { name: 'Náboje', items: { att: ['ammo1', 'ammo2'], def: ['ammo1', 'ammo2'] } },
  { name: 'Výstroj', items: { att: ['vest', 'vesthelm', 'grenade', 'smoke'], def: ['vest', 'vesthelm', 'grenade', 'smoke', 'kit'] } },
];
export const GEAR = {
  vest: { name: 'Vesta', price: 650, ds: 'chrání trup' }, vesthelm: { name: 'Vesta a přilba', price: 1000, ds: 'chrání trup i hlavu' },
  kit: { name: 'Sada na zneškodnění', price: 400, ds: 'zneškodnění za 3,5 s místo 7 s' },
  ammo1: { name: 'Náboje – hlavní zbraň', price: 80, ds: 'doplní zásobu' }, ammo2: { name: 'Náboje – pistole', price: 40, ds: 'doplní zásobu' },
};
export const ORDER = Object.keys(WEAPONS);
export const PRIMARY = { att: ['m3', 'carbine', 'thompson', 'trench', 'garand', 'bar', 'springfield', 'm1919'], def: ['mp40', 'ppsh', 'trench', 'kar98', 'g43', 'stg44', 'kar98zf', 'mg42'] };
export const PISTOL = { att: 'colt', def: 'luger' };
export const ARMOR_PRICE = 650;
