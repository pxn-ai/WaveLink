<div align="center">

<img src="docs/readme/banner.svg" alt="WaveLink: chat, media and multiplayer games over our own radio link" width="100%">

<p>
  <a href="#-quick-start"><img alt="Python" src="https://img.shields.io/badge/Python-3.10%2B-2f7bff?style=for-the-badge&logo=python&logoColor=white&labelColor=0e1b38"></a>
  <a href="wavelink-chat/grc/cdma_phy.grc"><img alt="GNU Radio" src="https://img.shields.io/badge/GNU%20Radio-3.10-19d3c5?style=for-the-badge&logo=gnu&logoColor=white&labelColor=0e1b38"></a>
  <a href="#-results"><img alt="ANTSDR E200" src="https://img.shields.io/badge/ANTSDR-E200-38bdf8?style=for-the-badge&labelColor=0e1b38"></a>
  <img alt="2.5 GHz" src="https://img.shields.io/badge/carrier-2.5%20GHz-a78bfa?style=for-the-badge&labelColor=0e1b38">
  <img alt="TD-CDMA" src="https://img.shields.io/badge/access-TD--CDMA-ff4f8b?style=for-the-badge&labelColor=0e1b38">
  <img alt="AES-256-GCM" src="https://img.shields.io/badge/encryption-AES--256--GCM-fbbf24?style=for-the-badge&labelColor=0e1b38">
</p>

<p>
  <b><a href="#-what-it-does">What it does</a></b> ·
  <b><a href="#-how-it-works">How it works</a></b> ·
  <b><a href="#-special-features">Special features</a></b> ·
  <b><a href="#-the-games">Games</a></b> ·
  <b><a href="#-results">Results</a></b> ·
  <b><a href="#-quick-start">Quick start</a></b> ·
  <b><a href="#-documents">Documents</a></b> ·
  <b><a href="#-team">Team</a></b>
</p>

</div>

<img src="docs/readme/stats.svg" alt="4 stations · 32-chip Walsh codes · 375 kb/s on the air · 11 modulation and coding rungs · 5.19× goodput from LDPC · 0.34 s median delivery and ACK" width="100%">

**WaveLink** is a complete radio network that we built from the physical layer up. Up to four stations, each a PC
with an ANTSDR E200 software-defined radio, share one 4 MHz channel at 2.5 GHz. They chat, send photos, voice notes
and files, and play real-time multiplayer games with each other, with no Wi-Fi, no internet and no server in between.

Every layer is ours: the spreading codes, the modem up to 64-QAM with 5G NR LDPC coding, the GNU Radio flowgraph,
the slotted TD-CDMA medium access with retransmissions and relaying, the encrypted messaging, the browser app and
its games. It was built for **EN2130 Communication Design Project** at the University of Moratuwa, Sri Lanka, in 2026.

> [!TIP]
> The full engineering reference (every frame format, flag and measurement) is
> **[wavelink-chat/README.md](wavelink-chat/README.md)**. This page is the tour.

<img src="docs/readme/divider.svg" width="100%" alt="">

## ✨ What it does

<div align="center">
<img src="docs/readme/charts/tour.gif" alt="A tour of the WaveLink app: a broadcast photo, relaying, chat, photo sending, four-player UNO, Code Lyoko, Slot Rush, Element Pals, the radio dashboard and Last One Standing" width="80%">
</div>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/readme/screens/live-broadcast.jpg" alt="A photo sent to Everyone, with the radio panel showing a 64-QAM constellation and the received spectrum" width="100%"><br>
<sub><b>A photo to Everyone.</b> One broadcast, acknowledged by each online station. The radio panel shows the last
burst's 64-QAM constellation after despreading and the received spectrum across the 4 MHz channel. (Photos blurred for this page.)</sub></td>
<td width="50%" valign="top"><img src="docs/readme/screens/live-uno.jpg" alt="UNO with four players: Daneesha, Ravisha, Santhushi and you" width="100%"><br>
<sub><b>UNO for four.</b> Every station plays from its own browser; each move crosses the radio to the other three.</sub></td>
</tr>
</table>

<table>
<tr>
<td width="33%" valign="top">

### 💬 Messaging
One-to-one chats and an *Everyone* group, with delivery ticks and read receipts. Texts and documents are
compressed before they go out. Messages are sorted by when they were sent, so a late one slides into place.

</td>
<td width="33%" valign="top">

### 📷 Media and files
Photos with a quality picker that shows the airtime first, voice notes, and files up to 64 MB with progress,
retries and a cancel button on both ends. Every frame is checked with CRC-32.

</td>
<td width="33%" valign="top">

### 🎮 Games over the air
UNO, a kart race, a 3D action game, a co-op platformer and a voxel battle royale, all played station to
station over the radio, with invites and spectators from the chat.

</td>
</tr>
<tr>
<td valign="top">

### 📡 Self-organising network
The first station on the air leads and hands out time slots. Others join on their own, a new lead takes over
in under a second if it vanishes, and stations out of range reach each other through a relay.

</td>
<td valign="top">

### 🔐 Private and prioritised
Optional AES-256-GCM with a shared key: a station with the wrong key reads nothing. Four priority classes let
an urgent text overtake a 5 MB file already on the air.

</td>
<td valign="top">

### 📊 Radio dashboard
Live SNR, modulation, slot plan, power and retransmissions for every link, inside the app. A numpy simulator
runs the whole network on one laptop with no radios at all.

</td>
</tr>
</table>

<details>
<summary><b>🖼️ More screenshots</b> (click to open)</summary>
<br>

| Chat | Photo quality picker |
|:---:|:---:|
| <img src="docs/readme/screens/chat.jpg" alt="WaveLink chat" width="100%"> | <img src="docs/readme/screens/photo-quality.jpg" alt="Choosing the quality of a photo before sending" width="100%"> |
| **Relaying, with the slot plan on the radio panel** | **A broadcast with the constellation and spectrum** |
| <img src="docs/readme/screens/live-relay.jpg" alt="Photos to Ravisha relayed through Daneesha, with the TD-CDMA slot plan" width="100%"> | <img src="docs/readme/screens/live-broadcast.jpg" alt="A broadcast photo with the radio panel open" width="100%"> |
| **UNO** | **UNO with the radio panel** |
| <img src="docs/readme/screens/uno.jpg" alt="UNO" width="100%"> | <img src="docs/readme/screens/uno-radio.jpg" alt="UNO with the radio panel open" width="100%"> |
| **UNO for four** | **Station 1 as the lead, with its slot plan and link counters** |
| <img src="docs/readme/screens/live-uno.jpg" alt="UNO with four players" width="100%"> | <img src="docs/readme/screens/live-lead.jpg" alt="A chat with the radio panel open: frames, retransmissions, LDPC counters and the TD-CDMA slot plan" width="100%"> |
| **A 64-QAM constellation and the received spectrum** | |
| <img src="docs/readme/screens/live-constellation.jpg" alt="A chat with the radio panel showing a 64-QAM constellation, the received spectrum and the links heard" width="100%"> | |
| **Slot Rush** | **Slot Rush, spectator view** |
| <img src="docs/readme/screens/slot-rush.jpg" alt="Slot Rush" width="100%"> | <img src="docs/readme/screens/slot-rush-spectator.jpg" alt="Watching a Slot Rush race" width="100%"> |
| **Racing with the radio dashboard** | **Last One Standing** |
| <img src="docs/readme/screens/slot-rush-dashboard.jpg" alt="Slot Rush with the radio dashboard" width="100%"> | <img src="docs/readme/screens/last-one-standing.jpg" alt="Last One Standing" width="100%"> |

<p align="center"><img src="docs/readme/screens/radio-dashboard.jpg" alt="The radio dashboard" width="260"><br><sub>The radio dashboard: per-link SNR, modulation, slots and retransmissions</sub></p>

</details>

<img src="docs/readme/divider.svg" width="100%" alt="">

## 🧭 How it works

Each station runs the same four-layer stack. A message travels down Alice's stack, crosses the air as a burst
spread with Bob's code, and climbs Bob's stack. Bob acknowledges it in his next slot.

<img src="docs/readme/architecture.svg" alt="The WaveLink protocol stack on two stations, with a message moving from Alice to Bob" width="100%">

### Spreading codes: the code is the address

Every station has its own 32-chip code: a row of a Walsh–Hadamard matrix multiplied by one scrambling sequence.
A transmitter multiplies each symbol by the destination's code; the receiver multiplies by its own code and sums.
Its own frames come out 32 times stronger, a 15 dB processing gain, and other stations' frames cancel to zero.

<img src="docs/readme/spreading.svg" alt="A data symbol multiplied chip by chip by Walsh code 2, and despread by Bob and by Carol" width="100%">

Walsh codes are exactly orthogonal only when bursts start together, which is why WaveLink lines them up in time
slots. The Gold codes we started with never cancel completely:

<img src="docs/readme/orthogonality.svg" alt="Cross-correlation matrices of the Walsh and Gold code families" width="100%">

| Code | Who uses it |
|:---:|---|
| **#0** | broadcast: slot headers and the *Everyone* group |
| **#1 – #4** | stations 1 to 4 (Alice, Bob, Carol, Dave): a frame for Bob is spread with code #2 |
| **#5** | game broadcasts: car positions, player states and live tables |

### TD-CDMA: a slot for each station, a code for each destination

A station's own transmitter is tens of dB louder at its own receiver than anyone else, so a radio that is
sending is deaf. WaveLink therefore gives each station its own slot in a repeating cycle. In its slot a station
sends to everyone at once, one burst per destination on that destination's code, plus a slot header on code #0
that carries the acknowledgements for everything it heard. Slots grow while a station has data queued and
shrink back when it goes quiet.

<img src="docs/readme/tdcdma.svg" alt="One TD-CDMA cycle captured from the simulator" width="100%">

```mermaid
sequenceDiagram
    autonumber
    participant A as Alice (lead, code #35;1)
    participant B as Bob (code #35;2)
    participant C as Carol (new, code #35;3)
    A->>B: Alice's slot: header on #35;0 (cycle, slot plan) + file fragments on #35;2
    B-->>A: Bob's slot: header on #35;0 with an ACK record and SACK bitmap
    Note over C: listens 1.2 s + 0.25 s per address
    C->>A: header in the join slot
    A->>B: new slot plan, announced ≥ 1 s and 4 cycles ahead
    A->>C: same header: Carol now owns a slot
    Note over A,C: if the lead is silent for 2 cycles, the next lowest address takes over
```

<details>
<summary><b>📶 The physical layer in detail</b> (click to open)</summary>
<br>

<img src="docs/readme/signal-chain.svg" alt="Transmit and receive chains of the GNU Radio flowgraph" width="100%">

| | |
|---|---|
| **Radio** | ANTSDR E200 (AD9361), Pluto-compatible firmware, 2.5 GHz, 4 MS/s |
| **Chips** | 2 Mchip/s, root-raised-cosine pulse, roll-off 0.35, 2 samples per chip |
| **Spreading** | 32-chip Walsh × scrambling (TD-CDMA) or 31-chip Gold (spread ALOHA, `--mac aloha`) |
| **Symbols** | 62.5 ksym/s per code: BPSK, QPSK, 16-QAM or 64-QAM, Gray-mapped |
| **Coding** | 5G NR LDPC base graph 1 at rates ½, ⅔, ¾ and ⅚, Golay (24,12) header, CRC-32 |
| **Air rate** | 62.5 / 125 / 250 / 375 kb/s uncoded per code, 31 to 312 kb/s with LDPC |
| **Adaptation** | an 11-rung ladder from QPSK ½ to uncoded 64-QAM, chosen per link from the measured Es/N0 |
| **Flowgraph** | [`grc/cdma_phy.grc`](wavelink-chat/grc/cdma_phy.grc), compiled with `grcc` at start-up: stock blocks plus seven Embedded Python blocks |

<img src="docs/readme/charts/spectrum.svg" alt="Power spectral density of a WaveLink transmission" width="100%">

<img src="docs/readme/charts/fer.svg" alt="Frame error rate against Es/N0 for every modulation and code rate" width="100%">

<img src="docs/readme/charts/constellations.png" alt="Despread constellations for QPSK, 16-QAM and 64-QAM, and for four bursts in one slot with Walsh and Gold codes" width="100%">

<table><tr>
<td width="34%"><img src="docs/readme/charts/qam64-live.gif" alt="64-QAM constellation building up symbol by symbol" width="100%"></td>
<td valign="middle">

**64-QAM ⅚ live from the simulator.** A three-station run of `python3 -m wavelink sim` at 25 dB, captured for this
page on 17 December 2026. Alice sent Bob 200 KB, 200 KB and 600 KB at 181–196 kb/s with no retransmissions.
How it was captured is in [`docs/readme/data/`](docs/readme/data/sim_capture.md).

</td>
</tr></table>

</details>

<details>
<summary><b>🔁 The link layer in detail</b> (click to open)</summary>
<br>

- **Frames and fragments.** Messages are cut into frames of up to 1 KB, each with a CRC-32. Bad frames are dropped.
- **Selective-repeat ARQ.** Receivers acknowledge every message in their next slot header, with a bitmap of the
  fragments they hold; each record is repeated in two headers. Senders resend only what is missing.
- **Adaptive modulation and coding.** Each link climbs or falls the 11-rung ladder from the SNR its receiver reports.
- **Transmit power control.** Each slot goes out at the level its hardest-to-reach destination needs, so a station next to you is not overdriven.
- **Relaying.** Two stations that cannot hear each other talk through a third.
- **Priorities.** Four classes, so chat and game traffic never queue behind a large file.
- **Spread ALOHA mode.** `--mac aloha` keeps the earlier design, with Gold codes and no slots, for comparison.

```mermaid
flowchart LR
    M[message] --> E[envelope<br/>+ AES-256-GCM] --> F[fragments<br/>≤ 1 KB + CRC-32]
    F --> Q{priority<br/>queues}
    Q --> S[my slot:<br/>one burst per destination]
    S --> AIR(((air)))
    AIR --> R[despread with my code<br/>LDPC decode, CRC check]
    R --> ACK[ACK + SACK bitmap<br/>in my next slot header]
    ACK -. missing fragments .-> S
```

</details>

<img src="docs/readme/divider.svg" width="100%" alt="">

## ⭐ Special features

Four features go beyond a basic link. Every link picks its own modulation and code rate, every frame is protected
by the LDPC code that 5G uses, conversations can be encrypted end to end, and two stations that can't hear each
other can still talk through a third.

<p align="center">
  <b><a href="#-adaptive-modulation-and-coding">Adaptive modulation</a></b> ·
  <b><a href="#-ldpc-the-5g-nr-code">LDPC</a></b> ·
  <b><a href="#-encryption">Encryption</a></b> ·
  <b><a href="#-relaying">Relaying</a></b>
</p>

### 📶 Adaptive modulation and coding

<img src="docs/readme/features/amc.svg" alt="The adaptive ladder: an SNR gauge picks one of 11 rungs from QPSK ½ at 62.5 kb/s to uncoded 64-QAM at 375 kb/s" width="100%">

- **Per link, per frame.** Every ACK carries the Es/N0 its sender measured. The next frame to that station uses the
  fastest of 11 rungs whose threshold it clears, from QPSK ½ (62.5 kb/s per code) to uncoded 64-QAM (375 kb/s).
  A station close by gets 64-QAM while one across the room gets QPSK, from the same sender.
- **Thresholds measured, not guessed.** Each switch-up point in [`mac.py`](wavelink-chat/wavelink/mac.py) was measured
  with the whole receiver (burst detection, header, tracking and LDPC) and has about 1 dB of margin.
- **Careful on the way down.** A link that loses more than 20 % of a window twice within 3 s drops one rung for
  10 s (at most two in TD-CDMA). Losses during a timing slip don't count against it.
- **Works with power control.** Each station transmits just loud enough for the fastest rung plus a 3 dB margin.
  On the ANTSDRs this cut transmit power by 14 dB with no loss of speed (T9).

> [!NOTE]
> **Result on the ANTSDRs (T2):** 181.6 kb/s with automatic 64-QAM and LDPC, **5.19×** the uncoded link.
> Through the GNU Radio flowgraph in simulation, a 100 KB file at Es/N0 ≈ 12 dB moved at 37.8 kb/s adaptive
> (16-QAM ⅔) against 15.6 kb/s uncoded (BPSK), 2.4×.

<img src="docs/readme/charts/efficiency.svg" alt="Bits per symbol against Es/N0, with the Shannon limit and the adaptive ladder" width="100%">

### 🧮 LDPC: the 5G NR code

<img src="docs/readme/features/ldpc.svg" alt="The 5G NR base graph 1 and how a 1024-byte frame is encoded, rate matched and sent" width="100%">

- **The real 5G code, written from scratch.** [`ldpc.py`](wavelink-chat/wavelink/ldpc.py) implements 3GPP TS 38.212
  base graph 1. Its 316 entries in [`nr_bg1.py`](wavelink-chat/wavelink/nr_bg1.py) were checked one by one against
  NVIDIA Sionna and AFF3CT.
- **One frame, one codeword.** A frame of up to 1 KB is padded to 22Z bits (Z = 384 for 1 KB) and encoded with the
  5G double-diagonal structure. The first 2Z bits are punctured, as in 5G, and a 5G bit interleaver spreads each
  codeword over the constellation.
- **Four rates from one code.** Rate ½, ⅔, ¾ and ⅚ are just the first E bits of the same codeword, so the
  adaptive ladder can change rate from one frame to the next.
- **Soft decoding.** A max-log demapper gives each bit a confidence, and a layered normalised min-sum decoder
  (α = 0.75) runs at most 20 iterations, stopping the moment every parity check passes.

<img src="docs/readme/charts/ldpc-measured.svg" alt="Measured frame success against Es/N0 for coded and uncoded modulations at the same bit rate, and decoder iterations" width="100%">

Measured for this page with the project's own encoder and decoder ([`measure_ldpc.py`](docs/readme/measure_ldpc.py),
267 points). At the same bits per symbol, the coded link needs **about 5.5 dB less**: 16-QAM ½ gets 90 % of 1 KB
frames through at 6.9 dB, where uncoded QPSK needs 12.4 dB. A few dB above its threshold the decoder is done in 2 to
4 iterations. On the radios, automatic modulation with LDPC gave 5.19× the goodput of the uncoded link (T2).

### 🔐 Encryption

<img src="docs/readme/features/encryption.svg" alt="Passphrase to scrypt to AES-256 key, the two envelope layouts, and the results of five checks" width="100%">

- **One passphrase for the group.** Start every station with the same `--key`. scrypt turns it into a 256-bit
  AES key, and the app shows a short key ID so people can check they typed the same thing.
- **AES-256-GCM on every message.** Each message gets a fresh random 12-byte nonce and a 16-byte tag. The sender and
  receiver addresses are authenticated too, so a frame captured on the way to Bob can't be replayed to Carol.
- **Light enough for games.** Game states use a short envelope (8-byte nonce and tag, 17 bytes of overhead instead
  of 29), which saves about 1.5 ms of air on every update at QPSK ½.
- **No downgrade.** A station with a key refuses anything unencrypted, and a station without one can't open
  encrypted messages.

> [!NOTE]
> **Result on the ANTSDRs (T9):** the station with the wrong key read nothing. The five checks in the picture come
> from [`check_crypto.py`](docs/readme/check_crypto.py), run for this page. The group shares one key; per-pair keys
> with forward secrecy are listed as future work in the [engineering reference](wavelink-chat/README.md).

### 🔁 Relaying

<img src="docs/readme/features/relay.svg" alt="Alice reaches Carol through Bob: a frame on Bob's code in Alice's slot, then on Carol's code in Bob's slot" width="100%">

- **Routes from the slot headers.** Every header lists how well its station hears each other one, so any station
  knows who hears whom without asking.
- **One hop, only when needed.** When a destination doesn't hear us, or our messages to it keep timing out, the
  frames go through the station with relaying on that hears both ends at 7 dB or more.
- **The relay adapts too.** It passes frames on in its own slot, at the rate that suits the last hop, keeping up
  to 256 frames per destination and dropping duplicates. The route goes back to direct once that has been good for 5 s.
- **Visible and switchable.** Both ends show "via Bob". Relaying is on by default and can be switched off with
  `--relay off` or the switch on the radio dashboard. Any member that hears the lead also repeats its slot plan
  for a station that can't, so that station keeps time.

<img src="docs/readme/screens/live-relay.jpg" alt="Pasan's station sending photos to Ravisha through Daneesha; the radio panel shows the slot plan and the route" width="100%">
<sub><b>Relaying in the app.</b> Pasan's station has no direct link to Ravisha, so the photos go "via Daneesha" (the
route table at the right says why). The panel also shows the TD-CDMA slot plan led by Ravisha, the CRC and
retransmission counters and the LDPC frames with their average iterations.</sub>

> [!NOTE]
> **Result on the ANTSDRs (T7):** 0.168 MB through a relay at 70 kb/s, bit-exact. In the simulator, two stations
> that can't hear each other moved 200 KB at 107 kb/s through a relay; with spread ALOHA they couldn't reach each
> other at all.


<img src="docs/readme/divider.svg" width="100%" alt="">

## 🎮 The games

Open the **Game Picker** from the chat list, invite up to three stations, and play. Every game runs in each
station's own browser; only the moves and live states cross the radio, mostly as broadcasts on code #5.

| | Game | Players | What it is |
|:---:|---|:---:|---|
| 🃏 | **UNO** | 2–4 | The card game, with every move delivered reliably to every player and spectator. |
| 🏎️ | **Slot Rush** | 2–4 | Kart racing across five themed locations over 2, 3 or 5 laps, with pickups and a spectator view. Each car's 28-byte state goes out every cycle. |
| ⚔️ | **Code Lyoko** | 1–4 | 3D action in PvP, XANA co-op missions or the Arena expedition, with a choice of sectors and warriors. |
| 🔥 | **Element Pals** | 1–4 | A co-op platformer: each player picks a pal, and together they carry the key to the door across eight levels. |
| 🪂 | **Last One Standing** | 1–4 | A voxel battle royale. Over the radio every station runs its own copy of the match from a shared seed and sends only its own player. |
| ⭕ | **Tic-tac-toe** | 2 | Played inside any chat. |

<table>
<tr>
<td width="25%" align="center"><img src="docs/readme/screens/uno-card.jpg" alt="The UNO card in the Game Picker" width="100%"><br><sub>UNO</sub></td>
<td width="25%" align="center"><img src="docs/readme/screens/slot-rush-card.jpg" alt="The Slot Rush card in the Game Picker" width="100%"><br><sub>Slot Rush</sub></td>
<td width="25%" align="center"><img src="docs/readme/screens/lyoko-card.jpg" alt="The Code Lyoko card in the Game Picker" width="100%"><br><sub>Code Lyoko</sub></td>
<td width="25%" align="center"><img src="docs/readme/screens/element-pals-card.jpg" alt="The Element Pals card in the Game Picker" width="100%"><br><sub>Element Pals</sub></td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/readme/screens/lyoko-forest.jpg" alt="Code Lyoko: two players on a XANA mission in the Forest Sector" width="100%"><br>
<sub><b>Code Lyoko.</b> A XANA co-op mission in the Forest Sector: escort Aelita to the activated tower. Both players' scores sit top right.</sub></td>
<td width="50%" valign="top"><img src="docs/readme/screens/lyoko-warriors.jpg" alt="Code Lyoko lobby: choosing a warrior, with Pasan invited" width="100%"><br>
<sub><b>Choosing a warrior.</b> The host picks a mode and sector; invited stations join from the chat.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/readme/screens/slot-rush-carrier-peak.jpg" alt="Slot Rush on Carrier Peak" width="100%"><br>
<sub><b>Slot Rush on Carrier Peak.</b> The table top right shows each rival's update rate and delay over the radio.</sub></td>
<td width="50%" valign="top"><img src="docs/readme/screens/slot-rush-pcb-speedway.jpg" alt="Slot Rush on PCB Speedway" width="100%"><br>
<sub><b>Slot Rush on PCB Speedway.</b> Pickups are named after the link: a 64-QAM Overdrive, a Carrier Seeker.</sub></td>
</tr>
</table>

<img src="docs/readme/charts/games.svg" alt="UNO move delay and Slot Rush update rate for 2, 3 and 4 stations" width="100%">

<img src="docs/readme/divider.svg" width="100%" alt="">

## 📈 Results

### On the hardware

Measured with ANTSDR E200s at 2.5 GHz in the University's Telecom Lab on 4 December 2026, from the
[hardware test report](docs/hardware_tests/WaveLink_Hardware_Test_Report.pdf):

<img src="docs/readme/charts/hardware.svg" alt="Goodput on the ANTSDRs for different modulation settings and distances" width="100%">

| Test | What we measured |
|---|---|
| **T1 Radio** | carrier offset 1.3 kHz (0.52 ppm), sample clock −0.65 ppm, 2.8 MHz occupied bandwidth |
| **T2 Link** | best goodput 181.6 kb/s with automatic 64-QAM and LDPC, 5.19× the uncoded link |
| **T3 Addressing** | Carol despread none of Bob's 2,226 frames; median delivery with ACK 0.335 s |
| **T4 Integrity** | CRC-32 caught 515 corrupted frames; a 1 MB file arrived bit-exact; a 10 s outage only paused it |
| **T5 Media** | a 245 KB HD photo in 38.2 s; a 5 MB file bit-exact |
| **T6 Network** | 3 stations formed a network in 2.1 s and moved 249.9 kb/s together |
| **T7 Relay** | 0.168 MB through a relay at 70 kb/s, bit-exact |
| **T8 Games** | 9–10 car updates per second; a UNO move reached 3 players in 1.25 s |
| **T9 Security and priority** | the wrong key read nothing; an urgent text overtook a 5 MB file in 0.34 s; power control cut 14 dB with no loss of speed |
| **T10 Recovery** | lead failover in 0.68 s; 20 s out of range with nothing lost; back 1.7 s after a cable was plugged back in |

### In the simulator

Both medium-access schemes on the same simulated air, with the final code:

<img src="docs/readme/charts/mac-compare.svg" alt="Goodput of TD-CDMA and spread ALOHA in four scenarios" width="100%">

When a radio can hear while it sends, spread ALOHA wins, because all four links stay on the air at once. Real
radios are deaf while they transmit, and there TD-CDMA moves about four times as much, never transmits over
anyone's reception, protects the far station from the near-far problem and can relay.

> [!NOTE]
> **Where the numbers come from.** Every chart says its source. *Hardware* figures are from the hardware test
> report. *Simulation* figures are from the final report's data files and the test suites, as quoted in
> [wavelink-chat/README.md](wavelink-chat/README.md). The live 64-QAM capture is a simulator run made for this page,
> and the LDPC curves were measured for it with the project's own code.
> The screenshots are the team's own, from [wavelink-chat/assets/Screenshots](wavelink-chat/assets/Screenshots) and a set
> the team sent separately, cropped by [`prepare_screens.py`](docs/readme/prepare_screens.py).
> The scripts that draw everything are [`make_svgs.py`](docs/readme/make_svgs.py), [`make_features.py`](docs/readme/make_features.py) and [`make_charts.py`](docs/readme/make_charts.py).

<img src="docs/readme/divider.svg" width="100%" alt="">

## 🚀 Quick start

### Try it without radios

```bash
git clone https://github.com/pxn-ai/WaveLink.git
cd WaveLink/wavelink-chat
pip install -r requirements.txt
python3 -m wavelink sim --nodes 4        # Alice, Bob, Carol, Dave on http://localhost:8081 … 8084
```

Open two of the addresses in separate browser windows and chat between them. `grc-sim` runs the real GNU Radio
flowgraph on a simulated channel instead (needs GNU Radio).

### Run it on ANTSDR E200s

<details open>
<summary><b>One PC and one ANTSDR per station</b></summary>
<br>

```bash
# each lab PC, Ubuntu 22.04 / 24.04
sudo apt install gnuradio python3-numpy      # GNU Radio 3.10+ with grcc and gr-iio
pip install cryptography                     # only for --key

# station 1 (use --id 2, 3, 4 and other names on the other PCs)
python3 -m wavelink run --id 1 --name Alice --uri ip:192.168.1.10 --key "wavelink-demo"
```

Then open **http://localhost:8080**. The first station on the air leads; the others join it. The ANTSDR needs its
Pluto-compatible firmware (boot switch on QSPI). [Section 5 of the full reference](wavelink-chat/README.md) covers
firmware, several radios on one switch, macOS and troubleshooting.

</details>

<details>
<summary><b>All modes</b></summary>
<br>

| Command | What it does |
|---|---|
| `python3 -m wavelink run` | a real station: GNU Radio flowgraph, ANTSDR and web UI |
| `python3 -m wavelink sim` | 2–4 stations on the numpy simulator, no radios |
| `python3 -m wavelink grc-sim` | 3 stations on the GNU Radio flowgraph with a simulated channel |
| `python3 -m wavelink fake-air` | the air between fake ANTSDRs, for stations started with `--uri fake:` |
| `python3 -m wavelink tx` / `rx` | the mid-evaluation transmitter and receiver |
| `python3 -m wavelink selftest` | sends 5 frames to yourself through GNU Radio |
| `python3 -m wavelink build-native` | builds the C++ radio engine for `--native-io` |

Useful flags: `--mac aloha` (spread ALOHA with Gold codes), `--mod` and `--fec` (fix the modulation or coding),
`--key` (encryption), `--native-io` (C++ radio I/O).

</details>

<img src="docs/readme/divider.svg" width="100%" alt="">

## 📚 Documents

| | |
|---|---|
| 📘 **[WaveLink Chat reference](wavelink-chat/README.md)** | the full engineering README: PHY, MAC, frames, games, running, tests, troubleshooting |
| 🧪 **[Development and testing guide](wavelink-chat/docs/README.md)** | simulators, test suites and the code map |
| 📄 **[Final report](docs/final_report/WaveLink_Final_Report.pdf)** · [LaTeX source](docs/final_report/source/) | design, analysis and measurements |
| 🔬 **[Hardware test report](docs/hardware_tests/WaveLink_Hardware_Test_Report.pdf)** | tests T1 to T10 on the ANTSDR E200s |
| 🎤 **[Final presentation](docs/presentation/WaveLink_Chat_Final_Viva.pptx)** · [PDF](WaveLink_Final_Presentation.pdf) | the viva deck |
| 🕹️ **[WaveLink Chat Explained](docs/interactive_guide/)** | an interactive HTML guide: download it and open it in a browser |
| 🗂️ **[Development history](past_versions/README.md)** · [archived builds](archives/) | earlier versions, kept for reference |

<details>
<summary><b>🗺️ Repository layout</b></summary>
<br>

```text
WaveLink/
├── wavelink-chat/          the final application (run everything from here)
│   ├── wavelink/           Python package: PHY, MAC, TD-CDMA, node, games, web UI
│   ├── grc/                cdma_phy.grc, the GNU Radio flowgraph
│   ├── tests/              radio, networking, games and browser tests
│   ├── tools/              helper scripts
│   └── assets/             branding and game art
├── docs/
│   ├── final_report/       report PDF, LaTeX source and the data behind its figures
│   ├── hardware_tests/     hardware test report
│   ├── presentation/       viva deck
│   ├── interactive_guide/  WaveLink Chat Explained (HTML)
│   └── readme/             the pictures on this page and the scripts that make them
├── past_versions/          development history
├── archives/               archived builds
└── assets/                 team photo and other files
```

</details>

<img src="docs/readme/divider.svg" width="100%" alt="">

## 👥 Team

<div align="center">
<img src="docs/readme/team/team.jpg" alt="The WaveLink team in the lab with the app running on two laptops" width="88%">
</div>

<img src="docs/readme/team.svg" alt="Team members and their roles" width="100%">

<div align="center">

**EN2130 Communication Design Project** · Department of Electronic and Telecommunication Engineering ·
University of Moratuwa, Sri Lanka · 2026

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="wavelink-chat/assets/branding/wavelink-logo-dark.png">
  <img src="wavelink-chat/assets/branding/wavelink-logo.png" alt="WaveLink logo" width="180">
</picture>

</div>
