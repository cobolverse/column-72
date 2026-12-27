// From the game to what cob3d and the COBOL on the GPU read each frame. Nothing here draws: it
// fills tables. Every star, world, ship and station goes into CAST, a run of rows for each shape;
// everything that is only light goes into the GLOW- tables; the camera and the lights go to
// cob3d's SCENE, and the light of space to every picture program.
//
// Two places to look at: the galaxy, where the stars are lights and the fleets small ships on
// the lanes, and a system, where the star is a ball of fire and its worlds turn round it.
import { KIND, shapeTables, kindOfShip } from "./models.js";
import { STARS, CLIMATES } from "./rules.js";
import { houseOf, starOf } from "./game.js";

export const SHAPES = shapeTables();
export const ACTORS = 512, GLOWS = 2048;

// How many of each shape can be on the stage at once: each draw is one shape, for that many.
const CAPS = {
  [KIND.BALL]: 20, [KIND.SKIFF]: 40, [KIND.FRIGATE]: 48, [KIND.CRUISER]: 40, [KIND.BASTION]: 28, [KIND.LEVIATHAN]: 14, [KIND.ARK]: 14, [KIND.TENDER]: 12,
  [KIND.BARGE]: 16, [KIND.BATTERY]: 10, [KIND.STATION]: 12, [KIND.SHARD]: 64, [KIND.PEBBLE]: 160,
};
export const BLOCKS = {};
{
  let first = 0;
  for (const [kind, cap] of Object.entries(CAPS)) { BLOCKS[kind] = { first, cap, count: SHAPES.info[kind].count }; first += cap; }
  if (first > ACTORS) throw new Error(`${first} actors is more than CAST has rows for`);
}

const places = new Float32Array(ACTORS * 4), turns = new Float32Array(ACTORS * 4), paints = new Float32Array(ACTORS * 4), mores = new Float32Array(ACTORS * 4);
const gPlaces = new Float32Array(GLOWS * 4), gWays = new Float32Array(GLOWS * 4), gInks = new Float32Array(GLOWS * 4), gKinds = new Float32Array(GLOWS * 4);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

/** A quaternion: turned by yaw about y, then pitch about x, then roll about z. */
export function quat(yaw = 0, pitch = 0, roll = 0) {
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2), cr = Math.cos(roll / 2), sr = Math.sin(roll / 2);
  return [cy * sp * cr + sy * cp * sr, sy * cp * cr - cy * sp * sr, cy * cp * sr - sy * sp * cr, cy * cp * cr + sy * sp * sr];
}
/** The yaw that points a ship (whose nose is -z) along a way in the plane. */
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

/* ---- where things are */
export const SYSTEM = { first: 9, gap: 6.5 };
export function starRadius(star) { return 2.4 * STARS[star.kind].size; }
export function orbitOf(star, p) { return starRadius(star) + SYSTEM.first + p.orbit * SYSTEM.gap; }
export function worldSize(p) { return CLIMATES[p.climate].code === 10 ? 1.7 + p.size * 0.22 : 0.5 + p.size * 0.24; }
/** Where a world is in its system at this moment: it turns round its star, slowly, as time goes by. */
export function worldAt(star, p, clock, day = 0) {
  const r = orbitOf(star, p), a = p.seed * TAU + (day * 0.04 + clock * 0.004) * (12 / r) ** 1.5;
  return [Math.cos(a) * r, Math.sin(a * 0.7 + p.seed * 9) * r * 0.03, Math.sin(a) * r];
}
/** Where a fleet is in the galaxy: at its star, or partway along its lane. */
export function fleetAt(state, f, clock = 0, slot = 0) {
  if (f.star !== null) {
    const s = starOf(state, f.star), a = slot * 1.9 + 0.6 + clock * 0.05;
    return { at: [s.x + Math.cos(a) * 2.4, s.y + 0.9, s.z + Math.sin(a) * 2.4], yaw: yawTo(-Math.sin(a), Math.cos(a)), moving: false };
  }
  const a = starOf(state, f.lane.from), b = starOf(state, f.lane.to), t = clamp(f.progress / f.lane.long, 0, 1);
  return { at: [lerp(a.x, b.x, t), lerp(a.y, b.y, t) + 0.9, lerp(a.z, b.z, t)], yaw: yawTo(b.x - a.x, b.z - a.z), moving: true };
}

/** The renderer: keeps what only the picture needs, and fills the tables. */
export function createRender() {
  const cam = { view: new Float32Array(16), eye: [0, 0, 0], look: [0, 0, 0] };
  let dust = null, dustFor = null;

  function makeDust(state) {
    // The galaxy's own dust: soft clouds along the arms, and the warm bulge at the middle.
    const out = [], g = state.galaxy;
    let s = 99;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const R = Math.max(...g.stars.map((st) => Math.hypot(st.x, st.z))) * 1.08;
    for (let i = 0; i < 520; i++) {
      const arm = i % 2, t = Math.sqrt(rnd()), a = arm * Math.PI + t * 4.2 + (rnd() - 0.5) * 0.9 * (1.1 - t), r = R * (0.08 + 0.92 * t) * (0.85 + rnd() * 0.3);
      const warm = Math.max(0, 1 - t * 1.6);
      const ink = rnd() < 0.18 ? [0.75, 0.32, 0.55] : [lerp(0.22, 0.95, warm), lerp(0.38, 0.72, warm), lerp(0.85, 0.45, warm)];
      out.push({ at: [Math.cos(a) * r, (rnd() - 0.5) * 4, Math.sin(a) * r], size: 10 + rnd() * 18 * (1.2 - t * 0.5), ink, power: 0.011 + rnd() * 0.016 + warm * 0.018 });
    }
    for (let i = 0; i < 14; i++) out.push({ at: [(rnd() - 0.5) * 18, (rnd() - 0.5) * 3, (rnd() - 0.5) * 18], size: 26 + rnd() * 20, ink: [1, 0.78, 0.5], power: 0.022 });
    return out;
  }

  /** Every table and value for one frame. */
  function frame(v, engine, { dt = 1 / 60, aspect = 16 / 9 } = {}) {
    const { state, ui } = v, clock = v.clock, you = state.houses[0];
    places.fill(0); turns.fill(0); paints.fill(0); mores.fill(0); gKinds.fill(0);
    const used = {};
    const put = (kind, at, { q = [0, 0, 0, 1], size = 1, tint = [1, 1, 1], flash = 0, glow = 0, own = 0 } = {}) => {
      const b = BLOCKS[kind];
      if (!b) return;
      const n = used[kind] ?? 0;
      if (n >= b.cap) return;
      used[kind] = n + 1;
      const i = (b.first + n) * 4;
      places[i] = at[0]; places[i + 1] = at[1]; places[i + 2] = at[2]; places[i + 3] = size;
      turns[i] = q[0]; turns[i + 1] = q[1]; turns[i + 2] = q[2]; turns[i + 3] = q[3];
      paints[i] = tint[0]; paints[i + 1] = tint[1]; paints[i + 2] = tint[2]; paints[i + 3] = flash;
      mores[i] = kind; mores[i + 1] = glow; mores[i + 2] = clock; mores[i + 3] = own;
    };
    let g = 0;
    const glow = (kind, at, size, ink, power, { way = null, long = 0, life = 0, own = 0 } = {}) => {
      if (g >= GLOWS || power <= 0) return;
      const i = g * 4;
      gPlaces[i] = at[0]; gPlaces[i + 1] = at[1]; gPlaces[i + 2] = at[2]; gPlaces[i + 3] = size;
      if (way) { const l = Math.hypot(...way) || 1; gWays[i] = way[0] / l; gWays[i + 1] = way[1] / l; gWays[i + 2] = way[2] / l; gWays[i + 3] = long; }
      else { gWays[i] = 0; gWays[i + 1] = 0; gWays[i + 2] = 0; gWays[i + 3] = 0; }
      gInks[i] = ink[0]; gInks[i + 1] = ink[1]; gInks[i + 2] = ink[2]; gInks[i + 3] = power;
      gKinds[i] = kind; gKinds[i + 1] = life; gKinds[i + 2] = own; gKinds[i + 3] = 0;
      g++;
    };
    const line = (a, b, width, ink, power, opts = {}) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
      if (l < 0.01) return;
      glow(opts.kind ?? 8, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], width, ink, power, { way: d, long: l / 2, life: opts.life ?? 0, own: opts.own ?? 0 });
    };
    let lights = [], starTint = [1, 1, 1], inSystem = 0, flash = v.flash ?? 0, hurt = 0;

    if (ui.mode === "galaxy") {
      if (dustFor !== state.galaxy) { dust = makeDust(state); dustFor = state.galaxy; }
      for (const d of dust) glow(10, d.at, d.size, d.ink, d.power * (v.dust ?? 1));
      const owner = (star) => { const c = star.planets.find((p) => p.colony && !p.colony.outpost) ?? star.planets.find((p) => p.colony); return c ? houseOf(state, c.colony.house) : null; };
      // Lanes first, so the stars sit on them.
      const reach = new Set(state.galaxy.stars.filter((s) => v.reachable?.(s.id)).map((s) => s.id));
      for (const l of state.galaxy.lanes) {
        const a = starOf(state, l.a), b = starOf(state, l.b), d = [b.x - a.x, b.y - a.y, b.z - a.z], len = Math.hypot(...d), k = 1.6 / len;
        const p = [a.x + d[0] * k, a.y + d[1] * k, a.z + d[2] * k], q = [b.x - d[0] * k, b.y - d[1] * k, b.z - d[2] * k];
        const oa = owner(a), ob = owner(b), same = oa && oa === ob && (you.explored.has(a.id) && you.explored.has(b.id));
        const ink = same ? oa.house.colour.map((c) => c * 0.6 + 0.15) : [0.32, 0.45, 0.75];
        const lit = reach.has(l.a) && reach.has(l.b) ? 0.55 : 0.22;
        line(p, q, 0.28, ink, same ? 0.75 : lit);
      }
      // A route the page is showing: dashes that run toward where the fleet will go.
      if (v.route?.length > 1) for (let i = 0; i + 1 < v.route.length; i++) {
        const a = starOf(state, v.route[i]), b = starOf(state, v.route[i + 1]);
        line([a.x, a.y + 0.05, a.z], [b.x, b.y + 0.05, b.z], 0.55, v.routeOk === false ? [1, 0.3, 0.25] : [1, 0.85, 0.45], 1.4, { own: 1, life: clock * 1.2 });
      }
      for (const s of state.galaxy.stars) {
        const info = STARS[s.kind], known = you.explored.has(s.id), o = known ? owner(s) : null;
        glow(11, [s.x, s.y, s.z], 4.2 * info.size, info.colour, known ? 1.6 : 0.75, { own: s.id * 0.37 });
        glow(10, [s.x, s.y, s.z], 8 * info.size, info.colour, known ? 0.1 : 0.04);
        if (o) {
          glow(7, [s.x, s.y, s.z], 3.4, o.house.colour, 0.85, { own: s.id * 0.1, life: clock * 0.15 });
          glow(10, [s.x, s.y - 1, s.z], 18, o.house.colour, 0.05);
        }
      }
      if (ui.hover !== null && ui.hover !== undefined) { const s = starOf(state, ui.hover); glow(7, [s.x, s.y, s.z], 4.4, [0.8, 0.9, 1], 0.6, { life: clock * 0.3 }); }
      if (ui.focus !== null) { const s = starOf(state, ui.focus); glow(7, [s.x, s.y, s.z], 5.2 + Math.sin(clock * 3) * 0.2, [1, 0.95, 0.8], 1.6, { life: clock * 0.5 }); }
      // Fleets: each one is its biggest ship, in its house's colour.
      const slots = new Map();
      for (const f of state.fleets) {
        if (!f.ships.length) continue;
        const h = houseOf(state, f.house), mine = h === you;
        const where = f.star ?? f.lane.to;
        if (!mine && !you.seen.has(where) && !(f.star === null && you.seen.has(f.lane.from))) continue;
        const key = f.star ?? `l${f.id}`, slot = slots.get(key) ?? 0; slots.set(key, slot + 1);
        const p = fleetAt(state, f, clock, slot), lead = f.ships.slice().sort((a, b) => b.max - a.max)[0];
        const size = 0.42 + Math.min(0.35, f.ships.length * 0.03);
        put(kindOfShip(lead), p.at, { q: quat(p.yaw, 0, Math.sin(clock * 1.3 + slot) * 0.08), size, tint: h.house.colour, glow: mine && ui.fleet === f.id ? 1.2 : 0.2, own: slot * 0.3 });
        glow(7, [p.at[0], p.at[1] - 0.3, p.at[2]], 1.5, h.house.colour, ui.fleet === f.id ? 1.6 : 0.5, { life: clock * 0.6 });
        if (p.moving) { const back = [Math.sin(p.yaw), 0, Math.cos(p.yaw)]; glow(6, [p.at[0] + back[0] * 0.9 * size, p.at[1], p.at[2] + back[2] * 0.9 * size], 0.22, [0.5, 0.75, 1], 1.4, { way: back, long: 0.6 }); }
      }
      lights = [
        { kind: "sun", at: [0.35, 0.9, 0.25], tint: [1, 0.95, 0.9], power: 1.6 },
        { kind: "sun", at: [-0.4, -0.3, -0.6], tint: [0.3, 0.4, 0.7], power: 0.4 },
      ];
    } else {
      inSystem = 1;
      const star = starOf(state, ui.focus), info = STARS[star.kind], R = starRadius(star);
      starTint = info.colour;
      put(KIND.BALL, [0, 0, 0], { q: quat(clock * 0.02, 0.2, 0), size: R, tint: info.colour, flash: 20, own: star.id * 0.137 % 1 });
      glow(1, [0, 0, 0], R * 2.6, info.colour, 0.9);
      glow(10, [0, 0, 0], R * 7, info.colour, 0.16);
      glow(4, [0, 0, 0], R * 4.5, info.colour.map((c) => c * 0.7 + 0.3), 0.35, { own: 0.1 });
      const known = you.explored.has(star.id);
      for (const p of known ? star.planets : []) {
        const r = orbitOf(star, p);
        // The orbit: a dotted ring.
        const n = 72;
        for (let k = 0; k < n; k += 2) {
          const a0 = (k / n) * TAU, a1 = ((k + 1) / n) * TAU;
          line([Math.cos(a0) * r, 0, Math.sin(a0) * r], [Math.cos(a1) * r, 0, Math.sin(a1) * r], 0.07, p.colony ? houseOf(state, p.colony.house).house.colour : [0.4, 0.55, 0.8], p.colony ? 0.22 : 0.1);
        }
        if (CLIMATES[p.climate].code === 11) {
          // An asteroid ring: rocks round the orbit.
          const rocks = 64;
          for (let k = 0; k < rocks; k++) {
            const t = p.seed * 1000 + k * 7.13, a = (k / rocks) * TAU + clock * 0.003 * (12 / r), dr = Math.sin(t) * 1.4, y = Math.sin(t * 1.7) * 0.35;
            put(KIND.PEBBLE, [Math.cos(a) * (r + dr), y, Math.sin(a) * (r + dr)], { q: quat(t, t * 0.5 + clock * 0.2, t * 0.3), size: 0.18 + (Math.sin(t * 3.1) * 0.5 + 0.5) * 0.32, tint: [0.6, 0.5, 0.4] });
          }
          if (p.colony) put(KIND.STATION, worldAt(star, p, clock, state.day), { q: quat(clock * 0.2, 0.3, 0), size: 0.6, tint: houseOf(state, p.colony.house).house.colour, own: 0.5 });
          continue;
        }
        const at = worldAt(star, p, clock, state.day), size = worldSize(p), c = p.colony;
        const lights_ = c && !c.outpost ? clamp(c.pop / 4, 0.3, 6) : 0;
        put(KIND.BALL, at, { q: quat(clock * p.spin, 0, p.tilt), size, tint: c ? houseOf(state, c.house).house.colour : [1, 1, 1], flash: CLIMATES[p.climate].code, glow: lights_, own: p.seed });
        if (c) {
          const h = houseOf(state, c.house);
          glow(7, at, size * 1.6, h.house.colour, ui.planet === p.id ? 0.9 : 0.07, { life: clock * 0.2, own: p.seed });
          if (c.buildings.has("yard")) { const a = clock * 0.25 + p.seed * 9; put(KIND.STATION, [at[0] + Math.cos(a) * size * 2, at[1] + size * 0.4, at[2] + Math.sin(a) * size * 2], { q: quat(clock * 0.3, 0.35, 0), size: 0.32, tint: h.house.colour, own: 0.5 }); }
          if (c.buildings.has("battery") && !v.battle) { const a = -clock * 0.3 + p.seed * 5; put(KIND.BATTERY, [at[0] + Math.cos(a) * size * 1.6, at[1] - size * 0.3, at[2] + Math.sin(a) * size * 1.6], { q: quat(-a, 0, 0), size: 0.25, tint: h.house.colour }); }
        } else if (ui.planet === p.id) glow(7, at, size * 1.6, [0.9, 0.95, 1], 1.0, { life: clock * 0.4 });
      }
      if (v.battle) v.battle.draw({ put, glow, line, clock }, v);
      else {
        // Fleets here, by house, each in its own wedge of space round the star.
        const here = state.fleets.filter((f) => f.star === star.id && f.ships.length && (f.house === you.id || you.seen.has(star.id)));
        const houses = [...new Set(here.map((f) => f.house))];
        const outer = (star.planets.length ? orbitOf(star, star.planets.reduce((a, b) => (a.orbit > b.orbit ? a : b))) : R + 8) + 7;
        houses.forEach((id, hi) => {
          const h = houseOf(state, id), ships = here.filter((f) => f.house === id).flatMap((f) => f.ships.map((s) => [f, s]));
          const base = (hi / Math.max(1, houses.length)) * TAU + 0.8, centre = [Math.cos(base) * outer, 2.5, Math.sin(base) * outer];
          const face = yawTo(-centre[0], -centre[2]);
          ships.slice(0, 60).forEach(([f, s], k) => {
            const row = Math.floor(Math.sqrt(k)), col = k - row * row - row;
            const side = [Math.cos(face), 0, -Math.sin(face)], back = [Math.sin(face), 0, Math.cos(face)];
            const sp = 3.2;
            const at = [centre[0] + side[0] * col * sp + back[0] * row * sp * 1.1, centre[1] + Math.sin(clock * 0.7 + k) * 0.25 - row * 0.4, centre[2] + side[2] * col * sp + back[2] * row * sp * 1.1];
            put(kindOfShip(s), at, { q: quat(face, 0, Math.sin(clock * 0.5 + k) * 0.05), size: 0.6, tint: h.house.colour, glow: ui.fleet === f.id ? 0.9 : 0.1, own: k * 0.13 });
            glow(6, [at[0] + back[0] * 1.4, at[1], at[2] + back[2] * 1.4], 0.18, [0.5, 0.75, 1], 0.7, { way: back, long: 0.45 });
          });
        });
      }
      lights = [
        { kind: "point", at: [0, 0, 0], tint: info.colour.map((c) => c * 0.7 + 0.3), power: 520 * info.size, reach: 2000 },
        { kind: "sun", at: [cam.eye[0], cam.eye[1] + 30, cam.eye[2]].map((x, i, a) => x / (Math.hypot(...a) || 1)), tint: [0.35, 0.45, 0.7], power: 0.25 },
      ];
      if (v.battle) { const b = v.battle.light(); if (b) lights.push(b); flash = Math.max(flash, v.battle.flash ?? 0); hurt = v.battle.hurt ?? 0; }
    }
    engine.setLights(lights);

    /* ---- the camera, through cob3d's SCENE */
    const c = ui.cam;
    engine.camera({ lookAt: c.target, distance: c.dist, yaw: c.yaw, pitch: c.pitch, fov: c.fov ?? 45, drift: 0, near: Math.max(0.2, c.dist * 0.01), far: 6000, now: true });
    const values = engine.values(clock + 0.0001);
    cam.view.set(values.VIEW);
    const yr = c.yaw * Math.PI / 180, pr = c.pitch * Math.PI / 180;
    const d = [Math.sin(yr) * Math.cos(pr), Math.sin(pr), Math.cos(yr) * Math.cos(pr)];
    cam.eye = [c.target[0] + d[0] * c.dist, c.target[1] + d[1] * c.dist, c.target[2] + d[2] * c.dist];
    const ah = [-d[0], -d[1], -d[2]], sl = Math.hypot(ah[2], ah[0]) || 1, side = [-ah[2] / sl, 0, ah[0] / sl];
    const over = [side[1] * ah[2] - side[2] * ah[1], side[2] * ah[0] - side[0] * ah[2], side[0] * ah[1] - side[1] * ah[0]];
    return {
      ...values,
      "ACTOR-PLACES": places, "ACTOR-TURNS": turns, "ACTOR-PAINTS": paints, "ACTOR-MORES": mores,
      "GLOW-PLACES": gPlaces, "GLOW-WAYS": gWays, "GLOW-INKS": gInks, "GLOW-KINDS": gKinds,
      "SIDE-X": side[0], "SIDE-Y": side[1], "SIDE-Z": side[2], "OVER-X": over[0], "OVER-Y": over[1], "OVER-Z": over[2],
      "AHEAD-X": ah[0], "AHEAD-Y": ah[1], "AHEAD-Z": ah[2], "VIEW-SPREAD": 2 * Math.tan((c.fov ?? 45) * Math.PI / 360), "VIEW-ASPECT": aspect, "VIEW-ROLL": 0,
      "SKY-R": 0.035, "SKY-G": 0.04, "SKY-B": 0.07, "GROUND-R": 0.012, "GROUND-G": 0.01, "GROUND-B": 0.018,
      "RIM-R": 0.12, "RIM-G": 0.16, "RIM-B": 0.28, "STAR-R": starTint[0], "STAR-G": starTint[1], "STAR-B": starTint[2],
      CLOCK: clock, "IN-SYSTEM": inSystem, HURT: hurt, FLASH: flash, FADE: v.fade ?? 1,
    };
  }

  /** Where a point is on the screen, as fractions from the top left, or null if behind the eye. */
  function project(x, y, z) {
    const m = cam.view;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw < 0.1) return null;
    return { x: (cx / cw) * 0.5 + 0.5, y: 0.5 - (cy / cw) * 0.5, depth: cw };
  }

  return { frame, project, cam };
}
