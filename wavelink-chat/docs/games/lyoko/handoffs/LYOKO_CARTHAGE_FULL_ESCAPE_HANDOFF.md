# Carthage Data Tunnel: full squad cinematic

Baseline: local clean `lyoko` at `46f30a0`. This replaces the opening choreography described in `LYOKO_DATA_TUNNEL_ESCAPE_HANDOFF.md`; that document retains the episode references. No commit or push.

## Sequence

1. **Board (0–1.65 s):** vehicles appear beside the warriors on the Celestial Terrace. Warriors step toward the parked mounts and hop aboard. Aelita joins Yumi's Overwing if available, or the first eligible teammate's mount; when there is no teammate to carry her, she opens her wings instead. Aelita rides a visual-only socket, not a gameplay offer.
2. **Clear and hold (1.65–3.02 s):** cut to the selected tunnel's exterior. The data-clear front moves along the selected arm while the other arms stay live. The entry blades retract, then the squad waits briefly at the Terrace with the mouth clear.
3. **Dive (3.02–5.22 s):** the team follows a banked arc outside the sphere into the aperture. The mount formation continues into the existing cobalt tunnel flight.
4. **Sky reveal / landing:** cut through the far light; frame the portal and riders high before tilting toward the terrain. The group lands on its existing surveyed pads and cinematic mounts are removed. Aelita peels off the passenger socket near touchdown.

The clearing and mounted passage take their cue from [Exploration](https://www.youtube.com/watch?v=m7dCvrUX5JU&t=1240s). The sky arrival borrows from [Maiden Voyage](https://www.codelyoko-leguide.fr/en/71/gal), frames 145–151, where the Skid emerges above the Desert; it is not a Skid recreation. No original show media is shipped.

## Compatibility and files

- `lyoko-travel.js`: deterministic poses, party boarding and staged opening on the existing host age. Longer opening, no new packet fields or stage IDs. Same build is recommended across stations because cutscene timings differ from older versions.
- `lyoko-travel-fx.js`: terrace and exterior cameras, retreating flow highlight, dive chase and sky reveal framing.
- `lyoko.js`: staged mount preview and display-only Aelita seat using the existing passenger poses. No live Ride Along state, pickup, parked hull, ownership or recharge is created by the cinematic.
- Co-op still requires victory and Keep Exploring before departure. Destinations, host authority, existing landing pads, Way Towers and incoming SCIPIO are unchanged.

## Reproduction

- `node tests/games/lyoko/lyoko-carthage.cjs` checks host/peer timing, solo-Aelita wings, launch route geometry, destination sync and gates. `node tests/games/lyoko/lyoko-passenger-pose.cjs` checks four fitted passenger rigs.
- With radio Conda active: `LYOKO_BROWSER_ANGLE=metal PYTHONPATH=. PYTHONDONTWRITEBYTECODE=1 CARTHAGE_SCENARIO=TRAVEL CARTHAGE_PREVIEWS=build/lyoko-carthage-full-escape python -u tests/browser/lyoko/lyoko-carthage-browser.py` checks the real WebGL scenes, all four destinations and exact final pads. It stages the win and samples the cutscene.
- Normal-controls fixture: `LYOKO_KEY_EXTRACT=1 LYOKO_BROWSER_ANGLE=metal PYTHONPATH=. PYTHONDONTWRITEBYTECODE=1 python -u tests/browser/lyoko/lyoko-carthage-controls-browser.py`. This starts a real match, navigates the mission, stages the victory, chooses Keep Exploring and uses the regular F menu.
- No physical SDR or mobile tests.
