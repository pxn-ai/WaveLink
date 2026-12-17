"""WaveLink Chat: command line entry point.

    python -m wavelink run   --id 1 --name Alice --uri ip:192.168.1.10   (PHY = grc/cdma_phy.grc, compiled at start)
    python -m wavelink grc-sim                                          (3 stations on grc/cdma_phy_sim.grc)
    python -m wavelink sim   --nodes 4                      (4 stations, numpy PHY + simulated air)
    python -m wavelink tx    --id 1 --to 2 --text "hello"   (mid-evaluation simplex TX)
    python -m wavelink rx    --id 2                         (mid-evaluation simplex RX)
    python -m wavelink selftest --radio loopback            (checks a GNU Radio install)
"""
from __future__ import annotations

import argparse
import importlib.util
import os
import shutil
import signal
import sys
import time

from .config import PhyConfig, BROADCAST_ADDR, MAX_NODE_ID, CODE_FAMILIES, code_index_for

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAMES = ["Alice", "Bob", "Carol", "Dave", "Erin", "Frank", "Grace", "Heidi"]
FEC_CHOICES = ["auto", "off", "1/2", "2/3", "3/4", "5/6"]
MOD_CHOICES = ["auto", "bpsk", "qpsk", "16qam", "64qam"]


def resolve_codes(a) -> str:
    """--codes: Walsh codes with time slots (the default), Gold codes with spread ALOHA (bursts from
    different stations arrive at any code phase, where Walsh codes are not orthogonal)."""
    mac = getattr(a, "mac", "tdcdma")
    codes = getattr(a, "codes", None) or ("gold" if mac == "aloha" else "walsh")
    if codes == "walsh" and mac == "aloha":
        raise SystemExit("--codes walsh needs time slots (--mac tdcdma): with spread ALOHA bursts arrive at any "
                         "code phase, where Walsh codes are not orthogonal.  Use --codes gold with --mac aloha.")
    return codes


def phy_from_args(a) -> PhyConfig:
    cfg = PhyConfig.from_profile(a.profile, samp_rate=a.rate, sps=a.sps, gold_degree=a.gold, codes=resolve_codes(a))
    cfg.center_freq = a.freq
    cfg.rf_bandwidth = a.bw or cfg.samp_rate
    cfg.tx_atten_db = a.tx_atten
    cfg.rx_gain_db = a.rx_gain
    cfg.rx_gain_mode = a.gain_mode
    return cfg


def tune_mac(mac, a, hardware: bool):
    mac.ack_timeout = a.ack_timeout
    mac.mod_policy = a.mod
    mac.fec_policy = getattr(a, "fec", "auto")
    mac.ladder                                   # validates the --mod / --fec combination
    mac.power_control = getattr(a, "power_control", "on") == "on"
    mac.pc_target = getattr(a, "pc_target", None)
    if hardware and mac.tdma is None:              # (spread ALOHA only: time slots need no pauses)
        mac.half_duplex_defer = getattr(a, "hd_defer", 0.25)
        mac.ack_gap = a.ack_gap
        mac.window_airtime = 0.6


def make_radio(a, cfg, addr):
    if a.radio == "sim":
        raise SystemExit("use the 'sim' sub-command for simulation")
    from .radio_gr import GrRadio
    uri = a.uri
    return GrRadio(cfg, addr, backend=a.radio, uri=uri,
                   uhd_args=a.uhd_args or f"type=ant,addr={uri.split(':')[-1]}",
                   buffer_size=a.buffer, tx_buffer=a.tx_buffer)


def add_phy_args(p):
    g = p.add_argument_group("radio / PHY (must match on every station)")
    g.add_argument("--radio", default="iio", choices=["iio", "uhd", "loopback", "sim"],
                   help="iio = ANTSDR Pluto firmware, uhd = ANTSDR UHD firmware")
    g.add_argument("--uri", default="ip:192.168.1.10", help="libiio URI of the ANTSDR (iio backend)")
    g.add_argument("--uhd-args", default="", help='UHD device args, default "type=ant,addr=<uri ip>"')
    g.add_argument("--freq", type=float, default=2.5e9, help="carrier frequency in Hz")
    g.add_argument("--profile", default="fast", choices=["fast", "robust"],
                   help="fast = 2 Mchip/s (32-chip Walsh codes: BPSK/QPSK/16-QAM/64-QAM 62/125/250/375 kb/s "
                        "uncoded); robust = 1 Mchip/s (half that)")
    g.add_argument("--mod", default="auto", choices=MOD_CHOICES,
                   help="payload modulation; auto picks per link from the receiver's reported SNR "
                        "(64-QAM: TD-CDMA, or spread ALOHA when asked for)")
    g.add_argument("--fec", default="auto", choices=FEC_CHOICES, help="LDPC code rate: auto picks per link from the receiver's reported SNR; off = uncoded")
    add_pc_args(g)
    add_mac_args(g)
    g.add_argument("--mcs", default="bpsk-1/2",
                   help="tx/rx/selftest only: modulation-coding of the frames, e.g. bpsk-1/2, 16qam-3/4, 64qam-5/6, bpsk")
    g.add_argument("--rate", type=float, default=None, help="sample rate in S/s (default from profile)")
    g.add_argument("--bw", type=float, default=0, help="RF filter bandwidth (default = sample rate)")
    g.add_argument("--sps", type=int, default=None, help="samples per chip (default from profile)")
    g.add_argument("--gold", type=int, default=None, choices=[5, 6, 7],
                   help="code degree n: 2^n-chip Walsh codes (32/64/128) or 2^n - 1-chip Gold codes (31/63/127)")
    g.add_argument("--tx-atten", type=float, default=10.0, help="TX attenuation dB (0 = full power)")
    g.add_argument("--rx-gain", type=float, default=40.0, help="RX gain dB (manual mode)")
    g.add_argument("--gain-mode", default="manual", choices=["manual", "slow_attack", "fast_attack"])
    g.add_argument("--buffer", type=int, default=32768, help="RX driver buffer size in samples")
    g.add_argument("--tx-buffer", type=int, default=65536,
                   help="TX driver buffer in samples (65536 = 16 ms at 4 MS/s; no underruns measured). libiio "
                        "holds 5 of them, so 32768 cuts ~40 ms of game latency, but it underran on the real "
                        "flowgraph with fake ANTSDRs (2 cores): try it only with tools/radio/race_latency.py watching "
                        "the underruns. Raise it if the dashboard shows TX underruns.")
    t = p.add_argument_group("transmit latency (per station; compare with tools/radio/race_latency.py)")
    t.add_argument("--low-latency", action="store_true",
                   help="the TX lead the game was tested with (30 ms spare over a 40 ms floor): the default since "
                        "8 Dec 2026, kept so older commands work")
    t.add_argument("--realtime", action="store_true",
                   help="real-time priority for GNU Radio's threads (Linux: SCHED_FIFO, which needs rtprio in "
                        "/etc/security/limits.conf or sudo; macOS: not available) and a 1 ms Python thread "
                        "switch, so the transmit chain and the last-moment car updates wait less for the CPU. "
                        "(The native engine's two threads ask for it anyway: macOS always gives it, Linux where "
                        "allowed)")
    t.add_argument("--native-io", action="store_true",
                   help="the native radio engine (C++, wavelink/native/engine.cpp) drives the ANTSDR through "
                        "libiio instead of GNU Radio's Pluto blocks: small device buffers (TX 3 x 2 ms instead of "
                        "5 x 16 ms) and car updates put straight into the next one. Build it once per PC with "
                        "'python3 -m wavelink build-native'; without a compiler or libiio 0.x the station runs "
                        "GNU Radio's blocks as before. Nothing on the radio changes")
    t.add_argument("--native-tx-buffer", type=int, default=None, metavar="SAMPLES",
                   help="native engine: samples per TX device buffer (default 8192: 2 ms at 4 MS/s)")
    t.add_argument("--native-kbuf", type=int, default=None, metavar="N",
                   help="native engine: TX device buffers queued (default 3). Raise it if the dashboard shows "
                        "TX underruns")
    t.add_argument("--native-ahead", type=float, default=None, metavar="MS",
                   help="native engine: how far the flowgraph may run ahead of the device (default 30 ms; it "
                        "grows by itself while the flowgraph loses bursts by falling behind)")
    t.add_argument("--game-mode", default="on", choices=["on", "off"],
                   help="TD-CDMA, while a Slot Rush race is on (the lead's setting): slots of a header + one "
                        "car update and no 100 ms minimum cycle, so each car updates once per cycle (2 stations: "
                        "16.5 times a second instead of 10, 3 stations: 12); files and beacons wait for the race "
                        "to end")
    t.add_argument("--tx-lead-min", type=float, default=None, metavar="MS",
                   help="TD-CDMA: the transmit lead never goes below this (default 40; 120 before 8 Dec 2026)")
    t.add_argument("--tx-lead-spare", type=float, default=None, metavar="MS",
                   help="TD-CDMA: the transmit lead shrinks while every recent burst reached the combiner with "
                        "more than this to spare (default 30; 80 before 8 Dec 2026). --tx-lead-min 120 "
                        "--tx-lead-spare 80 brings back the old lead (car updates ~75 ms older)")


def add_mac_args(g):
    g.add_argument("--mac", default="tdcdma", choices=["tdcdma", "aloha"],
                   help="medium access: tdcdma = time slots, every station sends to all the others in its own "
                        "slot (no near-far, ACKs in the slot headers; default); aloha = every station sends "
                        "whenever it likes on the receivers' codes (the earlier scheme)")
    g.add_argument("--relay", default="on", choices=["on", "off"],
                   help="TD-CDMA: pass on messages for stations that can't hear each other, and use other "
                        "stations to reach those we can't hear (also switchable on the radio dashboard)")
    g.add_argument("--codes", default=None, choices=CODE_FAMILIES,
                   help="spreading codes, the same on every station: walsh = 32-chip Walsh codes under one "
                        "scrambling sequence, orthogonal inside a time slot (default with --mac tdcdma); gold = "
                        "31-chip Gold codes (default and required with --mac aloha)")


def add_pc_args(g):
    g.add_argument("--power-control", default="on", choices=["on", "off"],
                   help="transmit power control against the near-far problem: each frame at the power its "
                        "receiver needs (reported back in ACKs and beacons)")
    g.add_argument("--pc-target", type=float, default=None, metavar="DB",
                   help="Es/N0 a receiver should hear us at (default: what the fastest modulation needs + 3 dB = "
                        "30.5 dB with TD-CDMA (uncoded 64-QAM), 25.5 dB with spread ALOHA (uncoded 16-QAM); "
                        "17 protects weak neighbours more but makes strong links coded and slower)")


def link_gains(air, specs):
    """--link-gain A:B=dB: the path between stations A and B (both ways), e.g. 1:3=20 puts them
    next to each other (near-far demonstrations)."""
    for spec in specs or ():
        try:
            pair, g = spec.split("=")
            a, b = (int(x) for x in pair.split(":"))
            air.gain_db[(a, b)] = air.gain_db[(b, a)] = float(g)
        except (ValueError, KeyError):
            raise SystemExit(f"--link-gain {spec!r}: use A:B=dB, e.g. 1:3=20")


def set_tx_lead(radio, a) -> str:
    """Apply --tx-lead-min / --tx-lead-spare (or --low-latency's values) to a GrcPhyRadio; a line for the log."""
    from .grc_phy import TxLead
    low = getattr(a, "low_latency", False)
    floor = a.tx_lead_min / 1e3 if getattr(a, "tx_lead_min", None) is not None else (
        TxLead.LOW_FLOOR if low else TxLead.FLOOR)
    spare = a.tx_lead_spare / 1e3 if getattr(a, "tx_lead_spare", None) is not None else (
        TxLead.LOW_SPARE if low else TxLead.SPARE)
    radio.lead.set(floor, spare)
    return (f"TX: buffer {a.tx_buffer} samples ({a.tx_buffer / radio.cfg.samp_rate * 1e3:.1f} ms); lead starts at "
            f"{radio.lead.s * 1e3:.0f} ms and keeps {radio.lead.spare * 1e3:.0f} ms spare, never below "
            f"{radio.lead.floor * 1e3:.0f} ms" + ("  (--low-latency)" if low else ""))


def grc_station_radio(fg, node_id: int, tx_buffer: int, simulated: bool = False):
    """GrcPhyRadio for one station of a running flowgraph, PhyConfig read from its variables
    (simulated: grc/cdma_phy_sim.grc, no radio)."""
    from .grc_phy import GrcPhyRadio, phy_config
    tb = fg.tb
    cfg = phy_config(getattr(tb, "samp_rate", 4e6), getattr(tb, "sps", 2), getattr(tb, "gold_degree", 5),
                     getattr(tb, "preamble_bits", 48), getattr(tb, "max_payload", 1024),
                     getattr(tb, "center_freq", 2.5e9), codes=str(getattr(tb, "code_family", "gold")))
    return GrcPhyRadio(fg, node_id, cfg, tx_buffer=tx_buffer, simulated=simulated)


def open_grc(path: str, params: dict, recompile: bool = True):
    """Compile the .grc (always, so edits made in GRC take effect) and instantiate it.  recompile=False:
    instantiate the one compiled at start-up again (the radio watchdog restarting a radio)."""
    from .grc_phy import open_flowgraph
    return open_flowgraph(path, params, recompile=recompile)


def enable_realtime() -> str:
    """--realtime: threads made from now on (GNU Radio's, the radio's) get real-time priority where the OS
    allows it; Python switches threads every 1 ms instead of 5 (a thread waiting for the GIL - the one
    that builds car updates at the last moment - gets it sooner).  Returns a line for the console."""
    sys.setswitchinterval(0.001)
    try:
        from gnuradio import gr
    except ImportError:
        gr = None
    if gr is not None:
        r = gr.enable_realtime_scheduling()
        if r == gr.RT_OK:
            return "real-time scheduling on (GNU Radio and radio threads), 1 ms thread switch"
        why = {getattr(gr, "RT_NO_PRIVS", None): "no permission (Linux: add '<user> - rtprio 99' to "
               "/etc/security/limits.conf and log in again, or run with sudo)",
               getattr(gr, "RT_NOT_IMPLEMENTED", None): "not available on this OS"}.get(r, f"code {r}")
        return f"real-time scheduling NOT on: {why}; 1 ms thread switch only"
    if hasattr(os, "sched_setscheduler"):
        try:
            os.sched_setscheduler(0, os.SCHED_FIFO, os.sched_param(40))
            return "real-time scheduling on (SCHED_FIFO), 1 ms thread switch"
        except OSError as e:
            return f"real-time scheduling NOT on: {e}; 1 ms thread switch only"
    return "real-time scheduling not available on this OS; 1 ms thread switch only"


def cmd_run(a):
    from .node import Node
    from .web.server import serve
    if getattr(a, "realtime", False):
        print(enable_realtime())
    if a.phy == "grc":
        if not 1 <= a.id <= 4:
            raise SystemExit("the GNU Radio PHY has code lanes for node ids 1-4 (see grc/cdma_phy.grc)")
        fake = a.uri.startswith("fake:")
        native = False
        if getattr(a, "native_io", False):         # the native engine stands in for the Pluto blocks
            from . import native_io
            try:
                print(native_io.install(tx_n=a.native_tx_buffer, k_tx=a.native_kbuf, ahead_ms=a.native_ahead,
                                        fake_slot=a.id if fake else None))
                native = True
            except Exception as e:
                print(f"--native-io: the native radio engine can't run here ({e}); using GNU Radio's radio "
                      f"blocks", file=sys.stderr)
        if fake and not native:                    # fake ANTSDR: the flowgraph's radio blocks talk to `fake-air`
            from . import fake_antsdr
            fake_antsdr.install(default_slot=a.id)
        codes = resolve_codes(a)
        params = dict(node_id=a.id, uri=a.uri, center_freq=a.freq, rx_gain=a.rx_gain,
                      tx_atten=a.tx_atten, tx_buffer=a.tx_buffer, code_family=codes)
        fg = open_grc(a.grc, params)
        radio = grc_station_radio(fg, a.id, a.tx_buffer)
        print(set_tx_lead(radio, a))
        # radio watchdog: a radio whose samples stop (its cable, its power) is started again with this
        radio.reopen = lambda: open_grc(a.grc, params, recompile=False)
        if radio.cfg.codes != codes:
            print(f"warning: {a.grc} has no code_family parameter: it runs {radio.cfg.codes} codes, not {codes} "
                  f"(rebuild it with tools/radio/make_grc.py)")
        mode = "grc"
    else:
        cfg = phy_from_args(a)
        radio = make_radio(a, cfg, a.id)
        mode = a.radio
    data = os.path.join(a.data, f"node{a.id}")
    node = Node(radio, a.id, a.name or NAMES[(a.id - 1) % len(NAMES)], data, a.key, mode=mode,
                mac=a.mac, relay=a.relay == "on")
    tune_mac(node.mac, a, hardware=True)
    if node.mac.tdma is not None:
        node.mac.tdma.allow_game_mode = getattr(a, "game_mode", "on") == "on"
    node.start()
    serve(node, a.host, a.port)
    print(f"WaveLink Chat: station {a.id} ({node.name}) on code #{code_index_for(a.id)}  ->  open http://localhost:{a.port}")
    _wait_forever(node)


def cmd_build_native(a):
    """Build the native radio engine for this PC (--native-io) and check that libiio loads."""
    from . import native_io
    try:
        path = native_io.build(verbose=True)
    except RuntimeError as e:
        raise SystemExit(str(e))
    print(f"built {path}")
    try:
        print(native_io.probe(fake=False))
        print("ready: add --native-io to 'python3 -m wavelink run'")
    except Exception as e:
        print(f"built, but libiio 0.x doesn't load here ({e}): --native-io works with --uri fake: only")


def cmd_fake_air(a):
    """The air between fake ANTSDRs (stations: run --uri fake:), see wavelink/fake_antsdr.py."""
    from . import fake_antsdr
    try:
        air = fake_antsdr.FakeAir(name=a.name, slots=a.slots, esn0_db=a.esn0, self_leak_db=a.self_leak,
                                  lo_ppm=a.lo_ppm, seed=a.seed, speed=a.speed)
    except (RuntimeError, OSError) as e:           # an air of this name is running / no slot folder
        raise SystemExit(f"fake-air: {e}")
    for spec in a.link_gain or ():
        try:
            pair, g = spec.split("=")
            x, y = (int(v) for v in pair.split(":"))
            air.set_link(x, y, gain_db=float(g))
        except (ValueError, KeyError):
            raise SystemExit(f"--link-gain {spec!r}: use A:B=dB, e.g. 1:3=20")
    for spec in a.cut or ():
        try:
            x, y = (int(v) for v in spec.split(":"))
            air.set_link(x, y, cut=True)
        except (ValueError, KeyError):
            raise SystemExit(f"--cut {spec!r}: use A:B, e.g. 1:3")
    for spec in a.ppm or ():
        try:
            k, v = spec.split("=")
            air.set_ppm(int(k), float(v))
        except (ValueError, KeyError):
            raise SystemExit(f"--ppm {spec!r}: use ID=PPM, e.g. 2=20")
    air.start()
    if a.control:
        air.serve_control(a.control)
    print(f"fake air '{a.name}' (slot files in {fake_antsdr.SHM_DIR}): slots {sorted(air.slots)}, "
          f"Es/N0 {a.esn0:.0f} dB on a 0 dB link, own TX "
          f"+{a.self_leak:.0f} dB.  Stations: python3 -m wavelink run --id N --uri fake:{'' if a.name == 'wavelink' else a.name}"
          + (f"   (control: 127.0.0.1:{a.control})" if a.control else ""))
    signal.signal(signal.SIGTERM, lambda *x: (_ for _ in ()).throw(KeyboardInterrupt()))
    try:
        while True:
            time.sleep(a.every)
            st = air.status()
            parts = [f"{i}:{'on' if s['alive'] else 'off'} under {s['underruns']} over {s['overflows']}"
                     for i, s in st["slots"].items()]
            print(f"[{st['air_s']:8.1f} s] load {st['load']:.2f}  overlaps {st['overlaps']}  stalls "
                  f"{st['stats'].get('air_stalls', 0)}  " + "  ".join(parts), flush=True)
    except KeyboardInterrupt:
        pass
    finally:
        air.close()


def cmd_sim(a):
    from .radio_sim import SimAir
    from .node import Node
    from .web.server import serve
    cfg = PhyConfig.from_profile(a.profile, samp_rate=a.rate, sps=a.sps, gold_degree=a.gold, codes=resolve_codes(a))
    air = SimAir(cfg, ebn0_db=a.ebn0, self_leak_db=a.self_leak, speed=a.speed, seed=a.seed)
    nodes = []
    for i in range(1, a.nodes + 1):
        r = air.add_node(i)
        n = Node(r, i, NAMES[i - 1], os.path.join(a.data, f"sim-node{i}"), a.key, mode="sim",
                 mac=a.mac, relay=a.relay == "on")
        tune_mac(n.mac, a, hardware=False)
        nodes.append(n)
    link_gains(air, a.link_gain)
    for spec in a.cut or ():
        try:
            x, y = (int(v) for v in spec.split(":"))
        except ValueError:
            raise SystemExit(f"--cut {spec!r}: use A:B, e.g. 1:3")
        air.set_link(x, y, cut=True)
    for spec in a.ppm or ():
        try:
            nid, ppm = spec.split("=")
            air.set_ppm(int(nid), float(ppm))
        except (ValueError, KeyError):
            raise SystemExit(f"--ppm {spec!r}: use ID=PPM, e.g. 2=40")
    for n in nodes:
        n.start()
        serve(n, a.host, a.port + n.addr - 1)
    print(f"WaveLink Chat, simulated air: {a.nodes} stations, Es/N0 {a.ebn0} dB on a 0 dB link (+/-3 dB per link), "
          f"profile {cfg.profile}: {cfg.sf}-chip {cfg.codes.capitalize()} codes at {cfg.chip_rate/1e6:.0f} Mchip/s, "
          f"BPSK/QPSK/16-QAM/64-QAM {cfg.symbol_rate/1e3:.0f}/{2*cfg.symbol_rate/1e3:.0f}/{4*cfg.symbol_rate/1e3:.0f}/"
          f"{6*cfg.symbol_rate/1e3:.0f} kb/s "
          f"uncoded, LDPC rates 1/2-5/6, mod={a.mod} fec={a.fec}, power control {a.power_control}, "
          f"MAC {nodes[0].mac.mode}, relaying {a.relay}")
    for spec in a.link_gain or ():
        print(f"  link {spec} dB")
    for spec in a.cut or ():
        print(f"  no link {spec}")
    for n in nodes:
        print(f"  {n.name:<6} node {n.addr}  code #{n.addr}  ->  http://localhost:{a.port + n.addr - 1}")
    _wait_forever(*nodes)


def cmd_grc_sim(a):
    """Three station PHYs in one flowgraph (grc/cdma_phy_sim.grc), one app node per station."""
    from .node import Node
    from .web.server import serve
    from .grc_phy import REGISTRY
    fg = open_grc(a.grc, {"code_family": resolve_codes(a)})
    tb = fg.tb
    if a.noise is not None and hasattr(tb, "set_noise"):
        tb.set_noise(a.noise)
    if a.cfo is not None and hasattr(tb, "set_cfo_hz"):
        tb.set_cfo_hz(a.cfo)
    nodes = []
    for nid in sorted(REGISTRY):
        radio = grc_station_radio(fg, nid, int(getattr(tb, "tx_buffer", 32768)), simulated=True)
        n = Node(radio, nid, NAMES[nid - 1], os.path.join(a.data, f"grc-sim-node{nid}"), a.key, mode="grc-sim",
                 mac=a.mac, relay=a.relay == "on")
        tune_mac(n.mac, a, hardware=True)
        nodes.append(n)
    for n in nodes:
        n.start()
        serve(n, a.host, a.port + n.addr - 1)
    cfg = nodes[0].radio.cfg
    print(f"WaveLink Chat, GNU Radio PHY simulation: {len(nodes)} stations, {cfg.samp_rate/1e6:g} MS/s, "
          f"{cfg.chip_rate/1e6:g} Mchip/s, noise {getattr(tb, 'noise', '?')}, mod={a.mod} fec={a.fec}")
    for n in nodes:
        print(f"  {n.name:<6} node {n.addr}  code #{n.addr}  ->  http://localhost:{a.port + n.addr - 1}")
    _wait_forever(*nodes)


def cmd_tx(a):
    """Mid-evaluation: simplex text transmission (no ACK), repeated every --every seconds."""
    from .mac import LinkLayer
    cfg = phy_from_args(a)
    radio = make_radio(a, cfg, a.id)
    mac = LinkLayer(radio, a.id)
    mac.tx_mcs = a.mcs
    radio.start()
    i = 0
    try:
        while a.count <= 0 or i < a.count:
            i += 1
            text = a.text if a.count == 1 else f"{a.text} #{i}"
            _unacked(mac, a.to or BROADCAST_ADDR, text.encode())
            print(f"TX {i}: '{text}' -> node {a.to or 'broadcast'} (code #{code_index_for(a.to or BROADCAST_ADDR)}, {a.mcs})")
            time.sleep(a.every)
    except KeyboardInterrupt:
        pass
    time.sleep(0.5)
    radio.stop()


def _unacked(mac, dst, data):
    """Simplex unicast: one DATA frame spread with the destination's code, no ACK expected."""
    from .mac import HDR, T_DATA, PRIO_NORMAL, add_crc
    import struct
    body = HDR.pack(T_DATA, PRIO_NORMAL, dst, mac.addr, mac._alloc_id()) + struct.pack(">HH", 0, 1) + data[: mac.max_frag]
    mac.radio.send(code_index_for(dst), add_crc(body), mod=getattr(mac, "tx_mcs", "bpsk-1/2"))


def cmd_rx(a):
    """Mid-evaluation: print every text frame addressed to this node (or broadcast)."""
    from .mac import check_crc, HDR, T_DATA
    cfg = phy_from_args(a)
    radio = make_radio(a, cfg, a.id)

    def on_frame(f):
        body = check_crc(f.payload)
        if body is None:
            print(f"  [CRC-32 error, frame discarded]  Eb/N0 {f.snr_db:.1f} dB")
            return
        t, flags, dst, src, mid = HDR.unpack_from(body)
        if dst not in (a.id, BROADCAST_ADDR):
            return
        text = body[HDR.size + 4:] if t == T_DATA else body[HDR.size:]
        print(f"RX from node {src}: '{text.decode('utf-8', 'replace')}'   {f.mcs}  "
              f"Es/N0 {f.esn0_db:.1f} dB  CFO {f.cfo_hz/1e3:+.2f} kHz  metric {f.metric:.2f}")

    radio.on_frame = on_frame
    radio.start()
    print(f"Listening as node {a.id} on codes #{code_index_for(a.id)} and #0 (broadcast) ... Ctrl-C to stop")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        radio.stop()


def cmd_selftest(a):
    """Loopback through GNU Radio (or a real radio cabled/antenna'd to itself)."""
    cfg = phy_from_args(a)
    radio = make_radio(a, cfg, 1)
    got = []
    radio.on_frame = got.append
    radio.start()
    time.sleep(0.5)
    payloads = [f"selftest frame {i} ".encode() * 6 for i in range(5)]
    for p in payloads:
        radio.send(code_index_for(1), p, mod=a.mcs)
        time.sleep(0.15)
    time.sleep(1.0)
    radio.stop()
    ok = sum(any(g.payload == p for g in got) for p in payloads)
    for g in got:
        print(f"  frame: {len(g.payload)} B  {g.mcs}  Es/N0 {g.esn0_db:.1f} dB  CFO {g.cfo_hz:+.0f} Hz  "
              f"LDPC iterations {g.fec_iters}")
    print(f"selftest: {ok}/{len(payloads)} frames decoded via backend '{a.radio}'")
    sys.exit(0 if ok == len(payloads) else 1)


def _wait_forever(*nodes):
    stop = []
    signal.signal(signal.SIGINT, lambda *x: stop.append(1))
    signal.signal(signal.SIGTERM, lambda *x: stop.append(1))
    while not stop:
        time.sleep(0.3)
    print("stopping…")
    for n in nodes:
        n.stop()


def _ensure_grc_python():
    """A shell can put Homebrew's python3 ahead of an active Radioconda environment."""
    if importlib.util.find_spec("gnuradio") is not None:
        return
    prefix = os.environ.get("CONDA_PREFIX")
    if prefix and os.path.isabs(prefix):
        bindir = os.path.join(prefix, "bin")
        python = shutil.which("python3", path=bindir)
        if python and not os.path.samefile(python, sys.executable) and shutil.which("grcc", path=bindir):
            print(f"GNU Radio missing from {sys.executable}. Using {python}.", file=sys.stderr)
            os.environ["PATH"] = bindir + os.pathsep + os.environ.get("PATH", os.defpath)
            os.execv(python, [python, "-m", "wavelink", *sys.argv[1:]])
    raise SystemExit(f"GNU Radio is missing from {sys.executable}. "
                     "The GRC flowgraph needs GNU Radio 3.10+ even with --uri fake:. "
                     "Activate Radioconda or run with a Python that has GNU Radio installed.")


def main(argv=None):
    p = argparse.ArgumentParser(prog="wavelink", description="WaveLink Chat: DS-CDMA multi-node chat over ANTSDR / GNU Radio")
    sub = p.add_subparsers(dest="cmd", required=True)

    r = sub.add_parser("run", help="run one station with its web UI (PHY = grc/cdma_phy.grc)")
    r.add_argument("--id", type=int, required=True, help=f"station address 1..{MAX_NODE_ID} (= its spreading code)")
    r.add_argument("--name", default="")
    r.add_argument("--port", type=int, default=8080)
    r.add_argument("--host", default="127.0.0.1", help="use 0.0.0.0 to open the UI from other PCs")
    r.add_argument("--key", default=None, help="shared passphrase -> AES-256-GCM encryption")
    r.add_argument("--data", default="data")
    r.add_argument("--ack-timeout", type=float, default=0.5)
    r.add_argument("--phy", default="grc", choices=["grc", "numpy"],
                   help="grc: compile and run the GNU Radio Companion flowgraph (default); "
                        "numpy: the built-in Python PHY (--radio iio|uhd|loopback)")
    r.add_argument("--grc", default=os.path.join(_ROOT, "grc", "cdma_phy.grc"),
                   help="flowgraph to use as the physical layer")
    r.add_argument("--ack-gap", type=float, default=0.15,
                   help="max pause after each ACK request so the receiver can answer without "
                        "transmitting over incoming frames (covers the radio's TX/RX latency)")
    r.add_argument("--hd-defer", type=float, default=0.25,
                   help="max seconds to hold a new TX window while a burst for us is arriving (0 = off)")
    add_phy_args(r)
    r.set_defaults(fn=cmd_run)

    s = sub.add_parser("sim", help="run N simulated stations in one process (no hardware)")
    s.add_argument("--nodes", type=int, default=3)
    s.add_argument("--port", type=int, default=8081, help="first web port; station k uses port+k-1")
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--ebn0", type=float, default=25.0, help="SNR (dB) of a 0 dB link; links vary +/-3 dB")
    s.add_argument("--self-leak", type=float, default=3.0, help="own-TX leakage into own RX, dB")
    s.add_argument("--speed", type=float, default=1.0, help="simulated seconds per real second (max)")
    s.add_argument("--seed", type=int, default=1)
    s.add_argument("--key", default=None)
    s.add_argument("--data", default="data")
    s.add_argument("--ack-timeout", type=float, default=0.35)
    s.add_argument("--profile", default="fast", choices=["fast", "robust"])
    s.add_argument("--mod", default="auto", choices=MOD_CHOICES)
    s.add_argument("--fec", default="auto", choices=FEC_CHOICES, help="LDPC code rate: auto picks per link from the receiver's reported SNR; off = uncoded")
    s.add_argument("--gold", type=int, default=None, choices=[5, 6, 7])
    s.add_argument("--sps", type=int, default=None)
    s.add_argument("--rate", type=float, default=None)
    s.add_argument("--link-gain", action="append", metavar="A:B=DB",
                   help="path gain between stations A and B in dB (both ways; repeat for more), e.g. 1:3=20")
    s.add_argument("--cut", action="append", metavar="A:B",
                   help="stations A and B can't hear each other at all (both ways; repeat for more): try --relay")
    s.add_argument("--ppm", action="append", metavar="ID=PPM",
                   help="sample-clock error of a station in ppm (its TX and RX), e.g. 2=40")
    add_pc_args(s)
    add_mac_args(s)
    s.set_defaults(fn=cmd_sim)

    gs = sub.add_parser("grc-sim", help="3 stations on the GNU Radio PHY with a simulated channel")
    gs.add_argument("--grc", default=os.path.join(_ROOT, "grc", "cdma_phy_sim.grc"))
    gs.add_argument("--port", type=int, default=8081, help="station k serves its UI on port+k-1")
    gs.add_argument("--host", default="127.0.0.1")
    gs.add_argument("--key", default=None)
    gs.add_argument("--data", default="data")
    gs.add_argument("--noise", type=float, default=None, help="channel noise voltage (flowgraph default 0.01)")
    gs.add_argument("--cfo", type=float, default=None, help="carrier offset in Hz")
    gs.add_argument("--ack-timeout", type=float, default=0.5)
    gs.add_argument("--ack-gap", type=float, default=0.15)
    gs.add_argument("--mod", default="auto", choices=MOD_CHOICES)
    gs.add_argument("--fec", default="auto", choices=FEC_CHOICES, help="LDPC code rate: auto picks per link from the receiver's reported SNR; off = uncoded")
    add_pc_args(gs)
    add_mac_args(gs)
    gs.set_defaults(fn=cmd_grc_sim)

    fa = sub.add_parser("fake-air", help="the air between fake ANTSDRs: stations run with --uri fake:")
    fa.add_argument("--name", default="wavelink", help="air name (stations: --uri fake:NAME)")
    fa.add_argument("--slots", type=int, default=6, help="radio slots 1..N (a station plugs into slot = its --id)")
    fa.add_argument("--esn0", type=float, default=28.0, help="Es/N0 (dB) a 0 dB link gives; links vary +/-3 dB")
    fa.add_argument("--self-leak", type=float, default=25.0, help="own transmitter at the own receiver, dB over a 0 dB link")
    fa.add_argument("--lo-ppm", type=float, default=1.0, help="LO error of each radio, random up to +/- this (ppm)")
    fa.add_argument("--seed", type=int, default=1)
    fa.add_argument("--link-gain", action="append", metavar="A:B=DB", help="path gain between slots A and B (both ways)")
    fa.add_argument("--cut", action="append", metavar="A:B", help="slots A and B can't hear each other")
    fa.add_argument("--ppm", action="append", metavar="ID=PPM", help="sample-clock error of a slot's radio")
    fa.add_argument("--control", type=int, default=0, metavar="PORT", help="JSON-lines control port (cut, gain, faults)")
    fa.add_argument("--speed", type=float, default=1.0,
                    help="air seconds per real second: below 1 when this PC is too slow for all its stations "
                         "(the stations' timers follow the air)")
    fa.add_argument("--every", type=float, default=5.0, help="status line every N seconds")
    fa.set_defaults(fn=cmd_fake_air)

    t = sub.add_parser("tx", help="simplex text transmitter (mid-evaluation)")
    t.add_argument("--id", type=int, default=1)
    t.add_argument("--to", type=int, default=2, help="destination address, 0 = broadcast")
    t.add_argument("--text", default="Hello from WaveLink!")
    t.add_argument("--count", type=int, default=0, help="0 = repeat forever")
    t.add_argument("--every", type=float, default=1.0)
    add_phy_args(t)
    t.set_defaults(fn=cmd_tx)

    x = sub.add_parser("rx", help="simplex text receiver (mid-evaluation)")
    x.add_argument("--id", type=int, default=2)
    add_phy_args(x)
    x.set_defaults(fn=cmd_rx)

    bn = sub.add_parser("build-native", help="build the native radio engine (--native-io) for this PC")
    bn.set_defaults(fn=cmd_build_native)

    st = sub.add_parser("selftest", help="send 5 frames to yourself through GNU Radio")
    add_phy_args(st)
    st.set_defaults(fn=cmd_selftest, radio="loopback")

    a = p.parse_args(argv)
    if argv is None and (a.cmd == "grc-sim" or (a.cmd == "run" and a.phy == "grc")):
        _ensure_grc_python()
    a.fn(a)


if __name__ == "__main__":
    main()
