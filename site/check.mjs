// node site/check.mjs _site
// Plays the built site in Chrome, on its software GPU (SwiftShader) unless ANGLE says otherwise,
// at a desktop size and a phone's. Fails on any script error, any failed request or any failed
// step: the galaxy behind the title is drawn; a house is chosen and the map is drawn; a system,
// its worlds and a colony; research; twenty nights of END OF DAY; a battle, fought by BATTLE.cbl
// and watched; a GPU program edited wrong and then right; ECONOMY edited, and the next night's
// credits follow it; and the phone's panels. SHOTS=dir keeps screenshots; EXECUTABLE=path runs
// another Chrome; MUST_BE=text fails unless the renderer's name has it.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, extname, normalize } from "node:path";

const require = createRequire(import.meta.url), dir = process.argv[2] || "_site", SHOTS = process.env.SHOTS || "shots";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".cob": "text/plain", ".cbl": "text/plain", ".cpy": "text/plain", ".woff2": "font/woff2", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png" };
const { chromium } = require("playwright-core");
await mkdir(SHOTS, { recursive: true });
const server = createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path.endsWith("/")) path += "index.html";
  let body;
  try { body = await readFile(join(dir, normalize(path))); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" }).end(body);
}).listen(0);
const url = `http://localhost:${server.address().port}/`;
const angle = process.env.ANGLE || "swiftshader", slow = angle !== "swiftshader";
const launch = process.env.EXECUTABLE ? { executablePath: process.env.EXECUTABLE } : { channel: process.env.CHANNEL || "chrome" };
const browser = await chromium.launch({ ...launch, args: ["--use-gl=angle", `--use-angle=${angle}`, "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
let failed = 0;

async function show(page, name) {
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  if (process.env.LOG_SHOTS) { const jpeg = await page.screenshot({ type: "jpeg", quality: 55 }); console.log(`::group::${name}.jpg`); console.log(`SHOT ${name} ${jpeg.toString("base64")}`); console.log("::endgroup::"); }
}
/** How bright the picture is: the mean of every pixel, 0 to 1, read in the same task as a frame. */
const brightness = (page) => page.evaluate(() => { const px = window.column72.snapshot(); let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2]; return s / (px.length / 4) / 3; });
const wait = (page, f, arg, timeout = slow ? 400_000 : 60_000) => page.waitForFunction(f, arg, { timeout });
const lit = async (page, what, least = 0.02) => { const b = await brightness(page); console.log(`  ${what}: brightness ${b.toFixed(3)}`); if (!(b > least)) { console.log(`  what the stage holds: ${JSON.stringify(await page.evaluate(() => window.column72.look()))}`); throw new Error(`${what} is black (${b})`); } };
const settle = (page, ms) => page.waitForTimeout(slow ? ms * 4 : ms);

async function visit(name, options, steps) {
  const page = await browser.newPage(options), problems = [];
  page.setDefaultTimeout(slow ? 240_000 : 30_000);
  page.on("pageerror", (e) => problems.push(`script error: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("requestfailed", (r) => problems.push(`request failed: ${r.url()}`));
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`); });
  page.on("console", (m) => { if (m.type() === "error" && m.location()?.url) problems.push(`  at ${m.location().url}`); });
  try {
    await page.goto(url + (options.path ?? ""));
    await wait(page, () => window.column72?.ready, null, 300_000);
    const renderer = await page.evaluate(() => { const gl = window.column72.stage?.gl, x = gl?.getExtension("WEBGL_debug_renderer_info"); return gl ? (x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : "no WebGL 2"; });
    console.log(`${name}: ${renderer}`);
    if (process.env.MUST_BE && !new RegExp(process.env.MUST_BE, "i").test(renderer)) throw new Error(`Chrome did not draw with ${process.env.MUST_BE}`);
    const sorry = await page.evaluate(() => (document.getElementById("sorry").hidden ? "" : document.getElementById("sorry").textContent));
    if (sorry) throw new Error(`the page says: ${sorry}`);
    await steps(page);
  } catch (e) { problems.push(`failed: ${e.message.split("\n")[0]}`); await show(page, `${name}-failed`).catch(() => {}); }
  if (problems.length) { failed++; console.log(`not ok ${name}`); for (const p of problems) console.log(`  ${p}`); }
  else console.log(`ok ${name}`);
  await page.close();
}

await visit("desktop", { viewport: { width: 1280, height: 720 }, path: `?quality=${process.env.QUALITY || "0.75"}&seed=check` }, async (page) => {
  await settle(page, 2000);
  await lit(page, "the galaxy behind the title");
  await show(page, "title");
  await page.click('[data-house="tidemark"]', { force: true });
  await page.click("#begin", { force: true });
  await wait(page, () => window.column72.mode === "play");
  await settle(page, 2500);
  await lit(page, "the map");
  await show(page, "galaxy");
  // Home, close up.
  await page.evaluate(() => { const c = window.column72, home = c.state.colonies.get(c.state.houses[0].capital).planet.star; c.toSystem(home); });
  await settle(page, 2500);
  await lit(page, "the home system");
  await show(page, "system");
  await page.click('#side [data-act="world"]', { force: true });
  await wait(page, () => !!document.querySelector("#side .colony"));
  await page.click('#side [data-act="enqueue"]', { force: true });
  const queued = await page.evaluate(() => document.querySelectorAll("#side .queue li").length);
  if (!queued) throw new Error("nothing went into the colony's queue");
  await settle(page, 1500);
  await show(page, "colony");
  // Research.
  await page.evaluate(() => window.column72.openTech());
  await page.click(".tech:not([disabled]):not(.now)", { force: true });
  await show(page, "research");
  await page.click("#modal .close", { force: true });
  // Twenty nights.
  await page.evaluate(() => window.column72.endDay(20));
  const later = await page.evaluate(() => { const c = window.column72, h = c.state.houses[0]; return { day: c.state.day, credits: Math.round(h.credits), research: Math.round(h.made.research), worlds: [...c.state.colonies.values()].filter((x) => x.house === h.id).length }; });
  console.log(`  after twenty nights: ${JSON.stringify(later)}`);
  if (later.day !== 21) throw new Error(`the day is ${later.day}`);
  // A battle: BATTLE.cbl fights it, the page plays it back.
  const report = await page.evaluate(async () => { const c = window.column72; c.provoke(); const r = await c.endDay(1); return r.battles.map((b) => ({ ships: b.ships.length, shots: b.shots.length, winner: b.winner })); });
  console.log(`  tonight's battles: ${JSON.stringify(report)}`);
  if (!report.length || !report[0].shots) throw new Error("no battle was fought");
  await page.evaluate(() => { const c = window.column72; c.watch(c.report[0].battles[0]); });
  await settle(page, 3500);
  await lit(page, "the battle");
  await show(page, "battle");
  const hud = await page.textContent("#battle-round");
  console.log(`  the battle: ${hud}`);
  // On a slow GPU the battle can be over already; then it has closed itself.
  if (await page.isVisible("#battle-skip")) await page.click("#battle-skip", { force: true });
  await wait(page, () => !window.column72.battle);
  // A GPU program, edited wrong, then right.
  await page.click('#menus [data-open="code"]', { force: true });
  await page.click('#tabs button[data-name="PLANET"]', { force: true });
  await wait(page, () => document.querySelector("#src textarea").value.includes("PROGRAM-ID. PLANET"));
  const planet = await page.inputValue("#src textarea");
  await page.fill("#src textarea", planet.replace("MOVE 0.85 TO ROUGHNESS", "MOVE 0.85 TO ROUGHNES"));
  await wait(page, () => document.getElementById("said").classList.contains("bad"));
  console.log(`  a mistake in PLANET: ${await page.textContent("#said")}`);
  await page.fill("#src textarea", planet.replace(/(01 SEA-LEVEL +COMP-1 VALUE )0\.5\./, "$10.62."));
  await wait(page, () => /Compiled/.test(document.getElementById("said").textContent));
  // ECONOMY: a higher tax, and the next night's credits show it.
  await page.click('#tabs button[data-name="ECONOMY"]', { force: true });
  await wait(page, () => document.querySelector("#src textarea").value.includes("PROGRAM-ID. ECONOMY"));
  const before = await page.evaluate(() => window.column72.state.houses[0].made.credits);
  const economy = await page.inputValue("#src textarea");
  await page.fill("#src textarea", economy.replace(/(01 TAX-RATE +COMP-1 VALUE )0\.5\./, "$12.5."));
  await wait(page, () => /Compiled/.test(document.getElementById("said").textContent));
  const after = await page.evaluate(async () => { await window.column72.endDay(1); return window.column72.state.houses[0].made.credits; });
  console.log(`  credits a night, before and after TAX-RATE 2.5: ${before.toFixed(1)} → ${after.toFixed(1)}`);
  if (!(after > before + 5)) throw new Error("ECONOMY's TAX-RATE made no difference");
  await page.click("#code-close", { force: true });
  await page.evaluate(() => window.column72.toGalaxy());
  await settle(page, 2000);
  await lit(page, "the map, later");
  await show(page, "galaxy-later");
});

await visit("phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, path: "?quality=0.5&seed=phone" }, async (page) => {
  await settle(page, 2000);
  await show(page, "phone-title");
  await page.tap("#begin", { force: true });
  await wait(page, () => window.column72.mode === "play");
  await settle(page, 2000);
  await lit(page, "the map on a phone");
  if (!(await page.isVisible("#side-body"))) throw new Error("the side panel does not show");
  if (!(await page.isVisible("#end-day"))) throw new Error("END OF DAY does not show");
  await show(page, "phone-galaxy");
  await page.evaluate(() => { const c = window.column72; c.toSystem(c.ui.focus); });
  await settle(page, 2000);
  await lit(page, "a system on a phone");
  await show(page, "phone-system");
});

await browser.close(); server.close();
process.exit(failed ? 1 : 0);
