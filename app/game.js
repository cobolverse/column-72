// The state of a game, and END OF DAY: what happens to it each night. Ships move, fleets that
// meet at war fight (cobol/BATTLE.cbl), arks found colonies and barges take worlds, every colony
// works (cobol/ECONOMY.cbl), and research comes in. The page and the houses that are not yours
// (app/ai.js) only give orders; this file carries them out, the same for every house.
import { HOUSES, CLIMATES, MINERALS, TECHS, techById, techCost, abilities, roomFor, BUILDINGS, buildingById, shipStats, startingDesigns, hullById, ROLES } from "./rules.js";
import { makeGalaxy, settleHome, random } from "./galaxy.js";

export const MAX_SHIPS_IN_BATTLE = 128;
const SIZE_ROOM = [1, 2, 3, 4, 5];
const BATTERY_HP = 120;

/** A new game. `cobol` holds ECONOMY and BATTLE, compiled for the CPU ({ L, RUN }). */
export function newGame({ seed = "column 72", size = "medium", rivals = 3, house = "ledgerine", rivalHouses = null, name = null } = {}, cobol) {
  const rng = random(`${seed} game`);
  const yours = HOUSES.find((h) => h.id === house) ?? HOUSES[0];
  const others = (rivalHouses ?? HOUSES.filter((h) => h.id !== yours.id).map((h) => h.id).sort(() => rng() - 0.5).slice(0, rivals)).map((id) => HOUSES.find((h) => h.id === id));
  const galaxy = makeGalaxy({ seed, size, houses: others.length + 1 });
  const state = {
    seed, size, day: 1, galaxy, cobol, rng, nextId: 1, over: null,
    houses: [], colonies: new Map(), fleets: [], news: [], battles: [], last: null,
  };
  [yours, ...others].forEach((h, i) => {
    const home = settleHome(galaxy, galaxy.homes[i], h, rng);
    const st = {
      index: i, id: h.id, house: h, human: i === 0, alive: true, name: i === 0 && name ? name : h.name,
      known: new Set(), research: { target: null, points: 0 }, credits: 60, designs: startingDesigns(),
      relations: {}, shortage: 0, foodWanted: 0, explored: new Set(), seen: new Set(), capital: home.id, made: { food: 0, eaten: 0, industry: 0, research: 0, credits: 0 },
      wars: 0, lost: 0, killed: 0, colonised: 1,
    };
    st.ab = abilities(st.known);
    state.houses.push(st);
    const c = found(state, home, st, 8);
    c.buildings.add("yard"); c.buildings.add("exchange"); c.buildings.add("garrison");
    c.focus = st.human ? 4 : 2;
    // A scout and an ark to start with.
    const fleet = newFleet(state, st, home.star);
    fleet.ships.push(build(state, st, design(st, "d-scout")), build(state, st, design(st, "d-frigate")), build(state, st, design(st, "d-ark")));
  });
  for (const a of state.houses) for (const b of state.houses) if (a !== b) a.relations[b.id] = { standing: "none", attitude: b.house.talk / 2 + a.house.talk / 2, since: 0, met: false, asked: -99 };
  for (const h of state.houses) { chooseResearch(state, h); look(state, h); }
  return state;
}

/* ---- small helpers */
export const houseOf = (state, id) => state.houses.find((h) => h.id === id);
export const starOf = (state, id) => state.galaxy.stars[id];
export const planetOf = (state, id) => { for (const s of state.galaxy.stars) for (const p of s.planets) if (p.id === id) return p; return null; };
export const design = (h, id) => h.designs.find((d) => d.id === id);
export const coloniesOf = (state, h) => [...state.colonies.values()].filter((c) => c.house === h.id);
export const fleetsOf = (state, h) => state.fleets.filter((f) => f.house === h.id && f.ships.length);
export const atWar = (state, a, b) => a !== b && houseOf(state, a)?.relations[b]?.standing === "war";
export function say(state, text, { house = null, star = null, kind = "info" } = {}) { state.news.push({ day: state.day, text, house, star, kind }); }

/** How many people a world holds for a house. */
export function roomOf(state, planet, h, buildings = new Set()) {
  const r = SIZE_ROOM[planet.size] * roomFor(h.house, planet.climate) * h.ab.room + (buildings.has("dome") ? 3 : 0);
  return Math.round(r * 10) / 10;
}

function found(state, planet, h, pop, outpost = false) {
  const c = { id: planet.id, planet, house: h.id, pop, focus: 4, buildings: new Set(), queue: [], spent: 0, outpost, battery: 0, founded: state.day, last: null, auto: true };
  planet.colony = c;
  state.colonies.set(planet.id, c);
  return c;
}

export function newFleet(state, h, star) {
  const f = { id: `f${state.nextId++}`, house: h.id, star, route: [], lane: null, progress: 0, ships: [], orders: null, name: null };
  state.fleets.push(f);
  return f;
}

export function build(state, h, d) {
  const s = shipStats(d, h.ab, h.house);
  return { id: `s${state.nextId++}`, design: d.id, name: d.name, role: d.role ?? null, hull: d.hull ?? null, hp: s.hp, max: s.hp, ward: s.ward, guns: s.guns, damage: s.damage, pierce: s.pierce ?? 0, aim: s.aim, dodge: s.dodge, troops: s.troops, upkeep: s.upkeep, cost: s.cost, built: state.day };
}

/** How strong ships are, as one number: what they can take times what they can give. */
export const power = (ships) => ships.reduce((n, s) => n + Math.sqrt(Math.max(1, s.hp) * (1 + s.ward / 4)) * Math.sqrt(1 + s.guns * s.damage), 0) * (ships.some((s) => s.guns) ? 1 : 0.2);

/** The stars a house's ships may go to: within its drives' reach of one of its worlds. */
export function inReach(state, h, star) {
  const reach = h.ab.reach;
  if (reach >= 99) return true;
  for (const c of state.colonies.values()) if (c.house === h.id && state.galaxy.hops[c.planet.star][star] <= reach) return true;
  return false;
}

/** The shortest way along the lanes from one star to another, through stars in reach. Null if none. */
export function route(state, h, from, to) {
  if (from === to) return [];
  if (!inReach(state, h, to)) return null;
  const n = state.galaxy.stars.length, dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
  dist[from] = 0;
  const ok = (i) => i === from || i === to || inReach(state, h, i);
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || u === to) break;
    done[u] = true;
    for (const l of state.galaxy.lanes) {
      const v = l.a === u ? l.b : l.b === u ? l.a : -1;
      if (v < 0 || done[v] || !ok(v)) continue;
      if (dist[u] + l.long < dist[v]) { dist[v] = dist[u] + l.long; prev[v] = u; }
    }
  }
  if (dist[to] === Infinity) return null;
  const path = [];
  for (let v = to; v !== from; v = prev[v]) path.unshift(v);
  return path;
}
export const laneLong = (state, a, b) => state.galaxy.lanes.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))?.long ?? Math.hypot(starOf(state, a).x - starOf(state, b).x, starOf(state, a).z - starOf(state, b).z);
/** How many days a route takes for a house. */
export function daysFor(state, h, from, path) {
  let units = 0, at = from;
  for (const s of path) { units += laneLong(state, at, s); at = s; }
  return Math.max(1, Math.ceil(units / h.ab.speed));
}

/** Send a fleet (or some of its ships) to a star. Returns the fleet that goes, or null if it can't. */
export function send(state, fleet, to, { ships = null, orders = null } = {}) {
  const h = houseOf(state, fleet.house);
  if (fleet.star === null) {
    // Already flying: turn round at the next star.
    const path = route(state, h, fleet.lane.to, to);
    if (!path && fleet.lane.to !== to) return null;
    fleet.route = fleet.lane.to === to ? [] : path; fleet.orders = orders;
    return fleet;
  }
  const path = route(state, h, fleet.star, to);
  if (!path) return null;
  let f = fleet;
  if (ships && ships.length < fleet.ships.length) {
    f = newFleet(state, h, fleet.star);
    f.ships = fleet.ships.filter((s) => ships.includes(s.id));
    fleet.ships = fleet.ships.filter((s) => !ships.includes(s.id));
  }
  f.route = path; f.orders = orders;
  return f;
}

/** Ships at a star, by house. */
export function shipsAt(state, star) {
  const out = new Map();
  for (const f of state.fleets) if (f.star === star && f.ships.length) { if (!out.has(f.house)) out.set(f.house, []); out.get(f.house).push(f); }
  return out;
}

/* ---- research */
export function available(h) {
  return TECHS.filter((t) => !h.known.has(t.id) && (t.field === "final"
    ? ["drives", "arms", "wards", "works", "life", "logic"].filter((f) => h.known.has(`${f}4`)).length >= t.needs
    : t.tier === 1 || h.known.has(`${t.field}${t.tier - 1}`)));
}
export function chooseResearch(state, h, id = null) {
  const list = available(h);
  if (id && list.some((t) => t.id === id)) { h.research.target = id; return; }
  if (h.research.target && list.some((t) => t.id === h.research.target)) return;
  h.research.target = list.sort((a, b) => techCost(a, h.known.size) - techCost(b, h.known.size))[0]?.id ?? null;
}

/* ---- what a colony can build */
export function buildable(state, c) {
  const h = houseOf(state, c.house), out = [];
  if (c.outpost) return out;
  for (const b of BUILDINGS) if (!c.buildings.has(b.id) && (!b.needs || h.known.has(b.needs)) && !c.queue.some((q) => q.kind === "building" && q.id === b.id)) out.push({ kind: "building", id: b.id, name: b.name, cost: b.cost });
  if (c.buildings.has("yard")) for (const d of h.designs) { if (d.hull && !h.ab.hulls.includes(d.hull)) continue; const s = shipStats(d, h.ab, h.house); out.push({ kind: "ship", id: d.id, name: d.name, cost: s.cost }); }
  return out;
}
export function costOf(state, c, item) {
  const h = houseOf(state, c.house);
  if (item.kind === "building") return buildingById(item.id).cost;
  const d = design(h, item.id);
  return d ? shipStats(d, h.ab, h.house).cost : 999;
}
export function enqueue(state, c, item, { front = false } = {}) {
  const q = { kind: item.kind, id: item.id, spent: 0 };
  if (front) c.queue.unshift(q); else c.queue.push(q);
}
/** Buy what a colony is making now, for two credits for each unit of industry it still needs. */
export function buyPrice(state, c) {
  const q = c.queue[0];
  return q ? Math.max(0, Math.ceil((costOf(state, c, q) - q.spent) * 2)) : 0;
}
export function buy(state, c) {
  const h = houseOf(state, c.house), price = buyPrice(state, c);
  if (!c.queue.length || price > h.credits) return false;
  h.credits -= price; c.queue[0].spent = costOf(state, c, c.queue[0]); c.queue[0].bought = true;
  return true;
}

/* ---- diplomacy */
export function setStanding(state, a, b, standing) {
  const A = houseOf(state, a), B = houseOf(state, b);
  for (const [x, y] of [[A, B], [B, A]]) { x.relations[y.id].standing = standing; x.relations[y.id].since = state.day; }
  if (standing === "war") { A.wars++; B.wars++; }
}

/* ---- END OF DAY */
/** Run one night. `think` gives orders for every house that is not yours (app/ai.js). */
export function endDay(state, think = null) {
  if (state.over) return state.last;
  state.news = []; state.battles = [];
  if (think) for (const h of state.houses) if (h.alive && !h.human) think(state, h);
  move(state);
  for (const h of state.houses) if (h.alive) look(state, h);
  fight(state);
  land(state);
  work(state);
  learn(state);
  mend(state);
  meet(state);
  for (const h of state.houses) if (h.alive) look(state, h);
  judge(state);
  state.day++;
  state.last = { day: state.day - 1, news: state.news, battles: state.battles };
  return state.last;
}

function move(state) {
  for (const f of state.fleets) {
    if (!f.ships.length) continue;
    const h = houseOf(state, f.house);
    let left = h.ab.speed;
    while (left > 0) {
      if (f.star !== null) {
        if (!f.route.length) break;
        const next = f.route.shift();
        f.lane = { from: f.star, to: next, long: laneLong(state, f.star, next) };
        f.progress = 0; f.star = null;
      }
      const need = f.lane.long - f.progress;
      if (left >= need) { left -= need; f.star = f.lane.to; f.lane = null; f.progress = 0; h.explored.add(f.star); }
      else { f.progress += left; left = 0; }
    }
  }
  // Fleets of one house at one star with nowhere to go are one fleet.
  const keep = [];
  for (const f of state.fleets) {
    if (!f.ships.length) continue;
    const same = keep.find((g) => g.house === f.house && g.star !== null && g.star === f.star && !g.route.length && !f.route.length && !g.orders && !f.orders);
    if (same) same.ships.push(...f.ships); else keep.push(f);
  }
  state.fleets = keep;
}

/** What a house can see: its worlds and fleets, and the stars its scanners reach. */
function look(state, h) {
  const sight = h.ab.sight, seen = new Set();
  const from = [...coloniesOf(state, h).map((c) => c.planet.star), ...fleetsOf(state, h).map((f) => f.star ?? f.lane.to)];
  for (const s of new Set(from)) for (let i = 0; i < state.galaxy.stars.length; i++) if (state.galaxy.hops[s][i] <= sight) seen.add(i);
  h.seen = seen;
  for (const s of from) h.explored.add(s);
  for (const s of seen) h.explored.add(s);
  for (const r of Object.values(h.relations)) if (r.standing === "alliance") {
    // Allies share what they see.
  }
}

function fight(state) {
  for (const star of state.galaxy.stars) {
    const here = shipsAt(state, star.id);
    const owners = new Set(star.planets.filter((p) => p.colony).map((p) => p.colony.house));
    const parties = [...new Set([...here.keys(), ...owners])];
    for (let i = 0; i < parties.length; i++) for (let j = i + 1; j < parties.length; j++) {
      const a = parties[i], b = parties[j];
      if (!atWar(state, a, b)) continue;
      const shipsA = (here.get(a) ?? []).flatMap((f) => f.ships), shipsB = (here.get(b) ?? []).flatMap((f) => f.ships);
      const gunsA = colonyGuns(state, star, a), gunsB = colonyGuns(state, star, b);
      const armedA = shipsA.some((s) => s.guns > 0) || gunsA.length, armedB = shipsB.some((s) => s.guns > 0) || gunsB.length;
      if (!armedA && !armedB) continue;
      if (!(shipsA.length + gunsA.length) || !(shipsB.length + gunsB.length)) continue;
      battle(state, star, a, b, shipsA, shipsB, gunsA, gunsB);
    }
  }
  // The wrecks are gone, and the empty fleets with them.
  for (const f of state.fleets) f.ships = f.ships.filter((s) => s.hp > 0);
  state.fleets = state.fleets.filter((f) => f.ships.length);
  // Batteries mend when no one is shooting at them.
  for (const c of state.colonies.values()) if (c.buildings.has("battery") && !state.battles.some((b) => b.star === c.planet.star)) c.battery = Math.min(BATTERY_HP, c.battery + 30);
}

function colonyGuns(state, star, house) {
  const out = [];
  for (const p of star.planets) {
    const c = p.colony;
    if (!c || c.house !== house || !c.buildings.has("battery") || c.battery <= 0) continue;
    const h = houseOf(state, house);
    out.push({ id: `battery ${p.id}`, colony: c, name: `${p.name} battery`, planet: p.id, hp: c.battery, max: BATTERY_HP, ward: c.buildings.has("tower") ? h.ab.ward * 2 : 0, guns: 4, damage: Math.round(h.ab.damage * h.house.attack), pierce: h.ab.pierce, aim: h.ab.aim, dodge: 0 });
  }
  return out;
}

/** One battle, by BATTLE.cbl. The log, with who was where, is kept for the page to play back. */
function battle(state, star, a, b, shipsA, shipsB, gunsA, gunsB) {
  const B = state.cobol.BATTLE, L = B.L;
  const sideA = [...shipsA, ...gunsA].slice(0, MAX_SHIPS_IN_BATTLE / 2), sideB = [...shipsB, ...gunsB].slice(0, MAX_SHIPS_IN_BATTLE / 2);
  const all = [...sideA.map((s) => [1, s]), ...sideB.map((s) => [2, s])];
  L.SEED = 1 + Math.floor(state.rng() * 2147483000);
  L.SHIP_COUNT = all.length;
  all.forEach(([side, s], i) => {
    L.SHIP_SIDE[i] = side; L.SHIP_HP[i] = Math.max(0, Math.round(s.hp)); L.SHIP_WARD[i] = s.ward; L.SHIP_GUNS[i] = s.guns; L.SHIP_DAMAGE[i] = s.damage;
    L.SHIP_PIERCE[i] = s.pierce ?? 0; L.SHIP_AIM[i] = s.aim; L.SHIP_DODGE[i] = s.dodge;
  });
  const before = all.map(([, s]) => s.hp);
  B.RUN();
  const shots = [];
  for (let k = 0; k < Math.min(L.SHOT_COUNT, 2000); k++) shots.push({ round: L.SHOT_ROUND[k], from: L.SHOT_FROM[k] - 1, at: L.SHOT_AT[k] - 1, harm: L.SHOT_HARM[k], outcome: L.SHOT_OUTCOME[k] });
  all.forEach(([, s], i) => {
    s.hp = L.SHIP_HP[i];
    if (s.colony) s.colony.battery = Math.max(0, s.hp);
  });
  const A = houseOf(state, a), Bh = houseOf(state, b);
  const lostA = sideA.filter((s) => s.hp <= 0 && !s.colony).length, lostB = sideB.filter((s) => s.hp <= 0 && !s.colony).length;
  A.lost += lostA; Bh.lost += lostB; A.killed += lostB; Bh.killed += lostA;
  for (const [x, y] of [[A, Bh], [Bh, A]]) x.relations[y.id].attitude -= 4;
  const winner = L.WINNER === 1 ? a : L.WINNER === 2 ? b : null;
  const fought = {
    star: star.id, day: state.day, houses: [a, b], winner, rounds: L.ROUNDS_FOUGHT, shots,
    ships: all.map(([side, s], i) => ({ side, id: s.id, name: s.name, hull: s.hull, role: s.role, planet: s.planet ?? null, hp: before[i], max: s.max, left: s.hp, guns: s.guns })),
    lost: [lostA, lostB],
  };
  state.battles.push(fought);
  const names = `${A.house.short} and ${Bh.house.short}`;
  say(state, `Battle at ${star.name}: ${names}. ${winner ? `${houseOf(state, winner).house.short} held the field` : "Neither side broke"}; ${lostA + lostB} ships lost.`, { star: star.id, kind: "battle", house: a });
}

function land(state) {
  for (const f of state.fleets) {
    if (f.star === null || f.route.length || !f.orders) continue;
    const h = houseOf(state, f.house), star = starOf(state, f.star), o = f.orders;
    const hostile = [...shipsAt(state, f.star)].some(([who, fl]) => atWar(state, who, f.house) && fl.some((g) => g.ships.some((s) => s.guns > 0)));
    if (o.colonize || o.outpost) {
      const p = star.planets.find((x) => x.id === (o.colonize ?? o.outpost));
      const role = o.colonize ? "ark" : "tender";
      const ship = f.ships.find((s) => s.role === role);
      if (!p || !ship || p.colony || hostile) { f.orders = null; if (h.human && p?.colony) say(state, `${p.name} was already taken.`, { house: h.id, star: f.star }); continue; }
      if (o.colonize && roomOf(state, p, h) < 1) { f.orders = null; continue; }
      f.ships = f.ships.filter((s) => s !== ship);
      const c = found(state, p, h, o.colonize ? 1 : 0, !!o.outpost);
      if (c.outpost) c.pop = 0;
      h.colonised++;
      say(state, `${h.house.short} ${o.colonize ? "founded a colony on" : "raised an outpost at"} ${p.name}.`, { house: h.id, star: f.star, kind: o.colonize ? "colony" : "outpost" });
      f.orders = null;
    } else if (o.invade) {
      const p = star.planets.find((x) => x.id === o.invade), c = p?.colony;
      if (!c || !atWar(state, c.house, h.id) || hostile || (c.buildings.has("battery") && c.battery > 0)) { if (!c || !atWar(state, c.house, h.id)) f.orders = null; continue; }
      const barges = f.ships.filter((s) => s.troops > 0);
      if (!barges.length) { f.orders = null; continue; }
      const them = houseOf(state, c.house), attack = barges.reduce((n, s) => n + s.troops, 0);
      const defend = Math.round((c.pop * 1.2 + (c.buildings.has("garrison") ? 12 : 0) + (c.outpost ? 2 : 0)) * them.house.troops);
      f.ships = f.ships.filter((s) => !barges.includes(s));
      if (attack > defend) {
        c.house = h.id; c.queue = []; c.pop = Math.max(0.5, c.pop * 0.8); c.auto = true; c.focus = 4;
        for (const b of [...c.buildings]) if (b !== "yard" && state.rng() < 0.35) c.buildings.delete(b);
        c.battery = 0;
        if (them.capital === c.id) them.capital = coloniesOf(state, them)[0]?.id ?? null;
        say(state, `${h.house.short} took ${p.name} from ${them.house.short}: ${attack} troops against ${defend}.`, { house: h.id, star: f.star, kind: "captured" });
      } else say(state, `${h.house.short}'s landing on ${p.name} failed: ${attack} troops against ${defend}.`, { house: h.id, star: f.star, kind: "battle" });
      f.orders = null;
    }
  }
  state.fleets = state.fleets.filter((f) => f.ships.length);
}

/** ECONOMY.cbl, for every colony of every house. */
function work(state) {
  const E = state.cobol.ECONOMY, L = E.L;
  for (const h of state.houses) {
    if (!h.alive) continue;
    const mine = coloniesOf(state, h), ab = h.ab;
    const made = { food: 0, eaten: 0, industry: 0, research: 0, credits: 0 };
    for (const c of mine) {
      if (c.outpost) { made.industry += 2; made.credits += 1; c.last = { farmers: 0, workers: 0, scientists: 0, food: 0, eaten: 0, industry: 2, research: 0, credits: 1, grew: 0 }; produce(state, h, c, 0); continue; }
      const room = roomOf(state, c.planet, h, c.buildings);
      Object.assign(L, {
        POP: c.pop, ROOM: Math.max(0.5, room), FOCUS: c.focus, MINERALS: MINERALS[c.planet.minerals].mul,
        HAS_VATS: +c.buildings.has("vats"), HAS_MILL: +c.buildings.has("mill"), HAS_ARCHIVE: +c.buildings.has("archive"), HAS_EXCHANGE: +c.buildings.has("exchange"),
        BUILDINGS_KEPT: [...c.buildings].reduce((n, b) => n + buildingById(b).upkeep, 0) * 0.5, IS_YOURS: h.human ? 1 : 0,
        FOOD_WANTED: Math.max(0, h.foodWanted), SHORTAGE: h.shortage,
        FOOD_RATE: h.house.food, INDUSTRY_RATE: h.house.industry, RESEARCH_RATE: h.house.research, CREDIT_RATE: h.house.credits, GROWTH_RATE: h.house.growth, EATS: h.house.eats,
        FOOD_PER: ab.foodPer, INDUSTRY_PER: ab.industryPer, RESEARCH_PER: ab.researchPer, MINING: ab.mining, GROWTH_TECH: ab.growth,
      });
      E.RUN();
      const out = { farmers: L.FARMERS, workers: L.WORKERS, scientists: L.SCIENTISTS, food: L.FOOD_MADE, eaten: L.FOOD_EATEN, industry: L.INDUSTRY, research: L.RESEARCH, credits: L.CREDITS, grew: L.NEW_POP - c.pop };
      if (![out.food, out.industry, out.research, out.credits, L.NEW_POP].every(Number.isFinite)) throw new Error(`ECONOMY gave back something that is not a number for ${c.planet.name}.`);
      c.last = out;
      c.pop = Math.max(0.3, L.NEW_POP);
      made.food += out.food; made.eaten += out.eaten; made.industry += out.industry; made.research += out.research; made.credits += out.credits;
      produce(state, h, c, out.industry);
    }
    // The granaries: what's short tonight is asked of every colony tomorrow.
    const gap = made.eaten - made.food, peopled = mine.filter((c) => !c.outpost).length || 1;
    h.shortage = gap > 0.01 && made.eaten > 0 ? Math.min(1, gap / made.eaten) : 0;
    h.foodWanted = Math.max(0, (h.foodWanted ?? 0) * 0.6 + gap / peopled);
    if (gap < -2) h.foodWanted = Math.max(0, h.foodWanted - 0.5);
    // Credits: what was made, less the fleet's upkeep. Trade pacts add a tenth.
    const upkeep = fleetsOf(state, h).reduce((n, f) => n + f.ships.reduce((m, s) => m + s.upkeep, 0), 0);
    const pacts = Object.values(h.relations).filter((r) => r.standing === "trade" || r.standing === "alliance").length;
    const income = made.credits * (1 + pacts * 0.1) - upkeep;
    h.credits += income;
    made.upkeep = upkeep; made.income = income;
    h.made = made;
    h.research.points += made.research;
    if (h.credits < 0) {
      // In debt: the oldest ship without guns, then the weakest warship, is sold off.
      const ships = fleetsOf(state, h).flatMap((f) => f.ships.map((s) => [f, s])).sort((p, q) => (p[1].guns * p[1].damage) - (q[1].guns * q[1].damage));
      let n = 0;
      while (ships.length && h.credits < -20) { const [f, s] = ships.shift(); f.ships = f.ships.filter((x) => x !== s); h.credits += s.cost * 0.5 + s.upkeep * 10; n++; }
      if (n) say(state, `${h.house.short} could not pay its fleet and scrapped ${n === 1 ? "a ship" : `${n} ships`}.`, { house: h.id, kind: "debt" });
    }
  }
  state.fleets = state.fleets.filter((f) => f.ships.length);
}

function produce(state, h, c, industry) {
  if (c.outpost) return;
  if (h.credits < 0) industry *= 0.5;
  let left = industry;
  while (left > 0 && c.queue.length) {
    const q = c.queue[0], cost = costOf(state, c, q);
    const need = cost - q.spent;
    if (left >= need || q.spent >= cost) {
      left -= Math.max(0, need);
      c.queue.shift();
      finish(state, h, c, q);
    } else { q.spent += left; left = 0; }
  }
  // Nothing to make: what's left is sold, at half.
  if (left > 0 && !c.queue.length) h.credits += left * 0.5;
}

function finish(state, h, c, q) {
  if (q.kind === "building") {
    c.buildings.add(q.id);
    if (q.id === "battery") c.battery = BATTERY_HP;
    if (h.human) say(state, `${c.planet.name} built a ${buildingById(q.id).name}.`, { house: h.id, star: c.planet.star, kind: "built" });
    return;
  }
  const d = design(h, q.id);
  if (!d) return;
  const ship = build(state, h, d);
  let f = state.fleets.find((g) => g.house === h.id && g.star === c.planet.star && !g.route.length && !g.orders);
  if (!f) f = newFleet(state, h, c.planet.star);
  f.ships.push(ship);
  if (h.human) say(state, `${c.planet.name} launched a ${d.name}.`, { house: h.id, star: c.planet.star, kind: "built" });
}

function learn(state) {
  for (const h of state.houses) {
    if (!h.alive || !h.research.target) { if (h.alive) chooseResearch(state, h); continue; }
    const t = techById(h.research.target), cost = techCost(t, h.known.size);
    if (h.research.points >= cost) {
      h.research.points -= cost;
      h.known.add(t.id);
      h.ab = abilities(h.known);
      // Ships in a home system are refitted with what the house now knows.
      refit(state, h);
      say(state, `${h.house.short} learned ${t.name}.`, { house: h.id, kind: t.id === "compile" ? "compile" : "research" });
      h.research.target = null;
      chooseResearch(state, h);
    }
  }
}

/** Ships at a world with a shipyard take the house's newest guns, wards and armour. */
export function refit(state, h) {
  const yards = new Set(coloniesOf(state, h).filter((c) => c.buildings.has("yard")).map((c) => c.planet.star));
  for (const f of fleetsOf(state, h)) {
    if (!yards.has(f.star)) continue;
    f.ships = f.ships.map((s) => {
      const d = design(h, s.design);
      if (!d) return s;
      const n = build(state, h, d);
      n.id = s.id; n.built = s.built; n.hp = Math.min(n.max, s.hp + (n.max - s.max));
      return n;
    });
  }
}

/** Ships mend a quarter a day at a world with a shipyard, and a little anywhere else. */
function mend(state) {
  for (const h of state.houses) {
    if (!h.alive) continue;
    const yards = new Set(coloniesOf(state, h).filter((c) => c.buildings.has("yard")).map((c) => c.planet.star));
    for (const f of fleetsOf(state, h)) if (f.star !== null) for (const s of f.ships) s.hp = Math.min(s.max, s.hp + (yards.has(f.star) ? Math.max(2, s.max * 0.25) : s.max * 0.04));
  }
}

/** Houses meet when their worlds or ships come within two lanes of each other. */
function meet(state) {
  const near = (h) => {
    const at = new Set([...coloniesOf(state, h).map((c) => c.planet.star), ...fleetsOf(state, h).map((f) => f.star ?? f.lane.to)]);
    return at;
  };
  const where = new Map(state.houses.filter((h) => h.alive).map((h) => [h.id, near(h)]));
  for (const a of state.houses) for (const b of state.houses) {
    if (a === b || !a.alive || !b.alive || a.relations[b.id].met) continue;
    let close = false;
    for (const x of where.get(a.id)) { for (const y of where.get(b.id)) if (state.galaxy.hops[x][y] <= 2) { close = true; break; } if (close) break; }
    if (close) {
      for (const [x, y] of [[a, b], [b, a]]) { x.relations[y.id].met = true; x.relations[y.id].standing = "peace"; x.relations[y.id].since = state.day; }
      say(state, `${a.house.name} and ${b.house.name} have met.`, { house: a.id, kind: "contact" });
    }
  }
  // Shared borders wear on peace; trade warms it.
  for (const h of state.houses) for (const [id, r] of Object.entries(h.relations)) {
    if (!r.met) continue;
    if (r.standing === "trade") r.attitude = Math.min(100, r.attitude + 0.25);
    if (r.standing === "alliance") r.attitude = Math.min(100, r.attitude + 0.4);
    if (r.standing === "war") r.attitude = Math.min(r.attitude + 0.15, 0);
    r.attitude = Math.max(-100, Math.min(100, r.attitude));
  }
  for (const h of state.houses) h.alive && checkAlive(state, h);
}

function checkAlive(state, h) {
  const worlds = coloniesOf(state, h).filter((c) => !c.outpost).length;
  if (!worlds && !fleetsOf(state, h).some((f) => f.ships.some((s) => s.role === "ark"))) {
    h.alive = false;
    for (const c of coloniesOf(state, h)) { c.planet.colony = null; state.colonies.delete(c.id); }
    state.fleets = state.fleets.filter((f) => f.house !== h.id);
    say(state, `The ${h.house.name} is no more.`, { house: h.id, kind: "fallen" });
  }
}

/** Who won, if anyone has: the last house standing, or the first to run The Last Compile. */
function judge(state) {
  const you = state.houses[0];
  const compiled = state.houses.find((h) => h.alive && h.known.has("compile"));
  const standing = state.houses.filter((h) => h.alive);
  if (compiled) state.over = { winner: compiled.id, how: "compile", day: state.day };
  else if (!you.alive) state.over = { winner: standing.sort((a, b) => score(state, b) - score(state, a))[0]?.id ?? null, how: "fallen", day: state.day };
  else if (standing.length === 1) state.over = { winner: you.id, how: "conquest", day: state.day };
}

export function score(state, h) {
  const pop = coloniesOf(state, h).reduce((n, c) => n + c.pop, 0);
  return Math.round(pop * 10 + h.known.size * 25 + power(fleetsOf(state, h).flatMap((f) => f.ships)) * 2 + coloniesOf(state, h).length * 15);
}

/** Numbers a house shows: people, worlds, ships, power, research per day. */
export function summary(state, h) {
  const cols = coloniesOf(state, h), ships = fleetsOf(state, h).flatMap((f) => f.ships);
  return {
    pop: cols.reduce((n, c) => n + c.pop, 0), worlds: cols.filter((c) => !c.outpost).length, outposts: cols.filter((c) => c.outpost).length,
    ships: ships.length, power: power(ships), research: h.made.research ?? 0, score: score(state, h),
  };
}

export const climateName = (p) => CLIMATES[p.climate].name;
export { ROLES, hullById };
