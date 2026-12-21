# Private verification

Run from the repo root. The game has no runtime dependencies. Keep generated files outside `dist` and serve only on loopback if using a server.

```sh
node --test
mkdir -p playtest/baseline
git archive bc0b28d dist | tar -x -C playtest/baseline
node tools/compare-classic.cjs playtest/baseline/dist
npm install --prefix playtest/qa --no-fund --no-audit @napi-rs/canvas@1.2.1 jsdom@31.3.0
export NODE_PATH="$PWD/playtest/qa/node_modules"
node tools/playtest.cjs snap playtest/baseline/dist playtest/before
node tools/playtest.cjs snap dist playtest/after
node --expose-gc tools/playtest.cjs play dist playtest/after
node tools/playtest.cjs bench playtest/baseline/dist playtest/before
node tools/playtest.cjs bench dist playtest/after
```

Use Node 24 for the optional tools. Run timing passes serially on the same machine. Compare p95 intervals, frames over 50 ms and the corresponding PNGs. Flag a p95 increase over 10%, unreadable hazards at 360 px or sustained growth across ten resets. The native Canvas harness runs the shipped scripts and reads pixels back from Skia. Its DOM supplies a fixed canvas size, synthetic events and a paced frame callback. PNGs omit HTML elements such as captions. The rear, opening and north positions are inspection poses. The drive and turn images come from play.

Use `LCR_BROWSER=chrome` to run the browser check with an installed copy of Chrome. For the default browser check, with Playwright Core and its Chromium headless shell installed and on the module path, run `node tools/browser.cjs dist playtest/browser`. The script opens only local files, emulates touch at 360 px, uses keyboard at 1280 px and saves full-page captures. A browser run requires permission to launch its helper processes. Physical controls and audio still need hands-on verification.

## Circuit and drive-in

```sh
node --expose-gc tools/playtest.cjs drive dist playtest/drive driveArena
node --expose-gc tools/playtest.cjs ladder dist playtest/circuit
node tools/playtest.cjs bench dist playtest/drive driveArena
node tools/playtest.cjs bench playtest/baseline/dist playtest/mall-before mallArena
node tools/playtest.cjs bench dist playtest/mall finale
```

The ladder replay selects Free Sample and presses the circuit button. The driver steers, accelerates and fires with keyboard events. It adjusts its heading ten times per second to lead moving targets. It checks three elimination wins and returns to the garage without setting health, moving cars or forcing results. For timing only, the finale benchmark selects the third encounter directly. Park, drive-in and mall seeds are 9617, 8730 and 413 respectively. This harness requires no game-side test switches. Results and limitations are in [the circuit notes](after-hours-circuit.md).

## Full maps and scenery

Run `node --test tests/scenery.test.cjs` to check that all placements are ready on arena selection and reused on retry. The tests also compare signs, trees and facades across approach distances and check floor tiles near the expanded map edges. In WebGL the Chrome pass below counts fixed geometry and texture uploads before the first frame, on map selection, during a drive, on camera switches and on retry.

Run `node --test tests/expanded.test.cjs` for the spatial checks. These exercise the road widths, routes, three starting grids, pickups, jump landings, two-way bridges and the transfers. The earlier scripts select Compact to retain their original driving lines.

With the optional Playwright dependency and local Chrome, run `node tools/arenas.cjs dist/index.html playtest/arenas`. The pass drives the full maps, checks the interactive chart at five viewport sizes, tests keyboard, touch and simulated gamepad input, then exercises a retry and stage changes. The latter checks trigger knockouts directly. Use a separate driving pass to assess match balance.

### Editing the landmark library

The editable Blender source has a scene called Roadside collection and three separate layout scenes. Mesh instances in the layouts share their data with the collection. Edit vertices in the source mesh and keep the material names as six hex digits, optionally prefixed with `+` for a light. The web game caches the resulting vertices and uses the placements from `dist/arenas.js`. The scene blockouts are an editing aid. The roadway geometry and collision definitions in the game remain authoritative.

```sh
blender -b Last-Car-Running-Worlds.blend --python-exit-code 1 --python tools/export-landmarks.py -- dist/landmark-meshes.js
```
