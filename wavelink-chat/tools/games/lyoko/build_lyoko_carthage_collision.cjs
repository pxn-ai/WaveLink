// Bake the same procedural room meshes for both WebGL and canvas gameplay.
const fs=require("node:fs"), path=require("node:path"), vm=require("node:vm");
const root=path.resolve(__dirname,"../../../wavelink/web/static");
global.window=global;
global.addEventListener=()=>{};
global.document={createElement:()=>({getContext:()=>new Proxy({}, {get:()=>()=>{}})})};
for(const file of ["vendor/three.min.js","lyoko-world.js","lyoko.js"])
  vm.runInThisContext(fs.readFileSync(path.join(root,file),"utf8"),{filename:file});
const st={exterior:new THREE.Group(),colliders:[],terrainPolys:[]};
buildCarthageMap(st);
st.exterior.updateMatrixWorld(true);
const coords=[],v=new THREE.Vector3();
st.exterior.traverse(obj=>{
  if(!obj.isMesh || obj.material.transparent) return;
  const geom=obj.geometry, pos=geom.attributes.position, index=geom.index;
  for(let i=0;i<(index?.count??pos.count);i++) {
    v.fromBufferAttribute(pos,index?index.getX(i):i).applyMatrix4(obj.matrixWorld);
    coords.push(Math.round(v.x*100),Math.round(v.y*100),Math.round(v.z*100));
  }
});
const bytes=Buffer.alloc(coords.length*2);
coords.forEach((v,i)=>bytes.writeInt16LE(v,2*i));
fs.writeFileSync(path.join(root,"models/lyoko/carthage-solid.collision"),bytes);
