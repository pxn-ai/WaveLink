"""Optional end-to-end encryption (bonus feature): AES-256-GCM.

All stations share a passphrase (``--key``).  A 256-bit key is derived with
scrypt; every message gets a random 96-bit nonce and the (src, dst) addresses
are authenticated as associated data, so a ciphertext replayed to a different
station fails authentication.  With a key set, unencrypted envelopes are refused
(otherwise anyone without the key could still talk to the network).  Requires
the ``cryptography`` package.

Game states (a car update 10-17 times a second, gone in a moment) use a shorter envelope, seal_short:
a random 64-bit nonce (the GCM nonce is it + the sender's and receiver's address + 2 fixed bytes, so
it can only repeat for the same sender: ~1 in 2^64 per pair of states) and the first 8 bytes of the
16-byte tag (a forgery has to guess 64 bits).  17 bytes on air instead of 29: ~1.5 ms less per update
at QPSK 1/2.
"""
from __future__ import annotations

import hashlib
import os

try:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
except Exception:            # pragma: no cover - optional dependency
    AESGCM = None

PLAIN, SEALED, SEALED_SHORT = 0x01, 0x02, 0x03
SHORT_NONCE, SHORT_TAG = 8, 8


class Crypto:
    def __init__(self, passphrase: str | None):
        self.enabled = bool(passphrase)
        self.key_id = ""
        if not self.enabled:
            return
        if AESGCM is None:
            raise RuntimeError("encryption needs:  pip install cryptography")
        key = hashlib.scrypt(passphrase.encode(), salt=b"WaveLink-chat", n=2 ** 14, r=8, p=1, dklen=32)
        self.aead = AESGCM(key)
        self._key = key
        self.key_id = hashlib.sha256(key).hexdigest()[:8]     # shown in UI to compare keys

    def seal(self, data: bytes, src: int, dst: int) -> bytes:
        if not self.enabled:
            return bytes([PLAIN]) + data
        nonce = os.urandom(12)
        return bytes([SEALED]) + nonce + self.aead.encrypt(nonce, data, bytes([src, dst]))

    def seal_short(self, data: bytes, src: int, dst: int) -> bytes:
        """The short envelope for game states (see the module docstring)."""
        if not self.enabled:
            return bytes([PLAIN]) + data
        n8 = os.urandom(SHORT_NONCE)
        ct = self.aead.encrypt(n8 + bytes([src & 0xFF, dst & 0xFF, 0xC4, 0x5A]), data, bytes([src, dst]))
        return bytes([SEALED_SHORT]) + n8 + ct[:-16] + ct[-16:-16 + SHORT_TAG]

    def _open_short(self, blob: bytes, src: int, dst: int) -> bytes:
        from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
        if len(blob) < 1 + SHORT_NONCE + SHORT_TAG:
            raise ValueError("short envelope too short")
        n8, ct, tag = blob[1:1 + SHORT_NONCE], blob[1 + SHORT_NONCE:-SHORT_TAG], blob[-SHORT_TAG:]
        d = Cipher(algorithms.AES(self._key),
                   modes.GCM(n8 + bytes([src & 0xFF, dst & 0xFF, 0xC4, 0x5A]), tag, min_tag_length=SHORT_TAG)
                   ).decryptor()
        d.authenticate_additional_data(bytes([src, dst]))
        return d.update(ct) + d.finalize()

    def open(self, blob: bytes, src: int, dst: int) -> tuple[bytes, bool]:
        """Returns (plaintext, was_encrypted).  Raises ValueError on failure."""
        if not blob:
            raise ValueError("empty")
        if blob[0] == PLAIN:
            if self.enabled:
                raise ValueError("unencrypted message refused (this station uses --key)")
            return blob[1:], False
        if blob[0] == SEALED_SHORT:
            if not self.enabled:
                raise ValueError("encrypted message but no key configured")
            try:
                return self._open_short(blob, src, dst), True
            except ValueError:
                raise
            except Exception:
                raise ValueError("decryption failed (wrong key?)")
        if blob[0] == SEALED:
            if not self.enabled:
                raise ValueError("encrypted message but no key configured")
            try:
                return self.aead.decrypt(blob[1:13], blob[13:], bytes([src, dst])), True
            except Exception:
                raise ValueError("decryption failed (wrong key?)")
        raise ValueError("unknown envelope")
