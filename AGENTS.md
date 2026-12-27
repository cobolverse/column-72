# Working on Column 72

- The page is static: `index.html` imports `app/main.js`, which compiles `cobol/` with the vendored cob3d and cobgl.
- Game state is plain JSON (`app/game.js`); `app/save.js` freezes it to localStorage. Anything random goes through the
  galaxy's seeded `random()` so a save replays the same.
- `ECONOMY.cbl` and `BATTLE.cbl` run on the CPU through cobgl's js target; their tables arrive as typed arrays.
- COBOL lines stay within column 72. Reserved words (SPACE, DETAIL) break the build. Avoid `**` with a negative base.
- Before a PR: `npm test`, then `sh site/build.sh _site && node site/check.mjs _site`. CI also plays it on Direct3D 11.
- `tools/look.mjs` renders galaxy, system and battle views without a GPU; use it to look before pushing.
- Engine changes belong in cobolverse/cob3d; re-vendor after they merge and update `vendor/cob3d/VERSION`.
