"""Regression for native pointer capture and Game Center's Escape shortcut."""
import runpy
import shutil

from playwright.sync_api import sync_playwright
from lyoko_browser_support import fixed_match_seed, launch

c = runpy.run_path("tests/browser/lyoko/lyoko-controls-browser.py")
suite = runpy.run_path("tests/games/test_lyoko.py")
_, nodes, tmp = suite["make_stations"](1, seed=31)
port = suite["free_port"]()
server = suite["serve"](nodes[0], "127.0.0.1", port)
try:
    with sync_playwright() as p, launch(p) as browser:
        page = browser.new_page(viewport={"width": 960, "height": 600})
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        with fixed_match_seed(8):
            c["start_ui"](page, f"http://127.0.0.1:{port}", 0, 0)
        page.evaluate("window.escapeTestMatch=LYOKO.state")
        canvas = page.locator("canvas.ly-world")
        def same_match():
            assert canvas.is_visible()
            assert page.evaluate("GC.open && LYOKO.state===escapeTestMatch && !LYOKO.state.matchOver")
        def lock_pointer():
            page.mouse.click(482, 300)
            page.wait_for_function("() => document.pointerLockElement===LYOKO.state.cv")
        lock_pointer()
        page.keyboard.down("w")
        page.keyboard.press("Escape")
        page.keyboard.up("w")
        page.wait_for_function("() => document.pointerLockElement===null")
        same_match()
        page.keyboard.press("Escape")  # regression: a second press must not close the view
        same_match()
        lock_pointer()
        page.mouse.down()
        try:
            assert page.evaluate("LYOKO.state.mouseFire")
            page.evaluate("document.exitPointerLock()")  # browser-driven release, no keydown
            page.wait_for_function("() => !document.pointerLockElement && !LYOKO.state.mouseFire && !LYOKO.state.draggingLook")
            same_match()
        finally:
            page.mouse.up()
        # Deliberate close still works.
        page.locator(".lyoko-room [data-act='close']").click()
        assert not canvas.is_visible()
        assert not page.evaluate("GC.open")
        assert not errors, errors
        print("Escape unlock, repeat, click to relock, native unlock input cleanup and explicit close passed")
finally:
    server.shutdown()
    for node in nodes:
        node.stop()
    shutil.rmtree(tmp, ignore_errors=True)
