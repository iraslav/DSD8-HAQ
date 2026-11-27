; W2 -- the enclave's hardware debugger at clock level, driven by the processor
; (DEBUG mode, strap = 1). Real demo key A: N = 0xEC4B, E = 0x11 (binary 1 0001).
;   1. set a BREAKPOINT at "8 exponent bits left", start ENCRYPT of 0x4A0B
;   2. poll DBG_STATUS until the engine is halted          (bit 2 = halted)
;   3. read the internal register res through REG_SEL/REG   -> 0x8404
;   4. three single STEPs: the engine advances exactly 3 clocks
;   5. remove the breakpoint, RESUME, poll STATUS until not busy
;   6. read RES                                             -> 0x8404 = 0x4A0B^17 mod 0xEC4B
; Expected: LEDs = 0x04 (res low byte at the breakpoint), 7-seg = 84 (final RES high byte).
        LDI  R0, 0x00
        LDI  R1, 0x4B
        OUT  0x52, R1       ; N_LO
        LDI  R1, 0xEC
        OUT  0x53, R1       ; N_HI
        LDI  R1, 0x11
        OUT  0x54, R1       ; E_LO = 0x11 (17)
        OUT  0x55, R0       ; E_HI
        LDI  R1, 0x0B
        OUT  0x50, R1       ; MSG_LO
        LDI  R1, 0x4A
        OUT  0x51, R1       ; MSG_HI  (m = 0x4A0B)
        LDI  R1, 0x08
        OUT  0x73, R1       ; BP_BIT = 8 exponent bits left
        LDI  R1, 0x01
        OUT  0x72, R1       ; BP_CTRL = 01: breakpoint on
        OUT  0x58, R1       ; CTRL = 01: ENCRYPT -> engine runs until the breakpoint
        LDI  R6, 0x04       ; mask: DBG_STATUS bit 2 = halted
WAITH:  IN   R1, 0x71       ; DBG_STATUS
        AND  R2, R1, R6
        BEQ  WAITH          ; loop until halted
        LDI  R1, 0x03
        OUT  0x76, R1       ; REG_SEL = 3 (res)
        IN   R2, 0x77       ; res low  byte -> 04
        IN   R3, 0x78       ; res high byte -> 84
        OUT  0x02, R2       ; LEDs = 04
        LDI  R1, 0x04
        OUT  0x70, R1       ; DBG_CTRL = STEP  (one engine clock)
        OUT  0x70, R1       ; STEP
        OUT  0x70, R1       ; STEP
        OUT  0x72, R0       ; BP_CTRL = 0: breakpoint off
        LDI  R1, 0x02
        OUT  0x70, R1       ; DBG_CTRL = RESUME
        LDI  R6, 0x01       ; mask: STATUS bit 0 = busy
WAITD:  IN   R1, 0x59       ; STATUS
        AND  R2, R1, R6
        BNE  WAITD          ; loop while busy
        IN   R4, 0x5A       ; RES_LO -> 04
        IN   R5, 0x5B       ; RES_HI -> 84
        LDI  R1, 0x03
        OUT  0x11, R1
        OUT  0x10, R5       ; 7-seg = 84
        HLT
