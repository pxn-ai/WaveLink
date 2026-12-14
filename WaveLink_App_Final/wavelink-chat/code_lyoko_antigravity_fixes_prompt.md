# Antigravity Prompt — Code Lyoko Three.js Game Fixes

Inspect this Three.js Code Lyoko game repository and implement the following gameplay, AI, visual, and bug fixes cleanly across single-player and Co-Op (host-synced where applicable).

## 1. Core Defense AI: Dual-Role Monsters & Possessed William Interruption

- From the very beginning of a **Core Defense** match, spawn two distinct monster roles:
  1. **Player Hunters:** Monsters that actively chase, pathfind toward, and attack players wherever they go across the map (not tethered to the Core).
  2. **Core Attackers:** Monsters that prioritize moving into firing range of the Core of Lyoko and damaging its shields.
- **Possessed William Aggro Logic:**
  - By default, Possessed William advances on and attacks the Core of Lyoko.
  - Whenever a player **interrupts** him (deals damage to him, blocks his path, or enters close melee/aggro range), William immediately switches target to chase and attack that player.
  - Once the interrupting player is devirtualized or disengages beyond leash range for a few seconds, William returns to attacking the Core.

## 2. Key Run AI: Active Chaser Monsters from Match Start

- In **Key Run**, spawn player-hunting monsters immediately at match start—**even before players cross the Arena gateway and trigger the countdown timer**—so players face active pursuit and combat from the beginning.

## 3. Core Defense & Key Run Ending Cinematics + Post-Win Choice

- **Victory Ending (both Core Defense & Key Run):**
  - Detonate all remaining monsters in rapid staggered digital-shard explosions.
  - Play a short victory cinematic:
    - **Core Defense:** Core shields stabilize with a bright cyan-white shockwave.
    - **Key Run:** Celestial Interface completes with a cyan data-pulse across the dome.
  - Display the Victory overlay offering:
    - **Keep Exploring (Free-Roam):** Unlocks movement and sector travel with enemies and timers paused.
    - **Rematch:** Cleanly resets everything for a fresh round.
- **Defeat Endings (integrate show-accurate Sector 5 loss animations):**
  - **Core Defense Loss (Core Destroyed / Team Wipe — *"Final Round"* style):** Focus camera on the Core of Lyoko as it destabilizes, flashes crimson-white, and shatters in a massive shockwave; cut Carthage's cyan lights to dark/crimson emergency blackout and begin dissolving the chamber into the Digital Sea before fading to Game Over (`Rematch` / `Return to Lobby`).
  - **Key Run Loss — Timer Expired (*Labyrinth Collapse*):** Flash crimson alarm lighting across the Core Zone as surrounding kinetic blocks slam rapidly inward to crush/devirtualize trapped players in a red digital burst, then show Game Over.
  - **Key Run Loss — Aelita Drained / Team Wipe (*"The Key"* style):** Flash a pink-red drain burst on Aelita as the Scyphozoa finishes, then dim and power down Carthage's lighting into darkness before showing Game Over.
- Ensure **Rematch** cleanly restores all meshes, lights, colliders, timers, and AI state without permanently destroying cached scene assets.

## 4. Fix Tower vs. Way Tower Classification & Smoke Colors

- Fix the bug where a regular activated Tower becomes misclassified as a `"Way Tower"` after Aelita deactivates it with `Code Lyoko`:
  - Preserve each tower's immutable `towerType` (`"TOWER"` vs. `"WAY_TOWER"`). Deactivating a normal tower must keep it recognized as `"Tower"`.
- Enforce exact tower aura/smoke colors:
  - **Deactivated normal Towers:** **Blue** smoke (`#2B8CFF`).
  - **Way Towers:** **Teal** smoke (`#00D4B4`).
  - **X.A.N.A.-activated Towers:** **Red** smoke (`#FF2A3C`).

## 5. Show-Accurate Tower Terminal UI Sequence

Update every Tower's terminal screen/canvas to match the show:

- **Idle / Default State:** Display **only the Eye of X.A.N.A. emblem** centered on the terminal screen (no extra text or UI clutter).
- **On Aelita Access:** Type out `Hi Aelita` with a clean typewriter animation.
- **On Code Lyoko Entry:** Clear and type `Code` on line 1 and `Lyoko` on line 2, **center-aligned** across two lines:

```text
Code
Lyoko
```

- **On Possessed Aelita Code X.A.N.A. Entry:** Clear and type `Code` on line 1 and `XANA` on line 2, **center-aligned** across two lines (with a red accent):

```text
Code
XANA
```

## 6. Bug Fix: Celestial Interface Recognized as a Tower

- Find where interactive proximity triggers, raycasts, or scene-graph parsers classify `08_Celestial_Interface` (or the Celestial Interface terminal object) and exclude it from the Tower / Way Tower registry.
- Ensure it is recognized strictly as the **Celestial Interface** (triggering only the Interface interaction/download logic, never Tower terminal prompts, Tower smoke, or Tower deactivation).

## Verification

- Run the project's build/typecheck and test all six fixes (including `Rematch` and `Keep Exploring` resets).
- Summarize all modified files, the exact state transitions for Possessed William's aggro, tower smoke color mappings, and any debug hooks added to preview the new Sector 5 win/loss cinematics.
