"""Charts and the GIF for the top-level README.

    python3 docs/readme/make_charts.py          (from the repository root; needs matplotlib)

Every number plotted comes from a file in this repository or from the hardware test report:
  docs/final_report/source/data/*.dat   computed with the project's PHY (scripts/figsim.py)
  docs/readme/data/ldpc_measured.json  measured with the project's LDPC code (docs/readme/measure_ldpc.py, 17 Dec 2026)
  docs/readme/data/sim_capture.json     captured from `python3 -m wavelink sim --nodes 3` (17 Dec 2026)
  wavelink-chat/README.md, sections 3.5 and 4.1   simulator results (tests/networking, tests/games)
  docs/hardware_tests/WaveLink_Hardware_Test_Report.pdf   measurements on the ANTSDR E200s (4 Dec 2026)
"""
from __future__ import annotations

import json
import os

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from matplotlib import animation  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "docs", "readme", "charts")
DATA = os.path.join(ROOT, "docs", "final_report", "source", "data")
os.makedirs(OUT, exist_ok=True)

BG, CARD, EDGE = "#060b18", "#0e1b38", "#22396b"
BLUE, SKY, TEAL = "#2f7bff", "#38bdf8", "#19d3c5"
TEXT, MUTED = "#e8f0ff", "#8ea3cc"
PINK, AMBER, GREEN, VIOLET = "#ff4f8b", "#fbbf24", "#34d399", "#a78bfa"

plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 11, "svg.fonttype": "path", "svg.hashsalt": "wavelink",
    "figure.facecolor": BG, "axes.facecolor": CARD, "savefig.facecolor": BG,
    "axes.edgecolor": EDGE, "axes.labelcolor": TEXT, "axes.titlecolor": TEXT, "axes.titleweight": "bold",
    "axes.titlesize": 13, "axes.titlelocation": "left", "axes.titlepad": 12,
    "xtick.color": MUTED, "ytick.color": MUTED, "grid.color": EDGE, "grid.linewidth": .6,
    "axes.grid": True, "legend.frameon": False, "legend.labelcolor": TEXT, "legend.fontsize": 9.5,
    "axes.spines.top": False, "axes.spines.right": False,
})


def load(name):
    with open(os.path.join(DATA, name)) as f:
        head = f.readline().split()
    arr = np.loadtxt(os.path.join(DATA, name), skiprows=1, ndmin=2)
    return {h: arr[:, i] for i, h in enumerate(head)}


def source(fig, text):
    import textwrap
    w = int(fig.get_figwidth() * 15)
    fig.text(0.012, -0.01, "\n".join(textwrap.wrap(text, w)), color=MUTED, fontsize=8.5, ha="left", va="top")


def save(fig, name, **kw):
    path = os.path.join(OUT, name)
    fig.savefig(path, bbox_inches="tight", pad_inches=0.25, metadata={"Date": None} if name.endswith(".svg") else None, **kw)
    plt.close(fig)
    print(f"{name}: {os.path.getsize(path) / 1024:.0f} KB")


# ------------------------------------------------------------------ FER waterfalls
def fer():
    fams = [("QPSK", BLUE, [("qpsk12", "½"), ("qpsk34", "¾"), ("qpsk56", "⅚")]),
            ("16-QAM", TEAL, [("qam12", "½"), ("qam23", "⅔"), ("qam34", "¾"), ("qam56", "⅚"), ("qamunc", "uncoded")]),
            ("64-QAM", PINK, [("q64_12", "½"), ("q64_23", "⅔"), ("q64_34", "¾"), ("q64_56", "⅚"), ("q64unc", "uncoded")])]
    fig, ax = plt.subplots(figsize=(11, 5.2))
    styles = ["-", "--", "-.", ":", (0, (1, 1))]
    for fam, col, items in fams:
        for k, (key, lab) in enumerate(items):
            d = load(f"fer_{key}_all.dat")
            y = np.where(d["fer"] > 0, d["fer"], np.nan)
            ax.semilogy(d["esn0"], y, color=col, ls=styles[k], lw=2, marker="o", ms=2.5, label=f"{fam} {lab}")
    for key in ("qamunc", "q64unc"):
        t = load(f"fer_{key}_theory.dat")
        ax.semilogy(t["esn0"], t["fer"], color=MUTED, lw=1, alpha=.7)
    ax.set_ylim(5e-4, 1.3)
    ax.set_xlim(-1, 30)
    ax.set_xlabel("Es/N0 (dB)")
    ax.set_ylabel("frame error rate")
    ax.set_title("Frame error rate of 1 KB frames: each LDPC rate buys several dB")
    ax.legend(ncol=3, loc="lower left", bbox_to_anchor=(0, 0), columnspacing=1.2)
    source(fig, "Simulation: the project's PHY on AWGN with ideal synchronisation (scripts/figsim.py, final report). "
                "Thin grey lines: theory for uncoded 16- and 64-QAM.")
    save(fig, "fer.svg")


def load_se():
    with open(os.path.join(DATA, "se.dat")) as f:
        f.readline()
        rows = [ln.split() for ln in f if ln.strip()]
    return {"bits": np.array([float(r[1]) for r in rows]), "awgn": np.array([float(r[2]) for r in rows]),
            "fullrx": np.array([float(r[3]) for r in rows])}


# ------------------------------------------------------------- spectral efficiency + ladder
def efficiency():
    d = {k: v for k, v in load_se().items()}
    names = {"qpsk12": "QPSK ½", "qam56": "16-QAM ⅚", "q64_56": "64-QAM ⅚", "q64unc": "64-QAM", "qamunc": "16-QAM"}
    fig, ax = plt.subplots(figsize=(11, 5))
    x = np.linspace(-2, 30, 300)
    ax.plot(x, np.log2(1 + 10 ** (x / 10)), color=MUTED, lw=1.4, label="Shannon capacity log₂(1+Es/N0)")
    lad = [(5, 1), (6, 1.5), (7, 1.6667), (9.5, 2), (11, 2.6667), (12.5, 3), (14, 3.3333), (16.5, 4), (17.5, 4.5), (19, 5), (27.5, 6), (30, 6)]
    lx, ly = zip(*lad)
    ax.step(lx, ly, where="post", color=AMBER, lw=2.2, label="adaptive ladder (TD-CDMA): switch-up thresholds")
    ax.scatter(d["awgn"], d["bits"], color=BLUE, s=36, zorder=3, label="LDPC on AWGN, 10 % FER")
    ax.scatter(d["fullrx"], d["bits"], color=TEAL, marker="s", s=34, zorder=3, label="full receiver (sync, CFO, despreading)")
    with open(os.path.join(DATA, "se.dat")) as f:
        rows = [ln.split() for ln in f.readlines()[1:]]
    for name, bits, aw, full, ladder in rows:
        if name in names:
            ax.annotate(names[name], (float(full), float(bits)), xytext=(6, -14), textcoords="offset points", color=TEXT, fontsize=9)
    ax.set_xlim(-2, 30)
    ax.set_ylim(0, 7)
    ax.set_xlabel("Es/N0 (dB)")
    ax.set_ylabel("information bits per symbol")
    ax.set_title("Adaptive modulation and coding: 1 to 6 bits per symbol, picked per link")
    ax.legend(loc="upper left")
    source(fig, "Simulation: thresholds from wavelink/mac.py, operating points from the final report (data/se.dat). "
                "×62.5 ksym/s gives the air rate: 6 bits = 375 kb/s.")
    save(fig, "efficiency.svg")


# ---------------------------------------------------------------- constellations
def constellations():
    panels = [("const_qpsk.dat", "QPSK, 12.1 dB", BLUE), ("const_qam.dat", "16-QAM, 24.7 dB", TEAL),
              ("const_q64.dat", "64-QAM, 30.8 dB", SKY),
              ("const_slot_walsh.dat", "Walsh slot of 4: 34.0 dB", GREEN),
              ("const_slot_gold.dat", "Gold slot of 4: 11.6 dB", PINK)]
    fig, axs = plt.subplots(1, 5, figsize=(15, 3.6))
    for ax, (fn, title, col) in zip(axs, panels):
        d = load(fn)
        ax.scatter(d["i"], d["q"], s=2.5, color=col, alpha=.7, linewidths=0)
        ax.set_aspect("equal")
        lim = 1.45
        ax.set_xlim(-lim, lim)
        ax.set_ylim(-lim, lim)
        ax.set_xticks([])
        ax.set_yticks([])
        ax.set_title(title, fontsize=10.5, loc="center")
        for s in ax.spines.values():
            s.set_visible(True)
            s.set_color(EDGE)
    fig.suptitle("What the receiver sees after despreading", color=TEXT, fontweight="bold", x=0.012, ha="left", y=1.02)
    source(fig, "Simulation with the project's receiver (3 kHz carrier offset, random phase), final report. Right two: uncoded 64-QAM "
                "to four destinations at once at 35 dB each; with Gold codes the other three bursts leak in.")
    save(fig, "constellations.png", dpi=110)


# --------------------------------------------------------------------- spectrum
def spectrum():
    d = load("psd.dat")
    fig, ax = plt.subplots(figsize=(11, 4))
    ax.axvspan(-1.35, 1.35, color=BLUE, alpha=.10)
    ax.axvspan(-1.4, 1.4, ymin=0, ymax=.035, color=AMBER, alpha=.9)
    ax.fill_between(d["f"], d["p"], -70, color=SKY, alpha=.18)
    ax.plot(d["f"], d["p"], color=SKY, lw=1.8)
    ax.text(0, -50, "Rc(1+α) = 2.7 MHz", color=TEXT, ha="center")
    ax.text(1.42, -66, "2.8 MHz occupied,\nmeasured on the ANTSDR", color=AMBER, fontsize=9, va="bottom")
    ax.set_xlim(-2, 2)
    ax.set_ylim(-70, 5)
    ax.set_xlabel("offset from the 2.5 GHz carrier (MHz)")
    ax.set_ylabel("PSD (dB)")
    ax.set_title("2 Mchip/s with an RRC pulse (α = 0.35) fits inside the 4 MHz channel")
    source(fig, "Curve: bursts from the project's modulator (final report). Amber bar: hardware test T1, −1400 to +1400 kHz.")
    save(fig, "spectrum.svg")


# ---------------------------------------------------------------- TD-CDMA vs ALOHA
def mac_compare():
    scen = ["4 stations at once\n(real radios)", "4 stations at once\n(idealised radios)", "near-far:\nthe far station",
            "one 1 MB transfer\n(2 stations)"]
    td = [(236, 236), (222, 226), (69, 69), (252, 252)]
    al = [(58, 65), (302, 323), (43, 44), (237, 237)]
    fig, ax = plt.subplots(figsize=(11, 4.6))
    x = np.arange(len(scen))
    w = .36
    for off, vals, col, lab in ((-w / 2, td, TEAL, "TD-CDMA, Walsh codes"), (w / 2, al, PINK, "spread ALOHA, Gold codes")):
        lo = np.array([v[0] for v in vals])
        hi = np.array([v[1] for v in vals])
        bars = ax.bar(x + off, hi, w * .92, color=col, alpha=.9, label=lab)
        for b, a, h in zip(bars, lo, hi):
            ax.text(b.get_x() + b.get_width() / 2, h + 6, f"{a:g}" if a == h else f"{a:g}–{h:g}", ha="center", color=TEXT, fontsize=10)
    ax.set_xticks(x, scen)
    ax.set_ylabel("goodput (kb/s)")
    ax.set_ylim(0, 360)
    ax.grid(axis="x", visible=False)
    ax.set_title("Why time slots: on real radios a station cannot hear while it transmits")
    ax.legend(loc="upper right")
    source(fig, "Simulation: tests/networking/test_edge.py on the numpy simulator, ranges over two runs (wavelink-chat/README.md §3.5). "
                "Not shown: two stations out of range reach each other through a relay only with TD-CDMA (107 kb/s).")
    save(fig, "mac-compare.svg")


# ---------------------------------------------------------------------- hardware
def hardware():
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(13, 4.8), gridspec_kw={"width_ratios": [1.15, 1]})
    labels = ["--fec off\n(BPSK)", "--mod qpsk", "--mod 16qam", "auto\n(64-QAM, LDPC)"]
    vals = [35.0, 49.0, 119.1, 181.6]
    cols = [MUTED, BLUE, TEAL, PINK]
    bars = a1.bar(labels, vals, color=cols, width=.62)
    for b, v in zip(bars, vals):
        a1.text(b.get_x() + b.get_width() / 2, v + 4, f"{v:g} kb/s", ha="center", color=TEXT, fontsize=10)
    a1.text(0, 35 + 26, "308 retransmissions", ha="center", color=MUTED, fontsize=8.5)
    a1.text(3, 181.6 + 26, "0 retransmissions", ha="center", color=MUTED, fontsize=8.5)
    a1.set_ylim(0, 230)
    a1.set_ylabel("goodput (kb/s)")
    a1.grid(axis="x", visible=False)
    a1.set_title("Same two ANTSDRs, different settings (test T2-B)")
    d = [0.5, 1, 3, 6]
    g = [54.0, 165.0, 94.8, 76.6]
    snr = [10.4, 13.8, 9.7, 9.0]
    mod = ["16-QAM", "64-QAM", "64-QAM", "16-QAM"]
    a2.plot(d, g, color=SKY, lw=2.2, marker="o", ms=8)
    for x, y, s, m in zip(d, g, snr, mod):
        a2.annotate(f"{m}\n{s:g} dB", (x, y), xytext=(0, 12), textcoords="offset points", ha="center", color=TEXT, fontsize=9)
    a2.annotate("receiver overloaded:\n116 retransmissions", (0.5, 54), xytext=(1.2, 22), color=AMBER, fontsize=9,
                arrowprops=dict(arrowstyle="->", color=AMBER))
    a2.set_xlim(0, 6.6)
    a2.set_ylim(0, 215)
    a2.set_xlabel("distance between the antennas (m)")
    a2.set_ylabel("goodput (kb/s)")
    a2.set_title("Distance sweep (test T2-A)")
    source(fig, "Hardware: docs/hardware_tests/WaveLink_Hardware_Test_Report.pdf, ANTSDR E200 pair at 2.5 GHz, Telecom Lab, 4 Dec 2026. "
                "LDPC with adaptive modulation moved 5.19× the uncoded goodput.")
    fig.tight_layout(w_pad=3)
    save(fig, "hardware.svg")


# ------------------------------------------------------------------------ games
def games():
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(13, 4.4))
    n = np.array([2, 3, 4])
    med = [(0.16, 0.16), (0.22, 0.24), (0.40, 0.41)]
    p90 = [(0.18, 0.21), (0.31, 0.32), (0.53, 0.58)]
    for vals, col, lab, off in ((med, TEAL, "median", -.15), (p90, VIOLET, "90th percentile", .15)):
        lo = np.array([v[0] for v in vals])
        hi = np.array([v[1] for v in vals])
        bars = a1.bar(n + off, hi, .28, color=col, label=lab)
        for b, a, h in zip(bars, lo, hi):
            a1.text(b.get_x() + b.get_width() / 2, h + .012, f"{a:g}" if a == h else f"{a:g}–{h:g}", ha="center", color=TEXT, fontsize=9)
    a1.set_xticks(n, [f"{k} stations" for k in n])
    a1.set_ylabel("seconds")
    a1.set_ylim(0, .7)
    a1.grid(axis="x", visible=False)
    a1.legend(loc="upper left")
    a1.set_title("UNO: from a move to every screen showing it")
    upd = [(10.0, 10.0), (6.1, 6.45), (3.5, 3.7)]
    lo = np.array([u[0] for u in upd])
    hi = np.array([u[1] for u in upd])
    a2.fill_between(n, lo, hi, color=AMBER, alpha=.25)
    a2.plot(n, (lo + hi) / 2, color=AMBER, lw=2.2, marker="o", ms=8)
    for x, a, h in zip(n, lo, hi):
        a2.text(x, h + .5, f"{a:g}" if a == h else f"{a:g}–{h:g}", ha="center", color=TEXT, fontsize=10)
    a2.set_xticks(n, [f"{k} stations" for k in n])
    a2.set_ylim(0, 12)
    a2.set_ylabel("updates per car per second")
    a2.set_title("Slot Rush: car updates heard, nothing lost")
    source(fig, "Simulation: tests/games/test_games.py, numpy simulator at 25 dB, TD-CDMA (wavelink-chat/README.md §4.1). "
                "On the ANTSDRs (test T8): 9–10 car updates/s; a UNO move reached 3 players in 1.25 s.")
    fig.tight_layout(w_pad=3)
    save(fig, "games.svg")


# ------------------------------------------------------------- 64-QAM capture GIF
def qam_gif():
    cap = json.load(open(os.path.join(ROOT, "docs", "readme", "data", "sim_capture.json")))
    pts = np.array(cap["const64"], dtype=float)
    rng = np.random.default_rng(7)
    pts = pts[rng.permutation(len(pts))][:3000]
    fig, ax = plt.subplots(figsize=(4.2, 4.2), dpi=90)
    fig.subplots_adjust(0.03, 0.03, 0.97, 0.88)
    ax.set_aspect("equal")
    m = np.abs(pts).max() * 1.05
    ax.set_xlim(-m, m)
    ax.set_ylim(-m, m)
    ax.set_xticks([])
    ax.set_yticks([])
    ax.grid(False)
    for s in ax.spines.values():
        s.set_visible(True)
        s.set_color(EDGE)
    sc = ax.scatter([], [], s=4, color=TEAL, alpha=.75, linewidths=0)
    ttl = fig.suptitle("", color=TEXT, fontsize=11, fontweight="bold", x=.04, ha="left")
    fig.text(.04, .905, "WaveLink simulator, 3 stations, 64-QAM ⅚", color=MUTED, fontsize=8.5)
    frames = 40
    step = len(pts) // frames

    def upd(k):
        n = min(len(pts), (k + 1) * step)
        sc.set_offsets(pts[:n])
        ttl.set_text(f"{n:,} symbols received")
        return sc, ttl

    anim = animation.FuncAnimation(fig, upd, frames=frames + 12, blit=False)
    path = os.path.join(OUT, "qam64-live.gif")
    anim.save(path, writer=animation.PillowWriter(fps=12))
    plt.close(fig)
    print(f"qam64-live.gif: {os.path.getsize(path) / 1024:.0f} KB")


# ------------------------------------------------------------- screenshot tour GIF
def tour_gif():
    from PIL import Image, ImageDraw, ImageFont
    shots = [("live-broadcast.jpg", "A photo to Everyone, with the constellation and spectrum"),
             ("live-relay.jpg", "Relaying: no direct link, so the photos go via Daneesha"),
             ("chat.jpg", "Chat: texts, photos, voice notes and files"), ("photo-quality.jpg", "Photos: pick the quality, see the airtime"),
             ("live-uno.jpg", "UNO for four, over the radio"),
             ("lyoko-forest.jpg", "Code Lyoko: a XANA co-op mission in the Forest Sector"),
             ("slot-rush-carrier-peak.jpg", "Slot Rush: racing on Carrier Peak"),
             ("element-pals-card.jpg", "Element Pals: a co-op platformer for up to four"),
             ("slot-rush-dashboard.jpg", "Racing with the radio dashboard open"), ("last-one-standing.jpg", "Last One Standing")]
    W, H, bar = 720, 452, 42
    try:
        font = ImageFont.truetype("DejaVuSans-Bold.ttf", 17)
    except OSError:
        font = ImageFont.load_default()
    frames, durs = [], []
    base = []
    for fn, cap in shots:
        im = Image.open(os.path.join(ROOT, "docs", "readme", "screens", fn)).convert("RGB")
        im.thumbnail((W, H - bar))
        canvas = Image.new("RGB", (W, H), BG)
        canvas.paste(im, ((W - im.width) // 2, (H - bar - im.height) // 2))
        d = ImageDraw.Draw(canvas)
        d.rectangle([0, H - bar, W, H], fill=CARD)
        d.rectangle([0, H - bar, W, H - bar + 3], fill=TEAL)
        d.text((18, H - bar + 13), cap, font=font, fill=TEXT)
        base.append(canvas)
    for i, im in enumerate(base):
        frames.append(im)
        durs.append(2200)
        nxt = base[(i + 1) % len(base)]
        for a in (.33, .66):
            frames.append(Image.blend(im, nxt, a))
            durs.append(90)
    pal = [f.quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE) for f in frames]
    path = os.path.join(OUT, "tour.gif")
    pal[0].save(path, save_all=True, append_images=pal[1:], duration=durs, loop=0, optimize=True, disposal=1)
    print(f"tour.gif: {os.path.getsize(path) / 1024:.0f} KB")


# ------------------------------------------------------------- LDPC, measured for this page
def ldpc_measured():
    rows = json.load(open(os.path.join(ROOT, "docs", "readme", "data", "ldpc_measured.json")))
    by = {}
    for m, e, f, it, n in rows:
        by.setdefault(m, []).append((e, f, it))
    for m in by:
        by[m].sort()

    def cross(m, target=0.9):
        pts = by[m]
        for (e0, f0, _), (e1, f1, _) in zip(pts, pts[1:]):
            s0, s1 = 1 - f0, 1 - f1
            if s0 < target <= s1:
                return e0 + (target - s0) / (s1 - s0) * (e1 - e0)

    fig, (ax, bx) = plt.subplots(1, 2, figsize=(12, 4.8), gridspec_kw={"width_ratios": [1.35, 1]})
    pairs = [("qpsk", "16qam-1/2", "2 bits per symbol", BLUE, TEAL, 0),
             ("16qam", "64qam-2/3", "4 bits per symbol", VIOLET, PINK, 0)]
    lab = {"qpsk": "QPSK uncoded", "16qam-1/2": "16-QAM ½ (LDPC)", "16qam": "16-QAM uncoded", "64qam-2/3": "64-QAM ⅔ (LDPC)"}
    for unc, cod, what, c1, c2, yl in pairs:
        for m, col, ls in ((unc, c1, "--"), (cod, c2, "-")):
            e, f, _ = zip(*by[m])
            ax.plot(e, 100 * (1 - np.array(f)), color=col, ls=ls, lw=2.2, marker="o", ms=3, label=lab[m])
        a, b = cross(cod), cross(unc)
        ax.annotate("", xy=(a, 90), xytext=(b, 90), arrowprops=dict(arrowstyle="->", color=AMBER, lw=1.8))
        ax.text((a + b) / 2, 93, f"{b - a:.1f} dB less", color=AMBER, ha="center", fontsize=10, fontweight="bold")
        ax.text((a + b) / 2, 84, f"both {what}", color=MUTED, ha="center", fontsize=9)
    ax.set_xlim(4, 22)
    ax.set_ylim(-3, 104)
    ax.set_xlabel("Es/N0 (dB)")
    ax.set_ylabel("1 KB frames received intact (%)")
    ax.set_title("LDPC buys about 5.5 dB at the same bit rate")
    ax.legend(loc="lower right")
    for m, col in (("qpsk-1/2", BLUE), ("16qam-3/4", TEAL), ("64qam-5/6", PINK)):
        e, f, it = zip(*by[m])
        bx.plot(e, it, color=col, lw=2.2, marker="o", ms=3, label={"qpsk-1/2": "QPSK ½", "16qam-3/4": "16-QAM ¾", "64qam-5/6": "64-QAM ⅚"}[m])
    bx.axhline(20, color=MUTED, lw=1, ls=":")
    bx.text(0.2, 20.5, "limit: 20 iterations", color=MUTED, fontsize=9)
    bx.set_xlim(0, 21)
    bx.set_ylim(0, 23)
    bx.set_xlabel("Es/N0 (dB)")
    bx.set_ylabel("decoder iterations per frame (mean)")
    bx.set_title("The decoder stops as soon as the frame is right")
    bx.legend(loc="lower left", bbox_to_anchor=(0.3, 0.03))
    fig.tight_layout(w_pad=3)
    source(fig, "Measured for this page on 17 December 2026 with the project's own wavelink/ldpc.py and wavelink/modem.py "
                "(docs/readme/measure_ldpc.py): random 1024-byte frames, AWGN, perfect synchronisation, up to 150 frames "
                "per point (stopping after 40 errors). Gaps read at 90 % of frames intact. The switch-up thresholds in mac.py are "
                "higher: they were measured with the full receiver (burst detection, header, tracking) plus about 1 dB of margin.")
    save(fig, "ldpc-measured.svg")


if __name__ == "__main__":
    fer()
    efficiency()
    constellations()
    spectrum()
    mac_compare()
    hardware()
    games()
    qam_gif()
    tour_gif()
    ldpc_measured()
