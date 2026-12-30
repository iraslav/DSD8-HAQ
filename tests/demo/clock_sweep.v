// clock_sweep.v: run T36 and the two-processor program at one CLK_DIV setting (README 12.5)
`timescale 1ns/1ps
module sweep;
 reg clk=0; always #5 clk=~clk; reg rst_n=0; parameter D=4;
 wire [7:0] l,l2; wire [6:0] s,s2,la; wire [3:0] a,a2; wire h,h2; time t0,t1,t2;
 dsd8_top #(.IMAGE("program.hex"),.CLK_DIV(D),.DEBOUNCE_BITS(3),.REFRESH_BITS(4)) c(.clk(clk),.rst_n(rst_n),.switches(8'h0),.buttons(5'h0),.leds(l),.seg(s),.an(a),.halted(h));
 dsd8_secure_top #(.IMAGE_A("server.hex"),.IMAGE_B("client.hex"),.CLK_DIV(D),.DEBOUNCE_BITS(3),.REFRESH_BITS(4)) x(.clk(clk),.rst_n(rst_n),.switches(8'h71),.switches_b(7'h2B),.buttons(5'h0),.leds(l2),.seg(s2),.an(a2),.leds_a(la),.halted(h2));
 integer nc=0, ns=0; always @(posedge c.cpu_clk) if(c.cpu_rst_n && !h) nc=nc+1; always @(posedge x.cpu_clk) if(x.cpu_rst_n && !h2) ns=ns+1;
 initial begin repeat(200) @(posedge clk); rst_n=1; t0=$time; end
 initial begin wait(h===1 && rst_n); t1=$time; wait(h2===1); t2=$time; $display("DIV %0d core cycles %0d time %0d ns led %h | secure cycles %0d time %0d ns led %h %h", D,nc,(t1-t0)/1,l,ns,(t2-t0),l2,la); $finish; end
endmodule
