# Last Car Running

An original arcade vehicle-combat game. Four cars enter, no respawns: be the last car running.

**[Play on GitHub Pages](https://markjrogers92.github.io/last-car-running/)**

**Build 14 · After Hours Circuit** takes you from Fossil Falls through Dead Air Drive-In to Mall After Midnight. Pick a car, then choose **After Hours Circuit** to challenge all three rivals. You can retry the current bout after a loss. The driver you choose determines your ending.

For one fight, select an arena and press **Start match**. The mall and park still support classic matches. At Fossil Falls, switch on **Last Admission** to challenge the Surveyor. Smash striped shutters for shortcuts and crates for repairs and ricochet rounds.

- Drive: WASD or arrows. Hold Space to fire straight ahead. Shift boosts, X drifts and E activates your car's special.
- Try Switchback, a short rally hatch with stronger brakes than the other cars. Steer and press Special for Hairpin: a sharp pivot that trades away speed.
- Controller and touch controls are listed in the in-game Controls panel.
- Chase and Tactical cameras are available in all three arenas. Press C to switch views. P or Escape pauses.

The game is self-contained in `dist/` with no runtime services. To test, run `node --test` (Node.js 24). For a local preview, run `python3 -m http.server 8000 --directory dist` and open `http://127.0.0.1:8000`.

GitHub Pages serves the contents of `dist/` from the `gh-pages` branch.
