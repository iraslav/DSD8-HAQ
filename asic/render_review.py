"""Render lesson-ready views from the OpenROAD DEF and Sky130 library GDS."""
import argparse
from pathlib import Path
import json, re
import klayout.db as db
import klayout.lay as lay

ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument("pdk",type=Path)
ap.add_argument("run",type=Path)
ap.add_argument("out",type=Path)
ap.add_argument("--early",action="store_true")
a=ap.parse_args()
a.pdk=a.pdk.resolve();a.run=a.run.resolve();a.out=a.out.resolve()
a.out.mkdir(parents=True,exist_ok=True)
sc=a.pdk/"libs.ref/sky130_fd_sc_hd"
tech=db.Technology()
tech.load(str(a.pdk/"libs.tech/klayout/sky130A.lyt"))
def from_def(name,route=False,power=False,outlines=False):
    options=tech.load_layout_options
    c=options.lefdef_config
    c.lef_files=[str(sc/"techlef/sky130_fd_sc_hd.tlef"),str(sc/"lef/sky130_fd_sc_hd.lef")]
    c.read_lef_with_def=False
    c.produce_routing=route
    c.produce_special_routing=power
    c.produce_via_geometry=route or power
    c.produce_cell_outlines=outlines
    if outlines:c.cell_outline_layer="200/0"
    l=db.Layout()
    l.read(str(a.run/name),options)
    assert l.top_cell().name=="dsd8_cpu"
    return l

def paper(src):
    l=db.Layout();l.dbu=src.dbu
    return l,l.create_cell("REVIEW_VIEW")

def copy_top(src,target,layers_map,clip=None):
    dst,cell=target
    for orig,show in layers_map.items():
        si=src.find_layer(*orig)
        if si is None:continue
        shapes=src.top_cell().shapes(si)
        reg=db.Region(shapes)
        if clip:reg &= db.Region(clip)
        cell.shapes(dst.layer(*show)).insert(reg)

def border(target,b,index=211,width=250):
    l,c=target
    lidx=l.layer(index,0)
    for q in (db.Box(b.left,b.bottom,b.right,b.bottom+width),
              db.Box(b.left,b.top-width,b.right,b.top),
              db.Box(b.left,b.bottom,b.left+width,b.top),
              db.Box(b.right-width,b.bottom,b.right,b.top)):
        c.shapes(lidx).insert(q)

def render(target,name,colors,box=None):
    l,c=target
    if box is None:box=c.dbbox()
    fn=a.out/(name+"-view.gds")
    l.write(str(fn))
    v=lay.LayoutView()
    v.set_config("background-color","#f8fafc")
    v.set_config("grid-visible","false")
    v.set_config("inst-visible","false")
    v.set_config("text-visible","false")
    v.load_layout(str(fn))
    v.max_hier()
    for prop in v.each_layer():
        co=colors.get(prop.source_layer)
        prop.visible=co is not None
        if co is not None:
            prop.fill_color=prop.frame_color=co
            prop.dither_pattern=0
    v.zoom_box(box)
    v.save_image(str(a.out/(name+".png")),1260,1260)

def overview():
    src=from_def("02-placement.def",outlines=True)
    t=paper(src)
    l,c=t; s=src.top_cell()
    b=s.bbox()
    # DEF positions and LEF macro dimensions are authoritative; draw only
    # the footprint as a rectangle, not the intra-cell mask geometry.
    lef=(sc/"lef/sky130_fd_sc_hd.lef").read_text()
    sizes={}
    macro=None
    for line in lef.splitlines():
        if line.startswith("MACRO "): macro=line.split()[1]
        m=re.match(r"\s*SIZE ([0-9.]+) BY ([0-9.]+)",line)
        if m and macro:sizes[macro]=tuple(round(float(v)/src.dbu) for v in m.groups())
    df=(a.run/"02-placement.def").read_text()
    block=df.split("\nCOMPONENTS ",1)[1].split("\nEND COMPONENTS",1)[0]
    stamps=re.findall(r"^\s*-\s+(\S+)\s+(\S+)[^;]*?\+\s+(?:PLACED|FIXED)\s+\(\s*(-?\d+)\s+(-?\d+)\s*\)\s+(\S+)",block,re.M)
    assert len(stamps)==int(block.split()[0]), "all placed footprints must be accounted for"
    for name,master,x,y,ori in stamps:
        w,h=sizes[master]
        if ori in ("E","W","FE","FW"):w,h=h,w
        x,y=int(x),int(y)
        color_layer=203 if "tapvpwrvgnd" in master or "decap_" in master else 201
        c.shapes(l.layer(color_layer,0)).insert(db.Box(x,y,x+w,y+h))
    assert not c.shapes(l.layer(201,0)).is_empty()
    copy_top(src,t,{(69,16):(202,0),(70,16):(202,0)})
    border(t,b,width=550)
    render(t,"01-placement",{201:0x7d9caf,202:0x007766,203:0xc89559,211:0x1f3347},b.enlarged(23000).to_dtype(src.dbu))
    power=from_def("01-floorplan.def",power=True)
    t=paper(power)
    copy_top(power,t,{(71,20):(204,0),(72,20):(205,0),(69,16):(202,0),(70,16):(202,0)})
    assert not t[1].shapes(t[0].layer(204,0)).is_empty()
    assert not t[1].shapes(t[0].layer(205,0)).is_empty()
    border(t,b,width=550)
    render(t,"02-power-grid",{202:0x007766,204:0x174f8d,205:0xbb6a28,211:0x1f3347},b.enlarged(23000).to_dtype(src.dbu))
    return tuple(round(x*src.dbu,3) for x in (b.width(),b.height()))

def routed():
    src=from_def("dsd8_cpu.def",route=True,power=False)
    tc=src.top_cell()
    # Fixed 50 um square near die center, selected by the actual DEF coordinate grid.
    bb=tc.bbox(); u=round(1.0/src.dbu)
    cx,cy=bb.center().x,bb.center().y
    o=db.Box(cx-25*u,cy-25*u,cx+25*u,cy+25*u)
    t=paper(src)
    copy_top(src,t,{(68,20):(206,0),(69,20):(207,0),(70,20):(208,0),
                    (68,44):(209,0),(69,44):(210,0)},o)
    for layer in (206,207,208):
        assert not t[1].shapes(t[0].layer(layer,0)).is_empty()
    render(t,"03-routing-detail",{206:0x8999ac,207:0x1558a0,208:0x079278,209:0x9864aa,210:0xc97835},o.to_dtype(src.dbu))
    # Merge exact library cell GDS into the full routed DEF. This output keeps
    # all physical layers; the three report views above are deliberately filtered.
    full=from_def("dsd8_cpu.def",route=True,power=True)
    top=full.top_cell()
    required={i.cell.name for i in top.each_inst()}
    library=db.Layout();library.read(str(sc/"gds/sky130_fd_sc_hd.gds"))
    std={n for n in required if n.startswith("sky130_fd_sc_hd__")}
    absent=sorted(n for n in std if library.cell(n) is None)
    if absent:raise SystemExit(f"Missing real GDS cells: {absent}")
    for cell in full.each_cell():
        if cell.name in std:cell.clear()
    opts=db.LoadLayoutOptions()
    opts.cell_conflict_resolution=db.LoadLayoutOptions.CellConflictResolution.OverwriteCell
    full.read(str(sc/"gds/sky130_fd_sc_hd.gds"),opts)
    assert all(not full.cell(n).is_empty() for n in std)
    exported=db.Layout();exported.dbu=full.dbu
    nt=exported.create_cell("dsd8_cpu")
    nt.copy_tree(top)
    source_def=(a.run/"dsd8_cpu.def").read_text()
    coords=re.search(r"^DIEAREA\s+\(\s*(-?\d+)\s+(-?\d+)\s*\)\s+\(\s*(-?\d+)\s+(-?\d+)\s*\)",source_def,re.M)
    units=int(re.search(r"^UNITS DISTANCE MICRONS\s+(\d+)",source_def,re.M)[1])
    die=db.Box(*(round(int(v)/units/exported.dbu) for v in coords.groups()))
    n_boundary=exported.layer(235,4)  # Sky130 prBoundary.boundary
    nt.shapes(n_boundary).insert(die)
    fn=a.out/"dsd8_cpu_sky130_review.gds"
    exported.write(str(fn))
    proof=db.Layout();proof.read(str(fn))
    assert proof.top_cell().name=="dsd8_cpu"
    assert len(list(proof.top_cell().each_inst()))==len(list(top.each_inst()))
    component_count=int(re.search(r"^COMPONENTS\s+(\d+)\s*;",source_def,re.M)[1])
    return {"gds_top":proof.top_cell().name,"def_components":component_count,
            "gds_top_instances_including_vias":len(list(proof.top_cell().each_inst())),
            "library_masters_verified":len(std),
            "detail_box_um":[round(v*src.dbu,3) for v in (o.left,o.bottom,o.right,o.top)]}

summary={"die_size_um":overview()}
if not a.early:summary.update(routed())
(a.out/"layout-proof.json").write_text(json.dumps(summary,indent=2)+"\n")
print(json.dumps(summary,indent=2))
