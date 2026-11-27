// rsa_wave.v -- clock-level waveform + text log of the RSA enclave driven by one DSD-8
// (presentation aid; not a pass/fail unit test, so it is not named tb_*).
//
//   default      : tests/wave/W1_rsa_encrypt.asm  SECURE mode, N=33 E=3 D=7, 5 -> 26 -> 5
//   -DDEBUG_DEMO : tests/wave/W2_rsa_debug.asm    DEBUG mode, breakpoint / STEP / RESUME
//
// Run with run_rsa_wave.bat (Windows) or:
//   iverilog -g2005 -s rsa_wave [-DDEBUG_DEMO] -o build/rsa_wave.vvp rtl/*.v tb/rsa_wave.v
//   vvp build/rsa_wave.vvp
// Writes build/rsa_wave_<encrypt|debug>.vcd and build/rsa_wave_<encrypt|debug>.txt.
// Open the waveform with tb/rsa_wave_<encrypt|debug>.gtkw.
`timescale 1ns/1ps

module rsa_wave;
`ifdef DEBUG_DEMO
    localparam IMAGE = "tb/data/w2_rsa_debug.hex";
    localparam VCD   = "build/rsa_wave_debug.vcd";
    localparam LOG   = "build/rsa_wave_debug.txt";
    localparam STRAP = 1'b1;
`else
    localparam IMAGE = "tb/data/w1_rsa_encrypt.hex";
    localparam VCD   = "build/rsa_wave_encrypt.vcd";
    localparam LOG   = "build/rsa_wave_encrypt.txt";
    localparam STRAP = 1'b0;
`endif

    reg clk = 0, rst_n = 0;
    always #5 clk = ~clk;                         // 10 ns clock

    wire [8:0]  imem_addr;  wire [15:0] imem_data;
    wire [7:0]  io_port, io_wdata, io_rdata;  wire io_rd, io_wr, io_ready, halted;
    wire [7:0]  leds, seg_value, seg_enable, pport, pwdata, prdata, enc_rdata;
    wire        prd, pwr, pready, enc_ready, enc_sel;
    wire ret, rfwe, memwe; wire [8:0] rpc; wire [15:0] rir; wire [2:0] rfa; wire [7:0] rfd, mema, memd; wire [3:0] rfl;

    dsd8_cpu cpu (.clk(clk), .rst_n(rst_n), .imem_addr(imem_addr), .imem_data(imem_data),
        .io_port(io_port), .io_wdata(io_wdata), .io_rdata(io_rdata), .io_rd(io_rd), .io_wr(io_wr),
        .io_ready(io_ready), .halted(halted), .retire(ret), .retire_pc(rpc), .retire_ir(rir),
        .retire_rf_we(rfwe), .retire_rf_addr(rfa), .retire_rf_data(rfd), .retire_mem_we(memwe),
        .retire_mem_addr(mema), .retire_mem_data(memd), .retire_flags(rfl));
    instr_memory #(.IMAGE(IMAGE)) imem (.clk(clk), .addr(imem_addr), .data(imem_data));
    io_bus iob (.clk(clk), .rst_n(rst_n), .io_port(io_port), .io_wdata(io_wdata), .io_rdata(io_rdata),
        .io_rd(io_rd), .io_wr(io_wr), .io_ready(io_ready), .switches(8'h00), .buttons(5'h00),
        .leds(leds), .seg_value(seg_value), .seg_enable(seg_enable), .periph_port(pport),
        .periph_wdata(pwdata), .periph_rdata(prdata), .periph_rd(prd), .periph_wr(pwr), .periph_ready(pready));
    rsa_enclave #(.BASE(8'h50), .DBG_BASE(8'h70)) enc (.clk(clk), .rst_n(rst_n), .dbg_strap(STRAP),
        .port(pport), .wdata(pwdata), .rd(prd), .wr(pwr), .rdata(enc_rdata), .ready(enc_ready), .sel(enc_sel));
    assign prdata = enc_rdata;
    assign pready = enc_ready | ((prd | pwr) & ~enc_sel);

    // ================= readable helper signals for GTKWave (ASCII) =================
    // processor
    reg [8*10:1] cpu_stage;
    reg [8*22:1] cpu_instr;
    reg [8*10:1] port_name;
    // engine
    reg [8*9:1]  eng_state;          // IDLE / CHECK / MULTIPLY
    reg [8*12:1] eng_doing;          // res=res*b / b=b*b
    wire         exp_bit  = enc.u_engine.ex[0];          // exponent bit being processed
    wire         y_bit    = enc.u_engine.my[15];         // multiplier bit used this clock
    wire [15:0]  exponent = enc.u_engine.ex;
    wire [15:0]  y_shift  = enc.u_engine.my;
    wire [4:0]   bits_left  = enc.u_engine.bits_left;
    wire [4:0]   steps_left = enc.u_engine.steps_left;
    wire [15:0]  r_partial  = enc.u_engine.mr;
    wire [15:0]  res        = enc.u_engine.res;
    wire [15:0]  b_power    = enc.u_engine.b;
    wire [15:0]  x_operand  = enc.u_engine.mx;
    wire [15:0]  modulus    = enc.u_engine.n;
    wire         eng_busy   = enc.u_engine.busy;
    wire         eng_done   = enc.u_engine.done;
    wire         mul_done   = enc.u_engine.ev_mul;
    wire [15:0]  result     = enc.u_engine.result;
    // debugger
    wire         dbg_halted = enc.halted, dbg_hold = enc.hold, dbg_step = enc.run_one, dbg_bp_hit = enc.bp_hit;
    wire [15:0]  dbg_cycles = enc.cycle_cnt;

    reg [8*3:1] bn [0:7];
    initial begin bn[0]="BEQ"; bn[1]="BNE"; bn[2]="BCS"; bn[3]="BCC"; bn[4]="BMI"; bn[5]="BPL"; bn[6]="BVS"; bn[7]="BVC"; end
    always @(*) begin : decode
        reg [2:0] a, b, c;
        a = imem_data[11:9]; b = imem_data[8:6]; c = imem_data[5:3];
        case (imem_data[15:12])
            4'h0: cpu_instr = "NOP";
            4'h1: $sformat(cpu_instr, "LDI R%0d, 0x%02h", a, imem_data[7:0]);
            4'h6: $sformat(cpu_instr, "AND R%0d, R%0d, R%0d", a, b, c);
            4'hD: $sformat(cpu_instr, "%0s 0x%03h", bn[a], imem_data[8:0]);
            4'hE: if (imem_data[8]) $sformat(cpu_instr, "OUT 0x%02h, R%0d", imem_data[7:0], a);
                  else              $sformat(cpu_instr, "IN  R%0d, 0x%02h", a, imem_data[7:0]);
            4'hF: cpu_instr = "HLT";
            default: $sformat(cpu_instr, "op %1h", imem_data[15:12]);
        endcase
        case (cpu.u_cu.state)
            3'd0: cpu_stage = "FETCH";   3'd1: cpu_stage = "EXECUTE"; 3'd2: cpu_stage = "WRITEBACK";
            3'd3: cpu_stage = (io_ready ? "MEM_IO" : "MEM_IO*"); default: cpu_stage = "HALTED";
        endcase
        if (!(io_rd | io_wr)) port_name = "-";
        else case (io_port)
            8'h02: port_name = "LEDS";     8'h10: port_name = "SEG_VAL";  8'h11: port_name = "SEG_EN";
            8'h50: port_name = "MSG_LO";   8'h51: port_name = "MSG_HI";   8'h52: port_name = "N_LO";     8'h53: port_name = "N_HI";
            8'h54: port_name = "E_LO";     8'h55: port_name = "E_HI";     8'h56: port_name = "D_LO";     8'h57: port_name = "D_HI";
            8'h58: port_name = "CTRL";     8'h59: port_name = "STATUS";   8'h5A: port_name = "RES_LO";   8'h5B: port_name = "RES_HI";
            8'h70: port_name = "DBG_CTRL"; 8'h71: port_name = "DBG_STAT"; 8'h72: port_name = "BP_CTRL";  8'h73: port_name = "BP_BIT";
            8'h76: port_name = "REG_SEL";  8'h77: port_name = "REG_LO";   8'h78: port_name = "REG_HI";
            default: $sformat(port_name, "port %02h", io_port);
        endcase
        case (enc.u_engine.state)
            2'd0: eng_state = "IDLE"; 2'd1: eng_state = "CHECK"; default: eng_state = "MULTIPLY";
        endcase
        eng_doing = (enc.u_engine.state != 2'd2) ? "-" : (enc.u_engine.mul_dest_res ? "res=res*b" : "b=b*b");
    end

    // ================= text log =================
    function [8*24:1] lj(input [8*24:1] s);       // left-justify a string for the log
        integer k;
        begin lj = s; for (k = 0; k < 24; k = k + 1) if (lj[8*24 -: 8] == 8'h00) lj = lj << 8; end
    endfunction
    integer f, cyc = 0, stalls = 0, muls = 0, op = 0, op_start = 0, mul_in_op = 0;
    initial begin
        $dumpfile(VCD);
        $dumpvars(0, rsa_wave);
        f = $fopen(LOG);
        $fdisplay(f, "RSA ENCLAVE AT CLOCK LEVEL  (1 cycle = 10 ns in simulation, 40 ns on the board)");
        $fdisplay(f, "--------------------------------------------------------------------------------");
    end
    always @(posedge clk) if (rst_n) begin
        cyc = cyc + 1;
        if ((io_rd | io_wr) && !io_ready) stalls = stalls + 1;
        // processor: one line per retired instruction
        if (ret) begin
            if (io_rd | io_wr)
                $fdisplay(f, "cycle %5d  %5d ns  CPU  %0s  %0s %0s 0x%02h%0s", cyc, $time, lj(cpu_instr), lj(port_name), io_wr ? "<=" : "=>",
                          io_wr ? io_wdata : io_rdata, (io_port == 8'h5A && !STRAP) ? "   (the CPU waited for the engine)" : "");
            else
                $fdisplay(f, "cycle %5d  %5d ns  CPU  %0s", cyc, $time, lj(cpu_instr));
        end
        // engine: every clock while it works (first two multiplications step by step, later ones summarised)
        if (enc.u_engine.state == 2'd0 && enc.eng_start) begin
            op = op + 1; op_start = cyc; mul_in_op = 0;
            $fdisplay(f, "\ncycle %5d  %5d ns  ENGINE START  base=%04h exp=%04h (%b) mod=%04h", cyc, $time, enc.eng_base, enc.eng_exp, enc.eng_exp, enc.eng_mod);
            $fdisplay(f, "             cycle  state     bits_left exponent(bin)     bit  steps  y  r -> new r    res   b     note");
        end
        if (enc.u_engine.busy && !enc.hold) begin
            if (enc.u_engine.state == 2'd1)
                $fdisplay(f, "             %5d  CHECK     %2d        %b  %b    -      -  -              %04h  %04h  %0s", cyc, bits_left, exponent, exp_bit,
                          res, b_power, bits_left == 0 ? "all bits done -> result" : (exp_bit ? "bit = 1: res = res*b, then b = b*b" : "bit = 0: only b = b*b"));
            else if (mul_in_op < 2)
                $fdisplay(f, "             %5d  MULTIPLY  %2d        %b  %b    %2d     %b  %04h -> %04h  %04h  %04h  %0s", cyc, bits_left, exponent, exp_bit,
                          steps_left, y_bit, r_partial, enc.u_engine.step_out, res, b_power, lj(eng_doing));
            if (mul_done) begin
                muls = muls + 1; mul_in_op = mul_in_op + 1;
                $fdisplay(f, "             %5d  -> product %04h written to %0s   (multiplication %0d, 16 clocks)", cyc, enc.ev_value,
                          enc.u_engine.mul_dest_res ? "res" : "b  ", mul_in_op);
            end
        end
        if (STRAP && enc.hold && !enc.halted) $fdisplay(f, "             %5d  BREAKPOINT HIT: engine frozen at bits_left = %0d", cyc, bits_left);
        if (STRAP && io_wr && io_ready && io_port == 8'h70 && io_wdata[1]) $fdisplay(f, "             %5d  RESUME: engine runs freely again", cyc);
        if (STRAP && enc.run_one) $fdisplay(f, "             %5d  STEP: engine runs exactly this one clock (cycle counter %0d)", cyc, dbg_cycles);
        if (enc.u_engine.busy && enc.u_engine.state == 2'd1 && bits_left == 0)
            $fdisplay(f, "             %5d  ENGINE DONE  result = %04h after %0d cycles\n", cyc, res, cyc - op_start + 1);
    end

    initial begin
        repeat (4) @(posedge clk); rst_n = 1;
        fork : run
            begin wait (halted); disable run; end
            begin #200000; disable run; end
        join
        repeat (4) @(posedge clk);
        $fdisplay(f, "\nSUMMARY: %0d cycles, %0d RSA operations, %0d multiplications, CPU waited %0d cycles on the enclave; LEDs = %02h, 7-seg = %02h",
                  cyc, op, muls, stalls, leds, seg_value);
        $fclose(f);
        if (STRAP) $write("RSA wave demo (DEBUG mode): "); else $write("RSA wave demo (SECURE mode): ");
        $display("%0d cycles, %0d RSA operations, %0d multiplications, CPU waited %0d cycles; LEDs = %02h, 7-seg = %02h",
                 cyc, op, muls, stalls, leds, seg_value);
        $display("  waveform: %0s    clock-by-clock log: %0s", VCD, LOG);
        $finish;
    end
endmodule
