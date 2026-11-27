# render.py -- KLayout batch script: save PNG pictures of the GDSII layout
# klayout -zz -rd pdk=<sky130A> -rd gds=dsd8_cpu.gds -rd png=layout -r render.py
import pya
view = pya.LayoutView()
view.load_layout(gds, 0)
view.load_layer_props(pdk + "/libs.tech/klayout/tech/sky130A.lyp")
view.max_hier()
view.set_config("background-color", "#000000")
view.set_config("grid-visible", "false")
view.set_config("text-visible", "false")
cv = view.cellview(0)
box = cv.cell.dbbox()
view.zoom_box(box)
view.save_image(png + "_full.png", 2000, 2000)
# zoom 1: one corner, about 60 x 60 um (cells, rails, wires visible)
c = box.center()
view.zoom_box(pya.DBox(c.x - 30, c.y - 30, c.x + 30, c.y + 30))
view.save_image(png + "_zoom60um.png", 1600, 1600)
# zoom 2: about 15 x 15 um (individual transistors' diffusion/poly inside cells)
view.zoom_box(pya.DBox(c.x - 7.5, c.y - 7.5, c.x + 7.5, c.y + 7.5))
view.save_image(png + "_zoom15um.png", 1600, 1600)
# routing only: metal layers met2..met5 (the wires the router drew, plus the power grid)
view.zoom_box(box)
it = view.begin_layers()
while not it.at_end():
    lp = it.current()
    name = (lp.name or "") + " " + lp.source
    keep = any(k in name for k in ("met2.drawing", "met3.drawing", "met4.drawing", "met5.drawing", "69/20", "70/20", "71/20", "72/20"))
    lp.visible = keep
    view.set_layer_properties(it, lp)
    it.next()
view.save_image(png + "_routing.png", 2000, 2000)
print("saved", png + "_full.png", png + "_zoom60um.png", png + "_zoom15um.png")
