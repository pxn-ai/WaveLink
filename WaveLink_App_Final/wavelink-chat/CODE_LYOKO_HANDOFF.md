# WaveLink Code Lyoko handoff

Updated 10 December 2026. The working copy is on branch `lyoko`, based on `698d162`. The full-sector, tower, powers and riding changes are local to this checkout. Open this copy to continue.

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

## Where to make changes

| File | Responsibility |
| --- | --- |
| [lyoko-world.js](wavelink/web/static/lyoko-world.js) | Whole-map loading, surface and wall queries, tower room and lift, Carthage layout, riding clips, Manta and power targeting |
| [lyoko.js](wavelink/web/static/lyoko.js) | Player movement, camera and body heading, combat, mounted state, multiplayer events and HUD |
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
node tests/lyoko-gameplay.cjs
```

## Verification and remaining checks

- **Visual review on the Mac.** Launched a Desert mission through the actual Game Center. Reviewed rendered views of all five sectors, the four mounted warriors, the tower interior, the Carthage labyrinth and the Heart of Lyoko. Fixed two issues found in that review, the demonstration terrain covering the Desert floor and the invisible cloned Manta.
- **Gameplay regression checks.** All five sector checks passed. They cover spawn and pickup support, island transfers, tower entry, lift travel, PvP capture, co-op terminal completion and exit. The suite also checks every warrior against every vehicle, touch-controlled ascent and descent, dismounting and the five equipped powers.
- **RF simulation.** All 16 codec and three-station checks passed, including pickup sync, spectators, co-op reconciliation and rematches.
- **Browser coverage still open.** The installed standalone Playwright Chromium stopped at macOS Mach-port registration before running its desktop and mobile suite. Rerun the integration suite in a context where Chromium can launch. Physical iPhone Safari frame rate and touch ergonomics are still unmeasured.
- **Season 4 visual comparison.** The supplied assets and the authored Carthage are interpretations. A shot-by-shot comparison with a named Season 4 scene remains open. Match camera position, angle and lighting before comparing silhouettes, scale and palette. [Episode 67, Double Take](https://www.youtube.com/watch?v=e9lRMc_ZAPw) · [Season 4 galleries](https://www.codelyoko.fr/galeries/saison4.cl)
