// The COBOL that is Column 72, in the order of its tabs, and the passes that draw a frame.
// `cpu` programs run on the CPU and keep the rules; the rest run on the graphics card. cob3d's
// own SCENE (the camera and the lights) and its LIGHTING (which PLANET and HULL COPY) are in
// vendor/cob3d.
import { KIND } from "./models.js";
import { shapesBook, card } from "./books.js";
import { BLOCKS, SHAPES } from "./render.js";

export const PROGRAMS = [
  { name: "ECONOMY", cpu: true, what: "END OF DAY for every colony, of every house: who farms, works and studies, what that makes, and how the people grow. The same rules for everyone, unless you give yourself YOUR-EDGE." },
  { name: "BATTLE", cpu: true, what: "Every battle, round by round and shot by shot. The page plays its log back in 3D." },
  { name: "PLANET", what: "Every world and every star, worked out pixel by pixel: seas, continents, ice, dunes, lava, the bands of gas giants, city lights at night." },
  { name: "HULL", what: "Paints every ship and station by what its surface is made of, in its house's colour, lit by the star." },
  { name: "NEBULA", what: "What is behind everything: far stars, and dust lit in two colours." },
  { name: "FLARE", what: "Everything that is only light: stars on the map, lanes, beams, engine fire, explosions." },
  { name: "FINISH", what: "The film: glow, the roll-off of bright light, the lens, the grain." },
];
// The other programs on the GPU. They are COBOL too, in cobol/, but have no tab.
export const QUIET = ["CRAFT", "GLOWS", "BRIGHT", "BLUR"];
export const BOOKS = ["SPACE", "LOOK", "CAST", "HANDED", "SPARKLE", "NOISE", "NOISEWS"];

const fromBook = (picture) => card([
  "* FROM: written by the page for each run, the picture it reads.",
  `01 ${picture}.`, "   05 FROM-ROW OCCURS 4096 TIMES.", "      10 FROM-DOT OCCURS 4096 TIMES.",
  "         15 FROM-R           COMP-1.", "         15 FROM-G           COMP-1.", "         15 FROM-B           COMP-1.",
]);
const wayBook = (picture, x, y) => fromBook(picture).replace("* FROM:", "* WAY:") + card([`78 WAY-X                    VALUE ${x}.`, `78 WAY-Y                    VALUE ${y}.`]);

/** Every pass, in order, from the programs' sources: the dark, the worlds, the ships, the light, then the film. */
export function passes(from, { post = true } = {}) {
  const to = post ? "PLATE" : "SCREEN", SHAPE = shapesBook(SHAPES.rows, SHAPES.kinds);
  const list = [{ name: "NEBULA", pixel: from.NEBULA, file: "NEBULA", to }];
  const ball = BLOCKS[KIND.BALL];
  list.push({ name: "WORLDS", vertex: from.CRAFT, vertexFile: "CRAFT", pixel: from.PLANET, file: "PLANET", books: { SHAPES: SHAPE }, to, depth: true, cull: "back",
    count: ball.count, instances: ball.cap, values: { "FIRST-ACTOR": ball.first, "SHAPE-NO": KIND.BALL } });
  for (const [kind, b] of Object.entries(BLOCKS)) {
    if (+kind === KIND.BALL) continue;
    list.push({ name: `CRAFT ${kind}`, vertex: from.CRAFT, vertexFile: "CRAFT", pixel: from.HULL, file: "HULL", books: { SHAPES: SHAPE }, to, depth: true, cull: "back",
      count: b.count, instances: b.cap, values: { "FIRST-ACTOR": b.first, "SHAPE-NO": +kind } });
  }
  list.push({ name: "GLOWS", vertex: from.GLOWS, vertexFile: "GLOWS", pixel: from.FLARE, file: "FLARE", to, count: 6, instances: 2048, blend: "add", depth: "test" });
  if (!post) return list;
  list.push(
    { name: "BRIGHT", pixel: from.BRIGHT, file: "BRIGHT", to: "GLOW-A", scale: 0.25, books: { FROM: fromBook("PLATE"), SHRINK: card(["78 KEEP-ALL                 VALUE 0."]) } },
    { name: "ACROSS", pixel: from.BLUR, file: "BLUR", to: "GLOW-B", scale: 0.25, books: { WAY: wayBook("GLOW-A", 1, 0) } },
    { name: "DOWN", pixel: from.BLUR, file: "BLUR", to: "GLOW-C", scale: 0.25, books: { WAY: wayBook("GLOW-B", 0, 1) } },
    { name: "SHRINK", pixel: from.BRIGHT, file: "BRIGHT", to: "GLOW-D", scale: 0.0625, books: { FROM: fromBook("GLOW-C"), SHRINK: card(["78 KEEP-ALL                 VALUE 1."]) } },
    { name: "WIDE ACROSS", pixel: from.BLUR, file: "BLUR", to: "GLOW-E", scale: 0.0625, books: { WAY: wayBook("GLOW-D", 1, 0) } },
    { name: "WIDE DOWN", pixel: from.BLUR, file: "BLUR", to: "GLOW-F", scale: 0.0625, books: { WAY: wayBook("GLOW-E", 0, 1) } },
    { name: "FINISH", pixel: from.FINISH, file: "FINISH" },
  );
  return list;
}

/** The tables that never change: the shapes. */
export const held = () => ({ "SHAPE-CORNERS": SHAPES.corners, "SHAPE-FACES": SHAPES.faces, "SHAPE-RANGES": SHAPES.ranges });
