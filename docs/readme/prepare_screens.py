"""Turn the team's full-size screenshots into the README's screens.

Reads wavelink-chat/assets/Screenshots (2880x1800 captures from a Mac), crops off the
browser's address bar, blurs the two photos of real people sent in the broadcast
screenshot, and writes 1280-wide JPEGs to docs/readme/screens. Run from the repo root.
Pass another folder as the first argument to read the screenshots from there instead;
a screenshot that isn't in the folder is skipped.
"""
import os
import sys
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "wavelink-chat", "assets", "Screenshots")
OUT = os.path.join(ROOT, "docs", "readme", "screens")
TOP = 106 / 1800  # browser address bar, as a share of the height

SHOTS = {
    "Chat_UI_with_spectrum.jpeg": ("live-broadcast.jpg", [(786, 444, 1690, 944), (786, 1050, 1690, 1556)]),
    "chat_UI_with_time_slots.jpeg": ("live-relay.jpg", []),
    "UNO_gameplay.jpeg": ("live-uno.jpg", []),
    "Chat_UI_with_constellation.png": ("live-constellation.jpg", []),
    "Chat_UI_with_time_slots.png": ("live-lead.jpg", []),
    "UNO_card.png": ("uno-card.jpg", []),
    "slot_rush_card.png": ("slot-rush-card.jpg", []),
    "Slot_rush_gameplay_Carrier_Peak.png": ("slot-rush-carrier-peak.jpg", []),
    "Slot_rush_gameplay_PCB_Speedway.png": ("slot-rush-pcb-speedway.jpg", []),
    "code_lyoko_card.png": ("lyoko-card.jpg", []),
    "Code_lyoko_characters.png": ("lyoko-warriors.jpg", []),
    "Code_lyoko_gameplay.png": ("lyoko-forest.jpg", []),
    "Element_pals_card.png": ("element-pals-card.jpg", []),
}

for src, (dst, blur) in SHOTS.items():
    if not os.path.exists(os.path.join(SRC, src)):
        continue
    im = Image.open(os.path.join(SRC, src)).convert("RGB")
    for box in blur:
        im.paste(im.crop(box).filter(ImageFilter.GaussianBlur(40)), box[:2])
    im = im.crop((0, round(TOP * im.height), im.width, im.height))
    im = im.resize((1280, round(im.height * 1280 / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, dst), quality=84, optimize=True, progressive=True)
    print(dst, im.size, os.path.getsize(os.path.join(OUT, dst)) // 1024, "KB")
