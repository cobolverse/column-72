// The page: it loads the COBOL, puts it on cob3d's stage, runs the game, and keeps the panels up
// to date. The rules are in ECONOMY and BATTLE, the pictures in the GPU programs, and the other
// houses' minds in ai.js; this file moves the camera, takes your orders and shows the answers.
import { createEngine, loadSources } from "../vendor/cob3d/src/cob3d.js";
import { compile, withDial, CobolError } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";
import { editor, esc } from "./editor.js";
import { PROGRAMS, QUIET, BOOKS, passes, held } from "./programs.js";
import { checkedRule } from "./cpu.js";
import { createRender, worldAt, worldSize, starRadius, orbitOf, fleetAt } from "./render.js";
import { createBattle, battleYaw } from "./battle.js";
import { createPace } from "./pace.js";
import { HOUSES, CLIMATES, STARS, SIZES, MINERALS, TECHS, FIELDS, techById, techCost, BUILDINGS, buildingById, HULLS, hullById, ROLES, shipStats, slotsUsed, FOCUS, STANDING } from "./rules.js";
import {
  newGame, endDay, houseOf, starOf, planetOf, coloniesOf, fleetsOf, route, daysFor, send, available, chooseResearch, buildable, enqueue, costOf, buyPrice, buy, roomOf, summary, power, setStanding, atWar, inReach, shipsAt, design,
} from "./game.js";
import { think, consider, govern } from "./ai.js";
import { freeze, thaw, SAVE_KEY } from "./save.js";
import { startSound, setSound, soundOn, sfx, startMusic, stopMusic, tense, setMusic } from "./sound.js";

const $ = (s) => document.querySelector(s);
const text = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.text(); };
const loading = (what) => { $("#loading-what").textContent = what; };
function sorry(message) { $("#sorry").textContent = message; $("#sorry").hidden = false; }
const params = new URLSearchParams(location.search);
const css = (c) => `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join(" ")})`;
const fmt = (n) => (Math.abs(n) >= 100 ? Math.round(n).toLocaleString("en-US") : (Math.round(n * 10) / 10).toString());
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
function toast(message) { const d = document.createElement("div"); d.textContent = message; $("#toast").append(d); setTimeout(() => d.remove(), 4600); while ($("#toast").children.length > 4) $("#toast").firstChild.remove(); }

/* ---- the COBOL */
const fileOf = (name) => `cobol/${name}.${PROGRAMS.find((p) => p.name === name)?.cpu ? "cbl" : "cob"}`;
const names = [...PROGRAMS.map((p) => p.name), ...QUIET];
const original = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await text(fileOf(n))])));
const ownBooks = Object.fromEntries(await Promise.all(BOOKS.map(async (n) => [n, await text(`cobol/${n}.cpy`)])));
const engineSources = await loadSources(new URL("../vendor/cob3d/cobol/", import.meta.url));
const sources = { ...original }, running = { ...original };
const cobol = {};
loading("Compiling ECONOMY and BATTLE for the CPU");
for (const n of ["ECONOMY", "BATTLE"]) cobol[n] = await checkedRule(n, original[n]);

/* ---- cob3d, on the canvas */
let quality = params.get("quality") ?? localStorage.getItem("column-72 quality") ?? "auto";
let engine = null, stage = null;
const pixelRatio = () => Math.min(globalThis.devicePixelRatio ?? 1, quality === "1" ? 2 : 1.5);
try {
  engine = await createEngine($("#screen"), { sources: { programs: engineSources.programs, books: { ...engineSources.books, ...ownBooks } }, ground: false, sky: false, direct: false, pixelRatio: pixelRatio() });
  stage = engine.stage;
  stage.hold(held());
  const gl = stage.gl, x = gl.getExtension("WEBGL_debug_renderer_info");
  $("#gpu-name").textContent = `Drawn with ${x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}.`;
} catch (e) {
  sorry(e.message.includes("WebGL") ? "This browser has no WebGL 2, so the COBOL has no graphics card to run on. The game still plays, and you can read and edit the COBOL." : e.message);
}
if (stage) {
  loading("Compiling the COBOL for your graphics card");
  await new Promise((r) => setTimeout(r, 30));
  const { ok, error } = stage.edit(passes(original));
  if (!ok) sorry(`${error.file || error.name} line ${error.line}: ${error.message}`);
}
const render = createRender();

/* ---- the game */
let state = null, demo = null, mode = "title", busy = false, battle = null, battleSpeed = 1, edits = 0, lastReport = null;
const ui = { mode: "galaxy", focus: null, hover: null, fleet: null, planet: null, sending: null, ships: null, cam: { target: [0, 0, 0], yaw: 20, pitch: 55, dist: 230, fov: 45 }, want: null };
ui.want = { ...ui.cam, target: [...ui.cam.target] };
const you = () => state.houses[0];
const rival = (s, h) => think(s, h);
function newDemo() {
  demo = newGame({ seed: `demo ${Math.floor(Math.random() * 1e6)}`, size: "medium", rivals: 4 }, cobol);
  for (let i = 0; i < 40; i++) { endDay(demo, rival); think(demo, demo.houses[0]); }
  for (const h of demo.houses) for (const s of demo.galaxy.stars) h.explored.add(s.id);
}
newDemo();

/* ---- the title */
let picked = HOUSES[0].id;
$("#houses-pick").innerHTML = HOUSES.map((h) => `<button class="pick" data-house="${h.id}" aria-pressed="${h.id === picked}"><span class="swatch" style="background:${css(h.colour)};box-shadow:0 0 10px ${css(h.colour)}"></span><b>${esc(h.name)}</b><em>${esc(h.trait)}</em><span>${esc(h.blurb)}</span></button>`).join("");
$("#houses-pick").onclick = (e) => { const b = e.target.closest("[data-house]"); if (!b) return; picked = b.dataset.house; for (const x of $("#houses-pick").children) x.setAttribute("aria-pressed", x.dataset.house === picked); startSound(); sfx("pick"); };
$("#seed").value = params.get("seed") ?? `${["Amber", "Quiet", "Copper", "Long", "Far", "Grey", "Last"][Math.floor(Math.random() * 7)]} ${["margin", "ledger", "record", "column", "batch", "card"][Math.floor(Math.random() * 6)]} ${Math.floor(Math.random() * 900 + 100)}`;
const saved = localStorage.getItem(SAVE_KEY);
if (saved) { try { const d = JSON.parse(saved); $("#continue").hidden = false; $("#continue-day").textContent = d.day; } catch { /* a broken save is ignored */ } }
$("#begin").onclick = () => begin(newGame({ seed: $("#seed").value || "column 72", size: $("#size").value, rivals: +$("#rivals").value, house: picked }, cobol));
$("#continue").onclick = () => { try { begin(thaw(localStorage.getItem(SAVE_KEY), cobol)); } catch (e) { toast(`That save could not be read: ${e.message}`); } };
$("#end-new").onclick = () => { $("#end").hidden = true; toTitle(); };
$("#end-look").onclick = () => { $("#end").hidden = true; };

function toTitle() {
  mode = "title"; state = null; battle = null;
  $("#app").classList.add("title-on"); $("#title").hidden = false; $("#bar").hidden = true; $("#side").hidden = true; $("#viewbar").hidden = true; $("#battle-hud").hidden = true;
  ui.mode = "galaxy"; ui.focus = null; ui.fleet = null;
}

function begin(s) {
  state = s; state.log ??= [];
  mode = "play"; battle = null;
  startSound(); startMusic(); sfx("open");
  $("#app").classList.remove("title-on"); $("#title").hidden = true; $("#bar").hidden = false; $("#side").hidden = false; $("#viewbar").hidden = false;
  document.documentElement.style.setProperty("--you", css(you().house.colour));
  const home = state.colonies.get(you().capital)?.planet.star ?? 0;
  ui.mode = "galaxy"; ui.fleet = null; ui.planet = null; ui.sending = null;
  focusStar(home, { fly: false });
  ui.cam = { target: [starOf(state, home).x, 0, starOf(state, home).z], yaw: 15, pitch: 58, dist: 120, fov: 45 };
  ui.want = { ...ui.cam, target: [...ui.cam.target] };
  bar(); side();
  if (state.day === 1) toast(`Day 1. ${you().house.leader} awaits your orders. Your ark is ready at ${starOf(state, home).name}.`);
  $("#screen").focus();
}

/* ---- camera */
function focusStar(id, { fly = true } = {}) {
  ui.focus = id;
  if (ui.mode === "galaxy" && fly && state) { const s = starOf(state, id); ui.want.target = [s.x, s.y, s.z]; ui.want.dist = Math.min(ui.want.dist, 140); }
  side();
}
function toSystem(id = ui.focus) {
  if (id === null || id === undefined) return;
  ui.focus = id; ui.mode = "system"; ui.planet = null;
  // Look from across the star from your world, so it is seen mostly by day.
  const st = state ? starOf(state, id) : null, h = state ? you() : null;
  const mine = st?.planets.find((p) => p.colony && p.colony.house === h?.id);
  const w = mine ? worldAt(st, mine, clock, state.day) : null, yaw = w ? Math.atan2(w[0], w[2]) * 180 / Math.PI + 125 : 25;
  ui.cam = { target: [0, 0, 0], yaw, pitch: 34, dist: 140, fov: 45 };
  ui.want = { target: [0, 0, 0], yaw, pitch: 30, dist: systemDistance(id), fov: 45 };
  fade = 0; sfx("open");
  $("#to-galaxy").classList.remove("on"); $("#to-system").classList.add("on");
  side();
}
function toGalaxy() {
  if (battle) endBattle();
  ui.mode = "galaxy"; ui.planet = null;
  const s = ui.focus !== null ? starOf(cur(), ui.focus) : { x: 0, y: 0, z: 0 };
  ui.cam = { target: [s.x, s.y, s.z], yaw: ui.want.yaw, pitch: 60, dist: 40, fov: 45 };
  ui.want = { target: [s.x, s.y, s.z], yaw: ui.want.yaw, pitch: 55, dist: 110, fov: 45 };
  fade = 0;
  $("#to-galaxy").classList.add("on"); $("#to-system").classList.remove("on");
  side();
}
const systemDistance = (id) => { const s = starOf(cur(), id); return s.planets.length ? orbitOf(s, s.planets.reduce((a, b) => (a.orbit > b.orbit ? a : b))) * 2.3 + 20 : 60; };
$("#to-galaxy").onclick = () => toGalaxy();
$("#to-system").onclick = () => toSystem();
const cur = () => state ?? demo;

/* ---- input on the canvas: drag turns, right-drag (or two fingers) moves, wheel zooms, click picks */
const canvas = $("#screen"), pointers = new Map();
let dragged = 0, pinch = 0, downAt = null;
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); dragged = 0; downAt = [e.clientX, e.clientY]; canvas.classList.add("dragging"); startSound(); });
canvas.addEventListener("pointermove", (e) => {
  if (!pointers.has(e.pointerId)) { hoverAt(e.clientX, e.clientY); return; }
  const p = pointers.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  dragged += Math.abs(dx) + Math.abs(dy);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) zoom(pinch / d);
    pinch = d;
    pan(dx / 2, dy / 2);
  } else if (p.b === 2 || e.shiftKey) pan(dx, dy);
  else { ui.want.yaw -= dx * 0.3; ui.want.pitch = Math.max(8, Math.min(88, ui.want.pitch + dy * 0.25)); }
});
const up = (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId); pinch = 0; canvas.classList.remove("dragging");
  if (dragged < 6 && downAt && pointers.size === 0) click(e.clientX, e.clientY, e.button === 2);
};
canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
canvas.addEventListener("dblclick", (e) => { const s = starAt(e.clientX, e.clientY); if (ui.mode === "galaxy" && s !== null && mode === "play") toSystem(s); });
canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
function zoom(k) { const [lo, hi] = ui.mode === "galaxy" ? [30, 340] : [8, 260]; ui.want.dist = Math.max(lo, Math.min(hi, ui.want.dist * k)); }
function pan(dx, dy) {
  if (ui.mode !== "galaxy") return;
  const y = ui.want.yaw * Math.PI / 180, k = ui.want.dist / 700;
  ui.want.target[0] += (-Math.cos(y) * dx - Math.sin(y) * dy) * k;
  ui.want.target[2] += (Math.sin(y) * dx - Math.cos(y) * dy) * k;
}
const rect = () => canvas.getBoundingClientRect();
function starAt(x, y) {
  const r = rect(), s = cur();
  let best = null, far = 30;
  for (const st of s.galaxy.stars) { const p = render.project(st.x, st.y, st.z); if (!p) continue; const d = Math.hypot(p.x * r.width - (x - r.left), p.y * r.height - (y - r.top)); if (d < far) { far = d; best = st.id; } }
  return best;
}
function planetAt(x, y) {
  const r = rect(), st = starOf(state, ui.focus);
  let best = null, far = Infinity;
  for (const p of st.planets) {
    const w = worldAt(st, p, clock, state.day), q = render.project(...w);
    if (!q) continue;
    const d = Math.hypot(q.x * r.width - (x - r.left), q.y * r.height - (y - r.top)), reach = Math.max(18, worldSize(p) / q.depth * r.height * 1.3);
    if (d < reach && d < far) { far = d; best = p.id; }
  }
  return best;
}
function hoverAt(x, y) {
  if (mode !== "play" || ui.mode !== "galaxy") { ui.hover = null; return; }
  const s = starAt(x, y);
  if (s !== ui.hover) { ui.hover = s; if (ui.sending) side(); }
}
function click(x, y, right) {
  if (mode !== "play") return;
  if (ui.mode === "galaxy") {
    const s = starAt(x, y);
    if (s === null) return;
    if (ui.sending && !right) { sendTo(s); return; }
    sfx("click");
    if (ui.focus === s && !ui.sending) { toSystem(s); return; }
    ui.fleet = null; ui.sending = null;
    focusStar(s);
  } else if (!battle) {
    const p = planetAt(x, y);
    ui.planet = p;
    if (p) { sfx("click"); const st = starOf(state, ui.focus), pl = st.planets.find((q) => q.id === p); ui.want.target = worldAt(st, pl, clock, state.day); ui.want.dist = Math.max(10, worldSize(pl) * 9); }
    else { ui.want.target = [0, 0, 0]; ui.want.dist = systemDistance(ui.focus); }
    side();
  }
}

/* ---- keys */
addEventListener("keydown", (e) => {
  if (e.target.closest?.("textarea, input, select")) return;
  if (mode !== "play") return;
  const k = e.key;
  if (k === "Escape") { if (!$("#modal").hidden) closeModal(); else if (battle) endBattle(); else if (ui.sending) { ui.sending = null; side(); } else if (!$("#code").hidden) $("#code").hidden = true; else if (ui.mode === "system") toGalaxy(); e.preventDefault(); }
  if (!$("#modal").hidden) return;
  if (k === "Enter" && !battle) { endTheDay(); e.preventDefault(); }
  if (k === "g" || k === "G") (ui.mode === "galaxy" ? toSystem() : toGalaxy());
  if (k === "r" || k === "R") openTech();
});

/* ---- the frame */
const pace = createPace();
let before = performance.now(), clock = 0, fade = 1, took = 16, failing = "";
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.max(0, (now - before) / 1000), dt = Math.min(0.1, real);
  took = now - before; before = now;
  try { tick(dt, real); failing = ""; }
  catch (e) { if (failing !== e.message) { failing = e.message; console.error(e); toast(e.message); } }
}
function tick(dt, real = dt) {
  clock += dt;
  // The fade counts time, not frames, so that a slow GPU is not left in the dark.
  fade = Math.min(1, fade + Math.min(real, 0.5) * 2.2);
  const s = cur();
  if (mode === "title") {
    ui.want.yaw += dt * 3; ui.want.target = [0, 0, 0]; ui.want.pitch = 52; ui.want.dist = 260;
    if (s !== demo) return;
  }
  if (battle) {
    const heard = battle.step(dt * battleSpeed);
    for (const h of heard) if (h.what === "fire") sfx(h.look, { pan: h.side ? 0.4 : -0.4 }); else sfx(h.what, h);
    ui.want.yaw += dt * 2.5;
    battleHud();
    if (battle.done && !battle.held) { battle.held = true; setTimeout(() => battle?.done && endBattle(), 1200); }
  }
  // Ease the camera toward where it wants to be.
  const k = 1 - Math.exp(-Math.min(real, 0.5) * 6), c = ui.cam, w = ui.want;
  c.yaw += (w.yaw - c.yaw) * k; c.pitch += (w.pitch - c.pitch) * k; c.dist += (w.dist - c.dist) * k;
  for (let i = 0; i < 3; i++) c.target[i] += (w.target[i] - c.target[i]) * k;
  if (stage) {
    stage.scale = quality === "auto" ? pace(took, true) : +quality;
    const v = viewOf(s);
    const values = render.frame(v, engine, { dt, aspect: canvas.clientWidth / Math.max(1, canvas.clientHeight) });
    stage.frame(values);
  } else render.frame(viewOf(s), { setLights() {}, camera() {}, values: () => ({ VIEW: new Float32Array(16) }) }, { dt });
  labels(s);
}
function viewOf(s) {
  const routeTo = ui.sending && ui.hover !== null && state ? preview(ui.hover) : null;
  return {
    state: s, ui: mode === "title" ? { ...ui, mode: "galaxy", focus: null, hover: null, fleet: null } : ui, clock, battle, fade,
    route: routeTo?.path, routeOk: routeTo?.ok, reachable: state ? (id) => inReach(state, you(), id) : () => true,
  };
}

/* ---- labels: star names on the map, world names in a system */
const labelPool = new Map();
function labels(s) {
  const r = rect(), seen = new Set();
  const label = (key, x, y, z, html, cls = "") => {
    const p = render.project(x, y, z);
    if (!p || p.x < -0.05 || p.x > 1.05 || p.y < -0.05 || p.y > 1.05) return;
    let el = labelPool.get(key);
    if (!el) { el = document.createElement("div"); el.className = "label"; $("#labels").append(el); labelPool.set(key, el); }
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
    if (el.dataset.cls !== cls) { el.className = `label ${cls}`; el.dataset.cls = cls; }
    el.style.left = `${p.x * r.width}px`; el.style.top = `${p.y * r.height}px`;
    seen.add(key);
  };
  if (mode === "play" && !battle) {
    const h = you();
    if (ui.mode === "galaxy") {
      const far = ui.cam.dist > 190;
      for (const st of s.galaxy.stars) {
        const known = h.explored.has(st.id), owner = st.planets.find((p) => p.colony)?.colony;
        const own = owner ? houseOf(s, owner.house) : null;
        if (far && !own && ui.focus !== st.id && ui.hover !== st.id) continue;
        const flags = own && known ? `<span class="fl" style="background:${css(own.house.colour)}">${esc(own.house.short.slice(0, 3).toUpperCase())}</span>` : "";
        let eta = "";
        if (ui.sending && ui.hover === st.id) { const pv = preview(st.id); eta = `<i>${pv.ok ? `${plural(pv.days, "day")}` : "out of reach"}</i>`; }
        label(`s${st.id}`, st.x, st.y - 2.6, st.z, `${esc(st.name)}${flags}${eta}`, known ? (own === h ? "home" : "") : "dim");
      }
    } else {
      const st = starOf(s, ui.focus);
      if (h.explored.has(st.id)) for (const p of st.planets) {
        const at = CLIMATES[p.climate].code === 11 ? [orbitOf(st, p), 0, 0] : worldAt(st, p, clock, s.day), c = p.colony;
        const own = c ? houseOf(s, c.house) : null;
        label(`p${p.id}`, at[0], at[1] - worldSize(p) - 0.8, at[2], `${esc(p.name)}${own ? `<span class="fl" style="background:${css(own.house.colour)}">${c.outpost ? "OUT" : fmt(c.pop)}</span>` : ""}<i>${CLIMATES[p.climate].name}</i>`, own === h ? "home" : "");
      }
    }
  }
  for (const [key, el] of labelPool) if (!seen.has(key)) { el.remove(); labelPool.delete(key); }
}

/* ---- the bar */
function bar() {
  if (!state) return;
  const h = you(), m = h.made ?? {};
  $("#house-name").textContent = h.house.name;
  $("#day").textContent = state.day;
  $("#credits").textContent = fmt(h.credits);
  $("#credits").classList.toggle("down", h.credits < 0);
  const inc = m.income ?? 0;
  $("#income").textContent = `${inc >= 0 ? "+" : ""}${fmt(inc)}`;
  $("#income").className = inc >= 0 ? "up" : "down";
  const food = (m.food ?? 0) - (m.eaten ?? 0);
  $("#food").textContent = h.house.eats ? `${food >= 0 ? "+" : ""}${fmt(food)}` : "—";
  $("#food").classList.toggle("down", food < -0.05 && h.house.eats);
  $("#industry").textContent = fmt(m.industry ?? 0);
  const t = h.research.target && techById(h.research.target);
  if (t) {
    const cost = techCost(t, h.known.size), per = Math.max(0.1, m.research ?? 0);
    $("#research-name").textContent = t.name;
    $("#research-bar").style.width = `${Math.min(100, (h.research.points / cost) * 100)}%`;
    $("#research-days").textContent = `${fmt(h.research.points)} / ${fmt(cost)} · ${m.research ? `${Math.max(1, Math.ceil((cost - h.research.points) / per))} days` : "no scientists"}`;
  } else { $("#research-name").textContent = "Nothing to study"; $("#research-days").textContent = ""; $("#research-bar").style.width = "0"; }
}

/* ---- the side panel */
function side() {
  const body = $("#side-body");
  if (!state || mode !== "play") { body.innerHTML = ""; return; }
  if (battle) { body.innerHTML = ""; return; }
  const h = you(), st = ui.focus !== null ? starOf(state, ui.focus) : null;
  if (!st) { body.innerHTML = ""; return; }
  const known = h.explored.has(st.id), info = STARS[st.kind];
  let html = `<h2>${esc(st.name)}</h2><div class="sub">${info.name} star · ${known ? plural(st.planets.length, "world") : "not yet explored"}${inReach(state, h, st.id) ? "" : " · out of your reach"}</div>`;
  if (ui.sending) {
    const f = state.fleets.find((x) => x.id === ui.sending.fleet);
    html += `<p class="note">Choose where the ${f ? esc(fleetName(f)) : "fleet"} goes: click a star. <button class="small" data-act="cancel-send">Cancel</button></p>`;
    if (ui.hover !== null) { const pv = preview(ui.hover); html += `<p class="sub">${esc(starOf(state, ui.hover).name)}: ${pv.ok ? plural(pv.days, "day") : "out of reach of your drives"}</p>`; }
  }
  if (known) {
    html += `<h3>Worlds</h3>`;
    if (!st.planets.length) html += `<div class="sub">Nothing orbits this star but dust.</div>`;
    for (const p of st.planets) html += worldRow(p);
  }
  const sel = st.planets.find((p) => p.id === ui.planet);
  if (sel?.colony?.house === h.id) html += colonyCard(sel.colony);
  // Fleets here.
  const here = state.fleets.filter((f) => f.ships.length && ((f.star === st.id) || (f.star === null && f.lane.to === st.id && f.house === h.id)) && (f.house === h.id || h.seen.has(st.id)));
  if (here.length) {
    html += `<h3>Fleets</h3>`;
    for (const f of here) html += fleetCard(f);
  }
  // Your fleets elsewhere, so that one can be sent here.
  const mine = fleetsOf(state, h).filter((f) => f.star !== st.id && !(f.star === null && f.lane.to === st.id));
  if (mine.length && !ui.sending) html += `<h3>Your other fleets</h3>${mine.map((f) => `<div class="fleet"><header><span class="dot"></span><b>${esc(fleetName(f))}</b><button class="small" data-act="find-fleet" data-fleet="${f.id}">Find</button></header><div class="sub">${f.star !== null ? `at ${esc(starOf(state, f.star).name)}` : `on its way to ${esc(starOf(state, f.route.length ? f.route[f.route.length - 1] : f.lane.to).name)}`}</div></div>`).join("")}`;
  body.innerHTML = html;
}
const fleetName = (f) => {
  const counts = {};
  for (const s of f.ships) counts[s.name] = (counts[s.name] ?? 0) + 1;
  return Object.entries(counts).map(([n, k]) => (k > 1 ? `${k} ${n}s` : n)).join(", ");
};
function worldRow(p) {
  const h = you(), c = p.colony, own = c ? houseOf(state, c.house) : null, room = roomOf(state, p, h), clim = CLIMATES[p.climate];
  const what = `${clim.name}, ${SIZES[p.size].toLowerCase()}, ${MINERALS[p.minerals].name.toLowerCase()} in ore${clim.outpost ? " · outposts only" : ` · room for ${fmt(room)} of yours`}`;
  let acts = "";
  if (!c) {
    const here = fleetsOf(state, h).filter((f) => f.star === p.star && !f.route.length);
    if (!clim.outpost && room >= 1) {
      const ark = here.find((f) => f.ships.some((s) => s.role === "ark"));
      acts += ark ? `<button class="small" data-act="settle" data-planet="${p.id}" data-fleet="${ark.id}">Settle here</button>` : (anyShip("ark") ? `<button class="small" data-act="send-role" data-role="ark" data-planet="${p.id}">Send an ark</button>` : "");
    }
    const tender = here.find((f) => f.ships.some((s) => s.role === "tender"));
    acts += tender ? `<button class="small" data-act="outpost" data-planet="${p.id}" data-fleet="${tender.id}">Raise outpost</button>` : (anyShip("tender") ? `<button class="small" data-act="send-role" data-role="tender" data-planet="${p.id}">Send a tender</button>` : "");
  } else if (own !== h && atWar(state, h.id, own.id)) {
    const barge = fleetsOf(state, h).find((f) => f.star === p.star && f.ships.some((s) => s.troops));
    if (barge) acts += `<button class="small" data-act="invade" data-planet="${p.id}" data-fleet="${barge.id}">Land troops</button>`;
  }
  const tag = own ? `<span class="owner" style="background:${css(own.house.colour)}">${c.outpost ? "outpost" : `${fmt(c.pop)}m`}</span>` : "";
  const order = fleetsOf(state, h).find((f) => f.orders && (f.orders.colonize === p.id || f.orders.outpost === p.id || f.orders.invade === p.id));
  return `<div class="world${ui.planet === p.id ? " on" : ""}" data-act="world" data-planet="${p.id}"><span class="swatch" style="background:${swatch(p)}"></span><span class="name">${esc(p.name)}</span>${tag}<span class="what">${esc(what)}${order ? ` · <span class="good">your ${order.orders.invade ? "troops are" : "ship is"} on the way</span>` : ""}</span>${acts ? `<div class="orders" style="grid-column:2/4">${acts}</div>` : ""}</div>`;
}
const SWATCH = { verdant: "#3f8f4f", ocean: "#2c6fb5", jungle: "#2b6a2e", steppe: "#a99a55", dune: "#c98a45", frost: "#c6dcef", rock: "#8a8580", ash: "#5a2a20", acid: "#b8b03a", gas: "#c49a6a", ring: "#7a6a58" };
const swatch = (p) => SWATCH[p.climate];
const anyShip = (role) => fleetsOf(state, you()).some((f) => f.ships.some((s) => s.role === role) && !f.orders);

function colonyCard(c) {
  const h = you(), room = roomOf(state, c.planet, h, c.buildings), l = c.last;
  if (c.outpost) return `<div class="colony"><b>Outpost</b><div class="sub">+2 industry and +1 credit a day, and your ships reach further from here.</div></div>`;
  const queue = c.queue.map((q, i) => { const cost = costOf(state, c, q), name = q.kind === "building" ? buildingById(q.id).name : design(h, q.id)?.name ?? q.id; const per = Math.max(0.1, l?.industry ?? 1), days = Math.ceil((cost - q.spent) / per); return `<li><span>${esc(name)}</span><small>${i === 0 ? `${days} days` : ""}</small><button class="small" data-act="unqueue" data-i="${i}" aria-label="Remove">×</button><div class="bar"><div style="width:${Math.min(100, (q.spent / cost) * 100)}%"></div></div></li>`; }).join("");
  const adds = buildable(state, c).map((b) => `<button data-act="enqueue" data-kind="${b.kind}" data-id="${b.id}" title="${esc(b.kind === "building" ? buildingById(b.id).what : shipLine(design(h, b.id)))}">${esc(b.name)}<small>${b.cost}</small></button>`).join("");
  const price = buyPrice(state, c);
  return `<div class="colony">
    <div class="pop"><span>${fmt(c.pop)}m</span><div class="popbar"><div style="width:${Math.min(100, (c.pop / Math.max(0.1, room)) * 100)}%"></div></div><span>${fmt(room)}m</span></div>
    <div class="focus">${[1, 2, 3, 4].map((f) => `<button data-act="focus" data-focus="${f}" aria-pressed="${c.focus === f}">${FOCUS[f]}</button>`).join("")}</div>
    ${l ? `<div class="yields"><div>${fmt(l.food - l.eaten)}<span>food</span></div><div>${fmt(l.industry)}<span>industry</span></div><div>${fmt(l.research)}<span>research</span></div><div>${fmt(l.credits)}<span>credits</span></div></div><div class="workers">${l.farmers} farm · ${l.workers} work · ${l.scientists} study${l.grew > 0.005 ? ` · +${fmt(l.grew)}m a day` : l.grew < -0.005 ? ` · <span class="bad">${fmt(l.grew)}m a day</span>` : ""}</div>` : `<div class="workers">Its first night is still to come.</div>`}
    <div class="tags">${[...c.buildings].map((b) => `<span title="${esc(buildingById(b).what)}">${esc(buildingById(b).name)}</span>`).join("")}</div>
    <h3>Making <label style="float:right;text-transform:none;letter-spacing:0;font-size:12px"><input type="checkbox" data-act="auto" ${c.auto ? "checked" : ""}> Governor</label></h3>
    <ul class="queue">${queue || `<li><span class="sub">Nothing: its industry is sold, at half, for credits.</span></li>`}</ul>
    ${c.queue.length ? `<div class="orders"><button class="small" data-act="buy" ${price > h.credits ? "disabled" : ""}>Buy now for ${price} credits</button></div>` : ""}
    <div class="adds">${adds}</div>
  </div>`;
}
function shipLine(d) {
  if (!d) return "";
  const h = you(), s = shipStats(d, h.ab, h.house);
  if (d.role) return `${ROLES[d.role].what} Costs ${s.cost}.`;
  return `${hullById(d.hull).name}: ${s.guns} × ${h.ab.weaponName} (${s.damage}), ${s.hp} to break${s.ward ? `, ward ${s.ward}` : ""}. Costs ${s.cost}, upkeep ${s.upkeep}.`;
}
function fleetCard(f) {
  const h = houseOf(state, f.house), mine = h === you(), on = ui.fleet === f.id;
  let html = `<div class="fleet${on ? " on" : ""}"><header><span class="swatch" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${css(h.house.colour)}"></span><b>${mine ? "Yours" : esc(h.house.short)} · ${plural(f.ships.length, "ship")}</b>${mine ? `<button class="small" data-act="select-fleet" data-fleet="${f.id}">${on ? "Selected" : "Select"}</button>` : `<span class="sub">power ${Math.round(power(f.ships))}</span>`}</header>`;
  if (f.star === null) html += `<div class="sub">arriving from ${esc(starOf(state, f.lane.from).name)}</div>`;
  else if (f.route.length) html += `<div class="sub">leaving for ${esc(starOf(state, f.route[f.route.length - 1]).name)}, ${plural(daysFor(state, h, f.star, f.route), "day")}</div>`;
  if (f.orders) html += `<div class="sub good">${f.orders.colonize ? `to settle ${esc(planetOf(state, f.orders.colonize).name)}` : f.orders.outpost ? `to raise an outpost at ${esc(planetOf(state, f.orders.outpost).name)}` : `to land troops on ${esc(planetOf(state, f.orders.invade).name)}`}</div>`;
  if (mine && on) {
    const pick = ui.ships?.fleet === f.id ? ui.ships.ids : new Set(f.ships.map((s) => s.id));
    html += `<div class="ships">${f.ships.map((s) => `<label title="${esc(`${s.name}: ${Math.round(s.hp)} of ${s.max}${s.guns ? `, ${s.guns} guns at ${s.damage}` : ""}${s.ward ? `, ward ${s.ward}` : ""}`)}"><input type="checkbox" data-act="pick-ship" data-ship="${s.id}" ${pick.has(s.id) ? "checked" : ""}>${esc(s.name)} <small>${Math.round(s.hp)}/${s.max}</small></label>`).join("")}</div>`;
    html += `<div class="orders"><button data-act="send" data-fleet="${f.id}">Send…</button>${f.route.length || f.star === null ? `<button data-act="stop" data-fleet="${f.id}">Stay here</button>` : ""}${f.orders ? `<button data-act="cancel-orders" data-fleet="${f.id}">Cancel orders</button>` : ""}</div>`;
  } else html += `<div class="ships">${Object.entries(f.ships.reduce((m, s) => ((m[s.name] = (m[s.name] ?? 0) + 1), m), {})).map(([n, k]) => `<label>${k} × ${esc(n)}</label>`).join("")}</div>`;
  return html + `</div>`;
}

/** Where the selected ships would go, if sent to a star, and how long it would take. */
function preview(to) {
  const f = state.fleets.find((x) => x.id === ui.sending?.fleet);
  if (!f) return { ok: false, path: null };
  const from = f.star ?? f.lane.to, path = route(state, you(), from, to);
  if (!path) return { ok: false, path: [from, to] };
  return { ok: true, path: [from, ...path], days: daysFor(state, you(), from, path) + (f.star === null ? 1 : 0) };
}
function sendTo(star) {
  const f = state.fleets.find((x) => x.id === ui.sending.fleet);
  ui.sending = null;
  if (!f) { side(); return; }
  const ids = ui.ships?.fleet === f.id ? [...ui.ships.ids] : null;
  const g = send(state, f, star, { ships: ids });
  if (!g) { sfx("no"); toast(`${starOf(state, star).name} is out of reach of your drives.`); side(); return; }
  sfx("order");
  ui.fleet = g.id; ui.ships = null;
  toast(star === (g.star ?? g.lane?.to) ? "The fleet stays where it is." : `Sent to ${starOf(state, star).name}: ${plural(daysFor(state, you(), g.star ?? g.lane.to, g.route) + (g.star === null ? 1 : 0), "day")}.`);
  side();
}

$("#side").addEventListener("click", (e) => {
  const t = e.target.closest("[data-act]");
  if (!t || !state) return;
  const act = t.dataset.act, h = you();
  const c = ui.planet ? planetOf(state, ui.planet)?.colony : null;
  const fleet = t.dataset.fleet ? state.fleets.find((f) => f.id === t.dataset.fleet) : null;
  switch (act) {
    case "world": {
      if (e.target.closest("button")) return;
      const p = t.dataset.planet === ui.planet ? null : t.dataset.planet;
      if (ui.mode === "galaxy" && p) toSystem(ui.focus);
      ui.planet = p; sfx("click");
      break;
    }
    case "focus": c.focus = +t.dataset.focus; c.auto = false; sfx("click"); break;
    case "auto": c.auto = t.checked; if (c.auto) govern(state, h); break;
    case "enqueue": enqueue(state, c, { kind: t.dataset.kind, id: t.dataset.id }); sfx("order"); break;
    case "unqueue": c.queue.splice(+t.dataset.i, 1); sfx("click"); break;
    case "buy": if (buy(state, c)) { sfx("order"); bar(); } break;
    case "settle": { const g = send(state, fleet, fleet.star, { ships: [fleet.ships.find((s) => s.role === "ark").id] }); g.route = []; g.orders = { colonize: t.dataset.planet }; sfx("colony"); toast(`The ark will settle ${planetOf(state, t.dataset.planet).name} tonight.`); break; }
    case "outpost": { const g = send(state, fleet, fleet.star, { ships: [fleet.ships.find((s) => s.role === "tender").id] }); g.route = []; g.orders = { outpost: t.dataset.planet }; sfx("order"); toast(`The tender will raise an outpost at ${planetOf(state, t.dataset.planet).name} tonight.`); break; }
    case "invade": fleet.orders = { invade: t.dataset.planet }; sfx("war"); toast(`Troops will land on ${planetOf(state, t.dataset.planet).name} tonight, if its guns are down.`); break;
    case "send-role": {
      const p = planetOf(state, t.dataset.planet), role = t.dataset.role;
      const options = fleetsOf(state, h).filter((f) => !f.orders && f.ships.some((s) => s.role === role) && (f.star !== null)).map((f) => ({ f, path: route(state, h, f.star, p.star) })).filter((x) => x.path).sort((a, b) => daysFor(state, h, a.f.star, a.path) - daysFor(state, h, b.f.star, b.path));
      if (!options.length) { sfx("no"); toast(`No ${ROLES[role].name} can reach ${p.name} yet.`); break; }
      const { f } = options[0], ship = f.ships.find((s) => s.role === role);
      const g = send(state, f, p.star, { ships: [ship.id], orders: { [role === "ark" ? "colonize" : "outpost"]: p.id } });
      sfx("order"); toast(`A ${ROLES[role].name} leaves ${starOf(state, f.star).name} for ${p.name}: ${plural(daysFor(state, h, f.star, g.route), "day")}.`);
      break;
    }
    case "select-fleet": ui.fleet = ui.fleet === fleet.id ? null : fleet.id; ui.ships = null; sfx("click"); break;
    case "pick-ship": {
      const f = state.fleets.find((x) => x.id === ui.fleet);
      if (!ui.ships || ui.ships.fleet !== f.id) ui.ships = { fleet: f.id, ids: new Set(f.ships.map((s) => s.id)) };
      if (t.checked) ui.ships.ids.add(t.dataset.ship); else ui.ships.ids.delete(t.dataset.ship);
      return;
    }
    case "send": ui.sending = { fleet: fleet.id }; ui.fleet = fleet.id; if (ui.mode === "system") toGalaxy(); toast("Click the star to send it to."); sfx("click"); break;
    case "cancel-send": ui.sending = null; break;
    case "stop": if (fleet.star !== null) fleet.route = []; else fleet.route = []; fleet.orders = null; sfx("click"); break;
    case "cancel-orders": fleet.orders = null; sfx("click"); break;
    case "find-fleet": { const at = fleet.star ?? fleet.lane.to; ui.fleet = fleet.id; if (ui.mode === "system") toGalaxy(); focusStar(at); break; }
  }
  side(); bar();
});

/* ---- END OF DAY */
$("#end-day").onclick = () => endTheDay();
async function endTheDay(times = 1, { quiet = false } = {}) {
  if (!state || busy || state.over || battle) return;
  busy = true;
  $("#end-day").classList.add("running");
  if (!quiet) sfx("batch");
  await new Promise((r) => setTimeout(r, quiet ? 0 : 60));
  const reports = [];
  try {
    for (let i = 0; i < times && !state.over; i++) {
      govern(state, you());
      const r = endDay(state, rival);
      reports.push(r);
      state.log.push(...r.news.filter((n) => isMine(n)));
    }
  } catch (e) { console.error(e); toast(e.message); }
  if (state.log.length > 400) state.log.splice(0, state.log.length - 400);
  busy = false;
  $("#end-day").classList.remove("running");
  try { localStorage.setItem(SAVE_KEY, freeze(state)); } catch { /* the save is too big, or storage is off */ }
  const last = reports[reports.length - 1];
  lastReport = reports;
  bar(); side();
  if (!quiet) afterDay(reports);
  return last;
}
/** Whether a piece of news is something your house would hear. */
function isMine(n) {
  const h = you();
  if (n.house === h.id) return true;
  if (n.kind === "contact" || n.kind === "war" || n.kind === "peace" || n.kind === "trade") return n.text.includes(h.house.short) || n.text.includes(h.house.name);
  if (n.star !== null && n.star !== undefined) return h.seen.has(n.star);
  if (n.kind === "fallen" || n.kind === "compile") return true;
  return n.house && h.relations[n.house]?.met && (n.kind === "research" ? false : true);
}
function afterDay(reports) {
  const h = you(), news = reports.flatMap((r) => r.news).filter(isMine), battles = reports.flatMap((r) => r.battles).filter((b) => b.houses.includes(h.id) || h.seen.has(b.star));
  for (const n of news.slice(-4)) toast(n.text);
  for (const n of news) {
    if (n.kind === "research" && n.house === h.id) sfx("learned");
    if (n.kind === "colony" && n.house === h.id) sfx("colony");
    if (n.kind === "war") { sfx("war"); tense(true); }
    if (n.kind === "peace") sfx("peace");
  }
  tense(Object.values(h.relations).some((r) => r.standing === "war"));
  if (state.over) { setTimeout(() => endScreen(), 600); return; }
  const offers = (state.offers ?? []).filter((o) => houseOf(state, o.from).alive);
  if (battles.length || offers.length) report(battles, offers);
  if (!h.research.target && available(h).length) openTech();
}
function report(battles, offers) {
  const h = you();
  let html = `<h2>Day ${state.day - 1}</h2>`;
  if (offers.length) html += `<h3>They ask</h3>${offers.map((o, i) => { const from = houseOf(state, o.from); return `<div class="offer"><span class="swatch" style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${css(from.house.colour)}"></span><span><b>${esc(from.house.name)}</b> ${o.what === "peace" ? "offers peace." : o.what === "trade" ? "proposes a trade pact: a tenth more credits each." : "proposes an alliance."}</span><button data-offer="${i}" data-yes="1">Accept</button><button data-offer="${i}" data-yes="0">Refuse</button></div>`; }).join("")}`;
  if (battles.length) html += `<h3>Battles</h3><div class="report">${battles.map((b, i) => { const [a, c] = b.houses.map((id) => houseOf(state, id)); return `<div class="battle"><span><b>${esc(starOf(state, b.star).name)}</b>: ${esc(a.house.short)} against ${esc(c.house.short)}. ${b.winner ? `${esc(houseOf(state, b.winner).house.short)} held the field.` : "Neither side broke."} ${b.lost[0] + b.lost[1]} ships lost.</span><button data-watch="${i}">Watch</button></div>`; }).join("")}</div>`;
  openModal(html, (e) => {
    const w = e.target.closest("[data-watch]"), o = e.target.closest("[data-offer]");
    if (w) { closeModal(); watch(battles[+w.dataset.watch]); }
    if (o) {
      const offer = offers[+o.dataset.offer], from = houseOf(state, offer.from);
      state.offers = state.offers.filter((x) => x !== offer);
      if (o.dataset.yes === "1") { setStanding(state, h.id, from.id, offer.what === "peace" ? "peace" : offer.what); sfx(offer.what === "peace" ? "peace" : "order"); toast(`${from.house.short}: ${STANDING[offer.what === "peace" ? "peace" : offer.what]}.`); }
      else { from.relations[h.id].attitude -= 6; sfx("click"); }
      o.closest(".offer").remove();
      bar(); side();
    }
  });
}

/* ---- watching a battle */
function watch(b) {
  if (!b) return;
  battle = createBattle(state, b);
  battleSpeed = 1;
  toSystem(b.star);
  ui.want = { target: [...battle.centre], yaw: battleYaw(battle), pitch: 24, dist: 62, fov: 45 };
  const [a, c] = battle.houses;
  $("#battle-a").textContent = a.house.short; $("#battle-a").style.color = css(a.house.colour);
  $("#battle-b").textContent = c.house.short; $("#battle-b").style.color = css(c.house.colour);
  $("#battle-title").textContent = `Battle at ${battle.star.name} · day ${b.day}`;
  $("#battle-hud").hidden = false;
  side();
}
function battleHud() {
  const [x, y] = battle.standing(), round = Math.max(0, Math.min(battle.fought.rounds, Math.floor((battle.t - 1.6) / 2.6) + 1));
  $("#battle-a-n").textContent = x; $("#battle-b-n").textContent = y;
  $("#battle-round").textContent = battle.done ? (battle.fought.winner ? `${houseOf(state, battle.fought.winner).house.short} held the field` : "Neither side broke") : round ? `Round ${round} of ${battle.fought.rounds}` : "The lines close";
}
function endBattle() { battle = null; $("#battle-hud").hidden = true; ui.want.target = [0, 0, 0]; ui.want.dist = systemDistance(ui.focus); side(); }
$("#battle-skip").onclick = () => { if (battle) battle.seek(battle.duration); endBattle(); };
$("#battle-fast").onclick = () => { battleSpeed = battleSpeed >= 4 ? 1 : battleSpeed * 2; $("#battle-fast").textContent = `${battleSpeed >= 4 ? 1 : battleSpeed * 2}×`; };
$("#battle-slow").onclick = () => { battleSpeed = 0.5; $("#battle-fast").textContent = "2×"; };

/* ---- sheets: research, ships, houses, the log, options */
let modalClick = null;
function openModal(html, onClick = null) { $("#modal-body").innerHTML = html; $("#modal").hidden = false; modalClick = onClick; $("#modal .close").focus(); }
function closeModal() { $("#modal").hidden = true; modalClick = null; }
$("#modal").addEventListener("click", (e) => { if (e.target === $("#modal") || e.target.closest(".close")) { closeModal(); return; } modalClick?.(e); });
for (const b of $("#menus").children) b.onclick = () => { sfx("open"); ({ tech: openTech, designs: openDesigns, houses: openHouses, log: openLog, code: openCode, options: openOptions })[b.dataset.open](); };
$("#research-button").onclick = () => { sfx("open"); openTech(); };

function openTech() {
  const h = you(), can = new Set(available(h).map((t) => t.id)), per = Math.max(0.1, h.made?.research ?? 0);
  const card = (t) => {
    const cost = techCost(t, h.known.size), known = h.known.has(t.id), now = h.research.target === t.id;
    const cls = known ? "known" : now ? "now" : can.has(t.id) ? "" : "locked";
    return `<button class="tech ${cls}" data-tech="${t.id}" ${known || !can.has(t.id) ? "disabled" : ""}><b>${esc(t.name)}</b>${esc(t.what)}<small>${known ? "known" : `${fmt(cost)}${h.made?.research > 0 ? ` · ${Math.max(1, Math.ceil(((now ? cost - h.research.points : cost)) / per))} days` : ""}`}</small></button>`;
  };
  const html = `<h2>Research</h2><div class="sub">${fmt(h.made?.research ?? 0)} research a day, from your scientists. Choose what they study next.</div>
    <div class="tree">${FIELDS.map((f) => `<div class="field"><h4>${esc(f.name)}<small>${esc(f.what)}</small></h4>${TECHS.filter((t) => t.field === f.id).map(card).join("")}</div>`).join("")}</div>
    <div class="final"><h3>To win by knowledge: three fields learned to their end, then</h3>${card(techById("compile"))}</div>`;
  openModal(html, (e) => { const t = e.target.closest("[data-tech]"); if (!t || t.disabled) return; chooseResearch(state, h, t.dataset.tech); sfx("pick"); bar(); openTech(); });
}

let draft = null;
function openDesigns() {
  const h = you();
  draft ??= { hull: h.ab.hulls[h.ab.hulls.length - 1], guns: 2, armour: 1, ward: false, name: "" };
  const hull = hullById(draft.hull);
  draft.guns = Math.min(draft.guns, hull.slots); draft.armour = Math.min(draft.armour, hull.slots - draft.guns - (draft.ward ? 1 : 0));
  if (slotsUsed(draft) > hull.slots) draft.ward = false;
  const s = shipStats(draft, h.ab, h.house), free = hull.slots - slotsUsed(draft);
  const html = `<h2>Ships</h2><div class="sub">Every ship takes your newest guns, wards and armour when it is built, and again whenever it rests at a shipyard after you learn better.</div>
    <h3>Your designs</h3><div class="designs">${h.designs.map((d) => { const x = shipStats(d, h.ab, h.house), ok = !d.hull || h.ab.hulls.includes(d.hull); return `<div class="design"><b>${esc(d.name)}</b>${d.id.startsWith("u") ? ` <button class="small" data-drop="${d.id}">Retire</button>` : ""}<div class="numbers">${d.role ? esc(ROLES[d.role].what) : `${hullById(d.hull).name} · ${x.guns} guns × ${x.damage} · ${x.hp} to break${x.ward ? ` · ward ${x.ward}` : ""}`}</div><div class="numbers">costs ${x.cost} · upkeep ${x.upkeep}${ok ? "" : " · needs a better yard"}</div></div>`; }).join("")}</div>
    <h3>A new design</h3>
    <div class="maker">
      <span>Hull</span><div class="hulls">${HULLS.map((x) => `<button data-hull="${x.id}" aria-pressed="${draft.hull === x.id}" ${h.ab.hulls.includes(x.id) ? "" : "disabled"} title="${x.slots} slots, ${x.hp} to break, dodges ${x.dodge}">${x.name} · ${x.slots}</button>`).join("")}</div>
      <span>Guns</span><div class="stepper"><button data-step="guns" data-by="-1">−</button>${draft.guns}<button data-step="guns" data-by="1" ${free ? "" : "disabled"}>+</button><span class="sub">${esc(h.ab.weaponName)}, ${s.damage} a shot</span></div>
      <span>Armour</span><div class="stepper"><button data-step="armour" data-by="-1">−</button>${draft.armour}<button data-step="armour" data-by="1" ${free ? "" : "disabled"}>+</button><span class="sub">${h.ab.armour} each</span></div>
      <span>Ward</span><div class="stepper"><button data-ward="1" aria-pressed="${draft.ward}" ${h.ab.ward ? "" : "disabled"}>${draft.ward ? "Fitted" : "None"}</button><span class="sub">${h.ab.ward ? `takes ${h.ab.ward} off every shot` : "learn Deflector Mesh"}</span></div>
      <span>Name</span><input id="design-name" value="${esc(draft.name)}" placeholder="${esc(`${h.house.short} ${hull.name}`)}" maxlength="24">
      <span></span><div class="numbers sub">${slotsUsed(draft)} of ${hull.slots} slots · ${s.hp} to break · costs ${s.cost} · upkeep ${s.upkeep}</div>
      <span></span><div><button class="big" data-save="1" style="padding:8px 18px;font-size:13px">Add the design</button></div>
    </div>`;
  openModal(html, (e) => {
    const t = e.target.closest("button");
    if (!t || t.disabled) return;
    draft.name = $("#design-name")?.value ?? draft.name;
    if (t.dataset.hull) draft.hull = t.dataset.hull;
    if (t.dataset.step) draft[t.dataset.step] = Math.max(0, draft[t.dataset.step] + +t.dataset.by);
    if (t.dataset.ward) draft.ward = !draft.ward;
    if (t.dataset.drop) h.designs = h.designs.filter((d) => d.id !== t.dataset.drop);
    if (t.dataset.save) {
      if (!draft.guns && !draft.armour) { sfx("no"); return; }
      const name = draft.name.trim() || `${h.house.short} ${hullById(draft.hull).name}${h.designs.filter((d) => d.hull === draft.hull).length ? ` ${h.designs.filter((d) => d.hull === draft.hull).length + 1}` : ""}`;
      h.designs.push({ id: `u${state.nextId++}`, name, hull: draft.hull, guns: draft.guns, armour: draft.armour, ward: draft.ward });
      draft.name = ""; toast(`${name} can be built at any shipyard.`); sfx("order"); side();
    }
    sfx("click"); openDesigns();
  });
}

function openHouses() {
  const h = you(), me = summary(state, h);
  const rows = state.houses.slice(1).map((o) => {
    const r = h.relations[o.id], them = summary(state, o);
    if (!o.alive) return `<tr><td><span class="swatch" style="background:${css(o.house.colour)}"></span>${esc(o.house.name)}</td><td colspan="4" class="sub">fallen</td></tr>`;
    if (!r.met) return `<tr><td><span class="swatch" style="background:#444"></span><span class="sub">a house you have not met</span></td><td colspan="4"></td></tr>`;
    const mood = o.relations[h.id].attitude, w = Math.min(50, Math.abs(mood) / 2);
    const acts = r.standing === "war" ? `<button class="small" data-ask="peace" data-house="${o.id}">Ask for peace</button>` : `${r.standing === "peace" ? `<button class="small" data-ask="trade" data-house="${o.id}">Trade pact</button>` : ""}${r.standing !== "alliance" ? `<button class="small" data-ask="alliance" data-house="${o.id}">Alliance</button>` : ""}<button class="small" data-war="${o.id}">Declare war</button>`;
    return `<tr><td><span class="swatch" style="background:${css(o.house.colour)}"></span><b>${esc(o.house.name)}</b><div class="sub">${esc(o.house.leader)} · ${esc(o.house.trait)}</div></td>
      <td class="${r.standing === "war" ? "bad" : r.standing === "peace" ? "" : "good"}">${STANDING[r.standing]}</td>
      <td><span class="mood"><div style="left:${mood < 0 ? 50 - w : 50}%;width:${w}%;background:${mood < 0 ? "var(--red)" : "var(--green)"}"></div></span></td>
      <td class="sub">${them.worlds} worlds · ${fmt(them.pop)}m · ${them.ships} ships (power ${Math.round(them.power)}) · ${o.known.size} learned</td><td class="acts">${acts}</td></tr>`;
  }).join("");
  const html = `<h2>Houses</h2><div class="sub">You: ${me.worlds} worlds, ${fmt(me.pop)}m people, ${me.ships} ships (power ${Math.round(me.power)}), ${h.known.size} learned. The bar is what they think of you.</div>
    <table class="houses"><tr><th>House</th><th>Standing</th><th>Mood</th><th>Their strength</th><th></th></tr>${rows}</table><p id="answer" class="note"></p>`;
  openModal(html, (e) => {
    const t = e.target.closest("button"); if (!t) return;
    const o = houseOf(state, t.dataset.house ?? t.dataset.war);
    if (t.dataset.war) { setStanding(state, h.id, o.id, "war"); o.relations[h.id].attitude -= 30; sfx("war"); tense(true); state.log.push({ day: state.day, text: `You declared war on the ${o.house.name}.`, kind: "war", house: h.id }); toast(`War with the ${o.house.name}.`); openHouses(); side(); return; }
    const ask = t.dataset.ask, said = consider(state, o, h, ask);
    if (said.yes) { setStanding(state, h.id, o.id, ask === "peace" ? "peace" : ask); sfx(ask === "peace" ? "peace" : "order"); state.log.push({ day: state.day, text: `The ${o.house.name} agreed: ${STANDING[ask === "peace" ? "peace" : ask].toLowerCase()}.`, kind: ask, house: h.id }); tense(Object.values(h.relations).some((r) => r.standing === "war")); openHouses(); }
    else { sfx("no"); $("#answer").textContent = `${o.house.leader}: “${said.why}”`; }
  });
}

function openLog() {
  const list = (state.log ?? []).slice().reverse();
  openModal(`<h2>Log</h2><div class="sub">What your house heard, newest first.</div><ul class="log">${list.map((n) => `<li class="${n.kind}"><span class="d">Day ${n.day}</span><span>${esc(n.text)}</span>${n.star !== null && n.star !== undefined ? `<button class="small" data-star="${n.star}">Go</button>` : "<span></span>"}</li>`).join("") || "<li><span></span><span class=sub>Nothing yet.</span></li>"}</ul>`, (e) => {
    const t = e.target.closest("[data-star]"); if (!t) return; closeModal(); if (ui.mode === "system") toGalaxy(); focusStar(+t.dataset.star);
  });
}

function openOptions() {
  openModal(`<h2>Options</h2>
    <div class="maker"><span>Sound</span><div><button data-o="sound" aria-pressed="${soundOn()}">${soundOn() ? "On" : "Off"}</button></div>
    <span>Music</span><input type="range" min="0" max="1" step="0.05" value="0.45" data-o="music">
    <span>Picture</span><div class="hulls">${["auto", "0.5", "0.75", "1"].map((q) => `<button data-o="quality" data-q="${q}" aria-pressed="${quality === q}">${q === "auto" ? "Auto" : `${Math.round(+q * 100)}%`}</button>`).join("")}</div>
    <span>Game</span><div class="hulls"><button data-o="title">Back to the title</button><button data-o="days">Run 5 days</button></div></div>
    <p class="sub">The game is saved after every day, in this browser.</p>`, (e) => {
    const t = e.target.closest("[data-o]"); if (!t) return;
    if (t.dataset.o === "sound") { startSound(); setSound(!soundOn()); openOptions(); }
    if (t.dataset.o === "quality") { quality = t.dataset.q; localStorage.setItem("column-72 quality", quality); openOptions(); }
    if (t.dataset.o === "title") { closeModal(); toTitle(); }
    if (t.dataset.o === "days") { closeModal(); endTheDay(5); }
  });
  $("#modal-body input[data-o=music]").oninput = (e) => { startSound(); setMusic(+e.target.value); };
}

function endScreen() {
  const o = state.over, h = you(), won = o.winner === h.id, w = houseOf(state, o.winner);
  $("#end-title").textContent = won ? (o.how === "compile" ? "THE LAST COMPILE" : "ALONE PAST THE MARGIN") : "END OF FILE";
  $("#end-text").textContent = won
    ? (o.how === "compile" ? `On day ${o.day} the ${h.house.name} ran every record in the galaxy as one program, and it ended normally. You won.${edits ? ` You changed the COBOL ${edits} time${edits > 1 ? "s" : ""} along the way.` : ""}` : `By day ${o.day} every other house had fallen. The galaxy past column 72 is yours.`)
    : (o.how === "compile" ? `On day ${o.day} the ${w.house.name} ran The Last Compile first.` : `The ${h.house.name} has fallen. ${w ? `The ${w.house.name} leads what is left.` : ""}`);
  $("#end").hidden = false;
  localStorage.removeItem(SAVE_KEY);
  stopMusic();
}

/* ---- the COBOL panel */
let open = "ECONOMY", dialsOf = "", dialsNow = [];
const say = (message, bad = false) => { $("#said").textContent = message; $("#said").className = bad ? "bad" : ""; };
const page = editor($("#src"), { label: "COBOL source", onChange: changed });
async function run(name, source) {
  try {
    const p = PROGRAMS.find((x) => x.name === name);
    if (p?.cpu) {
      const made = await checkedRule(name, source);
      if (sources[name] !== source) return null;
      cobol[name] = made;
      if (state) state.cobol = cobol;
    } else if (stage) {
      const { ok, error } = stage.edit(passes({ ...running, [name]: source }));
      if (!ok) return error;
    } else compile(source, { books: { ...engineSources.books, ...ownBooks }, memory: true });
  } catch (e) {
    return { message: e.message, line: e instanceof CobolError ? e.line : 0, file: e.file };
  }
  if (running[name] !== source) edits++;
  running[name] = source;
  return null;
}
async function changed(source) {
  const name = open;
  sources[name] = source;
  const t0 = performance.now(), wrong = await run(name, source);
  if (sources[name] !== source) return;
  mine();
  if (name !== open) return;
  if (wrong) {
    page.mark(wrong.file === name || wrong.file === `${name}.cob` || !wrong.file ? wrong.line : 0);
    say(`${wrong.line ? `Line ${wrong.line}: ` : ""}${wrong.message} The last version that worked is still running.`, true);
    sfx("no");
  } else {
    page.mark(0);
    const p = PROGRAMS.find((x) => x.name === name);
    say(source === original[name] ? "This is the original." : `Compiled in ${Math.max(1, Math.round(performance.now() - t0))} ms. ${p.cpu ? "It runs from the next END OF DAY." : "Running."}`);
    sfx("click");
    drawDials();
  }
}
function mine() { for (const btn of $("#tabs").children) btn.classList.toggle("mine", sources[btn.dataset.name] !== original[btn.dataset.name]); $("#revert").disabled = sources[open] === original[open]; }
function drawDials() {
  let dials = [];
  const p = PROGRAMS.find((x) => x.name === open);
  try { dials = compile(running[open], p.cpu ? { target: "js" } : { books: { ...engineSources.books, ...ownBooks, SHAPES: "" }, memory: true, dials: true }).dials.filter((d) => d.min !== null && d.max !== null); } catch { dials = []; }
  const shape = open + dials.map((d) => [d.name, d.min, d.max]).join();
  if (shape !== dialsOf) {
    dialsOf = shape;
    $("#dials").replaceChildren(...dials.map((d) => {
      const label = document.createElement("label"), out = document.createElement("output"), slider = document.createElement("input");
      slider.type = "range"; slider.min = d.min; slider.max = d.max; slider.step = d.type === "int" ? 1 : (d.max - d.min) / 400; slider.dataset.name = d.name;
      slider.addEventListener("input", () => {
        const now = dialsNow.find((x) => x.name === d.name);
        if (!now || page.waiting) return;
        page.set(withDial(running[open], now, +slider.value), { keep: true });
        changed(page.text);
      });
      label.append(d.name, out, slider);
      return label;
    }));
  }
  dialsNow = dials;
  for (const d of dials) {
    const slider = $(`#dials input[data-name="${CSS.escape(d.name)}"]`);
    if (document.activeElement !== slider) slider.value = d.value;
    slider.previousElementSibling.textContent = d.type === "int" ? d.value : (+d.value).toFixed(2).replace(/\.?0+$/, "");
  }
}
function show(name) {
  page.flush();
  open = name;
  for (const btn of $("#tabs").children) btn.setAttribute("aria-selected", btn.dataset.name === name);
  $("#code-what").textContent = PROGRAMS.find((x) => x.name === name).what;
  page.set(sources[name]);
  mine();
  if (sources[name] !== running[name]) changed(sources[name]);
  else { say(`${sources[name].trimEnd().split("\n").length} lines of COBOL. Change any of them.`); drawDials(); }
  const at = sources[name].split("\n").findIndex((l) => /Change these while it plays/.test(l));
  if (at > 0) page.show(at + 6);
}
$("#tabs").replaceChildren(...PROGRAMS.map(({ name, cpu: onCpu }) => {
  const btn = document.createElement("button");
  btn.type = "button"; btn.role = "tab"; btn.dataset.name = name; btn.textContent = name;
  if (!onCpu) { btn.classList.add("gpu"); btn.title = "Runs on your graphics card"; } else btn.title = "Runs on the CPU: the rules";
  btn.onclick = () => show(name);
  return btn;
}));
$("#revert").onclick = () => { page.set(original[open], { keep: true }); changed(original[open]); };
function openCode() { $("#code").hidden = !$("#code").hidden; if (!$("#code").hidden) show(open); }
$("#code-close").onclick = () => { $("#code").hidden = true; };
$("#screen").addEventListener("webglcontextlost", () => sorry("The graphics card gave up. Reload the page to go on: the game is saved."));

/* ---- go */
show("ECONOMY");
$("#code").hidden = true;
$("#loading").classList.add("gone");
setTimeout(() => { $("#loading").hidden = true; }, 600);
requestAnimationFrame(frame);
if (params.has("play")) begin(newGame({ seed: params.get("seed") ?? "column 72", size: params.get("size") ?? "medium", rivals: 3, house: params.get("house") ?? "ledgerine" }, cobol));

// For site/check.mjs: what is on the page, and ways to move the game on without waiting.
window.column72 = {
  ready: true, stage, engine, render, ui, begin, show, toSystem, toGalaxy, focusStar, watch, openTech, openHouses, openDesigns,
  get state() { return state; }, get mode() { return mode; }, get battle() { return battle; }, get page() { return page; }, get report() { return lastReport; },
  endDay: (n = 1) => endTheDay(n, { quiet: true }),
  /** Make the nearest rival go to war with you, and put a fleet of theirs at your home, so that a battle comes tonight. */
  provoke() {
    const h = you(), home = state.colonies.get(h.capital).planet.star, them = state.houses.find((o) => o !== h && o.alive);
    for (const [x, y] of [[h, them], [them, h]]) { x.relations[y.id].met = true; }
    setStanding(state, h.id, them.id, "war");
    const f = { id: `f${state.nextId++}`, house: them.id, star: home, route: [], lane: null, progress: 0, ships: [], orders: null };
    for (let i = 0; i < 4; i++) f.ships.push({ id: `s${state.nextId++}`, design: "d-frigate", name: "Picket", role: null, hull: "frigate", hp: 24, max: 24, ward: 0, guns: 2, damage: 4, pierce: 0, aim: 60, dodge: 14, troops: 0, upkeep: 0.75, cost: 22, built: state.day });
    state.fleets.push(f);
    const mine = state.fleets.find((g) => g.house === h.id && g.star === home) ?? (() => { const g = { id: `f${state.nextId++}`, house: h.id, star: home, route: [], lane: null, progress: 0, ships: [], orders: null }; state.fleets.push(g); return g; })();
    for (let i = 0; i < 3; i++) mine.ships.push({ id: `s${state.nextId++}`, design: "d-frigate", name: "Picket", role: null, hull: "frigate", hp: 24, max: 24, ward: 0, guns: 2, damage: 7, pierce: 0, aim: 70, dodge: 14, troops: 0, upkeep: 0.75, cost: 22, built: state.day });
    return them.id;
  },
  /** The picture as it is now, as bytes, read in the same task as a frame drawn for it. */
  snapshot() { tick(0); return stage.read(); },
  /** What the checks print when a picture comes out black. */
  look() {
    tick(0);
    const stats = (name) => { try { const px = stage.read(name); let lo = Infinity, hi = -Infinity, sum = 0, bright = 0; for (let i = 0; i < px.length; i += 4) { const v = (px[i] + px[i + 1] + px[i + 2]) / 3; sum += v; lo = Math.min(lo, v); hi = Math.max(hi, v); if (v > 0.1) bright++; } return { mean: +(sum / (px.length / 4)).toFixed(4), lo: +lo.toFixed(3), hi: +hi.toFixed(3), lit: +(bright / (px.length / 4)).toFixed(4) }; } catch (e) { return e.message; } };
    return { fade, failing, direct: stage.direct, size: stage.size, scale: stage.scale, cam: ui.cam, PLATE: stats("PLATE"), "GLOW-A": stats("GLOW-A"), "GLOW-F": stats("GLOW-F"), SCREEN: stats("SCREEN") };
  },
};
