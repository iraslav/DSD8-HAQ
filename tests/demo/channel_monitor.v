// channel_monitor.v: print every byte that crosses the mailbox (README 12.4)
`timescale 1ns/1ps
module mon; reg clk=0; always #5 clk=~clk; reg rst_n=0; reg [7:0] sw=0; reg [6:0] swb=0; reg [4:0] btn=0;
 wire [7:0] l; wire [6:0] la,s; wire [3:0] an; wire h;
 dsd8_secure_top #(.IMAGE_A("server.hex"),.IMAGE_B("client.hex"),.CLK_DIV(4),.DEBOUNCE_BITS(3),.REFRESH_BITS(4)) x(.clk(clk),.rst_n(rst_n),.switches(sw),.switches_b(swb),.buttons(btn),.leds(l),.seg(s),.an(an),.leds_a(la),.halted(h));
 integer n=0; always @(posedge x.cpu_clk) if(x.cpu_rst_n) begin n=n+1;
  if(x.u_mbox.a_wr && x.u_mbox.a_port==8'h60) $display("%0d AB %h",n,x.u_mbox.a_wdata);
  if(x.u_mbox.b_wr && x.u_mbox.b_port==8'h60) $display("%0d BA %h",n,x.u_mbox.b_wdata); end
 always @(l) $display("%0d LED %h",n,l); always @(la) $display("%0d LEDA %h",n,la);
 always @(x.u_enc_a.eng_busy) $display("%0d ENGA %b",n,x.u_enc_a.eng_busy);
 always @(x.u_enc_b.eng_busy) $display("%0d ENGB %b",n,x.u_enc_b.eng_busy);
 initial begin if($test$plusargs("good")) begin sw=8'h71; swb=7'h2b; end repeat(200)@(posedge clk); rst_n=1;
  if($test$plusargs("good")) wait(h===1); else repeat(20000)@(posedge clk);
  $display("%0d END halted %b",n,h); $finish; end
endmodule
