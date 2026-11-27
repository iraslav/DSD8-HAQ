// wave_secure.v -- adds a VCD dump to the two-processor demo (tb_dsd8_secure_top)
// without changing that testbench. Compiled as a second root module:
//   iverilog -g2005 -s tb_dsd8_secure_top -s wave_secure ... tb/tb_dsd8_secure_top.v tb/wave_secure.v
// Open the result with:  gtkwave build\secure_top.vcd tb\wave_secure.gtkw
module wave_secure;
    initial begin
        $dumpfile("build/secure_top.vcd");
        $dumpvars(0, tb_dsd8_secure_top);
    end
endmodule
