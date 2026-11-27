# constraints.sdc -- timing constraints for the DSD-8 core (dsd8_cpu) in SkyWater 130 nm
# 20 ns = 50 MHz (the board runs the core at 25 MHz)
create_clock -name clk -period 20.0 [get_ports clk]
set_input_delay  4.0 -clock clk [delete_from_list [all_inputs] [get_ports clk]]
set_output_delay 4.0 -clock clk [all_outputs]
set_driving_cell -lib_cell sky130_fd_sc_hd__inv_2 -pin Y [all_inputs]
set_load 0.0334 [all_outputs]
