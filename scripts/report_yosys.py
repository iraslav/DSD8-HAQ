#!/usr/bin/env python3
"""Reproduce the README's base-CPU synthesis evidence (Yosys + Graphviz).

Requires Python 3.8+, Yosys with synth_xilinx, and Graphviz dot on PATH.
Outputs go to build/report-yosys/. Does not run FPGA implementation or STA.
"""
import argparse
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
BASE = ("prog_counter", "instr_memory", "instr_decoder", "register_file", "alu",
        "flags_reg", "data_memory", "control_unit", "io_bus", "dsd8_cpu",
        "seg7_driver", "btn_debounce", "dsd8_top")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, default=ROOT / "build/report-yosys")
    out = ap.parse_args().out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    src = " ".join(f'"{(ROOT / "rtl" / (name + ".v")).as_posix()}"' for name in BASE)
    subprocess.run([sys.executable, str(ROOT / "tools/dsd8asm.py"),
                    str(ROOT / "tests/conformance/T36_multiply.asm"), "-o", "program.hex"],
                   cwd=out, check=True)
    flows = {
        "01_view": f"""read_verilog {src}
hierarchy -check -top dsd8_top
proc
opt_clean
show -format dot -prefix board-hierarchy -width -stretch dsd8_top
show -format dot -prefix cpu-hierarchy -width -stretch dsd8_cpu
opt
show -format dot -prefix pc-rtl -width -stretch prog_counter
show -format dot -prefix alu-rtl -width -stretch alu
show -format dot -prefix control-rtl -width -stretch control_unit
memory_dff
memory_collect
opt_clean
show -format dot -prefix data-memory-rtl -width -stretch data_memory
tee -o data-memory-before.txt stat data_memory
write_json before-map.json
""",
        "02_generic": f"""read_verilog {src}
synth -top dsd8_top
check -assert
tee -o generic-stats.txt stat -top dsd8_top
tee -o generic-stats.json stat -json -top dsd8_top
""",
        "03_artix7": f"""read_verilog {src}
synth_xilinx -family xc7 -top dsd8_top -flatten
check -assert
tee -o artix7-stats.txt stat -top dsd8_top
tee -o artix7-stats.json stat -json -top dsd8_top
write_json artix7-netlist.json
""",
        "04_memory_artix7": f"""read_verilog "{(ROOT / "rtl/data_memory.v").as_posix()}"
synth_xilinx -family xc7 -top data_memory -noiopad -noclkbuf
check -assert
tee -o artix7-memory-stats.txt stat -top data_memory
select -write mapped-memory-cells.txt t:RAM256X1S
show -format dot -prefix data-memory-mapped -width -stretch t:RAM256X1S
show -format dot -prefix data-memory-bit0 -width -stretch c:mem.0.0.*
""",
    }
    for name, body in flows.items():
        script = out / (name + ".ys")
        script.write_text(body, encoding="utf-8")
        subprocess.run(["yosys", "-Q", "-T", "-q", "-l", name + ".log", "-s", script.name],
                       cwd=out, check=True)
    for name in ("board-hierarchy", "cpu-hierarchy", "pc-rtl", "alu-rtl", "control-rtl",
                 "data-memory-rtl", "data-memory-mapped", "data-memory-bit0"):
        subprocess.run(["dot", "-Tsvg", name + ".dot", "-o", name + ".svg"],
                       cwd=out, check=True)
    print(f"Completed all four Yosys flows; output: {out}")


if __name__ == "__main__":
    main()
