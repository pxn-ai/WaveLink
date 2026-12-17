"""Illustrations for the README's "Special features" section.

    python3 docs/readme/make_features.py          (from the repository root)

Sources, feature by feature:
  adaptive modulation  the ladder, switch-up thresholds and bits per symbol in wavelink/mac.py (MCS_TABLE, AUTO_LADDER);
                       the SNR trace that drives the animation is made up, and the picture says so
  LDPC                 the 5G NR base graph in wavelink/nr_bg1.py and the sizes computed by wavelink/ldpc.py
                       for a 1024-byte frame; the measured curves are in charts/ldpc-measured.svg (make_charts.py)
  encryption           wavelink/crypto.py, checked by docs/readme/check_crypto.py
  relaying             wavelink/tdma.py (route) and wavelink-chat/README.md section 3.2; results from the hardware
                       test report (T7) and the simulator table in wavelink-chat/README.md
"""
from __future__ import annotations

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from make_svgs import (AMBER, BG0, BLUE, CARD, EDGE, FONT, GREEN, MONO, MUTED, PINK,  # noqa: E402
                       SKY, TEAL, TEXT, VIOLET, defs_common, write)

from wavelink import ldpc, mac  # noqa: E402   (make_svgs puts wavelink-chat on the path)
from wavelink.nr_bg1 import BG1  # noqa: E402

PRETTY = {"qpsk": "QPSK", "16qam": "16-QAM", "64qam": "64-QAM"}
FRAC = {"1/2": "½", "2/3": "⅔", "3/4": "¾", "5/6": "⅚"}
SYM_RATE = 62.5   # ksym/s per code: 2 Mchip/s / 32 chips


def pretty(mcs: str) -> str:
    mod, _, r = mcs.partition("-")
    return PRETTY[mod] + (f" {FRAC[r]}" if r else " uncoded")


def frame(W, H, title, sub, body, label):
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="{label}">
<defs>{defs_common()}</defs>
<rect width="{W}" height="{H}" rx="22" fill="url(#bg)"/>
<text x="40" y="50" font-family="{FONT}" font-size="22" font-weight="800" fill="{TEXT}">{title}</text>
<text x="40" y="74" font-family="{FONT}" font-size="14" fill="{MUTED}">{sub}</text>
{body}
</svg>"""


def t(x, y, s, size=13, col=TEXT, weight=400, anchor="start", font=FONT, extra=""):
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="{font}" font-size="{size}" font-weight="{weight}" '
            f'fill="{col}" text-anchor="{anchor}"{extra}>{s}</text>')


def mark(cx, cy, ok, col=BG0, r=6):
    """A tick or a cross drawn with lines (no font needed)."""
    if ok:
        d = f"M {cx - r * .7:.1f} {cy:.1f} L {cx - r * .15:.1f} {cy + r * .55:.1f} L {cx + r * .75:.1f} {cy - r * .6:.1f}"
    else:
        d = f"M {cx - r * .6:.1f} {cy - r * .6:.1f} L {cx + r * .6:.1f} {cy + r * .6:.1f} M {cx + r * .6:.1f} {cy - r * .6:.1f} L {cx - r * .6:.1f} {cy + r * .6:.1f}"
    return f'<path d="{d}" stroke="{col}" stroke-width="{r * .45:.1f}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'


# ------------------------------------------------------------------------- adaptive modulation
def amc() -> None:
    W, H = 1280, 620
    ladder = mac.AUTO_LADDER
    thr = {m: mac.MCS_THRESH[m] for m in ladder}
    bits = {m: b for m, _, b in mac.MCS_TABLE}
    dur, step = 16.0, 0.25
    # made-up SNR trace (dB) that the animation follows: a link that improves, fades and recovers
    way = [(0, 7), (2, 12), (4, 19), (5.5, 29), (7.5, 29), (9, 18), (10.5, 12.2), (12.2, 6.2), (13.6, 9.8), (16, 7)]

    def snr_at(tt):
        for (t0, v0), (t1, v1) in zip(way, way[1:]):
            if t0 <= tt <= t1:
                return v0 + (v1 - v0) * (tt - t0) / (t1 - t0)
        return way[-1][1]

    times = [i * step for i in range(int(dur / step) + 1)]
    snrs = [snr_at(x) for x in times]
    act = [max([0] + [i for i, m in enumerate(ladder) if s >= thr[m]]) for s in snrs]
    kt = ";".join(f"{x / dur:.4f}" for x in times)

    # gauge
    gx, gy0, gy1 = 110, 500, 130          # 0 dB at the bottom, 32 dB at the top

    def gy(db):
        return gy0 - (gy0 - gy1) * db / 32

    parts = [f'<rect x="{gx - 22}" y="{gy1 - 10}" width="44" height="{gy0 - gy1 + 20}" rx="22" fill="{CARD}" stroke="{EDGE}"/>']
    for db in range(0, 33, 4):
        parts.append(f'<line x1="{gx - 30}" y1="{gy(db):.1f}" x2="{gx - 24}" y2="{gy(db):.1f}" stroke="{MUTED}"/>'
                     + t(gx - 36, gy(db) + 4, f"{db}", 11, MUTED, anchor="end", font=MONO))
    for m in ladder:
        parts.append(f'<line x1="{gx - 18}" y1="{gy(thr[m]):.1f}" x2="{gx + 18}" y2="{gy(thr[m]):.1f}" stroke="{AMBER}" stroke-width="1" opacity=".55"/>')
    lvl = ";".join(f"{gy(s):.1f}" for s in snrs)
    hgt = ";".join(f"{gy0 - gy(s):.1f}" for s in snrs)
    parts.append(f'<rect x="{gx - 12}" width="24" rx="12" fill="url(#brand)" opacity=".9" y="{gy(snrs[0]):.1f}" height="{gy0 - gy(snrs[0]):.1f}">'
                 f'<animate attributeName="y" values="{lvl}" keyTimes="{kt}" dur="{dur}s" repeatCount="indefinite"/>'
                 f'<animate attributeName="height" values="{hgt}" keyTimes="{kt}" dur="{dur}s" repeatCount="indefinite"/></rect>')
    parts.append(t(gx, gy0 + 34, "Es/N0 in the ACK", 13, TEXT, 700, "middle"))
    parts.append(t(gx, gy0 + 52, "(dB)", 12, MUTED, anchor="middle"))
    # numeric readout: one text per whole dB, shown when the trace rounds to it
    for db in range(5, 31):
        vis = ";".join("1" if round(s) == db else "0" for s in snrs)
        parts.append(f'<g opacity="0"><animate attributeName="opacity" values="{vis}" keyTimes="{kt}" calcMode="discrete" dur="{dur}s" repeatCount="indefinite"/>'
                     + t(gx + 44, gy1 + 6, f"{db} dB", 26, TEXT, 800, font=MONO) + "</g>")
    parts.append(t(gx + 44, gy1 + 28, "the receiver measured", 12, MUTED))

    # arrow from gauge to ladder
    parts.append(f'<path d="M 330 330 C 380 330 380 330 420 330" stroke="{MUTED}" stroke-width="2" fill="none" stroke-dasharray="5 6">'
                 f'<animate attributeName="stroke-dashoffset" from="22" to="0" dur="1s" repeatCount="indefinite"/></path>'
                 f'<polygon points="420,322 434,330 420,338" fill="{MUTED}"/>')
    parts.append(t(382, 312, "fastest rung", 12, MUTED, anchor="middle") + t(382, 356, "it clears", 12, MUTED, anchor="middle"))

    # the ladder
    lx, lw, top, rowh = 680, 400, 116, 36
    maxk = max(bits[m] for m in ladder) * SYM_RATE
    fam_col = {"qpsk": BLUE, "16qam": TEAL, "64qam": PINK}
    parts.append(t(lx - 230, top - 8, "rung", 12, MUTED, 700) + t(lx - 88, top - 8, "from", 12, MUTED, 700)
                 + t(lx, top - 8, "air rate per code", 12, MUTED, 700))
    n = len(ladder)
    for i, m in enumerate(ladder):
        y = top + (n - 1 - i) * rowh
        col = fam_col[m.split("-")[0]]
        k = bits[m] * SYM_RATE
        w = lw * k / maxk
        on = ";".join("1" if a == i else "0" for a in act)
        dim = ";".join(".22" if a != i else "1" for a in act)
        parts.append(f'<g>'
                     f'<rect x="{lx}" y="{y + 4}" width="{lw}" height="{rowh - 8}" rx="8" fill="{CARD}"/>'
                     f'<rect x="{lx}" y="{y + 4}" width="{w:.1f}" height="{rowh - 8}" rx="8" fill="{col}" opacity=".22">'
                     f'<animate attributeName="opacity" values="{dim}" keyTimes="{kt}" calcMode="discrete" dur="{dur}s" repeatCount="indefinite"/></rect>'
                     f'<rect x="{lx - 240}" y="{y + 1}" width="{lw + 340}" height="{rowh - 2}" rx="10" fill="none" stroke="{col}" stroke-width="2" opacity="0" filter="url(#glow)">'
                     f'<animate attributeName="opacity" values="{on}" keyTimes="{kt}" calcMode="discrete" dur="{dur}s" repeatCount="indefinite"/></rect>'
                     + t(lx - 230, y + 23, pretty(m), 14, TEXT, 700)
                     + t(lx - 88, y + 23, f"{thr[m]:g} dB", 13, AMBER, font=MONO)
                     + t(lx + w + 10, y + 23, f"{k:.1f} kb/s".replace(".0 ", " "), 12, MUTED, 600, font=MONO)
                     + '</g>')
    ybot = top + n * rowh
    parts.append(t(lx - 230, ybot + 26, "A loss of more than 20 % in a window, twice within 3 s, drops the link one rung for 10 s "
                                       "(at most two in TD-CDMA).", 12.5, MUTED))
    parts.append(t(lx - 230, ybot + 46, "ACKs, beacons and broadcasts always use the bottom rung, so everyone can hear them.", 12.5, MUTED))
    parts.append(t(40, H - 18, "Illustration: the SNR trace is made up. The 11 rungs, their switch-up Es/N0 and the information bits per symbol are "
                               "from wavelink/mac.py; air rate = bits per symbol × 62.5 ksym/s.", 11.5, MUTED))
    body = "\n".join(parts)
    write("features/amc.svg", frame(W, H, "Adaptive modulation and coding: every link picks its own speed",
                                    "Each ACK carries the SNR its sender measured. The next frame uses the fastest rung "
                                    "whose threshold that SNR clears, so a near station gets 64-QAM and a far one QPSK.",
                                    body, "Adaptive modulation ladder following a changing SNR"))


# ------------------------------------------------------------------------------------- LDPC
def ldpc_svg() -> None:
    W, H = 1280, 720
    K = 8192                               # one 1024-byte frame
    Z = ldpc.lifting_size(K)
    KB, NB, MB = ldpc.KB, ldpc.NB, ldpc.MB
    F = KB * Z - K
    sent_max = (K - 2 * Z) + MB * Z
    Es = {r: ldpc.coded_bits(K, r, 2) for r in (1, 2, 3, 4)}
    parts = []
    # base graph
    cs = 7.6
    bx, by = 40, 132
    parts.append(t(bx, by - 14, f"5G NR base graph 1: {MB} × {NB}, {len(BG1)} non-zero entries", 15, TEXT, 700))
    parts.append(f'<rect x="{bx - 4}" y="{by - 4}" width="{NB * cs + 8:.1f}" height="{MB * cs + 8:.1f}" rx="6" fill="{CARD}" stroke="{EDGE}"/>')
    for r, c, _ in BG1:
        col = BLUE if c < KB else (TEAL if c < KB + 4 else VIOLET)
        parts.append(f'<rect x="{bx + c * cs:.1f}" y="{by + r * cs:.1f}" width="{cs - 1.2:.1f}" height="{cs - 1.2:.1f}" rx="1.2" fill="{col}"/>')
    # layer sweep: the decoder updates the checks row by row
    parts.append(f'<rect x="{bx - 4}" y="{by}" width="{NB * cs + 8:.1f}" height="{cs:.1f}" fill="{TEXT}" opacity=".22">'
                 f'<animate attributeName="y" values="' + ";".join(f"{by + i * cs:.1f}" for i in range(MB)) +
                 f'" dur="4.6s" calcMode="discrete" repeatCount="indefinite"/></rect>')
    gy = by + MB * cs + 22
    for x0, x1, col, lab in ((0, KB, BLUE, f"information: 22 columns"), (KB, KB + 4, TEAL, "core parity"),
                              (KB + 4, NB, VIOLET, "extension parity: 42 columns")):
        parts.append(f'<rect x="{bx + x0 * cs:.1f}" y="{gy - 10}" width="{(x1 - x0) * cs - 2:.1f}" height="4" rx="2" fill="{col}"/>')
        parts.append(t(bx + (x0 + x1) / 2 * cs, gy + (26 if x1 == KB + 4 else 10), lab, 11.5, col, 600, "middle"))
    parts.append(t(bx, gy + 50, f"Each dot becomes a {Z} × {Z} shifted identity matrix (Z = {Z} for a 1 KB frame).", 12.5, MUTED))
    parts.append(t(bx, gy + 68, "The bright band is the layered decoder: it updates one row of checks at a time.", 12.5, MUTED))

    # codeword and rate matching
    cx, cw = 640, 600
    cy = 132
    parts.append(t(cx, cy - 14, f"One 1024-byte frame is one codeword", 15, TEXT, 700))
    tot = NB * Z
    sc = cw / tot

    def seg(a, b, col, y, h=26, op=1, dash=False):
        extra = f' stroke="{col}" stroke-dasharray="3 3" fill-opacity=".15"' if dash else ""
        return f'<rect x="{cx + a * sc:.1f}" y="{y}" width="{max((b - a) * sc - 1, 1):.1f}" height="{h}" rx="3" fill="{col}" opacity="{op}"{extra}/>'

    parts.append(seg(0, 2 * Z, MUTED, cy, dash=True) + seg(2 * Z, K, BLUE, cy) + seg(K, KB * Z, MUTED, cy, dash=True)
                 + seg(KB * Z, (KB + 4) * Z, TEAL, cy) + seg((KB + 4) * Z, tot, VIOLET, cy, op=.85))
    parts.append(t(cx, cy + 44, f"68Z = {tot:,} bits after encoding.", 12.5, MUTED))
    parts.append(t(cx, cy + 62, f"Never sent: the first 2Z = {2 * Z} information bits (punctured, as 5G does)", 12.5, MUTED))
    parts.append(t(cx, cy + 80, f"and the {F} filler bits that pad {K:,} information bits up to 22Z = {KB * Z:,}.", 12.5, MUTED))

    # transmitted stream with the rate brackets
    sy = cy + 120
    parts.append(t(cx, sy - 10, f"What goes on the air: the first E bits of what is left ({sent_max:,} bits, rate ⅓)", 13, TEXT, 700))
    ss = cw / sent_max
    parts.append(f'<rect x="{cx}" y="{sy}" width="{(K - 2 * Z) * ss:.1f}" height="26" rx="3" fill="{BLUE}"/>'
                 f'<rect x="{cx + (K - 2 * Z) * ss:.1f}" y="{sy}" width="{4 * Z * ss:.1f}" height="26" rx="3" fill="{TEAL}"/>'
                 f'<rect x="{cx + (K + 2 * Z) * ss:.1f}" y="{sy}" width="{(sent_max - K - 2 * Z) * ss:.1f}" height="26" rx="3" fill="{VIOLET}" opacity=".85"/>')
    rate_col = {4: AMBER, 3: GREEN, 2: SKY, 1: PINK}
    for j, r in enumerate((4, 3, 2, 1)):
        e = Es[r]
        x1 = cx + e * ss
        y = sy + 40 + j * 30
        name = {1: "½", 2: "⅔", 3: "¾", 4: "⅚"}[r]
        begin = j * 0.5
        parts.append(f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;{begin / 6:.3f};{(begin + .3) / 6:.3f};.92;1" dur="6s" repeatCount="indefinite"/>'
                     f'<line x1="{cx}" y1="{y}" x2="{x1:.1f}" y2="{y}" stroke="{rate_col[r]}" stroke-width="3" stroke-linecap="round"/>'
                     f'<line x1="{x1:.1f}" y1="{sy + 28}" x2="{x1:.1f}" y2="{y + 4}" stroke="{rate_col[r]}" stroke-dasharray="2 3"/>'
                     + t(x1 + 10, y + 5, f"rate {name}: E = {e:,} bits", 12.5, rate_col[r], 700, font=MONO) + "</g>")
    parts.append(t(cx, sy + 172, "Every rate is a prefix of the same codeword, so switching rate needs no new code.", 12.5, MUTED))

    # pipeline
    py = 610
    steps = [("1024 bytes", f"{K:,} bits"), ("pad to 22Z", f"Z = {Z}, {F} fillers"), ("systematic encode", "5G double-diagonal core"),
             ("rate match", "drop 2Z + fillers, keep E"), ("interleave", "5G bit interleaver"), ("map + send", "QPSK / 16 / 64-QAM")]
    bw, gap = 186, 20
    for i, (a, b) in enumerate(steps):
        x = 40 + i * (bw + gap)
        parts.append(f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="{i * .2:.1f}s" dur=".5s" fill="freeze"/>'
                     f'<rect x="{x}" y="{py}" width="{bw}" height="56" rx="12" fill="{CARD}" stroke="{EDGE}"/>'
                     + t(x + bw / 2, py + 24, a, 14, TEXT, 700, "middle") + t(x + bw / 2, py + 43, b, 11.5, MUTED, anchor="middle") + "</g>")
        if i:
            parts.append(f'<polygon points="{x - gap + 5},{py + 22} {x - 5},{py + 28} {x - gap + 5},{py + 34}" fill="{MUTED}"/>')
    parts.append(t(40, py + 86, "Receiver: max-log soft demapper, then layered normalised min-sum (α = 0.75), at most 20 iterations, "
                                "stopping as soon as every parity check passes.", 12.5, MUTED))
    body = "\n".join(parts)
    write("features/ldpc.svg", frame(W, H, "LDPC: the 5G NR code, written from scratch",
                                     "Encoder, rate matching, interleaver and decoder in wavelink/ldpc.py; the base graph is checked "
                                     "entry by entry against Sionna and AFF3CT.", body, "How a frame is LDPC-encoded"))


# ------------------------------------------------------------------------------- encryption
def crypto_svg() -> None:
    W, H = 1280, 520
    parts = []
    # key chain
    y = 112
    chain = [("passphrase", "--key \"our-group-secret\"", PINK), ("scrypt", "N = 2¹⁴, r = 8, p = 1", AMBER),
             ("AES-256 key", "32 bytes, never sent", TEAL), ("key ID", "978f64bb, shown in the app", SKY)]
    bw, gap = 270, 36
    for i, (a, b, col) in enumerate(chain):
        x = 40 + i * (bw + gap)
        parts.append(f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="{i * .25:.2f}s" dur=".5s" fill="freeze"/>'
                     f'<rect x="{x}" y="{y}" width="{bw}" height="60" rx="14" fill="{CARD}" stroke="{col}" stroke-width="1.6"/>'
                     + t(x + bw / 2, y + 26, a, 16, col, 800, "middle") + t(x + bw / 2, y + 46, b, 12, MUTED, anchor="middle", font=MONO) + "</g>")
        if i:
            parts.append(f'<polygon points="{x - gap + 8},{y + 23} {x - 8},{y + 30} {x - gap + 8},{y + 37}" fill="{MUTED}"/>')
    parts.append(t(40, y + 86, "Everyone in the group types the same passphrase. Matching key IDs mean matching keys, "
                               "without anyone showing the key.", 12.5, MUTED))

    # envelopes
    ey = 246
    parts.append(t(40, ey - 14, "What a station puts in the frame", 15, TEXT, 700))

    def env(y, rows, total, note):
        x = 40
        out = []
        for lab, sub, w, col in rows:
            out.append(f'<rect x="{x}" y="{y}" width="{w - 4}" height="48" rx="8" fill="{col}" opacity=".9"/>'
                       + t(x + (w - 4) / 2, y + 21, lab, 13, BG0, 800, "middle") + t(x + (w - 4) / 2, y + 38, sub, 11, BG0, 600, "middle", MONO))
            x += w
        out.append(t(x + 12, y + 21, total, 14, TEXT, 800, font=MONO) + t(x + 12, y + 39, note, 12, MUTED))
        return "".join(out)

    parts.append(t(40, ey + 6, "Messages, files, photos", 12.5, MUTED, 600))
    parts.append(env(ey + 14, [("type", "0x02", 60, MUTED), ("nonce", "12 random bytes", 150, AMBER),
                               ("ciphertext", "same length as the message", 270, TEAL), ("tag", "16 bytes", 120, PINK)],
                     "+29 bytes", "AES-256-GCM"))
    parts.append(t(40, ey + 92, "Game states, many times a second", 12.5, MUTED, 600))
    parts.append(env(ey + 100, [("type", "0x03", 60, MUTED), ("nonce", "8 bytes", 110, AMBER),
                                ("ciphertext", "a car is 28 bytes", 270, TEAL), ("tag", "8 bytes", 80, PINK)],
                     "+17 bytes", "1.5 ms less air per update at QPSK ½"))
    parts.append(t(40, ey + 176, "Sender and receiver addresses are authenticated with the ciphertext (associated data),", 12.5, MUTED))
    parts.append(t(40, ey + 194, "so a captured frame can't be replayed to another station. Every message gets a fresh nonce.", 12.5, MUTED))

    # checks
    cx, cy = 900, 232
    parts.append(f'<rect x="{cx - 20}" y="{cy - 30}" width="{W - cx - 20}" height="250" rx="16" fill="{CARD}" stroke="{EDGE}"/>')
    parts.append(t(cx, cy - 6, "Checked with wavelink/crypto.py", 14, TEXT, 700))
    checks = [("Bob, right key", "reads \"hello Bob\"", GREEN, "ok"), ("Eve, another key", "refused", PINK, "no"),
              ("same bytes sent to Carol", "refused", PINK, "no"), ("station with no key", "refused", PINK, "no"),
              ("plain text to a keyed station", "refused", PINK, "no")]
    for i, (who, res, col, sym) in enumerate(checks):
        yy = cy + 28 + i * 38
        parts.append(f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="{1 + i * .35:.2f}s" dur=".4s" fill="freeze"/>'
                     f'<circle cx="{cx + 10}" cy="{yy - 5}" r="11" fill="{col}"/>' + mark(cx + 10, yy - 5, sym == "ok")
                     + t(cx + 30, yy - 8, who, 13, TEXT, 600) + t(cx + 30, yy + 8, res, 12, col, 600) + "</g>")
    parts.append(t(40, H - 18, "Sizes and results from docs/readme/check_crypto.py, run on 17 December 2026. Key ID shown for the "
                               "example passphrase in the quick start.", 11.5, MUTED))
    body = "\n".join(parts)
    write("features/encryption.svg", frame(W, H, "End-to-end encryption with one shared passphrase",
                                           "Optional: start every station with the same --key. Only the stations in a "
                                           "conversation can read it, and a station with a key refuses anything unencrypted.",
                                           body, "How WaveLink encrypts a message"))


# ---------------------------------------------------------------------------------- relaying
def relay_svg() -> None:
    W, H = 1280, 600
    dur = 6.0
    A, B, C = (190, 300), (640, 190), (1090, 300)
    parts = []
    # links
    parts.append(f'<line x1="{A[0]}" y1="{A[1]}" x2="{C[0]}" y2="{C[1]}" stroke="{PINK}" stroke-width="2.5" stroke-dasharray="10 10" opacity=".7"/>')
    mx = (A[0] + C[0]) / 2
    parts.append(f'<circle cx="{mx}" cy="{A[1]}" r="18" fill="{BG0}" stroke="{PINK}" stroke-width="2"/>'
                 + mark(mx, A[1], False, PINK, 11)
                 + t(mx, A[1] + 46, "too far: Carol can't hear Alice (or below 5 dB)", 13, PINK, 600, "middle"))
    for P, Q in ((A, B), (B, C)):
        parts.append(f'<line x1="{P[0]}" y1="{P[1]}" x2="{Q[0]}" y2="{Q[1]}" stroke="{TEAL}" stroke-width="3" opacity=".6"/>')
        parts.append(t((P[0] + Q[0]) / 2 + (0 if P == A else 0), (P[1] + Q[1]) / 2 - 16, "≥ 7 dB", 13, TEAL, 700, "middle", MONO))
    # stations
    for (x, y), name, col, sub in ((A, "Alice", PINK, "station 1"), (B, "Bob", SKY, "relay · station 2"), (C, "Carol", GREEN, "station 3")):
        parts.append(f'<circle cx="{x}" cy="{y}" r="44" fill="{col}" opacity=".16"><animate attributeName="r" values="44;54;44" dur="3s" repeatCount="indefinite"/></circle>'
                     f'<circle cx="{x}" cy="{y}" r="34" fill="{CARD}" stroke="{col}" stroke-width="3"/>'
                     + t(x, y + 6, name, 16, TEXT, 800, "middle") + t(x, y - 50 if name == "Bob" else y + 62, sub, 12, MUTED, anchor="middle"))

    def hop(P, Q, t0, t1, col, r=9, op=1.0):
        path = f"M {P[0]} {P[1]} L {Q[0]} {Q[1]}"
        a, b = t0 / dur, t1 / dur
        return (f'<circle r="{r}" fill="{col}" opacity="0" filter="url(#glow)">'
                f'<animateMotion path="{path}" dur="{dur}s" repeatCount="indefinite" keyPoints="0;0;1;1" keyTimes="0;{a:.3f};{b:.3f};1" calcMode="linear"/>'
                f'<animate attributeName="opacity" values="0;0;{op};{op};0;0" keyTimes="0;{a:.3f};{a + .01:.3f};{b:.3f};{b + .01:.3f};1" dur="{dur}s" repeatCount="indefinite"/></circle>')

    parts.append(hop(A, B, 0.3, 1.7, PINK))
    parts.append(hop(B, C, 2.3, 3.7, PINK))
    parts.append(hop(C, B, 4.2, 5.0, GREEN, 6, .8))
    parts.append(hop(B, A, 5.0, 5.8, GREEN, 6, .8))
    # captions that follow the animation
    caps = [(0.2, 1.9, "Alice's slot: FWD frame on Bob's code, saying \"for Carol\""),
            (2.2, 3.9, "Bob's slot: Bob passes it on, on Carol's code, at the rate that suits Carol"),
            (4.1, 5.9, "Carol's ACK rides back in the slot headers, through Bob")]
    for a, b, s in caps:
        parts.append(f'<g opacity="0"><animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;{a / dur:.3f};{a / dur + .02:.3f};{b / dur:.3f};{b / dur + .02:.3f};1" dur="{dur}s" repeatCount="indefinite"/>'
                     + t(640, 96 + 14, s, 15, TEXT, 700, "middle") + "</g>")
    # slot strip
    sy, sx0, sx1 = 420, 190, 1090
    slots = [("Alice's slot", PINK), ("Bob's slot", SKY), ("Carol's slot", GREEN)]
    sw = (sx1 - sx0) / 3
    for i, (lab, col) in enumerate(slots):
        x = sx0 + i * sw
        parts.append(f'<rect x="{x + 2}" y="{sy}" width="{sw - 4}" height="34" rx="9" fill="{col}" opacity=".75"/>'
                     + t(x + sw / 2, sy + 22, lab, 13, BG0, 800, "middle"))
    parts.append(f'<g><line x1="{sx0}" y1="{sy - 8}" x2="{sx0}" y2="{sy + 42}" stroke="{TEXT}" stroke-width="2"/>'
                 f'<animateTransform attributeName="transform" type="translate" values="0 0;{sx1 - sx0} 0" keyTimes="0;1" dur="{dur}s" repeatCount="indefinite"/></g>')
    parts.append(t(sx0 - 20, sy + 22, "one cycle", 12, MUTED, anchor="end"))
    # rules
    ry = 500
    rules = ["A station looks for a relay when the destination doesn't hear it, or its messages keep timing out.",
             "The relay must hear both ends at 7 dB or more, from the link tables in every slot header. One hop only.",
             "Back to the direct path once it has been good (≥ 5 dB, no timeouts) for 5 s. Both ends show \"via Bob\"."]
    for i, s in enumerate(rules):
        parts.append(f'<circle cx="48" cy="{ry + i * 24 - 4}" r="3.5" fill="{TEAL}"/>' + t(60, ry + i * 24, s, 13, MUTED))
    parts.append(t(40, H - 14, "Rules from wavelink/tdma.py and wavelink-chat/README.md section 3.2. Timing drawn to show the order, not to scale.",
                   11.5, MUTED))
    body = "\n".join(parts)
    write("features/relay.svg", frame(W, H, "Relaying: reach a station you can't hear",
                                      "Every slot header lists how well its station hears each other one, so any station can "
                                      "work out a route through a third.", body, "A message relayed from Alice through Bob to Carol"))


if __name__ == "__main__":
    os.makedirs(os.path.join(HERE, "features"), exist_ok=True)
    amc()
    ldpc_svg()
    crypto_svg()
    relay_svg()
