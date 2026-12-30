# Commands for the demonstrations in Section 12

Run these from the top folder of the repository in Linux, WSL or Git Bash. They need Icarus Verilog 12 and Python 3. Everything is written to `build/demo`.

```bash
mkdir -p build/demo
python3 tools/dsd8asm.py tests/conformance/T36_multiply.asm -o build/demo/program.hex
python3 tools/dsd8asm.py tests/secure/enclave_server.asm -o build/demo/server.hex
python3 tools/dsd8asm.py tests/secure/enclave_client.asm -o build/demo/client.hex

# Clock-by-clock table and VCD of T36 (Section 5). The timer demo works the same way:
# assemble tests/demo/timer_demo.asm to program.hex first.
iverilog -g2005 -s tb_cycle_trace -o build/demo/trace rtl/*.v sim/peripherals.v tb/cycle_trace.v
(cd build/demo && vvp trace)

# RSA cycles against the exponent (12.2)
iverilog -g2005 -s lat -o build/demo/lat rtl/rsa_modexp.v tests/demo/rsa_latency.v
vvp build/demo/lat

# Mailbox traffic with right keys, then with all key switches down (12.4)
iverilog -g2005 -s mon -o build/demo/mon rtl/*.v tests/demo/channel_monitor.v
(cd build/demo && vvp mon +good && vvp mon)

# Clock divider settings (12.5): D can be 2, 4, 8 or 16. program.hex must be T36.
iverilog -g2005 -s sweep -Psweep.D=8 -o build/demo/sweep rtl/*.v tests/demo/clock_sweep.v
(cd build/demo && vvp sweep)
```
