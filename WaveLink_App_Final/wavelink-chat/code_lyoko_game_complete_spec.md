# Code Lyoko Three.js Game — Complete Feature, Animation & Architecture Specification

This document consolidates every architectural detail, Blender 5.3.1 asset spec, gameplay mode, AI rule, travel animation, ending cinematic, terminal UI behavior, and bug fix designed for the browser-based **Three.js Code Lyoko** game.

## 1. Sector 5 (Carthage) 3D Architecture & Blender 5.3.1 Asset Spec

Carthage is built as a nested **sphere-within-a-sphere** Brutalist-digital megastructure in Blender 5.3.1 (`carthage_sector5_final.blend`, 1,073 objects, 8 cameras, 581 validated drivers, AgX Medium High Contrast) and exported to Three.js via glTF 2.0 (`.glb`).

### Collection & Zone Hierarchy

| Collection | Location / Scale | Geometry, Materials & FX |
| :--- | :--- | :--- |
| `01_Celestial_Dome` | Hollow sphere, `r = 300 m` | Inward-facing normals; deep indigo/violet procedural nebula skybox (Noise Texture + stardust). |
| `02_Inner_Sphere` | Solid base, `r = 95 m` at `(0, 0, 0)` | ~2,400 radially extruded, beveled rectangular greeble blocks (`r = 95–102 m`); matte-satin cobalt-blue (`#234B82`, roughness `0.45`, metallic `0.2`). |
| `03_Data_Tunnels` | 4 tunnels (`+X, -X, +Y, -Y`), `r = 8 m`, length `205 m` | Hollow cyan conduits (`#4CE8FF`) with stepped socket collars and scrolling binary data-matrix strips connecting the inner sphere to the outer dome. |
| `04_Arena` | Centered `(0, 0, 14)`, `r = 22 m`, `h = 16 m` | Fixed cylindrical entry hall; cobalt walls (`#1F4478`), darker navy floor (`#0F2342`) with recessed illuminated Eye of X.A.N.A., Transport Orb ceiling ring, and `+Y` exit gateway (`5 m × 7 m`). |
| `05_Core_Chamber` | Centered `(0, 0, -28)`, `~56 × 56 × 36 m` | 2,615 stepped cantilevered blue blocks (~15% glowing ice-cyan `#66F0FF` end-faces), `-Y` cantilevered entry balcony, and the suspended **Core of Lyoko** (2.2 m white-cyan nucleus, 3.8 m rotating holographic sector grid, 5.5 m & 6.8 m concentric Fresnel shields, 3 glowing data streams). |
| `06_Core_Zone` | Northern hemisphere, `r < 88 m` | Multi-level modular maze starting from the Arena `+Y` staircase; suspended bridges, chasms, and Sector 5's single canonical digital Tower in a recessed alcove. |
| `06b_Kinetic_Traps` | Inside `06_Core_Zone` | 14 independently named sliding/crushing blocks (ceiling slabs, closing walls, retracting bridges) animated on a looping 120-frame (5 s at 24 fps) cycle. |
| `06c_Key_Room` | Mid-level branch, `~(24, 46, 26)` | Angular chamber with a wall monolith bearing the recessed Eye of X.A.N.A. **Key** (glowing cyan-white pupil button + crimson `#FF2A3C` countdown alarm trim). |
| `07_Elevator` | `X = 0, Y = 48`, `Z = 38 m → 81.982 m` | Vertical open-framed shaft with glowing cyan guide rails and a beveled hover platform rising cleanly through a recessed hull hatch collar. |
| `08_Celestial_Interface` | Exterior hull at `(0, 48, 81.982)` | Cantilevered stepped blue terrace flush with the elevator hatch, mounting a curved translucent holographic cyan terminal (`#5CEBFF`) with scrolling data graphics. |
| `09_Skidbladnir_Hangar` | `-Y` upper quadrant, `r ≤ 79.62 m` | Season 4 darker navy bay (`#11223B`) with catwalks, overhead mechanical clamps, octagonal glowing cyan launch barrier, circular floor pad, and docked **Skidbladnir** + 4 **Navskids**. |
| `10_Showcase_Setup` | Scene-wide | 8 cameras (`Cam_Hero_Exterior`, `Cam_Cutaway_Overview`, `Cam_Arena`, `Cam_Core_Chamber`, `Cam_CoreZone_Chasm`, `Cam_Key_Room`, `Cam_Interface_Dome`, `Cam_Skid_Hangar`) plus `Showcase_Controls` (`Cutaway`, `Zone labels`, `Living FX`, `Core pulse`, `Pad pulse`). |
| `11_Flythrough_Tour` | 480-frame (20 s) animation | `carthage_sector5_flythrough.blend` continuous 5-stage camera tour (`Cam_Flythrough`) with extended 480-frame cyclic living loops. |

### Blender 5.3.1 → Three.js Export Pipeline

- **Format:** Export as **glTF 2.0 (`.glb`)** with **Animations** enabled so `06b_Kinetic_Traps` keyframes load directly into `gltf.animations`.
- **Glow & Post-Processing:** Blender 5.x Compositor `FOG_GLOW` does not export to `.glb`; recreate the neon cyan/crimson halo in Three.js with `EffectComposer` + `UnrealBloomPass` (threshold `~0.85`, strength `~0.6`, radius `~0.4`).

## 2. Sector 5 Co-Op Randomized Mission System (`Sector5CoopManager`)

When a Co-Op match loads into Sector 5's Arena, the host/server rolls **50/50** between two canonical scenarios and broadcasts the result to all clients (overridable via `?sector5Scenario=CORE_DEFENSE` or `KEY_RUN`).

### Scenario A: Core Defense (*"Final Round"*)

- **Maze State:** Countdown timer and `06b_Kinetic_Traps` animations remain paused so players can rush to the Core Chamber.
- **Core of Lyoko 3-Layer HP Pool:** `[1000, 1000, 500]` (Outer Shield → Inner Shield → Exposed Core).
  - Every hit flashes the active shield mesh emissive **crimson red (`#FF2A3C`) for `0.18 s`** before reverting to cyan (`#7CEEFF`).
  - `Core_Shield_Outer` hides when layer 1 reaches `0`; `Core_Shield_Inner` hides when layer 2 reaches `0`.
- **Escalating Waves:**
  1. **Wave 1:** Creepers along the stepped walls.
  2. **Wave 2:** Mantas + Creepers.
  3. **Wave 3 (Boss):** **Possessed William** + supporting monsters.
- **Dual-Role Enemy AI (Active from Match Start):**
  - **Player Hunters:** Actively chase, pathfind toward, and attack players wherever they go across the entire map (Arena, corridors, Core Chamber).
  - **Core Attackers:** Prioritize moving into firing range of the Core of Lyoko and damaging its shields.
- **Possessed William Interruption Aggro:**
  - Defaults to advancing on and attacking the Core of Lyoko.
  - Whenever a player **interrupts** him (deals damage, blocks his path, or enters close melee/aggro range), William immediately switches aggro to chase and attack that player.
  - Once the interrupting player is devirtualized or disengages beyond leash range for a few seconds, William resumes attacking the Core.
- **Win / Loss Conditions:** Win by clearing all 3 waves. Defeat requires all three pools to reach zero, in order: outer shield, inner shield, exposed Core. The warriors being devirtualized is not itself a defeat.
- **HUD:** Wave counter (`Wave X/3`), 3-segment Core Shield/Health bar, and active objective text.

### Scenario B: Labyrinth Countdown & Key Run (*"The Key"*)

- **Active Chaser Monsters from Match Start:** Player-hunting monsters spawn and pursue players immediately upon entering the match—**even before crossing the Arena gateway and starting the countdown timer**.
- **Phase 1 (`FIND_KEY`):**
  - Crossing the Arena `+Y` gateway starts a **2:30 (`150 s`) countdown timer** and activates the looping `06b_Kinetic_Traps` shifting-block animations.
  - Players must navigate the shifting corridors, dodge crushing slabs, and activate the pupil switch in `06c_Key_Room` before `0:00`.
  - Pressing the Key switch stops the countdown, pauses kinetic traps, and unlocks the Exit Elevator.
- **Phase 2 (`INTERFACE_DOWNLOAD`):**
  - Escort Aelita up `07_Elevator` to `08_Celestial_Interface` and hold/interact to fill download progress (`0 → 100%`, ~15 s) while fighting off Creepers and the **Scyphozoa**.
  - Scyphozoa can appear only after the Key has been activated and all kinetic traps and their colliders have settled into their locked positions. The existing 70% encounter roll and delayed Interface-download reveal still apply.
  - If the Scyphozoa grapples Aelita, her memory drain bar fills (`0 → 100%`, ~12 s) until teammates break the grapple.
- **Win / Loss Conditions:** Win when download hits `100%`; lose if the timer hits `0:00` (maze collapses), Aelita is fully drained (`100%`), or the team wipes.
- **HUD:** Live `MM:SS` countdown timer (Phase 1), Interface download progress bar (Phase 2), and Aelita drain warning bar when grappled.

## 3. Sector Travel Loops & Animations

### Canonical Travel Rules

| Route | Travel Mechanism | Rules & Notes |
| :--- | :--- | :--- |
| **Surface Sector ↔ Surface Sector** | **Way Towers** (`WAY_TOWER`) | Always open; works on foot or on vehicles; connects Forest, Desert, Ice, and Mountain only (never Sector 5). |
| **Surface Sector → Sector 5** | **Transport Orb (`SCIPIO`)** or **Direct Virtualize** | Cannot fly inward through Data Tunnels; Transport Orb drops players directly into Sector 5's `04_Arena`. |
| **Sector 5 → Surface Sector** | **Data Tunnels** (`03_Data_Tunnels`) | Jeremie clears the data flux in one of the 4 tunnels from the Celestial Dome so players exit on vehicles (or the Skidbladnir). |

### Sector 5 Travel Loop (`Sector5TravelSequence`)

**Flow:** `Transporter → Arena → Core Zone / Elevator → Celestial Dome → Open Data Tunnel Exit`

1. **Stage 1 — Transporter Arrival (`SCIPIO` → Arena Drop-Off):**
   - Glowing cyan Fresnel **Transport Orb** (with pulsing core and orbiting data rings) materializes at the Surface Sector edge, expands to engulf the team with a cyan bloom surge and digital warp transition.
   - Inside `04_Arena`, the Transport Orb descends vertically from the ceiling landing ring to the Eye of X.A.N.A. floor (~2.2 s, smooth ease-out), bursts into cyan dissipation particles, drops players onto the floor, and blends camera back to player control.
   - After a 1.5 s beat, the `+Y` Arena exit gateway slides/retracts open with a cyan seam glow to reveal the Core Zone entrance.
2. **Stage 2 — Core Zone → Exit Elevator Ascent:**
   - Crossing the Arena `+Y` threshold starts `Sector5CoopManager.startMatch()`.
   - When `07_Elevator` is unlocked, stepping onto the platform and interacting locks players to the platform, ignites a cyan perimeter ring, pulses emissive light upward along the guide rails, smoothly accelerates up to `Z = 81.982 m`, and opens the recessed hull hatch onto `08_Celestial_Interface`.
3. **Stage 3 — Celestial Dome → Open Data Tunnel Exit:**
   - On the Celestial Interface terrace, host/players pick a destination Surface Sector (`Forest`, `Desert`, `Ice`, or `Mountain` mapped to `+X, -X, +Y, -Y` in `03_Data_Tunnels`).
   - A cyan-white ripple travels down the selected tunnel (~2.0 s), clearing its dense binary flux into a hollow travel conduit with an open circular energy iris at the socket collar.
   - Players launch down the tunnel on vehicles (or automated cinematic flight) with dynamic FOV widen (`60° → 85°`), speed streaks, and a cyan-white bloom flash at the exit loading the target Surface Sector.

### Inter-Sector Way Tower Travel (`WayTowerTravelSequence`)

- **Eligibility:** Strictly `towerType === "WAY_TOWER"` (teal `#00D4B4` smoke); always open; supports both **on-foot and vehicle** entry.
- **Destination Selector:** Triggered on the Way Tower's lower Eye of X.A.N.A. platform; lists the other 3 Surface Sectors (excluding current sector and Sector 5). In Co-Op, uses a team-gather / 3 s host countdown so the squad travels together.
- **3-Stage Show-Accurate Animation:**
  1. **The Dive (~1.5 s):** Player (and mounted vehicle) leaps/dives off the lower platform edge straight down into the glowing cyan-teal data abyss; camera tilts downward with speed-blur/bloom ramp as binary walls rush past.
  2. **Data Stream / Wire Transit (~2.5 s):** High-speed curved glowing data-stream tunnel (scrolling binary strips, cyan-teal wire veins, rushing light streaks, FOV `60° → 85°`, gentle camera banking) while the target Surface Sector loads in the background.
  3. **Destination Way Tower Emergence (~1.8 s):** Cyan-white bloom flash as loading completes; player/vehicle shoots upward out of the destination Way Tower's lower data shaft, lands smoothly on its lower Eye of X.A.N.A. platform, and blends back to player control facing the open teal doorway.
- **State Persistence:** Preserves character, HP, vehicle state, and Free-Roam vs. active mission state across sector transitions.

## 4. Game-Over & Ending Cinematics (`GameEndingCinematic`)

### Surface Sector Victory — *Code: Lyoko* (Tower Deactivation)

- **Trigger:** Aelita enters `Code Lyoko` at the active tower's terminal.
- **Animation:**
  - Bright cyan-white shockwave ripples outward from the tower's upper platform (~2.5 s).
  - Tower emissive aura, glowing seams, and rising smoke transition smoothly from **X.A.N.A. Red (`#FF2A3C`)** to **calm Lyoko Blue (`#2B8CFF` / `#38B6FF`)**.
  - All remaining monsters freeze briefly, then detonate in rapid staggered bursts (0.15–0.3 s apart) of glowing digital shards, expanding ring particles, and bloom flashes.
- **Post-Win Choice Overlay (Co-Op synced):**
  - **Keep Exploring (Free-Roam):** Dismisses overlay, unlocks movement/vehicles, pauses enemy spawns and timers, and keeps Way Towers and Sector 5 travel active.
  - **Rematch:** Cleanly resets the sector, tower state, enemies, and mission state for a new round.

### Surface Sector Defeat — *Code: X.A.N.A.* (Way Tower Deletion & Sector Destruction)

- **Trigger:** Possessed Aelita enters `Code XANA` at a Surface Sector's Way Tower.
- **3-Phase Animation:**
  1. **Phase 1 — Way Tower Devirtualization (~2.5 s):** Exterior camera frames the Way Tower as its aura flares violent crimson (`#FF1E2D`); vertical dissolve/pixel-strip disintegration erases the tower from bottom to top until it vanishes completely.
  2. **Phase 2 — Sector Deletion Wave (~4.0 s):** An expanding radial wave sweeps outward from the vanished Way Tower across the entire Surface Sector; terrain plateaus, bridges, and props flash bright wireframe/cyan-red edges, then shatter/dissolve and vanish piece-by-piece.
  3. **Phase 3 — Fall Into the Digital Sea (~2.5 s):** Ground colliders disable beneath the players as terrain disappears; players plummet toward the glowing cyan Digital Sea with a tilted camera, wind/speed streaks, and bloom surge before transitioning to Game Over (`Rematch` / `Return to Lobby`).
- **Non-Destructive Reset:** Clicking **Rematch** restores all dissolved terrain meshes, colliders, and the Way Tower from cached scene state.

### Sector 5 Victory & Defeat Cinematics (Core Defense & Key Run)

- **Victory (both modes):** Rapid staggered digital-shard detonation of all remaining monsters + mode-specific victory pulse (**Core Defense:** Core shields stabilize in a bright cyan-white shockwave; **Key Run:** Celestial Interface emits a cyan data-pulse across the dome) → Victory overlay with **Keep Exploring (Free-Roam)** and **Rematch**.
- **Defeat — Core Defense (*"Final Round"* style):** Camera focuses on the Core of Lyoko as it destabilizes, flashes crimson-white, and shatters in a massive shockwave; Carthage's cyan lights cut to dark/crimson emergency blackout and the chamber begins dissolving into the Digital Sea → Game Over.
- **Defeat — Key Run Timer Expired (*Labyrinth Collapse*):** Crimson alarm lighting flashes across the Core Zone as surrounding kinetic blocks slam rapidly inward to crush/devirtualize trapped players in a red digital burst → Game Over.
- **Defeat — Key Run Aelita Drained / Team Wipe (*"The Key"* style):** Harsh pink-red drain burst on Aelita as the Scyphozoa finishes, followed by Carthage's blue lighting dimming and powering off into darkness → Game Over.

## 5. Tower System Rules, Terminal UI & Bug Fixes

### Tower Classification & Smoke Colors

- **Immutable `towerType`:** Every tower stores a permanent type (`"TOWER"` vs. `"WAY_TOWER"`). Deactivating an activated regular tower with `Code Lyoko` **must keep it classified as `"Tower"`** (fixing the bug where deactivated towers were mislabeled as `"Way Tower"`).
- **Canonical Tower Count:** Sector 5 has **1 tower** in original Seasons 1–4 canon (expanding up to 3 in *Code Lyoko: Evolution*); each Surface Sector has 20 normal towers + 1 Way Tower.

| Tower State / Type | Smoke & Aura Color | Hex Reference | Notes |
| :--- | :--- | :--- | :--- |
| **Deactivated / Inactive Normal Tower** | **Blue** | `#2B8CFF` | Standard state after `Code Lyoko` or when idle. |
| **Way Tower** (`WAY_TOWER`) | **Teal** | `#00D4B4` | Distinct cyan-teal smoke; always open for inter-sector travel. |
| **X.A.N.A.-Activated Tower** | **Red** | `#FF2A3C` | Active threat state; turns Blue upon deactivation. |

### Show-Accurate Tower Terminal UI

Every Tower terminal screen follows this exact sequence:

1. **Idle / Default State:** Displays **only the Eye of X.A.N.A. emblem** centered on the screen (no extra text or UI clutter).
2. **On Aelita Access:** Typewriter animation prints `Hi Aelita`.
3. **On `Code Lyoko` Entry:** Screen clears and types two **center-aligned** lines:

```text
Code
Lyoko
```

4. **On Possessed Aelita `Code XANA` Entry:** Screen clears and types two **center-aligned** lines (with a red accent):

```text
Code
XANA
```

### Celestial Interface Bug Fix

- Decouple `08_Celestial_Interface` (and its terminal mesh/proximity trigger) completely from the Tower / Way Tower registry, raycast parser, and smoke manager.
- It must be recognized strictly as the **Celestial Interface** (triggering only Interface download/extraction logic—never Tower terminal UI, Tower smoke, or Tower deactivation).

## 6. Multiplayer Co-Op Sync & Verification Hooks

### Host-Authoritative Co-Op State Sync

- **Mission State:** Host rolls `scenario` once on Sector 5 load and broadcasts `scenario`, `phase`, `status`, `timerSeconds`, `wave`, `coreLayers`, `downloadProgress`, and `aelitaDrain`.
- **Travel Sequences:** Host broadcasts `TRANSPORTER_IN`, `ARENA_GATE_OPEN`, `ELEVATOR_ASCENT`, `TUNNEL_OPENING`, `TUNNEL_EXIT`, and Way Tower states (`WAY_TOWER_SELECT`, `WAY_TOWER_DROP`, `WAY_TOWER_STREAM`, `WAY_TOWER_ARRIVE`, plus `targetSector`).
- **Endings & Resets:** Host broadcasts `ENDING_CODE_LYOKO`, `ENDING_CODE_XANA`, Sector 5 win/loss triggers, `FREE_ROAM`, and `REMATCH`.

### Dev & Testing Triggers

| Hook / Parameter | Purpose |
| :--- | :--- |
| `?sector5Scenario=CORE_DEFENSE` / `KEY_RUN` | Deterministically force either Sector 5 Co-Op mission mode. |
| `window.playSector5Stage('TRANSPORTER' \| 'ELEVATOR' \| 'TUNNEL')` | Preview each stage of the Sector 5 travel loop individually. |
| `window.playWayTowerTravel('FOREST' \| 'DESERT' \| 'ICE' \| 'MOUNTAIN')` | Preview the 3-stage Way Tower inter-sector dive, data stream, and arrival. |
| `window.playEnding('CODE_LYOKO' \| 'CODE_XANA')` | Preview the Surface Sector victory and Way Tower deletion cinematics on demand. |
