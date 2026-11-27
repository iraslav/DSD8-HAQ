#!/usr/bin/env bash
# run_yosys.sh -- Yosys: hierarchy, RTL schematics, generic gate count, FPGA resources
set -euo pipefail
R=$(cd "$(dirname "$0")/.." && pwd); mkdir -p "$R/build/yosys"; cd "$R/build/yosys"
cp "$R/tb/data/t36_multiply.hex" program.hex
cp "$R/tb/data/enclave_server.hex" "$R/tb/data/enclave_client.hex" .
for s in 1_hierarchy 2_rtl_schematics 3_generic_synth 4_fpga_artix7; do
  echo "== yosys $s"; yosys -q -l $s.log -s "$R/synth/$s.ys"
done
if command -v dot >/dev/null; then for f in *.dot; do dot -Tsvg "$f" -o "${f%.dot}.svg"; dot -Tpng -Gdpi=110 "$f" -o "${f%.dot}.png"; done; fi
python3 "$R/synth/summarize.py"
