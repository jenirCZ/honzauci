// Sestaveno z herního jádra Fronty 44 (zdroj/game). Neupravovat ručně, vytváří ho sestavit.mjs.

// zdroj/game/stance.js
var { sin, cos, min, max } = Math;
var reach = (p) => 0.385 - 0.066 * (p.c || 0);
var leanDrop = (p) => 0.087 * (p.lean || 0) ** 2;
var stride = (v) => 0.46 + 0.235 * min(6.5, v);
var landing = (p) => (p.impact || 0) * sin(Math.PI * (p.land || 0));
function offset(p, fraction = 1) {
  const d = (p.lean || 0) * reach(p) * fraction;
  return d ? { x: p.x + d * cos(p.yaw), z: p.z - d * sin(p.yaw) } : { x: p.x, z: p.z };
}
var eye = (p) => p.y + 1.6 - 0.55 * (p.c || 0) - leanDrop(p) - 0.13 * landing(p) + (p.ride || 0);
function sight(p) {
  const point = offset(p);
  const gait = p.air ? 0 : (p.motion || 0) * (1 - 0.65 * (p.aim || 0));
  point.y = eye(p) - 0.014 * cos((p.step || 0) * 2) * gait;
  return point;
}
function target(p, h = 1.28) {
  const a = offset(p, min(1, max(0, (h - 0.8) / 0.76)));
  a.y = p.y + h - 0.55 * (p.c || 0) - leanDrop(p) - 0.11 * landing(p);
  return a;
}
function intersection(p, o, dx, dy, dz) {
  const den = dx * dx + dz * dz;
  if (den < 1e-8) return null;
  let x = p.x - o.x, z = p.z - o.z, t = (dx * x + dz * z) / den;
  const heightOffset = o.y - p.y + 0.55 * p.c + leanDrop(p) + 0.11 * landing(p);
  if (p.lean) {
    const turnX = cos(p.yaw) * p.lean * reach(p), turnZ = -sin(p.yaw) * p.lean * reach(p);
    for (let i = 0; i < 2; i++) {
      const k = min(1, max(0, (heightOffset + dy * t - 0.8) / 0.76));
      x = p.x - o.x + turnX * k;
      z = p.z - o.z + turnZ * k;
      t = (dx * x + dz * z) / den;
    }
  }
  const h = heightOffset + dy * t, head = h >= 1.45, r = head ? 0.214 : 0.344;
  if (t <= 0.05 || o.y + t * dy < p.y || h > 1.86 || (x - dx * t) ** 2 + (z - dz * t) ** 2 > r * r) return null;
  return { distance: t, head };
}

// zdroj/game/fronts.js
var { min: min2, max: max2, abs, sin: sin2 } = Math;
function layout(id) {
  if (id === 1) return {
    houses: [
      [-13, 26, 12, 10, 1],
      [14, 21, 10, 12, 0],
      [-28, 14, 10, 10, 2],
      [-12, 6, 8, 8, 2],
      [29, 7, 8, 12, 1],
      [9, -9, 10, 10, 0],
      [-15, -16, 10, 10, 1],
      [29, -18, 10, 12, 2],
      [-30, -26, 10, 10, 0],
      [7, -28, 12, 10, 2]
    ],
    flags: [[-24, -2], [0, 2], [23, -2]],
    radios: [[-21, -7], [19, -10]],
    pits: [[-2, 21, 4, 1.1], [16, 5, 6, 1.5], [21, -21, 5, 1.25], [-25, -14, 4, 1.4], [-6, -10, 5, 1.2], [-24, 22, 6, 1.6], [25, 28, 5, 1.4], [-13, -30, 4, 1.1]],
    props: [["truck", 5.9, 27, 2.4, 2.3, 5.75, -0.12], ["tank", -2, -19, 3, 2.3, 5.75, 0.2], ["tower", -33, -7, 3.8, 9, 3.8], ["tower", 32, 27, 3.8, 9, 3.8]],
    timber: [[-5, 17], [8, 11], [3, 6], [-6, -3], [17, -3], [17, -17], [-8, -27], [23, -30], [-25, 27], [-25, 5], [29, -7], [-34, 28], [7, -20]],
    bags: [[-1, 31, 5], [-5, 9, 5, 1], [4, -2, 4, 1], [-13, -4, 5], [-25, -9, 5], [-21, 1, 5], [22, 3, 4], [-5, -32, 4], [20, -26, 4], [13, 30, 5]],
    crates: [[7, 17, 1], [0, 12, 2], [-19, 12, 2], [-10, -7, 1], [18, 10, 1], [21, 13, 2], [-6, -22, 2], [24, -6, 1], [17, -25, 2], [-22, -20, 1]],
    trees: [[-27, 30], [-23, 34], [-32, 22], [-19, 16], [-5, 24], [9, 32], [17, 34], [23, 31], [29, 21], [26, 18], [-33, 0], [-29, -2], [-19, -4], [-13, -8], [-5, -12], [12, 4], [20, 6], [33, -6], [34, -10], [17, -30], [20, -33], [-6, -30], [-16, -32], [-22, -25], [-31, -15], [-34, -17]],
    rubble: [[-7, 6], [-27, 18], [3, -24], [27, -12], [-4, -3], [14, 4]]
  };
  if (id === 2) return {
    houses: [
      [13, 28, 10, 12, 0],
      [-10, 23, 10, 10, 2],
      [-28, 23, 12, 10, 0],
      [27, 14, 10, 10, 2],
      [9, 10, 8, 8, 1],
      [-16, 2, 8, 12, 0],
      [-32, -5, 8, 10, 1],
      [-8, -13, 10, 10, 1],
      [16, -18, 12, 10, 2],
      [30, -27, 10, 10, 0],
      [-16, -30, 14, 8, 2],
      [6, -31, 10, 8, 0]
    ],
    flags: [[-24, 1], [0, -1], [24, -3]],
    radios: [[-22, -9], [21, -8]],
    pits: [[22, 20, 6, 1.35], [-5, 12, 4, 1], [5, 18, 4, 1], [-27, -20, 6, 1.7], [15, -4, 5, 1.1], [1, -22, 4, 1.2], [32, 30, 5, 1.3]],
    props: [["tank", 3, 20, 3, 2.3, 5.75, 0.21], ["truck", -6, -24, 2.4, 2.35, 5.75, 1.6], ["cart", 16, 4, 1.7, 1.22, 2.7, 1.4], ["tank", -28, 8, 3, 2.3, 5.75, 1.48]],
    walls: [[4, 4, 6], [-5, -1, 5, 1], [-21, 12, 7], [20, 0, 6], [28, 4, 7], [30, -12, 7], [7, -9, 6, 1], [20, 25, 7, 1], [-25, -14, 6], [13, -26, 7], [-12, -21, 6], [-5, 32, 7], [-34, 13, 5, 1]],
    bags: [[1, 27, 4], [10, -2, 4], [-17, -10, 4], [24, -18, 5], [-21, 31, 5], [-3, 7, 5], [-29, -29, 6], [29, 28, 5]],
    crates: [[-5, 14, 1], [9, 20, 2], [-19, 22, 2], [4, -5, 1], [17, -9, 2], [-19, -16, 1], [-20, 9, 1], [-25, 5, 2], [-4, -32, 1], [32, -2, 2], [22, 14, 1], [16, 9, 1]],
    trees: [[-19, 29], [-21, 26], [4, 32], [24, 28], [26, 23], [33, 7], [-10, 11], [-20, -6], [-30, 4], [-33, 6], [-20, -13], [17, 2], [15, 1], [29, -7], [24, -26], [-27, -25], [-29, -22], [-4, -19], [14, -34]],
    rubble: [[-8, 20], [4, 17], [-21, 12], [23, 11], [17, -13], [-9, -28], [-24, -12], [20, 3]]
  };
  return {
    houses: [
      [-32, 21, 10, 14, 1],
      [-15, 25, 10, 10, 2],
      [15, 13, 10, 14, 1],
      [32, 26, 10, 10, 0],
      [-15, -10, 10, 12, 0],
      [32, -5, 10, 14, 2],
      [-32, -21, 10, 14, 2],
      [15, -26, 10, 12, 0],
      [-13, -28, 8, 8, 1]
    ],
    flags: [[-24, 1], [0, 0], [23, 2]],
    radios: [[-20, -7], [19, -9]],
    pits: [[-17, 10, 4, 1.1], [14, -10, 4, 0.9], [-30, 5, 4, 1.15], [1, -15, 3, 0.8], [32, -21, 4, 1.4]],
    props: [
      ...[[7, 27], [-6, 16], [-6, -9], [23, 17], [-23, 25], [-23, 12], [7, -14], [23, -8], [-23, -22], [-6, -28], [7, 4], [23, -26]].map(([x, z]) => ["freight", x, z, 3.15, 3.86, 9.5]),
      ["tank", -14, 4, 3, 2.3, 5.7, 1.56],
      ["truck", 14, -4, 2.4, 2.3, 5.75, 0.1],
      ["water", -33, -3, 4, 12, 4],
      ["water", 31, 13, 4, 12, 4]
    ],
    bags: [[-1, 28, 5], [1, 11, 4], [0, -6, 5], [2, -22, 4], [-20, 0, 4], [-28, -9, 5], [21, 7, 5], [13, 26, 4], [-18, -20, 5]],
    crates: [[-10, 8, 2], [-3, 4, 2], [3, 17, 1], [1, -13, 2], [-3, -18, 1], [-26, 3, 1], [18, 2, 2], [12, -16, 2], [25, -16, 2], [-19, -13, 2], [-26, -30, 1], [25, 30, 2], [15, 29, 1], [2, 34, 1], [-10, 32, 2], [-32, 10, 2]],
    trees: [[-35, 33], [-35, -34], [34, -32], [31, -29], [35, 18]],
    rubble: [[-15, 21], [-31, -16], [28, -4], [2, 6], [-15, -22], [13, -18], [31, 8], [-27, 12]]
  };
}

// zdroj/game/large.js
var { sin: sin3, cos: cos2, exp, abs: abs2, max: max3, min: min3, hypot, floor, PI, round } = Math;
var sat = (x) => min3(1, max3(0, x));
var smooth = (x) => {
  x = sat(x);
  return x * x * (3 - 2 * x);
};
var seeded = (seed) => () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
var flat = /* @__PURE__ */ new WeakMap();
function segments(lines2) {
  const out = [];
  for (const [half, ...p] of lines2) for (let i = 1; i < p.length; i++) {
    const [a, b] = p[i - 1], [c, d] = p[i];
    out.push(half, a, b, c - a, d - b, min3(a, c) - half - 9, max3(a, c) + half + 9, min3(b, d) - half - 9, max3(b, d) + half + 9, (c - a) * (c - a) + (d - b) * (d - b) || 1);
  }
  const list = Float64Array.from(out);
  flat.set(lines2, list);
  return list;
}
function ribbon(lines2, x, z) {
  const s = flat.get(lines2) ?? segments(lines2);
  let best = -1e9;
  for (let i = 0; i < s.length; i += 10) {
    if (x < s[i + 5] || x > s[i + 6] || z < s[i + 7] || z > s[i + 8]) continue;
    const a = s[i + 1], b = s[i + 2], dx = s[i + 3], dz = s[i + 4], t = sat(((x - a) * dx + (z - b) * dz) / s[i + 9]);
    const d = s[i] - hypot(x - a - dx * t, z - b - dz * t);
    if (d > best) best = d;
  }
  return best;
}
var line15 = (z, span, back = 5) => Array.from({ length: 15 }, (_, n) => [round((n % 2 ? -1 : 1) * (n + 1 >> 1) * span / 7.2), z + n % 3 * back * 0.5]);
var turn = (list) => list.map(([x, z, ...rest]) => [-x, -z, ...rest]);
function scatter(r, n, area, clear, gap = 5) {
  const out = [];
  for (let i = 0; i < n * 30 && out.length < n; i++) {
    const x = area[0] + r() * (area[2] - area[0]), z = area[1] + r() * (area[3] - area[1]);
    if (!clear(x, z) || out.some(([a, b]) => hypot(a - x, b - z) < gap)) continue;
    out.push([round(x * 2) / 2, round(z * 2) / 2]);
  }
  return out;
}
var outside = (houses2, pad) => (x, z) => !houses2.some(([a, b, w, d]) => abs2(a - x) < w / 2 + pad && abs2(b - z) < d / 2 + pad);
var awayFrom = (points, r) => (x, z) => points.every(([a, b]) => hypot(a - x, b - z) > r);
function omaha() {
  const r = seeded(60644), MX = 138, MZ = 158, draws = [-56, 54];
  const edge = (x) => 47 + 4 * sin3(x * 0.047) + 2.6 * sin3(x * 0.129 + 1);
  const roads = [
    [3, [-56, 66], [-56, 30], [-50, 0], [-34, -26], [-4, -50]],
    [3, [54, 66], [54, 28], [46, 0], [30, -28], [-4, -50]],
    [3.2, [-136, -44], [-92, -50], [-4, -50], [40, -54], [96, -48], [136, -56]],
    [3, [-4, -50], [8.5, -58], [9.5, -84], [2, -101], [-2, -118], [0, -157]],
    [2.2, [-92, -50], [-86, -96], [-62, -124], [0, -128], [66, -122], [92, -92], [96, -48]]
  ];
  const road = (x, z) => ribbon(roads, x, z);
  function height(x, z) {
    let h = z > 62 ? 1.75 - (z - 62) * 0.0288 : 1.75 + 0.85 * smooth((62 - z) / 6);
    const beach = smooth((z - 64) / 8);
    h += beach * (0.1 * sin3(x * 0.11 + z * 0.09) + 0.13 * sin3(z * 0.19 + sin3(x * 0.045) * 2.2));
    const w = max3(...draws.map((d) => exp(-(((x - d) / 12.5) ** 2)))), top = edge(x);
    const t = (top - z) / 33 * (1 - w) + (top + 5 - z) / 82 * w, rise = smooth(t);
    h += 8.4 * rise + (1 - abs2(2 * sat(t) - 1)) * 0.75 * sin3(x * 0.21 + z * 0.09) * cos2(z * 0.19 - x * 0.05);
    if (rise > 0) h += rise * (0.62 * sin3(x * 0.058) * cos2(z * 0.051) + 0.34 * sin3(z * 0.121 + x * 0.083) + 0.1 * sin3(x * 0.37) * cos2(z * 0.41)) * (1 - 0.75 * smooth((road(x, z) + 3) / 4));
    return h + max3(0, abs2(x) - MX + 1) * (0.35 + 0.55 * rise) + max3(0, -z - MZ + 1) * 0.34 - max3(0, z - MZ) * 0.05;
  }
  const houses2 = [
    // kind 3 church, 6 bunker, 2 ruin
    [0, -72, 12, 14, 3],
    [-20, -62, 12, 10, 0],
    [19, -66, 12, 10, 1],
    [-24, -84, 10, 12, 2],
    [22, -88, 12, 10, 0],
    [-16, -104, 12, 10, 1],
    [17, -108, 12, 12, 2],
    [-40, -66, 10, 10, 2],
    [42, -72, 10, 12, 1],
    [-84, -36, 14, 10, 0],
    [-102, -62, 10, 14, 1],
    [-74, -64, 10, 10, 2],
    [82, -34, 12, 10, 2],
    [106, -62, 12, 12, 0],
    [78, -66, 14, 10, 1],
    [-106, -104, 12, 10, 2],
    [108, -106, 12, 10, 0],
    [-50, -106, 10, 10, 0],
    [50, -102, 10, 10, 2],
    [-40, -140, 12, 10, 1],
    [42, -142, 12, 10, 0],
    [-16, 56, 10, 8, 2],
    [24, 55, 10, 8, 2],
    [-98, 57, 12, 8, 2],
    [94, 57, 10, 8, 2],
    [-86, 21, 11, 7, 6],
    [-28, 24, 12, 7, 6],
    [22, 22, 12, 7, 6],
    [86, 20, 11, 7, 6],
    [-4, -8, 9, 7, 6]
  ];
  const flags2 = [[-53, 10], [0, 8], [50, 10]], radios2 = [[-30, -34], [34, -38]], sites2 = [[-36, -54], [34, -60]], bases2 = [[18, 90], [-12, -118]];
  const pits2 = [];
  const keep = (x, z) => awayFrom([...flags2, ...radios2, ...sites2, ...bases2], 8)(x, z) && outside(houses2, 5)(x, z);
  for (const [x, z] of scatter(r, 58, [-132, 70, 132, 128], keep, 7)) pits2.push([x, z, 2.6 + r() * 3.2, min3(0.9 + r() * 0.85, max3(0.1, height(x, z) + 0.85))]);
  for (const [x, z] of scatter(r, 44, [-130, -140, 130, 40], (x2, z2) => keep(x2, z2) && road(x2, z2) < -1, 11)) pits2.push([x, z, 2.8 + r() * 3.6, 0.9 + r() * 0.8]);
  const trenches = [
    [1.15, 1.5, [-122, 18], [-112, 11], [-101, 15], [-92, 10], [-80, 12], [-70, 7]],
    [1.15, 1.5, [-40, 15], [-30, 13], [-18, 17], [-8, 12], [4, 15], [16, 11], [30, 14], [40, 12]],
    [1.15, 1.5, [68, 8], [80, 11], [92, 9], [103, 14], [114, 10], [124, 17]],
    [1.1, 1.45, [-18, 17], [-15, 6], [-20, -4], [-16, -16]],
    [1.1, 1.45, [16, 11], [20, 0], [15, -9], [19, -20]],
    [1.1, 1.45, [-92, 10], [-88, -2], [-94, -14]],
    [1.1, 1.45, [92, 9], [89, -4], [95, -14]]
  ];
  const props2 = [
    ["tank", -38, 94, 3, 2.28, 5.75, 2.9],
    ["tank", 63, 104, 3, 2.28, 5.75, 0.3],
    ["tank", -92, 110, 3, 2.28, 5.75, 2.7],
    ["tank", 8, 76, 3, 2.28, 5.75, 3.5],
    ["truck", -50, -14, 2.35, 2.35, 5.75, 0.3],
    ["truck", 34, -50, 2.35, 2.35, 5.75, 1.5],
    ["tank", 70, -52, 3, 2.28, 5.75, 1.56],
    ["cart", -10, -58, 1.7, 1.22, 2.7, 0.4],
    ["cart", 10, -92, 1.7, 1.22, 2.7, 1.2],
    ["truck", -70, -48, 2.35, 2.35, 5.75, 1.5]
  ];
  const solids = [];
  const boats = [-112, -80, -48, -16, 16, 48, 80, 112].map((x, i) => [x, 140 + i * 7 % 5, (r() - 0.5) * 0.1]);
  for (const [x, z] of boats) {
    props2.push(["boat", x, z, 3.5, 0, 10.5, 0]);
    for (const s of [-1, 1]) solids.push([x + s * 1.68, z, 0.24, 2.5, 10, -0.2]);
    solids.push([x, z + 5, 3.5, 2.5, 0.3, -0.2]);
  }
  for (const [x, z] of scatter(r, 66, [-132, 72, 132, 126], (x2, z2) => keep(x2, z2) && pits2.every(([a, b, k]) => hypot(a - x2, b - z2) > k + 1) && draws.every((d) => abs2(d - x2) > 4), 6.5)) props2.push(["hedgehog", x, z, 1.16, 0.94, 1.16, r() * 2]);
  for (const [x, z] of scatter(r, 15, [-128, 100, 128, 128], (x2, z2) => keep(x2, z2) && props2.every((p) => hypot(p[1] - x2, p[2] - z2) > 4), 14)) props2.push(["gate", x, z, 2.9, 2.6, 1.9, 0]);
  for (const [x, z] of [[-64, 16], [66, 15], [0, -22]]) props2.push(["gun", x, z, 1.7, 1.35, 2.6, 0]);
  const walls = [];
  for (let x = -132; x <= 132; x += 11) if (draws.every((d) => abs2(d - x) > 7)) walls.push([x, 64.5, 8]);
  const bags = [];
  for (const [x, z, l, s = 0] of [[-64, 58, 5], [-48, 56, 5], [46, 57, 5], [62, 58, 5], [-6, 61, 5], [8, 58, 5, 1], [-34, 58, 4], [38, 60, 4], [-44, -4, 5], [40, -6, 5], [-60, -22, 5, 1], [58, -22, 5, 1], [-10, -40, 6], [12, -42, 6], [-30, -46, 5, 1], [28, -48, 5, 1], [-52, -54, 5], [56, -58, 5], [-8, -90, 5], [10, -86, 5, 1], [-34, -96, 5], [34, -96, 5], [-6, -124, 6], [10, -132, 6], [-100, -46, 5], [100, -44, 5], [-118, -48, 5, 1], [118, -58, 5, 1], [-76, 36, 5], [72, 36, 5], [-58, 36, 5], [58, 34, 5], [-4, 32, 5]]) bags.push([x, z, l, s]);
  const crates = [];
  for (const [x, z, n] of [[-22, 64, 1], [30, 67, 1], [-70, 60, 2], [74, 60, 2], [-12, -28, 2], [6, -32, 1], [-42, -40, 2], [44, -44, 1], [-26, -54, 1], [28, -58, 2], [-12, -78, 2], [10, -76, 1], [-30, -74, 2], [32, -78, 1], [-64, -52, 2], [64, -46, 2], [-90, -54, 1], [90, -54, 2], [-44, -88, 1], [46, -88, 2], [-10, -114, 2], [8, -116, 1], [-24, -126, 2], [24, -122, 2], [-82, -82, 2], [84, -84, 1], [-110, -30, 2], [112, -34, 1], [-20, 2, 1], [28, 2, 2], [-72, -4, 1], [70, -8, 2]]) crates.push([x, z, n]);
  const taken = [...houses2.map((h) => [h[0], h[1]]), ...bags, ...crates];
  const hedges = [];
  for (const [x, z, len, sw] of [[-112, -20, 26, 0], [-72, -20, 16, 0], [66, -16, 18, 0], [108, -20, 28, 0], [-120, -82, 22, 0], [-60, -84, 22, 1], [62, -86, 24, 1], [120, -82, 22, 0], [-92, -122, 28, 0], [92, -120, 28, 0], [-26, -120, 16, 1], [30, -130, 18, 1], [-122, -130, 16, 1], [122, -130, 18, 1], [-64, -142, 20, 0], [68, -144, 22, 0], [-44, -20, 14, 1], [42, -20, 14, 1], [-118, 0, 14, 0], [116, -2, 16, 0], [-36, -148, 14, 1], [22, -149, 12, 1]]) hedges.push([x, z, len, sw]);
  const clear = (x, z) => road(x, z) < -2.5 && keep(x, z) && outside(houses2, 2.5)(x, z) && awayFrom(taken, 3)(x, z);
  const trees2 = [
    ...hedges.flatMap(([x, z, l, s]) => Array.from({ length: floor(l / 7) }, (_, i) => [x + (s ? 0 : (i + 0.5) * 7 - l / 2), z + (s ? (i + 0.5) * 7 - l / 2 : 0)])),
    ...scatter(r, 74, [-132, -150, 132, 2], clear, 7)
  ];
  const rubble2 = [...houses2.filter((h) => h[4] === 2).map((h) => [h[0], h[1]]), [-4, -36], [4, -66], [-28, -72], [28, -80], [-78, -54], [90, -40], [-16, 48], [30, 48]];
  return {
    max: [MX, MZ],
    water: 0,
    height,
    road,
    houses: houses2,
    flags: flags2,
    radios: radios2,
    sites: sites2,
    bases: bases2,
    pits: pits2,
    trenches,
    props: props2,
    solids,
    walls,
    bags,
    crates,
    hedges,
    trees: trees2,
    rubble: rubble2,
    starts: [line15(143, 118, -3).map(([x, z], n) => [boats[n % 8][0] + (n > 7 ? 1 : -0.9) * (n > 7 ? 6 : 1), z - (n > 7 ? 8 : 3)]), line15(-150, 100, 4)],
    forward: [[[-100, 74], [-70, 72], [-30, 72], [0, 70], [34, 72], [72, 73], [104, 74], [-60, 98], [20, 102], [90, 98]], [[-96, -78], [-62, -96], [-30, -112], [6, -98], [34, -112], [68, -98], [96, -80], [-20, -52], [18, -52]]],
    lanes: [-54, 0, 52],
    mid: 12,
    flank: [-54, 54, 96]
  };
}
function aachen() {
  const r = seeded(211044), MX = 118, MZ = 132, SX = [-84, -42, 0, 42, 84], SZ = [-88, -44, 0, 44, 88];
  const half = (v) => v ? 4.6 : 6.2;
  const grid = (x, z) => max3(...SX.map((s) => half(s) - abs2(x - s)), ...SZ.map((s) => half(s) - abs2(z - s)), 17 - max3(abs2(x), abs2(z)));
  const road = (x, z) => grid(x, z);
  const plan = [
    [-105, 22, 13, 12, 5],
    [-96, 34, 12, 10, 2],
    [-71, 15, 13, 12, 5],
    [-55, 31, 13, 11, 5],
    [-28, 30, 12, 12, 5],
    [28, 30, 12, 12, 2],
    [56, 14, 13, 11, 5],
    [71, 31, 13, 12, 5],
    [101, 17, 14, 12, 5],
    [107, 35, 12, 10, 2],
    [-107, 58, 12, 12, 5],
    [-96, 74, 13, 12, 5],
    [-71, 58, 12, 12, 2],
    [-55, 74, 13, 12, 5],
    [-29, 57, 13, 12, 5],
    [-13, 75, 12, 12, 5],
    [14, 56, 13, 12, 5],
    [30, 76, 12, 10, 2],
    [55, 59, 13, 12, 5],
    [72, 74, 12, 12, 5],
    [99, 58, 13, 12, 2],
    [106, 76, 12, 11, 5],
    [-104, 101, 14, 11, 5],
    [-68, 102, 13, 11, 5],
    [-52, 103, 10, 10, 2],
    [-22, 102, 14, 11, 5],
    [22, 102, 14, 11, 2],
    [54, 102, 13, 11, 5],
    [72, 103, 10, 10, 5],
    [104, 101, 14, 11, 5]
  ];
  const houses2 = [...plan, ...turn(plan), [-27, -29, 13, 13, 3]].filter(([x, z, , , k]) => !(k !== 3 && abs2(x + 27) < 12 && abs2(z + 29) < 12));
  const flags2 = [[-63, 2], [0, 9], [63, -2]], radios2 = [[-20, -60], [28, -66]], sites2 = [[-63, -44], [42, -63]], bases2 = [[2, 112], [-2, -112]];
  const mounds = [[-21, 20, 7, 1.5], [20, 18, 6.5, 1.35], [-63, 24, 7.5, 1.7], [63, 22, 7, 1.6], [-98, 48, 6, 1.2], [36, 62, 6, 1.5], [-40, 60, 7, 1.4], [-63, 68, 6, 1.5], [64, 66, 6, 1.3], [12, 68, 5.5, 1.2], [-84, 98, 6.5, 1.5], [40, 92, 6, 1.2], [-8, 94, 6, 1.3], [88, 70, 5.5, 1.1], [-108, 10, 7, 1.3]];
  const pits2 = [...mounds, ...turn(mounds)].filter(([x, z, k]) => awayFrom([...flags2, ...radios2, ...sites2, ...bases2], k + 2)(x, z)).map(([x, z, k, h]) => [x, z, k, -h]);
  for (const [x, z, k, d] of [[-42, 22, 4.5, 1.25], [10, 38, 4, 1.1], [42, 8, 4, 1.2], [-84, 56, 5, 1.4], [0, 62, 4.5, 1.2], [84, 40, 4.5, 1.3], [-24, 88, 4, 1.1], [60, 88, 4.5, 1.25]]) for (const s of [1, -1]) if (awayFrom([...flags2, ...radios2, ...sites2, ...bases2], k + 2)(x * s, z * s)) pits2.push([x * s, z * s, k, d]);
  const height = (x, z) => {
    const a = smooth((3 - grid(x, z)) / 5);
    return 1 + 0.9 * sin3(x * 0.021 + 0.4) * cos2(z * 0.018) + 0.5 * sin3((x + z) * 0.013) + a * (0.16 + 0.16 * sin3(x * 0.37) * cos2(z * 0.31) + 0.09 * sin3(x * 0.83 + z * 0.7)) + max3(0, abs2(x) - MX + 1) * 0.5 + max3(0, abs2(z) - MZ + 1) * 0.5;
  };
  const both = (list) => [...list, ...turn(list)];
  const props2 = both([["tram", -40.5, 34, 2.5, 3.05, 11.5, 0], ["tram", 43.5, 70, 2.5, 3.05, 11.5, 0], ["tank", 3.4, 30, 3, 2.28, 5.75, 0.3], ["truck", -3.6, 70, 2.35, 2.35, 5.75, 0.15], ["cart", -86, 20, 1.7, 1.22, 2.7, 0.4], ["cart", 82, 92, 1.7, 1.22, 2.7, 1.3], ["truck", 86, 58, 2.35, 2.35, 5.75, 0], ["tank", -60, 42.6, 3, 2.28, 5.75, 1.5], ["gun", 20, 2, 1.7, 1.35, 2.6, 1.5]]);
  props2.push(["fountain", 0, 0, 5.4, 1.05, 5.4, 0]);
  for (const [x, z] of both([[-12, 14], [14, 11], [-44, 50], [-38, 52], [2, 48], [-4, 52], [46, 38], [38, 36], [-82, 40], [-86, 38], [86, 36], [20, 43], [-20, 46], [82, 10], [-84, 76], [4, 92], [-4, 96]])) props2.push(["hedgehog", x, z, 1.16, 0.94, 1.16, r() * 2]);
  const lamps = [];
  for (const x of SX) for (let z = -120; z <= 120; z += 24) if (r() < 0.62 && SZ.every((s) => abs2(s - z) > 8) && max3(abs2(x), abs2(z)) > 19) lamps.push([x + (half(x) - 0.5) * (r() < 0.5 ? 1 : -1), z]);
  const bags = both([[-8, 22, 5], [9, 26, 5], [-46, 12, 5], [-38, 14, 4], [36, 20, 5, 1], [47, 30, 5], [-88, 30, 5], [-80, 28, 4], [88, 24, 5], [0, 44, 6], [-22, 40, 5, 1], [24, 48, 5, 1], [-42, 80, 5], [40, 84, 5], [-4, 82, 5], [6, 104, 5], [-62, 92, 5], [64, 46, 4, 1], [-66, 46, 5, 1], [-100, 90, 5], [100, 90, 5], [-30, -2, 4, 1], [32, -2, 4, 1], [-14, -8, 5]]);
  const walls = both([[-63, 34, 8], [-21, 40, 7, 1], [63, 37, 7], [21, 36, 8, 1], [-100, 66, 8], [-63, 82, 9], [-21, 66, 9, 1], [22, 66, 9], [64, 82, 8, 1], [100, 67, 8], [-36, 104, 8, 1], [36, 104, 8, 1], [86, 104, 7, 1], [-86, 106, 7, 1]]);
  const crates = both([[-16, 26, 1], [11, 20, 2], [-34, 20, 2], [36, 32, 1], [-50, 20, 2], [48, 22, 1], [-78, 18, 1], [78, 24, 2], [-90, 64, 2], [-64, 52, 1], [-36, 70, 2], [-8, 58, 2], [8, 78, 1], [22, 90, 2], [48, 50, 2], [62, 50, 1], [80, 62, 2], [92, 46, 1], [-48, 90, 1], [-76, 92, 2], [48, 92, 2], [78, 92, 1], [-104, 40, 2], [112, 48, 2], [-112, 88, 1], [112, 90, 2], [-12, 110, 2], [14, 112, 1]]);
  const clear = (x, z) => road(x, z) < -1.5 && outside(houses2, 2)(x, z) && awayFrom([...flags2, ...radios2, ...sites2, ...bases2, ...bags, ...crates, ...walls], 3.4)(x, z);
  const trees2 = [...scatter(r, 34, [-112, -112, 112, 112], clear, 9), [-14, -14], [15, -15], [-15, 16], [14, 15]];
  const rubble2 = [...houses2.filter((h) => h[4] === 2 || h[4] === 5).map((h) => [h[0] + (r() - 0.5) * h[2], h[1] + (r() - 0.5) * h[3]]), ...pits2.filter((p) => p[3] < 0)];
  return {
    max: [MX, MZ],
    height,
    road,
    houses: houses2,
    flags: flags2,
    radios: radios2,
    sites: sites2,
    bases: bases2,
    pits: pits2,
    props: props2,
    lamps,
    walls,
    bags,
    crates,
    trees: trees2,
    rubble: rubble2,
    starts: [line15(117, 96, 5), turn(line15(117, 96, 5))],
    forward: [[[-84, 82], [-42, 86], [0, 86], [42, 80], [84, 82], [-96, 46], [96, 46], [-20, 90], [26, 88]], [[84, -82], [42, -86], [0, -86], [-42, -80], [-84, -82], [96, -46], [-96, -46], [20, -90], [-26, -88]]],
    lanes: [-62, 0, 62],
    mid: 5,
    flank: [-62, 62, 92]
  };
}
function remagen() {
  const r = seeded(70345), MX = 132, MZ = 150;
  const shore = (x, s) => 23 + 2.2 * sin3(x * 0.041 + s) + 1.2 * sin3(x * 0.11 + s * 2);
  const roads = [
    [3.6, [0, 150], [0, -150]],
    [3, [-130, 60], [-60, 52], [0, 58], [58, 52], [130, 62]],
    [3, [-130, -58], [-60, -54], [0, -60], [60, -52], [130, -62]],
    [2.4, [-68, 54], [-68, 16]],
    [2.4, [-68, -54], [-68, -16]],
    [2.4, [70, 54], [70, 24]],
    [2.4, [70, -54], [70, -24]],
    [2.6, [-94, 60], [-88, 104], [0, 108], [88, 102], [96, 60]],
    [2.6, [-94, -60], [-88, -104], [0, -108], [88, -102], [96, -60]]
  ];
  const road = (x, z) => ribbon(roads, x, z);
  function height(x, z, open = false) {
    const a = abs2(z), s = z < 0 ? 1 : 0, bank = smooth((a - shore(x, s)) / 9);
    let h = -3.1 + 6.2 * bank;
    if (bank > 0) h += bank * (0.55 * sin3(x * 0.05 + s) * cos2(z * 0.06) + 0.3 * sin3(x * 0.13 + z * 0.11) + 0.1 * sin3(x * 0.4) * cos2(z * 0.36)) * (1 - 0.8 * smooth((road(x, z) + 2.5) / 4));
    h += smooth((a - 76) / 48) * (2.6 + 1.4 * sin3(x * 0.034 + s * 2));
    const isle = hypot((x + 68) / 17, z / 11.5);
    h = max3(h, -3.1 + 4.5 * smooth((1.3 - isle) / 0.55) + 0.18 * sin3(x * 0.6) * cos2(z * 0.5));
    const cause = (cx, w, top, reach2) => {
      if (open && cx > -60) return;
      const side = smooth((w + 0.5 - abs2(x - cx)) / 0.55);
      if (!side) return;
      const t = smooth((reach2 - a) / 11);
      h += (top - h) * side * t;
    };
    cause(-68, 2.9, 1.15, 33);
    cause(70, 4.1, 0.75, 35);
    cause(0, 5.6, 5.1, 49);
    return h + max3(0, abs2(x) - MX + 1) * 0.55 * bank + max3(0, a - MZ + 1) * 0.42;
  }
  const plan = [
    [-9.4, 40, 5, 5, 7],
    [9.4, 40, 5, 5, 7],
    [-22, 48, 12, 10, 0],
    [24, 46, 12, 10, 1],
    [-40, 42, 10, 10, 2],
    [42, 40, 10, 10, 0],
    [-54, 66, 12, 10, 1],
    [-34, 68, 12, 12, 2],
    [-15, 70, 12, 10, 0],
    [17, 72, 12, 12, 1],
    [38, 64, 12, 10, 2],
    [56, 68, 12, 10, 0],
    [-82, 44, 10, 12, 2],
    [86, 44, 12, 10, 1],
    [-106, 48, 12, 10, 0],
    [110, 50, 12, 10, 2],
    [-110, 76, 12, 12, 1],
    [112, 78, 12, 12, 0],
    [-74, 88, 12, 10, 0],
    [74, 86, 12, 10, 2],
    [-44, 92, 12, 10, 1],
    [-18, 94, 10, 10, 2],
    [20, 92, 12, 10, 0],
    [46, 94, 12, 10, 1],
    [-60, 120, 12, 10, 2],
    [62, 120, 12, 10, 1],
    [-26, 122, 12, 10, 0],
    [28, 124, 12, 10, 2],
    [-104, 112, 12, 10, 1],
    [106, 112, 12, 10, 0]
  ];
  const houses2 = [...plan, ...turn(plan).map((h) => h[0] === -17 && h[1] === -72 ? [-19, -74, 13, 14, 3] : h)];
  const flags2 = [[-68, 0], [0, 0], [70, 0]], radios2 = [[-30, -54], [32, -58]], sites2 = [[-66, -66], [52, -44]], bases2 = [[4, 100], [-4, -100]];
  const keep = (x, z) => awayFrom([...flags2, ...radios2, ...sites2, ...bases2], 7)(x, z) && outside(houses2, 4)(x, z);
  const pits2 = scatter(r, 54, [-126, -132, 126, 132], (x, z) => keep(x, z) && abs2(z) > 42 && road(x, z) < -1, 10).map(([x, z]) => [x, z, 2.6 + r() * 3.4, 0.9 + r() * 0.8]);
  const trenches = [
    [1.15, 1.5, [-118, 38], [-106, 36], [-94, 39]],
    [1.15, 1.5, [24, 35], [34, 33], [48, 35]],
    [1.15, 1.5, [-50, 35], [-38, 34], [-26, 36]],
    [1.15, 1.5, [92, 37], [104, 35], [118, 38]],
    [1.15, 1.5, [118, -38], [106, -36], [94, -39]],
    [1.15, 1.5, [-24, -35], [-34, -33], [-48, -35]],
    [1.15, 1.5, [50, -35], [38, -34], [26, -36]],
    [1.15, 1.5, [-92, -37], [-104, -35], [-118, -38]]
  ];
  const both = (list) => [...list, ...turn(list)];
  const props2 = both([["truck", 2.9, 15, 2.35, 2.35, 5.75, 0.2], ["tank", -4, 63, 3, 2.28, 5.75, 0.1], ["tank", 64, 58, 3, 2.28, 5.75, 1.4], ["cart", -3, 31, 1.7, 1.22, 2.7, 0.3], ["cart", -30, 57, 1.7, 1.22, 2.7, 1.2], ["truck", -76, 56, 2.35, 2.35, 5.75, 1.6], ["gun", -12, 57, 1.7, 1.35, 2.6, 0], ["gun", 52, 50, 1.7, 1.35, 2.6, 0], ["truck", 34, 106, 2.35, 2.35, 5.75, 1.5]]);
  props2.push(["bridge", 0, 0, 11.2, 0, 76, 0], ["pontoon", 70, 0, 8.2, 0, 54, 0], ["causeway", -68, 0, 5.8, 0, 60, 0]);
  const solids = [];
  for (const s of [-1, 1]) {
    for (let z = -34; z <= 34; z += 4) solids.push([s * 5.55, z, 0.5, 1.5, 4, -0.35]);
    for (let z = -30; z <= 30; z += 10) solids.push([s * 5.3, z, 0.55, 5.4, 0.7, 0]);
  }
  for (const [x, z] of both([[2.6, 7], [-2.8, 21], [-2.5, 38], [3, 27]])) props2.push(["hedgehog", x, z, 1.16, 0.94, 1.16, r() * 2]);
  const bags = both([[-2.6, 9, 3], [3.2, 21, 3], [-2, 28, 4], [67.6, 10, 3], [72.4, 18, 3], [-74, 5, 4], [-60, -6, 5, 1], [-8, 47, 5], [10, 50, 5], [-58, 42, 5], [-76, 38, 5], [60, 42, 5], [80, 40, 5], [-34, 54, 5, 1], [32, 54, 5, 1], [-90, 54, 5], [92, 52, 5], [-4, 80, 5], [6, 88, 5], [-26, 82, 5, 1], [34, 82, 5, 1], [-60, 80, 5], [62, 80, 5], [-98, 90, 5], [98, 92, 5], [-8, 114, 6], [10, 118, 6], [-44, 112, 5], [46, 110, 5]]);
  const walls = both([[-30, 74, 8], [30, 78, 8], [-64, 60, 7, 1], [70, 76, 8], [-92, 80, 8, 1], [94, 84, 8, 1], [-6, 98, 7], [-52, 100, 8], [54, 104, 8], [-72, -4, 5, 1]]);
  const crates = both([[2.9, 4, 1], [-3.4, 16, 2], [3.2, 34, 1], [71.5, 4, 1], [67.5, 20, 2], [-63, 4, 1], [-14, 52, 2], [14, 56, 1], [-46, 54, 2], [48, 58, 1], [-64, 46, 1], [74, 46, 2], [-26, 60, 1], [28, 60, 2], [-84, 58, 2], [100, 58, 1], [-8, 74, 1], [8, 80, 2], [-38, 80, 2], [44, 82, 1], [-82, 72, 2], [84, 70, 2], [-14, 106, 2], [14, 104, 1], [-34, 114, 2], [38, 116, 2], [-80, 112, 1], [82, 114, 2]]);
  const clear = (x, z) => abs2(z) > 34 && road(x, z) < -2.5 && outside(houses2, 2.5)(x, z) && awayFrom([...flags2, ...radios2, ...sites2, ...bases2, ...bags, ...crates, ...walls], 3.4)(x, z);
  const trees2 = [...scatter(r, 104, [-128, -144, 128, 144], clear, 7), [-77, -4], [-60, 5], [-79, 3], [-57, -3]];
  const hedges = both([[-118, 92, 18, 0], [120, 92, 16, 0], [-76, 104, 14, 1], [78, 98, 12, 1], [-118, 128, 20, 0], [118, 126, 20, 0], [-42, 143, 18, 0], [46, 144, 18, 0]]);
  const rubble2 = [...houses2.filter((h) => h[4] === 2).map((h) => [h[0], h[1]]), [0, -12], [0, 14], [-8, 36], [8, -36], [-68, 8], [-24, 62], [26, -64], [60, 60], [-58, -60]];
  return {
    max: [MX, MZ],
    water: 0,
    height,
    bed: (x, z) => height(x, z, true),
    decks: [[0, 6.5, 38], [70, 5, 24]],
    road,
    houses: houses2,
    flags: flags2,
    radios: radios2,
    sites: sites2,
    bases: bases2,
    pits: pits2,
    trenches,
    props: props2,
    solids,
    walls,
    bags,
    crates,
    hedges,
    trees: trees2,
    rubble: rubble2,
    starts: [line15(136, 104, 5), turn(line15(136, 104, 5))],
    forward: [[[-100, 64], [-68, 72], [-26, 78], [8, 76], [30, 70], [66, 74], [100, 68], [-50, 82], [50, 80]], [[100, -64], [68, -72], [26, -78], [-8, -76], [-30, -70], [-66, -74], [-100, -68], [50, -82], [-50, -80]]],
    lanes: [-68, 0, 70],
    mid: 7,
    flank: [-68, 70, 70]
  };
}
var large = (id) => id === 4 ? omaha() : id === 5 ? aachen() : remagen();

// zdroj/game/map.js
var clamp = (n, l = 0, h = 1) => Math.min(h, Math.max(l, n));
var rng = (seed) => () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
var lines = [0, -14, 14, -28, 28, -42, 42, -55, 55, -67, 67, -7, 7, -34, 34];
var firstLine = (team, n) => [lines[n], (team ? -1 : 1) * (n < 11 ? 74 : 79)];
function generate(id) {
  const big = id > 3, plan = big ? large(id) : id ? layout(id) : null;
  const [MAXX2, MAXZ2] = plan?.max ?? [76, 84], water2 = plan?.water, deep = water2 === void 0 ? -Infinity : water2 - 1.1;
  const bases2 = plan?.bases ?? [[32, 36], [-32, -36]], sites2 = plan?.sites ?? [[-31, -44], [31, -44]];
  const startPoint2 = (team, n) => plan?.starts ? plan.starts[team][n] : firstLine(team, n);
  const forward2 = plan?.forward ?? [[], []], lanes2 = plan?.lanes ?? [-24, 0, 24], middle2 = plan?.mid ?? 1.4, flank2 = plan?.flank ?? [-26, 26, 52];
  const { sin: sin6, cos: cos5, hypot: hypot5, abs: abs5, max: max8, min: min8, exp: exp3, floor: floor2 } = Math, r = rng(194406 + id);
  const houses2 = plan?.houses ?? [
    [-10, 28, 10, 10, 0],
    [11, 29, 10, 10, 2],
    [-12, 12, 10, 10, 2],
    [13, 13, 10, 10, 1],
    [-10, -12, 10, 10, 3],
    [11, -13, 10, 10, 2],
    [-13, -30, 10, 10, 1],
    [9, -29, 10, 10, 0],
    [29, 21, 10, 10, 2],
    [-30, 21, 10, 10, 1],
    [28, -20, 10, 10, 1],
    [-29, -22, 10, 10, 2],
    [-35, -2, 8, 10, 2],
    [35, 2, 8, 10, 0]
  ];
  const flags2 = plan?.flags ?? [[-24, 0], [0, 0], [24, 0]];
  const radios2 = plan?.radios ?? [[-22, -8], [21, -7]];
  const pits2 = plan?.pits ?? [[-22, 31, 5, 1.3], [6, 9, 3.8, 1.15], [-3, -21, 4.6, 1.4], [24, -9, 4, 1.3], [-24, -10, 4, 1.25], [19, 31, 4, 1], [-32, -33, 6, 1.6], [32, 33, 6, 1.4], [0, 23, 2.7, 0.45], [21, 13, 3, 1.3]];
  const outskirts = [
    [[13, 54, 10, 10, 1], [37, 58, 12, 10, 2], [53, 46, 10, 12, 0], [65, 24, 10, 10, 1], [50, 15, 10, 10, 2]],
    [[16, 58, 12, 8, 1], [45, 52, 10, 12, 0], [58, 30, 12, 10, 2], [54, 8, 8, 8, 1]],
    [[12, 52, 10, 10, 0], [38, 57, 12, 10, 1], [62, 50, 12, 12, 2], [53, 26, 10, 10, 0], [68, 11, 8, 12, 1]],
    [[15, 56, 10, 14, 1], [39, 57, 12, 14, 0], [53, 38, 10, 12, 2], [63, 16, 12, 16, 1]]
  ][id];
  if (!big) for (const a of [-1, 1]) for (const b of [-1, 1]) {
    for (const [x, z, w, d, k] of outskirts) houses2.push([x * a, (z + (a === b ? 0 : x > 47 ? 5 : 3)) * b, w, d, k]);
    if (id !== 3) pits2.push([a * 26, b * 55, 6, 1.35], [a * 43, b * 24, 5, 1.65], [a * 61, b * 39, 5, 1.25], [a * 7, b * 44, 4, 0.86]);
  }
  function relief(x, z) {
    if (big) return plan.height(x, z);
    let h = 2.65 * Math.tanh(-x * 0.075) + 1.4 * sin6(z * 0.13) * sin6(x * 0.084) + 0.48 * cos5(z * 0.135) + 0.24 * sin6(z * 0.3 + x * 0.37) + 0.15 * sin6(x * 0.53) * cos5(z * 0.6);
    const shoulder = clamp((abs5(x) - 3.4) / 16);
    h = h * (0.19 + 0.81 * shoulder) + (0.42 * cos5(z * 0.135) - 0.038 * x) * (1 - shoulder);
    if (id === 1) h = 0.38 * cos5(0.18 * z) + 0.92 * sin6(z * 0.105 + x * 0.134) + 3.6 * (1 - exp3(-((x + 3 * sin6(0.125 * z)) ** 2) / 410)) + 0.32 * cos5(0.42 * x + 0.21 * z);
    if (id === 2) h = 1.76 * sin6(x * 0.097 + z * 0.074) + 0.92 * cos5(z * 0.178 - x * 0.094) + 0.29 * sin6(x * 0.29 - z * 0.38) + 0.18 * cos5(z * 0.44);
    if (id === 3) h = (0.39 * sin6(x * 0.26) * cos5(z * 0.16) + 0.12 * sin6(0.7 * x + 0.46 * z)) * clamp((min8(...[-23, -6, 7, 23].map((t) => abs5(x - t))) - 1.9) / 2);
    return h + max8(0, abs5(x) - 74) * 0.56 + max8(0, abs5(z) - 82) * 0.3;
  }
  const HALF2 = max8(MAXX2, MAXZ2) + (big ? 14 : 12), N = HALF2 * 4 + 1, H = new Float32Array(N * N);
  for (let i = 0; i < H.length; i++) H[i] = relief(i % N * 0.5 - HALF2, floor2(i / N) * 0.5 - HALF2);
  function stamp(l, n, r2, s, fn) {
    const a = max8(0, Math.ceil((l + HALF2) * 2)), b = min8(N - 1, floor2((r2 + HALF2) * 2)), c = max8(0, Math.ceil((n + HALF2) * 2)), d = min8(N - 1, floor2((s + HALF2) * 2));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) H[j * N + i] = fn(H[j * N + i], i * 0.5 - HALF2, j * 0.5 - HALF2);
  }
  for (const [a, b, k, d] of pits2) {
    const R = k * 1.35;
    stamp(a - R, b - R, a + R, b + R, (h, x, z) => {
      const p = hypot5(a - x, b - z) / k;
      return h + d * (0.32 * exp3(-((p - 0.85) ** 2) * 16) - exp3(-p * p * 3));
    });
  }
  for (const [depth, width, ...line] of plan?.trenches ?? []) {
    const xs = line.map((p) => p[0]), zs = line.map((p) => p[1]), e = width + 2.6;
    stamp(min8(...xs) - e, min8(...zs) - e, max8(...xs) + e, max8(...zs) + e, (h, x, z) => {
      let d = 99;
      for (let i = 1; i < line.length; i++) {
        const [a, b] = line[i - 1], u = line[i][0] - a, v = line[i][1] - b, t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v));
        d = min8(d, hypot5(x - a - u * t, z - b - v * t));
      }
      const s = clamp((d - width * 0.5) / 0.85);
      return h - depth * (1 - s * s * (3 - 2 * s)) + 0.24 * exp3(-(((d - width * 0.5 - 1.25) / 0.55) ** 2));
    });
  }
  function sampled(x, z) {
    const u = clamp((x + HALF2) * 2, 0, N - 1.00001), v = clamp((z + HALF2) * 2, 0, N - 1.00001), i = (u | 0) + N * (v | 0), a = u % 1, b = v % 1;
    return (H[i] * (1 - a) + H[i + 1] * a) * (1 - b) + (H[i + N] * (1 - a) + H[i + N + 1] * a) * b;
  }
  for (const a of houses2) a[5] = sampled(a[0], a[1]);
  for (const [a, b, w, d, , base] of houses2) stamp(a - w / 2 - 3, b - d / 2 - 3, a + w / 2 + 3, b + d / 2 + 3, (h, x, z) => {
    const gap = max8(abs5(x - a) - w / 2, abs5(z - b) - d / 2);
    if (gap > 3) return h;
    const s = clamp((gap - 0.25) / 2.75);
    return base + (h - base) * s * s * (3 - 2 * s);
  });
  const ground2 = sampled;
  const boxes2 = [], props2 = [], rubble2 = [], trees2 = [], doors2 = [], windows2 = [], facades2 = [];
  const MID = Math.ceil((HALF2 + 16) / 4), CN = MID * 2, cells = Array.from({ length: CN * CN }, () => []), cell = (x) => clamp(floor2(x / 4) + MID, 0, CN - 1);
  function add(x, y, z, w, h, d, m, c = 16777215) {
    const q = { x, y, z, w, h, d, m, c, l: x - w / 2, r: x + w / 2, b: y - h / 2, t: y + h / 2, n: z - d / 2, s: z + d / 2 };
    boxes2.push(q);
    for (let a = cell(q.l - 0.8); a <= cell(q.r + 0.8); a++) for (let b = cell(q.n - 0.8); b <= cell(q.s + 0.8); b++) cells[a + CN * b].push(q);
    return q;
  }
  const local2 = (x, z) => cells[cell(x) + CN * cell(z)];
  for (const [x, z, w, d, k, y] of houses2) {
    if (k === 6) {
      const c = 10723993, t = 0.9, H2 = 2.35, Z2 = z + d / 2 - t / 2;
      add(x, y + 0.52, Z2, w, 1.16, t, "concrete", c);
      add(x, y + 1.99, Z2, w, 0.72, t, "concrete", c);
      for (const s of [-1, 0, 1]) add(x + s * (w / 2 - t / 2), y + 1.35, Z2, t * (s ? 1 : 0.62), 0.55, t, "concrete", c);
      for (const s of [-1, 1]) {
        add(x + s * (w / 2 - t / 2), y + H2 / 2, z, t, H2 + 0.12, d - t * 2, "concrete", c);
        add(x + s * (w / 4 + 0.5), y + H2 / 2, z - d / 2 + t / 2, w / 2 - 1, H2 + 0.12, t, "concrete", c);
      }
      add(x, y + H2 + 0.38, z, w + 0.7, 0.76, d + 0.7, "concrete", 11710886);
      continue;
    }
    if (k === 7) {
      add(x, y + 6.5, z, w, 13.4, d, "stone", 10984335);
      continue;
    }
    if (k === 5) {
      const c = [13483945, 12165260, 13090994, 11112316][abs5(Math.round(x * 3 + z)) % 4], floors = 3 + abs5(Math.round(x + z * 2)) % 2, G = 3.5;
      for (let side = 0; side < 4; side++) {
        const sw = side >= 2, sign = side % 2 ? 1 : -1, len = sw ? d : w, bays = Math.round(len / 2.45), bay = len / bays, door = (side + bays) % 2 ? 1 : bays >> 1;
        const put = (u, v, W, V) => add(x + (sw ? sign * w / 2 : u), y + v, z + (sw ? u : sign * d / 2), sw ? 0.52 : W, V, sw ? W : 0.52, "plaster", c);
        const tops = Array.from({ length: bays }, (_, i) => {
          const wave = 0.55 + 0.45 * sin6(x * 1.3 + z * 0.7 + side * 2.1 + i * 1.15);
          return clamp(Math.round(floors * (0.38 + wave * 0.78) + r() * 0.5), 1, floors);
        });
        for (let i = 0; i < bays; i++) {
          const u = (i + 0.5) * bay - len / 2, gate = i === door, open = gate ? 1.36 : 1.18, pier = (bay - open) / 2;
          for (const s of [-1, 1]) put(u + s * (open + pier) / 2, G / 2, pier, G);
          if (gate) doors2.push([x + (sw ? sign * (w / 2 + 0.26) : u), y, z + (sw ? u : sign * (d / 2 + 0.26)), sw, sign, 9]);
          else put(u, 0.48, open, 0.96);
          put(u, (2.5 + G) / 2, open, G - 2.5);
          const top = tops[i] * 3.15 - 3.15;
          if (top > 0) put(u, G + top / 2, bay, top).m = "hidden";
          facades2.push({ x: x + (sw ? sign * w / 2 : u), y: y + G, z: z + (sw ? u : sign * d / 2), sw, sign, bay, floors: tops[i] - 1, c, gate, near: max8(tops[i - 1] ?? 0, tops[i + 1] ?? 0) - 1 });
        }
        if (tops.some((t) => t < 3)) rubble2.push([x + (sw ? sign * (w / 2 + 1.4) : 0), z + (sw ? 0 : sign * (d / 2 + 1.4))]);
      }
      for (const i of [0, 1]) add(x + (i ? w / 2 - 2 : 2 - w / 2), y + 1, z + (i ? 2 - d / 2 : d / 2 - 2), 2.6, 2.4, 1.9, "rubblepile", 10260354);
      continue;
    }
    const broken = k === 2, tall = k === 3 ? 4.7 : 3.3, col = k === 0 ? 13615271 : k === 1 ? 16180676 : 14272691;
    for (let side = 0; side < 4; side++) {
      let wall = function(u, v, W, V, m = "stone", c = col) {
        if (V <= 0 || W <= 0) return;
        add(x + (sw ? sign * w / 2 : u), y + v, z + (sw ? u : sign * d / 2), sw ? 0.48 : W, V, sw ? W : 0.48, m, c);
      };
      const sw = side >= 2, sign = side % 2 ? 1 : -1, len = sw ? d : w;
      const pos = (u) => [x + (sw ? sign * (w / 2 + 0.24) : u), y, z + (sw ? u : sign * (d / 2 + 0.24)), sw, sign, k];
      const seg = len / 2;
      if (broken && (side === 1 || side === 2)) {
        for (let j = 0; j < len; j++) {
          const u = j - seg + 0.5, high = u < -1 ? 0.45 + 0.28 * -u + r() * 0.7 : u > 2 ? 1.2 + (u - 2) * 1.3 + r() * 1.7 : 0;
          if (high) wall(u, high / 2, 1, high);
          rubble2.push([pos(u)[0], pos(u)[2], high ? 10 : 4]);
        }
        continue;
      }
      for (const a of [-1, 1]) {
        const win = seg * 0.58, ww = 1.48;
        wall(a * (1 + (win - ww / 2 - 1) / 2), tall / 2, win - ww / 2 - 1, tall);
        wall(a * (win + ww / 2 + seg) / 2, tall / 2, seg - win - ww / 2, tall);
        wall(a * win, 0.48, ww, 0.96);
        wall(a * win, (2.43 + tall) / 2, ww, tall - 2.43);
        windows2.push([...pos(a * win), false]);
      }
      wall(0, (2.63 + tall) / 2, 2, tall - 2.63);
      doors2.push(pos(0));
      if (broken) {
        for (let j = 0; j < len; j++) {
          const h = r() * 1.5 + max8(0, 2 - j * 0.27);
          wall(j - seg + 0.5, tall + h / 2, 1, h);
        }
      } else if (k !== 3) {
        wall(0, tall + 1.53, len, 3.06, k === 0 ? "plaster" : "stone", k === 0 ? 16378068 : 12761005);
        for (let b = -1; b < 2; b++) windows2.push([...pos(b * seg * 0.58), true]);
      }
    }
    if (!broken) add(x, y + tall + 0.06, z, w, 0.16, d, "wood", 5785144);
    if (k === 3) add(x, y + 9.4, z, 4.7, 9.3, 4.7, "stone", 13747124);
  }
  function prop(m, x, z, w, h, d, angle2 = 0) {
    const y = ground2(x, z), W = abs5(sin6(angle2)) > 0.7 && m !== "hedgehog" ? d : w, D = W === d ? w : d;
    props2.push({ m, x, y, z, w, h, d, angle: angle2 });
    if (h) add(x, y + h / 2 - 0.16, z, W, h + 0.32, D, "prop");
  }
  if (!id) {
    prop("tank", 3.65, 19, 3, 2.28, 5.75, -0.18);
    prop("truck", -4.3, -18, 2.35, 2.35, 5.75, 0.12);
    prop("tank", -22, 10, 2.9, 2.25, 5.75, 1.64);
    prop("cart", -4.5, 31, 1.7, 1.22, 2.7, 0.15);
    prop("cart", 19, -8, 1.7, 1.22, 2.7, 1.35);
    for (const [x, z] of [[-2.8, 10], [4, -23], [20, 5], [2, 31], [-30, -14], [-24, 24], [25, -30], [12, -5], [-5, 12]]) prop("hedgehog", x, z, 1.16, 0.94, 1.16, r() * 2);
    for (const [x, z, len, sw = 0, h = 1.18] of [[-2.3, 6, 4], [2.5, -6, 4], [-7, -1, 5, 1], [8, 1, 4, 1], [-19, 4, 6], [-26, -5, 6], [24, 5, 6], [28, -4, 4], [1, -35, 5], [-18, 34, 4], [17, -34, 5], [-3.4, 24, 3], [4, -15, 3], [20, 17, 5, 1], [-20, -14, 5, 1], [34, 12, 5], [35, -26, 5], [-33, 12, 4]]) {
      const y = ground2(x, z);
      props2.push({ m: "bags", x, z, y, len, sw, h });
      add(x, y + 0.35, z, sw ? 0.68 : len, 1.61, sw ? len : 0.68, "prop");
    }
    for (const [x, z, len, sw = 0] of [[-28, 6, 7], [-16, -3, 6, 1], [17, -1, 7, 1], [24, -13, 5], [25, 12, 5], [-26, -32, 7], [20, -25, 7, 1], [-20, 18, 6, 1], [-23, -17, 4], [10, -20, 6], [13, 21, 6], [32, 30, 7], [-32, 30, 7], [-9, -39, 5], [6, 37, 5], [29, -36, 8], [22, 36, 7], [-36, -10, 7]]) {
      for (let j = 0; j < len; j++) {
        const a = sw ? x : x + j - len / 2 + 0.5, b = sw ? z + j - len / 2 + 0.5 : z, h = 1.4 + r() * 0.4 - (j === 0 || j === len - 1 ? 0.55 : 0);
        add(a, ground2(a, b) + h / 2 - 0.27, b, sw ? 0.56 : 1, h + 0.5, sw ? 1 : 0.56, "stone", 12233109);
      }
      rubble2.push([x, z, 12]);
    }
    for (const [x, z, n] of [[-3.1, 17, 2], [6, 23, 1], [-5.5, 3, 1], [5, 4, 2], [2, -10, 1], [-1, -28, 2], [18, 10, 1], [21, 3, 2], [-13, -3, 1], [-25, 12, 1], [-18, -20, 2], [-4, -26, 1], [-13, 36, 2], [26, -26, 2], [12, 24, 1], [29, 7, 1], [-26, -3, 1], [-22, 34, 2]]) {
      prop("crate", x, z, 1.34, n * 1.14, 1.27);
    }
    for (const [x, z] of [[-21, 25], [-25, 28], [20, -16], [29, -7], [28, 14], [-22, -29], [-31, 33], [33, -31], [-31, 8], [-29, 11], [32, -10], [17, 35], [35, 35], [-26, -9], [-6, 39], [25, 26], [28, 28], [22, -33]]) {
      trees2.push([x, z, ground2(x, z), 6 + r() * 5]);
      add(x, ground2(x, z) + 2, z, 0.49, 5, 0.49, "prop");
    }
    for (const a of [[-3, 26], [7, 32], [-7, 7], [6, -8], [13, -20], [-2, -16], [5, 1], [-13, 4], [3, 15], [9, 17], [-17, -25], [-6, -6], [-19, 0], [32, 11]]) rubble2.push([...a, 65]);
  } else {
    for (const a of plan.props) prop(...a);
    for (const [x, z] of plan.timber || []) prop("timber", x, z, 4.7, 1.58, 1.56);
    for (const [x, z, len, sw = 0] of plan.bags) {
      const y = ground2(x, z);
      props2.push({ m: "bags", x, z, y, len, sw, h: 1.18 });
      add(x, y + 0.35, z, sw ? 0.68 : len, 1.61, sw ? len : 0.68, "prop");
    }
    for (const [x, z, len, sw = 0] of plan.walls || []) for (let j = 0; j < len; j++) {
      const a = sw ? x : x + j - len / 2 + 0.5, b = sw ? z + j - len / 2 + 0.5 : z, h = 1.4 + 0.42 * r() - (j === 0 || j === len - 1 ? 0.5 : 0);
      add(a, ground2(a, b) + h / 2 - 0.26, b, sw ? 0.68 : 1, h + 0.5, sw ? 1 : 0.68, "stone", 15979433);
    }
    for (const [x, z, n] of plan.crates) prop("crate", x, z, 1.34, n * 1.14, 1.27);
    for (const [x, z] of plan.trees) {
      const y = ground2(x, z);
      trees2.push([x, z, y, (big ? 7 : 6) + r() * 5]);
      add(x, y + 2, z, 0.49, 5, 0.49, "prop");
    }
    for (const a of plan.rubble) rubble2.push([a[0], a[1], big ? 40 : 56]);
    for (const [x, z, w, h, d, lift = 0] of plan.solids ?? []) add(x, ground2(x, z) + lift + h / 2, z, w, h, d, "prop");
    for (const [x, z, len, sw] of plan.hedges ?? []) for (let j = 0; j < len; j += 2) {
      const a = sw ? x : x + j - len / 2 + 1, b = sw ? z + j - len / 2 + 1 : z, y = ground2(a, b);
      add(a, y + 0.72, b, sw ? 1.15 : 2, 1.9, sw ? 2 : 1.15, "prop");
      props2.push({ m: "hedge", x: a, z: b, y, sw });
    }
    for (const [x, z] of plan.lamps ?? []) {
      const y = ground2(x, z);
      props2.push({ m: "lamp", x, z, y });
      add(x, y + 1.6, z, 0.22, 3.6, 0.22, "prop");
    }
  }
  if (!big) for (const a of [-1, 1]) for (const b of [-1, 1]) {
    for (const [u, v, len, sw = 0] of [[5, 66, 4], [22, 68, 6], [30, 51, 5], [45, 39, 6, 1], [49, 5, 6], [69, 43, 5], [57, 63, 6], [60, 8, 5, 1], [71, 16, 4], [18, 43, 6], [38, 13, 5, 1]]) {
      const x = u * a, z = v * b, y = ground2(x, z);
      if (id === 1 && !sw && u !== 5) prop("timber", x, z, 4.7, 1.58, 1.56);
      else if (id === 2 && u > 30) add(x, y + 0.55, z, sw ? 0.68 : len, 1.8, sw ? len : 0.68, "stone", 15979433);
      else {
        props2.push({ m: "bags", x, z, y, len, sw, h: 1.18 });
        add(x, y + 0.35, z, sw ? 0.68 : len, 1.61, sw ? len : 0.68, "prop");
      }
    }
    for (const [u, v] of [[4, 52], [9, 68], [24, 41], [38, 46], [42, 4], [45, 28], [60, 58], [67, 34], [54, 3], [71, 50]]) {
      if (id === 3 && (u === 24 || u === 4)) continue;
      prop("crate", a * u, b * v, 1.34, r() > 0.52 ? 2.28 : 1.14, 1.27);
      rubble2.push([a * u, b * v, 12]);
    }
    const coords = id === 1 ? [[47, 14], [46, 17], [48, 21], [68, 32], [66, 29], [69, 51], [71, 55], [61, 64], [37, 63], [33, 59], [29, 68], [24, 51], [40, 46], [55, 58], [62, 53], [51, 36], [41, 9], [64, 17], [62, 14], [10, 47]] : [[48, 24], [70, 55], [28, 62], [44, 18], [60, 42], [48, 66], [9, 43]];
    for (const [u, v] of coords) {
      const x = u * a, z = v * b, y = ground2(x, z);
      trees2.push([x, z, y, 6 + r() * 5]);
      add(x, y + 2, z, 0.49, 5, 0.49, "prop");
    }
    if (id === 3) {
      prop("freight", a < 0 ? -6 : 7, b * (a === b ? 53 : 44), 3.15, 3.86, 9.5);
      prop("freight", a * 23, b * 58, 3.15, 3.86, 9.5);
    } else if (id === 1) prop("tower", a * 65, b * 38, 3.8, 9, 3.8);
    else prop(a === b ? "tank" : "truck", a * 46, b * 32, 2.9, 2.3, 5.75, 0.15 * a);
    if (a === b) prop("truck", a * 4.4, b * 59, 2.35, 2.35, 5.75, 0.14);
  }
  for (const [x, z] of radios2) add(x, ground2(x, z) + 0.75, z, 1.34, 1.83, 1.12, "prop");
  const wet = (x, z) => ground2(x, z) < deep;
  function obstructed2(x, y, z, h = 1.75, pad = 0.34) {
    for (const b of local2(x, z)) if (b.t > y + 0.12 && b.b < y + h && x > b.l - pad && x < b.r + pad && z > b.n - pad && z < b.s + pad) return b;
    return null;
  }
  function move2(p, dx, dz) {
    const r2 = 0.32, steps = max8(1, Math.ceil(hypot5(dx, dz) / 0.12)), top = p.y + 1.795 - p.c * 0.55;
    const shin = p.y + (p.air ? 0.019 : 0.19);
    for (let n = 0; n < steps; n++) {
      let x = clamp(p.x + dx / steps, -MAXX2, MAXX2), z = clamp(p.z + dz / steps, -MAXZ2, MAXZ2);
      for (let pass = 0; pass < 3; pass++) {
        let adjusted = false;
        for (const b of local2(x, z)) {
          if (b.t <= shin || b.b >= top) continue;
          const a = x - clamp(x, b.l, b.r), c = z - clamp(z, b.n, b.s), d2 = a * a + c * c;
          if (d2 >= r2 * r2) continue;
          if (d2 < 1e-12) {
            x = p.x;
            z = p.z;
            continue;
          }
          const d = Math.sqrt(d2), nx = a / d, nz = c / d;
          x += nx * (r2 - d + 1e-5);
          z += nz * (r2 - d + 1e-5);
          const normal = nx * p.vx + nz * p.vz;
          if (normal < 0) {
            p.vx -= normal * nx;
            p.vz -= normal * nz;
          }
          adjusted = true;
        }
        if (!adjusted) break;
      }
      if (deep > -Infinity && wet(x, z) && !wet(p.x, p.z)) {
        if (!wet(x, p.z)) {
          z = p.z;
          p.vz = 0;
        } else if (!wet(p.x, z)) {
          x = p.x;
          p.vx = 0;
        } else {
          x = p.x;
          z = p.z;
          p.vx = p.vz = 0;
        }
      }
      p.x = clamp(x, -MAXX2, MAXX2);
      p.z = clamp(z, -MAXZ2, MAXZ2);
      if (abs5(p.x) === MAXX2 && p.vx * p.x > 0) p.vx = 0;
      if (abs5(p.z) === MAXZ2 && p.vz * p.z > 0) p.vz = 0;
    }
  }
  let serial = 0;
  function trace2(x, y, z, dx, dy, dz, range = 260, land = true) {
    const ix = 1 / (dx || 1e-10), iy = 1 / (dy || 1e-10), iz = 1 / (dz || 1e-10);
    const token = ++serial, sx = Math.sign(dx), sz2 = Math.sign(dz);
    let cx = cell(x), cz = cell(z), tx = sx ? ((cx - MID + (sx > 0)) * 4 - x) * ix : Infinity, tz = sz2 ? ((cz - MID + (sz2 > 0)) * 4 - z) * iz : Infinity;
    while (cx >= 0 && cx < CN && cz >= 0 && cz < CN) {
      for (const b of cells[cx + CN * cz]) {
        if (b.seen === token) continue;
        b.seen = token;
        const u = (b.l - x) * ix, v = (b.r - x) * ix;
        if (max8(u, v) < 0 || min8(u, v) > range) continue;
        const f = (b.n - z) * iz, g = (b.s - z) * iz;
        let a = max8(min8(u, v), min8(f, g), 0), d = min8(max8(u, v), max8(f, g), range);
        if (d < a) continue;
        const j = (b.b - y) * iy, k = (b.t - y) * iy;
        a = max8(a, min8(j, k));
        if (a <= min8(d, max8(j, k))) range = a;
      }
      if (min8(tx, tz) > range) break;
      if (tx < tz) {
        cx += sx;
        tx += 4 * abs5(ix);
      } else {
        cz += sz2;
        tz += 4 * abs5(iz);
      }
    }
    if (land) {
      for (let t = 0.28; t < range; t += 0.42) if (ground2(x + dx * t, z + dz * t) > y + dy * t) {
        range = t;
        break;
      }
    }
    return range;
  }
  function visible2(a, b, h = 1.28) {
    const from2 = sight(a), to = target(b, h);
    const dx = to.x - from2.x, dz = to.z - from2.z, dy = to.y - from2.y;
    if (trace2(from2.x, from2.y, from2.z, dx, dy, dz, 1, false) <= 0.99) return false;
    for (let k = 0.05; k < 1; k += 0.065) if (ground2(from2.x + dx * k, from2.z + dz * k) > from2.y + dy * k) return false;
    return true;
  }
  const X = MAXX2 * 2 + 1, Z = MAXZ2 * 2 + 1, sz = X * Z, walk = new Uint8Array(sz), toll = new Float32Array(sz).fill(1);
  const gx = (i) => i % X - MAXX2, gz = (i) => floor2(i / X) - MAXZ2;
  for (let i = 0; i < sz; i++) {
    const x = gx(i), z = gz(i), y = ground2(x, z);
    walk[i] = +(y >= deep + 0.3 && !obstructed2(x, y, z, 1.79, 0.4));
    if (big && walk[i]) {
      const grade = max8(abs5(ground2(x + 1, z) - y), abs5(ground2(x - 1, z) - y), abs5(ground2(x, z + 1) - y), abs5(ground2(x, z - 1) - y));
      toll[i] = 1 + min8(4, max8(0, grade - 0.3) * 3.4) + (y < (water2 ?? -99) - 0.25 ? 0.5 : 0);
    }
  }
  {
    const label = new Int32Array(sz), stack = new Int32Array(sz);
    let best = 0, most = 0, n = 0;
    for (let i = 0; i < sz; i++) {
      if (!walk[i] || label[i]) continue;
      let top = 1, count = 0;
      stack[0] = i;
      label[i] = ++n;
      while (top) {
        const c = stack[--top], x = c % X;
        count++;
        for (const j of [x ? c - 1 : -1, x < X - 1 ? c + 1 : -1, c - X, c + X]) if (j >= 0 && j < sz && walk[j] && !label[j]) {
          label[j] = n;
          stack[top++] = j;
        }
      }
      if (count > most) {
        most = count;
        best = n;
      }
    }
    for (let i = 0; i < sz; i++) if (label[i] !== best) walk[i] = 0;
  }
  function index(x, z) {
    const cx = Math.round(clamp(x, -MAXX2, MAXX2)) + MAXX2, cz = Math.round(clamp(z, -MAXZ2, MAXZ2)) + MAXZ2, start = cx + X * cz;
    if (walk[start]) return start;
    for (let k = 1; k < 26; k++) {
      let best = -1, near2 = 1e9;
      for (let dz = -k; dz <= k; dz++) for (let dx = -k; dx <= k; dx += abs5(dz) === k ? 1 : 2 * k) {
        const a = cx + dx, b = cz + dz;
        if (a < 0 || b < 0 || a >= X || b >= Z || !walk[a + b * X]) continue;
        const d = hypot5(a - MAXX2 - x, b - MAXZ2 - z);
        if (d < near2) {
          near2 = d;
          best = a + b * X;
        }
      }
      if (best >= 0) return best;
    }
    return start;
  }
  const cost = new Float32Array(sz), from = new Int32Array(sz), mark = new Int32Array(sz), heap = new Int32Array(sz * 4), rank = new Float32Array(sz * 4);
  const around = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  let search = 0;
  function route2(p, x, z) {
    const a = index(p.x, p.z), b = index(x, z);
    if (a === b) return [[x, z]];
    if (!walk[a] || !walk[b]) return [];
    const bx = b % X, bz = floor2(b / X), open = ++search * 2, done = open + 1;
    const ahead = (i) => {
      const u = abs5(i % X - bx), v = abs5(floor2(i / X) - bz);
      return (u + v - 0.5858 * min8(u, v)) * 1.001;
    };
    let n = 1;
    heap[0] = a;
    rank[0] = ahead(a);
    cost[a] = 0;
    from[a] = a;
    mark[a] = open;
    while (n) {
      const i = heap[0], lastNode = heap[--n], lastRank = rank[n];
      for (let k = 0; ; ) {
        let c = 2 * k + 1;
        if (c >= n) {
          heap[k] = lastNode;
          rank[k] = lastRank;
          break;
        }
        if (c + 1 < n && rank[c + 1] < rank[c]) c++;
        if (rank[c] >= lastRank) {
          heap[k] = lastNode;
          rank[k] = lastRank;
          break;
        }
        heap[k] = heap[c];
        rank[k] = rank[c];
        k = c;
      }
      if (mark[i] === done) continue;
      mark[i] = done;
      if (i === b) break;
      const cx = i % X, base = cost[i];
      for (const [d, e, len] of around) {
        if (cx + d < 0 || cx + d >= X) continue;
        const j = i + d + X * e;
        if (j < 0 || j >= sz || !walk[j] || mark[j] === done || d && e && (!walk[i + d] || !walk[i + X * e])) continue;
        const g = base + len * toll[j];
        if (mark[j] === open && g >= cost[j]) continue;
        mark[j] = open;
        cost[j] = g;
        from[j] = i;
        let k = n++;
        const f = g + ahead(j);
        while (k) {
          const u = k - 1 >> 1;
          if (rank[u] <= f) break;
          heap[k] = heap[u];
          rank[k] = rank[u];
          k = u;
        }
        heap[k] = j;
        rank[k] = f;
      }
    }
    if (mark[b] !== done) return [];
    const out = [];
    for (let j = b; j !== a; j = from[j]) out.push([gx(j), gz(j)]);
    return out.reverse();
  }
  const roadArea2 = big ? plan.road : null;
  const decks2 = plan?.decks ?? [];
  const seen2 = decks2.length ? (x, z) => decks2.some(([a, w, l]) => abs5(x - a) < w && abs5(z) < l) ? plan.bed(x, z) : sampled(x, z) : sampled;
  return { houses: houses2, flags: flags2, radios: radios2, pits: pits2, ground: ground2, boxes: boxes2, props: props2, rubble: rubble2, trees: trees2, doors: doors2, windows: windows2, local: local2, MAXX: MAXX2, MAXZ: MAXZ2, obstructed: obstructed2, move: move2, trace: trace2, visible: visible2, route: route2, facades: facades2, bases: bases2, sites: sites2, startPoint: startPoint2, forward: forward2, lanes: lanes2, middle: middle2, flank: flank2, water: water2, HALF: HALF2, roadArea: roadArea2, seen: seen2, decks: decks2 };
}
var mapId = -1;
var houses;
var flags;
var radios;
var pits;
var ground;
var boxes;
var props;
var rubble;
var trees;
var doors;
var windows;
var local;
var MAXX;
var MAXZ;
var obstructed;
var move;
var trace;
var visible;
var route;
var facades;
var bases;
var sites;
var startPoint;
var forward;
var lanes;
var middle;
var flank;
var water;
var HALF;
var roadArea;
var seen;
var decks;
function selectMap(value) {
  const id = Number.isInteger(value) && value > 0 && value < 7 ? value : 0;
  if (mapId === id) return;
  const next = generate(id);
  mapId = id;
  ({ houses, flags, radios, pits, ground, boxes, props, rubble, trees, doors, windows, local, MAXX, MAXZ, obstructed, move, trace, visible, route, facades, bases, sites, startPoint, forward, lanes, middle, flank, water, HALF, roadArea, seen, decks } = next);
}
selectMap(0);

// zdroj/game/movement.js
var { abs: abs3, min: min4, max: max4, cos: cos3, sin: sin4, hypot: hypot2, exp: exp2, sqrt, PI: PI2 } = Math;
var radius = 0.32;
var approach = (a, b, k, dt) => a + (b - a) * (1 - exp2(-k * dt));
var overlaps = (b, x, z, r) => (x - clamp(x, b.l, b.r)) ** 2 + (z - clamp(z, b.n, b.s)) ** 2 < r * r;
function constrainLean(p) {
  if (!p.lean) return;
  const side = Math.sign(p.lean), arm = reach(p), dx = cos3(p.yaw) * arm * side, dz = -sin4(p.yaw) * arm * side;
  const clear = (u) => {
    const x = p.x + dx * u, z = p.z + dz * u;
    if (abs3(x) > MAXX || abs3(z) > MAXZ) return false;
    const head = p.y + 1.81 - 0.55 * p.c - 0.087 * u * u;
    for (const b of local(x, z)) {
      if (b.b >= head || b.t <= head - 0.43) continue;
      if (overlaps(b, x, z, 0.17)) return false;
    }
    const a = p.x + 0.68 * dx * u, c = p.z + 0.68 * dz * u;
    for (const b of local(a, c)) if (b.t > head - 0.69 && b.b < head - 0.24 && overlaps(b, a, c, 0.206)) return false;
    return true;
  };
  const amount = abs3(p.lean);
  for (let n = 1; n <= 3; n++) {
    let hi = amount * n / 3;
    if (clear(hi)) continue;
    let lo = amount * (n - 1) / 3;
    for (let i = 0; i < 6; i++) {
      const m = (lo + hi) * 0.5;
      if (clear(m)) lo = m;
      else hi = m;
    }
    p.lean = side * lo;
    p.leanV = 0;
    break;
  }
}
function incline(p, wanted, dt) {
  const goal = p.air ? 0 : clamp(wanted || 0, -1, 1);
  const rate = goal ? 23 : 27, f = exp2(-rate * dt), delta = (p.lean || 0) - goal, v = (p.leanV || 0) + rate * delta;
  p.lean = clamp(goal + (delta + v * dt) * f, -1, 1);
  p.leanV = ((p.leanV || 0) - rate * v * dt) * f;
  if (!goal && abs3(p.lean) < 1e-3) p.lean = p.leanV = 0;
  constrainLean(p);
}
function lowRoof(p, from, to) {
  const tall = 1.795 - 0.55 * p.c;
  for (const b of local(p.x, p.z)) if (b.b >= from + tall - 1e-6 && b.b < to + tall && overlaps(b, p.x, p.z, radius - 3e-3)) return true;
  return false;
}
function floorAt(p, previous) {
  let floor2 = ground(p.x, p.z);
  for (const b of local(p.x, p.z)) {
    if (b.t <= floor2 || b.t > previous + (p.air ? 0.025 : 0.19)) continue;
    if (overlaps(b, p.x, p.z, radius - 3e-3)) floor2 = b.t;
  }
  return floor2;
}
function ceiling(p) {
  let limit = Infinity;
  for (const b of local(p.x, p.z)) if (b.b > p.y + 0.8 && b.b < limit && overlaps(b, p.x, p.z, radius)) limit = b.b;
  return limit;
}
function crouch(p, amount, dt) {
  const wanted = approach(p.c, amount, amount ? 10 : 7.5, dt);
  p.c = wanted < p.c ? clamp(max4(wanted, (p.y + 1.795 - ceiling(p)) / 0.55)) : wanted;
  if (p.c < 5e-4) p.c = 0;
}
var GRIP = 12;
var GRAVITY = 9.81;
var CLIMB = 1.6;
var heavy = (p) => p.w === 6 ? 0.78 : 1;
function drive(p, x, z, dt) {
  const oldX = p.x, oldZ = p.z, oldY = p.y, initialVx = p.vx, initialVz = p.vz;
  const speed = hypot2(x, z), wasAir = p.air;
  p.vault = max4(0, (p.vault || 0) - dt);
  if (p.vault) {
    x = -sin4(p.yaw) * 2;
    z = -cos3(p.yaw) * 2;
  } else if (!p.air) {
    if (speed > 0.05) {
      const a = x * 0.42 / speed, b = z * 0.42 / speed;
      const grade = (ground(p.x + a, p.z + b) - ground(p.x - a, p.z - b)) / 0.84;
      p.grade = approach(p.grade || 0, clamp(grade, -0.6, 1), 10, dt);
    } else p.grade = approach(p.grade || 0, 0, 9, dt);
    let scale = clamp(1 - p.grade * (p.grade > 0 ? 0.78 : 0.15), 0.4, 1.07);
    if (water !== void 0 && p.y < water) scale /= 1 + 1.1 * min4(1.2, water - p.y);
    scale *= 1 - 0.55 * (p.land || 0) * (p.impact || 0);
    x *= scale;
    z *= scale;
  } else p.grade = approach(p.grade || 0, 0, 9, dt);
  const ax = x - p.vx, az = z - p.vz, dv = hypot2(ax, az);
  const slowing = p.vx * ax + p.vz * az < 0;
  let limit, rate;
  if (p.air) {
    limit = p.vault ? 14 : 1;
    rate = p.vault ? 14 : speed > 0.05 ? 4 : 0;
  } else if (speed < 0.05 || slowing) {
    limit = GRIP;
    rate = 14;
  } else {
    limit = 10 * heavy(p);
    rate = (8 - 5 * (p.run || 0)) * heavy(p);
  }
  const gain = dv ? min4(1, min4(limit / dv, rate) * dt) : 0;
  p.vx += ax * gain;
  p.vz += az * gain;
  if (dv < 0.03 && !p.air) {
    p.vx = x;
    p.vz = z;
  }
  if (speed === 0 && !p.air && hypot2(p.vx, p.vz) < 0.1) p.vx = p.vz = 0;
  move(p, p.vx * dt, p.vz * dt);
  const before = ground(oldX, oldZ), after = ground(p.x, p.z), reached = oldY + CLIMB * dt;
  if (after > reached && after > before) {
    const f = clamp((reached - before) / (after - before));
    p.x = oldX + (p.x - oldX) * f;
    p.z = oldZ + (p.z - oldZ) * f;
    p.vx = (p.x - oldX) / dt;
    p.vz = (p.z - oldZ) / dt;
  }
  let floor2 = floorAt(p, oldY);
  if (floor2 > oldY && lowRoof(p, oldY, floor2)) {
    const X = p.x, Z = p.z;
    p.x = oldX;
    floor2 = floorAt(p, oldY);
    if (lowRoof(p, oldY, floor2)) {
      p.x = X;
      p.z = oldZ;
      floor2 = floorAt(p, oldY);
      if (lowRoof(p, oldY, floor2)) {
        p.x = oldX;
        floor2 = floorAt(p, oldY);
        p.vx = 0;
      }
      p.vz = 0;
    } else p.vx = 0;
  }
  p.land = max4(0, p.land - dt * (3.7 - 1.5 * (p.impact || 0)));
  if (p.air || p.jy > 0 || oldY - floor2 > 0.23) {
    if (!p.air) p.grace = 0.085;
    p.air = true;
    p.y += p.jy * dt - GRAVITY / 2 * dt * dt;
    p.jy -= GRAVITY * dt;
    if (p.jy > 0) {
      const limit2 = ceiling(p) - 1.795 + 0.55 * p.c;
      if (p.y > limit2) {
        p.y = limit2;
        p.jy = 0;
      }
    }
    if (p.y <= floor2) {
      p.fell = -p.jy;
      p.impact = clamp((p.fell - 1.2) / 4.6);
      p.land = p.impact ? 1 : 0;
      p.y = floor2;
      p.jy = 0;
      p.air = false;
      p.vault = 0;
    }
  } else {
    p.y = floor2;
    p.jy = 0;
    p.air = false;
  }
  const travel = hypot2(p.x - oldX, p.z - oldZ), realSpeed = travel / max4(dt, 1e-5);
  p.motion = clamp(realSpeed / 3.8);
  if (!p.air) {
    p.step += travel / stride(realSpeed) * PI2;
    p.grace = 0;
  }
  const rise = wasAir || p.air ? 0 : p.y - oldY;
  p.ride = clamp(((p.ride || 0) - rise) * exp2(-13 * dt), -0.12, 0.1);
  if (abs3(p.ride) < 2e-4) p.ride = 0;
  const side = (p.vx - initialVx) * cos3(p.yaw) - (p.vz - initialVz) * sin4(p.yaw);
  p.sway = approach(p.sway || 0, clamp(side / (dt * 11 || 1), -1, 1), 9, dt);
  breathe(p, realSpeed, dt);
}
function breathe(p, speed, dt) {
  let breath = p.breath ?? 1;
  if (speed > 4.5 && !p.air) breath -= dt * 0.1 * (1 + 1.6 * max4(0, p.grade || 0)) / heavy(p);
  else breath += dt * (speed < 0.4 ? 0.17 : speed < 2.2 ? 0.12 : 0.08);
  p.breath = clamp(breath);
  if (!p.breath) p.winded = true;
  else if (p.breath > 0.33) p.winded = false;
}
function hurdle(p) {
  for (const d of [0.45, 0.65, 0.85]) {
    const x = p.x - sin4(p.yaw) * d, z = p.z - cos3(p.yaw) * d;
    let top = 0;
    for (const b of local(x, z)) if (b.t > p.y + 0.3 && b.b < p.y + 1.2 && overlaps(b, x, z, 0.06)) top = max4(top, b.t - p.y);
    if (top) return top <= 1.25 && !obstructed(x, p.y + top, z, 1.79, 0.16) ? top : 0;
  }
  return 0;
}
function locomotion(p, u, dt) {
  const x = u.x, z = u.z, l = max4(1, hypot2(x, z)), lean = clamp(u.lean || 0, -1, 1);
  crouch(p, u.c ? 1 : 0, dt);
  const run = u.run && z > 0.1 && !lean && !u.fire && !u.aim && !u.c && !p.reload && !p.toss && !p.ready && !p.winded;
  p.run = approach(p.run, run ? 1 : 0, run ? 6 : 9, dt);
  p.aim = approach(p.aim, u.aim && !p.reload && !p.toss && !run && !p.ready ? 1 : 0, 15, dt);
  p.grace = max4(0, (p.grace || 0) - dt);
  p.buffer = u.jump ? 0.11 : max4(0, (p.buffer || 0) - dt);
  if (p.buffer && (!p.air || p.grace > 0) && p.c < 0.4 && !p.land && (p.breath ?? 1) > 0.08 && ceiling(p) - p.y > 1.89) {
    const top = z >= 0 ? hurdle(p) : 0;
    if (top) {
      p.jy = sqrt(2 * GRAVITY * (top + 0.07));
      p.vault = p.jy / GRAVITY + 0.2;
      p.ready = max4(p.ready || 0, p.vault);
    } else p.jy = 2.9;
    p.breath = max4(0, (p.breath ?? 1) - (top ? 0.12 : 0.08));
    p.air = true;
    p.buffer = p.grace = 0;
  }
  const v = (3.8 + 2.2 * p.run * min4(1, 0.6 + (p.breath ?? 1) * 2)) * (p.w === 6 ? 0.82 : p.w === 5 ? 1.04 : 1) * (1 - 0.55 * p.c) * (1 - 0.5 * p.aim) * (1 - 0.4 * abs3(p.lean || 0)) * (p.winded ? 0.88 : 1) / l;
  const dx = x * 0.8, dz = z < 0 ? z * 0.64 : z;
  drive(p, (cos3(p.yaw) * dx - sin4(p.yaw) * dz) * v, (-sin4(p.yaw) * dx - cos3(p.yaw) * dz) * v, dt);
  incline(p, lean, dt);
}

// zdroj/game/objectives.js
var { hypot: hypot3, min: min5, max: max5, random } = Math;
var isRound = (m) => m === 2 || m === 3 || m === 5;
var hostile = (g, a, b) => a !== b && (g.mode === 6 || a.team !== b.team);
var ranking = (g) => [...g.players].sort((a, b) => b.k - a.k || a.d - b.d || a.id - b.id);
var home = (x, z) => ({ x, z, carrier: -1, back: 0 });
var near = (p, x, z, r) => hypot3(x - p.x, z - p.z) < r;
function resetObjectives(g) {
  if (g.mode === 4) g.colors = bases.map((pair) => home(...pair));
  if (g.mode === 5) g.charge = { x: g.players[0].x, z: g.players[0].z, carrier: 0 };
}
function dropItems(g, p) {
  for (const f of g.colors || []) if (f.carrier === p.id) Object.assign(f, { carrier: -1, back: 20, x: p.x, z: p.z });
  if (g.charge?.carrier === p.id) Object.assign(g.charge, { carrier: -1, x: p.x, z: p.z });
}
function capture(g, dt, emit) {
  for (const [team, f] of g.colors.entries()) {
    if (f.carrier !== -1) {
      const p = g.players[f.carrier];
      if (!p.hp) {
        dropItems(g, p);
        continue;
      }
      f.x = p.x;
      f.z = p.z;
      const own = g.colors[p.team];
      if (own.carrier === -1 && !own.back && near(p, own.x, own.z, 2.4)) {
        g.score[p.team]++;
        emit(g, "ctf", team, "score", p.id);
        Object.assign(f, home(...bases[team]));
      }
    } else if (f.back > 0 && ((f.back -= dt) <= 0 || g.players.some((p) => p.hp && p.team === team && near(p, f.x, f.z, 1.9)))) {
      emit(g, "ctf", team, "return");
      Object.assign(f, home(...bases[team]));
    } else {
      const p = g.players.find((p2) => p2.hp && p2.team !== team && near(p2, f.x, f.z, 1.9));
      if (p) {
        p.protected = 0;
        f.carrier = p.id;
        f.back = 0;
        f.x = p.x;
        f.z = p.z;
        emit(g, "ctf", team, "take", p.id);
      }
    }
  }
}
function plant(g, dt, emit) {
  const c = g.charge, active = g.station >= 0;
  const win = (tm, why) => {
    g.score[tm]++;
    g.roundwin = tm;
    g.reason = why;
    g.end = 3.6;
  };
  if (active && g.time <= 0) {
    emit(g, "boom", c.x, ground(c.x, c.z) + 0.4, c.z);
    return win(0, "Nálož explodovala");
  }
  if (!g.players.some((p) => p.hp && p.team === 1)) return win(0, "Obrana vyřazena");
  if (!active && (!g.players.some((p) => p.hp && p.team === 0) || g.time <= 0)) return win(1, "Stanoviště ubráněna");
  if (!active) {
    if (c.carrier !== -1 && !g.players[c.carrier].hp) dropItems(g, g.players[c.carrier]);
    if (c.carrier === -1) {
      const p = g.players.find((p2) => p2.hp && p2.team === 0 && near(p2, c.x, c.z, 1.95));
      if (p) {
        c.carrier = p.id;
        emit(g, "pickup", p.id);
      }
    }
    if (c.carrier !== -1) {
      const p = g.players[c.carrier];
      c.x = p.x;
      c.z = p.z;
    }
  }
  for (const [i, [x, z]] of sites.entries()) {
    if (active && i !== g.station) continue;
    const allowed = (p2) => p2.hp && (active ? p2.team === 1 : p2.id === c.carrier) && near(p2, x, z, 3.6) && !p2.air && !p2.reload && !p2.toss && !p2.ready && (p2.bot ? p2.c > 0.65 : p2.input?.use && !p2.input?.fire);
    const prev = g.players[g.operator[i]], p = prev && allowed(prev) ? prev : g.players.find(allowed);
    if (!p || p !== prev) g.progress[i] = 0;
    g.operator[i] = p?.id ?? -1;
    if (!p) continue;
    p.protected = 0;
    g.progress[i] += dt / (active ? 4 : 2.5);
    if (g.progress[i] >= 1) {
      g.progress = [0, 0];
      g.operator = [-1, -1];
      if (active) return win(1, "Nálož zneškodněna");
      g.station = i;
      g.time = 35;
      Object.assign(c, { x, z, carrier: -1 });
      emit(g, "plant", i);
      return;
    }
  }
}
function flagGoal(g, p) {
  const own = g.colors[p.team], away = g.colors[1 - p.team], n = p.id >> 1;
  if (away.carrier === p.id) return bases[p.team];
  const defender = n % 10 === 1;
  if ((own.back || own.carrier !== -1) && (defender || n % 3 === 2 || away.carrier !== -1 && n % 2)) return [own.x, own.z];
  if (defender) return [own.x + (n % 3 - 1) * 8 + random() * 3, own.z * 0.74];
  if (away.carrier !== -1) return [away.x + (n % 2 ? 4 : -4), away.z + (p.team ? -6 : 6)];
  if (n % 3 && p.z * (p.team ? -1 : 1) > 2 && !p.raided) return [n > 5 ? (n % 3 === 1 ? -1 : 1) * flank[2] : flank[n % 3 === 1 ? 0 : 1], p.team ? 4 : -4];
  p.raided = true;
  return [away.x, away.z];
}
function chargeGoal(g, p) {
  const c = g.charge, n = p.id >> 1;
  if (g.station >= 0) return sites[g.station];
  if (p.team) return sites[n % 2];
  if (c.carrier === -1) return [c.x, c.z];
  return sites[(g.round + g.map + (n % 4 === 3 && p.id !== c.carrier ? 1 : 0)) % 2];
}
var cachedMap = -1;
var all = [];
function soloStart(p, g) {
  if (cachedMap !== mapId) {
    cachedMap = mapId;
    all = [];
    const sx = MAXX > 80 ? 20 : 16, sz = MAXX > 80 ? 21 : 17;
    for (let z = -Math.floor((MAXZ - 16) / sz) * sz; z <= MAXZ - 16; z += sz) for (let x = -Math.floor((MAXX - 12) / sx) * sx; x <= MAXX - 12; x += sx) {
      if (water !== void 0 && ground(x, z) < water + 0.1 || obstructed(x, ground(x, z), z, 1.9, 0.75)) continue;
      if (MAXX > 80 && !route({ x: 0, z: -60 }, x, z).length) continue;
      all.push([x, z]);
    }
  }
  let best = -1, point;
  for (const [x, z] of all) {
    let d = 48;
    for (const q of g.players) if (q !== p && q.hp) d = min5(d, hypot3(q.x - x, q.z - z));
    const value = d + random() * 3;
    if (value > best) {
      best = value;
      point = [x, z];
    }
  }
  return point;
}

// zdroj/game/ranks.js
var ranks = [
  {
    name: "Rekrut",
    label: "Velmi lehká",
    note: "Rozhlíží se pomalu a při střelbě většinou stojí.",
    delay: 1.04,
    jitter: 0.32,
    scan: 0.28,
    range: 29,
    view: 1.25,
    turn: 5,
    spread: 0.108,
    close: 0.58,
    strafe: 0.15,
    pace: 0.81,
    burst: 2,
    pause: 0.9,
    cover: 0
  },
  {
    name: "Vojín",
    label: "Lehká",
    note: "Střílí krátké dávky a při souboji mírně uhýbá.",
    delay: 0.74,
    jitter: 0.27,
    scan: 0.22,
    range: 38,
    view: 1.53,
    turn: 8,
    spread: 0.074,
    close: 0.44,
    strafe: 0.72,
    pace: 0.93,
    burst: 3,
    pause: 0.63,
    cover: 0
  },
  {
    name: "Desátník",
    label: "Střední",
    note: "Střídá pohyb a palbu. Při přebíjení se schová za nízký kryt.",
    delay: 0.49,
    jitter: 0.23,
    scan: 0.14,
    range: 47,
    view: 1.83,
    turn: 12,
    spread: 0.047,
    close: 0.34,
    strafe: 1.39,
    pace: 1,
    burst: 4,
    pause: 0.39,
    cover: 1
  },
  {
    name: "Seržant",
    label: "Těžká",
    note: "Rychle zamíří, uhýbá do stran a při zásahu hledá kryt.",
    delay: 0.28,
    jitter: 0.16,
    scan: 0.1,
    range: 54,
    view: 1.97,
    turn: 15,
    spread: 0.03,
    close: 0.27,
    strafe: 1.83,
    pace: 1.055,
    burst: 5,
    pause: 0.29,
    cover: 2
  },
  {
    name: "Veterán",
    label: "Velmi těžká",
    note: "Rychle opětuje palbu, přesně střílí i na dálku a mezi dávkami se kryje.",
    delay: 0.155,
    jitter: 0.12,
    scan: 0.075,
    range: 61,
    view: 2.08,
    turn: 19,
    spread: 0.021,
    close: 0.2,
    strafe: 2.23,
    pace: 1.12,
    burst: 6,
    pause: 0.215,
    cover: 3
  }
];
var difficulty = (n) => Number.isInteger(n) && n >= 0 && n < ranks.length ? n : 2;

// zdroj/game/weapons.js
var primary = [0, 1, 2, 4, 5, 6, 7];
var mag = [30, 8, 5, 7, 32, 32, 50, 10];
var reserve = [120, 64, 35, 49, 128, 128, 150, 60];
var load = [2.04, 1.66, 2.52, 1.37, 2.23, 2.31, 4.15, 2.87];
var interval = [0.095, 0.302, 1.1, 0.22, 0.11, 0.102, 0.054, 0.78];
var power = [30, 65, 112, 35, 32, 29, 37, 87];
var spread = [0.017, 9e-3, 0.038, 0.018, 0.014, 0.019, 0.027, 8e-3];
var automatic = (w) => w === 0 || w === 4 || w === 5 || w === 6;

// zdroj/game/sim.js
var { cos: cos4, sin: sin5, atan2, hypot: hypot4, PI: PI3, min: min6, max: max6, abs: abs4, random: random2, round: round2 } = Math;
var planned = 0;
var bots = ["Lewis", "Varga", "Miller", "Keller", "Novák", "Wolf", "Morgan", "Otto", "Davis", "Richter", "Taylor", "Weber", "Clark", "Brandt", "Baker", "Adler", "Evans", "Lang", "Mason", "Fischer", "Bell", "Seidel", "Grant", "Braun", "Hayes", "Vogel", "Walker", "Busch", "Wilson", "Koch"];
var timeLimit = [360, 360, 125, 125, 600, 150, 480];
var limits = [30, 120, 3, 3, 3, 3, 20];
var goalOf = (mode, size) => mode === 0 ? size >= 15 ? 75 : size >= 10 ? 50 : 30 : limits[mode];
var angle = (x) => atan2(sin5(x), cos4(x));
function faces(a, b) {
  if (!a.lean && !b.lean) return -atan2(b.x - a.x, a.z - b.z);
  const from = sight(a), to = target(b);
  return -atan2(to.x - from.x, from.z - to.z);
}
var dist = (a, b) => hypot4(a.x - b.x, a.z - b.z);
function makeSim(mode, diff, name, weapon, size = 5) {
  size = [5, 10, 15].includes(size) ? size : 5;
  let g = { size, map: mapId, mode, diff: difficulty(diff), score: [0, 0], time: timeLimit[mode], t: 0, round: 1, end: 0, roundwin: -1, winner: -1, flags: flags.map(([x, z]) => ({ x, z, value: 0, team: -1 })), players: [], events: [], bombs: [], serial: 0, station: -1, progress: [0, 0], operator: [-1, -1], reason: "" };
  for (let id = 0; id < size * 2; id++) {
    const p = { id, team: id % 2, name: id ? bots[id] : name, bot: id !== 0, gun: id ? [0, 4, 0, 5, 7, 1, 6, 6, 2, 7][id % 10] : weapon, k: 0, d: 0, life: 0 };
    g.players.push(p);
    spawn(p, g);
  }
  resetObjectives(g);
  return g;
}
function spawn(p, g) {
  const u = p.id >> 1;
  let [x, z] = g.mode === 6 ? soloStart(p, g) : startPoint(p.team, u);
  if (p.d && !isRound(g.mode) && g.mode !== 6) {
    let best = -1;
    for (let n = 0; n < 15; n++) {
      const [a, b] = startPoint(p.team, n);
      const gap = min6(...g.players.filter((o) => o.hp && o !== p).map((o) => hypot4(a - o.x, b - o.z) * (o.team === p.team ? 5 : 1)), 42) + random2() * 4;
      if (gap > best) {
        x = a;
        z = b;
        best = gap;
      }
    }
    const close = (a, b, own) => min6(99, ...g.players.filter((o) => o.hp && o !== p && o.team === p.team === own).map((o) => hypot4(a - o.x, b - o.z)));
    const safe = forward[p.team].filter(([a, b]) => close(a, b, false) > 46 && close(a, b, true) > 1.6);
    if (safe.length) [x, z] = safe[Math.floor(random2() * safe.length)];
  }
  p.life++;
  arise(p, x, z, g.mode === 6 ? atan2(x, z) : p.team ? PI3 : 0);
}
function arise(p, x, z, yaw) {
  Object.assign(p, { x, z, y: ground(x, z), yaw, vx: 0, vz: 0, air: false, land: 0, impact: 0, grade: 0, ride: 0, sway: 0, grace: 0, buffer: 0, lean: 0, leanV: 0, ready: 0, breath: 1, winded: false, vault: 0, fell: 0, inventory: {}, pitch: 0, c: 0, jy: 0, hp: 100, protected: 2.5, dead: 0, hit: 0, hitdir: 0, last: -10, hurt: -10, slot: 0, w: p.gun, ammo: [mag[p.gun], 7], supply: [reserve[p.gun], 49], reload: 0, cool: 0, gren: 1, toss: 0, step: 0, motion: 0, run: 0, aim: 0, target: -1, think: random2() * 0.2, hideUntil: 0, shelter: null, next: 0, path: [], lane: [1, 0, 1, 2, 2][(p.id >> 1) % 5], raided: false, advance: false, delay: 0.5, positioned: false, silent: 0, clock: 0, nextShot: 0, stuck: 0, burst: 0, wait: 0, side: 1, input: null });
}
function event(g, type, ...detail) {
  g.events.push([++g.serial, g.t, type, ...detail]);
  if (g.events.length > 42) g.events.shift();
}
function damage(g, p, q, n, head, w) {
  if (q.protected > 0 || q.hp <= 0) return;
  q.hp = max6(0, q.hp - n);
  q.hit = 0.29;
  q.hurt = g.t;
  q.hitdir = faces(q, p);
  event(g, "hit", p.id, q.id, n, head, q.hp === 0, w);
  if (q.hp === 0) {
    dropItems(g, q);
    q.vx = q.vz = 0;
    q.dead = g.mode === 4 ? 6 : 3;
    q.d++;
    q.motion = 0;
    q.jy = 0;
    q.killer = p !== q ? p.name : w === 9 ? "pád z výšky" : "vlastní granát";
    if (p !== q) {
      p.k++;
      if (!g.mode) g.score[p.team]++;
    }
  }
}
function fallen(g, p) {
  const v = p.fell;
  p.fell = 0;
  if (v > 7 && p.hp && !g.ghost) damage(g, p, p, min6(200, round2((v - 7) * 20)), false, 9);
}
function reload(p) {
  if (!p.ready && !p.reload && p.supply[p.slot] > 0 && p.ammo[p.slot] < mag[p.w] && p.toss <= 0) p.reload = load[p.w];
}
function launch(g, p) {
  if (!p.gren || p.toss || p.reload || p.ready) return;
  p.gren--;
  p.toss = 0.71;
  p.cool = 0.66;
  p.protected = 0;
  if (g.ghost) {
    event(g, "throw", p.id);
    return;
  }
  const f = cos4(p.pitch) * 18, origin = sight(p);
  g.bombs.push({ x: origin.x, y: origin.y - 0.08, z: origin.z, vx: -sin5(p.yaw) * f, vz: -cos4(p.yaw) * f, vy: sin5(p.pitch) * 17 + 5, t: 2.13, id: p.id, n: g.serial });
  event(g, "throw", p.id);
}
function fly(b, dt) {
  b.t -= dt;
  b.vy -= 15 * dt;
  const x = b.x + b.vx * dt, z = b.z + b.vz * dt;
  if (obstructed(x, b.y, b.z, 0.13, 0.09)) b.vx *= -0.42;
  else b.x = x;
  if (obstructed(b.x, b.y, z, 0.13, 0.09)) b.vz *= -0.42;
  else b.z = z;
  b.y += b.vy * dt;
  const y = ground(b.x, b.z) + 0.1;
  if (b.y < y) {
    b.y = y;
    b.vy = abs4(b.vy) * 0.38;
    b.vx *= 0.66;
    b.vz *= 0.66;
  }
}
function lob(g, p, spot) {
  const yaw = -atan2(spot.x - p.x, -(spot.z - p.z)), from = sight({ ...p, yaw, pitch: 0 });
  let best = null, near2 = 3.4;
  for (let pitch = -0.3; pitch < 0.95; pitch += 0.16) {
    const f = cos4(pitch) * 18, b = { x: from.x, y: from.y - 0.08, z: from.z, vx: -sin5(yaw) * f, vz: -cos4(yaw) * f, vy: sin5(pitch) * 17 + 5, t: 2.13 };
    while (b.t > 0) fly(b, 1 / 30);
    const d = hypot4(b.x - spot.x, b.z - spot.z) + abs4(b.y - spot.y) * 0.5;
    if (d < near2 && !g.players.some((q) => q.hp && !hostile(g, p, q) && hypot4(b.x - q.x, b.z - q.z) < 9)) {
      near2 = d;
      best = pitch;
    }
  }
  if (best === null) return false;
  p.yaw = yaw;
  p.pitch = best;
  launch(g, p);
  return true;
}
function grenades(g, dt) {
  for (const b of g.bombs) {
    fly(b, dt);
    if (b.t <= 0) {
      const p = g.players[b.id];
      event(g, "boom", b.x, b.y, b.z);
      for (const q of g.players) {
        const l = dist(b, q);
        if (!hostile(g, p, q) && p !== q || l > 8 || !q.hp) continue;
        const los = trace(b.x, b.y + 0.24, b.z, q.x - b.x, q.y + 0.7 - b.y, q.z - b.z, 1, false) > 0.97;
        if (los || l < 1.6) damage(g, p, q, Math.ceil((8 - l) * 22), false, 8);
      }
    }
  }
  g.bombs = g.bombs.filter((b) => b.t > 0);
}
var scattered = (n, k) => {
  const x = sin5(n % 65536 * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
function shoot(g, p, spread2 = -1) {
  if (p.ready > 0 || p.cool > 0 || p.reload > 0 || p.toss > 0 || !p.hp) return;
  const w = p.w;
  if (p.ammo[p.slot] === 0) {
    if (p.supply[p.slot]) reload(p);
    else if (p.bot && p.slot === 0) {
      p.slot = 1;
      p.w = 3;
    }
    return;
  }
  const now = p.remote ? p.clock : g.t;
  const overrun = automatic(w) && p.nextShotW === w ? clamp(now - (p.nextShot ?? 0), 0, 0.017) : 0;
  p.protected = 0;
  p.last = g.t;
  p.cool = interval[w] - (now - (p.nextShot ?? 0) < 0.022 ? overrun : 0);
  p.nextShot = now + p.cool;
  p.nextShotW = w;
  p.ammo[p.slot]--;
  const noise = spread2 >= 0 ? spread2 : (spread[w] * (1 - p.aim * (w === 6 ? 0.64 : 0.91)) + p.motion * (w === 6 ? 0.026 : 8e-3) + (p.air ? 0.028 : 0) + 9e-3 * (1 - (p.breath ?? 1))) * (1 - p.c * (w === 6 ? 0.65 : 0.32));
  const a = p.remote ? scattered(p.seq, 1) : random2(), b = p.remote ? scattered(p.seq, 2) : random2();
  const yaw = p.yaw + noise * (a * 2 - 1), pitch = p.pitch + noise * (b * 2 - 1);
  const dx = -sin5(yaw) * cos4(pitch), dy = sin5(pitch), dz = -cos4(yaw) * cos4(pitch), origin = sight(p), { x, y, z } = origin;
  let range = trace(x, y, z, dx, dy, dz), hit = null, head = false;
  for (const q of g.players) {
    if (!q.hp || !hostile(g, p, q) || q.protected > 0) continue;
    let body = q;
    if (p.view && g.past) {
      const a2 = q.x - x, b2 = q.z - z, along = a2 * dx + b2 * dz;
      if (along < -4 || (a2 - dx * along) ** 2 + (b2 - dz * along) ** 2 > 16 + 0.07 * along * along * dy * dy) continue;
      body = g.past(q, p.view);
    }
    const impact = intersection(body, origin, dx, dy, dz);
    if (!impact || impact.distance > range + 3e-3) continue;
    range = impact.distance;
    hit = q;
    head = impact.head;
  }
  event(g, "shot", p.id, w, x, y, z, x + dx * range, y + dy * range, z + dz * range, !!hit);
  if (hit && !g.ghost) {
    const n = power[w] * (head ? 2.45 : 1) * (automatic(w) && w !== 6 && range > 32 ? 0.75 : 1) * (p.bot ? 0.72 : 1);
    damage(g, p, hit, Math.round(n), head, w);
  }
}
function equip(p, gun, initial = false) {
  if (!primary.includes(gun) || gun === p.gun) return false;
  p.inventory ??= {};
  p.inventory[p.gun] = [p.ammo[0], p.supply[0]];
  const [rounds, stock] = p.inventory[gun] ?? [mag[gun], reserve[gun]];
  p.gun = gun;
  p.slot = 0;
  p.w = gun;
  p.ammo[0] = rounds;
  p.supply[0] = stock;
  p.reload = 0;
  p.aim = 0;
  p.nextShotW = -1;
  if (p.hp && !initial) {
    p.ready = gun === 6 ? 0.82 : 0.55;
    p.cool = max6(p.cool, p.ready);
  }
  return true;
}
function control(g, p, u, dt) {
  p.yaw = u.yaw;
  p.pitch = u.pitch;
  if (p.slot !== u.slot) {
    p.slot = u.slot;
    p.w = p.slot ? 3 : p.gun;
    p.cool = max6(p.cool, 0.21);
    p.reload = 0;
  }
  locomotion(p, u, dt);
  if (u.reload) reload(p);
  if (u.grenade) launch(g, p);
  if (u.fire || u.tap) shoot(g, p);
  u.reload = u.grenade = u.jump = u.tap = false;
}
function timers(p, dt) {
  for (const key of ["cool", "toss", "ready"]) p[key] = max6(0, p[key] - dt);
  if (p.reload > 0) {
    p.reload = max6(0, p.reload - dt);
    if (!p.reload) {
      const n = min6(mag[p.w] - p.ammo[p.slot], p.supply[p.slot]);
      p.ammo[p.slot] += n;
      p.supply[p.slot] -= n;
    }
  }
}
var STEP = 1 / 60;
function command(g, p, u) {
  p.clock = (p.clock || 0) + STEP;
  p.seq = u.n;
  if (!p.hp || g.end > 0 || g.winner !== -1) return;
  timers(p, STEP);
  if (primary.includes(u.gun) && u.gun !== p.gun) {
    equip(p, u.gun, !p.positioned);
  }
  p.positioned = true;
  p.input = u;
  control(g, p, u, STEP);
  if (p.fell) fallen(g, p);
  if (!p.ammo[p.slot] && !p.reload && !p.cool) reload(p);
}
function setDifficulty(g, n) {
  const value = difficulty(n);
  if (g.diff === value) return;
  g.diff = value;
  for (const p of g.players) if (p.bot) {
    p.think = 0;
    p.target = -1;
    p.wait = 0;
    p.burst = 0;
    p.hideUntil = 0;
    p.shelter = null;
  }
}
function takeCover(p, q, skill) {
  const state = { x: p.x, z: p.z, y: p.y, c: 1 };
  if (!visible(q, state, 1.54)) return state;
  if (skill.cover < 2) return null;
  for (const side of [p.side, -p.side]) {
    for (let i = 1; i <= skill.cover * 3; i++) {
      const x = p.x + cos4(p.yaw) * side * i * 0.33, z = p.z - sin5(p.yaw) * side * i * 0.33, y = ground(x, z);
      if (abs4(x) > MAXX || abs4(z) > MAXZ || obstructed(x, y, z, 1.31, 0.37)) break;
      Object.assign(state, { x, y, z });
      if (!visible(q, state, 1.54)) return state;
    }
  }
  return null;
}
function brain(g, p, dt) {
  const skill = ranks[g.diff];
  const site = g.mode === 5 ? chargeGoal(g, p) : g.mode === 3 ? radios[g.station !== -1 ? g.station : ((p.id >> 1) + g.round) % 2] : null;
  p.think -= dt;
  p.delay -= dt;
  p.next -= dt;
  p.wait -= dt;
  if (p.shelter && g.t < p.hideUntil) {
    const dx = p.shelter.x - p.x, dz = p.shelter.z - p.z, l = hypot4(dx, dz);
    crouch(p, 1, dt);
    p.motion = l > 0.1 ? 0.65 : 0;
    if (p.motion) {
      const step = min6(3.3, l / dt) / l;
      p.wantX = dx * step;
      p.wantZ = dz * step;
    }
    return;
  }
  p.shelter = null;
  if (g.diff) for (const b of g.bombs) {
    const dx = p.x - b.x, dz = p.z - b.z, l = hypot4(dx, dz);
    if (l < 6.5 && b.t < 1.5 + g.diff * 0.06 && abs4(b.y - p.y) < 3) {
      crouch(p, 0, dt);
      p.motion = 1;
      p.wantX = dx / (l || 1) * 5.7 + p.side * 0.9;
      p.wantZ = dz / (l || 1) * 5.7;
      p.next = 0;
      return;
    }
  }
  const scanning = p.think <= 0;
  if (scanning) {
    p.think = skill.scan * (1 + random2() * 0.75);
    let best = -1, near2 = skill.range;
    for (const q2 of g.players) {
      if (!hostile(g, p, q2) || !q2.hp || q2.protected > 0) continue;
      const dis = dist(q2, p);
      if (dis >= near2 || dis > 8 + g.diff && abs4(angle(faces(p, q2) - p.yaw)) > skill.view && g.t - q2.last > 0.7 + g.diff * 0.29) continue;
      if (!visible(p, q2)) continue;
      best = q2.id;
      near2 = dis;
    }
    if (best !== p.target) {
      p.target = best;
      p.delay = skill.delay + random2() * skill.jitter;
      if (g.mode !== 4) p.next = 0;
      p.burst = 0;
      p.side = random2() < 0.5 ? 1 : -1;
    }
  }
  let q = g.players[p.target];
  if (q && !q.hp) q = null;
  if (q) p.spot = { x: q.x, y: q.y, z: q.z, t: g.t, id: q.id };
  if (scanning && p.spot) {
    const age = g.t - p.spot.t, l = dist(p, p.spot);
    if (age > 4 || !g.players[p.spot.id].hp) p.spot = null;
    else if (g.diff && p.gren && l > 9 && l < 29 && g.t > (g.lob || 0) && !p.reload && !p.toss && !p.ready && random2() < (q ? 0.02 + g.diff * 0.018 : 0.25 + g.diff * 0.15)) {
      g.lob = g.t + 0.5;
      if (lob(g, p, p.spot)) {
        g.lob = g.t + 3.6 - g.diff * 0.45;
        p.spot = null;
        p.motion = 0;
        return;
      }
    }
  }
  if (site && (g.mode !== 5 || g.station >= 0 || g.charge.carrier === p.id) && p.team === +(g.station >= 0) && hypot4(p.x - site[0], p.z - site[1]) < 3.1 && (!q || g.station >= 0 && g.time < 9)) {
    p.motion = 0;
    crouch(p, 1, dt);
    return;
  }
  crouch(p, 0, dt);
  const dash = g.mode === 4 && (g.colors[1 - p.team].carrier === p.id || (p.id >> 1) % 10 !== 1 && (p.id >> 1) % 3 !== 0);
  if (q && !dash) {
    if (scanning && skill.cover && (p.reload || skill.cover >= 2 && g.t - p.hurt < 0.32 || skill.cover === 3 && p.wait > 0.14)) {
      p.shelter = takeCover(p, q, skill);
      if (p.shelter) {
        p.hideUntil = g.t + max6(p.reload + 0.06, p.wait, 0.26);
        p.side *= -1;
        return;
      }
    }
    p.yaw += angle(faces(p, q) - p.yaw) * min6(1, dt * skill.turn);
    const l = dist(p, q), dy = target(q).y - eye(p);
    p.pitch = atan2(dy, l);
    p.motion = skill.strafe * 0.25;
    const sway = p.side * cos4(g.t * (1.36 + g.diff * 0.28) + p.id) * skill.strafe, adv = (l > 19 ? 1.13 : l < 5 ? -0.87 : 0) * skill.pace;
    p.wantX = cos4(p.yaw) * sway - sin5(p.yaw) * adv;
    p.wantZ = -sin5(p.yaw) * sway - cos4(p.yaw) * adv;
    if (p.delay <= 0 && p.cool <= 0 && p.wait <= 0 && !p.reload && abs4(angle(faces(p, q) - p.yaw)) < 0.17) {
      shoot(g, p, skill.spread + skill.close / max6(l, 2));
      if (++p.burst >= (p.w === 6 ? skill.burst + 3 : automatic(p.w) ? skill.burst : 2)) {
        p.burst = 0;
        p.wait = skill.pause * (1 + random2() * 0.66);
        if (skill.cover >= 2) p.side *= -1;
      }
    }
  } else {
    if (p.ammo[p.slot] <= mag[p.w] * 0.32) reload(p);
    if (p.next <= 0 && planned < (g.plans || 5)) {
      planned++;
      const dir = p.team ? -1 : 1;
      let x = lanes[p.lane], z = 0;
      if (g.mode === 4) {
        [x, z] = flagGoal(g, p);
      } else if (g.mode === 5 && g.station < 0 && g.charge.carrier === -1 && !p.team) {
        [x, z] = site;
      } else if (site) {
        x = site[0] + (random2() - 0.5) * 3;
        z = site[1] + (random2() - 0.5) * 3 + (p.team && g.station < 0 ? -1 : 0);
      } else if (g.mode === 1) {
        const f = g.flags[p.lane];
        if (f.team === p.team && random2() < 0.58) {
          const targets = g.flags.filter((t) => t.team !== p.team);
          if (targets.length) p.lane = g.flags.indexOf(targets[Math.floor(random2() * targets.length)]);
        }
        x = g.flags[p.lane].x + (random2() - 0.5) * 3;
        z = g.flags[p.lane].z + (random2() - 0.5) * 4;
      } else {
        if (g.mode === 6 || abs4(p.z - dir * middle) < 4 || p.z * dir < 0 || g.t > 26 && g.mode === 2) p.advance = true;
        if (p.advance) {
          const enemies = g.players.filter((o) => hostile(g, p, o) && o.hp > 0);
          const t = enemies.sort((a, b) => dist(p, a) - dist(p, b))[0];
          if (t) {
            x = t.x;
            z = t.z;
          }
        } else {
          if (p.id >= 10) x = forward[0].length ? lanes[(p.id >> 1) % 3] : startPoint(p.team, p.id >> 1)[0] * 0.91;
          x += (p.id >> 1 === 1 ? -2 : 1.55) * dir;
          z = dir * middle;
        }
      }
      p.path = route(p, x, z);
      p.next = (g.mode === 4 || g.mode === 5 ? 0.77 : 1.35) + random2() * 0.62;
    }
    while (p.path.length && hypot4(p.path[0][0] - p.x, p.path[0][1] - p.z) < 0.43) p.path.shift();
    const wp = p.path[0];
    if (wp) {
      const dx = wp[0] - p.x, dz = wp[1] - p.z, l = hypot4(dx, dz);
      const turn2 = angle(-atan2(dx, -dz) - p.yaw);
      if (q && dash) {
        p.yaw += clamp(angle(faces(p, q) - p.yaw), -dt * 5.7, dt * 5.7);
        p.pitch = atan2(target(q).y - eye(p), max6(0.4, dist(p, q)));
        if (p.delay <= 0 && p.cool <= 0 && p.wait <= 0 && !p.reload && abs4(angle(faces(p, q) - p.yaw)) < 0.17) {
          shoot(g, p, skill.spread * 1.35 + skill.close / max6(2, dist(p, q)));
          if (++p.burst >= skill.burst) {
            p.burst = 0;
            p.wait = skill.pause;
          }
        }
      } else p.yaw += clamp(turn2, -dt * 5.7, dt * 5.7);
      p.pitch *= Math.exp(-dt * 8);
      const speed = min6(p.winded ? 3.4 : 5.9, (dash ? 5.8 : p.path.length > 15 ? 5.3 : 3.6) * skill.pace) * (dash && q ? 0.84 : 1 - 0.47 * min6(1, abs4(turn2) / 1.7));
      p.wantX = dx * speed / l;
      p.wantZ = dz * speed / l;
    } else if (p.next > 0.24) p.next = 0.24;
  }
}
function steer(g, p, dt) {
  p.wantX = p.wantZ = 0;
  brain(g, p, dt);
  const speed = hypot4(p.wantX, p.wantZ);
  p.run += (clamp((speed - 3.8) / 1.5) - p.run) * (1 - Math.exp(-dt * 7));
  drive(p, p.wantX, p.wantZ, dt);
  if (p.lean) incline(p, 0, dt);
  if (speed > 2 && p.motion < 0.16) {
    p.stuck += dt;
    if (p.stuck > 0.34) {
      p.next = 0;
      p.stuck = 0;
      const side = random2() > 0.5 ? 1 : -1;
      p.vx = -p.wantZ * 0.55 * side;
      p.vz = p.wantX * 0.55 * side;
    }
  } else p.stuck = 0;
}
function sabotage(g, dt) {
  const active = g.station >= 0;
  const win = (tm, why) => {
    g.score[tm]++;
    g.roundwin = tm;
    g.reason = why;
    g.end = 3.6;
  };
  for (let i = 0; i < 2; i++) {
    if (active && g.station !== i) continue;
    const [x, z] = radios[i];
    const user = g.players.find((p) => p.hp && p.team === +active && hypot4(x - p.x, z - p.z) < 3.6 && (p.bot ? p.c > 0.65 : p.input?.use && !p.input?.fire && !p.reload && !p.ready));
    g.operator[i] = user?.id ?? -1;
    if (user) {
      g.progress[i] += dt / (active ? 4 : 3);
      if (g.progress[i] >= 1) {
        g.progress = [0, 0];
        g.operator = [-1, -1];
        if (!active) {
          g.station = i;
          g.time = 30;
          event(g, "radio", i);
          return;
        }
        win(1, "Vysílání přerušeno");
        return;
      }
    } else g.progress[i] = max6(0, g.progress[i] - dt * 0.8);
  }
  if (active && g.time <= 0) {
    const [x, z] = radios[g.station];
    event(g, "boom", x, ground(x, z) + 1, z);
    win(0, "Cíl zasažen");
    return;
  }
  if (!g.players.some((p) => p.hp && p.team === 1)) return win(0, "Obrana vyřazena");
  if (!active && (!g.players.some((p) => p.hp && p.team === 0) || g.time <= 0)) win(1, "Vysílačky ubráněny");
}
function endRound(g) {
  const alive = [0, 0], health = [0, 0];
  for (const p of g.players) if (p.hp) {
    alive[p.team]++;
    health[p.team] += p.hp;
  }
  if (g.time > 0 && alive[0] && alive[1]) return;
  const d = (alive[0] - alive[1]) * 600 + health[0] - health[1];
  g.roundwin = d > 0 ? 0 : d < 0 ? 1 : 2;
  if (d !== 0) g.score[g.roundwin]++;
  g.end = 3.6;
}
function tick(g, dt) {
  if (g.winner !== -1) return;
  g.t += dt;
  planned = 0;
  if (g.end > 0) {
    g.end -= dt;
    if (g.end <= 0) {
      g.end = 0;
      g.round++;
      g.station = -1;
      g.progress = [0, 0];
      g.operator = [-1, -1];
      g.reason = "";
      g.time = timeLimit[g.mode];
      g.bombs = [];
      for (const p of g.players) spawn(p, g);
      resetObjectives(g);
    }
    return;
  }
  g.time = max6(0, g.time - dt);
  for (const p of g.players) {
    if (!p.hp) {
      p.dead = max6(0, p.dead - dt);
      if (!isRound(g.mode) && p.dead === 0) spawn(p, g);
      continue;
    }
    for (const key of ["protected", "hit"]) p[key] = max6(0, p[key] - dt);
    if (g.t - p.hurt > 6 && p.hp < 100) p.hp = min6(100, p.hp + dt * 6);
    if (p.remote) {
      if ((p.silent = (p.silent || 0) + dt) > 0.35) {
        p.input = null;
        drive(p, 0, 0, dt);
        incline(p, 0, dt);
      }
      continue;
    }
    timers(p, dt);
    if (p.bot) steer(g, p, dt);
    else if (p.input) control(g, p, p.input, dt);
    else {
      drive(p, 0, 0, dt);
      incline(p, 0, dt);
    }
    if (p.fell) {
      fallen(g, p);
      if (!p.hp) continue;
    }
    if (!p.ammo[p.slot] && !p.reload && !p.cool) reload(p);
  }
  for (let i = 0; i < g.players.length; i++) {
    const p = g.players[i];
    if (!p.hp) continue;
    for (let j = i + 1; j < g.players.length; j++) {
      const o = g.players[j];
      if (!o.hp || abs4(o.x - p.x) > 0.64 || abs4(o.z - p.z) > 0.64 || abs4(o.y - p.y) > 1.5) continue;
      const d = dist(o, p);
      if (d >= 0.62) continue;
      const nx = d ? (p.x - o.x) / d : 1, nz = d ? (p.z - o.z) / d : 0, sep = (0.62 - d) * 0.48;
      move(p, nx * sep, nz * sep);
      move(o, -nx * sep, -nz * sep);
      const impulse = min6(0, (p.vx - o.vx) * nx + (p.vz - o.vz) * nz) * 0.5;
      p.vx -= nx * impulse;
      p.vz -= nz * impulse;
      o.vx += nx * impulse;
      o.vz += nz * impulse;
      constrainLean(p);
      constrainLean(o);
    }
  }
  grenades(g, dt);
  if (g.mode === 1) for (const f of g.flags) {
    const t = [0, 0];
    for (const p of g.players) if (p.hp && dist(p, f) < 4.4) t[p.team]++;
    if (!!t[0] !== !!t[1]) f.value = clamp(f.value + dt * (min6(2, t[0]) - min6(2, t[1])) * 0.38, -1, 1);
    if (f.value >= 1) f.team = 0;
    else if (f.value <= -1) f.team = 1;
    else if (f.team === 0 && f.value <= 0 || f.team === 1 && f.value >= 0) f.team = -1;
    if (f.team !== -1) g.score[f.team] += dt * 0.6;
  }
  if (g.mode === 2) endRound(g);
  if (g.mode === 3) sabotage(g, dt);
  if (g.mode === 4) capture(g, dt, event);
  if (g.mode === 5) plant(g, dt, event);
  if (g.mode === 6) {
    if (g.time <= 0 || g.players.some((p) => p.k >= goalOf(6, g.size))) {
      const [a, b] = ranking(g);
      g.winner = a.k === b?.k && a.d === b.d ? 30 : a.id;
    }
    return;
  }
  if (max6(...g.score) >= goalOf(g.mode, g.size) || g.time <= 0 && !isRound(g.mode)) g.winner = g.score[0] > g.score[1] ? 0 : g.score[1] > g.score[0] ? 1 : 2;
}
var fields = "name bot gun k d life x z y yaw pitch c hp protected dead hit hitdir last slot w ammo supply reload cool gren toss motion run aim killer jy vx vz air land step lean leanV grade ride sway impact grace buffer ready breath winded vault".split(" ");

// zdroj/game/wire.js
var PROTO = 2;
var TAU = Math.PI * 2;
var { round: round3, max: max7, min: min7 } = Math;
var int = (v, a, b) => max7(a, min7(b, round3(v) || 0));
var Out = class {
  constructor(size = 6144) {
    this.b = new Uint8Array(size);
    this.v = new DataView(this.b.buffer);
    this.i = 0;
  }
  u8(x) {
    this.v.setUint8(this.i, int(x, 0, 255));
    this.i++;
  }
  i8(x) {
    this.v.setInt8(this.i, int(x, -127, 127));
    this.i++;
  }
  u16(x) {
    this.v.setUint16(this.i, int(x, 0, 65535));
    this.i += 2;
  }
  i16(x) {
    this.v.setInt16(this.i, int(x, -32767, 32767));
    this.i += 2;
  }
  u32(x) {
    this.v.setUint32(this.i, x >>> 0);
    this.i += 4;
  }
  turn(a) {
    this.v.setUint16(this.i, round3((a % TAU + TAU) % TAU / TAU * 65536) & 65535);
    this.i += 2;
  }
  text() {
    return encode(this.b.subarray(0, this.i));
  }
};
var In = class {
  constructor(s) {
    const b = decode(s);
    this.v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    this.i = 0;
    this.n = b.byteLength;
  }
  u8() {
    return this.v.getUint8(this.i++);
  }
  i8() {
    return this.v.getInt8(this.i++);
  }
  u16() {
    this.i += 2;
    return this.v.getUint16(this.i - 2);
  }
  i16() {
    this.i += 2;
    return this.v.getInt16(this.i - 2);
  }
  u32() {
    this.i += 4;
    return this.v.getUint32(this.i - 4);
  }
  turn() {
    const a = this.u16() / 65536 * TAU;
    return a > Math.PI ? a - TAU : a;
  }
  get left() {
    return this.n - this.i;
  }
};
var node = typeof Buffer === "function";
var encode = (b) => node ? Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString("base64") : btoa(String.fromCharCode(...b));
function decode(s) {
  if (node) return new Uint8Array(Buffer.from(s, "base64"));
  const t = atob(s), b = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
  return b;
}
var keys = ["fire", "aim", "run", "c", "jump", "reload", "grenade", "tap", "use", "slot"];
function unpackCommands(s) {
  const o = new In(s);
  if (o.n < 8 || o.n > 8 + 8 * 40) return null;
  const life = o.u8(), view = o.u32(), first = o.u16(), n = o.u8();
  if (o.left !== n * 8) return null;
  const list = [];
  for (let k = 0; k < n; k++) {
    const bits = o.u16(), u = { n: first + k & 65535 };
    keys.forEach((key, i) => u[key] = !!(bits >> i & 1));
    u.slot = +u.slot;
    u.lean = [0, 1, -1, 0][bits >> 10 & 3];
    u.gun = bits >> 12;
    u.x = max7(-1, min7(1, o.i8() / 100));
    u.z = max7(-1, min7(1, o.i8() / 100));
    u.yaw = o.turn();
    u.pitch = max7(-1.43, min7(1.43, o.i16() / 2e4));
    list.push(u);
  }
  return { life, view, list };
}
var SIZE = 15;
function packPlayer(o, p) {
  o.i16(p.x * 100);
  o.i16(p.z * 100);
  o.i16(p.y * 100);
  o.turn(p.yaw);
  o.i8(p.pitch * 85);
  o.u8((p.air ? 1 : 0) | (p.slot ? 2 : 0) | (p.aim > 0.5 ? 4 : 0) | (p.protected > 0 ? 8 : 0) | (p.reload > 0 ? 16 : 0) | (p.toss > 0 ? 32 : 0) | (p.run > 0.5 ? 64 : 0) | (p.ready > 0 ? 128 : 0));
  o.u8(round3(p.c * 15) << 4 | round3((p.lean || 0) * 7) + 7);
  o.u8(p.hp > 0 ? max7(1, p.hp) : 0);
  o.u8(p.life & 255);
  o.u8(p.w & 15 | (p.gun & 15) << 4);
  o.u8(p.motion * 255);
}
var far = 50;
function packFrame({ t, players, acks, kits, bombs, events }) {
  const o = new Out();
  o.u8(PROTO);
  o.u32(t);
  const mask = (list) => list.reduce((m, a) => (m | 1 << a.id) >>> 0, 0);
  o.u32(mask(players));
  for (const p of players) {
    o.b.set(p.bytes, o.i);
    o.i += SIZE;
  }
  o.u32(mask(acks));
  for (const a of acks) o.u16(a.n & 65535);
  o.u32(mask(kits));
  for (const k of kits) {
    const p = k.p;
    o.u8(p.ammo[0]);
    o.u8(p.ammo[1]);
    o.u16(p.supply[0]);
    o.u16(p.supply[1]);
    o.u8(p.gren);
    o.u8(p.gun);
    o.u8((p.breath ?? 1) * 255);
  }
  o.u8(bombs.length);
  for (const b of bombs) {
    o.u8(b.n & 255);
    o.i16(b.x * 100);
    o.i16(b.y * 100);
    o.i16(b.z * 100);
  }
  const count = min7(events.length, 90);
  o.u8(count);
  for (const e of events.slice(-count)) {
    const k = e[2];
    if (k === "shot") {
      o.u8(0);
      o.u8(e[3]);
      o.u8(e[4] | (e[11] ? 128 : 0));
      for (let i = 5; i < 11; i++) o.i16(e[i] * far);
    } else if (k === "hit") {
      o.u8(1);
      o.u8(e[3]);
      o.u8(e[4]);
      o.u8(e[5]);
      o.u8((e[6] ? 1 : 0) | (e[7] ? 2 : 0));
      o.u8(e[8]);
    } else if (k === "throw") {
      o.u8(2);
      o.u8(e[3]);
    } else if (k === "boom") {
      o.u8(3);
      for (let i = 3; i < 6; i++) o.i16(e[i] * far);
    } else {
      const s = new TextEncoder().encode(JSON.stringify(e.slice(2)));
      o.u8(9);
      o.u8(s.length);
      o.b.set(s, o.i);
      o.i += s.length;
    }
  }
  return o.text();
}
var writer = () => new Out(SIZE);
function pacer() {
  let count = 0, last = -1, seen2 = -1, shift = null, when = -1e9;
  return (top, n, weight) => {
    if (last >= 0) count += n - last << 16 >> 16;
    last = n;
    if (count === seen2) {
      if (top - when > 300) {
        when = top;
        shift = null;
      }
      return when;
    }
    seen2 = count;
    const at = count * 1e3 / 60, o = top - at;
    shift = shift === null || Math.abs(o - shift) > 250 ? o : shift + (o - shift) * weight;
    return when = Math.max(Math.min(when, top), at + shift);
  };
}
export {
  PROTO,
  SIZE,
  STEP,
  bots,
  command,
  dropItems,
  goalOf,
  isRound,
  makeSim,
  mapId,
  pacer,
  packFrame,
  packPlayer,
  primary,
  ranking,
  selectMap,
  setDifficulty,
  spawn,
  tick,
  unpackCommands,
  writer
};
