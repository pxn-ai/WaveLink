# WaveLink Lyoko tower animation handoff

Baseline: `lyoko` at `274c89ff3096e3ef62af0ffd61450b47c94ef26d`. This work was local only. Other concurrent work may appear in `git status`; this task did not edit `lyoko.js`, `WayTowerTravelSequence.js`, game input, collision, win logic, holds or packets. No files copied into the game from the episodes.

## Reference evidence

- [Official English Episode 54, *Lyoko Minus One*](https://www.youtube.com/watch?v=SBZ1m6qwopc): identified the official upload, but did not verify the timestamp by playing it. **Actually viewed broadcast stills** from [the Episode 54 frame gallery](https://codelyoko-leguide.fr/en/54/gal): frames [333](https://img.codelyoko.fr/galeries/54_lyoko_moins_un/Lyoko_moins_un_333.jpg)–[341](https://img.codelyoko.fr/galeries/54_lyoko_moins_un/Lyoko_moins_un_341.jpg). 333 shows dim lower rings; 334–336 show glowing rings; 337 shows the vertical blue lift; 338–339 show arrival; 340–341 show the hand reaching and CODE displayed in the thin lavender pane. Gallery frame numbers are not official video timestamps.
- **Read the published board script**, [Episode 54 original production script](https://www.codelyoko-leguide.fr/files/scripts/lyokomoinsun.doc), via macOS text extraction. The Way Tower scene specifies Aelita levitating to the interface and beginning to type XANA. Script alone does not establish timing, typography or colors.
- **Actually viewed aired scene stills** in [CodeLyoko.fr's tower reference](https://en.codelyoko.fr/lieux/tours.cl): [lower ring platform](https://img.codelyoko.fr/lieux/tour_b.jpg), [levitation](https://img.codelyoko.fr/lieux/tour_c.jpg), [arrival](https://img.codelyoko.fr/lieux/tour_d.jpg), [hand and thin pane](https://img.codelyoko.fr/lieux/tour_e.jpg), [Code Lyoko](https://img.codelyoko.fr/lieux/tour_f1.jpg) and [Code XANA](https://img.codelyoko.fr/lieux/tour_f2.jpg). Both screen codes use the same translucent lavender glass and cyan-white CODE line; only the XANA glyphs are red-orange. Stills do not prove every in-between movement.
- [Official English Episode 14, *The Trap*](https://www.youtube.com/watch?v=cEoA4xnyY8k) was identified but not played. [Original-script excerpt at the guide's 21:40 anchor](https://en.codelyoko.fr/scriptsvsepisodes/saison1_part2.cl) describes the central platform, levitation, manual Code Lyoko typing and bright release. This is complementary to, not a substitute for, the aired stills above.

## Changes

- `wavelink/web/static/lyoko-world.js`: the ring floor lights up as the operator approaches the center; blue light travels in the shaft during ascent; denser, legible cyan row-window silhouettes sit against the dark-blue wall. Existing disk positions and lift physics are unchanged. The terminal material uses one translucent lavender glass for either alignment, with procedural type-on text and warm XANA glyphs only. The pane unfolds in front of Aelita. Added upright ascent and two-arm interface poses with a rhythmic right-hand articulation and a brief wall-panel light release once the existing ending is accepted. Kept the game's prior idle emblem and greeting. The brighter wall release is a contained visual cue, not an attempt to modify the Way Tower's in-game outcome or reproduce the show's Forest destruction. Existing input, camera, HUD and completion timing stay in control.
- `tests/games/lyoko/lyoko-terminology.cjs`: asserts contact, tap, appearance and one-shot completion pulse timing plus both codes' common glass colors and different glyph colors.
- `tests/browser/lyoko/lyoko-tower-animation-browser.py`: simulated two-station setup, one rendered browser page with staged states; checks actual WebGL framebuffer and absence of console/page errors. Set `LYOKO_TOWER_SHOTS` to save its eight frames.

## Verification

Activate `/Volumes/Pasan_s_SSD/radioconda/bin/activate` from the Mac before running the browser harness:

```sh
node --check wavelink/web/static/lyoko-world.js
node tests/games/lyoko/lyoko-terminology.cjs
node tests/games/lyoko/lyoko-way-tower-travel.cjs
PYTHONPATH=. PYTHONDONTWRITEBYTECODE=1 LYOKO_TOWER_SHOTS=/tmp/lyoko-tower-new-shots python tests/browser/lyoko/lyoko-tower-animation-browser.py
git diff --check
```

Node checks passed, including all 60 Way Tower loadout cases. Chromium/SwiftShader rendered eight staged views (arrival, ring activation, ascent, idle, greeting, Lyoko, XANA, release) without WebGL, console or page errors. The browser fixture stages progress instead of playing a match to completion. Physical RF, phone/Safari rendering, episode playback timestamps, exact finger articulation and a frame-for-frame match were not verified.
