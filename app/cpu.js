// ECONOMY and BATTLE run on the CPU, as JavaScript that cobgl made from the COBOL. A half-typed
// loop may never end, and on the page that would freeze the game, so a new version is first run
// on a sample in a worker, and only takes over if it comes back.
import { compile } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";

/** What the game reads and writes in each program's LINKAGE SECTION. */
export const NEEDS = {
  ECONOMY: ["POP", "ROOM", "FOCUS", "MINERALS", "HAS_VATS", "HAS_MILL", "HAS_ARCHIVE", "HAS_EXCHANGE", "BUILDINGS_KEPT", "IS_YOURS", "FOOD_WANTED", "SHORTAGE",
    "FOOD_RATE", "INDUSTRY_RATE", "RESEARCH_RATE", "CREDIT_RATE", "GROWTH_RATE", "EATS", "FOOD_PER", "INDUSTRY_PER", "RESEARCH_PER", "MINING", "GROWTH_TECH",
    "FARMERS", "WORKERS", "SCIENTISTS", "FOOD_MADE", "FOOD_EATEN", "INDUSTRY", "RESEARCH", "CREDITS", "NEW_POP"],
  BATTLE: ["SEED", "SHIP_COUNT", "SHIP_SIDE", "SHIP_HP", "SHIP_WARD", "SHIP_GUNS", "SHIP_DAMAGE", "SHIP_PIERCE", "SHIP_AIM", "SHIP_DODGE", "SHOT_COUNT",
    "SHOT_ROUND", "SHOT_FROM", "SHOT_AT", "SHOT_HARM", "SHOT_OUTCOME", "WINNER", "ROUNDS_FOUGHT"],
};

/** A sample night and a sample battle, to try a new version on before the game uses it. */
export const TRIAL = `
  const E = programs.ECONOMY, B = programs.BATTLE;
  if (E) { Object.assign(E.L, { POP: 6.5, ROOM: 12, FOCUS: 4, MINERALS: 1, HAS_VATS: 1, HAS_MILL: 1, HAS_ARCHIVE: 1, HAS_EXCHANGE: 1, BUILDINGS_KEPT: 2, IS_YOURS: 1,
    FOOD_WANTED: 1, SHORTAGE: 0, FOOD_RATE: 1, INDUSTRY_RATE: 1, RESEARCH_RATE: 1, CREDIT_RATE: 1, GROWTH_RATE: 1, EATS: 1, FOOD_PER: 2, INDUSTRY_PER: 2, RESEARCH_PER: 2,
    MINING: 1, GROWTH_TECH: 1 }); E.RUN(); E.L.SHORTAGE = 0.5; E.RUN(); }
  if (B) { B.L.SEED = 7; B.L.SHIP_COUNT = 6;
    for (let i = 0; i < 6; i++) { B.L.SHIP_SIDE[i] = 1 + (i % 2); B.L.SHIP_HP[i] = 40; B.L.SHIP_WARD[i] = i % 3; B.L.SHIP_GUNS[i] = 3; B.L.SHIP_DAMAGE[i] = 6;
      B.L.SHIP_PIERCE[i] = 0; B.L.SHIP_AIM[i] = 60; B.L.SHIP_DODGE[i] = 10; } B.RUN(); }`;

export function compileRule(name, source) {
  const made = compile(source, { target: "js", file: name });
  const program = new Function(made.code)();
  for (const n of NEEDS[name] ?? []) if (!(n in program.L)) throw new Error(`The game needs ${n.replaceAll("_", "-")} in the LINKAGE SECTION of ${name}.`);
  return { ...program, dials: made.dials, code: made.code };
}

/** Compile a rule program, and make sure it gets to its GOBACK, in a worker. */
export async function checkedRule(name, source) {
  const made = compileRule(name, source);
  if (typeof Worker === "undefined") { new Function("programs", TRIAL)({ [name]: new Function(made.code)() }); return made; }
  // The clock starts once the worker is running: a busy machine can take seconds just to start one.
  const url = URL.createObjectURL(new Blob([`onmessage = ({ data }) => { postMessage({ started: true }); try { const programs = { ${name}: new Function(data)() }; ${TRIAL}; postMessage(""); } catch (e) { postMessage(e.message); } };`], { type: "text/javascript" }));
  const wrong = await new Promise((done) => {
    const w = new Worker(url), end = (m) => { clearTimeout(timer); w.terminate(); URL.revokeObjectURL(url); done(m); };
    const never = () => end(`${name} never gets to its GOBACK.`);
    let timer = setTimeout(never, 30000);
    w.onmessage = (e) => { if (e.data?.started) { clearTimeout(timer); timer = setTimeout(never, 3000); } else end(e.data); };
    w.onerror = (e) => end(e.message);
    w.postMessage(made.code);
  });
  if (wrong) throw new Error(wrong);
  return made;
}
