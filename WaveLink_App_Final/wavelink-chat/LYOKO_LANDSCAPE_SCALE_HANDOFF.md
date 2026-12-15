# Lyoko landscape-scale handoff

Baseline: local `lyoko` at `0df6a61` (committed 1.25× pass), with the earlier Escape fix already committed. This task changed the local tree only.

## Better reference shots

- [Wrong Exposure, Forest overhead chase](https://img.codelyoko.fr/galeries/90_medusee/Medusee_256.jpg): both warriors, bridge edges, massive trunks, and several island layers share one shot. Compare grounded characters to the width of their own ledge, then use far islands for depth. [Episode video](https://www.youtube.com/watch?v=d84hYzEWHqg).
- [Wrong Exposure, cliff-edge view](https://img.codelyoko.fr/galeries/90_medusee/Medusee_276.jpg) and [Lyoko Minus One gallery](https://www.codelyoko-leguide.fr/en/54/gal), frames 351–355: the ordinary trunks are not the same scale as giant ridges, cliffs, and towers.
- Cross-checks: [Sabotage](https://www.codelyoko-leguide.fr/en/61/gal), frames around 007–031 for the Mountain rock silhouettes and 313–355 for Ice horizon; [Down to Earth](https://www.codelyoko-leguide.fr/en/93/gal) around 163 and 241–253 for layered Ice terrain. These are selected episode frames, not a measured map or an episode-wide unit scale.

## Interpretation and implementation

Three times the original terrain length (2.4 times the 1.25× baseline; 5.76 times its projected area) for all four **playable** surface maps. Separate distant landform silhouettes reach roughly 8× the original map radius and are **not** playable. A literal uniform 8× dry survey lost a two-way Forest tower route with a five-unit nav grid. It also exceeded the old ±327.67 m wire range and would make existing runs much longer; the prototype failure is not proof that an entirely new 8× traversal design is impossible. At the comparable Forest start, the tower HUD moved from about 253 to 616 m, with no change to warrior size or speed.

- `wavelink/web/static/lyoko-world.js`, `lyoko.js`: scale visible and collision terrain, ring and tower anchors, sea height, radar, and map bounds together. Keep the local squad/equipment arrangement at the existing scale. Keep character, tower, vehicle, monster and Carthage models untouched. New distant sector silhouettes use low-detail floor/wall geometry, muted colors, five distant placements, and no collision/navigation/minimap entry. Surface camera far plane, flight limits, and horizon fade cover the new extents. Carthage retains its original far plane and does not get a vista layer.
- `wavelink/web/static/models/lyoko/tower-sites.json`: retains all original ordered surface tower pairs/indices and the exact previous Carthage record. Uses the existing `tools/build_lyoko_tower_sites.cjs` rebase option to reseat deployment clusters near their transformed coordinates and remeasure routes. Reproduce by exporting this commit's old survey and passing its filename in `SURVEY_REBASE_FROM`.
- `wavelink/games/lyoko.py`, `wavelink/games/hub.py`: add wide state and monster kinds (0x22, 0x23), plus tagged wide travel-origin encoding. Absolute coordinates outside the legacy ±327.67 range select the 2.5 cm quantizer (±819.175); the active player clamp is ±800. Event angles, epoch, velocities, LP, packet lengths and legacy narrow messages remain unchanged. New and old game builds must not share a lobby: they also disagree on terrain coordinates. No real radio configuration or hardware changed.

## Verification

- Node: all 12 `tests/lyoko-*.cjs` suites; 24 surface layouts, both code routes per layout, and 60 Way Tower sector/loadout combinations. A Carthage load failure in the test log is injected to prove rollback.
- Python: `LYOKO_TEST_PARTS=12 PYTHONPATH=. python -u tests/test_lyoko.py` (56/56), parked-vehicle and ride suites, plus `PYTHONPATH=. python -u tests/test_lyoko_surface_range.py` (legacy packet sizes, far positions and unchanged aim precision, and encrypted two-station delivery near 750 m).
- Chromium: normal gameplay inputs and screenshots on all four surfaces. The broad controls script also passed Key Run startup; it again hit the previously recorded intermittent Core Defense reload/gateway issue. The isolated Chromium Core Defense rerun passed; unchanged Carthage assets and objective flow also passed the Node suite. The new `tests/lyoko-surface-vista-browser.py` verifies wide vistas only load on the surfaces and captures staged establishing views. Real keyboard-controlled mounted Forest → Ice travel passed, and a staged two-station WebGL Forest → Ice → Mountain run passed. These checks are not a full mission playthrough or a physical phone/SDR test.
- Screenshots: `build/lyoko-landscape-scale/`, including `wide-forest.png` and `wide-mountain.png`. Reopen all stations on the same new build and start a fresh lobby. No commit or push by this task.
