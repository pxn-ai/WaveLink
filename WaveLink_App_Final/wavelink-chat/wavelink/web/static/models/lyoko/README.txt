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
Rebuild them from the app root with tools/build_lyoko_worlds.py.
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

WaveLink created the bundled Hornet and the playable Carthage sector,
including its arena, labyrinth, access galleries, core and interface balcony.

tower-sites.json holds the surveyed co-op tower sites and arrival layouts for
each sector. The four surface sectors use distant, randomized tower pairs
surveyed against the actual collision data. Ranking uses the shorter of the
two directed tower-to-tower routes (walking and existing forward transfer
rings, never a flight shortcut). A ring action contributes four walking-
equivalent units; route figures are modeled costs, not physical distance or
measured time. Both directions and safe initial foot routes to both objectives
must exist. Carthage's layouts are preserved by default.

From the app root:
  node tools/build_lyoko_tower_sites.cjs
  node tests/lyoko-tower-layouts.cjs

The host synchronizes the layout index, not the coordinates. Update the survey
data on all stations together and start a new room after upgrading; do not
resume an old room with changed layout indices.
