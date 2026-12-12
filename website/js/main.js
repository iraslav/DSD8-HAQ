(function () {
  const prefersReducedMotion =
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initPillInteractions() {
    document.querySelectorAll('.pill-btn').forEach(function (btn) {
      btn.addEventListener('pointermove', function (e) {
        if (prefersReducedMotion) return;
        const rect = btn.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        btn.style.setProperty('--mx', x.toFixed(1) + 'px');
        btn.style.setProperty('--my', y.toFixed(1) + 'px');

        const nx = (x / rect.width - 0.5) * 2;
        const ny = (y / rect.height - 0.5) * 2;
        const tx = Math.max(-6, Math.min(6, nx * 6));
        const ty = Math.max(-6, Math.min(6, ny * 6));
        btn.style.setProperty('--tx', tx.toFixed(1) + 'px');
        btn.style.setProperty('--ty', ty.toFixed(1) + 'px');
      });

      btn.addEventListener('pointerleave', function () {
        btn.style.setProperty('--tx', '0px');
        btn.style.setProperty('--ty', '0px');
      });

      btn.addEventListener('click', function (e) {
        if (prefersReducedMotion) return;
        const rect = btn.getBoundingClientRect();
        const ripple = document.createElement('span');
        ripple.className = 'btn-ripple';
        const size = Math.max(rect.width, rect.height) * 0.6;
        ripple.style.width = size + 'px';
        ripple.style.height = size + 'px';
        ripple.style.left = (e.clientX ? e.clientX - rect.left : rect.width / 2) + 'px';
        ripple.style.top = (e.clientY ? e.clientY - rect.top : rect.height / 2) + 'px';
        btn.appendChild(ripple);
        window.setTimeout(function () {
          ripple.remove();
        }, 620);
      });
    });
  }

  function initComponentFilter() {
    const filterButtons = Array.from(document.querySelectorAll('[data-comp-filter]'));
    const cards = Array.from(document.querySelectorAll('#components .comp-card[data-group]'));
    if (!filterButtons.length || !cards.length) return;

    filterButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        const group = btn.getAttribute('data-comp-filter');
        filterButtons.forEach(function (b) {
          const active = b === btn;
          b.classList.toggle('is-selected', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        let shown = 0;
        cards.forEach(function (card) {
          card.hidden = group !== 'all' && card.getAttribute('data-group') !== group;
          if (!card.hidden) shown += 1;
        });
        const count = document.getElementById('comp-filter-count');
        if (count) count.textContent = 'Showing ' + shown + ' of ' + cards.length;
        if (typeof window.dsd8RefreshScroll === 'function') {
          window.dsd8RefreshScroll();
        }
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initPillInteractions();
    initComponentFilter();
  });
})();
