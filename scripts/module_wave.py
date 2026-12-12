#!/usr/bin/env python3
"""
module_wave.py -- open one module's own unit testbench in GTKWave, with the
signals and time window used for the module waveforms in the README (§7.6).

    python3 scripts/module_wave.py alu           # or: python scripts\\module_wave.py alu
    python3 scripts/module_wave.py --list

The testbench files are not modified: a two-line module that calls $dumpvars
on the testbench's `dut` instance is compiled next to it, the simulation runs
from the repository root (so $readmemh paths resolve), and GTKWave is started
with a Tcl script that adds the signals and zooms to the window.
Files go to build/waves/<name>/. Needs iverilog, vvp and gtkwave on the PATH.
"""
import pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

# name: (testbench, rtl file, signals, window start ns, window end ns)
CFG = {
    "prog_counter":  ("tb_prog_counter", "prog_counter", "clk rst_n pc_en pc_load branch_addr pc", 0, 330),
    "instr_decoder": ("tb_instr_decoder", "instr_decoder", "instr opcode rd rs1 rs2 imm8 addr9 cond port io_dir", 0, 11),
    "register_file": ("tb_register_file", "register_file", "clk rst_n we wa wd ra1 rd1 ra2 rd2", 0, 330),
    "alu":           ("tb_alu_example", "alu", "op a b subtract b_eff sum9 result flag_z flag_n flag_c flag_v", 0, 28),
    "flags_reg":     ("tb_flags_reg", "flags_reg", "clk rst_n flags_we flags_in flags_out", 0, 300),
    "data_memory":   ("tb_data_memory", "data_memory", "clk we addr wdata rdata", 250, 520),
    "control_unit":  ("tb_control_unit", "control_unit", "clk rst_n opcode cond flags io_ready state pc_en pc_load rf_we mem_we flags_we wb_sel io_rd io_wr retire halted", 50, 470),
    "control_unit_io": ("tb_control_unit", "control_unit", "clk opcode io_ready state io_rd io_wr rf_we pc_en retire", 4380, 4720),
    "io_bus":        ("tb_io_bus", "io_bus", "clk io_port io_rd io_wr io_wdata is_ext periph_rd periph_wr periph_ready io_ready io_rdata leds", 240, 720),
    "instr_memory":  ("tb_instr_memory", "instr_memory", "addr data", 0, 40),
    "rsa_modexp":    ("tb_rsa_modexp", "rsa_modexp", "clk start base_in exp_in mod_in busy state bits_left ex steps_left mr res b done result", 14230, 17330),
    "cpu_mailbox":   ("tb_cpu_mailbox", "cpu_mailbox", "clk a_port a_wr a_wdata ab_valid ab_data b_port b_rd b_rdata b_ready a_ovf", 300, 760),
}


def vcd_names(vcd):
    """map short signal name -> full GTKWave name (with bit range)"""
    names, scope = {}, []
    for line in open(vcd):
        p = line.split()
        if not p:
            continue
        if p[0] == "$scope":
            scope.append(p[2])
        elif p[0] == "$upscope":
            scope.pop()
        elif p[0] == "$var":
            rng = p[5] if len(p) > 6 and p[5].startswith("[") else ""
            names.setdefault(p[4], ".".join(scope + [p[4]]) + (rng if int(p[2]) > 1 else ""))
        elif p[0] == "$enddefinitions":
            break
    return names


def main():
    if len(sys.argv) < 2 or sys.argv[1] == "--list":
        print("modules:", " ".join(CFG))
        return
    key = sys.argv[1]
    tb, rtl, sigs, t0, t1 = CFG[key]
    out = ROOT / "build" / "waves" / key
    out.mkdir(parents=True, exist_ok=True)
    vcd = (out / f"{key}.vcd").as_posix()
    (out / "dump_top.v").write_text(
        f'module dump_top; initial begin $dumpfile("{vcd}"); $dumpvars(1, {tb}.dut); end endmodule\n')
    vvp = out / "sim.vvp"
    subprocess.run(["iverilog", "-g2005", "-s", tb, "-s", "dump_top", "-o", str(vvp),
                    str(ROOT / "tb" / f"{tb}.v"), str(ROOT / "rtl" / f"{rtl}.v"), str(out / "dump_top.v")], check=True)
    subprocess.run(["vvp", "-n", str(vvp)], cwd=ROOT, check=True)
    full = vcd_names(vcd)
    tcl = "gtkwave::addSignalsFromList [list " + " ".join("{%s}" % full[s] for s in sigs.split()) + "]\n"
    tcl += f"gtkwave::setZoomRangeTimes {t0 * 1000} {t1 * 1000}\n"
    (out / "view.tcl").write_text(tcl)
    print(f"window {t0}-{t1} ns; opening GTKWave")
    subprocess.run(["gtkwave", "-S", str(out / "view.tcl"), vcd])


if __name__ == "__main__":
    main()
