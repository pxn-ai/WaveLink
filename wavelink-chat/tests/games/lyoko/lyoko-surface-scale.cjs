// Runtime transform parity: terrain, collision indices and attached positions.
const assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path"), vm=require("node:vm");
const root=path.join(__dirname,"../../../wavelink/web/static");
vm.runInThisContext(fs.readFileSync(path.join(root,"lyoko-world.js"),"utf8"));
const assets=path.join(root,"models/lyoko");
const close=(a,b)=>assert(Math.abs(a-b)<.005,`${a} vs ${b}`);
const xyz=(values,s)=>values.map(v=>v*s);
const data=JSON.parse(fs.readFileSync(path.join(assets,"tower-sites.json"),"utf8"));
for (const [sector,slug] of LY_MAP_FILES.entries()) {
  const bin=Uint8Array.from(fs.readFileSync(path.join(assets,`${slug}.terrain`))).buffer;
  const original=indexLyokoTerrain(bin), scaled=indexLyokoTerrain(bin,LY_SURFACE_SCALE);
  const old=original.meta, now=scaled.meta, factor=LY_SURFACE_SCALE;
  assert(factor>1);
  for (const k of ["radius","scale","kill","seaY"]) close(now[k],old[k]*factor);
  assert.deepEqual(now.origin,old.origin,"source-space anchor must not change");
  for(const k of ["pads","monsters","pickups","transfers"]) {
    assert.deepEqual(now[k],old[k].map(point=>xyz(point,factor)));
    for(const [x,y,z] of now[k]) {
      const floor=surfaceHeight(scaled,x,y+.35,z);
      assert(floor!==null,`no floor at ${slug} ${k} ${[x,y,z]}`);
      assert(Math.abs(floor-y)<.08,`floor height drift in ${slug} ${k}`);
    }
  }
  for(const k of ["coords","walls","hull"]) {
    assert.equal(scaled[k].length,original[k].length);
    for(let i=0;i<scaled[k].length;i++) {
      close(scaled[k][i],original[k][i]*factor);
      // The wide-coordinate variant reaches ±819.175; players are clamped at ±800.
      assert(Math.abs(scaled[k][i])<100*LY_SURFACE_MOVE_LIMIT,`${slug} ${k} exceeds expanded world bounds`);
    }
  }
  const [x,y,z]=old.transfers[0], a={x,y:y+2,z}, b={...a,y:y-2};
  const aa={x:x*factor,y:a.y*factor,z:z*factor}, bb={...aa,y:b.y*factor};
  const time=sectorWallHit(original,a,b,true);
  assert(time<1,"floor ray must hit");
  close(sectorWallHit(scaled,aa,bb,true),time);
  assert.equal(data.sectors[sector].worldScale,factor);
  assert.equal(chooseTowerLayout({sector,seed:0},{sectors:data.sectors.map(s=>({...s,worldScale:1}))}),null,
    "stale tower survey must not load at the new scale");
  console.log(`PASS ${slug}: scaled floor, wall, hull, rings, spawns, sea and surveyed layout`);
}
assert(!Object.hasOwn(data.sectors[4],"worldScale"),"Carthage is not a surface sector");
assert(chooseTowerLayout({sector:4,seed:0}, data),"legacy Carthage still uses its own unscaled survey");
