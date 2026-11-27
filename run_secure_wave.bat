@echo off
REM run_secure_wave.bat -- the two-processor secure demo WITH a waveform.
REM Writes build\secure_top.vcd and opens it in GTKWave with tb\wave_secure.gtkw.
cd /d "%~dp0"
if not exist build mkdir build
set PY=python
where python >nul 2>nul || set PY=py -3
set RTL=rtl\alu.v rtl\btn_debounce.v rtl\control_unit.v rtl\cpu_mailbox.v rtl\data_memory.v rtl\dsd8_cpu.v rtl\dsd8_secure_top.v rtl\flags_reg.v rtl\instr_decoder.v rtl\instr_memory.v rtl\io_bus.v rtl\prog_counter.v rtl\register_file.v rtl\rsa_enclave.v rtl\rsa_modexp.v rtl\seg7_driver.v
%PY% tools\dsd8asm.py tests\secure\enclave_server.asm -o tb\data\enclave_server.hex
%PY% tools\dsd8asm.py tests\secure\enclave_client.asm -o tb\data\enclave_client.hex
iverilog -g2005 -s tb_dsd8_secure_top -s wave_secure -o build\secure_wave.vvp %RTL% tb\tb_dsd8_secure_top.v tb\wave_secure.v
if errorlevel 1 goto :eof
vvp build\secure_wave.vvp
echo.
echo Waveform written to build\secure_top.vcd
start "" gtkwave build\secure_top.vcd tb\wave_secure.gtkw
