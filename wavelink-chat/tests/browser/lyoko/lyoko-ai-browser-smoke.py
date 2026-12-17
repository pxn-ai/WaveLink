import asyncio,os,runpy,shutil
from playwright.async_api import async_playwright
# Standalone smoke against an isolated simulated station; no physical radio.
m=runpy.run_path("tests/games/test_lyoko.py")
air,nodes,tmp=m["make_stations"](1,ebn0=28,key="lyoko-ai-smoke",seed=31)
port=m["free_port"]()
srv=m["serve"](nodes[0],"127.0.0.1",port)
async def main():
 async with async_playwright() as p:
  angle=os.environ.get("LYOKO_BROWSER_ANGLE","swiftshader")
  b=await p.chromium.launch(headless=True,channel="chromium" if angle!="swiftshader" else None,
       executable_path=os.environ.get("LYOKO_CHROME") or None,
       args=["--use-gl=angle",f"--use-angle={angle}","--enable-webgl","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
  try:
   pg=await b.new_page(viewport={"width":1100,"height":690})
   errors=[]
   pg.on("pageerror",lambda e:errors.append(str(e)))
   await pg.goto(f"http://127.0.0.1:{port}/?lyokoDebug=1")
   for sel in ("#gcBtn", ".current [data-act=lobby]", ".lobby.lyoko .go",
               "[data-lobby-lymode='1']", "[data-lobby-lysec='4']", "[data-act=warriors]", "[data-lobby-lychar='0']", ".lobby.lyoko .primary"):
    await pg.click(sel,timeout=30000)
   await pg.wait_for_function("() => LYOKO.state?.worldReady && LYOKO.state?.allyAelita?.model?.source==='glb' && LYOKO.state?.allyAelita?.brain",timeout=65000)
   result=await pg.evaluate("""() => { const s=LYOKO.state,w=s.allyAelita; return {webgl:s.webgl,sector:s.sector,aelita:w.model.source,elapsed:s.elapsed,action:w.brain.action,grounded:w.grounded,monsters:s.monsters.length,debug:!!s.aiDebugText}; }""")
   print("LIVE_BROWSER",result,"page errors",errors,flush=True)
   assert result["webgl"] and result["aelita"]=="glb" and not errors
   airborne=os.environ.get("LYOKO_SMOKE_AIRBORNE")=="1"
   await pg.evaluate("""airborne => {const s=LYOKO.state,d=s.warriors[0],a=s.allyAelita;
      for(const q of s.monsters) q.alive=false;
      Object.assign(d,{x:0,z:9,y:groundHeightAt(s,0,15,9,0,true),vehicleT:1,vehicleKind:0,vehicleHp:150,facing:0,yaw:Math.PI,vx:0,vy:0,vz:0});
      Object.assign(a,{x:1.2,z:8,y:groundHeightAt(s,1.2,15,8,0,true)+(airborne?1.6:0),vx:0,vy:0,vz:0,abilityT:airborne?8:0,
          cooldown:airborne?30:0,grounded:!airborne});
      if(airborne) a.aiFlight={end:{x:1.2,y:6,z:15},legs:[{x:1.2,y:8,z:15},{x:1.2,y:6,z:15}]};
   }""",airborne)
   await pg.keyboard.press("r")
   await pg.wait_for_function("() => LYOKO.state.ride?.stage==='mounted'",timeout=45000)
   ride=await pg.evaluate("""() => {const s=LYOKO.state,d=s.warriors[0],a=s.allyAelita,o=rideSocket(d);
     return {stage:s.ride.stage,driver:a.passengerOf,socketError:Math.hypot(a.x-o.x,a.y-o.y,a.z-o.z),glb:a.model.source,ability:a.abilityT,recharge:a.cooldown,debug:s.aiDebugText||null};}""")
   print("LIVE_RIDE",ride,"page errors",errors,flush=True)
   assert ride["stage"]=="mounted" and ride["driver"]==0 and ride["socketError"]<0.05 and not errors
   if airborne: assert ride["ability"]==0 and ride["recharge"]>27
   x,z=await pg.evaluate("() => [LYOKO.state.warriors[0].x, LYOKO.state.warriors[0].z]")
   await pg.keyboard.down("w")
   try:
    await pg.wait_for_function("(p) => {const w=LYOKO.state.warriors[0]; return Math.hypot(w.x-p[0],w.z-p[1])>0.55}",arg=[x,z],timeout=20000)
   finally: await pg.keyboard.up("w")
   error=await pg.evaluate("() => {const s=LYOKO.state,p=rideSocket(s.warriors[0]),a=s.allyAelita;return Math.hypot(a.x-p.x,a.y-p.y,a.z-p.z)}")
   assert error<0.05 and not errors
   print("LIVE_RIDE_MOVING",error,flush=True)
   if os.environ.get("LYOKO_RIDE_PREVIEW"):
    await pg.screenshot(path=os.environ["LYOKO_RIDE_PREVIEW"])
   await pg.keyboard.press("r")
   await pg.wait_for_function("() => !LYOKO.state.ride && LYOKO.state.allyAelita.passengerOf==null",timeout=15000)
   print("LIVE_DISMOUNT ok",flush=True)

  finally: await b.close()
try: asyncio.run(main())
finally:
 srv.shutdown()
 for node in nodes: node.stop()
 shutil.rmtree(tmp,ignore_errors=True)
