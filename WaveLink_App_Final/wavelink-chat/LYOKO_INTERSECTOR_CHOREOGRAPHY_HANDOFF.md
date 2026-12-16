# Show-referenced inter-sector travel choreography

Local `lyoko` baseline: `f6427b7` (previous show animation pass committed, no initial edits). This follow-up distinguishes the two exact inter-sector routes. No commit/push, source footage/assets added to the repository, incoming SCIPIO change, or packet-format change.

## Way Tower (surface → surface)
- **Primary:** [Frontier, official English at ~8:26–8:33](https://www.youtube.com/watch?v=fRYlXAu_I9o&t=506s). Played the episode and observed Aelita approach the luminous rim, open both arms, then fall into a dark blue space with sparse glowing glyphs. [Aired frames 145–148 and 158–159](https://www.codelyoko-leguide.fr/en/19/gal) clarify the downward cut and the later upright platform return. [Crash Course, gallery 258–260](https://www.codelyoko-leguide.fr/en/72/gal) corroborates the axial shaft and blue streaks; that's a same-sector trip, not evidence of the inter-sector connection itself.
- **In the game:** Warriors travel along the platform to the edge before dropping feet-first, with a brief arms-out balance on foot. The curved chase tunnel has been replaced with an axial shadowed conduit and blue data glyphs; a dark cap keeps the simulated sun from showing through its end. The squad rises upright into the destination chamber and settles at the same positions as previously. The camera returns to normal. Keeping the squad and mounted vehicle hulls together is the game's multiplayer adaptation, not an original scene.
- **Files:** `wavelink/web/static/WayTowerTravelSequence.js` (positions during the cutscene, shaft renderer, camera, pose); `lyoko.js` (pose layering); `tests/lyoko-way-tower-visual-browser.py` and `tests/lyoko-way-tower-browser.py`.

## Data Tunnel (Carthage → surface)
- **Primary:** [Exploration, official English at ~20:40–21:16](https://www.youtube.com/watch?v=m7dCvrUX5JU&t=1240s). Played the official episode: blue data retracts from the mouth, the mounted riders travel through a broad blue chamber, and the cut establishes the Mountain Way Tower. [Déjà Vu frames](https://www.codelyoko-leguide.fr/en/46/gal) corroborate the Desert tower case. [Maiden Voyage frames](https://www.codelyoko-leguide.fr/en/71/gal) show the Skid emerging in the Desert sky, not the equivalent of a squad on standard mounts.
- **In the game:** Oblique exterior approach as the mouth clears, banking/forming up in the cobalt tunnel, then the squad comes through a fading sky aperture and settles on the existing survey-tested surface pads. The sky reveal borrows from the Skid scene: arrival inside a Way Tower as in Exploration was not implemented for this route. See [Data Tunnel details](LYOKO_DATA_TUNNEL_ESCAPE_HANDOFF.md).
- **Files:** `wavelink/web/static/lyoko-travel.js`, `lyoko-travel-fx.js`, `tests/lyoko-carthage-browser.py`.

## Reproduction
- Run `node tests/lyoko-way-tower-travel.cjs` and `node tests/lyoko-carthage.cjs`. The 60 directed Way Tower/loadout combinations cover dual-station state, mounted preservation, arrival and rules. Browser fixtures use `LYOKO_BROWSER_ANGLE=metal PYTHONPATH=. PYTHONDONTWRITEBYTECODE=1` after activating the WaveLink radio Conda environment.
- Way Tower screenshots: `python -u tests/lyoko-way-tower-visual-browser.py`; ignored output in `build/lyoko-way-tower-choreography/`. Two-station browser fixture: `python -u tests/lyoko-way-tower-browser.py`.
- Carthage: `CARTHAGE_SCENARIO=TRAVEL CARTHAGE_PREVIEWS=build/lyoko-data-tunnel python -u tests/lyoko-carthage-browser.py`; four destinations checked at the mouth, pass-through, reveal and existing landing pad.
- Co-op still requires a win and Keep Exploring. Landings, host/guest authority, vehicles/LP, and mission stage timing were not changed. No physical SDR or mobile/Safari test.
