# Carthage Key Run wave and Scyphozoa handoff

Baseline: `lyoko` at `9912ee49c6b7a10d152b1b60046c0a3a73ea2b40`, with prior local travel, vehicle and Carthage fixes preserved. Latest scope is Key Run only. Core Defense and surface mission rules were not changed.

## Rules implemented
- The initial Arena squad of three is active before the maze timer. Destroying only one or two enemies never queues a replacement. If the team clears the entire first wave after starting the maze, wave 2 deploys as one squad after a 6.5 s breather. The Key still stops traps/the timer, retires the lower encounter, and unlocks the lift without requiring a wave clear.
- One final squad of three Creepers deploys together when a human reaches the playable Interface terrace. It does not keep refilling as individual Creepers die. Their first attack warnings are offset from one another so the grouped spawn does not mean a simultaneous opening volley. Existing surveyed support and player-clearance rules apply. Monster IDs and the existing wave counter keep the batch recognizable in the current round; no packet fields or packet sizes changed.
- Scyphozoa uses the same seeded 70% encounter roll the user previously requested. In Key Run, the roll is not a terrace-arrival trigger. In a selected round it first becomes eligible at a randomized **40–65% of actual Interface download progress**, with Aelita at the terminal, the terrace wave deployed, and a player actively downloading. A quiet seed cannot spawn it. The download, rescue and drain endings retain their prior rules. The existing surface-sector random-time window is unchanged.

## Checks
- `node tests/games/lyoko/lyoko-carthage.cjs`: separate assertions for no partial refill, full wave 2 after the breather, host reload between waves, one terrace squad and no one-at-a-time replacement, long idle before download, delayed encounter, paused download, real drain endpoint, and a full quiet-seed victory. Existing Core Defense, Carthage collision, and transfer cases in the same suite are still covered.
- Normal controls: activate radio Conda, set `PYTHONPATH=.`, `PYTHONDONTWRITEBYTECODE=1`, and `LYOKO_BROWSER_ANGLE=metal`; use `python -u tests/browser/lyoko/lyoko-carthage-controls-browser.py` for the encounter seed and `LYOKO_KEY_QUIET=1` for the quiet seed. This uses disposable localhost/simulated radio, real input, and read-only positions for aiming/navigation. No physical RF or phone was used. No commit or push.

Verified browser quiet seed `0`: ordinary live Arena→Key→elevator→Interface controls, all three terrace Creepers destroyed using real aiming/firing, download reached Victory with no Scyphozoa, and Rematch restored wave 1. The delayed appearance was also observed in live browser play on the encounter seed while pressing F (at about 63% progress).

## Follow-up: physical trap lock prerequisite
- `wavelink/web/static/lyoko-carthage.js` exposes the lock only after every authored trap has reached its parked offset and stopped moving, after updating the matching collision boxes. Pressing the Key stops the timer immediately, but the lock remains false while traps settle.
- `Sector5CoopManager.stepEscort` requires that settled lock, the stopped maze timer, and the Interface-download phase before a waiting Scyphozoa can spawn. The previously verified 70% roll, progress delay, waves and rescue/drain rules are unchanged.
- `node tests/games/lyoko/lyoko-carthage.cjs` passed a deliberately accelerated test fixture: activate the Key with displaced traps, place the player at the Interface at the seeded reveal progress, and hold F. No appearance while the traps are still moving; the same eligible encounter starts once they and their collision boxes settle. The normal-controls browser regression also asserts the lock at the observed reveal.
- Updated `code_lyoko_game_complete_spec.md` with the trap-lock prerequisite and the Core Defense loss rule requested in the same follow-up.

The normal-controls Chromium run confirmed `trapsLocked` at a live Scyphozoa reveal around 62.6% download, then completed the run and reset correctly on Rematch. No staging of the Key, traps, download or encounter was used in that run. See also `LYOKO_CARTHAGE_ENEMY_HANDOFF.md` for the separate full Core LP-order and zero-only defeat tests.
