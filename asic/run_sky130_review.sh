#!/usr/bin/env bash
# Rebuild in a separate output folder; leaves the archive and old build intact.
# Tools: Yosys (ABC included), OpenROAD, Python + klayout.
# PDK must point to a Ciel/Open PDKs sky130A tree.
set -euo pipefail
: "${PDK:?Set PDK to the sky130A directory}"
R=$(cd "$(dirname "$0")/.." && pwd)
export PDK=$(cd "$PDK" && pwd)
OPENROAD=${OPENROAD:-openroad}
B="$R/build/asic-review"
mkdir -p "$B"
cd "$B"
SC="$PDK/libs.ref/sky130_fd_sc_hd"
OL="$PDK/libs.tech/openlane/sky130_fd_sc_hd"
TLEF="$SC/techlef/sky130_fd_sc_hd.tlef"
if [[ ! -f "$TLEF" ]]; then TLEF="$SC/techlef/sky130_fd_sc_hd__nom.tlef"; fi
python3 "$R/asic/trim_lib.py" "$SC/lib/sky130_fd_sc_hd__tt_025C_1v80.lib" trimmed.lib \
    "$OL/no_synth.cells" "$OL/drc_exclude.cells" "$R/asic/extra_dont_use.cells"
LIB=trimmed.lib yosys -q -l synth.log -c "$R/asic/synth.tcl"
# Use a combined LEF to retain SITE definitions and avoid duplicate library names.
{ sed '/^END LIBRARY/,$d' "$TLEF"; sed -n '/^MACRO /,$p' "$SC/lef/sky130_fd_sc_hd.lef"; } > combined-review.lef
python3 - "$R/asic/flow.tcl" <<'PY'
from pathlib import Path
import sys
s=Path(sys.argv[1]).read_text()
s=s.replace("read_lef     $sc/techlef/sky130_fd_sc_hd__nom.tlef", "read_lef combined-review.lef")
s=s.replace("read_lef     $sc/lef/sky130_fd_sc_hd.lef\n","")
s=s.replace("read_lef     $sc/lef/sky130_ef_sc_hd.lef\n","")
s=s.replace('stage "global placement"','write_def 01-floorplan.def\nstage "global placement"')
s=s.replace('stage "clock tree synthesis"','write_def 02-placement.def\nstage "clock tree synthesis"')
s=s.replace('stage "global routing"','write_def 03-cts.def\nstage "global routing"')
s=s.replace('stage "detailed routing"','write_db 04-global-route.odb\nstage "detailed routing"')
s=s.replace('detailed_route -guide route.guide ','detailed_route ')
s=s.replace('set dont {}','set_thread_count 4\nset dont {}')
Path("flow_review.tcl").write_text(s)
PY
THREADS=${THREADS:-4} "$OPENROAD" -exit flow_review.tcl > flow.log 2>&1
python3 "$R/asic/render_review.py" "$PDK" "$B" "$B/render"
