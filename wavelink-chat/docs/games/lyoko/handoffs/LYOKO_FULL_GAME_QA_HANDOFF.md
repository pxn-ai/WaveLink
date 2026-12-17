# Game-wide Lyoko QA, 2026-12-15

Baseline: clean `lyoko`, `992bb33aabd5adad8969e051dcd75bfd285545e7`. Changes and reports are local. No physical SDR, Safari/device testing, commit or push.

## Coverage map

| Area | Browser / actual controls | Staged or automated |
|---|---|---|
| Surface sectors | Forest/Odd, Desert/Aelita, Ice/Yumi, Mountain/Ulrich launched from normal Game Center and exercised movement and combat controls. | 24 surface + 4 Carthage surveyed layouts, deterministic mission branches, visual terminal/possession and repeat transitions. |
| Carthage | William Core Defense and Aelita Key Run movement through shipped rooms. Natural quiet Key victory and rematch. Natural Core victory as Odd, plus natural Core defeat as Aelita with all layers exhausted. | Intro/key/trap/wave/lift/Interface, additional Key and Core outcomes; see detailed Carthage handoff. |
| Vehicle paths | Normal pickup, dismount/walk away/re-board; Way Tower with preserved hull LP; airborne AI redirect and Ride Along. | Four owner vehicle skeletons/contacts, AI parking rules, 60 Way Tower routes/loadouts, all four Carthage exits. |
| Outcomes | Key Run win and Core loss above. | Two real clients receiving staged trigger of Code Lyoko / Code XANA, deletion/falls, rematch, lobby, Free-Roam and travel. |
| Spectators/reconnect | Browser Follow/Orbit, read-only spectator, offline assets; see final results below for exact standalone runs. | GameHub event replay, result and room/actor codecs; distinct from actual radio. |
| Visual | Real game framebuffer captured on the Mac with Chromium/Metal. | Five character and eight monster GLBs, all terrain, mount fit, capture phases, Tower and travel visuals, mobile-sized Chromium HUD. |

Evidence dirs: `build/lyoko-full-qa/` (root scripts), and paths itemized in [Surface](LYOKO_SURFACE_PLAYTEST_HANDOFF.md), [Carthage](LYOKO_CARTHAGE_PLAYTEST_HANDOFF.md), [Ride and travel](LYOKO_RIDE_TRAVEL_PLAYTEST_HANDOFF.md). Render logs and locally captured game frames are ignored build output.

## Reproduction

Activate `/Volumes/Pasan_s_SSD/radioconda/bin/activate` then set `LYOKO_BROWSER_ANGLE=metal PYTHONPATH=. PYTHONDONTWRITEBYTECODE=1`. Use disposable simulator processes only. Driven and staged scenarios are named in the detailed handoffs. `tests/games/test_lyoko.py` accepts `LYOKO_TEST_PARTS=1234`: codecs, simulated air, Browser Desktop/Mobile/GLB, rendered possession respectively. Run multi-WebGL/TD-CDMA tests sequentially on the M1 if station discovery is delayed under parallel load.

## Coverage limits

A repeatable whole match for every character, sector seed, network delay and device was not attempted. A full from-spawn surface win did not complete on the tested control-only route; both terminal outcomes passed from staged positions. Document any sim discovery or control failures separately from a confirmed game defect. None of these results establishes behavior on physical RF or an actual iPhone.

## Integrated findings and verified runs

- Fixed a gameplay flaw: AI use of parked vehicles could bypass owner/realm and occupied-hull checks and restore a damaged mount to full LP. AI now follows the same parked-hull interaction and availability rules as human riders. Occupied parked slots no longer leave phantom geometry for collision/navigation/spawn checks. Verified the concrete damaged-hull regression.
- Fixed stuck touch input on pointer capture loss. `tests/browser/lyoko/lyoko-touch-browser.py` uses Chromium touch events, including an interrupted captured joystick, in a staged quiet round. Verified movement/cancel, camera shoulder/aim, Aelita's wings, climb/descend and fire.
- Final `tests/games/lyoko/lyoko-*.cjs`: 11 suites passed. `LYOKO_TEST_PARTS=134`: 51 checks passed (codec, browser, rendered possession); separate `LYOKO_TEST_PARTS=2`: 24 checks passed, including solo Co-op discovery after earlier simulator timeouts and read-only recovery from newer packets.
- Live two-client human Ride Along passed with staged starting positions: decline, second offer, accept, movement and dismount. Played Way Tower with the actual interaction after staging victory, and exercised four Carthage routes in the staged renderer.
- Native Carthage PvP finished using normal controls: Yumi applied Telekinesis, chased and defeated Odd, and the host, guest and spectator all displayed the same winner. Earlier attempts either stalled at 2 LP or timed out in station discovery; do not confuse those attempts with the final pass. The wire suite independently verifies finish convergence and rematch.
- Manually compared captured frames showing surface visuals, tower approach/ascent/both codes, Scyphozoa hold, natural Core victory, mobile-sized HUD, Way Tower, landing and Carthage. No claims of pixel-accurate replicas or all animation interleavings.

- Fresh solo Carthage advertised to a second station, Follow/Orbit rendered, the host resumed the Key Run after reload, and the spectator re-opened the same active view through Game Center. Dedicated `tests/browser/lyoko/lyoko-solo-spectator-browser.py` passed.

- Hybrid mobile Chromium Way Tower pass: navigated by keyboard, then tapped Interact to enter, Keep Exploring after staging the win, Ice destination and Interact to leave. The Overboard and LP persisted. This is separate from all-touch movement and from physical iPhone verification.

## Escape and pointer lock follow-up

Baseline `7f56270` on `lyoko`. During a match, the generic Game Center handler used to interpret an unhandled Escape as close. Lyoko now consumes Escape, releases its own pointer lock, and clears held inputs. The browser’s native pointer-lock change also clears held inputs if Escape is not delivered as a key event. An already-open travel dialog retains its documented Cancel shortcut; deliberate close/leave controls are unchanged. Other Game Center games are unchanged.

Regression: with Radioconda active, run `LYOKO_BROWSER_ANGLE=metal PYTHONPATH=. PYTHONDONTWRITEBYTECODE=1 python -u tests/browser/lyoko/lyoko-escape-browser.py`. It exercises click-to-lock, Escape, repeated Escape, relock, native lock loss during fire, and explicit close in isolated Chromium.
