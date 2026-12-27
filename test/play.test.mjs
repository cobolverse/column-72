// Whole games, with no browser: every house played by the rules in ai.js, through END OF DAY
// with the real COBOL, until someone wins. They have to end, in a few hundred days, with
// battles fought and worlds taken; a save has to load back to the same game; and BATTLE has
// to be fair: the same seed, the same battle.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newGame, endDay, summary, coloniesOf } from "../app/game.js";
import { think } from "../app/ai.js";
import { freeze, thaw } from "../app/save.js";
import { HOUSES } from "../app/rules.js";
import { rules } from "./sources.mjs";

const play = (game, days) => { for (let d = 0; d < days && !game.over; d++) { endDay(game, think); think(game, game.houses[0]); } return game; };

test("games end, with battles and growth, for every house", () => {
  let battles = 0, captured = 0;
  for (const [i, h] of HOUSES.entries()) {
    const g = newGame({ seed: `test ${i}`, size: i % 2 ? "small" : "medium", rivals: 3, house: h.id }, rules());
    for (let d = 0; d < 500 && !g.over; d++) {
      const r = endDay(g, think); think(g, g.houses[0]);
      battles += r.battles.length; captured += r.news.filter((n) => n.kind === "captured").length;
      for (const x of g.houses) for (const c of coloniesOf(g, x)) if (!c.outpost) assert.ok(Number.isFinite(c.pop) && c.pop > 0, `${c.planet.name} has ${c.pop} people`);
    }
    assert.ok(g.over, `the game as ${h.id} did not end in 500 days`);
    const s = summary(g, g.houses.find((x) => x.id === g.over.winner));
    assert.ok(s.worlds >= 3, `the winner has ${s.worlds} worlds`);
  }
  assert.ok(battles > 50, `${battles} battles`);
  assert.ok(captured > 0, "no world was ever taken");
});

test("a saved game loads back to the same game", () => {
  const a = play(newGame({ seed: "save" }, rules()), 70), b = thaw(freeze(a), rules());
  play(a, 50); play(b, 50);
  assert.deepEqual(b.houses.map((h) => summary(b, h).score), a.houses.map((h) => summary(a, h).score));
});

test("the same seed is the same battle", () => {
  const { BATTLE } = rules(), L = BATTLE.L;
  const fight = () => {
    L.SEED = 4242; L.SHIP_COUNT = 10;
    for (let i = 0; i < 10; i++) { L.SHIP_SIDE[i] = 1 + (i % 2); L.SHIP_HP[i] = 30 + i * 3; L.SHIP_WARD[i] = i % 3; L.SHIP_GUNS[i] = 2; L.SHIP_DAMAGE[i] = 5 + (i % 4); L.SHIP_PIERCE[i] = 0; L.SHIP_AIM[i] = 65; L.SHIP_DODGE[i] = 10; }
    BATTLE.RUN();
    return [L.WINNER, L.SHOT_COUNT, ...[...L.SHIP_HP.slice(0, 10)]];
  };
  assert.deepEqual(fight(), fight());
});
