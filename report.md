**Egyptian Chinese University**  
**Math 3 — Course Project**

# Modeling Information Propagation with a SIR-Type Model

**Instructor:** Dr. Marwa  
**Group Members:** Seif Eldin Mohamed (692501076) · Jana Sameh (692501200)

---

## Abstract

This project models the spread of information — a viral meme, a trending sound, or fake news — through a closed population of 10,000 people. The population is divided into three groups: **Ignorant** people who have not heard the information, **Spreaders** who know it and are actively sharing it, and **Stiflers** who know it but have stopped sharing it. The resulting Ignorant–Spreader–Stifler (ISS) model is mathematically equivalent to the classic SIR epidemic model. The system of nonlinear differential equations is solved numerically with Python and SciPy. In the baseline scenario the number of active spreaders peaks at 4,037 on day 27 and 94% of the population has heard the information by day 60. Increasing the spread rate makes the outbreak faster and larger, while increasing the stifling rate suppresses it completely. The experiments confirm that the reproduction number $R_0=\beta/\gamma$ determines whether information goes viral or disappears.

---

## 1. Introduction

Information does not spread randomly. It is passed from person to person: one student tells a friend about a rumour, a user shares a video, or a news page reposts a claim. This process is similar to the way an infectious disease passes through a population, which is why epidemic models are often used to study viral content.

The goal of this project is to build a simple mathematical model of information propagation, solve it numerically, and use it to answer three questions:

1. How does a piece of information spread over time?
2. What happens when the information is highly contagious (high virality)?
3. What happens when people lose interest quickly, or when platforms fact-check and moderate content?

The model is deliberately simple. It ignores the structure of social networks and treats the population as perfectly mixed, but it still reproduces the characteristic pattern of a viral outbreak: a slow start, a rapid rise, a peak, and a long decline.

---

## 2. The Model

### 2.1 Variables

Let $N$ be the total population, which is constant:

$$
N = S(t) + I(t) + R(t).
$$

| Variable | Meaning |
|---|---|
| $S(t)$ | **Ignorant** — people who have not heard the information yet |
| $I(t)$ | **Spreaders** — people who know it and are actively sharing it |
| $R(t)$ | **Stiflers** — people who know it but have stopped sharing it |

The initial conditions used in every experiment are

$$
S(0)=9{,}990,\qquad I(0)=10,\qquad R(0)=0,
$$

so the information starts with 10 spreaders in a population of 10,000.

### 2.2 Parameters

| Parameter | Meaning | Baseline value |
|---|---|---|
| $\beta$ | Spread rate: how many effective contacts a spreader makes per day | $0.4\ \text{day}^{-1}$ |
| $\gamma$ | Stifling rate: how quickly a spreader loses interest | $0.1\ \text{day}^{-1}$ |
| $R_0$ | Basic reproduction number, $R_0=\beta/\gamma$ | $4$ |

The average time a person keeps sharing is $1/\gamma$. With $\gamma=0.1$, that is about 10 days.

### 2.3 Differential equations

The model is described by three coupled, nonlinear ordinary differential equations:

$$
\begin{aligned}
\frac{dS}{dt} &= -\beta\frac{S I}{N},\\[4pt]
\frac{dI}{dt} &= \beta\frac{S I}{N} - \gamma I,\\[4pt]
\frac{dR}{dt} &= \gamma I.
\end{aligned}
$$

The term $\beta S I/N$ is the rate at which new spreaders are created. It is proportional to the number of spreaders $I$, the fraction of the population that is still ignorant $S/N$, and the spread rate $\beta$. Spreaders leave the active group at rate $\gamma I$ and become stiflers.

Because the equations are coupled and nonlinear, $I(t)$ does not have a simple closed-form solution. The model must therefore be solved numerically.

### 2.4 The reproduction number

Dividing the equation for $I$ by $I$ gives the relative growth rate

$$
\frac{1}{I}\frac{dI}{dt} = \beta\frac{S}{N} - \gamma.
$$

At the start, almost everyone is ignorant, so $S/N \approx 1$. The information therefore grows initially only if $\beta > \gamma$, that is, if

$$
R_0 = \frac{\beta}{\gamma} > 1.
$$

$R_0$ is the average number of new spreaders produced by one spreader before they stop sharing. If $R_0>1$, each generation replaces itself and the information spreads; if $R_0<1$, the chain of sharing dies out. This threshold is tested directly in Experiment C.

---

## 3. Numerical Solution

The system was integrated with Python using NumPy, SciPy, and Matplotlib. The core of the simulation is:

```python
def info_model(y, t, beta, gamma):
    S, I, R = y
    N = S + I + R
    dSdt = -beta * S * I / N
    dIdt =  beta * S * I / N - gamma * I
    dRdt =  gamma * I
    return [dSdt, dIdt, dRdt]

solution = odeint(info_model, [S0, I0, R0], t, args=(beta, gamma))
```

Here `S0`, `I0`, and `R0` are the initial values $S(0)$, $I(0)$, and $R(0)$; `R0` is **not** the reproduction number. The reproduction number is computed separately as `beta / gamma`.

`scipy.integrate.odeint` uses the LSODA algorithm, an adaptive solver that automatically switches between Adams (non-stiff) and BDF (stiff) integration. Unlike a fixed-step Runge–Kutta method, it chooses its own step size while keeping the local error below a tolerance. The solution was evaluated at 601 equally spaced points from day 0 to day 60. The full script is in `info_propagation.py`.

Two checks were used to confirm that the numerical solution is reliable:

1. **Grid refinement.** Re-running the baseline with 6,001 time points instead of 601 changed the curves by less than $10^{-4}$ people (maximum absolute difference).
2. **Analytic final size.** For $R_0=4$, the long-run simulation reaches 98.02% of the population. This agrees with the final-size equation $x = 1-e^{-R_0 x}$, whose non-zero root is $x \approx 0.980$.

---

## 4. Results

### 4.1 Baseline scenario

![Baseline information propagation](figures/baseline.png)

With $\beta=0.4$ and $\gamma=0.1$ ($R_0=4$), the number of spreaders rises slowly at first, accelerates between days 10 and 20, and peaks at **4,037 spreaders on day 27.2** — about 40% of the population sharing at the same time. After the peak, spreaders lose interest and move into the stifler group. By day 60, **94.2%** of the population has heard the information.

The ignorant curve falls fastest when the spreader curve is near its peak, because that is when the number of contacts between spreaders and ignorant people is largest.

### 4.2 Experiment A — high virality ("fake news")

![Experiment A: high virality](figures/experiment_A_fake_news.png)

Raising the spread rate to $\beta=0.8$ doubles $R_0$ to 8 and changes the timeline dramatically:

- The peak increases to **6,152 spreaders** (about 62% of the population).
- The peak arrives on **day 12.9**, roughly half the baseline time.
- **99.3%** of the population has been reached by day 60.

Highly controversial or emotionally engaging information spreads explosively: it overwhelms the population before there is time to react. In the model, a larger $\beta$ means each spreader creates more new spreaders per day, so the exponential phase is steeper and the susceptible pool is exhausted sooner.

### 4.3 Experiment B — fast fact-checking and moderation

![Experiment B: fast fact-checking](figures/experiment_B_fact_checking.png)

Keeping $\beta=0.4$ but raising the stifling rate to $\gamma=0.5$ gives $R_0=0.8<1$. The outbreak is suppressed:

- The number of spreaders never rises above the initial 10; it declines from day 0.
- Only **about 49 people (0.5%)** hear the information by day 60.

The main plot is almost flat because the outbreak is tiny compared with the population, so the figure includes a zoomed inset. The result matches the theory: when each spreader produces fewer than one new spreader, the chain reaction cannot sustain itself. In practice, fast fact-checking, warning labels, and moderation can increase $\gamma$ by shortening the time people spend actively sharing a claim.

### 4.4 Experiment C — the $R_0$ experiment

![Experiment C: R0 determines the outcome](figures/experiment_C_r0.png)

Two scenarios with the same population but different ratios $\beta/\gamma$ were compared:

| Case | $\beta$ | $\gamma$ | $R_0$ | Peak spreaders | Peak day | Reached by day 60 |
|---|---:|---:|---:|---:|---:|---:|
| Dies out | 0.1 | 0.2 | 0.5 | 10 | 0.0 | 0.2% |
| Goes viral | 0.3 | 0.1 | 3.0 | 3,008 | 38.4 | 81.3% |

At $R_0=0.5$, the information disappears almost immediately: only 20 people ever hear it. At $R_0=3$, it spreads through most of the population and is still climbing at day 60; a longer simulation reaches 94.1% after one year. The ratio $\beta/\gamma$, not either parameter alone, decides the qualitative outcome.

### 4.5 Bonus — the epidemic threshold

![Threshold at R0 = 1](figures/threshold_bonus.png)

The final figure sweeps $R_0$ from 0.2 to 5 while keeping $\gamma=0.1$. Both the final reach and the peak number of spreaders are essentially zero below $R_0=1$ and rise sharply above it. This is the epidemic threshold: $R_0=1$ separates a dying rumour from a viral one.

### 4.6 Summary of all runs

| Scenario | $\beta$ | $\gamma$ | $R_0$ | Peak spreaders | Peak day | Reached by day 60 |
|---|---:|---:|---:|---:|---:|---:|
| Baseline | 0.4 | 0.1 | 4.0 | 4,037 | 27.2 | 94.2% |
| A — fake news | 0.8 | 0.1 | 8.0 | 6,152 | 12.9 | 99.3% |
| B — fact-checking | 0.4 | 0.5 | 0.8 | 10 (initial) | 0.0 | 0.5% |
| C — dies out | 0.1 | 0.2 | 0.5 | 10 (initial) | 0.0 | 0.2% |
| C — goes viral | 0.3 | 0.1 | 3.0 | 3,008 | 38.4 | 81.3% |

"Reached" is the cumulative number of people who have entered the stifler group. The values are measured at day 60, so they underestimate the final reach for scenarios that are still growing.

---

## 5. Discussion

The experiments show that a very simple model can reproduce the main features of information spread: an exponential-like rise, a peak, and a long tail as people lose interest. The most important result is the threshold at $R_0=1$. A piece of information does not need to be extremely contagious to go viral, but it must exceed the replacement threshold. Once it does, small changes in $\beta$ or $\gamma$ can produce large changes in the peak and in the total number of people reached.

The two parameters have different practical interpretations:

- **Reducing $\beta$** means making sharing less effective: slowing the initial spread, removing bots, reducing algorithmic amplification, or debunking a claim before it reaches new audiences.
- **Increasing $\gamma$** means shortening the time people spend sharing: fact-checking, community notes, warning labels, or simply the natural loss of interest as a trend becomes old.

Both strategies lower $R_0$, and the model shows that lowering $R_0$ below 1 is qualitatively different from merely slowing the spread. Experiment B is an example: the information does not peak later — it never takes off at all.

### Limitations

The model is intentionally simplified and should be interpreted qualitatively:

- **Homogeneous mixing.** Everyone is assumed to interact with everyone else equally. Real social networks are clustered, and some users have far more influence than others.
- **Constant parameters.** $\beta$ and $\gamma$ are fixed, but real virality changes over time as the content becomes stale or as platforms intervene.
- **No re-sharing.** Stiflers never become spreaders again, which ignores reminders, reposts, and renewed interest.
- **No external seeding.** The initial 10 spreaders are the only source; real trends compete with many other pieces of information.
- **Deterministic.** The model predicts average behaviour and does not capture random superspreading events.

Possible extensions include simulating the process on a network, letting $\beta$ decay over time, adding a latent "exposed but not yet sharing" group (an SEIR-style model), or introducing stochasticity.

---

## 6. Conclusion

This project modeled information propagation as an ISS/SIR system and solved it numerically in Python. The baseline scenario produced a clear outbreak with a peak of 4,037 spreaders on day 27. Increasing the spread rate made the outbreak faster and larger, while increasing the stifling rate drove $R_0$ below 1 and suppressed it completely. The $R_0$ experiments confirmed the epidemic threshold: information goes viral only when $R_0>1$.

The model is simple enough to understand and modify, but it captures the essential feedback loop behind viral content. It also shows why the ratio $\beta/\gamma$ matters more than either parameter alone, and why early intervention — before the number of spreaders peaks — is so important.

---

## References

1. Kermack, W. O., & McKendrick, A. G. (1927). A contribution to the mathematical theory of epidemics. *Proceedings of the Royal Society A*, 115(772), 700–721.
2. Daley, D. J., & Kendall, D. G. (1964). Epidemics and rumours. *Nature*, 204, 1118.
3. Strogatz, S. H. (2015). *Nonlinear Dynamics and Chaos* (2nd ed.). Westview Press.
4. SciPy Community. *scipy.integrate.odeint* documentation. https://docs.scipy.org/doc/scipy/reference/generated/scipy.integrate.odeint.html

---

## Appendix — Key code

The complete, runnable script is `info_propagation.py`. The model function and the integration call are:

```python
def info_model(y, t, beta, gamma):
    S, I, R = y
    N = S + I + R
    dSdt = -beta * S * I / N
    dIdt =  beta * S * I / N - gamma * I
    dRdt =  gamma * I
    return [dSdt, dIdt, dRdt]

S0, I0, R0 = 9_990, 10, 0
t = np.linspace(0, 60, 601)
solution = odeint(info_model, [S0, I0, R0], t, args=(beta, gamma))
```

To reproduce every figure and the summary table:

```bash
pip install -r requirements.txt
python info_propagation.py
```
