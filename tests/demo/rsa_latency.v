// rsa_latency.v: cycles for exponents with 0 to 16 one bits (README 12.2)
// Counts from the clock after start; add 1 to compare with the formula.
`timescale 1ns/1ps
module lat; reg clk=0; always #5 clk=~clk; reg rst_n=0,start=0; reg [15:0] e,n,m; integer k,c; wire busy,done,err; wire [15:0] r;
 rsa_modexp u(.clk(clk),.rst_n(rst_n),.start(start),.base_in(m),.exp_in(e),.mod_in(n),.busy(busy),.done(done),.error(err),.result(r),.hold(1'b0),.fault(1'b0),.dep_en(1'b0),.dep_sel(2'd0),.dep_val(16'd0));
 task go(input [15:0] mm,ee,nn); begin m=mm;e=ee;n=nn; @(negedge clk) start=1; @(posedge clk); #1 start=0; c=0; while(!done) begin @(posedge clk); #1 c=c+1; end $display("LAT %0d %0d %0d %0d %0d",mm,ee,nn,r,c); end endtask
 initial begin repeat(3)@(posedge clk); #1 rst_n=1; @(posedge clk);
  for(k=0;k<=16;k=k+1) go(16'h1234,(17'd1<<k)-1,16'hEC4B);
  go(5,3,33); go(26,7,33); go(16'h4453,19,16'hD987); go(16'h6E34,16'h662B,16'hD987); go(2,17,16'hEC4B); go(16'h4A0B,17,16'hEC4B); $finish; end endmodule
