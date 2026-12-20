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
