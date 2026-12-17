"""Control-driven Lyoko playtest. Uses a disposable local station and no RF hardware.

No position/HP writes, game-state setters, ending hooks, or accelerated clocks.
The browser state is observed to verify actions and guide keyboard navigation.
Run from wavelink-chat with PYTHONPATH=. python tests/browser/lyoko/lyoko-controls-browser.py.
Set LYOKO_BROWSER_ANGLE=metal on macOS for two or more fast WebGL contexts.
"""
import math
import os
from pathlib import Path
import runpy
import shutil
import time

from playwright.sync_api import sync_playwright

from lyoko_browser_support import launch, fixed_match_seed

CASES = [
    ("forest-odd", 0, 0, None),
    ("desert-aelita", 1, 1, None),
    ("ice-yumi", 2, 2, None),
    ("mountain-ulrich", 3, 3, None),
    ("core-william", 4, 4, "CORE_DEFENSE"),
    ("key-aelita", 4, 1, "KEY_RUN"),
]
TIMEOUT = 30000
ART = Path(os.environ.get("LYOKO_PLAYTEST_ART", "build/lyoko-control-playtest"))

# Evaluate only observations. Game state changes come from buttons, mouse or keyboard.
def observe(page, expression):
    return page.evaluate("() => { const s=LYOKO.state, w=s?.warriors[s.meSeat]; return (" + expression + "); }")


def wait(page, expression, timeout=TIMEOUT):
    return page.wait_for_function("() => { const s=LYOKO.state, w=s?.warriors[s.meSeat]; return (" + expression + "); }",
                                  timeout=timeout, polling=75)


def snapshot(page):
    return observe(page, """({elapsed:s?.elapsed, p:w&&[w.x,w.y,w.z], yaw:w?.yaw,
        hp:w?.hp, vehicle:w?.vehicleKind, mounted:!!w?.vehicleT, alive:w?.alive,
        objective:s?.sector5?.phase, timer:s?.sector5?.timerSeconds, travel:s?.travel?.state,
        hint:s?.actionHint, monsterCount:s?.monsters?.filter(m=>m.alive).length})""")


def keyhold(page, keys, seconds):
    for key in keys:
        page.keyboard.down(key)
    try:
        page.wait_for_timeout(seconds * 1000)
    finally:
        for key in reversed(keys):
            page.keyboard.up(key)


def drive(page, tx, tz, tolerance=1.4, limit=15, mounted_ok=False):
    """Choose among eight WASD directions from the actual heading."""
    directions = [(1, 0, "w"), (-1, 0, "s"), (0, 1, "d"), (0, -1, "a"),
                  (1, 1, "wd"), (1, -1, "wa"), (-1, 1, "sd"), (-1, -1, "sa")]
    end = time.monotonic() + limit
    while time.monotonic() < end:
        snap = snapshot(page)
        x, _, z = snap["p"]
        dx, dz = tx-x, tz-z
        d = math.hypot(dx, dz)
        if d < tolerance or (mounted_ok and snap["mounted"]):
            return True
        if snap["alive"] is False:
            return False
        sn, cs = math.sin(snap["yaw"]), math.cos(snap["yaw"])
        def score(direction):
            f, r, _ = direction
            return (dx*(-sn*f+cs*r)+dz*(-cs*f-sn*r)) / math.hypot(f,r)
        keys = max(directions, key=score)[2]
        keyhold(page, keys, min(.39, max(.09, d/20)))
    return False


def start_ui(page, url, char, sector, scenario=None, mode=1):
    page.goto(url + (f"/?sector5Scenario={scenario}" if scenario else "/"))
    for target in ("#gcBtn", ".current [data-act=lobby]", ".lobby.lyoko .go",
                   f"[data-lobby-lymode='{mode}']", f"[data-lobby-lysec='{sector}']",
                   "[data-act=warriors]", f"[data-lobby-lychar='{char}']", ".lobby.lyoko .primary"):
        page.click(target,timeout=15000)
        if target.startswith("[data-lobby-"):
            page.wait_for_selector(target + "[aria-pressed=true]")
    wait(page, f"s?.worldReady && s.webgl && s.sector==={sector} && w?.charId==={char} && w.model?.source==='glb' && !s.travel?.locked && !w.virtT && !w.protectT")


def play_case(page, url, name, sector, char, scenario):
    with fixed_match_seed((8,1,0,8,0)[sector]):
        start_ui(page, url, char, sector, scenario)
    print(name, "spawn", snapshot(page), flush=True)
    assert observe(page, "w.alive && w.grounded && s.renderer.getContext().getError()===0")
    if sector == 4:
        assert observe(page, "s.monsters.some(m=>m.alive && m.s5Role===S5_ROLE.PLAYER_HUNTER)"), name
        if scenario == "KEY_RUN":
            assert observe(page, "!s.travel.started && s.sector5.timerSeconds===150")
        if scenario == "CORE_DEFENSE":
            before=observe(page, "s.monsters.filter(m=>m.alive).map(m=>m.id).sort((a,b)=>a-b)")
            page.wait_for_timeout(600)   # let the normal hub checkpoint capture the roster
            page.reload()
            wait(page, "s?.worldReady && s.sector5?.scenario==='CORE_DEFENSE' && !s.travel.locked && s.elapsed>4.4")
            after=observe(page,"s.monsters.filter(m=>m.alive).map(m=>m.id).sort((a,b)=>a-b)")
            assert after==before, ("Core Defense enemy roster changed on host reload", before, after)
        print(name, "gateway drive", flush=True)
        # Straight along Arena's exit towards Core Zone from the actual spawn.
        assert drive(page, 0, -19, tolerance=1.15), ("Arena exit approach", snapshot(page))
        assert drive(page, 0, -25.5, tolerance=1.25), ("Arena gateway crossing", snapshot(page))
        wait(page, "s.travel.started", timeout=5000)
        if scenario == "KEY_RUN":
            wait(page, "s.sector5.timerSeconds<149.95", timeout=5000)
        print(name, "gateway crossed", snapshot(page), flush=True)
    else:
        old = snapshot(page)
        keyhold(page, "w", .32)
        x, _, z = snapshot(page)["p"]
        assert math.hypot(x-old["p"][0], z-old["p"][2]) > .35, name
        # Read the owned parked vehicle's coordinates, then walk to it.
        targets = observe(page, "s.pickups.filter(p => p.kind===OWN_VEHICLE[w.charId]).map(p=>[p.x,p.y,p.z])")
        if char != 1:
            assert targets, ("missing owned vehicle", name)
            tx, _, tz = min(targets, key=lambda v: math.hypot(v[0]-x,v[2]-z))
            assert drive(page, tx, tz, mounted_ok=True), ("failed to reach vehicle", name, targets, snapshot(page))
            wait(page, "w.vehicleT>0 && w.vehicleKind===OWN_VEHICLE[w.charId] && w.vehicleHp===150",timeout=5000)
            page.keyboard.press("g")
            wait(page,"!w.vehicleT",timeout=5000)
        else:
            assert not targets and observe(page, "!w.vehicleT")
    # Primary and Special use actual inputs, not exported runtime controls.
    page.mouse.move(490,330)
    page.mouse.down()
    try:
        wait(page, "w.fireCd>0 || w.attackT>0",timeout=3000)
    finally:
        page.mouse.up()
    if char != 2:
        page.keyboard.press("e")
        wait(page, "w.abilityT>0 && w.cooldown>0",timeout=5000)
    else:
        # No target is a valid rejection for telekinesis; successful hit is a separate scenario.
        page.keyboard.press("e")
        assert observe(page, "Number.isFinite(w.cooldown)")
    page.screenshot(path=ART / f"{name}.png")
    print(name, "PASS", snapshot(page), flush=True)


if __name__ == "__main__":
    ART.mkdir(parents=True,exist_ok=True)
    suite=runpy.run_path("tests/games/test_lyoko.py")
    _, nodes, temp=suite["make_stations"](1, seed=31)
    port=suite["free_port"]()
    server=suite["serve"](nodes[0],"127.0.0.1",port)
    failures=[]
    try:
        with sync_playwright() as p:
            browser=launch(p)
            try:
                for case in CASES:
                    if os.environ.get("LYOKO_CASE") not in (None,case[0]): continue
                    page=browser.new_page(viewport={"width":960,"height":600})
                    errors=[]
                    page.on("pageerror",lambda e:errors.append(str(e)))
                    page.on("console",lambda m:errors.append(m.text) if m.type=="error" else None)
                    try:
                        play_case(page,f"http://127.0.0.1:{port}",*case)
                        assert not errors, errors
                    except Exception as err:
                        failures.append((case[0],str(err)))
                        print(case[0],"FAIL",err,errors,snapshot(page),flush=True)
                        if not page.is_closed(): page.screenshot(path=ART / f"{case[0]}-failure.png")
                    finally:
                        leave=page.locator(".lyoko-room [data-act=leave]").first
                        if leave.is_visible():
                            page.evaluate("() => document.exitPointerLock?.()")
                            leave.click(timeout=5000)
                            page.wait_for_function("() => !LYOKO.state",timeout=5000)
                        page.close()
            finally:
                browser.close()
    finally:
        server.shutdown()
        nodes[0].stop()
        shutil.rmtree(temp,ignore_errors=True)
    assert not failures, failures
