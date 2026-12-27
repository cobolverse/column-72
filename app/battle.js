// A battle, played back. BATTLE.cbl has already fought it: this file only reads its log, shot by
// shot, and puts each one in space and time, so that the fight can be watched in the system
// where it happened, from any side, as slowly or as fast as you like.
import { KIND, kindOfShip } from "./models.js";
import { houseOf, starOf, planetOf } from "./game.js";
import { quat, yawTo, worldAt, orbitOf, worldSize, starRadius } from "./render.js";

const INTRO = 1.6, ROUND = 2.6, OUTRO = 2.5;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** What a gun looks like, from how hard it hits. */
function weaponLook(damage) {
  if (damage >= 24) return { kind: "beam", ink: [0.8, 0.45, 1], width: 0.42 };
  if (damage >= 16) return { kind: "ball", ink: [0.45, 1, 0.55], width: 0.7 };
  if (damage >= 11) return { kind: "beam", ink: [0.35, 0.85, 1], width: 0.34 };
  if (damage >= 7) return { kind: "beam", ink: [1, 0.35, 0.25], width: 0.28 };
  return { kind: "slug", ink: [1, 0.85, 0.5], width: 0.16 };
}

export function createBattle(state, fought) {
  const star = starOf(state, fought.star), houses = fought.houses.map((id) => houseOf(state, id));
  const outer = (star.planets.length ? Math.max(...star.planets.map((p) => orbitOf(star, p))) : starRadius(star) + 10);
  // The two lines face each other across the system, a little above its plane.
  const across = state.rng ? (fought.day * 0.7) % (Math.PI * 2) : 0;
  const centre = [Math.cos(across) * (outer * 0.6 + 22), 4, Math.sin(across) * (outer * 0.6 + 22)];
  const axis = [Math.cos(across), 0, Math.sin(across)];
  const counts = [0, 0];
  const ships = fought.ships.map((s, i) => {
    const side = s.side - 1, n = counts[side]++;
    const look = weaponLook(s.guns ? fought.shots.find((x) => x.from === i)?.harm ? s.damage ?? 7 : 7 : 0);
    const kind = kindOfShip(s);
    let at;
    if (s.planet) {
      const p = planetOf(state, s.planet);
      const w = worldAt(star, p, 0, fought.day), r = worldSize(p) * 1.8;
      at = [w[0] + r, w[1] + r * 0.4, w[2]];
    } else {
      const row = Math.floor(Math.sqrt(n)), col = n - row * row - row, dir = side ? 1 : -1;
      const dist = 17 + row * 3.6;
      const sideways = [-axis[2], 0, axis[0]];
      at = [centre[0] + axis[0] * dir * dist + sideways[0] * col * 3.6, centre[1] + ((n * 7) % 5 - 2) * 0.9 - row * 0.5, centre[2] + axis[2] * dir * dist + sideways[2] * col * 3.6];
    }
    return { ...s, i, sideNo: side, kind, at, look: weaponLook(0), house: houses[side], dies: Infinity, hitAt: -9, size: s.planet ? 0.42 : 0.7 };
  });
  // Weapons, by what the BATTLE log says each one did, or by the house's damage if it never hit.
  for (const s of ships) {
    const shots = fought.shots.filter((x) => x.from === s.i && x.harm > 0);
    const most = shots.reduce((m, x) => Math.max(m, x.harm), 0);
    s.look = weaponLook(Math.max(most, s.guns ? 4 : 0));
  }
  // When each shot is fired, and when it lands.
  const rounds = new Map();
  for (const sh of fought.shots) { if (!rounds.has(sh.round)) rounds.set(sh.round, []); rounds.get(sh.round).push(sh); }
  const timeline = [];
  for (const [r, list] of rounds) list.forEach((sh, k) => {
    const from = ships[sh.from], to = ships[sh.at];
    if (!from || !to) return;
    const fire = INTRO + (r - 1) * ROUND + (k / list.length) * ROUND * 0.82 + ((k * 0.37) % 0.2);
    const far = Math.hypot(to.at[0] - from.at[0], to.at[1] - from.at[1], to.at[2] - from.at[2]);
    const land = fire + (from.look.kind === "beam" ? 0.05 : far / (from.look.kind === "ball" ? 38 : 70));
    timeline.push({ ...sh, fire, land, from, to });
    if (sh.outcome === 3) to.dies = Math.min(to.dies, land + 0.05);
  });
  const duration = INTRO + Math.max(1, fought.rounds) * ROUND + OUTRO;
  let t = 0, flash = 0, lastBoom = null;

  const posOf = (s, time) => {
    // Lines close a little as the fight goes on, and every ship weaves.
    if (s.planet) return s.at;
    const push = clamp(time / duration, 0, 1) * 7 * (s.sideNo ? -1 : 1), w = Math.sin(time * 0.9 + s.i * 1.7) * 0.6;
    return [s.at[0] + axis[0] * push, s.at[1] + Math.sin(time * 0.7 + s.i) * 0.4, s.at[2] + axis[2] * push + w * 0.3];
  };

  const api = {
    fought, ships, duration, star, houses, centre, axis,
    get t() { return t; },
    get done() { return t >= duration; },
    get flash() { return flash; },
    get hurt() { return 0; },
    seek(to) { t = clamp(to, 0, duration); },
    step(dt) {
      const before = t;
      t = Math.min(duration, t + dt);
      flash = Math.max(0, flash - dt * 2.5);
      const heard = [];
      for (const e of timeline) {
        if (e.fire > before && e.fire <= t) heard.push({ what: "fire", look: e.from.look.kind, side: e.from.sideNo });
        if (e.land > before && e.land <= t) {
          if (e.outcome === 3) { heard.push({ what: "boom", big: e.to.max > 100 }); lastBoom = { at: posOf(e.to, e.land), time: e.land, big: e.to.max > 100 }; if (e.to.max > 100) flash = Math.max(flash, 0.25); }
          else if (e.outcome === 2) heard.push({ what: "ward" });
          else if (e.outcome === 1) heard.push({ what: "hit" });
        }
      }
      return heard;
    },
    /** Who is still up, on each side, at this moment. */
    standing() {
      const up = [0, 0];
      for (const s of ships) if (t < s.dies && !(s.planet && s.left <= 0 && t > s.dies)) up[s.sideNo]++;
      return up;
    },
    light() {
      if (!lastBoom) return null;
      const age = t - lastBoom.time;
      if (age < 0 || age > 1.5) return null;
      return { kind: "point", at: lastBoom.at, tint: [1, 0.6, 0.3], power: (lastBoom.big ? 900 : 300) * Math.exp(-age * 4), reach: 80 };
    },
    draw({ put, glow, line }) {
      for (const s of ships) {
        const p = posOf(s, t), alive = t < s.dies;
        const enemy = ships.find((o) => o.sideNo !== s.sideNo && t < o.dies) ?? ships.find((o) => o.sideNo !== s.sideNo);
        const face = enemy ? yawTo(enemy.at[0] - p[0], enemy.at[2] - p[2]) : 0;
        if (alive) {
          const hit = timeline.filter((e) => e.to === s && e.land <= t && t - e.land < 0.3 && e.harm > 0).length ? 0.5 : 0;
          put(s.kind, p, { q: quat(face, 0, Math.sin(t * 0.8 + s.i) * 0.12), size: s.size * (s.kind === KIND.LEVIATHAN ? 1 : 1), tint: s.house.house.colour, flash: hit, glow: 0.3, own: s.i * 0.11 });
          if (!s.planet) { const back = [Math.sin(face), 0, Math.cos(face)]; glow(6, [p[0] + back[0] * 1.6 * s.size, p[1], p[2] + back[2] * 1.6 * s.size], 0.22, [0.5, 0.75, 1], 1.1, { way: back, long: 0.6 }); }
        } else {
          // A wreck: a flash, a ring, and pieces flying out, for a few seconds.
          const age = t - s.dies;
          if (age < 3) {
            if (age < 0.6) glow(1, p, (s.max > 100 ? 6 : 3.2) * (0.5 + age), [1, 0.7, 0.4], 2.2 * (1 - age / 0.6));
            if (age < 1.2) glow(3, p, s.max > 100 ? 14 : 7, [1, 0.6, 0.35], 1.4, { life: age / 1.2 });
            for (let k = 0; k < 5; k++) {
              const a = s.i * 2.1 + k * 1.3, up = Math.sin(a * 2.3) * 0.6, sp = 3 + (k % 3);
              const at = [p[0] + Math.cos(a) * sp * age, p[1] + up * sp * age, p[2] + Math.sin(a) * sp * age];
              put(KIND.SHARD, at, { q: quat(a + age * 3, age * 4, k), size: 0.5 * s.size * (1 - age / 3), tint: s.house.house.colour, flash: Math.max(0, 0.6 - age) });
              if (age < 1.5) glow(1, at, 0.4, [1, 0.6, 0.3], 1.2 * (1 - age / 1.5));
            }
          }
        }
      }
      for (const e of timeline) {
        if (t < e.fire || t > e.land + 0.6) continue;
        const a = posOf(e.from, e.fire), b = posOf(e.to, e.land), look = e.from.look;
        // A miss goes past.
        const miss = e.outcome === 0, end = miss ? [b[0] + (b[0] - a[0]) * 0.25 + Math.sin(e.fire * 9) * 3, b[1] + Math.cos(e.fire * 7) * 2, b[2] + (b[2] - a[2]) * 0.25] : b;
        if (look.kind === "beam") {
          const life = clamp((t - e.fire) / 0.3, 0, 1);
          if (t < e.fire + 0.3) line(a, end, look.width, look.ink, 2.6, { kind: 9, life });
        } else if (t < e.land) {
          const k = clamp((t - e.fire) / (e.land - e.fire), 0, 1), at = [a[0] + (end[0] - a[0]) * k, a[1] + (end[1] - a[1]) * k, a[2] + (end[2] - a[2]) * k];
          if (look.kind === "ball") glow(5, at, look.width, look.ink, 2.4);
          else glow(2, at, look.width, look.ink, 5, { way: [end[0] - a[0], end[1] - a[1], end[2] - a[2]], long: 1.6 });
        }
        if (t >= e.land && t < e.land + 0.6) {
          const age = (t - e.land) / 0.6;
          if (e.outcome === 2) glow(3, b, 2.6 * e.to.size + 1, [0.4, 0.75, 1], 2.2, { life: age });
          else if (e.outcome === 1) glow(1, b, 1.4, [1, 0.75, 0.4], 3 * (1 - age));
        }
      }
    },
  };
  return api;
}

/** A side-on view of the two lines, which run out from the star, so that the star is off to one side. */
export function battleYaw(b) {
  const c = b.centre, l = Math.hypot(c[0], c[2]) || 1;
  return Math.atan2(-c[2] / l + c[0] / l * 0.35, c[0] / l + c[2] / l * 0.35) * 180 / Math.PI;
}
