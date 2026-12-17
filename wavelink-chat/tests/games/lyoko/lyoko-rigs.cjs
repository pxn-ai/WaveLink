// Exercise the shipped Three.js loader, skinning and animation without a browser or GPU.
// Bitmap decoding and canvas draw calls are the only rendering operations stubbed here.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "../../../wavelink/web/static");

global.window = global;
global.self = global;
global.addEventListener = () => {};
global.createImageBitmap = async () => ({width: 1, height: 1, close() {}});
global.document = {createElement: () => ({getContext: () => ({
  createRadialGradient: () => ({addColorStop() {}}), fillRect() {},
})})};

for (const file of ["vendor/three.min.js", "vendor/GLTFLoader.js", "lyoko-world.js", "lyoko-physics.js", "lyoko-nav.js", "lyoko-vehicles.js",
                    "lyoko-encounters.js", "lyoko-director.js", "lyoko-mission.js", "lyoko-scyphozoa.js", "lyoko-avatar.js", "lyoko.js"]) {
  vm.runInThisContext(fs.readFileSync(path.join(root, file), "utf8"), {filename: file});
}
const fetchBlob = global.fetch;
global.fetch = (url, opts) => {
  if (typeof url === "string" && url.startsWith("/static/")) {
    return Promise.resolve(new Response(fs.readFileSync(path.join(root, url.slice(8)))));
  }
  if (String(url.url || url).startsWith("blob:")) return fetchBlob(url, opts);
  throw Error("Unexpected model request " + url);
};
loadWorldObject = async name => {
  const reply = await fetch("/static/models/lyoko/" + name + ".glb");
  return (await new THREE.GLTFLoader().parseAsync(await reply.arrayBuffer(), "")).scene;
};

async function main() {
  const st = LYOKO.state = {grad: makeToonGradient(), disposables: [], monsters: [], warriors: [],
    projectiles: [], voxels: [], fxPulses: [], pickups: [], elapsed: 1};
  for (const char of LY_CHARS) {
    const model = await LYOKO.loadModel(char.slug);
    assert.equal(model.source, "glb", char.name);
    const kind = OWN_VEHICLE[char.id];
    if (kind == null) continue;
    st.warriors = [{charId: char.id, model, x: 0, y: 0, z: 0, alive: true, vehicleT: 1,
      vx: 0, vz: 0, yaw: Math.PI, grounded: true}];
    await Promise.all([st.boardAsset, st.mantaAsset]);
    for (let frame = 0; frame < 20; frame++) stepVisuals(st, 1/60);
    model.root.updateMatrixWorld(true);
    assert.equal(model.activeAction, model.actions.ride);
    const vehicle = model.hover.userData.vehicles[kind];
    const box = new THREE.Box3().setFromObject(vehicle, true);
    assert(!box.isEmpty() && box.max.z-box.min.z > 1.5);
    if (kind === 0 || kind === 2 || kind === 4) {
      const boots = new THREE.Box3().setFromObject(model.rider.children[0], true).min.y;
      for (const side of ["L", "R"]) {
        const foot = model.root.getObjectByName("foot" + side).getWorldPosition(new THREE.Vector3());
        foot.y += .4;
        const hits = new THREE.Raycaster(foot, new THREE.Vector3(0,-1,0)).intersectObject(vehicle, true);
        assert(hits.length && Math.abs(hits[0].point.y-boots)<.07, char.name+" stands on the deck");
      }
    }
    if (kind===4) {
      for (const [side,sign] of [["L",1],["R",-1]]) {
        const hand=model.root.getObjectByName("hand"+side).getWorldPosition(new THREE.Vector3());
        assert(hand.distanceTo(new THREE.Vector3(sign*.37,1.61,1.42))<.07,"William holds both reins");
      }
      const hull=new THREE.Box3().setFromObject(vehicle.userData.manta,true);
      const size=hull.getSize(new THREE.Vector3());
      assert(size.z>size.x && hull.max.z>3,"Manta nose and tail run in the travel direction");
    }
    if (kind === 1 || kind === 2) {
      for (const [side, sign] of [["L", 1], ["R", -1]]) {
        const grip = kind===1 ? [sign*.36,1.12,.33] : [sign*.34,1.17,.40];
        const wrist = model.root.getObjectByName("hand"+side).getWorldPosition(new THREE.Vector3());
        assert(wrist.distanceTo(new THREE.Vector3(...grip)) < .09, char.name+" reaches both grips");
      }
    }
  }
  for (const def of LY_MON_DEFS) {
    const model = await LYOKO.loadModel(def.slug);
    assert.equal(model.source, "glb", def.name);
    const m = {type: def.type, id: 16, hp: def.hp, model, mesh: model.root,
      x: 0, y: def.yOff, z: 0, yaw: 0};
    prepareMonsterArt(model, m);
    if ([1,4,5].includes(def.type)) assert.equal(m.parts.legs.length, 4, def.name);
    if (def.type === 1) assert(m.parts.turret);
    if (def.type === 3) assert(m.parts.core && m.parts.shells.length === 2);
    if ([2,6,7].includes(def.type)) assert(m.parts.morphs.length);
    beginMonsterCast(m, monsterAttackChoice(st,m,{y:0},12), {x:0,y:1,z:10}, 0);
    m.cast.time = LY_ATTACKS[m.cast.name][0]*.8;
    poseMonster(st,m,1/60,.03);
    model.root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model.root, true);
    assert(m.parts.charge.visible && bounds.min.toArray().every(Number.isFinite), def.name);
  }
  await checkScyphozoa(st);
  await checkAvatarEffects(st);
  console.log("PASS five warrior GLBs, four fitted mounts, eight patrol monsters, the Scyphozoa capture rig and avatar effects");
}

const finite = q => [q.x, q.y, q.z, q.w].every(Number.isFinite);

// The Scyphozoa: eight measured tentacles about four units long, NaN-safe animation and a
// staged IK capture whose contacts land on the victim's own skeleton and stay outside it.
async function checkScyphozoa(st) {
  const model = await LYOKO.loadModel(LY_CHARS[1].slug, {targetHeight: 1.80});
  const captive = {seat: 0, charId: 1, x: 3, y: LY_COOP.lift, z: 1, alive: true, hp: 100, model, yaw: Math.PI, facing: 0,
    vx: 0, vy: 0, vz: 0, grounded: false};
  model.root.position.set(captive.x, captive.y, captive.z);
  Object.assign(st, {webgl: true, isHost: true, scene: new THREE.Scene(), exterior: new THREE.Group(), warriors: [captive],
    allyAelita: null, orphans: [], mission: newLyokoMission(), elapsed: 1, seed: 7});
  await loadScyphozoa(st);
  const art = st.scyArt;
  assert(art && !art.root.visible, "Scyphozoa loads hidden");
  assert.equal(art.tentacles.length, 8, "eight tentacle chains");
  assert.equal(new Set(art.tentacles.map(c => c.phase)).size, 8, "each tentacle has its own phase");
  const strands = art.materials.filter(m => m.customProgramCacheKey() === "scy-strand-transfer-v2");
  assert.equal(strands.length, 1, "only the translucent strand mesh gets the feather shader");
  assert(strands[0].transparent && !strands[0].depthWrite && strands[0].userData.baseOpacity < 1);
  // Verify the hook is applied rather than just checking a program label.
  const shader = {uniforms:{},fragmentShader: "#include <opaque_fragment>"};
  strands[0].onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /scyStrandFacing/);
  assert.equal(shader.uniforms.transfer.value,0);
  const shell=art.materials.find(m=>m.customProgramCacheKey()==="scy-shell-v1");
  const surface={fragmentShader:"#include <opaque_fragment>"};
  shell.onBeforeCompile(surface);
  assert.match(surface.fragmentShader,/diffuseColor.a\/max/);

  for (const c of art.tentacles) {
    assert.equal(c.bones.length, 7, c.key + " has seven bones");
    assert(c.total > 3.6 && c.total < 4.4, c.key + " is about four units long (" + c.total.toFixed(2) + ")");
  }
  assert.deepEqual([...new Set(art.tentacles.map(c => c.role))].sort(), ["arms", "head", "hips", "waist"]);
  Object.assign(st.mission,{phase:LY_PHASE.reaching,target:1,age:LY_COOP.reachTime*.94,
    sx:captive.x,sy:captive.y+SCY.holdHeight,sz:captive.z-SCY.holdBack,heading:0});
  const arm=captive.model.root.getObjectByName("upperArmL");
  const unposed=arm.quaternion.clone();
  const initialFeet=captive.y;
  applyCapturePose(st,captive,1/60);
  assert(arm.quaternion.angleTo(unposed)>.08 && captureWeight(st,captive)<.5,"late reach braces the shoulders before restraining");
  assert.equal(captive.y,initialFeet,"the visual grapple does not lift the physics actor");
  assert(captive.model.poseSamples.some(x=>x.bone===arm && x.rotation.angleTo(unposed)<.001));
  Object.assign(st.mission,{phase:LY_PHASE.grabbing,age:.32});
  for(let i=0;i<60;i++) animateScyphozoa(st,1/60);
  assert(art.flare?.every(r=>r.visible && r.material.opacity>.1),"warm bands around the first contact");
  // Hold geometry exactly as the host places it: behind and above the suspended victim.
  Object.assign(st.mission, {phase: LY_PHASE.grabbing, target: 1, age: 2,
    sx: captive.x, sy: captive.y - LY_COOP.lift + LY_COOP.lift + SCY.holdHeight, sz: captive.z - SCY.holdBack, heading: 0});
  for (const dt of [NaN, 0, undefined, -1, Infinity]) animateScyphozoa(st, dt);
  for (let i = 0; i < 90; i++) {
    st.elapsed += 1/60;
    applyCapturePose(st, captive, 1/60);
    animateScyphozoa(st, 1/60);
  }
  assert(art.root.visible, "visible while holding");
  const tubes=art.root.getObjectByName("Scyphozoa strands");
  assert(tubes && tubes.geometry.attributes.position.array.every(Number.isFinite));
  assert(shader.uniforms.transfer.value>.95,"strands light up during transfer");
  for (const c of art.chains) for (const b of c.bones) assert(finite(b.quaternion), c.key + " stays finite");
  const anchors = victimAnchors(st, captive);
  art.root.updateMatrixWorld(true);
  for (const c of art.tentacles) {
    readChainJoints(c);
    const tip = c.joints[c.joints.length - 1];
    const goal = captureTargets(c, anchors, new THREE.Vector3(st.mission.sx, st.mission.sy + scyRootOffset(), st.mission.sz)).tip;
    if (process.env.RIG_DEBUG) console.log("  ", c.key, c.role, "tip error", tip.distanceTo(goal).toFixed(3));
    assert(tip.distanceTo(goal) < .45, `${c.key} (${c.role}) reaches its contact: ${tip.distanceTo(goal).toFixed(2)}`);
    // No joint passes through the torso column.
    for (const j of c.joints) {
      const inside = j.y > anchors.body.y0 + .05 && j.y < anchors.body.headY && Math.hypot(j.x - anchors.body.x, j.z - anchors.body.z) < anchors.body.r * .8;
      assert(!inside, c.key + " stays outside the body");
    }
  }
  // Head contacts sit beside the head, not over the face.
  for (const c of art.tentacles.filter(c => c.role === "head")) {
    const tip = c.joints[c.joints.length - 1];
    assert(Math.abs(tip.clone().sub(anchors.head).dot(anchors.right)) > .08, "temple contact, not the face");
  }
  // Transfer pulses run during the hold.
  assert(art.pulses.some(p => p.sprite.visible), "transfer pulses travel to the head contacts");
  Object.assign(st.mission,{phase:LY_PHASE.possessed,age:.2});
  captive.corrupt=true;
  assert(captureWeight(st,captive)>0 && captureWeight(st,captive)<1);
  for(let i=0;i<18;i++) animateScyphozoa(st,1/60);
  assert(art.flare.every(r=>!r.visible) && art.pulses.every(p=>!p.sprite.visible),"transfer effects stop on release");
  st.mission.age=LY_COOP.release+.01;
  assert.equal(captureWeight(st,captive),0);
  // Leaving: the body fades out once the mission no longer needs it.
  Object.assign(st.mission, {phase: LY_PHASE.waiting, age: 0});
  for (let i = 0; i < 90; i++) { st.elapsed += 1/60; animateScyphozoa(st, 1/60); }
  assert(!art.root.visible, "fades out when idle");
}

// Virtualization and devirtualization run on per-entity material clones; corruption is an
// isolated per-entity status effect.
async function checkAvatarEffects(st) {
  const a = await LYOKO.loadModel(LY_CHARS[2].slug, {targetHeight: 1.80});
  const b = await LYOKO.loadModel(LY_CHARS[2].slug, {targetHeight: 1.80});
  const wa = {seat: 0, charId: 2, x: 0, y: 0, z: 0, alive: true, facing: 0, model: a};
  const wb = {seat: 1, charId: 2, x: 4, y: 0, z: 0, alive: true, facing: 0, model: b};
  Object.assign(st, {warriors: [wa, wb], scene: new THREE.Scene(), fragPool: null, elapsed: 5});
  for (const w of [wa, wb]) { w.model.root.position.set(w.x, w.y, w.z); st.scene.add(w.model.root); }
  const before = [];
  b.root.traverse(n => { if (n.isMesh) before.push([n, n.material]); });
  beginAvatarTransition(st, wa, "virt");
  beginAvatarTransition(st, wa, "virt");   // duplicate events are idempotent
  const tr = wa.transition;
  let sawLines = false, sawFragments = 0, minReveal = 1;
  for (let i = 0; i < Math.ceil(tr.duration * 60) + 10; i++) {
    st.elapsed += 1/60;
    updateAvatarTransitions(st, 1/60);
    const fx = a.fx;
    minReveal = Math.min(minReveal, fx.uniforms.uLyReveal.value);
    sawLines ||= fx.lines.some(l => l.visible);
    sawFragments = Math.max(sawFragments, tr.fragments?.length || 0);
  }
  assert(tr.done && a.fx.uniforms.uLyReveal.value === 1, "assembly completes");
  assert(minReveal < .05 && sawLines && sawFragments > 20, "framework lines and fragments during assembly");
  assert(!st.fragPool.items.some(item => item.live), "fragments return to the pool");
  // Devirtualization runs the reverse sequence and leaves the avatar hidden.
  beginAvatarTransition(st, wa, "devirt");
  for (let i = 0; i < 100; i++) { st.elapsed += 1/60; updateAvatarTransitions(st, 1/60); }
  assert(wa.transition.done && a.fx.uniforms.uLyReveal.value === 0, "deletion completes");
  // A Key Run drain is not possession. The capture itself never changes the eyes.
  const frame={...wa,corrupt:false};
  st.mission={phase:LY_PHASE.grabbing,target:wa.charId,age:6};
  assert.deepEqual(possessionArtState(st,frame,false),{seal:0,shock:0});
  frame.corrupt=true;
  st.mission={phase:LY_PHASE.possessed,target:wa.charId,age:.09};
  assert(possessionArtState(st,frame,false).shock>.2);
  assert.deepEqual(possessionArtState(st,frame,true),{seal:1,shock:0},"reduced motion retains the marker without a flash");
  st.mission.age=.40;
  assert.deepEqual(possessionArtState(st,frame,false),{seal:1,shock:0});
  // Corruption: only the possessed entity changes.
  wb.corrupt = false; wa.corrupt = true;
  for (let i = 0; i < 150; i++) { st.elapsed += 1/60; updateAvatarTransitions(st, 1/60); }
  assert(a.fx.uniforms.uLyCorrupt.value > .8 * (LY_FX.corruptProfiles[2] ?? 1), "corruption eases in");
  assert(!b.fx, "the other entity keeps its own materials");
  b.root.traverse(n => { if (n.isMesh) assert(before.some(([m, mat]) => m === n && mat === n.material)); });
  const mats = new Set(); a.root.traverse(n => { if (n.isMesh) [].concat(n.material).forEach(m => mats.add(m)); });
  b.root.traverse(n => { if (n.isMesh) [].concat(n.material).forEach(m => assert(!mats.has(m), "no shared material")); });
  const eyeMaterial=a.fx.meshes.find(n=>n.material.customProgramCacheKey().includes("eyes")).material;
  const shader={uniforms:{},vertexShader:"#include <common>\n#include <project_vertex>",
    fragmentShader:"#include <common>\n#include <clipping_planes_fragment>\n#include <opaque_fragment>"};
  eyeMaterial.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/vLyBind = position/);
  assert.match(shader.fragmentShader,/uLyEyeFit/);
  wa.corrupt = false;
  updateAvatarTransitions(st,1/60);
  assert.equal(a.fx.uniforms.uLyPossessionSeal.value,0,"release removes the pupil mark immediately");
  for (let i = 0; i < 120; i++) { st.elapsed += 1/60; updateAvatarTransitions(st, 1/60); }
  assert(a.fx.uniforms.uLyCorrupt.value < .05, "restoration clears the effect");
}
main().catch(error => {console.error(error); process.exitCode=1;});
