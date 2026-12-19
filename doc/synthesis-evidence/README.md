# Base DSD-8 synthesis evidence

Source snapshot: `d1f8e02`, base board top `dsd8_top`, program ROM initialized
with `T36_multiply`, Yosys 0.52 (`fee39a328`). Regenerate with
`python scripts/report_yosys.py` (also runs in the VS Code terminal on Windows
when Python, Yosys with Xilinx support, and Graphviz are on PATH).

| File | What it proves |
|---|---|
| [PC schematic](../img/yosys-review/pc-rtl.svg) | After `proc; opt`, a single word-level 9-bit enabled register, incrementer and branch mux implement the PC. |
| [CPU hierarchy](../img/yosys-review/cpu-hierarchy.svg) | Elaborated core interconnection. Open at full size; it is not a physical routing view. |
| [Memory before mapping](../img/yosys-review/data-memory-rtl.svg) · [word-level stats](data-memory-before.txt) | Yosys collected a 256 × 8 logical memory (`$mem_v2`) with write control muxes. The collected JSON reports one unclocked read port and one clocked write port. |
| [Generic stats](generic-stats.txt) | The same 256 × 8 memory becomes 2,048 enabled bit registers and selection logic without an FPGA RAM mapping. |
| [One RAM slice](../img/yosys-review/data-memory-bit0.svg) · [all slices](../img/yosys-review/data-memory-mapped.svg) · [mapped memory stats](artix7-memory-stats.txt) | An actual Yosys schematic after an isolated Artix-7 mapping: one panel per data bit, eight `RAM256X1S` primitives in total. |
| [Full Artix-7 stats](artix7-stats.txt) | 298 `LUT1`–`LUT6` primitives, 236 FF (235 `FDRE` + 1 `FDSE`), 34 `CARRY4`, eight `RAM256X1S`, and no `RAMB18E1`/`RAMB36E1`. The synthesis log separately estimates 229 logic cells. |

**How to explain the difference:** An FPGA distributed RAM primitive stores one
bit at each of 256 addresses, with clocked write and combinational read. Eight
instances provide a byte at each address. The current combinational read is not
a straightforward match for a synchronous-read block RAM. A synchronous-read
redesign would require a CPU timing change and new LD verification; it is not
part of this report patch.

`check -assert` reported zero structural problems for the generic and Artix-7
runs. It is not a timing test. These are Yosys synthesis results, not Vivado
placement/routing, a measured board frequency, or a new ASIC sign-off. Older
counts are kept in the [archived project synthesis summary](../yosys_asic/yosys_summary.txt);
do not mix them with this rerun.

## One traced example across tools

Run `python scripts/report_pc_compare.py --view` to synthesize the program
counter, compare its RTL and generic-netlist outputs on six directed steps, and
display the VCD in GTKWave. The expected values are checked, not inferred by
comparing the two traces alone. This is a zero-delay functional check of the
generic netlist, not simulation of the archived routed Sky130 netlist.

## Complete architecture before the module examples

Start with the two connected Yosys `show` exports:
[`dsd8_top`](../img/yosys-review/dsd8-top-connected.svg) and
[`dsd8_cpu`](../img/yosys-review/dsd8-cpu-connected.svg). These give the actual
nets, ports and bus widths after `hierarchy; proc; opt_clean`, rather than a
module tree. The [verification output](architecture-check.json) compares every
drawn node and connection before and after Yosys’s own color highlighting.
Rebuild with `python scripts/report_architecture.py` (Yosys, Python, and Graphviz).

| Highlight | Signal family |
|---|---|
| Blue | instruction and datapath |
| Purple | control enables |
| Green | I/O data and handshake |
| Red | clocks and resets |
| Gray | retirement/trace outputs |

Then open the focused [ALU](../img/yosys-review/alu-rtl.svg),
[control unit](../img/yosys-review/control-rtl.svg), PC, and memory views.
The ASIC top is the CPU core, not the board wrapper. These diagrams are not
physical net routing, equivalence sign-off, or timing evidence.
