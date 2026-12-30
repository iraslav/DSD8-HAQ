module prog_counter (
    input  wire       clk,
    input  wire       rst_n,
    input  wire       pc_en,        // advance or load this cycle
    input  wire       pc_load,      // 1 = load branch_addr, 0 = increment
    input  wire [8:0] branch_addr,
    output reg  [8:0] pc
);


    always @(posedge clk) begin
        if (!rst_n) begin
            pc <= 9'h000;
        end else if (pc_en) begin
            pc <= pc_load ? branch_addr : pc + 9'd1;
        end
    end

endmodule
