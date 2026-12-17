# WaveLink Chat project guide

Start in **`wavelink-chat/`**. The [application README](../README.md) covers installation, the radio design, station parameters and the full test list. All commands below use the application directory as the working directory.

## Run two simulated stations

With Python and NumPy installed, start the simulator with a new data directory. This keeps existing station profiles and history separate.

```sh
WAVELINK_LOS_OFFLINE=1 python3 -m wavelink sim --nodes 2 --data "$(mktemp -d)"
```

Open the station addresses printed by the simulator. Send a message and a small file, then try an invitation from the Game Picker. Use Ctrl+C to stop the simulator. For a physical station, check the local radio URI, station ID and environment in `run_app.sh` before starting it.

## Find the implementation

| Area | Start here |
| --- | --- |
| Command line and settings | [CLI](../wavelink/__main__.py) and [configuration](../wavelink/config.py) |
| Radio and coding | [GNU Radio flowgraphs](../grc/), [flowgraph integration](../wavelink/grc_phy.py), [modem](../wavelink/modem.py), [LDPC](../wavelink/ldpc.py), [native engine](../wavelink/native/) |
| Link and application | [Time slots](../wavelink/tdma.py), [MAC](../wavelink/mac.py), [node](../wavelink/node.py) |
| Chat and games | [Server](../wavelink/web/server.py), [browser client](../wavelink/web/static/), [game logic](../wavelink/games/) |
| Tests | [Radio](../tests/radio/), [networking](../tests/networking/), [games](../tests/games/), [browser](../tests/browser/), [GNU Radio stand-ins](../tests/fakegr/) |
| Design materials | [Branding](../assets/branding/), [game assets](../assets/games/lyoko/), [transfer samples](../resources/collection/) |

`data/` holds local station data. `build/` contains generated flowgraphs, cached game updates and test artifacts. Preserve both when relocating an existing installation. Keep private station data out of commits and releases.

## Asset sources and builds

| Input | Tool or output |
| --- | --- |
| [Radio blocks](../tools/radio/epy/) | [Generator](../tools/radio/make_grc.py) writes the three files in `grc/`. It can overwrite edits made in GNU Radio Companion. Run it in a disposable copy when comparing results. |
| [Branding source](../assets/branding/) | [Logo generator](../tools/branding/make_logo.py) writes app icons and documentation logos. |
| [Source meshes](../assets/games/lyoko/models/) and [reference art](../assets/games/lyoko/references/) | [World and encounter builders](../tools/games/lyoko/) prepare the [runtime assets](../wavelink/web/static/models/lyoko/). |
| [Blender projects](../assets/games/lyoko/blender/source/) | [Exporter](../tools/games/lyoko/export_carthage.py) reads the final and flythrough scenes. The game scene goes into `blender/exports/`. The runtime files go into `wavelink/web/static/models/lyoko/carthage/`. |
| [Sector artwork](../assets/games/lyoko/sectors/) | Keep the [deployed backgrounds](../wavelink/web/static/sectors/) in sync with the originals. |
| [Arena meshes](../wavelink/web/static/models/arena/) | The original December 8 meshes ship with the app. The server resolves aliases locally and can fall back to shared Lyoko assets. |

Use Git LFS for the GLB files. If a model contains a text pointer, run `git lfs pull` from the checkout before launching. The browser also needs the bundled `wavelink/web/last-one-standing.zip` for offline matches.

## Quick verification

```sh
python3 -m unittest tests.games.test_game_picker
python3 -m tests.radio.test_power --quick
python3 -m tests.radio.test_grc_cores
python3 -m tests.radio.test_tdma_phy
python3 -m tests.games.test_games 3
LYOKO_TEST_PARTS=12 python3 -m tests.games.test_lyoko
node tests/games/pals_core_test.js
for file in tests/games/lyoko/*.cjs; do
  node "$file" || break
done
```

The older Python module commands such as `python3 -m tests.test_uno` still resolve. Use the new paths for Node scripts and browser fixtures. For example, run `PYTHONPATH=. python3 tests/browser/lyoko/lyoko-controls-browser.py` with Playwright and Chromium installed. The [full test list](../README.md#7-tests) distinguishes hardware, simulation and browser prerequisites.

## Game design and QA

- [Game specification](games/lyoko/specifications/code_lyoko_game_complete_spec.md)
- [QA audit prompt](games/lyoko/qa/code_lyoko_qa_audit_prompt.md)
- [Full-game test notes](games/lyoko/handoffs/LYOKO_FULL_GAME_QA_HANDOFF.md)
- [All development handoffs](games/lyoko/handoffs/)
- [Model credits and export instructions](../wavelink/web/static/models/lyoko/README.txt)
