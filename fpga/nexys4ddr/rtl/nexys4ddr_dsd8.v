// nexys4ddr_dsd8.v -- Nexys 4 DDR board top for the basic DSD-8 processor
// Wraps dsd8_top. The Nexys 4 DDR has 8 display digits and a decimal point;
// the design uses 4 digits, so the other 4 and the points are switched off.
//   PROGRAM: 1 = switch/LED check, 36 = multiply, 37 = popcount,
//            38 = bubble sort, 39 = max/min
module nexys4ddr_dsd8 #(
    parameter integer PROGRAM       = 36,
    parameter integer CLK_DIV       = 4,     // 100 MHz / 4 = 25 MHz core clock
    parameter integer DEBOUNCE_BITS = 20,
    parameter integer REFRESH_BITS  = 17
) (
    input  wire       clk,        // 100 MHz
    input  wire       rst_n,      // SW15: down = reset, up = run
    input  wire [7:0] switches,   // SW7..SW0
    input  wire [4:0] buttons,    // {BTNU, BTND, BTNL, BTNR, BTNC}
    output wire [7:0] leds,       // LD7..LD0
    output wire       halted,     // LD15
    output wire [6:0] seg,        // {CG..CA}, active low
    output wire       dp,         // active low
    output wire [7:0] an          // active low
);
    assign an[7:4] = 4'b1111;
    assign dp      = 1'b1;

    dsd8_top #(.IMAGE(PROGRAM), .CLK_DIV(CLK_DIV), .DEBOUNCE_BITS(DEBOUNCE_BITS), .REFRESH_BITS(REFRESH_BITS))
        u_dsd8 (.clk(clk), .rst_n(rst_n), .switches(switches), .buttons(buttons),
                .leds(leds), .seg(seg), .an(an[3:0]), .halted(halted));
endmodule
