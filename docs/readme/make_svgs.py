"""Animated SVG illustrations for the top-level README.

    python3 docs/readme/make_svgs.py          (from the repository root)

Everything that looks like data is real: the chips are the project's own Walsh x scrambling codes
(wavelink/codes.py), the correlation matrices are computed from them, and the TD-CDMA slot plan is
the one captured from the simulator (docs/readme/data/sim_capture.json).
GitHub shows SVGs through <img>, which plays SMIL and CSS animation but runs no script.
"""
from __future__ import annotations

import base64
import io
import json
import math
import os
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "docs", "readme")
sys.path.insert(0, os.path.join(ROOT, "wavelink-chat"))

import numpy as np  # noqa: E402

from wavelink.codes import gold_codes, walsh_codes  # noqa: E402

FONT = "'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif"
MONO = "'SFMono-Regular', Menlo, Consolas, 'Liberation Mono', monospace"
BG0, BG1 = "#060b18", "#0b1733"
CARD, EDGE = "#0e1b38", "#22396b"
BLUE, SKY, TEAL = "#2f7bff", "#38bdf8", "#19d3c5"
TEXT, MUTED = "#e8f0ff", "#8ea3cc"
PINK, AMBER, GREEN, VIOLET = "#ff4f8b", "#fbbf24", "#34d399", "#a78bfa"
STATION = {1: PINK, 2: SKY, 3: GREEN, 4: AMBER}
NAME = {1: "Alice", 2: "Bob", 3: "Carol", 4: "Dave"}


def write(name: str, body: str) -> None:
    path = os.path.join(OUT, name)
    with open(path, "w") as f:
        f.write(body)
    print(f"{name}: {os.path.getsize(path) / 1024:.1f} KB")


def defs_common() -> str:
    return f"""
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="{BG0}"/><stop offset="1" stop-color="{BG1}"/>
  </linearGradient>
  <linearGradient id="brand" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="{BLUE}"/><stop offset="1" stop-color="{TEAL}"/>
  </linearGradient>
  <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
    <feGaussianBlur stdDeviation="4" result="b"/>
    <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>"""


def mark_png_b64(size: int = 220) -> str:
    src = os.path.join(ROOT, "wavelink-chat", "wavelink", "web", "static", "wavelink-mark.png")
    png = subprocess.run(["convert", src, "-resize", f"{size}x{size}", "-strip", "png:-"],
                         check=True, capture_output=True).stdout
    return base64.b64encode(png).decode()


def wave_path(x0, x1, y, amp, period, phase=0.0, step=4):
    pts = []
    x = x0
    while x <= x1:
        pts.append(f"{x:.1f},{y + amp * math.sin(2 * math.pi * (x / period) + phase):.1f}")
        x += step
    return "M" + " L".join(pts)


# ------------------------------------------------------------------------------------------ banner
def banner() -> None:
    W, H = 1280, 420
    waves = []
    for i, (amp, per, col, op, dur) in enumerate([(26, 260, BLUE, .55, 9), (18, 180, SKY, .45, 7),
                                                  (34, 420, TEAL, .35, 12), (12, 120, VIOLET, .30, 6)]):
        d = wave_path(-500, W + 500, 330, amp, per, i)
        waves.append(f'<path d="{d}" fill="none" stroke="{col}" stroke-width="2" opacity="{op}">'
                     f'<animateTransform attributeName="transform" type="translate" from="0 0" to="{-per * 2} 0" '
                     f'dur="{dur}s" repeatCount="indefinite"/></path>')
    # chip rain: the real chips of code 2 (Bob)
    code2 = walsh_codes(5)[2]
    chips = []
    for k, c in enumerate(code2):
        x = 640 + k * 19
        h = 16 if c > 0 else -16
        chips.append(f'<rect x="{x}" y="{min(372, 372 - h)}" width="13" height="{abs(h)}" rx="2" '
                     f'fill="{TEAL if c > 0 else BLUE}" opacity="0.0">'
                     f'<animate attributeName="opacity" values="0;.9;.25;0" keyTimes="0;.1;.6;1" '
                     f'dur="4s" begin="{k * 0.08:.2f}s" repeatCount="indefinite"/></rect>')
    # four stations on a ring, bursts travelling between them
    cx, cy, r = 1168, 168, 62
    pos = {n: (cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a)))
           for n, a in zip((1, 2, 3, 4), (-150, -30, 30, 150))}
    links, nodes = [], []
    pairs = [(1, 2), (2, 3), (3, 4), (4, 1), (1, 3), (2, 4)]
    for j, (a, b) in enumerate(pairs):
        (x1, y1), (x2, y2) = pos[a], pos[b]
        links.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{EDGE}" stroke-width="1.5"/>')
        links.append(f'<circle r="4" fill="{STATION[a]}" filter="url(#glow)">'
                     f'<animateMotion dur="2.4s" begin="{j * 0.4:.1f}s" repeatCount="indefinite" '
                     f'path="M{x1:.1f},{y1:.1f} L{x2:.1f},{y2:.1f}"/></circle>')
    for n, (x, y) in pos.items():
        nodes.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="18" fill="{CARD}" stroke="{STATION[n]}" stroke-width="2.5"/>'
                     f'<circle cx="{x:.1f}" cy="{y:.1f}" r="18" fill="none" stroke="{STATION[n]}" stroke-width="1.5">'
                     f'<animate attributeName="r" values="18;34" dur="2.4s" begin="{n * 0.6:.1f}s" repeatCount="indefinite"/>'
                     f'<animate attributeName="opacity" values=".8;0" dur="2.4s" begin="{n * 0.6:.1f}s" repeatCount="indefinite"/></circle>'
                     f'<text x="{x:.1f}" y="{y + 5:.1f}" text-anchor="middle" font-family="{FONT}" font-size="14" '
                     f'font-weight="700" fill="{TEXT}">{n}</text>'
                     f'<text x="{x:.1f}" y="{y + (38 if y > cy else -26):.1f}" text-anchor="middle" font-family="{FONT}" '
                     f'font-size="12" fill="{MUTED}">{NAME[n]}</text>')
    mark = mark_png_b64(200)
    pills = ["2.5 GHz", "32-chip Walsh CDMA", "TD-CDMA slots", "BPSK → 64-QAM", "5G NR LDPC", "GNU Radio", "AES-256-GCM"]
    px, pill_svg = 300, []
    for i, p in enumerate(pills):
        w = 14 + 7.6 * len(p)
        pill_svg.append(f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="{0.6 + i * 0.12:.2f}s" dur=".5s" fill="freeze"/>'
                        f'<rect x="{px}" y="236" width="{w:.0f}" height="30" rx="15" fill="{CARD}" stroke="{EDGE}"/>'
                        f'<text x="{px + w / 2:.0f}" y="256" text-anchor="middle" font-family="{FONT}" font-size="13" fill="{TEXT}">{p}</text></g>')
        px += w + 10
    body = f"""<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="WaveLink: a four-station TD-CDMA radio network on ANTSDR E200">
<defs>{defs_common()}
  <radialGradient id="halo" cx=".5" cy=".5" r=".5">
    <stop offset="0" stop-color="{BLUE}" stop-opacity=".35"/><stop offset="1" stop-color="{BLUE}" stop-opacity="0"/>
  </radialGradient>
  <clipPath id="frame"><rect width="{W}" height="{H}" rx="22"/></clipPath>
</defs>
<g clip-path="url(#frame)">
<rect width="{W}" height="{H}" fill="url(#bg)"/>
<g opacity=".18" stroke="{EDGE}">{''.join(f'<line x1="{x}" y1="0" x2="{x}" y2="{H}"/>' for x in range(0, W, 40))}{''.join(f'<line x1="0" y1="{y}" x2="{W}" y2="{y}"/>' for y in range(0, H, 40))}</g>
{''.join(waves)}
<circle cx="160" cy="170" r="150" fill="url(#halo)"><animate attributeName="r" values="130;160;130" dur="5s" repeatCount="indefinite"/></circle>
<image x="60" y="70" width="200" height="200" xlink:href="data:image/png;base64,{mark}" href="data:image/png;base64,{mark}"/>
<text x="296" y="140" font-family="{FONT}" font-size="86" font-weight="800" fill="url(#brand)" letter-spacing="-2">WaveLink</text>
<text x="300" y="186" font-family="{FONT}" font-size="25" font-weight="600" fill="{TEXT}">Chat, media and multiplayer games over our own radio link</text>
<text x="300" y="218" font-family="{FONT}" font-size="17" fill="{MUTED}">A 2–4 station DS-CDMA network on ANTSDR E200 radios, built on GNU Radio</text>
{''.join(pill_svg)}
<text x="300" y="306" font-family="{MONO}" font-size="13" fill="{MUTED}">Bob's spreading code #2, chip by chip ↓</text>
{''.join(chips)}
{''.join(links)}{''.join(nodes)}
<text x="{W - 24}" y="{H - 18}" text-anchor="end" font-family="{FONT}" font-size="13" fill="{MUTED}">EN2130 Communication Design Project · University of Moratuwa · 2026</text>
</g>
</svg>"""
    write("banner.svg", body)


# -------------------------------------------------------------------------------------- key stats
def stats() -> None:
    tiles = [("4", "stations", "an ANTSDR E200 + a PC each"),
             ("32", "chip Walsh codes", "exactly orthogonal in a slot"),
             ("375", "kb/s on the air", "uncoded 64-QAM, the top rung"),
             ("11", "modulation + coding rungs", "picked per link from the SNR"),
             ("5.19×", "goodput from LDPC", "measured on the ANTSDRs"),
             ("0.34 s", "median delivery + ACK", "measured on the ANTSDRs")]
    W, H = 1280, 150
    tw, gap = 200, 16
    x0 = (W - (6 * tw + 5 * gap)) / 2
    parts = []
    for i, (big, label, sub) in enumerate(tiles):
        x = x0 + i * (tw + gap)
        parts.append(f"""<g opacity="0" transform="translate(0,12)">
  <animate attributeName="opacity" from="0" to="1" begin="{i * .15:.2f}s" dur=".6s" fill="freeze"/>
  <animateTransform attributeName="transform" type="translate" from="0 12" to="0 0" begin="{i * .15:.2f}s" dur=".6s" fill="freeze"/>
  <rect x="{x}" y="10" width="{tw}" height="130" rx="16" fill="{CARD}" stroke="{EDGE}"/>
  <rect x="{x}" y="10" width="{tw}" height="4" rx="2" fill="url(#brand)"/>
  <text x="{x + tw / 2}" y="68" text-anchor="middle" font-family="{FONT}" font-size="40" font-weight="800" fill="url(#brand)">{big}</text>
  <text x="{x + tw / 2}" y="96" text-anchor="middle" font-family="{FONT}" font-size="15" font-weight="600" fill="{TEXT}">{label}</text>
  <text x="{x + tw / 2}" y="119" text-anchor="middle" font-family="{FONT}" font-size="12" fill="{MUTED}">{sub}</text>
</g>""")
    write("stats.svg", f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="Key numbers">
<defs>{defs_common()}</defs>{''.join(parts)}</svg>""")


# ----------------------------------------------------------------------------------- architecture
def architecture() -> None:
    W, H = 1280, 640
    layers = [("Browser UI", "chats · photos · voice · files · dashboard · Game Picker", "web/  (HTTP + Server-Sent Events)", VIOLET),
              ("Application", "envelope · AES-256-GCM · groups · receipts · game rooms", "node.py · games/", PINK),
              ("Link layer", "fragments · ARQ · adaptive MCS · power control · TD-CDMA · relay", "mac.py · tdma.py", AMBER),
              ("Physical layer", "CRC-32 · LDPC · framing · Walsh spreading · RRC · despreading", "grc/cdma_phy.grc (GNU Radio)", SKY),
              ("ANTSDR E200", "AD9361 · 2.5 GHz · 4 MS/s · TX1 / RX1", "Pluto-compatible firmware", TEAL)]
    lw, lh, gap, top = 470, 78, 16, 70
    left_x, right_x = 60, W - 60 - lw

    def stack(x, title, who):
        s = [f'<text x="{x + lw / 2}" y="{top - 22}" text-anchor="middle" font-family="{FONT}" font-size="20" font-weight="700" fill="{TEXT}">{title}</text>',
             f'<text x="{x + lw / 2}" y="{top - 2}" text-anchor="middle" font-family="{FONT}" font-size="13" fill="{MUTED}">{who}</text>']
        for i, (name, what, where, col) in enumerate(layers):
            y = top + 14 + i * (lh + gap)
            s.append(f'<rect x="{x}" y="{y}" width="{lw}" height="{lh}" rx="14" fill="{CARD}" stroke="{EDGE}"/>'
                     f'<rect x="{x}" y="{y}" width="6" height="{lh}" rx="3" fill="{col}"/>'
                     f'<text x="{x + 24}" y="{y + 28}" font-family="{FONT}" font-size="18" font-weight="700" fill="{col}">{name}</text>'
                     f'<text x="{x + lw - 16}" y="{y + 28}" text-anchor="end" font-family="{MONO}" font-size="12" fill="{MUTED}">{where}</text>'
                     f'<text x="{x + 24}" y="{y + 56}" font-family="{FONT}" font-size="14" fill="{TEXT}">{what}</text>')
        return "".join(s)

    yb = top + 14 + 4 * (lh + gap) + lh / 2      # antenna row centre
    ytop = top + 14 + lh / 2
    lx = left_x + lw - 30
    rx = right_x + 30
    # message going down Alice's stack, across the air, up Bob's stack
    path = f"M{lx},{ytop} L{lx},{yb} C{lx + 120},{yb + 70} {rx - 120},{yb + 70} {rx},{yb} L{rx},{ytop}"
    air = []
    for k in range(5):
        air.append(f'<path d="M{W / 2 - 60 + 0},{yb - 40 - k * 6} q 60 {-26 - k * 8} 120 0" fill="none" stroke="{TEAL}" stroke-width="2" opacity="0">'
                   f'<animate attributeName="opacity" values="0;.9;0" dur="2s" begin="{k * .3:.1f}s" repeatCount="indefinite"/></path>')
    labels = [("frame + CRC-32", 0.18), ("LDPC codeword", 0.34), ("× Walsh code #2", 0.45), ("2.5 GHz burst", 0.55),
              ("despread code #2", 0.66), ("LDPC decode ✓", 0.78), ("✓✓ ACK in Bob's slot", 0.94)]
    body = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="Protocol stack of one WaveLink station and a message from Alice to Bob">
<defs>{defs_common()}</defs>
<rect width="{W}" height="{H}" rx="22" fill="url(#bg)"/>
{stack(left_x, "Station 1 · Alice", "PC + ANTSDR E200, code #1")}
{stack(right_x, "Station 2 · Bob", "PC + ANTSDR E200, code #2")}
<path d="{path}" fill="none" stroke="{EDGE}" stroke-width="2" stroke-dasharray="6 6"/>
{''.join(air)}
<text x="{W / 2}" y="{yb + 18}" text-anchor="middle" font-family="{FONT}" font-size="15" font-weight="700" fill="{TEAL}">over the air</text>
<text x="{W / 2}" y="{yb + 38}" text-anchor="middle" font-family="{FONT}" font-size="12" fill="{MUTED}">one 4 MHz channel shared by every station</text>
<g filter="url(#glow)">
  <circle r="9" fill="{PINK}"><animateMotion dur="6s" repeatCount="indefinite" path="{path}" rotate="0"/></circle>
</g>
<g font-family="{FONT}" font-size="13" fill="{TEXT}" text-anchor="middle">
  <rect x="{W / 2 - 80}" y="{ytop - 22}" width="160" height="34" rx="17" fill="{CARD}" stroke="{EDGE}"/>
  <text x="{W / 2}" y="{ytop}" fill="{MUTED}">
    <tspan>"Hello Bob!"</tspan>
    {''.join(f'<animate attributeName="opacity" values="1" dur="6s"/>' for _ in range(0))}
  </text>
</g>
{''.join(f'''<text x="{W / 2}" y="{ytop + 46 + i * 22}" text-anchor="middle" font-family="{FONT}" font-size="14" fill="{TEXT}" opacity=".25">
  {lab}<animate attributeName="opacity" values=".25;.25;1;1;.25" keyTimes="0;{max(t - .06, 0):.2f};{t:.2f};{min(t + .1, 1):.2f};1" dur="6s" repeatCount="indefinite"/>
  <animate attributeName="fill" values="{TEXT};{TEXT};{TEAL};{TEAL};{TEXT}" keyTimes="0;{max(t - .06, 0):.2f};{t:.2f};{min(t + .1, 1):.2f};1" dur="6s" repeatCount="indefinite"/></text>''' for i, (lab, t) in enumerate(labels))}
</svg>"""
    write("architecture.svg", body)


# --------------------------------------------------------------------------------- Walsh spreading
def spreading() -> None:
    W, H = 1280, 520
    codes = walsh_codes(5)
    c2, c3 = codes[2], codes[3]
    bits = [1, -1]
    cw, x0 = 17.0, 170
    rows = {"data": 120, "code": 220, "tx": 320}

    def chip_row(vals, y, col_pos, col_neg, label, sub, anim=False):
        s = [f'<text x="40" y="{y - 6}" font-family="{FONT}" font-size="16" font-weight="700" fill="{TEXT}">{label}</text>'
             f'<text x="40" y="{y + 14}" font-family="{FONT}" font-size="12" fill="{MUTED}">{sub}</text>',
             f'<line x1="{x0}" y1="{y}" x2="{x0 + len(vals) * cw}" y2="{y}" stroke="{EDGE}"/>']
        for k, v in enumerate(vals):
            x = x0 + k * cw
            h = 30 * v
            col = col_pos if v > 0 else col_neg
            extra = ""
            if anim:
                extra = (f'<animate attributeName="opacity" values=".15;.15;1;1" keyTimes="0;{k / len(vals) * .8:.3f};{k / len(vals) * .8 + .02:.3f};1" '
                         f'dur="7s" repeatCount="indefinite"/>')
            s.append(f'<rect x="{x + 1.5}" y="{y - max(h, 0)}" width="{cw - 3}" height="{abs(h)}" rx="2" fill="{col}">{extra}</rect>')
        return "".join(s)

    data = np.repeat(bits, 32)
    code = np.tile(c2, 2)
    tx = data * code
    # despreading results, computed
    r_own = [int(np.dot(tx[i * 32:(i + 1) * 32], c2)) for i in range(2)]
    r_other = [int(np.dot(tx[i * 32:(i + 1) * 32], c3)) for i in range(2)]
    scan_x1 = x0 + 64 * cw
    body = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="Direct-sequence spreading with Walsh code 2">
<defs>{defs_common()}</defs>
<rect width="{W}" height="{H}" rx="22" fill="url(#bg)"/>
<text x="40" y="50" font-family="{FONT}" font-size="22" font-weight="800" fill="{TEXT}">Spreading: one symbol becomes 32 chips</text>
<text x="40" y="74" font-family="{FONT}" font-size="14" fill="{MUTED}">Two data symbols (+1, −1) for Bob, multiplied chip by chip by Bob's code #2 (the project's real Walsh row × scrambling sequence)</text>
{chip_row(data, rows['data'], AMBER, AMBER, "Data", "2 symbols")}
<text x="{x0 + 32 * cw / 2}" y="{rows['data'] + 24}" text-anchor="middle" font-family="{FONT}" font-size="13" fill="{AMBER}">symbol +1</text>
<text x="{x0 + 32 * cw * 1.5}" y="{rows['data'] - 12}" text-anchor="middle" font-family="{FONT}" font-size="13" fill="{AMBER}">symbol −1</text>
<text x="{x0 - 30}" y="{(rows['data'] + rows['code']) / 2 + 6}" text-anchor="middle" font-family="{FONT}" font-size="26" fill="{MUTED}">×</text>
{chip_row(code, rows['code'], BLUE, BLUE, "Code #2", "Bob, 32 chips")}
<text x="{x0 - 30}" y="{(rows['code'] + rows['tx']) / 2 + 6}" text-anchor="middle" font-family="{FONT}" font-size="26" fill="{MUTED}">=</text>
{chip_row(tx, rows['tx'], TEAL, TEAL, "On the air", "2 Mchip/s", anim=True)}
<rect x="{x0}" y="{rows['data'] - 46}" width="{2 * cw}" height="{rows['tx'] - rows['data'] + 92}" rx="4" fill="{SKY}" opacity=".12">
  <animate attributeName="x" values="{x0};{scan_x1 - 2 * cw};{scan_x1 - 2 * cw}" keyTimes="0;.8;1" dur="7s" repeatCount="indefinite"/>
</rect>
<line x1="{x0 + 32 * cw}" y1="{rows['data'] - 50}" x2="{x0 + 32 * cw}" y2="{rows['tx'] + 44}" stroke="{EDGE}" stroke-dasharray="4 5"/>
<g font-family="{FONT}">
  <rect x="40" y="392" width="580" height="104" rx="14" fill="{CARD}" stroke="{EDGE}"/>
  <text x="60" y="422" font-size="16" font-weight="700" fill="{SKY}">Bob despreads with code #2</text>
  <text x="60" y="448" font-size="14" fill="{TEXT}">Σ chips × code #2  →  <tspan font-family="{MONO}" fill="{TEAL}">{r_own[0]:+d}, {r_own[1]:+d}</tspan>  (the symbols ×32: a 15 dB processing gain)</text>
  <text x="60" y="474" font-size="13" fill="{MUTED}">Each symbol is recovered from 32 chips, so noise on single chips averages out.</text>
  <rect x="660" y="392" width="580" height="104" rx="14" fill="{CARD}" stroke="{EDGE}"/>
  <text x="680" y="422" font-size="16" font-weight="700" fill="{GREEN}">Carol despreads with her code #3</text>
  <text x="680" y="448" font-size="14" fill="{TEXT}">Σ chips × code #3  →  <tspan font-family="{MONO}" fill="{TEAL}">{r_other[0]:+d}, {r_other[1]:+d}</tspan>  (codes in a slot are orthogonal)</text>
  <text x="680" y="474" font-size="13" fill="{MUTED}">The spreading code is the address: other stations' frames vanish at despreading.</text>
</g>
</svg>"""
    write("spreading.svg", body)


# --------------------------------------------------------------------------------- orthogonality
def orthogonality() -> None:
    W, H = 1280, 470
    walsh = walsh_codes(5)[:6].astype(int)
    gold = gold_codes(5)[:6].astype(int)
    Rw, Rg = walsh @ walsh.T, gold @ gold.T

    def matrix(R, x, y, n, title, sub, norm):
        cs = 46
        s = [f'<text x="{x}" y="{y - 46}" font-family="{FONT}" font-size="19" font-weight="700" fill="{TEXT}">{title}</text>',
             f'<text x="{x}" y="{y - 24}" font-family="{FONT}" font-size="13" fill="{MUTED}">{sub}</text>']
        for i in range(R.shape[0]):
            s.append(f'<text x="{x - 12}" y="{y + i * cs + cs / 2 + 5}" text-anchor="end" font-family="{MONO}" font-size="13" fill="{MUTED}">#{i}</text>')
            s.append(f'<text x="{x + i * cs + cs / 2}" y="{y + R.shape[0] * cs + 20}" text-anchor="middle" font-family="{MONO}" font-size="13" fill="{MUTED}">#{i}</text>')
            for j in range(R.shape[1]):
                v = R[i, j]
                a = abs(v) / norm
                if i == j:
                    fill, op = TEAL, .85
                elif v == 0:
                    fill, op = CARD, 1
                else:
                    fill, op = PINK, .25 + .75 * min(1, a * 3)
                delay = (i + j) * .06
                s.append(f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="{delay:.2f}s" dur=".4s" fill="freeze"/>'
                         f'<rect x="{x + j * cs + 2}" y="{y + i * cs + 2}" width="{cs - 4}" height="{cs - 4}" rx="6" fill="{fill}" opacity="{op:.2f}" stroke="{EDGE}"/>'
                         f'<text x="{x + j * cs + cs / 2}" y="{y + i * cs + cs / 2 + 5}" text-anchor="middle" font-family="{MONO}" font-size="14" '
                         f'font-weight="700" fill="{TEXT}">{v}</text></g>')
        return "".join(s)

    body = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="Cross-correlation of the spreading codes at zero lag">
<defs>{defs_common()}</defs>
<rect width="{W}" height="{H}" rx="22" fill="url(#bg)"/>
{matrix(Rw, 120, 120, 6, "Walsh × scrambling, 32 chips (TD-CDMA)", "cross-correlation of codes #0–#5 at zero lag", 32)}
{matrix(Rg, 760, 120, 6, "Gold, 31 chips (spread ALOHA)", "the same, for the earlier code family", 31)}
<text x="{W / 2}" y="{H - 22}" text-anchor="middle" font-family="{FONT}" font-size="13" fill="{MUTED}">Computed from wavelink/codes.py. Off-diagonal zeros: bursts that start together in a slot do not interfere at all. Gold codes leak 7/31 between some pairs.</text>
</svg>"""
    write("orthogonality.svg", body)


# ------------------------------------------------------------------------------- TD-CDMA timeline
def tdcdma() -> None:
    cap = json.load(open(os.path.join(OUT, "data", "sim_capture.json")))
    plan = cap["tdma"]
    cyc = plan["cycle_ms"]
    W, H = 1280, 520
    x0, x1 = 170, 1230
    sx = (x1 - x0) / cyc

    def X(ms):
        return x0 + ms * sx

    slots = plan["slots"]
    top = 120
    parts = []
    for s in slots:
        o = s["owner"]
        col = STATION.get(o, MUTED)
        name = NAME.get(o, "join slot")
        x, w = X(s["start_ms"]), s["len_ms"] * sx
        label = f"{name}" + (" · sending a file" if o == 1 else (" · idle" if o else ""))
        parts.append(f'<rect x="{x + 1}" y="{top}" width="{w - 2}" height="54" rx="10" fill="{col}" opacity="{.9 if o else .25}"/>'
                     f'<text x="{x + w / 2}" y="{top + 24}" text-anchor="middle" font-family="{FONT}" font-size="{15 if w > 140 else 12}" font-weight="700" fill="{BG0 if o else TEXT}">{name if w < 140 else label}</text>'
                     f'<text x="{x + w / 2}" y="{top + 43}" text-anchor="middle" font-family="{MONO}" font-size="11" fill="{BG0 if o else TEXT}">{s["len_ms"]:g} ms</text>')
    lanes = [("code #0", "broadcast code", MUTED),
             ("code #2", "Bob's code", SKY),
             ("code #3", "Carol's code", GREEN),
             ("code #5", "game code", VIOLET)]
    ly0 = 230
    for i, (nm, what, col) in enumerate(lanes):
        y = ly0 + i * 52
        parts.append(f'<text x="40" y="{y + 18}" font-family="{MONO}" font-size="14" font-weight="700" fill="{col}">{nm}</text>'
                     f'<text x="40" y="{y + 34}" font-family="{FONT}" font-size="11" fill="{MUTED}">{what}</text>'
                     f'<line x1="{x0}" y1="{y + 17}" x2="{x1}" y2="{y + 17}" stroke="{EDGE}"/>')
    hdr = 7.0   # drawn length of a slot header (illustrative)
    for s in slots:
        if s["owner"]:
            parts.append(f'<rect x="{X(s["start_ms"]) + 2}" y="{ly0 + 4}" width="{hdr * sx:.1f}" height="26" rx="5" fill="{STATION[s["owner"]]}" opacity=".9"/>')
    parts.append(f'<text x="{X(slots[0]["start_ms"] + hdr) + 10}" y="{ly0 + 22}" font-family="{FONT}" font-size="12" fill="{MUTED}">'
                 f'every slot opens with its owner\'s header: slot plan, link table and the ACKs for everything heard last cycle</text>')
    a = slots[0]
    parts.append(f'<rect x="{X(a["start_ms"]) + 2}" y="{ly0 + 52 + 4}" width="{(a["len_ms"] - .5) * sx - 4:.1f}" height="26" rx="5" fill="{SKY}" opacity=".85"/>'
                 f'<text x="{X(a["start_ms"] + a["len_ms"] / 2)}" y="{ly0 + 52 + 22}" text-anchor="middle" font-family="{FONT}" font-size="12" font-weight="600" fill="{BG0}">'
                 f'Alice → Bob: file fragments, spread with Bob\'s code, alongside her header</text>')
    parts.append(f'<text x="{X(a["start_ms"] + a["len_ms"] / 2)}" y="{ly0 + 104 + 22}" text-anchor="middle" font-family="{FONT}" font-size="12" fill="{MUTED}">'
                 f'a message for Carol in the same slot would ride here at the same moment, orthogonal to Bob\'s burst</text>')
    for s in slots[:3]:
        parts.append(f'<rect x="{X(s["start_ms"]) + 2}" y="{ly0 + 156 + 4}" width="{hdr * sx:.1f}" height="26" rx="5" fill="{VIOLET}" opacity=".55" stroke="{VIOLET}" stroke-dasharray="3 3"/>')
    parts.append(f'<text x="{X(slots[0]["start_ms"] + hdr) + 10}" y="{ly0 + 156 + 22}" font-family="{FONT}" font-size="12" fill="{MUTED}">'
                 f'while a game runs: each station\'s live state (a car is 28 bytes) to everyone</text>')
    # time axis
    for ms in range(0, int(cyc) + 1, 20):
        parts.append(f'<line x1="{X(ms)}" y1="{top + 62}" x2="{X(ms)}" y2="{top + 68}" stroke="{MUTED}"/>'
                     f'<text x="{X(ms)}" y="{top + 84}" text-anchor="middle" font-family="{MONO}" font-size="11" fill="{MUTED}">{ms}</text>')
    parts.append(f'<text x="{x1}" y="{top + 100}" text-anchor="end" font-family="{FONT}" font-size="11" fill="{MUTED}">ms into the cycle</text>')
    dur = 6.0
    play = (f'<g><line x1="{x0}" y1="{top - 10}" x2="{x0}" y2="{ly0 + 200}" stroke="{TEXT}" stroke-width="2" opacity=".8"/>'
            f'<polygon points="{x0 - 7},{top - 18} {x0 + 7},{top - 18} {x0},{top - 8}" fill="{TEXT}"/>'
            f'<animateTransform attributeName="transform" type="translate" from="0 0" to="{x1 - x0} 0" dur="{dur}s" repeatCount="indefinite"/></g>')
    body = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="One TD-CDMA cycle">
<defs>{defs_common()}</defs>
<rect width="{W}" height="{H}" rx="22" fill="url(#bg)"/>
<text x="40" y="50" font-family="{FONT}" font-size="22" font-weight="800" fill="{TEXT}">TD-CDMA: a slot per station, a code per destination</text>
<text x="40" y="74" font-family="{FONT}" font-size="14" fill="{MUTED}">One {cyc:g} ms cycle, captured from the simulator while Alice sends a 600 KB file to Bob (slot plan v{plan["ver"]}, 3 stations). Slot lengths are the captured plan; the code lanes are a sketch.</text>
<text x="40" y="{top + 32}" font-family="{FONT}" font-size="16" font-weight="700" fill="{TEXT}">Slots</text>
{''.join(parts)}
{play}
</svg>"""
    write("tdcdma.svg", body)


# ------------------------------------------------------------------------------- signal chain
def signal_chain() -> None:
    W, H = 1280, 360
    tx = ["MAC TX", "CRC-32", "LDPC encoder", "Framer", "5 code lanes", "Burst combiner", "RRC shaping", "ANTSDR TX1"]
    rx = ["ANTSDR RX1", "RRC matched filter", "Despreader", "4 soft demappers", "LDPC decoder", "CRC-32 check", "MAC RX"]
    custom = {"LDPC encoder", "Framer", "Burst combiner", "Despreader", "LDPC decoder", "MAC TX", "MAC RX"}

    def row(blocks, y, col, title):
        n = len(blocks)
        bw, gap = 128, (W - 80 - len(blocks) * 128) / (n - 1)
        s = [f'<text x="40" y="{y - 18}" font-family="{FONT}" font-size="16" font-weight="700" fill="{col}">{title}</text>']
        for i, b in enumerate(blocks):
            x = 40 + i * (bw + gap)
            stroke = col if b in custom else EDGE
            s.append(f'<rect x="{x}" y="{y}" width="{bw}" height="52" rx="10" fill="{CARD}" stroke="{stroke}" stroke-width="{2 if b in custom else 1}"/>'
                     f'<text x="{x + bw / 2}" y="{y + 31}" text-anchor="middle" font-family="{FONT}" font-size="13" fill="{TEXT}">{b}</text>')
            if i < n - 1:
                ax = x + bw
                s.append(f'<line x1="{ax + 2}" y1="{y + 26}" x2="{ax + gap - 2}" y2="{y + 26}" stroke="{col}" stroke-width="2" '
                         f'stroke-dasharray="4 6"><animate attributeName="stroke-dashoffset" from="20" to="0" dur=".8s" repeatCount="indefinite"/></line>')
        return "".join(s)

    body = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="The GNU Radio flowgraph">
<defs>{defs_common()}</defs>
<rect width="{W}" height="{H}" rx="22" fill="url(#bg)"/>
<text x="40" y="44" font-family="{FONT}" font-size="20" font-weight="800" fill="{TEXT}">grc/cdma_phy.grc · one GNU Radio flowgraph per station</text>
<text x="40" y="66" font-family="{FONT}" font-size="13" fill="{MUTED}">Stock GNU Radio blocks plus seven Embedded Python blocks (outlined). The app compiles it with grcc at start-up and talks to it only through the MAC TX and MAC RX blocks.</text>
{row(tx, 120, PINK, "Transmit")}
{row(rx, 250, SKY, "Receive")}
</svg>"""
    write("signal-chain.svg", body)


# ---------------------------------------------------------------------------------- team card
def team() -> None:
    members = [("K. A. P. R. Kaluarachchi", "240313D", "Pasan", "PHY signal processing and coding",
                "Walsh and Gold codes · modem to 64-QAM · LDPC and Golay · error-rate measurements", BLUE),
               ("W. D. D. S. V. Rathnasiri", "240559K", "Santhushi", "GNU Radio and hardware",
                "cdma_phy.grc and its Embedded Python blocks · ANTSDR set-up · mid-evaluation tools", TEAL),
               ("R. R. Karunaratna", "240334R", "Ravisha", "Link layer and medium access",
                "ARQ · adaptive modulation and coding · power control · TD-CDMA · relaying · simulators", AMBER),
               ("M. G. A. S. Karunananda", "240325P", "Daneesha", "Application and user interface",
                "messaging · encryption · game center · radio dashboard · demonstration", PINK)]
    W, H = 1280, 300
    cw, gap = 290, 23
    x0 = (W - 4 * cw - 3 * gap) / 2
    parts = []
    for i, (name, idx, short, role, what, col) in enumerate(members):
        x = x0 + i * (cw + gap)
        initials = "".join(w[0] for w in short.split())[:2]
        words, lines, cur = what.split(" · "), [], ""
        for w in words:
            t = (cur + " · " + w) if cur else w
            if len(t) > 38:
                lines.append(cur)
                cur = w
            else:
                cur = t
        lines.append(cur)
        parts.append(f"""<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="{i * .2:.1f}s" dur=".6s" fill="freeze"/>
<rect x="{x}" y="20" width="{cw}" height="260" rx="18" fill="{CARD}" stroke="{EDGE}"/>
<circle cx="{x + cw / 2}" cy="78" r="36" fill="none" stroke="{col}" stroke-width="3"/>
<circle cx="{x + cw / 2}" cy="78" r="36" fill="none" stroke="{col}" stroke-width="2" opacity=".6">
  <animate attributeName="r" values="36;50" dur="2.6s" begin="{i * .5:.1f}s" repeatCount="indefinite"/>
  <animate attributeName="opacity" values=".6;0" dur="2.6s" begin="{i * .5:.1f}s" repeatCount="indefinite"/></circle>
<text x="{x + cw / 2}" y="88" text-anchor="middle" font-family="{FONT}" font-size="28" font-weight="800" fill="{col}">{initials}</text>
<text x="{x + cw / 2}" y="142" text-anchor="middle" font-family="{FONT}" font-size="16" font-weight="700" fill="{TEXT}">{name}</text>
<text x="{x + cw / 2}" y="162" text-anchor="middle" font-family="{MONO}" font-size="12" fill="{MUTED}">{idx}</text>
<text x="{x + cw / 2}" y="192" text-anchor="middle" font-family="{FONT}" font-size="14" font-weight="700" fill="{col}">{role}</text>
{''.join(f'<text x="{x + cw / 2}" y="{216 + k * 18}" text-anchor="middle" font-family="{FONT}" font-size="12" fill="{MUTED}">{ln}</text>' for k, ln in enumerate(lines))}
</g>""")
    write("team.svg", f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="Team WaveLink">
<defs>{defs_common()}</defs>{''.join(parts)}</svg>""")


# ------------------------------------------------------------------------------------ dividers
def divider() -> None:
    W, H = 1280, 24
    d = wave_path(-200, W + 200, 12, 6, 100)
    write("divider.svg", f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="">
<defs>{defs_common()}</defs>
<path d="{d}" fill="none" stroke="url(#brand)" stroke-width="2" opacity=".8">
<animateTransform attributeName="transform" type="translate" from="0 0" to="-200 0" dur="4s" repeatCount="indefinite"/></path></svg>""")


if __name__ == "__main__":
    banner()
    stats()
    architecture()
    spreading()
    orthogonality()
    tdcdma()
    signal_chain()
    team()
    divider()
