DSD-8 for the Digilent Nexys 4 DDR (xc7a100tcsg324-1)
Extract to C:\DSD8_Nexys4DDR and follow GUIDE.pdf.
build.tcl     run in Vivado: Tools > Run Tcl Script
rtl/          Verilog sources (board tops: nexys4ddr_dsd8, nexys4ddr_secure)
constraints/  pin and clock constraints, one file per board top
programs/     the program words, for reference (already inside instr_memory.v)
sim/          testbench for both board tops
