// nexys4ddr_secure.v -- Nexys 4 DDR board top for the two-processor RSA design
// Wraps dsd8_secure_top; unused display digits and decimal points are off.
module nexys4ddr_secure #(
    parameter integer CLK_DIV       = 4,     // 100 MHz / 4 = 25 MHz core clock
    parameter integer DEBOUNCE_BITS = 20,
    parameter integer REFRESH_BITS  = 17
) (
    input  wire       clk,        // 100 MHz
    input  wire       rst_n,      // SW15: down = reset, up = run
    input  wire [7:0] switches,   // SW7..SW0  = key byte of processor A (0x71)
    input  wire [6:0] switches_b, // SW14..SW8 = key byte of processor B (0x2B)
    input  wire [4:0] buttons,    // {BTNU, BTND, BTNL, BTNR, BTNC}
    output wire [7:0] leds,       // LD7..LD0  = processor B
    output wire [6:0] leds_a,     // LD14..LD8 = processor A
    output wire       halted,     // LD15 = both processors finished
    output wire [6:0] seg,        // {CG..CA}, active low
    output wire       dp,         // active low
    output wire [7:0] an          // active low
);
    assign an[7:4] = 4'b1111;
    assign dp      = 1'b1;

    dsd8_secure_top #(.CLK_DIV(CLK_DIV), .DEBOUNCE_BITS(DEBOUNCE_BITS), .REFRESH_BITS(REFRESH_BITS))
        u_dsd8 (.clk(clk), .rst_n(rst_n), .switches(switches), .switches_b(switches_b),
                .buttons(buttons), .leds(leds), .seg(seg), .an(an[3:0]), .leds_a(leds_a), .halted(halted));
endmodule
