# WaveLink · Code Lyoko Season 4 graphics handoff

Updated 9 December 2026. Pasan’s goal is to make the **3D scenes inside Lyoko** look like Season 4 of the television series. Work in the existing WaveLink Game Center. The existing PvP, co-op, spectator and chat flows are the ways players access the artwork. The project currently has playable approximations. A shot-for-shot match has yet to be established.

## Start here in a new chat

> Open `CODE_LYOKO_HANDOFF.md` in the WaveLink chat app on my Mac. Inspect the current working tree and use the existing Season 4 models. Continue from the first unfinished milestone below. Launch the actual Game Center, compare an in-game capture with a named episode frame, make the visual change, and verify it in gameplay. Preserve my local edits.

**Open the same working copy.** At handoff the branch was `lyoko`, with `6259ce4` as HEAD. That commit contains Aelita and the first Desert scene. The subsequent work is local. A fresh clone or another machine at that commit alone will be missing four warriors, four monsters, three scenery files, and the related game, CSS, test and credit edits. The Git root is two levels above the app directory.

```sh
cd '/Volumes/Pasan_s_SSD/Documents/University Work/Semester_3/CDP/WaveLink/WaveLink_App_Final/wavelink-chat'
git status --short -- .
git log -1 --oneline
```

## Playable checkpoint

| Area | What the next chat should find |
| --- | --- |
| Warriors | Odd, Aelita, Yumi, Ulrich and William have separate textured GLBs with idle, run, jump and attack clips. Yumi has two hand-mounted fans, Ulrich two sabers, and William a Zweihänder. Aelita’s wings open with **E**. |
| Monsters | The co-op waves load the supplied Kankrelat, Blok and Megatank. The Kankrelat has a walk cycle. The Megatank rolls with travel distance. The Hornet was built for WaveLink with animated wings. |
| Desert | Playable plateau with an authored outline for falls, textured outcrops, tower exterior, spawn points and pickups. This is the best starting point for matching an episode frame. |
| Forest, Ice and Mountain | Supplied scenery, materials and the exterior tower are integrated. Forest uses a painted tree backdrop. The three sectors still share a central platform and radial bridges, which makes their playable layouts look alike. |
| Carthage | A blue panelled chamber encloses the playable arena. Its interior, tower presentation and platform arrangement are WaveLink interpretations. |
| Small screens | The mission objective has its own HUD row at widths up to 720 px. A 390 × 844 live check showed the wave indicator, health and radar separately while Aelita was airborne. Physical iPhone touch and frame rate still need testing. |

### Where to edit

- [Game renderer and gameplay](wavelink/web/static/lyoko.js) — `LYOKO.loadModel`, `normalizeLoadedModel` and `stepVisuals` handle the characters. `buildDesertScene`, `loadSectorScenery`, `buildCarthageChamber` and `groundHeightAt` handle the sectors. `updateCamera` controls player framing.
- [Runtime models and credits](wavelink/web/static/models/lyoko/README.txt) — the sibling GLBs are the assets served to players. The original downloads are in [models/](models/). Preserve the recorded authors and sources when deriving another asset.
- [Game HUD styles](wavelink/web/static/games.css) and [Playwright, radio and codec checks](tests/test_lyoko.py). The loader test now intercepts a test-only model URL and leaves the installed Odd model intact.
- The original downloads use Git LFS. If a GLB is a tiny text file starting with `version https://git-lfs`, it is a pointer. Check `git lfs ls-files` and use the hydrated binary or the matching object in the local LFS store before diagnosing an import problem. Runtime GLBs begin with the four bytes `glTF`.

## Remaining work, in order

| Milestone | Implementation | What to verify |
| --- | --- | --- |
| **1. Match one Desert shot** | Begin with Aelita near the Desert tower. Choose an identifiable wide shot from *Double Take*, record its timestamp, and capture the game at the same aspect ratio. Match camera height, field of view, horizon, tower-to-character size and cliff silhouette first. Then adjust sand, tower material, shadows and fog. | Put the frames side by side. Record what still differs in the silhouette, palette and lighting. Walk from spawn to the tower, run across the plateau and fall from its rim. Recheck aiming and wing visibility after camera changes. |
| **2. Match characters in motion** | Compare each face and suit from the front, side and back. Refine the supplied meshes, skin weights and clips where the shoulders, wrists, knees or feet deform poorly. Match Yumi’s fan release, Ulrich’s paired-saber stance, William’s sword carriage, Odd’s firing pose, and Aelita’s wing shape and timing. | Capture idle, a running stride, jump apex and attack for each warrior. Inspect planted feet, wrist contact and facial textures. Watch the same action from a second station or spectator camera so the back-facing player view cannot hide a defect. |
| **3. Give each sector its own playable geography** | Replace the shared bridge layout one sector at a time. Use connected source terrain for Forest paths, Ice shelves and Mountain ledges. Derive floors, boundaries, cover, spawns and pickups from the same geometry. For Carthage, select a specific room and reproduce its panels, openings and lighting. | Visit all spawn and pickup positions, cross each route to the tower, check cover and ledge falls, and watch a ground monster traverse an elevated section. Repeat using the same seed on two stations. |
| **4. Finish vehicles and combat effects** | The three vehicle pickups currently share a simple hover deck. Give the Overboard, Overbike and Overwing distinct silhouettes and rider poses. Use the pickup kind already carried by the event and check late-joining spectators. Update `spawnProjectile` so Odd’s arrow, Aelita’s energy field, Yumi’s spinning fans and the two sword effects read distinctly. Refine tower activation and devirtualization against episode frames. | Collect each vehicle and check its appearance, expiry and remote rendering. Fire each attack locally and watch it remotely. Check blocked and successful hits, effects cleanup, and several consecutive waves. Keep damage, cooldowns and network compatibility covered by regression tests. |
| **5. Finish the fidelity and performance review** | Keep paired reference and gameplay captures at repeatable camera positions. Profile the busiest wave with several warriors visible. Reuse geometry and textures or reduce distant detail where profiling shows a cost. | Exercise all five sectors, PvP, co-op, spectator, rematch, and opening Chat or Radio during play. Record frame time, loading time and peak memory on the M1 MacBook and a physical phone when available. State the device, browser and viewport with the results. |

For visual references, use Season 4 footage and log the episode, timestamp and camera angle for each comparison. The previously selected starting episode is available from the official English channel. A gallery can help locate other angles. [Episode 67 · Double Take](https://www.youtube.com/watch?v=e9lRMc_ZAPw) · [Season 4 galleries](https://www.codelyoko.fr/galeries/saison4.cl)

## Run and test

From the app directory, start three simulated stations with a temporary data directory. This gives a player, a second player and a spectator without radio hardware or the user’s usual chat data.

```sh
PY=/Volumes/Pasan_s_SSD/radioconda/bin/python3
LYOKO_TEST_DATA=$(mktemp -d)
"$PY" -m wavelink sim --nodes 3 --host 127.0.0.1 --port 8081 --data "$LYOKO_TEST_DATA" --seed 67
```

Open [station one](http://127.0.0.1:8081/), then **Game Center → Code Lyoko → X.A.N.A. Co-op → Aelita → Desert → Solo Co-op → Virtualize**. Move with **WASD**, jump with **Space**, fire with **click**, deploy wings with **E**, and switch shoulders with **V**. Stations two and three use ports 8082 and 8083. The simulator seed sets the radio simulation. For exact visual comparisons, also record the game room’s seed and the player’s pose, or reuse a fixed room fixture. Stop the simulator with **Ctrl-C**.

Run the project checks in a separate terminal from the same app directory.

```sh
node --check wavelink/web/static/lyoko.js
git diff --check -- .
/Volumes/Pasan_s_SSD/radioconda/bin/python3 -m tests.test_lyoko
```

**Verified at handoff.** All 15 codec and simulated-radio checks passed. Through the live Game Center, all five sectors launched with their selected warriors. Aelita’s wings, Yumi’s equipped fans, the imported enemies and the corrected portrait HUD were visible. Separate local Three.js checks exercised the nine character and monster assets, weapon attachments during attacks, scene loading, spawn and pickup support, raised terrain, stale-wave cleanup and the Desert rim.

**Still open.** The full Playwright desktop and touch suite did not complete. macOS denied the automated Chromium launch, and automatic approval review rejected elevated execution. A live browser check covered the desktop flow and portrait layout. Run the full suite in a session that supports Chromium, then test physical touch controls and performance. The temporary Three.js checks and captures were kept on this Mac under `/tmp/wavelink-art.6tkvSv/` and may expire. The project checks and launch instructions above work independently of that directory.
