# DSD-8 Portfolio Website — Stage 1 Plan

This plan covers the new standalone portfolio website in `portfolio/`. It uses only facts and figures from `README.md`, the `doc/` files, `rtl/`, and `tb/` (excluding `website/` completely). No website code will be written until you approve this plan and answer the questions in Section 7.

---

## 1. Sitemap & Page Order

The site is a single-page vertical narrative with sticky translucent navigation, smooth scroll with top progress bar, a right-edge desktop section index, and a mobile navigation sheet below 768 px.

1. **Navigation (`<header>`)**
   - Wordmark: `DSD-8`
   - Links: `Introduction` (`#intro`), `Team` (`#team`), `Design flow` (`#design-flow`), `Components` (`#components`), `RSA enclave` (`#rsa-enclave`), `Results` (`#results`)
   - Round Light/Dark theme toggle button (persisted in `localStorage` inside `try`/`catch`, 600 ms cross-fade)
   - Mobile hamburger button opening a translucent glass sheet
2. **Introduction / Hero (`#intro`)**
   - Eyebrow, `DSD-8 Processor` display title (~96 px desktop), exact subtitle, two short paragraphs, three round pill CTAs, four count-up stat cards, and the Basys 3 board photograph (<= 40 px scroll parallax).
3. **01 · Team (`#team`)**
   - Three member cards with round portraits (burgundy ring draws in on hover), initials fallback until mapped, and a glass modal dialog per member (focus-trapped, Esc / close button / backdrop click to close, restores focus on close).
   - File ownership caption (48 / 48 / 49 = 145 files, M1 split, `CODEOWNERS`).
4. **02 · Whole-Project Design Flow (`#design-flow`)**
   - **2a. Development flow**: Pinned, scroll-driven horizontal 10-step flowchart lighting up step-by-step with owner colour and one-line result.
   - **2b. Instruction flowchart**: Multi-cycle FSM flow (`FETCH` -> `EXECUTE` -> `IN or OUT?` -> `WRITEBACK` or `MEM_IO` wait loop -> `HALTED`), matching `README` Figure 5.3.
   - **2c. System block diagram**: Interactive SVG architecture covering the core datapath, board-top peripherals (`dsd8_top`), and two-processor enclave + mailbox (`dsd8_secure_top`), with small data packets animated along the wires while in view.
5. **03 · Core Components (`#components`)**
   - Eleven 7-part cards (`W1` through `W11`), each with its own animated SVG waveform rendered from `portfolio/waveforms/W1.json`–`W11.json`.
6. **04 · RSA Security Enclave (`#rsa-enclave`)**
   - Overview of the two-processor architecture and port windows (`0x50`–`0x5F` enclave, `0x60`–`0x62` mailbox, `0x70`–`0x7F` debugger).
   - Boot-time Mode Selector panel (`SECURE` default vs `DEBUG` via `BTNU` + `SW15`; reset clears every key).
   - Key Table (Processor A and Processor B, with `D` marked `write-only` in `SECURE` mode).
   - Five 7-part extension cards (`W12` through `W16`), with visually distinct waveform topologies for `W13` (modexp bit-serial arithmetic), `W14` (two-processor multi-lane protocol), and `W15` (byte mailbox handshake & overflow).
   - Always-visible Limits Box (teaching-design disclosures).
7. **05 · Results (`#results`)**
   - Fourteen metric cards repeating the key figures from Section 2 of the build prompt.
8. **Footer (`<footer>`)**
   - Course name, three team names, GitHub repository link (`https://github.com/iraslav/DSD8-HAQ`), demo video link, photo credit (if a third-party Basys 3 photo is used), and teaching-design note.

---

## 2. File Tree

```text
portfolio/
├── PLAN.md                     # Stage 1 plan (this document)
├── README.md                   # How to open locally and copy for GitHub Pages (root or docs/)
├── index.html                  # Single-page entry point (opens straight from folder)
├── assets/
│   ├── abdul-qadeer.jpg        # Team photo (Member A)
│   ├── hitesh-kumar.jpg        # Team photo (Member B)
│   ├── afzal-khan.jpg          # Team photo (Member C)
│   ├── hero-board.jpg          # Basys 3 photograph (team photo or licensed Digilent photo)
│   └── hero-credit.txt         # Licence & attribution record for hero-board.jpg
├── css/
│   ├── tokens.css              # Light/dark palette, typography, glass fills, easing curve
│   ├── base.css                # Reset, typography scale, focus rings, pill button physics
│   ├── layout.css              # 12-col grid (1200px max), section numbering, responsive mobile sheet
│   ├── components.css          # Cards, 7-part layout, key table, limits box, glass dialog
│   └── diagrams.css            # Pinned flow, instruction flowchart, system block diagram, SVG waveforms
├── js/
│   ├── theme.js                # Light/dark toggle, 600ms cross-fade, try/catch localStorage
│   ├── scroll.js               # Lenis/GSAP ScrollTrigger reveals, top progress bar, right index, pinned flow
│   ├── dialog.js               # Team member glass dialog, focus trap, Esc/backdrop close, focus restore
│   ├── waveform.js             # JSON-driven SVG waveform engine (bit/bus, commit bands, play/pause/step, IntersectionObserver, reduced-motion)
│   ├── diagrams.js             # System block diagram wire packet animation & flow step highlights
│   └── main.js                 # Loads W1..W16 specs, wires pill pointer sweep/ripple, count-up stats
└── waveforms/
    ├── W1.json                 # instr_memory
    ├── W2.json                 # prog_counter
    ├── W3.json                 # instr_decoder
    ├── W4.json                 # register_file
    ├── W5.json                 # alu
    ├── W6.json                 # flags_reg
    ├── W7.json                 # control_unit
    ├── W8.json                 # data_memory
    ├── W9.json                 # io_bus
    ├── W10.json                # dsd8_cpu integration
    ├── W11.json                # dsd8_top board top
    ├── W12.json                # rsa_enclave
    ├── W13.json                # rsa_modexp
    ├── W14.json                # dsd8_secure_top two-processor protocol
    ├── W15.json                # cpu_mailbox
    └── W16.json                # hardware debugger
```

*(Note on `portfolio/waveforms/*.json`: when opened directly via `file://` in strict browsers where `fetch()` on local JSON may be blocked by CORS, `waveform.js` will either fetch `./waveforms/W*.json` over HTTP or read an inline fallback registry generated from those exact JSON files—keeping the canonical `.json` files in `portfolio/waveforms/` while guaranteeing `portfolio/index.html` opens straight from the folder with zero errors.)*

---

## 3. Repository Disagreements & Notes

Where repository comments or older milestone documents disagree with the build prompt, the prompt's values are used:

1. **`rtl/seg7_driver.v` refresh rate comment vs RTL**: Line 9 comment states `2^17 / 100 MHz ~ 1.3 ms per digit`. In the RTL, `digit` uses the top two bits `refresh[16:15]`, so each digit is active for `2^15` cycles (~0.33 ms) and a full four-digit scan takes `2^17` cycles (~1.31 ms). Card `W11` uses **0.33 ms per digit** and **1.31 ms per full scan**.
2. **Team file counts (`doc/m1/team_and_ownership.md` vs `README.md`)**: `doc/m1/team_and_ownership.md` line 34 mentions `47 files each`, whereas `README.md` §1 reports **48 (A)**, **48 (B)**, and **49 (C)** out of **145** repository files. The site uses **48 / 48 / 49 (145 files)**.
3. **Unit testbench & mutation totals (`doc/verification_report.md` §1–4 vs §5a & `README.md`)**: Sections 1–4 of `doc/verification_report.md` list `12` core unit testbenches and `20` core mutations before the extension (`§5a`), whereas `README.md` reports **19 of 19 unit testbenches** and **35 of 35 injected bugs caught** across core + extension. The site uses **19 of 19** and **35 of 35**.
4. **Key A exponent notation (`doc/rsa_wave_guide.md` line 23)**: Writes `E = 11` in hex shorthand without `0x`. Key A's public exponent is **0x0011 (17)**. Never displayed as `11`.
5. **Retired instruction total (`README.md` §12/14 vs `doc/verification_report.md` §6)**: `README.md` §12 lists 10,114 instructions across 59 programs (`30,911 / 10,114 = 3.056` CPI), whereas `doc/verification_report.md` §6 prints `10,112`. The site uses **3.056 average CPI over 59 programs, 8.18 MIPS at 25 MHz**.
6. **Spec §8.2 sample discrepancy**: Noted in `README.md` §13 and `doc/verification_report.md` §1 (`140D` in spec §8.2 vs `120D` for `LDI R1, 13` in Appendix B.1 and the assembler). `W1` uses `1240` (`LDI R1, 0x40`) as specified.

---

## 4. Section Copy & Diagrams

### Navigation
- Wordmark: `DSD-8`
- Links: `Introduction`, `Team`, `Design flow`, `Components`, `RSA enclave`, `Results`
- Control: Round theme toggle (`aria-label="Switch to dark theme"` / `"Switch to light theme"`).

### Introduction (Hero)
- **Eyebrow**: `Digital System Design, course project`
- **Title**: `DSD-8 Processor`
- **Subtitle**: `An 8-bit Harvard processor in Verilog, with an RSA security enclave, a hardware debugger, and an RTL-to-GDSII implementation.`
- **Body paragraph 1**: `DSD-8 is an 8-bit Harvard processor built around 16 instructions in five formats, eight 8-bit registers (R0 to R7), a 9-bit program counter, four flags (Z, N, C, V), a 512 by 16 instruction memory, and a 256 by 8 data memory. Every instruction steps through a multi-cycle control unit—FETCH, EXECUTE, and WRITEBACK—with memory-mapped I/O instructions pausing in MEM_IO until the addressed device raises io_ready.`
- **Body paragraph 2**: `Starting from frozen module interfaces, our team wrote the Verilog behaviour for every block, integrated the core, verified it with 19 self-checking testbenches and 59 programs against a golden model, and brought it up on a Digilent Basys 3 Artix-7 FPGA. We then extended the design with a dual-processor RSA security enclave over a byte mailbox, a boot-selected hardware debugger, and a full RTL-to-GDSII layout in the SkyWater sky130 130 nm process.`
- **CTA Pills**:
  1. `Explore the design` -> smooth-scrolls to `#design-flow`
  2. `Demo video` -> opens `https://drive.google.com/drive/folders/1eSuFnRXSDZH_sQooMQzNPxI4v5sufKBK?usp=drive_link` in a new tab (`rel="noopener noreferrer"`) — pending your confirmation of exact video file
  3. `Read the RSA enclave` -> smooth-scrolls to `#rsa-enclave`
- **Hero Image**: `portfolio/assets/hero-board.jpg` with subtle parallax (max 40 px, disabled under `prefers-reduced-motion`).
- **Four Stat Cards (count-up)**:
  1. `19/19` — `Unit testbenches passing`
  2. `42/42` — `Conformance programs passing`
  3. `35/35` — `Injected bugs caught`
  4. `238 LUTs` — `On Basys 3 FPGA (1.1 %)`

### 01 · Team
- **Section Eyebrow / Title**: `01` / `Team`
- **Intro line**: `Three engineers, divided evenly across RTL, verification, extension hardware, and documentation.`
- **Card A — Abdul Qadeer (`A`)**:
  - Role: `Member A · Fetch, decode, integration & security enclave`
  - Summary line: `Owns prog_counter, instr_memory, instr_decoder, dsd8_cpu integration, RSA enclave, hardware debugger, and dsd8_secure_top.`
  - Dialog Task List:
    - Core RTL & testbenches: `prog_counter`, `instr_memory`, `instr_decoder`
    - Shared processor integration: `dsd8_cpu` glue and retire interface
    - Extension hardware: `rsa_enclave`, hardware debugger, and `dsd8_secure_top`
    - Verification: system testbenches and conformance groups T1 and T4
    - Documentation: design report, microarchitecture, enclave, and timing documents
    - Ownership share: 48 files
- **Card B — Hitesh Kumar (`B`)**:
  - Role: `Member B · Datapath, RSA engine & verification`
  - Summary line: `Owns register_file, alu, flags_reg, rsa_modexp, constrained-random ALU testing, and mutation analysis.`
  - Dialog Task List:
    - Core RTL & testbenches: `register_file`, `alu`, `flags_reg`
    - Extension hardware: `rsa_modexp` square-and-multiply engine
    - Verification: constrained-random ALU test (96,000 pairs), conformance group T3, extra and seeded random programs, and 35-mutant analysis
    - Documentation: verification report and bug log
    - Ownership share: 48 files
- **Card C — Afzal Khan (`C`)**:
  - Role: `Member C · Control, memory, I/O & board top`
  - Summary line: `Owns data_memory, control_unit, io_bus, dsd8_top with 7-segment driver and debouncer, and cpu_mailbox.`
  - Dialog Task List:
    - Core RTL & testbenches: `data_memory`, `control_unit`, `io_bus`
    - Board & extension hardware: `dsd8_top` (clock divider, reset synchroniser, debouncer, 7-segment driver) and `cpu_mailbox`
    - Verification & infrastructure: conformance groups T2, T5, and T6, Makefile, Verilator lint, GitHub CI, and FPGA constraints
    - Documentation: control-signal table and demonstration guide
    - Ownership share: 49 files
- **Caption**: `Each member owns about a third of the 145 repository files. The split was agreed at milestone M1 and enforced with CODEOWNERS.`

### 02 · Whole-Project Design Flow
- **Section Eyebrow / Title**: `02` / `Whole-project design flow`
- **Intro line**: `From frozen interfaces and paper control tables to verified silicon and an encrypted dual-processor channel.`

#### Diagram 2a — Development flow (pinned, scroll-driven horizontal 10-step flowchart)
Owner colour coding: A (Abdul Qadeer) = burgundy `#7A1E2E`/`#C0586C`, B (Hitesh Kumar) = champagne `#B89A6A`, C (Afzal Khan) = slate/charcoal `#4A4346`/`#9D9295`, Team (A·B·C) = muted neutral border with three-dot badge.
1. `Specification` — Owner: Team (`Course spec`) — Result: `16 instructions, 5 formats, and 11 frozen module ports fixed.`
2. `M1 microarchitecture and control table` — Owner: Team (`m1 · c87b694`) — Result: `3-cycle FSM, 16-opcode control table, and CI on stubs green.`
3. `M2 to M3 modules, each with its own testbench` — Owner: A, B, C (`m2 · dcf09f9`) — Result: `65,536-word decoder check and 96,000 random ALU pairs pass.`
4. `M3 to M4 integration, brought up in order T05, T01, T23` — Owner: A, B, C (`m3 · 822adbe`) — Result: `dsd8_cpu integrated; fetch, register write-back, and jumps verified.`
5. `M4 to M5 conformance against the golden model` — Owner: A, B, C (`m4 · edb8d07`) — Result: `All 42 conformance programs match tools/dsd8sim.py line for line.`
6. `M5 random programs and mutation testing` — Owner: B (`m5 · 96b005c`) — Result: `17 extra/random programs pass and 35 of 35 injected bugs are caught.`
7. `M6 board demo and reports` — Owner: C (`final · 4901867`) — Result: `Basys 3 board top verified: T36 shows 0x5B (91) on LEDs.`
8. `Extension: RSA enclave, secure channel, debugger` — Owner: A, B, C (`ext-*`) — Result: `Two processors check keys over a byte mailbox and unlock DEBUG via BTNU.`
9. `Yosys and FPGA` — Owner: C, A (`synth/`) — Result: `dsd8_top uses 238 LUTs (1.1 %); dsd8_secure_top uses 2,806 LUTs (13.5 %).`
10. `RTL to GDSII on sky130` — Owner: Team (`asic/`) — Result: `0.25 mm² die, 6,736 cells, 0 routing DRC violations, timing met at 50 MHz.`

#### Diagram 2b — Instruction flowchart (README Figure 5.3)
- Interactive SVG flowchart matching `README.md` Figure 5.3:
  - `Reset (PC = 0, registers = 0)` -> `FETCH (IMEM[PC] -> instruction)` -> `EXECUTE (decode, read registers, ALU)` -> Decision `IN or OUT?`
  - Branch `No` -> `WRITEBACK (write rd / DMEM / flags, PC <- PC + 1 or target)` -> Decision `HLT?` -> (`No` -> `FETCH`, `Yes` -> `HALTED`)
  - Branch `Yes` -> `MEM_IO (hold io_rd / io_wr and port)` -> Decision `io_ready = 1?` -> (`No: wait` loops back to `MEM_IO`, `Yes` -> `commit: rd <- port or port <- rd, PC <- PC + 1` -> `FETCH`)

#### Diagram 2c — System block diagram
- Two switchable or stacked views inside one clean SVG diagram (with animated signal packets moving along wires when in view; still under `prefers-reduced-motion`):
  - **Single-core & board top (`dsd8_top`)**: `prog_counter` -> `instr_memory` -> `instr_decoder` -> `register_file` & `alu` (+ `flags_reg`) -> `write-back mux` -> `data_memory` & `io_bus`; plus board-top blocks `clk ÷ 4 (25 MHz)`, `reset synchroniser`, `btn_debounce`, and `seg7_driver`.
  - **Dual-processor secure system (`dsd8_secure_top`)**: `Processor A` <-> `Enclave A (0x50–0x5F, 0x70–0x7F)` <-> `cpu_mailbox (0x60–0x62, 1 byte each way)` <-> `Enclave B` <-> `Processor B`.

### 03 · Core Components (`W1` to `W11`)
See Section 5 below for the complete 7-part specification of every card `W1`–`W11`.

### 04 · RSA Security Enclave (Extension)
- **Section Eyebrow / Title**: `04` / `RSA security enclave`
- **Introduction**:
  `Two DSD-8 processors each connect to their own RSA security enclave and communicate exclusively through a shared byte mailbox. Neither processor executes custom cryptographic opcodes; instead, each core accesses its enclave with ordinary IN and OUT instructions on ports 0x50 to 0x5F, reaches the mailbox on ports 0x60 to 0x62, and controls the built-in hardware debugger on ports 0x70 to 0x7F.`
- **Mode Selector Panel**:
  - `SECURE mode (default)`: Release reset (`SW15` up) normally. Private exponent `D` (ports `0x56`/`0x57`) is write-only (`0x00` on read), debug ports `0x70`–`0x7F` read `0x00` and ignore writes (recording error code 5), and reading `RES` (`0x5A`/`0x5B`) holds `io_ready` low until the RSA calculation finishes.
  - `DEBUG mode`: Hold `BTNU` while sliding `SW15` up, then release `BTNU`. The mode strap latches during reset and freezes when reset releases. Because **reset clears every key**, a private key loaded in SECURE mode can never be inspected in DEBUG mode.
- **Key Table**:
  | Parameter | Processor A | Processor B |
  |---|---|---|
  | Modulus `N` | `0xEC4B` (`241 × 251`) | `0xD987` (`233 × 239`) |
  | Public exponent `E` | `0x0011` (`17`) | `0x0013` (`19`) |
  | Private exponent `D` (SECURE mode) | `write-only` | `write-only` |
  | Programmable low byte of `D` | `SW0`–`SW7` (correct `0x71`) | `SW8`–`SW14` (correct `0x2B`) |
- **Extension Component Cards (`W12` to `W16`)**: See Section 5 below.
- **Limits Box (always visible)**:
  `Teaching-design limits: This is a teaching design. 16-bit keys can be factored easily. Textbook RSA has no padding, making encryption deterministic and malleable. Public keys are not authenticated, and there is no protection against timing or power analysis.`

### 05 · Results
- **Section Eyebrow / Title**: `05` / `Results`
- **Intro line**: `Every measurement below was produced by the verification scripts, synthesis runs, and ASIC flow in this repository.`
- **14 Metric Cards** (exact figures from Section 2 of the prompt):
  1. `Unit testbenches`: `19 of 19 pass`
  2. `Conformance programs`: `42 of 42 pass` (`T01 to T40 plus 2 spec samples`)
  3. `Extra and random programs`: `17 of 17 pass`
  4. `Injected bugs caught`: `35 of 35` (`mutation testing`)
  5. `Lint`: `clean` (`Verilator -Wall`)
  6. `FPGA, dsd8_top`: `238 LUTs, 1.1 %` (`Basys 3 Artix-7`)
  7. `FPGA, dsd8_secure_top`: `2,806 LUTs, 13.5 %` (`Basys 3 Artix-7`)
  8. `ASIC die`: `0.25 mm², 43 % utilisation` (`6,736 sky130 cells`)
  9. `ASIC timing`: `met at 50 MHz` (`setup slack 6.54 ns, fmax about 74 MHz`)
  10. `Average CPI`: `3.056 over 59 programs` (`8.18 MIPS at 25 MHz`)
  11. `Full enclave key check & exchange`: `5,392 cycles` (`215.68 µs at 25 MHz, 14 RSA operations`)
  12. `One RSA operation`: `at most 530 cycles` (`306 cycles for E = 3`)
  13. `Debug session`: `9,093 cycles` (`8 self-test vectors`)
  14. `Bugs logged`: `17 bugs` (`151 minutes to fix`)

### Footer
- Course: `Digital System Design — Course Project`
- Team: `Abdul Qadeer (A) · Hitesh Kumar (B) · Afzal Khan (C)`
- Links: `GitHub Repository` (`https://github.com/iraslav/DSD8-HAQ`), `Demo Video` (`https://drive.google.com/drive/folders/1eSuFnRXSDZH_sQooMQzNPxI4v5sufKBK?usp=drive_link`)
- Photo credit: `(Digilent Basys 3 credit if third-party product photo is used; omitted if team photo is supplied)`
- Note: `Teaching design: 16-bit textbook RSA for educational demonstration only.`

---

## 5. The 16 Component Cards (`W1` to `W16`)

Every card renders its seven parts in exact order: **1. Context**, **2. Function**, **3. Explanation**, **4. Example**, **5. Waveform**, **6. Read it like this**, **7. Details**.

---

### W1 · `instr_memory` · Owner A (Abdul Qadeer)

1. **Context**: The fetch stage needs the 16-bit word at the current address. This memory holds the machine code of every program.
2. **Function**: Holds up to 512 instruction words of 16 bits each and returns the word at the address it is given.
3. **Explanation**: The processor has no cache and no pipeline. Whatever address the PC holds, the memory answers at once with the word stored there. A program is simply its list of words, loaded into the memory from a hex file when the design is built. Because the PC holds still while an instruction runs, the same word stays on the bus for all three cycles of that instruction.
4. **Example**: Address `000` holds `1240`, which is `LDI R1, 0x40`. Address `001` holds `14A5`, which is `LDI R2, 0xA5`. Address `002` holds `3440`, which is `ST [R1], R2`.
5. **Waveform** — *Question*: `"Where does the instruction come from?"`
   - Signals:
     - `pc` (`bus`) — `PC address`: the address the processor sends (`000`, then `001`, then `002`).
     - `imem_addr` (`bus`) — `Memory address`: the 9-bit address as it reaches the memory, which follows `pc`.
     - `instr` (`bus`) — `Instruction word`: the 16-bit word that comes back (`1240`, `14A5`, `3440`).
   - Spec (`W1.json`): 9 cycles (`clockNs: 10`, `commit: [2, 5, 8]`, `loopSeconds: 8`). Callouts at cycle 0 (`pc = 000 selects word 1240`) and cycle 3 (`pc advances to 001, returning 14A5`).
   - Text summary: `Address 000 returns 1240 (LDI R1, 0x40) for three cycles, then 001 returns 14A5, then 002 returns 3440.`
6. **Read it like this**:
   - `pc` sends the address, and `instr` comes back in the same cycle.
   - `instr` stays the same for all three cycles of one instruction, because `pc` does not move until the commit.
   - The address is 9 bits, so the memory covers `000` to `1FF`.
7. **Details**:
   - Size: 512 words by 16 bits, addresses `000` to `1FF`. The read is combinational, so no clock edge is needed for the word to appear.
   - The memory is loaded from a hex file at build time with `$readmemh`.
   - The test runner refuses any program over 512 words. An earlier 515-word program would have silently lost its last three words, which is why this check exists (`doc/bug_log.md`, entry 16).
   - Source: `rtl/instr_memory.v`; `doc/bug_log.md`; `README` section 9.

---

### W2 · `prog_counter` · Owner A (Abdul Qadeer)

1. **Context**: The PC holds the address of the next instruction. Every normal step, jump and taken branch goes through this register.
2. **Function**: Holds the 9-bit address of the next instruction and moves it on by one, or loads a jump target.
3. **Explanation**: When an instruction commits, the PC either goes up by one, to the next word, or loads a new address from the decoder, which is what a jump does. While an instruction waits for an I/O device, the PC holds still. The address wraps from `1FF` back to `000` by itself, and reset puts it at `000`.
4. **Example**: The instruction at `000` runs and the PC steps to `001`. `JMP 0x003` at address `001` loads `003`, so `002` is skipped.
5. **Waveform** — *Question*: `"How does the PC move when a jump executes?"`
   - Signals:
     - `pc` (`bus`) — `Program counter`: the 9-bit address (`000`, then `001`, then `003`).
     - `pc_en` (`bit`) — `PC enable`: high on the commit cycle of each instruction (cycles 2, 5, 8).
     - `pc_load` (`bit`) — `Jump load`: high only on the jump's commit (cycle 5), when the PC takes the target instead of adding one.
   - Spec (`W2.json`): exact spec from prompt Section 5 (`cycles: 9`, `clockNs: 10`, `commit: [2, 5, 8]`, `loopSeconds: 8`), callouts at cycle 2 (`Instruction at 000 commits: PC steps to 001`) and cycle 5 (`JMP 0x003 commits: pc_load = 1, so 002 is skipped`).
   - Text summary: `pc reads 000 for three cycles, 001 for three cycles, then 003 for three cycles; pc_en is high at cycles 2, 5 and 8; pc_load is high at cycle 5.`
6. **Read it like this**:
   - `pc_en` is the commit signal: the PC moves only on cycles where it is high.
   - `pc_load = 1` tells the PC to take the jump target instead of adding one.
   - `pc` stays the same for the three cycles of each instruction and changes at its commit.
7. **Details**:
   - 9-bit PC: addresses `000` to `1FF`. The increment wraps from `1FF` to `000`.
   - Synchronous reset, active low, to `000`.
   - While `pc_en` is low the PC holds. It stays low through an I/O wait.
   - Source: `rtl/prog_counter.v`; `README` section 9, Figure 9.8.

---

### W3 · `instr_decoder` · Owner A (Abdul Qadeer)

1. **Context**: Every 16-bit word is split into named fields. The decoder tells the rest of the processor which bits mean what.
2. **Function**: Splits one 16-bit instruction word into its fields at fixed bit positions.
3. **Explanation**: The decoder is only wiring. It takes bits 15 to 12 as the opcode, bits 11 to 9 as the destination register (or the branch condition), bits 8 to 6 and 5 to 3 as the two source registers, bits 7 to 0 as an 8-bit value or I/O port, and bits 8 to 0 as a 9-bit jump address. The fields overlap on purpose, because each instruction format reads them differently.
4. **Example**: `46C8` is `0100 011 011 001 000`, which is `ADD R3, R3, R1`: opcode `0100`, destination `R3`, sources `R3` and `R1`. `E702` is `OUT 0x02, R3`: opcode `E`, bit 8 set to `1` for output, port `02` in the low byte, and `R3` in the destination field.
5. **Waveform** — *Question*: `"What is inside one 16-bit word?"`
   - Signals:
     - `instr` (`bus`) — `Instruction word`: 16-bit word (`46C8` for cycles 0–2, then `E702` for cycles 3–5).
     - `opcode` (`bus`) — `Opcode [15:12]`: `4` then `E`.
     - `rd` (`bus`) — `Destination [11:9]`: `3` then `3`.
     - `rs1` (`bus`) — `Source 1 [8:6]`: `3` then `4` (bit 8 is `io_dir = 1` here).
     - `rs2` (`bus`) — `Source 2 [5:3]`: `1` then `0`.
   - Spec (`W3.json`): 6 cycles (`clockNs: 10`, `commit: [2, 5]`, `loopSeconds: 7`). Callouts at cycle 0 (`opcode 0100 is ADD`), cycle 1 (`rd = 3, so R3 is the destination`), cycle 2 (`rs1 = 3 and rs2 = 1 are read`), cycle 3 (`E702: opcode E, rd = 3, port 02, io_dir = 1`).
   - Text summary: `46C8 gives opcode 4, rd 3, rs1 3, rs2 1; E702 gives opcode E and rd 3.`
6. **Read it like this**:
   - The opcode picks the instruction; the other fields mean different things in different formats.
   - Bit 8 is part of the jump address in one format and the IN/OUT direction in another, so the same wire carries both meanings.
   - Nothing is decoded here: each field is a fixed slice of the word.
7. **Details**:
   - Field positions: `opcode` bits 15 to 12; `rd`, or condition, bits 11 to 9; `rs1` bits 8 to 6; `rs2` bits 5 to 3; `imm8`, or port, bits 7 to 0; `addr9` bits 8 to 0; `io_dir` is bit 8, where `0` is IN and `1` is OUT.
   - The testbench checks all 65,536 possible words, plus 11 worked encodings.
   - Source: `rtl/instr_decoder.v`; `tb/tb_instr_decoder.v`; `README` sections 4 and 5.

---

### W4 · `register_file` · Owner B (Hitesh Kumar)

1. **Context**: Eight 8-bit registers hold the working values. Almost every instruction reads up to two of them and writes one.
2. **Function**: Stores registers `R0` to `R7` as 8-bit values, with two read ports and one write port.
3. **Explanation**: Reads happen during EXECUTE, when the ALU needs its operands. The result is written at the commit edge in WRITEBACK, so a register read in the same cycle still gives the old value. A write happens only when the write enable, `rf_we`, is high. Reset clears all eight registers.
4. **Example**: `ADD R3, R1, R2` with `R1 = 7F` and `R2 = 01`. Both reads happen in EXECUTE, and `R3` receives `80` at the WRITEBACK commit.
5. **Waveform** — *Question*: `"When are registers read and written?"`
   - Signals:
     - `rs1` (`bus`) — `Read addr 1`: `001` (`R1`).
     - `rs2` (`bus`) — `Read addr 2`: `010` (`R2`).
     - `rd` (`bus`) — `Write addr`: `011` (`R3`).
     - `rf_we` (`bit`) — `Write enable`: high only in WRITEBACK (cycle 2).
     - `rd1 / rd2` (`bus`) — `Read data`: shows `7F / 01` in EXECUTE (and WRITEBACK).
     - `wd` (`bus`) — `Write data`: shows `80` in WRITEBACK.
   - Spec (`W4.json`): 4 cycles (FETCH, EXECUTE, WRITEBACK, next FETCH; `commit: [2]`, `loopSeconds: 6`). Callouts at cycle 1 (`EXECUTE: R1 returns 7F and R2 returns 01`) and cycle 2 (`WRITEBACK: rf_we = 1 writes 80 into R3 at commit edge`).
   - Text summary: `In EXECUTE the two reads return 7F and 01; in WRITEBACK rf_we goes high and 80 is written to R3.`
6. **Read it like this**:
   - `rs1` and `rs2` pick the two registers, and their values appear in EXECUTE.
   - `rf_we` is high only in WRITEBACK, so `R3` changes only at that commit.
   - A read in the same cycle as a write returns the old value, because the register file has no write-through.
7. **Details**:
   - Eight registers of 8 bits each. Writes are synchronous; reads are combinational.
   - Reset is synchronous and clears all eight registers.
   - Source: `rtl/register_file.v`; `README` section 9, Figure 9.4.

---

### W5 · `alu` · Owner B (Hitesh Kumar)

1. **Context**: The ALU does the arithmetic and logic. It is the part where the numbers actually change.
2. **Function**: One 8-bit adder does ADD and SUB, and the same unit handles CMP, AND, OR, XOR, SHL and SHR.
3. **Explanation**: For subtraction, the ALU flips every bit of the second operand and adds one through the carry input. CMP uses the same subtraction but keeps only the flags. For subtraction, `C` means "no borrow": it is `1` when the first operand is at least the second. AND, OR and XOR clear `C` and `V`. SHL moves bit 7 into `C`, and SHR moves bit 0 into `C` and shifts in a zero.
4. **Example**: `7F + 01 = 80`. Both inputs are positive but the sum is negative, so `N = 1` and `V = 1`. `SUB 05 - 07`: the second operand becomes `F8`, the 9-bit sum is `0FE`, the result is `FE`, `C = 0` because of a borrow, and `N = 1`.
5. **Waveform** — *Question*: `"How does one adder do ADD and SUB?"`
   - Signals (6 signals max):
     - `a / b` (`bus`) — `Operands a / b`: `7F / 01` (ADD), then `05 / 07` (SUB).
     - `b_eff` (`bus`) — `Effective b`: `01` for ADD, `F8` (`~07`) for SUB.
     - `sum9` (`bus`) — `9-bit sum`: `080` then `0FE` (bit 8 is carry).
     - `result` (`bus`) — `Result [7:0]`: `80` then `FE`.
     - `flag_n / flag_c` (`bus`) — `Flags N / C`: `1 / 0` for ADD, `1 / 0` for SUB.
     - `flag_v` (`bit`) — `Overflow V`: `1` for ADD (`7F + 01`), `0` for SUB (`05 - 07`).
   - Spec (`W5.json`): 6 cycles (3 cycles ADD `7F + 01`, 3 cycles SUB `05 - 07`, `commit: [2, 5]`, `loopSeconds: 7`). Callouts at cycle 1 (`ADD 7F + 01: result 80, N = 1, V = 1`) and cycle 4 (`SUB 05 - 07: b_eff = F8, sum9 = 0FE, C = 0 borrow`).
   - Text summary: `ADD has a 7F, b 01, b_eff 01, sum9 080, result 80, N 1, C 0, V 1. SUB has a 05, b 07, b_eff F8, sum9 0FE, result FE, N 1, C 0, V 0.`
6. **Read it like this**:
   - `b_eff` is `b` itself for ADD and the inverse of `b` for SUB and CMP.
   - `C` is the carry out of bit 7 for ADD, and the no-borrow flag for SUB. `C = 0` means a borrow happened.
   - `N` is a copy of bit 7 of the result. `V` is set when the two operands share a sign and the result has the other sign.
7. **Details**:
   - `sum9 = {0, a} + {0, b_eff} + subtract`. Bit 8 of the sum is the carry.
   - `V = 1` when `a[7]` equals `b_eff[7]` and `sum9[7]` differs from `a[7]`.
   - AND, OR and XOR give `C = 0` and `V = 0`.
   - The constrained-random ALU test ran 96,000 operand pairs, 12,000 per operation, with 0 mismatches (`doc/verification_report.md`).
   - Source: `rtl/alu.v`; `doc/verification_report.md`; `README` sections 8 and 9.

---

### W6 · `flags_reg` · Owner B (Hitesh Kumar)

1. **Context**: After an arithmetic instruction, four flags say what the result looked like. Branch instructions read these flags to decide where to go next.
2. **Function**: Holds four flags, `Z` (zero), `N` (negative), `C` (carry or borrow) and `V` (overflow), and changes them only when told to.
3. **Explanation**: The ALU produces its four flags on every operation, but the flag register takes them only when `flags_we` is high. That happens for the arithmetic and compare instructions, ADD through CMP. Loads and other instructions leave the flags alone. A branch reads one flag through its condition field. CMP is the way to test a value without changing it, because it sets the flags and writes no register.
4. **Example**: `CMP R1, R1` compares `R1` with itself, so the result is zero and `Z = 1`. The flags read `ZNCV = 1010`, and no register is written. The `BNE` that follows is not taken.
5. **Waveform** — *Question*: `"When do the flags change?"`
   - Signals:
     - `alu_flags` (`bus`) — `ALU flags (ZNCV)`: `1010` during CMP.
     - `flags_we` (`bit`) — `Flags write enable`: high only on CMP commit (cycle 2).
     - `rf_we` (`bit`) — `Reg write enable`: stays low for both CMP and BNE.
     - `flags_out` (`bus`) — `Stored ZNCV`: changes to `1010` after CMP commit, stays `1010` through BNE.
   - Spec (`W6.json`): 6 cycles (CMP cycles 0–2, BNE cycles 3–5, `commit: [2, 5]`, `loopSeconds: 7`). Callouts at cycle 2 (`CMP R1, R1 commits: flags_we = 1, rf_we = 0, stored ZNCV becomes 1010`) and cycle 5 (`BNE reads Z = 1 and is not taken`).
   - Text summary: `After CMP R1, R1 the stored flags are Z 1, N 0, C 1, V 0; no register is written; BNE is not taken.`
6. **Read it like this**:
   - `flags_we` is high at the CMP commit, so the stored flags take the new values.
   - `rf_we` stays low for CMP, so no register changes.
   - `BNE` reads the stored `Z`, which is `1`, so it does not branch.
7. **Details**:
   - Four bits in the order `Z`, `N`, `C`, `V`. Reset clears them to `0000`. They change only when `flags_we` is high.
   - Branch tests: `BEQ` tests `Z`; `BNE` tests not `Z`; `BCS` tests `C`; `BCC` tests not `C`; `BMI` tests `N`; `BPL` tests not `N`; `BVS` tests `V`; `BVC` tests not `V`.
   - Source: `rtl/flags_reg.v`; `rtl/control_unit.v`; `README` section 9, Figure 9.6.

---

### W7 · `control_unit` · Owner C (Afzal Khan)

1. **Context**: The control unit is the state machine that tells every other block what to do in each cycle. It is the conductor of the processor.
2. **Function**: Moves the processor through FETCH, EXECUTE, WRITEBACK, MEM_IO and HALTED, and sets the control signals for each state.
3. **Explanation**: A normal instruction spends three cycles in FETCH, EXECUTE and WRITEBACK. An IN or OUT goes to MEM_IO instead. The processor stays in MEM_IO while `io_ready` is low and commits nothing during that wait. The cycle in which `io_ready` goes high is the commit, and the next state is FETCH. HLT moves the machine to HALTED.
4. **Example**: `IN R5, 0x40` from the repository's timing trace. FETCH is in cycle 21 and EXECUTE in cycle 22. MEM_IO waits from cycle 23 to 29 while `io_ready` is low. Cycle 30 is the first cycle with `io_ready` high, and `R5` is written there, so the instruction takes 10 cycles.
5. **Waveform** — *Question*: `"How does the state machine wait for I/O?"`
   - Signals:
     - `state` (`bus`) — `FSM state`: `FETCH` (cyc 21), `EXECUTE` (cyc 22), `MEM_IO` (cyc 23–30), `FETCH` (cyc 31).
     - `io_rd` (`bit`) — `I/O read strobe`: high across all `MEM_IO` cycles (23–30).
     - `io_ready` (`bit`) — `Device ready`: `0` for cycles 23–29, `1` at cycle 30.
     - `rf_we` (`bit`) — `Register write`: high only in cycle 30.
   - Spec (`W7.json`): 11 cycles (representing trace cycles 21–31; `commit: [9]`, `loopSeconds: 9`). Callouts at cycle 2 (`MEM_IO begins: io_rd = 1, io_ready = 0`), cycle 5 (`Stalled in MEM_IO: nothing commits`), and cycle 9 (`Cycle 30: io_ready = 1 commits R5 and advances to FETCH`).
   - Text summary: `FETCH at 21, EXECUTE at 22, MEM_IO from 23 to 29 with io_ready low, and at 30 io_ready is high and R5 is written.`
6. **Read it like this**:
   - `state` shows the stage the processor is in.
   - While `io_ready` is low, the processor waits in `MEM_IO` and commits nothing.
   - The cycle in which `io_ready` goes high is the commit, and the next state is `FETCH`.
7. **Details**:
   - The control-signal table lists the value of every control signal for all 16 opcodes (`doc/m1/control_signal_table.md`).
   - In the repository's timing trace, an OUT to the slow echo port takes 5 cycles with 2 waits, and an IN from it takes 10 cycles with 7 waits. Nothing is committed while waiting (`doc/timing_guide.md`).
   - Source: `rtl/control_unit.v`; `doc/m1/control_signal_table.md`; `doc/timing_guide.md`.

---

### W8 · `data_memory` · Owner C (Afzal Khan)

1. **Context**: Data memory holds the variables a program works on. Programs store bytes with ST and read them back with LD.
2. **Function**: A 256-byte RAM. A store writes its byte at a clock edge, and a load reads the byte at its address straight away.
3. **Explanation**: The address comes from the register the instruction names, and the byte to store comes from another register. A store takes effect at the clock edge. A load needs no clock: the byte at the address appears at once. In simulation and on the FPGA the memory starts with every byte at zero. The ASIC flow does not do this, and the repository documents that gap in Details.
4. **Example**: `ST [R1], R2` with `R1 = 40` and `R2 = A5` writes `A5` to address `40`. `LD R3, [R1]` then reads `A5` back into `R3`.
5. **Waveform** — *Question*: `"Does a stored byte come back?"`
   - Signals:
     - `mem_we` (`bit`) — `Memory write enable`: high only in the store commit cycle (cycle 2).
     - `addr` (`bus`) — `Memory address`: `40` from `R1`.
     - `wdata` (`bus`) — `Write data`: `A5` from `R2`.
     - `rdata` (`bus`) — `Read data`: `00` before store commit, then `A5` during the load.
   - Spec (`W8.json`): 6 cycles (`ST [R1], R2` cycles 0–2, `LD R3, [R1]` cycles 3–5, `commit: [2, 5]`, `loopSeconds: 7`). Callouts at cycle 2 (`ST commits: mem_we = 1 writes A5 to addr 40`) and cycle 4 (`LD reads addr 40 combinationally: rdata = A5`).
   - Text summary: `The store writes A5 to address 40, and the later load returns A5.`
6. **Read it like this**:
   - `mem_we`, high for one cycle, writes `wdata` at `addr`.
   - `rdata` follows `addr` at once, so the load returns `A5`.
   - The address comes from `R1` and the data from `R2`.
7. **Details**:
   - 256 bytes, addresses `00` to `FF`. Writes are synchronous and reads are combinational. The memory has no reset port.
   - An `initial` block clears the array, so it starts at zero in simulation and on the FPGA.
   - ASIC finding: in silicon the 2,048 memory flip-flops power up unknown. On the routed gate-level netlist, 17 programs failed because each one read data memory before writing it. The fix is a reset-driven or boot-time clear (`README`, ASIC section; `doc/yosys_asic_guide.md`).
   - Source: `rtl/data_memory.v`; `README`, ASIC section; `doc/yosys_asic_guide.md`.

---

### W9 · `io_bus` · Owner C (Afzal Khan)

1. **Context**: Programs talk to the outside world through numbered ports, with IN to read a port and OUT to write one. The I/O bus sends each access to the right device and tells the processor whether to wait.
2. **Function**: Routes each IN and OUT to its port, and passes `io_ready` back so that a slow device can hold the processor.
3. **Explanation**: Some ports answer at once. On the board, switches sit at `0x00`, buttons at `0x01`, LEDs at `0x02`, and the seven-segment value and enable at `0x10` and `0x11`. Ports from `0x20` upward are external, and for those `io_ready` stays low until the device answers, so the processor waits. In simulation, external devices sit at `0x20` to `0x22` (UART), `0x30` to `0x31` (timer) and `0x40` (`SLOW_ECHO`).
4. **Example**: `OUT 0x02, R3` with `R3 = 5B` makes the LEDs show `0101 1011` in the first `MEM_IO` cycle. `OUT 0x40` to `SLOW_ECHO` takes 5 cycles, with 2 waits. An IN from `SLOW_ECHO` takes 10 cycles, with 7 waits.
5. **Waveform** — *Question*: `"Why can one port answer at once while another makes the CPU wait?"`
   - Signals:
     - `io_port` (`bus`) — `Port address`: `02` (LEDs) then `40` (`SLOW_ECHO`).
     - `io_wr` (`bit`) — `Write strobe`: high during each `MEM_IO` transfer.
     - `io_rd` (`bit`) — `Read strobe`: stays `0` during these two `OUT` instructions.
     - `io_ready` (`bit`) — `Ready handshake`: `1` immediately on port `02`; `0, 0, 1` on port `40`.
     - `leds` (`bus`) — `LED output`: latches `5B` after port `02` commits.
   - Spec (`W9.json`): 8 cycles (cycles 0–2 `OUT 0x02, R3`, cycles 3–7 `OUT 0x40`; `commit: [2, 7]`, `loopSeconds: 8`). Callouts at cycle 2 (`Port 02 < 0x20: io_ready = 1 immediately, LEDs become 5B`) and cycle 5 (`Port 40 >= 0x20: io_ready = 0 stalls CPU for 2 cycles`).
   - Text summary: `OUT 0x02 writes 5B to the LEDs in one cycle; OUT 0x40 holds io_ready low for two cycles and completes on the third.`
6. **Read it like this**:
   - Ports below `0x20` answer in the same cycle, so `io_ready` follows the request.
   - Ports from `0x20` upward hold `io_ready` low until the device is ready.
   - While `io_ready` is low, the processor stays in `MEM_IO` and does nothing else.
7. **Details**:
   - For ports below `0x20`, `io_ready` equals the request. For ports from `0x20` upward, `io_ready` is the request ANDed with the device's ready signal.
   - A read of an unmapped port returns `00`, and a write to one is discarded.
   - Board ports: `0x00` switches (read); `0x01` buttons (read, five bits: up, down, left, right, centre); `0x02` LEDs (write); `0x10` seven-segment value (write); `0x11` seven-segment enables (write).
   - In simulation, `SLOW_ECHO` answers after 0 to 7 random stall cycles. The testbench fails if it never stalls (`tb/tb_dsd8_cpu.v`).
   - Source: `rtl/io_bus.v`; `tb/tb_dsd8_cpu.v`; `README` section 9, Figures 9.9 and 9.10.

---

### W10 · `dsd8_cpu` integration · Owner A (Abdul Qadeer), shared

1. **Context**: This card is the whole processor, with the blocks from W1 to W9 wired together. It shows how they run on one timeline.
2. **Function**: Runs one instruction at a time through FETCH, EXECUTE, WRITEBACK or MEM_IO, and counts the cycles.
3. **Explanation**: Every instruction takes three cycles, plus any cycles spent waiting for an I/O device. In the conformance program T34, 241 instructions and 369 wait cycles make 1,092 cycles. Across 59 programs the average is 3.056 cycles per instruction, which is 8.18 MIPS at 25 MHz. Each commit also writes one line to a ten-field retire trace, which the test bench uses.
4. **Example**: Four instructions from the repository's timing trace, on one timeline. `LDI R1, 0x0D` runs in cycles 1 to 3 and writes `R1` in cycle 3. `CMP R2, R5` runs in cycles 16 to 18 and sets flags only. `BEQ 0x00A` runs in cycles 19 to 21, is not taken, and moves the PC to `007`. `JMP 0x004` runs in cycles 28 to 30 and loads `004` into the PC.
5. **Waveform** — *Question*: `"How many cycles does an instruction take?"`
   - Signals:
     - `state` (`bus`) — `FSM stage`: `F / E / WB` for LDI, hatched gap `...`, `F / E / WB` for CMP, `F / E / WB` for BEQ, hatched gap `...`, `F / E / WB` for JMP.
     - `pc` (`bus`) — `Program counter`: `000` (LDI), `...`, `005` (CMP), `006` (BEQ), `...`, `009` (JMP).
     - `retire` (`bit`) — `Commit pulse`: high on the third cycle of each instruction.
     - `rf_we` (`bit`) — `Register write`: high on LDI commit only, low on CMP/BEQ/JMP.
     - `pc_load` (`bit`) — `Jump load`: low on LDI/CMP/BEQ (not taken), high on JMP commit.
   - Spec (`W10.json`): 14 columns representing LDI (1–3), hatched gap (cycles 4–15), CMP (16–18), BEQ (19–21), hatched gap (cycles 22–27), JMP (28–30), `commit: [2, 6, 9, 13]`, `loopSeconds: 10`. Callouts at each commit cycle.
   - Text summary: `LDI at cycles 1 to 3, CMP at 16 to 18, BEQ at 19 to 21 (not taken), and JMP at 28 to 30 (loads 004).`
6. **Read it like this**:
   - Three cycles make one instruction: FETCH, EXECUTE and WRITEBACK. Extra cycles appear only while waiting for I/O.
   - The commit cycle is where a register, the flags or the PC changes.
   - A taken jump changes the PC at its commit, and a branch that is not taken simply moves on to the next address.
7. **Details**:
   - Cycles = `3 × instructions + I/O wait cycles`. T34: `3 × 241 + 369 = 1,092` cycles. T36 runs 51 instructions in 153 cycles.
   - Average CPI `3.056` over 59 programs; `8.18` MIPS at `25` MHz.
   - Simulation runs at 100 MHz, so a cycle is 10 ns there. On the board a cycle is 40 ns (`doc/timing_guide.md`).
   - Source: `rtl/dsd8_cpu.v`; `doc/timing_guide.md`; `README` sections 12 and 14.

---

### W11 · `dsd8_top` board top · Owner C (Afzal Khan)

1. **Context**: The board has a 100 MHz clock, push buttons that bounce, switches, LEDs and a four-digit display. The board top connects all of this to the processor.
2. **Function**: Divides the 100 MHz clock by four to make the 25 MHz processor clock, and cleans the button inputs before the processor reads them.
3. **Explanation**: The processor runs at 25 MHz because the board's 100 MHz clock is divided by four. A pressed button bounces, so its value is accepted only after it has stayed steady for about 10.5 ms. The seven-segment display is multiplexed: it lights one digit at a time, fast enough that all four look steady.
4. **Example**: 100 MHz divided by four gives 25 MHz, so one processor cycle is 40 ns on the board. A bouncing button press is ignored until its level has held steady for about 10.5 ms.
5. **Waveform** — *Question*: `"How does a 100 MHz clock become the 25 MHz core clock?"`
   - Signals:
     - `clk_100` (`bit`) — `Board clock (100 MHz)`: fast square clock ticks.
     - `cpu_clk` (`bit`) — `Core clock (25 MHz)`: one full cycle per four `clk_100` cycles.
     - `btn_raw` (`bit`) — `Raw button (not to scale)`: bounces `0-1-0-1` before settling high.
     - `btn_clean` (`bit`) — `Debounced button`: rises only once after the steady period.
   - Spec (`W11.json`): 16 half-cycles / ticks (`clockNs: 5`, showing 4 `clk_100` cycles per `cpu_clk` cycle; `loopSeconds: 8`), with clear note in waveform caption that the button bounce interval is illustrative and not to scale.
   - Text summary: `clk_100 runs four times faster than cpu_clk; raw changes several times during a press; clean changes once, after the steady period.`
6. **Read it like this**:
   - `cpu_clk` completes one full cycle for every four cycles of `clk_100`.
   - The raw button bounces, but `clean` changes only once the signal has been steady.
   - The timings in Details are real board figures; the bounce drawing is not to scale.
7. **Details**:
   - Core clock: `clk` divided by `CLK_DIV`, with `CLK_DIV = 4`, which gives 25 MHz.
   - Debouncer: five buttons, each with a `2^20`-cycle counter, about `10.5 ms` at 100 MHz.
   - Seven-segment driver: a 17-bit refresh counter. Its top two bits pick the digit, so each digit lasts `2^15` cycles, about `0.33 ms`, and the full four-digit scan takes `2^17` cycles, about `1.31 ms`.
   - Board top ports: `0x00` switches, `0x01` buttons, `0x02` LEDs, `0x10` segment value, `0x11` segment enables.
   - FPGA size: `dsd8_top` uses `238 LUTs`, `1.1 %`.
   - Source: `rtl/dsd8_top.v`; `rtl/btn_debounce.v`; `rtl/seg7_driver.v`; `README` sections 5, 9 and 18.

---

### W12 · `rsa_enclave` · Owner A (Abdul Qadeer)

1. **Context**: The enclave is a small coprocessor for RSA, so the CPU never does the modular arithmetic itself. It writes a message and a command to ports, then reads back the result.
2. **Function**: Holds the message, the keys and the result, starts the engine on command, and keeps the CPU waiting until the result is ready.
3. **Explanation**: To encrypt, the CPU writes the message to port `0x50` and the command `1` to port `0x58`. The enclave starts the exponentiation engine. The CPU's read of the result at port `0x5A` is held with `io_ready` low until the engine finishes, so the program does not have to poll. In DEBUG mode that read never waits, and the program polls the STATUS port instead. A command sent while the engine is busy is refused with an error.
4. **Example**: With the toy key from the wave guide, `N = 33`, `E = 3` and `D = 7`, `OUT 0x50` with `05` is followed by `OUT 0x58` with `01`, which is ENCRYPT. `IN R2, 0x5A` then waits about 304 cycles and reads `1A`, which is `26`. That is `5` cubed, `125`, and `125 = 3 × 33 + 26`.
5. **Waveform** — *Question*: `"What does the CPU do while the engine works?"`
   - Signals:
     - `io_wr` (`bit`) — `Port write strobe`: pulses for `OUT 0x50` (`05`) and `OUT 0x58` (`01`).
     - `io_wdata` (`bus`) — `Port write / read data`: `05` (MSG), `01` (CTRL), then `1A` when `RES` completes.
     - `busy` (`bit`) — `Enclave busy (STATUS[0])`: stays high across the ~304-cycle wait.
     - `io_rd` (`bit`) — `Result read strobe`: asserted for `IN R2, 0x5A`.
     - `io_ready` (`bit`) — `Ready handshake`: stays `0` while `busy = 1`, rises when engine finishes.
     - `cpu_stage` (`bus`) — `Processor stage`: `MEM_IO*` during the stall, then `MEM_IO` commit (`R2 <- 1A`).
   - Spec (`W12.json`): 10 representative phases (including compressed `...304 wait cycles...` band; `commit: [0, 2, 8]`, `loopSeconds: 9`).
   - Text summary: `Two ordinary OUT instructions start the engine; busy stays high for about 304 cycles; the IN waits in MEM_IO until io_ready rises, and then R2 holds 1A.`
6. **Read it like this**:
   - The CPU uses only ordinary `OUT` and `IN` instructions. The enclave does the rest.
   - `busy` stays high for the whole calculation, and `io_ready` stays low for the same time.
   - When `io_ready` rises, the `IN` finishes and `R2` holds `1A`.
7. **Details**:
   - Key ports, each value 16 bits with the low byte first: `MSG` `0x50` and `0x51`; `N` `0x52` and `0x53`; `E` `0x54` and `0x55`; `D` `0x56` and `0x57`, which is write-only in SECURE mode.
   - `CTRL` `0x58`: `1` is `ENCRYPT` (message to the power `E` modulo `N`); `2` is `DECRYPT` (power `D`); `3` is `ENCRYPT_PEER` (peer's exponent, modulo peer's modulus). Bit 7 is `LOCK`.
   - `RES` `0x5A` and `0x5B` hold the result. `PN` `0x5C` and `0x5D` hold the peer's modulus. `PE` `0x5E` and `0x5F` hold the peer's exponent.
   - `STATUS` `0x59`: bit 0 `busy`, bit 1 `done`, bit 2 `error`, bit 3 `locked`, bit 4 `debug mode`.
   - Error codes: `1` modulus below 2; `2` message not below the modulus; `3` command while busy; `4` key write while locked; `5` debug access in SECURE mode; `6` deposit while running.
   - Source: `rtl/rsa_enclave.v` (about 400 lines); `doc/security_enclave.md`; `doc/rsa_wave_guide.md`, views 1 and 4.

---

### W13 · `rsa_modexp` · Owner B (Hitesh Kumar)

1. **Context**: This is the engine that does the real RSA work. It raises a message to a power modulo `N`, one bit of the exponent at a time.
2. **Function**: Computes the message to the power `E` (or `D`) modulo `N`, using square-and-multiply with a bit-serial modular multiply.
3. **Explanation**: Each exponent bit costs one squaring, `b = b × b modulo N`. A bit that is `1` also costs one multiply, `res = res × b modulo N`. Each multiply runs one step per bit of its operand, 16 steps in all, so a whole encryption takes hundreds of cycles. The toy key below keeps the arithmetic small enough to follow by hand.
4. **Example**: `Enc(5)` with `E = 3` and `N = 33`. The first two exponent bits are `1`, and the rest are `0`. `res` goes `1`, then `5`, then `26` (`0x1A`). `b` goes `5`, then `25`, then `31`. A single multiply, `1 × 5 modulo 33`, moves its accumulator `r` through `0`, `1`, `2` and `5`. Decrypting with `D = 7` gives `26` to the power `7`, modulo `33`, which is `5`.
5. **Waveform** — *Question*: `"How are the keys encrypted?"` *(visually distinct bit-serial arithmetic layout)*
   - Signals:
     - `exp_bit` (`bit`) — `Exponent bit`: `1`, `1`, then `0` for the remaining 14 steps.
     - `bits_left` (`bus`) — `Exponent bits left`: `16`, `15`, `14`, `13..1`, `0`.
     - `res` (`bus`) — `Running result`: `0001` -> `0005` -> `001A` -> stays `001A` for steps 14..0.
     - `b` (`bus`) — `Squared base`: `0005` -> `0019` (25) -> `001F` (31) -> continuing squares.
     - `r_partial` (`bus`) — `Bit-serial multiply r`: `0`, `1`, `2`, `5` (during step 16's `1 × 5 mod 33`).
   - Spec (`W13.json`): 10 phases showing step 16 bit-by-bit (`r_partial` `0 -> 1 -> 2 -> 5`), step 15 (`res` becomes `001A`, `b` becomes `001F`), and compressed steps 14..1 (`exp_bit = 0`, `res` constant at `001A`), `loopSeconds: 10`.
   - Text summary: `After two steps res is 001A, which is 26; the other 14 steps only square b, so res stays at 001A.`
6. **Read it like this**:
   - `exp_bit` decides whether a multiply joins the squaring in that step.
   - `res` reaches `1A` (`26`) after the two `1`-bits. The other 14 steps only square `b`, so `res` does not change.
   - `r_partial` shows one multiply in progress: `0`, `1`, `2`, `5` for `1 × 5`.
7. **Details**:
   - Cycle count: `16 + 16 × (16 + number of 1-bits) + 2`. For `E = 3`, with two `1`-bits, that is `306` cycles. For `D = 7`, with three `1`-bits, it is `322` cycles. The worst case, `E = FFFF`, is `530` cycles, the documented maximum.
   - At 25 MHz on the board, `306` cycles take `12.2 µs` and `530` cycles take `21.2 µs` (`doc/rsa_wave_guide.md`).
   - For `E = 3`, the last 14 steps, which are `238` of the `306` cycles, cannot change `res`. This is a design note, not a feature.
   - Key A's public exponent is `17`, written `0x0011`.
   - Source: `rtl/rsa_modexp.v`; `doc/rsa_wave_guide.md`, sections 2 and 3; `README` section 6.

---

### W14 · `dsd8_secure_top`, the two-processor protocol · Owners A, B and C

1. **Context**: Two processors, each with an enclave, share one mailbox. Before any data moves, each side must show that it holds the other's key, and this card shows that exchange from start to finish.
2. **Function**: Runs the key check between the two enclaves over the mailbox, and only then carries encrypted data.
3. **Explanation**: The public keys cross in plain text. B sends a challenge encrypted under A's public key. A decrypts it and returns its answer encrypted under B's public key, and B compares that answer with its challenge. If the keys match, B sends the token `0x600D` under A's key; if not, it sends `0x0BAD`. The channel opens only when the verdict decrypts to `0x600D`, and after that each data word is encrypted with the other side's public key.
4. **Example**: CPU A writes `"DS"` (`0x4453`) to its enclave. Enclave A encrypts it with B's public key into `0x6E34`, the mailbox carries `6E` and then `34`, and enclave B decrypts it back to `0x4453` for CPU B. The pair `"DS"` and `"D8"` (`4453 4438`) travels from A to B as `6E34 37F1`. The pair `"OK"` and `"!!"` (`4F4B 2121`) travels from B to A as `B47C 40B0`.
5. **Waveform** — *Question*: `"How do the two processors communicate?"` *(visually distinct multi-lane protocol ladder)*
   - Signals (5 lanes, top to bottom):
     - `cpu_a` (`bus`) — `CPU A`: sends `N_A, E_A`, decrypts challenge, writes `"DS" (4453)`, `"D8" (4438)`, receives `"OK"`, `"!!"`.
     - `enclave_a` (`bus`) — `Enclave A`: `Dec_A(ch)`, `Enc_B(x)`, `Dec_A(600D)`, `Enc_B(4453)=6E34`, `Enc_B(4438)=37F1`, `Dec_A(B47C)=4F4B`.
     - `mailbox_ab` (`bus`) — `Mailbox A -> B`: `N_A, E_A` (plain), `Enc_B(x)`, `6E, 34`, `37, F1`.
     - `mailbox_ba` (`bus`) — `Mailbox B -> A`: `N_B, E_B` (plain), `Enc_A(ch)`, `Enc_A(600D)`, `B4, 7C`, `40, B0`.
     - `enclave_b` (`bus`) — `Enclave B`: `Enc_A(ch)`, `Dec_B(reply)`, `Enc_A(600D)`, `Dec_B(6E34)=4453`, `Enc_A(4F4B)=B47C`.
     - `cpu_b` (`bus`) — `CPU B`: receives `N_A, E_A`, checks `y == ch`, opens channel (`600D`), shows `"DS" "D8"`, sends `"OK" "!!"`.
   - Spec (`W14.json`): 9 protocol phases (`Keys`, `Challenge B->A`, `Decrypt/Reply A->B`, `Verify & Verdict 600D`, `Data A->B "DS" 6E34`, `Data A->B "D8" 37F1`, `Data B->A "OK" B47C`, `Data B->A "!!" 40B0`, `Halted`), `commit: [3]`, `loopSeconds: 11`.
   - Text summary: `The keys cross in plain text; the challenge, reply and verdict follow in order; the verdict 600D opens the channel; the data travels as ciphertext.`
6. **Read it like this**:
   - The mailbox lane carries one byte at a time, so each 16-bit value takes two bytes.
   - The verdict `600D` opens the channel, and `0BAD` keeps it shut.
   - Data is ciphertext on the mailbox lane and plain text only inside each CPU.
7. **Details**:
   - With both keys right the first time, the mailbox carries `22` bytes.
   - The full key check and data exchange takes `5,392` cycles, which is `215.68 µs` at 25 MHz, with `14` RSA operations.
   - The low byte of `D` is entered on switches. Processor A uses `SW0` to `SW7`, with the correct value `0x71`. Processor B uses `SW8` to `SW14`, with the correct value `0x2B`. `BTNC` retries the check. With a wrong byte, B answers `Enc_A(0x0BAD)` and the board shows `EE`.
   - Source: `doc/security_enclave.md`; `README` section 6; `rtl/dsd8_secure_top.v`; `fpga/basys3_secure.xdc` for the switch pins.

---

### W15 · `cpu_mailbox` · Owner C (Afzal Khan)

1. **Context**: The mailbox is the only wire between the two processors. It carries one byte at a time in each direction.
2. **Function**: Holds one byte per direction, with status flags. A write goes in only when that direction's slot is empty, and reading the byte frees the slot.
3. **Explanation**: Each side has three ports at the mailbox base address: `TX`, where a write sends a byte; `RX`, where a read collects the byte from the other side; and `STATUS`, which holds the flags. The mailbox never makes the CPU wait. If a CPU writes while its slot is still full, the byte is refused and a sticky overflow flag is set. The flag stays set until reset.
4. **Example**: A writes `6E`, then `34`, the two bytes of the ciphertext for `"DS"`. When B reads `RX`, the slot empties and A's next write is accepted. A write into a slot that is still full is refused, and `overflow` goes high.
5. **Waveform** — *Question*: `"How does one byte get from A to B?"` *(visually distinct dual-sequence handshake & overflow layout)*
   - Signals:
     - `a_tx_wr` (`bit`) — `A TX write strobe`: pulses for `6E`, `34`, and an extra write while full.
     - `ab_data` (`bus`) — `Byte on A->B wire`: `6E`, then `34` (rejected write does not overwrite `34`).
     - `b_rx_valid` (`bit`) — `B rx_valid flag`: rises when `6E` lands, falls when B reads `RX`, rises when `34` lands.
     - `b_rx_rd` (`bit`) — `B RX read strobe`: empties the slot after `6E`.
     - `a_tx_full` (`bit`) — `A tx_full flag`: mirrors `b_rx_valid`.
     - `a_overflow` (`bit`) — `Sticky overflow`: stays `0` through `6E` and `34`, goes `1` when A writes into the full slot.
   - Spec (`W15.json`): 10 cycles showing normal `6E` write -> B `RX` read -> `34` write (`overflow = 0`), followed by a refused write while `tx_full = 1` (`overflow = 1`), `commit: [1, 3, 5, 8]`, `loopSeconds: 9`.
   - Text summary: `The normal sequence delivers 6E and then 34 with overflow low; the refused write sets overflow high.`
6. **Read it like this**:
   - `tx_full` high means the slot is occupied, so a write must wait until it is low.
   - `rx_valid` rises on the other side when a byte lands, and reading `RX` empties the slot.
   - `overflow`, once set, stays high until reset.
7. **Details**:
   - Base address `0x60`. Offsets: `+0` is `TX`, a write; `+1` is `RX`, a read, which returns `00` when no byte is waiting; `+2` is `STATUS`, a read.
   - `STATUS` bits: bit 0 `rx_valid`, bit 1 `tx_full`, bit 2 `overflow`.
   - Reads never stall, and the port is always ready.
   - Processors A and B use the same port numbers on their own buses. Each side's `TX` feeds the other side's `RX`.
   - Source: `rtl/cpu_mailbox.v`; `doc/security_enclave.md`; `README` section 6.

---

### W16 · `hardware debugger` · Owner A (inside `rsa_enclave`)

1. **Context**: DEBUG mode lets the operator stop the RSA engine partway through a calculation, look inside it, step it forward and resume it.
2. **Function**: Halts, single-steps, sets breakpoints and watchpoints on the engine, shows its internal registers, and runs a built-in self-test.
3. **Explanation**: The debugger sits inside the enclave and is available only when the mode selector chose DEBUG at boot. A breakpoint on an exponent bit freezes every engine register, a step advances the engine one cycle, and a resume runs it to the end. The CPU reads an internal register one byte at a time through a register-select port. The built-in self-test runs eight known vectors, and fault injection checks that it catches a broken engine.
4. **Example**: The message `0x4A0B`, with `E = 17` (`0x0011`) and `N = 0xEC4B`. `BP_BIT = 8` halts the engine when eight exponent bits are left, and `res` is held at `0x8404`. Three `STEP` commands move `dbg_cycles` from `168` to `171`. `RESUME` runs the calculation to its end, which gives the result `0x8404` after `305` busy cycles in all.
5. **Waveform** — *Question*: `"What happens at a breakpoint, a step and a resume?"`
   - Signals:
     - `dbg_halted` (`bit`) — `Debugger halted`: rises at breakpoint (`bits_left == 8`), falls on `RESUME`.
     - `dbg_hold` (`bit`) — `Engine freeze (hold)`: high while halted, drops for one clock on each `STEP`.
     - `res` (`bus`) — `Engine res`: frozen at `8404` while halted, finishes with `8404`.
     - `dbg_cycles` (`bus`) — `Busy cycle count`: `167`, `168` (frozen), `169` (step 1), `170` (step 2), `171` (step 3), `...`, `305`.
     - `busy` (`bit`) — `Engine busy`: stays `1` until `305` cycles complete, then drops to `0`.
   - Spec (`W16.json`): 10 cycles (running -> breakpoint hit -> halted -> STEP 1 -> STEP 2 -> STEP 3 -> RESUME -> finish at 305 cycles; `commit: [1, 3, 4, 5, 9]`, `loopSeconds: 9`).
   - Text summary: `The breakpoint halts the engine with res at 8404; each step adds one to dbg_cycles, from 168 to 171; resume finishes with 8404 after 305 busy cycles.`
6. **Read it like this**:
   - `dbg_halted` and `dbg_hold` rise together at the breakpoint, and `res` stops changing.
   - Each `STEP` moves `dbg_cycles` on by exactly one: `168`, `169`, `170`, `171`.
   - `RESUME` lets the engine finish, and the result `8404` appears after `305` busy cycles in all.
7. **Details**:
   - Debugger ports: `DBG_CTRL` `0x70` (bit 0 `HALT`, bit 1 `RESUME`, bit 2 `STEP`, bit 3 `RUN_BIST`, bit 4 `CLEAR_TRACE`, bit 5 `DEPOSIT`, bit 6 `CLEAR_ERR`); `DBG_STATUS` `0x71`; `BP_CTRL` `0x72` (bit 0 breakpoint on exponent bit, bit 1 watchpoint on `res`, bit 4 fault injection); `BP_BIT` `0x73`; `WP` `0x74` and `0x75`; `REG_SEL` `0x76`; `REG` `0x77` and `0x78`; `TRACE_IDX` `0x79`; `TRACE` `0x7A` and `0x7B`; `TRACE_CNT` `0x7C`; `BIST_PASS` `0x7D`; `BIST_FAIL` `0x7E`; `ERR_CODE` `0x7F`.
   - In DEBUG mode the `RES` read never waits, so the program polls `STATUS` instead.
   - The self-test runs eight vectors: key A encrypt and decrypt, key B encrypt and decrypt, an exponent of `FFFF`, an exponent with only its top bit set (`8000`), a `0x8001` modulus, and an illegal modulus.
   - A complete eight-check debug session takes `9,093` cycles.
   - Source: `rtl/rsa_enclave.v`; `tb/tb_rsa_debug.v`; `doc/rsa_wave_guide.md`, views 5 to 7; `doc/security_enclave.md`.

---

## 6. Visual & Interaction Checklist (Stage 2 Targets)

- **Light / Dark theme**: Light default (`#FFFFFF` / `#F6F4F4` / `#151213` / `#6B6365` / `#7A1E2E`), Dark (`#0B0909` / `#161213` / `#F4F1F1` / `#A39A9C` / `#C0586C`), Champagne (`#B89A6A`) for thin rules, small labels, section numbers `01`–`05`, and waveform bus values. 600 ms cross-fade, `localStorage` wrapped in `try`/`catch`.
- **Translucent glass**: 60–75% fill (`rgba(255,255,255,0.65)` light, `rgba(22,18,19,0.6)` dark) with `backdrop-filter: blur(20px) saturate(140%)`, 1 px hairline (`rgba(21,18,19,0.08)` / `rgba(255,255,255,0.08)`), soft shadow, and solid fallback for browsers without `backdrop-filter`.
- **Typography**: `Cormorant Garamond` (or `Playfair Display`) headings, `Inter` body/UI (17–18 px, ~68 ch measure), `JetBrains Mono` for code/hex/signals/waveform labels via Google Fonts.
- **Buttons**: Round pill (`border-radius: 999px`), pointer-origin fill sweep, 2 px lift, max 6 px magnetic follow, 0.97 press scale + click-origin ripple, burgundy selected ring, visible keyboard focus ring.
- **Motion & Accessibility**: `cubic-bezier(0.22, 1, 0.36, 1)`, 0.9 s reveal with 100 ms stagger (no bounce), 24 px rise-in once per element, pinned horizontal scroll for Development Flow, `IntersectionObserver` + `visibilitychange` pausing for waveforms, and full `prefers-reduced-motion` disablement (still waveforms with all callouts visible, no parallax/loops/magnetic effects).

---

## 7. Questions for Approval Before Stage 2

Please confirm the following four items so I can begin Stage 2:

1. **Team photo mapping**: You uploaded three portraits (`media_1797004239644_d8352815.jpg`, `media_1797004239666_e752df97.jpg`, `media_1797004239674_9b5c3c16.jpg`). Which image belongs to each member (`abdul-qadeer.jpg`, `hitesh-kumar.jpg`, `afzal-khan.jpg`)?
   - Photo 1 (`d8352815`): young man outdoors in a black blazer and white collared shirt
   - Photo 2 (`e752df97`): young man indoors in a black blazer and black shirt
   - Photo 3 (`9b5c3c16`): young man smiling against a white wall in a dark navy/black shirt
2. **Hero board image**: Do you have your own photograph of the Basys 3 board to place at `portfolio/assets/hero-board.jpg`, or should I download an official Digilent Basys 3 product photo (checking its licence first and crediting Digilent in the footer)?
3. **Results section**: Should I keep Section `05 · Results` (which repeats the key numbers from the hero/README as 14 cards), or omit/merge it?
4. **Demo video link**: The current link (`https://drive.google.com/drive/folders/1eSuFnRXSDZH_sQooMQzNPxI4v5sufKBK?usp=drive_link`) opens a Google Drive folder rather than a single video file. Should I keep the folder URL as-is for the "Demo video" button and footer link, or do you have a specific file link inside that folder you want me to use?
