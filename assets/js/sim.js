/* ==========================================================================
   THE SPREAD — simulation core
   The same Ignorant–Spreader–Stifler (ISS / SIR-type) system as
   info_propagation.py, integrated in the browser with classic RK4.
   ========================================================================== */
(function () {
  'use strict';

  const N = 10000;
  const S0 = 9990;
  const I0 = 10;
  const R0_INITIAL = 0;

  function deriv(S, I, R, beta, gamma) {
    const n = S + I + R;
    const newSpreaders = beta * S * I / n;
    return [-newSpreaders, newSpreaders - gamma * I, gamma * I];
  }

  /* One classical Runge–Kutta step of size h (days). */
  function rk4Step(state, beta, gamma, h) {
    const S = state[0], I = state[1], R = state[2];
    const k1 = deriv(S, I, R, beta, gamma);
    const k2 = deriv(S + 0.5 * h * k1[0], I + 0.5 * h * k1[1], R + 0.5 * h * k1[2], beta, gamma);
    const k3 = deriv(S + 0.5 * h * k2[0], I + 0.5 * h * k2[1], R + 0.5 * h * k2[2], beta, gamma);
    const k4 = deriv(S + h * k3[0], I + h * k3[1], R + h * k3[2], beta, gamma);
    return [
      S + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      I + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
      R + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])
    ];
  }

  function outcomeKey(peakI, finalR) {
    if (peakI <= I0 * 1.01) return 'dies';
    if (finalR / N >= 0.5) return 'major';
    return 'limited';
  }

  function outcomeLabel(key) {
    if (key === 'dies') return 'Dies out';
    if (key === 'major') return 'Major outbreak';
    return 'Limited outbreak';
  }

  /* Integrate from day 0 and sample at a fixed cadence (default 0.1 day, like
     the 601-point time grid in info_propagation.py). */
  function run(beta, gamma, options) {
    options = options || {};
    const days = options.days == null ? 60 : options.days;
    const dt = options.dt == null ? 0.01 : options.dt;
    const sampleEvery = options.sampleEvery == null ? 0.1 : options.sampleEvery;
    const substepsPerSample = Math.max(1, Math.round(sampleEvery / dt));
    const h = sampleEvery / substepsPerSample;
    const sampleCount = Math.round(days / sampleEvery);

    let state = [S0, I0, R0_INITIAL];
    const t = [0], S = [S0], I = [I0], R = [R0_INITIAL];
    let peakI = I0, peakDay = 0;

    for (let n = 1; n <= sampleCount; n++) {
      for (let k = 0; k < substepsPerSample; k++) state = rk4Step(state, beta, gamma, h);
      const day = n * sampleEvery;
      t.push(day); S.push(state[0]); I.push(state[1]); R.push(state[2]);
      if (state[1] > peakI) { peakI = state[1]; peakDay = day; }
    }

    const finalR = state[2];
    const key = outcomeKey(peakI, finalR);
    return {
      beta, gamma, r0: beta / gamma, t, S, I, R,
      peakI, peakDay, finalR, finalPct: 100 * finalR / N,
      outcome: key, outcomeLabel: outcomeLabel(key)
    };
  }

  /* Final reach for R0 > 1 from x = 1 - exp(-R0 x), solved by bisection. */
  function finalSize(r0) {
    if (r0 <= 1) return 0;
    let lo = 1e-9, hi = 1 - 1e-12;
    for (let i = 0; i < 80; i++) {
      const mid = 0.5 * (lo + hi);
      const f = 1 - mid - Math.exp(-r0 * mid);
      if (f > 0) lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi);
  }

  /* Five report scenarios, shared by the TV archive and the scoresheet. */
  const SCENARIOS = [
    {
      id: 'baseline', channel: '01', tab: 'Baseline', short: 'Baseline',
      name: 'Baseline', sub: 'The default outbreak', beta: 0.4, gamma: 0.1,
      pose: 'point',
      verdict: 'A slow burn, then a huge wave. 4,037 people are sharing at once on day 27 — and 94% have heard it by day 60.',
      note: 'R0 = 4.0 · β = 0.4 · γ = 0.1'
    },
    {
      id: 'fakenews', channel: '02', tab: 'Fake news', short: 'Fake news', name: 'Experiment A — Fake news', sub: 'High virality, β doubled', beta: 0.8, gamma: 0.1,
      pose: 'panic',
      verdict: 'Double the spread rate and the timeline collapses: 6,152 sharing by day 13, and 99.3% reached by day 60. That is explosive virality.',
      note: 'R0 = 8.0 · β = 0.8 · γ = 0.1'
    },
    {
      id: 'factcheck', channel: '03', tab: 'Fact-check', short: 'Fact-check', name: 'Experiment B — Fast fact-checking', sub: 'High stifling, γ raised to 0.5', beta: 0.4, gamma: 0.5,
      pose: 'shield',
      verdict: 'R₀ drops to 0.8 and the outbreak never starts. Only 49 people ever hear it — that is suppression, not just a delay.',
      note: 'R0 = 0.8 · β = 0.4 · γ = 0.5'
    },
    {
      id: 'dieout', channel: '04', tab: 'R₀ = 0.5', short: 'Dies out', name: 'Experiment C — R₀ = 0.5', sub: 'Low spread, high stifling', beta: 0.1, gamma: 0.2,
      pose: 'chill',
      verdict: 'One spreader replaces themselves with half a spreader. Twenty people hear the rumour, then the chain evaporates.',
      note: 'R0 = 0.5 · β = 0.1 · γ = 0.2'
    },
    {
      id: 'viral', channel: '05', tab: 'R₀ = 3.0', short: 'Goes viral', name: 'Experiment C — R₀ = 3.0', sub: 'Same model, different ratio', beta: 0.3, gamma: 0.1,
      pose: 'shout',
      verdict: 'R₀ = 3 reaches 81% by day 60 and keeps climbing to 94% after a year. Same equations — the ratio changed everything.',
      note: 'R0 = 3.0 · β = 0.3 · γ = 0.1'
    }
  ];

  SCENARIOS.forEach((sc) => {
    sc.data = run(sc.beta, sc.gamma, { days: 60, dt: 0.01, sampleEvery: 0.1 });
  });

  window.SpreadSim = {
    N, S0, I0, R0_INITIAL,
    deriv, rk4Step, run, finalSize, outcomeKey, outcomeLabel,
    SCENARIOS, DAYS: 60
  };
})();
