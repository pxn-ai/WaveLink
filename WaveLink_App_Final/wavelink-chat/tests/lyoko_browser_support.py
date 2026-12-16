"""Use hardware ANGLE when requested; keep portable SwiftShader default."""
import os


def launch(playwright):
    angle=os.environ.get("LYOKO_BROWSER_ANGLE","swiftshader")
    return playwright.chromium.launch(
        channel="chromium" if angle!="swiftshader" else None,
        executable_path=os.environ.get("LYOKO_CHROME") or None,
        args=["--use-gl=angle",f"--use-angle={angle}","--disable-backgrounding-occluded-windows",
              "--disable-renderer-backgrounding","--enable-webgl","--enable-unsafe-swiftshader",
              "--ignore-gpu-blocklist"])

def fixed_match_seed(seed):
    """Pin the disposable GameHub's match seed, not scene or player state."""
    from unittest.mock import patch
    from wavelink.games.hub import random
    randrange=random.randrange
    return patch.object(random,"randrange",side_effect=lambda *args,**kw:
                        seed if args==(1 << 31,) and not kw else randrange(*args,**kw))
