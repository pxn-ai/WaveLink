Code Lyoko 3D Custom Models (Hybrid GLB Override Directory)
============================================================

Drop optional binary glTF (.glb) models into this folder to override the
built-in procedural cel-shaded Three.js rigs and sector vistas at runtime
without restarting the server. All assets stay 100% local and offline.

Supported filenames & auto-detected aliases:
  Playable Lyoko Warriors:
    odd.glb        (or code_lyoko_odd_3d_model.glb)
    aelita.glb     (or code_lyoko_aelita_model.glb)
    yumi.glb       (or code_lyoko_yumi_3d_model.glb)
    ulrich.glb     (or code_lyoko_ulrich_model.glb)
    william.glb

  X.A.N.A. Monsters:
    kankrelat.glb
    blok.glb
    krab.glb       (or code_lyoko_quest_for_infinity_krab.glb)
    creeper.glb
    hornet.glb
    megatank.glb   (or megatank__open.glb)

  Vehicles, Way Tower & Sector Vistas:
    overboard.glb
    overbike.glb
    overwing.glb
    tower.glb           (or code_lyoko_-_tower.glb)
    forest_sector.glb
    desert_sector.glb
    ice_sector.glb      (or ice_sector_wip.glb)
    mountain_sector.glb (or lyoko_mountain_sector.glb)
    carthage_sector.glb

Conventions & Features:
  - Supports standard glTF 2.0 PBR, KHR_materials_unlit, KHR_materials_specular,
    KHR_materials_emissive_strength, and legacy KHR_materials_pbrSpecularGlossiness.
  - Parsed Three.js templates are cached in memory and cloned per spawn for
    instant wave / multiplayer instantiation.
  - Both rigged (THREE.AnimationMixer) and static .glb meshes are supported;
    static meshes automatically receive procedural locomotion, jump, attack,
    and hoverboard banking animations plus ability/vehicle VFX sockets.
