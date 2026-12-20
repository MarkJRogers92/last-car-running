# After Hours, build 04

The first arena stays Mall After Midnight. Same three cars, same map and destructible routes, same last-car-standing objective.

- Rivals reroute around solid walls and back out of jams. Ramming credits the striking car, and glancing along an arena edge no longer repeatedly deals crash damage.
- Touch: tap Cruise for throttle, steer with the left thumb and hold Fire with the right. Brake, pause or opening Controls cancels Cruise. Gas and Brake still work without Cruise.
- Standard controller: use the D-pad to choose a car; Menu/Options starts the match.
- Sound is opt-in. Engine pitch follows speed and stops when the match is paused. Breaks, hits and pickups have short distinct cues.
- Use the stopped clock to orient in the food court. Photo and record kiosks mark opposite sides. A blown shutter leaves fragments overhead and across the threshold. Closed walls and shutters no longer show pickup and rival labels through them.
- The garage, pause and guide screens only redraw the arena when their view changes. Playing frames project each surviving polygon once.

Run `node --test tests/*.cjs` from the checkout. The integration tests simulate standard gamepad and touch events and use a Canvas recorder, rather than measuring hardware FPS or physical devices.
