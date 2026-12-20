# Last Car Running: After Hours Circuit

Make an original arcade vehicle-combat game with the grim, character-led atmosphere of Twisted Metal: Black and the surprising, playable arena gimmicks of Twisted Metal 4. Draw on the feel, not their characters, names, dialogue, music, or assets. The project name is Last Car Running.

## Milestone 1: Fossil Falls, one complete private chapter

- The Surveyor is the ex-surveyor of a shuttered roadside dinosaur park. His olive rally hatch and ivory survey stripes should be unmistakable in the rear-view silhouette. Establish his motive in one skippable line: “They shut the gates before I finished the survey. You’re standing on my last mark.” Write an original, short victory and loss beat, without interrupting play.
- Compose the chase view around one impossible-to-miss roadside landmark, one warm neon exit sign, cold wet pavement, and a narrow band of useful headlight spill. The arena should read by silhouette on phone and desktop, not depend on darkness as a filter.
- Let the player read and bait a Surveyor Hairpin, use the gift-shop shutter to change the fight, and recognize the result. The fight still ends when one car is left, not on a scripted sequence. Preserve Build 12 classic match behavior.
- Test an actual drive, destruction, opponent special, pause/skip, and result. Preserve keyboard, touch, reduced motion and gamepad behavior. Compare before/after screenshots, report frame timing on the available hardware, and do not claim simulated controls are physical controller QA. Package a private playtest and a short changelog; do not deploy to public Pages.

## Milestone 2: a genuinely different arena

Prototype a shuttered drive-in: projection tower, screen silhouette and an alternate route opened by a clearly marked breakable structure. Give the environment a different rhythm, texture and movement choice from the park. Keep mechanics readable under pressure and the base match short.

## Milestone 3: a compact story ladder

Combine the two authored chapters with the mall, distinct vehicle strategies, rival arcs and skippable outcomes. Grow the roster only when a new handling or combat mechanic changes the player's choices. Keep visual damage readable while driving. Stop once a private build demonstrates the three authored bouts and tools/verification are documented; report remaining gaps rather than claiming parity with a commercial game.

## Production guardrails

Build on the existing game, in this working branch. Do not publish to GitHub or Pages, contact anyone, change account settings, or spend credits without Mark's separate approval. Tripo: reference-first, use existing assets or no-cost routes if appropriate. Blender: clean silhouettes and detachable damage pieces, with reproducible source. ElevenLabs: use only an original voice or a cleared stock voice; use a readable caption or local scratch voice rather than spending unauthorized credits. Use worker routes only when available under already-included access; never fall back to a paid API. Keep the changes testable and reversible.

## First-pass art and QA direction

Make the Surveyor readable without a label: folded asymmetric cream transit mast, amber prism, white replacement fender, pale survey bars. Reuse the dinosaur as a crooked height-check mascot pointing to the shutter; torn ivory chevrons on both jambs communicate the breached state. Cold wet loop versus warm shortcut. No blinding flashes. Use an original facet proxy within the existing renderer before considering a larger rendering migration.

Keep all eight classic matches identical where gameplay rules are unchanged. Compare p95 frame interval and >50 ms frames for a fixed seed, same camera and viewport, over 60 seconds after warmup. Flag >10% p95 regression, unreadable hazards at 360 px, or unbounded object/listener growth through ten rematches. Treat these as proposed gates, not measured benchmark results.

Gameplay prototype “Last Admission”: the shop is a hook, not a straight tunnel. Preserve its current repair; two exits should offer actual choices. A north flank with breakable photo-backdrop cover is longer; south is faster and exposed. Place cover outside the narrow shutter/volcano throat. Test the same shot stopped before and passing after break, plus both routes in the coupe and broad van. Keep this inside the optional chapter until explicitly promoted.

## Art import and offline playtest

The private build still projects flat polygons onto a Canvas 2D context; it does not load GLB at runtime. Before generating a paid asset, prove the workflow with an owned placeholder or a Blender blockout. Keep the editable .blend and GLB outside the shipped folder, and use the silhouette as reference for existing facets or bake a small named mesh into a classic JavaScript data asset. Preserve hitboxes, wheel placement, damage parts, and procedural fallback. Verify the actual packaged entry point by unzipping and double-clicking index.html with no web server; avoid relying on fetch() for adjacent assets under file://.
