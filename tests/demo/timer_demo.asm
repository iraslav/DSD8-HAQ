; timer_demo.asm: time a small loop with the supplied timer model (README section 12.6)
        LDI  R1, 0x03
        OUT  0x31, R1       ; clear and start
        LDI  R3, 5
        LDI  R4, 1
LOOP:   SUB  R3, R3, R4
        BNE  LOOP
        IN   R2, 0x30       ; read while running
        LDI  R1, 0x00
        OUT  0x31, R1       ; stop
        IN   R5, 0x30
        OUT  0x02, R5
        HLT
