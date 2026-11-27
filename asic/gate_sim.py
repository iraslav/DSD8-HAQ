#!/usr/bin/env python3
"""gate_sim.py -- gate-level simulation of the sky130 netlist of dsd8_cpu.

Compiles the course harness tb/tb_dsd8.v against the NETLIST (standard cells,
not our RTL) plus the PDK's Verilog cell models, runs conformance programs and
diffs the retire trace against the golden simulator, exactly like
run_conformance.py does for the RTL.

usage: python3 asic/gate_sim.py <netlist.v> [program names ...]
env:   PDK = path to sky130A
"""
import os, subprocess, sys, pathlib, shutil
R = pathlib.Path(__file__).resolve().parent.parent
pdk = pathlib.Path(os.environ["PDK"])
netlist = pathlib.Path(sys.argv[1]).resolve()
progs = sys.argv[2:] or ["T05_nop", "T01_ldi_each_register", "T15_add_carry_boundary", "T21_cmp_no_write", "T24_branch_taken",
                          "T12_store_reg_to_itself", "T34_slow_echo_handshake", "T36_multiply", "T37_popcount", "T38_bubble_sort", "T39_max_min"]
work = R / "build" / "gate_sim"; work.mkdir(parents=True, exist_ok=True)
models = pdk / "libs.ref/sky130_fd_sc_hd/verilog"
vvp = work / "gl.vvp"
cmd = ["iverilog", "-g2012", "-DFUNCTIONAL", "-DUNIT_DELAY=#1", "-o", str(vvp), "-s", "tb_dsd8",
       str(models / "primitives.v"), str(models / "sky130_fd_sc_hd.v"), str(netlist),
       str(R / "rtl/instr_memory.v"), str(R / "rtl/io_bus.v"), str(R / "sim/peripherals.v"), str(R / "tb/tb_dsd8.v")]
r = subprocess.run(cmd, capture_output=True, text=True)
if r.returncode:
    print(r.stdout[-3000:], r.stderr[-3000:]); sys.exit(1)
ok = 0
for name in progs:
    asm = next(p for d in ("tests/conformance", "tests/extra") for p in [R / d / f"{name}.asm"] if p.exists())
    d = work / name; d.mkdir(exist_ok=True)
    subprocess.run([sys.executable, str(R / "tools/dsd8asm.py"), str(asm), "-o", str(d / "program.hex")], check=True, capture_output=True)
    subprocess.run([sys.executable, str(R / "tools/dsd8sim.py"), str(d / "program.hex"), "--trace", str(d / "gold.trace")], check=True, capture_output=True)
    subprocess.run(["vvp", "-n", str(vvp)], cwd=d, capture_output=True, text=True)
    gold = (d / "gold.trace").read_text().split("\n")
    dut = (d / "dut.trace").read_text().split("\n") if (d / "dut.trace").exists() else []
    first = next((i for i, (a, b) in enumerate(zip(gold, dut)) if a != b), None)
    same = first is None and len(gold) == len(dut)
    ok += same
    print(f"{'PASS' if same else 'FAIL'}  {name:28s} {len(gold) - 1:5d} instructions" + ("" if same else f"   first difference at line {(first if first is not None else min(len(gold), len(dut))) + 1}"))
print(f"gate-level netlist: {ok} / {len(progs)} programs match the golden simulator")
if ok < len(progs):
    print("note: a program that LOADS from a data-memory address it never stored to reads X here. In silicon the\n"
          "      256 x 8 data memory is 2048 flip-flops with no reset, so they power up unknown; the RTL's initial\n"
          "      block that clears it (design decision D3) only works in simulation and on the FPGA.")
