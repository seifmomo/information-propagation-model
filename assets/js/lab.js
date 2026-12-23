/* ==========================================================================
   THE SPREAD — 02 · Outbreak Lab
   10,000 dots, a live RK4 integration of the ISS model, beta/gamma dials,
   a mid-run fact-check intervention, and a host who reacts to it all.
   Depends on: window.SpreadSim (sim.js), window.Guide (guide.js)
   ========================================================================== */
(function () {
  'use strict';

  const S = window.SpreadSim;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const r2 = (v) => Number(v.toFixed(2));
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const N = S.N, S0 = S.S0, I0 = S.I0, DAYS = 60;
  const W = 1000, H = 560;

  /* ---------------- field: 10,000 dots ranked outward from two seed points ---------------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const posX = new Float32Array(N);
  const posY = new Float32Array(N);
  (function buildField() {
    const cols = 125, rows = 80;
    const rnd = mulberry32(0x5E1F2026);
    const rawX = new Float32Array(N), rawY = new Float32Array(N);
    const cw = W / cols, ch = H / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        rawX[i] = (c + 0.5 + (rnd() - 0.5) * 0.8) * cw;
        rawY[i] = (r + 0.5 + (rnd() - 0.5) * 0.8) * ch;
      }
    }
    const centers = [[408, 262], [596, 300]];
    const keys = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let dBest = Infinity;
      for (let k = 0; k < centers.length; k++) {
        const dx = rawX[i] - centers[k][0], dy = rawY[i] - centers[k][1];
        const d = Math.hypot(dx, dy);
        if (d < dBest) dBest = d;
      }
      keys[i] = dBest + rnd() * 52;
    }
    const order = Array.from({ length: N }, (_, i) => i);
    order.sort((a, b) => keys[a] - keys[b]);
    for (let rank = 0; rank < N; rank++) {
      posX[rank] = rawX[order[rank]];
      posY[rank] = rawY[order[rank]];
    }
  })();

  /* ---------------- sprites ---------------- */
  function makeSprite(size, paint) {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    paint(g, size / 2);
    return c;
  }
  const SPR = {};
  function buildSprites() {
    SPR.s = makeSprite(9, (g) => {
      g.fillStyle = 'rgba(190,208,255,.8)';
      g.beginPath(); g.arc(4.5, 4.5, 2.15, 0, Math.PI * 2); g.fill();
    });
    SPR.r = makeSprite(13, (g) => {
      const rad = g.createRadialGradient(6.5, 6.5, 0, 6.5, 6.5, 6.5);
      rad.addColorStop(0, 'rgba(127,227,192,.42)');
      rad.addColorStop(1, 'rgba(127,227,192,0)');
      g.fillStyle = rad; g.beginPath(); g.arc(6.5, 6.5, 6.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#7FE3C0';
      g.beginPath(); g.arc(6.5, 6.5, 2.45, 0, Math.PI * 2); g.fill();
    });
    SPR.i = makeSprite(28, (g) => {
      const c = 14;
      const glow = g.createRadialGradient(c, c, 0, c, c, 14);
      glow.addColorStop(0, 'rgba(255,150,90,.95)');
      glow.addColorStop(0.24, 'rgba(255,106,61,.72)');
      glow.addColorStop(0.55, 'rgba(255,90,54,.26)');
      glow.addColorStop(1, 'rgba(255,90,54,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(c, c, 14, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#FF6A3D';
      g.beginPath(); g.arc(c, c, 3.1, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,222,190,.9)';
      g.beginPath(); g.arc(c, c, 1.25, 0, Math.PI * 2); g.fill();
    });
  }

  window.Lab = {
    init() {
      const canvas = $('#labCanvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      canvas.width = W; canvas.height = H;
      buildSprites();

      /* ---------------- elements ---------------- */
      const el = {
        status: $('#labStatus'), liveDot: $('#labLiveDot'), day: $('#labDay'), outcome: $('#labOutcome'),
        treatment: $('#labTreatment'), treatmentText: $('#labTreatmentText'), prompt: $('#labArenaPrompt'),
        r0: $('#labR0'), r0Flag: $('#labR0Flag'),
        bubble: $('#labBubble'), guide: $('#guideLab'),
        presets: $$('.preset'),
        betaRange: $('#betaRange'), gammaRange: $('#gammaRange'), betaVal: $('#betaVal'), gammaVal: $('#gammaVal'),
        run: $('#labRun'), runIcon: $('#labRunIcon'), runLabel: $('#labRunLabel'), reset: $('#labReset'),
        speedBtns: $$('.speed-group button'), factcheck: $('#labFactCheck'),
        s: $('#labS'), spct: $('#labSPct'), i: $('#labI'), ipct: $('#labIPct'), r: $('#labR'), rpct: $('#labRPct'),
        chart: $('#labChart'), tip: $('#labChartTip'), tipDay: $('#labTipDay'), tipS: $('#labTipS'), tipI: $('#labTipI'), tipR: $('#labTipR')
      };
      const fcTextB = el.factcheck.querySelector('.fc-text b');
      const fcTextSmall = el.factcheck.querySelector('.fc-text small');

      /* ---------------- state ---------------- */
      const state = {
        beta: 0.4, gamma: 0.1, speed: 2,
        running: false, finished: false, started: false,
        day: 0, S: S0, I: I0, R: 0,
        peakI: I0, peakDay: 0,
        factChecked: false, factCheckDay: null,
        sampleIdx: 0, t: [0], hS: [S0], hI: [I0], hR: [0]
      };

      /* ---------------- dots ---------------- */
      const dotState = new Uint8Array(N); // 0 = S, 1 = I, 2 = R
      const fifo = new Int32Array(N);
      let head = 0, tail = 0, sPointer = 0, nI = 0, nR = 0;

      function resetDots() {
        dotState.fill(0);
        head = 0; tail = 0; sPointer = 10; nI = 10; nR = 0;
        for (let k = 0; k < 10; k++) { dotState[k] = 1; fifo[tail++] = k; }
      }

      function updateDots() {
        const wantI = clamp(Math.round(state.I), 0, N);
        const wantR = clamp(Math.round(state.R), 0, N - wantI);
        while ((nR < wantR || nI > wantI) && head < tail) {
          const idx = fifo[head++];
          if (dotState[idx] === 1) { dotState[idx] = 2; nR++; nI--; }
        }
        while (nI < wantI && sPointer < N) {
          const idx = sPointer++;
          if (dotState[idx] === 0) { dotState[idx] = 1; fifo[tail++] = idx; nI++; }
        }
      }

      function renderDots() {
        ctx.clearRect(0, 0, W, H);
        const spS = SPR.s, spI = SPR.i, spR = SPR.r;
        const hS = 4.5, hI = 14, hR = 6.5;
        for (let i = 0; i < N; i++) {
          const st = dotState[i];
          if (st === 0) ctx.drawImage(spS, posX[i] - hS, posY[i] - hS);
          else if (st === 1) ctx.drawImage(spI, posX[i] - hI, posY[i] - hI);
          else ctx.drawImage(spR, posX[i] - hR, posY[i] - hR);
        }
      }

      /* ---------------- ODE stepping ---------------- */
      function deriv(Sv, Iv, Rv) {
        const n = Sv + Iv + Rv;
        const newSpread = state.beta * Sv * Iv / n;
        return [-newSpread, newSpread - state.gamma * Iv, state.gamma * Iv];
      }
      function rk4(Sv, Iv, Rv, h) {
        const k1 = deriv(Sv, Iv, Rv);
        const k2 = deriv(Sv + 0.5 * h * k1[0], Iv + 0.5 * h * k1[1], Rv + 0.5 * h * k1[2]);
        const k3 = deriv(Sv + 0.5 * h * k2[0], Iv + 0.5 * h * k2[1], Rv + 0.5 * h * k2[2]);
        const k4 = deriv(Sv + h * k3[0], Iv + h * k3[1], Rv + h * k3[2]);
        return [
          Sv + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
          Iv + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
          Rv + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])
        ];
      }
      /* project remaining days from a given state with current dials (for live predictions) */
      function project(Sv, Iv, Rv, beta, gamma, fromDay) {
        let day = fromDay, peakI = Iv;
        const d = (s, i, r) => {
          const n = s + i + r, ns = beta * s * i / n;
          return [-ns, ns - gamma * i, gamma * i];
        };
        const step = (s, i, r, h) => {
          const k1 = d(s, i, r);
          const k2 = d(s + 0.5 * h * k1[0], i + 0.5 * h * k1[1], r + 0.5 * h * k1[2]);
          const k3 = d(s + 0.5 * h * k2[0], i + 0.5 * h * k2[1], r + 0.5 * h * k2[2]);
          const k4 = d(s + h * k3[0], i + h * k3[1], r + h * k3[2]);
          return [s + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), i + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]), r + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])];
        };
        while (day < DAYS - 1e-9) {
          const h = Math.min(0.02, DAYS - day);
          [Sv, Iv, Rv] = step(Sv, Iv, Rv, h);
          day += h;
          if (Iv > peakI) peakI = Iv;
        }
        return { finalR: Rv, peakI, finalI: Iv };
      }

      /* ---------------- chart ---------------- */
      const CL = 46, CR = 14, CT = 14, CB = 26, CW = 720 - CL - CR, CH = 230 - CT - CB;
      const cx = (day) => CL + (clamp(day, 0, DAYS) / DAYS) * CW;
      const cy = (v) => CT + (1 - clamp(v, 0, N) / N) * CH;
      let lastChart = 0;

      function drawChart(force) {
        const now = performance.now();
        if (!force && now - lastChart < 90) return;
        lastChart = now;
        const t = state.t, hs = state.hS, hi = state.hI, hr = state.hR;
        let grid = '';
        [0, 2500, 5000, 7500, 10000].forEach((v) => {
          const y = cy(v).toFixed(1);
          grid += `<line x1="${CL}" y1="${y}" x2="${CL + CW}" y2="${y}" stroke="rgba(255,246,228,${v === 0 ? '.32' : '.09'})" stroke-width="${v === 0 ? 2 : 1.2}" stroke-dasharray="${v === 0 ? '' : '3 7'}"/>`;
          grid += `<text x="${CL - 9}" y="${(cy(v) + 3.4).toFixed(1)}" text-anchor="end" font-family="Space Mono, monospace" font-size="9" fill="rgba(255,246,228,.44)">${v === 0 ? '0' : (v === 10000 ? '10k' : (v / 1000) + 'k')}</text>`;
        });
        for (let d = 0; d <= 60; d += 10) {
          const x = cx(d).toFixed(1);
          grid += `<line x1="${x}" y1="${CT}" x2="${x}" y2="${cy(0).toFixed(1)}" stroke="rgba(255,246,228,.06)" stroke-width="1.2"/>`;
          grid += `<text x="${x}" y="${(230 - 8)}" text-anchor="middle" font-family="Space Mono, monospace" font-size="9" fill="rgba(255,246,228,.44)">${d === 60 ? '60 d' : d}</text>`;
        }
        const n = t.length;
        const step = Math.max(1, Math.ceil(n / 180));
        let pS = '', pI = '', pR = '';
        for (let k = 0; k < n; k += step) {
          const x = cx(t[k]).toFixed(1);
          pS += (pS ? ' L ' : 'M ') + x + ' ' + cy(hs[k]).toFixed(1);
          pI += (pI ? ' L ' : 'M ') + x + ' ' + cy(hi[k]).toFixed(1);
          pR += (pR ? ' L ' : 'M ') + x + ' ' + cy(hr[k]).toFixed(1);
        }
        const last = n - 1;
        if (last > 0) {
          const lx = cx(t[last]).toFixed(1);
          pS += ' L ' + lx + ' ' + cy(hs[last]).toFixed(1);
          pI += ' L ' + lx + ' ' + cy(hi[last]).toFixed(1);
          pR += ' L ' + lx + ' ' + cy(hr[last]).toFixed(1);
        }
        const area = last > 0 ? pI + ` L ${cx(t[last]).toFixed(1)} ${cy(0).toFixed(1)} L ${cx(t[0]).toFixed(1)} ${cy(0).toFixed(1)} Z` : '';
        let dots = '';
        if (last > 0) {
          const lx = cx(t[last]).toFixed(1);
          dots = `
            <circle cx="${lx}" cy="${cy(hs[last]).toFixed(1)}" r="4" fill="#9FB6FF" stroke="#0E2029" stroke-width="2"/>
            <circle cx="${lx}" cy="${cy(hr[last]).toFixed(1)}" r="4" fill="#7FE3C0" stroke="#0E2029" stroke-width="2"/>
            <circle cx="${lx}" cy="${cy(hi[last]).toFixed(1)}" r="4.6" fill="#FF7A52" stroke="#0E2029" stroke-width="2"/>`;
        }
        const empty = last === 0 ? `<text x="${CL + CW / 2}" y="${CT + CH / 2 - 4}" text-anchor="middle" font-family="Space Mono, monospace" font-size="10" letter-spacing="1.5" fill="rgba(255,246,228,.32)">CURVES APPEAR WHEN THE RUN STARTS</text>` : '';
        el.chart.innerHTML = `
          <defs>
            <linearGradient id="labArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#FF7A52" stop-opacity=".3"/>
              <stop offset="100%" stop-color="#FF7A52" stop-opacity="0"/>
            </linearGradient>
          </defs>
          ${grid}
          ${area ? `<path d="${area}" fill="url(#labArea)"/>` : ''}
          ${empty}
          <path d="${pS}" fill="none" stroke="#9FB6FF" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
          <path d="${pR}" fill="none" stroke="#7FE3C0" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
          <path d="${pI}" fill="none" stroke="#FF7A52" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>
          ${dots}`;
        drawHoverOverlay();
      }

      /* ---------------- chart hover / scrub readout ---------------- */
      const chartWrap = el.chart.closest('.live-chart-wrap');
      let liveRegion = null;
      if (chartWrap) {
        liveRegion = document.createElement('span');
        liveRegion.className = 'sr-only';
        liveRegion.id = 'labChartLive';
        liveRegion.setAttribute('aria-live', 'polite');
        chartWrap.appendChild(liveRegion);
      }
      let hoverDay = null;
      let chartPressing = false;

      function maxSampleDay() {
        const t = state.t;
        return t.length ? t[t.length - 1] : 0;
      }

      function sampleHistory(day) {
        const t = state.t, hs = state.hS, iv = state.hI, rv = state.hR;
        const n = t.length;
        if (n === 0) return { day: 0, S: S0, I: I0, R: 0 };
        const d = clamp(day, 0, t[n - 1]);
        let a = 0, b = n - 1;
        while (b - a > 1) {
          const mid = (a + b) >> 1;
          if (t[mid] <= d) a = mid; else b = mid;
        }
        const span = t[b] - t[a];
        const f = span > 1e-9 ? (d - t[a]) / span : 0;
        return {
          day: d,
          S: hs[a] + (hs[b] - hs[a]) * f,
          I: iv[a] + (iv[b] - iv[a]) * f,
          R: rv[a] + (rv[b] - rv[a]) * f
        };
      }

      function drawHoverOverlay() {
        const prev = $('#labHover', el.chart);
        if (prev) prev.remove();
        if (hoverDay == null || state.t.length < 2) return;
        const d = sampleHistory(hoverDay);
        const x = cx(d.day);
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('id', 'labHover');
        g.setAttribute('pointer-events', 'none');
        g.innerHTML = `
          <line x1="${x.toFixed(1)}" y1="${CT}" x2="${x.toFixed(1)}" y2="${cy(0).toFixed(1)}" stroke="rgba(255,246,228,.55)" stroke-width="1.4" stroke-dasharray="4 4"/>
          <circle cx="${x.toFixed(1)}" cy="${cy(d.S).toFixed(1)}" r="4.4" fill="#9FB6FF" stroke="#0E2029" stroke-width="2"/>
          <circle cx="${x.toFixed(1)}" cy="${cy(d.R).toFixed(1)}" r="4.2" fill="#7FE3C0" stroke="#0E2029" stroke-width="2"/>
          <circle cx="${x.toFixed(1)}" cy="${cy(d.I).toFixed(1)}" r="5" fill="#FF7A52" stroke="#0E2029" stroke-width="2.2"/>`;
        el.chart.appendChild(g);
      }

      function hideHover() {
        hoverDay = null;
        if (el.tip) el.tip.hidden = true;
        if (el.chart) {
          const prev = $('#labHover', el.chart);
          if (prev) prev.remove();
        }
      }

      function showHover(day, announce) {
        if (!el.tip || state.t.length < 2) { hideHover(); return; }
        const maxDay = maxSampleDay();
        hoverDay = clamp(Number(day) || 0, 0, maxDay);
        const d = sampleHistory(hoverDay);
        el.tipDay.textContent = `DAY ${d.day.toFixed(1)}`;
        el.tipS.textContent = fmt(d.S);
        el.tipI.textContent = fmt(d.I);
        el.tipR.textContent = fmt(d.R);
        el.tip.hidden = false;
        drawHoverOverlay();
        if (chartWrap) {
          const svgRect = el.chart.getBoundingClientRect();
          const wrapRect = chartWrap.getBoundingClientRect();
          const xFrac = cx(hoverDay) / 720;
          let left = (svgRect.left - wrapRect.left) + xFrac * svgRect.width;
          const half = el.tip.offsetWidth / 2;
          left = clamp(left, half + 8, Math.max(half + 8, wrapRect.width - half - 8));
          el.tip.style.left = left.toFixed(1) + 'px';
        }
        if (announce && liveRegion) {
          liveRegion.textContent = `Day ${d.day.toFixed(1)}: ${fmt(d.S)} ignorant, ${fmt(d.I)} spreaders, ${fmt(d.R)} stiflers.`;
        }
      }

      const dayFromClientX = (clientX) => {
        const rect = el.chart.getBoundingClientRect();
        const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * 720;
        return ((sx - CL) / CW) * DAYS;
      };

      el.chart.addEventListener('pointerdown', (e) => {
        chartPressing = true;
        if (el.chart.setPointerCapture) {
          try { el.chart.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
        }
        showHover(dayFromClientX(e.clientX), true);
      });
      el.chart.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse' && !chartPressing) return;
        showHover(dayFromClientX(e.clientX), false);
      });
      el.chart.addEventListener('pointerleave', () => { if (!chartPressing) hideHover(); });
      el.chart.addEventListener('pointerup', (e) => {
        chartPressing = false;
        if (e.pointerType !== 'mouse') hideHover();
        else showHover(dayFromClientX(e.clientX), true);
      });
      el.chart.addEventListener('pointercancel', () => { chartPressing = false; hideHover(); });
      el.chart.addEventListener('focus', () => {
        if (hoverDay == null) showHover(maxSampleDay(), true);
      });
      el.chart.addEventListener('blur', () => { if (!chartPressing) hideHover(); });
      el.chart.addEventListener('keydown', (e) => {
        const maxDay = maxSampleDay();
        const step = e.shiftKey ? 5 : 1;
        let next = null;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = (hoverDay == null ? maxDay : hoverDay) - step;
        else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = (hoverDay == null ? maxDay : hoverDay) + step;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = maxDay;
        else if (e.key === 'Escape') { hideHover(); return; }
        else return;
        e.preventDefault();
        if (state.t.length < 2) return;
        showHover(next, true);
      });

      /* ---------------- UI helpers ---------------- */
      const padDay = (d) => d.toFixed(1).padStart(4, '0');

      function updateBadge(label, outcome) {
        el.outcome.textContent = label;
        el.outcome.dataset.outcome = outcome;
        el.outcome.classList.remove('is-pop');
        void el.outcome.offsetWidth;
        el.outcome.classList.add('is-pop');
      }

      function updateReadout() {
        el.s.textContent = fmt(Math.round(state.S));
        el.i.textContent = fmt(Math.round(state.I));
        el.r.textContent = fmt(Math.round(state.R));
        el.spct.textContent = (100 * state.S / N).toFixed(1) + '% of minds';
        el.ipct.textContent = (100 * state.I / N).toFixed(1) + '% of minds';
        el.rpct.textContent = (100 * state.R / N).toFixed(1) + '% reached';
        el.day.textContent = padDay(state.day);
      }

      function r0Now() { return state.beta / state.gamma; }

      function updateR0UI() {
        const r0 = r0Now();
        el.r0.textContent = r0.toFixed(2);
        const zone = r0 > 1.05 ? 'viral' : r0 < 0.95 ? 'fizzle' : 'edge';
        el.r0Flag.dataset.zone = zone;
        el.r0Flag.textContent = zone === 'fizzle' ? 'Fizzles out' : zone === 'edge' ? 'Knife-edge' : 'Goes viral';
      }

      function setRangeFill(input, pct) {
        input.style.setProperty('--fill', clamp(pct, 0, 100).toFixed(1) + '%');
      }

      function updateDialUI() {
        el.betaRange.value = state.beta.toFixed(2);
        el.gammaRange.value = state.gamma.toFixed(2);
        el.betaVal.textContent = state.beta.toFixed(2);
        el.gammaVal.textContent = state.gamma.toFixed(2);
        setRangeFill(el.betaRange, (state.beta - 0.05) / (1 - 0.05) * 100);
        setRangeFill(el.gammaRange, (state.gamma - 0.05) / (0.8 - 0.05) * 100);
        el.presets.forEach((p) => {
          const on = Math.abs(Number(p.dataset.beta) - state.beta) < 0.001 && Math.abs(Number(p.dataset.gamma) - state.gamma) < 0.001;
          p.classList.toggle('is-active', on);
        });
        updateR0UI();
      }

      function syncFactCheckUI() {
        if (state.factChecked) {
          el.factcheck.disabled = true;
          el.factcheck.classList.add('is-used');
          fcTextB.textContent = 'Fact-check deployed';
          fcTextSmall.textContent = `γ raised to ${state.gamma.toFixed(2)} on day ${(state.factCheckDay || 0).toFixed(1)}`;
        } else {
          const maxed = state.gamma >= 0.795;
          el.factcheck.disabled = maxed;
          el.factcheck.classList.remove('is-used');
          fcTextB.textContent = 'Drop a fact-check';
          fcTextSmall.textContent = maxed ? 'γ is already at 0.80 — the crowd has no attention span left' : 'Raises γ by 0.40 mid-run — timing matters';
        }
      }

      function setRunButton(mode) {
        if (mode === 'running') { el.runIcon.textContent = '❚❚'; el.runLabel.textContent = 'Pause'; }
        else if (mode === 'paused') { el.runIcon.textContent = '▶'; el.runLabel.textContent = 'Resume'; }
        else if (mode === 'done') { el.runIcon.textContent = '↻'; el.runLabel.textContent = 'Run again'; }
        else { el.runIcon.textContent = '▶'; el.runLabel.textContent = 'Run'; }
      }

      function setStatus(text, live) {
        el.status.textContent = text;
        el.liveDot.classList.toggle('is-live', !!live);
      }

      /* ---------------- host lines ---------------- */
      function introLine(r0) {
        const v = r0.toFixed(2);
        if (r0 >= 6) return { pose: 'panic', text: `R₀ = ${v}?! That's not a rumour, that's a wildfire. Ten seeds against ten thousand minds — hold on to your megaphone!` };
        if (r0 >= 3) return { pose: 'shout', text: `R₀ = ${v}. Every spreader creates about ${v} new ones before losing interest. This one is going to travel.` };
        if (r0 > 1.05) return { pose: 'point', text: `R₀ = ${v} — above 1, so the rumour grows. Let's see how big the wave gets.` };
        if (r0 >= 0.95) return { pose: 'think', text: `R₀ = ${v}, right on the tipping point. One spreader just about replaces themselves — this could go either way.` };
        return { pose: 'chill', text: `R₀ = ${v}. Below 1, every spreader fizzles out before replacing themselves. This rumour dies with the ten seeds.` };
      }
      let sayTimer = 0;
      function talk(line, delay, instant) {
        if (!line) return;
        if (line.pose) el.guide.dataset.pose = line.pose;
        clearTimeout(sayTimer);
        if (instant) window.Guide.say(el.bubble, line.text, { instant: true });
        else sayTimer = setTimeout(() => window.Guide.say(el.bubble, line.text), delay || 0);
      }

      /* ---------------- simulation control ---------------- */
      let raf = 0, lastTime = 0;

      function resetSim(opts) {
        opts = opts || {};
        cancelAnimationFrame(raf); raf = 0;
        state.running = false; state.finished = false; state.started = false;
        state.day = 0; state.S = S0; state.I = I0; state.R = 0;
        state.peakI = I0; state.peakDay = 0;
        state.factChecked = false; state.factCheckDay = null;
        state.sampleIdx = 0; state.t = [0]; state.hS = [S0]; state.hI = [I0]; state.hR = [0];
        hideHover();
        resetDots();
        el.treatment.hidden = true;
        el.prompt.classList.remove('is-hidden');
        updateBadge('Awaiting signal', 'ready');
        setStatus('READY', false);
        setRunButton('idle');
        updateDialUI();
        syncFactCheckUI();
        updateReadout();
        drawChart(true);
        renderDots();
        if (opts.guidePose) el.guide.dataset.pose = opts.guidePose;
        if (opts.line) talk(opts.line, 0, !!opts.instant);
        if (opts.start) startSim(true);
      }

      function recordSample(day) {
        const cap = DAYS + 1e-9;
        while (state.sampleIdx < 600 && (state.sampleIdx + 1) * 0.1 <= day + 1e-9) {
          const tSample = Math.min(DAYS, (state.sampleIdx + 1) * 0.1);
          state.sampleIdx++;
          if (state.t[state.t.length - 1] < tSample - 1e-9) {
            state.t.push(tSample); state.hS.push(state.S); state.hI.push(state.I); state.hR.push(state.R);
          }
        }
      }

      function advance(days) {
        const target = Math.min(DAYS, state.day + days);
        while (state.day < target - 1e-10) {
          const h = Math.min(0.01, target - state.day);
          const next = rk4(state.S, state.I, state.R, h);
          state.S = next[0]; state.I = next[1]; state.R = next[2];
          state.day += h;
          if (state.I > state.peakI) { state.peakI = state.I; state.peakDay = state.day; }
          recordSample(state.day);
        }
        if (state.day >= DAYS - 1e-7) {
          state.day = DAYS;
          const lastT = state.t[state.t.length - 1];
          if (lastT < DAYS - 1e-9) { state.t.push(DAYS); state.hS.push(state.S); state.hI.push(state.I); state.hR.push(state.R); }
          finishRun();
          return true;
        }
        return false;
      }

      function frame(now) {
        raf = 0;
        if (!state.running) return;
        const dt = lastTime ? Math.min(0.06, (now - lastTime) / 1000) : 0.016;
        lastTime = now;
        const done = advance(dt * 1.5 * state.speed);
        if (done) return;
        updateDots();
        renderDots();
        updateReadout();
        drawChart(false);
        raf = requestAnimationFrame(frame);
      }

      function finishRun() {
        cancelAnimationFrame(raf); raf = 0;
        state.running = false; state.finished = true; state.started = true;
        updateDots();
        renderDots();
        updateReadout();
        drawChart(true);
        setStatus('COMPLETE', false);
        setRunButton('done');

        const pct = 100 * state.R / N;
        const outcome = S.outcomeKey(state.peakI, state.R);
        const label = S.outcomeLabel(outcome);
        updateBadge(label, outcome);
        const r0 = r0Now();
        const people = fmt(Math.round(state.R));
        let line;
        if (outcome === 'major') {
          if (state.factChecked) {
            line = { pose: 'shield', text: `The fact-check hit on day ${(state.factCheckDay || 0).toFixed(1)}, but ${pct.toFixed(1)}% still heard it — ${people} people. Slowing a runaway rumour isn't the same as stopping it.` };
          } else {
            line = { pose: 'cheer', text: `That's a wrap! ${pct.toFixed(1)}% of the crowd heard it — ${people} minds. R₀ = ${r0.toFixed(2)} delivers.` };
          }
        } else if (outcome === 'dies') {
          if (state.factChecked) {
            line = { pose: 'shield', text: `The fact-check did its job: R₀ fell to ${r0.toFixed(2)}, the chain broke, and only ${people} people ever heard it.` };
          } else {
            line = { pose: 'chill', text: `R₀ = ${r0.toFixed(2)} is below 1 — every spreader fizzles out. Only ${people} people ever heard it (${pct.toFixed(1)}% of the crowd).` };
          }
        } else {
          line = { pose: 'think', text: `Hmm — ${pct.toFixed(1)}% heard it by day 60 (${people} people) and then it stalled. R₀ = ${r0.toFixed(2)} is above 1, so it would keep creeping after day 60.` };
        }
        talk(line, 180);
      }

      function startSim(fresh) {
        if (state.running) return;
        if (state.finished) { resetSim({ start: true }); return; }
        if (reduceMotion) {
          el.prompt.classList.add('is-hidden');
          state.started = true;
          setRunButton('running');
          setStatus('LIVE', true);
          updateBadge('Spreading…', 'live');
          advance(DAYS);
          return;
        }
        el.prompt.classList.add('is-hidden');
        state.running = true; state.started = true;
        lastTime = 0;
        setRunButton('running');
        setStatus('LIVE', true);
        updateBadge('Spreading…', 'live');
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
        if (fresh) {
          const r0 = r0Now();
          if (!el.bubble.classList.contains('is-speaking')) { /* keep any intro line the caller just set */ }
        }
      }

      function pauseSim() {
        if (!state.running) return;
        cancelAnimationFrame(raf); raf = 0;
        state.running = false; lastTime = 0;
        setRunButton(state.started ? 'paused' : 'idle');
        setStatus('PAUSED', false);
        updateBadge('Paused', 'ready');
        talk({ pose: el.guide.dataset.pose, text: 'Paused. Take a breath — the rumour will wait. For now.' }, 0);
      }

      /* ---------------- fact-check intervention ---------------- */
      function dropFactCheck() {
        if (state.finished) {
          talk({ pose: 'point', text: 'That run is over! Hit Reset, start a fresh outbreak, then drop the fact-check while it is still climbing.' });
          return;
        }
        if (!state.running) {
          talk({ pose: 'point', text: 'Start the outbreak first — a fact-check needs a live rumour to chase. Then press me mid-run.' });
          return;
        }
        const oldGamma = state.gamma;
        const newGamma = r2(Math.min(0.8, oldGamma + 0.4));
        if (newGamma === oldGamma) {
          talk({ pose: 'chill', text: 'γ is already maxed at 0.80 — you cannot fact-check a rumour faster than people are already forgetting it.' });
          return;
        }
        state.gamma = newGamma;
        state.factChecked = true;
        state.factCheckDay = state.day;
        el.treatment.hidden = false;
        el.treatmentText.textContent = `γ ${oldGamma.toFixed(2)} → ${newGamma.toFixed(2)} on day ${state.day.toFixed(1)}`;
        updateDialUI();
        syncFactCheckUI();

        const proj = project(state.S, state.I, state.R, state.beta, state.gamma, state.day);
        const newR0 = state.beta / state.gamma;
        const dayTxt = state.day.toFixed(1);
        const projPct = 100 * proj.finalR / N;
        let line;
        if (projPct >= 50) {
          line = { pose: 'point', text: `Fact-check on day ${dayTxt}: R₀ drops to ${newR0.toFixed(2)}, but ${fmt(state.I)} people are already sharing. Too late to stop it — ${projPct.toFixed(0)}% still end up hearing it.` };
        } else {
          line = { pose: 'shield', text: `Fact-check on day ${dayTxt}: γ jumps to ${newGamma.toFixed(2)}, so R₀ falls to ${newR0.toFixed(2)}. That starves the outbreak — it should stall near ${projPct.toFixed(0)}% of the crowd.` };
        }
        talk(line, 0);
      }

      /* ---------------- scripted / programmatic jumps ---------------- */
      function jumpToDay(rawTarget, opts) {
        opts = opts || {};
        const target = clamp(Number(rawTarget) || 0, 0, DAYS);
        cancelAnimationFrame(raf); raf = 0;
        state.running = false; state.finished = false; state.started = target > 0;
        state.day = 0; state.S = S0; state.I = I0; state.R = 0;
        state.peakI = I0; state.peakDay = 0;
        state.factChecked = false; state.factCheckDay = null;
        state.sampleIdx = 0; state.t = [0]; state.hS = [S0]; state.hI = [I0]; state.hR = [0];
        resetDots();
        hideHover();
        el.treatment.hidden = true;
        el.prompt.classList.add('is-hidden');

        let fcDone = false;
        const applyFc = () => {
          if (fcDone) return;
          fcDone = true;
          const oldGamma = state.gamma;
          const newGamma = r2(Math.min(0.8, oldGamma + 0.4));
          if (newGamma === oldGamma) return;
          state.gamma = newGamma;
          state.factChecked = true;
          state.factCheckDay = state.day;
          el.treatment.hidden = false;
          el.treatmentText.textContent = `γ ${oldGamma.toFixed(2)} → ${newGamma.toFixed(2)} on day ${state.day.toFixed(1)}`;
        };

        const fcAt = opts.factCheckAt == null ? null : clamp(Number(opts.factCheckAt), 0, target);
        if (fcAt != null && fcAt <= 1e-9) applyFc();
        while (state.day < target - 1e-10) {
          if (fcAt != null && !fcDone && state.day >= fcAt - 1e-9) applyFc();
          const h = Math.min(0.01, target - state.day);
          const next = rk4(state.S, state.I, state.R, h);
          state.S = next[0]; state.I = next[1]; state.R = next[2];
          state.day += h;
          if (state.I > state.peakI) { state.peakI = state.I; state.peakDay = state.day; }
          recordSample(state.day);
        }
        state.day = target;
        if (fcAt != null && !fcDone && target >= fcAt - 1e-9) applyFc();

        updateDialUI();
        syncFactCheckUI();
        if (target >= DAYS - 1e-7) {
          state.day = DAYS;
          const lastT = state.t[state.t.length - 1];
          if (lastT < DAYS - 1e-9) { state.t.push(DAYS); state.hS.push(state.S); state.hI.push(state.I); state.hR.push(state.R); }
          finishRun();
          return;
        }
        if (target > 0) {
          updateBadge('Spreading…', 'live');
          setStatus('LIVE', true);
          setRunButton('running');
        } else {
          updateBadge('Awaiting signal', 'ready');
          setStatus('READY', false);
          setRunButton('idle');
          el.prompt.classList.remove('is-hidden');
        }
        updateDots();
        renderDots();
        updateReadout();
        drawChart(true);
        if (opts.line) talk(opts.line, 0, !!opts.instant);
      }

      const PRESET_LINES = {
        baseline: { pose: 'point', text: 'Back to the baseline: β = 0.40, γ = 0.10, so R₀ = 4.00. Ten seeds, sixty days — let\'s see the wave.' },
        fakenews: { pose: 'panic', text: 'Fake news mode: β doubled to 0.80. R₀ = 8.00! This one is going to hit like a freight train.' },
        factcheck: { pose: 'shield', text: 'Fact-check preset: γ raised to 0.50, so R₀ = 0.80. The counter-rumour machine starves it before it spreads.' },
        dieout: { pose: 'chill', text: 'Tiny spread, short attention: β = 0.10, γ = 0.20, R₀ = 0.50. Watch this one fizzle out.' },
        viral: { pose: 'shout', text: 'Same model, different ratio: β = 0.30, γ = 0.10, R₀ = 3.00. Slower than baseline, but it still goes viral.' }
      };

      /* ---------------- public programmatic API (used by guided story) ---------------- */
      window.Lab.api = {
        setDials(beta, gamma, opts) {
          opts = opts || {};
          if (beta != null) state.beta = r2(clamp(Number(beta), 0.05, 1));
          if (gamma != null) state.gamma = r2(clamp(Number(gamma), 0.05, 0.8));
          updateDialUI();
          const line = opts.line || introLine(r0Now());
          resetSim({
            start: opts.start !== false,
            line,
            guidePose: opts.pose || line.pose,
            instant: !!opts.instant
          });
        },
        setPreset(id, opts) {
          opts = opts || {};
          const btn = el.presets.find((p) => p.dataset.preset === id);
          if (!btn) return;
          state.beta = r2(Number(btn.dataset.beta));
          state.gamma = r2(Number(btn.dataset.gamma));
          updateDialUI();
          const line = opts.line || PRESET_LINES[id] || introLine(r0Now());
          resetSim({
            start: opts.start !== false,
            line,
            guidePose: opts.pose || line.pose,
            instant: !!opts.instant
          });
        },
        setSpeed(n) {
          const sp = Number(n);
          if (!sp) return;
          state.speed = sp;
          el.speedBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.speed) === sp));
        },
        run() {
          if (state.running) return;
          if (state.finished) {
            const line = introLine(r0Now());
            resetSim({ start: true, line, guidePose: line.pose, instant: true });
            return;
          }
          if (!state.started) {
            const line = introLine(r0Now());
            el.guide.dataset.pose = line.pose;
            window.Guide.say(el.bubble, line.text, { instant: true });
            startSim(true);
            return;
          }
          startSim(false);
        },
        pause() { pauseSim(); },
        reset() {
          const line = { pose: 'idle', text: 'Fresh crowd, ten new seeds, day zero. Ready when you are.' };
          resetSim({ line, guidePose: 'idle', instant: false });
        },
        dropFactCheck() { dropFactCheck(); },
        jumpTo(day, opts) { jumpToDay(day, opts); },
        getState() {
          return {
            beta: state.beta, gamma: state.gamma, speed: state.speed,
            running: state.running, finished: state.finished, started: state.started,
            day: state.day, S: state.S, I: state.I, R: state.R,
            peakI: state.peakI, peakDay: state.peakDay,
            factChecked: state.factChecked, factCheckDay: state.factCheckDay,
            r0: r0Now()
          };
        }
      };

      /* ---------------- wiring ---------------- */
      function applyDials(fresh) {
        updateDialUI();
        const line = introLine(r0Now());
        resetSim({ start: true, line: line, guidePose: line.pose });
      }

      el.betaRange.addEventListener('input', () => {
        state.beta = r2(Number(el.betaRange.value));
        applyDials();
      });
      el.gammaRange.addEventListener('input', () => {
        state.gamma = r2(Number(el.gammaRange.value));
        applyDials();
      });
      el.presets.forEach((btn) => {
        btn.addEventListener('click', () => {
          state.beta = r2(Number(btn.dataset.beta));
          state.gamma = r2(Number(btn.dataset.gamma));
          const line = introLine(r0Now());
          const line2 = PRESET_LINES[btn.dataset.preset] || line;
          resetSim({ start: true, line: line2, guidePose: line2.pose });
        });
      });

      el.run.addEventListener('click', () => {
        if (state.running) { pauseSim(); return; }
        if (state.finished) {
          const line = introLine(r0Now());
          resetSim({ start: true, line: line, guidePose: line.pose });
          return;
        }
        if (state.started && state.day > 0) {
          talk({ pose: el.guide.dataset.pose, text: 'And we\'re back! Let\'s see if it still has legs.' }, 0);
          startSim(false);
          return;
        }
        const line = introLine(r0Now());
        el.guide.dataset.pose = line.pose;
        window.Guide.say(el.bubble, line.text);
        startSim(true);
      });

      el.reset.addEventListener('click', () => {
        const line = { pose: 'idle', text: 'Fresh crowd, ten new seeds, day zero. Ready when you are.' };
        resetSim({ line: line, guidePose: 'idle', instant: false });
      });

      el.speedBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          state.speed = Number(btn.dataset.speed) || 2;
          el.speedBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        });
      });

      el.factcheck.addEventListener('click', dropFactCheck);

      /* keyboard shortcuts on the arena: space toggles run when canvas focused? keep buttons accessible */
      /* ---------------- boot ---------------- */
      resetSim({ guidePose: 'idle' });
      const bootLine = {
        pose: 'idle',
        text: 'R₀ = 4.00 on the dials: ten seeds, ten thousand minds. Hit Run — or drag a dial — and I\'ll call it like I see it.'
      };
      window.Guide.say(el.bubble, bootLine.text, { instant: true });
    }
  };
})();
