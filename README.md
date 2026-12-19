<div align="center">

# DSD-8 Processor

**An 8-bit Harvard processor in Verilog, taken from a frozen specification to a Basys 3 FPGA and a routed SkyWater 130 nm layout, with an RSA security enclave and a hardware debugger that we designed on top of it**

Digital System Design · Course project

</div>

[**Project website**](https://abdul-qadeer-engr.github.io/DSD8-HAQ-web/)
<!-- Video demonstration: link to be added -->

---

## Group members

<table align="center">
  <tr>
    <td align="center" width="260">
      <img src="doc/img/team/abdul_qadeer.png" width="150" height="150" alt="Abdul Qadeer"><br>
      <b>Abdul Qadeer</b><br>
      <sub>Member A</sub><br>
      <sub>Fetch and decode · core integration · security enclave and debugger</sub><br>
      <sub>Student ID: 133-23-0026</sub>
    </td>
    <td align="center" width="260">
      <img src="doc/img/team/hitesh_kumar.png" width="150" height="150" alt="Hitesh Kumar"><br>
      <b>Hitesh Kumar</b><br>
      <sub>Member B</sub><br>
      <sub>Register file, ALU, flags · RSA engine · verification lead</sub><br>
      <sub>Student ID: 133-23-0031</sub>
    </td>
    <td align="center" width="260">
      <img src="doc/img/team/afzal_khan.png" width="150" height="150" alt="Afzal Khan"><br>
      <b>Afzal Khan</b><br>
      <sub>Member C</sub><br>
      <sub>Control unit, data memory, I/O · board top · build and CI</sub><br>
      <sub>Student ID: 033-23-0020</sub>
    </td>
  </tr>
</table>

| | |
|---|---|
| **Course** | Digital System Design (DSD) |
| **Instructor** | Muhammad Asim |
| **Repository** | [iraslav/DSD8-HAQ](https://github.com/iraslav/DSD8-HAQ) |
| **Target hardware** | Digilent Basys 3 (Xilinx Artix-7 xc7a35t); SkyWater sky130 for the ASIC flow |

---

## Executive summary

DSD-8 is the 8-bit processor defined by the course specification: sixteen instructions in five formats, eight registers, a 512-word instruction memory, a 256-byte data memory and a separate port-addressed I/O space with a ready handshake. The specification fixed the ISA, the module names and every port list. Every line of behaviour behind those ports was ours to write.

We built the core as a **multi-cycle state machine with exactly one instruction in flight**. Each instruction takes FETCH, EXECUTE and WRITEBACK, one clock each, and all architectural state changes at a single commit edge. IN and OUT replace WRITEBACK with a MEM_IO state that waits for as long as the device holds `io_ready` low. We chose this over a pipeline on purpose: the graded trace has to show one line per instruction in program order, and with one instruction in flight that holds by construction instead of by hazard logic.

Verification was where most of the effort went. The design passes **19 / 19** self-checking unit testbenches, **42 / 42** local conformance cases (40 team-authored programs and two supplied samples) and **17 / 17** extra and seeded-random programs, each compared line by line against the course's golden simulator. To check that these tests actually catch faults, we injected **35** classic bugs one at a time; **all 35** were caught, and the analysis showed that no single test layer would have caught them all on its own.

On top of the frozen core we added an **RSA security enclave**. Two DSD-8 processors, each with its own enclave, first check that both boards hold consistent key pairs and then exchange only ciphertext, driven purely by ordinary `OUT` and `IN` instructions. The same block has a **hardware debugger** (breakpoints, single-step, register view, self-test), available only after a reset into DEBUG mode, and reset clears every key. The engine matches Python's `pow()` on **10 400** test vectors, its cycle count matches the formula we derive from the algorithm on every one of 10 000 random operations, and **15 / 15** bugs injected into the extension are caught. During the final review we also found and fixed a real flaw in our own design: the self-test table held the demo private keys, which the debugger could read (§8.10).

Finally we synthesised the base board design for Artix-7 (see the versioned resource results in §9) and took the core through a complete open-source **RTL-to-GDSII** flow in SkyWater 130 nm (**0.25 mm², timing met at 50 MHz, 8.0 mW**). Gate-level simulation of the routed netlist found the one thing simulation and the FPGA had hidden from us: our data-memory initialisation does not exist in silicon. That finding is documented in [Section 9](#9-synthesis-fpga-and-rtl-to-gdsii).

<p align="center">
  <img src="doc/img/overview.png" width="100%" alt="DSD-8 project overview">
</p>

**Figure 1 · The project on one page.** On the left, the blocks of the core and its control states. In the middle, two real instructions, `ADD R3, R3, R1` (`0x46C8`) and `OUT 0x02, R3` (`0xE702`), split into their bit fields and followed through the three cycles. On the right, the measured results. Along the bottom, the two-processor secure channel we added.

### Summary of results

| Area | Result | Evidence |
|---|---|---|
| Static lint (Verilator `-Wall`) | clean on both top levels | `make lint` · [§4](#4-tools) |
| Unit testbenches | **19 / 19 pass** | `make test` · [§12](#12-testbench-design-strategy) |
| Local conformance (40 team-authored T01–T40 cases + 2 supplied samples) | **42 / 42 traces identical** to the golden model | `make conformance` · [§13](#13-performance-on-our-testbenches) |
| Extra directed + 10 seeded random programs | **17 / 17 traces identical** | `make extra` |
| Fault injection (mutation testing) | **35 / 35** injected bugs caught | `scripts/mutation_check.py` · [`doc/mutation_results.md`](doc/mutation_results.md) |
| Decoder | all **65 536** instruction words checked | `tb/tb_instr_decoder.v` |
| ALU | **96 000** constrained-random operand pairs, 0 mismatches | `tb/tb_alu_random.v` |
| Instruction-weighted RTL CPI, 59 programs | **3.056** (3 + I/O wait cycles) | [§15](#15-cpi-bottlenecks-and-improvements) |
| Artix-7 synthesis (`dsd8_top`, Yosys 0.52, T36 ROM) | **298 LUT primitives**, 236 FF, 8 distributed RAM primitives | [§9](#9-synthesis-fpga-and-rtl-to-gdsii) |
| FPGA, secure system (`dsd8_secure_top`) | 2 806 LUTs (13.5 %), 1 445 FF | [§9](#9-synthesis-fpga-and-rtl-to-gdsii) |
| ASIC, sky130 | **0.25 mm²**, setup slack **+6.54 ns at 50 MHz**, f<sub>max</sub> ≈ 74 MHz, 8.0 mW, 0 DRC | `asic/run_asic.sh` |
| Gate-level simulation of the routed netlist | 42 / 59 match; all 17 failures traced to one cause | [§9](#9-synthesis-fpga-and-rtl-to-gdsii) |
| RSA engine against Python `pow()` | **400 + 10 000** vectors, 0 mismatches; latency formula exact on all 10 000 | [§8.8](#88-how-the-extension-is-verified) |
| RSA extension fault injection | **15 / 15** injected bugs caught (M21–M35) | [§8.8](#88-how-the-extension-is-verified) |
| RSA enclave on the FPGA | 847 LUTs, 523 FF (engine alone 297 LUTs) | [§8.4](#84-the-hardware-blocks) |
| Secure channel, full key check + data exchange | 5 392 cycles = **215.68 µs** at 25 MHz, 14 RSA operations | [§8](#8-additional-part-rsa-security-enclave-and-hardware-debugger) |
| Bugs logged | 18, total cost 176 minutes, each with its fix | [§11](#11-reported-bugs-and-resolutions) |

---

## Contents

1. [Introduction](#1-introduction)
2. [Team and task delegation](#2-team-and-task-delegation)
3. [Project implementation Gantt chart](#3-project-implementation-gantt-chart)
4. [Tools](#4-tools)
5. [System design requirements](#5-system-design-requirements)
6. [Architecture](#6-architecture)
   - [6.1 Core datapath](#61-core-datapath) · [6.2 Board-level system](#62-board-level-system) · [6.3 Control unit](#63-control-unit) · [6.4 Module hierarchy](#64-module-hierarchy) · [6.5 Design decisions](#65-design-decisions) · [6.6 Why three cycles per instruction](#66-why-three-cycles-per-instruction)
7. [Instruction timing and waveforms](#7-instruction-timing-and-waveforms)
   - [7.1 Signal dictionary](#71-signal-dictionary) · [7.2 The retire trace](#72-the-retire-trace) · [7.3 Waveform: T36](#73-waveform-1-the-multiply-program-t36) · [7.4 Waveform: T34](#74-waveform-2-the-slow-io-handshake-t34) · [7.5 Instruction-by-instruction timing](#75-instruction-by-instruction-timing) · [7.6 Module waveforms](#76-module-waveforms-from-the-unit-testbenches)
8. [Additional part: RSA security enclave and hardware debugger](#8-additional-part-rsa-security-enclave-and-hardware-debugger)
   - [8.1 System](#81-the-system) · [8.2 RSA and the keys](#82-rsa-in-brief-and-the-keys-we-use) · [8.3 Protocol](#83-protocol) · [8.4 Hardware blocks](#84-the-hardware-blocks) · [8.5 Register map](#85-register-map) · [8.6 Engine](#86-how-the-engine-computes) · [8.7 Byte-level example](#87-a-byte-level-example-encrypting-5-with-n--33-e--3) · [8.8 Verification](#88-how-the-extension-is-verified) · [8.9 Waveforms](#89-waveforms-the-engine-the-mailbox-and-the-cpu-driving-them) · [8.10 Security review](#810-security-review-what-holds-what-we-fixed-what-does-not)
9. [Synthesis, FPGA and RTL-to-GDSII](#9-synthesis-fpga-and-rtl-to-gdsii)
10. [Process of development](#10-process-of-development)
11. [Reported bugs and resolutions](#11-reported-bugs-and-resolutions)
12. [Testbench design strategy](#12-testbench-design-strategy)
13. [Performance on our testbenches](#13-performance-on-our-testbenches)
14. [Performance on testbenches written by others](#14-performance-on-testbenches-written-by-others)
15. [CPI, bottlenecks and improvements](#15-cpi-bottlenecks-and-improvements)
16. [Key takeaways, challenges and personal reflections](#16-key-takeaways-challenges-and-personal-reflections)
17. [Known limitations and open items](#17-known-limitations-and-open-items)
18. [How to run](#18-how-to-run)
19. [Repository layout](#19-repository-layout)
20. [References](#20-references)

---

## 1. Introduction

The course gave us a specification, a set of empty Verilog skeletons with frozen port lists, an assembler (`tools/dsd8asm.py`), a golden instruction-set simulator (`tools/dsd8sim.py`), a grading harness (`tb/tb_dsd8.v`) and simulation models of a UART, a timer and a deliberately slow echo device. What it fixed:

- **ISA:** 16 opcodes in 5 formats, 16-bit instruction words.
- **State:** eight 8-bit registers R0–R7, a 9-bit program counter and four flags Z, N, C, V.
- **Memories:** Harvard, with a 512 × 16 instruction memory and a 256 × 8 data memory.
- **I/O:** memory-mapped ports with an `io_ready` handshake; a slow device may stall the processor, an unmapped port may not.
- **Interfaces:** eleven core modules plus `dsd8_top`, whose names and ports may not change.
- **Grading:** a ten-field trace line for every retired instruction, compared with the golden simulator.

Our job was everything behind those ports: the behaviour of each module, the integration, the verification, and a working demonstration on the Basys 3. The extension, the synthesis flow and the ASIC layout were our own additions.

### What was given and what we built

| Fixed by the specification | Built by our team |
|---|---|
| ISA: 16 opcodes, 5 formats | the behaviour of every module (all were empty skeletons) |
| Harvard organisation, register and memory sizes, flags | `dsd8_cpu` integration glue and the retire (trace) interface |
| port lists of the 11 core modules and `dsd8_top` | 18 of the 19 self-checking unit testbenches (the 19th, `tb_alu_example`, was supplied), T01–T40, extra and random programs |
| I/O port map and the `io_ready` protocol | board top: clock divider, reset synchroniser, debouncer, 7-segment driver |
| assembler, golden simulator, grading harness, peripheral models | mutation testing, cycle-trace viewer, waveform benches |
| | RSA enclave, secure channel, hardware debugger, Yosys and RTL-to-GDSII flow |

---

## 2. Team and task delegation

<p align="center">
  <img src="doc/img/team.png" width="100%" alt="Team and delegation of tasks">
</p>

**Figure 2 · Who owns what.** One card per member: the core modules each of us wrote, the part of the extension each of us carried, and the verification and documentation work. The bar under each card is that member's share of the 145 repository files. The strip at the bottom is the order in which the work was merged on GitHub.

The core modules follow the A / B / C split that the specification itself prescribes, and each of us is examined individually on our own modules. Everything outside the eleven frozen modules (testbenches, the extension, scripts, documents) was divided by subject, so that each member ends up owning about a third of the repository: **48, 48 and 49 files**. Ownership was written down at milestone M1 in [`doc/m1/team_and_ownership.md`](doc/m1/team_and_ownership.md) and enforced on GitHub with `CODEOWNERS`: a pull request that touches a member's module cannot merge without that member's approval.

### Abdul Qadeer · Member A · 133-23-0026

| | |
|---|---|
| **Core RTL** | `prog_counter`, `instr_memory`, `instr_decoder`; the `dsd8_cpu` integration glue (shared, led by A) |
| **Extension** | `rsa_enclave` (key storage, command decoding, mode selector, the whole debug unit) and the two-processor top `dsd8_secure_top` |
| **Verification** | system-level protocol testbench `tb_dsd8_cpu`, conformance groups T1 and T4, enclave and debugger testbenches |
| **Documents** | design report, microarchitecture note, timing guide, enclave and waveform guides |
| **Pushes** | A1 (PC, decoder, integration: the core runs its first programs), A2 (extension) |

### Hitesh Kumar · Member B · 133-23-0031

| | |
|---|---|
| **Core RTL** | `register_file`, `alu`, `flags_reg` |
| **Extension** | `rsa_modexp`, the 16-bit modular-exponentiation engine (bit-serial multiplier, square-and-multiply) |
| **Verification** | constrained-random ALU testbench with coverage bins, conformance group T3, the seven directed corner programs, the random-program generator, mutation analysis, RSA key analysis |
| **Documents** | verification report, bug log, mutation results |
| **Pushes** | B1 (datapath modules with their testbenches), B2 (verification suite) |

### Afzal Khan · Member C · 033-23-0020

| | |
|---|---|
| **Core RTL** | `data_memory`, `control_unit`, `io_bus` |
| **Extension** | board top `dsd8_top`, `seg7_driver`, `btn_debounce`, the inter-processor `cpu_mailbox` |
| **Verification** | conformance groups T2, T5 and T6, Makefile, lint script, GitHub Actions CI |
| **Documents** | control-signal table, FPGA pin constraints, demonstration guide |
| **Pushes** | C0 (repository, CI, stubs), C1 (control, memory and I/O), C2 (board top) |

### How we worked

- One branch per module or feature, merged into `main` only through a reviewed pull request.
- The merge order **C0 → B1 → C1 → A1 → B2 → C2 → A2** was chosen so that CI is green after every single merge. We later replayed it on a fresh copy of the starter repository to prove it (Figure 45).
- A bug was logged on the day it was found, with an honest *found by* field, and every fix came with a test that would have caught it.
- Milestones were tagged in Git: `m1` … `m5`, `final`, then three extension tags.

---

## 3. Project implementation Gantt chart

<p align="center">
  <img src="doc/img/gantt.png" width="100%" alt="Gantt chart">
</p>

**Figure 3 · Schedule by course week.** Milestone weeks follow the specification, from M1 at the end of week 11 to M6 in week 16. Bar colour is the owner (A blue, B orange, C green, grey for the whole team) and each diamond is a Git tag. The extension, the synthesis work and this report came after M6.

| Git tag | Commit | What it contains |
|---|---|---|
| `m1` | c87b694 | ownership, microarchitecture, control-signal table, CI running on stubs |
| `m2` | dcf09f9 | decoder, register file and ALU, each with its testbench |
| `m3` | 822adbe | all modules written, `dsd8_cpu` integrated; T05, T01 and T23 pass |
| `m4` | edb8d07 | a testbench for every module, board top; T01–T30 pass |
| `m5` | 96b005c | 40 / 40 conformance, extra and random programs, mutation analysis |
| `final` | 4901867 | board demonstration, design report, defence preparation |
| `ext-enclave` | 59e2a9e | RSA engine and enclave |
| `ext-secure-channel` | e6471b7 | two-processor secure channel |
| `ext-debugger` | c478f00 | mode selector and hardware debugger |

---

## 4. Tools

<p align="center">
  <img src="doc/img/flow/tool-flow.svg" width="100%" alt="Tool flow">
</p>

**Figure 4 · Build and verification flow.** Simulation creates two different artifacts: a retirement trace for the reference comparison and a VCD for waveform inspection. Synthesis and place-and-route are shown on a separate branch. [Editable Graphviz source](doc/diagram-src/tool-flow.dot).

<p align="center">
  <img src="doc/img/tools.png" width="100%" alt="Tools in use">
</p>

**Figure 5 · The tools at work on this repository.** Real screens and outputs: the RTL source, a test run (`19 / 19`, `42 / 42`, `17 / 17`), a waveform of T36, the lint run, a synthesised schematic and the routed chip.

| Tool | Version | Used for | Why this one |
|---|---|---|---|
| **Visual Studio Code** + Verilog-HDL extension | not pinned | editing Verilog, assembly, Python and Markdown; terminal; Git | one editor for every file type in the project |
| **Icarus Verilog** (`iverilog`, `vvp`) | 12.0 (stable) | every testbench, the conformance harness, the cycle-trace viewer | free and scriptable, so the same commands run on our laptops and in CI; 0.9.x is rejected by our batch files (bug #8) |
| **GTKWave** | 3.3 series (bundled with the Icarus 12 Windows installer; 3.3.116 on Linux) | waveforms, with saved signal groupings in `tb/*.gtkw` | reads Icarus VCD files directly |
| **Verilator** `--lint-only -Wall` | not pinned (distribution package in CI and WSL) | static checks on every push | finds width mismatches, unused signals and inferred latches that simulation never complains about |
| **Python 3** | 3.x (standard library only) | assembler, golden simulator, test runners, random-program generator, mutation script, RSA checks | the course tools were Python, so our scripts reuse them |
| **Git + GitHub** (Actions, CODEOWNERS) | — | branches, reviewed pull requests, CI | required by the course workflow, and it enforced our ownership rules |
| **Yosys** | 0.33 (archived flow); 0.52 (README rerun) | hierarchy checks, RTL schematics, cell counts, Artix-7 and sky130 synthesis | open source, runs on Windows and Linux |
| **OpenROAD** + **SkyWater sky130** PDK | OpenROAD 2022 build (litex-hub conda); `open_pdks.sky130a` | floorplan, power grid, placement, clock tree, routing, static timing, power | a complete open RTL-to-GDSII flow |
| **KLayout** | Ubuntu 24.04 package (WSL) | writing the GDSII file and rendering the layout images | reads the DEF and the sky130 cell library |

We did not use ModelSim or EDA Playground. Icarus runs offline and inside CI with exactly the same scripts, which mattered more to us than a graphical simulator. The tools still taught us something: one Windows laptop had Icarus 0.9.7 from 2013, which rejects `-P`, two-dimensional arrays and parameter part-selects. We made the code portable, added a version check to the batch files, and standardised on Icarus 12 (bug #8).

---

## 5. System design requirements

### Instruction formats

| Format | Bits 15–12 | Bits 11–9 | Bits 8–0 | Used by |
|---|---|---|---|---|
| R | opcode | rd | rs1 `[8:6]`, rs2 `[5:3]`, `000` | ADD SUB AND OR XOR SHL SHR CMP |
| I | opcode | rd | `0`, imm8 `[7:0]` | LDI |
| M | opcode | rd | rs1 `[8:6]` | LD, ST |
| J | opcode | cond | addr9 `[8:0]` | JMP, Bcc |
| P | opcode | rd | dir `[8]`, port `[7:0]` | IN (dir 0), OUT (dir 1) |

| Op | Instruction | Operation | Op | Instruction | Operation |
|---|---|---|---|---|---|
| 0 | NOP | no operation | 8 | XOR | rd ← rs1 ^ rs2 |
| 1 | LDI | rd ← imm8 | 9 | SHL | rd ← rs1 << 1, C ← bit 7 |
| 2 | LD | rd ← DMEM[R[rs1]] | A | SHR | rd ← rs1 >> 1 (logical), C ← bit 0 |
| 3 | ST | DMEM[R[rs1]] ← rd | B | CMP | flags of rs1 − rs2, no register write |
| 4 | ADD | rd ← rs1 + rs2 | C | JMP | PC ← addr9 |
| 5 | SUB | rd ← rs1 − rs2 | D | Bcc | if cond: PC ← addr9 (BEQ BNE BCS BCC BMI BPL BVS BVC) |
| 6 | AND | rd ← rs1 & rs2 | E | IN / OUT | rd ↔ port, waits for `io_ready` |
| 7 | OR | rd ← rs1 \| rs2 | F | HLT | stop |

Only the eight ALU instructions, ADD through CMP, write the flags. After SUB and CMP, **C = 1 means no borrow**, which is what makes BCS an unsigned "greater or equal".

### Encodings, checked against our assembler

| Assembly | Hex | Fields | Effect |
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

Note that ST and OUT carry their **data** register in the rd field (bits 11–9), not in rs2. That one detail decides how the register file's second read port is wired (glue 2 in Figure 6).

### I/O port map

| Port | Device | Access | Behaviour |
|---|---|---|---|
| `0x00` | slide switches SW0–SW7 | read | always ready |
| `0x01` | buttons (debounced) | read | always ready |
| `0x02` | LEDs | write | always ready |
| `0x10` / `0x11` | 7-segment value / digit enable | write | always ready |
| `0x20–0x22` | UART (simulation model) | read / write | may stall |
| `0x30–0x31` | timer (simulation model) | read / write | may stall |
| `0x40` | SLOW_ECHO (simulation model) | read / write | stalls 0–7 cycles at random |
| `0x50–0x5F` | **RSA enclave** (our extension) | read / write | a result read stalls until the engine finishes |
| `0x60–0x62` | **mailbox** (our extension) | read / write | never stalls |
| `0x70–0x7F` | **debugger** (our extension, DEBUG mode only) | read / write | never stalls |
| anything else | unmapped | read / write | reads 0x00, writes discarded, never stalls |

### Requirements and where each is proven

All 25 requirements of the specification, with the evidence for each. The fuller traceability matrix is in [`doc/verification_report.md`](doc/verification_report.md) §7. One requirement, R16, is only partly met, and we say so rather than round it up.

| Req | Requirement | How the design meets it | Verified by | Status |
|---|---|---|---|---|
| R1 | eight general-purpose 8-bit registers | `register_file`, 8 × 8, two read ports and one write port | tb_register_file, T01, T03, X06 | met |
| R2 | R0 is an ordinary register, not a constant | no special case for address 0 | tb_register_file, T12 (R0 used as an address) | met |
| R3 | exactly the eight ALU instructions set flags | `control_unit`: `sets_flags` = opcode 4 … B | T04, T14, T27, T35, tb_control_unit, M11 | met |
| R4 | IMEM 512 × 16, read-only, loaded from an image | `instr_memory` with `$readmemh` | tb_instr_memory, X07 (address 0x1FF and wrap) | met |
| R5 | DMEM 256 × 8, every byte reachable | `data_memory` | T10, T13 (all 256 addresses), T09 | met |
| R6 | defined reset state (PC, registers, flags at 0) | synchronous reset in every stateful core module | tb_register_file, tb_flags_reg, tb_prog_counter, T09 | met |
| R7 | synchronous active-low reset, held at least 2 cycles | all core flops reset on `posedge clk` when `rst_n = 0`; reset synchroniser on the board | every testbench; bug #6 fix in `dsd8_top` | met |
| R8 | HLT stops execution and retires once | HALTED state | tb_control_unit, tb_dsd8_cpu, M19 | met |
| R9 | nothing changes after HLT | every enable is 0 in HALTED | tb_control_unit (20 cycles after HLT), M15 | met |
| R10 | reserved instruction bits are 0 | the assembler always emits 0; the decoder ignores them | by construction; never presented by the suite | met by construction |
| R11 | IN and OUT wait for `io_ready` | MEM_IO state | T34 (369 wait cycles), tb_control_unit, tb_dsd8_cpu, M08, M09 | met |
| R12 | module names, port names and widths unchanged | frozen port lists kept | the grading harness compiles against our RTL unchanged | met |
| R13 | in-order retirement, each instruction once | one instruction in flight; retire in the commit cycle | tb_dsd8_cpu, every conformance diff | met |
| R14 | a read in the write cycle returns the old value | no write-through path | tb_register_file, M17 | met |
| R15 | one 9-bit adder for ADD, SUB and CMP; C = 1 means no borrow | `sum9 = a + b_eff + sub` | tb_alu_random, M02, M04 | met |
| R16 | data memory cleared on reset | the frozen `data_memory` has no reset port, so it is cleared **once, at power-up**, by an `initial` block; a later reset does not clear it, and an ASIC has no initial values at all (§9) | tb_data_memory, T09, M10 (power-up behaviour only) | **partly met** |
| R17 | branch from `cond` and flags; PC loads only if taken | branch mux in `control_unit` | tb_control_unit (8 conditions × 16 flag values), T24–T26, M12 | met |
| R18 | ST data from rd, address from rs1 | read-port-2 select in `dsd8_cpu` (glue 2) | T11, T12, X06, M05 | met |
| R19 | request and data stable until ready; no state change while waiting | MEM_IO holds the request; enables gated by `io_ready` | tb_io_bus, tb_dsd8_cpu | met |
| R20 | ready only during an active request | `io_ready = request & …` | tb_io_bus (all 256 ports) | met |
| R21 | port map; unmapped ports read 0x00, writes discarded, no endless wait | decode in `io_bus`; the enclave's RES stall is bounded by 530 cycles | T31, T32, tb_io_bus, M14 | met |
| R22 | one trace line per retired instruction, HLT included | `retire` in the commit cycle | every conformance diff, tb_dsd8_cpu | met |
| R23 | trace fields zero when their write enable is low | retire glue (glue 4) | T21, every non-writing trace line, M07 | met |
| R24 | a self-checking unit testbench per module, a constrained-random ALU test of ≥ 10 000 pairs, a verification account | 19 testbenches, 96 000 random pairs, [`doc/verification_report.md`](doc/verification_report.md) | §12 | met |
| R25 | corner-operand coverage of both ALU inputs reported | coverage bins in tb_alu_random | the coverage table in §12 | met |

---

## 6. Architecture

### 6.1 Core datapath

<p align="center">
  <img src="doc/img/yosys-review/dsd8-cpu-connected.svg" width="100%" alt="Complete Yosys schematic of the DSD-8 CPU core showing actual net connections and bus widths">
</p>

**Figure 6 · Complete CPU wiring from Yosys.** [Open the full vector schematic](doc/img/yosys-review/dsd8-cpu-connected.svg) to zoom. Blue highlights selected instruction and datapath nets, purple control, green I/O, red clock/reset, and gray retirement signals. Follow `imem_data[15:0]` into the decoder, the 8-bit register operands through the ALU, and `wd[7:0]` back to the register file. This is elaborated RTL, not a routed layout.

The core is Harvard: the 16-bit instruction path (PC → `instr_memory` → decoder) and the 8-bit data path (register file → ALU / data memory → write-back) never share a bus. Two choices make the datapath smaller than it first looks:

- **There is no instruction register.** The PC is held for the whole instruction and only moves at the commit edge, so the output of the instruction memory stays valid for all three cycles and does the job of an IR. This also makes `retire_pc` simply equal to `pc`.
- **There is one adder.** ADD, SUB and CMP share a single 9-bit adder; for SUB and CMP the second operand is inverted and a carry-in of 1 is added. The ninth bit is the carry flag and, because of how two's complement subtraction works out, it reads 1 exactly when there is no borrow.

The four glue blocks are where most of the integration thinking went:

| Glue | What it does | Why it cannot live in a module |
|---|---|---|
| **1 · write-back mux** | `wd` = ALU result, DMEM data, imm8 or `io_rdata`, chosen by `wb_sel` | it joins outputs of four different modules |
| **2 · read-port-2 select** | `ra2 = (ST or IN/OUT) ? rd : rs2` | ST and OUT keep their data register in bits 11–9, not in rs2 |
| **3 · I/O qualification** | `io_rd = cu_io_rd & ~io_dir`, `io_wr = cu_io_wr & io_dir`, and no register write for OUT | the frozen `control_unit` has no `io_dir` input, so it cannot tell IN from OUT |
| **4 · retire shaping** | `retire_flags = flags_we ? alu_flags : flags_out`, unused fields forced to 0 | `flags_reg` updates at the same edge the trace is sampled, so without the bypass the trace shows the previous flags |

**Following one instruction through Figure 6.** `ADD R3, R3, R1` is the word `0x46C8` at address 007 of program T36. In FETCH the PC drives `imem_addr = 007` and `imem_data = 46C8` settles. In EXECUTE the decoder splits it (opcode 4, rd 3, rs1 3, rs2 1), the register file puts R3 on `rd1` and R1 on `rd2`, and the ALU result and flags settle. In WRITEBACK the control unit raises `rf_we`, `flags_we`, `pc_en` and `retire` with `wb_sel = 0`; at the rising edge that ends the cycle, R3, the flags and the PC all change together and one trace line is written.

### 6.2 Board-level system

[Board-wrapper schematic](doc/img/yosys-review/dsd8-top-connected.svg) (FPGA reference).
Trace `cpu_clk` and `cpu_rst_n` into `u_cpu`. The wrapper also contains the
instruction ROM, I/O bus, button debouncer, and display driver. Its clock divider
and reset synchronizers are not part of the Sky130 CPU top.

Two details here came from bugs rather than from the first design. The clock divider is **never reset**: when it was, the core-domain reset synchroniser never saw a clock edge and the board sat in reset forever (bug #6). And the reset passes through two flops in each clock domain, because the reset switch is asynchronous to both.

### 6.3 Control unit

<p align="center">
  <img src="doc/img/flow/control-fsm.svg" width="70%" alt="Control unit state machine">
</p>

**Figure 8 · Control-unit state machine.** Five states, encoded 0 to 4: FETCH, EXECUTE, WRITEBACK, MEM_IO and HALTED. Every enable is 0 except in the commit cycle, which is WRITEBACK, or MEM_IO in the cycle where `io_ready = 1`. In program T34, for example, `IN R5, 0x40` is fetched in cycle 21, executes in cycle 22, waits in MEM_IO for cycles 23–29 while SLOW_ECHO holds `io_ready` low, and commits in cycle 30.

```mermaid
flowchart LR
    R([reset: PC = 0, registers = 0]) --> F[FETCH<br/>IMEM at PC]
    F --> E[EXECUTE<br/>decode, read registers, ALU]
    E --> Q{IN or OUT?}
    Q -- no --> W[WRITEBACK<br/>commit rd, DMEM, flags, PC]
    Q -- yes --> M[MEM_IO<br/>hold io_rd / io_wr and port]
    M --> RDY{io_ready?}
    RDY -- 0: wait --> M
    RDY -- 1 --> CM[commit<br/>rd ← port or port ← rd, PC + 1]
    CM --> F
    W --> H{HLT?}
    H -- no --> F
    H -- yes --> HT([HALTED])
```

**Control flow:** Each transition occurs on a rising clock edge; synchronous reset returns any state to FETCH. [Editable Graphviz source](doc/diagram-src/control-fsm.dot) · [RTL](rtl/control_unit.v).

We wrote the table below on paper at milestone M1, for all sixteen opcodes, before writing any RTL. The control unit was implemented straight from it; the only issue ever logged against `control_unit` was six lint warnings about unused parameters. Values are those driven in the commit cycle; in FETCH, EXECUTE and HALTED every enable is 0.

| Op | Instruction | Commit state | `rf_we` | `mem_we` | `flags_we` | `wb_sel` | `pc_en` | `pc_load` | Next state |
|---|---|---|---|---|---|---|---|---|---|
| 0 | NOP | WRITEBACK | 0 | 0 | 0 | – | 1 | 0 | FETCH |
| 1 | LDI | WRITEBACK | 1 | 0 | 0 | 2 (imm8) | 1 | 0 | FETCH |
| 2 | LD | WRITEBACK | 1 | 0 | 0 | 1 (DMEM) | 1 | 0 | FETCH |
| 3 | ST | WRITEBACK | 0 | 1 | 0 | – | 1 | 0 | FETCH |
| 4–A | ADD SUB AND OR XOR SHL SHR | WRITEBACK | 1 | 0 | 1 | 0 (ALU) | 1 | 0 | FETCH |
| B | CMP | WRITEBACK | **0** | 0 | 1 | – | 1 | 0 | FETCH |
| C | JMP | WRITEBACK | 0 | 0 | 0 | – | 1 | **1** | FETCH |
| D | Bcc | WRITEBACK | 0 | 0 | 0 | – | 1 | **taken** | FETCH |
| E | IN | MEM_IO | `io_ready` | 0 | 0 | 3 (io) | `io_ready` | 0 | ready ? FETCH : MEM_IO |
| E | OUT | MEM_IO | 0 | 0 | 0 | – | `io_ready` | 0 | ready ? FETCH : MEM_IO |
| F | HLT | WRITEBACK | 0 | 0 | 0 | – | **0** | 0 | HALTED |

`taken` selects one flag by `cond`: 000 Z, 001 ¬Z, 010 C, 011 ¬C, 100 N, 101 ¬N, 110 V, 111 ¬V. `retire` is 1 exactly once per instruction. The IN and OUT rows show the values after glue 3; the control unit itself requests both directions for opcode E.

### 6.4 Module hierarchy

Use the [complete CPU schematic](doc/img/yosys-review/dsd8-cpu-connected.svg)
and the [complete board-wrapper schematic](doc/img/yosys-review/dsd8-top-connected.svg)
for connections and bus widths. The table below is a module index.

What each of the 17 RTL modules does:

| Module | Owner | Responsibility |
|---|---|---|
| `prog_counter` | A | 9-bit PC: hold, increment, or load the branch target, only when `pc_en` = 1 |
| `instr_memory` | A | 512 × 16 program ROM loaded with `$readmemh`; combinational read |
| `instr_decoder` | A | splits the instruction word into opcode, rd, rs1, rs2, imm8, addr9, cond, port and dir (wires only) |
| `register_file` | B | R0–R7: two combinational read ports, one write port at the clock edge |
| `alu` | B | the eight ALU operations and Z N C V, with one shared 9-bit adder |
| `flags_reg` | B | the four flags, written only when `flags_we` = 1 |
| `data_memory` | C | 256 × 8 data RAM, combinational read, write at the clock edge |
| `control_unit` | C | the FETCH / EXECUTE / WRITEBACK / MEM_IO / HALTED state machine and every enable |
| `io_bus` | C | port decode, local devices, forwarding of ports ≥ 0x20, the `io_ready` handshake |
| `dsd8_cpu` | shared | instantiates the core modules and holds the four glue blocks and the retire interface |
| `dsd8_top` | C | board top: clock divider, reset synchroniser, debouncer, 7-segment, core, ROM and I/O bus |
| `btn_debounce` | C | two-flop synchroniser and counter for the five buttons |
| `seg7_driver` | C | multiplexes four 7-segment digits at the 100 MHz board clock |
| `rsa_modexp` | B | 16-bit modular exponentiation, bit-serial, no multiplier |
| `rsa_enclave` | A | key registers, command decode, mode selector and the hardware debugger around `rsa_modexp` |
| `cpu_mailbox` | C | one-byte channel in each direction between the two processors, never stalls |
| `dsd8_secure_top` | A | two cores, two enclaves and the mailbox on one Basys 3 |

### 6.5 Design decisions

The complete record with alternatives considered is in [`doc/design_report.md`](doc/design_report.md).

| # | Decision | Reason |
|---|---|---|
| D1 | multi-cycle FSM, 3 cycles per instruction | one instruction in flight, so in-order retirement and trace alignment hold by construction; a natural place to wait for `io_ready` |
| D2 | PC holds; the IMEM output acts as the instruction register | the frozen `control_unit` has no IR-load output, and it saves 16 flip-flops |
| D3 | data memory cleared by an `initial` block | `data_memory` has no reset port in the frozen interface; works in simulation and on the FPGA (not in an ASIC, see §9) |
| D4 | retire in the commit cycle, with a flags bypass | all ten trace fields are valid in one cycle |
| D5 | IN/OUT direction resolved in the `dsd8_cpu` glue | the frozen `control_unit` port list has no `io_dir` |
| D6 | I/O commits in the cycle `io_ready` rises (Mealy) | saves a register and a cycle on every I/O instruction |
| D7 | board core clock = 100 MHz ÷ 4 = 25 MHz | simple and vendor-neutral; the whole PC-to-write-back path is one combinational path |
| D8 | one 9-bit adder with `b_eff = ~b` for SUB/CMP | fewer LUTs, and the carry means "no borrow" by construction |
| D9 | `io_bus` decodes 0x00–0x1F itself and forwards ≥ 0x20 | board ports are always ready; only external devices can stall |

### Key RTL, one excerpt per member

**A · program counter and integration glue** ([`rtl/prog_counter.v`](rtl/prog_counter.v), [`rtl/dsd8_cpu.v`](rtl/dsd8_cpu.v))

```verilog
always @(posedge clk)
    if (!rst_n)      pc <= 9'h000;
    else if (pc_en)  pc <= pc_load ? branch_addr : pc + 9'd1;

// glue 2 and 3: the frozen control_unit cannot see IN vs OUT (D5)
assign ra2   = (opcode == OP_ST || opcode == OP_IO) ? rd : rs2;
assign io_rd = cu_io_rd & ~io_dir;
assign io_wr = cu_io_wr &  io_dir;
// glue 4: show the flags AFTER this instruction (D4)
assign retire_flags = flags_we ? alu_flags : flags_out;
```

**B · ALU** ([`rtl/alu.v`](rtl/alu.v)): one adder for ADD, SUB and CMP

```verilog
wire       subtract = (op == OP_SUB) || (op == OP_CMP);
wire [7:0] b_eff    = subtract ? ~b : b;
wire [8:0] sum9     = {1'b0, a} + {1'b0, b_eff} + subtract;   // C = sum9[8] = no borrow
wire       add_ovf  = (a[7] == b_eff[7]) && (sum9[7] != a[7]);
```

A quick check by hand: SUB 0x05 − 0x07 gives `b_eff = F8` and `sum9 = 0x05 + 0xF8 + 1 = 0x0FE`, so the result is FE with C = 0 (a borrow happened) and N = 1.

**C · control unit and I/O bus** ([`rtl/control_unit.v`](rtl/control_unit.v), [`rtl/io_bus.v`](rtl/io_bus.v))

```verilog
S_FETCH:   next_state = S_EXECUTE;
S_EXECUTE: next_state = is_io ? S_MEMIO : S_WB;
S_WB:      next_state = (opcode == OP_HLT) ? S_HALTED : S_FETCH;
S_MEMIO:   next_state = io_ready ? S_FETCH : S_MEMIO;    // stall while not ready

// io_bus: local ports always ready, external ports (>= 0x20) may stall
assign io_ready = is_ext ? (request & periph_ready) : request;
```

### 6.6 Why three cycles per instruction

This is the question we expect first, so here is the honest answer. Decision D7 says the whole path from PC to write-back is still one combinational path between registers. That means the two extra cycles do **not** buy a faster clock: a single-cycle version of the same datapath could run at about the same 74 MHz and retire one instruction per clock, three times our throughput.

What the extra cycles do buy:

- **One place to wait.** IN and OUT must hold their request and change nothing until the device answers. In the FSM that is simply a state (MEM_IO). In a single-cycle design the stall has to freeze the PC, the register file and the trace in the middle of an instruction, which is exactly where R19 violations hide.
- **A trace that is aligned by construction.** All ten trace fields are live in one commit cycle, and nothing from the next instruction can overlap them.
- **A natural fit for the frozen interface.** The specification gives `control_unit` a clock and a reset, so a state machine uses the interface as it was drawn.

What it costs: the 59 RTL simulations gave an instruction-weighted CPI of 3.056. At a nominal 25 MHz that corresponds to a projected 8.18 MIPS, not a measured hardware throughput. We accepted this trade for a first design whose main risk was correctness, not speed, and §15 shows the next step (a 2-cycle FSM, CPI 2, and a 3-stage pipeline, about 2× on our programs).

---

## 7. Instruction timing and waveforms

The captures in this section show Icarus Verilog VCDs displayed in GTKWave. The integrated program traces (§7.3–§7.4), nine instruction examples (§7.5), and individual module tests (§7.6) use different test entry points, listed below. The cycle-trace bench uses a **10 ns simulated clock**; the Basys 3 configuration specifies a nominal **40 ns core period**.

### 7.1 Signal dictionary

The two GTKWave captures below use the same signal layout ([`tb/cycle_trace.gtkw`](tb/cycle_trace.gtkw)). Every signal shown, what drives it and how to read it:

| Group | Signal | Width | Driven by | Meaning |
|---|---|---|---|---|
| clock and stage | `clk` | 1 | testbench | core clock; state changes only on its rising edge |
| | `rst_n` | 1 | testbench | active-low synchronous reset; the program starts at the first edge after it goes high |
| | `state[2:0]` | 3 | `control_unit` | **0** FETCH, **1** EXECUTE, **2** WRITEBACK, **3** MEM_IO, **4** HALTED |
| fetch | `imem_addr[8:0]` | 9 | `prog_counter` | the PC; constant for the whole instruction, moves only at the commit edge |
| | `imem_data[15:0]` | 16 | `instr_memory` | the instruction word at that address; acts as the instruction register |
| control | `rf_we` | 1 | `control_unit` + glue 3 | 1 in the commit cycle of an instruction that writes a register |
| | `mem_we` | 1 | `control_unit` | 1 in the commit cycle of ST |
| | `flags_we` | 1 | `control_unit` | 1 in the commit cycle of the eight ALU instructions |
| | `pc_en` | 1 | `control_unit` | 1 when the PC may move (every commit except HLT) |
| | `pc_load` | 1 | `control_unit` | 1 when the PC takes the branch target instead of PC + 1 |
| I/O handshake | `io_port[7:0]` | 8 | decoder | always `IR[7:0]`; it only means something while `io_rd` or `io_wr` is high |
| | `io_rd`, `io_wr` | 1 | glue 3 | the read or write request, held for the whole of MEM_IO |
| | `io_ready` | 1 | `io_bus` | 1 when the device completes the transfer; 0 holds the CPU in MEM_IO |
| results | `retire` | 1 | `control_unit` | exactly one pulse per instruction, in its commit cycle |
| | `retire_rf_addr`, `retire_rf_data` | 3, 8 | glue 4 | register written and its new value; forced to 0 when nothing is written |
| | `retire_flags[3:0]` | 4 | glue 4 | `{Z,N,C,V}` **after** the instruction, shown in hex (2 = C only, A = Z and C) |
| | `leds[7:0]` | 8 | `io_bus` | the LED register at port 0x02 |

Three rules make these waveforms easy to read once you know them. Every enable (`rf_we`, `mem_we`, `flags_we`, `pc_en`, `pc_load`) is a request for the **next** rising edge, so the change it causes appears one edge after the pulse starts. Nothing ever commits in state 0 or 1. And `retire` lines up exactly with the commit, so each `retire` pulse is one line of the graded trace.

### 7.2 The retire trace

Every retired instruction produces one line with ten fields, and grading compares these lines with the golden simulator. Here are the first ten lines of T36, exactly as our RTL wrote them (`build/conformance/T36_multiply.dut.trace`); the golden model's file is byte-for-byte identical:

```
seq  pc  ir   rf_we rf_addr rf_data mem_we mem_addr mem_data ZNCV
0001 000 120d 1 1 0d 0 00 00 0000      LDI R1, 13
0002 001 1407 1 2 07 0 00 00 0000      LDI R2, 7
0003 002 1600 1 3 00 0 00 00 0000      LDI R3, 0
0004 003 1801 1 4 01 0 00 00 0000      LDI R4, 1
0005 004 1a00 1 5 00 0 00 00 0000      LDI R5, 0
0006 005 b0a8 0 0 00 0 00 00 0010      CMP R2, R5    flags only: C = 1
0007 006 d00a 0 0 00 0 00 00 0010      BEQ 0x00A     not taken
0008 007 46c8 1 3 0d 0 00 00 0000      ADD R3, R3, R1
0009 008 54a0 1 2 06 0 00 00 0010      SUB R2, R2, R4
0010 009 c004 0 0 00 0 00 00 0010      JMP 0x004
```

And a store from T10, where the memory fields are used instead: `0003 002 3440 0 0 00 1 00 3c 0000` is `ST [R1], R2` writing 3C to address 00. Three things in these lines are worth knowing. The flags field is the value **after** the instruction (that is what glue 4 exists for). Fields that belong to a write that did not happen are forced to zero (R23). And LDI keeps the previous flags, which is why line 11 of the same file, `LDI R5, 0` on the second pass of the loop, still shows `0010`.

### 7.3 Waveform 1: the multiply program, T36

<p align="center">
  <img src="doc/img/rtl_t36_gtkwave.png" width="100%" alt="T36 GTKWave capture">
</p>

**Figure 11 · First ten instructions of T36 (13 × 7 by repeated addition), RTL simulation.** `state` repeats 0 → 1 → 2, and the control enables appear only in state 2.

Reading it instruction by instruction, left to right (each instruction spans one `imem_addr` value):

| `imem_addr` | `imem_data` | Instruction | What to look for in the waveform |
|---|---|---|---|
| 000 | `120D` | `LDI R1, 13` | `rf_we`, `pc_en`, `retire` pulse together in state 2; `retire_rf_addr` = 1, `retire_rf_data` = 0D |
| 001 | `1407` | `LDI R2, 7` | same pattern; R2 ← 07 |
| 002 | `1600` | `LDI R3, 0` | R3 ← 00, the running sum |
| 003 | `1801` | `LDI R4, 1` | R4 ← 01, the constant used to count down (the ISA has no add-immediate) |
| 004 | `1A00` | `LDI R5, 0` | R5 ← 00, the zero to compare against |
| 005 | `B0A8` | `CMP R2, R5` | **`flags_we` pulses but `rf_we` does not**; `retire_flags` becomes 2 (C = 1: 7 − 0 has no borrow) |
| 006 | `D00A` | `BEQ 0x00A` | Z = 0, so not taken: `pc_en` = 1, `pc_load` = 0, and the PC goes to 007 |
| 007 | `46C8` | `ADD R3, R3, R1` | `rf_we` and `flags_we` together; R3 ← 0D, flags 0 |
| 008 | `54A0` | `SUB R2, R2, R4` | R2 ← 06, flags 2 again |
| 009 | `C004` | `JMP 0x004` | **`pc_load` = 1**; the next `imem_addr` is 004, not 00A |

Two things are worth noticing. `io_port` changes with every instruction (0D, 07, 00, 01 …) because it is wired straight to `IR[7:0]`; it is harmless because `io_rd` and `io_wr` stay low, and it saves a register. And the whole loop costs exactly three cycles per instruction: 51 instructions, 153 cycles, equivalent to a projected 6.12 µs at 25 MHz. In the trace, the LEDs show `0101 1011` = 91 = 13 × 7.

### 7.4 Waveform 2: the slow I/O handshake, T34

<p align="center">
  <img src="doc/img/rtl_t34_gtkwave.png" width="100%" alt="T34 GTKWave capture">
</p>

**Figure 12 · An OUT and an IN to the SLOW_ECHO device at port 0x40, RTL simulation.** The reference peripheral uses a free-running three-bit counter to vary its simulated delay. The processor holds its request in state 3 and commits only when `io_ready` is high.

| `imem_addr` | `imem_data` | Instruction | Cycles | What to look for in the waveform |
|---|---|---|---|---|
| 003 | `1801` | `LDI R4, 1` | 3 | ordinary write-back, R4 ← 01 |
| 004 | `1E00` | `LDI R7, 0` | 3 | R7 ← 00 |
| 005 | `E340` | `OUT 0x40, R1` | 5 | state goes 0, 1, then **3**; `io_wr` rises and stays high; `io_ready` is 0 for 2 cycles, then 1 for one cycle, and only then do `pc_en` and `retire` pulse |
| 006 | `EA40` | `IN R5, 0x40` | 10 | `io_rd` is held for 8 cycles; 7 of them are waits; in the `io_ready` cycle `rf_we`, `pc_en` and `retire` fire together and R5 ← 00 |
| 007 | `B148` | `CMP R5, R1` | 3 | back to normal; `retire_flags` = A (Z = 1, C = 1): the value read back equals the value sent |

This is the clearest picture of decision D6. The IN commits in the **same** cycle that `io_ready` rises, with no extra cycle to register the data. Over the whole program, 369 of T34's 1 092 cycles are spent waiting, which is why its CPI is 4.53 instead of 3.

The same run as text (from `build/trace/cycle_trace.txt`), which is often quicker to read than the waveform:

```
cycle  time(ns)  stage      PC   IR    instruction     rf mem fl pc ld rdwr ret  committed
   16      150  FETCH      005  e340  OUT 0x40, R1    0  0   0  0  0  00   0
   17      160  EXECUTE    005  e340  OUT 0x40, R1    0  0   0  0  0  00   0
   18      170  MEM_IO*    005  e340  OUT 0x40, R1    0  0   0  0  0  01   0    waiting
   19      180  MEM_IO*    005  e340  OUT 0x40, R1    0  0   0  0  0  01   0    waiting
   20      190  MEM_IO     005  e340  OUT 0x40, R1    0  0   0  1  0  01   1    PORT 40 <= 00
   21      200  FETCH      006  ea40  IN  R5, 0x40    0  0   0  0  0  00   0
   22      210  EXECUTE    006  ea40  IN  R5, 0x40    0  0   0  0  0  00   0
23..29  220-280  MEM_IO*    006  ea40  IN  R5, 0x40    0  0   0  0  0  10   0    7 wait cycles
   30      290  MEM_IO     006  ea40  IN  R5, 0x40    1  0   0  1  0  10   1    R5 <= 00
```

`MEM_IO*` marks a waiting cycle. The columns `rf mem fl pc ld` are `rf_we`, `mem_we`, `flags_we`, `pc_en` and `pc_load`; `rdwr` is `io_rd io_wr`.

### 7.5 Instruction-by-instruction timing

These nine screenshots are **real RTL simulation captures**. Each example uses a small assembly fixture, runs the actual Verilog in Icarus, and checks its retirement trace line by line against the course reference simulator. A yellow marker identifies the rising edge where the operation commits. Rebuild all nine with `python scripts/report_waveforms.py`; reopen one with `python scripts/report_waveforms.py --view st_ld`. Each case saves its assembly, VCD, trace comparison inputs, and GTKWave view under `build/report-waveforms/`.

<p align="center"><img src="doc/img/rtl-examples/ldi.png" width="90%" alt="LDI timing"></p>

**Figure 13 · `LDI R1, 0x0D`.** The immediate goes straight to the write-back mux (`wb_sel = 2`). In the commit cycle `wd = 0D` and `rf_we = 1`; the flags do not move.

<p align="center"><img src="doc/img/rtl-examples/add.png" width="90%" alt="ADD timing"></p>

**Figure 14 · `ADD R3, R1, R2` with R1 = 7F and R2 = 01.** The result 80 and all four flags are written at the same edge. 7F + 01 overflows into the sign bit, so ZNCV becomes `0101` (N = 1, V = 1), and the trace line is `0003 002 4650 1 3 80 0 00 00 0101`.

<p align="center"><img src="doc/img/rtl-examples/cmp_beq.png" width="90%" alt="CMP then BEQ timing"></p>

**Figure 15 · `CMP` followed by a taken `BEQ`.** With R1 = R2 = 05, CMP sets Z = 1 while `rf_we` stays 0. BEQ 0x005 then commits with `pc_load = 1`, and the next FETCH is at 005.

<p align="center"><img src="doc/img/rtl-examples/bne.png" width="90%" alt="BNE not taken timing"></p>

**Figure 16 · `BNE` not taken.** After `CMP R1, R1`, Z = 1, so BNE falls through: still three cycles, `pc_en = 1`, `pc_load = 0`. Taken and not-taken branches cost the same.

<p align="center"><img src="doc/img/rtl-examples/st_ld.png" width="90%" alt="ST then LD timing"></p>

**Figure 17 · `ST [R1], R2` then `LD R4, [R1]`.** The address is the **contents** of R1 (10), not the register number. ST raises `mem_we` and writes 5A; LD selects the memory output with `wb_sel = 1` and reads 5A back into R4.

<p align="center"><img src="doc/img/rtl-examples/jmp.png" width="90%" alt="JMP timing"></p>

**Figure 18 · `JMP 0x003` at address 001.** `pc_load = 1` in the commit cycle, so the instruction at 002 is never fetched.

<p align="center"><img src="doc/img/rtl-examples/out_led.png" width="90%" alt="OUT to LEDs timing"></p>

**Figure 19 · `OUT 0x02, R3` to the LEDs.** Port 0x02 is local, so `io_ready = 1` in the very first MEM_IO cycle and OUT also takes three cycles. With R3 = 5B the LEDs become `0101 1011` at the commit edge.

<p align="center"><img src="doc/img/rtl-examples/slow_io.png" width="90%" alt="Slow I/O timing"></p>

**Figure 20 · OUT and IN to SLOW_ECHO.** The request stays asserted and nothing commits until the device raises `io_ready`. The OUT writes 5A to port 0x40; the IN then waits again and reads 5A back into R2.

<p align="center"><img src="doc/img/rtl-examples/hlt.png" width="90%" alt="HLT timing"></p>

**Figure 21 · `HLT`.** It retires once (`retire = 1` with `pc_en = 0`), the state machine enters HALTED, and from then on every enable is 0. The PC never moves again.

### A byte-level run

This short program stores a byte, loads it back, reads the switches (set to 0x3C) and drives the LEDs. Each row is one line of the golden-model trace.

| # | PC | IR | Instruction | Register write | Memory write | What is on the buses in the commit cycle |
|---|---|---|---|---|---|---|
| 1 | 000 | `1240` | `LDI R1, 0x40` | R1 ← 40 | – | imm8 40 → write-back mux → R1 |
| 2 | 001 | `14A5` | `LDI R2, 0xA5` | R2 ← A5 | – | imm8 A5 → R2 |
| 3 | 002 | `3440` | `ST [R1], R2` | – | DMEM[40] ← A5 | `rd1` = 40 → address, `rd2` = A5 → write data, `mem_we = 1` |
| 4 | 003 | `2640` | `LD R3, [R1]` | R3 ← A5 | – | address 40 → DMEM read data A5 → R3 |
| 5 | 004 | `E800` | `IN R4, 0x00` | R4 ← 3C | – | port 00, `io_rd = 1`, `io_ready = 1`, `io_rdata` 3C → R4 |
| 6 | 005 | `E702` | `OUT 0x02, R3` | – | – | port 02, `io_wr = 1`, `io_wdata` A5 → LED register |
| 7 | 006 | `F000` | `HLT` | – | – | `pc_en = 0` → HALTED |

More detail: [`doc/timing_guide.md`](doc/timing_guide.md) and [`doc/m1/control_signal_table.md`](doc/m1/control_signal_table.md).

### 7.6 Module waveforms from the unit testbenches

The captures above show the integrated processor. The ones below show each main module on its own, driven by its own self-checking unit testbench, so the behaviour each testbench checks can be seen directly. They are real GTKWave screenshots of VCD files. The testbench files are not changed for this: a two-line module that calls `$dumpvars` on the testbench's `dut` is compiled next to it. `python3 scripts/module_wave.py <module>` reproduces any of them and opens GTKWave with the same signals and time window. Values are in hexadecimal and one clock is 10 ns. The RSA engine and the mailbox are shown in §8.9.

<p align="center"><img src="doc/img/waves/wave_prog_counter.png" width="100%" alt="prog_counter waveform"></p>

**Figure 22 · `prog_counter`, 0–330 ns.** While `rst_n` is low the PC sits at 000. With `pc_en` = 1 and `pc_load` = 0 it counts 001, 002; a load of 1FE followed by two increments shows the 9-bit wrap, 1FE → 1FF → 000. After that `pc_load` pulses take `branch_addr` (063, 012, 13D …) at the next edge, the PC holds whenever `pc_en` is 0, and the reset in the middle of the window (about 200 ns) returns it to 000. The testbench then runs 5 000 random cycles against a reference model.

<p align="center"><img src="doc/img/waves/wave_instr_decoder.png" width="100%" alt="instr_decoder waveform"></p>

**Figure 23 · `instr_decoder`, the eleven worked encodings.** One instruction word per nanosecond: `140D` gives opcode 1, rd 2, imm8 0D (`LDI R2, 13`); `46C8` gives opcode 4, rd 3, rs1 3, rs2 1 (`ADD R3, R3, R1`); `B0A8` is CMP with rs1 2, rs2 5; `D611` is a branch with cond 3 and addr9 011; `E702` sets `io_dir` = 1 because bit 8 is 1 (OUT) while `E222` leaves it 0 (IN). Every field is just a slice of `instr`, which is why the module synthesises to zero cells. After these the testbench checks all 65 536 words against a reference that uses division instead of slicing.

<p align="center"><img src="doc/img/waves/wave_register_file.png" width="100%" alt="register_file waveform"></p>

**Figure 24 · `register_file`, 0–330 ns.** With `we` = 1 one value per clock is written (A0, A1 … A7, then EE), each at the rising edge, into the register named by `wa`. Both read ports are combinational: `rd1` and `rd2` show the stored value of `ra1` and `ra2`. A reset in the middle (about 200 ns) clears all eight registers, after which 11, 22, 33 … are written and read back on both ports. The testbench also checks R14 explicitly: a read in the write cycle returns the old value.

<p align="center"><img src="doc/img/waves/wave_alu_example.png" width="100%" alt="alu waveform"></p>

**Figure 25 · `alu`, the directed vectors.** The ALU is combinational, so each value of `op`, `a`, `b` gives its result immediately. The interesting signals are the shared adder's: for ADD (op 4) 05 + 03 gives `sum9` = 008 and result 08; for SUB (op 5) `subtract` = 1, `b_eff` = FC (the inverse of 03) and `sum9` = 05 + FC + 1 = 102, so the result is 02 and C = 1, meaning no borrow. Later vectors show 7F + 01 = 80 with N = 1 and V = 1, the signed-overflow corner.

<p align="center"><img src="doc/img/waves/wave_flags_reg.png" width="100%" alt="flags_reg waveform"></p>

**Figure 26 · `flags_reg`, 0–300 ns.** `flags_out` copies `flags_in` only at rising edges where `flags_we` = 1 and holds otherwise, which is exactly why LD, ST, LDI and the branches leave the flags alone. A reset clears it to 0 even when a write is requested in the same cycle.

<p align="center"><img src="doc/img/waves/wave_data_memory.png" width="100%" alt="data_memory waveform"></p>

**Figure 27 · `data_memory`, 250–520 ns.** Random reads and writes against a shadow model in the testbench. With `we` = 1 the byte on `wdata` is stored at `addr` on the rising edge; `rdata` is combinational and shows the stored byte whenever that address is read again. Earlier in the run (not shown) the testbench reads all 256 bytes and checks that each one is 0x00, never X.

<p align="center"><img src="doc/img/waves/wave_control_unit.png" width="100%" alt="control_unit waveform"></p>

**Figure 28 · `control_unit`, opcodes 1 to D, 50–470 ns.** `state` repeats 000, 001, 010 (FETCH, EXECUTE, WRITEBACK) for every opcode, and the enables appear only in 010. LDI (1) raises `rf_we` with `wb_sel` = 10 (imm8); LD (2) uses `wb_sel` = 01 (memory); ST (3) raises `mem_we` instead; ADD to SHR (4–A) raise both `rf_we` and `flags_we`; CMP (B) raises `flags_we` alone; JMP (C) raises `pc_load`; the branch (D) is not taken here because its condition (Z) is false. `retire` pulses once per instruction.

<p align="center"><img src="doc/img/waves/wave_control_unit_io.png" width="100%" alt="control_unit I/O waveform"></p>

**Figure 29 · `control_unit`, an I/O instruction with stalls.** For opcode E the state goes 000, 001, then 011 (MEM_IO) and stays there while `io_ready` is 0, with the request held. The testbench varies the delay between 0 and 9 cycles; in the cycle `io_ready` rises, `rf_we`, `pc_en` and `retire` fire together and the state returns to 000. The control unit raises both `io_rd` and `io_wr` because it cannot see `io_dir`; glue 3 in `dsd8_cpu` keeps the right one.

<p align="center"><img src="doc/img/waves/wave_io_bus.png" width="100%" alt="io_bus waveform"></p>

**Figure 30 · `io_bus`, 240–720 ns.** Local ports answer in the same cycle: reading port 00 returns the switches (3C), port 01 the buttons (15), a write to 02 latches the LEDs (A5), and unmapped ports such as 05 and 1F read 00. From port 20 upwards `is_ext` = 1 and the request is forwarded as `periph_rd` or `periph_wr`; `io_ready` now follows `periph_ready`, so the CPU would wait for as long as the device takes, and `io_rdata` carries the device's data (D2, B8).

<p align="center"><img src="doc/img/waves/wave_instr_memory.png" width="100%" alt="instr_memory waveform"></p>

**Figure 31 · `instr_memory`, the first 40 addresses.** The testbench loads an independently generated image and reads it back in order and then at random; `data` follows `addr` with no clock, which is what lets the PC-held design use the memory output as its instruction register.

---

## 8. Additional part: RSA security enclave and hardware debugger

The specification stops at one processor. We wanted to know what it would take for **two** DSD-8 processors to exchange data that a third party on the wire cannot read, under one hard constraint: no change to the frozen ISA and no change to any frozen module. Everything had to be reachable with plain `OUT` and `IN`.

Our answer is an enclave that sits on the I/O bus, in the port range the specification leaves free for extensions. It holds a key pair in hardware, computes *m*<sup>*e*</sup> mod *n* on 16-bit operands with a bit-serial engine, and never lets software read the private exponent in normal operation. Two processors, each with its own enclave, are joined by a one-byte mailbox. A built-in debugger, available only after a reset into DEBUG mode, makes the engine observable down to single clock cycles.

We want to be precise about what this is. It is a **hardware teaching design**: 16-bit RSA is broken instantly by factoring, so the value is in the mechanisms (key isolation in hardware, a crypto peripheral that stalls the CPU through the standard handshake, a debugger that cannot leak secrets) and in how carefully they are verified, not in the strength of the cipher. Section 8.10 lists exactly what holds and what does not, including one real flaw we found in our own design during the final review and fixed.

### 8.1 The system

<p align="center">
  <img src="doc/img/secure_system.png" width="100%" alt="Two processors with enclaves and a mailbox">
</p>

**Figure 32 · `dsd8_secure_top`.** Two unchanged processors, one enclave each, and a byte mailbox between them. The lines are the only paths data can take from one processor to the other. Processor A writes "DS" (0x4453) to its enclave, which encrypts it with B's public key to 0x6E34; the mailbox carries 6E then 34; B's enclave decrypts it back to 0x4453.

### 8.2 RSA in brief, and the keys we use

Pick two primes *p* and *q*, let *N* = *pq* and φ = (*p* − 1)(*q* − 1). Choose a public exponent *E* with gcd(*E*, φ) = 1 and compute the private exponent *D* with *E* · *D* ≡ 1 (mod φ). Then for any message *m* < *N*, encryption is *c* = *m*<sup>*E*</sup> mod *N* and decryption is *m* = *c*<sup>*D*</sup> mod *N*. Everything the hardware does is one operation: modular exponentiation.

| Key | *p* × *q* | *N* | *E* | *D* | Check *E·D* mod φ | Used for |
|---|---|---|---|---|---|---|
| A | 241 × 251 | 0xEC4B (60 491) | 17 | 0xA571 | 1 | processor A, secure channel |
| B | 233 × 239 | 0xD987 (55 687) | 19 | 0x662B | 1 | processor B, secure channel |
| T1 | 211 × 223 | 0xB7CD (47 053) | 11 | 0x52C7 | 1 | built-in self-test only |
| T2 | 197 × 227 | 0xAEAF (44 719) | 13 | 0x428D | 1 | built-in self-test only |

The demo keys are published here on purpose: this is a teaching design, and the evaluator should be able to check every ciphertext by hand. Only the **low byte** of each private exponent is set on the board (SW0–SW7 for A, correct value 0x71; SW8–SW14 for B, correct value 0x2B). The high byte (0xA5, 0x66) is an immediate in each processor's program. The self-test keys T1 and T2 exist so that no demo private key ever appears inside the enclave in DEBUG mode (§8.10).

### 8.3 Protocol

<p align="center">
  <img src="doc/img/protocol.png" width="100%" alt="Secure channel protocol">
</p>

**Figure 33 · The secure-channel protocol.** Public keys are the only plaintext that ever crosses the mailbox. B then sends a challenge encrypted for A; A decrypts it and returns it encrypted for B; B decrypts the answer and compares. The answer equals the challenge only if A's private key and B's private key are both right, so one round trip catches a wrong key on either board. The verdict travels encrypted for A. With both key bytes right (A 0x71, B 0x2B) B answers Enc_A(0x600D) and the channel opens; with either byte wrong B answers Enc_A(0x0BAD), shows `EE`, and waits for BTNC to retry. Then each data word is encrypted with the receiver's public key.

**What this check is, and what it is not.** It is a **key-consistency check**: it detects a wrongly set private key on either board, which is the fault the switches can introduce, and it keeps the channel closed until both are right. It is **not** mutual authentication. Only B verifies anything; A trusts B's verdict, and anyone who knows A's public key could produce Enc_A(0x600D). The challenge is also predictable (the attempt number mod 8, so the first attempt always uses 0x4A0B), which means a recorded answer could be replayed. Real authentication would need a fresh random challenge from each side and signatures, which a 16-bit teaching design does not attempt; we say so rather than claim more.

### 8.4 The hardware blocks

| Block | Owner | Function | Key numbers |
|---|---|---|---|
| `rsa_modexp` | B | right-to-left square-and-multiply; each modular multiply is bit-serial, one bit of the multiplier per clock, using only add and conditional subtract | ≤ 530 cycles per operation; latency = 16 + 16 × (16 + popcount(*e*)) + 2 |
| `rsa_enclave`, SECURE mode | A | own key pair (N, E and a write-only D), the peer's public key, ENCRYPT / DECRYPT / ENCRYPT_PEER, a LOCK bit; a result read stalls until done | full key check + data exchange: 5 392 cycles = 215.68 µs at 25 MHz, 14 RSA operations |
| `rsa_enclave`, DEBUG mode | A | halt, resume, single-step, breakpoint, watchpoint, register view and deposit, 8-entry trace, counters, 8-vector self-test, fault injection, error codes | a complete eight-check debug session: 9 093 cycles |
| mode selector | A | BTNU held while reset is released selects DEBUG; reset clears every key | mutation M34 proves the strap is latched |
| `cpu_mailbox` | C | one byte each way, status flags, never stalls | 22 bytes exchanged when both keys are right first time |

Cost on the FPGA, each module synthesised on its own with Yosys 0.33 (`synth_xilinx -family xc7 -flatten`):

| Module | LUTs | Flip-flops | CARRY4 | For scale |
|---|---|---|---|---|
| `rsa_modexp` | 297 | 144 | 24 | about 1.2× the whole DSD-8 core (238 LUTs) |
| `rsa_enclave` (includes `rsa_modexp` and the debugger) | 847 | 523 | 45 | the debugger and key registers cost about twice the engine |
| `cpu_mailbox` | 32 | 20 | 0 | |
| `dsd8_secure_top` (two cores, two enclaves, mailbox) | 2 806 | 1 445 | 146 | 13.5 % of the Artix-7 xc7a35t |

The engine's multiply step chains a compare-subtract, an add and a second compare-subtract on 17-bit values in a single clock, so it is the most likely critical path of the enclave. We have not yet run static timing on the enclave (the ASIC flow covered `dsd8_cpu` only); on the board it runs on the same 25 MHz core clock as the processors.

### 8.5 Register map

Crypto ports, base 0x50, available in both modes:

| Offset | Name | Access | Purpose |
|---|---|---|---|
| +0 / +1 | MSG | r/w | message, low / high byte (must be smaller than the modulus) |
| +2 / +3 | N | r/w | own public modulus |
| +4 / +5 | E | r/w | own public exponent |
| +6 / +7 | D | **write only** | own private exponent (readable only in DEBUG mode) |
| +8 | CTRL | w | `01` ENCRYPT, `02` DECRYPT, `03` ENCRYPT_PEER; bit 7 LOCK makes N, E, D read-only until reset |
| +9 | STATUS | r | `{debug_mode, locked, error, done, busy}` |
| +A / +B | RES | r | result; in SECURE mode a read while busy holds `io_ready` low (≤ 530 cycles) |
| +C / +D | PN | r/w | peer's public modulus |
| +E / +F | PE | r/w | peer's public exponent |

Debug ports, base 0x70, active only in DEBUG mode (in SECURE mode they read 0x00 and record error 5):

| Offset | Name | Purpose |
|---|---|---|
| +0 | DBG_CTRL | bit 0 HALT, 1 RESUME, 2 STEP, 3 RUN_BIST, 4 CLEAR_TRACE, 5 DEPOSIT, 6 CLEAR_ERR |
| +1 | DBG_STATUS | `{bist_done, bist_running, wp_hit, bp_hit, fault_armed, halted, engine_busy, debug_mode}` |
| +2 | BP_CTRL | bit 0 breakpoint on exponent bit, bit 1 watchpoint on `res`, bit 4 stuck-at-0 fault on the multiplier |
| +3 | BP_BIT | number of exponent bits left at which to stop |
| +4 / +5 | WP | watch value for `res` |
| +6 | REG_SEL | internal register to view or deposit (state, bits_left, steps_left, res, b, exponent, multiplier operands, modulus, counters, error code, BIST index) |
| +7 / +8 | REG | selected register, low / high byte |
| +9 … +C | TRACE_IDX, TRACE, TRACE_CNT | 8-entry circular trace of multiply results |
| +D / +E | BIST_PASS / BIST_FAIL | one bit per self-test vector |
| +F | ERR_CODE | last error: 1 modulus < 2, 2 message ≥ modulus, 3 command while busy, 4 key write while locked, 5 debug access in SECURE mode, 6 deposit while running |

### 8.6 How the engine computes

The engine has no multiplier. It multiplies *x* × *y* mod *n* by taking the bits of *y* from the most significant end, one per clock (Blakley's interleaved method):

```
every clock:   r = 2r          then  if r >= n: r = r - n
               if y_bit = 1:   r = r + x    then  if r >= n: r = r - n
               shift y left by one; the next bit becomes y_bit
```

Because *r* < *n* and *x* < *n*, every intermediate fits in 17 bits and one conditional subtraction after each step is enough. Exponentiation walks the 16 exponent bits from the least significant end: a 1-bit costs two multiplications (`res = res × b`, then `b = b × b`), a 0-bit costs one. The latency therefore follows directly from the exponent, and we check this formula on every one of 10 000 random operations (§8.8):

```
latency = 16 checks + 16 × (16 + number of 1-bits in e) + 2
```

| Operation | Exponent | 1-bits | Cycles | Time at 25 MHz |
|---|---|---|---|---|
| encrypt for A | E_A = 17 | 2 | 306 | 12.24 µs |
| encrypt for B | E_B = 19 | 3 | 322 | 12.88 µs |
| decrypt at A | D_A = 0xA571 | 8 | 402 | 16.08 µs |
| decrypt at B | D_B = 0x662B | 8 | 402 | 16.08 µs |
| worst case | 0xFFFF | 16 | 530 | 21.20 µs |

The CPU sees this time as its stall on the RES read: in SECURE mode the enclave holds `io_ready` low until the result exists, exactly like SLOW_ECHO, so the frozen handshake needed no change. The wait is bounded by 530 cycles, so rule R21 (no request may wait forever) still holds.

### 8.7 A byte-level example: encrypting 5 with N = 33, E = 3

This is the textbook key: 33 = 3 × 11, φ = 20, and 3 × 7 = 21 ≡ 1 (mod 20), so D = 7 undoes E = 3. The hardware is still the full 16-bit engine; only the numbers are small enough to check by hand.

| Instruction | Port | Byte | Meaning |
|---|---|---|---|
| `OUT` | 0x52 / 0x53 | 21 / 00 | N = 0x0021 = 33 |
| `OUT` | 0x54 / 0x55 | 03 / 00 | E = 3 |
| `OUT` | 0x50 / 0x51 | 05 / 00 | message = 5 |
| `OUT` | 0x58 (CTRL) | 01 | ENCRYPT |
| `IN` | 0x5A (RES_LO) | 1A | the CPU waits about 304 cycles in MEM_IO, then reads 26 |

5³ = 125 = 3 × 33 + 26, so the result is 0x1A; decrypting it with D = 7 gives 26⁷ mod 33 = 5. On the real channel with the 16-bit keys, "DS" "D8" (`4453 4438`) travels from A to B as `6e34 37f1`, and "OK" "!!" (`4f4b 2121`) from B to A as `b47c 40b0`.

### 8.8 How the extension is verified

The extension is held to the same standard as the core: independent references, self-checking testbenches, exhaustive search where the space allows it, and injected bugs to prove the tests can fail.

| Evidence | What it covers | Result |
|---|---|---|
| `tb_rsa_modexp` | 400 vectors against Python `pow()`: both demo keys and their round trips, corner exponents (0, 1, 2, 3, 0x8000, 0xFFFF), corner moduli (2, 0x8000, 0xFFFF), illegal inputs (n < 2, m ≥ n), random; inputs captured at `start`; latency bound | pass, worst case 530 cycles |
| `scripts/rsa_random_check.py` | 10 000 further random vectors (seed 20261211) against `pow()`, and the latency formula of §8.6 checked on every operation | **0 value mismatches, 0 latency mismatches**, latency 306–514 cycles |
| `tb_rsa_enclave` | SECURE mode: debugger locked, D write-only, encrypt / decrypt / ENCRYPT_PEER, m ≥ N errors, RES stall, LOCK, reset | pass |
| `tb_rsa_debug` | every debugger feature at bus level (D1–D11), plus D12: the self-test never exposes a demo private key | pass |
| `tb_cpu_mailbox` | both directions, status, delivered once, overflow, simultaneous traffic, reset | pass |
| `tb_rsa_cpu` | a DSD-8 running a 9-check enclave self-test program | pass |
| `tb_dsd8_secure_top` | the full demo: A wrong, B wrong, both wrong (channel stays closed, no data sent), then correct keys; every mailbox word compared against all plaintext values | pass |
| `tb_dsd8_secure_debug` | the two-processor system booted in DEBUG mode: both processors pass all 8 on-chip debug checks | pass |
| `scripts/check_enclave_keys.py` | all 256 × 128 wrong switch bytes against all 8 challenges | no false pass |
| built-in self-test | 8 known-answer vectors in hardware: T1 and T2 encrypt and decrypt, all exponent bits, a single top bit, an odd modulus, an illegal modulus | 8 / 8; fails as expected under fault injection |
| mutations M21–M35 | 15 bugs injected into the enclave, engine, mailbox, programs and debugger (list below) | **15 / 15 caught** |

The injected bugs, each of which a testbench must catch: M21 private key byte readable; M22 missing reduction after doubling; M23 RES read does not wait for the engine; M24 LOCK does not protect N; M25 reading does not empty the mailbox; M26 client does not check the low byte of the answer; M27 ENCRYPT_PEER uses the own key; M28 server answers in plaintext; M29 breakpoint ignores the bit number; M30 debugger readable in SECURE mode; M31 STEP never stops; M32 fault injection disconnected; M33 self-test compares before the engine finishes; M34 mode strap not latched at reset; M35 watchpoint also fires on writes to `b`. All 15 were re-run after the fix described in §8.10 and are still caught.

### 8.9 Waveforms: the engine, the mailbox, and the CPU driving them

Two kinds of capture follow. The first two are the RSA modules on their own, taken from their unit testbenches with `python3 scripts/module_wave.py rsa_modexp` and `cpu_mailbox`. The rest come from `run_rsa_wave.bat encrypt` and `run_rsa_wave.bat debug`, which run a real DSD-8 program against the enclave and open GTKWave with the signals grouped.

<p align="center"><img src="doc/img/waves/wave_rsa_modexp.png" width="100%" alt="rsa_modexp unit testbench waveform"></p>

**Figure 34 · `rsa_modexp` alone: 2<sup>17</sup> mod 0xEC4B, bit by bit.** The testbench pulses `start` with `base_in` = 2, `exp_in` = 0011 and `mod_in` = EC4B, then immediately scrambles all three inputs (FFFD, FFEE, 0003) to prove the engine captured them at `start`. From there, read three registers. `ex` shifts right once per exponent bit (0011 → 0008 → 0004 → 0002 → 0001 → 0000). `b` is squared every bit: 0002, 0004, 0010, 0100, then 13B5 = 2<sup>16</sup> mod 60 491. `res` changes only on the two 1-bits: 0001 → 0002 after bit 0, and 0002 × 13B5 = 276A after bit 4. `bits_left` counts 10 (hex 16) down to 0, and the final `result` is 276A = 10 090 = 2<sup>17</sup> mod 60 491. Each `state` = 10 (MULTIPLY) block is one 16-clock bit-serial multiplication; the short `steps_left` ripple inside it is the multiplier's own counter.

<p align="center"><img src="doc/img/waves/wave_cpu_mailbox.png" width="100%" alt="cpu_mailbox unit testbench waveform"></p>

**Figure 35 · `cpu_mailbox` alone.** Processor A writes 4B to TX (port 60): `ab_valid` rises and `ab_data` holds 4B. Processor B polls STATUS (62), sees the byte, reads RX (61) and gets 4B on `b_rdata`, and that read clears `ab_valid` so A may send again. Later A writes 11 and then 22 before B has read; the second write is discarded and the sticky `a_ovf` flag rises. `b_ready` rises in the same cycle as each of B's requests: the mailbox never stalls a processor, because the partner might never answer.

The signals in the CPU-driven captures, beyond those in §7.1:

| Signal | Meaning |
|---|---|
| `cpu_instr`, `cpu_stage`, `port_name` | the instruction the CPU is executing, its stage (`MEM_IO*` = waiting) and the enclave register its port maps to |
| `eng_state` | engine state: IDLE, CHECK (look at one exponent bit) or MULTIPLY |
| `eng_busy`, `eng_done` | engine running / result ready |
| `bits_left`, `exponent`, `exp_bit` | exponent bits still to process, the exponent shift register, and its bit 0 |
| `eng_doing` | which multiplication is running: `res = res * b` or `b = b * b` |
| `x_operand`, `y_shift`, `y_bit`, `steps_left` | multiplier operands, the bit of *y* used this clock, and clocks left in this multiplication |
| `r_partial`, `mul_done` | running partial product and the end-of-multiply pulse |
| `res`, `b_power`, `result` | the accumulator, the current power of the base, and the final result register |
| `dbg_halted`, `dbg_hold`, `dbg_bp_hit`, `dbg_step`, `dbg_cycles` | debugger state: halted, the hold that freezes every engine register, breakpoint hit, step pulse, engine cycle counter |

<p align="center"><img src="doc/rsa_wave/1_cpu_starts_engine.png" width="100%" alt="CPU starts the engine"></p>

**Figure 36 · The processor starts the engine.** `OUT 0x50, R1` puts the message byte 05 on `io_wdata` in its MEM_IO cycle, and `OUT 0x58` with 01 issues ENCRYPT. One clock later `eng_state` leaves IDLE, `bits_left` = 16 and `exponent` holds 0000000000000011 (E = 3). The CPU then executes `IN R2, 0x5A` and stays in `MEM_IO*` with `io_ready = 0` and its PC frozen at 00F: the same handshake as SLOW_ECHO, just longer.

<p align="center"><img src="doc/rsa_wave/2_one_multiplication.png" width="100%" alt="One modular multiplication"></p>

**Figure 37 · One modular multiplication, one bit per clock.** Exponent bit 0 is 1, so the first job is `res = res × b` = 1 × 5. `steps_left` counts 16 down to 1; since 5 is binary 101, `y_bit` is 1 only at steps 3 and 1, and `r_partial` goes 0 → 1 → 2 → 5. `mul_done` pulses and 5 is written to `res`. The engine then squares the base: `r_partial` goes 5 → 10 → 25, so `b` = 0x19.

<p align="center"><img src="doc/rsa_wave/3_whole_encryption.png" width="100%" alt="The whole encryption"></p>

**Figure 38 · The whole encryption.** `bits_left` runs 16 → 0 while `exponent` shifts right. `exp_bit` is 1 only for the first two steps (E = 3 = binary 11), so `res` goes 0001 → 0005 → 001A and then never changes. The remaining fourteen steps only square `b`: 238 of the 306 cycles cannot change the answer, a bottleneck we come back to in §15. The CPU sits in `MEM_IO*` for all of it, 304 wait cycles on a single IN.

<p align="center"><img src="doc/rsa_wave/4_result_to_cpu.png" width="100%" alt="Result reaches the CPU"></p>

**Figure 39 · The result reaches the processor.** With `bits_left` = 0 the engine raises `eng_done` and copies `res` into `result` = 001A. In the same cycle the enclave raises `io_ready` with `io_rdata` = 1A, the IN commits R2 ← 0x1A and the PC moves to 010. The LEDs later show `0001 1010`.

<p align="center"><img src="doc/rsa_wave/5_breakpoint_hit.png" width="100%" alt="Breakpoint hit"></p>

**Figure 40 · Debug mode: a breakpoint at 8 exponent bits left.** The program armed it with `OUT 0x73` (BP_BIT = 8) and `OUT 0x72` (BP_CTRL = 1). A comparator checks `eng_state == CHECK && bits_left == BP_BIT` every clock; when it matches, `dbg_bp_hit`, `dbg_halted` and `dbg_hold` rise and every engine register freezes (`res` stays 8404, `b_power` stays E381). Meanwhile the CPU polls DBG_STATUS: `io_rdata` changes from 03 to 17, bit 2 (halted) is now set, and the polling loop exits.

<p align="center"><img src="doc/rsa_wave/6_three_steps.png" width="100%" alt="Three single steps"></p>

**Figure 41 · Reading a register, then three single steps.** `OUT 0x76` selects register 3 (`res`) and two INs read it back as 04 and 84, i.e. 0x8404. Each `OUT 0x70` with 04 is a STEP: `dbg_step` pulses and `dbg_hold` drops for exactly one clock. `dbg_cycles` goes 168 → 169 → 170 → 171, the first step moves the engine from CHECK to MULTIPLY, and the next two move `steps_left` 16 → 15 → 14 while `r_partial` goes 0000 → E381 → D1ED. The multiplier can be watched one bit at a time.

<p align="center"><img src="doc/rsa_wave/7_resume_to_result.png" width="100%" alt="Resume to the result"></p>

**Figure 42 · Resume and run to the result.** The breakpoint is cleared (`OUT 0x72` = 00) and RESUME issued (`OUT 0x70` = 02). `dbg_halted` drops and `bits_left` counts on from 8 to 0. In DEBUG mode a RES read never stalls, because the debugger might be holding the engine, so the program polls STATUS until busy clears and then reads 04, 84: 0x4A0B<sup>17</sup> mod 0xEC4B = 0x8404, shown as 84 on the display.

### 8.10 Security review: what holds, what we fixed, what does not

**What holds, and how it is enforced**

| Property | Enforced by | Tested by |
|---|---|---|
| Software can never read a private key in SECURE mode | D ports read 0x00 | `tb_rsa_enclave`, `tb_rsa_cpu`, `tb_dsd8_secure_top`; M21 |
| The debugger is dead in SECURE mode | debug ports read 0x00, writes ignored, error 5 | `tb_rsa_enclave`; M30 |
| The mode cannot change without a reset, and reset clears every key | strap latched while reset is held | M34 |
| No demo private key ever enters the engine in DEBUG mode | self-test uses keys T1, T2; DEBUG session writes a debug-only value | `tb_rsa_debug` D12 |
| After the public keys, nothing crosses the mailbox in plaintext | programs encrypt every word for the receiver | `tb_dsd8_secure_top` checks every word; M28 |
| No data is sent unless both keys are right | key-consistency check + verdict | `tb_dsd8_secure_top`; exhaustive key search; M26 |
| Encryption for the peer really uses the peer's key | separate PN / PE registers | `tb_rsa_enclave`; M27 |

**What we found and fixed in the final review (bug #18).** The self-test table in `rsa_enclave.v` originally reused the two demo key pairs, private exponents included, and the DEBUG-mode session loaded A's real private key to test read-back. The debugger is allowed to look at the engine's registers, so a breakpoint at the start of each self-test vector plus the register view (REG_SEL 5, the exponent) showed `A571` and `662B`: anyone could read both real private keys by booting the board in DEBUG mode. The hardware rule we were proud of, "a key loaded in SECURE mode is never visible in DEBUG mode", was true, but the same secret was sitting in the self-test ROM. The fix moves the self-test to the dedicated test keys T1 and T2 and makes the DEBUG session write a debug-only value (0x5A3C). A new testbench check, D12, sets a breakpoint at every self-test vector and fails if the exponent register ever holds a demo private key: it fails on the old RTL and passes on the new one. The lesson is the one in §16: a security property has to be checked on every path into the secret, not just on the obvious port.

**What does not hold, by design or not yet**

- **Not authentication.** As §8.3 explains, A trusts B's verdict and the challenge sequence is predictable, so the check detects misconfiguration, not an attacker.
- **Public keys are not authenticated.** A man-in-the-middle on the mailbox could substitute them; the peer key is deliberately not locked so that the programs can load it.
- **Timing leaks the weight of the private key.** A decryption takes 16 + 16 × (16 + popcount(D)) + 2 cycles, and the CPU can measure its own stall. Over A's switch byte the decryption time ranges from 338 to 466 cycles and reveals the number of 1-bits in that byte (70 of the 256 values share the correct byte's weight). This is also why the speed-up in §15 (stop when the exponent register reaches 0) must only ever be applied to the public exponent; the private exponent needs a constant-time schedule such as always multiplying or a Montgomery ladder.
- **Textbook RSA.** No padding, so it is deterministic (the same word always gives the same ciphertext) and malleable.
- **Small secret.** Only 8 bits of A's and 7 bits of B's private exponent are set on the board; the rest is in the program image. `check_enclave_keys.py` searches exactly this space.
- **Message size.** A data word must be smaller than the receiver's modulus, so B can receive only values below 0xD987; the engine flags anything larger as error 2.
- **Timing of the enclave itself has not been signed off** (§8.4).

Further detail: [`doc/security_enclave.md`](doc/security_enclave.md), [`doc/rsa_wave_guide.md`](doc/rsa_wave_guide.md).

---

## 9. Synthesis, FPGA and RTL-to-GDSII

### 9.1 Complete CPU schematic and module sheets

Start with the [full CPU schematic in Figure 6](#61-core-datapath). Each sheet
below is an independent Yosys export of that module, not a crop. The bus widths
and ports come from the RTL; the colored and uncolored connection lists match.

| Yosys sheet | What to follow |
|---|---|
| [Program counter](doc/img/yosys-review/prog-counter-connected.svg) | `pc_en` enables the update; `pc_load` selects branch target or increment. |
| [Instruction decoder](doc/img/yosys-review/instr-decoder-connected.svg) | `instr[15:12]` becomes the opcode; the other fields are direct bit slices. |
| [Register file](doc/img/yosys-review/register-file-connected.svg) | Two asynchronous read paths and a clocked write path. |
| [ALU](doc/img/yosys-review/alu-connected.svg) | Shared arithmetic for ADD/SUB/CMP, result selection and flag outputs. |
| [Flags register](doc/img/yosys-review/flags-reg-connected.svg) | Four stored flags, updated when `flags_we` is high. |
| [Data memory](doc/img/yosys-review/data-memory-connected.svg) | Logical 256 × 8 RAM with asynchronous read and synchronous write. |
| [Control unit](doc/img/yosys-review/control-unit-connected.svg) | State feedback and outputs, including the `io_ready`-gated I/O commit. |

[Regenerate the native sheets](scripts/report_architecture.py) ·
[Topology validation](doc/synthesis-evidence/architecture-check.json) ·
[FPGA wrapper reference](doc/img/yosys-review/dsd8-top-connected.svg)

### 9.2 The complete IC flow

![DSD-8 flow from RTL to Sky130 GDSII, with functional verification alongside it](doc/img/flow/asic-flow.svg)

**Read top to bottom.** Yosys and ABC produce a standard-cell netlist. OpenROAD
places and connects those cells; it builds the clock tree before routing.
KLayout combines the routed DEF and cell layouts into GDSII. The green branch
is independent: Icarus replays the RTL and the generic Yosys netlist at zero
delay, and GTKWave displays those signals. The fresh Sky130 timing reports use
placement-estimated parasitics, not route extraction or sign-off.
[Flow script](asic/run_asic.sh) · [Diagram source](doc/diagram-src/asic-flow.dot)

This is the project’s open-source **ASIC tool flow**, not an instruction pipeline
inside the CPU. The separate Artix-7 run maps to FPGA primitives and does not
produce an ASIC layout.

### 9.3 Yosys: what changes at each step

| Stage | Operation | Evidence |
|---|---|---|
| Read and elaborate | `read_verilog`; `hierarchy -check` | [Complete CPU schematic and module sheets](#91-complete-cpu-schematic-and-module-sheets) |
| Lower and optimize processes | `proc; opt` | [Word-level PC schematic](doc/img/yosys-review/pc-rtl.svg) |
| Collect storage | `memory_dff; memory_collect` | [Logical RAM schematic](doc/img/yosys-review/data-memory-rtl.svg) |
| Map to a target | Generic gates (`synth`), Artix-7 primitives (`synth_xilinx`), or Sky130 standard cells (Yosys + ABC and a Liberty library) | [Versioned FPGA reports](doc/synthesis-evidence/README.md) · [Archived Sky130 synthesis report](doc/yosys_asic/synth_stat.txt) |
| Check and export | `check -assert`, `stat`, and a netlist export | Structural checks and cell counts, not post-route timing |

**Sky130 core mapping in this rerun:** Yosys + ABC produced 6,655 standard
cells before placement, including 2,130 `dfxtp_2` flip-flops. Unlike the FPGA
example, this flow does not map the data memory to a dedicated SRAM macro.
Yosys uses the cell library’s function, area and delay information to choose
standard cells; OpenROAD later decides where those cells and wires go.

### 9.4 Smaller views: program counter, ALU and control

![Yosys PC schematic with an adder, a branch mux, and an enabled register](doc/img/yosys-review/pc-rtl.svg)

**What to look at:** The adder produces `PC + 1`. The mux selects it or
`branch_addr`; the register updates on the rising edge when `pc_en = 1`.

![GTKWave comparison of the RTL and generic synthesized program counters](doc/img/yosys-review/pc-rtl-vs-synth.png)

**Read the markers:** Both outputs go from 004 to 005, load 00A on a branch,
hold 00A while disabled, then return to 000 on reset. All six directed checks
matched their expected values. This is functional simulation of the **generic
Yosys netlist**, with no annotated delays; it does not measure ASIC timing.

The [ALU schematic](doc/img/yosys-review/alu-rtl.svg) shows combinational
arithmetic, select muxes and flag outputs. The [control-unit schematic](doc/img/yosys-review/control-rtl.svg)
shows how the stored state and inputs produce control enables. Start with the
small PC example above; the two full schematics are references, not overview figures.

### 9.5 Same memory, different target

![Yosys schematic of one distributed RAM bit slice after Artix-7 mapping](doc/img/yosys-review/data-memory-bit0.svg)

**What to look at:** `A` picks one of 256 entries, `D` is one input bit,
`WCLK` and `WE` control writes, and `O` is the combinational read. Generic
synthesis uses 2,048 enabled bit registers and 2,040 muxes for the 256 × 8
array. Artix-7 uses eight `RAM256X1S` bit slices. This is an FPGA side
comparison, not an ASIC memory macro.

![GTKWave reproduction of ST followed by LD](doc/img/rtl-examples/st_ld.png)

**Read the markers:** ST writes 5A at address 10 when `mem_we` is high.
The following LD selects RAM data and commits 5A to R4. This is RTL
simulation, separate from the PC netlist check above.

**Versioned result:** Yosys 0.52, `dsd8_top`, T36 ROM: 298 LUT primitives,
236 flip-flops, 34 CARRY4, and eight distributed RAM primitives. The estimated
229 logic cells are a separate count. The older 238 LUT figure is archived,
not a result of this rerun. [Raw stats and rebuild commands](doc/synthesis-evidence/README.md)

### 9.6 Functional simulation after Yosys synthesis

Yosys 0.52 synthesized and flattened the full base CPU into a generic gate
netlist. Icarus Verilog ran the original RTL and the gate netlist against the
same programs, ROM and I/O models. Both matched the reference retirement
trace line for line on **42/42 conformance programs** (including two supplied
examples) and **17/17 extra programs**. The testbench and peripheral model
were not synthesized.

![Actual GTKWave trace of the synthesized CPU handling slow echo](doc/img/yosys-review/cpu-postsynth-t34.png)

**Follow T34.** The OUT to port `0x40` waits for ready and writes `0x25`
at the 595 ns edge. IN reads back `0x25` and retires at 655 ns. The two
yellow markers show the commit edges. This is zero-delay simulation of a
generic netlist, not a timing or post-route Sky130 simulation.
[Run the comparison](scripts/report_cpu_synth_sim.py) ·
[Per-program results](doc/synthesis-evidence/cpu-postsynth-results.txt).

### 9.7 Sky130 physical implementation and GDS

![Complete routed CPU die rendered from Sky130 GDS in KLayout](doc/img/sky130-review/04-routed-die.png)

**Complete routed die, 501.975 × 501.975 µm.** Blue M2 (69/20) and
green M3 (70/20) show wiring through the core. The upper-metal power
straps are gold M4 (71/20) and copper M5 (72/20). Lower layers are hidden
for readability. This is a core layout, not a packaged chip.

![The real io_wr route highlighted over the neighboring Sky130 GDS geometry](doc/img/sky130-review/05-io-wr-trace.png)

**Follow one real route: `io_wr`.** The amber M1 jog comes from
`output54/X` through local interconnect. At its right end, a via joins the
blue M2 line, which reaches the south-edge output port. The muted shapes are
surrounding layout. The net comes from OpenROAD DEF; its five selected wire
and via layers were checked against GDS mask geometry.

**Review status.** OpenROAD reported zero detailed-routing violations.
This is not independent foundry DRC, LVS, or extracted timing sign-off.
[Rendering script](asic/render_routed_review.py) ·
[Layer/geometry evidence](doc/synthesis-evidence/gds-review.json) ·
[Versions and rebuild command](doc/synthesis-evidence/sky130-rerun.md).
Earlier views: [placed cells](doc/img/sky130-review/01-placement.png),
[power grid](doc/img/sky130-review/02-power-grid.png),
and [routing window](doc/img/sky130-review/03-routing-detail.png).

**Archive kept separately.** The earlier [layout and timing walkthrough](doc/yosys_asic_guide.md)
and [raw project figures](doc/yosys_asic/) remain intact. The old routed-netlist
functional replay matched 42 of 59 programs and found the memory-initialization
gap discussed in that walkthrough. That replay result is historical, not a
verification claim about this new layout.

---

## 10. Process of development

```mermaid
flowchart TD
    A[Specification] --> B[M1: microarchitecture,<br/>control table, CI]
    B --> C[M2–M3: each module<br/>with its own testbench]
    C --> D[M3: integration,<br/>bring-up T05 → T01 → T23]
    D --> E[M4–M5: conformance<br/>against the golden model]
    E --> F[M5: random programs,<br/>mutation testing]
    F --> G[M6: board top,<br/>demonstration, reports]
    G --> H[Extension: RSA enclave,<br/>secure channel, debugger]
    H --> I[Yosys, FPGA,<br/>RTL → GDSII]
```

We brought the processor up one datapath path at a time, following the order suggested in the toolchain guide:

1. **T05**, NOP only: fetch, PC and the trace.
2. **T01**, LDI: register write-back.
3. **T23**, JMP: the branch path.
4. ALU tests T15–T22.
5. Memory tests T09–T14.
6. Branch tests T24–T30.
7. I/O tests T31–T35.
8. Whole programs T36–T40.

Each step adds exactly one new path, so when something fails, the first wrong trace line points at the newest piece of logic. Our debugging method never changed: the runner diffs the ten-field retire trace (`seq pc ir rf_we rf_addr rf_data mem_we mem_addr mem_data ZNCV`) against `tools/dsd8sim.py` and prints the first line and field that differ; we open the waveform at that instruction's commit cycle and nowhere else.

| Milestone | Modules and work | Owner | Testbench result at merge |
|---|---|---|---|
| M1 | control-signal table for all 16 opcodes in every state; repository, CI, stubs | A·B·C | CI green on stubs |
| M2 | `instr_decoder` (exhaustive 65 536-word check), `register_file`, `alu` (96 000 random pairs) | A, B | decoder, register file and ALU testbenches pass |
| M3 | `prog_counter`, `flags_reg`, `data_memory`, `control_unit`, `io_bus`; `dsd8_cpu` glue | A, B, C | T05, T01, T23 pass |
| M4 | a testbench for every module; system protocol testbench; board top | A·B·C | T01–T30 pass |
| M5 | extra directed and seeded random programs, mutation analysis | B | 40 / 40 and 17 / 17 |
| M6 | board demonstration, design report, defence preparation | A·B·C | `tb_dsd8_top`: LEDs = 0x5B |
| Extension | `rsa_modexp` → `rsa_enclave` → `cpu_mailbox` → `dsd8_secure_top` → debugger | B, A, C, A | 7 more testbenches, 15 more mutations |

<p align="center">
  <img src="doc/img/integration.png" width="85%" alt="Gradual integration">
</p>

**Figure 45 · Gradual integration, measured.** Tests passing after each member's push, obtained by replaying the push order on a fresh copy of the starter repository. After push A1, which brings the PC, the decoder and the `dsd8_cpu` integration, the unit testbenches jump from 7 to 11 and the conformance programs from 0 to 18: the core can run whole programs for the first time.

---

## 11. Reported bugs and resolutions

We logged **18 bugs** costing **176 minutes** in total, measured from first symptom to verified fix. Each entry in [`doc/bug_log.md`](doc/bug_log.md) was committed together with its fix, so `git show <commit>` shows the change. Bug #18 was found in the final security review of the extension and is described in full in §8.10.

| Found by | Count | Bugs |
|---|---|---|
| inspection | 6 | #3, 7, 9, 11, 13, 16 |
| review or analysis (including mutation and security analysis) | 6 | #10, 12, 14, 15, 17, 18 |
| unit test | 4 | #1, 2, 5, 6 |
| conformance diff | 2 | #4, 8 |

### The six that taught us the most

**#4 · An empty trace at first bring-up** (`run_conformance.py`, conformance diff, 15 min, `822adbe`). T05 produced `gold = 9, dut = 0` lines and vvp complained that it could not open `program.hex`. The cause: `iverilog -P` only overrides parameters of root modules, so our hierarchical `-Ptb_dsd8.imem.IMAGE=...` was silently ignored. The runner now copies each image to `<test>.run/program.hex` and runs vvp there; the harness and the RTL were left untouched. Because T05 tests nothing except fetch, the fault could only have been in the runner, which is exactly why we started bring-up with it.

**#6 · The board never left reset** (`dsd8_top.v`, unit test, 10 min, `edb8d07`). LEDs, `halted` and the display were all X after the program. The clock divider was being held in reset, so the reset synchroniser in the core clock domain never received a clock edge to clock in a 0. The divider now runs freely and the synchroniser flops have initial values.

**#8 · Every test failed on one Windows laptop** (runner, `dsd8_top.v`, `tb_alu_random.v`, conformance diff, 25 min, `b56044e`). Every run reported `invalid option -- P` and `only 1 dimensional arrays`. The laptop had Icarus 0.9.7 from 2013. We removed `-P`, replaced a parameter part-select with a wire slice, flattened the coverage arrays and made the batch file warn on any 0.9.x version.

**#14 · Weak RSA challenges** (protocol design, review, 15 min, `e6471b7`). An exhaustive search over all 256 × 128 wrong-key pairs showed that challenges 0x4A18 and 0x4A2B were accepted by two wrong key pairs: with two wrong keys, the composed mapping can return the challenge by coincidence. Those challenges were dropped. The eight we use are proven to admit no false pass, and the script stays in the repository as evidence.

**#16 · A program that was silently too large** (`enclave_client.asm`, inspection, 8 min, `c478f00`). The client program assembled to 515 words without any warning; the instruction memory holds 512. We shortened it to 501 words, and `run_unit_tests.py` now refuses any program over 512 words.

**#18 · The debugger could read the real private keys** (`rsa_enclave.v`, `gen_debug_session.py`, security review, 25 min). The self-test's known-answer table reused both demo key pairs, private exponents included, and the debugger may display the engine's exponent register. A breakpoint at the start of each self-test vector therefore showed `A571` and `662B` to anyone who booted in DEBUG mode. The self-test now uses two dedicated test keys, the DEBUG session loads a debug-only value, and testbench check D12 makes the leak impossible to reintroduce silently. The lesson: a secret must be traced through every structure that can hold it, including the ones built for testing.

### Full log

| # | Module | Found by | Cost | Commit |
|---|---|---|---|---|
| 1 | `tb_alu_example.v` (supplied) | unit test | 3 min | dcf09f9 |
| 2 | `tb_alu_random.v` | unit test | 4 min | dcf09f9 |
| 3 | `scripts/lint.sh` | inspection | 6 min | 822adbe |
| 4 | `scripts/run_conformance.py` | conformance diff | 15 min | 822adbe |
| 5 | `tb_dsd8_cpu.v` | unit test | 5 min | edb8d07 |
| 6 | `rtl/dsd8_top.v` | unit test | 10 min | edb8d07 |
| 7 | `tb/*.v` | inspection | 2 min | edb8d07 |
| 8 | runner, `dsd8_top.v`, `tb_alu_random.v` | conformance diff | 25 min | b56044e |
| 9 | `rtl/mailbox.v` | inspection (lint) | 4 min | 59e2a9e |
| 10 | `enclave_client.asm` | review | 20 min | 59e2a9e |
| 11 | `tb_dsd8_secure_top.v` | inspection | 3 min | 59e2a9e |
| 12 | `tb_dsd8_secure_top.v` | review (mutation) | 10 min | 59e2a9e |
| 13 | `scripts/run_unit_tests.py` | inspection | 5 min | 59e2a9e |
| 14 | `tests/secure` (protocol) | review | 15 min | e6471b7 |
| 15 | `tb_dsd8_secure_top.v` | review (mutation) | 10 min | e6471b7 |
| 16 | `enclave_client.asm` | inspection | 8 min | c478f00 |
| 17 | `tb_rsa_debug.v` | review (mutation) | 6 min | c478f00 |
| 18 | `rtl/rsa_enclave.v`, `scripts/gen_debug_session.py` | review (security) | 25 min | to be committed with this README |

---

## 12. Testbench design strategy

Verification is organised in layers and was climbed from the bottom. By the time a program fails at a higher layer, the layers underneath already pass, so the fault is almost always in whatever was added last.

| Layer | What | Where | How it decides pass or fail |
|---|---|---|---|
| 1 · unit | one self-checking testbench per module | `tb/tb_<module>.v` | prints PASS / FAIL; expected values from an independent reference |
| 1 · random | constrained-random ALU: 12 000 pairs per operation; each operand is a corner value with probability 3/8 | `tb/tb_alu_random.v` | integer-arithmetic reference plus flag and corner coverage bins |
| 1 · exhaustive | all 65 536 instruction words through the decoder | `tb/tb_instr_decoder.v` | reference uses division and modulo, not bit slices, so it cannot share the RTL's mistake |
| 2 · system protocol | cycle-level invariants on the integrated CPU | `tb/tb_dsd8_cpu.v` | retire exactly once; PC never moves without retire; bus stable and nothing committed while stalled; no X anywhere |
| 3 · conformance | 40 single-behaviour programs and 2 specification samples | `tests/conformance` | ten-field retire trace diffed against the golden simulator |
| 4 · corner and random programs | 7 directed corner programs, 10 seeded random 300-instruction programs | `tests/extra` | the same trace diff |
| meta · mutation | 35 classic bugs injected one at a time | `scripts/mutation_check.py` | the suite is only trusted if some test fails for every injected bug |

### The 19 unit testbenches

Every testbench prints `TESTBENCH: PASS` or `FAIL (n errors)`, and `make test` (or `run_icarus_tests.bat`) runs all of them. Expected values never come from the RTL: they are literal tables, a different arithmetic, or Python.

| Testbench | Module | What it checks | Result |
|---|---|---|---|
| `tb_prog_counter` | prog_counter | reset beats the enables, hold, increment, 0x1FF → 0x000 wrap, load, `pc_load` ignored without `pc_en`; 5 000 random cycles against a reference model | PASS |
| `tb_instr_memory` | instr_memory | all 512 words of an independently generated image, in order and at random | PASS |
| `tb_instr_decoder` | instr_decoder | the 11 worked encodings, then all 65 536 words against a division-and-modulo reference | PASS |
| `tb_register_file` | register_file | reset (also mid-run), every register on both ports, `we` = 0, R14 old value in the write cycle, 2 000 random cycles against a shadow copy | PASS |
| `tb_alu_example` | alu | directed vectors for every operation and the ADD/SUB corners (supplied file, one Verilog-2005 fix, bug #1) | PASS |
| `tb_alu_random` | alu | 96 000 constrained-random pairs, integer reference, corner and flag coverage (table below) | PASS |
| `tb_flags_reg` | flags_reg | reset beats a write, hold, bit order Z = 3 … V = 0, 3 000 random cycles | PASS |
| `tb_data_memory` | data_memory | all 256 bytes read 0x00 (never X) before any write, `we` = 0, old value in the write cycle, 4 000 random accesses against a shadow copy | PASS |
| `tb_control_unit` | control_unit | every opcode cycle by cycle against a literal copy of the control table; Bcc with 8 conditions × 16 flag values; IN/OUT with 0–9 stall cycles; reset mid-instruction; HLT retires once, then 20 cycles of nothing | PASS |
| `tb_io_bus` | io_bus | no ready without a request on all 256 ports, switches and buttons, LED and 7-segment latches, unmapped ports, forwarding with 0–7 wait cycles | PASS |
| `tb_dsd8_cpu` | dsd8_cpu | T34 with 369 stall cycles: no retire in reset or after HLT, PC moves only after a retire, bus stable and nothing committed while stalled, no X, zero-forcing, CPI = 3 + stalls, final register file equals the golden state | PASS |
| `tb_dsd8_top` | dsd8_top | the board build: multiply gives LEDs 0x5B and `halted`; bubble sort gives LEDs 0x01 and "9" on digit 0; the debouncer rejects a 2-cycle glitch and passes a held press | PASS |
| `tb_rsa_modexp` | rsa_modexp | 400 vectors against Python `pow()`, inputs captured at `start`, latency ≤ 530 cycles | PASS |
| `tb_rsa_enclave` | rsa_enclave | SECURE mode: debugger locked, write-only D, encrypt, decrypt, ENCRYPT_PEER, errors, RES stall, LOCK, reset | PASS |
| `tb_rsa_debug` | rsa_enclave | DEBUG mode: every debugger feature (D1–D11) and D12, no demo private key ever visible | PASS |
| `tb_cpu_mailbox` | cpu_mailbox | both directions, status, delivered once, overflow, simultaneous traffic, reset | PASS |
| `tb_rsa_cpu` | system | one DSD-8 running a 9-check enclave self-test program | PASS |
| `tb_dsd8_secure_top` | system | the two-processor demo: wrong keys keep the channel closed with no data sent; correct keys exchange data only as ciphertext | PASS |
| `tb_dsd8_secure_debug` | system | both processors boot in DEBUG mode and pass all 8 on-chip debug checks | PASS |
| **Total** | | | **19 / 19** |

### ALU coverage evidence (R24, R25)

`tb_alu_random`, seed 20261029, 96 000 pairs (12 000 per operation), 0 mismatches. The corner table counts how often each corner value appeared as operand *a* / operand *b*; the last column counts how many of the 25 corner × corner combinations occurred. This testbench was written by member B at milestone M2 (Git tag `m2`, commit dcf09f9); it is not part of the starter repository.

| Op | 0x00 | 0x01 | 0x7F | 0x80 | 0xFF | Corner pairs |
|---|---|---|---|---|---|---|
| ADD | 925 / 887 | 980 / 944 | 894 / 927 | 962 / 893 | 912 / 901 | 25 / 25 |
| SUB | 948 / 963 | 951 / 934 | 948 / 916 | 956 / 939 | 894 / 922 | 25 / 25 |
| AND | 922 / 948 | 934 / 924 | 931 / 924 | 929 / 937 | 886 / 936 | 25 / 25 |
| OR | 892 / 888 | 903 / 920 | 937 / 879 | 907 / 898 | 895 / 940 | 25 / 25 |
| XOR | 953 / 1 012 | 893 / 914 | 881 / 894 | 941 / 918 | 948 / 951 | 25 / 25 |
| SHL | 951 / 925 | 941 / 967 | 944 / 908 | 932 / 910 | 931 / 991 | 25 / 25 |
| SHR | 857 / 945 | 901 / 919 | 978 / 928 | 916 / 935 | 908 / 898 | 25 / 25 |
| CMP | 941 / 918 | 954 / 941 | 916 / 914 | 917 / 934 | 905 / 906 | 25 / 25 |

The same run also counts how often each flag was seen as 1 and as 0 for each operation. Every flag that can be 1 for an operation was seen both ways; the flags that are architecturally 0 (C and V for the logic operations, V for the shifts, N for SHR) were never seen as 1, which is itself a check. The full output is in [`doc/verification_report.md`](doc/verification_report.md) §3.

Two principles mattered more than any single test:

1. **Never compute the expected value the way the RTL computes it.** The ALU reference uses signed integer arithmetic instead of an adder; the decoder reference uses division instead of slicing. A reference written the same way as the design shares its misunderstandings.
2. **Test the tests.** Mutation analysis told us which layer catches which kind of fault:

| Injected bug | Unit testbenches | Conformance | Extra + random |
|---|---|---|---|
| M01 `rf_we` asserted for CMP | caught | caught | caught |
| M06 trace flags one instruction late | **missed** | caught | caught |
| M08 `io_ready` ignored by the state machine | caught | **missed** | **missed** |
| M14 unmapped ports read the switches | caught | **missed** | **missed** |
| M15 PC advances past HLT | caught | **missed** | **missed** |
| M21 private key byte readable | caught | – | – |
| M34 mode strap not latched at reset | caught | – | – |

Conformance alone misses M08, M14 and M15, and the unit testbenches alone miss M06. Only together do they catch all 35 ([`doc/mutation_results.md`](doc/mutation_results.md)).

---

## 13. Performance on our testbenches

| Test set | Result |
|---|---|
| Unit testbenches (one per module, plus system, board and enclave) | **19 / 19 pass** |
| Extra directed (X01–X07) + 10 seeded random programs | **17 / 17 pass** |
| Mutations caught | **35 / 35** |
| Decoder words checked exhaustively | 65 536 |
| Random ALU operand pairs | 96 000, 0 mismatches |

RTL simulation cycle counts, also matched by the cycle model in the recorded benchmark. Projected time is cycles divided by 25 MHz; it is not a physical-board measurement.

| Program | Instructions | Cycles | CPI | I/O instructions | Wait cycles | Projected time at 25 MHz (cycles ÷ clock) |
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

The identity **cycles = 3 × instructions + wait cycles** holds exactly for every one of the 59 programs, which is itself a check that no instruction ever takes a stray extra cycle.

On the board, T36 shows `0101 1011` = 0x5B = 91 = 13 × 7 on the LEDs, T37 shows 6, T38 shows 1 on the LEDs and 9 on the display, and T39 shows FE and 00 ([`doc/demo_guide.md`](doc/demo_guide.md)).

---

## 14. Performance on testbenches written by others

The course harness and golden simulator are external checks. The 40 local T01–T40 programs were written by the team from the specification descriptions; they are not the unpublished instructor suite. The supplied ALU example needed a Verilog-2005 testbench-only compatibility fix, as noted below.

| Check | Author | What it does | Result |
|---|---|---|---|
| `tb/tb_dsd8.v` grading harness | course staff | instantiates our `dsd8_cpu`, `instr_memory` and `io_bus` by their frozen port names and writes the ten-field trace | compiles unchanged and drives all 42 + 17 programs |
| `tools/dsd8sim.py` golden simulator | course staff | defines the expected trace of every program | **42 / 42 and 17 / 17 traces identical** |
| Specification Appendix B samples (`sample01_multiply`, `sample02_popcount`) | course staff | worked examples with their expected traces | both identical |
| `tb/tb_alu_example.v` | course staff | directed ALU vectors | pass, after fixing a Verilog-2005 error in the supplied file (bug #1); our RTL was not changed |
| `sim/peripherals.v` | course staff | UART, timer and SLOW_ECHO with a deterministic varying delay | used by every I/O test; 369 stall cycles handled in T34 |
| GitHub CI workflow from the kick-off | course staff | lint, unit tests and conformance on every push | green after every step of the push order |
| Official instructor T01–T40 suite | course staff | to be released for grading | **pending.** Our T01–T40 were written from the §8.4 descriptions under the same names, so the official files drop straight in |
| Partner-team design review | partner team | checklist in [`doc/design_review.md`](doc/design_review.md) | **pending.** Our own review is recorded |

While validating against the golden model we also found an inconsistency in the **specification** itself: §8.2 shows `140D` for `LDI R1, 13`, but the correct encoding, which Appendix B.1 also uses, is `120D`.

---

## 15. CPI, bottlenecks and improvements

The design's CPI is 3 plus I/O waits. Across the 59 recorded RTL runs, the instruction-weighted CPI is **30,911 ÷ 10,114 = 3.056**. Assuming 25 MHz, that projects to **8.18 MIPS** for this workload mix. Neither number is a direct throughput measurement on the FPGA.

### Where the time goes

1. **Two of every three cycles do no architectural work.** FETCH and EXECUTE exist only to let combinational values settle; state changes only at the commit. That is the price of decision D1, and we paid it knowingly for a trace that is aligned by construction.
2. **The clock is divided, not timed.** The board runs the core at 100 MHz ÷ 4. Static timing on the ASIC netlist puts the critical path at 13.46 ns, so roughly **74 MHz** is possible: about three times more from the clock alone.
3. **I/O waits.** In T34, 369 of 1 092 cycles (34 %) are spent waiting for SLOW_ECHO.
4. **In the secure channel, the enclave dominates.** Processor A spends almost half its cycles stalled on RES reads. The engine always walks all 16 exponent bits, so for E = 3, 238 of 306 cycles cannot change the result.
5. **The ISA costs instructions.** There is no add-immediate, so every loop keeps a constant 1 in a register; MOV is really OR and overwrites the flags; there is no signed branch; and there is no subroutine call, so T29 inlines the same block eight times.

### What faster designs would buy (estimated from each program's measured instruction mix, not built)

- **2-cycle FSM:** FETCH overlapped with the previous commit, CPI 2.
- **3-stage pipeline:** forwarding, branches resolved in EX with a 2-cycle flush, 2 cycles of fill.

| Program | Now (measured) | 2-cycle FSM | 3-stage pipeline | Pipeline speed-up |
|---|---|---|---|---|
| T36_multiply | 153 | 102 | 69 | 2.22× |
| T37_popcount | 132 | 88 | 64 | 2.06× |
| T38_bubble_sort | 1 554 | 1 036 | 664 | 2.34× |
| T39_max_min | 363 | 242 | 167 | 2.17× |
| T30_loop_256 | 3 882 | 2 588 | 2 310 | 1.68× |
| T34_slow_echo_handshake | 1 092 | 851 | 742 | 1.47× |
| **all 59 programs** | **30 911** | **20 797** | **15 451** | **2.00×** |

<p align="center">
  <img src="doc/img/perf_estimates.png" width="85%" alt="Performance estimates">
</p>

**Figure 46 · Cycles per program: the measured design against the two estimates.** Shorter is faster. For T36: 153 cycles now (3 × 51), 102 with a 2-cycle FSM (2 × 51), and 69 with the pipeline (51 instructions + 2 fill + 2 × 8 taken branches).

### What we would change next

1. **Merge FETCH into the previous commit** with a registered IR and a PC that advances at commit: CPI 3 → 2, about a third fewer cycles.
2. **A three-stage pipeline:** about 2× on our programs, at the cost of hazard logic and a much harder retire interface.
3. **Real timing closure:** replace the ÷4 divider with an MMCM and proper timing constraints.
4. **ADDI** in the unused encoding `0001 ddd 1 iiiiiiii` (bit 8 of an LDI word is always 0), which removes the constant registers and shortens every loop.
5. **A faster RSA engine, without making it leak more:** for the public exponent only, stop when the exponent register reaches 0 (about 4.5× faster for E = 3); for the private exponent, the opposite, a constant-time schedule, because the decryption time already reveals the number of 1-bits in D (§8.10). Radix-4 or Montgomery multiplication would halve every multiplication in both cases, and an interrupt would replace the mailbox polling loops.
6. **ASIC memory:** an SRAM macro instead of 2 048 flip-flops, with a reset-driven clear (§9).

---

## 16. Key takeaways, challenges and personal reflections

### How we now understand the development cycle

Specification → microarchitecture and control table on paper → each module with its own testbench → integration in a fixed bring-up order → system-level verification against a golden model → measuring the verification itself → board demonstration → extension → synthesis and physical implementation. Every stage produced something the next stage could be checked against, and every bug was cheapest at the lowest layer that could see it.

### Challenges

| Challenge | What happened | How we got past it |
|---|---|---|
| Frozen interfaces | `control_unit` has no `io_dir` input, so it cannot tell IN from OUT | request both directions and qualify them in the `dsd8_cpu` glue (D5) |
| Trace one instruction late | `flags_reg` updates at the same edge the trace samples, so the trace showed the previous flags | flags bypass in the retire glue (D4); mutation M06 proves the conformance diff notices if it breaks |
| Tool versions | Icarus 0.9.7 on Windows rejected valid Verilog-2005 | portable code, a version check, one standard Icarus version (bug #8) |
| Testbenches passing for the wrong reason | mutants M26 and M35 survived because the scenarios never exercised the checked condition | added scenarios that make the mutant behave differently (bugs #12, #15, #17) |
| Weak cryptographic challenges | some challenges were accepted by wrong keys | exhaustive search over every wrong key before writing the programs (bugs #10, #14) |
| Program too large | the client program grew to 515 words with no warning | shortened it and added a 512-word guard (bug #16) |
| FPGA versus ASIC | memory initialisation only exists in simulation and on the FPGA | found by gate-level simulation of the routed netlist (§9) |
| A fair team split | the first split gave one member most of the files | rebalanced to 48 / 48 / 49 by subject and replayed the push order to prove CI stays green |

### Lessons

1. **Decide the microarchitecture on paper first.** The control table for all 16 opcodes existed before any RTL, and the control unit never had a functional bug.
2. **Bring up one path at a time.** Starting with a NOP-only program meant the empty-trace failure (bug #4) could only be in the runner, not in the ALU.
3. **The first differing trace line is the whole debugging method.** Name the field that differs, then open the waveform at that instruction's commit cycle only.
4. **Test the tests.** The 35 injected bugs showed exactly which suite catches what; three of them would have shipped if we had trusted conformance alone.
5. **Use independent references.** A reference model that computes the answer the same way as the RTL will agree with it when both are wrong.
6. **Write it down the same day.** Most bugs took under ten minutes. The expensive ones (#8 at 25 minutes, #10 at 20) were environment and analysis problems, not RTL typos.
7. **Security needs proof, not intuition.** A challenge-response that looked obviously correct accepted wrong keys until we searched every key, and a debugger we had carefully locked out of the key registers could still read the keys through the self-test table (bug #18). Every path to a secret has to be checked, including the ones built for testing.
8. **Simulation is not silicon.** An `initial` block is correct in simulation and on an FPGA and meaningless on a chip; gate-level simulation is how you find out.
9. **What we took from the literature:** interleaved modular multiplication from Blakley; square-and-multiply from the *Handbook of Applied Cryptography*, ch. 14; multi-cycle versus pipelined trade-offs from Harris & Harris and Patterson & Hennessy; mutation testing from Jia & Harman; non-blocking assignment rules from Cummings.

### Personal reflections

**Abdul Qadeer (A).** The part of this project I keep thinking about is the glue in `dsd8_cpu`. On paper the modules were finished, and yet the trace showed the flags one instruction late until I understood that `flags_reg` and the trace are sampled at the same edge; four lines of bypass fixed it, and an afternoon of reading waveforms found them. The enclave taught me something less comfortable. I was sure the private key was safe because its port reads 0x00 and the debugger is locked out in SECURE mode, and both of those things are true. But in the final review we found that the self-test table I had written held both real private keys, and the debugger I had also written could display them. I now think about a secret as something to trace through every register and ROM it can reach, not as a port to protect. If I did this again I would write that check (D12) before the debugger, not after it.

**Hitesh Kumar (B).** My modules were the arithmetic ones, so my main job was making sure they could not be wrong in a way we would not notice. Writing the ALU reference in integer arithmetic instead of copying the 9-bit adder felt like extra work at the time; it is the reason I trust the 96 000 random pairs. Mutation testing changed how I see test results: M06 (flags one instruction late) survived every unit testbench I wrote, and only the conformance trace caught it, which showed me that "all tests pass" says as much about the tests as about the design. On the RSA engine the most satisfying moment was checking the latency formula 16 + 16 × (16 + popcount(e)) + 2 against 10 000 random operations and seeing zero mismatches. The least comfortable was realising that the same formula is a timing leak when the exponent is private.

**Afzal Khan (C).** I owned the control unit, and the decision that saved me most time was writing the control-signal table for all sixteen opcodes before writing any Verilog; the control unit never had a functional bug, only six lint warnings. The board was humbler. The first time the board top ran in simulation everything was X, because I had put the clock divider in reset and the core never saw a clock edge to leave it (bug #6). Building the CI and the merge order taught me that a team repository is also a design: replaying C0 → B1 → C1 → A1 → B2 → C2 → A2 and seeing CI stay green after each push was the proof that our split of the work actually fitted together. The gate-level result on data memory was the lesson I will remember from the ASIC flow: my `initial` block worked in every simulation and on the FPGA, and it does not exist in silicon.

---

## 17. Known limitations and open items

We would rather list these ourselves than have them found.

| Item | Status | What it means | What would close it |
|---|---|---|---|
| R16, data memory cleared on reset | partly met | cleared once at power-up by an `initial` block; a later reset does not clear it, because the frozen `data_memory` has no reset port | a reset-driven or boot-time clear (needs the interface changed or a clearing state in the CPU) |
| Gate-level simulation of the routed ASIC netlist | 42 / 59 | the 17 failing programs read data memory before writing it; in silicon those 2 048 flip-flops start as X | the same fix as R16, or an SRAM macro with a clear |
| CPI | 3.056 | about a third of the throughput of a single-cycle design at the same clock (§6.6) | 2-cycle FSM (CPI 2) or a 3-stage pipeline (§15) |
| Board timing | not signed off | the core clock is 100 MHz ÷ 4 without Vivado timing constraints; static timing exists only for the ASIC netlist of `dsd8_cpu` | an MMCM and timing constraints in Vivado |
| Enclave timing | not measured | no static timing run on `rsa_enclave` | run the ASIC or Vivado flow with `rsa_enclave` as top |
| Key-consistency check | by design | detects a wrongly set key; not authentication; predictable challenge (§8.3) | random challenges from both sides and signatures |
| RSA timing leak | open | decryption time reveals the Hamming weight of D (§8.10) | constant-time exponentiation for D |
| RSA strength | by design | 16-bit keys, textbook RSA without padding | out of scope for a teaching design |
| Official instructor T01–T40 suite | pending | our T01–T40 follow the §8.4 descriptions under the same names | run the official files when released |
| Partner-team design review | pending | our self-review is in [`doc/design_review.md`](doc/design_review.md) | the partner review |

---

## 18. How to run

**Windows.** Install [Icarus Verilog 12](https://bleyer.org/icarus/) (GTKWave is included) and Python 3, then from the repository root:

| Command | What it shows |
|---|---|
| `run_icarus_tests.bat` | all unit, conformance and extra tests (19 / 42 / 17) |
| `run_cycle_trace.bat T36_multiply` | writes a VCD and a cycle log with stage, PC, IR, enables, and commit; launch GTKWave separately |
| `run_cycle_trace.bat T34_slow_echo_handshake` | the I/O wait cycles (`MEM_IO*`) |
| `run_enclave_demo.bat` | secure channel: wrong keys rejected, encrypted data both ways, debugger checks |
| `run_rsa_wave.bat encrypt` / `debug` | the RSA engine and the debugger at clock level in GTKWave |
| `run_secure_wave.bat` | waveform of the two-processor secure top |
| `python scripts\module_wave.py alu` | one module's own unit testbench in GTKWave, with the signals and window of §7.6 (`--list` shows all) |
| `python scripts\rsa_random_check.py` | 10 000 random RSA operations against Python `pow()`, latency formula checked on each |
| `run_yosys.bat` | hierarchy, schematics, cell counts, FPGA resources (needs OSS CAD Suite) |

On Windows, open a generated program dump with `gtkwave build\trace\cycle_trace.vcd tb\cycle_trace.gtkw`. Copy it and its logs before generating the next program; the batch file reuses those filenames. To build the nine focused examples directly, use `python scripts\report_waveforms.py`.

**Linux or WSL.**

```bash
make all                                  # lint + unit tests + conformance + extra programs
python3 scripts/report_waveforms.py      # verify the nine README examples and write VCDs
python3 scripts/report_waveforms.py --view slow_io  # open a verified dump in GTKWave
python3 scripts/mutation_check.py         # inject the 35 bugs one at a time
python3 scripts/rsa_random_check.py       # 10 000 random RSA vectors vs pow(), latency formula
python3 scripts/module_wave.py control_unit   # module waveform of §7.6 in GTKWave
python3 scripts/check_enclave_keys.py     # exhaustive wrong-key search for the secure channel
bash synth/run_yosys.sh                   # Yosys hierarchy, schematics, FPGA resources
PDK=<path to sky130A> bash asic/run_asic.sh   # RTL-to-GDSII in SkyWater 130 nm
```

**On the Basys 3.** The core demonstration is described in [`doc/demo_guide.md`](doc/demo_guide.md). For the secure top:

- Set SW0–SW7 to 0x71 (A's key byte) and SW8–SW14 to 0x2B (B's key byte), then raise SW15 to release reset.
- Press BTNC to retry after a failed key check.
- Hold BTNU while SW15 goes up to start in DEBUG mode.

---

## 19. Repository layout

```
rtl/        17 Verilog modules: core, board top, enclave, RSA engine, mailbox, secure top
tb/         19 unit and system testbenches, the supplied harness tb_dsd8.v,
            cycle-trace and waveform benches, GTKWave layouts (.gtkw)
tests/      conformance (T01–T40 + samples), extra (X01–X07 + random),
            secure (enclave programs), wave (waveform demo programs)
tools/      dsd8asm.py (assembler), dsd8sim.py (golden simulator)        [supplied]
sim/        peripherals.v: UART, timer, SLOW_ECHO models                 [supplied]
scripts/    test runners, random-program generator, mutation check,
            RSA key analysis, lint
synth/      Yosys scripts
asic/       OpenROAD flow, constraints, reports
fpga/       Basys 3 pin constraints for both board tops
doc/        design report, verification report, bug log, mutation results, guides
doc/img/    figures; doc/img/waves/ module waveforms (§7.6); doc/img/team/ member photos;
            doc/img/src/ editable SVG sources of the architecture and protocol figures
```

The original starter-repository notes are kept in [`doc/starter_repository_notes.md`](doc/starter_repository_notes.md).

---

## 20. References

1. Course staff. *DSD-8 Processor Project Specification*; *Project Kickoff* slides; *Architecture & Toolchain Guide*. Course handouts.
2. S. Williams et al. *Icarus Verilog documentation.* <https://steveicarus.github.io/iverilog/>
3. *Icarus Verilog source repository.* <https://github.com/steveicarus/iverilog>
4. *GTKWave waveform viewer.* <https://gtkwave.sourceforge.net/>
5. W. Snyder et al. *Verilator documentation.* <https://www.verilator.org/>
6. Microsoft. *Visual Studio Code.* <https://code.visualstudio.com/>
7. mshr-h. *Verilog-HDL/SystemVerilog extension for VS Code.* <https://marketplace.visualstudio.com/items?itemName=mshr-h.VerilogHDL>
8. Python Software Foundation. *Python 3 documentation*, built-in `pow` (used as the RSA reference). <https://docs.python.org/3/library/functions.html#pow>
9. GitHub. *GitHub Actions documentation.* <https://docs.github.com/en/actions>
10. GitHub. *About code owners.* <https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners>
11. *Git documentation.* <https://git-scm.com/doc>
12. Digilent. *Basys 3 Reference Manual.* <https://digilent.com/reference/programmable-logic/basys-3/reference-manual>
13. IEEE. *IEEE Std 1364-2005, Standard for Verilog Hardware Description Language.* <https://ieeexplore.ieee.org/document/1620780>
14. R. L. Rivest, A. Shamir, L. Adleman. "A method for obtaining digital signatures and public-key cryptosystems." *Communications of the ACM* 21(2), 1978. <https://doi.org/10.1145/359340.359342>
15. A. Menezes, P. van Oorschot, S. Vanstone. *Handbook of Applied Cryptography*, ch. 14. CRC Press, 1996. <https://cacr.uwaterloo.ca/hac/>
16. G. R. Blakley. "A computer algorithm for calculating the product AB modulo M." *IEEE Transactions on Computers* C-32(5), 1983. <https://scilit.com/publications/2ceb4d685655edf24490857fb676a326>
17. Y. Jia, M. Harman. "An analysis and survey of the development of mutation testing." *IEEE Transactions on Software Engineering* 37(5), 2011. <https://www.uio.no/studier/emner/matnat/ifi/nedlagte-emner/INF4290/v11/undervisningsmateriale/MuttestSurvey.pdf>
18. C. E. Cummings. "Nonblocking assignments in Verilog synthesis, coding styles that kill!" SNUG 2000. <http://www.sunburst-design.com/papers/CummingsSNUG2000SJ_NBA.pdf>
19. D. M. Harris, S. L. Harris. *Digital Design and Computer Architecture*, 2nd ed. Morgan Kaufmann, 2012.
20. D. A. Patterson, J. L. Hennessy. *Computer Organization and Design: The Hardware/Software Interface.* Morgan Kaufmann.
21. YosysHQ. *Yosys Open SYnthesis Suite documentation.* <https://yosyshq.readthedocs.io/projects/yosys/>
22. YosysHQ. *OSS CAD Suite builds.* <https://github.com/YosysHQ/oss-cad-suite-build>
23. The OpenROAD Project. *OpenROAD documentation.* <https://openroad.readthedocs.io/>
24. SkyWater / Google. *SkyWater SKY130 PDK documentation.* <https://skywater-pdk.readthedocs.io/>
25. *open_pdks.* <https://github.com/RTimothyEdwards/open_pdks>
26. *KLayout.* <https://www.klayout.de/>
