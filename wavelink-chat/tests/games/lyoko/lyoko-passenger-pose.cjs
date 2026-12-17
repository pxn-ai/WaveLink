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
                    "lyoko-encounters.js", "lyoko-director.js", "lyoko-mission.js", "lyoko-rides.js", "lyoko-scyphozoa.js", "lyoko-avatar.js", "lyoko.js"]) {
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
  const st=LYOKO.state={grad:makeToonGradient(),disposables:[],monsters:[],warriors:[],
    projectiles:[],voxels:[],fxPulses:[],pickups:[],elapsed:2,ride:{stage:"mounted"},mode:1};
  for (const id of [0,2,3,4]) {
    const kind=OWN_VEHICLE[id], model=await LYOKO.loadModel(LY_CHARS[id].slug),
      passenger=await LYOKO.loadModel("aelita");
    const d={charId:id,model,x:0,y:0,z:0,alive:true,vehicleT:1,vx:0,vy:0,vz:0,yaw:Math.PI,grounded:true};
    const a={...rideSocket(d),charId:1,model:passenger,passengerOf:id,alive:true,vx:0,vy:0,vz:0,grounded:false};
    st.warriors=[d,a];st.ride.driver=id;
    await Promise.all([st.boardAsset,st.mantaAsset]);
    const drive=()=>{for(let i=0;i<80;i++) stepVisuals(st,1/60);
      model.root.updateMatrixWorld(true);passenger.root.updateMatrixWorld(true);};
    drive();
    assert.equal(passenger.activeAction,passenger.actions["passenger"+kind]);
    const ve=model.hover.userData.vehicles[kind];
    const bone=(m,k)=>m.root.getObjectByName(k).getWorldPosition(new THREE.Vector3());
    assert(bone(model,"chest").distanceTo(bone(passenger,"chest"))>.49,"passenger torso behind driver's torso");
    function contact(k) {
      const up=new THREE.Vector3(0,1,0).applyQuaternion(model.root.quaternion);
      const v=bone(passenger,k),from=v.clone().addScaledVector(up,.4);
      const hit=new THREE.Raycaster(from,up.clone().negate()).intersectObject(ve,true)[0];
      return hit?hit.distance-.4:null;
    }
    function checkGrip() {
      const back=bone(model,"chest").lerp(bone(model,"head"),kind===0?.16:kind===1?.20:.63);
      const unbank=model.root.quaternion.clone().invert();
      for(const [side,sign] of [["L",1],["R",-1]]) {
        const hand=passenger.root.getObjectByName("hand"+side);
        const palm=hand.localToWorld(new THREE.Vector3(0,-.055,0)).sub(back).applyQuaternion(unbank);
        assert(palm.x*sign>.08 && palm.x*sign<.17,"palm stays on its own side of the driver");
        assert(Math.abs(palm.y)<.055 && palm.z>-.15 && palm.z<-.035,
          "hands stay braced against the driver's back during motion");
      }
    }
    function checkPlatform() {
      checkGrip();
      for(const side of ["L","R"]) {
        if(kind===1) {
          const seat=contact("thigh"+side);
          assert(seat!=null && seat>=-.03 && seat<.11,"pillion hip over the fairing seat");
          assert(contact("foot"+side)==null,"foot clears the central fairing");
        } else {
          const deck=contact("foot"+side);
          assert(deck!=null && deck>.045 && deck<.135,"boot sole at loaded deck surface");
        }
      }
    }
    checkPlatform();
    st.warriors.reverse(); // passengers may render before the vehicles on other stations
    Object.assign(d,{x:2,z:3,facing:.85,vx:8,vz:4,turnRate:2.3,grounded:false});
    Object.assign(a,rideSocket(d),{vx:d.vx,vz:d.vz});
    drive();
    assert(Math.abs(model.root.rotation.z-passenger.root.rotation.z)<.005,"passenger follows vehicle bank");
    checkPlatform();
    st.ride=null;
    Object.assign(a,{passengerOf:null,grounded:true,vx:0,vz:0});
    drive();
    assert.equal(passenger.activeAction,passenger.actions.idle);
    assert.equal(passenger.poseCount,0,"dismount restores the ordinary animation");
    // Cancel the terminal hold. The hand has no idle track to undo the pose.
    if(id===4) {
      const terminal=new THREE.Mesh(),progress=new THREE.Mesh();
      st.meSeat=0;st.upperDisk=new THREE.Mesh();
      st.terminalDisplay={terminal,progress,maps:[{},{}],time:{value:0}};
      Object.assign(a,{inTower:true,towerIndex:0,y:LY_INTERIOR_Y+LY_LIFT_HEIGHT,z:-4});
      const hand=passenger.root.getObjectByName("handR"), idle=hand.quaternion.clone();
      st.towerHold=1.5;drive();
      assert(progress.visible && progress.scale.x===.5 && hand.quaternion.angleTo(idle)>.5);
      st.towerHold=0;drive();
      assert(!progress.visible && hand.quaternion.angleTo(idle)<.001);
      console.log("PASS terminal hand contact, progress and cancellation");
    }
    st.ride={stage:"mounted"};
    console.log("PASS mounted grip, deck/seat, bank and release",LY_CHARS[id].name);
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
