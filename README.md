# DSD-8 Processor

**An 8-bit Harvard processor in Verilog, with an RSA security enclave, a hardware debugger, and an RTL-to-GDSII implementation**

Digital System Design · course project · Team: **Abdul Qadeer (A)**, **Hitesh Kumar (B)**, **Afzal Khan (C)**

**The project at a glance.** *How to read it:* left, the processor's blocks and its control states; middle, two real instructions (`ADD R3, R3, R1` and `OUT 0x02, R3`) decoded bit by bit and followed cycle by cycle; right, the measured results; bottom, our extension.

![DSD-8 at a glance](doc/img/overview.png)

> Example: `ADD R3, R3, R1` is the 16-bit word `0x46C8`. Its fields are opcode 0100 (ADD), rd 011, rs1 011, rs2 001. It takes 3 clock cycles: FETCH reads 46C8, EXECUTE adds R3 + R1, and WRITEBACK writes R3, the flags and the next PC at one clock edge.

| Check | Command | Result |
|---|---|---|
| Lint (Verilator `-Wall`) | `make lint` | clean |
| Unit testbenches | `make test` | **19 / 19 pass** |
| Conformance T01–T40 + 2 supplied samples | `make conformance` | **42 / 42 pass** |
| Extra directed + 10 seeded random programs | `make extra` | **17 / 17 pass** |
| Injected-bug detection (mutation testing) | `python3 scripts/mutation_check.py` | **35 / 35 caught** |
| FPGA (Basys 3, Artix-7) | `run_yosys.bat` | 238 LUTs (1.1 %) |
| ASIC (SkyWater 130 nm) | `bash asic/run_asic.sh` | 0.25 mm², timing met at 50 MHz |

Every number in this README was produced by the scripts in this repository.

---

## Contents

1. [Team and delegation of tasks](#1-team-and-delegation-of-tasks)
2. [Project implementation Gantt chart](#2-project-implementation-gantt-chart)
3. [Tools used](#3-tools-used)
4. [Introduction](#4-introduction)
5. [System design requirements](#5-system-design-requirements)
6. [Introduction to our additional part: RSA security enclave and hardware debugger](#6-introduction-to-our-additional-part-rsa-security-enclave-and-hardware-debugger)
7. [Process of development](#7-process-of-development)
8. [Module-by-module implementation and gradual integration](#8-module-by-module-implementation-and-gradual-integration)
9. [Timing diagrams: how each instruction executes](#9-timing-diagrams-how-each-instruction-executes)
10. [Reported bugs and how they were resolved](#10-reported-bugs-and-how-they-were-resolved)
11. [Testbench design strategy](#11-testbench-design-strategy)
12. [Performance on our testbenches](#12-performance-on-our-testbenches)
13. [Performance on testbenches written by others](#13-performance-on-testbenches-written-by-others)
14. [CPI, bottlenecks and possible design improvements](#14-cpi-bottlenecks-and-possible-design-improvements)
15. [Implementation: Yosys, FPGA and RTL to GDSII](#15-implementation-yosys-fpga-and-rtl-to-gdsii)
16. [Key takeaways, development cycle, challenges and lessons learned](#16-key-takeaways-development-cycle-challenges-and-lessons-learned)
17. [References](#17-references)
18. [How to run everything](#18-how-to-run-everything)
19. [Repository layout](#19-repository-layout)

---

## 1. Team and delegation of tasks

**Figure 1.1 – The three members and what each one owns.** *How to read it:* one card per member: the core modules (frozen spec split), the extension part, and the verification and documents; the bar is the member's share of the 145 repository files. The strip at the bottom is the order in which the work was pushed to GitHub.

![Team](doc/img/team.png)

> Example: Hitesh Kumar (B) owns `register_file`, `alu` and `flags_reg`. His push B1 is the second step of the push order, after C0, and his share is 48 of 145 files (33 %).

Ownership was agreed in writing at milestone M1 ([`doc/m1/team_and_ownership.md`](doc/m1/team_and_ownership.md)) and enforced on GitHub with CODEOWNERS: a pull request that touches a member's module needs that member's approval. The eleven frozen modules follow the A/B/C split of the specification. Everything else was divided by subject, so each member owns about a third of the repository.

| Member | Spec modules (RTL + testbench) | Integration / extension | Verification and documents | Files |
|---|---|---|---|---|
| **A · Abdul Qadeer** | `prog_counter`, `instr_memory`, `instr_decoder` | `dsd8_cpu` integration (shared); RSA enclave, debugger, `dsd8_secure_top` | system testbenches, conformance groups T1 and T4, design report, microarchitecture, enclave and timing docs | 48 |
| **B · Hitesh Kumar** | `register_file`, `alu`, `flags_reg` | RSA engine `rsa_modexp` | constrained-random ALU test, conformance group T3, extra and random programs, mutation analysis, verification report, bug log | 48 |
| **C · Afzal Khan** | `data_memory`, `control_unit`, `io_bus` | board top (`dsd8_top`, 7-seg, debouncer), `cpu_mailbox` | conformance groups T2, T5, T6, Makefile, lint, GitHub CI, FPGA pins, control-signal table, demo guide | 49 |

**Working agreement:**

- One branch per module or feature.
- A pull request into `main`, approved by the code owner.
- Every bug logged the same day with an honest *found by*.
- Every fix comes with a test that would have caught it.
- Milestone commits are tagged `m1` … `m5`, `final`.

The push order **C0 → B1 → C1 → A1 → B2 → C2 → A2** keeps CI green after every merge (see Figure 8.2 in [Section 8](#8-module-by-module-implementation-and-gradual-integration)).

---

## 2. Project implementation Gantt chart

**Figure 2.1 – Implementation schedule by course week, following the milestone weeks of the specification (M1 at the end of W11 … M6 in W16).** Bar colour shows the owner (A blue, B orange, C green, grey = whole team); diamonds are milestone tags in Git. The extension, the GitHub push and this report came after M6. *How to read it:* one row per task, one column per course week; read left to right.

![Gantt chart](doc/img/gantt.png)

> Example: the row *register_file, alu, constrained-random TB* is an orange (B) bar in W12. It ends at the M2 diamond, which is the Git tag `m2` (dcf09f9).

| Git tag | Commit | Content |
|---|---|---|
| `m1` | c87b694 | ownership, microarchitecture, control table, CI on stubs |
| `m2` | dcf09f9 | decoder, register file, ALU with their testbenches |
| `m3` | 822adbe | all modules, `dsd8_cpu` integrated, T05 / T01 / T23 pass |
| `m4` | edb8d07 | every module has a testbench, board top, T01–T30 pass |
| `m5` | 96b005c | 40 / 40, extra + random programs, mutation analysis |
| `final` | 4901867 | board demo, design report, defence preparation |
| `ext-enclave` | 59e2a9e | RSA engine and enclave |
| `ext-secure-channel` | e6471b7 | two-processor secure channel |
| `ext-debugger` | c478f00 | mode selector and hardware debugger |

---

## 3. Tools used

**Figure 3.1 – The tool flow from source code to layout.** *How to read it:* ten steps, left to right and then the second row; each card names the tool, what it does here, and what it produces (green line).

![Tool flow](doc/img/toolchain.png)

> Example: a change to `rtl/alu.v` is written in VS Code (1), simulated by Icarus (2) and inspected in GTKWave (3); Verilator lints it (4); the Python runner diffs every program's trace against the golden model (5); the pull request runs CI on GitHub (6); Yosys (7), OpenROAD (8) and KLayout (9) take it to silicon, and the Basys 3 (10) shows the result.

**Figure 3.2 – The tools in use on this project.** *How to read it:* six panels, each a real screen or real output from this repository: the RTL source, the test run, a waveform, the lint run, a synthesized schematic and the routed chip.

![Tools in use](doc/img/tools.png)

> Example: the Icarus panel shows `19 / 19 passed`, `42 / 42 passed` and `17 / 17 passed`; the GTKWave panel shows the same T36 program that Section 9 explains cycle by cycle.

| Tool | What we used it for | Why |
|---|---|---|
| **Visual Studio Code** | editing Verilog, assembly, Python and Markdown; integrated terminal; Git | one free editor for every file type; Verilog syntax highlighting via the Verilog-HDL extension |
| **Icarus Verilog 12** (`iverilog`, `vvp`) | compiling and simulating every testbench, the conformance harness and the cycle-trace viewer | free and scriptable from Python, so the same commands run on our PCs and in GitHub CI |
| **GTKWave** | viewing VCD waveforms; saved signal layouts in `tb/*.gtkw` | opens Icarus VCD dumps directly |
| **Verilator** `--lint-only` | static lint of the top levels on every push | catches width mismatches, unused signals and latches that simulation does not |
| **Python 3** | assembler, golden simulator, test runners, random-program generator, mutation script, RSA key analysis | the supplied tools were Python; our scripts reuse them |
| **Git + GitHub** (Actions, CODEOWNERS) | version control, branch per member, pull-request review, CI | required by the course workflow |
| **Yosys** | hierarchy check, RTL schematics, gate counts, FPGA (Artix-7) and ASIC synthesis | open-source synthesis that runs on Windows and Linux |
| **OpenROAD** + SkyWater **sky130** PDK | floorplan, power grid, placement, clock tree, routing, static timing, power | open RTL-to-GDSII flow |
| **KLayout** | writing the GDSII file and rendering the layout pictures | reads DEF and the sky130 cell library |

**ModelSim and EDA Playground were not used.** Icarus runs offline and inside CI with the same scripts, and that mattered more to us than a graphical simulator. The tools also taught us a lesson. The first Windows PC had Icarus 0.9.7, which rejects `-P`, 2-D arrays and parameter part-selects (bug #8). We made the code portable, added a version check, and standardised on Icarus 12.

---

## 4. Introduction

DSD-8 is an 8-bit Harvard processor defined by the course specification. The specification fixed the following:

- **ISA:** 16 instructions in 5 formats, 16-bit instruction words.
- **Registers:** eight 8-bit registers R0–R7, a 9-bit program counter, and four flags Z, N, C, V.
- **Memories:** a 512 × 16 instruction memory and a 256 × 8 data memory.
- **I/O:** memory-mapped, with an `io_ready` handshake.
- **Modules:** eleven Verilog modules whose port lists are frozen.
- **Trace interface:** graded against a golden instruction-set simulator.

Our job was to write the behaviour of every module, integrate them, verify the processor and bring it up on a Digilent Basys 3 board.

We chose a **multi-cycle** microarchitecture. Every instruction passes through FETCH → EXECUTE → WRITEBACK (3 cycles). IN and OUT replace WRITEBACK with MEM_IO, which waits as long as the device holds `io_ready` low.

**Our additional part** is a hardware **RSA security enclave**. It lets two DSD-8 processors check each other's keys and then exchange only encrypted data. A built-in **hardware debugger** is selected by a boot-time mode switch. We then took the core from RTL to a **GDSII layout** in the open SkyWater 130 nm process.

### What was fixed and what we built

| Fixed by the specification (given) | Built by our team |
|---|---|
| ISA: 16 opcodes, 5 formats | RTL behaviour of every module (all modules were empty skeletons) |
| Harvard architecture, register / memory sizes, flags | `dsd8_cpu` integration glue and the retire (trace) interface |
| Port lists of the 11 core modules and `dsd8_top` | 19 self-checking unit testbenches, T01–T40, extra and random programs |
| I/O port map and `io_ready` protocol | board top: clock ÷ 4, reset synchroniser, debouncer, 7-segment driver |
| Assembler `dsd8asm.py`, golden simulator `dsd8sim.py` | mutation testing, cycle-trace viewer, waveform tools, website |
| Conformance harness `tb_dsd8.v`, peripheral models (UART, timer, SLOW_ECHO) | RSA enclave, secure channel, debugger, Yosys and RTL-to-GDSII flow |

### The instruction set (fixed)

| Format | Bits 15–12 | 11–9 | 8–0 | Used by |
|---|---|---|---|---|
| R | opcode | rd | rs1 (8:6), rs2 (5:3) | ADD SUB AND OR XOR SHL SHR CMP |
| I | opcode | rd | 0, imm8 (7:0) | LDI |
| M | opcode | rd | rs1 (8:6) | LD, ST |
| J | opcode | cond | addr9 (8:0) | JMP, Bcc |
| P | opcode | rd | dir (8), port (7:0) | IN (dir 0), OUT (dir 1) |

| op | instr | operation | op | instr | operation |
|---|---|---|---|---|---|
| 0 | NOP | — | 8 | XOR | rd ← rs1 ^ rs2 |
| 1 | LDI | rd ← imm8 | 9 | SHL | rd ← rs1 << 1, C = bit 7 |
| 2 | LD | rd ← DMEM[R[rs1]] | A | SHR | rd ← rs1 >> 1 (logical), C = bit 0 |
| 3 | ST | DMEM[R[rs1]] ← rd | B | CMP | flags of rs1 − rs2, no register write |
| 4 | ADD | rd ← rs1 + rs2 | C | JMP | PC ← addr9 |
| 5 | SUB | rd ← rs1 − rs2 | D | Bcc | if cond: PC ← addr9 (BEQ BNE BCS BCC BMI BPL BVS BVC) |
| 6 | AND | rd ← rs1 & rs2 | E | IN / OUT | rd ↔ port, waits for `io_ready` |
| 7 | OR | rd ← rs1 \| rs2 | F | HLT | stop |

Only ADD, SUB, AND, OR, XOR, SHL, SHR and CMP write the flags. After SUB / CMP, C = 1 means *no borrow*.

### Byte-level decoding examples

The values below come from our assembler (`tools/dsd8asm.py`).

| Assembly | Hex | Binary fields | What the hardware does |
|---|---|---|---|
| `LDI R1, 13` | `120D` | `0001 001 0 00001101` | R1 ← 0x0D |
| `ADD R3, R3, R1` | `46C8` | `0100 011 011 001 000` | R3 ← R3 + R1, flags written |
| `CMP R2, R5` | `B0A8` | `1011 000 010 101 000` | flags ← R2 − R5, no register write |
| `BEQ 0x00A` | `D00A` | `1101 000 000001010` | if Z = 1: PC ← 0x00A |
| `ST [R1], R2` | `3440` | `0011 010 001 000000` | DMEM[R1] ← R2 |
| `LD R3, [R1]` | `2640` | `0010 011 001 000000` | R3 ← DMEM[R1] |
| `IN R4, 0x00` | `E800` | `1110 100 0 00000000` | R4 ← switches |
| `OUT 0x02, R3` | `E702` | `1110 011 1 00000010` | LEDs ← R3 |
| `JMP 0x004` | `C004` | `1100 000 000000100` | PC ← 0x004 |

---

## 5. System design requirements

The specification fixes the architecture, the module names and ports, the I/O protocol and the trace format. The table lists the requirements that shaped our design and the evidence that each is met (full traceability in [`doc/verification_report.md`](doc/verification_report.md) §7).

| Req | Requirement | How the design meets it | Verified by |
|---|---|---|---|
| R1–R2 | 8 general-purpose 8-bit registers | `register_file` 8 × 8, 2 read / 1 write | tb_register_file, T01, T03, X06 |
| R3 | exactly the eight ALU instructions set flags | `control_unit`: sets_flags = opcode 4…B | T04, T14, T27, T35, M11 |
| R4–R5 | IMEM 512 × 16 read-only, DMEM 256 × 8 | `instr_memory`, `data_memory` | tb_instr_memory, T10, T13 |
| R8–R9 | HLT stops; nothing changes afterwards | HALTED state, every enable 0 | tb_control_unit, M15, M19 |
| R11, R19–R21 | IN/OUT wait for `io_ready`; unmapped ports read 0x00 and never stall | MEM_IO state; `io_bus` decode | T34 (369 wait cycles), tb_io_bus, M08, M09 |
| R13, R22 | in-order retirement, one trace line per instruction | one instruction in flight; retire in the commit cycle | every conformance diff, tb_dsd8_cpu |
| R14 | a read in the write cycle returns the old value | no write-through | tb_register_file, M17 |
| R15 | one 9-bit adder for ADD/SUB/CMP; C = 1 means no borrow | `alu`: sum9 = a + b_eff + sub | tb_alu_random, M02, M04 |
| R16 | data memory reads 0x00, never X | `initial` block clears DMEM | tb_data_memory, T09, M10 |
| R17–R18 | branch from cond + flags; ST data from rd, address from rs1 | `control_unit` taken mux; read-port-2 select in `dsd8_cpu` | T24–T26, T11, T12, M05, M12 |
| R23 | unused trace fields forced to zero | retire glue in `dsd8_cpu` | T21, M07 |
| R24–R25 | unit testbench per module; constrained-random ALU with corner coverage | 19 testbenches; 96 000 random ALU pairs | verification report §2–3 |

### System illustration

**Figure 5.1 – Datapath of `dsd8_cpu` with the owner of each block (A, B, C).** Harvard: the 16-bit instruction bus and the 8-bit data bus are separate. The PC holds during an instruction, so the instruction-memory output acts as the instruction register. *How to read it:* follow the arrows from PC on the left to the write-back mux; border colour = owner.

![Datapath](doc/img/datapath.png)

> Example, `ADD R3, R3, R1` (`46C8`): PC → IMEM gives `46C8` → the decoder gives rs1 = 3, rs2 = 1, rd = 3 → the register file reads R3 and R1 → the ALU adds → the write-back mux (`wb_sel = 0`) sends the sum back to R3, and the flags register stores Z N C V.

**Figure 5.2 – Control-unit state machine.** Every enable is 0 except in the commit cycle: WRITEBACK, or MEM_IO when `io_ready = 1`. *How to read it:* each circle is a state; the arrows are the transitions taken at a rising clock edge.

![FSM](doc/img/fsm.png)

> Example, `IN R5, 0x40` in program T34: FETCH (cycle 21) → EXECUTE (22) → MEM_IO waits 7 cycles while `io_ready = 0` (23–29) → commits in cycle 30 → back to FETCH.

**Figure 5.3 – Execution flowchart of one instruction.** *How to read it:* start at the first box and follow the arrows; diamonds are decisions.

```mermaid
flowchart LR
    R([Reset: PC = 0, registers = 0]) --> F[FETCH<br/>IMEM PC → instruction]
    F --> E[EXECUTE<br/>decode, read registers, ALU]
    E --> Q{IN / OUT?}
    Q -- no --> W[WRITEBACK<br/>write rd / DMEM / flags<br/>PC ← PC+1 or target]
    Q -- yes --> M[MEM_IO<br/>hold io_rd / io_wr and port]
    M --> RDY{io_ready = 1?}
    RDY -- no: wait --> M
    RDY -- yes --> CM[commit: rd ← port or port ← rd<br/>PC ← PC+1]
    CM --> F
    W --> H{HLT?}
    H -- no --> F
    H -- yes --> HT([HALTED])
```

**Figure 5.4 – Module hierarchy of the two board tops, with owners.** *How to read it:* each module sits inside the one above it; colour shows the owner.

![Hierarchy](doc/img/hierarchy.png)

> Example: follow `dsd8_top` → `dsd8_cpu` → `alu`. The ALU (B) sits inside the core; the core sits inside the board top, next to `io_bus` and `seg7_driver` (C).

**Figure 5.5 – The same hierarchy as Yosys elaborates it (`hierarchy -check -top dsd8_cpu; show`).** *How to read it:* each box is one module instance; the lines are the port connections Yosys found while elaborating.

![Yosys block diagram](doc/yosys_asic/1_blocks_dsd8_cpu.png)

### Key design decisions (full record in [`doc/design_report.md`](doc/design_report.md))

| # | Decision | Why |
|---|---|---|
| D1 | multi-cycle FSM, 3 cycles per instruction | one instruction in flight, so in-order retirement and trace alignment hold by construction; a natural place to wait for `io_ready` |
| D2 | PC holds; IMEM output is the instruction register | the frozen `control_unit` has no IR-load output; no extra registers; `retire_pc = pc` |
| D3 | data memory cleared by an `initial` block | `data_memory` has no reset port; works in simulation and on the FPGA (see the ASIC finding in §15) |
| D4 | retire in the commit cycle with a flags bypass | all trace fields live in one cycle: `retire_flags = flags_we ? alu_flags : flags_out` |
| D5 | IN/OUT direction resolved in the `dsd8_cpu` glue | the frozen `control_unit` port list has no `io_dir` |
| D6 | I/O commits in the `io_ready` cycle (Mealy) | no extra register, one cycle less per I/O |
| D7 | board core clock = 100 MHz ÷ 4 = 25 MHz | simple, vendor-neutral |
| D8 | one 9-bit adder with `b_eff = ~b` for SUB/CMP | fewer LUTs; carry = no-borrow by construction |
| D9 | `io_bus` decodes 0x00–0x1F locally, forwards ≥ 0x20 | board ports always ready; only peripherals can stall |

---

## 6. Introduction to our additional part: RSA security enclave and hardware debugger

The core specification ends at a single processor. We asked what it would take for **two** DSD-8 processors to communicate securely, without changing the frozen ISA or any frozen module.

Our answer is an **enclave on the I/O bus**:

- It uses ports 0x50–0x5F, in the range the specification reserves for extensions.
- It holds a key pair in hardware.
- It computes *mᵉ mod n* on 16-bit operands.
- The processor drives it with ordinary `OUT` and `IN` instructions only.

**Figure 6.1 – `dsd8_secure_top`: two unchanged processors, one enclave each, and a byte mailbox.** *How to read it:* the two processors are at the ends; the lines are the only paths data can take between them.

![Secure system](doc/img/secure_system.png)

> Example: CPU A writes "DS" (0x4453) to its enclave. Enclave A encrypts it with B's public key into 0x6e34. The mailbox carries 6e then 34. Enclave B decrypts it back to 0x4453 for CPU B.

**Figure 6.2 – Protocol.** One round trip checks both private keys: the answer equals the challenge only if A decrypted correctly and B decrypted correctly. The verdict travels encrypted for A. *How to read it:* time runs top to bottom; each arrow is one message sent through the mailbox.

![Protocol](doc/img/protocol.png)

> Example: with both key bytes right (A 0x71, B 0x2B), the challenge comes back equal and B answers Enc_A(0x600D); with A's key byte wrong, the answer differs, B answers Enc_A(0x0BAD) and the board shows `EE`.

| Part | Function | Key numbers |
|---|---|---|
| `rsa_modexp` | right-to-left square-and-multiply; each modular multiply is bit-serial (one bit of the multiplier per clock, add and conditional subtract only) | ≤ 530 cycles per operation; 306 cycles for E = 3 |
| `rsa_enclave` (SECURE mode) | own key pair (N, E, write-only D), peer public key, ENCRYPT / DECRYPT / ENCRYPT_PEER, LOCK bit; a RES read stalls until done | full key check + data exchange: 5 392 cycles = 215.68 µs at 25 MHz, 14 RSA operations |
| `rsa_enclave` (DEBUG mode) | halt / resume / single-step, breakpoint, watchpoint, register view and deposit, 8-entry trace, counters, self-test (8 vectors), fault injection, error codes | complete 8-check debug session: 9 093 cycles |
| mode selector | BTNU held while reset is released → DEBUG; reset clears every key | mutation M34 proves the latch |
| `cpu_mailbox` | one byte each way, status flags, never stalls | 22 bytes when both keys are right first time |

### Byte level: encrypting 5 with N = 33, E = 3

| Instruction | Port | Byte | Meaning |
|---|---|---|---|
| OUT | 0x52 / 0x53 | 21 / 00 | N = 0x0021 = 33 |
| OUT | 0x54 / 0x55 | 03 / 00 | E = 3 |
| OUT | 0x50 / 0x51 | 05 / 00 | message = 5 |
| OUT | 0x58 (CTRL) | 01 | command ENCRYPT |
| IN | 0x5A (RES_LO) | 1A | the CPU waits about 304 cycles, then reads 26 |

5³ = 125 = 3 × 33 + 26, so the result is 0x1A. Decrypting with D = 7 gives 26⁷ mod 33 = 5.

On the real channel, "DS" "D8" (`4453 4438`) is sent from A to B as `6e34 37f1`, and "OK" "!!" (`4f4b 2121`) from B to A as `b47c 40b0`.

### Clock-level waveforms of the RTL (GTKWave)

**Figure 6.3 – The processor starts the engine with `OUT 0x50` (message) and `OUT 0x58` (ENCRYPT).** It then reads `IN R2, 0x5A` and waits in MEM_IO with `io_ready = 0`. *How to read it:* signal names are on the left, time runs left to right; for the CPU, `state` 0 / 1 / 2 / 3 = FETCH / EXECUTE / WRITEBACK / MEM_IO.

![CPU starts the engine](doc/rsa_wave/1_cpu_starts_engine.png)

> Example: `OUT 0x50, R1` puts the message byte 05 on `io_wdata`; `OUT 0x58` with 01 starts ENCRYPT; one clock later `bits_left` = 16 and `exponent` = ...0011 (E = 3).

**Figure 6.4 – One modular multiplication, one bit of y per clock: r = 2r (mod n); if y_bit, r = r + x (mod n).** For 1 × 5 mod 33, `r_partial` goes 1, 2, 5. *How to read it:* signal names are on the left, time runs left to right; for the CPU, `state` 0 / 1 / 2 / 3 = FETCH / EXECUTE / WRITEBACK / MEM_IO.

![One multiplication](doc/rsa_wave/2_one_multiplication.png)

> Example, x = 1 and y = 5 = binary 101: `y_bit` is 1 only at steps 3 and 1, so `r_partial` goes 0 → 1 (0 + 1) → 2 (2 × 1) → 5 (2 × 2 + 1). The product 5 is written to `res`.

**Figure 6.5 – The engine finishes.** `io_ready` rises, the IN commits R2 ← 0x1A and the PC advances. *How to read it:* signal names are on the left, time runs left to right; for the CPU, `state` 0 / 1 / 2 / 3 = FETCH / EXECUTE / WRITEBACK / MEM_IO.

![Result to CPU](doc/rsa_wave/4_result_to_cpu.png)

> Example: `result` = 001A, so `io_rdata` = 1A in the cycle `io_ready` rises; R2 ← 0x1A, and the LEDs later show 0001 1010.

**Figure 6.6 – Debugger: a breakpoint at 8 exponent bits left freezes every engine register (`res = 8404`).** *How to read it:* signal names are on the left, time runs left to right; for the CPU, `state` 0 / 1 / 2 / 3 = FETCH / EXECUTE / WRITEBACK / MEM_IO.

![Breakpoint](doc/rsa_wave/5_breakpoint_hit.png)

> Example: BP_BIT = 8. When `bits_left` reaches 8 in state CHECK, `dbg_halted` rises and `res` stays at 0x8404 until RESUME.

**Figure 6.7 – Three STEP commands: `hold` drops for exactly one clock each time, and the cycle counter goes 168 → 169 → 170 → 171.** *How to read it:* signal names are on the left, time runs left to right; for the CPU, `state` 0 / 1 / 2 / 3 = FETCH / EXECUTE / WRITEBACK / MEM_IO.

![Three steps](doc/rsa_wave/6_three_steps.png)

> Example: STEP 1 moves the engine CHECK → MULTIPLY; STEPs 2 and 3 move `steps_left` 16 → 15 → 14. Each STEP adds exactly 1 to `dbg_cycles` (168 → 171).

**Security argument and limits:**

- The private exponent cannot be read in SECURE mode. This is enforced in hardware and tested by mutation M21.
- After the public keys are exchanged, every mailbox word is ciphertext.
- `scripts/check_enclave_keys.py` tried all 256 × 128 wrong-key combinations for every challenge. After two weak challenges were removed (bug #14), no wrong key passes.
- It is a teaching design: 16-bit keys are easily factored, textbook RSA has no padding, and public keys are not authenticated.

Details: [`doc/security_enclave.md`](doc/security_enclave.md), [`doc/rsa_wave_guide.md`](doc/rsa_wave_guide.md).

---

## 7. Process of development

```mermaid
flowchart TD
    A[Specification] --> B[M1: microarchitecture,<br/>control table, CI]
    B --> C[M2–M3: each module<br/>+ its own testbench]
    C --> D[M3: integration,<br/>bring-up T05 → T01 → T23]
    D --> E[M4–M5: conformance<br/>vs golden model]
    E --> F[M5: random programs,<br/>mutation testing]
    F --> G[M6: board top,<br/>demo, reports]
    G --> H[Extension: RSA enclave,<br/>secure channel, debugger]
    H --> I[Yosys, FPGA,<br/>RTL → GDSII]
```

We followed the bring-up order of the toolchain guide:

1. **T05** (NOP: fetch, PC and trace only)
2. **T01** (LDI: register write-back)
3. **T23** (JMP: branch path)
4. ALU (T15–T22)
5. Memory (T09–T14)
6. Branches (T24–T30)
7. I/O (T31–T35)
8. Whole programs (T36–T40)

Each step adds exactly one new datapath path, so the first failing trace line always points at the newest piece of logic.

Debugging method: every program writes a ten-field retire trace (`seq pc ir rf_we rf_addr rf_data mem_we mem_addr mem_data ZNCV`), which is diffed against `tools/dsd8sim.py`. The runner prints the first differing line and field. We then open the waveform at that instruction's retire cycle only.

---

## 8. Module-by-module implementation and gradual integration

| Milestone | Modules / work | Owner | Testbench result at merge |
|---|---|---|---|
| M1 | control-signal table for all 16 opcodes × every state; repository, CI, stubs | A·B·C | CI green on stubs |
| M2 | `instr_decoder` (exhaustive 65 536-word check), `register_file`, `alu` (96 000 random pairs) | A, B | decoder, register file and ALU TBs pass |
| M3 | `prog_counter`, `flags_reg`, `data_memory`, `control_unit`, `io_bus`; `dsd8_cpu` glue | A, B, C | T05, T01, T23 pass |
| M4 | testbench for every module; system protocol TB; board top | A·B·C | T01–T30 pass |
| M5 | extra directed and seeded random programs, mutation analysis | B | 40 / 40 + 17 / 17 |
| M6 | board demo, design report, defence preparation | A·B·C | tb_dsd8_top: LEDs = 0x5B |
| Extension | `rsa_modexp` → `rsa_enclave` → `cpu_mailbox` → `dsd8_secure_top` → debugger | B, A, C, A | +7 testbenches, 15 more mutations |

### Key RTL of each member

**A – program counter** (`rtl/prog_counter.v`) and integration glue (`rtl/dsd8_cpu.v`):

```verilog
always @(posedge clk)
    if (!rst_n)      pc <= 9'h000;
    else if (pc_en)  pc <= pc_load ? branch_addr : pc + 9'd1;

// dsd8_cpu glue: the frozen control_unit cannot see IN vs OUT (decision D5)
assign io_rd = cu_io_rd & ~io_dir;
assign io_wr = cu_io_wr &  io_dir;
assign ra2   = (opcode == OP_ST || opcode == OP_IO) ? rd : rs2;
assign retire_flags = flags_we ? alu_flags : flags_out;   // decision D4
```

**B – ALU** (`rtl/alu.v`): one 9-bit adder for ADD, SUB and CMP:

```verilog
wire       subtract = (op == OP_SUB) || (op == OP_CMP);
wire [7:0] b_eff    = subtract ? ~b : b;
wire [8:0] sum9     = {1'b0, a} + {1'b0, b_eff} + subtract;   // C = sum9[8] = no borrow
wire       add_ovf  = (a[7] == b_eff[7]) && (sum9[7] != a[7]);
```

Example: SUB 0x05 − 0x07 → b_eff = F8, sum9 = 0x05 + 0xF8 + 1 = 0x0FE → result FE, C = 0 (borrow), N = 1.

**C – control unit** (`rtl/control_unit.v`) and I/O bus (`rtl/io_bus.v`):

```verilog
S_FETCH:   next_state = S_EXECUTE;
S_EXECUTE: next_state = is_io ? S_MEMIO : S_WB;
S_WB:      next_state = (opcode == OP_HLT) ? S_HALTED : S_FETCH;
S_MEMIO:   next_state = io_ready ? S_FETCH : S_MEMIO;   // stall while not ready

// io_bus: local ports are always ready, peripherals (>= 0x20) may stall
assign io_ready = is_ext ? (request & periph_ready) : request;
```

**Figure 8.2 – Gradual integration, measured: tests passing after each member's push, replaying the push order on a fresh copy of the starter repository.** *How to read it:* x axis = the order in which members pushed; y axis = tests passing after that push.

![Gradual integration](doc/img/integration.png)

> Example: after push A1 (PC, decoder and the `dsd8_cpu` integration arrive), unit testbenches go from 7 to 11 and conformance programs from 0 to 18, because the core can now run whole programs.

---

## 9. Timing diagrams: how each instruction executes

The first two diagrams are **GTKWave screenshots of the RTL simulation** (Icarus), made with `run_cycle_trace.bat`. `state` 0, 1, 2, 3 = FETCH, EXECUTE, WRITEBACK, MEM_IO. One clock is 10 ns in simulation and 40 ns on the board.

**Figure 9.1 – T36 multiply (RTL), first 34 cycles.** *How to read it:* signal names are on the left, time runs left to right; for the CPU, `state` 0 / 1 / 2 / 3 = FETCH / EXECUTE / WRITEBACK / MEM_IO.

![T36 RTL waveform](doc/img/rtl_t36_gtkwave.png)

> Example, read along the first instructions:
>
> - `state` repeats 0 → 1 → 2.
> - `rf_we`, `pc_en` and `retire` pulse only in WRITEBACK.
> - `imem_addr` changes at the edge that ends WRITEBACK.
> - `120D` (LDI R1, 13) writes R1. `B0A8` (CMP R2, R5) asserts `flags_we` but not `rf_we`. `C004` (JMP) asserts `pc_load`.

**Figure 9.2 – T34 slow I/O (RTL).** *How to read it:* signal names are on the left, time runs left to right; for the CPU, `state` 0 / 1 / 2 / 3 = FETCH / EXECUTE / WRITEBACK / MEM_IO.

![T34 RTL waveform](doc/img/rtl_t34_gtkwave.png)

> Example, read along the first instructions:
>
> - `OUT 0x40, R1` (`E340`) sits in MEM_IO (state 3) with `io_wr = 1` until the SLOW_ECHO device raises `io_ready`.
> - `IN R5, 0x40` (`EA40`) then waits 7 cycles with `io_rd = 1`.
> - Nothing commits while `io_ready = 0`. In the `io_ready` cycle, `rf_we`, `pc_en` and `retire` fire together.

The diagrams below are drawn by the cycle-accurate model of our RTL (same cycle counts as Icarus for all 59 programs). The shaded column is the commit cycle, the only kind of cycle in which state changes.

**Figure 9.3 – LDI R1, 0x0D: imm8 goes straight to the write-back mux (`wb_sel = 2`); no flags.** *How to read it:* time runs left to right, one column per clock cycle; the shaded column is the commit cycle.

![LDI](doc/img/t_ldi.png)

> Example: in the shaded commit cycle `wd` = 0D and `rf_we` = 1, so R1 ← 0x0D at the edge; ZNCV does not change.

**Figure 9.4 – ADD R3, R1, R2: the result is written and all four flags update at the same edge (7F + 01 = 80 → N = 1, V = 1).** *How to read it:* time runs left to right, one column per clock cycle; the shaded column is the commit cycle.

![ADD](doc/img/t_add.png)

> Example, R1 = 7F and R2 = 01: in the shaded cycle `wd` = 80 and ZNCV becomes 0101 (N = 1, V = 1); the trace line is `0003 002 4650 1 3 80 0 00 00 0101`.

**Figure 9.5 – CMP → BEQ (taken): CMP sets flags but `rf_we` stays 0; BEQ reads Z = 1 and asserts `pc_load`.** *How to read it:* time runs left to right, one column per clock cycle; the shaded column is the commit cycle.

![CMP BEQ](doc/img/t_cmp_beq.png)

> Example, R1 = R2 = 05: CMP sets Z = 1 without writing a register (`rf_we` = 0); BEQ 0x005 then commits with `pc_load` = 1, so the next FETCH is at 005.

**Figure 9.6 – BNE (not taken): still 3 cycles; `pc_en = 1`, `pc_load = 0`.** *How to read it:* time runs left to right, one column per clock cycle; the shaded column is the commit cycle.

![BNE](doc/img/t_bne.png)

> Example: `CMP R1, R1` sets Z = 1, so BNE is not taken: `pc_load` = 0 and the PC simply goes to the next address.

**Figure 9.7 – ST [R1], R2 → LD R4, [R1]: the address is the contents of rs1; ST asserts `mem_we`; LD selects DMEM data (`wb_sel = 1`).** *How to read it:* time runs left to right, one column per clock cycle; the shaded column is the commit cycle.

![ST LD](doc/img/t_st_ld.png)

> Example, R1 = 10 and R2 = 5A: ST writes DMEM[10] ← 5A (`mem_we` = 1); `LD R4, [R1]` then reads 5A into R4 (`wb_sel` = 1).

**Figure 9.8 – JMP 0x003: `pc_load = 1` in the commit cycle; the next FETCH is at the target.** *How to read it:* time runs left to right, one column per clock cycle; the shaded column is the commit cycle.

![JMP](doc/img/t_jmp.png)

> Example: `JMP 0x003` at PC 001 commits with `pc_load` = 1, so the instruction at 002 is skipped and the next FETCH is at 003.

**Figure 9.9 – OUT 0x02, R3 (LEDs): local port, `io_ready = 1` in the first MEM_IO cycle, so OUT also takes 3 cycles.** *How to read it:* time runs left to right, one column per clock cycle; the shaded column is the commit cycle.

![OUT](doc/img/t_out_led.png)

> Example, R3 = 5B: `io_wr` = 1 and `io_ready` = 1 in the same MEM_IO cycle, so the LEDs become 0101 1011 at that edge.

**Figure 9.10 – OUT / IN to SLOW_ECHO: the device holds `io_ready` low; the request stays asserted and nothing commits until `io_ready = 1`.** *How to read it:* time runs left to right, one column per clock cycle; the shaded column is the commit cycle.

![Slow I/O](doc/img/t_slow_io.png)

> Example: `OUT 0x40, R1` waits until the device raises `io_ready` (port 40 ← 5A); `IN R2, 0x40` then waits again and reads 5A back into R2.

**Figure 9.11 – HLT: retires once (`retire = 1`, `pc_en = 0`) and stays in HALTED, where every enable is 0.** *How to read it:* time runs left to right, one column per clock cycle; the shaded column is the commit cycle.

![HLT](doc/img/t_hlt.png)

> Example: after the NOP, HLT retires once with `retire` = 1 and `pc_en` = 0; the PC stays where it is and the state stays HALTED.

### Byte-level execution example

This program stores a byte, loads it back, reads the switches (0x3C) and drives the LEDs. The rows are the golden-model trace.

| # | PC | IR | Instruction | Register write | Memory write | Bytes on the buses |
|---|---|---|---|---|---|---|
| 1 | 000 | 1240 | `LDI R1, 0x40` | R1 ← 40 | — | imm8 40 → write-back mux → R1 |
| 2 | 001 | 14A5 | `LDI R2, 0xA5` | R2 ← A5 | — | imm8 A5 → R2 |
| 3 | 002 | 3440 | `ST [R1], R2` | — | DMEM[40] ← A5 | rd1 = 40 → address, rd2 = A5 → wdata, `mem_we = 1` |
| 4 | 003 | 2640 | `LD R3, [R1]` | R3 ← A5 | — | address 40 → DMEM rdata A5 → R3 |
| 5 | 004 | E800 | `IN R4, 0x00` | R4 ← 3C | — | port 00, `io_rd = 1`, `io_ready = 1`, io_rdata 3C → R4 |
| 6 | 005 | E702 | `OUT 0x02, R3` | — | — | port 02, `io_wr = 1`, io_wdata A5 → LED register |
| 7 | 006 | F000 | `HLT` | — | — | `pc_en = 0` → HALTED |

More detail: [`doc/timing_guide.md`](doc/timing_guide.md), [`doc/m1/control_signal_table.md`](doc/m1/control_signal_table.md).

---

## 10. Reported bugs and how they were resolved

We logged **17 bugs**, costing **151 minutes** in total from first symptom to verified fix ([`doc/bug_log.md`](doc/bug_log.md)). Each row was committed together with its fix; use `git show <commit>` to see the change.

| Found by | Bugs |
|---|---|
| inspection | 6 (#3, 7, 9, 11, 13, 16) |
| review / analysis (including mutation analysis) | 5 (#10, 12, 14, 15, 17) |
| unit test | 4 (#1, 2, 5, 6) |
| conformance diff | 2 (#4, 8) |

### Examples

**Bug #4: empty trace at first bring-up** (run_conformance.py · conformance diff · 15 min · commit 822adbe)

- *Symptom:* T05 gave `gold = 9, dut = 0` lines. vvp printed `$readmemh: Unable to open program.hex`.
- *Root cause:* `iverilog -P` only overrides parameters of root modules, so the hierarchical `-Ptb_dsd8.imem.IMAGE=...` was silently ignored.
- *Fix:* the runner copies each test image to `<test>.run/program.hex` and runs vvp there. The harness and the RTL are unchanged.
- *Lesson:* because T05 tests nothing but fetch, the fault could only be in the runner.

**Bug #6: board top never left reset** (dsd8_top.v · unit test · 10 min · commit edb8d07)

- *Symptom:* LEDs, halted and 7-seg were all X after the program.
- *Root cause:* the clock divider was held in reset, so the core-domain reset synchroniser never clocked in a 0.
- *Fix:* the divider runs freely, and the synchroniser flops have initial values.

**Bug #8: every test errored on a Windows PC** (runner, dsd8_top.v, tb_alu_random.v · conformance diff · 25 min · commit b56044e)

- *Symptom:* every test reported `invalid option -- P` and `only 1 dimensional arrays`.
- *Root cause:* the PC had Icarus 0.9.7 (2013).
- *Fix:* removed `-P`, replaced the parameter part-select with a wire slice, flattened the coverage arrays, and made the batch file warn about Icarus 0.9.x.

**Bug #14: weak RSA challenges** (protocol design · review · 15 min · commit e6471b7)

- *Symptom:* an exhaustive search of all 256 × 128 wrong-key pairs showed that challenges 0x4A18 and 0x4A2B were accepted by two wrong key pairs.
- *Root cause:* with two wrong keys, the composed map can return the challenge by coincidence.
- *Fix:* those challenges were dropped. The 8 we use are proven to admit no false pass, and the script is kept as evidence.

**Bug #16: program silently too large** (enclave_client.asm · inspection · 8 min · commit c478f00)

- *Symptom:* the client program assembled to 515 words with no warning, but the instruction memory holds 512.
- *Fix:* shortened it to 501 words; `run_unit_tests.py` now refuses any program over 512 words.

| # | Module | Found by | Cost | Commit |
|---|---|---|---|---|
| 1 | tb_alu_example.v (supplied) | unit test | 3 min | dcf09f9 |
| 2 | tb_alu_random.v | unit test | 4 min | dcf09f9 |
| 3 | scripts/lint.sh | inspection | 6 min | 822adbe |
| 4 | scripts/run_conformance.py | conformance diff | 15 min | 822adbe |
| 5 | tb_dsd8_cpu.v | unit test | 5 min | edb8d07 |
| 6 | rtl/dsd8_top.v | unit test | 10 min | edb8d07 |
| 7 | tb/*.v | inspection | 2 min | edb8d07 |
| 8 | runner, dsd8_top.v, tb_alu_random.v | conformance diff | 25 min | b56044e |
| 9 | rtl/mailbox.v | inspection (lint) | 4 min | 59e2a9e |
| 10 | enclave_client.asm | review | 20 min | 59e2a9e |
| 11 | tb_dsd8_secure_top.v | inspection | 3 min | 59e2a9e |
| 12 | tb_dsd8_secure_top.v | review (mutation) | 10 min | 59e2a9e |
| 13 | scripts/run_unit_tests.py | inspection | 5 min | 59e2a9e |
| 14 | tests/secure (protocol) | review | 15 min | e6471b7 |
| 15 | tb_dsd8_secure_top.v | review (mutation) | 10 min | e6471b7 |
| 16 | enclave_client.asm | inspection | 8 min | c478f00 |
| 17 | tb_rsa_debug.v | review (mutation) | 6 min | c478f00 |

---

## 11. Testbench design strategy

Verification was organised in layers, climbed from the bottom up. A failure at a higher layer is then cheap to debug, because the layers below already pass.

| Layer | What | Where | How it checks |
|---|---|---|---|
| 1 Unit | one self-checking testbench per module | `tb/tb_<module>.v` | prints PASS / FAIL; expected values from an independent reference |
| 1 Random | constrained-random ALU: 12 000 pairs per operation, 25 % corner operands | `tb_alu_random.v` | integer-arithmetic reference + flag and corner coverage bins |
| 1 Exhaustive | all 65 536 instruction words through the decoder | `tb_instr_decoder.v` | div/mod reference, not bit slices, so it cannot share the RTL's mistake |
| 2 System protocol | cycle-level invariants on the integrated CPU | `tb_dsd8_cpu.v` | retire exactly once; PC never moves without retire; bus stable and nothing commits while stalled; no X |
| 3 Conformance | 40 single-behaviour programs + 2 spec samples | `tests/conformance` | ten-field retire trace diffed against the golden simulator |
| 4 Corner + random programs | 7 directed corner programs, 10 seeded random 300-instruction programs | `tests/extra` | same trace diff |
| Meta: mutation | 35 classic bugs injected one at a time | `scripts/mutation_check.py` | a suite is useful only if some test fails for each injected bug |

Two principles mattered most:

1. **Never compute the expected value the way the RTL does.** The ALU reference uses signed integer arithmetic instead of an adder, and the decoder reference uses division instead of slicing.
2. **Test the tests.** Mutation analysis showed which suite catches what:

| Injected bug | Unit TBs | Conformance | Extra + random |
|---|---|---|---|
| M01 rf_we asserted for CMP | killed | killed | killed |
| M06 trace flags one instruction late | **survived** | killed | killed |
| M08 io_ready ignored for the state | killed | **survived** | **survived** |
| M14 unmapped ports read the switches | killed | **survived** | **survived** |
| M15 PC advances past HLT | killed | **survived** | **survived** |
| M21 private key byte readable | killed | — | — |
| M34 mode strap not latched at reset | killed | — | — |

Conformance alone misses M08, M14 and M15, and unit tests alone miss M06. Together, all 35 are caught ([`doc/mutation_results.md`](doc/mutation_results.md)).

---

## 12. Performance on our testbenches

| Test set | Result |
|---|---|
| Unit testbenches (one per module + system + board + enclave) | **19 / 19 pass** |
| Extra directed (X01–X07) + 10 seeded random programs | **17 / 17 pass** |
| Mutations killed | **35 / 35** |
| Decoder words checked exhaustively | 65 536 |
| Random ALU operand pairs | 96 000, 0 mismatches |

Measured cycle counts (identical in the Icarus RTL run and the cycle-accurate model):

| Program | Instructions | Cycles | CPI | I/O instr. | Wait cycles | Board time (25 MHz) |
|---|---|---|---|---|---|---|
| T36_multiply | 51 | 153 | 3.00 | 1 | 0 | 6.12 µs |
| T37_popcount | 44 | 132 | 3.00 | 1 | 0 | 5.28 µs |
| T38_bubble_sort | 518 | 1 554 | 3.00 | 3 | 0 | 62.16 µs |
| T39_max_min | 121 | 363 | 3.00 | 3 | 0 | 14.52 µs |
| T30_loop_256 | 1 294 | 3 882 | 3.00 | 0 | 0 | 155.28 µs |
| T34_slow_echo_handshake | 241 | 1 092 | 4.53 | 69 | 369 | 43.68 µs |
| X04_io_slow_readback | 10 | 37 | 3.70 | 5 | 7 | 1.48 µs |
| R00042_random | 269 | 817 | 3.04 | 25 | 10 | 32.68 µs |
| **all 59 programs** | **10 114** | **30 911** | **3.056** | | **569** | |

**cycles = 3 × instructions + wait cycles** holds exactly for every program. This is itself a check that no instruction ever takes a stray extra cycle.

Board outputs: T36 shows LEDs `0101 1011` = 0x5B = 91 = 13 × 7; T37 shows 6; T38 shows 1 on the LEDs and 9 on the display; T39 shows FE and 00 ([`doc/demo_guide.md`](doc/demo_guide.md)).

---

## 13. Performance on testbenches written by others

These checks were written by the course staff, not by us. Our design was run against them without modification.

| Check | Author | What it does | Result |
|---|---|---|---|
| `tb/tb_dsd8.v` harness | course staff | instantiates our `dsd8_cpu`, `instr_memory` and `io_bus` by the frozen port names and writes the ten-field trace | compiles unchanged; drives all 42 + 17 programs |
| `tools/dsd8sim.py` golden simulator | course staff | defines the expected trace of every program | **42 / 42 and 17 / 17 traces identical** |
| Spec Appendix B samples (`sample01_multiply`, `sample02_popcount`) | course staff | worked examples with the expected trace in the spec | both identical |
| `tb/tb_alu_example.v` | course staff | directed ALU vectors | pass, after fixing a Verilog-2005 error in the supplied file (bug #1); the RTL was not changed |
| `sim/peripherals.v` | course staff | reference UART, timer and SLOW_ECHO (random 0–7 cycle stalls) | used by every I/O test; 369 stall cycles handled in T34 |
| GitHub CI workflow from the kickoff | course staff | lint + unit + conformance on every push | green at every step of the push order |
| Official instructor T01–T40 suite | course staff | to be released for grading | pending: our T01–T40 were written from the §8.4 descriptions under the same names, so the official files drop in |
| Partner-team design review | partner team | checklist in [`doc/design_review.md`](doc/design_review.md) | pending: our self-review is recorded |

While validating the golden model we also found one inconsistency **in the specification**: §8.2 shows `140D` for `LDI R1, 13`, but the correct encoding (and Appendix B.1) is `120D`.

---

## 14. CPI, bottlenecks and possible design improvements

**CPI.** The design's CPI is 3 plus I/O waits. Across all 59 test programs the average is **3.056**. At the board's 25 MHz core clock that is **8.18 MIPS**; the 51-instruction multiply takes 153 cycles = 6.12 µs.

### Bottlenecks we measured

1. **Two of every three cycles do no architectural work.** FETCH and EXECUTE only let combinational values settle; state changes only in WRITEBACK. This is the price of decision D1: simplicity and a trivially aligned trace.
2. **The clock is divided, not timed.** The board runs the core at 100 MHz ÷ 4 = 25 MHz. The ASIC static timing analysis (§15) shows a critical path of 13.46 ns, so about **74 MHz** is possible: roughly 3× more from the clock alone.
3. **I/O waits.** In T34, 369 of 1 092 cycles (34 %) are spent waiting for SLOW_ECHO.
4. **In the secure channel the enclave dominates.** Processor A spends almost half of its cycles stalled on RES reads while the RSA engine works. The engine always walks all 16 exponent bits: for E = 3, 238 of 306 cycles cannot change the result.
5. **The ISA costs instructions:**
   - no add-immediate, so every loop keeps a constant 1 in a register;
   - MOV is really OR, which overwrites the flags;
   - no signed branch;
   - no subroutine call (T29 inlines the same block eight times).

### Estimated improvement (computed from each program's measured instruction mix, not built)

These estimates assume two alternative designs:

- **2-cycle FSM:** FETCH overlapped with the previous commit, CPI 2.
- **3-stage pipeline:** forwarding, branches resolved in EX with a 2-cycle flush, and 2 cycles of fill.

| Program | Now (measured) | 2-cycle FSM | 3-stage pipeline | Speed-up (pipeline) |
|---|---|---|---|---|
| T36_multiply | 153 | 102 | 69 | 2.22× |
| T37_popcount | 132 | 88 | 64 | 2.06× |
| T38_bubble_sort | 1 554 | 1 036 | 664 | 2.34× |
| T39_max_min | 363 | 242 | 167 | 2.17× |
| T30_loop_256 | 3 882 | 2 588 | 2 310 | 1.68× |
| T34_slow_echo_handshake | 1 092 | 851 | 742 | 1.47× |
| **all 59 programs** | **30 911** | **20 797** | **15 451** | **2.00×** |

**Figure 14.1 – Cycles for selected programs: measured design versus the two estimates.** *How to read it:* three bars per program: measured, 2-cycle FSM estimate, pipeline estimate; shorter is faster.

![Performance estimates](doc/img/perf_estimates.png)

> Example, T36 multiply: 153 cycles now (3 × 51); 102 with a 2-cycle FSM (2 × 51); 69 with the pipeline (51 instructions + 2 fill + 2 × 8 taken branches).

### Design improvements we foresee

1. **Merge FETCH into the previous commit** (registered IR, PC that advances at commit): CPI 3 → 2, about 33 % fewer cycles.
2. **Three-stage pipeline:** about 2× faster on our programs, at the cost of hazard logic and a harder retire interface.
3. **Real timing closure:** replace the ÷4 divider with an MMCM and timing constraints.
4. **ADDI** in the free encoding `0001 ddd 1 iiiiiiii` (bit 8 of format I is always 0 for LDI). It removes the constant registers and shortens every loop.
5. **Faster RSA:**
   - stop when the exponent register reaches 0, which makes the E = 3 encryption about 4.5× faster;
   - use radix-4 or Montgomery multiplication;
   - replace the mailbox polling loops with an interrupt.
6. **ASIC memory:** use an SRAM macro instead of 2 048 flip-flops, plus a reset-driven clear (§15).

---

## 15. Implementation: Yosys, FPGA and RTL to GDSII

### Yosys

**Figure 15.1 – Yosys schematic of `prog_counter` (`proc; opt; show`): one 9-bit +1 adder, one multiplexer for the branch target, and one 9-bit register with enable and synchronous reset, exactly as in the RTL.** *How to read it:* ovals are ports; boxes are cells ($add adder, $mux multiplexer, $sdffe register with enable and synchronous reset).

![prog_counter schematic](doc/yosys_asic/2_rtl_prog_counter.png)

> Example: with `pc` = 0x004, `pc_en` = 1 and `pc_load` = 0, the `$add` output 0x005 passes through the `$mux` and is stored in the `$sdffe` register at the next edge.

| Module (generic synthesis) | Cells | Flip-flops |
|---|---|---|
| data_memory | 4 648 | 2 048 |
| btn_debounce | 413 | 115 |
| alu | 220 | 0 |
| register_file | 207 | 64 |
| seg7_driver | 119 | 17 |
| dsd8_cpu glue | 104 | 0 |
| control_unit | 103 | 5 |
| io_bus | 101 | 24 |
| instr_memory | 40 | 0 |
| prog_counter | 38 | 9 |
| flags_reg | 4 | 4 |
| instr_decoder | 0 | 0 (wires only) |

| Target | Design | Result |
|---|---|---|
| Basys 3 (Artix-7 xc7a35t) | `dsd8_top` | 238 LUTs (1.1 %), 236 flip-flops, 34 CARRY4, 8 LUT-RAM |
| Basys 3 (Artix-7 xc7a35t) | `dsd8_secure_top` | 2 806 LUTs (13.5 %), 1 445 flip-flops, 146 CARRY4, 16 LUT-RAM |

### RTL to GDSII (SkyWater 130 nm, `asic/run_asic.sh`)

| Step | Tool | Result |
|---|---|---|
| 1 Synthesis | Yosys + ABC | 6 736 sky130 cells (2 130 flip-flops, 2 115 mux2) |
| 2 Floorplan | OpenROAD | die 503 × 503 µm (0.25 mm²), 43 % utilisation |
| 3 Power grid | OpenROAD | met1 rails, met4 / met5 stripes |
| 4 Placement | OpenROAD | global + detailed, 114 I/O pins |
| 5 Clock tree | OpenROAD | 511 buffers, skew 0.08 ns |
| 6 Routing | OpenROAD | ~289 mm of wire, ~60 000 vias, 0 DRC violations |
| 7 Sign-off | OpenSTA | at 50 MHz: setup slack 6.54 ns, hold slack 0.44 ns, fmax ≈ 74 MHz; power 8.0 mW (57 % sequential) |
| 8 GDSII | KLayout | `dsd8_cpu.gds` |
| 9 Gate-level simulation | Icarus | 42 / 59 programs match the golden trace |

**Figure 15.2 – Routed layout of `dsd8_cpu`, metal 2–5: met2 / met3 signal wiring, met4 / met5 power stripes, and I/O pins on the edges.** *How to read it:* the fine lines are signal wires (metal 2 and 3); the evenly spaced straight bands are the power stripes (metal 4 and 5).

![Routed layout](doc/yosys_asic/layout_routing.jpg)

**Gate-level finding.** The 17 programs that fail on the routed netlist all read data memory before writing it. In silicon the 2 048 memory flip-flops power up unknown (X). Our `initial`-block clear (decision D3) works in simulation and on the FPGA, but not in an ASIC. The fix is a reset-driven or boot-time clear. This difference between FPGA and ASIC was found only because we ran gate-level simulation.

Step-by-step guide: [`doc/yosys_asic_guide.md`](doc/yosys_asic_guide.md).

---

## 16. Key takeaways, development cycle, challenges and lessons learned

### Our understanding of the development cycle

We worked through these stages in order:

1. Specification.
2. Microarchitecture decision and control table on paper (M1).
3. Each module with its own testbench (M2–M3).
4. Integration in a fixed bring-up order (M3–M4).
5. System-level verification against a golden model (M4–M5).
6. Measuring the verification itself with mutations (M5).
7. Board demo and documentation (M6).
8. The extension.
9. Synthesis and physical implementation.

Every stage produced something the next stage could check against. Every bug was cheapest when it was caught at the lowest layer.

### Challenges and how we overcame them

| Challenge | What happened | How we overcame it |
|---|---|---|
| Frozen interfaces | `control_unit` has no `io_dir` input, so it cannot tell IN from OUT | requested both directions and qualified them in the `dsd8_cpu` glue (D5) |
| Trace one instruction late | `flags_reg` updates at the same edge the trace samples, so the trace showed the previous flags | flags bypass in the retire glue (D4); mutation M06 proves the conformance diff finds it |
| Tool versions | Icarus 0.9.7 on Windows rejected valid Verilog-2005 | portable code, version check, standardised on Icarus 12 (bug #8) |
| Testbenches passing for the wrong reason | mutants M26 and M35 survived: the scenarios never exercised the checked condition | added scenarios that make the mutant behave differently (bugs #12, #15, #17) |
| Weak cryptographic challenges | some challenges were accepted by wrong keys | exhaustive search over all wrong keys before writing the programs (bugs #10, #14) |
| Program too large | the client program grew to 515 words with no warning | shortened it and added a 512-word guard (bug #16) |
| FPGA vs ASIC | memory initialisation only works in simulation and on FPGA | found by gate-level simulation of the routed netlist (§15) |
| Fair team split | the first split gave one member most of the files | rebalanced to 48 / 48 / 49 by subject and replayed the push order to prove CI stays green |

### Lessons learned

1. **Decide the microarchitecture on paper first.** We wrote the control-signal table for all 16 opcodes in every state before any RTL. The only logged issue in `control_unit` was six unused-parameter lint warnings (bug #3), not a functional bug.
2. **Bring up one path at a time.** Because T05 exercises only fetch and trace, the empty-trace failure (bug #4) could only be the runner, not the ALU.
3. **The first differing trace line is the whole debugging method.** Name the field that differs, then open the waveform only at that instruction's retire cycle.
4. **Test the tests.** The 35 injected bugs showed which suite catches what. Three bugs would have shipped if we had relied on conformance alone.
5. **Use independent references.** Every reference model computes its answer differently from the RTL; otherwise a shared misunderstanding passes silently.
6. **Write it down the same day.** Most bugs took under 10 minutes. The expensive ones (#8, 25 min; #10, 20 min) were environment and analysis problems, not RTL typos.
7. **Security needs proof, not intuition.** A challenge-response that looked correct accepted wrong keys until we searched every key exhaustively.
8. **Simulation is not silicon.** Code that is correct in simulation and on an FPGA (an `initial` block) can fail as a chip; gate-level simulation is how you find out.
9. **Learning from literature:**
   - interleaved modular multiplication from Blakley;
   - square-and-multiply from the Handbook of Applied Cryptography, ch. 14;
   - multi-cycle versus pipelined trade-offs from Harris & Harris and from Patterson & Hennessy;
   - mutation testing from Jia & Harman;
   - non-blocking assignment rules from Cummings.


---

The video link: https://drive.google.com/drive/folders/1eSuFnRXSDZH_sQooMQzNPxI4v5sufKBK?usp=drive_link

---

## 17. References

1. Course staff. *DSD-8 Processor Project Specification*; *Project Kickoff* deck; *Architecture & Toolchain Guide* (course handouts).
2. S. Williams et al. *Icarus Verilog documentation.* <https://steveicarus.github.io/iverilog/>
3. *Icarus Verilog source repository.* <https://github.com/steveicarus/iverilog>
4. *GTKWave waveform viewer.* <https://gtkwave.sourceforge.net/>
5. W. Snyder et al. *Verilator documentation.* <https://www.verilator.org/>
6. Microsoft. *Visual Studio Code.* <https://code.visualstudio.com/>
7. mshr-h. *Verilog-HDL/SystemVerilog extension for VS Code.* <https://marketplace.visualstudio.com/items?itemName=mshr-h.VerilogHDL>
8. Python Software Foundation. *Python 3 documentation* (built-in `pow`, used as the RSA reference). <https://docs.python.org/3/library/functions.html#pow>
9. GitHub. *GitHub Actions documentation.* <https://docs.github.com/en/actions>
10. GitHub. *About code owners.* <https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners>
11. *Git documentation.* <https://git-scm.com/doc>
12. Digilent. *Basys 3 Reference Manual.* <https://digilent.com/reference/programmable-logic/basys-3/reference-manual>
13. IEEE. *IEEE Std 1364-2005, Standard for Verilog Hardware Description Language.* <https://ieeexplore.ieee.org/document/1620780>
14. R. L. Rivest, A. Shamir, L. Adleman. *A method for obtaining digital signatures and public-key cryptosystems.* Communications of the ACM 21(2), 1978. <https://doi.org/10.1145/359340.359342>
15. A. Menezes, P. van Oorschot, S. Vanstone. *Handbook of Applied Cryptography*, ch. 14. CRC Press, 1996. <https://cacr.uwaterloo.ca/hac/>
16. G. R. Blakley. *A computer algorithm for calculating the product AB modulo M.* IEEE Transactions on Computers C-32(5), 1983. <https://scilit.com/publications/2ceb4d685655edf24490857fb676a326>
17. Y. Jia, M. Harman. *An analysis and survey of the development of mutation testing.* IEEE Transactions on Software Engineering 37(5), 2011. <https://www.uio.no/studier/emner/matnat/ifi/nedlagte-emner/INF4290/v11/undervisningsmateriale/MuttestSurvey.pdf>
18. C. E. Cummings. *Nonblocking assignments in Verilog synthesis, coding styles that kill!* SNUG 2000. <http://www.sunburst-design.com/papers/CummingsSNUG2000SJ_NBA.pdf>
19. D. M. Harris, S. L. Harris. *Digital Design and Computer Architecture*, 2nd ed. Morgan Kaufmann, 2012.
20. D. A. Patterson, J. L. Hennessy. *Computer Organization and Design: The Hardware/Software Interface.* Morgan Kaufmann.
21. YosysHQ. *Yosys Open SYnthesis Suite documentation.* <https://yosyshq.readthedocs.io/projects/yosys/>
22. YosysHQ. *OSS CAD Suite builds.* <https://github.com/YosysHQ/oss-cad-suite-build>
23. The OpenROAD Project. *OpenROAD documentation.* <https://openroad.readthedocs.io/>
24. SkyWater / Google. *SkyWater SKY130 PDK documentation.* <https://skywater-pdk.readthedocs.io/>
25. *open_pdks.* <https://github.com/RTimothyEdwards/open_pdks>
26. *KLayout.* <https://www.klayout.de/>

---

## 18. How to run everything

Windows: install [Icarus Verilog 12](https://bleyer.org/icarus/) (includes GTKWave) and Python 3, then run from `D:\DSD8-HAQ`:

| Command | What it shows |
|---|---|
| `run_icarus_tests.bat` | all unit, conformance and extra tests (19 / 42 / 17) |
| `run_cycle_trace.bat T36_multiply` | every cycle of a program: stage, PC, IR, enables, what is committed; opens GTKWave |
| `run_cycle_trace.bat T34_slow_echo_handshake` | I/O wait cycles (MEM_IO*) |
| `run_enclave_demo.bat` | secure channel: wrong keys rejected, encrypted data both ways, debugger checks |
| `run_rsa_wave.bat encrypt` / `debug` | RSA engine and debugger at clock level in GTKWave |
| `run_secure_wave.bat` | waveform of the two-processor secure top |
| `run_yosys.bat` | hierarchy, schematics, gate counts, FPGA resources (needs OSS CAD Suite) |
| `website/index.html` | interactive DSD-8 Processor Lab: simulator, verification, secure channel, debugger, report |

Linux / WSL: `make all` (lint + test + conformance + extra), `python3 scripts/mutation_check.py`, `bash synth/run_yosys.sh`, `PDK=<path to sky130A> bash asic/run_asic.sh`.

Board demo (Basys 3): see [`doc/demo_guide.md`](doc/demo_guide.md). Secure top:

- Set SW0–7 = 0x71 (key A) and SW8–14 = 0x2B (key B), then raise SW15 to start.
- Press BTNC to retry.
- Hold BTNU while SW15 goes up to enter DEBUG mode.

---

## 19. Repository layout

```
rtl/        17 Verilog modules (core, board top, enclave, mailbox, secure top)
tb/         19 unit/system testbenches, supplied harness tb_dsd8.v, cycle-trace and waveform benches, .gtkw layouts
tests/      conformance (T01–T40 + samples), extra (X01–X07 + random), secure (enclave programs), wave
tools/      dsd8asm.py (assembler), dsd8sim.py (golden simulator)   [supplied]
sim/        peripherals.v: UART, timer, SLOW_ECHO models            [supplied]
scripts/    test runners, random-program generator, mutation check, RSA key analysis, lint
synth/      Yosys scripts           asic/   OpenROAD flow, constraints, reports
fpga/       Basys 3 pin constraints (core and secure top)
doc/        design report, verification report, bug log, mutation results, guides, figures (doc/img)
website/    interactive DSD-8 Processor Lab (single HTML file)
```

The original starter-repository notes are kept in [`doc/starter_repository_notes.md`](doc/starter_repository_notes.md).
