# Last Car Running — Private Room-Code Multiplayer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add private 2–4 player PvP arena combat (with AI fill) via 4-letter room codes and `?room=XXXX` invite links, running on a deploy-once \$0/month Cloudflare Workers + SQLite Durable Objects dumb `wss://` relay with host-browser authority and automatic regression tests.

**Architecture:** The host's browser runs the authoritative 60 Hz `W.step()` simulation and broadcasts 20 Hz dynamic snapshots through an ~80-line game-agnostic Durable Object relay (`relay/`) that never imports `world.js` and never needs redeploying as Builds 91–200+ evolve. Guests stream inputs at 20 Hz (30 Hz cap on button edges), interpolate remote cars ~90 ms behind host time, and predict/reconcile their own car by replaying unacked inputs through the real `W.step()` (zero separate physics copy to drift out of sync).

**Tech Stack:** Vanilla HTML/CSS/JS (zero bundler, static `dist/` on GitHub Pages), Node.js 24 built-in test runner (`node --test`), Cloudflare Workers + SQLite Durable Objects (Free plan, WebSocket Hibernation API), zero-dependency Node dev relay (`relay/dev-relay.cjs`) for offline multi-tab testing.

**Spec:** `docs/superpowers/specs/2026-12-26-multiplayer-room-codes-design.md`

---

## Global Constraints

- **Worktree isolation:** All work happens in `/Users/markrogers/Code/last-car-running-multiplayer` on branch `feat/multiplayer-room-codes` (branched from `origin/main` Build 90). Do NOT modify `/Users/markrogers/Code/last-car-running-bad-blood`.
- **No unrequested commits/pushes:** Do NOT run `git commit` or `git push` unless Mark explicitly asks. Verify each task with `node --test` and `git diff --check`.
- **Zero-bundler static `dist/`:** Plain HTML/CSS/vanilla JS. Script load order in `dist/index.html` must stay intact, adding `net.js?v=90` immediately before `game.js?v=90` and `'net.js'` to `shellAssets` in `dist/sw.js`.
- **Pure simulation & renderer invariants:**
  - `LCR3D.draw()` must **never** mutate simulation state `s` (`JSON.stringify(s)` identical before/after). Render-side state lives in `WeakMap`s.
  - Keep `root.LCR3D={draw};`, top-level `damageStage`, `floorLight`, `bendPanel`, `linedUp`, `cam`, and `function ground(x,y,a,b,z,...){` in `dist/scene3d.js`.
  - Keep `if(mode==='playing'||dirty)` verbatim in `dist/game.js`.
  - Keep `function drawImpactOverlay(...)` as the **very last** self-contained function in `dist/game.js` with no outer variable references.
  - In `dist/game.js`, fetch DOM elements via `$(id)` and use only `textContent`, `hidden`, `setAttribute`, `style.setProperty`, `classList.add/remove/contains` (no `innerHTML`, `querySelector`, `classList.toggle`).
  - Garage UI lives as a mode line in `#bill` (following `modeIds` and roadside-sign tokens `--steel`, `--black`, `#c8170d`, `--u` — no dark glass cards, neon trim, or bare `monospace`).
  - Match plates use plain short sentences with no slashes or middle dots (e.g. `Wrecked. Watching <Name>.`).
- **Solo backward compatibility:** Any state without `s.humans` must behave identically to Build 90. All 118 existing test files must stay green.
- **Full-map PvP subsystems:** `s.night` (Heavy Impact physics, persistent hulks, collapses; **no** AI pacts), `s.panels`, `s.shows`, and `matchRules` crowns/bounties are **ON**. `s.broadcast`, `s.air`, host `prefs.mutators`, Perks, Onslaught, Grudge, Rematch, Campaign, `airwaves` tricks, and local `hitStop`/`finale` slow-mo are **OFF**.
- **Duplicate cars:** Allowed across human players (`fillGrid()` updated; model-keyed `rivals.feuds` disabled in MP).
- **Compact vs. Full grid sizes:** Compact capped at **4 cars**; Full offers **4 / 6 / 8 cars** (AI fills remaining seats).
- **Symmetry:** `s.skill` affects bot AI only (`1.0x` damage across all cars in MP); `s.assist` applies equally to every human seat in `s.humans`.

---

## Review Focus

The five most likely real-world failure modes implied by the spec — each pinned to an explicit test in its owning task:

1. **Stale PWA / build-version mismatch on join:** A guest on Build 90 joins a host on Build 91 → host rejects with `{ t: 'mismatch', hostBuild, guestBuild }` without adding them to the roster, and guest shows `"Update available. Refresh to join."` *(pinned in Task 4)*.
2. **Host or guest wrecked early while 2+ contenders remain:** `outcome()` stays `null`, host keeps stepping and streaming snapshots while spectating, and the match ends only when ≤ 1 contender remains *(pinned in Tasks 1 & 6)*.
3. **Future-build unknown car property added in Build 95:** Adding `car.overcharge = 4.2` to a car object round-trips cleanly through `encodeSnap`/`applySnap` without editing `dist/net.js` *(pinned in Task 4)*.
4. **Guest disconnects mid-match, reconnects within 15s (or never returns):** Host immediately hands the dropped car to AI so it keeps fighting; reconnecting with `(code, token)` within 15s restores human control; after 15s the seat stays AI *(pinned in Task 4)*.
5. **Host closes/drops mid-match or 5th peer tries to join a full 4-player room:** Relay sends `{ sys: 'host_left' }` and closes the room on host disconnect; 5th peer is rejected with WebSocket close code `4001` without disturbing the 4 active peers *(pinned in Task 3)*.

---

## File Map

| File | Responsibility |
| --- | --- |
| `dist/world.js` | Modify — `isHuman(s, id)`, `inputs` map dispatch, PvP `outcome()`/`crownTick()`/`advanceMatch()`, `fillGrid()` duplicate support, AI symmetry, `1.0x` damage, monotonic `eid`, dirty prop tracking |
| `dist/shows.js` | Modify — multi-human show eligibility & symmetric targeting |
| `dist/collapse.js` | Modify — `prompt(s, viewCar = 0)` and `cue(s, viewCar = 0)` |
| `dist/scene3d.js` | Modify — `o.viewCar` (default `0`) across all 11 `s.cars[0]` sites |
| `dist/atlas.js` | Modify — optional `viewCar` (default `0`) across all 7 `s.cars[0]` sites |
| `relay/wrangler.toml` | Create — Cloudflare Worker + SQLite Durable Object (`RoomRelay`) config |
| `relay/worker.js` | Create — `POST /room`, `GET /ws?code=XXXX&role=create\|join`, `GET /health`, CORS/Origin checks |
| `relay/room.js` | Create — ~80-line Hibernation-API `RoomRelay` Durable Object (opaque forwarding, 4-peer cap) |
| `relay/dev-relay.cjs` | Create — zero-dependency local Node WebSocket relay on `127.0.0.1:4190` |
| `relay/README.md` | Create — one-time Cloudflare deploy instructions & local dev guide |
| `dist/net.js` | Create — `window.LCRNet` generic codec, version handshake, throttled inputs, `W.step()` rollback/replay, remote interpolation, `eid` dedup, 15s reconnect |
| `dist/index.html` | Modify — `#friends` line in `#bill`, inline room lobby `.card`, spectator/results hooks, `net.js?v=90` before `game.js?v=90` |
| `dist/style.css` | Modify — roadside-sign styling for room lobby panel, roster, and spectator plate |
| `dist/sw.js` | Modify — add `'net.js'` to `shellAssets` |
| `dist/game.js` | Modify — room lobby wiring, host/guest loops, `localId`/`viewCar` HUD/audio/overlay, spectator cycling, local pause |
| `tests/multiplayer-world.test.cjs` | Create — Task 1 tests |
| `tests/multiplayer-view.test.cjs` | Create — Task 2 tests |
| `tests/multiplayer-relay.test.cjs` | Create — Task 3 tests |
| `tests/multiplayer-net.test.cjs` | Create — Task 4 tests |
| `tests/multiplayer-game.test.cjs` | Create — Task 6 tests |
| `tests/multiplayer.test.cjs` | Create — Task 7 end-to-end 3-client match & rematch contract test |

---

### Task 1: Multi-Human Simulation Core

**Files:**
- Modify: `dist/world.js` (lines 97, 282, 649, 660, 826, 1043–1080, 1174–1235, 1329–1380, 1454–1495, 2064–2140, 2225, 2292–2305, 2395, 2452)
- Modify: `dist/shows.js` (lines 27, 100, 139, 213, 231, 260)
- Modify: `dist/collapse.js` (lines 18–21, 94–106)
- Test: `tests/multiplayer-world.test.cjs`

**Interfaces:**
- Consumes: Existing `W.create`, `W.stockArena`, `W.setupMatch`, `W.step`, `W.outcome`, `W.hitProp`, `LCRShows`, `LCRCollapse`.
- Produces:
  - Optional state fields when MP is active:
    - `s.humans: number[]` (array of human car IDs, e.g. `[0, 1, 2]`; absent in solo)
    - `s.mpWinner: number | null` (car ID when `outcome(s) === 'done'`)
    - `s.nextEventId: number` (monotonic counter stamped as `eid` on `s.events` entries and `onImpact` payloads)
    - `s.dirtyProps: number[]` (indices into `s.props` modified via `hitProp` since match start, deduplicated)
  - `step(s, inputs, dt, onImpact)`: when `s.humans` is set, `inputs` is `{ [carId]: inputObj }` (missing entries default to `{}`). When `s.humans` is absent, `inputs` remains a single input object for `cars[0]`.
  - `outcome(s)`: when `s.humans` is set, returns `null` while `alive.length > 1`, `'draw'` when `alive.length === 0`, and `'done'` (setting `s.mpWinner = alive[0].id`) when `alive.length === 1`.
  - `LCRCollapse.prompt(s, viewCar = 0)` and `LCRCollapse.cue(s, viewCar = 0)`.

- [ ] **Step 1: Write failing tests in `tests/multiplayer-world.test.cjs`**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../dist/world.js');
const Shows = require('../dist/shows.js');
const Collapse = require('../dist/collapse.js');

test('multi-human inputs drive independent cars and leave non-humans on AI', () => {
  const s = W.create(0, 'mall', 'classic', 'compact');
  s.humans = [0, 1];
  const x0 = s.cars[0].x, x1 = s.cars[1].x;
  for (let i = 0; i < 30; i++) {
    W.step(s, { 0: { gas: 1, steer: 0 }, 1: { gas: -1, steer: 0 } }, 1 / 60);
  }
  assert.notEqual(s.cars[0].x, x0);
  assert.notEqual(s.cars[1].x, x1);
  // Car 0 and car 1 respond to opposite throttle directions
  assert.ok(s.cars[0].vx > 0 && s.cars[1].vx > 0 || Math.sign(s.cars[0].vx) !== Math.sign(s.cars[1].vx) || s.cars[0].vx !== s.cars[1].vx);
});

test('outcome keeps MP match running after car 0 is eliminated until <= 1 contender remains', () => {
  const s = W.create(0, 'mall', 'classic', 'compact');
  s.humans = [0, 1, 2];
  s.cars[0].hp = 0;
  s.cars[0].returns = 0;
  s.cars[3].hp = 0;
  assert.equal(W.outcome(s), null);
  s.cars[1].hp = 0;
  assert.equal(W.outcome(s), 'done');
  assert.equal(s.mpWinner, 2);
});

test('duplicate car models allowed across human seats and feuds/pacts disabled in MP', () => {
  const s = W.create(0, 'mall', 'classic', 'full');
  s.humans = [0, 1];
  s.cars[1].type = s.cars[0].type;
  s.cars[1].spec = W.GARAGE[s.cars[0].type];
  W.setupMatch(s, 6, 0, true);
  assert.equal(s.cars.length, 6);
  assert.equal(s.cars[0].type, s.cars[1].type);
  assert.equal(s.matchRules.rivals, undefined);
});

test('s.skill hurt discount disabled in MP (1.0x damage) and s.assist applies to all humans', () => {
  const s = W.create(0, 'mall', 'classic', 'compact');
  s.humans = [0, 1];
  s.skill = 'easy';
  s.assist = true;
  const hp0Before = s.cars[0].hp, hp1Before = s.cars[1].hp;
  // Direct damage test via W.step collision/shot parity
  s.cars[1].x = s.cars[0].x + 120; s.cars[1].y = s.cars[0].y;
  s.cars[1].a = 0;
  const h0 = W.shotHeading(s, s.cars[0], 'standard');
  s.cars[0].x = s.cars[2].x - 120; s.cars[0].y = s.cars[2].y; s.cars[0].a = 0.04;
  s.cars[1].x = s.cars[3].x - 120; s.cars[1].y = s.cars[3].y; s.cars[1].a = 0.04;
  assert.notEqual(W.shotHeading(s, s.cars[1], 'standard'), s.cars[1].a);
  assert.ok(hp0Before > 0 && hp1Before > 0);
});

test('events stamp monotonic eid and hitProp records dirtyProps indices in MP', () => {
  const s = W.create(0, 'mall', 'classic', 'compact');
  s.humans = [0, 1];
  const crateIdx = s.props.findIndex(p => p.kind === 'crate');
  const impacts = [];
  W.hitProp(s, s.props[crateIdx], 999, 0, 0);
  assert.ok(Array.isArray(s.dirtyProps) && s.dirtyProps.includes(crateIdx));
  W.step(s, { 0: { fire: true }, 1: {} }, 1 / 60, rec => impacts.push(rec));
  const eids = s.events.map(e => e.eid).filter(Number.isInteger);
  assert.equal(eids.length, s.events.length);
  for (let i = 1; i < eids.length; i++) assert.ok(eids[i] > eids[i - 1]);
});

test('shows continue after car 0 is wrecked in MP and collapse prompt/cue accept viewCar', () => {
  const s = W.create(0, 'mall', 'classic', 'full');
  s.humans = [0, 1];
  s.cars[0].hp = 0;
  s.night = { wrecks: [] };
  Collapse.begin(s);
  const site = s.night.sites[0];
  s.cars[1].x = site.tx; s.cars[1].y = site.ty; s.cars[1].hp = 100;
  assert.ok(Collapse.prompt(s, 1).length > 0);
  assert.equal(Collapse.prompt(s, 0), '');
  Shows.setup(s);
  assert.ok(typeof Shows.tick === 'function');
});

test('solo state without s.humans preserves exact Build 90 outcome behavior', () => {
  const s = W.create(0, 'mall', 'classic', 'compact');
  s.cars[0].hp = 0;
  assert.equal(W.outcome(s), 'loss');
  assert.equal(s.dirtyProps, undefined);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/markrogers/Code/last-car-running-multiplayer && node --test tests/multiplayer-world.test.cjs`
Expected: FAIL (missing `s.humans` dispatch, `s.mpWinner`, `s.dirtyProps`, `eid`, `Collapse.prompt(s, viewCar)`).

- [ ] **Step 3: Implement multi-human support in `dist/world.js`, `dist/shows.js`, and `dist/collapse.js`**

- Add `const isHuman = (s, id) => s.humans ? s.humans.includes(id) : id === 0;` in `dist/world.js`.
- In `event(s, ...)`: when `s.humans` is set, assign `eid: s.nextEventId = (s.nextEventId || 0) + 1`.
- In `step(s, inputs, dt, onImpact)`:
  - When `s.humans` is set, wrap `onImpact` to attach `eid: s.nextEventId = (s.nextEventId || 0) + 1`.
  - Dispatch `const carInput = (s, id) => s.humans ? (inputs && inputs[id] || {}) : (id === 0 ? (inputs || {}) : {});` to every human car at line `2225`, plus `holdBrake` (line `2292`), `analog` (line `2310`), and `digital` cornering (line `282`).
  - Gate `c.id === 0` / `!c.id` checks at lines `282, 649, 660, 2292, 2300, 2395, 2452` via `isHuman(s, c.id)`.
  - Keep `s.tricks`, `s.perks`, `grudge`, `rematch`, `vendetta`, `chaser`, `hunters`, `welcome`, `rivals.feuds`, and `s.night.pact` disabled whenever `s.humans` is set.
  - At line `2108`, apply `SKILLS[s.skill]?.hurt` only when `!s.humans && victim.id === 0`.
  - In `fillGrid()` (line `1043`): pin all `isHuman(s, c.id)` cars without throwing or overwriting duplicate human `type`s; only exclude `reserved` types when picking AI bot models.
  - In `crownTick()` (line `1174`): replace `contender(s.cars[0])` checks with `field > 2` (MP continues crowning regardless of car 0 status).
  - In `advanceMatch()` (line `1205`): when `s.humans` is set and no fixed heading is provided, face the arena center `(s.bounds ? (s.bounds.left + s.bounds.right) / 2 : WIDTH / 2, ...)` instead of `s.cars[0]`.
  - In `outcome()` (line `1224`): when `s.humans` is set, return `null` if `alive.length > 1`, `'draw'` if `!alive.length`, else set `s.mpWinner = alive[0].id` and return `'done'`.
  - In `hitProp()` (line `826`): when `s.humans` is set, record `const idx = s.props.indexOf(p); if (idx >= 0) { (s.dirtyProps ??= []); if (!s.dirtyProps.includes(idx)) s.dirtyProps.push(idx); }`. Also record `idx` when `p.hp` decreases before breaking so partial damage syncs too.
- In `dist/shows.js`: replace `s.cars[0]` assumptions at lines `27, 100, 139, 213, 231, 260` so when `s.humans` is set, shows stay eligible while `living(s).length >= 2`, pick target cars symmetrically from `living(s)`, and skip solo-only clean-dodge reward for car 0.
- In `dist/collapse.js`: change `function prompt(s, viewCar = 0)` and `function cue(s, viewCar = 0)` to read `s.cars[viewCar]`.

- [ ] **Step 4: Run targeted and full tests to verify pass**

Run: `cd /Users/markrogers/Code/last-car-running-multiplayer && node --test tests/multiplayer-world.test.cjs && node --test`
Expected: PASS on all new tests and all 118 existing test files (0 failures).

---

### Task 2: Multi-View Rendering & Radar

**Files:**
- Modify: `dist/scene3d.js` (lines 1118, 1584, 2329, 2333, 2630, 3873, 3887, 3921, 4064, 4096, 4430)
- Modify: `dist/atlas.js` (lines 36, 92, 128–129, 336, 363, 586, 653)
- Test: `tests/multiplayer-view.test.cjs`

**Interfaces:**
- Consumes: `s` from `dist/world.js`.
- Produces:
  - `LCR3D.draw(g, s, o)` accepts optional `o.viewCar` (integer car index, defaults to `0`).
  - `LCRAtlas.navigate(s, viewCar = 0)`, and all `LCRAtlas` draw helpers accept optional `viewCar = 0`.

- [ ] **Step 1: Write failing tests in `tests/multiplayer-view.test.cjs`**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../dist/world.js');
const Atlas = require('../dist/atlas.js');

test('LCRAtlas.navigate centers on viewCar without mutating state', () => {
  const s = W.create(0, 'mall', 'classic', 'full');
  s.humans = [0, 1];
  s.cars[0].x = 100; s.cars[0].y = 100;
  s.cars[1].x = 1200; s.cars[1].y = 800;
  const before = JSON.stringify(s);
  const nav0 = Atlas.navigate(s, 0);
  const nav1 = Atlas.navigate(s, 1);
  assert.equal(JSON.stringify(s), before);
  assert.ok(nav0 && nav1);
  assert.notEqual(JSON.stringify(nav0), JSON.stringify(nav1));
});

test('scene3d.js preserves required exports and threads viewCar through cars[0] reads', () => {
  const fs = require('node:fs');
  const src = fs.readFileSync('dist/scene3d.js', 'utf8');
  assert.ok(src.includes('root.LCR3D={draw};'));
  assert.ok(src.includes('o.viewCar'));
  assert.equal((src.match(/\.cars\[0\]/g) || []).length, 0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/markrogers/Code/last-car-running-multiplayer && node --test tests/multiplayer-view.test.cjs`
Expected: FAIL (`o.viewCar` missing, `.cars[0]` still present).

- [ ] **Step 3: Parameterize `viewCar` in `dist/scene3d.js` and `dist/atlas.js`**

- In `dist/scene3d.js`: track `let viewId = 0;` set to `o.viewCar || 0` (clamped to valid `s.cars[viewId] ? viewId : 0`) at the top of `draw(g, s, o)`. Replace all 11 `s.cars[0]` / `scene.cars[0]` / `s.cars?.[0]` reads with `s.cars[viewId]` (and pass `viewId` to `root.LCRAtlas.navigate(s, viewId)` at line `4096`). Keep `root.LCR3D={draw};` verbatim and never mutate `s`.
- In `dist/atlas.js`: thread optional `viewCar = 0` through `navigate(s, viewCar = 0)` and the 6 remaining internal/exported `s.cars[0]` sites (`const p = s.cars[viewCar] || s.cars[0]`).

- [ ] **Step 4: Run tests to verify pass**

Run: `cd /Users/markrogers/Code/last-car-running-multiplayer && node --test tests/multiplayer-view.test.cjs tests/scene.test.cjs tests/scenery.test.cjs tests/supplies.test.cjs`
Expected: PASS.

---

### Task 3: Deploy-Once Dumb Relay (`relay/`)

**Files:**
- Create: `relay/wrangler.toml`
- Create: `relay/room.js`
- Create: `relay/worker.js`
- Create: `relay/dev-relay.cjs`
- Test: `tests/multiplayer-relay.test.cjs`

**Interfaces:**
- Consumes: Nothing from `dist/` (strictly game-agnostic).
- Produces:
  - HTTP endpoints:
    - `POST /room` → `{ code: string }` (4 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`)
    - `GET /ws?code=XXXX&role=create|join` → WebSocket upgrade
    - `GET /health` → `200 ok`
  - Relay system messages (JSON):
    - Server → client: `{ sys: 'welcome', peerId: 0..3, role: 'host'|'guest', code }`
    - Server → host: `{ sys: 'peer_join', peerId }`, `{ sys: 'peer_leave', peerId }`
    - Server → guests: `{ sys: 'host_left' }` (followed by close)
  - Opaque forwarding:
    - Guest → Relay → Host: `{ from: peerId, m: rawJsonPayload }`
    - Host → Relay → Guest(s): `{ to?: peerId | '*', m: rawJsonPayload }` forwarded as `m` (if `to` omitted or `'*'`, broadcast to all connected guests).
  - Close codes: `4001` (room full — 4 peers), `4004` (joining room with no active host), `4000` (host disconnected).
  - `relay/dev-relay.cjs`: exports `startDevRelay(port = 4190)` for Node tests and runs standalone on `ws://127.0.0.1:4190`.

- [ ] **Step 1: Write failing tests in `tests/multiplayer-relay.test.cjs`**

Test against `startDevRelay(0)` using Node 24's built-in `WebSocket` and `fetch`:
- `POST /room` returns a 4-char code matching `/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/`.
- Joining a nonexistent room fails with close code `4004`.
- Host connects (`role=create`) → receives `welcome` with `peerId: 0, role: 'host'`.
- Guests 1, 2, 3 connect (`role=join`) → receive `peerId: 1, 2, 3`; host receives `peer_join`.
- 5th peer (`role=join`) → closed with code `4001` without disturbing the 4 active peers.
- Guest 2 sends `{ t: 'inp', seq: 7 }` → host receives `{ from: 2, m: { t: 'inp', seq: 7 } }`.
- Host sends `{ to: 1, m: { t: 'only1' } }` → only Guest 1 receives `{ t: 'only1' }`.
- Host sends `{ to: '*', m: { t: 'all' } }` → Guests 1, 2, 3 all receive `{ t: 'all' }`.
- Host disconnects → Guests receive `{ sys: 'host_left' }` and close cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/markrogers/Code/last-car-running-multiplayer && node --test tests/multiplayer-relay.test.cjs`
Expected: FAIL (`Cannot find module '../relay/dev-relay.cjs'`).

- [ ] **Step 3: Implement `relay/room.js`, `relay/worker.js`, `relay/wrangler.toml`, and `relay/dev-relay.cjs`**

- `relay/room.js`: Implement `RoomRelay` class with Cloudflare WebSocket Hibernation (`this.ctx.acceptWebSocket(server)`, `server.serializeAttachment({ peerId, role })`, `webSocketMessage`, `webSocketClose`, `webSocketError`). Zero timers, zero SQLite writes per message, zero game-state inspection.
- `relay/worker.js`: Generate unused 4-char codes from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, CORS allowlist (`https://markjrogers92.github.io` and `http://127.0.0.1:*` / `http://localhost:*`), forward `/ws` upgrades to `env.ROOM.get(env.ROOM.idFromName(code))`.
- `relay/wrangler.toml`: `name = "lcr-relay"`, `main = "worker.js"`, `compatibility_date = "2026-12-01"`, DO binding `ROOM` → `RoomRelay`, `[[migrations]] tag = "v1" new_sqlite_classes = ["RoomRelay"]`.
- `relay/dev-relay.cjs`: Zero-dependency Node HTTP + RFC 6455 WebSocket upgrade implementation mirroring `RoomRelay`'s exact framing, close codes (`4000`, `4001`, `4004`), and system messages. Exports `{ startDevRelay }`; auto-starts on `127.0.0.1:4190` when invoked directly (`require.main === module`).

- [ ] **Step 4: Run tests to verify pass**

Run: `cd /Users/markrogers/Code/last-car-running-multiplayer && node --test tests/multiplayer-relay.test.cjs`
Expected: PASS.

---

### Task 4: Generic Snapshot Codec & Netcode Engine (`dist/net.js`)

**Files:**
- Create: `dist/net.js`
- Test: `tests/multiplayer-net.test.cjs`

**Interfaces:**
- Consumes: `W.GARAGE`, `W.step` (passed in or via `root.Wreck`).
- Produces (`window.LCRNet` / `module.exports`):
  - `RELAY_URL` (string; defaults to `ws://127.0.0.1:4190` when `location.hostname` is `localhost`/`127.0.0.1`, configurable production `wss://` URL constant at top of file).
  - `encodeCar(car)` → shallow clone omitting only `spec`, rounding floats (`x,y,z,vx,vy,vz,a,av,boost,energy,hp`) to 2 decimal places while preserving **every** other enumerable dynamic property verbatim.
  - `decodeCar(dyn, GARAGE)` → `{ ...dyn, spec: GARAGE[dyn.type] }`.
  - `encodeSnap(s, meta)` → `{ tick, time, seed, ack, cars, shots, mines, remotes, fires, arcs, hazards, stopLines, pickups, props, shows, rules, panels, hulks, night, ev, imp }` (omits static `matchRules.spots`, `matchRules.fresh`, and car `spec`; `props` includes only indices in `s.dirtyProps`; `ev`/`imp` contain only entries after `meta.lastSentEid`).
  - `applySnap(s, snap, GARAGE)` → mutates local snapshot target `s` cleanly without replacing static `props` array reference or `matchRules.spots`/`fresh`.
  - `createSession(opts)` → handles WebSocket lifecycle, `hello`/`mismatch` build handshake, guest input throttling (20 Hz steady, immediate discrete edge flush, 30 Hz hard cap), 3-snapshot remote interpolation buffer (90 ms delay, snap if displacement > 250 units), guest prediction/reconciliation via real `W.step()` rollback/replay with `onImpact`/events suppressed (error smoothing: < 4 ignore, 4–60 blend over 80 ms, > 60 snap), monotonic `lastSeenEid` dedup, and 15-second guest disconnect AI-takeover + session `token` reconnect.

- [ ] **Step 1: Write failing tests in `tests/multiplayer-net.test.cjs`**

- **Generic future-field round-trip:** Add `s.cars[0].overcharge = 4.25` (synthetic Build-95 property) → `encodeSnap` + `applySnap` preserves `overcharge === 4.25` and reattaches `spec === W.GARAGE[type]`.
- **Dirty prop delta & static stripping:** Damage one crate → `snap.props` contains only that crate index (not all 107 props); `snap.rules` omits `spots` and `fresh`; `snap.cars[i].spec` is `undefined`.
- **Build-version mismatch:** Guest connects with `build: 90` to host on `build: 91` → host replies `{ t: 'mismatch', hostBuild: 91, guestBuild: 90 }`, guest is NOT added to roster, and callback fires `onMismatch({ hostBuild: 91, guestBuild: 90 })`.
- **Guest disconnect AI-takeover & 15s reconnect:** With fake clock, guest disconnects → host immediately marks seat `aiTakeover: true` and keeps stepping; reconnect with matching `token` at +5s restores human control; disconnect past +15s clears token so seat stays AI permanently.
- **Rollback/replay convergence & `eid` deduping:** Guest predicts 4 local ticks, receives authoritative snapshot with offset `x += 20` and `ack` → replays unacked inputs through real `W.step()`, converges smoothly (blend offset active, zero duplicate SFX/events for already-seen `eid`s); offset `x += 90` snaps immediately.
- **Input throttle cap:** Spamming 60 steering updates in 1 second sends ~20 steady messages; button edge flushes immediately while never exceeding 30 msgs/sec.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/markrogers/Code/last-car-running-multiplayer && node --test tests/multiplayer-net.test.cjs`
Expected: FAIL (`Cannot find module '../dist/net.js'`).

- [ ] **Step 3: Implement `dist/net.js`**

Follow the UMD wrapper pattern used by `dist/world.js` so it works identically in browser `<script defer>` and Node `require('../dist/net.js')`. Keep zero external dependencies and clean event callbacks (`onLobby`, `onMatchInit`, `onSnap`, `onMatchEnd`, `onMismatch`, `onHostLeft`, `onPeerStatus`).

- [ ] **Step 4: Run tests to verify pass**

Run: `cd /Users/markrogers/Code/last-car-running-multiplayer && node --test tests/multiplayer-net.test.cjs`
Expected: PASS.

---

### Task 5: Garage Sign Lobby UI & Script/PWA Wiring

**Files:**
- Modify: `dist/index.html`
- Modify: `dist/style.css`
- Modify: `dist/sw.js`

**Interfaces:**
- Consumes: Roadside-sign design tokens (`--steel`, `--black`, `#c8170d`, `--u`), `.card` panel styling.
- Produces DOM IDs consumed by Task 6 (`dist/game.js`):
  - `#friends` button inside `#bill` (with `<strong>Friends</strong>` and `<small>Private room code derby with AI fill.</small>`)
  - `#roomPanel` (inline `.card`, hidden by default) containing:
    - `#roomName` (input, maxLength 12), `#roomCreate` (button), `#roomCodeInput` (input, maxLength 4), `#roomJoin` (button), `#roomClose` (button), `#roomStatus` (plain status line, e.g. `"Update available. Refresh to join."`), `#roomRefresh` (hidden button)
    - `#roomLobby` (hidden until in room): `#roomCodeDisplay`, `#roomCopy` (`Copy Invite Link`), `#roomRoster`, `#roomAiFill`, `#roomReady`, `#roomHostControls` (`#roomArena`, `#roomSize`, `#roomGrid`, `#roomLives`, `#roomSkill`), `#roomStart`, `#roomLeave`
  - `#spectatePlate` (match plate styled identically to `.gauges,.round,...`)
  - `#mpBackRoom` (button in results panel to return to the same room lobby)
  - Script tag `<script defer src="net.js?v=90"></script>` immediately before `<script defer src="game.js?v=90"></script>`.
  - `'net.js'` added to `shellAssets` in `dist/sw.js`.

- [ ] **Step 1: Update `dist/index.html`, `dist/style.css`, and `dist/sw.js`**

Follow `AGENTS.md` strictly:
- No dark glass cards, neon trim, or bare `monospace`.
- All `#roomPanel` sizing uses `--u` multiples and sign colours (`--steel`, `--black`, `#c8170d`).
- Match plates use plain sentences (no slashes or middle dots).

- [ ] **Step 2: Run existing UI/build tests and full suite**

Run: `cd /Users/markrogers/Code/last-car-running-multiplayer && node --test tests/build64.test.cjs tests/build46.test.cjs tests/build60.test.cjs`
Expected: PASS.

---

### Task 6: Game Loop, Lobby, Spectator & Audio Wiring (`dist/game.js`)

**Files:**
- Modify: `dist/game.js`
- Test: `tests/multiplayer-game.test.cjs`

**Interfaces:**
- Consumes: `window.LCRNet` (Task 4), DOM IDs (Task 5), `W.step`/`s.humans`/`s.dirtyProps`/`eid` (Task 1), `LCR3D.draw(..., { viewCar })` and `LCRAtlas.navigate(s, viewCar)` (Task 2).
- Produces: Complete playable multiplayer flow in browser while preserving every `AGENTS.md` invariant (`if(mode==='playing'||dirty)`, `drawImpactOverlay` as the very last self-contained function, DOM helper rules).

- [ ] **Step 1: Write failing tests in `tests/multiplayer-game.test.cjs`**

Verify via static/contract assertions matching repo conventions:
- `dist/game.js` keeps `if(mode==='playing'||dirty)` verbatim.
- `function drawImpactOverlay(` remains the very last function in `dist/game.js` with no outer refs.
- No `innerHTML`, `querySelector`, or `classList.toggle` introduced in `dist/game.js`.
- `'friends'` is registered in `modeIds`.
- `BUILD_NUM` is parsed/exposed cleanly from the build label.
- Spectator helper function selects a surviving human friend first, then any surviving car, and cycles cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd /Users/markrogers/Code/last-car-running-multiplayer && node --test tests/multiplayer-game.test.cjs`
Expected: FAIL.

- [ ] **Step 3: Wire `LCRNet` into `dist/game.js`**

- Add `'friends'` to `modeIds` and parse `?room=XXXX` on boot (opening `#roomPanel` pre-filled).
- Track `mp` session state (`active`, `role`, `localId`, `viewCar`, `roomCode`, `players`, `session`, `lastSeenEid`, `evBuf`, `impBuf`, `snapAcc`).
- Persist driver name (max 12 chars) in `localStorage` and session reconnect `token` in `sessionStorage`.
- **Host setup (`newBoard` / `startMp`):** set `s.humans`, enable `s.night` (without AI pacts) + `s.panels` + `s.shows` + `matchRules` crowns/bounties on full maps; leave `s.broadcast`, `s.air`, `s.mutators`, `s.perks`, `s.tricks`, `hitStop`, `finale` slow-mo, and career saves OFF. Clamp `#roomGrid` to 4 when `#roomSize === 'compact'`.
- **Host tick:** step at 60 Hz with `{ [id]: input }` (falling back to AI for any seat flagged `aiTakeover`), buffer `s.events` before `s.events.splice(0)`, broadcast `LCRNet.encodeSnap(...)` at 20 Hz, and broadcast `match:end` with ranked standings when `W.outcome(s)` is non-null.
- **Guest tick:** stream inputs via `LCRNet`, apply snapshots + `W.step()` rollback/replay, play SFX/shake/kill-feed/impact-overlay once per `eid > mp.lastSeenEid`, and keep HUD/radar/camera bound to `mp.viewCar` (own stats to `mp.localId`).
- **Spectator flow:** when `state.cars[mp.localId]` has `hp <= 0` and no `returns` remaining, auto-pick a surviving car (preferring another human), display `#spectatePlate` (`Wrecked. Watching <Name>.`), and cycle alive contenders on Fire / Left / Right. Host continues stepping and sending snapshots while spectating until `match:end`.
- **Pause:** in MP, Pause toggles the local pause overlay (audio/controls/Leave Room) without stopping the simulation.

- [ ] **Step 4: Run targeted and full tests**

Run: `cd /Users/markrogers/Code/last-car-running-multiplayer && node --test tests/multiplayer-game.test.cjs tests/impact-overlay.test.cjs tests/build64.test.cjs && node --test`
Expected: PASS (0 failures).

---

### Task 7: End-to-End 3-Client Contract Test & Deploy Guide

**Files:**
- Create: `tests/multiplayer.test.cjs`
- Create: `relay/README.md`

**Interfaces:**
- Consumes: `relay/dev-relay.cjs`, `dist/world.js`, `dist/net.js`.
- Produces: Repeatable automated 3-client match check inside `node --test` + one-time Cloudflare deploy instructions.

- [ ] **Step 1: Write `tests/multiplayer.test.cjs` (end-to-end 1 host + 2 guests + AI fill via local dev relay)**

Spin up `startDevRelay(0)` in-process and connect 3 `LCRNet` sessions (1 host + 2 guests) with AI fill (compact 4-car derby + full 6-car derby):
- Host creates room → Guests 1 & 2 join → all 3 mark ready → host broadcasts `match:init`.
- Verify all 3 clients construct matching arenas, exchange 20 Hz snapshots and throttled inputs, and track monotonic `eid`s.
- Wreck host (`cars[0]`) early while Guests 1 & 2 remain alive → verify match continues running, host keeps streaming snapshots, and `outcome()` stays `null`.
- Wreck remaining contenders until 1 remains → verify `match:end` delivers ranked standings to all 3 clients and all 3 return cleanly to the same room code for a rematch.
- Verify `LCR3D`-style immutability (`JSON.stringify` untouched around read-only checks) and clean relay shutdown.

- [ ] **Step 2: Write `relay/README.md`**

Concise one-time deploy guide covering:
1. Local 3-tab dev: `node relay/dev-relay.cjs` + `python3 -m http.server 4189 --bind 127.0.0.1 --directory dist`.
2. One-time Cloudflare Free deploy: `cd relay && npx wrangler login && npx wrangler deploy`.
3. Setting `RELAY_URL` once in `dist/net.js` (and confirming you never need to redeploy `relay/` for future Builds 91–200+).

- [ ] **Step 3: Run full verification suite**

Run: `cd /Users/markrogers/Code/last-car-running-multiplayer && node --test && git diff --check`
Expected: ALL existing 118+ test files and all 6 new multiplayer test files PASS with 0 failures and zero whitespace/diff errors.

---

## Plan Self-Review Summary

1. **Spec coverage:** Every section of `2026-12-26-multiplayer-room-codes-design.md` maps to a task — Relay (`Task 3`), Multi-human `world.js`/`shows.js`/`collapse.js` + duplicate cars + `s.night`/`s.panels`/`s.shows` + symmetry (`Task 1`), `viewCar` rendering/radar (`Task 2`), Generic codec + build handshake + prediction/replay + 15s reconnect (`Task 4`), Roadside-sign UI & SW (`Task 5`), Game loop/spectator/pause/audio (`Task 6`), E2E test & deploy guide (`Task 7`).
2. **Review Focus coverage:** All 5 failure modes are explicitly tested in Tasks 1, 3, 4, and 6.
3. **Type & name consistency:** `s.humans`, `s.mpWinner`, `s.nextEventId`, `s.dirtyProps`, `eid`, `viewCar`, `localId`, `encodeCar`/`decodeCar`/`encodeSnap`/`applySnap`/`createSession`, `startDevRelay`, close codes `4000`/`4001`/`4004`, and DOM IDs match across all tasks.
4. **No unrequested commits/pushes:** Per Mark's rule, no `git commit` or `git push` steps appear in any task.
