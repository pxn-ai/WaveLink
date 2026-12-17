"""Two game clients and real ride keys; stage a safe nearby driver/passenger."""
from pathlib import Path
import runpy
import shutil
from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch, fixed_match_seed

suite=runpy.run_path("tests/games/test_lyoko.py")
_,nodes,tmp=suite["make_stations"](2)
host,guest=[n.hub for n in nodes]
servers=[]
try:
    room=host.create("lyoko",[guest.addr],{"mode":1,"sector":4,"char":0})
    assert suite["wait"](lambda: room in guest.rooms,10)
    guest.answer(room,True)
    assert suite["wait"](lambda: host.rooms[room]["sync"].get(guest.addr),10)
    guest.set_char(room,1)
    assert suite["wait"](lambda: host.rooms[room]["o"]["chars"].get(str(guest.addr))==1,10)
    with fixed_match_seed(8):
        host.start_game(room)
    assert suite["wait"](lambda: guest.rooms[room]["state"]=="playing",10)
    ports=[suite["free_port"]() for node in nodes]
    for port,node in zip(ports,nodes):
        servers.append(suite["serve"](node,"127.0.0.1",port))
    with sync_playwright() as p,launch(p) as browser:
        pages=[browser.new_page(viewport={"width":1000,"height":640}) for _ in ports]
        a,b=pages
        errors=[]
        for page,port in zip(pages,ports):
            page.on("pageerror", lambda err: errors.append(str(err)))
            page.on("console", lambda msg: errors.append(msg.text) if msg.type=="error" else None)
            page.goto(f"http://127.0.0.1:{port}")
        def watch(page,cond,timeout=45000):
            page.bring_to_front()
            return page.wait_for_function("""()=>{const s=LYOKO.state,w=s?.warriors[s.meSeat];return ("""+cond+");}",timeout=timeout,polling=60)
        for page,char in zip(pages,[0,1]):
            watch(page,f"s?.worldReady && s.webgl && w?.charId==={char} && w.model?.source==='glb' && !s.travel.locked && !w.virtT")
        for page in pages:
            page.evaluate("""() => {const s=LYOKO.state;
              for(const m of s.monsters) m.alive=false;
              const d=entityByChar(s,0),a=entityByChar(s,1);
              Object.assign(d,{x:0,z:9,y:groundHeightAt(s,0,15,9,0,true),yaw:Math.PI,facing:0,vehicleT:1,vehicleHp:135,vehicleKind:0,
                vx:0,vy:0,vz:0,grounded:true});
              Object.assign(a,{x:1.2,z:8,y:groundHeightAt(s,1.2,15,8,0,true),yaw:Math.PI,facing:0,grounded:true,
                abilityT:0,vx:0,vy:0,vz:0});
            }""")
        summary="""()=>{const s=LYOKO.state,d=entityByChar(s,0),a=entityByChar(s,1);return {
          driver:[d.x,d.y,d.z,d.alive,d.virtT,d.vehicleT,d.vehicleHp],
          passenger:[a.x,a.y,a.z,a.alive,a.virtT,a.abilityT],
          distance:rideDistance(a,d),clear:rideClearBetween(s,a,d),pair:ridePair(s,d,a),isHost:s.isHost
        }}"""
        print("Staged",a.evaluate(summary),b.evaluate(summary),flush=True)
        watch(a,"rideCanOffer(s,w)",15000)
        a.keyboard.press("r")
        watch(b,"s.ride?.stage==='offer'")
        print("Offered for decline",flush=True)
        b.keyboard.press("b")
        watch(a,"!s.ride && s.rideOfferAfter>0 && s.elapsed>=s.rideOfferAfter && rideCanOffer(s,w)")
        a.keyboard.press("r")
        watch(b,"s.ride?.stage==='offer'")
        print("Offered for acceptance",flush=True)
        b.keyboard.press("r")
        for page in pages:
            watch(page,"s.ride?.stage==='mounted' && entityByChar(s,1).passengerOf===0")
        a.bring_to_front()
        position=a.evaluate("() => LYOKO.state.warriors[0].z")
        a.keyboard.down("w")
        try:
            watch(a,f"Math.abs(w.z-({position}))>.6",8000)
        finally:
            a.keyboard.up("w")
        for page in pages:
            watch(page,"s.ride?.stage==='mounted' && rideDistance(entityByChar(s,1),rideSocket(rideDriver(s)))<.08")
        out=Path("build/whole-game-qa-rides")
        out.mkdir(parents=True,exist_ok=True)
        b.screenshot(path=out/"Human_Aelita_Overboard.png")
        b.keyboard.press("g")
        for page in pages:
            watch(page,"!s.ride && entityByChar(s,1).passengerOf==null && entityByChar(s,0).vehicleT")
        assert not errors,errors
        print("PASS: human guest declined, accepted, rode in sync, and dismounted while driver stayed mounted",flush=True)
finally:
    for server in servers:server.shutdown()
    for node in nodes:node.stop()
    shutil.rmtree(tmp,ignore_errors=True)
