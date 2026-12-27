// A new galaxy: stars in a spiral disc, lanes between near neighbours, worlds round the stars,
// and a home for each house, as far from each other as the lanes allow. All from one seed, so
// the same seed is the same galaxy.
import { CLIMATES, STARS, MINERALS, HOUSES } from "./rules.js";

/** A small seeded generator (mulberry32). */
export function random(seed, at = null) {
  let s = at !== null ? at >>> 0 : typeof seed === "number" ? seed >>> 0 : [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 2166136261);
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (n) => Math.floor(next() * n);
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.range = (a, b) => a + next() * (b - a);
  next.state = () => s;
  return next;
}

// Star names: some made of syllables, some the words of an old language that the houses still
// say as they cast off: the galaxy past the margin was named by people who wrote COBOL.
const WORDS = ["Perform", "Occurs", "Redefine", "Filler", "Copybook", "Evaluate", "Picture", "Linkage", "Section", "Paragraph", "Inspect", "Unstring",
  "Compute", "Continue", "Sentinel", "Varying", "Ascending", "Overflow", "Indexed", "Sequential", "Relative", "Usage", "Justified", "Synchronized"];
const HEADS = ["Ar", "Bel", "Cor", "Dra", "Es", "Fal", "Gor", "Hal", "Ix", "Jun", "Kel", "Lor", "Mar", "Nev", "Or", "Pel", "Qua", "Ros", "Sar", "Tel", "Ul", "Vor", "Wen", "Yss", "Zan", "Thal", "Cyr", "Mor", "Sil", "Ves"];
const MIDS = ["a", "e", "i", "o", "u", "ae", "io", "ar", "en", "ir", "or", "an"];
const TAILS = ["n", "x", "th", "ra", "ris", "dor", "lis", "mos", "nar", "vek", "sus", "tan", "mir", "ka", "lon", "dra", "phi", "on"];
function names(rng, n) {
  const out = new Set(), words = [...WORDS];
  while (out.size < n) {
    if (rng() < 0.22 && words.length) out.add(words.splice(rng.int(words.length), 1)[0]);
    else out.add(rng.pick(HEADS) + rng.pick(MIDS) + rng.pick(TAILS));
  }
  return [...out];
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];
export const SIZES_OF = { small: { stars: 26, radius: 70 }, medium: { stars: 38, radius: 88 }, large: { stars: 54, radius: 108 } };

/**
 * A new galaxy. `houses` is how many houses (with yours), `size` small, medium or large.
 * Returns { stars, lanes, homes } where each star is { id, name, x, y, z, kind, planets: [...] }.
 */
export function makeGalaxy({ seed = "column 72", size = "medium", houses = 4 } = {}) {
  const rng = random(seed), { stars: count, radius } = SIZES_OF[size] ?? SIZES_OF.medium;
  const stars = [];
  // Stars along two spiral arms and a bar, kept apart.
  let tries = 0;
  while (stars.length < count && tries++ < 20000) {
    const arm = rng.int(2), t = Math.sqrt(rng()), a = arm * Math.PI + t * 4.2 + rng.range(-0.55, 0.55) * (1.1 - t);
    const r = radius * (0.14 + 0.86 * t) * rng.range(0.85, 1.1);
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = rng.range(-1, 1) * 5 * (1 - t * 0.6);
    if (stars.some((s) => Math.hypot(s.x - x, s.z - z) < 11.5)) continue;
    stars.push({ x, y, z });
  }
  const starNames = names(rng, stars.length);
  const kinds = Object.keys(STARS), weights = { white: 0.14, yellow: 0.32, orange: 0.24, red: 0.22, blue: 0.08 };
  stars.forEach((s, i) => {
    let k = rng(), kind = "yellow";
    for (const name of kinds) { k -= weights[name]; if (k <= 0) { kind = name; break; } }
    Object.assign(s, { id: i, name: starNames[i], kind, planets: [] });
  });

  // Lanes: the Gabriel graph (no other star inside the circle on an edge), then the longest cut away,
  // keeping the minimum spanning tree so that every star can be reached.
  const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const edges = [];
  for (let i = 0; i < stars.length; i++) for (let j = i + 1; j < stars.length; j++) {
    const a = stars[i], b = stars[j], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, r2 = (d(a, b) / 2) ** 2;
    if (stars.some((c, k) => k !== i && k !== j && (c.x - mx) ** 2 + (c.z - mz) ** 2 < r2 * 0.92)) continue;
    edges.push([i, j, d(a, b)]);
  }
  edges.sort((p, q) => p[2] - q[2]);
  const parent = stars.map((_, i) => i), root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  const tree = new Set();
  for (const [i, j] of edges) { const a = root(i), b = root(j); if (a !== b) { parent[a] = b; tree.add(`${i}-${j}`); } }
  const lanes = edges.filter(([i, j, l]) => tree.has(`${i}-${j}`) || l < 30).map(([a, b, l]) => ({ a, b, long: l }));
  const near = stars.map(() => []);
  for (const l of lanes) { near[l.a].push(l.b); near[l.b].push(l.a); }

  // Worlds.
  for (const s of stars) {
    const n = Math.max(0, Math.round(rng.range(0.4, 4.4) - (s.kind === "blue" ? 1 : 0)));
    const lean = STARS[s.kind].climates;
    for (let p = 0; p < n; p++) {
      const climate = rng() < 0.75 ? rng.pick(lean) : rng.pick(Object.keys(CLIMATES));
      const big = climate === "gas" ? 3 + rng.int(2) : climate === "ring" ? 2 : Math.min(4, Math.floor(rng.range(0, 4.6)));
      s.planets.push({
        id: `${s.id}-${p}`, star: s.id, name: `${s.name} ${ROMAN[p]}`, climate, size: big,
        minerals: climate === "ring" ? 2 + rng.int(2) : Math.min(3, Math.floor(rng.range(0, 3.3))), orbit: p,
        seed: rng(), tilt: rng.range(-0.4, 0.4), spin: rng.range(0.05, 0.25) * (rng() < 0.2 ? -1 : 1),
        colony: null,
      });
    }
  }

  // Homes: the stars furthest apart along the lanes, each with a good world and a second nearby.
  const hops = (from) => { const dist = stars.map(() => Infinity), q = [from]; dist[from] = 0; while (q.length) { const c = q.shift(); for (const n of near[c]) if (dist[n] === Infinity) { dist[n] = dist[c] + 1; q.push(n); } } return dist; };
  const homes = [];
  const outer = stars.map((s, i) => [i, Math.hypot(s.x, s.z)]).sort((p, q) => q[1] - p[1]);
  homes.push(outer[rng.int(4)][0]);
  const all = stars.map((_, i) => hops(i));
  while (homes.length < houses) {
    let best = -1, far = -1;
    for (let i = 0; i < stars.length; i++) {
      if (homes.includes(i) || near[i].length < 2) continue;
      const m = Math.min(...homes.map((h) => all[h][i])) + rng() * 0.5;
      if (m > far) { far = m; best = i; }
    }
    homes.push(best);
  }
  return { seed, size, stars, lanes, near, homes, hops: all };
}

/** Make a star a house's home: a large world of its ideal climate, rich enough, and one more world to settle near it. */
export function settleHome(galaxy, starId, house, rng) {
  const s = galaxy.stars[starId];
  s.kind = rng() < 0.5 ? "yellow" : "orange";
  const climate = house.id === "ferric" ? "rock" : house.ideal;
  s.planets = s.planets.filter((p) => p.climate === "gas" || p.climate === "ring").slice(0, 1);
  const home = { id: `${s.id}-h`, star: s.id, name: `${s.name} Prime`, climate, size: 3, minerals: 1, orbit: 1, seed: rng(), tilt: 0.25, spin: 0.12, colony: null };
  const second = { id: `${s.id}-s`, star: s.id, name: `${s.name} Minor`, climate: rng.pick(["steppe", "ocean", "jungle", "verdant"].filter((c) => c !== climate)), size: 1, minerals: 2, orbit: 2, seed: rng(), tilt: -0.2, spin: 0.2, colony: null };
  s.planets = [home, second, ...s.planets.map((p) => ({ ...p, orbit: 3 }))];
  s.planets.forEach((p, i) => { p.orbit = i; p.name = i === 0 ? p.name : p.name; });
  // A neighbour with somewhere to grow.
  const next = galaxy.near[starId].map((i) => galaxy.stars[i]).sort((a, b) => b.planets.length - a.planets.length)[0];
  if (next && !next.planets.some((p) => !CLIMATES[p.climate].outpost && CLIMATES[p.climate].room >= 2.8)) {
    next.planets.push({ id: `${next.id}-g`, star: next.id, name: `${next.name} ${ROMAN[next.planets.length] ?? "VI"}`, climate: rng.pick(["verdant", "ocean", "jungle", "steppe"]), size: 2, minerals: 1, orbit: next.planets.length, seed: rng(), tilt: 0.1, spin: 0.15, colony: null });
  }
  return home;
}

export const HOUSE_IDS = HOUSES.map((h) => h.id);
export { MINERALS };
