/* ==========================================================================
   THE SPREAD — page orchestration
   Header, reveals, dock commentary, the cast tabs, the equation sheet,
   credits confetti, and wiring for the lab + experiment modules.
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* small programmatic hooks so the guided story can drive page widgets */
  const pageApi = {};

  function restartClass(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  /* ======================================================================
     HEADER + MOBILE DRAWER
     ====================================================================== */
  function initHeader() {
    const toggle = $('#menuToggle');
    const nav = $('#mainNav');
    const header = $('#siteHeader');
    if (!toggle || !nav) return;
    const label = toggle.querySelector('.menu-label');

    const setOpen = (open) => {
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      if (label) label.textContent = open ? 'Close' : 'Menu';
    };
    toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
    nav.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (link) setOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) { setOpen(false); toggle.focus(); }
    });
    document.addEventListener('click', (e) => {
      if (!nav.classList.contains('is-open')) return;
      if (nav.contains(e.target) || toggle.contains(e.target)) return;
      setOpen(false);
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1020 && nav.classList.contains('is-open')) setOpen(false);
    });
    return { header, setOpen };
  }

  /* ======================================================================
     HERO + CREDITS HOSTS (manually mounted)
     ====================================================================== */
  const hosts = {};
  function initHosts() {
    const heroEl = $('#guideHero');
    const heroBubble = $('#heroBubble');
    if (heroEl && heroBubble) {
      hosts.hero = window.Guide.mount(heroEl, {
        pose: 'wave',
        bubble: heroBubble,
        clickLabel: 'Click Seif for another line',
        lines: [
          { pose: 'shout', text: 'One rumour, ten thousand minds. Stick with me — by the end you\'ll call the next viral thing before it happens.' },
          { pose: 'think', text: 'R-zero equals beta over gamma. Remember that. It is the whole plot.' },
          { pose: 'cheer', text: 'You clicked me! Now go press Run the outbreak — that\'s where the real fun is.' },
          { pose: 'chill', text: 'Relax, I\'m a cartoon. I\'ve got nowhere to be. The rumour, on the other hand...' }
        ]
      });
      window.Guide.say(heroBubble, 'Welcome to The Spread! I\'m Seif, your host. Three equations, ten thousand minds — let\'s see how far a rumour gets.', { instant: true });
      if (!reduceMotion) {
        setTimeout(() => {
          if (!heroBubble.classList.contains('is-speaking')) {
            window.Guide.say(heroBubble, 'Welcome to The Spread! I\'m Seif, your host. Three equations, ten thousand minds — let\'s see how far a rumour gets.');
          }
        }, 700);
      }
    }

    const creditsEl = $('#guideCredits');
    const creditsBubble = $('#creditsBubble');
    if (creditsEl && creditsBubble) {
      hosts.credits = window.Guide.mount(creditsEl, {
        pose: 'wave',
        bubble: creditsBubble,
        clickLabel: 'Click Seif for another line',
        lines: [
          { pose: 'wave', text: 'That\'s the show! Go on, open the report — the full write-up is worth it.' },
          { pose: 'shield', text: 'Remember: R-zero above one, hold on to your megaphone.' },
          { pose: 'chill', text: 'Thanks for watching. Now go check something before you share it.' }
        ]
      });
      window.Guide.say(creditsBubble, 'That\'s a wrap! If you remember one thing, make it this: check before you share.', { instant: true });
    }
  }

  /* ======================================================================
     01 · CAST TABS
     ====================================================================== */
  const CAST = {
    s: {
      letter: 'S', name: 'Ignorant', sub: 'Hasn\'t heard it yet', big: '9,990', small: 'at day zero', pose: 'think',
      line: 'Hi, I\'m Ignorant — don\'t take it personally. At day zero there are 9,990 of us. We haven\'t heard a thing... yet.'
    },
    i: {
      letter: 'I', name: 'Spreader', sub: 'Sharing right now', big: '10', small: 'at day zero', pose: 'shout',
      line: 'I\'m a Spreader! I heard it and now I can\'t stop passing it on. Only ten of us start the chain, and each of us creates β·S/N new spreaders every day.'
    },
    r: {
      letter: 'R', name: 'Stifler', sub: 'Knows it, moved on', big: '0', small: 'at day zero', pose: 'chill',
      line: 'I\'m a Stifler. I still know the rumour — I just stopped sharing it. Spreaders retire here at rate γ; at γ = 0.10 that takes ten days on average.'
    }
  };

  function initCast() {
    const tabs = $$('.cast-card');
    const guide = $('#guideCast');
    const bubble = $('#castBubble');
    const plate = $('#castNameplate');
    const stage = $('#castStage');
    if (!tabs.length || !guide || !bubble || !plate) return;
    const npLetter = $('.np-letter', plate);
    const npName = $('.np-text b', plate);
    const npSub = $('.np-text small', plate);
    const npCount = $('.np-count b', plate);
    const npSmall = $('.np-count small', plate);

    function selectCast(key, opts) {
      opts = opts || {};
      const data = CAST[key] || CAST.s;
      tabs.forEach((tab) => {
        const on = tab.dataset.cast === key;
        tab.classList.toggle('is-active', on);
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
      });
      plate.dataset.cast = key;
      if (stage) stage.dataset.cast = key;
      npLetter.textContent = data.letter;
      npName.textContent = data.name;
      npSub.textContent = data.sub;
      npCount.textContent = data.big;
      npSmall.textContent = data.small;
      guide.dataset.pose = data.pose;
      if (!opts.silent) restartClass(plate, 'is-pop');
      window.Guide.say(bubble, data.line, { instant: !!opts.silent });
    }

    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => selectCast(tab.dataset.cast));
      tab.addEventListener('keydown', (e) => {
        let next = -1;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next > -1) {
          e.preventDefault();
          tabs[next].focus();
          selectCast(tabs[next].dataset.cast);
        }
      });
    });

    selectCast('s', { silent: true });
    pageApi.selectCast = selectCast;
  }

  /* ======================================================================
     05 · EQUATION SHEET
     ====================================================================== */
  const EQUATIONS = {
    s: {
      kicker: 'S · Ignorant', title: 'The fuel that drains away', pose: 'think',
      body: 'New spreaders appear whenever a Spreader meets an Ignorant person. The rate β·S·I/N scales with both groups, and every conversion leaves S — so this curve only falls.',
      line: 'S is the fuel. The more Spreaders mix with Ignorant people, the faster S drains away — that\'s why dS/dt carries a minus sign.'
    },
    i: {
      kicker: 'I · Spreader', title: 'The main character', pose: 'shout',
      body: 'dI/dt is the punchline: βSI/N people catch the rumour and start sharing, while γI spreaders lose interest and stop. At day zero, growth happens whenever βS/N > γ — which is exactly R₀ > 1.',
      line: 'I\'m the main character! New spreaders pour in at β·S·I/N and retire at γ·I. The peak is the day those two flows balance.'
    },
    r: {
      kicker: 'R · Stifler', title: 'The scoreboard', pose: 'chill',
      body: 'Every day γI spreaders retire into R. Nobody leaves R, so dR/dt simply counts up — and R(60) is the total number of people the rumour ever reached.',
      line: 'R is the scoreboard. Every spreader lands here eventually, so R at day 60 is exactly how many people heard the rumour.'
    }
  };

  function initMath() {
    const rows = $$('.eq-row');
    const guide = $('#guideMath');
    const bubble = $('#mathBubble');
    const kicker = $('#mathTermKicker');
    const title = $('#mathTermTitle');
    const body = $('#mathTermBody');
    const card = $('#mathTermCard');
    if (!rows.length || !guide || !bubble || !card) return;

    function selectEq(key, opts) {
      opts = opts || {};
      const data = EQUATIONS[key] || EQUATIONS.s;
      rows.forEach((row) => {
        const on = row.dataset.eq === key;
        row.classList.toggle('is-active', on);
        row.setAttribute('aria-selected', on ? 'true' : 'false');
        row.tabIndex = on ? 0 : -1;
      });
      kicker.textContent = data.kicker;
      title.textContent = data.title;
      body.textContent = data.body;
      guide.dataset.pose = data.pose;
      if (!opts.silent) restartClass(card, 'is-text-pop');
      window.Guide.say(bubble, data.line, { instant: !!opts.silent });
    }

    rows.forEach((row, i) => {
      row.addEventListener('click', () => selectEq(row.dataset.eq));
      row.addEventListener('keydown', (e) => {
        let next = -1;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (i + 1) % rows.length;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (i - 1 + rows.length) % rows.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = rows.length - 1;
        if (next > -1) {
          e.preventDefault();
          rows[next].focus();
          selectEq(rows[next].dataset.eq);
        }
      });
    });

    selectEq('s', { silent: true });
    pageApi.selectEq = selectEq;

    /* copy code */
    const copyBtn = $('#copyCode');
    const codeEl = $('.code-block code');
    if (copyBtn && codeEl) {
      copyBtn.setAttribute('aria-live', 'polite');
      let timer = 0;
      const done = (ok) => {
        copyBtn.textContent = ok ? 'Copied ✓' : 'Press Ctrl+C';
        copyBtn.classList.toggle('is-copied', ok);
        clearTimeout(timer);
        timer = setTimeout(() => { copyBtn.textContent = 'Copy code'; copyBtn.classList.remove('is-copied'); }, 1800);
      };
      copyBtn.addEventListener('click', () => {
        const text = codeEl.textContent;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(() => done(true)).catch(() => done(false));
        } else {
          const ta = document.createElement('textarea');
          ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          let ok = false;
          try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
          ta.remove();
          done(ok);
        }
      });
    }
  }

  /* ======================================================================
     06 · CREDITS CONFETTI
     ====================================================================== */
  function initConfetti() {
    const sky = $('#creditsConfetti');
    if (!sky || reduceMotion) return;
    const palette = ['#101820', '#FF5A36', '#2F4BFF', '#CDEFE0', '#FFF6E4', '#FFC93C'];
    const shapes = ['', '', 'round', 'strip'];
    let html = '';
    for (let i = 0; i < 30; i++) {
      const color = palette[i % palette.length];
      const shape = shapes[i % shapes.length];
      const left = (3 + Math.random() * 94).toFixed(1);
      const dur = (6.5 + Math.random() * 5.5).toFixed(2);
      const delay = (-Math.random() * 11).toFixed(2);
      const drift = Math.round((Math.random() - 0.5) * 150);
      const spin = Math.round(360 + Math.random() * 680);
      html += `<i class="confetti-piece ${shape}" style="left:${left}%;background:${color};--dur:${dur}s;--delay:${delay}s;--drift:${drift}px;--spin:${spin}deg"></i>`;
    }
    sky.innerHTML = html;
  }

  /* ======================================================================
     SCROLL ORCHESTRATION: progress, active nav, dock commentary
     ====================================================================== */
  function initScroll() {
    const progress = $('#pageProgress');
    const header = $('#siteHeader');
    const dock = $('#guideDock');
    const dockBubble = $('#dockBubble');
    const dockText = $('#dockText');
    const dockAvatar = $('#dockAvatar');
    const dockClose = $('#dockClose');
    const navLinks = $$('.main-nav .nav-link');
    const sectionIds = ['cast', 'lab', 'threshold', 'evidence', 'math', 'credits'];
    const sections = sectionIds.map((id) => ({ id, el: document.getElementById(id) })).filter((s) => s.el);
    const credits = $('#credits');

    const DOCK_FALLBACK = {
      cast: 'Three states, one crowd. Go on, click each guest — they each have something to say.',
      lab: 'My favourite part. Change the dials, drop a fact-check — I\'ll react live.',
      threshold: 'One number decides everything. Drag the dial across 1 and watch what happens.',
      evidence: 'Five runs, zero hand-waving. Flip through the channels — I\'ll give you the verdict.',
      math: 'Three equations. That\'s the whole show — tap a line and I\'ll walk you through it.',
      credits: ''
    };

    let activeId = '';
    let dockMsg = '';
    let creditsSpoken = false;
    let dockPinned = false;
    let dockHover = false;
    let dockCollapseTimer = 0;

    function clearDockTimer() {
      clearTimeout(dockCollapseTimer);
      dockCollapseTimer = 0;
    }

    function setDockMessage(text) {
      if (!text || text === dockMsg || !dockText) return;
      dockMsg = text;
      dockText.textContent = text;
      if (dockBubble) restartClass(dockBubble, 'is-pop');
    }

    function setDockOpen(open) {
      if (!dock) return;
      dock.dataset.open = open ? 'true' : 'false';
      if (!open) clearDockTimer();
      if (dockAvatar) {
        dockAvatar.setAttribute('aria-expanded', open ? 'true' : 'false');
        dockAvatar.setAttribute('aria-label', open ? 'Hide Seif\'s commentary' : 'Show Seif\'s commentary');
      }
    }

    /* the commentary bubble pops in, then folds away so it never sits on top of the content */
    function scheduleDockCollapse(delay) {
      clearDockTimer();
      if (dockPinned || dockHover || !dock) return;
      dockCollapseTimer = setTimeout(() => {
        if (!dockPinned && !dockHover) setDockOpen(false);
      }, delay == null ? 7000 : delay);
    }

    if (dock) {
      dock.addEventListener('pointerenter', () => { dockHover = true; clearDockTimer(); });
      dock.addEventListener('pointerleave', () => {
        dockHover = false;
        if (dock.dataset.open === 'true') scheduleDockCollapse(2800);
      });
    }
    if (dockAvatar && dock) {
      dockAvatar.addEventListener('click', () => {
        const isOpen = dock.dataset.open === 'true';
        dockPinned = !isOpen;
        setDockOpen(!isOpen);
      });
    }
    if (dockClose && dock) {
      dockClose.addEventListener('click', () => {
        dockPinned = false;
        setDockOpen(false);
      });
    }

    let ticking = false;

    function update() {
      ticking = false;
      const y = window.scrollY || window.pageYOffset || 0;
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, y / max));
      if (progress) progress.style.transform = `translateX(${(-100 + p * 100).toFixed(2)}%)`;
      if (header) header.classList.toggle('is-scrolled', y > 8);

      /* active section */
      const probe = y + window.innerHeight * 0.42;
      let current = '';
      sections.forEach((s) => {
        const top = s.el.getBoundingClientRect().top + y;
        if (probe >= top) current = s.id;
      });
      if (current !== activeId) {
        activeId = current;
        navLinks.forEach((a) => {
          a.classList.toggle('is-current', a.getAttribute('href') === '#' + current);
        });
        if (current && DOCK_FALLBACK[current] !== undefined) {
          const el = document.getElementById(current);
          const msg = (el && el.dataset.dock) || DOCK_FALLBACK[current];
          if (msg) {
            setDockMessage(msg);
            dockPinned = false;
            setDockOpen(true);
            scheduleDockCollapse(7000);
          }
        }
        if (current === 'credits') {
          if (credits) credits.classList.add('is-party');
          if (!creditsSpoken && hosts.credits) {
            creditsSpoken = true;
            const b = $('#creditsBubble');
            if (b) window.Guide.say(b, 'And that\'s a wrap! Thanks for spending a few minutes with our model. Click the report for the full story — and remember: check before you share.');
          }
        }
      }

      /* dock visibility: out of the hero, and not over the credits stage */
      if (dock) {
        const show = y > window.innerHeight * 0.5 && current !== '' && current !== 'credits';
        const want = show ? 'true' : 'false';
        if (dock.dataset.visible !== want) {
          dock.dataset.visible = want;
          if (!show) { dockPinned = false; setDockOpen(false); }
        }
      }
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    /* when credits leaves the viewport, stop running confetti */
    if (credits && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) credits.classList.remove('is-party');
          else if (activeId === 'credits') credits.classList.add('is-party');
        });
      }, { threshold: 0.05 });
      io.observe(credits);
    }

    update();
  }

  /* ======================================================================
     REVEAL ON SCROLL
     ====================================================================== */
  function initReveal() {
    const items = $$('[data-reveal]');
    if (!items.length) return;
    if (reduceMotion || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    /* stagger siblings inside the same parent */
    items.forEach((el) => {
      const sibs = el.parentElement ? Array.from(el.parentElement.children).filter((c) => c.hasAttribute && c.hasAttribute('data-reveal')) : [];
      const idx = sibs.indexOf(el);
      if (idx > 0) el.style.setProperty('--reveal-delay', Math.min(idx, 4) * 85 + 'ms');
    });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });
    items.forEach((el) => io.observe(el));
  }

  /* ======================================================================
     BOOT
     ====================================================================== */
  function init() {
    window.Page = pageApi;
    initHeader();
    window.Guide.mountAll(document);
    initHosts();
    initCast();
    initMath();
    initConfetti();
    if (window.Experiments && window.Experiments.init) window.Experiments.init();
    if (window.Lab && window.Lab.init) window.Lab.init();
    if (window.Solver && window.Solver.init) window.Solver.init();
    if (window.Story && window.Story.init) window.Story.init();
    initReveal();
    initScroll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
