# Antigravity / Codex Prompt — Code Lyoko Three.js Game QA Audit, Visual Inspection & Bug-Fix Pass

Read `code_lyoko_game_complete_spec.md` thoroughly first and keep every specification, gameplay rule, animation sequence, and existing repository convention in mind as the source of truth.

Perform a **complete code, runtime, and visual QA audit** of this Three.js Code Lyoko game against `code_lyoko_game_complete_spec.md`, fix every bug and visual flaw you find, and visually re-verify all fixes.

## Phase 1 — Static Code & Scene-Graph Audit

Inspect the codebase and check for mismatches, edge cases, or regressions across every system in the spec:

1. **Sector 5 Architecture & `.glb` Bindings:**
   - Verify all node and animation-clip bindings (`04_Arena`, `05_Core_Chamber`, `06b_Kinetic_Traps`, `06c_Key_Room`, `07_Elevator`, `08_Celestial_Interface`, `09_Skidbladnir_Hangar`, `Core_Shield_Outer`, `Core_Shield_Inner`, `Core_Nucleus`) resolve cleanly with zero missing-reference errors.
2. **Core Defense & Key Run AI / Rules:**
   - **Core Defense:** Verify both Player Hunters and Core Attackers spawn immediately at match start; Possessed William targets the Core by default, switches aggro to any player who interrupts him (damage, blocking, or close melee range), and returns to the Core after devirtualization or leash disengage.
   - **Key Run:** Verify chaser monsters spawn and attack players from match start—even before crossing the Arena gateway and starting the 2:30 countdown; Key switch stops the timer and traps; Scyphozoa drain and Celestial Interface download progress work cleanly.
3. **Tower Classification, Smoke & Terminal UI:**
   - Immutable `towerType` (`"TOWER"` vs. `"WAY_TOWER"`): deactivating a normal Tower with `Code Lyoko` keeps it classified as `"Tower"` (never `"Way Tower"`).
   - Exact smoke/aura colors: Deactivated normal Towers = **Blue** (`#2B8CFF`), Way Towers = **Teal** (`#00D4B4`), X.A.N.A.-activated Towers = **Red** (`#FF2A3C`).
   - Tower Terminal sequence: Idle = **Eye of X.A.N.A. emblem only**; Aelita access = typewriter `Hi Aelita`; `Code Lyoko` = 2 center-aligned lines (`Code` / `Lyoko`); Possessed Aelita `Code XANA` = 2 center-aligned lines (`Code` / `XANA`, red accent).
   - `08_Celestial_Interface` is completely excluded from Tower/Way Tower registries and triggers.
4. **Travel & Ending Sequences + Resets:**
   - Sector 5 travel loop (`Transporter → Arena → Core Zone / Elevator → Celestial Dome → Open Data Tunnel Exit`) and Way Tower travel (`Dive → Data Stream → Emergence` between Surface Sectors only, on foot and on vehicles).
   - Victory and Defeat cinematics for Surface Sectors (`Code Lyoko`, `Code XANA` Way Tower dissolve + terrain deletion + Digital Sea fall) and Sector 5 (Core Defense and Key Run wins/losses).
   - **Keep Exploring (Free-Roam)** unlocks movement/travel with enemies and timers paused; **Rematch** cleanly restores all dissolved terrain, meshes, colliders, lights, AI, and timers with zero memory leaks or stale state.
   - Co-Op host-authoritative sync across mission rolls, travel stages, endings, Free-Roam, and Rematch.

## Phase 2 — Live Runtime & Visual Inspection

Start the dev server and inspect the live running game (using browser automation / screenshots and console log capture):

- Check the browser console and WebGL logs for any runtime errors, shader compilation warnings, `NaN` transforms, or unhandled promise rejections.
- Trigger and visually capture screenshots of:
  1. **Surface Sector:** Normal deactivated Blue Tower, Teal Way Tower, Red Activated Tower, and Tower Terminal states (Idle Eye, `Hi Aelita`, `Code / Lyoko`, `Code / XANA`).
  2. **Sector 5:** Arena, Core Zone traps, Key Room, Core Chamber + shield red hit-flash, Celestial Interface terrace, and Skidbladnir Hangar.
  3. **Travel & Ending Animations:** Key frames of `playSector5Stage`, `playWayTowerTravel`, `playEnding`, plus Sector 5 Core Defense and Key Run win/loss states.
- Visually compare every screenshot against `code_lyoko_game_complete_spec.md` and hunt for visual flaws:
  - Wall or camera clipping during cutscenes, elevator ascents, or tunnel/Way Tower transitions.
  - Z-fighting, inverted normals, floating/sinking characters or monsters, or misaligned platforms/doors.
  - Over-exposed/washed-out `UnrealBloomPass` glow, unreadable HUD text, cropped or off-center terminal text, or wrong smoke/lighting colors.

## Phase 3 — Fix All Issues & Re-Verify

- Fix every functional bug, console error, and visual flaw you identified cleanly without breaking unrelated features.
- Re-run the project's build/typecheck and re-capture screenshots for every fixed issue to confirm visually that each flaw is resolved and that **Rematch** and **Keep Exploring** leave zero broken state.

## Output Report

Provide a concise structured report listing:

1. **Bugs & Visual Flaws Found** (grouped by severity: Critical / Visual / Gameplay).
2. **Fixes Implemented** (exact files and root causes fixed).
3. **Verification Results** (build/typecheck status, console error count = 0, and confirmation of every visual and animation check).
