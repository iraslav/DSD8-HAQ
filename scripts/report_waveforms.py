#!/usr/bin/env python3
"""Rebuild the nine base-CPU report examples using the actual Verilog RTL.

Requires Python 3, Icarus Verilog (iverilog/vvp) and GTKWave to view.
Run from any directory. Outputs go in build/report-waveforms/<case>/.
Pass --view CASE to open a verified dump in GTKWave with its saved view.
"""
import argparse
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
TOP = "tb_cycle_trace."
STATE = "uut.u_cu.state[2:0]"
PC, IR = "imem_addr[8:0]", "imem_data[15:0]"
REG = ("uut.rf_we", "retire_rf_addr[2:0]", "retire_rf_data[7:0]")
FLAGS = ("uut.flags_we", "retire_flags[3:0]")
BRANCH = ("uut.pc_en", "uut.pc_load")
MEM = ("uut.mem_we", "retire_mem_addr[7:0]", "retire_mem_data[7:0]")
IO = ("io_port[7:0]", "io_wr", "io_rd", "io_ready")
CORE = ("clk", STATE, PC, IR)
RTL = ("alu", "control_unit", "data_memory", "dsd8_cpu", "flags_reg",
       "instr_decoder", "instr_memory", "io_bus", "prog_counter", "register_file")

# Each description is tested line-by-line against the independent reference
# trace. The VCD viewer bench is separate from the comparison harness.
CASES = {
    "ldi": ("LDI R1, 0x0D\nHLT", (32, 82),
            (*CORE, "uut.wb_sel[1:0]", *REG, "uut.flags_we", "retire"), ("R1 <= 0d",)),
    "add": ("LDI R1, 0x7F\nLDI R2, 0x01\nADD R3, R1, R2\nHLT", (91, 146),
            (*CORE, *REG, *FLAGS, "retire"), ("R3 <= 80",)),
    "cmp_beq": ("LDI R1, 5\nLDI R2, 5\nCMP R1, R2\nBEQ TAKEN\nLDI R0, 0xFF\nTAKEN: HLT",
                (92, 177), (*CORE, "uut.rf_we", *FLAGS, *BRANCH, "retire"), ("PC <= 005 (jump)",)),
    "bne": ("LDI R1, 5\nCMP R1, R1\nBNE END\nLDI R0, 1\nEND: HLT",
            (61, 146), (*CORE, *FLAGS, *BRANCH, "retire"), ("R0 <= 01",)),
    "st_ld": ("LDI R1, 0x10\nLDI R2, 0x5A\nST [R1], R2\nLD R4, [R1]\nHLT",
              (90, 167), (*CORE, *MEM, "uut.wb_sel[1:0]", *REG, "retire"),
              ("MEM[10] <= 5a", "R4 <= 5a")),
    "jmp": ("LDI R0, 0\nJMP TARGET\nLDI R0, 0xFF\nTARGET: HLT",
            (61, 140), (*CORE, *BRANCH, "retire", "halted"), ("PC <= 003 (jump)",)),
    "out_led": ("LDI R3, 0x5B\nOUT 0x02, R3\nHLT", (62, 131),
                (*CORE, "io_port[7:0]", "io_wdata[7:0]", "io_wr", "io_ready", "retire", "leds[7:0]"),
                ("PORT 02 <= 5b", "LEDs=5b")),
    "slow_io": ("LDI R1, 0x5A\nOUT 0x40, R1\nIN R2, 0x40\nHLT", (64, 279),
                (*CORE, *IO, "io_wdata[7:0]", "io_rdata[7:0]", "uut.rf_we",
                 "retire_rf_data[7:0]", "retire"), ("PORT 40 <= 5a", "R2 <= 5a", "waiting")),
    "hlt": ("HLT", (30, 86), (*CORE, "retire", "halted", "uut.pc_en", "uut.rf_we",
                              "uut.mem_we", "uut.flags_we", "io_rd", "io_wr"), ("HALT",)),
}


# Times refer to rising edges in the VCD, not the cycle-log time origin.
MARKS = {
    "ldi": ((65, "LDI commit"),),
    "add": ((125, "ADD commit"),),
    "cmp_beq": ((125, "CMP commit"), (155, "BEQ taken")),
    "bne": ((95, "CMP commit"), (125, "BNE falls through")),
    "st_ld": ((125, "Store 5A"), (155, "Load 5A")),
    "jmp": ((95, "PC loads 003"),),
    "out_led": ((95, "LED write"),),
    "slow_io": ((155, "OUT commits"), (255, "IN commits")),
    "hlt": ((65, "HLT commits"),),
}


def run(args, cwd=ROOT, log=None):
    result = subprocess.run(args, cwd=cwd, check=True, text=True, capture_output=True)
    if log:
        log.write_text(result.stdout + result.stderr, encoding="utf-8")
    return result.stdout


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--view", choices=CASES, help="open one case in GTKWave after verification")
    ap.add_argument("--out", type=Path, default=ROOT / "build/report-waveforms")
    args = ap.parse_args()
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    files = [str(ROOT / "rtl" / (s + ".v")) for s in RTL] + [str(ROOT / "sim/peripherals.v")]
    for bench in ("cycle_trace", "dsd8"):
        exe = out / f"{bench}.vvp"
        run(["iverilog", "-g2005", "-s", f"tb_{bench}", "-o", str(exe), *files,
             str(ROOT / "tb" / ("tb_dsd8.v" if bench == "dsd8" else "cycle_trace.v"))])
    for key, (program, window, fields, checks) in CASES.items():
        if args.view and key != args.view:
            continue
        case_dir = out / key
        case_dir.mkdir(exist_ok=True)
        for name in ("cycle_trace.vcd", "dut.trace", "gold.trace"):
            (case_dir / name).unlink(missing_ok=True)
        (case_dir / "example.asm").write_text(program + "\n", encoding="ascii")
        run([sys.executable, str(ROOT / "tools/dsd8asm.py"), "example.asm", "-o", "program.hex"], case_dir)
        run([sys.executable, str(ROOT / "tools/dsd8sim.py"), "program.hex", "--trace", "gold.trace"], case_dir)
        run(["vvp", "-n", str(out / "dsd8.vvp")], case_dir, case_dir / "harness.txt")
        if (case_dir / "gold.trace").read_text().splitlines() != (case_dir / "dut.trace").read_text().splitlines():
            raise SystemExit(f"{key}: RTL retirement trace differs from the reference")
        trace = run(["vvp", "-n", str(out / "cycle_trace.vvp")], case_dir, case_dir / "cycle_trace.txt")
        if any(check not in trace for check in checks):
            raise SystemExit(f"{key}: missing expected evidence")
        if (case_dir / "cycle_trace.vcd").stat().st_size == 0:
            raise SystemExit(f"{key}: empty VCD")
        # The actual VCD uses picoseconds; the cycle log has a relative time column.
        # GTKWave's view is saved in Tcl to make zoom independent of window size.
        start, end = window
        names = " ".join("{" + TOP + path + "}" for path in fields)
        tcl = (f'puts "report signals: [gtkwave::addSignalsFromList [list {names}]] / {len(fields)}"\n'
               'gtkwave::setLeftJustifySigs on\n'
               f"gtkwave::setZoomRangeTimes {start*1000} {end*1000}\n")
        for label, (time_ns, title) in zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ", MARKS[key]):
            tcl += f"gtkwave::setNamedMarker {label} {time_ns*1000} {{{title}}}\n"
        (case_dir / "view.tcl").write_text(tcl, encoding="ascii")
        print(f"PASS {key}: RTL/reference exact match, caption checks, VCD", flush=True)
        if args.view == key:
            subprocess.run(["gtkwave", "-S", "view.tcl", "cycle_trace.vcd"], cwd=case_dir, check=True)


if __name__ == "__main__":
    main()
