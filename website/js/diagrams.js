(function () {
  const prefersReducedMotion =
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initDiagramTabs() {
    const tabs = Array.from(document.querySelectorAll('[data-diagram-tab]'));
    const views = Array.from(document.querySelectorAll('[data-diagram-view]'));
    if (!tabs.length) return;

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        const target = tab.getAttribute('data-diagram-tab');
        tabs.forEach(function (btn) {
          const active = btn === tab;
          btn.classList.toggle('is-selected', active);
          btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        views.forEach(function (view) {
          view.hidden = view.getAttribute('data-diagram-view') !== target;
        });
      });
    });
  }

  function initWirePackets() {
    const diagramCard = document.getElementById('system-diagram-card');
    if (!diagramCard) return;

    const packets = Array.from(diagramCard.querySelectorAll('[data-packet-path]'));
    if (!packets.length) return;

    // Park each packet at the middle of its wire (used as-is when motion is reduced).
    packets.forEach(function (p) {
      const path = diagramCard.querySelector('#' + p.getAttribute('data-packet-path'));
      if (!path || typeof path.getTotalLength !== 'function') return;
      const mid = path.getPointAtLength(path.getTotalLength() / 2);
      p.setAttribute('cx', mid.x.toFixed(1));
      p.setAttribute('cy', mid.y.toFixed(1));
    });

    if (prefersReducedMotion) return;

    const specs = packets
      .map(function (pkt, idx) {
        const pathId = pkt.getAttribute('data-packet-path');
        const pathEl = diagramCard.querySelector('#' + pathId);
        if (!pathEl || typeof pathEl.getTotalLength !== 'function') return null;
        return {
          pkt: pkt,
          path: pathEl,
          len: pathEl.getTotalLength(),
          speed: Number(pkt.getAttribute('data-speed') || 0.28),
          offset: (idx * 0.23) % 1
        };
      })
      .filter(Boolean);

    let inView = false;
    let rafId = null;
    let lastTime = 0;

    function step(now) {
      if (!inView || document.hidden) {
        rafId = null;
        return;
      }
      if (!lastTime) lastTime = now;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      specs.forEach(function (item) {
        if (item.pkt.closest('[hidden]')) return;
        item.offset = (item.offset + dt * item.speed) % 1;
        const pt = item.path.getPointAtLength(item.offset * item.len);
        item.pkt.setAttribute('cx', pt.x.toFixed(1));
        item.pkt.setAttribute('cy', pt.y.toFixed(1));
      });

      rafId = requestAnimationFrame(step);
    }

    function start() {
      if (rafId !== null || !inView || document.hidden) return;
      lastTime = 0;
      rafId = requestAnimationFrame(step);
    }

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            inView = entry.isIntersecting;
            if (inView) start();
          });
        },
        { threshold: 0.1 }
      );
      io.observe(diagramCard);
    } else {
      inView = true;
      start();
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && inView) start();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initDiagramTabs();
    initWirePackets();
  });
})();
