# sim_capture.json

Captured on 17 Dec 2026 from `python3 -m wavelink sim --nodes 3` (numpy simulator, Es/N0 25 dB on a
0 dB link, ±3 dB per link, TD-CDMA, Walsh codes, power control on) while Alice sent a 600 KB random
file to Bob, by polling Bob's `/api/radio` every 0.3 s:

- `const64`: the de-duplicated payload symbols of every frame Bob decoded at 64-QAM ⅚ (Es/N0 22.7–24.0 dB)
- `spectrum`: Bob's received spectrum (dashboard PSD)
- `tdma`: the slot plan in force (plan version 14)

Transfers in the same run (Alice → Bob, random data, 0 retransmissions):
200 KB in 8.83 s (181.3 kb/s), 200 KB in 8.82 s (181.5 kb/s), 600 KB in 24.47 s (196.2 kb/s).
