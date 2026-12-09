# WaveLink · Code Lyoko Season 4 graphics handoff

Updated 9 December 2026. Pasan’s goal is to make the **3D scenes inside Lyoko** look and play like Season 4 of the television series inside the existing WaveLink Game Center (PvP + Tower Control, Co-op vs. X.A.N.A. Monsters, read-only 3D Spectator Mode, and mobile touch controls) over the simulated/RF TD-CDMA link. All five Season 4 roadmap milestones below are now implemented and verified in automated Playwright + RF + WebGL runs.

## Start here in a new chat

> Open `CODE_LYOKO_HANDOFF.md` in the WaveLink chat app on my Mac. Inspect the current working tree and use the existing Season 4 models. Continue from the first unfinished milestone below. Launch the actual Game Center, compare an in-game capture with a named episode frame, make the visual change, and verify it in gameplay. Preserve my local edits.

**Open the same working copy.** At handoff the branch was `lyoko`, with `6259ce4` as HEAD. That commit contains Aelita and the first Desert scene. The subsequent work is local. A fresh clone or another machine at that commit alone will be missing four warriors, four monsters, three scenery files, and the related game, CSS, test and credit edits. The Git root is two levels above the app directory.

```sh
cd '/Volumes/Pasan_s_SSD/Documents/University Work/Semester_3/CDP/WaveLink/WaveLink_App_Final/wavelink-chat'
git status --short -- .
git log -1 --oneline
```

## Playable checkpoint

| Area | Current verified state |
| --- | --- |
| Warriors | Odd, Aelita, Yumi, Ulrich and William have rebuilt textured Season 4 GLBs (`wavelink/web/static/models/lyoko/{odd,aelita,yumi,ulrich,william}.glb`) with `0.35` head reduction, palm-centered `hand` bones (`y≈0.67`), and `idle`, `run`, `jump` and `attack` clips. Yumi wields twin poised Tessen fans (`TessenR` releases cleanly during throws), Ulrich dual forward Katanas with a wide X-slash, William a `1.48 m` diagonal-shoulder Zweihänder, Odd firing gauntlets with a subtle crouch, and Aelita natural lowered arms plus 5-plume star-emitter holographic Angel Wings (`E`). |
| Monsters | Co-op waves (1–5) load the bundled Kankrelat, Blok, Hornet and Megatank GLBs. Ground monsters steer cleanly across multi-elevation polygon bridges and ramps without plunging into chasms; Megatank fires wide equatorial crimson ring blasts. |
| Desert | Season 4 Episode 67 (*Double Take*) tuned match: blue-to-warm-peach sky dome & fog (`0x4c8ec2 → 0xf4cfb0`), skirtless flat `Horizon*` slabs hidden, `Plateau*` shadow acne eliminated (`castShadow = false`), luminous ivory `Way_Tower` (`emissive: 0xf4f8ff`, `0.72`) with concentric floor halo & soft beam, `56°→62°` dynamic FOV, aligned crosshair/projectile vector, spawns, pickups, and rim falls. |
| Forest, Ice, Mountain & Carthage | Each Sector has distinct connected polygon geography, sloped ramps, multi-elevation collision, radar footprint, spawns and pickups: **Forest (`0`)** Tower Grove + 4 asymmetric glades (`0 / +1.1 / +1.4`) and winding root trails; **Ice (`2`)** South-Central Glacier + Northern Shelf (`+1.8`) across chasm + West ramp + East floes + Crystal spurs (`+0.6`); **Mountain (`3`)** elevated Way Tower Peak (`towerY = 2.4`), Mid Terraces (`+1.2`), Lower Ledges (`0`), Sniper Crags (`+3.2`), wind jump pads, and solid karst `Landmark` spire in `mountain-scenery.glb`; **Carthage (`4`)** octagonal Core Arena (`0`) with cyan Eye rings, 4 holo-bridges & ramps to Perimeter Conduit Decks (`+1.2`), monolithic cobalt-silver Interface Tower jacket, and N/S/E/W portals. |
| Vehicles & Combat VFX | Distinct 3D models & miniature pickup icons for **Overboard (`0`)** (violet feline prow), **Overbike (`1`)** (cobalt/silver hovercycle with glowing cyan gyro rings), and **Overwing (`2`)** (swept silver manta glider with red circular emblem), with rider stances (GLB + procedural) and RF `vkind` sync (`hub.py`, `games.js`, `lyoko.js`) for active players and late-joining spectators. Per-match `ensureVfxBank(st)` shares projectile/ability GPU resources (Laser Arrows, Energy Field orbs, spinning Tessen fans, Katana crescent waves, Shockwave Cleaves, Telekinesis rings, Super Sprint cyan echoes, Super Smoke puffs), ascending `codeRings` during `CODE: LYOKO` channeling, and a Season 4 vertical digital scanline column + cubes on devirtualization. |
| RF & Mobile UI | 34 B `KIND_STATE` (`0x20`) + 12 B event + `KIND_MON_SYNC` (`0x21`) packet layouts, TD-CDMA slot timing, AES-256-GCM `--key` encryption, Slot Rush (`race`) and UNO are untouched. Mobile portrait `390×844` touch controls (`>= 44 px` buttons) and Game Chat auto-hide pass in Playwright; physical iPhone Safari / hardware-GPU browser FPS testing remains an optional manual check on hardware. |

### Where to edit

- [Game renderer and gameplay](wavelink/web/static/lyoko.js) — `LYOKO.loadModel`, `normalizeLoadedModel` and `stepVisuals` handle the characters. `buildDesertScene`, `loadSectorScenery`, `buildCarthageChamber` and `groundHeightAt` handle the sectors. `updateCamera` controls player framing.
- [Runtime models and credits](wavelink/web/static/models/lyoko/README.txt) — the sibling GLBs are the assets served to players. The original downloads are in [models/](models/). Preserve the recorded authors and sources when deriving another asset.
- [Game HUD, lobby & spectator wiring](wavelink/web/static/games.js) and [RF game hub `vkind` / room discovery sync](wavelink/games/hub.py) — tracks active vehicle pickup kind per seat (`vkind`) across active state events, snapshots and live-room discovery, and awaits `GC.load()` on watch/join/leave actions.
- [Game HUD styles](wavelink/web/static/games.css), [Code Lyoko test suite](tests/test_lyoko.py), and [hardening checks](tests/test_hardening.py). The loader and hardening tests probe `loaderprobe.glb` for absent `204` responses while keeping the installed `odd.glb` model intact (`200`).
- The original downloads use Git LFS. If a GLB is a tiny text file starting with `version https://git-lfs`, it is a pointer. Check `git lfs ls-files` and use the hydrated binary or the matching object in the local LFS store before diagnosing an import problem. Runtime GLBs begin with the four bytes `glTF`.

## Milestones 1–5 completion & Episode 67 / Season 4 notes

| Milestone | Implemented summary | Verification & notes |
| --- | --- | --- |
| **1. Desert shot match (*Double Take*)** | Matched Ep. 67 framing (`56°→62°` dynamic FOV, aligned aim/crosshair target), sunlit zenith/horizon shader (`0x4c8ec2 → 0xf4cfb0`), hidden skirtless `Horizon*` slabs, disabled `Plateau*` self-shadowing (`castShadow = false`), luminous ivory `Way_Tower` (`emissive: 0xf4f8ff`, `0.72`), concentric floor halo + soft beam, and SwiftShader `0.85` DPR cap. | Verified spawn-to-tower traversal, rim falls, aiming and wing open (`E`) side by side with Episode 67 wide shots (`424–440` line camera/shader alignment in `lyoko.js`). |
| **2. Characters in motion** | Rebuilt `{odd,aelita,yumi,ulrich,william}.glb` with palm-centered `hand` bones (`y≈0.67`), `0.35` head reduction (fixing Yumi's forehead), natural idle arms on Aelita, `1.48 m` diagonal-shoulder Zweihänder on William, ~35° forward twin Katanas + X-slash on Ulrich, poised Tessen fans + throw-release toggle on Yumi, and upgraded 5-plume `makeAngelWings`. | Inspected 4-stance contact sheet (`IDLE FRONT`, `IDLE BACK-3/4`, `RUN STRIDE`, `ATTACK POSE`) across all 5 warriors plus GLB clip + bone-grip checks in `tests.test_lyoko`. |
| **3. Distinct sector geographies** | Replaced the radial 8-bridge layout with `pointInPolyXZ`, `buildPolyVisual`, multi-elevation `groundHeightAt`, sloped side-rail ramps, ledge-steering monsters, elevated `st.towerY`, bespoke Forest/Ice/Mountain/Carthage polygon arenas, and solid karst `Landmark` spire in `mountain-scenery.glb`. | Verified all 5 sectors yield 5 distinct walkable height-grid hashes (`seed=67`), grounded spawn/pickup pads, `null` chasm falls, `towerY == 2.4` on Mountain, and elevated monster traversal. |
| **4. Vehicles & combat effects** | Built distinct **Overboard**, **Overbike** and **Overwing** 3D models & miniature pickups (`buildVehicleModel`, `makeHoverDeck`, `buildPickupMesh`), rider stances for GLB + procedural rigs, RF `vkind` + pickup/ability sync (`hub.py`, `lyoko.js`), per-match `ensureVfxBank(st)` shared projectiles/abilities, `codeRings` tower channeling, and Season 4 digital scanline devirt column. | Verified active-player + late-joining spectator `vkind` sync over simulated RF (`--key`), distinct vehicle visibility/HUD states, Megatank equatorial rings, Telekinesis/Sprint/Smoke VFX, and zero GPU geometry/texture deltas. |
| **5. Fidelity & performance review** | Audited scene lighting, vehicle seating, Sprint/Telekinesis contrast and GPU resource reuse across Wave 5 Co-op (all 4 monster types / 8 monsters + mounted warriors). | Benchmarked 60 real `requestAnimationFrame` Wave 5 active combat frames + Wave 5→4→5 respawn (telemetry below). |

### Wave 5 Co-op benchmark & automated test results

- **Benchmark environment:** **Apple M1** (`macOS 27.2.1`), headless Chromium (`1280×720`, ANGLE SwiftShader software WebGL, dynamic DPR `0.85 → 0.70`), Desert Co-op Wave 5 (`8` active monsters + `2` mounted warriors + combat projectiles/abilities).
- **Measured metrics:** initial scene + GLB load `8193.3 ms` (`4.9–8.2 s` across runs); main-thread JS + WebGL submission work `1.53 ms` mean (`1.80 ms` p95, `1.90 ms` max); SwiftShader CPU software-rasterized `rAF` frame interval `429.93 ms` mean (`600 ms` p95); `109` draw calls; `176,478` triangles; JS heap `36.85 MB`; **`geoDelta = 0`**, **`respawnGeoDelta = 0`**, **`texDelta = 0`**.
- **Reference footage:** [Episode 67 · Double Take](https://www.youtube.com/watch?v=e9lRMc_ZAPw) · [Season 4 galleries](https://www.codelyoko.fr/galeries/saison4.cl)

## Run and test

From the app directory, start three simulated stations with a temporary data directory. This gives a player, a second player and a spectator without radio hardware or the user’s usual chat data.

```sh
PY=/Volumes/Pasan_s_SSD/radioconda/bin/python3
LYOKO_TEST_DATA=$(mktemp -d)
"$PY" -m wavelink sim --nodes 3 --host 127.0.0.1 --port 8081 --data "$LYOKO_TEST_DATA" --seed 67
```

Open [station one](http://127.0.0.1:8081/), then **Game Center → Code Lyoko → X.A.N.A. Co-op → Aelita → Desert → Solo Co-op → Virtualize**. Move with **WASD**, jump with **Space**, fire with **click**, deploy wings with **E**, hold **F** for **CODE: LYOKO**, and switch shoulders with **V**. Stations two and three use ports 8082 and 8083. Stop the simulator with **Ctrl-C**.

Run the project checks in a separate terminal from the same app directory:

```sh
node --check wavelink/web/static/lyoko.js && node --check wavelink/web/static/games.js
git diff --check -- .
/Volumes/Pasan_s_SSD/radioconda/bin/python3 -m tests.test_lyoko
/Volumes/Pasan_s_SSD/radioconda/bin/python3 -m tests.test_hardening
/Volumes/Pasan_s_SSD/radioconda/bin/python3 -m tests.test_uno
/Volumes/Pasan_s_SSD/radioconda/bin/python3 -m tests.test_games 3
```

**Verified automated results (9 December 2026):**
- `tests.test_lyoko`: **PASS (29/29 checks)** — 34 B/12 B codecs, `--key` RF PvP/Co-op/Spectator + `vkind` sync + rematch reset, Playwright Chromium desktop + mobile (`390×844` touch + chat auto-hide), all 5 distinct sector geographies + Mountain `towerY == 2.4`, Overboard/Overbike/Overwing switcher + zero GPU leak, hybrid `.glb` loader + all 9 GLBs, zero external requests/page errors/HTTP `>=400`.
- `tests.test_hardening`: **PASS (47/47 checks)** — payload sanitization, `--key` enforcement, static traversal protection, `loaderprobe.glb` `204` absent header, and bundled `odd.glb` `200` check.
- `tests.test_uno`: **PASS** — 300 random games / 600 rounds / 73,734 turns / 679 catches.
- `tests.test_games 3`: **PASS** — 3-station TD-CDMA UNO + Slot Rush + Spectator isolation (`0-DGRAM`, `0-leak` + handover).

**Remaining hardware/manual note:** Automated headless browser checks run on macOS M1 Chromium SwiftShader (`has_touch=True` emulation for mobile layout). Live multi-device physical iPhone touch ergonomics and hardware-GPU mobile Safari frame rate can still be checked manually when running against a phone over Wi-Fi/hotspot. Temporary verification scripts/captures remain isolated in the conversation scratch directory, outside the repository tree.
