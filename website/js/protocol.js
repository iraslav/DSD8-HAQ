/* Secure-channel protocol stepper (README §8.3, Figure 33).
   A is the server, B the client. Public keys cross first, B's then A's; then the
   key-consistency check (B checks, A trusts B's verdict); then data, always
   encrypted with the receiver's public key. */
(function () {
  'use strict';

  const reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // dir: 'ab' (A → B), 'ba' (B → A), or 'local' with col 1 (A) / 3 (B)
  const STEPS = [
    { phase: '1', dir: 'ba', msg: 'N_B, E_B', sub: "B's public key · plaintext",
      say: { ok: "B sends its public modulus and exponent. Public keys are the only plaintext that ever crosses the mailbox." } },
    { phase: '1', dir: 'ab', msg: 'N_A, E_A', sub: "A's public key · plaintext",
      say: { ok: "A answers with its own public key. Each enclave stores the peer's key in PN / PE for ENCRYPT_PEER." } },
    { phase: '2', dir: 'ba', msg: 'Enc_A(challenge)', sub: 'first attempt 0x4A0B',
      say: { ok: 'B sends a challenge encrypted for A. Only the holder of D_A can open it. (The challenge is the attempt number mod 8, so it is predictable.)' } },
    { phase: '2', dir: 'local', col: 1, msg: 'x = Dec_A(c)', sub: { ok: 'with D_A = 0xA571', bad: 'with a wrong switch byte' },
      tone: { bad: 'bad' },
      say: { ok: "A decrypts with its private key. The high byte 0xA5 comes from the program; the low byte 0x71 from switches SW0–SW7.",
             bad: "A decrypts with its private key, but SW0–SW7 do not hold 0x71, so x is not the challenge." } },
    { phase: '2', dir: 'ab', msg: 'Enc_B(x)', sub: 'answer, sealed for B',
      say: { ok: 'A returns the answer encrypted with B\'s public key.' } },
    { phase: '2', dir: 'local', col: 3, msg: { ok: 'Dec_B(answer) == challenge ✓', bad: 'Dec_B(answer) == challenge ✗' }, sub: { ok: 'both keys consistent', bad: 'mismatch' },
      tone: { ok: 'good', bad: 'bad' },
      say: { ok: 'B decrypts with D_B and compares. The answer equals the challenge only if A\'s and B\'s private keys are both right.',
             bad: 'B decrypts and compares: the answer is not the challenge. One round trip catches a wrong key on either board.' } },
    { phase: '2', dir: 'ba', msg: { ok: 'Enc_A(0x600D)', bad: 'Enc_A(0x0BAD)' }, sub: { ok: 'verdict: channel opens', bad: 'verdict: mismatch · B shows EE' },
      tone: { ok: 'good', bad: 'bad' },
      say: { ok: 'B sends the verdict 0x600D, encrypted for A. The channel opens. A trusts this verdict; it is not authentication.',
             bad: 'B sends 0x0BAD, keeps the channel closed, shows EE and waits for BTNC to retry. No data is ever sent.' } },
    { phase: '3', dir: 'ab', msg: 'Enc_B("DS"), Enc_B("D8")', sub: 'plain 4453 4438 → wire 6e34 37f1', skipBad: true,
      say: { ok: 'Data from A, encrypted with B\'s public key. On the wire: 6E 34 37 F1. B\'s display ends at 38 ("8").' } },
    { phase: '3', dir: 'ba', msg: 'Enc_A("OK"), Enc_A("!!")', sub: 'plain 4f4b 2121 → wire b47c 40b0', skipBad: true,
      say: { ok: 'B replies, encrypted with A\'s public key: B4 7C 40 B0. A\'s LEDs end at 0x21 ("!"). Full exchange: 5 392 cycles = 215.68 µs, 14 RSA operations, 22 mailbox bytes.' } }
  ];

  function pick(v, mode) {
    if (v && typeof v === 'object') return v[mode] !== undefined ? v[mode] : v.ok;
    return v;
  }

  document.addEventListener('DOMContentLoaded', function () {
    const root = document.getElementById('protocol-sim');
    if (!root) return;
    const list = document.getElementById('proto-steps');
    const playBtn = document.getElementById('proto-play');
    const stepBtn = document.getElementById('proto-step');
    const resetBtn = document.getElementById('proto-reset');
    const narr = document.getElementById('proto-narration');
    const seg = document.getElementById('proto-seg');
    const chan = document.getElementById('proto-chan');
    const leds = Array.prototype.slice.call(document.querySelectorAll('#proto-leds .led'));
    const modeBtns = Array.prototype.slice.call(root.querySelectorAll('[data-proto-mode]'));

    let mode = 'ok';
    let shown = 0;
    let timer = null;
    let items = [];

    function build() {
      list.innerHTML = '';
      items = STEPS.map(function (s, i) {
        const li = document.createElement('li');
        li.className = 'pstep pstep--' + s.dir;
        if (s.dir === 'local') li.style.setProperty('--col', String(s.col));
        const phase = document.createElement('span');
        phase.className = 'pstep__phase';
        phase.textContent = s.phase;
        phase.setAttribute('aria-hidden', 'true');
        const arrow = document.createElement('span');
        arrow.className = 'pstep__arrow';
        arrow.setAttribute('aria-hidden', 'true');
        const pkt = document.createElement('span');
        pkt.className = 'pstep__packet';
        pkt.setAttribute('aria-hidden', 'true');
        const msg = document.createElement('span');
        msg.className = 'pstep__msg';
        li.appendChild(phase);
        li.appendChild(arrow);
        li.appendChild(msg);
        li.appendChild(pkt);
        list.appendChild(li);
        return { li: li, msg: msg, s: s, i: i };
      });
      paint();
    }

    function paint() {
      items.forEach(function (it) {
        const s = it.s;
        const tone = pick(s.tone, mode);
        const skipped = mode === 'bad' && !!s.skipBad;
        it.msg.textContent = pick(s.msg, mode);
        const sm = document.createElement('small');
        sm.textContent = skipped ? 'never sent: channel closed' : pick(s.sub, mode);
        it.msg.appendChild(sm);
        const who = s.dir === 'ab' ? 'A to B' : s.dir === 'ba' ? 'B to A' : (s.col === 1 ? 'at A' : 'at B');
        it.li.setAttribute('aria-label', 'Step ' + (it.i + 1) + ', ' + who + ': ' + it.msg.textContent);
        it.li.classList.toggle('is-shown', it.i < shown && !skipped);
        it.li.classList.toggle('is-skipped', skipped && it.i < shown);
        it.li.classList.toggle('is-current', it.i === shown - 1 && !skipped);
        it.li.classList.toggle('is-good', tone === 'good');
        it.li.classList.toggle('is-bad', tone === 'bad');
      });

      // Board outputs
      const lastIdx = shown - 1;
      let segText = shown === 0 ? '--' : 'EE';
      let chanState = 'closed';
      if (shown >= 3 && shown < 7) chanState = 'checking';
      if (shown >= 7) chanState = mode === 'ok' ? 'open' : 'closed';
      if (mode === 'ok' && shown >= 8) segText = '38';
      seg.textContent = segText;
      chan.setAttribute('data-state', chanState);
      chan.textContent = chanState;
      const ledVal = mode === 'ok' && shown >= 9 ? 0x21 : 0;
      leds.forEach(function (l, k) { l.classList.toggle('is-on', !!(ledVal & (1 << (7 - k)))); });

      if (shown === 0) {
        narr.textContent = 'Press Play or Step to start the exchange.';
      } else {
        const s = STEPS[lastIdx];
        const sk = mode === 'bad' && !!s.skipBad;
        narr.textContent = 'Step ' + shown + ' of ' + STEPS.length + ' · ' +
          (sk ? 'Skipped: with a wrong key byte the channel never opens, so no data crosses the mailbox.' : pick(s.say, mode));
      }
      stepBtn.disabled = shown >= STEPS.length;
      const done = shown >= STEPS.length;
      playBtn.querySelector('span').textContent = timer ? 'Pause' : (done ? 'Replay' : 'Play');
      playBtn.setAttribute('aria-pressed', timer ? 'true' : 'false');
    }

    function stop() {
      if (timer) { clearTimeout(timer); timer = null; }
      paint();
    }

    function advance() {
      if (shown >= STEPS.length) { stop(); return; }
      shown += 1;
      // restart packet animation
      const it = items[shown - 1];
      if (it) { it.li.classList.remove('is-current'); void it.li.offsetWidth; }
      paint();
    }

    function loop() {
      advance();
      if (shown < STEPS.length) timer = setTimeout(loop, reduceMotion ? 600 : 1500);
      else { timer = null; paint(); }
    }

    playBtn.addEventListener('click', function () {
      if (timer) { stop(); return; }
      if (shown >= STEPS.length) shown = 0;
      timer = setTimeout(loop, 50);
      paint();
    });
    stepBtn.addEventListener('click', function () { stop(); advance(); });
    resetBtn.addEventListener('click', function () { stop(); shown = 0; paint(); });

    modeBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        mode = b.getAttribute('data-proto-mode');
        modeBtns.forEach(function (o) {
          const on = o === b;
          o.classList.toggle('is-active', on);
          o.setAttribute('aria-checked', on ? 'true' : 'false');
          o.tabIndex = on ? 0 : -1;
        });
        stop();
        shown = 0;
        paint();
      });
      b.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const idx = modeBtns.indexOf(b);
        const next = modeBtns[(idx + (e.key === 'ArrowRight' ? 1 : modeBtns.length - 1)) % modeBtns.length];
        next.focus();
        next.click();
      });
    });
    modeBtns.forEach(function (o, k) { o.tabIndex = k === 0 ? 0 : -1; });

    build();

    if (!reduceMotion && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { io.disconnect(); if (!timer && shown === 0) { timer = setTimeout(loop, 400); paint(); } }
        });
      }, { threshold: 0.5 });
      io.observe(root);
    }
  });
})();
