# Last Car Running

Four cars enter. There are no respawns. Be the last car running.

**[Play on GitHub Pages](https://markjrogers92.github.io/last-car-running/)**

## Build 15 · After Hours Circuit

Pick a car and choose **After Hours Circuit** to go from Fossil Falls through Dead Air Drive-In to Mall After Midnight. You can retry the current bout after a loss. Your driver determines the ending.

For one fight, choose an arena and press **Start match**. The mall and park keep their original classic matches. At Fossil Falls, turn on **Last Admission** to face the Surveyor. The Circuit, Last Admission and Drive-In all feature the new weapon rack and jump lanes.

- Drive with WASD or arrows. Hold Space to fire. Shift boosts, X drifts and E uses your car’s special.
- Drive through glowing pickups to equip them. Press Q, use the right bumper, or tap the ammo display to cycle between the starter gun and loaded weapons. The second line previews the next choice.
- Drive fast along the blue arrows or hold Drift through a fast turn to earn one Breaker. It fires automatically on your next shot and leaves your selected ammunition intact.
- On touchscreens, tap Cruise for automatic throttle and Brake to cancel it. Check Controls for the complete keyboard, touch and gamepad guide.
- C switches between Chase and Tactical. P or Escape pauses the fight.

See the [driver’s guide](docs/after-hours-circuit.md) for routes and weapon details.

## Local play and testing

Open `dist/index.html` directly, or run `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist` and open `http://127.0.0.1:8000`. The game works offline. The chase camera uses WebGL 2 when available and falls back to Canvas. Sound starts when you press **Sound off** to turn it on.

Run `node --test` with Node.js 24. See [playtest tools](docs/playtest-tools.md) for additional checks. GitHub Pages serves the contents of `dist/` from the `gh-pages` branch.
