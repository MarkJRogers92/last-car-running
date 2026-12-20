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

For the additional browser check, with Playwright Core and its Chromium headless shell installed and on the module path, run `node tools/browser.cjs dist playtest/browser`. The script opens only local files, emulates touch at 360 px, uses keyboard at 1280 px and saves full-page captures. A browser run requires permission to launch its helper processes. Physical controls and audio still need hands-on verification.
