# RSA enclave and debugger at clock level: presentation guide

How to show the security extension **at processor level and bit level**: the
processor drives the enclave with ordinary `OUT`/`IN` instructions, and every
signal of the RSA engine and the debugger is visible clock by clock.

## 1. Run it

```bat
cd /d D:\DSD8-HAQ
run_rsa_wave.bat encrypt
run_rsa_wave.bat debug
```

Each run prints one summary line, opens the clock-by-clock log in Notepad
(`build\rsa_wave_<mode>.txt`) and opens GTKWave with the signals already grouped
(`tb\rsa_wave_<mode>.gtkw`). No inputs are needed: the inputs are in the two
small programs `tests\wave\W1_rsa_encrypt.asm` and `W2_rsa_debug.asm`.

| Run | Program does | Expected summary |
|---|---|---|
| `encrypt` | key N = 33, E = 3, D = 7; encrypt 5, decrypt the result | 709 cycles, 2 RSA operations, 37 multiplications, CPU waited 624 cycles; LEDs = 1a, 7-seg = 05 |
| `debug` | real key A (N = EC4B, E = 11); breakpoint, read a register, 3 steps, resume | 439 cycles, 1 RSA operation, 18 multiplications; LEDs = 04, 7-seg = 84 |

**In GTKWave, to show one of the views below:** type the times into the
**From** and **To** boxes at the top and press Enter. One clock is 10 ns here
(40 ns on the board).

## 2. Why the small key (N = 33, E = 3, D = 7)

It is the textbook RSA example, small enough to check by hand:
33 = 3 × 11, φ = 2 × 10 = 20, and 3 × 7 = 21 = 1 (mod 20), so D = 7 undoes E = 3.
5³ = 125 = 3 × 33 + 26, so **Enc(5) = 26 = 0x1A**; 26⁷ mod 33 = 5.
The hardware is still the real 16-bit engine: only the numbers are small.

## 3. View by view (encrypt run)

### View 1 — the processor starts the engine (From 380 ns To 560 ns)

![](rsa_wave/1_cpu_starts_engine.png)

| What to point at | What to say |
|---|---|
| `cpu_instr` = `OUT 0x50, R1`, `port_name` = MSG_LO, `io_wdata` = 05 | "The processor knows nothing about RSA. It writes the message 05 to port 0x50 with an ordinary OUT, in its MEM_IO cycle, with io_wr = 1 and io_ready = 1." |
| `OUT 0x58, R1`, `port_name` = CTRL, `io_wdata` = 01 | "Writing 01 to the CTRL port is the command ENCRYPT." |
| `eng_state` IDLE → CHECK, `eng_busy` = 1, `bits_left` = 16, `exponent` = 0000000000000011 | "One clock later the engine copies the exponent 3 into its 16-bit exponent register and sets bits_left to 16." |
| `IN R2, 0x5a`, `port_name` = RES_LO, `io_rd` = 1, `io_ready` = 0, `cpu_stage` = MEM_IO* | "The processor now asks for the result. The enclave holds io_ready low, so the CPU waits in MEM_IO; its PC stays at 00F. This is the same handshake as SLOW_ECHO." |

### View 2 — one multiplication, one bit per clock (From 485 ns To 830 ns)

![](rsa_wave/2_one_multiplication.png)

The engine has **no multiplier**. It multiplies x × y mod n bit-serially,
taking the bits of y from the most significant bit, **one bit per clock**:

```
each clock:  r = 2r       if r >= n: r = r - n
             if y_bit = 1: r = r + x     if r >= n: r = r - n
             y shifts left by one bit (the next bit becomes y_bit)
```

| What to point at | What to say |
|---|---|
| `eng_doing` = res=res*b, `x_operand` = 0001, `y_shift` = 0000000000000101 (5) | "Exponent bit 0 is 1, so first res = res × b = 1 × 5." |
| `steps_left` 16, 15, … 1 | "Sixteen clocks, one per bit of y." |
| `y_bit` is 1 only at steps 3 and 1 | "5 = 101 in binary, so only the last three steps add anything." |
| `r_partial` 0000 → 0001 → 0002, then the product 0005 | "Step 3: r = 0 + 1. Step 2: r = 2. Step 1: r = 4 + 1 = 5. `mul_done` pulses and 5 is written to res." |
| `eng_doing` = b=b*b, `x_operand` = 0005 | "Then b = b × b = 5 × 5: r goes 5 → 10 → 25, so b = 0x19." |

Only an adder, a subtractor and a comparator are used, each 17 bits wide.

### View 3 — the whole encryption (From 440 ns To 3650 ns)

![](rsa_wave/3_whole_encryption.png)

| What to point at | What to say |
|---|---|
| `bits_left` 16 → 0, `exponent` shifts right by one bit each step | "Square-and-multiply, right to left. The engine looks at bit 0 of the exponent register (`exp_bit`) and shifts the register right after each bit." |
| `exp_bit` = 1 for the first two steps only | "E = 3 = binary 11. A 1-bit costs two multiplications (res = res × b, then b = b × b); a 0-bit costs one (b = b × b)." |
| `res`: 0001 → 0005 → 001A, then constant | "After bit 1 the answer 0x1A = 26 is already in res. The remaining 14 zero bits only square b." |
| `cpu_stage` = MEM_IO* the whole time | "The processor is frozen for all of it: 304 wait cycles on this one IN." |

**Cycle count, derived from the bits.** Each of the 16 exponent bits costs one
CHECK clock plus 16 clocks per multiplication; a 1-bit has two multiplications:

```
cycles = 16 checks + 16 × (16 + number of 1-bits in E) + 2
E = 3  (two 1-bits)   : 16 + 16 × 18 + 2 = 306 cycles   (log: "after 306 cycles")
D = 7  (three 1-bits) : 16 + 16 × 19 + 2 = 322 cycles   (log: "after 322 cycles")
E = FFFF (worst case) : 16 + 16 × 32 + 2 = 530 cycles   (the documented maximum)
```

**Bottleneck you can name:** the engine always walks all 16 exponent bits. For
E = 3 the last 14 steps (14 × 17 = 238 of the 306 cycles) cannot change res.
Stopping when the exponent register reaches 0 would make this encryption about
4.5× faster; a radix-4 multiplier (two bits of y per clock) would halve every
multiplication.

### View 4 — the result reaches the processor (From 3460 ns To 3640 ns)

![](rsa_wave/4_result_to_cpu.png)

| What to point at | What to say |
|---|---|
| `bits_left` = 0, `eng_done` = 1, `result` = 001A | "All 16 bits done; the engine copies res into the result register." |
| `io_ready` rises, `io_rdata` = 1A, `cpu_stage` MEM_IO* → MEM_IO | "In the same cycle the enclave raises io_ready. The IN commits: R2 ← 1A, PC → 010." |
| later `leds` = 1A, then decryption gives `seg_value` = 05 | "The ciphertext is shown on the LEDs; decrypting it with D = 7 gives back 5 on the display." |

## 4. View by view (debug run)

Debug mode is selected at reset (the `dbg_strap` input; on the board, hold
BTNU while releasing reset). The debugger is a second port window, 0x70–0x7F.

### View 5 — breakpoint hit (From 2130 ns To 2330 ns)

![](rsa_wave/5_breakpoint_hit.png)

| What to point at | What to say |
|---|---|
| (earlier) `OUT 0x73` BP_BIT = 08, `OUT 0x72` BP_CTRL = 01 | "The program armed a breakpoint: halt when 8 exponent bits are left." |
| `eng_state` = CHECK and `bits_left` = 8 → `dbg_bp_hit` = 1, `dbg_halted` = 1, `dbg_hold` = 1 | "A comparator checks `state == CHECK and bits_left == BP_BIT` every clock. When it matches, hold freezes every engine register." |
| `res` = 8404, `b_power` = E381 stay constant | "Frozen: nothing changes while hold = 1." |
| the CPU loop `IN R1, 0x71` / `AND` / `BEQ`, `io_rdata` 03 → 17 | "The processor polls DBG_STATUS. 0x03 = debug mode + busy. 0x17 = 0001 0111: bit 2 (halted) and bit 4 (breakpoint hit) are now set, so AND with 0x04 is not zero and the loop exits." |

### View 6 — read a register, then three single steps (From 2420 ns To 2720 ns)

![](rsa_wave/6_three_steps.png)

| What to point at | What to say |
|---|---|
| `OUT 0x76` REG_SEL = 03, `IN 0x77` → 04, `IN 0x78` → 84 | "REG_SEL = 3 selects the internal register res. The processor reads it byte by byte: 0x8404, and puts 04 on the LEDs." |
| each `OUT 0x70, R1` with `io_wdata` = 04 (STEP) | "Bit 2 of DBG_CTRL is STEP." |
| `dbg_step` pulses, `dbg_hold` drops for exactly one clock | "STEP releases hold for one clock only." |
| `dbg_cycles` 168 → 169 → 170 → 171 | "The engine's cycle counter advances by exactly one per STEP." |
| first step: `eng_state` CHECK → MULTIPLY; next steps: `steps_left` 16 → 15 → 14, `r_partial` 0000 → E381 → D1ED | "Bit-level single stepping: you can watch the multiplier take one bit at a time." |

### View 7 — resume to the result (From 2650 ns To 4300 ns)

![](rsa_wave/7_resume_to_result.png)

| What to point at | What to say |
|---|---|
| `OUT 0x72` BP_CTRL = 00, `OUT 0x70` = 02 (RESUME) | "Remove the breakpoint, then RESUME." |
| `dbg_halted` = 0, `bits_left` counts down 8 → 0 | "The engine runs freely to the end." |
| CPU polling `IN R1, 0x59` (STATUS) until bit 0 (busy) = 0, then `IN 0x5a`/`0x5b` → 04, 84 | "In debug mode a RES read never stalls, because the debugger might have halted the engine; so the program polls instead. Result 0x8404 = 0x4A0B¹⁷ mod 0xEC4B, shown as 84 on the display." |

## 5. Likely questions

| Question | Answer |
|---|---|
| How does the CPU talk to the enclave? | Only `OUT`/`IN` on ports 0x50–0x5F (and 0x70–0x7F for the debugger). No new instructions: the frozen ISA and core are unchanged. |
| Why does the CPU wait on `IN 0x5A` in secure mode? | The enclave holds `io_ready = 0` while `busy = 1`; the CPU stays in MEM_IO and commits nothing until `io_ready = 1`. The wait is bounded by 530 cycles, so rule R21 holds. |
| How long does one RSA operation take? | 16 + 16 × (16 + number of 1-bits) + 2 cycles: 306 for E = 3, 530 at most; 12.2 µs and 21.2 µs on the board at 25 MHz. |
| What hardware does the multiplier need? | One 17-bit adder, subtractor and comparator; no multiplier. One bit of y per clock. |
| How does the breakpoint work in hardware? | A comparator on `bits_left == BP_BIT` while the engine is in CHECK; on a match it sets halted and drives hold, which freezes every engine register. |
| What does STEP do? | Releases hold for exactly one clock (`run_one`), so the engine advances one state; the cycle counter proves it (+1 per STEP). |
| Can the debugger read the private key in secure mode? | No. The mode is fixed at reset, and reset clears every key; in secure mode the debug ports read 0x00 and D is write-only. |
