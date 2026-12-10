# WaveLink Code Lyoko handoff

Updated 10 December 2026. Commit `99c14cf` on branch `lyoko` contains the encounter and vehicle changes.

## What is playable

| Area | Current behavior |
| --- | --- |
| Forest, Desert, Ice, Mountain | Each sector loads the complete supplied GLB with its original relative layout and materials. The renderer and collision data share one world transform. Walk, fly, or use **F** on a turquoise transfer ring to reach another island. The radar uses the actual terrain footprint. The supplied Ice model is labeled WIP. |
| Sector 5 | Carthage was built last. From the central arena, go south across the ramp to the shielded Heart of Lyoko, east through the zigzag labyrinth to the interface balcony, or north and west around the maintenance loop. Floors, ramps and labyrinth walls participate in gameplay. |
| Movement | Camera-relative input drives velocity. The character turns toward movement, turns toward aim when attacking or shielding, and holds their last heading at rest. Mounted characters use a separate riding clip and bank through turns. |
| Tower | All five sectors use the supplied tower column, cap and roots. **F** enters from the base. Walk to the center of the lower disk and press **F** to ascend. At the upper terminal, use **F** to claim the tower in PvP or hold it for three seconds when vulnerable in co-op. Return to the center to descend, then walk to the outer entrance and press **F** to exit. |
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

All four seats start on the same landing site with their vehicles parked at full size. From the first seat, the horizontal distances to the tower are 63 m in Forest, 95 m in Desert, 98 m in Ice, 71 m in Mountain and 81 m in Carthage. The first patrol starts moving on the first simulation frame. Monsters target the nearest living warrior outside the tower. Ground patrols route around obstacles and flying monsters circle the team. A stranded ground patrol can revirtualize across a surface-sector gap after the team transfers.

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

The six surface species appear across five waves. Carthage uses Creepers and Mantas. Mountain has an airborne opening wave, Ice Bloks favor freezing and Desert Megatanks favor broad sweeps. Attack damage, windup times, cooldowns and wave sizes are gameplay tuning. The host announces each attack through the existing event channel. Clients reconstruct the attack locally and the targeted station determines damage.

The monster specification and the supplied WebP stills in `models/` guided attack design and vehicle geometry. The Overboard loads the supplied GLB. The Overbike and Overwing are authored from the supplied vehicle and riding views. The official episode uploads and the episode guide provide additional references. In *Skidbladnir*, the “Battle for the sector” chapter begins at 12m38s, and the team discusses handling the Creepers at 14m33s. [New Order](https://www.youtube.com/watch?v=pF1NtY1OfUE) · [Skidbladnir, battle chapter](https://www.youtube.com/watch?v=3FkGt5YcskM&t=758s) · [Episode 70 guide](https://en.codelyoko-leguide.fr/en/70)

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
| [lyoko.py](wavelink/games/lyoko.py) and [hub.py](wavelink/games/hub.py) | RF codec, pickup ownership, room sync and spectators |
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

- **December encounter checks.** The gameplay suite checks opening movement in all five sectors, all vehicle ownership combinations, windups, directed bursts, critical hits, freeze and poison, cover, dodges, Creeper ceiling traversal and cast authority. The rig suite loads all thirteen warrior and enemy GLBs using the bundled Three.js loader and checks deck contact, grips, animation attachments and mount selection.
- **Live Carthage playtest on the Mac.** Launched solo co-op as Ulrich through Game Center. He arrived at the maintenance junction beside the parked Overbike with 100 LP. The first wave reached the junction and devirtualized him while he stood still. The browser reported no console errors during this encounter.
- **Vehicle and monster artwork.** Reviewed all four mounted warriors and all eight monster types in WebGL. Corrected the Blok's fallback mesh, Ulrich and Yumi's grip positions, standing deck contact, the Overbike fairing and charge indicators. The review covered attack poses and silhouettes. A full multiplayer playthrough across all five waves and a frame-by-frame timing comparison with the show remain open.
- **Earlier sector and tower visual review on the Mac.** Launched a Desert mission through the actual Game Center. Reviewed rendered views of all five sectors, the four mounted warriors, the tower interior, the Carthage labyrinth and the Heart of Lyoko. Fixed two issues found in that review, the demonstration terrain covering the Desert floor and the invisible cloned Manta.
- **Gameplay regression checks.** All five sector checks passed. They cover spawn and pickup support, island transfers, tower entry, lift travel, PvP capture, co-op terminal completion and exit. The suite also checks every warrior against every vehicle, touch-controlled ascent and descent, dismounting and the five equipped powers.
- **RF simulation.** All 18 codec and three-station checks passed, including host attack announcements, Manta reconciliation, pickup sync, spectators and rematches.
- **Browser coverage still open.** The installed standalone Playwright Chromium stopped at macOS Mach-port registration before running its desktop and mobile suite. Rerun the integration suite in a context where Chromium can launch. Physical iPhone Safari frame rate and touch ergonomics are still unmeasured.
- **Season 4 visual comparison.** The supplied assets and the authored Carthage are interpretations. A shot-by-shot comparison with a named Season 4 scene remains open. Match camera position, angle and lighting before comparing silhouettes, scale and palette. [Episode 67, Double Take](https://www.youtube.com/watch?v=e9lRMc_ZAPw) · [Season 4 galleries](https://www.codelyoko.fr/galeries/saison4.cl)
