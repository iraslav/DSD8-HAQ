// cycle_trace.v -- cycle-by-cycle view of the DSD-8: stages, timing, outputs
// Owner: B (verification). Not a pass/fail unit test (so it is not named
// tb_*.v and make test does not run it): a viewer for the report,
// the demo and the oral defence ("show me where your design waits").
//
// Runs program.hex (in the current directory; run_cycle_trace.bat makes it)
// on dsd8_cpu + instr_memory + io_bus + the reference peripherals and prints:
//   1. one line per CLOCK CYCLE: cycle number, time, pipeline stage of the
//      multi-cycle FSM (FETCH / EXECUTE / WRITEBACK / MEM_IO / HALTED), PC,
//      instruction, the control signals of that cycle and what is committed
//      at the end of it (register, memory, flags, PC, I/O)
//   2. one line per INSTRUCTION: start cycle, retire cycle, cycles taken
//   3. a SUMMARY: instructions, cycles, CPI, time at the simulation clock and
//      at the board clock, cycles per instruction type, I/O stall cycles,
//      final register values and output ports
// It also writes cycle_trace.vcd for GTKWave / Vivado's waveform viewer.

`timescale 1ns/1ps

module tb_cycle_trace;

    parameter integer CLK_NS     = 10;       // simulation clock period
    parameter integer BOARD_NS   = 40;       // board core clock: 100 MHz / 4 = 25 MHz
    parameter integer MAX_CYCLES = 20000;

    reg clk = 0, rst_n = 0;
    always #(CLK_NS / 2) clk = ~clk;

    wire [8:0]  imem_addr;  wire [15:0] imem_data;
    wire [7:0]  io_port, io_wdata, io_rdata;  wire io_rd, io_wr, io_ready;
    wire        halted, retire, retire_rf_we, retire_mem_we;
    wire [8:0]  retire_pc;  wire [15:0] retire_ir;  wire [2:0] retire_rf_addr;
    wire [7:0]  retire_rf_data, retire_mem_addr, retire_mem_data;  wire [3:0] retire_flags;
    wire [7:0]  leds, seg_value, seg_enable, periph_port, periph_wdata, periph_rdata;
    wire        periph_rd, periph_wr, periph_ready;

    dsd8_cpu uut (.clk(clk), .rst_n(rst_n), .imem_addr(imem_addr), .imem_data(imem_data),
        .io_port(io_port), .io_wdata(io_wdata), .io_rdata(io_rdata), .io_rd(io_rd), .io_wr(io_wr),
        .io_ready(io_ready), .halted(halted), .retire(retire), .retire_pc(retire_pc),
        .retire_ir(retire_ir), .retire_rf_we(retire_rf_we), .retire_rf_addr(retire_rf_addr),
        .retire_rf_data(retire_rf_data), .retire_mem_we(retire_mem_we),
        .retire_mem_addr(retire_mem_addr), .retire_mem_data(retire_mem_data),
        .retire_flags(retire_flags));
    instr_memory imem (.clk(clk), .addr(imem_addr), .data(imem_data));     // IMAGE = "program.hex"
    io_bus iob (.clk(clk), .rst_n(rst_n), .io_port(io_port), .io_wdata(io_wdata), .io_rdata(io_rdata),
        .io_rd(io_rd), .io_wr(io_wr), .io_ready(io_ready), .switches(8'h00), .buttons(5'h00),
        .leds(leds), .seg_value(seg_value), .seg_enable(seg_enable), .periph_port(periph_port),
        .periph_wdata(periph_wdata), .periph_rdata(periph_rdata), .periph_rd(periph_rd),
        .periph_wr(periph_wr), .periph_ready(periph_ready));
    dsd8_ref_peripherals per (.clk(clk), .rst_n(rst_n), .periph_port(periph_port),
        .periph_wdata(periph_wdata), .periph_rdata(periph_rdata), .periph_rd(periph_rd),
        .periph_wr(periph_wr), .periph_ready(periph_ready));

    // ---------------- disassembler (for readable output) ----------------
    reg [8*22:1] asm_text;
    reg [8*3:1]  bnames [0:7];
    initial begin
        bnames[0] = "BEQ"; bnames[1] = "BNE"; bnames[2] = "BCS"; bnames[3] = "BCC";
        bnames[4] = "BMI"; bnames[5] = "BPL"; bnames[6] = "BVS"; bnames[7] = "BVC";
    end
    task disasm(input [15:0] w);
        reg [2:0] a, b, c;
        begin
            a = w[11:9]; b = w[8:6]; c = w[5:3];
            case (w[15:12])
                4'h0: $sformat(asm_text, "NOP");
                4'h1: $sformat(asm_text, "LDI R%0d, 0x%02h", a, w[7:0]);
                4'h2: $sformat(asm_text, "LD  R%0d, [R%0d]", a, b);
                4'h3: $sformat(asm_text, "ST  [R%0d], R%0d", b, a);
                4'h4: $sformat(asm_text, "ADD R%0d, R%0d, R%0d", a, b, c);
                4'h5: $sformat(asm_text, "SUB R%0d, R%0d, R%0d", a, b, c);
                4'h6: $sformat(asm_text, "AND R%0d, R%0d, R%0d", a, b, c);
                4'h7: if (b == c) $sformat(asm_text, "MOV R%0d, R%0d", a, b);
                      else        $sformat(asm_text, "OR  R%0d, R%0d, R%0d", a, b, c);
                4'h8: $sformat(asm_text, "XOR R%0d, R%0d, R%0d", a, b, c);
                4'h9: $sformat(asm_text, "SHL R%0d, R%0d", a, b);
                4'hA: $sformat(asm_text, "SHR R%0d, R%0d", a, b);
                4'hB: $sformat(asm_text, "CMP R%0d, R%0d", b, c);
                4'hC: $sformat(asm_text, "JMP 0x%03h", w[8:0]);
                4'hD: $sformat(asm_text, "%0s 0x%03h", bnames[a], w[8:0]);
                4'hE: if (w[8]) $sformat(asm_text, "OUT 0x%02h, R%0d", w[7:0], a);
                      else      $sformat(asm_text, "IN  R%0d, 0x%02h", a, w[7:0]);
                default: $sformat(asm_text, "HLT");
            endcase
        end
    endtask

    // ---------------- per-cycle table ----------------
    integer cyc = 0, n_instr = 0, start_cyc = 1, stall_cycles = 0, f, last_retire = 0;
    reg [8*4:1] opname [0:15];
    initial begin
        opname[0]="NOP"; opname[1]="LDI"; opname[2]="LD"; opname[3]="ST"; opname[4]="ADD"; opname[5]="SUB";
        opname[6]="AND"; opname[7]="OR"; opname[8]="XOR"; opname[9]="SHL"; opname[10]="SHR"; opname[11]="CMP";
        opname[12]="JMP"; opname[13]="Bcc"; opname[14]="I/O"; opname[15]="HLT";
    end
    reg [8*4:1] flagtxt;
    integer op_cycles [0:15];
    integer op_count  [0:15];
    integer i;
    reg [8*10:1] stage;
    reg [8*34:1] commit;
    reg [3:0]    op;

    initial for (i = 0; i < 16; i = i + 1) begin op_cycles[i] = 0; op_count[i] = 0; end

    initial begin
        $dumpfile("cycle_trace.vcd");
        $dumpvars(0, tb_cycle_trace);
    end

    // sample in the middle of each cycle (falling edge), when every signal of
    // that cycle has settled; enables shown here commit at the NEXT rising edge
    always @(negedge clk) if (rst_n && cyc < MAX_CYCLES) begin
        cyc = cyc + 1;
        case (uut.u_cu.state)
            3'd0:    stage = "FETCH";
            3'd1:    stage = "EXECUTE";
            3'd2:    stage = "WRITEBACK";
            3'd3:    stage = (io_ready ? "MEM_IO" : "MEM_IO*");
            default: stage = "HALTED";
        endcase
        if (uut.u_cu.state == 3'd3 && !io_ready) stall_cycles = stall_cycles + 1;
        disasm(imem_data);
        commit = "";
        flagtxt = "";
        if (retire) begin
            if (retire_rf_we)       $sformat(commit, "R%0d <= %02h", retire_rf_addr, retire_rf_data);
            else if (retire_mem_we) $sformat(commit, "MEM[%02h] <= %02h", retire_mem_addr, retire_mem_data);
            else if (io_wr)         $sformat(commit, "PORT %02h <= %02h", io_port, io_wdata);
            else if (uut.pc_load)   $sformat(commit, "PC <= %03h (jump)", uut.addr9);
            else if (imem_data == 16'hF000) $sformat(commit, "HALT");
            else if (uut.flags_we)  $sformat(commit, "flags only");
            else                    $sformat(commit, "PC <= %03h", imem_addr + 9'd1);
            $sformat(flagtxt, "%s%s%s%s", retire_flags[3] ? "Z" : "-", retire_flags[2] ? "N" : "-",
                                          retire_flags[1] ? "C" : "-", retire_flags[0] ? "V" : "-");
        end
        if (uut.u_cu.state != 3'd4 || retire)
            $display("%5d %8d  %-10s %03h  %04h  %-22s  %b  %b   %b  %b  %b  %b%b    %b   %4s   %0s",
                     cyc, (cyc - 1) * CLK_NS, stage, imem_addr, imem_data, asm_text,
                     uut.rf_we, uut.mem_we, uut.flags_we, uut.pc_en, uut.pc_load, io_rd, io_wr,
                     retire, flagtxt, commit);
        if (retire) begin
            n_instr = n_instr + 1;
            op = imem_data[15:12];
            op_cycles[op] = op_cycles[op] + (cyc - start_cyc + 1);
            op_count[op]  = op_count[op] + 1;
            $fdisplay(f, "%5d  %03h  %-22s  start %5d  retire %5d  cycles %0d",
                      n_instr, imem_addr, asm_text, start_cyc, cyc, cyc - start_cyc + 1);
            start_cyc = cyc + 1;
            last_retire = cyc;
        end
    end

    initial begin
        f = $fopen("cycle_trace_instructions.txt", "w");
        $display("");
        $display("CYCLE-BY-CYCLE TRACE   (* = waiting for io_ready; enables commit at the end of the cycle)");
        $display("cycle  time(ns)  stage      PC   IR    instruction             rf mem fl pc ld rdwr  ret  ZNCV   committed at the end of the cycle");
        $display("-----  --------  ---------  ---  ----  ----------------------  -- --- -- -- -- ----  ---  ----   ---------------------------------");
        repeat (4) @(posedge clk);
        rst_n = 1;
        while (!halted && cyc < MAX_CYCLES) @(posedge clk);
        repeat (2) @(posedge clk);
        $fclose(f);

        $display("");
        $display("SUMMARY");
        $display("  instructions retired : %0d", n_instr);
        $display("  clock cycles         : %0d (from reset release to HLT retiring)", last_retire);
        $display("  average CPI          : %0d.%02d cycles per instruction",
                 last_retire / n_instr, (last_retire * 100 / n_instr) % 100);
        $display("  I/O stall cycles     : %0d", stall_cycles);
        $display("  run time, simulation : %0d ns at %0d ns per cycle (%0d MHz)", last_retire * CLK_NS, CLK_NS, 1000 / CLK_NS);
        $display("  run time, board      : %0d ns = %0d.%01d us at %0d MHz core clock",
                 last_retire * BOARD_NS, last_retire * BOARD_NS / 1000, (last_retire * BOARD_NS / 100) % 10, 1000 / BOARD_NS);
        $display("");
        $display("  cycles per instruction type (FETCH + EXECUTE + WRITEBACK, plus waits for I/O):");
        for (i = 0; i < 16; i = i + 1)
            if (op_count[i] > 0) begin
                $display("    %-4s  executed %4d times, %5d cycles, %0d.%02d cycles each", opname[i],
                         op_count[i], op_cycles[i], op_cycles[i] / op_count[i], (op_cycles[i] * 100 / op_count[i]) % 100);
            end
        $display("");
        $display("  final registers : R0=%02h R1=%02h R2=%02h R3=%02h R4=%02h R5=%02h R6=%02h R7=%02h",
                 uut.u_rf.regs[0], uut.u_rf.regs[1], uut.u_rf.regs[2], uut.u_rf.regs[3],
                 uut.u_rf.regs[4], uut.u_rf.regs[5], uut.u_rf.regs[6], uut.u_rf.regs[7]);
        $display("  final flags     : Z=%b N=%b C=%b V=%b", uut.flags_out[3], uut.flags_out[2], uut.flags_out[1], uut.flags_out[0]);
        $display("  outputs         : LEDs=%02h (%b)  7-seg value=%02h enable=%02h", leds, leds, seg_value, seg_enable);
        $display("");
        $display("  per-instruction timing  -> cycle_trace_instructions.txt");
        $display("  waveform (GTKWave/Vivado) -> cycle_trace.vcd");
        $finish;
    end

endmodule
