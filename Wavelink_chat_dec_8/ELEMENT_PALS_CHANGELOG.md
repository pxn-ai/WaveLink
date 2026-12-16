# Element Pals: change log

The fourth game in the WaveLink game center: a cute co-op puzzle platformer for 1 to 4 stations
(see `ELEMENT_PALS_PLAN.md` for the design). This file lists every change made to the repository
for it, the bugs found while testing, and how each one was fixed.

Date: 14 December 2026 · branch `lyoko_dany` · nothing committed yet.

## The cast (original characters)

The request mentioned Avatar: The Last Airbender characters. Those are copyrighted, so the game
uses an **original** cast of four chibi elemental kids instead. They are drawn in code, with no
image files, and are deliberately not look-alikes of any existing character:

| Pal | Element | Look | Power (E) | Opens |
|---|---|---|---|---|
| Ripple | water (blue) | teardrop bun, droplet clip, wave trim | Ice Step: a short ice ledge for 5 s | flame walls |
| Pebble | earth (green) | round stone hood with a sprout, freckles, belt | Stone Pillar: a pillar from the ground for 5 s | boulders |
| Ember | fire (red) | flame-shaped tuft, little goggles, sash | Fire Puff | vine walls |
| Breeze | air (amber) | fluffy cloud hair with a swirl, flowing scarf | Gust Jump: a second jump in mid-air | pinwheel doors |

## New files

| File | What it is |
|---|---|
| `ELEMENT_PALS_PLAN.md` | The implementation plan: rules, scaling, the 8 levels, netcode, packets, tests. |
| `ELEMENT_PALS_CHANGELOG.md` | This file. |
| `wavelink/games/pals.py` | Binary codecs for the radio: hero state + up to 6 events (`KIND_STATE 0x30`, 29-byte header + 8 bytes per event); world sync (`KIND_WORLD 0x31`, 24-byte header + 7 bytes per crate + 5 bytes per lift); `clean_world()` validation of the host browser's world; `smoke_verify()`. |
| `wavelink/web/static/pals.js` | The game. **Core half** (no DOM, runs in Node for tests): the 8 level builders, team scaling, physics (gravity, coyote time, jump buffer, one-way ledges, heads you can stand on, riding crates, lifts and heads), powers, calm zones, plates, latches, gates, bridges, sinking towers, element gates, crates that need N pushers, the team lift, key, door, stars. **Page half**: cute chibi drawing, level art (8 themes, sky, clouds, hills, festival lanterns), particles, camera that frames the whole team, HUD, keyboard + touch controls, netcode (20 posts/s, remote smoothing, world sync), results with stars, and the level picker (all 8 levels open). |
| `tests/test_pals.py` | Python tests over the simulated air (3 encrypted TD-CDMA stations): `python -m tests.test_pals`. |
| `tests/pals_core_test.js` | Headless game-core tests in Node: `node tests/pals_core_test.js`. |
| `.claude/launch.json` | Launch configuration used for the browser play-test (2 simulated stations on ports 8180-8181, data in a temp folder). Safe to delete. |

## Changed files

### `wavelink/games/hub.py`
- `from . import pals as PL`; `GAMES["pals"] = "Element Pals"`; new `REALTIME = ("race", "lyoko", "pals")`
  tuple used everywhere the hub used to test for race/lyoko (polling interval, slot datagrams, clock pings, room snapshot).
- Constants `PALS_COUNTDOWN = 3.0`, `PALS_CHARS`, `PALS_LEVELS`, `PALS_WORLD_GAP = 0.25` s.
- Option helpers `_clean_pals_level`, `_clean_pals_char`, `_clean_pals_chars`, `_default_pals_chars`; the
  snapshot lists `pals_chars` and `pals_levels`.
- `create()`: Element Pals rooms take `level` (0-7, default 0) and the host's `char`; a room with no
  invitees is allowed (solo).
- `set_opts()` → `_apply_pals_opts()` (the host changes the level in the lobby); `set_char()` /
  `_on_lchar()` now serve Code Lyoko and Element Pals.
- `start_game()`: Element Pals starts with 1 player or more, needs the clock sync like the other real-time
  games, fills in default pals, uses `biome` for the level number, `t0 = now + 3 s`.
  **The host may also start while a level is running** (the in-game *Levels* menu: restart or switch level).
- Radio message handling: `level` survives option cleaning; `pf` (level finished) needs a room id.
- Real-time: `_pals_begin`, `pals_post` (state, events, the host's world and result; a guest's world or
  result is ignored), `_pals_finish` / `_on_pf` (result sent reliably and emitted as `palsover`),
  `_pals_packets`, `_pals_commit_state`, `_pals_slot_items` (TD-CDMA slots), `_pals_slots` (ALOHA),
  `_pals_fresh_events` (each event delivered once although it is sent 4 times), `_on_pals_state`
  (emits `pals`), `_on_pals_world` (only from the room's host; stale syncs dropped; emits `palsworld`).
- Live Now / spectators: Element Pals rooms are announced with level and pals; spectators get states, the
  world sync and the result; a new spectator is sent the world at once.
- `_room_public()`: `world` (the last world sync) so a reloaded page or a new host picks up where the team was.

### `wavelink/web/server.py`
- `POST /api/gc/pals` → `hub.pals_post(r, s, ev, w, fin)`; returns `{ok, t}`.

### `wavelink/web/static/games.js`
- Fourth poster **Element Pals**: station picker, pal picker (portraits), level picker (all 8 open),
  *Play solo* / *Invite n to play*.
- Invitations, the dock and Live Now rows show the level.
- Lobby: the host picks the level, everyone picks a pal, badges show each player's pal, start with 1+
  players after the clock sync, button "Play level n with k pals".
- A finished level stays in the game screen (results with the level picker) like Slot Rush and Code Lyoko.

### `wavelink/web/static/games.css`
- The home screen is now a 2 × 2 grid for four posters (one column on phones); rows grow to fit the posters.
- Styles for the poster, lobby, game screen, HUD, touch pad (phones/tablets only), results and level grid.

### `wavelink/web/static/sfx.js`
- Synthesised sounds: `paJump`, `paLand`, `paKey`, `paUnlock`, `paDoor`, `paPower0`-`paPower3`, `paFall`,
  `paFizzle`, `paGate`, `paClear`, `paTick`, `paGo`.

### `wavelink/web/static/index.html`
- `<script src="/static/pals.js"></script>` after `lyoko.js`.

## How the game adapts to the number of players

`N` = pals in the level (solo: 2, you plus a buddy you swap to with Q), `M` = players moving at once
(solo: 1). Built for the team when the level starts, and recounted when someone leaves:

- Team walls (sinking towers) are `N` tiles tall: the whole team stacked reaches the top.
- Heavy crates need `M` pushers (at most 2 on some).
- Pressure plates need `N`, `N-1` or 1 bodies (stacked pals count).
- The team lift rises only with all `N` aboard.
- Element gates are given out across the team's own elements, so every gate can be opened. If the pal
  for a gate leaves, the gate opens by itself.
- Star times grow 12% per pal beyond two.

## Bugs found by testing, and the fixes

| # | Found by | Bug | Fix |
|---|---|---|---|
| 1 | `pals.py` smoke test | Header sizes in the plan and asserts were wrong (31 / 26 bytes). | Measured them: state header 29, world header 24; fixed the asserts and the plan. |
| 2 | `pals_core_test.js` | **Door flicker**: holding W at the door entered and left it on alternate frames. | 0.4 s cooldown (`h.doorCd`) after entering or leaving the door. |
| 3 | code review | Stone Pillar animation mixed up its top and its ground line. | Pillars keep their ground line (`gy`) and grow up from it over 0.25 s. |
| 4 | `pals_core_test.js` | Stacked-jump test walked off the tower (test bug). | Shorter run in the test. |
| 5 | `pals_core_test.js` | Team-wall test assumed tower 0 (level 2 has a practice tower first) (test bug). | The test finds the sinking tower. |
| 6 | `pals_core_test.js` | Spike test respawned at the pit because the test set a checkpoint there (test bug). | The test sets the position directly. |
| 7 | `test_pals.py` | Bad-char test changed byte 9 instead of the char byte 11 (test bug). | Fixed the offset; the packet with char 9 is now refused as it should be. |
| 8 | play-test | No in-game way to restart: the hub refused *start* while a level was running. | The host may start an Element Pals level at any time (*Levels* menu); guests still cannot. New tests in `test_pals.py`. |

Bugs found in the browser play-test are listed under *Browser play-test* below.

## Browser play-test

Two simulated stations (`python -m wavelink sim --nodes 2`), Alice and Bob, in the app's built-in browser.

What was checked and works:
- The game center shows four posters; Element Pals has the pal picker, the 8 open levels and *Play solo*.
- **Solo** (level 1): countdown 3-2-1-Go, walking, jumping, swapping to the buddy pal (Q), key, door,
  both pals in → *Level clear!* with 2 stars, the falls table and the 8-level grid. *Next* / a level from the
  grid starts it at once (level 8 checked); the host's in-game **Levels** menu restarts or switches level
  mid-game (level 8 → level 5 checked).
- Ember pushing the crate on level 8; Ripple's Ice Step; Ripple's power opening the flame gate on level 5.
- **Two stations** (level 2): the invitation arrives over the air with the level; Bob joins, his clock syncs,
  he picks Breeze and Alice's lobby shows it; *Play level 2 with 2 pals* starts both stations on the same level.
  Bob's hero state reaches Alice; Alice **lands on Bob's head** across the radio (stacking); Alice takes the
  key and Bob's page sees the holder; Alice stands on the team wall, it sinks, and Bob gets the same gates.
- **Reload** in the middle of a level: Alice's pal comes back where it was, with the key and the sunk wall.
- Phone size (375 × 812): touch buttons, HUD, camera. No JavaScript errors on either station.

Bugs found and fixed:

| # | Bug | Fix |
|---|---|---|
| 9 | Small window: the posters' content was taller than the grid cells, so titles were cut off and the pal portraits covered the description. | Rows grow to fit their content (the home screen scrolls); the portraits sit above the title. |
| 10 | Lobby: the top-bar buttons were white on the pale sky and hard to read. | Dark text and a light button background on the Element Pals sky. |
| 11 | A pal's name tag was drawn through the pal standing on its head. | The tag goes above the whole pal tower. |
| 12 | Phone held upright: the level was tiny and pinned to the bottom behind the touch buttons. | Upright screens show 9 tiles across (bigger pals) and zoom out less; the camera follows the team and ground is painted below the level. |
| 13 | When the camera could not fit a spread-out team, the player's own pal could leave the screen. | The player's own pal always stays on screen; team-mates off screen get edge arrows. |
| 14 | Phone: the goal card, timer and power card overlapped, and "Leave game" wrapped onto two lines. | Timer at the top right, a compact power card above the buttons, the bar buttons on one line. |
| 15 | "You host the world now" appeared after a page reload although the host never changed (the station's own address is not known yet when the game mounts). | The message only appears when the room's host really changes. |
| 16 | After a reload the sunk team wall rose to full height and sank again (the pal was pushed on top meanwhile). | Restoring a world snaps gates, bridges, element gates and towers to their final state. |
| 17 | Space on a focused bar button (Levels / Leave) would also press that button. | The game takes the key and the button loses focus. |

## Test results (final)

- `node tests/pals_core_test.js`: **48/48** checks pass (landing, jump height, stacking, team walls, crates
  and pushers, plates and latches, lift, element gates, calm zones, ice step, key, door, stars, spikes,
  spawns on solid ground in all 8 levels for 1 to 4 players). A drawing smoke-run with a mock canvas also
  draws all 8 levels for 1, 2 and 4 players without errors.
- `python -m tests.test_pals`: **47/47** checks pass (codecs, option cleaning, 3 stations over the air with
  encryption: invite, pal choice, clock sync, start, states, events delivered once, host-only world,
  spectator, level clear, next level, mid-level restart by the host only, solo with buddy).
- Existing suites: `python -m tests.test_hardening` **47/47 PASS**. `python -m tests.test_lyoko`: the codec and
  simulated-air parts pass; its Playwright part needs the `playwright` package, which is not installed here.
  `python -m tests.test_games`: UNO and the race (`--race-only`: 0 events missing, results on all 3 stations)
  pass; its spectator part failed on this PC **with and without** these changes (checked on an untouched
  copy of the last commit), because the simulator ran 2 to 4 times slower than real time and its radio thread
  twice ran out of memory (numpy `MemoryError`). Worth rerunning on a less loaded machine.
- Tip for this PC: `set OPENBLAS_NUM_THREADS=1` before the tests or the simulator saves a lot of memory.
