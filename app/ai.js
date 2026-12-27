// The houses that are not yours. Each night, before END OF DAY, each one looks at what it has and
// gives orders, as a player would: what to study, what each colony makes and puts first, where
// its ships go, and whom it is at war with. It plays by the same rules and sees only what its
// scanners see. Each house has its own temper.
import { CLIMATES, techById, techCost, shipStats, slotsUsed, hullById } from "./rules.js";
import {
  coloniesOf, fleetsOf, houseOf, starOf, available, chooseResearch, buildable, enqueue, send, route, inReach, roomOf, power, atWar, setStanding, say, shipsAt, design, buyPrice, buy, summary,
} from "./game.js";

/** How each house leans: how much it likes war, and what it studies first. */
const TEMPER = {
  ledgerine: { war: 0.25, likes: ["logic", "works", "life", "drives", "wards", "arms"] },
  vellum: { war: 0.2, likes: ["logic", "life", "wards", "works", "drives", "arms"] },
  korr: { war: 0.7, likes: ["life", "works", "arms", "drives", "wards", "logic"] },
  tidemark: { war: 0.3, likes: ["life", "logic", "drives", "works", "wards", "arms"] },
  ferric: { war: 0.5, likes: ["works", "arms", "wards", "drives", "logic", "life"] },
  ashen: { war: 0.9, likes: ["arms", "works", "wards", "drives", "life", "logic"] },
};

/** All the orders for one house, for tonight. */
export function think(state, h) {
  const t = TEMPER[h.id] ?? TEMPER.ledgerine;
  design_(state, h);
  study(state, h, t);
  talk(state, h, t);
  manage(state, h, t);
  fly(state, h, t);
}

/* ---- research: what the house likes, unless at war, and The Last Compile once it can */
function study(state, h, t) {
  const list = available(h);
  if (!list.length) return;
  const war = Object.values(h.relations).some((r) => r.standing === "war");
  const rank = (x) => {
    if (x.id === "compile") return -100;
    let r = t.likes.indexOf(x.field) * 0.9 + x.tier * 1.6;
    if (war && (x.field === "arms" || x.field === "wards")) r -= 2.5;
    if (h.shortage > 0 && x.field === "life") r -= 3;
    return r;
  };
  const best = list.sort((a, b) => rank(a) - rank(b))[0];
  if (!h.research.target || h.research.target !== best.id) {
    // Keep at what's half done.
    const now = h.research.target && techById(h.research.target);
    if (!now || h.research.points < techCost(now, h.known.size) * 0.3) chooseResearch(state, h, best.id);
  }
}

/* ---- designs: the best warship the yard can make */
function design_(state, h) {
  const hulls = h.ab.hulls.map(hullById).sort((a, b) => b.slots - a.slots);
  for (const [k, hull] of hulls.slice(0, 2).entries()) {
    const id = `ai-${hull.id}`;
    if (h.designs.some((d) => d.id === id)) continue;
    const ward = h.ab.ward > 0 && hull.slots >= 3;
    const left = hull.slots - (ward ? 1 : 0), guns = Math.max(1, Math.round(left * (h.id === "ashen" ? 0.65 : 0.55)));
    h.designs.push({ id, name: `${h.house.short} ${hull.name}`, hull: hull.id, guns, armour: left - guns, ward });
    if (k > 0) break;
  }
}
const bestWarship = (h) => h.designs.filter((d) => d.hull && h.ab.hulls.includes(d.hull)).map((d) => ({ d, s: shipStats(d, h.ab, h.house) })).sort((a, b) => b.s.cost - a.s.cost)[0]?.d;

/* ---- where to settle: worlds in reach that nobody holds, best first */
function targets(state, h, kind) {
  const out = [];
  for (const s of state.galaxy.stars) {
    if (!h.explored.has(s.id) || !inReach(state, h, s.id)) continue;
    if ([...shipsAt(state, s.id).keys()].some((id) => atWar(state, id, h.id))) continue;
    for (const p of s.planets) {
      if (p.colony) continue;
      if (kind === "ark") { const room = roomOf(state, p, h); if (room >= 2) out.push({ p, s, value: room + p.minerals * 1.5 }); }
      else if (CLIMATES[p.climate].outpost || roomOf(state, p, h) < 2) out.push({ p, s, value: p.minerals + (CLIMATES[p.climate].outpost ? 2 : 0) });
    }
  }
  const home = h.capital ? state.colonies.get(h.capital)?.planet.star : null;
  for (const o of out) o.value -= (home !== null && home !== undefined ? state.galaxy.hops[home][o.s.id] : 0) * 1.2;
  return out.sort((a, b) => b.value - a.value);
}
const claimed = (state, h) => new Set(fleetsOf(state, h).map((f) => f.orders?.colonize ?? f.orders?.outpost).filter(Boolean));

/* ---- colonies: what each puts first and what it makes */
function manage(state, h, t, { only = null, spend = true } = {}) {
  const all = coloniesOf(state, h).filter((c) => !c.outpost), mine = only ? all.filter(only) : all;
  const ships = fleetsOf(state, h).flatMap((f) => f.ships);
  const arks = ships.filter((s) => s.role === "ark").length + mine.reduce((n, c) => n + c.queue.filter((q) => q.id === "d-ark").length, 0);
  const tenders = ships.filter((s) => s.role === "tender").length + mine.reduce((n, c) => n + c.queue.filter((q) => q.id === "d-tender").length, 0);
  const warships = ships.filter((s) => s.guns > 0);
  const war = Object.entries(h.relations).filter(([, r]) => r.standing === "war").map(([id]) => houseOf(state, id));
  const threat = Math.max(0, ...Object.entries(h.relations).filter(([, r]) => r.met).map(([id]) => summary(state, houseOf(state, id)).power * (h.relations[id].standing === "war" ? 1 : 0.35)));
  const want = Math.max(20 + all.length * 12, threat * (war.length ? 1.2 : 0.5));
  const afford = (h.made.income ?? 0) > (war.length ? -1 : 1.5) || h.credits > 300;
  const arkTargets = targets(state, h, "ark").length, tenderTargets = targets(state, h, "tender").length;
  for (const c of mine) {
    if (c.pop >= 6 && c.id === h.capital) c.focus = h.id === "vellum" ? 4 : 2;
    else c.focus = h.id === "vellum" || h.id === "ledgerine" ? 3 : 4;
    if (h.shortage > 0.05) c.focus = c.pop > 3 ? 1 : c.focus;
    if (c.queue.length > 1) continue;
    const can = buildable(state, c), has = (id) => can.some((x) => x.id === id);
    const pick = (id) => { const x = can.find((y) => y.id === id); if (x) enqueue(state, c, x); return !!x; };
    if (c.queue.length) continue;
    const frontier = war.some((w) => coloniesOf(state, w).some((e) => state.galaxy.hops[e.planet.star][c.planet.star] <= 2));
    if (c.buildings.has("yard")) {
      if (arks < 1 + Math.floor(all.length / 4) && arkTargets > arks && all.length < 14 && has("d-ark") && pick("d-ark")) continue;
      if (tenders < 1 && tenderTargets > 0 && state.day > 12 && has("d-tender") && pick("d-tender")) continue;
      if (afford && (power(warships) < want || (war.length && state.rng() < 0.5))) { const d = bestWarship(h); if (d && pick(d.id)) continue; }
      if (war.length && ships.filter((s) => s.troops).length < 2 && pick("d-barge")) continue;
    }
    for (const b of [frontier ? "battery" : null, h.shortage > 0 ? "vats" : null, "exchange", "mill", "archive", frontier ? "tower" : null, c.pop > 5 ? "yard" : null, "garrison", "dome", "vats"]) if (b && has(b) && pick(b)) break;
    if (!c.queue.length && c.buildings.has("yard") && afford && power(warships) < want * 1.5) { const d = bestWarship(h); if (d) pick(d.id); }
  }
  if (!spend) return;
  // Rich houses buy what's nearly done.
  if (h.credits > 160) for (const c of mine) if (c.queue.length && buyPrice(state, c) < h.credits - 120) buy(state, c);
  if (h.credits > 600) for (const c of mine) if (c.buildings.has("yard") && c.queue.length < 2) { const d = bestWarship(h); if (d) enqueue(state, c, { kind: "ship", id: d.id }); }
}

/** Your colonies that have their governor on: what they put first and what they make, as a rival would choose. */
export function govern(state, h) {
  manage(state, h, TEMPER[h.id] ?? TEMPER.ledgerine, { only: (c) => c.auto && c.id !== h.capital, spend: false });
}

/* ---- ships */
function fly(state, h, t) {
  const mine = coloniesOf(state, h), home = h.capital ? state.colonies.get(h.capital)?.planet.star : mine[0]?.planet.star;
  const taken = claimed(state, h);
  for (const f of fleetsOf(state, h)) {
    if (f.star === null || f.route.length) continue;
    // Settlers first: split them off to their worlds.
    for (const role of ["ark", "tender"]) {
      for (const s of f.ships.filter((x) => x.role === role)) {
        const list = targets(state, h, role).filter((x) => !taken.has(x.p.id));
        const go = list[0];
        if (!go) continue;
        if (go.s.id === f.star) { const g = f.ships.length > 1 ? send(state, f, f.star, { ships: [s.id] }) : f; if (g) { g.orders = { [role === "ark" ? "colonize" : "outpost"]: go.p.id }; taken.add(go.p.id); } continue; }
        const g = send(state, f, go.s.id, { ships: [s.id], orders: { [role === "ark" ? "colonize" : "outpost"]: go.p.id } });
        if (g) taken.add(go.p.id);
      }
    }
  }
  const war = Object.entries(h.relations).filter(([, r]) => r.standing === "war").map(([id]) => id);
  const scouting = new Set(fleetsOf(state, h).filter((f) => f.route.length && f.ships.every((s) => s.hull === "skiff")).map((f) => f.route[f.route.length - 1]));
  for (const f of fleetsOf(state, h)) {
    if (f.star === null || f.route.length || f.orders) continue;
    const warships = f.ships.filter((s) => s.guns > 0), barges = f.ships.filter((s) => s.troops > 0);
    // Scouts explore, on their own.
    const scouts = f.ships.filter((s) => s.hull === "skiff");
    if (scouts.length) {
      const next = state.galaxy.stars.filter((s) => !h.explored.has(s.id) && inReach(state, h, s.id) && !scouting.has(s.id)).sort((a, b) => state.galaxy.hops[f.star][a.id] - state.galaxy.hops[f.star][b.id])[0];
      if (next) { scouting.add(next.id); send(state, f, next.id, { ships: [scouts[0].id] }); if (f.ships.length === 0 || scouts.length === f.ships.length) continue; }
    }
    if (!warships.length && !barges.length) continue;
    // Defend a world that enemies are at.
    const danger = mine.map((c) => c.planet.star).find((s) => [...shipsAt(state, s)].some(([who, fl]) => war.includes(who) && fl.some((g) => g.ships.some((x) => x.guns))));
    if (danger !== undefined && danger !== f.star && warships.length) { send(state, f, danger); continue; }
    // At war: strike the weakest enemy world in reach, with barges along, once strong enough.
    if (war.length && warships.length) {
      const goals = [];
      for (const id of war) for (const c of coloniesOf(state, houseOf(state, id))) {
        if (!h.seen.has(c.planet.star) && !h.explored.has(c.planet.star)) continue;
        if (!inReach(state, h, c.planet.star)) continue;
        const enemy = (shipsAt(state, c.planet.star).get(id) ?? []).flatMap((g) => g.ships);
        const guard = power(enemy) + (c.buildings.has("battery") ? 25 + (c.buildings.has("tower") ? 15 : 0) : 0);
        goals.push({ c, guard, d: state.galaxy.hops[f.star][c.planet.star] });
      }
      goals.sort((a, b) => a.guard + a.d * 4 - (b.guard + b.d * 4));
      const goal = goals[0], mightOf = power(f.ships);
      if (goal && mightOf > goal.guard * 1.3 + 5) {
        if (goal.c.planet.star === f.star) { if (barges.length) f.orders = { invade: goal.c.id }; }
        else send(state, f, goal.c.planet.star, { orders: barges.length ? { invade: goal.c.id } : null });
        continue;
      }
      // Not strong enough: gather at home.
      if (home !== undefined && f.star !== home) { send(state, f, home); continue; }
    }
    // Barges wait at home for a strike fleet.
    if (!warships.length && barges.length && home !== undefined && f.star !== home) send(state, f, home);
  }
  // Barges at home join the biggest war fleet there.
  if (home !== undefined) {
    const here = fleetsOf(state, h).filter((f) => f.star === home && !f.route.length);
    if (here.length > 1) { const big = here.sort((a, b) => power(b.ships) - power(a.ships))[0]; for (const f of here) if (f !== big && !f.orders && !f.ships.some((s) => s.role)) { big.ships.push(...f.ships); f.ships = []; } }
    const barges = here.flatMap((f) => (!f.orders ? f.ships.filter((s) => s.troops) : []));
    const big = here.filter((f) => f.ships.some((s) => s.guns)).sort((a, b) => power(b.ships) - power(a.ships))[0];
    if (big && barges.length) for (const f of here) if (f !== big && !f.orders) { const move = f.ships.filter((s) => s.troops); big.ships.push(...move); f.ships = f.ships.filter((s) => !s.troops); }
    state.fleets = state.fleets.filter((f) => f.ships.length);
  }
}

/* ---- diplomacy */
function talk(state, h, t) {
  const me = summary(state, h);
  for (const [id, r] of Object.entries(h.relations)) {
    const other = houseOf(state, id);
    if (!other.alive || !r.met) continue;
    const them = summary(state, other), ratio = (me.power + 1) / (them.power + 1);
    const border = coloniesOf(state, h).some((c) => coloniesOf(state, other).some((e) => state.galaxy.hops[c.planet.star][e.planet.star] <= 2));
    if (border && r.standing !== "alliance") r.attitude -= 0.12 * (0.5 + t.war);
    r.attitude += (other.house.talk / 4 - r.attitude) * 0.01;
    if (r.standing === "war") {
      const long = state.day - r.since;
      if ((ratio < 0.7 && long > 12) || (long > 40 && state.rng() < 0.05) || (r.attitude > -10 && long > 20)) {
        if (!other.human || state.rng() < 0.5) { if (!other.human) { setStanding(state, h.id, id, "peace"); say(state, `${h.house.short} and ${other.house.short} made peace.`, { house: h.id, kind: "peace" }); } else offer(state, h, other, "peace"); }
      }
    } else if (r.standing !== "alliance") {
      const hungry = t.war * (border ? 1 : 0.2) * (ratio > 1.2 ? 1 : 0.15) * (r.attitude < -15 ? 1.5 : 0.4);
      if (state.day > 25 && state.rng() < hungry * 0.06) {
        setStanding(state, h.id, id, "war");
        r.attitude -= 20; other.relations[h.id].attitude -= 30;
        say(state, `${h.house.short} declared war on ${other.house.short}.`, { house: h.id, kind: "war" });
      } else if (r.standing === "peace" && r.attitude > 15 && state.rng() < 0.03) {
        if (other.human) offer(state, h, other, "trade");
        else if (consider(state, other, h, "trade").yes) { setStanding(state, h.id, id, "trade"); say(state, `${h.house.short} and ${other.house.short} signed a trade pact.`, { house: h.id, kind: "trade" }); }
      }
    }
  }
}

/** A house asks yours for something; the page shows it, and you answer. */
function offer(state, h, you, what) {
  if (state.day - you.relations[h.id].asked < 12) return;
  you.relations[h.id].asked = state.day;
  state.offers = state.offers ?? [];
  if (!state.offers.some((o) => o.from === h.id && o.what === what)) state.offers.push({ from: h.id, what, day: state.day });
}

/** Would house `h` say yes to `what` from house `from`? { yes, why }. */
export function consider(state, h, from, what) {
  const r = h.relations[from.id], me = summary(state, h), them = summary(state, from), ratio = (me.power + 1) / (them.power + 1);
  const warm = r.attitude + from.house.talk;
  if (!r.met) return { yes: false, why: "They have not met you." };
  if (what === "peace") {
    if (r.standing !== "war") return { yes: false, why: "You are not at war." };
    if (state.day - r.since < 6) return { yes: false, why: "The war is too new. Ask again in a few days." };
    const yes = ratio < 1.1 || warm > -20 || state.day - r.since > 40;
    return { yes, why: yes ? "They will stop the guns." : "They think they are winning." };
  }
  if (what === "trade") {
    if (r.standing === "war") return { yes: false, why: "Make peace first." };
    if (r.standing === "trade" || r.standing === "alliance") return { yes: false, why: "You already trade." };
    const yes = warm > -5;
    return { yes, why: yes ? "A pact: a tenth more credits each, for both." : "They don't trust you enough yet." };
  }
  if (what === "alliance") {
    if (r.standing === "war") return { yes: false, why: "Make peace first." };
    if (r.standing === "alliance") return { yes: false, why: "You are allies already." };
    const common = Object.entries(h.relations).some(([id, x]) => x.standing === "war" && from.relations[id]?.standing === "war");
    const yes = warm > 30 || (common && warm > 5);
    return { yes, why: yes ? "Allies trade too, and share their sight." : "They want to know you better first." };
  }
  return { yes: false, why: "" };
}
