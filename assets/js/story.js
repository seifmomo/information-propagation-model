/* ==========================================================================
   THE SPREAD — guided story mode
   An opt-in ~2-minute guided tour that scrolls the page and drives the
   existing cast tabs, lab, R0 dial, SPREAD-TV channels and equation sheet.
   Optional voice-over is off by default; captions match the spoken lines.
   Pause / prev / next / replay / exit (Esc); fully keyboard accessible;
   instant scrolling under prefers-reduced-motion.
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const pad2 = (n) => String(n).padStart(2, '0');
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------------- narration clips ----------------
     Durations in seconds, measured from assets/audio/story/*.mp3 and kept in
     sync with assets/audio/story/durations.json. Each caption is the exact
     text of its clip, so the story reads and sounds the same. */
  const AUDIO_BASE = 'assets/audio/story/';
  const VOICE_KEY = 'spread-story-voice';
  const CLIP_LEN = {
    '01-1': 6.22, '01-2': 3.38,
    '02-1': 6.86, '02-2': 3.34, '02-3': 4.1,
    '03-1': 7.34, '03-2': 6.5, '03-3': 5.23,
    '04-1': 7.08, '04-2': 4.66, '04-3': 3.94, '04-4': 6.53,
    '05-1': 6.72, '05-2': 3.82, '05-3': 3.94, '05-4': 6.22,
    '06-1': 4.97, '06-2': 4.15, '06-3': 3.94, '06-4': 5.59, '06-5': 3.55,
    '07-1': 8.16, '07-2': 5.21
  };
  const clipMs = (id) => Math.ceil((CLIP_LEN[id] || 0) * 1000);
  const GAP = 320;   /* breathing room between two spoken lines */
  const TAIL = 650;  /* pause after the last line before auto-advance */
  const CUE_PAD = 160;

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

  /* narration state (the Audio element is created lazily, only if needed) */
  const audioSupported = typeof window.Audio !== 'undefined';
  let audio = null;
  let voiceOn = false;
  let voiceLoaded = null;
  let voiceBlocked = false;
  let voicePlayPending = false;
  let voiceLastSeek = 0;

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

  /* on narrow screens the lab stage may not fit above the story bar together
     with its (multi-line) speech bubble; if so, step the page to the guide */
  function fitsLabStage() {
    const arena = $('.lab-arena');
    const bubble = $('#labBubble');
    if (!arena || !bubble) return true;
    const ar = arena.getBoundingClientRect();
    const br = bubble.getBoundingClientRect();
    /* the bubble is still typing out when this runs, so reserve three lines */
    const reach = (br.top - ar.top) + Math.max(br.height, 112);
    return reach <= viewRoom();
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

  /* ---------------- narration playback ---------------- */
  function readVoicePref() {
    try { return window.localStorage.getItem(VOICE_KEY) === '1'; } catch (err) { return false; }
  }

  function saveVoicePref(on) {
    try { window.localStorage.setItem(VOICE_KEY, on ? '1' : '0'); } catch (err) { /* private mode etc. */ }
  }

  function updateVoiceUI() {
    if (!dom.voice) return;
    const on = voiceOn && !voiceBlocked;
    dom.voice.setAttribute('aria-pressed', on ? 'true' : 'false');
    dom.voice.classList.toggle('is-on', on);
    dom.voice.classList.toggle('is-blocked', !!voiceBlocked);
    let title;
    if (!audioSupported) title = 'Narration is not supported in this browser';
    else if (voiceBlocked) title = 'Narration could not start — click to retry';
    else if (voiceOn) title = 'Narration on — click to mute';
    else title = 'Narration off — click to listen';
    dom.voice.title = title;
  }

  function getAudio() {
    if (audio) return audio;
    if (!audioSupported) return null;
    audio = new Audio();
    audio.preload = 'auto';
    audio.addEventListener('loadedmetadata', () => {
      if (!voiceOn || !audio) return;
      const t = voiceCueNow();
      if (t && t.id === voiceLoaded) startClipAt(audio, t.offset);
    });
    audio.addEventListener('canplay', () => {
      if (voiceOn && audio && audio.paused) {
        const t = voiceCueNow();
        if (t && t.id === voiceLoaded) startClipAt(audio, t.offset);
      }
    });
    audio.addEventListener('error', () => {
      if (!voiceOn) return;
      voiceBlocked = true;
      voiceOn = false;
      updateVoiceUI();
    });
    return audio;
  }

  /* seek to the timeline offset once, then start playback */
  function startClipAt(a, offset) {
    if (!a) return;
    if (a.readyState >= 1) {
      const dur = isFinite(a.duration) ? a.duration : (CLIP_LEN[voiceLoaded] || 0);
      const want = clamp(offset, 0, Math.max(0, dur - 0.15));
      if (Math.abs(a.currentTime - want) > 0.08) {
        voiceLastSeek = performance.now();
        try { a.currentTime = want; } catch (err) { /* ignore */ }
      }
    }
    tryVoicePlay();
  }

  function haltVoice(clear) {
    if (!audio) return;
    try { audio.pause(); } catch (err) { /* ignore */ }
    voicePlayPending = false;
    if (clear) {
      voiceLoaded = null;
      voiceBlocked = false;
      try { audio.removeAttribute('src'); audio.load(); } catch (err) { /* ignore */ }
    }
  }

  /* which clip (if any) should be speaking at chapterElapsed */
  function voiceCueNow() {
    if (!voiceOn || !active || paused || completed) return null;
    const ch = chapters[chapterIdx];
    if (!ch || !ch.cues) return null;
    for (let i = 0; i < ch.cues.length; i++) {
      const cue = ch.cues[i];
      const end = cue.at + clipMs(cue.id) + CUE_PAD;
      if (chapterElapsed >= cue.at && chapterElapsed < end) {
        return { id: cue.id, offset: Math.max(0, (chapterElapsed - cue.at) / 1000) };
      }
    }
    return null;
  }

  function tryVoicePlay() {
    if (!audio || voicePlayPending || voiceBlocked) return;
    let p;
    try { p = audio.play(); } catch (err) {
      voiceBlocked = true;
      voiceOn = false;
      updateVoiceUI();
      return;
    }
    if (p && typeof p.then === 'function') {
      voicePlayPending = true;
      p.then(() => { voicePlayPending = false; }).catch((err) => {
        voicePlayPending = false;
        if (err && err.name === 'AbortError') return;
        if (err && err.name === 'NotAllowedError') {
          voiceBlocked = true;
          voiceOn = false;
          updateVoiceUI();
        }
      });
    }
  }

  function voiceSync() {
    if (!audioSupported) return;
    const target = voiceCueNow();
    if (!voiceOn || !target) {
      if (audio && !audio.paused) { try { audio.pause(); } catch (err) { /* ignore */ } }
      return;
    }
    const a = getAudio();
    if (!a) return;
    if (voiceLoaded !== target.id) {
      voiceLoaded = target.id;
      voicePlayPending = false;
      voiceBlocked = false;
      try { a.pause(); } catch (err) { /* ignore */ }
      a.src = AUDIO_BASE + target.id + '.mp3';
      a.load();
      if (a.readyState >= 1) startClipAt(a, target.offset);
      else tryVoicePlay();  /* stay inside the click gesture so autoplay is allowed */
      return;
    }
    if (a.readyState < 1) return;
    if (a.ended || (a.duration && a.currentTime >= a.duration - 0.05)) return;
    if (a.paused) {
      if (Math.abs(a.currentTime - target.offset) > 0.8) {
        voiceLastSeek = performance.now();
        try { a.currentTime = target.offset; } catch (err) { /* ignore */ }
      }
      tryVoicePlay();
    } else {
      /* playback drifts at most a few frames; only correct a real desync,
         never repeatedly while a seek is already settling */
      const drift = a.currentTime - target.offset;
      if (Math.abs(drift) > 1.0 && !a.seeking && performance.now() - voiceLastSeek > 2500) {
        voiceLastSeek = performance.now();
        try { a.currentTime = target.offset; } catch (err) { /* ignore */ }
      }
    }
  }

  function toggleVoice() {
    if (!audioSupported) return;
    voiceBlocked = false;
    voiceOn = !voiceOn;
    saveVoicePref(voiceOn);
    updateVoiceUI();
    if (!voiceOn) {
      haltVoice(false);
      return;
    }
    voiceSync();
  }

  /* ---------------- chapters ---------------- */
  function buildChapters() {
    const d = clipMs;

    const c1b1 = d('01-1') + GAP;
    const c1Dur = c1b1 + d('01-2') + TAIL;

    const c2b1 = d('02-1') + GAP;
    const c2b2 = c2b1 + d('02-2') + GAP;
    const c2Dur = c2b2 + d('02-3') + TAIL;

    const c3b1 = d('03-1') + GAP;
    const c3b2 = c3b1 + d('03-2') + 900;
    const c3Dur = c3b2 + d('03-3') + TAIL;

    const c4b1 = d('04-1') + GAP;
    const c4b2 = c4b1 + d('04-2') + GAP;
    const c4b3 = c4b2 + d('04-3') + GAP;
    const c4Dur = c4b3 + d('04-4') + TAIL;

    const c5b1 = d('05-1') + GAP;
    const c5b2 = c5b1 + d('05-2') + GAP;
    const c5b3 = c5b2 + d('05-3') + GAP;
    const c5Dur = c5b3 + d('05-4') + TAIL;

    const c6b1 = d('06-1') + GAP;
    const c6b2 = c6b1 + d('06-2') + GAP;
    const c6b3 = c6b2 + d('06-3') + GAP;
    const c6b4 = c6b3 + d('06-4') + GAP;
    const c6Dur = c6b4 + d('06-5') + TAIL;

    const c7b1 = d('07-1') + GAP;
    const c7Dur = c7b1 + d('07-2') + TAIL;

    return [
      {
        label: 'One rumour',
        duration: c1Dur,
        line: "Hi, I'm Seif. Watch one rumour sweep through ten thousand minds — and see the math behind it.",
        clip: '01-1',
        enter() {
          scrollToEl('#top');
          sayHero('Welcome to The Spread! One rumour, ten thousand minds — let me show you how it travels.', 'wave');
        },
        beats: [
          {
            at: c1b1,
            clip: '01-2',
            line: "Every mind is Ignorant, a Spreader, or a Stifler.",
            run() { sayHero("First, the crowd. Every mind starts in one of three states — let's meet them.", 'point'); }
          }
        ]
      },
      {
        label: 'Meet the cast',
        duration: c2Dur,
        line: "Everyone starts Ignorant: 9,990 people who haven't heard a thing. Only ten seeds know the rumour.",
        clip: '02-1',
        enter() {
          scrollToEl('.cast-stage-wrap');
          selectCast('s');
        },
        beats: [
          {
            at: c2b1,
            clip: '02-2',
            line: "Spreaders share it, creating new spreaders every day.",
            run() { selectCast('i'); }
          },
          {
            at: c2b2,
            clip: '02-3',
            line: "Then they lose interest and become Stiflers — informed, but quiet.",
            run() { selectCast('r'); }
          }
        ]
      },
      {
        label: 'Run the outbreak',
        duration: c3Dur,
        line: "Back to baseline: beta 0.4, gamma 0.1, so R-naught equals 4. Here comes the wave.",
        clip: '03-1',
        enter() {
          if (reduceMotion) scrollToEl('.lab-readout');
          else if (fitsLabStage()) scrollToEl('.lab-arena');
          else scrollToEl('.lab-guide-top', 8);
          const L = labApi();
          if (!L) return;
          L.setDials(0.4, 0.1, {
            start: false, instant: true, pose: 'point',
            line: { pose: 'point', text: "Back to baseline: β = 0.40, γ = 0.10, so R₀ = 4.00. Ten seeds, ten thousand minds — here comes the wave." }
          });
          if (reduceMotion) {
            L.jumpTo(60, { factCheckAt: 15, instant: true });
          } else {
            L.setSpeed(1);
            L.jumpTo(3.5, { instant: true });
            L.run();
          }
        },
        beats: [
          {
            at: c3b1,
            clip: '03-2',
            line: "Fact-check mid-run: gamma jumps to 0.5, R-naught drops to 0.8 — watch the curve bend down.",
            run() {
              if (reduceMotion) return;
              const L = labApi();
              if (L) {
                L.dropFactCheck();
                L.setSpeed(4);
              }
              scrollToEl('.lab-readout');
            }
          },
          {
            at: c3b2,
            clip: '03-3',
            line: "It bends the curve, but not before the rumour has taken hold. Timing is everything."
          }
        ]
      },
      {
        label: 'The tipping point',
        duration: c4Dur,
        line: "R-naught is how many new spreaders each spreader creates. At 2.5, about 89% of the crowd hears it.",
        clip: '04-1',
        enter() {
          scrollToEl('.dial-wrap', 48);
          setR0(2.5);
        },
        beats: [
          {
            at: c4b1,
            clip: '04-2',
            line: "Drop it to 0.95 — just below one — and the chain fizzles out.",
            run() { setR0(0.95); }
          },
          {
            at: c4b2,
            clip: '04-3',
            line: "Cross to 1.05 and it tips over — but only barely.",
            run() { setR0(1.05); }
          },
          {
            at: c4b3,
            clip: '04-4',
            line: "At R-naught 4, 98% of the crowd hears it. Same three rules — only the ratio changed.",
            run() { setR0(4); }
          }
        ]
      },
      {
        label: 'The evidence',
        duration: c5Dur,
        line: "Double the spread rate and fake news peaks at 6,152 spreaders, reaching 99% of the crowd.",
        clip: '05-1',
        enter() {
          scrollEvidence();
          selectChannel('fakenews', { silent: true, duration: 1500 });
        },
        beats: [
          {
            at: c5b1,
            clip: '05-2',
            line: "A fact-check from day zero stops it at just 49 people.",
            run() { selectChannel('factcheck', { silent: true, duration: 1500 }); }
          },
          {
            at: c5b2,
            clip: '05-3',
            line: "Slower spread still fizzles out — only 20 people ever hear it.",
            run() { selectChannel('dieout', { silent: true, duration: 1500 }); }
          },
          {
            at: c5b3,
            clip: '05-4',
            line: "R-naught equals 3 still goes viral: 81% hear it in 60 days, and 94% in a year.",
            run() { selectChannel('viral', { silent: true, duration: 1500 }); }
          }
        ]
      },
      {
        label: 'The math',
        duration: c6Dur,
        line: "Three equations run the show. S drains at minus beta S I over N.",
        clip: '06-1',
        enter() {
          if (fitsRoom($('.math-grid'))) scrollToEl('.math-grid');
          else scrollToEl('.equation-sheet');
          selectEq('s');
        },
        beats: [
          {
            at: c6b1,
            clip: '06-2',
            line: "Spreaders rise by beta S I over N, and fall by gamma I.",
            run() { selectEq('i'); }
          },
          {
            at: c6b2,
            clip: '06-3',
            line: "Stiflers accumulate at gamma I — everyone the rumour ever reached.",
            run() { selectEq('r'); }
          },
          {
            at: c6b3,
            clip: '06-4',
            line: "We solved it with RK4. Euler at a one-day step overshoots the peak and peaks late.",
            run() {
              scrollToEl('#solverCard');
              setSolver('euler', 1);
            }
          },
          {
            at: c6b4,
            clip: '06-5',
            line: "RK4 at the same step lands right on the fine reference.",
            run() { setSolver('rk4', 1); }
          }
        ]
      },
      {
        label: 'That’s a wrap',
        duration: c7Dur,
        line: "That's the show: three equations, one threshold, and a crowd that only spreads what we carry. Now go run your own outbreak — or read the report.",
        clip: '07-1',
        enter() {
          scrollCredits();
          const guide = $('#guideCredits');
          if (guide) guide.dataset.pose = 'wave';
        },
        beats: [
          {
            at: c7b1,
            clip: '07-2',
            line: "And remember: when R-naught is above one, hold on to your megaphone — and check before you share.",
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
    voiceSync();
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
    haltVoice(false);
    const ch = chapters[chapterIdx];
    if (dom.chapter) dom.chapter.textContent = `${pad2(chapterIdx + 1)} / ${pad2(chapters.length)} · ${ch.label}`;
    setLine(ch.line, true);
    updateProgress();
    updateControls();
    try { ch.enter(); } catch (err) { if (window.console) console.error(err); }
    voiceSync();
    lastNow = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function completeStory() {
    cancelAnimationFrame(rafId); rafId = 0;
    completed = true;
    paused = false;
    haltVoice(true);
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
      voiceSync();
    } else {
      lastNow = performance.now();
      voiceSync();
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
    haltVoice(true);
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
    dom.voice = $('#storyVoice');
    if (!dom.prev || !dom.toggle || !dom.next || !dom.exit) return;

    chapters = buildChapters();
    chapters.forEach((ch) => {
      const cues = [];
      if (ch.clip) cues.push({ id: ch.clip, at: 0 });
      ch.beats.forEach((beat) => { if (beat.clip) cues.push({ id: beat.clip, at: beat.at }); });
      ch.cues = cues.sort((a, b) => a.at - b.at);
    });
    totalMs = chapters.reduce((sum, ch) => sum + ch.duration, 0) || 1;

    voiceOn = readVoicePref();
    if (!audioSupported) { voiceOn = false; voiceBlocked = true; }
    updateVoiceUI();

    if (dom.startBtn) dom.startBtn.addEventListener('click', start);
    dom.prev.addEventListener('click', prev);
    dom.toggle.addEventListener('click', toggle);
    dom.next.addEventListener('click', next);
    dom.exit.addEventListener('click', exit);
    if (dom.voice) dom.voice.addEventListener('click', toggleVoice);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && active && !paused && !completed) setPaused(true);
    });
    window.addEventListener('pagehide', () => { if (audio) { try { audio.pause(); } catch (err) { /* ignore */ } } });

    ready = true;
  }

  window.Story = {
    init,
    start,
    exit,
    toggle,
    next,
    prev,
    isActive() { return active; },
    isVoiceOn() { return voiceOn; },
    getVoiceState() {
      return {
        supported: audioSupported,
        on: voiceOn,
        blocked: voiceBlocked,
        clip: voiceLoaded,
        currentTime: audio ? Math.round(audio.currentTime * 100) / 100 : 0,
        paused: audio ? audio.paused : true,
        readyState: audio ? audio.readyState : 0,
        duration: audio && isFinite(audio.duration) ? Math.round(audio.duration * 100) / 100 : 0
      };
    }
  };
})();
