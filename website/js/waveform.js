(function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const prefersReducedMotion =
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function svgEl(tag, attrs, text) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        el.setAttribute(k, String(attrs[k]));
      });
    }
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function loadSpec(id) {
    const fallback =
      window.DSD8_WAVEFORM_SPECS && window.DSD8_WAVEFORM_SPECS[id];
    if (window.location.protocol === 'file:') {
      return Promise.resolve(fallback);
    }
    return fetch('waveforms/' + encodeURIComponent(id) + '.json')
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .catch(function () {
        return fallback;
      });
  }

  function renderWaveform(container, spec) {
    if (!spec) return;

    const variant = spec.variant || 'standard';
    const cycles = spec.cycles;
    const signals = (spec.signals || []).slice(0, 6);
    const commitSet = new Set(spec.commit || []);
    const gapSet = new Set(spec.gapColumns || []);
    const cycleLabels = spec.cycleLabels || [];

    const labelW = 165;
    const colW = variant === 'protocol' ? 92 : Math.max(52, Math.min(72, Math.floor(640 / cycles)));
    const rightPad = 14;
    const topBandH = variant !== 'standard' ? 50 : 28;
    const rowH = 38;
    const rowGap = 6;
    const bottomPad = 12;

    const svgW = labelW + cycles * colW + rightPad;
    const svgH = topBandH + signals.length * (rowH + rowGap) + bottomPad;

    container.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'waveform-box';
    box.setAttribute('data-variant', variant);

    // Header: question + controls
    const head = document.createElement('div');
    head.className = 'waveform-head';

    const titleWrap = document.createElement('div');
    const q = document.createElement('div');
    q.className = 'waveform-question';
    q.textContent = spec.question;
    titleWrap.appendChild(q);
    if (spec.note) {
      const note = document.createElement('div');
      note.className = 'wf-note';
      note.textContent = spec.note;
      titleWrap.appendChild(note);
    }
    head.appendChild(titleWrap);

    const controls = document.createElement('div');
    controls.className = 'waveform-controls';

    const cycleBadge = document.createElement('span');
    cycleBadge.className = 'waveform-cycle-badge';
    cycleBadge.textContent = 'Cycle 1 / ' + cycles + ' (' + spec.clockNs + ' ns)';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'pill-btn pill-btn--sm is-selected';
    playBtn.setAttribute('aria-label', 'Play waveform ' + spec.id);
    playBtn.innerHTML = '<span>Play</span>';

    const pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.className = 'pill-btn pill-btn--sm';
    pauseBtn.setAttribute('aria-label', 'Pause waveform ' + spec.id);
    pauseBtn.innerHTML = '<span>Pause</span>';

    const stepBtn = document.createElement('button');
    stepBtn.type = 'button';
    stepBtn.className = 'pill-btn pill-btn--sm';
    stepBtn.setAttribute('aria-label', 'Step one cycle on ' + spec.id);
    stepBtn.innerHTML = '<span>Step</span>';

    controls.appendChild(cycleBadge);
    if (!prefersReducedMotion) {
      controls.appendChild(playBtn);
      controls.appendChild(pauseBtn);
      controls.appendChild(stepBtn);
    }
    head.appendChild(controls);
    box.appendChild(head);

    // SVG figure
    const svgWrap = document.createElement('div');
    svgWrap.className = 'waveform-svg-wrap';
    // Wide waveforms scroll sideways; make that region reachable from the keyboard.
    requestAnimationFrame(function () {
      if (svgWrap.scrollWidth > svgWrap.clientWidth + 2) {
        svgWrap.tabIndex = 0;
        svgWrap.setAttribute('role', 'region');
        svgWrap.setAttribute('aria-label', (spec.title || 'Waveform') + ', scroll sideways');
      }
    });
    const svg = svgEl('svg', {
      class: 'waveform-svg',
      viewBox: '0 0 ' + svgW + ' ' + svgH,
      role: 'img',
      'aria-label': spec.title + ': ' + spec.question
    });

    // Defs for hatched gaps
    const defs = svgEl('defs');
    const hatchId = 'wf-hatch-' + spec.id;
    const pattern = svgEl('pattern', {
      id: hatchId,
      width: '8',
      height: '8',
      patternTransform: 'rotate(45)',
      patternUnits: 'userSpaceOnUse'
    });
    pattern.appendChild(
      svgEl('line', {
        x1: '0',
        y1: '0',
        x2: '0',
        y2: '8',
        stroke: 'var(--champagne)',
        'stroke-opacity': '0.35',
        'stroke-width': '2'
      })
    );
    defs.appendChild(pattern);
    svg.appendChild(defs);

    // Distinct variant top annotations (W13 modexp, W14 protocol, W15 mailbox)
    if (variant === 'modexp') {
      const zones = [
        { from: 0, to: 5, label: 'Bit 0 = 1: r = 1*5, b = 25' },
        { from: 5, to: 8, label: 'Bit 1: res=1A, b=1F' },
        { from: 8, to: 10, label: 'Bits 2..15: sq b' }
      ];
      zones.forEach(function (z) {
        const zx = labelW + z.from * colW + 2;
        const zw = (z.to - z.from) * colW - 4;
        svg.appendChild(
          svgEl('rect', {
            x: zx,
            y: 3,
            width: zw,
            height: 18,
            rx: 5,
            fill: 'var(--champagne-soft)',
            stroke: 'var(--champagne)',
            'stroke-width': '0.9'
          })
        );
        svg.appendChild(
          svgEl(
            'text',
            {
              x: zx + zw / 2,
              y: 15,
              'text-anchor': 'middle',
              class: 'wf-cycle-num'
            },
            z.label
          )
        );
      });
    } else if (variant === 'protocol') {
      const zones = [
        { from: 0, to: 1, label: '1. Keys' },
        { from: 1, to: 4, label: '2. Challenge & Verdict (600D)' },
        { from: 4, to: 8, label: '3. Encrypted Data Channel' },
        { from: 8, to: 9, label: 'Done' }
      ];
      zones.forEach(function (z) {
        const zx = labelW + z.from * colW + 2;
        const zw = (z.to - z.from) * colW - 4;
        svg.appendChild(
          svgEl('rect', {
            x: zx,
            y: 3,
            width: zw,
            height: 18,
            rx: 5,
            fill: z.from === 1 ? 'var(--accent-soft)' : 'var(--champagne-soft)',
            stroke: z.from === 1 ? 'var(--accent)' : 'var(--champagne)',
            'stroke-width': '0.9'
          })
        );
        svg.appendChild(
          svgEl(
            'text',
            {
              x: zx + zw / 2,
              y: 15,
              'text-anchor': 'middle',
              class: 'wf-cycle-num'
            },
            z.label
          )
        );
      });
    } else if (variant === 'mailbox') {
      const zones = [
        { from: 0, to: 7, label: 'Normal: A writes 6E, B reads RX, A writes 34' },
        { from: 7, to: 10, label: 'Full slot -> overflow = 1' }
      ];
      zones.forEach(function (z, idx) {
        const zx = labelW + z.from * colW + 2;
        const zw = (z.to - z.from) * colW - 4;
        svg.appendChild(
          svgEl('rect', {
            x: zx,
            y: 3,
            width: zw,
            height: 18,
            rx: 5,
            fill: idx === 1 ? 'var(--accent-soft)' : 'var(--champagne-soft)',
            stroke: idx === 1 ? 'var(--accent)' : 'var(--champagne)',
            'stroke-width': '0.9'
          })
        );
        svg.appendChild(
          svgEl(
            'text',
            {
              x: zx + zw / 2,
              y: 15,
              'text-anchor': 'middle',
              class: 'wf-cycle-num'
            },
            z.label
          )
        );
      });
    }

    // Column grid lines, commit bands, gap hatching, and cycle numbers
    const cycLabelY = topBandH - 8;
    for (let c = 0; c < cycles; c++) {
      const x = labelW + c * colW;
      if (commitSet.has(c)) {
        svg.appendChild(
          svgEl('rect', {
            x: x,
            y: topBandH,
            width: colW,
            height: svgH - topBandH - bottomPad,
            class: 'wf-commit-band'
          })
        );
      }
      if (gapSet.has(c)) {
        svg.appendChild(
          svgEl('rect', {
            x: x,
            y: topBandH,
            width: colW,
            height: svgH - topBandH - bottomPad,
            fill: 'url(#' + hatchId + ')'
          })
        );
      }
      svg.appendChild(
        svgEl('line', {
          x1: x,
          y1: topBandH,
          x2: x,
          y2: svgH - bottomPad,
          class: 'wf-grid-line'
        })
      );
      const cLabel = cycleLabels[c] !== undefined ? cycleLabels[c] : String(c + 1);
      svg.appendChild(
        svgEl(
          'text',
          {
            x: x + colW / 2,
            y: cycLabelY,
            'text-anchor': 'middle',
            class: 'wf-cycle-num'
          },
          cLabel
        )
      );
    }
    svg.appendChild(
      svgEl('line', {
        x1: labelW + cycles * colW,
        y1: topBandH,
        x2: labelW + cycles * colW,
        y2: svgH - bottomPad,
        class: 'wf-grid-line'
      })
    );

    // Protocol lane separator between Mailbox A->B and Mailbox B->A
    if (variant === 'protocol') {
      const midY = topBandH + 3 * (rowH + rowGap) - rowGap / 2;
      svg.appendChild(
        svgEl('line', {
          x1: 8,
          y1: midY,
          x2: svgW - rightPad,
          y2: midY,
          stroke: 'var(--champagne)',
          'stroke-dasharray': '5 4',
          'stroke-width': '1'
        })
      );
    }

    // Signals
    signals.forEach(function (sig, idx) {
      const rowTop = topBandH + idx * (rowH + rowGap);
      const rowMid = rowTop + rowH / 2;

      svg.appendChild(
        svgEl('line', {
          x1: labelW,
          y1: rowTop + rowH + rowGap / 2,
          x2: labelW + cycles * colW,
          y2: rowTop + rowH + rowGap / 2,
          class: 'wf-grid-line'
        })
      );

      // Signal names (technical + plain words)
      svg.appendChild(
        svgEl('text', { x: 8, y: rowMid - 2, class: 'wf-sig-name' }, sig.name)
      );
      svg.appendChild(
        svgEl(
          'text',
          { x: 8, y: rowMid + 12, class: 'wf-sig-plain' },
          sig.label || ''
        )
      );

      const vals = sig.values || [];
      if (sig.kind === 'bit') {
        const yHi = rowTop + 7;
        const yLo = rowTop + rowH - 7;
        let d = '';
        for (let c = 0; c < cycles; c++) {
          const val = Number(vals[c] || 0) ? 1 : 0;
          const x0 = labelW + c * colW;
          const x1 = x0 + colW;
          const y = val ? yHi : yLo;
          if (c === 0) {
            d += 'M ' + x0 + ' ' + y + ' L ' + x1 + ' ' + y;
          } else {
            const prev = Number(vals[c - 1] || 0) ? 1 : 0;
            if (prev !== val) d += ' L ' + x0 + ' ' + y;
            d += ' L ' + x1 + ' ' + y;
          }
        }
        svg.appendChild(svgEl('path', { d: d, class: 'wf-bit-path' }));
      } else {
        // Bus: merge contiguous identical values into beveled segments
        const yTop = rowTop + 6;
        const yBot = rowTop + rowH - 6;
        const bev = Math.min(6, colW * 0.16);
        let start = 0;
        while (start < cycles) {
          const val = String(vals[start] !== undefined ? vals[start] : '');
          let end = start + 1;
          while (
            end < cycles &&
            String(vals[end] !== undefined ? vals[end] : '') === val &&
            !gapSet.has(end) &&
            !gapSet.has(start)
          ) {
            end++;
          }
          const x0 = labelW + start * colW + 1;
          const x1 = labelW + end * colW - 1;
          const pts = [
            x0 + bev + ',' + yTop,
            x1 - bev + ',' + yTop,
            x1 + ',' + rowMid,
            x1 - bev + ',' + yBot,
            x0 + bev + ',' + yBot,
            x0 + ',' + rowMid
          ].join(' ');
          svg.appendChild(
            svgEl('polygon', { points: pts, class: 'wf-bus-poly' })
          );
          svg.appendChild(
            svgEl(
              'text',
              {
                x: (x0 + x1) / 2,
                y: rowMid + 4,
                'text-anchor': 'middle',
                class: 'wf-bus-text'
              },
              val
            )
          );
          start = end;
        }
      }
    });

    // Playhead
    const playhead = svgEl('line', {
      x1: labelW + colW / 2,
      y1: topBandH - 2,
      x2: labelW + colW / 2,
      y2: svgH - bottomPad,
      class: 'wf-playhead'
    });
    if (prefersReducedMotion) {
      playhead.setAttribute('opacity', '0');
    }
    svg.appendChild(playhead);

    svgWrap.appendChild(svg);
    box.appendChild(svgWrap);

    // Callout strip
    const callouts = spec.callouts || [];
    const calloutBox = document.createElement('div');
    calloutBox.className = 'wf-callout-box';
    const placeholder = document.createElement('span');
    placeholder.className = 'wf-callout-placeholder';
    placeholder.textContent = spec.title + ' — callouts appear as playhead advances';
    if (prefersReducedMotion && callouts.length) placeholder.hidden = true;
    calloutBox.appendChild(placeholder);

    const calloutEls = callouts.map(function (co) {
      const item = document.createElement('span');
      item.className = 'wf-callout-item';
      item.textContent = '[cyc ' + (co.cycle + 1) + '] ' + co.text;
      if (prefersReducedMotion) item.classList.add('is-active');
      calloutBox.appendChild(item);
      return { cycle: co.cycle, el: item };
    });
    box.appendChild(calloutBox);

    // Per-signal 1-line descriptions
    const legend = document.createElement('ul');
    legend.className = 'wf-signal-legend';
    signals.forEach(function (sig) {
      const li = document.createElement('li');
      const nameSpan = document.createElement('strong');
      nameSpan.textContent = sig.name + ' (' + (sig.label || sig.name) + '): ';
      li.appendChild(nameSpan);
      li.appendChild(document.createTextNode(sig.desc || ''));
      legend.appendChild(li);
    });
    box.appendChild(legend);

    // Screen-reader + visual text summary
    if (spec.summary) {
      const summary = document.createElement('p');
      summary.className = 'wf-summary';
      summary.textContent = 'Summary: ' + spec.summary;
      box.appendChild(summary);
    }

    container.appendChild(box);

    // Playback state machine
    if (prefersReducedMotion) return;

    const loopMs = (spec.loopSeconds || 8) * 1000;
    let playing = true;
    let inView = false;
    let progress = 0; // 0 .. 1
    let lastTs = 0;
    let rafId = null;

    let lastCol = -1;
    playhead.setAttribute('x1', String(labelW));
    playhead.setAttribute('x2', String(labelW));

    // Called every animation frame: move the playhead with a transform only, and
    // touch text / classes only when the cycle actually changes, so a playing
    // waveform does not force layout or style work on every scrolled frame.
    function updateVisualState(p) {
      const currentCol = Math.min(cycles - 1, Math.floor(p * cycles));
      const dx = p * (cycles * colW);
      playhead.setAttribute('transform', 'translate(' + dx.toFixed(1) + ' 0)');
      if (currentCol === lastCol) return;
      lastCol = currentCol;
      cycleBadge.textContent =
        'Cycle ' + (currentCol + 1) + ' / ' + cycles + ' (' + spec.clockNs + ' ns)';

      let anyActive = false;
      calloutEls.forEach(function (item) {
        const active = currentCol >= item.cycle;
        if (active) anyActive = true;
        item.el.classList.toggle('is-active', active);
      });
      placeholder.hidden = anyActive;
    }

    function tick(now) {
      if (!playing || !inView || document.hidden) {
        rafId = null;
        return;
      }
      if (!lastTs) lastTs = now;
      const dt = Math.min(100, now - lastTs);
      lastTs = now;
      progress = (progress + dt / loopMs) % 1;
      updateVisualState(progress);
      rafId = requestAnimationFrame(tick);
    }

    function ensureLoop() {
      if (playing && inView && !document.hidden && rafId === null) {
        lastTs = 0;
        rafId = requestAnimationFrame(tick);
      }
    }

    function setPlaying(nextPlaying) {
      playing = nextPlaying;
      playBtn.classList.toggle('is-selected', playing);
      pauseBtn.classList.toggle('is-selected', !playing);
      if (playing) ensureLoop();
    }

    playBtn.addEventListener('click', function () {
      setPlaying(true);
    });

    pauseBtn.addEventListener('click', function () {
      setPlaying(false);
    });

    stepBtn.addEventListener('click', function () {
      setPlaying(false);
      const currentCol = Math.floor(progress * cycles);
      const nextCol = (currentCol + 1) % cycles;
      progress = (nextCol + 0.5) / cycles;
      updateVisualState(progress);
    });

    updateVisualState(0);

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            inView = entry.isIntersecting;
            if (inView) ensureLoop();
          });
        },
        { threshold: 0.08 }
      );
      io.observe(container);
    } else {
      inView = true;
      ensureLoop();
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && inView && playing) ensureLoop();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    const targets = Array.from(document.querySelectorAll('[data-waveform-id]'));
    targets.forEach(function (el) {
      const id = el.getAttribute('data-waveform-id');
      loadSpec(id).then(function (spec) {
        renderWaveform(el, spec);
      });
    });
  });
})();
