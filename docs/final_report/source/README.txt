WaveLink Chat - Final Project Report (LaTeX source)

Compile:   pdflatex WaveLink_Final_Report.tex   (run it twice, or three times,
           so the contents, cross-references and title page settle; or: latexmk -pdf)
Overleaf:  upload this whole folder (or the zip) as a new project; the main file
           is WaveLink_Final_Report.tex. Compiler: pdfLaTeX.

Folders:
  figures/  screenshots of the application, the team logo, and the flowgraph layout
            (grc_render.pdf: drawn from grc/cdma_phy.grc by the app's tools/render_grc.py)
  data/     plot data computed with the project's own PHY code (pgfplots reads these)
  scripts/  figsim.py: the simulations behind data/, using the project's own code.
            Run it from the wavelink-chat folder:
                python3 <path to>/figsim.py data                 everything (the FER curves take a while)
                python3 <path to>/figsim.py data psd despread const theory
                ONLY=q64 python3 <path to>/figsim.py data fer fine merge se
            fer   coarse frame-error-rate grid of every rung (ONLY=<prefix> picks rungs, e.g. q64)
            fine  a 0.1 dB grid across each waterfall found by 'fer'
            merge coarse + fine -> fer_<rung>_all.dat (the files the report plots)
            theory, se, psd, despread, const: the other data files
            (the QPSK and 16-QAM FER files predate the 64-QAM ones; the code they test is unchanged)

The report describes the final system: TD-CDMA with 32-chip Walsh codes under one scrambling
sequence (the default; spread ALOHA keeps the 31-chip Gold codes) and BPSK to 64-QAM with 5G NR
LDPC. Figures include refreshed screenshots of the running chat (32-chip Walsh codes and 64-QAM),
UNO, Slot Rush on PCB Speedway, Slot Rush spectator Bird's-Eye view (`figures/race_spectator.jpg`),
and the radio dashboard.

Team member names, index numbers and institution macros live at the top of `WaveLink_Final_Report.tex`
("EDIT HERE") and in Appendix C (`tab:work`).
