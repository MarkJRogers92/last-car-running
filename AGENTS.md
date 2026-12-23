# AGENTS.md — Last Car Running

Guide for any coding agent or AI harness editing, testing, or publishing this repository.

## Architecture & Layout

Plain HTML, CSS, and vanilla JavaScript. **No bundler, no package install, no build step required.**

| Path | Responsibility |
| --- | --- |
| `dist/index.html`, `dist/style.css` | Garage, HUD, kill feed, tactics bar, help manual, responsive layout, build label, and `?v=N` cache keys |
| `dist/game.js` | Input (keyboard/touch/gamepad), loop, HUD, kill feed, screen shake accumulator, pause, results, tactical renderer |
| `dist/world.js` | Pure simulation: vehicles, weapons (`standard`, `weapon`, `seeker`, `scatter`, `napalm`, `mortar`), Breaker, energy attacks (`freeze`, `shield`, `mine`), statuses (`burning`, `frozen`, `shield`), AI, barrels, collisions |
| `dist/shows.js`, `dist/show-fx.js` | Arena events: rules (timing, damage, dodging, warnings, map marks, `mayhem` mutator) and how they are drawn |
| `dist/arenas.js` | Full-map bounds, districts, roads, bridges, jumps, portals, breakable shutters, pickups, and explosive FUEL barrels |
| `dist/atlas.js` | North-up radar, interactive pause map, route pins, and pickup/barrel icons |
| `dist/scene3d.js` | Chase camera, 3D geometry, dynamic combat lights, scorch decals, fire/smoke/ice/shield FX, weather, reticle telemetry, Canvas 2D fallback |
| `dist/roadgl.js` | WebGL 2 pipeline: road/puddle reflections, `flashPos[8]`/`flashCol[8]` dynamic point lights, `storm` flash, preloaded static scenery buffers, additive `adds` blend pass, surface kinds set with `gpu.body(on,kind)` (8 shop room, 9 lit window, 10–17 texture layer, 18–19 timber deck with its boards across or along), and `pacer()`, which lowers the drawing size when frames run late |
| `dist/sky.js`, `dist/materials.js`, `dist/dressing.js` | Sky painter (one GLSL painting per arena, baked when the arena loads), embedded surface textures (made by `tools/build37-materials.py`), and static roof/wall/skyline dressing recorded once per map |
| `dist/streets.js`, `dist/landmarks.js`, `dist/landmark-meshes.js` | Full-map blocks, animated landmarks, and exported Blender geometry |
| `dist/sound.js` | Opt-in procedural Web Audio synthesizer (single continuous engine oscillator + one-shot SFX) |
| `tests/` | Node test runner suite (`node --test`), 401 tests in Build 53 |
| `tools/` | Blender exporter and optional browser/playtest helpers |
| `docs/` | Driver guide (`after-hours-circuit.md`) and playtest docs |

Script load order in `dist/index.html` must remain:
`arenas.js` → `shows.js` → `world.js` → `sky.js` → `materials.js` → `effects.js` → `roadgl.js` → `car-meshes.js` → `landmarks.js` → `landmark-meshes.js` → `streets.js` → `dressing.js` → `show-fx.js` → `scene3d.js` → `sound.js` → `atlas.js` → `game.js`.

## Run & Test

```sh
# Local server (works offline; no dependencies)
python3 -m http.server 4189 --bind 127.0.0.1 --directory dist

# Automated checks (Node.js 24)
node --test
git diff --check
```

## Critical Test Invariants to Preserve

1. **Source-patched exports / functions**:
   - Keep `root.LCR3D={draw};` verbatim near the end of `dist/scene3d.js` (matched by `tests/scene.test.cjs` and `tests/supplies.test.cjs`).
   - Keep top-level `damageStage`, `floorLight`, `bendPanel`, `linedUp`, and `cam` in `dist/scene3d.js`.
   - Keep `function ground(x,y,a,b,z,...){` and the 55-unit `z===.007` tile grid anchored to `bounds.left+1` (`tests/scenery.test.cjs`).
   - Keep `function drawImpactOverlay(...)` as the **very last function** in `dist/game.js`, self-contained with no outer variable references (`tests/impact-overlay.test.cjs`).
2. **Purity & camera contract**:
   - `LCR3D.draw()` must **never** mutate simulation state `s` (`JSON.stringify(s)` identical before/after). Keep render-side decals/trails in `WeakMap`s.
   - Keep `if(mode==='playing'||dirty)` verbatim in `dist/game.js` so idle/garage/pause frames do not redraw.
   - Apply screen shake and boost FOV punch only to `cx`, `cy`, `f` — never to `cam.x`, `cam.y`, `cam.z`, `cam.back`, `cam.a`.
3. **Minimal test DOM / Canvas / Audio shims**:
   - Guard optional globals (`root.LCRRoad?.`, `root.LCRStreets?.`, `root.LCRPlaces?.`, `root.Wreck?.`, `gpu?.`) in `dist/scene3d.js`.
   - Every numeric argument passed to Canvas 2D context methods must be finite.
   - In `dist/game.js`, fetch elements via `$(id)` and stick to `textContent`, `hidden`, `setAttribute`, `style.setProperty`, `classList.add/remove/contains` (avoid `innerHTML`, `querySelector`, `classList.toggle`).
   - In `dist/sound.js`: allocate no `AudioContext` before explicit opt-in, keep **exactly one** continuous oscillator `.start()` for the engine voice, and feature-guard `createBuffer`, `createBiquadFilter`, `createStereoPanner`, and `createPeriodicWave`.
4. **Compact vs Full rules**:
   - Compact circuit caches keep exact pickup kinds `['repair','scatter','seeker','weapon']`. New pickup kinds (`napalm`, `mortar`) and explosive barrels live on full maps (`dist/arenas.js`).
   - Append new weapons at the **end** of `rack` in `dist/world.js` so existing cycling order tests stay intact. `WEAPONS` centralizes weapon timing/speed/life/damage/blastR.
   - Static prop queries use a `WeakMap`-backed spatial grid (`queryProps`) so `JSON.stringify(s)` stays untouched; `aiPlans` for Easy/Normal think cadence also live in a `WeakMap`.
   - Run mutators (`MUTATORS`: `mayhem`, `glass`, `heavy`) only apply when `state.mutators` is set (never in Daily Run, Lesson, or Explore).
   - Daily Runs (`dailyKey()`/`dailyPlan()`) use deterministic UTC-date seeds and store best daily progress in `career.daily`.
   - `materials.js`, `effects.js`, and `car-meshes.js` load asynchronously and attach via `LCRRoad.syncAssets()`. Car models gate per-model rather than waiting for all eight; baked sky domes cache in `domes[]`.
   - Offline PWA support lives in `dist/manifest.webmanifest` and `dist/sw.js` (update `CACHE = 'lcr-vN'` when bumping builds).
   - Rival difficulty lives in `SKILLS` in `dist/world.js`. A state with no `skill` must behave exactly like `hard`, because older tests and simulations rely on it.
   - Onslaught upgrades live in `PERKS` in `dist/world.js` and in `state.perks`. A state without `perks` must play exactly as before. `perkOffer()` rolls from `state.perkSeed`, never from `state.seed`.
   - Rare upgrades live in `RARES` and Onslaught bosses in `BOSSES` in `dist/world.js`. `start()` in `dist/game.js` sets `state.bossLine`; a state without it must keep The Warden on every boss wave and never offer rares.
   - Boss bodies (`bossWarden`, `bossSurveyor`, `bossKiln`) come from Tripo GLBs through `tools/build34-tripo.py`; the source files are kept outside the repository. `tools/build34-wingman.py` makes the drone.
   - The final-hit replay draws from `tape` in `dist/game.js` through `o.lens` in `LCR3D.draw()`. It must never touch `state`, and it is skipped for reduced motion and the flat fallback.
   - The eight car models live in `dist/car-meshes.js`, built by `tools/build37-cars.py` (Blender), `tools/build37-lineup.py` and `tools/build37-pack.py` from Tripo GLBs kept outside the repository. The pack step keeps the packed copy of any car it has no working files for, so one car can be rebuilt alone. `roadgl.js` draws them through the optional `gpu.car()`, which returns nothing until every picture is ready. The panel-built cars in `model()` are the fallback for that moment, Canvas and older cards, so keep both working.
   - `mend()` in `tools/build37-cars.py` clears what the generated cars had where the game's own parts go, and `mend`/`level`/`chin` in `CARS` tidy the paint and edges. `tests/build45.test.cjs` checks the finished models for holes, scraps and floating parts.
   - Arena events live in `SHOWS` in `dist/shows.js`. They run only when `start()` in `dist/game.js` sets `state.shows`; a state without it must play exactly as before. They roll from `state.shows.seed`, never `state.seed`. The mall's state has no `arena` name, so look plans up with `planOf(s)`.
   - `dist/show-fx.js` draws only with what `showKit()` in `dist/scene3d.js` hands it. `puff` and `smooth` are missing on Canvas and older cards, so keep the plain shapes working.
   - Blackwater Pier's decks are hills with the `pier` style: timber on pilings, drawn by `pierHill()` in `dist/streets.js`. Everything past y 1460 is water at height 0. The `water` walls are set in `setup()` to stop a car at any height, so nothing can jump the rail. The scenery comes from `tools/build53-landmarks.py`; the coaster's `path` in `dist/landmark-meshes.js` drives its train in `dist/landmarks.js`.
   - Fire and smoke films live in `dist/effects.js`, generated by `tools/build38-effects.cjs`; never edit it by hand. `scene3d.js` draws them with `gpu.puff()` only while `soft` is true. The older drawn shapes are the fallback for Canvas and older cards, so keep both working.
   - `groundPass()` in `dist/roadgl.js` draws headlights, flashes and car shadows into small maps the road reads. Without float buffers the road shader works them out itself, so change both together.
   - Explosions, wrecks, rams and the fire loop are composed in `paint()` in `dist/sound.js` when Sound is first turned on; `loud` maps events to them and `reach` sets how far they carry. Until they are ready, or without `createBuffer`, the older tones in `cues` play, so keep both working.
   - Every other event plays a short composed sound: `recipes` in `dist/sound.js` holds the layers and `voices` maps an event to its sound, speed and volume. A new event needs an entry in `cues` (the fallback tone) and in `voices` or `loud`. Volumes come from measured loudness against a close explosion, not from guesses (`tests/build47.test.cjs`).
   - `#soundAll` switches sound and music together. Music must start inside the click itself, before anything is awaited, or Safari blocks it.
   - Safari holds pages to 30 frames a second in Low Power Mode. `pacer()` tries a smaller picture once, then treats 30 as on time.
   - `pacer()` in `dist/roadgl.js` decides the drawing size. One long frame must never soften the picture (`tests/build38.test.cjs`).
   - Never place two different faces in the same plane: they flicker while driving. Leave a gap, stop one where the other starts, or give the front one a lower `bias` (`tests/flicker.test.cjs`).
   - The glow pass (`glowPass()` in `dist/roadgl.js`) needs `EXT_color_buffer_float`. Without it the scene must still draw straight to the screen.
   - Paint, underglow and plates live in `LOOKS` in `dist/game.js` and reach the renderer as `cars[0].paint/glow/plate`. They must never affect the simulation. A new plate name also needs adding to the plate list in `dist/roadgl.js`.
   - The driving lesson (`LESSON` in `dist/game.js`) is an Explore match. `leaveLesson()` restores the player's arena and map size.
   - Canvas text never uses the bare `monospace` font, which turns into Courier: world labels use Arial like the printed signs, readouts use the `--mono` stack (`tests/build46.test.cjs`). Words on breakable signs live in `lettering` in `dist/streets.js` and must also be in `extras` there, or nothing is printed.
   - `powerBand()` in `dist/scene3d.js` draws the ring for every timed power, and `turned()`/`casing()` in `weaponPods()` build the weapons.
   - Full maps finish through `beginFinale()` in `dist/game.js`; compact maps go straight to `result()`.
   - Keep static scenery preloaded per map in `dist/roadgl.js` (`prepare()`); breakable props (shutters, crates, barrels) stay dynamic.

## Publishing to GitHub & GitHub Pages

`gh-pages` serves the contents of `dist/` at the branch root:
<https://markjrogers92.github.io/last-car-running/>

Always update the build label (`BUILD N`) and `?v=N` query strings in `dist/index.html` and `dist/style.css` on a new release, then:

```sh
node --test && git diff --check
# Commit the release on your branch first, then:
git fetch origin main gh-pages
# Add dist/ as one "Deploy Build N" commit on top of the live branch
DEPLOY=$(git commit-tree "HEAD:dist" -p origin/gh-pages -m "Deploy Build N to GitHub Pages")
test "$(git rev-parse "${DEPLOY}^{tree}")" = "$(git rev-parse "HEAD:dist")" &&
git merge-base --is-ancestor origin/main HEAD &&
git merge-base --is-ancestor origin/gh-pages "${DEPLOY}" &&
# Atomic fast-forward push (never force-push)
git push --atomic origin "HEAD:refs/heads/main" "${DEPLOY}:refs/heads/gh-pages"
```

Do not use `git subtree split`: `gh-pages` has had its own deploy history since Build 19, so GitHub rejects a split as a non-fast-forward. Keep the braces in `${DEPLOY}:refs/...`, because zsh misreads `$DEPLOY:r`.
