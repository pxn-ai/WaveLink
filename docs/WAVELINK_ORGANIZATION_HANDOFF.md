# WaveLink reorganization handoff

## Baseline and locations
- Date: 2026-12-16 (Asia/Colombo).
- Source: `WaveLink/` on Pasan's external SSD. Original checkout: `main`, `6260d71ddc99253ead0dc5224185aa99b9f52380` (Integrated new games).
- Verified full local backup: sibling `WaveLink_Pre_Organization_Backup/`. File-content comparison passed against the source before the clean checkout (ignored `.DS_Store` comparison noise). This same-SSD backup protects against migration mistakes, not drive failure.
- Review copy: sibling `WaveLink_Organized/`, branch `organize-wavelink` at the baseline above with changes staged locally. No remote configured, no commit or push made. The original checkout was not reset, moved, or edited.
- The source already contained an internal app reorganization: 17 modified tracked paths, 159 removed old paths, 181 untracked files when listed individually. These edits were reapplied to the clean base after checking that the source and verified backup reported the same changes. Two rewritten handoffs appear as delete/add pairs rather than renames; both are present. An Office lock file was left out of the review copy and remains in the backup.
- Existing station data, chat histories, local downloads, build outputs and ignored historical files remain in the original and backup. They were not brought forward as new Git content. Tests use disposable data directories. Do not point the organized simulator at original station data or assume any old absolute paths were migrated.

## Changes
- Promoted `WaveLink_App_Final/wavelink-chat/` to `wavelink-chat/`; restored the prior app-level organization of tests, tools, Blender sources, references, game assets and documentation.
- Grouped historical versions into six folders in `past_versions/`. Organized project docs, existing zip archives, collection assets, and the native-I/O patch separately. Added the root and history indexes. See [MIGRATION_PATHS.tsv](MIGRATION_PATHS.tsv) for the 43 top-level moves.
- Arena serves the fourteen bundled GLBs from the final app's own `wavelink/web/static/models/arena/`. SHA-256 of all fourteen matches the corresponding original December 8 model. The Forest background is tracked. Updated the December 8 Git LFS exception for its new location; the new Arena files are tracked with LFS. Added the required report images and source README. Did not rebuild or overwrite the published report PDF or existing release ZIP.
- All intended destination paths were checked before staging. New staging was limited to previously tracked project files or individually selected source/test/documentation/asset files. Nothing was pushed.

## Verification on the Mac
Run app commands from the new `wavelink-chat/` directory, in the installed radioconda environment. No physical radio was used.
- `python -m wavelink --help`; `python -m wavelink selftest --radio loopback` (5/5).
- `python -m unittest tests.games.test_game_picker` (4 tests, including assets and simulated lobby behavior). An independent two-station invocation of the real `python -m wavelink sim` CLI on localhost served both pages, picker JS, Arena GLB, Forest PNG, and the bundled offline Last One Standing client.
- `python -m tests.radio.test_modem`, `python -m tests.radio.test_ldpc`, `python -m tests.radio.test_grc_cores` and `python -m tests.radio.test_tdma_phy` (19/19 TD-CDMA checks).
- `python -m tests.games.test_uno`; `python -m tests.games.test_pals` (48/48); `python -m tests.games.test_game_mode` (9/9); `python -m tests.games.test_lyoko_surface_range`; `LYOKO_TEST_PARTS=12 python -m tests.games.test_lyoko` (56/56).
- All twelve Node Lyoko suites in `tests/games/lyoko/` and the Element Pals Node core test passed.
- `latexmk -pdf` compiled the relocated report sources into a temporary destination. `git diff --cached --check` and `git lfs fsck --objects` passed. Initial test-harness attempts used the wrong Python or unittest discovery for standalone scripts; the commands above are the passing reruns.
- Not checked: physical ANTSDR, browser visuals or physical phones, Blender re-export, historical executables, live station data migration, or a fresh checkout fetched from a remote. Hold publication and any replacement of the live folder outside this review.

## Promotion to the original path

The organized tree was applied to the original `WaveLink/` path. The previous full checkout is retained as `WaveLink_Before_Switch/`, in addition to the earlier backup and review copy. The promoted checkout retains the original `main` branch, Git history and remote configuration, as well as ignored/local station data and build files. Migration changes are staged; no commit or push.

New app path: `WaveLink/wavelink-chat/`. The Game Picker integration suite and software loopback passed on the prepared original tree before promotion, using disposable/simulated test data. To roll back, stop editing/running both folders first; keep the current tree under a different name and return `WaveLink_Before_Switch/` to the `WaveLink/` path. Preserve any new work made since the switch.
