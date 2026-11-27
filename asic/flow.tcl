# flow.tcl -- OpenROAD physical design of the DSD-8 core (dsd8_cpu) in SkyWater 130 nm
# Steps: floorplan -> tap cells -> power grid -> I/O pins -> global/detailed placement
#        -> clock tree -> global/detailed routing -> fillers -> reports -> DEF/ODB
# Run from build/asic:   openroad -exit ../../asic/flow.tcl
# Needs env PDK (path to sky130A) and the synthesized netlist dsd8_cpu_sky130.v.

set pdk   $::env(PDK)
set sc    $pdk/libs.ref/sky130_fd_sc_hd
set ol    $pdk/libs.tech/openlane/sky130_fd_sc_hd
set util  [expr {[info exists ::env(UTIL)] ? $::env(UTIL) : 40}]

proc stage {name} { puts "\n================ $name ================" }

# ---------------------------------------------------------------- read
stage "read technology, cells and netlist"
read_lef     $sc/techlef/sky130_fd_sc_hd__nom.tlef
read_lef     $sc/lef/sky130_fd_sc_hd.lef
read_lef     $sc/lef/sky130_ef_sc_hd.lef
read_liberty $sc/lib/sky130_fd_sc_hd__tt_025C_1v80.lib
read_verilog dsd8_cpu_sky130.v
link_design  dsd8_cpu
read_sdc     ../../asic/constraints.sdc
# cells the resizer and CTS must not use (PDK DRC-exclude list, probe and power-gating cells)
set dont {}
set fh [open $ol/drc_exclude.cells]
foreach c [split [read $fh] "\n"] { if {[string trim $c] ne ""} { lappend dont [string trim $c] } }
close $fh
set_dont_use [concat $dont {sky130_fd_sc_hd__probe* sky130_fd_sc_hd__lpflow* sky130_fd_sc_hd__clkdlybuf*}]
set_wire_rc -signal -layer met2
set_wire_rc -clock  -layer met4

# ---------------------------------------------------------------- floorplan
stage "floorplan: $util % core utilisation"
initialize_floorplan -utilization $util -aspect_ratio 1.0 -core_space 12 -site unithd
# routing tracks (from the PDK's openlane/sky130_fd_sc_hd/tracks.info)
make_tracks li1  -x_offset 0.23 -x_pitch 0.46 -y_offset 0.17 -y_pitch 0.34
make_tracks met1 -x_offset 0.17 -x_pitch 0.34 -y_offset 0.17 -y_pitch 0.34
make_tracks met2 -x_offset 0.23 -x_pitch 0.46 -y_offset 0.23 -y_pitch 0.46
make_tracks met3 -x_offset 0.34 -x_pitch 0.68 -y_offset 0.34 -y_pitch 0.68
make_tracks met4 -x_offset 0.46 -x_pitch 0.92 -y_offset 0.46 -y_pitch 0.92
make_tracks met5 -x_offset 1.70 -x_pitch 3.40 -y_offset 1.70 -y_pitch 3.40
tapcell -distance 14 -tapcell_master sky130_fd_sc_hd__tapvpwrvgnd_1 -endcap_master sky130_fd_sc_hd__decap_3
report_design_area

# ---------------------------------------------------------------- power grid
stage "power distribution network"
add_global_connection -net VPWR -pin_pattern {^VPWR$} -power
add_global_connection -net VPWR -pin_pattern {^VPB$}
add_global_connection -net VGND -pin_pattern {^VGND$} -ground
add_global_connection -net VGND -pin_pattern {^VNB$}
# (this OpenROAD version applies the global connections inside pdngen)
set_voltage_domain -name CORE -power VPWR -ground VGND
define_pdn_grid -name core -voltage_domains CORE
add_pdn_stripe -grid core -layer met1 -width 0.48 -followpins
add_pdn_stripe -grid core -layer met4 -width 1.60 -pitch 56.0 -offset 13.6
add_pdn_stripe -grid core -layer met5 -width 1.60 -pitch 56.0 -offset 13.6
add_pdn_connect -grid core -layers {met1 met4}
add_pdn_connect -grid core -layers {met4 met5}
pdngen

# ---------------------------------------------------------------- pins
stage "I/O pin placement"
buffer_ports -inputs -outputs
place_pins -hor_layers met3 -ver_layers met2 -random

# ---------------------------------------------------------------- placement
stage "global placement"
global_placement -density 0.55
stage "resizing / buffering"
estimate_parasitics -placement
repair_design
stage "detailed placement"
detailed_placement
check_placement -verbose

# ---------------------------------------------------------------- clock tree
stage "clock tree synthesis"
clock_tree_synthesis -root_buf sky130_fd_sc_hd__clkbuf_16 -buf_list {sky130_fd_sc_hd__clkbuf_4 sky130_fd_sc_hd__clkbuf_8}
set_propagated_clock [all_clocks]
estimate_parasitics -placement
repair_clock_nets
detailed_placement
repair_timing
detailed_placement
check_placement

# ---------------------------------------------------------------- routing
stage "global routing"
set_routing_layers -signal met1-met5 -clock met3-met5
global_route -guide_file route.guide -congestion_iterations 50 -verbose
stage "detailed routing"

set_thread_count [expr {[info exists ::env(THREADS)] ? $::env(THREADS) : 2}]
detailed_route -guide route.guide -output_drc drc_report.rpt -verbose 1
stage "filler cells"
filler_placement {sky130_fd_sc_hd__fill_1 sky130_fd_sc_hd__fill_2 sky130_fd_sc_hd__fill_4 sky130_fd_sc_hd__fill_8}

# ---------------------------------------------------------------- reports
stage "reports"
estimate_parasitics -placement
report_design_area
report_checks -path_delay max -fields {slew cap input_pins nets fanout} -format full_clock_expanded > timing_setup.txt
report_checks -path_delay min -format full_clock_expanded > timing_hold.txt
report_tns > timing_summary.txt
report_wns >> timing_summary.txt
report_worst_slack -max >> timing_summary.txt
report_worst_slack -min >> timing_summary.txt
report_power > power.txt
report_clock_skew > clock_skew.txt
puts [exec cat timing_summary.txt]

write_def    dsd8_cpu.def
write_verilog dsd8_cpu_final.v
write_db     dsd8_cpu.odb
