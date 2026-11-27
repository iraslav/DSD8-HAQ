# synth.tcl -- ASIC synthesis of the DSD-8 core with Yosys onto SkyWater sky130_fd_sc_hd cells
# run: yosys -c asic/synth.tcl   (from build/asic; needs env LIB = trimmed liberty file)
yosys -import
set rtl ../../rtl
foreach f {prog_counter instr_decoder register_file alu flags_reg data_memory control_unit dsd8_cpu} {
    read_verilog $rtl/$f.v
}
hierarchy -check -top dsd8_cpu
synth -top dsd8_cpu -flatten
dfflibmap -liberty $::env(LIB)
abc -D 20000 -liberty $::env(LIB)
opt_clean
hilomap -singleton -hicell sky130_fd_sc_hd__conb_1 HI -locell sky130_fd_sc_hd__conb_1 LO
setundef -zero
splitnets
opt_clean -purge
insbuf -buf sky130_fd_sc_hd__buf_2 A X
tee -o synth_stat.txt stat -liberty $::env(LIB)
write_verilog -noattr -noexpr -nohex -nodec dsd8_cpu_sky130.v
