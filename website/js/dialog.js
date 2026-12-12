(function () {
  // Ownership tables and reflections from README §2 and §16.
  const TEAM_DATA = {
    A: {
      letter: 'A',
      name: 'Abdul Qadeer',
      role: 'Fetch and decode · core integration · security enclave and debugger',
      photo: 'assets/abdul-qadeer.jpg',
      owner: 'var(--owner-a)',
      files: '48 of 145 repository files · student ID 133-23-0026',
      rows: [
        ['Core RTL', 'prog_counter, instr_memory, instr_decoder; the dsd8_cpu integration glue (shared, led by A)'],
        ['Extension', 'rsa_enclave (key storage, command decoding, mode selector, the whole debug unit) and the two-processor top dsd8_secure_top'],
        ['Verification', 'system-level protocol testbench tb_dsd8_cpu, conformance groups T1 and T4, enclave and debugger testbenches'],
        ['Documents', 'design report, microarchitecture note, timing guide, enclave and waveform guides'],
        ['Pushes', 'A1 (PC, decoder, integration: the core runs its first programs), A2 (extension)']
      ],
      reflection: 'The glue in dsd8_cpu is the part I keep thinking about: the trace showed the flags one instruction late until I understood that flags_reg and the trace are sampled at the same edge. The enclave taught me something less comfortable: the self-test table I wrote held both real private keys, and the debugger I also wrote could display them. I now think about a secret as something to trace through every register and ROM it can reach, not as a port to protect.'
    },
    B: {
      letter: 'B',
      name: 'Hitesh Kumar',
      role: 'Register file, ALU, flags · RSA engine · verification lead',
      photo: 'assets/hitesh-kumar.jpg',
      owner: 'var(--owner-b)',
      files: '48 of 145 repository files · student ID 133-23-0031',
      rows: [
        ['Core RTL', 'register_file, alu, flags_reg'],
        ['Extension', 'rsa_modexp, the 16-bit modular-exponentiation engine (bit-serial multiplier, square-and-multiply)'],
        ['Verification', 'constrained-random ALU testbench with coverage bins, conformance group T3, the seven directed corner programs, the random-program generator, mutation analysis, RSA key analysis'],
        ['Documents', 'verification report, bug log, mutation results'],
        ['Pushes', 'B1 (datapath modules with their testbenches), B2 (verification suite)']
      ],
      reflection: 'Writing the ALU reference in integer arithmetic instead of copying the 9-bit adder felt like extra work; it is the reason I trust the 96 000 random pairs. Mutation testing changed how I see results: M06 survived every unit testbench I wrote, and only the conformance trace caught it. The most satisfying moment was the latency formula matching 10 000 random operations; the least comfortable was realising the same formula is a timing leak when the exponent is private.'
    },
    C: {
      letter: 'C',
      name: 'Afzal Khan',
      role: 'Control unit, data memory, I/O · board top · build and CI',
      photo: 'assets/afzal-khan.jpg',
      owner: 'var(--owner-c)',
      files: '49 of 145 repository files · student ID 033-23-0020',
      rows: [
        ['Core RTL', 'data_memory, control_unit, io_bus'],
        ['Extension', 'board top dsd8_top, seg7_driver, btn_debounce, the inter-processor cpu_mailbox'],
        ['Verification', 'conformance groups T2, T5 and T6, Makefile, lint script, GitHub Actions CI'],
        ['Documents', 'control-signal table, FPGA pin constraints, demonstration guide'],
        ['Pushes', 'C0 (repository, CI, stubs), C1 (control, memory and I/O), C2 (board top)']
      ],
      reflection: 'Writing the control-signal table for all sixteen opcodes before any Verilog saved me the most time: the control unit never had a functional bug. The board was humbler: I had put the clock divider in reset, and the core never saw a clock edge to leave it (bug #6). Replaying C0 → B1 → C1 → A1 → B2 → C2 → A2 with CI green after each push was the proof that our split of the work fitted together.'
    }
  };

  function getFocusable(container) {
    return Array.from(
      container.querySelectorAll(
        'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
      )
    ).filter(function (el) {
      return !el.hidden && el.offsetParent !== null;
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    // Team modal dialog
    const backdrop = document.getElementById('team-dialog-backdrop');
    const dialog = document.getElementById('team-dialog');
    const closeBtn = document.getElementById('team-dialog-close');
    const photoEl = document.getElementById('dialog-photo');
    const letterEl = document.getElementById('dialog-letter');
    const nameEl = document.getElementById('dialog-name');
    const roleEl = document.getElementById('dialog-role');
    const filesEl = document.getElementById('dialog-files');
    const tasksEl = document.getElementById('dialog-tasks');
    const reflEl = document.getElementById('dialog-reflection');
    let lastTrigger = null;

    function openTeamDialog(memberKey, triggerEl) {
      const member = TEAM_DATA[memberKey];
      if (!member || !backdrop || !dialog) return;

      lastTrigger = triggerEl || document.activeElement;
      letterEl.textContent = 'Member ' + member.letter;
      nameEl.textContent = member.name;
      roleEl.textContent = member.role;
      filesEl.textContent = member.files;
      photoEl.src = member.photo;
      photoEl.alt = member.name;
      photoEl.hidden = false;

      tasksEl.innerHTML = '';
      member.rows.forEach(function (row) {
        const dt = document.createElement('dt');
        dt.textContent = row[0];
        const dd = document.createElement('dd');
        dd.textContent = row[1];
        tasksEl.appendChild(dt);
        tasksEl.appendChild(dd);
      });
      reflEl.innerHTML = '';
      const strong = document.createElement('strong');
      strong.textContent = 'Personal reflection (README §16, abridged)';
      reflEl.appendChild(strong);
      reflEl.appendChild(document.createTextNode(member.reflection));
      dialog.style.setProperty('--dialog-owner', member.owner);
      document.documentElement.style.overflow = 'hidden';
      document.dispatchEvent(new CustomEvent('dsd8:modal', { detail: { open: true } }));

      backdrop.hidden = false;
      backdrop.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(function () {
        backdrop.classList.add('is-open');
        closeBtn.focus();
      });
    }

    function closeTeamDialog() {
      if (!backdrop || backdrop.hidden) return;
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
      document.documentElement.style.overflow = '';
      document.dispatchEvent(new CustomEvent('dsd8:modal', { detail: { open: false } }));
      window.setTimeout(function () {
        if (!backdrop.classList.contains('is-open')) {
          backdrop.hidden = true;
        }
      }, 280);
      if (lastTrigger && typeof lastTrigger.focus === 'function') {
        lastTrigger.focus();
      }
    }

    document.querySelectorAll('[data-team-member]').forEach(function (card) {
      card.addEventListener('click', function () {
        openTeamDialog(card.getAttribute('data-team-member'), card);
      });
    });

    if (closeBtn) {
      closeBtn.addEventListener('click', closeTeamDialog);
    }

    if (backdrop) {
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) closeTeamDialog();
      });

      backdrop.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeTeamDialog();
          return;
        }
        if (e.key === 'Tab') {
          const focusable = getFocusable(dialog);
          if (!focusable.length) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      });
    }

    // Mobile navigation sheet
    const menuBtn = document.getElementById('mobile-menu-btn');
    const sheet = document.getElementById('mobile-sheet');
    const sheetClose = document.getElementById('mobile-sheet-close');

    function openSheet() {
      if (!sheet) return;
      sheet.hidden = false;
      sheet.setAttribute('aria-hidden', 'false');
      document.dispatchEvent(new CustomEvent('dsd8:modal', { detail: { open: true } }));
      if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
      requestAnimationFrame(function () {
        sheet.classList.add('is-open');
        if (sheetClose) sheetClose.focus();
      });
    }

    function closeSheet(restoreFocus) {
      if (!sheet || sheet.hidden) return;
      sheet.classList.remove('is-open');
      sheet.setAttribute('aria-hidden', 'true');
      document.dispatchEvent(new CustomEvent('dsd8:modal', { detail: { open: false } }));
      if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
      window.setTimeout(function () {
        if (!sheet.classList.contains('is-open')) sheet.hidden = true;
      }, 320);
      if (restoreFocus && menuBtn) {
        try {
          menuBtn.focus({ preventScroll: true });
        } catch (_) {
          menuBtn.focus();
        }
      }
    }

    if (menuBtn) menuBtn.addEventListener('click', openSheet);
    if (sheetClose) {
      sheetClose.addEventListener('click', function () {
        closeSheet(true);
      });
    }
    if (sheet) {
      sheet.addEventListener('click', function (e) {
        if (e.target.closest('a')) {
          closeSheet(false);
        } else if (e.target === sheet) {
          closeSheet(true);
        }
      });
      sheet.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeSheet(true);
          return;
        }
        if (e.key === 'Tab') {
          const focusable = getFocusable(sheet);
          if (!focusable.length) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      });
    }
  });
})();
