# build.tcl -- makes the Vivado projects and bitstreams for the Nexys 4 DDR
# In Vivado: Tools > Run Tcl Script... > choose this file.
# Written for Vivado 2016.2 and newer. Safe to run again: it rebuilds everything
# under vivado_projects/ and output/ and touches nothing else.

set here [file dirname [file normalize [info script]]]
set part xc7a100tcsg324-1
#            name          top module      PROGRAM number (- = none)
set designs {
    {dsd8_t36_multiply     nexys4ddr_dsd8   36}
    {dsd8_t38_sort         nexys4ddr_dsd8   38}
    {dsd8_secure_rsa       nexys4ddr_secure -}
}

if {[llength [get_parts -quiet $part]] == 0} {
    error "Part $part is not installed. Run the Vivado installer again and add Artix-7."
}
if {[string length $here] > 60 || [string match "* *" $here]} {
    error "Move this folder to a short path without spaces, such as C:/DSD8_Nexys4DDR (now: $here)"
}

file mkdir $here/output
set summary {}
foreach d $designs {
    lassign $d name top program
    puts "==== $name: started ===="
    catch {close_project -quiet}
    create_project -force $name $here/vivado_projects/$name -part $part
    add_files -norecurse [glob $here/rtl/*.v]
    add_files -fileset constrs_1 -norecurse $here/constraints/$top.xdc
    set_property top $top [current_fileset]
    if {$program ne "-"} { set_property generic "PROGRAM=$program" [current_fileset] }
    update_compile_order -fileset sources_1

    launch_runs synth_1
    wait_on_run synth_1
    if {[get_property PROGRESS [get_runs synth_1]] ne "100%"} {
        error "$name: synthesis failed. Open the Messages tab and read the first red error."
    }
    launch_runs impl_1 -to_step write_bitstream
    wait_on_run impl_1
    if {[get_property PROGRESS [get_runs impl_1]] ne "100%"} {
        error "$name: implementation failed. Open the Messages tab and read the first red error."
    }

    open_run impl_1
    if {[llength [get_clocks -quiet cpu_clk]] == 0} {
        error "$name: the 25 MHz clock cpu_clk was not found, so timing was not checked."
    }
    report_timing_summary -file $here/output/${name}_timing.txt
    report_utilization    -file $here/output/${name}_utilization.txt
    report_drc            -file $here/output/${name}_drc.txt
    set setup [get_property SLACK [get_timing_paths -max_paths 1 -setup]]
    set hold  [get_property SLACK [get_timing_paths -max_paths 1 -hold]]
    set ok [expr {$setup >= 0 && $hold >= 0 ? "TIMING MET" : "TIMING FAILED"}]
    file copy -force $here/vivado_projects/$name/$name.runs/impl_1/$top.bit $here/output/$name.bit
    lappend summary "$name.bit  $ok  setup slack $setup ns, hold slack $hold ns"
    close_design
}
puts "\n==== ALL BITSTREAMS ARE IN $here/output ===="
set f [open $here/output/summary.txt w]
foreach s $summary { puts $s; puts $f $s }
close $f
