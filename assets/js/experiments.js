/* ==========================================================================
   THE SPREAD — experiments: the R0 tipping-point dial + SPREAD-TV channel guide
   Depends on: window.SpreadSim (sim.js), window.Guide (guide.js)
   ========================================================================== */
(function () {
  'use strict';

  const S = window.SpreadSim;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const round = (v, places) => Number(v.toFixed(places == null ? 2 : places));
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* public programmatic controls, populated by the two initialisers below */
  const api = {};

  /* ======================================================================
     PART 1 — THE TIPPING POINT (R0 dial + threshold curve)
     ====================================================================== */
  const R0_MIN = 0.2, R0_MAX = 5, R0_STEP = 0.05, R0_SPAN = R0_MAX - R0_MIN;
  const r0ToAngle = (r0) => -135 + ((r0 - R0_MIN) / R0_SPAN) * 270;
  const polar = (cx, cy, r, deg) => {
    const rad = deg * Math.PI / 180;
    return [cx + r * Math.sin(rad), cy - r * Math.cos(rad)];
  };
  const arcPath = (cx, cy, r, a0, a1) => {
    const [x0, y0] = polar(cx, cy, r, a0);
    const [x1, y1] = polar(cx, cy, r, a1);
    const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
    return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };

  function initThreshold() {
    const range = $('#r0Range');
    const bubble = $('#thresholdBubble');
    const guide = $('#guideThreshold');
    if (!range || !bubble || !guide) return;

    const dialSvg = $('#r0DialSvg');
    const chartWrap = $('#thresholdChartWrap');
    const chartSvg = $('#thresholdChart');
    const valEl = $('#thresholdValue');
    const verdictEl = $('#thresholdVerdict');
    const reachEl = $('#thresholdReach');
    const reachSub = reachEl.parentElement.querySelector('small');
    const peakEl = $('#thresholdPeak');
    const peakSub = $('#thresholdPeakSub');
    const rangeVal = $('#r0RangeVal');
    const chips = $$('.threshold-chips button');
    const peakCache = new Map();

    /* ---------- build dial ---------- */
    const CX = 160, CY = 160, TRACK_R = 122, A_ONE = r0ToAngle(1);
    const subLen = TRACK_R * ((A_ONE - r0ToAngle(R0_MIN)) * Math.PI / 180);
    const supLen = TRACK_R * ((r0ToAngle(R0_MAX) - A_ONE) * Math.PI / 180);
    let ticks = '';
    for (let v = 0.5; v <= 4.51; v += 0.5) {
      const a = r0ToAngle(v);
      const [x0, y0] = polar(CX, CY, TRACK_R + 12, a);
      const [x1, y1] = polar(CX, CY, TRACK_R + 18, a);
      ticks += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="rgba(16,24,32,.4)" stroke-width="2" stroke-linecap="round"/>`;
    }
    let labels = '';
    [0.5, 1, 2, 3, 4, 5].forEach((v) => {
      const a = r0ToAngle(v);
      const [x, y] = polar(CX, CY, TRACK_R + 34, a);
      const isOne = v === 1;
      labels += `<text class="dial-tick-label${isOne ? ' dial-tick-1' : ''}" x="${x.toFixed(1)}" y="${(y + 3.2).toFixed(1)}" text-anchor="middle">${isOne ? '1' : v.toFixed(1)}</text>`;
    });
    dialSvg.innerHTML = `
      <path d="${arcPath(CX, CY, TRACK_R, r0ToAngle(R0_MIN), A_ONE)}" fill="none" stroke="#D5EFE4" stroke-width="16" stroke-linecap="round"/>
      <path d="${arcPath(CX, CY, TRACK_R, A_ONE, r0ToAngle(R0_MAX))}" fill="none" stroke="#FFDCCB" stroke-width="16" stroke-linecap="round"/>
      <path id="dialSubFill" d="${arcPath(CX, CY, TRACK_R, r0ToAngle(R0_MIN), A_ONE)}" fill="none" stroke="#1FA37E" stroke-width="16" stroke-linecap="round" stroke-dasharray="${subLen.toFixed(2)}" stroke-dashoffset="${subLen.toFixed(2)}" style="transition:stroke-dashoffset .12s linear"/>
      <path id="dialSupFill" d="${arcPath(CX, CY, TRACK_R, A_ONE, r0ToAngle(R0_MAX))}" fill="none" stroke="#FF5A36" stroke-width="16" stroke-linecap="round" stroke-dasharray="${supLen.toFixed(2)}" stroke-dashoffset="${supLen.toFixed(2)}" style="transition:stroke-dashoffset .12s linear"/>
      ${ticks}
      ${labels}
      <g class="dial-marker" id="dialMarker">
        <circle r="14" fill="#FFD65A" stroke="#101820" stroke-width="4"/>
        <circle r="4.2" fill="#101820"/>
      </g>`;
    const subFill = $('#dialSubFill', dialSvg);
    const supFill = $('#dialSupFill', dialSvg);
    const marker = $('#dialMarker', dialSvg);

    /* ---------- build threshold curve ---------- */
    const CL = 48, CR = 18, CT = 18, CB = 36, CW = 720 - CL - CR, CH = 260 - CT - CB;
    const cx = (r0) => CL + ((r0 - R0_MIN) / R0_SPAN) * CW;
    const cy = (pct) => CT + (1 - pct / 100) * CH;
    const CURVE_N = 121;
    const curve = [];
    for (let i = 0; i < CURVE_N; i++) {
      const r0 = R0_MIN + (i / (CURVE_N - 1)) * R0_SPAN;
      curve.push([r0, S.finalSize(r0) * 100]);
    }
    let lineD = '', areaD = '';
    curve.forEach(([r0, pct], i) => {
      const X = cx(r0).toFixed(2), Y = cy(pct).toFixed(2);
      lineD += (i ? ' L ' : 'M ') + X + ' ' + Y;
    });
    areaD = lineD + ` L ${cx(R0_MAX).toFixed(2)} ${cy(0).toFixed(2)} L ${cx(R0_MIN).toFixed(2)} ${cy(0).toFixed(2)} Z`;

    let gGrid = '';
    [0, 25, 50, 75, 100].forEach((p) => {
      gGrid += `<line x1="${CL}" y1="${cy(p).toFixed(1)}" x2="${CL + CW}" y2="${cy(p).toFixed(1)}" stroke="rgba(16,24,32,${p === 0 ? '.35' : '.12'})" stroke-width="${p === 0 ? 2 : 1.5}" stroke-dasharray="${p === 0 ? '' : '3 6'}"/>`;
      gGrid += `<text x="${CL - 8}" y="${(cy(p) + 3.5).toFixed(1)}" text-anchor="end" font-family="Space Mono, monospace" font-size="9.5" font-weight="700" fill="rgba(16,24,32,.55)">${p}%</text>`;
    });
    [0.2, 1, 2, 3, 4, 5].forEach((v) => {
      gGrid += `<text x="${cx(v).toFixed(1)}" y="${CT + CH + 19}" text-anchor="middle" font-family="Space Mono, monospace" font-size="9.5" font-weight="700" fill="rgba(16,24,32,${v === 1 ? '.95' : '.55'})">${v}</text>`;
    });
    gGrid += `<text x="${CL + CW}" y="${CT + CH + 33}" text-anchor="end" font-family="Space Mono, monospace" font-size="8.5" letter-spacing="1" fill="rgba(16,24,32,.45)">R₀ →</text>`;
    const oneX = cx(1);
    const thresholdGroup = `
      <line x1="${oneX.toFixed(1)}" y1="${CT - 4}" x2="${oneX.toFixed(1)}" y2="${CT + CH}" stroke="#D93A16" stroke-width="2" stroke-dasharray="4 5"/>
      <rect x="${(oneX - 34).toFixed(1)}" y="${CT + 4}" width="68" height="20" rx="10" fill="#FF5A36" stroke="#101820" stroke-width="2"/>
      <text x="${oneX.toFixed(1)}" y="${CT + 17.5}" text-anchor="middle" font-family="Space Mono, monospace" font-size="9" font-weight="700" fill="#101820">R₀ = 1</text>
      <text x="${(CL + CW - 6).toFixed(1)}" y="${CT + 14}" text-anchor="end" font-family="Space Mono, monospace" font-size="8.5" font-weight="700" letter-spacing=".8" fill="rgba(16,24,32,.5)">FINAL REACH vs R₀</text>`;

    chartSvg.innerHTML = `
      <defs>
        <linearGradient id="thrFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FF5A36" stop-opacity=".42"/>
          <stop offset="100%" stop-color="#FF5A36" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${gGrid}
      <path d="${areaD}" fill="url(#thrFill)"/>
      ${thresholdGroup}
      <path d="${lineD}" fill="none" stroke="#101820" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
      <line id="thrMarkLine" x1="0" y1="${CT}" x2="0" y2="${CT + CH}" stroke="rgba(16,24,32,.45)" stroke-width="1.5"/>
      <circle id="thrMarkDot" r="7" fill="#FFD65A" stroke="#101820" stroke-width="3"/>
      <g id="thrMarkTag">
        <rect id="thrTagBg" width="128" height="24" rx="12" fill="#101820"/>
        <text id="thrTagText" x="64" y="16" text-anchor="middle" font-family="Space Mono, monospace" font-size="10" font-weight="700" fill="#FFD65A"></text>
      </g>`;
    const markLine = $('#thrMarkLine', chartSvg);
    const markDot = $('#thrMarkDot', chartSvg);
    const markTag = $('#thrMarkTag', chartSvg);
    const tagBg = $('#thrTagBg', chartSvg);
    const tagText = $('#thrTagText', chartSvg);

    if (chartWrap) {
      chartWrap.setAttribute('tabindex', '0');
      chartWrap.setAttribute('role', 'slider');
      chartWrap.setAttribute('aria-label', 'Threshold curve: drag or use arrow keys to change R zero');
      chartWrap.setAttribute('aria-valuemin', String(R0_MIN));
      chartWrap.setAttribute('aria-valuemax', String(R0_MAX));
    }

    /* ---------- data helpers ---------- */
    function peakFor(r0) {
      const key = r0.toFixed(2);
      if (!peakCache.has(key)) {
        const r = S.run(r0 * 0.1, 0.1, { days: 365, dt: 0.05, sampleEvery: 0.5 });
        peakCache.set(key, { peakI: r.peakI, peakDay: r.peakDay, finalR: r.finalR, outcome: r.outcome });
      }
      return peakCache.get(key);
    }

    function zoneFor(r0, reach) {
      if (r0 < 0.95) return 'fizzle';
      if (r0 <= 1.05) return 'edge';
      return reach >= 0.5 ? 'viral' : 'tip';
    }
    function verdictFor(r0, reach) {
      if (r0 < 0.95) return 'Fizzles out';
      if (r0 <= 1.05) return 'Knife-edge';
      if (reach >= 0.5) return r0 >= 3 ? 'Goes viral' : 'Major outbreak';
      return 'Tips over';
    }
    function lineFor(r0, reach, peak) {
      const r2 = r0.toFixed(2);
      if (r0 < 0.95) return { pose: 'chill', text: `R₀ = ${r2}. Below 1, each spreader creates fewer than one replacement — the chain fizzles out before it can grow.` };
      if (r0 <= 1.05) return { pose: 'think', text: `R₀ = ${r2}: the knife-edge. Every spreader just about replaces themselves, so the outbreak wobbles on a razor.` };
      if (reach < 0.3) return { pose: 'point', text: `Over the line at R₀ = ${r2}. It grows, slowly at first — about ${Math.round(reach * 100)}% of the crowd ends up hearing it.` };
      if (r0 < 3) return { pose: 'shout', text: `R₀ = ${r2}! Every spreader creates ${r2} new ones before losing interest — ${Math.round(reach * 100)}% of 10,000 hear the rumour.` };
      return { pose: 'shout', text: `R₀ = ${r2} is wildfire territory: ${Math.round(reach * 100)}% of the crowd hears it, and up to ${(peak.peakI / 100).toFixed(0)}% are sharing at once.` };
    }

    let current = 2.5;
    let sayTimer = null;

    function setR0(value, opts) {
      opts = opts || {};
      const r0 = round(clamp(Math.round(value / R0_STEP) * R0_STEP, R0_MIN, R0_MAX), 2);
      current = r0;
      const t = (r0 - R0_MIN) / R0_SPAN;
      const angle = r0ToAngle(r0);
      const reach = r0 > 1 ? S.finalSize(r0) : 0;
      const peak = peakFor(r0);
      const zone = zoneFor(r0, reach);
      const verdict = verdictFor(r0, reach);

      /* slider */
      range.value = r0.toFixed(2);
      rangeVal.textContent = r0.toFixed(2);
      const pct = (t * 100).toFixed(2) + '%';
      const onePct = ((1 - R0_MIN) / R0_SPAN * 100).toFixed(2) + '%';
      range.style.setProperty('--one-pos', onePct);
      if (r0 < 1) {
        range.style.setProperty('--sub-fill', pct);
        range.style.setProperty('--fill', onePct);
      } else {
        range.style.setProperty('--sub-fill', onePct);
        range.style.setProperty('--fill', pct);
      }
      range.setAttribute('aria-valuetext', `R zero equals ${r0.toFixed(2)}, ${verdict}`);

      /* dial */
      const subP = clamp((r0 - R0_MIN) / (1 - R0_MIN), 0, 1);
      const supP = clamp((r0 - 1) / (R0_MAX - 1), 0, 1);
      subFill.setAttribute('stroke-dashoffset', (subLen * (1 - subP)).toFixed(2));
      supFill.setAttribute('stroke-dashoffset', (supLen * (1 - supP)).toFixed(2));
      subFill.style.opacity = subP > 0.002 ? '1' : '0';
      supFill.style.opacity = supP > 0.002 ? '1' : '0';
      const [mx, my] = polar(CX, CY, TRACK_R, angle);
      marker.setAttribute('transform', `translate(${mx.toFixed(2)} ${my.toFixed(2)})`);

      /* readouts */
      valEl.textContent = r0.toFixed(2);
      verdictEl.textContent = verdict;
      verdictEl.dataset.zone = zone;
      reachEl.textContent = (reach * 100).toFixed(1) + '%';
      reachSub.textContent = r0 <= 1
        ? 'no sustained outbreak from 10 seeds — below threshold'
        : `≈ ${fmt(reach * S.N)} people · x = 1 − e^(−R₀x)`;
      peakEl.textContent = (peak.peakI / 100).toFixed(1) + '%';
      peakSub.textContent = peak.peakDay < 1
        ? `${fmt(peak.peakI)} sharing on day 0 — no take-off`
        : `${fmt(peak.peakI)} sharing on day ${Math.round(peak.peakDay)} · 365-day run`;

      /* chips */
      chips.forEach((c) => c.classList.toggle('is-active', Math.abs(Number(c.dataset.r0) - r0) < 0.026));

      /* curve marker */
      const px = cx(r0);
      const py = cy(reach * 100);
      markLine.setAttribute('x1', px.toFixed(1));
      markLine.setAttribute('x2', px.toFixed(1));
      markDot.setAttribute('cx', px.toFixed(1));
      markDot.setAttribute('cy', py.toFixed(1));
      tagText.textContent = `${r0.toFixed(2)} → ${Math.round(reach * 100)}%`;
      const tagW = 128;
      let tagX = px - tagW / 2;
      tagX = clamp(tagX, CL, 720 - CR - tagW);
      const tagY = py > 84 ? py - 42 : py + 18;
      markTag.setAttribute('transform', `translate(${tagX.toFixed(1)} ${clamp(tagY, 2, 260 - CB - 26).toFixed(1)})`);
      if (chartWrap) {
        chartWrap.setAttribute('aria-valuenow', r0.toFixed(2));
        chartWrap.setAttribute('aria-valuetext', `R zero ${r0.toFixed(2)}: eventual reach ${(reach * 100).toFixed(1)} percent, peak ${(peak.peakI / 100).toFixed(1)} percent`);
      }

      /* speech (debounced while dragging, instant on init) */
      if (!opts.silent) {
        const line = lineFor(r0, reach, peak);
        if (line.pose !== guide.dataset.pose) guide.dataset.pose = line.pose;
        if (opts.instant) {
          window.Guide.say(bubble, line.text, { instant: true });
        } else {
          clearTimeout(sayTimer);
          sayTimer = setTimeout(() => window.Guide.say(bubble, line.text), opts.delay == null ? 140 : opts.delay);
        }
      }
    }

    /* ---------- wiring ---------- */
    range.addEventListener('input', () => setR0(Number(range.value)));
    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        range.value = chip.dataset.r0;
        setR0(Number(chip.dataset.r0), { delay: 0 });
      });
    });

    /* drag on the curve */
    if (chartWrap) {
      let dragging = false;
      const fromEvent = (e) => {
        const rect = chartSvg.getBoundingClientRect();
        const sx = ((e.clientX - rect.left) / rect.width) * 720;
        const ratio = clamp((sx - CL) / CW, 0, 1);
        const raw = R0_MIN + ratio * R0_SPAN;
        range.value = raw.toFixed(2);
        setR0(raw);
      };
      chartWrap.addEventListener('pointerdown', (e) => {
        dragging = true;
        chartWrap.setPointerCapture && chartWrap.setPointerCapture(e.pointerId);
        fromEvent(e);
      });
      chartWrap.addEventListener('pointermove', (e) => { if (dragging) fromEvent(e); });
      const stop = () => { dragging = false; };
      chartWrap.addEventListener('pointerup', stop);
      chartWrap.addEventListener('pointercancel', stop);
      chartWrap.addEventListener('keydown', (e) => {
        const big = e.shiftKey ? 0.5 : R0_STEP;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); range.value = (current + big).toFixed(2); setR0(current + big, { delay: 0 }); }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); range.value = (current - big).toFixed(2); setR0(current - big, { delay: 0 }); }
        else if (e.key === 'Home') { e.preventDefault(); range.value = '0.95'; setR0(0.95, { delay: 0 }); }
        else if (e.key === 'End') { e.preventDefault(); range.value = '5'; setR0(5, { delay: 0 }); }
      });
    }

    /* first paint — bubble pre-filled so it reads well before any interaction */
    setR0(2.5, { silent: true });
    const firstLine = lineFor(current, current > 1 ? S.finalSize(current) : 0, peakFor(current));
    window.Guide.say(bubble, firstLine.text, { instant: true });

    api.setR0 = (value, opts) => setR0(value, opts);
    api.getR0 = () => current;
  }

  /* ======================================================================
     PART 2 — THE EVIDENCE (SPREAD-TV + score sheet)
     ====================================================================== */
  const ROW_NAMES = {
    baseline: 'Baseline',
    fakenews: 'Fake news — β doubled',
    factcheck: 'Fast fact-checking',
    dieout: 'Low spread, high stifling',
    viral: 'Same model, viral ratio'
  };
  const DOT_COLORS = {
    baseline: '#2F4BFF', fakenews: '#FF5A36', factcheck: '#1FA37E', dieout: '#9AA7AD', viral: '#FFD65A'
  };

  function initEvidence() {
    const tvChart = $('#tvChart');
    const tabs = $$('.channel-tab');
    const rowsBody = $('#scoreBody');
    const bubble = $('#evidenceBubble');
    const guide = $('#guideEvidence');
    if (!tvChart || !tabs.length || !rowsBody || !bubble || !guide) return;

    const els = {
      tvChannel: $('#tvChannel'), tvParams: $('#tvParams'), tvDay: $('#tvDay'), tvDaySmall: $('#tvDaySmall'),
      track: $('#tvTrack'), trackFill: $('#tvTrackFill'), playhead: $('#tvPlayhead'), replay: $('#tvReplay'),
      valS: $('#tvValS'), valI: $('#tvValI'), valR: $('#tvValR'),
      evPeak: $('#evPeak'), evPeakSub: $('#evPeakSub'), evPeakDay: $('#evPeakDay'),
      evReach: $('#evReach'), evReachSub: $('#evReachSub'), evOutcome: $('#evOutcome'), evName: $('#evName')
    };

    /* ---------- score rows ---------- */
    rowsBody.innerHTML = S.SCENARIOS.map((sc) => {
      const d = sc.data;
      return `<tr data-channel="${sc.id}" tabindex="0" aria-label="Replay ${ROW_NAMES[sc.id] || sc.name}">
        <td class="ch">${sc.channel}</td>
        <td><span class="sc-name"><i class="sc-dot" style="background:${DOT_COLORS[sc.id] || '#FFD65A'}"></i>${ROW_NAMES[sc.id] || sc.name}</span></td>
        <td class="sc-num">${sc.beta.toFixed(2)}</td>
        <td class="sc-num">${sc.gamma.toFixed(2)}</td>
        <td class="sc-num"><b>${d.r0.toFixed(2)}</b></td>
        <td class="sc-num"><b>${fmt(d.peakI)}</b></td>
        <td class="sc-num">${d.peakDay.toFixed(1)}</td>
        <td class="sc-num">${d.finalPct.toFixed(1)}% <span style="opacity:.55;font-weight:400">(${fmt(d.finalR)})</span></td>
        <td><span class="outcome-badge" data-outcome="${d.outcome}">${d.outcomeLabel}</span></td>
      </tr>`;
    }).join('');
    const rows = $$('tr', rowsBody);

    /* ---------- TV chart geometry ---------- */
    const VB_W = 760, VB_H = 360, L = 54, R = 22, T = 26, B = 42;
    const PW = VB_W - L - R, PH = VB_H - T - B;
    const X = (day) => L + (day / 60) * PW;
    const Y = (people) => T + (1 - people / S.N) * PH;

    let currentId = null;
    let playRaf = 0;
    let autoArmed = true;

    function buildTvSvg(sc) {
      const d = sc.data;
      const step = 3;
      let pS = '', pI = '', pR = '';
      for (let i = 0; i < d.t.length; i += step) {
        const x = X(d.t[i]).toFixed(1);
        pS += (i ? ' L ' : 'M ') + x + ' ' + Y(d.S[i]).toFixed(1);
        pI += (i ? ' L ' : 'M ') + x + ' ' + Y(d.I[i]).toFixed(1);
        pR += (i ? ' L ' : 'M ') + x + ' ' + Y(d.R[i]).toFixed(1);
      }
      const lastIdx = d.t.length - 1;
      const xEnd = X(d.t[lastIdx]).toFixed(1);
      pS += ' L ' + xEnd + ' ' + Y(d.S[lastIdx]).toFixed(1);
      pI += ' L ' + xEnd + ' ' + Y(d.I[lastIdx]).toFixed(1);
      pR += ' L ' + xEnd + ' ' + Y(d.R[lastIdx]).toFixed(1);
      const iArea = pI + ` L ${xEnd} ${Y(0).toFixed(1)} L ${X(0).toFixed(1)} ${Y(0).toFixed(1)} Z`;

      let grid = '';
      [0, 2500, 5000, 7500, 10000].forEach((v) => {
        const y = Y(v).toFixed(1);
        grid += `<line x1="${L}" y1="${y}" x2="${VB_W - R}" y2="${y}" stroke="rgba(255,246,228,${v === 0 ? '.34' : '.1'})" stroke-width="${v === 0 ? 2 : 1.2}" stroke-dasharray="${v === 0 ? '' : '3 7'}"/>`;
        grid += `<text x="${L - 10}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end" font-family="Space Mono, monospace" font-size="9.5" fill="rgba(255,246,228,.48)">${v === 0 ? '0' : (v / 1000) + 'k'}</text>`;
      });
      for (let day = 0; day <= 60; day += 10) {
        const x = X(day).toFixed(1);
        grid += `<line x1="${x}" y1="${T}" x2="${x}" y2="${Y(0).toFixed(1)}" stroke="rgba(255,246,228,.07)" stroke-width="1.2"/>`;
        grid += `<text x="${x}" y="${VB_H - 14}" text-anchor="middle" font-family="Space Mono, monospace" font-size="9.5" fill="rgba(255,246,228,.48)">Day ${day}</text>`;
      }
      /* legend: sits in the top margin (left of the DAY overlay) so it never
         sits on top of the curves or the 10k gridline */
      const legend = `
        <g transform="translate(-72 0)" font-family="Space Mono, monospace" font-size="9.5" font-weight="700" letter-spacing=".5">
          <circle cx="${VB_W - R - 232}" cy="${T - 14}" r="4.5" fill="#9FB6FF"/><text x="${VB_W - R - 222}" y="${T - 10.5}" fill="rgba(255,246,228,.72)">IGNORANT</text>
          <circle cx="${VB_W - R - 148}" cy="${T - 14}" r="4.5" fill="#FF7A52"/><text x="${VB_W - R - 138}" y="${T - 10.5}" fill="rgba(255,246,228,.72)">SPREADER</text>
          <circle cx="${VB_W - R - 68}" cy="${T - 14}" r="4.5" fill="#7FE3C0"/><text x="${VB_W - R - 58}" y="${T - 10.5}" fill="rgba(255,246,228,.72)">STIFLER</text>
        </g>`;

      /* peak marker */
      const pIdx = Math.round(d.peakDay / 0.1);
      const px = X(d.t[pIdx]), py = Y(d.I[pIdx]);
      const labelLeft = px > VB_W * 0.62;
      const anchor = labelLeft ? 'end' : 'start';
      const lx = px + (labelLeft ? -12 : 12);
      const peakTag = d.peakDay > 0.2 ? `
        <line x1="${px.toFixed(1)}" y1="${(py - 7).toFixed(1)}" x2="${px.toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="rgba(255,122,82,.45)" stroke-width="1.5" stroke-dasharray="3 5"/>
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="9" fill="none" stroke="rgba(255,122,82,.5)" stroke-width="2"/>
        <text x="${lx.toFixed(1)}" y="${(py - 4).toFixed(1)}" text-anchor="${anchor}" font-family="Space Mono, monospace" font-size="10" font-weight="700" fill="#FF9C7E">PEAK ${fmt(d.peakI)}</text>
        <text x="${lx.toFixed(1)}" y="${(py + 9).toFixed(1)}" text-anchor="${anchor}" font-family="Space Mono, monospace" font-size="8.5" fill="rgba(255,246,228,.5)">DAY ${d.peakDay.toFixed(1)}</text>` : '';

      const endDots = `
        <circle cx="${xEnd}" cy="${Y(d.S[lastIdx]).toFixed(1)}" r="4.5" fill="#9FB6FF" stroke="#0A1820" stroke-width="2"/>
        <circle cx="${xEnd}" cy="${Y(d.I[lastIdx]).toFixed(1)}" r="4.5" fill="#FF7A52" stroke="#0A1820" stroke-width="2"/>
        <circle cx="${xEnd}" cy="${Y(d.R[lastIdx]).toFixed(1)}" r="4.5" fill="#7FE3C0" stroke="#0A1820" stroke-width="2"/>`;

      tvChart.innerHTML = `
        <defs>
          <linearGradient id="tvArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FF7A52" stop-opacity=".34"/>
            <stop offset="100%" stop-color="#FF7A52" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${grid}
        ${legend}
        <path d="${iArea}" fill="url(#tvArea)"/>
        <path d="${pS}" fill="none" stroke="#9FB6FF" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="${pR}" fill="none" stroke="#7FE3C0" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="${pI}" fill="none" stroke="#FF7A52" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
        ${peakTag}
        ${endDots}
        <g id="tvPlay" opacity="0">
          <line id="tvPlayLine" x1="${xEnd}" y1="${T}" x2="${xEnd}" y2="${Y(0).toFixed(1)}" stroke="#FFF6E4" stroke-width="1.5" stroke-dasharray="4 5" opacity=".7"/>
          <circle id="tvPlayS" r="5.5" fill="#9FB6FF" stroke="#101820" stroke-width="2"/>
          <circle id="tvPlayR" r="5.5" fill="#7FE3C0" stroke="#101820" stroke-width="2"/>
          <circle id="tvPlayI" r="6.5" fill="#FF7A52" stroke="#101820" stroke-width="2.5"/>
        </g>`;
      tvChart.setAttribute('aria-label', `Experiment chart for ${sc.name}: spreaders peak at ${fmt(d.peakI)} people on day ${d.peakDay.toFixed(1)}, and ${d.finalPct.toFixed(1)} percent have heard the rumour by day 60.`);
    }

    function sampleAt(d, day) {
      const raw = clamp(day / 0.1, 0, d.t.length - 1);
      const i0 = Math.floor(raw), i1 = Math.min(d.t.length - 1, i0 + 1), f = raw - i0;
      const lerp = (a, b) => a + (b - a) * f;
      return { S: lerp(d.S[i0], d.S[i1]), I: lerp(d.I[i0], d.I[i1]), R: lerp(d.R[i0], d.R[i1]) };
    }

    function currentScenario() {
      return S.SCENARIOS.find((s) => s.id === currentId) || S.SCENARIOS[0];
    }

    function stopReplay() {
      cancelAnimationFrame(playRaf);
      playRaf = 0;
    }

    function updatePlayhead(sc, rawDay) {
      const d = sc.data;
      const day = clamp(rawDay, 0, 60);
      const s = sampleAt(d, day);
      const x = X(day);
      const play = $('#tvPlay', tvChart);
      if (play) play.setAttribute('opacity', '1');
      const line = $('#tvPlayLine', tvChart);
      if (line) { line.setAttribute('x1', x.toFixed(1)); line.setAttribute('x2', x.toFixed(1)); }
      const setDot = (id, key) => {
        const c = $(id, tvChart);
        if (c) { c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', Y(s[key]).toFixed(1)); }
      };
      setDot('#tvPlayS', 'S'); setDot('#tvPlayI', 'I'); setDot('#tvPlayR', 'R');
      const progress = day / 60;
      els.trackFill.style.width = (progress * 100).toFixed(1) + '%';
      els.playhead.style.left = (progress * 100).toFixed(1) + '%';
      els.tvDay.textContent = day.toFixed(1);
      els.tvDaySmall.textContent = day.toFixed(1) + ' d';
      if (els.valS) els.valS.textContent = fmt(s.S);
      if (els.valI) els.valI.textContent = fmt(s.I);
      if (els.valR) els.valR.textContent = fmt(s.R);
      if (els.track) {
        els.track.setAttribute('aria-valuenow', day.toFixed(1));
        els.track.setAttribute('aria-valuetext', `Day ${day.toFixed(1)}: ${fmt(s.S)} ignorant, ${fmt(s.I)} spreaders, ${fmt(s.R)} stiflers.`);
      }
    }

    function replay(sc, opts) {
      stopReplay();
      opts = opts || {};
      if (reduceMotion) {
        updatePlayhead(sc, 60);
        return;
      }
      const duration = opts.duration || 2500;
      const start = performance.now() - (opts.from || 0) * duration;
      const tick = (now) => {
        const p = clamp((now - start) / duration, 0, 1);
        updatePlayhead(sc, 60 * p);
        if (p < 1) playRaf = requestAnimationFrame(tick);
        else playRaf = 0;
      };
      playRaf = requestAnimationFrame(tick);
    }

    function scrubTo(day) {
      const sc = currentScenario();
      if (!sc || !currentId) return;
      stopReplay();
      updatePlayhead(sc, clamp(Number(day) || 0, 0, 60));
    }

    function selectChannel(id, opts) {
      opts = opts || {};
      const sc = S.SCENARIOS.find((s) => s.id === id) || S.SCENARIOS[0];
      if (!sc) return;
      stopReplay();
      currentId = sc.id;
      const d = sc.data;

      /* tabs + rows */
      tabs.forEach((tab) => {
        const on = tab.dataset.channel === sc.id;
        tab.classList.toggle('is-active', on);
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
      });
      rows.forEach((row) => {
        const on = row.dataset.channel === sc.id;
        row.classList.toggle('is-active', on);
        row.setAttribute('aria-selected', on ? 'true' : 'false');
      });

      /* monitor + stats */
      els.tvChannel.textContent = `CH ${sc.channel} · ${(sc.tab || sc.short).toUpperCase()}`;
      els.tvParams.textContent = `β ${sc.beta.toFixed(2)} · γ ${sc.gamma.toFixed(2)} · R₀ ${d.r0.toFixed(2)}`;
      els.evPeak.textContent = fmt(d.peakI);
      els.evPeakSub.textContent = `${(d.peakI / 100).toFixed(1)}% at once`;
      els.evPeakDay.textContent = d.peakDay.toFixed(1);
      els.evReach.textContent = d.finalPct.toFixed(1) + '%';
      els.evReachSub.textContent = `${fmt(d.finalR)} people`;
      els.evOutcome.textContent = d.outcomeLabel;
      els.evOutcome.dataset.outcome = d.outcome;
      els.evOutcome.classList.remove('is-pop');
      void els.evOutcome.offsetWidth;
      els.evOutcome.classList.add('is-pop');
      els.evName.textContent = `${sc.name} · β ${sc.beta.toFixed(2)} · γ ${sc.gamma.toFixed(2)}`;

      buildTvSvg(sc);
      updatePlayhead(sc, 60);

      /* host verdict */
      guide.dataset.pose = sc.pose || 'point';
      window.Guide.say(bubble, sc.verdict, { instant: !!opts.silent });

      if (opts.replay !== false) replay(sc, { duration: opts.duration, from: opts.from });
    }

    /* ---------- wiring ---------- */
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => selectChannel(tab.dataset.channel));
      tab.addEventListener('keydown', (e) => {
        let next = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next > -1) {
          e.preventDefault();
          tabs[next].focus();
          selectChannel(tabs[next].dataset.channel);
        }
      });
    });
    rows.forEach((row) => {
      row.addEventListener('click', () => selectChannel(row.dataset.channel));
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectChannel(row.dataset.channel);
        }
      });
    });
    els.replay.addEventListener('click', () => {
      const sc = S.SCENARIOS.find((s) => s.id === currentId);
      if (sc) { replay(sc); guide.dataset.pose = sc.pose || 'point'; window.Guide.say(bubble, sc.verdict); }
    });

    /* scrubbable replay track: pointer drag + keyboard (slider semantics) */
    if (els.track) {
      let draggingTrack = false;
      const dayFromEvent = (e) => {
        const rect = els.track.getBoundingClientRect();
        const ratio = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
        return ratio * 60;
      };
      const scrubFromEvent = (e) => scrubTo(dayFromEvent(e));
      els.track.addEventListener('pointerdown', (e) => {
        draggingTrack = true;
        if (els.track.setPointerCapture) {
          try { els.track.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
        }
        scrubFromEvent(e);
        e.preventDefault();
      });
      els.track.addEventListener('pointermove', (e) => {
        if (!draggingTrack) return;
        scrubFromEvent(e);
      });
      const endDrag = () => { draggingTrack = false; };
      els.track.addEventListener('pointerup', endDrag);
      els.track.addEventListener('pointercancel', endDrag);
      els.track.addEventListener('lostpointercapture', endDrag);
      els.track.addEventListener('keydown', (e) => {
        const cur = Number(els.track.getAttribute('aria-valuenow'));
        const step = e.shiftKey ? 5 : 1;
        let next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = cur + step;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = cur - step;
        else if (e.key === 'PageUp') next = cur + 10;
        else if (e.key === 'PageDown') next = cur - 10;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = 60;
        if (next !== null) {
          e.preventDefault();
          scrubTo(next);
        }
      });
    }

    /* initial + auto-replay when the monitor first scrolls into view */
    selectChannel('baseline', { silent: true, replay: false });
    const tv = tvChart.closest('.tv');
    if (tv && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            io.disconnect();
            if (!autoArmed) return;
            const sc = S.SCENARIOS.find((s) => s.id === currentId);
            if (sc) replay(sc, { duration: 2800 });
          }
        });
      }, { threshold: 0.35 });
      io.observe(tv);
    }

    api.selectChannel = (id, opts) => { autoArmed = false; selectChannel(id, opts); };
    api.replay = (opts) => { const sc = currentScenario(); if (sc) replay(sc, opts); };
    api.scrubTo = (day) => scrubTo(day);
    api.getChannel = () => currentId;
  }

  window.Experiments = {
    init() {
      initThreshold();
      initEvidence();
    },
    api
  };
})();
