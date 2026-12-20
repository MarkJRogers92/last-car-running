# Last Car Running

An original arcade vehicle-combat game. Four cars enter, no respawns: be the last car running.

**[Play on GitHub Pages](https://markjrogers92.github.io/last-car-running/)**

Choose Mall After Midnight or Exit 96: Fossil Falls. Break marked shutters to open new routes and smash supply crates for repairs and ricochet rounds.

- Drive: WASD or arrows. Hold Space to fire straight ahead. Shift boosts, X drifts and E activates your car's special.
- Try Switchback, a short rally hatch with stronger brakes than the other cars. Steer and press Special for Hairpin: a sharp pivot that trades away speed.
- Controller and touch controls are listed in the in-game Controls panel.
- Chase and Tactical cameras are available on both arenas.

The game is self-contained in `dist/` with no runtime services. To test, run `node --test` (Node.js 22 or newer). For a local preview, run `python3 -m http.server 8000 --directory dist` and open `http://127.0.0.1:8000`.

GitHub Pages serves the contents of `dist/` from the `gh-pages` branch.
