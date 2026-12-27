// What the galaxy is made of: the houses, the climates, the research, the buildings and the
// hulls. Everything here is data. The rules that turn it into food, industry and research each
// night are COBOL (cobol/ECONOMY.cbl), and so is every battle (cobol/BATTLE.cbl).

/** The six houses. Multipliers are on what a colony makes; `ideal` is the climate each likes best. */
export const HOUSES = [
  {
    id: "ledgerine", name: "Ledgerine Concord", short: "Ledgerine", colour: [1.0, 0.74, 0.28],
    blurb: "Archivist-bankers who kept the old books, and took them along. Their colonies trade well and their envoys are listened to.",
    ideal: "verdant", food: 1, industry: 1, research: 1, credits: 1.6, growth: 1, attack: 1, troops: 1, talk: 25, eats: 1,
    trait: "Credits +60%, diplomacy +25",
    leader: "Auditor-General Pell",
  },
  {
    id: "vellum", name: "Vellum Choir", short: "Vellum", colour: [0.42, 0.88, 1.0],
    blurb: "Lattices of living crystal that think in harmonics. They grow slowly and learn fast.",
    ideal: "frost", food: 1, industry: 0.9, research: 1.6, credits: 1, growth: 0.7, attack: 1, troops: 0.8, talk: 0, eats: 1,
    trait: "Research +60%, growth −30%",
    leader: "The Fifth Interval",
  },
  {
    id: "korr", name: "Korr Tessellate", short: "Korr", colour: [0.55, 0.95, 0.35],
    blurb: "A hive that builds in hexagons, on any world, at once. Numbers first; questions later.",
    ideal: "jungle", food: 1.1, industry: 1.3, research: 0.7, credits: 0.9, growth: 1.6, attack: 1, troops: 1.2, talk: -15, eats: 1,
    trait: "Growth +60%, industry +30%, research −30%",
    leader: "Cell Seventy-Two",
  },
  {
    id: "tidemark", name: "Tidemark Assembly", short: "Tidemark", colour: [0.3, 0.55, 1.0],
    blurb: "Sea-born, and at home wherever water is. Their farms feed more mouths than they have.",
    ideal: "ocean", food: 1.6, industry: 1, research: 1.1, credits: 1, growth: 1.15, attack: 1, troops: 1, talk: 10, eats: 1,
    trait: "Food +60%, oceans are ideal",
    leader: "Speaker Oro of the Long Swell",
  },
  {
    id: "ferric", name: "Ferric Quorum", short: "Ferric", colour: [1.0, 0.42, 0.22],
    blurb: "Machines that outlived their makers. They need no food, and every rock is as good as another.",
    ideal: "rock", food: 0, industry: 1.45, research: 1, credits: 1, growth: 0.6, attack: 1, troops: 0.9, talk: -10, eats: 0,
    trait: "Needs no food, industry +45%, growth −40%",
    leader: "Quorum Node Zero",
  },
  {
    id: "ashen", name: "Ashen Cantor", short: "Ashen", colour: [1.0, 0.22, 0.32],
    blurb: "Singers of a war hymn older than their sun. Their guns hit harder; their soldiers do not stop.",
    ideal: "ash", food: 1, industry: 1.1, research: 0.9, credits: 0.85, growth: 1, attack: 1.3, troops: 2, talk: -25, eats: 1,
    trait: "Weapons +30%, troops ×2, credits −15%",
    leader: "First Cantor Vhess",
  },
];
export const houseById = (id) => HOUSES.find((h) => h.id === id);

/**
 * Climates. `room` is how many people a unit of size holds (before the house's liking); `outpost`
 * means only an outpost can go there. `code` is what the GPU's PLANET program paints.
 */
export const CLIMATES = {
  verdant: { name: "Verdant", room: 4, code: 1, blurb: "seas, plains and forest" },
  ocean: { name: "Ocean", room: 3.5, code: 2, blurb: "one sea, a few islands" },
  jungle: { name: "Jungle", room: 3.2, code: 3, blurb: "wet, green, loud" },
  steppe: { name: "Steppe", room: 2.8, code: 4, blurb: "dry grass under a wide sky" },
  dune: { name: "Dune", room: 2, code: 5, blurb: "sand seas" },
  frost: { name: "Frost", room: 2, code: 6, blurb: "ice over dark water" },
  rock: { name: "Rock", room: 1, code: 7, blurb: "bare stone and craters" },
  ash: { name: "Ash", room: 0.8, code: 8, blurb: "volcanoes and black glass" },
  acid: { name: "Acid", room: 0.5, code: 9, blurb: "yellow clouds that eat metal" },
  gas: { name: "Gas giant", room: 0, code: 10, outpost: true, blurb: "bands of storm" },
  ring: { name: "Asteroid ring", room: 0, code: 11, outpost: true, blurb: "a ring of rubble, rich in ore" },
};
export const SIZES = ["Tiny", "Small", "Medium", "Large", "Huge"];
export const MINERALS = [{ name: "Poor", mul: 0.6 }, { name: "Normal", mul: 1 }, { name: "Rich", mul: 1.5 }, { name: "Lode", mul: 2 }];

/** Star kinds: colour, how big they look, and which climates their planets lean to. */
export const STARS = {
  white: { name: "White", colour: [0.85, 0.9, 1.0], size: 1.25, climates: ["frost", "rock", "acid", "ring", "gas", "steppe", "verdant"] },
  yellow: { name: "Yellow", colour: [1.0, 0.86, 0.55], size: 1.0, climates: ["verdant", "ocean", "jungle", "steppe", "dune", "rock", "gas", "ring"] },
  orange: { name: "Orange", colour: [1.0, 0.6, 0.28], size: 0.9, climates: ["steppe", "dune", "jungle", "ocean", "rock", "gas", "ash"] },
  red: { name: "Red", colour: [1.0, 0.36, 0.2], size: 0.75, climates: ["rock", "frost", "dune", "ash", "gas", "ring", "acid"] },
  blue: { name: "Blue", colour: [0.5, 0.66, 1.0], size: 1.5, climates: ["acid", "ash", "rock", "ring", "gas", "frost"] },
};

/** How much a house likes a climate: the room a unit of size holds for them. */
export function roomFor(house, climate) {
  const c = CLIMATES[climate];
  if (c.outpost) return 0;
  if (house.id === "ferric") return 2.4;
  let room = c.room;
  if (climate === house.ideal) room += 1.5;
  return room;
}

/* ---- research */
export const FIELDS = [
  { id: "drives", name: "Drives", what: "speed and reach" },
  { id: "arms", name: "Arms", what: "ship weapons and planetary guns" },
  { id: "wards", name: "Wards", what: "shields and armour" },
  { id: "works", name: "Works", what: "industry and bigger hulls" },
  { id: "life", name: "Life", what: "food, growth and room" },
  { id: "logic", name: "Logic", what: "research, sight and aim" },
];
export const TIER_COST = [0, 150, 700, 2500, 6000];
export const TECHS = [
  { id: "drives1", field: "drives", tier: 1, name: "Ion Wake", what: "Ships cross 9 units of space a day, and reach 3 lanes past your worlds." },
  { id: "drives2", field: "drives", tier: 2, name: "Fold Drive", what: "Ships cross 12 units a day, and reach 4 lanes out." },
  { id: "drives3", field: "drives", tier: 3, name: "Slipstream Lattice", what: "Ships cross 16 units a day, reach 6 lanes out, and dodge better." },
  { id: "drives4", field: "drives", tier: 4, name: "Margin Drive", what: "Ships cross 22 units a day and go anywhere a lane goes." },
  { id: "arms1", field: "arms", tier: 1, name: "Coherent Lamp", what: "Beam weapons: 7 damage a shot, up from the rail slug's 4." },
  { id: "arms2", field: "arms", tier: 2, name: "Ion Lance", what: "11 damage a shot." },
  { id: "arms3", field: "arms", tier: 3, name: "Plasma Torrent", what: "16 damage a shot." },
  { id: "arms4", field: "arms", tier: 4, name: "Null Lance", what: "24 damage a shot, and it goes through wards." },
  { id: "wards1", field: "wards", tier: 1, name: "Deflector Mesh", what: "A ward takes 2 off every shot. Armour holds 16. Planets can raise a Ward Tower." },
  { id: "wards2", field: "wards", tier: 2, name: "Phase Ward", what: "A ward takes 4 off every shot. Armour holds 24." },
  { id: "wards3", field: "wards", tier: 3, name: "Graviton Shell", what: "A ward takes 6 off every shot. Armour holds 34." },
  { id: "wards4", field: "wards", tier: 4, name: "Absolute Ward", what: "A ward takes 9 off every shot. Armour holds 46." },
  { id: "works1", field: "works", tier: 1, name: "Automated Mills", what: "+1 industry per worker. Cruiser hulls. Colonies can build a Mill." },
  { id: "works2", field: "works", tier: 2, name: "Orbital Docks", what: "Bastion hulls, and every ship costs 15% less." },
  { id: "works3", field: "works", tier: 3, name: "Deep Core Mining", what: "+1 industry per worker, and rich worlds give more." },
  { id: "works4", field: "works", tier: 4, name: "Star Forge", what: "Leviathan hulls, and +2 industry per worker." },
  { id: "life1", field: "life", tier: 1, name: "Algae Vats", what: "+1 food per farmer. Colonies can build Vat Farms." },
  { id: "life2", field: "life", tier: 2, name: "Climate Rewrite", what: "Every world holds 30% more, and colonies can raise Domes." },
  { id: "life3", field: "life", tier: 3, name: "Gene Ledger", what: "Populations grow 50% faster." },
  { id: "life4", field: "life", tier: 4, name: "Arcology", what: "Every world holds 50% more again." },
  { id: "logic1", field: "logic", tier: 1, name: "Analytical Engine", what: "+1 research per scientist. Colonies can build an Archive." },
  { id: "logic2", field: "logic", tier: 2, name: "Deep Scanners", what: "See 2 lanes further, and aim 10% better." },
  { id: "logic3", field: "logic", tier: 3, name: "Quantum Ledger", what: "+1 research per scientist, and aim 10% better." },
  { id: "logic4", field: "logic", tier: 4, name: "Thinking Machines", what: "+1 research per scientist again, and ships that think dodge better." },
  { id: "compile", field: "final", tier: 5, name: "The Last Compile", what: "Every record in the galaxy, in one program, run once. Whoever runs it first wins.", cost: 50000, needs: 3 },
];
export const techById = (id) => TECHS.find((t) => t.id === id);
/** What a tech costs a house: more for each thing it already knows, as a wider library is harder to add to. */
export const techCost = (t, known = 0) => Math.round((t.cost ?? TIER_COST[t.tier]) * (1 + known * 0.04));

/** What a house knows, as numbers the rest of the game reads. */
export function abilities(known) {
  const tier = (field) => { let n = 0; for (let k = 1; k <= 4; k++) if (known.has(`${field}${k}`)) n = k; return n; };
  const d = tier("drives"), a = tier("arms"), w = tier("wards"), o = tier("works"), l = tier("life"), g = tier("logic");
  return {
    tiers: { drives: d, arms: a, wards: w, works: o, life: l, logic: g },
    speed: [6, 9, 12, 16, 22][d],
    reach: [2, 3, 4, 6, 99][d],
    dodge: d >= 3 ? 8 : 0,
    damage: [4, 7, 11, 16, 24][a],
    pierce: a >= 4 ? 4 : 0,
    weaponName: ["Rail Slug", "Coherent Lamp", "Ion Lance", "Plasma Torrent", "Null Lance"][a],
    ward: [0, 2, 4, 6, 9][w],
    armour: [10, 16, 24, 34, 46][w],
    foodPer: 2 + (l >= 1 ? 1 : 0),
    industryPer: 2 + (o >= 1 ? 1 : 0) + (o >= 3 ? 1 : 0) + (o >= 4 ? 2 : 0),
    mining: o >= 3 ? 1.25 : 1,
    researchPer: 2 + (g >= 1 ? 1 : 0) + (g >= 3 ? 1 : 0) + (g >= 4 ? 1 : 0),
    room: 1 + (l >= 2 ? 0.3 : 0) + (l >= 4 ? 0.5 : 0),
    growth: l >= 3 ? 1.5 : 1,
    aim: 60 + (g >= 2 ? 10 : 0) + (g >= 3 ? 10 : 0),
    sight: 1 + (g >= 2 ? 2 : 0),
    shipCost: o >= 2 ? 0.85 : 1,
    hulls: HULLS.filter((h) => !h.needs || known.has(h.needs)).map((h) => h.id),
  };
}

/* ---- buildings */
export const BUILDINGS = [
  { id: "yard", name: "Shipyard", cost: 60, upkeep: 1, what: "Lets the colony build ships." },
  { id: "exchange", name: "Exchange", cost: 50, upkeep: 0, what: "+4 credits a day." },
  { id: "garrison", name: "Garrison", cost: 40, upkeep: 1, what: "+12 troops to hold the world." },
  { id: "battery", name: "Battery", cost: 80, upkeep: 1, what: "Planetary guns: 4 shots a round at your best weapon, and 120 to break." },
  { id: "vats", name: "Vat Farms", cost: 50, upkeep: 1, needs: "life1", what: "+3 food a day." },
  { id: "mill", name: "Mill", cost: 90, upkeep: 1, needs: "works1", what: "+50% industry." },
  { id: "archive", name: "Archive", cost: 90, upkeep: 1, needs: "logic1", what: "+50% research." },
  { id: "tower", name: "Ward Tower", cost: 100, upkeep: 1, needs: "wards1", what: "A planetary ward: takes twice your ward off every shot at the world." },
  { id: "dome", name: "Dome", cost: 80, upkeep: 1, needs: "life2", what: "+3 room for people." },
];
export const buildingById = (id) => BUILDINGS.find((b) => b.id === id);

/* ---- ships */
export const HULLS = [
  { id: "skiff", name: "Skiff", slots: 2, hp: 10, cost: 10, dodge: 22, size: 0.7 },
  { id: "frigate", name: "Frigate", slots: 3, hp: 24, cost: 22, dodge: 14, size: 1 },
  { id: "cruiser", name: "Cruiser", slots: 5, hp: 60, cost: 50, dodge: 7, size: 1.5, needs: "works1" },
  { id: "bastion", name: "Bastion", slots: 8, hp: 140, cost: 110, dodge: 3, size: 2.2, needs: "works2" },
  { id: "leviathan", name: "Leviathan", slots: 12, hp: 320, cost: 240, dodge: 0, size: 3.2, needs: "works4" },
];
export const hullById = (id) => HULLS.find((h) => h.id === id);
export const ROLES = {
  ark: { name: "Colony Ark", cost: 60, hp: 18, what: "Carries a million settlers to found a colony on a world your house can live on." },
  tender: { name: "Outpost Tender", cost: 26, hp: 12, what: "Claims a gas giant, an asteroid ring or any empty world: +2 industry and +1 credit a day, and reach." },
  barge: { name: "Troop Barge", cost: 24, hp: 16, what: "Ten troops, to take an enemy world once its guns are down." },
};
/** A design: a hull and what fills its slots. Each weapon is a gun; each armour slot adds armour; a ward takes one slot. */
export function shipStats(design, ab, house) {
  if (design.role) {
    const r = ROLES[design.role];
    return { hp: r.hp, ward: 0, guns: 0, damage: 0, cost: Math.round(r.cost * ab.shipCost), dodge: 8 + ab.dodge, aim: ab.aim, upkeep: 0.5, troops: design.role === "barge" ? Math.round(10 * house.troops) : 0 };
  }
  const h = hullById(design.hull), guns = design.guns ?? 0, armour = design.armour ?? 0, ward = design.ward ? 1 : 0;
  const hp = h.hp + armour * ab.armour;
  const cost = Math.round((h.cost + guns * (4 + ab.tiers.arms * 2) + armour * (3 + ab.tiers.wards) + ward * (6 + ab.tiers.wards * 3)) * ab.shipCost);
  return { hp, ward: ward ? ab.ward : 0, guns, damage: Math.round(ab.damage * house.attack), pierce: ab.pierce, cost, dodge: h.dodge + ab.dodge, aim: ab.aim, upkeep: h.slots / 4, troops: 0 };
}
export function slotsUsed(d) { return (d.guns ?? 0) + (d.armour ?? 0) + (d.ward ? 1 : 0); }

/** The designs every house starts with. */
export function startingDesigns() {
  return [
    { id: "d-scout", name: "Pathfinder", hull: "skiff", guns: 1, armour: 1, ward: false },
    { id: "d-frigate", name: "Picket", hull: "frigate", guns: 2, armour: 1, ward: false },
    { id: "d-ark", name: "Colony Ark", role: "ark" },
    { id: "d-tender", name: "Outpost Tender", role: "tender" },
    { id: "d-barge", name: "Troop Barge", role: "barge" },
  ];
}

export const FOCUS = { 1: "Food", 2: "Industry", 3: "Research", 4: "Balanced" };
export const STANDING = { none: "Not met", peace: "Peace", trade: "Trade pact", alliance: "Alliance", war: "War" };
