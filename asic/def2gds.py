# def2gds.py -- KLayout batch script: routed DEF + LEF + standard-cell GDS -> final GDSII
# klayout -zz -rd pdk=<sky130A> -rd def=dsd8_cpu.def -rd out=dsd8_cpu.gds -r def2gds.py
import pya, os
sc   = pdk + "/libs.ref/sky130_fd_sc_hd"
tech = pya.Technology()
tech.load(pdk + "/libs.tech/klayout/tech/sky130A.lyt")
opt = tech.load_layout_options
cfg = opt.lefdef_config
cfg.lef_files = [sc + "/techlef/sky130_fd_sc_hd__nom.tlef", sc + "/lef/sky130_fd_sc_hd.lef", sc + "/lef/sky130_ef_sc_hd.lef"]
cfg.map_file = pdk + "/libs.tech/klayout/tech/sky130A.map"
cfg.read_lef_with_def = False
cfg.dbu = 0.001

layout = pya.Layout()
layout.read(globals()["def"], opt)
top = layout.top_cell()
# the DEF reader creates empty cells for the standard cells: replace them by their real GDS
for c in layout.each_cell():
    if c.cell_index() != top.cell_index():
        c.clear()
gopt = pya.LoadLayoutOptions()
gopt.cell_conflict_resolution = pya.LoadLayoutOptions.CellConflictResolution.SkipNewCell
layout.read(sc + "/gds/sky130_fd_sc_hd.gds", gopt)
missing = [c.name for c in layout.each_cell() if c.cell_index() != top.cell_index() and c.is_empty() and c.child_cells() == 0 and not c.name.startswith("VIA") and "via" not in c.name.lower()]
print("cells without GDS:", missing[:10], len(missing))
# keep only what the top cell uses
for c in list(layout.top_cells()):
    if c.cell_index() != top.cell_index():
        layout.delete_cell_rec(c.cell_index())
layout.write(out)
b = top.dbbox()
print("GDS written: %s  top=%s  size=%.1f x %.1f um" % (out, top.name, b.width(), b.height()))
