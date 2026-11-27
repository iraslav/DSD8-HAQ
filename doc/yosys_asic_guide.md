# Yosys, hierarchy and RTL-to-GDSII for DSD-8

Two parts:

1. **Yosys**: design hierarchy, schematics of the modules, gate counts and the
   FPGA resources of both board tops. Runs on Windows.
2. **RTL to GDSII**: the processor core `dsd8_cpu` turned into a real chip
   layout in the open SkyWater 130 nm process (Yosys, then OpenROAD, then
   KLayout). Runs in Linux (WSL on Windows).

Every number below was produced by these scripts on the current repository.

---

## Part 1: Yosys

### What Yosys does here

| Script | What it shows |
|---|---|
| `synth/1_hierarchy.ys` | `hierarchy -check -top`: elaborates the design, checks that every module exists and every port connects, prints the module tree with instance counts, and draws block diagrams |
| `synth/2_rtl_schematics.ys` | `proc; opt; show`: the RTL schematic of each core module (adders, multiplexers, flip-flops, comparators) |
| `synth/3_generic_synth.ys` | `synth`: technology-independent gates (AND, OR, MUX, DFF) per module and in total |
| `synth/4_fpga_artix7.ys` | `synth_xilinx -family xc7`: the real Basys 3 resources (LUTs, flip-flops, carry chains, LUT-RAM) |

### Step by step on Windows

1. Download the **OSS CAD Suite** for Windows (contains Yosys, Icarus Verilog,
   GTKWave): <https://github.com/YosysHQ/oss-cad-suite-build/releases> →
   `oss-cad-suite-windows-x64-<date>.exe`. Run it and extract to `C:\oss-cad-suite`.
2. (Optional, for PNG schematics) install Graphviz: `winget install graphviz`,
   or the installer from <https://graphviz.org/download/>.
3. Open a Command Prompt and type:

   ```bat
   C:\oss-cad-suite\environment.bat
   cd /d D:\DSD8-HAQ
   run_yosys.bat
   ```

4. Results are in `build\yosys\`: `yosys_summary.txt`, the statistics files and
   the schematics (`*.dot`, and `*.png` if Graphviz is installed).

**Interactive, in front of sir** (shows a schematic window):

```text
C:\oss-cad-suite\environment.bat
cd /d D:\DSD8-HAQ\build\yosys
yosys
yosys> script ../../synth/read_rtl.ys
yosys> hierarchy -check -top dsd8_top
yosys> stat -top dsd8_top
yosys> proc; opt
yosys> show prog_counter
yosys> show alu
```

The design reads `program.hex` while elaborating `instr_memory`; `run_yosys.bat`
copies it into `build\yosys` first, so run that once before the interactive
session. In Linux or WSL the same is `bash synth/run_yosys.sh`.

### Results

**Design hierarchy** (`stat -top`):

```text
dsd8_top                      dsd8_secure_top
  instr_memory                  instr_memory x2
  btn_debounce                  btn_debounce
  seg7_driver                   cpu_mailbox
  dsd8_cpu                      rsa_enclave x2
    alu                           rsa_modexp
    control_unit                seg7_driver
    data_memory                 dsd8_cpu x2  (same 7 submodules)
    flags_reg                   io_bus x2
    instr_decoder
    prog_counter
    register_file
  io_bus
```

![dsd8_cpu block diagram](yosys_asic/1_blocks_dsd8_cpu.png)

*`show dsd8_cpu`: the integration level, each submodule a box with its ports,
plus the glue logic (write-back mux, read-port-2 select, IN/OUT qualification).*

![prog_counter RTL schematic](yosys_asic/2_rtl_prog_counter.png)

*`show prog_counter`: one 9-bit adder (+1), one 2-way multiplexer (load the
branch address), one 9-bit flip-flop with enable (`pc_en`) and synchronous
reset (`rst_n`). This is exactly the RTL, recognised by Yosys.*

Also generated: `2_rtl_alu.png` (one 9-bit `$add` shared by ADD/SUB/CMP, the
`b_eff` inverter and the result mux), `2_rtl_flags_reg.png`,
`2_rtl_control_unit.png`, `2_rtl_register_file.png`, `2_rtl_instr_decoder.png`
(wires only: the decoder is pure field slicing, 0 cells).

**Gates per module** (generic `synth`):

| Module | Cells | Flip-flops | Comment |
|---|---|---|---|
| data_memory | 4 648 | 2 048 | 256 × 8 bits; dominates the core |
| btn_debounce | 413 | 115 | 5 buttons × 20-bit counters + synchronisers |
| alu | 220 | 0 | combinational, one 9-bit adder |
| register_file | 207 | 64 | 8 × 8 bits + two read multiplexers |
| seg7_driver | 119 | 17 | refresh counter |
| dsd8_cpu (glue) | 104 | 0 | write-back mux, ra2 select, retire |
| control_unit | 103 | 5 | 3-bit state + taken logic |
| io_bus | 101 | 24 | LEDs, 7-seg value and enable registers |
| instr_memory | 40 | 0 | ROM of the loaded program (T36: 12 words) |
| prog_counter | 38 | 9 | |
| flags_reg | 4 | 4 | Z N C V |
| instr_decoder | 0 | 0 | wires only |

**FPGA (Basys 3, Artix-7 xc7a35t)** with `synth_xilinx`:

| Top | LUTs | Flip-flops | CARRY4 | LUT-RAM |
|---|---|---|---|---|
| dsd8_top | 238 (1.1 % of 20 800) | 236 (0.6 %) | 34 | 8 × RAM256X1S (the data memory) |
| dsd8_secure_top | 2 806 (13.5 %) | 1 445 (3.5 %) | 146 | 16 |

On the FPGA the data memory maps into 8 LUT-RAMs instead of 2 048 flip-flops.
The two RSA enclaves are about ten times larger than the processor.

---

## Part 2: RTL to GDSII (SkyWater 130 nm)

### The flow

| Step | Tool | Script | What happens |
|---|---|---|---|
| 1 Synthesis | Yosys + ABC | `asic/synth.tcl` | RTL → netlist of real sky130 standard cells (`sky130_fd_sc_hd`), mapped with the cell library's timing and area |
| 2 Floorplan | OpenROAD | `asic/flow.tcl` | die and core size for 40 % utilisation, cell rows, routing tracks, tap and end-cap cells |
| 3 Power grid | OpenROAD pdngen | | VPWR/VGND rails on met1, stripes on met4 and met5 |
| 4 Pins | OpenROAD | | 114 I/O pins on the core edge (met2 / met3), each with an input or output buffer |
| 5 Placement | OpenROAD (RePlAce, OpenDP) | | global placement, buffering, legal detailed placement |
| 6 Clock tree | OpenROAD (TritonCTS) | | buffered tree from `clk` to all 2 130 flip-flops |
| 7 Routing | OpenROAD (FastRoute, TritonRoute) | | global then detailed routing on met1–met5, DRC-clean |
| 8 Reports | OpenSTA in OpenROAD | `asic/reports.tcl` | setup/hold timing, power, clock skew, area |
| 9 GDSII | KLayout | `asic/def2gds.py` | routed DEF + standard-cell GDS → `dsd8_cpu.gds` |
| 10 Check | Icarus | `asic/gate_sim.py` | runs conformance programs on the **routed netlist** and compares with the golden trace |

These are the same steps OpenLane automates; here each step is a short,
readable script, which makes them easy to explain one by one.

**What is synthesised:** `dsd8_cpu`, the processor core, including the data
memory. The instruction memory is outside the core (it is the program, a ROM),
so it stays a port interface, as in the spec.

### Results

| Quantity | Value |
|---|---|
| Standard cells after synthesis | 6 736 (2 130 flip-flops, 2 115 two-input multiplexers) |
| Cell area | 91 859 µm² after synthesis; 98 536 µm² after buffering and clock tree |
| Die | 503.2 × 503.2 µm = 0.253 mm², 43 % of the core filled with logic, rest filler |
| Clock tree | 511 clock buffers, skew 0.08 ns |
| Wiring | about 289 mm of wire, about 60 000 vias, **0 routing DRC violations** |
| Timing at 50 MHz (20 ns) | no violations; worst setup slack 6.54 ns, worst hold slack 0.44 ns |
| Critical path | 13.46 ns including 4 ns input and 4 ns output budgets → about 74 MHz |
| Power at 50 MHz | 8.0 mW (57 % in the flip-flops, 43 % in combinational logic and clock buffers; default switching activity) |
| Gate-level simulation of the routed netlist | 42 / 59 programs identical to the golden trace (see below) |

![layout, routing layers](yosys_asic/layout_routing.jpg)

*The routed chip with only metal 2–5 shown: vertical met2 and horizontal met3
signal wires, the met4 (vertical) and met5 (horizontal) power stripes, and the
pins on the edges.*

![layout zoomed to 15 um](yosys_asic/layout_zoom15um.jpg)

*Zoomed to 15 × 15 µm: standard-cell rows with their power rails, the cells'
polysilicon and diffusion, and the met1/met2 wires connecting them.*

Also in `doc/yosys_asic/`: `layout_full.jpg` (all layers) and
`layout_zoom60um.jpg`.

### A real finding from the gate-level simulation

17 of the 59 programs differ, and **all of them load from a data-memory address
before storing to it** (T09, T10, T11, T14, T31, T33, X02 and the ten random
programs). In the routed netlist the 256 × 8 data memory is 2 048 flip-flops
with no reset, so they power up unknown (X). The RTL's `initial` block that
clears the memory (design decision D3) works in simulation and on the FPGA,
where the bitstream initialises RAM, but **not in silicon**. Every program that
does not read uninitialised memory, including multiply, popcount, bubble sort,
the branches, the ALU corners and the slow I/O handshake, matches the golden
trace exactly. For a chip, `data_memory` would need a reset-driven clear (the
frozen port list has no reset) or the program would clear memory at boot
(a 4-instruction loop run 256 times, about 3 000 cycles). This is a good example of how FPGA and ASIC
targets differ.

### Bottleneck shown by the layout

The data memory is 2 048 of the 2 130 flip-flops and about three quarters of
the cell area (2 048 × 21.3 µm² flip-flops plus their write multiplexers); it is
also why the clock tree needs 511 buffers and why most of the power is in
flip-flops. A real chip would build it as a memory macro (an OpenRAM SRAM or a
latch-based RAM) instead of 2 048 flip-flops.

### Step by step: run it yourself (Windows, using WSL)

1. **Install Ubuntu 24.04 in WSL** (PowerShell as administrator, then reboot):

   ```powershell
   wsl --install -d Ubuntu-24.04
   ```

2. **In the Ubuntu terminal, install the tools** (about 1.5 GB, 15–30 minutes):

   ```bash
   sudo apt update
   sudo apt install -y yosys klayout iverilog graphviz python3 xvfb curl bzip2
   cd ~ && curl -L https://conda.anaconda.org/conda-forge/linux-64/micromamba-2.10.0-0.tar.bz2 | tar -xj bin/micromamba
   export MAMBA_ROOT_PREFIX=~/mamba
   ~/bin/micromamba create -y -p ~/eda -c litex-hub -c conda-forge openroad open_pdks.sky130a
   echo 'export PDK=~/eda/share/pdk/sky130A; export PATH=$PATH:~/eda/bin' >> ~/.bashrc
   source ~/.bashrc
   ```

   This installs OpenROAD and the SkyWater 130 nm PDK; Yosys 0.33, KLayout and
   Icarus come from Ubuntu. (This is the combination tested above.)

3. **Run the flows** (your D: drive is `/mnt/d` in WSL):

   ```bash
   cd /mnt/d/DSD8-HAQ
   bash synth/run_yosys.sh      # Part 1, about 30 s
   bash asic/run_asic.sh        # Part 2, about 8 minutes
   ```

   If bash reports `$'\r': command not found`, the scripts got Windows line
   endings: run `sed -i 's/\r$//' synth/*.sh asic/*.sh` once.

4. **Open the chip**:

   ```bash
   klayout build/asic/dsd8_cpu.gds -l asic/sky130A.lyp
   ```

   On Windows you can also install KLayout natively from <https://www.klayout.de/build.html>,
   then **File → Open** `build\asic\dsd8_cpu.gds` and **File → Load Layer
   Properties** `asic\sky130A.lyp`.

Outputs in `build/asic/`: `dsd8_cpu.gds` (the GDSII), `dsd8_cpu.def`,
`dsd8_cpu_final.v` (routed netlist), `synth_stat.txt`, `timing_setup.txt`,
`timing_hold.txt`, `timing_summary.txt`, `fmax.txt`, `power.txt`,
`clock_skew.txt`, `layout_*.png`, and the logs `synth.log`, `flow.log`.

### Showing it in front of sir

1. `run_yosys.bat` (or the interactive commands above) → read the hierarchy
   from `yosys_summary.txt`, open `2_rtl_prog_counter.png`: "Yosys recognised our
   RTL as an adder, a mux and an enabled register: the hardware we described."
2. Open `4_fpga_dsd8_top.txt` → "On the Basys 3 the core uses 238 LUTs and
   236 flip-flops, 1 % of the chip."
3. Open `build/asic/synth_stat.txt` → "Mapped to SkyWater 130 nm: 6 736 cells,
   0.092 mm² of cells."
4. Open the GDS in KLayout, zoom from the whole die into one cell →
   "0.25 mm² die, routed on five metal layers with zero DRC violations, meets
   50 MHz with 6.5 ns slack."
5. Show the gate-level simulation output and explain the 17 uninitialised-
   memory programs (the finding above).

### Likely questions

| Question | Answer |
|---|---|
| What does `hierarchy -check` do? | Elaborates from the top module, resolves every instance and parameter, and fails if a module is missing or a port does not exist. |
| Difference between `synth`, `synth_xilinx` and the sky130 synthesis? | `synth` maps to generic gates; `synth_xilinx` maps to the FPGA's LUTs, flip-flops and carry chains; the ASIC flow maps to a real standard-cell library with `dfflibmap` (flip-flops) and `abc -liberty` (logic), using the cells' area and delay. |
| What is GDSII? | The file format a foundry manufactures from: polygons on numbered layers (diffusion, poly, contacts, metals, vias). |
| Why 2 130 flip-flops? | 2 048 for the 256 × 8 data memory, 64 for the register file, 9 PC, 3 FSM state, 4 flags and the I/O-side registers. |
| What is clock tree synthesis? | One `clk` pin cannot drive 2 130 flip-flops; CTS builds a balanced tree of buffers so the clock arrives at every flip-flop at nearly the same time (skew 0.08 ns here). |
| What does slack mean? | Required time minus arrival time. Positive = the path is fast enough; 6.54 ns of setup slack at a 20 ns clock. |
| Why 40 % utilisation? | Leaves room for buffers, the clock tree and routing; higher utilisation makes routing congested. |
| Is the chip DRC-clean? | The detailed router reports 0 violations of its routing rules. A full foundry sign-off DRC (KLayout or Magic sky130 deck) and LVS would be the next steps. |
