#!/usr/bin/env bash
# run_asic.sh -- RTL to GDSII for the DSD-8 core (dsd8_cpu) in SkyWater 130 nm
#   Yosys (synthesis) -> OpenROAD (floorplan, power grid, placement, CTS, routing)
#   -> KLayout (GDSII + pictures) -> Icarus (gate-level simulation of the netlist)
# Needs: yosys, openroad, klayout, iverilog, python3, and PDK=<path>/sky130A
# Run from anywhere:  PDK=~/eda/share/pdk/sky130A bash asic/run_asic.sh
set -euo pipefail
: "${PDK:?set PDK to the sky130A directory, e.g. export PDK=~/eda/share/pdk/sky130A}"
OPENROAD=${OPENROAD:-openroad}
R=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$R/build/asic"; cd "$R/build/asic"
SC=$PDK/libs.ref/sky130_fd_sc_hd; OL=$PDK/libs.tech/openlane/sky130_fd_sc_hd
step() { echo; echo "==================== $* ===================="; }

step "1/6 Yosys: synthesis to sky130_fd_sc_hd standard cells"
python3 "$R/asic/trim_lib.py" "$SC/lib/sky130_fd_sc_hd__tt_025C_1v80.lib" trimmed.lib \
        "$OL/no_synth.cells" "$OL/drc_exclude.cells" "$R/asic/extra_dont_use.cells"
LIB=trimmed.lib yosys -q -l synth.log -c "$R/asic/synth.tcl"
grep -E "Number of cells|Chip area" synth_stat.txt

step "2/6 OpenROAD: floorplan, power grid, placement, clock tree, routing"
"$OPENROAD" -exit "$R/asic/flow.tcl" > flow.log 2>&1 || { tail -30 flow.log; exit 1; }
grep -E "^=====|Design area|Number of violations = " flow.log | tail -12

step "3/6 OpenROAD: timing, power and area reports"
"$OPENROAD" -exit "$R/asic/reports.tcl" 2>&1 | python3 "$R/asic/split_reports.py" > /dev/null
cat fmax.txt timing_summary.txt

step "4/6 KLayout: DEF + cells -> GDSII"
klayout -zz -rd pdk="$PDK" -rd def=dsd8_cpu.def -rd out=dsd8_cpu.gds -r "$R/asic/def2gds.py"

step "5/6 KLayout: layout pictures"
if command -v xvfb-run >/dev/null; then XV="xvfb-run -a"; else XV=""; fi
$XV klayout -zz -rd pdk="$PDK" -rd gds=dsd8_cpu.gds -rd png=layout -r "$R/asic/render.py" || echo "(pictures skipped: no display)"

step "6/6 Icarus: gate-level simulation of the routed netlist"
python3 "$R/asic/gate_sim.py" dsd8_cpu_final.v

echo; echo "Done. GDSII: build/asic/dsd8_cpu.gds   pictures: build/asic/layout_*.png   reports: build/asic/*.txt"
echo "View it:  klayout build/asic/dsd8_cpu.gds -l $PDK/libs.tech/klayout/tech/sky130A.lyp"
