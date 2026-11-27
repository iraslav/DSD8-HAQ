# reports.tcl -- sign-off style reports from the routed database (run after flow.tcl)
# openroad -exit ../../asic/reports.tcl    (from build/asic, env PDK set)
set sc $::env(PDK)/libs.ref/sky130_fd_sc_hd
read_liberty $sc/lib/sky130_fd_sc_hd__tt_025C_1v80.lib
read_db dsd8_cpu.odb
read_sdc ../../asic/constraints.sdc
set_propagated_clock [all_clocks]
set_wire_rc -signal -layer met2
set_wire_rc -clock  -layer met4
estimate_parasitics -placement
# each report is printed after a "### <file>" marker; split_reports.py writes the files
proc to_file {file body} {
    puts "### $file"
    uplevel 1 $body
}
to_file timing_setup.txt { report_checks -path_delay max -fields {slew cap fanout} -digits 3 }
to_file timing_hold.txt  { report_checks -path_delay min -digits 3 }
to_file timing_summary.txt {
    report_tns
    report_wns
    report_worst_slack -max
    report_worst_slack -min
    report_check_types -max_slew -max_capacitance -max_fanout -violators
}
to_file power.txt      { report_power }
to_file clock_skew.txt { report_clock_skew }
to_file design_area.txt { report_design_area }
# maximum clock frequency estimate from the worst setup path (worst_slack_cmd returns seconds)
to_file fmax.txt {
    set ws [expr {[sta::worst_slack_cmd max] * 1e9}]
    set period 20.0
    puts "clock period      : $period ns (50 MHz)"
    puts "worst setup slack : [format %.2f $ws] ns"
    puts "critical path     : [format %.2f [expr {$period - $ws}]] ns  ->  fmax about [format %.1f [expr {1000.0 / ($period - $ws)}]] MHz"
}
puts "### end"
