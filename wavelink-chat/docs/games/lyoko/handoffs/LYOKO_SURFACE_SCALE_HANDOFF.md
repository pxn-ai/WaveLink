# Lyoko surface-sector scale handoff

Baseline: local `lyoko`, `7a86784` (clean when work began). Local changes only; no commits or pushes by this task.

## Reference and choice

Compared visible Forest scenes in the original episode imagery, especially [#54, Lyoko Minus One](https://www.codelyoko-leguide.fr/en/54/gal) (frames 265, 351, 354, 355) and [#90, Wrong Exposure](https://www.codelyoko-leguide.fr/en/90/gal) (frames 308, 312, 340, 344, 352). Used lower trunk silhouettes near the warriors' ground line, not the often cropped treetops, distant trees, or tower shafts. As an approximate check, in #54 frame 351 a prominent near-ground trunk is about half a warrior's apparent height; different depths and trunk variants make this a visual cue, not a calibrated measurement. In the shipped Forest mesh, sample standard trunk shaft cross sections are around 0.72–0.84 world units against a 1.80-unit warrior. At 1.25×, they are roughly 0.90–1.05 units. The larger trunks and taller, more widely spaced silhouettes read better in the game without using an exact series scale. In comparable Forest spawn framing, the red-tower HUD distance rose from about 203 m to 253 m.

## What changed

- `wavelink/web/static/lyoko-world.js`: single 1.25 multiplier for the four shipped surface sectors, applied around each supplied map's existing origin. The same transform applies to collision floors/walls/hulls, floor-index buckets, radar radius, sea level, transfer rings, pads, pickups, and monster spawn coordinates. GLBs and .terrain files stay unchanged. The most extreme Desert collision coordinate is about −314.3 world units, inside the existing ±320 player clamp and ±327.67 multiplayer encoding. No packet change.
- `wavelink/web/static/lyoko-nav.js`: route from the actual surface-ring landing point via its sampled waypoint before smoothing; do not plan a four-unit skip over missing surface floor as a short ground hop. These changes resolved an observed Desert ring stall and a false Ice foot route into the Digital Sea without changing Aelita's ability rules.
- `tools/games/lyoko/build_lyoko_tower_sites.cjs` and `wavelink/web/static/models/lyoko/tower-sites.json`: rebase the 24 existing ordered surface tower-pair layouts without reshuffling indices; remeasure both travel directions against current terrain and adjust two deployment areas (Forest and Ice). Carthage's survey record is identical to baseline. To reproduce, export baseline `tower-sites.json` to a temp file and set `SURVEY_REBASE_FROM=/path/to/old-survey.json` when running `node tools/games/lyoko/build_lyoko_tower_sites.cjs`. Without that option the tool does a fresh survey. A stale, unscaled surface survey is not applied in the game.
- Models and dimensions for warriors, vehicles, monsters, towers and Carthage were not changed. Ground speed and character abilities were not scaled. Use the same new checkout at all multiplayer stations, and start a fresh lobby rather than resume a pre-scale match.
- Added `tests/games/lyoko/lyoko-surface-scale.cjs`; strengthened the layout check and made the Way Tower browser test use actual approach altitude.

## Recheck

- Run `for t in tests/games/lyoko/lyoko-*.cjs; do node "$t" || break; done` for Node regressions. The gameplay suite exercises both AI codes on all retained layouts; Way Tower regression exercises 60 directed trips/loadouts.
- With local Playwright dependencies: `LYOKO_BROWSER_ANGLE=metal PYTHONPATH=. PYTHONDONTWRITEBYTECODE=1 LYOKO_PLAYTEST_ART=build/lyoko-surface-scale/final python -u tests/browser/lyoko/lyoko-controls-browser.py`. This uses actual gameplay controls from the Game Center and checks each surface and both Carthage starts. The first broad run failed Carthage's Core Defense gateway once after reload; a clean rerun passed without changing any Carthage code. Do not treat one pass as proof of full Core Defense reliability.
- Same env for `tests/browser/lyoko/lyoko-way-tower-controls-browser.py` (mounted Forest → Ice, ending staged to unlock travel) and `tests/browser/lyoko/lyoko-way-tower-browser.py` (simulated stations). No physical phone, Safari, or SDR verification.

## Verified on the final local tree

All 12 Lyoko Node suites passed, including both code runs on all 24 surface layouts and 60 directed Way Tower/loadout cases. Chromium controls passed on all four surfaces and on the Core Defense and Key Run starts. Forest → Ice mounted Way Tower travel passed with real controls, and staged simulated two-station Forest → Ice → Mountain travel passed with mounted LP preserved. Inspected all four surface playtest screenshots in `build/lyoko-surface-scale/final/`. The immediate Ice doorway-exit screenshot can catch an obstructed camera frame; the pre-resize touch QA screenshot shows the same artifact. This task did not change doorway camera behavior.
