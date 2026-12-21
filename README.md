# Last Car Running

Four cars enter. There are no respawns. Be the last car running.

**[Play on GitHub Pages](https://markjrogers92.github.io/last-car-running/)**

## Build 17 · Scenery ready before you drive

Selecting a full map prepares the roads, signs and landmarks for all its districts. Trees and buildings keep their shapes as you approach, and distant scenery fades into view. Retrying a match reuses the same scenery.

Pick a car and choose **After Hours Circuit** to go from Fossil Falls through Dead Air Drive-In to Mall After Midnight. You can retry the current bout after a loss. Your driver determines the ending.

For one fight, choose an arena and press **Start match**. At Fossil Falls, turn on **Last Admission** to face the Surveyor. Select **Explore** to drive the full map on your own without damage or a time limit. Pause to leave.

| Full map | Footprint in game units | Districts | Permanent pickups |
| --- | ---: | ---: | ---: |
| Fossil Falls | 8,400 × 6,600 | 9 | 62 |
| Dead Air Drive-In | 10,400 × 5,200 | 11 | 76 |
| Mall After Midnight | 7,000 × 6,000 | 9 | 70 |

Each full map has two elevated crossings, eight jumps, breakable shortcuts and a pair of purple transfer rings at opposite ends. Rematches rotate through three starting grids. The **Full map ⇄** switch in the garage returns the circuit and single matches to their original compact layouts.

- Drive with WASD or arrows. Hold Space to fire. Shift boosts, X drifts and E uses your car’s special.
- Drive through glowing pickups to equip them. Press Q, use the right bumper, or tap the ammo display to cycle between the starter gun and loaded weapons. The second line previews the next choice.
- Drive fast along the blue arrows or hold Drift through a fast turn to earn one Breaker. It fires automatically on your next shot and leaves your selected ammunition intact.
- On touchscreens, tap Cruise for automatic throttle and Brake to cancel it. Check Controls for the complete keyboard, touch and gamepad guide.
- M, the controller View button or a tap on the radar pauses a full-map run and opens the street map. Choose a pickup type or mark a road to trace a route. Zoom in and drag for a closer look.
- C switches between Chase and Tactical. P or Escape pauses the fight.

See the [driver’s guide](docs/after-hours-circuit.md) for routes and weapon details.

## Local play and testing

Open `dist/index.html` directly, or run `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist` and open `http://127.0.0.1:8000`. The game works offline. The chase camera uses WebGL 2 when available and falls back to Canvas. Sound starts when you press **Sound off** to turn it on.

Run `node --test` with Node.js 24. See [playtest tools](docs/playtest-tools.md) for additional checks. GitHub Pages serves the contents of `dist/` from the `gh-pages` branch.
