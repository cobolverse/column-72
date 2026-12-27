# Column 72

A turn-based 4X space strategy game where the economy, the battles and every pixel are COBOL, built on
[cob3d](https://github.com/cobolverse/cob3d). COBOL ignores everything past column 72; the houses of this galaxy are
racing to write past it.

**Play it: [cobolverse.github.io/column-72](https://cobolverse.github.io/column-72/)**

![A spiral galaxy of stars joined by lanes](docs/card.jpg)

## The game

Pick one of six houses and start from a single home world. Explore along the lanes between stars, settle worlds with
arks, build up colonies, research six fields, design ships from hulls and parts, trade or ally with the other houses, and
go to war with the ones in your way. Every night the batch runs: each colony's books are closed by `ECONOMY.cbl`, research
adds up, fleets move a lane at a time, and any fleets that meet fight with `BATTLE.cbl`. You can watch each fight
replayed in 3D, shot by shot, from the log the COBOL wrote.

You win by researching **The Last Compile**, by being the last house standing, or by holding the most when the galaxy
runs out of days.

| House | Good at | Home climate |
| --- | --- | --- |
| Ledgerine | credits | verdant |
| Vellum | research, slow to grow | frost |
| Korr | growth and industry, poor at research | jungle |
| Tidemark | food | ocean |
| Ferric | industry; eats nothing and grows no food | rock |
| Ashen | attack and ground troops, short of credits | ash |

![A colony seen from its system](docs/world.jpg)

Controls: drag to turn the view, right-drag or two fingers to pan, wheel or pinch to zoom. Click a star to look at it,
double-click to go into its system. Enter ends the day, G switches between the galaxy and a system, R opens research,
Esc goes back.

## Everything is COBOL

The programs in `cobol/` are compiled by [cobgl](https://github.com/cobolverse/cobgl) when the page loads. The COBOL
button opens each one: edit a line or drag a dial and the next night, or the next frame, runs your version.

| Program | What it does |
| --- | --- |
| `ECONOMY.cbl` | One colony's night: shares workers between farms, industry and labs, counts what was made, grows or starves the population |
| `BATTLE.cbl` | A whole fleet battle, round by round, with its own random numbers, writing a log of every shot |
| `PLANET.cob` | Paints every world from value noise: seas, ice caps, dunes, ash and lava, gas bands, clouds, city lights at night, the air at the rim |
| `HULL.cob` | Paints the ships by what they are made of, lit by cob3d's GGX `LIGHTING` |
| `CRAFT.cob` | Places every star, world, ship and station, one draw per shape, instanced |
| `NEBULA.cob` | The dust clouds and distant stars behind everything |
| `GLOWS.cob`, `FLARE.cob` | Star glare, lanes, territory, beams, shots and explosions |
| `BRIGHT.cob`, `BLUR.cob`, `FINISH.cob` | Bloom and the final grade |

The rest (galaxy making, the AI houses, research, diplomacy, the screens) is JavaScript in `app/`.

![A battle above a white star](docs/battle.jpg)

## Run it

It is a static page with no build step:

```sh
python3 -m http.server   # then open http://localhost:8000/
```

## Checks

```sh
npm test                                              # programs compile to GLSL and GnuCOBOL, every house's game plays to the end
sh site/build.sh _site && node site/check.mjs _site   # plays the site in Chrome, at a desktop size and a phone's
node tools/look.mjs out.png galaxy|system|battle      # draws a picture without a GPU, with cob3d's reference renderer
```

`npm test` uses `glslangValidator` and `cobc` when they are installed. `site/check.mjs` needs `playwright-core` and a
Chrome. CI runs it on Linux with SwiftShader and on Windows with ANGLE's Direct3D 11 backend (WARP).

`vendor/cob3d` is cob3d at the commit named in `vendor/cob3d/VERSION`; engine changes go to cob3d first.

## Credits

Code under the MIT license. Fonts: Unbounded, IBM Plex Sans Condensed and IBM Plex Mono, under the SIL Open Font
License. The houses, worlds, ships, music and rules are original to this game. The post-processing and ship pipeline
come from [Star Cob 3D](https://github.com/cobolverse/star-cob-3d).
