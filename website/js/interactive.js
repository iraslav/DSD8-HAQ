/* Page interactions: hero trace terminal, project pipeline, push replay,
   bring-up order, testbench replay, conformance diff, requirement filter,
   tabs, RSA latency calculator, performance bars, ASIC flow, figure lightbox,
   copy-to-clipboard, toast. All data comes from the README. */
(function () {
  'use strict';

  const reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // First ten retire-trace lines of T36 (README §7.2), with their instructions.
  const T36 = [
    ['0001 000 120d 1 1 0d 0 00 00 0000', 'LDI R1, 13'],
    ['0002 001 1407 1 2 07 0 00 00 0000', 'LDI R2, 7'],
    ['0003 002 1600 1 3 00 0 00 00 0000', 'LDI R3, 0'],
    ['0004 003 1801 1 4 01 0 00 00 0000', 'LDI R4, 1'],
    ['0005 004 1a00 1 5 00 0 00 00 0000', 'LDI R5, 0'],
    ['0006 005 b0a8 0 0 00 0 00 00 0010', 'CMP R2, R5'],
    ['0007 006 d00a 0 0 00 0 00 00 0010', 'BEQ 0x00A'],
    ['0008 007 46c8 1 3 0d 0 00 00 0000', 'ADD R3, R3, R1'],
    ['0009 008 54a0 1 2 06 0 00 00 0010', 'SUB R2, R2, R4'],
    ['0010 009 c004 0 0 00 0 00 00 0010', 'JMP 0x004']
  ];
  const TRACE_HEAD = 'seq  pc  ir   w a d  m ma md ZNCV';

  function whenVisible(el, cb, threshold) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { cb(); return; }
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { io.disconnect(); cb(); }
      });
    }, { threshold: threshold || 0.3 });
    io.observe(el);
  }

  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* ---------- Toast ---------- */
  let toastTimer = null;
  function toast(msg, isError) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    t.classList.toggle('is-error', !!isError);
    requestAnimationFrame(function () { t.classList.add('is-visible'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.remove('is-visible');
      setTimeout(function () { t.hidden = true; }, 260);
    }, 2200);
  }
  window.dsd8Toast = toast;

  /* ---------- Hero: live retire trace ---------- */
  function initHeroTrace() {
    const body = document.getElementById('hero-trace-body');
    const badge = document.getElementById('hero-trace-state');
    const verdict = document.getElementById('hero-trace-verdict');
    const leds = Array.prototype.slice.call(document.querySelectorAll('#hero-leds .led'));
    if (!body || !badge) return;
    if (reduceMotion) return; // keep the static, complete fallback

    const VISIBLE = 8;
    let idx = 0;
    let phase = 0; // 0 fetch, 1 exec, 2 wb
    let running = false;
    let timer = null;
    const states = [['fetch', 'FETCH'], ['exec', 'EXECUTE'], ['wb', 'WRITEBACK']];

    function render(withCaret) {
      const start = Math.max(0, idx - VISIBLE);
      let html = '<span class="tl-head">' + TRACE_HEAD + '</span>\n';
      for (let k = start; k < idx; k++) {
        const cls = k === idx - 1 ? 'tl-new' : '';
        html += '<span class="' + cls + '">' + T36[k][0] + '</span>  <span class="tl-cmt">' + escapeHtml(T36[k][1]) + '</span>\n';
      }
      if (withCaret) html += '<span class="tl-caret"></span>';
      body.innerHTML = html;
    }

    function setLeds(on) {
      const val = on ? 0x5b : 0;
      leds.forEach(function (l, k) { l.classList.toggle('is-on', !!(val & (1 << (7 - k)))); });
    }

    function step() {
      if (!running) return;
      const st = states[phase];
      badge.setAttribute('data-state', st[0]);
      badge.textContent = st[1];
      if (phase === 2) {
        idx += 1;
        render(true);
        if (idx >= T36.length) {
          verdict.textContent = 'golden ≡ DUT · … 51 instr · 153 cycles · LEDs = 0x5B = 91';
          setLeds(true);
          timer = setTimeout(function () {
            idx = 0;
            setLeds(false);
            verdict.textContent = 'running T36_multiply: 13 × 7 by repeated addition';
            phase = 0;
            render(true);
            timer = setTimeout(step, 600);
          }, 4200);
          return;
        }
      }
      phase = (phase + 1) % 3;
      timer = setTimeout(step, phase === 0 ? 260 : 320);
    }

    function start() {
      if (running) return;
      running = true;
      timer = setTimeout(step, 300);
    }

    function pause() {
      running = false;
      clearTimeout(timer);
    }

    idx = 0;
    setLeds(false);
    verdict.textContent = 'running T36_multiply: 13 × 7 by repeated addition';
    render(true);

    const term = document.getElementById('hero-trace');
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting && !document.hidden) start(); else pause(); });
      }, { threshold: 0.1 }).observe(term);
    } else {
      start();
    }
    document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });
  }

  /* ---------- Overview: pipeline stages light up in order ---------- */
  function initJourney() {
    const root = document.getElementById('journey-pipeline');
    if (!root) return;
    const stages = Array.prototype.slice.call(root.querySelectorAll('.journey-stage'));
    const labels = ['spec', 'rtl', 'verify', 'board', 'extension', 'gdsii'];
    function finish() {
      stages.forEach(function (s) { s.classList.add('is-done'); s.classList.remove('is-active'); s.querySelector('[data-status]').textContent = 'done'; });
      root.style.setProperty('--journey-progress', '1');
      if (!reduceMotion) root.classList.add('is-flowing');
    }
    if (reduceMotion) { finish(); return; }
    root.style.setProperty('--journey-progress', '0');
    stages.forEach(function (s, i) { s.querySelector('[data-status]').textContent = labels[i] + ' · queued'; });
    whenVisible(root, function () {
      let i = 0;
      function next() {
        if (i > 0) {
          const prev = stages[i - 1];
          prev.classList.remove('is-active');
          prev.classList.add('is-done');
          prev.querySelector('[data-status]').textContent = 'done';
        }
        if (i >= stages.length) { finish(); return; }
        stages[i].classList.add('is-active');
        stages[i].querySelector('[data-status]').textContent = 'running';
        root.style.setProperty('--journey-progress', String((i + 0.5) / stages.length));
        i += 1;
        setTimeout(next, 650);
      }
      next();
    }, 0.35);
  }

  /* ---------- Team: push replay ---------- */
  function initPushReplay() {
    const btn = document.getElementById('push-replay-btn');
    const track = document.querySelector('.push-track');
    const note = document.getElementById('push-replay-note');
    if (!btn || !track) return;
    const pushes = Array.prototype.slice.call(track.querySelectorAll('.push'));
    const defaultNote = note ? note.innerHTML : '';
    let busy = false;

    function replay() {
      if (busy) return;
      busy = true;
      btn.disabled = true;
      track.classList.add('is-replaying');
      pushes.forEach(function (p) { p.classList.remove('is-running', 'is-merged'); });
      let i = 0;
      const dt = reduceMotion ? 120 : 700;
      function next() {
        if (i > 0) { pushes[i - 1].classList.remove('is-running'); pushes[i - 1].classList.add('is-merged'); }
        if (i >= pushes.length) {
          busy = false;
          btn.disabled = false;
          btn.querySelector('span').textContent = 'Replay again';
          if (note) note.innerHTML = defaultNote;
          return;
        }
        const p = pushes[i];
        p.classList.add('is-running');
        if (note) {
          const id = p.querySelector('.push__id').textContent;
          note.textContent = 'Merging ' + id + ': ' + p.querySelector('.push__what').textContent + ' … CI running';
          if (id === 'A1') note.textContent += ' · unit testbenches 7 → 11, conformance 0 → 18';
        }
        i += 1;
        setTimeout(next, dt);
      }
      next();
    }
    btn.addEventListener('click', replay);
    if (!reduceMotion) whenVisible(track, replay, 0.6);
  }

  /* ---------- Process: bring-up order ---------- */
  function initBringup() {
    const list = document.getElementById('bringup');
    if (!list) return;
    const items = Array.prototype.slice.call(list.children);
    if (reduceMotion) { items.forEach(function (li) { li.classList.add('is-lit'); }); return; }
    whenVisible(list, function () {
      items.forEach(function (li, i) {
        setTimeout(function () {
          if (i > 0) items[i - 1].classList.remove('is-current');
          li.classList.add('is-lit', 'is-current');
          if (i === items.length - 1) setTimeout(function () { li.classList.remove('is-current'); }, 600);
        }, 250 + i * 380);
      });
    }, 0.5);
  }

  /* ---------- Verification: testbench replay ---------- */
  function initTestbenchRunner() {
    const grid = document.getElementById('tb-grid');
    const btn = document.getElementById('tb-run-btn');
    const summary = document.getElementById('tb-summary');
    const meter = document.getElementById('tb-meter');
    const fill = document.getElementById('tb-meter-fill');
    if (!grid || !btn) return;
    const tbs = Array.prototype.slice.call(grid.querySelectorAll('.tb'));
    const total = tbs.length;
    let busy = false;

    function setProgress(n, running) {
      fill.style.transform = 'scaleX(' + (n / total).toFixed(3) + ')';
      meter.setAttribute('aria-valuenow', String(n));
      summary.textContent = running ? 'running… ' + n + ' / ' + total : n + ' / ' + total + ' pass';
      summary.classList.toggle('is-running', running);
    }

    function run() {
      if (busy) return;
      busy = true;
      btn.disabled = true;
      tbs.forEach(function (t) { t.classList.remove('is-pass', 'just-passed', 'is-running'); t.classList.add('is-pending'); });
      setProgress(0, true);
      let i = 0;
      const dt = reduceMotion ? 40 : 230;
      function next() {
        if (i > 0) {
          const prev = tbs[i - 1];
          prev.classList.remove('is-running');
          prev.classList.add('is-pass', 'just-passed');
          setProgress(i, i < total);
        }
        if (i >= total) {
          busy = false;
          btn.disabled = false;
          setProgress(total, false);
          return;
        }
        tbs[i].classList.remove('is-pending');
        tbs[i].classList.add('is-running');
        i += 1;
        setTimeout(next, dt);
      }
      next();
    }

    btn.addEventListener('click', run);
    if (!reduceMotion) whenVisible(grid, run, 0.35);
  }

  /* ---------- Verification: trace diff ---------- */
  function initTraceDiff() {
    const box = document.getElementById('trace-diff-box');
    if (!box) return;
    const gold = box.querySelector('[data-diff="gold"]');
    const dut = box.querySelector('[data-diff="dut"]');
    const marks = box.querySelector('[data-diff="marks"]');
    const verdict = document.getElementById('trace-diff-verdict');

    function build() {
      [gold, dut].forEach(function (pre) {
        pre.innerHTML = '';
        const h = document.createElement('span');
        h.className = 'dl dl-head is-shown';
        h.textContent = 'seq  pc  ir   w a d  m ma md ZNCV';
        pre.appendChild(h);
        T36.forEach(function (row) {
          const s = document.createElement('span');
          s.className = 'dl';
          s.textContent = row[0];
          pre.appendChild(s);
        });
      });
      marks.innerHTML = '';
      T36.forEach(function () {
        const m = document.createElement('span');
        m.textContent = '≡';
        marks.appendChild(m);
      });
    }

    function reveal(i) {
      const g = gold.children[i + 1];
      const d = dut.children[i + 1];
      [g, d].forEach(function (el) { el.classList.add('is-shown', 'is-match'); });
      marks.children[i].classList.add('is-shown');
    }

    build();
    if (reduceMotion || !('IntersectionObserver' in window)) {
      T36.forEach(function (_, i) { reveal(i); });
      return;
    }
    verdict.textContent = 'comparing…';
    whenVisible(box, function () {
      T36.forEach(function (_, i) {
        setTimeout(function () {
          reveal(i);
          verdict.textContent = (i + 1) + ' / ' + T36.length + ' lines identical' + (i === T36.length - 1 ? ' · byte-for-byte match' : '…');
        }, 200 + i * 260);
      });
    }, 0.4);
  }

  /* ---------- Requirements filter ---------- */
  function initReqFilter() {
    const table = document.getElementById('req-table');
    if (!table) return;
    const btns = Array.prototype.slice.call(document.querySelectorAll('[data-req-filter]'));
    const rows = Array.prototype.slice.call(table.querySelectorAll('tbody tr'));
    const count = document.getElementById('req-filter-count');
    const empty = document.getElementById('req-empty');
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        const f = b.getAttribute('data-req-filter');
        btns.forEach(function (o) {
          const on = o === b;
          o.classList.toggle('is-selected', on);
          o.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        let n = 0;
        rows.forEach(function (r) {
          const show = f === 'all' || r.getAttribute('data-status') === f;
          r.hidden = !show;
          if (show) n += 1;
        });
        if (count) count.textContent = 'Showing ' + n + ' of ' + rows.length;
        if (empty) empty.hidden = n !== 0;
        if (typeof window.dsd8RefreshScroll === 'function') window.dsd8RefreshScroll();
      });
    });
  }

  /* ---------- Tabs (WAI-ARIA pattern) ---------- */
  function initTabs() {
    document.querySelectorAll('[data-tabs]').forEach(function (wrap) {
      const tabs = Array.prototype.slice.call(wrap.querySelectorAll('[role="tab"]'));
      function activate(tab, focus) {
        tabs.forEach(function (t) {
          const on = t === tab;
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          t.tabIndex = on ? 0 : -1;
          t.classList.toggle('is-active', on);
          const panel = document.getElementById(t.getAttribute('aria-controls'));
          if (panel) panel.hidden = !on;
        });
        if (focus) tab.focus();
        if (typeof window.dsd8RefreshScroll === 'function') window.dsd8RefreshScroll();
      }
      tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { activate(t, false); });
        t.addEventListener('keydown', function (e) {
          let j = null;
          if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
          else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
          else if (e.key === 'Home') j = 0;
          else if (e.key === 'End') j = tabs.length - 1;
          if (j !== null) { e.preventDefault(); activate(tabs[j], true); }
        });
      });
    });
  }

  /* ---------- RSA latency calculator ---------- */
  function initLatency() {
    const input = document.getElementById('latency-exp');
    if (!input) return;
    const err = document.getElementById('latency-error');
    const row = input.closest('.input-row');
    const bits = document.getElementById('latency-bits');
    const popEl = document.getElementById('latency-pop');
    const cycEl = document.getElementById('latency-cycles');
    const timeEl = document.getElementById('latency-time');
    const bar = document.getElementById('latency-bar');
    const presets = Array.prototype.slice.call(document.querySelectorAll('[data-exp]'));

    const cells = [];
    for (let i = 0; i < 16; i++) {
      const li = document.createElement('li');
      li.innerHTML = '0<small>' + i + '</small>';
      bits.appendChild(li);
      cells.push(li);
    }

    function update() {
      const raw = input.value.trim().replace(/^0x/i, '');
      const valid = /^[0-9a-fA-F]{1,4}$/.test(raw);
      err.hidden = valid;
      row.classList.toggle('is-invalid', !valid);
      input.setAttribute('aria-invalid', valid ? 'false' : 'true');
      if (!valid) {
        popEl.textContent = '–';
        cycEl.textContent = '–';
        timeEl.textContent = '–';
        bar.style.transform = 'scaleX(0)';
        return;
      }
      const e = parseInt(raw, 16);
      let pop = 0;
      for (let i = 0; i < 16; i++) {
        const one = (e >> i) & 1;
        pop += one;
        cells[i].firstChild.nodeValue = String(one);
        cells[i].classList.toggle('is-one', !!one);
        cells[i].setAttribute('aria-label', 'bit ' + i + ' = ' + one);
      }
      const cycles = 16 + 16 * (16 + pop) + 2;
      popEl.textContent = String(pop);
      cycEl.textContent = String(cycles);
      timeEl.textContent = (cycles * 0.04).toFixed(2) + ' µs';
      bar.style.transform = 'scaleX(' + (cycles / 530).toFixed(3) + ')';
      presets.forEach(function (p) { p.classList.toggle('is-active', p.getAttribute('data-exp').toUpperCase() === raw.toUpperCase().padStart(4, '0')); });
    }

    input.addEventListener('input', update);
    presets.forEach(function (p) {
      p.addEventListener('click', function () { input.value = p.getAttribute('data-exp'); update(); });
    });
    update();
  }

  /* ---------- Performance bars ---------- */
  function initPerf() {
    const host = document.getElementById('perf-bars');
    const table = document.getElementById('perf-table');
    if (!host || !table) return;
    const rows = Array.prototype.slice.call(table.querySelectorAll('tr[data-perf]')).map(function (tr) {
      const p = tr.getAttribute('data-perf').split(',');
      return { name: p[0], m: +p[1], f: +p[2], pl: +p[3], sp: p[4], total: tr.classList.contains('is-total') };
    });
    const programs = rows.filter(function (r) { return !r.total; });
    const max = Math.max.apply(null, programs.map(function (r) { return r.m; }));
    function bar(v, scale, color, delay) {
      const b = document.createElement('span');
      b.className = 'perf-bar';
      b.style.setProperty('--w', (v / scale * 100).toFixed(2) + '%');
      b.style.setProperty('--c', color);
      b.style.transitionDelay = delay + 'ms';
      return b;
    }
    rows.forEach(function (r, i) {
      const div = document.createElement('div');
      div.className = 'perf-row' + (r.total ? ' perf-row--total' : '');
      const n = document.createElement('span');
      n.className = 'perf-row__name';
      n.textContent = r.name + (r.total ? ' (scaled to its own total)' : '');
      const bars = document.createElement('div');
      bars.className = 'perf-row__bars';
      const scale = r.total ? r.m : max;
      bars.appendChild(bar(r.m, scale, 'var(--accent)', i * 60));
      bars.appendChild(bar(r.f, scale, 'var(--signal)', i * 60 + 120));
      bars.appendChild(bar(r.pl, scale, 'var(--st-wb)', i * 60 + 240));
      const sp = document.createElement('span');
      sp.className = 'perf-row__speed';
      sp.textContent = r.sp + '×';
      div.appendChild(n);
      div.appendChild(bars);
      div.appendChild(sp);
      host.appendChild(div);
    });
  }

  /* ---------- ASIC flow replay ---------- */
  function initAsicFlow() {
    const btn = document.getElementById('asic-run-btn');
    const list = document.getElementById('asic-steps');
    const status = document.getElementById('asic-status');
    if (!btn || !list) return;
    const steps = Array.prototype.slice.call(list.children);
    let busy = false;
    function run() {
      if (busy) return;
      busy = true;
      btn.disabled = true;
      steps.forEach(function (s) { s.classList.remove('is-done', 'is-running'); s.classList.add('is-queued'); });
      status.classList.add('is-running');
      let i = 0;
      const dt = reduceMotion ? 60 : 520;
      function next() {
        if (i > 0) { steps[i - 1].classList.remove('is-running'); steps[i - 1].classList.add('is-done'); }
        if (i >= steps.length) {
          busy = false;
          btn.disabled = false;
          status.classList.remove('is-running');
          status.textContent = '9 / 9 stages complete · gate-level 42 / 59';
          return;
        }
        steps[i].classList.remove('is-queued');
        steps[i].classList.add('is-running');
        status.textContent = 'stage ' + (i + 1) + ' / 9 · ' + steps[i].querySelector('.asic-step__name').textContent + '…';
        i += 1;
        setTimeout(next, dt);
      }
      next();
    }
    btn.addEventListener('click', run);
    if (!reduceMotion) whenVisible(list, run, 0.5);
  }

  /* ---------- Figure lightbox ---------- */
  function initLightbox() {
    const dlg = document.getElementById('lightbox');
    if (!dlg) return;
    const img = document.getElementById('lightbox-img');
    const cap = document.getElementById('lightbox-caption');
    const loading = document.getElementById('lightbox-loading');
    const error = document.getElementById('lightbox-error');
    const closeBtn = document.getElementById('lightbox-close');
    const supportsDialog = typeof dlg.showModal === 'function';

    function open(src, caption) {
      if (!supportsDialog) { window.open(src, '_blank', 'noopener'); return; }
      error.hidden = true;
      loading.hidden = false;
      img.hidden = true;
      img.alt = caption || '';
      cap.textContent = caption || '';
      img.onload = function () { loading.hidden = true; img.hidden = false; };
      img.onerror = function () { loading.hidden = true; error.hidden = false; };
      img.src = src;
      dlg.showModal();
      document.dispatchEvent(new CustomEvent('dsd8:modal', { detail: { open: true } }));
      closeBtn.focus();
    }

    document.querySelectorAll('[data-lightbox]').forEach(function (b) {
      b.addEventListener('click', function () { open(b.getAttribute('data-lightbox'), b.getAttribute('data-caption')); });
    });
    closeBtn.addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () {
      img.removeAttribute('src');
      document.dispatchEvent(new CustomEvent('dsd8:modal', { detail: { open: false } }));
    });
  }

  /* ---------- Pause looping CSS animations that are off screen ---------- */
  function initAnimScopes() {
    const scopes = Array.prototype.slice.call(document.querySelectorAll('[data-anim-scope]'));
    if (!scopes.length || !('IntersectionObserver' in window)) return;
    scopes.forEach(function (el) { el.classList.add('is-offscreen'); });
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { en.target.classList.toggle('is-offscreen', !en.isIntersecting); });
    }, { rootMargin: '100px 0px' });
    scopes.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Copy buttons on commands ---------- */
  function initCopy() {
    const ICON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
    const OK = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
    document.querySelectorAll('code.cmd').forEach(function (code) {
      const wrap = document.createElement('span');
      wrap.className = 'cmd-wrap';
      code.parentNode.insertBefore(wrap, code);
      wrap.appendChild(code);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'copy-btn';
      btn.innerHTML = ICON;
      btn.setAttribute('aria-label', 'Copy command: ' + code.textContent);
      wrap.appendChild(btn);
      btn.addEventListener('click', function () {
        const text = code.textContent;
        function done(ok) {
          btn.classList.toggle('is-copied', ok);
          btn.classList.toggle('is-failed', !ok);
          btn.innerHTML = ok ? OK : ICON;
          toast(ok ? 'Copied: ' + text : 'Copy failed. Select the command and copy it manually.', !ok);
          setTimeout(function () { btn.classList.remove('is-copied', 'is-failed'); btn.innerHTML = ICON; }, 1800);
        }
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
        } else {
          done(fallbackCopy(text));
        }
      });
    });
  }

  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    [initAnimScopes, initHeroTrace, initJourney, initPushReplay, initBringup, initTestbenchRunner, initTraceDiff,
      initReqFilter, initTabs, initLatency, initPerf, initAsicFlow, initLightbox, initCopy].forEach(function (fn) {
      try { fn(); } catch (e) { if (window.console) console.error('[dsd8]', fn.name, e); }
    });
  });
})();
