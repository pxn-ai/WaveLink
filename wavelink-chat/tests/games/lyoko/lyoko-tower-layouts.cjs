// No WebGL, flight, special ability or vehicle required. Run from the app root:
//   node tests/games/lyoko/lyoko-tower-layouts.cjs
const assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path"), vm=require("node:vm");
const root=path.resolve(__dirname,"../../../wavelink/web/static"), assets=path.join(root,"models/lyoko");
global.window={addEventListener(){}};
global.document={createElement:()=>({getContext:()=>({beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}})})};
global.fetch=async url=>new Response(fs.readFileSync(path.join(assets,path.basename(url))));
for(const file of ["lyoko-world.js","lyoko-physics.js","lyoko-nav.js","lyoko-vehicles.js","lyoko-encounters.js","lyoko-director.js","lyoko-mission.js","lyoko-scyphozoa.js","lyoko-avatar.js","lyoko.js"]) {
  vm.runInThisContext(fs.readFileSync(path.join(root,file),"utf8"),{filename:file});
}
const data=JSON.parse(fs.readFileSync(path.join(assets,"tower-sites.json"),"utf8"));
const compare=(got,want)=>assert(Math.abs(got-want)<.11,`survey drift: ${got} vs ${want}`);
const hs=(w,q)=>Math.hypot(w.x-q.x,w.z-q.z);
async function open(sector,index) {
  const st={sector,mode:1,wave:1,seed:67,meSeat:0,elapsed:0,resumed:true,layoutIndex:index,
    warriors:[],monsters:[],projectiles:[],outEvents:[],dom:{},touchBtns:{}};
  LYOKO.state=st;
  await openLyokoWorld(st,{});
  return st;
}
async function main() {
  assert.equal(data.version,2);
  for(let sector=0;sector<4;sector++) {
    const cfg=data.config, record=data.sectors[sector], base=await open(sector,0);
    assert.equal(record.worldScale,LY_SURFACE_SCALE);
    const noTowers={...base,towers:[],warriors:[],monsters:[],allyAelita:null,pickups:[]};
    const grid0=buildNavGrid(noTowers,{cell:record.cell,components:false});
    const ringCells=base.transfers.map(([x,y,z])=>{
      const k=nearestWalkable(grid0,x,z,1.95,y);
      return k>=0 && Math.abs(navPoint(grid0,k).y-y)<1.9 ? k : -1;
    });
    const pairs=new Set();
    let maxGridMs=0;
    for(const [index,layout] of record.layouts.entries()) {
      const st=await open(sector,index);
      assert.equal(st.layout.index,index);
      assert.deepEqual(st.towers.map(t=>[t.x,t.y,t.z]),layout.t.map(i=>record.sites[i]));
      assert(hs(...st.towers)>=cfg.minPhysicalSep[sector]-.02,"tower regions too close");
      const navState={...st,warriors:[],monsters:[],allyAelita:null,pickups:[]};
      const grid={...grid0,heights:grid0.heights.slice(),edge:new Map(),links:new Map()};
      navBlockTowers(navState,grid,{components:false});
      ringCells.forEach((k,i)=>{
        const next=ringCells[(i+1)%ringCells.length];
        // An authored ring need not project to this coarse grid. If either end
        // is missing, the survey cannot use this edge to prove reachability.
        if(k<0 || next<0) return;
        assert(Number.isFinite(grid.heights[k]) && Number.isFinite(grid.heights[next]),"tower blocks transfer ring");
        const [x,y,z]=st.transfers[i], p=navPoint(grid,k);
        assert(hs({x,z},p)<2 && Math.abs(p.y-y)<2,"nav cell cannot activate a ring");
        assert.equal(towerInteraction(st,{...p,alive:true}),"transfer");
        // Each authored ring goes forward. No fake reverse edge or flight penalty.
        if(!grid.links.has(k)) grid.links.set(k,[]);
        grid.links.get(k).push({to:next,cost:cfg.transferCost});
      });
      const [a,b]=st.towers.map((s,i)=>{
        const y=groundHeightAt(st,s.x,s.y+.8,s.z+5.85,0,true);
        assert(y!=null && Math.abs(y-s.y)<1);
        assert.equal(entranceTower(st,{x:s.x,y,z:s.z+5.85}),i);
        return nearestWalkable(grid,s.x,s.z+8.4,record.cell*1.5,s.y);
      });
      assert(a>=0 && b>=0);
      const started=performance.now(), runtime=warriorNav(navState);
      maxGridMs=Math.max(maxGridMs,performance.now()-started);
      const [doorA,doorB]=st.towers.map(t=>({x:t.x,y:t.y,z:t.z+8.4}));
      const ab=navDistances(navState,grid,a)[b], ba=navDistances(navState,grid,b)[a];
      for(const [from,to] of [[doorA,doorB],[doorB,doorA]]) {
        const route=navPath(navState,runtime,from,to,{snap:4,noSmooth:true,anchor:true});
        assert(route?.points.length,"runtime cannot find the surveyed route");
        for(const p of route.points.filter(p=>p.transfer)) {
          const i=st.transfers.findIndex(([x,y,z])=>p.x===x && p.y===y && p.z===z);
          assert(i>=0,"runtime planned an unauthorized transfer");
          assert.deepEqual([p.transfer.x,p.transfer.y,p.transfer.z],st.transfers[(i+1)%st.transfers.length]);
        }
      }
      assert(Number.isFinite(ab) && Number.isFinite(ba),"two-way route needs no special ability");
      compare(ab,layout.routeAB); compare(ba,layout.routeBA); compare(Math.min(ab,ba),layout.sep);
      for(const pad of st.spawnPads) {
        assert(hs(pad,st.towers[0])>=cfg.minSpawnRed-.02,"pad too close to corrupted tower");
        assert(hs(pad,st.towers[1])>=cfg.minSpawnClean-.02,"pad too close to clean tower");
        const p=nearestWalkable(grid,pad.x,pad.z,record.cell,pad.y);
        assert(p>=0 && Math.abs(navPoint(grid,p).y-pad.y)<1.65,"pad off the walkable floor");
        const d=navDistances(navState,grid,p);
        assert(Number.isFinite(d[a]) && Number.isFinite(d[b]),"team cannot reach both towers normally");
        for(const goal of [doorA,doorB]) assert(navPath(navState,runtime,pad,goal,{snap:4,noSmooth:true,anchor:true})?.points.length,
          "runtime cannot route a deployment pad to both towers");
        assert(Math.min(d[a],d[b])>=cfg.minSpawnRoute-5-.2,"team starts too close by path");
      }
      pairs.add(layout.t.slice().sort((a,b)=>a-b).join(":"));
    }
    assert(pairs.size>=2,"need more than swapped identical layouts for randomization");
    const limits=k=>[Math.min(...record.layouts.map(p=>p[k])),Math.max(...record.layouts.map(p=>p[k]))].join("–");
    console.log(`PASS ${record.name}: ${record.layouts.length} layouts, ${pairs.size} distinct pairs, ${limits("physicalSep")} m direct, ${limits("sep")} walking-equivalent route units; largest runtime grid build ${maxGridMs.toFixed(1)} ms`);
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
