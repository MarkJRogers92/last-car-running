# Last Car Running

Four cars enter. There are no respawns. Be the last car running.

**[Play on GitHub Pages](https://markjrogers92.github.io/last-car-running/)**

## Build 18 · Afterburn

Inspired by *Twisted Metal: Black* and *Twisted Metal 4*, Build 18 adds dynamic combat lighting, atmospheric weather, two new weapons, explosive hazard barrels, universal energy attacks, a live kill feed, and target telemetry—while keeping offline play, Compact mode, Canvas 2D fallback, and preloaded full-map scenery intact.

- **WebGL 2 visual overhaul**: Up to 8 real-time combat point lights (explosions, fire pools, wrecks, shields, and special projectiles) reflecting across wet asphalt, buildings, and cars; additive fire/plasma/shockwave pass; storm lightning flashes and rain streaks (Mall & Fossil Falls); sunset dust/embers (Dead Air Drive-In); persistent scorch decals; billowing wreck fire & smoke plumes; ice-crystal frozen shells and orbiting cyan shield rings; boost FOV punch and impact screen shake.
- **New weapons & hazards (full maps)**: **Napalm** (leaves burning fire pools with burn DoT), **Mortar** (heavy splash blast that shatters cover), and 8 explosive **FUEL** barrels per full map that chain-detonate.
- **Universal energy attacks**: Spend boost energy with **Freeze (`F`)** to halt a rival (`2.2s`), **Shield (`R`)** to block 75% incoming weapon damage and extinguish fire (`2.3s`), or **Rear Mine (`G`)** to blast pursuers.
- **HUD & audio**: Live `#killfeed`, `#tactics` energy bar, `#mph` speedometer, status badge (`FROZEN` / `BURNING` / `SHIELD`), target range/HP readout, off-screen rival chevrons, Napalm/Mortar map filters, and 10 new procedural audio cues.

Pick a car and choose **After Hours Circuit** to go from Fossil Falls through Dead Air Drive-In to Mall After Midnight. You can retry the current bout after a loss. Your driver determines the ending.

For one fight, choose an arena and press **Start match**. At Fossil Falls, turn on **Last Admission** to face the Surveyor. Select **Explore** to drive the full map on your own without damage or a time limit. Pause to leave.

| Full map | Footprint in game units | Districts | Permanent pickups |
| --- | ---: | ---: | ---: |
| Fossil Falls | 8,400 × 6,600 | 9 | 62 |
| Dead Air Drive-In | 10,400 × 5,200 | 11 | 76 |
| Mall After Midnight | 7,000 × 6,000 | 9 | 70 |

Each full map has two elevated crossings, eight jumps, breakable shortcuts, explosive FUEL barrels and a pair of purple transfer rings at opposite ends. Rematches rotate through three starting grids. The **Full map ⇄** switch in the garage returns the circuit and single matches to their original compact layouts.

- Drive with WASD or arrows. Hold Space to fire. Shift boosts, X drifts and E uses your car’s special.
- Spend boost energy with **F** (Freeze bolt), **R** (Energy shield), or **G** (Rear mine). On a gamepad during play: LB freezes, D-pad ↑ shields, D-pad ↓ drops a mine.
- Drive through glowing pickups to equip them. Press Q, use the right bumper, or tap the ammo display to cycle between the starter gun and loaded weapons. The second line previews the next choice.
- Drive fast along the blue arrows or hold Drift through a fast turn to earn one Breaker. It fires automatically on your next shot and leaves your selected ammunition intact.
- On touchscreens, tap Cruise for automatic throttle and Brake to cancel it. Check Controls for the complete keyboard, touch and gamepad guide.
- M, the controller View button or a tap on the radar pauses a full-map run and opens the street map. Choose a pickup type or mark a road to trace a route. Zoom in and drag for a closer look.
- C switches between Chase and Tactical. P or Escape pauses the fight.

See the [driver’s guide](docs/after-hours-circuit.md) for routes and weapon details, and [AGENTS.md](AGENTS.md) for architecture, test invariants, and the GitHub Pages release workflow.

## Local play and testing

Open `dist/index.html` directly, or run `python3 -m http.server 4189 --bind 127.0.0.1 --directory dist` and open `http://127.0.0.1:4189`. The game works offline with zero build step or package installs. The chase camera uses WebGL 2 when available and falls back to Canvas. Sound starts when you press **Sound off** to turn it on.

Run `node --test && git diff --check` with Node.js 24. See [playtest tools](docs/playtest-tools.md) for additional checks. GitHub Pages serves the contents of `dist/` from the `gh-pages` branch.
