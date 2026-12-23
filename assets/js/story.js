/* ==========================================================================
   THE SPREAD — guided story mode
   An opt-in ~60 second narrated tour that scrolls the page and drives the
   existing cast tabs, lab, R0 dial, SPREAD-TV channels and equation sheet.
   Pause / prev / next / replay / exit (Esc); fully keyboard accessible;
   instant scrolling under prefers-reduced-motion.
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const pad2 = (n) => String(n).padStart(2, '0');
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const dom = {};
  let chapters = [];
  let totalMs = 1;
  let active = false;
  let completed = false;
  let paused = false;
  let chapterIdx = 0;
  let chapterElapsed = 0;
  let beatIdx = 0;
  let lastNow = 0;
  let rafId = 0;
  let lastFocus = null;
  let ready = false;

  /* ---------------- page-driving helpers ---------------- */
  /* Scroll an element to the top of the safe area. Pending [data-reveal]
     transforms are compensated for, and `extra` leaves breathing room above
     (used to keep speech bubbles from tucking under the sticky header). */
  function scrollToEl(sel, extra) {
    const el = typeof sel === 'string' ? $(sel) : sel;
    if (!el) return;
    if (sel === '#top') {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' });
      return;
    }
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 90;
    let pending = 0;
    let node = el;
    while (node && node !== document.documentElement) {
      if (node.hasAttribute && node.hasAttribute('data-reveal') && !node.classList.contains('is-visible')) pending += 28;
      node = node.parentElement;
    }
    const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - pad - pending - (extra || 0)));
    window.scrollTo({ top, behavior: reduceMotion ? 'instant' : 'smooth' });
  }

  /* vertical room left between the sticky header and the story bar */
  function viewRoom() {
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 90;
    const barTop = dom.bar ? dom.bar.getBoundingClientRect().top : window.innerHeight;
    return Math.max(240, barTop - pad - 8);
  }

  function fitsRoom(el) {
    if (!el) return false;
    return el.getBoundingClientRect().height <= viewRoom();
  }

  function scrollEvidence() {
    const tabs = $('.channel-tabs');
    const grid = $('.evidence-grid');
    if (window.innerWidth > 1120 && tabs && grid) {
      const combined = grid.getBoundingClientRect().bottom - tabs.getBoundingClientRect().top;
      if (combined <= viewRoom()) { scrollToEl(tabs); return; }
      /* not enough height for tabs + monitor: anchor on the guide bubble so
         the verdict text stays clear of the header while the TV chart fits */
      scrollToEl('.evidence-bubble');
      return;
    }
    scrollToEl($('.tv'));
  }

  function scrollCredits() {
    /* leave extra room so the (multi-line) credits speech bubble clears the header */
    scrollToEl('.credits-stage', 80);
  }

  function sayHero(text, pose) {
    const guide = $('#guideHero');
    const bubble = $('#heroBubble');
    if (guide && pose) guide.dataset.pose = pose;
    if (bubble && text && window.Guide) window.Guide.say(bubble, text);
  }

  function selectCast(key, opts) {
    if (window.Page && window.Page.selectCast) { window.Page.selectCast(key, opts); return; }
    const tab = document.querySelector(`.cast-card[data-cast="${key}"]`);
    if (tab) tab.click();
  }

  function selectEq(key, opts) {
    if (window.Page && window.Page.selectEq) { window.Page.selectEq(key, opts); return; }
    const row = document.querySelector(`.eq-row[data-eq="${key}"]`);
    if (row) row.click();
  }

  function setR0(value) {
    const api = window.Experiments && window.Experiments.api;
    if (api && api.setR0) { api.setR0(value, { instant: true }); return; }
    const chip = document.querySelector(`.threshold-chips button[data-r0="${value}"]`);
    if (chip) chip.click();
  }

  function selectChannel(id, opts) {
    const api = window.Experiments && window.Experiments.api;
    if (api && api.selectChannel) { api.selectChannel(id, opts); return; }
    const tab = document.querySelector(`.channel-tab[data-channel="${id}"]`);
    if (tab) tab.click();
  }

  function setSolver(method, h) {
    if (window.Solver && window.Solver.api) window.Solver.api.set(method, h);
  }

  function labApi() { return window.Lab && window.Lab.api; }

  function reachPct(r0) {
    if (!window.SpreadSim || r0 <= 1) return 0;
    return Math.round(window.SpreadSim.finalSize(r0) * 100);
  }

  /* ---------------- chapters ---------------- */
  function buildChapters() {
    return [
      {
        label: 'One rumour',
        duration: 5500,
        line: "One rumour, ten thousand minds, sixty days. I'm Seif — let me walk you through the whole model in under a minute.",
        enter() {
          scrollToEl('#top');
          sayHero('Welcome to The Spread! One rumour, ten thousand minds — let me show you how it travels.', 'wave');
        },
        beats: [
          {
            at: 2900,
            line: "Every mind sits in one of three states, and the whole story is just people moving between them.",
            run() { sayHero("First, the crowd. Every mind starts in one of three states — let's meet them.", 'point'); }
          }
        ]
      },
      {
        label: 'Meet the cast',
        duration: 9500,
        line: "Everyone starts Ignorant: 9,990 people who haven't heard a thing yet. Only ten seeds know the rumour.",
        enter() {
          scrollToEl('.cast-stage-wrap');
          selectCast('s');
        },
        beats: [
          {
            at: 3300,
            line: "Ten Spreaders light the fuse. Each one creates β · S/N new spreaders per day — that's the engine of the outbreak.",
            run() { selectCast('i'); }
          },
          {
            at: 6700,
            line: "Spreaders lose interest at rate γ and retire as Stiflers. They still know the rumour — they just stopped sharing.",
            run() { selectCast('r'); }
          }
        ]
      },
      {
        label: 'Run the outbreak',
        duration: 10000,
        line: "Back to baseline: β = 0.40, γ = 0.10, so R₀ = 4.00 — a major outbreak on the way.",
        enter() {
          scrollToEl(reduceMotion ? '.lab-readout' : '.lab-arena');
          const L = labApi();
          if (!L) return;
          L.setDials(0.4, 0.1, {
            start: false, instant: true, pose: 'point',
            line: { pose: 'point', text: "Back to baseline: β = 0.40, γ = 0.10, so R₀ = 4.00. Ten seeds, ten thousand minds — here comes the wave." }
          });
          if (reduceMotion) {
            L.jumpTo(60, { factCheckAt: 14.1, instant: true });
          } else {
            L.setSpeed(4);
            L.jumpTo(10.5, { instant: true });
            L.run();
          }
        },
        beats: [
          {
            at: 700,
            line: "Now drop a fact-check mid-run: γ jumps from 0.10 to 0.50 and R₀ falls to 0.80 — watch the curve bend down.",
            run() {
              if (reduceMotion) return;
              const L = labApi();
              if (L) L.dropFactCheck();
              scrollToEl('.lab-readout');
            }
          },
          {
            at: 8700,
            run() {
              const L = labApi();
              const st = L ? L.getState() : null;
              const pct = st ? Math.round(st.R / 100) : 21;
              setLine(`It bends the curve, but hundreds are already sharing by day 14: the outbreak still reaches about ${pct}% instead of 94%. Timing is everything.`);
            }
          }
        ]
      },
      {
        label: 'The tipping point',
        duration: 7800,
        line: "R₀ = β / γ is the average number of new spreaders each spreader creates. At R₀ = 2.5, about 89% of the crowd eventually hears it.",
        enter() {
          scrollToEl('.dial-wrap', 48);
          setR0(2.5);
        },
        beats: [
          {
            at: 1800,
            line: "Nudge the dial to 0.95 — just below 1. Each spreader replaces fewer than one new spreader, so the chain fizzles out.",
            run() { setR0(0.95); }
          },
          {
            at: 3800,
            line: "Cross to 1.05 and the knife-edge tips the other way: barely above 1, yet about 9% of the crowd still ends up hearing it.",
            run() { setR0(1.05); }
          },
          {
            at: 5800,
            line: "At baseline R₀ = 4, the final-size equation says 98% of the crowd hears it. Same three rules — only the ratio changed.",
            run() { setR0(4); }
          }
        ]
      },
      {
        label: 'The evidence',
        duration: 10400,
        line: "Five runs, one model. Double the spread rate to β = 0.80 and R₀ hits 8: fake news peaks at 6,152 spreaders on day 13 and reaches 99% of the crowd.",
        enter() {
          scrollEvidence();
          selectChannel('fakenews', { silent: true, duration: 1500 });
        },
        beats: [
          {
            at: 2600,
            line: "Turn on the fact-check from day zero: γ rises to 0.50, R₀ drops to 0.80, and the chain dies after reaching just 49 people.",
            run() { selectChannel('factcheck', { silent: true, duration: 1500 }); }
          },
          {
            at: 5200,
            line: "Lower the spread rate to 0.10 and R₀ = 0.50: this rumour fizzles out after only 20 people hear it.",
            run() { selectChannel('dieout', { silent: true, duration: 1500 }); }
          },
          {
            at: 7800,
            line: "A slower ratio, R₀ = 3, still goes viral: 81% hear it within 60 days — and 94% within a year.",
            run() { selectChannel('viral', { silent: true, duration: 1500 }); }
          }
        ]
      },
      {
        label: 'The math',
        duration: 10000,
        line: "The whole model is three equations. S only drains: dS/dt = −βSI/N — the fuel the rumour burns through.",
        enter() {
          if (fitsRoom($('.math-grid'))) scrollToEl('.math-grid');
          else scrollToEl('.equation-sheet');
          selectEq('s');
        },
        beats: [
          {
            at: 2300,
            line: "Spreaders are the main character: new ones arrive at βSI/N, while γI retire. The peak is the day those flows balance.",
            run() { selectEq('i'); }
          },
          {
            at: 4600,
            line: "Stiflers are the scoreboard: dR/dt = γI, and R at day 60 counts everyone the rumour ever reached.",
            run() { selectEq('r'); }
          },
          {
            at: 6900,
            line: "To solve it numerically we used RK4. For contrast, Euler with a 1-day step drifts: it overshoots the peak and peaks late.",
            run() {
              scrollToEl('#solverCard');
              setSolver('euler', 1);
            }
          },
          {
            at: 8500,
            line: "Switch to RK4 at the very same 1-day step and the curve lands right on top of the fine reference.",
            run() { setSolver('rk4', 1); }
          }
        ]
      },
      {
        label: 'That’s a wrap',
        duration: 6200,
        line: "That's the show: three equations, one threshold, and a crowd that only spreads what we carry. Now go run your own outbreak — or read the report.",
        enter() {
          scrollCredits();
          const guide = $('#guideCredits');
          if (guide) guide.dataset.pose = 'wave';
        },
        beats: [
          {
            at: 3100,
            line: "Thanks for watching. Remember: R₀ above 1, hold on to your megaphone — and check before you share.",
            run() {
              const guide = $('#guideCredits');
              if (guide) guide.dataset.pose = 'shield';
            }
          }
        ]
      }
    ];
  }

  /* ---------------- rendering / controls ---------------- */
  function setLine(text, instant) {
    if (!dom.line || !text) return;
    if (dom.line.textContent === text) return;
    dom.line.textContent = text;
    if (!reduceMotion && !instant) {
      dom.line.classList.remove('is-swap');
      void dom.line.offsetWidth;
      dom.line.classList.add('is-swap');
    }
  }

  function updateProgress() {
    if (!dom.progress || !chapters.length) return;
    let elapsed = 0;
    if (completed) elapsed = totalMs;
    else {
      for (let i = 0; i < chapterIdx; i++) elapsed += chapters[i].duration;
      const ch = chapters[chapterIdx];
      elapsed += ch ? Math.min(chapterElapsed, ch.duration) : 0;
    }
    dom.progress.style.width = (clamp(elapsed / totalMs, 0, 1) * 100).toFixed(2) + '%';
  }

  function updateControls() {
    if (!dom.toggle) return;
    if (completed) {
      dom.toggle.textContent = '↻';
      dom.toggle.setAttribute('aria-label', 'Replay story');
      dom.toggle.title = 'Replay story';
    } else if (paused) {
      dom.toggle.textContent = '▶';
      dom.toggle.setAttribute('aria-label', 'Resume story');
      dom.toggle.title = 'Resume story';
    } else {
      dom.toggle.textContent = '❚❚';
      dom.toggle.setAttribute('aria-label', 'Pause story');
      dom.toggle.title = 'Pause story';
    }
    const last = chapterIdx === chapters.length - 1;
    dom.prev.disabled = !completed && chapterIdx === 0;
    dom.next.disabled = completed;
    dom.next.setAttribute('aria-label', last ? 'Finish story' : 'Next chapter');
    dom.next.title = last ? 'Finish story' : 'Next chapter';
  }

  function applyBeat(beat) {
    if (beat.line) setLine(beat.line);
    if (beat.run) {
      try { beat.run(); } catch (err) { if (window.console) console.error(err); }
    }
  }

  function frame(now) {
    rafId = 0;
    if (!active || paused || completed) return;
    const dt = Math.min(120, Math.max(0, now - lastNow));
    lastNow = now;
    chapterElapsed += dt;
    const ch = chapters[chapterIdx];
    if (!ch) return;
    while (beatIdx < ch.beats.length && ch.beats[beatIdx].at <= chapterElapsed) {
      applyBeat(ch.beats[beatIdx++]);
    }
    updateProgress();
    if (chapterElapsed >= ch.duration) {
      if (chapterIdx < chapters.length - 1) startChapter(chapterIdx + 1);
      else completeStory();
      return;
    }
    rafId = requestAnimationFrame(frame);
  }

  function startChapter(idx) {
    cancelAnimationFrame(rafId); rafId = 0;
    paused = false;
    completed = false;
    if (dom.pausedTag) dom.pausedTag.hidden = true;
    chapterIdx = clamp(idx, 0, chapters.length - 1);
    chapterElapsed = 0;
    beatIdx = 0;
    const ch = chapters[chapterIdx];
    if (dom.chapter) dom.chapter.textContent = `${pad2(chapterIdx + 1)} / ${pad2(chapters.length)} · ${ch.label}`;
    setLine(ch.line, true);
    updateProgress();
    updateControls();
    try { ch.enter(); } catch (err) { if (window.console) console.error(err); }
    lastNow = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function completeStory() {
    cancelAnimationFrame(rafId); rafId = 0;
    completed = true;
    paused = false;
    if (dom.pausedTag) dom.pausedTag.hidden = true;
    if (dom.chapter) dom.chapter.textContent = `${pad2(chapters.length)} / ${pad2(chapters.length)} · Complete`;
    setLine("That's the show! Press ↻ to replay the tour, or × to explore on your own.", false);
    updateProgress();
    updateControls();
  }

  function setPaused(next) {
    if (!active || completed) return;
    paused = !!next;
    if (dom.pausedTag) dom.pausedTag.hidden = !paused;
    updateControls();
    if (paused) {
      cancelAnimationFrame(rafId); rafId = 0;
    } else {
      lastNow = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  }

  function toggle() {
    if (!active) return;
    if (completed) { startChapter(0); return; }
    setPaused(!paused);
  }

  function next() {
    if (!active || completed) return;
    if (chapterIdx < chapters.length - 1) startChapter(chapterIdx + 1);
    else completeStory();
  }

  function prev() {
    if (!active) return;
    if (completed) { startChapter(chapters.length - 1); return; }
    if (chapterIdx > 0) startChapter(chapterIdx - 1);
  }

  function onKeydown(e) {
    if (!active) return;
    if (e.key === 'Escape') {
      const nav = $('#mainNav');
      if (nav && nav.classList.contains('is-open')) return;
      e.preventDefault();
      exit();
      return;
    }
    if (e.key === ' ' || e.code === 'Space') {
      const t = e.target;
      if (t && t.closest && t.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      toggle();
    }
  }

  function start() {
    if (!dom.bar) return;
    if (active) { if (completed) startChapter(0); return; }
    active = true;
    completed = false;
    paused = false;
    lastFocus = document.activeElement;
    document.body.classList.add('is-story');
    document.documentElement.classList.add('is-story');
    dom.bar.hidden = false;
    if (dom.pausedTag) dom.pausedTag.hidden = true;
    document.addEventListener('keydown', onKeydown, true);
    startChapter(0);
    try { dom.bar.focus({ preventScroll: true }); } catch (err) { dom.bar.focus(); }
  }

  function exit() {
    if (!active) return;
    const focusInside = dom.bar.contains(document.activeElement);
    active = false;
    completed = false;
    paused = false;
    cancelAnimationFrame(rafId); rafId = 0;
    document.removeEventListener('keydown', onKeydown, true);
    document.body.classList.remove('is-story');
    document.documentElement.classList.remove('is-story');
    dom.bar.hidden = true;
    if (dom.progress) dom.progress.style.width = '0%';
    if (dom.pausedTag) dom.pausedTag.hidden = true;
    const ae = document.activeElement;
    if (focusInside || !ae || ae === document.body) {
      const target = (lastFocus && document.contains(lastFocus)) ? lastFocus : dom.startBtn;
      if (target && target.focus) {
        try { target.focus({ preventScroll: true }); } catch (err) { target.focus(); }
      }
    }
    lastFocus = null;
  }

  function init() {
    if (ready) return;
    dom.bar = $('#storyBar');
    if (!dom.bar) return;
    dom.startBtn = $('#storyStart');
    dom.chapter = $('#storyChapter');
    dom.line = $('#storyLine');
    dom.progress = $('#storyProgress');
    dom.pausedTag = $('#storyPausedTag');
    dom.prev = $('#storyPrev');
    dom.toggle = $('#storyToggle');
    dom.next = $('#storyNext');
    dom.exit = $('#storyExit');
    if (!dom.prev || !dom.toggle || !dom.next || !dom.exit) return;

    chapters = buildChapters();
    totalMs = chapters.reduce((sum, ch) => sum + ch.duration, 0) || 1;

    if (dom.startBtn) dom.startBtn.addEventListener('click', start);
    dom.prev.addEventListener('click', prev);
    dom.toggle.addEventListener('click', toggle);
    dom.next.addEventListener('click', next);
    dom.exit.addEventListener('click', exit);

    ready = true;
  }

  window.Story = {
    init,
    start,
    exit,
    toggle,
    next,
    prev,
    isActive() { return active; }
  };
})();
