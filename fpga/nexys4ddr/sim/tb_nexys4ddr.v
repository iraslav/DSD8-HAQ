// tb_nexys4ddr.v -- checks both Nexys 4 DDR board tops with the board programs
// (short debounce and refresh counters; everything else as on the board)
`timescale 1ns/1ps
module tb_nexys4ddr;
    reg clk = 0; always #5 clk = ~clk;
    integer errors = 0;
    task check(input ok, input [511:0] msg);
        if (ok !== 1'b1) begin errors = errors + 1; $display("  ERROR: %0s", msg); end
    endtask

    reg rst_n = 0; reg [7:0] sw = 8'hA5; reg [4:0] btn = 0;
    wire [7:0] l1, l36, l37, l38, l39; wire h1, h36, h37, h38, h39;
    wire [6:0] s1, s36, s37, s38, s39; wire [7:0] a1, a36, a37, a38, a39; wire d1, d36, d37, d38, d39;
`define TOP(P,L,H,S,D,A) nexys4ddr_dsd8 #(.PROGRAM(P), .DEBOUNCE_BITS(3), .REFRESH_BITS(4)) t``P \
        (.clk(clk), .rst_n(rst_n), .switches(sw), .buttons(btn), .leds(L), .halted(H), .seg(S), .dp(D), .an(A));
    `TOP(1, l1, h1, s1, d1, a1)
    `TOP(36, l36, h36, s36, d36, a36)
    `TOP(37, l37, h37, s37, d37, a37)
    `TOP(38, l38, h38, s38, d38, a38)
    `TOP(39, l39, h39, s39, d39, a39)

    reg srst = 0; reg [7:0] ka = 8'h00; reg [6:0] kb = 7'h2B; reg [4:0] sbtn = 0;
    wire [7:0] sl, sa; wire [6:0] sla, ss; wire sh, sd;
    nexys4ddr_secure #(.DEBOUNCE_BITS(3), .REFRESH_BITS(4)) sec (.clk(clk), .rst_n(srst), .switches(ka),
        .switches_b(kb), .buttons(sbtn), .leds(sl), .leds_a(sla), .halted(sh), .seg(ss), .dp(sd), .an(sa));

    // read a digit from the display pins
    function [3:0] hex(input [6:0] s);
        case (s)
            7'h40: hex=0; 7'h79: hex=1; 7'h24: hex=2; 7'h30: hex=3; 7'h19: hex=4; 7'h12: hex=5; 7'h02: hex=6; 7'h78: hex=7;
            7'h00: hex=8; 7'h10: hex=9; 7'h08: hex=10; 7'h03: hex=11; 7'h46: hex=12; 7'h21: hex=13; 7'h06: hex=14; default: hex=15;
        endcase
    endfunction
    reg [3:0] c1=0, c0=0, m1=0, m0=0, b0=0, p1=0, p0=0;
    always @(posedge clk) begin
        if (!sa[0]) c0 <= hex(ss);  if (!sa[1]) c1 <= hex(ss);
        if (!a39[0]) m0 <= hex(s39); if (!a39[1]) m1 <= hex(s39);
        if (!a1[0]) p0 <= hex(s1); if (!a1[1]) p1 <= hex(s1);
        if (!a38[0]) b0 <= hex(s38);
        if (rst_n) begin
            check({a1[7:4],a36,a37,a38[7:1],a39[7:2],sa[7:4]} === {4'hF,8'hFF,8'hFF,7'h7F,6'h3F,4'hF}, "a digit that should be off is on");
            check(d1 & d36 & d37 & d38 & d39 & sd, "decimal point on");
        end
    end

    task wait_sec; integer t; begin
        t = 0; while (!sh && t < 400000) begin @(posedge clk); t = t + 1; end
        repeat (200) @(posedge clk);
    end endtask

    initial begin
        repeat (40) @(posedge clk);
        // start, reset and start again, as at the demo
        rst_n = 1; repeat (12000) @(posedge clk);
        rst_n = 0; repeat (100) @(posedge clk);
        check(l36 === 0 && !h36, "reset does not clear the LEDs");
        rst_n = 1; repeat (12000) @(posedge clk);
        $display("  T36 LEDs %h halted %b | T37 LEDs %h | T38 LEDs %h digit %h | T39 LEDs %h display %h%h | check LEDs %h display %h%h",
                 l36, h36, l37, l38, b0, l39, m1, m0, l1, p1, p0);
        check(l36 === 8'h5B && h36, "T36"); check(l37 === 8'h06 && h37, "T37");
        check(l38 === 8'h01 && h38 && b0 === 9, "T38"); check(l39 === 8'hFE && h39 && {m1,m0} === 8'h00, "T39");
        check(l1 === 8'hA5 && !h1 && {p1,p0} === 8'hA5, "switch check program");

        // RSA: wrong key, then right key and BTNC
        srst = 1; repeat (60000) @(posedge clk);
        $display("  RSA wrong key : LEDs %h display %h%h halted %b", sl, c1, c0, sh);
        check(sl === 8'h01 && {c1,c0} === 8'hEE && !sh, "RSA wrong key");
        ka = 8'h71; sbtn = 5'b00001; repeat (300) @(posedge clk); sbtn = 0; wait_sec;
        $display("  RSA right key : LEDs %h display %h%h LD14-8 %h halted %b", sl, c1, c0, sla, sh);
        check(sl === 8'hFF && {c1,c0} === 8'h38 && sla === 7'h21 && sh, "RSA right key");
        // DEBUG mode: BTNU held while SW15 goes up
        srst = 0; repeat (100) @(posedge clk); sbtn = 5'b10000; repeat (50) @(posedge clk);
        srst = 1; repeat (200) @(posedge clk); sbtn = 0; wait_sec;
        $display("  RSA debug mode: LEDs %h display %h%h LD14-8 %h halted %b", sl, c1, c0, sla, sh);
        check(sl === 8'hFF && {c1,c0} === 8'hDB && sla === 7'h7F && sh, "RSA debug mode");
        if (errors == 0) $display("TESTBENCH: PASS"); else $display("TESTBENCH: FAIL (%0d errors)", errors);
        $finish;
    end
endmodule
