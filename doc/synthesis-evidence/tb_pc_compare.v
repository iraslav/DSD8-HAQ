`timescale 1ns/1ps
module tb_pc_compare;
  reg clk=0, rst_n=0, pc_en=0, pc_load=0;
  reg [8:0] branch_addr=0;
  wire [8:0] pc_rtl, pc_synth;
  integer checks=0;
  always #5 clk=~clk;
  prog_counter rtl_model(clk, rst_n, pc_en, pc_load, branch_addr, pc_rtl);
  prog_counter_mapped synthesized(clk, rst_n, pc_en, pc_load, branch_addr, pc_synth);

  task step(input release_reset, input enable, input load,
            input [8:0] target, input [8:0] expected);
    begin
      @(negedge clk);
      rst_n=release_reset; pc_en=enable; pc_load=load; branch_addr=target;
      @(posedge clk); #1;
      if (pc_rtl !== expected || pc_synth !== expected)
        $fatal(1, "expected=%h RTL=%h synthesized=%h", expected, pc_rtl, pc_synth);
      checks=checks+1;
      $display("%0t expected=%h RTL=%h synthesized=%h", $time, expected, pc_rtl, pc_synth);
    end
  endtask

  initial begin
    $dumpfile("pc-rtl-vs-synth.vcd");
    $dumpvars(1, tb_pc_compare);
    step(0,0,0,9'h000,9'h000);
    step(1,1,1,9'h004,9'h004);
    step(1,1,0,9'h000,9'h005);
    step(1,1,1,9'h00A,9'h00A);
    step(1,0,1,9'h00F,9'h00A);
    step(0,1,1,9'h00F,9'h000);
    $display("PASS: %0d directed checks against expected values", checks);
    #14; $finish;
  end
endmodule
