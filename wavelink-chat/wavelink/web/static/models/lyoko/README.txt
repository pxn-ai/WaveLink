Code Lyoko 3D Custom Models (Hybrid GLB Override Directory)
============================================================

Drop optional binary glTF (.glb) models into this folder to override the
built-in procedural cel-shaded Three.js rigs at runtime without restarting
the server or changing any code. All assets stay 100% local and offline.

Supported filenames:
  Playable Lyoko Warriors:
    odd.glb
    aelita.glb
    yumi.glb
    ulrich.glb
    william.glb

  X.A.N.A. Monsters:
    kankrelat.glb
    blok.glb
    hornet.glb
    megatank.glb
    krab.glb
    tarantula.glb
    creeper.glb
    manta.glb

  Vehicles shipped as GLBs:
    overboard.glb
    black-manta.glb

Conventions:
  - Right-handed Y-up coordinate space, facing +Z.
  - The game auto-scales imported characters to 1.80 m height and centers X/Z
    with feet resting at Y = 0, and enables shadow casting on meshes.
  - Optional animation clips matching "idle", "run"/"walk", "jump", or
    "attack" will be driven automatically via THREE.AnimationMixer.
  - If a .glb file is absent, the game seamlessly uses its procedural
    cel-shaded 3D character or monster rig with zero 404 console errors.


Bundled artwork
---------------

The five warrior GLBs use the suits, heads and textures from “Code Lyoko
Warriors Season 4” by jackzerobear159. WaveLink separated the characters,
reduced the meshes and textures, rigged each character and added idle, run,
jump and attack clips. Yumi's fans, Ulrich's sabers and William's sword
are attached to their hand bones. The game draws Aelita's wings.
https://sketchfab.com/3d-models/code-lyoko-warriors-season-4-cbcf304e9ff94fe2b0b128e829dec30a

The four exterior sectors use the complete original scenes by jackzerobear159.
The *-map.glb files retain the supplied meshes, materials and relative placements.
The companion .terrain files contain walkable surfaces, walls and gameplay sites.
Rebuild them from the app root with tools/games/lyoko/build_lyoko_worlds.py.
Desert Sector: https://sketchfab.com/3d-models/desert-sector-1917dff789244f23b342367d0d8fe1fc
Forest Sector: https://sketchfab.com/3d-models/forest-sector-30861d3a9dbf49f1b2709c0ca9d6d783
Ice Sector WIP: https://sketchfab.com/3d-models/ice-sector-wip-69135297397e4bc49c78a91faf564a12
Lyoko Mountain Sector: https://sketchfab.com/3d-models/lyoko-mountain-sector-5d8f7862ef6e450f8b2a800624e2a287

The active tower in all five sectors uses “Code Lyoko - Tower” by Nicolas
Claisse (DeMente). The runtime model preserves its column, cap and roots.
WaveLink removed the sample ground plane and graded the shaft and root textures.
https://sketchfab.com/3d-models/code-lyoko-tower-45d5311611d44ac4a3c3d106f16640ca

Kankrelat by lolo_ivens. WaveLink aligned the model and animated the legs.
https://sketchfab.com/3d-models/kankrelat-aedb0e997f3649fe85babbccfeba1ce7

Blok by AJ-05. WaveLink separated the four legs and the rotating turret.
https://sketchfab.com/3d-models/blok-84607458b0a444da8817c2c47de2d735

“Code Lyoko Quest for Infinity (Megatank)” by jackzerobear159. WaveLink
separated the core and two shell halves and animates the opening and roll.
https://sketchfab.com/3d-models/code-lyoko-quest-for-infinity-megatank-0ec9bbeb0e884c3ca112fad4c8397289

Manta by lolo_ivens. WaveLink darkens the material for William's Black Manta
and animates the wingtips of the supplied mesh.
https://sketchfab.com/3d-models/manta-080040b1b7fc4152853f20ed162d13cb

The Krab and Creeper were supplied by jackzerobear159. WaveLink articulated
the Krab legs and added Creeper tail and claw movement.
https://sketchfab.com/3d-models/code-lyoko-quest-for-infinity-krab-111f0c636214444aa886323fff50d660
https://sketchfab.com/3d-models/creeper-68994b52b33a4064a796f39d94de2860

Tarantula by lolo_ivens. WaveLink separated the foreleg cannons and hind legs.
The blue Manta uses a separate wing deformation from William's mount.
https://sketchfab.com/3d-models/tarantula-91d1b09f0728451bab846e9dc066a8e4

Scyphozoa by lolo_ivens. The mesh, materials and skeleton are unchanged; WaveLink
scales it to four-unit tentacles and drives the supplied bones at runtime (hover,
tentacle waves and the capture IK).
https://sketchfab.com/3d-models/scyphozoa-368307dc1add438990516f0747096c8b

Overboard by jackzerobear159. The game normalizes the deck to riding scale.
The Overbike and Overwing are WaveLink meshes based on the supplied stills.
https://sketchfab.com/3d-models/overboard-ebe7ed6951844ebeaefcc27a4b9abba5

The supplied models listed above identify CC BY 4.0 in their metadata.
https://creativecommons.org/licenses/by/4.0/

Code Lyoko Tower Inside by Turbow5. The supplied metadata identifies the
Sketchfab Standard License. WaveLink adds data displays, decks, lift and terminal.
https://sketchfab.com/3d-models/code-lyoko-tower-inside-770d0620ca09407d9034d1feb9350c9a
https://sketchfab.com/licenses

WaveLink created the bundled Hornet and the original procedural Carthage
sector, including its arena, labyrinth, access galleries, core and interface
balcony.

Sector 5 (Carthage)
-------------------

Open Code Lyoko in Game Picker and play solo or send invitations. Select
Sector 5. Tour Carthage · 20s plays the camera path from the
Blender fly-through. The viewpoint menu holds any of the seven showcase
cameras while the scene continues to animate. Skip, Close or Escape returns
to setup. A match starts in the Arena.

Use F or the touch action on the left Arena ring for the Core balcony and
the right ring for the hangar. A cyan scan lifts the warrior, transfers them
at its peak and settles them on the matching ring. Use it again to return.

Follow the stairs beyond the gateway. Cross the retracting bridge when its
slabs line up. Moving walls and bridge edges deal 20 damage on impact.
Descending presses deal 30. A one-second cooldown prevents double hits
from a pair of traps. Walking on the bridge surface is safe.

Sector 5 Co-op missions
-----------------------

The host draws one of two missions with equal probability per new match.
Reloading a running match restores its objectives. To force a scenario, add
one of the query strings below to the host's WaveLink URL before starting
Co-op in Sector 5. Use & instead of ? if the URL already has a query.

?sector5Scenario=CORE_DEFENSE  (Final Round)

The traps park immediately. Use the left Arena ring to reach the balcony.
Defeat the Creepers, then Creepers and Mantas, then Possessed William and
his supporting wave. The outer shield has 1000 HP, the inner shield 1000
and the Core 500. Lose the Core or all human warriors and the mission ends.

?sector5Scenario=KEY_RUN  (The Key)

The first warrior leaving the Arena starts the 2:30 countdown. Climb to
the middle bridge and follow the right-hand branch to the Key Room. Use
F or the touch action at the raised pupil before the time runs out. The
alarm turns cyan, the timer stops and the moving blocks settle in place.

Use the upper walkway's elevator to reach the terrace. Bring Aelita to
the hologram and hold F or the touch action near her for 15 seconds in
total. The Creepers attack while the Scyphozoa tries to grab Aelita.
Hit the Scyphozoa to interrupt it. The download pauses during capture.
Twelve seconds of cumulative drain, a timeout or a team wipe ends the run.
An AI escort fills in when no player controls Aelita. The terrace ring
calls the elevator back for the descent.

Sector 5 Co-op travel
---------------------

Start in Sector 5 or walk to a ledge in a surface sector. Press F or the
touch action when SCIPIO appears. Step away from transfer rings to see
the ledge prompt. The host moves the team together in the current room.
The Transport Orb drops the team in the Arena. The gateway starts opening
1.5 seconds after touchdown. Crossing the gateway or using the Core
transfer starts the objective.

In The Key, press the pupil first. In Final Round, secure the Core and
return to the Arena. Climb to the upper walkway and stand on the elevator.
Press F to bring the team up or wait half a second with everyone aboard.
On the terrace, hold F at the hologram to download. Move away from it
and press F to extract early, leaving any unfinished objective behind.
After victory the host can also choose End mission in the exit menu.

Choose a tunnel by tapping it or pressing 1 (Forest, +X), 2 (Desert, -X),
3 (Ice, +Y) or 4 (Mountain, -Y). The first valid choice accepted by the
host moves the team to the selected sector's aerial spawn. The roster
and scores carry over. The new sector starts a fresh objective.

In a running match, the host can preview individual stages in the console.
The tunnel shortcut changes maps and uses zero-based destination IDs.

  window.playSector5Stage("TRANSPORTER")
  window.playSector5Stage("ELEVATOR")
  window.playSector5Stage("TUNNEL", 0)

Run node tests/games/lyoko/lyoko-carthage.cjs from the app root. For a rendered
test with Playwright and Chromium use the project's Python environment.

  PYTHONPATH=. CARTHAGE_SCENARIO=TRAVEL python3 tests/browser/lyoko/lyoko-carthage-browser.py

In both missions the host sends objective state through the existing
monster snapshots. The tower remains a landmark. The exported GLBs have
no animation clips. The Trap 01 through Trap 14 parts in zone.glb use
the 120 Blender samples in scene.json for rendering and collision.

The carthage/ directory contains eight material-batched GLBs, a dome panorama,
the original data masks, an AgX display lookup, camera samples, room lights,
deck outlines, trap curves and a pre-bevel collision mesh. Game coordinates
are Blender (X, Z, -Y) in metres. The runtime uses continuous stair ramps,
solid deck undersides, a spherical Core shield, and synchronized moving
colliders for the traps and lift. The tower uses the standard tower-outside
model and tower-solid collision, with their roots fitted to the landing.
The original five-second cycle is shared by the traps, their collision boxes,
the tunnel and terminal UVs, and the Core and docking-pad effects.

To regenerate, put carthage_sector5_final.blend and
carthage_sector5_flythrough.blend in assets/games/lyoko/blender/source/ and run Blender 5.3.1 from the app root.

  blender --background --factory-startup --disable-autoexec --python-exit-code 4 --python tools/games/lyoko/export_carthage.py

The exporter rewrites assets/games/lyoko/blender/exports/carthage_sector5_game.blend and carthage/ only.
Use node tests/games/lyoko/lyoko-carthage.cjs for physics and navigation. With the
WaveLink test environment and Playwright installed, run the following
command to check WebGL views, five-second effects and a simulated match.

  PYTHONPATH=. python3 tests/browser/lyoko/lyoko-carthage-browser.py

Set CARTHAGE_SCENARIO=CORE_DEFENSE or CARTHAGE_SCENARIO=KEY_RUN on that
command to run the corresponding scripted objective and HUD check.
CARTHAGE_PREVIEWS selects the screenshot directory. LYOKO_CHROME can
specify the local Chromium executable. The game itself needs neither
Blender nor Playwright.

Use the same assets and game version on all stations in a room. If a model
cannot be loaded, the client falls back to the earlier procedural map.
Use ?carthage=legacy on all clients when testing that map. The legacy
tower survey applies only to that fallback in Sector 5.

Tower survey
------------

tower-sites.json holds the surveyed co-op tower sites and arrival layouts for
each sector. The four surface sectors use distant, randomized tower pairs
surveyed against the actual collision data. Ranking uses the shorter of the
two directed tower-to-tower routes (walking and existing forward transfer
rings, never a flight shortcut). A ring action contributes four walking-
equivalent units; route figures are modeled costs, not physical distance or
measured time. Both directions and safe initial foot routes to both objectives
must exist. Carthage's layouts are preserved by default.

From the app root:
  node tools/games/lyoko/build_lyoko_tower_sites.cjs
  node tests/games/lyoko/lyoko-tower-layouts.cjs

The host synchronizes the layout index, not the coordinates. Update the survey
data on all stations together and start a new room after upgrading; do not
resume an old room with changed layout indices.
