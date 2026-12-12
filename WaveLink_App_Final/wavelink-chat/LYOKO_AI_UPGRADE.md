# Lyoko AI upgrade — implementation and verification

## Scope and controls

Local baseline: branch `lyoko`, commit `a9292ac`. These changes apply to Lyoko Co-op. PvP remains last warrior standing. The prompt and original model assets are not replaced.

- **Ride:** press **R** or the contextual touch button to offer, accept, leave, or drop Aelita; **B** or the separate touch button declines an offer. A driver must own the active vehicle, be nearby, and share Aelita's allegiance. The host validates offers/boarding, driver state, and expiry. The passenger has independent HP, does not steer, and cannot fire or use wings while attached. Destroying or leaving a vehicle, arriving near the tower, capture, driver loss, or different allegiances break the ride. With no safe step to the floor, the passenger falls normally.
- **Tuning:** use `?lyokoAI=easy|normal|hard` on the host's game page; normal is the default. Add `lyokoDebug=1` for host-only HUD telemetry. This is development tuning, not a lobby feature or an RF field.
- **Versioning:** update all local stations together and start a new room. The layout index still occupies the same room field but now resolves to updated data; mixing releases can place stations on different layouts.

## Warrior and squad AI

The host runs per-warrior tactical decisions with a seeded reaction/aim model. Perception refreshes about 6–7 times/s with 112° horizontal FOV, height/range checks, close awareness, occlusion, and approximately 3.4 seconds of last-seen memory. Tactical decisions run roughly 2–4 times/s, depending on profile. Aim is reacquired after a bounded delay, turns take time, and shots have finite lead and error. The same primary attack and swept collision code serves human and AI warriors. Local steering, acceleration, defensive moves, and tower interaction timing run at the game timestep. The host uses only bounded tactical context; there is no wire payload for decisions, path points, or perception.

Loyal Aelita picks a stable active ally using distance and short-lived route estimates when sight/geometry makes straight-line distance misleading. She maintains space, follows while the tower is locked, looks for targets around threatened allies, and can interrupt her objective to assist. Closing urgency caps ordinary waiting; she can continue without an active loyal human. Corrupted Aelita has a finite attack window, then resumes Code XANA. The initial optional engagement probabilities are 79%, 61%, 39%, and 20% as effective support grows (thresholds 0, 1, 3, and 6). Support is weighted by local distance, line of sight, ally HP, and combat activity, not overall monster count. Her actual shot frequency depends on range, line of sight, cooldown, and mission urgency. Corrupted warriors use character-specific attack distances, abilities and guard/escort offsets. The host monster director distributes capture defense, intercept, screen and flank roles while preserving weapon, collision, and rescue rules.

The ground planner shares the terrain/capsule navigation grid, preserves explicit standard transfer-ring interactions, caches routes, and replans around stalls. Aelita considers wings only for clear, time-bounded shortcuts or escape with safe landing. Following the team does not automatically spend them. Tower approach, door alignment, lift setup and terminal preparation are separate steps; Code Lyoko and Code XANA keep the existing three-second hold and interruption rules.

## Ability timing

| Warrior | Active | Recharge |
|---|---:|---:|
| Odd | 4 s | 18 s |
| Aelita | 10 s | 30 s |
| Yumi | 1.32 s effect | 22 s from activation |
| Ulrich | 4 s | 18 s |
| William | 5 s | 25 s |

Timed powers recharge after expiration or cancellation. The HUD distinguishes active, recharging (remaining time and progress), and ready. Timers in a replica do not confer gameplay authority.

## RF and code map

Ride requests use existing 12-byte event framing (event type 15). The offer epoch and attachment state use formerly unused high bits in mission flags, preserving snapshot size; mount/dismount changes can request the existing faster host sync. AI ally fire and AI ability visuals use existing event payload fields. New room layouts need matching versions but do not enlarge the protocol.

| Files | Purpose |
|---|---|
| `wavelink/web/static/lyoko-mission.js`, `lyoko-nav.js` | AI, ground navigation, combat, tower approaches |
| `wavelink/web/static/lyoko-director.js`, `lyoko-encounters.js` | Host monster squads and targeting |
| `wavelink/web/static/lyoko-rides.js`, `lyoko.js`, `lyoko-physics.js`, `lyoko-world.js`, `index.html` | Rides, collision, HUD, controls, ability effects |
| `wavelink/games/lyoko.py`, `hub.py` | Ride requests and snapshots |
| `tools/build_lyoko_tower_sites.cjs`, `wavelink/web/static/models/lyoko/{tower-sites.json,README.txt}` | Survey and layout data; Carthage layout unchanged |
| `tests/lyoko-{gameplay,monster-tactics,rides,tower-layouts}.cjs`, `tests/test_lyoko_rides.py`, `tests/lyoko-ai-browser-smoke.py` | Regression coverage |

## Layout survey and validation

The survey uses collision floors and both directed ground/transfer paths. Direct range is horizontal tower separation. The second range is walking-equivalent graph cost including transfers, not measured walking distance or live time. The Mountain gain is modest because its short transfer links restrict the available pairs.

| Sector | Direct | Shorter ground route of each pair |
|---|---:|---:|
| Forest | 166–198.2 m | 100.3–102.3 |
| Desert | 159.1–347.9 m | 103.1–116.1 |
| Ice | 134.1–162.1 m | 179.9–191.2 |
| Mountain | 139.3–140.7 m | 84.5–85.3 |

## Reproduction

```sh
source /Volumes/Pasan_s_SSD/radioconda/bin/activate
node tests/lyoko-gameplay.cjs
node tests/lyoko-monster-tactics.cjs
node tests/lyoko-rides.cjs
node tests/lyoko-tower-layouts.cjs
node tests/lyoko-rigs.cjs
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=. python -m unittest discover -s tests -p test_lyoko_rides.py
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=. python -u tests/lyoko-ai-browser-smoke.py
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=. python -u tests/test_lyoko.py
```

## Results measured on the Mac

- The main headless gameplay suite passed **56 ground-only tower code completions**: both objectives in all 28 randomized layouts across the five sectors, with wings held on recharge. The runs drove the actual movement, door, lift and terminal code. Isolated no-enemy simulated travel-plus-code ranges were 15–38 s (Forest), 15–47 s (Desert), 20–50 s (Ice), 14–25 s (Mountain), and 21–54 s (Carthage). These are simulated, not measured player completion times.
- The corrupted-Aelita decision fixture tested 120 seeds per support tier. Combat was selected **93/120, 70/120, 51/120, 29/120** times from least to most support. This measures choices given a valid opportunity, not damage or kills in live play.
- The monster, ride (all four vehicles), rig, tower-route, and two ride-codec tests passed. The full Python suite passed its codec and three-station simulated-radio sections, including spectator state with zero spectator transmissions. It then timed out entering the browser spectator view after the desktop renderer, movement, and wings checks. The complete desktop/mobile browser matrix is therefore not certified.
- Separate Mac desktop Chromium checks passed: game opened through Game Center, GLB AI Aelita loaded and ran its brain, a keyboard offer boarded her onto Odd's Overboard, the passenger stayed on the socket while moving, and the dismount succeeded. No page errors. The mount fixture positioned an already mounted driver and nearby Aelita, then exercised the real interaction. The separate five-check browser lifecycle suite passed capture rendering, corruption, replacement, and zero page errors.
- Across 31,357 ticks in isolated headless tower runs, the measured runner step was about 0.009 ms median and 0.084 ms p95, with one-off cold work up to 396 ms. The surface grid builds in a separate graph pass peaked at about 34 ms. These are local JS/physics/route timings, not renderer FPS or a stress profile for a contested multiplayer room.

## Gameplay and spectator verification (December 12)

The Scyphozoa targets human or AI Aelita first. After a rescue it can divert to an eligible teammate, corrupt that warrior and return for Aelita. Corrupted Aelita retains opportunistic attacks and prioritizes the clean tower. Her corruption bonus is 200 LP on top of remaining health, capped at 300.

- A replacement keeps its player's station and statistics. A late spectator or returning host can see both the replacement and the original corrupted warrior. A host reload preserves capture height and Code XANA progress. The capture camera, objective display and final results now keep the captive, countdown and replacement score visible at the appropriate times.
- The Black Manta turns at its surveyed location to clear the spawn pads. The renderer, collision checks and AI use the same parking angle. AI Aelita gets a separate location when all four human pads are occupied.
- All six JavaScript suites passed, including both AI tower routes and full-team spawn clearance across 28 layouts in five sectors. The two ride codec tests and 31 codec and simulated-radio checks passed.
- During a live Desert Sector match with simulated stations, Carol used Watch and followed Alice. Aelita went from 90 to 290 LP upon corruption. Alice switched to Odd. Both stations displayed the same Code XANA win and Alice's result as Odd with one death. Carol sent zero gameplay updates. The host result panel also fit a 390-pixel viewport.

## Still to verify

The standalone Chromium launcher was blocked on macOS during this pass. The live checks above ran in the in-app browser. The complete automated browser matrix, physical phone controls, packet loss and rejoining on ANTSDR hardware, human-team balance and flight-assisted travel times still need verification.

## Visual and ride-first follow-up (December 12)

**Scyphozoa.** Compared the existing GLB with [aired image 1](https://img.codelyoko.fr/galeries/xana2/XANA_040.jpg) and [aired image 2](https://img.codelyoko.fr/galeries/xana2/XANA_030.jpg). The existing purple shell, dome and green markings were retained. The long strands now have softly fading edges, independently phased drift, and velocity lag; the capture pulses are thinner and warmer. Geometry, reach, timing and host logic were not changed. The rig test validates independent strand phases and the strand-only material. Mac Chromium rendered idle and a staged capture without console/page errors; this is not a whole-match or phone check.

**Passenger poses.** The Overboard uses a braced, staggered passenger stance behind Odd; the Overbike uses a forward-leaning pillion behind Ulrich; Yumi's Overwing uses a planted stance on the rear platform. References: [Overboard, episode 66](https://www.youtube.com/watch?v=PnlrGTFfOSY&t=1283s), [Overbike, episode 80](https://guide.codelyoko.fr/80), [Overwing, episode 40](https://codelyoko-leguide.fr/en/40). The [aired Black Manta scene](https://img.codelyoko.fr/galeries/66_renaissance/Renaissance_368.jpg) shows Aelita being carried limp at the front, not a cooperative rider. The rear supported pose in WaveLink is a deliberate gameplay adaptation. Poses and attachment points were calibrated against the shipped meshes without importing show assets.

**Ride priority.** A loyal AI Aelita handles a valid human-player offer before evaluating flight or combat decisions. With wings already active she can redirect to a checked landing near the driver, then board, with recharge preserved. She will not cut her wings over a gap or accept hostile/invalid offers. No new wire fields. The ten headless ride cases cover ready wings, in-flight redirection, and rejecting an unsafe landing. Set `LYOKO_SMOKE_AIRBORNE=1` on the browser smoke command above to check an airborne offer through the actual R key, followed by mounted movement and dismount.

The final shipped-mesh pose regression (`node tests/lyoko-passenger-pose.cjs`) passed all four vehicles at rest and banked. The airborne Mac Chromium smoke passed with zero socket separation while moving and 29.4 seconds of wing recharge remaining after boarding; no page errors.
