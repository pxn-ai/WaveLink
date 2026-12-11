# WaveLink — Code Lyoko Co-op Mode: Complete Gameplay, Visual and Architectural Overhaul

Act as a senior game developer, multiplayer network engineer, Three.js graphics engineer, 3D animation specialist, gameplay designer and software quality assurance engineer.

Your task is to thoroughly upgrade the existing **Code Lyoko game inside the WaveLink Game Center**, focusing on the X.A.N.A. Co-op mode and implementing the gameplay and visual design specified in this brief.

Do not merely produce a plan, recommendations, mockups or isolated code snippets. Implement the modifications directly in the existing project, integrate them with the current architecture, test them, and resolve discovered issues.

**Self-contained, offline visual specification:** This prompt is the complete written art-direction and implementation brief. Do not browse the internet, consult online resources, follow external links, or make implementation or acceptance contingent on obtaining external assets. Use the existing local project assets, models and tools. All visual descriptions, proposed dimensions, poses, materials, animation timing and acceptance criteria needed to implement this work are provided in this document. Where an existing local asset is unavailable, report the blocker and, where feasible, create a compatible replacement from the written specification. Preserve existing local attribution and licensing information. Distinguish proposed visual dimensions, timings and design choices from measured or tested project values.

# 1. Project inspection and implementation principles

Before modifying anything:

- Inspect the current working directory, Git branch, uncommitted changes, project documents, source code, models, textures, animations and network protocol.
- Treat the actual current working tree as the source of truth rather than outdated documentation or previous conversation summaries.
- Preserve my existing modifications.
- Understand how the game handles player seats, warrior entities, monster entities, AI Aelita, corruption, towers, respawning, combat, spectators and radio synchronization.
- Inspect the existing 3D assets and reuse them wherever appropriate.
- Ensure Git LFS assets are properly hydrated before inspecting or modifying them.

Pay particular attention to:

- `lyoko.js`
- `lyoko-mission.js`
- `lyoko-world.js`
- `lyoko-encounters.js`
- `lyoko-vehicles.js`
- `games.css`
- `build_lyoko_worlds.py`
- `build_lyoko_encounter_models.py`
- `test_lyoko.py`
- The Game Center UI.
- The Lyoko network protocol, packet codecs and radio synchronization mechanisms.
- All relevant GLB models and source assets.

Do not introduce unnecessary architectural complexity, but do not use fragile shortcuts when proper architectural changes are required.

# 2. Scyphozoa visual accuracy

Thoroughly inspect the existing Scyphozoa model and compare it against the complete written visual targets below, using the restrained, stylized 3D visual language described in this brief. The supplied text and existing local assets are sufficient for implementation.

Inspect and correct the following:

- Overall physical size relative to Lyoko Warriors.
- Central body dimensions and proportions.
- Dome shape, transparency, coloration and internal structures.
- Body geometry and coloration.
- Facial armor and XANA symbol.
- Number of tentacles.
- Individual tentacle lengths, thicknesses and shapes.
- Tentacle attachment positions.
- Tentacle articulation and flexibility.
- Materials, textures, transparency, lighting and shadows.
- Floating height and movement.
- Overall silhouette from multiple viewing angles.

The existing implementation normalizes the Scyphozoa model to a bounding height of approximately 5.1 game units. Do not assume this is accurate.

Measure the actual GLB geometry, including its tentacles, and compare its proportions with warriors normalized to 1.8 game units.

Use eight long tentacles with an initial target centerline length of approximately 4 game units each, independently adjustable to preserve proportions and reach. This is a proposed art-direction scale, not a measured project value. Do not interpret the creature’s total deployed span as its vertical height.

If the existing model is inaccurate, modify or rebuild the necessary geometry, materials, rigging and textures.

Preserve asset attribution and licensing requirements.

## 2.0.1 Self-contained Scyphozoa visual design sheet

The desired creature is an enormous, sinister, floating jellyfish-like digital organism, with an upper translucent dome, a compact tapered central body and eight extraordinarily long, supple tentacles. The silhouette should read immediately as Scyphozoa: a bulbous head floating well above the warriors, with a curtain of elongated, semi-transparent tendrils that can spread far beyond its body. It must not resemble a squat octopus, a spider, a robot with rigid legs, or a conventional jellyfish with a flat umbrella-shaped bell.

| Component | Written visual specification |
|---|---|
| Upper dome | Broad rounded, almost hemispherical cap, slightly elongated vertically, with a smooth curved crown and a clear rim. Glass-like smoky pale cyan/green translucency, gentle highlights, visibly darker edges, and restrained internal glow; not opaque metal or a bright neon sphere. |
| Interior | A visible pinkish-purple, organic brain-like core made of rounded lobes and subtle darker convolutions inside the dome. Leave clear separation between inner core and outer shell. No gore, exposed realistic tissue or excessive surface noise. |
| Central body | Compact, tapered, pointed or pear/cone-like dark burgundy-magenta body extending below the dome, with darker shading and restrained broad stylized panels. Avoid making the body disproportionately long compared with the tentacles. |
| Facial armor | Distinct muted olive/green vertical armor or faceplate on the front, integrated into the central body rather than floating separately. Taper it toward the bottom. Use darker green borders or recesses to establish readable shape and depth. |
| XANA eye | Place a dark concentric-circle eye emblem centered on the faceplate, with a central pupil and short radial spoke/tick extensions. Keep it clearly distinguishable from an ordinary iris, circle or bullseye. Use a decal, texture or close-fitting geometry, not a floating logo. |
| Tentacle roots | Eight distinct roots distributed around the lower dome/body junction, with believable organic connections and uninterrupted transitions into each appendage. Do not bunch all eight into one central rod. |
| Tentacle shape | Each is a long, narrow, gently tapering tubular appendage with a rounded slender tip; flowing S-curves and uneven droop, never hard-edged mechanical cylinders or short stiff claws. Tentacles should retain their long silhouette even when partially coiled. |
| Tentacle materials | Translucent desaturated cyan/blue-green or pale gray-green, with a faint luminous inner strand and soft edge highlights. Use understated contrast, not solid neon cables. At active tips, use a small controlled glow, stronger during code transfer only. |
| Surface style | Clean low-to-medium-complexity shapes, broad shading, muted colors, modest specular highlights, no photorealistic skin, excessive bloom, dense procedural noise or metallic sci-fi embellishments. |

### Provisional model dimensions and palette (proposed implementation targets)

Use the 1.8-unit warrior height as the scale reference. As a starting point, set the dome's widest diameter to approximately 1.8–2.4 units, dome height to 1.1–1.5 units, and complete central body height (dome plus tapered portion, excluding dangling appendages) to roughly 2.2–2.8 units. Set each tentacle's centerline length to approximately 4.0 units (2.22 warrior heights), with a root diameter of roughly 0.08–0.14 units tapering to 0.025–0.05 at the tip. A relaxed pose may span roughly 5–6.5 units vertically; the actual bounding box depends on the pose. The tentacle length and attachment geometry are more important than forcing a single overall height. Make these values configurable and document the measured final results. Maintain a visibly large creature with enough reach to suspend an adult-sized warrior without increasing the entire model arbitrarily.

Suggested starting color values in sRGB: dome `#A9D1D1` with variable translucent alpha (approximately 0.25–0.45); interior `#9B568D` with darker purple recesses; central body `#74304E` with shadow `#411C36`; armor `#6D8961` with dark green `#314733`; tentacles `#9EC8C8` with a restrained light core `#C8E7E5`. These are proposed art-direction values. Adjust to the existing game's lighting and textures so the creature remains readable in all five sectors. The translucent dome must show its core clearly while retaining its own silhouette. Use independent materials for the body, armor, core, dome, tentacles and transient transfer glow.

### Pose and scale checks

In the default hover pose, the body stays above the warrior's head level and the tentacles trail below and behind it, with some curling loosely and others extending nearly to full length. The creature's lower appendages should extend substantially farther than the body height; when spread, the total lateral reach should be clearly greater than the diameter of the dome. During capture, maintain the body above and slightly behind the victim rather than aligning its lowest bounding point with the victim's torso. Use a body-centered gameplay origin, not the model's lowest tentacle tip.

Validate the design entirely using local GLB measurements, generated renders and gameplay captures from front, side, rear, top and three-quarter views. Record whether a dimension is a measured project value or a proposed design parameter. Record any differences between the implemented asset and the written design targets.

## 2.0.2 Long tentacles and physically correct scale — mandatory asset work

The tentacles must be a defining feature of the creature, not short decorative appendages underneath a large floating head. Rebuild the rig or the mesh if necessary; merely increasing the entire GLB scale is not a sufficient fix.

- Start with eight individually identifiable, elongated, tapering tentacles. With a nominal 1.8-unit warrior, a 4-unit tentacle is approximately 2.22 warrior heights. Use this as the provisional scale target and validate against the written geometry, silhouette and physical reach requirements above. Do not force an arbitrary total bounding height.
- Measure each tentacle along its centerline from its attachment root to its tip, not by its vertical projection or root-to-tip straight-line distance. Record all eight lengths in world units and as ratios to warrior height. Record dome width, body height excluding tentacles, resting overall bounding box, deployed reach, and attack-pose bounding box separately.
- Keep the recognizable dome/body proportions. Scale appendages independently from the central body as needed. Replace a single whole-model height normalization with a measured asset transform and documented runtime scale where that normalization makes the tentacles too short.
- Preserve the translucent pale/blue-green appendages, subtle taper and smooth, organic curves; use the written palette and opacity targets in Section 2.0.1. Avoid solid ropes, short stubby legs, excessively thick cables, mechanical pincers or exaggerated neon outlines unless specifically required by this written design.
- Preserve the translucent dome, readable internal brain-like structure, tapered darker core, green/olive facial details and accurately oriented Eye of XANA. Confirm readability and placement in local renders; treat this palette as a configurable implementation starting point.
- Maintain visible separation between eight roots and enough individual articulation for the tentacles to trail, sweep, coil and straighten naturally. As a proposed implementation, use 8–12 controllable segments per tentacle (or equivalent smooth spline resolution), smooth skinning, consistent taper, bend limits and independently controlled tips. Increase resolution only if required by visible quality.
- Keep effective reach physically plausible. During a grab, the selected tentacles must actually reach and wrap the warrior without infinite stretching, detaching from the body, shrinking, or snapping into place. Preserve approximate arc length throughout the movement; allow only a small configurable stretch tolerance (e.g., 5–10%) if needed to avoid numerical artifacts.
- Use measured bounding volumes and stable anchors for the body, tentacle roots, and tips. Define a dedicated body/pursuit origin, render origin and rescue hitbox rather than assuming the lowest point of the combined GLB is its center. The old 5.1-unit total-height normalization and 1.15-unit actor-origin trigger must not dictate the new geometry.
- Validate transparency sorting, depth writes, skinning bounds, shadows, material color space, near-plane clipping and occlusion. Do not let the dome conceal its internal features or transparent appendages disappear when they overlap.

Deliver an asset-measurement table with before/after values and a front, side, top and three-quarter scale comparison beside Aelita and William. If Git LFS prevents access to the actual binary, report the blocker and recover the real asset before claiming a verified visual fix.

## 2.1 Scyphozoa movement

Implement realistic and visually convincing movement, including:

- Smooth hovering.
- Organic, asynchronous tentacle movement.
- Natural acceleration and deceleration.
- Smooth orientation towards its intended victim.
- Approaching from behind or above.
- Obstacle avoidance.
- Tentacles reacting naturally to movement and changes in direction.
- Appropriate retreat animations.

Avoid rigid tentacles, excessively repetitive oscillations, unnatural rotations and obvious model clipping.

### 2.1.1 Animation and locomotion details

Replace simple single-axis oscillation with layered motion: a low-frequency hover, small body banking, trailing tentacle waves and tip follow-through. Use independent phase offsets and damped spring or constrained spline motion. Give the long tentacles inertia when the body turns or stops; maintain continuity from stalking to attack, release and retreat.

Separate the phases of free swimming and active capture. Blend rather than reset poses. Keep the body suspended sufficiently high for the tentacles to hang without dragging through terrain. In narrow Carthage corridors, use clearance-aware routes and controlled tentacle folding rather than reducing the model scale or clipping through walls. Retain the recognizable floating, deliberate monster movement rather than converting it into a rapidly lunging melee enemy.

## 2.2 Capture animation

Replace the existing simplistic capture animation with a visually convincing Scyphozoa attack.

The capture sequence should include:

1. Scyphozoa approaching the target.
2. Tentacles extending towards the warrior.
3. Tentacles physically wrapping around and restraining the warrior.
4. The warrior being lifted or suspended in a restrained pose with the torso supported, limbs held and head accessible to the tentacles.
5. Appropriate tentacles connecting to the warrior's head.
6. Visible energy or code-transfer effects during corruption.
7. Completion or interruption of the corruption process.
8. Tentacles releasing the warrior.
9. Scyphozoa retreating.

Use inverse kinematics, skeletal animation, dynamic spline geometry or another suitable technique to make the tentacles accurately reach the victim's body.

Tentacle attachment points must follow the warrior's animated skeleton rather than relying exclusively on static world coordinates.

Ensure the capture animation works with every playable warrior, including AI Aelita.

Prevent excessive intersections between tentacles, the warrior's body, the Scyphozoa and nearby terrain.

Use actual tentacle reach and appropriate collision geometry when determining capture proximity.

Retain the existing 3.5-second corruption duration unless testing reveals a compelling gameplay reason to adjust it. Keep this duration configurable.

### 2.2.1 Detailed capture choreography — mandatory written sequence

The following is the complete proposed game animation blueprint. The staging uses a suspended-victim pose and direct head contact; specific tentacle assignments and timings are configurable implementation choices. Implement the sequence directly from the following specifications.

**Tentacle roles:** Assign two tentacles to wrap around the waist/lower torso from opposite directions, two to stabilize the upper torso and arms, two to support the hips or upper legs if needed, and two dedicated slender contact tips to the left and right sides of the head near the temples or upper hairline. These roles can adapt to the victim's pose and body shape; spare tentacles should hang or curl naturally. Keep the actual routes outside the body and do not cover the victim's face with a mass of cables. Head contact should appear as gentle attachment against the surface, not penetration. The tentacles remain visibly attached to the creature throughout.

**Victim pose:** Suspend the warrior upright or slightly tilted backward, with the torso elevated, legs hanging or gently bent, feet clear of the ground, shoulders drawn inward and arms constrained against the sides or partly bent by the wraps. Use a short reflexive struggle followed by a subdued, helpless pose; the head may tilt slightly but should remain visible. Aelita's wings retract and her pink outfit stays normal until corruption is confirmed. Use the same overall choreography for Odd, Yumi, Ulrich and William with adjusted anchor positions for their anatomy, hair, tail and equipment. Avoid violent ragdoll motion.

**Suggested timing:** Approach and reach occur before the authoritative 3.5-second capture timer. During that timer, blend from restraint into suspension over the first 0.4–0.6 seconds, establish head contact within about 0.8 seconds, then show several soft cyan-to-violet data pulses flowing toward the head during the remainder. In the final 0.2–0.3 seconds increase the pulse slightly and then reveal the forehead mark at successful completion. On interruption, remove the transfer glow immediately and recoil/release over roughly 0.25–0.4 seconds; on completion, release and safely lower the victim over roughly 0.3–0.6 seconds. These visual transitions must not extend the gameplay rescue window or delay authoritative possession. Keep durations configurable.

| Stage | Required animation and behaviour |
|---|---|
| Stalk | Approach from above or behind, long tentacles trailing below/behind the creature. Provide a readable silhouette and subtle signature sound. Do not teleport into the victim. |
| Reach | Raise and extend several tentacles from their original attachment points toward the target. Aim the body at the victim with appropriate clearance. An attempted grab must remain visibly interruptible. |
| Restrain | Establish a broad wrap around the torso/waist, then secure limbs using other tentacles according to the anatomical anchor and tentacle-role specification above. Do not bind every body part arbitrarily. Maintain nonpenetrating contact and visibly remove the victim's ability to move or attack once the capture is confirmed. |
| Suspend | Smoothly lift the warrior clear of the ground. A proposed starting lift is 0.6–1.2 units above safe terrain, adjusted for head clearance and the written suspended-pose specification. Blend into a struggling, then immobilized pose, with bent or hanging legs, constrained arms and subtle head/body motion. Never leave an ordinary standing/run animation playing while the victim is held. |
| Connect | Route remaining dedicated tentacle tips toward the sides/top of the head, with visible surface contact against the temples or upper hairline. Use character-specific head anchor offsets and stable tip orientation; avoid stabbing through the mesh, eyes, hair or face. Keep spare tentacles naturally hanging or maintaining restraint. |
| Transfer | Show subtle luminous pulses travelling along the connected tentacles and a readable capture-progress indicator. The corruption pulse should flow toward the warrior, using restrained pale cyan/white pulses transitioning toward muted violet/magenta near the contact points. |
| Complete | At the host-confirmed corruption boundary, transition the facial marking and appearance, release restraints, lower/drop the warrior safely into an appropriate landing pose and activate possession AI. Do not trigger player replacement before corruption is confirmed. |
| Interrupted | On a valid rescue hit, stop transfer immediately, animate tentacle recoil/release, restore the loyal state and ensure the victim can regain control and land safely. Do not leave the victim frozen, marked as corrupted or stuck in the air. |
| Retreat | Withdraw tentacles smoothly and float away with continuous motion. Preserve the mission's configured return behaviour and regenerate/restage any damaged appendage visuals before the next capture. |

Use a single synchronized host-owned capture state machine with explicit phase start times, victim entity ID, approach direction, capture anchor and outcome. Keep the established corruption window at 3.5 seconds; animate approach/reach separately and start the countdown at actual confirmed restraint. Do not lengthen the gameplay window invisibly through animation or shorten it through premature effects. The exact visual phases within the window can be tuned.

### 2.2.2 Anatomical anchors and rig implementation

- Audit each warrior skeleton, bone names, head mesh, hair silhouette, equipment and local coordinate system. Provide per-character mappings for pelvis, torso, upper arms, wrists, knees/ankles and head contact anchors. Use safe fallback anchors if the imported rig lacks a bone, but report any asset limitations.
- Use the actual transformed bone positions to drive the tentacle endpoints. Ensure animation update order is correct: warrior capture pose and world transforms first, then tentacle solve and geometry update, then effects and rendering.
- Use constrained IK (e.g., FABRIK), spline-based curves with arc-length constraints, or equivalent geometry. Solve intermediate points with offsets around the body rather than straight paths penetrating the victim. Stabilize bend planes to avoid flips and jitter. Preserve tentacle root positions and distinguish wrapping segments from the tips making head contact.
- Make capture motion compatible with Aelita's wings, mounted warriors, weapons, shields, frozen states and falling states. Blend or retract abilities and dismount cleanly when capture starts. Avoid abrupt animation switches and floating/duplicated weapons.
- Keep victim positioning host-authoritative and physically valid. A captive cannot be lifted through a ceiling or dragged into the Digital Sea; if there is insufficient clearance, reposition to a nearby valid pose or fail the grab fairly. Use the same gameplay anchor across clients.
- Base the reach test on physically reachable tentacle geometry, obstruction checks and victim position, not overlap of arbitrary actor origins. Keep the actual body rescue hitbox aligned with its visual mesh during hovering. Provide a debug overlay of anchors, reach, collision volumes and tentacle lengths.
- Preserve the existing successful body-hit rescue mechanic. As an additional visual improvement, consider a deliberately scoped tentacle-hit or sever/recoil rescue animation only if it can use the same validated interruption rule and cannot make corruption trivial. Do not introduce new damage, HP, capture timing or permanent Scyphozoa defeat rules without documenting and testing the design change.
- Render corruption effects locally from synchronized phase timestamps and deterministic parameters; never stream all tentacle bone matrices over the AntSDR link.

### 2.2.3 Capture readability and camera design

Keep normal third-person controls for rescuers. For the captive, optionally use a subtle, non-disorienting camera shift that shows the tentacles and their own warrior without blocking the view of the encounter. Spectators must see the same physical pose and capture progress. Add a distinct warning at confirmed capture, a clear rescue cue pointing to the appropriate hit region, and a short recognizable corruption/release sound. Do not use long forced cinematics, intrusive camera shake or mandatory flashing effects; include a reduced-motion option if needed.

## 2.3 Known rendering bug

Verify and fix the previously identified issue where:

```javascript
animateScyphozoa(st);
```

is called despite the function requiring:

```javascript
animateScyphozoa(st, dt);
```

The missing delta-time parameter can cause non-host interpolation to produce NaN coordinates, resulting in the Scyphozoa disappearing or rendering incorrectly.

Check for similar animation, interpolation and synchronization issues elsewhere.

Verify correct rendering from:

- Host perspective.
- Remote-player perspective.
- Spectator perspective.
- Different camera positions.
- Mobile and desktop devices.

## 2.4 Other rendering and asset fixes to audit

In addition to the missing `dt` argument, inspect these specific failure modes before calling the visual overhaul complete:

- Guard frame delta, interpolation factors and all render transforms against non-finite values. Test a non-host across multiple consecutive visible frames, not only the first appearance. Treat missing model load, delayed asset load and disposal during a rematch as explicit states.
- Validate bone discovery rather than assuming every GLB contains bones whose names match `/Tentacle|Claw/`. Inspect the real rig hierarchy, count articulated chains and verify every intended chain moves. If the original rig is unsuitable, re-rig it; do not silently animate zero bones.
- Align the body-rescue hitbox and pursuit origin with the transformed model. Remove misleading hardcoded offsets when the new scale changes. Ensure rendered pose, collision, animation phase and capture state agree for host and replicas.
- Correct model orientation/pivot, mirrored meshes or UVs, texture seams, double-sided transparency, shading artifacts, animation discontinuities, clipping at tower entrances, and stale ghost models or effects after retreat, rescue, defeat and rematch.
- Keep one visible Scyphozoa per mission unless the actual design explicitly requires otherwise; avoid duplicate replicas. Use deterministic ambient animation and phase-based blending for late spectators.
- Audit related warrior meshes, head alignment, eye and face textures, hand-mounted weapons, wing deployment, ride/dismount poses, and devirtualization effects. Correct regressions introduced by the corruption/capture changes without redesigning unrelated mechanics.
- Validate randomized towers' silhouettes, aura colors, entrance orientation and roots against the existing local tower assets and mission requirements; retain sector-specific atmosphere, terrain palette and readable lighting. Do not allow new effects to overwhelm the restrained stylized 3D aesthetic. Preserve performance and existing visual quality for other monsters, vehicles and maps.

# 3. Scyphozoa targeting and corruption logic

Modify the mission logic so that the Scyphozoa initially targets **Aelita regardless of whether she is controlled by a human or AI**.

Do not initially target another warrior merely because Aelita is AI-controlled.

Preserve the previously discussed secondary corruption behaviour:

- If Aelita is captured and the players interrupt the Scyphozoa's attack, the Scyphozoa retreats temporarily.
- If another eligible loyal warrior is available, the Scyphozoa subsequently attempts to capture and corrupt that warrior.
- After successfully corrupting that warrior, it returns to target Aelita.
- If no eligible alternative warrior exists, it returns directly to Aelita.
- AI Aelita must be fully eligible for capture and corruption.
- Already corrupted, permanently devirtualized or otherwise unavailable warriors must not be selected as new capture targets.

Ordinary monsters should attempt to surround and distract loyal warriors during Scyphozoa encounters.

The Scyphozoa must never spawn directly on top of its intended victim.

Preserve appropriate capture-interruption mechanics. A successful attack against the appropriate Scyphozoa body hitbox during capture should release the victim before corruption is completed.

Ensure that retreat, return and target-selection states cannot produce infinite loops, invalid targets or mission deadlocks.

# 4. Corrupted warrior appearance

The current implementation primarily places a red ring above a corrupted warrior's head. This is insufficient.

Implement visually convincing corruption appearances according to the character-specific design specifications below.

## 4.0 Visual language — faithful temporary possession versus transformed avatar

A warrior held by the Scyphozoa is not yet corrupted. During a capture, display restraint and transfer effects, but keep the normal costume and markings until the host confirms possession. A successful rescue before that boundary must leave no permanent visual change.

After possession, prefer the Eye of XANA on the forehead over a floating red halo. Use a proper textured or geometric emblem aligned to the forehead surface and parented to the head bone (or skinned with the head). Use a small, dark Eye of XANA emblem: concentric circular outlines around a central dark pupil, with short radial extensions at the perimeter; preserve the recognizable eye-like geometry. Center it on the forehead above the eyebrows, below the hairline, aligned to the skin curvature. Start with a diameter of roughly 30–45% of the visible forehead width and adjust for each head shape. Use a near-black or dark charcoal marking (`#251B26`) with minimal glow rather than a bright red lamp. Keep it readable at normal gameplay distance without an oversized sticker; avoid clipping, z-fighting, floating away from the face or projecting through hair. Do not replace the eyes with glowing red lamps by default: the forehead emblem is the primary visual identifier for possessed Aelita, and eye changes should remain subtle.

Use per-character corruption profiles with independently configurable face textures, skin/costume materials, emblem anchors, weapon effects, posture and transformation intensity. Separate normal, captured, corrupted, recovering and eliminated visual states. Preserve the existing warrior silhouettes, proportions and recognizable character features.

Use restrained temporary-possession visuals for Aelita, a more complete dark-avatar design for William, and coherent character-specific designs for Odd, Yumi and Ulrich. Do not blindly apply William's entire costume transformation to all warriors.

## 4.1 Aelita

Use the following written design for temporarily corrupted Aelita, preserving her recognizable pink avatar.

Implement:

- XANA symbol on her forehead, correctly positioned and attached to the head.
- Subtle focused or detached eyes, slightly narrowed eyelids and restrained eyebrow changes; no default glowing red eyeballs.
- A recognizable corruption effect.
- Appropriate transformation animation and visual feedback.
- Corrupted energy-field effects where appropriate.

Preserve her recognizable appearance: pink hair, pale face, pink-and-white costume, existing boots and wing geometry. Do not replace her entire outfit with a black costume.

When corrupted, Aelita must receive an additional 200 HP, capped at 300 HP.

Examples:

- 100 HP becomes 300 HP.
- 60 HP becomes 260 HP.
- 20 HP becomes 220 HP.

Do not simply set every corrupted Aelita to 300 HP.

### Aelita — concrete art direction

Retain the pink outfit, hair, face shape and wings; use a properly placed dark Eye of XANA on the forehead. Keep clothing alterations subtle or absent. Use a more focused, detached or hostile expression with small eyebrow/eye changes and purposeful movement. The eyes need not turn red merely to indicate corruption.

Use a short, readable transition after confirmed code transfer: the forehead emblem appears, the posture shifts and any brief aura dissipates. A restrained dark-magenta accent on energy fields or wings is an optional visual design choice. Prioritize the face and forehead emblem over constant particles or a redesigned pink costume. The player must recognize Aelita instantly in both normal and corrupted states.

## 4.2 William

Use the following written description of the dark corrupted William design.

Implement appropriate:

- Darkened or transformed outfit.
- Dark Eye of XANA insignia on the forehead and prominent pale or muted magenta emblem integrated into the chest armor as described below.
- Facial and eye changes.
- Corrupted sword appearance.
- Weapon and energy effects.

### William — concrete art direction

Reproduce a distinctive dark transformed avatar: preserve William's dark hair, pale face, athletic build, heavy sword and recognizable silhouette. Replace the normal costume's lighter sections with fitted black and charcoal armor-like fabric, broad dark gray panels, and restrained deep burgundy/magenta accent stripes. Keep the outfit sleek, not bulky or medieval. Place a small dark Eye of XANA on the forehead and a larger contrasting stylized Eye of XANA integrated into the center chest panel. Use a detached, determined expression and measured aggressive posture. Keep the Zweihänder's familiar oversized blade, grip and guard; darken the blade to gunmetal with a restrained magenta edge or energy streak during attacks, preserving its existing dimensions and mechanics. Use sparse dark smoke ribbons for the Super Smoke visual effect, with enough contrast to read the movement. The palette and exact emblem positioning are configurable implementation choices.

Use normal William's model as a separate intact state. If this written dark-avatar appearance requires altered geometry rather than recoloring, author a separate compatible mesh/material variant using the same skeleton, animation conventions and weapon attachment sockets. Keep any smoke effect readable and avoid changing the existing Super Smoke gameplay ability unintentionally. Document the chosen duration of the full costume transformation.

## 4.3 Odd, Yumi and Ulrich

Create coherent corruption-specific appearances for the remaining warriors while preserving their recognizable identities.

Suggested design direction:

- Odd: dark purple and black accents, XANA markings and corrupted laser-arrow effects.
- Yumi: darkened red and black appearance, XANA markings and corrupted fan effects.
- Ulrich: darkened yellow and black appearance, XANA markings and corrupted saber effects.

Implement the following character-specific designs directly from the written descriptions.

Document the chosen character-specific designs and any adjustments made during implementation.

### Explicit character-by-character proposed design sheet

| Warrior | Normal features to preserve | Proposed corrupted appearance | Weapon/ability visual accents only |
|---|---|---|---|
| Odd | Cat-like silhouette, hair, tail, claws and purple/yellow costume | Forehead Eye of XANA; deeper purple with restrained charcoal panels; keep original yellow identifiers visible; focused expression | Dark-magenta laser-arrow trail and subtle shield tint, with unchanged range/damage/cooldown |
| Yumi | Hair, red/black outfit, fans and elegant silhouette | Forehead emblem; slightly darker red/black costume and restrained contrasting accents; composed hostile expression | Darker crimson/magenta fan trails and telekinesis accents, unchanged mechanics |
| Ulrich | Hairstyle, yellow/gold costume and paired sabers | Forehead emblem; charcoal contrast panels with subdued golden accents; determined expression, not a different character | Dark gold or restrained XANA-red saber/sprint accents, unchanged mechanics |

Use the same XANA emblem family and overall visual grammar across all three, but do not make their suits identical. Preserve characteristic color cues and weapon shapes. Document these designs as character-specific corruption profiles. Provide normal/corrupted comparison renders from the same camera and lighting. Do not use a global red material tint or a generic glowing ring as the entire design.

## 4.4 Appearance restoration

When an eligible corrupted warrior is defeated and subsequently returns to the loyal team:

- Restore their original model and materials.
- Remove corruption markings.
- Restore their original eyes and facial appearance.
- Restore normal weapon effects.
- Restore appropriate player controls and abilities.
- Remove any remaining corruption-related particles or visual effects.

Ensure that changing one warrior's materials cannot accidentally alter other warriors sharing cached GLB assets.

The red overhead marker may remain as a supplementary accessibility indicator if necessary, but it must not be the primary corruption appearance.

## 4.5 Visual state transitions, restoration and multiplayer correctness

Implement a unified render-state selector so ordinary animation, capture rigging, corruption effects, vehicles, frozen/venom/shield overlays and devirtualization do not fight each other. A capture pose must take precedence over locomotion; corrupted AI can use normal locomotion/attack animations with subtle pose differences after release. Only confirmed corruption changes the outfit or emblem. On recovery, reset the appearance completely and restore the correct animation blend and equipment. On abandoned-warrior defeat, dispose only that entity's model, effects and attachments; never revert or dispose the replacement warrior's assets.

Clone or otherwise isolate per-entity materials, textures when modified, uniforms and animation mixers. Preserve shared immutable meshes/textures where safe; do not accidentally recolor another character, a cached asset, or a future rematch. Make all effects idempotent for retransmitted events and late snapshots. Use host-authoritative state flags rather than independent client-side timers to determine whether a character is actually corrupted. Retain an optional small HUD/radar indicator for accessibility (not a floating halo as the main design), and use shape/icon cues in addition to color.

# 5. Character switching after corruption

When a human-controlled warrior becomes fully corrupted, the player must be presented with two options:

1. Select another available warrior and virtualize nearby.
2. Remain in spectator mode.

This must apply to all playable warriors, including human-controlled Aelita.

## 5.1 Character selection interface

Create a polished, responsive character-selection interface consistent with the existing WaveLink Game Center and Code Lyoko visual design.

Display:

- The corrupted warrior's identity.
- A clear XANA corruption notification.
- Available replacement warriors.
- Already selected warriors.
- Corrupted warriors.
- Permanently unavailable warriors.
- Remaining respawn allowance.
- A button to virtualize the selected replacement.
- A button to remain as a spectator.

Use existing warrior portraits or appropriate in-game model previews where possible.

Disable unavailable selections and explain why they cannot be selected.

Support desktop and mobile interaction.

While the player is choosing, their corrupted warrior must remain active under XANA's control. The multiplayer mission must continue without being paused.

If no replacement warriors remain, offer spectator mode automatically.

## 5.2 Replacement warrior virtualization

When a player selects a different warrior:

- Keep the original corrupted warrior physically present in the game.
- Maintain the original warrior's corruption appearance, HP, AI behaviour and combat abilities.
- Create a separate warrior entity for the newly selected character.
- Spawn the new warrior on safe terrain near the original warrior or a suitable nearby loyal teammate.
- Initialize the replacement warrior with 100 HP.
- Transfer the player's control and camera to the replacement.
- Preserve the player's identity, score, kill count, death count and remaining respawn allowance.

Do not overwrite the corrupted warrior's character ID and thereby transform the existing enemy into the replacement.

Prevent the replacement warrior from spawning:

- Inside obstacles.
- Inside monsters.
- Inside tower interiors.
- Outside valid terrain.
- Inside the Digital Sea.
- In inaccessible or unreachable positions.

Consider approximately two seconds of spawn protection, with attacks disabled during protection to prevent exploitation. Make this configurable and validate its effect on gameplay.

## 5.3 Spectator option

If the player chooses to spectate instead of switching warriors:

- Allow them to watch the ongoing mission.
- Provide appropriate spectator controls.
- Allow automatic recovery of their original warrior when the corrupted warrior is defeated, provided they have a remaining respawn.
- Restore control when revirtualization completes.

Once a player selects a replacement warrior, they must not be able to reclaim their abandoned warrior.

# 6. Maximum respawn count

Implement a maximum of **three respawns per human player per match**, excluding initial virtualization.

This means each player has an initial life and up to three subsequent revirtualizations.

Use a persistent per-player respawn allowance that does not reset when the player changes characters.

## 6.1 Normal devirtualization

When a loyal human-controlled warrior reaches zero HP or falls into the Digital Sea:

- Devirtualize the warrior.
- Check the player's remaining respawn allowance.
- If a respawn remains, consume one respawn.
- Revirtualize the same warrior after the existing three-second respawn delay.
- Restore the warrior to 100 HP.
- Spawn at an appropriate safe location.

If the player has exhausted all three respawns:

- Permanently devirtualize their current warrior.
- Move the player into spectator mode.
- Do not allow normal respawning to bypass the limit.

## 6.2 Corrupted warrior defeat

Apply the following rules when a corrupted non-Aelita warrior reaches zero HP.

### If their original player has switched to another warrior

- Permanently devirtualize the corrupted warrior.
- Do not restore them as a loyal warrior.
- Do not transfer the original player away from their replacement warrior.
- Do not allow the abandoned character to be selected again.

### If their original player chose to spectate

- If a respawn remains, consume one respawn from that player.
- Remove corruption.
- Revirtualize the original warrior with 100 HP.
- Restore player control.

If no respawns remain, permanently devirtualize the warrior and keep the player spectating.

Corruption itself should not consume a respawn. A character switch should not reset the player's respawn allowance.

Corrupted Aelita remains a special case: defeating her before Code XANA ends the match with a victory for the Lyoko Warriors.

Ensure AI Aelita's existing devirtualization and defeat rules are preserved.

## 6.3 Respawn interface

Add clear HUD indicators displaying:

- Current HP.
- Remaining respawns.
- Respawn countdown.
- Final-life warning.
- Permanent elimination status.
- Spectator status.

Ensure these values remain accurate after corruption, character switching, reconnection and synchronization.

# 7. One-time warrior selection

Each warrior may only be selected once during an entire match, across all players.

Maintain a host-authoritative match-wide registry of character usage.

A character becomes unavailable for new selection after being initially virtualized or selected as a replacement.

Characters must remain unavailable when they are:

- Currently active.
- AI-controlled.
- Corrupted.
- Awaiting respawn.
- Abandoned.
- Permanently devirtualized.
- Previously selected.

A normal respawn or recovery of the same warrior does not count as a new character selection.

If AI Aelita exists, Aelita must not appear as an available replacement character. There must never be two Aelita entities representing separate versions of the same character.

Reset the registry only when a completely new match begins.

Handle simultaneous replacement requests from multiple players without permitting duplicate character selection.

# 8. Dynamic tower placement

The two towers in Co-op mode must appear far apart from one another.

Their locations must change between matches, including rematches, through randomized selection from predefined candidate locations.

Implement this for all playable sectors:

- Forest Sector.
- Desert Sector.
- Ice Sector.
- Mountain Sector.
- Sector 5 — Carthage.

## 8.1 Candidate locations

Create several validated tower candidate locations for each sector, preferably four to eight locations where the actual geography permits.

Every candidate location must have:

- Stable supporting terrain.
- Sufficient space for the complete tower model and roots.
- An accessible entrance.
- Valid collision geometry.
- Appropriate terrain elevation.
- Access through normal gameplay movement.
- A viable AI navigation route.
- Compatibility with nearby structures and obstacles.

Do not simply place towers at arbitrary random coordinates.

Inspect the actual sector geometry and select appropriate locations manually or through validated procedural methods.

## 8.2 Tower selection

At the start of each match:

1. Randomly select the corrupted tower location.
2. Select an uncorrupted tower location sufficiently far from the corrupted tower.
3. Validate the accessibility and reachability of both locations.
4. Synchronize the chosen locations with every participating client.

Use navigable path distance rather than only straight-line distance, especially within Carthage.

As an initial balancing target, aim for tower separation of approximately 65% or more of the sector's maximum practical navigable distance, where geography permits.

Ensure this requirement does not result in impossible or unreasonably long missions.

Use seeded randomization for reproducibility and synchronization.

Avoid repeating the exact same ordered tower pair in consecutive matches when alternatives are available.

## 8.3 Tower functionality

Both towers must function correctly at every candidate location.

Validate:

- Exterior appearance.
- Tower roots and terrain intersection.
- Entrance triggers.
- Tower interior.
- Lift.
- Upper terminal.
- Entering and exiting.
- Radar markers.
- Tower colors and activation effects.
- Correct tower identity.
- AI navigation.
- Corrupted Aelita navigation.
- Multiplayer synchronization.

The corrupted tower remains the destination for Code Lyoko.

The uncorrupted tower remains the destination for Code XANA.

Never accidentally swap the mission identities of the two towers.

# 9. Initial warrior placement

At the beginning of each Co-op match, warriors must spawn far away from the corrupted tower.

Do not preserve the existing central spawning arrangement if it places the players too close to the objective.

## 9.1 Spawn region selection

Select the initial spawn region after determining both tower locations.

Prefer locations approximately 70–90% of the sector's maximum practical navigable distance away from the corrupted tower.

Treat this percentage as a starting balancing target, not an absolute requirement that overrides map accessibility.

The spawn region should also avoid placing the team immediately adjacent to the uncorrupted tower.

## 9.2 Team spawning

Initially spawn human-controlled warriors relatively close together.

Suggested separation between teammates: approximately two to five game units, adjusted to prevent intersections.

If AI Aelita is present, she should initially spawn near the human team.

Ensure that:

- Warriors do not overlap.
- Warriors do not spawn inside walls.
- Warriors do not fall from invalid platforms.
- The initial region offers navigable routes towards the corrupted tower.
- Monsters do not spawn directly on top of warriors.
- Starting encounters remain challenging but fair.

# 10. Dynamic monster spawning

Ordinary monsters should spawn dynamically near loyal warriors throughout the mission.

Replace the dependence on exclusively fixed, centrally located spawn points.

The game should feel like XANA is actively pursuing the warriors as they travel through the sector.

## 10.1 Spawn positioning

Generate monster spawn positions relative to active loyal warriors or groups of loyal warriors.

Suggested initial spawn-distance parameters:

- Minimum distance: 15 game units.
- Preferred distance: approximately 15–30 game units.
- Adjust according to sector size, monster type, visibility and accessibility.

Prefer positions outside the player's immediate field of view where possible.

Monsters may approach from different directions, including behind the team, ahead along its route and from adjacent terrain.

Ensure that ground monsters spawn on valid, reachable surfaces.

Flying monsters may spawn at appropriate aerial positions but must not intersect obstacles or ceilings.

Prohibit spawning:

- Inside warriors.
- Inside walls.
- Inside tower interiors.
- Inside the Digital Sea.
- Inside other monsters.
- In inaccessible terrain.
- Directly inside the player's immediate combat space.

Adapt the placement system to the actual dimensions of each sector.

## 10.2 Distributed encounters

If loyal warriors split into separate groups, distribute monster encounters between those groups.

Do not concentrate all monsters around the host player or a single fixed coordinate.

Include AI Aelita as an eligible encounter anchor where appropriate.

Do not treat corrupted warriors as loyal targets.

Ordinary XANA monsters must not intentionally attack corrupted warriors.

## 10.3 Continuous spawning

Maintain continuous monster encounters throughout the mission.

Eliminating every existing monster must not automatically win the game.

The monster population should remain bounded and should not grow indefinitely.

Preserve appropriate sector-specific monster restrictions and existing monster combat mechanics.

In particular, preserve the appropriate Creeper and Manta encounters in Carthage.

Avoid teleporting active monsters or unfairly despawning monsters that players are currently fighting.

## 10.4 Adaptive difficulty

Since the game now has limited respawns, balance monster encounters against the number of active loyal players.

Implement a configurable encounter director or equivalent system that considers:

- Number of active loyal warriors.
- Number of corrupted warriors.
- AI Aelita's presence.
- Existing monster population.
- Monster strength.
- Current mission phase.
- Available team respawns.
- Team separation.
- Sector geometry.
- Current encounter intensity.

Use a threat-budget system rather than treating every monster as equally dangerous.

Suggested initial threat weights:

| Monster | Threat points |
|---|---:|
| Kankrelat | 1 |
| Creeper | 2 |
| Hornet | 2 |
| Blok | 3 |
| Manta | 4 |
| Krab | 4 |
| Tarantula | 5 |
| Megatank | 7 |

Treat the Scyphozoa as a separate mission-critical entity.

Use these values as configurable starting parameters and tune them through testing.

Prevent excessive simultaneous heavy monsters, unavoidable ambushes and encounters that make solo play practically impossible.

# 11. AI Aelita and corrupted warrior navigation

Randomized tower placement requires corresponding updates to AI navigation.

Do not rely on hardcoded routes that only work with the existing tower locations.

Implement reliable navigation for:

- Loyal AI Aelita travelling towards the corrupted tower.
- Corrupted human or AI Aelita travelling towards the uncorrupted tower.
- Corrupted warriors pursuing loyal targets.
- Ground monsters navigating towards moving warriors.
- Scyphozoa navigating around terrain.

For the open sectors, account for:

- Platform boundaries.
- Elevation changes.
- Obstacles.
- Bridges.
- Island transfers.
- Flying movement.
- Aelita's wings.
- Safe landing locations.

For Carthage, account for:

- Connected chambers.
- Walls.
- Doorways.
- Corridors.
- Labyrinth routes.
- Vertical transitions.
- Tower entrance approaches.

Use an appropriate navigation graph, waypoint system, navigation mesh or other robust pathfinding technique.

If an AI becomes stuck:

- Detect the lack of progress.
- Recalculate its route.
- Resolve the situation without visible unfair teleportation wherever possible.

Test every valid tower-location combination.

# 12. Victory and defeat conditions

Preserve the following Co-op mission outcomes.

## Lyoko Warriors win when:

- Loyal human-controlled Aelita reaches the corrupted tower, uses the upper terminal and completes Code Lyoko.
- Loyal AI Aelita successfully completes the same process.
- Corrupted Aelita is defeated before she completes Code XANA.

## XANA wins when:

- Corrupted Aelita reaches the uncorrupted tower and completes Code XANA.
- Loyal AI Aelita is devirtualized, consistent with existing rules.
- Loyal human-controlled Aelita is permanently devirtualized after exhausting her respawns, leaving no possible Code Lyoko victory.
- All remaining warriors are permanently eliminated and no legitimate mission-completion or recovery path remains.

Do not end the mission simply because all human players are temporarily spectating if AI Aelita can still complete Code Lyoko.

However, prevent matches from continuing indefinitely when no valid victory or recovery path remains.

## Additional rules

- Only loyal Aelita can enter Code Lyoko.
- Corrupted Aelita enters Code XANA at the uncorrupted tower.
- Preserve the existing three-second code-entry duration.
- Preserve the initial Scyphozoa appearance and red-tower unlocking logic, unless a necessary change is discovered.
- Do not reintroduce the old requirement to reach a particular monster wave before entering the tower.
- Do not reintroduce the obsolete tower-integrity defeat mechanic.
- Eliminating ordinary monsters must not directly determine mission victory.

# 13. Multiplayer architecture and synchronization

The existing implementation associates warriors closely with player seats.

The new character-switching mechanism requires separating:

- Persistent player identity.
- Network participant identity.
- Player seat.
- Warrior entity identity.
- Character type.
- Current warrior ownership.
- AI control state.
- Corruption state.
- Respawn allowance.
- Character selection history.

Refactor the relevant architecture wherever necessary.

A corrupted warrior and the replacement warrior controlled by their original player must coexist as separate entities.

## 13.1 Host-authoritative state

The host should remain authoritative over:

- Match seed.
- Tower location selection.
- Character usage registry.
- Warrior entity creation.
- Replacement requests.
- Ownership changes.
- Respawn allowance.
- Corruption.
- Monster spawning.
- Scyphozoa state.
- Mission progression.
- Victory and defeat.

Preserve existing ownership responsibilities for player movement and incoming combat where appropriate, but ensure that the new mechanics cannot be bypassed through conflicting client state.

## 13.2 Network synchronization

Ensure all clients agree on:

- Warrior identities and positions.
- Corruption states and appearances.
- Capture animation state.
- Scyphozoa location and target.
- Replacement warrior creation.
- Permanently devirtualized entities.
- Player ownership.
- Remaining respawns.
- Available characters.
- Tower positions and identities.
- Monster entities.
- Mission outcomes.

Handle:

- Simultaneous character selection.
- Packet loss.
- Delayed packets.
- Duplicate packets.
- Out-of-order packets.
- Player disconnection.
- Player reconnection where supported.
- Spectator joining.
- Late-arriving state snapshots.
- Corrupted entities without active human owners.
- Match termination.
- Rematches.

## 13.3 AntSDR and radio constraints

Remember that WaveLink is a communication application designed to operate over a constrained SDR-based radio link, not merely a conventional high-bandwidth multiplayer game.

Preserve the project's existing RF networking architecture.

Minimize unnecessary bandwidth consumption.

Where practical:

- Synchronize deterministic seeds rather than transmitting complete map layouts.
- Use compact entity identifiers.
- Send state changes as efficient events.
- Use compact state snapshots.
- Preserve interpolation and prediction mechanisms.
- Avoid transmitting continuous animation-bone transforms when equivalent deterministic animation can run locally.
- Preserve appropriate message prioritization.
- Avoid flooding the link with frequent, redundant updates.

Review packet sizes and protocol compatibility.

If protocol changes are necessary, implement and test them throughout the relevant encoders, decoders, application state handling and networking layers.

Do not introduce internet dependencies into gameplay or asset loading. Do not use online research or external reference retrieval as part of implementation; rely on this complete written brief and local project assets.

# 14. HUD, user experience and presentation

Update the HUD and interface to clearly communicate:

- Current mission objective.
- Current warrior.
- Current HP.
- Vehicle HP.
- Remaining respawns.
- Remaining available replacement warriors.
- Corruption alerts.
- Captured warrior identity.
- Scyphozoa encounter status.
- Aelita's current condition.
- Corrupted Aelita's HP.
- Tower locations.
- Current tower destination.
- Code Lyoko progress.
- Code XANA progress where appropriate.
- Spectator mode.
- Permanent elimination.
- Match victory or defeat.

Keep the interface clean and consistent with Code Lyoko's visual language.

Add meaningful sound and visual effects for:

- Scyphozoa capture.
- Corruption completion.
- Successful rescue.
- Corrupted warrior defeat.
- Character switching.
- Revirtualization.
- Final-life warning.
- Code XANA danger.
- Code Lyoko victory.

Reuse existing project audio where appropriate and preserve licensing requirements.

Consider dynamic music, directional tower indicators, progressive map discovery and mission-completion-time statistics as secondary enhancements. Do not allow these to compromise the core modifications.

## 14.1 Virtualization, revirtualization and devirtualization animation design

Implement complete 3D avatar transition animations for every playable warrior, including human-controlled and AI-controlled Aelita. Replace generic instantaneous model appearance/disappearance, simple opacity fades and detached voxel bursts as the primary transition effects. Use a distinctive digital avatar reconstruction and deletion aesthetic, rather than a generic teleportation or block-based destruction effect.

These effects must apply to both Co-op and PvP wherever the corresponding gameplay transition exists. PvP must still have no respawns or Co-op character switching.

### 14.1.1 Self-contained virtualization and devirtualization art direction

Use the following digital avatar aesthetic: a human-shaped virtual body made from clean luminous white-blue vector lines, small square data fragments and progressively visible textured surfaces. The effect should look like the character's actual 3D data being assembled or erased, not a magic teleportation portal, beam of light, full-screen flash, coarse block explosion or generic particle burst. 

Use the following visual vocabulary consistently:

- **Vector framework:** a thin pale icy-blue/white network tracing the actual animated body, face, limbs, hair silhouette and clothing. Prefer readable contour and structural edge lines over excessively dense raw triangle edges. A small number of cross-lines can indicate the underlying digital mesh. Keep the linework attached to the moving skeleton, not a stationary outline left at the spawn location.
- **Digital fragments:** small angular square/pixel-like fragments, in white, icy blue and muted cyan (`#F3FCFF`, `#B8E9FF`, `#64BDEB` as suggested sRGB starting values). Fragments should originate on or near the actual avatar surface. Use brief soft emissive highlights, no excessive bloom or sparks resembling fire. Vary sizes (approximately 0.01–0.055 warrior-height units) and opacity for depth. Use deterministic seeded particle motion.
- **Surface reveal/deletion:** split the character's true textured mesh into small spatially coherent patches using a stable mesh-local mask. During reconstruction, patches fill in the digital framework; during deletion, patches disappear in irregular but coherent bands and expose the framework underneath. Prefer the body's shape over a global opacity fade. Preserve recognizable hair, clothes and equipment.
- **Color and lighting:** use a restrained cold digital glow, localized to the avatar and briefly bright at the end of a transition. The normal costume retains its original colors as it becomes solid. Avoid color-shifting the whole environment or making repeated transitions visually overwhelming. Provide reduced-motion/reduced-flash settings.
- **Pose:** initial reconstruction occurs slightly above ground where safe, with upright torso, legs loosely extended, arms slightly spread from the sides, and no run/attack cycle playing. Settle into a character-specific landing pose with knee flexion, body balance and then normal idle. For defeat, briefly show the appropriate loss-of-balance or hit pose, then hold or gently animate the dissolving avatar without gore or ragdoll physics.
- **Character identity:** Odd retains his cat-like ears/hair silhouette, tail and clawed costume; Aelita her pink hair/outfit and folded wings; Yumi her hair and fan equipment; Ulrich his gold costume and paired sabers; William his dark hair and large Zweihänder. If the avatar is corrupted, use the active corrupted appearance until the devirtualization removes it. Revirtualization after legitimate recovery uses the restored loyal appearance.
- **Sound:** short original or already locally licensed electronic cues: a rising layered digital shimmer and brief soft confirmation tone for virtualization; a descending fragmented digital crackle for devirtualization. Use locally available licensed audio or create suitable cues; do not depend on downloading assets.

Record local storyboard captures for each stage and compare the implemented appearance against these requirements. Timing and exact stage ordering below are proposed game-animation targets.

### 14.1.2 Virtualization — arrival on Lyoko

Design a recognizable, full-body virtualization sequence using the written on-Lyoko arrival aesthetic. The character must be visibly assembled from virtual data into their specific warrior avatar, not simply faded into existence.

Implement the following written sequence:

1. **Arrival setup:** At the validated spawn point, prepare the warrior in an upright assembly pose with arms slightly spread and relaxed legs, approximately 0.5–0.9 game units above the validated landing point when ceiling clearance permits. Use a ground-level version in confined spaces. Implement a dedicated skeletal clip.
2. **Digital framework:** Reveal the character-shaped mesh outline, luminous white-blue vector lines following the character geometry. Use the actual avatar geometry so the silhouette, limbs, hairstyle and clothing outline remain identifiable.
3. **Data reconstruction:** Use a spatially coherent reveal of small digital fragments and surface patches to reconstruct the avatar. Reveal the real textured surface in coherent small patches, beginning with the torso and spreading across the head and limbs, with the wireframe visible in unfinished regions. Draw tiny cyan-white fragments inward to the surface; avoid a single rigid wipe. Use deterministic timing and complete the equipment reveal with the corresponding body parts.
4. **Completion:** Transition smoothly to the fully textured normal or otherwise appropriate avatar, remove the transient wireframe and data particles, and add a brief soft icy-white highlight followed by a subdued electronic completion tone.
5. **Landing:** If virtualized above the ground, descend and land using a proper landing pose with bent knees and controlled recovery. Keep Aelita's wings folded and vehicles absent unless the actual gameplay state requires otherwise. Hand control to the player smoothly when the avatar is ready.

Use correct character-specific proportions, skeletons, clothing and equipment. Weapon meshes must appear coherently with the body rather than hovering unconnected or appearing before their owner is visible. Preserve character identity and existing warrior-specific animations.

Suggested initial transition duration: approximately 1.0–1.6 seconds, including reconstruction and landing. This is a configurable game-design target. Allocate approximately 0.2 seconds for the framework, 0.5–0.8 seconds for textured reconstruction, and 0.3–0.6 seconds for landing and settling; tune against responsiveness and the written design.

When multiple teammates virtualize together, show each individual character assembling at their own reserved spawn position. A short stagger of approximately 0.05–0.15 seconds is acceptable for readability, but do not introduce a long forced cinematic or unfairly delay one player.

### 14.1.3 Devirtualization — removal from Lyoko

Implement a distinctive deletion effect in which an avatar loses its textured surface, sheds pixel-like digital fragments, briefly exposes a luminous white-blue vector/wireframe representation and disappears. Use the following written layering, timing and pose specification directly.

Proposed sequence:

1. **Defeat registration:** The authoritative simulation records the defeat exactly once. Capture the warrior's current world transform, pose, character identity, corruption state and equipped items for the visual transition.
2. **Reaction pose:** Where appropriate, use a brief character-specific hit, stagger or loss-of-balance pose consistent with the character and cause of defeat. Avoid generic ragdoll physics or gore.
3. **Surface breakup:** Remove textured fragments from the actual avatar surface using a spatially coherent dissolve mask. Small data fragments should emerge from the disappearing portions of the mesh, not from an unrelated explosion at its feet.
4. **Vector-line phase:** Reveal the avatar's white-blue wireframe or vector contours as its textured surface disappears. Include the original character silhouette, including limb and costume geometry. Avoid dense, unreadable raw triangle edges if a simplified structured wireframe better preserves the readable character silhouette.
5. **Final deletion:** Dissolve the remaining lines and pixels, then remove the visual proxy completely. Do not leave behind transparent bodies, detached weapons, a lingering corruption halo or invisible colliders.

Suggested initial transition duration: approximately 0.7–1.2 seconds. Use approximately 0.1–0.2 seconds for the reaction, 0.3–0.5 seconds for patch breakup, 0.2–0.3 seconds for exposed vector lines, and 0.1–0.2 seconds for final disappearance; tune for combat readability without delaying gameplay. Fragments drift slightly outward and upward as they fade, then the remaining lines extinguish.

The currently visible warrior appearance must be used at the start of the effect, including a corrupted costume and XANA markings if applicable. Do not briefly restore loyal textures just before a corrupted warrior disappears. Use the same white-blue avatar deletion language for loyal and corrupted warriors; the corrupted outfit and emblem remain visible until their surface patches disappear. Document any additional color variation as a visual design choice.

Do not treat a monster's explosion, a broken vehicle or an ordinary hit as a warrior devirtualization. In Digital Sea falls, preserve the actual fall and a short digital breakup at the last visible safe render position or as the avatar crosses the kill plane, consistent with existing game rules; preserve the specified Co-op respawn allowance.

### 14.1.4 Apply the effects to every lifecycle transition

| Transition | Required presentation and gameplay behaviour |
|---|---|
| Initial match start | Each human warrior and optional AI Aelita visibly virtualizes on their allocated safe spawn pad. |
| Ordinary Co-op respawn | Play full devirtualization at the defeat position; then play revirtualization at the safe respawn position as the existing countdown completes. |
| Replacement after corruption | New warrior virtualizes nearby; the original corrupted warrior remains fully present, unchanged and controlled by XANA. Do not play devirtualization on the old warrior simply because ownership changes. |
| Defeated corrupted non-Aelita warrior, original player spectating with respawns left | Corrupted avatar visibly devirtualizes, then the loyal avatar revirtualizes with original textures and 100 HP; consume exactly one respawn and restore control at the correct time. |
| Defeated corrupted non-Aelita warrior, original player switched or has no respawns left | Play full devirtualization once; permanently remove the defeated entity without recreating it. |
| Defeated corrupted Aelita | Display the defeat/devirtualization sequence while preserving the already-defined immediate team victory. No respawn. |
| Loyal AI Aelita defeated | Play the appropriate devirtualization while preserving the existing XANA victory condition. No respawn. |
| PvP elimination | Play the full devirtualization effect; no respawn; preserve last-warrior-standing victory and draw rules. |
| Disconnect or session cleanup | Preserve the existing room policy; do not silently turn a disconnect into a combat defeat. A cosmetic departure effect may be used only if consistent with the lifecycle. |

Do not play these effects on ordinary Scyphozoa capture, interruption, corruption completion, tower entry/exit, vehicle mounting or snapshot reconciliation unless a genuine virtualization/devirtualization event is occurring. Keep corruption, rescue and virtualization visually distinct.

### 14.1.5 Gameplay timing, camera and state safety

Separate the logical life state from the render transition. Use explicit lifecycle states or equivalent validated transitions such as `reserved`, `virtualizing`, `active`, `devirtualizing`, `awaiting_respawn` and `permanently_eliminated`. Integrate these with the corruption and ownership state machines rather than replacing them.

- Defeated entities must immediately cease dealing damage, receiving new combat hits, capturing objectives, blocking other actors or qualifying as live victory-condition participants. A temporary render-only proxy may remain visible until the deletion effect completes.
- A virtualizing warrior must not attack, activate abilities, enter a tower or be captured before the agreed playable-state boundary. Keep any existing or newly configured spawn protection rules consistent with that boundary; never create stacked protection or extra lives from overlapping timers.
- Preserve the three-second ordinary respawn delay and the maximum-three-respawn rule. Start the countdown at the authoritative defeat event and schedule the reconstruction phase within that interval where feasible. If the scene cannot safely be ready, expose the real state and document the timing adjustment rather than allowing a misleading countdown or spawning into invalid terrain.
- Reserve valid spawn positions, check capsule clearance and ceiling height, and ensure a safe landing. Clamp arrival height or use a written ground-level assembly variant in confined spaces.
- Blend the third-person camera from the previous view to the new warrior smoothly. Do not forcibly cut away from ongoing action for teammates or spectators. A local defeat camera may briefly follow the disappearing avatar before changing to a valid spectator or respawn view.
- Display clear but unobtrusive `VIRTUALIZING`, `DEVIRTUALIZED`, `REVIRTUALIZING` and permanent-elimination messages as appropriate. Avoid UI messages that contradict actual entity state.
- Match results are determined by authoritative game rules, not by particle completion. Permit the final transition to finish behind or immediately before presenting the results overlay without postponing the logical result, allowing combat to continue, or risking a stalled match.
- Use restrained electronic sound cues. Create suitable cues or use properly licensed existing local assets. Provide reduced-motion/reduced-flash settings and preserve the readability of the state without sound.

### 14.1.6 Rendering and RF synchronization implementation

Inspect the current model loader, skinned meshes, animation mixers, warrior equipment and existing devirtualization effect (including `devirtualizeWarrior`, `spawnVoxelBurst` or their current equivalents). Reuse existing systems only where they support the intended effect; replace or extend them when necessary.

Recommended Three.js implementation approach:

- Use a shared transition controller that accepts avatar identity, pose, lifecycle event, transform, start time, seed and duration.
- Drive the surface reveal/deletion with a deterministic spatial mask or shader threshold in avatar-local coordinates. Preserve normal skinning, texture maps, alpha masks and equipment transforms; use matching shadow/depth treatment during dissolution so invisible body regions do not cast full solid shadows.
- Render a lightweight wireframe or structured vector-line overlay aligned with the posed mesh. Verify correct deformation on animated/skinned meshes, not merely the rest pose. Handle z-fighting, transparent sorting and depth occlusion correctly.
- Generate small pixel/voxel-like data particles from sampled mesh surfaces or equivalent coherent data regions. Move them inward toward the avatar surface during assembly and gently outward/upward during deletion, with a deterministic seed. Prefer pooled buffers, Points or instanced geometry and avoid allocating individual meshes every frame.
- Preserve normal and corrupted materials separately. Clone or safely parameterize materials per entity so one warrior's transition cannot dissolve another warrior using the same model cache. Include weapons and accessories; remove any capture-specific tentacle attachments when appropriate.
- Implement lower-cost effect variants for mobile devices and constrained GPUs without removing the recognizable reconstruction/wireframe/disintegration stages. Use a simple fallback effect only if the detailed asset or shader is unavailable, and report fallback use in testing.
- Synchronize compact authoritative lifecycle events with stable entity IDs, match generation, event sequence number, start tick, duration or effect preset, spawn/defeat position, character and appearance state, and a deterministic visual seed if needed. Reuse existing RF packet structures where practical.
- Reconstruct visual progress locally from authoritative elapsed time, not repeated particle or bone-transform messages. Validate packets, ignore duplicates/stale events, and handle reordered messages and state snapshots. A late-joining spectator must see the correct current lifecycle state and remaining effect progress rather than replaying obsolete transitions.
- Ensure a replacement cannot inherit an old entity's transition, particle emitter, camera state, material uniforms or cooldowns. Match end, disconnect and rematch must clean up every temporary effect, timer, geometry and material reference.

Do not increase AntSDR bandwidth by synchronizing individual pixels, wireframe vertices or animation-bone transforms. Document any required codec changes and measure the additional traffic.

### 14.1.7 Mandatory animation evidence and acceptance criteria

For each of the five warriors, record a complete initial virtualization and a combat devirtualization in the actual game. Capture early, middle and final stages from front, side and three-quarter viewpoints. Include actual in-game recordings or frame sequences rather than only a screenshot of the final pose.

- Compare representative virtualization and devirtualization sequences side by side with the written stage-by-stage targets in Sections 14.1.1–14.1.3. Record actual in-game timings, poses, particle motion and deviations required for gameplay. Distinguish written visual targets from measured timings and actual implementation choices.
- Verify recognizable character-shaped vector lines, coherent data reconstruction/deletion, correctly animated poses, equipment alignment, safe landing and a clean final disappearance.
- Test both loyal and corrupted appearances, AI Aelita, ordinary respawn, replacement virtualization and permanent elimination; verify that effects neither alter HP nor consume additional respawns.
- Test simultaneous team virtualization, overlapping deaths, repeated respawns, defeat at tower entrances, narrow Carthage spaces, cliff edges, Digital Sea falls and the final defeat that decides a match.
- Test PvP and Co-op; host, non-host and spectator viewpoints; desktop and mobile; delayed, duplicate and out-of-order lifecycle events; reconnect, late join and rematch.
- Verify that eliminated actors cannot continue attacking, that controls are restored only to the correct active warrior, and that no duplicate model, residual particles, material mutation, NaN transforms, invisible colliders or stale camera targets remain.
- Profile the busiest plausible simultaneous transition sequence and demonstrate bounded particle counts, acceptable frame time, proper GPU resource disposal and compact RF overhead.

A generic fade, static wireframe screenshot, or isolated particle demo is not sufficient evidence of completion. Deliver the integrated, specification-calibrated animation system and verify it in real gameplay.

# 15. PvP and existing functionality

The modifications above primarily concern Co-op mode.

Preserve the current PvP last-warrior-standing system:

- No respawning.
- No Scyphozoa corruption.
- No Co-op character replacement system.
- No Code Lyoko or Code XANA objectives.
- Last surviving warrior wins.

Ensure that Co-op modifications do not break:

- PvP.
- Spectator mode.
- Game Center navigation.
- Room creation and joining.
- Rematches.
- Chat functionality.
- Radio functionality.
- Existing warrior abilities.
- Existing vehicles.
- Existing monster attacks.
- Terrain collisions.
- Digital Sea behaviour.
- Mobile touch controls.
- Keyboard and mouse controls.

# 16. Testing and quality assurance

Do not consider the implementation complete merely because the code compiles.

Run all relevant existing tests and create new regression tests for the modified mechanics.

## 16.1 Solo Co-op tests

Test solo play as every selectable warrior.

Verify:

- AI Aelita creation when appropriate.
- Scyphozoa initially targeting Aelita.
- Successful capture and corruption.
- Corruption interruption.
- Character switching after corruption.
- Spectator selection.
- Recovery after corruption.
- Three-respawn enforcement.
- Exhaustion of available characters.
- Both warrior victory paths.
- All XANA victory paths.
- Absence of mission deadlocks.

## 16.2 Multiplayer tests

Test all supported player counts.

Verify:

- Consistent tower locations.
- Distributed monster encounters.
- Consistent character availability.
- Simultaneous character-switch requests.
- Corrupted warrior and replacement warrior coexisting.
- Correct ownership.
- Accurate respawn counters.
- Corrupted warrior recovery.
- Correct permanent devirtualization.
- Correct Scyphozoa rendering on remote clients.
- Spectator synchronization.
- Player disconnection.
- Packet loss and delayed messages.
- Consistent match outcomes across clients.

## 16.3 Sector tests

Test every sector and every valid tower-location pairing.

Verify:

- Tower separation.
- Initial player distance from the corrupted tower.
- Accessible tower entrances.
- Terrain and obstacle collisions.
- AI Aelita reaching the correct tower.
- Corrupted Aelita reaching the correct tower.
- Reliable monster navigation.
- Safe dynamic spawning.
- Correct entrance, lift and terminal behaviour.

## 16.4 Visual tests

Launch the actual game and inspect the modified visuals.

Capture screenshots or recordings showing:

- Scyphozoa compared with a warrior for scale.
- Scyphozoa tentacle movement.
- Scyphozoa capturing each warrior.
- Physical suspension and restraint.
- Corruption transfer effects.
- Each corrupted warrior.
- Character restoration after corruption.
- Replacement warrior selection.
- Respawn HUD.
- Different randomized tower layouts.
- Dynamic monster encounters.
- Complete initial virtualization and combat devirtualization sequences for every warrior, including AI Aelita.
- Revirtualization after ordinary defeat and corruption recovery, replacement virtualization, permanent elimination and final-match defeat.

Compare representative in-game scenes against the explicit written visual design and animation requirements in Sections 2, 4 and 14.1. Document the scene, sector, character, camera angle, animation stage and actual measured timing for each capture.

### 16.4.1 Mandatory visual-fidelity test matrix and evidence

| Test | Required evidence / passing condition |
|---|---|
| Scale and geometry | Before/after body dimensions, total bounds, eight individual centerline tentacle lengths, length-to-warrior ratio, and measured reach; side-by-side scale captures. No arbitrary whole-model scaling used to hide undersized tentacles. |
| Tentacle articulation | Idle, turning, approach, full extension, wrap, release and retreat clips from front/side/three-quarter views. Smooth motion with no visible snapping, detachment or excessive length change. |
| Capture alignment | For all five warriors, human and AI Aelita included, show limb restraint, actual head contact, suspended pose, correct transfer cue and safe landing. Test capture on a slope, elevated platform, near an obstacle, with wings/vehicle active, and inside a narrow Carthage corridor. |
| Rescue vs completion | Capture interrupted early and just before completion; completed capture; repeated attempts. Show correct visual state, no residual marks on rescued victims, no stuck animation or floating victim. |
| Appearance fidelity | Aelita and William comparisons against the written appearance specifications; normal/corrupted front, side, rear and close-up views of every warrior. Check emblem placement on moving heads, costumes, weapons and restoration. |
| Camera and visibility | Host, non-host, late-joining spectator, local captive and rescuer viewpoints; desktop and narrow mobile viewport. Check transparency, shadows, HUD readability and camera clipping. |
| Network robustness | Multi-frame remote interpolation, lost/delayed/duplicate capture and possession events, switch while old warrior remains active, rescue, defeat, reconnect and rematch. No NaN, duplicate entities or wrong visual ownership. |
| Virtualization and devirtualization | Specification-matched full animation sequences for every warrior, including reconstruction, vector-line/pixel deletion, equipment and pose continuity, safe landing, correct lifecycle timing, remote/spectator synchronization and clean removal. See Section 14.1. |
| Resource cleanup | Repeated corruption/rescue cycles and rematches. No leaked particle systems, rigs, timers, textures, cloned materials or stale model instances. |

Include an evidence manifest with each written requirement and section number, the matching local in-game capture, test setup, result, remaining differences and whether each observation is a measured game value or a proposed design parameter. A static mockup or screenshot of the imported GLB alone is not proof of a correct gameplay animation. If live execution is blocked, explicitly report which tests could not be run; do not mark them as passed.

## 16.5 Performance and compatibility

Evaluate:

- Frame rate.
- Frame-time consistency.
- CPU usage.
- GPU usage.
- Memory usage.
- Asset-loading times.
- Network traffic.
- RF packet overhead.
- Long-duration match stability.
- Multiple simultaneous corrupted entities.
- Large monster encounters.

Test on available desktop platforms, particularly macOS and Ubuntu, and verify mobile browser compatibility where practical.

Optimize expensive tentacle animation, particles, geometry and materials where necessary without unnecessarily sacrificing visual accuracy.

# 17. Implementation order

Use the following implementation order unless source inspection identifies a stronger dependency order:

### Milestone 1 — Architecture and state management

- Inspect the current implementation.
- Resolve known rendering defects.
- Separate player identity from warrior entity identity.
- Introduce the match-wide character registry.
- Introduce persistent player respawn counters.
- Establish the required network state model.

### Milestone 2 — Corruption mechanics

- Correct Scyphozoa targeting.
- Implement character switching.
- Implement spectator decisions.
- Implement corrupted warrior defeat and recovery.
- Implement permanent devirtualization.
- Implement updated mission termination rules.

### Milestone 3 — Dynamic world and encounter systems

- Define candidate tower locations.
- Randomize tower placement.
- Implement distant team spawning.
- Update AI navigation.
- Implement dynamic monster spawning.
- Implement encounter balancing.

### Milestone 4 — Visual fidelity

- Inspect and correct the Scyphozoa model.
- Improve tentacle articulation.
- Implement physical capture animation.
- Implement warrior suspension.
- Implement corruption transfer effects.
- Implement character-specific corrupted appearances.
- Implement appearance restoration.
- Implement and specification-calibrate the complete virtualization, revirtualization and devirtualization animation system (Section 14.1).

### Milestone 5 — User interface and integration

- Implement corruption selection interface.
- Update the HUD.
- Update spectator experience.
- Add appropriate alerts and effects.
- Complete networking integration.

### Milestone 6 — Verification and optimization

- Run automated tests.
- Run live solo and multiplayer gameplay tests.
- Validate all sectors.
- Compare against the self-contained written visual specifications and local gameplay captures.
- Fix discovered bugs.
- Optimize rendering and network traffic.
- Update documentation.

Complete all milestones rather than stopping after producing the architecture or initial prototype.

# 18. Final deliverables

At completion, provide:

1. The fully modified and integrated game.
2. A summary of all changed project files.
3. A complete description of implemented gameplay rules.
4. The updated multiplayer architecture.
5. Details of network protocol changes.
6. Visual comparisons and screenshots where available.
7. A test-results report.
8. Performance findings.
9. Updated project documentation.
10. Updated asset attribution and licensing information.
11. Remaining known limitations, if any.
12. Instructions for launching and testing the updated game.

Clearly distinguish between:

- Fully implemented and verified features.
- Implemented but not fully tested features.
- Features blocked by unavailable resources.
- Creative design decisions.
- Written visual targets, measured project values and proposed design choices.

Do not claim a feature is verified unless you have actually tested it.

# 19. Final acceptance criteria

The overhaul is successful only when:

- The Scyphozoa meets the written dome, central body, armor, emblem, eight long tentacles, material, hovering and capture specifications in Section 2.
- Tentacles physically interact with captured warriors.
- Captured and corrupted warriors have convincing animations and distinct appearances.
- The Scyphozoa has eight visibly long, independently articulated, specification-calibrated tentacles with documented centerline lengths and stable attachment points; the body scale is independently validated rather than forced to an unverified 5.1-unit height.
- Capture uses physically reachable tentacles, recognizable suspension and anatomically anchored head contact, clear transfer cues, correct rescue/release and safe landing for every warrior.
- Aelita retains her recognizable outfit with written-specification-based forehead possession markings; William has a written-specification-based dark avatar; Odd, Yumi and Ulrich have documented character-specific designs. The old floating red ring is not the sole appearance change.
- No NaN transforms or disappearing Scyphozoa on remote players; appearance and capture state remain synchronized and restore correctly across rescue, defeat, switching and rematch.
- Visual evidence includes measured geometry, actual gameplay recordings/screenshots and written-specification comparisons, not just a written claim of fidelity.
- All five warriors visibly virtualize and devirtualize using specification-calibrated character-shaped reconstruction, vector-line and pixel effects, appropriate pose/landing animation and equipment transitions; the same lifecycle system supports AI Aelita, respawns, character switches and permanent elimination without changing victory or respawn rules.
- Virtualization and devirtualization effects remain synchronized across host, remote players and spectators, including packet loss, simultaneous transitions and rematches, without excessive RF traffic or leaked resources.

- Aelita is the initial Scyphozoa target regardless of whether she is human or AI.
- Corrupted players can switch to an unused warrior or spectate.
- Original corrupted warriors remain separate physical entities after character switching.
- Every player has a maximum of three respawns.
- Respawning after corruption consumes the appropriate player's allowance.
- Previously selected characters cannot be selected again.
- Both towers appear far apart.
- Tower locations change across matches.
- Players initially spawn far from the corrupted tower.
- Monsters dynamically spawn near loyal warriors throughout the mission.
- AI navigation works with randomized tower locations.
- All legitimate victory and defeat conditions operate correctly.
- No impossible or indefinitely stalled mission states remain.
- Host, remote players and spectators observe consistent gameplay.
- PvP and other WaveLink functionality remain operational.
- The implementation performs acceptably over the project's existing SDR networking architecture.

Treat this as a complete production-quality gameplay overhaul, not a temporary demonstration.

Begin by inspecting the actual project and proceed through implementation, integration, testing and refinement.
