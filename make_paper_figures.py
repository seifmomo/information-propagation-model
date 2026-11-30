"""Generate compact, journal-width figures for the MDPI-style report.

The original figures in ``figures/`` are sized for slides and screen reading.
For the report we regenerate the same simulations at a width that matches the
body column (about 13.9 cm), so the labels stay legible when printed.

Run after (or instead of) ``info_propagation.py``:

    python make_paper_figures.py
"""

from __future__ import annotations

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

from info_propagation import COLORS, I0, N, T, info_model, simulate

BASE_DIR = Path(__file__).resolve().parent
PAPER_DIR = BASE_DIR / "figures" / "paper"
PAPER_DIR.mkdir(parents=True, exist_ok=True)

RC = {
    "font.family": "DejaVu Sans",
    "font.size": 7.5,
    "axes.titlesize": 7.5,
    "axes.titleweight": "bold",
    "axes.labelsize": 7.5,
    "legend.fontsize": 6.6,
    "xtick.labelsize": 6.6,
    "ytick.labelsize": 6.6,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "figure.dpi": 120,
    "savefig.dpi": 300,
    "savefig.bbox": "tight",
    "savefig.pad_inches": 0.02,
}


def _param_text(beta: float, gamma: float) -> str:
    return rf"$\beta={beta:.1f}$, $\gamma={gamma:.1f}$, $R_0={beta / gamma:.1f}$"


def _zoom_inset(ax, I, R, ymax):
    axins = ax.inset_axes((0.10, 0.42, 0.32, 0.32))
    axins.plot(T, I, color=COLORS["I"], lw=1.2)
    axins.plot(T, R, color=COLORS["R"], lw=1.2)
    axins.set_xlim(T[0], T[-1])
    axins.set_ylim(0, ymax)
    axins.set_title("Zoom: active vs. stiflers", fontsize=6.2, fontweight="normal", pad=2)
    axins.tick_params(labelsize=5.5, length=2, pad=1)
    axins.grid(alpha=0.25, ls="--", lw=0.4)
    return axins


def plot_scenario(solution, beta, gamma, filename, zoom=False):
    S, I, R = solution.T
    with plt.rc_context(RC):
        # Drawn at the width it is placed at (11.8 cm), so fonts print at
        # their nominal size instead of being scaled down.
        fig, ax = plt.subplots(figsize=(4.65, 2.9))
        ax.plot(T, S, color=COLORS["S"], lw=1.6, label="Ignorant (uninformed)")
        ax.plot(T, I, color=COLORS["I"], lw=1.8, label="Spreaders (active)")
        ax.plot(T, R, color=COLORS["R"], lw=1.6, label="Stiflers (stopped sharing)")

        peak_idx = int(np.argmax(I))
        peak, peak_day = I[peak_idx], T[peak_idx]
        if peak > I0 * 1.01:
            # The peak values are given in the caption; marking only the day
            # keeps the legend clear of annotation text.
            ax.axvline(peak_day, color="0.35", ls=":", lw=0.8)

        ax.set_xlabel("Time (days)")
        ax.set_ylabel("Number of people")
        ax.set_xlim(T[0], T[-1])
        ax.set_ylim(bottom=0)
        ax.grid(alpha=0.25, ls="--", lw=0.5)

        ax.text(
            0.5,
            0.965,
            _param_text(beta, gamma),
            transform=ax.transAxes,
            ha="center",
            va="top",
            fontsize=7.2,
            bbox=dict(boxstyle="round,pad=0.25", fc="white", ec="0.8", alpha=0.9),
        )

        if zoom:
            _zoom_inset(ax, I, R, ymax=max(R[-1], peak) * 1.25)

        ax.legend(loc="center right", framealpha=0.92, handlelength=1.6, borderpad=0.3)
        fig.savefig(PAPER_DIR / filename)
        plt.close(fig)


def plot_experiment_c():
    cases = [
        (0.1, 0.2, r"$R_0=0.5$: dies out"),
        (0.3, 0.1, r"$R_0=3.0$: goes viral"),
    ]
    with plt.rc_context(RC):
        fig, axes = plt.subplots(1, 2, figsize=(5.46, 2.55), sharex=True)
        for ax, (beta, gamma, title) in zip(axes, cases):
            solution = simulate(beta, gamma)
            S, I, R = solution.T

            ax.plot(T, S, color=COLORS["S"], lw=1.4, label="Ignorant")
            ax.plot(T, I, color=COLORS["I"], lw=1.6, label="Spreaders")
            ax.plot(T, R, color=COLORS["R"], lw=1.4, label="Stiflers")

            peak_idx = int(np.argmax(I))
            if I[peak_idx] > I0 * 1.01:
                ax.axvline(T[peak_idx], color="0.4", ls=":", lw=0.7)
            else:
                _zoom_inset(ax, I, R, ymax=max(R[-1], I0) * 1.4)

            ax.set_title(title)
            ax.set_xlabel("Time (days)")
            ax.set_ylim(bottom=0)
            ax.grid(alpha=0.25, ls="--", lw=0.5)

        axes[0].set_ylabel("Number of people")
        axes[0].legend(loc="center right", framealpha=0.92, handlelength=1.4, borderpad=0.25)
        fig.tight_layout()
        fig.savefig(PAPER_DIR / "experiment_C_r0.png")
        plt.close(fig)


def plot_threshold():
    r0_values = np.unique(np.concatenate([np.linspace(0.2, 5.0, 121), [1.0]]))
    gamma = 0.1
    t_long = np.linspace(0, 365, 3651)

    final_pct, peak_pct = [], []
    for r0 in r0_values:
        solution = simulate(r0 * gamma, gamma, t_long)
        S, I, R = solution.T
        final_pct.append(100 * R[-1] / N)
        peak_pct.append(100 * I.max() / N)

    with plt.rc_context(RC):
        fig, axes = plt.subplots(1, 2, figsize=(5.46, 2.4))

        axes[0].plot(r0_values, final_pct, color=COLORS["R"], lw=1.8)
        axes[1].plot(r0_values, peak_pct, color=COLORS["I"], lw=1.8)

        for ax, ylabel, title in [
            (axes[0], "Reached by day 365 (%)", "Final reach"),
            (axes[1], "Peak spreaders (% of N)", "Peak prevalence"),
        ]:
            ax.axvline(1, color="0.35", ls="--", lw=0.9)
            ax.axvspan(0, 1, color="0.92", zorder=0)
            ax.set_xlabel(r"$R_0=\beta/\gamma$")
            ax.set_ylabel(ylabel)
            ax.set_title(title)
            ax.set_xlim(r0_values[0], r0_values[-1])
            ax.set_ylim(bottom=0)
            ax.grid(alpha=0.25, ls="--", lw=0.5)

        fig.tight_layout()
        fig.savefig(PAPER_DIR / "threshold_bonus.png")
        plt.close(fig)


def main() -> None:
    scenarios = [
        (0.4, 0.1, "baseline.png", False),
        (0.8, 0.1, "experiment_A_fake_news.png", False),
        (0.4, 0.5, "experiment_B_fact_checking.png", True),
    ]
    for beta, gamma, filename, zoom in scenarios:
        plot_scenario(simulate(beta, gamma), beta, gamma, filename, zoom=zoom)
    plot_experiment_c()
    plot_threshold()
    print(f"Saved paper figures -> {PAPER_DIR}")


if __name__ == "__main__":
    main()
