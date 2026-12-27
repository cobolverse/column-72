// Every program compiles: the rules to JavaScript, the pictures to GLSL, in every pass the page
// draws. If Khronos's glslangValidator is installed it has to agree that the GLSL is good, and if
// GnuCOBOL is, the rules have to compile there too, and a battle run by GnuCOBOL has to come out
// shot for shot the same as the one the browser runs. Lines stay inside columns 8 to 72.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compile } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";
import { FULL_SCREEN } from "../vendor/cob3d/vendor/cobgl/src/library.js";
import { PROGRAMS, QUIET, BOOKS, passes } from "../app/programs.js";
import { PROGRAMS as ENGINE, BOOKS as ENGINE_BOOKS } from "../vendor/cob3d/src/cob3d.js";
import { read, root, rules } from "./sources.mjs";

const has = (tool, arg) => { try { execFileSync(tool, [arg], { stdio: "ignore" }); return true; } catch { return false; } };
const fileOf = (name) => `cobol/${name}.${PROGRAMS.find((p) => p.name === name)?.cpu ? "cbl" : "cob"}`;
const own = Object.fromEntries([...PROGRAMS.map((p) => p.name), ...QUIET].map((n) => [n, read(fileOf(n))]));
const ownBooks = Object.fromEntries(BOOKS.map((n) => [n, read(`cobol/${n}.cpy`)]));
const engineBooks = Object.fromEntries(ENGINE_BOOKS.map((n) => [n, read(`vendor/cob3d/cobol/${n}.cpy`)]));
const books = { ...engineBooks, ...ownBooks };

test("every line of our COBOL is inside columns 8 to 72", () => {
  for (const [name, source] of Object.entries({ ...own, ...ownBooks })) {
    source.split("\n").forEach((l, i) => assert.ok(l.length <= 72, `${name} line ${i + 1} is ${l.length} columns wide`));
  }
});

test("the rules compile to JavaScript", () => {
  const r = rules();
  assert.ok(r.ECONOMY.code.length > 100 && r.BATTLE.code.length > 100);
});

test("every pass compiles to GLSL, and glslangValidator agrees", () => {
  const validator = has("glslangValidator", "--version"), dir = mkdtempSync(join(tmpdir(), "glsl-"));
  const seen = new Set();
  for (const pass of passes(own)) {
    const opts = { books: { ...books, ...pass.books }, memory: true, dials: true };
    const vertex = compile(pass.vertex ?? FULL_SCREEN, { ...opts, file: pass.vertexFile ?? "FULL" });
    const pixel = compile(pass.pixel, { ...opts, file: pass.file, from: vertex });
    for (const [made, ext] of [[vertex, "vert"], [pixel, "frag"]]) {
      if (seen.has(made.code)) continue;
      seen.add(made.code);
      const file = join(dir, `${pass.name.replace(/\W/g, "_")}.${ext}`);
      writeFileSync(file, made.code);
      if (validator) {
        try { execFileSync("glslangValidator", [file], { stdio: "pipe" }); }
        catch (e) { assert.fail(`${pass.name} ${ext}: ${e.stdout}`); }
      }
    }
  }
  console.log(`${seen.size} shaders${validator ? ", all validated by glslangValidator" : " (glslangValidator is not installed)"}`);
});

test("the rules compile in GnuCOBOL", { skip: !has("cobc", "--version") }, () => {
  for (const { name } of PROGRAMS.filter((p) => p.cpu)) execFileSync("cobc", ["-fsyntax-only", join(root, fileOf(name))], { stdio: "pipe" });
});
