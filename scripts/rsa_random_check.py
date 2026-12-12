#!/usr/bin/env python3
"""
rsa_random_check.py -- large random comparison of rtl/rsa_modexp.v against
Python's pow(), plus a check of the cycle-count formula on every operation.

    python3 scripts/rsa_random_check.py            # 10 000 vectors, seed 20261211
    python3 scripts/rsa_random_check.py 50000 7    # count, seed

The regular unit testbench (tb/tb_rsa_modexp.v) uses 400 hand-picked and
random vectors; this script is the bulk check. For each operation it also
measures the engine's latency (cycles from the start pulse to done) and
compares it with the formula derived from the algorithm:

    latency = 16 + 16 * (16 + popcount(e)) + 2      (n >= 2, m < n)

so the timing claim in the README is checked, not just asserted.
Needs Icarus Verilog (iverilog, vvp) on the PATH. Writes into build/.
"""
import pathlib, random, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILD = ROOT / "build" / "rsa_random"
BUILD.mkdir(parents=True, exist_ok=True)

count = int(sys.argv[1]) if len(sys.argv) > 1 else 10000
seed = int(sys.argv[2]) if len(sys.argv) > 2 else 20261211
rng = random.Random(seed)

vec = []
for _ in range(count):
    n = rng.choice([rng.randrange(2, 256), rng.randrange(256, 1 << 16), rng.randrange(1 << 15, 1 << 16)])
    m = rng.randrange(0, n)
    e = rng.randrange(0, 1 << 16)
    lat = 16 + 16 * (16 + bin(e).count("1")) + 2
    vec.append((m, e, n, pow(m, e, n), lat))
(BUILD / "vectors.hex").write_text("".join(f"{m:04X}{e:04X}{n:04X}{r:04X}{l:04X}\n" for m, e, n, r, l in vec))

tb = f"""`timescale 1ns/1ps
module tb_rsa_random;
    reg clk = 0, rst_n = 0, start = 0;
    reg  [15:0] base_in = 0, exp_in = 0, mod_in = 0;
    wire busy, done, error;
    wire [15:0] result;
    rsa_modexp #(.W(16)) dut (.clk(clk), .rst_n(rst_n), .start(start), .base_in(base_in),
        .exp_in(exp_in), .mod_in(mod_in), .busy(busy), .done(done), .error(error), .result(result),
        .hold(1'b0), .fault(1'b0), .dep_en(1'b0), .dep_sel(2'd0), .dep_val(16'h0000),
        .dbg_state(), .dbg_bits_left(), .dbg_steps_left(), .dbg_res(), .dbg_b(), .dbg_ex(),
        .dbg_mx(), .dbg_my(), .dbg_mr(), .dbg_n(), .ev_mul(), .ev_to_res(), .ev_value());
    always #5 clk = ~clk;
    reg [79:0] vec [0:{count - 1}];
    integer i, cyc, bad_value = 0, bad_time = 0, minc = 99999, maxc = 0;
    reg [15:0] m, e, n, r, l;
    initial begin
        $readmemh("{(BUILD / 'vectors.hex').as_posix()}", vec);
        repeat (3) @(negedge clk); rst_n = 1;
        for (i = 0; i < {count}; i = i + 1) begin
            {{m, e, n, r, l}} = vec[i];
            @(negedge clk); base_in = m; exp_in = e; mod_in = n; start = 1;
            @(posedge clk); cyc = 0;
            @(negedge clk); start = 0;
            while (!done) begin @(posedge clk); cyc = cyc + 1; end
            if (cyc < minc) minc = cyc;
            if (cyc > maxc) maxc = cyc;
            if (error || result !== r) begin bad_value = bad_value + 1;
                if (bad_value < 10) $display("VALUE MISMATCH %04h^%04h mod %04h = %04h, pow() = %04h", m, e, n, result, r); end
            if (cyc != l) begin bad_time = bad_time + 1;
                if (bad_time < 10) $display("LATENCY MISMATCH e=%04h: %0d cycles, formula %0d", e, cyc, l); end
        end
        $display("vectors=%0d value_mismatches=%0d latency_mismatches=%0d min_latency=%0d max_latency=%0d",
                 {count}, bad_value, bad_time, minc, maxc);
        $finish;
    end
endmodule
"""
(BUILD / "tb_rsa_random.v").write_text(tb)
subprocess.run(["iverilog", "-g2005", "-o", str(BUILD / "sim.vvp"), str(BUILD / "tb_rsa_random.v"),
                str(ROOT / "rtl" / "rsa_modexp.v")], check=True)
out = subprocess.run(["vvp", "-n", str(BUILD / "sim.vvp")], capture_output=True, text=True, cwd=ROOT).stdout
print(out.strip())
print(f"seed {seed}; reference: Python pow(); latency formula 16 + 16*(16 + popcount(e)) + 2")
ok = "value_mismatches=0 latency_mismatches=0" in out
print("RESULT: PASS" if ok else "RESULT: FAIL")
sys.exit(0 if ok else 1)
