"""summarize.py -- one readable summary of the Yosys results (run from build/yosys)."""
import re, pathlib
out = []
def sect(t): out.append("\n" + t + "\n" + "-" * len(t))
def hier(fn):
    t = pathlib.Path(fn).read_text(); m = re.search(r"=== design hierarchy ===\n\n(.*?)\n\n", t, re.S)
    rows = []
    for line in m.group(1).splitlines():
        ind = len(line) - len(line.lstrip()); name, cnt = line.strip().rsplit(None, 1)
        name = re.sub(r"\$paramod(\$[0-9a-f]+)?\\\\?", "", name).split("\\")[0]
        rows.append(" " * (ind - 3) + f"{name}  x{cnt}")
    return rows
sect("Design hierarchy: dsd8_top (graded board top)"); out += hier("1_hierarchy_dsd8_top.txt")
sect("Design hierarchy: dsd8_secure_top (extension)"); out += hier("1_hierarchy_dsd8_secure_top.txt")
sect("Generic gates per module (synth, before flattening)")
t = pathlib.Path("3_gates_per_module.txt").read_text()
for m in re.finditer(r"=== (\S+) ===.*?Number of cells:\s+(\d+)(.*?)(?=\n===|\Z)", t, re.S):
    name = re.sub(r"\$paramod(\$[0-9a-f]+)?\\\\?", "", m.group(1)).split("\\")[0]
    ff = sum(int(x) for x in re.findall(r"\$_\w*DFF\w*\s+(\d+)", m.group(3)))
    if name != "design": out.append(f"  {name:18s} {int(m.group(2)):6d} cells   {ff:5d} flip-flops")
sect("FPGA (Xilinx Artix-7, Basys 3) resources")
for fn, top in (("4_fpga_dsd8_top.txt", "dsd8_top"), ("4_fpga_dsd8_secure_top.txt", "dsd8_secure_top")):
    t = pathlib.Path(fn).read_text().split("=== " + top + " ===")[-1]
    c = {k: int(v) for k, v in re.findall(r"^\s+(\w+)\s+(\d+)$", t, re.M)}
    luts = sum(v for k, v in c.items() if re.fullmatch(r"LUT\d", k))
    ffs = sum(v for k, v in c.items() if k.startswith("FD"))
    ram = sum(v for k, v in c.items() if k.startswith("RAM"))
    out.append(f"  {top:16s} LUTs {luts:5d} ({100*luts/20800:.1f} % of 20 800)   flip-flops {ffs:5d} ({100*ffs/41600:.1f} % of 41 600)   CARRY4 {c.get('CARRY4',0):4d}   LUT-RAM {ram}")
pathlib.Path("yosys_summary.txt").write_text("\n".join(out).lstrip() + "\n")
print("\n".join(out))
