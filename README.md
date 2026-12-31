# DSD-8: an 8-bit processor, an RSA add-on, and the path to an Artix-7 board

Digital System Design, course project report
Instructor: Muhammad Asim
Repository: [iraslav/DSD8-HAQ](https://github.com/iraslav/DSD8-HAQ)<br>
[Project website](https://abdul-qadeer-engr.github.io/DSD8-HAQ-web/)<br>
[Demo video](https://drive.google.com/drive/folders/1eSuFnRXSDZH_sQooMQzNPxI4v5sufKBK?usp=sharing)

<table>
  <tr>
    <td align="center"><img src="doc/img/team/abdul_qadeer.png" width="120" alt="Abdul Qadeer"><br><b>Abdul Qadeer</b><br>Member A · 133-23-0026<br>fetch, decode, integration,<br>enclave and debugger</td>
    <td align="center"><img src="doc/img/team/hitesh_kumar.png" width="120" alt="Hitesh Kumar"><br><b>Hitesh Kumar</b><br>Member B · 133-23-0031<br>registers, ALU, flags,<br>RSA engine, verification</td>
    <td align="center"><img src="doc/img/team/afzal_khan.png" width="120" alt="Afzal Khan"><br><b>Afzal Khan</b><br>Member C · 033-23-0020<br>control, memory, I/O,<br>board top, mailbox</td>
  </tr>
</table>

## How this report is organised

The report follows one question from start to end: **what happens to an instruction?** Part I builds the baseline processor and follows its assembly code one clock at a time. The most important thing we find there is a wait state: when a device is slow, the processor holds still until the device says it is ready. Part II uses exactly that wait state to attach our add-on, an RSA unit with its own debugger, without changing the processor. Part III takes the same Verilog out of the simulator, first through Yosys, then through Vivado onto an Artix-7 board, where the LEDs show the same numbers as the waveforms.

The baseline and the add-on are kept apart on purpose. Nothing in Part I depends on Part II.

**Status on 30 December 2026.** All three designs were built with Vivado 2018.2, meet their timing, and run on a Nexys 4 DDR board. The five board tests gave the results that the simulation had predicted. The photos are in Section 16.

## Contents

**Part I: the baseline processor**
[1 What we were asked to build](#1-what-we-were-asked-to-build) ·
[2 Who did what, and when](#2-who-did-what-and-when) ·
[3 The instruction set](#3-the-instruction-set) ·
[4 The hardware behind it](#4-the-hardware-behind-it) ·
[5 Assembly code, one clock at a time](#5-assembly-code-one-clock-at-a-time) ·
[6 How we checked it](#6-how-we-checked-it) ·
[7 How fast it is](#7-how-fast-it-is)

**Part II: the add-on**
[8 What we added, and where it plugs in](#8-what-we-added-and-where-it-plugs-in) ·
[9 How industry builds these blocks](#9-how-industry-builds-these-blocks) ·
[10 Our version](#10-our-version) ·
[11 What we left out](#11-what-we-left-out) ·
[12 Demonstrations](#12-demonstrations) ·
[13 How we checked the add-on](#13-how-we-checked-the-add-on)

**Part III: from Verilog to hardware**
[14 Synthesis with Yosys](#14-synthesis-with-yosys), with the [post-synthesis check](#143-post-synthesis-is-it-still-the-same-processor) ·
[15 Implementation on the Artix-7](#15-implementation-on-the-artix-7): [placement](#153-placement-where-does-each-part-go), [clock](#154-the-clock-gets-its-own-roads), [routing](#155-routing-which-wires-connect-them), [timing](#156-is-the-clock-slow-enough), [bitstream](#157-the-bitstream) ·
[16 Programming the board, step by step](#16-programming-the-board-step-by-step) ·
[17 The same core as a chip layout](#17-the-same-core-as-a-chip-layout)

**Closing**
[18 Bugs that taught us something](#18-bugs-that-taught-us-something) ·
[19 Limitations](#19-limitations) ·
[20 Personal reflections](#20-personal-reflections) ·
[21 Running it yourself](#21-running-it-yourself) ·
[22 Repository layout](#22-repository-layout) ·
[References](#references)

---

# Part I: the baseline processor

## 1. What we were asked to build

The course gave us a specification, empty Verilog modules with fixed port lists, an assembler, a reference simulator and a grading testbench. The specification fixes the following:

- 16 instructions in 5 formats, each 16 bits long
- eight 8-bit registers R0 to R7, a 9-bit program counter and four flags Z, N, C, V
- separate memories: 512 × 16 for the program, 256 × 8 for data
- input and output through numbered ports, with a ready signal so that a slow device can hold the processor
- one trace line for every finished instruction, which is compared with the reference simulator

Everything behind the port lists was ours to write. The trace requirement shaped the design more than any other line in the specification. The trace must show one instruction per line in program order, so we chose a processor that works on one instruction at a time. It is slower than a pipeline, but the order of the trace can never be wrong.

## 2. Who did what, and when

The specification divides the core modules between three members, and we divided the rest by subject.

| Member | Core modules | Add-on | Checking |
|---|---|---|---|
| A, Abdul Qadeer | `prog_counter`, `instr_memory`, `instr_decoder`, led `dsd8_cpu` | `rsa_enclave` with the debugger, `dsd8_secure_top` | system testbench, enclave testbenches |
| B, Hitesh Kumar | `register_file`, `alu`, `flags_reg` | `rsa_modexp` | random ALU test, random programs, injected bugs |
| C, Afzal Khan | `data_memory`, `control_unit`, `io_bus` | `cpu_mailbox`, `dsd8_top`, display, debouncer | memory, I/O and program tests, build scripts |

![Schedule by course week](doc/img/report/schedule.png)

**Figure 1. Schedule by course week.** M1 to M6 are the milestones in the specification. The control table was written on paper in week 11, before any Verilog. The add-on started only after the baseline passed its tests.

The ownership agreement is in [doc/m1/team_and_ownership.md](doc/m1/team_and_ownership.md). With the roles settled, the first technical job was to understand the instruction words themselves.

## 3. The instruction set

An instruction is a 16-bit number. The top four bits say what to do, and the rest say which registers, constant, address or port to use.

| Format | 15–12 | 11–9 | 8–0 | Used by |
|---|---|---|---|---|
| R | opcode | rd | rs1 (8–6), rs2 (5–3), 000 | ADD SUB AND OR XOR SHL SHR CMP |
| I | opcode | rd | 0, imm8 (7–0) | LDI |
| M | opcode | rd | rs1 (8–6) | LD ST |
| J | opcode | cond | address (8–0) | JMP and branches |
| P | opcode | rd | direction (8), port (7–0) | IN OUT |

| Op | Name | Effect | Op | Name | Effect |
|---|---|---|---|---|---|
| 0 | NOP | nothing | 8 | XOR | rd ← rs1 ^ rs2 |
| 1 | LDI | rd ← imm8 | 9 | SHL | rd ← rs1 << 1, C ← old bit 7 |
| 2 | LD | rd ← memory[rs1] | A | SHR | rd ← rs1 >> 1, C ← old bit 0 |
| 3 | ST | memory[rs1] ← rd | B | CMP | flags of rs1 − rs2 only |
| 4 | ADD | rd ← rs1 + rs2 | C | JMP | PC ← address |
| 5 | SUB | rd ← rs1 − rs2 | D | Bcc | PC ← address if the condition holds |
| 6 | AND | rd ← rs1 & rs2 | E | IN / OUT | rd ↔ port |
| 7 | OR | rd ← rs1 \| rs2 | F | HLT | stop |

**Encoding one by hand.** `ADD R3, R3, R1` has opcode 4, rd = 3, rs1 = 3 and rs2 = 1. In binary that is `0100 011 011 001 000`. Regrouped in fours it is `0100 0110 1100 1000`, which is `46C8`. We will meet this number again in Figure 4.

Two details of the format decide part of the hardware. Only opcodes 4 to B change the flags. And ST and OUT keep the register they send in the rd field, not in rs2, so the register file needs a small selector in front of its second read port.

## 4. The hardware behind it

Each field in the previous section needs something to act on it. Putting those pieces side by side gives the datapath.

![Datapath of the baseline processor](doc/img/report/datapath.png)

**Figure 2. The baseline datapath (`dsd8_cpu`).** Solid lines carry data and dashed lines carry control. The exact netlist drawn by Yosys, with every wire, is in [dsd8-cpu-connected.svg](doc/img/yosys-review/dsd8-cpu-connected.svg).

Read it from left to right. The program counter selects a word, the decoder splits the word into fields, the register file delivers two values, and one of four sources goes back to the register file: the ALU, the data memory, a port, or the constant in the instruction.

Three decisions keep the circuit small.

**There is no instruction register.** The program counter does not move until the instruction is finished, so the memory keeps showing the same word. The memory output does the work of the missing register and saves 16 flip-flops.

**There is one adder.** ADD, SUB and CMP share a 9-bit adder. For a subtraction, the second operand is inverted and 1 is added, which is two's complement. The ninth bit becomes the carry flag. After a subtraction, C = 1 means that no borrow was needed.

**The control unit sees fewer signals than it needs.** Its port list is fixed and has no input for the IN/OUT direction bit. It therefore asks for a read and a write together, and two AND gates in [`dsd8_cpu.v`](rtl/dsd8_cpu.v) let only the right one through.

### The control unit

![Control unit state diagram](doc/img/report/fsm.png)

**Figure 3. The five control states.** The numbers are the values of `state` in every waveform below.

An instruction passes through FETCH and EXECUTE, where the values only settle, and then through one *commit* cycle, where everything changes at once. The commit cycle is WRITEBACK, except for IN and OUT, which commit in MEM_IO when the device raises `io_ready`.

| Instruction | `rf_we` | `mem_we` | `flags_we` | `pc_en` | `pc_load` | Value written back |
|---|---|---|---|---|---|---|
| LDI | 1 | 0 | 0 | 1 | 0 | imm8 |
| LD | 1 | 0 | 0 | 1 | 0 | data memory |
| ST | 0 | 1 | 0 | 1 | 0 | none |
| ADD to SHR | 1 | 0 | 1 | 1 | 0 | ALU |
| CMP | 0 | 0 | 1 | 1 | 0 | none |
| JMP | 0 | 0 | 0 | 1 | 1 | none |
| Bcc | 0 | 0 | 0 | 1 | condition | none |
| IN | `io_ready` | 0 | 0 | `io_ready` | 0 | port |
| OUT | 0 | 0 | 0 | `io_ready` | 0 | none |
| HLT | 0 | 0 | 0 | 0 | 0 | none |

These are the values in the commit cycle. In FETCH and EXECUTE every enable is 0. The next section shows that sentence as a picture.

## 5. Assembly code, one clock at a time

### 5.1 The program

The processor has no multiply instruction, so [T36](tests/conformance/T36_multiply.asm) multiplies 13 by 7 by adding 13 seven times.

```asm
        LDI  R1, 13         ; the number to add
        LDI  R2, 7          ; how many times
        LDI  R3, 0          ; running total
        LDI  R4, 1          ; there is no "subtract 1", so keep a 1 in R4
LOOP:   LDI  R5, 0
        CMP  R2, R5         ; anything left to add?
        BEQ  DONE
        ADD  R3, R3, R1
        SUB  R2, R2, R4
        JMP  LOOP
DONE:   OUT  0x02, R3       ; show the total on the LEDs
        HLT
```

### 5.2 One pass of the loop

![One pass of the multiply loop at clock level](doc/img/report/t36_loop.png)

**Figure 4. Cycles 16 to 33 of T36.** Drawn from the VCD file of our RTL simulation. A value changes at the rising edge that starts the next cycle.

**CMP, cycles 16 to 18.** `alu a` is R2 = 07. R5 is 00 and gets inverted, so `b_eff` is FF. The adder computes 07 + FF + 1 = 107 in hex. The low byte 07 is not zero, so Z stays 0. The ninth bit is 1, so C becomes 1, meaning that 7 − 0 needed no borrow. The answer has been on the wires since cycle 16. Still, nothing is stored until `flags_we` rises in cycle 18, and the flags row changes from 0000 to 0010 at the edge after it. `rf_we` stays low. That is the only difference between CMP and SUB.

**BEQ, cycles 19 to 21.** The control unit looks at Z, finds 0, and leaves `pc_load` low. `pc_en` is still high, so the PC moves to 007, the next line. The ALU row is worth a second look. It shows 00 + 0D = 0D, which has nothing to do with a branch. The decoder cuts register numbers out of *every* word, even one that has none, and the ALU adds whatever it receives. No enable rises, so the result is simply lost.

**ADD, cycles 22 to 24.** Here is our hand-made `46C8`. R3 = 00 and R1 = 0D give 00D. In cycle 24 `rf_we` and `flags_we` rise together, so at the next edge R3 becomes 0D, the flags become 0000 and the PC moves on. All three happen on the same edge.

**SUB, cycles 25 to 27.** 07 + FE + 1 = 106. The low byte 06 goes to R2 and the ninth bit sets C again.

**JMP, cycles 28 to 30.** This is the only time in the figure that `pc_load` rises. At the next edge the PC goes from 009 back to 004 instead of on to 00A. A jump costs three cycles like everything else, because the next instruction had not been started and there is nothing to throw away.

One pass is 6 instructions, or 18 clocks. The whole program is 4 instructions of set-up, 7 passes of 6, a last check of 3, then OUT and HLT. That makes 4 + 42 + 3 + 2 = 51 instructions and 51 × 3 = 153 cycles, the number the simulator reports. At 25 MHz this is 6.12 µs.

The same run in GTKWave, from the first instruction:

![T36 in GTKWave](doc/img/rtl_t36_gtkwave.png)

**Figure 5. GTKWave capture of the start of T36.** The state repeats 0, 1, 2 and each group of enable pulses sits under a 2. The `retire` pulse marks one finished instruction and produces one line of the graded trace, for example `0008 007 46c8 1 3 0d 0 00 00 0000`: the eighth instruction, at address 007, wrote 0D into register 3.

### 5.3 Arithmetic at the edge of the number range

T36 never overflows, so it does not show what N and V are for. This small test adds 7F and 01.

![ADD with signed overflow](doc/img/rtl-examples/add.png)

**Figure 6. `ADD R3, R1, R2` with 7F + 01.** As unsigned numbers this is 127 + 1 = 128, which fits, so C = 0. As signed numbers 128 does not fit in eight bits and 80 means −128. The hardware does not know which view the programmer has in mind. It reports both: N = 1 because bit 7 is set, V = 1 because two positive numbers gave a negative one.

### 5.4 Memory: ST and LD

![ST followed by LD](doc/img/rtl-examples/st_ld.png)

**Figure 7. `ST [R1], R2` and then `LD R4, [R1]`.** R1 holds 10 and R2 holds 5A. During ST the address bus carries the *contents* of R1. `mem_we` is high for the commit cycle only, and the byte is stored on the edge that ends it. LD puts the same address out, but now the memory output is routed through the write-back multiplexer and `rf_we` rises instead. LD finds the 5A because ST had completely finished before LD was fetched. In a pipelined processor this pair would need extra care.

### 5.5 A branch that is taken

![CMP followed by a taken BEQ](doc/img/rtl-examples/cmp_beq.png)

**Figure 8. `CMP` and a taken `BEQ`.** Both registers hold 05, so CMP sets Z. The flag is stored on the edge that ends CMP, and BEQ reads it in its own cycles. In its commit cycle `pc_load` rises, and the next fetch is from 005. Compare this with BEQ in Figure 4: same instruction, same three cycles, and only `pc_load` differs.

### 5.6 When the device is not ready

So far the commit cycle always came on time. The specification also includes SLOW_ECHO, a test device at port 0x40 that answers after a varying delay.

![OUT and IN to a slow device](doc/img/rtl_t34_gtkwave.png)

**Figure 9. T34: `OUT 0x40, R1` and `IN R5, 0x40`.** The OUT reaches state 3 (MEM_IO) and `io_wr` rises, but `io_ready` is low. The processor stays in state 3 for two extra cycles. The request, the port number and the data do not change, and neither does the PC. When `io_ready` rises, `pc_en` and `retire` rise in that same cycle. The IN that follows waits seven cycles in the same way, and its data is written to R5 in the cycle in which it arrives.

This is a simple agreement between two parties: the processor promises not to change its request, and the device promises to answer when it can. The processor does not need to know *why* a device is slow or how long it will take. We return to this in Section 8, because it is the opening through which the add-on enters.

## 6. How we checked it

Reading waveforms shows how things work, but it cannot show that they always work. For that we compared the design with references that were written in a different way.

| Layer | What is tested | How it is judged | Result |
|---|---|---|---|
| Unit | each module alone, 19 testbenches (7 of them for the add-on) | expected values from tables, other arithmetic, or Python | 19 of 19 pass |
| Exhaustive | all 65,536 instruction words through the decoder | a reference that uses division instead of bit slices | no mismatch |
| Random | 96,000 operand pairs through the ALU | integer arithmetic instead of a 9-bit adder | no mismatch |
| Programs | T01 to T40 and two course samples | every trace line against the course simulator | 42 of 42 identical |
| Extra programs | 7 corner cases and 10 random programs | same | 17 of 17 identical |
| Injected bugs | 35 known mistakes, put in one at a time (15 of them in the add-on) | at least one test must fail | 35 of 35 caught |

The last row tests the tests. It showed that no single layer is enough. If the trace shows the flags one instruction late, all unit testbenches still pass and only the program comparison notices. If the control unit ignores `io_ready`, the programs still match and only the unit test notices. The full list is in [doc/mutation_results.md](doc/mutation_results.md), and each specification requirement is matched to its test in [doc/verification_report.md](doc/verification_report.md).

T01 to T40 are our own programs, written from the descriptions in the specification. They are not the instructor's official files.

## 7. How fast it is

Section 5 gives a simple rule: cycles = 3 × instructions + cycles spent waiting. It holds exactly for all 59 programs.

![Clock cycles per program](doc/img/report/cycles.png)

**Figure 10. Clock cycles of five programs in RTL simulation.** Only T34, which talks to the slow device 69 times, spends time waiting: 369 of its 1,092 cycles.

Over all 59 programs we counted 10,114 instructions and 30,911 cycles, so the average is **3.056 cycles per instruction**. At 25 MHz that would be about 8.2 million instructions per second.

Two of the three cycles do no lasting work. They only give the signals time to settle. The honest consequence is that a single-cycle version of the same datapath could run at about the same clock and finish three times as many instructions. We paid for the extra cycles because they give us a trace that is always in order and one natural place to wait. From the measured instruction mix we estimate 20,797 cycles for a two-cycle version and 15,451 for a three-stage pipeline. Neither has been built.

That natural place to wait is where Part II begins.

---

# Part II: the add-on

## 8. What we added, and where it plugs in

In Section 5.6 the processor waited for a slow device without knowing what the device was doing. That means *any* unit can be connected there, even one that needs hundreds of cycles, as long as it keeps `io_ready` low until its answer exists. No instruction has to be added and no baseline module has to change.

We used this to connect three blocks:

1. an **RSA unit** that encrypts and decrypts 16-bit numbers in hardware and keeps the private key away from software,
2. a **hardware debugger** that can stop the RSA unit and look inside it,
3. a **mailbox** that joins two DSD-8 processors, so that they have somebody to send secrets to.

UART and timer ports also appear in our demonstrations. Those two are simulation models supplied by the course, not our design, and they are not on the board. We include them because they show the port mechanism in its simplest form.

Before describing our versions, we describe what these blocks look like in real products. Otherwise it would be hard to see how much ours leaves out.

## 9. How industry builds these blocks

### 9.1 RSA units and protected key storage

RSA uses a public key (N, E) that everyone may know and a private key D that nobody else may know. Encryption is c = mᴱ mod N and decryption is m = cᴰ mod N. N is the product of two secret primes, and the security rests on the difficulty of finding them.

A real system differs from this formula in four ways.

**Size.** Moduli of 2,048 bits and more are normal today. Such a number does not fit in any processor register, so the hardware works on it in words. The open-source OpenTitan chip, for example, has a separate coprocessor called OTBN with thirty-two 256-bit registers for RSA and elliptic curves [[1]](#references).

**Arithmetic.** Dividing by N after every multiplication is too slow. Most designs use Montgomery multiplication, which converts the numbers to a form in which the division becomes a shift.

**Padding.** The bare formula always turns the same message into the same ciphertext, so an attacker can guess messages and compare. The standard PKCS #1 (RFC 8017) mixes random data into the message first. New applications must use the scheme called OAEP [[2]](#references).

**Protection of the key.** In a security chip, software never sees the private key. It holds only a handle and asks the hardware to use the key. In OpenTitan the key manager can pass a key to OTBN over a direct hardware connection. The running time must not depend on the key either, because Kocher showed in 1996 that timing measurements alone can reveal a private exponent [[3]](#references).

### 9.2 JTAG and on-chip debugging

Once a chip is soldered down, its internal registers cannot be reached with a probe. JTAG, standardised as IEEE 1149.1, solves this with four wires: a clock TCK, a mode signal TMS, data in TDI and data out TDO. A fifth wire, TRST, is optional [[7]](#references).

![JTAG TAP controller](doc/img/report/jtag_tap.png)

**Figure 11. The state machine in every JTAG chip (TAP controller).** The numbers are the value of TMS at the rising edge of TCK. For readability the figure leaves out the shortcuts: Exit1 can go straight to Update (1), Exit2 back to Shift (0), and Update goes to Run-Test/Idle (0) or Select-DR-Scan (1).

The idea is to make one wire do two jobs. TMS walks the chip through 16 states, and in the two Shift states the data wires move one bit per clock. The right column loads an *instruction register*, which selects one of several *data registers*. The left column reads and writes the selected data register.

*Example: reading the identity of a chip.* Hold TMS at 1 for five clocks. From any state this leads to Test-Logic-Reset, which also selects the identity register. Then send TMS = 0, 1, 0, 0 to reach Shift-DR. The next 32 clocks bring the 32-bit identity out on TDO, lowest bit first. For the FPGA on our board this number is x3631093, where the first digit is the chip revision [[12]](#references). Vivado reads it in the same way when it finds the board in Section 16.

JTAG only moves bits. Debugging a processor needs a second unit behind it. The RISC-V debug specification is a good public example [[4]](#references). A *debug module* can halt a core, let it resume, and read or write its registers while it is halted. A *trigger module* compares addresses or data with preset values and halts the core on a match, which is what a programmer calls a breakpoint or a watchpoint. In a finished product these functions are normally switched off or protected by authentication, because a debugger can read secrets.

### 9.3 Mailboxes between processors

Two processors on one chip often run at different speeds and cannot simply read each other's registers. The usual solution is a small block between them. One side writes a message or sets a bit called a doorbell, the block interrupts the other side, and the receiver clears the bit when it has taken the message. Arm's Message Handling Unit works this way: the sender can check a status register to see whether the last message was taken [[5]](#references). Larger systems add a queue (FIFO) so that several messages can wait, and a separate secure channel.

### 9.4 Timers and UARTs

![Generic timer](doc/img/report/timer_generic.png)

**Figure 12. A typical microcontroller timer.** The prescaler slows the clock down, the counter counts, and the comparator reacts when a chosen value is reached.

A real timer has a prescaler because a fast clock fills a small counter almost at once. At 25 MHz an 8-bit counter is full after 256 × 40 ns = 10.24 µs. With a prescaler of 100 it counts at 250 kHz, and 250 counts take exactly 1 ms. The counter reports an overflow or a match through an interrupt, so the processor can do other work meanwhile.

A UART sends a byte over a single wire with no clock beside it. Both ends must agree on the speed in advance.

![UART frame for the letter H](doc/img/report/uart_frame.png)

**Figure 13. The letter `H` (0x48 = 0100 1000) as an 8N1 frame at 115,200 baud.** This figure is calculated, not simulated. The line rests at 1. A start bit of 0 announces the byte, the eight bits follow with the lowest first, and a stop bit of 1 ends it. Read D7 down to D0 to get 0100 1000 back.

One bit lasts 1 / 115,200 = 8.68 µs and the ten bits of a frame last 86.8 µs. The receiver waits for the falling edge of the start bit and then samples each bit near its middle, so a small difference between the two clocks does no harm. Many UARTs sample 16 times per bit to find that middle, and tolerate a baud error of roughly 2.5 % on each side [[8]](#references).

*Example: baud rate settings at 25 MHz.*

| Wanted baud | Divider 25 MHz / baud | Rounded | Real baud | Error |
|---|---|---|---|---|
| 9,600 | 2604.17 | 2604 | 9,600.6 | +0.01 % |
| 115,200 | 217.01 | 217 | 115,207 | +0.01 % |
| 115,200 with 16 samples per bit | 13.56 | 14 | 111,607 | −3.1 % |

The last row shows why designers care about the divider. The same clock that is nearly perfect for sending is 3 % off when it has to be divided for 16 samples per bit. Over ten bits that error adds up to almost a third of a bit, which is more than the tolerance above.

## 10. Our version

With the industrial picture in mind, here is what we built. We kept the parts that teach how the mechanism works and left out those that only make it big.

![The two-processor system](doc/img/report/secure.png)

**Figure 14. `dsd8_secure_top`: two unchanged processors, each with its own RSA unit.** The mailbox is the only connection between them. Software reaches everything with plain IN and OUT.

### 10.1 The RSA engine

[`rsa_modexp.v`](rtl/rsa_modexp.v) computes m^e mod n for 16-bit numbers. There is no multiplier inside. It multiplies the way one does on paper, one binary digit per clock, and keeps the number small as it goes (Blakley's method [[6]](#references)):

```
each clock:   r = 2r          if r >= n:  r = r - n
              if the next bit of y is 1:
              r = r + x       if r >= n:  r = r - n
```

Because r and x are always smaller than n, one subtraction after each step is enough. After 16 clocks r holds x·y mod n.

The power is then built from squares. The engine looks at the exponent from its lowest bit. It always squares b, and when the bit is 1 it first multiplies the result by b. Each of the 16 exponent bits costs 1 clock to look at and 16 clocks for the squaring, and each 1 bit costs 16 clocks more. Two more clocks start and finish the job:

> cycles = 16 + 16 × (16 + number of 1 bits in e) + 2

### 10.2 The enclave around it

[`rsa_enclave.v`](rtl/rsa_enclave.v) holds the keys and is what the processor talks to.

| Port | Name | Use |
|---|---|---|
| 0x50, 0x51 | MSG | message, low and high byte |
| 0x52, 0x53 | N | own modulus |
| 0x54, 0x55 | E | own public exponent |
| 0x56, 0x57 | D | private exponent, **write only** |
| 0x58 | CTRL | 1 encrypt, 2 decrypt, 3 encrypt for the partner, bit 7 locks the keys |
| 0x59 | STATUS | debug mode, locked, error, done, busy |
| 0x5A, 0x5B | RES | result; reading it waits for the engine |
| 0x5C to 0x5F | PN, PE | the partner's public key |

The important line is D. A program can store the private exponent, but reading the port returns 00. The RES line uses the wait state of Section 5.6: while the engine is busy, `io_ready` stays low. The longest possible wait is 530 cycles, so a program can never hang there.

### 10.3 The debugger

The debugger sits at ports 0x70 to 0x7F and plays the same role as the debug and trigger modules of Section 9.2, but for the RSA engine instead of a processor. It works only if the board is reset while the button BTNU is held. In normal (secure) mode its ports read 00. Every change of mode needs a reset, and a reset erases all keys.

| Port | Name | Use |
|---|---|---|
| 0x70 | DBG_CTRL | halt, resume, single step, self-test, clear trace |
| 0x71 | DBG_STATUS | halted, breakpoint hit, watchpoint hit and others |
| 0x72, 0x73 | BP_CTRL, BP_BIT | stop when this many exponent bits are left |
| 0x74, 0x75 | WP | stop when the result register takes this value |
| 0x76 to 0x78 | REG_SEL, REG | choose an internal register and read it |
| 0x79 to 0x7C | TRACE | the last eight products |
| 0x7D to 0x7F | BIST, ERR | self-test results and the last error |

Stopping works by holding the engine's registers, not by stopping its clock. A single step releases the hold for exactly one clock.

### 10.4 The mailbox and the conversation

[`cpu_mailbox.v`](rtl/cpu_mailbox.v) holds one byte in each direction. Port 0x60 sends, 0x61 receives and 0x62 tells whether a byte is waiting. Unlike the RSA unit it never makes the processor wait, because the partner might never answer.

The two processors use it as follows:

1. They exchange their public keys. Nothing else ever crosses the mailbox in readable form.
2. B chooses a number, encrypts it for A and sends it.
3. A decrypts it, encrypts it again for B and sends it back.
4. B decrypts the answer. It equals the first number only if *both* private keys are right.
5. B sends an encrypted yes or no. After a yes, two data words go each way.

| Key | N | E | D | Set on the switches |
|---|---|---|---|---|
| A | EC4B = 241 × 251 | 17 | A571 | low byte 71 on SW0 to SW7 |
| B | D987 = 233 × 239 | 19 | 662B | low byte 2B on SW8 to SW14 |

We print the private keys here deliberately, so that every number in Section 12 can be checked with a calculator.

## 11. What we left out

Sections 9 and 10 can now be put side by side.

| Topic | Industry | Ours | What this means |
|---|---|---|---|
| RSA size | 2,048 bits and more | 16 bits | N can be factored by hand; it protects nothing real |
| Multiplication | Montgomery, many bits per clock | one bit per clock with subtraction | simple to follow, slow |
| Padding | OAEP with random data | none | the same message always gives the same ciphertext |
| Running time | independent of the private key | depends on the number of 1 bits | timing leaks information (Section 12.2) |
| Key storage | fuses or a key manager, random keys | switches and program memory | the key is write only at the port, but not secret on the board |
| Identity check | certificates and signatures | both sides prove their keys match | finds a wrong key, does not stop an attacker in between |
| Debug access | JTAG: 4 wires, works from a PC | ports 0x70 to 0x7F, works from a program | no TAP controller, no external tool can connect |
| Debug target | the processor | the RSA engine only | program breakpoints are not possible |
| Debug lock | authentication | a button at reset, keys erased | enough for a lab, not for a product |
| Mailbox | queue and interrupt | one byte and polling | processors spend time asking "anything there?" |
| Timer | prescaler, compare, interrupt | course model: 8 bits, start, clear, read | wraps after 256 clocks |
| UART | serial line, both directions, FIFO | course model: accepts a byte at once | no line, no baud rate, nothing is ever received |

We accepted these limits for two reasons. The processor has 8-bit registers and room for 512 instructions, so 2,048-bit numbers would have filled the project with data movement. And every step of a 16-bit calculation can be checked by a person, which suits a course report better than strength.

## 12. Demonstrations

All numbers in this section come from simulating our RTL, unless a table says that it is calculated.

### 12.1 Encrypting the number 5

We use the textbook key N = 33 = 3 × 11, E = 3, D = 7. On paper, 5³ = 125 = 3 × 33 + 26, so the answer must be 26, which is 1A in hex.

The program writes the four values to the ports, starts the engine with `OUT 0x58`, and then executes `IN R2, 0x5A`.

![The processor starts the engine](doc/rsa_wave/1_cpu_starts_engine.png)

**Figure 15. The processor hands over the work.** After the write to 0x58 the engine leaves its idle state, and the exponent register shows binary 11. The IN reaches MEM_IO and stops there with `io_ready` = 0. It is the picture of Figure 9 again, with a longer wait.

Inside the engine the exponent is worked off bit by bit:

| Bits left | Exponent bit | Result before | Result after | b before | b after |
|---|---|---|---|---|---|
| 16 | 1 | 1 | 1 × 5 = 5 | 5 | 5² = 25 |
| 15 | 1 | 5 | 5 × 25 = 125 mod 33 = **26** | 25 | 25² = 625 mod 33 = 31 |
| 14 | 0 | 26 | 26 | 31 | 31² = 961 mod 33 = 4 |
| 13 to 1 | 0 | 26 | 26 | | squared each time, never used |

![One multiplication](doc/rsa_wave/2_one_multiplication.png)

**Figure 16. The first multiplication, 1 × 5, one bit per clock.** `steps_left` counts from 16 down. The number 5 is binary 101, so thirteen zeros pass first and nothing happens. Then `r_partial` goes 0, 1, 2, 5: take the 1, double it, double it and add 1. The second half of the picture squares 5 in the same way and ends at 25 (hex 19).

![Result returned to the processor](doc/rsa_wave/4_result_to_cpu.png)

**Figure 17. The result comes back.** The engine raises `eng_done`, the enclave raises `io_ready`, and the waiting IN stores 1A in R2 in that same cycle.

Decrypting goes the other way: 26⁷ mod 33 with exponent bits 111 runs through 26, then 26 × 16 = 416 mod 33 = 20, then 20 × 25 = 500 mod 33 = **5**. The message is back.

### 12.2 How long an operation takes

The encryption above took 306 cycles although the answer was ready after the second exponent bit. We measured the engine for exponents with 0 to 16 one bits:

![RSA time against exponent](doc/img/report/rsa_latency.png)

**Figure 18. Cycles per operation against the number of 1 bits in the exponent.** The dots are simulated, the line is the formula of Section 10.1.

| Operation | Ones in the exponent | Cycles | Time at 25 MHz |
|---|---|---|---|
| encrypt for A (E = 17) | 2 | 306 | 12.24 µs |
| encrypt for B (E = 19) | 3 | 322 | 12.88 µs |
| decrypt with either private key | 8 | 402 | 16.08 µs |
| longest possible | 16 | 530 | 21.20 µs |

The straight line is good news for checking and bad news for security. Anyone who can time a decryption can read off how many 1 bits the private key has. This is the simplest case of the timing attack in Section 9.1.

### 12.3 Stopping the engine in the middle

For this demonstration the system starts in debug mode. The program encrypts 4A0B with key A and sets a breakpoint at 8 exponent bits left.

![Breakpoint](doc/rsa_wave/5_breakpoint_hit.png)

**Figure 19. The breakpoint is reached.** Eight of the sixteen bits are done, two of them ones, so the engine should have used 8 + 16 × (8 + 2) = 168 cycles. The debugger's own counter shows 168. `dbg_hold` rises and every engine register keeps its value, while the processor goes on asking for the status until the halted bit appears (03 becomes 17).

![Three single steps](doc/rsa_wave/6_three_steps.png)

**Figure 20. Three single steps.** The program reads the result register through port 0x76 and finds 8404. Each write of 04 to port 0x70 then lets the engine run for one clock: the counter goes 168, 169, 170, 171. `r_partial` changes from 0000 to E381 to D1ED, so a single step of one multiplication can be watched. A JTAG debugger does the same to a processor, only from outside the chip.

![Resume](doc/rsa_wave/7_resume_to_result.png)

**Figure 21. Resume.** With the breakpoint cleared, the engine finishes the remaining bits. The result is 8404, the same value that was already there at the breakpoint: the upper exponent bits of 17 are all zero.

### 12.4 Two processors, right keys and wrong keys

![Mailbox traffic with right and wrong keys](doc/img/report/channel.png)

**Figure 22. Everything that crosses the mailbox, in two simulation runs.** An arrow is one byte. The low byte is sent first, and the hex numbers show the two bytes put together.

*Run (a), both keys right.* After the public keys, B sends 8404, which is its number 4A0B encrypted for A. A needs two operations, one to decrypt and one to encrypt for B, and answers 1BB1. B decrypts that, finds 4A0B again and sends its encrypted yes, 89FB. Then the data flows. The word 6E34 is the text "DS" (4453) encrypted for B. It can be checked: 0x4453¹⁹ mod 0xD987 = 0x6E34. The run takes 5,392 cycles and 14 RSA operations, which is 215.68 µs at 25 MHz.

*Run (b), all key switches down.* The beginning is identical, since the public keys are right. A decrypts with a wrong key, gets a wrong number and sends 064E instead of 1BB1. B compares, refuses, and shows `EE` on the display. No data word is ever sent.

An observer on the mailbox sees the same kind of traffic in both runs and cannot read any of it. The observer could, however, factor a 16-bit N in no time, as Section 11 admits.

### 12.5 Different clock frequencies

The core clock is the 100 MHz board clock divided by the parameter `CLK_DIV`.

![Core clock for four divider settings](doc/img/report/clock_divider.png)

**Figure 23. The core clock for four values of `CLK_DIV`.** A counter toggles the clock after `CLK_DIV`/2 board cycles, so the high and low halves are equal.

| `CLK_DIV` | Core clock | T36 (153 cycles) | Two-processor run (5,392 cycles) |
|---|---|---|---|
| 2 | 50 MHz | 3.06 µs | 107.84 µs |
| **4** | **25 MHz** | **6.12 µs** | **215.68 µs** |
| 8 | 12.5 MHz | 12.24 µs | 431.36 µs |
| 16 | 6.25 MHz | 24.48 µs | 862.72 µs |

We ran both programs at all four settings. The cycle counts and the results were the same every time, so only the length of a cycle changes. The simulator cannot tell us whether 50 MHz would really work, because it treats gates as having no delay. That takes the timing report in Section 15, which does have an answer.

### 12.6 Measuring time with the timer model

The timer model has two ports. Writing 0x31 starts it (bit 0) and clears it (bit 1), and reading 0x30 returns the count. This program, [timer_demo.asm](tests/demo/timer_demo.asm), times a small loop:

```asm
        LDI  R1, 0x03
        OUT  0x31, R1       ; clear and start
        LDI  R3, 5          ; number of passes
        LDI  R4, 1
LOOP:   SUB  R3, R3, R4
        BNE  LOOP
        IN   R2, 0x30       ; read while it runs
        LDI  R1, 0x00
        OUT  0x31, R1       ; stop
        IN   R5, 0x30       ; read again
        OUT  0x02, R5
        HLT
```

![The timer starts](doc/img/report/timer_start.png)

**Figure 24. Starting the timer.** The write commits in cycle 6. `timer_enable` is high from cycle 7 and the count reads 01 in cycle 8. From then on it adds one per clock and does not care which instruction is running.

![The timer stops](doc/img/report/timer_stop.png)

**Figure 25. Reading and stopping.** The first IN reads 26 (hex), which is 38. The timer keeps counting during the next two instructions and stops at 2C (44). The second IN finds the same 2C three cycles later, so the timer has really stopped.

Can we predict the 38? Two LDI take 6 cycles, each pass takes 6, and the IN adds its first two cycles: 6 + 6 × 5 + 2 = 38. The formula for n passes is 6n + 8.

| Passes n | 6n + 8 | Timer shows |
|---|---|---|
| 1 | 14 | 0E = 14 |
| 5 | 38 | 26 = 38 |
| 20 | 128 | 80 = 128 |
| 60 | 368 | 70 = 112 |

The last row is wrong by 256. The counter has only 8 bits and started again from zero, with no flag to tell us. This is exactly the problem that the prescaler and the overflow interrupt of Section 9.4 solve.

### 12.7 Sending bytes with the UART model

[T40](tests/conformance/T40_uart_polled.asm) sends `Hi!`. Before each byte it reads the status port 0x22 and checks the busy bit.

![Sending one byte](doc/img/report/uart_port.png)

**Figure 26. Sending `H`.** IN reads the status, AND keeps only the busy bit, and BNE would go back if it were set. It is 0, so the program goes on, and in cycle 267 port 20 receives 48. Of the 15 cycles shown, 9 only ask whether the UART is free.

*Transmit.* The model accepts the three bytes 48, 69, 21 in cycles 267, 285 and 303, one every 18 cycles. A real line at 115,200 baud needs 86.8 µs per byte, or 2,170 cycles at 25 MHz. With real hardware the busy bit would therefore stay at 1 and the loop would go round about 240 times per byte. That is why real UARTs have a FIFO and an interrupt.

*Receive.* A receiving program would wait for bit 1 of the status and then read port 0x21. T40 contains that code, but the course model never receives anything. The bit stays 0 and the program gives up after 16 tries. We can show the frame a receiver would have to decode (Figure 13), but not a working reception.

## 13. How we checked the add-on

The add-on was tested in the same way as the baseline: against something we did not write ourselves.

| Check | Result |
|---|---|
| 400 fixed and 10,000 random operations against Python's `pow()` | no wrong value |
| the cycle formula on the same 10,000 operations | exact every time |
| private key port in secure mode, debugger locked, reset erases keys | pass |
| two-processor run with wrong and right keys, every byte watched | no readable data on the mailbox |
| all 32,768 combinations of key switches | only the right pair is accepted |
| 15 injected bugs | 15 caught |

The best find came from a review, not from a test. The debugger may show the engine's registers, and its self-test originally used our two real keys as test data. Someone who started the board in debug mode and set a breakpoint could read both private keys. Each part was correct by itself, and the combination was not. The self-test now has keys of its own, and testbench check D12 fails if a real key ever appears there. More on this is in [doc/security_enclave.md](doc/security_enclave.md).

At this point the design works in the simulator. A simulator, however, accepts things that cannot be built. The next part finds out whether ours can.

---

# Part III: from Verilog to hardware

## 14. Synthesis with Yosys

Until now the processor was text that a simulator could run. From here on we follow it until it is a pattern of configured parts on a chip. Every stage takes the file of the stage before and adds one kind of information:

| Stage | Question it answers | Goes in | Comes out | Where |
|---|---|---|---|---|
| Synthesis | *which* parts? | Verilog | netlist: a list of parts and connections | Sections 14, 15.2 |
| Post-synthesis check | does the list still behave like the Verilog? | netlist, test programs | traces to compare | Section 14.3 |
| Placement | *where* does each part go? | netlist, pin and clock constraints | a position for every part | Section 15.3 |
| Routing | *which wires* connect them? | placed netlist | a path for every connection | Section 15.5 |
| Timing analysis | is every path *fast enough*? | routed design | slack | Section 15.6 |
| Bitstream | which bits must be set? | routed design | `.bit` file | Section 15.7 |

We tell the whole story with the same small piece of hardware, the program counter. It starts here as three lines of Verilog and ends in slice X2Y44 of the FPGA.

### 14.1 Synthesis of one module

Verilog describes behaviour. A chip contains gates and flip-flops. Synthesis is the translation from one to the other, and Yosys [[13]](#references) is an open-source program that does it in small steps we can look at. We use the program counter as the example, because it is short enough to follow completely.

```verilog
always @(posedge clk)
    if (!rst_n)      pc <= 9'h000;
    else if (pc_en)  pc <= pc_load ? branch_addr : pc + 9'd1;
```

| Step | Yosys command | What it does | Cells afterwards |
|---|---|---|---|
| 1 | `read_verilog` | reads the text; the `always` block is still a list of rules | 3 and one process |
| 2 | `proc` | turns the `always` block into a register and multiplexers | 5: 1 adder, 3 multiplexers, 1 register |
| 3 | `opt` | removes what is not needed; hold and reset move into the register | 3: 1 adder, 1 multiplexer, 1 register |
| 4 | `techmap`, `abc` (in `synth`) | replaces each block by single-bit gates | 38: 29 gates, 9 flip-flops |
| 5 | `synth_xilinx` | uses the parts that exist in an Artix-7 instead | 22: 9 LUT6, 3 CARRY4, 9 FDRE, 1 INV |

![Program counter after proc and opt](doc/img/report/yosys_pc_rtl.png)

**Figure 27. The program counter after step 3, drawn by Yosys.** One adder, one multiplexer and one register with enable and reset: three boxes for three lines of Verilog. The two extra multiplexers of step 2 stood for "keep the old value" and "reset", which the register can do by itself.

Steps 4 and 5 both start from Figure 27 and give different answers, because they build from different parts. An FPGA has no AND gates. It has small memories called look-up tables (LUTs). A LUT with six inputs stores 64 bits, one for each input combination, and can therefore act as *any* gate with six inputs.

![One bit of the program counter in the Artix-7](doc/img/report/pc_slice.png)

**Figure 28. One of the nine bits after step 5.** Yosys has put reset, hold, increment and jump into one LUT. The 64-bit number is its contents.

That number can be read. The LUT's six inputs are `rst_n`, the old bit, `pc_en`, the bit from PC + 1, `pc_load` and the branch bit. With `pc_en` = 0 it repeats the old bit. With `pc_en` = 1 it passes on the PC + 1 bit or the branch bit, as `pc_load` decides. With `rst_n` = 0 it always gives 0. The three lines of Verilog have become 64 stored bits, nine times over.

### 14.2 Synthesis of the whole design

Before any of this, `hierarchy -check -top dsd8_top` builds the module tree. It checks that every module exists and that every port is connected. Then the steps of Section 14.1 run on every module. The results differ a lot from module to module, and the differences make sense:

| Module | Cells after generic synthesis | Why |
|---|---|---|
| `instr_decoder` | 0 | it only cuts the instruction into fields, and that is wiring |
| `flags_reg` | 4 | four flip-flops: Z, N, C, V |
| `prog_counter` | 38 | the example above |
| `control_unit` | 103 | the state machine and the branch decision |
| `register_file` | 207 | 64 flip-flops and two read multiplexers |
| `alu` | 220 | one 9-bit adder shared by ADD, SUB and CMP, plus the result multiplexer |
| `data_memory` | 4,648 | 2,048 flip-flops and the selection logic around them |

Mapped to the parts of an Artix-7, the same steps applied to `dsd8_top` (Yosys 0.33) use:

| Part of the FPGA | Number | Where it comes from |
|---|---|---|
| LUTs | 238 | ALU, multiplexers, decoding, control |
| Flip-flops | 236 | registers, flags, PC, state, display and button counters |
| CARRY4 | 34 | the ALU adder, the PC and counters |
| RAM256X1S | 8 | data memory, one block per data bit |

The last row is the most instructive. As generic gates, the 256-byte memory becomes 2,048 flip-flops and thousands of gates. For the Artix-7, Yosys recognises a memory and uses eight small RAMs. The Verilog is the same, and only the target differs.

LUT counts depend on the tool version and on the program in the ROM, since a constant ROM is itself built from LUTs. An independent run with Yosys 0.52 gave 298. Reports are in [doc/synthesis-evidence](doc/synthesis-evidence/README.md).

### 14.3 Post-synthesis: is it still the same processor?

Synthesis rewrites everything. No `always` block survives it. So we test the result again, with the netlist in place of the Verilog. First the program counter alone:

![Program counter before and after synthesis](doc/img/yosys-review/pc-rtl-vs-synth.png)

**Figure 29. The program counter as Verilog (`pc_rtl`) and as gates (`pc_synth`), fed with the same inputs.** At 35 ns `pc_load` is 0 and both count from 004 to 005. At 45 ns `pc_load` is 1 and both jump to 00A. At 55 ns `pc_en` is 0, so both ignore the waiting address 00F and hold. At 65 ns `rst_n` is 0 and both return to 000. The red `xxx` at the start is the unknown value before the first clock edge.

Then the whole processor. We synthesised it to gates and ran all programs on the gate version. The 42 + 17 traces were identical to those of the Verilog ([results](doc/synthesis-evidence/cpu-postsynth-results.txt)).

Notice that both counters in Figure 29 change exactly at the clock edge. Real gates need time. This check treats them as having no delay, so it shows that the translation is right, not that it is fast enough. How long a signal takes depends on where the parts are and how long the wires between them are. A netlist contains neither. That is the reason for the next section.

## 15. Implementation on the Artix-7

The netlist says which parts are needed and how they are connected. Implementation gives each part a place on the chip and each connection a wire. For a Xilinx FPGA this is done by Vivado. Vivado starts from our Verilog again and does its own synthesis, so Yosys was our window into a step that Vivado does behind the scenes.

![From Verilog to the board](doc/img/report/fpga_flow.png)

**Figure 30. The way from Verilog to the board.** The constraint file (.xdc) carries the two facts that Verilog cannot express: which pin each signal uses and how fast the clock is.

**The board.** We use a Digilent Nexys 4 DDR [[11]](#references). Its FPGA is the Artix-7 `xc7a100tcsg324-1`. Earlier versions of this repository were written for a Basys 3, so its pins and part number do not apply here.

![Board-level design](doc/img/report/board.png)

**Figure 31. The baseline design on the board.** Everything in the box is our Verilog.

The step from simulator to board forced several changes. They are in the separate folder [fpga/nexys4ddr](fpga/nexys4ddr/README.txt), and the original `rtl/` folder is unchanged.

| Difference | Reason |
|---|---|
| input synchronisers for switches, debounced reset switch | a real switch moves at any moment and bounces |
| data memory reads 0 after every reset | the original cleared it only at power-up |
| program stored as constants, not read from a `.hex` file | Vivado cannot then fail to find the file |
| `cpu_clk` placed on a global clock buffer | all flip-flops must see the edge at nearly the same time |
| upper four display digits switched off | the Nexys has eight digits, the design uses four |

### 15.1 What we tell Vivado

Vivado cannot guess two things: where the switches and LEDs are, and how fast the clock is. Both are in the [constraint file](fpga/nexys4ddr/constraints/nexys4ddr_dsd8.xdc). These are its important lines:

```tcl
set_property -dict { PACKAGE_PIN E3  IOSTANDARD LVCMOS33 } [get_ports {clk}]
set_property -dict { PACKAGE_PIN H17 IOSTANDARD LVCMOS33 } [get_ports {leds[0]}]
create_clock -name sys_clk -period 10.000 [get_ports clk]
create_generated_clock -name cpu_clk -source [get_ports clk] -divide_by 4 [get_pins u_dsd8/cpu_clk_reg/Q]
```

The first two connect names to pins: the clock enters at E3, and LD0 is at H17. You can read (H17) next to LD0 in the photos of Section 16. The third says that a clock edge comes every 10 ns. The fourth says that our divider makes a second clock, four times slower. Without it Vivado would not know that the processor has 40 ns, and Section 15.6 would mean nothing.

After that, one command in [build.tcl](fpga/nexys4ddr/build.tcl) starts each half of the work: `launch_runs synth_1` for synthesis, and `launch_runs impl_1 -to_step write_bitstream` for optimisation, placement, routing and the bitstream.

### 15.2 Synthesis in Vivado

![Vivado design runs for T36](doc/img/board/vivado_t36.png)

**Figure 32. The multiply design after the build.** `write_bitstream Complete`, no failed routes, 191 LUTs and 256 flip-flops. WNS is the worst setup slack and WHS the worst hold slack, both in nanoseconds.

| After routing (Vivado 2018.2) | T36 multiply | T38 sort | Two processors with RSA |
|---|---|---|---|
| LUTs (of 63,400) | 191 (0.30 %) | 590 (0.93 %) | 2,581 (4.07 %) |
| of these used as data memory | 0 | 32 | 64 |
| Flip-flops (of 126,800) | 256 (0.20 %) | 558 (0.44 %) | 1,986 (1.57 %) |
| CARRY4 | 37 | 42 | 107 |
| Block RAM (18 Kb) | 0 | 1 | 0 |
| DSP multipliers | 0 | 0 | 0 |

The first two columns look wrong at first. T36 and T38 are the *same* processor, yet one is three times as large as the other. The only difference is the program. Since the program is stored as constants, Vivado knows every instruction that will ever run. T36 has no LD, ST or display output, so Vivado found the data memory useless and removed it. T38 sorts numbers in memory and keeps it. Vivado also moved the T38 program into a block RAM. A processor that has to accept any program would need the full hardware, so T38 is the fairer number for our baseline.

Yosys gave larger numbers for the same board files: 1,257 LUTs for the baseline (built with T36) and 3,682 for the RSA design. It kept the data memory in T36, and the two tools count and optimise differently. We use the Yosys numbers to understand the translation and the Vivado numbers to say what is on the board. The zero in the DSP row confirms Section 10.1: the RSA engine really has no multiplier.

Vivado also changed our state machine. We wrote the five states as the numbers 0 to 4 in three bits. In the timing report the state register is called `FSM_onehot_state_reg`, and it has a bit number 4. Vivado has given every state its own flip-flop, of which exactly one is 1 at a time ("one-hot"). That costs two more flip-flops, but the question "are we in WRITEBACK?" now needs one wire instead of a three-bit comparison.

The board version also carries something that the design in Section 14 does not have. A small RAM cannot be cleared in one clock, so the design remembers for each of the 256 bytes whether it has been written since the last reset.

### 15.3 Placement: where does each part go?

An Artix-7 is a grid of *slices*. Each slice has four LUTs, eight flip-flops and one CARRY4, and its position is written as X (column) and Y (row). Placement decides for every part of the netlist which slice it goes into. Short distances give short wires, so parts that talk to each other should be neighbours.

| After placement | T36 multiply | T38 sort | Two processors with RSA | Available |
|---|---|---|---|---|
| Slices used | 108 | 227 | 928 | 15,850 |
| Pins used, all fixed by the constraint file | 40 | 40 | 54 | 210 |
| Groups of flip-flops with the same clock, enable and reset | 19 | 25 | 117 | |

The 191 LUTs of T36 would fit into 48 slices, yet 108 are used. One reason is in the last row. All flip-flops in a slice must share clock, enable and reset, and our registers have separate enables. The other reason is that the chip is almost empty. Nothing forces Vivado to pack tightly.

The timing report names the slice of every part on the slowest path. We have drawn two of these paths at their real positions:

![Slowest paths at their real positions](doc/img/report/placement.png)

**Figure 33. The slowest path of T36 and of T38 on the grid of slices.** Grey squares are the slices on the path. The labels are our reading of the part names in the reports. The arrows show the order, not the real course of the wires.

On the left, the path starts in slice X2Y44. This is bit 4 of the program counter, the module whose synthesis we followed in Section 14.1. Everything it needs is at most a few slices away. On the right, the address has to reach the data memory in column 21 and the result has to come back to column 5. The data memory is the largest part of the baseline and cannot all be next to the registers.

### 15.4 The clock gets its own roads

One signal goes to every flip-flop and should reach them all at nearly the same time. A normal wire cannot do that, so the FPGA has a separate network for clocks. A signal enters it through a global buffer, BUFG. We use two of the 32: one for the 100 MHz clock and one for `cpu_clk`.

The report lets us follow the edge in T36. It enters at pin E3 and passes the input buffer and the first BUFG. At 5.23 ns it reaches the divider flip-flop in slice X53Y96, far from the processor. The divided clock goes through the second BUFG and arrives at the program counter 8.41 ns after the edge at the pin. That looks terrible, but it does no harm. What counts is the *difference* between two flip-flops, called skew, because the late edge is late for everybody. On the slowest path the skew is 0.04 ns.

### 15.5 Routing: which wires connect them?

Between the slices lie wires of fixed lengths, with programmable switches where they meet. Routing picks a chain of wires and switches for every connection, and no two signals may share a wire. In Figure 32 the column *Failed Routes* shows 0: every connection has been made.

Now the delays are known. This is the T36 path from the left half of Figure 33, one step at a time. It is an instruction being carried out, from the program counter to the result register.

| From slice | What happens there | Delay of the part | Wire to the next part | Loads on that wire |
|---|---|---|---|---|
| X2Y44 | PC bit 4 appears after the clock edge | 0.518 ns | 0.792 ns | 6 |
| X0Y44 | LUT: program constants, part of the instruction | 0.124 ns | 0.449 ns | 48 |
| X2Y44 | LUT: more of the instruction | 0.117 ns | 1.533 ns | 15 |
| X5Y46 | LUT and MUXF7: one bit is read from the registers | 0.543 ns | 0.980 ns | 4 |
| X2Y45 | LUT: prepares the bit for the adder | 0.299 ns | 1.023 ns | 1 |
| X3Y46 | CARRY4: the ALU adder | 0.371 ns | 0.657 ns | 2 |
| X2Y46 | LUT: chooses the ALU result | 0.299 ns | 0.791 ns | 1 |
| X1Y46 | LUT: chooses the ALU result | 0.124 ns | 1.339 ns | 2 |
| X2Y49 | LUT: ALU, memory, input or constant? | 0.124 ns | 0.282 ns | 1 |
| X2Y49 | LUT: last selection | 0.124 ns | 1.287 ns | 6 |
| X4Y46 | R4 bit 0, waits for the next edge | | | |
| | **Sum: 11.776 ns** | **2.643 ns** | **9.133 ns** | |

The slices, delays and loads are copied from the report. The middle column is our interpretation, because Vivado merges logic from several modules into one LUT and its names tell only part of the story.

![Delay along the slowest path of T36](doc/img/report/path_t36.png)

**Figure 34. The same path as a time line.** The adder, which looks like the hard part in the Verilog, is only one thin dark strip. Wires take 78 % of the time.

The T38 path shows the cost of one bad wire. An address bit leaves slice X3Y38 and feeds 298 inputs, most of them in the data memory with its 256 "has been written" flags. The router has to reach them all, and the trip to column 21 takes **6.389 ns**, 42 % of the whole path. No change in the ALU would help here. A smaller or more local memory would.

There is an opposite problem too. If a wire is *too short*, new data can arrive while the receiving flip-flop is still storing the old. The shortest path in T36 connects two synchroniser flip-flops and takes 0.197 ns. It passes this *hold* check with 0.121 ns to spare.

### 15.6 Is the clock slow enough?

At 25 MHz a signal has 40 ns to travel from one flip-flop to the next. The *slack* is the time left over on the slowest path. Positive slack means the clock is safe.

| | T36 multiply | T38 sort | Two processors with RSA |
|---|---|---|---|
| Worst slack of all, on the 100 MHz board clock | 5.246 ns | 5.104 ns | 5.689 ns |
| Worst slack on the 25 MHz core clock | 28.042 ns | 24.745 ns | 24.197 ns |
| Time the core needs (40 ns − slack) | 11.96 ns | 15.26 ns | 15.80 ns |
| Fastest core clock this suggests | about 84 MHz | about 66 MHz | about 63 MHz |
| Worst hold slack | 0.121 ns | 0.119 ns | 0.053 ns |
| Paths that fail | 0 | 0 | 0 |

The summary line of Vivado shows only the first row, about 5 ns, and it is easy to take that for the processor. It is not. It belongs to the button debouncer, which counts at 100 MHz. The processor has its own row and far more room.

The first of the core figures can be recalculated by hand from the numbers above. For T36:

```text
clock edge reaches the program counter         8.409 ns
+ path from the table in Section 15.5         11.776 ns
= the data arrives at R4 at                   20.185 ns

next clock edge reaches R4 (40 + 7.802)       47.802 ns
+ correction for the shared clock path         0.565 ns
- clock uncertainty                            0.035 ns
- setup time of the flip-flop                  0.105 ns
= the data must be there by                   48.227 ns

slack = 48.227 - 20.185                     = 28.042 ns
```

**Which path is the slowest?** In T36 it starts at the program counter, goes through the program constants, the register selection and the adder, and ends in register R4. That is Figure 2 read from left to right, the same route that an ADD takes in Figure 4. It takes 11.8 ns, and 78 % of that is wire, not logic. In the RSA design one would expect the bit-serial multiplier to be the slowest part, but it is not. The slowest path runs from the program counter of processor B through its register file into the enclave's error check, the logic that rejects a start command when the key or the message is out of range.

**Back to the question of Section 12.5.** At 50 MHz the core would have 20 ns and needs 15.8 ns, so `CLK_DIV` = 2 should work for all three designs. We have not built it, and a new build may place the parts differently, so this is a forecast. At 100 MHz it would fail.

### 15.7 The bitstream

After routing, everything is decided: the 64 bits in each LUT (Figure 28 shows one such number), the start value of each flip-flop, the contents of the block RAM, and the switches between the wires. `write_bitstream` writes these settings into one file. Loading that file through JTAG is what Section 16 is about. The FPGA does not run our Verilog. It becomes the circuit.

The complete Vivado reports are in [doc/vivado](doc/vivado/summary.txt): timing and utilization for each design.

## 16. Programming the board, step by step

The short version is below. The [PDF guide](fpga/nexys4ddr/GUIDE.pdf) contains the same steps with a table of common errors.

**A. Prepare the PC**

1. Install Vivado with Artix-7 support and with the cable drivers. The free Standard edition is enough. We used 2018.2. The lab PCs have 2016.2, and the files avoid newer features, but we have not tried that version.
2. Copy the folder `fpga/nexys4ddr` to a short path, for example `C:\DSD8_Nexys4DDR`. Avoid the Desktop, OneDrive and names with spaces.

**B. Build the bitstreams**

3. Start Vivado without opening a project.
4. Choose **Tools > Run Tcl Script** and select `build.tcl`. The script runs synthesis, implementation and bitstream generation for three designs.
5. When the console says `ALL BITSTREAMS ARE IN ...`, open `output\summary.txt`. Every line must say **TIMING MET**. Ours looked like this:

![Tcl console after the build](doc/img/board/vivado_console.png)

**Figure 35. End of the build script.** Three bitstreams, three times TIMING MET.


**C. Connect the board**

6. Set jumper **JP1** to JTAG and **JP3** to USB. Put all switches down.
7. Connect the USB port marked PROG/UART and switch the board on.
8. In Vivado open the **Hardware Manager**, then **Open Target > Auto Connect**. The device `xc7a100t_0` appears. Vivado has just read the chip's identity through JTAG, as in the example in Section 9.2.
9. Right-click the device, choose **Program Device** and select a `.bit` file. The DONE light turns on.

**D. Run it**

SW15 is the reset switch: down stops the processor, up lets it run.

| File | Do this | Expected |
|---|---|---|
| `dsd8_t36_multiply.bit` | SW15 up | LD6, 4, 3, 1, 0 on (0101 1011 = 5B = 91 = 13 × 7), LD15 on |
| `dsd8_t38_sort.bit` | SW15 up | LD0 on (smallest = 1), rightmost digit 9 (largest), LD15 on |
| `dsd8_secure_rsa.bit` | keys down, SW15 up | display `EE`, LD0 and LD8 on |
| | then SW0, 4, 5, 6 and SW8, 9, 11, 13 up, press BTNC | LD0 to LD7 on, display `38`, LD8, LD13 and LD15 on |
| same file, debug mode | SW15 down, hold BTNU, SW15 up, release | LD0 to LD15 on, display `db` |

We took these values from the simulation of the board files before we had the board. The `EE` is run (b) of Figure 22 and the `38` is the last character of the "D8" that A sends to B.

**E. Build it by hand, as in Lab 11**

Create an RTL project for part `xc7a100tcsg324-1`, add all files in `rtl`, and add *one* constraint file: `nexys4ddr_dsd8.xdc` or `nexys4ddr_secure.xdc`. Set the module of the same name as top and run synthesis, implementation and Generate Bitstream.

**F. What the board showed**

We ran all five tests on 30 December 2026. SW15 is at the far left in the photos and SW0 at the far right. The LEDs sit above the switches in the same order. The green DONE light in the middle means that the FPGA has accepted the bitstream.

<img src="doc/img/board/t36_multiply.jpg" width="640" alt="Nexys 4 DDR running the multiply program">

**Figure 36. T36, 13 × 7.** LD6, LD4, LD3, LD1 and LD0 are lit: 64 + 16 + 8 + 2 + 1 = 91. LD15 is lit because HLT has been reached. The display is dark, since this program never writes to it. This is the 5B from the simulation. At 25 MHz its 153 cycles last 6 µs, so the LEDs seem to come on together with the switch.

<img src="doc/img/board/t38_sort.jpg" width="640" alt="Nexys 4 DDR running the sort program">

**Figure 37. T38, bubble sort of 5 3 9 1 7 2 8 4.** LD0 shows the smallest value, 1, and the display shows the largest, 9. Both are read back from data memory after sorting, so this photo also shows that ST and LD work in the FPGA.

<img src="doc/img/board/rsa_wrong_keys.jpg" width="640" alt="RSA design with wrong keys, display EE">

**Figure 38. RSA design, all key switches down.** The display shows `EE` and LD15 stays dark: processor B has refused the key and waits for another try. LD0 is B's count of failed attempts, 1. LD8 is A's count of finished rounds, also 1. This is run (b) of Figure 22 on hardware.

<img src="doc/img/board/rsa_right_keys.jpg" width="640" alt="RSA design with the right keys, display 38">

**Figure 39. The same bitstream with the right keys, after pressing BTNC.** LD0 to LD7 are all on, so the channel is open. The display shows `38`, the code of the character 8. It is the last byte of the text "DSD8" that A encrypted and B decrypted. LD8 and LD13 show 21 hex, the code of `!`, which is the last byte that went the other way. LD15 is on because both processors have finished. Between Figures 38 and 39 only the switches changed and BTNC was pressed.

<img src="doc/img/board/rsa_debug.jpg" width="640" alt="RSA design in debug mode, display db">

**Figure 40. Debug mode, started with BTNU held.** Both processors run their list of debugger checks, among them the breakpoint and single step of Section 12.3. Each passed check sets one LED bit. LD0 to LD7 are the eight checks of B and LD8 to LD14 the first seven of A. A's eighth has no LED, because LD15 is used for "both halted". All are on, and the display shows `db`.

| Test | Predicted by simulation | Seen on the board |
|---|---|---|
| T36 multiply | LEDs 5B, LD15, display dark | the same |
| T38 sort | LEDs 01, digit 9, LD15 | the same |
| RSA, wrong keys | `EE`, LD0, LD8 | the same |
| RSA, right keys | LD0 to LD7, `38`, LD8, LD13, LD15 | the same |
| RSA, debug mode | LD0 to LD15, `db` | the same |

The photos prove the final results, not the timing inside. We did not measure cycles on the board. The cycle numbers in this report come from simulation.

## 17. The same core as a chip layout

The FPGA route ends with a file that configures parts already on a chip. The other route draws the parts themselves. We took the baseline core `dsd8_cpu` through Yosys and OpenROAD with the open SkyWater 130 nm process. The stages have the same names as in Section 15, but here nothing is there before we put it there:

| Stage | On the Artix-7 (Section 15) | As our own chip |
|---|---|---|
| Synthesis | LUTs, CARRY4, flip-flops | 6,736 standard cells: 2,130 flip-flops, 2,115 two-input multiplexers, the rest gates |
| Floorplan | the chip exists already | we choose a square with 40 % of the core area used, to leave room for wires |
| Power | the chip exists already | we draw a grid of supply wires |
| Placement | choose a slice for each part | choose a spot in a row for each cell |
| Clock | BUFG and a ready network | we build a tree of 511 buffers, skew 0.08 ns |
| Routing | close switches between existing wires | draw about 289 mm of metal in five layers |
| Result | bitstream | GDSII file, the drawing for the factory |

**Synthesis.** The first Yosys steps are the ones of Section 14.1. Only the last one changes: `abc` now picks cells from the SkyWater library. There is no RAM among them, so the data memory really becomes 2,048 flip-flops. They are 96 % of all flip-flops in the core.

**Power and placement.**

![Power grid](doc/img/sky130-review/02-power-grid.png)

**Figure 41. The power grid.** Vertical supply wires on metal 4, horizontal ones on metal 5, 56 µm apart. They are drawn before the cells are placed, so that every cell can get power wherever it goes.

![Placement of the cells](doc/img/sky130-review/01-placement.png)

**Figure 42. Cells after placement.** Every blue block is a logic cell, sitting in one of the horizontal rows. The tool first spreads the cells roughly so that connected ones are close (*global placement*), then moves each into an exact legal position (*detailed placement*). The cloud has gaps on purpose, because wires and clock buffers need room. The small squares at the edge belong to the pins.

**Clock tree and routing.** The clock starts at one pin and must reach 2,130 flip-flops. The tool builds a tree of buffers and moves cells slightly to make room for it. Then routing happens in two passes, like planning a journey. *Global routing* decides which area each connection passes through. *Detailed routing* draws the exact metal.

![Routed wires, close-up](doc/img/sky130-review/03-routing-detail.png)

**Figure 43. A close-up of the routed signal wires.** Blue wires run vertically and grey and green ones horizontally, each colour on its own layer. Wires on different layers can cross without touching. They connect only where a via joins the layers.

![Routed layout of the core](doc/img/sky130-review/04-routed-die.png)

**Figure 44. The routed core, 502 × 502 µm, rendered by KLayout from the layout file.** The colours are the program's layer colours. Each one is a metal layer.

| Property | Value |
|---|---|
| Area | 0.25 mm² |
| Slowest path | 9.46 ns up to the output, including 4 ns assumed for the input; another 4 ns are reserved after the output |
| Slack at 50 MHz | +6.54 ns, so about 74 MHz is possible |
| Power at 50 MHz | 8.0 mW |
| Routing errors reported by OpenROAD | 0 |

The pictures come from a second run with newer tool versions (6,655 cells, 502 µm wide). The cell counts, timing and power come from the first run (6,736 cells, 503 µm wide), whose reports are in [doc/yosys_asic](doc/yosys_asic/timing_setup.txt). The two runs should not be mixed any further than that.

The slowest path starts at the instruction input, goes through a decoder gate and register selection, and ends at the flag output. One stage in it drives by far the heaviest wire, 0.76 pF, and costs 0.70 ns, the most of all. After the 298 loads in Section 15.5 this looks familiar: on both chips, a wire with many listeners costs more than a gate.

These are estimates by the tool, not measurements, and the layout has not been through the checks a factory would require. Still, the exercise paid off. When we ran our programs on an earlier routed netlist, only 42 of 59 matched. All 17 failures had the same cause: they read data memory before writing it. In the simulator an `initial` block fills the memory with zeros. An FPGA can do this as well, while its bitstream is loaded. A chip cannot, and its flip-flops wake up with random values. The way there is described in [doc/yosys_asic_guide.md](doc/yosys_asic_guide.md).

---

# Closing

## 18. Bugs that taught us something

We logged 18 bugs, with 176 minutes from first symptom to verified fix in total. The complete list is in [doc/bug_log.md](doc/bug_log.md). These five changed how we worked:

| Bug | What we saw | What it was | What we learned |
|---|---|---|---|
| #4 | the very first program gave an empty trace | the test script passed the program name in a way Icarus ignores | start with a program that does nothing, then only the script can be at fault |
| #6 | the board top showed X on every output | the clock divider was held in reset, so the core never got the clock edge it needed to leave reset | a synchronous reset needs a running clock |
| #14 | some wrong key pairs were accepted | for certain numbers, two wrong keys cancel each other | search all combinations instead of trusting intuition |
| #16 | the program was silently cut off | 515 instructions in a memory for 512 | check limits automatically |
| #18 | the debugger could show the private keys | the self-test contained them | follow a secret everywhere it is stored, not only at its port |

## 19. Limitations

- **Board tests cover five cases.** On the board we ran the multiply (T36), the sort (T38) and the RSA demonstration in three situations. The other 57 of the 59 test programs ran in simulation only.
- **Vivado warnings.** Synthesis of the RSA design gave 33 warnings and no errors. We have not worked through them one by one.
- **Speed.** Three cycles per instruction, about a third of what the same datapath could do in one.
- **Data memory in the original RTL** is cleared at power-up only, although the specification asks for a clear at reset. The board version fixes this.
- **The RSA add-on is a teaching model.** Section 11 lists what separates it from a real one.
- **The official T01 to T40 files** and the review by a partner team are still open.

If we continued, we would first merge FETCH into the previous commit cycle. That brings three cycles down to two without the difficulties of a pipeline. In the add-on we would make the private-key operation take the same time for every key.

## 20. Personal reflections

**Abdul Qadeer (A).** The part of this project I keep thinking about is the glue in `dsd8_cpu`. On paper the modules were finished, and yet the trace showed the flags one instruction late until I understood that `flags_reg` and the trace are sampled at the same edge; four lines of bypass fixed it, and an afternoon of reading waveforms found them. The enclave taught me something less comfortable. I was sure the private key was safe because its port reads 0x00 and the debugger is locked out in SECURE mode, and both of those things are true. But in the final review we found that the self-test table I had written held both real private keys, and the debugger I had also written could display them. I now think about a secret as something to trace through every register and ROM it can reach, not as a port to protect.

**Hitesh Kumar (B).** My modules were the arithmetic ones, so my main job was making sure they could not be wrong in a way we would not notice. Writing the ALU reference in integer arithmetic instead of copying the 9-bit adder felt like extra work at the time; it is the reason I trust the 96,000 random pairs. Mutation testing changed how I see test results: flags one instruction late survived every unit testbench I wrote, and only the conformance trace caught it. On the RSA engine the most satisfying moment was checking the latency formula against 10,000 random operations and seeing zero mismatches. The least comfortable was realising that the same formula is a timing leak when the exponent is private.

**Afzal Khan (C).** I owned the control unit, and the decision that saved me most time was writing the control-signal table for all sixteen opcodes before writing any Verilog; the control unit never had a functional bug, only six lint warnings. The board was humbler. The first time the board top ran in simulation everything was X, because I had put the clock divider in reset and the core never saw a clock edge to leave it. The gate-level result on data memory was the lesson I will remember from the ASIC flow: my `initial` block worked in every simulation, and it does not exist in silicon.

## 21. Running it yourself

You need [Icarus Verilog 12](https://bleyer.org/icarus/) (the Windows installer includes GTKWave) and Python 3.

| Windows | Linux or WSL | Shows |
|---|---|---|
| `run_icarus_tests.bat` | `make test conformance extra` | all tests: 19, 42 and 17 |
| `run_cycle_trace.bat T36_multiply` | see [tests/demo](tests/demo/README.md) | Section 5, clock by clock |
| `run_rsa_wave.bat encrypt` | | Figures 15 to 17 |
| `run_rsa_wave.bat debug` | | Figures 19 to 21 |
| `run_enclave_demo.bat` | | the two processors with wrong and right keys |
| `python scripts\rsa_random_check.py` | `python3 scripts/rsa_random_check.py` | 10,000 RSA operations against `pow()` |
| `run_yosys.bat` | `bash synth/run_yosys.sh` | Section 14 |

The commands for the timer, clock, latency and mailbox demonstrations of Section 12 are in [tests/demo](tests/demo/README.md). For the board, start at Section 16.

## 22. Repository layout

```
rtl/             the Verilog: baseline, board top and add-on
tb/              testbenches and waveform settings
doc/vivado/      timing and utilization reports of the three board builds
tests/           conformance, extra, secure, wave and demo programs
tools/, sim/     assembler, reference simulator, UART / timer / SLOW_ECHO models (from the course)
scripts/         test runners and analysis
synth/, asic/    Yosys and OpenROAD scripts
fpga/nexys4ddr/  everything for the board: Verilog, pins, build script, guide
doc/             detailed reports, bug log, images (figures in doc/img/report, board photos in doc/img/board)
```

## References

1. OpenTitan. *Big Number Accelerator (OTBN).* <https://opentitan.org/book/hw/ip/otbn/>
2. K. Moriarty et al. *PKCS #1: RSA Cryptography Specifications Version 2.2*, RFC 8017, 2016. <https://www.rfc-editor.org/rfc/rfc8017>
3. P. Kocher. "Timing attacks on implementations of Diffie-Hellman, RSA, DSS, and other systems." CRYPTO 1996. <https://paulkocher.com/doc/TimingAttacks.pdf>
4. RISC-V International. *RISC-V Debug Specification 1.0.* <https://docs.riscv.org/reference/debug/v1.0/introduction.html>
5. *Arm MHU mailbox controller*, Linux kernel device tree binding. <https://kernel.org/doc/Documentation/devicetree/bindings/mailbox/arm%2Cmhu.yaml>
6. G. R. Blakley. "A computer algorithm for calculating the product AB modulo M." *IEEE Transactions on Computers* C-32(5), 1983.
7. IEEE Std 1149.1, *Standard for Test Access Port and Boundary-Scan Architecture.* A short introduction: <https://www.embecosm.com/appnotes/ean5/html/ch02s01s02.html>
8. OpenTitan. *UART: theory of operation.* <https://opentitan.org/book/hw/ip/uart/doc/theory_of_operation.html>
9. R. L. Rivest, A. Shamir, L. Adleman. "A method for obtaining digital signatures and public-key cryptosystems." *Communications of the ACM* 21(2), 1978. <https://doi.org/10.1145/359340.359342>
10. A. Menezes, P. van Oorschot, S. Vanstone. *Handbook of Applied Cryptography*, ch. 14. <https://cacr.uwaterloo.ca/hac/>
11. Digilent. *Nexys 4 DDR Reference Manual.* <https://digilent.com/reference/_export/xhtml/programmable-logic/nexys-4-ddr/reference-manual>
12. AMD. *7 Series FPGAs Configuration User Guide* (UG470). <https://eng.auburn.edu/~nelson/courses/elec4200/FPGA/ug470_7Series_Config.pdf>
13. YosysHQ. *Yosys documentation.* <https://yosyshq.readthedocs.io/projects/yosys/>
14. *OpenROAD documentation.* <https://openroad.readthedocs.io/>
15. *SkyWater SKY130 PDK documentation.* <https://skywater-pdk.readthedocs.io/>
16. *Icarus Verilog documentation.* <https://steveicarus.github.io/iverilog/> · *GTKWave.* <https://gtkwave.sourceforge.net/> · *KLayout.* <https://www.klayout.de/>
17. D. M. Harris, S. L. Harris. *Digital Design and Computer Architecture*, 2nd ed., 2012.
18. Course staff. *DSD-8 Processor Project Specification*, kick-off slides, toolchain guide and lab handouts 9 to 14.
