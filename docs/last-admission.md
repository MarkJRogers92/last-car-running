# Last Admission · private playtest 01

Unzip the whole folder and open `index.html`. Pick **Fossil Falls → Last Admission · The Surveyor → Start the match**. The four classic cars and both classic arenas still work without the chapter toggle.

The Surveyor’s old park now has a crooked dinosaur height check, cold pavement, a warm shop exit and a repair behind the shutter. His olive hatch carries an ivory transit, amber prism and mismatched fender. Look for the amber arrows. He commits for 0.65 seconds before pivoting and shedding speed. Move off that line, then hit him during the seven-second cooldown. Ram the shutter and let off the gas as you turn. North offers a breakable photo set, south is faster and exposed.

Skip the radio line with Enter, LB, a tap or driving input. WASD or arrows drive, Space fires, Shift boosts, X drifts and E triggers the special. C switches camera. Pause with P, Escape, Menu or Ⅱ. The outcome appears with the ordinary elimination recap. Rematch or return to the garage immediately.

## Local checks

- All 67 Node tests passed. Against Build 12 at `bc0b28d`, the two arenas × four cars had identical state and impact events on every step through elimination for both idle and driving replays.
- Tape Deck and Free Sample broke the shutter, picked up the shop repair and completed both hooks using steering and throttle. South saved 14 and 16 simulation ticks respectively. An identical shot stopped at the photo set and passed after destruction.
- The rendered Repo Truck replay broke the gate, saw the rival pivot and won at 0:14. Ten subsequent defeats and resets held at 36 listener registrations, 201 DOM nodes, 19 board entries and zero previous boards reachable after forced collection. Keyboard, concurrent pointer events, simulated standard gamepad, reduced motion, pause, skip and camera were exercised.
- Apple M2, macOS arm64, Node 24.20.0, Skia Canvas, 1280 × 650 chase, seed 9617, 300 warmup frames then 60 seconds. Build 12 rival had 2,180 frames, 30.515 ms p95 interval, six over 50 ms. Last Admission had 2,760 frames, 28.447 ms p95, two over 50 ms. This is a paced CPU raster loop with identical inputs and freshly seeded boards every 300 frames. It includes the chapter’s new camera pitch and encounter. The last label visibility fix was tested separately.
- The before view barely showed a dinosaur head. At 360 and 1280 canvas pixels the new mascot points down the shutter, with ivory remnants after breach. The first north capture exposed a wall across the camera. The cutaway now clears the car and respects label occlusion.

These are native Canvas pixels with a simulated DOM and input devices. Browser layout, browser frame pacing, physical phones, gamepads and listening tests are still open. No public build was changed. The next milestones are the drive-in and three-bout circuit.
