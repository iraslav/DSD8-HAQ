(function () {
  'use strict';

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initScrollProgressAndIndex() {
    const bar = document.getElementById('scroll-progress-bar');
    const sections = Array.prototype.slice.call(document.querySelectorAll('main > section[id]'));
    const navLinks = Array.prototype.slice.call(document.querySelectorAll('.site-nav__link'));
    const indexLinks = Array.prototype.slice.call(document.querySelectorAll('.section-index__item'));
    let ticking = false;

    function updateProgress() {
      ticking = false;
      if (!bar) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      bar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    }

    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(updateProgress); }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    updateProgress();

    if ('IntersectionObserver' in window && sections.length) {
      const navIds = new Set(navLinks.map(function (a) { return a.getAttribute('href'); }));
      const activeObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            const href = '#' + entry.target.getAttribute('id');
            // Sections without a top-nav link (e.g. #process) highlight the nearest earlier one.
            let navHref = href;
            if (!navIds.has(href)) {
              const idx = sections.indexOf(entry.target);
              for (let i = idx; i >= 0; i--) {
                const h = '#' + sections[i].id;
                if (navIds.has(h)) { navHref = h; break; }
              }
            }
            navLinks.forEach(function (a) {
              const on = a.getAttribute('href') === navHref && navHref !== '#intro';
              a.classList.toggle('is-active', on);
              if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
            });
            indexLinks.forEach(function (a) {
              a.classList.toggle('is-active', a.getAttribute('href') === href);
            });
          });
        },
        { rootMargin: '-35% 0px -55% 0px', threshold: 0 }
      );
      sections.forEach(function (sec) { activeObserver.observe(sec); });
    }
  }

  function initStatCountUps() {
    const statEls = Array.prototype.slice.call(document.querySelectorAll('[data-count-target]'));
    if (!statEls.length) return;

    function fmt(n) {
      return n >= 1000 ? n.toLocaleString('en-US').replace(/,/g, ' ') : String(n);
    }

    function setFinal(el) {
      const target = Number(el.getAttribute('data-count-target') || 0);
      el.textContent = fmt(target) + (el.getAttribute('data-count-suffix') || '');
    }

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      statEls.forEach(setFinal);
      return;
    }

    const observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          observer.unobserve(el);
          const target = Number(el.getAttribute('data-count-target') || 0);
          const suffix = el.getAttribute('data-count-suffix') || '';
          const start = performance.now();
          const duration = 1000;
          function tick(now) {
            const t = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            el.textContent = fmt(Math.round(target * eased)) + suffix;
            if (t < 1) requestAnimationFrame(tick);
            else setFinal(el);
          }
          requestAnimationFrame(tick);
        });
      },
      { threshold: 0.4 }
    );
    statEls.forEach(function (el) { observer.observe(el); });
  }

  // Scroll reveals: one IntersectionObserver, CSS transitions do the motion.
  function initReveals() {
    const revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      revealEls.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    const io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          io.unobserve(el);
          const delay = Number(el.getAttribute('data-stagger') || 0) * 90;
          el.style.transitionDelay = delay + 'ms';
          el.classList.add('is-visible');
          // Clear the delay so later hover/state transitions are not slowed down.
          setTimeout(function () { el.style.transitionDelay = ''; }, delay + 900);
        });
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
    );
    revealEls.forEach(function (el) { io.observe(el); });
  }

  function setDevFlowState(litCount, total) {
    const steps = document.querySelectorAll('.dev-step');
    const label = document.getElementById('dev-flow-progress');
    const meter = document.getElementById('dev-flow-meter-fill');
    steps.forEach(function (s, i) { s.classList.toggle('is-lit', i < litCount); });
    if (label) label.textContent = litCount >= total ? total + ' / ' + total + ' steps' : 'Step ' + litCount + ' of ' + total;
    if (meter) meter.style.transform = 'scaleX(' + (litCount / total).toFixed(3) + ')';
  }

  function initDevFlowFallback() {
    const steps = document.querySelectorAll('.dev-step');
    if (!steps.length) return;
    const viewport = document.getElementById('dev-flow-viewport');
    // On touch / narrow screens the track scrolls horizontally: light steps as they come into view.
    if (!prefersReducedMotion && viewport && 'IntersectionObserver' in window && viewport.scrollWidth > viewport.clientWidth + 20) {
      let maxLit = 1;
      setDevFlowState(1, steps.length);
      const io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          const idx = Array.prototype.indexOf.call(steps, en.target) + 1;
          if (idx > maxLit) { maxLit = idx; setDevFlowState(maxLit, steps.length); }
        });
      }, { root: viewport, threshold: 0.6 });
      steps.forEach(function (s) { io.observe(s); });
      return;
    }
    setDevFlowState(steps.length, steps.length);
  }

  function initSmoothAnchors() {
    document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
      anchor.addEventListener('click', function (e) {
        const href = anchor.getAttribute('href');
        if (!href || href === '#') return;
        const target = document.querySelector(href);
        if (!target) return;
        e.preventDefault();
        const reveal = target.closest('details:not([open])');
        if (reveal) reveal.open = true;
        // Native smooth scrolling runs on the compositor; sections and cards
        // carry scroll-margin-top so they land below the sticky nav.
        target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
        // Move focus for keyboard and screen-reader users without a second jump.
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        try { target.focus({ preventScroll: true }); } catch (_) { target.focus(); }
        if (history.replaceState) history.replaceState(null, '', href);
      });
    });
  }

  function initGSAP() {
    if (prefersReducedMotion) {
      initDevFlowFallback();
      return;
    }

    // No smooth-scroll library: wheel and touchpad scrolling stay native
    // (compositor-driven), which is what keeps scrolling responsive.

    if (!window.gsap || !window.ScrollTrigger) {
      initDevFlowFallback();
      return;
    }

    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    gsap.registerPlugin(ScrollTrigger);

    // Subtle hero image parallax
    const heroImg = document.getElementById('hero-board-img');
    const heroSection = document.getElementById('intro');
    if (heroImg && heroSection) {
      gsap.fromTo(heroImg, { y: -12 }, {
        y: 18,
        ease: 'none',
        scrollTrigger: { trigger: heroSection, start: 'top top', end: 'bottom top', scrub: true }
      });
    }

    // Pinned horizontal development flow on desktop
    const pinWrap = document.getElementById('dev-flow-pin');
    const viewport = document.getElementById('dev-flow-viewport');
    const track = document.getElementById('dev-flow-track');
    const steps = document.querySelectorAll('.dev-step');

    const mm = gsap.matchMedia();
    mm.add('(min-width: 1024px)', function () {
      if (!pinWrap || !viewport || !track || !steps.length) return;
      viewport.style.overflowX = 'hidden';
      const getMaxShift = function () { return Math.max(0, track.scrollWidth - viewport.clientWidth); };
      if (getMaxShift() <= 20) { setDevFlowState(steps.length, steps.length); return; }
      const tween = gsap.to(track, {
        x: function () { return -getMaxShift(); },
        ease: 'none',
        scrollTrigger: {
          trigger: pinWrap,
          pin: true,
          pinSpacing: true,
          anticipatePin: 1,
          scrub: true,
          start: 'top 96px',
          end: function () { return '+=' + (getMaxShift() + 360); },
          invalidateOnRefresh: true,
          onUpdate: function (self) {
            const lit = Math.max(1, Math.min(steps.length, Math.ceil(self.progress * steps.length)));
            setDevFlowState(lit, steps.length);
          }
        }
      });
      return function () {
        tween.scrollTrigger && tween.scrollTrigger.kill();
        tween.kill();
        gsap.set(track, { clearProps: 'transform' });
        viewport.style.overflowX = '';
      };
    });
    mm.add('(max-width: 1023px)', function () { initDevFlowFallback(); });

    window.dsd8RefreshScroll = function () { ScrollTrigger.refresh(); };
    // Late-loading images and fonts change the layout under pinned sections.
    window.addEventListener('load', function () { ScrollTrigger.refresh(); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initScrollProgressAndIndex();
    initStatCountUps();
    initReveals();
    initSmoothAnchors();
    // GSAP is a deferred CDN script that run before DOMContentLoaded; if
    // the CDN is unreachable the fallbacks keep everything usable.
    initGSAP();
  });
})();
