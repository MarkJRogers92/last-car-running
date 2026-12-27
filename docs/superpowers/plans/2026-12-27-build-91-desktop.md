# Build 91 Desktop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Last Car Running play and look right at a computer.

**Architecture:** Input, settings and HUD changes live in `dist/game.js`, the sound buses in `dist/sound.js`, the cameras and labels in `dist/scene3d.js`, the beam in `dist/roadgl.js`, the dial in `dist/atlas.js` next to the radar, and two rule changes in `dist/world.js`.

**Tech Stack:** Plain HTML, CSS and JavaScript. Node test runner. Playwright for browser checks.

**Spec:** `docs/superpowers/specs/2026-12-27-build-91-desktop-design.md`

## Global Constraints

- `AGENTS.md` invariants hold: `LCR3D.draw()` never mutates state, `drawImpactOverlay` stays the last function in `game.js`, no `innerHTML`/`querySelector`/`classList.toggle`, one continuous oscillator, no `AudioContext` before opt-in.
- Volume 100% equals Build 90: effects `.52`, music `.28*.52`, voices `.52*.92`.
- Nothing is committed, pushed or published until Mark asks.
- New tests go in `tests/build91.test.cjs`. No existing test is loosened; a test that names the build number moves to 91.

## Review Focus

- A finger tap on the road sends a fake mouse click: it must not fire.
- A mouse button released outside the window, or during a pause: the gun must stop.
- A trackpad sends dozens of tiny wheel events: one flick is one weapon, not eight.
- A profile saved by Build 90, or with nonsense volumes: it loads, with 100% volumes.
- A browser with no full screen (iPhone): the button is not shown.

---

### Task 1: Weapon keys, mouse and full screen (`dist/game.js`, `dist/index.html`, `dist/style.css`)

**Produces:** `mouse` (Set of `'fire' | 'special' | 'rear'`), `changeWeapon(step=1)`, `W.cycle(car, step=1)`, `toggleFull()`.

- [ ] Tests: `Shift + 3` (`key:'#', code:'Digit3'`) equips Seeker; left button down makes `input().fire` true and up makes it false; right button makes `input().special` true; both together work; after a touch `pointerdown`, `mousedown` does nothing; pausing empties `mouse`; twelve wheel events of 10 change one weapon; wheel up is the reverse of wheel down; leaving full screen while playing pauses; without full-screen support both buttons are hidden.
- [ ] Watch them fail, implement, watch them pass.

### Task 2: Volume sliders (`dist/sound.js`, `dist/game.js`, `dist/index.html`, `dist/style.css`)

**Produces:** `audio.setVolume(kind, value)` with `kind` in `music | effects | voices` and `value` 0–1; `prefs.volume={music,effects,voices}` in whole percent.

- [ ] Tests: at 100% the gains are `.52`, `.28*.52` and `.52`; each slider moves only its own bus; a duck returns to the chosen music level; music that plays without Web Audio follows its slider; volumes survive a reload; bad saved values become 100; left and right arrows move a focused slider by 10 and up and down still move between rows.
- [ ] Watch them fail, implement, watch them pass.

### Task 3: Look behind and the Hood camera (`dist/scene3d.js`, `dist/game.js`)

**Produces:** draw options `o.rear` (boolean) and `o.hood` (boolean); `prefs.camera` in `chase | tactical | hood`.

- [ ] Tests: with `o.rear` the lens sits in front of the car and faces back, in one frame, and one frame after release it is behind again; with `o.hood` the lens is within 30 units of the car; neither changes state; C cycles Tactical, Hood, Chase; holding Z sets `rear` only while playing; the mirror hides while looking back.
- [ ] Watch them fail, implement, watch them pass. Check all 11 cars in the browser.

### Task 4: Dash scale and speedometer (`dist/game.js`, `dist/atlas.js`, `dist/style.css`)

**Produces:** `dashScale(w,h,touch)` → 1–2; `LCRAtlas.dial(g,s,w,h,scale,{mph,boosting})`; `radar(...,scale)`.

- [ ] Tests: `dashScale` is 1 at 1280×720, 1.5 at 1920×1080, 2 at 3840×2160 and always 1 for touch; the dial draws only finite numbers at 0, 99 and 400 mph; the radar's hit area grows with the scale.
- [ ] Watch them fail, implement, watch them pass. Look at 1280×720, 1920×1080, 2560×1080 and 2560×1440.

### Task 5: Beam and lettering (`dist/roadgl.js`, `dist/scene3d.js`)

- [ ] Tests: port `castBeam` to numbers in the test: with both lamps the result equals the old formula; with one lamp out there is no jump across the centre line and the dead side fades out; labels ask for `"Barlow Small"` and never plain Arial first.
- [ ] Watch them fail, implement, watch them pass. Take before and after pictures.

### Task 6: Crown, Flatliner and first match (`dist/world.js`, `dist/game.js`)

**Produces:** `W.easeIn(s, until=30)`; `career.fights`.

- [ ] Tests: a hot driver 4,000 units away loses the crown to a cooler one nearby, and gets it when nobody is near; `easeIn` moves `nextCrown`, `night.nextPact` and the radio's `starts` and `end`; a new profile gets it once, a Build 90 profile never; the Flatliner's EMP waits after recharging.
- [ ] Watch them fail, implement, watch them pass. Re-run the 264-match simulation: far crowns at or under 10% in every arena, Flatliner survival within reach of the field.

### Task 7: Release

- [ ] Controls table, `README.md`, `AGENTS.md`, build label, `CACHE`, `?v=91`, full test run, `git diff --check`, browser run of every arena, before and after pictures. Stop and ask before committing or publishing.
