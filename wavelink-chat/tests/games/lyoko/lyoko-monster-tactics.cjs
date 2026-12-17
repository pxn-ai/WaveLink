// Run with node tests/games/lyoko/lyoko-monster-tactics.cjs.
const assert=require("node:assert/strict"), fs=require("node:fs"), vm=require("node:vm"), path=require("node:path");
const base=path.resolve(__dirname,"../../../wavelink/web/static");
const ctx=vm.createContext({assert,console});
vm.runInContext(`
const LY_PHASE={waiting:0,stalking:1,grabbing:2,possessed:3,reaching:4,returning:5};
function missionEntities(st){return st.warriors;}
function loyalTargets(st){return st.warriors.filter(w=>w.alive&&!w.corrupt&&!w.inTower&&!w.protectT);}
function missionCaptive(st){return st.warriors.find(w=>w.charId===st.mission.target);}
function mulberry32(){return ()=>.5;}
function groundHeightAt(){return 0;}
function monsterFeetY(m){return m.y;}
function bodyHeading(w){return w.facing||0;}
`,ctx);
for(const f of ["lyoko-encounters.js","lyoko-director.js"])
  vm.runInContext(fs.readFileSync(path.join(base,f),"utf8"),ctx,{filename:f});
vm.runInContext(`
function actor(charId,x,z,opts={}){return {charId,seat:charId,x,z,y:0,alive:true,...opts};}
function mon(id,type,x,z){return {id,type,x,z,y:0,alive:true,hp:100};}
const a=actor(1,0,0), guard=actor(0,8,0,{attackT:.2}),other=actor(2,-8,0),xana=actor(4,3,4,{corrupt:true,attackT:.2});
const st={isHost:true,mode:1,seed:3,colliders:[],mission:{phase:LY_PHASE.stalking,target:1},
  warriors:[a,guard,other,xana],monsters:[mon(2,6,1,0),mon(4,6,3,0),mon(6,6,2,1),mon(1,0,0,2),mon(5,4,0,-2)]};
updateMonsterTactics(st,.1);
let contains=st.monsters.filter(m=>m.tactic.role==="contain");
assert.equal(contains.length,2);assert.notEqual(contains[0].tactic.side,contains[1].tactic.side);
assert(contains.every(m=>m.tactic.anchor===a));
assert(st.monsters.every(m=>m.tactic.target===guard||m.tactic.target===other));
assert.equal(new Set(st.monsters.map(m=>m.tactic.target)).size,2);
const previous=st.monsters[0].tactic;
st.mission.phase=LY_PHASE.grabbing;
updateMonsterTactics(st,.2);assert.equal(st.monsters[0].tactic,previous,"roles should not churn every frame");
updateMonsterTactics(st,.7);
assert(st.monsters.some(m=>m.tactic.role==="cover"));
assert(st.monsters.every(m=>m.tactic.target!==a),"do not target the captive");
guard.inTower=true;a.corrupt=true;st.mission.phase=LY_PHASE.possessed;
updateMonsterTactics(st,.8);
const screens=st.monsters.filter(m=>m.tactic.role==="screen");
assert(screens.length>0&&screens.every(m=>m.tactic.anchor===a));
assert(st.monsters.every(m=>m.tactic.target===other),"never target corruptees or tower occupants");
const screen=screens[0];
assert(monsterTacticalPosition(st,screen,other,8));
assert.equal(monsterTacticalPosition({...st,isHost:false},screen,other,8),null);
console.log("PASS monster squad distribution, capture restraint/support, escort, hostility filters and host-only steering");
`,ctx);
