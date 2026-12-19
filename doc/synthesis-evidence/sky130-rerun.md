# Sky130 review run

**Target:** `dsd8_cpu`, the base ASIC core. The FPGA board wrapper is not part
of this physical design. This run preserves the older images and reports under
[`doc/yosys_asic/`](../yosys_asic/).

**Toolchain:** Yosys 0.52 with ABC, OpenROAD v2.0-17598-ga008522d8, KLayout
0.30.14, and the Ciel Sky130A build
`7519dfb04400f224f140749cda44ee7de6f5e095`. No FPGA implementation was run
for these figures.

```bash
PDK=/path/to/sky130A bash asic/run_sky130_review.sh
```

The script uses the project’s ASIC synthesis/physical flow and updates the
LEF loading and routing switches for the versions above. It keeps the floorplan,
placement, and clock-tree checkpoints separately, then exports the full GDS.
The main layout is `build/asic-review/render/dsd8_cpu_sky130_review.gds`.
The report-only masks use exact DEF locations and LEF footprints, or selected
real routed geometry. They deliberately do not include unrelated layers.

| Figure | Tool outputs used | What to check |
|---|---|---|
| Full Yosys architecture and parts | Native `show` CPU wiring plus seven separate module exports | Match CPU instance ports to the corresponding module sheet. The FPGA wrapper is a separate reference. |
| Placement | OpenROAD placement DEF and Sky130 LEF cell sizes, rendered in KLayout | Cells sit in rows inside the die; boundary and pins are not routing. |
| Power grid | OpenROAD floorplan/PDN checkpoint, rendered in KLayout | Metal 4 vertical and metal 5 horizontal straps are supply routing, not signal buses. |
| Signal route close-up | Newly routed DEF, rendered with selected metal/via layers in KLayout | Different layers cross without connecting unless there is a via. |
| Routed die and named `io_wr` trace | KLayout on full GDS; isolated DEF route identifies the net | Inspect the layer legend and compare the two via cuts and three routing layers with the GDS masks. |
| GDS | Routed DEF plus actual Sky130 cell GDS, reopened in KLayout | Top cell and placed library masters are present; this is not proof of independent DRC/LVS or timing sign-off. |

[OpenROAD flow reference](https://openroad-flow-scripts.readthedocs.io/en/latest/user/UserGuide.html)

In this run, Yosys mapped **6,655** standard cells before placement. OpenROAD
completed detailed routing with **zero router-reported violations**. The
final die box is **501.975 × 501.975 µm**. The final DEF lists **30,254**
components including physical cells such as fill and tap cells. KLayout
reopened the full GDS and verified the geometry of **121** required library
masters. This count is not comparable to the pre-placement logic-cell total.


Regenerate the routed die and named-net inspection views with the same PDK and
the KLayout Python module:

```bash
QT_QPA_PLATFORM=offscreen python asic/render_routed_review.py   build/asic-review/render/dsd8_cpu_sky130_review.gds   build/asic-review/dsd8_cpu.def /path/to/sky130A build/asic-review/inspect
```

The full GDS is not modified. `routed-die.lyp` stores the overview display
settings. The separate `io-wr-inspection.gds` and matching `.lyp` are a
derived inspection view only. They must not be used as manufacturing data.
See [the geometry check](gds-review.json) for the DEF endpoints and the
per-layer mask comparison.
