; W1 -- RSA at clock level, driven by the processor (SECURE mode).
; Textbook key small enough to follow bit by bit:
;   N = 33 (= 3 x 11), E = 3, D = 7   (3 x 7 = 21 = 1 mod 20)
;   encrypt  5^3 mod 33 = 26 (0x1A)     decrypt  26^7 mod 33 = 5
; Every enclave access is an OUT or IN on ports 0x50-0x5F. Reading RES while
; the engine is busy STALLS the CPU (io_ready = 0) until the result is ready.
; Expected: LEDs = 0x1A (ciphertext), 7-seg = 05 (decrypted message).
        LDI  R0, 0x00
        LDI  R1, 0x21       ; N = 0x0021 = 33
        OUT  0x52, R1       ;   N_LO
        OUT  0x53, R0       ;   N_HI
        LDI  R1, 0x03       ; E = 3  (binary ...0011)
        OUT  0x54, R1       ;   E_LO
        OUT  0x55, R0       ;   E_HI
        LDI  R1, 0x07       ; D = 7  (binary ...0111), write-only
        OUT  0x56, R1       ;   D_LO
        OUT  0x57, R0       ;   D_HI
        LDI  R1, 0x05       ; message m = 5
        OUT  0x50, R1       ;   MSG_LO
        OUT  0x51, R0       ;   MSG_HI
        LDI  R1, 0x01
        OUT  0x58, R1       ; CTRL = 01: ENCRYPT  -> engine starts
        IN   R2, 0x5A       ; RES_LO: the CPU waits here until the engine is done
        IN   R3, 0x5B       ; RES_HI
        OUT  0x02, R2       ; LEDs = ciphertext low byte (1A)
        OUT  0x50, R2       ; MSG = ciphertext
        OUT  0x51, R3
        LDI  R1, 0x02
        OUT  0x58, R1       ; CTRL = 02: DECRYPT with the private key D
        IN   R4, 0x5A       ; waits again
        LDI  R1, 0x03
        OUT  0x11, R1       ; 7-seg: enable two digits
        OUT  0x10, R4       ; 7-seg = decrypted message (05)
        HLT
