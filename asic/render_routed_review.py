"""Render review views from the full routed GDS and one DEF-selected signal."""
import argparse, json, re, hashlib
from pathlib import Path
import klayout.db as db
import klayout.lay as lay

p=argparse.ArgumentParser(description=__doc__)
for name in ('gds','def_file','pdk','out'): p.add_argument(name,type=Path)
a=p.parse_args()
a.pdk=a.pdk.resolve();a.out=a.out.resolve()
a.out.mkdir(parents=True,exist_ok=True)
g=db.Layout();g.read(str(a.gds));c=g.top_cell();assert c.name=='dsd8_cpu'
die=db.Region(c.shapes(g.find_layer(235,4))).bbox()
assert round(die.width()*g.dbu,3)==501.975
colors={67:0x818ca3,68:0xb1a3e6,69:0x57b3ff,70:0x5edac0,71:0xe2b454,72:0xe88961,235:0xf2f5fc}
def plot(layout,box,styles,name,w,h):
    temp=a.out/'_staging.gds'
    layout.write(str(temp))
    view=lay.LayoutView()
    for k,v in {'background-color':'#0c1424','grid-visible':'false','inst-visible':'false','text-visible':'false'}.items():
        view.set_config(k,v)
    view.load_layout(str(temp)); view.max_hier()
    for x in view.each_layer():
        color=styles.get((x.source_layer,x.source_datatype))
        x.visible=color is not None
        if color is not None:
            x.fill_color=x.frame_color=color
            x.dither_pattern=0
    view.zoom_box(box.to_dtype(layout.dbu))
    view.save_image(str(a.out/(name+'.png')),w,h)
    temp.unlink()
    return view
overview={(n,20):colors[n] for n in (69,70,71,72)}
v=plot(g,die.enlarged(10500),overview,'04-routed-die',2000,2000)
v.save_layer_props(str(a.out/'routed-die.lyp'))

def route():
    df=a.def_file.read_text()
    entry=re.search(r'(?ms)^    - io_wr \( PIN io_wr \).*?;',df)[0]
    assert '( output54 X )' in entry
    clip_def=re.sub(r'(?ms)^NETS \d+ ;.*?^END NETS','NETS 1 ;\n'+entry+'\nEND NETS',df)
    clip_def=re.sub(r'(?ms)^SPECIALNETS \d+ ;.*?^END SPECIALNETS','',clip_def)
    fn=a.out/'_isolated.def';fn.write_text(clip_def)
    tech=db.Technology()
    tech.load(str(a.pdk/'libs.tech/klayout/sky130A.lyt'))
    opt=tech.load_layout_options;j=opt.lefdef_config
    sc=a.pdk/'libs.ref/sky130_fd_sc_hd'
    j.lef_files=[str(sc/'techlef/sky130_fd_sc_hd.tlef'),str(sc/'lef/sky130_fd_sc_hd.lef')]
    j.read_lef_with_def=False
    j.produce_routing=True;j.produce_special_routing=False
    j.produce_via_geometry=True;j.produce_pin_geometry=False
    l=db.Layout();l.read(str(fn),opt);fn.unlink()
    assert l.dbu==g.dbu
    trace=db.Layout();trace.dbu=g.dbu;t=trace.create_cell('IO_WR_GDS_REVIEW')
    win=db.Box(461000,0,481000,20400)
    layer_ids=[(67,20),(68,20),(69,20),(67,44),(68,44)]
    proof={}
    # Flatten only this GDS window. Use exact mask polygons, not centerlines for the overlay.
    for n,d in layer_ids:
        area=db.Region(win)
        contours=db.Region(c.begin_shapes_rec_touching(g.find_layer(n,d),win)) & area
        bare=db.Region(l.top_cell().begin_shapes_rec(l.find_layer(n,d)))
        missing=(bare-contours).area()
        assert not bare.is_empty() and missing==0,(n,d,missing)
        t.shapes(trace.layer(n,d)).insert(contours)
        t.shapes(trace.layer(n+100,d)).insert(bare)
        proof[f'{n}/{d}']={'mask_area_um2':round(bare.area()*g.dbu**2,6),'unmatched_area_um2':0}
    styles={k:0x29405b if k[1]==20 else 0x36506c for k in layer_ids}
    styles.update({(167,20):0xa49cd6,(168,20):0xe1ad54,(169,20):0x65c8ff,(167,44):0xffffff,(168,44):0x5ffad9})
    v=plot(trace,win,styles,'05-io-wr-trace',1750,1750)
    v.save_layer_props(str(a.out/'io-wr-inspection.lyp'))
    trace.write(str(a.out/'io-wr-inspection.gds'))
    return (proof,[q*g.dbu for q in (win.left,win.bottom,win.right,win.top)],entry)

proof,win,entry=route()
(a.out/'gds-review.json').write_text(json.dumps(dict(top=c.name,gds_sha256=hashlib.sha256(a.gds.read_bytes()).hexdigest(),die_um=[die.width()*g.dbu,die.height()*g.dbu],window_um=win,net='io_wr',net_DEF=entry,geometry_cross_check=proof),indent=2)+'\n')
