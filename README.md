# Information Propagation Model (ISS / SIR)

A small Python project that simulates how information — a meme, a rumour, or fake
news — spreads through a population. The population is divided into three groups:

| Group | Meaning |
|---|---|
| **S — Ignorant** | Have not heard the information yet |
| **I — Spreader** | Know it and are actively sharing it |
| **R — Stifler** | Know it but have stopped sharing it |

The model is mathematically the classic SIR epidemic model, reinterpreted for
information spread (the Ignorant–Spreader–Stifler model).

## The Spread — interactive website

**Live site:** <https://seifmomo.github.io/information-propagation-model/>

`index.html` is a no-build, cartoon-hosted walkthrough of the project, driven by
vanilla CSS and JavaScript:

- **Play the story** — an opt-in ~2-minute guided tour that scrolls the page
  and drives the cast, lab, tipping-point dial, evidence channels and equations.
  Optional voice-over is off by default (toggle it in the story bar; the choice
  is remembered on that device) and its captions match the narration. Pause,
  step, replay, or press Esc to leave; respects reduced motion.
- **Meet the cast** — click through the Ignorant, Spreader, and Stifler puppets.
- **Outbreak lab** — tune $\beta$ and $\gamma$, run the 10,000-person outbreak,
  drop a mid-run fact-check, or try a preset scenario. Hover, tap or use the
  arrow keys on the live chart to read any recorded day.
- **Tipping point** — drag $R_0$ and watch the outbreak switch at $R_0 = 1$.
- **Evidence** — replay the five scenarios on a TV monitor, scrub the replay
  track with a pointer or the keyboard, and compare the score sheet.
- **The math** — step through the three equations, the Euler update, the code,
  and a bonus Euler-vs-RK4 solver comparison with adjustable step size.
- **Credits** — author, instructor, and links to the report and source.

To preview it locally, serve the project root with any static server (the lab
uses canvas and the page loads local fonts, so `file://` is not recommended):

```bash
python -m http.server 8000
# open http://localhost:8000/
```

The optional story narration lives in `assets/audio/story/` (MP3 clips
synthesized with `edge-tts`, voice `en-GB-OliverNeural`) and is only requested
when a visitor turns narration on.

## Quick start

```bash
pip install -r requirements.txt
python info_propagation.py
```

All figures are written to `figures/`, and the results table is written to
`data/summary.csv`.

## Building the report

`report.docx` is generated, not hand-edited. It follows the single-column MDPI
layout of the papers in `example form/`: A4 pages, a wide left margin with a
metadata sidebar on page 1, Palatino Linotype 10 pt body text, numbered
equations, booktabs tables, and 9 pt references.

```bash
python build_report.py
```

The build:

1. regenerates the print-width figures in `figures/paper/` at the size they are
   placed in the document;
2. reads the text, equations, tables, and results from `report_cover.docx`;
3. writes the styled `report.docx`.

`report_cover.docx` is the untouched original cover-page version and the source
of truth for the content. Keep it. If you edit the report text, edit
`report_cover.docx` (or regenerate it from `report.md`), then run
`build_report.py` again. `report.md` remains a readable Markdown copy but is not
read by the builder.

Use Microsoft Word to view or print `report.docx`; LibreOffice may display
embedded equations at its own default size.

## Files

| Path | Contents |
|---|---|
| `info_propagation.py` | Model, simulations, experiments, plots |
| `make_paper_figures.py` | Regenerates the print-width figures in `figures/paper/` |
| `build_report.py` | Builds the styled `report.docx` from `report_cover.docx` |
| `report_cover.docx` | Original cover-page report (content source and backup) |
| `report.docx` | Generated MDPI-style submission version |
| `report.pdf` | Rendered PDF copy of `report.docx` |
| `report.md` | Full report (Markdown source) |
| `assets/ecu_logo.png` | Official ECU logo used on page 1 |
| `figures/paper/` | Figures sized for the report |
| `figures/baseline.png` | Baseline scenario ($R_0 = 4$) |
| `figures/experiment_A_fake_news.png` | High virality ($R_0 = 8$) |
| `figures/experiment_B_fact_checking.png` | High stifling rate ($R_0 = 0.8$) |
| `figures/experiment_C_r0.png` | $R_0 = 0.5$ vs. $R_0 = 3$ |
| `figures/threshold_bonus.png` | Bonus: outbreak threshold at $R_0 = 1$ |
| `data/summary.csv` | Peak spreaders, peak day, and reach for every run |
| `requirements.txt` | NumPy, SciPy, Matplotlib, python-docx |
| `index.html` | Interactive website ("The Spread") |
| `assets/` | Website CSS, JavaScript, local fonts, images, narration clips, and favicon |
| `assets/audio/story/` | Guided-story narration clips (MP3) and `durations.json` |
| `.nojekyll` | Tells GitHub Pages to serve the files verbatim |

## The model

Let $N = S + I + R$ be the fixed population size.

$$
\frac{dS}{dt} = -\beta\frac{SI}{N}, \qquad
\frac{dI}{dt} = \beta\frac{SI}{N} - \gamma I, \qquad
\frac{dR}{dt} = \gamma I
$$

- $\beta$ — spread rate (how effectively a spreader creates new spreaders).
- $\gamma$ — stifling rate (how quickly spreaders lose interest); the average
  sharing period is $1/\gamma$ days.
- $R_0 = \beta/\gamma$ — the basic reproduction number. If $R_0 > 1$ the
  information goes viral; if $R_0 < 1$ it dies out.

Baseline parameters: $N = 10{,}000$, $S(0)=9{,}990$, $I(0)=10$, $R(0)=0$,
$\beta=0.4$, $\gamma=0.1$ (so $R_0=4$).

> **Naming note:** in the code, `R0` is the *initial number of stiflers* at
> time zero, matching the notation $R(0)$. The reproduction number is the
> lowercase `r0 = beta / gamma` computed in `metrics()`.

## Results at a glance

Measured over 60 days:

| Scenario | $\beta$ | $\gamma$ | $R_0$ | Peak spreaders | Peak day | Reached by day 60 |
|---|---:|---:|---:|---:|---:|---:|
| Baseline | 0.4 | 0.1 | 4.0 | 4,037 | 27.2 | 94.2% |
| A — fake news | 0.8 | 0.1 | 8.0 | 6,152 | 12.9 | 99.3% |
| B — fact-checking | 0.4 | 0.5 | 0.8 | 10 (initial) | 0.0 | 0.5% |
| C — dies out | 0.1 | 0.2 | 0.5 | 10 (initial) | 0.0 | 0.2% |
| C — goes viral | 0.3 | 0.1 | 3.0 | 3,008 | 38.4 | 81.3% |

"Reached" means the cumulative number of people who have heard the information
and moved into the stifler group. Some curves are still rising at day 60; for
example, the baseline reaches about 98% after a full year.

## What the experiments show

- **A — high virality ($\beta = 0.8$):** the peak arrives in about half the
  time and is roughly 50% larger. The information saturates almost the whole
  population (99.3%) within 60 days.
- **B — fast fact-checking ($\gamma = 0.5$):** $R_0 = 0.8 < 1$, so each spreader
  creates fewer than one replacement. Active spreaders decline from day one and
  only about 49 people are reached. The inset zooms in because the outbreak is
  invisible at full scale.
- **C — the $R_0$ threshold:** at $R_0=0.5$ the information dies out almost
  immediately; at $R_0=3$ it reaches 81% of the population by day 60. The bonus
  figure shows the sharp transition at $R_0 = 1$.

## Numerical notes

`scipy.integrate.odeint` uses the LSODA solver, an adaptive method that switches
between Adams and BDF integration depending on whether the system is stiff. The
system is integrated over 601 time points from day 0 to day 60.

Checks performed:

- Refining the grid from 601 to 6,001 points changed the solution by less than
  $10^{-4}$ people (maximum absolute difference).
- For $R_0=4$, the long-run simulation reaches 98.02% of the population, which
  matches the analytic final-size equation $x = 1 - e^{-R_0 x}$ (root
  $x \approx 0.980$).

## Limitations

The model assumes a closed, well-mixed population, constant $\beta$ and
$\gamma$, and no re-sharing by stiflers. Real information spreads on networks,
is amplified by recommendation algorithms, and often has time-varying virality.
See the discussion in `report.md` for possible extensions.
