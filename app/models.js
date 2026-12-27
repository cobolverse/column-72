// Every shape in Column 72, as faceted models: each house's hulls, the settlers' ships, the
// guns of a world, rubble, and a smooth ball for every star and world. A part is a handful of
// points and a paint; the part is the smallest solid that holds them all (its convex hull), so
// every face is flat and points out. Shapes are built in the game's frame (x right, y up, z
// ahead, the way the ship flies) and turned into cob3d's (z toward the eye) as the table is made.
//
// A paint is a number HULL.cob understands:
//   1 the house's own colour, glossy   2 dark gunmetal       3 glass
//   4 a light in the house's colour    5 bare metal          6 white-hot
//   7 warning red light                8 ivory plate         9 rock

export const KIND = {
  SKIFF: 1, FRIGATE: 2, CRUISER: 3, BASTION: 4, LEVIATHAN: 5, ARK: 6, TENDER: 7, BARGE: 8, BATTERY: 9, SHARD: 10, PEBBLE: 11, BALL: 12, STATION: 13,
};
export const HULL_KIND = { skiff: KIND.SKIFF, frigate: KIND.FRIGATE, cruiser: KIND.CRUISER, bastion: KIND.BASTION, leviathan: KIND.LEVIATHAN };
export const ROLE_KIND = { ark: KIND.ARK, tender: KIND.TENDER, barge: KIND.BARGE };
export const kindOfShip = (s) => (s.planet ? KIND.BATTERY : s.role ? ROLE_KIND[s.role] : HULL_KIND[s.hull] ?? KIND.FRIGATE);

/* ---- the convex hull of a few points: try every plane through three of them */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function hull(points) {
  const faces = new Map(), n = points.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    let nv = cross(sub(points[j], points[i]), sub(points[k], points[i]));
    const len = Math.hypot(...nv);
    if (len < 1e-7) continue;
    nv = nv.map((v) => v / len);
    let d = dot(nv, points[i]), above = 0, below = 0;
    for (const p of points) { const s = dot(nv, p) - d; if (s > 1e-5) above++; else if (s < -1e-5) below++; }
    if (above && below) continue;
    if (above) { nv = nv.map((v) => -v); d = -d; }
    const key = [...nv, d].map((v) => Math.round(v * 1e4)).join();
    if (!faces.has(key)) faces.set(key, { nv, on: points.filter((p) => Math.abs(dot(nv, p) - d) <= 1e-5) });
  }
  const tris = [];
  for (const { nv, on } of faces.values()) {
    const ring = [...new Map(on.map((p) => [p.map((v) => v.toFixed(5)).join(), p])).values()];
    const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length, s[2] + p[2] / ring.length], [0, 0, 0]);
    const u = sub(ring[0], c), ul = Math.hypot(...u) || 1, uu = u.map((v) => v / ul), vv = cross(nv, uu);
    ring.sort((a, b) => Math.atan2(dot(sub(a, c), vv), dot(sub(a, c), uu)) - Math.atan2(dot(sub(b, c), vv), dot(sub(b, c), uu)));
    for (let t = 1; t + 1 < ring.length; t++) {
      const tri = [ring[0], ring[t], ring[t + 1]];
      if (dot(cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])), nv) < 0) tri.reverse();
      tris.push(tri);
    }
  }
  return tris;
}

/* ---- ways to make points */
const box = (x, y, z, w, h, d) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => [x + a * w / 2, y + b * h / 2, z + c * d / 2])));
/** A box with its edges cut off: a bevel of `b` on every edge. */
const bevel = (x, y, z, w, h, d, b) => [...box(x, y, z, w - 2 * b, h - 2 * b, d), ...box(x, y, z, w - 2 * b, h, d - 2 * b), ...box(x, y, z, w, h - 2 * b, d - 2 * b)];
/** A ring of `n` points round the z axis at depth z (or round x or y). */
const ring = (n, r, z, { axis = "z", turn = 0, x = 0, y = 0, rx = r } = {}) => Array.from({ length: n }, (_, i) => {
  const a = turn + (i / n) * Math.PI * 2, u = Math.cos(a) * rx, v = Math.sin(a) * r;
  return axis === "z" ? [x + u, y + v, z] : axis === "x" ? [z, y + v, x + u] : [x + u, z, y + v];
});
/** A flat ring of `n` points at height y round (cx, cz). */
const flat = (n, r, y, cx, cz) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]; });
const tube = (n, r, z0, z1, o = {}) => [...ring(n, r, z0, o), ...ring(n, r, z1, o)];
const cone = (n, r, z0, z1, o = {}) => [...ring(n, r, z0, o), o.axis === "x" ? [z1, o.y ?? 0, o.x ?? 0] : o.axis === "y" ? [o.x ?? 0, z1, o.y ?? 0] : [o.x ?? 0, o.y ?? 0, z1]];
const mirror = (pts) => pts.map(([x, y, z]) => [-x, y, z]);
const at = (pts, dx, dy, dz) => pts.map(([x, y, z]) => [x + dx, y + dy, z + dz]);
const scale = (pts, s) => pts.map((p) => p.map((v, i) => v * (Array.isArray(s) ? s[i] : s)));
const spin = (pts, a, axis = "y") => pts.map(([x, y, z]) => {
  const c = Math.cos(a), s = Math.sin(a);
  return axis === "y" ? [x * c + z * s, y, z * c - x * s] : axis === "z" ? [x * c - y * s, x * s + y * c, z] : [x, y * c - z * s, y * s + z * c];
});
const part = (paint, pts, shade = 1) => ({ paint, pts, shade });
const pair = (paint, pts, shade) => [part(paint, pts, shade), part(paint, mirror(pts), shade)];
/** A loop of `n` blocks round the z axis: a ring that is not convex as a whole, so each block is its own part. */
const hoop = (n, r0, r1, z0, z1, paint, { every = 1, other = paint, gap = 0.04, turn = 0 } = {}) => Array.from({ length: n }, (_, i) => {
  const a = turn + (i / n + gap / 2) * Math.PI * 2, b = turn + ((i + 1) / n - gap / 2) * Math.PI * 2;
  const pts = [a, b].flatMap((t) => [r0, r1].flatMap((r) => [[Math.cos(t) * r, Math.sin(t) * r, z0], [Math.cos(t) * r, Math.sin(t) * r, z1]]));
  return part(i % every ? other : paint, pts);
});
/** An icosphere: a ball of flat faces, `level` times divided. Not a hull: its triangles are given straight. */
function ball(r, level) {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const norm = (p) => { const l = Math.hypot(...p); return p.map((x) => x / l); };
  v = v.map(norm);
  for (let k = 0; k < level; k++) {
    const mid = new Map(), next = [];
    const m = (a, b) => { const key = a < b ? `${a},${b}` : `${b},${a}`; if (!mid.has(key)) { v.push(norm(v[a].map((x, i) => (x + v[b][i]) / 2))); mid.set(key, v.length - 1); } return mid.get(key); };
    for (const [a, b, c] of f) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    f = next;
  }
  return f.map((tri) => tri.map((i) => v[i].map((x) => x * r)));
}


/** A lump of rock: the hull of points on a ball, pushed in and out. */
function lump(seed, r = 1, n = 14) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  return Array.from({ length: n }, () => {
    const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, k = Math.sqrt(1 - u * u), d = r * (0.65 + rnd() * 0.45);
    return [Math.cos(a) * k * d, u * d * 0.8, Math.sin(a) * k * d];
  });
}

/* ---- the shapes. A frigate is about four units long. */
const SHAPES = {
  // Skiff: a long dart round one engine, with a canopy and two thin vanes.
  [KIND.SKIFF]: [
    part(1, [[0, 0.05, 2.2], ...ring(6, 0.32, 0.6, { rx: 0.42, turn: Math.PI / 6 }), ...ring(6, 0.36, -1.0, { rx: 0.46, turn: Math.PI / 6 })]),
    part(2, [...ring(6, 0.36, -1.0, { rx: 0.46, turn: Math.PI / 6 }), ...ring(6, 0.3, -1.6, { rx: 0.36, turn: Math.PI / 6 })], 0.8),
    part(6, [...ring(6, 0.22, -1.62, { turn: Math.PI / 6 }), [0, 0, -1.55]]),
    part(3, [[0, 0.38, 0.4], [0.18, 0.24, 1.2], [-0.18, 0.24, 1.2], [0.2, 0.28, -0.4], [-0.2, 0.28, -0.4], [0, 0.18, 1.6]]),
    ...pair(8, [[0.3, 0.0, 0.2], [0.3, -0.04, 0.2], [1.35, 0.02, -1.0], [1.35, -0.02, -1.0], [1.35, 0.02, -1.35], [0.32, 0.0, -1.2]]),
    ...pair(4, [[1.25, 0.03, -1.0], [1.4, 0.03, -1.0], [1.4, 0.03, -1.36], [1.25, -0.02, -1.36]]),
  ],
  // Frigate: a wedge with a raised bridge, two engines in the wings, and gun blisters forward.
  [KIND.FRIGATE]: [
    part(1, [[0, 0.1, 2.6], [0.55, 0.0, 1.4], [-0.55, 0.0, 1.4], [1.1, 0.0, -1.4], [-1.1, 0.0, -1.4], [0, 0.55, -0.8], [0, -0.35, -1.2], [0.4, 0.4, 0.4], [-0.4, 0.4, 0.4], [0, -0.25, 1.3]]),
    part(8, [[0, 0.56, -0.7], [0.3, 0.45, 0.1], [-0.3, 0.45, 0.1], [0.32, 0.42, -1.1], [-0.32, 0.42, -1.1], [0, 0.78, -0.75], [0.18, 0.76, -1.05], [-0.18, 0.76, -1.05]]),
    part(3, [[0, 0.8, -0.55], [0.17, 0.74, -0.62], [-0.17, 0.74, -0.62], [0.12, 0.68, -0.4], [-0.12, 0.68, -0.4]]),
    ...pair(2, [...ring(6, 0.3, -0.6, { x: 1.05, turn: Math.PI / 6 }), ...ring(6, 0.34, -1.75, { x: 1.05, turn: Math.PI / 6 })]),
    ...pair(6, [...ring(6, 0.22, -1.77, { x: 1.05, turn: Math.PI / 6 }), [1.05, 0, -1.7]]),
    ...pair(5, [[0.4, -0.05, 1.7], [0.6, -0.05, 1.0], [0.42, 0.15, 1.1], [0.38, -0.15, 1.0], [0.5, -0.08, 2.15]]),
    ...pair(4, [[0.95, 0.03, -0.55], [1.15, 0.03, -0.55], [1.15, 0.3, -0.75], [0.95, 0.3, -0.75]]),
  ],
  // Cruiser: a long spine, a heavy prow, a ring of plates round the middle, three engines.
  [KIND.CRUISER]: [
    part(1, [[0, 0.1, 3.8], ...ring(8, 0.7, 2.2, { rx: 0.95, turn: Math.PI / 8 }), ...ring(8, 0.55, 1.1, { rx: 0.7, turn: Math.PI / 8 })]),
    part(2, [...ring(8, 0.45, 1.2, { turn: Math.PI / 8 }), ...ring(8, 0.45, -2.4, { turn: Math.PI / 8 })], 0.8),
    ...hoop(8, 0.85, 1.35, -0.3, 0.5, 1, { every: 2, other: 8, gap: 0.05, turn: Math.PI / 8 }),
    part(5, [...ring(6, 0.55, -2.3, { rx: 1.2 }), ...ring(6, 0.5, -3.2, { rx: 1.1 })]),
    ...[-0.62, 0, 0.62].map((x) => part(6, [...ring(6, 0.22, -3.22, { x, turn: Math.PI / 6 }), [x, 0, -3.1]])),
    part(3, [[0, 0.78, 1.6], [0.3, 0.62, 1.9], [-0.3, 0.62, 1.9], [0.32, 0.6, 1.2], [-0.32, 0.6, 1.2], [0, 0.55, 2.2]]),
    ...pair(4, bevel(1.25, 0.0, 0.1, 0.14, 0.14, 0.7, 0.03)),
    ...pair(2, [[0.55, 0.3, 2.6], [0.75, 0.3, 2.0], [0.62, 0.55, 2.2], [0.52, 0.1, 2.0], [0.62, 0.3, 3.1]]),
  ],
  // Bastion: a broad armoured slab, like a card in the old machines, with gun turrets along it.
  [KIND.BASTION]: [
    part(1, bevel(0, 0, 0.3, 3.0, 0.7, 6.0, 0.22)),
    part(8, [[0, 0.35, 3.3], [1.5, 0.35, 2.2], [-1.5, 0.35, 2.2], [1.5, -0.35, 2.2], [-1.5, -0.35, 2.2], [0, -0.3, 3.4]]),
    part(2, bevel(0, 0.55, -0.6, 1.4, 0.6, 2.6, 0.15), 0.8),
    part(3, [[0, 1.0, -0.2], [0.5, 0.86, 0.2], [-0.5, 0.86, 0.2], [0.55, 0.84, -1.0], [-0.55, 0.84, -1.0], [0, 0.9, 0.45]]),
    ...[[0.9, 1.6], [-0.9, 1.6], [0.9, -1.4], [-0.9, -1.4]].map(([x, z]) => part(5, [...flat(6, 0.34, 0.36, x, z), ...flat(6, 0.28, 0.62, x, z), [x, 0.66, z + 0.85]])),
    part(2, [...ring(8, 1.0, -2.6, { rx: 1.4 }), ...ring(8, 0.85, -3.4, { rx: 1.2 })]),
    ...[-0.9, 0, 0.9].map((x) => part(6, [...ring(6, 0.28, -3.42, { x }), [x, 0, -3.3]])),
    ...pair(4, bevel(1.52, 0, 0.3, 0.05, 0.18, 4.8, 0.02)),
  ],
  // Leviathan: a spindle as long as a small moon is wide, wrapped in slow rings, glowing down its keel.
  [KIND.LEVIATHAN]: [
    part(1, [[0, 0, 6.0], ...ring(8, 1.2, 3.5, { turn: Math.PI / 8 }), ...ring(8, 1.6, 0.5, { turn: Math.PI / 8 })]),
    part(2, [...ring(8, 1.6, 0.5, { turn: Math.PI / 8 }), ...ring(8, 1.5, -3.0, { turn: Math.PI / 8 })], 0.85),
    part(1, [...ring(8, 1.5, -3.0, { turn: Math.PI / 8 }), ...ring(8, 1.9, -4.5, { turn: Math.PI / 8 })]),
    ...hoop(12, 2.2, 2.75, 1.2, 2.0, 8, { every: 3, other: 2, gap: 0.03 }),
    ...hoop(12, 2.2, 2.75, -1.6, -0.8, 8, { every: 3, other: 2, gap: 0.03, turn: 0.26 }),
    part(5, [...ring(8, 1.6, -4.5), ...ring(8, 1.3, -5.6)]),
    part(6, [...ring(8, 1.05, -5.62), [0, 0, -5.4]]),
    part(4, [[0, -1.62, 3.0], [0.18, -1.58, 3.0], [-0.18, -1.58, 3.0], [0, -1.68, -2.8], [0.2, -1.6, -2.8], [-0.2, -1.6, -2.8]]),
    part(3, [[0, 1.45, 3.2], [0.4, 1.25, 3.4], [-0.4, 1.25, 3.4], [0.4, 1.35, 2.2], [-0.4, 1.35, 2.2]]),
  ],
  // Colony Ark: a habitat drum, lit windows round it, pushed by one great engine.
  [KIND.ARK]: [
    part(8, [...ring(10, 1.1, 1.0), ...ring(10, 1.1, -0.8)]),
    ...hoop(10, 1.11, 1.16, 0.3, 0.6, 4, { gap: 0.25 }),
    part(1, [...ring(10, 0.8, 1.0), ...ring(10, 0.45, 1.9)]),
    part(2, [...ring(8, 0.4, -0.8), ...ring(8, 0.4, -1.8)]),
    part(5, [...ring(8, 0.7, -1.8), ...ring(8, 0.55, -2.4)]),
    part(6, [...ring(8, 0.45, -2.42), [0, 0, -2.3]]),
  ],
  // Outpost Tender: an open frame carrying a folded station.
  [KIND.TENDER]: [
    part(2, bevel(0, 0, 0, 0.5, 0.5, 3.4, 0.08)),
    ...pair(5, bevel(0.75, 0, 0.6, 0.6, 0.6, 0.6, 0.1)),
    part(8, [...flat(6, 0.7, 0.3, 0, -0.5), ...flat(6, 0.7, -0.3, 0, -0.5)]),
    part(4, [...flat(6, 0.3, 0.45, 0, -0.5), [0, 0.6, -0.5]]),
    part(6, [...ring(6, 0.2, -1.72), [0, 0, -1.65]]),
  ],
  // Troop Barge: a blunt box of a ship with drop doors along its sides.
  [KIND.BARGE]: [
    part(1, bevel(0, 0, 0, 1.4, 0.9, 3.0, 0.2)),
    part(2, [[0, 0.1, 2.1], [0.6, 0.35, 1.5], [-0.6, 0.35, 1.5], [0.6, -0.35, 1.5], [-0.6, -0.35, 1.5]], 0.8),
    ...pair(7, bevel(0.71, -0.1, 0.3, 0.02, 0.2, 1.6, 0.01)),
    ...pair(6, [...ring(6, 0.22, -1.55, { x: 0.4 }), [0.4, 0, -1.45]]),
    part(3, [[0, 0.5, 0.9], [0.3, 0.44, 1.1], [-0.3, 0.44, 1.1], [0.3, 0.44, 0.5], [-0.3, 0.44, 0.5]]),
  ],
  // A world's battery: a gun platform in orbit.
  [KIND.BATTERY]: [
    part(2, [...flat(8, 1.4, 0.25, 0, 0), ...flat(8, 1.4, -0.25, 0, 0)]),
    part(1, [...flat(8, 0.9, 0.3, 0, 0), ...flat(8, 0.5, 0.7, 0, 0)]),
    ...[0, 1, 2, 3].map((i) => part(5, spin(bevel(0, 0.6, 0.9, 0.18, 0.18, 1.6, 0.04), (i * Math.PI) / 2))),
    part(4, [...flat(8, 1.42, 0.06, 0, 0), ...flat(8, 1.42, -0.06, 0, 0)]),
  ],
  // A house's station, round the worlds it holds.
  [KIND.STATION]: [
    ...hoop(10, 1.6, 2.0, -0.15, 0.15, 1, { every: 2, other: 8, gap: 0.04 }),
    part(2, tube(8, 0.35, -0.7, 0.7)),
    ...[0, 1].map((i) => part(5, spin(bevel(0, 0, 0, 3.4, 0.12, 0.12, 0.02), (i * Math.PI) / 2, "z"))),
    part(4, tube(8, 0.4, -0.12, 0.12)),
  ],
  [KIND.SHARD]: [part(1, [[0, 0.6, 0], [0.5, -0.3, 0.3], [-0.5, -0.3, 0.3], [0, -0.2, -0.6]]), part(2, [[0, 0.5, 0.05], [0.4, -0.25, 0.32], [0.2, 0.0, -0.4]], 0.7)],
  [KIND.PEBBLE]: [part(9, lump(1234, 1, 16))],
};

// Shapes whose triangles are given straight, not hulls; a smooth one keeps a normal for every corner.
const STRAIGHT = { [KIND.BALL]: ball(1, 4) };
const SMOOTH = new Set([KIND.BALL]);

/** Every shape's triangles: { kind: [[a, b, c, paint, shade]] }. */
export function shapes() {
  const out = {};
  for (const [kind, parts] of Object.entries(SHAPES)) out[kind] = parts.flatMap(({ paint, pts, shade }) => hull(pts).map((t) => [...t, paint, shade]));
  for (const [kind, tris] of Object.entries(STRAIGHT)) out[kind] = tris.map((t) => [...t, 1, 1]);
  return out;
}

/**
 * The shapes as the tables CRAFT.cob reads, in cob3d's frame: z flipped, so each triangle's
 * corners are flipped too, to keep them anticlockwise from outside. CORNERS holds x, y, z and the
 * paint of every corner, FACES each corner's normal and its shade, and RANGES each shape's first
 * corner and how many. A ball's normals point out from its middle, so it shades smooth.
 */
export const WIDE = 1024;
export function shapeTables() {
  const all = shapes(), kinds = Object.keys(all).map(Number).sort((a, b) => a - b);
  const total = kinds.reduce((n, k) => n + all[k].length * 3, 0), rows = Math.ceil(total / WIDE);
  const corners = new Float32Array(rows * WIDE * 4), faces = new Float32Array(rows * WIDE * 4);
  const most = Math.max(...kinds) + 1, ranges = new Float32Array(most * 4), info = {};
  let i = 0;
  for (const k of kinds) {
    const first = i;
    let r = 0;
    for (const [a, b, c, paint, shade] of all[k]) {
      const tri = [a, c, b].map(([x, y, z]) => [x, y, -z]);
      const n = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])), l = Math.hypot(...n) || 1;
      for (const p of tri) {
        corners.set([p[0], p[1], p[2], paint], i * 4);
        if (SMOOTH.has(k)) { const m = Math.hypot(...p) || 1; faces.set([p[0] / m, p[1] / m, p[2] / m, shade], i * 4); }
        else faces.set([n[0] / l, n[1] / l, n[2] / l, shade], i * 4);
        r = Math.max(r, Math.hypot(...p));
        i++;
      }
    }
    ranges.set([first, i - first, r, 0], k * 4);
    info[k] = { first, count: i - first, radius: r };
  }
  return { corners, faces, ranges, rows, kinds: most, info, total };
}
