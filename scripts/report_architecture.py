#!/usr/bin/env python3
"""Export complete connected DSD-8 schematics through native Yosys show."""
from pathlib import Path
import argparse
import subprocess
import sys
import json

ROOT=Path(__file__).resolve().parents[1]
BASE=("prog_counter","instr_memory","instr_decoder","register_file","alu","flags_reg",
      "data_memory","control_unit","io_bus","dsd8_cpu","seg7_driver","btn_debounce","dsd8_top")
COMMON={
 "royalblue4":"a b op result sum9 b_eff waddr wdata raddr1 raddr2 rdata1 rdata2 addr rdata pc_out load_addr imem_addr imem_data pc addr9 opcode cond imm8 rd rs1 rs2 ra2 rd1 rd2 wd alu_result alu_flags flags_out dmem_rdata",
 "darkgreen":"io_port io_rd io_wr io_rdata io_wdata io_ready io_dir cu_io_rd cu_io_wr periph_port periph_rd periph_wr periph_wdata switches buttons buttons_clean leds seg seg_enable seg_value an",
 "darkorchid4":"en load we state next_state subtract pc_en pc_load rf_we cu_rf_we wb_sel mem_we flags_we",
 "firebrick3":"clk rst_n cpu_clk cpu_rst_n rst_board_n rst_s0 rst_s1 cpu_rst_s0",
 "gray40":"retire retire_flags retire_ir retire_mem_addr retire_mem_data retire_mem_we retire_pc retire_rf_addr retire_rf_data retire_rf_we cu_retire halted",
}

VIEWS=(("dsd8_cpu","dsd8-cpu"),("prog_counter","prog-counter"),
       ("instr_decoder","instr-decoder"),("register_file","register-file"),("alu","alu"),
       ("flags_reg","flags-reg"),("data_memory","data-memory"),("control_unit","control-unit"),
       ("dsd8_top","dsd8-top"))

def topology(dot):
    nodes=[]
    edges=[]
    for line in dot.splitlines():
        if " -> " in line:edges.append(line.strip().split("[",1)[0].strip())
        elif "shape=" in line:nodes.append(line.strip().split(" [",1)[0])
    return sorted(nodes),sorted(edges)

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out",type=Path,default=ROOT/"build/architecture-review")
    a=ap.parse_args()
    out=a.out.resolve();out.mkdir(parents=True,exist_ok=True)
    subprocess.run([sys.executable,str(ROOT/"tools/dsd8asm.py"),
                    str(ROOT/"tests/conformance/T36_multiply.asm"),"-o","program.hex"],cwd=out,check=True)
    files=" ".join(f'"{(ROOT/"rtl"/(name+".v")).as_posix()}"' for name in BASE)
    header=f"read_verilog {files}\nhierarchy -check -top dsd8_top\nproc\nopt_clean\ncheck -assert\n"
    show="show -format dot -viewer none -width -stretch"
    code=header+"write_json architecture.json\n"
    for mod,fn in VIEWS:
        colors=" ".join(f"-color {color} {mod}/w:{n}"
                         for color,names in COMMON.items() for n in names.split())
        if mod == "data_memory":
            code+="memory_dff\nmemory_collect\nopt_clean\ncheck -assert\n"
        code+=f"{show} -prefix {fn}-plain {mod}\n{show} {colors} -prefix {fn}-connected {mod}\n"
    (out/"architecture.ys").write_text(code)
    subprocess.run(["yosys","-Q","-T","-q","-l","yosys.log","-s","architecture.ys"],cwd=out,check=True)
    data=json.loads((out/"architecture.json").read_text())["modules"]
    result={}
    for mod,fn in VIEWS:
        canonical=topology((out/f"{fn}-plain.dot").read_text())
        coloured=topology((out/f"{fn}-connected.dot").read_text())
        assert canonical==coloured, f"Unexpected diagram topology change: {mod}"
        nodes,edges=canonical
        result[mod]={"drawn_nodes":len(nodes),"drawn_connections":len(edges),
                     "top_level_ports":len(data[mod]["ports"]),
                     "named_module_instances":sum(c["type"] in data for c in data[mod]["cells"].values())}
        subprocess.run(["dot","-Tsvg",f"{fn}-connected.dot","-o",f"{fn}-connected.svg"],cwd=out,check=True)
        subprocess.run(["dot","-Tpdf",f"{fn}-connected.dot","-o",f"{fn}-connected.pdf"],cwd=out,check=True)
    (out/"architecture-check.json").write_text(json.dumps(result,indent=2)+"\n")
    print(json.dumps(result,indent=2))

if __name__=="__main__":
    main()
