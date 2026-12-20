# Dead Air Drive-In · Build 14

Pick **Drive-In** or press D-pad Down in the garage. Press **Start match** or Menu. Skip June’s station ID with a tap, Enter, LB or driving input.

June Static runs the projection booth on 87.3 FM. Her twin-reel van leaves a violet decoy behind it. Cut wide when you see the ring. Outside rows lead behind the screen without breaking it. Smash the striped panel to open a straight firing lane. The first driver through can scoop up the cyan boost refill. Breaking the speaker racks leaves debris. Press C or tap Tactical cam to see the layout.

The print, projection booth and van equipment are original shapes in the existing renderer. Reduced motion holds the film scratches still. The fight uses normal armor, Confetti damage and elimination rules.

Run `node --test` for the arena, route, AI, pickup and input checks. With the dependencies in `docs/playtest-tools.md`, run the following from the project folder.

```sh
node tools/playtest.cjs drive dist playtest/drive driveArena
node tools/playtest.cjs bench dist playtest/drive driveArena
```

## Original prototype checks

All 74 tests passed. Both untouched classic lineups across four cars again matched Build 12 through their idle and driving replays. The new arena produced outcomes in 4.1–17.3 seconds in eight idle or straight-charge probes. Free Sample drove through the screen and collected the refill in the rendered input replay, winning at 0:11. At 360 canvas pixels the stationary print, projector, screen stripes and violet decoy warning were visible. The 60-second M2 CPU raster run at 1280 × 650, seed 8730, measured 2,767 frames, 27.285 ms p95 and one frame over 50 ms. This uses the same harness and device limits as Last Admission.
