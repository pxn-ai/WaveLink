# Carthage escape QA and follow-up fixes

Baseline: clean `lyoko` at `81b81cc`. This audits the full escape in `LYOKO_CARTHAGE_FULL_ESCAPE_HANDOFF.md`. No commit/push.

## Findings and fixes

1. **Riders did not emerge through the actual aperture.** The aperture used the host pad while each rider's animation began independently above their own pad. A common sky-gate transform now drives both the portal art and all five formation slots. The squad fans toward individual pads before finishing on the same surveyed endpoints.
2. **A narrow viewport could crop mounted riders or the entire dive subject.** Opening and exterior chase now frame the live party, with more camera clearance for the phone-shaped viewport. The game view no longer depends on a hard-coded point several metres from where the warriors stand.
3. **Aelita's final dismount position was interpolated twice.** The renderer now uses the unblended individual approach position and applies the corrected tilted socket transform once during the peel-off.
4. **A failed destination load left invalid recovery state.** Retreat to the terrace now restores only living, connected warriors onto separated positions, clears cinematic pose flags, advances the host serial and makes the same recovery on a guest. An older flight snapshot cannot restart the escape. A synthetic failure confirms downed warriors are not marked alive.

Runtime: `lyoko-travel.js`, `lyoko-travel-fx.js`, `lyoko.js`. Existing travel gates, endpoints and packet shape are unchanged.

## Verify

- Run `for f in tests/games/lyoko/lyoko-*.cjs; do node "$f" || break; done`: Carthage coverage includes the simulated load failure, one shared sky aperture and exact five pad endpoints, plus previous guest and synchronization coverage.
- With Radioconda active: `LYOKO_BROWSER_ANGLE=metal PYTHONPATH=. PYTHONDONTWRITEBYTECODE=1 CARTHAGE_SCENARIO=TRAVEL CARTHAGE_PREVIEWS=build/lyoko-carthage-escape-audit python -u tests/browser/lyoko/lyoko-carthage-browser.py`. Optional `CARTHAGE_VIEWPORT=393x852` for portrait Chromium and a separate output path. The fixture verifies all four destination handoffs and checks the actor projections during boarding, mounted wait and exterior dive, as well as start alignment inside the portal.
- Normal controls: `LYOKO_KEY_EXTRACT=1 LYOKO_BROWSER_ANGLE=metal PYTHONPATH=. PYTHONDONTWRITEBYTECODE=1 python -u tests/browser/lyoko/lyoko-carthage-controls-browser.py`. The fixture plays to the Key, stages the win, uses Keep Exploring and the F menu, then drives Mountain → Carthage. Do not confuse this with an unassisted complete combat playthrough.
- No physical SDR, real phone Safari, or exhaustive four-player WebGL variants. Failure injected before replacement; a partial-world failure still asks the player to reopen.

Final captures: `build/lyoko-carthage-escape-audit/` (desktop) and `build/lyoko-carthage-escape-portrait/` (393×852 Chromium). Compared before/after portrait boarding, mounted wait and dive; the two actors are visible in the corrected frames. All eleven Node suites and both WebGL runs passed.
