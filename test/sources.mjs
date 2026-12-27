// The COBOL, read from the repository as the page reads it over the network.
import { readFileSync } from "node:fs";
import { compileRule } from "../app/cpu.js";

export const root = new URL("..", import.meta.url).pathname;
export const read = (p) => readFileSync(root + p, "utf8");
export const rules = () => ({ ECONOMY: compileRule("ECONOMY", read("cobol/ECONOMY.cbl")), BATTLE: compileRule("BATTLE", read("cobol/BATTLE.cbl")) });
