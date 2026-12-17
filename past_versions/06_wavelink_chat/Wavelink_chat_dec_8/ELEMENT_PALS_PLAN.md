# Element Pals — implementation plan

A fourth Game Center game for WaveLink: a cute **co-op puzzle platformer** for 1–4 stations, played
over the ANTSDR E200 TD-CDMA link like UNO, Slot Rush and Code Lyoko. It is an original game in the
co-op puzzle-platformer genre: everyone has to work together to reach the key, open the door and
get the whole team through it.

## 1. Decisions (from the Q&A)

| Question | Decision |
|---|---|
| Characters | 4 **original** chibi elemental kids (the real Avatar: The Last Airbender characters are copyrighted, so the cast is our own design with the same four-element theme) |
| Player count | **1–4 stations, the same levels scale** to the team size. Solo play gets a second hero to swap to |
| Powers | **Small powers + teamwork**: stacking, pushing and the shared key are the core; each element has one simple power |
| Levels | **8 levels, easy → tricky, all unlocked.** The host picks any level in the lobby and after each level |

## 2. The cast (original designs)

| # | Name | Element | Colour | Look | Power (key **E** / touch **POWER**) |
|---|---|---|---|---|---|
| 0 | **Ripple** | Water | blue `#3b9cff` | teardrop hair bun with a droplet clip, wave-trim tunic | **Ice Step**: a 2-tile ice ledge appears in front of her for 5 s (cooldown 3 s). Douses **flame gates** |
| 1 | **Pebble** | Earth | green `#4caf50` | round stone-grey hood with a little sprout on top, freckles | **Stone Pillar**: a 1×2-tile pillar rises in front of him for 5 s (cooldown 3 s). Rolls away **boulder gates** |
| 2 | **Ember** | Fire | red `#ff5a3c` | spiky flame-shaped tuft, tiny goggles on the forehead | **Fire Puff**: a short flame burst (cooldown 1 s). Burns **vine gates** |
| 3 | **Breeze** | Air | amber `#ffb423` | fluffy cloud hair with a swirl, a long scarf that flutters | **Gust Jump**: a second jump in mid-air, once per jump. Spins **pinwheel gates** open |

All four are drawn procedurally on a 2D canvas (no image files): big round head, small body, big
shiny eyes, blush, blinking, idle bounce, squash-and-stretch on jump and landing, a walking wobble,
and a little celebration when the level is cleared.

## 3. Core rules (the same for every level)

* **Stack**: players are solid from above. Stand on a friend's head; they carry you when they walk.
* **Push**: heavy crates only move when enough players push them together (`need` shown on the crate).
* **Key and door**: one key per level. Touch it to carry it. Carry it to the door to unlock it.
* **Everyone in**: the level is cleared when **every** hero is inside the open door (press **Up/W** at
  the door to go in or out).
* **Pressure plates** open their gates while enough weight stands on them; **buttons** latch open.
* **Team lift**: rises only while enough heroes stand on it.
* **Element gates**: each needs one element's power. Spikes and pits send you back to your last
  checkpoint flag.
* **Calm zones** (soft rune circles on the ground): powers fizzle there, so team walls still need a
  real human tower.

## 4. Adapting to the number of players

Let `M` = players on the air in the room (1–4) and `N` = bodies in the level = `max(2, M)`
(a solo player gets a second hero). Every level is built from `N`, `M` and the elements in the team:

| Feature | Scales as |
|---|---|
| Team walls (human tower) | `N` tiles high, so they need an `N`-high tower; a button on top opens a gate for the rest |
| Pressure plates, team lift | need `N` bodies (solo: both heroes) |
| Heavy crates | need `min(N, M)` pushers at once (solo: 1, as only one hero moves at a time) |
| Element gates | element *i* = the team's elements in turn, so every gate can always be opened by somebody present |
| Door | all `N` bodies must be inside |
| Stars | time limits scale a little with `N` |

**Dynamic re-scaling**: if a player drops off the air mid-level (the hub marks them `away`/`gone`),
the host recounts `N` and sends it in the world sync. Every station rebuilds the scaled parts
(team-wall heights, plate/lift/crate needs) without restarting the level. A key held by a player
who left drops to the ground where they were.

**Solo**: two heroes (your pick + the next element). **Q / Tab / SWAP** switches which hero you
control; the other one waits where you left it (it still counts as weight and as a step).

## 5. The 8 levels (all unlocked, easy → tricky)

| # | Name | Teaches / mix |
|---|---|---|
| 1 | Meadow Hop | walk, jump, stand on heads, key, door |
| 2 | Tower Together | team wall (human tower) + button on top |
| 3 | Heavy Crate | crates that need several pushers; crate as a step |
| 4 | Plate Party | pressure plates holding gates, a latching button |
| 5 | Element Gates | one element gate per element in the team, calm zones |
| 6 | Team Lift | the lift that only rises with everyone on board, spikes |
| 7 | Sky Steps | pits, power shortcuts (ice step / pillar / gust), checkpoint flags |
| 8 | Grand Finale | everything: crate + plates + team wall + element gates + lift |

## 6. Architecture

```
 browser (pals.js)                     hub (games/hub.py)                air
 ───────────────────                   ─────────────────                 ───
 own hero physics  ── POST /api/gc/pals (20/s) ─►  rt["state"], events ─► KIND_STATE (0x30) broadcast,
 (host browser also                                world sync          ─► KIND_WORLD (0x31) broadcast
  simulates crates,                                                       in our TD-CDMA slot
  plates, gates, lift,  ◄── SSE "pals" / "palsworld" / "palsover" ◄──── other stations' states/world
  key, door)                                                              (+ spectators)
```

* **Each station is the authority for its own hero(es)**: it runs the physics locally and posts its
  state 20× a second. Remote heroes are interpolated and are solid from above locally.
* **The host browser is the authority for shared objects**: crates, plates/buttons, gates, lift,
  key holder and position, door state and who is inside, element gates opened, and `N`. It sends a
  **world sync** with its state posts. The hub broadcasts it in the host's slot at most every 0.25 s,
  or at once (0.1 s) when something changed.
* **Events** (power used, swap, respawn) ride in the state packets and are **repeated 4×** (the same
  reliable-by-repetition scheme as Slot Rush and Code Lyoko). Receivers drop duplicates. Ice steps
  and pillars are created by every station from the event, so everyone can stand on them.
* **Level clear** is a reliable `gc` message (`pf`) from the host with time, stars and per-player
  falls, like Code Lyoko's `lr`.
* **Next level**: the host picks any level in the results card (or lobby). This reuses the
  existing `start` flow (`start_game` from state `over`) with `o.level`, so every station gets the
  new seed, level and round number reliably.
* **Host takeover**: when the host drops off the air, the next player takes the room over (the
  existing hub logic). Their browser takes the shared-object authority over from the last world sync.
* **Spectators**: the live announcement carries the level and the characters; spectators receive the
  same broadcasts read-only, like Code Lyoko.
* Works with both MACs: TD-CDMA slot source (default) and the spread-ALOHA timed slots.

### 6.1 Air packets (`wavelink/games/pals.py`)

`KIND_STATE` 0x30, 29-byte header + up to 6 × 8-byte events:

```
kind B | room 3s | seat B | seq H | t_ms i | char B | flags B | anim B |
x h | y h | vx h | vy h            (world px × 4: ±8191 px, 0.25 px steps)
bx h | by h | bchar B | bflags B   (solo buddy hero; zero when none)
nev B
event: seq B | kind B | x h | y h | v1 B | v2 B
```

`KIND_WORLD` 0x31 (host only), 24-byte header + crates (7 B) + lifts (5 B):

```
kind B | room 3s | level B | nbody B | flags B | key_holder B | kx h | ky h |
gates I | runes B | door_mask B | t_ms i | ncrate B | nlift B
crate: id B | x h | y h | vx h      lift: id B | x h | y h
```

Flags: bit0 door unlocked, bit1 key used. `key_holder`: seat 0–3, `8 + seat` = that seat's buddy,
255 = free.

### 6.2 Hub changes (`wavelink/games/hub.py`)

* `GAMES["pals"] = "Element Pals"`; options `level` (0–7) and `chars` (seat → 0–3); clean them in
  `create`, `set_opts`, `start_game`, `_handle` (so `level` survives the radio), `set_char`.
* Solo allowed (0 invitees, 1 player). Clock sync, `_poll_interval`, `_room_public` treat `pals` like
  the other real-time games.
* `pals_post()` (state, events, world, finish), `_pals_begin`, TD-CDMA slot builder branch,
  ALOHA `_pals_slots`, `_on_pals_state`, `_on_pals_world`, `_pals_finish`, `_on_pf`.
* Live discovery and spectators: `_live_msg`, `_on_live`, `_live_public`, `_on_spectate_req`.

### 6.3 Web (`wavelink/web/`)

* `server.py`: `POST /api/gc/pals`.
* `static/pals.js` (new): levels, physics, characters, rendering, HUD, keyboard + touch controls,
  networking, results card with a level picker. Registers as `GC.mods.pals`.
* `static/games.js`: a poster (with a character picker and level picker), invitation and live rows,
  lobby options (host: level; everyone: their pal), clock sync, `over` state.
* `static/games.css`: poster, lobby and in-game styles; the poster grid becomes 2 × 2.
* `static/index.html`: load `pals.js`.

## 7. Controls

| | Keyboard | Touch |
|---|---|---|
| Move | A/D or ←/→ | left/right pads |
| Jump | W, Space or ↑ | JUMP |
| Power | E or Shift | POWER |
| Enter/leave door | ↑/W at the open door | DOOR (shown at the door) |
| Swap hero (solo) | Q or Tab | SWAP |
| Respawn | R | ↺ |

## 8. Testing

* `tests/test_pals.py` (no browser): codec round trips and rejects; level option and character
  validation; options surviving the radio path; 3 stations over the simulated air with encryption:
  invitation, join, clock sync, start, states and events between stations (duplicates dropped),
  host world sync reaching the others, level clear reaching everyone, next level with another
  level number, solo start, spectator discovery and read-only rejection.
* Re-run the existing `tests/test_games.py` and `tests/test_lyoko.py` (parts that need no
  Playwright) to make sure the other games still work.
* In the browser: `python -m wavelink sim --nodes 3` and play in 3 tabs (ports 8080–8082): poster,
  invites, lobby, all 8 levels at 1, 2 and 3 players, stacking, crates, plates, lift, element gates,
  key, door, results card, next level, a mobile-sized viewport with touch controls, no console
  errors.

Changes are logged in `ELEMENT_PALS_CHANGELOG.md`.
