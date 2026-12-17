"""Turn the team's full-size screenshots into the README's screens.

Reads wavelink-chat/assets/Screenshots (2880x1800 captures from a Mac), crops off the
browser's address bar, blurs the two photos of real people sent in the broadcast
screenshot, and writes 1280-wide JPEGs to docs/readme/screens. Run from the repo root.
"""
import os
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "wavelink-chat", "assets", "Screenshots")
OUT = os.path.join(ROOT, "docs", "readme", "screens")
TOP = 106  # browser address bar, in 2880x1800 pixels

SHOTS = {
    "Chat_UI_with_spectrum.jpeg": ("live-broadcast.jpg", [(786, 444, 1690, 944), (786, 1050, 1690, 1556)]),
    "chat_UI_with_time_slots.jpeg": ("live-relay.jpg", []),
    "UNO_gameplay.jpeg": ("live-uno.jpg", []),
}

for src, (dst, blur) in SHOTS.items():
    im = Image.open(os.path.join(SRC, src)).convert("RGB")
    for box in blur:
        im.paste(im.crop(box).filter(ImageFilter.GaussianBlur(40)), box[:2])
    im = im.crop((0, TOP, im.width, im.height))
    im = im.resize((1280, round(im.height * 1280 / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, dst), quality=84, optimize=True, progressive=True)
    print(dst, im.size, os.path.getsize(os.path.join(OUT, dst)) // 1024, "KB")
