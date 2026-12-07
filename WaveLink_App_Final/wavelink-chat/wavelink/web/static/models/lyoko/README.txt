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

Conventions:
  - Right-handed Y-up coordinate space, facing +Z or auto-normalized on load.
  - The game auto-scales imported characters to ~1.75 m height and centers X/Z
    with feet resting at Y = 0, and enables shadow casting on meshes.
  - Optional animation clips matching "idle", "run"/"walk", "jump", or
    "attack" will be driven automatically via THREE.AnimationMixer.
  - If a .glb file is absent, the game seamlessly uses its procedural
    cel-shaded 3D character or monster rig with zero 404 console errors.
