# Lyoko show-reference animation pass (Dec 15, 2026)

Baseline: `lyoko` at `274c89ff3096e3ef62af0ffd61450b47c94ef26d` (Fixed gameplay bugs). This pass is local; no commit or push. Continue from the working-tree diff, not just the baseline.

## Show references and edits

The review used ordered stills from the original episodes. The official player did not reliably play or seek, so the references below use gallery frame numbers, not measured episode timestamps. Reference imagery was not added to the project.

| Scene | Aired reference | Applied treatment |
|---|---|---|
| Surface Code Lyoko victory | [25, Code: Earth](https://www.codelyoko-leguide.fr/en/25/gal), frames 385 and 391–394 | White-cyan bands rise around the tower. Applying this tower motif to the whole squad victory is a game adaptation. |
| Forest deletion | [54, Lyoko Minus One](https://www.codelyoko-leguide.fr/en/54/gal), 350–355, 361, 369 | The terrain is erased behind a warm, pale yellow-white edge. The dark tower silhouette and overexposed horizon replace the early red/cyan digital look. Other surface-sectors share the effect; those losses are not scene-for-scene recreations. |
| Core Defense | [53, Straight to Heart](https://www.codelyoko-leguide.fr/en/53/gal), 311, 313, 347–358; [65, Final Round](https://www.codelyoko-leguide.fr/en/65/gal), 369–386 | Victory holds a cool cyan Core and narrow power lines. Defeat has a gold-white ignition and branching burst, then a dark blue aftermath. The game's rising sea is retained as a game-specific beat. |
| Key Run | [52, The Key](https://www.codelyoko-leguide.fr/en/52/gal), 293–305 and 308–309 | Warm scan bands, release, and Aelita slumping onto the visible deck for drain defeat. Key victory keeps the camera in front of the Interface. The Maze Loss camera and the game-specific Interface / failure story remain. |
| Scyphozoa and possession | Episodes [54](https://www.codelyoko-leguide.fr/en/54/gal) (244–288) and [65](https://www.codelyoko-leguide.fr/en/65/gal) (245–255) | Brace, reaching and winding tendrils, suspended hold, release and X.A.N.A. pupil marks. No instant costume replacement or pupil marks during plain memory drain. |
| Inter-sector travel | [29, Exploration](https://www.codelyoko-leguide.fr/en/29/gal), 112–121 and 352–367; Episode 1 shaft | Pearly segmented SCIPIO capsule with vertical recovery beam, stacked blue Way Tower data panes, and white-violet Data Tunnel departure. The squad transfer is an adaptation, not a Skid launch. |
| Tower interior | Episode [54](https://www.codelyoko-leguide.fr/en/54/gal), 333–341; CodeLyoko.fr tower art in detailed handoff | Dim Eye floor, white launch rings, upright blue-beam lift, stacked screens, unfolding lavender console, and two-arm touch. Code XANA changes the text, not the whole terminal. |

The changes are presentation-only: ownership, damage/life points, possession timing, Key Run traps and waves, Core shield order, victory/unlock conditions, the victory-only travel lock, and packet formats were not changed. Virtualization and devirtualization have not been reauthored. App audio and binary GLBs were not reauthored.

## Files

- Endings: `wavelink/web/static/GameEndingCinematic.js`; assertions in `tests/browser/lyoko/lyoko-endings-browser.py` and `tests/browser/lyoko/lyoko-carthage-browser.py`.
- Possession: `wavelink/web/static/lyoko-avatar.js`, `lyoko-scyphozoa.js`, rig coverage and a dedicated preview fixture. See [possession handoff](LYOKO_POSSESSION_ANIMATION_HANDOFF.md).
- Travel: `WayTowerTravelSequence.js`, `lyoko-travel-fx.js`, `lyoko-travel.js`; see [travel handoff](LYOKO_TRAVEL_ANIMATION_HANDOFF.md).
- Tower: `lyoko-world.js`, terminology coverage and dedicated browser fixture; see [tower handoff](LYOKO_TOWER_ANIMATION_HANDOFF.md).

## Verification

- On the Mac, isolated Chromium/Metal WebGL: `tests/browser/lyoko/lyoko-endings-browser.py` passed two-station deletion, reset/rematch, possession terminal, synchronized Free-Roam and Sector 5 transfer. The scenarios use staged starting states, not a complete unassisted playthrough.
- `tests/browser/lyoko/lyoko-carthage-browser.py` passed both `CARTHAGE_SCENARIO=CORE_DEFENSE` and `CARTHAGE_SCENARIO=KEY_RUN`, including staged Core/Key results and separate gameplay assertions. Reviewed rendered tower, deletion, Core flash/burst and Key result frames.
- Dedicated WebGL fixtures passed for tower consoles/lift, four possession stages and all five avatar portraits, Way Tower transition, and all four Carthage travel destinations. See detailed handoffs for commands, exact assertions and screenshots.
- Render outputs (ignored/untracked): `build/lyoko-show-animation-20261215/`, `build/lyoko-possession/`, `build/lyoko-travel-animation/`. Use the relevant detailed handoff to regenerate a capture.
- Reproduce on this Mac: activate the project's radio Conda environment then set `LYOKO_BROWSER_ANGLE=metal PYTHONPATH=. PYTHONDONTWRITEBYTECODE=1` before running the Python fixtures from this checkout. No physical SDR or phone/Safari verification; exact shot timing, show playback and all gameplay permutations were not verified.

- Final integrated run: all 11 `tests/games/lyoko/lyoko-*.cjs` suites passed, including trap lock, three-stage Core defeat rules, Ride Along and 60 Way Tower cases. Changed JS syntax and `git diff --check` passed.
