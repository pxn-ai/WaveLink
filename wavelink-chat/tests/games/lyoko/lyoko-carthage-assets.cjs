// Run with node tests/games/lyoko/lyoko-carthage-assets.cjs. Test the shipped assets, not the .blend names.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"../../../wavelink/web/static/models/lyoko/carthage");
const meta=JSON.parse(fs.readFileSync(path.join(root,"scene.json"),"utf8"));
const required=["shell","tunnels","arena","core","zone","lift","interface","hangar"];
assert.deepEqual(meta.zones,required);

function scene(room) {
  const blob=fs.readFileSync(path.join(root,room+".glb"));
  assert.equal(blob.toString("ascii",0,4),"glTF",room+" must be a hydrated LFS binary");
  assert.equal(blob.readUInt32LE(4),2);
  assert.equal(blob.readUInt32LE(8),blob.length);
  assert.equal(blob.readUInt32LE(16),0x4e4f534a);
  const gltf=JSON.parse(blob.subarray(20,20+blob.readUInt32LE(12)));
  const nodes=[], seen=new Set();
  function visit(i) {
    assert(!seen.has(i),"duplicate or cyclic scene node");
    seen.add(i);
    const n=gltf.nodes[i];assert(n);
    for(const key of ["matrix","translation","scale","rotation"]) if(n[key])
      assert(n[key].every(Number.isFinite),room+" invalid transform");
    if(n.mesh!=null) {
      const primitives=gltf.meshes[n.mesh]?.primitives;
      assert(primitives?.length,room+" missing mesh primitives");
      const names=primitives.map(p=>{
        const name=gltf.materials[p.material]?.name;
        assert(name && meta.materials[name],room+" missing shader material "+name);
        return name;
      });
      nodes.push({part:n.extras?.part,names});
    }
    for(const child of n.children||[]) visit(child);
  }
  for(const i of gltf.scenes[gltf.scene??0].nodes) visit(i);
  assert(nodes.length,room+" has no reachable meshes");
  return nodes;
}
const rooms=Object.fromEntries(required.map(room=>[room,scene(room)]));
const parts=(room,id)=>rooms[room].filter(n=>n.part===id).length;
const uniqueMaterial=(room,name)=>assert.equal(rooms[room].filter(n=>n.names.includes(name)).length,1,name);
for(const name of ["Lyoko | Outer shield R6.8","Lyoko | Inner shield R5.5","Lyoko | Heart • white cyan"])
  uniqueMaterial("core",name);
uniqueMaterial("interface","Interface | Holographic cyan • #5CEBFF");
assert.equal(parts("zone","keyButton"),1);
assert(parts("lift","liftCar")>0);
assert(parts("core","grid")>0);
assert(parts("zone","entry")>0);
assert.equal(Object.keys(meta.traps).length,14);
for(let i=1;i<=14;i++){
  const id="Trap "+String(i).padStart(2,"0");
  const t=meta.traps[id];
  // The export combines batches by material and drives art/collision from
  // one sampled clock. GLTFLoader.animations is not involved at runtime.
  assert(parts("zone",id)>0,id+" missing GLB part");
  assert(Number.isInteger(t?.axis) && t.axis>=0 && t.axis<3,id+" bad axis");
  assert.equal(t.offsets.length,120,id+" invalid clip length");
  assert(t.offsets.every(Number.isFinite) && new Set(t.offsets).size>1,id+" stationary or invalid clip");
  assert(t.lo.length===3 && t.hi.length===3 && t.lo.every((n,j)=>Number.isFinite(n) && Number.isFinite(t.hi[j]) && n<=t.hi[j]),id+" bad collision bounds");
}
console.log("PASS 8 Carthage GLB roots, 3 core layers, Key, interface, lift, and 14 baked trap art/physics bindings");
