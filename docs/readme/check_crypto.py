"""Check what the README's encryption section says, with the project's own wavelink/crypto.py.

    python3 docs/readme/check_crypto.py          (from the repository root; needs `pip install cryptography`)
"""
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "wavelink-chat"))
from wavelink.crypto import Crypto  # noqa: E402

ALICE, BOB, CAROL, GAME = 1, 2, 3, 5
alice, bob, eve, nokey = Crypto("our-group-secret"), Crypto("our-group-secret"), Crypto("another-secret"), Crypto(None)
msg = b"hello Bob"
sealed = alice.seal(msg, ALICE, BOB)
short = alice.seal_short(b"x" * 12, ALICE, GAME)
print(f"key ID for 'our-group-secret': {alice.key_id}   (another passphrase: {eve.key_id})")
print(f"message envelope: {len(msg)} bytes -> {len(sealed)} bytes (+{len(sealed) - len(msg)})")
print(f"game-state envelope: 12 bytes -> {len(short)} bytes (+{len(short) - 12})")
print(f"Bob with the right key: {bob.open(sealed, ALICE, BOB)}")
for what, fn in (("a station with another key", lambda: eve.open(sealed, ALICE, BOB)),
                 ("the same bytes replayed to Carol", lambda: bob.open(sealed, ALICE, CAROL)),
                 ("a station without a key", lambda: nokey.open(sealed, ALICE, BOB)),
                 ("an unencrypted message to a keyed station", lambda: bob.open(nokey.seal(msg, ALICE, BOB), ALICE, BOB))):
    try:
        print(f"{what}: opened {fn()}  <-- unexpected")
    except ValueError as e:
        print(f"{what}: refused ({e})")
