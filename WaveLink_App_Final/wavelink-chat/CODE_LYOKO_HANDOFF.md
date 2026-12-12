# WaveLink Code Lyoko handoff

Updated 11 December 2026. Commit `99c14cf` on branch `lyoko` contains the encounter and vehicle changes. The X.A.N.A. Co-op overhaul described below is in the working tree and has not been committed.

## What is playable

| Area | Current behavior |
| --- | --- |
| Forest, Desert, Ice, Mountain | Each sector loads the complete supplied GLB with its original relative layout and materials. The renderer and collision data share one world transform. Walk, fly, or use **F** on a turquoise transfer ring to reach another island. The radar uses the actual terrain footprint. The supplied Ice model is labeled WIP. |
| Sector 5 | Carthage was built last. From the central arena, go south across the ramp to the shielded Heart of Lyoko, east through the zigzag labyrinth to the interface balcony, or north and west around the maintenance loop. Floors, ramps and labyrinth walls participate in gameplay. |
| Movement | Camera-relative input drives velocity. The character turns toward movement, turns toward aim when attacking or shielding, and holds their last heading at rest. Mounted characters use a separate riding clip and bank through turns. |
| Tower | All five sectors use the supplied tower column, cap and roots. PvP towers are sealed. In co-op, press **F** at an accessible tower base, then **F** at the center of the lower disk to ascend. As loyal Aelita, hold **F** for three seconds at the red tower’s upper terminal to enter Code Lyoko. Return to the center to descend, then walk to the outer entrance and press **F** to exit. |
| Multiplayer | Room snapshots and RF events carry mount state, warrior position, facing inputs and tower interior state. Spectators following a warrior switch between exterior and interior. The same 34-byte player-state format is used. |

| Warrior | Equipped power and primary attack | Exclusive mount |
| --- | --- | --- |
| Odd | Forward-facing energy shield and laser arrows | Overboard |
| Aelita | Controllable Angel Wings and energy fields. Use the ability again to retract the wings. | Flies with her wings |
| Yumi | Aim at one warrior or monster to lift and throw it with telekinesis. Her two fans return independently. | Overwing |
| Ulrich | Super Sprint and a close-range saber slash | Overbike |
| William | Steerable, damage-immune Supersmoke and a sword energy wave | Black Manta |

Mounts activate on contact with their owner's pad. **G** dismounts. **Space** climbs and **Shift** descends in flight. Touch players use **Up**, **Down** and **Dismount**. **WASD** moves, **click** attacks, **E** activates a power and **V** switches shoulders. When Aelita is on the co-op team, she enters the code. A team without Aelita can request her help at the terminal, including in a solo mission. The cooldowns, relay and connected Carthage layout are gameplay adaptations.

## Landing sites and enemies

In PvP, all four seats start on the same landing site with their vehicles parked at full size. From the first seat, the horizontal distances to the tower are 63 m in Forest, 95 m in Desert, 98 m in Ice, 71 m in Mountain and 81 m in Carthage. Co-op now uses surveyed tower sites and arrival areas instead (see the overhaul section). The first patrol starts moving on the first simulation frame. Monsters target the nearest living warrior outside the tower. Ground patrols route around obstacles and flying monsters circle the team. A stranded ground patrol can revirtualize across a surface-sector gap after the team transfers.

| Monster | What to watch for in play |
| --- | --- |
| Kankrelat | Scurries in a pack, slides while braking on ice and charges the underslung bolt. Other Kankrelats can take friendly fire. |
| Blok | Turns its turret between laser bursts, a cyan freeze beam and fire rings. Jump onto its cube or shoot its control eye. |
| Hornet | Buzzes in a circling flight, curls its abdomen for a stinger or venom shot and dives at a marked position. Venom can pool on the ground. |
| Krab | Strafes, fires forward, stomps nearby and fires downward at a warrior underneath. Leg hits can stagger it and the dorsal eye is exposed from above. |
| Tarantula | Rears to fire paired foreleg volleys, which wear down Odd’s shield. Also charges on all fours. |
| Megatank | Rolls and crushes with its shell closed. The open core is vulnerable before a horizontal or vertical sweep. Jump over the horizontal wave or sidestep the vertical wave. Both cross cover. |
| Creeper | Carthage guard that uses the floor, walls and covered passages. It can pause on a wall to shoot from its jaws. |
| Manta | Carthage flyer that banks, fires from below its head and releases slow homing mines. Its dorsal eye is vulnerable from above. |

The six surface species appear across five waves (in co-op, the encounter director below now decides when and where they appear). Carthage uses Creepers and Mantas. Mountain has an airborne opening wave, Ice Bloks favor freezing and Desert Megatanks favor broad sweeps. Attack damage, windup times, cooldowns and wave sizes are gameplay tuning. The host announces each attack through the existing event channel. Clients reconstruct the attack locally and the targeted station determines damage.

The monster specification and the supplied WebP stills in `models/` guided attack design and vehicle geometry. The Overboard loads the supplied GLB. The Overbike and Overwing are authored from the supplied vehicle and riding views. The official episode uploads and the episode guide provide additional references. In *Skidbladnir*, the “Battle for the sector” chapter begins at 12m38s, and the team discusses handling the Creepers at 14m33s. [New Order](https://www.youtube.com/watch?v=pF1NtY1OfUE) · [Skidbladnir, battle chapter](https://www.youtube.com/watch?v=3FkGt5YcskM&t=758s) · [Episode 70 guide](https://en.codelyoko-leguide.fr/en/70)

## X.A.N.A. Co-op overhaul (December 2026)

This follows `WaveLink_Lyoko_Coop_Overhaul_Prompt_Standalone.md`. PvP keeps its previous rules, layout and packets.

### Rules as implemented

| Topic | Rule |
| --- | --- |
| Arrival | Each co-op match has a 70% chance of a Scyphozoa encounter. The match seed also chooses a time between 15 and 45 seconds. At that time it approaches the first eligible target and unlocks the red tower. In the other 30%, the tower unlocks without an encounter (mission phase 6). Rejoining preserves the schedule. |
| Targeting | Aelita first, whether a player or the AI ally. Nobody can be captured while virtualizing, under spawn protection, inside a tower, held by telekinesis or already corrupted. When Aelita is rescued, the Scyphozoa withdraws and then goes after the nearest other eligible warrior once, before returning to Aelita, so it cannot loop between two targets. |
| Capture | It strikes from behind once its tentacle roots are within reach of the torso. After a 0.6 s reach the victim is restrained: vehicle, shield and power end, and the victim is lifted up to 0.85 units (less under a ceiling) and cannot move or attack. The hold lasts 3.5 s. Shooting the Scyphozoa's body during the hold frees the victim, and it withdraws for 6 s. |
| Corruption | Aelita gains 200 LP (maximum 300) and heads for the second, clean tower. She prefers a walkable route and can try flight or an escort when the path is unavailable or repeatedly blocked. Three seconds at its terminal is Code XANA. Other warriors fight for X.A.N.A. and attack loyal warriors. Ordinary monsters ignore corrupted and protected warriors. |
| Corrupted player | Chooses any warrior not yet used in this match (each of the five can be used once) or spectates. The new warrior virtualizes near the team. Corruption does not cost a respawn. |
| Defeating a corrupted warrior | If its player is choosing or spectating and has a respawn left, that respawn is spent and the player gets the warrior back at the same spot 3 s later. Otherwise the warrior is permanently devirtualized. A warrior abandoned for a replacement is removed when defeated. |
| Respawns | Three per player. A loyal death spends one and revirtualizes the warrior after 3 s. With none left, the warrior is permanently devirtualized and the player spectates. |
| Virtualization | 1.3 s assembly with input locked, inside 2 s of spawn protection: no damage, no attacks or powers, no capture and no tower entry. Duplicate lifecycle events are ignored. |
| Victory | Loyal Aelita completes Code Lyoko in the red tower, or the team defeats corrupted Aelita. |
| Defeat | Corrupted Aelita completes Code XANA; loyal Aelita is permanently devirtualized; the AI Aelita is devirtualized; or Aelita is corrupted and no loyal warrior can still fight. |

### Towers, arrival and monsters

- `tools/build_lyoko_tower_sites.cjs` surveys every sector on a walkability grid and writes `models/lyoko/tower-sites.json`. A site needs a level footing, clear headroom for the column, roots that stay out of walls, a reachable door and landing spot, and distance from transfer rings. In Carthage, a tower may not wall off part of the sector.
- Each layout is an ordered pair (red tower, clean tower) with an arrival area for four pads and five vehicles. The host picks the layout from the match seed and avoids the previous match's tower pair. The index travels in the room options, so every station and spectator loads the same towers.

| Sector | Sites | Layouts | Tower separation (share of the walking diameter) | Arrival distance from the red tower |
| --- | --- | --- | --- | --- |
| Forest | 4 | 4 | 64–86% | 76–80% |
| Desert | 8 | 11 | 65–81% | 79–80% |
| Ice | 7 | 3 | 65–78% | 76–80% |
| Mountain | 4 | 2 | 53–58% | 80% |
| Carthage | 5 | 4 | 61–64% | 72–90% |

  Mountain and Carthage fall short of the 65% target because their terrain offers few places a tower can stand. Mountain has a single usable pair, so the two towers swap roles between matches.
- The encounter director (`lyoko-director.js`) replaces the fixed co-op waves. It spends a threat budget (Kankrelat 1, Creeper 2, Hornet 2, Blok 3, Manta 4, Krab 4, Tarantula 5, Megatank 7) that grows with time and team size and shrinks during a capture or when respawns run low. Monsters appear 15–30 units from a group of loyal warriors, behind it where possible, and only on floor they can leave. At most 10 are alive, matching the sync packet.
- Carthage AI routes use an A* grid (`lyoko-nav.js`) that hops lips and skirts, keeps a body's width from corners, steers around teammates, monsters and parked vehicles, and treats tower trunks and root arches as solid. The host builds it while the team virtualizes (about 0.3 s).

### Presentation

- Tower glows use the imported shaft and root positions. Both lift platforms show the eye motif. The upper terminal shows Code Lyoko or Code XANA and the current progress.
- Aelita braces against the driver with both hands. The Overbike uses a seated pose and the board, Overwing and Manta use staggered or bent-knee stances. Run `node tests/lyoko-passenger-pose.cjs` to check hand contact, banking, deck clearance and release.
- The Scyphozoa model is scaled so each of its eight tentacles is 4 units long (measured along the bones; about two warrior heights). A smooth tube follows each bone chain with spring lag. The glass dome, inner core and shell use different shading. The strands change from cyan to pink and gold during transfer. During a capture, FABRIK IK on each seven-bone chain places the waist wraps first, then the arms and hips, then two contacts beside the head, and pushes every joint outside the victim's body. Pulses travel along the head tentacles during the code transfer.
- Virtualization builds the avatar from the feet up with glowing framework lines and data fragments, then lands it. Devirtualization reverses this. Each entity gets its own material copies, so an effect never leaks to another warrior.
- Corruption is shown as a status effect on the existing models: desaturated and darkened surfaces, a violet rim and faint scan bands, with an optional small violet marker overhead. The warriors' outfits are not redesigned.
- New HUD: respawn pips, status tag, objective line, corrupted-Aelita LP and Code XANA bar, a red- or clean-tower arrow, event alerts, the warrior choice panel and spectator controls. All sounds are synthesized locally.

### Protocol changes

| Item | Change |
| --- | --- |
| Events | `swap` (12), `virt` (13) and `edevirt` (14) use the existing 12-byte event record and ×4 repetition. |
| Mission snapshot | Version 2 is 36 bytes plus 8 per corrupted warrior: phase, target warrior, age, Scyphozoa/captive/ally positions and HP, the used-warrior bits, four roster bytes (status, respawns left, warrior) and Code XANA progress. Version 1 packets still decode. The largest sync (10 monsters, 4 corrupted warriors) is 172 bytes. |
| Sync timing | The host sends the mission immediately when the phase, target, roster, registry or corrupted set changes, instead of waiting for the 1 Hz tick. |
| Room options | `o.layout` carries the tower layout to players, late joiners and spectators. Co-op warriors are made unique at start. Pickup ownership in co-op follows the warrior actually being played. |

## Where to make changes

| File | Responsibility |
| --- | --- |
| [lyoko-world.js](wavelink/web/static/lyoko-world.js) | Whole-map loading, surface and wall queries, tower room and lift, Carthage layout, riding clips, Manta and power targeting |
| [lyoko.js](wavelink/web/static/lyoko.js) | Player movement, camera and body heading, combat, mounted state, multiplayer events and HUD |
| [lyoko-encounters.js](wavelink/web/static/lyoko-encounters.js) | Wave rosters, navigation, target selection, attack timing, combat geometry, weak spots and articulated poses |
| [lyoko-vehicles.js](wavelink/web/static/lyoko-vehicles.js) | Parked and mounted vehicle meshes |
| [build_lyoko_encounter_models.py](tools/build_lyoko_encounter_models.py) | Prepares the articulated monster assets and copies the supplied Overboard |
| [build_lyoko_worlds.py](tools/build_lyoko_worlds.py) | Builds runtime sector assets, collision triangles, spawn and transfer sites, and the exterior tower from the supplied GLBs |
| [Model credits](wavelink/web/static/models/lyoko/README.txt) | Runtime filenames, authors, adaptations and source links |
| [lyoko-mission.js](wavelink/web/static/lyoko-mission.js) | Co-op rules: Scyphozoa targeting and capture, corruption, roster and respawns, replacements, AI Aelita and corrupted warriors, mission snapshot |
| [lyoko-scyphozoa.js](wavelink/web/static/lyoko-scyphozoa.js) | Scyphozoa scale, steering, tentacle animation, capture IK and transfer pulses |
| [lyoko-avatar.js](wavelink/web/static/lyoko-avatar.js) | Virtualization and devirtualization, corruption status effect, landing and defeat poses |
| [lyoko-director.js](wavelink/web/static/lyoko-director.js) | Threat-budget monster spawning |
| [lyoko-nav.js](wavelink/web/static/lyoko-nav.js) | Walkability grid and A* routes shared by the AI and the tower survey |
| [build_lyoko_tower_sites.cjs](tools/build_lyoko_tower_sites.cjs) | Generates `tower-sites.json` (rerun after changing terrain or tower collision) |
| [lyoko.py](wavelink/games/lyoko.py) and [hub.py](wavelink/games/hub.py) | RF codec, mission snapshot v2, layout choice, pickup ownership, room sync and spectators |
| [Scene and gameplay checks](tests/lyoko-gameplay.cjs) and [integration suite](tests/test_lyoko.py) | Deterministic movement and interaction checks, three-station simulations, desktop and mobile browser tests |

## Running and testing on the Mac

Run from the app directory. The simulator uses its own temporary chat data.

```sh
cd '/Volumes/Pasan_s_SSD/Documents/University Work/Semester_3/CDP/WaveLink/WaveLink_App_Final/wavelink-chat'
PY=/Volumes/Pasan_s_SSD/radioconda/bin/python3
node tests/lyoko-gameplay.cjs
node tests/lyoko-rigs.cjs
"$PY" -m tests.test_lyoko
```

The integration suite's browser parts need Playwright's Chromium. To use an installed Chrome instead, set `LYOKO_CHROME`, for example `LYOKO_CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'`. Part 4 plays one solo co-op match through capture, corruption and a replacement in the WebGL renderer.

After changing terrain or tower collision, regenerate the co-op tower sites (about 35 s) and rerun the gameplay suite:

```sh
node tools/build_lyoko_tower_sites.cjs
node tests/lyoko-gameplay.cjs
```

To play or capture a scene, start the three stations and open the first one. Use **Game Center → Code Lyoko → X.A.N.A. Co-op**, choose a warrior and sector, then **Solo Co-op → Virtualize**. Stations two and three can join or spectate. [Open the first station](http://127.0.0.1:8081/)

```sh
LYOKO_TEST_DATA=$(mktemp -d)
"$PY" -m wavelink sim --nodes 3 --host 127.0.0.1 --port 8081 --data "$LYOKO_TEST_DATA" --seed 67
```

Rebuild assets only when changing a source model or the terrain preparation. The builder reads hydrated GLBs or their matching local Git LFS objects. Runtime clients use the checked-out files in the static directory.

```sh
"$PY" tools/build_lyoko_worlds.py
"$PY" tools/build_lyoko_encounter_models.py
node tests/lyoko-gameplay.cjs
```

## Verification and remaining checks

- **Co-op overhaul checks (11 December, Linux container).** Gameplay suite 24/24, including Aelita-first targeting, capture, rescue and one-time diversion, corruption, replacement, registry, recovery, respawn limits, corrupted Aelita's LP and both endings, lifecycle locks, the director, and both AI tower runs for every layout in every sector. Rig suite: eight 7-bone tentacles about 4 units long, finite poses for bad frame times, IK tips within about 6 cm of their contacts with no joint inside the victim, per-entity effects. Integration suite: 31/31 codec and three-station RF checks, 14/14 desktop and mobile browser checks, and the part 4 co-op flow, with no page errors and no external requests.
- **Not yet verified.** A co-op match with two to four people on separate stations, over the ANTSDR radios, and on the Mac's own browsers; frame rate on the M1 and on an iPhone; how the capture and corruption read on screen to a player. The headless browser rendered with SwiftShader at a few frames per second, so it confirms behaviour, not smoothness.

- **December encounter checks.** The gameplay suite checks opening movement in all five sectors, all vehicle ownership combinations, windups, directed bursts, critical hits, freeze and poison, cover, dodges, Creeper ceiling traversal and cast authority. The rig suite loads all thirteen warrior and enemy GLBs using the bundled Three.js loader and checks deck contact, grips, animation attachments and mount selection.
- **Live Carthage playtest on the Mac.** Launched solo co-op as Ulrich through Game Center. He arrived at the maintenance junction beside the parked Overbike with 100 LP. The first wave reached the junction and devirtualized him while he stood still. The browser reported no console errors during this encounter.
- **Vehicle and monster artwork.** Reviewed all four mounted warriors and all eight monster types in WebGL. Corrected the Blok's fallback mesh, Ulrich and Yumi's grip positions, standing deck contact, the Overbike fairing and charge indicators. The review covered attack poses and silhouettes. A full multiplayer playthrough across all five waves and a frame-by-frame timing comparison with the show remain open.
- **Earlier sector and tower visual review on the Mac.** Launched a Desert mission through the actual Game Center. Reviewed rendered views of all five sectors, the four mounted warriors, the tower interior, the Carthage labyrinth and the Heart of Lyoko. Fixed two issues found in that review, the demonstration terrain covering the Desert floor and the invisible cloned Manta.
- **Gameplay regression checks.** All five sector checks passed. They cover spawn and pickup support, island transfers, tower entry, lift travel, PvP capture, co-op terminal completion and exit. The suite also checks every warrior against every vehicle, touch-controlled ascent and descent, dismounting and the five equipped powers.
- **RF simulation.** All 18 codec and three-station checks passed, including host attack announcements, Manta reconciliation, pickup sync, spectators and rematches.
- **Browser coverage still open.** The installed standalone Playwright Chromium stopped at macOS Mach-port registration before running its desktop and mobile suite. Rerun the integration suite in a context where Chromium can launch. Physical iPhone Safari frame rate and touch ergonomics are still unmeasured.
- **Season 4 visual comparison.** The supplied assets and the authored Carthage are interpretations. A shot-by-shot comparison with a named Season 4 scene remains open. Match camera position, angle and lighting before comparing silhouettes, scale and palette. [Episode 67, Double Take](https://www.youtube.com/watch?v=e9lRMc_ZAPw) · [Season 4 galleries](https://www.codelyoko.fr/galeries/saison4.cl)
