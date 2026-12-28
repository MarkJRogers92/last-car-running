# Build 95 · Real hills in Fossil Falls: design

**Why.** Mark: "I don't know if I've really seen a hill. We gotta find a better way." Four arenas have no raised ground at all; the others have flat terraces with straight ramps (steepest 0.19) laid on a ground that is painted as one endless flat sheet.

**Goal.** Fossil Falls gets ground that rolls. Roads, grass and pavements bend with it. A driver should see a hill from anywhere in the arena, lose sight of cars behind one, and leave the ground at a crest taken fast.

**Approved by Mark (27 Dec 2026).**
- Real rolling ground, made once by a generator and then shaped by hand. The same map every match.
- Fossil Falls first. The Drive-In and Hillcrest may follow.
- Hills about twice as steep as Hillcrest's ramps. Downhill gains speed, uphill costs some.
- Hills block shots.
- Buildings and set pieces stand on level ground.
- Fossil Falls' best times start over. Unlocks stay.
- Mirror puddles only on level ground.
- Pictures of the bare hills early.
- **On a separate branch. The live game and `main` stay at Build 94 until Mark says otherwise.**

**Not in this build.** Hills in other arenas, random terrain per match, compact maps, caves or overhangs, performance work.

**Approaches considered.** More ramps and terraces (cheap, but the thing nobody notices). Random ground per match (breaks routes, races and records). Chosen: one height map per arena drawn as a real surface.

**How.**
- `tools/build95-land.cjs` makes the height map from hand-placed hills plus natural roll, flattens it under buildings, bridges, set pieces and event streets, limits the slope and writes `dist/land.js`.
- `terrainAt()` reads it, so cars, props, pickups, rivals and the map agree. An arena without a height map plays exactly as before.
- The WebGL ground gets a mesh that uses the same road, grass and light code as the flat sheet. Static scenery is recorded as if flat, then each corner is lifted by the height under it, and faces that lie on the ground are cut to the grid first.
- Below-zero ground is impossible (the sheet has no depth), so valleys sit at today's level and hills rise from it.
- The Canvas fallback draws the same hills with larger faces.
