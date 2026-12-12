/* Instruction lifecycle simulator.
   Every instruction, value and trace line below is taken from the README:
   the control table (§6.3), the encodings table (§5), the T36 retire trace
   (§7.2), the T34 cycle trace (§7.4), the T10 store line and the byte-level
   run (§7.5). Nothing is computed by guesswork: the simulator only replays. */
(function () {
  'use strict';

  const reduceMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const STATE_LABEL = { fetch: 'FETCH', exec: 'EXECUTE', wb: 'WRITEBACK', memio: 'MEM_IO', halt: 'HALTED' };
  const STATE_SHORT = { fetch: 'F', exec: 'E', wb: 'WB', memio: 'M', halt: 'H' };
  const SIGNALS = ['rf_we', 'mem_we', 'flags_we', 'pc_en', 'pc_load', 'io_rd', 'io_wr', 'io_ready', 'retire', 'wb_sel'];

  function fetchCycle(pc, hex, n) {
    return {
      state: 'fetch', n: n,
      blocks: ['pc', 'imem', 'ctl'],
      wires: ['pc-imem', 'imem-dec'],
      vals: { pc: 'PC ' + pc, ir: hex, ctl: 'state 0 · FETCH' },
      text: 'FETCH: the PC drives imem_addr = ' + pc + ' and imem_data = ' + hex + ' settles. The PC holds still, so this word acts as the instruction register. No enable is high.'
    };
  }

  function c(state, n, o) {
    o.state = state;
    o.n = n;
    return o;
  }

  const INSTRS = [
    {
      id: 'ldi', kind: 'mem', asm: 'LDI R1, 13', hex: '120D', where: 'T36_multiply · address 000',
      fields: [['op', '0001', 'opcode 1 LDI'], ['rd', '001', 'rd R1'], ['pad', '0', 'unused'], ['imm', '00001101', 'imm8 0D']],
      cycles: [
        fetchCycle('000', '120D', 1),
        c('exec', 2, {
          blocks: ['dec', 'wb', 'ctl'], wires: ['imm-wb'],
          vals: { dec: 'rd 1 · imm8 0D', wb: 'imm8', ctl: 'state 1 · EXECUTE' },
          text: 'EXECUTE: the decoder splits the word (opcode 1, rd 1, imm8 0D). The immediate goes straight to the write-back mux. Nothing has changed yet.'
        }),
        c('wb', 3, {
          commit: true, blocks: ['wb', 'ctl'], wires: ['imm-wb', 'wb-rf', 'ctl-pc', 'ctl-wb'], commitBlocks: ['rf', 'pc'],
          sig: { rf_we: 1, pc_en: 1, retire: 1, wb_sel: '2 imm8' },
          vals: { rf: 'R1 ← 0D', pc: 'PC → 001', wb: 'sel 2 · imm8', ctl: 'state 2 · WRITEBACK' },
          text: 'WRITEBACK, the commit cycle: rf_we, pc_en and retire are high together. At the rising edge R1 ← 0x0D and the PC moves to 001. LDI leaves the flags alone.',
          retire: '0001 000 120d 1 1 0d 0 00 00 0000'
        })
      ]
    },
    {
      id: 'add', kind: 'alu', asm: 'ADD R3, R3, R1', hex: '46C8', where: 'T36_multiply · address 007',
      fields: [['op', '0100', 'opcode 4 ADD'], ['rd', '011', 'rd R3'], ['rs', '011', 'rs1 R3'], ['rs', '001', 'rs2 R1'], ['pad', '000', 'unused']],
      cycles: [
        fetchCycle('007', '46C8', 1),
        c('exec', 2, {
          blocks: ['dec', 'rf', 'alu', 'ctl'], wires: ['dec-rf', 'rf-alu', 'alu-wb'],
          vals: { dec: 'rd 3 · rs1 3 · rs2 1', rf: 'R3 = 00 · R1 = 0D', alu: '00 + 0D = 0D', ctl: 'state 1 · EXECUTE' },
          text: 'EXECUTE: the register file puts R3 (00) on rd1 and R1 (0D) on rd2. The shared 9-bit adder settles on 0D with flags 0000.'
        }),
        c('wb', 3, {
          commit: true, blocks: ['alu', 'wb', 'ctl'], wires: ['alu-wb', 'wb-rf', 'alu-flags', 'ctl-flags', 'ctl-pc', 'ctl-wb'], commitBlocks: ['rf', 'flags', 'pc'],
          sig: { rf_we: 1, flags_we: 1, pc_en: 1, retire: 1, wb_sel: '0 ALU' },
          vals: { rf: 'R3 ← 0D', flags: 'ZNCV 0000', pc: 'PC → 008', wb: 'sel 0 · ALU', ctl: 'state 2 · WRITEBACK' },
          text: 'WRITEBACK: rf_we and flags_we fire together with pc_en and retire. R3, the flags and the PC all change at the same edge, and one trace line is written.',
          retire: '0008 007 46c8 1 3 0d 0 00 00 0000'
        })
      ]
    },
    {
      id: 'cmp', kind: 'alu', asm: 'CMP R2, R5', hex: 'B0A8', where: 'T36_multiply · address 005',
      fields: [['op', '1011', 'opcode B CMP'], ['rd', '000', 'unused'], ['rs', '010', 'rs1 R2'], ['rs', '101', 'rs2 R5'], ['pad', '000', 'unused']],
      cycles: [
        fetchCycle('005', 'B0A8', 1),
        c('exec', 2, {
          blocks: ['dec', 'rf', 'alu', 'ctl'], wires: ['dec-rf', 'rf-alu'],
          vals: { dec: 'rs1 2 · rs2 5', rf: 'R2 = 07 · R5 = 00', alu: '07 − 00 → C = 1', ctl: 'state 1 · EXECUTE' },
          text: 'EXECUTE: the ALU subtracts with b_eff = ~R5 and a carry-in of 1. 7 − 0 has no borrow, so C = 1.'
        }),
        c('wb', 3, {
          commit: true, blocks: ['alu', 'ctl'], wires: ['alu-flags', 'ctl-flags', 'ctl-pc'], commitBlocks: ['flags', 'pc'],
          sig: { flags_we: 1, pc_en: 1, retire: 1 },
          vals: { flags: 'ZNCV 0010', pc: 'PC → 006', ctl: 'state 2 · WRITEBACK' },
          text: 'WRITEBACK: flags_we pulses but rf_we does not. CMP writes only the flags, so retire_flags becomes 0010 (C only) and no register changes.',
          retire: '0006 005 b0a8 0 0 00 0 00 00 0010'
        })
      ]
    },
    {
      id: 'beq', kind: 'br', asm: 'BEQ 0x00A', hex: 'D00A', where: 'T36_multiply · address 006 · not taken',
      fields: [['op', '1101', 'opcode D Bcc'], ['rd', '000', 'cond BEQ (Z)'], ['imm', '000001010', 'addr9 00A']],
      cycles: [
        fetchCycle('006', 'D00A', 1),
        c('exec', 2, {
          blocks: ['dec', 'flags', 'ctl'], wires: ['dec-pc'],
          vals: { dec: 'cond 000 · addr9 00A', flags: 'Z = 0', ctl: 'branch: cond → Z' },
          text: 'EXECUTE: cond 000 selects Z. Z = 0, so the branch is not taken; the target 00A sits at the PC input but will not be loaded.'
        }),
        c('wb', 3, {
          commit: true, blocks: ['ctl'], wires: ['ctl-pc'], commitBlocks: ['pc'],
          sig: { pc_en: 1, pc_load: 0, retire: 1 },
          vals: { pc: 'PC → 007', ctl: 'state 2 · pc_load = 0' },
          text: 'WRITEBACK: pc_en = 1 and pc_load = 0, so the PC goes to 007. Taken and not-taken branches cost the same three cycles.',
          retire: '0007 006 d00a 0 0 00 0 00 00 0010'
        })
      ]
    },
    {
      id: 'jmp', kind: 'br', asm: 'JMP 0x004', hex: 'C004', where: 'T36_multiply · address 009',
      fields: [['op', '1100', 'opcode C JMP'], ['pad', '000', 'unused'], ['imm', '000000100', 'addr9 004']],
      cycles: [
        fetchCycle('009', 'C004', 1),
        c('exec', 2, {
          blocks: ['dec', 'ctl'], wires: ['dec-pc'],
          vals: { dec: 'addr9 004', ctl: 'state 1 · EXECUTE' },
          text: 'EXECUTE: the decoder puts addr9 = 004 on the PC\'s branch input.'
        }),
        c('wb', 3, {
          commit: true, blocks: ['ctl'], wires: ['dec-pc', 'ctl-pc'], commitBlocks: ['pc'],
          sig: { pc_en: 1, pc_load: 1, retire: 1 },
          vals: { pc: 'PC → 004', ctl: 'state 2 · pc_load = 1' },
          text: 'WRITEBACK: pc_load = 1, so the next imem_addr is 004, not 00A. This closes the multiply loop.',
          retire: '0010 009 c004 0 0 00 0 00 00 0010'
        })
      ]
    },
    {
      id: 'st', kind: 'mem', asm: 'ST [R1], R2', hex: '3440', where: 'T10 · address 002',
      fields: [['op', '0011', 'opcode 3 ST'], ['rd', '010', 'data R2'], ['rs', '001', 'addr R1'], ['pad', '000000', 'unused']],
      cycles: [
        fetchCycle('002', '3440', 1),
        c('exec', 2, {
          blocks: ['dec', 'rf', 'dmem', 'ctl'], wires: ['dec-rf', 'rf-dmem'],
          vals: { dec: 'rd 2 · rs1 1', rf: 'R1 = 00 · R2 = 3C', dmem: 'addr 00 · data 3C', ctl: 'state 1 · EXECUTE' },
          text: 'EXECUTE: glue 2 routes rd (R2) to read port 2, because ST keeps its data register in bits 11–9. The address is the contents of R1 (00); the data is R2 (3C).'
        }),
        c('wb', 3, {
          commit: true, blocks: ['rf', 'ctl'], wires: ['rf-dmem', 'ctl-dmem', 'ctl-pc'], commitBlocks: ['dmem', 'pc'],
          sig: { mem_we: 1, pc_en: 1, retire: 1 },
          vals: { dmem: 'DMEM[00] ← 3C', pc: 'PC → 003', ctl: 'state 2 · WRITEBACK' },
          text: 'WRITEBACK: mem_we = 1 stores 3C at address 00. The trace uses its memory fields this time; the register fields are forced to zero.',
          retire: '0003 002 3440 0 0 00 1 00 3c 0000'
        })
      ]
    },
    {
      id: 'outled', kind: 'io', asm: 'OUT 0x02, R3', hex: 'E702', where: 'byte-level run · address 005',
      fields: [['op', '1110', 'opcode E IN/OUT'], ['rd', '011', 'data R3'], ['dir', '1', 'dir OUT'], ['imm', '00000010', 'port 02 LEDs']],
      cycles: [
        fetchCycle('005', 'E702', 1),
        c('exec', 2, {
          blocks: ['dec', 'rf', 'ctl'], wires: ['dec-rf'],
          vals: { dec: 'port 02 · dir 1', rf: 'R3 = A5', ctl: 'opcode E → MEM_IO' },
          text: 'EXECUTE: opcode E means I/O, so the next state is MEM_IO instead of WRITEBACK. Bit 8 = 1 makes this an OUT.'
        }),
        c('memio', 3, {
          commit: true, blocks: ['rf', 'ctl'], wires: ['rf-io', 'ctl-io', 'io-ready', 'ctl-pc'], commitBlocks: ['io', 'pc'],
          sig: { io_wr: 1, io_ready: 1, pc_en: 1, retire: 1 },
          vals: { io: 'LEDs ← A5', pc: 'PC → 006', ctl: 'state 3 · MEM_IO' },
          text: 'MEM_IO: port 0x02 is local, so io_bus answers io_ready = 1 in the very first MEM_IO cycle and OUT also takes three cycles. The LED register latches A5 at the edge.',
          committed: 'LEDs <= A5'
        })
      ]
    },
    {
      id: 'outslow', kind: 'io', asm: 'OUT 0x40, R1', hex: 'E340', where: 'T34 · cycles 16–20 · SLOW_ECHO',
      fields: [['op', '1110', 'opcode E IN/OUT'], ['rd', '001', 'data R1'], ['dir', '1', 'dir OUT'], ['imm', '01000000', 'port 40 SLOW_ECHO']],
      cycles: (function () {
        const f = fetchCycle('005', 'E340', 16);
        const out = [f,
          c('exec', 17, {
            blocks: ['dec', 'rf', 'ctl'], wires: ['dec-rf'],
            vals: { dec: 'port 40 · dir 1', rf: 'R1 = 00', ctl: 'opcode E → MEM_IO' },
            text: 'EXECUTE: an OUT to port 0x40. Ports from 0x20 upward are forwarded, so the device decides when io_ready rises.'
          })];
        [18, 19].forEach(function (n, i) {
          out.push(c('memio', n, {
            wait: true, blocks: ['io', 'ctl'], wires: ['rf-io', 'ctl-io', 'io-ready'],
            sig: { io_wr: 1, io_ready: 0 },
            vals: { io: 'SLOW_ECHO busy', ctl: 'MEM_IO* waiting', pc: 'PC 005 (held)' },
            text: 'MEM_IO* (wait ' + (i + 1) + ' of 2): io_wr is held high with the port and data stable, but io_ready = 0. Nothing commits and the PC stays at 005 (R19).'
          }));
        });
        out.push(c('memio', 20, {
          commit: true, blocks: ['ctl'], wires: ['rf-io', 'ctl-io', 'io-ready', 'ctl-pc'], commitBlocks: ['io', 'pc'],
          sig: { io_wr: 1, io_ready: 1, pc_en: 1, retire: 1 },
          vals: { io: 'PORT 40 ← 00', pc: 'PC → 006', ctl: 'state 3 · ready' },
          text: 'MEM_IO, ready: SLOW_ECHO raises io_ready and OUT commits in that same cycle (decision D6). 5 cycles in total, 2 of them waits.',
          committed: 'PORT 40 <= 00'
        }));
        return out;
      })()
    },
    {
      id: 'inslow', kind: 'io', asm: 'IN R5, 0x40', hex: 'EA40', where: 'T34 · cycles 21–30 · SLOW_ECHO',
      fields: [['op', '1110', 'opcode E IN/OUT'], ['rd', '101', 'rd R5'], ['dir', '0', 'dir IN'], ['imm', '01000000', 'port 40 SLOW_ECHO']],
      cycles: (function () {
        const out = [fetchCycle('006', 'EA40', 21),
          c('exec', 22, {
            blocks: ['dec', 'ctl'], wires: [],
            vals: { dec: 'rd 5 · port 40 · dir 0', ctl: 'opcode E → MEM_IO' },
            text: 'EXECUTE: bit 8 = 0 makes this an IN. Glue 3 keeps io_rd and drops io_wr, because the frozen control unit cannot see io_dir.'
          })];
        for (let i = 0; i < 7; i++) {
          out.push(c('memio', 23 + i, {
            wait: true, blocks: ['io', 'ctl'], wires: ['ctl-io', 'io-ready'],
            sig: { io_rd: 1, io_ready: 0 },
            vals: { io: 'SLOW_ECHO busy', ctl: 'MEM_IO* waiting', pc: 'PC 006 (held)' },
            text: 'MEM_IO* (wait ' + (i + 1) + ' of 7): io_rd is held, io_ready = 0, nothing commits. SLOW_ECHO stalls 0–7 cycles at random; this time it takes all 7.'
          }));
        }
        out.push(c('memio', 30, {
          commit: true, blocks: ['ctl'], wires: ['ctl-io', 'io-ready', 'io-wb', 'wb-rf', 'ctl-pc', 'ctl-wb'], commitBlocks: ['io', 'wb', 'rf', 'pc'],
          sig: { rf_we: 1, io_rd: 1, io_ready: 1, pc_en: 1, retire: 1, wb_sel: '3 io' },
          vals: { io: 'io_rdata 00', wb: 'sel 3 · io', rf: 'R5 ← 00', pc: 'PC → 007', ctl: 'state 3 · ready' },
          text: 'MEM_IO, ready: rf_we, pc_en and retire fire together in the cycle io_ready rises, and R5 ← 00 with no extra cycle to register the data. 10 cycles, 7 of them waits.',
          committed: 'R5 <= 00'
        }));
        return out;
      })()
    },
    {
      id: 'hlt', kind: 'ctl', asm: 'HLT', hex: 'F000', where: 'byte-level run · address 006',
      fields: [['op', '1111', 'opcode F HLT'], ['pad', '000000000000', 'unused']],
      cycles: [
        fetchCycle('006', 'F000', 1),
        c('exec', 2, {
          blocks: ['dec', 'ctl'], wires: [],
          vals: { dec: 'opcode F', ctl: 'next: HALTED' },
          text: 'EXECUTE: opcode F. The control unit prepares to retire this instruction once and then stop.'
        }),
        c('wb', 3, {
          commit: true, blocks: ['ctl'], wires: [], commitBlocks: ['ctl'],
          sig: { pc_en: 0, retire: 1 },
          vals: { pc: 'PC 006', ctl: 'retire once · pc_en = 0' },
          text: 'WRITEBACK: HLT retires exactly once (retire = 1) with pc_en = 0, so the PC does not move (R8).',
          committed: 'halted'
        }),
        c('halt', 4, {
          blocks: ['ctl'], wires: [],
          vals: { pc: 'PC 006', ctl: 'state 4 · HALTED' },
          text: 'HALTED: every enable is 0 from now on and the PC never moves again (R9; tb_control_unit checks 20 cycles of nothing).'
        })
      ]
    }
  ];

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  document.addEventListener('DOMContentLoaded', function () {
    const root = document.getElementById('lifecycle-sim');
    if (!root) return;

    const pickList = document.getElementById('lc-picker-list');
    const encBox = document.getElementById('lc-encoding');
    const timeline = document.getElementById('lc-timeline');
    const narration = document.getElementById('lc-narration');
    const cycleLbl = document.getElementById('lc-cycle');
    const sigList = document.getElementById('lc-signals');
    const retireEl = document.getElementById('lc-retire');
    const playBtn = document.getElementById('lc-play');
    const prevBtn = document.getElementById('lc-prev');
    const nextBtn = document.getElementById('lc-next');
    const resetBtn = document.getElementById('lc-reset');
    const speedSel = document.getElementById('lc-speed');
    const svg = document.getElementById('lc-datapath');
    const fsm = document.getElementById('lc-fsm');
    const token = document.getElementById('lc-token');

    const blockEls = {};
    svg.querySelectorAll('[data-block]').forEach(function (g) { blockEls[g.getAttribute('data-block')] = g; });
    const wireEls = {};
    svg.querySelectorAll('[data-wire]').forEach(function (p) { wireEls[p.getAttribute('data-wire')] = p; });
    const valEls = {};
    svg.querySelectorAll('[data-val]').forEach(function (t) {
      valEls[t.getAttribute('data-val')] = { el: t, def: t.textContent };
    });
    const fsmNodes = {};
    fsm.querySelectorAll('[data-fsm]').forEach(function (g) { fsmNodes[g.getAttribute('data-fsm')] = g; });

    // Signals panel
    const sigEls = {};
    SIGNALS.forEach(function (name) {
      const li = el('li', 'sig');
      li.appendChild(el('span', 'sig__lamp'));
      li.appendChild(el('span', '', name));
      const v = el('span', 'sig__val', '0');
      li.appendChild(v);
      sigList.appendChild(li);
      sigEls[name] = { li: li, v: v };
    });

    // Picker
    const pickBtns = INSTRS.map(function (ins, idx) {
      const b = el('button', 'lc-pick', ins.asm);
      b.type = 'button';
      b.setAttribute('data-kind', ins.kind);
      b.setAttribute('aria-pressed', 'false');
      b.title = ins.where;
      b.addEventListener('click', function () { select(idx, true); });
      pickList.appendChild(b);
      return b;
    });

    let cur = 0;
    let step = 0;
    let timer = null;
    let tokenRaf = null;

    function renderEncoding(ins) {
      encBox.innerHTML = '';
      const asm = el('div', 'lc-encoding__asm');
      const code = el('code', '', ins.asm);
      asm.appendChild(code);
      asm.appendChild(el('small', '', '0x' + ins.hex + ' · ' + ins.where));
      encBox.appendChild(asm);
      const bf = el('div', 'bitfields');
      bf.setAttribute('role', 'list');
      ins.fields.forEach(function (f) {
        const d = el('div', 'bitfield');
        d.setAttribute('role', 'listitem');
        d.setAttribute('data-f', f[0]);
        d.appendChild(el('b', '', f[1]));
        d.appendChild(el('span', '', f[2]));
        bf.appendChild(d);
      });
      encBox.appendChild(bf);
    }

    function renderTimeline(ins) {
      timeline.innerHTML = '';
      ins.cycles.forEach(function (cy, i) {
        const li = el('li');
        const b = el('button', 'lc-tick');
        b.type = 'button';
        b.setAttribute('data-state', cy.state);
        if (cy.wait) b.classList.add('is-wait');
        if (cy.commit) b.classList.add('is-commit');
        b.textContent = STATE_SHORT[cy.state] + (cy.wait ? '*' : '');
        const small = el('small', '', 'c' + cy.n);
        b.appendChild(small);
        const sr = el('span', 'sr-only', ': cycle ' + cy.n + ', ' + STATE_LABEL[cy.state] + (cy.wait ? ' waiting' : '') + (cy.commit ? ', commit' : ''));
        b.appendChild(sr);
        b.addEventListener('click', function () { stop(); go(i); });
        li.appendChild(b);
        timeline.appendChild(li);
      });
    }

    function setVals(vals) {
      Object.keys(valEls).forEach(function (k) {
        valEls[k].el.textContent = (vals && vals[k]) || valEls[k].def;
      });
    }

    function animateToken(wires) {
      if (tokenRaf) cancelAnimationFrame(tokenRaf);
      token.classList.remove('is-on');
      if (reduceMotion) return;
      const paths = wires.map(function (w) { return wireEls[w]; })
        .filter(function (p) { return p && !p.classList.contains('dp-wire--ctl') && !p.classList.contains('dp-wire--ready'); });
      if (!paths.length) return;
      const lens = paths.map(function (p) { return p.getTotalLength(); });
      const total = lens.reduce(function (a, b) { return a + b; }, 0);
      const dur = Math.min(Number(speedSel.value) * 0.8, 900);
      const t0 = performance.now();
      token.classList.add('is-on');
      function frame(now) {
        const t = Math.min(1, (now - t0) / dur);
        let d = t * total;
        let i = 0;
        while (i < paths.length - 1 && d > lens[i]) { d -= lens[i]; i++; }
        const pt = paths[i].getPointAtLength(Math.min(d, lens[i]));
        token.setAttribute('cx', pt.x.toFixed(1));
        token.setAttribute('cy', pt.y.toFixed(1));
        if (t < 1) tokenRaf = requestAnimationFrame(frame);
        else token.classList.remove('is-on');
      }
      tokenRaf = requestAnimationFrame(frame);
    }

    function go(i) {
      const ins = INSTRS[cur];
      step = Math.max(0, Math.min(ins.cycles.length - 1, i));
      const cy = ins.cycles[step];

      Object.keys(fsmNodes).forEach(function (k) { fsmNodes[k].classList.toggle('is-active', k === cy.state); });

      const active = new Set(cy.blocks || []);
      const commits = new Set(cy.commitBlocks || []);
      Object.keys(blockEls).forEach(function (k) {
        const g = blockEls[k];
        g.classList.toggle('is-active', active.has(k) && !commits.has(k));
        g.classList.remove('is-commit');
        if (commits.has(k)) {
          // restart the pop animation
          void g.getBBox();
          g.classList.add('is-commit');
        }
      });
      const wires = new Set(cy.wires || []);
      Object.keys(wireEls).forEach(function (k) {
        wireEls[k].classList.toggle('is-active', wires.has(k));
        wireEls[k].classList.toggle('is-stall', wires.has(k) && !!cy.wait);
      });
      setVals(cy.vals);
      animateToken(cy.wires || []);

      const sig = cy.sig || {};
      SIGNALS.forEach(function (name) {
        const v = sig[name];
        const on = v !== undefined && v !== 0 && v !== '0';
        const waiting = name === 'io_ready' && !!cy.wait;
        sigEls[name].li.classList.toggle('is-on', on);
        sigEls[name].li.classList.toggle('is-wait', waiting);
        sigEls[name].v.textContent = v === undefined ? (name === 'wb_sel' ? '–' : '0') : String(v);
      });

      Array.prototype.forEach.call(timeline.querySelectorAll('.lc-tick'), function (b, k) {
        b.classList.toggle('is-current', k === step);
        b.classList.toggle('is-past', k < step);
        if (k === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });

      cycleLbl.textContent = 'cycle ' + cy.n + ' · ' + (step + 1) + ' of ' + ins.cycles.length + ' · ' + STATE_LABEL[cy.state] + (cy.wait ? '*' : '');
      narration.textContent = cy.text;

      if (cy.retire || cy.committed) {
        retireEl.textContent = cy.retire ? cy.retire : 'committed: ' + cy.committed;
        retireEl.classList.remove('is-fresh');
        void retireEl.offsetWidth;
        retireEl.classList.add('is-fresh');
      } else if (step === 0) {
        retireEl.textContent = 'waiting for the commit cycle…';
        retireEl.classList.remove('is-fresh');
      }

      prevBtn.disabled = step === 0;
      nextBtn.disabled = step === ins.cycles.length - 1;
    }

    function setPlayLabel(playing) {
      playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      const atEnd = step >= INSTRS[cur].cycles.length - 1;
      playBtn.querySelector('span').textContent = playing ? 'Pause' : (atEnd ? 'Replay' : 'Play');
    }

    function stop() {
      if (timer) { clearTimeout(timer); timer = null; }
      setPlayLabel(false);
    }

    function tick() {
      const ins = INSTRS[cur];
      if (step >= ins.cycles.length - 1) { stop(); return; }
      go(step + 1);
      const cy = ins.cycles[step];
      const delay = Number(speedSel.value) * (cy.wait ? 0.55 : 1);
      if (step < ins.cycles.length - 1) timer = setTimeout(tick, delay);
      else { timer = null; setPlayLabel(false); }
    }

    function play() {
      const ins = INSTRS[cur];
      if (step >= ins.cycles.length - 1) go(0);
      setPlayLabel(true);
      timer = setTimeout(tick, Number(speedSel.value));
    }

    function select(idx, autoplay) {
      stop();
      cur = idx;
      pickBtns.forEach(function (b, k) { b.setAttribute('aria-pressed', k === idx ? 'true' : 'false'); });
      renderEncoding(INSTRS[idx]);
      renderTimeline(INSTRS[idx]);
      retireEl.textContent = 'waiting for the commit cycle…';
      go(0);
      setPlayLabel(false);
      if (autoplay && !reduceMotion) play();
    }

    playBtn.addEventListener('click', function () { if (timer) stop(); else play(); });
    prevBtn.addEventListener('click', function () { stop(); go(step - 1); });
    nextBtn.addEventListener('click', function () { stop(); go(step + 1); setPlayLabel(false); });
    resetBtn.addEventListener('click', function () { stop(); retireEl.textContent = 'waiting for the commit cycle…'; go(0); setPlayLabel(false); });

    root.addEventListener('keydown', function (e) {
      if (e.target.tagName === 'SELECT') return;
      if (e.key === 'ArrowRight') { e.preventDefault(); stop(); go(step + 1); setPlayLabel(false); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); stop(); go(step - 1); setPlayLabel(false); }
    });

    select(1, false);

    // Autoplay once when the simulator first scrolls into view
    if (!reduceMotion && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { io.disconnect(); if (!timer && step === 0) play(); }
        });
      }, { threshold: 0.45 });
      io.observe(root);
    }
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); });
  });
})();
