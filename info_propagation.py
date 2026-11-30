"""
Information Propagation Model (Ignorant - Spreader - Stifler / SIR-type)
=========================================================================

Simulates how a piece of information (a meme, a rumour, fake news...) spreads
through a fixed population using the classic SIR structure:

    dS/dt = -beta * S * I / N
    dI/dt =  beta * S * I / N - gamma * I
    dR/dt =  gamma * I

S = Ignorant  (have not heard the information)
I = Spreader  (know it and are actively sharing it)
R = Stifler   (know it but stopped sharing it)

The script produces:
    figures/baseline.png
    figures/experiment_A_fake_news.png
    figures/experiment_B_fact_checking.png
    figures/experiment_C_r0.png
    figures/threshold_bonus.png
    data/summary.csv

Run with:
    python info_propagation.py
"""

from __future__ import annotations

import csv
from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # save figures without opening a window
import matplotlib.pyplot as plt
import numpy as np
from scipy.integrate import odeint

# --------------------------------------------------------------------------
# Paths and global settings
# --------------------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent
FIG_DIR = BASE_DIR / "figures"
DATA_DIR = BASE_DIR / "data"
FIG_DIR.mkdir(exist_ok=True)
DATA_DIR.mkdir(exist_ok=True)

plt.rcParams.update(
    {
        "font.family": "DejaVu Sans",
        "font.size": 11,
        "axes.titlesize": 14,
        "axes.titleweight": "bold",
        "axes.labelsize": 12,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "figure.dpi": 120,
        "savefig.dpi": 220,
        "savefig.bbox": "tight",
    }
)

COLORS = {
    "S": "#1f77b4",  # blue
    "I": "#d62728",  # red
    "R": "#2ca02c",  # green
}

# --------------------------------------------------------------------------
# Model and simulation
# --------------------------------------------------------------------------
N = 10_000          # total population (e.g. social-media users)
# NOTE: R0 here is the initial number of stiflers at time zero.
# The reproduction number is written r0 = beta / gamma in metrics().
S0, I0, R0 = 9_990, 10, 0
Y0 = [S0, I0, R0]
T = np.linspace(0, 60, 601)  # days


def info_model(y, t, beta, gamma):
    """Right-hand side of the ISS/SIR system."""
    S, I, R = y
    N_total = S + I + R
    new_spreaders = beta * S * I / N_total
    dSdt = -new_spreaders
    dIdt = new_spreaders - gamma * I
    dRdt = gamma * I
    return [dSdt, dIdt, dRdt]


def simulate(beta: float, gamma: float, t: np.ndarray = T) -> np.ndarray:
    """Integrate the model with scipy's odeint (LSODA solver)."""
    return odeint(info_model, Y0, t, args=(beta, gamma))


def metrics(solution: np.ndarray, beta: float, gamma: float) -> dict:
    """Summarise one simulation."""
    S, I, R = solution.T
    peak_idx = int(np.argmax(I))
    peak = float(I[peak_idx])
    peak_day = float(T[peak_idx])
    final_reached = float(R[-1])
    r0 = beta / gamma

    if peak <= I0 * 1.01:
        outcome = "dies out (no outbreak)"
    elif final_reached / N >= 0.5:
        outcome = "major outbreak"
    else:
        outcome = "limited outbreak"

    return {
        "beta": beta,
        "gamma": gamma,
        "R0": r0,
        "peak_spreaders": peak,
        "peak_day": peak_day,
        "final_stiflers": final_reached,
        "final_reached_pct": 100 * final_reached / N,
        "outcome": outcome,
    }


# --------------------------------------------------------------------------
# Plotting helpers
# --------------------------------------------------------------------------
def _param_text(beta: float, gamma: float) -> str:
    return rf"$\beta={beta:.2f}$, $\gamma={gamma:.2f}$, $R_0={beta / gamma:.2f}$"


def _add_zoom_inset(ax, I, R, ymax, loc=(0.12, 0.42, 0.30, 0.30)):
    """Small inset that makes a suppressed outbreak visible."""
    axins = ax.inset_axes(loc)
    axins.plot(T, I, color=COLORS["I"], lw=1.8)
    axins.plot(T, R, color=COLORS["R"], lw=1.8)
    axins.set_xlim(T[0], T[-1])
    axins.set_ylim(0, ymax)
    axins.set_title("Zoom: active vs. stiflers", fontsize=9, fontweight="normal")
    axins.tick_params(labelsize=7.5)
    axins.grid(alpha=0.3, ls="--", lw=0.5)
    return axins


def plot_scenario(
    solution: np.ndarray,
    beta: float,
    gamma: float,
    title: str,
    filename: str,
    note: str | None = None,
    zoom: bool = False,
) -> None:
    """Three-curve plot for one scenario, with the peak annotated."""
    S, I, R = solution.T

    fig, ax = plt.subplots(figsize=(10, 6))
    ax.plot(T, S, color=COLORS["S"], lw=2.2, label="Ignorant (uninformed)")
    ax.plot(T, I, color=COLORS["I"], lw=2.4, label="Spreaders (active)")
    ax.plot(T, R, color=COLORS["R"], lw=2.2, label="Stiflers (stopped sharing)")

    peak_idx = int(np.argmax(I))
    peak, peak_day = I[peak_idx], T[peak_idx]
    if peak > I0 * 1.01:
        ax.axvline(peak_day, color="0.35", ls=":", lw=1.2)
        ax.annotate(
            f"Peak: {peak:,.0f} spreaders\nday {peak_day:.1f}",
            xy=(peak_day, peak),
            xytext=(peak_day + 6, peak * 0.92),
            fontsize=10,
            color="0.25",
            arrowprops=dict(arrowstyle="->", color="0.4", lw=1),
        )

    ax.set_xlabel("Time (days)")
    ax.set_ylabel("Number of people")
    ax.set_title(title)
    ax.set_xlim(T[0], T[-1])
    ax.set_ylim(bottom=0)
    ax.grid(alpha=0.3, ls="--", lw=0.7)

    subtitle = _param_text(beta, gamma)
    if note:
        subtitle += f"   |   {note}"
    ax.text(
        0.5,
        0.965,
        subtitle,
        transform=ax.transAxes,
        ha="center",
        va="top",
        fontsize=10.5,
        bbox=dict(boxstyle="round,pad=0.35", fc="white", ec="0.8", alpha=0.9),
    )

    if zoom:
        _add_zoom_inset(ax, I, R, ymax=max(R[-1], peak) * 1.25)

    ax.legend(loc="center right", framealpha=0.95)
    fig.savefig(FIG_DIR / filename)
    plt.close(fig)


def plot_experiment_c() -> list[dict]:
    """Two R0 scenarios side by side."""
    cases = [
        (0.1, 0.2, r"$R_0 = 0.5$: the information dies out", "R0 = 0.5"),
        (0.3, 0.1, r"$R_0 = 3.0$: the information goes viral", "R0 = 3.0"),
    ]
    results = []

    fig, axes = plt.subplots(1, 2, figsize=(14, 5.6), sharex=True)
    for ax, (beta, gamma, title, label) in zip(axes, cases):
        solution = simulate(beta, gamma)
        S, I, R = solution.T
        results.append({"scenario": f"Experiment C - {label}", **metrics(solution, beta, gamma)})

        ax.plot(T, S, color=COLORS["S"], lw=2, label="Ignorant")
        ax.plot(T, I, color=COLORS["I"], lw=2.2, label="Spreaders")
        ax.plot(T, R, color=COLORS["R"], lw=2, label="Stiflers")

        peak_idx = int(np.argmax(I))
        if I[peak_idx] > I0 * 1.01:
            ax.axvline(T[peak_idx], color="0.4", ls=":", lw=1)
            ax.annotate(
                f"peak {I[peak_idx]:,.0f}",
                xy=(T[peak_idx], I[peak_idx]),
                xytext=(T[peak_idx] + 4, I[peak_idx] * 0.55),
                fontsize=10,
                color="0.25",
                arrowprops=dict(arrowstyle="->", color="0.4", lw=1),
            )
        elif peak_idx == 0:
            _add_zoom_inset(
                ax,
                I,
                R,
                ymax=max(R[-1], I0) * 1.4,
                loc=(0.10, 0.45, 0.32, 0.32),
            )

        ax.set_title(title)
        ax.set_xlabel("Time (days)")
        ax.set_ylim(bottom=0)
        ax.grid(alpha=0.3, ls="--", lw=0.7)
        ax.text(
            0.5,
            0.965,
            _param_text(beta, gamma),
            transform=ax.transAxes,
            ha="center",
            va="top",
            fontsize=10,
            bbox=dict(boxstyle="round,pad=0.3", fc="white", ec="0.8", alpha=0.9),
        )

    axes[0].set_ylabel("Number of people")
    axes[0].legend(loc="center right", framealpha=0.95)
    fig.suptitle("Experiment C: the reproduction number decides the outcome", fontweight="bold")
    fig.tight_layout()
    fig.savefig(FIG_DIR / "experiment_C_r0.png")
    plt.close(fig)
    return results


def plot_threshold_bonus() -> None:
    """Bonus: final reach and peak prevalence as a function of R0."""
    r0_values = np.unique(np.concatenate([np.linspace(0.2, 5.0, 121), [1.0]]))
    gamma = 0.1
    t_long = np.linspace(0, 365, 3651)

    final_pct, peak_pct = [], []
    for r0 in r0_values:
        solution = odeint(info_model, Y0, t_long, args=(r0 * gamma, gamma))
        S, I, R = solution.T
        final_pct.append(100 * R[-1] / N)
        peak_pct.append(100 * I.max() / N)

    fig, axes = plt.subplots(1, 2, figsize=(14, 5.4))

    axes[0].plot(r0_values, final_pct, color=COLORS["R"], lw=2.4)
    axes[1].plot(r0_values, peak_pct, color=COLORS["I"], lw=2.4)

    for ax, ylabel, title in [
        (axes[0], "People reached by day 365 (%)", "Final reach"),
        (axes[1], "Peak active spreaders (% of N)", "Peak prevalence"),
    ]:
        ax.axvline(1, color="0.35", ls="--", lw=1.2)
        ax.axvspan(0, 1, color="0.92", zorder=0)
        ax.set_xlabel(r"$R_0=\beta/\gamma$")
        ax.set_ylabel(ylabel)
        ax.set_title(title)
        ax.set_xlim(r0_values[0], r0_values[-1])
        ax.set_ylim(bottom=0)
        ax.grid(alpha=0.3, ls="--", lw=0.7)

    axes[0].annotate(
        r"threshold $R_0=1$",
        xy=(1.005, 4),
        xytext=(1.18, 62),
        fontsize=10,
        color="0.35",
        arrowprops=dict(arrowstyle="->", color="0.45", lw=1),
    )

    fig.suptitle("Bonus: the epidemic threshold at $R_0=1$", fontweight="bold")
    fig.tight_layout()
    fig.savefig(FIG_DIR / "threshold_bonus.png")
    plt.close(fig)


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------
def main() -> None:
    scenarios = [
        ("Baseline", 0.4, 0.1, "baseline.png",
         "Information Propagation Model (viral meme / fake news)", None),
        ("Experiment A - Fake news (high virality)", 0.8, 0.1,
         "experiment_A_fake_news.png",
         "Experiment A: high virality (fake news)", "explosive spread"),
        ("Experiment B - Fact-checking (high stifling)", 0.4, 0.5,
         "experiment_B_fact_checking.png",
         "Experiment B: fast fact-checking / moderation", "outbreak suppressed"),
    ]

    rows = []
    for name, beta, gamma, filename, title, note in scenarios:
        solution = simulate(beta, gamma)
        row = {"scenario": name, **metrics(solution, beta, gamma)}
        rows.append(row)
        plot_scenario(solution, beta, gamma, title, filename, note,
                      zoom=name.startswith("Experiment B"))

    c_rows = plot_experiment_c()

    print("\n" + "=" * 86)
    print("INFORMATION PROPAGATION - SIMULATION SUMMARY".center(86))
    print("=" * 86)
    header = f"{'Scenario':<44}{'R0':>6}{'Peak I':>10}{'Peak day':>10}{'Reached %':>11}"
    print(header)
    print("-" * 86)
    for row in [*rows, *c_rows]:
        print(
            f"{row['scenario']:<44}"
            f"{row['R0']:>6.2f}"
            f"{row['peak_spreaders']:>10,.0f}"
            f"{row['peak_day']:>10.1f}"
            f"{row['final_reached_pct']:>10.1f}%"
        )
    print("=" * 86)

    csv_path = DATA_DIR / "summary.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
        writer.writerows(c_rows)
    print(f"\nSaved table -> {csv_path}")

    plot_threshold_bonus()
    print(f"Saved figures -> {FIG_DIR}")


if __name__ == "__main__":
    main()
