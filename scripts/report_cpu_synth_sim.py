#!/usr/bin/env python3
"""Replay the base CPU on RTL and the generic Yosys gate netlist in Icarus."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
CORE = ("dsd8_cpu", "prog_counter", "instr_decoder", "register_file", "alu",
        "flags_reg", "data_memory", "control_unit")
WAVE = "T34_slow_echo_handshake"
SIGNALS = ("clk", "rst_n", "imem_addr", "imem_data", "io_port", "io_wr",
           "io_rd", "io_ready", "io_wdata", "io_rdata", "retire",
           "retire_rf_data", "halted")


def run(cwd, *args):
    done = subprocess.run(args, cwd=cwd, text=True, stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT, check=True)
    return done.stdout


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, default=ROOT / "build/report-cpu-synth")
    a = ap.parse_args()
    out = a.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    core = [str(ROOT / "rtl" / f"{module}.v") for module in CORE]
    support = [str(ROOT / x) for x in ("rtl/instr_memory.v", "rtl/io_bus.v", "sim/peripherals.v")]
    harness = ROOT / "tb/tb_dsd8.v"
    ys = out / "cpu.ys"
    ys.write_text("read_verilog " + " ".join(f'"{p}"' for p in core) +
                  "\nsynth -top dsd8_cpu -flatten\ncheck -assert\nstat\n"
                  "write_verilog -noattr dsd8_cpu_mapped.v\n", encoding="ascii")
    run(out, "yosys", "-q", "-l", "yosys-cpu.log", "-s", str(ys))
    mapped = str(out / "dsd8_cpu_mapped.v")
    for tag, files in (("rtl", core), ("synth", [mapped])):
        run(out, "iverilog", "-g2005", "-s", "tb_dsd8", "-o", tag + ".vvp",
            *files, *support, str(harness))
    # Add a public-interface VCD recorder to an isolated copy of the harness.
    # Keep the checked-in conformance harness and its stimulus unchanged.
    copy = out / "wave_harness.v"
    body = harness.read_text(encoding="utf-8")
    assert body.count("endmodule") == 1
    recorder = ("initial begin\n"
                '  $dumpfile("cycle_trace.vcd");\n' +
                "  $dumpvars(0, " + ", ".join(SIGNALS) + ");\nend\n")
    copy.write_text(body.replace("endmodule", recorder + "\nendmodule"), encoding="utf-8")
    run(out, "iverilog", "-g2005", "-s", "tb_dsd8", "-o", "wave.vvp", mapped, *support, str(copy))

    def replay(src):
        case = out / src.parent.name / src.stem
        for tag in ("rtl", "synth"):
            (case / tag).mkdir(parents=True, exist_ok=True)
        run(case, sys.executable, str(ROOT / "tools/dsd8asm.py"), str(src), "-o", "program.hex")
        run(case, sys.executable, str(ROOT / "tools/dsd8sim.py"), "program.hex", "--trace", "gold.trace")
        gold = (case / "gold.trace").read_text().splitlines()
        results = []
        for tag in ("rtl", "synth"):
            sub = case / tag
            (sub / "program.hex").write_bytes((case / "program.hex").read_bytes())
            (sub / "dut.trace").unlink(missing_ok=True)
            exe = "wave" if tag == "synth" and src.stem == WAVE else tag
            log = run(sub, "vvp", "-n", str(out / f"{exe}.vvp"))
            report = (sub / "dut.trace").read_text().splitlines()
            match = bool(gold) and report == gold and "hit MAX_CYCLES" not in log
            results.append(match)
        return src.parent.name, src.stem, len(gold), *results

    tests = [f for suite in ("conformance", "extra")
             for f in sorted((ROOT / "tests" / suite).glob("*.asm"))]
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(replay, tests))
    output = []
    for group in ("conformance", "extra"):
        rows = [r for r in results if r[0] == group]
        output.append(f"{group}: RTL {sum(r[3] for r in rows)}/{len(rows)}; "
                      f"Yosys generic netlist {sum(r[4] for r in rows)}/{len(rows)}")
    output.extend(f"{suite}/{case}: {n} retired instructions; RTL {'PASS' if rtl else 'FAIL'}; "
                  f"netlist {'PASS' if synth else 'FAIL'}" for suite,case,n,rtl,synth in results)
    (out / "results.txt").write_text("\n".join(output) + "\n", encoding="ascii")
    wave = out / "conformance" / WAVE / "synth"
    (wave / "view.tcl").write_text(
        "gtkwave::addSignalsFromList [list tb_dsd8.clk {tb_dsd8.imem_addr[8:0]} "
        "{tb_dsd8.io_port[7:0]} tb_dsd8.io_wr tb_dsd8.io_rd tb_dsd8.io_ready "
        "{tb_dsd8.io_wdata[7:0]} {tb_dsd8.io_rdata[7:0]} tb_dsd8.retire "
        "{tb_dsd8.retire_rf_data[7:0]}]\n"
        "gtkwave::setLeftJustifySigs on\n"
        "gtkwave::setZoomRangeTimes 485000 672000\n"
        "gtkwave::setNamedMarker A 595000 {OUT commit}\n"
        "gtkwave::setNamedMarker B 655000 {IN commit}\n", encoding="ascii")
    print("\n".join(output[:2]))
    if not tests or not all(r[3] and r[4] for r in results):
        raise SystemExit("One or more retirement trace comparisons failed")

if __name__ == "__main__":
    main()
