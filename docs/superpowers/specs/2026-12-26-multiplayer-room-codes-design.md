# Last Car Running — Private Room-Code Multiplayer Design (A2)

**Date:** 2026-12-26  
**Baseline:** `~/Code/last-car-running-bad-blood` (Build 90)  
**Status:** Ready for approval

---

## 1. Intent & Why

Let Mark and 1–3 friends (2–3 typical, hard cap 4 human seats) jump into private **PvP arena combat** matches in Last Car Running using a **4-letter room code** or shareable `?room=XXXX` URL directly from the existing GitHub Pages build, with **AI fill** padding out the rest of the grid so 2–3 friends always get a lively derby.

**Core workflow requirement:** Mark updates the game frequently across rapid builds and git worktrees (Build 90 and counting). Multiplayer must:
- **Never** require server redeploys when the game changes (Builds 91 → 200+).
- Stay **\$0/month** with no surprise bills and no accounts/login.
- Stay cleanly isolated from solo development so normal edits don't collide with it.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Private room-code lobbies (Create Room / Join Room / `?room=XXXX` link) integrated into the existing roadside-sign garage UI (`#bill`).
- 2–4 human players (optimized for 2–3 friends) + configurable AI fill (4, 6, or 8 total grid cars).
- PvP free-for-all arena combat on existing arenas (both compact and full maps) using existing `matchRules` (1 life or 3 lives via `returns`, crowns, bounties, pickups, weapons, and arena shows/events).
- Spectator mode when eliminated early (camera cycles surviving contenders) until 1 contender remains, then instant rematch back in the same room lobby.
- Responsive driving feel for guests over typical home Wi-Fi / cellular latency (40–100 ms RTT) via local client prediction + remote snapshot interpolation.
- **Deploy-once \$0/month relay** on Cloudflare Workers + SQLite Durable Objects (Free tier) that knows zero game rules and never needs redeploying as the game evolves.
- Built-in regression protection (`tests/multiplayer.test.cjs` inside `node --test`) so future solo updates cannot silently break multiplayer.

### Non-Goals (v1)
- Public matchmaking, skill ratings, leaderboards, user accounts, or career stat persistence from multiplayer matches.
- Co-op modes (Onslaught waves, Boss Rush), Night Shift Campaign, Night Sprint, Convoy, or Short Fuse in v1 (keep the architecture clean so Short Fuse, Race, or Co-op can layer on later).
- Host migration mid-match, local split-screen, voice/text chat, or anti-cheat beyond host authority.

### Anti-Goals (Failure Even If It Works)
- Requiring a server redeploy or manual field-list updates whenever Mark adds a new car, weapon, arena, or `dist/*.js` module.
- Breaking any existing solo mode or any of the 118 existing test files (`node --test`).
- Adding a client bundler/build step to `dist/` or breaking the offline PWA / `gh-pages` deploy flow.
- WebRTC-style NAT/Safari/cellular connection failures, sluggish unpredicted steering, or duplicated/missing explosion SFX and kill-feed spam.

---

## 3. Codebase Constraints & Invariants

Grounded in `AGENTS.md` and the Build 90 codebase audit:

- **Zero-bundler static `dist/`:** Plain HTML, CSS, and vanilla JS with fixed script load order in `dist/index.html`, `?v=N` cache keys, and `shellAssets` in `dist/sw.js`.
- **Simulation purity:** `dist/world.js` (3,036 lines) has zero DOM dependencies and zero `Math.random()` calls (all randomness runs through seeded LCG `rand(s)` on `s.seed`), and loads cleanly via CommonJS alongside its siblings (`arenas.js`, `shows.js`, `signal.js`, `collapse.js`, `dynamics.js`, `impact.js`, `airwaves.js`, `race.js`, `traffic.js`, `panel-damage.js`).
- **State size:** Compact state is ~3.0 KB JSON total; full-map dynamic slice (cars, shots, mines, remotes, fires, arcs, hazards, pickups, events, matchRules) is ~7.9 KB uncompacted before omitting static fields / dirty-tracking props.
- **Test invariants to preserve verbatim:**
  - `LCR3D.draw()` must **never** mutate simulation state `s` (`JSON.stringify(s)` identical before/after). Render-side decals/trails stay in `WeakMap`s.
  - Keep `root.LCR3D={draw};`, top-level `damageStage`/`floorLight`/`bendPanel`/`linedUp`/`cam`, `function ground(x,y,a,b,z,...){` (55-unit `z===.007` grid), and `if(mode==='playing'||dirty)` intact.
  - Keep `function drawImpactOverlay(...)` as the **very last** self-contained function in `dist/game.js` with no outer variable references.
  - DOM manipulation in `dist/game.js` must stick to `$(id)`, `textContent`, `hidden`, `setAttribute`, `style.setProperty`, `classList.add/remove/contains` (no `innerHTML`, `querySelector`, `classList.toggle`).
  - Garage UI must live as a mode line in `#bill` (following `modeIds` and roadside-sign styling: `--steel`, `--black`, `#c8170d`, `--u` multiples — no dark glass cards, neon trim, or bare `monospace`).
  - Match plates use plain short sentences with no slashes or middle dots.
  - Solo states without `s.humans` must behave identically to Build 90.
- **Coupling surface (`cars[0]` audit across Build 90 `dist/`):**
  - `world.js`: 62 refs
  - `game.js`: 86 refs
  - `scene3d.js`: 11 refs
  - `atlas.js`: 7 refs
  - `shows.js`: 7 refs
  - `drivers.js`: 3 refs
  - `collapse.js`: 2 refs
  - `race.js`: 1 ref, `traffic.js`: 1 ref

---

## 4. Approaches Considered & Decision

### Approach A2 (Chosen): Deploy-Once Dumb `wss://` Relay on Cloudflare Workers + SQLite Durable Objects (Free) + Host-Browser Authority
- An ~80-line Durable Object (`RoomRelay`) forwards opaque messages by 4-letter room code using Cloudflare's WebSocket Hibernation API (`ctx.acceptWebSocket(ws)`). It **never imports `world.js`** and never needs redeploying as the game evolves.
- The host's browser runs the authoritative 60 Hz `W.step()` simulation and streams 20 Hz dynamic snapshots through the relay to 1–3 guests.
- **Free-tier math (\$0/month):**
  - Outgoing WebSocket messages are free; incoming messages count at a 20:1 ratio against Cloudflare's **100,000 req/day** Free limit.
  - For 3 friends (1 host sending 20 Hz snapshots + 2 guests sending 20–25 Hz inputs ≈ 65–70 incoming msgs/sec → ~3.3–3.5 req/sec ≈ **~12,000–12,600 req/hr**), the Free tier supports **~8+ hours of continuous matches every day**.
  - Because the relay has no tick loop and uses WebSocket Hibernation, compute duration stays near zero (well under the 13,000 GB-s/day Free cap). Hard daily cap guarantees zero surprise bills.
- **Why this fits:** Zero redeploy friction across rapid Builds 91 → 200+, reliable `wss://` across mobile/Safari/strict NATs, zero cold-start wait, and a clean upgrade path to A1 later because `dist/net.js` isolates `sendInput` / `receiveSnapshot`.
- **Known trade-off:** Host gets 0 ms ping and closing/backgrounding the host's browser tab stalls or ends the match. Acceptable for quick private derbies with friends you just texted a room code to.

### Approach A1 (Not Chosen): Authoritative Worker Running `world.js` + CI Auto-Deploy
- Eliminates host-tab disconnect and gives symmetric ping, but couples every game update and worktree experiment to server bundling and CI redeploys. Can be adopted later without discarding the client refactor.

### Approach B (Not Chosen): Host-Authoritative WebRTC P2P
- Avoids a relay for steady-state traffic, but fails ~10–20% of the time on strict/cellular NATs and Safari unless a TURN relay is also configured and maintained.

### Approach C (Not Chosen): Local Split-Screen
- Same-room only and doubles WebGL/reflections complexity in `roadgl.js` (`pacer()`, `groundPass()`, single `cam`).

---

## 5. Detailed Design

### 5.1 Deploy-Once Dumb Relay (`relay/`)
Lives in `relay/` at the repo root (outside `dist/`, so `gh-pages` deploys remain pure static assets). Deployed once via `wrangler deploy`.

- **`relay/wrangler.toml`:** Cloudflare Worker + SQLite-backed Durable Object binding (`ROOM`, `new_sqlite_classes = ["RoomRelay"]`). No database schema or external services.
- **`relay/worker.js`:**
  - `POST /room`: generates an unused 4-char uppercase room code from alphabet `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (excluding ambiguous `0/O/1/I/L`), verifies availability against the DO, and returns `{ code }`.
  - `GET /ws?code=XXXX&role=create|join`: upgrades to WebSocket and forwards to `env.ROOM.idFromName(code)`. Applies CORS / Origin checks allowing `https://markjrogers92.github.io` and localhost dev origins.
  - `GET /health`: returns `200 ok`.
- **`relay/room.js` (~80 lines, game-agnostic):**
  - Uses Cloudflare WebSocket Hibernation (`ctx.acceptWebSocket(ws)` + `ws.serializeAttachment({ peerId, role })`) with zero timers and zero SQLite writes per message.
  - First peer connecting with `role=create` in an empty room receives `peerId: 0, role: 'host'`.
  - Subsequent peers connecting with `role=join` receive `peerId: 1..3, role: 'guest'`. Rejects if there is no active host or if the room already has 4 peers.
  - **Opaque message routing:**
    - Guest → Relay → Host: wraps and forwards with sender ID (`{ from: peerId, m: rawPayload }`).
    - Host → Relay → Guest(s): forwards `rawPayload` to target `to: peerId`, or broadcasts to all connected guests when `to` is omitted or `'*'`.
    - System notices: `welcome` (`{ sys: 'welcome', peerId, role, code }`), `peer_join`, `peer_leave`, `host_left`.
  - When `host` disconnects, sends `host_left` to remaining guests and closes the room cleanly.
- **`relay/dev-relay.cjs` (~60-line Node dev server):** Mirrors the exact same protocol on `ws://127.0.0.1:4190` so 3-tab local development works offline without Cloudflare credentials.

### 5.2 Multi-Human Simulation Refactor (`dist/world.js` & siblings)
- Add optional `s.humans` (array of human-controlled car IDs, e.g. `[0, 1, 2]`). Absent in all solo modes.
- **Backward-compatible `step(s, inputs, dt, onImpact)`:**
  - When `s.humans` is absent: `inputs` is a single input object for `cars[0]` (100% unchanged from Build 90).
  - When `s.humans` is set: `inputs` is a map `{ [carId]: inputObj }` (missing entries default to idle `{}`). Every `c.id` in `s.humans` reads `inputs[c.id]`; every other car runs existing AI (`ai(s, c)`).
- **Audit & generalize `cars[0]` references:**
  - `world.js`:
    - `holdBrake` and `analog` steering read from each human car's own `inputs[c.id]` rather than `!c.id`.
    - `outcome(s)`: in multiplayer (`s.humans`), keep the match running while `alive.length > 1` (do **not** end when `cars[0]` is wrecked). Return `'draw'` if `alive.length === 0`; return `'done'` (recording `s.mpWinner = alive[0].id`) when 1 contender remains.
    - `crownTick()` / `advanceMatch()`: generalize `cars[0]` checks so crown awards and respawn headings work symmetrically for all contenders (respawn heading orients toward arena center or nearest contender instead of `cars[0]`).
    - AI symmetry: disable single-player `chaser`, `hunters`, and `welcome` bias toward `cars[0]` when `s.humans` is set so bots target contenders fairly.
    - **Skill & aim assist symmetry *(Agent call)*:** In multiplayer, `s.skill` (Easy / Normal / Hard) drives **bot AI behavior only** — all incoming damage uses `1.0x` (no `hurt` discount on `victim.id === 0`). `s.assist` (forward aim assist) applies **equally to every human seat** in `s.humans` to preserve Build 90's arcade shooting feel (override to off if Mark prefers pure manual aiming).
    - **Full-map PvP subsystems *(decided by Mark)*:**
      - **ON:** `s.night` (Heavy Impact crunch/roll physics, persistent wreck hulks, and single-use collapses — with AI pacts disabled in PvP), `s.panels` (visual dents + hardcore wheel/weapon jams), `s.shows` (arena events), and `matchRules` crowns/bounties.
      - **OFF (v1):** `s.broadcast` (87.3 FM radio truck takeover scoring), `s.air` (driven by host's `career.signal`), host `prefs.mutators`, Perks, Onslaught, Grudge, Rematch, Campaign, `airwaves` tricks, and local `hitStop` (keeps real-time sync across clients and matches independent of the host's personal career/prefs).
    - **Duplicate car models *(decided by Mark)*:** **Allowed** across human players. Update `fillGrid()` so duplicate human car `type`s do not conflict, disable model-keyed `rivals.feuds` in multiplayer, and distinguish identical chassis via driver name plates/markers and synced paint/glow/plate cosmetics.
  - Siblings (`shows.js`, `collapse.js`, `traffic.js`, `drivers.js`): ensure any `cars[0]` read either uses the event's active/nearest car or safely skips solo-only behavior when `s.humans` is set.
- **Event buffer & monotonic event IDs:** When `s.humans` is set, stamp an incrementing integer `eid` (`s.nextEventId++`) onto each pushed `s.events` entry and `onImpact` payload, and buffer new entries before `dist/game.js` runs `s.events.splice(0)` so no event is lost before the next 20 Hz snapshot.
- **Dirty prop tracking:** `hitProp()` records modified prop indices in a dirty list/set (kept outside serialized static geometry, e.g. `WeakMap` or `s.dirtyProps` skipped in solo) so snapshots only send damaged/broken props instead of all 107 static full-map props.

### 5.3 Future-Proof Generic Serialization & Netcode (`dist/net.js`)
New vanilla script `dist/net.js` exposing `window.LCRNet`. Loaded immediately before `dist/game.js` in `dist/index.html` and added to `shellAssets` in `dist/sw.js` (with `?v=N` matching the release build).

- **Build-version handshake (client-to-client, zero server awareness):**
  - On join, guest sends `{ t: 'hello', build: BUILD_NUM, token, name, car, looks }`.
  - Host verifies `guest.build === host.build`. On mismatch, host replies `{ t: 'mismatch', hostBuild, guestBuild }` and the guest sees `"Update available. Refresh to join."` with a Refresh button that updates the Service Worker and reloads.
- **Generic car & state serialization (update-proof):**
  - **No hand-maintained car-field allowlist:** serialize each car generically by omitting only static `spec` (`const { spec, ...dyn } = car`, rounding noisy floats like `x, y, z, vx, vy, a` for compact wire size). On the guest, reattach `spec = W.GARAGE[dyn.type]`. Any new car stat, status timer, or weapon added in Builds 91–200 syncs automatically without modifying `net.js`.
  - **`match:init` (sent once per match):** `{ seed, arena, size, gridCount, returns, skill, humans, carTypes, looks, names, localId }`. Guests build identical static arena/props locally via `W.create(...)` + `W.stockArena(...)`.
  - **`snap` (20 Hz from host):** Contains `{ tick, time, seed, ack, cars, shots, mines, remotes, fires, arcs, hazards, stopLines, pickups, props, shows, rules, panels, hulks, night, ev, imp }` (including `hulks` and dynamic `night` collapse/wreck state on full maps alongside `panels` and `shows`, while omitting static `matchRules.spots`, `matchRules.fresh`, and car `spec` to keep payloads tight):
    - `props`: only dirty/broken prop entries (index, hp, broken, brokenAt).
    - `pickups`: changed ready timers plus dynamically dropped pickups.
    - `ev` and `imp`: only new entries since the previous snapshot, each tagged with monotonic `eid`.
- **Guest → Host input streaming:**
  - Sent at 20 Hz during steady driving plus immediate flush on discrete button edges (`fire`, `special`, `freeze`, `shield`, `mine`, `hop`, `rear`, weapon cycle), hard-capped at 30 Hz max to preserve Cloudflare Free daily headroom.
- **Guest feel (prediction + interpolation):**
  - **Remote cars & bots:** 3-snapshot ring buffer rendered ~90 ms behind host time; snap cleanly on displacement > 250 units (respawns or portal jumps).
  - **Guest's own car — full `W.step()` rollback/replay *(Agent call)*:** Because `world.js` has no isolated single-car physics step and Mark updates the game frequently, we will **not** maintain a separate movement-only physics copy that could drift out of sync in Builds 91–200+. Instead, guests reconcile from the authoritative snapshot (including `seed`) and replay unacknowledged `{ seq, input }` entries through the real `W.step()` with `onImpact` / SFX / events suppressed during replay. At 20 Hz snapshots (typically 2–6 unacked 60 Hz ticks), this stays fast on modern browsers and guarantees every future handling tweak is automatically predicted. Visual error smoothing: < 4 units ignore, 4–60 units blend over ~80 ms, > 60 units snap cleanly.
  - **Event/SFX deduping:** Guests track `lastSeenEid` and trigger `sound.js`, screen shake, impact overlay, and kill feed only for `eid > lastSeenEid`.
- **Disconnect / reconnect resilience:**
  - Each guest stores a random session `token` in `sessionStorage`.
  - If a guest disconnects mid-match (`peer_leave`), the host holds their seat for 15 seconds while temporarily handing that car to AI so it does not stall; reconnecting with `(code, token)` resumes control seamlessly.
  - If the host disconnects (`host_left`), guests see a clean match notice (`Host disconnected.`) with a button returning to the garage.

### 5.4 Multi-View Rendering, Radar, HUD & Spectator Flow (`dist/scene3d.js`, `dist/atlas.js`, `dist/game.js`)
- **`LCR3D.draw(g, s, o)`:** Accept `o.viewCar` (default `0`). Replace the 11 `s.cars[0]` reads with `s.cars[viewCar]` while preserving zero mutation of `s`.
- **`LCRAtlas`:** Accept `viewCar` (default `0`) for the 7 `s.cars[0]` reads so radar centers/orients on the local or spectated car.
- **`dist/game.js`:**
  - Track `mp` session state (`role`, `localId`, `viewCar`, `roomCode`, `players[]`, `connected`).
  - Parameterize gauges, weapon rack, kill feed highlights, impact overlay, audio attribution, and results screen by `localId` (own stats) and `viewCar` (active camera/HUD while spectating).
  - **Spectator flow:** When eliminated with no `returns` remaining, show a clean match plate (e.g. `Wrecked. Watching <Name>.`), auto-switch `viewCar` to a surviving contender (preferring a surviving friend), and allow Fire / Left / Right to cycle alive contenders until `match:end`.
  - **Pause behavior:** In multiplayer, Pause opens locally (audio/controls/Leave Room) **without** pausing the live simulation.
  - **Solo side effects disabled in multiplayer:** career stat saves, campaign progression, `finale` slow-mo time dilation (keeps all clients in real-time sync), Daily/Onslaught perks.

### 5.5 Garage Sign Lobby UI (`dist/index.html`, `dist/style.css`, `dist/game.js`)
- Add a **Friends** line in `#bill` (registered in `modeIds` so keyboard/gamepad `aimMode()` works identically to other modes) with a short `<small>` description, styled strictly with existing sign tokens (`--steel`, `--black`, `#c8170d`, `--u`).
- Inline `.card` room panel over the live 3D garage preview:
  - **Create Room:** calls `POST /room`, opens host WebSocket, displays the 4-char code + **Copy Invite Link** (`?room=XXXX`).
  - **Join Room:** 4-char code input (auto-opened and pre-filled when the page loads with `?room=XXXX`) + optional driver name (max 12 chars, saved in `localStorage`).
- **Room Lobby:**
  - Roster showing 1–4 human slots plus `"AI fill: N bots"` readout.
  - Each player chooses their car (and Customize paint/glow/plate synced as cosmetic metadata) and toggles **Ready**.
  - Host controls: Arena (all existing arenas), Size (Compact / Full), Grid Size (**Compact: capped at 4 cars** matching Build 90 solo spawn layouts; **Full: 4 / 6 / 8 cars**, AI fills remaining seats — *(Agent call)*), Lives (1 / 3), Bot Skill (Easy / Normal / Hard), and **Start Match**.
  - **Post-Match Results:** Ranked standings (place, KOs, damage dealt, bounty score) with **Back to Room** to return everyone to the same room code for instant rematches.

### 5.6 Update-Safety Verification (`tests/multiplayer.test.cjs`)
Added to the existing `node --test` suite so future solo updates are automatically verified against multiplayer before publishing:
- Multi-human `W.step()` across compact and full arenas with 2–3 humans + AI fill, verifying symmetric AI, PvP `outcome()`, respawns, and zero runtime errors.
- Generic snapshot encode/decode round-trip verifying every dynamic car property survives intact (even with an arbitrary synthetic property added to a car, proving zero allowlist fragility) and `LCR3D.draw()` never mutates `state`.
- Solo backward compatibility (all 118 existing test files stay green).
- Relay message-routing unit test covering room creation, 4-player cap, guest → host sender tagging, host → guest broadcast/unicast, and `host_left` cleanup.

### 5.7 Branch & Isolation Strategy
- All implementation work will happen on a dedicated branch in an isolated git worktree (e.g. `~/Code/last-car-running-multiplayer` on `feat/multiplayer-room-codes`, branched cleanly from `origin/main`) so `~/Code/last-car-running-bad-blood` stays completely clean for Mark's concurrent work tonight.
- Once complete and verified via `node --test` and local multi-tab playtesting, the branch can be cleanly rebased or merged onto whatever build `main` is on later.

---

## 6. Decisions Left to the Builder

- Exact wire key abbreviations and float-rounding precision in `dist/net.js`.
- Exact reconciliation/interpolation constants (initial targets: 4 / 60 unit thresholds, 80 ms visual blend, 90 ms remote interpolation delay — tune during local simulated-latency playtesting).
- Exact DOM IDs and CSS rules for the inline room panel inside `#menu` (must obey all `AGENTS.md` DOM and roadside-sign styling invariants).
- Exact production `RELAY_URL` constant configuration (with automatic `ws://127.0.0.1:4190` fallback when served on localhost).
- Exposing `BUILD_NUM` cleanly from `dist/index.html` / `dist/game.js` for the client-to-client version handshake.
- Stripping static `matchRules.spots` / `matchRules.fresh` alongside car `spec` in snapshots.
- Keeping `relay/` out of `gh-pages` deploys (already guaranteed since `git commit-tree "HEAD:dist"` publishes only `dist/`).
