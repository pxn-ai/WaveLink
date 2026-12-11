// Exercise the shipped Three.js loader, skinning and animation without a browser or GPU.
// Bitmap decoding and canvas draw calls are the only rendering operations stubbed here.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "../wavelink/web/static");

global.window = global;
global.self = global;
global.addEventListener = () => {};
global.createImageBitmap = async () => ({width: 1, height: 1, close() {}});
global.document = {createElement: () => ({getContext: () => ({
  createRadialGradient: () => ({addColorStop() {}}), fillRect() {},
})})};

for (const file of ["vendor/three.min.js", "vendor/GLTFLoader.js", "lyoko-world.js", "lyoko-physics.js", "lyoko-vehicles.js",
                    "lyoko-encounters.js", "lyoko-mission.js", "lyoko.js"]) {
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
  Object.assign(st,{webgl:true,isHost:true,exterior:new THREE.Group(),warriors:[{seat:0,charId:1,x:3,y:0,z:1}],
    mission:newLyokoMission()});
  await makeMissionActors(st);
  const art=st.scyArt;
  assert(art.bones.length>8 && !art.root.visible,"Scyphozoa has articulated tentacles");
  Object.assign(st.mission,{phase:LY_PHASE.grabbing,seat:0,sx:3,sy:1,sz:1});
  animateScyphozoa(st,1/60);
  assert(art.root.visible && art.bones.some(({b,rest})=>Math.abs(b.rotation.z-rest)>.03));
  Object.assign(st.mission,{phase:LY_PHASE.returning,age:3.1});
  animateScyphozoa(st,1/60);assert(!art.root.visible);
  console.log("PASS five warrior GLBs, four fitted mounts, eight patrol monsters and the Scyphozoa grab rig");
}
main().catch(error => {console.error(error); process.exitCode=1;});
