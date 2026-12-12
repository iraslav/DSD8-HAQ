window.DSD8_WAVEFORM_SPECS = {
  "W1": {
    "id": "W1",
    "title": "Instruction memory combinational fetch",
    "question": "Where does the instruction come from?",
    "clockNs": 10,
    "cycles": 9,
    "cycleLabels": [
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9"
    ],
    "signals": [
      {
        "name": "pc",
        "label": "Program counter",
        "desc": "Address sent from prog_counter (000, then 001, then 002).",
        "kind": "bus",
        "values": [
          "000",
          "000",
          "000",
          "001",
          "001",
          "001",
          "002",
          "002",
          "002"
        ]
      },
      {
        "name": "imem_addr",
        "label": "Memory address",
        "desc": "9-bit address reaching instr_memory; tracks pc directly.",
        "kind": "bus",
        "values": [
          "000",
          "000",
          "000",
          "001",
          "001",
          "001",
          "002",
          "002",
          "002"
        ]
      },
      {
        "name": "instr",
        "label": "Instruction word",
        "desc": "16-bit word returned combinationally; holds steady across all 3 cycles.",
        "kind": "bus",
        "values": [
          "1240",
          "1240",
          "1240",
          "14A5",
          "14A5",
          "14A5",
          "3440",
          "3440",
          "3440"
        ]
      }
    ],
    "commit": [
      2,
      5,
      8
    ],
    "callouts": [
      {
        "cycle": 0,
        "text": "Address 000 returns 1240 (LDI R1, 0x40) in the same cycle"
      },
      {
        "cycle": 3,
        "text": "PC steps to 001: instr becomes 14A5 (LDI R2, 0xA5)"
      },
      {
        "cycle": 6,
        "text": "PC steps to 002: instr becomes 3440 (ST [R1], R2)"
      }
    ],
    "summary": "Address 000 returns 1240 (LDI R1, 0x40) for three cycles, then 001 returns 14A5, then 002 returns 3440.",
    "loopSeconds": 8
  },
  "W2": {
    "id": "W2",
    "title": "Program counter on a jump",
    "question": "How does the PC move when a jump executes?",
    "clockNs": 10,
    "cycles": 9,
    "signals": [
      {
        "name": "pc",
        "label": "Program counter",
        "desc": "9-bit instruction address (000, then 001, then 003).",
        "kind": "bus",
        "values": [
          "000",
          "000",
          "000",
          "001",
          "001",
          "001",
          "003",
          "003",
          "003"
        ]
      },
      {
        "name": "pc_en",
        "label": "PC enable",
        "desc": "High only on the commit cycle of each instruction.",
        "kind": "bit",
        "values": [
          0,
          0,
          1,
          0,
          0,
          1,
          0,
          0,
          1
        ]
      },
      {
        "name": "pc_load",
        "label": "Jump load",
        "desc": "High only on the jump commit, loading 003 instead of adding one.",
        "kind": "bit",
        "values": [
          0,
          0,
          0,
          0,
          0,
          1,
          0,
          0,
          0
        ]
      }
    ],
    "commit": [
      2,
      5,
      8
    ],
    "callouts": [
      {
        "cycle": 2,
        "text": "Instruction at 000 commits: PC steps to 001"
      },
      {
        "cycle": 5,
        "text": "JMP 0x003 commits: pc_load = 1, so 002 is skipped"
      }
    ],
    "summary": "pc reads 000 for three cycles, 001 for three cycles, then 003 for three cycles; pc_en is high at cycles 2, 5 and 8; pc_load is high at cycle 5.",
    "loopSeconds": 8
  },
  "W3": {
    "id": "W3",
    "title": "Instruction decoder field slicing",
    "question": "What is inside one 16-bit word?",
    "clockNs": 10,
    "cycles": 6,
    "signals": [
      {
        "name": "instr",
        "label": "16-bit word",
        "desc": "Raw instruction word from instr_memory (46C8 then E702).",
        "kind": "bus",
        "values": [
          "46C8",
          "46C8",
          "46C8",
          "E702",
          "E702",
          "E702"
        ]
      },
      {
        "name": "opcode",
        "label": "Opcode [15:12]",
        "desc": "4-bit operation code: 4 (ADD) then E (IN/OUT).",
        "kind": "bus",
        "values": [
          "4",
          "4",
          "4",
          "E",
          "E",
          "E"
        ]
      },
      {
        "name": "rd",
        "label": "Dest reg [11:9]",
        "desc": "Destination or I/O register: 3 (R3) for both words.",
        "kind": "bus",
        "values": [
          "3",
          "3",
          "3",
          "3",
          "3",
          "3"
        ]
      },
      {
        "name": "rs1",
        "label": "Source 1 [8:6]",
        "desc": "Bits 8:6: 3 (R3) for ADD; bit 8 is io_dir = 1 (OUT) in E702.",
        "kind": "bus",
        "values": [
          "3",
          "3",
          "3",
          "4*",
          "4*",
          "4*"
        ]
      },
      {
        "name": "rs2",
        "label": "Source 2 [5:3]",
        "desc": "Bits 5:3: 1 (R1) for ADD; low port nibble in E702.",
        "kind": "bus",
        "values": [
          "1",
          "1",
          "1",
          "0",
          "0",
          "0"
        ]
      }
    ],
    "commit": [
      2,
      5
    ],
    "callouts": [
      {
        "cycle": 0,
        "text": "opcode 0100 (4) is ADD"
      },
      {
        "cycle": 1,
        "text": "rd = 3, so R3 is the destination"
      },
      {
        "cycle": 2,
        "text": "rs1 = 3 and rs2 = 1 are read"
      },
      {
        "cycle": 3,
        "text": "E702: opcode E, bit 8 = 1 (OUT), port 02, rd = 3"
      }
    ],
    "summary": "46C8 gives opcode 4, rd 3, rs1 3, rs2 1; E702 gives opcode E and rd 3.",
    "loopSeconds": 8
  },
  "W4": {
    "id": "W4",
    "title": "Register file reads and synchronous write",
    "question": "When are registers read and written?",
    "clockNs": 10,
    "cycles": 4,
    "cycleLabels": [
      "FETCH",
      "EXEC",
      "WB",
      "NEXT"
    ],
    "signals": [
      {
        "name": "rs1",
        "label": "Read addr 1",
        "desc": "Picks R1 (001) as the first operand.",
        "kind": "bus",
        "values": [
          "001",
          "001",
          "001",
          "---"
        ]
      },
      {
        "name": "rs2",
        "label": "Read addr 2",
        "desc": "Picks R2 (010) as the second operand.",
        "kind": "bus",
        "values": [
          "010",
          "010",
          "010",
          "---"
        ]
      },
      {
        "name": "rd",
        "label": "Write addr",
        "desc": "Selects R3 (011) as destination.",
        "kind": "bus",
        "values": [
          "011",
          "011",
          "011",
          "---"
        ]
      },
      {
        "name": "rf_we",
        "label": "Write enable",
        "desc": "High only in WRITEBACK so R3 updates at that clock edge.",
        "kind": "bit",
        "values": [
          0,
          0,
          1,
          0
        ]
      },
      {
        "name": "rd1 / rd2",
        "label": "Read data",
        "desc": "Combinational read outputs returning 7F (R1) and 01 (R2).",
        "kind": "bus",
        "values": [
          "7F/01",
          "7F/01",
          "7F/01",
          "---"
        ]
      },
      {
        "name": "wd",
        "label": "Write data",
        "desc": "80 from the ALU, committed into R3 at the WRITEBACK edge.",
        "kind": "bus",
        "values": [
          "---",
          "80",
          "80",
          "---"
        ]
      }
    ],
    "commit": [
      2
    ],
    "callouts": [
      {
        "cycle": 1,
        "text": "EXECUTE: rs1 = 001 reads 7F, rs2 = 010 reads 01"
      },
      {
        "cycle": 2,
        "text": "WRITEBACK: rf_we = 1 writes 80 to R3 at commit"
      }
    ],
    "summary": "In EXECUTE the two reads return 7F and 01; in WRITEBACK rf_we goes high and 80 is written to R3.",
    "loopSeconds": 7
  },
  "W5": {
    "id": "W5",
    "title": "ALU shared 9-bit adder for ADD and SUB",
    "question": "How does one adder do ADD and SUB?",
    "clockNs": 10,
    "cycles": 6,
    "cycleLabels": [
      "F1",
      "EX1",
      "WB1",
      "F2",
      "EX2",
      "WB2"
    ],
    "signals": [
      {
        "name": "a / b",
        "label": "Inputs a, b",
        "desc": "7F, 01 for ADD; then 05, 07 for SUB.",
        "kind": "bus",
        "values": [
          "7F/01",
          "7F/01",
          "7F/01",
          "05/07",
          "05/07",
          "05/07"
        ]
      },
      {
        "name": "b_eff",
        "label": "Effective b",
        "desc": "b itself (01) for ADD; bitwise ~b (F8) for SUB.",
        "kind": "bus",
        "values": [
          "01",
          "01",
          "01",
          "F8",
          "F8",
          "F8"
        ]
      },
      {
        "name": "sum9",
        "label": "9-bit sum",
        "desc": "a + b_eff + sub: 080 for ADD, 0FE for SUB (bit 8 is carry).",
        "kind": "bus",
        "values": [
          "080",
          "080",
          "080",
          "0FE",
          "0FE",
          "0FE"
        ]
      },
      {
        "name": "result",
        "label": "Result [7:0]",
        "desc": "Low 8 bits of sum9: 80 then FE.",
        "kind": "bus",
        "values": [
          "80",
          "80",
          "80",
          "FE",
          "FE",
          "FE"
        ]
      },
      {
        "name": "N / C",
        "label": "Flags N, C",
        "desc": "N = bit 7 (1, 1); C = bit 8 (0 no carry, 0 borrow).",
        "kind": "bus",
        "values": [
          "1 / 0",
          "1 / 0",
          "1 / 0",
          "1 / 0",
          "1 / 0",
          "1 / 0"
        ]
      },
      {
        "name": "flag_v",
        "label": "Overflow V",
        "desc": "1 for 7F + 01 (signed overflow); 0 for 05 - 07.",
        "kind": "bit",
        "values": [
          1,
          1,
          1,
          0,
          0,
          0
        ]
      }
    ],
    "commit": [
      2,
      5
    ],
    "callouts": [
      {
        "cycle": 1,
        "text": "ADD 7F + 01: sum9 = 080, result = 80, N = 1, C = 0, V = 1"
      },
      {
        "cycle": 4,
        "text": "SUB 05 - 07: b_eff = F8, sum9 = 0FE, result = FE, C = 0 (borrow)"
      }
    ],
    "summary": "ADD has a 7F, b 01, b_eff 01, sum9 080, result 80, N 1, C 0, V 1. SUB has a 05, b 07, b_eff F8, sum9 0FE, result FE, N 1, C 0, V 0.",
    "loopSeconds": 8
  },
  "W6": {
    "id": "W6",
    "title": "Flag register update and branch check",
    "question": "When do the flags change?",
    "clockNs": 10,
    "cycles": 6,
    "cycleLabels": [
      "CMP F",
      "CMP EX",
      "CMP WB",
      "BNE F",
      "BNE EX",
      "BNE WB"
    ],
    "signals": [
      {
        "name": "alu_flags",
        "label": "ALU ZNCV",
        "desc": "Live flags offered by the ALU (1010 for CMP R1, R1).",
        "kind": "bus",
        "values": [
          "1010",
          "1010",
          "1010",
          "----",
          "----",
          "----"
        ]
      },
      {
        "name": "flags_we",
        "label": "Flags write",
        "desc": "High only at CMP commit; low for BNE.",
        "kind": "bit",
        "values": [
          0,
          0,
          1,
          0,
          0,
          0
        ]
      },
      {
        "name": "rf_we",
        "label": "Reg write",
        "desc": "Stays low for CMP so no register is modified.",
        "kind": "bit",
        "values": [
          0,
          0,
          0,
          0,
          0,
          0
        ]
      },
      {
        "name": "ZNCV",
        "label": "Stored flags",
        "desc": "Updates to 1010 (Z=1, N=0, C=1, V=0) at CMP commit.",
        "kind": "bus",
        "values": [
          "0000",
          "0000",
          "0000",
          "1010",
          "1010",
          "1010"
        ]
      }
    ],
    "commit": [
      2,
      5
    ],
    "callouts": [
      {
        "cycle": 2,
        "text": "CMP R1, R1 commits: flags_we = 1, rf_we = 0"
      },
      {
        "cycle": 4,
        "text": "Stored Z = 1, so BNE is not taken"
      }
    ],
    "summary": "After CMP R1, R1 the stored flags are Z 1, N 0, C 1, V 0; no register is written; BNE is not taken.",
    "loopSeconds": 8
  },
  "W7": {
    "id": "W7",
    "title": "Control unit MEM_IO wait loop",
    "question": "How does the state machine wait for I/O?",
    "clockNs": 10,
    "cycles": 11,
    "cycleLabels": [
      "21",
      "22",
      "23",
      "24",
      "25",
      "26",
      "27",
      "28",
      "29",
      "30",
      "31"
    ],
    "signals": [
      {
        "name": "state",
        "label": "FSM state",
        "desc": "0 FETCH (21), 1 EXECUTE (22), 3 MEM_IO (23..30), 0 FETCH (31).",
        "kind": "bus",
        "values": [
          "0 FETCH",
          "1 EXEC",
          "3 MEM_IO",
          "3 MEM_IO",
          "3 MEM_IO",
          "3 MEM_IO",
          "3 MEM_IO",
          "3 MEM_IO",
          "3 MEM_IO",
          "3 MEM_IO",
          "0 FETCH"
        ]
      },
      {
        "name": "io_rd",
        "label": "I/O read",
        "desc": "Held high across every MEM_IO cycle until io_ready arrives.",
        "kind": "bit",
        "values": [
          0,
          0,
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          0
        ]
      },
      {
        "name": "io_ready",
        "label": "Device ready",
        "desc": "Low during cycles 23 to 29; rises at cycle 30.",
        "kind": "bit",
        "values": [
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          1,
          0
        ]
      },
      {
        "name": "rf_we",
        "label": "Reg write",
        "desc": "High only in cycle 30 when io_ready allows R5 to commit.",
        "kind": "bit",
        "values": [
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          1,
          0
        ]
      }
    ],
    "commit": [
      9
    ],
    "callouts": [
      {
        "cycle": 2,
        "text": "Cycle 23: enters MEM_IO with io_rd = 1 and io_ready = 0"
      },
      {
        "cycle": 6,
        "text": "Cycles 23-29: waits in MEM_IO; rf_we stays 0"
      },
      {
        "cycle": 9,
        "text": "Cycle 30: io_ready = 1 commits R5 and moves next to FETCH"
      }
    ],
    "summary": "FETCH at 21, EXECUTE at 22, MEM_IO from 23 to 29 with io_ready low, and at 30 io_ready is high and R5 is written.",
    "loopSeconds": 9
  },
  "W8": {
    "id": "W8",
    "title": "Data memory store and combinational load",
    "question": "Does a stored byte come back?",
    "clockNs": 10,
    "cycles": 6,
    "cycleLabels": [
      "ST F",
      "ST EX",
      "ST WB",
      "LD F",
      "LD EX",
      "LD WB"
    ],
    "signals": [
      {
        "name": "mem_we",
        "label": "Mem write",
        "desc": "High for one cycle during ST [R1], R2 commit.",
        "kind": "bit",
        "values": [
          0,
          0,
          1,
          0,
          0,
          0
        ]
      },
      {
        "name": "addr",
        "label": "Addr (R1)",
        "desc": "Byte address 40 from register R1.",
        "kind": "bus",
        "values": [
          "40",
          "40",
          "40",
          "40",
          "40",
          "40"
        ]
      },
      {
        "name": "wdata",
        "label": "Write data (R2)",
        "desc": "Byte A5 from register R2 written at the ST clock edge.",
        "kind": "bus",
        "values": [
          "A5",
          "A5",
          "A5",
          "--",
          "--",
          "--"
        ]
      },
      {
        "name": "rdata",
        "label": "Read data",
        "desc": "Shows 00 before the store edge, then A5 combinationally for LD.",
        "kind": "bus",
        "values": [
          "00",
          "00",
          "00",
          "A5",
          "A5",
          "A5"
        ]
      }
    ],
    "commit": [
      2,
      5
    ],
    "callouts": [
      {
        "cycle": 2,
        "text": "ST commits: mem_we = 1 writes A5 into addr 40"
      },
      {
        "cycle": 4,
        "text": "LD reads addr 40 combinationally: rdata returns A5"
      }
    ],
    "summary": "The store writes A5 to address 40, and the later load returns A5.",
    "loopSeconds": 7
  },
  "W9": {
    "id": "W9",
    "title": "I/O bus fast local port vs slow peripheral stall",
    "question": "Why can one port answer at once while another makes the CPU wait?",
    "clockNs": 10,
    "cycles": 8,
    "cycleLabels": [
      "F",
      "EX",
      "MEM",
      "F",
      "EX",
      "WAIT1",
      "WAIT2",
      "MEM"
    ],
    "signals": [
      {
        "name": "io_port",
        "label": "Port addr",
        "desc": "02 (board LEDs) then 40 (SLOW_ECHO external peripheral).",
        "kind": "bus",
        "values": [
          "02",
          "02",
          "02",
          "40",
          "40",
          "40",
          "40",
          "40"
        ]
      },
      {
        "name": "io_wr",
        "label": "Write strobe",
        "desc": "Asserted during MEM_IO of both OUT instructions.",
        "kind": "bit",
        "values": [
          0,
          0,
          1,
          0,
          0,
          1,
          1,
          1
        ]
      },
      {
        "name": "io_rd",
        "label": "Read strobe",
        "desc": "Remains low during both OUT instructions.",
        "kind": "bit",
        "values": [
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0
        ]
      },
      {
        "name": "io_ready",
        "label": "Ready handshake",
        "desc": "1 immediately for port 02; held 0 for two wait cycles on port 40.",
        "kind": "bit",
        "values": [
          0,
          0,
          1,
          0,
          0,
          0,
          0,
          1
        ]
      },
      {
        "name": "leds",
        "label": "LED register",
        "desc": "Latches 5B (0101 1011) after the port 02 commit edge.",
        "kind": "bus",
        "values": [
          "00",
          "00",
          "00",
          "5B",
          "5B",
          "5B",
          "5B",
          "5B"
        ]
      }
    ],
    "commit": [
      2,
      7
    ],
    "callouts": [
      {
        "cycle": 2,
        "text": "OUT 0x02: local port answers in 1 cycle, LEDs latch 5B"
      },
      {
        "cycle": 5,
        "text": "OUT 0x40: external device holds io_ready = 0 for 2 waits"
      },
      {
        "cycle": 7,
        "text": "io_ready rises: SLOW_ECHO write commits on cycle 3 of MEM_IO"
      }
    ],
    "summary": "OUT 0x02 writes 5B to the LEDs in one cycle; OUT 0x40 holds io_ready low for two cycles and completes on the third.",
    "loopSeconds": 8
  },
  "W10": {
    "id": "W10",
    "title": "dsd8_cpu multi-cycle instruction timeline",
    "question": "How many cycles does an instruction take?",
    "clockNs": 10,
    "cycles": 14,
    "cycleLabels": [
      "1",
      "2",
      "3",
      "4..15",
      "16",
      "17",
      "18",
      "19",
      "20",
      "21",
      "22..27",
      "28",
      "29",
      "30"
    ],
    "gapColumns": [
      3,
      10
    ],
    "signals": [
      {
        "name": "state",
        "label": "FSM stage",
        "desc": "3 cycles per instruction: FETCH, EXECUTE, WRITEBACK (gaps hatched).",
        "kind": "bus",
        "values": [
          "FETCH",
          "EXEC",
          "WB",
          "...",
          "FETCH",
          "EXEC",
          "WB",
          "FETCH",
          "EXEC",
          "WB",
          "...",
          "FETCH",
          "EXEC",
          "WB"
        ]
      },
      {
        "name": "pc",
        "label": "Program counter",
        "desc": "000 (LDI), ..., 005 (CMP), 006 (BEQ not taken), ..., 009 (JMP 004).",
        "kind": "bus",
        "values": [
          "000",
          "000",
          "000",
          "...",
          "005",
          "005",
          "005",
          "006",
          "006",
          "006",
          "...",
          "009",
          "009",
          "009"
        ]
      },
      {
        "name": "commit",
        "label": "Retire / commit",
        "desc": "Pulses high on the third cycle of every instruction.",
        "kind": "bit",
        "values": [
          0,
          0,
          1,
          0,
          0,
          0,
          1,
          0,
          0,
          1,
          0,
          0,
          0,
          1
        ]
      },
      {
        "name": "rf_we",
        "label": "Reg write",
        "desc": "High only for LDI R1, 0x0D; low for CMP, BEQ, and JMP.",
        "kind": "bit",
        "values": [
          0,
          0,
          1,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0
        ]
      },
      {
        "name": "pc_load",
        "label": "Jump load",
        "desc": "Low on BEQ (not taken, PC -> 007); high on JMP 0x004 commit.",
        "kind": "bit",
        "values": [
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          1
        ]
      }
    ],
    "commit": [
      2,
      6,
      9,
      13
    ],
    "callouts": [
      {
        "cycle": 2,
        "text": "Cyc 3: LDI R1, 0x0D writes R1"
      },
      {
        "cycle": 6,
        "text": "Cyc 18: CMP R2, R5 updates flags only"
      },
      {
        "cycle": 9,
        "text": "Cyc 21: BEQ 0x00A not taken -> PC steps to 007"
      },
      {
        "cycle": 13,
        "text": "Cyc 30: JMP 0x004 asserts pc_load = 1 -> PC loads 004"
      }
    ],
    "summary": "LDI at cycles 1 to 3, CMP at 16 to 18, BEQ at 19 to 21 (not taken), and JMP at 28 to 30 (loads 004).",
    "loopSeconds": 10
  },
  "W11": {
    "id": "W11",
    "title": "Board clock divider and button debouncer",
    "question": "How does a 100 MHz clock become the 25 MHz core clock?",
    "clockNs": 5,
    "cycles": 16,
    "cycleLabels": [
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
      "16"
    ],
    "note": "Button bounce and 10.5 ms steady hold are illustrative and not to scale.",
    "signals": [
      {
        "name": "clk_100",
        "label": "Board clock 100 MHz",
        "desc": "Basys 3 oscillator (10 ns period, shown as 5 ns half-cycles).",
        "kind": "bit",
        "values": [
          1,
          0,
          1,
          0,
          1,
          0,
          1,
          0,
          1,
          0,
          1,
          0,
          1,
          0,
          1,
          0
        ]
      },
      {
        "name": "cpu_clk",
        "label": "Core clock 25 MHz",
        "desc": "Divided by CLK_DIV = 4 (one full cycle per four clk_100 cycles).",
        "kind": "bit",
        "values": [
          1,
          1,
          1,
          1,
          0,
          0,
          0,
          0,
          1,
          1,
          1,
          1,
          0,
          0,
          0,
          0
        ]
      },
      {
        "name": "raw",
        "label": "Raw button",
        "desc": "Mechanical switch chatters before settling high.",
        "kind": "bit",
        "values": [
          0,
          1,
          0,
          1,
          0,
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          1
        ]
      },
      {
        "name": "clean",
        "label": "Clean button",
        "desc": "Updates once only after 2^20 steady cycles (~10.5 ms).",
        "kind": "bit",
        "values": [
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          1,
          1,
          1,
          1
        ]
      }
    ],
    "commit": [
      12
    ],
    "callouts": [
      {
        "cycle": 4,
        "text": "cpu_clk runs at 100 MHz / 4 = 25 MHz (40 ns core period)"
      },
      {
        "cycle": 1,
        "text": "Mechanical bounce on raw is ignored by the counter"
      },
      {
        "cycle": 12,
        "text": "After ~10.5 ms steady high, clean button switches to 1"
      }
    ],
    "summary": "clk_100 runs four times faster than cpu_clk; raw changes several times during a press; clean changes once, after the steady period.",
    "loopSeconds": 8
  },
  "W12": {
    "id": "W12",
    "title": "RSA enclave handshake with ordinary IN/OUT",
    "question": "What does the CPU do while the engine works?",
    "clockNs": 40,
    "cycles": 10,
    "cycleLabels": [
      "OUT 50",
      "F/EX",
      "OUT 58",
      "START",
      "IN 5A",
      "WAIT...",
      "...",
      "...",
      "READY",
      "NEXT"
    ],
    "gapColumns": [
      6,
      7
    ],
    "signals": [
      {
        "name": "io_wr",
        "label": "OUT strobe",
        "desc": "Writes message 05 to 0x50, then command 01 (ENCRYPT) to 0x58.",
        "kind": "bit",
        "values": [
          1,
          0,
          1,
          0,
          0,
          0,
          0,
          0,
          0,
          0
        ]
      },
      {
        "name": "io_data",
        "label": "Bus data",
        "desc": "05 (MSG), 01 (CTRL), and 1A (RES = 26) returned to R2.",
        "kind": "bus",
        "values": [
          "05",
          "--",
          "01",
          "--",
          "00",
          "00",
          "...",
          "...",
          "1A",
          "--"
        ]
      },
      {
        "name": "busy",
        "label": "STATUS busy",
        "desc": "Stays 1 for ~304 wait cycles while rsa_modexp runs.",
        "kind": "bit",
        "values": [
          0,
          0,
          0,
          1,
          1,
          1,
          1,
          1,
          0,
          0
        ]
      },
      {
        "name": "io_rd",
        "label": "IN 0x5A strobe",
        "desc": "CPU reads RES port 0x5A and holds request until done.",
        "kind": "bit",
        "values": [
          0,
          0,
          0,
          0,
          1,
          1,
          1,
          1,
          1,
          0
        ]
      },
      {
        "name": "io_ready",
        "label": "Ready handshake",
        "desc": "Held low while busy = 1; rises as soon as result 1A is ready.",
        "kind": "bit",
        "values": [
          1,
          0,
          1,
          0,
          0,
          0,
          0,
          0,
          1,
          0
        ]
      },
      {
        "name": "cpu_stage",
        "label": "CPU stage",
        "desc": "CPU stalls in MEM_IO* for ~304 cycles without polling.",
        "kind": "bus",
        "values": [
          "MEM_IO",
          "F / EX",
          "MEM_IO",
          "F / EX",
          "MEM_IO*",
          "MEM_IO*",
          "...",
          "...",
          "MEM_IO",
          "FETCH"
        ]
      }
    ],
    "commit": [
      0,
      2,
      8
    ],
    "callouts": [
      {
        "cycle": 0,
        "text": "OUT 0x50 writes message 05"
      },
      {
        "cycle": 2,
        "text": "OUT 0x58 writes 01 (ENCRYPT) and starts the engine"
      },
      {
        "cycle": 5,
        "text": "IN R2, 0x5A holds CPU in MEM_IO* while busy = 1 (~304 waits)"
      },
      {
        "cycle": 8,
        "text": "io_ready rises: R2 receives 1A (5^3 mod 33 = 26)"
      }
    ],
    "summary": "Two ordinary OUT instructions start the engine; busy stays high for about 304 cycles; the IN waits in MEM_IO until io_ready rises, and then R2 holds 1A.",
    "loopSeconds": 9
  },
  "W13": {
    "id": "W13",
    "variant": "modexp",
    "title": "rsa_modexp square-and-multiply bit-serial engine",
    "question": "How does the engine compute m^e mod N?",
    "clockNs": 40,
    "cycles": 10,
    "cycleLabels": [
      "INIT",
      "M1.3",
      "M1.2",
      "M1.1",
      "SQ1",
      "BIT1",
      "SQ2",
      "BIT2",
      "...",
      "DONE"
    ],
    "gapColumns": [
      8
    ],
    "note": "Toy key Enc(5) with E = 3 (binary 11), N = 33: 306 cycles total.",
    "signals": [
      {
        "name": "exp_bit",
        "label": "Exponent bit",
        "desc": "1 for bits 0 and 1 (res*b + b*b), then 0 for the other 14 steps.",
        "kind": "bit",
        "values": [
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          0,
          0,
          0
        ]
      },
      {
        "name": "bits_left",
        "label": "Bits left",
        "desc": "Counts down 16 exponent bits from LSB to MSB.",
        "kind": "bus",
        "values": [
          "16",
          "16",
          "16",
          "16",
          "16",
          "15",
          "15",
          "14",
          "13..1",
          "0"
        ]
      },
      {
        "name": "res",
        "label": "Running result",
        "desc": "0001 -> 0005 (1*5) -> 001A (5*25 mod 33 = 26), then constant.",
        "kind": "bus",
        "values": [
          "0001",
          "0001",
          "0001",
          "0001",
          "0005",
          "0005",
          "001A",
          "001A",
          "001A",
          "001A"
        ]
      },
      {
        "name": "b",
        "label": "Squared base",
        "desc": "0005 -> 0019 (25) -> 001F (31) as b squares each step.",
        "kind": "bus",
        "values": [
          "0005",
          "0005",
          "0005",
          "0005",
          "0005",
          "0019",
          "0019",
          "001F",
          "...",
          "0001"
        ]
      },
      {
        "name": "r_partial",
        "label": "Multiply accum r",
        "desc": "Bit-serial multiply 1 * 5 mod 33 steps 0 -> 1 -> 2 -> 5.",
        "kind": "bus",
        "values": [
          "0",
          "1",
          "2",
          "5",
          "SQ",
          "MUL",
          "SQ",
          "SQ",
          "...",
          "IDLE"
        ]
      }
    ],
    "commit": [
      4,
      6,
      9
    ],
    "callouts": [
      {
        "cycle": 3,
        "text": "Bit-serial multiply 1 x 5: r_partial steps 0 -> 1 -> 2 -> 5"
      },
      {
        "cycle": 5,
        "text": "Step 15: res = 0005, b squared to 0019 (25)"
      },
      {
        "cycle": 7,
        "text": "After 2nd 1-bit: res reaches 001A (26); b = 001F (31)"
      },
      {
        "cycle": 8,
        "text": "Remaining 14 zero bits square b only; res holds 001A"
      }
    ],
    "summary": "After two steps res is 001A, which is 26; the other 14 steps only square b, so res stays at 001A.",
    "loopSeconds": 10
  },
  "W14": {
    "id": "W14",
    "variant": "protocol",
    "title": "Two-processor key-consistency check and encrypted exchange",
    "question": "How do the two processors communicate?",
    "clockNs": 40,
    "cycles": 9,
    "cycleLabels": [
      "P1",
      "P2",
      "P3",
      "P4",
      "P5",
      "P6",
      "P7",
      "P8",
      "P9"
    ],
    "note": "22 mailbox bytes total, 14 RSA operations, 5,392 cycles (215.68 us at 25 MHz).",
    "signals": [
      {
        "name": "cpu_a",
        "label": "CPU A",
        "desc": "Sends N_A/E_A, handles challenge, sends \"DS\" \"D8\", receives \"OK\" \"!!\".",
        "kind": "bus",
        "values": [
          "N_A, E_A",
          "recv ch",
          "wait reply",
          "verdict?",
          "\"DS\" 4453",
          "\"D8\" 4438",
          "recv OK",
          "recv !!",
          "HALT"
        ]
      },
      {
        "name": "enclave_a",
        "label": "Enclave A",
        "desc": "Decrypts challenge with D_A, encrypts reply & data with B's key.",
        "kind": "bus",
        "values": [
          "idle",
          "Dec_A(ch)",
          "Enc_B(x)",
          "Dec_A(600D)",
          "Enc_B=6E34",
          "Enc_B=37F1",
          "Dec_A=4F4B",
          "Dec_A=2121",
          "locked"
        ]
      },
      {
        "name": "mailbox_ab",
        "label": "Mailbox A -> B",
        "desc": "Public key once in plaintext, then strictly ciphertext bytes.",
        "kind": "bus",
        "values": [
          "N_A, E_A",
          "--",
          "Enc_B(x)",
          "--",
          "6E , 34",
          "37 , F1",
          "--",
          "--",
          "idle"
        ]
      },
      {
        "name": "mailbox_ba",
        "label": "Mailbox B -> A",
        "desc": "Public key once in plaintext, challenge, verdict, and ciphertext.",
        "kind": "bus",
        "values": [
          "N_B, E_B",
          "Enc_A(ch)",
          "--",
          "Enc_A(600D)",
          "--",
          "--",
          "B4 , 7C",
          "40 , B0",
          "idle"
        ]
      },
      {
        "name": "enclave_b",
        "label": "Enclave B",
        "desc": "Encrypts challenge & verdict under A, decrypts A's reply & data.",
        "kind": "bus",
        "values": [
          "idle",
          "Enc_A(ch)",
          "Dec_B(x)",
          "Enc_A(600D)",
          "Dec_B=4453",
          "Dec_B=4438",
          "Enc_A=B47C",
          "Enc_A=40B0",
          "locked"
        ]
      },
      {
        "name": "cpu_b",
        "label": "CPU B",
        "desc": "Verifies y == ch, issues 600D (or 0BAD), displays \"DS\" \"D8\", replies.",
        "kind": "bus",
        "values": [
          "N_B, E_B",
          "pick ch",
          "y == ch?",
          "send 600D",
          "show \"DS\"",
          "show \"D8\"",
          "\"OK\" 4F4B",
          "\"!!\" 2121",
          "HALT"
        ]
      }
    ],
    "commit": [
      3,
      4,
      6
    ],
    "callouts": [
      {
        "cycle": 0,
        "text": "Only N and E cross in plain text"
      },
      {
        "cycle": 1,
        "text": "B sends Enc_A(challenge); A decrypts and replies Enc_B(x)"
      },
      {
        "cycle": 3,
        "text": "Keys match: B sends Enc_A(0x600D) (wrong keys send 0x0BAD)"
      },
      {
        "cycle": 4,
        "text": "\"DS\" (4453) crosses mailbox as 6E, 34 and decrypts in Enclave B"
      }
    ],
    "summary": "The keys cross in plain text; the challenge, reply and verdict follow in order; the verdict 600D opens the channel; the data travels as ciphertext.",
    "loopSeconds": 11
  },
  "W15": {
    "id": "W15",
    "variant": "mailbox",
    "title": "cpu_mailbox byte transfer and sticky overflow",
    "question": "How does one byte get from A to B?",
    "clockNs": 40,
    "cycles": 10,
    "cycleLabels": [
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10"
    ],
    "note": "Normal sequence (cycles 1-6) delivers 6E then 34; full-slot write (cycle 8) triggers sticky overflow.",
    "signals": [
      {
        "name": "a_tx_wr",
        "label": "A TX write",
        "desc": "A writes 6E, then 34 after B reads, then tries while slot is full.",
        "kind": "bit",
        "values": [
          0,
          1,
          0,
          0,
          0,
          1,
          0,
          1,
          0,
          0
        ]
      },
      {
        "name": "ab_data",
        "label": "Mailbox wire A->B",
        "desc": "Holds 6E, then 34; refused write leaves 34 intact.",
        "kind": "bus",
        "values": [
          "00",
          "6E",
          "6E",
          "6E",
          "--",
          "34",
          "34",
          "34!",
          "34",
          "34"
        ]
      },
      {
        "name": "rx_valid",
        "label": "B rx_valid",
        "desc": "Rises when a byte lands; cleared when B reads RX (0x61).",
        "kind": "bit",
        "values": [
          0,
          0,
          1,
          1,
          0,
          0,
          1,
          1,
          1,
          1
        ]
      },
      {
        "name": "b_rx_rd",
        "label": "B RX read",
        "desc": "B collects 6E from port 0x61, freeing the A->B slot.",
        "kind": "bit",
        "values": [
          0,
          0,
          0,
          1,
          0,
          0,
          0,
          0,
          0,
          0
        ]
      },
      {
        "name": "tx_full",
        "label": "A tx_full",
        "desc": "Tells A the slot is occupied so writes should wait.",
        "kind": "bit",
        "values": [
          0,
          0,
          1,
          1,
          0,
          0,
          1,
          1,
          1,
          1
        ]
      },
      {
        "name": "overflow",
        "label": "Sticky overflow",
        "desc": "Stays 0 in normal flow; latches 1 until reset if written while full.",
        "kind": "bit",
        "values": [
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          1,
          1
        ]
      }
    ],
    "commit": [
      1,
      3,
      5,
      7
    ],
    "callouts": [
      {
        "cycle": 1,
        "text": "Normal: A writes 6E into empty slot; rx_valid & tx_full rise"
      },
      {
        "cycle": 3,
        "text": "B reads RX (6E): slot empties so A can write 34 cleanly"
      },
      {
        "cycle": 7,
        "text": "Refused write while tx_full = 1: byte dropped, overflow latches 1"
      }
    ],
    "summary": "The normal sequence delivers 6E and then 34 with overflow low; the refused write sets overflow high.",
    "loopSeconds": 9
  },
  "W16": {
    "id": "W16",
    "title": "Hardware debugger breakpoint, single-step and resume",
    "question": "What happens at a breakpoint, a step and a resume?",
    "clockNs": 40,
    "cycles": 10,
    "cycleLabels": [
      "RUN",
      "BP!",
      "HOLD",
      "STEP1",
      "STEP2",
      "STEP3",
      "HOLD",
      "RESM",
      "...",
      "DONE"
    ],
    "gapColumns": [
      8
    ],
    "signals": [
      {
        "name": "dbg_halted",
        "label": "Debugger halted",
        "desc": "Rises when bits_left matches BP_BIT (8); clears on RESUME.",
        "kind": "bit",
        "values": [
          0,
          1,
          1,
          1,
          1,
          1,
          1,
          0,
          0,
          0
        ]
      },
      {
        "name": "dbg_hold",
        "label": "Engine hold",
        "desc": "Freezes engine registers while high; drops for 1 clock per STEP.",
        "kind": "bit",
        "values": [
          0,
          1,
          1,
          0,
          1,
          0,
          1,
          0,
          0,
          0
        ]
      },
      {
        "name": "res",
        "label": "Engine res",
        "desc": "Frozen at 8404 at breakpoint; finishes at 8404.",
        "kind": "bus",
        "values": [
          "8404",
          "8404",
          "8404",
          "8404",
          "8404",
          "8404",
          "8404",
          "8404",
          "...",
          "8404"
        ]
      },
      {
        "name": "dbg_cycles",
        "label": "Cycle counter",
        "desc": "Frozen at 168; increments +1 per STEP (169, 170, 171); ends at 305.",
        "kind": "bus",
        "values": [
          "167",
          "168",
          "168",
          "169",
          "170",
          "171",
          "171",
          "172",
          "...",
          "305"
        ]
      },
      {
        "name": "busy",
        "label": "Engine busy",
        "desc": "Remains 1 across breakpoint and steps; falls after 305 busy cycles.",
        "kind": "bit",
        "values": [
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          1,
          0
        ]
      }
    ],
    "commit": [
      1,
      3,
      4,
      5,
      9
    ],
    "callouts": [
      {
        "cycle": 1,
        "text": "BP_BIT = 8 hit: dbg_halted & dbg_hold rise, res freezes at 8404"
      },
      {
        "cycle": 3,
        "text": "3 STEPs drop dbg_hold for 1 clock each: dbg_cycles 168 -> 171"
      },
      {
        "cycle": 7,
        "text": "RESUME clears dbg_halted; engine finishes at 305 busy cycles"
      }
    ],
    "summary": "The breakpoint halts the engine with res at 8404; each step adds one to dbg_cycles, from 168 to 171; resume finishes with 8404 after 305 busy cycles.",
    "loopSeconds": 9
  }
};
