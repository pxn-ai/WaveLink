# WaveLink — Lyoko Intelligent AI, Tactical Cooperation and Gameplay Refinement

Act as a senior game AI engineer, gameplay programmer, multiplayer network engineer, Three.js developer, animation specialist and software quality assurance engineer.

The existing Lyoko game inside WaveLink is functional and has undergone a comprehensive Co-op gameplay and visual overhaul.

Your next task is to improve AI intelligence, human-like behaviour, tactical cooperation, ground-first navigation, team cohesion, combat realism, special ability mechanics, shared vehicle transportation and tower placement.

Implement all modifications directly in the existing project. Do not merely provide recommendations, pseudocode, demonstrations or implementation plans.

The intended result is a game in which AI-controlled warriors behave convincingly like actual human players rather than scripted objects following predetermined paths.

Note: If you want to run any code on my macbook, activate the environment with "source /Volumes/Pasan_s_SSD/radioconda/bin/activate"

# 1. Project inspection

Before modifying anything:

- Inspect the current working tree, branch, source files, assets, documentation and tests.
- Preserve existing gameplay and visual improvements.
- Treat the actual working source code as the source of truth.
- Understand the existing movement, combat, navigation, perception, corruption, vehicle, animation, mission and networking systems.
- Reuse suitable existing functionality.
- Do not consult external websites or reference materials. All required behaviour is described in this specification.

Inspect the current equivalents of:

- `lyoko.js`
- `lyoko-mission.js`
- `lyoko-world.js`
- `lyoko-encounters.js`
- `lyoko-vehicles.js`
- Warrior animation controllers.
- Navigation and collision systems.
- Multiplayer state synchronization.
- Network packet encoders and decoders.
- HUD and interaction systems.
- Existing automated tests.

Avoid unnecessarily rewriting working systems.

# 2. Shared intelligent warrior AI architecture

Develop a shared AI behaviour architecture for:

- Loyal AI Aelita.
- Corrupted Aelita.
- Corrupted Odd.
- Corrupted Yumi.
- Corrupted Ulrich.
- Corrupted William.

Use a utility-based AI system, hierarchical finite-state machine, behaviour tree or an appropriate combination.

Every AI-controlled warrior should evaluate:

- Current HP.
- Nearby allies and enemies.
- Visible and recently observed threats.
- Incoming attacks.
- Weapon range and cooldown.
- Special ability availability, duration and recharge.
- Vehicles and transportation opportunities.
- Health pickups.
- Terrain and obstacles.
- Safe and dangerous positions.
- Tower locations and accessibility.
- Current mission objectives.
- Aelita's condition.
- Scyphozoa activity.
- Available allied monster support.
- Opportunities to help teammates.
- The feasibility, safety and cost of ground and aerial routes.

The AI must choose actions dynamically rather than execute rigid predetermined sequences.

## 2.1 Human-like decision-making

Introduce believable imperfections and behavioural variation.

AI warriors should:

- Have finite reaction times.
- Occasionally hesitate.
- Sometimes choose imperfect attack positions.
- Occasionally miss moving targets.
- Correct their aim after missing.
- Reattempt unsuccessful attacks.
- Reposition when attacks are obstructed.
- Retreat from dangerous encounters when appropriate.
- Change targets when more urgent threats appear.
- Avoid repeatedly executing ineffective actions.
- React differently depending on HP, support and ability availability.
- Search nearby areas when losing sight of an opponent.

Do not deliberately make AI incompetent. Its imperfections should make its behaviour believable.

# 3. Perception and field of view

Implement realistic perception.

Each AI warrior should have:

- Forward-facing field of view.
- Limited visual detection range.
- Line-of-sight checks.
- Occlusion by terrain, walls and obstacles.
- Awareness of visible incoming projectiles.
- Short-term memory of recently observed enemies.

Suggested starting parameters:

| Parameter | Suggested value |
|---|---:|
| Horizontal field of view | 100–120 degrees |
| Vertical field of view | 65–90 degrees |
| Visual detection range | 25–40 game units |
| Immediate proximity awareness | 3–5 game units |
| Reaction delay | 0.15–0.45 seconds |
| Enemy position memory | 2–5 seconds |

Allow limited awareness outside the field of view through nearby movement, weapon fire, incoming damage and allied threat notifications.

When attacked from behind, the AI should react, turn and locate the attacker rather than instantly acquiring perfect aim.

When an enemy disappears behind an obstacle:

- Remember its last observed position temporarily.
- Attempt to reacquire it.
- Search nearby reachable positions.
- Abandon the search when a more important objective emerges.

Do not allow omniscient targeting or continuous enemy tracking through walls.

# 4. Loyal AI Aelita

AI Aelita must behave like a cooperative teammate.

She must actively help fellow players before and after the corrupted tower becomes accessible.

## 4.1 Team cohesion — mandatory

AI Aelita should generally remain near active, loyal human-controlled warriors.

She must not unnecessarily separate herself from the team, especially by flying ahead towards the corrupted tower.

Maintain a dynamic preferred distance from nearby loyal players.

Suggested starting distances:

| Distance | Behaviour |
|---|---|
| Below 2 game units | Maintain personal space |
| 3–8 game units | Preferred cooperative distance |
| 8–15 game units | Continue following or assisting |
| Above 15 game units | Consider regrouping |
| Above 25 game units | Strongly prioritize reconnecting with the team |

These distances must be adjusted according to terrain, elevation, visibility, combat conditions and navigable path distance.

Do not use straight-line distance alone when players are separated by walls, gaps or inaccessible terrain.

AI Aelita should:

- Follow the general movement of the loyal team.
- Prefer travelling alongside or slightly behind teammates.
- Match the team's general movement speed.
- Slow down or wait briefly when teammates fall behind.
- Help teammates being attacked.
- Maintain reasonable combat spacing.
- Avoid obstructing allied movement and firing lines.
- Follow teammates through corridors, bridges and connected platforms.
- Avoid rapidly switching between different players.

If the players split into groups, select an appropriate group or teammate based on safety, proximity, mission progress, allied support and current threats.

She must not attempt to remain close to corrupted or hostile warriors.

If no loyal human-controlled warriors remain active, allow AI Aelita to continue the mission independently where a legitimate victory path remains.

## 4.2 Behaviour before tower accessibility

While the corrupted tower is inaccessible, AI Aelita should:

- Stay near the players.
- Follow their movement.
- Participate in combat.
- Fire energy fields at visible monsters.
- Assist overwhelmed teammates.
- Respond to nearby threats.
- Reposition for effective firing angles.
- Avoid dangerous terrain.
- Evade powerful attacks.
- Collect health pickups when necessary.
- Accept appropriate transportation offers.
- Use angel wings strategically.
- Seek safer positions when badly injured.

Do not allow her to stand idle at the spawn point waiting for the tower to unlock.

## 4.3 Behaviour after tower accessibility

Once the corrupted tower becomes accessible, entering Code Lyoko becomes an important mission objective.

However, AI Aelita must continue supporting the players.

She should:

- Travel towards the corrupted tower with the team.
- Prefer ground routes compatible with the movement of other warriors.
- Help teammates fighting nearby monsters.
- Interrupt her journey when a nearby teammate is in serious danger.
- Attack monsters obstructing the route.
- Assist in breaking monster encirclements.
- Wait briefly for teammates when appropriate.
- Accept transportation that improves safety or mission progress.
- Resume travelling once immediate threats are resolved.

Do not implement tower accessibility as an unconditional instruction to abandon the team and fly directly to the objective.

Conversely, do not allow ordinary combat engagements or waiting for teammates to postpone Code Lyoko indefinitely.

Use bounded waiting periods and increasing objective urgency when necessary.

## 4.4 Cooperative combat

AI Aelita should recognize:

- Teammates being surrounded.
- Teammates fighting several monsters.
- Dangerous enemies pursuing teammates.
- Monsters preparing powerful attacks.
- Teammates attempting to recover health.
- Enemies blocking the team's route.

Respond through covering fire, distraction, coordinated attacks, defensive repositioning or helping create escape routes.

Prefer ranged support over reckless close-range combat.

## 4.5 Self-preservation

AI Aelita is mission-critical.

Suggested HP-dependent behaviour:

- Above 70 HP: normal cooperative combat.
- Between 35 and 70 HP: increased caution.
- Below 35 HP: prioritize survival, health pickups and allied protection.

These thresholds are configurable.

AI Aelita should not deliberately sacrifice herself for an ordinary combat engagement.

## 4.6 Scyphozoa awareness

When AI Aelita detects the Scyphozoa:

- Recognize it as a major threat.
- Attempt to avoid its tentacle reach.
- Move towards loyal teammates for protection.
- Avoid being trapped between monsters.
- Change direction and seek escape routes.
- Use angel wings if available and tactically appropriate.
- Attempt to reach the corrupted tower if viable.

Do not give her perfect evasion. Successful capture must remain possible.

# 5. Corrupted Aelita

Corrupted Aelita must behave like an intelligent opposing player cooperating with XANA's forces.

Her primary objective remains reaching the uncorrupted tower and entering Code XANA.

## 5.1 Objective priorities

Dynamically balance:

1. Completing Code XANA.
2. Avoiding defeat.
3. Defending against immediate threats.
4. Cooperating with monsters and corrupted warriors.
5. Attacking visible loyal warriors.
6. Resuming progress towards the uncorrupted tower.

Do not make her an unresponsive entity continuously following a fixed route.

## 5.2 Opportunistic combat

When a loyal warrior enters her field of view, corrupted Aelita should sometimes:

- Slow down or briefly stop.
- Turn towards the warrior.
- Aim and fire an energy field.
- Strafe or reposition.
- Launch another attack if the first misses.
- Evade retaliation.
- Continue travelling once appropriate.

She should not attack every visible warrior indiscriminately.

Consider:

- Enemy distance.
- Enemy threat level.
- Current HP.
- Enemy movement.
- Allied monster support.
- Corrupted warrior support.
- Weapon readiness.
- Ability availability.
- Remaining distance to the tower.
- Whether her route is obstructed.

## 5.3 Adaptive aggression based on monster population — mandatory

Corrupted Aelita's willingness to participate in combat must increase when the number of supporting monsters decreases.

She should recognize when XANA's ordinary forces are insufficient to delay or defeat loyal warriors.

When many monsters are actively supporting her:

- Allow monsters to engage the players.
- Use them as defensive screens.
- Contribute occasional covering fire.
- Prefer progressing towards the uncorrupted tower.

When only a few monsters remain:

- Become more willing to attack visible loyal warriors.
- Participate more frequently in combat.
- Launch repeated energy-field attacks when appropriate.
- Help remaining monsters fight.
- Attempt to weaken or delay pursuing players.
- Reposition intelligently between attacks.
- Resume travelling towards the uncorrupted tower after short engagements.

When no monsters are available nearby:

- Do not remain passive while loyal warriors approach.
- Take greater responsibility for defending herself.
- Opportunistically engage visible or pursuing loyal warriors.
- Use hit-and-run tactics.
- Avoid becoming completely stationary.
- Continue attempting to reach the uncorrupted tower.

### Effective support calculation

Do not calculate aggression using only the total monster count across the entire map.

Consider:

- Number of nearby living allied monsters.
- Whether those monsters can reach the engagement.
- Whether they are actively fighting.
- Monster HP and combat capability.
- Monster distance from corrupted Aelita.
- Number and strength of nearby corrupted warriors.
- Number and strength of nearby loyal players.

For example, eight monsters located on a distant inaccessible platform should not make corrupted Aelita behave as if she has strong immediate protection.

Use an effective local support score or equivalent mechanism.

### Suggested aggression profiles

| Nearby effective monster support | Combat behaviour |
|---|---|
| 6 or more ordinary monsters | Objective-focused with occasional attacks |
| 3–5 monsters | Balanced movement and combat |
| 1–2 monsters | Increased combat participation |
| No monsters | Frequent opportunistic attacks and active self-defence |

Suggested probability of selecting an optional attack when a valid opportunity exists:

| Supporting monsters | Initial attack probability |
|---|---:|
| 6 or more | 15–25% |
| 3–5 | 30–45% |
| 1–2 | 50–70% |
| None | 70–85% |

These probabilities are suggested balancing targets.

Evaluate them at meaningful decision opportunities, not every rendered frame.

A low monster count must not cause corrupted Aelita to attack enemies through walls, ignore weapon cooldowns or abandon Code XANA indefinitely.

### Mission urgency

As corrupted Aelita approaches the uncorrupted tower, increase the priority of completing Code XANA.

Even when monster support is low, she should not remain indefinitely engaged in combat if she has a legitimate opportunity to enter the tower.

If reinforcements arrive during an engagement, she should recognize the increased support and may disengage to continue towards the objective.

## 5.4 Defensive behaviour

When attacked:

- Identify the attacker through valid perception.
- React after a realistic delay.
- Turn naturally.
- Fire back when appropriate.
- Strafe or dodge.
- Seek cover.
- Move behind supporting monsters.
- Use angel wings strategically.
- Resume mission progress when possible.

Avoid relying exclusively on a fixed-duration retaliation timer against the last attacker.

## 5.5 Cooperation with XANA forces

Corrupted Aelita should:

- Recognize monsters and corrupted warriors as allies.
- Move towards allied protection when pursued.
- Use monsters as defensive screens.
- Allow allies to distract loyal players.
- Avoid blocking allied firing lines.
- Take advantage of openings created by allies.
- Continue towards the tower when allies are handling threats.

She must not become permanently attached to monsters moving away from the objective.

# 6. Ground-first navigation for both Aelita variants

Both loyal AI Aelita and corrupted Aelita must strongly prefer ground-based movement.

Flying must become an occasional strategic action rather than their default navigation method.

## 6.1 Ground navigation priority

Prefer the following transportation options according to safety and mission context:

1. Walking or running along connected terrain.
2. Traversing bridges, corridors, ledges and ordinary navigation routes.
3. Accepting suitable allied vehicle transportation.
4. Using angel wings when flight provides a meaningful advantage.

This is a preference system, not an inflexible sequence.

For example, escaping an immediate lethal threat may justify flight even when a ground route exists.

## 6.2 When to use angel wings

Flight should primarily be used for:

- Crossing gaps without a reasonable ground connection.
- Escaping dangerous monster encirclements.
- Avoiding an imminent Scyphozoa capture.
- Reaching an otherwise difficult elevation.
- Evading dangerous attacks.
- Taking a significant shortcut when mission urgency justifies it.
- Emergency repositioning.

Avoid using wings simply because they are available.

If a reasonable ground path exists and flying provides only a minor time advantage, prefer the ground path.

## 6.3 Ground-path preference calculation

Implement transportation-aware route evaluation.

Consider:

- Estimated ground travel time.
- Estimated aerial travel time.
- Route safety.
- Ability readiness.
- Remaining flight duration.
- Future recharge cost.
- Safe landing opportunities.
- Nearby allied players.
- Available vehicle transportation.
- Current mission urgency.

As a starting guideline, prefer a safe ground route if its expected travel time is no more than approximately 1.5–2 times that of an aerial shortcut.

This threshold must be configurable and adjusted through gameplay testing.

Do not implement a rule requiring all routes to be travelled exclusively on foot.

## 6.4 Loyal AI Aelita ground behaviour

Loyal AI Aelita should particularly prefer ground routes because most fellow players travel along terrain.

She should:

- Walk or run alongside teammates.
- Follow them across connected platforms.
- Avoid flying ahead and abandoning the group.
- Wait for nearby teammates when appropriate.
- Use transportation offered by loyal warriors.
- Land near teammates after necessary aerial movement.

## 6.5 Corrupted Aelita ground behaviour

Corrupted Aelita should generally remain on the ground while approaching the uncorrupted tower.

This enables meaningful interception opportunities.

She should:

- Run along accessible routes.
- Travel alongside supporting monsters or corrupted warriors when beneficial.
- Attack visible players during ground movement.
- Occasionally stop, aim and reattack.
- Use terrain and obstacles for cover.
- Use wings selectively for escape, crossing gaps or important shortcuts.
- Land when aerial movement is no longer necessary.

Do not make her immediately fly high above the map and remain inaccessible to most combatants.

## 6.6 Flight limitations

Before taking flight, evaluate:

- Destination distance.
- Required elevation.
- Remaining ability duration.
- Expected flight time.
- Safe landing locations.
- Alternative ground routes.

Do not begin a flight that cannot reasonably finish before the wings expire.

When the ability approaches expiration:

- Find a safe landing position.
- Descend naturally.
- Land.
- Continue on foot.
- Wait for recharge only when necessary.
- Accept transportation if appropriate.

Never grant AI Aelita unlimited flight or reset her cooldown through AI state transitions.

# 7. Corrupted non-Aelita warriors

Corrupted Odd, Yumi, Ulrich and William must behave like intelligent opposing players.

Their objectives depend on Aelita's corruption status.

## 7.1 Before Aelita is corrupted

Corrupted warriors should assist the Scyphozoa by:

- Attacking warriors protecting Aelita.
- Distracting her defenders.
- Separating her from loyal teammates.
- Blocking escape routes.
- Defending the Scyphozoa during capture.
- Attacking warriors attempting to interrupt corruption.
- Cooperating with ordinary monsters.

During an active Scyphozoa capture, protecting the capture process should become a high-priority objective.

Avoid attacking Aelita in ways that unnecessarily prevent her intended corruption.

## 7.2 After Aelita is corrupted

Corrupted warriors should:

- Escort corrupted Aelita.
- Engage loyal warriors attempting to intercept her.
- Attack pursuers.
- Defend routes and chokepoints.
- Provide covering fire.
- Protect the uncorrupted tower approach.
- Delay players attempting to enter the tower.

Distribute tactical responsibilities dynamically.

Do not make every corrupted warrior follow the same position directly behind Aelita.

## 7.3 Character-specific combat intelligence

### Odd

- Prefer ranged combat.
- Maintain mobility.
- Strafe while firing laser arrows.
- Use his energy shield strategically.
- Avoid unnecessary melee engagements.
- Provide sustained covering fire.

### Yumi

- Maintain medium-range engagement distances.
- Use fan attacks from effective positions.
- Use telekinesis against tactically important targets.
- Reposition after unsuccessful attacks.
- Support allied formations.

### Ulrich

- Close distance intelligently for melee combat.
- Use cover when approaching ranged enemies.
- Use Super Sprint for interception, pursuit or escape.
- Flank targets.
- Retreat and reapproach after missed melee attacks.

### William

- Use powerful sword attacks within their effective ranges.
- Use Super Smoke strategically.
- Protect corrupted Aelita.
- Intercept dangerous loyal warriors.
- Avoid wasting abilities during low-threat periods.

Do not implement identical combat behaviour for all warriors with only different damage values.

# 8. Intelligent monster cooperation

Ordinary monsters should actively cooperate with corrupted warriors, corrupted Aelita and the Scyphozoa.

Implement lightweight tactical coordination.

## 8.1 Shared awareness

Monsters should understand:

- Loyal and corrupted allegiances.
- Aelita's current condition.
- Scyphozoa activity.
- Active capture events.
- Corrupted Aelita's destination.
- Nearby threats.
- Allied entities requiring protection.

Individual attacks must still respect appropriate perception, collision and attack constraints.

## 8.2 Scyphozoa support

While the Scyphozoa approaches Aelita:

- Attack her defenders.
- Obstruct escape routes.
- Pressure surrounding loyal warriors.
- Avoid excessive crowding.
- Avoid obstructing the Scyphozoa or its tentacles.

During capture:

- Prioritize warriors attempting to interrupt it.
- Provide covering fire.
- Force defenders to reposition.

Preserve a fair opportunity for players to rescue Aelita.

## 8.3 Corrupted Aelita support

Monsters should:

- Escort corrupted Aelita when appropriate.
- Engage pursuing warriors.
- Intercept approaching enemies.
- Form temporary defensive screens.
- Protect important routes.
- Avoid obstructing Aelita's ground navigation.
- Never intentionally attack her.

Monsters should not enter tower interiors unless existing mechanics explicitly support it.

## 8.4 Corrupted warrior support

When corrupted warriors engage loyal players, nearby monsters should dynamically provide:

- Focused attacks.
- Ranged support.
- Flanking.
- Interception.
- Distraction.
- Route protection.

Avoid every monster concentrating on the same player without tactical justification.

Allocate roles according to monster type, position, abilities and current mission phase.

# 9. Human-like combat and aiming

AI attacks must not have perfect accuracy.

Implement:

- Gradual body and aiming rotation.
- Horizontal and vertical aim adjustment.
- Imperfect target-motion prediction.
- Consideration of projectile travel time.
- Attacks after sufficient alignment.
- Aim correction after misses.
- Repositioning when attacks are obstructed.

Every attack must use the normal projectile, melee, collision and damage systems.

Suggested angular aiming errors:

| Situation | Suggested variation |
|---|---:|
| Stable short-range attack | 1–3 degrees |
| Moving or medium-range attack | 3–6 degrees |
| Difficult long-range attack | 5–10 degrees |

Tune according to actual weapons and gameplay.

After missing, the AI should be capable of:

- Correcting its aim.
- Reacquiring the target.
- Waiting for cooldown.
- Repositioning.
- Attempting another attack.
- Changing strategy.

Melee warriors should intelligently adjust their timing, facing and distance instead of receiving inappropriate projectile-style aiming errors.

AI warriors should also occasionally strafe, back away, jump, seek cover and dodge visible attacks.

Avoid perfect evasion or privileged knowledge of future projectile trajectories.

# 10. Human-like movement and animation

Remove robotic movement.

Implement appropriate movement states:

- Idle.
- Walk.
- Jog.
- Run.
- Sprint.
- Strafe.
- Backpedal.
- Turn.
- Jump.
- Fly.
- Land.
- Ride.
- Attack preparation.
- Attack recovery.
- Object interaction.

## 10.1 Acceleration and deceleration

AI warriors should not constantly move at the same velocity.

Movement speed should depend on:

- Distance to destination.
- Current objective.
- Danger.
- Terrain.
- Turning requirements.
- Attack state.
- Special ability duration.
- Nearby teammates.
- Movement mode.

Use acceleration-limited movement and appropriate damping.

Do not introduce random position jitter.

## 10.2 Turning

Implement angular velocity limits.

For significant direction changes:

- Rotate naturally.
- Reduce speed.
- Adjust animation and foot placement.
- Briefly stop during particularly sharp turns when appropriate.
- Accelerate again after alignment.

A 180-degree turn must not occur instantaneously.

Separate body orientation, movement direction and aiming direction where appropriate.

## 10.3 Short pauses

Introduce context-dependent pauses when:

- Selecting routes.
- Searching for enemies.
- Turning sharply.
- Waiting for teammates.
- Preparing attacks.
- Entering towers.
- Approaching lifts and terminals.
- Mounting or dismounting vehicles.

Suggested duration: approximately 0.1–0.5 seconds.

Do not introduce excessive artificial delays.

## 10.4 Navigation and animation quality

Implement path smoothing, arrival steering, obstacle avoidance and stuck detection.

Avoid:

- Abrupt waypoint turns.
- Repeated oscillation.
- Excessive zigzagging.
- Running against walls.
- Unnecessary teleportation.
- Sliding feet.
- Running animations while stationary.
- Abrupt animation resets.
- Floating above terrain.
- Incorrect flight-to-ground transitions.

Animation speed should correspond to actual movement speed.

Use smooth animation blending.

# 11. Special ability duration and recharge

Increase special ability recharge times, particularly Aelita's angel wings.

Inspect existing values before changing them.

Suggested starting parameters:

| Warrior | Ability | Active duration | Recharge |
|---|---|---:|---:|
| Aelita | Angel Wings | 8–12 s | 25–35 s |
| Odd | Energy Shield | 3–5 s | 15–22 s |
| Yumi | Telekinesis | Existing appropriate effect | 18–25 s |
| Ulrich | Super Sprint | 3–5 s | 15–22 s |
| William | Super Smoke | 4–6 s | 20–30 s |

Preserve the fundamental functionality of each ability.

Recharge should normally begin after an ability ends or is consumed.

Instantaneous abilities should recharge after successful activation.

Prevent cancellation or repeated activation from bypassing recharge.

Centralize duration and recharge configuration.

## 11.1 Shared human and AI restrictions

AI-controlled warriors must obey the same ability restrictions as human-controlled warriors.

Every AI warrior must understand:

- Whether its ability is ready.
- Remaining active duration.
- Recharge duration.
- Tactical activation value.
- Whether the intended action can finish before expiration.
- Whether conserving the ability is preferable.

Do not allow AI navigation routines to bypass ability limitations.

## 11.2 Intelligent ability use

- Aelita conserves wings for strategically important flights.
- Odd conserves his shield for dangerous attacks.
- Yumi uses telekinesis on important targets.
- Ulrich uses Super Sprint for meaningful pursuit, interception or escape.
- William uses Super Smoke for tactical repositioning or evasion.

Do not activate abilities merely because they are available.

## 11.3 Ability HUD

Display:

- Ability ready.
- Active duration remaining.
- Ability recharge.
- Recharge progress and remaining time.

Ensure the HUD reflects actual gameplay state.

# 12. Shared vehicle transportation for Aelita

Aelita must be capable of riding as a passenger with any eligible warrior who offers transportation.

This applies to human-controlled Aelita, loyal AI Aelita and corrupted Aelita where allegiance permits.

Preserve vehicle ownership.

Supported vehicles:

- Odd's Overboard.
- Ulrich's Overbike.
- Yumi's Overwing.
- William's Black Manta.

## 12.1 Ride offers

When a warrior is using their vehicle and Aelita is nearby:

- Provide a contextual offer interaction.
- Allow human Aelita to accept or decline.
- Allow AI Aelita to evaluate the offer.
- Expire unanswered offers.
- Invalidate offers when participants separate, the driver dismounts or the vehicle is destroyed.
- Avoid repeated intrusive notifications.

Support desktop and mobile controls.

## 12.2 AI ride acceptance

AI Aelita should consider:

- Driver allegiance.
- Vehicle condition.
- Current danger.
- Current HP.
- Destination distance.
- Vehicle movement direction.
- Ground-route feasibility.
- Wing availability and recharge.
- Whether transportation helps her remain with teammates.

Loyal AI Aelita should generally accept useful rides from loyal players.

Corrupted Aelita may accept transportation from allied corrupted warriors.

AI-controlled corrupted vehicle owners should also be capable of offering appropriate transportation.

Reject hostile or unsuitable offers.

## 12.3 Mounting and passenger animation

The vehicle should slow down or stop appropriately.

Aelita should approach, align with the passenger location, perform a short mounting movement and transition into a riding pose.

Avoid teleportation into the driver.

Implement vehicle-specific passenger positions:

- Overboard: balancing behind Odd.
- Overbike: appropriate seated or supported posture behind Ulrich.
- Overwing: stable passenger position compatible with the platform.
- Black Manta: suitable position behind or near William, avoiding animated wings and body clipping.

Inspect existing vehicle geometry and adjust passenger sockets as necessary.

## 12.4 Passenger mechanics

- Driver retains movement control.
- Aelita remains a separate warrior entity.
- Driver and passenger retain their individual HP.
- Preserve the vehicle HP and existing damage absorption mechanics.
- Explicitly define consistent passenger damage handling.
- Aelita cannot activate wings while mounted.
- Wing recharge continues normally.
- Synchronize passenger position and orientation.
- Prevent duplicate attachment or unauthorized mounting.

Passenger energy-field attacks may be supported if they remain fair, visually appropriate and subject to normal attack restrictions.

## 12.5 Dismounting

Support:

- Voluntary dismounting.
- Driver-requested dismounting.
- Destination arrival.
- Tower arrival.
- Vehicle destruction.
- Driver devirtualization.
- Driver corruption.
- Aelita corruption.

Use safe nearby dismount positions when available.

For aerial emergencies, apply appropriate falling physics and permit wings only if available.

Do not grant free flight or arbitrary teleportation to safety.

## 12.6 Transportation coordination

AI Aelita should recognize an approaching vehicle offering transportation, move towards a boarding location, suspend conflicting navigation actions, board and remain mounted while useful.

She should dismount when necessary to remain with teammates or complete the mission.

# 13. Increased tower separation

Increase the distance between the corrupted and uncorrupted towers in:

- Desert Sector.
- Mountain Sector.
- Ice Sector.
- Forest Sector.

Preserve randomized selection from validated candidate locations.

## 13.1 Placement requirements

Both towers should:

- Occupy distant sector regions.
- Require meaningful traversal.
- Create escort and interception opportunities.
- Remain accessible to all relevant warriors.
- Maintain valid entrances, interiors, lifts and terminals.
- Support reliable AI navigation.

Evaluate actual navigable travel distance and expected travel time, not only Euclidean distance.

Suggested starting targets:

- Prefer pairs in the upper 15–25% of valid navigable separations.
- Aim for 75–90% of the maximum practical sector separation.

Use sector-specific constraints.

## 13.2 Outside-ground tower placement

A tower may be placed slightly outside or beside the primary ground geometry if it remains legitimately accessible.

Possible access structures include:

- Connected floating platforms.
- Narrow bridges.
- Accessible ledges.
- Suspended walkways.
- Appropriate transfer mechanisms.
- Terrain extensions.
- Safe aerial approaches accompanied by non-flight access routes.

Every tower must have a legitimate ground-access route or equivalent standard traversal mechanism.

Access must not depend exclusively on:

- Angel wings.
- A specific vehicle.
- An available special ability.
- Invisible teleportation.
- Jumping into the Digital Sea.

All loyal warriors must be capable of intercepting corrupted Aelita at the destination.

## 13.3 Sector aesthetics

Integrate new tower sites with the existing environment:

- Desert: rocky plateaus and distant ledges.
- Mountain: elevated formations and connected rocky platforms.
- Ice: frozen bridges and separated ice formations.
- Forest: branching paths and separated forest platforms.

Avoid identical generic structures in every sector.

Preserve functioning Carthage layouts unless shared navigation changes require fixes.

## 13.4 Initial player placement

Preserve distant initial spawning from the corrupted tower.

Verify that:

- The team does not start immediately beside the uncorrupted tower.
- Both objectives remain reachable.
- Initial spawning supports human and AI movement.
- Dynamic monsters continue spawning near loyal warriors.
- New layouts remain compatible with ground-first navigation.

# 14. Intelligent route planning

Separate high-level route planning from local movement control.

Route selection should consider:

- Ground accessibility.
- Travel time.
- Threats.
- HP.
- Allied support.
- Team cohesion.
- Available transportation.
- Special ability readiness.
- Flight duration and recharge.
- Mission urgency.

Do not always choose the geometrically shortest path.

Allow route changes when circumstances change.

Implement stuck recovery using:

- Local route recalculation.
- Alternate waypoints.
- Backing away.
- Turning and reapproaching.
- Alternative ground routes.
- Available abilities.
- Transportation opportunities.

Avoid visible teleportation except when necessary to resolve exceptional invalid game states.

# 15. Human-like tower interactions

AI Aelita and corrupted Aelita should interact with towers naturally.

## Entering

1. Identify the entrance.
2. Approach a legitimate access route.
3. Decelerate.
4. Align with the doorway.
5. Briefly stop or prepare.
6. Enter.
7. Resume movement inside.

## Using the lift

1. Approach the lift.
2. Slow down.
3. Correct positioning.
4. Activate the lift.
5. Maintain a suitable standing pose.
6. Wait for arrival.
7. Step off naturally.

## Accessing the terminal

1. Approach the terminal.
2. Decelerate.
3. Stop at the correct interaction distance.
4. Turn towards the terminal.
5. Perform a short preparation animation.
6. Begin code entry.
7. Maintain the appropriate interaction pose.
8. Complete the objective.

Preserve existing Code Lyoko and Code XANA durations and interruption rules.

Do not allow interaction from unrealistic distances, movement through walls or unnecessary teleportation.

# 16. AI difficulty and fairness

Implement configurable behavioural competence.

Difficulty may affect:

- Reaction time.
- Aiming accuracy.
- Target prediction.
- Defensive movement.
- Tactical cooperation.
- Ability usage.
- Target selection.
- Risk tolerance.
- Decision frequency.

Suggested profiles:

| Parameter | Easy | Normal | Hard |
|---|---|---|---|
| Reaction | Slower | Moderate | Faster |
| Aim | Less accurate | Human-like | Skilled |
| Cooperation | Basic | Moderate | Strong |
| Ability use | Occasionally wasteful | Strategic | Highly strategic |
| Defensive movement | Limited | Regular | Advanced |

Even Hard difficulty must not grant perfect aim, omniscience, unlimited abilities or impossible reactions.

AI entities must not:

- Ignore cooldowns.
- Ignore duration restrictions.
- Attack through walls.
- Instantly rotate.
- Move at impossible speeds.
- Ignore collisions.
- Automatically dodge every attack.
- Instantly collect distant pickups.
- Guarantee successful attacks.
- Exploit AI-only gameplay shortcuts.

AI competence should come from better decisions.

# 17. Additional tactical improvements

## 17.1 Threat assessment

Calculate dynamic threat scores using:

- Distance.
- Attack strength.
- Recent damage.
- Threats to Aelita.
- Threats to the Scyphozoa.
- Route obstruction.
- Enemy vulnerability.
- Allied support.

## 17.2 Target commitment

Use short commitment periods, decision hysteresis and meaningful switching thresholds.

Avoid switching targets every few frames.

## 17.3 Cooperative spacing

Prevent warriors and monsters from:

- Standing inside each other.
- Occupying identical firing positions.
- Blocking allied paths.
- Surrounding allies so tightly that they cannot move.
- Obstructing Aelita's tower approach.

## 17.4 Focus fire and friendly-fire awareness

Allow useful coordinated attacks without unnecessary concentration on a single player.

Respect existing friendly-fire rules and account for allies in attack directions.

## 17.5 Optional teammate commands

Consider lightweight commands for influencing loyal AI Aelita:

- Follow me.
- Regroup.
- Help attack.
- Move towards the tower.
- Wait here.
- Offer transportation.

Commands should influence priorities without overriding essential self-preservation and mission logic.

## 17.6 Contextual notifications

Provide concise notifications such as:

- Aelita is regrouping.
- Aelita is assisting your attack.
- Aelita is following the team.
- Aelita needs protection.
- Aelita accepted your ride.
- Aelita's wings are recharging.
- Aelita is approaching the tower.
- Corrupted warrior is defending the Scyphozoa.
- XANA forces are escorting corrupted Aelita.

Avoid excessive HUD clutter.

## 17.7 Developer debugging

Create an optional developer-only overlay displaying:

- Current AI state.
- Current objective.
- Selected target.
- Field of view.
- Recently observed threats.
- Navigation route.
- Ground and aerial route costs.
- Team cohesion distance.
- Nearby effective monster support.
- Corrupted Aelita's aggression level.
- Movement velocity.
- Tactical role.
- Ability duration and recharge.
- Stuck detection.

Disable the overlay during normal gameplay.

# 18. Multiplayer synchronization and AntSDR constraints

WaveLink operates over a constrained SDR communications architecture.

Maintain host-authoritative AI decisions and gameplay state.

The host should control:

- AI decisions.
- AI movement.
- AI attacks.
- Ability activation and cooldowns.
- Tactical assignments.
- Corrupted warrior behaviour.
- Monster cooperation.
- Ride offers and acceptance.
- Passenger attachment.
- Tower placement.
- Mission progression.

Remote clients should reproduce and interpolate authoritative state.

Transmit only gameplay-relevant information, including:

- Entity position and orientation.
- Movement state.
- Attack events.
- Ability activation and expiration.
- Vehicle and passenger identities.
- Mounting and dismounting events.
- Tower interactions.
- Mission-critical state changes.

Do not transmit complete AI decision trees, continuous perception calculations or every navigation waypoint.

Generate purely visual animation transitions locally where possible.

Preserve message priorities and minimize redundant transmissions.

Handle packet loss, delays, duplication and out-of-order updates without producing conflicting states, duplicated passengers or invalid entity positions.

Ensure consistent behaviour for hosts, remote players and spectators.

# 19. Performance optimization

Separate tactical decisions from movement and rendering updates.

Suggested initial frequencies:

| Subsystem | Update frequency |
|---|---:|
| Movement simulation | Existing simulation frequency |
| Local steering | 15–30 Hz |
| Perception | 5–10 Hz |
| Tactical decisions | 2–5 Hz |
| Group coordination | 1–2 Hz |
| Global path planning | Event-driven |

Treat these as configurable engineering targets.

Avoid performing complete route searches and expensive perception checks for every entity on every rendered frame.

Use suitable caching, spatial partitioning, staggered updates and shared tactical information.

Profile performance and preserve responsive combat.

# 20. Preserve existing functionality

Do not regress:

- Scyphozoa geometry and long articulated tentacles.
- Physical capture, corruption and release animations.
- Corrupted warrior appearances.
- Virtualization and devirtualization animations.
- Character switching.
- Spectator selection.
- Three-respawn limit.
- Match-wide one-time warrior selection.
- Corrupted warrior defeat and recovery.
- Corrupted Aelita's HP increase.
- Dynamic monster spawning.
- Randomized tower placement.
- Victory and defeat conditions.
- Existing weapons.
- Existing special ability functionality.
- Vehicle ownership and HP.
- Terrain collisions.
- Digital Sea behaviour.
- Multiplayer synchronization.
- Mobile controls.
- PvP last-warrior-standing mode.
- WaveLink radio and chat functionality.

Integrate with existing systems instead of bypassing them.

# 21. Testing requirements

Perform automated regression testing and actual gameplay testing.

## 21.1 Loyal AI Aelita

Verify:

- Active combat participation before tower accessibility.
- Continued teammate support after tower accessibility.
- Ground-first route selection.
- Appropriate proximity to loyal players.
- Regrouping when separated.
- Briefly waiting for slower teammates.
- Appropriate behaviour when players split into groups.
- Independent mission continuation when no loyal human players remain.
- Realistic aiming, missed attacks and reattacks.
- Strategic wings usage.
- Appropriate ride acceptance.
- Scyphozoa avoidance.
- Natural tower interactions.
- Eventual mission completion.

Specifically test that she does not automatically activate wings and abandon teammates when the red tower becomes accessible.

## 21.2 Corrupted Aelita

Verify:

- Preference for connected ground routes.
- Selective use of angel wings.
- Progress towards the uncorrupted tower.
- Opportunistic attacks against visible loyal warriors.
- Increasing aggression as local monster support decreases.
- Increased combat participation when only one or two monsters remain.
- Appropriate self-defence when no monsters remain.
- Reduced combat responsibility when reinforcements arrive.
- Appropriate cooperation with corrupted warriors.
- Respect for perception and cooldown limitations.
- Natural turning, speed variation and pauses.
- Reliable tower navigation.
- Legitimate interception opportunities.

Test identical scenarios with high, medium, low and zero monster support.

Use multiple simulation seeds to verify that attack frequency changes statistically in the intended direction.

Also test cases where many monsters exist globally but none can effectively support corrupted Aelita locally.

Ensure low monster support never causes permanent objective abandonment.

## 21.3 Corrupted warriors

Test every corrupted warrior for:

- Character-specific combat behaviour.
- Scyphozoa protection.
- Cooperation with monsters.
- Assistance during capture.
- Escorting corrupted Aelita.
- Appropriate targeting.
- Missed attacks and reattacks.
- Defensive repositioning.
- Ability usage and recharge.
- Vehicle usage where applicable.
- Correct defeat and recovery.

## 21.4 Monster coordination

Verify:

- Recognition of corrupted allies.
- Assistance to corrupted warriors.
- Scyphozoa protection.
- Corrupted Aelita escort.
- Appropriate target distribution.
- Cooperative spacing.
- Avoidance of allied navigation obstruction.
- Fair opportunities for loyal players.

## 21.5 Shared vehicles

Test transportation with every eligible vehicle owner.

Include:

- Human Aelita and human driver.
- AI Aelita and human driver.
- Corrupted Aelita and corrupted AI driver.
- Offer rejection and expiration.
- Mounting.
- Passenger poses.
- Ground and aerial movement.
- Vehicle destruction.
- Driver or passenger corruption.
- Driver devirtualization.
- Voluntary and emergency dismounting.
- Tower arrival.
- Multiplayer synchronization.

## 21.6 Special abilities

For every warrior, test:

- Activation.
- Active duration.
- Expiration.
- Recharge.
- Repeated activation attempts.
- Human and AI usage.
- Corrupted AI usage.
- Vehicle interactions.
- Tower interactions.
- Respawning.
- Character switching.

Confirm that AI cannot bypass cooldowns or duration restrictions.

## 21.7 Tower placement and ground navigation

Test all permitted randomized tower pairs in Desert, Mountain, Ice and Forest.

Measure:

- Euclidean separation.
- Navigable distance.
- Ground travel time.
- Flight-assisted travel time.
- Accessibility during ability recharge.
- Accessibility without vehicles.
- AI navigation success.
- Interception opportunities.
- Initial spawn distance.

Verify that every permitted tower location has a legitimate route usable by ordinary warriors.

## 21.8 Multiplayer

Test all supported station counts and spectators.

Verify:

- Consistent mission state.
- AI positions and movement.
- Ability effects.
- Attack synchronization.
- Passenger attachment.
- Tower locations.
- Corrupted warrior cooperation.
- Mission outcomes.
- Behaviour during packet loss.
- Acceptable radio traffic.

## 21.9 Performance

Measure:

- Frame rate.
- Frame times.
- AI CPU usage.
- Pathfinding cost.
- Perception cost.
- Memory usage.
- Network traffic.
- Long-duration match stability.

Compare against the previous working version and resolve significant regressions.

# 22. Implementation order

## Milestone 1 — Shared AI architecture

- Inspect existing systems.
- Implement shared decision-making.
- Implement perception and memory.
- Implement tactical evaluation.
- Establish debugging tools.

## Milestone 2 — Movement and combat

- Implement acceleration and deceleration.
- Implement natural turning.
- Improve animation blending.
- Implement aiming imperfections and reattacks.
- Improve local navigation.

## Milestone 3 — Abilities and ground-first navigation

- Centralize ability timing.
- Increase recharge durations.
- Remove AI ability bypasses.
- Implement cooldown-aware flight planning.
- Implement ground-route preferences for both Aelita variants.

## Milestone 4 — Loyal and corrupted AI

- Implement loyal AI Aelita team cohesion.
- Implement combat assistance before and after tower accessibility.
- Implement corrupted Aelita opportunistic combat.
- Implement local-monster-support-based aggression.
- Implement character-specific corrupted warrior behaviour.
- Improve tower interactions.

## Milestone 5 — XANA tactical coordination

- Implement monster cooperation.
- Implement Scyphozoa protection.
- Implement corrupted Aelita escort.
- Implement corrupted warrior support.
- Implement tactical role distribution.

## Milestone 6 — Shared transportation

- Implement ride offers.
- Implement AI acceptance and offering.
- Implement mounting and passenger poses.
- Implement dismounting.
- Integrate networking.

## Milestone 7 — Sector layout

- Expand and validate tower candidate locations.
- Increase tower separation.
- Add legitimate access routes.
- Update navigation.
- Validate spawning and interception opportunities.

## Milestone 8 — Integration and verification

- Run automated tests.
- Test solo and multiplayer gameplay.
- Test spectators.
- Test all affected sectors.
- Balance AI behaviour.
- Tune cooldowns.
- Optimize performance.
- Resolve bugs.
- Update documentation.

Complete all milestones rather than stopping at a prototype.

# 23. Final acceptance criteria

The upgrade is successful only when:

- Loyal AI Aelita behaves like a cooperative player.
- She actively assists teammates before and after tower accessibility.
- She generally remains near loyal human-controlled warriors.
- She does not unnecessarily abandon teammates to reach the tower.
- Both loyal and corrupted Aelita prefer ground routes.
- Flying is used strategically rather than continuously.
- Corrupted Aelita attacks visible players opportunistically.
- Corrupted Aelita becomes more aggressive when local monster support decreases.
- Corrupted Aelita reduces combat responsibility when sufficient reinforcements arrive.
- Her increased aggression does not permanently distract her from Code XANA.
- Corrupted warriors actively support the Scyphozoa or corrupted Aelita.
- Monsters cooperate with corrupted warriors.
- AI attacks can miss and be reattempted.
- AI movement includes realistic speed changes, acceleration, deceleration and turning.
- Tower interactions include natural positioning and short pauses.
- Angel wings and other abilities have meaningful recharge durations.
- Human and AI warriors obey equivalent ability restrictions.
- Aelita can ride as a passenger with every eligible warrior.
- AI Aelita intelligently accepts appropriate transportation.
- Passenger movement and animations are synchronized.
- Towers are substantially farther apart in Desert, Mountain, Ice and Forest.
- Every tower remains legitimately accessible without requiring angel wings or a particular vehicle.
- AI navigation remains reliable.
- Existing visual and gameplay systems remain intact.
- Multiplayer synchronization remains reliable.
- Performance remains acceptable.
- PvP and unrelated WaveLink functionality remain operational.

# 24. Final deliverables

Provide:

1. A summary of implemented modifications.
2. A list of modified project files.
3. An explanation of the new AI architecture.
4. Details of ground-first navigation and team cohesion.
5. Details of corrupted Aelita's adaptive aggression.
6. A description of monster and corrupted warrior cooperation.
7. Final ability durations and recharge values.
8. Passenger transportation mechanics.
9. Tower-location changes and measured separation distances.
10. Network protocol changes, if any.
11. Automated test results.
12. Live gameplay test results.
13. AI behaviour and performance measurements.
14. Remaining known limitations.
15. Updated project documentation.

Distinguish fully tested functionality from features that could not be completely verified.

Treat all suggested numerical parameters as configurable starting values and tune them through gameplay testing.

Do not claim successful verification without actually testing the corresponding functionality.

Implement this as a complete gameplay intelligence and realism upgrade, not a collection of superficial scripted behaviours.

Begin by inspecting the current working project and proceed through implementation, integration, balancing and verification.
