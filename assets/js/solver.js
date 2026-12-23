/* ==========================================================================
   THE SPREAD — bonus solver comparison (Euler vs RK4)
   Integrates the same baseline ISS equations with different methods and
   step sizes, and plots the spreader curve against a fine RK4 reference.
   Depends on nothing; self-contained and opt-in.
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const fmt = (n) => Math.round(n).toLocaleString('en-US');

  const BETA = 0.4, GAMMA = 0.1;
  const N = 10000, S0 = 9990, I0 = 10, DAYS = 60;
  const I_MAX = 5000;

  function deriv(s, i, r) {
    const n = s + i + r;
    const inc = BETA * s * i / n;
    return [-inc, inc - GAMMA * i, GAMMA * i];
  }

  function step(method, s, i, r, h) {
    if (method === 'euler') {
      const k = deriv(s, i, r);
      return [s + h * k[0], i + h * k[1], r + h * k[2]];
    }
    const k1 = deriv(s, i, r);
    const k2 = deriv(s + 0.5 * h * k1[0], i + 0.5 * h * k1[1], r + 0.5 * h * k1[2]);
    const k3 = deriv(s + 0.5 * h * k2[0], i + 0.5 * h * k2[1], r + 0.5 * h * k2[2]);
    const k4 = deriv(s + h * k3[0], i + h * k3[1], r + h * k3[2]);
    return [
      s + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      i + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
      r + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])
    ];
  }

  /* returns trajectory samples at the solver's own step times */
  function integrate(method, h) {
    let s = S0, i = I0, r = 0, day = 0;
    const t = [0], I = [I0];
    let peakI = I0, peakDay = 0;
    const steps = Math.round(DAYS / h);
    for (let k = 0; k < steps; k++) {
      const next = step(method, s, i, r, h);
      s = next[0]; i = next[1]; r = next[2];
      day = (k + 1) * h;
      if (day > DAYS + 1e-9) break;
      t.push(Math.min(DAYS, day));
      I.push(i);
      if (i > peakI) { peakI = i; peakDay = Math.min(DAYS, day); }
    }
    return { t, I, peakI, peakDay, finalR: r };
  }

  /* reference sampled every 0.1 day for interpolation + interpolation helper */
  function makeReference() {
    let s = S0, i = I0, r = 0;
    const ref = { t: [0], I: [I0], peakI: I0, peakDay: 0, finalR: 0 };
    let peakI = I0, peakDay = 0;
    const h = 0.01;
    const steps = Math.round(DAYS / h);
    for (let k = 0; k < steps; k++) {
      const next = step('rk4', s, i, r, h);
      s = next[0]; i = next[1]; r = next[2];
      const day = (k + 1) * h;
      if (i > peakI) { peakI = i; peakDay = day; }
      if ((k + 1) % 10 === 0) { ref.t.push(day); ref.I.push(i); }
    }
    ref.peakI = peakI; ref.peakDay = peakDay; ref.finalR = r;
    return ref;
  }

  function refAt(ref, day) {
    const raw = clamp(day / 0.1, 0, ref.t.length - 1);
    const a = Math.floor(raw), b = Math.min(ref.t.length - 1, a + 1), f = raw - a;
    return ref.I[a] + (ref.I[b] - ref.I[a]) * f;
  }

  function init() {
    const card = $('#solverCard');
    const svg = $('#solverChart');
    if (!card || !svg) return;

    const els = {
      methodBtns: $$('[data-method]', card),
      hBtns: $$('[data-h]', card),
      legendCur: $('#solverLegendCur'),
      note: $('#solverNote'),
      peakDay: $('#solverPeakDay'),
      peakRefDay: $('#solverRefDay'),
      peak: $('#solverPeak'),
      peakRef: $('#solverPeak').nextElementSibling,
      err: $('#solverErr')
    };

    const ref = makeReference();
    const cache = new Map();
    let method = 'euler';
    let h = 1;

    function resultFor(m, stepH) {
      const key = m + ':' + stepH;
      if (!cache.has(key)) {
        const res = integrate(m, stepH);
        let maxErr = 0;
        for (let k = 0; k < res.t.length; k++) {
          const diff = Math.abs(res.I[k] - refAt(ref, res.t[k]));
          if (diff > maxErr) maxErr = diff;
        }
        res.maxErr = maxErr;
        cache.set(key, res);
      }
      return cache.get(key);
    }

    function noteFor(m, stepH, res) {
      const err = res.maxErr;
      if (m === 'euler') {
        if (stepH >= 1) {
          const over = res.peakI - ref.peakI;
          const late = res.peakDay - ref.peakDay;
          return `Euler with a ${stepH}-day step overshoots the peak by ${fmt(over)} people and arrives ${late.toFixed(1)} days late. Halve or tenth the step and watch the error shrink.`;
        }
        if (stepH >= 0.5) {
          return `Cutting Euler's step to ${stepH} d roughly halves the error (max error ${fmt(err)} people). Euler is first-order, so error shrinks in proportion to h.`;
        }
        return `Even Euler gets close at h = ${stepH} d (max error ${fmt(err)} people), but RK4 at the same step lands right on the reference.`;
      }
      if (stepH >= 1) {
        return `RK4 with a full ${stepH}-day step already matches the fine reference to within ${err < 1 ? err.toFixed(2) : fmt(err)} people. Fourth-order methods buy a lot of accuracy per step.`;
      }
      return `RK4 is fourth-order: with h = ${stepH} d the curve sits on top of the reference (max error ${err < 0.01 ? 'under 0.01' : err.toFixed(2)} people).`;
    }

    const CL = 40, CR = 14, CT = 16, CB = 26;
    const VB_W = 540, VB_H = 230;
    const CW = VB_W - CL - CR, CH = VB_H - CT - CB;
    const X = (day) => CL + (day / DAYS) * CW;
    const Y = (v) => CT + (1 - clamp(v, 0, I_MAX) / I_MAX) * CH;

    function pathFor(t, I) {
      let d = '';
      for (let k = 0; k < t.length; k++) {
        d += (k ? ' L ' : 'M ') + X(t[k]).toFixed(1) + ' ' + Y(I[k]).toFixed(1);
      }
      return d;
    }

    function draw(res) {
      let grid = '';
      [0, 1000, 2000, 3000, 4000, 5000].forEach((v) => {
        const y = Y(v).toFixed(1);
        grid += `<line x1="${CL}" y1="${y}" x2="${VB_W - CR}" y2="${y}" stroke="rgba(255,246,228,${v === 0 ? '.32' : '.09'})" stroke-width="${v === 0 ? 2 : 1.1}" stroke-dasharray="${v === 0 ? '' : '3 7'}"/>`;
        grid += `<text x="${CL - 8}" y="${(Y(v) + 3.3).toFixed(1)}" text-anchor="end" font-family="Space Mono, monospace" font-size="8.5" fill="rgba(255,246,228,.44)">${v === 0 ? '0' : (v / 1000) + 'k'}</text>`;
      });
      for (let day = 0; day <= 60; day += 10) {
        const x = X(day).toFixed(1);
        grid += `<line x1="${x}" y1="${CT}" x2="${x}" y2="${Y(0).toFixed(1)}" stroke="rgba(255,246,228,.06)" stroke-width="1.1"/>`;
        grid += `<text x="${x}" y="${VB_H - 10}" text-anchor="middle" font-family="Space Mono, monospace" font-size="8.5" fill="rgba(255,246,228,.44)">${day === 60 ? '60 d' : day}</text>`;
      }
      const refPath = pathFor(ref.t, ref.I);
      const curPath = pathFor(res.t, res.I);
      const refPeakX = X(ref.peakDay), refPeakY = Y(ref.peakI);
      const curPeakX = X(res.peakDay), curPeakY = Y(res.peakI);
      const samePeak = Math.abs(ref.peakDay - res.peakDay) < 0.35 && Math.abs(ref.peakI - res.peakI) < 12;

      svg.innerHTML = `
        ${grid}
        <path d="${curPath}" fill="none" stroke="#FF7A52" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="${refPath}" fill="none" stroke="#7FE3C0" stroke-width="2.4" stroke-dasharray="6 5" stroke-linejoin="round" stroke-linecap="round"/>
        ${samePeak ? '' : `<circle cx="${curPeakX.toFixed(1)}" cy="${curPeakY.toFixed(1)}" r="4.6" fill="#FF7A52" stroke="#0E2029" stroke-width="2"/>
        <circle cx="${X(ref.peakDay).toFixed(1)}" cy="${Y(ref.peakI).toFixed(1)}" r="4.2" fill="#7FE3C0" stroke="#0E2029" stroke-width="2"/>`}
        ${samePeak ? `<circle cx="${curPeakX.toFixed(1)}" cy="${curPeakY.toFixed(1)}" r="4.6" fill="#FF7A52" stroke="#7FE3C0" stroke-width="2.4"/>` : ''}
        <circle cx="${refPeakX.toFixed(1)}" cy="${refPeakY.toFixed(1)}" r="10" fill="none" stroke="rgba(127,227,192,.28)" stroke-width="2"/>
        <text x="${(refPeakX + 13).toFixed(1)}" y="${(refPeakY + 4).toFixed(1)}" font-family="Space Mono, monospace" font-size="8.5" font-weight="700" fill="rgba(127,227,192,.85)">REF PEAK ${(ref.peakI / 1000).toFixed(2)}k</text>`;
    }

    function render() {
      const res = resultFor(method, h);
      els.methodBtns.forEach((b) => {
        const on = b.dataset.method === method;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      els.hBtns.forEach((b) => {
        const on = Number(b.dataset.h) === h;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      draw(res);
      els.legendCur.textContent = `${method === 'rk4' ? 'RK4' : 'Euler'} · h = ${h} d`;
      els.peakDay.textContent = res.peakDay.toFixed(1);
      els.peakRefDay.textContent = `ref ${ref.peakDay.toFixed(1)}`;
      els.peak.textContent = fmt(res.peakI);
      els.peakRef.textContent = `ref ${fmt(ref.peakI)}`;
      els.err.textContent = res.maxErr < 1 ? res.maxErr.toFixed(2) : fmt(res.maxErr);
      els.note.textContent = noteFor(method, h, res);
      svg.setAttribute('aria-label', `Spreader curves over 60 days comparing ${method === 'rk4' ? 'RK4' : 'Euler'} with step ${h} day against the fine RK4 reference. Peak ${fmt(res.peakI)} spreaders on day ${res.peakDay.toFixed(1)}; maximum error ${res.maxErr < 1 ? res.maxErr.toFixed(2) : fmt(res.maxErr)} people.`);
    }

    els.methodBtns.forEach((b) => {
      b.addEventListener('click', () => {
        method = b.dataset.method === 'rk4' ? 'rk4' : 'euler';
        render();
      });
    });
    els.hBtns.forEach((b) => {
      b.addEventListener('click', () => {
        h = Number(b.dataset.h) || 1;
        render();
      });
    });

    render();

    apply = (nextMethod, nextH) => {
      if (nextMethod === 'euler' || nextMethod === 'rk4') method = nextMethod;
      if ([1, 0.5, 0.1].indexOf(Number(nextH)) !== -1) h = Number(nextH);
      render();
    };
  }

  let apply = null;

  window.Solver = {
    init,
    api: {
      set(method, h) { if (apply) apply(method, h); }
    }
  };
})();
