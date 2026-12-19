#!/usr/bin/env python3
"""Generate a small RTL vs generic synthesis PC trace. No SDF or ASIC timing."""
import argparse
from pathlib import Path
import subprocess

ROOT=Path(__file__).resolve().parents[1]

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, default=ROOT/"build/report-pc-compare")
    ap.add_argument("--view", action="store_true")
    args=ap.parse_args()
    out=args.out.resolve()
    out.mkdir(parents=True,exist_ok=True)
    src=ROOT/"rtl/prog_counter.v"
    bench=ROOT/"doc/synthesis-evidence/tb_pc_compare.v"
    (out/"pc.ys").write_text(
        f'read_verilog "{src.as_posix()}"\n'
        'synth -top prog_counter\ncheck -assert\n'
        'rename prog_counter prog_counter_mapped\n'
        'write_verilog -noattr pc-mapped.v\n',encoding="utf-8")
    subprocess.run(["yosys","-q","-l","yosys-pc.log","-s","pc.ys"],cwd=out,check=True)
    subprocess.run(["iverilog","-g2012","-s","tb_pc_compare","-o","pc.vvp",str(src),
                    "pc-mapped.v",str(bench)],cwd=out,check=True)
    with (out/"pc-comparison.txt").open("w",encoding="utf-8") as log:
        subprocess.run(["vvp","-n","pc.vvp"],cwd=out,stdout=log,stderr=subprocess.STDOUT,check=True)
    report=(out/"pc-comparison.txt").read_text(encoding="utf-8")
    if "PASS: 6 directed checks" not in report:
        raise SystemExit("Expected all six PC checks to finish")
    (out/"view.tcl").write_text(
        "gtkwave::addSignalsFromList [list tb_pc_compare.clk tb_pc_compare.rst_n "
        "tb_pc_compare.pc_en tb_pc_compare.pc_load {tb_pc_compare.branch_addr[8:0]} "
        "{tb_pc_compare.pc_rtl[8:0]} {tb_pc_compare.pc_synth[8:0]}]\n"
        +"gtkwave::setLeftJustifySigs on\ngtkwave::setZoomRangeTimes 9000 78000\n"
        +"gtkwave::setNamedMarker A 35000 {increment}\n"
        +"gtkwave::setNamedMarker B 45000 {branch}\n"
        +"gtkwave::setNamedMarker C 55000 {hold}\n"
        +"gtkwave::setNamedMarker D 65000 {reset}\n",encoding="ascii")
    print(report,end="")
    if args.view:
        subprocess.run(["gtkwave","-S","view.tcl","pc-rtl-vs-synth.vcd"],cwd=out,check=True)

if __name__=="__main__":
    main()
