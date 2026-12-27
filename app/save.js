// A game, as text, and back: so that it is still there tomorrow. Worlds and colonies point at
// each other, and the houses keep sets; JSON has neither, so they are written as ids and lists.
import { random } from "./galaxy.js";
import { houseById, abilities } from "./rules.js";

export const SAVE_KEY = "column-72 save";

export function freeze(state) {
  const galaxy = { ...state.galaxy, stars: state.galaxy.stars.map((s) => ({ ...s, planets: s.planets.map((p) => ({ ...p, colony: p.colony ? p.colony.id : null })) })) };
  return JSON.stringify({
    v: 1, seed: state.seed, size: state.size, day: state.day, nextId: state.nextId, over: state.over, offers: state.offers ?? [], rng: state.rng.state(),
    galaxy,
    houses: state.houses.map((h) => ({ ...h, house: h.house.id, known: [...h.known], explored: [...h.explored], seen: [...h.seen], ab: null })),
    colonies: [...state.colonies.values()].map((c) => ({ ...c, planet: c.planet.id, buildings: [...c.buildings] })),
    fleets: state.fleets,
    log: (state.log ?? []).slice(-300),
  });
}

export function thaw(text, cobol) {
  const d = JSON.parse(text);
  if (d.v !== 1) throw new Error("This save is from another version of the game.");
  const planets = new Map();
  for (const s of d.galaxy.stars) for (const p of s.planets) planets.set(p.id, p);
  const state = {
    seed: d.seed, size: d.size, day: d.day, nextId: d.nextId, over: d.over, offers: d.offers, rng: random(null, d.rng), cobol,
    galaxy: d.galaxy, colonies: new Map(), fleets: d.fleets, news: [], battles: [], last: null, log: d.log ?? [],
    houses: d.houses.map((h) => {
      const known = new Set(h.known);
      return { ...h, house: houseById(h.house), known, explored: new Set(h.explored), seen: new Set(h.seen), ab: abilities(known) };
    }),
  };
  for (const s of state.galaxy.stars) for (const p of s.planets) p.colony = null;
  for (const c of d.colonies) {
    const p = planets.get(c.planet), colony = { ...c, planet: p, buildings: new Set(c.buildings) };
    p.colony = colony;
    state.colonies.set(colony.id, colony);
  }
  return state;
}
