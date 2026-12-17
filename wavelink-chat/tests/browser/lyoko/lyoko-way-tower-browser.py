"""End-to-end WebGL + 2-station Co-Op browser test for Inter-Sector Way Tower Travel."""
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import launch, fixed_match_seed


def run_test(browser, urls, host, guest, rid):
    pages = [browser.new_page(viewport={"width": 840, "height": 540}) for _ in urls]
    errors = []
    for i, url in enumerate(urls):
        print(f"Navigating station {i}: {url}", flush=True)
    for pg, url in zip(pages, urls):
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.goto(url)
    a, b = pages

    def both(cond, timeout=45000):
        for pg in pages:
            pg.bring_to_front()
            try:
                pg.wait_for_function("() => " + cond, timeout=timeout)
            except Exception:
                print(errors[:5], pg.evaluate("""() => {
                  const s = LYOKO.state;
                  return [s?.sector, s?.worldReady, s?.wayTravel?.state, s?.wayTravel?.targetSector, s?.wayTravel?.age];
                }"""))
                raise
        assert not errors, errors[:5]

    both("LYOKO.state?.worldReady && LYOKO.state?.wayTravel?.art && LYOKO.state.warriors.every(w => w.model && !w.virtT)", timeout=45000)
    print("Stations loaded", flush=True)

    # 1. Verify Way Tower designation & teal #00D4B4 smoke + WebGL clean init
    assert a.evaluate("""() => {
      const s = LYOKO.state;
      return s.sector === 0
        && s.towers[0].towerType === 'TOWER'
        && s.towers[1].towerType === 'WAY_TOWER'
        && s.towerArt[1].auraMat.uniforms.uColor.value.getHex() === 0x00d4b4
        && s.renderer.getContext().getError() === 0;
    }""")

    # 2. Normal deactivated blue tower never offers wayTravel; inactive Way Tower allows mounted entry
    a.evaluate("""() => {
      const s = LYOKO.state;
      const w = s.warriors[s.meSeat];
      const wt = s.towers[1];
      w.vehicleT = 1;
      w.vehicleKind = OWN_VEHICLE[w.charId];
      w.vehicleHp = 148;
      w.hp = 77;
      w.x = wt.x;
      w.y = wt.y;
      w.z = wt.z + 4.4;
      LYOKO.keys.add('f');
      handleTowerInteraction(s, w);
      LYOKO.keys.delete('f');
      handleTowerInteraction(s, w);
      // Step onto the lower Eye of X.A.N.A. platform to open Destination Selector
      w.x = 0; w.y = LY_INTERIOR_Y; w.z = 1.9;
    }""")
    a.wait_for_function("() => LYOKO.state.warriors[LYOKO.state.meSeat].inTower")
    assert a.locator(".ly-way-panel").is_hidden()
    assert not a.evaluate("window.playWayTowerTravel('ICE')")
    assert a.evaluate("""() => {
      const s=LYOKO.state;
      if (!window.playEnding("CODE_LYOKO")) {
        throw new Error(JSON.stringify({host:s.isHost,spec:s.spec,ending:!!s.ending,
          world:s.worldReady,gameOver:s.matchOver,freeRoam:s.freeRoam,travel:s.travel?.state}));
      }
      return true;
    }""")
    a.locator("[data-ending=FREE_ROAM]").wait_for(timeout=15000)
    a.click("[data-ending=FREE_ROAM]")
    both("LYOKO.state.freeRoam && !LYOKO.state.matchOver")
    if a.locator(".ly-way-panel").is_hidden(): a.keyboard.press("f")
    a.locator(".ly-way-panel").wait_for(timeout=5000)
    opts = a.evaluate("""() => [...document.querySelectorAll('.ly-way-panel [data-wt-sector]')].map(b => +b.dataset.wtSector)""")
    assert opts == [1, 2, 3], f"Expected Surface Sectors [1,2,3], got {opts}"
    assert a.evaluate("LYOKO.state.warriors[LYOKO.state.meSeat].vehicleT === 1 && LYOKO.state.warriors[LYOKO.state.meSeat].vehicleHp === 148")

    # 3. Click Ice Sector -> triggers Co-Op Ready Check (WAY_TOWER_SELECT) on both stations
    a.click(".ly-way-panel [data-wt-sector='2']")
    both("LYOKO.state.wayTravel?.state === 'WAY_TOWER_SELECT' && LYOKO.state.wayTravel.targetSector === 2")
    assert a.is_visible(".ly-way-ready")
    assert b.is_visible(".ly-way-ready")

    # 4. Observe Stage 1 (DROP), Stage 2 (STREAM with the camera aligned to the vertical conduit), and Stage 3 (ARRIVE in Ice)
    a.bring_to_front()
    a.click(".ly-way-ready [data-wt-confirm]")
    a.wait_for_function("() => LYOKO.state.wayTravel?.state === 'WAY_TOWER_DROP'", timeout=15000)
    a.wait_for_function("() => LYOKO.state.wayTravel?.state === 'WAY_TOWER_STREAM'", timeout=15000)
    a.wait_for_function("() => LYOKO.state.cam.fov >= 60 && LYOKO.state.wayTravel.art.streamRoot.visible && LYOKO.state.cam.up.z < -.99 && Math.abs(LYOKO.state.wayTravel.art.curve.getTangentAt(.5).y) > .999", timeout=15000)
    a.wait_for_function("() => LYOKO.state.wayTravel?.state === 'WAY_TOWER_ARRIVE'", timeout=20000)
    b.bring_to_front()
    both("LYOKO.state.sector === 2 && LYOKO.state.worldReady && LYOKO.state.wayTravel?.state === 'IDLE'", timeout=45000)

    assert a.evaluate("""() => {
      const s = LYOKO.state, w = s.warriors[s.meSeat];
      return s.sector === 2
        && w.inTower === true
        && w.towerIndex === 1
        && Math.abs(w.y - LY_INTERIOR_Y) < 0.05
        && Math.abs(w.yaw - Math.PI) < 0.05
        && w.hp === 77
        && w.vehicleT === 1
        && w.vehicleHp === 148
        && Math.abs(s.cam.up.y - 1) < 0.01
        && s.renderer.getContext().getError() === 0;
    }""")
    print("Co-Op 3s ready check -> Drop -> Stream (vertical conduit) -> Ice arrival + vehicle persistence passed", flush=True)

    # 5. Verify window.playWayTowerTravel('MOUNTAIN') dev hook from exterior -> Mountain Sector
    a.bring_to_front()
    assert not a.evaluate("window.playWayTowerTravel('SECTOR 5')")
    assert a.evaluate("window.playWayTowerTravel('MOUNTAIN')")
    a.wait_for_function("() => LYOKO.state.sector === 3 && LYOKO.state.worldReady && LYOKO.state.wayTravel?.state === 'IDLE'", timeout=35000)
    b.bring_to_front()
    both("LYOKO.state.sector === 3 && LYOKO.state.worldReady && LYOKO.state.wayTravel?.state === 'IDLE'", timeout=45000)
    assert a.evaluate("LYOKO.state.renderer.getContext().getError() === 0 && LYOKO.state.towers[1].towerType === 'WAY_TOWER'")
    assert not errors, errors[:5]
    print("window.playWayTowerTravel('MOUNTAIN') WebGL Co-Op transit passed", flush=True)


if __name__ == "__main__":
    m = runpy.run_path("tests/games/test_lyoko.py")
    air, nodes, tmp = m["make_stations"](2)
    services = []
    try:
        host, guest = [node.hub for node in nodes]
        rid = host.create("lyoko", [guest.addr], {"mode": 1, "sector": 0, "char": 0})
        assert m["wait"](lambda: rid in guest.rooms)
        guest.answer(rid, True)
        assert m["wait"](lambda: host.rooms[rid]["sync"].get(guest.addr))
        host.start_game(rid)
        assert m["wait"](lambda: guest.rooms[rid]["state"] == "playing")
        urls = []
        for node in nodes:
            port = m["free_port"]()
            services.append(m["serve"](node, "127.0.0.1", port))
            urls.append(f"http://127.0.0.1:{port}")
        with sync_playwright() as p:
            browser = launch(p)
            try:
                with fixed_match_seed(8):
                    run_test(browser, urls, host, guest, rid)
            finally:
                browser.close()
    finally:
        for srv in services:
            srv.shutdown()
        for node in nodes:
            node.stop()
        shutil.rmtree(tmp, ignore_errors=True)
